// ihu考试（服务端出题 + 判题 + 计时 + 排行榜）：用内存模拟数据库验证路由行为，不依赖外部数据库。
// 覆盖：仅登录会员可参加（游客 start/answer/end 均 401 且不写库）、组卷排除当日每日一考题目、
// 私有题库不外泄答案/下一题不含答案、选项与题目顺序服务端打乱、会员答完全部题目才上榜、
// 服务端计时、提前结束不上榜、重复/并发提交不重复计分、跨账号不可续答、题库缺失 503、排行榜最佳与隐私脱敏。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createCosmosService } from '../cosmos.mjs';

const TOKEN_A = 'test-member-token-a-0123456789abcdef';
const TOKEN_B = 'test-member-token-b-0123456789abcdef';
const TOKEN_C = 'test-member-token-c-0123456789abcdef';

const BANK = {
  questions: [
    { id: 'test-single-1', type: 'single', question: '第一题（单）', options: { A: '甲', B: '乙', C: '丙' }, answer: 'B', answer_text: '乙' },
    { id: 'test-single-2', type: 'single', question: '第二题（单）', options: { A: '东', B: '南', C: '西', D: '北' }, answer: 'D', answer_text: '北' },
    { id: 'test-multi-1', type: 'multiple', question: '第三题（多）', options: { A: '一', B: '二', C: '三' }, answer: 'AC', answer_text: '一 / 三' },
    { id: 'test-multi-2', type: 'multiple', question: '第四题（多）', options: { A: '红', B: '绿', C: '蓝', D: '白' }, answer: 'BD', answer_text: '绿 / 白' },
    { id: 'test-word', type: 'word', question: '文字题不参与 ihu 考试', answer_text: '示例' },
  ],
};
const BANK_BY_ID = new Map(BANK.questions.map((q) => [q.id, q]));

function createMemoryDb() {
  const users = new Map([
    [7, { id: 7, username: 'tester', display_name: 'Tester', huya_uid: null, leaderboard_visibility: 'masked', disabled: 0, huya_nick: '', huya_avatar: '', bound_at: 0, profile_public: 0, created_at: 1, last_login_at: 1, updated_at: 1 }],
    [8, { id: 8, username: 'second', display_name: '二五仔', huya_uid: null, leaderboard_visibility: 'public', disabled: 0, huya_nick: '', huya_avatar: '', bound_at: 0, profile_public: 0, created_at: 1, last_login_at: 1, updated_at: 1 }],
    [9, { id: 9, username: 'ghost', display_name: '隐身人', huya_uid: null, leaderboard_visibility: 'anonymous', disabled: 0, huya_nick: '', huya_avatar: '', bound_at: 0, profile_public: 0, created_at: 1, last_login_at: 1, updated_at: 1 }],
  ]);
  const sessions = new Map([[TOKEN_A, 7], [TOKEN_B, 8], [TOKEN_C, 9]]);
  const hiddenUids = new Set();
  const rounds = new Map();
  const roundsByKey = new Map();
  let nextRoundId = 1;

  const rankedBest = () => {
    const best = new Map();
    for (const r of rounds.values()) {
      if (r.status !== 'completed' || r.member_id == null) continue;
      const u = users.get(Number(r.member_id));
      if (!u || Number(u.disabled) || (u.huya_uid && hiddenUids.has(u.huya_uid))) continue;
      const cur = best.get(u.id);
      const better = !cur || r.right_count > cur.right_count
        || (r.right_count === cur.right_count && (r.duration_ms < cur.duration_ms
          || (r.duration_ms === cur.duration_ms && (r.finished_at < cur.finished_at
            || (r.finished_at === cur.finished_at && r.id < cur.id)))));
      if (better) best.set(u.id, r);
    }
    return [...best.values()].sort((a, b) =>
      Number(b.right_count) - Number(a.right_count)
      || Number(a.duration_ms) - Number(b.duration_ms)
      || Number(a.finished_at) - Number(b.finished_at)
      || Number(a.member_id) - Number(b.member_id)
    );
  };

  const stats = { rankCountQueries: 0, mineQueries: 0 };
  let topQueryDelayHook = null;

  const qGet = async (sql, params = []) => {
    const s = sql.replace(/\s+/g, ' ').trim();
    if (/COUNT\(\*\) AS c FROM admin_users/.test(s)) return { c: 1 };
    if (/COUNT\(\*\) AS c FROM wall_notes/.test(s)) return { c: 1 };
    if (/FROM member_sessions s/.test(s)) {
      const id = sessions.get(params[0]);
      const u = id ? users.get(id) : null;
      if (!u) return null;
      return {
        token: params[0], expires_at: 8000000000000,
        id: u.id, username: u.username, username_lower: u.username.toLowerCase(), display_name: u.display_name,
        huya_uid: u.huya_uid, huya_nick: u.huya_nick, huya_avatar: u.huya_avatar, bound_at: u.bound_at,
        leaderboard_visibility: u.leaderboard_visibility, profile_public: u.profile_public, disabled: u.disabled,
        created_at: u.created_at, last_login_at: u.last_login_at, updated_at: u.updated_at,
      };
    }
    if (/SELECT order_sig FROM member_quiz_test_rounds/.test(s)) {
      const list = [...rounds.values()].filter((r) => r.actor_key === params[0]).sort((a, b) => b.id - a.id);
      return list.length ? { order_sig: list[0].order_sig } : null;
    }
    if (/SELECT \* FROM member_quiz_test_rounds WHERE round_key = \?/.test(s)) {
      const r = roundsByKey.get(params[0]);
      return r ? { ...r } : null;
    }
    if (/WHERE r\.member_id = \? AND r\.status = 'completed'/.test(s) && /LIMIT 1/.test(s)) {
      stats.mineQueries++;
      const memberId = Number(params[0]);
      const u = users.get(memberId);
      if (!u || Number(u.disabled) || (u.huya_uid && hiddenUids.has(u.huya_uid))) return null;
      const list = rankedBest();
      const r = list.find((it) => Number(it.member_id) === memberId);
      if (!r) return null;
      return {
        right_count: r.right_count, question_count: r.question_count, duration_ms: r.duration_ms, finished_at: r.finished_at,
        username: u.username, display_name: u.display_name, leaderboard_visibility: u.leaderboard_visibility,
      };
    }
    if (/SELECT COUNT\(\*\)::int AS c FROM \(/.test(s) && /b\.right_count > \?/.test(s)) {
      stats.rankCountQueries++;
      const [rc, , dm, , , fa, , , , mid] = params.map(Number);
      const list = rankedBest();
      const c = list.filter((b) =>
        Number(b.right_count) > rc
        || (Number(b.right_count) === rc && Number(b.duration_ms) < dm)
        || (Number(b.right_count) === rc && Number(b.duration_ms) === dm && Number(b.finished_at) < fa)
        || (Number(b.right_count) === rc && Number(b.duration_ms) === dm && Number(b.finished_at) === fa && Number(b.member_id) < mid)
      ).length;
      return { c };
    }
    return null;
  };

  const qRun = async (sql, params = []) => {
    const s = sql.replace(/\s+/g, ' ').trim();
    if (s.includes("SET status = 'abandoned', finished_at = ? WHERE actor_key = ? AND status = 'active'")) {
      const [finishedAt, actorKey] = params;
      let changes = 0;
      for (const r of rounds.values()) {
        if (r.actor_key === actorKey && r.status === 'active') { r.status = 'abandoned'; r.finished_at = finishedAt; changes++; }
      }
      return { changes };
    }
    if (s.includes('DELETE FROM member_quiz_test_rounds') && s.includes('WHERE id IN') && s.includes('LIMIT 500')) {
      const [cutoff] = params;
      let removed = 0;
      for (const [id, r] of [...rounds]) {
        if (removed >= 500) break;
        if (r.created_at < cutoff && (r.status !== 'completed' || r.member_id == null)) {
          rounds.delete(id);
          roundsByKey.delete(r.round_key);
          removed++;
        }
      }
      return { changes: removed };
    }
    if (s.startsWith('INSERT INTO member_quiz_test_rounds')) {
      const [round_key, actor_key, member_id, seed, question_count, order_sig, created_at] = params;
      const row = {
        id: nextRoundId++, round_key, actor_key, member_id, seed, question_count, order_sig,
        answered_count: 0, right_count: 0, wrong_count: 0, first_answered_at: 0, duration_ms: 0,
        status: 'active', created_at, finished_at: 0,
      };
      rounds.set(row.id, row);
      roundsByKey.set(round_key, row);
      return { changes: 1 };
    }
    if (s.includes('SET answered_count = ?, right_count = ?, wrong_count = ?, first_answered_at = ?')) {
      const [answered_count, right_count, wrong_count, first_answered_at, duration_ms, status, finished_at, id] = params;
      const r = rounds.get(Number(id));
      if (r) Object.assign(r, { answered_count, right_count, wrong_count, first_answered_at, duration_ms, status, finished_at });
      return { changes: r ? 1 : 0 };
    }
    if (s.includes("SET status = 'abandoned', finished_at = ? WHERE id = ?")) {
      const [finished_at, id] = params;
      const r = rounds.get(Number(id));
      if (r) Object.assign(r, { status: 'abandoned', finished_at });
      return { changes: r ? 1 : 0 };
    }
    if (s.includes('SET status = ?, duration_ms = ?, finished_at = ? WHERE id = ?')) {
      const [status, duration_ms, finished_at, id] = params;
      const r = rounds.get(Number(id));
      if (r) Object.assign(r, { status, duration_ms, finished_at });
      return { changes: r ? 1 : 0 };
    }
    return { changes: 0 };
  };

  const qAll = async (sql) => {
    const s = sql.replace(/\s+/g, ' ').trim();
    if (s.includes('FROM member_quiz_test_rounds r JOIN member_users u')) {
      if (topQueryDelayHook) {
        const hook = topQueryDelayHook;
        topQueryDelayHook = null;
        await hook();
      }
      const limited = /LIMIT 20/.test(s);
      const list = rankedBest();
      return (limited ? list.slice(0, 20) : list).map((r) => {
        const u = users.get(Number(r.member_id));
        return {
          member_id: r.member_id, right_count: r.right_count, question_count: r.question_count,
          duration_ms: r.duration_ms, finished_at: r.finished_at,
          username: u.username, display_name: u.display_name, leaderboard_visibility: u.leaderboard_visibility,
        };
      });
    }
    return [];
  };

  const api = {
    qGet: (sql, ...params) => qGet(sql, params),
    qAll: (sql, ...params) => qAll(sql, params),
    qRun: (sql, ...params) => qRun(sql, params),
  };
  let txChain = Promise.resolve();
  const withTx = (fn) => {
    const p = txChain.then(() => fn(api));
    txChain = p.catch(() => {});
    return p;
  };
  return {
    db: { ...api, withTx },
    rounds,
    users,
    hiddenUids,
    stats,
    setTopQueryDelayHook: (fn) => { topQueryDelayHook = fn; },
  };
}

async function setupService(t, { bank = BANK, dataDir: givenDir } = {}) {
  const dataDir = givenDir || await mkdtemp(path.join(tmpdir(), 'qiaoqiao-ihu-'));
  if (bank) {
    await mkdir(path.join(dataDir, 'exam-private'), { recursive: true });
    await writeFile(path.join(dataDir, 'exam-private', 'qiaoqiao-quiz-bank.json'), JSON.stringify(bank));
  }
  const mem = createMemoryDb();
  const service = await createCosmosService({
    db: mem.db,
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
  if (!givenDir) {
    t.after(async () => {
      await new Promise((resolve) => server.close(resolve));
      service.close();
      await rm(dataDir, { recursive: true, force: true });
    });
  } else {
    t.after(async () => {
      await new Promise((resolve) => server.close(resolve));
      service.close();
    });
  }
  return { baseUrl, mem, dataDir };
}

function makeClient(baseUrl) {
  function parseSetCookie(res) {
    const list = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    return list;
  }
  return async function call(session, body, pathname) {
    const headers = { origin: baseUrl, 'content-type': 'application/json' };
    const cookies = [];
    if (session.token) cookies.push('nn_member_sid=' + session.token);
    if (session.gid) cookies.push('nn_quiz_gid=' + session.gid);
    if (cookies.length) headers.cookie = cookies.join('; ');
    const response = await fetch(baseUrl + pathname, {
      method: body === null ? 'GET' : 'POST',
      headers,
      body: body === null ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    for (const c of parseSetCookie(response)) {
      const m = /^nn_quiz_gid=([^;]+)/.exec(c);
      if (m) session.gid = m[1];
    }
    const data = await response.json();
    return { ...data, status: response.status, cacheControl: response.headers.get('cache-control') };
  };
}

function correctLettersFor(q) {
  const raw = BANK_BY_ID.get(q.qid);
  return [...raw.answer].map((k) => Object.keys(q.options).find((L) => q.options[L] === raw.options[k])).sort().join('');
}
function wrongSelectionFor(q) {
  const right = correctLettersFor(q);
  const wrong = Object.keys(q.options).find((L) => !right.includes(L));
  if (wrong) return wrong;
  // 多选题所有选项都正确时，少选一个即为错
  return right.slice(0, Math.max(1, right.length - 1));
}

// 当日 ihu 考试应有题集：题库全部选择题排除当日每日一考题目
async function examExpectation(call, bank = BANK) {
  const dq = await call({}, null, '/api/member/quiz-question');
  const dailyQid = dq.question && dq.question.id;
  const choiceIds = bank.questions
    .filter((q) => ['single', 'multiple'].includes(q.type))
    .map((q) => q.id);
  const expectedIds = choiceIds.filter((id) => id !== dailyQid);
  return { dailyQid, dailyIsChoice: choiceIds.includes(dailyQid), expectedIds: expectedIds.length ? expectedIds : choiceIds };
}

test('ihu考试：游客不能参加，start/answer/end 均 401 且不写库、不下发答案，仅可查看排行榜', async (t) => {
  const { baseUrl, mem } = await setupService(t);
  const call = makeClient(baseUrl);
  const guest = {};

  for (const [pathname, body] of [
    ['/api/member/quiz-test/start', {}],
    ['/api/member/quiz-test/answer', { round_id: 'a'.repeat(32), qid: 'test-single-1', selected: 'A' }],
    ['/api/member/quiz-test/end', { round_id: 'a'.repeat(32) }],
  ]) {
    const res = await call(guest, body, pathname);
    assert.equal(res.status, 401, pathname);
    assert.equal(res.cacheControl, 'private, no-store');
    assert.equal(res.login_required, true);
    assert.ok(!/questions|correct_answer|correct_text|"answer"/i.test(JSON.stringify(res)), '401 不含题库或答案字段');
    assert.deepEqual(Object.keys(res).sort(), ['cacheControl', 'error', 'login_required', 'status']);
  }
  assert.equal(mem.rounds.size, 0, '游客请求不会创建回合、不写库');

  const lb = await call({}, null, '/api/member/quiz-test/leaderboard?limit=20');
  assert.equal(lb.status, 200);
  assert.equal(lb.logged_in, false);
  assert.deepEqual(lb.items, []);
  assert.equal(lb.me, null);
});

test('ihu考试：仅登录会员可答，组卷排除当日每日一考题目，服务端判题计时，答完全部题目才上榜并脱敏', async (t) => {
  const { baseUrl, mem } = await setupService(t);
  const call = makeClient(baseUrl);
  const a = { token: TOKEN_A };
  const b = { token: TOKEN_B };

  let now = 1766400000000;
  t.mock.method(Date, 'now', () => now);
  const { dailyQid, expectedIds } = await examExpectation(call);
  const total = expectedIds.length;
  assert.ok(total >= 3 && total <= 4, '4 道选择题中排除当日每日一考题目（若当日为文字题则不排除）');

  // A：第 1 题答错，其余答对；计时从第 1 题判完开始到最后 1 题判完；每两题间隔 1 秒
  const startA = await call(a, {}, '/api/member/quiz-test/start');
  assert.equal(startA.status, 200);
  assert.equal(startA.logged_in, true);
  assert.equal(startA.total, total, '只取单选/多选题，并排除当日每日一考题目');
  assert.equal(typeof startA.round_id, 'string');
  assert.equal(startA.question.number, 1);
  assert.equal(startA.question.index, 0);
  // 题目视图只含题面与打乱后的选项：不含答案、答案文本或判题字段
  assert.deepEqual(Object.keys(startA.question).sort(), ['index', 'number', 'options', 'qid', 'question', 'type']);
  assert.ok(!/answer|correct/i.test(JSON.stringify(startA)));

  const seenA = [];
  let q = startA.question;
  let res;
  now += 1000;
  res = await call(a, { round_id: startA.round_id, qid: q.qid, selected: wrongSelectionFor(q) }, '/api/member/quiz-test/answer');
  seenA.push(q.qid);
  assert.equal(res.status, 200);
  assert.equal(res.correct, false);
  assert.equal(res.answered, 1);
  assert.equal(res.right, 0);
  assert.equal(res.wrong, 1);
  assert.equal(res.logged_in, true);
  assert.equal(res.correct_answer, correctLettersFor(q));
  assert.ok(res.correct_text.includes(q.options[correctLettersFor(q).slice(0, 1)]));
  if (total > 1) {
    assert.equal(res.next.number, 2);
    assert.deepEqual(Object.keys(res.next).sort(), ['index', 'number', 'options', 'qid', 'question', 'type']);
    assert.ok(!/answer|correct/i.test(JSON.stringify(res.next)), '下一题不含答案或判分信息');
  }
  for (let i = 1; i < total; i++) {
    q = res.next;
    now += 1000;
    res = await call(a, { round_id: startA.round_id, qid: q.qid, selected: correctLettersFor(q) }, '/api/member/quiz-test/answer');
    seenA.push(q.qid);
    assert.equal(res.status, 200);
    assert.equal(res.correct, true);
    assert.equal(res.answered, i + 1);
  }
  assert.equal(res.finished, true);
  assert.equal(res.next, null);
  assert.equal(res.right, total - 1);
  assert.equal(res.wrong, 1);
  assert.equal(res.duration_ms, (total - 1) * 1000, '用时 = 最后一题判完时刻 - 第一题判完时刻');
  assert.ok(!seenA.includes(dailyQid), '考试不会出现当日每日一考题目');

  const roundA = mem.rounds.get([...mem.rounds.keys()][0]);
  assert.equal(roundA.status, 'completed');
  assert.equal(roundA.member_id, 7);
  assert.equal(roundA.duration_ms, (total - 1) * 1000);

  // A 查看排行榜：脱敏昵称（masked → T***）、is_me、me 个人最佳；不泄露 actor_key / member_id
  const lbA = await call(a, null, '/api/member/quiz-test/leaderboard?limit=20');
  assert.equal(lbA.status, 200);
  assert.equal(lbA.logged_in, true);
  assert.equal(lbA.items.length, 1);
  assert.deepEqual(
    { rank: lbA.items[0].rank, name: lbA.items[0].name, correct: lbA.items[0].correct, total: lbA.items[0].total, duration_ms: lbA.items[0].duration_ms, is_me: lbA.items[0].is_me },
    { rank: 1, name: 'T***', correct: total - 1, total, duration_ms: (total - 1) * 1000, is_me: true },
  );
  assert.equal(lbA.me.rank, 1);
  assert.equal(lbA.me.correct, total - 1);
  assert.equal(lbA.me.duration_ms, (total - 1) * 1000);
  assert.ok(!/actor_key|member_id|m:7/.test(JSON.stringify(lbA)));

  // B：答完全部但只答对 2 题且用时更长，排在 A 后面；public 昵称原样展示
  const startB = await call(b, {}, '/api/member/quiz-test/start');
  assert.equal(startB.total, total);
  let qb = startB.question;
  let resB = null;
  now += 5000;
  for (let i = 0; i < total; i++) {
    const picked = i < 2 ? correctLettersFor(qb) : wrongSelectionFor(qb);
    resB = await call(b, { round_id: startB.round_id, qid: qb.qid, selected: picked }, '/api/member/quiz-test/answer');
    qb = resB.next;
    if (i < total - 1) {
      assert.ok(qb);
      now += 5000;
    }
  }
  assert.equal(resB.finished, true);
  assert.equal(resB.right, 2);
  const lbA2 = await call(a, null, '/api/member/quiz-test/leaderboard?limit=20');
  assert.deepEqual(lbA2.items.map((it) => [it.rank, it.name, it.correct, it.is_me]), [
    [1, 'T***', total - 1, true],
    [2, '二五仔', 2, false],
  ]);
  const lbB = await call(b, null, '/api/member/quiz-test/leaderboard?limit=20');
  assert.deepEqual(lbB.items.map((it) => it.is_me), [false, true]);
  assert.equal(lbB.me.rank, 2);

  // A 再开一轮中途结束：提前结束不上榜，个人最佳也不变
  const startA2 = await call(a, {}, '/api/member/quiz-test/start');
  assert.equal(startA2.total, total);
  now += 200;
  const a21 = await call(a, { round_id: startA2.round_id, qid: startA2.question.qid, selected: correctLettersFor(startA2.question) }, '/api/member/quiz-test/answer');
  assert.equal(a21.correct, true);
  now += 3000;
  const ended = await call(a, { round_id: startA2.round_id }, '/api/member/quiz-test/end');
  assert.equal(ended.status, 200);
  assert.equal(ended.ended, true);
  assert.equal(ended.finished, false);
  assert.equal(ended.elapsed_ms, 3000);
  // 已结束的轮次不能再提交
  if (a21.next) {
    const late = await call(a, { round_id: startA2.round_id, qid: a21.next.qid, selected: correctLettersFor(a21.next) }, '/api/member/quiz-test/answer');
    assert.equal(late.status, 409);
  }
  const lbA3 = await call(a, null, '/api/member/quiz-test/leaderboard?limit=20');
  assert.equal(lbA3.items.length, 2);
  assert.equal(lbA3.items[0].correct, total - 1);
  assert.equal(lbA3.items[0].duration_ms, (total - 1) * 1000);
  assert.equal(lbA3.me.correct, total - 1);
  assert.equal(lbA3.me.duration_ms, (total - 1) * 1000);

  // 新一轮题目顺序与上一轮不同
  const sigs = [...mem.rounds.values()].filter((r) => r.actor_key === 'm:7').map((r) => r.order_sig);
  assert.equal(new Set(sigs).size, sigs.length, '同一会员每轮题目顺序不同');

  // 已禁用会员不出现在榜单（清掉进程内榜单缓存后重查）
  mem.users.get(8).disabled = 1;
  globalThis.__nnQuizTestLbCache?.clear();
  globalThis.__nnQuizTestLbEpoch = (globalThis.__nnQuizTestLbEpoch || 0) + 1;
  const lbHidden = await call(a, null, '/api/member/quiz-test/leaderboard?limit=20');
  assert.deepEqual(lbHidden.items.map((it) => it.name), ['T***']);
});

test('ihu考试：重复/并发提交不重复计分，跨账号不能续答，答案校验与选项打乱保持服务端权威', async (t) => {
  const { baseUrl, mem } = await setupService(t);
  const call = makeClient(baseUrl);
  const a = { token: TOKEN_A };
  const b = { token: TOKEN_B };
  const { expectedIds } = await examExpectation(call);
  const total = expectedIds.length;

  const start = await call(a, {}, '/api/member/quiz-test/start');
  const q1 = start.question;
  const payload = { round_id: start.round_id, qid: q1.qid, selected: correctLettersFor(q1) };

  // 并发提交同一题：仅一次成功，另一次 409；answered/right 只加一次
  const [r1, r2] = await Promise.all([
    call(a, payload, '/api/member/quiz-test/answer'),
    call(a, payload, '/api/member/quiz-test/answer'),
  ]);
  const statuses = [r1.status, r2.status].sort((x, y) => x - y);
  assert.deepEqual(statuses, [200, 409]);
  const ok = r1.status === 200 ? r1 : r2;
  assert.equal(ok.correct, true);
  assert.equal(ok.right, 1);
  assert.equal(ok.answered, 1);
  const row = mem.rounds.get([...mem.rounds.keys()][0]);
  assert.equal(row.answered_count, 1);
  assert.equal(row.right_count, 1);
  assert.equal(row.wrong_count, 0);

  // 用同一 round_id 以 B 身份提交下一题：404，不能续答别人的轮次
  const q2 = ok.next;
  const hijack = await call(b, { round_id: start.round_id, qid: q2.qid, selected: correctLettersFor(q2) }, '/api/member/quiz-test/answer');
  assert.equal(hijack.status, 404);
  assert.equal(mem.rounds.get(row.id).answered_count, 1);

  // 非法选项：不存在的字母、重复字母、超长、空值都返回 400，且不推进进度
  for (const bad of ['', 'E', 'AA', 'ZZZ', 'A1', 'ABBA']) {
    const res = await call(a, { round_id: start.round_id, qid: q2.qid, selected: bad }, '/api/member/quiz-test/answer');
    assert.equal(res.status, 400, 'selected=' + JSON.stringify(bad));
  }
  const rowAfterBad = mem.rounds.get(row.id);
  assert.equal(rowAfterBad.answered_count, 1);
  assert.equal(rowAfterBad.right_count, 1);

  // 同一题在同一轮内选项映射固定（重复开始新轮才会换 seed）
  const start2 = await call(a, {}, '/api/member/quiz-test/start');
  assert.equal(start2.total, total);
  const row1 = mem.rounds.get(row.id);
  assert.equal(row1.status, 'abandoned', '重开新轮会放弃进行中的旧轮');
  const conflict = await call(a, { round_id: start.round_id, qid: q2.qid, selected: correctLettersFor(q2) }, '/api/member/quiz-test/answer');
  assert.equal(conflict.status, 409);
});

test('ihu考试：私有题库缺失时返回 503，不影响排行榜；游客仍被 401 拦截且不写库', async (t) => {
  const dataDir = await mkdtemp(path.join(tmpdir(), 'qiaoqiao-ihu-empty-'));
  t.after(() => rm(dataDir, { recursive: true, force: true }));
  const { baseUrl, mem } = await setupService(t, { bank: null, dataDir });
  const call = makeClient(baseUrl);
  const a = { token: TOKEN_A };
  const start = await call(a, {}, '/api/member/quiz-test/start');
  assert.equal(start.status, 503);
  assert.ok(!/questions|answer/i.test(JSON.stringify(start)));
  const guestStart = await call({}, {}, '/api/member/quiz-test/start');
  assert.equal(guestStart.status, 401);
  assert.equal(mem.rounds.size, 0);
  const lb = await call({}, null, '/api/member/quiz-test/leaderboard?limit=20');
  assert.equal(lb.status, 200);
  assert.deepEqual(lb.items, []);
  assert.equal(lb.me, null);
});

test('ihu考试：组卷排除当日每日一考题目（两题题库时只考另一题）', async (t) => {
  const smallBank = {
    questions: [
      { id: 'ex-a', type: 'single', question: '题A', options: { A: '甲', B: '乙' }, answer: 'A', answer_text: '甲' },
      { id: 'ex-b', type: 'single', question: '题B', options: { A: '丙', B: '丁' }, answer: 'B', answer_text: '丁' },
    ],
  };
  const { baseUrl } = await setupService(t, { bank: smallBank });
  const call = makeClient(baseUrl);
  const dq = await call({}, null, '/api/member/quiz-question');
  const dailyQid = dq.question.id;
  assert.ok(['ex-a', 'ex-b'].includes(dailyQid), '两题题库中当日每日一考必为其中一题');
  const a = { token: TOKEN_A };
  const start = await call(a, {}, '/api/member/quiz-test/start');
  assert.equal(start.status, 200);
  assert.equal(start.total, 1, '排除当日每日一考题目后只剩 1 题');
  assert.notEqual(start.question.qid, dailyQid);
  const raw = smallBank.questions.find((q) => q.id === start.question.qid);
  const rightLetter = Object.keys(start.question.options).find((L) => start.question.options[L] === raw.options[raw.answer]);
  const ans = await call(a, { round_id: start.round_id, qid: start.question.qid, selected: rightLetter }, '/api/member/quiz-test/answer');
  assert.equal(ans.status, 200);
  assert.equal(ans.correct, true);
  assert.equal(ans.finished, true);
  assert.equal(ans.right, 1);
  assert.equal(ans.total, 1);
});

test('ihu考试回归：小写多选答案判题一致、未玩过会员不触发全榜排名查询、单飞失效不回填旧隐私快照', async (t) => {
  const lowerMultiBank = {
    questions: [
      { id: 'lm-single', type: 'single', question: '单选', options: { A: '甲', B: '乙' }, answer: 'b', answer_text: '乙' },
      { id: 'lm-multi-1', type: 'multiple', question: '多选一', options: { A: '一', B: '二', C: '三' }, answer: 'ac', answer_text: '一 / 三' },
      { id: 'lm-multi-2', type: 'multiple', question: '多选二', options: { A: '红', B: '绿', C: '蓝' }, answer: 'bc', answer_text: '绿 / 蓝' },
    ],
  };
  const { baseUrl, mem } = await setupService(t, { bank: lowerMultiBank });
  const call = makeClient(baseUrl);
  const a = { token: TOKEN_A };
  const c = { token: TOKEN_C };

  // 1. 从未完成过考试的已登录会员查榜单：只走单行个人最佳索引查询，不触发全榜名次统计
  const lbNever = await call(c, null, '/api/member/quiz-test/leaderboard?limit=20');
  assert.equal(lbNever.status, 200);
  assert.equal(lbNever.me, null);
  assert.equal(mem.stats.mineQueries, 1);
  assert.equal(mem.stats.rankCountQueries, 0, '未玩过的登录会员不应触发全榜名次扫描');

  // 2. 小写多选答案（'ac' / 'bc'）能正确判对并返回大写 correct_answer
  const start = await call(a, {}, '/api/member/quiz-test/start');
  assert.equal(start.status, 200);
  let q = start.question;
  let last = null;
  for (let i = 0; i < start.total; i++) {
    const raw = lowerMultiBank.questions.find((x) => x.id === q.qid);
    const rightLetters = [...raw.answer.toUpperCase()]
      .map((k) => Object.keys(q.options).find((L) => q.options[L] === raw.options[k]))
      .sort().join('');
    last = await call(a, { round_id: start.round_id, qid: q.qid, selected: rightLetters }, '/api/member/quiz-test/answer');
    assert.equal(last.status, 200);
    assert.equal(last.correct, true, '小写多选答案应判对: ' + q.qid);
    assert.equal(last.correct_answer, rightLetters);
    q = last.next;
  }
  assert.equal(last.finished, true);

  // 3. single-flight 在途期间发生隐私失效：新请求不会复用旧 epoch 的 flight，也不会把旧快照回填缓存
  globalThis.__nnQuizTestLbCache?.clear();
  globalThis.__nnQuizTestLbFlight = null;
  let releaseOldFlight;
  const oldFlightEntered = new Promise((resolve) => {
    mem.setTopQueryDelayHook(async () => {
      resolve();
      await new Promise((r) => { releaseOldFlight = r; });
    });
  });
  const req1 = call(a, null, '/api/member/quiz-test/leaderboard?limit=20');
  await oldFlightEntered;
  // 模拟在途期间用户被禁用并触发隐私失效（清缓存 + 递增 epoch + 清 flight）
  mem.users.get(7).disabled = 1;
  globalThis.__nnQuizTestLbCache?.clear();
  globalThis.__nnQuizTestLbEpoch = (globalThis.__nnQuizTestLbEpoch || 0) + 1;
  globalThis.__nnQuizTestLbFlight = null;

  // 新请求应开启新 epoch 的查询，立即看到禁用后的空榜，不会复用旧 flight
  const res2 = await call({}, null, '/api/member/quiz-test/leaderboard?limit=20');
  assert.equal(res2.status, 200);
  assert.deepEqual(res2.items, [], '失效后的新请求不应看到已禁用用户的旧 flight 结果');

  releaseOldFlight();
  await req1;
  // 旧 flight 结算后也不能覆盖缓存
  const res3 = await call({}, null, '/api/member/quiz-test/leaderboard?limit=20');
  assert.deepEqual(res3.items, [], '旧 epoch flight 完成后不得回填旧快照到缓存');
});

test('ihu考试前端回归：ihu-exam.js 具备 lbSeq 竞态保护、401 重置 currentActor 与切号同步清榜', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../stars/qiaoqiao/ihu-exam.js', import.meta.url), 'utf8');
  assert.match(src, /let lbSeq = 0;/, '应有 lbSeq 序号保护');
  assert.match(src, /if \(seq !== lbSeq\) return;/, 'loadLb 应丢弃过期的异步响应');
  const gateResets = src.match(/currentActor = 'g';[\s\S]{0,120}renderLoginGate\(/g) || [];
  assert.equal(gateResets.length, 3, 'start/answer/end 三处 401 门禁均须重置 currentActor = "g"');
  assert.match(src, /nn-member-change[\s\S]{0,200}resetLbDom\(\);/, '切号事件须同步清空旧榜单 DOM');
});
