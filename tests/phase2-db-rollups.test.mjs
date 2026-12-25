import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createDbPool, initPgSchema, toPgSql } from '../db.mjs';
import {
  DAY_MS,
  GIFT_HALO_MS,
  SH_OFFSET_MS,
  computeExpRevenueMap,
  dayBoundsMs,
  expRevenueLagSql,
  formatYmd,
  getWatermark,
  refreshSlidingWindowSnapshots,
  rollupDay,
  rollupDayMinuteStats,
  rollupDayUsers,
  rollupIncrementalTick,
  setWatermark,
} from '../rollup.mjs';
import {
  MIGRATE_ADVISORY_LOCK_KEY,
  PHASE2_CONCURRENT_INDEXES,
  REDUNDANT_CHAT_INDEXES,
  buildMigrationPlan,
  parseMigrateArgs,
  runPhase2Migration,
} from '../migrate-phase2.mjs';

// ============================================================
// 1. 纯单元测试（无外部数据库依赖，始终执行）
// ============================================================

test('Phase2 unit: formatYmd and dayBoundsMs always enforce UTC+8 (Asia/Shanghai)', () => {
  // 2026-12-19T00:00:00+08:00 === 2026-12-18T16:00:00.000Z
  const expectedStart = Date.UTC(2026, 11, 18, 16, 0, 0, 0);
  const expectedEnd = expectedStart + DAY_MS;

  const bounds = dayBoundsMs('2026-12-19');
  assert.deepEqual(bounds, { start: expectedStart, end: expectedEnd });
  assert.equal(formatYmd(expectedStart), '2026-12-19');
  assert.equal(formatYmd(expectedStart - 1), '2026-12-18');
  assert.equal(formatYmd(expectedEnd - 1), '2026-12-19');
  assert.equal(formatYmd(expectedEnd), '2026-12-20');

  // 跨年与闰年边界
  const leap = dayBoundsMs('2024-02-29');
  assert.equal(formatYmd(leap.start), '2024-02-29');
  assert.equal(formatYmd(leap.end), '2024-03-01');
  assert.equal(dayBoundsMs('invalid'), null);
  assert.equal(SH_OFFSET_MS, 8 * 3600 * 1000);
});

test('Phase2 unit: toPgSql preserves exact conversion parity across bounded cache eviction', () => {
  assert.equal(toPgSql('SELECT 1'), 'SELECT 1');
  assert.equal(
    toPgSql("SELECT * FROM chats WHERE room_id = ? AND content = 'hello ? world' AND nick = 'it''s ?' AND ts >= ?"),
    "SELECT * FROM chats WHERE room_id = $1 AND content = 'hello ? world' AND nick = 'it''s ?' AND ts >= $2"
  );
  // 压测超过 1024 条不同 SQL，确保有界缓存驱逐后仍 100% 精确
  for (let i = 0; i < 1500; i++) {
    const sql = `SELECT ${i} FROM rooms WHERE room_id = ? AND fans > ? AND note = 'q?${i}'`;
    const expected = `SELECT ${i} FROM rooms WHERE room_id = $1 AND fans > $2 AND note = 'q?${i}'`;
    assert.equal(toPgSql(sql), expected);
    assert.equal(toPgSql(sql), expected); // 命中缓存再次验证
  }
});

test('Phase2 unit: db.mjs initPgSchema defines all 4 Phase 2 tables and 11 lightweight indexes without redundant full chat indexes', async () => {
  const dbSrc = await readFile(new URL('../db.mjs', import.meta.url), 'utf8');
  for (const tbl of [
    'room_minute_stats',
    'daily_room_user_stats',
    'rollup_watermarks',
    'sliding_window_snapshots',
  ]) {
    assert.match(dbSrc, new RegExp(`CREATE TABLE IF NOT EXISTS ${tbl}\\b`), `missing table ${tbl}`);
  }
  for (const idx of [
    'idx_room_minute_stats_ts',
    'idx_daily_room_user_stats_day_uid',
    'idx_daily_room_user_stats_room_day',
    'idx_online_samples_ts',
    'idx_exp_samples_ts',
    'idx_exp_samples_room_ts_id',
    'idx_live_sessions_open',
    'idx_star_checkins_star_voter',
    'idx_star_votes_star_voter',
    'idx_member_huya_codes_reset',
    'idx_wall_notes_ip_created',
    'idx_member_exam_completed',
    'idx_users_last_seen',
    'idx_chats_verify_ts',
    'idx_chats_content_trgm_public',
  ]) {
    assert.ok(dbSrc.includes(idx), `missing index ${idx} in db.mjs`);
  }
  for (const dropped of REDUNDANT_CHAT_INDEXES) {
    assert.ok(!dbSrc.includes(`CREATE INDEX IF NOT EXISTS ${dropped} `), `redundant full chat index ${dropped} should not be created on fresh schema`);
  }
});

test('Phase2 unit: rollupDay executes keyword scans outside withTx, honors serial=true, skips scans when roomKeywordsMap is provided, and applies 10s midnight halo', async () => {
  const dayStr = '2026-12-19';
  const { start: from, end: to } = dayBoundsMs(dayStr);

  // 场景 A：跨午夜 23:59:59.500 (Day D) 门票 -> 00:00:01.000 (Day D+1) 伴生/系统奖品
  // 使用非白名单未知门票 + 虎牙系统派奖 pay_id（第 15-16 位为 '00'）验证自动归因跨午夜光晕！
  const ticketTs = to - 500;       // 23:59:59.500 (inside 2026-12-19)
  const prizeTs = to + 1000;       // 00:00:01.000 (inside 2026-12-20, within +10s halo)
  const sysPayId = '12345678901234009999';
  const haloGifts = [
    { id: 1, ts: ticketTs, room_id: '10188', uid: 'u1', item_id: 99001, item_name: '神秘盲盒票', count: 1, amount_fen: 10000, pay_id: 'client-pay-1' },
    { id: 2, ts: prizeTs, room_id: '10188', uid: 'u1', item_id: 99002, item_name: '神秘奖品', count: 1, amount_fen: 25000, pay_id: sysPayId },
  ];

  function createMockDb(captured) {
    let activeCalls = 0;
    return {
      async qAll(sql, ...params) {
        activeCalls++;
        captured.maxConcurrency = Math.max(captured.maxConcurrency, activeCalls);
        captured.outsideQueries.push({ sql, params });
        try {
          await new Promise((r) => setTimeout(r, 2));
          if (/FROM rooms/.test(sql)) return [{ room_id: '10188' }];
          if (/room-audience/.test(sql)) {
            return [{ room_id: '10188', c: 5, gift_count: 1, u: 2, gift_users: 1, active_users: 2 }];
          }
          if (/FROM gifts WHERE ts >= \? AND ts < \? AND amount_fen > 0/.test(sql)) {
            captured.giftParams = params;
            return haloGifts.filter((g) => g.ts >= params[0] && g.ts < params[1]);
          }
          if (/FROM online_samples/.test(sql)) return [{ room_id: '10188', p: 888 }];
          if (/FROM live_sessions/.test(sql)) return [{ room_id: '10188', sec: 60000 }];
          if (/exp-revenue-lag/.test(sql)) return [{ room_id: '10188', delta_exp: 25, latest_exp: 500, points: 3, has_anchor: true }];
          if (/SELECT content FROM chats/.test(sql)) {
            captured.keywordScans++;
            return [{ content: '牛牛冲' }, { content: '牛牛冲' }, { content: '加油' }];
          }
          return [];
        } finally {
          activeCalls--;
        }
      },
      async withTx(fn) {
        const tx = {
          async qAll(sql, ...params) {
            captured.txSelects.push({ sql, params });
            return [];
          },
          async qGet(sql, ...params) {
            captured.txSelects.push({ sql, params });
            return undefined;
          },
          async qRun(sql, ...params) {
            captured.txWrites.push({ sql, params });
            return { rowCount: 1, rows: [] };
          },
        };
        return await fn(tx);
      },
    };
  }

  // Case 1: 未传 roomKeywordsMap -> 关键词查询必须在 withTx 外部执行，且默认严格串行
  const c1 = { maxConcurrency: 0, outsideQueries: [], txSelects: [], txWrites: [], keywordScans: 0, giftParams: null };
  const written1 = await rollupDay(createMockDb(c1), dayStr, { nowMs: to + 60000 });
  assert.equal(written1, 1);
  assert.equal(c1.maxConcurrency, 1, 'rollupDay should execute reads serially by default');
  assert.equal(c1.txSelects.length, 0, 'no SELECT queries allowed inside withTx');
  assert.equal(c1.keywordScans, 1, 'keyword scan runs once outside withTx when roomKeywordsMap omitted');
  assert.deepEqual(c1.giftParams, [from - GIFT_HALO_MS, to + GIFT_HALO_MS], 'gift query must include +-10s halo');
  assert.equal(c1.txWrites.length, 1);
  // Day D 门票被正确归类为 ticket（outputFen = 0），不能被双算为直刷产出！
  assert.equal(c1.txWrites[0].params[2], 0, 'cross-midnight ticket outputFen on Day D must be 0');
  assert.equal(c1.txWrites[0].params[3], 250, 'expRevenueFen = delta_exp * 10');
  assert.equal(c1.txWrites[0].params[13], '牛牛冲');

  // Case 2: 传入 roomKeywordsMap -> 彻底跳过 LIMIT 3000 弹幕扫描，并使用 sketch 热词
  const c2 = { maxConcurrency: 0, outsideQueries: [], txSelects: [], txWrites: [], keywordScans: 0, giftParams: null };
  const kwMap = new Map([['10188', [{ word: 'SpaceSaving热词', count: 42 }]]]);
  const written2 = await rollupDay(createMockDb(c2), dayStr, { nowMs: to + 60000, roomKeywordsMap: kwMap });
  assert.equal(written2, 1);
  assert.equal(c2.keywordScans, 0, 'must skip all LIMIT 3000 chat scans when roomKeywordsMap is passed');
  assert.equal(c2.txSelects.length, 0);
  assert.equal(c2.txWrites[0].params[13], 'SpaceSaving热词');

  // Case 3: Day D+1（2026-12-20）看到前日 23:59:59.5 门票光晕，正确将 00:00:01.0 奖品产出计入 Day D+1
  const c3 = { maxConcurrency: 0, outsideQueries: [], txSelects: [], txWrites: [], keywordScans: 0, giftParams: null };
  await rollupDay(createMockDb(c3), '2026-12-20', { nowMs: to + DAY_MS + 60000, roomKeywordsMap: kwMap });
  assert.equal(c3.txWrites[0].params[2], 25000, 'cross-midnight prize outputFen on Day D+1 must be 25000');
});

test('Phase2 unit: migrate-phase2.mjs argument parsing and dry-run plan generation', async () => {
  const parsed = parseMigrateArgs([
    '--drop-redundant-chat-indexes',
    '--shrink-chats-trgm',
    '--backfill-days=7',
    '--yield-ms=0',
    '--dry-run',
  ]);
  assert.deepEqual(parsed, {
    dropRedundantChatIndexes: true,
    shrinkChatsTrgm: true,
    dropChatsTrgm: false,
    backfillDays: 7,
    yieldMs: 0,
    dryRun: true,
  });

  const logs = [];
  const res = await runPhase2Migration(null, {
    ...parsed,
    nowMs: Date.parse('2026-12-19T18:00:00+08:00'),
    log: (m) => logs.push(m),
  });
  assert.equal(res.dryRun, true);
  assert.equal(res.days.length, 7);
  assert.equal(res.days[0], '2026-12-13');
  assert.equal(res.days[6], '2026-12-19');
  assert.equal(res.snapshotsRefreshed, false);

  // 所有新增/删除索引都必须使用 CONCURRENTLY
  const indexStmts = res.statements.filter((s) => s.phase !== 'table');
  assert.equal(indexStmts.length, PHASE2_CONCURRENT_INDEXES.length + REDUNDANT_CHAT_INDEXES.length + 2);
  for (const s of indexStmts) {
    assert.match(s.sql, /\bCONCURRENTLY\b/, `index DDL must be CONCURRENTLY: ${s.sql}`);
  }
  assert.ok(logs.some((l) => l.includes('DRY-RUN')));

  // --drop-chats-trgm 独立选项（不重建 GIN）
  const dropOnlyPlan = buildMigrationPlan({ dropChatsTrgm: true, backfillDays: 0 });
  assert.ok(dropOnlyPlan.statements.some((s) => s.phase === 'drop_trgm' && s.sql.includes('DROP INDEX CONCURRENTLY IF EXISTS idx_chats_content_trgm')));
  assert.ok(!dropOnlyPlan.statements.some((s) => s.sql.includes('idx_chats_content_trgm_public')));
  assert.equal(MIGRATE_ADVISORY_LOCK_KEY, 'nncm_phase2_migrate');
  assert.match(expRevenueLagSql, /LAG\(exp\) OVER w/);
});

// ============================================================
// 2. 真实 PostgreSQL 16 集成测试（设置 NNCM_TEST_DATABASE_URL 时运行）
// ============================================================

const TEST_DB_URL = process.env.NNCM_TEST_DATABASE_URL || '';

async function withIsolatedPgSchema(run) {
  const url = new URL(TEST_DB_URL);
  assert.equal(url.hostname, '127.0.0.1', 'NNCM_TEST_DATABASE_URL must point to 127.0.0.1');
  assert.equal(url.pathname, '/nncm_test', 'NNCM_TEST_DATABASE_URL must use disposable /nncm_test database');
  const schema = 'phase2_' + randomUUID().replaceAll('-', '');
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

// 原始 JS 口径参考实现（用于校验 SQL LAG() 100% 比特级一致）
async function referenceComputeExpRevenueMap(db, from, to) {
  const out = new Map();
  const rows = await db.qAll(
    'SELECT room_id, ts, exp FROM exp_samples WHERE ts >= ? AND ts < ? ORDER BY room_id, ts ASC, id ASC',
    from, to
  );
  if (!rows.length) return out;
  const anchors = await db.qAll(
    'SELECT DISTINCT ON (room_id) room_id, exp FROM exp_samples WHERE ts < ? ORDER BY room_id, ts DESC, id DESC',
    from
  );
  const anchorMap = new Map(anchors.map((a) => [String(a.room_id), Number(a.exp) || 0]));
  const byRoom = new Map();
  for (const r of rows) {
    const rid = String(r.room_id);
    if (!byRoom.has(rid)) byRoom.set(rid, []);
    byRoom.get(rid).push(Number(r.exp) || 0);
  }
  for (const [rid, exps] of byRoom.entries()) {
    const anchorVal = anchorMap.get(rid) || 0;
    const hasAnchor = anchorVal > 0;
    let prev = hasAnchor ? anchorVal : null;
    let deltaExp = 0;
    let points = hasAnchor ? 1 : 0;
    for (const cur of exps) {
      if (!(cur > 0)) continue;
      points++;
      if (prev != null && cur > prev) deltaExp += (cur - prev);
      prev = cur;
    }
    if (points >= 2) {
      out.set(rid, { expRevenueFen: deltaExp * 10, latestExp: prev || 0, points, hasAnchor });
    }
  }
  return out;
}

test('Phase2 PG16: computeExpRevenueMap SQL LAG() matches JS reference bit-for-bit', { skip: !TEST_DB_URL && 'Set NNCM_TEST_DATABASE_URL to run PG16 integration tests' }, async () => {
  await withIsolatedPgSchema(async (db) => {
    const { start: from, end: to } = dayBoundsMs('2026-12-19');
    await db.pool.query(`
      INSERT INTO exp_samples(room_id, ts, exp) VALUES
        -- Room A: pre-boundary anchor 100 -> 150 -> 0 (glitch) -> 180 -> 90 (reset/drop) -> 130
        ('rA', ${from - 5000}, 100),
        ('rA', ${from + 1000}, 150),
        ('rA', ${from + 2000}, 0),
        ('rA', ${from + 3000}, 180),
        ('rA', ${from + 4000}, 90),
        ('rA', ${from + 5000}, 130),
        -- Room B: pre-boundary positive then zero immediately before boundary (hasAnchor must be false!)
        ('rB', ${from - 9000}, 500),
        ('rB', ${from - 1000}, 0),
        ('rB', ${from + 1000}, 200),
        ('rB', ${from + 2000}, 260),
        -- Room C: single positive point + anchor (points=2, included!)
        ('rC', ${from - 3000}, 110),
        ('rC', ${from}, 120),
        -- Room D: single positive point without anchor (points=1, excluded!)
        ('rD', ${from + 5000}, 300),
        -- Room E: same timestamp tie-break by id
        ('rE', ${from + 1000}, 50),
        ('rE', ${from + 1000}, 80),
        ('rE', ${from + 1000}, 70),
        ('rE', ${from + 1000}, 95),
        -- Room F: only pre-boundary row, nothing in window (excluded!)
        ('rF', ${from - 1000}, 999);
    `);

    const expected = await referenceComputeExpRevenueMap(db, from, to);
    const actual = await computeExpRevenueMap(db, from, to);
    assert.deepEqual([...actual.entries()].sort(), [...expected.entries()].sort());
    assert.deepEqual(actual.get('rA'), { expRevenueFen: (50 + 30 + 40) * 10, latestExp: 130, points: 5, hasAnchor: true });
    assert.deepEqual(actual.get('rB'), { expRevenueFen: 60 * 10, latestExp: 260, points: 2, hasAnchor: false });
    assert.deepEqual(actual.get('rC'), { expRevenueFen: 10 * 10, latestExp: 120, points: 2, hasAnchor: true });
    assert.equal(actual.has('rD'), false);
    assert.deepEqual(actual.get('rE'), { expRevenueFen: (30 + 25) * 10, latestExp: 95, points: 4, hasAnchor: false });
    assert.equal(actual.has('rF'), false);
  });
});

test('Phase2 PG16: midnight 23:59:59.5 -> 00:00:01.0 halo, rollupDayUsers, rollupDayMinuteStats, and sliding_window_snapshots exact COUNT(DISTINCT uid) parity', { skip: !TEST_DB_URL && 'Set NNCM_TEST_DATABASE_URL to run PG16 integration tests' }, async () => {
  await withIsolatedPgSchema(async (db) => {
    const day1 = '2026-12-18';
    const day2 = '2026-12-19';
    const dayPrev = '2026-12-10';
    const b1 = dayBoundsMs(day1);
    const b2 = dayBoundsMs(day2);
    const bPrev = dayBoundsMs(dayPrev);
    const nowMs = b2.start + 18 * 3600 * 1000;

    await db.pool.query(`
      INSERT INTO rooms(room_id, nick) VALUES ('10188', '甲'), ('116864', '乙');
      -- Cross-midnight blind-box ticket at 23:59:59.500 (day1) + system prize at 00:00:01.000 (day2)
      INSERT INTO gifts(room_id, ts, uid, item_id, item_name, count, amount_fen, pay_id) VALUES
        ('10188', ${b1.end - 500}, 'u_whale', 99001, '跨夜盲盒票', 1, 10000, 'cli-001'),
        ('10188', ${b2.start + 1000}, 'u_whale', 99002, '跨夜盲盒奖', 1, 30000, '12345678901234001111'),
        -- Free gift on day2 (counts toward gift_users / active_users)
        ('116864', ${b2.start + 5000}, 'u_free', 1, '虎粮', 1, 0, ''),
        -- Prev 7d window gift on dayPrev
        ('10188', ${bPrev.start + 5000}, 'u_old', 30000001, '直刷礼物', 1, 5000, '');

      INSERT INTO chats(room_id, ts, uid, content, is_verify) VALUES
        ('10188', ${b1.start + 1000}, 'u_whale', '牛牛冲', 0),
        ('10188', ${b1.start + 2000}, 'u_whale', '牛牛冲', 0),
        ('10188', ${b1.start + 3000}, 'u_chat', '哈哈', 0),
        ('10188', ${b1.start + 4000}, 'u_verify', '牛牛认证 123456', 1),
        ('10188', ${b2.start + 1000}, 'u_chat', '早安', 0),
        ('116864', ${b2.start + 2000}, 'u_chat', '跨房水友', 0),
        ('116864', ${b2.start + 3000}, '', '匿名弹幕', 0),
        ('10188', ${bPrev.start + 1000}, 'u_old', '上周弹幕', 0);

      INSERT INTO online_samples(room_id, ts, online) VALUES
        ('10188', ${b2.start + 1000}, 1200),
        ('10188', ${b2.start + 30000}, 1500);

      INSERT INTO live_sessions(room_id, uid, start_ts, end_ts) VALUES
        ('10188', 1, ${b2.start + 15000}, ${b2.start + 135000});
    `);

    for (const d of [dayPrev, day1, day2]) {
      await rollupDayUsers(db, d);
      await rollupDayMinuteStats(db, d, { nowMs });
      await rollupDay(db, d, { nowMs });
    }

    // 校验跨午夜归因精确性：Day 1 门票 spend=10000 output=0 ticket=10000；Day 2 奖品 spend=0 output=30000 prize=30000
    const uDay1 = await db.qGet("SELECT * FROM daily_room_user_stats WHERE day = ? AND room_id = '10188' AND uid = 'u_whale'", day1);
    assert.deepEqual(
      [uDay1.spend_fen, uDay1.output_fen, uDay1.ticket_fen, uDay1.prize_fen],
      [10000, 0, 10000, 0]
    );
    const uDay2 = await db.qGet("SELECT * FROM daily_room_user_stats WHERE day = ? AND room_id = '10188' AND uid = 'u_whale'", day2);
    assert.deepEqual(
      [uDay2.spend_fen, uDay2.output_fen, uDay2.ticket_fen, uDay2.prize_fen],
      [0, 30000, 0, 30000]
    );
    const d1Room = await db.qGet("SELECT revenue_fen FROM daily_room_stats WHERE day = ? AND room_id = '10188'", day1);
    const d2Room = await db.qGet("SELECT revenue_fen, live_seconds, peak_online FROM daily_room_stats WHERE day = ? AND room_id = '10188'", day2);
    assert.equal(d1Room.revenue_fen, 0);
    assert.equal(d2Room.revenue_fen, 30000);
    assert.equal(d2Room.live_seconds, 120);
    assert.equal(d2Room.peak_online, 1500);

    // 校验 room_minute_stats 汇总与 live_seconds 跨分钟切分（15s..135s -> 45s + 60s + 15s = 120s）
    const minAgg = await db.qGet(
      `SELECT SUM(revenue_fen)::bigint AS rev, SUM(spend_fen)::bigint AS spend, SUM(live_seconds)::int AS sec, MAX(peak_online)::int AS pk
       FROM room_minute_stats WHERE room_id = '10188' AND bucket_ts >= ? AND bucket_ts < ?`,
      b2.start, b2.end
    );
    assert.deepEqual(minAgg, { rev: 30000, spend: 0, sec: 120, pk: 1500 });

    // 校验 sliding_window_snapshots 7d / 30d / prev 与原始 chats UNION gifts 精确 COUNT(DISTINCT uid) 100% 一致
    const snaps = await refreshSlidingWindowSnapshots(db, nowMs);
    assert.ok(snaps['overview:7d'] && snaps['overview:30d'] && snaps['overview:7d:prev'] && snaps['overview:30d:prev']);

    // 7d: u_whale (chat+gift), u_chat (chat across 2 rooms), u_free (free gift) => 3 unique active_users, 2 chatters, 2 gifters
    const raw7dFrom = b2.start - 6 * DAY_MS;
    const raw7d = await db.qGet(
      `SELECT
         COUNT(DISTINCT uid)::int AS active_users,
         COUNT(DISTINCT uid) FILTER (WHERE is_chat)::int AS active_chatters,
         COUNT(DISTINCT uid) FILTER (WHERE NOT is_chat)::int AS active_gifters
       FROM (
         SELECT uid, true AS is_chat FROM chats WHERE ts >= ? AND ts < ? AND is_verify = 0 AND uid IS NOT NULL AND uid <> ''
         UNION ALL
         SELECT uid, false AS is_chat FROM gifts WHERE ts >= ? AND ts < ? AND uid IS NOT NULL AND uid <> ''
       ) e`,
      raw7dFrom, b2.end, raw7dFrom, b2.end
    );
    assert.equal(snaps['overview:7d'].active_users, raw7d.active_users);
    assert.equal(snaps['overview:7d'].active_chatters, raw7d.active_chatters);
    assert.equal(snaps['overview:7d'].active_gifters, raw7d.active_gifters);
    assert.equal(snaps['overview:7d'].active_users, 3);
    // 7d:prev 包含 dayPrev 的 u_old
    assert.equal(snaps['overview:7d:prev'].active_users, 1);
    // 30d 包含 u_whale, u_chat, u_free, u_old => 4
    assert.equal(snaps['overview:30d'].active_users, 4);

    // 验证已持久化到 sliding_window_snapshots 表
    const stored = await db.qGet("SELECT window_key, as_of_ts, payload_json FROM sliding_window_snapshots WHERE window_key = 'overview:7d'");
    assert.equal(stored.as_of_ts, nowMs);
    assert.equal(stored.payload_json.active_users, 3);
  });
});

test('Phase2 PG16: rollupIncrementalTick advances watermarks serially, stays idempotent, and migrate-phase2 runs cleanly end-to-end', { skip: !TEST_DB_URL && 'Set NNCM_TEST_DATABASE_URL to run PG16 integration tests' }, async () => {
  await withIsolatedPgSchema(async (db) => {
    const todayStr = '2026-12-19';
    const b = dayBoundsMs(todayStr);
    const now1 = b.start + 3600 * 1000;
    const now2 = now1 + 60 * 1000; // < 5 min -> snapshots should NOT refresh on tick 2
    const now3 = now1 + 6 * 60 * 1000; // >= 5 min -> snapshots SHOULD refresh on tick 3

    await db.pool.query(`
      INSERT INTO rooms(room_id, nick) VALUES ('10188', '甲');
      INSERT INTO chats(room_id, ts, uid, content, is_verify) VALUES
        ('10188', ${b.start + 1000}, 'u1', '第一条', 0),
        ('10188', ${b.start + 2000}, 'u2', '验证', 1);
      INSERT INTO gifts(room_id, ts, uid, item_id, item_name, count, amount_fen, pay_id) VALUES
        ('10188', ${b.start + 1500}, 'u1', 30000001, '直刷', 1, 2000, '');
      INSERT INTO online_samples(room_id, ts, online) VALUES ('10188', ${b.start + 1500}, 300);
      INSERT INTO exp_samples(room_id, ts, exp) VALUES
        ('10188', ${b.start - 5000}, 100),
        ('10188', ${b.start + 1500}, 125);
    `);

    const kwMap = new Map([['10188', [{ word: '实时热词', count: 9 }]]]);
    const t1 = await rollupIncrementalTick(db, { nowMs: now1, roomKeywordsMap: kwMap });
    assert.equal(t1.chatsProcessed, 2);
    assert.equal(t1.giftsProcessed, 1);
    assert.equal(t1.onlineProcessed, 1);
    assert.equal(t1.expProcessed, 1);
    assert.equal(t1.snapshotsRefreshed, true);

    // 重复执行（无新数据）必须完全幂等且不重复累加
    const t2 = await rollupIncrementalTick(db, { nowMs: now2, roomKeywordsMap: kwMap });
    assert.equal(t2.chatsProcessed, 0);
    assert.equal(t2.giftsProcessed, 0);
    assert.equal(t2.snapshotsRefreshed, false);

    // 写入第二批增量数据并验证累加
    await db.pool.query(`
      INSERT INTO chats(room_id, ts, uid, content, is_verify) VALUES
        ('10188', ${b.start + 65000}, 'u3', '第二批', 0);
      INSERT INTO exp_samples(room_id, ts, exp) VALUES
        ('10188', ${b.start + 65000}, 0),
        ('10188', ${b.start + 66000}, 145);
    `);
    const t3 = await rollupIncrementalTick(db, { nowMs: now3, roomKeywordsMap: kwMap });
    assert.equal(t3.chatsProcessed, 1);
    assert.equal(t3.expProcessed, 2);
    assert.equal(t3.snapshotsRefreshed, true);

    const daily = await db.qGet("SELECT * FROM daily_room_stats WHERE day = ? AND room_id = '10188'", todayStr);
    assert.equal(daily.chats, 2); // 排除 is_verify=1
    assert.equal(daily.chat_users, 2); // u1, u3
    assert.equal(daily.active_users, 2);
    assert.equal(daily.revenue_fen, 2000);
    assert.equal(daily.exp_revenue_fen, 450); // (125-100 + 145-125)*10
    assert.equal(daily.peak_online, 300);
    assert.equal(daily.top_keyword, '实时热词');

    // 验证水位线读写 API
    await setWatermark(db, 'finalized_day', { lastId: 0, lastTs: b.start, valueText: '2026-12-18' });
    const wm = await getWatermark(db, 'finalized_day');
    assert.equal(wm.valueText, '2026-12-18');

    // 模拟旧库存在 3 个冗余全表 chats 索引 + 全表 idx_chats_content_trgm，验证 migrate-phase2.mjs 在线替换与重复执行幂等
    await db.pool.query(`
      CREATE INDEX IF NOT EXISTS idx_chats_ts_room_uid ON chats(ts DESC, room_id, uid);
      CREATE INDEX IF NOT EXISTS idx_chats_room_ts_uid ON chats(room_id, ts, uid);
      CREATE INDEX IF NOT EXISTS idx_chats_uid_ts ON chats(uid, ts DESC);
      CREATE INDEX IF NOT EXISTS idx_chats_content_trgm ON chats USING GIN (content gin_trgm_ops);
    `);
    const mig1 = await runPhase2Migration(db, {
      dropRedundantChatIndexes: true,
      shrinkChatsTrgm: true,
      backfillDays: 2,
      yieldMs: 0,
      nowMs: now3,
      log: () => {},
    });
    assert.equal(mig1.dryRun, false);
    assert.equal(mig1.backfilledDays.length, 2);
    assert.equal(mig1.snapshotsRefreshed, true);

    // 验证 3 个冗余全表索引与旧 GIN 已删除，且新部分 GIN 存在
    const idxRows = await db.qAll(
      `SELECT indexname FROM pg_indexes WHERE schemaname = current_schema() AND tablename = 'chats'`
    );
    const idxNames = new Set(idxRows.map((r) => r.indexname));
    for (const dropped of REDUNDANT_CHAT_INDEXES) {
      assert.equal(idxNames.has(dropped), false, `${dropped} should have been dropped`);
    }
    assert.equal(idxNames.has('idx_chats_content_trgm'), false);
    assert.equal(idxNames.has('idx_chats_content_trgm_public'), true);
    assert.equal(idxNames.has('idx_chats_verify_ts'), true);

    // 再次执行 migrate-phase2.mjs 必须完全幂等（含 advisory lock 正确释放）
    const mig2 = await runPhase2Migration(db, {
      dropRedundantChatIndexes: true,
      shrinkChatsTrgm: true,
      backfillDays: 1,
      yieldMs: 0,
      nowMs: now3,
      log: () => {},
    });
    assert.equal(mig2.backfilledDays.length, 1);
  });
});
