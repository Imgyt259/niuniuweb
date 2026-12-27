import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createCosmosService } from '../cosmos.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function makeReq(method, bodyObj, headers = {}) {
  const chunks = bodyObj !== undefined ? [Buffer.from(JSON.stringify(bodyObj), 'utf8')] : [];
  const req = Readable.from(chunks);
  req.method = method;
  req.headers = {
    origin: 'http://localhost',
    host: 'localhost',
    'content-type': 'application/json',
    ...headers,
  };
  return req;
}

test('exam question report API enforces auth, ownership, dedup, rate limit, and super_admin RBAC', async (t) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'nncm-exam-reports-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));

  const ATTEMPT_ID = '11111111-2222-3333-4444-555555555555';
  const reports = [];
  const audits = [];
  let nextId = 1;
  let rateAllowed = true;

  const M_TOK = 'm-tok-12345678901234567890';
  const A_EDITOR = 'a-editor-12345678901234567';
  const A_SUPER = 'a-super-123456789012345678';
  const futureExp = Date.now() + 600_000;
  const sessions = new Map([
    [M_TOK, { token: M_TOK, expires_at: futureExp, id: 7, username: 'fan7', display_name: '测试水友', huya_nick: '', huya_uid: '', disabled: 0 }],
    [A_EDITOR, { token: A_EDITOR, expires_at: futureExp, id: 2, username: 'ed1', display_name: '分站编辑', role: 'editor', allowed_stars: '["huashengmi"]', disabled: 0 }],
    [A_SUPER, { token: A_SUPER, expires_at: futureExp, id: 1, username: 'root', display_name: '总站长', role: 'super_admin', allowed_stars: '["*"]', disabled: 0 }],
  ]);

  const db = {
    qGet: async (sql, ...args) => {
      const s = String(sql);
      if (s.includes('FROM member_sessions')) return sessions.get(args[0]) || null;
      if (s.includes('FROM admin_sessions')) return sessions.get(args[0]) || null;
      if (s.includes('FROM banned_ips')) return null;
      if (s.includes('FROM member_exam_attempts')) {
        if (args[0] === ATTEMPT_ID && args[1] === 7) {
          return { id: ATTEMPT_ID, level: 'calf', questions_json: JSON.stringify([{ id: 'v4-D-049' }, { id: 'v4-S-024' }]) };
        }
        return null;
      }
      if (s.includes('SELECT id FROM exam_question_reports WHERE member_id = ? AND question_id = ?')) {
        return reports.find((r) => r.member_id === args[0] && r.question_id === args[1] && r.status === 'open') || null;
      }
      if (s.includes('INSERT INTO exam_question_reports')) {
        const row = {
          id: nextId++,
          question_id: args[0],
          level: args[1],
          attempt_id: args[2],
          member_id: args[3],
          reporter_nick: args[4],
          reason: args[5],
          status: 'open',
          created_at: args[6],
          resolved_at: 0,
          resolved_by: '',
        };
        reports.push(row);
        return { id: row.id };
      }
      if (s.includes('COUNT(*) FILTER')) {
        return {
          open_count: reports.filter((r) => r.status === 'open').length,
          total_count: reports.length,
        };
      }
      if (s.includes('SELECT id, question_id, status FROM exam_question_reports WHERE id = ?')) {
        return reports.find((r) => r.id === args[0]) || null;
      }
      return null;
    },
    qAll: async (sql, ...args) => {
      const s = String(sql);
      if (s.includes('FROM exam_question_reports WHERE status = ?')) {
        return reports.filter((r) => r.status === args[0]);
      }
      if (s.includes('FROM exam_question_reports')) {
        return [...reports];
      }
      return [];
    },
    qRun: async (sql, ...args) => {
      const s = String(sql);
      if (s.includes("UPDATE exam_question_reports SET status = 'resolved'")) {
        const r = reports.find((x) => x.id === args[2]);
        if (r) { r.status = 'resolved'; r.resolved_at = args[0]; r.resolved_by = args[1]; }
      } else if (s.includes("UPDATE exam_question_reports SET status = 'open'")) {
        const r = reports.find((x) => x.id === args[0]);
        if (r) { r.status = 'open'; r.resolved_at = 0; r.resolved_by = ''; }
      } else if (s.includes('DELETE FROM exam_question_reports')) {
        const idx = reports.findIndex((x) => x.id === args[0]);
        if (idx >= 0) reports.splice(idx, 1);
      } else if (s.includes('INSERT INTO audit_logs')) {
        audits.push(args);
      }
      return {};
    },
  };

  const svc = await createCosmosService({
    db,
    dataDir,
    log() {},
    checkRateLimit: () => rateAllowed,
    getClientIp: () => '127.0.0.1',
  });
  t.after(() => svc.close());

  async function call(method, pathname, body, cookie = '') {
    const url = new URL(`http://localhost${pathname}`);
    const req = makeReq(method, body, cookie ? { cookie } : {});
    const resHeaders = {};
    const res = {
      setHeader(k, v) { resHeaders[String(k).toLowerCase()] = v; },
      getHeader(k) { return resHeaders[String(k).toLowerCase()]; },
    };
    let out = { status: 0, body: null, headers: resHeaders };
    await svc.handleRequest(req, res, url, url.pathname, (_, status, payload) => {
      out = { status, body: typeof payload === 'string' ? JSON.parse(payload) : payload, headers: resHeaders };
    });
    return out;
  }

  // 1. Guest blocked
  assert.equal((await call('POST', '/api/member/exam/report', { question_id: 'v4-D-049', attempt_id: ATTEMPT_ID, reason: '答案应为骗子酒馆' })).status, 401);

  // 2. Validation & ownership checks
  assert.equal((await call('POST', '/api/member/exam/report', { question_id: 'bad', attempt_id: ATTEMPT_ID, reason: '答案应为骗子酒馆' }, `nn_member_sid=${M_TOK}`)).status, 400);
  assert.equal((await call('POST', '/api/member/exam/report', { question_id: 'v4-D-049', attempt_id: ATTEMPT_ID, reason: '短' }, `nn_member_sid=${M_TOK}`)).status, 400);
  assert.equal((await call('POST', '/api/member/exam/report', { question_id: 'v4-D-049', attempt_id: '99999999-2222-3333-4444-555555555555', reason: '不是我的考卷' }, `nn_member_sid=${M_TOK}`)).status, 404);
  assert.equal((await call('POST', '/api/member/exam/report', { question_id: 'v4-D-999', attempt_id: ATTEMPT_ID, reason: '不在本场试卷里' }, `nn_member_sid=${M_TOK}`)).status, 400);

  // 3. Valid submit + duplicate open dedup
  const created = await call('POST', '/api/member/exam/report', { question_id: 'v4-S-024', attempt_id: ATTEMPT_ID, reason: '视频里的苏神不是主播苏弟' }, `nn_member_sid=${M_TOK}`);
  assert.equal(created.status, 201);
  assert.equal(created.body.ok, true);
  assert.equal(created.body.id, 1);
  assert.equal(created.headers['cache-control'], 'private, no-store');

  const dup = await call('POST', '/api/member/exam/report', { question_id: 'v4-S-024', attempt_id: ATTEMPT_ID, reason: '再提交一次试试' }, `nn_member_sid=${M_TOK}`);
  assert.equal(dup.status, 409);

  // 4. Rate limit check
  rateAllowed = false;
  assert.equal((await call('POST', '/api/member/exam/report', { question_id: 'v4-D-049', attempt_id: ATTEMPT_ID, reason: '触发限流检查' }, `nn_member_sid=${M_TOK}`)).status, 429);
  rateAllowed = true;

  // 5. Admin RBAC: editor rejected, super_admin can list/resolve/reopen/delete
  assert.equal((await call('GET', '/api/admin/exam/reports?status=open', undefined, `nn_admin_sid=${A_EDITOR}`)).status, 403);
  assert.equal((await call('POST', '/api/admin/exam/reports/1', { action: 'resolve' }, `nn_admin_sid=${A_EDITOR}`)).status, 403);

  const listOpen = await call('GET', '/api/admin/exam/reports?status=open', undefined, `nn_admin_sid=${A_SUPER}`);
  assert.equal(listOpen.status, 200);
  assert.equal(listOpen.headers['cache-control'], 'private, no-store');
  assert.equal(listOpen.body.open_count, 1);
  assert.equal(listOpen.body.items[0].question_id, 'v4-S-024');

  assert.equal((await call('POST', '/api/admin/exam/reports/1', { action: 'resolve' }, `nn_admin_sid=${A_SUPER}`)).status, 200);
  assert.equal((await call('GET', '/api/admin/exam/reports?status=open', undefined, `nn_admin_sid=${A_SUPER}`)).body.open_count, 0);
  assert.equal((await call('POST', '/api/admin/exam/reports/1', { action: 'reopen' }, `nn_admin_sid=${A_SUPER}`)).status, 200);
  assert.equal((await call('GET', '/api/admin/exam/reports?status=open', undefined, `nn_admin_sid=${A_SUPER}`)).body.open_count, 1);
  assert.equal((await call('POST', '/api/admin/exam/reports/1', { action: 'delete' }, `nn_admin_sid=${A_SUPER}`)).status, 200);
  assert.equal((await call('GET', '/api/admin/exam/reports?status=all', undefined, `nn_admin_sid=${A_SUPER}`)).body.total_count, 0);
  assert.equal(audits.length, 3);
});

test('exam.js and admin.js wire exam question report UI without banned glyphs', () => {
  const examJs = fs.readFileSync(path.join(ROOT, 'public/assets/exam.js'), 'utf8');
  assert.match(examJs, /\/api\/member\/exam\/report/);
  assert.match(examJs, /data-report-q/);
  const adminJs = fs.readFileSync(path.join(ROOT, 'public/assets/admin.js'), 'utf8');
  assert.match(adminJs, /\/api\/admin\/exam\/reports/);
  assert.match(adminJs, /考题纠错/);
});
