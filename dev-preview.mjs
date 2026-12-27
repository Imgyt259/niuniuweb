#!/usr/bin/env node
/**
 * 牛牛宇宙 · 粉丝共建 10 秒本地预览工具（零依赖 / 无需本地数据库与虎牙采集）
 *
 * 用法：
 *   node dev-preview.mjs
 *   PORT=3000 API_ORIGIN=https://nncm.top node dev-preview.mjs
 *   PREVIEW_API_TTL=60 node dev-preview.mjs       # 调整 /api/* 本地内存缓存秒数（默认 30，设为 0 关闭）
 *   PREVIEW_OFFLINE=1 node dev-preview.mjs        # 纯离线复用本地磁盘缓存，调样式零请求线上
 *
 * 效果：
 *   - 本地所有 stars/<slug>/ 与 public/ 的修改实时生效（无缓存，改完直接刷新浏览器即可）
 *   - /uploads/* 命中一次后持久化缓存至 .dev-preview-cache/uploads/（浏览器与本地双缓存，避免重复拉取线上大图/GIF）
 *   - /api/* 自动带短时内存缓存与本地快照落盘，大幅降低对线上源站的开发代理流量
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { starterGuides } from './liaoliao-guides.mjs';
import { createLiveWallService } from './live-wall.mjs';

const PREVIEW_LIVE_WALL_ROSTER = [
  { room_id: '10188', slug: 'dank1ng', name: 'DANK1NG', badge_name: '黑心大老板', category: 'CS2', role: '黑心大老板', accent_color: '#C8963E', is_core: 1 },
  { room_id: '116864', slug: 'sudi', name: 'Karsamzing苏弟', badge_name: 'SU神', category: '无畏契约', role: '牛牛老板', accent_color: '#FF6A1A', is_core: 1 },
  { room_id: '31460383', slug: 'liaoliao', name: '了了【牛牛】', badge_name: 'i了', category: 'CS2', role: 'CS2 主播', accent_color: '#9F2B3F', is_core: 0 },
  { room_id: '31442620', slug: 'qiaoqiao', name: '乔乔乔大王', badge_name: 'ihu', category: '无畏契约', role: '无畏契约核心', accent_color: '#F45D7A', is_core: 0 },
  { room_id: '31456621', slug: 'huashengmi', name: '花生米【牛牛】', badge_name: '米崽', category: 'CS2', role: 'CS2 主播', accent_color: '#D9822B', is_core: 0 },
  { room_id: '31461014', slug: 'xiaowei', name: '小唯【牛牛】', badge_name: '豆奶', category: 'CS2', role: 'CS2 主播', accent_color: '#EC4899', is_core: 0 },
  { room_id: '31460373', slug: 'bangbang', name: '邦邦【牛牛】', badge_name: 'i邦', category: 'CS2', role: 'CS2 主播', accent_color: '#E11D48', is_core: 0 },
  { room_id: '25294100', slug: 'liyuxuan', name: '鲤鱼炫【牛牛】', badge_name: '电饭煲', category: 'CS2', role: 'CS2 主播', accent_color: '#EA580C', is_core: 0 },
  { room_id: '30279668', slug: 'kevin', name: '凯文KING【牛牛】', badge_name: '凯文', category: 'CS2', role: 'CS2 主播', accent_color: '#2563EB', is_core: 0 },
  { room_id: '31460449', slug: 'xiaoshuang', name: '小爽【牛牛】', badge_name: '爽儿', category: 'CS2', role: 'CS2 主播', accent_color: '#0EA5E9', is_core: 0 },
];
const previewWhitelistMap = new Map(PREVIEW_LIVE_WALL_ROSTER.map((r) => [r.room_id, { ...r, policy: 'allow' }]));
const previewLiveWall = createLiveWallService({
  getWhitelistMap: () => previewWhitelistMap,
  cacheTtlMs: 30000,
  refreshCooldownMs: 5000,
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const STARS_DIR = path.join(__dirname, 'stars');
const PORT = Number(process.env.PORT) || 3000;
const API_ORIGIN = String(process.env.API_ORIGIN || 'https://nncm.top').replace(/\/+$/, '');
const CACHE_ROOT = path.resolve(process.env.PREVIEW_CACHE_DIR || path.join(__dirname, '.dev-preview-cache'));
const UPLOADS_CACHE_DIR = path.join(CACHE_ROOT, 'uploads');
const AVATAR_CACHE_DIR = path.join(CACHE_ROOT, 'avatars');
const API_CACHE_DIR = path.join(CACHE_ROOT, 'api');
const API_TTL_MS = Math.max(0, Number(process.env.PREVIEW_API_TTL ?? 30) * 1000);
const AVATAR_TTL_MS = 24 * 3600 * 1000;
const OFFLINE_MODE = process.env.PREVIEW_OFFLINE === '1' || process.env.PREVIEW_OFFLINE === 'true';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

const apiMemCache = new Map(); // urlPath -> { status, ct, buf, expiresAt }
const inFlight = new Map();    // dedupe concurrent upstream fetches

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeAtomic(filePath, buf) {
  ensureDir(path.dirname(filePath));
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, filePath);
}

function safeJoin(base, rel) {
  const clean = String(rel || '').replace(/^\/+/, '');
  if (!clean || clean.includes('..') || clean.includes('\\')) return null;
  if (/^qiaoqiao\/+quiz-bank\.json$/i.test(clean)) return null;
  const full = path.resolve(base, clean);
  return full.startsWith(base + path.sep) ? full : null;
}

function cacheKeyHash(str) {
  return crypto.createHash('sha1').update(str).digest('hex');
}

function sendLocalFile(res, filePath, replaceTokens = false) {
  if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  if (replaceTokens && ext === '.html') {
    const v = String(Date.now());
    const html = fs.readFileSync(filePath, 'utf8').replace(/__V_[A-Z0-9_]+__/g, v);
    res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
    res.end(html);
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(filePath).pipe(res);
}

function fetchUpstreamDedupe(urlPath) {
  if (inFlight.has(urlPath)) return inFlight.get(urlPath);
  const p = (async () => {
    const upstream = await fetch(API_ORIGIN + urlPath, {
      method: 'GET',
      headers: {
        'User-Agent': 'niuniu-dev-preview/2.0',
        'Accept-Encoding': 'gzip, deflate, br',
      },
    });
    const ct = upstream.headers.get('content-type') || '';
    const buf = Buffer.from(await upstream.arrayBuffer());
    return { status: upstream.status, ct, buf };
  })();
  inFlight.set(urlPath, p);
  p.finally(() => inFlight.delete(urlPath));
  return p;
}

async function proxyImmutableUpload(req, res, pathname, urlPath) {
  const rel = pathname.slice('/uploads/'.length);
  const diskPath = safeJoin(UPLOADS_CACHE_DIR, rel);
  const ext = path.extname(rel).toLowerCase();
  const fallbackCt = MIME[ext] || 'application/octet-stream';

  if (diskPath && fs.existsSync(diskPath) && fs.statSync(diskPath).isFile()) {
    const st = fs.statSync(diskPath);
    res.writeHead(200, {
      'Content-Type': fallbackCt,
      'Content-Length': st.size,
      'Cache-Control': 'public, max-age=86400, immutable',
      'X-Dev-Preview-Cache': 'DISK-HIT',
    });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(diskPath).pipe(res);
    return;
  }

  if (OFFLINE_MODE) {
    res.writeHead(504, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Dev-Preview-Cache': 'OFFLINE-MISS' });
    res.end('Offline preview cache miss: ' + pathname);
    return;
  }

  try {
    const { status, ct, buf } = await fetchUpstreamDedupe(urlPath);
    if (status === 200 && diskPath && buf.length > 0) {
      try { writeAtomic(diskPath, buf); } catch {}
    }
    res.writeHead(status, {
      'Content-Type': ct || fallbackCt,
      'Content-Length': buf.length,
      'Cache-Control': status === 200 ? 'public, max-age=86400, immutable' : 'no-store',
      'X-Dev-Preview-Cache': 'MISS',
    });
    if (req.method === 'HEAD') { res.end(); return; }
    res.end(buf);
  } catch (e) {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: '无法连接上游媒体资源', detail: e.message }));
  }
}

function isAvatarProxyPath(pathname) {
  return pathname === '/api/avatar'
    || pathname.startsWith('/api/room-avatar/')
    || pathname.startsWith('/api/gh-avatar/')
    || pathname === '/api/bili-cover';
}

async function proxyAvatarCached(req, res, urlPath) {
  const hash = cacheKeyHash(urlPath);
  const dataPath = path.join(AVATAR_CACHE_DIR, `${hash}.bin`);
  const metaPath = path.join(AVATAR_CACHE_DIR, `${hash}.json`);
  try {
    if (fs.existsSync(dataPath) && fs.existsSync(metaPath)) {
      const st = fs.statSync(dataPath);
      if (OFFLINE_MODE || (Date.now() - st.mtimeMs < AVATAR_TTL_MS)) {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        res.writeHead(200, {
          'Content-Type': meta.ct || 'image/jpeg',
          'Content-Length': st.size,
          'Cache-Control': 'public, max-age=3600',
          'X-Dev-Preview-Cache': 'DISK-HIT',
        });
        if (req.method === 'HEAD') { res.end(); return; }
        fs.createReadStream(dataPath).pipe(res);
        return;
      }
    }
  } catch {}

  if (OFFLINE_MODE) {
    res.writeHead(504, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Dev-Preview-Cache': 'OFFLINE-MISS' });
    res.end('Offline avatar cache miss');
    return;
  }

  try {
    const { status, ct, buf } = await fetchUpstreamDedupe(urlPath);
    if (status === 200 && buf.length > 0) {
      try {
        writeAtomic(dataPath, buf);
        writeAtomic(metaPath, Buffer.from(JSON.stringify({ ct: ct || 'image/jpeg', urlPath })));
      } catch {}
    }
    res.writeHead(status, {
      'Content-Type': ct || 'application/octet-stream',
      'Content-Length': buf.length,
      'Cache-Control': status === 200 ? 'public, max-age=3600' : 'no-store',
      'X-Dev-Preview-Cache': 'MISS',
    });
    if (req.method === 'HEAD') { res.end(); return; }
    res.end(buf);
  } catch (e) {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: '无法连接上游头像接口', detail: e.message }));
  }
}

async function proxyUpstreamApi(req, res, pathname, urlPath) {
  if (isAvatarProxyPath(pathname)) {
    await proxyAvatarCached(req, res, urlPath);
    return;
  }

  const now = Date.now();
  const mem = apiMemCache.get(urlPath);
  if (mem && (OFFLINE_MODE || now < mem.expiresAt)) {
    res.writeHead(mem.status, {
      ...(mem.ct ? { 'Content-Type': mem.ct } : {}),
      'Content-Length': mem.buf.length,
      'Cache-Control': 'no-store',
      'X-Dev-Preview-Cache': 'MEM-HIT',
    });
    if (req.method === 'HEAD') { res.end(); return; }
    res.end(mem.buf);
    return;
  }

  const snapHash = cacheKeyHash(urlPath);
  const snapDataPath = path.join(API_CACHE_DIR, `${snapHash}.bin`);
  const snapMetaPath = path.join(API_CACHE_DIR, `${snapHash}.json`);

  if (OFFLINE_MODE) {
    try {
      if (fs.existsSync(snapDataPath) && fs.existsSync(snapMetaPath)) {
        const meta = JSON.parse(fs.readFileSync(snapMetaPath, 'utf8'));
        const buf = fs.readFileSync(snapDataPath);
        res.writeHead(meta.status || 200, {
          ...(meta.ct ? { 'Content-Type': meta.ct } : {}),
          'Content-Length': buf.length,
          'Cache-Control': 'no-store',
          'X-Dev-Preview-Cache': 'OFFLINE-DISK-HIT',
        });
        if (req.method === 'HEAD') { res.end(); return; }
        res.end(buf);
        return;
      }
    } catch {}
    res.writeHead(504, { 'Content-Type': 'application/json; charset=utf-8', 'X-Dev-Preview-Cache': 'OFFLINE-MISS' });
    res.end(JSON.stringify({ error: '离线模式未找到该接口的本地缓存快照', urlPath }));
    return;
  }

  try {
    const { status, ct, buf } = await fetchUpstreamDedupe(urlPath);
    if (status === 200 && API_TTL_MS > 0) {
      apiMemCache.set(urlPath, { status, ct, buf, expiresAt: Date.now() + API_TTL_MS });
      if (apiMemCache.size > 128) {
        const oldest = apiMemCache.keys().next().value;
        apiMemCache.delete(oldest);
      }
      try {
        writeAtomic(snapDataPath, buf);
        writeAtomic(snapMetaPath, Buffer.from(JSON.stringify({ status, ct, urlPath, savedAt: Date.now() })));
      } catch {}
    }
    res.writeHead(status, {
      ...(ct ? { 'Content-Type': ct } : {}),
      'Content-Length': buf.length,
      'Cache-Control': 'no-store',
      'X-Dev-Preview-Cache': 'MISS',
    });
    if (req.method === 'HEAD') { res.end(); return; }
    res.end(buf);
  } catch (e) {
    // 网络抖动时降级复用本地磁盘快照，避免本地调样式中断
    try {
      if (fs.existsSync(snapDataPath) && fs.existsSync(snapMetaPath)) {
        const meta = JSON.parse(fs.readFileSync(snapMetaPath, 'utf8'));
        const buf = fs.readFileSync(snapDataPath);
        res.writeHead(meta.status || 200, {
          ...(meta.ct ? { 'Content-Type': meta.ct } : {}),
          'Content-Length': buf.length,
          'Cache-Control': 'no-store',
          'X-Dev-Preview-Cache': 'STALE-DISK-FALLBACK',
        });
        if (req.method === 'HEAD') { res.end(); return; }
        res.end(buf);
        return;
      }
    } catch {}
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: '无法连接上游预览接口', detail: e.message }));
  }
}

async function proxyUpstream(req, res, pathname, urlPath) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: '本地预览模式仅代理只读 GET 接口，写操作请在本地启动完整 server.mjs 测试' }));
    return;
  }
  if (pathname.startsWith('/uploads/')) {
    await proxyImmutableUpload(req, res, pathname, urlPath);
    return;
  }
  await proxyUpstreamApi(req, res, pathname, urlPath);
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const p = u.pathname;

  // 只读预览使用公开示例，避免缓存私人草稿或转发审核请求。
  if (p === '/api/liaoliao/guides') {
    const read = req.method === 'GET';
    res.writeHead(read ? 200 : 405, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(read
      ? { readOnly: true, articles: starterGuides().map(({ id, published }) => ({ id, published })) }
      : { error: '本地预览仅供阅读' }));
    return;
  }

  // 同屏直播本地预览接口（直接签名虎牙公开流，零依赖本地数据库）
  if (p === '/api/live-wall/rooms') {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8', Allow: 'GET, HEAD' });
      res.end(JSON.stringify({ error: 'method not allowed' }));
      return;
    }
    const liveMap = new Map();
    if (!OFFLINE_MODE) {
      try {
        const { status, buf } = await fetchUpstreamDedupe('/api/cosmos/home');
        if (status === 200) {
          const parsed = JSON.parse(buf.toString('utf8'));
          for (const st of Array.isArray(parsed && parsed.stars) ? parsed.stars : []) {
            if (st && st.room_id) liveMap.set(String(st.room_id), st);
          }
        }
      } catch {}
    }
    const rooms = PREVIEW_LIVE_WALL_ROSTER.map((r) => {
      const up = liveMap.get(r.room_id);
      const isLive = Boolean(up && up.live && up.live.live_status === 'ON');
      return {
        ...r,
        avatar: `/api/room-avatar/${encodeURIComponent(r.room_id)}`,
        star_url: `/star/${encodeURIComponent(r.slug)}`,
        huya_url: `https://www.huya.com/${encodeURIComponent(r.room_id)}`,
        live_status: isLive ? 'ON' : 'OFF',
        live_since: null,
        policy: 'allow',
      };
    });
    rooms.sort((a, b) => (a.live_status === b.live_status ? b.is_core - a.is_core : (a.live_status === 'ON' ? -1 : 1)));
    const body = JSON.stringify({ generated_at: Date.now(), rooms });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : body);
    return;
  }

  if (p.startsWith('/api/live-wall/stream/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8', Allow: 'GET, HEAD' });
      res.end(JSON.stringify({ error: 'method not allowed' }));
      return;
    }
    let decodedId = p.slice('/api/live-wall/stream/'.length);
    try { decodedId = decodeURIComponent(decodedId); } catch {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: '无效的房间号' }));
      return;
    }
    const result = await previewLiveWall.getStream(decodedId, { refresh: u.searchParams.get('refresh') === '1' });
    const body = JSON.stringify(result.ok ? result.data : { error: result.error, ...(result.policy ? { policy: result.policy } : {}) });
    res.writeHead(result.status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : body);
    return;
  }

  if (p.startsWith('/api/') || p.startsWith('/uploads/')) {
    await proxyUpstream(req, res, p, p + u.search);
    return;
  }
  if (p === '/' || p === '/cosmos.html') {
    sendLocalFile(res, path.join(PUBLIC_DIR, 'cosmos.html'), true);
    return;
  }
  if (p === '/live-wall' || p === '/live-wall/') {
    const filePath = path.join(PUBLIC_DIR, 'live-wall.html');
    if (fs.existsSync(filePath)) {
      const v = String(Date.now());
      const html = fs.readFileSync(filePath, 'utf8').replace(/__V_[A-Z0-9_]+__/g, v);
      res.writeHead(200, {
        'Content-Type': MIME['.html'],
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      });
      res.end(html);
      return;
    }
  }
  if (p === '/data' || p === '/data/') {
    sendLocalFile(res, path.join(PUBLIC_DIR, 'index.html'), true);
    return;
  }
  if (p === '/wallet' || p === '/wallet/') {
    sendLocalFile(res, path.join(PUBLIC_DIR, 'wallet.html'), true);
    return;
  }
  if (p === '/exam' || p === '/exam/') {
    sendLocalFile(res, path.join(PUBLIC_DIR, 'exam.html'), true);
    return;
  }
  if (p === '/coin-admin' || p === '/coin-admin/' || p === '/coin-admin.html') {
    sendLocalFile(res, path.join(PUBLIC_DIR, 'coin-admin.html'), true);
    return;
  }
  if (p === '/admin' || p === '/admin/') {
    sendLocalFile(res, path.join(PUBLIC_DIR, 'admin.html'), true);
    return;
  }
  const mStar = p.match(/^\/star\/([a-z0-9_-]+)\/?$/i);
  if (mStar) {
    const slug = mStar[1].toLowerCase();
    const custom = safeJoin(STARS_DIR, `${slug}/index.html`);
    if (custom && fs.existsSync(custom)) {
      sendLocalFile(res, custom, true);
      return;
    }
    sendLocalFile(res, path.join(PUBLIC_DIR, 'star.html'), true);
    return;
  }
  if (p === '/stars/xiaowei/legacy/index.html') {
    if (!/^\?mode=(cards|cheer|club|wall)&v=20261221-xw5$/.test(u.search)) {
      res.writeHead(404).end();
      return;
    }
    sendLocalFile(res, path.join(PUBLIC_DIR, 'xiaowei-frame.html'));
    return;
  }
  if (p.startsWith('/stars/')) {
    sendLocalFile(res, safeJoin(STARS_DIR, p.slice('/stars/'.length)));
    return;
  }
  if (p.startsWith('/assets/')) {
    sendLocalFile(res, safeJoin(path.join(PUBLIC_DIR, 'assets'), p.slice('/assets/'.length)));
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not Found');
});

server.listen(PORT, '127.0.0.1', () => {
  const slugs = fs.existsSync(STARS_DIR)
    ? fs.readdirSync(STARS_DIR).filter((d) => fs.existsSync(path.join(STARS_DIR, d, 'index.html')))
    : [];
  console.log(`\n🐄 牛牛宇宙本地预览已启动：http://127.0.0.1:${PORT}/`);
  console.log(`   上游只读代理：${API_ORIGIN}（${OFFLINE_MODE ? '离线缓存模式' : `API 内存缓存 ${Math.round(API_TTL_MS / 1000)}s`}）`);
  console.log(`   本地媒体缓存：${CACHE_ROOT}（/uploads/* 持久化复用，零重复拉取线上）`);
  console.log(`\n✨ 8 座主播独立站直达预览：`);
  for (const s of slugs) {
    console.log(`   - http://127.0.0.1:${PORT}/star/${s}   (编辑 stars/${s}/)`);
  }
  console.log(`\n修改任意 stars/<主播>/ 下的 HTML/CSS/JS 后直接刷新浏览器即可生效！`);
  console.log(`提示：若只调样式不想联网，可用 PREVIEW_OFFLINE=1 node dev-preview.mjs\n`);
});
