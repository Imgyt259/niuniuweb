import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Use a disposable PostgreSQL database. Never fall back to the site's DATABASE_URL.
const connectionString = process.env.LIYUXUAN_TEST_DATABASE_URL;
test('鲤鱼炫鱼塘天气授权按水友账户跨设备保存', { skip: !connectionString }, async t => {
  const { createDbPool, initPgSchema } = await import('../db.mjs');
  const { createCosmosService } = await import('../cosmos.mjs');
  const base = createDbPool({ connectionString });
  const schema = 'pond_' + randomUUID().replaceAll('-', '');
  await base.pool.query('CREATE SCHEMA ' + schema);
  const url = new URL(connectionString);
  url.searchParams.set('options', '-c search_path=' + schema + ',public');
  const db = createDbPool({ connectionString: url.href });
  const dataDir = await mkdtemp(join(tmpdir(), 'liyuxuan-'));
  let service, server, limitWrites = false;
  t.after(async () => {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    service?.close();
    await db.pool.end();
    await base.pool.query('DROP SCHEMA ' + schema + ' CASCADE');
    await base.pool.end();
    await rm(dataDir, { recursive: true, force: true });
  });
  await initPgSchema(db);
  service = await createCosmosService({
    db, dataDir, log() {},
    checkRateLimit: (_, action) => !(limitWrites && action === 'liyuxuan_weather_consent'),
    getClientIp: () => '127.0.0.1', getLiveOverviewToday: () => [],
  });
  const account = async name => (await db.qGet(
    "INSERT INTO member_users(username, username_lower, password_hash, created_at) VALUES (?, ?, 'unused', ?) RETURNING id",
    name, name, Date.now(),
  )).id;
  async function session(id) {
    const token = randomUUID();
    await db.qRun('INSERT INTO member_sessions(token, member_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
      token, id, Date.now() + 600000, Date.now());
    return token;
  }
  const a = await account('alpha'), b = await account('beta');
  const desktop = await session(a), phone = await session(a), other = await session(b);
  const endpoint = '/api/member/liyuxuan-weather-consent';
  server = createServer(async (req, res) => {
    const url = new URL(req.url, origin);
    await service.handleRequest(req, res, url, url.pathname, (response, status, data) => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(data));
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  async function preference(token, body, source = origin, path = endpoint) {
    const response = await fetch(origin + path, {
      method: body ? 'POST' : 'GET',
      headers: { origin: source, cookie: 'nn_member_sid=' + token, 'content-type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(5000),
    });
    if (response.ok && path === endpoint) assert.match(response.headers.get('cache-control'), /no-store/);
    return { status: response.status, ...await response.json() };
  }
  const grant = { memberId: a, enabled: true };
  const revoke = { memberId: a, enabled: false };
  const memberInfo = await preference(desktop, undefined, origin, '/api/member/me');
  assert.equal(memberInfo.member.id, a);
  assert.deepEqual(await preference(''), { status: 200, memberId: null, enabled: false });
  assert.equal((await preference('', grant)).status, 401);
  assert.deepEqual(await preference(desktop), { status: 200, ...revoke });
  assert.equal((await preference(desktop, { ...grant, enabled: 'false' })).status, 400);
  assert.equal((await preference(desktop, { ...grant, latitude: 1 })).status, 400);
  assert.equal((await preference(desktop, grant, 'https://other.example')).status, 403);
  limitWrites = true;
  assert.equal((await preference(desktop, grant)).status, 429);
  assert.deepEqual(await preference(phone), { status: 200, ...revoke });
  limitWrites = false;
  const both = await Promise.all([preference(desktop, grant), preference(phone, grant)]);
  for (const response of both) assert.deepEqual(response, { status: 200, ...grant });
  assert.deepEqual(await preference(desktop, undefined, origin, '/api/member/me'), memberInfo);
  assert.equal((await preference(desktop, grant)).status, 200);
  await initPgSchema(db);
  assert.deepEqual(await preference(phone), { status: 200, ...grant });
  assert.deepEqual(await preference(other), { status: 200, memberId: b, enabled: false });
  assert.equal((await preference(other, revoke)).status, 409);
  assert.deepEqual(await db.qAll('SELECT * FROM liyuxuan_weather_consents'), [{ member_id: a }]);
  assert.equal((await preference(phone, revoke)).status, 200);
  assert.equal((await preference(phone, revoke)).status, 200);
  assert.deepEqual(await preference(desktop), { status: 200, ...revoke });
  assert.deepEqual(await db.qAll('SELECT * FROM liyuxuan_weather_consents'), []);
  await preference(desktop, grant);
  await db.qRun('DELETE FROM member_users WHERE id = ?', a);
  assert.deepEqual(await db.qAll('SELECT * FROM liyuxuan_weather_consents'), []);
});
