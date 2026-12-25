// 小唯站会员云存档单测（内存事务模拟）+ 隔离 PostgreSQL HTTP 集成测试（不访问外站与生产库）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  CARD_COUNT,
  LAUNCH_DAY_NUM,
  TIERS,
  bjDayNum,
  readXiaoweiSave,
  actOnXiaoweiSave,
  validateLegacyImport,
} from '../xiaowei-save.mjs';

function makeMemoryDb() {
  const rows = new Map();
  const api = {
    async qGet(sql, ...params) {
      if (sql.includes('SELECT state, revision FROM xiaowei_saves')) {
        const row = rows.get(params[0]);
        return row ? { state: structuredClone(row.state), revision: row.revision } : null;
      }
      if (sql.includes('UPDATE xiaowei_saves SET state')) {
        const [json, updatedAt, memberId] = params;
        const row = rows.get(memberId);
        row.state = JSON.parse(json);
        row.revision += 1;
        row.updated_at = updatedAt;
        return { revision: row.revision };
      }
      throw new Error('Unexpected SQL in qGet: ' + sql);
    },
    async qRun(sql, ...params) {
      if (sql.includes('INSERT INTO xiaowei_saves')) {
        const memberId = params[0];
        if (!rows.has(memberId)) {
          rows.set(memberId, { state: null, revision: 0, updated_at: 0 });
        }
        return { changes: 1 };
      }
      throw new Error('Unexpected SQL in qRun: ' + sql);
    },
    async withTx(fn) {
      return fn(api);
    },
  };
  return api;
}

test('小唯云存档领域逻辑：69卡分层、签到护照、便利店、秘密册、抽卡合成与导入防刷', async (t) => {
  await t.test('69款小卡分层完备、无重复且概率总和为100%', () => {
    const all = TIERS.flatMap((tier) => tier[2]);
    assert.equal(all.length, CARD_COUNT);
    assert.equal(new Set(all).size, CARD_COUNT);
    assert.equal(TIERS.reduce((sum, tier) => sum + tier[1], 0), 100);
  });

  await t.test('签到、跨天连签里程碑、抽卡配额、揭晓、重复卡合成与卡册编辑', async () => {
    const db = makeMemoryDb();
    const day0 = Date.parse('2026-12-25T10:00:00+08:00');
    const today0 = bjDayNum(day0);

    // 未签到不可抽卡
    await assert.rejects(
      () => actOnXiaoweiSave(db, 7, { action: 'draw', memberId: 7 }, { now: day0 }),
      (e) => e.saveStatus === 409,
    );

    // 连续签到 7 天点亮 week 徽章
    let snap;
    for (let i = 0; i < 7; i++) {
      snap = await actOnXiaoweiSave(db, 7, { action: 'checkin', memberId: 7 }, { now: day0 + i * 86400000 });
    }
    assert.equal(snap.signed, true);
    assert.equal(snap.streak, 7);
    assert.equal(snap.state.week, true);
    assert.equal(snap.state.month, false);
    assert.equal(snap.limit, 49);
    assert.equal(snap.left, 49);

    // 同日重复签到幂等
    const day6 = day0 + 6 * 86400000;
    const again = await actOnXiaoweiSave(db, 7, { action: 'checkin', memberId: 7 }, { now: day6 });
    assert.equal(again.state.dates.length, 7);

    // 确定性抽卡：roll=90 命中 R 级（50% 区间），取 R 级第 0 张
    const rFirstId = TIERS[4][2][0];
    const srFirstId = TIERS[3][2][0];
    const seq = (vals) => {
      let idx = 0;
      return () => vals[idx++];
    };

    // 连续抽 6 次同款 R 卡（留 1 张 + 5 张副本用于合成）
    for (let k = 0; k < 6; k++) {
      const drawn = await actOnXiaoweiSave(
        db,
        7,
        { action: 'draw', memberId: 7 },
        { now: day6, rng: seq([90, 0]) },
      );
      assert.equal(drawn.state.pending.id, rFirstId);
      assert.equal(drawn.state.pending.first, k === 0);
      assert.equal(drawn.state.pending.source, 'draw');
      // 未揭晓前不可再次抽卡
      await assert.rejects(
        () => actOnXiaoweiSave(db, 7, { action: 'draw', memberId: 7 }, { now: day6 }),
        (e) => e.saveStatus === 409,
      );
      // 错误 ticket 拒绝揭晓
      await assert.rejects(
        () => actOnXiaoweiSave(db, 7, { action: 'reveal', memberId: 7, ticket: 'wrong' }, { now: day6 }),
        (e) => e.saveStatus === 409,
      );
      const revealed = await actOnXiaoweiSave(
        db,
        7,
        { action: 'reveal', memberId: 7, ticket: drawn.state.pending.ticket },
        { now: day6 },
      );
      assert.equal(revealed.state.pending, null);
    }

    // 锁定后不可用于合成
    await actOnXiaoweiSave(db, 7, { action: 'binder', memberId: 7, locks: [rFirstId], skin: 2, pin: rFirstId }, { now: day6 });
    await assert.rejects(
      () => actOnXiaoweiSave(db, 7, { action: 'forge', memberId: 7, ids: Array(5).fill(rFirstId) }, { now: day6 }),
      (e) => e.saveStatus === 409,
    );

    // 未拥有的卡不可设为封面
    await assert.rejects(
      () => actOnXiaoweiSave(db, 7, { action: 'binder', memberId: 7, pin: srFirstId }, { now: day6 }),
      (e) => e.saveStatus === 409,
    );

    // 解锁后合成 5 张 R -> 1 张 SR，且不消耗抽卡次数
    await actOnXiaoweiSave(db, 7, { action: 'binder', memberId: 7, locks: [] }, { now: day6 });
    const forged = await actOnXiaoweiSave(
      db,
      7,
      { action: 'forge', memberId: 7, ids: Array(5).fill(rFirstId) },
      { now: day6, rng: seq([0]) },
    );
    assert.equal(forged.state.counts[rFirstId - 1], 1);
    assert.equal(forged.state.counts[srFirstId - 1], 1);
    assert.equal(forged.state.pending.id, srFirstId);
    assert.equal(forged.state.pending.source, 'forge');
    assert.equal(forged.left, 49 - 6);
    assert.equal(forged.state.dates[0], today0);
  });

  await t.test('豆奶便利店与秘密发现册联动及条件校验', async () => {
    const db = makeMemoryDb();
    const mayDay = Date.parse('2027-05-01T12:00:00+08:00');
    const bday = Date.parse('2027-06-09T12:00:00+08:00');

    // 未摸软软不能领软软豆奶（flavor 6），未解锁镜面不能领双子豆奶（flavor 7），非生日不能领生日豆奶（flavor 5）
    for (const flavor of [3, 5, 6, 7]) {
      await assert.rejects(
        () => actOnXiaoweiSave(db, 9, { action: 'milk', memberId: 9, flavor, scene: 0 }, { now: mayDay }),
        (e) => e.saveStatus === 409,
      );
    }

    // 酷妹舞台(scene=2)不能领草莓(flavor=1)
    await assert.rejects(
      () => actOnXiaoweiSave(db, 9, { action: 'milk', memberId: 9, flavor: 1, scene: 2 }, { now: mayDay }),
      (e) => e.saveStatus === 409,
    );

    // 5 月可领樱花豆奶(flavor=4)，且自动完成当日签到
    const sakura = await actOnXiaoweiSave(db, 9, { action: 'milk', memberId: 9, flavor: 4, scene: 0 }, { now: mayDay });
    assert.deepEqual(sakura.state.fridge, [4]);
    assert.equal(sakura.signed, true);
    assert.equal(sakura.milkUsed, true);

    // 同日不能重复领
    await assert.rejects(
      () => actOnXiaoweiSave(db, 9, { action: 'milk', memberId: 9, flavor: 0, scene: 0 }, { now: mayDay }),
      (e) => e.saveStatus === 409,
    );

    // 秘密发现册：不能直接跳过 pat 解锁猫爪卡(2)，秘密写真(1)需校验 0609
    await assert.rejects(
      () => actOnXiaoweiSave(db, 9, { action: 'secret', memberId: 9, id: 2 }, { now: mayDay }),
      (e) => e.saveStatus === 409,
    );
    await assert.rejects(
      () => actOnXiaoweiSave(db, 9, { action: 'secret', memberId: 9, id: 1, pin: '1234' }, { now: mayDay }),
      (e) => e.saveStatus === 400,
    );
    const s1 = await actOnXiaoweiSave(db, 9, { action: 'secret', memberId: 9, id: 1, pin: '0609' }, { now: mayDay });
    assert.deepEqual(s1.state.found, [1]);

    // 摸软软 9 次自动解锁彩蛋 2
    let p;
    for (let i = 0; i < 9; i++) {
      p = await actOnXiaoweiSave(db, 9, { action: 'pat', memberId: 9 }, { now: mayDay });
    }
    assert.equal(p.state.pats, 9);
    assert.deepEqual(p.state.found, [1, 2]);

    // 6 月 9 日可领生日豆奶(flavor=5)
    const bd = await actOnXiaoweiSave(db, 9, { action: 'milk', memberId: 9, flavor: 5, scene: 0 }, { now: bday });
    assert.deepEqual(bd.state.fridge, [4, 5]);
  });

  await t.test('一次性本机存档导入严格校验边界，拒绝伪造进度', () => {
    const now = Date.parse('2026-12-25T15:00:00+08:00');
    const today = bjDayNum(now);
    const counts = Array(CARD_COUNT).fill(0);
    counts[0] = 2;
    counts[15] = 3;

    const valid = validateLegacyImport(
      {
        dates: [LAUNCH_DAY_NUM, today],
        used: { [today]: 3 },
        counts,
        fridge: [0, 1],
        milkDay: today,
        found: [0, 1, 2],
        pats: 9,
        binder: { skin: 1, pin: 16, locks: [1] },
      },
      now,
    );
    assert.deepEqual(valid.dates, [LAUNCH_DAY_NUM, today]);
    assert.equal(valid.week, false);
    assert.equal(valid.pending, null);
    assert.equal(valid.binder.pin, 16);

    // 拒绝未来日期
    assert.throws(() => validateLegacyImport({ dates: [today + 1] }, now));
    // 拒绝早于上线日期的伪造日期
    assert.throws(() => validateLegacyImport({ dates: [LAUNCH_DAY_NUM - 1] }, now));
    // 拒绝超出理论抽卡上限的持卡数
    const bloated = Array(CARD_COUNT).fill(0);
    bloated[20] = 50;
    assert.throws(() => validateLegacyImport({ dates: [today], used: { [today]: 7 }, counts: bloated }, now));
    // 拒绝未满 9 次摸头却声明猫爪卡彩蛋
    assert.throws(() => validateLegacyImport({ dates: [today], found: [2], pats: 3 }, now));
    // 拒绝豆奶口味数超过签到天数
    assert.throws(() => validateLegacyImport({ dates: [today], fridge: [0, 1] }, now));
    // 拒绝未连续 7 天却声明巧克力豆奶
    assert.throws(() => validateLegacyImport({ dates: [today], fridge: [3] }, now));
  });
});

// 独立 PostgreSQL 16 集成测试（使用临时 schema，绝不回退生产 DATABASE_URL）
const connectionString = process.env.XIAOWEI_TEST_DATABASE_URL || process.env.NNCM_TEST_DATABASE_URL;
test('小唯云存档 · 真实 PostgreSQL HTTP、并发、限流、权限与级联删除', { skip: !connectionString }, async (t) => {
  const { createDbPool, initPgSchema } = await import('../db.mjs');
  const { createCosmosService } = await import('../cosmos.mjs');
  const base = createDbPool({ connectionString });
  const schema = 'xw_save_' + randomBytes(8).toString('hex');
  await base.pool.query('CREATE SCHEMA ' + schema);
  const url = new URL(connectionString);
  url.searchParams.set('options', '-c search_path=' + schema + ',public');
  const db = createDbPool({ connectionString: url.href });
  const dataDir = await mkdtemp(path.join(tmpdir(), 'xiaowei-save-'));
  let service, server, blockedBucket;
  const rateChecks = [];
  t.after(async () => {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    service?.close();
    await db.pool.end();
    await base.pool.query('DROP SCHEMA ' + schema + ' CASCADE');
    await base.pool.end();
    await rm(dataDir, { recursive: true, force: true });
  });

  // 空库安装 + 重复幂等执行 initPgSchema
  await initPgSchema(db);
  await initPgSchema(db);

  service = await createCosmosService({
    db,
    dataDir,
    log: () => {},
    checkRateLimit: (key, bucket, max, windowMs) => {
      rateChecks.push([key, bucket, max, windowMs]);
      return bucket !== blockedBucket;
    },
    getClientIp: () => '127.0.0.1',
    getLiveOverviewToday: () => [],
  });

  const createAccount = async (name) =>
    Number(
      (
        await db.qGet(
          "INSERT INTO member_users(username, username_lower, password_hash, created_at) VALUES (?, ?, 'unused', ?) RETURNING id",
          name,
          name,
          Date.now(),
        )
      ).id,
    );
  const createSession = async (id) => {
    const token = randomUUID();
    await db.qRun(
      'INSERT INTO member_sessions(token, member_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
      token,
      id,
      Date.now() + 600000,
      Date.now(),
    );
    return token;
  };

  const a = await createAccount('xw_alpha');
  const b = await createAccount('xw_beta');
  const desktop = await createSession(a);
  const phone = await createSession(a);
  const other = await createSession(b);
  const endpoint = '/api/member/xiaowei-save';

  server = createServer(async (req, res) => {
    const reqUrl = new URL(req.url, origin);
    const handled = await service.handleRequest(req, res, reqUrl, reqUrl.pathname, (response, status, data) => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(data));
    });
    if (!handled) res.writeHead(404).end('{}');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;

  async function api(token, body, { method, source = origin } = {}) {
    const m = method || (body !== undefined ? 'POST' : 'GET');
    const headers = { origin: source, 'content-type': 'application/json' };
    if (token) headers.cookie = 'nn_member_sid=' + token;
    const response = await fetch(origin + endpoint, {
      method: m,
      headers,
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    assert.match(response.headers.get('cache-control') || '', /no-store/);
    return { status: response.status, ...(await response.json()) };
  }

  // 1. 游客 401、方法不支持 405、跨站写 403
  assert.equal((await api('')).status, 401);
  assert.equal((await api('', { action: 'checkin', memberId: a })).status, 401);
  assert.equal((await api(desktop, undefined, { method: 'PUT' })).status, 405);
  assert.equal((await api(desktop, { action: 'checkin', memberId: a }, { source: 'https://evil.example' })).status, 403);
  assert.equal((await db.qAll('SELECT * FROM xiaowei_saves')).length, 0);

  // 2. IP 限流在查会话之前拒绝，读写分离 + 会员写限额
  await t.test('限流在查会话前拒绝，不消耗 DB 会话查询', async (st) => {
    const qGetSpy = st.mock.method(db, 'qGet');
    for (const [bucket, body] of [
      ['xiaowei_save_read_ip', undefined],
      ['xiaowei_save_write_ip', { action: 'checkin', memberId: a }],
    ]) {
      rateChecks.length = 0;
      blockedBucket = bucket;
      assert.equal((await api(desktop, body)).status, 429);
      assert.equal(qGetSpy.mock.callCount(), 0);
      assert.equal(rateChecks.length, 1);
      assert.equal(rateChecks[0][1], bucket);
    }
    rateChecks.length = 0;
    blockedBucket = 'xiaowei_save';
    assert.equal((await api(desktop, { action: 'checkin', memberId: a })).status, 429);
    assert.deepEqual(
      rateChecks.map((x) => x[1]),
      ['xiaowei_save_write_ip', 'xiaowei_save'],
    );
    blockedBucket = undefined;
  });

  // 3. 畸形 JSON 400、超限 8192B 返回 413、缺失 memberId 返回 400、跨账号 memberId 返回 409
  assert.equal((await api(desktop, '{')).status, 400);
  assert.equal((await api(desktop, JSON.stringify({ action: 'checkin', memberId: a }).padEnd(8193))).status, 413);
  assert.equal((await api(desktop, { action: 'checkin' })).status, 400);
  assert.equal((await api(other, { action: 'checkin', memberId: a })).status, 409);

  // 4. 空档并发 import：仅一个成功，另一个 409，不覆盖云端
  const today = bjDayNum(Date.now());
  const counts = Array(CARD_COUNT).fill(0);
  counts[0] = 1;
  const impBody = { action: 'import', memberId: a, legacy: { dates: [today], used: { [today]: 1 }, counts } };
  const impResults = await Promise.all([api(desktop, impBody), api(phone, impBody)]);
  assert.deepEqual(impResults.map((r) => r.status).sort(), [200, 409]);

  // 5. 跨设备读取与并发抽卡互斥（仅 1 次成功，另 1 次 409）
  const readOnPhone = await api(phone);
  assert.equal(readOnPhone.status, 200);
  assert.equal(readOnPhone.revision, 1);
  assert.equal(readOnPhone.left, 6);

  const drawResults = await Promise.all([
    api(desktop, { action: 'draw', memberId: a }),
    api(phone, { action: 'draw', memberId: a }),
  ]);
  assert.deepEqual(drawResults.map((r) => r.status).sort(), [200, 409]);
  const won = drawResults.find((r) => r.status === 200);
  assert.equal(won.left, 5);
  assert.ok(won.state.pending.ticket);

  // 揭晓凭证幂等
  assert.equal((await api(phone, { action: 'reveal', memberId: a, ticket: won.state.pending.ticket })).status, 200);
  assert.equal((await api(desktop, { action: 'reveal', memberId: a, ticket: won.state.pending.ticket })).status, 200);

  // 6. 并发领豆奶互斥（仅 1 次成功）
  const milkResults = await Promise.all([
    api(desktop, { action: 'milk', memberId: a, flavor: 0, scene: 0 }),
    api(phone, { action: 'milk', memberId: a, flavor: 0, scene: 0 }),
  ]);
  assert.deepEqual(milkResults.map((r) => r.status).sort(), [200, 409]);

  // 7. 账号隔离：beta 读不到 alpha 的任何进度
  const betaSnap = await api(other);
  assert.equal(betaSnap.status, 200);
  assert.equal(betaSnap.revision, 0);
  assert.deepEqual(betaSnap.state.dates, []);
  assert.deepEqual(betaSnap.state.fridge, []);

  // 8. 重复执行 initPgSchema 保留数据，会员注销级联删除
  await initPgSchema(db);
  const afterReinit = await readXiaoweiSave(db, a);
  assert.equal(afterReinit.milkUsed, true);
  assert.deepEqual(afterReinit.state.fridge, [0]);

  await db.qRun('DELETE FROM member_users WHERE id = ?', a);
  assert.deepEqual(await db.qAll('SELECT * FROM xiaowei_saves WHERE member_id = ?', a), []);
});
