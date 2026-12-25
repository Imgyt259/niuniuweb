import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export const INVALIDATION_CHANNEL = 'nncm_invalidate';

const SAFE_SNAPSHOT_NAME_RE = /^[a-z0-9][a-z0-9._-]{0,127}$/i;
const MIN_PRECOMPRESS_BYTES = 256;

export function buildResponseEntry(payload, { precompress } = {}) {
  const rawBuf = Buffer.isBuffer(payload)
    ? payload
    : Buffer.from(typeof payload === 'string' ? payload : (JSON.stringify(payload) ?? ''), 'utf8');
  const etag = '"' + crypto.createHash('sha256').update(rawBuf).digest('hex').slice(0, 16) + '"';
  const allowCompress = precompress === undefined
    ? String(process.env.NNCM_PRECOMPRESS ?? '1').trim() !== '0'
    : precompress !== false;
  const shouldCompress = allowCompress && rawBuf.length >= MIN_PRECOMPRESS_BYTES;
  const brBuf = shouldCompress
    ? zlib.brotliCompressSync(rawBuf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } })
    : null;
  const gzBuf = shouldCompress
    ? zlib.gzipSync(rawBuf, { level: 6 })
    : null;
  return {
    rawBuf,
    brBuf,
    gzBuf,
    etag,
    generatedAt: Date.now(),
  };
}

function etagMatches(ifNoneMatch, etag) {
  if (!ifNoneMatch || !etag) return false;
  const raw = String(ifNoneMatch).trim();
  if (!raw) return false;
  if (raw === '*') return true;
  const target = String(etag).replace(/^W\//, '').replace(/^"|"$/g, '');
  if (!target) return false;
  return raw.split(',').some((part) => {
    const clean = part.trim().replace(/^W\//, '').replace(/^"|"$/g, '').replace(/-(?:zstd|gzip|br|deflate)$/i, '');
    return clean === target;
  });
}

function acceptsEncoding(acceptEncoding, token) {
  if (!acceptEncoding) return false;
  const lower = String(acceptEncoding).toLowerCase();
  const re = new RegExp(`(?:^|,)\\s*${token}\\s*(?:;\\s*q\\s*=\\s*([0-9.]+))?\\s*(?:$|,)`, 'i');
  const m = re.exec(lower);
  if (!m) return false;
  if (m[1] === undefined) return true;
  const q = Number.parseFloat(m[1]);
  return Number.isFinite(q) && q > 0;
}

export function sendResponseEntry(req, res, entry, { status = 200, headers = {} } = {}) {
  const defaultCacheControl = res.getHeader?.('Cache-Control') === 'private, no-store'
    ? 'private, no-store'
    : 'no-store';
  const merged = {
    'Cache-Control': defaultCacheControl,
    'X-Robots-Tag': 'noindex, nofollow',
    ...(headers || {}),
    'ETag': entry.etag,
    'Vary': 'Accept-Encoding',
  };

  if (status === 200 && etagMatches(req?.headers?.['if-none-match'], entry.etag)) {
    res.writeHead(304, merged);
    res.end();
    return;
  }

  const ae = req?.headers?.['accept-encoding'] || '';
  let bodyBuf = entry.rawBuf;
  let encoding = '';
  if (entry.brBuf && acceptsEncoding(ae, 'br')) {
    bodyBuf = entry.brBuf;
    encoding = 'br';
  } else if (entry.gzBuf && acceptsEncoding(ae, 'gzip')) {
    bodyBuf = entry.gzBuf;
    encoding = 'gzip';
  }

  const outHeaders = {
    'Content-Type': 'application/json; charset=utf-8',
    ...merged,
    'Content-Length': bodyBuf.length,
  };
  if (encoding) {
    outHeaders['Content-Encoding'] = encoding;
  }

  res.writeHead(status, outHeaders);
  res.end(req?.method === 'HEAD' ? undefined : bodyBuf);
}

async function unlinkIgnoreEnoent(filePath) {
  try {
    await fs.promises.unlink(filePath);
  } catch (err) {
    if (!err || err.code !== 'ENOENT') throw err;
  }
}

export function createEdgeCache(rawDir) {
  const dir = String(rawDir || '').trim();
  if (!dir) {
    return {
      enabled: false,
      dir: '',
      async write() {},
      async unlink() {},
      async clearPrefix() {},
      async clearAll() {},
      stats() {
        return { enabled: false, dir: '', writes: 0, unlinks: 0, errors: 0, inflight: 0 };
      },
    };
  }

  let dirReadyPromise = null;
  function ensureDir() {
    if (!dirReadyPromise) {
      dirReadyPromise = fs.promises.mkdir(dir, { recursive: true }).catch((err) => {
        dirReadyPromise = null;
        throw err;
      });
    }
    return dirReadyPromise;
  }

  const keyChains = new Map();
  const keyGen = new Map();
  let allGen = 0;
  let seq = 0;
  let writes = 0;
  let unlinks = 0;
  let errors = 0;
  let inflight = 0;

  function bumpKeyGen(name) {
    const next = (keyGen.get(name) || 0) + 1;
    keyGen.set(name, next);
    return next;
  }

  function enqueueKey(name, fn) {
    const prev = keyChains.get(name) || Promise.resolve();
    inflight++;
    const run = prev
      .catch(() => {})
      .then(fn)
      .catch(() => {
        errors++;
      })
      .finally(() => {
        inflight--;
        if (keyChains.get(name) === run) keyChains.delete(name);
      });
    keyChains.set(name, run);
    return run;
  }

  async function writeAtomic(finalPath, buf) {
    const tmpPath = path.join(dir, `.${path.basename(finalPath)}.${process.pid}.${++seq}.tmp`);
    try {
      await fs.promises.writeFile(tmpPath, buf, { mode: 0o644 });
      await fs.promises.rename(tmpPath, finalPath);
    } catch (err) {
      await unlinkIgnoreEnoent(tmpPath).catch(() => {});
      throw err;
    }
  }

  function write(name, entry) {
    const clean = String(name || '').trim();
    if (!SAFE_SNAPSHOT_NAME_RE.test(clean) || !entry || !Buffer.isBuffer(entry.rawBuf)) {
      return Promise.resolve();
    }
    const expectedKeyGen = keyGen.get(clean) || 0;
    const expectedAllGen = allGen;
    return enqueueKey(clean, async () => {
      if ((keyGen.get(clean) || 0) !== expectedKeyGen || allGen !== expectedAllGen) return;
      await ensureDir();
      if ((keyGen.get(clean) || 0) !== expectedKeyGen || allGen !== expectedAllGen) return;
      const base = path.join(dir, clean);
      await writeAtomic(`${base}.json`, entry.rawBuf);
      if (Buffer.isBuffer(entry.brBuf)) {
        await writeAtomic(`${base}.json.br`, entry.brBuf);
      } else {
        await unlinkIgnoreEnoent(`${base}.json.br`);
      }
      if (Buffer.isBuffer(entry.gzBuf)) {
        await writeAtomic(`${base}.json.gz`, entry.gzBuf);
      } else {
        await unlinkIgnoreEnoent(`${base}.json.gz`);
      }
      writes++;
    });
  }

  function unlink(name) {
    const clean = String(name || '').trim();
    if (!SAFE_SNAPSHOT_NAME_RE.test(clean)) return Promise.resolve();
    bumpKeyGen(clean);
    return enqueueKey(clean, async () => {
      const base = path.join(dir, clean);
      await Promise.all([
        unlinkIgnoreEnoent(`${base}.json`),
        unlinkIgnoreEnoent(`${base}.json.br`),
        unlinkIgnoreEnoent(`${base}.json.gz`),
      ]);
      unlinks++;
    });
  }

  async function clearPrefix(prefix) {
    const clean = String(prefix || '').trim();
    if (!clean || clean.includes('/') || clean.includes('\\') || clean.includes('..')) return;
    allGen++;
    const waitChains = [];
    for (const [k, chain] of keyChains.entries()) {
      if (k.startsWith(clean)) {
        bumpKeyGen(k);
        waitChains.push(chain);
      }
    }
    if (waitChains.length) await Promise.allSettled(waitChains);
    try {
      const files = await fs.promises.readdir(dir);
      const targets = files.filter((f) => f.startsWith(clean) && (f.endsWith('.json') || f.endsWith('.json.br') || f.endsWith('.json.gz')));
      await Promise.all(targets.map((f) => unlinkIgnoreEnoent(path.join(dir, f))));
      unlinks += targets.length;
    } catch (err) {
      if (!err || err.code !== 'ENOENT') errors++;
    }
  }

  async function clearAll() {
    allGen++;
    for (const k of keyGen.keys()) bumpKeyGen(k);
    const waitChains = [...keyChains.values()];
    if (waitChains.length) await Promise.allSettled(waitChains);
    try {
      const files = await fs.promises.readdir(dir);
      const targets = files.filter((f) => f.endsWith('.json') || f.endsWith('.json.br') || f.endsWith('.json.gz'));
      await Promise.all(targets.map((f) => unlinkIgnoreEnoent(path.join(dir, f))));
      unlinks += targets.length;
    } catch (err) {
      if (!err || err.code !== 'ENOENT') errors++;
    }
  }

  return {
    enabled: true,
    dir,
    write,
    unlink,
    clearPrefix,
    clearAll,
    stats() {
      return { enabled: true, dir, writes, unlinks, errors, inflight };
    },
  };
}

export function createInvalidationBus(pool, onMessage, { log } = {}) {
  const origin = `${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
  let closed = false;
  let client = null;
  let reconnectTimer = null;
  let connecting = false;

  function scheduleReconnect() {
    if (closed || reconnectTimer || !pool || typeof pool.connect !== 'function') return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, 3000);
    reconnectTimer.unref?.();
  }

  function detachClient(c, destroy = false) {
    if (!c) return;
    try { c.removeAllListeners?.('notification'); } catch {}
    try { c.removeAllListeners?.('error'); } catch {}
    try { c.removeAllListeners?.('end'); } catch {}
    try { c.release?.(destroy); } catch {}
  }

  async function connect() {
    if (closed || connecting || client || !pool || typeof pool.connect !== 'function') return;
    connecting = true;
    try {
      const c = await pool.connect();
      if (closed) {
        detachClient(c, false);
        return;
      }
      client = c;
      c.on('notification', (msg) => {
        if (closed || !msg || msg.channel !== INVALIDATION_CHANNEL || !msg.payload) return;
        let parsed;
        try {
          parsed = JSON.parse(msg.payload);
        } catch {
          return;
        }
        if (!parsed || typeof parsed !== 'object') return;
        if (parsed.origin === origin) return;
        if (typeof onMessage === 'function') {
          try { onMessage(parsed); } catch {}
        }
      });
      const onDrop = () => {
        if (client === c) client = null;
        detachClient(c, true);
        if (!closed) scheduleReconnect();
      };
      c.on('error', onDrop);
      c.on('end', onDrop);
      await c.query(`LISTEN ${INVALIDATION_CHANNEL}`);
    } catch (err) {
      if (client) {
        const c = client;
        client = null;
        detachClient(c, true);
      }
      if (!closed) {
        if (typeof log === 'function') {
          try { log(`[invalidation-bus] listen failed: ${err?.code || err?.message || 'unknown'}`); } catch {}
        }
        scheduleReconnect();
      }
    } finally {
      connecting = false;
    }
  }

  if (pool && typeof pool.connect === 'function') {
    connect();
  }

  function notify(scope, key = '') {
    if (closed || !pool || typeof pool.query !== 'function') return Promise.resolve();
    const payload = JSON.stringify({
      scope: String(scope || ''),
      key: key == null ? '' : String(key),
      origin,
    });
    return Promise.resolve()
      .then(() => pool.query(`SELECT pg_notify('${INVALIDATION_CHANNEL}', $1)`, [payload]))
      .catch(() => {});
  }

  async function close() {
    if (closed) return;
    closed = true;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    const c = client;
    client = null;
    if (c) {
      try { await c.query(`UNLISTEN ${INVALIDATION_CHANNEL}`); } catch {}
      detachClient(c, false);
    }
  }

  return {
    origin,
    notify,
    close,
  };
}
