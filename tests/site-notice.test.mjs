import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCosmosService, normalizeSiteNotice, publicSiteNotice } from '../cosmos.mjs';

function makeRateLimiter() {
  return {
    checkRateLimitInfo: () => ({ ok: true, retryAfterSec: 0, remaining: 99 }),
    checkRateLimit: () => true,
  };
}

function createMemoryDb() {
  const state = {
    admin_users: [
      { id: 1, username: 'super1', display_name: '总站长一', password_hash: 'x', role: 'super_admin', allowed_stars: '["*"]', disabled: 0 },
      { id: 2, username: 'editor1', display_name: '分站长', password_hash: 'x', role: 'editor', allowed_stars: '["qiaoqiao"]', disabled: 0 },
    ],
    admin_sessions: [
      { token: 'tok_super_000000000000000000000001', admin_id: 1, expires_at: Date.now() + 86400_000 },
      { token: 'tok_editor_0000000000000000000002', admin_id: 2, expires_at: Date.now() + 86400_000 },
    ],
    meta: new Map(),
    audit_logs: [],
  };
  const norm = (sql) => String(sql).replace(/\s+/g, ' ').trim();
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
      if (s.startsWith("SELECT value FROM meta WHERE key = 'site_notice'")) {
        return state.meta.has('site_notice') ? { value: state.meta.get('site_notice') } : null;
      }
      if (s.startsWith('SELECT COUNT(*) AS c FROM admin_users')) return { c: state.admin_users.length };
      return null;
    },
    async qAll() { return []; },
    async qRun(sql, ...params) {
      const s = norm(sql);
      if (s.startsWith("INSERT INTO meta (key, value) VALUES ('site_notice'")) {
        state.meta.set('site_notice', params[0]);
        return { rowCount: 1 };
      }
      if (s.startsWith('INSERT INTO audit_logs')) {
        state.audit_logs.push(params);
        return { rowCount: 1 };
      }
      return { rowCount: 0 };
    },
  };
  return db;
}

async function invoke(service, { method = 'GET', path, body = null, cookie = '', origin = 'http://127.0.0.1:3210' }) {
  const payload = body == null ? '' : JSON.stringify(body);
  const req = {
    method,
    headers: {
      host: '127.0.0.1:3210',
      origin,
      cookie,
      ...(body == null ? {} : { 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(payload)) }),
    },
    socket: { remoteAddress: '127.0.0.1' },
    on(ev, cb) {
      if (ev === 'data' && payload) cb(Buffer.from(payload));
      if (ev === 'end') cb();
    },
    destroy() {},
  };
  const headers = {};
  let status = 0;
  let data = null;
  const res = {
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    getHeader(k) { return headers[k.toLowerCase()]; },
  };
  const sendJson = (_res, code, obj, extraHeaders = {}) => {
    status = code;
    data = typeof obj === 'string' ? JSON.parse(obj) : obj;
    for (const [k, v] of Object.entries(extraHeaders)) headers[k.toLowerCase()] = v;
  };
  const url = new URL(`http://127.0.0.1:3210${path}`);
  const handled = await service.handleRequest(req, res, url, url.pathname, sendJson);
  assert.equal(handled, true, `expected route ${method} ${path} to be handled`);
  return { status, data, headers };
}

test('normalizeSiteNotice & publicSiteNotice sanitize XSS links, enforce tones, and hide internal fields', () => {
  assert.equal(publicSiteNotice(null), null);
  assert.equal(publicSiteNotice({ enabled: true, text: '' }), null);

  const norm = normalizeSiteNotice({
    enabled: true,
    tone: 'bogus',
    tag: '维护说明',
    text: '12月23日晚间数据采集维护已完成',
    link: 'javascript:alert(1)',
    link_text: '点我',
    updated_at: 1798064000000,
    updated_by: 'super1',
  });
  assert.equal(norm.tone, 'info');
  assert.equal(norm.link, '');
  assert.equal(norm.link_text, '');

  const pub = publicSiteNotice({
    enabled: true,
    tone: 'warn',
    tag: '数据说明',
    text: '实时采集已恢复',
    link: '/data',
    link_text: '查看数据中心',
    dismissible: true,
    updated_at: 1798064000000,
    updated_by: 'internal_admin',
  });
  assert.deepEqual(pub, {
    enabled: true,
    tone: 'warn',
    tag: '数据说明',
    text: '实时采集已恢复',
    link: '/data',
    link_text: '查看数据中心',
    dismissible: true,
    updated_at: 1798064000000,
  });
  assert.equal('updated_by' in pub, false);
});

test('site-notice endpoints enforce super_admin RBAC, link/tone validation, audit logging, and cache invalidation', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'nncm-notice-'));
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
    getClientIp: () => '127.0.0.1',
    log: () => {},
  });
  t.after(() => service.close());

  const superCookie = 'nn_admin_sid=tok_super_000000000000000000000001';
  const editorCookie = 'nn_admin_sid=tok_editor_0000000000000000000002';

  // 1. Default public read returns null
  const r0 = await invoke(service, { path: '/api/cosmos/site-notice' });
  assert.equal(r0.status, 200);
  assert.equal(r0.data.notice, null);

  // 2. Guest / editor blocked from admin endpoints
  assert.equal((await invoke(service, { path: '/api/admin/site-notice' })).status, 401);
  assert.equal((await invoke(service, { path: '/api/admin/site-notice', cookie: editorCookie })).status, 403);
  assert.equal((await invoke(service, {
    method: 'POST', path: '/api/admin/site-notice', cookie: editorCookie,
    body: { enabled: true, tone: 'warn', tag: '公告', text: '越权测试' },
  })).status, 403);

  // 3. Super admin validation errors (bad link, bad tone, empty text when enabled)
  assert.equal((await invoke(service, {
    method: 'POST', path: '/api/admin/site-notice', cookie: superCookie,
    body: { enabled: true, tone: 'warn', tag: '公告', text: '测试', link: 'javascript:alert(1)' },
  })).status, 400);
  assert.equal((await invoke(service, {
    method: 'POST', path: '/api/admin/site-notice', cookie: superCookie,
    body: { enabled: true, tone: 'neon', tag: '公告', text: '测试' },
  })).status, 400);
  assert.equal((await invoke(service, {
    method: 'POST', path: '/api/admin/site-notice', cookie: superCookie,
    body: { enabled: true, tone: 'info', tag: '公告', text: '   ' },
  })).status, 400);

  // 4. Super admin publishes notice -> immediately visible publicly + audited
  const rPub = await invoke(service, {
    method: 'POST', path: '/api/admin/site-notice', cookie: superCookie,
    body: {
      enabled: true,
      tone: 'warn',
      tag: '维护说明',
      text: '12月23日 19:42 至 12月24日 06:00 实时采集中断，现已恢复正常。',
      link: '/data',
      link_text: '查看实时数据',
      dismissible: true,
    },
  });
  assert.equal(rPub.status, 200);
  assert.equal(rPub.data.ok, true);
  assert.equal(rPub.data.notice.enabled, true);
  assert.equal(db.state.audit_logs.length, 1);

  const r1 = await invoke(service, { path: '/api/cosmos/site-notice' });
  assert.equal(r1.status, 200);
  assert.equal(r1.data.notice.tag, '维护说明');
  assert.equal(r1.data.notice.tone, 'warn');
  assert.equal(r1.data.notice.link, '/data');
  assert.equal('updated_by' in r1.data.notice, false);

  // 5. Super admin disables notice -> public returns null, admin still sees draft text
  const rOff = await invoke(service, {
    method: 'POST', path: '/api/admin/site-notice', cookie: superCookie,
    body: {
      enabled: false,
      tone: 'warn',
      tag: '维护说明',
      text: '保留草稿文案',
      link: '',
      link_text: '',
      dismissible: true,
    },
  });
  assert.equal(rOff.status, 200);
  assert.equal((await invoke(service, { path: '/api/cosmos/site-notice' })).data.notice, null);
  const rAdmin = await invoke(service, { path: '/api/admin/site-notice', cookie: superCookie });
  assert.equal(rAdmin.status, 200);
  assert.equal(rAdmin.data.notice.enabled, false);
  assert.equal(rAdmin.data.notice.text, '保留草稿文案');
});

test('homepage and /data include #siteNoticeBar with safe rendering', () => {
  for (const htmlPath of ['public/cosmos.html', 'public/index.html']) {
    const html = readFileSync(htmlPath, 'utf8');
    assert.match(html, /id="siteNoticeBar"/, `${htmlPath} missing #siteNoticeBar`);
  }
  for (const jsPath of ['public/assets/cosmos.js', 'public/assets/app.js']) {
    const js = readFileSync(jsPath, 'utf8');
    assert.match(js, /nncm_site_notice_dismissed_v1/, `${jsPath} missing shared dismiss key`);
    assert.match(js, /esc\(notice\.text\)/, `${jsPath} must escape notice text`);
  }
});
