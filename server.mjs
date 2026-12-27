import { runAnalysis, AnalysisBusy } from './analysis-control.mjs';
import { startMetrics, stopMetrics, getEventLoopSnapshot, traceRequest, SnapshotCache, errorCode, observe } from './runtime.mjs';
import { buildResponseEntry, sendResponseEntry, createEdgeCache, createInvalidationBus } from './edge-cache.mjs';
// 数据看板 HTTP API + 静态页面，默认仅绑定 127.0.0.1（可用 HOST 覆盖）
// 环境变量: HOST（默认 127.0.0.1）、PORT（默认 3210）、DATABASE_URL（PostgreSQL 16）
import crypto from 'node:crypto';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDbPool, initPgSchema } from './db.mjs';
import { loadRoomsConfig } from './config-loader.mjs';
import {
  ATTR_LOOKBACK_MS,
  MAX_HIGHLIGHT_SPAN_MS,
  SNAPSHOT_SETTLE_DELAY_MS,
  attrLookbackFrom,
  attributeGiftsInWindow,
  computeExpRevenueMap,
  extractTopKeywords,
  getExpFullStartMs,
  highlightSamples,
  hydrateDigestSnapshot,
  isDigestReplayAvailable,
  isVerificationChat,
  mergeHighlightSpikes,
  mergePaidGiftsForAttribution,
  normalizeDigestClips,
  persistExpFullStartMs,
  resolveDigestSource,
  roomAudience,
  roomOutputMapFromAttributed,
  shouldPersistDigestSnapshot,
  VERIFICATION_CHAT_SQL_REGEX,
} from './rollup.mjs';
import { createCosmosService, STAR_BY_SLUG, STAR_ROSTER } from './cosmos.mjs';
import { createLiveWallService, normalizePolicy, parseRoomId } from './live-wall.mjs';
import {
  aggregateConsumers,
  aggregateConsumerDetail,
  attributeGifts,
  buildConsumersBase,
  computeRoomOutputMap,
  discoverUncatalogedPairs,
  loadLotteryCatalog,
  maskConsumerNick,
  maskUid,
  sliceConsumersBase,
} from './spending.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3210);
const HOST = process.env.HOST || '127.0.0.1';
const DATA_DIR = process.env.DATA_DIR || '/opt/niuniu-dev/data';
const PRECOMPRESS = String(process.env.NNCM_PRECOMPRESS ?? '1').trim() !== '0';
const edgeCache = createEdgeCache(process.env.NNCM_EDGE_CACHE_DIR || '');
const INDEX_HTML = path.join(__dirname, 'public', 'index.html');
const ASSETS_DIR = path.join(__dirname, 'public', 'assets');
const CONFIG_INFO = loadRoomsConfig({ appDir: __dirname, dataDir: DATA_DIR });
const CONFIG_PATH = CONFIG_INFO.path;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const db = createDbPool({ max: Number(process.env.PG_POOL_MAX || 20) });
await initPgSchema(db);
await persistExpFullStartMs(db).catch(() => {});

const num = (v) => (v == null ? 0 : Number(v) || 0);
const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const normalizeAvatar = (u) => {
  const s = String(u ?? '').trim();
  if (!s) return '';
  if (/^http:\/\//i.test(s)) return 'https://' + s.slice(7);
  return s;
};
const qAll = (sql, ...params) => db.qAll(sql, ...params);
const qGet = (sql, ...params) => db.qGet(sql, ...params);

let _expFullStartCache = { v: null, at: 0 };
async function getExpFullStart() {
  const now = Date.now();
  if (_expFullStartCache.v != null || now - _expFullStartCache.at < 60000) return _expFullStartCache.v;
  _expFullStartCache = { v: await getExpFullStartMs(db), at: now };
  return _expFullStartCache.v;
}

const VERIFY_SQL_NOT = 'is_verify = 0';
const VERIFY_SQL_C_NOT = 'c.is_verify = 0';

// ---------- 水友隐私屏蔽名单（10s 内存缓存 + 后台修改实时清空） ----------
const hiddenCache = new SnapshotCache('hidden',1);
async function getHiddenUidSet() {
  return hiddenCache.get('uids',10000, async () =>
    new Set((await qAll('SELECT uid FROM hidden_uids')).map(row => String(row.uid))));
}
let privacyVersion = 0;
function unlinkPrivacyEdgeSnapshots() {
  edgeCache.unlink('overview-today');
  edgeCache.unlink('digest');
  edgeCache.unlink('consumers-7d');
  edgeCache.unlink('cosmos-home');
  edgeCache.clearPrefix('cosmos-star-');
}
function invalidatePrivacyCaches({ displayUid, cosmeticsOnly, broadcast = true } = {}) {
  if (cosmeticsOnly) ledgerCache.clear();
  if (cosmeticsOnly) {
    apiCache.deletePrefix('cosmos_pulse:');
    return;
  }
  privacyVersion++;
  if (displayUid) {
    apiCache.deletePrefix('cosmos_pulse:');
    apiCache.deletePrefix('pub_');
    ledgerCache.deletePrefix('ledger:' + displayUid + ':');
    unlinkPrivacyEdgeSnapshots();
    if (broadcast && typeof invalidationBus !== 'undefined') invalidationBus.notify('privacy', 'uid:' + displayUid);
    return;
  }
  // Preserve privacy-neutral rawCache, overviewCache, and consumersBaseCache.
  for (const cache of [hiddenCache, apiCache, ledgerCache]) cache.clear();
  unlinkPrivacyEdgeSnapshots();
  if (broadcast && typeof invalidationBus !== 'undefined') invalidationBus.notify('privacy', '');
}
function hasTable() { return true; }
function hasGiftsPayIdCol() { return true; }
function hasUsersTable() { return true; }
function hasFtsTable() { return true; }
function hasDailyStatsTable() { return true; }

function log(msg) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

// ---------- 短 TTL + SWR 后台静默刷新响应缓存（并发去重防击穿，彻底消除过期瞬时抖动） ----------
const apiCache = new SnapshotCache('json',180);
const rawCache = new SnapshotCache('analysis',180);
function cachedJson(key, ttlMs, computeFn, stale = Math.max(ttlMs * 10, 300000)) {
  return apiCache.get(key, ttlMs, async () => JSON.stringify(await computeFn()), { stale });
}
function cachedRaw(key, ttlMs, computeFn, options) {
  return rawCache.get(key, ttlMs, () => runAnalysis(computeFn,options), {
    stale:Math.max(ttlMs * 10, 300000), graceMs: 200, sourceTime: value => value.generated_at,
  });
}
function invalidateDigestCaches({ broadcast = true } = {}) {
  apiCache.deletePrefix('pub_digest:');
  rawCache.deletePrefix('digest:');
  edgeCache.unlink('digest');
  if (broadcast && typeof invalidationBus !== 'undefined') invalidationBus.notify('digest', '');
}

// ---------- 个人账本短缓存（按用户隔离 + 单飞去重，避免冲掉 rawCache 热点） ----------
const ledgerCache = new SnapshotCache('ledger',120);
const cachedLedger = (key,ttl,build) => ledgerCache.get(key,ttl,build);

// ---------- 轻量单 IP 限流（防扫描器刷爆检索接口，容量上限 50000 防 OOM） ----------
const rateBuckets = new Map();
const RATE_BUCKETS_MAX = 50000;
function checkRateLimitInfo(ip, bucket, maxReq, windowMs) {
  const now = Date.now();
  const k = `${bucket}:${ip}`;
  let b = rateBuckets.get(k);
  if (!b || b.resetAt <= now) {
    if (!b && rateBuckets.size >= RATE_BUCKETS_MAX) {
      const oldest = rateBuckets.keys().next().value;
      if (oldest !== undefined) rateBuckets.delete(oldest);
    }
    b = { count: 0, resetAt: now + windowMs };
    rateBuckets.set(k, b);
  }
  b.count++;
  const ok = b.count <= maxReq;
  const retryAfterSec = ok ? 0 : Math.max(1, Math.ceil((b.resetAt - now) / 1000));
  return { ok, retryAfterSec, remaining: Math.max(0, maxReq - b.count) };
}
function checkRateLimit(ip, bucket, maxReq, windowMs) {
  return checkRateLimitInfo(ip, bucket, maxReq, windowMs).ok;
}
const rateCleanTimer = setInterval(() => {
  const now = Date.now();
  for (const [k, b] of rateBuckets.entries()) {
    if (b.resetAt <= now) rateBuckets.delete(k);
  }
}, 60 * 1000);
rateCleanTimer.unref();

function isTrustedProxyAddr(rawAddr) {
  const addr = String(rawAddr || '').trim().toLowerCase();
  if (!addr) return false;
  if (addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1') return true;
  const v4 = addr.startsWith('::ffff:') ? addr.slice(7) : addr;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(v4);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a === 127 || a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    return false;
  }
  if (/^f[cd][0-9a-f]{2}:/.test(addr)) return true;
  return false;
}

function getClientIp(req) {
  const remoteAddr = String((req.socket && req.socket.remoteAddress) || '').trim();
  if (isTrustedProxyAddr(remoteAddr)) {
    const xri = String(req.headers['x-real-ip'] || '').trim();
    if (xri) {
      const first = xri.split(',')[0].trim();
      if (first) return first;
    }
    const xff = String(req.headers['x-forwarded-for'] || '').trim();
    if (xff) {
      const parts = xff.split(',').map((s) => s.trim()).filter(Boolean);
      if (parts.length) return parts[parts.length - 1];
    }
  }
  return remoteAddr || 'unknown';
}

// ---------- 时间范围（严格按 Asia/Shanghai UTC+8 计算） ----------
const SH_OFFSET_MS = 8 * HOUR_MS;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function shYmd(tsMs) {
  const d = new Date(Number(tsMs) + SH_OFFSET_MS);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

function shDayStartMs(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
  if (!m) return 0;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - SH_OFFSET_MS;
}

function startOfDay(ts) {
  const d = new Date(Number(ts) + SH_OFFSET_MS);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - SH_OFFSET_MS;
}

function parseDateParam(raw) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(raw == null ? '' : raw).trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d, 0, 0, 0, 0));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return { y, m: mo, d, ts: dt.getTime() - SH_OFFSET_MS };
}

function customRangeLabel(a, b) {
  if (a.y === b.y) return `${pad2(a.m)}-${pad2(a.d)} ~ ${pad2(b.m)}-${pad2(b.d)}`;
  return `${a.y}-${pad2(a.m)}-${pad2(a.d)} ~ ${b.y}-${pad2(b.m)}-${pad2(b.d)}`;
}

const RANGE_KEYS = ['today', 'yesterday', '7d', 'month', 'lastmonth', '30d', 'custom', 'all'];

function getRange(rawKey, rawFrom, rawTo, allowAll = false) {
  const now = Date.now();
  const todayStart = startOfDay(now);
  let key = RANGE_KEYS.includes(rawKey) ? rawKey : 'today';
  if (key === 'all' && !allowAll) key = '30d';

  if (key === 'all') {
    return { key: 'all', from: 0, to: now + 60000, label: '全部历史', closed: false };
  }

  if (key === 'custom') {
    const fromDate = parseDateParam(rawFrom);
    const toDate = parseDateParam(rawTo);
    if (fromDate && toDate) {
      const days = Math.round((toDate.ts - fromDate.ts) / DAY_MS) + 1;
      if (toDate.ts >= fromDate.ts && days <= 366) {
        const toExclusive = Date.UTC(toDate.y, toDate.m - 1, toDate.d + 1, 0, 0, 0, 0) - SH_OFFSET_MS;
        return {
          key: 'custom',
          from: fromDate.ts,
          to: toExclusive,
          label: customRangeLabel(fromDate, toDate),
          closed: toExclusive <= todayStart,
        };
      }
    }
    key = 'today';
  }

  if (key === 'yesterday') {
    return { key, from: todayStart - DAY_MS, to: todayStart, label: '昨天', closed: true };
  }
  if (key === '7d') {
    return { key, from: todayStart - 6 * DAY_MS, to: now, label: '近7天', closed: false };
  }
  if (key === 'month') {
    const shNow = new Date(now + SH_OFFSET_MS);
    const monthStart = Date.UTC(shNow.getUTCFullYear(), shNow.getUTCMonth(), 1) - SH_OFFSET_MS;
    return { key, from: monthStart, to: now, label: '本月', closed: false };
  }
  if (key === 'lastmonth') {
    const shNow = new Date(now + SH_OFFSET_MS);
    const end = Date.UTC(shNow.getUTCFullYear(), shNow.getUTCMonth(), 1) - SH_OFFSET_MS;
    const start = Date.UTC(shNow.getUTCFullYear(), shNow.getUTCMonth() - 1, 1) - SH_OFFSET_MS;
    return { key, from: start, to: end, label: '上月', closed: true };
  }
  if (key === '30d') {
    return { key, from: todayStart - 29 * DAY_MS, to: now, label: '近30天', closed: false };
  }
  return { key: 'today', from: todayStart, to: now, label: '今天', closed: false };
}

function rangeFromSearchParams(sp, allowAll = false) {
  return getRange(sp.get('range'), sp.get('from'), sp.get('to'), allowAll);
}

function wantCompare(sp) {
  const v = sp.get('compare');
  return v === '1' || v === 'true';
}

function prevRange(range) {
  const span = range.to - range.from;
  return { from: range.from - span, to: range.from };
}

function growthPct(cur, prev) {
  if (!(prev > 0)) return null;
  return Number((((cur - prev) / prev) * 100).toFixed(1));
}

function clampInt(raw, defVal, minVal, maxVal) {
  if (raw == null || raw === '') return defVal;
  const n = Number(raw);
  if (!Number.isFinite(n)) return defVal;
  return Math.max(minVal, Math.min(maxVal, Math.trunc(n)));
}

function parsePositiveInt(raw) {
  if (raw == null || raw === '') return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

// ---------- 基础查询 ----------
async function getMeta(key) {
  try {
    const row = await qGet('SELECT value FROM meta WHERE key = ?', key);
    return row ? String(row.value ?? '') : '';
  } catch (err) {
    if (err instanceof AnalysisBusy) throw err;
    return '';
  }
}

async function getCollectionStartedAt() {
  return num(await getMeta('collection_started_at'));
}

async function getRetentionDays() {
  const fromMeta = num(await getMeta('retention_days'));
  if (fromMeta > 0) return fromMeta;
  return Math.max(1, Number(process.env.KEEP_CHAT_DAYS || 30));
}

async function getRooms() {
  return qAll('SELECT * FROM rooms ORDER BY room_id ASC');
}

function liveSecondsSql(roomFilter) {
  return `SELECT room_id, SUM(GREATEST(0, LEAST(COALESCE(end_ts, ?), ?) - GREATEST(start_ts, ?))) AS sec
          FROM live_sessions
          WHERE start_ts < ? AND (end_ts IS NULL OR end_ts > ?) ${roomFilter ? 'AND room_id = ?' : ''}
          GROUP BY room_id`;
}

// ---------- config.json 阵营元数据热读取（5s 节流 stat，避免热路径频繁同步读盘） ----------
function buildRosterMetaMap(list) {
  const map = new Map();
  for (const item of Array.isArray(list) ? list : []) {
    const rid = String(item && item.room || '').trim();
    if (!rid) continue;
    map.set(rid, {
      group: String(item.group || 'niuniu'),
      group_label: String(item.group_label || '牛牛传媒'),
      role: String(item.role || '主播'),
      tier: String(item.tier || '核心'),
      tagline: String(item.tagline || ''),
      nick: String(item.nick || ''),
      category: String(item.category || ''),
      badge_name: String(item.badge_name || ''),
      live_wall_policy: item.live_wall_policy ? normalizePolicy(item.live_wall_policy) : '',
    });
  }
  return map;
}
let cachedRosterMeta = { mtimeMs: 0, checkedAt: 0, map: buildRosterMetaMap(CONFIG_INFO.rooms) };
function getRosterMetaMap() {
  const now = Date.now();
  if (now - cachedRosterMeta.checkedAt < 5000) return cachedRosterMeta.map;
  cachedRosterMeta.checkedAt = now;
  try {
    const st = fs.statSync(CONFIG_PATH);
    if (st.mtimeMs !== cachedRosterMeta.mtimeMs) {
      const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
      cachedRosterMeta = {
        mtimeMs: st.mtimeMs,
        checkedAt: now,
        map: buildRosterMetaMap(raw && raw.rooms),
      };
    }
  } catch {}
  return cachedRosterMeta.map;
}

function parseRoomIdEnvSet(raw) {
  const out = new Set();
  for (const part of String(raw || '').split(',')) {
    const id = parseRoomId(part);
    if (id) out.add(id);
  }
  return out;
}

const LIVE_WALL_DISABLED_ENV = parseRoomIdEnvSet(process.env.NNCM_LIVE_WALL_DISABLED_ROOMS);
const LIVE_WALL_GUARD_ENV = parseRoomIdEnvSet(process.env.NNCM_LIVE_WALL_GUARD_ROOMS);
const STAR_BY_ROOM_ID = new Map(STAR_ROSTER.map((s) => [String(s.room_id), s]));

function getLiveWallWhitelistMap() {
  const out = new Map();
  const rosterMeta = getRosterMetaMap();

  for (const star of STAR_ROSTER) {
    const rid = parseRoomId(star.room_id);
    if (!rid) continue;
    const cfg = rosterMeta.get(rid);
    let policy = cfg && cfg.live_wall_policy ? cfg.live_wall_policy : 'allow';
    if (LIVE_WALL_GUARD_ENV.has(rid)) policy = 'client_guard';
    if (LIVE_WALL_DISABLED_ENV.has(rid)) policy = 'disabled';
    out.set(rid, {
      room_id: rid,
      slug: star.slug,
      name: (cfg && cfg.nick) || star.name,
      badge_name: (cfg && cfg.badge_name) || star.badge_name || '',
      category: (cfg && cfg.category) || star.category || '',
      role: (cfg && cfg.role) || star.role || '主播',
      accent_color: star.accent_color || '#2563EB',
      star_url: `/star/${encodeURIComponent(star.slug)}`,
      huya_url: `https://www.huya.com/${encodeURIComponent(rid)}`,
      policy,
    });
  }

  for (const [rid, cfg] of rosterMeta.entries()) {
    const cleanId = parseRoomId(rid);
    if (!cleanId || out.has(cleanId)) continue;
    if (process.env.NODE_ENV === 'production' && (cleanId === '100001' || cleanId === '100002')) continue;
    let policy = cfg && cfg.live_wall_policy ? cfg.live_wall_policy : 'allow';
    if (LIVE_WALL_GUARD_ENV.has(cleanId)) policy = 'client_guard';
    if (LIVE_WALL_DISABLED_ENV.has(cleanId)) policy = 'disabled';
    out.set(cleanId, {
      room_id: cleanId,
      slug: '',
      name: cfg.nick || `直播间 ${cleanId}`,
      badge_name: cfg.badge_name || '',
      category: cfg.category || '',
      role: cfg.role || '主播',
      accent_color: '#2563EB',
      star_url: '',
      huya_url: `https://www.huya.com/${encodeURIComponent(cleanId)}`,
      policy,
    });
  }
  return out;
}

const liveWallRoomsCache = new SnapshotCache('liveWallRooms', 4);
const liveWallService = createLiveWallService({
  getWhitelistMap: getLiveWallWhitelistMap,
  cacheTtlMs: 30000,
  refreshCooldownMs: 5000,
});

async function loadLiveWallRoomsPayload() {
  const whitelist = getLiveWallWhitelistMap();
  const dbRows = await qAll('SELECT room_id, nick, avatar, live_status, live_since, updated_at FROM rooms').catch(() => []);
  const byRoom = new Map(dbRows.map((r) => [String(r.room_id), r]));
  const rooms = [];
  for (const [rid, meta] of whitelist.entries()) {
    const row = byRoom.get(rid);
    const liveOn = row ? row.live_status === 'ON' : false;
    const star = STAR_BY_ROOM_ID.get(rid);
    rooms.push({
      room_id: rid,
      slug: meta.slug,
      name: (row && row.nick) || meta.name,
      badge_name: meta.badge_name,
      category: meta.category,
      role: meta.role,
      accent_color: meta.accent_color,
      avatar: `/api/room-avatar/${encodeURIComponent(rid)}`,
      star_url: meta.star_url,
      huya_url: meta.huya_url,
      is_core: star ? Number(star.is_core || 0) : 0,
      live_status: liveOn ? 'ON' : 'OFF',
      live_since: liveOn && row && row.live_since ? Number(row.live_since) : null,
      policy: meta.policy,
    });
  }
  rooms.sort((a, b) => {
    if (a.live_status !== b.live_status) return a.live_status === 'ON' ? -1 : 1;
    if (a.is_core !== b.is_core) return b.is_core - a.is_core;
    return a.room_id.localeCompare(b.room_id);
  });
  return { generated_at: Date.now(), rooms };
}

function matchGroupFilter(metaGroup, filter) {
  if (!filter || filter === 'all') return true;
  if (filter === 'bosses') return metaGroup === 'boss_behind' || metaGroup === 'boss_niuniu';
  return metaGroup === filter;
}

function roomBase(row) {
  const liveOn = row.live_status === 'ON';
  const av = normalizeAvatar(row.avatar);
  const rid = String(row.room_id);
  const star = STAR_BY_ROOM_ID.get(rid) || null;
  const meta = getRosterMetaMap().get(rid) || {
    group: 'niuniu',
    group_label: '牛牛传媒',
    role: '主播',
    tier: '核心',
    tagline: '',
  };
  const isCore = star ? Number(star.is_core || 0) : 0;
  return {
    room_id: row.room_id,
    slug: star ? star.slug : '',
    is_core: isCore,
    star_url: star && !isCore ? (`/star/${encodeURIComponent(star.slug)}`) : '',
    huya_url: `https://www.huya.com/${encodeURIComponent(rid)}`,
    accent_color: star ? (star.accent_color || '') : '',
    nick: row.nick ?? '',
    avatar: av,
    avatar_proxy: av ? ('api/room-avatar/' + encodeURIComponent(rid)) : '',
    category: row.category ?? '',
    fans: num(row.fans),
    badge_name: row.badge_name ?? '',
    uid: num(row.uid),
    live_status: row.live_status || 'OFF',
    online_now: liveOn ? num(row.online) : 0,
    live_since: liveOn ? (row.live_since ?? null) : null,
    group: meta.group,
    group_label: meta.group_label,
    role: meta.role,
    tier: meta.tier,
    tagline: meta.tagline,
  };
}

function summarizeAttributedByRoom(attributed, predicate = null) {
  const byRoom = new Map();
  for (let i = 0; i < attributed.length; i++) {
    const a = attributed[i];
    if (predicate && !predicate(a)) continue;
    const rid = String(a.row.room_id);
    let st = byRoom.get(rid);
    if (!st) {
      st = { outputFen: 0, spendFen: 0, ticketFen: 0, prizeFen: 0, directFen: 0 };
      byRoom.set(rid, st);
    }
    st.outputFen += a.outputFen;
    st.spendFen += a.spendFen;
    if (a.kind === 'ticket') st.ticketFen += a.spendFen;
    else if (a.kind === 'prize') st.prizeFen += a.outputFen;
    else st.directFen += a.spendFen;
  }
  return byRoom;
}

async function buildRevenueMaps(from, to, paidGiftRows, preAttributed = null) {
  const [expStart, expMap] = await Promise.all([
    getExpFullStart(),
    computeExpRevenueMap(db, from, to),
  ]);
  const attributed = Array.isArray(preAttributed)
    ? preAttributed
    : (typeof attributeGiftsInWindow === 'function'
        ? attributeGiftsInWindow(paidGiftRows, from, to)
        : attributeGifts(paidGiftRows).filter((a) => {
            const t = num(a.row.ts);
            return t >= from && t < to;
          }));
  const giftOutMap = typeof roomOutputMapFromAttributed === 'function'
    ? roomOutputMapFromAttributed(attributed)
    : summarizeAttributedByRoom(attributed);

  let source = 'gift';
  let preGiftMap = null;
  let postExpMap = null;
  let postGiftMap = null;
  if (expStart != null && from >= expStart) {
    source = 'exp';
  } else if (expStart != null && from < expStart && to > expStart) {
    source = 'hybrid';
    preGiftMap = summarizeAttributedByRoom(attributed, (a) => num(a.row.ts) < expStart);
    postGiftMap = summarizeAttributedByRoom(attributed, (a) => num(a.row.ts) >= expStart);
    postExpMap = await computeExpRevenueMap(db, expStart, to);
  }

  function resolveRoom(roomId) {
    const rid = String(roomId);
    const gOut = giftOutMap.get(rid);
    const giftFen = gOut ? gOut.outputFen : 0;
    const expInfo = expMap.get(rid);
    const expFen = expInfo ? num(expInfo.expRevenueFen) : null;

    if (source === 'exp') {
      const primaryFen = expInfo ? num(expInfo.expRevenueFen) : giftFen;
      return { primaryFen, giftFen, expFen, source: expInfo ? 'exp' : 'gift' };
    }
    if (source === 'hybrid') {
      const preG = preGiftMap.get(rid);
      const preFen = preG ? preG.outputFen : 0;
      const postE = postExpMap.get(rid);
      const postG = postGiftMap.get(rid);
      const postFen = postE ? num(postE.expRevenueFen) : (postG ? postG.outputFen : 0);
      return { primaryFen: preFen + postFen, giftFen, expFen, source: 'hybrid' };
    }
    return { primaryFen: giftFen, giftFen, expFen, source: 'gift' };
  }

  return { source, giftOutMap, expMap, resolveRoom, _attributed: attributed };
}

function isClosedSingleDay(from, to) {
  if (!Number.isFinite(from) || !Number.isFinite(to)) return false;
  if (to - from !== DAY_MS) return false;
  if (from !== startOfDay(from)) return false;
  return to <= startOfDay(Date.now());
}

const SLIDING_SNAPSHOT_MAX_AGE_MS = 10 * 60 * 1000;

function enumerateRollupWindow(from, to, now = Date.now()) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return null;
  if (from !== startOfDay(from)) return null;
  const todayStart = startOfDay(now);
  const closedEnd = Math.min(to, todayStart);
  if (closedEnd <= from) return null;
  const hasPartialToday = to > todayStart;
  if (!hasPartialToday && to !== startOfDay(to)) return null;
  const closedDays = [];
  for (let t = from; t < closedEnd; t += DAY_MS) {
    closedDays.push(shYmd(t));
    if (closedDays.length > 366) return null;
  }
  if (!closedDays.length) return null;
  return {
    closedDays,
    closedEnd,
    hasPartialToday,
    todayStart,
    isSingleClosedDay: closedDays.length === 1 && !hasPartialToday,
  };
}

function inferSlidingSnapshotKey(from, to, now = Date.now()) {
  const todayStart = startOfDay(now);
  const tol = SLIDING_SNAPSHOT_MAX_AGE_MS;
  const start7d = todayStart - 6 * DAY_MS;
  const start30d = todayStart - 29 * DAY_MS;
  if (from === start7d && Math.abs(to - now) <= tol) return 'overview:7d';
  if (from === start30d && Math.abs(to - now) <= tol) return 'overview:30d';
  const span = to - from;
  if (to === start7d && span >= 6 * DAY_MS && span <= 7 * DAY_MS + tol) return 'overview:7d:prev';
  if (to === start30d && span >= 29 * DAY_MS && span <= 30 * DAY_MS + tol) return 'overview:30d:prev';
  return null;
}

async function loadSlidingWindowSnapshot(windowKey, from, to, now = Date.now()) {
  if (!windowKey) return null;
  let row;
  try {
    row = await qGet(
      'SELECT window_key, as_of_ts, payload_json, updated_at FROM sliding_window_snapshots WHERE window_key = ?',
      windowKey
    );
  } catch {
    return null;
  }
  if (!row) return null;
  const asOf = num(row.as_of_ts);
  if (!(asOf > 0) || asOf < now - SLIDING_SNAPSHOT_MAX_AGE_MS) return null;
  let payload;
  try {
    payload = typeof row.payload_json === 'string' ? JSON.parse(row.payload_json) : row.payload_json;
  } catch {
    return null;
  }
  if (!payload || typeof payload !== 'object' || !payload.rooms) return null;
  const pFrom = num(payload.from);
  const pTo = num(payload.to);
  if (!(pFrom > 0) || !(pTo > pFrom)) return null;
  const fromTol = windowKey.endsWith(':prev') ? DAY_MS : SLIDING_SNAPSHOT_MAX_AGE_MS;
  if (Math.abs(pFrom - from) > fromTol || Math.abs(pTo - to) > SLIDING_SNAPSHOT_MAX_AGE_MS) {
    return null;
  }
  const roomEntries = new Map();
  if (Array.isArray(payload.rooms)) {
    for (const r of payload.rooms) {
      if (!r || r.room_id == null) continue;
      roomEntries.set(String(r.room_id), r);
    }
  } else if (typeof payload.rooms === 'object') {
    for (const [rid, r] of Object.entries(payload.rooms)) {
      if (!r || typeof r !== 'object') continue;
      roomEntries.set(String(rid), { room_id: rid, ...r });
    }
  }
  if (!roomEntries.size) return null;
  let hasFullMetrics = true;
  for (const r of roomEntries.values()) {
    if (r.chats === undefined || (r.revenue_fen === undefined && r.gift_revenue_fen === undefined)) {
      hasFullMetrics = false;
      break;
    }
  }
  return { windowKey, asOf, payload, roomEntries, hasFullMetrics };
}

function buildMapsFromRollupRows(rows, source) {
  const chatMap = new Map();
  const giftMap = new Map();
  const activeMap = new Map();
  const peakMap = new Map();
  const liveMap = new Map();
  const expMap = new Map();
  const giftOutMap = new Map();
  const primaryMap = new Map();
  for (const r of rows) {
    const rid = String(r.room_id);
    const giftFen = num(r.revenue_fen ?? r.gift_revenue_fen);
    const expFen = num(r.exp_revenue_fen);
    chatMap.set(rid, { room_id: rid, c: num(r.chats), u: num(r.chat_users ?? r.active_chatters) });
    giftMap.set(rid, { room_id: rid, c: num(r.gift_count ?? r.gifts), u: num(r.gift_users ?? r.active_gifters), fen: giftFen });
    activeMap.set(rid, { room_id: rid, u: num(r.active_users) });
    peakMap.set(rid, { room_id: rid, p: num(r.peak_online) });
    liveMap.set(rid, { room_id: rid, sec: num(r.live_seconds) * 1000 });
    giftOutMap.set(rid, { outputFen: giftFen });
    if (expFen > 0) expMap.set(rid, { expRevenueFen: expFen });
    if (r.primary_fen != null) primaryMap.set(rid, num(r.primary_fen));
  }
  const revMaps = {
    source,
    giftOutMap,
    expMap,
    resolveRoom(roomId) {
      const rid = String(roomId);
      const gOut = giftOutMap.get(rid);
      const giftFen = gOut ? gOut.outputFen : 0;
      const expInfo = expMap.get(rid);
      const expFen = expInfo ? num(expInfo.expRevenueFen) : null;
      if (primaryMap.has(rid)) {
        const primaryFen = primaryMap.get(rid);
        const rmSource = source === 'hybrid'
          ? 'hybrid'
          : (source === 'exp' && expInfo ? 'exp' : 'gift');
        return { primaryFen, giftFen, expFen, source: rmSource };
      }
      if (source === 'exp' && expInfo) {
        return { primaryFen: expFen, giftFen, expFen, source: 'exp' };
      }
      return { primaryFen: giftFen, giftFen, expFen, source: 'gift' };
    },
  };
  return { chatMap, giftMap, activeMap, peakMap, liveMap, expMap, revMaps };
}

async function loadClosedDayRollupRows(from, to, roomId = null, opts = {}) {
  const win = enumerateRollupWindow(from, to);
  if (!win) return null;
  const expStart = await getExpFullStart();

  // 单日闭环快路径（保持原有契约与单日 SQL）
  if (win.isSingleClosedDay) {
    if (expStart != null && from < expStart && to > expStart) return null;
    const dayStr = win.closedDays[0];
    const rows = roomId
      ? await qAll('SELECT * FROM daily_room_stats WHERE day = ? AND room_id = ?', dayStr, String(roomId))
      : await qAll('SELECT * FROM daily_room_stats WHERE day = ?', dayStr);
    if (!rows.length) return null;
    const maxUpdated = rows.reduce((m, r) => Math.max(m, num(r.updated_at)), 0);
    if (maxUpdated < to) return null;
    const useExp = expStart != null && from >= expStart;
    return { rows, source: useExp ? 'exp' : 'gift' };
  }

  // 多日闭环 + 今日分钟增量路径
  const dailyRows = roomId
    ? await qAll('SELECT * FROM daily_room_stats WHERE day = ANY(?::text[]) AND room_id = ?', win.closedDays, String(roomId))
    : await qAll('SELECT * FROM daily_room_stats WHERE day = ANY(?::text[])', win.closedDays);
  if (!dailyRows || !dailyRows.length) return null;

  const dayMaxUpdated = new Map();
  const activeClosedDays = new Set();
  for (const r of dailyRows) {
    const d = String(r.day || '');
    const upd = num(r.updated_at);
    if (upd > (dayMaxUpdated.get(d) || 0)) dayMaxUpdated.set(d, upd);
    if (num(r.chats) > 0 || num(r.gift_count) > 0) activeClosedDays.add(d);
  }
  for (const d of win.closedDays) {
    const dEnd = shDayStartMs(d) + DAY_MS;
    if ((dayMaxUpdated.get(d) || 0) < dEnd) return null;
  }

  let minuteRows = [];
  if (win.hasPartialToday) {
    try {
      const mSql = roomId
        ? `SELECT room_id,
                  COALESCE(SUM(chats), 0)::bigint AS chats,
                  COALESCE(SUM(gifts), 0)::bigint AS gift_count,
                  COALESCE(SUM(revenue_fen), 0)::bigint AS revenue_fen,
                  COALESCE(SUM(exp_delta_fen), 0)::bigint AS exp_revenue_fen,
                  COALESCE(MAX(peak_online), 0)::bigint AS peak_online,
                  COALESCE(SUM(live_seconds), 0)::bigint AS live_seconds,
                  MAX(bucket_ts) AS max_bucket_ts
           FROM room_minute_stats
           WHERE bucket_ts >= ? AND bucket_ts < ? AND room_id = ?
           GROUP BY room_id`
        : `SELECT room_id,
                  COALESCE(SUM(chats), 0)::bigint AS chats,
                  COALESCE(SUM(gifts), 0)::bigint AS gift_count,
                  COALESCE(SUM(revenue_fen), 0)::bigint AS revenue_fen,
                  COALESCE(SUM(exp_delta_fen), 0)::bigint AS exp_revenue_fen,
                  COALESCE(MAX(peak_online), 0)::bigint AS peak_online,
                  COALESCE(SUM(live_seconds), 0)::bigint AS live_seconds,
                  MAX(bucket_ts) AS max_bucket_ts
           FROM room_minute_stats
           WHERE bucket_ts >= ? AND bucket_ts < ?
           GROUP BY room_id`;
      minuteRows = roomId
        ? await qAll(mSql, win.todayStart, to, String(roomId))
        : await qAll(mSql, win.todayStart, to);
    } catch {
      return null;
    }
    const maxBucket = (minuteRows || []).reduce((m, r) => Math.max(m, num(r.max_bucket_ts)), 0);
    if (to - win.todayStart > 2 * 60 * 1000) {
      if (!minuteRows || !minuteRows.length || maxBucket < to - SLIDING_SNAPSHOT_MAX_AGE_MS) return null;
    }
  }

  // 跨日精确去重人数：优先使用新鲜 5 分钟滑动窗口快照，否则从紧凑 daily_room_user_stats（+ 今日尾部）计算
  const userCountByRoom = new Map();
  const snapRooms = opts && opts.snapshot && opts.snapshot.roomEntries;
  let gotUserCounts = false;
  if (snapRooms && snapRooms.size > 0 && (!roomId || snapRooms.has(String(roomId)))) {
    let allValid = true;
    for (const [rid, rm] of snapRooms.entries()) {
      if (rm.active_users == null) {
        allValid = false;
        break;
      }
      userCountByRoom.set(rid, {
        chat_users: num(rm.chat_users ?? rm.active_chatters),
        gift_users: num(rm.gift_users ?? rm.active_gifters),
        active_users: num(rm.active_users),
      });
    }
    if (allValid) gotUserCounts = true;
  }

  if (!gotUserCounts) {
    try {
      if (activeClosedDays.size > 0) {
        const covRows = roomId
          ? await qAll('SELECT DISTINCT day FROM daily_room_user_stats WHERE day = ANY(?::text[]) AND room_id = ?', win.closedDays, String(roomId))
          : await qAll('SELECT DISTINCT day FROM daily_room_user_stats WHERE day = ANY(?::text[])', win.closedDays);
        const covSet = new Set((covRows || []).map((r) => String(r.day || '')));
        for (const d of activeClosedDays) {
          if (!covSet.has(d)) return null;
        }
      }
      let uRows;
      if (!win.hasPartialToday) {
        uRows = roomId
          ? await qAll(
              `SELECT room_id,
                      COUNT(DISTINCT CASE WHEN chats > 0 THEN uid END)::bigint AS chat_users,
                      COUNT(DISTINCT CASE WHEN gifts > 0 THEN uid END)::bigint AS gift_users,
                      COUNT(DISTINCT uid)::bigint AS active_users
               FROM daily_room_user_stats
               WHERE day = ANY(?::text[]) AND room_id = ? AND uid IS NOT NULL AND uid <> ''
               GROUP BY room_id`,
              win.closedDays, String(roomId)
            )
          : await qAll(
              `SELECT room_id,
                      COUNT(DISTINCT CASE WHEN chats > 0 THEN uid END)::bigint AS chat_users,
                      COUNT(DISTINCT CASE WHEN gifts > 0 THEN uid END)::bigint AS gift_users,
                      COUNT(DISTINCT uid)::bigint AS active_users
               FROM daily_room_user_stats
               WHERE day = ANY(?::text[]) AND uid IS NOT NULL AND uid <> ''
               GROUP BY room_id`,
              win.closedDays
            );
      } else {
        const roomFilter = roomId ? ' AND room_id = ?' : '';
        const uParams = roomId
          ? [win.closedDays, String(roomId), win.todayStart, to, String(roomId), win.todayStart, to, String(roomId)]
          : [win.closedDays, win.todayStart, to, win.todayStart, to];
        uRows = await qAll(
          `SELECT room_id,
                  COUNT(DISTINCT CASE WHEN has_chat THEN uid END)::bigint AS chat_users,
                  COUNT(DISTINCT CASE WHEN has_gift THEN uid END)::bigint AS gift_users,
                  COUNT(DISTINCT uid)::bigint AS active_users
           FROM (
             SELECT room_id, uid, (chats > 0) AS has_chat, (gifts > 0) AS has_gift
             FROM daily_room_user_stats
             WHERE day = ANY(?::text[])${roomFilter}
             UNION ALL
             SELECT room_id, NULLIF(uid, '') AS uid, true AS has_chat, false AS has_gift
             FROM chats
             WHERE ts >= ? AND ts < ? AND ${VERIFY_SQL_NOT}${roomFilter}
             UNION ALL
             SELECT room_id, NULLIF(uid, '') AS uid, false AS has_chat, true AS has_gift
             FROM gifts
             WHERE ts >= ? AND ts < ?${roomFilter}
           ) u
           WHERE uid IS NOT NULL AND uid <> ''
           GROUP BY room_id`,
          ...uParams
        );
      }
      for (const ur of (uRows || [])) {
        userCountByRoom.set(String(ur.room_id), {
          chat_users: num(ur.chat_users),
          gift_users: num(ur.gift_users),
          active_users: num(ur.active_users),
        });
      }
    } catch {
      return null;
    }
  }

  const aggByRoom = new Map();
  const ensureRoom = (rid) => {
    let st = aggByRoom.get(rid);
    if (!st) {
      st = {
        room_id: rid,
        revenue_fen: 0,
        exp_revenue_fen: 0,
        primary_fen: 0,
        chats: 0,
        gift_count: 0,
        chat_users: 0,
        gift_users: 0,
        active_users: 0,
        peak_online: 0,
        live_seconds: 0,
      };
      aggByRoom.set(rid, st);
    }
    return st;
  };

  for (const r of dailyRows) {
    const rid = String(r.room_id);
    const st = ensureRoom(rid);
    const giftFen = num(r.revenue_fen);
    const expFen = num(r.exp_revenue_fen);
    const dayStart = shDayStartMs(String(r.day || ''));
    const dayUsesExp = expStart != null && dayStart >= expStart && expFen > 0;
    st.revenue_fen += giftFen;
    st.exp_revenue_fen += expFen;
    st.primary_fen += dayUsesExp ? expFen : giftFen;
    st.chats += num(r.chats);
    st.gift_count += num(r.gift_count);
    st.peak_online = Math.max(st.peak_online, num(r.peak_online));
    st.live_seconds += num(r.live_seconds);
  }

  const todayUsesExp = expStart != null && win.todayStart >= expStart;
  for (const r of (minuteRows || [])) {
    const rid = String(r.room_id);
    const st = ensureRoom(rid);
    const giftFen = num(r.revenue_fen);
    const expFen = num(r.exp_revenue_fen);
    st.revenue_fen += giftFen;
    st.exp_revenue_fen += expFen;
    st.primary_fen += (todayUsesExp && expFen > 0) ? expFen : giftFen;
    st.chats += num(r.chats);
    st.gift_count += num(r.gift_count);
    st.peak_online = Math.max(st.peak_online, num(r.peak_online));
    st.live_seconds += num(r.live_seconds);
  }

  for (const [rid, uc] of userCountByRoom.entries()) {
    const st = ensureRoom(rid);
    st.chat_users = uc.chat_users;
    st.gift_users = uc.gift_users;
    st.active_users = uc.active_users;
  }

  let source = 'gift';
  if (expStart != null && from >= expStart) source = 'exp';
  else if (expStart != null && from < expStart && to > expStart) source = 'hybrid';

  return { rows: [...aggByRoom.values()], source };
}

async function collectOverviewMaps(from, to, opts = {}) {
  const wantAttributed = Boolean(opts && (opts.includeAttributed || typeof opts.onAttributed === 'function'));
  let snapshot = null;
  if (!wantAttributed) {
    const snapKey = (opts && opts.snapshotKey) || inferSlidingSnapshotKey(from, to);
    if (snapKey) {
      snapshot = await loadSlidingWindowSnapshot(snapKey, from, to);
      if (snapshot && snapshot.hasFullMetrics) {
        const expStart = await getExpFullStart();
        let source = (snapshot.payload && snapshot.payload.revenue_source) || 'gift';
        if (!snapshot.payload || !snapshot.payload.revenue_source) {
          if (expStart != null && from >= expStart) source = 'exp';
          else if (expStart != null && from < expStart && to > expStart) source = 'hybrid';
        }
        return buildMapsFromRollupRows([...snapshot.roomEntries.values()], source);
      }
    }
  }

  const rollup = await loadClosedDayRollupRows(from, to, null, { snapshot });
  if (rollup) {
    return buildMapsFromRollupRows(rollup.rows, rollup.source);
  }

  const liveTo = Math.min(to, Date.now());
  const giftFrom = typeof attrLookbackFrom === 'function' ? attrLookbackFrom(from) : Math.max(0, from - 6000);
  const [{ chatMap, giftMap, activeMap }, paidGiftRows, peakRows, liveRows] = await Promise.all([
    roomAudience(db, from, to),
    wantAttributed
      ? queryPaidGifts('ts >= ? AND ts < ?', giftFrom, to)
      : qAll(
          `SELECT id, ts, room_id, uid, item_id, item_name, count, amount_fen, pay_id
           FROM gifts WHERE ts >= ? AND ts < ? AND amount_fen > 0`,
          giftFrom, to
        ),
    qAll(
      `SELECT room_id, MAX(online) AS p FROM online_samples WHERE ts >= ? AND ts < ? GROUP BY room_id`,
      from, to
    ),
    qAll(liveSecondsSql(false), liveTo, liveTo, from, liveTo, from),
  ]);

  const peakMap = new Map(peakRows.map((r) => [r.room_id, r]));
  const liveMap = new Map(liveRows.map((r) => [r.room_id, r]));

  const revMaps = await buildRevenueMaps(from, to, paidGiftRows);
  for (const [rid, gf] of giftMap.entries()) {
    const out = revMaps.giftOutMap.get(String(rid));
    gf.fen = out ? out.outputFen : 0;
  }
  if (opts && typeof opts.onAttributed === 'function') {
    opts.onAttributed(revMaps._attributed);
  }

  const outMaps = { chatMap, giftMap, activeMap, peakMap, liveMap, expMap: revMaps.expMap, revMaps };
  if (opts && opts.includeAttributed) outMaps._attributed = revMaps._attributed;
  delete revMaps._attributed;
  return outMaps;
}

function computeTotals(maps, roomRows) {
  const totals = {
    revenue: 0, gift_revenue: 0, exp_revenue: null, revenue_source: (maps.revMaps && maps.revMaps.source) || 'gift',
    chats: 0, chat_users: 0, gift_users: 0, active_users: 0,
    peak_online: 0, online_now: 0, live_rooms: 0, live_seconds: 0,
  };
  let totalPrimaryFen = 0;
  let totalGiftFen = 0;
  let totalExpFen = 0;
  let expRooms = 0;
  for (const row of roomRows) {
    const chat = maps.chatMap.get(row.room_id);
    const gift = maps.giftMap.get(row.room_id);
    const active = maps.activeMap.get(row.room_id);
    const peak = maps.peakMap.get(row.room_id);
    const live = maps.liveMap.get(row.room_id);
    const rv = maps.revMaps
      ? maps.revMaps.resolveRoom(row.room_id)
      : { primaryFen: num(gift && gift.fen), giftFen: num(gift && gift.fen), expFen: null };
    totalPrimaryFen += rv.primaryFen;
    totalGiftFen += rv.giftFen;
    if (rv.expFen != null) {
      totalExpFen += rv.expFen;
      expRooms++;
    }
    totals.chats += num(chat && chat.c);
    totals.chat_users += num(chat && chat.u);
    totals.gift_users += num(gift && gift.u);
    totals.active_users += num(active && active.u);
    totals.peak_online += num(peak && peak.p);
    const base = roomBase(row);
    totals.online_now += base.online_now;
    if (base.live_status === 'ON') totals.live_rooms += 1;
    totals.live_seconds += Math.max(0, Math.round(num(live && live.sec) / 1000));
  }
  totals.revenue = round2(totalPrimaryFen / 100);
  totals.gift_revenue = round2(totalGiftFen / 100);
  if (expRooms > 0) totals.exp_revenue = round2(totalExpFen / 100);
  return totals;
}

function rangeKey(range) {
  // Custom ranges have a fixed upper bound even when that date has not closed.
  const end = range.closed || range.key === 'custom' ? range.to : '';
  return [range.key,range.from,end,range.closed ? 'closed' : shYmd(Date.now())].join(':');
}

const overviewCache = new SnapshotCache('overviewBase', 24);
function overviewSnapshot(range, opts = {}) {
  const ttl = range.closed ? 600000 : range.key === 'today' ? 30000 : 45000;
  const snapshotKey = range.key === '7d' ? 'overview:7d' : (range.key === '30d' ? 'overview:30d' : null);
  return overviewCache.get(rangeKey(range),ttl,async () => {
    const generated_at = range.closed || range.key === 'custom' ? Date.now() : range.to;
    const maps = await collectOverviewMaps(range.from, range.to, { snapshotKey, onAttributed: opts && opts.onAttributed });
    return { range, maps, generated_at };
  }, { sourceTime:value => value.generated_at });
}

function analysisOptions(range, optional = false) {
  return { long:range.to - range.from > DAY_MS, optional };
}

function loadOverview(range, compare, optional = false) {
  const ttl = range.closed ? 600000 : range.key === 'today' ? 30000 : 45000;
  return cachedRaw('overview:' + rangeKey(range) + ':' + Number(compare), ttl,
    () => buildOverview(range, { compare }), analysisOptions(range,optional));
}

async function buildOverview(requestedRange, opts) {
  const [roomRows, { maps, range, generated_at:now }, startedAt, retentionDays] = await Promise.all([
    getRooms(),
    overviewSnapshot(requestedRange),
    getCollectionStartedAt(),
    getRetentionDays(),
  ]);

  const rooms = roomRows.map((row) => {
    const base = roomBase(row);
    const chat = maps.chatMap.get(row.room_id);
    const gift = maps.giftMap.get(row.room_id);
    const active = maps.activeMap.get(row.room_id);
    const peak = maps.peakMap.get(row.room_id);
    const live = maps.liveMap.get(row.room_id);
    const rv = maps.revMaps.resolveRoom(row.room_id);
    return {
      ...base,
      revenue: round2(rv.primaryFen / 100),
      gift_revenue: round2(rv.giftFen / 100),
      exp_revenue: rv.expFen != null ? round2(rv.expFen / 100) : null,
      revenue_source: rv.source,
      chats: num(chat && chat.c),
      chat_users: num(chat && chat.u),
      gift_users: num(gift && gift.u),
      active_users: num(active && active.u),
      gift_count: num(gift && gift.c),
      peak_online: num(peak && peak.p),
      live_seconds: Math.max(0, Math.round(num(live && live.sec) / 1000)),
    };
  });

  const totals = computeTotals(maps, roomRows);
  rooms.sort((a, b) => (b.revenue - a.revenue) || (b.chats - a.chats));

  const out = {
    range: { key: range.key, from: range.from, to: range.to, label: range.label },
    collection_started_at: startedAt,
    retention_days: retentionDays,
    generated_at: now,
    totals,
    rooms,
  };

  if (opts && opts.compare) {
    const pr = prevRange(range);
    const prevSnapKey = range.key === '7d' ? 'overview:7d:prev' : (range.key === '30d' ? 'overview:30d:prev' : null);
    // The parent snapshot owns the comparison. Avoid retaining sliding millisecond keys.
    const prevTotals = computeTotals(await collectOverviewMaps(pr.from, pr.to, { snapshotKey: prevSnapKey }), roomRows);
    const prev = {
      revenue: prevTotals.revenue,
      chats: prevTotals.chats,
      chat_users: prevTotals.chat_users,
      gift_users: prevTotals.gift_users,
      active_users: prevTotals.active_users,
      live_seconds: prevTotals.live_seconds,
    };
    out.prev = prev;
    out.growth = {
      revenue: growthPct(totals.revenue, prev.revenue),
      chats: growthPct(totals.chats, prev.chats),
      chat_users: growthPct(totals.chat_users, prev.chat_users),
      gift_users: growthPct(totals.gift_users, prev.gift_users),
      active_users: growthPct(totals.active_users, prev.active_users),
    };
  }

  return out;
}

async function buildTrend(roomId, range, preAttributed = null) {
  const { from, to } = range;
  const isHour = range.key === 'today' || range.key === 'yesterday';
  let start;
  let span;
  let count;
  if (isHour) {
    start = from;
    span = HOUR_MS;
    count = 24;
  } else {
    start = startOfDay(from);
    span = DAY_MS;
    count = Math.max(1, Math.ceil((to - start) / DAY_MS));
  }
  count = Math.min(count, 400);
  const buckets = [];
  for (let i = 0; i < count; i++) {
    buckets.push({ t: start + i * span, revenue: 0, chats: 0 });
  }
  const expStart = await getExpFullStart();

  // 多日趋势快路径：闭环自然日直接读 daily_room_stats（<= 30 行），今日尾部优先读 room_minute_stats
  if (!isHour && buckets.length >= 2) {
    const todayStart = startOfDay(Date.now());
    const closedIdx = [];
    const closedDays = [];
    let openStart = null;
    let openBucketIdx = -1;
    let aligned = from === start;
    if (aligned) {
      for (let i = 0; i < buckets.length; i++) {
        const bt = buckets[i].t;
        if (bt + DAY_MS <= todayStart && bt + DAY_MS <= to) {
          closedIdx.push(i);
          closedDays.push(shYmd(bt));
        } else if (bt === todayStart && openBucketIdx === -1) {
          openStart = bt;
          openBucketIdx = i;
        } else {
          aligned = false;
          break;
        }
      }
    }
    if (aligned && closedDays.length >= 1) {
      try {
        const dailyRows = await qAll(
          'SELECT day, revenue_fen, exp_revenue_fen, chats, updated_at FROM daily_room_stats WHERE room_id = ? AND day = ANY(?::text[])',
          String(roomId), closedDays
        );
        const byDay = new Map();
        for (const r of (dailyRows || [])) byDay.set(String(r.day), r);
        let allFinalized = true;
        for (let k = 0; k < closedDays.length; k++) {
          const dayStr = closedDays[k];
          const r = byDay.get(dayStr);
          const dayEnd = buckets[closedIdx[k]].t + DAY_MS;
          if (!r || num(r.updated_at) < dayEnd) {
            allFinalized = false;
            break;
          }
        }
        if (allFinalized) {
          for (let k = 0; k < closedDays.length; k++) {
            const idx = closedIdx[k];
            const bt = buckets[idx].t;
            const r = byDay.get(closedDays[k]);
            const giftFen = num(r.revenue_fen);
            const expFen = num(r.exp_revenue_fen);
            const useExp = expStart != null && bt >= expStart && expFen > 0;
            const fen = useExp ? expFen : giftFen;
            buckets[idx].revenue = fen > 0 ? round2(fen / 100) : 0;
            buckets[idx].chats = num(r.chats);
          }
          if (openBucketIdx === -1) {
            return buckets;
          }
          // 今日尾部单桶：优先查 room_minute_stats，否则仅对今日单天查原表
          let filledToday = false;
          try {
            const mRow = await qGet(
              `SELECT COALESCE(SUM(chats), 0)::bigint AS chats,
                      COALESCE(SUM(revenue_fen), 0)::bigint AS revenue_fen,
                      COALESCE(SUM(exp_delta_fen), 0)::bigint AS exp_revenue_fen,
                      MAX(bucket_ts) AS max_bucket_ts
               FROM room_minute_stats
               WHERE room_id = ? AND bucket_ts >= ? AND bucket_ts < ?`,
              String(roomId), openStart, to
            );
            const maxBucket = num(mRow && mRow.max_bucket_ts);
            if (to - openStart <= 2 * 60 * 1000 || (maxBucket > 0 && maxBucket >= to - SLIDING_SNAPSHOT_MAX_AGE_MS)) {
              const giftFen = num(mRow && mRow.revenue_fen);
              const expFen = num(mRow && mRow.exp_revenue_fen);
              const useExp = expStart != null && openStart >= expStart && expFen > 0;
              const fen = useExp ? expFen : giftFen;
              buckets[openBucketIdx].revenue = fen > 0 ? round2(fen / 100) : 0;
              buckets[openBucketIdx].chats = num(mRow && mRow.chats);
              filledToday = true;
            }
          } catch {}
          if (filledToday) return buckets;
          // 仅对今日单桶回退原表（跳过 6–29 天历史扫描）
          const todayUseExp = expStart != null && openStart >= expStart;
          const todayGiftFrom = typeof attrLookbackFrom === 'function' ? attrLookbackFrom(openStart) : Math.max(0, openStart - 6000);
          const [todayChatRow, todayExpMap, todayPaid] = await Promise.all([
            qGet(
              `SELECT COUNT(*) AS c FROM chats WHERE room_id = ? AND ts >= ? AND ts < ? AND ${VERIFY_SQL_NOT}`,
              roomId, openStart, to
            ),
            todayUseExp ? computeExpRevenueMap(db, openStart, to) : Promise.resolve(new Map()),
            Array.isArray(preAttributed)
              ? Promise.resolve(null)
              : queryPaidGifts('room_id = ? AND ts >= ? AND ts < ?', roomId, todayGiftFrom, to),
          ]);
          let todayFen = 0;
          const expInfo = todayExpMap.get(String(roomId));
          if (todayUseExp && expInfo) {
            todayFen = num(expInfo.expRevenueFen);
          } else if (Array.isArray(preAttributed)) {
            for (const a of preAttributed) {
              if (a.outputFen > 0 && num(a.row.ts) >= openStart && num(a.row.ts) < to) todayFen += a.outputFen;
            }
          } else if (todayPaid && todayPaid.length) {
            const todayAttr = typeof attributeGiftsInWindow === 'function'
              ? attributeGiftsInWindow(todayPaid, openStart, to)
              : attributeGifts(todayPaid).filter((a) => {
                  const t = num(a.row.ts);
                  return t >= openStart && t < to;
                });
            for (const a of todayAttr) {
              if (a.outputFen > 0) todayFen += a.outputFen;
            }
          }
          buckets[openBucketIdx].revenue = todayFen > 0 ? round2(todayFen / 100) : 0;
          buckets[openBucketIdx].chats = num(todayChatRow && todayChatRow.c);
          return buckets;
        }
      } catch {}
    }
  }

  const bucketFen = new Array(buckets.length).fill(0);
  const expWindowFrom = expStart != null ? Math.max(from, expStart) : null;
  let usedExpBuckets = false;
  if (expWindowFrom != null && expWindowFrom < to) {
    const [expRows, anchor] = await Promise.all([
      qAll(
        'SELECT ts, exp FROM exp_samples WHERE room_id = ? AND ts >= ? AND ts < ? ORDER BY ts ASC, id ASC',
        roomId, expWindowFrom, to
      ),
      qGet(
        'SELECT exp FROM exp_samples WHERE room_id = ? AND ts < ? ORDER BY ts DESC, id DESC LIMIT 1',
        roomId, expWindowFrom
      ),
    ]);
    const anchorExp = anchor && num(anchor.exp) > 0 ? num(anchor.exp) : 0;
    let positiveCount = 0;
    for (const er of expRows) {
      if (num(er.exp) > 0) positiveCount++;
    }
    if (positiveCount >= 1 && (positiveCount + (anchorExp > 0 ? 1 : 0)) >= 2) {
      let prev = anchorExp > 0 ? anchorExp : null;
      for (const er of expRows) {
        const cur = num(er.exp);
        if (!(cur > 0)) continue;
        if (prev != null && cur > prev) {
          const i = Math.floor((num(er.ts) - start) / span);
          if (i >= 0 && i < buckets.length) bucketFen[i] += (cur - prev) * 10;
        }
        prev = cur;
      }
      usedExpBuckets = true;
    }
  }
  const giftCutoff = usedExpBuckets ? expWindowFrom : to;
  const reuseAttr = Array.isArray(preAttributed);
  const trendGiftFrom = typeof attrLookbackFrom === 'function' ? attrLookbackFrom(from) : Math.max(0, from - 6000);
  const [paidTrendGifts, chatTrend] = await Promise.all([
    (!reuseAttr && from < giftCutoff) ? queryPaidGifts('room_id = ? AND ts >= ? AND ts < ?', roomId, trendGiftFrom, giftCutoff) : Promise.resolve([]),
    qAll(
      `SELECT FLOOR((ts - ?)::double precision / ?)::integer AS b, COUNT(*) AS c
       FROM chats WHERE room_id = ? AND ts >= ? AND ts < ? AND ${VERIFY_SQL_NOT} GROUP BY b`,
      start, span, roomId, from, to
    ),
  ]);
  if (from < giftCutoff) {
    const attrTrend = reuseAttr
      ? preAttributed
      : (paidTrendGifts.length
          ? (typeof attributeGiftsInWindow === 'function'
              ? attributeGiftsInWindow(paidTrendGifts, from, giftCutoff)
              : attributeGifts(paidTrendGifts).filter((a) => {
                  const t = num(a.row.ts);
                  return t >= from && t < giftCutoff;
                }))
          : []);
    for (const a of attrTrend) {
      if (a.outputFen <= 0) continue;
      const ats = num(a.row.ts);
      if (reuseAttr && (ats < from || ats >= giftCutoff)) continue;
      const i = Math.floor((ats - start) / span);
      if (i >= 0 && i < buckets.length) bucketFen[i] += a.outputFen;
    }
  }
  for (let i = 0; i < buckets.length; i++) {
    if (bucketFen[i] > 0) buckets[i].revenue = round2(bucketFen[i] / 100);
  }
  for (const row of chatTrend) {
    const i = Number(row.b);
    if (i >= 0 && i < buckets.length) buckets[i].chats = num(row.c);
  }
  return buckets;
}

function activityLabelFor(attr, cat) {
  if (!attr) return '';
  if (attr.activityName) return String(attr.activityName);
  if (attr.activityId && cat && cat.activityById) {
    const def = cat.activityById.get(attr.activityId);
    if (def && def.name) return String(def.name);
  }
  return '';
}

async function queryPaidGifts(whereSql, ...params) {
  return qAll(
    `SELECT id, ts, room_id, uid, nick, avatar, item_id, item_name, count, amount_fen, pay_id
     FROM gifts WHERE ${whereSql} AND amount_fen > 0`,
    ...params
  );
}

async function computeRoomStats(roomId, from, to, prePaidRows = null, preAttributed = null) {
  if (!Array.isArray(prePaidRows) && !Array.isArray(preAttributed)) {
    const rollup = await loadClosedDayRollupRows(from, to, roomId);
    if (rollup && rollup.rows.length) {
      const r = rollup.rows[0];
      const giftFen = num(r.revenue_fen);
      const rawExpFen = num(r.exp_revenue_fen);
      const expFen = rawExpFen > 0 ? rawExpFen : null;
      const useExp = rollup.source === 'exp' && expFen != null;
      const primaryFen = r.primary_fen != null ? num(r.primary_fen) : (useExp ? expFen : giftFen);
      return {
        revenue: round2(primaryFen / 100),
        gift_revenue: round2(giftFen / 100),
        exp_revenue: expFen != null ? round2(expFen / 100) : null,
        revenue_source: rollup.source === 'hybrid' ? 'hybrid' : (useExp ? 'exp' : 'gift'),
        chats: num(r.chats),
        chat_users: num(r.chat_users),
        gift_users: num(r.gift_users),
        active_users: num(r.active_users),
        peak_online: num(r.peak_online),
        live_seconds: num(r.live_seconds),
        gift_count: num(r.gift_count),
      };
    }
  }
  const liveTo = Math.min(to, Date.now());
  const [chat, gift, paidRoomGifts, active, peak, live] = await Promise.all([
    qGet(
      `SELECT COUNT(*) AS c,
              COUNT(DISTINCT CASE WHEN uid IS NOT NULL AND uid <> '' THEN uid END) AS u
       FROM chats WHERE room_id = ? AND ts >= ? AND ts < ? AND ${VERIFY_SQL_NOT}`, roomId, from, to
    ),
    qGet(
      `SELECT COUNT(*) AS c,
              COUNT(DISTINCT CASE WHEN uid IS NOT NULL AND uid <> '' THEN uid END) AS u,
              COALESCE(SUM(amount_fen), 0) AS fen
       FROM gifts WHERE room_id = ? AND ts >= ? AND ts < ?`, roomId, from, to
    ),
    Array.isArray(prePaidRows) ? Promise.resolve(prePaidRows) : queryPaidGifts('room_id = ? AND ts >= ? AND ts < ?', roomId, attrLookbackFrom(from), to),
    qGet(
      `SELECT COUNT(*) AS u FROM (
         SELECT uid FROM chats WHERE room_id = ? AND ts >= ? AND ts < ? AND uid IS NOT NULL AND uid <> '' AND ${VERIFY_SQL_NOT}
         UNION
         SELECT uid FROM gifts WHERE room_id = ? AND ts >= ? AND ts < ? AND uid IS NOT NULL AND uid <> ''
       ) AS u_all`, roomId, from, to, roomId, from, to
    ),
    qGet(
      `SELECT COALESCE(MAX(online), 0) AS p FROM online_samples WHERE room_id = ? AND ts >= ? AND ts < ?`,
      roomId, from, to
    ),
    qGet(
      `SELECT COALESCE(SUM(GREATEST(0, LEAST(COALESCE(end_ts, ?), ?) - GREATEST(start_ts, ?))), 0) AS sec
       FROM live_sessions
       WHERE room_id = ? AND start_ts < ? AND (end_ts IS NULL OR end_ts > ?)`,
      liveTo, liveTo, from, roomId, liveTo, from
    ),
  ]);
  const revMaps = await buildRevenueMaps(from, to, paidRoomGifts, preAttributed);
  const rv = revMaps.resolveRoom(roomId);

  return {
    revenue: round2(rv.primaryFen / 100),
    gift_revenue: round2(rv.giftFen / 100),
    exp_revenue: rv.expFen != null ? round2(rv.expFen / 100) : null,
    revenue_source: rv.source,
    chats: num(chat && chat.c),
    chat_users: num(chat && chat.u),
    gift_users: num(gift && gift.u),
    active_users: num(active && active.u),
    peak_online: num(peak && peak.p),
    live_seconds: Math.max(0, Math.round(num(live && live.sec) / 1000)),
    gift_count: num(gift && gift.c),
  };
}

async function getUserProfileMap(uids) {
  const map = new Map();
  const clean = [...new Set(uids.filter((u) => u && String(u).trim() !== '').map(String))];
  if (!clean.length) return map;
  const placeholders = clean.map(() => '?').join(',');
  for (const r of await qAll(`SELECT uid, nick, avatar FROM users WHERE uid IN (${placeholders})`, ...clean)) {
    map.set(String(r.uid), {
      nick: String(r.nick ?? ''),
      avatar: normalizeAvatar(r.avatar),
    });
  }
  return map;
}

async function buildRoomDetail(roomId, range, opts) {
  const row = await qGet('SELECT * FROM rooms WHERE room_id = ?', roomId);
  if (!row) return null;
  const { from, to } = range;
  const now = range.closed || range.key === 'custom' ? Date.now() : to;
  const base = roomBase(row);
  const paidRoomGifts = await queryPaidGifts('room_id = ? AND ts >= ? AND ts < ?', roomId, attrLookbackFrom(from), to);
  const attributed = attributeGiftsInWindow(paidRoomGifts, from, to);
  const cat = loadLotteryCatalog();
  const kindById = new Map();
  const outByUid = new Map();
  for (const a of attributed) {
    kindById.set(num(a.row.id), { kind: a.kind, activity_name: activityLabelFor(a, cat) });
    const uid = String(a.row.uid ?? '').trim();
    if (!uid) continue;
    let st = outByUid.get(uid);
    if (!st) {
      st = { outputFen: 0, spendFen: 0 };
      outByUid.set(uid, st);
    }
    st.outputFen += a.outputFen;
    st.spendFen += a.spendFen;
  }

  const [baseStats, rawGifterCounts, rawTopChatters, rawRecentGifts, rawRecentChats, trend, startedAt, retentionDays] = await Promise.all([
    computeRoomStats(roomId, from, to, paidRoomGifts, attributed),
    qAll(
      `SELECT uid, MAX(NULLIF(nick, '')) AS nick, COALESCE(MAX(NULLIF(avatar, '')), '') AS avatar, COUNT(*) AS cnt
       FROM gifts WHERE room_id = ? AND ts >= ? AND ts < ? AND uid IS NOT NULL AND uid <> ''
       GROUP BY uid`,
      roomId, from, to
    ),
    qAll(
      `SELECT c.uid,
              COALESCE(NULLIF(u.nick, ''), MAX(NULLIF(c.nick, '')), '匿名') AS nick,
              COALESCE(NULLIF(u.avatar, ''), MAX(NULLIF(c.avatar, '')), '') AS avatar,
              COUNT(*) AS cnt
       FROM chats c
       LEFT JOIN users u ON u.uid = c.uid
       WHERE c.room_id = ? AND c.ts >= ? AND c.ts < ? AND c.uid IS NOT NULL AND c.uid <> '' AND ${VERIFY_SQL_C_NOT}
       GROUP BY c.uid, u.nick, u.avatar ORDER BY cnt DESC LIMIT 25`,
      roomId, from, to
    ),
    qAll(
      `SELECT g.id, g.ts, g.room_id, g.uid,
              COALESCE(NULLIF(u.nick, ''), NULLIF(g.nick, ''), '匿名') AS nick,
              COALESCE(NULLIF(u.avatar, ''), g.avatar, '') AS avatar,
              g.item_id, g.item_name, g.count, g.amount_fen, g.pay_id
       FROM gifts g
       LEFT JOIN users u ON u.uid = g.uid
       WHERE g.room_id = ? AND g.ts >= ? AND g.ts < ?
       ORDER BY g.ts DESC, g.id DESC LIMIT 40`,
      roomId, from, to
    ),
    qAll(
      `SELECT c.id, c.ts, c.uid,
              COALESCE(NULLIF(u.nick, ''), NULLIF(c.nick, ''), '匿名') AS nick,
              COALESCE(NULLIF(u.avatar, ''), c.avatar, '') AS avatar,
              c.content
       FROM chats c
       LEFT JOIN users u ON u.uid = c.uid
       WHERE c.room_id = ? AND c.ts >= ? AND c.ts < ? AND ${VERIFY_SQL_C_NOT}
       ORDER BY c.ts DESC, c.id DESC LIMIT 65`,
      roomId, from, to
    ),
    buildTrend(roomId, range, attributed),
    getCollectionStartedAt(),
    getRetentionDays(),
  ]);

  const mergedPaidForRecent = mergePaidGiftsForAttribution(paidRoomGifts, rawRecentGifts, roomId);
  if (mergedPaidForRecent.length > paidRoomGifts.length) {
    const recentAttributed = attributeGiftsInWindow(mergedPaidForRecent, from, to);
    for (const a of recentAttributed) {
      kindById.set(num(a.row.id), { kind: a.kind, activity_name: activityLabelFor(a, cat) });
    }
  }

  const stats = { ...baseStats, online_now: base.online_now };
  // 原始聚合不剔除 hiddenUids，由 projectRoomDetail 按 viewer 实时过滤并投影
  const allGifters = rawGifterCounts.map((r) => {
    const uid = String(r.uid ?? '');
    const st = outByUid.get(uid) || { outputFen: 0, spendFen: 0 };
    return {
      uid,
      nick: String(r.nick ?? '') || '匿名',
      avatar: normalizeAvatar(r.avatar),
      outputFen: st.outputFen,
      spendFen: st.spendFen,
      count: num(r.cnt),
    };
  });
  const sortedGifters = allGifters
    .slice()
    .sort((a, b) => (b.outputFen - a.outputFen) || (b.count - a.count) || (b.spendFen - a.spendFen))
    .slice(0, 30);
  const sortedGiftersByCount = allGifters
    .slice()
    .sort((a, b) => (b.count - a.count) || (a.uid < b.uid ? -1 : (a.uid > b.uid ? 1 : 0)))
    .slice(0, 30);
  const topProfMap = await getUserProfileMap([
    ...sortedGifters.map((x) => x.uid),
    ...sortedGiftersByCount.map((x) => x.uid),
  ]);
  const mapGifter = (r) => {
    const p = topProfMap.get(r.uid);
    return {
      uid: r.uid,
      nick: (p && p.nick) || r.nick || '匿名',
      avatar: (p && p.avatar) || r.avatar,
      amount: round2(r.outputFen / 100),
      spend: round2(r.spendFen / 100),
      count: r.count,
    };
  };
  const top_gifters = sortedGifters.map(mapGifter);
  const top_gifters_by_count = sortedGiftersByCount.map(mapGifter);

  const top_chatters = rawTopChatters.map((r) => ({
    uid: String(r.uid ?? ''),
    nick: String(r.nick ?? '') || '匿名',
    avatar: normalizeAvatar(r.avatar),
    count: num(r.cnt),
  }));

  const recent_gifts = rawRecentGifts.map((r) => {
    const gid = num(r.id);
    const meta = num(r.amount_fen) > 0 ? kindById.get(gid) : null;
    return {
      id: gid,
      ts: num(r.ts),
      uid: String(r.uid ?? ''),
      nick: String(r.nick ?? '') || '匿名',
      avatar: normalizeAvatar(r.avatar),
      item_name: String(r.item_name ?? ''),
      count: num(r.count),
      amount: round2(num(r.amount_fen) / 100),
      kind: num(r.amount_fen) > 0 ? ((meta && meta.kind) || 'direct') : 'free',
      activity_name: (meta && meta.activity_name) || '',
    };
  });

  const recent_chats = rawRecentChats.map((r) => ({
    id: num(r.id),
    ts: num(r.ts),
    uid: String(r.uid ?? ''),
    nick: String(r.nick ?? '') || '匿名',
    avatar: normalizeAvatar(r.avatar),
    content: String(r.content ?? ''),
  }));

  const out = {
    room: base,
    range: { key: range.key, from: range.from, to: range.to, label: range.label },
    collection_started_at: startedAt,
    retention_days: retentionDays,
    generated_at: now,
    stats,
    trend,
    top_gifters,
    top_gifters_by_count,
    top_chatters,
    recent_gifts,
    recent_chats,
  };

  if (opts && opts.compare) {
    const pr = prevRange(range);
    const prevStats = await computeRoomStats(roomId, pr.from, pr.to);
    const prev = {
      revenue: prevStats.revenue,
      chats: prevStats.chats,
      chat_users: prevStats.chat_users,
      gift_users: prevStats.gift_users,
      active_users: prevStats.active_users,
    };
    out.prev = prev;
    out.growth = {
      revenue: growthPct(stats.revenue, prev.revenue),
      chats: growthPct(stats.chats, prev.chats),
      gift_users: growthPct(stats.gift_users, prev.gift_users),
      active_users: growthPct(stats.active_users, prev.active_users),
    };
  }

  return out;
}

// ---------- 用户搜索与明细 ----------
function escapeLike(s) {
  return String(s).replace(/[\\%_]/g, (c) => '\\' + c);
}

async function roomNickMap() {
  const map = new Map();
  for (const r of await getRooms()) map.set(String(r.room_id), String(r.nick ?? ''));
  return map;
}

async function getLatestUserProfile(uid, from, to, roomId) {
  const u = await qGet('SELECT nick, avatar FROM users WHERE uid = ?', uid);
  if (u && (u.nick || u.avatar)) {
    return { nick: String(u.nick || '匿名'), avatar: normalizeAvatar(u.avatar) };
  }
  const roomSql = roomId ? ' AND room_id = ?' : '';
  const params = roomId ? [uid, from, to, roomId] : [uid, from, to];
  const [c, g] = await Promise.all([
    qGet(`SELECT ts, nick, avatar FROM chats WHERE uid = ? AND ts >= ? AND ts < ?${roomSql} ORDER BY id DESC LIMIT 1`, ...params),
    qGet(`SELECT ts, nick, avatar FROM gifts WHERE uid = ? AND ts >= ? AND ts < ?${roomSql} ORDER BY id DESC LIMIT 1`, ...params),
  ]);
  const pick = (c && g) ? (num(c.ts) >= num(g.ts) ? c : g) : (c || g);
  return {
    nick: String((pick && pick.nick) || '匿名'),
    avatar: normalizeAvatar(pick && pick.avatar),
  };
}

async function searchUsers(range, rawQ, roomId = null, vctx = null) {
  const isSuperAdmin = Boolean(vctx && vctx.isSuperAdmin);
  const rangeOut = { key: range.key, from: range.from, to: range.to, label: range.label };
  const q = Array.from(String(rawQ == null ? '' : rawQ).trim()).slice(0, 30).join('');
  if (!q) return { range: rangeOut, room_id: roomId || null, users: [], has_history_matches: false, opt_in_only: !isSuperAdmin };

  let allowedUids = null;
  if (!isSuperAdmin) {
    const allowedSet = new Set();
    if (vctx && vctx.publicNamedProfileUids) {
      for (const u of vctx.publicNamedProfileUids) allowedSet.add(String(u));
    }
    if (vctx && vctx.selfHuyaUid) allowedSet.add(String(vctx.selfHuyaUid));
    allowedUids = [...allowedSet];
    if (!allowedUids.length) {
      return { range: rangeOut, room_id: roomId || null, users: [], has_history_matches: false, opt_in_only: true };
    }
  }

  const { from, to } = range;
  const pattern = `%${escapeLike(q)}%`;
  const [nickMap, rawCandidates, hiddenUids] = await Promise.all([
    roomNickMap(),
    isSuperAdmin
      ? qAll(
          `SELECT uid, nick, avatar, last_seen
           FROM users
           WHERE uid = ? OR nick ILIKE ?
           ORDER BY (CASE WHEN uid = ? THEN 0 ELSE 1 END), last_seen DESC
           LIMIT 160`,
          q, pattern, q
        )
      : qAll(
          `SELECT uid, nick, avatar, last_seen
           FROM users
           WHERE uid = ANY(?::text[]) AND (uid = ? OR nick ILIKE ?)
           ORDER BY (CASE WHEN uid = ? THEN 0 ELSE 1 END), last_seen DESC
           LIMIT 160`,
          allowedUids, q, pattern, q
        ),
    vctx && vctx.hiddenUids ? Promise.resolve(vctx.hiddenUids) : getHiddenUidSet(),
  ]);
  const selfUid = String((vctx && vctx.selfHuyaUid) || '').trim();
  const candidates = (!isSuperAdmin && hiddenUids.size)
    ? rawCandidates.filter((c) => {
        const uid = String(c.uid);
        return (selfUid && uid === selfUid) || !hiddenUids.has(uid);
      })
    : rawCandidates;
  if (!candidates.length) {
    return { range: rangeOut, room_id: roomId || null, users: [], has_history_matches: false, opt_in_only: !isSuperAdmin };
  }
  const uids = candidates.map((c) => String(c.uid));
  const candMap = new Map(candidates.map((c) => [String(c.uid), c]));
  const ph = uids.map(() => '?').join(',');
  const roomSql = roomId ? ' AND room_id = ?' : '';
  const extraRoom = roomId ? [roomId] : [];
  const canSeeRevenue = Boolean(isSuperAdmin || (vctx && vctx.canSeeRevenue));

  const [chatRows, giftRows, paidSearchGifts] = await Promise.all([
    qAll(
      `SELECT uid, COUNT(*) AS cnt FROM chats
       WHERE uid IN (${ph}) AND ts >= ? AND ts < ?${roomSql} AND ${VERIFY_SQL_NOT}
       GROUP BY uid`,
      ...uids, from, to, ...extraRoom
    ),
    qAll(
      `SELECT uid, COUNT(*) AS cnt FROM gifts
       WHERE uid IN (${ph}) AND ts >= ? AND ts < ?${roomSql}
       GROUP BY uid`,
      ...uids, from, to, ...extraRoom
    ),
    canSeeRevenue
      ? queryPaidGifts(`uid IN (${ph}) AND ts >= ? AND ts < ?${roomSql}`, ...uids, attrLookbackFrom(from), to, ...extraRoom)
      : Promise.resolve([]),
  ]);
  const attrSearch = canSeeRevenue ? attributeGiftsInWindow(paidSearchGifts, from, to) : [];
  const outFenByUid = new Map();
  for (const a of attrSearch) {
    const u = String(a.row.uid ?? '');
    if (u) outFenByUid.set(u, (outFenByUid.get(u) || 0) + a.outputFen);
  }

  const chatMap = new Map(chatRows.map((r) => [String(r.uid), num(r.cnt)]));
  const giftMap = new Map(giftRows.map((r) => {
    const u = String(r.uid);
    return [u, { cnt: num(r.cnt), fen: outFenByUid.get(u) || 0 }];
  }));

  const matchedInRange = uids
    .map((uid) => {
      const cc = chatMap.get(uid) || 0;
      const g = giftMap.get(uid) || { cnt: 0, fen: 0 };
      return { uid, chat_count: cc, gift_count: g.cnt, fen: g.fen };
    })
    .filter((x) => x.chat_count > 0 || x.gift_count > 0)
    .sort((a, b) => (canSeeRevenue ? (b.fen - a.fen) : 0) || (b.chat_count - a.chat_count) || (b.gift_count - a.gift_count))
    .slice(0, 30);

  if (!matchedInRange.length) {
    if (!isSuperAdmin) {
      return {
        range: rangeOut,
        room_id: roomId || null,
        users: [],
        has_history_matches: false,
        opt_in_only: true,
      };
    }
    return {
      range: rangeOut,
      room_id: roomId || null,
      users: [],
      has_history_matches: range.key !== 'all' && candidates.length > 0,
      history_match_count: candidates.length,
      opt_in_only: false,
    };
  }

  const topUids = matchedInRange.map((x) => x.uid);
  const topPh = topUids.map(() => '?').join(',');
  const userRoomsMap = new Map();
  for (const r of await qAll(
    `SELECT DISTINCT uid, room_id FROM (
       SELECT uid, room_id FROM chats WHERE uid IN (${topPh}) AND ts >= ? AND ts < ?${roomSql} AND ${VERIFY_SQL_NOT}
       UNION
       SELECT uid, room_id FROM gifts WHERE uid IN (${topPh}) AND ts >= ? AND ts < ?${roomSql}
     ) AS ur ORDER BY room_id`,
    ...topUids, from, to, ...extraRoom,
    ...topUids, from, to, ...extraRoom
  )) {
    const uid = String(r.uid);
    if (!userRoomsMap.has(uid)) userRoomsMap.set(uid, []);
    userRoomsMap.get(uid).push({
      room_id: String(r.room_id),
      nick: nickMap.get(String(r.room_id)) || '',
    });
  }

  const users = matchedInRange.map((x) => {
    const c = candMap.get(x.uid);
    return {
      uid: x.uid,
      nick: (c && c.nick) || '匿名',
      cosmetics:visibleCosmetics(x.uid,vctx),
      avatar: normalizeAvatar(c && c.avatar),
      amount: canSeeRevenue ? round2(x.fen / 100) : null,
      gift_count: x.gift_count,
      chat_count: x.chat_count,
      last_seen: num(c && c.last_seen),
      rooms: userRoomsMap.get(x.uid) || [],
      clickable: true,
    };
  });

  return { range: rangeOut, room_id: roomId || null, users, has_history_matches: false, opt_in_only: !isSuperAdmin };
}

async function buildUserDetail(uid, range, opts = {}) {
  const id = String(uid ?? '').trim();
  if (!id) return null;
  const vctx = opts.vctx || null;
  const isSuperAdmin = Boolean(vctx && vctx.isSuperAdmin);
  const isSelf = Boolean(vctx && vctx.selfHuyaUid && vctx.selfHuyaUid === id);
  const memberPref = (vctx && vctx.memberPrivacyMap && vctx.memberPrivacyMap.get(id)) || null;
  const hiddenUids = (vctx && vctx.hiddenUids) ? vctx.hiddenUids : await getHiddenUidSet();
  if (!isSuperAdmin && !isSelf && hiddenUids.has(id)) return null;
  const allowEmptyFallback = Boolean(memberPref || isSelf);
  const { from, to } = range;
  const roomId = opts.roomId || null;
  const chatLimit = clampInt(opts.chatLimit, 50, 1, 200);
  const giftLimit = clampInt(opts.giftLimit, 30, 1, 100);
  let chatBeforeId = parsePositiveInt(opts.chatBeforeId);
  let chatBeforeTs = parsePositiveInt(opts.chatBeforeTs);
  if (!chatBeforeId && typeof opts.chatBeforeId === 'string' && opts.chatBeforeId.includes(':')) {
    const [tsPart, idPart] = opts.chatBeforeId.split(':');
    chatBeforeTs = parsePositiveInt(tsPart);
    chatBeforeId = parsePositiveInt(idPart);
  }
  const giftBeforeId = parsePositiveInt(opts.giftBeforeId);
  const chatQ = Array.from(String(opts.chatQ == null ? '' : opts.chatQ).trim()).slice(0, 40).join('');

  const roomSql = roomId ? ' AND room_id = ?' : '';
  const baseParams = roomId ? [id, from, to, roomId] : [id, from, to];
  const [chatAgg, giftAgg, prof, userKnownRow] = await Promise.all([
    qGet(`SELECT COUNT(*) AS c FROM chats WHERE uid = ? AND ts >= ? AND ts < ?${roomSql} AND ${VERIFY_SQL_NOT}`, ...baseParams),
    qGet(`SELECT COUNT(*) AS c FROM gifts WHERE uid = ? AND ts >= ? AND ts < ?${roomSql}`, ...baseParams),
    getLatestUserProfile(id, from, to, roomId),
    qGet('SELECT 1 AS ok FROM users WHERE uid = ?', id),
  ]);
  const chatCount = num(chatAgg && chatAgg.c);
  const giftCount = num(giftAgg && giftAgg.c);
  const userKnown = !!userKnownRow;
  if (chatCount === 0 && giftCount === 0 && !userKnown && !allowEmptyFallback) return null;

  const finalNick = (prof.nick && prof.nick !== '匿名')
    ? prof.nick
    : ((memberPref && memberPref.huya_nick) || (isSelf && vctx.member && vctx.member.huya_nick) || prof.nick || '虎牙水友');
  const finalAvatar = prof.avatar
    || normalizeAvatar(memberPref && memberPref.huya_avatar)
    || normalizeAvatar(isSelf && vctx.member && vctx.member.huya_avatar)
    || '';

  const giftParams = [...baseParams];
  let giftCursorSql = '';
  if (giftBeforeId) {
    giftCursorSql = ' AND id < ?';
    giftParams.push(giftBeforeId);
  }
  giftParams.push(giftLimit + 1);

  const chatParams = [...baseParams];
  let chatExtraSql = ` AND ${VERIFY_SQL_NOT}`;
  if (chatBeforeId) {
    let cursorTs = chatBeforeTs;
    if (!cursorTs) {
      const cRow = await qGet('SELECT ts FROM chats WHERE id = ?', chatBeforeId);
      if (cRow && num(cRow.ts) > 0) cursorTs = num(cRow.ts);
    }
    if (cursorTs) {
      chatExtraSql += ' AND ts <= ? AND (ts, id) < (?, ?)';
      chatParams.push(cursorTs, cursorTs, chatBeforeId);
    } else {
      chatExtraSql += ' AND id < ?';
      chatParams.push(chatBeforeId);
    }
  }
  if (chatQ) {
    chatExtraSql += ' AND content ILIKE ?';
    chatParams.push(`%${escapeLike(chatQ)}%`);
  }
  chatParams.push(chatLimit + 1);

  const [userPaidGifts, roomRowsAllRaw, rawGifts, rawChats, breakChatRows, breakGiftRows] = await Promise.all([
    queryPaidGifts('uid = ? AND ts >= ? AND ts < ?', id, attrLookbackFrom(from), to),
    getRooms(),
    qAll(
      `SELECT id, ts, room_id, item_name, count, amount_fen FROM gifts
       WHERE uid = ? AND ts >= ? AND ts < ?${roomSql}${giftCursorSql}
       ORDER BY id DESC LIMIT ?`, ...giftParams
    ),
    qAll(
      `SELECT id, ts, room_id, content FROM chats
       WHERE uid = ? AND ts >= ? AND ts < ?${roomSql}${chatExtraSql}
       ORDER BY ts DESC, id DESC LIMIT ?`, ...chatParams
    ),
    qAll(`SELECT room_id, COUNT(*) AS cnt FROM chats WHERE uid = ? AND ts >= ? AND ts < ? AND ${VERIFY_SQL_NOT} GROUP BY room_id`, id, from, to),
    qAll('SELECT room_id, COUNT(*) AS cnt FROM gifts WHERE uid = ? AND ts >= ? AND ts < ? GROUP BY room_id', id, from, to),
  ]);

  const userAttributed = attributeGiftsInWindow(userPaidGifts, from, to);
  const cat = loadLotteryCatalog();
  const kindById = new Map();
  const roomOutputFenMap = new Map();
  const roomSpendFenMap = new Map();
  let scopedOutputFen = 0;
  let scopedSpendFen = 0;
  let uniOutputFen = 0;
  for (const a of userAttributed) {
    const rid = String(a.row.room_id ?? '');
    kindById.set(num(a.row.id), { kind: a.kind, activity_name: activityLabelFor(a, cat) });
    uniOutputFen += a.outputFen;
    roomOutputFenMap.set(rid, (roomOutputFenMap.get(rid) || 0) + a.outputFen);
    roomSpendFenMap.set(rid, (roomSpendFenMap.get(rid) || 0) + a.spendFen);
    if (!roomId || rid === String(roomId)) {
      scopedOutputFen += a.outputFen;
      scopedSpendFen += a.spendFen;
    }
  }

  const roomRowsAll = roomRowsAllRaw.map(roomBase);
  const nickMap = new Map(roomRowsAll.map((r) => [String(r.room_id), String(r.nick ?? '')]));
  const roomInfoMap = new Map(roomRowsAll.map((r) => [String(r.room_id), r]));

  const hasMoreGifts = rawGifts.length > giftLimit;
  const slicedGifts = hasMoreGifts ? rawGifts.slice(0, giftLimit) : rawGifts;
  const gifts = slicedGifts.map((r) => {
    const gid = num(r.id);
    const isPaid = num(r.amount_fen) > 0;
    const meta = isPaid ? kindById.get(gid) : null;
    return {
      id: gid,
      ts: num(r.ts),
      room_id: String(r.room_id ?? ''),
      room_nick: nickMap.get(String(r.room_id ?? '')) || '',
      item_name: String(r.item_name ?? ''),
      count: num(r.count),
      amount: round2(num(r.amount_fen) / 100),
      kind: isPaid ? ((meta && meta.kind) || 'direct') : 'free',
      activity_name: (meta && meta.activity_name) || '',
    };
  });

  const hasMoreChats = rawChats.length > chatLimit;
  const slicedChats = hasMoreChats ? rawChats.slice(0, chatLimit) : rawChats;
  const chats = slicedChats.map((r) => ({
    id: num(r.id),
    ts: num(r.ts),
    room_id: String(r.room_id ?? ''),
    room_nick: nickMap.get(String(r.room_id ?? '')) || '',
    content: String(r.content ?? ''),
  }));

  const breakMap = new Map();
  let uniChats = 0;
  let uniGifts = 0;
  const uniFen = uniOutputFen;
  for (const r of breakChatRows) {
    const rid = String(r.room_id);
    const c = num(r.cnt);
    uniChats += c;
    breakMap.set(rid, { room_id: rid, chats: c, gifts: 0, fen: roomOutputFenMap.get(rid) || 0, spendFen: roomSpendFenMap.get(rid) || 0 });
  }
  for (const r of breakGiftRows) {
    const rid = String(r.room_id);
    const gc = num(r.cnt);
    uniGifts += gc;
    const prev = breakMap.get(rid) || { room_id: rid, chats: 0, gifts: 0, fen: 0, spendFen: 0 };
    prev.gifts = gc;
    prev.fen = roomOutputFenMap.get(rid) || 0;
    prev.spendFen = roomSpendFenMap.get(rid) || 0;
    breakMap.set(rid, prev);
  }

  const roomBreakdown = [...breakMap.values()]
    .map((x) => {
      const info = roomInfoMap.get(x.room_id);
      const chatPct = uniChats > 0 ? round1((x.chats / uniChats) * 100) : 0;
      const amountPct = uniFen > 0 ? round1((x.fen / uniFen) * 100) : 0;
      const sharePct = uniChats > 0 ? chatPct : amountPct;
      return {
        room_id: x.room_id,
        nick: (info && info.nick) || nickMap.get(x.room_id) || x.room_id,
        group: (info && info.group) || 'niuniu',
        group_label: (info && info.group_label) || '牛牛传媒',
        chats: x.chats,
        gifts: x.gifts,
        amount: round2(x.fen / 100),
        spend: round2(x.spendFen / 100),
        chat_pct: chatPct,
        amount_pct: amountPct,
        share_pct: sharePct,
      };
    })
    .sort((a, b) => (b.chats - a.chats) || (b.amount - a.amount));

  const activeRooms = roomBreakdown.map((r) => ({ room_id: r.room_id, nick: r.nick }));

  // 确定性趣味成分标签（最多 3 枚，按稀缺度/趣味优先级排序）
  const tags = [];
  const activeRoomIds = new Set(roomBreakdown.map((r) => r.room_id));
  const hasBossBehind = roomBreakdown.some((r) => r.group === 'boss_behind');
  const hasNiuniu = roomBreakdown.some((r) => r.group === 'niuniu');
  const topChatRoom = roomBreakdown.reduce((best, r) => (!best || r.chats > best.chats ? r : best), null);
  const topRoomChatPct = topChatRoom && uniChats > 0 ? (topChatRoom.chats / uniChats) * 100 : 0;

  if (uniFen >= 10000 && uniChats <= 3) {
    tags.push({ id: 'silent_whale', label: '沉默神豪', desc: `送礼 ¥${round2(uniFen / 100)} 且弹幕 ≤ 3 条`, tone: 'hot' });
  }
  if (activeRoomIds.has('10188') && activeRoomIds.has('116864')) {
    tags.push({ id: 'dual_boss', label: '蛋苏双修', desc: '同时活跃于 DANK1NG 与 Karsamzing苏弟 直播间', tone: 'boss' });
  }
  if (roomBreakdown.length >= 4) {
    tags.push({ id: 'patrol', label: '牛牛巡逻员', desc: `活跃于 ${roomBreakdown.length} 个牛牛宇宙直播间`, tone: 'ok' });
  }
  if (roomBreakdown.length >= 2 && hasBossBehind && hasNiuniu) {
    tags.push({ id: 'cross_faction', label: '两头拱火', desc: '同时在黑心大老板与牛牛传媒直播间串门', tone: 'warn' });
  }
  if (topRoomChatPct >= 90 && uniChats >= 5) {
    tags.push({ id: 'loyalist', label: '死忠纯血', desc: `${topChatRoom.nick} 弹幕占比 ${round1(topRoomChatPct)}%`, tone: 'ink' });
  }
  if (uniChats >= 30 && uniFen === 0) {
    tags.push({ id: 'chatter_dps', label: '弹幕输出手', desc: `输出 ${uniChats} 条弹幕的纯爱战神`, tone: 'muted' });
  }
  const finalTags = tags.slice(0, 3);

  return {
    uid: id,
    nick: finalNick,
    cosmetics: visibleCosmetics(id,vctx),
    avatar: finalAvatar,
    room_id: roomId,
    range: { key: range.key, from: range.from, to: range.to, label: range.label },
    chat_q: chatQ,
    stats: {
      amount: round2(scopedOutputFen / 100),
      spend: round2(scopedSpendFen / 100),
      gift_count: giftCount,
      chat_count: chatCount,
    },
    universe_stats: {
      total_chats: uniChats,
      total_gifts: uniGifts,
      total_amount: round2(uniFen / 100),
      active_rooms: roomBreakdown.length,
    },
    rooms: activeRooms,
    room_breakdown: roomBreakdown,
    tags: finalTags,
    gifts,
    has_more_gifts: hasMoreGifts,
    next_gift_before: slicedGifts.length ? num(slicedGifts[slicedGifts.length - 1].id) : null,
    chats,
    has_more_chats: hasMoreChats,
    next_chat_before: slicedChats.length ? num(slicedChats[slicedChats.length - 1].id) : null,
    next_chat_before_ts: slicedChats.length ? num(slicedChats[slicedChats.length - 1].ts) : null,
  };
}

// ---------- 弹幕正文检索（PostgreSQL pg_trgm GIN 索引 + 短词安全扫描） ----------
async function searchChats(range, rawQ, opts = {}) {
  const vctx = opts.vctx || null;
  const isSuperAdmin = Boolean(vctx && vctx.isSuperAdmin);
  const q = Array.from(String(rawQ == null ? '' : rawQ).trim()).slice(0, 40).join('');
  const roomId = opts.roomId || null;
  const limit = clampInt(opts.limit, 50, 1, 100);
  const beforeId = parsePositiveInt(opts.beforeId);
  const rangeOut = { key: range.key, from: range.from, to: range.to, label: range.label };
  if (!q) {
    return { range: rangeOut, room_id: roomId, q: '', engine: 'none', items: [], has_more: false, next_before_id: null, opt_in_only: !isSuperAdmin };
  }

  let allowedUids = null;
  if (!isSuperAdmin) {
    const allowedSet = new Set();
    if (vctx && vctx.publicNamedProfileUids) {
      for (const u of vctx.publicNamedProfileUids) allowedSet.add(String(u));
    }
    if (vctx && vctx.selfHuyaUid) allowedSet.add(String(vctx.selfHuyaUid));
    allowedUids = [...allowedSet];
    if (!allowedUids.length) {
      return { range: rangeOut, room_id: roomId, q, engine: 'none', items: [], has_more: false, next_before_id: null, opt_in_only: true };
    }
  }

  const { from, to } = range;
  const nickMap = await roomNickMap();
  const charLen = Array.from(q).length;
  const useTrgm = charLen >= 3;
  const pattern = `%${escapeLike(q)}%`;

  let rawRows = [];
  let engine = 'scan';

  if (useTrgm) {
    engine = 'pg_trgm';
    const params = [pattern, from, to];
    let whereExtra = ` AND ${VERIFY_SQL_C_NOT}`;
    if (allowedUids) {
      whereExtra += ' AND c.uid = ANY(?::text[])';
      params.push(allowedUids);
    }
    if (roomId) {
      whereExtra += ' AND c.room_id = ?';
      params.push(roomId);
    }
    if (beforeId) {
      whereExtra += ' AND c.id < ?';
      params.push(beforeId);
    }
    params.push(limit + 1);
    rawRows = await qAll(
      `SELECT c.id, c.ts, c.room_id, c.uid,
              COALESCE(NULLIF(u.nick, ''), NULLIF(c.nick, ''), '匿名') AS nick,
              COALESCE(NULLIF(u.avatar, ''), c.avatar, '') AS avatar,
              c.content
       FROM chats c
       LEFT JOIN users u ON u.uid = c.uid
       WHERE c.content ILIKE ? AND c.ts >= ? AND c.ts < ?${whereExtra}
       ORDER BY c.id DESC
       LIMIT ?`,
      ...params
    );
  } else {
    engine = 'scan';
    const params = [];
    let roomCond = '';
    if (roomId) {
      roomCond = 'room_id = ? AND ';
      params.push(roomId);
    }
    params.push(from, to);
    let cursorCond = ` AND ${VERIFY_SQL_NOT}`;
    if (allowedUids) {
      cursorCond += ' AND uid = ANY(?::text[])';
      params.push(allowedUids);
    }
    if (beforeId) {
      cursorCond += ' AND id < ?';
      params.push(beforeId);
    }
    params.push(pattern, limit + 1);
    rawRows = await qAll(
      `WITH window_chats AS (
         SELECT id, ts, room_id, uid, nick, avatar, content
         FROM chats
         WHERE ${roomCond}ts >= ? AND ts < ?${cursorCond}
         ORDER BY ts DESC, id DESC
         LIMIT 150000
       )
       SELECT c.id, c.ts, c.room_id, c.uid,
              COALESCE(NULLIF(u.nick, ''), NULLIF(c.nick, ''), '匿名') AS nick,
              COALESCE(NULLIF(u.avatar, ''), c.avatar, '') AS avatar,
              c.content
       FROM window_chats c
       LEFT JOIN users u ON u.uid = c.uid
       WHERE c.content ILIKE ?
       ORDER BY c.id DESC
       LIMIT ?`,
      ...params
    );
  }

  const hiddenUids = (vctx && vctx.hiddenUids) ? vctx.hiddenUids : await getHiddenUidSet();
  const selfUid = String((vctx && vctx.selfHuyaUid) || '').trim();
  const visibleRows = (!isSuperAdmin && hiddenUids.size)
    ? rawRows.filter((r) => {
        const uid = String(r.uid ?? '');
        return (selfUid && uid === selfUid) || !hiddenUids.has(uid);
      })
    : rawRows;
  const hasMore = visibleRows.length > limit;
  const sliced = hasMore ? visibleRows.slice(0, limit) : visibleRows;
  const items = sliced.map((r) => {
    const auth = vctx
      ? projectStreamAuthor(String(r.uid ?? ''), String(r.nick ?? '') || '匿名', normalizeAvatar(r.avatar), vctx)
      : { uid: null, nick: '神秘水友', avatar: '', verified: false, anonymous: true, clickable: false, is_self: false };
    return {
      id: num(r.id),
      ts: num(r.ts),
      room_id: String(r.room_id ?? ''),
      room_nick: nickMap.get(String(r.room_id ?? '')) || '',
      ...auth,
      content: String(r.content ?? ''),
    };
  });

  return {
    range: rangeOut,
    room_id: roomId,
    q,
    engine,
    items,
    has_more: hasMore,
    next_before_id: sliced.length ? num(sliced[sliced.length - 1].id) : null,
    opt_in_only: !isSuperAdmin,
  };
}

// ---------- 全宇宙 / 按阵营大哥总榜 ----------
async function buildGroupGifters(range, groupFilter, limitRaw) {
  const limit = clampInt(limitRaw, 30, 1, 100);
  const group = String(groupFilter || 'all').trim() || 'all';
  const allRooms = (await getRooms()).map(roomBase);
  const targetRooms = allRooms.filter((r) => matchGroupFilter(r.group, group));
  const rangeOut = { key: range.key, from: range.from, to: range.to, label: range.label };
  if (!targetRooms.length) {
    return { range: rangeOut, group, total_revenue: 0, gifters: [] };
  }

  const roomIds = targetRooms.map((r) => String(r.room_id));
  const nickMap = new Map(allRooms.map((r) => [String(r.room_id), String(r.nick || r.room_id)]));
  const ph = roomIds.map(() => '?').join(',');
  const { from, to } = range;

  const [paidRows, hiddenUids] = await Promise.all([
    queryPaidGifts(`room_id IN (${ph}) AND ts >= ? AND ts < ?`, ...roomIds, attrLookbackFrom(from), to),
    getHiddenUidSet(),
  ]);
  const attributed = attributeGiftsInWindow(paidRows, from, to);
  let totalOutputFen = 0;
  const byUid = new Map();
  for (const a of attributed) {
    totalOutputFen += a.outputFen;
    const uid = String(a.row.uid ?? '').trim();
    if (!uid || hiddenUids.has(uid)) continue;
    let st = byUid.get(uid);
    if (!st) {
      st = {
        uid,
        nick: '',
        avatar: '',
        outputFen: 0,
        spendFen: 0,
        paidCnt: 0,
        byRoom: new Map(),
      };
      byUid.set(uid, st);
    }
    if (!st.nick && a.row.nick) st.nick = String(a.row.nick);
    if (!st.avatar && a.row.avatar) st.avatar = normalizeAvatar(a.row.avatar);
    st.outputFen += a.outputFen;
    st.spendFen += a.spendFen;
    st.paidCnt += 1;
    const rid = String(a.row.room_id ?? '');
    if (rid && a.outputFen > 0) {
      st.byRoom.set(rid, (st.byRoom.get(rid) || 0) + a.outputFen);
    }
  }

  const ranked = [...byUid.values()]
    .filter((x) => x.outputFen > 0)
    .sort((a, b) => (b.outputFen - a.outputFen) || (b.paidCnt - a.paidCnt))
    .slice(0, limit);

  if (ranked.length < limit) {
    const have = new Set(ranked.map((x) => x.uid));
    const freeRows = await qAll(
      `SELECT uid, MAX(NULLIF(nick, '')) AS nick, COALESCE(MAX(NULLIF(avatar, '')), '') AS avatar, COUNT(*) AS cnt
       FROM gifts
       WHERE room_id IN (${ph}) AND ts >= ? AND ts < ? AND uid IS NOT NULL AND uid <> ''
       GROUP BY uid ORDER BY cnt DESC LIMIT ?`,
      ...roomIds, from, to, limit + have.size + hiddenUids.size
    );
    for (const fr of freeRows) {
      if (ranked.length >= limit) break;
      const uid = String(fr.uid ?? '').trim();
      if (!uid || have.has(uid) || hiddenUids.has(uid)) continue;
      have.add(uid);
      ranked.push({
        uid,
        nick: String(fr.nick ?? '') || '匿名',
        avatar: normalizeAvatar(fr.avatar),
        outputFen: 0,
        spendFen: (byUid.get(uid) && byUid.get(uid).spendFen) || 0,
        paidCnt: 0,
        byRoom: new Map(),
        cnt: num(fr.cnt),
      });
    }
  }

  const topUids = ranked.map((r) => r.uid);
  const cntMap = new Map();
  const [cntRows, profMap] = await Promise.all([
    topUids.length
      ? qAll(
          `SELECT uid, COUNT(*) AS cnt FROM gifts
           WHERE uid IN (${topUids.map(() => '?').join(',')}) AND room_id IN (${ph}) AND ts >= ? AND ts < ?
           GROUP BY uid`,
          ...topUids, ...roomIds, from, to
        )
      : Promise.resolve([]),
    getUserProfileMap(topUids),
  ]);
  for (const cr of cntRows) cntMap.set(String(cr.uid), num(cr.cnt));

  const gifters = ranked.map((r) => {
    const p = profMap.get(r.uid);
    const rooms = [...r.byRoom.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([rid, fen]) => ({
        room_id: rid,
        nick: nickMap.get(rid) || rid,
        amount: round2(fen / 100),
      }));
    return {
      uid: r.uid,
      nick: (p && p.nick) || r.nick || '匿名',
      avatar: (p && p.avatar) || r.avatar,
      amount: round2(r.outputFen / 100),
      spend: round2(r.spendFen / 100),
      count: cntMap.get(r.uid) || r.cnt || r.paidCnt || 0,
      rooms,
    };
  });

  return {
    range: rangeOut,
    group,
    total_revenue: round2(totalOutputFen / 100),
    gifters,
  };
}

// ---------- 高光名场面雷达（弹幕密度尖峰检测 + 热词 + 时间片弹幕回放） ----------
function computeMedian(sortedNums) {
  if (!sortedNums.length) return 0;
  const mid = Math.floor(sortedNums.length / 2);
  if (sortedNums.length % 2 === 1) return sortedNums[mid];
  return (sortedNums[mid - 1] + sortedNums[mid]) / 2;
}

async function buildHighlights(range, opts = {}) {
  const roomId = opts.roomId || null;
  const limit = clampInt(opts.limit, 30, 1, 80);
  const sortMode = opts.sort === 'peak' ? 'peak' : 'time';
  const spanMs = Math.max(0, range.to - range.from);
  const isSingleDay = range.key === 'today' || range.key === 'yesterday' || spanMs <= DAY_MS * 1.5;
  const bucketMs = isSingleDay ? 60 * 1000 : 5 * 60 * 1000;
  const mergeGapBuckets = 2;
  const minThreshold = 30;
  const rangeOut = { key: range.key, from: range.from, to: range.to, label: range.label };

  const params = [range.from, bucketMs, range.from, range.to];
  let roomWhere = '';
  if (roomId) {
    roomWhere = ' AND room_id = ?';
    params.push(roomId);
  }

  async function loadHighlightBuckets() {
    if (range.from % 60000 === 0) {
      try {
        const cov = await qGet('SELECT MIN(bucket_ts) AS min_ts, MAX(bucket_ts) AS max_ts FROM room_minute_stats');
        const minTs = num(cov && cov.min_ts);
        const maxTs = num(cov && cov.max_ts);
        const expectedMax = Math.min(range.to, Date.now());
        if (minTs > 0 && minTs <= range.from + 60000 && maxTs >= expectedMax - SLIDING_SNAPSHOT_MAX_AGE_MS) {
          const rows = await qAll(
            `SELECT room_id,
                    FLOOR((bucket_ts - ?)::double precision / ?)::integer AS b,
                    SUM(chats)::bigint AS c
             FROM room_minute_stats
             WHERE bucket_ts >= ? AND bucket_ts < ?${roomWhere}
             GROUP BY room_id, b
             ORDER BY room_id ASC, b ASC`,
            ...params
          );
          if (rows && rows.length) return rows;
        }
      } catch {}
    }
    return qAll(
      `SELECT room_id, FLOOR((ts - ?)::double precision / ?)::integer AS b, COUNT(*) AS c
       FROM chats
       WHERE ts >= ? AND ts < ?${roomWhere} AND ${VERIFY_SQL_NOT}
       GROUP BY room_id, b
       ORDER BY room_id ASC, b ASC`,
      ...params
    );
  }

  const [allRoomsRaw, bucketRows] = await Promise.all([
    getRooms(),
    loadHighlightBuckets(),
  ]);
  const allRooms = allRoomsRaw.map(roomBase);
  const roomMap = new Map(allRooms.map((r) => [String(r.room_id), r]));

  const byRoom = new Map();
  for (const row of bucketRows) {
    const rid = String(row.room_id);
    const b = num(row.b);
    const c = num(row.c);
    if (b < 0 || c <= 0) continue;
    if (!byRoom.has(rid)) byRoom.set(rid, []);
    byRoom.get(rid).push({ b, c });
  }

  const events = [];
  for (const [rid, list] of byRoom.entries()) {
    const countsSorted = list.map((x) => x.c).sort((a, b) => a - b);
    const median = computeMedian(countsSorted);
    const baseline = Math.max(5, median);
    const threshold = Math.max(minThreshold, baseline * 3.5);

    const spikes = list.filter((x) => x.c >= threshold);
    if (!spikes.length) continue;

    const mergedSpikes = typeof mergeHighlightSpikes === 'function'
      ? mergeHighlightSpikes(spikes, {
          rangeFrom: range.from,
          rangeTo: range.to,
          bucketMs,
          mergeGapBuckets,
          maxSpanMs: typeof MAX_HIGHLIGHT_SPAN_MS === 'number' ? MAX_HIGHLIGHT_SPAN_MS : 30 * 60 * 1000,
        })
      : (() => {
          const maxSpanMs = 30 * 60 * 1000;
          const out = [];
          let cur = null;
          const flushCur = () => {
            if (!cur) return;
            const bucketStart = range.from + cur.firstB * bucketMs;
            const bucketEnd = Math.max(bucketStart, Math.min(range.from + (cur.lastB + 1) * bucketMs, range.to));
            const peakStart = range.from + cur.peakB * bucketMs;
            const peakTs = Math.max(bucketStart, Math.min(peakStart + Math.floor(bucketMs / 2), bucketEnd));
            out.push({
              ...cur,
              ts: peakTs,
              bucket_start: bucketStart,
              bucket_end: bucketEnd,
              duration_sec: Math.max(0, Math.round((bucketEnd - bucketStart) / 1000)),
            });
            cur = null;
          };
          for (const sp of spikes) {
            if (!cur) {
              cur = { firstB: sp.b, lastB: sp.b, peakB: sp.b, peakC: sp.c, totalC: sp.c };
            } else {
              const candStart = range.from + cur.firstB * bucketMs;
              const candEnd = Math.min(range.from + (sp.b + 1) * bucketMs, range.to);
              if (sp.b - cur.lastB <= mergeGapBuckets && (candEnd - candStart) <= maxSpanMs) {
                cur.lastB = sp.b;
                cur.totalC += sp.c;
                if (sp.c > cur.peakC) {
                  cur.peakC = sp.c;
                  cur.peakB = sp.b;
                }
              } else {
                flushCur();
                cur = { firstB: sp.b, lastB: sp.b, peakB: sp.b, peakC: sp.c, totalC: sp.c };
              }
            }
          }
          flushCur();
          return out;
        })();

    const info = roomMap.get(rid) || {
      room_id: rid, nick: rid, avatar_proxy: '', group: 'niuniu', group_label: '牛牛传媒', role: '主播',
    };
    for (const cur of mergedSpikes) {
      events.push({
        id: `${rid}:${cur.ts}`,
        room_id: rid,
        nick: info.nick,
        avatar_proxy: info.avatar_proxy,
        group: info.group,
        group_label: info.group_label,
        role: info.role,
        ts: cur.ts,
        bucket_start: cur.bucket_start,
        bucket_end: cur.bucket_end,
        count: cur.peakC,
        total_count: cur.totalC,
        baseline: round1(baseline),
        multiplier: round1(cur.peakC / baseline),
        duration_sec: cur.duration_sec,
      });
    }
  }

  const totalFound = events.length;
  if (sortMode === 'peak') {
    events.sort((a, b) => (b.multiplier - a.multiplier) || (b.count - a.count) || (b.ts - a.ts));
  } else {
    events.sort((a, b) => (b.ts - a.ts) || (b.count - a.count));
  }

  const sliced = events.slice(0, limit);
  const hiddenUids = typeof getHiddenUidSet === 'function' ? await getHiddenUidSet() : null;
  const samples = await highlightSamples(db, sliced, hiddenUids);
  const items = sliced.map((ev, index) => {
    const msgs = samples[index];
    const keywords = extractTopKeywords(msgs, 3);
    const sample = msgs.find((m) => {
      const t = m.trim();
      return t.length >= 4 && t.length <= 42;
    }) || (msgs[0] || '');
    return { ...ev, keywords, sample };
  });

  return {
    range: rangeOut,
    room_id: roomId,
    sort: sortMode,
    bucket_sec: Math.round(bucketMs / 1000),
    total: totalFound,
    items,
  };
}

async function buildHighlightReplay(roomId, tsMs, windowSecRaw, vctx = null) {
  const row = await qGet('SELECT * FROM rooms WHERE room_id = ?', roomId);
  if (!row) return null;
  const isSuperAdmin = Boolean(vctx && vctx.isSuperAdmin);
  const maxWin = isSuperAdmin ? 300 : 120;
  const windowSec = clampInt(windowSecRaw, 60, 15, maxWin);
  const from = Math.max(0, tsMs - windowSec * 1000);
  const to = tsMs + windowSec * 1000;
  const [totalRow, rawChats, hiddenUids] = await Promise.all([
    qGet(`SELECT COUNT(*) AS c FROM chats WHERE room_id = ? AND ts >= ? AND ts <= ? AND ${VERIFY_SQL_NOT}`, roomId, from, to),
    qAll(
      `SELECT c.id, c.ts, c.uid,
              COALESCE(NULLIF(u.nick, ''), NULLIF(c.nick, ''), '匿名') AS nick,
              COALESCE(NULLIF(u.avatar, ''), c.avatar, '') AS avatar,
              c.content
       FROM chats c
       LEFT JOIN users u ON u.uid = c.uid
       WHERE c.room_id = ? AND c.ts >= ? AND c.ts <= ? AND ${VERIFY_SQL_C_NOT}
       ORDER BY c.ts ASC, c.id ASC
       LIMIT 201`,
      roomId, from, to
    ),
    vctx && vctx.hiddenUids ? Promise.resolve(vctx.hiddenUids) : getHiddenUidSet(),
  ]);
  const filtered = (!isSuperAdmin && hiddenUids.size)
    ? rawChats.filter((r) => !hiddenUids.has(String(r.uid ?? '')))
    : rawChats;
  const truncated = filtered.length > 200;
  const sliced = truncated ? filtered.slice(0, 200) : filtered;
  const chats = sliced.map((r) => {
    const auth = vctx
      ? projectStreamAuthor(String(r.uid ?? ''), String(r.nick ?? '') || '匿名', normalizeAvatar(r.avatar), vctx)
      : { uid: String(r.uid ?? ''), nick: String(r.nick ?? '') || '匿名', avatar: normalizeAvatar(r.avatar), clickable: true };
    return {
      id: num(r.id),
      ts: num(r.ts),
      ...auth,
      content: String(r.content ?? ''),
    };
  });
  const keywords = extractTopKeywords(chats.map((c) => c.content), 5);
  return {
    room: roomBase(row),
    ts: tsMs,
    window_sec: windowSec,
    from,
    to,
    total_in_window: num(totalRow && totalRow.c),
    truncated,
    keywords,
    chats,
  };
}

// ---------- 出勤热力日历与 10×24 昼夜作息矩阵（严格按 Asia/Shanghai UTC+8 切分） ----------

async function buildAttendance(roomFilter, daysRaw) {
  const days = clampInt(daysRaw, 60, 7, 180);
  const allRooms = (await getRooms()).map(roomBase);
  const targetRooms = roomFilter
    ? allRooms.filter((r) => String(r.room_id) === String(roomFilter))
    : allRooms;
  if (roomFilter && !targetRooms.length) return null;

  const now = Date.now();
  const todayYmd = shYmd(now);
  const todayStart = shDayStartMs(todayYmd);
  const dayLabels = [];
  for (let i = days - 1; i >= 0; i--) {
    dayLabels.push(shYmd(todayStart - i * DAY_MS + 1000));
  }
  const windowStart = shDayStartMs(dayLabels[0]);
  const windowEnd = now;

  const params = [windowEnd, windowStart];
  let roomWhere = '';
  if (roomFilter) {
    roomWhere = ' AND room_id = ?';
    params.push(String(roomFilter));
  }
  const [sessions, latestRows, startedAt] = await Promise.all([
    qAll(
      `SELECT room_id, start_ts, end_ts
       FROM live_sessions
       WHERE start_ts < ? AND (end_ts IS NULL OR end_ts > ?)${roomWhere}`,
      ...params
    ),
    qAll(
      roomFilter
        ? 'SELECT room_id, MAX(COALESCE(end_ts, ?)) AS last_ts FROM live_sessions WHERE room_id = ? GROUP BY room_id'
        : 'SELECT room_id, MAX(COALESCE(end_ts, ?)) AS last_ts FROM live_sessions GROUP BY room_id',
      ...(roomFilter ? [now, String(roomFilter)] : [now])
    ),
    getCollectionStartedAt(),
  ]);
  const latestMap = new Map(latestRows.map((r) => [String(r.room_id), num(r.last_ts)]));

  const dayMsByRoom = new Map();
  const hourMsByRoom = new Map();
  for (const rm of targetRooms) {
    const rid = String(rm.room_id);
    const dm = new Map();
    for (const d of dayLabels) dm.set(d, 0);
    dayMsByRoom.set(rid, dm);
    hourMsByRoom.set(rid, new Array(24).fill(0));
  }

  for (const sess of sessions) {
    const rid = String(sess.room_id);
    const dm = dayMsByRoom.get(rid);
    const hm = hourMsByRoom.get(rid);
    if (!dm || !hm) continue;
    let cur = Math.max(windowStart, num(sess.start_ts));
    const end = Math.min(windowEnd, sess.end_ts == null ? now : num(sess.end_ts));
    if (end <= cur) continue;

    while (cur < end) {
      const shCur = cur + SH_OFFSET_MS;
      const nextHourSh = (Math.floor(shCur / HOUR_MS) + 1) * HOUR_MS;
      const nextBoundary = nextHourSh - SH_OFFSET_MS;
      const segEnd = Math.min(end, nextBoundary);
      const dur = segEnd - cur;
      if (dur > 0) {
        const dt = new Date(shCur);
        const ymd = `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
        const hr = dt.getUTCHours();
        if (dm.has(ymd)) dm.set(ymd, dm.get(ymd) + dur);
        hm[hr] += dur;
      }
      cur = segEnd;
    }
  }

  const roomsOut = targetRooms.map((rm) => {
    const rid = String(rm.room_id);
    const dm = dayMsByRoom.get(rid);
    const hm = hourMsByRoom.get(rid);
    let totalMs = 0;
    let liveDays = 0;
    const daily = dayLabels.map((day) => {
      const ms = dm.get(day) || 0;
      totalMs += ms;
      const sec = Math.round(ms / 1000);
      if (sec > 0) liveDays++;
      return { day, seconds: sec, hours: round2(sec / 3600) };
    });

    // streak_days: consecutive days ending today (or yesterday if today not live yet)
    let streak = 0;
    let idx = daily.length - 1;
    if (idx >= 0 && daily[idx].seconds === 0 && idx - 1 >= 0 && daily[idx - 1].seconds > 0) {
      idx = idx - 1;
    }
    while (idx >= 0 && daily[idx].seconds > 0) {
      streak++;
      idx--;
    }

    // absent_days
    let absentDays = null;
    if (rm.live_status === 'ON' || (daily.length && daily[daily.length - 1].seconds > 0)) {
      absentDays = 0;
    } else {
      const lastTs = latestMap.get(rid) || 0;
      if (lastTs > 0) {
        const lastYmd = shYmd(lastTs);
        const diffDays = Math.round((todayStart - shDayStartMs(lastYmd)) / DAY_MS);
        absentDays = Math.max(0, diffDays);
      }
    }

    const hourlyMinutes = hm.map((ms) => Math.round(ms / 60000));
    let peakHour = null;
    let peakMin = 0;
    let nightMin = 0;
    let morningMin = 0;
    let primeMin = 0;
    let sumMin = 0;
    for (let h = 0; h < 24; h++) {
      const m = hourlyMinutes[h];
      sumMin += m;
      if (m > peakMin) { peakMin = m; peakHour = h; }
      if (h >= 22 || h <= 5) nightMin += m;
      if (h >= 6 && h <= 13) morningMin += m;
      if (h >= 18 && h <= 23) primeMin += m;
    }
    let chronotype = '休假中';
    if (sumMin > 0) {
      if (nightMin / sumMin >= 0.45) chronotype = '深夜战神';
      else if (morningMin / sumMin >= 0.4) chronotype = '早起卷王';
      else if (primeMin / sumMin >= 0.45) chronotype = '黄金档主力';
      else chronotype = '全天候劳模';
    }

    const totalSec = Math.round(totalMs / 1000);
    return {
      ...rm,
      total_seconds: totalSec,
      total_hours: round2(totalSec / 3600),
      live_days: liveDays,
      streak_days: streak,
      absent_days: absentDays,
      peak_hour: peakHour,
      chronotype,
      hourly_minutes: hourlyMinutes,
      daily,
    };
  });

  roomsOut.sort((a, b) => (b.total_seconds - a.total_seconds) || (b.live_days - a.live_days));

  const out = {
    days,
    from: windowStart,
    to: windowEnd,
    collection_started_at: startedAt,
    day_labels: dayLabels,
    rooms: roomsOut,
  };
  if (roomFilter) out.room = roomsOut[0];
  return out;
}

// ---------- 双主播同周期 PK 对比 ----------
async function computeSharedUsers(roomA, roomB, from, to) {
  const row = await qGet(
    `WITH u_a AS (
       SELECT uid FROM chats WHERE room_id = ? AND ts >= ? AND ts < ? AND uid IS NOT NULL AND uid <> '' AND is_verify = 0
       UNION
       SELECT uid FROM gifts WHERE room_id = ? AND ts >= ? AND ts < ? AND uid IS NOT NULL AND uid <> ''
     ),
     u_b AS (
       SELECT uid FROM chats WHERE room_id = ? AND ts >= ? AND ts < ? AND uid IS NOT NULL AND uid <> '' AND is_verify = 0
       UNION
       SELECT uid FROM gifts WHERE room_id = ? AND ts >= ? AND ts < ? AND uid IS NOT NULL AND uid <> ''
     )
     SELECT COUNT(*) AS c FROM u_a INNER JOIN u_b ON u_a.uid = u_b.uid`,
    roomA, from, to, roomA, from, to,
    roomB, from, to, roomB, from, to
  );
  return num(row && row.c);
}

async function buildPk(roomIdA, roomIdB, range) {
  const [rowA, rowB] = await Promise.all([
    qGet('SELECT * FROM rooms WHERE room_id = ?', roomIdA),
    qGet('SELECT * FROM rooms WHERE room_id = ?', roomIdB),
  ]);
  if (!rowA || !rowB) return null;

  const baseA = roomBase(rowA);
  const baseB = roomBase(rowB);
  const [rawStatsA, rawStatsB, sharedUsers, trendA, trendB] = await Promise.all([
    computeRoomStats(roomIdA, range.from, range.to),
    computeRoomStats(roomIdB, range.from, range.to),
    computeSharedUsers(roomIdA, roomIdB, range.from, range.to),
    buildTrend(roomIdA, range),
    buildTrend(roomIdB, range),
  ]);
  const statsA = { ...rawStatsA, online_now: baseA.online_now };
  const statsB = { ...rawStatsB, online_now: baseB.online_now };

  const enrich = (st) => {
    const hrs = st.live_seconds / 3600;
    return {
      ...st,
      revenue_per_hour: st.live_seconds >= 60 ? round2(st.revenue / hrs) : 0,
      chats_per_hour: st.live_seconds >= 60 ? Math.round(st.chats / hrs) : 0,
    };
  };
  const sA = enrich(statsA);
  const sB = enrich(statsB);

  const unionUsers = Math.max(0, sA.active_users + sB.active_users - sharedUsers);

  const trend = trendA.map((pt, idx) => {
    const pb = trendB[idx] || { revenue: 0, chats: 0 };
    return {
      t: pt.t,
      a_revenue: pt.revenue,
      a_chats: pt.chats,
      b_revenue: pb.revenue,
      b_chats: pb.chats,
    };
  });

  return {
    range: { key: range.key, from: range.from, to: range.to, label: range.label },
    a: { room: baseA, stats: sA },
    b: { room: baseB, stats: sB },
    overlap: {
      shared_users: sharedUsers,
      pct_of_a: sA.active_users > 0 ? round1((sharedUsers / sA.active_users) * 100) : 0,
      pct_of_b: sB.active_users > 0 ? round1((sharedUsers / sB.active_users) * 100) : 0,
      jaccard_pct: unionUsers > 0 ? round1((sharedUsers / unionUsers) * 100) : 0,
    },
    trend,
  };
}

async function queryDigestClips(dayStart, dayEnd) {
  try {
    const rows = await qAll(
      `SELECT id, star_slug, title, url, cover_url, duration, play_count, author_nick,
              COALESCE(NULLIF(pub_ts, 0), created_at) AS effective_ts
       FROM clips
       WHERE status = 'approved'
         AND COALESCE(NULLIF(pub_ts, 0), created_at) >= ?
         AND COALESCE(NULLIF(pub_ts, 0), created_at) < ?
       ORDER BY featured DESC, play_count DESC, COALESCE(NULLIF(pub_ts, 0), created_at) DESC, id DESC
       LIMIT 3`,
      dayStart, dayEnd
    );
    return normalizeDigestClips(rows, STAR_BY_SLUG);
  } catch (err) {
    if (err instanceof AnalysisBusy) throw err;
    return [];
  }
}

// ---------- 牛牛每日晚报（兼容实时明细、永久记忆快照与 daily_room_stats 长期归档） ----------
function bossStaffSummaryFromRooms(rooms) {
  const behind = { nick: 'DANK1NG', revenue: 0, chats: 0, live: 0 };
  const boss = { nick: 'Karsamzing苏弟', revenue: 0, chats: 0, live: 0 };
  const staff = { count: 0, revenue: 0, chats: 0, live: 0 };
  for (const r of rooms) {
    const rev = num(r.revenue);
    const ch = num(r.chats);
    const on = r.live_seconds > 0 ? 1 : 0;
    if (r.group === 'boss_behind') {
      behind.nick = r.nick || behind.nick;
      behind.revenue += rev;
      behind.chats += ch;
      behind.live += on;
    } else if (r.group === 'boss_niuniu') {
      boss.nick = r.nick || boss.nick;
      boss.revenue += rev;
      boss.chats += ch;
      boss.live += on;
    } else {
      staff.count++;
      staff.revenue += rev;
      staff.chats += ch;
      staff.live += on;
    }
  }
  behind.revenue = round2(behind.revenue);
  boss.revenue = round2(boss.revenue);
  staff.revenue = round2(staff.revenue);
  const total = behind.revenue + boss.revenue + staff.revenue;
  behind.share_pct = total > 0 ? round1((behind.revenue / total) * 100) : 0;
  boss.share_pct = total > 0 ? round1((boss.revenue / total) * 100) : 0;
  staff.share_pct = total > 0 ? round1((staff.revenue / total) * 100) : 0;

  let headline = '全员蓄力中，等待开播整活';
  if (total > 0) {
    if (behind.revenue > boss.revenue + staff.revenue) headline = '黑心大老板降维打击，全员瑟瑟发抖';
    else if (staff.revenue > boss.revenue && staff.revenue >= behind.revenue) headline = '牛牛员工倒反天罡，正在反向养老板！';
    else if (boss.revenue >= staff.revenue && boss.revenue > 0) headline = '苏老板亲自下场扛 KPI，带头冲锋';
    else headline = '幕后资方与牛牛传媒势均力敌，全员发力中';
  } else if (staff.live > 0 && boss.live === 0 && behind.live === 0) {
    headline = '两位老板休假摸鱼，全靠牛牛员工撑场';
  }
  return { behind, boss, staff, headline };
}

async function buildDigest(rawDate) {
  const now = Date.now();
  const todayStr = shYmd(now);
  let dateStr = String(rawDate || '').trim() || todayStr;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const parsed = parseDateParam(dateStr);
  if (!parsed) return null;

  const dayStart = shDayStartMs(dateStr);
  const isToday = dateStr === todayStr;
  const dayEnd = isToday ? now : dayStart + DAY_MS;
  const clipDayEnd = dayStart + DAY_MS;

  if (!isToday) {
    const snapRow = await qGet('SELECT payload_json FROM daily_digest_snapshots WHERE day = ?', dateStr);
    if (snapRow && snapRow.payload_json && typeof hydrateDigestSnapshot === 'function') {
      const [startedAtSnap, earliestRollup, earliestSnap, clips] = await Promise.all([
        getCollectionStartedAt(),
        qGet('SELECT MIN(day) AS d FROM daily_room_stats'),
        qGet('SELECT MIN(day) AS d FROM daily_digest_snapshots'),
        typeof queryDigestClips === 'function' ? queryDigestClips(dayStart, clipDayEnd) : Promise.resolve([]),
      ]);
      let minDateSnap = startedAtSnap ? shYmd(startedAtSnap) : todayStr;
      if (earliestRollup && earliestRollup.d && String(earliestRollup.d) < minDateSnap) minDateSnap = String(earliestRollup.d);
      if (earliestSnap && earliestSnap.d && String(earliestSnap.d) < minDateSnap) minDateSnap = String(earliestSnap.d);
      const hydrated = hydrateDigestSnapshot(snapRow.payload_json, { minDate: minDateSnap, todayStr });
      if (hydrated) {
        return { ...hydrated, clips };
      }
    }
  }

  const [rawChatProbe, rawGiftProbe] = !isToday
    ? await Promise.all([
        qGet(`SELECT 1 AS ok FROM chats WHERE ts >= ? AND ts < ? AND ${VERIFY_SQL_NOT} LIMIT 1`, dayStart, dayEnd),
        qGet('SELECT 1 AS ok FROM gifts WHERE ts >= ? AND ts < ? LIMIT 1', dayStart, dayEnd),
      ])
    : [null, null];
  const probedRawDetail = Boolean(rawChatProbe || rawGiftProbe);

  let preAttributedDayGifts = null;
  const [startedAt, earliest, earliestSnap, allRoomsRaw, snapshot, rollupRowsEarly, liveProbeEarly] = await Promise.all([
    getCollectionStartedAt(),
    qGet('SELECT MIN(day) AS d FROM daily_room_stats'),
    qGet('SELECT MIN(day) AS d FROM daily_digest_snapshots'),
    getRooms(),
    isToday
      ? overviewSnapshot(
          { key:'today',from:dayStart,to:now,closed:false,label:'今天' },
          { onAttributed: (attr) => { preAttributedDayGifts = attr; } }
        )
      : (probedRawDetail
          ? collectOverviewMaps(dayStart, Math.min(dayEnd, now), { includeAttributed: true })
              .then((maps) => {
                if (Array.isArray(maps._attributed)) {
                  preAttributedDayGifts = maps._attributed;
                  delete maps._attributed;
                }
                return { maps, generated_at: now };
              })
          : Promise.resolve({ maps: null, generated_at: now })),
    (!isToday && !probedRawDetail)
      ? qAll('SELECT * FROM daily_room_stats WHERE day = ?', dateStr)
      : Promise.resolve([]),
    (!isToday && !probedRawDetail)
      ? qGet(
          'SELECT 1 AS ok FROM live_sessions WHERE start_ts < ? AND (end_ts IS NULL OR end_ts > ?) LIMIT 1',
          Math.min(dayEnd, now), dayStart
        )
      : Promise.resolve(null),
  ]);
  let maps = snapshot.maps;
  const cutoff = isToday ? snapshot.generated_at : dayEnd;
  const minStartDate = startedAt ? shYmd(startedAt) : todayStr;
  let minDate = minStartDate;
  if (earliest && earliest.d && String(earliest.d) < minDate) minDate = String(earliest.d);
  if (earliestSnap && earliestSnap.d && String(earliestSnap.d) < minDate) minDate = String(earliestSnap.d);

  const allRooms = allRoomsRaw.map(roomBase);
  const roomMap = new Map(allRooms.map((r) => [String(r.room_id), r]));

  let hasRawDetail = false;
  let hasLiveSession = false;
  let rollupRows = [];
  if (isToday) {
    for (const r of allRooms) {
      const rid = r.room_id;
      if (num(maps.chatMap.get(rid)?.c) > 0 || num(maps.giftMap.get(rid)?.c) > 0) hasRawDetail = true;
      if (num(maps.liveMap.get(rid)?.sec) > 0) hasLiveSession = true;
    }
    if (!hasRawDetail && !hasLiveSession) {
      rollupRows = await qAll('SELECT * FROM daily_room_stats WHERE day = ?', dateStr);
    }
  } else if (probedRawDetail) {
    hasRawDetail = true;
    for (const r of allRooms) {
      if (num(maps.liveMap.get(r.room_id)?.sec) > 0) {
        hasLiveSession = true;
        break;
      }
    }
  } else {
    hasRawDetail = false;
    hasLiveSession = Boolean(liveProbeEarly);
    rollupRows = rollupRowsEarly;
  }

  const source = resolveDigestSource({
    isToday,
    hasRawDetail,
    hasLiveSession,
    hasRollup: rollupRows.length > 0,
  });

  if (source === 'none') {
    const beforeStart = startedAt > 0 && cutoff <= startedAt;
    return {
      date: dateStr,
      is_today: isToday,
      has_data: false,
      before_start: beforeStart,
      source: 'none',
      collection_started_at: startedAt,
      available_range: { min_date: minDate, max_date: todayStr },
      generated_at: snapshot.generated_at,
    };
  }

  if (source === 'live' && !maps) {
    maps = await collectOverviewMaps(dayStart, Math.min(dayEnd, now));
  }

  let ranking = [];
  let totals = { revenue: 0, chats: 0, active_users: 0, gift_users: 0, gift_count: 0, live_seconds: 0, live_rooms_count: 0 };
  let topChatter = null;
  let topSingleGift = null;
  let topGifter = null;
  let topChattersPool = [];
  let topSingleGiftsPool = [];
  let topGiftersPool = [];
  let topGiftersByCountPool = [];
  let hotKeywords = [];
  let highlights = [];

  if (source === 'live') {
    let totalFen = 0;
    let totalGiftFen = 0;
    ranking = allRooms.map((base) => {
      const ch = maps.chatMap.get(base.room_id);
      const gf = maps.giftMap.get(base.room_id);
      const ac = maps.activeMap.get(base.room_id);
      const lv = maps.liveMap.get(base.room_id);
      const rv = maps.revMaps.resolveRoom(base.room_id);
      const fen = rv.primaryFen;
      const liveSec = Math.max(0, Math.round(num(lv && lv.sec) / 1000));
      totalFen += fen;
      totalGiftFen += rv.giftFen;
      totals.chats += num(ch && ch.c);
      totals.gift_count += num(gf && gf.c);
      totals.live_seconds += liveSec;
      if (liveSec > 0) totals.live_rooms_count++;
      return {
        room_id: base.room_id,
        nick: base.nick,
        avatar_proxy: base.avatar_proxy,
        group: base.group,
        group_label: base.group_label,
        role: base.role,
        revenue: round2(fen / 100),
        gift_revenue: round2(rv.giftFen / 100),
        revenue_source: rv.source,
        chats: num(ch && ch.c),
        active_users: num(ac && ac.u),
        gift_count: num(gf && gf.c),
        live_seconds: liveSec,
      };
    });
    totals.revenue = round2(totalFen / 100);
    totals.gift_revenue = round2(totalGiftFen / 100);
    totals.revenue_source = maps.revMaps.source;

    const [uniActive, uniGiftU, tcRows, topCountGifterRows, dayPaidGifts, sampleMsgRows, hlRes] = await Promise.all([
      qGet(
        `SELECT COUNT(*) AS u FROM (
           SELECT uid FROM chats WHERE ts >= ? AND ts < ? AND uid IS NOT NULL AND uid <> '' AND ${VERIFY_SQL_NOT}
           UNION
           SELECT uid FROM gifts WHERE ts >= ? AND ts < ? AND uid IS NOT NULL AND uid <> ''
         ) AS u_all`,
        dayStart, cutoff, dayStart, cutoff
      ),
      qGet(
        `SELECT COUNT(DISTINCT uid) AS u FROM gifts WHERE ts >= ? AND ts < ? AND uid IS NOT NULL AND uid <> ''`,
        dayStart, cutoff
      ),
      qAll(
        `SELECT c.uid, COALESCE(NULLIF(u.nick, ''), MAX(NULLIF(c.nick, '')), '匿名') AS nick,
                COALESCE(NULLIF(u.avatar, ''), MAX(NULLIF(c.avatar, '')), '') AS avatar,
                COUNT(*) AS cnt
         FROM chats c LEFT JOIN users u ON u.uid = c.uid
         WHERE c.ts >= ? AND c.ts < ? AND c.uid IS NOT NULL AND c.uid <> '' AND ${VERIFY_SQL_C_NOT}
         GROUP BY c.uid, u.nick, u.avatar ORDER BY cnt DESC LIMIT 10`,
        dayStart, cutoff
      ),
      qAll(
        `SELECT g.uid, COALESCE(NULLIF(u.nick, ''), MAX(NULLIF(g.nick, '')), '匿名') AS nick,
                COALESCE(NULLIF(u.avatar, ''), MAX(NULLIF(g.avatar, '')), '') AS avatar,
                COUNT(*) AS cnt
         FROM gifts g LEFT JOIN users u ON u.uid = g.uid
         WHERE g.ts >= ? AND g.ts < ? AND g.uid IS NOT NULL AND g.uid <> ''
         GROUP BY g.uid, u.nick, u.avatar ORDER BY cnt DESC, g.uid ASC LIMIT 10`,
        dayStart, cutoff
      ),
      Array.isArray(preAttributedDayGifts) ? Promise.resolve(null) : queryPaidGifts('ts >= ? AND ts < ?', attrLookbackFrom(dayStart), cutoff),
      qAll(`SELECT content FROM chats WHERE ts >= ? AND ts < ? AND ${VERIFY_SQL_NOT} ORDER BY ts DESC LIMIT 4500`, dayStart, cutoff),
      buildHighlights(
        { key: 'custom', from: dayStart, to: Math.min(cutoff, now), label: dateStr, closed: !isToday },
        { limit: 3, sort: 'peak' }
      ),
    ]);
    totals.active_users = num(uniActive && uniActive.u);
    totals.gift_users = num(uniGiftU && uniGiftU.u);
    highlights = hlRes.items || [];
    hotKeywords = extractTopKeywords(sampleMsgRows.map((r) => String(r.content ?? '')), 5);

    if (tcRows.length) {
      const tcUids = tcRows.map((r) => String(r.uid));
      const tcPh = tcUids.map(() => '?').join(',');
      const tcTopRooms = await qAll(
        `SELECT DISTINCT ON (uid) uid, room_id, c FROM (
           SELECT uid, room_id, COUNT(*) AS c
           FROM chats
           WHERE uid IN (${tcPh}) AND ts >= ? AND ts < ? AND ${VERIFY_SQL_NOT}
           GROUP BY uid, room_id
         ) AS tr
         ORDER BY uid, c DESC`,
        ...tcUids, dayStart, cutoff
      );
      const tcRoomMap = new Map(tcTopRooms.map((r) => [String(r.uid), String(r.room_id)]));
      topChattersPool = tcRows.filter((r) => num(r.cnt) > 0).map((r) => {
        const u = String(r.uid);
        const topRid = tcRoomMap.get(u) || '';
        const rmInfo = topRid ? roomMap.get(topRid) : null;
        return {
          uid: u,
          nick: String(r.nick || '匿名'),
          avatar: normalizeAvatar(r.avatar),
          chats: num(r.cnt),
          top_room_id: topRid,
          top_room_nick: rmInfo ? rmInfo.nick : '',
        };
      });
      topChatter = topChattersPool[0] || null;
    }

    const dayAttributed = Array.isArray(preAttributedDayGifts) ? preAttributedDayGifts : attributeGiftsInWindow(dayPaidGifts, dayStart, cutoff);
    const singleCandidates = [];
    const digestByUid = new Map();
    for (const a of dayAttributed) {
      if (a.outputFen > 0) {
        singleCandidates.push(a);
        const u = String(a.row.uid ?? '').trim();
        if (u) {
          let st = digestByUid.get(u);
          if (!st) {
            st = { uid: u, outputFen: 0, nick: '', avatar: '', count: 0 };
            digestByUid.set(u, st);
          }
          st.outputFen += a.outputFen;
          st.count += 1;
          if (!st.nick && a.row.nick) st.nick = String(a.row.nick);
          if (!st.avatar && a.row.avatar) st.avatar = normalizeAvatar(a.row.avatar);
        }
      }
    }
    singleCandidates.sort((a, b) => (b.outputFen - a.outputFen) || (num(a.row.ts) - num(b.row.ts)));
    const topSingleList = singleCandidates.slice(0, 10);
    const topGifterList = [...digestByUid.values()]
      .sort((a, b) => b.outputFen - a.outputFen)
      .slice(0, 10);

    const digestProfUids = [];
    for (const s of topSingleList) if (s.row.uid) digestProfUids.push(String(s.row.uid));
    for (const g of topGifterList) if (g.uid) digestProfUids.push(g.uid);
    const gifterCntMap = new Map();
    const gifterUids = topGifterList.map((g) => g.uid);
    const [digestProfMap, gifterCntRows] = await Promise.all([
      getUserProfileMap(digestProfUids),
      gifterUids.length
        ? qAll(
            `SELECT uid, COUNT(*) AS cnt FROM gifts WHERE uid IN (${gifterUids.map(() => '?').join(',')}) AND ts >= ? AND ts < ? GROUP BY uid`,
            ...gifterUids, dayStart, cutoff
          )
        : Promise.resolve([]),
    ]);
    for (const cr of gifterCntRows) gifterCntMap.set(String(cr.uid), num(cr.cnt));

    topSingleGiftsPool = topSingleList.map((best) => {
      const r = best.row;
      const uid = String(r.uid || '');
      const p = uid ? digestProfMap.get(uid) : null;
      const rmInfo = roomMap.get(String(r.room_id));
      return {
        ts: num(r.ts),
        uid,
        nick: (p && p.nick) || String(r.nick || '匿名'),
        avatar: (p && p.avatar) || normalizeAvatar(r.avatar),
        room_id: String(r.room_id),
        room_nick: rmInfo ? rmInfo.nick : String(r.room_id),
        item_name: String(r.item_name || '礼物'),
        count: num(r.count),
        amount: round2(best.outputFen / 100),
      };
    });
    topSingleGift = topSingleGiftsPool[0] || null;

    topGiftersPool = topGifterList.map((g) => {
      const p = digestProfMap.get(g.uid);
      return {
        uid: g.uid,
        nick: (p && p.nick) || g.nick || '匿名',
        avatar: (p && p.avatar) || g.avatar,
        amount: round2(g.outputFen / 100),
        count: gifterCntMap.get(g.uid) || g.count || 0,
      };
    });
    topGiftersByCountPool = topCountGifterRows.filter((r) => num(r.cnt) > 0).map((r) => {
      const u = String(r.uid);
      const st = digestByUid.get(u);
      return {
        uid: u,
        nick: String(r.nick || '匿名'),
        avatar: normalizeAvatar(r.avatar),
        amount: st ? round2(st.outputFen / 100) : 0,
        count: num(r.cnt),
      };
    });
    topGifter = topGiftersPool[0] || null;
  } else {
    const rMap = new Map(rollupRows.map((r) => [String(r.room_id), r]));
    let totalFen = 0;
    let bestGifterUid = '';
    let bestGifterFen = 0;
    const kwPool = [];
    ranking = allRooms.map((base) => {
      const rr = rMap.get(String(base.room_id));
      const expFen = num(rr && rr.exp_revenue_fen);
      const giftFen = num(rr && rr.revenue_fen);
      const fen = expFen > 0 ? expFen : giftFen;
      const chats = num(rr && rr.chats);
      const liveSec = num(rr && rr.live_seconds);
      totalFen += fen;
      totals.chats += chats;
      totals.active_users += num(rr && rr.active_users);
      totals.gift_users += num(rr && rr.gift_users);
      totals.gift_count += num(rr && rr.gift_count);
      totals.live_seconds += liveSec;
      if (liveSec > 0) totals.live_rooms_count++;
      if (rr && rr.top_gifter_uid && num(rr.top_gifter_fen) > bestGifterFen) {
        bestGifterFen = num(rr.top_gifter_fen);
        bestGifterUid = String(rr.top_gifter_uid);
      }
      if (rr && rr.top_keyword) kwPool.push(String(rr.top_keyword));
      return {
        room_id: base.room_id,
        nick: base.nick,
        avatar_proxy: base.avatar_proxy,
        group: base.group,
        group_label: base.group_label,
        role: base.role,
        revenue: round2(fen / 100),
        chats,
        active_users: num(rr && rr.active_users),
        gift_count: num(rr && rr.gift_count),
        live_seconds: liveSec,
      };
    });
    totals.revenue = round2(totalFen / 100);
    if (bestGifterUid) {
      const prof = await getLatestUserProfile(bestGifterUid, 0, now, null);
      topGifter = {
        uid: bestGifterUid,
        nick: prof.nick,
        avatar: prof.avatar,
        amount: round2(bestGifterFen / 100),
        count: 0,
      };
      topGiftersPool = [topGifter];
    }
    hotKeywords = [...new Set(kwPool)].slice(0, 5).map((text) => ({ text, count: 0 }));
  }

  ranking.sort((a, b) => (b.revenue - a.revenue) || (b.chats - a.chats));
  const topRevenue = ranking.find((r) => r.revenue > 0) || ranking[0] || null;
  const longestLive = [...ranking].sort((a, b) => b.live_seconds - a.live_seconds).find((r) => r.live_seconds > 0) || null;
  const bossVsStaff = bossStaffSummaryFromRooms(ranking);

  const clips = typeof queryDigestClips === 'function' ? await queryDigestClips(dayStart, clipDayEnd) : [];

  const built = {
    date: dateStr,
    is_today: isToday,
    has_data: true,
    before_start: false,
    source,
    collection_started_at: startedAt,
    available_range: { min_date: minDate, max_date: todayStr },
    generated_at: snapshot.generated_at,
    totals,
    boss_vs_staff: bossVsStaff,
    awards: {
      top_revenue: topRevenue,
      longest_live: longestLive ? { ...longestLive, hours: round2(longestLive.live_seconds / 3600) } : null,
      top_chatter: topChatter,
      top_single_gift: topSingleGift,
      top_gifter: topGifter,
      hot_keywords: hotKeywords,
    },
    _pools: {
      top_chatters: topChattersPool,
      top_single_gifts: topSingleGiftsPool,
      top_gifters: topGiftersPool,
      top_gifters_by_count: topGiftersByCountPool,
    },
    highlights,
    ranking,
  };

  if (
    typeof shouldPersistDigestSnapshot === 'function' &&
    shouldPersistDigestSnapshot(built, { nowMs: now, todayStr, dayEndMs: dayStart + DAY_MS }) &&
    typeof db !== 'undefined' && db && typeof db.qRun === 'function'
  ) {
    try {
      await db.qRun(
        'INSERT INTO daily_digest_snapshots (day, payload_json, created_at) VALUES (?, ?::jsonb, ?) ON CONFLICT (day) DO NOTHING',
        dateStr,
        JSON.stringify(built),
        now
      );
    } catch (err) {
      if (typeof log === 'function') log(`[digest-snapshot] persist failed day=${dateStr} code=${errorCode(err)}`);
    }
  }

  return {
    ...built,
    clips,
  };
}

// ---------- 大哥消费总榜、个人消费档案与新活动嗅探 ----------
async function queryPaidGiftsForSpending({ from, to, roomIds = null, uid = null }) {
  const where = ['g.ts >= ?', 'g.ts < ?', 'g.amount_fen > 0'];
  const params = [from, to];
  if (uid) {
    where.push('g.uid = ?');
    params.push(String(uid));
  } else {
    where.push("g.uid IS NOT NULL AND g.uid <> ''");
  }
  if (Array.isArray(roomIds) && roomIds.length) {
    const ph = roomIds.map(() => '?').join(',');
    where.push(`g.room_id IN (${ph})`);
    params.push(...roomIds);
  }
  const sql = `SELECT g.id, g.ts, g.room_id, g.uid,
              COALESCE(NULLIF(u.nick, ''), NULLIF(g.nick, ''), '匿名') AS nick,
              COALESCE(NULLIF(u.avatar, ''), g.avatar, '') AS avatar,
              g.item_id, g.item_name, g.count, g.amount_fen, g.pay_id
       FROM gifts g
       LEFT JOIN users u ON u.uid = g.uid
       WHERE ${where.join(' AND ')}
       ORDER BY g.ts ASC, g.id ASC`;
  const rows = await qAll(sql, ...params);
  return rows.map((r) => ({
    ...r,
    avatar: normalizeAvatar(r.avatar),
  }));
}

const consumersBaseCache = new SnapshotCache('consumers',32);
async function getConsumersBaseCached(range, group, roomIds, nickMap, optional = false) {
  const key = group + ':' + rangeKey(range);
  return consumersBaseCache.get(key, range.closed ? 600000 : 60000, () => runAnalysis(async () => {
    const rows = await queryPaidGiftsForSpending({ from: attrLookbackFrom(range.from), to: range.to, roomIds });
    return {
      data: buildConsumersBase(rows, { roomNickMap: nickMap, windowFrom: range.from, windowTo: range.to }),
      range,
      generatedAt: Date.now(),
    };
  }, analysisOptions(range,optional)), { stale:range.closed ? 1800000 : 300000 });
}

async function buildConsumers(range, opts = {}, vctx = null) {
  const isSuperAdmin = Boolean(vctx && vctx.isSuperAdmin);
  const canSeeRevenue = Boolean(isSuperAdmin || (vctx && vctx.canSeeRevenue));
  let group = String(opts.group || 'all').trim() || 'all';
  if (!canSeeRevenue && (group === 'boss_behind' || group === 'boss_niuniu' || group === 'bosses')) {
    group = 'all';
  }
  const [allRoomsRaw, startedAt, retentionDays] = await Promise.all([
    getRooms(),
    getCollectionStartedAt(),
    getRetentionDays(),
  ]);
  const allRooms = allRoomsRaw.map(roomBase);
  const targetRooms = allRooms.filter((r) => matchGroupFilter(r.group, group));
  const rangeOut = { key: range.key, from: range.from, to: range.to, label: range.label };
  if (!targetRooms.length) {
    return {
      range: rangeOut,
      group,
      revenue_hidden: !canSeeRevenue,
      summary: {
        total_spend: canSeeRevenue ? 0 : null,
        total_output: canSeeRevenue ? 0 : null,
        total_pnl: canSeeRevenue ? 0 : null,
        ticket_spend: canSeeRevenue ? 0 : null,
        prize_output: canSeeRevenue ? 0 : null,
        overall_roi_pct: null,
        spender_count: 0,
        luckiest: null,
        unluckiest: null,
      },
      pagination: { page: 1, page_size: 50, total: 0, total_pages: 1 },
      catalog_activities: loadLotteryCatalog().activities.map((a) => ({ id: a.id, name: a.name })),
      items: [],
    };
  }
  const roomIds = group === 'all' ? null : targetRooms.map((r) => String(r.room_id));
  const nickMap = new Map(allRooms.map((r) => [String(r.room_id), String(r.nick || r.room_id)]));
  const qStr = String(opts.q || '').trim();
  const [base, hiddenUids] = await Promise.all([
    getConsumersBaseCached(range, group, roomIds, nickMap),
    (vctx && vctx.hiddenUids) ? Promise.resolve(vctx.hiddenUids) : getHiddenUidSet(),
  ]);
  const sliceOpts = {
    q: qStr,
    sort: opts.sort,
    page: opts.page,
    pageSize: opts.pageSize,
    isSuperAdmin,
    canSeeRevenue,
    selfHuyaUid: (vctx && vctx.selfHuyaUid) || '',
    memberPrivacyMap: (vctx && vctx.memberPrivacyMap) || null,
    hiddenUids,
  };
  let generatedAt = base.generatedAt;
  rangeOut.to = base.range.to;
  let agg = sliceConsumersBase(base.data, sliceOpts);
  let fallbackRange = null;
  if (qStr && agg.pagination.total === 0 && (range.key === 'today' || range.key === 'yesterday')) {
    for (const fbKey of ['7d', '30d']) {
      const fb = getRange(fbKey, null, null, false);
      const fbBase = await getConsumersBaseCached(fb, group, roomIds, nickMap);
      const fbAgg = sliceConsumersBase(fbBase.data, sliceOpts);
      if (fbAgg.pagination.total > 0) {
        agg = fbAgg;
        generatedAt = fbBase.generatedAt;
        fallbackRange = {
          key: fb.key,
          label: fb.label,
          from: fb.from,
          to: fbBase.range.to,
          requested_key: range.key,
          requested_label: range.label,
        };
        break;
      }
    }
  }
  return {
    range: rangeOut,
    fallback_range: fallbackRange,
    group,
    sort: agg.effective_sort || opts.sort || (canSeeRevenue ? 'spend' : 'roi_desc'),
    q: qStr,
    collection_started_at: startedAt,
    retention_days: retentionDays,
    generated_at: generatedAt,
    ...agg,
  };
}

async function buildConsumerDetail(uid, range, opts = {}) {
  const id = String(uid || '').trim();
  if (!id) return null;
  const vctx = opts.vctx || null;
  const isSuperAdmin = Boolean(vctx && vctx.isSuperAdmin);
  const isSelf = Boolean(vctx && vctx.selfHuyaUid && vctx.selfHuyaUid === id);
  const memberPref = (vctx && vctx.memberPrivacyMap && vctx.memberPrivacyMap.get(id)) || null;
  const hiddenUids = (vctx && vctx.hiddenUids) ? vctx.hiddenUids : await getHiddenUidSet();
  if (!isSuperAdmin && !isSelf && hiddenUids.has(id)) return null;
  const allowEmptyFallback = Boolean(memberPref || isSelf);
  const group = String(opts.group || 'all').trim() || 'all';
  const allRooms = (await getRooms()).map(roomBase);
  const roomInfoMap = new Map(allRooms.map((r) => [String(r.room_id), r]));
  const targetRooms = allRooms.filter((r) => matchGroupFilter(r.group, group));
  const roomIds = group === 'all' ? null : targetRooms.map((r) => String(r.room_id));

  const [rows, userKnownRow, anyChatRow] = await Promise.all([
    queryPaidGiftsForSpending({ from: attrLookbackFrom(range.from), to: range.to, roomIds, uid: id }),
    qGet('SELECT 1 AS ok FROM users WHERE uid = ?', id),
    qGet('SELECT 1 AS ok FROM chats WHERE uid = ? LIMIT 1', id),
  ]);
  const anyEver = rows.length > 0 || !!userKnownRow || !!anyChatRow || allowEmptyFallback;
  if (!anyEver) return null;

  const [prof, userFull, startedAt, retentionDays] = await Promise.all([
    getLatestUserProfile(id, range.from, range.to, null),
    opts.preloadedUserFull
      ? Promise.resolve(opts.preloadedUserFull)
      : buildUserDetail(id, range, { chatLimit: 1, giftLimit: 1, vctx }),
    getCollectionStartedAt(),
    getRetentionDays(),
  ]);
  const detail = aggregateConsumerDetail(rows, { roomInfoMap, sort: opts.sort, windowFrom: range.from, windowTo: range.to });
  const rawNick = (userFull && userFull.nick) || prof.nick;
  const finalNick = (rawNick && rawNick !== '匿名')
    ? rawNick
    : ((memberPref && memberPref.huya_nick) || (isSelf && vctx.member && vctx.member.huya_nick) || rawNick || '虎牙水友');
  const finalAvatar = (userFull && userFull.avatar)
    || prof.avatar
    || normalizeAvatar(memberPref && memberPref.huya_avatar)
    || normalizeAvatar(isSelf && vctx.member && vctx.member.huya_avatar)
    || '';

  return {
    uid: id,
    uid_masked: maskUid(id),
    nick: finalNick,
    cosmetics: visibleCosmetics(id,vctx),
    avatar: finalAvatar,
    group,
    sort: opts.sort || 'spend',
    range: { key: range.key, from: range.from, to: range.to, label: range.label },
    collection_started_at: startedAt,
    retention_days: retentionDays,
    generated_at: Date.now(),
    universe_stats: userFull ? userFull.universe_stats : { total_chats: 0, total_gifts: 0, total_amount: 0, active_rooms: 0 },
    room_breakdown: userFull ? userFull.room_breakdown : [],
    tags: userFull ? userFull.tags : [],
    ...detail,
  };
}

async function buildLotteryDiscover(range) {
  const rows = await queryPaidGiftsForSpending({ from: range.from, to: range.to });
  return {
    range: { key: range.key, from: range.from, to: range.to, label: range.label },
    catalog_activities: loadLotteryCatalog().activities,
    candidates: discoverUncatalogedPairs(rows),
  };
}

// ---------- 健康检查 ----------
const healthCache = new SnapshotCache('health', 1);
const healthRespCache = new SnapshotCache('healthResp', 1);
async function getApproxUsersCount() {
  try {
    const est = await qGet(
      `SELECT GREATEST(reltuples::bigint, 0) AS n
       FROM pg_class
       WHERE relname = 'users' AND relnamespace = current_schema()::regnamespace`
    );
    const n = num(est && est.n);
    if (n > 0) return { c: n };
  } catch {}
  return qGet('SELECT COUNT(*) AS c FROM users');
}

async function buildHealth() {
  const [heartbeatStr, [roomsRow,usersRow,sizeRow,startedAt,retentionDays]] = await Promise.all([
    qGet("SELECT value FROM meta WHERE key = 'collector_heartbeat'").then(row => row?.value),
    healthCache.get('details',60000,() => Promise.all([
      qGet('SELECT COUNT(*) AS c FROM rooms'),
      getApproxUsersCount(),
      qGet('SELECT pg_database_size(current_database()) AS b'),
      getCollectionStartedAt(), getRetentionDays(),
    ])),
  ]);
  const now = Date.now();
  const rooms = num(roomsRow && roomsRow.c);
  const heartbeat = num(heartbeatStr);
  const collectorLagMs = heartbeat > 0 ? Math.max(0, now - heartbeat) : null;
  const collectorOk = collectorLagMs !== null && collectorLagMs < 120 * 1000;
  return {
    ok: true,
    db_engine: 'postgresql',
    status: collectorOk ? 'healthy' : 'degraded',
    collector_ok: collectorOk,
    collector_heartbeat: heartbeat || null,
    collector_lag_ms: collectorLagMs,
    started_at: startedAt,
    retention_days: retentionDays,
    rooms,
    users: num(usersRow && usersRow.c),
    fts5: true,
    pg_trgm: true,
    db_bytes: num(sizeRow && sizeRow.b),
    wal_bytes: 0,
    now,
  };
}

// ---------- 全站头像同源缓存代理（主播 + 全部水友，HTTP/2 秒开 + 24h immutable 强缓存） ----------
const ALLOWED_AVATAR_HOSTS = new Set([
  'huyaimg.msstatic.com',
  'diy-assets.msstatic.com',
  'livewebbs2.msstatic.com',
  'downhdlogo.yy.com',
  'thirdwx.qlogo.cn',
  'thirdqq.qlogo.cn',
]);
const AVATAR_TTL_MS = 6 * HOUR_MS;
const AVATAR_CACHE_MAX_BYTES = 24 * 1024 * 1024; // 严格上限 24MB（约 4000 个头像）
const AVATAR_MAX_ITEM_BYTES = 256 * 1024;
const AVATAR_UPSTREAM_CONCURRENCY = 16;

const avatarCache = new Map(); // url -> { buf, ct, etag, fetchedAt }
let avatarCacheBytes = 0;
const avatarInflight = new Map();
let upstreamActive = 0;
const upstreamQueue = [];

function validateAvatarUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) return null;
  if (/^http:\/\//i.test(s)) s = 'https://' + s.slice(7);
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  if (!ALLOWED_AVATAR_HOSTS.has(u.hostname.toLowerCase())) return null;
  return u.toString();
}

function putAvatarCache(url, entry) {
  const prev = avatarCache.get(url);
  if (prev) {
    avatarCacheBytes -= prev.buf.length;
    avatarCache.delete(url);
  }
  avatarCache.set(url, entry);
  avatarCacheBytes += entry.buf.length;
  while (avatarCacheBytes > AVATAR_CACHE_MAX_BYTES && avatarCache.size > 1) {
    const oldestKey = avatarCache.keys().next().value;
    const oldest = avatarCache.get(oldestKey);
    avatarCache.delete(oldestKey);
    if (oldest) avatarCacheBytes -= oldest.buf.length;
  }
}

function runUpstreamSlot(fn) {
  return new Promise((resolve) => {
    const start = () => {
      upstreamActive++;
      Promise.resolve().then(fn).then(
        (v) => { upstreamActive--; pumpUpstream(); resolve(v); },
        () => { upstreamActive--; pumpUpstream(); resolve(null); }
      );
    };
    if (upstreamActive < AVATAR_UPSTREAM_CONCURRENCY) start();
    else if (upstreamQueue.length < 200) upstreamQueue.push(start);
    else resolve(null);
  });
}

function pumpUpstream() {
  while (upstreamActive < AVATAR_UPSTREAM_CONCURRENCY && upstreamQueue.length > 0) {
    const next = upstreamQueue.shift();
    if (next) next();
  }
}

function fetchAvatarByUrl(rawUrl) {
  const url = validateAvatarUrl(rawUrl);
  if (!url) return Promise.resolve(null);
  const existing = avatarInflight.get(url);
  if (existing) return existing;
  const p = runUpstreamSlot(async () => {
    try {
      const r = await fetch(url, {
        redirect: 'manual',
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: AbortSignal.timeout(6000),
      });
      if (!r.ok) return null;
      const ct = String(r.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
      if (!ct.startsWith('image/')) return null;
      const buf = Buffer.from(await r.arrayBuffer());
      if (!buf.length || buf.length > AVATAR_MAX_ITEM_BYTES) return null;
      const etag = '"' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16) + '"';
      const entry = { buf, ct, etag, fetchedAt: Date.now() };
      putAvatarCache(url, entry);
      return entry;
    } catch {
      return avatarCache.get(url) || null;
    } finally {
      avatarInflight.delete(url);
    }
  });
  avatarInflight.set(url, p);
  return p;
}

const ROOM_AVATAR_URL_HIT_TTL_MS = 5 * 60 * 1000;
const ROOM_AVATAR_URL_MISS_TTL_MS = 60 * 1000;
const ROOM_AVATAR_URL_CACHE_MAX = 500;
const roomAvatarUrlCache = new Map(); // roomId -> { url, expiresAt }
const roomAvatarUrlInflight = new Map(); // roomId -> Promise<string>

function getCachedRoomAvatarUrlSync(roomId) {
  const key = String(roomId);
  const entry = roomAvatarUrlCache.get(key);
  if (!entry) return undefined;
  if (Date.now() >= entry.expiresAt) {
    roomAvatarUrlCache.delete(key);
    return undefined;
  }
  roomAvatarUrlCache.delete(key);
  roomAvatarUrlCache.set(key, entry);
  return entry.url;
}

function setCachedRoomAvatarUrl(roomId, url) {
  const key = String(roomId);
  roomAvatarUrlCache.delete(key);
  while (roomAvatarUrlCache.size >= ROOM_AVATAR_URL_CACHE_MAX) {
    const oldest = roomAvatarUrlCache.keys().next().value;
    if (oldest === undefined) break;
    roomAvatarUrlCache.delete(oldest);
  }
  const ttl = url ? ROOM_AVATAR_URL_HIT_TTL_MS : ROOM_AVATAR_URL_MISS_TTL_MS;
  roomAvatarUrlCache.set(key, { url, expiresAt: Date.now() + ttl });
}

async function resolveRoomAvatarUrl(roomId) {
  const key = String(roomId);
  const cached = getCachedRoomAvatarUrlSync(key);
  if (cached !== undefined) return cached;
  const inflight = roomAvatarUrlInflight.get(key);
  if (inflight) return inflight;
  const p = (async () => {
    try {
      const row = await qGet('SELECT avatar FROM rooms WHERE room_id = ?', key);
      const url = normalizeAvatar(row && row.avatar) || '';
      setCachedRoomAvatarUrl(key, url);
      return url;
    } finally {
      roomAvatarUrlInflight.delete(key);
    }
  })();
  roomAvatarUrlInflight.set(key, p);
  return p;
}

async function fetchRoomAvatar(roomId) {
  const url = await resolveRoomAvatarUrl(roomId);
  if (!url) return null;
  const hit = avatarCache.get(url);
  if (hit && Date.now() - hit.fetchedAt <= AVATAR_TTL_MS) return hit;
  return fetchAvatarByUrl(url);
}

async function warmRoomAvatars() {
  try {
    const rooms = await getRooms();
    let ok = 0;
    await Promise.all([
      ...rooms.map(async (r) => {
        const e = await fetchRoomAvatar(String(r.room_id));
        if (e) ok++;
      }),
      fetchAvatarByUrl('https://diy-assets.msstatic.com/cqhfolder/NewDefault.png'),
    ]);
    log(`[avatar] warmed ${ok}/${rooms.length} room avatars + default (cache=${avatarCache.size}, ${(avatarCacheBytes / 1024).toFixed(0)}KB)`);
  } catch (e) {
    log(`[avatar] warm error: ${e.message}`);
  }
}

function sendAvatarEntry(req, res, entry) {
  if (!entry) {
    res.writeHead(404, { 'Cache-Control': 'public, max-age=60' });
    res.end();
    return;
  }
  const headers = {
    'Content-Type': entry.ct,
    'Cache-Control': 'public, max-age=86400, immutable',
    'ETag': entry.etag,
  };
  const rawHash = entry.etag.slice(1, -1);
  const inm = String(req.headers['if-none-match'] || '').trim();
  if (inm && inm.split(',').some((t) => {
    const clean = t.trim().replace(/^W\//, '').replace(/^"|"$/g, '').replace(/-(?:zstd|gzip|br|deflate)$/i, '');
    return clean === rawHash;
  })) {
    res.writeHead(304, headers);
    res.end();
    return;
  }
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : entry.buf);
}

// ---------- HTTP ----------
const ASSET_MIME = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};
const ASSET_FILE_CACHE_MAX_BYTES = 24 * 1024 * 1024;
const ASSET_FILE_CACHE_MAX_ITEM_BYTES = 256 * 1024;
const assetFileCache = new Map();
let assetFileCacheBytes = 0;
const PUBLIC_DIR = path.join(__dirname, 'public');
const STARS_DIR = fs.existsSync(path.join(__dirname, 'stars'))
  ? path.join(__dirname, 'stars')
  : path.join(PUBLIC_DIR, 'stars');
function deleteAssetFileCacheKey(key) {
  const prev = assetFileCache.get(key);
  if (!prev) return;
  assetFileCache.delete(key);
  if (prev.buf) assetFileCacheBytes = Math.max(0, assetFileCacheBytes - prev.buf.length);
}
function setAssetFileCacheEntry(key, entry) {
  deleteAssetFileCacheKey(key);
  const size = entry && entry.buf ? entry.buf.length : 0;
  if (!size || size > ASSET_FILE_CACHE_MAX_ITEM_BYTES || size > ASSET_FILE_CACHE_MAX_BYTES) return;
  while (assetFileCacheBytes + size > ASSET_FILE_CACHE_MAX_BYTES && assetFileCache.size > 0) {
    const oldestKey = assetFileCache.keys().next().value;
    if (oldestKey === undefined) break;
    deleteAssetFileCacheKey(oldestKey);
  }
  assetFileCache.set(key, entry);
  assetFileCacheBytes += size;
}
function getPublicFileEntry(baseDir, relPath) {
  const clean = String(relPath || '').replace(/^\/+/, '');
  if (!clean || clean.includes('..') || clean.includes('\\')) return null;
  if (/^qiaoqiao\/+quiz-bank\.json$/i.test(clean)) return null;
  const full = path.resolve(baseDir, clean);
  if (!full.startsWith(baseDir + path.sep)) return null;
  let st;
  try { st = fs.statSync(full); } catch { return null; }
  if (!st.isFile()) return null;
  const ext = path.extname(full).toLowerCase();
  const ct = ASSET_MIME[ext] || 'application/octet-stream';
  if (st.size > ASSET_FILE_CACHE_MAX_ITEM_BYTES) {
    deleteAssetFileCacheKey(full);
    const hash = crypto.createHash('sha1').update(`${st.size}:${Math.trunc(st.mtimeMs)}`).digest('hex').slice(0, 10);
    return {
      full,
      size: st.size,
      mtimeMs: st.mtimeMs,
      buf: null,
      hash,
      etag: `"${hash}"`,
      ct,
    };
  }
  const cached = assetFileCache.get(full);
  if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) {
    assetFileCache.delete(full);
    assetFileCache.set(full, cached);
    return cached;
  }
  const buf = fs.readFileSync(full);
  const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 10);
  const entry = {
    full,
    size: buf.length,
    mtimeMs: st.mtimeMs,
    buf,
    hash,
    etag: `"${hash}"`,
    ct,
  };
  if (buf.length <= ASSET_FILE_CACHE_MAX_ITEM_BYTES) {
    setAssetFileCacheEntry(full, entry);
  } else {
    deleteAssetFileCacheKey(full);
  }
  return entry;
}
function sendPublicFileEntry(req, res, entry, hasVer, checkInm = false) {
  const baseHeaders = {
    'Content-Type': entry.ct,
    'Cache-Control': hasVer ? 'public, max-age=31536000, immutable' : 'public, max-age=300, must-revalidate',
    'ETag': entry.etag,
  };
  if (checkInm) {
    const rawHash = entry.etag.slice(1, -1);
    const inm = String(req.headers['if-none-match'] || '').trim();
    if (inm && inm.split(',').some((t) => {
      const clean = t.trim().replace(/^W\//, '').replace(/^"|"$/g, '').replace(/-(?:zstd|gzip|br|deflate)$/i, '');
      return clean === rawHash;
    })) {
      res.writeHead(304, baseHeaders);
      res.end();
      return;
    }
  }
  const headers = { ...baseHeaders, 'Content-Length': entry.size };
  if (req.method === 'HEAD') {
    res.writeHead(200, headers);
    res.end();
    return;
  }
  if (entry.buf) {
    res.writeHead(200, headers);
    res.end(entry.buf);
    return;
  }
  const stream = fs.createReadStream(entry.full);
  stream.on('open', () => {
    if (res.destroyed || res.writableEnded) { stream.destroy(); return; }
    res.writeHead(200, headers);
    stream.pipe(res);
  });
  stream.on('error', (err) => {
    if (!res.headersSent) {
      res.writeHead(err && err.code === 'ENOENT' ? 404 : 500, { 'Cache-Control': 'no-store' });
      res.end();
    } else {
      res.destroy();
    }
  });
  res.on?.('close', () => {
    if (!res.writableEnded) stream.destroy();
  });
}
function getAssetEntry(relPath) {
  return getPublicFileEntry(ASSETS_DIR, relPath);
}

const starDirHashCache = new Map();
const STAR_DIR_HASH_TTL_MS = 15 * 1000;
function collectStarFiles(baseDir, relPrefix, exts, out, depth = 0) {
  if (depth > 4) return;
  let entries;
  try {
    entries = fs.readdirSync(baseDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of entries) {
    if (!ent.name || ent.name.startsWith('.')) continue;
    const rel = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
    if (ent.isDirectory()) {
      collectStarFiles(path.join(baseDir, ent.name), rel, exts, out, depth + 1);
    } else if (ent.isFile() && exts.some((x) => ent.name.toLowerCase().endsWith(x))) {
      out.push(rel);
    }
  }
}
function getStarDirHash(slug, exts) {
  const clean = String(slug || '').replace(/[^a-z0-9_-]/gi, '');
  if (!clean) return '0';
  const dir = path.join(STARS_DIR, clean);
  const key = `${clean}:${exts.join(',')}`;
  const now = Date.now();
  const prev = starDirHashCache.get(key);
  if (prev && now - prev.checkedAt < STAR_DIR_HASH_TTL_MS) return prev.hash;
  const names = [];
  collectStarFiles(dir, '', exts, names, 0);
  if (!names.length) return '0';
  names.sort();
  const hasher = crypto.createHash('sha1');
  let sig = '';
  for (const n of names) {
    const e = getPublicFileEntry(STARS_DIR, `${clean}/${n}`);
    if (!e) continue;
    sig += `${n}:${e.hash};`;
  }
  if (prev && prev.sig === sig) {
    prev.checkedAt = now;
    return prev.hash;
  }
  const hash = sig ? hasher.update(sig).digest('hex').slice(0, 10) : '0';
  starDirHashCache.set(key, { sig, hash, checkedAt: now });
  return hash;
}

// The old parent URL is a fixed contract. Never expose the template directory.
const xwFramePath = '/stars/xiaowei/legacy/index.html';
const xwFrameTemplate = await fs.promises.readFile(path.join(PUBLIC_DIR, 'xiaowei-frame.html'), 'utf8');
const xwFrames = new Map(['cards','cheer','club','wall'].map(mode => [
  xwFramePath + '?mode=' + mode + '&v=20261221-xw5',
  Buffer.from(xwFrameTemplate.replace('<head>', '<head><meta name="xiaowei-mode" content="' + mode + '">')),
]));

const pageHtmlCache = new Map();
function getPageHtml(filename, vars) {
  const norm = String(filename || '').replace(/\\/g, '/');
  const full = norm.startsWith('stars/')
    ? path.join(STARS_DIR, norm.slice('stars/'.length))
    : path.join(PUBLIC_DIR, norm);
  const st = fs.statSync(full);
  const resolved = {};
  let sig = `${st.mtimeMs}`;
  for (const [token, assetRel] of Object.entries(vars || {})) {
    let h = '0';
    if (assetRel.startsWith('star-dir:')) {
      h = getStarDirHash(assetRel.slice('star-dir:'.length), ['.js', '.css']);
    } else {
      const e = assetRel.startsWith('stars/')
        ? getPublicFileEntry(STARS_DIR, assetRel.slice('stars/'.length))
        : getAssetEntry(assetRel);
      h = e ? e.hash : '0';
    }
    resolved[token] = h;
    sig += `:${token}=${h}`;
  }
  const prev = pageHtmlCache.get(filename);
  if (prev && prev.sig === sig) return prev;
  let text = fs.readFileSync(full, 'utf8');
  for (const [token, h] of Object.entries(resolved)) {
    text = text.split(token).join(h);
  }
  const buf = Buffer.from(text, 'utf8');
  const etag = '"' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16) + '"';
  const entry = { sig, buf, etag };
  pageHtmlCache.set(filename, entry);
  return entry;
}

function sendHtmlPage(req, res, filename, vars, extraHeaders = null) {
  let entry;
  try {
    entry = getPageHtml(filename, vars);
  } catch {
    sendJson(res, 500, { error: `${filename} missing` });
    return;
  }
  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-cache',
    'ETag': entry.etag,
    ...(extraHeaders || {}),
  };
  const rawHash = entry.etag.slice(1, -1);
  const inm = String(req.headers['if-none-match'] || '').trim();
  if (inm && inm.split(',').some((t) => {
    const clean = t.trim().replace(/^W\//, '').replace(/^"|"$/g, '').replace(/-(?:zstd|gzip|br|deflate)$/i, '');
    return clean === rawHash;
  })) {
    res.writeHead(304, headers);
    res.end();
    return;
  }
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : entry.buf);
}

function sendEntry(req, res, entry, { status = 200, headers = {} } = {}) {
  if (status === 200 && req?.privacyVersion != null && req.privacyVersion !== privacyVersion) {
    observe('privacy.changed');
    sendJson(res, 503, { error: '隐私设置已更新，请重试' }, { 'Retry-After': '1' });
    return;
  }
  sendResponseEntry(req, res, entry, { status, headers });
}

function hasAuthCookie(req) {
  const raw = String(req?.headers?.cookie || '');
  if (!raw) return false;
  return /(?:^|;\s*)(?:nn_member_sid|nn_admin_sid)=/.test(raw);
}

function isLoopbackInternalRequest(req) {
  if (req?.headers?.['x-forwarded-for']) return false;
  const addr = String(req?.socket?.remoteAddress || '').trim();
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

let cosmos = null;
const invalidationBus = createInvalidationBus(db.pool, (msg) => {
  if (!msg || typeof msg !== 'object') return;
  const scope = String(msg.scope || '');
  if (scope === 'privacy') {
    invalidatePrivacyCaches({ broadcast: false });
    cosmos?.handleInvalidation(msg);
  } else if (scope === 'digest') {
    invalidateDigestCaches({ broadcast: false });
  } else {
    cosmos?.handleInvalidation(msg);
  }
}, { log });

cosmos = await createCosmosService({
  db,
  dataDir: DATA_DIR,
  log,
  edgeCache,
  invalidationBus,
  onDigestChange: () => invalidateDigestCaches({ broadcast: true }),
  sendResponse: sendEntry,
  getLiveOverviewToday: async () => {
    const range = getRange('today', '', '', false);
    const overview = await loadOverview(range,false);
    // The community response cannot extend the underlying 30s + 300s window.
    return { ...overview, validUntil:overview.generated_at + 330000 };
  },
  getLivePulse: async () => {
    const range = getRange('today', '', '', false);
    const cacheKey = `cosmos_pulse:${range.from}`;
    const hit = apiCache.getSync(cacheKey);
    if (hit) return hit;
    return apiCache.get(cacheKey, 10000, async () => {
      try {
        const [chatRows, giftRows, hiddenUids, privacyMap] = await Promise.all([
          qAll(
            `SELECT c.room_id, c.ts, c.uid, COALESCE(NULLIF(u.nick, ''), NULLIF(c.nick, ''), '水友') AS nick, c.content
             FROM chats c LEFT JOIN users u ON u.uid = c.uid
             WHERE c.ts >= ? AND char_length(c.content) BETWEEN 2 AND 36 AND ${VERIFY_SQL_C_NOT}
             ORDER BY c.ts DESC LIMIT 160`,
            range.from
          ),
          qAll(
            `SELECT g.room_id, g.ts, g.uid, COALESCE(NULLIF(u.nick, ''), NULLIF(g.nick, ''), '神秘水友') AS nick, g.item_name, g.count, g.amount_fen
             FROM gifts g LEFT JOIN users u ON u.uid = g.uid
             WHERE g.ts >= ? AND g.amount_fen >= 600
             ORDER BY g.ts DESC LIMIT 12`,
            range.from
          ),
          getHiddenUidSet(),
          cosmos.getMemberPrivacyMap(),
        ]);
        const resolvePulseNick = (uid, nick, fallback) => {
          const u = String(uid ?? '');
          if (u && hiddenUids.has(u)) return '神秘水友';
          const pref = u && privacyMap ? privacyMap.get(u) : null;
          if (!pref || !pref.profile_public) return '神秘水友';
          if (pref.leaderboard_visibility === 'public') return String(nick || fallback);
          if (pref.leaderboard_visibility === 'masked') return maskConsumerNick(String(nick || fallback));
          return '神秘水友';
        };
        // Reuse the bounded privacy snapshot: no per-message query, no public UID.
        const pulseDecoration = uid => {
          const u=String(uid ?? '');
          const cosmetics=visibleCosmetics(u,{memberPrivacyMap:privacyMap,hiddenUids});
          if(!cosmetics.length)return {};
          const source=validateAvatarUrl(privacyMap?.get(u)?.huya_avatar);
          return {cosmetics, ...(source?{avatar:'/api/avatar?u='+encodeURIComponent(source)}:{})};
        };
        const seenChat = new Set();
        const byRoom = new Map();
        for (const r of chatRows) {
          const uid = String(r.uid ?? '');
          if (uid && hiddenUids.has(uid)) continue;
          const txt = String(r.content || '').trim();
          if (!txt || /^[\s\p{P}\p{S}]+$/u.test(txt) || isVerificationChat(txt)) continue;
          const rid = String(r.room_id);
          const k = `${rid}|${txt}`;
          if (seenChat.has(k)) continue;
          seenChat.add(k);
          let arr = byRoom.get(rid);
          if (!arr) { arr = []; byRoom.set(rid, arr); }
          if (arr.length < 6) {
            arr.push({
              room_id: rid,
              ts: num(r.ts),
              nick: resolvePulseNick(uid, r.nick, '水友'),
              ...pulseDecoration(uid),
              content: txt,
            });
          }
        }
        const chats = [];
        const roomBuckets = [...byRoom.values()];
        let round = 0;
        while (chats.length < 32) {
          let added = false;
          for (const bucket of roomBuckets) {
            if (round < bucket.length) {
              chats.push(bucket[round]);
              added = true;
              if (chats.length >= 32) break;
            }
          }
          if (!added) break;
          round++;
        }
        const gifts = giftRows.filter((r) => {
          const uid = String(r.uid ?? '');
          return !uid || !hiddenUids.has(uid);
        }).map((r) => ({
          room_id: String(r.room_id),
          ts: num(r.ts),
          nick: resolvePulseNick(r.uid, r.nick, '神秘水友'),
          ...pulseDecoration(r.uid),
          item_name: String(r.item_name || '礼物'),
          count: num(r.count) || 1,
        }));
        return { chats, gifts };
      } catch {
        return { chats: [], gifts: [] };
      }
    }, { stale: 300000 });
  },
  getUserChatCountInRoom: async (uid, roomId) => {
    try {
      const r = await qGet(`SELECT COUNT(*) AS c FROM chats WHERE uid = ? AND room_id = ? AND ${VERIFY_SQL_NOT}`, String(uid), String(roomId));
      return num(r && r.c);
    } catch {
      return 0;
    }
  },
  checkRateLimit,
  checkRateLimitInfo,
  getClientIp,
  onHiddenUidsChange: (opts) => invalidatePrivacyCaches(opts || { clearConsumersBase: true }),
  onPrivacyStateChange: (opts) => invalidatePrivacyCaches(opts),
});

// ---------- 统一 Viewer 上下文 & 6 态隐私投影器（严格方案 C / 选项 A） ----------
async function readWithViewer(req, read) {
  const [raw, viewer] = await Promise.all([read, resolveViewerContext(req)]);
  // Reuse the raw data, but re-project if permissions changed during the read.
  return [raw, req.privacyVersion === privacyVersion ? viewer : await resolveViewerContext(req)];
}

async function resolveGuestViewerContext(req) {
  req.privacyVersion = privacyVersion;
  const [memberPrivacyMap, hiddenUids] = await Promise.all([
    cosmos.getMemberPrivacyMap(),
    getHiddenUidSet(),
  ]);
  const publicProfileUids = new Set();
  const publicNamedProfileUids = new Set();
  if (memberPrivacyMap instanceof Map) {
    for (const [uid, pref] of memberPrivacyMap.entries()) {
      if (pref && pref.profile_public && !hiddenUids.has(uid)) {
        publicProfileUids.add(uid);
        if (pref.leaderboard_visibility === 'public') publicNamedProfileUids.add(uid);
      }
    }
  }
  return {
    admin: null,
    member: null,
    isSuperAdmin: false,
    selfHuyaUid: '',
    revenuePolicy: 'admin_only',
    canSeeRevenue: false,
    memberPrivacyMap: memberPrivacyMap instanceof Map ? memberPrivacyMap : new Map(),
    hiddenUids,
    publicProfileUids,
    publicNamedProfileUids,
  };
}

async function resolveViewerContext(req) {
  req.privacyVersion = privacyVersion;
  const [admin, member, revenuePolicy, memberPrivacyMap, hiddenUids] = await Promise.all([
    cosmos.getAdminFromReq(req),
    cosmos.getMemberFromReq(req),
    cosmos.getRevenuePolicy(),
    cosmos.getMemberPrivacyMap(),
    getHiddenUidSet(),
  ]);
  const isSuperAdmin = Boolean(admin && admin.role === 'super_admin');
  const selfHuyaUid = member && member.huya_uid ? String(member.huya_uid) : '';
  const canSeeRevenue = isSuperAdmin || (revenuePolicy === 'bound_members' && Boolean(selfHuyaUid));
  const publicProfileUids = new Set();
  const publicNamedProfileUids = new Set();
  if (memberPrivacyMap instanceof Map) {
    for (const [uid, pref] of memberPrivacyMap.entries()) {
      if (pref && pref.profile_public && !hiddenUids.has(uid)) {
        publicProfileUids.add(uid);
        if (pref.leaderboard_visibility === 'public') {
          publicNamedProfileUids.add(uid);
        }
      }
    }
  }
  return {
    admin,
    isSuperAdmin,
    member,
    selfHuyaUid,
    revenuePolicy,
    canSeeRevenue,
    memberPrivacyMap: memberPrivacyMap instanceof Map ? memberPrivacyMap : new Map(),
    hiddenUids,
    publicProfileUids,
    publicNamedProfileUids,
  };
}

function canViewUserProfile(targetUid, vctx) {
  const u = String(targetUid ?? '').trim();
  if (!u) return false;
  if (vctx.isSuperAdmin) return true;
  if (vctx.selfHuyaUid && u === vctx.selfHuyaUid) return true;
  if (vctx.hiddenUids && vctx.hiddenUids.has(u)) return false;
  const pref = vctx.memberPrivacyMap ? vctx.memberPrivacyMap.get(u) : null;
  return Boolean(pref && pref.profile_public && pref.leaderboard_visibility === 'public');
}

// Only expose cosmetic IDs for a viewer allowed to see the actual identity.
function visibleCosmetics(uid,vctx) {
  const u=String(uid||'');
  if(!u||!vctx)return [];
  const pref=vctx.memberPrivacyMap?.get(u);
  const self=vctx.selfHuyaUid===u;
  if(!self && (!pref?.profile_public || pref.leaderboard_visibility!=='public' || vctx.hiddenUids?.has(u)))return [];
  return Array.isArray(pref?.cosmetics)?pref.cosmetics:[];
}

function projectLeaderboardAuthor(uid, nick, avatar, rank, vctx, isSingleAward = false) {
  const u = String(uid ?? '').trim();
  const isSelf = Boolean(vctx.selfHuyaUid && u && u === vctx.selfHuyaUid);
  const isHidden = Boolean(u && vctx.hiddenUids && vctx.hiddenUids.has(u));
  if (vctx.isSuperAdmin) {
    return {
      uid: u || null,
      nick: String(nick || '匿名'),
      avatar: normalizeAvatar(avatar),
      verified: Boolean(u && vctx.memberPrivacyMap && vctx.memberPrivacyMap.has(u)),
      anonymous: false,
      clickable: Boolean(u),
      is_self: isSelf,
      ...(isHidden ? { is_hidden: true } : {}),
    };
  }
  if (isSelf) {
    return {
      uid: u,
      nick: String(nick || (vctx.member && vctx.member.huya_nick) || '我'),
      avatar: normalizeAvatar(avatar || (vctx.member && vctx.member.huya_avatar)),
      verified: true,
      anonymous: false,
      clickable: true,
      is_self: true,
      cosmetics: visibleCosmetics(u,vctx),
    };
  }
  const pref = u && vctx.memberPrivacyMap ? vctx.memberPrivacyMap.get(u) : null;
  const vis = pref ? pref.leaderboard_visibility : 'anonymous';
  const profilePublic = Boolean(pref && pref.profile_public && !isHidden);
  if (!pref || vis === 'anonymous') {
    return {
      uid: null,
      nick: isSingleAward ? '神秘水友' : `神秘水友 #${rank}`,
      avatar: '',
      verified: false,
      anonymous: true,
      clickable: false,
      is_self: false,
    };
  }
  if (vis === 'masked') {
    return {
      uid: null,
      nick: maskConsumerNick(String(nick || '水友')),
      avatar: '',
      verified: true,
      anonymous: false,
      clickable: false,
      is_self: false,
    };
  }
  // vis === 'public'
  return {
    uid: profilePublic ? u : null,
    nick: String(nick || '水友'),
    avatar: normalizeAvatar(avatar),
    verified: true,
    anonymous: false,
    clickable: profilePublic,
    cosmetics: visibleCosmetics(u,vctx),
    is_self: false,
  };
}

function projectStreamAuthor(uid, nick, avatar, vctx) {
  const u = String(uid ?? '').trim();
  const isSelf = Boolean(vctx.selfHuyaUid && u && u === vctx.selfHuyaUid);
  const isHidden = Boolean(u && vctx.hiddenUids && vctx.hiddenUids.has(u));
  if (vctx.isSuperAdmin) {
    return {
      uid: u || null,
      nick: String(nick || '匿名'),
      avatar: normalizeAvatar(avatar),
      verified: Boolean(u && vctx.memberPrivacyMap && vctx.memberPrivacyMap.has(u)),
      clickable: Boolean(u),
      is_self: isSelf,
      ...(isHidden ? { is_hidden: true } : {}),
    };
  }
  if (isSelf) {
    return {
      uid: u,
      nick: String(nick || (vctx.member && vctx.member.huya_nick) || '我'),
      avatar: normalizeAvatar(avatar || (vctx.member && vctx.member.huya_avatar)),
      verified: true,
      clickable: true,
      is_self: true,
      cosmetics: visibleCosmetics(u,vctx),
    };
  }
  const pref = u && vctx.memberPrivacyMap ? vctx.memberPrivacyMap.get(u) : null;
  if (!pref || isHidden || !pref.profile_public) {
    return {
      uid: null,
      nick: '神秘水友',
      avatar: '',
      verified: false,
      anonymous: true,
      clickable: false,
      is_self: false,
    };
  }
  const vis = pref.leaderboard_visibility || 'anonymous';
  if (vis === 'public') {
    return {
      uid: u,
      nick: String(nick || '水友'),
      avatar: normalizeAvatar(avatar),
      verified: true,
      anonymous: false,
      clickable: true,
      cosmetics: visibleCosmetics(u,vctx),
      is_self: false,
    };
  }
  if (vis === 'masked') {
    return {
      uid: null,
      nick: maskConsumerNick(String(nick || '水友')),
      avatar: '',
      verified: true,
      anonymous: false,
      clickable: false,
      is_self: false,
    };
  }
  return {
    uid: null,
    nick: '神秘水友',
    avatar: '',
    verified: false,
    anonymous: true,
    clickable: false,
    is_self: false,
  };
}

async function signReplayToken(roomId, tsMs) {
  const secret = await cosmos.getReplayHmacSecret();
  return crypto.createHmac('sha256', secret).update(`${roomId}:${tsMs}`).digest('hex').slice(0, 24);
}

function bossStaffChatsSummary(rooms) {
  const behind = { nick: 'DANK1NG', revenue: null, chats: 0, live: 0 };
  const boss = { nick: 'Karsamzing苏弟', revenue: null, chats: 0, live: 0 };
  const staff = { count: 0, revenue: null, chats: 0, live: 0 };
  let behindActive = 0;
  let bossActive = 0;
  let staffActive = 0;
  for (const r of rooms) {
    const ch = num(r.chats);
    const ac = num(r.active_users);
    const on = num(r.live_seconds) > 0 ? 1 : 0;
    if (r.group === 'boss_behind') {
      behind.nick = r.nick || behind.nick;
      behind.chats += ch;
      behind.live += on;
      behindActive += ac;
    } else if (r.group === 'boss_niuniu') {
      boss.nick = r.nick || boss.nick;
      boss.chats += ch;
      boss.live += on;
      bossActive += ac;
    } else {
      staff.count++;
      staff.chats += ch;
      staff.live += on;
      staffActive += ac;
    }
  }
  const totalChats = behind.chats + boss.chats + staff.chats;
  const totalActive = behindActive + bossActive + staffActive;
  const denom = totalChats > 0 ? totalChats : totalActive;
  const bv = totalChats > 0 ? behind.chats : behindActive;
  const bov = totalChats > 0 ? boss.chats : bossActive;
  const sv = totalChats > 0 ? staff.chats : staffActive;
  behind.share_pct = denom > 0 ? round1((bv / denom) * 100) : 0;
  boss.share_pct = denom > 0 ? round1((bov / denom) * 100) : 0;
  staff.share_pct = denom > 0 ? round1((sv / denom) * 100) : 0;

  let headline = '全员蓄力中，等待开播整活';
  if (denom > 0) {
    if (bv > bov + sv) headline = '黑心大老板热度爆棚，全员瑟瑟发抖';
    else if (sv > bov && sv >= bv) headline = '牛牛员工热度倒反天罡，正在反向撑场！';
    else if (bov >= sv && bov > 0) headline = '苏老板亲自下场扛热度，带头冲锋';
    else headline = '幕后资方与牛牛传媒热度势均力敌';
  } else if (staff.live > 0 && boss.live === 0 && behind.live === 0) {
    headline = '两位老板休假摸鱼，全靠牛牛员工撑场';
  }
  return { behind, boss, staff, headline };
}

function projectOverview(raw, vctx) {
  if (!raw) return null;
  if (vctx.canSeeRevenue) {
    const totalRev = num(raw.totals && raw.totals.revenue);
    const totalChats = num(raw.totals && raw.totals.chats);
    const rooms = (raw.rooms || []).map((r) => ({
      ...r,
      share_pct: totalRev > 0
        ? round1((num(r.revenue) / totalRev) * 100)
        : (totalChats > 0 ? round1((num(r.chats) / totalChats) * 100) : 0),
    }));
    rooms.sort((a, b) => (b.revenue - a.revenue) || (b.chats - a.chats));
    return {
      ...raw,
      revenue_hidden: false,
      boss_vs_staff: bossStaffSummaryFromRooms(rooms),
      rooms,
    };
  }
  // 严格方案 C（选项 A）：彻底置 null 全部金额字段，占比与排序改为弹幕/活跃
  const totalChats = num(raw.totals && raw.totals.chats);
  const totalActive = num(raw.totals && raw.totals.active_users);
  const denom = totalChats > 0 ? totalChats : totalActive;
  const rooms = (raw.rooms || []).map((r) => ({
    ...r,
    revenue: null,
    gift_revenue: null,
    exp_revenue: null,
    revenue_source: null,
    share_pct: denom > 0
      ? round1(((totalChats > 0 ? num(r.chats) : num(r.active_users)) / denom) * 100)
      : 0,
  }));
  rooms.sort((a, b) => (b.chats - a.chats) || (b.active_users - a.active_users));
  const out = {
    ...raw,
    revenue_hidden: true,
    totals: {
      ...raw.totals,
      revenue: null,
      gift_revenue: null,
      exp_revenue: null,
      revenue_source: null,
    },
    boss_vs_staff: bossStaffChatsSummary(rooms),
    rooms,
  };
  if (raw.prev) {
    out.prev = { ...raw.prev, revenue: null };
  }
  if (raw.growth) {
    out.growth = { ...raw.growth, revenue: null };
  }
  return out;
}

function projectRoomDetail(raw, vctx) {
  if (!raw) return null;
  const isSuperAdmin = vctx.isSuperAdmin;
  const canSeeRevenue = vctx.canSeeRevenue;
  const hidden = (!isSuperAdmin && vctx.hiddenUids && vctx.hiddenUids.size) ? vctx.hiddenUids : null;

  const filterHidden = (arr, limit) => {
    const src = hidden ? arr.filter((x) => !hidden.has(String(x.uid ?? ''))) : arr;
    return src.slice(0, limit);
  };

  const { top_gifters_by_count: rawGiftersByCount, ...rawRest } = raw;
  const gifterSource = canSeeRevenue
    ? (raw.top_gifters || [])
    : ((Array.isArray(rawGiftersByCount) && rawGiftersByCount.length) ? rawGiftersByCount : (raw.top_gifters || []));
  const rawGifters = filterHidden(gifterSource, 15);
  if (!canSeeRevenue) {
    rawGifters.sort((a, b) => (b.count - a.count));
  }
  const rawChatters = filterHidden(raw.top_chatters || [], 15);
  const rawGifts = filterHidden(raw.recent_gifts || [], 30);
  const rawChats = filterHidden(raw.recent_chats || [], 50);

  const top_gifters = rawGifters.map((g, idx) => {
    const auth = projectLeaderboardAuthor(g.uid, g.nick, g.avatar, idx + 1, vctx, false);
    return {
      ...auth,
      amount: canSeeRevenue ? g.amount : null,
      spend: canSeeRevenue ? g.spend : null,
      count: g.count,
    };
  });

  const top_chatters = rawChatters.map((c, idx) => {
    const auth = projectLeaderboardAuthor(c.uid, c.nick, c.avatar, idx + 1, vctx, false);
    return {
      ...auth,
      count: c.count,
    };
  });

  const recent_gifts = rawGifts.map((g) => {
    const auth = projectStreamAuthor(g.uid, g.nick, g.avatar, vctx);
    return {
      id: g.id,
      ts: g.ts,
      ...auth,
      item_name: g.item_name,
      count: g.count,
      amount: canSeeRevenue ? g.amount : null,
      kind: g.kind,
      activity_name: g.activity_name,
    };
  });

  const recent_chats = rawChats.map((c) => {
    const auth = projectStreamAuthor(c.uid, c.nick, c.avatar, vctx);
    return {
      id: c.id,
      ts: c.ts,
      ...auth,
      content: c.content,
    };
  });

  const out = {
    ...rawRest,
    revenue_hidden: !canSeeRevenue,
    stats: canSeeRevenue
      ? raw.stats
      : { ...raw.stats, revenue: null, gift_revenue: null, exp_revenue: null, revenue_source: null },
    trend: canSeeRevenue
      ? raw.trend
      : (raw.trend || []).map((pt) => ({ ...pt, revenue: null })),
    top_gifters,
    top_chatters,
    recent_gifts,
    recent_chats,
  };
  if (raw.prev) {
    out.prev = canSeeRevenue ? raw.prev : { ...raw.prev, revenue: null };
  }
  if (raw.growth) {
    out.growth = canSeeRevenue ? raw.growth : { ...raw.growth, revenue: null };
  }
  return out;
}

function projectPk(raw, vctx) {
  if (!raw) return null;
  if (vctx.canSeeRevenue) {
    return { ...raw, revenue_hidden: false };
  }
  const stripStats = (st) => ({
    ...st,
    revenue: null,
    gift_revenue: null,
    exp_revenue: null,
    revenue_source: null,
    revenue_per_hour: null,
  });
  return {
    ...raw,
    revenue_hidden: true,
    a: { ...raw.a, stats: stripStats(raw.a.stats) },
    b: { ...raw.b, stats: stripStats(raw.b.stats) },
    trend: (raw.trend || []).map((pt) => ({ ...pt, a_revenue: null, b_revenue: null })),
  };
}

async function projectDigest(raw, vctx) {
  if (!raw) return null;
  if (!raw.has_data) {
    return { ...raw, revenue_hidden: !vctx.canSeeRevenue };
  }
  const isSuperAdmin = vctx.isSuperAdmin;
  const canSeeRevenue = vctx.canSeeRevenue;
  const hidden = (!isSuperAdmin && vctx.hiddenUids && vctx.hiddenUids.size) ? vctx.hiddenUids : null;
  const pickFirst = (pool, fallback) => {
    const arr = Array.isArray(pool) && pool.length ? pool : (fallback ? [fallback] : []);
    for (const item of arr) {
      if (!hidden || !hidden.has(String(item.uid ?? ''))) return item;
    }
    return null;
  };

  const pools = raw._pools || {};
  const tcRaw = pickFirst(pools.top_chatters, raw.awards && raw.awards.top_chatter);
  const sgRaw = pickFirst(pools.top_single_gifts, raw.awards && raw.awards.top_single_gift);
  const tgRaw = canSeeRevenue
    ? pickFirst(pools.top_gifters, raw.awards && raw.awards.top_gifter)
    : (pickFirst(pools.top_gifters_by_count, null) || pickFirst(pools.top_gifters, raw.awards && raw.awards.top_gifter));

  const topChatter = tcRaw
    ? {
        ...projectLeaderboardAuthor(tcRaw.uid, tcRaw.nick, tcRaw.avatar, 1, vctx, true),
        chats: tcRaw.chats,
        top_room_id: tcRaw.top_room_id,
        top_room_nick: tcRaw.top_room_nick,
      }
    : null;
  const topSingleGift = sgRaw
    ? {
        ts: sgRaw.ts,
        ...projectLeaderboardAuthor(sgRaw.uid, sgRaw.nick, sgRaw.avatar, 1, vctx, true),
        room_id: sgRaw.room_id,
        room_nick: sgRaw.room_nick,
        item_name: sgRaw.item_name,
        count: sgRaw.count,
        amount: canSeeRevenue ? sgRaw.amount : null,
      }
    : null;
  const topGifter = tgRaw
    ? {
        ...projectLeaderboardAuthor(tgRaw.uid, tgRaw.nick, tgRaw.avatar, 1, vctx, true),
        amount: canSeeRevenue ? tgRaw.amount : null,
        count: tgRaw.count,
      }
    : null;

  const rawHighlights = Array.isArray(raw.highlights) ? raw.highlights : [];
  let replayAvailable = true;
  if (rawHighlights.length) {
    const retentionDays = typeof getRetentionDays === 'function' ? await getRetentionDays() : 30;
    const nowMs = Date.now();
    const todayStr = typeof shYmd === 'function' ? shYmd(nowMs) : '';
    replayAvailable = typeof isDigestReplayAvailable === 'function'
      ? isDigestReplayAvailable(raw.date, { todayStr, retentionDays, nowMs })
      : true;
  }
  const highlights = await Promise.all(
    rawHighlights.map(async (ev) => {
      if (!replayAvailable) {
        const { replay_token: _ignoredToken, ...cleanEv } = ev;
        return { ...cleanEv, replay_available: false };
      }
      return {
        ...ev,
        replay_available: true,
        replay_token: await signReplayToken(ev.room_id, ev.ts),
      };
    })
  );

  const clips = Array.isArray(raw.clips) ? raw.clips : [];
  const { _pools, ...rest } = raw;

  if (canSeeRevenue) {
    const totalRev = num(raw.totals && raw.totals.revenue);
    const totalChats = num(raw.totals && raw.totals.chats);
    const ranking = (raw.ranking || []).map((r) => ({
      ...r,
      share_pct: totalRev > 0
        ? round1((num(r.revenue) / totalRev) * 100)
        : (totalChats > 0 ? round1((num(r.chats) / totalChats) * 100) : 0),
    }));
    return {
      ...rest,
      revenue_hidden: false,
      awards: {
        ...raw.awards,
        top_chatter: topChatter,
        top_single_gift: topSingleGift,
        top_gifter: topGifter,
      },
      highlights,
      clips,
      ranking,
    };
  }

  // 无流水模式：重算 ranking share_pct 与 boss_vs_staff（按弹幕），置 null 全部金额
  const totalChats = num(raw.totals && raw.totals.chats);
  const totalActive = (raw.ranking || []).reduce((s, r) => s + num(r.active_users), 0);
  const denom = totalChats > 0 ? totalChats : totalActive;
  const ranking = (raw.ranking || []).map((r) => ({
    ...r,
    revenue: null,
    gift_revenue: null,
    revenue_source: null,
    share_pct: denom > 0
      ? round1(((totalChats > 0 ? num(r.chats) : num(r.active_users)) / denom) * 100)
      : 0,
  }));
  ranking.sort((a, b) => (b.chats - a.chats) || (b.live_seconds - a.live_seconds));
  const topHeatRoom = ranking.find((r) => r.chats > 0) || ranking[0] || null;
  const longestLive = raw.awards && raw.awards.longest_live
    ? {
        ...raw.awards.longest_live,
        revenue: null,
        gift_revenue: null,
        revenue_source: null,
      }
    : null;

  return {
    ...rest,
    revenue_hidden: true,
    totals: {
      ...raw.totals,
      revenue: null,
      gift_revenue: null,
      revenue_source: null,
    },
    boss_vs_staff: bossStaffChatsSummary(ranking),
    awards: {
      ...raw.awards,
      top_revenue: topHeatRoom,
      longest_live: longestLive,
      top_chatter: topChatter,
      top_single_gift: topSingleGift,
      top_gifter: topGifter,
    },
    highlights,
    clips,
    ranking,
  };
}

function safeDecodePathParam(raw) {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

// Check at the last synchronous boundary, including responses projected across
// multiple awaits (search, digest, replay, ledger and the public home pulse).
function sendJson(res, status, body, extraHeaders = null) {
  if (status === 200 && res.req?.privacyVersion != null && res.req.privacyVersion !== privacyVersion) {
    status = 503;
    body = { error: '隐私设置已更新，请重试' };
    extraHeaders = { 'Retry-After':'1' };
    observe('privacy.changed');
  }
  const payload = typeof body === 'string' ? body : (JSON.stringify(body) ?? '');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload, 'utf8'),
    'Cache-Control': res.getHeader('Cache-Control') === 'private, no-store' ? 'private, no-store' : 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    ...(extraHeaders || {}),
  });
  res.end(res.req?.method === 'HEAD' ? undefined : payload);
}

startMetrics('api', log);
const server = http.createServer(async (req, res) => {
  let route = 'other';
  try {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    let pathname = url.pathname;
    if (pathname === '/api/v1' || pathname.startsWith('/api/v1/')) {
      pathname = '/api' + pathname.slice('/api/v1'.length);
    }

    if (pathname.startsWith('/api/')) route = traceRequest(pathname, res, log);
    // 管理员专属接口：迁移自旧 /api/lottery/discover（须在 cosmos.handleRequest 之前拦截）
    if (pathname === '/api/admin/lottery/discover') {
      res.setHeader('Cache-Control', 'private, no-store');
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: 'method not allowed' });
        return;
      }
      const admin = await cosmos.getAdminFromReq(req);
      if (!admin || admin.role !== 'super_admin') {
        sendJson(res, 403, { error: '仅总站长可访问该接口' });
        return;
      }
      const range = getRange(url.searchParams.get('range') || '7d', url.searchParams.get('from'), url.searchParams.get('to'), false);
      const cacheKey = `lottery_discover:${rangeKey(range)}`;
      const payload = await cachedJson(cacheKey, 60000, () => runAnalysis(() => buildLotteryDiscover(range), analysisOptions(range)));
      sendJson(res, 200, payload);
      return;
    }

    if (pathname === '/api/live-wall/rooms') {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: 'method not allowed' }, { Allow: 'GET, HEAD' });
        return;
      }
      const rl = checkRateLimitInfo(getClientIp(req), 'live_wall_rooms_ip', 120, 60000);
      if (!rl.ok) {
        sendJson(res, 429, { error: '请求过于频繁，请稍后再试', retry_after_sec: rl.retryAfterSec }, { 'Retry-After': String(rl.retryAfterSec) });
        return;
      }
      const payload = await liveWallRoomsCache.get('rooms', 10000, loadLiveWallRoomsPayload, { stale: 60000 });
      sendJson(res, 200, payload, { 'Cache-Control': 'public, max-age=10' });
      return;
    }

    if (pathname.startsWith('/api/live-wall/stream/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: 'method not allowed' }, { Allow: 'GET, HEAD' });
        return;
      }
      const rawId = pathname.slice('/api/live-wall/stream/'.length);
      const decodedId = safeDecodePathParam(rawId);
      if (decodedId === null) {
        sendJson(res, 400, { error: '无效的房间号' });
        return;
      }
      const refresh = url.searchParams.get('refresh') === '1';
      const ip = getClientIp(req);
      const rl = checkRateLimitInfo(ip, 'live_wall_stream_ip', 60, 60000);
      if (!rl.ok) {
        sendJson(res, 429, { error: '请求过于频繁，请稍后再试', retry_after_sec: rl.retryAfterSec }, { 'Retry-After': String(rl.retryAfterSec) });
        return;
      }
      if (refresh) {
        const rlf = checkRateLimitInfo(ip, 'live_wall_stream_refresh_ip', 20, 60000);
        if (!rlf.ok) {
          sendJson(res, 429, { error: '刷新过于频繁，请稍后再试', retry_after_sec: rlf.retryAfterSec }, { 'Retry-After': String(rlf.retryAfterSec) });
          return;
        }
      }
      const result = await liveWallService.getStream(decodedId, { refresh });
      if (!result.ok) {
        sendJson(res, result.status, {
          error: result.error,
          ...(result.policy ? { policy: result.policy } : {}),
        });
        return;
      }
      sendJson(res, 200, result.data, { 'Cache-Control': 'public, max-age=15' });
      return;
    }

    // 牛牛宇宙社区与多管理员 API + 上传文件托管（支持 GET/HEAD/POST）
    if (pathname === '/api/cosmos/home' || pathname.startsWith('/api/cosmos/star/')) {
      req.privacyVersion = privacyVersion;
    }
    const cosmosHandled = await cosmos.handleRequest(req, res, url, pathname, sendJson);
    if (cosmosHandled) return;

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { error: 'method not allowed' });
      return;
    }

    if (pathname === '/robots.txt') {
      const body = [
        'User-agent: *',
        'Allow: /',
        'Allow: /star/',
        'Disallow: /data',
        'Disallow: /admin',
        'Disallow: /api/',
        '',
      ].join('\n');
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      });
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    }

    if (pathname === '/data/') {
      res.writeHead(302, { Location: '/data' + (url.search || '') });
      res.end();
      return;
    }

    if (pathname === '/' || pathname === '/cosmos.html') {
      sendHtmlPage(req, res, 'cosmos.html', {
        __V_COSMOS_CSS__: 'cosmos.css',
        __V_COSMOS_JS__: 'cosmos.js',
        __V_HOME_PRO_CSS__: 'home-pro.css',
        __V_HOME_PRO_JS__: 'home-pro.js',
        __V_NN_CORE_JS__: 'nn-core.js',
        __V_MEMBER_UI_JS__: 'member-ui.js',
        __V_COSMOS_BG__: 'cosmos-bg.jpg',
        __V_LOGO__: 'logo.png',
      });
      return;
    }

    if (pathname === '/live-wall' || pathname === '/live-wall/') {
      sendHtmlPage(req, res, 'live-wall.html', {
        __V_COSMOS_CSS__: 'cosmos.css',
        __V_LIVE_WALL_CSS__: 'live-wall.css',
        __V_MPEGTS_JS__: 'mpegts.min.js',
        __V_HUYA_DANMAKU_JS__: 'huya-danmaku.js',
        __V_LIVE_WALL_JS__: 'live-wall.js',
        __V_MEMBER_UI_JS__: 'member-ui.js',
        __V_LOGO__: 'logo.png',
      }, { 'Referrer-Policy': 'no-referrer' });
      return;
    }

    if (pathname === '/wallet' || pathname === '/wallet/') {
      sendHtmlPage(req, res, 'wallet.html', {
        __V_COSMOS_CSS__: 'cosmos.css',
        __V_WALLET_CSS__: 'wallet.css',
        __V_WALLET_JS__: 'wallet.js',
        __V_MEMBER_UI_JS__: 'member-ui.js',
        __V_LOGO__: 'logo.png',
      });
      return;
    }

    if (pathname === '/exam' || pathname === '/exam/') {
      sendHtmlPage(req, res, 'exam.html', {
        __V_COSMOS_CSS__: 'cosmos.css',
        __V_EXAM_CSS__: 'exam.css',
        __V_EXAM_JS__: 'exam.js',
        __V_MEMBER_UI_JS__: 'member-ui.js',
        __V_LOGO__: 'logo.png',
      });
      return;
    }

    if (pathname === '/coin-admin' || pathname === '/coin-admin/' || pathname === '/coin-admin.html') {
      sendHtmlPage(req, res, 'coin-admin.html', {
        __V_ADMIN_COINS_JS__: 'admin-coins.js',
      }, { 'X-Robots-Tag': 'noindex, nofollow' });
      return;
    }

    if (pathname === '/data' || pathname === '/index.html') {
      if (req.method === 'GET' && typeof cosmos.recordSiteVisit === 'function') {
        cosmos.recordSiteVisit(req, getClientIp(req)).catch(() => {});
      }
      sendHtmlPage(req, res, 'index.html', {
        __V_CSS__: 'app.css',
        __V_JS__: 'app.js',
        __V_MEMBER_UI_JS__: 'member-ui.js',
        __V_LOGO__: 'logo.png',
      }, { 'X-Robots-Tag': 'noindex, nofollow, noarchive' });
      return;
    }

    const mStar = pathname.match(/^\/star\/([a-z0-9_-]+)\/?$/i);
    if (mStar) {
      const slug = mStar[1].toLowerCase();
      // DANK1NG & Karsamzing苏弟 直接跳转虎牙直播间
      if (slug === 'dank1ng') {
        res.writeHead(302, { Location: 'https://www.huya.com/10188' });
        res.end();
        return;
      }
      if (slug === 'sudi') {
        res.writeHead(302, { Location: 'https://www.huya.com/116864' });
        res.end();
        return;
      }
      const customHtml = path.join(STARS_DIR, slug, 'index.html');
      if (fs.existsSync(customHtml)) {
        sendHtmlPage(req, res, path.join('stars', slug, 'index.html'), {
          __V_CSS__: `star-dir:${slug}`,
          __V_JS__: `star-dir:${slug}`,
          __V_STAR_MOD_JS__: 'star-modules.js',
          __V_STAR_MOD_CSS__: 'star-modules.css',
          __V_MEMBER_UI_JS__: 'member-ui.js',
          __V_LOGO__: 'logo.png',
        });
        return;
      }
      sendHtmlPage(req, res, 'star.html', {
        __V_STAR_CSS__: 'star.css',
        __V_STAR_JS__: 'star.js',
        __V_LOGO__: 'logo.png',
      });
      return;
    }

    if (pathname === xwFramePath) {
      const frame = xwFrames.get(req.url);
      if (!frame) {
        res.writeHead(404, { 'Cache-Control':'no-store' }).end();
        return;
      }
      res.writeHead(200, {
        'Content-Type':'text/html; charset=utf-8',
        'Cache-Control':'public, max-age=300, must-revalidate',
        'X-Frame-Options':'SAMEORIGIN',
      });
      res.end(req.method === 'HEAD' ? undefined : frame);
      return;
    }
    if (pathname.startsWith('/stars/')) {
      const entry = getPublicFileEntry(STARS_DIR, pathname.slice('/stars/'.length));
      if (!entry) {
        res.writeHead(404, { 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      sendPublicFileEntry(req, res, entry, Boolean(url.searchParams.get('v')), false);
      return;
    }

    if (pathname === '/admin' || pathname === '/admin/') {
      sendHtmlPage(req, res, 'admin.html', {
        __V_ADMIN_CSS__: 'admin.css',
        __V_ADMIN_JS__: 'admin.js',
        __V_LOGO__: 'logo.png',
      }, { 'X-Robots-Tag': 'noindex, nofollow, noarchive' });
      return;
    }

    if (pathname.startsWith('/assets/')) {
      const entry = getAssetEntry(pathname.slice('/assets/'.length));
      if (!entry) {
        res.writeHead(404, { 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      sendPublicFileEntry(req, res, entry, Boolean(url.searchParams.get('v')), true);
      return;
    }

    if (pathname === '/api/health') {
      const hit = healthRespCache.getSync('ok');
      if (hit) {
        sendEntry(req, res, hit);
        return;
      }
      const entry = await healthRespCache.get('ok', 2000, async () =>
        buildResponseEntry(await buildHealth(), { precompress: PRECOMPRESS })
      );
      sendEntry(req, res, entry);
      return;
    }

    if (pathname === '/api/internal/metrics') {
      res.setHeader('Cache-Control', 'private, no-store');
      if (!isLoopbackInternalRequest(req)) {
        sendJson(res, 403, { error: 'forbidden' });
        return;
      }
      const mem = process.memoryUsage();
      sendJson(res, 200, {
        ok: true,
        now: Date.now(),
        uptime_sec: Math.floor(process.uptime()),
        memory_mb: {
          rss: round1(mem.rss / 1048576),
          heap_used: round1(mem.heapUsed / 1048576),
          heap_total: round1(mem.heapTotal / 1048576),
        },
        eventLoopDelay: getEventLoopSnapshot(),
        edgeCache: edgeCache.stats(),
        sessionCache: cosmos.getSessionCacheStats(),
        pgPool: {
          total: db.pool?.totalCount ?? 0,
          idle: db.pool?.idleCount ?? 0,
          waiting: db.pool?.waitingCount ?? 0,
        },
      });
      return;
    }

    if (pathname === '/api/avatar') {
      const ipAv = getClientIp(req);
      if (!checkRateLimit(ipAv, 'avatar', 600, 60 * 1000)) {
        res.writeHead(429, { 'Retry-After': '5' });
        res.end();
        return;
      }
      const targetUrl = validateAvatarUrl(url.searchParams.get('u'));
      if (!targetUrl) {
        res.writeHead(403, { 'Cache-Control': 'public, max-age=300' });
        res.end();
        return;
      }
      const hit = avatarCache.get(targetUrl);
      if (hit) {
        avatarCache.delete(targetUrl);
        avatarCache.set(targetUrl, hit);
        if (Date.now() - hit.fetchedAt > AVATAR_TTL_MS) { fetchAvatarByUrl(targetUrl); }
        sendAvatarEntry(req, res, hit);
        return;
      }
      fetchAvatarByUrl(targetUrl).then((e) => sendAvatarEntry(req, res, e)).catch(() => sendAvatarEntry(req, res, null));
      return;
    }

    const ma = pathname.match(/^\/api\/room-avatar\/([^/]+)$/);
    if (ma) {
      const roomId = safeDecodePathParam(ma[1]);
      if (roomId === null) {
        sendJson(res, 400, { error: 'invalid room id' });
        return;
      }
      const ipAv = getClientIp(req);
      if (!checkRateLimit(ipAv, 'avatar', 300, 60 * 1000)) {
        res.writeHead(429, { 'Retry-After': '5' });
        res.end();
        return;
      }
      const cachedUrl = getCachedRoomAvatarUrlSync(roomId);
      if (cachedUrl !== undefined) {
        if (!cachedUrl) { sendAvatarEntry(req, res, null); return; }
        const hit = avatarCache.get(cachedUrl);
        if (hit && Date.now() - hit.fetchedAt <= AVATAR_TTL_MS) {
          sendAvatarEntry(req, res, hit);
          return;
        }
      }
      fetchRoomAvatar(roomId).then((e) => sendAvatarEntry(req, res, e)).catch(() => sendAvatarEntry(req, res, null));
      return;
    }

    const ip = getClientIp(req);
    if (!checkRateLimit(ip, 'api', 180, 60 * 1000)) {
      sendJson(res, 429, { error: 'too many requests' }, { 'Retry-After': '10' });
      return;
    }

    if (pathname === '/api/overview') {
      const range = rangeFromSearchParams(url.searchParams);
      const compare = wantCompare(url.searchParams);
      if (!hasAuthCookie(req)) {
        const ttl = range.closed ? 600000 : range.key === 'today' ? 30000 : 45000;
        const pubKey = `pub_overview:${rangeKey(range)}:${Number(compare)}:${privacyVersion}`;
        const isEdgeToday = range.key === 'today' && !compare;
        const hit = apiCache.getSync(pubKey);
        if (hit) {
          sendEntry(req, res, hit);
          return;
        }
        const entry = await apiCache.get(pubKey, ttl, async () => {
          const [raw, vctx] = await Promise.all([loadOverview(range, compare), resolveGuestViewerContext(req)]);
          const v = req.privacyVersion === privacyVersion ? vctx : await resolveGuestViewerContext(req);
          const built = buildResponseEntry(projectOverview(raw, v), { precompress: PRECOMPRESS });
          if (isEdgeToday && req.privacyVersion === privacyVersion) edgeCache.write('overview-today', built);
          return built;
        }, { stale: Math.max(ttl * 10, 300000) });
        sendEntry(req, res, entry);
        return;
      }
      const [raw, vctx] = await readWithViewer(req,
        loadOverview(range,compare));
      sendJson(res, 200, projectOverview(raw, vctx));
      return;
    }

    if (pathname === '/api/group/gifters') {
      const vctx = await resolveViewerContext(req);
      if (!vctx.isSuperAdmin) {
        sendJson(res, 403, { error: '仅总站长可访问该接口' });
        return;
      }
      const range = rangeFromSearchParams(url.searchParams);
      const group = String(url.searchParams.get('group') || 'all').trim() || 'all';
      const limit = url.searchParams.get('limit');
      const ttl = range.closed ? 300000 : 15000;
      const cacheKey = `grp_gifters:${group}:${rangeKey(range)}:${limit || 30}`;
      const payload = await cachedJson(cacheKey, ttl, () => runAnalysis(() => buildGroupGifters(range, group, limit), analysisOptions(range)));
      sendJson(res, 200, payload);
      return;
    }

    if (pathname === '/api/highlights') {
      const range = rangeFromSearchParams(url.searchParams);
      const room = String(url.searchParams.get('room') || '').trim();
      const roomFilter = room && room !== 'all' ? room : null;
      const limit = url.searchParams.get('limit');
      const sort = url.searchParams.get('sort') === 'peak' ? 'peak' : 'time';
      const ttl = range.closed ? 600000 : 30000;
      const cacheKey = `highlights:${rangeKey(range)}:${roomFilter || 'all'}:${limit || 30}:${sort}`;
      const raw = await cachedRaw(cacheKey, ttl, () => buildHighlights(range, { roomId: roomFilter, limit, sort }), analysisOptions(range));
      const items = await Promise.all(
        (raw.items || []).map(async (ev) => ({
          ...ev,
          replay_token: await signReplayToken(ev.room_id, ev.ts),
        }))
      );
      sendJson(res, 200, { ...raw, items });
      return;
    }

    if (pathname === '/api/highlights/replay') {
      const room = String(url.searchParams.get('room') || '').trim();
      const tsMs = parsePositiveInt(url.searchParams.get('ts'));
      if (!room || !tsMs) {
        sendJson(res, 400, { error: 'room and ts are required' });
        return;
      }
      const vctx = await resolveViewerContext(req);
      if (!vctx.isSuperAdmin) {
        const provided = String(url.searchParams.get('token') || '').trim();
        const expected = await signReplayToken(room, tsMs);
        const bufA = Buffer.from(provided, 'utf8');
        const bufB = Buffer.from(expected, 'utf8');
        if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
          sendJson(res, 403, { error: '高光回放令牌无效，请从高光列表打开', code: 'INVALID_REPLAY_TOKEN' });
          return;
        }
      }
      const winSec = url.searchParams.get('window_sec');
      const replay = await runAnalysis(() => buildHighlightReplay(room, tsMs, winSec, vctx), { long: false });
      if (!replay) {
        sendJson(res, 404, { error: 'room not found' });
        return;
      }
      sendJson(res, 200, replay);
      return;
    }

    if (pathname === '/api/attendance') {
      const room = String(url.searchParams.get('room') || '').trim();
      const roomFilter = room && room !== 'all' ? room : null;
      const days = clampInt(url.searchParams.get('days'), 60, 7, 180);
      const cacheKey = `attendance:${roomFilter || 'all'}:${days}`;
      const payload = await cachedJson(cacheKey, 30000, () => runAnalysis(() => buildAttendance(roomFilter, days), { long: days > 30 }));
      if (payload === 'null') {
        apiCache.delete(cacheKey);
        sendJson(res, 404, { error: 'room not found' });
        return;
      }
      sendJson(res, 200, payload);
      return;
    }

    if (pathname === '/api/pk') {
      const a = String(url.searchParams.get('a') || '').trim();
      const b = String(url.searchParams.get('b') || '').trim();
      if (!a || !b) {
        sendJson(res, 400, { error: 'a and b room_id are required' });
        return;
      }
      if (a === b) {
        sendJson(res, 400, { error: 'cannot compare the same room with itself' });
        return;
      }
      const range = rangeFromSearchParams(url.searchParams);
      const ttl = range.closed ? 300000 : 45000;
      const cacheKey = `pk:${a}:${b}:${rangeKey(range)}`;
      const [raw, vctx] = await readWithViewer(req,
        cachedRaw(cacheKey, ttl, () => buildPk(a, b, range), analysisOptions(range)));
      if (!raw) {
        rawCache.delete(cacheKey);
        sendJson(res, 404, { error: 'room not found' });
        return;
      }
      sendJson(res, 200, projectPk(raw, vctx));
      return;
    }

    if (pathname === '/api/digest') {
      const dateParam = String(url.searchParams.get('date') || '').trim();
      const todayStr = shYmd(Date.now());
      const targetDate = dateParam || todayStr;
      if (!parseDateParam(targetDate)) {
        sendJson(res,400,{ error:'invalid date format, expected YYYY-MM-DD' });
        return;
      }
      const ttl = targetDate === todayStr ? 30000 : 300000;
      const cacheKey = `digest:${targetDate}:${todayStr}`;
      if (!hasAuthCookie(req)) {
        const pubKey = `pub_digest:${targetDate}:${todayStr}:${privacyVersion}`;
        const isEdgeDefault = !dateParam;
        const hit = apiCache.getSync(pubKey);
        if (hit) {
          sendEntry(req, res, hit);
          return;
        }
        const entry = await apiCache.get(pubKey, ttl, async () => {
          const [raw, vctx] = await Promise.all([
            cachedRaw(cacheKey, ttl, () => buildDigest(targetDate)),
            resolveGuestViewerContext(req),
          ]);
          if (!raw) {
            rawCache.delete(cacheKey);
            return null;
          }
          const v = req.privacyVersion === privacyVersion ? vctx : await resolveGuestViewerContext(req);
          const built = buildResponseEntry(await projectDigest(raw, v), { precompress: PRECOMPRESS });
          if (isEdgeDefault && req.privacyVersion === privacyVersion) edgeCache.write('digest', built);
          return built;
        }, { stale: Math.max(ttl * 10, 300000) });
        if (!entry) {
          sendJson(res, 400, { error: 'invalid date format, expected YYYY-MM-DD' });
          return;
        }
        sendEntry(req, res, entry);
        return;
      }
      const [raw, vctx] = await readWithViewer(req,
        cachedRaw(cacheKey, ttl, () => buildDigest(targetDate)));
      if (!raw) {
        rawCache.delete(cacheKey);
        sendJson(res, 400, { error: 'invalid date format, expected YYYY-MM-DD' });
        return;
      }
      sendJson(res, 200, await projectDigest(raw, vctx));
      return;
    }

    if (pathname === '/api/consumers') {
      const range = rangeFromSearchParams(url.searchParams, true);
      const group = String(url.searchParams.get('group') || 'all').trim() || 'all';
      const q = Array.from(String(url.searchParams.get('q') || '').trim()).slice(0, 30).join('');
      const sortRaw = String(url.searchParams.get('sort') || '').trim();
      const sort = ['spend', 'output', 'profit', 'loss', 'roi_desc', 'roi_asc', 'count'].includes(sortRaw) ? sortRaw : '';
      const page = clampInt(url.searchParams.get('page'), 1, 1, 500);
      const pageSize = clampInt(url.searchParams.get('page_size'), 50, 1, 100);
      if (q && !checkRateLimit(ip, 'search', 60, 60 * 1000)) {
        sendJson(res, 429, { error: 'search rate limit exceeded' }, { 'Retry-After': '10' });
        return;
      }
      if (!hasAuthCookie(req) && !q) {
        const ttl = range.closed ? 600000 : 60000;
        const pubKey = `pub_consumers:${rangeKey(range)}:${group}:${sort}:${page}:${pageSize}:${privacyVersion}`;
        const isEdge7d = range.key === '7d' && group === 'all' && !sort && page === 1 && pageSize === 50;
        const hit = apiCache.getSync(pubKey);
        if (hit) {
          sendEntry(req, res, hit);
          return;
        }
        const entry = await apiCache.get(pubKey, ttl, async () => {
          const vctx = await resolveGuestViewerContext(req);
          const data = await buildConsumers(range, { group, q, sort, page, pageSize }, vctx);
          const built = buildResponseEntry(data, { precompress: PRECOMPRESS });
          if (isEdge7d && req.privacyVersion === privacyVersion) edgeCache.write('consumers-7d', built);
          return built;
        }, { stale: range.closed ? 1800000 : 300000 });
        sendEntry(req, res, entry);
        return;
      }
      const vctx = await resolveViewerContext(req);
      sendJson(res, 200, await buildConsumers(range, { group, q, sort, page, pageSize }, vctx));
      return;
    }

    if (pathname === '/api/member/ledger') {
      res.setHeader('Cache-Control', 'private, no-store');
      const vctx = await resolveViewerContext(req);
      if (!vctx.member) {
        sendJson(res, 401, { error: '请先登录水友账号' });
        return;
      }
      if (!vctx.selfHuyaUid) {
        sendJson(res, 400, { error: '请先绑定虎牙账号' });
        return;
      }
      const range = rangeFromSearchParams(url.searchParams, true);
      const room = String(url.searchParams.get('room') || '').trim() || null;
      const group = String(url.searchParams.get('group') || 'all').trim() || 'all';
      const sort = url.searchParams.get('sort') === 'output' ? 'output' : 'spend';
      const chatBeforeId = url.searchParams.get('chat_before_id');
      const chatBeforeTs = url.searchParams.get('chat_before_ts');
      const giftBeforeId = url.searchParams.get('gift_before_id');
      const chatLimit = url.searchParams.get('chat_limit');
      const giftLimit = url.searchParams.get('gift_limit');
      const chatQ = url.searchParams.get('q');
      const canCacheLedger = !chatBeforeId && !chatBeforeTs && !giftBeforeId && !chatQ;
      const computeLedger = async () => {
        if (!room) {
          const user_detail = await buildUserDetail(vctx.selfHuyaUid, range, {
            roomId: null,
            chatBeforeId,
            chatBeforeTs,
            giftBeforeId,
            chatLimit,
            giftLimit,
            chatQ,
            vctx,
          });
          const consumer_detail = await buildConsumerDetail(vctx.selfHuyaUid, range, {
            group,
            sort,
            vctx,
            preloadedUserFull: user_detail,
          });
          return { user_detail, consumer_detail };
        }
        const [user_detail, consumer_detail] = await Promise.all([
          buildUserDetail(vctx.selfHuyaUid, range, {
            roomId: room,
            chatBeforeId,
            chatBeforeTs,
            giftBeforeId,
            chatLimit,
            giftLimit,
            chatQ,
            vctx,
          }),
          buildConsumerDetail(vctx.selfHuyaUid, range, { group, sort, vctx }),
        ]);
        return { user_detail, consumer_detail };
      };
      let ledgerData;
      const runLedger = () => runAnalysis(computeLedger, analysisOptions(range));
      if (canCacheLedger && req.privacyVersion === privacyVersion) {
        const lKey = `ledger:${vctx.selfHuyaUid}:${rangeKey(range)}:${room || 'all'}:${group}:${sort}:${chatLimit || ''}:${giftLimit || ''}`;
        const lTtl = range.closed ? 60000 : 30000;
        ledgerData = await cachedLedger(lKey, lTtl, runLedger);
      } else {
        ledgerData = await runLedger();
      }
      sendJson(res, 200, {
        member: vctx.member,
        range: { key: range.key, from: range.from, to: range.to, label: range.label },
        user_detail: ledgerData.user_detail,
        consumer_detail: ledgerData.consumer_detail,
      });
      return;
    }

    const mc = pathname.match(/^\/api\/consumer\/([^/]+)$/);
    if (mc) {
      const uid = safeDecodePathParam(mc[1]);
      if (uid === null) {
        sendJson(res, 400, { error: 'invalid user id' });
        return;
      }
      const vctx = await resolveViewerContext(req);
      if (!canViewUserProfile(uid, vctx)) {
        sendJson(res, 403, { error: '该水友未开启个人档案公开展示', code: 'PRIVACY_PROTECTED' });
        return;
      }
      const range = rangeFromSearchParams(url.searchParams, true);
      const group = String(url.searchParams.get('group') || 'all').trim() || 'all';
      const sort = url.searchParams.get('sort') === 'output' ? 'output' : 'spend';
      const detail = await runAnalysis(() => buildConsumerDetail(uid, range, { group, sort, vctx }), analysisOptions(range));
      if (!detail) {
        sendJson(res, 404, { error: 'consumer not found' });
        return;
      }
      sendJson(res, 200, detail);
      return;
    }

    if (pathname === '/api/lottery/discover') {
      sendJson(res, 403, { error: '接口已迁移至管理员后台' });
      return;
    }

    if (pathname === '/api/users') {
      if (!checkRateLimit(ip, 'search', 60, 60 * 1000)) {
        sendJson(res, 429, { error: 'search rate limit exceeded' }, { 'Retry-After': '10' });
        return;
      }
      const range = rangeFromSearchParams(url.searchParams, true);
      const room = String(url.searchParams.get('room') || '').trim() || null;
      const vctx = await resolveViewerContext(req);
      sendJson(res, 200, await runAnalysis(() => searchUsers(range, url.searchParams.get('q'), room, vctx), analysisOptions(range)));
      return;
    }

    if (pathname === '/api/chats/search') {
      if (!checkRateLimit(ip, 'search', 60, 60 * 1000)) {
        sendJson(res, 429, { error: 'search rate limit exceeded' }, { 'Retry-After': '10' });
        return;
      }
      const range = rangeFromSearchParams(url.searchParams, true);
      const room = String(url.searchParams.get('room') || '').trim() || null;
      const beforeId = url.searchParams.get('before_id');
      const limit = url.searchParams.get('limit');
      const vctx = await resolveViewerContext(req);
      sendJson(res, 200, await runAnalysis(() => searchChats(range, url.searchParams.get('q'), { roomId: room, beforeId, limit, vctx }), analysisOptions(range)));
      return;
    }

    const mu = pathname.match(/^\/api\/user\/([^/]+)$/);
    if (mu) {
      const uid = safeDecodePathParam(mu[1]);
      if (uid === null) {
        sendJson(res, 400, { error: 'invalid user id' });
        return;
      }
      const vctx = await resolveViewerContext(req);
      if (!canViewUserProfile(uid, vctx)) {
        sendJson(res, 403, { error: '该水友未开启个人档案公开展示', code: 'PRIVACY_PROTECTED' });
        return;
      }
      const range = rangeFromSearchParams(url.searchParams, true);
      const room = String(url.searchParams.get('room') || '').trim() || null;
      const detail = await runAnalysis(() => buildUserDetail(uid, range, {
        roomId: room,
        chatBeforeId: url.searchParams.get('chat_before_id'),
        chatBeforeTs: url.searchParams.get('chat_before_ts'),
        giftBeforeId: url.searchParams.get('gift_before_id'),
        chatLimit: url.searchParams.get('chat_limit'),
        giftLimit: url.searchParams.get('gift_limit'),
        chatQ: url.searchParams.get('q'),
        vctx,
      }), analysisOptions(range));
      if (!detail) {
        sendJson(res, 404, { error: 'user not found' });
        return;
      }
      sendJson(res, 200, detail);
      return;
    }

    const m = pathname.match(/^\/api\/room\/([^/]+)$/);
    if (m) {
      const roomId = safeDecodePathParam(m[1]);
      if (roomId === null) {
        sendJson(res, 400, { error: 'invalid room id' });
        return;
      }
      const range = rangeFromSearchParams(url.searchParams);
      const compare = wantCompare(url.searchParams);
      const ttl = range.closed ? 300000 : 45000;
      const cacheKey = `room:${roomId}:${rangeKey(range)}:${compare ? 1 : 0}`;
      const [raw, vctx] = await readWithViewer(req,
        cachedRaw(cacheKey, ttl, () => buildRoomDetail(roomId, range, { compare }), analysisOptions(range)));
      if (!raw) {
        rawCache.delete(cacheKey);
        sendJson(res, 404, { error: 'room not found' });
        return;
      }
      sendJson(res, 200, projectRoomDetail(raw, vctx));
      return;
    }

    sendJson(res, 404, { error: 'not found' });
  } catch (e) {
    if (e instanceof AnalysisBusy) {
      if (!res.headersSent) {
        sendJson(res, 503, { error: '统计服务繁忙，请稍后重试' }, { 'Retry-After':'3' });
      } else {
        res.destroy();
      }
      return;
    }
    log('[http] request failed ' + JSON.stringify({route,code:errorCode(e)}));
    if (!res.headersSent) {
      sendJson(res, 500, { error: 'internal error' });
    } else {
      res.destroy();
    }
  }
});

server.requestTimeout = 35000;
server.headersTimeout = 76000;
server.keepAliveTimeout = 75000;

let shuttingDown = false;
let digestSnapshotTimer = null;
function shutdown(sig) {
  if (shuttingDown) return;
  shuttingDown = true;
  log(`[main] ${sig} received, closing http server`);
  clearInterval(rateCleanTimer);
  if (digestSnapshotTimer) clearInterval(digestSnapshotTimer);
  server.close(async () => {
    try { if (typeof stopMetrics === 'function') stopMetrics(); } catch {}
    try { cosmos.close(); } catch {}
    try { if (typeof invalidationBus !== 'undefined') await invalidationBus.close(); } catch {}
    try { await db.pool.end(); } catch {}
    process.exit(0);
  });
  server.closeIdleConnections?.();
  setTimeout(async () => {
    try { if (typeof stopMetrics === 'function') stopMetrics(); } catch {}
    try { cosmos.close(); } catch {}
    try { if (typeof invalidationBus !== 'undefined') await invalidationBus.close(); } catch {}
    try { await db.pool.end(); } catch {}
    process.exit(0);
  }, 5000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

async function ensureYesterdayDigestSnapshot() {
  try {
    const now = Date.now();
    const todayStr = shYmd(now);
    const todayStart = shDayStartMs(todayStr);
    if (now < todayStart + SNAPSHOT_SETTLE_DELAY_MS) return;
    const yesterdayStr = shYmd(todayStart - 1000);
    const existing = await qGet('SELECT 1 AS ok FROM daily_digest_snapshots WHERE day = ?', yesterdayStr);
    if (existing) return;
    await runAnalysis(() => buildDigest(yesterdayStr), { long: false, optional: true });
    log(`[digest-snapshot] ensured snapshot for ${yesterdayStr}`);
  } catch (e) {
    if (!(e instanceof AnalysisBusy)) {
      log(`[digest-snapshot] ensure failed code=${errorCode(e)}`);
    }
  }
}

async function warmHotCaches() {
  try {
    const today = getRange('today', null, null, false);
    const r7d = getRange('7d', null, null, false);
    const allRooms = (await getRooms()).map(roomBase);
    const nickMap = new Map(allRooms.map((r) => [String(r.room_id), String(r.nick || r.room_id)]));
    await loadOverview(today,true,true);
    await getConsumersBaseCached(today, 'all', null, nickMap,true);
    await getConsumersBaseCached(r7d, 'all', null, nickMap,true);
    const todayStr = shYmd(Date.now());
    await cachedRaw(`digest:${todayStr}:${todayStr}`, 30000, () => buildDigest(todayStr), {optional:true});
    await ensureYesterdayDigestSnapshot();
    log('[cache] warmed raw hot caches (overview, consumersBase today/7d, digest)');
  } catch (e) {
    log(e instanceof AnalysisBusy ? '[cache] warm skipped: busy' : '[cache] warm failed code='+errorCode(e));
  }
}

server.listen(PORT, HOST, () => {
  log(`[main] server listening on http://${HOST}:${PORT} db=postgresql pg_trgm=true`);
  warmRoomAvatars();
  setInterval(warmRoomAvatars, AVATAR_TTL_MS).unref();
  digestSnapshotTimer = setInterval(ensureYesterdayDigestSnapshot, HOUR_MS);
  digestSnapshotTimer.unref();
  setTimeout(warmHotCaches, 1500).unref();
});
