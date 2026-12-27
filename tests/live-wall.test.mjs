import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {
  createLiveWallService,
  normalizePolicy,
  parseProfileRoomPayload,
  parseRoomId,
  signHuyaAntiCode,
} from '../live-wall.mjs';

function md5(s) {
  return crypto.createHash('md5').update(s).digest('hex');
}

function makeFakeProfileRoom({
  liveStatus = 'ON',
  uid = 1199665096295,
  streamName = '1199665096295-1199665096295-5148739149257867264-2399330315918-10057-A-0-1',
  wsTime = '6b320fc1',
  fmPlain = 'DWq8BcJ3h6DJt6TY_$0_$1_$2_$3',
} = {}) {
  const fm = encodeURIComponent(Buffer.from(fmPlain, 'utf8').toString('base64'));
  const antiCode = `wsSecret=placeholder&wsTime=${wsTime}&fm=${fm}&ctype=tars_mp&fs=bgct&t=102`;
  return {
    status: 200,
    data: {
      liveStatus,
      chTopId: uid,
      subChId: uid,
      profileInfo: {
        uid,
        nick: '了了【牛牛】',
        avatar180: 'http://huyaimg.msstatic.com/avatar/1001.jpg',
      },
      liveData: {
        introduction: 'CS2 排位冲分',
        gameFullName: 'CS2',
        screenshot: 'http://live-cover.msstatic.com/huyalive/1001.jpg',
        totalCount: 42000,
      },
      stream: {
        vMultiStreamInfo: [
          { sDisplayName: '蓝光4M', iBitRate: 4000 },
          { sDisplayName: '超清', iBitRate: 2000 },
          { sDisplayName: '流畅', iBitRate: 500 },
        ],
        baseSteamInfoList: [
          {
            sCdnType: 'AL',
            sStreamName: streamName,
            sFlvUrl: 'http://al.flv.huya.com/src',
            sFlvUrlSuffix: 'flv',
            sFlvAntiCode: antiCode,
            sHlsUrl: 'http://al.hls.huya.com/src',
            sHlsUrlSuffix: 'm3u8',
            sHlsAntiCode: antiCode,
          },
          {
            sCdnType: 'TX',
            sStreamName: streamName,
            sFlvUrl: 'http://tx.flv.huya.com/src',
            sFlvUrlSuffix: 'flv',
            sFlvAntiCode: antiCode,
            sHlsUrl: 'http://tx.hls.huya.com/src',
            sHlsUrlSuffix: 'm3u8',
            sHlsAntiCode: antiCode,
          },
          {
            sCdnType: 'EVIL',
            sStreamName: streamName,
            sFlvUrl: 'https://evil.example.com/src',
            sFlvUrlSuffix: 'flv',
            sFlvAntiCode: antiCode,
            sHlsUrl: 'javascript:alert(1)',
            sHlsUrlSuffix: 'm3u8',
            sHlsAntiCode: antiCode,
          },
        ],
      },
    },
  };
}

test('parseRoomId and normalizePolicy enforce strict boundary rules', () => {
  assert.equal(parseRoomId('31460383'), '31460383');
  assert.equal(parseRoomId(' 10188 '), '10188');
  assert.equal(parseRoomId(''), null);
  assert.equal(parseRoomId('abc'), null);
  assert.equal(parseRoomId('../31460383'), null);
  assert.equal(parseRoomId('12345678901234567'), null);

  assert.equal(normalizePolicy('allow'), 'allow');
  assert.equal(normalizePolicy('CLIENT_GUARD'), 'client_guard');
  assert.equal(normalizePolicy('disabled'), 'disabled');
  assert.equal(normalizePolicy('unknown'), 'allow');
});

test('signHuyaAntiCode computes exact tars_mp wsSecret and query parameters', () => {
  const nowMs = 1798356000000;
  const uid = 1199665096295;
  const streamName = 'stream-abc-123';
  const wsTime = '6b320fc1';
  const fmPlain = 'DWq8BcJ3h6DJt6TY_$0_$1_$2_$3';
  const fm = encodeURIComponent(Buffer.from(fmPlain, 'utf8').toString('base64'));
  const antiCode = `wsTime=${wsTime}&fm=${fm}&ctype=tars_mp&fs=bgct&t=102`;

  const qs = signHuyaAntiCode({ streamName, antiCode, uid, nowMs });
  assert.ok(qs);
  const p = new URLSearchParams(qs);
  const expectedSeqId = String(uid + nowMs);
  const expectedSs = md5(`${expectedSeqId}|tars_mp|102`);
  const expectedSecret = md5(`DWq8BcJ3h6DJt6TY_${uid}_${streamName}_${expectedSs}_${wsTime}`);

  assert.equal(p.get('wsSecret'), expectedSecret);
  assert.equal(p.get('wsTime'), wsTime);
  assert.equal(p.get('seqid'), expectedSeqId);
  assert.equal(p.get('ctype'), 'tars_mp');
  assert.equal(p.get('t'), '102');
  assert.equal(p.get('u'), String(uid));
  assert.equal(p.get('ver'), '1');
  assert.equal(p.get('fs'), 'bgct');
});

test('parseProfileRoomPayload filters untrusted hosts and returns signed lines and danmaku IDs', () => {
  const payload = makeFakeProfileRoom();
  const parsed = parseProfileRoomPayload('31460383', payload, { policy: 'client_guard', nowMs: 1798356000000 });
  assert.equal(parsed.room_id, '31460383');
  assert.equal(parsed.policy, 'client_guard');
  assert.equal(parsed.is_live, true);
  assert.equal(parsed.presenter_uid, 1199665096295);
  assert.equal(parsed.channel_id, 1199665096295);
  assert.equal(parsed.sub_channel_id, 1199665096295);
  assert.equal(parsed.cover_url, 'https://live-cover.msstatic.com/huyalive/1001.jpg');
  assert.deepEqual(parsed.lines.map((l) => l.cdn), ['AL', 'TX']);
  assert.ok(parsed.lines[0].flv_url.startsWith('https://al.flv.huya.com/src/'));
  assert.ok(parsed.lines[0].hls_url.startsWith('https://al.hls.huya.com/src/'));
  assert.deepEqual(parsed.bitrates.map((b) => b.bitrate), [0, 4000, 2000, 500]);

  const offline = parseProfileRoomPayload('31460383', makeFakeProfileRoom({ liveStatus: 'OFF' }), { nowMs: 1798356000000 });
  assert.equal(offline.is_live, false);
  assert.deepEqual(offline.lines, []);
});

test('createLiveWallService enforces whitelist, policy, 30s cache, single-flight dedupe, and 5s refresh cooldown', async () => {
  let clock = 1798356000000;
  let calls = 0;
  let failNext = false;
  const whitelist = new Map([
    ['31460383', { room_id: '31460383', name: '了了【牛牛】', policy: 'allow' }],
    ['31442620', { room_id: '31442620', name: '乔乔乔大王', policy: 'disabled' }],
  ]);

  const svc = createLiveWallService({
    getWhitelistMap: () => whitelist,
    cacheTtlMs: 30000,
    refreshCooldownMs: 5000,
    now: () => clock,
    fetchProfileRoom: async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 15));
      if (failNext) throw new Error('upstream down');
      return makeFakeProfileRoom();
    },
  });

  // Invalid / non-whitelisted / disabled fail before upstream
  assert.equal((await svc.getStream('bad-id')).status, 400);
  assert.equal((await svc.getStream('999999')).status, 404);
  assert.equal((await svc.getStream('31442620')).status, 403);
  assert.equal(calls, 0);

  // Concurrent requests coalesce into a single upstream fetch
  const burst = await Promise.all(Array.from({ length: 8 }, () => svc.getStream('31460383')));
  assert.equal(calls, 1);
  assert.ok(burst.every((r) => r.ok && r.status === 200 && r.data.lines.length === 2));

  // Cached hit inside 30s window still generates fresh unique anonymous viewer u + seqid per response & per CDN line
  clock += 2000;
  const hit = await svc.getStream('31460383');
  assert.equal(hit.cached, true);
  assert.equal(calls, 1);
  const hit2 = await svc.getStream('31460383');
  assert.equal(hit2.cached, true);
  assert.equal(calls, 1);
  const u1Al = new URL(hit.data.lines[0].flv_url).searchParams.get('u');
  const u1Tx = new URL(hit.data.lines[1].flv_url).searchParams.get('u');
  const u2Al = new URL(hit2.data.lines[0].flv_url).searchParams.get('u');
  const s1Al = new URL(hit.data.lines[0].flv_url).searchParams.get('seqid');
  const s1Tx = new URL(hit.data.lines[1].flv_url).searchParams.get('seqid');
  const s2Al = new URL(hit2.data.lines[0].flv_url).searchParams.get('seqid');
  assert.notEqual(u1Al, String(hit.data.presenter_uid), 'viewer u must not reuse presenter_uid');
  assert.notEqual(u1Al, u1Tx, 'each CDN line gets a distinct viewer u');
  assert.notEqual(s1Al, s1Tx, 'each CDN line gets a distinct seqid');
  assert.notEqual(s1Al, s2Al, 'cached hits must re-sign with distinct seqid per request');

  // Client EOF/ended/stream-dry recovery, clean mode, mobile density, share, reorder, and solo guardrails stay wired
  const clientJs = fs.readFileSync('public/assets/live-wall.js', 'utf8');
  const clientCss = fs.readFileSync('public/assets/live-wall.css', 'utf8');
  const clientHtml = fs.readFileSync('public/live-wall.html', 'utf8');
  assert.match(clientJs, /Events\.LOADING_COMPLETE/);
  assert.match(clientJs, /Events\.STATISTICS_INFO/);
  assert.match(clientJs, /ctrl\.video\.onended/);
  assert.match(clientJs, /ctrl\.video\.ended/);
  assert.match(clientJs, /stream-eof/);
  assert.match(clientJs, /toggleCleanMode/);
  assert.match(clientJs, /shareCurrentWall/);
  assert.match(clientJs, /moveRoomToIndex/);
  assert.match(clientJs, /soloTileAudio/);
  assert.match(clientHtml, /id="lwCleanBtn"/);
  assert.match(clientHtml, /id="lwMobileMoreBtn"/);
  assert.match(clientHtml, /id="lwShareBtn"/);
  assert.match(clientHtml, /id="lwExitCleanPill"/);
  assert.doesNotMatch(clientCss, /@media \(max-width: 680px\)[\s\S]*?\.lw-density-select\s*\{[^}]*display:\s*none/);

  // Refresh inside 5s cooldown after first refresh is throttled
  clock += 4000;
  const r1 = await svc.getStream('31460383', { refresh: true });
  assert.equal(r1.ok, true);
  assert.equal(calls, 2);
  clock += 1000;
  const r2 = await svc.getStream('31460383', { refresh: true });
  assert.equal(r2.cached, true);
  assert.equal(calls, 2);

  // After TTL expires, upstream error falls back to stale cache
  clock += 31000;
  failNext = true;
  const stale = await svc.getStream('31460383');
  assert.equal(stale.ok, true);
  assert.equal(stale.stale, true);
  assert.equal(calls, 3);
});

test('deploy/Caddyfile scopes no-referrer and Huya CSP strictly to /live-wall and Dockerfile ships live-wall.mjs', () => {
  const caddy = fs.readFileSync('deploy/Caddyfile', 'utf8');
  const dockerfile = fs.readFileSync('deploy/Dockerfile', 'utf8');

  assert.match(caddy, /~(\^\/live-wall\/\?\$)\s+"no-referrer"/);
  assert.match(caddy, /default\s+"strict-origin-when-cross-origin"/);
  assert.match(caddy, /~(\^\/live-wall\/\?\$)\s+"'self' https: wss:\/\/cdnws\.api\.huya\.com"/);
  assert.match(caddy, /~(\^\/star\/liyuxuan\/\?\$)\s+"'self' https:\/\/get\.geojs\.io https:\/\/api\.open-meteo\.com"/);
  assert.match(caddy, /map \{path\} \{doc_media\}[\s\S]*?~(\^\/live-wall\/\?\$)\s+"'self' blob: https:"[\s\S]*?default\s+"'self'"/);
  assert.match(caddy, /map \{path\} \{doc_worker\}[\s\S]*?~(\^\/live-wall\/\?\$)\s+"'self' blob:"[\s\S]*?default\s+"'self'"/);
  assert.match(dockerfile, /live-wall\.mjs/);
});

function loadBrowserDanmakuModule() {
  const code = fs.readFileSync('public/assets/huya-danmaku.js', 'utf8');
  const ctx = {
    TextDecoder,
    TextEncoder,
    Uint8Array,
    ArrayBuffer,
    DataView,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Set,
    Map,
    Math,
    Number,
    String,
    Array,
    Object,
    Date,
    RangeError,
  };
  ctx.globalThis = ctx;
  vm.runInNewContext(code, ctx);
  return ctx.NNHuyaDanmaku;
}

function buildJceStringField(tag, text) {
  const bytes = Buffer.from(text, 'utf8');
  return Buffer.concat([Buffer.from([(tag << 4) | 6, bytes.length]), bytes]);
}

function buildJceIntField(tag, val) {
  if (val === 0) return Buffer.from([(tag << 4) | 12]);
  if (val >= -128 && val <= 127) return Buffer.from([(tag << 4) | 0, val & 0xff]);
  if (val >= -32768 && val <= 32767) return Buffer.from([(tag << 4) | 1, (val >> 8) & 0xff, val & 0xff]);
  const b = Buffer.alloc(5);
  b[0] = (tag << 4) | 2;
  b.writeInt32BE(val, 1);
  return b;
}

function buildJceStructField(tag, inner) {
  return Buffer.concat([Buffer.from([(tag << 4) | 10]), inner, Buffer.from([0x0b])]);
}

function buildJceBytesField(tag, bytes) {
  return Buffer.concat([Buffer.from([(tag << 4) | 13, 0x00]), buildJceIntField(0, bytes.length), bytes]);
}

test('browser huya-danmaku encodes subscribe/heartbeat and decodes cmd7 chat frames safely', () => {
  const D = loadBrowserDanmakuModule();

  assert.equal(D.encodeSubscribe('bad'), null);
  const sub = D.encodeSubscribe(1199669529536);
  assert.ok(sub instanceof Uint8Array && sub.length > 20);
  const subText = Buffer.from(sub).toString('utf8');
  assert.ok(subText.includes('live:1199669529536'));
  assert.ok(subText.includes('chat:1199669529536'));

  const hb = D.encodeHeartbeat();
  assert.deepEqual(Array.from(hb), [0x00, 20]);

  assert.equal(D.decodeWsFrame(D.encodeCmd(17, null)).event, 'sub_ack');
  assert.equal(D.decodeWsFrame(D.encodeCmd(21, null)).event, 'hb_ack');

  // Synthesize a realistic cmd 7 push frame containing uri=1400 chat message + RGB color
  const userStruct = buildJceStructField(0, buildJceStringField(2, '测试水友'));
  const contentField = buildJceStringField(3, '牛牛宇宙同屏真稳');
  const formatStruct = buildJceStructField(6, buildJceIntField(0, 0xef2874));
  const chatBody = Buffer.concat([userStruct, contentField, formatStruct]);
  const pushInner = Buffer.concat([
    buildJceIntField(1, 1400),
    buildJceBytesField(2, chatBody),
    buildJceIntField(5, 98765),
  ]);
  const fullFrame = D.encodeCmd(7, pushInner);
  const decoded = D.decodeWsFrame(fullFrame);
  assert.equal(decoded.messages.length, 1);
  assert.equal(decoded.messages[0].nick, '测试水友');
  assert.equal(decoded.messages[0].content, '牛牛宇宙同屏真稳');
  assert.equal(decoded.messages[0].color, '#ef2874');
  assert.equal(decoded.messages[0].id, '98765');

  // Corrupt / truncated frames never throw
  for (const bad of [new Uint8Array([0xff, 0xff]), new Uint8Array([0x0a, 0x06, 0x7f]), new Uint8Array(0)]) {
    const out = D.decodeWsFrame(bad);
    assert.ok(Array.isArray(out.messages));
  }
});

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
    srv.on('error', reject);
  });
}

async function waitForHealth(origin, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('server.mjs failed to become healthy within timeout');
}

const pgTestUrl = process.env.NNCM_TEST_DATABASE_URL;
test('server.mjs + PostgreSQL 集成验证：/live-wall 页面、白名单与策略接口、安全头与会员会话共存', { skip: !pgTestUrl }, async (t) => {
  const { createDbPool, initPgSchema } = await import('../db.mjs');
  const base = createDbPool({ connectionString: pgTestUrl });
  const schema = 'lw_' + crypto.randomUUID().replaceAll('-', '');
  await base.pool.query('CREATE SCHEMA ' + schema);
  const schemaUrl = new URL(pgTestUrl);
  schemaUrl.searchParams.set('options', '-c search_path=' + schema + ',public');
  const db = createDbPool({ connectionString: schemaUrl.href });
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nncm-lw-pg-'));
  let child = null;

  t.after(async () => {
    if (child && child.exitCode === null) {
      child.kill('SIGTERM');
      await new Promise((resolve) => {
        const tm = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} resolve(); }, 3000);
        child.once('exit', () => { clearTimeout(tm); resolve(); });
      });
    }
    await db.pool.end();
    await base.pool.query('DROP SCHEMA ' + schema + ' CASCADE');
    await base.pool.end();
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  await initPgSchema(db);
  await db.qRun(
    "INSERT INTO rooms(room_id, nick, avatar, live_status, live_since, updated_at) VALUES (?, ?, ?, 'ON', ?, ?) ON CONFLICT (room_id) DO UPDATE SET live_status = 'ON', nick = EXCLUDED.nick",
    '31460383',
    '了了【牛牛】',
    '',
    Date.now() - 60000,
    Date.now()
  );

  const port = await getFreePort();
  const origin = `http://127.0.0.1:${port}`;
  let stderrBuf = '';
  child = spawn(process.execPath, ['server.mjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: String(port),
      DATABASE_URL: schemaUrl.href,
      DATA_DIR: dataDir,
      NNCM_LIVE_WALL_DISABLED_ROOMS: '10188',
      NNCM_LIVE_WALL_GUARD_ROOMS: '116864',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stderr.on('data', (d) => { stderrBuf += d.toString('utf8'); });

  await waitForHealth(origin).catch((err) => {
    throw new Error(`${err.message}\nstderr:\n${stderrBuf}`);
  });

  // 1. /live-wall serves HTML with no-referrer and versioned local assets
  const pageRes = await fetch(`${origin}/live-wall`);
  assert.equal(pageRes.status, 200);
  assert.equal(pageRes.headers.get('referrer-policy'), 'no-referrer');
  const html = await pageRes.text();
  assert.match(html, /\/assets\/mpegts\.min\.js\?v=/);
  assert.match(html, /\/assets\/huya-danmaku\.js\?v=/);
  assert.match(html, /\/assets\/live-wall\.js\?v=/);
  assert.match(html, /\/assets\/member-ui\.js\?v=/);

  // 2. Homepage does not get server-side no-referrer override
  const homeRes = await fetch(`${origin}/`);
  assert.equal(homeRes.status, 200);
  assert.equal(homeRes.headers.get('referrer-policy'), null);

  // 3. /api/live-wall/rooms reads PG live_status and enforces env policy overrides
  const roomsRes = await fetch(`${origin}/api/live-wall/rooms`);
  assert.equal(roomsRes.status, 200);
  assert.match(roomsRes.headers.get('cache-control') || '', /max-age=10/);
  const roomsJson = await roomsRes.json();
  assert.ok(Array.isArray(roomsJson.rooms) && roomsJson.rooms.length >= 10);
  const liaoliao = roomsJson.rooms.find((r) => r.room_id === '31460383');
  const disabledRoom = roomsJson.rooms.find((r) => r.room_id === '10188');
  const guardRoom = roomsJson.rooms.find((r) => r.room_id === '116864');
  assert.equal(liaoliao.live_status, 'ON');
  assert.equal(liaoliao.policy, 'allow');
  assert.equal(disabledRoom.policy, 'disabled');
  assert.equal(guardRoom.policy, 'client_guard');

  // 4. Method guard, boundary validation, whitelist, and disabled policy
  const postRooms = await fetch(`${origin}/api/live-wall/rooms`, { method: 'POST' });
  assert.equal(postRooms.status, 405);
  assert.match(postRooms.headers.get('allow') || '', /GET/);

  assert.equal((await fetch(`${origin}/api/live-wall/stream/not-a-room`)).status, 400);
  assert.equal((await fetch(`${origin}/api/live-wall/stream/99999999`)).status, 404);
  const disRes = await fetch(`${origin}/api/live-wall/stream/10188`);
  assert.equal(disRes.status, 403);
  assert.equal((await disRes.json()).policy, 'disabled');

  // 5. Shared member identity endpoint works alongside live-wall
  const meRes = await fetch(`${origin}/api/member/me`);
  assert.equal(meRes.status, 200);
  const meJson = await meRes.json();
  assert.equal(meJson.logged_in, false);
});
