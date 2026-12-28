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
  assert.match(clientJs, /resolveSingleAudibleConflict/);
  assert.match(clientJs, /isRecentAudioSwitch/);
  assert.match(clientJs, /mseLivePlayback/);
  assert.match(clientJs, /STARTUP_FALLBACK_TIMEOUT_MS/);
  assert.match(clientJs, /HLS_STARTUP_TIMEOUT_MS/);
  assert.match(clientJs, /webkitEnterFullscreen/);
  assert.match(clientJs, /setTileCssFullscreen/);
  assert.match(clientJs, /startNativeHls/);
  assert.match(clientJs, /disableRemotePlayback\s*=\s*true/);
  assert.match(clientCss, /\.lw-tile\.is-css-fullscreen/);
  assert.match(clientJs, /setSingleActiveVideoMode/);
  assert.match(clientJs, /activateSingleStreamRoom/);
  assert.match(clientHtml, /id="lwSingleStreamBtn"/);
  assert.match(clientHtml, /id="lwStandbyBar"/);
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

test('live-wall.js behavioral: rapid single-AudioFocus switching (20x), mseLivePlayback=false, and FLV startup timeout HLS fallback', async () => {
  const clientSrc = fs.readFileSync('public/assets/live-wall.js', 'utf8');

  function makeLiveWallHarness({
    mseLivePlayback = true,
    flvAutoPlay = true,
    xiaomiSingleAudioFocus = false,
    chromiumWasAlwaysMutedLock = false,
    asyncAudioFocusPause = false,
    asyncPauseEvent = false,
    streamFetchDelayMs = 0,
    standbyFrameDelayMs = 0,
    strictSingleVideoPlayer = false,
    compactMobile = false,
    nativeHlsNotSupported = false,
    nativeHlsNotAllowed = false,
    nativeHlsAdvanceTime = false,
    nativeHlsSingleRvfcOnly = false,
  } = {}) {
    const videos = [];
    const timers = new Map();
    const streamFetches = [];
    let nextTimerId = 1;
    let fakeNow = 1770000000000;

    function createClassList(el) {
      const set = new Set();
      return {
        add(...cs) { for (const c of cs) if (c) set.add(c); el._className = [...set].join(' '); },
        remove(...cs) { for (const c of cs) set.delete(c); el._className = [...set].join(' '); },
        toggle(c, force) {
          const on = typeof force === 'boolean' ? force : !set.has(c);
          if (on) set.add(c); else set.delete(c);
          el._className = [...set].join(' ');
          return on;
        },
        contains(c) { return set.has(c); },
      };
    }

    function createEl(tag, id = '') {
      const listeners = new Map();
      const children = [];
      const attrs = new Map();
      const el = {
        tagName: String(tag).toUpperCase(),
        id,
        dataset: {},
        style: { setProperty() {} },
        hidden: false,
        value: '',
        checked: false,
        textContent: '',
        title: '',
        href: '',
        src: '',
        children,
        parentNode: null,
        _className: '',
        get className() { return el._className; },
        set className(v) {
          el._className = String(v || '');
          el.classList = createClassList(el);
          for (const c of el._className.split(/\s+/).filter(Boolean)) el.classList.add(c);
        },
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
        removeAttribute(k) {
          attrs.delete(k);
          if (k === 'src') el.src = '';
        },
        append(...nodes) {
          for (const n of nodes) {
            if (!n) continue;
            if (typeof n === 'object' && n.tagName === 'FRAGMENT') {
              const moved = [...n.children];
              n.children.length = 0;
              el.append(...moved);
              continue;
            }
            if (typeof n === 'object') {
              if (n.parentNode && Array.isArray(n.parentNode.children)) {
                const idx = n.parentNode.children.indexOf(n);
                if (idx >= 0) n.parentNode.children.splice(idx, 1);
              }
              n.parentNode = el;
              children.push(n);
            }
          }
        },
        replaceChildren(...nodes) {
          children.length = 0;
          el.append(...nodes);
        },
        insertBefore(node, ref) {
          if (node.parentNode && Array.isArray(node.parentNode.children)) {
            const idx = node.parentNode.children.indexOf(node);
            if (idx >= 0) node.parentNode.children.splice(idx, 1);
          }
          node.parentNode = el;
          const refIdx = ref ? children.indexOf(ref) : -1;
          if (refIdx >= 0) children.splice(refIdx, 0, node);
          else children.push(node);
        },
        remove() {
          if (el.parentNode && Array.isArray(el.parentNode.children)) {
            const idx = el.parentNode.children.indexOf(el);
            if (idx >= 0) el.parentNode.children.splice(idx, 1);
          }
          el.parentNode = null;
        },
        addEventListener(type, fn, opts) {
          if (!listeners.has(type)) listeners.set(type, []);
          listeners.get(type).push({ fn, once: Boolean(opts && opts.once) });
        },
        dispatchEvent(evt) {
          const list = [...(listeners.get(evt.type) || [])];
          for (const entry of list) {
            if (entry.once) {
              const arr = listeners.get(evt.type);
              const idx = arr ? arr.indexOf(entry) : -1;
              if (idx >= 0) arr.splice(idx, 1);
            }
            entry.fn.call(el, evt);
          }
        },
        click() {
          el.dispatchEvent({ type: 'click', target: el, preventDefault() {}, stopPropagation() {} });
        },
        querySelector(sel) {
          const walk = (node) => {
            for (const c of node.children || []) {
              if (sel.startsWith('.') && c.classList && c.classList.contains(sel.slice(1))) return c;
              if (sel.startsWith('#') && c.id === sel.slice(1)) return c;
              const hit = walk(c);
              if (hit) return hit;
            }
            return null;
          };
          return walk(el);
        },
        querySelectorAll(sel) {
          const out = [];
          const walk = (node) => {
            for (const c of node.children || []) {
              if (sel.startsWith('.') && c.classList && c.classList.contains(sel.slice(1))) out.push(c);
              walk(c);
            }
          };
          walk(el);
          return out;
        },
        contains(other) {
          if (other === el) return true;
          for (const c of children) if (c.contains && c.contains(other)) return true;
          return false;
        },
        getBoundingClientRect() { return { width: 640, height: 360 }; },
        focus() {},
      };
      el.classList = createClassList(el);

      if (el.tagName === 'VIDEO') {
        let _muted = true;
        let _wasAlwaysMuted = true;
        let _rvfcFired = 0;
        el.paused = true;
        el.ended = false;
        el.error = null;
        el.volume = 0.8;
        el.currentTime = 0;
        el.videoWidth = 1280;
        el.videoHeight = 720;
        el.readyState = 4;
        el._playerHasAudio = true;
        el.buffered = { length: 1, end: () => el.currentTime + (el.src ? 14.0 : 1.2) };
        el.canPlayType = (mime) => (mime === 'application/vnd.apple.mpegurl' ? 'maybe' : '');
        el.getVideoPlaybackQuality = () => ({ totalVideoFrames: 0, droppedVideoFrames: 0 });
        el.requestVideoFrameCallback = (cb) => {
          if (nativeHlsSingleRvfcOnly && el.src && _rvfcFired >= 1) return 0;
          _rvfcFired++;
          return setTimer(() => cb(fakeNow, { mediaTime: el.currentTime }), 16);
        };
        el.cancelVideoFrameCallback = (id) => { if (id) clearTimer(id); };
        const hasChromiumUnmutedAudio = (vid) => vid._playerHasAudio && !vid._wasAlwaysMuted;
        Object.defineProperty(el, '_wasAlwaysMuted', {
          get() { return _wasAlwaysMuted; },
        });
        Object.defineProperty(el, 'muted', {
          get() { return _muted; },
          set(val) {
            const next = Boolean(val);
            const wasMuted = _muted;
            _muted = next;
            if (!next && !el.paused) _wasAlwaysMuted = false;
            // Simulate Chromium Android single-AudioFocus enforcement:
            // unmuting a second playing video immediately pauses any other audible/tainted playing video.
            if ((xiaomiSingleAudioFocus || chromiumWasAlwaysMutedLock) && wasMuted && !next && !el.paused) {
              for (const other of videos) {
                if (other === el || other.paused) continue;
                const conflict = chromiumWasAlwaysMutedLock
                  ? hasChromiumUnmutedAudio(other)
                  : !other.muted;
                if (conflict) {
                  other.paused = true;
                  other.dispatchEvent({ type: 'pause' });
                }
              }
            }
          },
        });
        el.play = () => {
          if (nativeHlsNotSupported && el.src) {
            el.error = { code: 4, message: 'PipelineStatus::PIPELINE_ERROR_INITIALIZATION_FAILED' };
            el.paused = true;
            el.dispatchEvent({ type: 'error' });
            const err = new Error('Failed to load because no supported source was found.');
            err.name = 'NotSupportedError';
            return Promise.reject(err);
          }
          if (nativeHlsNotAllowed && el.src) {
            el.paused = true;
            const err = new Error('play() failed because the user didn\'t interact with the document first.');
            err.name = 'NotAllowedError';
            return Promise.reject(err);
          }
          if (!flvAutoPlay && !el.src) {
            return Promise.resolve();
          }
          if (standbyFrameDelayMs > 0 && el.classList.contains('is-standby')) {
            el.paused = false;
            return Promise.resolve();
          }
          el.paused = false;
          if (!el.muted) _wasAlwaysMuted = false;
          if (strictSingleVideoPlayer) {
            for (const other of videos) {
              if (other !== el && !other.paused) {
                other.paused = true;
                other.dispatchEvent({ type: 'pause' });
              }
            }
          } else if (chromiumWasAlwaysMutedLock && hasChromiumUnmutedAudio(el)) {
            for (const other of videos) {
              if (other !== el && !other.paused && hasChromiumUnmutedAudio(other)) {
                other.paused = true;
                other.dispatchEvent({ type: 'pause' });
              }
            }
          } else if (xiaomiSingleAudioFocus && !el.muted) {
            for (const other of videos) {
              if (other !== el && !other.paused && !other.muted) {
                other.paused = true;
                other.dispatchEvent({ type: 'pause' });
              }
            }
          }
          el.dispatchEvent({ type: 'playing' });
          return Promise.resolve();
        };
        el.pause = () => {
          if (!el.paused) {
            el.paused = true;
            if (asyncPauseEvent) {
              setTimer(() => el.dispatchEvent({ type: 'pause' }), 0);
            } else {
              el.dispatchEvent({ type: 'pause' });
            }
          }
        };
        el.load = () => {
          _wasAlwaysMuted = true;
          _rvfcFired = 0;
          el.error = null;
        };
        videos.push(el);
      }

      return el;
    }

    const byId = new Map();
    for (const id of [
      'lwTopbar', 'lwShell', 'lwSidebar', 'lwBackdrop', 'lwTogglePickerBtn', 'lwMobilePickerBtn',
      'lwMobileCleanBtn', 'lwMobileMoreBtn', 'lwCleanBtn', 'lwExitCleanPill', 'lwShareBtn', 'lwSingleStreamBtn',
      'lwStandbyBar', 'lwExitStandbyBtn', 'lwToast',
      'lwCloseSidebarBtn', 'lwSelectedCount', 'lwSelectedCountMobile', 'lwLiveSummary', 'lwSearchInput',
      'lwLiveOnlyCheck', 'lwLoadAllLiveBtn', 'lwEmptyLoadLiveBtn', 'lwEmptyOpenPickerBtn', 'lwClearWallBtn',
      'lwRefreshRoomsBtn', 'lwRoomList', 'lwQualityMode', 'lwDanmakuToggleBtn', 'lwDanmakuDensity',
      'lwMuteAllBtn', 'lwThemeBtn', 'lwFullscreenBtn', 'lwNoticeStrip', 'lwDismissNoticeBtn', 'lwWallWrap',
      'lwEmptyState', 'lwGrid', 'lwCdnStats', 'lwStage',
    ]) {
      byId.set(id, createEl('div', id));
    }

    const docListeners = new Map();
    const document = {
      hidden: false,
      body: createEl('body', 'body'),
      documentElement: createEl('html', 'html'),
      getElementById: (id) => byId.get(id) || null,
      querySelector: (sel) => {
        if (sel === '.lw-tile.is-css-fullscreen') {
          return byId.get('lwGrid').children.find((t) => t.classList.contains('is-css-fullscreen')) || null;
        }
        return null;
      },
      querySelectorAll: () => [],
      createElement: (tag) => createEl(tag),
      createElementNS: (_ns, tag) => createEl(tag),
      createDocumentFragment: () => createEl('fragment'),
      createTextNode: (t) => ({ nodeType: 3, textContent: String(t) }),
      addEventListener: (type, fn) => {
        if (!docListeners.has(type)) docListeners.set(type, []);
        docListeners.get(type).push(fn);
      },
    };

    const mpegtsPlayers = [];
    const setTimer = (fn, ms = 0) => {
      const id = nextTimerId++;
      timers.set(id, { fn, at: fakeNow + ms, interval: 0 });
      return id;
    };
    const clearTimer = (id) => { timers.delete(id); };
    const setInt = (fn, ms = 1000) => {
      const id = nextTimerId++;
      timers.set(id, { fn, at: fakeNow + ms, interval: ms });
      return id;
    };
    const clearInt = (id) => { timers.delete(id); };

    const windowObj = {
      location: { origin: 'https://nncm.top', search: '?rooms=31460383,25299188&layout=2' },
      matchMedia: () => ({ matches: compactMobile }),
      addEventListener() {},
      requestAnimationFrame: (fn) => fn(),
      cancelAnimationFrame() {},
      setTimeout: setTimer,
      clearTimeout: clearTimer,
      setInterval: setInt,
      clearInterval: clearInt,
      mpegts: {
        Events: { ERROR: 'error', MEDIA_INFO: 'media_info', LOADING_COMPLETE: 'loading_complete', STATISTICS_INFO: 'statistics_info' },
        ErrorTypes: { NETWORK_ERROR: 'NetworkError' },
        isSupported: () => true,
        getFeatureList: () => ({ msePlayback: true, mseLivePlayback }),
        createPlayer: (cfg) => {
          const evts = new Map();
          const p = {
            cfg,
            video: null,
            destroyed: false,
            on(k, fn) { evts.set(k, fn); },
            attachMediaElement(v) {
              p.video = v;
              if (v) v._playerHasAudio = cfg.hasAudio !== false;
            },
            load() {
              if (flvAutoPlay && p.video) {
                if (standbyFrameDelayMs > 0 && p.video.classList.contains('is-standby')) {
                  setTimer(() => {
                    if (!p.destroyed && p.video) {
                      p.video.paused = false;
                      p.video.dispatchEvent({ type: 'playing' });
                    }
                  }, standbyFrameDelayMs);
                } else {
                  p.video.paused = false;
                  p.video.dispatchEvent({ type: 'playing' });
                }
              }
            },
            destroy() { p.destroyed = true; },
          };
          mpegtsPlayers.push(p);
          return p;
        },
      },
    };

    const roomsPayload = {
      rooms: [
        { room_id: '31460383', name: '了了', live_status: 'ON', policy: 'allow', huya_url: 'https://www.huya.com/31460383' },
        { room_id: '25299188', name: '鲤鱼炫', live_status: 'ON', policy: 'allow', huya_url: 'https://www.huya.com/25299188' },
      ],
    };
    const streamPayload = (rid) => ({
      room_id: rid,
      nick: rid === '31460383' ? '了了' : '鲤鱼炫',
      is_live: true,
      policy: 'allow',
      huya_url: `https://www.huya.com/${rid}`,
      bitrates: [{ bitrate: 0, name: '蓝光' }, { bitrate: 2000, name: '超清' }, { bitrate: 500, name: '流畅' }],
      lines: [
        { cdn: 'AL', label: '阿里线', host: 'al.flv.huya.com', flv_url: `https://al.flv.huya.com/src/${rid}.flv`, hls_host: 'al.hls.huya.com', hls_url: `https://al.hls.huya.com/src/${rid}.m3u8` },
      ],
    });

    const fakeDate = class extends Date {
      constructor(...a) { super(a.length ? a[0] : fakeNow); }
      static now() { return fakeNow; }
    };

    const sandbox = {
      window: windowObj,
      document,
      Element: { prototype: {} },
      localStorage: { getItem: () => null, setItem() {} },
      navigator: { clipboard: null },
      URL,
      URLSearchParams,
      Date: fakeDate,
      performance: { now: () => fakeNow },
      console,
      setTimeout: setTimer,
      clearTimeout: clearTimer,
      setInterval: setInt,
      clearInterval: clearInt,
      fetch: async (url) => {
        if (String(url).includes('/api/live-wall/rooms')) {
          return { ok: true, status: 200, json: async () => roomsPayload };
        }
        const m = String(url).match(/\/api\/live-wall\/stream\/(\d+)/);
        const rid = m ? m[1] : '31460383';
        streamFetches.push(rid);
        if (streamFetchDelayMs > 0) {
          await new Promise((resolve) => setTimer(resolve, streamFetchDelayMs));
        }
        return { ok: true, status: 200, json: async () => streamPayload(rid) };
      },
    };

    const flushTimers = (advanceMs) => {
      const target = fakeNow + advanceMs;
      const maxSteps = Math.max(400, Math.ceil(advanceMs) + 400);
      for (let guard = 0; guard < maxSteps; guard++) {
        let earliestId = null;
        let earliest = null;
        for (const [id, t] of timers.entries()) {
          if (t.at <= target && (!earliest || t.at < earliest.at)) {
            earliestId = id;
            earliest = t;
          }
        }
        if (!earliest) break;
        const deltaSec = Math.max(0, (earliest.at - fakeNow) / 1000);
        if (nativeHlsAdvanceTime && deltaSec > 0) {
          for (const v of videos) {
            if (!v.paused && v.src) v.currentTime += deltaSec;
          }
        }
        fakeNow = earliest.at;
        if (earliest.interval > 0) earliest.at = fakeNow + earliest.interval;
        else timers.delete(earliestId);
        earliest.fn();
      }
      const remSec = Math.max(0, (target - fakeNow) / 1000);
      if (nativeHlsAdvanceTime && remSec > 0) {
        for (const v of videos) {
          if (!v.paused && v.src) v.currentTime += remSec;
        }
      }
      fakeNow = target;
    };

    vm.runInNewContext(clientSrc, sandbox, { filename: 'live-wall.js' });
    return {
      byId,
      videos,
      mpegtsPlayers,
      streamFetches,
      windowObj,
      flushTimers,
      fireAsyncPauseOn(videoEl) {
        if (asyncAudioFocusPause && videoEl && !videoEl.paused) {
          videoEl.paused = true;
          videoEl.dispatchEvent({ type: 'pause' });
        }
      },
      async settleMicrotasks() {
        for (let i = 0; i < 6; i++) {
          await new Promise((r) => setImmediate(r));
        }
      },
    };
  }

  // Scenario 1: Xiaomi Browser single-AudioFocus + async pause on 20 rapid back-and-forth switches
  const h1 = makeLiveWallHarness({ xiaomiSingleAudioFocus: true, asyncAudioFocusPause: true });
  await h1.settleMicrotasks();
  const grid1 = h1.byId.get('lwGrid');
  assert.equal(grid1.children.length, 2, 'two tiles mounted');
  const [tile1, tile2] = grid1.children;
  const v1 = tile1.querySelector('.is-active');
  const v2 = tile2.querySelector('.is-active');
  const audioBtn1 = tile1.querySelector('.lw-foot-left').children[0];
  const audioBtn2 = tile2.querySelector('.lw-foot-left').children[0];
  const overlay1 = tile1.querySelector('.lw-tile-overlay');
  const overlay2 = tile2.querySelector('.lw-tile-overlay');

  // Unmute tile1, then unmute tile2 (triggers single-AudioFocus auto-detection)
  assert.equal(tile1.dataset.state, 'playing', 'tile1 should be playing before audio toggle');
  assert.equal(tile2.dataset.state, 'playing', 'tile2 should be playing before audio toggle');
  audioBtn1.click();
  audioBtn2.click();
  h1.flushTimers(300);
  assert.equal(v1.paused, false, 'tile1 resumes cleanly after 220ms AudioFocus handoff');
  assert.equal(v2.paused, false, 'tile2 stays playing');
  assert.equal(v1.muted, true, 'tile1 auto-muted');
  assert.equal(v2.muted, false, 'tile2 audible');

  // Rapidly alternate 20 switches back-and-forth (including simulated async Android AudioFocus pause)
  for (let i = 0; i < 20; i++) {
    const incomingBtn = i % 2 === 0 ? audioBtn1 : audioBtn2;
    const outgoingVideo = i % 2 === 0 ? v2 : v1;
    incomingBtn.click();
    h1.fireAsyncPauseOn(outgoingVideo);
    h1.flushTimers(260);
    assert.equal(v1.paused, false, `switch #${i + 1}: tile1 must remain playing`);
    assert.equal(v2.paused, false, `switch #${i + 1}: tile2 must remain playing`);
    assert.equal(overlay1.hidden, true, `switch #${i + 1}: tile1 must not show false standby/pause overlay`);
    assert.equal(overlay2.hidden, true, `switch #${i + 1}: tile2 must not show false standby/pause overlay`);
  }
  assert.equal(v1.muted, true, 'after 20 switches (last=tile2), tile1 is muted');
  assert.equal(v2.muted, false, 'after 20 switches (last=tile2), tile2 is audible');

  // Scenario 2: mseLivePlayback=false skips FLV and starts native HLS directly
  const h2 = makeLiveWallHarness({ mseLivePlayback: false });
  await h2.settleMicrotasks();
  assert.equal(h2.mpegtsPlayers.length, 0, 'mpegts FLV must be skipped when mseLivePlayback is false');
  const h2Videos = h2.byId.get('lwGrid').children.map((t) => t.querySelector('.is-active'));
  assert.match(h2Videos[0].src, /\.m3u8/, 'tile1 falls back directly to native HLS');
  assert.match(h2Videos[1].src, /\.m3u8/, 'tile2 falls back directly to native HLS');

  // Scenario 3: FLV stuck in loading triggers startup timeout fallback to native HLS
  const h3 = makeLiveWallHarness({ mseLivePlayback: true, flvAutoPlay: false });
  await h3.settleMicrotasks();
  assert.equal(h3.mpegtsPlayers.length, 2, 'FLV attempted initially when mseLivePlayback is true');
  const h3Tile1Video = h3.byId.get('lwGrid').children[0].querySelector('.is-active');
  assert.equal(h3Tile1Video.src, '', 'HLS not used before timeout');
  h3.flushTimers(8000);
  assert.match(h3Tile1Video.src, /\.m3u8/, 'FLV startup timeout falls back to native HLS automatically');

  // Scenario 4: Strict single-video-player browser (Quark / MIUI lock) auto-enters singleActiveVideoMode
  // without ping-pong stutter, and 1-tap switching yields old decoder before starting new tile
  const h4 = makeLiveWallHarness({ strictSingleVideoPlayer: true });
  await h4.settleMicrotasks();
  h4.flushTimers(800);
  const [h4t1, h4t2] = h4.byId.get('lwGrid').children;
  const standbyBar4 = h4.byId.get('lwStandbyBar');
  assert.equal(standbyBar4.hidden, false, 'standby bar becomes visible in single-stream fallback mode');
  const playingStates4 = [h4t1.dataset.state, h4t2.dataset.state].sort();
  assert.deepEqual(playingStates4, ['playing', 'standby'], 'exactly 1 tile plays and 1 tile rests in clean standby');
  const standbyTile4 = h4t1.dataset.state === 'standby' ? h4t1 : h4t2;
  const activeTile4 = standbyTile4 === h4t1 ? h4t2 : h4t1;
  standbyTile4.querySelector('.lw-video-stage').click();
  await h4.settleMicrotasks();
  h4.flushTimers(300);
  assert.equal(activeTile4.dataset.state, 'standby', 'previous active tile cleanly yields to standby');
  assert.equal(standbyTile4.dataset.state, 'playing', 'tapped standby tile switches smoothly to playing');

  // Scenario 5: Mobile 2-screen auto quality caps to HD (ratio=2000) instead of dual 蓝光 (ratio=0)
  const h5 = makeLiveWallHarness({ compactMobile: true });
  await h5.settleMicrotasks();
  assert.equal(h5.mpegtsPlayers.length, 2);
  assert.match(h5.mpegtsPlayers[0].cfg.url, /ratio=2000/, 'mobile 2-screen auto caps tile1 to HD');
  assert.match(h5.mpegtsPlayers[1].cfg.url, /ratio=2000/, 'mobile 2-screen auto caps tile2 to HD');

  // Scenario 6: Chromium WasAlwaysMuted() MSE lock — muting A keeps HasUnmutedAudio()=true until hot-swapped
  // to video-only MSE (hasAudio: false) on clean standby video; BOTH tiles must stay playing without standby fallback
  const h6 = makeLiveWallHarness({ chromiumWasAlwaysMutedLock: true });
  await h6.settleMicrotasks();
  const [h6t1, h6t2] = h6.byId.get('lwGrid').children;
  const h6Audio1 = h6t1.querySelector('.lw-foot-left').children[0];
  const h6Audio2 = h6t2.querySelector('.lw-foot-left').children[0];
  h6Audio1.click();
  h6Audio2.click();
  h6.flushTimers(500);
  await h6.settleMicrotasks();
  h6.flushTimers(500);
  await h6.settleMicrotasks();
  assert.equal(h6.byId.get('lwStandbyBar').hidden, true, 'WasAlwaysMuted MSE browser must NOT fall back to single-screen standby');
  assert.equal(h6t1.dataset.state, 'playing', 'tile1 stays playing via video-only MSE');
  assert.equal(h6t2.dataset.state, 'playing', 'tile2 stays playing with audio');
  const h6v1After = h6t1.querySelector('.is-active');
  const h6v2After = h6t2.querySelector('.is-active');
  assert.equal(h6v1After.paused, false, 'tile1 active video is playing');
  assert.equal(h6v1After._playerHasAudio, false, 'tile1 muted stream switched to hasAudio:false video-only MSE');
  assert.equal(h6v2After.paused, false, 'tile2 active video is playing');
  assert.equal(h6v2After.muted, false, 'tile2 remains audible');
  // Switching audio back to tile1 cleanly swaps hasAudio roles while both keep playing
  h6Audio1.click();
  await h6.settleMicrotasks();
  h6.flushTimers(500);
  await h6.settleMicrotasks();
  assert.equal(h6.byId.get('lwStandbyBar').hidden, true, 'switching audio back keeps dual-stream mode active');
  assert.equal(h6t1.querySelector('.is-active').paused, false, 'tile1 playing after swap back');
  assert.equal(h6t1.querySelector('.is-active').muted, false, 'tile1 audible after swap back');
  assert.equal(h6t1.querySelector('.is-active')._playerHasAudio, true, 'tile1 restored hasAudio:true');
  assert.equal(h6t2.querySelector('.is-active').paused, false, 'tile2 playing after swap back');
  assert.equal(h6t2.querySelector('.is-active')._playerHasAudio, false, 'tile2 switched to hasAudio:false');

  // Scenario 7: Native HLS (iOS Safari / VivoBrowser / Quark) must NOT trigger MSE-only video-frozen or stream-dry false heals
  const h7 = makeLiveWallHarness({ mseLivePlayback: false, nativeHlsAdvanceTime: true, nativeHlsSingleRvfcOnly: true });
  await h7.settleMicrotasks();
  h7.flushTimers(16000);
  await h7.settleMicrotasks();
  const h7Dbg = h7.windowObj.__NNLiveWallDebug();
  assert.equal(h7Dbg.length, 2);
  assert.equal(h7Dbg[0].autoHealCount, 0, 'native HLS tile1 must have 0 false auto-heals over 16s');
  assert.equal(h7Dbg[1].autoHealCount, 0, 'native HLS tile2 must have 0 false auto-heals over 16s');

  // Scenario 8: Delayed 2nd pause (6s apart, simulating Quark silent freeze -> stall reconnect -> 2nd pause)
  // must converge cleanly to singleActiveVideoMode without looping forever, preferring the audible room
  const h8 = makeLiveWallHarness({ mseLivePlayback: false, nativeHlsAdvanceTime: true, nativeHlsSingleRvfcOnly: true });
  await h8.settleMicrotasks();
  const [h8t1, h8t2] = h8.byId.get('lwGrid').children;
  const h8Audio1 = h8t1.querySelector('.lw-foot-left').children[0];
  h8Audio1.click();
  const h8v1 = h8t1.querySelector('.is-active');
  // 1st forced pause on audible tile1
  h8v1.paused = true;
  h8v1.dispatchEvent({ type: 'pause' });
  h8.flushTimers(6000);
  // 2nd forced pause 6s later (exceeds old 1.5s stablePlayTimer)
  h8v1.paused = true;
  h8v1.dispatchEvent({ type: 'pause' });
  h8.flushTimers(400);
  assert.equal(h8.byId.get('lwStandbyBar').hidden, false, 'delayed 2nd forced pause converges to single-stream standby');
  assert.equal(h8t1.dataset.state, 'playing', 'audible tile1 is preserved as active stream');
  assert.equal(h8t2.dataset.state, 'standby', 'muted tile2 yields to standby');

  // Scenario 9: Native HLS NotSupportedError vs NotAllowedError overlay distinction
  const h9 = makeLiveWallHarness({ mseLivePlayback: false, nativeHlsNotSupported: true });
  await h9.settleMicrotasks();
  const h9t1 = h9.byId.get('lwGrid').children[0];
  assert.equal(h9t1.dataset.state, 'error', 'NotSupportedError tile stays in error state');
  assert.equal(h9t1.querySelector('.lw-overlay-title').textContent, '直播流播放失败', 'error overlay not overwritten by autoplay prompt');

  const h9Allowed = makeLiveWallHarness({ mseLivePlayback: false, nativeHlsNotAllowed: true });
  await h9Allowed.settleMicrotasks();
  const h9AllowedT1 = h9Allowed.byId.get('lwGrid').children[0];
  const h9AllowedOverlay = h9AllowedT1.querySelector('.lw-tile-overlay');
  assert.equal(h9AllowedOverlay.hidden, false, 'NotAllowedError shows tap-to-play overlay');
  assert.equal(h9AllowedT1.querySelector('.lw-overlay-title').textContent, '浏览器限制自动播放', 'NotAllowedError prompts user to tap to play');

  // Scenario 10: iOS Safari / iPadOS / multi-audio browsers (Native HLS & MSE) remain 100% untouched:
  // both tiles can be unmuted simultaneously, zero false heals, zero standby fallback, zero hasAudio stripping
  const h10 = makeLiveWallHarness({ mseLivePlayback: false, nativeHlsAdvanceTime: true, nativeHlsSingleRvfcOnly: true });
  await h10.settleMicrotasks();
  const [h10t1, h10t2] = h10.byId.get('lwGrid').children;
  h10t1.querySelector('.lw-foot-left').children[0].click();
  h10t2.querySelector('.lw-foot-left').children[0].click();
  h10.flushTimers(16000);
  await h10.settleMicrotasks();
  assert.equal(h10.byId.get('lwStandbyBar').hidden, true, 'iOS/multi-audio Native HLS never triggers standby');
  assert.equal(h10t1.querySelector('.is-active').muted, false, 'iOS tile1 stays unmuted');
  assert.equal(h10t2.querySelector('.is-active').muted, false, 'iOS tile2 stays unmuted simultaneously');
  assert.equal(h10.windowObj.__NNLiveWallDebug()[0].autoHealCount, 0, 'iOS tile1 zero false heals');
  assert.equal(h10.windowObj.__NNLiveWallDebug()[1].autoHealCount, 0, 'iOS tile2 zero false heals');

  // Scenario 11: Native HLS genuine currentTime stall STILL triggers playback-stalled self-heal
  const h11 = makeLiveWallHarness({ mseLivePlayback: false, nativeHlsAdvanceTime: false, nativeHlsSingleRvfcOnly: true });
  await h11.settleMicrotasks();
  h11.flushTimers(8000);
  await h11.settleMicrotasks();
  const h11Dbg = h11.windowObj.__NNLiveWallDebug();
  assert.ok(h11Dbg[0].autoHealCount >= 1, 'genuinely stalled native HLS still auto-heals');
  assert.equal(h11Dbg[0].lastHealReason, 'playback-stalled', 'native HLS stall reason is playback-stalled, not MSE-only');

  const h12 = makeLiveWallHarness({
    chromiumWasAlwaysMutedLock: true,
    asyncPauseEvent: true,
    streamFetchDelayMs: 300,
  });
  await h12.settleMicrotasks();
  h12.flushTimers(350);
  await h12.settleMicrotasks();
  const [h12t1, h12t2] = h12.byId.get('lwGrid').children;
  const h12Audio1 = h12t1.querySelector('.lw-foot-left').children[0];
  const h12Audio2 = h12t2.querySelector('.lw-foot-left').children[0];
  h12Audio1.click();
  h12Audio2.click();
  h12.flushTimers(240);
  await h12.settleMicrotasks();
  h12.flushTimers(320);
  await h12.settleMicrotasks();
  h12.flushTimers(50);
  await h12.settleMicrotasks();
  assert.equal(h12.byId.get('lwStandbyBar').hidden, true, 'async pause + 300ms fetch must not escalate Tier 2 to singleActiveVideoMode');
  assert.equal(h12t1.dataset.state, 'playing', 'tile1 remains playing after async Tier 2 activation');
  assert.equal(h12t2.dataset.state, 'playing', 'tile2 remains playing after async Tier 2 activation');
  assert.equal(h12t1.querySelector('.is-active')._playerHasAudio, false, 'tile1 swapped to hasAudio:false');
  assert.equal(h12t1.querySelector('.is-active').paused, false, 'tile1 active video playing');
  assert.equal(h12t2.querySelector('.is-active')._playerHasAudio, true, 'tile2 kept hasAudio:true');
  assert.equal(h12t2.querySelector('.is-active').muted, false, 'tile2 stays audible');
  assert.equal(h12t2.querySelector('.is-active').paused, false, 'tile2 active video playing');

  h12.flushTimers(4000);
  h12Audio2.click();
  h12.flushTimers(400);
  await h12.settleMicrotasks();
  h12.flushTimers(100);
  await h12.settleMicrotasks();
  assert.equal(h12.byId.get('lwStandbyBar').hidden, true, 'first delayed mute in Tier 2 stays dual-stream');
  assert.equal(h12t2.querySelector('.is-active')._playerHasAudio, false, 'tile2 muted to video-only MSE');
  h12.flushTimers(4000);
  h12Audio2.click();
  h12.flushTimers(400);
  await h12.settleMicrotasks();
  h12.flushTimers(100);
  await h12.settleMicrotasks();
  assert.equal(h12t2.querySelector('.is-active')._playerHasAudio, true, 'tile2 restored audio track');
  assert.equal(h12t2.querySelector('.is-active').muted, false, 'tile2 audible after unmute');
  h12.flushTimers(4000);
  h12Audio2.click();
  h12.flushTimers(400);
  await h12.settleMicrotasks();
  h12.flushTimers(100);
  await h12.settleMicrotasks();
  assert.equal(h12.byId.get('lwStandbyBar').hidden, true, 'second delayed mute in Tier 2 must not trigger false Tier 3 standby');
  assert.equal(h12t1.dataset.state, 'playing', 'tile1 stays playing');
  assert.equal(h12t2.dataset.state, 'playing', 'tile2 stays playing');
  assert.equal(h12t2.querySelector('.is-active')._playerHasAudio, false, 'tile2 cleanly returns to video-only MSE');
  assert.equal(h12t2.querySelector('.is-active').paused, false, 'tile2 video playing');

  const h14 = makeLiveWallHarness({
    chromiumWasAlwaysMutedLock: true,
    asyncPauseEvent: true,
    streamFetchDelayMs: 300,
    standbyFrameDelayMs: 200,
  });
  await h14.settleMicrotasks();
  h14.flushTimers(350);
  await h14.settleMicrotasks();
  const [h14t1, h14t2] = h14.byId.get('lwGrid').children;
  const h14Audio1 = h14t1.querySelector('.lw-foot-left').children[0];
  const h14Audio2 = h14t2.querySelector('.lw-foot-left').children[0];
  h14Audio1.click();
  h14Audio2.click();
  h14.flushTimers(240);
  await h14.settleMicrotasks();
  h14.flushTimers(350);
  await h14.settleMicrotasks();
  h14.flushTimers(300);
  await h14.settleMicrotasks();
  assert.equal(h14t1.querySelector('.is-active')._playerHasAudio, false, 'Tier 2 ready: tile1 video-only');
  assert.equal(h14t2.querySelector('.is-active')._playerHasAudio, true, 'Tier 2 ready: tile2 audible');

  const playersBeforeFetchCancel = h14.mpegtsPlayers.length;
  h14Audio1.click();
  h14.flushTimers(100);
  await h14.settleMicrotasks();
  h14Audio2.click();
  h14.flushTimers(600);
  await h14.settleMicrotasks();
  assert.equal(h14.byId.get('lwStandbyBar').hidden, true, 'switch-back mid-fetch keeps dual-stream mode');
  assert.equal(h14t2.querySelector('.is-active').muted, false, 'tile2 remains audible after mid-fetch switch-back');
  assert.equal(h14t2.querySelector('.is-active').paused, false, 'tile2 resumes cleanly after mid-fetch switch-back');
  assert.equal(h14t2.querySelector('.is-active')._playerHasAudio, true, 'tile2 keeps hasAudio:true');
  assert.equal(h14t1.querySelector('.is-active')._playerHasAudio, false, 'tile1 keeps hasAudio:false');
  assert.equal(h14.mpegtsPlayers.length, playersBeforeFetchCancel, 'canceled mid-fetch transition spawns zero standby players');

  h14Audio1.click();
  h14.flushTimers(310);
  await h14.settleMicrotasks();
  h14.flushTimers(50);
  const playersAtMidStandby = h14.mpegtsPlayers.length;
  h14Audio2.click();
  h14.flushTimers(400);
  await h14.settleMicrotasks();
  assert.equal(h14.byId.get('lwStandbyBar').hidden, true, 'switch-back mid-standby keeps dual-stream mode');
  assert.equal(h14t2.querySelector('.is-active').muted, false, 'tile2 remains audible after mid-standby switch-back');
  assert.equal(h14t2.querySelector('.is-active').paused, false, 'tile2 plays after mid-standby switch-back');
  assert.equal(h14t2.querySelector('.is-active')._playerHasAudio, true, 'tile2 aborted obsolete hasAudio:false standby');
  assert.equal(h14t1.querySelector('.is-active')._playerHasAudio, false, 'tile1 aborted obsolete hasAudio:true standby');
  assert.equal(h14.mpegtsPlayers.length, playersAtMidStandby, 'switch-back mid-standby does not spawn extra players');

  h14Audio1.click();
  h14.flushTimers(310);
  await h14.settleMicrotasks();
  const fetchesMidSwap = h14.streamFetches.length;
  const playersMidSwap = h14.mpegtsPlayers.length;
  h14Audio1.dispatchEvent({ type: 'dblclick', target: h14Audio1, preventDefault() {}, stopPropagation() {} });
  h14.flushTimers(50);
  await h14.settleMicrotasks();
  assert.equal(h14.streamFetches.length, fetchesMidSwap, 'mid-swap solo/syncAllTileAudio must trigger zero duplicate stream fetches');
  assert.equal(h14.mpegtsPlayers.length, playersMidSwap, 'mid-swap solo/syncAllTileAudio must not abort/rebuild standbyPlayer');
  h14.flushTimers(300);
  await h14.settleMicrotasks();
  assert.equal(h14.streamFetches.length, fetchesMidSwap, 'no extra fetches after swap commits');
  assert.equal(h14.mpegtsPlayers.length, playersMidSwap, 'no extra players after swap commits');
  assert.equal(h14.byId.get('lwStandbyBar').hidden, true, 'dual-stream preserved after mid-swap sync');
  assert.equal(h14t1.querySelector('.is-active')._playerHasAudio, true, 'tile1 committed hasAudio:true');
  assert.equal(h14t1.querySelector('.is-active').muted, false, 'tile1 audible');
  assert.equal(h14t1.querySelector('.is-active').paused, false, 'tile1 playing');
  assert.equal(h14t2.querySelector('.is-active')._playerHasAudio, false, 'tile2 committed hasAudio:false');
  assert.equal(h14t2.querySelector('.is-active').paused, false, 'tile2 playing');
});
