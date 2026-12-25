import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';
import zlib from 'node:zlib';

import {
  INVALIDATION_CHANNEL,
  buildResponseEntry,
  sendResponseEntry,
  createEdgeCache,
  createInvalidationBus,
} from '../edge-cache.mjs';
import {
  SnapshotCache,
  startMetrics,
  stopMetrics,
  getEventLoopSnapshot,
  drainMetrics,
} from '../runtime.mjs';
import { analysisGate, AnalysisBusy } from '../analysis-control.mjs';
import { createCosmosService } from '../cosmos.mjs';

const serverSrc = fs.readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');

function extractSlice(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  assert.ok(start >= 0, `missing start marker: ${startMarker}`);
  const end = src.indexOf(endMarker, start);
  assert.ok(end > start, `missing end marker: ${endMarker}`);
  return src.slice(start, end);
}

test('edge-cache: buildResponseEntry + sendResponseEntry negotiate br/gzip/identity, ETag 304, HEAD, and small/disabled payloads', async (t) => {
  const largePayload = {
    ok: true,
    items: Array.from({ length: 20 }, (_, i) => ({
      id: i + 1,
      name: `牛牛主播_${i + 1}`,
      summary: '这是一段用于测试预压缩与ETag协商的JSON响应体内容',
    })),
  };
  const entry = buildResponseEntry(largePayload);
  assert.ok(Buffer.isBuffer(entry.rawBuf));
  assert.ok(Buffer.isBuffer(entry.brBuf));
  assert.ok(Buffer.isBuffer(entry.gzBuf));
  assert.match(entry.etag, /^"[0-9a-f]{16}"$/);
  assert.equal(zlib.brotliDecompressSync(entry.brBuf).toString('utf8'), entry.rawBuf.toString('utf8'));
  assert.equal(zlib.gunzipSync(entry.gzBuf).toString('utf8'), entry.rawBuf.toString('utf8'));

  // Small (<256B) and precompress:false skip compression
  const smallEntry = buildResponseEntry({ ok: true });
  assert.equal(smallEntry.brBuf, null);
  assert.equal(smallEntry.gzBuf, null);

  const noCompEntry = buildResponseEntry(largePayload, { precompress: false });
  assert.equal(noCompEntry.brBuf, null);
  assert.equal(noCompEntry.gzBuf, null);

  const srv = http.createServer((req, res) => {
    sendResponseEntry(req, res, entry, { headers: { 'Cache-Control': 'public, max-age=15' } });
  });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => srv.close(resolve)));
  const { port } = srv.address();

  async function rawRequest(method, headers = {}) {
    return await new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port, path: '/', method, headers }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      });
      req.on('error', reject);
      req.end();
    });
  }

  // 1. Brotli preferred over gzip
  const brRes = await rawRequest('GET', { 'Accept-Encoding': 'gzip, br' });
  assert.equal(brRes.status, 200);
  assert.equal(brRes.headers['content-encoding'], 'br');
  assert.equal(brRes.headers['content-type'], 'application/json; charset=utf-8');
  assert.equal(brRes.headers['etag'], entry.etag);
  assert.equal(brRes.headers['vary'], 'Accept-Encoding');
  assert.equal(brRes.headers['content-length'], String(entry.brBuf.length));
  assert.deepEqual(JSON.parse(zlib.brotliDecompressSync(brRes.body).toString('utf8')), largePayload);

  // 2. Gzip selected when br absent
  const gzRes = await rawRequest('GET', { 'Accept-Encoding': 'gzip, deflate' });
  assert.equal(gzRes.status, 200);
  assert.equal(gzRes.headers['content-encoding'], 'gzip');
  assert.equal(gzRes.headers['content-length'], String(entry.gzBuf.length));
  assert.deepEqual(JSON.parse(zlib.gunzipSync(gzRes.body).toString('utf8')), largePayload);

  // 3. Identity when neither br nor gzip accepted (or q=0)
  const idRes = await rawRequest('GET', { 'Accept-Encoding': 'br;q=0, gzip;q=0' });
  assert.equal(idRes.status, 200);
  assert.equal(idRes.headers['content-encoding'], undefined);
  assert.equal(idRes.headers['content-length'], String(entry.rawBuf.length));
  assert.deepEqual(JSON.parse(idRes.body.toString('utf8')), largePayload);

  // 4. If-None-Match -> 304 empty body with ETag + Vary
  const notMod = await rawRequest('GET', { 'Accept-Encoding': 'br', 'If-None-Match': entry.etag });
  assert.equal(notMod.status, 304);
  assert.equal(notMod.headers['etag'], entry.etag);
  assert.equal(notMod.headers['vary'], 'Accept-Encoding');
  assert.equal(notMod.body.length, 0);

  // 5. HEAD -> 200 with Content-Length and empty body
  const headRes = await rawRequest('HEAD', { 'Accept-Encoding': 'br' });
  assert.equal(headRes.status, 200);
  assert.equal(headRes.headers['content-encoding'], 'br');
  assert.equal(headRes.headers['content-length'], String(entry.brBuf.length));
  assert.equal(headRes.body.length, 0);
});

test('edge-cache: createEdgeCache performs atomic writes, immediate unlink, clearPrefix, clearAll, and no-op when disabled', async (t) => {
  const noop = createEdgeCache('');
  assert.equal(noop.enabled, false);
  await noop.write('cosmos-home', buildResponseEntry({ ok: true }));
  await noop.unlink('cosmos-home');
  await noop.clearPrefix('cosmos-');
  await noop.clearAll();
  assert.equal(noop.stats().writes, 0);

  const dir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-p1-edge-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const cache = createEdgeCache(dir);
  assert.equal(cache.enabled, true);

  const e1 = buildResponseEntry({ v: 1, pad: 'x'.repeat(400) });
  const e2 = buildResponseEntry({ v: 2, pad: 'y'.repeat(400) });
  // Concurrent writes to same key must serialize without temp collision and converge to e2
  await Promise.all([cache.write('cosmos-home', e1), cache.write('cosmos-home', e2)]);

  assert.deepEqual(fs.readFileSync(path.join(dir, 'cosmos-home.json')), e2.rawBuf);
  assert.deepEqual(fs.readFileSync(path.join(dir, 'cosmos-home.json.br')), e2.brBuf);
  assert.deepEqual(fs.readFileSync(path.join(dir, 'cosmos-home.json.gz')), e2.gzBuf);
  assert.equal(fs.readdirSync(dir).some((f) => f.endsWith('.tmp')), false);

  await cache.write('cosmos-star-kevin', e1);
  await cache.write('cosmos-star-qiaoqiao', e2);
  await cache.write('overview-today', e1);

  // clearPrefix removes only cosmos-star-*
  await cache.clearPrefix('cosmos-star-');
  assert.equal(fs.existsSync(path.join(dir, 'cosmos-star-kevin.json')), false);
  assert.equal(fs.existsSync(path.join(dir, 'cosmos-star-qiaoqiao.json.br')), false);
  assert.equal(fs.existsSync(path.join(dir, 'cosmos-home.json')), true);
  assert.equal(fs.existsSync(path.join(dir, 'overview-today.json')), true);

  // unlink removes all three encodings and ignores ENOENT
  await cache.unlink('cosmos-home');
  assert.equal(fs.existsSync(path.join(dir, 'cosmos-home.json')), false);
  assert.equal(fs.existsSync(path.join(dir, 'cosmos-home.json.br')), false);
  assert.equal(fs.existsSync(path.join(dir, 'cosmos-home.json.gz')), false);
  await cache.unlink('cosmos-home');

  await cache.clearAll();
  assert.equal(fs.existsSync(path.join(dir, 'overview-today.json')), false);
});

test('runtime & analysis-control: SnapshotCache.getSync fast path, event loop metrics, and dualLane isolates fast from heavy', async (t) => {
  // 1. SnapshotCache.getSync
  const cache = new SnapshotCache('syncTest', 2);
  assert.equal(cache.getSync('a'), undefined);
  await cache.get('a', 5000, () => ({ id: 'a' }));
  await cache.get('b', 5000, () => ({ id: 'b' }));
  drainMetrics();

  // Touch 'a' synchronously -> must return plain object (not Promise) and refresh LRU
  const hitA = cache.getSync('a');
  assert.deepEqual(hitA, { id: 'a' });
  assert.equal(hitA instanceof Promise, false);
  assert.equal(drainMetrics()['syncTest.hit'].n, 1);

  // Adding 'c' should evict 'b' (oldest) while keeping 'a'
  await cache.get('c', 5000, () => ({ id: 'c' }));
  assert.deepEqual(cache.getSync('a'), { id: 'a' });
  assert.equal(cache.getSync('b'), undefined);

  // Respects expiry
  const shortCache = new SnapshotCache('shortSync', 2);
  await shortCache.get('x', 20, () => 123, { stale: 1000 });
  assert.equal(shortCache.getSync('x'), 123);
  await delay(35);
  assert.equal(shortCache.getSync('x'), undefined);

  // 2. Event loop delay monitor inside startMetrics
  const logs = [];
  const timer = startMetrics('test-el', (line) => logs.push(line), 60);
  t.after(() => stopMetrics(timer));
  for (let i = 0; i < 4 && !logs.some((l) => l.includes('event_loop.p99')); i++) {
    await delay(50);
  }
  const snap = getEventLoopSnapshot();
  assert.equal(snap.enabled, true);
  assert.ok(snap.p99_ms >= 0);
  assert.ok(logs.some((l) => l.includes('event_loop.p99')));
  stopMetrics(timer);
  assert.equal(getEventLoopSnapshot().enabled, false);

  // 3. analysisGate({ dualLane: true }) — saturated heavy lane must NOT block fast lane
  const run = analysisGate({ concurrency: 1, capacity: 1, queueMs: 500, dualLane: true });
  const holdHeavy = Promise.withResolvers();
  const heavy1 = run(() => holdHeavy.promise, { long: true });
  const heavy2 = run(async () => 'heavy2', { long: true });
  // 3rd heavy exceeds capacity -> immediately rejected
  await assert.rejects(run(async () => 'heavy3', { long: true }), AnalysisBusy);

  // Concurrent fast tasks run immediately without waiting for holdHeavy!
  const fastResults = await Promise.all([
    run(async () => 'fast1', { long: false }),
    run(async () => 'fast2', { long: false }),
  ]);
  assert.deepEqual(fastResults, ['fast1', 'fast2']);

  holdHeavy.resolve('heavy1');
  assert.equal(await heavy1, 'heavy1');
  assert.equal(await heavy2, 'heavy2');
});

test('cosmos: surgical invalidateStarEngagement leaves sibling stars & siteNotice cached and unlinks only target star edge snapshot', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-p1-surgical-'));
  const edgeDir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-p1-edge-star-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  t.after(() => fs.rmSync(edgeDir, { recursive: true, force: true }));

  const edgeCache = createEdgeCache(edgeDir);
  const notifications = [];
  const bus = {
    notify(scope, key) { notifications.push({ scope, key }); },
    close() {},
  };

  const starQueryCounts = { bangbang: 0, qiaoqiao: 0 };
  let noticeQueries = 0;
  const wallLikes = new Map([[1, 5]]);
  const galleryLikes = new Map([[10, 3]]);

  const db = {
    async qGet(sql, ...params) {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s === 'SELECT * FROM star_profiles WHERE slug = ?') {
        const slug = params[0];
        if (slug === 'bangbang' || slug === 'qiaoqiao') {
          starQueryCounts[slug]++;
          return { slug, room_id: slug === 'bangbang' ? '1001' : '1002', name: slug, is_core: 0, theme_key: 'default', accent_color: '#ff6600' };
        }
        return null;
      }
      if (s.includes("FROM meta WHERE key = 'site_notice'")) {
        noticeQueries++;
        return { value: JSON.stringify({ enabled: true, tone: 'info', tag: '公告', text: '测试公告', updated_at: 1000 }) };
      }
      if (s.includes("FROM wall_notes WHERE id = ? AND status = 'approved'")) {
        return { id: 1, star_slug: 'bangbang', likes: wallLikes.get(1) };
      }
      if (s.startsWith('UPDATE wall_notes SET likes = likes + 1')) {
        wallLikes.set(1, wallLikes.get(1) + 1);
        return { likes: wallLikes.get(1) };
      }
      if (s === 'SELECT * FROM gallery_items WHERE id = ?') {
        return { id: 10, star_slug: 'bangbang', likes: galleryLikes.get(10), downloads: 0 };
      }
      return null;
    },
    async qAll() { return []; },
    async qRun(sql) {
      const s = String(sql);
      if (s.includes('UPDATE gallery_items SET likes = likes + 1')) {
        galleryLikes.set(10, galleryLikes.get(10) + 1);
      }
      return { rowCount: 1 };
    },
  };

  const svc = await createCosmosService({
    db,
    dataDir,
    log() {},
    edgeCache,
    invalidationBus: bus,
    getLiveOverviewToday: async () => ({ generated_at: Date.now(), validUntil: Date.now() + 300000, rooms: [], totals: {} }),
    getLivePulse: async () => ({ chats: [], gifts: [] }),
    checkRateLimit: () => true,
    getClientIp: () => '10.1.2.3',
  });
  t.after(() => svc.close());

  async function invoke(method, pathname) {
    const url = new URL('http://localhost' + pathname);
    let status = 0;
    let body = null;
    const req = {
      method,
      headers: { host: 'localhost', origin: 'http://localhost' },
      on(ev, cb) { if (ev === 'end') cb(); },
      destroy() {},
    };
    const res = { setHeader() {}, getHeader() {} };
    await svc.handleRequest(req, res, url, url.pathname, (_r, code, data) => {
      status = code;
      body = typeof data === 'string' ? JSON.parse(data) : data;
    });
    return { status, body };
  }

  // Warm bangbang, qiaoqiao, and site-notice
  assert.equal((await invoke('GET', '/api/cosmos/star/bangbang')).status, 200);
  assert.equal((await invoke('GET', '/api/cosmos/star/qiaoqiao')).status, 200);
  assert.equal((await invoke('GET', '/api/cosmos/site-notice')).status, 200);
  await delay(30); // allow fire-and-forget edgeCache.write to complete

  assert.equal(starQueryCounts.bangbang, 1);
  assert.equal(starQueryCounts.qiaoqiao, 1);
  assert.equal(noticeQueries, 1);
  assert.equal(fs.existsSync(path.join(edgeDir, 'cosmos-star-bangbang.json')), true);
  assert.equal(fs.existsSync(path.join(edgeDir, 'cosmos-star-qiaoqiao.json')), true);
  assert.equal(fs.existsSync(path.join(edgeDir, 'cosmos-site-notice.json')), true);

  // Like a wall note on bangbang -> ONLY bangbang star cache + edge file invalidated!
  const likeRes = await invoke('POST', '/api/cosmos/wall/1/like');
  assert.equal(likeRes.status, 200);
  assert.equal(likeRes.body.likes, 6);
  await delay(30);

  assert.equal(fs.existsSync(path.join(edgeDir, 'cosmos-star-bangbang.json')), false);
  assert.equal(fs.existsSync(path.join(edgeDir, 'cosmos-star-qiaoqiao.json')), true);
  assert.equal(fs.existsSync(path.join(edgeDir, 'cosmos-site-notice.json')), true);
  assert.deepEqual(notifications, [{ scope: 'star', key: 'bangbang' }]);

  // Re-reading qiaoqiao & site-notice must stay cached (0 DB queries); bangbang re-queries once
  await invoke('GET', '/api/cosmos/star/qiaoqiao');
  await invoke('GET', '/api/cosmos/site-notice');
  await invoke('GET', '/api/cosmos/star/bangbang');
  assert.equal(starQueryCounts.qiaoqiao, 1, 'qiaoqiao star cache must not be wiped by bangbang like');
  assert.equal(noticeQueries, 1, 'siteNoticeCache must not be wiped by wall like');
  assert.equal(starQueryCounts.bangbang, 2, 'bangbang star cache must reload after like');

  // Gallery like on bangbang also does surgical invalidation
  const gLike = await invoke('POST', '/api/cosmos/gallery/10/like');
  assert.equal(gLike.status, 200);
  assert.equal(gLike.body.value, 4);
  await invoke('GET', '/api/cosmos/star/qiaoqiao');
  await invoke('GET', '/api/cosmos/star/bangbang');
  assert.equal(starQueryCounts.qiaoqiao, 1);
  assert.equal(starQueryCounts.bangbang, 3);
});

test('cosmos & invalidationBus: 5s session LRU hits, immediate eviction on logout/revoke, and cross-slot PG NOTIFY', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-p1-session-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  const prevSessionMs = process.env.NNCM_SESSION_CACHE_MS;
  process.env.NNCM_SESSION_CACHE_MS = '5000';
  t.after(() => {
    if (prevSessionMs === undefined) delete process.env.NNCM_SESSION_CACHE_MS;
    else process.env.NNCM_SESSION_CACHE_MS = prevSessionMs;
  });

  // Mock PG pool for invalidationBus
  const mockClient = new EventEmitter();
  const listenedQueries = [];
  mockClient.query = async (sql) => { listenedQueries.push(sql); return { rows: [] }; };
  mockClient.release = () => {};
  const notifyCalls = [];
  const mockPool = {
    async connect() { return mockClient; },
    async query(sql, params) {
      notifyCalls.push({ sql, params });
      return { rows: [] };
    },
  };

  let svc;
  const bus = createInvalidationBus(mockPool, (msg) => {
    svc?.handleInvalidation(msg);
  });
  t.after(() => bus.close());
  await delay(10);
  assert.ok(listenedQueries.includes(`LISTEN ${INVALIDATION_CHANNEL}`));

  const memberTok = 'm_tok_00000000000000000000000001';
  const adminTok = 'a_tok_00000000000000000000000001';
  const activeMembers = new Map([[memberTok, {
    token: memberTok, expires_at: Date.now() + 60000, id: 7, username: 'alice',
    username_lower: 'alice', display_name: 'Alice', huya_uid: null, huya_nick: '',
    huya_avatar: '', bound_at: 0, leaderboard_visibility: 'anonymous', profile_public: 0,
    disabled: 0, created_at: 1, last_login_at: 1, updated_at: 1,
  }]]);
  const activeAdmins = new Map([[adminTok, {
    token: adminTok, expires_at: Date.now() + 60000, id: 1, username: 'super',
    display_name: 'Super', role: 'super_admin', allowed_stars: '["*"]', disabled: 0,
  }]]);

  let memberDbLookups = 0;
  let adminDbLookups = 0;
  const db = {
    async qGet(sql, ...params) {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s.includes('FROM member_sessions s JOIN member_users u')) {
        memberDbLookups++;
        return activeMembers.get(params[0]) || null;
      }
      if (s.includes('FROM admin_sessions s JOIN admin_users u')) {
        adminDbLookups++;
        return activeAdmins.get(params[0]) || null;
      }
      return null;
    },
    async qAll() { return []; },
    async qRun(sql, ...params) {
      const s = String(sql);
      if (s.includes('DELETE FROM member_sessions WHERE token = ?')) activeMembers.delete(params[0]);
      if (s.includes('DELETE FROM admin_sessions WHERE token = ?')) activeAdmins.delete(params[0]);
      return { rowCount: 1 };
    },
  };

  svc = await createCosmosService({
    db,
    dataDir,
    log() {},
    invalidationBus: bus,
    checkRateLimit: () => true,
    getClientIp: () => '10.0.0.5',
  });
  t.after(() => svc.close());

  const mReq = { headers: { cookie: `nn_member_sid=${memberTok}` } };
  const aReq = { headers: { cookie: `nn_admin_sid=${adminTok}` } };

  // First lookup hits DB, second hits 5s LRU
  assert.equal((await svc.getMemberFromReq(mReq)).id, 7);
  assert.equal((await svc.getMemberFromReq(mReq)).id, 7);
  assert.equal(memberDbLookups, 1);

  assert.equal((await svc.getAdminFromReq(aReq)).id, 1);
  assert.equal((await svc.getAdminFromReq(aReq)).id, 1);
  assert.equal(adminDbLookups, 1);
  assert.equal(svc.getSessionCacheStats().size, 2);

  // Self-origin notification MUST be ignored
  mockClient.emit('notification', {
    channel: INVALIDATION_CHANNEL,
    payload: JSON.stringify({ scope: 'session', key: `m:t:${memberTok}`, origin: bus.origin }),
  });
  assert.equal((await svc.getMemberFromReq(mReq)).id, 7);
  assert.equal(memberDbLookups, 1, 'self-origin notification must not evict local LRU');

  // Remote-origin notification MUST evict cached session immediately
  mockClient.emit('notification', {
    channel: INVALIDATION_CHANNEL,
    payload: JSON.stringify({ scope: 'session', key: `m:t:${memberTok}`, origin: 'remote-slot-99' }),
  });
  assert.equal((await svc.getMemberFromReq(mReq)).id, 7);
  assert.equal(memberDbLookups, 2, 'remote-origin session notification must evict LRU');

  // Logout immediately evicts locally AND broadcasts pg_notify
  const logoutUrl = new URL('http://localhost/api/member/logout');
  await svc.handleRequest(
    { method: 'POST', headers: { host: 'localhost', origin: 'http://localhost', cookie: `nn_member_sid=${memberTok}` } },
    { setHeader() {} },
    logoutUrl,
    logoutUrl.pathname,
    () => {}
  );
  assert.equal(await svc.getMemberFromReq(mReq), null);
  assert.equal(memberDbLookups, 3);
  assert.ok(notifyCalls.some((c) => c.sql.includes(`pg_notify('${INVALIDATION_CHANNEL}'`) && c.params[0].includes(`m:t:${memberTok}`)));

  // Admin logout evicts immediately
  const adminLogoutUrl = new URL('http://localhost/api/admin/logout');
  await svc.handleRequest(
    { method: 'POST', headers: { host: 'localhost', origin: 'http://localhost', cookie: `nn_admin_sid=${adminTok}` } },
    { setHeader() {} },
    adminLogoutUrl,
    adminLogoutUrl.pathname,
    () => {}
  );
  assert.equal(await svc.getAdminFromReq(aReq), null);
  assert.equal(adminDbLookups, 2);

  // Degraded notify swallows PG errors cleanly
  const failingBus = createInvalidationBus({
    async query() { throw new Error('PG down'); },
  }, () => {});
  await failingBus.notify('home', '');
  await failingBus.close();

  // NNCM_SESSION_CACHE_MS=0 disables session LRU completely
  process.env.NNCM_SESSION_CACHE_MS = '0';
  const noCacheTok = 'm_tok_00000000000000000000000002';
  activeMembers.set(noCacheTok, {
    token: noCacheTok, expires_at: Date.now() + 60000, id: 8, username: 'bob',
    username_lower: 'bob', display_name: 'Bob', huya_uid: null, huya_nick: '',
    huya_avatar: '', bound_at: 0, leaderboard_visibility: 'anonymous', profile_public: 0,
    disabled: 0, created_at: 1, last_login_at: 1, updated_at: 1,
  });
  const svcNoCache = await createCosmosService({
    db,
    dataDir,
    log() {},
    checkRateLimit: () => true,
    getClientIp: () => '10.0.0.5',
  });
  t.after(() => svcNoCache.close());
  const beforeNoCache = memberDbLookups;
  assert.equal((await svcNoCache.getMemberFromReq({ headers: { cookie: `nn_member_sid=${noCacheTok}` } })).id, 8);
  assert.equal((await svcNoCache.getMemberFromReq({ headers: { cookie: `nn_member_sid=${noCacheTok}` } })).id, 8);
  assert.equal(memberDbLookups - beforeNoCache, 2, 'NNCM_SESSION_CACHE_MS=0 must bypass LRU');
  assert.equal(svcNoCache.getSessionCacheStats().ttl_ms, 0);
});

test('cosmos: POST /api/cosmos/visit returns 204, non-blocking home UV, and worker-mode media_jobs + bili sync disable', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-p1-worker-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  const prevMedia = process.env.NNCM_MEDIA_MODE;
  const prevBili = process.env.NNCM_BILI_SYNC_IN_API;
  process.env.NNCM_MEDIA_MODE = 'worker';
  process.env.NNCM_BILI_SYNC_IN_API = '0';
  t.after(() => {
    if (prevMedia === undefined) delete process.env.NNCM_MEDIA_MODE;
    else process.env.NNCM_MEDIA_MODE = prevMedia;
    if (prevBili === undefined) delete process.env.NNCM_BILI_SYNC_IN_API;
    else process.env.NNCM_BILI_SYNC_IN_API = prevBili;
  });

  const mediaQueries = [];
  const visitGate = Promise.withResolvers();
  let visitStarted = false;

  const db = {
    async qGet(sql) {
      const s = String(sql);
      if (s.includes('INSERT INTO site_visitors')) {
        visitStarted = true;
        await visitGate.promise;
        return { is_new: true };
      }
      if (s.includes('INSERT INTO site_daily_visits')) {
        await visitGate.promise;
        return { is_new_today: true };
      }
      if (s.includes('INSERT INTO gallery_items')) return { id: 99 };
      return null;
    },
    async qAll() { return []; },
    async qRun(sql, ...params) {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s.includes('media_jobs') || s.includes('nncm_media_job')) {
        mediaQueries.push({ sql: s, params });
      }
      return { rowCount: 1, lastInsertRowid: 99 };
    },
  };

  const svc = await createCosmosService({
    db,
    dataDir,
    log() {},
    getLiveOverviewToday: async () => ({ generated_at: Date.now(), validUntil: Date.now() + 300000, rooms: [], totals: {} }),
    getLivePulse: async () => ({ chats: [], gifts: [] }),
    checkRateLimit: () => true,
    getClientIp: () => '203.0.113.9',
  });
  t.after(() => svc.close());

  // 1. Cold GET /api/cosmos/home returns immediately even while recordSiteVisit is blocked
  const homeUrl = new URL('http://localhost/api/cosmos/home');
  let homeStatus = 0;
  await svc.handleRequest(
    { method: 'GET', headers: { host: 'localhost', 'user-agent': 'Mozilla/5.0 TestBrowser' } },
    { setHeader() {} },
    homeUrl,
    homeUrl.pathname,
    (_r, code) => { homeStatus = code; }
  );
  assert.equal(homeStatus, 200);
  assert.equal(visitStarted, true, 'recordSiteVisit must fire asynchronously without blocking home');
  visitGate.resolve();

  // 2. POST /api/cosmos/visit enforces same-origin (403 cross-origin, 204 same-origin)
  const visitUrl = new URL('http://localhost/api/cosmos/visit');
  let badOriginStatus = 0;
  await svc.handleRequest(
    { method: 'POST', headers: { host: 'localhost', origin: 'https://evil.example', 'user-agent': 'Mozilla/5.0' } },
    { setHeader() {} },
    visitUrl,
    visitUrl.pathname,
    (_r, code) => { badOriginStatus = code; }
  );
  assert.equal(badOriginStatus, 403);

  let visitStatus = 0;
  let visitEnded = false;
  await svc.handleRequest(
    { method: 'POST', headers: { host: 'localhost', origin: 'http://localhost', 'user-agent': 'Mozilla/5.0' } },
    {
      writeHead(code) { visitStatus = code; },
      end() { visitEnded = true; },
    },
    visitUrl,
    visitUrl.pathname,
    () => {}
  );
  assert.equal(visitStatus, 204);
  assert.equal(visitEnded, true);

  // 3. Worker mode media enqueue inserts into media_jobs and calls pg_notify('nncm_media_job', ...)
  const tinyPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64'
  );
  const bodyStr = JSON.stringify({
    star_slug: 'bangbang',
    kind: 'wallpaper',
    title: '测试作品',
    image_data: 'data:image/png;base64,' + tinyPng.toString('base64'),
  });
  const submitUrl = new URL('http://localhost/api/cosmos/submit/gallery');
  let submitStatus = 0;
  await svc.handleRequest(
    {
      method: 'POST',
      headers: {
        host: 'localhost',
        origin: 'http://localhost',
        'content-type': 'application/json',
        'content-length': String(Buffer.byteLength(bodyStr)),
      },
      on(ev, cb) {
        if (ev === 'data') cb(Buffer.from(bodyStr));
        if (ev === 'end') cb();
      },
      destroy() {},
    },
    { setHeader() {} },
    submitUrl,
    submitUrl.pathname,
    (_r, code) => { submitStatus = code; }
  );
  assert.equal(submitStatus, 201);
  await delay(20);
  assert.ok(mediaQueries.some((q) => q.sql.includes('INSERT INTO media_jobs')));
  assert.ok(mediaQueries.some((q) => q.sql.includes("SELECT pg_notify('nncm_media_job', ?)")));
});

test('server: /api/internal/metrics enforces loopback-only access and invalidatePrivacyCaches preserves raw caches', () => {
  const loopSrc = extractSlice(
    serverSrc,
    'function isLoopbackInternalRequest(req)',
    'let cosmos = null;'
  );
  const { isLoopbackInternalRequest } = runInNewContext(
    `${loopSrc}\n({ isLoopbackInternalRequest })`,
    {}
  );

  assert.equal(isLoopbackInternalRequest({ headers: {}, socket: { remoteAddress: '127.0.0.1' } }), true);
  assert.equal(isLoopbackInternalRequest({ headers: {}, socket: { remoteAddress: '::1' } }), true);
  assert.equal(isLoopbackInternalRequest({ headers: {}, socket: { remoteAddress: '::ffff:127.0.0.1' } }), true);
  assert.equal(isLoopbackInternalRequest({ headers: { 'x-forwarded-for': '1.2.3.4' }, socket: { remoteAddress: '127.0.0.1' } }), false);
  assert.equal(isLoopbackInternalRequest({ headers: {}, socket: { remoteAddress: '10.0.0.2' } }), false);

  // Verify surgical invalidatePrivacyCaches clears hiddenCache/apiCache/ledgerCache + edge snapshots
  // while preserving rawCache, overviewCache, and consumersBaseCache
  const invSrc = extractSlice(
    serverSrc,
    'let privacyVersion = 0;',
    'function hasTable()'
  );
  const cleared = [];
  const unlinked = [];
  const prefixes = [];
  const notified = [];
  const makeStubCache = (name) => ({
    clear() { cleared.push(name); },
    deletePrefix(p) { prefixes.push(`${name}:${p}`); },
  });
  const ctx = {
    hiddenCache: makeStubCache('hiddenCache'),
    apiCache: makeStubCache('apiCache'),
    ledgerCache: makeStubCache('ledgerCache'),
    rawCache: makeStubCache('rawCache'),
    overviewCache: makeStubCache('overviewCache'),
    consumersBaseCache: makeStubCache('consumersBaseCache'),
    edgeCache: {
      unlink(k) { unlinked.push(k); },
      clearPrefix(p) { unlinked.push(`prefix:${p}`); },
    },
    invalidationBus: {
      notify(scope, key) { notified.push({ scope, key }); },
    },
  };
  const api = runInNewContext(
    `${invSrc}\n({ invalidatePrivacyCaches, getVersion: () => privacyVersion })`,
    ctx
  );

  api.invalidatePrivacyCaches();
  assert.equal(api.getVersion(), 1);
  assert.deepEqual(cleared, ['hiddenCache', 'apiCache', 'ledgerCache']);
  assert.equal(cleared.includes('rawCache'), false);
  assert.equal(cleared.includes('overviewCache'), false);
  assert.equal(cleared.includes('consumersBaseCache'), false);
  assert.deepEqual(unlinked, ['overview-today', 'digest', 'consumers-7d', 'cosmos-home', 'prefix:cosmos-star-']);
  assert.deepEqual(notified, [{ scope: 'privacy', key: '' }]);

  // Verify /api/internal/metrics handler exists in server.mjs and returns 403 when non-loopback
  const metricsIdx = serverSrc.indexOf("pathname === '/api/internal/metrics'");
  assert.ok(metricsIdx > 0);
  const metricsBlock = serverSrc.slice(metricsIdx, metricsIdx + 900);
  assert.match(metricsBlock, /isLoopbackInternalRequest\(req\)/);
  assert.match(metricsBlock, /sendJson\(res, 403,/);
  assert.match(metricsBlock, /eventLoopDelay:\s*getEventLoopSnapshot\(\)/);
  assert.match(metricsBlock, /edgeCache:\s*edgeCache\.stats\(\)/);
  assert.match(metricsBlock, /sessionCache:\s*cosmos\.getSessionCacheStats\(\)/);
  assert.match(metricsBlock, /pgPool:/);
});
