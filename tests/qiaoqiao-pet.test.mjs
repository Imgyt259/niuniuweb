// 只在独立测试库运行。使用临时 schema、真实会员会话和真实的 HTTP 处理函数，不调用外站。
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { actOnPet, readPet, insertSubmission } from '../qiaoqiao-pet.mjs';

const connectionString = process.env.QIAO_TEST_DATABASE_URL;
test('乔乔猫 · 跨设备养成', { skip: !connectionString }, async (t) => {
  const { createDbPool, initPgSchema } = await import('../db.mjs');
  const { createCosmosService } = await import('../cosmos.mjs');
  const base = createDbPool({ connectionString });
  const schema = 'pet_' + randomBytes(8).toString('hex');
  await base.pool.query('CREATE SCHEMA ' + schema);
  const url = new URL(connectionString);
  url.searchParams.set('options', '-c search_path=' + schema + ',public');
  const db = createDbPool({ connectionString: url.href });
  const dataDir = await mkdtemp(path.join(tmpdir(), 'qiaoqiao-'));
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
  await mkdir(path.join(dataDir, 'exam-private'));
  const quizFile = path.join(dataDir, 'exam-private', 'qiaoqiao-quiz-bank.json');
  const questions = [
    {id:'test-only',question:'请选择',type:'single',options:{A:'甲',B:'乙',answer:'private'},
      answer:'B',answer_text:'private',explanation:'private',hint:{answer:'private'}},
    {id:'many',question:'多选',type:'multiple',options:{A:'甲',B:'乙',C:'丙'},answer:'AC'},
    {id:'word',question:'文字',type:'word',answer_text:'示例'},
    {id:'english',question:'英文',type:'english',answer_text:'AB',choices:['AB','CD']},
    {id:'number',question:'日期',type:'number',answer_text:'2026-01-01',choices:['2026-01-01','2026-01-02']}
  ];
  service = await createCosmosService({
    db,
    dataDir,
    log: () => {},
    checkRateLimit: () => true,
    getClientIp: () => '127.0.0.1',
    getLiveOverviewToday: () => [],
  });
  const account = async (name) =>
    (
      await db.qGet(
        "INSERT INTO member_users(username,username_lower,password_hash,created_at) VALUES (?,?,'unused',?) RETURNING id",
        name,
        name,
        Date.now(),
      )
    ).id;
  const a = await account('alpha'),
    b = await account('beta');
  const session = async (id) => {
    const token = randomBytes(24).toString('hex');
    await db.qRun(
      'INSERT INTO member_sessions(token,member_id,expires_at,created_at) VALUES (?,?,?,?)',
      token,
      id,
      Date.now() + 600000,
      Date.now(),
    );
    return token;
  };
  const phone = await session(a),
    desktop = await session(a),
    other = await session(b);
  const endpoint = '/api/member/qiaoqiao-pet';
  server = createServer(async (req, res) => {
    const url = new URL(req.url, baseUrl);
    const handled = await service.handleRequest(req, res, url, url.pathname, (response, status, data) => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(data));
    });
    if (!handled) res.writeHead(404).end('{}');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  async function request(token, body, pathname = endpoint, origin = baseUrl) {
    const response = await fetch(baseUrl + pathname, {
      method: body ? 'POST' : 'GET',
      headers: { origin, cookie: 'nn_member_sid=' + token, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(5000),
    });
    if (pathname === endpoint && response.ok) assert.match(response.headers.get('cache-control'), /no-store/);
    return { ...(await response.json()), status: response.status };
  }
  await t.test('每日一考缺库保护、五类题面、跨日及旧协议拒写，首次计分与奖励分别幂等', async (t) => {
    const route = '/api/member/quiz-question';
    const now = Date.now();
    let clock = now;
    t.mock.method(Date, 'now', () => clock);
    assert.equal((await request('',null,route)).status,503);
    await writeFile(quizFile,'invalid-json');
    clock += 31000;
    assert.equal((await request('',null,route)).status,503);
    await writeFile(quizFile,JSON.stringify({questions}));
    assert.equal((await request('',null,route)).status,503);
    const responses = {single:'B',multiple:'CA',word:'示例',english:'a b',number:'2026.01.01'};
    const seen = new Map();
    for (let day=0;day<10;day++) {
      clock = now + 62000 + day*86400000;
      const today = await request('',null,route);
      assert.equal(today.status,200);
      const {question:q, day_key} = today;
      assert.ok(!JSON.stringify(q).includes('answer'));
      seen.set(q.type,clock);
      const attempt = await request('',{qid:q.id,day_key,answer:responses[q.type]},route+'/answer');
      assert.equal(attempt.correct,true);
      assert.equal(attempt.logged_in,false);
    }
    assert.equal(seen.size,5);
    clock = seen.get('single');
    const res = await fetch(baseUrl + route);
    assert.match(res.headers.get('cache-control'), /no-store/);
    const {question, day_key} = await res.json();
    assert.deepEqual(question, {id:'test-only',question:'请选择',type:'single',options:{A:'甲',B:'乙'}});
    assert.match(day_key, /^\d{4}-\d{2}-\d{2}$/);
    const member = await account('quiztest');
    const token = await session(member);
    const body = {qid:question.id,day_key,answer:'B'};
    const submit = (patch={}) => request(token, {...body,...patch}, route+'/answer');
    assert.equal((await request(token,body,'/api/member/quiz-answer')).status,409);
    for (const patch of [{day_key:undefined},{day_key:'2000-01-01'},{qid:'other'},{qid:undefined}])
      assert.equal((await submit(patch)).status,409);
    assert.equal((await submit({answer:'AB'})).status,400);
    const guest = await request('',body,route+'/answer');
    assert.equal(guest.logged_in,false);
    assert.equal(guest.correct,true);
    assert.equal(guest.score,null);
    assert.equal(guest.reward,0);
    // 游客响应不下发标准答案，避免用游客身份套出当日答案后再登录刷分
    assert.equal(guest.correct_answer,undefined);
    assert.equal(guest.correct_text,undefined);
    assert.equal(JSON.stringify(guest).includes('"B. 乙"'),false);
    const guestToday = await request('',null,route);
    assert.equal(guestToday.logged_in,false);
    assert.equal(guestToday.answered,undefined);
    assert.equal(guestToday.correct_answer,undefined);
    assert.equal(guestToday.correct_text,undefined);
    assert.equal(Number((await db.qGet('SELECT count(*) AS n FROM member_daily_quiz_answers')).n),0);
    assert.equal((await request(token,body,route+'/answer','https://other.invalid')).status,403);
    // Simulate midnight while waiting for a transactional write, then verify rollback.
    const withTx = db.withTx.bind(db);
    const delayed = t.mock.method(db,'withTx',fn=>withTx(async tx=>{
      clock += 86400000;
      return fn(tx);
    }));
    assert.equal((await submit()).status,409);
    delayed.mock.restore();
    clock -= 86400000;
    assert.equal(Number((await db.qGet('SELECT count(*) AS n FROM member_daily_quiz_answers')).n),0);
    assert.equal(Number((await db.qGet('SELECT count(*) AS n FROM qiaoqiao_pets WHERE member_id=?',member)).n),0);
    const wrong = await submit({answer:'A'});
    assert.equal(wrong.score,-1);
    assert.equal(wrong.delta,-1);
    assert.equal(wrong.reward,0);
    assert.equal(wrong.already,false);
    // 登录会员每天只能作答一次（无论对错）：再次进入会被锁定，只返回正确答案
    const lockedState = await request(token, null, route);
    assert.equal(lockedState.answered,true);
    assert.equal(lockedState.correct,false);
    assert.equal(lockedState.correct_answer,'B');
    assert.equal(lockedState.correct_text,'B. 乙');
    // 重复提交不再判新答案、不重复计分、不补发虎粮，直接返回首次作答结果
    const retries = await Promise.all(Array.from({length:6},()=>submit()));
    assert.ok(retries.every(r=>r.status===200 && r.correct===false && r.already===true && r.score===-1 && r.delta===0 && r.already_scored));
    assert.equal(retries.reduce((sum,r)=>sum+r.reward,0),0);
    assert.equal(retries.filter(r=>r.already_rewarded).length,0);
    assert.equal(Number((await db.qGet('SELECT count(*) AS n FROM member_daily_quiz_answers')).n),1);
    const next = await session(await account('quizother'));
    const right = await request(next,body,route+'/answer');
    assert.equal(right.score,1);
    assert.equal(right.reward,10);
    assert.equal(right.already,false);
    assert.equal(right.correct_answer,'B');
    assert.equal(right.correct_text,'B. 乙');
    const nextState = await request(next, null, route);
    assert.equal(nextState.answered,true);
    assert.equal(nextState.correct,true);
    assert.equal(nextState.correct_answer,'B');
    assert.equal(nextState.correct_text,'B. 乙');
    assert.equal(Number((await db.qGet('SELECT count(*) AS n FROM member_daily_quiz_answers')).n),2);
  });
  const action = (token, action, extra = {}) => request(token, { memberId: a, action, ...extra });
  await t.test('每周选角 · 访客只读、同源校验、双端并发改投、撤票及换期', async () => {
    const path = '/api/member/qiaoqiao-week';
    const round = await request('', null, path);
    assert.equal(round.status, 200);
    const [x, y] = round.choices.map((c) => c.id);
    const vote = (token, choice, more = {}) =>
      request(token, { week: round.week, memberId: a, choice, ...more }, path);
    assert.equal((await vote('', x)).status, 401);
    assert.equal((await vote(other, x)).status, 409);
    assert.equal((await vote(phone, 'no')).status, 400);
    assert.equal((await vote(phone, x, { week: '2001-01-01' })).status, 409);
    assert.equal(
      (await request(phone, { memberId: a, week: round.week, choice: x }, path, 'https://other.example'))
        .status,
      403,
    );
    await Promise.all([vote(phone, x), vote(desktop, x), vote(phone, y)]);
    assert.equal(
      (await request(desktop, null, path)).choices.reduce((n, c) => n + c.votes, 0),
      1,
    );
    assert.equal((await vote(phone, y)).choice, y);
    assert.equal((await request(desktop, null, path)).choice, y);
    assert.equal((await vote(other, x, { memberId: b })).choice, x);
    const viewer = await request('', null, path);
    assert.equal(viewer.choice, null);
    assert.equal(viewer.memberId, null);
    assert.deepEqual(
      viewer.choices.map((c) => c.votes),
      [1, 1, 0],
    );
    assert.equal((await vote(desktop, null)).choice, null);
    const real = Date.now;
    try {
      Date.now = () => round.ends;
      const { weeklyBallot } = await import('../qiaoqiao-week.mjs');
      const next = await weeklyBallot(db, b);
      assert.equal(next.choice, null);
      assert.notEqual(next.week, round.week);
      assert.deepEqual(
        next.previous.map((c) => c.votes),
        [1, 0, 0],
      );
    } finally {
      Date.now = real;
    }
  });
  await t.test('足迹 · 跨设备同日合并、升级、隔离与过期', async () => {
    const id = await account('history');
    const x = await session(id),
      y = await session(id);
    const act = (action) => request(x, { memberId: id, action });
    await act('pat');
    await act('play');
    await Promise.all([act('feed'), act('feed'), act('feed')]);
    const history = await request(y, null, endpoint + '?journal=1');
    assert.equal(history.footprints.length, 1);
    assert.equal(history.footprints[0].feed, 3);
    assert.equal(history.footprints[0].level, 2);
    assert.equal(history.footprints[0].play, true);
    assert.equal((await request(x)).state.footprints, undefined);
    assert.deepEqual((await request(other, null, endpoint + '?journal=1')).footprints, []);
    const real = Date.now;
    try {
      Date.now = () => real() + 90 * 86400000;
      assert.deepEqual((await readPet(db, id, true)).footprints, []);
    } finally {
      Date.now = real;
    }
  });
  await t.test('登录、同源、账号隔离，禁止伪造奖励和越级装扮', async () => {
    assert.equal((await request('')).status, 401);
    assert.equal(
      (await request(phone, { memberId: a, action: 'feed' }, endpoint, 'http://other.example')).status,
      403,
    );
    assert.equal((await action(other, 'feed')).status, 409);
    assert.equal((await action(phone, 'finish', { task: 'note' })).status, 400);
    assert.equal((await action(phone, 'wear', { slot: 'fur', index: 6 })).status, 400);
    assert.equal((await request(phone)).revision, 0);
    assert.equal((await request(other)).state.food, 3);
  });
  await t.test('手机喂养、电脑换装，重新登录保留进度，注销账号才清理存档', async () => {
    const id = await account('crossdevice');
    const mobile = await session(id),
      pc = await session(id);
    const fed = await request(mobile, { memberId: id, action: 'feed' });
    assert.equal(fed.status, 200);
    const seen = await request(pc);
    assert.deepEqual([seen.state.food, seen.state.xp, seen.state.days], [2, 1, 1]);
    const worn = await request(pc, { memberId: id, action: 'wear', slot: 'eyes', index: 7 });
    assert.equal(worn.revision, fed.revision + 1);
    assert.equal(worn.state.outfit.eyes, 7);
    assert.deepEqual((await request(mobile)).state, worn.state);
    await db.qRun('DELETE FROM member_sessions WHERE token=?', mobile);
    assert.equal((await request(mobile)).status, 401);
    assert.deepEqual((await request(await session(id))).state, worn.state);
    await db.qRun('DELETE FROM member_users WHERE id=?', id);
    assert.equal((await request(pc)).status, 401);
    assert.equal(await db.qGet('SELECT 1 FROM qiaoqiao_pets WHERE member_id=?', id), undefined);
  });
  await t.test('私有房间跨端同步，操作幂等、账号隔离、报价校验与重复摆放', async () => {
    const id = await account('room');
    const first = await session(id),
      second = await session(id);
    const room = {
      theme: 'dusk',
      photo: '7710214352695970149',
      items: { bed: [277, 400], frame: [210, 198] },
    };
    const post = { action: 'furnish', memberId: id, version: 0, room, cost: 2 };
    assert.equal((await request(other, post)).status, 409);
    for (const patch of [
      { items: { bed: [-1, 400] } },
      { items: { unknown: [5, 6] } },
      { photo: 'https://example.org' },
      { theme: 'bad' },
    ]) {
      assert.equal((await request(first, { ...post, room: { ...room, ...patch } })).status, 400);
    }
    assert.equal((await request(first, { ...post, cost: 0, owned: ['bed'] })).status, 409);
    const pair = await Promise.all([first, second].map((token) => request(token, post)));
    assert.deepEqual(pair.map((p) => p.status).sort(), [200, 409]);
    const seen = await request(second);
    assert.equal(seen.roomVersion, 1);
    assert.deepEqual(seen.state.room, { ...room, version: 1, owned: ['bed'] });
    assert.equal(seen.state.food, 1);
    assert.equal((await request(other)).state.room, undefined);
    assert.equal(
      (
        await request(first, {
          ...post,
          version: 1,
          cost: 5,
          room: { ...room, items: { player: [400, 401] } },
        })
      ).status,
      409,
    );
    const removed = await request(second, { ...post, version: 1, cost: 0, room: { ...room, items: {} } });
    assert.deepEqual(removed.state.room.owned, ['bed']);
    await request(first, { memberId: id, action: 'pat' });
    const placed = await request(first, { ...post, version: 2, cost: 0 });
    assert.equal(placed.state.food, 1);
    assert.deepEqual((await request(second)).state.room.items, room.items);
  });
  await t.test('旧版不带房间也能布置，游客迁移保留收起的家具并校验支出', async () => {
    const id = await account('movein');
    const original = Date.now;
    Date.now = () => Date.parse('2026-12-19T12:00:00+08:00');
    try {
      const legacy = {
        food: 3,
        xp: 0,
        days: 0,
        began: 0,
        room: { theme: 'mint', photo: null, items: { yarn: [310, 445] }, owned: ['bed', 'bed', 'fake'] },
      };
      const migrate = () => actOnPet(db, id, { memberId: id, action: 'import', legacy });
      await assert.rejects(migrate, /家具收支异常/);
      legacy.food = 0;
      const moved = await migrate();
      assert.deepEqual(moved.state.room.owned, ['yarn', 'bed']);
      assert.equal(moved.state.room.theme, 'mint');
      assert.equal(moved.state.food, 0);
      const old = await account('old');
      await actOnPet(db, old, { memberId: old, action: 'feed' });
      const saved = await actOnPet(db, old, {
        memberId: old,
        action: 'furnish',
        version: 0,
        cost: 0,
        room: { theme: 'rose', photo: null, items: { sofa: [150, 375] } },
      });
      assert.deepEqual([saved.state.xp, saved.state.food, saved.state.room.version], [1, 2, 1]);
    } finally {
      Date.now = original;
    }
  });
  await t.test('两端并发创建，只继承一次，不覆盖非空存档', async () => {
    const legacy = { food: 3, xp: 0, days: 0, began: 0, outfit: { hat: 1 } };
    assert.equal((await action(phone, 'import', { legacy: { ...legacy, xp: 270, days: 90 } })).status, 400);
    const race = await Promise.all([phone, desktop].map((token) => action(token, 'import', { legacy })));
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
    assert.equal((await request(desktop)).state.outfit.hat, 1);
    assert.equal((await action(desktop, 'wear', { slot: 'hat', index: 2 })).status, 200);
    assert.equal((await request(phone)).state.outfit.hat, 2);
  });
  await t.test('并发喂食只能消耗现有虎粮，不能指定余额', async () => {
    const race = await Promise.all(
      Array.from({ length: 8 }, (_, i) => action(i % 2 ? phone : desktop, 'feed', { food: 500, xp: 200 })),
    );
    assert.equal(race.filter((x) => x.status === 200).length, 3);
    const { state, level } = await request(desktop);
    assert.deepEqual([state.food, state.xp, state.days, level], [0, 3, 1, 2]);
    assert.equal((await request(other)).state.xp, 0);
  });
  await t.test('站内投稿成功才发粮，同日不重复，其他主播不计', async () => {
    const wall = '/api/cosmos/submit/wall';
    const msg = { star_slug: 'qiaoqiao', nick: 'test', content: '测试便签' };
    assert.equal((await request(phone, { ...msg, content: '' }, wall)).status, 400);
    await request(phone, { ...msg, star_slug: 'dank1ng', content: '其他主播的便签' }, wall);
    assert.equal((await request(phone)).state.food, 0);
    assert.equal((await request(phone, msg, wall)).status, 201);
    assert.equal((await request(desktop, msg, wall)).status, 429);
    assert.equal((await request(desktop, { ...msg, content: '来自另一台设备的祝福' }, wall)).status, 201);
    assert.equal((await request(desktop)).state.food, 2);
    await request(
      desktop,
      { star_slug: 'qiaoqiao', title: '测试', url: 'https://www.bilibili.com/video/BV1234567890' },
      '/api/cosmos/submit/clip',
    );
    assert.equal((await request(phone)).state.food, 4);
  });
  await t.test('手账按会员隔离，跨设备收藏可并发增删，信件到期前不返回正文', async () => {
    const entry = async (token) => request(token, null, endpoint + '?journal=1');
    const list = await entry(desktop);
    assert.deepEqual(list.entries.map((e) => e.kind).sort(), ['clip', 'note', 'note']);
    assert.deepEqual((await entry(other)).entries, []);
    const id = await account('journal'),
      one = await session(id),
      two = await session(id);
    const favorite = (token, item, active = true) =>
      request(token, { action: 'favorite', item, active, memberId: id });
    assert.equal((await favorite(one, 'https://example.org')).status, 400);
    await Promise.all([
      favorite(one, 'cos:7710214352695970149'),
      favorite(two, 'clip:34'),
      favorite(two, 'clip:34'),
    ]);
    assert.equal((await request(one)).state.favorites.length, 2);
    assert.deepEqual((await favorite(two, 'clip:34', false)).state.favorites, ['cos:7710214352695970149']);
    const post = { action: 'seal', memberId: id, days: 7, text: '只在七天后出现' };
    assert.equal((await request(one, { ...post, days: 0 })).status, 400);
    const sealed = await request(one, post);
    assert.equal(sealed.status, 200);
    assert.equal(JSON.stringify(sealed).includes(post.text), false);
    const opens = sealed.state.capsule.opens;
    assert.equal((await request(two, post)).status, 409);
    assert.deepEqual((await entry(two)).state.capsule, { opens });
    assert.equal((await request(other)).state.capsule, undefined);
    const original = Date.now;
    try {
      Date.now = () => opens;
      assert.equal((await readPet(db, id)).state.capsule.text, post.text);
    } finally {
      Date.now = original;
    }
    assert.equal((await request(two, { action: 'discard', memberId: id, opens: 0 })).status, 409);
    assert.equal((await request(two, { action: 'discard', memberId: id, opens })).state.capsule, undefined);
  });
  await t.test('保留有效的旧存档，包括当日已经领取的虎粮和喂养次数', async () => {
    const id = await account('legacy');
    const originalNow = Date.now;
    const now = Date.parse('2027-01-10T12:00:00+08:00');
    Date.now = () => now;
    try {
      const legacy = {
        date: '2027-1-10',
        began: now - 2 * 86400000,
        days: 3,
        xp: 9,
        food: 3,
        done: { clip: true },
        counts: { feed: 3 },
        outfit: { hat: 3 },
      };
      const saved = await actOnPet(db, id, { memberId: id, action: 'import', legacy });
      assert.deepEqual(
        [saved.state.days, saved.state.xp, saved.state.food, saved.state.outfit.hat, saved.level],
        [3, 9, 3, 3, 3],
      );
      assert.equal((await actOnPet(db, id, { memberId: id, action: 'finish', task: 'clip' })).earned, 0);
      const next = await actOnPet(db, id, { memberId: id, action: 'feed' });
      assert.equal(next.state.counts.feed, 4);
    } finally {
      Date.now = originalNow;
    }
  });
  await t.test('服务器计时与重复领取', async () => {
    await action(phone, 'begin', { task: 'dy' });
    assert.equal((await action(phone, 'finish', { task: 'dy' })).status, 409);
    await db.qRun(
      "UPDATE qiaoqiao_pets SET state=jsonb_set(state,'{started,dy}',to_jsonb(?::bigint)) WHERE member_id=?",
      Date.now() - 11000,
      a,
    );
    const race = await Promise.all([phone, desktop].map((token) => action(token, 'finish', { task: 'dy' })));
    assert.equal(
      race.reduce((n, r) => n + r.earned, 0),
      3,
    );
    assert.equal((await request(phone)).state.food, 7);
  });
  await t.test('第 15 级解锁小老虎，形态和配饰可跨会话读取并独立切换', async () => {
    const id = await account('tiger');
    const first = await session(id),
      second = await session(id);
    const act = (action, extra = {}) => request(first, { memberId: id, action, ...extra });
    await act('create');
    const before = (await request(first)).state;
    Object.assign(before, {
      xp: 264,
      days: 27,
      began: Date.now() - 26 * 86400000,
      counts: { feed: 4, pat: 0, play: 0 },
      started: {},
    });
    await db.qRun('UPDATE qiaoqiao_pets SET state=?::jsonb WHERE member_id=?', JSON.stringify(before), id);
    const tiger = { slot: 'form', index: 1 };
    assert.equal((await act('wear', tiger)).status, 400);
    assert.equal((await act('feed')).level, 15);
    assert.equal((await act('wear', tiger)).status, 200);
    assert.equal((await act('wear', { slot: 'eyes', index: 7 })).status, 200);
    const worn = await request(second);
    assert.deepEqual([worn.state.outfit.form, worn.state.outfit.eyes, worn.state.food], [1, 7, 2]);
    assert.equal((await act('wear', { slot: 'form', index: 2 })).status, 400);
    assert.equal((await act('wear', { slot: 'form', index: 0 })).state.outfit.eyes, 7);
    assert.equal((await request(second)).state.outfit.form, 0);
  });
  await t.test('四项任务每天 10 份，零点重置，连续喂满第 108 天才到 30 级', async () => {
    const originalNow = Date.now;
    let now = Date.parse('2028-01-31T12:00:00+08:00');
    Date.now = () => now;
    try {
      const act = (action, extra = {}) => actOnPet(db, b, { memberId: b, action, ...extra });
      for (let i = 1; i <= 108; i++) {
        for (const task of ['clip', 'dy']) {
          await act('begin', { task });
          now += 11000;
          assert.equal((await act('finish', { task })).earned, 3);
        }
        // 此处仅模拟投稿事务成功，真实投稿接口由上面的双会话用例覆盖。
        for (const task of ['note', 'submit']) await insertSubmission(db, 'qiaoqiao', b, task, 'SELECT 1');
        assert.equal((await readPet(db, b)).state.food, 13);
        if (i === 1) {
          const results = await Promise.allSettled(Array.from({ length: 12 }, () => act('feed')));
          assert.equal(results.filter((r) => r.status === 'fulfilled').length, 10);
          assert.equal(results.filter((r) => r.reason?.petStatus === 409).length, 2);
        } else {
          for (let j = 0; j < 10; j++) {
            if (i === 108 && j === 9) assert.equal((await readPet(db, b)).level, 29);
            await act('feed');
          }
        }
        const today = await readPet(db, b);
        assert.deepEqual(
          [today.state.xp, today.state.days, today.state.food, today.state.counts.feed],
          [i * 10, i, 3, 10],
        );
        if (i < 108) assert.ok(today.level < 30);
        if (i === 1) {
          now = Date.parse('2028-01-31T23:59:59+08:00');
          assert.equal((await readPet(db, b)).state.counts.feed, 10);
          now += 1000;
          assert.equal((await readPet(db, b)).state.counts.feed, 0);
        } else now += 86400000;
      }
      assert.equal((await readPet(db, b)).level, 30);
      assert.equal((await act('wear', { slot: 'form', index: 3 })).state.outfit.form, 3);
      assert.equal((await act('feed')).state.xp, 1080);
    } finally {
      Date.now = originalNow;
    }
  });
});
