import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createDbPool, initPgSchema } from '../db.mjs';
import * as rollupMod from '../rollup.mjs';
import * as runtime from '../runtime.mjs';
import * as partitionsMod from '../migrate-phase3-partitions.mjs';

const { DAY_MS, SH_OFFSET_MS, dayBoundsMs, formatYmd } = rollupMod;
const {
  PARTITIONED_TABLES,
  PARTITION_TABLE_SPECS,
  PHASE3_ADVISORY_LOCK_KEY,
  buildPhase3Plan,
  dropExpiredPartitions,
  ensureDailyPartitions,
  expandPartitions,
  freezeClosedPartitions,
  getTableRelkinds,
  parsePartitionDay,
  parsePhase3Args,
  partitionBoundsForDay,
  partitionNameForDay,
  rollbackSwapPartitions,
  runPhase3Cli,
  selectExpiredPartitions,
  swapPartitions,
} = partitionsMod;

// ============================================================
// 1. 纯单元测试（无外部数据库依赖，始终执行）
// ============================================================

test('Phase3 unit: parsePhase3Args validates modes, defaults, bounds, and rejects invalid/conflicting flags', () => {
  const def = parsePhase3Args([]);
  assert.equal(def.plan, true);
  assert.equal(def.dryRun, true);
  assert.equal(def.daysAhead, 3);
  assert.equal(def.backfillDays, 30);
  assert.equal(def.keepDays, 30);
  assert.equal(def.yieldMs, 200);
  assert.equal(def.lockTimeout, '5s');
  assert.deepEqual(def.tables, [...PARTITIONED_TABLES]);

  const expand = parsePhase3Args([
    '--expand',
    '--backfill-days=14',
    '--yield-ms=50',
    '--days-ahead=5',
    '--tables=chats,gifts',
  ]);
  assert.equal(expand.expand, true);
  assert.equal(expand.dryRun, false);
  assert.equal(expand.backfillDays, 14);
  assert.equal(expand.yieldMs, 50);
  assert.equal(expand.daysAhead, 5);
  assert.deepEqual(expand.tables, ['chats', 'gifts']);

  const swap = parsePhase3Args(['--swap', '--legacy-tag=20261225', '--lock-timeout=5s']);
  assert.equal(swap.swap, true);
  assert.equal(swap.legacyTag, '20261225');
  assert.equal(swap.lockTimeout, '5s');

  const drop = parsePhase3Args(['--drop-expired', '--keep-days=30', '--finalized-day=2026-12-24']);
  assert.equal(drop.dropExpired, true);
  assert.equal(drop.keepDays, 30);
  assert.equal(drop.finalizedDay, '2026-12-24');

  assert.throws(() => parsePhase3Args(['--swap', '--rollback-swap', '--legacy-tag=20261225']), /cannot be combined/);
  assert.throws(() => parsePhase3Args(['--unknown-flag']), /Unknown flag/);
  assert.throws(() => parsePhase3Args(['--legacy-tag=2026-12-25;DROP']), /Invalid --legacy-tag/);
  assert.throws(() => parsePhase3Args(['--tables=chats,users']), /Unsupported partition table/);
  assert.throws(() => parsePhase3Args(['--days-ahead=999']), /Invalid --days-ahead/);
  assert.throws(() => parsePhase3Args(['--keep-days=0']), /Invalid --keep-days/);
  assert.throws(() => parsePhase3Args(['--finalized-day=20261224']), /Invalid --finalized-day/);
});

test('Phase3 unit: UTC+8 Beijing partition bounds and partition naming align 1:1 with rollup.mjs', () => {
  // 2026-12-25 00:00:00+08:00 === 2026-12-24T16:00:00.000Z
  const expectedStart = Date.UTC(2026, 11, 24, 16, 0, 0, 0);
  const expectedEnd = expectedStart + DAY_MS;
  assert.equal(SH_OFFSET_MS, 8 * 3600 * 1000);

  const b = partitionBoundsForDay('2026-12-25');
  assert.deepEqual(b, {
    day: '2026-12-25',
    ymdCompact: '20261225',
    start: expectedStart,
    end: expectedEnd,
  });
  assert.deepEqual(dayBoundsMs('2026-12-25'), { start: expectedStart, end: expectedEnd });
  assert.equal(formatYmd(b.start), '2026-12-25');
  assert.equal(formatYmd(b.start - 1), '2026-12-24');
  assert.equal(formatYmd(b.end - 1), '2026-12-25');
  assert.equal(formatYmd(b.end), '2026-12-26');

  assert.equal(partitionNameForDay('chats', '2026-12-25'), 'chats_20261225');
  assert.equal(partitionNameForDay('gifts', '2024-02-29'), 'gifts_20240229');
  assert.equal(partitionNameForDay('online_samples', '2026-12-25'), 'online_samples_20261225');
  assert.equal(partitionNameForDay('exp_samples', '2026-12-25'), 'exp_samples_20261225');

  assert.equal(parsePartitionDay('chats', 'chats_20261225'), '2026-12-25');
  assert.equal(parsePartitionDay('online_samples', 'online_samples_20240229'), '2024-02-29');
  assert.equal(parsePartitionDay('chats', 'chats_default'), null);
  assert.equal(parsePartitionDay('chats', 'chats_legacy_20261225'), null);
  assert.equal(parsePartitionDay('chats', 'chats_20260230'), null);
  assert.equal(parsePartitionDay('chats', 'gifts_20261225'), null);
});

test('Phase3 unit: buildPhase3Plan & dry-run emit exact partitioned DDL for all 4 tables without mutating DB', async () => {
  const fixedNow = dayBoundsMs('2026-12-25').start + 12 * 3600 * 1000;
  const plan = buildPhase3Plan({
    nowMs: fixedNow,
    backfillDays: 2,
    daysAhead: 3,
    legacyTag: '20261225',
  });

  assert.equal(plan.todayStr, '2026-12-25');
  assert.deepEqual(plan.expandDays, [
    '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28',
  ]);
  assert.deepEqual(plan.ensureDays, [
    '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28',
  ]);

  const allSql = plan.statements.map((s) => s.sql).join('\n');
  for (const tbl of PARTITIONED_TABLES) {
    assert.match(allSql, new RegExp(`CREATE TABLE IF NOT EXISTS ${tbl}_p .*PRIMARY KEY \\(ts, id\\).*PARTITION BY RANGE \\(ts\\)`));
    assert.match(allSql, new RegExp(`CREATE TABLE IF NOT EXISTS ${tbl}_default PARTITION OF ${tbl}_p DEFAULT`));
    assert.match(allSql, new RegExp(`CREATE TABLE IF NOT EXISTS ${tbl}_20261225 PARTITION OF ${tbl}_p FOR VALUES FROM \\(${dayBoundsMs('2026-12-25').start}\\) TO \\(${dayBoundsMs('2026-12-25').end}\\)`));
  }
  assert.match(allSql, /USING BRIN \(ts\)/);
  assert.match(allSql, /WHERE is_verify = 1/);
  assert.match(allSql, /WHERE amount_fen > 0/);
  assert.match(allSql, /INCLUDE \(online\)/);
  assert.match(allSql, /INCLUDE \(exp\)/);

  // Dry-run with read-only mock DB must never issue write DDL
  const queries = [];
  const mockDb = {
    async qAll(sql, ...params) {
      queries.push({ sql, params });
      return PARTITIONED_TABLES.map((relname) => ({ relname, relkind: 'r' }));
    },
    async qRun() {
      throw new Error('dry-run must not call qRun');
    },
  };
  const logs = [];
  const res = await runPhase3Cli(mockDb, { dryRun: true, nowMs: fixedNow, backfillDays: 1, log: (m) => logs.push(m) });
  assert.equal(res.dryRun, true);
  assert.equal(queries.length, 1);
  assert.ok(logs.some((l) => l.includes('table=chats current_relkind=r')));
  assert.ok(logs.some((l) => l.includes('CREATE TABLE IF NOT EXISTS chats_default')));
});

test('Phase3 unit: selectExpiredPartitions enforces strict finalized_day gate and keepDays boundary', () => {
  const nowMs = dayBoundsMs('2026-12-25').start + 10 * 3600 * 1000;
  // With today = 2026-12-25 and keepDays = 30, cutoffDay = 2026-11-25.
  // Strictly older than keepDays means day < '2026-11-25' (i.e. <= '2026-11-24').
  const parts = [
    'chats_default',
    'chats_legacy_20261225',
    'chats_20261120', // 35d ago
    'chats_20261123', // 32d ago
    'chats_20261124', // 31d ago (strictly older than 30d)
    'chats_20261125', // 30d ago (kept!)
    'chats_20261224', // yesterday (kept!)
    'chats_20261225', // today (kept!)
  ];

  // Missing or invalid finalizedDay => NEVER drops anything
  assert.deepEqual(selectExpiredPartitions(parts, 'chats', nowMs, { keepDays: 30, finalizedDay: '' }), []);
  assert.deepEqual(selectExpiredPartitions(parts, 'chats', nowMs, { keepDays: 30, finalizedDay: null }), []);
  assert.deepEqual(selectExpiredPartitions(parts, 'chats', nowMs, { keepDays: 30, finalizedDay: 'bad' }), []);

  // finalizedDay = '2026-11-23' => NEVER drops >= '2026-11-23' (so 20261123 & 20261124 are protected!)
  assert.deepEqual(
    selectExpiredPartitions(parts, 'chats', nowMs, { keepDays: 30, finalizedDay: '2026-11-23' }),
    ['chats_20261120']
  );

  // finalizedDay = '2026-12-24' => drops 20261120, 20261123, 20261124; keeps 20261125, recent, and default
  assert.deepEqual(
    selectExpiredPartitions(parts, 'chats', nowMs, { keepDays: 30, finalizedDay: '2026-12-24' }),
    ['chats_20261120', 'chats_20261123', 'chats_20261124']
  );
});

test('Phase3 unit: collector.mjs cleanup() switches to O(1) partition lifecycle when relkind=p and freezes once per Beijing day', async () => {
  const src = fs.readFileSync(new URL('../collector.mjs', import.meta.url), 'utf8');
  const helpers = src.slice(src.indexOf('const toStr ='), src.indexOf('for (const roomId of roomIds)'));
  const watermarkAndCleanup = src.slice(
    src.indexOf('async function getFinalizedDayWatermark'),
    src.indexOf('// ---------- 启动与优雅停机 ----------')
  );

  let fakeNow = dayBoundsMs('2026-12-25').start + 9 * 3600 * 1000;
  const FakeDate = class extends Date {
    constructor(...args) {
      super(...(args.length ? args : [fakeNow]));
    }
    static now() {
      return fakeNow;
    }
  };

  const calls = { ensure: [], drop: [], freeze: [], sqlDeletes: [] };
  let relkinds = { chats: 'p', gifts: 'p', online_samples: 'p', exp_samples: 'p' };

  const mockPartitionsMod = {
    async getTableRelkinds() {
      return { ...relkinds };
    },
    async ensureDailyPartitions(_db, nowMs, opts) {
      calls.ensure.push({ nowMs, opts });
      return { created: ['chats_20261228'], existing: [], partitionedTables: opts.tables };
    },
    async dropExpiredPartitions(_db, nowMs, opts) {
      calls.drop.push({ nowMs, opts });
      return ['chats_20261120', 'gifts_20261120'];
    },
    async freezeClosedPartitions(_db, nowMs, opts) {
      calls.freeze.push({ nowMs, opts });
      return { day: formatYmd(dayBoundsMs(formatYmd(nowMs)).start - DAY_MS), frozen: ['chats_20261224'], skipped: [] };
    },
  };

  const mockDb = {
    async qGet(sql) {
      if (sql.includes("key = 'finalized_day'")) return { value: '2026-12-24' };
      return undefined;
    },
    async qRun(sql, ...params) {
      calls.sqlDeletes.push({ sql, params });
      return { rowCount: 0, rows: [] };
    },
  };

  const logs = [];
  const api = runInNewContext(helpers + '\n' + watermarkAndCleanup + '\n({ cleanup })', {
    ...runtime,
    Date: FakeDate,
    Buffer,
    rollupMod,
    partitionsMod: mockPartitionsMod,
    isVerificationChat: rollupMod.isVerificationChat,
    KEEP_CHAT_DAYS: 30,
    KEEP_SAMPLE_DAYS: 14,
    KEEP_SESSION_DAYS: 90,
    KEEP_USER_DAYS: 30,
    DAY_MS,
    running: true,
    states: [],
    sleep: async () => {},
    log: (m) => logs.push(m),
    db: mockDb,
  });

  // Run 1 on 2026-12-25: ensures +3d, drops expired partitions (with per-table keepDays), freezes yesterday once, skips raw DELETEs
  await api.cleanup();
  assert.equal(calls.ensure.length, 1);
  assert.equal(calls.ensure[0].opts.daysAhead, 3);
  assert.equal(calls.drop.length, 1);
  assert.equal(calls.drop[0].opts.finalizedDay, '2026-12-24');
  assert.deepEqual({ ...calls.drop[0].opts.keepDaysByTable }, {
    chats: 30,
    gifts: 30,
    online_samples: 14,
    exp_samples: 30,
  });
  assert.equal(calls.freeze.length, 1);
  assert.equal(calls.sqlDeletes.some((x) => /DELETE FROM (chats|gifts|online_samples|exp_samples)\b/.test(x.sql)), false);
  assert.equal(calls.sqlDeletes.some((x) => x.sql.includes('DELETE FROM live_sessions')), true);
  assert.equal(calls.sqlDeletes.some((x) => x.sql.includes('DELETE FROM users')), true);

  // Run 2 later on SAME Beijing day (2026-12-25 22:00+08:00): must NOT re-run VACUUM FREEZE
  fakeNow = dayBoundsMs('2026-12-25').start + 22 * 3600 * 1000;
  await api.cleanup();
  assert.equal(calls.ensure.length, 2);
  assert.equal(calls.drop.length, 2);
  assert.equal(calls.freeze.length, 1, 'freezeClosedPartitions must run at most once per Beijing day');

  // Run 3 on NEXT Beijing day (2026-12-26 01:00+08:00): MUST freeze 2026-12-25!
  fakeNow = dayBoundsMs('2026-12-26').start + 1 * 3600 * 1000;
  await api.cleanup();
  assert.equal(calls.freeze.length, 2, 'freezeClosedPartitions must run again after Beijing midnight rollover');

  // Legacy mode (relkind = 'r'): must fall back to chunked DELETE on all 4 tables
  calls.sqlDeletes.length = 0;
  relkinds = { chats: 'r', gifts: 'r', online_samples: 'r', exp_samples: 'r' };
  await api.cleanup();
  for (const tbl of PARTITIONED_TABLES) {
    assert.equal(
      calls.sqlDeletes.some((x) => x.sql.includes(`DELETE FROM ${tbl}`)),
      true,
      `legacy relkind='r' must keep chunked DELETE for ${tbl}`
    );
  }
});

// ============================================================
// 2. 真实 PostgreSQL 16 全生命周期集成测试（隔离 Schema）
// ============================================================

const TEST_DB_URL = process.env.NNCM_TEST_DATABASE_URL || '';

async function withIsolatedPgSchema(run) {
  assert.ok(TEST_DB_URL, 'NNCM_TEST_DATABASE_URL is required');
  const url = new URL(TEST_DB_URL);
  assert.equal(url.pathname, '/nncm_test', 'NNCM_TEST_DATABASE_URL must use disposable /nncm_test database');
  const schema = 'phase3_' + randomUUID().replaceAll('-', '');
  const admin = createDbPool({ connectionString: TEST_DB_URL, max: 2 });
  await admin.pool.query(`CREATE SCHEMA ${schema}`);
  const prevPgOptions = process.env.PGOPTIONS;
  process.env.PGOPTIONS = `-c search_path=${schema},public`;
  const db = createDbPool({ connectionString: TEST_DB_URL, max: 4 });
  try {
    await initPgSchema(db);
    return await run(db, schema);
  } finally {
    if (prevPgOptions === undefined) delete process.env.PGOPTIONS;
    else process.env.PGOPTIONS = prevPgOptions;
    await db.pool.end();
    await admin.pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.pool.end();
  }
}

test(
  'Phase3 PG16: full lifecycle expand -> backfill -> swap -> insert -> rollback-swap -> re-swap -> ensure -> drop-expired (watermark gated) -> freeze',
  { skip: !TEST_DB_URL && 'Set NNCM_TEST_DATABASE_URL to run PG16 integration tests' },
  async () => {
    await withIsolatedPgSchema(async (db) => {
      const todayStr = '2026-12-25';
      const todayStart = dayBoundsMs(todayStr).start;
      const nowMs = todayStart + 14 * 3600 * 1000;
      const days = [
        formatYmd(todayStart - 35 * DAY_MS), // 2026-11-20 (expired > 30d)
        formatYmd(todayStart - 32 * DAY_MS), // 2026-11-23 (expired > 30d)
        formatYmd(todayStart - 2 * DAY_MS),  // 2026-12-23 (recent closed)
        formatYmd(todayStart - 1 * DAY_MS),  // 2026-12-24 (yesterday closed)
        todayStr,                            // 2026-12-25 (live today)
      ];

      // 1) Populate legacy heap tables across all 5 days
      for (let dIdx = 0; dIdx < days.length; dIdx++) {
        const b = dayBoundsMs(days[dIdx]);
        const ts1 = b.start + 1000;
        const ts2 = b.start + 5000;
        await db.pool.query(
          `INSERT INTO chats(room_id, ts, uid, nick, avatar, content, is_verify) VALUES
            ('10188', $1, 'u1', 'n1', '', $3, 0),
            ('10188', $2, 'u2', 'n2', '', '牛牛认证 123456', 1)`,
          [ts1, ts2, `day-${days[dIdx]}-msg`]
        );
        await db.pool.query(
          `INSERT INTO gifts(room_id, ts, uid, nick, avatar, item_id, item_name, count, amount_fen, pay_id, template_type) VALUES
            ('10188', $1, 'u1', 'n1', '', 4, '虎粮', 1, $3, $4, 0),
            ('116864', $2, 'u2', 'n2', '', 1, '免费礼', 1, 0, '', 0)`,
          [ts1, ts2, (dIdx + 1) * 1000, `pay-${days[dIdx]}`]
        );
        await db.pool.query(
          `INSERT INTO online_samples(room_id, ts, online) VALUES ('10188', $1, $2), ('116864', $3, $4)`,
          [ts1, 1000 + dIdx * 100, ts2, 500 + dIdx * 50]
        );
        await db.pool.query(
          `INSERT INTO exp_samples(room_id, ts, level, exp) VALUES ('10188', $1, 50, $2)`,
          [ts1, 10000 + dIdx * 500]
        );
      }

      // Confirm initial relkind = 'r'
      const beforeKinds = await getTableRelkinds(db);
      assert.deepEqual(beforeKinds, {
        chats: 'r',
        gifts: 'r',
        online_samples: 'r',
        exp_samples: 'r',
      });

      // Dry-run must leave DB untouched
      const dryRes = await runPhase3Cli(db, { dryRun: true, nowMs, backfillDays: 30, log: () => {} });
      assert.equal(dryRes.dryRun, true);
      assert.deepEqual(await getTableRelkinds(db), beforeKinds);

      // 2) Run --expand (backfillDays=30; automatically also partitions older existing days 35d & 32d ago!)
      const expandRes = await expandPartitions(db, {
        nowMs,
        backfillDays: 30,
        daysAhead: 3,
        yieldMs: 0,
        log: () => {},
      });
      assert.equal(expandRes.results.length, 4);
      for (const r of expandRes.results) {
        assert.equal(r.status, 'expanded');
        assert.equal(r.reconciliation.closed.source.cnt, r.reconciliation.closed.target.cnt);
        assert.equal(r.reconciliation.closed.source.sumFen, r.reconciliation.closed.target.sumFen);
      }

      // Re-running --expand must be 100% idempotent
      const expandAgain = await expandPartitions(db, {
        nowMs,
        backfillDays: 30,
        daysAhead: 3,
        yieldMs: 0,
        log: () => {},
      });
      assert.equal(expandAgain.results.every((r) => r.partitionsCreated.length === 0), true);

      // 3) Simulate live tail writes arriving into legacy tables between --expand and --swap
      const tailTs = nowMs + 5000;
      await db.pool.query(
        `INSERT INTO chats(room_id, ts, uid, nick, avatar, content, is_verify) VALUES ('10188', $1, 'u_tail', 'tail', '', 'live-tail-chat', 0)`,
        [tailTs]
      );
      await db.pool.query(
        `INSERT INTO gifts(room_id, ts, uid, nick, avatar, item_id, item_name, count, amount_fen, pay_id, template_type)
         VALUES ('10188', $1, 'u_tail', 'tail', '', 9, '藏宝图', 1, 500000, 'pay-tail', 0)`,
        [tailTs]
      );
      await db.pool.query(`INSERT INTO online_samples(room_id, ts, online) VALUES ('10188', $1, 9999)`, [tailTs]);
      await db.pool.query(`INSERT INTO exp_samples(room_id, ts, level, exp) VALUES ('10188', $1, 51, 99999)`, [tailTs]);

      // Snapshot legacy counts & SUM(amount_fen) right before swap
      const expectedTotals = {};
      for (const tbl of PARTITIONED_TABLES) {
        const q = tbl === 'gifts'
          ? 'SELECT COUNT(*)::bigint AS cnt, COALESCE(SUM(amount_fen), 0)::bigint AS sum_fen FROM gifts'
          : `SELECT COUNT(*)::bigint AS cnt FROM ${tbl}`;
        expectedTotals[tbl] = (await db.pool.query(q)).rows[0];
      }

      // 4) Run --swap --legacy-tag=20261225
      const swapRes = await swapPartitions(db, { nowMs, legacyTag: '20261225', log: () => {} });
      assert.equal(swapRes.swapped.every((s) => s.status === 'swapped'), true);
      assert.deepEqual(await getTableRelkinds(db), {
        chats: 'p',
        gifts: 'p',
        online_samples: 'p',
        exp_samples: 'p',
      });

      // Verify 100% exact COUNT(*) and SUM(amount_fen) parity against legacy tables
      for (const tbl of PARTITIONED_TABLES) {
        const q = tbl === 'gifts'
          ? 'SELECT COUNT(*)::bigint AS cnt, COALESCE(SUM(amount_fen), 0)::bigint AS sum_fen FROM gifts'
          : `SELECT COUNT(*)::bigint AS cnt FROM ${tbl}`;
        const actual = (await db.pool.query(q)).rows[0];
        assert.equal(actual.cnt, expectedTotals[tbl].cnt, `${tbl} row count parity mismatch after swap`);
        if (tbl === 'gifts') {
          assert.equal(actual.sum_fen, expectedTotals[tbl].sum_fen, 'gifts SUM(amount_fen) parity mismatch after swap');
        }
      }

      // 5) Verify seamless INSERT with synced identity sequence + DEFAULT partition safety net
      const postSwapChat = await db.pool.query(
        `INSERT INTO chats(room_id, ts, uid, nick, avatar, content, is_verify)
         VALUES ('10188', $1, 'u_post', 'post', '', 'after-swap-ok', 0) RETURNING id`,
        [nowMs + 10000]
      );
      assert.ok(postSwapChat.rows[0].id > expectedTotals.chats.cnt, 'chats identity sequence must advance past max_id');

      const postSwapGift = await db.pool.query(
        `INSERT INTO gifts(room_id, ts, uid, nick, avatar, item_id, item_name, count, amount_fen, pay_id, template_type)
         VALUES ('10188', $1, 'u_post', 'post', '', 4, '虎粮', 1, 777, 'pay-post', 0) RETURNING id`,
        [nowMs + 10000]
      );
      assert.ok(postSwapGift.rows[0].id > expectedTotals.gifts.cnt, 'gifts identity sequence must advance past max_id');

      // Out-of-range far-future timestamp MUST succeed via chats_default safety net
      const defaultTs = todayStart + 400 * DAY_MS;
      await db.pool.query(
        `INSERT INTO chats(room_id, ts, uid, nick, avatar, content, is_verify)
         VALUES ('10188', $1, 'u_skew', 'skew', '', 'clock-skew-default', 0)`,
        [defaultTs]
      );
      const defaultRow = await db.pool.query(`SELECT COUNT(*)::bigint AS cnt FROM chats_default`);
      assert.equal(defaultRow.rows[0].cnt, 1, 'out-of-range write must land safely in chats_default');

      // 6) Verify --rollback-swap preserves post-swap writes and restores relkind='r', then re-swap succeeds!
      const rbRes = await rollbackSwapPartitions(db, { legacyTag: '20261225', log: () => {} });
      assert.equal(rbRes.rolledBack.every((r) => r.status === 'rolled_back'), true);
      assert.deepEqual(await getTableRelkinds(db), {
        chats: 'r',
        gifts: 'r',
        online_samples: 'r',
        exp_samples: 'r',
      });
      const chatsAfterRb = await db.pool.query(`SELECT COUNT(*)::bigint AS cnt FROM chats`);
      assert.equal(chatsAfterRb.rows[0].cnt, expectedTotals.chats.cnt + 2, 'rollback must preserve post-swap writes');

      // Write a row while rolled back, then re-swap!
      await db.pool.query(
        `INSERT INTO gifts(room_id, ts, uid, nick, avatar, item_id, item_name, count, amount_fen, pay_id, template_type)
         VALUES ('10188', $1, 'u_rb', 'rb', '', 4, '回滚期礼物', 1, 333, 'pay-rb', 0)`,
        [nowMs + 20000]
      );
      const giftsBeforeReswap = (await db.pool.query(
        'SELECT COUNT(*)::bigint AS cnt, COALESCE(SUM(amount_fen), 0)::bigint AS sum_fen FROM gifts'
      )).rows[0];

      const reSwapRes = await swapPartitions(db, { nowMs, legacyTag: '20261225', log: () => {} });
      assert.equal(reSwapRes.swapped.every((s) => s.status === 'swapped'), true);
      assert.deepEqual(await getTableRelkinds(db), {
        chats: 'p',
        gifts: 'p',
        online_samples: 'p',
        exp_samples: 'p',
      });
      const giftsAfterReswap = (await db.pool.query(
        'SELECT COUNT(*)::bigint AS cnt, COALESCE(SUM(amount_fen), 0)::bigint AS sum_fen FROM gifts'
      )).rows[0];
      assert.deepEqual(giftsAfterReswap, giftsBeforeReswap, 're-swap must achieve exact parity including rollback-window writes');

      // 7) ensureDailyPartitions idempotently adds future partitions
      const ens1 = await ensureDailyPartitions(db, nowMs, { daysAhead: 5, log: () => {} });
      assert.equal(ens1.partitionedTables.length, 4);
      assert.equal(ens1.created.length, 8, 'days +4 and +5 across 4 tables = 8 new partitions');
      const ens2 = await ensureDailyPartitions(db, nowMs, { daysAhead: 5, log: () => {} });
      assert.equal(ens2.created.length, 0, 'second ensureDailyPartitions call must be an idempotent no-op');

      // 8) dropExpiredPartitions respects finalized_day watermark strictly
      // Case A: missing finalizedDay => drops nothing
      const dropNone = await dropExpiredPartitions(db, nowMs, { keepDays: 30, finalizedDay: '', log: () => {} });
      assert.deepEqual(dropNone, []);

      // Case B: finalizedDay = 2026-11-23 => protects 2026-11-23 (even though 32d old!), drops ONLY 2026-11-20!
      const dropPartial = await dropExpiredPartitions(db, nowMs, {
        keepDays: 30,
        finalizedDay: days[1], // 2026-11-23
        log: () => {},
      });
      assert.deepEqual(
        dropPartial.slice().sort(),
        ['chats_20261120', 'exp_samples_20261120', 'gifts_20261120', 'online_samples_20261120']
      );
      // Verify 2026-11-23 partition still exists!
      const stillProtected = await db.pool.query(`SELECT to_regclass(current_schema() || '.chats_20261123') AS r`);
      assert.ok(stillProtected.rows[0].r, 'unfinalized old partition chats_20261123 must be protected');

      // Case C: finalizedDay = yesterday (2026-12-24) => drops 2026-11-23 while keeping recent + default intact!
      const dropRemaining = await dropExpiredPartitions(db, nowMs, {
        keepDays: 30,
        finalizedDay: days[3], // 2026-12-24
        log: () => {},
      });
      assert.deepEqual(
        dropRemaining.slice().sort(),
        ['chats_20261123', 'exp_samples_20261123', 'gifts_20261123', 'online_samples_20261123']
      );
      // Verify recent partitions & default remain intact
      for (const keepPart of ['chats_20261223', 'chats_20261224', 'chats_20261225', 'chats_default']) {
        const reg = await db.pool.query(`SELECT to_regclass(current_schema() || '.' || $1) AS r`, [keepPart]);
        assert.ok(reg.rows[0].r, `${keepPart} must remain intact after dropExpiredPartitions`);
      }

      // 9) freezeClosedPartitions runs VACUUM (FREEZE, ANALYZE) cleanly on yesterday's partitions & ignores missing ones
      const freezeRes = await freezeClosedPartitions(db, nowMs, { log: () => {} });
      assert.equal(freezeRes.day, '2026-12-24');
      assert.deepEqual(
        freezeRes.frozen.slice().sort(),
        ['chats_20261224', 'exp_samples_20261224', 'gifts_20261224', 'online_samples_20261224']
      );
      assert.deepEqual(freezeRes.skipped, []);

      // Freeze for a day with no partitions must gracefully skip without throwing
      const farFutureFreeze = await freezeClosedPartitions(db, todayStart + 200 * DAY_MS, { log: () => {} });
      assert.deepEqual(farFutureFreeze.frozen, []);
      assert.equal(farFutureFreeze.skipped.length, 4);

      // 10) initPgSchema() on server/collector/jobs restart skips existing indexes (0 ShareLocks, no 40P01 deadlock)
      //     and remains 100% compatible with partitioned tables even while collector holds RowExclusiveLocks.
      const writer = await db.pool.connect();
      try {
        await writer.query('BEGIN');
        await writer.query(
          `INSERT INTO chats (room_id, uid, nick, content, ts, is_verify) VALUES ('r1', 'u-lock', 'n', 'hi', $1, 0)`,
          [todayStart + 1000]
        );
        await writer.query(
          `INSERT INTO room_minute_stats (room_id, bucket_ts, chats) VALUES ('r1', $1, 1)
           ON CONFLICT (room_id, bucket_ts) DO UPDATE SET chats = room_minute_stats.chats + 1`,
          [todayStart]
        );
        let createIndexCalls = 0;
        const origQuery = db.pool.query.bind(db.pool);
        db.pool.query = (sql, ...rest) => {
          if (typeof sql === 'string' && /\bCREATE\s+(?:UNIQUE\s+)?INDEX\b/i.test(sql)) {
            createIndexCalls += 1;
          }
          return origQuery(sql, ...rest);
        };
        try {
          await initPgSchema(db);
        } finally {
          db.pool.query = origQuery;
        }
        assert.equal(createIndexCalls, 0, 'initPgSchema must skip existing indexes to avoid ShareLock/40P01 deadlocks');
        await writer.query('ROLLBACK');
      } finally {
        writer.release();
      }
      assert.deepEqual(await getTableRelkinds(db), {
        chats: 'p',
        gifts: 'p',
        online_samples: 'p',
        exp_samples: 'p',
      });

      // 11) Verify PostgreSQL 16 declarative partition pruning hits only the target daily partition
      const yBounds = dayBoundsMs('2026-12-24');
      const explainRows = await db.pool.query(
        `EXPLAIN (FORMAT JSON) SELECT COUNT(*) FROM chats WHERE ts >= ${yBounds.start} AND ts < ${yBounds.end}`
      );
      const planJson = JSON.stringify(explainRows.rows[0]['QUERY PLAN']);
      assert.ok(planJson.includes('chats_20261224'), 'EXPLAIN must scan target partition chats_20261224');
      assert.ok(!planJson.includes('chats_20261225'), 'EXPLAIN must prune non-matching partition chats_20261225');
      assert.ok(!planJson.includes('chats_20261223'), 'EXPLAIN must prune non-matching partition chats_20261223');
    });
  }
);
