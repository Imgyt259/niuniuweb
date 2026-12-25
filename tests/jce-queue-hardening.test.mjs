import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { Taf } from 'huya-danma-listener/lib.js';
import * as runtime from '../runtime.mjs';
import { R } from '../jce.mjs';
import { isVerificationChat } from '../rollup.mjs';

// ---------- JCE test encoding helpers ----------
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

function jceChatBody({ uid, nick, avatar = '', content }) {
  const userStruct = Buffer.concat([
    jceInt(0, uid),
    jceStr(2, nick),
    jceStr(4, avatar),
  ]);
  return Buffer.concat([
    jceStruct(0, userStruct),
    jceStr(3, content),
  ]);
}

function jceGiftBody({ itemId, payId, count, uid, nick, avatar = '', templateType = 0, itemName, amountFen }) {
  return Buffer.concat([
    jceInt(0, itemId),
    jceStr(1, payId),
    jceInt(2, count),
    jceInt(4, uid),
    jceStr(6, nick),
    jceStr(14, avatar),
    jceInt(16, templateType),
    jceStr(20, itemName),
    jceInt(41, amountFen),
  ]);
}

function jceGuardBody({ pid = 999, level = 1, uid, nick, noticeType = 0, openDays = 30, guardType = 1, endTime = 1800000000, guardName = '初爱守护' }) {
  return Buffer.concat([
    jceInt(0, pid),
    jceInt(2, level),
    jceInt(3, uid),
    jceStr(4, nick),
    jceInt(5, noticeType),
    jceInt(6, openDays),
    jceInt(11, guardType),
    jceInt(14, endTime),
    jceStr(16, guardName),
  ]);
}

function jceNobleBody({ uid, nick, level = 2, pid = 999, endTime = 1800000000, openFlag = 1, months = 1, payValue = 300 }) {
  const base = Buffer.concat([
    jceInt(0, uid),
    jceStr(1, nick),
    jceInt(2, level),
    jceInt(5, pid),
    jceInt(9, endTime),
    jceInt(12, openFlag),
    jceInt(13, months),
    jceInt(25, payValue),
  ]);
  return jceStruct(0, base);
}

// ---------- Collector harness (loads real code from collector.mjs) ----------
function createCollectorHarness({ queueHardLimit = 20000, flushMaxBatch = 500, db } = {}) {
  const src = readFileSync('collector.mjs', 'utf8');
  const helpers = src.slice(src.indexOf('const toStr ='), src.indexOf('for (const roomId of roomIds)'));
  const batch = src.slice(src.indexOf('let pendingChats'), src.indexOf('const flushTimer'));
  const dedupAndDispatch = src.slice(src.indexOf('function isDuplicate'), src.indexOf('function handleFrame'));
  const logs = [];

  const api = runInNewContext(helpers + '\n' + batch + '\n' + dedupAndDispatch + `
    ({
      dispatch,
      enqueueUser,
      enqueueChat,
      flushBatch,
      writeBatch,
      drainWrites,
      counts,
      getPending: () => ({
        chats: pendingChats,
        gifts: pendingGifts,
        users: pendingUsers,
        online: pendingOnline,
        samples: pendingSamples,
        exps: pendingExps,
      }),
      pushSample: (s) => { queued(); pendingSamples.push(s); },
      pushGift: (g) => { queued(); pendingGifts.push(g); },
      pushChat: (c) => { queued(); pendingChats.push(c); },
      setRunning: (v) => { running = v; },
    })
  `, {
    ...runtime,
    Buffer,
    R,
    performance,
    QUEUE_HARD_LIMIT: queueHardLimit,
    FLUSH_MAX_BATCH: flushMaxBatch,
    isVerificationChat,
    log: (s) => logs.push(s),
    running: true,
    setInterval: () => ({ unref() {} }),
    setTimeout: (fn) => { queueMicrotask(fn); },
    db: db || {
      withTx: async (cb) => cb({
        client: { query: async () => ({ rows: [], rowCount: 0 }) },
        qRun: async () => ({ rows: [], rowCount: 0 }),
      }),
    },
  });

  const makeState = (room = '485503', uid = 999) => ({
    room,
    uid,
    seen: new Set(),
    recentKeys: new Map(),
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

  return { ...api, logs, makeState };
}

// =====================================================================
// 1. JCE decoder hardening & parity tests
// =====================================================================
test('JCE decodes valid Huya frames and all primitive/container types with exact parity', () => {
  const os = new Taf.JceOutputStream();
  os.writeInt32(0, 7);
  const inner = jceChatBody({
    uid: 12345678,
    nick: '牛牛水友',
    avatar: 'http://img.huya.com/a.jpg',
    content: '牛牛认证 123456',
  });
  os.writeBytes(1, new Taf.BinBuffer(inner.buffer.slice(inner.byteOffset, inner.byteOffset + inner.byteLength)));
  const frame = Buffer.from(os.getBuffer());

  const top = new R(frame).all();
  assert.equal(top[0], 7);
  assert.ok(Buffer.isBuffer(top[1]));

  const chat = new R(top[1]).all();
  assert.equal(chat[0][0], 12345678);
  assert.equal(chat[0][2].toString('utf8'), '牛牛水友');
  assert.equal(chat[0][4].toString('utf8'), 'http://img.huya.com/a.jpg');
  assert.equal(chat[3].toString('utf8'), '牛牛认证 123456');

  // Extended tag (>= 15) gift payload
  const giftBuf = jceGiftBody({
    itemId: 4,
    payId: 'pay-001',
    count: 10,
    uid: 88888,
    nick: '大老板',
    templateType: 2,
    itemName: '虎粮',
    amountFen: 1000,
  });
  const gift = new R(giftBuf).all();
  assert.equal(gift[0], 4);
  assert.equal(gift[1].toString('utf8'), 'pay-001');
  assert.equal(gift[2], 10);
  assert.equal(gift[4], 88888);
  assert.equal(gift[20].toString('utf8'), '虎粮');
  assert.equal(gift[41], 1000);

  // Full primitive + container coverage: int16, int32, int64, float, double, string4, map, list, empty struct, zero tag, simple list
  const i64Buf = Buffer.alloc(8);
  i64Buf.writeBigInt64BE(9007199254740993n, 0);
  const f32Buf = Buffer.alloc(4);
  f32Buf.writeFloatBE(1.5, 0);
  const f64Buf = Buffer.alloc(8);
  f64Buf.writeDoubleBE(3.1415926535, 0);
  const longStr = 'x'.repeat(300);
  const payload = Buffer.concat([
    jceInt(0, -1234),
    jceInt(1, -100000),
    jceHeader(2, 3), i64Buf,
    jceHeader(3, 4), f32Buf,
    jceHeader(4, 5), f64Buf,
    jceStr(5, longStr),
    // map(tag 6): 1 entry { "k": 42 }
    jceHeader(6, 8), jceInt(0, 1), jceStr(0, 'k'), jceInt(1, 42),
    // list(tag 7): 2 entries [10, 20]
    jceHeader(7, 9), jceInt(0, 2), jceInt(0, 10), jceInt(0, 20),
    // empty struct(tag 8)
    jceStruct(8, Buffer.alloc(0)),
    // zero tag(tag 9)
    jceHeader(9, 12),
    // simple list(tag 10): 3 bytes [0xaa, 0xbb, 0xcc]
    jceHeader(10, 13), Buffer.from([0x00]), jceInt(0, 3), Buffer.from([0xaa, 0xbb, 0xcc]),
  ]);
  const decoded = new R(payload).all();
  assert.equal(decoded[0], -1234);
  assert.equal(decoded[1], -100000);
  assert.equal(decoded[2], 9007199254740993n);
  assert.equal(decoded[3], 1.5);
  assert.equal(decoded[4], 3.1415926535);
  assert.equal(decoded[5].toString('utf8'), longStr);
  assert.deepEqual(decoded[6], { k: 42 });
  assert.deepEqual(decoded[7], [10, 20]);
  assert.deepEqual(decoded[8], {});
  assert.equal(decoded[9], null);
  assert.deepEqual(decoded[10], Buffer.from([0xaa, 0xbb, 0xcc]));
});

test('JCE throws RangeError on truncated structs, oversized wire lengths, and deep nesting', () => {
  // Truncated struct missing 0x0b (was P0 infinite loop!)
  assert.throws(() => new R(Buffer.from([0x0a])).all(), RangeError);
  assert.throws(() => new R(Buffer.from([0x0a, 0x00, 0x01, 0x16, 0x02, 0x68, 0x69])).all(), RangeError);
  assert.throws(() => new R(Buffer.from([0x0a, 0x0a, 0x0b])).all(), RangeError);
  // Extended tag truncated
  assert.throws(() => new R(Buffer.from([0xfa])).all(), RangeError);

  // 0x7fffffff lengths for map, list, simple-list, string4
  assert.throws(() => new R(Buffer.from([0x08, 0x02, 0x7f, 0xff, 0xff, 0xff])).all(), RangeError);
  assert.throws(() => new R(Buffer.from([0x09, 0x02, 0x7f, 0xff, 0xff, 0xff])).all(), RangeError);
  assert.throws(() => new R(Buffer.from([0x0d, 0x00, 0x02, 0x7f, 0xff, 0xff, 0xff])).all(), RangeError);
  assert.throws(() => new R(Buffer.from([0x07, 0x7f, 0xff, 0xff, 0xff])).all(), RangeError);
  // Truncated string1
  assert.throws(() => new R(Buffer.from([0x06, 0xc8, 0x41, 0x42])).all(), RangeError);
  // Negative lengths (-1)
  assert.throws(() => new R(Buffer.from([0x08, 0x02, 0xff, 0xff, 0xff, 0xff])).all(), RangeError);
  assert.throws(() => new R(Buffer.from([0x09, 0x02, 0xff, 0xff, 0xff, 0xff])).all(), RangeError);
  assert.throws(() => new R(Buffer.from([0x0d, 0x00, 0x02, 0xff, 0xff, 0xff, 0xff])).all(), RangeError);
  assert.throws(() => new R(Buffer.from([0x07, 0xff, 0xff, 0xff, 0xff])).all(), RangeError);
  // Non-integer length type (struct header where length expected)
  assert.throws(() => new R(Buffer.from([0x09, 0x0a, 0x0b])).all(), RangeError);

  // Deep nesting: structs, lists, maps
  const deepStructs = Buffer.concat([Buffer.alloc(100, 0x0a), Buffer.alloc(100, 0x0b)]);
  assert.throws(() => new R(deepStructs).all(), RangeError);

  const deepLists = Buffer.concat(Array.from({ length: 100 }, () => Buffer.from([0x09, 0x00, 0x01])));
  assert.throws(() => new R(deepLists).all(), RangeError);

  const deepMaps = Buffer.concat(Array.from({ length: 100 }, () => Buffer.from([0x08, 0x00, 0x01, 0x0c])));
  assert.throws(() => new R(deepMaps).all(), RangeError);

  // Map __proto__ key cannot pollute Object.prototype
  const protoMap = Buffer.concat([
    jceHeader(0, 8),
    jceInt(0, 1),
    jceStr(0, '__proto__'),
    jceStruct(1, jceInt(0, 1)),
  ]);
  const res = new R(protoMap).all();
  assert.equal(({}).polluted, undefined);
  assert.equal(Object.getPrototypeOf(res[0]), Object.prototype);
});

test('JCE handles 10,000 fuzzed and truncated frames rapidly (<500ms) without hangs or crashes', () => {
  // Deterministic PRNG (xorshift32)
  let seed = 0x12345678;
  const nextU32 = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return seed >>> 0;
  };

  const validSample = jceChatBody({ uid: 42, nick: '测试水友', avatar: 'https://a.b/c.png', content: '哈哈哈哈' });
  const adversarialBytes = [0x0a, 0x0b, 0x08, 0x09, 0x0d, 0x07, 0x06, 0x02, 0x7f, 0xff, 0xfa, 0x00, 0x01, 0x0c];
  const corpus = new Array(10000);

  for (let i = 0; i < 5000; i++) {
    const len = (nextU32() % 64) + 1;
    const buf = Buffer.allocUnsafe(len);
    for (let j = 0; j < len; j++) buf[j] = nextU32() & 0xff;
    corpus[i] = buf;
  }
  for (let i = 5000; i < 7500; i++) {
    const len = (nextU32() % 48) + 1;
    const buf = Buffer.allocUnsafe(len);
    for (let j = 0; j < len; j++) buf[j] = adversarialBytes[nextU32() % adversarialBytes.length];
    corpus[i] = buf;
  }
  for (let i = 7500; i < 10000; i++) {
    const cut = nextU32() % validSample.length;
    corpus[i] = validSample.subarray(0, cut);
  }

  // Brief V8 warmup outside the timed corpus
  for (let i = 0; i < 100; i++) {
    try { new R(corpus[i]).all(); } catch {}
  }

  const started = performance.now();
  let okCount = 0;
  let errCount = 0;
  for (let i = 0; i < corpus.length; i++) {
    try {
      const out = new R(corpus[i]).all();
      assert.equal(typeof out, 'object');
      okCount++;
    } catch (e) {
      assert.ok(e instanceof Error);
      errCount++;
    }
  }
  const elapsedMs = performance.now() - started;

  assert.equal(okCount + errCount, 10000);
  assert.ok(errCount > 0, 'fuzzed corpus should exercise error paths');
  assert.ok(elapsedMs < 500, `expected <500ms for 10,000 frames, got ${elapsedMs.toFixed(2)}ms`);
});

// =====================================================================
// 2. Collector ingress queue cap & preservation tests
// =====================================================================
test('collector ingress cap sheds oldest non-verify chats and preserves 100% of gifts, guards, nobles, and verify chats', () => {
  const c = createCollectorHarness({ queueHardLimit: 10, flushMaxBatch: 100000 });
  const state = c.makeState('485503', 999);

  // 3 old normal chats
  for (let i = 0; i < 3; i++) {
    c.dispatch(state, 1400, jceChatBody({ uid: 1000 + i, nick: `u${i}`, content: `normal-${i}` }), `m-old-${i}`);
  }
  // 2 verification chats
  c.dispatch(state, 1400, jceChatBody({ uid: 5001, nick: 'ver1', content: '牛牛认证 123456' }), 'm-ver-1');
  c.dispatch(state, 1400, jceChatBody({ uid: 5002, nick: 'ver2', content: '牛牛暗号 开心 快乐 顺利' }), 'm-ver-2');

  // 15 more normal chats (triggers overflow past QUEUE_HARD_LIMIT = 10)
  for (let i = 3; i < 18; i++) {
    c.dispatch(state, 1400, jceChatBody({ uid: 1000 + i, nick: `u${i}`, content: `normal-${i}` }), `m-norm-${i}`);
  }

  // Paid gift, guard, and noble under full chat/user queue pressure
  c.dispatch(state, 6501, jceGiftBody({ itemId: 4, payId: 'p1', count: 1, uid: 9001, nick: 'gifter', itemName: '虎粮', amountFen: 500 }), 'm-gift-1');
  c.dispatch(state, 1020001, jceGuardBody({ pid: 999, uid: 9002, nick: 'guardian', openDays: 30 }), 'm-guard-1');
  c.dispatch(state, 1001, jceNobleBody({ pid: 999, uid: 9003, nick: 'noble', level: 2, payValue: 300 }), 'm-noble-1');

  // Another verification chat after queue is already saturated
  c.dispatch(state, 1400, jceChatBody({ uid: 5003, nick: 'ver3', content: '牛牛改密 654321' }), 'm-ver-3');

  const p = c.getPending();
  assert.equal(p.chats.length, 10, 'pendingChats must stay capped at QUEUE_HARD_LIMIT');
  assert.deepEqual(
    Array.from(p.chats, (x) => x.content),
    [
      '牛牛认证 123456',
      '牛牛暗号 开心 快乐 顺利',
      'normal-11',
      'normal-12',
      'normal-13',
      'normal-14',
      'normal-15',
      'normal-16',
      'normal-17',
      '牛牛改密 654321',
    ]
  );

  // 100% of paid gifts / guards / nobles preserved
  assert.equal(p.gifts.length, 3);
  assert.deepEqual(Array.from(p.gifts, (g) => g.uid), ['9001', '9002', '9003']);

  // pendingUsers bounded and preserves all priority (verify + gifter/guard/noble) users
  assert.ok(p.users.size <= 10, `expected pendingUsers <= 10, got ${p.users.size}`);
  for (const uid of ['5001', '5002', '5003', '9001', '9002', '9003']) {
    assert.ok(p.users.has(uid), `priority user ${uid} must not be evicted`);
  }
});

test('collector never drops verify chats even when queue is full of verify chats, while rejecting overflow normal chats', () => {
  const c = createCollectorHarness({ queueHardLimit: 4, flushMaxBatch: 100000 });
  const state = c.makeState('485503', 999);

  for (let i = 1; i <= 4; i++) {
    c.dispatch(state, 1400, jceChatBody({ uid: 7000 + i, nick: `v${i}`, content: `牛牛认证 1000${i}` }), `v-${i}`);
  }
  for (let i = 1; i <= 5; i++) {
    c.dispatch(state, 1400, jceChatBody({ uid: 8000 + i, nick: `n${i}`, content: `spam-${i}` }), `n-${i}`);
  }
  c.dispatch(state, 1400, jceChatBody({ uid: 7005, nick: 'v5', content: '牛牛认证 10005' }), 'v-5');

  const p = c.getPending();
  assert.equal(p.chats.length, 5);
  assert.deepEqual(
    Array.from(p.chats, (x) => x.content),
    ['牛牛认证 10001', '牛牛认证 10002', '牛牛认证 10003', '牛牛认证 10004', '牛牛认证 10005']
  );
  // Spam users must not evict verify users or grow past cap
  assert.equal(p.users.size, 5);
  for (let i = 1; i <= 5; i++) assert.ok(p.users.has(String(7000 + i)));
});

test('writeBatch retry overflow preserves verify chats and sheds oldest non-verify chats first', async () => {
  const hold = Promise.withResolvers();
  const db = {
    async withTx(cb) {
      return cb({
        client: {
          async query() {
            await hold.promise;
            const err = new Error('temp failure');
            err.code = '57P01';
            throw err;
          },
        },
        async qRun() { return { rows: [], rowCount: 0 }; },
      });
    },
  };

  const c = createCollectorHarness({ queueHardLimit: 4, flushMaxBatch: 100000, db });
  c.enqueueChat({ room: '485503', ts: 1, uid: '1', nick: 'a', content: 'old-norm-1' });
  c.enqueueChat({ room: '485503', ts: 2, uid: '2', nick: 'b', content: '牛牛认证 999999' });
  c.enqueueChat({ room: '485503', ts: 3, uid: '3', nick: 'c', content: 'old-norm-2' });

  const inflight = c.flushBatch();
  // Arrive while first batch is failing in flight
  c.enqueueChat({ room: '485503', ts: 4, uid: '4', nick: 'd', content: 'new-norm-3' });
  c.enqueueChat({ room: '485503', ts: 5, uid: '5', nick: 'e', content: 'new-norm-4' });
  c.enqueueChat({ room: '485503', ts: 6, uid: '6', nick: 'f', content: 'new-norm-5' });

  hold.resolve();
  await inflight;

  const p = c.getPending();
  assert.equal(p.chats.length, 4);
  assert.deepEqual(
    Array.from(p.chats, (x) => x.content),
    ['牛牛认证 999999', 'new-norm-3', 'new-norm-4', 'new-norm-5']
  );
});

// =====================================================================
// 3. writeBatch() isolation, synchronous_commit = off, sorted users UIDs
// =====================================================================
test('writeBatch isolates paid gift commits from chat/user failure, sets synchronous_commit=off, and sorts user UIDs ascending', async () => {
  const committedTxs = [];
  const rolledBackTxs = [];
  let failOthersOnce = true;

  const db = {
    async withTx(cb) {
      const statements = [];
      const tx = {
        client: {
          async query(sql, vals) {
            statements.push({ sql, vals });
            if (failOthersOnce && sql.startsWith('INSERT INTO chats')) {
              const err = new Error('deadlock detected');
              err.code = '40P01';
              throw err;
            }
            return { rows: [], rowCount: 0 };
          },
        },
        async qRun(sql, ...params) {
          statements.push({ sql, vals: params });
          return { rows: [], rowCount: 0 };
        },
      };
      try {
        const res = await cb(tx);
        committedTxs.push(statements);
        return res;
      } catch (e) {
        rolledBackTxs.push({ statements, err: e });
        throw e;
      }
    },
  };

  const c = createCollectorHarness({ queueHardLimit: 50, flushMaxBatch: 100000, db });

  // Unsorted UIDs to verify ascending sort before UPSERT
  const unsortedUids = ['900', '100', '500', '200', '1000', '300'];
  for (const uid of unsortedUids) {
    c.enqueueUser(uid, `nick-${uid}`, '', 1700000000000, uid === '900');
  }
  c.pushChat({ room: '485503', ts: 1700000000001, uid: '100', nick: 'nick-100', content: 'hello' });
  c.pushChat({ room: '485503', ts: 1700000000002, uid: '200', nick: 'nick-200', content: '牛牛认证 223344' });
  c.pushGift({ room: '485503', ts: 1700000000003, uid: '900', nick: 'nick-900', itemId: 1, itemName: '虎粮', count: 5, amountFen: 500, payId: 'pay-a', templateType: 0 });
  c.pushGift({ room: '485503', ts: 1700000000004, uid: '900', nick: 'nick-900', itemId: 2, itemName: '宝剑', count: 1, amountFen: 10000, payId: 'pay-b', templateType: 0 });
  c.pushSample({ room: '485503', ts: 1700000000005, online: 4321 });

  // Attempt 1: gifts tx commits, others tx hits 40P01 on chats insert
  await c.flushBatch();

  assert.equal(committedTxs.length, 1, 'gifts transaction must commit even when others transaction fails');
  assert.equal(rolledBackTxs.length, 1, 'others transaction must roll back on 40P01');

  // Verify SET LOCAL synchronous_commit = off was first statement in BOTH txs
  assert.equal(committedTxs[0][0].sql, 'SET LOCAL synchronous_commit = off');
  assert.match(committedTxs[0][1].sql, /^INSERT INTO gifts /);
  assert.equal(rolledBackTxs[0].statements[0].sql, 'SET LOCAL synchronous_commit = off');

  // Gifts must NOT be re-queued (no duplicates on retry), while chats/users/samples MUST be re-queued
  let p = c.getPending();
  assert.equal(p.gifts.length, 0);
  assert.equal(p.chats.length, 2);
  assert.equal(p.users.size, 6);
  assert.equal(p.samples.length, 1);

  // Attempt 2: retry succeeds; gifts must NOT be written again
  failOthersOnce = false;
  await c.flushBatch();

  assert.equal(committedTxs.length, 2, 'retry should commit only the non-gift transaction');
  const retryTx = committedTxs[1];
  assert.equal(retryTx[0].sql, 'SET LOCAL synchronous_commit = off');
  assert.ok(!retryTx.some((s) => s.sql.startsWith('INSERT INTO gifts')), 'committed gifts must not be re-inserted');

  // Verify users UPSERT UIDs are strictly sorted ascending (TEXT PRIMARY KEY order)
  const usersStmt = retryTx.find((s) => s.sql.startsWith('INSERT INTO users '));
  assert.ok(usersStmt, 'users UPSERT statement must exist');
  const insertedUids = [];
  for (let i = 0; i < usersStmt.vals.length; i += 5) {
    insertedUids.push(usersStmt.vals[i]);
  }
  assert.deepEqual(insertedUids, ['100', '1000', '200', '300', '500', '900']);

  // Verify queues fully drained
  p = c.getPending();
  assert.equal(p.gifts.length, 0);
  assert.equal(p.chats.length, 0);
  assert.equal(p.users.size, 0);
  assert.equal(p.samples.length, 0);
});

test('writeBatch re-queues ONLY gifts when gifts tx fails and never drops gifts on retry overflow', async () => {
  const committedSqls = [];
  let failGifts = true;

  const db = {
    async withTx(cb) {
      const statements = [];
      const tx = {
        client: {
          async query(sql, vals) {
            statements.push({ sql, vals });
            if (failGifts && sql.startsWith('INSERT INTO gifts')) {
              const err = new Error('transient gift write error');
              err.code = '57P01';
              throw err;
            }
            return { rows: [], rowCount: 0 };
          },
        },
        async qRun(sql, ...params) {
          statements.push({ sql, vals: params });
          return { rows: [], rowCount: 0 };
        },
      };
      await cb(tx);
      committedSqls.push(...statements.map((s) => s.sql));
    },
  };

  // Deliberately tiny QUEUE_HARD_LIMIT = 2, with 5 paid gifts to prove gifts are NEVER shed on retry
  const c = createCollectorHarness({ queueHardLimit: 2, flushMaxBatch: 100000, db });
  for (let i = 0; i < 5; i++) {
    c.pushGift({ room: '485503', ts: 1700000000000 + i, uid: String(i + 1), nick: `g${i}`, itemId: 1, itemName: '虎粮', count: 1, amountFen: 100, payId: `p-${i}`, templateType: 0 });
  }
  c.pushChat({ room: '485503', ts: 1700000000010, uid: '1', nick: 'g0', content: 'normal' });

  await c.flushBatch();

  // Chats committed; all 5 gifts preserved for retry despite exceeding QUEUE_HARD_LIMIT=2
  assert.ok(committedSqls.some((s) => s.startsWith('INSERT INTO chats ')));
  assert.ok(!committedSqls.some((s) => s.startsWith('INSERT INTO gifts ')));
  assert.equal(c.getPending().chats.length, 0);
  assert.equal(c.getPending().gifts.length, 5);

  failGifts = false;
  await c.flushBatch();
  assert.ok(committedSqls.some((s) => s.startsWith('INSERT INTO gifts ')));
  assert.equal(c.getPending().gifts.length, 0);
});
