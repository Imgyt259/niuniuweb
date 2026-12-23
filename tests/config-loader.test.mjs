import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadRoomsConfig, resolveConfigPath, isExampleRoom } from '../config-loader.mjs';
import { loadExpectedRooms } from '../deploy/check-release.mjs';

const REAL_CFG = JSON.stringify({
  rooms: [
    { room: '10188', nick: 'DANK1NG', group: 'boss_behind' },
    { room: '116864', nick: 'Karsamzing苏弟', group: 'boss_niuniu' },
  ],
});

const EXAMPLE_CFG = JSON.stringify({
  rooms: [
    { room: '100001', nick: '示例主播A' },
    { room: '100002', nick: '示例主播B' },
  ],
});

test('config-loader resolves NNCM_CONFIG_PATH > DATA_DIR/config.json > appDir/config.json', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'nncm-cfg-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const appDir = join(root, 'app');
  const dataDir = join(root, 'data');
  const customPath = join(root, 'custom.json');
  mkdirSync(appDir, { recursive: true });
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(join(appDir, 'config.example.json'), EXAMPLE_CFG);
  writeFileSync(join(appDir, 'config.json'), JSON.stringify({ rooms: [{ room: '30279668', nick: 'AppRoom' }] }));
  writeFileSync(join(dataDir, 'config.json'), REAL_CFG);
  writeFileSync(customPath, JSON.stringify({ rooms: [{ room: '31460373', nick: 'EnvRoom' }] }));

  // 1. Explicit NNCM_CONFIG_PATH wins
  const envRes = loadRoomsConfig({ appDir, dataDir, env: { NODE_ENV: 'production', NNCM_CONFIG_PATH: customPath } });
  assert.equal(envRes.source, 'env');
  assert.deepEqual(envRes.rooms.map((r) => r.room), ['31460373']);

  // 2. DATA_DIR/config.json wins over appDir/config.json
  const dataRes = loadRoomsConfig({ appDir, dataDir, env: { NODE_ENV: 'production' } });
  assert.equal(dataRes.source, 'data');
  assert.deepEqual(dataRes.rooms.map((r) => r.room), ['10188', '116864']);

  // 3. appDir/config.json used when DATA_DIR has no config.json
  const appRes = loadRoomsConfig({ appDir, dataDir: join(root, 'empty-data'), env: { NODE_ENV: 'production' } });
  assert.equal(appRes.source, 'app');
  assert.deepEqual(appRes.rooms.map((r) => r.room), ['30279668']);
});

test('config-loader allows config.example.json in non-production, fails fast in production', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'nncm-cfg-prod-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const appDir = join(root, 'app');
  const dataDir = join(root, 'data');
  mkdirSync(appDir, { recursive: true });
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(join(appDir, 'config.example.json'), EXAMPLE_CFG);

  // Dev fallback works
  const devRes = loadRoomsConfig({ appDir, dataDir, env: { NODE_ENV: 'development' } });
  assert.equal(devRes.source, 'example');
  assert.equal(devRes.isExample, true);
  assert.equal(devRes.rooms.length, 2);

  // Production fails when missing
  assert.throws(
    () => loadRoomsConfig({ appDir, dataDir, env: { NODE_ENV: 'production' } }),
    /missing production config\.json/
  );

  // Production fails when config.json contains example placeholder rooms
  writeFileSync(join(dataDir, 'config.json'), EXAMPLE_CFG);
  assert.throws(
    () => loadRoomsConfig({ appDir, dataDir, env: { NODE_ENV: 'production' } }),
    /example placeholder rooms/
  );

  // Production fails when config.json has empty rooms
  writeFileSync(join(dataDir, 'config.json'), JSON.stringify({ rooms: [] }));
  assert.throws(
    () => loadRoomsConfig({ appDir, dataDir, env: { NODE_ENV: 'production' } }),
    /no valid rooms/
  );

  // Explicit NNCM_CONFIG_PATH missing always throws
  assert.throws(
    () => resolveConfigPath({ appDir, dataDir, env: { NNCM_CONFIG_PATH: join(root, 'nope.json') } }),
    /NNCM_CONFIG_PATH not found/
  );

  assert.equal(isExampleRoom({ room: '100001', nick: '任意' }), true);
  assert.equal(isExampleRoom({ room: '999999', nick: '示例主播C' }), true);
  assert.equal(isExampleRoom({ room: '10188', nick: 'DANK1NG' }), false);
});

test('check-release loadExpectedRooms rejects missing/example config and accepts DATA_DIR/config.json', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'nncm-chk-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const appDir = join(root, 'app');
  const dataDir = join(root, 'data');
  mkdirSync(appDir, { recursive: true });
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(join(appDir, 'config.example.json'), EXAMPLE_CFG);

  assert.deepEqual(loadExpectedRooms({ appDir, dataDir, env: {} }), { ok: false, reason: 'missing-config', rooms: [] });

  writeFileSync(join(dataDir, 'config.json'), EXAMPLE_CFG);
  assert.deepEqual(loadExpectedRooms({ appDir, dataDir, env: {} }), { ok: false, reason: 'example-config', rooms: [] });

  writeFileSync(join(dataDir, 'config.json'), REAL_CFG);
  assert.deepEqual(loadExpectedRooms({ appDir, dataDir, env: {} }), {
    ok: true,
    reason: '',
    rooms: ['10188', '116864'],
  });
});
