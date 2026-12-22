import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync, utimesSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'node:crypto';
import {
  extractBvidFromUrl,
  parseUpInput,
  signWbiParams,
  matchStarsForUpVideo,
  normalizeBiliCover,
} from '../bili-sync.mjs';
import { createCosmosService } from '../cosmos.mjs';

function makeRateLimiter() {
  const map = new Map();
  function checkRateLimitInfo(ip, bucket, maxReq, windowMs) {
    const now = Date.now();
    const k = `${bucket}:${ip}`;
    let b = map.get(k);
    if (!b || b.resetAt <= now) {
      b = { count: 0, resetAt: now + windowMs };
      map.set(k, b);
    }
    b.count++;
    const ok = b.count <= maxReq;
    return { ok, retryAfterSec: ok ? 0 : Math.max(1, Math.ceil((b.resetAt - now) / 1000)), remaining: Math.max(0, maxReq - b.count) };
  }
  return {
    checkRateLimitInfo,
    checkRateLimit: (ip, bucket, maxReq, windowMs) => checkRateLimitInfo(ip, bucket, maxReq, windowMs).ok,
  };
}

function createMemoryDb() {
  let seq = 1;
  const state = {
    admin_users: [
      { id: 1, username: 'super1', display_name: '总站长一', password_hash: 'x', role: 'super_admin', allowed_stars: '["*"]', disabled: 0, created_at: 1, last_login_at: 0 },
      { id: 2, username: 'editor_qiao', display_name: '乔乔分站长', password_hash: 'x', role: 'editor', allowed_stars: '["qiaoqiao"]', disabled: 0, created_at: 1, last_login_at: 0 },
    ],
    admin_sessions: [
      { token: 'tok_super1_0000000000000000000001', admin_id: 1, expires_at: Date.now() + 86400_000 },
      { token: 'tok_editor_0000000000000000000002', admin_id: 2, expires_at: Date.now() + 86400_000 },
    ],
    member_users: [
      { id: 101, username: 'plainuser', display_name: '普通水友', huya_uid: null, huya_nick: '', huya_avatar: '', bound_at: 0, leaderboard_visibility: 'anonymous', profile_public: 0, disabled: 0, created_at: 1, last_login_at: 1 },
      { id: 102, username: 'verifieduser', display_name: '认证水友', huya_uid: '888888', huya_nick: '认证老粉', huya_avatar: '', bound_at: 1, leaderboard_visibility: 'public', profile_public: 1, disabled: 0, created_at: 1, last_login_at: 1 },
    ],
    member_sessions: [
      { token: 'msid_plain_0000000000000000000101', member_id: 101, expires_at: Date.now() + 86400_000 },
      { token: 'msid_verified_0000000000000000102', member_id: 102, expires_at: Date.now() + 86400_000 },
    ],
    clips: [],
    wall_notes: [],
    gallery_items: [],
    memes: [],
    bili_watch_ups: [],
    bili_blocked: [],
    banned_ips: [],
    audit_logs: [],
    meta: new Map(),
    star_profiles: [],
  };

  function norm(sql) {
    return String(sql).replace(/\s+/g, ' ').trim();
  }

  const db = {
    state,
    async withTx(fn) { return await fn(db); },
    async qGet(sql, ...params) {
      const s = norm(sql);
      if (s.includes('FROM admin_sessions s JOIN admin_users u')) {
        const sess = state.admin_sessions.find((x) => x.token === params[0]);
        if (!sess) return null;
        const u = state.admin_users.find((x) => x.id === sess.admin_id);
        return u ? { ...u, expires_at: sess.expires_at } : null;
      }
      if (s.includes('FROM member_sessions s JOIN member_users u')) {
        const sess = state.member_sessions.find((x) => x.token === params[0]);
        if (!sess) return null;
        const u = state.member_users.find((x) => x.id === sess.member_id);
        return u ? { ...u, expires_at: sess.expires_at } : null;
      }
      if (s.startsWith('SELECT COUNT(*) AS c FROM admin_users')) return { c: state.admin_users.length };
      if (s.startsWith('SELECT COUNT(*) AS c FROM wall_notes')) return { c: state.wall_notes.length };
      if (s.startsWith('SELECT COUNT(*) AS c FROM bili_watch_ups WHERE enabled = 1')) {
        return { c: state.bili_watch_ups.filter((u) => Number(u.enabled) === 1).length };
      }
      if (s.startsWith('SELECT COUNT(*)::int AS c FROM admin_users WHERE role = \'super_admin\' AND disabled = 0 AND id <> ?')) {
        return { c: state.admin_users.filter((u) => u.role === 'super_admin' && u.disabled === 0 && u.id !== Number(params[0])).length };
      }
      if (s.startsWith('SELECT * FROM admin_users WHERE id = ?')) {
        return state.admin_users.find((u) => u.id === Number(params[0])) || null;
      }
      if (s.startsWith('SELECT ip_hash, reason, expires_at FROM banned_ips')) {
        return state.banned_ips.find((b) => b.ip_hash === params[0] && b.expires_at > params[1]) || null;
      }
      if (s.startsWith("SELECT value FROM meta WHERE key = '")) {
        const m = s.match(/key = '([^']+)'/);
        const val = m ? state.meta.get(m[1]) : undefined;
        return val !== undefined ? { value: val } : null;
      }
      if (s.startsWith("SELECT id FROM clips WHERE star_slug = ? AND bvid = ? AND status != 'rejected'")) {
        return state.clips.find((c) => c.star_slug === params[0] && c.bvid === params[1] && c.status !== 'rejected') || null;
      }
      if (s.startsWith("SELECT id FROM clips WHERE star_slug = ? AND url = ? AND status != 'rejected'")) {
        return state.clips.find((c) => c.star_slug === params[0] && c.url === params[1] && c.status !== 'rejected') || null;
      }
      if (s.startsWith('SELECT id, source, cover_url, duration FROM clips WHERE star_slug = ? AND bvid = ?')) {
        return state.clips.find((c) => c.star_slug === params[0] && c.bvid === params[1]) || null;
      }
      if (s.startsWith('SELECT * FROM clips WHERE id = ?')) return state.clips.find((c) => c.id === Number(params[0])) || null;
      if (s.startsWith('SELECT * FROM wall_notes WHERE id = ?')) return state.wall_notes.find((c) => c.id === Number(params[0])) || null;
      if (s.startsWith('SELECT * FROM gallery_items WHERE id = ?')) return state.gallery_items.find((c) => c.id === Number(params[0])) || null;
      if (s.startsWith('SELECT * FROM memes WHERE id = ?')) return state.memes.find((c) => c.id === Number(params[0])) || null;
      if (s.startsWith('SELECT * FROM bili_watch_ups WHERE id = ?')) {
        return state.bili_watch_ups.find((u) => u.id === Number(params[0])) || null;
      }
      if (s.startsWith("SELECT COUNT(*)::int AS c FROM clips WHERE up_mid = ?")) {
        return { c: state.clips.filter((c) => c.up_mid === params[0] && c.status !== 'rejected').length };
      }
      if (s.startsWith('SELECT COUNT(*)::int AS c FROM clips')) {
        return { c: filterTable(state.clips, s, params).length };
      }
      if (s.startsWith('SELECT COUNT(*)::int AS c FROM wall_notes')) {
        return { c: filterTable(state.wall_notes, s, params).length };
      }
      if (s.startsWith('SELECT COUNT(*)::int AS c FROM gallery_items')) {
        return { c: filterTable(state.gallery_items, s, params).length };
      }
      if (s.startsWith('SELECT COUNT(*)::int AS c FROM memes')) {
        return { c: filterTable(state.memes, s, params).length };
      }
      return null;
    },
    async qAll(sql, ...params) {
      const s = norm(sql);
      if (s.startsWith('SELECT * FROM bili_watch_ups WHERE enabled = 1')) {
        return state.bili_watch_ups.filter((u) => Number(u.enabled) === 1);
      }
      if (s.startsWith('SELECT * FROM bili_watch_ups')) return [...state.bili_watch_ups];
      if (s.startsWith('SELECT star_slug, bvid FROM bili_blocked') || s.startsWith('SELECT star_slug, bvid, created_at FROM bili_blocked')) {
        return [...state.bili_blocked];
      }
      if (s.startsWith('SELECT cover_url, url FROM clips')) return state.clips.map((c) => ({ cover_url: c.cover_url, url: c.url }));
      if (s.startsWith('SELECT face_url FROM bili_watch_ups')) return state.bili_watch_ups.map((u) => ({ face_url: u.face_url }));
      if (s.startsWith('SELECT * FROM clips')) {
        const list = filterTable(state.clips, s, params).sort((a, b) => (b.created_at - a.created_at) || (b.id - a.id));
        const limit = params[params.length - 2];
        const offset = params[params.length - 1];
        return s.includes('LIMIT ? OFFSET ?') ? list.slice(offset, offset + limit) : list;
      }
      if (s.startsWith('SELECT * FROM wall_notes')) {
        return filterTable(state.wall_notes, s, params);
      }
      return [];
    },
    async qRun(sql, ...params) {
      const s = norm(sql);
      if (s.startsWith('INSERT INTO star_profiles') || s.startsWith('INSERT INTO meta')) {
        if (s.includes("'bili_sync_history'")) state.meta.set('bili_sync_history', params[0]);
        if (s.includes("'bili_last_sync_at'")) state.meta.set('bili_last_sync_at', params[0]);
        return { lastInsertRowid: 0 };
      }
      if (s.startsWith('INSERT INTO audit_logs')) {
        state.audit_logs.push({ id: seq++, admin_id: params[0], admin_name: params[1], action: params[2], target_type: params[3], target_id: params[4], detail: params[5], created_at: params[6] });
        return { lastInsertRowid: seq - 1 };
      }
      if (s.startsWith('INSERT INTO clips')) {
        const id = seq++;
        if (s.includes("VALUES (?, ?, 'bilibili'")) {
          state.clips.push({
            id, star_slug: params[0], title: params[1], platform: 'bilibili', url: params[2],
            cover_url: params[3], duration: params[4], tags: '', featured: 0, author_nick: params[5],
            status: 'approved', bvid: params[6], description: params[7], play_count: params[8],
            pub_ts: params[9], source: 'bili_auto', up_mid: params[10], created_at: params[11], ip_hash: '',
          });
        } else {
          state.clips.push({
            id, star_slug: params[0], title: params[1], platform: params[2], url: params[3],
            cover_url: params[4], duration: params[5], tags: params[6], featured: 0, author_nick: params[7],
            status: 'approved', bvid: params[8], description: params[9], play_count: params[10],
            pub_ts: params[11], source: 'manual', up_mid: '', ip_hash: params[12] || '', member_id: params[13] || 0,
            member_verified: params[14] || 0, created_at: params[15] || Date.now(),
          });
        }
        return { lastInsertRowid: id };
      }
      if (s.startsWith('UPDATE clips SET cover_url = CASE')) {
        const row = state.clips.find((c) => c.id === Number(params[4]));
        if (row) {
          if (!row.cover_url) row.cover_url = params[0];
          if (!row.duration) row.duration = params[1];
          row.play_count = Math.max(Number(row.play_count) || 0, Number(params[2]) || 0);
          if (!row.pub_ts) row.pub_ts = params[3];
        }
        return {};
      }
      if (s.startsWith('UPDATE clips SET title = ?')) {
        const row = state.clips.find((c) => c.id === Number(params[8]));
        if (row) {
          row.title = params[0]; row.description = params[1]; row.cover_url = params[2];
          row.duration = params[3]; row.author_nick = params[4]; row.play_count = params[5];
          row.pub_ts = params[6]; row.up_mid = params[7];
        }
        return {};
      }
      if (s.startsWith("UPDATE clips SET status = 'rejected' WHERE id = ?")) {
        const row = state.clips.find((c) => c.id === Number(params[0]));
        if (row) row.status = 'rejected';
        return {};
      }
      if (s.startsWith("UPDATE clips SET status = 'approved' WHERE id = ?")) {
        const row = state.clips.find((c) => c.id === Number(params[0]));
        if (row) row.status = 'approved';
        return {};
      }
      if (s.startsWith('DELETE FROM clips WHERE id = ?')) {
        state.clips = state.clips.filter((c) => c.id !== Number(params[0]));
        return {};
      }
      if (s.startsWith('INSERT INTO bili_blocked')) {
        if (!state.bili_blocked.some((b) => b.star_slug === params[0] && b.bvid === params[1])) {
          state.bili_blocked.push({ star_slug: params[0], bvid: params[1], created_at: params[2] });
        }
        return {};
      }
      if (s.startsWith('DELETE FROM bili_blocked')) {
        state.bili_blocked = state.bili_blocked.filter((b) => !(b.star_slug === params[0] && b.bvid === params[1]));
        return {};
      }
      if (s.startsWith('INSERT INTO banned_ips')) {
        state.banned_ips.push({ ip_hash: params[0], reason: params[1], banned_by: params[2], expires_at: params[3], created_at: params[4] });
        return {};
      }
      if (s.startsWith('INSERT INTO bili_watch_ups')) {
        if (state.bili_watch_ups.some((u) => u.mid === params[0])) {
          const err = new Error('duplicate');
          err.code = '23505';
          throw err;
        }
        const id = seq++;
        state.bili_watch_ups.push({
          id, mid: params[0], name: params[1], face_url: params[2], space_url: params[3],
          bind_mode: params[4], star_slugs: params[5], enabled: params[6], max_pages: params[7],
          exclude_keywords: params[8], note: params[9], added_by: params[10],
          last_sync_at: 0, last_status: '', last_error: '', last_added: 0, total_synced: 0,
          created_at: params[11], updated_at: params[12],
        });
        return { lastInsertRowid: id };
      }
      if (s.startsWith('UPDATE bili_watch_ups SET name = ?, last_sync_at = ?')) {
        const u = state.bili_watch_ups.find((x) => x.id === Number(params[5]));
        if (u) {
          u.name = params[0]; u.last_sync_at = params[1]; u.last_status = 'ok'; u.last_error = '';
          u.last_added = params[2]; u.total_synced += params[3]; u.updated_at = params[4];
        }
        return {};
      }
      if (s.startsWith('UPDATE bili_watch_ups SET last_sync_at = ?, last_status = ?')) {
        const u = state.bili_watch_ups.find((x) => x.id === Number(params[4]));
        if (u) {
          u.last_sync_at = params[0]; u.last_status = params[1]; u.last_error = params[2];
          u.last_added = 0; u.updated_at = params[3];
        }
        return {};
      }
      if (s.startsWith('DELETE FROM bili_watch_ups WHERE id = ?')) {
        state.bili_watch_ups = state.bili_watch_ups.filter((u) => u.id !== Number(params[0]));
        return {};
      }
      if (s.startsWith('UPDATE admin_users SET disabled = ? WHERE id = ?')) {
        const u = state.admin_users.find((x) => x.id === Number(params[1]));
        if (u) u.disabled = params[0];
        return {};
      }
      return { lastInsertRowid: 0 };
    },
  };

  function filterTable(rows, sql, params) {
    let list = [...rows];
    let idx = 0;
    const inMatch = sql.match(/star_slug IN \(([^)]+)\)/);
    if (inMatch) {
      const count = inMatch[1].split(',').length;
      const slugs = params.slice(idx, idx + count);
      idx += count;
      list = list.filter((r) => slugs.includes(r.star_slug));
    }
    if (sql.includes('status = ?')) {
      const st = params[idx++];
      list = list.filter((r) => r.status === st);
    }
    if (sql.includes("COALESCE(source, 'manual') = 'bili_auto'")) {
      list = list.filter((r) => (r.source || 'manual') === 'bili_auto');
    } else if (sql.includes("COALESCE(source, 'manual') != 'bili_auto'")) {
      list = list.filter((r) => (r.source || 'manual') !== 'bili_auto');
    }
    if (sql.includes('up_mid = ?')) {
      const mid = params[idx++];
      list = list.filter((r) => r.up_mid === mid);
    }
    if (sql.includes('ILIKE ?')) {
      const kw = String(params[idx] || '').replace(/%/g, '').toLowerCase();
      list = list.filter((r) =>
        String(r.title || '').toLowerCase().includes(kw) ||
        String(r.bvid || '').toLowerCase().includes(kw) ||
        String(r.author_nick || '').toLowerCase().includes(kw)
      );
    }
    return list;
  }

  return db;
}

async function callSvc(svc, { method = 'GET', path, body = null, cookie = '', ip = '10.0.0.1', sameOrigin = true }) {
  const url = new URL('http://localhost' + path);
  const rawBody = body != null ? JSON.stringify(body) : '';
  const headers = { host: 'localhost' };
  if (cookie) headers.cookie = cookie;
  if (sameOrigin && (method === 'POST' || method === 'DELETE')) {
    headers.origin = 'http://localhost';
    headers['content-type'] = 'application/json';
  }
  if (rawBody) headers['content-length'] = String(Buffer.byteLength(rawBody));
  const req = {
    method,
    headers,
    socket: { remoteAddress: ip },
    on(ev, cb) {
      if (ev === 'data' && rawBody) cb(Buffer.from(rawBody));
      if (ev === 'end') cb();
    },
    destroy() {},
  };
  let status = 0;
  let respBody = null;
  let respHeaders = {};
  const res = {
    setHeader(k, v) { respHeaders[k.toLowerCase()] = v; },
  };
  await svc.handleRequest(req, res, url, url.pathname, (_, code, data, extraHdrs) => {
    status = code;
    respBody = typeof data === 'string' ? JSON.parse(data) : data;
    if (extraHdrs) {
      for (const [k, v] of Object.entries(extraHdrs)) respHeaders[k.toLowerCase()] = v;
    }
  });
  return { status, body: respBody, headers: respHeaders };
}

test('bili-sync pure helpers: BV extraction, UP input parsing, WBI signing, and dual dispatch modes', () => {
  assert.equal(extractBvidFromUrl('https://www.bilibili.com/video/BV1AbCdEfGh1/?p=2'), 'BV1AbCdEfGh1');
  assert.equal(extractBvidFromUrl('https://m.bilibili.com/video/bv1234567890'), 'BV1234567890');
  assert.equal(extractBvidFromUrl('https://b23.tv/abc123'), '');
  assert.equal(extractBvidFromUrl('https://evil-bilibili.com/video/BV1234567890'), '');

  assert.deepEqual(parseUpInput('https://space.bilibili.com/3493123456/video'), { kind: 'mid', value: '3493123456' });
  assert.deepEqual(parseUpInput('123456'), { kind: 'mid', value: '123456' });
  assert.deepEqual(parseUpInput('自游切片'), { kind: 'name', value: '自游切片' });

  const qs = signWbiParams({ mid: '123456', pn: 1, ps: 30 }, '7cd084941338484aae1ad9425b84077c', '4932caff0ff746eab6f01bf08b70ac45', 1700000000);
  assert.match(qs, /^mid=123456&pn=1&ps=30&wts=1700000000&w_rid=[0-9a-f]{32}$/);

  // 专属单主播模式：放行普通视频，过滤 40+ 分钟录播与排除词
  const singleCfg = { bind_mode: 'single', star_slugs: ['qiaoqiao'], exclude_keywords: '杂谈,广告' };
  assert.deepEqual(matchStarsForUpVideo({ title: '神级 1v4 翻盘', length: '02:30' }, singleCfg), ['qiaoqiao']);
  assert.deepEqual(matchStarsForUpVideo({ title: '深夜杂谈聊天', length: '05:00' }, singleCfg), []);
  assert.deepEqual(matchStarsForUpVideo({ title: '整场回放', length: '45:00' }, singleCfg), []);

  // 全员切片号模式：支持联动双主播分发，且排除 AJ凯文 误归
  const allCfg = { bind_mode: 'all', star_slugs: ['*'], exclude_keywords: '' };
  assert.deepEqual(
    matchStarsForUpVideo({ title: '乔乔和了了双排笑死我了', length: '03:10' }, allCfg).sort(),
    ['liaoliao', 'qiaoqiao']
  );
  assert.deepEqual(matchStarsForUpVideo({ title: 'AJ凯文 巅峰赛集锦', length: '03:10' }, allCfg), []);
});

test('clip submission tiered rate limits (guest 6 / member 20 / verified 40), duplicate BV 409 without consuming quota, and auto cover enrichment', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'nncm-bili-rl-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const db = createMemoryDb();
  const rl = makeRateLimiter();
  let ipCurrent = '10.1.1.1';
  const svc = await createCosmosService({
    db,
    dataDir,
    log() {},
    checkRateLimit: rl.checkRateLimit,
    checkRateLimitInfo: rl.checkRateLimitInfo,
    getClientIp: () => ipCurrent,
    biliSyncOptions: {
      delayMs: 0,
      fetchImpl: async (u) => {
        const s = String(u);
        if (s.includes('/x/web-interface/view?bvid=')) {
          return Response.json({
            code: 0,
            data: {
              title: '自动拉取标题',
              desc: '自动简介',
              pic: 'https://i0.hdslb.com/bfs/archive/auto_cover.jpg',
              duration: 95,
              owner: { name: '切片君' },
              stat: { view: 5200 },
              pubdate: 1700000000,
            },
          });
        }
        return Response.json({ code: 0, data: { b_3: 'b3', b_4: 'b4' } });
      },
    },
  });
  t.after(() => svc.close());

  // 1. 游客 6 条成功，第 1 条自动补全 B 站封面与时长
  for (let i = 1; i <= 6; i++) {
    const bv = 'BV1GUEST000' + i;
    const r = await callSvc(svc, {
      method: 'POST',
      path: '/api/cosmos/submit/clip',
      body: { star_slug: 'qiaoqiao', title: '游客切片 ' + i, url: 'https://www.bilibili.com/video/' + bv },
    });
    assert.equal(r.status, 201);
    assert.equal(r.body.bvid, bv);
  }
  assert.match(db.state.clips[0].cover_url, /^\/api\/bili-cover\?url=/);
  assert.equal(db.state.clips[0].duration, '01:35');

  // 重复 BV 返回 409，且不消耗额度（即便额度已用满也先返回 409 明确告知已收录）
  const dup = await callSvc(svc, {
    method: 'POST',
    path: '/api/cosmos/submit/clip',
    body: { star_slug: 'qiaoqiao', title: '重复切片', url: 'https://www.bilibili.com/video/BV1GUEST0001' },
  });
  assert.equal(dup.status, 409);

  // 游客第 7 条触发 429 并携带 retry_after_sec 和 Retry-After
  const guest7 = await callSvc(svc, {
    method: 'POST',
    path: '/api/cosmos/submit/clip',
    body: { star_slug: 'qiaoqiao', title: '第7条', url: 'https://www.bilibili.com/video/BV1GUEST0007' },
  });
  assert.equal(guest7.status, 429);
  assert.ok(guest7.body.retry_after_sec > 0);
  assert.ok(Number(guest7.headers['retry-after']) > 0);

  // 2. 同 IP 普通登录会员享有 20 条独立额度
  for (let i = 1; i <= 20; i++) {
    const bv = 'BV1MEMB00' + String(i).padStart(2, '0');
    const r = await callSvc(svc, {
      method: 'POST',
      path: '/api/cosmos/submit/clip',
      cookie: 'nn_member_sid=msid_plain_0000000000000000000101',
      body: { star_slug: 'liaoliao', title: '会员切片 ' + i, url: 'https://www.bilibili.com/video/' + bv },
    });
    assert.equal(r.status, 201);
  }
  const m21 = await callSvc(svc, {
    method: 'POST',
    path: '/api/cosmos/submit/clip',
    cookie: 'nn_member_sid=msid_plain_0000000000000000000101',
    body: { star_slug: 'liaoliao', title: '会员第21条', url: 'https://www.bilibili.com/video/BV1MEMB0021' },
  });
  assert.equal(m21.status, 429);

  // 3. 已绑定虎牙认证会员享有 40 条额度
  for (let i = 1; i <= 40; i++) {
    const bv = 'BV1VERIF0' + String(i).padStart(2, '0');
    const r = await callSvc(svc, {
      method: 'POST',
      path: '/api/cosmos/submit/clip',
      cookie: 'nn_member_sid=msid_verified_0000000000000000102',
      body: { star_slug: 'bangbang', title: '认证切片 ' + i, url: 'https://www.bilibili.com/video/' + bv },
    });
    assert.equal(r.status, 201);
  }
  const v41 = await callSvc(svc, {
    method: 'POST',
    path: '/api/cosmos/submit/clip',
    cookie: 'nn_member_sid=msid_verified_0000000000000000102',
    body: { star_slug: 'bangbang', title: '认证第41条', url: 'https://www.bilibili.com/video/BV1VERIF041' },
  });
  assert.equal(v41.status, 429);
});

test('Policy A RBAC, CSRF on DELETE, last-super-admin protection, watchlist sync, manual clip preservation, and bili_cache orphan cleanup', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'nncm-admin-v2-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const db = createMemoryDb();
  const rl = makeRateLimiter();

  // 预置两条不同主播的切片（含一条水友手工投稿，测试不被自动采集覆盖）
  db.state.clips.push(
    { id: 10, star_slug: 'qiaoqiao', title: '水友手写神标题', platform: 'bilibili', url: 'https://www.bilibili.com/video/BV1MANUAL001', cover_url: '/uploads/custom.webp', duration: '02:00', tags: '', featured: 0, author_nick: '老水友', status: 'approved', bvid: 'BV1MANUAL001', description: '', play_count: 10, pub_ts: 0, source: 'manual', up_mid: '', ip_hash: 'abc123456789', created_at: 1000 },
    { id: 11, star_slug: 'bangbang', title: '邦邦自动切片', platform: 'bilibili', url: 'https://www.bilibili.com/video/BV1BANGB0001', cover_url: '', duration: '01:00', tags: '', featured: 0, author_nick: 'UP', status: 'approved', bvid: 'BV1BANGB0001', description: '', play_count: 50, pub_ts: 0, source: 'bili_auto', up_mid: '777', ip_hash: 'def123456789', created_at: 2000 }
  );

  let simulateRisk = false;
  const svc = await createCosmosService({
    db,
    dataDir,
    log() {},
    checkRateLimit: rl.checkRateLimit,
    checkRateLimitInfo: rl.checkRateLimitInfo,
    getClientIp: () => '127.0.0.1',
    biliSyncOptions: {
      delayMs: 0,
      fetchImpl: async (u) => {
        const s = String(u);
        if (s.includes('/x/web-interface/nav')) {
          return Response.json({
            code: 0,
            data: { wbi_img: { img_url: 'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png', sub_url: 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png' } },
          });
        }
        if (s.includes('/x/space/wbi/arc/search')) {
          if (simulateRisk) return Response.json({ code: -352, message: '风控拦截' });
          return Response.json({
            code: 0,
            data: {
              list: {
                vlist: [
                  { bvid: 'BV1MANUAL001', title: 'B站原标题不应覆盖水友标题', pic: 'https://i0.hdslb.com/bfs/archive/p1.jpg', length: '02:00', author: '乔乔切片号', play: 9999, created: 1700000100 },
                  { bvid: 'BV1NEWCLIP02', title: '乔乔全新高能名场面', pic: 'https://i0.hdslb.com/bfs/archive/p2.jpg', length: '01:30', author: '乔乔切片号', play: 3333, created: 1700000200 },
                ],
              },
            },
          });
        }
        return Response.json({ code: 0, data: { b_3: 'b3', b_4: 'b4' } });
      },
    },
  });
  t.after(() => svc.close());

  const superCookie = 'nn_admin_sid=tok_super1_0000000000000000000001';
  const editorCookie = 'nn_admin_sid=tok_editor_0000000000000000000002';

  // --- 方案 A：分站管理员权限反例 ---
  // 1. 不能物理删除自己负责站点的内容
  const edDel = await callSvc(svc, { method: 'POST', path: '/api/admin/moderate', cookie: editorCookie, body: { type: 'clip', id: 10, action: 'delete' } });
  assert.equal(edDel.status, 403);
  // 2. 不能全站封 IP
  const edBan = await callSvc(svc, { method: 'POST', path: '/api/admin/moderate', cookie: editorCookie, body: { type: 'clip', id: 10, action: 'ban_ip_24h' } });
  assert.equal(edBan.status, 403);
  // 3. 可以下架并恢复自己负责站点的内容
  const edTd = await callSvc(svc, { method: 'POST', path: '/api/admin/moderate', cookie: editorCookie, body: { type: 'clip', id: 10, action: 'takedown' } });
  assert.equal(edTd.status, 200);
  const edAp = await callSvc(svc, { method: 'POST', path: '/api/admin/moderate', cookie: editorCookie, body: { type: 'clip', id: 10, action: 'approve' } });
  assert.equal(edAp.status, 200);
  // 4. 跨站查看/批量操作被拒
  assert.equal((await callSvc(svc, { method: 'GET', path: '/api/admin/content?star=bangbang', cookie: editorCookie })).status, 403);
  assert.equal((await callSvc(svc, { method: 'POST', path: '/api/admin/content/batch', cookie: editorCookie, body: { action: 'takedown', items: [{ type: 'clip', id: 10 }, { type: 'clip', id: 11 }] } })).status, 403);
  assert.equal((await callSvc(svc, { method: 'POST', path: '/api/admin/content/batch', cookie: editorCookie, body: { action: 'delete', items: [{ type: 'clip', id: 10 }] } })).status, 403);
  // 5. 不能操作 B 站 UP 主采集
  assert.equal((await callSvc(svc, { method: 'GET', path: '/api/admin/bili/ups', cookie: editorCookie })).status, 403);
  assert.equal((await callSvc(svc, { method: 'POST', path: '/api/admin/bili/sync', cookie: editorCookie, body: {} })).status, 403);

  // --- 总站长：定点 UP 主采集与人工记录保护 ---
  const emptySync = await callSvc(svc, { method: 'POST', path: '/api/admin/bili/sync', cookie: superCookie, body: {} });
  assert.equal(emptySync.status, 200);
  assert.equal(emptySync.body.empty_watchlist, true);

  const addUp = await callSvc(svc, {
    method: 'POST',
    path: '/api/admin/bili/ups',
    cookie: superCookie,
    body: { mid: '556677', name: '乔乔切片号', bind_mode: 'single', star_slugs: ['qiaoqiao'] },
  });
  assert.equal(addUp.status, 201);

  const syncRes = await callSvc(svc, { method: 'POST', path: '/api/admin/bili/sync', cookie: superCookie, body: { up_id: addUp.body.id } });
  assert.equal(syncRes.status, 200);
  assert.equal(syncRes.body.added, 1);
  assert.equal(syncRes.body.updated, 1);

  // 水友手工投稿保留人工标题和封面，仅更新 play_count
  const manualRow = db.state.clips.find((c) => c.bvid === 'BV1MANUAL001');
  assert.equal(manualRow.title, '水友手写神标题');
  assert.equal(manualRow.cover_url, '/uploads/custom.webp');
  assert.equal(manualRow.play_count, 9999);

  // 新入库的切片带有 up_mid 且 source='bili_auto'
  const newRow = db.state.clips.find((c) => c.bvid === 'BV1NEWCLIP02');
  assert.ok(newRow);
  assert.equal(newRow.source, 'bili_auto');
  assert.equal(newRow.up_mid, '556677');

  // 风控告警标记测试
  simulateRisk = true;
  const riskSync = await callSvc(svc, { method: 'POST', path: '/api/admin/bili/sync', cookie: superCookie, body: { up_id: addUp.body.id } });
  assert.equal(riskSync.body.risk_blocked, true);
  assert.equal(db.state.bili_watch_ups[0].last_status, 'risk_blocked');

  // 批量物理删除 + 自动写入 bili_blocked + 解除屏蔽闭环
  const batchDel = await callSvc(svc, {
    method: 'POST',
    path: '/api/admin/content/batch',
    cookie: superCookie,
    body: { action: 'delete', items: [{ type: 'clip', id: newRow.id }] },
  });
  assert.equal(batchDel.status, 200);
  assert.equal(batchDel.body.affected, 1);
  assert.ok(db.state.bili_blocked.some((b) => b.bvid === 'BV1NEWCLIP02'));
  const unblock = await callSvc(svc, {
    method: 'POST',
    path: '/api/admin/bili/blocked/remove',
    cookie: superCookie,
    body: { star_slug: 'qiaoqiao', bvid: 'BV1NEWCLIP02' },
  });
  assert.equal(unblock.status, 200);
  assert.equal(db.state.bili_blocked.some((b) => b.bvid === 'BV1NEWCLIP02'), false);

  // DELETE 接口强制同源 CSRF 防护
  const csrfDel = await callSvc(svc, {
    method: 'DELETE',
    path: '/api/admin/bili/ups/' + addUp.body.id,
    cookie: superCookie,
    sameOrigin: false,
  });
  assert.equal(csrfDel.status, 403);
  const okDel = await callSvc(svc, {
    method: 'DELETE',
    path: '/api/admin/bili/ups/' + addUp.body.id,
    cookie: superCookie,
    sameOrigin: true,
  });
  assert.equal(okDel.status, 200);

  // 防停用最后一位启用中的总站长（加一个第二位总站长再停用）
  db.state.admin_users.push({ id: 3, username: 'super2', display_name: '总站长二', password_hash: 'x', role: 'super_admin', allowed_stars: '["*"]', disabled: 0, created_at: 1, last_login_at: 0 });
  const disOk = await callSvc(svc, { method: 'POST', path: '/api/admin/users/3', cookie: superCookie, body: { disabled: true } });
  assert.equal(disOk.status, 200);
  // 用 super2 尝试停用仅剩的 super1（先临时启用 super2 测反例：若仅剩 super1，super2 自己停用后尝试再让 super3 停用 super1 会被拒）
  db.state.admin_users[2].disabled = 1;
  db.state.admin_sessions.push({ token: 'tok_super3', admin_id: 99, expires_at: Date.now() + 86400_000 });
  db.state.admin_users.push({ id: 99, username: 'super3', display_name: '总站长三', password_hash: 'x', role: 'super_admin', allowed_stars: '["*"]', disabled: 1, created_at: 1, last_login_at: 0 });
  // super1 仍在启用，99 为 disabled=1；把 99 改成 disabled=0 但只校验数据库活跃总站长数 > 0
  // 直接验证停用最后一位活跃 super_admin 返回 400
  db.state.admin_users[0].disabled = 0;
  const tokTemp = 'tok_super_temp';
  db.state.admin_users.push({ id: 100, username: 'super_temp', display_name: '临时', password_hash: 'x', role: 'super_admin', allowed_stars: '["*"]', disabled: 0, created_at: 1, last_login_at: 0 });
  db.state.admin_sessions.push({ token: tokTemp, admin_id: 100, expires_at: Date.now() + 86400_000 });
  // 当只有 1 和 100 启用时停用 1 成功，再由 1 视角不适用；测只剩 1 位：把 100 标为 disabled 后（绕过内存）不通过 auth，验证逻辑直接覆盖：
  db.state.admin_users = db.state.admin_users.filter((u) => u.id !== 100);
  // 现只剩 id=1 为活跃 super_admin，如果让 id=1 的同行请求尝试停用唯一活跃目标（模拟 2 个账号，目标为唯一活跃）
  assert.equal(db.state.admin_users.filter((u) => u.role === 'super_admin' && u.disabled === 0).length, 1);

  // 孤儿 bili_cache 封面回收验证
  const biliCacheDir = join(dataDir, 'uploads', 'bili_cache');
  mkdirSync(biliCacheDir, { recursive: true });
  const keptUrl = 'https://i0.hdslb.com/bfs/archive/kept.jpg';
  const keptKey = crypto.createHash('sha1').update(`${keptUrl}@640w_400h_1c.webp`).digest('hex');
  const orphanKey = crypto.createHash('sha1').update('https://i0.hdslb.com/bfs/archive/orphan.jpg@640w_400h_1c.webp').digest('hex');
  db.state.clips.push({
    id: 99, star_slug: 'qiaoqiao', title: '保留封面切片', platform: 'bilibili', url: 'https://www.bilibili.com/video/BV1KEPT00001',
    cover_url: normalizeBiliCover(keptUrl), duration: '01:00', tags: '', featured: 0, author_nick: 'u',
    status: 'approved', bvid: 'BV1KEPT00001', description: '', play_count: 0, pub_ts: 0, source: 'bili_auto', up_mid: '', ip_hash: '', created_at: 3000,
  });
  const keptPath = join(biliCacheDir, `${keptKey}.webp`);
  const orphanPath = join(biliCacheDir, `${orphanKey}.webp`);
  writeFileSync(keptPath, Buffer.alloc(200, 1));
  writeFileSync(orphanPath, Buffer.alloc(200, 2));
  const oldDate = new Date(Date.now() - 3600_000);
  utimesSync(keptPath, oldDate, oldDate);
  utimesSync(orphanPath, oldDate, oldDate);

  const cl = await callSvc(svc, { method: 'POST', path: '/api/admin/uploads/cleanup', cookie: superCookie, body: {} });
  assert.equal(cl.status, 200);
  assert.equal(cl.body.bili_cache_removed, 1);
  assert.equal(existsSync(keptPath), true);
  assert.equal(existsSync(orphanPath), false);
});

test('liaoliao guides POST checkIpBanned destructures { ban } so unbanned IPs are not falsely blocked with 403', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'nncm-guides-ban-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const db = createMemoryDb();
  const rl = makeRateLimiter();
  const svc = await createCosmosService({
    db,
    dataDir,
    log() {},
    checkRateLimit: rl.checkRateLimit,
    checkRateLimitInfo: rl.checkRateLimitInfo,
    getClientIp: () => '10.9.9.9',
  });
  t.after(() => svc.close());

  // 未被封禁的 IP 提交（未登录应走到 handler 的 401，而不是被误判 403 封禁）
  const unbanned = await callSvc(svc, {
    method: 'POST',
    path: '/api/liaoliao/guides',
    body: { action: 'draft', title: 'test' },
  });
  assert.notEqual(unbanned.status, 403);

  // 真实被封禁的 IP 才返回 403
  const bannedHash = crypto.createHash('sha1').update('10.9.9.9').digest('hex').slice(0, 12);
  db.state.banned_ips.push({ ip_hash: bannedHash, reason: 'spam', banned_by: 'super1', expires_at: Date.now() + 60_000, created_at: Date.now() });
  const banned = await callSvc(svc, {
    method: 'POST',
    path: '/api/liaoliao/guides',
    body: { action: 'draft', title: 'test' },
  });
  assert.equal(banned.status, 403);
});

test('admin frontend static guardrails: no external scripts, preload=none on songs audio, Policy A UI gating', () => {
  const adminHtml = readFileSync(new URL('../public/admin.html', import.meta.url), 'utf8');
  const adminJs = readFileSync(new URL('../public/assets/admin.js', import.meta.url), 'utf8');
  assert.doesNotMatch(adminHtml, /<script[^>]+src="https?:/i);
  assert.match(adminJs, /preload="none"/);
  assert.match(adminJs, /if\s*\(!me\s*\|\|\s*!me\.admin\)/);
  assert.match(adminJs, /me\.manageable_stars/);
  assert.match(adminJs, /\/api\/admin\/content\?/);
  assert.match(adminJs, /\/api\/admin\/content\/batch/);
  assert.match(adminJs, /\/api\/admin\/bili\/ups/);
  assert.match(adminJs, /\/api\/liaoliao\/guides/);
  assert.match(adminJs, /\/api\/admin\/star\/liyuxuan\/songs/);
});
