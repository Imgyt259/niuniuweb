import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  COSMETIC_BY_ID,
  COSMETIC_CATALOG,
  EXAM_BADGE_BY_LEVEL,
  STAR_ROSTER,
  buildResidentCardSummary,
  createCosmosService,
  formatResidentNo,
  normalizeHomeStarSlug,
} from '../cosmos.mjs';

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
  return {
    reset() { buckets.clear(); },
    checkRateLimit,
    checkRateLimitInfo(key, bucket, limit, windowMs) {
      const ok = checkRateLimit(key, bucket, limit, windowMs);
      return { ok, retryAfterSec: ok ? 0 : 60, remaining: ok ? 1 : 0 };
    },
  };
}

function makeSampleCalfQuestions() {
  const qs = [];
  for (let i = 1; i <= 10; i++) {
    qs.push({
      id: `v4-calf-test-${i}`,
      person: i <= 5 ? 'DANK1NG' : 'Karsamzing苏弟',
      question: `测试题目 ${i}`,
      options: { A: '选项A', B: '选项B', C: '选项C', D: '选项D' },
      answer: 'A',
      answer_text: '选项A',
      topic: '测试',
      source_url: 'https://www.bilibili.com/video/BV1test000001/',
    });
  }
  return qs;
}

function createMemoryDb() {
  const now = Date.now();
  const state = {
    member_users: [
      {
        id: 101,
        username: 'alice',
        username_lower: 'alice',
        display_name: 'Alice',
        huya_uid: '888001',
        huya_nick: '虎牙小爱',
        huya_avatar: '',
        bound_at: now - 10000,
        home_star_slug: '',
        leaderboard_visibility: 'public',
        profile_public: 1,
        disabled: 0,
        created_at: now - 20000,
        last_login_at: now - 5000,
        updated_at: now - 5000,
      },
      {
        id: 202,
        username: 'bob',
        username_lower: 'bob',
        display_name: 'Bob',
        huya_uid: null,
        huya_nick: '',
        huya_avatar: '',
        bound_at: 0,
        home_star_slug: '',
        leaderboard_visibility: 'anonymous',
        profile_public: 0,
        disabled: 0,
        created_at: now - 20000,
        last_login_at: now - 5000,
        updated_at: now - 5000,
      },
      {
        id: 303,
        username: 'carol',
        username_lower: 'carol',
        display_name: 'Carol',
        huya_uid: null,
        huya_nick: '',
        huya_avatar: '',
        bound_at: 0,
        home_star_slug: '',
        leaderboard_visibility: 'anonymous',
        profile_public: 0,
        disabled: 0,
        created_at: now - 20000,
        last_login_at: now - 5000,
        updated_at: now - 5000,
      },
    ],
    member_sessions: [
      { token: 'mem_tok_alice_00000000000000000001', member_id: 101, expires_at: now + 86400_000 },
      { token: 'mem_tok_bob_0000000000000000000002', member_id: 202, expires_at: now + 86400_000 },
      { token: 'mem_tok_carol_00000000000000000003', member_id: 303, expires_at: now + 86400_000 },
    ],
    member_wallets: new Map([
      [101, { member_id: 101, balance: 500, total_earned: 500, total_spent: 0, updated_at: now }],
      [202, { member_id: 202, balance: 100, total_earned: 100, total_spent: 0, updated_at: now }],
      [303, { member_id: 303, balance: 0, total_earned: 0, total_spent: 0, updated_at: now }],
    ]),
    member_wallet_transactions: [],
    member_cosmetics: [],
    member_exam_attempts: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        member_id: 101,
        level: 'calf',
        questions_json: '[]',
        status: 'completed',
        score: 90,
        correct_count: 9,
        total_count: 10,
        reward: 10,
        result_json: '{}',
        started_at: now - 50000,
        expires_at: now - 40000,
        completed_at: now - 45000,
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        member_id: 101,
        level: 'planet',
        questions_json: '[]',
        status: 'completed',
        score: 85,
        correct_count: 34,
        total_count: 40,
        reward: 40,
        result_json: '{}',
        started_at: now - 30000,
        expires_at: now - 20000,
        completed_at: now - 25000,
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        member_id: 202,
        level: 'satellite',
        questions_json: '[]',
        status: 'completed',
        score: 80,
        correct_count: 16,
        total_count: 20,
        reward: 20,
        result_json: '{}',
        started_at: now - 30000,
        expires_at: now - 20000,
        completed_at: now - 25000,
      },
      {
        id: '44444444-4444-4444-8444-444444444444',
        member_id: 303,
        level: 'calf',
        questions_json: JSON.stringify(makeSampleCalfQuestions()),
        status: 'pending',
        score: 0,
        correct_count: 0,
        total_count: 10,
        reward: 0,
        result_json: '',
        started_at: now - 1000,
        expires_at: now + 3600_000,
        completed_at: 0,
      },
    ],
    queries: [],
    cosmeticInserts: 0,
    inTxDepth: 0,
    badgeInsertedInTx: false,
  };

  const norm = (sql) => String(sql).replace(/\s+/g, ' ').trim();

  const db = {
    state,
    clearQueries() { state.queries.length = 0; },
    async withTx(fn) {
      state.inTxDepth += 1;
      try {
        return await fn(db);
      } finally {
        state.inTxDepth -= 1;
      }
    },
    async qGet(sql, ...params) {
      const s = norm(sql);
      state.queries.push(s);
      if (s.includes('FROM member_sessions s JOIN member_users u')) {
        const sess = state.member_sessions.find((x) => x.token === params[0]);
        if (!sess) return null;
        const u = state.member_users.find((x) => x.id === sess.member_id);
        return u ? { ...u, token: sess.token, expires_at: sess.expires_at } : null;
      }
      if (s.startsWith('SELECT id FROM member_users WHERE id = ?')) {
        const u = state.member_users.find((x) => x.id === Number(params[0]));
        return u ? { id: u.id } : null;
      }
      if (s.startsWith('SELECT balance FROM member_wallets WHERE member_id = ?')) {
        const w = state.member_wallets.get(Number(params[0]));
        return w ? { balance: w.balance } : null;
      }
      if (s.startsWith('SELECT item_id FROM member_cosmetics WHERE member_id = ? AND item_id = ?')) {
        const row = state.member_cosmetics.find((x) => x.member_id === Number(params[0]) && x.item_id === params[1]);
        return row ? { item_id: row.item_id } : null;
      }
      if (s.startsWith('SELECT item_id, equipped FROM member_cosmetics WHERE member_id = ? AND item_id = ?')) {
        const row = state.member_cosmetics.find((x) => x.member_id === Number(params[0]) && x.item_id === params[1]);
        return row ? { item_id: row.item_id, equipped: row.equipped } : null;
      }
      if (s.startsWith('SELECT * FROM member_exam_attempts WHERE id = ? AND member_id = ?')) {
        const row = state.member_exam_attempts.find((x) => x.id === params[0] && x.member_id === Number(params[1]));
        return row ? { ...row } : null;
      }
      if (s.startsWith("SELECT value FROM meta WHERE key = 'privacy_revenue_policy'")) {
        return { value: 'admin_only' };
      }
      return null;
    },
    async qAll(sql, ...params) {
      const s = norm(sql);
      state.queries.push(s);
      if (s.startsWith("SELECT DISTINCT level FROM member_exam_attempts WHERE member_id = ? AND status = 'completed' AND score >= 80")) {
        const mid = Number(params[0]);
        const levels = [...new Set(
          state.member_exam_attempts
            .filter((x) => x.member_id === mid && x.status === 'completed' && x.score >= 80)
            .map((x) => x.level)
        )];
        return levels.map((level) => ({ level }));
      }
      if (s.startsWith("SELECT item_id FROM member_cosmetics WHERE member_id = ? AND category = 'badge'")) {
        const mid = Number(params[0]);
        return state.member_cosmetics
          .filter((x) => x.member_id === mid && x.category === 'badge')
          .map((x) => ({ item_id: x.item_id }));
      }
      if (s.startsWith('SELECT item_id, category, equipped, created_at FROM member_cosmetics WHERE member_id = ?')) {
        const mid = Number(params[0]);
        return state.member_cosmetics
          .filter((x) => x.member_id === mid)
          .sort((a, b) => b.created_at - a.created_at)
          .map((x) => ({ ...x }));
      }
      if (s.startsWith('SELECT item_id, category FROM member_cosmetics WHERE member_id = ? AND equipped = 1')) {
        const mid = Number(params[0]);
        return state.member_cosmetics
          .filter((x) => x.member_id === mid && Number(x.equipped) === 1)
          .map((x) => ({ item_id: x.item_id, category: x.category }));
      }
      if (s.startsWith('SELECT reference_key FROM member_wallet_transactions WHERE member_id = ?')) {
        const mid = Number(params[0]);
        const refs = new Set(params.slice(1));
        return state.member_wallet_transactions
          .filter((x) => x.member_id === mid && refs.has(x.reference_key))
          .map((x) => ({ reference_key: x.reference_key }));
      }
      return [];
    },
    async qRun(sql, ...params) {
      const s = norm(sql);
      state.queries.push(s);
      if (s.startsWith('UPDATE member_users SET home_star_slug = ?, updated_at = ? WHERE id = ?')) {
        const u = state.member_users.find((x) => x.id === Number(params[2]));
        if (u) {
          u.home_star_slug = params[0];
          u.updated_at = params[1];
          return { rowCount: 1 };
        }
        return { rowCount: 0 };
      }
      if (s.startsWith('INSERT INTO member_wallets')) {
        const mid = Number(params[0]);
        if (!state.member_wallets.has(mid)) {
          state.member_wallets.set(mid, { member_id: mid, balance: 0, total_earned: 0, total_spent: 0, updated_at: params[1] });
          return { rowCount: 1 };
        }
        return { rowCount: 0 };
      }
      if (s.startsWith('UPDATE member_wallets SET balance = ?, total_earned = total_earned + ?')) {
        const w = state.member_wallets.get(Number(params[3]));
        if (w) {
          w.balance = params[0];
          w.total_earned += params[1];
          w.updated_at = params[2];
        }
        return { rowCount: 1 };
      }
      if (s.startsWith('UPDATE member_wallets SET balance = ?, total_spent = total_spent + ?')) {
        const w = state.member_wallets.get(Number(params[3]));
        if (w) {
          w.balance = params[0];
          w.total_spent += params[1];
          w.updated_at = params[2];
        }
        return { rowCount: 1 };
      }
      if (s.startsWith('INSERT INTO member_wallet_transactions')) {
        state.member_wallet_transactions.push({
          member_id: Number(params[0]),
          delta: params[1],
          balance_after: params[2],
          kind: params[3],
          title: params[4],
          reference_key: params[5],
          created_at: params[6],
        });
        return { rowCount: 1 };
      }
      if (s.startsWith('INSERT INTO member_cosmetics')) {
        const mid = Number(params[0]);
        const itemId = String(params[1]);
        const isFixedBadge = s.includes("'badge', 0, ?");
        const category = isFixedBadge ? 'badge' : String(params[2]);
        const createdAt = isFixedBadge ? params[2] : params[3];
        const exists = state.member_cosmetics.some((x) => x.member_id === mid && x.item_id === itemId);
        if (exists) return { rowCount: 0 };
        state.cosmeticInserts += 1;
        if (state.inTxDepth > 0 && itemId.startsWith('badge-cert-')) {
          state.badgeInsertedInTx = true;
        }
        state.member_cosmetics.push({ member_id: mid, item_id: itemId, category, equipped: 0, created_at: createdAt });
        return { rowCount: 1 };
      }
      if (s.startsWith('UPDATE member_cosmetics SET equipped = 0 WHERE member_id = ? AND category = ?')) {
        const mid = Number(params[0]);
        const cat = params[1];
        for (const row of state.member_cosmetics) {
          if (row.member_id === mid && row.category === cat) row.equipped = 0;
        }
        return { rowCount: 1 };
      }
      if (s.startsWith('UPDATE member_cosmetics SET equipped = 1 WHERE member_id = ? AND item_id = ?')) {
        const mid = Number(params[0]);
        const itemId = params[1];
        for (const row of state.member_cosmetics) {
          if (row.member_id === mid && row.item_id === itemId) row.equipped = 1;
        }
        return { rowCount: 1 };
      }
      if (s.startsWith('UPDATE member_cosmetics SET equipped = 0 WHERE member_id = ? AND item_id = ?')) {
        const mid = Number(params[0]);
        const itemId = params[1];
        for (const row of state.member_cosmetics) {
          if (row.member_id === mid && row.item_id === itemId) row.equipped = 0;
        }
        return { rowCount: 1 };
      }
      if (s.startsWith("UPDATE member_exam_attempts SET status = 'completed'")) {
        const row = state.member_exam_attempts.find((x) => x.id === params[5] && x.member_id === Number(params[6]));
        if (row) {
          row.status = 'completed';
          row.score = params[0];
          row.correct_count = params[1];
          row.reward = params[2];
          row.result_json = params[3];
          row.completed_at = params[4];
        }
        return { rowCount: 1 };
      }
      return { rowCount: 0 };
    },
  };
  return db;
}

async function startFixture(t) {
  const prevCacheMs = process.env.NNCM_SESSION_CACHE_MS;
  const prevExamPw = process.env.NNCM_EXAM_BETA_PASSWORD;
  process.env.NNCM_SESSION_CACHE_MS = '5000';
  process.env.NNCM_EXAM_BETA_PASSWORD = 'test-beta-password';

  const dataDir = mkdtempSync(join(tmpdir(), 'nncm-resident-'));
  const db = createMemoryDb();
  const rl = makeRateLimiter();
  const broadcasted = [];
  const service = await createCosmosService({
    db,
    dataDir,
    log() {},
    checkRateLimit: rl.checkRateLimit,
    checkRateLimitInfo: rl.checkRateLimitInfo,
    getClientIp: () => '127.0.0.1',
    getLiveOverviewToday: () => [],
    invalidationBus: {
      notify(scope, key) { broadcasted.push({ scope, key }); },
      on() { return () => {}; },
    },
  });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const sendJson = (response, status, payload, extraHeaders = {}) => {
      const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
      response.end(body);
    };
    const handled = await service.handleRequest(req, res, url, url.pathname, sendJson);
    if (!handled && !res.writableEnded) sendJson(res, 404, { error: 'not found' });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const origin = `http://127.0.0.1:${port}`;

  t.after(async () => {
    service.close();
    await new Promise((resolve) => server.close(resolve));
    rmSync(dataDir, { recursive: true, force: true });
    if (prevCacheMs === undefined) delete process.env.NNCM_SESSION_CACHE_MS;
    else process.env.NNCM_SESSION_CACHE_MS = prevCacheMs;
    if (prevExamPw === undefined) delete process.env.NNCM_EXAM_BETA_PASSWORD;
    else process.env.NNCM_EXAM_BETA_PASSWORD = prevExamPw;
  });

  async function reqJson(pathname, { method = 'GET', token = '', body = undefined, originHeader = origin } = {}) {
    const headers = {};
    if (token) headers.cookie = `nn_member_sid=${token}`;
    if (method !== 'GET') {
      headers['content-type'] = 'application/json';
      if (originHeader !== null) headers.origin = originHeader;
    }
    const resp = await fetch(origin + pathname, {
      method,
      headers,
      body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
    });
    const text = await resp.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: resp.status, headers: resp.headers, json, text };
  }

  return { db, rl, service, origin, broadcasted, reqJson };
}

test('formatResidentNo and normalizeHomeStarSlug handle valid, empty, and invalid inputs', () => {
  assert.equal(formatResidentNo(1), 'NN-000001');
  assert.equal(formatResidentNo(42), 'NN-000042');
  assert.equal(formatResidentNo('123456'), 'NN-123456');
  assert.equal(formatResidentNo(1000000), 'NN-1000000');
  for (const bad of [0, -1, 1.5, NaN, Infinity, null, undefined, '', true, 'abc']) {
    assert.equal(formatResidentNo(bad), '', `expected empty string for ${String(bad)}`);
  }

  assert.equal(normalizeHomeStarSlug(''), '');
  assert.equal(normalizeHomeStarSlug('   '), '');
  assert.equal(normalizeHomeStarSlug(null), '');
  assert.equal(normalizeHomeStarSlug(undefined), '');
  for (const s of STAR_ROSTER) {
    assert.equal(normalizeHomeStarSlug(s.slug), s.slug);
    assert.equal(normalizeHomeStarSlug(`  ${s.slug.toUpperCase()}  `), s.slug);
  }
  assert.equal(normalizeHomeStarSlug('nonexistent-star'), null);
  assert.equal(normalizeHomeStarSlug('../etc/passwd'), null);
  assert.equal(normalizeHomeStarSlug(123), null);
  assert.equal(normalizeHomeStarSlug({ slug: 'dank1ng' }), null);
});

test('COSMETIC_CATALOG preserves 20 shop items and defines 5 exam badges', () => {
  const shopItems = COSMETIC_CATALOG.filter((x) => x.obtain_type === 'shop');
  const examBadges = COSMETIC_CATALOG.filter((x) => x.obtain_type === 'exam');
  assert.equal(shopItems.length, 20);
  assert.equal(examBadges.length, 5);
  assert.equal(COSMETIC_BY_ID.size, 25);

  for (const item of shopItems) {
    assert.equal(item.obtain_type, 'shop');
    assert.ok(item.price > 0);
  }
  const expectedExam = [
    ['calf', 'badge-cert-calf', '牛犊居民章'],
    ['satellite', 'badge-cert-satellite', '卫星通行章'],
    ['planet', 'badge-cert-planet', '行星通行章'],
    ['star', 'badge-cert-star', '恒星通行章'],
    ['graduate', 'badge-cert-graduate', '牛大研究生章'],
  ];
  for (const [level, id, name] of expectedExam) {
    const item = EXAM_BADGE_BY_LEVEL.get(level);
    assert.ok(item, `missing exam badge for ${level}`);
    assert.equal(item.id, id);
    assert.equal(item.name, name);
    assert.equal(item.category, 'badge');
    assert.equal(item.obtain_type, 'exam');
    assert.equal(item.price, 0);
    assert.equal(COSMETIC_BY_ID.get(id), item);
  }

  const summary = buildResidentCardSummary({
    member: { id: 7, username: 'tester', display_name: '测试居民', huya_uid: '999', huya_nick: '虎牙名', home_star_slug: 'dank1ng' },
    passedLevels: ['calf', 'star', 'planet'],
    ownedBadges: [{ item_id: 'badge-cert-star', equipped: 1 }],
    equippedCosmetics: [{ item_id: 'badge-cert-star', category: 'badge' }],
  });
  assert.equal(summary.resident_no, 'NN-000007');
  assert.equal(summary.highest_level, 'star');
  assert.equal(summary.highest_certificate, '牛牛宇宙恒星通行证');
  assert.equal(summary.home_star.slug, 'dank1ng');
  assert.equal(summary.badges.length, 1);
  assert.equal(summary.badges[0].id, 'badge-cert-star');
  assert.equal(summary.badges[0].equipped, true);
  assert.equal(summary.equipped.length, 1);
});

test('POST /api/member/shop/redeem rejects exam badges without deducting coins', async (t) => {
  const { db, reqJson } = await startFixture(t);
  const aliceToken = 'mem_tok_alice_00000000000000000001';
  const beforeBalance = db.state.member_wallets.get(101).balance;

  for (const badgeId of ['badge-cert-calf', 'badge-cert-graduate']) {
    const res = await reqJson('/api/member/shop/redeem', {
      method: 'POST',
      token: aliceToken,
      body: { item_id: badgeId },
    });
    assert.equal(res.status, 400);
    assert.match(res.json.error, /居民认证考试解锁/);
  }

  assert.equal(db.state.member_wallets.get(101).balance, beforeBalance);
  assert.equal(db.state.member_wallet_transactions.length, 0);
  assert.equal(db.state.member_cosmetics.length, 0);
});

test('GET /api/member/resident-profile requires auth, idempotently syncs passed exam badges, and GET /api/member/shop syncs too', async (t) => {
  const { db, reqJson } = await startFixture(t);
  const guest = await reqJson('/api/member/resident-profile');
  assert.equal(guest.status, 401);
  assert.match(guest.headers.get('cache-control') || '', /no-store/);

  const aliceToken = 'mem_tok_alice_00000000000000000001';
  const first = await reqJson('/api/member/resident-profile', { token: aliceToken });
  assert.equal(first.status, 200);
  assert.match(first.headers.get('cache-control') || '', /no-store/);
  assert.equal(first.json.ok, true);
  assert.equal(first.json.profile.resident_no, 'NN-000101');
  assert.equal(first.json.profile.highest_level, 'planet');
  assert.equal(first.json.profile.highest_certificate, '牛牛宇宙行星通行证');
  assert.deepEqual(first.json.profile.badges.map((b) => b.id).sort(), ['badge-cert-calf', 'badge-cert-planet']);
  assert.equal(first.json.stars.length, STAR_ROSTER.length);
  const insertsAfterFirst = db.state.cosmeticInserts;
  assert.equal(insertsAfterFirst, 2);

  // Calling again must be idempotent with zero duplicate rows/inserts
  const second = await reqJson('/api/member/resident-profile', { token: aliceToken });
  assert.equal(second.status, 200);
  assert.equal(db.state.cosmeticInserts, insertsAfterFirst);
  assert.equal(db.state.member_cosmetics.filter((x) => x.member_id === 101).length, 2);

  // Bob has a pre-existing passed satellite attempt; GET /api/member/shop auto-syncs it
  const bobToken = 'mem_tok_bob_0000000000000000000002';
  const shopRes = await reqJson('/api/member/shop', { token: bobToken });
  assert.equal(shopRes.status, 200);
  assert.equal(shopRes.json.catalog.length, 20);
  assert.equal(shopRes.json.exam_badges.length, 5);
  const satBadge = shopRes.json.exam_badges.find((b) => b.id === 'badge-cert-satellite');
  assert.equal(satBadge.owned, true);
  assert.ok(shopRes.json.inventory.some((x) => x.item_id === 'badge-cert-satellite' && x.item?.name === '卫星通行章'));
});

test('POST /api/member/resident-profile enforces security boundaries, evicts sessionCache immediately, and GET /api/member/me skips exam table', async (t) => {
  const { db, broadcasted, reqJson } = await startFixture(t);
  const aliceToken = 'mem_tok_alice_00000000000000000001';

  // Cross-origin rejected with 403
  const crossOrigin = await reqJson('/api/member/resident-profile', {
    method: 'POST',
    token: aliceToken,
    body: { home_star_slug: 'dank1ng' },
    originHeader: 'https://evil.example',
  });
  assert.equal(crossOrigin.status, 403);

  // Guest rejected with 401
  const guestPost = await reqJson('/api/member/resident-profile', {
    method: 'POST',
    body: { home_star_slug: 'dank1ng' },
  });
  assert.equal(guestPost.status, 401);

  // Invalid home_star_slug rejected with 400
  const invalidStar = await reqJson('/api/member/resident-profile', {
    method: 'POST',
    token: aliceToken,
    body: { home_star_slug: 'mars-unknown' },
  });
  assert.equal(invalidStar.status, 400);

  // Oversized body (>2048 bytes) rejected with 413
  const hugeBody = JSON.stringify({ home_star_slug: 'dank1ng', pad: 'x'.repeat(2100) });
  const tooLarge = await reqJson('/api/member/resident-profile', {
    method: 'POST',
    token: aliceToken,
    body: hugeBody,
  });
  assert.equal(tooLarge.status, 413);

  // Prime 5000ms sessionCache with GET /api/member/me and verify zero member_exam_attempts query
  db.clearQueries();
  const meBefore = await reqJson('/api/member/me', { token: aliceToken });
  assert.equal(meBefore.status, 200);
  assert.equal(meBefore.json.member.resident_no, 'NN-000101');
  assert.equal(meBefore.json.member.home_star_slug, '');
  assert.equal(
    db.state.queries.some((q) => q.includes('member_exam_attempts')),
    false,
    'GET /api/member/me must not query member_exam_attempts'
  );

  // Save valid home star slug and verify immediate GET /api/member/me reflects it (no 5s stale read)
  broadcasted.length = 0;
  const saveRes = await reqJson('/api/member/resident-profile', {
    method: 'POST',
    token: aliceToken,
    body: { home_star_slug: 'dank1ng' },
  });
  assert.equal(saveRes.status, 200);
  assert.equal(saveRes.json.ok, true);
  assert.equal(saveRes.json.resident_no, 'NN-000101');
  assert.equal(saveRes.json.home_star_slug, 'dank1ng');
  assert.equal(saveRes.json.profile.home_star.slug, 'dank1ng');
  assert.ok(broadcasted.some((b) => b.scope === 'session' && b.key === 'm:u:101'));

  db.clearQueries();
  const meAfter = await reqJson('/api/member/me', { token: aliceToken });
  assert.equal(meAfter.status, 200);
  assert.equal(meAfter.json.member.home_star_slug, 'dank1ng');
  assert.equal(
    db.state.queries.some((q) => q.includes('member_exam_attempts')),
    false,
    'GET /api/member/me must not query member_exam_attempts after update'
  );

  // Clearing home star with empty string succeeds and reflects immediately
  const clearRes = await reqJson('/api/member/resident-profile', {
    method: 'POST',
    token: aliceToken,
    body: { home_star_slug: '' },
  });
  assert.equal(clearRes.status, 200);
  assert.equal(clearRes.json.home_star_slug, '');
  assert.equal(clearRes.json.profile.home_star, null);
  const meCleared = await reqJson('/api/member/me', { token: aliceToken });
  assert.equal(meCleared.json.member.home_star_slug, '');
});

test('POST /api/member/exam/submit grants exam badge inside tx and POST /api/member/shop/equip equips it', async (t) => {
  const { db, reqJson } = await startFixture(t);
  const carolToken = 'mem_tok_carol_00000000000000000003';

  // Equipping an unowned exam badge fails with 404
  const unownedEquip = await reqJson('/api/member/shop/equip', {
    method: 'POST',
    token: carolToken,
    body: { item_id: 'badge-cert-star', equipped: true },
  });
  assert.equal(unownedEquip.status, 404);

  // Submit passing answers for Carol's pending calf exam
  const answers = {};
  for (let i = 1; i <= 10; i++) answers[`v4-calf-test-${i}`] = 'A';
  const submitRes = await reqJson('/api/member/exam/submit', {
    method: 'POST',
    token: carolToken,
    body: {
      attempt_id: '44444444-4444-4444-8444-444444444444',
      password: 'test-beta-password',
      answers,
    },
  });
  assert.equal(submitRes.status, 200);
  assert.equal(submitRes.json.ok, true);
  assert.equal(submitRes.json.result.passed, true);
  assert.deepEqual(submitRes.json.result.unlocked_badge, {
    id: 'badge-cert-calf',
    name: '牛犊居民章',
    subtitle: '通过初级牛犊认证解锁',
    icon: '✦',
    rarity: '普通',
  });
  assert.equal(db.state.badgeInsertedInTx, true);

  // Equip the newly granted exam badge via existing endpoint
  const equipRes = await reqJson('/api/member/shop/equip', {
    method: 'POST',
    token: carolToken,
    body: { item_id: 'badge-cert-calf', equipped: true },
  });
  assert.equal(equipRes.status, 200);
  assert.equal(equipRes.json.ok, true);
  assert.equal(equipRes.json.item_id, 'badge-cert-calf');

  // Verify equipped exam badge surfaces in GET /api/member/me
  const meRes = await reqJson('/api/member/me', { token: carolToken });
  assert.equal(meRes.status, 200);
  assert.ok(meRes.json.member.cosmetics.some((c) => c.item_id === 'badge-cert-calf' && c.category === 'badge'));
});

test('modified backend and frontend scripts pass Node syntax checks', () => {
  const files = [
    fileURLToPath(new URL('../db.mjs', import.meta.url)),
    fileURLToPath(new URL('../cosmos.mjs', import.meta.url)),
    fileURLToPath(new URL('../public/assets/app.js', import.meta.url)),
    fileURLToPath(new URL('../public/assets/wallet.js', import.meta.url)),
  ];
  for (const file of files) {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  }
});
