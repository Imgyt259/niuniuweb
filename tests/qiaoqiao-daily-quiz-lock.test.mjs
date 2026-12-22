// 每日一考「答后锁定」与游客不下发答案：用内存模拟数据库验证路由行为，不依赖外部数据库。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createCosmosService } from '../cosmos.mjs';

const MEMBER_TOKEN = 'test-member-token-0123456789abcdef';

function createMemoryDb() {
  const answers = new Map(); // actor_key|day_key -> { correct, selected, memberId }
  const scores = new Map(); // actor_key -> { score, right, wrong }
  const memberRow = {
    token: MEMBER_TOKEN,
    expires_at: Date.now() + 3600 * 1000,
    id: 7,
    username: 'tester',
    username_lower: 'tester',
    display_name: 'Tester',
    huya_uid: null,
    huya_nick: '',
    huya_avatar: '',
    bound_at: 0,
    leaderboard_visibility: 'anonymous',
    profile_public: 0,
    disabled: 0,
    created_at: 1,
    last_login_at: 1,
    updated_at: 1,
  };
  const q = async (sql, params = []) => {
    if (/COUNT\(\*\) AS c FROM admin_users/.test(sql)) return { c: 1 };
    if (/COUNT\(\*\) AS c FROM wall_notes/.test(sql)) return { c: 1 };
    if (/FROM member_sessions s/.test(sql)) return params[0] === MEMBER_TOKEN ? memberRow : null;
    if (/SELECT correct, selected FROM member_daily_quiz_answers/.test(sql)) {
      const r = answers.get(params[0] + '|' + params[1]);
      return r ? { correct: r.correct, selected: r.selected } : null;
    }
    if (/SELECT score FROM member_quiz_scores/.test(sql)) {
      const r = scores.get(params[0]);
      return r ? { score: r.score } : null;
    }
    if (/INSERT INTO member_daily_quiz_answers/.test(sql)) {
      const key = params[0] + '|' + params[2];
      if (answers.has(key)) return null;
      answers.set(key, { memberId: params[1], correct: params[3], selected: params[4] });
      return { actor_key: params[0] };
    }
    return null;
  };
  const run = async (sql, params = []) => {
    if (/INSERT INTO member_quiz_scores/.test(sql)) {
      const [actorKey, , delta, right, wrong] = params;
      const cur = scores.get(actorKey) || { score: 0, right: 0, wrong: 0 };
      scores.set(actorKey, { score: cur.score + delta, right: cur.right + right, wrong: cur.wrong + wrong });
      return { changes: 1 };
    }
    return { changes: 1 };
  };
  const db = {
    qGet: (sql, ...params) => q(sql, params),
    qAll: async () => [],
    qRun: (sql, ...params) => run(sql, params),
    async withTx(fn) {
      return fn({ qGet: db.qGet, qAll: db.qAll, qRun: db.qRun });
    },
  };
  return { db, answers, scores, memberRow };
}

test('每日一考：游客不下发标准答案，会员答后锁定且重复提交返回首次结果', async (t) => {
  const { db, answers, scores, memberRow } = createMemoryDb();
  const origNow = Date.now();
  t.mock.method(Date, 'now', () => origNow);
  const dataDir = await mkdtemp(path.join(tmpdir(), 'qiaoqiao-quiz-lock-'));
  await mkdir(path.join(dataDir, 'exam-private'));
  await writeFile(
    path.join(dataDir, 'exam-private', 'qiaoqiao-quiz-bank.json'),
    JSON.stringify({
      questions: [
        { id: 'test-only', question: '请选择', type: 'single', options: { A: '甲', B: '乙' }, answer: 'B', answer_text: '乙' },
      ],
    })
  );
  const service = await createCosmosService({
    db,
    dataDir,
    log: () => {},
    checkRateLimit: () => true,
    getClientIp: () => '127.0.0.1',
    getLiveOverviewToday: () => [],
  });
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const handled = await service.handleRequest(req, res, url, url.pathname, (response, status, data, headers = {}) => {
      response.writeHead(status, { 'Content-Type': 'application/json', ...headers });
      response.end(JSON.stringify(data));
    });
    if (!handled) res.writeHead(404).end('{}');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    service.close();
    await rm(dataDir, { recursive: true, force: true });
  });

  const call = async (token, body, pathname = '/api/member/quiz-question') => {
    const response = await fetch(baseUrl + pathname, {
      method: body ? 'POST' : 'GET',
      headers: {
        origin: baseUrl,
        'content-type': 'application/json',
        ...(token ? { cookie: 'nn_member_sid=' + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(5000),
    });
    return { ...(await response.json()), status: response.status, cacheControl: response.headers.get('cache-control') };
  };

  // 游客：题面不含答案；GET 与 POST 响应都不含答案字段或答案文本
  const guestToday = await call('', null);
  assert.equal(guestToday.status, 200);
  assert.equal(guestToday.logged_in, false);
  assert.equal(guestToday.answered, undefined);
  assert.equal(guestToday.correct_answer, undefined);
  assert.equal(guestToday.correct_text, undefined);
  assert.ok(!JSON.stringify(guestToday).includes('answer'));
  const question = guestToday.question;
  assert.deepEqual(question, { id: 'test-only', type: 'single', question: '请选择', options: { A: '甲', B: '乙' } });
  const body = { qid: question.id, day_key: guestToday.day_key, answer: 'B' };

  const guestRight = await call('', body, '/api/member/quiz-question/answer');
  assert.equal(guestRight.status, 200);
  assert.equal(guestRight.logged_in, false);
  assert.equal(guestRight.correct, true);
  assert.equal(guestRight.delta, 0);
  assert.equal(guestRight.reward, 0);
  assert.equal(guestRight.correct_answer, undefined);
  assert.equal(guestRight.correct_text, undefined);
  assert.ok(!JSON.stringify(guestRight).includes('"B. 乙"'));
  const guestWrong = await call('', { ...body, answer: 'A' }, '/api/member/quiz-question/answer');
  assert.equal(guestWrong.correct, false);
  assert.equal(guestWrong.correct_answer, undefined);
  assert.equal(guestWrong.correct_text, undefined);
  assert.equal(answers.size, 0);

  // 会员：首次进入未作答；答错后锁定并返回正确答案；刷新后仍锁定
  const memberBefore = await call(MEMBER_TOKEN, null);
  assert.equal(memberBefore.logged_in, true);
  assert.equal(memberBefore.answered, undefined);
  assert.equal(memberBefore.correct_answer, undefined);

  const memberWrong = await call(MEMBER_TOKEN, { ...body, answer: 'A' }, '/api/member/quiz-question/answer');
  assert.equal(memberWrong.status, 200);
  assert.equal(memberWrong.logged_in, true);
  assert.equal(memberWrong.correct, false);
  assert.equal(memberWrong.already, false);
  assert.equal(memberWrong.already_scored, false);
  assert.equal(memberWrong.delta, -1);
  assert.equal(memberWrong.score, -1);
  assert.equal(memberWrong.reward, 0);
  assert.equal(memberWrong.correct_answer, 'B');
  assert.equal(memberWrong.correct_text, 'B. 乙');
  assert.equal(answers.size, 1);
  assert.equal(scores.get('m:7').score, -1);

  const memberLocked = await call(MEMBER_TOKEN, null);
  assert.equal(memberLocked.answered, true);
  assert.equal(memberLocked.correct, false);
  assert.equal(memberLocked.selected, 'A');
  assert.equal(memberLocked.correct_answer, 'B');
  assert.equal(memberLocked.correct_text, 'B. 乙');

  // 重复提交正确答案：不重新判题、不重复计分，仍返回首次（答错）结果
  const retry = await call(MEMBER_TOKEN, body, '/api/member/quiz-question/answer');
  assert.equal(retry.status, 200);
  assert.equal(retry.already, true);
  assert.equal(retry.already_scored, true);
  assert.equal(retry.correct, false);
  assert.equal(retry.delta, 0);
  assert.equal(retry.score, -1);
  assert.equal(retry.reward, 0);
  assert.equal(answers.size, 1);
  assert.equal(scores.get('m:7').score, -1);
  assert.equal(memberRow.id, 7);
});
