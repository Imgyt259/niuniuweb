import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

import { runAnalysis } from '../analysis-control.mjs';
import { createDbPool } from '../db.mjs';
import {
  ATTR_LOOKBACK_MS,
  DAY_MS,
  MAX_HIGHLIGHT_SPAN_MS,
  SH_OFFSET_MS,
  attrLookbackFrom,
  attributeGiftsInWindow,
  dayBoundsMs,
  formatYmd,
  getExpFullStartMs,
  highlightSamples,
  mergeHighlightSpikes,
  mergePaidGiftsForAttribution,
  persistExpFullStartMs,
  resolveDigestSource,
  rollupDay,
  roomOutputMapFromAttributed,
} from '../rollup.mjs';
import { attributeGifts, maskConsumerNick } from '../spending.mjs';

const serverSrc = fs.readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');

function extractSlice(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  assert.ok(start >= 0, `missing start marker: ${startMarker}`);
  const end = src.indexOf(endMarker, start);
  assert.ok(end > start, `missing end marker: ${endMarker}`);
  return src.slice(start, end);
}

function makeFakeClient(queryImpl) {
  const client = new EventEmitter();
  client.released = [];
  client.queries = [];
  client.query = async (sql, params) => {
    client.queries.push({ sql, params });
    if (queryImpl) return queryImpl(sql, params, client);
    return { rows: [], rowCount: 0 };
  };
  client.release = (err) => {
    client.released.push(err);
  };
  return client;
}

// ============================================================================
// 1. db.mjs: client error listeners, destroyErr, idle session retirement, opts.pool
// ============================================================================

test('db: non-budget qAll attaches/detaches error listener and destroys client on client error or PG conn error', async () => {
  // Case 1: clean read detaches listener and releases without destroyErr
  const cleanClient = makeFakeClient(async () => ({ rows: [{ ok: 1 }] }));
  const cleanPool = Object.assign(new EventEmitter(), {
    options: { max: 4 },
    waitingCount: 0,
    async connect() { return cleanClient; },
  });
  const dbClean = createDbPool({ pool: cleanPool });
  const rows = await dbClean.qAll('SELECT 1 AS ok');
  assert.deepEqual(rows, [{ ok: 1 }]);
  assert.equal(cleanClient.listenerCount('error'), 0, 'error listener must be detached on release');
  assert.equal(cleanClient.released.length, 1);
  assert.equal(cleanClient.released[0], undefined);

  // Case 2: active client emits 'error' mid-query -> caught without uncaughtException, destroyed with err
  const errClient = makeFakeClient(async (_sql, _params, c) => {
    const boom = Object.assign(new Error('Connection terminated unexpectedly'), { code: '57P01' });
    c.emit('error', boom);
    throw boom;
  });
  const errPool = Object.assign(new EventEmitter(), {
    options: { max: 4 },
    waitingCount: 0,
    async connect() { return errClient; },
  });
  const dbErr = createDbPool({ pool: errPool });
  await assert.rejects(dbErr.qAll('SELECT 1'), /Connection terminated/);
  assert.equal(errClient.listenerCount('error'), 0);
  assert.equal(errClient.released.length, 1);
  assert.ok(errClient.released[0] instanceof Error);

  // Case 3: PG connection error from query rejection without 'error' event -> still passes destroyErr
  const connErrClient = makeFakeClient(async () => {
    throw Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' });
  });
  const connErrPool = Object.assign(new EventEmitter(), {
    options: { max: 4 },
    waitingCount: 0,
    async connect() { return connErrClient; },
  });
  const dbConnErr = createDbPool({ pool: connErrPool });
  await assert.rejects(dbConnErr.qAll('SELECT 1'), /socket hang up/);
  assert.equal(connErrClient.listenerCount('error'), 0);
  assert.equal(connErrClient.released.length, 1);
  assert.equal(connErrClient.released[0]?.code, 'ECONNRESET');
});

test('db: readSessions attaches/detaches error listener, retires broken idle sessions, and passes destroyErr on rollback error', async () => {
  // Case 1: Idle analysis session emits 'error' -> retired immediately; next query acquires a fresh client
  const c1 = makeFakeClient(async (sql) => {
    if (String(sql).startsWith('SELECT 1')) return { rows: [{ v: 1 }] };
    return { rows: [] };
  });
  const c2 = makeFakeClient(async (sql) => {
    if (String(sql).startsWith('SELECT 2')) return { rows: [{ v: 2 }] };
    return { rows: [] };
  });
  const queue = [c1, c2];
  const pool = Object.assign(new EventEmitter(), {
    options: { max: 4 },
    waitingCount: 0,
    async connect() {
      const next = queue.shift();
      assert.ok(next, 'unexpected connect');
      return next;
    },
  });
  const db = createDbPool({ pool });

  await runAnalysis(async () => {
    const r1 = await db.qAll('SELECT 1 AS v');
    assert.deepEqual(r1, [{ v: 1 }]);
    assert.equal(c1.listenerCount('error'), 1, 'listener must remain active while session sits idle');

    // Simulate PG killing the idle analysis connection
    const idleErr = Object.assign(new Error('terminating connection due to administrator command'), { code: '57P01' });
    c1.emit('error', idleErr);
    assert.equal(c1.released.length, 1, 'broken idle session must be retired immediately');
    assert.strictEqual(c1.released[0], idleErr);
    assert.equal(c1.listenerCount('error'), 0, 'listener must be detached when idle session is retired');

    // Subsequent query inside same analysis must acquire c2 instead of reusing dead c1
    const r2 = await db.qAll('SELECT 2 AS v');
    assert.deepEqual(r2, [{ v: 2 }]);
  }, { long: false });

  assert.equal(c1.released.length, 1, 'retired session must not be double-released on close()');
  assert.equal(c2.released.length, 1);
  assert.equal(c2.released[0], undefined);
  assert.equal(c2.listenerCount('error'), 0);
  assert.ok(c2.queries.some((q) => q.sql === 'ROLLBACK'));

  // Case 2: Query error + ROLLBACK failure -> passes rollback error as destroyErr
  const rbBoom = new Error('rollback failed');
  const c3 = makeFakeClient(async (sql) => {
    if (String(sql).startsWith('SELECT bad')) throw new Error('syntax error');
    if (sql === 'ROLLBACK') throw rbBoom;
    return { rows: [] };
  });
  const pool3 = Object.assign(new EventEmitter(), {
    options: { max: 4 },
    waitingCount: 0,
    async connect() { return c3; },
  });
  const db3 = createDbPool({ pool: pool3 });
  await assert.rejects(
    runAnalysis(() => db3.qAll('SELECT bad'), { long: false }),
    /syntax error/
  );
  assert.equal(c3.listenerCount('error'), 0);
  assert.equal(c3.released.length, 1);
  assert.strictEqual(c3.released[0], rbBoom);
});

test('db: withTx destroys client when ROLLBACK fails and always detaches error listener', async () => {
  const rbErr = new Error('rollback broken');
  const c = makeFakeClient(async (sql) => {
    if (sql === 'ROLLBACK') throw rbErr;
    return { rows: [] };
  });
  const pool = Object.assign(new EventEmitter(), {
    options: { max: 4 },
    waitingCount: 0,
    async connect() { return c; },
  });
  const db = createDbPool({ pool });
  await assert.rejects(
    db.withTx(async () => { throw new Error('app failure'); }),
    /app failure/
  );
  assert.equal(c.listenerCount('error'), 0);
  assert.equal(c.released.length, 1);
  assert.strictEqual(c.released[0], rbErr);
});

// ============================================================================
// 2. rollup.mjs: UTC+8 bounds, lookback attribution, mergePaidGifts,
//    mergeHighlightSpikes, resolveDigestSource, read-only getExpFullStartMs,
//    persistExpFullStartMs, highlightSamples hiddenUids
// ============================================================================

test('rollup: formatYmd and dayBoundsMs use explicit UTC+8 arithmetic and reject invalid calendar dates', () => {
  assert.equal(SH_OFFSET_MS, 8 * 3600 * 1000);
  const b = dayBoundsMs('2026-03-01');
  assert.deepEqual(b, {
    start: Date.UTC(2026, 1, 28, 16, 0, 0, 0),
    end: Date.UTC(2026, 2, 1, 16, 0, 0, 0),
  });
  assert.equal(formatYmd(b.start), '2026-03-01');
  assert.equal(formatYmd(b.start - 1), '2026-02-28');
  assert.equal(dayBoundsMs('2026-02-30'), null);
  assert.equal(dayBoundsMs('2024-02-29').start, Date.UTC(2024, 1, 28, 16, 0, 0, 0));
});

test('rollup: attrLookbackFrom + attributeGiftsInWindow + roomOutputMapFromAttributed accurately attribute cross-boundary blind-box gifts', (t) => {
  assert.equal(ATTR_LOOKBACK_MS, 6000);
  assert.equal(attrLookbackFrom(10000), 4000);
  assert.equal(attrLookbackFrom(2000), 0);
  assert.equal(attrLookbackFrom(0), 0);

  const dir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-fix-attr-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const catPath = path.join(dir, 'cat.json');
  fs.writeFileSync(catPath, JSON.stringify({
    attribution_window_ms: 5000,
    auto_pair_window_ms: 1500,
    direct_whitelist_ids: [100],
    activities: [
      { id: 'box', name: '测试盲盒', ticket_ids: [5001], exclusive_prize_ids: [], companion_prize_ids: [5003] },
    ],
  }));

  const from = 1710000000000;
  const to = from + DAY_MS;
  const rows = [
    // Ticket sent 1s BEFORE window start (inside 6s lookback)
    { id: 1, ts: from - 1000, room_id: '10188', uid: 'u1', item_id: 5001, item_name: '盲盒券', count: 1, amount_fen: 10000, pay_id: 'p1' },
    // Companion prize lands 500ms AFTER window start -> MUST be attributed as prize (spend=0, output=25000), NOT direct!
    { id: 2, ts: from + 500, room_id: '10188', uid: 'u1', item_id: 5003, item_name: '伴生奖', count: 1, amount_fen: 25000, pay_id: 'p2' },
    // Normal direct gift inside window
    { id: 3, ts: from + 5000, room_id: '116864', uid: 'u2', item_id: 100, item_name: '荧光棒', count: 1, amount_fen: 3000, pay_id: 'p3' },
  ];

  const attributed = attributeGiftsInWindow(rows, from, to, catPath);
  assert.equal(attributed.length, 2, 'pre-window ticket must be excluded after attribution');
  assert.equal(attributed[0].row.id, 2);
  assert.equal(attributed[0].kind, 'prize');
  assert.equal(attributed[0].spendFen, 0);
  assert.equal(attributed[0].outputFen, 25000);
  assert.equal(attributed[1].row.id, 3);
  assert.equal(attributed[1].kind, 'direct');

  const byRoom = roomOutputMapFromAttributed(attributed);
  assert.deepEqual(byRoom.get('10188'), { outputFen: 25000, spendFen: 0, ticketFen: 0, prizeFen: 25000, directFen: 0 });
  assert.deepEqual(byRoom.get('116864'), { outputFen: 3000, spendFen: 3000, ticketFen: 0, prizeFen: 0, directFen: 3000 });
});

test('rollup: mergePaidGiftsForAttribution deduplicates by id, skips free gifts, and fills fallbackRoomId', () => {
  const paid = [
    { id: 10, ts: 1000, room_id: '10188', uid: 'u1', item_id: 5001, amount_fen: 1000 },
  ];
  const recent = [
    { id: 10, ts: 1000, room_id: '10188', uid: 'u1', item_id: 5001, amount_fen: 1000 }, // duplicate
    { id: 11, ts: 1200, room_id: '', uid: 'u1', item_id: 5003, amount_fen: 2500, pay_id: 'p11' }, // newly flushed paid
    { id: 12, ts: 1300, room_id: '10188', uid: 'u2', item_id: 1, amount_fen: 0 }, // free gift
  ];
  const merged = mergePaidGiftsForAttribution(paid, recent, '10188');
  assert.equal(merged.length, 2);
  assert.equal(merged[1].id, 11);
  assert.equal(merged[1].room_id, '10188');
  assert.equal(merged[1].pay_id, 'p11');
});

test('rollup: mergeHighlightSpikes clamps bucket_end/ts to rangeTo and splits merged spans exceeding MAX_HIGHLIGHT_SPAN_MS', () => {
  assert.equal(MAX_HIGHLIGHT_SPAN_MS, 30 * 60 * 1000);
  const rangeFrom = 1710000000000;
  const bucketMs = 60 * 1000;

  // 1. Mid-bucket rangeTo clamps bucket_end and peak ts
  const clamped = mergeHighlightSpikes(
    [{ b: 2, c: 120 }],
    { rangeFrom, rangeTo: rangeFrom + 2 * bucketMs + 15_000, bucketMs, mergeGapBuckets: 2 }
  );
  assert.equal(clamped.length, 1);
  assert.equal(clamped[0].bucket_start, rangeFrom + 2 * bucketMs);
  assert.equal(clamped[0].bucket_end, rangeFrom + 2 * bucketMs + 15_000);
  assert.equal(clamped[0].ts, rangeFrom + 2 * bucketMs + 15_000);
  assert.equal(clamped[0].duration_sec, 15);

  // 2. 45 consecutive hot 1-min buckets split into 30m + 15m (neither exceeds 30 min!)
  const longSpikes = Array.from({ length: 45 }, (_, i) => ({ b: i, c: 100 + (i === 10 ? 50 : 0) }));
  const split = mergeHighlightSpikes(longSpikes, {
    rangeFrom,
    rangeTo: rangeFrom + 60 * bucketMs,
    bucketMs,
    mergeGapBuckets: 2,
    maxSpanMs: MAX_HIGHLIGHT_SPAN_MS,
  });
  assert.equal(split.length, 2);
  assert.equal(split[0].duration_sec, 1800);
  assert.equal(split[0].peakB, 10);
  assert.equal(split[1].duration_sec, 900);
  assert.equal(split[1].firstB, 30);
  assert.equal(split[1].lastB, 44);
});

test('rollup: resolveDigestSource routes >30d archived days with live_sessions to rollup when raw detail is purged', () => {
  // Past day >30d: chats/gifts purged, live_sessions still present, daily_room_stats present -> 'rollup'
  assert.equal(
    resolveDigestSource({ isToday: false, hasRawDetail: false, hasLiveSession: true, hasRollup: true }),
    'rollup'
  );
  // Past day >90d: only daily_room_stats present -> 'rollup'
  assert.equal(
    resolveDigestSource({ isToday: false, hasRawDetail: false, hasLiveSession: false, hasRollup: true }),
    'rollup'
  );
  // Past day within 30d: raw detail exists -> 'live'
  assert.equal(
    resolveDigestSource({ isToday: false, hasRawDetail: true, hasLiveSession: true, hasRollup: true }),
    'live'
  );
  // Past day with only live_session and no rollup -> 'live'
  assert.equal(
    resolveDigestSource({ isToday: false, hasRawDetail: false, hasLiveSession: true, hasRollup: false }),
    'live'
  );
  // Today with activity -> 'live'; empty -> 'none'
  assert.equal(
    resolveDigestSource({ isToday: true, hasRawDetail: false, hasLiveSession: true, hasRollup: false }),
    'live'
  );
  assert.equal(
    resolveDigestSource({ isToday: true, hasRawDetail: false, hasLiveSession: false, hasRollup: false }),
    'none'
  );
});

test('rollup: getExpFullStartMs is strictly read-only, persistExpFullStartMs persists meta ON CONFLICT DO NOTHING, and rollupDay persists before withTx', async () => {
  const firstSampleTs = dayBoundsMs('2026-12-10').start + 5 * 3600 * 1000;
  const expectedMidnight = dayBoundsMs('2026-12-11').start;

  let writeCalls = 0;
  const meta = new Map();
  const db = {
    async qGet(sql) {
      const s = String(sql);
      if (s.includes("key = 'exp_full_start_ms'")) {
        return meta.has('exp_full_start_ms') ? { value: meta.get('exp_full_start_ms') } : undefined;
      }
      if (s.includes('MIN(ts)')) return { t: firstSampleTs };
      return undefined;
    },
    async qRun(sql, ...params) {
      writeCalls += 1;
      assert.match(String(sql), /INSERT INTO meta\(key, value\) VALUES \('exp_full_start_ms', \?\) ON CONFLICT\(key\) DO NOTHING/);
      if (!meta.has('exp_full_start_ms')) meta.set('exp_full_start_ms', String(params[0]));
      return { rowCount: 1 };
    },
  };

  // getExpFullStartMs NEVER writes (safe in BEGIN READ ONLY)
  const readOnlyVal = await getExpFullStartMs(db);
  assert.equal(readOnlyVal, expectedMidnight);
  assert.equal(writeCalls, 0);

  // persistExpFullStartMs persists once
  const persisted1 = await persistExpFullStartMs(db);
  assert.equal(persisted1, expectedMidnight);
  assert.equal(writeCalls, 1);
  assert.equal(meta.get('exp_full_start_ms'), String(expectedMidnight));

  // Second call reads cached meta and skips write
  const persisted2 = await persistExpFullStartMs(db);
  assert.equal(persisted2, expectedMidnight);
  assert.equal(writeCalls, 1);

  // Even if exp_samples later purges old data, getExpFullStartMs keeps persisted meta value
  const dbAfterPurge = {
    async qGet(sql) {
      if (String(sql).includes("key = 'exp_full_start_ms'")) return { value: meta.get('exp_full_start_ms') };
      if (String(sql).includes('MIN(ts)')) return { t: dayBoundsMs('2027-01-15').start };
      return undefined;
    },
  };
  assert.equal(await getExpFullStartMs(dbAfterPurge), expectedMidnight);

  // rollupDay calls persistExpFullStartMs BEFORE entering db.withTx
  const order = [];
  const dayStr = '2026-12-19';
  const dbRollup = {
    async qAll(sql) {
      if (/FROM rooms/.test(sql)) return [{ room_id: '10188' }];
      if (/room-audience/.test(sql)) return [{ room_id: '10188', c: 2, gift_count: 0, u: 1, gift_users: 0, active_users: 1 }];
      return [];
    },
    async qGet(sql) {
      if (String(sql).includes("key = 'exp_full_start_ms'")) return undefined;
      if (String(sql).includes('MIN(ts)')) return { t: firstSampleTs };
      return undefined;
    },
    async qRun(sql) {
      if (String(sql).includes('exp_full_start_ms')) order.push('persistExpFullStartMs');
      return { rowCount: 1 };
    },
    async withTx(fn) {
      order.push('withTx');
      return fn({ qRun: async () => ({ rowCount: 1 }) });
    },
  };
  await rollupDay(dbRollup, dayStr, { nowMs: dayBoundsMs(dayStr).end + 1000, roomKeywordsMap: new Map([['10188', ['热词']]]) });
  assert.deepEqual(order, ['persistExpFullStartMs', 'withTx']);
});

test('rollup: highlightSamples excludes hiddenUids in SQL when non-empty and omits clause when empty', async () => {
  const calls = [];
  const db = {
    async qAll(sql, ...params) {
      calls.push({ sql: String(sql), params });
      return [{ n: 1, content: '公开弹幕' }];
    },
  };
  const events = [{ room_id: '10188', ts: 1710000060000 }];

  const s1 = await highlightSamples(db, events, null);
  assert.deepEqual(s1, [['公开弹幕']]);
  assert.equal(calls[0].params.length, 2);
  assert.doesNotMatch(calls[0].sql, /uid <> ALL/);

  const s2 = await highlightSamples(db, events, new Set(['u_hidden_1', 'u_hidden_2']));
  assert.deepEqual(s2, [['公开弹幕']]);
  assert.equal(calls[1].params.length, 3);
  assert.match(calls[1].sql, /AND \(uid IS NULL OR uid <> ALL\(\?::text\[\]\)\)/);
  assert.deepEqual(calls[1].params[2], ['u_hidden_1', 'u_hidden_2']);
});

// ============================================================================
// 3. server.mjs: UTC+8 ranges, buildTrend, computeRoomStats, buildRoomDetail /
//    projectRoomDetail, searchUsers / searchChats, buildGroupGifters,
//    buildHighlights, buildDigest / projectDigest, buildConsumers,
//    invalidatePrivacyCaches, roomAvatarUrlCache & /api/room-avatar/:id
// ============================================================================

test('server: startOfDay, parseDateParam, and getRange enforce explicit UTC+8 arithmetic', () => {
  const timeSlice = extractSlice(
    serverSrc,
    '// ---------- 时间范围（严格按 Asia/Shanghai UTC+8 计算） ----------',
    'function rangeFromSearchParams('
  );

  // Freeze Date.now() to 2026-03-01 01:30:00+08:00 (which is 2026-02-28 17:30:00Z in UTC!)
  const fixedNow = Date.UTC(2026, 1, 28, 17, 30, 0, 0);
  const FakeDate = class extends Date {
    constructor(...args) { super(...(args.length ? args : [fixedNow])); }
    static now() { return fixedNow; }
  };

  const api = runInNewContext(
    `${timeSlice}\n({ shYmd, shDayStartMs, startOfDay, parseDateParam, getRange })`,
    { Date: FakeDate, HOUR_MS: 3600 * 1000, DAY_MS: 24 * 3600 * 1000, Math, Number, String }
  );

  const mar1Start = Date.UTC(2026, 1, 28, 16, 0, 0, 0);
  const feb28Start = mar1Start - DAY_MS;
  const feb1Start = Date.UTC(2026, 0, 31, 16, 0, 0, 0);

  assert.equal(api.startOfDay(fixedNow), mar1Start);
  assert.deepEqual({ ...api.parseDateParam('2026-03-01') }, { y: 2026, m: 3, d: 1, ts: mar1Start });
  assert.equal(api.parseDateParam('2026-02-30'), null);

  const rToday = api.getRange('today');
  assert.equal(rToday.from, mar1Start);
  assert.equal(rToday.to, fixedNow);

  const rYesterday = api.getRange('yesterday');
  assert.equal(rYesterday.from, feb28Start);
  assert.equal(rYesterday.to, mar1Start);
  assert.equal(rYesterday.closed, true);

  const rMonth = api.getRange('month');
  assert.equal(rMonth.from, mar1Start);
  assert.equal(rMonth.to, fixedNow);

  const rLastMonth = api.getRange('lastmonth');
  assert.equal(rLastMonth.from, feb1Start);
  assert.equal(rLastMonth.to, mar1Start);
  assert.equal(rLastMonth.closed, true);

  const rCustom = api.getRange('custom', '2026-02-27', '2026-02-28');
  assert.equal(rCustom.from, feb28Start - DAY_MS);
  assert.equal(rCustom.to, mar1Start);
  assert.equal(rCustom.closed, true);
});

test('server: buildTrend requires points >= 2 before using exp buckets and applies 6s lookback on gift fallback', async () => {
  const trendSlice = extractSlice(serverSrc, 'async function buildTrend(', 'function activityLabelFor(');
  const from = dayBoundsMs('2026-12-19').start;
  const to = from + DAY_MS;

  const makeTrendRunner = ({ expRows, anchor, paidGifts = [] }) => {
    const giftQueries = [];
    const ctx = {
      HOUR_MS: 3600 * 1000,
      DAY_MS,
      SLIDING_SNAPSHOT_MAX_AGE_MS: 10 * 60 * 1000,
      VERIFY_SQL_NOT: 'is_verify = 0',
      num: (v) => (v == null ? 0 : Number(v) || 0),
      round2: (n) => Math.round((Number(n) || 0) * 100) / 100,
      startOfDay: (ts) => dayBoundsMs(formatYmd(ts)).start,
      shYmd: formatYmd,
      db: {},
      getExpFullStart: async () => from,
      computeExpRevenueMap: async () => new Map(),
      attrLookbackFrom,
      attributeGiftsInWindow,
      attributeGifts,
      queryPaidGifts: async (_where, ...params) => {
        giftQueries.push(params);
        return paidGifts;
      },
      qAll: async (sql) => {
        if (String(sql).includes('FROM exp_samples')) return expRows;
        return [];
      },
      qGet: async (sql) => {
        if (String(sql).includes('FROM exp_samples')) return anchor;
        return null;
      },
      Array, Date, Math, Map, Number, Promise, String,
    };
    const { buildTrend } = runInNewContext(`${trendSlice}\n({ buildTrend })`, ctx);
    return { buildTrend, giftQueries };
  };

  // Case A: Only 1 exp sample and NO anchor -> points=1 < 2 -> MUST fall back to gift revenue (with 6s lookback!)
  const rA = makeTrendRunner({
    expRows: [{ ts: from + 3600_000, exp: 500 }],
    anchor: null,
    paidGifts: [
      { id: 1, ts: from + 3600_000, room_id: '10188', uid: 'u1', item_id: 30000001, item_name: '直刷', count: 1, amount_fen: 12000, pay_id: '' },
    ],
  });
  const bA = await rA.buildTrend('10188', { key: 'yesterday', from, to });
  assert.equal(bA[1].revenue, 120, 'single exp point without anchor must fall back to gift revenue');
  assert.equal(rA.giftQueries[0][1], from - ATTR_LOOKBACK_MS, 'gift fallback query must include 6s lookback');

  // Case B: 1 exp sample WITH positive anchor -> points=2 >= 2 -> uses exp delta and skips gift fallback
  const rB = makeTrendRunner({
    expRows: [{ ts: from + 3600_000, exp: 550 }],
    anchor: { exp: 500 },
  });
  const bB = await rB.buildTrend('10188', { key: 'yesterday', from, to });
  assert.equal(bB[1].revenue, 5, 'exp delta (550-500)*10 fen = 5 yuan');
  assert.equal(rB.giftQueries.length, 0);
});

test('server: computeRoomStats closed-day rollup includes gift_count and live branch uses attrLookbackFrom', async () => {
  const slice = extractSlice(serverSrc, 'async function computeRoomStats(', 'async function getUserProfileMap(');
  const { computeRoomStats } = runInNewContext(`${slice}\n({ computeRoomStats })`, {
    num: (v) => (v == null ? 0 : Number(v) || 0),
    round2: (n) => Math.round((Number(n) || 0) * 100) / 100,
    VERIFY_SQL_NOT: 'is_verify = 0',
    attrLookbackFrom,
    loadClosedDayRollupRows: async () => ({
      source: 'gift',
      rows: [{
        room_id: '10188', revenue_fen: 5000, exp_revenue_fen: 0,
        chats: 80, chat_users: 20, gift_users: 5, active_users: 22,
        peak_online: 900, live_seconds: 3600, gift_count: 17,
      }],
    }),
    qGet: async () => null,
    queryPaidGifts: async () => [],
    buildRevenueMaps: async () => ({ resolveRoom: () => ({ primaryFen: 0, giftFen: 0, expFen: null, source: 'gift' }) }),
    Array, Date, Math, Promise,
  });

  const stats = await computeRoomStats('10188', 1000, 2000);
  assert.equal(stats.gift_count, 17);
  assert.match(slice, /queryPaidGifts\('room_id = \? AND ts >= \? AND ts < \?', roomId, attrLookbackFrom\(from\), to\)/);
});

test('server: projectRoomDetail projects top_gifters_by_count when revenue is hidden and strips raw pool', () => {
  const projSlice = extractSlice(serverSrc, 'function projectLeaderboardAuthor(', 'function projectPk(');
  const { projectRoomDetail } = runInNewContext(`${projSlice}\n({ projectRoomDetail })`, {
    normalizeAvatar: (u) => String(u || ''),
    maskConsumerNick,
    visibleCosmetics: () => [],
    num: (v) => Number(v) || 0,
    round1: (n) => Math.round((Number(n) || 0) * 10) / 10,
    String, Boolean, Array, Math, Object,
  });

  const raw = {
    room: { room_id: '10188' },
    stats: { revenue: 9999, gift_revenue: 9999, exp_revenue: 9999, revenue_source: 'exp', chats: 10 },
    trend: [{ t: 1000, revenue: 100, chats: 5 }],
    top_gifters: [
      { uid: 'u_whale', nick: '神豪大哥', avatar: '', amount: 5000, spend: 5000, count: 1 },
    ],
    top_gifters_by_count: [
      { uid: 'u_free_top', nick: '虎粮狂魔', avatar: '', amount: 0, spend: 0, count: 500 },
      { uid: 'u_hidden', nick: '隐藏水友', avatar: '', amount: 0, spend: 0, count: 400 },
      { uid: 'u_whale', nick: '神豪大哥', avatar: '', amount: 5000, spend: 5000, count: 1 },
    ],
    top_chatters: [],
    recent_gifts: [],
    recent_chats: [],
  };

  const guestVctx = {
    isSuperAdmin: false,
    canSeeRevenue: false,
    selfHuyaUid: '',
    hiddenUids: new Set(['u_hidden']),
    memberPrivacyMap: new Map([
      ['u_free_top', { leaderboard_visibility: 'public', profile_public: true }],
      ['u_whale', { leaderboard_visibility: 'public', profile_public: true }],
    ]),
  };
  const guestOut = projectRoomDetail(raw, guestVctx);
  assert.equal('top_gifters_by_count' in guestOut, false, 'raw top_gifters_by_count must be stripped from response');
  assert.deepEqual(guestOut.top_gifters.map((g) => [g.nick, g.count, g.amount]), [
    ['虎粮狂魔', 500, null],
    ['神豪大哥', 1, null],
  ]);

  const adminVctx = { ...guestVctx, isSuperAdmin: true, canSeeRevenue: true };
  const adminOut = projectRoomDetail(raw, adminVctx);
  assert.equal('top_gifters_by_count' in adminOut, false);
  assert.equal(adminOut.top_gifters[0].uid, 'u_whale');
  assert.equal(adminOut.top_gifters[0].amount, 5000);

  // Structural check: rawRecentGifts selects g.room_id, g.item_id, g.pay_id and merges newly flushed paid rows
  const detailSlice = extractSlice(serverSrc, 'async function buildRoomDetail(', 'async function buildUserDetail(');
  assert.match(detailSlice, /SELECT g\.id, g\.ts, g\.room_id, g\.uid/);
  assert.match(detailSlice, /g\.item_id, g\.item_name, g\.count, g\.amount_fen, g\.pay_id/);
  assert.match(detailSlice, /mergePaidGiftsForAttribution\(paidRoomGifts, rawRecentGifts, roomId\)/);
});

test('server: searchChats uses publicNamedProfileUids and both searchUsers & searchChats preserve selfUid against hiddenUids', async () => {
  const searchUsersSlice = extractSlice(serverSrc, 'async function searchUsers(', 'async function buildUserDetail(');
  const searchChatsSlice = extractSlice(serverSrc, 'async function searchChats(', '// ---------- 全宇宙 / 按阵营大哥总榜 ----------');

  // 1. searchUsers preserves selfHuyaUid even when hiddenUids contains it
  const suCalls = [];
  const { searchUsers } = runInNewContext(`${searchUsersSlice}\n({ searchUsers })`, {
    num: (v) => Number(v) || 0,
    round2: (n) => Math.round((Number(n) || 0) * 100) / 100,
    normalizeAvatar: (u) => String(u || ''),
    escapeLike: (s) => String(s),
    VERIFY_SQL_NOT: 'is_verify = 0',
    attrLookbackFrom,
    attributeGiftsInWindow,
    visibleCosmetics: () => [],
    roomNickMap: async () => new Map([['10188', '蛋总']]),
    getHiddenUidSet: async () => new Set(['u_self', 'u_other_hidden']),
    queryPaidGifts: async () => [],
    qAll: async (sql, ...params) => {
      suCalls.push({ sql: String(sql), params });
      if (String(sql).includes('FROM users')) {
        return [
          { uid: 'u_self', nick: '本人水友', avatar: '', last_seen: 100 },
          { uid: 'u_other_hidden', nick: '本人水友2', avatar: '', last_seen: 100 },
        ];
      }
      if (String(sql).includes('FROM chats')) return [{ uid: 'u_self', cnt: 5 }];
      if (String(sql).includes('FROM gifts')) return [];
      if (String(sql).includes('AS ur')) return [{ uid: 'u_self', room_id: '10188' }];
      return [];
    },
    Array, Boolean, Map, Promise, Set, String,
  });

  const suRes = await searchUsers(
    { key: '7d', from: 10000, to: 20000, label: '近7天' },
    '本人',
    null,
    {
      isSuperAdmin: false,
      canSeeRevenue: false,
      selfHuyaUid: 'u_self',
      hiddenUids: new Set(['u_self', 'u_other_hidden']),
      publicNamedProfileUids: new Set(['u_other_hidden']),
    }
  );
  assert.deepEqual(suRes.users.map((u) => u.uid), ['u_self']);

  // 2. searchChats uses publicNamedProfileUids (NOT publicProfileUids) and preserves selfHuyaUid against hiddenUids
  const scParams = [];
  const { searchChats } = runInNewContext(`${searchChatsSlice}\n({ searchChats })`, {
    num: (v) => Number(v) || 0,
    normalizeAvatar: (u) => String(u || ''),
    escapeLike: (s) => String(s),
    clampInt: (v, d) => Number(v) || d,
    parsePositiveInt: () => null,
    VERIFY_SQL_NOT: 'is_verify = 0',
    VERIFY_SQL_C_NOT: 'c.is_verify = 0',
    roomNickMap: async () => new Map([['10188', '蛋总']]),
    getHiddenUidSet: async () => new Set(['u_self']),
    projectStreamAuthor: (uid, nick) => ({ uid, nick, is_self: uid === 'u_self' }),
    qAll: async (_sql, ...params) => {
      scParams.push(params);
      return [
        { id: 1, ts: 15000, room_id: '10188', uid: 'u_self', nick: '本人', avatar: '', content: '测试关键词' },
        { id: 2, ts: 14000, room_id: '10188', uid: 'u_other_hidden', nick: '他', avatar: '', content: '测试关键词' },
      ];
    },
    Array, Boolean, Map, Promise, Set, String,
  });

  const scRes = await searchChats(
    { key: '7d', from: 10000, to: 20000, label: '近7天' },
    '测试关键词',
    {
      vctx: {
        isSuperAdmin: false,
        selfHuyaUid: 'u_self',
        hiddenUids: new Set(['u_self', 'u_other_hidden']),
        publicProfileUids: new Set(['u_masked_only']),
        publicNamedProfileUids: new Set(['u_public_named']),
      },
    }
  );
  // allowedUids passed to SQL must contain u_public_named + u_self, and MUST NOT contain u_masked_only!
  const allowedArg = scParams[0].find((p) => Array.isArray(p));
  assert.ok(allowedArg.includes('u_public_named'));
  assert.ok(allowedArg.includes('u_self'));
  assert.equal(allowedArg.includes('u_masked_only'), false);
  // Result preserves u_self while filtering out u_other_hidden
  assert.deepEqual(scRes.items.map((x) => x.uid), ['u_self']);
});

test('server: buildGroupGifters filters hiddenUids in free-gift fallback and /api/group/gifters runs inside runAnalysis', async () => {
  const slice = extractSlice(serverSrc, 'async function buildGroupGifters(', '// ---------- 高光名场面雷达');
  const paidQueries = [];
  const { buildGroupGifters } = runInNewContext(`${slice}\n({ buildGroupGifters })`, {
    num: (v) => Number(v) || 0,
    round2: (n) => Math.round((Number(n) || 0) * 100) / 100,
    clampInt: (v, d) => Number(v) || d,
    normalizeAvatar: (u) => String(u || ''),
    matchGroupFilter: () => true,
    roomBase: (r) => ({ room_id: String(r.room_id), nick: r.nick || '', group: 'niuniu' }),
    getRooms: async () => [{ room_id: '10188', nick: '蛋总' }],
    getHiddenUidSet: async () => new Set(['u_hidden_whale']),
    attrLookbackFrom,
    attributeGiftsInWindow,
    queryPaidGifts: async (_w, ...params) => {
      paidQueries.push(params);
      return [
        { id: 1, ts: 15000, room_id: '10188', uid: 'u_hidden_whale', nick: '隐藏大佬', avatar: '', item_id: 30000001, item_name: '直刷', count: 1, amount_fen: 50000, pay_id: '' },
      ];
    },
    getUserProfileMap: async () => new Map(),
    qAll: async (sql) => {
      if (String(sql).includes('GROUP BY uid ORDER BY cnt DESC')) {
        return [
          { uid: 'u_hidden_whale', nick: '隐藏大佬', avatar: '', cnt: 99 },
          { uid: 'u_free_ok', nick: '普通水友', avatar: '', cnt: 10 },
        ];
      }
      return [{ uid: 'u_free_ok', cnt: 10 }];
    },
    Array, Map, Promise, Set, String,
  });

  const res = await buildGroupGifters({ key: 'today', from: 10000, to: 20000, label: '今天' }, 'all', 10);
  assert.equal(paidQueries[0][1], 10000 - ATTR_LOOKBACK_MS);
  assert.deepEqual([...res.gifters.map((g) => g.uid)], ['u_free_ok'], 'hidden user must NOT be re-added at ¥0 in free-gift fallback');

  const routeIdx = serverSrc.indexOf("pathname === '/api/group/gifters'");
  const routeBlock = serverSrc.slice(routeIdx, routeIdx + 800);
  assert.match(routeBlock, /runAnalysis\(\(\) => buildGroupGifters\(range, group, limit\), analysisOptions\(range\)\)/);
});

test('server: buildHighlights passes hiddenUids to highlightSamples and enforces 30-min span cap + range.to clamp', async () => {
  const hlSlice = extractSlice(serverSrc, 'function computeMedian(', 'async function buildHighlightReplay(');
  const from = 1710000000000;
  const to = from + 90 * 60 * 1000 + 20_000; // 90m 20s
  const receivedHidden = [];
  const { buildHighlights } = runInNewContext(`${hlSlice}\n({ buildHighlights })`, {
    DAY_MS,
    SLIDING_SNAPSHOT_MAX_AGE_MS: 10 * 60 * 1000,
    MAX_HIGHLIGHT_SPAN_MS,
    VERIFY_SQL_NOT: 'is_verify = 0',
    num: (v) => Number(v) || 0,
    round1: (n) => Math.round((Number(n) || 0) * 10) / 10,
    clampInt: (v, d) => Number(v) || d,
    db: {},
    getRooms: async () => [{ room_id: '10188', nick: '蛋总' }],
    roomBase: (r) => ({ room_id: String(r.room_id), nick: r.nick, avatar_proxy: '', group: 'niuniu', group_label: '牛牛传媒', role: '主播' }),
    qGet: async () => null,
    qAll: async () => {
      // 53 baseline low buckets (b=0..52, median=5 -> threshold=30) + 38 hot buckets (b=53..90) hitting range.to mid-bucket at b=90!
      const rows = [];
      for (let b = 0; b <= 52; b++) rows.push({ room_id: '10188', b, c: 5 });
      for (let b = 53; b <= 90; b++) rows.push({ room_id: '10188', b, c: 120 });
      return rows;
    },
    mergeHighlightSpikes,
    getHiddenUidSet: async () => new Set(['u_secret']),
    highlightSamples: async (_db, events, hiddenUids) => {
      receivedHidden.push(hiddenUids);
      return events.map(() => ['公开名场面', '公开名场面']);
    },
    extractTopKeywords: () => [{ text: '公开名场面', count: 2 }],
    Array, Date, Map, Math, Number, Promise, Set, String,
  });

  const res = await buildHighlights({ key: 'today', from, to, label: '今天' }, { limit: 10, sort: 'time' });
  assert.equal(res.items.length, 2, '38m sustained spike must split at 30m cap');
  for (const item of res.items) {
    assert.ok(item.bucket_end <= to, 'bucket_end must be clamped to range.to');
    assert.ok(item.ts <= to, 'peak ts must be clamped to range.to');
    assert.ok(item.duration_sec <= 1800, 'merged span must not exceed 30 minutes');
  }
  assert.equal(receivedHidden.length, 1);
  assert.equal(receivedHidden[0].has('u_secret'), true);
});

test('server: buildDigest fixes live_rooms_count, routes >30d archived digests to rollup, and projectDigest picks top_gifters_by_count when revenue hidden', async () => {
  const digestSlice = extractSlice(serverSrc, 'function bossStaffSummaryFromRooms(', '// ---------- 大哥消费总榜');
  const projDigestSlice = extractSlice(serverSrc, 'async function projectDigest(', 'function safeDecodePathParam(');
  const authorSlice = extractSlice(serverSrc, 'function projectLeaderboardAuthor(', 'function projectOverview(');

  // 1. >30d archived day: raw chats/gifts purged, live_sessions still present, daily_room_stats has 1 live room & 1 offline-chat-only room
  let collectOverviewCalls = 0;
  const archivedDate = '2026-10-01';
  const { buildDigest } = runInNewContext(`${digestSlice}\n({ buildDigest })`, {
    DAY_MS,
    VERIFY_SQL_NOT: 'is_verify = 0',
    VERIFY_SQL_C_NOT: 'c.is_verify = 0',
    num: (v) => (v == null ? 0 : Number(v) || 0),
    round1: (n) => Math.round((Number(n) || 0) * 10) / 10,
    round2: (n) => Math.round((Number(n) || 0) * 100) / 100,
    normalizeAvatar: (u) => String(u || ''),
    shYmd: formatYmd,
    shDayStartMs: (d) => dayBoundsMs(d).start,
    parseDateParam: (d) => (dayBoundsMs(d) ? { ts: dayBoundsMs(d).start } : null),
    resolveDigestSource,
    attrLookbackFrom,
    attributeGiftsInWindow,
    getCollectionStartedAt: async () => dayBoundsMs('2026-09-01').start,
    getRooms: async () => [
      { room_id: '10188', nick: '蛋总' },
      { room_id: '116864', nick: '苏弟' },
    ],
    roomBase: (r) => ({ room_id: String(r.room_id), nick: r.nick, avatar_proxy: '', group: 'niuniu', group_label: '牛牛传媒', role: '主播' }),
    overviewSnapshot: async () => { throw new Error('should not call overviewSnapshot for past day'); },
    collectOverviewMaps: async () => {
      collectOverviewCalls += 1;
      return { chatMap: new Map(), giftMap: new Map(), activeMap: new Map(), liveMap: new Map(), revMaps: { source: 'gift', resolveRoom: () => ({ primaryFen: 0, giftFen: 0, source: 'gift' }) } };
    },
    getLatestUserProfile: async () => ({ nick: '归档送礼王', avatar: '' }),
    qGet: async (sql) => {
      const s = String(sql);
      if (s.includes('FROM chats WHERE ts >=')) return null; // raw chats purged!
      if (s.includes('FROM gifts WHERE ts >=')) return null; // raw gifts purged!
      if (s.includes('FROM live_sessions')) return { ok: 1 }; // 90d live_sessions STILL present!
      if (s.includes('MIN(day)')) return { d: '2026-09-01' };
      return null;
    },
    qAll: async (sql) => {
      if (String(sql).includes('FROM daily_room_stats')) {
        return [
          { room_id: '10188', revenue_fen: 8800, exp_revenue_fen: 0, chats: 120, active_users: 40, gift_users: 5, gift_count: 10, live_seconds: 7200, top_gifter_uid: 'u1', top_gifter_fen: 5000, top_keyword: '归档热词' },
          // Offline chat-only room (live_seconds = 0, chats = 30) -> MUST NOT increment live_rooms_count!
          { room_id: '116864', revenue_fen: 0, exp_revenue_fen: 0, chats: 30, active_users: 10, gift_users: 0, gift_count: 0, live_seconds: 0, top_gifter_uid: '', top_gifter_fen: 0, top_keyword: '' },
        ];
      }
      return [];
    },
    Array, Boolean, Date, Map, Math, Number, Promise, Set, String,
  });

  const archived = await buildDigest(archivedDate);
  assert.equal(archived.has_data, true);
  assert.equal(archived.source, 'rollup', 'archived >30d day with live_sessions must route to rollup when raw detail is purged');
  assert.equal(collectOverviewCalls, 0, 'purged archived day must skip collectOverviewMaps');
  assert.equal(archived.totals.live_rooms_count, 1, 'offline chat-only room must not count toward live_rooms_count');
  assert.equal(archived.totals.revenue, 88);
  assert.equal(archived.awards.top_gifter.nick, '归档送礼王');

  // 2. projectDigest uses _pools.top_gifters_by_count when !canSeeRevenue, and _pools.top_gifters when canSeeRevenue
  const { projectDigest } = runInNewContext(`${authorSlice}\n${projDigestSlice}\n({ projectDigest })`, {
    num: (v) => Number(v) || 0,
    round1: (n) => Math.round((Number(n) || 0) * 10) / 10,
    normalizeAvatar: (u) => String(u || ''),
    maskConsumerNick,
    visibleCosmetics: () => [],
    cosmos: { getReplayHmacSecret: async () => 'test-secret' },
    crypto: { createHmac: () => ({ update: () => ({ digest: () => '0123456789abcdef0123456789abcdef' }) }) },
    Array, Boolean, Map, Math, Number, Promise, Set, String,
  });

  const liveRawDigest = {
    date: '2026-12-19',
    is_today: true,
    has_data: true,
    source: 'live',
    totals: { revenue: 1000, chats: 500, active_users: 100, gift_users: 20, gift_count: 600, live_seconds: 3600, live_rooms_count: 1 },
    awards: {
      top_revenue: { room_id: '10188', nick: '蛋总', revenue: 1000, chats: 500, live_seconds: 3600 },
      longest_live: { room_id: '10188', nick: '蛋总', revenue: 1000, chats: 500, live_seconds: 3600, hours: 1 },
      top_chatter: null,
      top_single_gift: null,
      top_gifter: { uid: 'u_whale', nick: '神豪', avatar: '', amount: 1000, count: 1 },
      hot_keywords: [],
    },
    _pools: {
      top_chatters: [],
      top_single_gifts: [],
      top_gifters: [{ uid: 'u_whale', nick: '神豪', avatar: '', amount: 1000, count: 1 }],
      top_gifters_by_count: [{ uid: 'u_count_king', nick: '连击王', avatar: '', amount: 0, count: 488 }],
    },
    highlights: [],
    ranking: [{ room_id: '10188', nick: '蛋总', group: 'niuniu', revenue: 1000, chats: 500, active_users: 100, live_seconds: 3600 }],
  };

  const privacyMap = new Map([
    ['u_whale', { leaderboard_visibility: 'public', profile_public: true }],
    ['u_count_king', { leaderboard_visibility: 'public', profile_public: true }],
  ]);

  const guestDigest = await projectDigest(liveRawDigest, {
    isSuperAdmin: false, canSeeRevenue: false, selfHuyaUid: '', hiddenUids: new Set(), memberPrivacyMap: privacyMap,
  });
  assert.equal(guestDigest.awards.top_gifter.nick, '连击王');
  assert.equal(guestDigest.awards.top_gifter.count, 488);
  assert.equal(guestDigest.awards.top_gifter.amount, null);

  const adminDigest = await projectDigest(liveRawDigest, {
    isSuperAdmin: true, canSeeRevenue: true, selfHuyaUid: '', hiddenUids: new Set(), memberPrivacyMap: privacyMap,
  });
  assert.equal(adminDigest.awards.top_gifter.nick, '神豪');
  assert.equal(adminDigest.awards.top_gifter.amount, 1000);
});

test('server: buildConsumers blocks group=bosses when !canSeeRevenue and passes attrLookbackFrom + windowFrom/windowTo', async () => {
  const consumersSlice = extractSlice(serverSrc, 'async function buildConsumers(', 'async function buildConsumerDetail(');
  const { buildConsumers } = runInNewContext(`${consumersSlice}\n({ buildConsumers })`, {
    getRooms: async () => [{ room_id: '10188', nick: '蛋总', group: 'boss_behind' }],
    roomBase: (r) => r,
    matchGroupFilter: (g, f) => f === 'all' || (f === 'bosses' && (g === 'boss_behind' || g === 'boss_niuniu')) || g === f,
    getCollectionStartedAt: async () => 1,
    getRetentionDays: async () => 30,
    loadLotteryCatalog: () => ({ activities: [] }),
    getConsumersBaseCached: async (range, group) => ({ data: { groupSeen: group }, range, generatedAt: 123 }),
    getHiddenUidSet: async () => new Set(),
    sliceConsumersBase: (data) => ({ effective_sort: 'roi_desc', pagination: { total: 0 }, items: [], _groupSeen: data.groupSeen }),
    getRange: () => ({ key: '7d', from: 0, to: 100, label: '近7天' }),
    Boolean, Map, Promise, Set, String,
  });

  const guestBosses = await buildConsumers(
    { key: '7d', from: 1000, to: 2000, label: '近7天' },
    { group: 'bosses' },
    { isSuperAdmin: false, canSeeRevenue: false }
  );
  assert.equal(guestBosses.group, 'all', 'group=bosses must be coerced to all when !canSeeRevenue');
  assert.equal(guestBosses._groupSeen, 'all');

  const adminBosses = await buildConsumers(
    { key: '7d', from: 1000, to: 2000, label: '近7天' },
    { group: 'bosses' },
    { isSuperAdmin: true, canSeeRevenue: true }
  );
  assert.equal(adminBosses.group, 'bosses');

  // Verify lookback + windowFrom/windowTo wiring in both getConsumersBaseCached and buildConsumerDetail
  const cacheAndDetailSlice = extractSlice(serverSrc, 'const consumersBaseCache =', 'async function buildLotteryDiscover(');
  assert.match(cacheAndDetailSlice, /spendingQuery\(\{ from: attrLookbackFrom\(range\.from\), to: range\.to, roomIds \}, true\)/);
  assert.match(cacheAndDetailSlice, /buildConsumersFromBatches\(batches, \{\s*roomNickMap: nickMap, windowFrom: range\.from, windowTo: range\.to,/);
  assert.match(cacheAndDetailSlice, /queryPaidGiftsForSpending\(\{ from: attrLookbackFrom\(range\.from\), to: range\.to, roomIds, uid: id \}\)/);
  assert.match(cacheAndDetailSlice, /aggregateConsumerDetail\(rows, \{ roomInfoMap, sort: opts\.sort, windowFrom: range\.from, windowTo: range\.to \}\)/);
});

test('server: invalidatePrivacyCaches({ cosmeticsOnly: true }) clears ledgerCache and cosmos_pulse without bumping privacyVersion', () => {
  const invSlice = extractSlice(serverSrc, 'let privacyVersion = 0;', 'function hasTable()');
  const cleared = [];
  const prefixes = [];
  const notified = [];
  const makeCache = (name) => ({
    clear() { cleared.push(name); },
    deletePrefix(p) { prefixes.push(`${name}:${p}`); },
  });
  const api = runInNewContext(`${invSlice}\n({ invalidatePrivacyCaches, getVersion: () => privacyVersion })`, {
    hiddenCache: makeCache('hiddenCache'),
    apiCache: makeCache('apiCache'),
    ledgerCache: makeCache('ledgerCache'),
    edgeCache: { unlink() {}, clearPrefix() {} },
    invalidationBus: { notify(s, k) { notified.push({ s, k }); } },
  });

  api.invalidatePrivacyCaches({ cosmeticsOnly: true });
  assert.equal(api.getVersion(), 0, 'cosmeticsOnly must not bump privacyVersion');
  assert.deepEqual(cleared, ['ledgerCache'], 'cosmeticsOnly must clear ledgerCache');
  assert.deepEqual(prefixes, ['apiCache:cosmos_pulse:']);
  assert.equal(notified.length, 0);
});

test('server: roomAvatarUrlCache enforces 5m hit / 60s miss TTL, max 500 cap, inflight dedupe, and /api/room-avatar rate limit + startup persistExpFullStartMs', async () => {
  const avatarSlice = extractSlice(
    serverSrc,
    'const ROOM_AVATAR_URL_HIT_TTL_MS =',
    'async function warmRoomAvatars()'
  );

  let fakeNow = 1000000;
  const FakeDate = class extends Date {
    constructor(...args) { super(...(args.length ? args : [fakeNow])); }
    static now() { return fakeNow; }
  };

  let dbLookups = 0;
  let deferred = null;
  const api = runInNewContext(
    `${avatarSlice}\n({ ROOM_AVATAR_URL_HIT_TTL_MS, ROOM_AVATAR_URL_MISS_TTL_MS, ROOM_AVATAR_URL_CACHE_MAX, roomAvatarUrlCache, getCachedRoomAvatarUrlSync, resolveRoomAvatarUrl })`,
    {
      Date: FakeDate,
      Map,
      String,
      normalizeAvatar: (u) => String(u || '').trim(),
      avatarCache: new Map(),
      AVATAR_TTL_MS: 6 * 3600 * 1000,
      fetchAvatarByUrl: async () => null,
      qGet: async (_sql, rid) => {
        dbLookups += 1;
        if (deferred) {
          const d = deferred;
          deferred = null;
          return d.promise;
        }
        return rid === 'missing' ? null : { avatar: `https://huyaimg.msstatic.com/${rid}.jpg` };
      },
    }
  );

  assert.equal(api.ROOM_AVATAR_URL_HIT_TTL_MS, 5 * 60 * 1000);
  assert.equal(api.ROOM_AVATAR_URL_MISS_TTL_MS, 60 * 1000);
  assert.equal(api.ROOM_AVATAR_URL_CACHE_MAX, 500);

  // 1. Inflight dedupe: 3 concurrent calls for same room hit DB once
  const inflight = Promise.withResolvers();
  deferred = inflight;
  const p1 = api.resolveRoomAvatarUrl('10188');
  const p2 = api.resolveRoomAvatarUrl('10188');
  const p3 = api.resolveRoomAvatarUrl('10188');
  inflight.resolve({ avatar: 'https://huyaimg.msstatic.com/10188.jpg' });
  const urls = await Promise.all([p1, p2, p3]);
  assert.deepEqual(urls, [
    'https://huyaimg.msstatic.com/10188.jpg',
    'https://huyaimg.msstatic.com/10188.jpg',
    'https://huyaimg.msstatic.com/10188.jpg',
  ]);
  assert.equal(dbLookups, 1);

  // 2. Hit lasts 5m (valid at +4m59s, expired at +5m)
  fakeNow += 4 * 60 * 1000 + 59 * 1000;
  assert.equal(api.getCachedRoomAvatarUrlSync('10188'), 'https://huyaimg.msstatic.com/10188.jpg');
  fakeNow += 2000;
  assert.equal(api.getCachedRoomAvatarUrlSync('10188'), undefined);

  // 3. Miss lasts 60s (valid at +59s, expired at +60s)
  assert.equal(await api.resolveRoomAvatarUrl('missing'), '');
  fakeNow += 59 * 1000;
  assert.equal(api.getCachedRoomAvatarUrlSync('missing'), '');
  fakeNow += 2000;
  assert.equal(api.getCachedRoomAvatarUrlSync('missing'), undefined);

  // 4. Max 500 bounded cache cap
  for (let i = 0; i < 520; i++) {
    await api.resolveRoomAvatarUrl(`r_${i}`);
  }
  assert.equal(api.roomAvatarUrlCache.size, 500);

  // 5. Route checks: /api/room-avatar/:id rate-limited at 300/min + safeDecodePathParam, startup calls persistExpFullStartMs
  const maIdx = serverSrc.indexOf("const ma = pathname.match(/^\\/api\\/room-avatar\\/([^/]+)$/);");
  assert.ok(maIdx > 0);
  const maBlock = serverSrc.slice(maIdx, maIdx + 600);
  assert.match(maBlock, /safeDecodePathParam\(ma\[1\]\)/);
  assert.match(maBlock, /checkRateLimit\(ipAv, 'avatar', 300, 60 \* 1000\)/);
  assert.match(serverSrc, /await initPgSchema\(db\);\s*await persistExpFullStartMs\(db\)\.catch\(\(\) => \{\}\);/);
});
