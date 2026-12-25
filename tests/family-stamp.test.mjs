import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import test from 'node:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCosmosService } from '../cosmos.mjs';

function hashIp(ip) {
  return crypto.createHash('sha1').update(String(ip || 'unknown')).digest('hex').slice(0, 12);
}

function makeRateLimiter() {
  const buckets = new Map();
  const checkRateLimit = (key, bucket, limit, windowMs) => {
    const now = Date.now();
    const k = `${bucket}:${key}`;
    let entry = buckets.get(k);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(k, entry);
    }
    entry.count += 1;
    return entry.count <= limit;
  };
  const checkRateLimitInfo = (key, bucket, limit, windowMs) => {
    const ok = checkRateLimit(key, bucket, limit, windowMs);
    return { ok, retryAfterSec: ok ? 0 : 60, remaining: ok ? 1 : 0 };
  };
  return {
    buckets,
    reset() { buckets.clear(); },
    checkRateLimit,
    checkRateLimitInfo,
  };
}

function createMemoryDb() {
  const state = {
    member_users: [
      {
        id: 101,
        username: 'alice',
        username_lower: 'alice',
        display_name: 'Alice',
        huya_uid: null,
        huya_nick: null,
        huya_avatar: null,
        bound_at: null,
        leaderboard_visibility: 'public',
        profile_public: 1,
        disabled: 0,
        created_at: 1700000000000,
        last_login_at: 1700000000000,
        updated_at: 1700000000000,
      },
      {
        id: 202,
        username: 'bob',
        username_lower: 'bob',
        display_name: 'Bob',
        huya_uid: null,
        huya_nick: null,
        huya_avatar: null,
        bound_at: null,
        leaderboard_visibility: 'public',
        profile_public: 1,
        disabled: 0,
        created_at: 1700000000000,
        last_login_at: 1700000000000,
        updated_at: 1700000000000,
      },
    ],
    member_sessions: [
      { token: 'mem_tok_alice_00000000000000000001', member_id: 101, expires_at: Date.now() + 86400_000 },
      { token: 'mem_tok_bob_0000000000000000000002', member_id: 202, expires_at: Date.now() + 86400_000 },
    ],
    banned_ips: new Map(),      // ip_hash -> { ip_hash, reason, expires_at }
    star_checkins: new Map(),   // `${star_slug}|${day_key}|${voter_key}` -> row
    stats: { qGet: 0, qAll: 0, qRun: 0 },
  };

  const norm = (sql) => String(sql).replace(/\s+/g, ' ').trim();
  const db = {
    state,
    resetStats() {
      state.stats.qGet = 0;
      state.stats.qAll = 0;
      state.stats.qRun = 0;
    },
    async withTx(fn) { return await fn(db); },
    async qGet(sql, ...params) {
      state.stats.qGet += 1;
      const s = norm(sql);
      if (s.includes('FROM member_sessions s JOIN member_users u')) {
        const sess = state.member_sessions.find((x) => x.token === params[0]);
        if (!sess) return null;
        const u = state.member_users.find((x) => x.id === sess.member_id);
        return u ? { ...u, token: sess.token, expires_at: sess.expires_at } : null;
      }
      if (s.startsWith('SELECT ip_hash, reason, expires_at FROM banned_ips')) {
        const row = state.banned_ips.get(params[0]);
        return row && row.expires_at > params[1] ? row : null;
      }
      if (s.startsWith('SELECT 1 AS ok FROM star_checkins WHERE star_slug = ? AND day_key = ? AND voter_key = ?')) {
        const key = `${params[0]}|${params[1]}|${params[2]}`;
        return state.star_checkins.has(key) ? { ok: 1 } : null;
      }
      return null;
    },
    async qAll() {
      state.stats.qAll += 1;
      return [];
    },
    async qRun(sql, ...params) {
      state.stats.qRun += 1;
      const s = norm(sql);
      if (s.startsWith('INSERT INTO star_checkins')) {
        const key = `${params[0]}|${params[1]}|${params[2]}`;
        if (!state.star_checkins.has(key)) {
          state.star_checkins.set(key, {
            star_slug: params[0],
            day_key: params[1],
            voter_key: params[2],
            side: 'love',
            created_at: params[3],
          });
          return { rowCount: 1 };
        }
        return { rowCount: 0 };
      }
      if (s.startsWith('DELETE FROM star_checkins WHERE star_slug = ? AND day_key = ? AND voter_key = ?')) {
        const key = `${params[0]}|${params[1]}|${params[2]}`;
        const deleted = state.star_checkins.delete(key);
        return { rowCount: deleted ? 1 : 0 };
      }
      return { rowCount: 0 };
    },
  };
  return db;
}

async function startHarness(t) {
  const dataDir = mkdtempSync(join(tmpdir(), 'nncm-family-stamp-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));

  const db = createMemoryDb();
  const rl = makeRateLimiter();
  const service = await createCosmosService({
    db,
    dataDir,
    getLiveOverviewToday: async () => ({ rooms: [], totals: {}, generated_at: Date.now(), validUntil: Date.now() + 30000 }),
    getLivePulse: async () => ({ chats: [], gifts: [] }),
    checkRateLimit: rl.checkRateLimit,
    checkRateLimitInfo: rl.checkRateLimitInfo,
    getClientIp: (req) => String(req.headers['x-test-ip'] || '127.0.0.1'),
    log: () => {},
  });
  t.after(() => service.close());

  function sendJson(res, status, body, extraHeaders = null) {
    const payload = typeof body === 'string' ? body : JSON.stringify(body);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': res.getHeader('Cache-Control') === 'private, no-store' ? 'private, no-store' : 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      ...(extraHeaders || {}),
    });
    res.end(payload);
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
      const handled = await service.handleRequest(req, res, url, url.pathname, sendJson);
      if (!handled) sendJson(res, 404, { error: 'not found' });
    } catch (err) {
      if (!res.headersSent) sendJson(res, 500, { error: String(err && err.message || err) });
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function request({ method = 'GET', path = '/api/cosmos/family-stamp', body, rawBody, headers = {} } = {}) {
    const hdrs = { ...headers };
    let payload;
    if (rawBody !== undefined) {
      payload = rawBody;
      if (!('content-type' in Object.fromEntries(Object.entries(hdrs).map(([k, v]) => [k.toLowerCase(), v])))) {
        hdrs['Content-Type'] = 'application/json';
      }
    } else if (body !== undefined) {
      payload = JSON.stringify(body);
      hdrs['Content-Type'] = 'application/json';
    }
    if (method === 'POST' && hdrs.Origin === undefined && hdrs.origin === undefined) {
      hdrs.Origin = baseUrl;
    }
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: hdrs,
      body: payload,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return {
      status: res.status,
      headers: res.headers,
      setCookie: res.headers.get('set-cookie'),
      json,
      text,
    };
  }

  return { db, rl, service, baseUrl, request };
}

test('family-stamp API: guest no-cookie GET does zero DB queries and mints no cookie; POST mints nn_vid and toggles cleanly', async (t) => {
  const { db, request } = await startHarness(t);

  // 1. Guest GET without cookie -> 200, stamped:false, bound:false, zero DB queries, no Set-Cookie
  db.resetStats();
  const g0 = await request({ method: 'GET', headers: { 'x-test-ip': '10.0.0.1' } });
  assert.equal(g0.status, 200);
  assert.equal(g0.headers.get('cache-control'), 'private, no-store');
  assert.equal(g0.setCookie, null);
  assert.equal(g0.json.ok, true);
  assert.equal(g0.json.stamped, false);
  assert.equal(g0.json.bound, false);
  assert.match(g0.json.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(db.state.stats.qGet, 0, 'unauthenticated guest GET must not touch DB');
  assert.equal(db.state.stats.qRun, 0);

  // 2. Guest POST same-origin -> 200, mints nn_vid cookie, stamped:true
  const p1 = await request({ method: 'POST', body: {}, headers: { 'x-test-ip': '10.0.0.1' } });
  assert.equal(p1.status, 200);
  assert.equal(p1.headers.get('cache-control'), 'private, no-store');
  assert.equal(p1.json.ok, true);
  assert.equal(p1.json.stamped, true);
  assert.equal(p1.json.bound, false);
  assert.ok(p1.setCookie && /nn_vid=[a-f0-9]{32}/.test(p1.setCookie), 'POST must mint nn_vid cookie');
  const guestCookie = p1.setCookie.split(';')[0];

  // 3. Repeat POST with guest cookie is idempotent & does not re-mint cookie
  const p2 = await request({
    method: 'POST',
    body: { stamped: true },
    headers: { 'x-test-ip': '10.0.0.1', Cookie: guestCookie },
  });
  assert.equal(p2.status, 200);
  assert.equal(p2.setCookie, null);
  assert.equal(p2.json.stamped, true);
  assert.equal(db.state.star_checkins.size, 1);

  // 4. GET with guest cookie reads stamped:true
  const g1 = await request({
    method: 'GET',
    headers: { 'x-test-ip': '10.0.0.1', Cookie: guestCookie },
  });
  assert.equal(g1.status, 200);
  assert.equal(g1.json.stamped, true);
  assert.equal(g1.json.bound, false);

  // 5. Cancel { stamped: false } removes check-in and reflects in subsequent GET
  const p3 = await request({
    method: 'POST',
    body: { stamped: false },
    headers: { 'x-test-ip': '10.0.0.1', Cookie: guestCookie },
  });
  assert.equal(p3.status, 200);
  assert.equal(p3.json.stamped, false);
  assert.equal(db.state.star_checkins.size, 0);

  const g2 = await request({
    method: 'GET',
    headers: { 'x-test-ip': '10.0.0.1', Cookie: guestCookie },
  });
  assert.equal(g2.status, 200);
  assert.equal(g2.json.stamped, false);
});

test('family-stamp API: logged-in members use m:<id> and are isolated from guests and other members', async (t) => {
  const { db, request } = await startHarness(t);
  const aliceCookie = 'nn_member_sid=mem_tok_alice_00000000000000000001';
  const bobCookie = 'nn_member_sid=mem_tok_bob_0000000000000000000002';

  // Alice stamps -> uses m:101, bound:true, no nn_vid minted
  const pAlice = await request({
    method: 'POST',
    body: { stamped: true },
    headers: { 'x-test-ip': '10.0.0.2', Cookie: aliceCookie },
  });
  assert.equal(pAlice.status, 200);
  assert.equal(pAlice.json.stamped, true);
  assert.equal(pAlice.json.bound, true);
  assert.equal(pAlice.setCookie, null);
  const keys = Array.from(db.state.star_checkins.keys());
  assert.equal(keys.length, 1);
  assert.ok(keys[0].endsWith('|m:101'), `expected m:101 key, got ${keys[0]}`);

  // Alice GET sees stamped:true, bound:true
  const gAlice = await request({ method: 'GET', headers: { 'x-test-ip': '10.0.0.2', Cookie: aliceCookie } });
  assert.equal(gAlice.status, 200);
  assert.equal(gAlice.json.stamped, true);
  assert.equal(gAlice.json.bound, true);

  // Bob GET sees stamped:false, bound:true (isolated from Alice)
  const gBob = await request({ method: 'GET', headers: { 'x-test-ip': '10.0.0.2', Cookie: bobCookie } });
  assert.equal(gBob.status, 200);
  assert.equal(gBob.json.stamped, false);
  assert.equal(gBob.json.bound, true);

  // Guest GET sees stamped:false, bound:false (isolated from Alice)
  const gGuest = await request({ method: 'GET', headers: { 'x-test-ip': '10.0.0.2' } });
  assert.equal(gGuest.status, 200);
  assert.equal(gGuest.json.stamped, false);
  assert.equal(gGuest.json.bound, false);
});

test('family-stamp API: enforces CSRF, method 405, strict payload validation 400, and body limit 413', async (t) => {
  const { db, request } = await startHarness(t);

  // Cross-origin POST -> 403
  const csrfRes = await request({
    method: 'POST',
    body: { stamped: true },
    headers: { 'x-test-ip': '10.0.0.3', Origin: 'https://evil.example' },
  });
  assert.equal(csrfRes.status, 403);
  assert.equal(csrfRes.headers.get('cache-control'), 'private, no-store');

  // DELETE -> 405 + Allow: GET, POST
  const delRes = await request({
    method: 'DELETE',
    headers: { 'x-test-ip': '10.0.0.3' },
  });
  assert.equal(delRes.status, 405);
  assert.equal(delRes.headers.get('allow'), 'GET, POST');
  assert.equal(delRes.headers.get('cache-control'), 'private, no-store');

  // Invalid payloads: null, [], { stamped: "false" }, malformed JSON -> 400
  for (const rawBody of ['null', '[]', '{"stamped":"false"}', '{bad json']) {
    const r = await request({
      method: 'POST',
      rawBody,
      headers: { 'x-test-ip': '10.0.0.3' },
    });
    assert.equal(r.status, 400, `expected 400 for payload ${rawBody}, got ${r.status}`);
    assert.equal(r.headers.get('cache-control'), 'private, no-store');
    assert.equal(r.setCookie, null, 'invalid payload must not mint cookie');
  }

  // Oversized payload > 1024B -> 413
  const bigPayload = JSON.stringify({ stamped: true, pad: 'x'.repeat(1200) });
  const bigRes = await request({
    method: 'POST',
    rawBody: bigPayload,
    headers: { 'x-test-ip': '10.0.0.3' },
  });
  assert.equal(bigRes.status, 413);
  assert.equal(bigRes.headers.get('cache-control'), 'private, no-store');
  assert.equal(db.state.star_checkins.size, 0);
});

test('family-stamp API: enforces IP ban 403, IP rate limits 429 before DB session query, and member write limit 429', async (t) => {
  const { db, request } = await startHarness(t);
  const aliceCookie = 'nn_member_sid=mem_tok_alice_00000000000000000001';

  // 1. IP banned -> 403 on POST
  const bannedIp = '10.0.0.99';
  db.state.banned_ips.set(hashIp(bannedIp), {
    ip_hash: hashIp(bannedIp),
    reason: 'abuse',
    expires_at: Date.now() + 3600_000,
  });
  const banRes = await request({
    method: 'POST',
    body: { stamped: true },
    headers: { 'x-test-ip': bannedIp },
  });
  assert.equal(banRes.status, 403);
  assert.equal(banRes.headers.get('cache-control'), 'private, no-store');

  // 2. GET IP rate limit (120/min) -> 121st returns 429 BEFORE DB session query (qGet does not increase)
  const getLimitIp = '10.0.0.10';
  for (let i = 0; i < 120; i++) {
    const r = await request({ method: 'GET', headers: { 'x-test-ip': getLimitIp } });
    assert.equal(r.status, 200);
  }
  const qGetBeforeGet429 = db.state.stats.qGet;
  const get429 = await request({
    method: 'GET',
    headers: { 'x-test-ip': getLimitIp, Cookie: aliceCookie },
  });
  assert.equal(get429.status, 429);
  assert.equal(get429.headers.get('cache-control'), 'private, no-store');
  assert.equal(db.state.stats.qGet, qGetBeforeGet429, 'GET 429 must short-circuit before DB session query');

  // 3. POST IP rate limit (60/min) -> 61st returns 429 BEFORE DB session/ban query (qGet does not increase)
  const postLimitIp = '10.0.0.11';
  for (let i = 0; i < 60; i++) {
    const r = await request({
      method: 'POST',
      body: { stamped: true },
      headers: { 'x-test-ip': postLimitIp },
    });
    assert.equal(r.status, 200);
  }
  const qGetBeforePost429 = db.state.stats.qGet;
  const post429 = await request({
    method: 'POST',
    body: { stamped: true },
    headers: { 'x-test-ip': postLimitIp, Cookie: aliceCookie },
  });
  assert.equal(post429.status, 429);
  assert.equal(post429.headers.get('cache-control'), 'private, no-store');
  assert.equal(db.state.stats.qGet, qGetBeforePost429, 'POST 429 must short-circuit before DB session/ban query');

  // 4. Per-member write rate limit (60/min across distinct IPs) -> 61st returns 429
  for (let i = 0; i < 60; i++) {
    const r = await request({
      method: 'POST',
      body: { stamped: true },
      headers: { 'x-test-ip': `10.0.1.${i + 1}`, Cookie: aliceCookie },
    });
    assert.equal(r.status, 200);
  }
  const mem429 = await request({
    method: 'POST',
    body: { stamped: true },
    headers: { 'x-test-ip': '10.0.1.250', Cookie: aliceCookie },
  });
  assert.equal(mem429.status, 429);
  assert.equal(mem429.headers.get('cache-control'), 'private, no-store');
});

test('frontend contracts: home-pro.js, cosmos.js, and cosmos.html enforce account sync, date check, and ring/warp safety', () => {
  const homePro = readFileSync('public/assets/home-pro.js', 'utf8');
  assert.match(homePro, /window\.addEventListener\('nn-member-change'/, 'home-pro.js must re-fetch stamp on nn-member-change');
  assert.match(homePro, /v\.date === localToday\(\) && v\.stamped === true/, 'readLocal must validate today date and stamped === true');
  assert.doesNotMatch(homePro, /不涉及服务端持久化/, 'stale localStorage-only comment must be removed');
  assert.match(homePro, /stampReqSeq/, 'home-pro.js must guard async stamp requests with monotonic sequence');

  const cosmosJs = readFileSync('public/assets/cosmos.js', 'utf8');
  assert.match(cosmosJs, /window\.addEventListener\('pageshow',\s*clearWarp\)/, 'cosmos.js must clear warp state on bfcache pageshow');
  assert.match(cosmosJs, /document\.addEventListener\('visibilitychange'/, 'cosmos.js must resume ring animation on visibilitychange');
  assert.match(cosmosJs, /pendingRefresh/, 'cosmos.js must defer background ring rebuild during active drag');
  assert.match(cosmosJs, /ring\.drag = null/, 'cosmos.js must reset ring.drag cleanly when rebuilding');
  assert.match(cosmosJs, /listChanged/, 'cosmos.js must realign ring.theta when filtered card list changes');

  const cosmosHtml = readFileSync('public/cosmos.html', 'utf8');
  assert.match(
    cosmosHtml,
    /id="scrollLoupe"[^>]*><img[^>]+loading="lazy"[^>]+decoding="async"/,
    'scrollLoupe image must be lazy-loaded and async-decoded'
  );
});
