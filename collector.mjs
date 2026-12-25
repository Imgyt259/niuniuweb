import { maintenanceQueue, queueMonitor, startMetrics, errorCode } from './runtime.mjs';
// 虎牙弹幕 / 礼物 / 在线人数采集进程（常驻，无端口，PostgreSQL 16 异步连接池）
// 用法: node collector.mjs [--rooms 485503,339124]
// 环境变量: DATABASE_URL、KEEP_CHAT_DAYS（默认30）、KEEP_SAMPLE_DAYS（默认14）、KEEP_SESSION_DAYS（默认90）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Taf } from 'huya-danma-listener/lib.js';
import toArrayBuffer from 'to-arraybuffer';
import WebSocket from 'ws';
import { createDbPool, initPgSchema } from './db.mjs';
import { loadRoomsConfig } from './config-loader.mjs';
import { R } from './jce.mjs';
import * as rollupMod from './rollup.mjs';
import * as partitionsMod from './migrate-phase3-partitions.mjs';
import { calculateGuardBilling } from './spending.mjs';

const { formatYmd, isVerificationChat, rollupDay } = rollupMod;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UA = 'Mozilla/5.0 (Linux; Android 10)';
const DATA_DIR = process.env.DATA_DIR || '/opt/niuniu-dev/data';
const META_INTERVAL_MS = 45 * 1000;
const META_JITTER_MS = 10 * 1000;
const KEEP_CHAT_DAYS = Math.max(1, Number(process.env.KEEP_CHAT_DAYS || 30));
const KEEP_SAMPLE_DAYS = Math.max(1, Number(process.env.KEEP_SAMPLE_DAYS || 14));
const KEEP_SESSION_DAYS = Math.max(7, Number(process.env.KEEP_SESSION_DAYS || 90));
const KEEP_USER_DAYS = Math.max(KEEP_CHAT_DAYS, Number(process.env.KEEP_USER_DAYS || 30));
const DAY_MS = 24 * 60 * 60 * 1000;

const FLUSH_INTERVAL_MS = 500;
const FLUSH_MAX_BATCH = 500;
const QUEUE_HARD_LIMIT = 20000;
const WS_HEARTBEAT_INTERVAL_MS = 15 * 1000;
const WS_HEARTBEAT_TIMEOUT_MS = 10 * 1000;
const WS_APP_LIVENESS_TIMEOUT_MS = 90 * 1000;
const WS_CONNECT_TIMEOUT_MS = 15 * 1000;
const WS_RECYCLE_MIN_MS = 20 * 60 * 1000;
const WS_RECYCLE_MAX_MS = 30 * 60 * 1000;
const WS_RECYCLE_RETRY_MS = 30 * 1000;
const WS_OVERLAP_MS = 2000;
const WS_SUB_ACK_TIMEOUT_MS = 5000;
const HEARTBEAT_FILE = '/tmp/collector.hb';

function nextRecycleMs() {
  return WS_RECYCLE_MIN_MS + Math.floor(Math.random() * (WS_RECYCLE_MAX_MS - WS_RECYCLE_MIN_MS));
}

function nextMetaIntervalMs() {
  return META_INTERVAL_MS + Math.floor((Math.random() * 2 - 1) * META_JITTER_MS);
}

function log(msg) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 参数 ----------
function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--rooms' && argv[i + 1]) out.rooms = argv[++i];
    else if (a === '--db' && argv[i + 1]) out.db = argv[++i];
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));
const DB_PATH = args.db ? path.resolve(args.db) : path.join(DATA_DIR, 'niuniu.db');

// ---------- 配置（优先 NNCM_CONFIG_PATH -> DATA_DIR/config.json -> 应用目录 config.json；生产模式禁止回退示例配置） ----------
const configLoaded = loadRoomsConfig({ appDir: __dirname, dataDir: DATA_DIR });
const configRooms = configLoaded.rooms;
if (configLoaded.isExample) {
  log('[main] notice: config.json not found, loaded config.example.json (copy config.example.json -> config.json for production)');
} else {
  log(`[main] loaded config source=${configLoaded.source} rooms=${configRooms.length}`);
}
const configByRoom = new Map(configRooms.map((r) => [String(r.room), r]));
let roomIds = args.rooms
  ? args.rooms.split(',').map((s) => s.trim()).filter(Boolean)
  : configRooms.map((r) => String(r.room));
roomIds = [...new Set(roomIds)];

// ---------- 数据库（PostgreSQL 16 异步连接池） ----------
const db = createDbPool({ max: Number(process.env.PG_POOL_MAX || 6) });
await initPgSchema(db);

const STARTED_AT = Date.now();
await db.qRun("INSERT INTO meta(key, value) VALUES ('collection_started_at', ?) ON CONFLICT(key) DO NOTHING", String(STARTED_AT));
await db.qRun("INSERT INTO meta(key, value) VALUES ('retention_days', ?) ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value", String(KEEP_CHAT_DAYS));

// 心跳：Docker healthcheck + /api/health 用
async function beat() {
  try {
    const now = Date.now();
    await db.qRun(
      "INSERT INTO meta(key, value) VALUES ('collector_heartbeat', ?) ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value",
      String(now)
    );
    try {
      fs.writeFileSync(HEARTBEAT_FILE, String(now) + '\n');
    } catch {}
  } catch (e) {
    log(`[beat] error: ${errorCode(e)}`);
  }
}
await beat();
const beatTimer = setInterval(beat, 20 * 1000);

const toStr = (v) => (v == null ? '' : Buffer.isBuffer(v) ? v.toString('utf8') : String(v));
const toAvatar = (v) => {
  const s = toStr(v).trim();
  if (!s) return '';
  if (/^http:\/\//i.test(s)) return 'https://' + s.slice(7);
  return /^https:\/\//i.test(s) ? s : '';
};

function resolveGuardBilling(unitFen, openDays) {
  if (typeof calculateGuardBilling === 'function') {
    return calculateGuardBilling(unitFen, openDays);
  }
  const unit = Math.max(0, Number(unitFen) || 0);
  const days = Number(openDays) || 30;
  if (days > 0 && days < 30) {
    return { count: 1, amountFen: Math.round((unit * days) / 30) };
  }
  const months = Math.max(1, Math.floor(days / 30));
  return { count: months, amountFen: unit * months };
}

const SKETCH_STOP_WORDS = new Set([
  '的', '了', '吗', '呢', '吧', '啊', '呀', '哦', '嗯', '哈', '呵', '嘛', '么',
  '我', '你', '他', '她', '它', '们', '这', '那', '是', '在', '有', '不', '就',
  '都', '也', '还', '把', '被', '给', '到', '说', '去', '来', '看', '个', '一',
]);

function normalizeSketchToken(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  s = s.replace(/[\uA980-\uA9DF\u200B-\u200F\uFE0E\uFE0F]/g, '');
  s = s.replace(/[\s~～!！?？.,。，、;；:：'"“”‘’()（）\[\]【】<>《》\-—_+=/\\|]+/g, ' ').trim();
  if (!s) return '';
  s = s.replace(/(.)\1{2,}/g, (m, ch) => (ch === '6' ? '666' : ch + ch));
  return s;
}

function formatBeijingYmd(ts) {
  const d = new Date(ts + 8 * 3600 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

class SpaceSavingSketch {
  constructor(capacity = 200) {
    this.capacity = Math.max(1, capacity);
    this.entries = new Map();
  }
  observeToken(rawText) {
    if (!rawText) return;
    const key = rawText.toLowerCase();
    const existing = this.entries.get(key);
    if (existing) {
      existing.count++;
      return;
    }
    if (this.entries.size < this.capacity) {
      this.entries.set(key, { text: rawText, count: 1, err: 0 });
      return;
    }
    let minKey = null;
    let minCount = Infinity;
    for (const [k, v] of this.entries) {
      if (v.count < minCount) {
        minCount = v.count;
        minKey = k;
        if (minCount <= 1) break;
      }
    }
    if (minKey !== null) this.entries.delete(minKey);
    this.entries.set(key, { text: rawText, count: minCount + 1, err: minCount });
  }
  observeMessage(raw) {
    if (isVerificationChat(raw)) return;
    const norm = normalizeSketchToken(raw);
    if (!norm) return;
    const chars = Array.from(norm);
    if (chars.length === 1 && SKETCH_STOP_WORDS.has(norm)) return;
    if (chars.length <= 10) {
      this.observeToken(norm);
    } else {
      for (const part of norm.split(' ')) {
        const pc = Array.from(part);
        if (pc.length < 2 || pc.length > 8) continue;
        this.observeToken(part);
      }
    }
  }
  top(n = 3) {
    const out = [];
    for (const v of this.entries.values()) {
      if (v.count >= 2 && (v.count - v.err) >= 2 && !SKETCH_STOP_WORDS.has(v.text)) out.push(v);
    }
    out.sort((a, b) => (b.count - a.count) || (b.text.length - a.text.length));
    return out.slice(0, n);
  }
  topKeyword() {
    const best = this.top(1);
    return best.length ? best[0].text : '';
  }
  reset() {
    this.entries.clear();
  }
  get size() {
    return this.entries.size;
  }
}

const DEDUP_ROTATE_MS = 10000;
const DEDUP_GEN_MAX = 100000;

class TwoGenDedup {
  constructor(rotateMs = DEDUP_ROTATE_MS, maxPerGen = DEDUP_GEN_MAX) {
    this.rotateMs = rotateMs;
    this.maxPerGen = maxPerGen;
    this.curr = new Set();
    this.prev = new Set();
    this.rotatedAt = Date.now();
  }
  hasOrAdd(key, now = Date.now()) {
    if (now - this.rotatedAt >= this.rotateMs || this.curr.size >= this.maxPerGen) {
      this.prev = this.curr;
      this.curr = new Set();
      this.rotatedAt = now;
    }
    if (this.curr.has(key) || this.prev.has(key)) return true;
    this.curr.add(key);
    return false;
  }
  get size() {
    return this.curr.size + this.prev.size;
  }
}

for (const roomId of roomIds) {
  const c = configByRoom.get(roomId);
  await db.qRun(
    `INSERT INTO rooms(room_id, nick, avatar, category, fans, badge_name, live_status)
     VALUES (?, ?, ?, ?, ?, ?, 'OFF')
     ON CONFLICT(room_id) DO UPDATE SET
       nick = COALESCE(EXCLUDED.nick, rooms.nick),
       avatar = COALESCE(EXCLUDED.avatar, rooms.avatar),
       category = COALESCE(EXCLUDED.category, rooms.category),
       fans = COALESCE(EXCLUDED.fans, rooms.fans),
       badge_name = COALESCE(EXCLUDED.badge_name, rooms.badge_name)`,
    roomId,
    c ? (c.nick ?? null) : null,
    c && c.avatar ? toAvatar(c.avatar) : null,
    c ? (c.category ?? null) : null,
    c ? (c.fans ?? null) : null,
    c ? (c.badge_name ?? null) : null
  );
}

// 关闭已移出采集列表的房间遗留的未闭合 live_sessions（防止历史停采房间无限累积开播时长）
async function closeOrphanedLiveSessions(activeRoomIds) {
  const res = await db.qRun(
    `UPDATE live_sessions
     SET end_ts = GREATEST(
       live_sessions.start_ts,
       COALESCE(
         (SELECT NULLIF(r.last_live_ts, 0) FROM rooms r WHERE r.room_id = live_sessions.room_id),
         live_sessions.start_ts
       )
     )
     WHERE live_sessions.end_ts IS NULL
       AND NOT (live_sessions.room_id = ANY(?::text[]))`,
    activeRoomIds
  );
  if (res && res.rowCount > 0) {
    log(`[main] closed ${res.rowCount} orphaned live_session(s) for inactive rooms`);
  }
  return res ? res.rowCount : 0;
}
await closeOrphanedLiveSessions(roomIds);

// ---------- 500ms 批量写缓冲（列式 UNNEST 单往返 + 60s users LRU 合并 + Spill-WAL） ----------
let pendingChats = [];
let pendingGifts = [];
let pendingUsers = new Map();
let pendingOnline = new Map();
let pendingSamples = [];
let pendingExps = [];
let pendingMinuteStats = new Map();
let pendingDrops = {};
let flushErrors = 0;
let activeFlush = null;
let shutdownDrops = null;
let pendingSince = 0;
let writing = null;
let spilledDuringOutage = false;
let roomMinuteStatsSupported = true;
const USERS_COALESCE_MS = 60000;
const USERS_CACHE_MAX = 50000;
const SPILL_WAL_MAX_BYTES = 64 * 1024 * 1024;
const SPILL_WAL_RECENT_CHAT_CAP = 5000;
const SPILL_OUTAGE_THRESHOLD = 10;
const usersFlushedCache = new Map();
const lastFlushedExpByRoom = new Map();
const monitor = queueMonitor(log);
startMetrics('collector', log);
function queued() { pendingSince ||= Date.now(); }
function counts() {
  return { chats:pendingChats.length, gifts:pendingGifts.length, users:pendingUsers.size,
    online:pendingOnline.size, samples:pendingSamples.length, exps:pendingExps.length };
}
setInterval(() => monitor.sample(counts(), writing?.counts || {}, writing?.since || pendingSince), 5000).unref();

function isVerifyChat(c) {
  return c.isVerify !== undefined ? Boolean(c.isVerify) : Boolean(isVerificationChat(c.content));
}

function recordDrop(type, n = 1) {
  if (!n) return;
  pendingDrops[type] = (pendingDrops[type] || 0) + n;
  if (shutdownDrops) shutdownDrops[type] = (shutdownDrops[type] || 0) + n;
}

function shouldSkipUserWrite(uid, nick, avatar, ts) {
  const cached = usersFlushedCache.get(uid);
  if (!cached) return false;
  const checkTs = Number.isFinite(ts) && ts > 0 ? ts : Date.now();
  if (checkTs < cached.flushedAt || checkTs - cached.flushedAt >= USERS_COALESCE_MS) return false;
  const normNick = nick && nick !== '匿名' ? nick : '';
  const normAvatar = avatar || '';
  if (normNick && normNick !== cached.nick) return false;
  if (normAvatar && normAvatar !== cached.avatar) return false;
  usersFlushedCache.delete(uid);
  usersFlushedCache.set(uid, cached);
  return true;
}

function recordFlushedUsers(flushedList, fallbackNow) {
  for (const u of flushedList) {
    const prev = usersFlushedCache.get(u.uid);
    const nick = (u.nick && u.nick !== '匿名') ? u.nick : (prev ? prev.nick : '');
    const avatar = u.avatar || (prev ? prev.avatar : '');
    const flushedAt = Number.isFinite(u.lastTs) && u.lastTs > 0 ? u.lastTs : fallbackNow;
    if (prev) {
      usersFlushedCache.delete(u.uid);
    } else if (usersFlushedCache.size >= USERS_CACHE_MAX) {
      usersFlushedCache.delete(usersFlushedCache.keys().next().value);
    }
    usersFlushedCache.set(u.uid, { nick, avatar, flushedAt });
  }
}

function evictOldestNonPriorityUser() {
  for (const [k, v] of pendingUsers) {
    if (!v.priority) {
      pendingUsers.delete(k);
      recordDrop('users');
      return true;
    }
  }
  return false;
}

function enqueueUser(uid, nick, avatar, ts, priority = false) {
  if (!uid) return;
  const prev = pendingUsers.get(uid);
  if (!prev) {
    if (shouldSkipUserWrite(uid, nick, avatar, ts)) return;
    if (pendingUsers.size >= QUEUE_HARD_LIMIT) {
      if (!evictOldestNonPriorityUser() && !priority) {
        recordDrop('users');
        return;
      }
    }
    queued();
    pendingUsers.set(uid, { uid, nick: nick || '', avatar: avatar || '', firstTs: ts, lastTs: ts, priority: Boolean(priority) });
    return;
  }
  if (priority) prev.priority = true;
  if (nick && nick !== '匿名') prev.nick = nick;
  if (avatar) prev.avatar = avatar;
  if (ts < prev.firstTs) prev.firstTs = ts;
  if (ts > prev.lastTs) prev.lastTs = ts;
}

function enqueueChat(chat) {
  const isVerify = isVerifyChat(chat);
  chat.isVerify = isVerify ? 1 : 0;
  if (pendingChats.length >= QUEUE_HARD_LIMIT) {
    const idx = pendingChats.findIndex((c) => !isVerifyChat(c));
    if (idx !== -1) {
      pendingChats.splice(idx, 1);
      recordDrop('chats');
    } else if (!isVerify) {
      recordDrop('chats');
      return;
    }
  }
  queued();
  pendingChats.push(chat);
}

function mergePendingChats(failedBatch, currentPending, retryDrops) {
  const combined = failedBatch.concat(currentPending);
  let excess = combined.length - QUEUE_HARD_LIMIT;
  if (excess <= 0) return { next: combined, retried: failedBatch.length };
  const kept = [];
  let dropped = 0;
  let droppedFromBatch = 0;
  for (let i = 0; i < combined.length; i++) {
    const c = combined[i];
    if (excess > 0 && !isVerifyChat(c)) {
      excess--;
      dropped++;
      if (i < failedBatch.length) droppedFromBatch++;
      continue;
    }
    kept.push(c);
  }
  if (dropped) retryDrops.chats = (retryDrops.chats || 0) + dropped;
  return { next: kept, retried: failedBatch.length - droppedFromBatch };
}

function getMinuteBucket(map, room, ts) {
  if (!room || !Number.isFinite(ts)) return null;
  const bucketTs = Math.floor(ts / 60000) * 60000;
  const key = `${room}:${bucketTs}`;
  let b = map.get(key);
  if (!b) {
    b = { room, bucketTs, chats: 0, gifts: 0, revenueFen: 0, spendFen: 0, expDeltaFen: 0, peakOnline: 0, liveSeconds: 0 };
    map.set(key, b);
  }
  return b;
}

function byteLenUtf8(str) {
  return typeof Buffer !== 'undefined' ? Buffer.byteLength(str, 'utf8') : str.length * 3;
}

function getSpillWalPath() {
  if (typeof path === 'undefined' || typeof DATA_DIR !== 'string' || !DATA_DIR) return null;
  return path.join(DATA_DIR, 'collector-spill.wal');
}

function writeSpillWal(walPath, { gifts = [], chats = [], users = [] }, maxBytes = SPILL_WAL_MAX_BYTES) {
  if (typeof fs === 'undefined' || !walPath) return null;
  const verifyChats = [];
  const normalChats = [];
  for (const c of chats) {
    if (isVerifyChat(c)) verifyChats.push(c);
    else normalChats.push(c);
  }
  const boundedNormal = normalChats.length > SPILL_WAL_RECENT_CHAT_CAP
    ? normalChats.slice(normalChats.length - SPILL_WAL_RECENT_CHAT_CAP)
    : normalChats;

  const lines = [];
  let totalBytes = 0;
  let writtenGifts = 0;
  let writtenVerifyChats = 0;
  let writtenNormalChats = 0;
  let writtenUsers = 0;

  const tryPush = (obj) => {
    const line = JSON.stringify(obj) + '\n';
    const bl = byteLenUtf8(line);
    if (totalBytes + bl > maxBytes) return false;
    lines.push(line);
    totalBytes += bl;
    return true;
  };

  for (const g of gifts) {
    if (tryPush({ t: 'gift', d: g })) writtenGifts++;
  }
  for (const c of verifyChats) {
    if (tryPush({ t: 'chat', d: { ...c, isVerify: 1 } })) writtenVerifyChats++;
  }
  for (const u of users) {
    if (tryPush({ t: 'user', d: u })) writtenUsers++;
  }
  for (const c of boundedNormal) {
    if (!tryPush({ t: 'chat', d: c })) break;
    writtenNormalChats++;
  }

  if (!lines.length) return { writtenGifts: 0, writtenVerifyChats: 0, writtenNormalChats: 0, writtenUsers: 0, bytes: 0 };
  const dir = typeof path !== 'undefined' ? path.dirname(walPath) : '.';
  fs.mkdirSync(dir, { recursive: true });
  const pid = typeof process !== 'undefined' && process.pid ? process.pid : 0;
  const tmpPath = `${walPath}.tmp.${pid}.${Date.now()}`;
  fs.writeFileSync(tmpPath, lines.join(''), 'utf8');
  fs.renameSync(tmpPath, walPath);
  return { writtenGifts, writtenVerifyChats, writtenNormalChats, writtenUsers, bytes: totalBytes };
}

function persistSpillWalIfPossible(reason) {
  const walPath = getSpillWalPath();
  if (typeof fs === 'undefined' || !walPath) return null;
  if (!pendingGifts.length && !pendingChats.length && !pendingUsers.size) return null;
  try {
    const res = writeSpillWal(walPath, {
      gifts: pendingGifts,
      chats: pendingChats,
      users: [...pendingUsers.values()],
    });
    if (res && res.bytes > 0) {
      log(`[spill-wal] persisted reason=${reason} gifts=${res.writtenGifts} verify=${res.writtenVerifyChats} chats=${res.writtenNormalChats} users=${res.writtenUsers} bytes=${res.bytes}`);
    }
    return res;
  } catch (e) {
    log(`[spill-wal] write failed reason=${reason} code=${errorCode(e)}`);
    return null;
  }
}

async function replaySpillWal(walPath = getSpillWalPath()) {
  if (typeof fs === 'undefined' || !walPath) return { replayed: 0, gifts: 0, chats: 0, users: 0 };
  if (!fs.existsSync(walPath)) return { replayed: 0, gifts: 0, chats: 0, users: 0 };
  const raw = fs.readFileSync(walPath, 'utf8');
  const lines = raw.split(/\r?\n/);
  let gifts = 0;
  let chats = 0;
  let users = 0;
  let skipped = 0;
  for (const line of lines) {
    if (!line.trim()) continue;
    let rec;
    try {
      rec = JSON.parse(line);
    } catch {
      skipped++;
      continue;
    }
    if (!rec || !rec.d || typeof rec.d !== 'object') {
      skipped++;
      continue;
    }
    if (rec.t === 'gift') {
      queued();
      pendingGifts.push(rec.d);
      if (rec.d.uid) enqueueUser(String(rec.d.uid), rec.d.nick || '', rec.d.avatar || '', rec.d.ts || Date.now(), true);
      gifts++;
    } else if (rec.t === 'chat') {
      enqueueChat(rec.d);
      if (rec.d.uid) enqueueUser(String(rec.d.uid), rec.d.nick || '', rec.d.avatar || '', rec.d.ts || Date.now(), isVerifyChat(rec.d));
      chats++;
    } else if (rec.t === 'user') {
      const u = rec.d;
      if (u.uid) {
        enqueueUser(String(u.uid), u.nick || '', u.avatar || '', u.lastTs || u.firstTs || Date.now(), Boolean(u.priority));
        users++;
      }
    }
  }
  const replayed = gifts + chats + users;
  if (replayed > 0) {
    const ok = await drainWrites();
    if (!ok) {
      log(`[spill-wal] replay flush incomplete gifts=${gifts} chats=${chats} users=${users}; keeping WAL file`);
      return { replayed, gifts, chats, users, flushed: false };
    }
  }
  try {
    fs.unlinkSync(walPath);
  } catch {}
  log(`[spill-wal] replayed and removed WAL gifts=${gifts} chats=${chats} users=${users} skipped=${skipped}`);
  return { replayed, gifts, chats, users, flushed: true };
}

async function batchInsertTx(tx, table, cols, rows, suffix = '') {
  if (!rows.length) return;
  const colList = cols.join(', ');
  const chunkSize = 400;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const slice = rows.slice(i, i + chunkSize);
    const vals = [];
    const tuples = [];
    let p = 1;
    for (const r of slice) {
      const ph = [];
      for (let j = 0; j < cols.length; j++) {
        vals.push(r[j]);
        ph.push('$' + p++);
      }
      tuples.push('(' + ph.join(',') + ')');
    }
    await tx.client.query(`INSERT INTO ${table} (${colList}) VALUES ${tuples.join(',')}${suffix}`, vals);
  }
}

async function batchInsertUnnestTx(tx, table, cols, types, rows, suffix = '') {
  if (!rows.length) return;
  const numCols = cols.length;
  const arrays = Array.from({ length: numCols }, () => new Array(rows.length));
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < numCols; c++) {
      arrays[c][r] = row[c];
    }
  }
  const unnestArgs = types.map((t, idx) => `$${idx + 1}::${t}[]`).join(', ');
  const sql = `INSERT INTO ${table} (${cols.join(', ')}) SELECT * FROM unnest(${unnestArgs})${suffix}`;
  await tx.client.query(sql, arrays);
}

function scheduleImmediateFlush() {
  if (typeof setImmediate === 'function') setImmediate(flushBatch);
  else queueMicrotask(flushBatch);
}

function flushBatch() {
  if (!activeFlush) {
    activeFlush = writeBatch().finally(() => {
      activeFlush = null;
      const maxBatch = typeof FLUSH_MAX_BATCH !== 'undefined' ? FLUSH_MAX_BATCH : 500;
      const isRunning = typeof running === 'undefined' ? true : running;
      if (isRunning && flushErrors === 0 && (pendingChats.length >= maxBatch || pendingGifts.length > 0)) {
        scheduleImmediateFlush();
      }
    });
  }
  return activeFlush;
}

async function writeBatch() {
  if (
    !pendingChats.length &&
    !pendingGifts.length &&
    !pendingUsers.size &&
    !pendingOnline.size &&
    !pendingSamples.length &&
    !pendingExps.length &&
    !pendingMinuteStats.size
  ) {
    return;
  }
  const started = performance.now();
  writing = { since:pendingSince, counts:counts() };
  pendingSince = 0;
  const chats = pendingChats;
  const gifts = pendingGifts;
  const users = pendingUsers;
  const onlines = pendingOnline;
  const samples = pendingSamples;
  const exps = pendingExps;
  const ingressDrops = pendingDrops;
  pendingChats = [];
  pendingGifts = [];
  pendingUsers = new Map();
  pendingOnline = new Map();
  pendingSamples = [];
  pendingExps = [];
  pendingDrops = {};

  const hasGifts = gifts.length > 0;
  let giftsErr = null;
  let othersErr = null;

  try {
    if (hasGifts) {
      try {
        await db.withTx(async (tx) => {
          const useColumnar = typeof tx.qRun === 'function' && (typeof tx.qAll === 'function' || tx.unnest === true);
          if (typeof tx.qRun === 'function') {
            await tx.qRun('SET LOCAL synchronous_commit = off');
          }
          const gRows = gifts.map((g) => [g.room, g.ts, g.uid, g.uid ? '' : g.nick, g.itemId, g.itemName, g.count, g.amountFen, '', g.payId || '', g.templateType || 0]);
          const gCols = ['room_id', 'ts', 'uid', 'nick', 'item_id', 'item_name', 'count', 'amount_fen', 'avatar', 'pay_id', 'template_type'];
          if (useColumnar) {
            await batchInsertUnnestTx(
              tx,
              'gifts',
              gCols,
              ['text', 'bigint', 'text', 'text', 'bigint', 'text', 'bigint', 'bigint', 'text', 'text', 'bigint'],
              gRows
            );
          } else {
            await batchInsertTx(tx, 'gifts', gCols, gRows);
          }
        });
        for (const g of gifts) {
          const b = getMinuteBucket(pendingMinuteStats, g.room, g.ts);
          if (!b) continue;
          b.gifts += 1;
          const fen = Math.max(0, Number(g.amountFen) || 0);
          b.revenueFen += fen;
          b.spendFen += fen;
        }
      } catch (e) {
        giftsErr = e;
      }
    }

    const dirtyUsers = [];
    for (const u of users.values()) {
      if (!shouldSkipUserWrite(u.uid, u.nick, u.avatar, u.lastTs)) {
        dirtyUsers.push(u);
      }
    }
    const hasOthers = Boolean(
      dirtyUsers.length ||
      chats.length ||
      onlines.size ||
      samples.length ||
      exps.length ||
      (pendingMinuteStats.size && roomMinuteStatsSupported)
    );

    if (hasOthers) {
      const nextExpByRoom = new Map();
      let committedMinuteStats = false;
      try {
        await db.withTx(async (tx) => {
          const useColumnar = typeof tx.qRun === 'function' && (typeof tx.qAll === 'function' || tx.unnest === true);
          if (typeof tx.qRun === 'function') {
            await tx.qRun('SET LOCAL synchronous_commit = off');
          }
          if (dirtyUsers.length) {
            dirtyUsers.sort((a, b) => (String(a.uid) < String(b.uid) ? -1 : String(a.uid) > String(b.uid) ? 1 : 0));
            const uRows = dirtyUsers.map((u) => [u.uid, u.nick, u.avatar, u.firstTs, u.lastTs]);
            const uCols = ['uid', 'nick', 'avatar', 'first_seen', 'last_seen'];
            const uSuffix = ` ON CONFLICT(uid) DO UPDATE SET
                nick = CASE WHEN EXCLUDED.nick <> '' AND EXCLUDED.nick <> '匿名' THEN EXCLUDED.nick ELSE users.nick END,
                avatar = CASE WHEN EXCLUDED.avatar <> '' THEN EXCLUDED.avatar ELSE users.avatar END,
                first_seen = CASE WHEN users.first_seen = 0 OR EXCLUDED.first_seen < users.first_seen THEN EXCLUDED.first_seen ELSE users.first_seen END,
                last_seen = GREATEST(users.last_seen, EXCLUDED.last_seen)`;
            if (useColumnar) {
              await batchInsertUnnestTx(tx, 'users', uCols, ['text', 'text', 'text', 'bigint', 'bigint'], uRows, uSuffix);
            } else {
              await batchInsertTx(tx, 'users', uCols, uRows, uSuffix);
            }
          }
          if (chats.length) {
            const cRows = chats.map((c) => [c.room, c.ts, c.uid, c.uid ? '' : c.nick, c.content, '', isVerifyChat(c) ? 1 : 0]);
            const cCols = ['room_id', 'ts', 'uid', 'nick', 'content', 'avatar', 'is_verify'];
            if (useColumnar) {
              await batchInsertUnnestTx(tx, 'chats', cCols, ['text', 'bigint', 'text', 'text', 'text', 'text', 'smallint'], cRows);
            } else {
              await batchInsertTx(tx, 'chats', cCols, cRows);
            }
          }
          if (onlines.size) {
            if (useColumnar) {
              const roomArr = [];
              const onlineArr = [];
              for (const [room, online] of onlines.entries()) {
                roomArr.push(room);
                onlineArr.push(online);
              }
              await tx.client.query(
                'UPDATE rooms r SET online = v.online FROM unnest($1::text[], $2::bigint[]) AS v(room_id, online) WHERE r.room_id = v.room_id AND r.online IS DISTINCT FROM v.online',
                [roomArr, onlineArr]
              );
            } else if (typeof tx.qRun === 'function') {
              for (const [room, online] of onlines.entries()) {
                await tx.qRun('UPDATE rooms SET online = ? WHERE room_id = ?', online, room);
              }
            }
          }
          if (samples.length) {
            const sRows = samples.map((s) => [s.room, s.ts, s.online]);
            if (useColumnar) {
              await batchInsertUnnestTx(tx, 'online_samples', ['room_id', 'ts', 'online'], ['text', 'bigint', 'bigint'], sRows);
            } else {
              await batchInsertTx(tx, 'online_samples', ['room_id', 'ts', 'online'], sRows);
            }
          }
          if (exps.length) {
            const eRows = exps.map((ex) => [ex.room, ex.ts, ex.level, ex.exp]);
            if (useColumnar) {
              await batchInsertUnnestTx(tx, 'exp_samples', ['room_id', 'ts', 'level', 'exp'], ['text', 'bigint', 'bigint', 'bigint'], eRows);
            } else {
              await batchInsertTx(tx, 'exp_samples', ['room_id', 'ts', 'level', 'exp'], eRows);
            }
          }
          if (useColumnar && roomMinuteStatsSupported) {
            const minuteMap = new Map();
            for (const [k, v] of pendingMinuteStats.entries()) {
              minuteMap.set(k, { ...v });
            }
            for (const c of chats) {
              if (isVerifyChat(c)) continue;
              const b = getMinuteBucket(minuteMap, c.room, c.ts);
              if (b) b.chats += 1;
            }
            for (const s of samples) {
              const b = getMinuteBucket(minuteMap, s.room, s.ts);
              if (b) b.peakOnline = Math.max(b.peakOnline, Number(s.online) || 0);
            }
            if (onlines.size) {
              const nowTs = Date.now();
              for (const [room, online] of onlines.entries()) {
                const b = getMinuteBucket(minuteMap, room, nowTs);
                if (b) b.peakOnline = Math.max(b.peakOnline, Number(online) || 0);
              }
            }
            for (const ex of exps) {
              const prevExp = nextExpByRoom.has(ex.room) ? nextExpByRoom.get(ex.room) : lastFlushedExpByRoom.get(ex.room);
              const curExp = Number(ex.exp) || 0;
              if (curExp > 0) {
                if (prevExp != null && curExp > prevExp) {
                  const b = getMinuteBucket(minuteMap, ex.room, ex.ts);
                  if (b) b.expDeltaFen += (curExp - prevExp) * 10;
                }
                nextExpByRoom.set(ex.room, curExp);
              }
            }
            if (minuteMap.size) {
              const mRows = [...minuteMap.values()]
                .sort((a, b) => (a.room < b.room ? -1 : a.room > b.room ? 1 : a.bucketTs - b.bucketTs))
                .map((m) => [m.room, m.bucketTs, m.chats, m.gifts, m.revenueFen, m.spendFen, m.expDeltaFen, m.peakOnline, m.liveSeconds]);
              await batchInsertUnnestTx(
                tx,
                'room_minute_stats',
                ['room_id', 'bucket_ts', 'chats', 'gifts', 'revenue_fen', 'spend_fen', 'exp_delta_fen', 'peak_online', 'live_seconds'],
                ['text', 'bigint', 'int', 'int', 'bigint', 'bigint', 'bigint', 'int', 'smallint'],
                mRows,
                ` ON CONFLICT (room_id, bucket_ts) DO UPDATE SET
                  chats = room_minute_stats.chats + EXCLUDED.chats,
                  gifts = room_minute_stats.gifts + EXCLUDED.gifts,
                  revenue_fen = room_minute_stats.revenue_fen + EXCLUDED.revenue_fen,
                  spend_fen = room_minute_stats.spend_fen + EXCLUDED.spend_fen,
                  exp_delta_fen = room_minute_stats.exp_delta_fen + EXCLUDED.exp_delta_fen,
                  peak_online = GREATEST(room_minute_stats.peak_online, EXCLUDED.peak_online),
                  live_seconds = LEAST(60, room_minute_stats.live_seconds + EXCLUDED.live_seconds)::smallint`
              );
              committedMinuteStats = true;
            }
          }
        });
        if (dirtyUsers.length) recordFlushedUsers(dirtyUsers, Date.now());
        for (const [room, exp] of nextExpByRoom.entries()) lastFlushedExpByRoom.set(room, exp);
        if (committedMinuteStats || !roomMinuteStatsSupported) pendingMinuteStats = new Map();
      } catch (e) {
        if (e && e.code === '42P01' && /room_minute_stats/i.test(String(e.message || ''))) {
          roomMinuteStatsSupported = false;
        }
        othersErr = e;
      }
    }

    if (!giftsErr && !othersErr) {
      monitor.result(performance.now()-started, true, {}, ingressDrops);
      flushErrors = 0;
      if (spilledDuringOutage && !pendingGifts.length && !pendingChats.length) {
        const walPath = getSpillWalPath();
        if (typeof fs !== 'undefined' && walPath) {
          try { if (fs.existsSync(walPath)) fs.unlinkSync(walPath); } catch {}
        }
        spilledDuringOutage = false;
      }
    } else {
      flushErrors++;
      if (flushErrors === 1) {
        const label = giftsErr && !othersErr ? 'gifts' : 'batch';
        log(`[flush] ${label} write failed code=${errorCode(giftsErr || othersErr)}`);
      }
      const retries = {}, retryDrops = {};
      function retry(type, batch, pending) {
        if (!batch.length) return pending;
        if (pending.length + batch.length > QUEUE_HARD_LIMIT) {
          retryDrops[type] = (retryDrops[type] || 0) + batch.length;
          return pending;
        }
        retries[type] = (retries[type] || 0) + batch.length;
        return batch.concat(pending);
      }
      if (giftsErr) {
        pendingGifts = gifts.concat(pendingGifts);
        retries.gifts = gifts.length;
      }
      if (othersErr) {
        if (chats.length) {
          const merged = mergePendingChats(chats, pendingChats, retryDrops);
          pendingChats = merged.next;
          if (merged.retried) retries.chats = merged.retried;
        }
        for (const [k,v] of users) {
          const cur = pendingUsers.get(k);
          if (cur) {
            if (v.priority) cur.priority = true;
            if (v.firstTs < cur.firstTs) cur.firstTs = v.firstTs;
            if ((!cur.nick || cur.nick === '匿名') && v.nick && v.nick !== '匿名') cur.nick = v.nick;
            if (!cur.avatar && v.avatar) cur.avatar = v.avatar;
            continue;
          }
          if (pendingUsers.size >= QUEUE_HARD_LIMIT) {
            if (v.priority) {
              for (const [ek, ev] of pendingUsers) {
                if (!ev.priority) {
                  pendingUsers.delete(ek);
                  retryDrops.users = (retryDrops.users || 0) + 1;
                  break;
                }
              }
              pendingUsers.set(k, v);
              retries.users = (retries.users || 0) + 1;
            } else {
              retryDrops.users = (retryDrops.users || 0) + 1;
            }
          } else {
            pendingUsers.set(k, v);
            retries.users = (retries.users || 0) + 1;
          }
        }
        for (const [k,v] of onlines) {
          if (!pendingOnline.has(k)) { pendingOnline.set(k,v); retries.online = (retries.online || 0) + 1; }
        }
        pendingSamples = retry('samples', samples, pendingSamples);
        pendingExps = retry('exps', exps, pendingExps);
      }
      if (Object.values(retries).some(Boolean)) pendingSince = writing.since;
      if (shutdownDrops) {
        for (const [type,n] of Object.entries(retryDrops)) shutdownDrops[type] = (shutdownDrops[type] || 0) + n;
      }
      const totalDrops = { ...ingressDrops };
      for (const [type,n] of Object.entries(retryDrops)) totalDrops[type] = (totalDrops[type] || 0) + n;
      monitor.result(performance.now()-started, false, retries, totalDrops);
      if (flushErrors >= SPILL_OUTAGE_THRESHOLD && flushErrors % SPILL_OUTAGE_THRESHOLD === 0) {
        const res = persistSpillWalIfPossible('outage');
        if (res && res.bytes > 0) spilledDuringOutage = true;
      }
    }
  } finally {
    writing = null;
  }
}

async function drainWrites() {
  shutdownDrops = {};
  if (activeFlush) await activeFlush;
  for (let attempt=0; attempt<3 && Object.values(counts()).some(Boolean); attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, 200 * attempt));
    await flushBatch();
  }
  return !Object.values(counts()).some(Boolean) && !Object.values(shutdownDrops).some(Boolean);
}

const flushTimer = setInterval(flushBatch, FLUSH_INTERVAL_MS);

// ---------- 房间状态 ----------
const roomUidRows = await db.qAll('SELECT room_id, uid, last_live_ts FROM rooms');
const roomUidMap = new Map(roomUidRows.map((r) => [String(r.room_id), r.uid != null ? Number(r.uid) : null]));
const roomLastLiveMap = new Map(roomUidRows.map((r) => [String(r.room_id), Number(r.last_live_ts || 0)]));
const initialKeywordDay = formatBeijingYmd(Date.now());
const states = roomIds.map((room) => ({
  room,
  uid: roomUidMap.has(room) ? roomUidMap.get(room) : null,
  lastLiveTs: roomLastLiveMap.get(room) || 0,
  seen: new TwoGenDedup(),
  recentKeys: new Map(),
  keywordSketch: new SpaceSavingSketch(200),
  keywordDay: initialKeywordDay,
  prevKeywordDay: '',
  prevTopKeyword: '',
  lastSampleTs: 0,
  lastExp: null,
  lastStatus: null,
  online: 0,
  statChats: 0,
  statGifts: 0,
  statGuards: 0,
  statNobles: 0,
  activeSockets: new Set(),
}));

// ---------- 协议 helpers ----------
const BASEINFO_QS = (() => {
  const parts = [
    Buffer.from([0x0c, 0x16, 0x00]),
    (() => {
      const s = Buffer.from('webh5&0.1.0&websocket');
      return Buffer.concat([Buffer.from([0x26, s.length]), s]);
    })(),
    (() => {
      const s = Buffer.from('HUYA&ZH&2052');
      return Buffer.concat([Buffer.from([0x36, s.length]), s]);
    })(),
    Buffer.from([0x46, 0x00, 0x56, 0x00, 0x6c, 0x76, 0x00, 0x86, 0x00, 0xa8, 0x0c]),
  ];
  return encodeURIComponent(Buffer.concat(parts).toString('base64'));
})();
const HUYA_WS_URL = 'wss://wsapi.huya.com/?baseinfo=' + BASEINFO_QS;

function cmd(n, payload) {
  const os = new Taf.JceOutputStream();
  os.writeInt32(0, n);
  if (payload && payload.length) {
    os.writeBytes(1, new Taf.BinBuffer(toArrayBuffer(payload)));
  }
  return Buffer.from(os.getBuffer());
}

const HEARTBEAT_FRAME = cmd(20, Buffer.alloc(0));

function sub(uid) {
  const gs = [`live:${uid}`, `chat:${uid}`];
  const parts = [Buffer.from([0x09, 0x00, gs.length])];
  for (const g of gs) {
    const b = Buffer.from(g, 'utf8');
    parts.push(Buffer.from([0x06, b.length]), b);
  }
  parts.push(Buffer.from([0x16, 0x00]));
  return cmd(16, Buffer.concat(parts));
}

function isDuplicate(state, msgId) {
  if (msgId == null) return false;
  const key = String(msgId);
  if (!key || key === '0') return false;
  if (!state.seen || typeof state.seen.hasOrAdd !== 'function') {
    state.seen = new TwoGenDedup();
  }
  return state.seen.hasOrAdd(key);
}

function isRecentDupKey(state, key, ttlMs = 15000) {
  const now = Date.now();
  const prev = state.recentKeys.get(key);
  if (prev && now - prev < ttlMs) return true;
  state.recentKeys.set(key, now);
  if (state.recentKeys.size > 2000) {
    for (const [k, t] of state.recentKeys.entries()) {
      if (now - t >= ttlMs) state.recentKeys.delete(k);
    }
  }
  return false;
}

// 虎牙贵族官方月费表（分）：1=剑士, 2=骑士, 3=领主, 4=公爵, 5=君王, 6=帝皇
const NOBLE_NAMES = { 1: '剑士', 2: '骑士', 3: '领主', 4: '公爵', 5: '君王', 6: '帝皇' };
const NOBLE_OPEN_FEN = { 1: 5000, 2: 30000, 3: 100000, 4: 1500000, 5: 5000000, 6: 15000000 };
const NOBLE_RENEW_FEN = { 1: 5000, 2: 30000, 3: 100000, 4: 1000000, 5: 3000000, 6: 5000000 };

// Selective JCE tag bitmasks (hot-path zero-waste scanner)
const CHAT_MASK = (1 << 0) | (1 << 3);
const CHAT_NESTED = { 0: (1 << 0) | (1 << 2) | (1 << 4) };
const GIFT_MASK = (1n << 0n) | (1n << 1n) | (1n << 2n) | (1n << 4n) | (1n << 6n) | (1n << 14n) | (1n << 16n) | (1n << 20n) | (1n << 41n);
const GUARD_MASK = (1 << 0) | (1 << 2) | (1 << 3) | (1 << 4) | (1 << 5) | (1 << 6) | (1 << 9) | (1 << 11) | (1 << 14) | (1 << 16) | (1 << 17);
const NOBLE_MASK = (1 << 0) | (1 << 1);
const EXP_MASK = 1 << 0;
const EXP_NESTED = { 0: (1 << 0) | (1 << 1) | (1 << 2) };
const ONLINE_MASK = 1 << 0;
const FRAME_MASK = (1 << 0) | (1 << 1);
const CMD7_MASK = (1 << 1) | (1 << 2) | (1 << 5);
const CMD22_MASK = 1 << 1;

function observeRoomKeyword(state, content, ts) {
  const curDay = formatBeijingYmd(ts);
  if (!state.keywordSketch) {
    state.keywordSketch = new SpaceSavingSketch(200);
    state.keywordDay = curDay;
  } else if (state.keywordDay && state.keywordDay !== curDay) {
    state.prevKeywordDay = state.keywordDay;
    state.prevTopKeyword = state.keywordSketch.topKeyword();
    state.keywordSketch.reset();
    state.keywordDay = curDay;
  }
  state.keywordSketch.observeMessage(content);
}

// ---------- 消息解析 ----------
function dispatch(state, uri, body, msgId) {
  if (!running) return;
  try {
    if (msgId != null && isDuplicate(state, msgId)) return;
    if (uri === 1400) {
      // 弹幕: m[0] 用户结构 (0=uid,2=nick,4=avatar)，m[3] 内容
      const m = new R(body).pick(CHAT_MASK, CHAT_NESTED);
      const u = m[0] && typeof m[0] === 'object' ? m[0] : {};
      const ts = Date.now();
      const uid = String(u[0] ?? '').trim();
      const nick = toStr(u[2]) || '匿名';
      const avatar = toAvatar(u[4]);
      const content = toStr(m[3]);
      const isVerify = Boolean(isVerificationChat(content));
      if (!isVerify) observeRoomKeyword(state, content, ts);
      enqueueUser(uid, nick, avatar, ts, isVerify);
      enqueueChat({ room: state.room, ts, uid, nick, content, isVerify: isVerify ? 1 : 0 });
      state.statChats++;
    } else if (uri === 6501) {
      // 礼物: g[0]=iItemType, g[1]=strPayId, g[2]=数量, g[4]=uid, g[6]=nick, g[14]=avatar, g[16]=iTemplateType, g[20]=sPropsName, g[41]=lPayTotal(分)
      const g = new R(body).pick(GIFT_MASK);
      const ts = Date.now();
      const itemId = Number(g[0] ?? 0);
      const payId = toStr(g[1]).trim();
      const count = Number(g[2] ?? 0);
      const uid = String(g[4] ?? '').trim();
      const nick = toStr(g[6]) || '匿名';
      const avatar = toAvatar(g[14]);
      const templateType = Number(g[16] ?? 0) || 0;
      const itemName = toStr(g[20]);
      const rawFen = Number(g[41] ?? 0);
      const amountFen = Number.isFinite(rawFen) ? rawFen : 0;
      enqueueUser(uid, nick, avatar, ts, true);
      queued();
      pendingGifts.push({ room: state.room, ts, uid, nick, itemId, itemName, count, amountFen, payId, templateType });
      state.statGifts++;
    } else if (uri === 1020001) {
      // 守护开通/续费/升级 (GuardianPresenterInfoNotice)
      // 0=lUid(主播), 2=iLevel, 3=lGuardianUid, 4=sGuardianNick, 5=eNoticeType(0=开通/续费 ENT_NEW, 1=进场 ENT_ENTER),
      // 6=iOpenDays, 9=sGuardianLogo, 11=iGuardType, 14=lEndTime, 16=sGuardName, 17=iOpType
      const p = new R(body).pick(GUARD_MASK);
      const pid = Number(p[0] ?? 0);
      if (state.uid && pid && pid !== state.uid) return;
      const noticeType = Number(p[5] ?? 0);
      if (noticeType !== 0) return; // 仅计 ENT_NEW (开通/续费/升级)，跳过 ENT_ENTER (进场)
      const ts = Date.now();
      const uid = String(p[3] ?? '').trim();
      const nick = toStr(p[4]) || '匿名';
      const avatar = toAvatar(p[9]);
      const openDays = Number(p[6] ?? 30) || 30;
      const guardType = Number(p[11] ?? 0);
      const guardLevel = Number(p[2] ?? 1);
      const endTime = Number(p[14] ?? 0);
      const rawName = toStr(p[16]).trim();
      let guardName = rawName;
      let unitFen = 30000; // 初爱守护 ¥300/月
      let itemId = -1020001;
      if (/至尊|挚爱/.test(rawName) || guardType === 3) {
        guardName = rawName || '至尊守护';
        unitFen = 999900;
        itemId = -1020003;
      } else if (/超级|真爱/.test(rawName) || guardType === 2) {
        guardName = rawName || '超级守护';
        unitFen = 131400;
        itemId = -1020002;
      } else {
        guardName = rawName || '初爱守护';
      }
      const payId = `guard:${uid}:${endTime}:${guardLevel}:${openDays}`;
      if (isRecentDupKey(state, payId)) return;
      const { count: billingCount, amountFen } = resolveGuardBilling(unitFen, openDays);
      enqueueUser(uid, nick, avatar, ts, true);
      queued();
      pendingGifts.push({ room: state.room, ts, uid, nick, itemId, itemName: guardName, count: billingCount, amountFen, payId, templateType: 1020001 });
      state.statGifts++;
      state.statGuards++;
      log(`[guard] room=${state.room} uid=${uid} nick=${nick} name=${guardName} days=${openDays} count=${billingCount} yuan=${(amountFen / 100).toFixed(2)} op=${Number(p[17] ?? 0)} type=${guardType}`);
    } else if (uri === 1001 || uri === 1006) {
      // 贵族开通/续费/升级 (1001 NobleNotice / 1006 NobleLevelNotice)
      // p[0] = NobleBase: 0=lUid, 1=sNickName, 2=iLevel, 3=sName, 5=lPid, 9=lEndTime, 12=iOpenFlag(1=荣升/开通,2=续费), 13=iMonths, 18=sLogoUrl, 22=tLevel{0:iNobleLevel,1:iAttrType}, 25=fPayValue
      const p = new R(body).pick(NOBLE_MASK);
      const attrFromOuter = Number(p[1] ?? 0);
      if (uri === 1006 && attrFromOuter !== 66) return;
      const n = p[0] && typeof p[0] === 'object' ? p[0] : null;
      if (!n) return;
      const pid = Number(n[5] ?? 0);
      if (state.uid && pid && pid !== state.uid) return;
      const ts = Date.now();
      const uid = String(n[0] ?? '').trim();
      const nick = toStr(n[1]) || '匿名';
      const avatar = toAvatar(n[18]);
      const tLvl = n[22] && typeof n[22] === 'object' ? n[22] : {};
      const level = Number(tLvl[0] ?? n[2] ?? 0);
      const attrType = Number(tLvl[1] ?? attrFromOuter ?? 0);
      const openFlag = Number(n[12] ?? 0); // 1=开通/荣升, 2=续费
      const months = Math.max(1, Number(n[13] ?? 1) || 1);
      const endTime = Number(n[9] ?? 0);
      const fPayValue = Number(n[25] ?? 0);
      const isLegendary = attrType === 66 && openFlag === 1;
      const baseName = isLegendary ? '超神·帝皇' : (NOBLE_NAMES[level] || toStr(n[3]).trim() || `贵族Lv${level}`);
      const actionLabel = openFlag === 2 ? '续费' : '开通';
      const itemName = isLegendary ? '超神·帝皇' : `${actionLabel}${baseName}`;
      const itemId = isLegendary ? -100166 : -(100100 + Math.max(0, level));
      const payId = `noble:${uid}:${level}:${attrType}:${endTime}:${openFlag}:${months}`;
      if (isRecentDupKey(state, payId)) return;
      const tableUnitFen = openFlag === 2 ? (NOBLE_RENEW_FEN[level] || 0) : (NOBLE_OPEN_FEN[level] || 0);
      // 优先使用包内 fPayValue（元），否则回退官方价目表
      let amountFen = tableUnitFen * months;
      if (Number.isFinite(fPayValue) && fPayValue >= 10 && fPayValue <= 5000000) {
        amountFen = Math.round(fPayValue * 100);
      }
      if (amountFen > 0) {
        enqueueUser(uid, nick, avatar, ts, true);
        queued();
        pendingGifts.push({ room: state.room, ts, uid, nick, itemId, itemName, count: months, amountFen, payId, templateType: uri });
        state.statGifts++;
        state.statNobles++;
      }
      log(`[noble] room=${state.room} uri=${uri} uid=${uid} nick=${nick} name=${itemName} lv=${level} flag=${openFlag} months=${months} fPay=${fPayValue} yuan=${(amountFen / 100).toFixed(2)}`);
    } else if (uri === 7708 || uri === 7709) {
      // 主播等级与实时经验 (PresenterLevelNotice): 10 经验 = ¥1.00
      const p = new R(body).pick(EXP_MASK, EXP_NESTED);
      const base = p[0] && typeof p[0] === 'object' ? p[0] : null;
      if (!base) return;
      const pid = Number(base[0] ?? 0);
      if (state.uid && pid && pid !== state.uid) return;
      const level = Number(base[1] ?? 0) || 0;
      const exp = Number(base[2] ?? 0) || 0;
      if (exp > 0 && exp !== state.lastExp) {
        state.lastExp = exp;
        if (pendingExps.length >= QUEUE_HARD_LIMIT) {
          pendingExps.shift();
          recordDrop('exps');
        }
        queued();
        pendingExps.push({ room: state.room, ts: Date.now(), level, exp });
      }
    } else if (uri === 8006) {
      // 在线人数: a[0] = iAttendeeCount
      const a = new R(body).pick(ONLINE_MASK);
      const online = Number(a[0] ?? 0) || 0;
      const ts = Date.now();
      queued();
      pendingOnline.set(state.room, online);
      state.online = online;
      if (ts - state.lastSampleTs >= 10000) {
        if (pendingSamples.length >= QUEUE_HARD_LIMIT) {
          pendingSamples.shift();
          recordDrop('samples');
        }
        queued();
        pendingSamples.push({ room: state.room, ts, online });
        state.lastSampleTs = ts;
      }
    }
    if (pendingChats.length + pendingGifts.length >= FLUSH_MAX_BATCH) {
      flushBatch();
    }
  } catch (e) {
    log(`[msg] room ${state.room} uri=${uri} parse error: ${errorCode(e)}`);
  }
}

function handleFrame(state, data, hooks) {
  try {
    const raw = Buffer.isBuffer(data) ? data : Buffer.from(toArrayBuffer(data));
    const c = new R(raw).pick(FRAME_MASK);
    const cmdType = Number(c[0] ?? 0);
    if (cmdType === 17) {
      if (hooks && hooks.onSubAck) hooks.onSubAck();
      return;
    }
    if (cmdType === 21) {
      if (hooks && hooks.onHeartbeatAck) hooks.onHeartbeatAck();
      return;
    }
    const payload = c[1] ? (Buffer.isBuffer(c[1]) ? c[1] : Buffer.from(c[1])) : Buffer.alloc(0);
    if (cmdType === 7) {
      const r = new R(payload).pick(CMD7_MASK);
      const uri = Number(r[1] ?? 0);
      const body = r[2] ? (Buffer.isBuffer(r[2]) ? r[2] : Buffer.from(r[2])) : Buffer.alloc(0);
      dispatch(state, uri, body, r[5] ?? null);
    } else if (cmdType === 22) {
      const r = new R(payload).pick(CMD22_MASK);
      const items = Array.isArray(r[1]) ? r[1] : [];
      if (!items.length) return;
      for (const it of items) {
        const uri = Number(it[0] ?? 0);
        const body = it[1] ? (Buffer.isBuffer(it[1]) ? it[1] : Buffer.from(it[1])) : Buffer.alloc(0);
        dispatch(state, uri, body, it[2] ?? null);
      }
    }
  } catch (e) {
    log(`[msg] room ${state.room} frame decode error: ${errorCode(e)}`);
  }
}

// ---------- WebSocket 零丢包连接管理（虎牙 cmd20 应用层心跳 + cmd17 确认 + Make-before-break 换连） ----------
let running = true;

function openWsConn(state, uid) {
  let ws;
  let settledClose = false;
  let settledReady = false;
  let hbTimer = null;
  let hbAckTimer = null;
  let subAckTimer = null;
  let connectTimer = null;
  let resolveReady;
  let resolveClose;
  let resolveStale;
  let settledStale = false;
  const ready = new Promise((r) => { resolveReady = r; });
  const closed = new Promise((r) => { resolveClose = r; });
  const stale = new Promise((r) => { resolveStale = r; });
  const openedAt = Date.now();
  let lastAppActivityAt = openedAt;

  const markReady = () => {
    if (subAckTimer) { clearTimeout(subAckTimer); subAckTimer = null; }
    if (!settledReady) {
      settledReady = true;
      resolveReady(true);
    }
  };

  const clearHbAck = () => {
    if (hbAckTimer) { clearTimeout(hbAckTimer); hbAckTimer = null; }
  };

  const markStale = (reason) => {
    if (!settledStale && !settledClose) {
      settledStale = true;
      resolveStale(reason);
    }
  };

  const cleanup = (reason) => {
    if (hbTimer) { clearInterval(hbTimer); hbTimer = null; }
    clearHbAck();
    if (subAckTimer) { clearTimeout(subAckTimer); subAckTimer = null; }
    if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
    if (ws) state.activeSockets.delete(ws);
    if (!settledReady) {
      settledReady = true;
      resolveReady(false);
    }
    if (!settledClose) {
      settledClose = true;
      try {
        if (ws) {
          ws.removeAllListeners();
          ws.on('error', () => {});
          ws.terminate();
        }
      } catch {}
      resolveClose(reason);
    }
  };

  try {
    ws = new WebSocket(HUYA_WS_URL, { perMessageDeflate: false });
  } catch (e) {
    log(`[ws] room ${state.room} create error: ${errorCode(e)}`);
    cleanup('create-error');
    return { ready, closed, stale, close: () => cleanup('manual'), openedAt, isClosed: () => true };
  }

  state.activeSockets.add(ws);

  connectTimer = setTimeout(() => {
    log(`[ws] room ${state.room} connect timeout (${WS_CONNECT_TIMEOUT_MS}ms)`);
    cleanup('connect-timeout');
  }, WS_CONNECT_TIMEOUT_MS);

  ws.on('open', () => {
    if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
    lastAppActivityAt = Date.now();
    try {
      ws.send(sub(uid));
    } catch (e) {
      log(`[ws] room ${state.room} send subscribe error: ${errorCode(e)}`);
      cleanup('send-error');
      return;
    }
    log(`[ws] room ${state.room} connected uid=${uid}`);
    // 等 cmd 17 (RegisterGroupRsp) 确认后再算 ready（5s 兜底）
    subAckTimer = setTimeout(markReady, WS_SUB_ACK_TIMEOUT_MS);
    hbTimer = setInterval(() => {
      if (settledClose || !ws || ws.readyState !== WebSocket.OPEN) return;
      if (Date.now() - lastAppActivityAt >= WS_APP_LIVENESS_TIMEOUT_MS) {
        log(`[ws] room ${state.room} app-level silent for ${Math.round((Date.now() - lastAppActivityAt) / 1000)}s, triggering make-before-break replacement`);
        markStale('app-liveness-stale');
        return;
      }
      try {
        ws.send(HEARTBEAT_FRAME);
        ws.ping();
      } catch {
        cleanup('hb-send-error');
        return;
      }
      clearHbAck();
      hbAckTimer = setTimeout(() => {
        if (!settledStale && !settledClose) {
          log(`[ws] room ${state.room} cmd21 heartbeat slow (${WS_HEARTBEAT_TIMEOUT_MS}ms), triggering make-before-break replacement`);
          markStale('hb-stale');
        }
      }, WS_HEARTBEAT_TIMEOUT_MS);
    }, WS_HEARTBEAT_INTERVAL_MS);
  });

  // TCP pong proves only transport liveness; app-level liveness requires incoming WS frames (cmd21 / data).
  ws.on('pong', () => {});

  const frameHooks = {
    onSubAck: markReady,
    onHeartbeatAck: () => {
      lastAppActivityAt = Date.now();
      clearHbAck();
    },
  };

  ws.on('message', (data) => {
    lastAppActivityAt = Date.now();
    clearHbAck();
    handleFrame(state, data, frameHooks);
  });

  ws.on('error', (e) => {
    log(`[ws] room ${state.room} error: ${errorCode(e)}`);
    cleanup('error');
  });

  ws.on('close', (code) => {
    if (!settledClose) log(`[ws] room ${state.room} closed code=${code}`);
    cleanup('close');
  });

  return {
    ready,
    closed,
    stale,
    openedAt,
    isClosed: () => settledClose,
    close: (reason = 'replaced') => cleanup(reason),
  };
}

async function wsLoop(state) {
  let backoffMs = 2000;
  let current = null;
  let recycleDelayMs = nextRecycleMs();

  while (running) {
    if (state.uid == null) {
      await sleep(1000);
      continue;
    }

    if (!current || current.isClosed()) {
      const conn = openWsConn(state, state.uid);
      const ok = await conn.ready;
      if (!running) { conn.close('shutdown'); break; }
      if (!ok) {
        const jitter = Math.floor(backoffMs * (0.8 + Math.random() * 0.4));
        log(`[ws] room ${state.room} connect failed, retry in ${(jitter / 1000).toFixed(1)}s`);
        backoffMs = Math.min(backoffMs * 2, 30000);
        await sleep(jitter);
        continue;
      }
      current = conn;
      recycleDelayMs = nextRecycleMs();
    }

    // 等待：要么 20-30 分钟抖动无缝换连、要么应用层心跳/静默超时触发先建后断、要么连接真实断开
    let recycleTimer = null;
    const outcome = await Promise.race([
      current.closed.then((reason) => ({ kind: 'closed', reason })),
      current.stale.then((reason) => ({ kind: 'stale', reason })),
      new Promise((resolve) => {
        recycleTimer = setTimeout(() => resolve({ kind: 'recycle' }), recycleDelayMs);
      }),
    ]);
    if (recycleTimer) clearTimeout(recycleTimer);
    if (!running) {
      if (current) current.close('shutdown');
      break;
    }

    if (outcome.kind === 'recycle' || outcome.kind === 'stale') {
      // Make-before-break：先建新连接并等 cmd 17 进组确认，重叠 2s 后再优雅关闭旧连接（零断流）
      backoffMs = 2000;
      const next = openWsConn(state, state.uid);
      const nextOk = await next.ready;
      if (!running) {
        next.close('shutdown');
        current.close('shutdown');
        break;
      }
      if (nextOk) {
        await sleep(WS_OVERLAP_MS);
        const old = current;
        current = next;
        recycleDelayMs = nextRecycleMs();
        old.close(outcome.kind === 'stale' ? 'hb-replaced' : 'recycle-replaced');
        log(`[ws] room ${state.room} seamless ${outcome.kind} replace complete`);
      } else if (outcome.kind === 'stale') {
        // 旧连接已假死且新连失败，立刻关闭旧连走退避重连
        current.close('hb-replace-failed');
        current = null;
        await sleep(1500);
      } else {
        log(`[ws] room ${state.room} seamless recycle failed, keeping existing socket and retrying in 30s`);
        recycleDelayMs = WS_RECYCLE_RETRY_MS;
      }
      continue;
    }

    // 真实断开：根据存活时长决定退避重置或指数退避
    const livedMs = Date.now() - current.openedAt;
    if (livedMs >= 15000) backoffMs = 2000;
    current = null;
    const jitter = Math.floor(backoffMs * (0.8 + Math.random() * 0.4));
    log(`[ws] room ${state.room} reconnect in ${(jitter / 1000).toFixed(1)}s (reason=${outcome.reason})`);
    backoffMs = Math.min(backoffMs * 2, 30000);
    await sleep(jitter);
  }
}

// ---------- 元数据轮询 ----------
async function pollMeta(state) {
  const res = await fetch(
    `https://mp.huya.com/cache.php?m=Live&do=profileRoom&roomid=${encodeURIComponent(state.room)}`,
    { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) }
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  const d = j && j.data;
  if (!d) throw new Error('empty data');
  const p = d.profileInfo || {};
  const uid = p.uid != null ? Number(p.uid) : null;
  const nick = p.nick || '';
  const avatar = toAvatar(p.avatar180 || '');
  const rawFans = Number(p.activityCount || 0);
  const fans = Number.isFinite(rawFans) && rawFans > 0 ? Math.floor(rawFans) : 0;
  const liveStatus = d.liveStatus || 'OFF';
  const now = Date.now();

  if (uid != null) state.uid = uid;

  const open = await db.qGet('SELECT id FROM live_sessions WHERE room_id = ? AND end_ts IS NULL ORDER BY id DESC LIMIT 1', state.room);
  const isOn = liveStatus === 'ON';
  let openedSession = false;
  if (isOn) {
    state.lastLiveTs = now;
    if (!open) {
      await db.qRun('INSERT INTO live_sessions(room_id, uid, start_ts, end_ts) VALUES (?, ?, ?, NULL)', state.room, uid, now);
      openedSession = true;
    }
  } else if (open) {
    let lastLiveTs = Number(state.lastLiveTs || 0);
    if (!(lastLiveTs > 0)) {
      const roomRow = await db.qGet('SELECT last_live_ts FROM rooms WHERE room_id = ?', state.room);
      lastLiveTs = Number((roomRow && roomRow.last_live_ts) || 0);
    }
    const metaIntervalMs = typeof META_INTERVAL_MS === 'number' ? META_INTERVAL_MS : 45 * 1000;
    if (lastLiveTs > 0 && now - lastLiveTs > 2 * metaIntervalMs) {
      await db.qRun(
        'UPDATE live_sessions SET end_ts = GREATEST(start_ts, ?) WHERE room_id = ? AND end_ts IS NULL',
        lastLiveTs,
        state.room
      );
      log(`[meta] room ${state.room} closed stale live_session at last_live_ts=${lastLiveTs} (gap=${Math.round((now - lastLiveTs) / 1000)}s)`);
    } else {
      await db.qRun('UPDATE live_sessions SET end_ts = ? WHERE room_id = ? AND end_ts IS NULL', now, state.room);
    }
  }

  await db.qRun(
    `UPDATE rooms SET
       uid = COALESCE(?, uid),
       nick = COALESCE(NULLIF(?, ''), nick),
       avatar = COALESCE(NULLIF(?, ''), avatar),
       fans = CASE WHEN ? > 0 THEN ? ELSE fans END,
       live_status = ?,
       live_since = CASE WHEN ? THEN (CASE WHEN ? THEN ? ELSE COALESCE(live_since, ?) END) ELSE NULL END,
       last_live_ts = CASE WHEN ? THEN ? ELSE last_live_ts END,
       updated_at = ?
     WHERE room_id = ?`,
    uid, nick, avatar, fans, fans, liveStatus,
    isOn, openedSession, now, now,
    isOn, now,
    now, state.room
  );

  if (state.lastStatus !== liveStatus) {
    log(`[meta] room ${state.room} live_status=${liveStatus} uid=${uid ?? '-'} nick=${nick || '-'} session=${open ? 'open' : 'none'}`);
    state.lastStatus = liveStatus;
  }
}

async function metaLoop(state) {
  while (running) {
    try {
      await pollMeta(state);
    } catch (e) {
      log(`[meta] room ${state.room} fetch error: ${errorCode(e)}`);
    }
    await sleep(nextMetaIntervalMs());
  }
}

// ---------- 水印与热词辅助 ----------
async function getFinalizedDayWatermark() {
  if (typeof rollupMod.getWatermark === 'function') {
    try {
      const wm = await rollupMod.getWatermark(db, 'finalized_day');
      const v = wm && (wm.valueText || wm.value_text);
      if (v) return String(v).trim();
    } catch {}
  }
  const row = await db.qGet("SELECT value FROM meta WHERE key = 'finalized_day'");
  return row && row.value ? String(row.value).trim() : '';
}

async function setFinalizedDayWatermark(dayStr) {
  const val = String(dayStr || '').trim();
  if (!val) return;
  if (typeof rollupMod.setWatermark === 'function') {
    try {
      await rollupMod.setWatermark(db, 'finalized_day', { valueText: val, lastTs: Date.now() });
    } catch {}
  }
  await db.qRun(
    "INSERT INTO meta(key, value) VALUES ('finalized_day', ?) ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value",
    val
  );
}

function getRoomKeywordsMapForDay(dayStr) {
  const map = new Map();
  for (const s of states) {
    if (s.keywordDay === dayStr) {
      map.set(s.room, s.keywordSketch ? s.keywordSketch.topKeyword() : '');
    } else if (s.prevKeywordDay === dayStr) {
      map.set(s.room, s.prevTopKeyword || '');
    }
  }
  return map.size ? map : undefined;
}

// ---------- 分批清理与分区生命周期 ----------
let cleaning = false;
let lastFrozenPartitionDay = '';

async function detectPartitionedTables() {
  if (typeof partitionsMod === 'undefined' || !partitionsMod || typeof partitionsMod.getTableRelkinds !== 'function') {
    return new Set();
  }
  try {
    const relkinds = await partitionsMod.getTableRelkinds(db);
    const out = new Set();
    for (const [tbl, kind] of Object.entries(relkinds || {})) {
      if (kind === 'p') out.add(tbl);
    }
    return out;
  } catch {
    return new Set();
  }
}

async function deleteInChunks(sql, cutoff, chunkLimit = 5000) {
  let total = 0;
  while (running) {
    const ch = (await db.qRun(sql, cutoff)).rowCount;
    total += ch;
    if (ch < chunkLimit) break;
    await sleep(50);
  }
  return total;
}

async function cleanup() {
  if (cleaning || !running) return;
  cleaning = true;
  try {
    const now = Date.now();
    const rawCutoff = now - KEEP_CHAT_DAYS * DAY_MS;
    const finalizedDay = await getFinalizedDayWatermark();
    const finalizedBounds = finalizedDay && typeof rollupMod.dayBoundsMs === 'function'
      ? rollupMod.dayBoundsMs(finalizedDay)
      : null;

    const partitioned = await detectPartitionedTables();
    let ensuredCount = 0;
    let droppedPartitions = [];
    let frozenPartitions = [];

    if (partitioned.size > 0) {
      const partTables = [...partitioned];
      const ensured = await partitionsMod.ensureDailyPartitions(db, now, {
        daysAhead: 3,
        tables: partTables,
        tryLock: true,
        log: (m) => log(`[cleanup:partitions] ${m}`),
      });
      ensuredCount = Array.isArray(ensured && ensured.created) ? ensured.created.length : 0;

      if (finalizedBounds && Number.isFinite(finalizedBounds.end)) {
        droppedPartitions = await partitionsMod.dropExpiredPartitions(db, now, {
          keepDays: KEEP_CHAT_DAYS,
          keepDaysByTable: {
            chats: KEEP_CHAT_DAYS,
            gifts: KEEP_CHAT_DAYS,
            online_samples: KEEP_SAMPLE_DAYS,
            exp_samples: KEEP_CHAT_DAYS,
          },
          finalizedDay,
          tables: partTables,
          tryLock: true,
          log: (m) => log(`[cleanup:partitions] ${m}`),
        });
      } else {
        log('[cleanup] skipped partition drop: finalized_day watermark missing');
      }

      const todayStr = typeof rollupMod.formatYmd === 'function' ? rollupMod.formatYmd(now) : formatBeijingYmd(now);
      const todayBounds = typeof rollupMod.dayBoundsMs === 'function' ? rollupMod.dayBoundsMs(todayStr) : null;
      const yesterdayStr = todayBounds
        ? (typeof rollupMod.formatYmd === 'function' ? rollupMod.formatYmd(todayBounds.start - DAY_MS) : formatBeijingYmd(todayBounds.start - DAY_MS))
        : '';
      if (yesterdayStr && lastFrozenPartitionDay !== yesterdayStr && typeof partitionsMod.freezeClosedPartitions === 'function') {
        const freezeRes = await partitionsMod.freezeClosedPartitions(db, now, {
          tables: partTables,
          log: (m) => log(`[cleanup:partitions] ${m}`),
        });
        frozenPartitions = Array.isArray(freezeRes && freezeRes.frozen) ? freezeRes.frozen : [];
        lastFrozenPartitionDay = yesterdayStr;
      }
    }

    let c1 = 0;
    let c2 = 0;
    const needLegacyChats = !partitioned.has('chats');
    const needLegacyGifts = !partitioned.has('gifts');
    if (needLegacyChats || needLegacyGifts) {
      if (finalizedBounds && Number.isFinite(finalizedBounds.end)) {
        const safeRawCutoff = Math.min(rawCutoff, finalizedBounds.end);
        if (needLegacyChats) {
          c1 = await deleteInChunks('DELETE FROM chats WHERE id IN (SELECT id FROM chats WHERE ts < ? LIMIT 5000)', safeRawCutoff, 5000);
        }
        if (needLegacyGifts) {
          c2 = await deleteInChunks('DELETE FROM gifts WHERE id IN (SELECT id FROM gifts WHERE ts < ? LIMIT 5000)', safeRawCutoff, 5000);
        }
      } else {
        log('[cleanup] skipped raw chats/gifts purge: finalized_day watermark missing');
      }
    }

    const c3 = !partitioned.has('online_samples')
      ? await deleteInChunks('DELETE FROM online_samples WHERE id IN (SELECT id FROM online_samples WHERE ts < ? LIMIT 5000)', now - KEEP_SAMPLE_DAYS * DAY_MS, 5000)
      : 0;
    const c3b = !partitioned.has('exp_samples')
      ? await deleteInChunks('DELETE FROM exp_samples WHERE id IN (SELECT id FROM exp_samples WHERE ts < ? LIMIT 5000)', now - KEEP_CHAT_DAYS * DAY_MS, 5000)
      : 0;
    const c4 = await deleteInChunks('DELETE FROM live_sessions WHERE id IN (SELECT id FROM live_sessions WHERE end_ts IS NOT NULL AND end_ts < ? LIMIT 2000)', now - KEEP_SESSION_DAYS * DAY_MS, 2000);
    const c5 = await deleteInChunks('DELETE FROM users WHERE uid IN (SELECT uid FROM users WHERE last_seen > 0 AND last_seen < ? LIMIT 5000)', now - KEEP_USER_DAYS * DAY_MS, 5000);
    const partSummary = partitioned.size > 0
      ? ` partitions_created=${ensuredCount} partitions_dropped=${droppedPartitions.length} partitions_frozen=${frozenPartitions.length}`
      : '';
    log(`[cleanup] removed chats=${c1} gifts=${c2} samples=${c3} exps=${c3b} sessions=${c4} users=${c5}${partSummary} finalized=${finalizedDay || 'none'}`);
  } catch (e) {
    log(`[cleanup] error: ${errorCode(e)}`);
  } finally {
    cleaning = false;
  }
}

// ---------- 启动与优雅停机 ----------
async function shutdown(sig, exitCode = 0) {
  if (!running) return;
  running = false;
  log(`[main] ${sig} received, flushing and exiting`);
  clearInterval(beatTimer);
  clearInterval(flushTimer);
  clearTimeout(firstCleanup);
  clearTimeout(firstRollup);
  clearInterval(cleanupTimer);
  clearInterval(rollupTimer);
  clearInterval(statsTimer);
  for (const s of states) {
    for (const ws of s.activeSockets) {
      try {
        ws.removeAllListeners();
        ws.on('error', () => {});
        ws.terminate();
      } catch {}
    }
    s.activeSockets.clear();
  }
  const report = reason => log('[shutdown] ' + JSON.stringify({
    reason, pending:counts(), inFlight:writing?.counts || {}, drops:shutdownDrops || {}
  }));
  // Leave a margin before the container's stop deadline, including pool.end().
  const watchdog = setTimeout(() => {
    persistSpillWalIfPossible('timeout');
    report('timeout');
    process.exit(1);
  }, 8000);
  try {
    if (!await drainWrites()) {
      persistSpillWalIfPossible('shutdown');
      report('incomplete');
      exitCode = 1;
    }
    await db.pool.end();
  } catch {
    persistSpillWalIfPossible('failed');
    report('failed');
    exitCode = 1;
  }
  clearTimeout(watchdog);
  process.exit(exitCode);
}

process.on('uncaughtException', (e) => {
  log(`[fatal] uncaughtException: ${errorCode(e)}`);
  shutdown('uncaughtException', 1);
});
process.on('unhandledRejection', (e) => {
  log(`[error] unhandledRejection: ${errorCode(e)}`);
});
process.on('SIGINT', () => shutdown('SIGINT', 0));
process.on('SIGTERM', () => shutdown('SIGTERM', 0));

log(`[main] collector start db=postgresql rooms=${roomIds.join(',')} keep_days=${KEEP_CHAT_DAYS} started_at=${STARTED_AT}`);

await replaySpillWal();

const schedule = maintenanceQueue({
  cleanup,
  log,
  running: () => running,
  formatDay: formatYmd,
  getFinalizedDay: getFinalizedDayWatermark,
  setFinalizedDay: setFinalizedDayWatermark,
  paceMs: 2000,
  async rollup(day) {
    const roomKeywordsMap = getRoomKeywordsMapForDay(day);
    const today = formatYmd(Date.now());
    let n;
    if (day === today && typeof rollupMod.rollupIncrementalTick === 'function') {
      const res = await rollupMod.rollupIncrementalTick(db, { roomKeywordsMap, reconcileMinutes: true });
      n = res && typeof res === 'object' ? (res.roomsUpdated ?? 0) : res;
    } else {
      n = await rollupDay(db, day, { roomKeywordsMap, serial: true });
    }
    log(`[rollup] updated daily_room_stats day=${day} rooms=${n}`);
  },
});
const firstRollup = setTimeout(() => schedule('rollup'), 15000);
const firstCleanup = setTimeout(() => schedule('cleanup'), 180000);
const cleanupTimer = setInterval(() => schedule('cleanup'), 60 * 60 * 1000);
const rollupTimer = setInterval(() => schedule('rollup'), 15 * 60 * 1000);

const statsTimer = setInterval(() => {
  const parts = [];
  for (const s of states) {
    const extra = (s.statGuards || s.statNobles) ? ` guard+${s.statGuards} noble+${s.statNobles}` : '';
    parts.push(`room ${s.room} chats+${s.statChats} gifts+${s.statGifts}${extra} online=${s.online}`);
    s.statChats = 0;
    s.statGifts = 0;
    s.statGuards = 0;
    s.statNobles = 0;
  }
  log(`[stats] ${parts.join(' | ')}`);
}, 5 * 60 * 1000);

for (const s of states) {
  metaLoop(s);
  wsLoop(s);
}
