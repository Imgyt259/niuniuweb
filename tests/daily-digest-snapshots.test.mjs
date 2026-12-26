import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

import { initPgSchema } from '../db.mjs';
import { createCosmosService, STAR_BY_SLUG } from '../cosmos.mjs';
import {
  DAY_MS,
  SNAPSHOT_SETTLE_DELAY_MS,
  dayBoundsMs,
  formatYmd,
  hydrateDigestSnapshot,
  isDigestReplayAvailable,
  normalizeDigestClips,
  resolveDigestSource,
  shouldPersistDigestSnapshot,
} from '../rollup.mjs';
import { maskConsumerNick } from '../spending.mjs';

const serverSrc = fs.readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
const appJsSrc = fs.readFileSync(new URL('../public/assets/app.js', import.meta.url), 'utf8');

function extractSlice(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  assert.ok(start >= 0, `missing start marker: ${startMarker}`);
  const end = src.indexOf(endMarker, start);
  assert.ok(end > start, `missing end marker: ${endMarker}`);
  return src.slice(start, end);
}

// ============================================================================
// 1. Pure domain helpers in rollup.mjs
// ============================================================================

test('rollup: shouldPersistDigestSnapshot enforces closed settled live-day rules', () => {
  assert.equal(SNAPSHOT_SETTLE_DELAY_MS, 5 * 60 * 1000);

  const yday = '2026-12-26';
  const today = '2026-12-27';
  const yBounds = dayBoundsMs(yday);
  const settledNow = yBounds.end + SNAPSHOT_SETTLE_DELAY_MS;

  const validRaw = {
    date: yday,
    is_today: false,
    has_data: true,
    source: 'live',
  };

  // Settled closed live day -> true
  assert.equal(
    shouldPersistDigestSnapshot(validRaw, { nowMs: settledNow, todayStr: today, dayEndMs: yBounds.end }),
    true
  );

  // 1ms before 00:05 settle window -> false
  assert.equal(
    shouldPersistDigestSnapshot(validRaw, { nowMs: settledNow - 1, todayStr: today, dayEndMs: yBounds.end }),
    false
  );

  // Today -> false (even if is_today flag omitted or true)
  assert.equal(
    shouldPersistDigestSnapshot({ date: today, is_today: true, has_data: true, source: 'live' }, { nowMs: settledNow + DAY_MS, todayStr: today }),
    false
  );
  assert.equal(
    shouldPersistDigestSnapshot({ date: today, is_today: false, has_data: true, source: 'live' }, { nowMs: settledNow + DAY_MS, todayStr: today }),
    false
  );

  // Rejects rollup, none, snapshot, empty days, null
  assert.equal(shouldPersistDigestSnapshot({ ...validRaw, source: 'rollup' }, { nowMs: settledNow, todayStr: today }), false);
  assert.equal(shouldPersistDigestSnapshot({ ...validRaw, source: 'none' }, { nowMs: settledNow, todayStr: today }), false);
  assert.equal(shouldPersistDigestSnapshot({ ...validRaw, source: 'snapshot' }, { nowMs: settledNow, todayStr: today }), false);
  assert.equal(shouldPersistDigestSnapshot({ ...validRaw, has_data: false }, { nowMs: settledNow, todayStr: today }), false);
  assert.equal(shouldPersistDigestSnapshot(null, { nowMs: settledNow, todayStr: today }), false);
});

test('rollup: hydrateDigestSnapshot refreshes available_range, sets source=snapshot, and does not mutate stored payload', () => {
  const stored = {
    date: '2026-11-15',
    is_today: false,
    has_data: true,
    source: 'live',
    available_range: { min_date: '2026-10-01', max_date: '2026-11-16' },
    totals: { revenue: 1234, chats: 5678 },
    clips: [{ id: 999, title: 'stale clip that must be stripped' }],
  };
  const copyBefore = JSON.stringify(stored);

  const hydrated = hydrateDigestSnapshot(stored, { minDate: '2026-09-15', todayStr: '2026-12-27' });
  assert.equal(hydrated.source, 'snapshot');
  assert.equal(hydrated.is_today, false);
  assert.deepEqual(hydrated.available_range, { min_date: '2026-09-15', max_date: '2026-12-27' });
  assert.equal('clips' in hydrated, false, 'stale embedded clips must not leak from snapshot');
  assert.deepEqual(hydrated.totals, { revenue: 1234, chats: 5678 });
  assert.equal(JSON.stringify(stored), copyBefore, 'stored payload must not be mutated');

  // Supports JSON string input and rejects invalid payloads
  const fromJson = hydrateDigestSnapshot(JSON.stringify({ date: '2026-11-15', has_data: true }), { minDate: '2026-09-15', todayStr: '2026-12-27' });
  assert.equal(fromJson.source, 'snapshot');
  assert.equal(hydrateDigestSnapshot('not-json', { minDate: '2026-09-15', todayStr: '2026-12-27' }), null);
  assert.equal(hydrateDigestSnapshot(null, { minDate: '2026-09-15', todayStr: '2026-12-27' }), null);
});

test('rollup: isDigestReplayAvailable checks retention window using Beijing day bounds', () => {
  // 2026-12-27 12:00:00+08:00
  const nowMs = dayBoundsMs('2026-12-27').start + 12 * 3600 * 1000;
  const todayStr = '2026-12-27';

  // Today and recent day within 30d -> true
  assert.equal(isDigestReplayAvailable('2026-12-27', { todayStr, retentionDays: 30, nowMs }), true);
  assert.equal(isDigestReplayAvailable('2026-12-01', { todayStr, retentionDays: 30, nowMs }), true);

  // Day boundary: 30 days ago (2026-11-27) still has afternoon/evening chats within 30d -> true
  assert.equal(isDigestReplayAvailable('2026-11-27', { todayStr, retentionDays: 30, nowMs }), true);

  // 31 days ago (2026-11-26): dayEndMs == 2026-11-27 00:00+08 < cutoff (2026-11-27 12:00+08) -> false
  assert.equal(isDigestReplayAvailable('2026-11-26', { todayStr, retentionDays: 30, nowMs }), false);

  // Shorter retention window (7 days)
  assert.equal(isDigestReplayAvailable('2026-12-19', { todayStr, retentionDays: 7, nowMs }), false);
  assert.equal(isDigestReplayAvailable('2026-12-21', { todayStr, retentionDays: 7, nowMs }), true);

  // Invalid date -> false
  assert.equal(isDigestReplayAvailable('2026-02-30', { todayStr, retentionDays: 30, nowMs }), false);
});

test('rollup: normalizeDigestClips strips private fields, blocks unsafe URLs and unapproved rows', () => {
  const rows = [
    {
      id: 101,
      star_slug: 'bangbang',
      title: '  超级名场面  ',
      url: 'https://www.bilibili.com/video/BV1xx411c7mD',
      cover_url: 'https://i0.hdslb.com/bfs/archive/test.jpg',
      duration: '03:15',
      play_count: 12800,
      author_nick: '切片侠',
      effective_ts: 1798300000000,
      status: 'approved',
      ip_hash: 'secret-ip-hash',
      member_id: 42,
    },
    {
      id: 102,
      star_slug: 'qiaoqiao',
      title: 'XSS 尝试',
      url: 'javascript:alert(1)',
      cover_url: 'javascript:alert(2)',
      status: 'approved',
    },
    {
      id: 103,
      star_slug: 'qiaoqiao',
      title: '未过审切片',
      url: 'https://www.bilibili.com/video/BV1yy411c7mD',
      status: 'rejected',
    },
    {
      id: 104,
      star_slug: 'unknown_slug',
      title: '本地封面',
      url: 'http://example.com/clip/104',
      cover_url: '/uploads/bili_cache/safe.jpg',
      duration: '',
      play_count: -5,
      author_nick: '',
      pub_ts: 0,
      created_at: 1798301000000,
    },
  ];

  const out = normalizeDigestClips(rows, STAR_BY_SLUG);
  assert.equal(out.length, 2);

  assert.deepEqual(out[0], {
    id: 101,
    star_slug: 'bangbang',
    star_name: STAR_BY_SLUG.get('bangbang').name,
    title: '超级名场面',
    url: 'https://www.bilibili.com/video/BV1xx411c7mD',
    cover_url: 'https://i0.hdslb.com/bfs/archive/test.jpg',
    duration: '03:15',
    play_count: 12800,
    author_nick: '切片侠',
    effective_ts: 1798300000000,
  });
  assert.equal('ip_hash' in out[0], false);
  assert.equal('member_id' in out[0], false);
  assert.equal('status' in out[0], false);

  assert.deepEqual(out[1], {
    id: 104,
    star_slug: 'unknown_slug',
    star_name: 'unknown_slug',
    title: '本地封面',
    url: 'http://example.com/clip/104',
    cover_url: '/uploads/bili_cache/safe.jpg',
    duration: '',
    play_count: 0,
    author_nick: '',
    effective_ts: 1798301000000,
  });
});

// ============================================================================
// 2. db.mjs schema DDL & partial functional index idempotency
// ============================================================================

test('db: initPgSchema creates daily_digest_snapshots table and idx_clips_approved_effective_ts index idempotently', async () => {
  const executed = [];
  const existingIndexes = new Set();
  const fakeDb = {
    pool: {
      async query(sql) {
        const text = String(sql);
        executed.push(text);
        if (text.includes('SELECT indexname FROM pg_indexes')) {
          return { rows: [...existingIndexes].map((indexname) => ({ indexname })) };
        }
        const m = /CREATE (?:UNIQUE )?INDEX IF NOT EXISTS (\S+)/i.exec(text);
        if (m) existingIndexes.add(m[1].toLowerCase());
        return { rows: [] };
      },
    },
  };

  await initPgSchema(fakeDb, { skipHeavyIndexes: true });
  assert.ok(
    executed.some((s) => s.includes('CREATE TABLE IF NOT EXISTS daily_digest_snapshots') && s.includes('day TEXT PRIMARY KEY') && s.includes('payload_json JSONB NOT NULL')),
    'initPgSchema must create daily_digest_snapshots'
  );
  assert.ok(
    executed.some((s) =>
      s.includes('CREATE INDEX IF NOT EXISTS idx_clips_approved_effective_ts') &&
      s.includes('ON clips((COALESCE(NULLIF(pub_ts, 0), created_at)) DESC)') &&
      s.includes("WHERE status = 'approved'")
    ),
    'initPgSchema must create partial functional index idx_clips_approved_effective_ts'
  );

  // Second run skips already-existing index
  const beforeSecond = executed.length;
  await initPgSchema(fakeDb, { skipHeavyIndexes: true });
  const secondRunSql = executed.slice(beforeSecond);
  assert.equal(
    secondRunSql.some((s) => s.includes('idx_clips_approved_effective_ts')),
    false,
    'second initPgSchema call must skip already-existing idx_clips_approved_effective_ts'
  );
});

// ============================================================================
// 3. cosmos.mjs clip submission & moderation trigger onDigestChange
// ============================================================================

function makeJsonReq(method, bodyObj, headers = {}) {
  const bodyStr = bodyObj == null ? '' : JSON.stringify(bodyObj);
  return {
    method,
    headers: {
      host: 'localhost',
      origin: 'http://localhost',
      'content-type': 'application/json',
      'content-length': String(Buffer.byteLength(bodyStr)),
      ...headers,
    },
    on(ev, cb) {
      if (ev === 'data' && bodyStr) cb(Buffer.from(bodyStr));
      if (ev === 'end') cb();
    },
    destroy() {},
  };
}

test('cosmos: clip submit, moderate (clip only), and batch moderation invoke onDigestChange', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-digest-cosmos-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  const adminToken = 'a'.repeat(32);
  const adminRow = {
    token: adminToken,
    id: 1,
    username: 'boss',
    display_name: '总站长',
    role: 'super_admin',
    allowed_stars: '["*"]',
    disabled: 0,
    expires_at: Date.now() + 3600_000,
  };
  const clipRow = { id: 55, star_slug: 'bangbang', title: '测试切片', bvid: 'BV1xx411c7mD', ip_hash: 'h1', status: 'approved' };
  const memeRow = { id: 66, star_slug: 'bangbang', term: '测试梗', ip_hash: 'h2', status: 'approved' };

  const db = {
    async qGet(sql, ...params) {
      const s = String(sql);
      if (s.includes('FROM admin_sessions')) return adminRow;
      if (s.includes('FROM banned_ips')) return null;
      if (s.includes('SELECT id FROM clips WHERE')) return null;
      if (s.includes('SELECT * FROM clips WHERE id = ?')) return Number(params[0]) === 55 ? clipRow : null;
      if (s.includes('SELECT * FROM memes WHERE id = ?')) return Number(params[0]) === 66 ? memeRow : null;
      return null;
    },
    async qAll(sql) {
      const s = String(sql);
      if (s.includes('SELECT * FROM clips WHERE id = ANY')) return [clipRow];
      return [];
    },
    async qRun() {
      return { rowCount: 1, lastInsertRowid: 55 };
    },
    async withTx(fn) {
      return fn({
        qRun: async () => ({ rowCount: 1 }),
        qGet: async () => null,
        qAll: async () => [],
      });
    },
  };

  let digestInvalidations = 0;
  const svc = await createCosmosService({
    db,
    dataDir,
    log() {},
    getLiveOverviewToday: async () => ({ generated_at: Date.now(), validUntil: Date.now() + 300000, rooms: [], totals: {} }),
    getLivePulse: async () => ({ chats: [], gifts: [] }),
    checkRateLimit: () => true,
    checkRateLimitInfo: () => ({ ok: true, retryAfterSec: 0 }),
    getClientIp: () => '198.51.100.12',
    onDigestChange: () => { digestInvalidations += 1; },
  });
  t.after(() => svc.close());

  const callRoute = async (pathname, body, cookie = '') => {
    const url = new URL(`http://localhost${pathname}`);
    let status = 0;
    let payload = null;
    await svc.handleRequest(
      makeJsonReq('POST', body, cookie ? { cookie } : {}),
      { setHeader() {} },
      url,
      pathname,
      (_res, code, data) => {
        status = code;
        payload = typeof data === 'string' ? JSON.parse(data) : data;
      }
    );
    return { status, payload };
  };

  // 1. Public clip submission invalidates digest cache
  const sub = await callRoute('/api/cosmos/submit/clip', {
    star_slug: 'bangbang',
    title: '精彩集锦',
    url: 'https://www.bilibili.com/video/BV1ab411c7mD',
    cover_url: 'https://i0.hdslb.com/bfs/archive/cover.jpg',
    author_nick: '测试水友',
  });
  assert.equal(sub.status, 201);
  assert.equal(digestInvalidations, 1);

  // 2. Admin moderate takedown on clip invalidates digest cache
  const modClip = await callRoute('/api/admin/moderate', { type: 'clip', id: 55, action: 'takedown' }, `nn_admin_sid=${adminToken}`);
  assert.equal(modClip.status, 200);
  assert.equal(digestInvalidations, 2);

  // 3. Admin moderate on non-clip (meme) does NOT invalidate digest cache
  const modMeme = await callRoute('/api/admin/moderate', { type: 'meme', id: 66, action: 'takedown' }, `nn_admin_sid=${adminToken}`);
  assert.equal(modMeme.status, 200);
  assert.equal(digestInvalidations, 2);

  // 4. Admin batch moderation containing clip invalidates digest cache
  const batchClip = await callRoute('/api/admin/content/batch', {
    action: 'approve',
    items: [{ type: 'clip', id: 55 }],
  }, `nn_admin_sid=${adminToken}`);
  assert.equal(batchClip.status, 200);
  assert.equal(digestInvalidations, 3);
});

// ============================================================================
// 4. server.mjs: snapshot persist/hydrate, live clips, replay guard, cache bus
// ============================================================================

test('server: buildDigest persists settled live closed day (without static clips) and hydrates existing snapshot with fresh minDate/maxDate and live clips', async () => {
  const digestSlice = extractSlice(serverSrc, 'async function queryDigestClips(', '// ---------- 大哥消费总榜');
  const yday = '2026-12-26';
  const today = '2026-12-27';
  const yBounds = dayBoundsMs(yday);
  const settledNow = yBounds.end + SNAPSHOT_SETTLE_DELAY_MS + 60_000;

  const FakeDate = class extends Date {
    constructor(...args) { super(...(args.length ? args : [settledNow])); }
    static now() { return settledNow; }
  };

  const snapshotStore = new Map();
  let collectOverviewCalls = 0;
  let liveClipsRows = [
    {
      id: 7,
      star_slug: 'bangbang',
      title: '首日名场面切片',
      url: 'https://www.bilibili.com/video/BV1test12345',
      cover_url: '',
      duration: '02:10',
      play_count: 520,
      author_nick: '切片佬',
      effective_ts: yBounds.start + 3600_000,
    },
  ];

  const { buildDigest } = runInNewContext(`${digestSlice}\n({ buildDigest })`, {
    Date: FakeDate,
    DAY_MS,
    STAR_BY_SLUG,
    AnalysisBusy: class AnalysisBusy extends Error {},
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
    shouldPersistDigestSnapshot,
    hydrateDigestSnapshot,
    normalizeDigestClips,
    attrLookbackFrom: (x) => x,
    attributeGiftsInWindow: () => [],
    extractTopKeywords: () => [{ text: '牛牛', count: 12 }],
    getCollectionStartedAt: async () => dayBoundsMs('2026-10-01').start,
    getRooms: async () => [{ room_id: '10188', nick: '蛋总' }],
    roomBase: (r) => ({ room_id: String(r.room_id), nick: r.nick, avatar_proxy: '', group: 'niuniu', group_label: '牛牛传媒', role: '主播' }),
    overviewSnapshot: async () => { throw new Error('must not call overviewSnapshot for closed day'); },
    collectOverviewMaps: async () => {
      collectOverviewCalls += 1;
      return {
        chatMap: new Map([['10188', { c: 300 }]]),
        giftMap: new Map([['10188', { c: 12 }]]),
        activeMap: new Map([['10188', { u: 88 }]]),
        liveMap: new Map([['10188', { sec: 7200_000 }]]),
        revMaps: { source: 'gift', resolveRoom: () => ({ primaryFen: 25000, giftFen: 25000, source: 'gift' }) },
      };
    },
    queryPaidGifts: async () => [],
    buildHighlights: async () => ({ items: [{ room_id: '10188', nick: '蛋总', ts: yBounds.start + 7200_000, count: 180, multiplier: 4.5, keywords: [{ text: '牛牛', count: 5 }] }] }),
    getUserProfileMap: async () => new Map(),
    db: {
      async qRun(sql, ...params) {
        if (String(sql).includes('INSERT INTO daily_digest_snapshots')) {
          if (!snapshotStore.has(params[0])) {
            snapshotStore.set(params[0], JSON.parse(params[1]));
          }
        }
        return { rowCount: 1 };
      },
    },
    qGet: async (sql, ...params) => {
      const s = String(sql);
      if (s.includes('SELECT payload_json FROM daily_digest_snapshots')) {
        const val = snapshotStore.get(params[0]);
        return val ? { payload_json: val } : null;
      }
      if (s.includes('MIN(day) AS d FROM daily_digest_snapshots')) {
        const keys = [...snapshotStore.keys()].sort();
        return keys.length ? { d: keys[0] } : { d: null };
      }
      if (s.includes('MIN(day) AS d FROM daily_room_stats')) return { d: '2026-10-01' };
      if (s.includes('FROM chats WHERE ts >=')) return { ok: 1 };
      if (s.includes('FROM gifts WHERE ts >=')) return { ok: 1 };
      if (s.includes('COUNT(*) AS u')) return { u: 88 };
      if (s.includes('COUNT(DISTINCT uid)')) return { u: 10 };
      return null;
    },
    qAll: async (sql) => {
      const s = String(sql);
      if (s.includes('FROM clips')) return liveClipsRows;
      if (s.includes('SELECT content FROM chats')) return [{ content: '牛牛' }, { content: '牛牛' }];
      return [];
    },
    Array, Boolean, JSON, Map, Math, Number, Promise, Set, String,
  });

  // First call: builds from live tables, persists snapshot WITHOUT clips, returns live clips
  const first = await buildDigest(yday);
  assert.equal(first.source, 'live');
  assert.equal(first.clips.length, 1);
  assert.equal(first.clips[0].title, '首日名场面切片');
  assert.equal(collectOverviewCalls, 1);
  assert.equal(snapshotStore.has(yday), true, 'settled closed live day must be persisted');
  assert.equal('clips' in snapshotStore.get(yday), false, 'persisted snapshot payload must NOT statically bake clips');

  // Simulate clip takedown: liveClipsRows becomes empty, and snapshot hit skips raw tables completely
  liveClipsRows = [];
  const second = await buildDigest(yday);
  assert.equal(second.source, 'snapshot');
  assert.equal(second.is_today, false);
  assert.equal(collectOverviewCalls, 1, 'snapshot hit must bypass raw collectOverviewMaps');
  assert.deepEqual(second.available_range, { min_date: '2026-10-01', max_date: today });
  assert.deepEqual(second.clips, [], 'taken-down clip must vanish immediately even on snapshot hit');
  assert.equal(second.highlights.length, 1);
});

test('server: projectDigest guards expired replay tokens and preserves clips in both revenue modes', async () => {
  const projDigestSlice = extractSlice(serverSrc, 'async function projectDigest(', 'function safeDecodePathParam(');
  const authorSlice = extractSlice(serverSrc, 'function projectLeaderboardAuthor(', 'function projectOverview(');

  const nowMs = dayBoundsMs('2026-12-27').start + 12 * 3600 * 1000;
  const FakeDate = class extends Date {
    constructor(...args) { super(...(args.length ? args : [nowMs])); }
    static now() { return nowMs; }
  };

  let hmacCalls = 0;
  const { projectDigest } = runInNewContext(`${authorSlice}\n${projDigestSlice}\n({ projectDigest })`, {
    Date: FakeDate,
    num: (v) => Number(v) || 0,
    round1: (n) => Math.round((Number(n) || 0) * 10) / 10,
    normalizeAvatar: (u) => String(u || ''),
    maskConsumerNick,
    visibleCosmetics: () => [],
    shYmd: formatYmd,
    getRetentionDays: async () => 30,
    isDigestReplayAvailable,
    cosmos: { getReplayHmacSecret: async () => 'test-secret' },
    crypto: {
      createHmac: () => {
        hmacCalls += 1;
        return { update: () => ({ digest: () => '0123456789abcdef0123456789abcdef' }) };
      },
    },
    Array, Boolean, Map, Math, Number, Promise, Set, String,
  });

  const baseRaw = {
    has_data: true,
    is_today: false,
    source: 'snapshot',
    totals: { revenue: 500, chats: 100, active_users: 20, gift_users: 5, gift_count: 10, live_seconds: 3600, live_rooms_count: 1 },
    awards: { top_revenue: null, longest_live: null, top_chatter: null, top_single_gift: null, top_gifter: null, hot_keywords: [] },
    _pools: {},
    highlights: [{ room_id: '10188', nick: '蛋总', ts: 1790000000000, count: 120, multiplier: 3.5 }],
    clips: [{ id: 1, star_slug: 'bangbang', star_name: '棒棒', title: '切片1', url: 'https://example.com/1', cover_url: '', duration: '01:00', play_count: 10, author_nick: 'UP', effective_ts: 1790000000000 }],
    ranking: [{ room_id: '10188', nick: '蛋总', group: 'niuniu', revenue: 500, chats: 100, active_users: 20, live_seconds: 3600 }],
  };

  const guestVctx = { isSuperAdmin: false, canSeeRevenue: false, selfHuyaUid: '', hiddenUids: new Set(), memberPrivacyMap: new Map() };
  const adminVctx = { isSuperAdmin: true, canSeeRevenue: true, selfHuyaUid: '', hiddenUids: new Set(), memberPrivacyMap: new Map() };

  // 1. Expired snapshot (> 30 days old): replay_available=false, replay_token omitted, clips preserved
  const expiredGuest = await projectDigest({ ...baseRaw, date: '2026-11-10' }, guestVctx);
  assert.equal(expiredGuest.highlights[0].replay_available, false);
  assert.equal('replay_token' in expiredGuest.highlights[0], false);
  assert.equal(hmacCalls, 0);
  assert.equal(expiredGuest.clips.length, 1);

  const expiredAdmin = await projectDigest({ ...baseRaw, date: '2026-11-10' }, adminVctx);
  assert.equal(expiredAdmin.highlights[0].replay_available, false);
  assert.equal('replay_token' in expiredAdmin.highlights[0], false);
  assert.equal(hmacCalls, 0);
  assert.equal(expiredAdmin.clips.length, 1);

  // 2. Recent snapshot (within 30 days): replay_available=true, replay_token signed, clips preserved
  const freshAdmin = await projectDigest({ ...baseRaw, date: '2026-12-20' }, adminVctx);
  assert.equal(freshAdmin.highlights[0].replay_available, true);
  assert.equal(typeof freshAdmin.highlights[0].replay_token, 'string');
  assert.equal(freshAdmin.highlights[0].replay_token.length, 24);
  assert.equal(hmacCalls, 1);
  assert.equal(freshAdmin.clips.length, 1);
});

test('server: invalidateDigestCaches clears pub_digest:/digest:/edge digest and invalidationBus handles scope=digest', () => {
  const fnSlice = extractSlice(serverSrc, 'function invalidateDigestCaches(', '// ---------- 个人账本短缓存');
  const deletedPrefixes = [];
  const unlinked = [];
  const notified = [];
  const { invalidateDigestCaches } = runInNewContext(`${fnSlice}\n({ invalidateDigestCaches })`, {
    apiCache: { deletePrefix: (p) => deletedPrefixes.push(`api:${p}`) },
    rawCache: { deletePrefix: (p) => deletedPrefixes.push(`raw:${p}`) },
    edgeCache: { unlink: (k) => unlinked.push(k) },
    invalidationBus: { notify: (s, k) => notified.push({ s, k }) },
  });

  invalidateDigestCaches({ broadcast: true });
  assert.deepEqual(deletedPrefixes, ['api:pub_digest:', 'raw:digest:']);
  assert.deepEqual(unlinked, ['digest']);
  assert.deepEqual(notified, [{ s: 'digest', k: '' }]);

  invalidateDigestCaches({ broadcast: false });
  assert.equal(notified.length, 1, 'broadcast:false must not re-broadcast');

  // Verify invalidationBus handler routes scope === 'digest' -> invalidateDigestCaches({ broadcast: false })
  const busSlice = extractSlice(serverSrc, 'const invalidationBus = createInvalidationBus(', 'cosmos = await createCosmosService(');
  assert.match(busSlice, /else if \(scope === 'digest'\)\s*\{\s*invalidateDigestCaches\(\{ broadcast: false \}\);/);
  const cosmosWiringSlice = extractSlice(serverSrc, 'cosmos = await createCosmosService(', 'getLiveOverviewToday:');
  assert.match(cosmosWiringSlice, /onDigestChange:\s*\(\)\s*=>\s*invalidateDigestCaches\(\{ broadcast: true \}\)/);
});

// ============================================================================
// 5. public/assets/app.js: snapshot badge, archived replay guard, clips XSS safety
// ============================================================================

test('frontend: renderDigestContent renders snapshot badge, archived replay label, and safely escaped clips', () => {
  const renderSlice = extractSlice(appJsSrc, 'function renderDigestContent()', 'function canvasRoundRect(');
  const contentEl = { innerHTML: '' };
  const fakeState = {
    route: { name: 'digest' },
    digest: {
      date: '2026-11-10',
      loading: false,
      error: '',
      exporting: false,
      exportMsg: '',
      data: {
        date: '2026-11-10',
        is_today: false,
        has_data: true,
        source: 'snapshot',
        revenue_hidden: true,
        generated_at: 1794355200000,
        totals: { revenue: null, chats: 500, active_users: 80, gift_users: 10, gift_count: 30, live_seconds: 7200, live_rooms_count: 2 },
        boss_vs_staff: { behind: { share_pct: 10, chats: 50 }, boss: { share_pct: 20, chats: 100 }, staff: { count: 8, share_pct: 70, chats: 350 }, headline: '测试战况' },
        awards: { top_revenue: null, longest_live: null, top_chatter: null, top_single_gift: null, top_gifter: null, hot_keywords: [] },
        highlights: [
          { room_id: '10188', nick: '蛋总', ts: 1794300000000, count: 120, multiplier: 4.2, keywords: [], replay_available: false },
          { room_id: '116864', nick: '苏弟', ts: 1794310000000, count: 95, multiplier: 3.1, keywords: [], replay_available: true, replay_token: 'valid_tok' },
        ],
        clips: [
          { id: 1, star_slug: 'bangbang', star_name: '棒棒', title: '<script>xss</script>精选切片', url: 'https://www.bilibili.com/video/BV1abc', duration: '04:20', play_count: 999, author_nick: 'UP主' },
          { id: 2, star_slug: 'bangbang', star_name: '棒棒', title: '恶意协议', url: 'javascript:alert(1)', duration: '00:10', play_count: 1, author_nick: '坏人' },
        ],
        ranking: [{ room_id: '10188', nick: '蛋总', chats: 300, share_pct: 60 }],
      },
    },
  };

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const { renderDigestContent } = runInNewContext(`${renderSlice}\n({ renderDigestContent })`, {
    document: { getElementById: (id) => (id === 'content' ? contentEl : null) },
    state: fakeState,
    fmtShYMD: () => '2026-12-27',
    shiftYmd: () => '2026-12-26',
    weekdayZh: () => '星期二',
    fmtDTShort: () => '11-10 23:59',
    fmtClock: () => '21:30',
    fmtInt: (n) => String(Number(n) || 0),
    fmtDur: (s) => `${s}s`,
    money: (n) => String(Number(n) || 0),
    pad2: (n) => String(n).padStart(2, '0'),
    num: (v) => Number(v) || 0,
    cleanKw: (s) => String(s || ''),
    esc,
    avatarHTML: () => '',
    verifiedDotHTML: () => '',
    cosmeticClass: () => '',
    safeAvatar: () => '',
    IC: { alert: '', calendar: '' },
    Array, Date, Math, Number, String, encodeURIComponent,
  });

  renderDigestContent();
  const html = contentEl.innerHTML;

  assert.ok(html.includes('永久记忆快照'), 'snapshot source must render 永久记忆快照 badge');
  assert.ok(html.includes('<span class="dg-hl-archived">弹幕已归档</span>'), 'expired highlight must render 弹幕已归档');
  assert.ok(html.includes('data-action="open-replay" data-room="116864"') && html.includes('data-token="valid_tok"'), 'active highlight must render replay button');
  assert.equal(html.includes('data-room="10188"'), false, 'expired highlight must not render replay button');
  assert.ok(html.includes('当日精选切片 Top 1'), 'unsafe javascript: clip must be excluded from count');
  assert.ok(html.includes('&lt;script&gt;xss&lt;/script&gt;精选切片'), 'clip title must be HTML-escaped');
  assert.equal(html.includes('javascript:alert(1)'), false, 'unsafe clip URL must never appear in DOM');
  assert.ok(html.includes('target="_blank" rel="noopener noreferrer"'), 'external clip link must have noopener noreferrer');
});

test('frontend: exportDigestPng renders commemorative header, featured clips, and dynamic height cleanly', () => {
  const exportSlice = extractSlice(appJsSrc, 'function canvasRoundRect(', 'function fmtPnlHTML(');
  const drawnTexts = [];
  let createdCanvas = null;
  const fakeCtx = {
    scale() {},
    fillRect() {},
    beginPath() {},
    moveTo() {},
    arcTo() {},
    closePath() {},
    fill() {},
    stroke() {},
    measureText(s) { return { width: String(s || '').length * 10 }; },
    fillText(txt) { drawnTexts.push(String(txt)); },
  };
  let downloadedHref = '';
  const fakeState = {
    digest: {
      exporting: false,
      exportMsg: '',
      data: {
        date: '2026-11-10',
        is_today: false,
        has_data: true,
        source: 'snapshot',
        revenue_hidden: true,
        totals: { revenue: null, chats: 500, active_users: 80, gift_users: 10, gift_count: 30, live_seconds: 7200, live_rooms_count: 2 },
        boss_vs_staff: { behind: { share_pct: 10, chats: 50 }, boss: { share_pct: 20, chats: 100 }, staff: { count: 8, share_pct: 70, chats: 350 }, headline: '测试战况' },
        awards: { top_revenue: null, longest_live: null, top_chatter: null, top_single_gift: null, top_gifter: null, hot_keywords: [] },
        highlights: [{ room_id: '10188', nick: '蛋总', ts: 1794300000000, count: 120, multiplier: 4.2, keywords: [{ text: '名场面' }] }],
        clips: [
          { id: 1, star_slug: 'bangbang', star_name: '棒棒', title: '爆笑切片一号', url: 'https://www.bilibili.com/video/BV1abc', duration: '03:12', play_count: 2500 },
          { id: 2, star_slug: 'qiaoqiao', star_name: '乔乔', title: '恶意链接被过滤', url: 'javascript:alert(1)', duration: '00:10', play_count: 1 },
        ],
        ranking: [{ room_id: '10188', nick: '蛋总', chats: 300, share_pct: 60 }],
      },
    },
  };

  const { exportDigestPng } = runInNewContext(`${exportSlice}\n({ exportDigestPng })`, {
    state: fakeState,
    renderDigestContent() {},
    document: {
      body: { appendChild() {} },
      createElement(tag) {
        if (tag === 'canvas') {
          createdCanvas = {
            width: 0,
            height: 0,
            getContext: () => fakeCtx,
            toDataURL: () => 'data:image/png;base64,stub',
          };
          return createdCanvas;
        }
        return {
          href: '',
          download: '',
          click() { downloadedHref = this.href; },
          remove() {},
        };
      },
    },
    getComputedStyle: () => ({ fontFamily: 'sans-serif' }),
    weekdayZh: () => '星期二',
    fmtDTShort: () => '12-27 12:00',
    fmtClock: () => '21:30',
    fmtInt: (n) => String(Number(n) || 0),
    fmtDur: (s) => `${s}s`,
    money: (n) => String(Number(n) || 0),
    pad2: (n) => String(n).padStart(2, '0'),
    num: (v) => Number(v) || 0,
    Array, Date, Math, Number, String, setTimeout,
  });

  fakeState.digest.exporting = false;
  exportDigestPng();

  assert.equal(fakeState.digest.exporting, false);
  assert.equal(fakeState.digest.exportMsg, '已导出 nncm-digest-2026-11-10.png');
  assert.equal(downloadedHref, 'data:image/png;base64,stub');
  assert.ok(createdCanvas.width === 1500 && createdCanvas.height > 1800, 'canvas must render at 2x DPR with dynamic height');
  assert.ok(drawnTexts.some((t) => t.includes('牛牛每日宇宙记忆 · 晚报')));
  assert.ok(drawnTexts.some((t) => t.includes('永久记忆快照 · nncm.top')));
  assert.ok(drawnTexts.some((t) => t.includes('当日精选切片 Top 1')));
  assert.ok(drawnTexts.some((t) => t.includes('爆笑切片一号')));
  assert.equal(drawnTexts.some((t) => t.includes('恶意链接被过滤')), false);
});

// ============================================================================
// 6. Syntax checks on all modified JS/MJS files
// ============================================================================

test('syntax: node --check passes for all modified scripts', () => {
  const files = ['db.mjs', 'rollup.mjs', 'server.mjs', 'cosmos.mjs', 'public/assets/app.js'];
  for (const rel of files) {
    const abs = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', rel);
    execFileSync(process.execPath, ['--check', abs], { stdio: 'pipe' });
  }
});
