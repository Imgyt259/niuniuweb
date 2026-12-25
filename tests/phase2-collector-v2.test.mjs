import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { R, decodeFields } from '../jce.mjs';
import * as runtime from '../runtime.mjs';
import * as rollupMod from '../rollup.mjs';

const { isVerificationChat } = rollupMod;

// ---------- JCE encoding helpers for tests ----------
function jceHeader(tag, type) {
  if (tag < 15) return Buffer.from([(tag << 4) | type]);
  return Buffer.from([(15 << 4) | type, tag]);
}

function jceInt(tag, val) {
  if (val === 0) return jceHeader(tag, 12);
  if (val >= 0 && val <= 127) return Buffer.concat([jceHeader(tag, 0), Buffer.from([val])]);
  if (val >= -32768 && val <= 32767) {
    const b = Buffer.alloc(2);
    b.writeInt16BE(val, 0);
    return Buffer.concat([jceHeader(tag, 1), b]);
  }
  const b = Buffer.alloc(4);
  b.writeInt32BE(val, 0);
  return Buffer.concat([jceHeader(tag, 2), b]);
}

function jceStr(tag, str) {
  const bytes = Buffer.from(str, 'utf8');
  if (bytes.length <= 255) {
    return Buffer.concat([jceHeader(tag, 6), Buffer.from([bytes.length]), bytes]);
  }
  const len = Buffer.alloc(4);
  len.writeInt32BE(bytes.length, 0);
  return Buffer.concat([jceHeader(tag, 7), len, bytes]);
}

function jceStruct(tag, inner) {
  return Buffer.concat([jceHeader(tag, 10), inner, Buffer.from([0x0b])]);
}

function jceMap(tag, entries) {
  const parts = [jceHeader(tag, 8), jceInt(0, entries.length)];
  for (const [k, v] of entries) {
    parts.push(jceStr(0, k), jceStr(1, v));
  }
  return Buffer.concat(parts);
}

function jceList(tag, items) {
  return Buffer.concat([jceHeader(tag, 9), jceInt(0, items.length), ...items]);
}

function buildRealisticHuyaChatFrame({ uid = 98765432, nick = '牛牛老粉', avatar = 'http://huyaimg.msstatic.com/avatar/1.png', content = '666666牛逼' } = {}) {
  const userStruct = Buffer.concat([
    jceInt(0, uid),
    jceInt(1, 123456),
    jceStr(2, nick),
    jceInt(3, 1),
    jceStr(4, avatar),
    jceStr(5, 'https://cdn.example.com/frame/gold.png'),
    jceInt(6, 42),
    jceStr(7, 'noble_badge_extra_metadata_string'),
    jceStruct(8, Buffer.concat([jceInt(0, 5), jceStr(1, '帝皇'), jceInt(2, 99999), jceStr(3, 'icon_url_here')])),
    jceMap(9, [['k1', 'val1'], ['k2', 'val2'], ['k3', 'val3']]),
  ]);
  const badgeStruct = jceStruct(0, Buffer.concat([
    jceInt(0, 101),
    jceStr(1, '牛牛粉丝牌'),
    jceInt(2, 28),
    jceStr(3, 'https://cdn.example.com/badge/lv28.png'),
  ]));
  return Buffer.concat([
    jceStruct(0, userStruct),
    jceInt(1, 0),
    jceStr(2, 'ignored_color_and_style_token'),
    jceStr(3, content),
    jceInt(4, 1700000000),
    jceStruct(5, Buffer.concat([jceInt(0, 1), jceInt(1, 255), jceStr(2, '#FFFFFF'), jceStr(3, 'font_default')])),
    jceList(6, [badgeStruct, badgeStruct, badgeStruct]),
    jceMap(7, [
      ['ext_room_tag', 'lol_hero_123'],
      ['ext_client_ver', 'android_11.2.0'],
      ['ext_trace_id', 'trace-abcdef-1234567890'],
      ['ext_decoration', 'rainbow_bubble_v2'],
    ]),
    jceStr(8, 'extra_payload_padding_string_0123456789abcdef'),
    jceInt(9, 777),
    jceStruct(10, Buffer.concat([jceInt(0, 9), jceList(1, [jceInt(0, 1), jceInt(0, 2), jceInt(0, 3), jceInt(0, 4)])])),
    jceStr(16, 'extended_tag_16_ignored_metadata'),
    jceMap(17, [['m1', 'v1'], ['m2', 'v2'], ['m3', 'v3'], ['m4', 'v4']]),
  ]);
}

function buildRealisticHuyaGiftFrame({
  itemId = 20277,
  payId = 'pay-998877',
  count = 5,
  uid = 556677,
  nick = '榜一大哥',
  avatar = 'http://huyaimg.msstatic.com/avatar/boss.png',
  templateType = 2,
  itemName = '虎牙一号',
  amountFen = 100000,
} = {}) {
  return Buffer.concat([
    jceInt(0, itemId),
    jceStr(1, payId),
    jceInt(2, count),
    jceStr(3, 'ignored_presenter_nick'),
    jceInt(4, uid),
    jceInt(5, 999999),
    jceStr(6, nick),
    jceStruct(7, Buffer.concat([jceInt(0, 1), jceStr(1, 'combo_meta')])),
    jceStr(14, avatar),
    jceInt(16, templateType),
    jceMap(18, [['combo', '10'], ['effect', 'rocket_v3'], ['sound', 'boom']]),
    jceStr(20, itemName),
    jceStr(25, 'ignored_banner_url_https://example.com/banner.webp'),
    jceList(30, [jceStr(0, 'a'), jceStr(0, 'b'), jceStr(0, 'c')]),
    jceInt(41, amountFen),
    jceStr(45, 'trailing_ignored_field'),
  ]);
}

// ---------- Collector v2 VM test harness (loads real sections from collector.mjs) ----------
function createCollectorV2Harness({
  queueHardLimit = 20000,
  flushMaxBatch = 500,
  dataDir = '',
  db,
  fetchFn,
  sleepFn,
  DateObj,
} = {}) {
  const src = fs.readFileSync('collector.mjs', 'utf8');
  const helpers = src.slice(src.indexOf('const toStr ='), src.indexOf('for (const roomId of roomIds)'));
  const batch = src.slice(src.indexOf('let pendingChats'), src.indexOf('const flushTimer'));
  const dedupAndDispatch = src.slice(src.indexOf('function isDuplicate'), src.indexOf('function handleFrame'));
  const pollMetaCode = src.slice(src.indexOf('async function pollMeta'), src.indexOf('async function metaLoop'));
  const watermarkAndCleanup = src.slice(src.indexOf('async function getFinalizedDayWatermark'), src.indexOf('// ---------- 启动与优雅停机 ----------'));
  const shutdownCode = src.slice(src.indexOf('async function shutdown'), src.indexOf("process.on('uncaughtException'"));

  const logs = [];
  const exitCodes = [];
  const states = [];

  const api = runInNewContext(
    helpers + '\n' + batch + '\n' + dedupAndDispatch + '\n' + pollMetaCode + '\n' + watermarkAndCleanup + '\n' + shutdownCode + `
    ({
      SpaceSavingSketch,
      TwoGenDedup,
      formatBeijingYmd,
      isDuplicate,
      dispatch,
      enqueueUser,
      enqueueChat,
      flushBatch,
      writeBatch,
      drainWrites,
      writeSpillWal,
      replaySpillWal,
      persistSpillWalIfPossible,
      pollMeta,
      cleanup,
      shutdown,
      counts,
      getPending: () => ({
        chats: pendingChats,
        gifts: pendingGifts,
        users: pendingUsers,
        online: pendingOnline,
        samples: pendingSamples,
        exps: pendingExps,
        minuteStats: pendingMinuteStats,
      }),
      getUsersCache: () => usersFlushedCache,
      getFlushErrors: () => flushErrors,
      pushOnline: (room, online) => { queued(); pendingOnline.set(room, online); },
      pushSample: (s) => { queued(); pendingSamples.push(s); },
      pushExp: (ex) => { queued(); pendingExps.push(ex); },
      pushGift: (g) => { queued(); pendingGifts.push(g); },
      pushChat: (c) => { queued(); pendingChats.push(c); },
      setRunning: (v) => { running = v; },
      getStates: () => states,
    })
  `, {
    ...runtime,
    Date: DateObj || Date,
    fs,
    path,
    Buffer,
    R,
    rollupMod,
    performance,
    setImmediate,
    queueMicrotask,
    DATA_DIR: dataDir,
    UA: 'test-ua',
    KEEP_CHAT_DAYS: 30,
    KEEP_SAMPLE_DAYS: 14,
    KEEP_SESSION_DAYS: 90,
    KEEP_USER_DAYS: 30,
    DAY_MS: 86400000,
    QUEUE_HARD_LIMIT: queueHardLimit,
    FLUSH_MAX_BATCH: flushMaxBatch,
    isVerificationChat,
    states,
    beatTimer: 0,
    flushTimer: 0,
    firstCleanup: 0,
    firstRollup: 0,
    cleanupTimer: 0,
    rollupTimer: 0,
    statsTimer: 0,
    process: { pid: process.pid, exit: (code) => exitCodes.push(code) },
    log: (s) => logs.push(s),
    running: true,
    fetch: fetchFn || (async () => { throw new Error('fetch not mocked'); }),
    sleep: sleepFn || (async () => {}),
    AbortSignal,
    setInterval: () => ({ unref() {} }),
    clearInterval: () => {},
    clearTimeout: () => {},
    setTimeout: (fn, ms) => {
      if (ms === 8000) return 0;
      queueMicrotask(fn);
      return 0;
    },
    db: db || {
      withTx: async (cb) => cb({
        client: { query: async () => ({ rows: [], rowCount: 0 }) },
        qRun: async () => ({ rows: [], rowCount: 0 }),
        qAll: async () => [],
        qGet: async () => undefined,
      }),
      qRun: async () => ({ rows: [], rowCount: 0 }),
      qAll: async () => [],
      qGet: async () => undefined,
      pool: { end: async () => {} },
    },
  });

  const makeState = (room = '485503', uid = 999) => ({
    room,
    uid,
    seen: new api.TwoGenDedup(),
    recentKeys: new Map(),
    keywordSketch: new api.SpaceSavingSketch(200),
    keywordDay: api.formatBeijingYmd(Date.now()),
    prevKeywordDay: '',
    prevTopKeyword: '',
    lastSampleTs: 0,
    lastExp: null,
    lastStatus: null,
    online: 0,
    statChats: 0,
    statGifts: 0,
    statGuards: 0,
    statNobles: 0,
    activeSockets: new Set(),
  });

  return { ...api, logs, exitCodes, makeState };
}

// =====================================================================
// 1. jce.mjs pick() parity, bounds safety, and microbenchmark
// =====================================================================
test('jce.mjs pick() and decodeFields() match all() with exact parity for Set, bitmask, BigInt mask, and nested masks', () => {
  const chatBuf = buildRealisticHuyaChatFrame();
  const fullChat = new R(chatBuf).all();

  const pickedSet = new R(chatBuf).pick(new Set([0, 3]));
  assert.deepEqual(Object.keys(pickedSet).sort(), ['0', '3']);
  assert.deepEqual(pickedSet[0], fullChat[0]);
  assert.deepEqual(pickedSet[3], fullChat[3]);

  const pickedMask = decodeFields(chatBuf, (1 << 0) | (1 << 3), { 0: (1 << 0) | (1 << 2) | (1 << 4) });
  assert.deepEqual(Object.keys(pickedMask).sort(), ['0', '3']);
  assert.deepEqual(Object.keys(pickedMask[0]).sort(), ['0', '2', '4']);
  assert.equal(pickedMask[0][0], fullChat[0][0]);
  assert.deepEqual(pickedMask[0][2], fullChat[0][2]);
  assert.deepEqual(pickedMask[0][4], fullChat[0][4]);
  assert.deepEqual(pickedMask[3], fullChat[3]);

  const giftBuf = buildRealisticHuyaGiftFrame();
  const fullGift = new R(giftBuf).all();
  const giftMask = (1n << 0n) | (1n << 1n) | (1n << 2n) | (1n << 4n) | (1n << 6n) | (1n << 14n) | (1n << 16n) | (1n << 20n) | (1n << 41n);
  const pickedGift = decodeFields(giftBuf, giftMask);
  for (const tag of [0, 1, 2, 4, 6, 14, 16, 20, 41]) {
    assert.deepEqual(pickedGift[tag], fullGift[tag], `gift tag ${tag} mismatch`);
  }
  assert.equal(pickedGift[7], undefined);
  assert.equal(pickedGift[18], undefined);
  assert.equal(pickedGift[30], undefined);
  assert.equal(pickedGift[45], undefined);
});

test('jce.mjs pick() enforces identical bounds, EOF, and MAX_DEPTH safety on skipped fields', () => {
  // Skipped tag 5 is an unterminated struct
  const badStruct = Buffer.concat([jceInt(0, 42), Buffer.from([0x5a, 0x00, 0x01])]);
  assert.throws(() => new R(badStruct).pick(1 << 0), RangeError);

  // Skipped tag 5 has 0x7fffffff list length
  const badList = Buffer.concat([jceInt(0, 42), Buffer.from([0x59, 0x02, 0x7f, 0xff, 0xff, 0xff])]);
  assert.throws(() => new R(badList).pick(1 << 0), RangeError);

  // Skipped tag 5 has 0x7fffffff map length
  const badMap = Buffer.concat([jceInt(0, 42), Buffer.from([0x58, 0x02, 0x7f, 0xff, 0xff, 0xff])]);
  assert.throws(() => new R(badMap).pick(1 << 0), RangeError);

  // Skipped tag 5 exceeds MAX_DEPTH=32
  const deepSkipped = Buffer.concat([jceInt(0, 1), Buffer.alloc(40, 0x5a), Buffer.alloc(40, 0x0b)]);
  assert.throws(() => new R(deepSkipped).pick(1 << 0), RangeError);

  // Truncated string1 inside skipped tag 5
  const badStr = Buffer.concat([jceInt(0, 1), Buffer.from([0x56, 0x20, 0x41, 0x42])]);
  assert.throws(() => new R(badStr).pick(1 << 0), RangeError);
});

test('jce.mjs selective pick() microbenchmark is faster than full all() on realistic Huya frames', () => {
  const frame = buildRealisticHuyaChatFrame();
  const mask = (1 << 0) | (1 << 3);
  const nested = { 0: (1 << 0) | (1 << 2) | (1 << 4) };

  // Warmup both paths equally before measuring
  let sink = 0;
  for (let i = 0; i < 2000; i++) {
    sink += new R(frame).all()[0][0];
    sink += new R(frame).pick(mask, nested)[0][0];
  }

  const N = 10000;
  const trials = 5;
  const allTimes = [];
  const pickTimes = [];

  for (let t = 0; t < trials; t++) {
    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      const m = new R(frame).all();
      sink += m[0][0] + m[3].length;
    }
    allTimes.push(performance.now() - t0);

    const t1 = performance.now();
    for (let i = 0; i < N; i++) {
      const m = new R(frame).pick(mask, nested);
      sink += m[0][0] + m[3].length;
    }
    pickTimes.push(performance.now() - t1);
  }

  allTimes.sort((a, b) => a - b);
  pickTimes.sort((a, b) => a - b);
  const medianAll = allTimes[Math.floor(trials / 2)];
  const medianPick = pickTimes[Math.floor(trials / 2)];
  const speedup = medianAll / medianPick;

  assert.ok(sink > 0);
  assert.ok(
    medianPick < medianAll,
    `expected pick() median (${medianPick.toFixed(2)}ms) < all() median (${medianAll.toFixed(2)}ms), speedup=${speedup.toFixed(2)}x`
  );
});

// =====================================================================
// 2. 60-second users write-behind LRU coalescer
// =====================================================================
test('60s users LRU coalescer skips repeated identical chatter and flushes immediately on nick/avatar change or >=60s expiry', async () => {
  const userBatches = [];
  let failOthers = false;

  const db = {
    async withTx(cb) {
      const tx = {
        client: {
          async query(sql, params) {
            if (failOthers && sql.startsWith('INSERT INTO users')) {
              const err = new Error('transient');
              err.code = '57P01';
              throw err;
            }
            if (sql.startsWith('INSERT INTO users')) {
              userBatches.push({
                sql,
                uids: Array.from(params[0]),
                nicks: Array.from(params[1]),
                avatars: Array.from(params[2]),
              });
            }
            return { rows: [], rowCount: 0 };
          },
        },
        qRun: async () => ({ rows: [], rowCount: 0 }),
        qAll: async () => [],
        qGet: async () => undefined,
      };
      return cb(tx);
    },
  };

  const c = createCollectorV2Harness({ db });
  const t0 = 1_700_000_000_000;

  // 1) First-seen users (unsorted) -> must flush sorted ascending
  c.enqueueUser('300', 'Charlie', 'https://a/3.png', t0);
  c.enqueueUser('100', 'Alice', 'https://a/1.png', t0);
  c.enqueueUser('200', 'Bob', 'https://a/2.png', t0);
  await c.flushBatch();
  assert.equal(userBatches.length, 1);
  assert.deepEqual(userBatches[0].uids, ['100', '200', '300']);

  // 2) Repeated identical chatter < 60s -> MUST be skipped
  c.enqueueUser('100', 'Alice', 'https://a/1.png', t0 + 15_000);
  c.enqueueUser('200', '匿名', '', t0 + 20_000); // anonymous/empty must not trigger redundant write
  assert.equal(c.getPending().users.size, 0, 'identical chatter <60s should be coalesced before enqueue');
  await c.flushBatch();
  assert.equal(userBatches.length, 1, 'no extra users upsert expected when all users were coalesced');

  // 3) Nick change < 60s -> MUST flush immediately
  c.enqueueUser('100', 'AliceRenamed', 'https://a/1.png', t0 + 25_000);
  assert.equal(c.getPending().users.size, 1);
  await c.flushBatch();
  assert.equal(userBatches.length, 2);
  assert.deepEqual(userBatches[1].uids, ['100']);
  assert.deepEqual(userBatches[1].nicks, ['AliceRenamed']);

  // 4) Avatar change < 60s -> MUST flush immediately
  c.enqueueUser('200', 'Bob', 'https://a/2-new.png', t0 + 30_000);
  await c.flushBatch();
  assert.equal(userBatches.length, 3);
  assert.deepEqual(userBatches[2].uids, ['200']);
  assert.deepEqual(userBatches[2].avatars, ['https://a/2-new.png']);

  // 5) Staleness >= 60s -> MUST flush again
  c.enqueueUser('300', 'Charlie', 'https://a/3.png', t0 + 60_000);
  await c.flushBatch();
  assert.equal(userBatches.length, 4);
  assert.deepEqual(userBatches[3].uids, ['300']);

  // 6) Failed flush must NOT populate usersFlushedCache (user retries cleanly!)
  failOthers = true;
  c.enqueueUser('400', 'Dave', 'https://a/4.png', t0 + 61_000);
  await c.flushBatch();
  assert.equal(c.getUsersCache().has('400'), false, 'failed user must not be marked flushed');
  assert.equal(c.getPending().users.has('400'), true, 'failed user must stay queued for retry');

  failOthers = false;
  await c.flushBatch();
  assert.equal(userBatches.length, 5);
  assert.deepEqual(userBatches[4].uids, ['400']);
  assert.equal(c.getUsersCache().has('400'), true);
});

// =====================================================================
// 3. Columnar UNNEST batch ingest + room_minute_stats + immediate re-drain
// =====================================================================
test('columnar UNNEST batch ingest executes 1 SQL per table for 2,000 rows, 1 batched UPDATE rooms, and upserts room_minute_stats', async () => {
  const queries = [];
  const db = {
    async withTx(cb) {
      const tx = {
        client: {
          async query(sql, params) {
            queries.push({ sql, params });
            return { rows: [], rowCount: 0 };
          },
        },
        qRun: async (sql, ...params) => {
          queries.push({ sql, params });
          return { rows: [], rowCount: 0 };
        },
        qAll: async () => [],
        qGet: async () => undefined,
      };
      return cb(tx);
    },
  };

  const c = createCollectorV2Harness({ db, flushMaxBatch: 5000 });
  const bucket1 = Math.floor(1_700_000_000_000 / 60000) * 60000;
  const bucket2 = bucket1 + 60000;

  // 2,000 chats (1,995 normal + 5 verify)
  for (let i = 0; i < 2000; i++) {
    c.enqueueChat({
      room: i % 2 === 0 ? '485503' : '339124',
      ts: (i < 1000 ? bucket1 : bucket2) + (i % 50000),
      uid: String(1000 + (i % 50)),
      nick: `u${i % 50}`,
      content: i < 5 ? `牛牛认证 1000${i}` : `msg-${i}`,
    });
  }
  // 500 gifts
  for (let i = 0; i < 500; i++) {
    c.pushGift({
      room: '485503',
      ts: bucket1 + i,
      uid: String(2000 + (i % 20)),
      nick: `g${i % 20}`,
      itemId: 4,
      itemName: '虎粮',
      count: 1,
      amountFen: 100,
      payId: `p-${i}`,
      templateType: 0,
    });
  }
  // 100 users
  for (let i = 100; i >= 1; i--) {
    c.enqueueUser(String(i), `user-${i}`, '', bucket1 + i);
  }
  // 10 rooms online updates
  for (let i = 0; i < 10; i++) {
    c.pushOnline(String(100000 + i), 500 + i * 10);
  }
  // 50 online samples
  for (let i = 0; i < 50; i++) {
    c.pushSample({ room: '485503', ts: bucket1 + i * 1000, online: 1000 + i * 10 });
  }
  // 20 exp samples (exp increases from 1000 to 1190 -> delta 190 -> 1900 fen)
  for (let i = 0; i < 20; i++) {
    c.pushExp({ room: '485503', ts: bucket1 + i * 1000, level: 50, exp: 1000 + i * 10 });
  }

  await c.flushBatch();

  const giftsSql = queries.filter((q) => q.sql.startsWith('INSERT INTO gifts '));
  const usersSql = queries.filter((q) => q.sql.startsWith('INSERT INTO users '));
  const chatsSql = queries.filter((q) => q.sql.startsWith('INSERT INTO chats '));
  const roomsSql = queries.filter((q) => q.sql.startsWith('UPDATE rooms r SET online'));
  const samplesSql = queries.filter((q) => q.sql.startsWith('INSERT INTO online_samples '));
  const expsSql = queries.filter((q) => q.sql.startsWith('INSERT INTO exp_samples '));
  const minuteSql = queries.filter((q) => q.sql.startsWith('INSERT INTO room_minute_stats '));

  assert.equal(giftsSql.length, 1, 'gifts must be 1 single UNNEST query');
  assert.equal(usersSql.length, 1, 'users must be 1 single UNNEST query');
  assert.equal(chatsSql.length, 1, 'chats must be 1 single UNNEST query for 2,000 rows');
  assert.equal(roomsSql.length, 1, 'rooms online must be 1 single batched UNNEST UPDATE');
  assert.equal(samplesSql.length, 1, 'online_samples must be 1 single UNNEST query');
  assert.equal(expsSql.length, 1, 'exp_samples must be 1 single UNNEST query');
  assert.equal(minuteSql.length, 1, 'room_minute_stats must be 1 single UNNEST upsert');

  assert.match(chatsSql[0].sql, /SELECT \* FROM unnest\(/);
  assert.equal(chatsSql[0].params.length, 7);
  assert.equal(chatsSql[0].params[0].length, 2000);

  assert.match(giftsSql[0].sql, /SELECT \* FROM unnest\(/);
  assert.equal(giftsSql[0].params[0].length, 500);

  assert.match(roomsSql[0].sql, /IS DISTINCT FROM v\.online/);
  assert.equal(roomsSql[0].params[0].length, 10);

  // Verify users UIDs sorted lexicographically ascending
  const uids = usersSql[0].params[0];
  assert.equal(uids.length, 100);
  for (let i = 1; i < uids.length; i++) {
    assert.ok(uids[i - 1] < uids[i], `users UIDs not sorted at index ${i}: ${uids[i - 1]} >= ${uids[i]}`);
  }

  // Verify room_minute_stats values for room 485503 at bucket1:
  // i=0..999 even => 500 chats in room 485503; i=0,2,4 are verify => 497 non-verify chats
  // 500 gifts * 100 fen = 50000 fen; exp delta = 190 * 10 = 1900 fen; peak online = 1000 + 49*10 = 1490
  const mParams = minuteSql[0].params;
  const idx = mParams[0].findIndex((r, j) => r === '485503' && mParams[1][j] === bucket1);
  assert.ok(idx !== -1, 'room_minute_stats must include 485503 bucket1');
  assert.equal(mParams[2][idx], 497, 'verify chats must be excluded from room_minute_stats.chats');
  assert.equal(mParams[3][idx], 500, 'gifts count');
  assert.equal(mParams[4][idx], 50000, 'revenue_fen');
  assert.equal(mParams[5][idx], 50000, 'spend_fen');
  assert.equal(mParams[6][idx], 1900, 'exp_delta_fen');
  assert.equal(mParams[7][idx], 1490, 'peak_online');
});

test('immediate re-drain flushes backlog arriving mid-flight without waiting for 500ms interval', async () => {
  const firstHold = Promise.withResolvers();
  let flushCount = 0;

  const db = {
    async withTx(cb) {
      flushCount++;
      if (flushCount === 1) await firstHold.promise;
      return cb({
        client: { query: async () => ({ rows: [], rowCount: 0 }) },
        qRun: async () => ({ rows: [], rowCount: 0 }),
        qAll: async () => [],
        qGet: async () => undefined,
      });
    },
  };

  const c = createCollectorV2Harness({ db, flushMaxBatch: 5 });
  c.pushChat({ room: '485503', ts: Date.now(), uid: '1', nick: 'a', content: 'first' });
  const firstFlush = c.flushBatch();

  // While first flush is in flight, a gift arrives
  c.pushGift({ room: '485503', ts: Date.now(), uid: '2', nick: 'b', itemId: 1, itemName: '虎粮', count: 1, amountFen: 100, payId: 'p1', templateType: 0 });
  firstHold.resolve();
  await firstFlush;

  // Yield one tick for setImmediate scheduled re-drain
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));

  assert.equal(c.getPending().gifts.length, 0, 'pending gift must be immediately re-drained');
  assert.ok(flushCount >= 2, `expected immediate re-drain tx >= 2, got ${flushCount}`);
});

// =====================================================================
// 4. Spill-WAL durability: shutdown failure -> atomic write -> startup replay & unlink
// =====================================================================
test('Spill-WAL persists 100% of gifts and is_verify=1 chats on shutdown failure and replays + unlinks cleanly on startup', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nncm-spill-wal-'));
  const walPath = path.join(tmpDir, 'collector-spill.wal');

  try {
    // Phase A: DB permanently failing on shutdown
    const failingDb = {
      async withTx() {
        const err = new Error('db unreachable');
        err.code = '57P01';
        throw err;
      },
      pool: { end: async () => {} },
    };
    const c1 = createCollectorV2Harness({ db: failingDb, dataDir: tmpDir });
    const ts = 1_700_000_000_000;

    for (let i = 0; i < 5; i++) {
      c1.pushGift({
        room: '485503',
        ts: ts + i,
        uid: String(9000 + i),
        nick: `boss${i}`,
        itemId: 4,
        itemName: '藏宝图',
        count: 1,
        amountFen: 500000,
        payId: `wal-pay-${i}`,
        templateType: 0,
      });
    }
    c1.enqueueChat({ room: '485503', ts: ts + 10, uid: '5001', nick: 'v1', content: '牛牛认证 123456' });
    c1.enqueueChat({ room: '485503', ts: ts + 11, uid: '5002', nick: 'v2', content: '牛牛暗号 开心 快乐 顺利' });
    c1.enqueueChat({ room: '485503', ts: ts + 12, uid: '6001', nick: 'n1', content: '普通弹幕一条' });

    await c1.shutdown('SIGTERM');
    assert.equal(c1.exitCodes.at(-1), 1);
    assert.equal(fs.existsSync(walPath), true, 'collector-spill.wal must be written on failed shutdown');

    // Append a corrupt truncated trailing line to verify crash-resilient replay
    fs.appendFileSync(walPath, '{"t":"chat","d":{"truncated\n', 'utf8');

    // Phase B: Restart against healthy DB -> replaySpillWal
    const insertedGifts = [];
    const insertedChats = [];
    const healthyDb = {
      async withTx(cb) {
        return cb({
          client: {
            async query(sql, params) {
              if (sql.startsWith('INSERT INTO gifts ')) {
                for (let i = 0; i < params[0].length; i++) {
                  insertedGifts.push({ payId: params[9][i], amountFen: params[7][i], uid: params[2][i] });
                }
              } else if (sql.startsWith('INSERT INTO chats ')) {
                for (let i = 0; i < params[0].length; i++) {
                  insertedChats.push({ content: params[4][i], isVerify: params[6][i] });
                }
              }
              return { rows: [], rowCount: 0 };
            },
          },
          qRun: async () => ({ rows: [], rowCount: 0 }),
          qAll: async () => [],
          qGet: async () => undefined,
        });
      },
      pool: { end: async () => {} },
    };

    const c2 = createCollectorV2Harness({ db: healthyDb, dataDir: tmpDir });
    const res = await c2.replaySpillWal(walPath);

    assert.equal(res.flushed, true);
    assert.equal(res.gifts, 5);
    assert.equal(res.chats, 3);
    assert.equal(fs.existsSync(walPath), false, 'collector-spill.wal must be unlinked after successful replay');

    assert.equal(insertedGifts.length, 5);
    assert.deepEqual(insertedGifts.map((g) => g.payId), ['wal-pay-0', 'wal-pay-1', 'wal-pay-2', 'wal-pay-3', 'wal-pay-4']);
    assert.equal(insertedChats.filter((ch) => ch.isVerify === 1).length, 2, '100% of verify chats must be preserved');
    assert.ok(insertedChats.some((ch) => ch.content === '普通弹幕一条'));

    // Phase C: Byte cap prioritizes gifts + verify chats over normal chats
    const smallCapRes = c2.writeSpillWal(
      walPath,
      {
        gifts: [{ room: '485503', ts, uid: '1', nick: 'g', itemId: 1, itemName: '虎粮', count: 1, amountFen: 100, payId: 'cap-1', templateType: 0 }],
        chats: [
          { room: '485503', ts, uid: '2', nick: 'v', content: '牛牛认证 888888', isVerify: 1 },
          ...Array.from({ length: 50 }, (_, i) => ({ room: '485503', ts, uid: '3', nick: 'n', content: `spam-${i}-${'x'.repeat(100)}`, isVerify: 0 })),
        ],
        users: [],
      },
      512
    );
    assert.equal(smallCapRes.writtenGifts, 1);
    assert.equal(smallCapRes.writtenVerifyChats, 1);
    assert.ok(smallCapRes.bytes <= 512, `expected bytes <= 512, got ${smallCapRes.bytes}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// =====================================================================
// 5. SpaceSavingSketch top-K accuracy, memory bound, & Beijing rollover
// =====================================================================
test('SpaceSavingSketch accurately tracks top keywords within bounded 200-entry memory and rolls over at Beijing midnight', (t) => {
  const c = createCollectorV2Harness();
  const sketch = new c.SpaceSavingSketch(200);

  // Heavy hitters + 10,000 truly unique noise messages + verify chats + stop words
  for (let i = 0; i < 300; i++) sketch.observeMessage('牛逼！！');
  for (let i = 0; i < 200; i++) sketch.observeMessage('哈哈哈哈哈哈');
  for (let i = 0; i < 150; i++) sketch.observeMessage('66666666');
  for (let i = 0; i < 500; i++) sketch.observeMessage('牛牛认证 123456'); // must be excluded
  for (let i = 0; i < 500; i++) sketch.observeMessage('的'); // stop word must be excluded
  for (let i = 0; i < 10000; i++) sketch.observeMessage(`噪声${i.toString(36)}`);

  assert.ok(sketch.size <= 200, `expected bounded size <= 200, got ${sketch.size}`);
  const top3 = sketch.top(3).map((x) => x.text);
  assert.equal(top3[0], '牛逼');
  assert.equal(top3[1], '哈哈');
  assert.equal(top3[2], '666');

  // Verify pure singleton noise never produces false-positive keywords
  const noiseOnly = new c.SpaceSavingSketch(200);
  for (let i = 0; i < 2000; i++) noiseOnly.observeMessage(`独条${i.toString(36)}`);
  assert.equal(noiseOnly.size, 200);
  assert.equal(noiseOnly.topKeyword(), '');

  // Verify Beijing midnight rollover via dispatch()
  // 2026-04-14 23:59:59+08:00 = 2026-04-14T15:59:59Z
  const beforeMidnight = Date.parse('2026-04-14T15:59:59Z');
  t.mock.timers.enable({ apis: ['Date'], now: beforeMidnight });

  const cRoll = createCollectorV2Harness({ DateObj: globalThis.Date });
  const state = cRoll.makeState('485503', 999);
  for (let i = 0; i < 5; i++) {
    cRoll.dispatch(state, 1400, buildRealisticHuyaChatFrame({ uid: 100 + i, content: '昨日热词' }), `roll-a-${i}`);
  }
  assert.equal(state.keywordDay, '2026-04-14');
  assert.equal(state.keywordSketch.topKeyword(), '昨日热词');

  // Tick 2 seconds into 2026-04-15 00:00:01+08:00
  t.mock.timers.tick(2000);
  for (let i = 0; i < 3; i++) {
    cRoll.dispatch(state, 1400, buildRealisticHuyaChatFrame({ uid: 200 + i, content: '今日热词' }), `roll-b-${i}`);
  }
  assert.equal(state.keywordDay, '2026-04-15');
  assert.equal(state.prevKeywordDay, '2026-04-14');
  assert.equal(state.prevTopKeyword, '昨日热词');
  assert.equal(state.keywordSketch.topKeyword(), '今日热词');
});

// =====================================================================
// 6. 2-generation time-bucketed dedup under 25k burst
// =====================================================================
test('2-generation dedup deduplicates 100% of 25k burst IDs across 2s overlap and expires after 2 rotations', () => {
  const c = createCollectorV2Harness();
  const dedup = new c.TwoGenDedup(10000, 100000);
  const t0 = 1_700_000_000_000;
  dedup.rotatedAt = t0;

  // Insert 25,000 unique IDs (would overflow legacy 12k Set!)
  for (let i = 0; i < 25000; i++) {
    assert.equal(dedup.hasOrAdd(`msg-${i}`, t0 + 1000), false);
  }
  // Every single ID (including msg-0) must still be deduplicated during 2s overlap
  assert.equal(dedup.hasOrAdd('msg-0', t0 + 2500), true);
  assert.equal(dedup.hasOrAdd('msg-12499', t0 + 2500), true);
  assert.equal(dedup.hasOrAdd('msg-24999', t0 + 2500), true);

  // Rotate once at t0 + 10_000: curr -> prev, all 25k IDs STILL deduplicated in prev
  assert.equal(dedup.hasOrAdd('msg-new-1', t0 + 10000), false);
  assert.equal(dedup.hasOrAdd('msg-0', t0 + 11000), true);
  assert.equal(dedup.hasOrAdd('msg-24999', t0 + 11000), true);

  // Rotate a second time at t0 + 20_000: old prev is dropped cleanly
  assert.equal(dedup.hasOrAdd('msg-new-2', t0 + 20000), false);
  assert.equal(dedup.hasOrAdd('msg-0', t0 + 20500), false, 'expired generation must be reclaimed');
  assert.equal(dedup.hasOrAdd('msg-new-1', t0 + 20500), true, 'previous generation must remain live');
});

// =====================================================================
// 7. pollMeta single UPDATE rooms + cleanup chunked live_sessions & watermark check
// =====================================================================
test('pollMeta collapses room metadata updates into 1 single UPDATE rooms statement', async () => {
  const queries = [];
  const db = {
    async qGet() { return undefined; },
    async qRun(sql, ...params) {
      queries.push({ sql, params });
      return { rows: [], rowCount: 1 };
    },
  };
  const fetchFn = async () => ({
    ok: true,
    async json() {
      return {
        data: {
          liveStatus: 'ON',
          profileInfo: { uid: 12345, nick: '主播A', avatar180: 'http://img.huya.com/a.jpg' },
        },
      };
    },
  });

  const c = createCollectorV2Harness({ db, fetchFn });
  const state = c.makeState('485503', null);
  await c.pollMeta(state);

  const roomUpdates = queries.filter((q) => /^\s*UPDATE rooms\b/i.test(q.sql));
  assert.equal(roomUpdates.length, 1, `expected exactly 1 UPDATE rooms query, got ${roomUpdates.length}`);
  assert.equal(state.uid, 12345);
});

test('cleanup chunks live_sessions DELETE at LIMIT 2000 and refuses raw chats/gifts purge without finalized_day watermark', async () => {
  const calls = [];
  let finalizedDay = '';
  let sessionDeleteBatch = 0;

  const db = {
    async qGet(sql) {
      if (sql.includes("key = 'finalized_day'")) {
        return finalizedDay ? { value: finalizedDay } : undefined;
      }
      return undefined;
    },
    async qRun(sql, ...params) {
      calls.push({ sql, params });
      if (sql.includes('DELETE FROM live_sessions')) {
        sessionDeleteBatch++;
        return { rowCount: sessionDeleteBatch === 1 ? 2000 : 120, rows: [] };
      }
      return { rowCount: 0, rows: [] };
    },
  };

  const c = createCollectorV2Harness({ db });

  // Without finalized_day watermark: chats & gifts MUST NOT be deleted
  await c.cleanup();
  assert.equal(calls.some((x) => x.sql.includes('DELETE FROM chats')), false);
  assert.equal(calls.some((x) => x.sql.includes('DELETE FROM gifts')), false);
  const sessionDeletes = calls.filter((x) => x.sql.includes('DELETE FROM live_sessions'));
  assert.equal(sessionDeletes.length, 2, 'live_sessions must loop until chunk < 2000');
  assert.match(sessionDeletes[0].sql, /LIMIT 2000/);

  // With finalized_day watermark older than retention cutoff: chats & gifts cutoff clamped to finalizedDay end
  calls.length = 0;
  sessionDeleteBatch = 0;
  finalizedDay = '2025-01-01';
  await c.cleanup();
  const chatDelete = calls.find((x) => x.sql.includes('DELETE FROM chats'));
  const giftDelete = calls.find((x) => x.sql.includes('DELETE FROM gifts'));
  assert.ok(chatDelete, 'chats delete should run when finalized_day exists');
  assert.ok(giftDelete, 'gifts delete should run when finalized_day exists');
  const expectedBound = rollupMod.dayBoundsMs('2025-01-01').end;
  assert.equal(chatDelete.params[0], expectedBound, 'raw chats cutoff must clamp to finalized_day end');
  assert.equal(giftDelete.params[0], expectedBound, 'raw gifts cutoff must clamp to finalized_day end');
});

// =====================================================================
// 8. runtime.mjs maintenanceQueue persistent 3-day downtime catch-up with pacing
// =====================================================================
test('maintenanceQueue resumes from persisted finalized_day + 1 across 3-day downtime with pacing and failure recovery', async () => {
  const rolledDays = [];
  const rolledAt = [];
  const persistedHistory = [];
  let persisted = '2026-04-10';
  let failOnceOn12 = true;

  // Fixed clock on 2026-04-14 10:00 local time
  const realDateNow = Date.now;
  const fixedNow = new Date(2026, 3, 14, 10, 0, 0, 0).getTime();
  Date.now = () => fixedNow;

  try {
    const schedule = runtime.maintenanceQueue({
      formatDay: rollupMod.formatYmd,
      running: () => true,
      log: () => {},
      cleanup: async () => {},
      getFinalizedDay: async () => persisted,
      setFinalizedDay: async (dayStr) => {
        persisted = dayStr;
        persistedHistory.push(dayStr);
      },
      paceMs: 25,
      async rollup(dayStr) {
        rolledDays.push(dayStr);
        rolledAt.push(performance.now());
        if (dayStr === '2026-04-12' && failOnceOn12) {
          failOnceOn12 = false;
          throw new Error('transient rollup error');
        }
      },
    });

    // Cycle 1: catches up 2026-04-11, fails on 2026-04-12 (must persist 2026-04-11 only)
    await schedule('rollup');
    assert.deepEqual(rolledDays, ['2026-04-11', '2026-04-12']);
    assert.equal(persisted, '2026-04-11');
    assert.ok(rolledAt[1] - rolledAt[0] >= 15, `expected pacing sleep between days, got ${(rolledAt[1] - rolledAt[0]).toFixed(1)}ms`);

    // Cycle 2: resumes from 2026-04-12 (never skips T-2/T-3!), finishes 12, 13, then today 14
    await schedule('rollup');
    assert.deepEqual(rolledDays, ['2026-04-11', '2026-04-12', '2026-04-12', '2026-04-13', '2026-04-14']);
    assert.deepEqual(persistedHistory, ['2026-04-11', '2026-04-12', '2026-04-13']);
    assert.equal(persisted, '2026-04-13', 'today must not be marked finalized');
    assert.ok(rolledAt[3] - rolledAt[2] >= 15, 'expected pacing sleep between 12 and 13');
    assert.ok(rolledAt[4] - rolledAt[3] >= 15, 'expected pacing sleep between 13 and 14');

    // Cycle 3: steady-state only rolls up today immediately
    await schedule('rollup');
    assert.deepEqual(rolledDays, ['2026-04-11', '2026-04-12', '2026-04-12', '2026-04-13', '2026-04-14', '2026-04-14']);
  } finally {
    Date.now = realDateNow;
  }
});

// =====================================================================
// 9. WS app-level cmd21 liveness separation, recycle 30s retry, & jitter bounds
// =====================================================================
test('WS separates TCP pong from app-level cmd21 liveness, retries failed recycle in 30s, and jitters WS/meta timers', async () => {
  const src = fs.readFileSync('collector.mjs', 'utf8');
  const jitterCode = src.slice(src.indexOf('const META_INTERVAL_MS ='), src.indexOf('function log(msg)'));
  const wsCode = src.slice(src.indexOf('let running = true;'), src.indexOf('// ---------- 元数据轮询 ----------'));

  const sockets = [];
  const intervals = [];
  const timeouts = [];
  const logs = [];
  let now = 1_700_000_000_000;

  class FakeWebSocket {
    static OPEN = 1;
    constructor(url) {
      this.url = url;
      this.readyState = FakeWebSocket.OPEN;
      this.handlers = new Map();
      this.sent = [];
      this.pings = 0;
      this.terminated = false;
      sockets.push(this);
    }
    on(ev, fn) { this.handlers.set(ev, fn); }
    emit(ev, ...args) { const fn = this.handlers.get(ev); if (fn) fn(...args); }
    removeAllListeners() { this.handlers.clear(); }
    send(buf) { this.sent.push(buf); }
    ping() { this.pings++; }
    terminate() { this.terminated = true; this.readyState = 3; }
  }

  const fakeDate = { now: () => now };
  const api = runInNewContext(
    jitterCode + '\n' + wsCode + '\n({ nextRecycleMs, nextMetaIntervalMs, openWsConn, wsLoop, stop: () => { running = false; } })',
    {
      Date: fakeDate,
      Math,
      Buffer,
      WebSocket: FakeWebSocket,
      HUYA_WS_URL: 'wss://wsapi.huya.com/?baseinfo=PRECOMPUTED',
      HEARTBEAT_FRAME: Buffer.from([0x00, 0x14]),
      sub: () => Buffer.from([0x00, 0x10]),
      handleFrame: (_state, data, hooks) => {
        if (data && data[0] === 21 && hooks?.onHeartbeatAck) hooks.onHeartbeatAck();
        if (data && data[0] === 17 && hooks?.onSubAck) hooks.onSubAck();
      },
      errorCode: () => 'unknown',
      log: (s) => logs.push(s),
      sleep: async () => {},
      setInterval: (fn, ms) => {
        const entry = { fn, ms, cleared: false };
        intervals.push(entry);
        return entry;
      },
      clearInterval: (entry) => { if (entry) entry.cleared = true; },
      setTimeout: (fn, ms) => {
        const entry = { fn, ms, cleared: false };
        timeouts.push(entry);
        return entry;
      },
      clearTimeout: (entry) => { if (entry) entry.cleared = true; },
      process: { env: {} },
    }
  );

  // Verify jitter bounds (WS_RECYCLE: 20-30m, META: 45s +/- 10s)
  for (let i = 0; i < 50; i++) {
    const r = api.nextRecycleMs();
    assert.ok(r >= 20 * 60 * 1000 && r < 30 * 60 * 1000, `recycle jitter out of range: ${r}`);
    const m = api.nextMetaIntervalMs();
    assert.ok(m >= 35 * 1000 && m <= 55 * 1000, `meta jitter out of range: ${m}`);
  }

  // Test TCP pong does NOT clear app-level cmd21 timeout
  const state = { room: '485503', uid: 999, activeSockets: new Set() };
  const conn = api.openWsConn(state, 999);
  const ws = sockets.at(-1);
  assert.equal(ws.url, 'wss://wsapi.huya.com/?baseinfo=PRECOMPUTED');

  ws.emit('open');
  ws.emit('message', Buffer.from([17])); // cmd17 sub ack
  assert.equal(await conn.ready, true);

  // Heartbeat tick 1 at +15s: send cmd20 + ping; server ONLY answers TCP pong (no cmd21!)
  now += 15000;
  const hbInterval = intervals.find((x) => x.ms === 15000 && !x.cleared);
  assert.ok(hbInterval);
  hbInterval.fn();
  const hbAckTimeout = timeouts.filter((x) => x.ms === 10000 && !x.cleared).at(-1);
  assert.ok(hbAckTimeout, 'cmd21 heartbeat ack timer must be armed');

  ws.emit('pong');
  assert.equal(hbAckTimeout.cleared, false, 'TCP pong MUST NOT clear app-level cmd21 timeout');

  // When cmd21 ack timer fires, stale resolves!
  let staleReason = null;
  conn.stale.then((r) => { staleReason = r; });
  hbAckTimeout.fn();
  await Promise.resolve();
  assert.equal(staleReason, 'hb-stale');
  conn.close('test-done');

  // Test wsLoop retries failed recycle in 30s (NOT 20-30 min!)
  timeouts.length = 0;
  sockets.length = 0;
  const loopState = { room: '485503', uid: 999, activeSockets: new Set() };
  const loopPromise = api.wsLoop(loopState);

  // Initial connect succeeds via cmd17
  const firstWs = sockets[0];
  firstWs.emit('open');
  firstWs.emit('message', Buffer.from([17]));
  await new Promise((r) => setImmediate(r));

  // Find initial recycle timer (20-30 min) and trigger it
  const initialRecycle = timeouts.find((x) => x.ms >= 20 * 60 * 1000 && !x.cleared);
  assert.ok(initialRecycle, 'initial recycle timer must be in 20-30 min window');
  initialRecycle.fn();
  await new Promise((r) => setImmediate(r));

  // Replacement socket fails immediately -> wsLoop must schedule retry in 30s!
  const failedNextWs = sockets[1];
  assert.ok(failedNextWs, 'replacement socket must be opened on recycle');
  failedNextWs.emit('error', new Error('connect refused'));
  await new Promise((r) => setImmediate(r));

  const retryRecycle = timeouts.filter((x) => !x.cleared).find((x) => x.ms === 30000);
  assert.ok(retryRecycle, 'failed recycle must reschedule retry in 30s instead of 20-30 min');

  api.stop();
  retryRecycle.fn();
  await loopPromise;
});
