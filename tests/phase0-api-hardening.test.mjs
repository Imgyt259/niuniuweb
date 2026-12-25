import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { createCosmosService } from '../cosmos.mjs';

const cosmosSrc = fs.readFileSync(new URL('../cosmos.mjs', import.meta.url), 'utf8');
const serverSrc = fs.readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');

function extractSlice(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  assert.ok(start >= 0, `missing start marker: ${startMarker}`);
  const end = src.indexOf(endMarker, start);
  assert.ok(end > start, `missing end marker: ${endMarker}`);
  return src.slice(start, end);
}

test('cosmos: invalidatePrivacyState clears __nnQuizScoreLbCache and prevents stale in-flight backfill', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-p0-quizlb-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  t.after(() => {
    globalThis.__nnQuizScoreLbCache?.clear();
  });
  globalThis.__nnQuizScoreLbCache?.clear();

  let dbCalls = 0;
  let rowsToReturn = [
    { actor_key: 'm:1', score: 100, username: 'alice', display_name: 'Alice', leaderboard_visibility: 'public' },
    { actor_key: 'm:2', score: 80, username: 'bob', display_name: 'Bob', leaderboard_visibility: 'public' },
  ];
  let deferred = null;

  const db = {
    async qAll(sql) {
      if (String(sql).includes('FROM member_quiz_scores')) {
        dbCalls += 1;
        if (deferred) {
          const d = deferred;
          deferred = null;
          return d.promise;
        }
        return rowsToReturn;
      }
      return [];
    },
    async qGet() { return null; },
    async qRun() { return { rowCount: 0 }; },
  };

  const svc = await createCosmosService({
    db,
    dataDir,
    log() {},
    checkRateLimit: () => true,
    getClientIp: () => '10.0.0.1',
  });
  t.after(() => svc.close());

  async function fetchLb() {
    const url = new URL('http://localhost/api/member/quiz-leaderboard?limit=20');
    let status = 0;
    let body = null;
    await svc.handleRequest(
      { method: 'GET', headers: { host: 'localhost' } },
      { setHeader() {} },
      url,
      url.pathname,
      (_, code, data) => {
        status = code;
        body = typeof data === 'string' ? JSON.parse(data) : data;
      }
    );
    return { status, body };
  }

  const first = await fetchLb();
  assert.equal(first.status, 200);
  assert.equal(first.body.items.length, 2);
  assert.equal(dbCalls, 1);
  assert.equal(globalThis.__nnQuizScoreLbCache.size, 1);

  // Cached hit should not re-query DB
  const cached = await fetchLb();
  assert.equal(cached.body.items.length, 2);
  assert.equal(dbCalls, 1);

  // Privacy invalidation clears __nnQuizScoreLbCache immediately
  rowsToReturn = [
    { actor_key: 'm:2', score: 80, username: 'bob', display_name: 'Bob', leaderboard_visibility: 'public' },
  ];
  svc.invalidatePrivacyState();
  assert.equal(globalThis.__nnQuizScoreLbCache.size, 0);

  const afterInvalidation = await fetchLb();
  assert.equal(afterInvalidation.status, 200);
  assert.equal(dbCalls, 2);
  assert.deepEqual(afterInvalidation.body.items.map((x) => x.name), ['Bob']);

  // Stale in-flight query must not repopulate cache if privacy state invalidates mid-query
  svc.invalidatePrivacyState();
  const inflight = Promise.withResolvers();
  deferred = inflight;
  const staleReq = fetchLb();
  // Yield until qAll is entered
  await new Promise((r) => setImmediate(r));
  svc.invalidatePrivacyState();
  inflight.resolve([
    { actor_key: 'm:1', score: 100, username: 'alice', display_name: 'Alice', leaderboard_visibility: 'public' },
  ]);
  await staleReq;
  assert.equal(globalThis.__nnQuizScoreLbCache.size, 0, 'stale in-flight result must not backfill cache');
});

test('cosmos: serveUpload handles pre-open ENOENT, pre-open EACCES, and mid-stream errors without uncaught exception', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-p0-upload-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const uploadsDir = path.join(dataDir, 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  const filePath = path.join(uploadsDir, 'sample.png');
  fs.writeFileSync(filePath, Buffer.from('PNGDATA1234567890'));

  const db = {
    async qAll() { return []; },
    async qGet() { return null; },
    async qRun() { return {}; },
  };
  const svc = await createCosmosService({
    db,
    dataDir,
    log() {},
    checkRateLimit: () => true,
    getClientIp: () => '10.0.0.1',
  });
  t.after(() => svc.close());

  function makeMockRes() {
    const res = new EventEmitter();
    res.headersSent = false;
    res.destroyed = false;
    res.writableEnded = false;
    res.statusCode = 0;
    res.headers = null;
    res.writeHead = (code, hdrs) => {
      res.statusCode = code;
      res.headers = hdrs;
      res.headersSent = true;
    };
    res.end = () => { res.writableEnded = true; };
    res.destroy = () => { res.destroyed = true; };
    return res;
  }

  // Case 1: ENOENT before headers sent -> 404
  {
    const fakeStream = new EventEmitter();
    fakeStream.pipe = () => {};
    fakeStream.destroy = () => {};
    const mock = t.mock.method(fs, 'createReadStream', () => fakeStream);
    const res = makeMockRes();
    const url = new URL('http://localhost/uploads/sample.png');
    await svc.handleRequest({ method: 'GET', headers: {} }, res, url, url.pathname, () => {});
    const err = Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
    fakeStream.emit('error', err);
    mock.mock.restore();
    assert.equal(res.statusCode, 404);
    assert.equal(res.writableEnded, true);
    assert.equal(res.destroyed, false);
  }

  // Case 2: Non-ENOENT error before headers sent -> 500
  {
    const fakeStream = new EventEmitter();
    fakeStream.pipe = () => {};
    fakeStream.destroy = () => {};
    const mock = t.mock.method(fs, 'createReadStream', () => fakeStream);
    const res = makeMockRes();
    const url = new URL('http://localhost/uploads/sample.png');
    await svc.handleRequest({ method: 'GET', headers: {} }, res, url, url.pathname, () => {});
    const err = Object.assign(new Error('EACCES'), { code: 'EACCES' });
    fakeStream.emit('error', err);
    mock.mock.restore();
    assert.equal(res.statusCode, 500);
    assert.equal(res.writableEnded, true);
  }

  // Case 3: Mid-stream error after open/headersSent -> res.destroy()
  {
    const fakeStream = new EventEmitter();
    fakeStream.pipe = () => {};
    fakeStream.destroy = () => {};
    const mock = t.mock.method(fs, 'createReadStream', () => fakeStream);
    const res = makeMockRes();
    const url = new URL('http://localhost/uploads/sample.png');
    await svc.handleRequest({ method: 'GET', headers: {} }, res, url, url.pathname, () => {});
    fakeStream.emit('open', 3);
    assert.equal(res.statusCode, 200);
    assert.equal(res.headersSent, true);
    fakeStream.emit('error', Object.assign(new Error('EIO'), { code: 'EIO' }));
    mock.mock.restore();
    assert.equal(res.destroyed, true);
  }

  // Case 4: Real HTTP streaming GET and HEAD succeed
  {
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      svc.handleRequest(req, res, u, u.pathname, () => {});
    });
    await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise((resolve) => srv.close(resolve)));
    const { port } = srv.address();
    const getResp = await fetch(`http://127.0.0.1:${port}/uploads/sample.png`);
    assert.equal(getResp.status, 200);
    assert.equal(await getResp.text(), 'PNGDATA1234567890');
    const headResp = await fetch(`http://127.0.0.1:${port}/uploads/sample.png`, { method: 'HEAD' });
    assert.equal(headResp.status, 200);
    assert.equal(headResp.headers.get('content-length'), '17');
    assert.equal(await headResp.text(), '');
  }
});

test('cosmos: MAX_SCRYPT_CONCURRENCY is 2 and CSRF blocks cross-origin POSTs on submit, gallery, and kevin interaction endpoints', async (t) => {
  assert.match(cosmosSrc, /const MAX_SCRYPT_CONCURRENCY\s*=\s*2\s*;/);

  const dataDir = fs.mkdtempSync(path.join(tmpdir(), 'nncm-p0-csrf-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  let dbQueries = 0;
  const db = {
    async qAll() { dbQueries++; return []; },
    async qGet() { dbQueries++; return { v: 1 }; },
    async qRun() { dbQueries++; return { rowCount: 1 }; },
  };
  const svc = await createCosmosService({
    db,
    dataDir,
    log() {},
    checkRateLimit: () => true,
    getClientIp: () => '10.0.0.2',
  });
  t.after(() => svc.close());

  async function post(pathname, headers = {}, bodyStr = '') {
    const url = new URL('http://localhost' + pathname);
    let status = 0;
    let body = null;
    const reqHeaders = { host: 'localhost', ...headers };
    if (bodyStr) reqHeaders['content-length'] = String(Buffer.byteLength(bodyStr));
    const req = {
      method: 'POST',
      headers: reqHeaders,
      on(ev, cb) {
        if (ev === 'data' && bodyStr) cb(Buffer.from(bodyStr));
        if (ev === 'end') cb();
      },
      destroy() {},
    };
    await svc.handleRequest(req, { setHeader() {} }, url, url.pathname, (_, code, data) => {
      status = code;
      body = typeof data === 'string' ? JSON.parse(data) : data;
    });
    return { status, body };
  }

  const protectedPaths = [
    '/api/cosmos/submit/wall',
    '/api/cosmos/submit/meme',
    '/api/cosmos/submit/clip',
    '/api/cosmos/submit/gallery',
    '/api/cosmos/gallery/1/like',
    '/api/cosmos/gallery/1/download',
    '/api/cosmos/star/kevin/checkin',
    '/api/cosmos/star/kevin/clip-like',
    '/api/cosmos/star/kevin/vote',
  ];

  for (const p of protectedPaths) {
    dbQueries = 0;
    const res = await post(p, { origin: 'https://evil.example', 'content-type': 'application/json' }, '{}');
    assert.equal(res.status, 403, `cross-origin POST to ${p} must return 403`);
    assert.equal(dbQueries, 0, `cross-origin POST to ${p} must not touch DB`);
  }

  // Same-origin empty-body POST to gallery download succeeds
  const okDl = await post('/api/cosmos/gallery/1/download', { origin: 'http://localhost' });
  assert.equal(okDl.status, 200);
  assert.equal(okDl.body.ok, true);
});

test('server: assetFileCache enforces 24 MiB LRU byte cap, skips >256 KiB items, and streams large files with error handling', async (t) => {
  const tmpBase = fs.mkdtempSync(path.join(tmpdir(), 'nncm-p0-cache-'));
  t.after(() => fs.rmSync(tmpBase, { recursive: true, force: true }));

  const cacheSrc = extractSlice(
    serverSrc,
    'const ASSET_MIME = {',
    'function getAssetEntry(relPath)'
  );

  const api = runInNewContext(
    `${cacheSrc}
    ({
      ASSET_FILE_CACHE_MAX_BYTES,
      ASSET_FILE_CACHE_MAX_ITEM_BYTES,
      assetFileCache,
      getBytes: () => assetFileCacheBytes,
      getPublicFileEntry,
      sendPublicFileEntry,
    })`,
    { fs, path, crypto, __dirname: tmpBase }
  );

  assert.equal(api.ASSET_FILE_CACHE_MAX_BYTES, 24 * 1024 * 1024);
  assert.equal(api.ASSET_FILE_CACHE_MAX_ITEM_BYTES, 256 * 1024);

  // 1. Large file (>256 KiB) must NOT be buffered into assetFileCache, and must stream over HTTP
  const largeSize = 300 * 1024;
  const largeBuf = Buffer.alloc(largeSize, 0x61);
  fs.writeFileSync(path.join(tmpBase, 'big.webp'), largeBuf);

  const largeEntry = api.getPublicFileEntry(tmpBase, 'big.webp');
  assert.ok(largeEntry);
  assert.equal(largeEntry.buf, null, 'files >256 KiB must not be buffered in memory');
  assert.equal(largeEntry.size, largeSize);
  assert.equal(api.assetFileCache.size, 0);
  assert.equal(api.getBytes(), 0);

  const srv = http.createServer((req, res) => {
    api.sendPublicFileEntry(req, res, largeEntry, false, true);
  });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => srv.close(resolve)));
  const { port } = srv.address();

  const streamed = await fetch(`http://127.0.0.1:${port}/big.webp`);
  assert.equal(streamed.status, 200);
  assert.equal(streamed.headers.get('content-length'), String(largeSize));
  const received = Buffer.from(await streamed.arrayBuffer());
  assert.equal(received.length, largeSize);
  assert.equal(received[0], 0x61);

  // Unlink large file -> streaming must return 404 without crashing
  fs.unlinkSync(path.join(tmpBase, 'big.webp'));
  const gone = await fetch(`http://127.0.0.1:${port}/big.webp`);
  assert.equal(gone.status, 404);

  // 2. LRU byte cap (24 MiB) + hit refreshes recency
  // Write 102 files of 250 KiB each (~25.5 MiB > 24 MiB cap)
  const itemSize = 250 * 1024;
  const payload = Buffer.alloc(itemSize, 0x42);
  for (let i = 0; i < 102; i++) {
    fs.writeFileSync(path.join(tmpBase, `f${i}.js`), payload);
  }
  const key0 = path.resolve(tmpBase, 'f0.js');
  const key1 = path.resolve(tmpBase, 'f1.js');

  // Fill first 96 files (24 MiB - 600 KiB = 23.4 MiB)
  for (let i = 0; i < 96; i++) {
    const e = api.getPublicFileEntry(tmpBase, `f${i}.js`);
    assert.ok(e && Buffer.isBuffer(e.buf));
  }
  assert.ok(api.getBytes() <= api.ASSET_FILE_CACHE_MAX_BYTES);

  // Touch f0.js so it becomes most-recently-used; f1.js is now oldest
  api.getPublicFileEntry(tmpBase, 'f0.js');

  // Add remaining 6 files -> must evict oldest (f1.js, ...) while keeping f0.js and staying <= 24 MiB
  for (let i = 96; i < 102; i++) {
    api.getPublicFileEntry(tmpBase, `f${i}.js`);
    assert.ok(
      api.getBytes() <= api.ASSET_FILE_CACHE_MAX_BYTES,
      `cache bytes ${api.getBytes()} exceeded ${api.ASSET_FILE_CACHE_MAX_BYTES}`
    );
  }
  assert.equal(api.assetFileCache.has(key0), true, 'LRU-touched f0.js must remain cached');
  assert.equal(api.assetFileCache.has(key1), false, 'oldest untouched f1.js must be evicted');
});

test('server: safeDecodePathParam guards malformed %FF -> 400 and sendJson sets Content-Length & omits body on HEAD', () => {
  const helperSrc = extractSlice(
    serverSrc,
    'function safeDecodePathParam(raw)',
    "startMetrics('api', log);"
  );

  const api = runInNewContext(
    `${helperSrc}
    ({ safeDecodePathParam, sendJson })`,
    { Buffer, privacyVersion: 1, observe() {} }
  );

  assert.equal(api.safeDecodePathParam('%FF'), null);
  assert.equal(api.safeDecodePathParam('10188'), '10188');
  assert.equal(api.safeDecodePathParam('user%20name'), 'user name');

  // Ensure every decodeURIComponent in server.mjs is inside safeDecodePathParam (no unguarded calls)
  const decodeMatches = [...serverSrc.matchAll(/decodeURIComponent\(/g)];
  assert.equal(decodeMatches.length, 1, 'all path param decodes must go through safeDecodePathParam');
  for (const route of ['/api/room-avatar/', '/api/consumer/', '/api/user/', '/api/room/']) {
    const idx = serverSrc.indexOf(route.replace(/\//g, '\\/'));
    assert.ok(idx > 0, `expected route regex for ${route}`);
    const block = serverSrc.slice(idx, idx + 360);
    assert.match(block, /safeDecodePathParam\(/);
    assert.match(block, /sendJson\(res,\s*400,/);
  }

  // sendJson on GET vs HEAD with multi-byte UTF-8 body
  const bodyObj = { msg: '你好牛牛' };
  const expectedBytes = Buffer.byteLength(JSON.stringify(bodyObj), 'utf8');

  let getStatus = 0;
  let getHeaders = null;
  let getEndArg = Symbol('unset');
  api.sendJson(
    {
      req: { method: 'GET' },
      getHeader: () => undefined,
      writeHead(st, hdrs) { getStatus = st; getHeaders = hdrs; },
      end(arg) { getEndArg = arg; },
    },
    200,
    bodyObj
  );
  assert.equal(getStatus, 200);
  assert.equal(getHeaders['Content-Length'], expectedBytes);
  assert.equal(getEndArg, JSON.stringify(bodyObj));

  let headStatus = 0;
  let headHeaders = null;
  let headEndArg = Symbol('unset');
  api.sendJson(
    {
      req: { method: 'HEAD' },
      getHeader: () => undefined,
      writeHead(st, hdrs) { headStatus = st; headHeaders = hdrs; },
      end(arg) { headEndArg = arg; },
    },
    200,
    bodyObj
  );
  assert.equal(headStatus, 200);
  assert.equal(headHeaders['Content-Length'], expectedBytes);
  assert.equal(headEndArg, undefined, 'HEAD response must send empty body');
});

test('server: computeSharedUsers SQL filters chats with is_verify = 0 on both rooms', async () => {
  const fnSrc = extractSlice(
    serverSrc,
    'async function computeSharedUsers(',
    'async function buildPk('
  );

  const captured = [];
  const api = runInNewContext(
    `${fnSrc}
    ({ computeSharedUsers })`,
    {
      async qGet(sql, ...params) {
        captured.push({ sql, params });
        return { c: 7 };
      },
      num: (v) => Number(v) || 0,
    }
  );

  const count = await api.computeSharedUsers('1001', '2002', 1000, 2000);
  assert.equal(count, 7);
  assert.equal(captured.length, 1);
  const { sql } = captured[0];
  const chatBranches = [...sql.matchAll(/SELECT uid FROM chats WHERE[^\n]+/g)].map((m) => m[0]);
  assert.equal(chatBranches.length, 2);
  for (const branch of chatBranches) {
    assert.match(branch, /AND is_verify = 0\b/, `chats query must include AND is_verify = 0: ${branch}`);
  }
});

test('server: HTTP timeouts, top-level headersSent guard, and closeIdleConnections in shutdown', async () => {
  // Check top-level catch guard in server.mjs
  const catchIdx = serverSrc.indexOf('if (e instanceof AnalysisBusy)');
  assert.ok(catchIdx > 0);
  const catchBlock = serverSrc.slice(catchIdx, catchIdx + 550);
  assert.equal([...catchBlock.matchAll(/if\s*\(!res\.headersSent\)/g)].length, 2);
  assert.equal([...catchBlock.matchAll(/res\.destroy\(\)/g)].length, 2);

  // Execute real timeout assignments + shutdown() in isolated VM
  const shutdownSrc = extractSlice(
    serverSrc,
    'server.requestTimeout =',
    "process.on('SIGINT'"
  );

  const events = [];
  let closeCb = null;
  const mockServer = {
    close(cb) {
      events.push('server.close');
      closeCb = cb;
    },
    closeIdleConnections() {
      events.push('server.closeIdleConnections');
    },
  };

  const api = runInNewContext(
    `${shutdownSrc}
    ({ shutdown })`,
    {
      server: mockServer,
      log() {},
      clearInterval() { events.push('clearInterval'); },
      rateCleanTimer: 1,
      cosmos: { close() { events.push('cosmos.close'); } },
      db: { pool: { async end() { events.push('db.pool.end'); } } },
      process: { exit(code) { events.push(`exit:${code}`); } },
      setTimeout() { return { unref() {} }; },
    }
  );

  assert.equal(mockServer.keepAliveTimeout, 75000);
  assert.equal(mockServer.headersTimeout, 76000);
  assert.equal(mockServer.requestTimeout, 35000);
  assert.ok(mockServer.headersTimeout > mockServer.keepAliveTimeout);

  api.shutdown('SIGTERM');
  api.shutdown('SIGTERM'); // idempotent second call
  assert.deepEqual(events, ['clearInterval', 'server.close', 'server.closeIdleConnections']);

  await closeCb();
  assert.deepEqual(events, [
    'clearInterval',
    'server.close',
    'server.closeIdleConnections',
    'cosmos.close',
    'db.pool.end',
    'exit:0',
  ]);
});
