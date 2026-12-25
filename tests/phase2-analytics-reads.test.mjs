import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

import {
  attributeGifts,
  buildConsumersBase,
  loadLotteryCatalog,
  sliceConsumersBase,
} from '../spending.mjs';
import { createCosmosService } from '../cosmos.mjs';
import { isVerificationChat } from '../rollup.mjs';

const serverSrc = fs.readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');

function extractSlice(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  assert.ok(start >= 0, `missing start marker: ${startMarker}`);
  const end = src.indexOf(endMarker, start);
  assert.ok(end > start, `missing end marker: ${endMarker}`);
  return src.slice(start, end);
}

// ============================================================================
// 1. spending.mjs: catalog TTL, nested-Map attribution, O(pageSize) slicing
// ============================================================================

test('spending: loadLotteryCatalog caches catalog for 60s without repeat fs.statSync', (t) => {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-p2-cat-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const catPath = path.join(dir, 'catalog.json');
  fs.writeFileSync(catPath, JSON.stringify({
    attribution_window_ms: 5000,
    auto_pair_window_ms: 1500,
    direct_whitelist_ids: [101],
    activities: [
      { id: 'box1', name: '盲盒测试', ticket_ids: [2001], exclusive_prize_ids: [2002], companion_prize_ids: [2003] },
    ],
  }));

  let statCalls = 0;
  const origStatSync = fs.statSync;
  fs.statSync = (...args) => {
    if (args[0] === catPath) statCalls += 1;
    return origStatSync.apply(fs, args);
  };
  t.after(() => { fs.statSync = origStatSync; });

  const c1 = loadLotteryCatalog(catPath);
  for (let i = 0; i < 49; i++) {
    const ci = loadLotteryCatalog(catPath);
    assert.strictEqual(ci, c1);
  }
  assert.equal(statCalls, 1, 'fs.statSync must run once within 60s TTL');
});

test('spending: attributeGifts nested-Map preserves ticket/prize/companion/auto-ticket semantics', (t) => {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-p2-attr-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const catPath = path.join(dir, 'catalog.json');
  fs.writeFileSync(catPath, JSON.stringify({
    attribution_window_ms: 5000,
    auto_pair_window_ms: 1500,
    direct_whitelist_ids: [100],
    activities: [
      { id: 'actA', name: '活动A', ticket_ids: [5001], exclusive_prize_ids: [5002], companion_prize_ids: [5003] },
    ],
  }));

  const baseTs = 1710000000000;
  const rows = [
    // Known ticket + companion prize within 1s (same room, same uid) -> ticket + prize
    { id: 1, ts: baseTs, room_id: '10188', uid: 'u1', item_id: 5001, item_name: '门票A', count: 1, amount_fen: 10000, pay_id: 'p1' },
    { id: 2, ts: baseTs + 800, room_id: '10188', uid: 'u1', item_id: 5003, item_name: '伴生奖A', count: 1, amount_fen: 15000, pay_id: 'p2' },
    // Companion prize in a DIFFERENT room -> must NOT match room 10188 ticket -> direct
    { id: 3, ts: baseTs + 900, room_id: '116864', uid: 'u1', item_id: 5003, item_name: '伴生奖A', count: 1, amount_fen: 2000, pay_id: 'p3' },
    // Auto-discovered ticket via server prize pay_id[14..16] === '00'
    { id: 4, ts: baseTs + 20000, room_id: '10188', uid: 'u2', item_id: 9001, item_name: '新盲盒券', count: 1, amount_fen: 5000, pay_id: '1234567890123499' },
    { id: 5, ts: baseTs + 20600, room_id: '10188', uid: 'u2', item_id: 9002, item_name: '新盲盒大奖', count: 1, amount_fen: 30000, pay_id: '1234567890123400' },
  ];

  const out = attributeGifts(rows, catPath);
  assert.equal(out[0].kind, 'ticket');
  assert.equal(out[0].spendFen, 10000);
  assert.equal(out[0].outputFen, 0);
  assert.equal(out[1].kind, 'prize');
  assert.equal(out[1].spendFen, 0);
  assert.equal(out[1].outputFen, 15000);
  assert.equal(out[2].kind, 'direct');
  assert.equal(out[2].spendFen, 2000);
  assert.equal(out[2].outputFen, 2000);
  assert.equal(out[3].kind, 'ticket');
  assert.equal(out[3].activityId, 'auto:9001');
  assert.equal(out[4].kind, 'prize');
  assert.equal(out[4].activityId, 'auto:9001');
  assert.equal(out[4].outputFen, 30000);
});

test('spending: sliceConsumersBase pre-sorted O(pageSize) matches reference across all sorts, pagination, hiddenUids, privacy, and search', (t) => {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-p2-slice-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const catPath = path.join(dir, 'catalog.json');
  fs.writeFileSync(catPath, JSON.stringify({
    attribution_window_ms: 5000,
    auto_pair_window_ms: 1500,
    direct_whitelist_ids: [100],
    activities: [
      { id: 'box', name: '盲盒', ticket_ids: [7001], exclusive_prize_ids: [7002], companion_prize_ids: [] },
    ],
  }));

  // Deterministic synthetic dataset with ties, positive/negative pnl, small/large ticket ROI, multiple rooms
  const giftRows = [];
  let gid = 1;
  const baseTs = 1710000000000;
  for (let i = 1; i <= 120; i++) {
    const uid = String(100000 + i);
    const nick = i % 5 === 0 ? `AlphaHero${i}` : `WaterFriend${i}`;
    const rid = i % 2 === 0 ? '10188' : '116864';
    // Direct gift
    giftRows.push({
      id: gid++, ts: baseTs + i * 1000, room_id: rid, uid, nick, avatar: '',
      item_id: 100, item_name: '荧光棒', count: (i % 7) + 1, amount_fen: ((i * 37) % 900 + 100) * 100, pay_id: '',
    });
    if (i % 3 !== 0) {
      // Ticket + prize for varied pnl & ROI tiers (both <50 yuan and >=50 yuan)
      const ticketFen = i % 4 === 0 ? 1000 : ((i % 10) + 1) * 5000;
      const prizeFen = i % 2 === 0 ? Math.round(ticketFen * (1.8 - (i % 5) * 0.2)) : Math.round(ticketFen * 0.4);
      giftRows.push({
        id: gid++, ts: baseTs + i * 1000 + 100, room_id: rid, uid, nick, avatar: '',
        item_id: 7001, item_name: '盲盒券', count: 1, amount_fen: ticketFen, pay_id: '',
      });
      giftRows.push({
        id: gid++, ts: baseTs + i * 1000 + 200, room_id: rid, uid, nick, avatar: '',
        item_id: 7002, item_name: '盲盒奖', count: 1, amount_fen: prizeFen, pay_id: '',
      });
    }
  }

  const base = buildConsumersBase(giftRows, { catalogPath: catPath });
  // Build a legacy-shaped base (without sortedBy / _uidSet / _luckiestRaw) to force fallback path as reference oracle
  const legacyBase = {
    list: base.list,
    summary: base.summary,
    catalog_activities: base.catalog_activities,
  };

  const privacyMap = new Map([
    ['100005', { leaderboard_visibility: 'public', profile_public: true }],
    ['100010', { leaderboard_visibility: 'public', profile_public: false }],
    ['100015', { leaderboard_visibility: 'masked', profile_public: true }],
    ['100020', { leaderboard_visibility: 'anonymous', profile_public: false }],
  ]);

  // Include the actual #1 luckiest & #1 unluckiest UIDs in hiddenUids to exercise the award recomputation fallback
  const hiddenWithAwards = new Set([
    base._luckiestRaw.uid,
    base._unluckiestRaw.uid,
    '100002',
    '100007',
  ]);

  const sortKeys = ['spend', 'output', 'profit', 'loss', 'roi_desc', 'roi_asc', 'count'];
  const scenarios = [
    { isSuperAdmin: true, canSeeRevenue: true, page: 1, pageSize: 20 },
    { isSuperAdmin: true, canSeeRevenue: true, page: 3, pageSize: 15, hiddenUids: hiddenWithAwards },
    { isSuperAdmin: false, canSeeRevenue: true, page: 1, pageSize: 25, hiddenUids: hiddenWithAwards, memberPrivacyMap: privacyMap, selfHuyaUid: '100005' },
    { isSuperAdmin: false, canSeeRevenue: false, page: 2, pageSize: 20, hiddenUids: hiddenWithAwards, memberPrivacyMap: privacyMap, selfHuyaUid: '100010' },
    { isSuperAdmin: false, canSeeRevenue: false, page: 99, pageSize: 30, memberPrivacyMap: privacyMap },
    { isSuperAdmin: true, canSeeRevenue: true, q: 'alphahero', page: 1, pageSize: 10 },
    { isSuperAdmin: false, canSeeRevenue: false, q: 'alphahero', page: 1, pageSize: 10, memberPrivacyMap: privacyMap, selfHuyaUid: '100005', hiddenUids: hiddenWithAwards },
  ];

  for (const sort of sortKeys) {
    for (const sc of scenarios) {
      const opts = { ...sc, sort };
      const fast = sliceConsumersBase(base, opts);
      const ref = sliceConsumersBase(legacyBase, opts);
      assert.deepEqual(fast, ref, `mismatch for sort=${sort}, scenario=${JSON.stringify({ ...sc, hiddenUids: sc.hiddenUids?.size || 0, memberPrivacyMap: Boolean(sc.memberPrivacyMap) })}`);
    }
  }
});

test('spending: sliceConsumersBase O(pageSize) microbenchmark over 10k spenders outperforms full clone+sort', (t) => {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-p2-bench-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const catPath = path.join(dir, 'catalog.json');
  fs.writeFileSync(catPath, JSON.stringify({ direct_whitelist_ids: [100], activities: [] }));

  const N = 10000;
  const rows = new Array(N);
  for (let i = 0; i < N; i++) {
    rows[i] = {
      id: i + 1,
      ts: 1710000000000 + i,
      room_id: '10188',
      uid: String(200000 + i),
      nick: `U${i}`,
      avatar: '',
      item_id: 100,
      item_name: '礼物',
      count: (i % 20) + 1,
      amount_fen: (((i * 7919) % 50000) + 100),
      pay_id: '',
    };
  }
  const base = buildConsumersBase(rows, { catalogPath: catPath });
  const legacyBase = { list: base.list, summary: base.summary, catalog_activities: base.catalog_activities };

  // Warmup
  for (let w = 0; w < 3; w++) {
    sliceConsumersBase(base, { isSuperAdmin: true, sort: 'spend', page: 1, pageSize: 50 });
    sliceConsumersBase(legacyBase, { isSuperAdmin: true, sort: 'spend', page: 1, pageSize: 50 });
  }

  const TRIALS = 15;
  const fastTimes = [];
  const legacyTimes = [];
  for (let r = 0; r < TRIALS; r++) {
    const t0 = performance.now();
    const fRes = sliceConsumersBase(base, { isSuperAdmin: true, sort: 'spend', page: 1, pageSize: 50 });
    fastTimes.push(performance.now() - t0);

    const t1 = performance.now();
    const lRes = sliceConsumersBase(legacyBase, { isSuperAdmin: true, sort: 'spend', page: 1, pageSize: 50 });
    legacyTimes.push(performance.now() - t1);

    assert.equal(fRes.items.length, 50);
    assert.equal(fRes.items[0].uid, lRes.items[0].uid);
  }
  fastTimes.sort((a, b) => a - b);
  legacyTimes.sort((a, b) => a - b);
  const fastMed = fastTimes[Math.floor(TRIALS / 2)];
  const legacyMed = legacyTimes[Math.floor(TRIALS / 2)];
  assert.ok(
    fastMed * 5 < legacyMed,
    `expected >=5x speedup on 10k spenders; fastMed=${fastMed.toFixed(3)}ms, legacyMed=${legacyMed.toFixed(3)}ms`
  );
});

// ============================================================================
// 2. cosmos.mjs: batched content/batch, O(1) site visit counters,
//    wall_notes batched cosmetics, fast huya/bind/verify
// ============================================================================

async function callCosmos(svc, { method = 'GET', path: reqPath, cookie = '', body = null, headers = {}, sameOrigin = true } = {}) {
  const url = new URL('http://localhost' + reqPath);
  const reqHeaders = { host: 'localhost', ...headers };
  if (cookie) reqHeaders.cookie = cookie;
  if (sameOrigin && method !== 'GET' && method !== 'HEAD') reqHeaders.origin = 'http://localhost';
  const payload = body != null ? Buffer.from(JSON.stringify(body), 'utf8') : null;
  if (payload) {
    reqHeaders['content-type'] = 'application/json';
    reqHeaders['content-length'] = String(payload.length);
  }
  const req = {
    method,
    headers: reqHeaders,
    on(ev, cb) {
      if (ev === 'data' && payload) cb(payload);
      if (ev === 'end') cb();
      return this;
    },
    destroy() {},
  };
  let status = 0;
  let respBody = null;
  const respHeaders = {};
  const res = {
    setHeader(k, v) { respHeaders[String(k).toLowerCase()] = v; },
    writeHead(code, h = {}) { status = code; Object.assign(respHeaders, h); },
    end(buf) {
      if (buf && respBody == null) {
        const s = Buffer.isBuffer(buf) ? buf.toString('utf8') : String(buf);
        try { respBody = JSON.parse(s); } catch { respBody = s; }
      }
    },
  };
  const handled = await svc.handleRequest(req, res, url, url.pathname, (_res, code, obj) => {
    status = code;
    if (typeof obj === 'string') {
      try { respBody = JSON.parse(obj); } catch { respBody = obj; }
    } else if (Buffer.isBuffer(obj)) {
      try { respBody = JSON.parse(obj.toString('utf8')); } catch { respBody = obj.toString('utf8'); }
    } else {
      respBody = obj;
    }
  });
  return { handled, status, body: respBody, headers: respHeaders };
}

test('cosmos: /api/admin/content/batch executes <= 10 SQL queries for 40 items and enforces Policy A RBAC', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-p2-batch-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  const now = Date.now();
  const state = {
    clips: Array.from({ length: 25 }, (_, i) => ({
      id: i + 1,
      star_slug: i < 20 ? 'qiaoqiao' : 'bangbang',
      bvid: `BV1TEST000${String(i + 1).padStart(2, '0')}`,
      status: 'approved',
      created_at: now - i * 1000,
    })),
    wall_notes: Array.from({ length: 20 }, (_, i) => ({
      id: 100 + i + 1,
      star_slug: 'qiaoqiao',
      status: 'approved',
      created_at: now - i * 1000,
    })),
    bili_blocked: [],
    audit_logs: [],
    admin_sessions: [
      { token: 'tok-super-0123456789abcdef', admin_id: 1, expires_at: now + 3600_000 },
      { token: 'tok-editor-0123456789abcdef', admin_id: 2, expires_at: now + 3600_000 },
    ],
    admin_users: [
      { id: 1, username: 'boss', display_name: '总站长', role: 'super_admin', allowed_stars: '["*"]', disabled: 0 },
      { id: 2, username: 'ed', display_name: '乔乔分管', role: 'editor', allowed_stars: '["qiaoqiao"]', disabled: 0 },
    ],
  };

  let sqlCount = 0;
  const sqlLog = [];
  const norm = (sql) => String(sql).replace(/\s+/g, ' ').trim();

  const makeExec = () => ({
    async qGet(sql, ...params) {
      const s = norm(sql);
      sqlCount += 1;
      sqlLog.push(s);
      if (s.includes('FROM admin_sessions s JOIN admin_users u')) {
        const sess = state.admin_sessions.find((x) => x.token === params[0]);
        if (!sess) return null;
        const u = state.admin_users.find((x) => x.id === sess.admin_id);
        return u ? { ...u, token: sess.token, expires_at: sess.expires_at } : null;
      }
      if (s === 'SELECT COUNT(*) AS c FROM star_profiles') return { c: 1 };
      if (s === 'SELECT COUNT(*) AS c FROM wall_notes') return { c: state.wall_notes.length };
      if (s === 'SELECT COUNT(*) AS c FROM admin_users') return { c: state.admin_users.length };
      if (s.startsWith('SELECT * FROM clips WHERE id = ?')) return state.clips.find((r) => r.id === Number(params[0])) || null;
      if (s.startsWith('SELECT * FROM wall_notes WHERE id = ?')) return state.wall_notes.find((r) => r.id === Number(params[0])) || null;
      return null;
    },
    async qAll(sql, ...params) {
      const s = norm(sql);
      sqlCount += 1;
      sqlLog.push(s);
      if (s.startsWith('SELECT * FROM clips WHERE id = ANY(?::bigint[])')) {
        const set = new Set(params[0].map(Number));
        return state.clips.filter((r) => set.has(r.id));
      }
      if (s.startsWith('SELECT * FROM wall_notes WHERE id = ANY(?::bigint[])')) {
        const set = new Set(params[0].map(Number));
        return state.wall_notes.filter((r) => set.has(r.id));
      }
      return [];
    },
    async qRun(sql, ...params) {
      const s = norm(sql);
      sqlCount += 1;
      sqlLog.push(s);
      if (s.startsWith("UPDATE clips SET status = 'rejected' WHERE id = ANY(?::bigint[])")) {
        const set = new Set(params[0].map(Number));
        for (const r of state.clips) if (set.has(r.id)) r.status = 'rejected';
      } else if (s.startsWith("UPDATE wall_notes SET status = 'rejected' WHERE id = ANY(?::bigint[])")) {
        const set = new Set(params[0].map(Number));
        for (const r of state.wall_notes) if (set.has(r.id)) r.status = 'rejected';
      } else if (s.startsWith('DELETE FROM clips WHERE id = ANY(?::bigint[])')) {
        const set = new Set(params[0].map(Number));
        state.clips = state.clips.filter((r) => !set.has(r.id));
      } else if (s.startsWith('INSERT INTO bili_blocked (star_slug, bvid, created_at) SELECT')) {
        const [ts, stars, bvids] = params;
        for (let i = 0; i < stars.length; i++) {
          if (!state.bili_blocked.some((b) => b.star_slug === stars[i] && b.bvid === bvids[i])) {
            state.bili_blocked.push({ star_slug: stars[i], bvid: bvids[i], created_at: ts });
          }
        }
      } else if (s.startsWith('INSERT INTO audit_logs')) {
        state.audit_logs.push({ action: params[2], target_id: params[4], detail: params[5] });
      }
      return { rowCount: 1 };
    },
  });

  const exec = makeExec();
  const db = {
    ...exec,
    async withTx(fn) { return fn(exec); },
  };

  const svc = await createCosmosService({
    db,
    dataDir,
    log() {},
    getLiveOverviewToday: async () => ({ generated_at: now, validUntil: now + 60000, rooms: [], totals: {} }),
    getLivePulse: async () => ({ chats: [], gifts: [] }),
    checkRateLimit: () => true,
    getClientIp: () => '10.0.0.1',
  });
  t.after(() => svc.close());

  // 1. 40 items (20 qiaoqiao clips + 20 qiaoqiao wall_notes) by editor -> succeeds in <= 10 SQL queries!
  const items40 = [
    ...Array.from({ length: 20 }, (_, i) => ({ type: 'clip', id: i + 1 })),
    ...Array.from({ length: 20 }, (_, i) => ({ type: 'wall', id: 100 + i + 1 })),
  ];
  sqlCount = 0;
  sqlLog.length = 0;
  const res40 = await callCosmos(svc, {
    method: 'POST',
    path: '/api/admin/content/batch',
    cookie: 'nn_admin_sid=tok-editor-0123456789abcdef',
    body: { action: 'takedown', items: items40 },
  });
  assert.equal(res40.status, 200);
  assert.deepEqual(res40.body, { ok: true, affected: 40 });
  // 1 session + 2 SELECTs + 2 UPDATEs + 1 bili_blocked unnest + 1 audit = 7 SQLs total!
  assert.ok(sqlCount <= 10, `expected <= 10 SQL queries for 40 items, got ${sqlCount}: ${sqlLog.join(' | ')}`);
  assert.equal(state.clips.filter((c) => c.id <= 20 && c.status === 'rejected').length, 20);
  assert.equal(state.wall_notes.filter((w) => w.status === 'rejected').length, 20);
  assert.equal(state.bili_blocked.length, 20);
  assert.equal(state.audit_logs.length, 1);
  assert.equal(state.audit_logs[0].action, 'batch:takedown');

  // 2. Editor cross-star batch (contains bangbang clip #21) -> 403 and ZERO mutations on #21
  const crossRes = await callCosmos(svc, {
    method: 'POST',
    path: '/api/admin/content/batch',
    cookie: 'nn_admin_sid=tok-editor-0123456789abcdef',
    body: { action: 'takedown', items: [{ type: 'clip', id: 1 }, { type: 'clip', id: 21 }] },
  });
  assert.equal(crossRes.status, 403);
  assert.equal(state.clips.find((c) => c.id === 21).status, 'approved');

  // 3. Editor delete -> 403
  const edDel = await callCosmos(svc, {
    method: 'POST',
    path: '/api/admin/content/batch',
    cookie: 'nn_admin_sid=tok-editor-0123456789abcdef',
    body: { action: 'delete', items: [{ type: 'clip', id: 1 }, { type: 'clip', id: 2 }] },
  });
  assert.equal(edDel.status, 403);

  // 4. Super admin batch delete on 5 bangbang clips -> 200 & removed
  const superDel = await callCosmos(svc, {
    method: 'POST',
    path: '/api/admin/content/batch',
    cookie: 'nn_admin_sid=tok-super-0123456789abcdef',
    body: { action: 'delete', items: [21, 22, 23, 24, 25].map((id) => ({ type: 'clip', id })) },
  });
  assert.equal(superDel.status, 200);
  assert.equal(superDel.body.affected, 5);
  assert.equal(state.clips.length, 20);
});

test('cosmos: getSiteVisitStats uses O(1) meta counters with lazy one-time seed and incremental recordSiteVisit updates', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-p2-visit-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  const meta = new Map();
  const visitors = new Map([
    ['v1', { visits: 3 }],
    ['v2', { visits: 7 }],
  ]);
  const daily = new Map();
  let visitorFullScans = 0;

  const db = {
    async qGet(sql, ...params) {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s === 'SELECT COUNT(*) AS c FROM star_profiles') return { c: 1 };
      if (s === 'SELECT COUNT(*) AS c FROM wall_notes') return { c: 1 };
      if (s === 'SELECT COUNT(*) AS c FROM admin_users') return { c: 1 };
      if (s.includes('FROM site_visitors') && s.includes('COUNT(*) AS uv')) {
        visitorFullScans += 1;
        let pv = 0;
        for (const v of visitors.values()) pv += v.visits;
        return { uv: visitors.size, pv };
      }
      if (s.startsWith('SELECT COUNT(*) AS uv FROM site_daily_visits')) {
        const daySet = daily.get(params[0]);
        return { uv: daySet ? daySet.size : 0 };
      }
      if (s.includes('INSERT INTO site_visitors')) {
        const hash = params[0];
        const existed = visitors.has(hash);
        if (existed) visitors.get(hash).visits += 1;
        else visitors.set(hash, { visits: 1 });
        return { is_new: !existed };
      }
      if (s.includes('INSERT INTO site_daily_visits')) {
        const [day, hash] = params;
        if (!daily.has(day)) daily.set(day, new Set());
        const existed = daily.get(day).has(hash);
        daily.get(day).add(hash);
        return { is_new_today: !existed };
      }
      return null;
    },
    async qAll(sql) {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s.includes("FROM meta WHERE key IN ('site_uv_total', 'site_pv_total')")) {
        const out = [];
        if (meta.has('site_uv_total')) out.push({ key: 'site_uv_total', value: meta.get('site_uv_total') });
        if (meta.has('site_pv_total')) out.push({ key: 'site_pv_total', value: meta.get('site_pv_total') });
        return out;
      }
      return [];
    },
    async qRun(sql, ...params) {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s.startsWith("INSERT INTO meta (key, value) VALUES ('site_uv_total', ?), ('site_pv_total', ?)")) {
        if (!meta.has('site_uv_total')) meta.set('site_uv_total', String(params[0]));
        if (!meta.has('site_pv_total')) meta.set('site_pv_total', String(params[1]));
      } else if (s.includes("WHERE key IN ('site_uv_total', 'site_pv_total')")) {
        meta.set('site_uv_total', String(Number(meta.get('site_uv_total') || 0) + 1));
        meta.set('site_pv_total', String(Number(meta.get('site_pv_total') || 0) + 1));
      } else if (s.includes("WHERE key = 'site_pv_total'")) {
        meta.set('site_pv_total', String(Number(meta.get('site_pv_total') || 0) + 1));
      }
      return { rowCount: 1 };
    },
  };

  const svc = await createCosmosService({
    db,
    dataDir,
    log() {},
    getLiveOverviewToday: async () => ({ generated_at: Date.now(), validUntil: Date.now() + 60000, rooms: [], totals: {} }),
    getLivePulse: async () => ({ chats: [], gifts: [] }),
    checkRateLimit: () => true,
    getClientIp: () => '198.51.100.10',
  });
  t.after(() => svc.close());

  // 1. Cold home call lazily seeds meta from site_visitors ONCE (uv=2, pv=10)
  const home1 = await callCosmos(svc, {
    method: 'GET',
    path: '/api/cosmos/home',
    headers: { 'user-agent': 'curl/8.0' }, // bot UA skips recordSiteVisit so we isolate seed read first
  });
  assert.equal(home1.status, 200);
  assert.equal(home1.body.site_stats.total_uv, 2);
  assert.equal(home1.body.site_stats.total_pv, 10);
  assert.equal(visitorFullScans, 1, 'initial seed should scan site_visitors exactly once');
  assert.equal(meta.get('site_uv_total'), '2');
  assert.equal(meta.get('site_pv_total'), '10');

  // 2. Real visitor -> increments meta counters atomically without rescanning site_visitors
  await svc.recordSiteVisit({ headers: { 'user-agent': 'Mozilla/5.0 VisitorA' } }, '198.51.100.21');
  assert.equal(meta.get('site_uv_total'), '3');
  assert.equal(meta.get('site_pv_total'), '11');
  assert.equal(visitorFullScans, 1, 'recordSiteVisit must not rescan site_visitors once seeded');

  // 3. Second distinct visitor -> uv=4, pv=12, still 1 scan total
  await svc.recordSiteVisit({ headers: { 'user-agent': 'Mozilla/5.0 VisitorB' } }, '198.51.100.22');
  assert.equal(meta.get('site_uv_total'), '4');
  assert.equal(meta.get('site_pv_total'), '12');
  assert.equal(visitorFullScans, 1);
});

test('cosmos: wall_notes eliminates correlated cosmetics subqueries and batch-loads equipped cosmetics with strict privacy enforcement', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-p2-wall-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  const now = Date.now();
  const starProfile = {
    slug: 'qiaoqiao',
    room_id: '31461014',
    name: '乔乔',
    badge_name: '乔',
    is_core: 0,
    orbit_tier: 1,
    orbit_angle: 30,
    theme_key: 'qiaoqiao',
    accent_color: '#FF6A1A',
    bio: '',
    tags_json: '[]',
    modules_json: '[]',
    schedule_json: 'null',
    notices_json: 'null',
  };
  const wallNotes = [
    // Eligible: verified + public + profile_public + non-hidden
    { id: 1, star_slug: 'qiaoqiao', nick: 'PublicFan', content: '加油1', pinned: 1, likes: 5, member_verified: 1, created_at: now - 1000, member_id: 10 },
    // Ineligible: unverified note
    { id: 2, star_slug: 'qiaoqiao', nick: 'UnverifiedFan', content: '加油2', pinned: 0, likes: 1, member_verified: 0, created_at: now - 2000, member_id: 10 },
    // Ineligible: masked visibility
    { id: 3, star_slug: 'qiaoqiao', nick: 'MaskedFan', content: '加油3', pinned: 0, likes: 2, member_verified: 1, created_at: now - 3000, member_id: 11 },
    // Ineligible: hidden UID
    { id: 4, star_slug: 'qiaoqiao', nick: 'HiddenFan', content: '加油4', pinned: 0, likes: 3, member_verified: 1, created_at: now - 4000, member_id: 12 },
    // Guest note (member_id = 0)
    { id: 5, star_slug: 'qiaoqiao', nick: 'GuestFan', content: '加油5', pinned: 0, likes: 0, member_verified: 0, created_at: now - 5000, member_id: 0 },
  ];

  const wallSqls = [];
  const batchCosmeticCalls = [];

  const db = {
    async qGet(sql, ...params) {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s === 'SELECT COUNT(*) AS c FROM star_profiles') return { c: 1 };
      if (s === 'SELECT COUNT(*) AS c FROM wall_notes') return { c: wallNotes.length };
      if (s === 'SELECT COUNT(*) AS c FROM admin_users') return { c: 1 };
      if (s === 'SELECT * FROM star_profiles WHERE slug = ?') return params[0] === 'qiaoqiao' ? starProfile : null;
      if (s === "SELECT COUNT(*) AS c FROM clips WHERE status = 'approved'") return { c: 0 };
      return null;
    },
    async qAll(sql, ...params) {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s.includes('FROM wall_notes')) {
        wallSqls.push(s);
        return wallNotes.map((r) => ({ ...r }));
      }
      if (s.includes('FROM star_profiles')) return [starProfile];
      if (s.includes('FROM member_users') && s.includes('WHERE huya_uid IS NOT NULL AND disabled = 0')) {
        return [
          { id: 10, username: 'pub', display_name: 'PublicFan', huya_uid: '80010', huya_nick: 'PublicFan', huya_avatar: '', leaderboard_visibility: 'public', profile_public: 1, cosmetics: [] },
          { id: 11, username: 'msk', display_name: 'MaskedFan', huya_uid: '80011', huya_nick: 'MaskedFan', huya_avatar: '', leaderboard_visibility: 'masked', profile_public: 1, cosmetics: [] },
          { id: 12, username: 'hid', display_name: 'HiddenFan', huya_uid: '80012', huya_nick: 'HiddenFan', huya_avatar: '', leaderboard_visibility: 'public', profile_public: 1, cosmetics: [] },
        ];
      }
      if (s === 'SELECT uid FROM hidden_uids') {
        return [{ uid: '80012' }];
      }
      if (s.includes('FROM member_cosmetics WHERE member_id = ANY(?::bigint[]) AND equipped = 1')) {
        batchCosmeticCalls.push([...params[0]]);
        const ids = new Set(params[0].map(Number));
        const rows = [];
        if (ids.has(10)) rows.push({ member_id: 10, item_id: 'frame-bull-crown', category: 'frame' });
        if (ids.has(11)) rows.push({ member_id: 11, item_id: 'nick-aurora', category: 'nickname' });
        if (ids.has(12)) rows.push({ member_id: 12, item_id: 'nick-aurora', category: 'nickname' });
        return rows;
      }
      return [];
    },
    async qRun() { return { rowCount: 1 }; },
  };

  const svc = await createCosmosService({
    db,
    dataDir,
    log() {},
    getLiveOverviewToday: async () => ({ generated_at: now, validUntil: now + 60000, rooms: [], totals: {} }),
    getLivePulse: async () => ({ chats: [], gifts: [] }),
    checkRateLimit: () => true,
    getClientIp: () => '127.0.0.1',
  });
  t.after(() => svc.close());

  const home = await callCosmos(svc, { method: 'GET', path: '/api/cosmos/home' });
  assert.equal(home.status, 200);
  const star = await callCosmos(svc, { method: 'GET', path: '/api/cosmos/star/qiaoqiao' });
  assert.equal(star.status, 200);

  // Assert zero correlated member_cosmetics subqueries in wall_notes SQL
  assert.ok(wallSqls.length >= 2);
  for (const s of wallSqls) {
    assert.equal(s.includes('member_cosmetics'), false, `wall_notes SQL must not contain correlated member_cosmetics subquery: ${s}`);
  }
  // Assert batched query was called once per page with ONLY eligible member_id [10]
  assert.equal(batchCosmeticCalls.length, 2);
  assert.deepEqual(batchCosmeticCalls[0], [10]);
  assert.deepEqual(batchCosmeticCalls[1], [10]);

  for (const list of [home.body.highlights.notes, star.body.notes]) {
    const byId = new Map(list.map((n) => [n.id, n]));
    assert.deepEqual(byId.get(1).cosmetics, [{ item_id: 'frame-bull-crown', category: 'frame' }]);
    assert.deepEqual(byId.get(2).cosmetics, []);
    assert.deepEqual(byId.get(3).cosmetics, []);
    assert.deepEqual(byId.get(4).cosmetics, []);
    assert.deepEqual(byId.get(5).cosmetics, []);
    for (const n of list) {
      assert.equal('member_id' in n, false, 'internal member_id must not leak in public wall notes');
    }
  }
});

test('cosmos: huya/bind/verify hits is_verify = 1 index first and falls back only when bare phrase unmatched', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-p2-verify-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  const now = Date.now();
  let mode = 'indexed_hit'; // 'indexed_hit' | 'fallback_hit'
  const chatQueries = [];

  const memberRow = {
    id: 7,
    username: 'fan7',
    display_name: 'Fan7',
    huya_uid: null,
    huya_nick: '',
    huya_avatar: '',
    bound_at: 0,
    leaderboard_visibility: 'anonymous',
    profile_public: 0,
    disabled: 0,
    created_at: now - 10000,
    last_login_at: now,
  };

  const exec = {
    async qGet(sql, ...params) {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s === 'SELECT COUNT(*) AS c FROM star_profiles') return { c: 1 };
      if (s === 'SELECT COUNT(*) AS c FROM wall_notes') return { c: 1 };
      if (s === 'SELECT COUNT(*) AS c FROM admin_users') return { c: 1 };
      if (s.includes('FROM member_sessions s JOIN member_users u')) {
        return { ...memberRow, token: params[0], expires_at: now + 3600_000 };
      }
      if (s.includes('FROM member_huya_codes')) {
        return { id: 55, code: '清风明月星河', created_at: now - 5000, expires_at: now + 60000 };
      }
      if (s.includes('FROM chats c') && s.includes('c.content ~ ?')) {
        chatQueries.push(s);
        if (s.includes('c.is_verify = 1')) {
          return mode === 'indexed_hit' ? { uid: '998877', nick: '清风大哥', avatar: '' } : null;
        }
        return mode === 'fallback_hit' ? { uid: '998878', nick: '无前缀水友', avatar: '' } : null;
      }
      if (s.startsWith('UPDATE member_huya_codes SET used_at = ?')) return { id: 55 };
      if (s.startsWith('UPDATE member_users SET huya_uid = ?')) {
        return { ...memberRow, huya_uid: params[0], huya_nick: params[1], bound_at: params[3] };
      }
      return null;
    },
    async qAll() { return []; },
    async qRun() { return { rowCount: 1 }; },
  };
  const db = { ...exec, async withTx(fn) { return fn(exec); } };

  const svc = await createCosmosService({
    db,
    dataDir,
    log() {},
    getLiveOverviewToday: async () => ({ generated_at: now, validUntil: now + 60000, rooms: [], totals: {} }),
    getLivePulse: async () => ({ chats: [], gifts: [] }),
    checkRateLimit: () => true,
    getClientIp: () => '10.0.0.2',
  });
  t.after(() => svc.close());

  assert.equal(isVerificationChat('牛牛暗号 清风明月星河'), true);
  assert.equal(isVerificationChat('清风明月星河'), false);

  // Case 1: indexed hit -> only 1 query with c.is_verify = 1
  mode = 'indexed_hit';
  chatQueries.length = 0;
  const r1 = await callCosmos(svc, { method: 'POST', path: '/api/member/huya/bind/verify', cookie: 'nn_member_sid=member-tok-1-0123456789abcdef', body: {} });
  assert.equal(r1.status, 200);
  assert.equal(r1.body.status, 'bound');
  assert.equal(r1.body.member.huya_uid, '998877');
  assert.equal(chatQueries.length, 1);
  assert.ok(chatQueries[0].includes('c.is_verify = 1'));

  // Case 2: user omitted "牛牛暗号" prefix -> 1st query checks is_verify=1 (miss), 2nd falls back to unindexed scan
  mode = 'fallback_hit';
  chatQueries.length = 0;
  const r2 = await callCosmos(svc, { method: 'POST', path: '/api/member/huya/bind/verify', cookie: 'nn_member_sid=member-tok-2-0123456789abcdef', body: {} });
  assert.equal(r2.status, 200);
  assert.equal(r2.body.status, 'bound');
  assert.equal(r2.body.member.huya_uid, '998878');
  assert.equal(chatQueries.length, 2);
  assert.ok(chatQueries[0].includes('c.is_verify = 1'));
  assert.equal(chatQueries[1].includes('c.is_verify = 1'), false);
});

// ============================================================================
// 3. server.mjs: multi-day rollups, sliding_window_snapshots, buildHealth O(1),
//    deduplicated attributeGifts, buildTrend & buildHighlights rollups,
//    buildUserDetail (ts, id) cursor
// ============================================================================

function loadServerAnalyticsSandbox(overrides = {}) {
  const SH_OFFSET_MS = 8 * 3600 * 1000;
  const HOUR_MS = 3600 * 1000;
  const DAY_MS = 24 * HOUR_MS;
  const pad2 = (n) => String(n).padStart(2, '0');
  const startOfDay = (ts) => {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const shYmd = (tsMs) => {
    const d = new Date(tsMs + SH_OFFSET_MS);
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  };
  const shDayStartMs = (ymd) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
    if (!m) return 0;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - SH_OFFSET_MS;
  };

  const analyticsSlice = extractSlice(
    serverSrc,
    'function summarizeAttributedByRoom(',
    'function computeTotals('
  );
  const trendSlice = extractSlice(
    serverSrc,
    'async function buildTrend(',
    'function activityLabelFor('
  );
  const healthSlice = extractSlice(
    serverSrc,
    'async function getApproxUsersCount(',
    '// ---------- 全站头像同源缓存代理'
  );
  const highlightsSlice = extractSlice(
    serverSrc,
    'function computeMedian(',
    'async function buildHighlightReplay('
  );

  let attrCalls = 0;
  const wrappedAttributeGifts = (rows) => {
    attrCalls += 1;
    return attributeGifts(rows);
  };

  const ctx = {
    HOUR_MS,
    DAY_MS,
    VERIFY_SQL_NOT: 'is_verify = 0',
    num: (v) => (v == null ? 0 : Number(v) || 0),
    round1: (n) => Math.round((Number(n) || 0) * 10) / 10,
    round2: (n) => Math.round((Number(n) || 0) * 100) / 100,
    startOfDay,
    shYmd,
    shDayStartMs,
    db: overrides.db || {},
    qAll: overrides.qAll || (async () => []),
    qGet: overrides.qGet || (async () => null),
    getExpFullStart: overrides.getExpFullStart || (async () => null),
    computeExpRevenueMap: overrides.computeExpRevenueMap || (async () => new Map()),
    roomAudience: overrides.roomAudience || (async () => ({ chatMap: new Map(), giftMap: new Map(), activeMap: new Map() })),
    liveSecondsSql: () => 'SELECT room_id, 0 AS sec FROM live_sessions WHERE start_ts < ? AND ? >= 0 AND ? >= 0 AND ? >= 0 AND ? >= 0',
    queryPaidGifts: overrides.queryPaidGifts || (async () => []),
    attributeGifts: wrappedAttributeGifts,
    healthCache: { get: (_k, _ttl, fn) => fn() },
    getCollectionStartedAt: async () => 1700000000000,
    getRetentionDays: async () => 60,
    clampInt: (raw, defVal, minVal, maxVal) => {
      if (raw == null || raw === '') return defVal;
      const n = Number(raw);
      return Number.isFinite(n) ? Math.max(minVal, Math.min(maxVal, Math.trunc(n))) : defVal;
    },
    getRooms: overrides.getRooms || (async () => [{ room_id: '10188', nick: '蛋总' }]),
    roomBase: (r) => ({ room_id: String(r.room_id), nick: r.nick || '', avatar_proxy: '', group: 'niuniu', group_label: '牛牛传媒', role: '主播' }),
    highlightSamples: async (_db, events) => events.map(() => ['太帅了666', '太帅了666']),
    extractTopKeywords: () => [{ text: '太帅了', count: 2 }],
    Map, Set, Date, Math, Array, Object, Number, String, Boolean, JSON, Promise,
    getAttrCalls: () => attrCalls,
    resetAttrCalls: () => { attrCalls = 0; },
  };

  runInNewContext(
    `${analyticsSlice}\n${trendSlice}\n${highlightsSlice}\n${healthSlice}\nthis.exported = { buildRevenueMaps, loadClosedDayRollupRows, collectOverviewMaps, buildTrend, buildHighlights, getApproxUsersCount, buildHealth };`,
    ctx
  );
  return { ...ctx.exported, getAttrCalls: ctx.getAttrCalls, resetAttrCalls: ctx.resetAttrCalls, startOfDay, shYmd, DAY_MS };
}

test('server: loadClosedDayRollupRows + collectOverviewMaps serve multi-day rollups & fresh sliding_window_snapshots and fall back when empty', async () => {
  const DAY_MS = 24 * 3600 * 1000;
  const now = Date.now();
  const todayStart = (() => { const d = new Date(now); d.setHours(0, 0, 0, 0); return d.getTime(); })();
  const SH_OFFSET_MS = 8 * 3600 * 1000;
  const pad2 = (n) => String(n).padStart(2, '0');
  const shYmd = (tsMs) => {
    const d = new Date(tsMs + SH_OFFSET_MS);
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  };

  // Case A: 3 closed days with daily_room_stats + daily_room_user_stats -> 0 raw chats/gifts scans
  const d1 = todayStart - 3 * DAY_MS;
  const d2 = todayStart - 2 * DAY_MS;
  const d3 = todayStart - 1 * DAY_MS;
  const days = [shYmd(d1), shYmd(d2), shYmd(d3)];
  let rawAudienceCalls = 0;

  const sbA = loadServerAnalyticsSandbox({
    roomAudience: async () => {
      rawAudienceCalls += 1;
      return { chatMap: new Map(), giftMap: new Map(), activeMap: new Map() };
    },
    qAll: async (sql) => {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s.startsWith('SELECT * FROM daily_room_stats WHERE day = ANY')) {
        return days.map((day) => ({
          day, room_id: '10188', revenue_fen: 5000, exp_revenue_fen: 0,
          chats: 100, gift_count: 10, chat_users: 50, gift_users: 5, active_users: 52,
          peak_online: 1200, live_seconds: 3600, updated_at: todayStart + 60000,
        }));
      }
      if (s.startsWith('SELECT DISTINCT day FROM daily_room_user_stats')) {
        return days.map((day) => ({ day }));
      }
      if (s.includes('FROM daily_room_user_stats') && s.includes('COUNT(DISTINCT')) {
        // Exact cross-day distinct users (75, NOT 52*3 = 156!)
        return [{ room_id: '10188', chat_users: 70, gift_users: 8, active_users: 75 }];
      }
      return [];
    },
  });

  const mapsA = await sbA.collectOverviewMaps(d1, todayStart);
  assert.equal(rawAudienceCalls, 0, 'closed multi-day rollup must not scan raw roomAudience');
  assert.equal(mapsA.chatMap.get('10188').c, 300);
  assert.equal(mapsA.chatMap.get('10188').u, 70);
  assert.equal(mapsA.activeMap.get('10188').u, 75, 'must use exact cross-day distinct active_users, not sum');
  assert.equal(mapsA.giftMap.get('10188').fen, 15000);
  assert.equal(mapsA.liveMap.get('10188').sec, 10800 * 1000);

  // Case B: Option A fresh sliding_window_snapshots ('overview:7d') -> 1 PK query, 0 daily/raw queries
  const from7d = todayStart - 6 * DAY_MS;
  let dailyCallsB = 0;
  let rawCallsB = 0;
  const sbB = loadServerAnalyticsSandbox({
    roomAudience: async () => { rawCallsB += 1; return { chatMap: new Map(), giftMap: new Map(), activeMap: new Map() }; },
    qGet: async (sql, ...params) => {
      if (String(sql).includes('FROM sliding_window_snapshots') && params[0] === 'overview:7d') {
        return {
          window_key: 'overview:7d',
          as_of_ts: now - 30_000,
          payload_json: JSON.stringify({
            from: from7d,
            to: now,
            active_users: 420,
            active_chatters: 390,
            active_gifters: 45,
            generated_at: now - 30_000,
            rooms: [
              { room_id: '10188', chats: 888, chat_users: 390, gift_count: 66, gift_users: 45, active_users: 420, revenue_fen: 99000, exp_revenue_fen: 0, peak_online: 3400, live_seconds: 14400 },
            ],
          }),
          updated_at: now - 30_000,
        };
      }
      return null;
    },
    qAll: async (sql) => {
      if (String(sql).includes('daily_room_stats')) dailyCallsB += 1;
      return [];
    },
  });

  const mapsB = await sbB.collectOverviewMaps(from7d, now, { snapshotKey: 'overview:7d' });
  assert.equal(dailyCallsB, 0);
  assert.equal(rawCallsB, 0);
  assert.equal(mapsB.chatMap.get('10188').c, 888);
  assert.equal(mapsB.activeMap.get('10188').u, 420);
  assert.equal(mapsB.giftMap.get('10188').fen, 99000);

  // Case C: Stale snapshot (> 10 min) & empty/missing rollup tables -> clean fallback to raw roomAudience
  let rawCallsC = 0;
  const sbC = loadServerAnalyticsSandbox({
    roomAudience: async () => {
      rawCallsC += 1;
      return {
        chatMap: new Map([['10188', { room_id: '10188', c: 123, u: 45 }]]),
        giftMap: new Map([['10188', { room_id: '10188', c: 4, u: 2 }]]),
        activeMap: new Map([['10188', { room_id: '10188', u: 46 }]]),
      };
    },
    qGet: async (sql) => {
      if (String(sql).includes('sliding_window_snapshots')) {
        throw new Error('relation "sliding_window_snapshots" does not exist');
      }
      return null;
    },
    qAll: async (sql) => {
      if (String(sql).includes('daily_room_stats')) return [];
      return [];
    },
  });

  const mapsC = await sbC.collectOverviewMaps(from7d, now, { snapshotKey: 'overview:7d' });
  assert.equal(rawCallsC, 1, 'must fall back cleanly to raw roomAudience when rollup tables absent/empty');
  assert.equal(mapsC.chatMap.get('10188').c, 123);
  assert.equal(mapsC.activeMap.get('10188').u, 46);
});

test('server: buildHealth uses O(1) pg_class.reltuples estimate and falls back to COUNT(*) when <= 0 or missing', async () => {
  // 1. O(1) pg_class path
  let countStarCalls1 = 0;
  const sb1 = loadServerAnalyticsSandbox({
    qGet: async (sql) => {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s.includes("key = 'collector_heartbeat'")) return { value: String(Date.now() - 5000) };
      if (s.includes('FROM pg_class')) return { n: 245000 };
      if (s === 'SELECT COUNT(*) AS c FROM users') { countStarCalls1 += 1; return { c: 245001 }; }
      if (s === 'SELECT COUNT(*) AS c FROM rooms') return { c: 10 };
      if (s.includes('pg_database_size')) return { b: 1024 * 1024 };
      return null;
    },
  });
  const h1 = await sb1.buildHealth();
  assert.equal(h1.users, 245000);
  assert.equal(countStarCalls1, 0, 'pg_class.reltuples > 0 must skip COUNT(*) FROM users');

  // 2. Fallback when reltuples <= 0
  let countStarCalls2 = 0;
  const sb2 = loadServerAnalyticsSandbox({
    qGet: async (sql) => {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s.includes("key = 'collector_heartbeat'")) return { value: String(Date.now() - 5000) };
      if (s.includes('FROM pg_class')) return { n: 0 };
      if (s === 'SELECT COUNT(*) AS c FROM users') { countStarCalls2 += 1; return { c: 42 }; }
      if (s === 'SELECT COUNT(*) AS c FROM rooms') return { c: 10 };
      if (s.includes('pg_database_size')) return { b: 1024 };
      return null;
    },
  });
  const h2 = await sb2.buildHealth();
  assert.equal(h2.users, 42);
  assert.equal(countStarCalls2, 1, 'reltuples <= 0 must fall back to COUNT(*) FROM users');
});

test('server: buildTrend uses daily_room_stats for closed multi-day range and buildRevenueMaps deduplicates attributeGifts', async () => {
  const DAY_MS = 24 * 3600 * 1000;
  const now = Date.now();
  const todayStart = (() => { const d = new Date(now); d.setHours(0, 0, 0, 0); return d.getTime(); })();
  const SH_OFFSET_MS = 8 * 3600 * 1000;
  const pad2 = (n) => String(n).padStart(2, '0');
  const shYmd = (tsMs) => {
    const d = new Date(tsMs + SH_OFFSET_MS);
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  };

  const d1 = todayStart - 2 * DAY_MS;
  const d2 = todayStart - 1 * DAY_MS;
  let rawChatTrendCalls = 0;

  const sb = loadServerAnalyticsSandbox({
    qAll: async (sql) => {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s.includes('FROM daily_room_stats WHERE room_id = ? AND day = ANY')) {
        return [
          { day: shYmd(d1), revenue_fen: 12000, exp_revenue_fen: 0, chats: 80, updated_at: todayStart + 1000 },
          { day: shYmd(d2), revenue_fen: 25000, exp_revenue_fen: 0, chats: 140, updated_at: todayStart + 1000 },
        ];
      }
      if (s.includes('FROM chats')) rawChatTrendCalls += 1;
      return [];
    },
  });

  const buckets = await sb.buildTrend('10188', { key: 'custom', from: d1, to: todayStart });
  assert.equal(rawChatTrendCalls, 0, 'closed multi-day buildTrend must read daily_room_stats without scanning chats');
  assert.equal(buckets.length, 2);
  assert.equal(buckets[0].chats, 80);
  assert.equal(buckets[0].revenue, 120);
  assert.equal(buckets[1].chats, 140);
  assert.equal(buckets[1].revenue, 250);

  // Deduplicated attributeGifts: even in hybrid expStart mode, buildRevenueMaps runs attributeGifts at most 1x,
  // and 0x when preAttributed is passed!
  const paidRows = [
    { id: 1, ts: d1 + 1000, room_id: '10188', uid: 'u1', item_id: 100, item_name: '礼物', count: 1, amount_fen: 3000, pay_id: '' },
    { id: 2, ts: d2 + 1000, room_id: '10188', uid: 'u2', item_id: 100, item_name: '礼物', count: 1, amount_fen: 4000, pay_id: '' },
  ];
  const sbHybrid = loadServerAnalyticsSandbox({
    getExpFullStart: async () => d2,
    computeExpRevenueMap: async () => new Map([['10188', { expRevenueFen: 6000 }]]),
  });
  sbHybrid.resetAttrCalls();
  const rev1 = await sbHybrid.buildRevenueMaps(d1, todayStart, paidRows);
  assert.equal(sbHybrid.getAttrCalls(), 1, 'hybrid buildRevenueMaps must call attributeGifts at most once (not 3x)');
  assert.equal(rev1.resolveRoom('10188').primaryFen, 9000); // 3000 pre gift + 6000 post exp

  // Passing preAttributed avoids calling attributeGifts again
  const preAttr = attributeGifts(paidRows);
  sbHybrid.resetAttrCalls();
  const rev2 = await sbHybrid.buildRevenueMaps(d1, todayStart, paidRows, preAttr);
  assert.equal(sbHybrid.getAttrCalls(), 0, 'buildRevenueMaps with preAttributed must call attributeGifts 0 times');
  assert.equal(rev2.resolveRoom('10188').primaryFen, 9000);

  // Structural guard: buildRoomDetail and buildDigest pass pre-attributed arrays into downstream builders
  const roomDetailSlice = extractSlice(serverSrc, 'async function buildRoomDetail(', 'async function buildUserDetail(');
  assert.match(roomDetailSlice, /computeRoomStats\(roomId, from, to, paidRoomGifts, attributed\)/);
  assert.match(roomDetailSlice, /buildTrend\(roomId, range, attributed\)/);

  const digestSlice = extractSlice(serverSrc, 'async function buildDigest(', 'function projectDigest(');
  assert.match(digestSlice, /preAttributedDayGifts/);
  assert.match(digestSlice, /includeAttributed: true/);

  // buildUserDetail chats cursor uses ORDER BY ts DESC, id DESC + (ts, id) < (?, ?)
  const userDetailSlice = extractSlice(serverSrc, 'async function buildUserDetail(', 'async function searchChats(');
  assert.match(userDetailSlice, /ORDER BY ts DESC, id DESC LIMIT \?/);
  assert.match(userDetailSlice, /\(ts, id\) < \(\?, \?\)/);
});

test('server: buildHighlights uses room_minute_stats when covered and falls back to raw chats when empty', async () => {
  const now = Date.now();
  const from = Math.floor((now - 3600_000) / 60000) * 60000;
  const to = from + 3600_000;

  // 1. Covered by room_minute_stats -> 0 raw chats bucket scans
  let rawChatsBucketCalls = 0;
  const sb1 = loadServerAnalyticsSandbox({
    qGet: async (sql) => {
      if (String(sql).includes('FROM room_minute_stats')) {
        return { min_ts: from, max_ts: now - 30_000 };
      }
      return null;
    },
    qAll: async (sql) => {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s.includes('FROM room_minute_stats')) {
        return [
          { room_id: '10188', b: 0, c: 6 },
          { room_id: '10188', b: 1, c: 7 },
          { room_id: '10188', b: 2, c: 8 },
          { room_id: '10188', b: 3, c: 120 }, // spike!
        ];
      }
      if (s.includes('FROM chats')) rawChatsBucketCalls += 1;
      return [];
    },
  });
  const hl1 = await sb1.buildHighlights({ key: 'today', from, to, label: '今天' }, { limit: 10, sort: 'peak' });
  assert.equal(rawChatsBucketCalls, 0);
  assert.equal(hl1.items.length, 1);
  assert.equal(hl1.items[0].count, 120);

  // 2. Empty/missing room_minute_stats -> falls back to raw chats scan
  let rawChatsFallbackCalls = 0;
  const sb2 = loadServerAnalyticsSandbox({
    qGet: async (sql) => {
      if (String(sql).includes('FROM room_minute_stats')) return { min_ts: 0, max_ts: 0 };
      return null;
    },
    qAll: async (sql) => {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s.includes('FROM chats')) {
        rawChatsFallbackCalls += 1;
        return [
          { room_id: '10188', b: 0, c: 5 },
          { room_id: '10188', b: 1, c: 6 },
          { room_id: '10188', b: 2, c: 95 },
        ];
      }
      return [];
    },
  });
  const hl2 = await sb2.buildHighlights({ key: 'today', from, to, label: '今天' }, { limit: 10, sort: 'peak' });
  assert.equal(rawChatsFallbackCalls, 1);
  assert.equal(hl2.items.length, 1);
  assert.equal(hl2.items[0].count, 95);
});
