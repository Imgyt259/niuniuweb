// ihu考试 · 真实 PostgreSQL 集成测试：只在独立测试库运行（QIAO_TEST_DATABASE_URL）。
// 覆盖：initPgSchema 重复执行、游客 401 不写库、组卷排除当日每日一考题目、start/answer/end 真实写入与事务、
// 排行榜 SQL（DISTINCT ON + LIMIT + 单行 me + 会员过滤）、个人最佳。
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const connectionString = process.env.QIAO_TEST_DATABASE_URL;

const BANK = {
  questions: [
    { id: 'db-single-1', type: 'single', question: '数据库测试单选一', options: { A: '甲', B: '乙' }, answer: 'B', answer_text: '乙' },
    { id: 'db-single-2', type: 'single', question: '数据库测试单选二', options: { A: '甲', B: '乙', C: '丙' }, answer: 'C', answer_text: '丙' },
    { id: 'db-multi-1', type: 'multiple', question: '数据库测试多选', options: { A: '一', B: '二', C: '三' }, answer: 'AC', answer_text: '一 / 三' },
  ],
};
const byId = new Map(BANK.questions.map((q) => [q.id, q]));

function correctLetters(q) {
  const raw = byId.get(q.qid);
  return [...raw.answer].map((k) => Object.keys(q.options).find((L) => q.options[L] === raw.options[k])).sort().join('');
}
function wrongSelection(q) {
  const right = correctLetters(q);
  const wrong = Object.keys(q.options).find((L) => !right.includes(L));
  return wrong || right.slice(0, Math.max(1, right.length - 1));
}

test('ihu考试 · 真实 PostgreSQL 写入与排行榜', { skip: !connectionString }, async (t) => {
  const { createDbPool, initPgSchema } = await import('../db.mjs');
  const { createCosmosService } = await import('../cosmos.mjs');
  const base = createDbPool({ connectionString });
  const schema = 'ihu_' + randomBytes(8).toString('hex');
  await base.pool.query('CREATE SCHEMA ' + schema);
  const url = new URL(connectionString);
  url.searchParams.set('options', '-c search_path=' + schema + ',public');
  const db = createDbPool({ connectionString: url.href });
  const dataDir = await mkdtemp(path.join(tmpdir(), 'qiaoqiao-ihu-db-'));
  let service, server;
  t.after(async () => {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    service?.close();
    await db.pool.end();
    await base.pool.query('DROP SCHEMA ' + schema + ' CASCADE');
    await base.pool.end();
    await rm(dataDir, { recursive: true, force: true });
  });
  await initPgSchema(db);
  await initPgSchema(db);
  const cols = await db.qAll(
    "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = ? AND table_name = 'member_quiz_test_rounds'",
    schema
  );
  const colNames = cols.map((c) => c.column_name);
  for (const name of ['round_key', 'actor_key', 'member_id', 'seed', 'question_count', 'order_sig', 'answered_count', 'right_count', 'wrong_count', 'first_answered_at', 'duration_ms', 'status', 'created_at', 'finished_at']) {
    assert.ok(colNames.includes(name), '缺列 ' + name);
  }
  await mkdir(path.join(dataDir, 'exam-private'));
  await writeFile(path.join(dataDir, 'exam-private', 'qiaoqiao-quiz-bank.json'), JSON.stringify(BANK));
  service = await createCosmosService({
    db,
    dataDir,
    log: () => {},
    checkRateLimit: () => true,
    getClientIp: () => '127.0.0.1',
    getLiveOverviewToday: () => [],
  });
  server = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const handled = await service.handleRequest(req, res, u, u.pathname, (response, status, data, headers = {}) => {
      response.writeHead(status, { 'Content-Type': 'application/json', ...headers });
      response.end(JSON.stringify(data));
    });
    if (!handled) res.writeHead(404).end('{}');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = 'http://127.0.0.1:' + server.address().port;

  const account = async (name) => (await db.qGet(
    "INSERT INTO member_users(username,username_lower,password_hash,created_at) VALUES (?,?,'unused',?) RETURNING id",
    name, name, Date.now()
  )).id;
  const a = await account('alpha');
  const b = await account('beta');
  const session = async (id) => {
    const token = randomBytes(24).toString('hex');
    await db.qRun('INSERT INTO member_sessions(token,member_id,expires_at,created_at) VALUES (?,?,?,?)', token, id, Date.now() + 600000, Date.now());
    return token;
  };
  const tokenA = await session(a);
  const tokenB = await session(b);
  const call = async (token, body, pathname) => {
    const response = await fetch(baseUrl + pathname, {
      method: body === null ? 'GET' : 'POST',
      headers: {
        origin: baseUrl,
        'content-type': 'application/json',
        ...(token ? { cookie: 'nn_member_sid=' + token } : {}),
      },
      body: body === null ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    return { ...(await response.json()), status: response.status };
  };
  // 当日每日一考题目从题库中排除：3 道选择题只考剩下的 2 道
  const dq = await call(null, null, '/api/member/quiz-question');
  const dailyQid = dq.question && dq.question.id;
  assert.ok(BANK.questions.some((q) => q.id === dailyQid), '当日每日一考必为题库中的一题');
  const examIds = BANK.questions.map((q) => q.id).filter((id) => id !== dailyQid);
  const total = examIds.length;
  assert.equal(total, 2);

  // 游客三接口均 401，不写库、不下发答案
  for (const [pathname, body] of [
    ['/api/member/quiz-test/start', {}],
    ['/api/member/quiz-test/answer', { round_id: 'a'.repeat(32), qid: 'db-single-1', selected: 'A' }],
    ['/api/member/quiz-test/end', { round_id: 'a'.repeat(32) }],
  ]) {
    const guestRes = await call(null, body, pathname);
    assert.equal(guestRes.status, 401, pathname);
    assert.equal(guestRes.login_required, true);
  }
  assert.equal(Number((await db.qGet('SELECT COUNT(*)::int AS c FROM member_quiz_test_rounds')).c), 0, '游客请求不产生回合行');

  const runRound = async (token, correctCount) => {
    const start = await call(token, {}, '/api/member/quiz-test/start');
    assert.equal(start.status, 200);
    assert.equal(start.total, total);
    let q = start.question;
    let res = null;
    for (let i = 0; i < total; i++) {
      assert.notEqual(q.qid, dailyQid, '考试不出现当日每日一考题目');
      res = await call(token, {
        round_id: start.round_id,
        qid: q.qid,
        selected: i < correctCount ? correctLetters(q) : wrongSelection(q),
      }, '/api/member/quiz-test/answer');
      assert.equal(res.status, 200);
      q = res.next;
    }
    assert.equal(res.finished, true);
    assert.equal(res.right, correctCount);
    return res;
  };

  const endA = await runRound(tokenA, total);
  assert.ok(endA.duration_ms >= 0);
  const endB = await runRound(tokenB, 1);

  const rows = await db.qAll('SELECT actor_key, member_id, status, answered_count, right_count, wrong_count, duration_ms FROM member_quiz_test_rounds ORDER BY id');
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => [r.actor_key, Number(r.member_id), r.status, r.answered_count, r.right_count, r.wrong_count]), [
    ['m:' + a, Number(a), 'completed', total, total, 0],
    ['m:' + b, Number(b), 'completed', total, 1, total - 1],
  ]);

  const lbA = await call(tokenA, null, '/api/member/quiz-test/leaderboard?limit=20');
  assert.equal(lbA.status, 200);
  assert.deepEqual(lbA.items.map((it) => [it.rank, it.correct, it.total, it.is_me]), [
    [1, total, total, true],
    [2, 1, total, false],
  ]);
  assert.equal(lbA.me.rank, 1);
  assert.ok(!/actor_key|member_id|m:\d/.test(JSON.stringify(lbA)));

  // A 再完成一轮但只对 1 题：个人最佳保持 3 题
  const second = await runRound(tokenA, 1);
  assert.equal(second.right, 1);
  const lbA2 = await call(tokenA, null, '/api/member/quiz-test/leaderboard?limit=20');
  assert.equal(lbA2.items[0].correct, total);
  assert.equal(lbA2.items[0].is_me, true);
  assert.equal(lbA2.me.correct, total);
  assert.equal(lbA2.me.duration_ms, lbA.me.duration_ms);

  // 提前结束不产生可上榜记录（ended），但轮次行保留用于排障
  const s3 = await call(tokenB, {}, '/api/member/quiz-test/start');
  const a31 = await call(tokenB, { round_id: s3.round_id, qid: s3.question.qid, selected: correctLetters(s3.question) }, '/api/member/quiz-test/answer');
  assert.equal(a31.status, 200);
  const ended = await call(tokenB, { round_id: s3.round_id }, '/api/member/quiz-test/end');
  assert.equal(ended.status, 200);
  assert.equal(ended.ended, true);
  const endedRow = await db.qGet('SELECT status, answered_count FROM member_quiz_test_rounds WHERE round_key = ?', s3.round_id);
  assert.equal(endedRow.status, 'ended');
  assert.equal(endedRow.answered_count, 1);
  const late = await call(tokenB, { round_id: s3.round_id, qid: a31.next.qid, selected: correctLetters(a31.next) }, '/api/member/quiz-test/answer');
  assert.equal(late.status, 409);
});
