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
import { formatYmd, isVerificationChat, rollupDay } from './rollup.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UA = 'Mozilla/5.0 (Linux; Android 10)';
const DATA_DIR = process.env.DATA_DIR || '/opt/niuniu-dev/data';
const META_INTERVAL_MS = 45 * 1000;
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
const WS_CONNECT_TIMEOUT_MS = 15 * 1000;
const WS_RECYCLE_MS = 25 * 60 * 1000;
const WS_OVERLAP_MS = 2000;
const WS_SUB_ACK_TIMEOUT_MS = 5000;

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
    await db.qRun(
      "INSERT INTO meta(key, value) VALUES ('collector_heartbeat', ?) ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value",
      String(Date.now())
    );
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

// ---------- 500ms 批量写缓冲（多行 INSERT 一次往返） ----------
let pendingChats = [];
let pendingGifts = [];
let pendingUsers = new Map();
let pendingOnline = new Map();
let pendingSamples = [];
let pendingExps = [];
let pendingDrops = {};
let flushErrors = 0;
let activeFlush = null;
let shutdownDrops = null;
let pendingSince = 0;
let writing = null;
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

function flushBatch() {
  if (!activeFlush) activeFlush = writeBatch().finally(() => { activeFlush = null; });
  return activeFlush;
}

async function writeBatch() {
  if (
    !pendingChats.length &&
    !pendingGifts.length &&
    !pendingUsers.size &&
    !pendingOnline.size &&
    !pendingSamples.length &&
    !pendingExps.length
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
  const hasOthers = Boolean(users.size || chats.length || onlines.size || samples.length || exps.length);
  let giftsErr = null;
  let othersErr = null;

  try {
    if (hasGifts) {
      try {
        await db.withTx(async (tx) => {
          if (typeof tx.qRun === 'function') {
            await tx.qRun('SET LOCAL synchronous_commit = off');
          }
          const gRows = gifts.map((g) => [g.room, g.ts, g.uid, g.uid ? '' : g.nick, g.itemId, g.itemName, g.count, g.amountFen, '', g.payId || '', g.templateType || 0]);
          await batchInsertTx(tx, 'gifts', ['room_id', 'ts', 'uid', 'nick', 'item_id', 'item_name', 'count', 'amount_fen', 'avatar', 'pay_id', 'template_type'], gRows);
        });
      } catch (e) {
        giftsErr = e;
      }
    }

    if (hasOthers) {
      try {
        await db.withTx(async (tx) => {
          if (typeof tx.qRun === 'function') {
            await tx.qRun('SET LOCAL synchronous_commit = off');
          }
          if (users.size) {
            const uRows = [...users.values()]
              .sort((a, b) => (String(a.uid) < String(b.uid) ? -1 : String(a.uid) > String(b.uid) ? 1 : 0))
              .map((u) => [u.uid, u.nick, u.avatar, u.firstTs, u.lastTs]);
            await batchInsertTx(
              tx,
              'users',
              ['uid', 'nick', 'avatar', 'first_seen', 'last_seen'],
              uRows,
              ` ON CONFLICT(uid) DO UPDATE SET
                nick = CASE WHEN EXCLUDED.nick <> '' AND EXCLUDED.nick <> '匿名' THEN EXCLUDED.nick ELSE users.nick END,
                avatar = CASE WHEN EXCLUDED.avatar <> '' THEN EXCLUDED.avatar ELSE users.avatar END,
                first_seen = CASE WHEN users.first_seen = 0 OR EXCLUDED.first_seen < users.first_seen THEN EXCLUDED.first_seen ELSE users.first_seen END,
                last_seen = GREATEST(users.last_seen, EXCLUDED.last_seen)`
            );
          }
          if (chats.length) {
            const cRows = chats.map((c) => [c.room, c.ts, c.uid, c.uid ? '' : c.nick, c.content, '', isVerifyChat(c) ? 1 : 0]);
            await batchInsertTx(tx, 'chats', ['room_id', 'ts', 'uid', 'nick', 'content', 'avatar', 'is_verify'], cRows);
          }
          for (const [room, online] of onlines.entries()) {
            await tx.qRun('UPDATE rooms SET online = ? WHERE room_id = ?', online, room);
          }
          if (samples.length) {
            await batchInsertTx(tx, 'online_samples', ['room_id', 'ts', 'online'], samples.map((s) => [s.room, s.ts, s.online]));
          }
          if (exps.length) {
            await batchInsertTx(tx, 'exp_samples', ['room_id', 'ts', 'level', 'exp'], exps.map((ex) => [ex.room, ex.ts, ex.level, ex.exp]));
          }
        });
      } catch (e) {
        othersErr = e;
      }
    }

    if (!giftsErr && !othersErr) {
      monitor.result(performance.now()-started, true, {}, ingressDrops);
      flushErrors = 0;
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
const roomUidRows = await db.qAll('SELECT room_id, uid FROM rooms');
const roomUidMap = new Map(roomUidRows.map((r) => [String(r.room_id), r.uid != null ? Number(r.uid) : null]));
const states = roomIds.map((room) => ({
  room,
  uid: roomUidMap.has(room) ? roomUidMap.get(room) : null,
  seen: new Set(),
  recentKeys: new Map(),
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
function baseinfo() {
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
}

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
  if (state.seen.has(key)) return true;
  state.seen.add(key);
  if (state.seen.size > 12000) {
    const oldest = state.seen.values().next().value;
    state.seen.delete(oldest);
  }
  return false;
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

// ---------- 消息解析 ----------
function dispatch(state, uri, body, msgId) {
  if (!running) return;
  try {
    if (msgId != null && isDuplicate(state, msgId)) return;
    if (uri === 1400) {
      // 弹幕: m[0] 用户结构 (0=uid,2=nick,4=avatar)，m[3] 内容
      const m = new R(body).all();
      const u = m[0] && typeof m[0] === 'object' ? m[0] : {};
      const ts = Date.now();
      const uid = String(u[0] ?? '').trim();
      const nick = toStr(u[2]) || '匿名';
      const avatar = toAvatar(u[4]);
      const content = toStr(m[3]);
      const isVerify = Boolean(isVerificationChat(content));
      enqueueUser(uid, nick, avatar, ts, isVerify);
      enqueueChat({ room: state.room, ts, uid, nick, content, isVerify: isVerify ? 1 : 0 });
      state.statChats++;
    } else if (uri === 6501) {
      // 礼物: g[0]=iItemType, g[1]=strPayId, g[2]=数量, g[4]=uid, g[6]=nick, g[14]=avatar, g[16]=iTemplateType, g[20]=sPropsName, g[41]=lPayTotal(分)
      const g = new R(body).all();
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
      const p = new R(body).all();
      const pid = Number(p[0] ?? 0);
      if (state.uid && pid && pid !== state.uid) return;
      const noticeType = Number(p[5] ?? 0);
      if (noticeType !== 0) return; // 仅计 ENT_NEW (开通/续费/升级)，跳过 ENT_ENTER (进场)
      const ts = Date.now();
      const uid = String(p[3] ?? '').trim();
      const nick = toStr(p[4]) || '匿名';
      const avatar = toAvatar(p[9]);
      const openDays = Number(p[6] ?? 30) || 30;
      const months = Math.max(1, Math.floor(openDays / 30));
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
      const amountFen = unitFen * months;
      enqueueUser(uid, nick, avatar, ts, true);
      queued();
      pendingGifts.push({ room: state.room, ts, uid, nick, itemId, itemName: guardName, count: months, amountFen, payId, templateType: 1020001 });
      state.statGifts++;
      state.statGuards++;
      log(`[guard] room=${state.room} uid=${uid} nick=${nick} name=${guardName} months=${months} yuan=${(amountFen / 100).toFixed(2)} op=${Number(p[17] ?? 0)} type=${guardType}`);
    } else if (uri === 1001 || uri === 1006) {
      // 贵族开通/续费/升级 (1001 NobleNotice / 1006 NobleLevelNotice)
      // p[0] = NobleBase: 0=lUid, 1=sNickName, 2=iLevel, 3=sName, 5=lPid, 9=lEndTime, 12=iOpenFlag(1=荣升/开通,2=续费), 13=iMonths, 18=sLogoUrl, 22=tLevel{0:iNobleLevel,1:iAttrType}, 25=fPayValue
      const p = new R(body).all();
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
      const p = new R(body).all();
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
      const a = new R(body).all();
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
    const c = new R(raw).all();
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
      const r = new R(payload).all();
      const uri = Number(r[1] ?? 0);
      const body = r[2] ? (Buffer.isBuffer(r[2]) ? r[2] : Buffer.from(r[2])) : Buffer.alloc(0);
      dispatch(state, uri, body, r[5] ?? null);
    } else if (cmdType === 22) {
      const r = new R(payload).all();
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
    ws = new WebSocket('wss://wsapi.huya.com/?baseinfo=' + baseinfo(), { perMessageDeflate: false });
  } catch (e) {
    log(`[ws] room ${state.room} create error: ${errorCode(e)}`);
    cleanup('create-error');
    return { ready, closed, close: () => cleanup('manual'), openedAt, isClosed: () => true };
  }

  state.activeSockets.add(ws);

  connectTimer = setTimeout(() => {
    log(`[ws] room ${state.room} connect timeout (${WS_CONNECT_TIMEOUT_MS}ms)`);
    cleanup('connect-timeout');
  }, WS_CONNECT_TIMEOUT_MS);

  ws.on('open', () => {
    if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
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
          settledStale = true;
          log(`[ws] room ${state.room} cmd21 heartbeat slow (${WS_HEARTBEAT_TIMEOUT_MS}ms), triggering make-before-break replacement`);
          resolveStale('hb-stale');
        }
      }, WS_HEARTBEAT_TIMEOUT_MS);
    }, WS_HEARTBEAT_INTERVAL_MS);
  });

  ws.on('pong', () => {
    clearHbAck();
  });

  const frameHooks = {
    onSubAck: markReady,
    onHeartbeatAck: clearHbAck,
  };

  ws.on('message', (data) => {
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
    }

    // 等待：要么 25 分钟无缝换连、要么心跳变慢触发无缝先建后断、要么连接真实断开
    let recycleTimer = null;
    const outcome = await Promise.race([
      current.closed.then((reason) => ({ kind: 'closed', reason })),
      current.stale.then((reason) => ({ kind: 'stale', reason })),
      new Promise((resolve) => {
        recycleTimer = setTimeout(() => resolve({ kind: 'recycle' }), WS_RECYCLE_MS);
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
        old.close(outcome.kind === 'stale' ? 'hb-replaced' : 'recycle-replaced');
        log(`[ws] room ${state.room} seamless ${outcome.kind} replace complete`);
      } else if (outcome.kind === 'stale') {
        // 旧连接已假死且新连失败，立刻关闭旧连走退避重连
        current.close('hb-replace-failed');
        current = null;
        await sleep(1500);
      } else {
        log(`[ws] room ${state.room} seamless recycle failed, keeping existing socket and retrying in 30s`);
        await sleep(30000);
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
  const liveStatus = d.liveStatus || 'OFF';
  const now = Date.now();

  await db.qRun(
    `UPDATE rooms SET
       uid = COALESCE(?, uid),
       nick = COALESCE(NULLIF(?, ''), nick),
       avatar = COALESCE(NULLIF(?, ''), avatar),
       live_status = ?,
       updated_at = ?
     WHERE room_id = ?`,
    uid, nick, avatar, liveStatus, now, state.room
  );
  if (uid != null) state.uid = uid;

  const open = await db.qGet('SELECT id FROM live_sessions WHERE room_id = ? AND end_ts IS NULL ORDER BY id DESC LIMIT 1', state.room);
  if (liveStatus === 'ON') {
    if (!open) {
      await db.qRun('INSERT INTO live_sessions(room_id, uid, start_ts, end_ts) VALUES (?, ?, ?, NULL)', state.room, uid, now);
      await db.qRun('UPDATE rooms SET live_since = ? WHERE room_id = ?', now, state.room);
    }
    await db.qRun('UPDATE rooms SET last_live_ts = ? WHERE room_id = ?', now, state.room);
  } else {
    if (open) {
      await db.qRun('UPDATE live_sessions SET end_ts = ? WHERE room_id = ? AND end_ts IS NULL', now, state.room);
    }
    await db.qRun('UPDATE rooms SET live_since = NULL WHERE room_id = ?', state.room);
  }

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
    await sleep(META_INTERVAL_MS);
  }
}

// ---------- 分批清理 ----------
let cleaning = false;
async function deleteInChunks(sql, cutoff) {
  let total = 0;
  while (running) {
    const ch = (await db.qRun(sql, cutoff)).rowCount;
    total += ch;
    if (ch < 5000) break;
    await sleep(50);
  }
  return total;
}

async function cleanup() {
  if (cleaning || !running) return;
  cleaning = true;
  try {
    const now = Date.now();
    const c1 = await deleteInChunks('DELETE FROM chats WHERE id IN (SELECT id FROM chats WHERE ts < ? LIMIT 5000)', now - KEEP_CHAT_DAYS * DAY_MS);
    const c2 = await deleteInChunks('DELETE FROM gifts WHERE id IN (SELECT id FROM gifts WHERE ts < ? LIMIT 5000)', now - KEEP_CHAT_DAYS * DAY_MS);
    const c3 = await deleteInChunks('DELETE FROM online_samples WHERE id IN (SELECT id FROM online_samples WHERE ts < ? LIMIT 5000)', now - KEEP_SAMPLE_DAYS * DAY_MS);
    const c3b = await deleteInChunks('DELETE FROM exp_samples WHERE id IN (SELECT id FROM exp_samples WHERE ts < ? LIMIT 5000)', now - KEEP_CHAT_DAYS * DAY_MS);
    const c4 = (await db.qRun('DELETE FROM live_sessions WHERE end_ts IS NOT NULL AND end_ts < ?', now - KEEP_SESSION_DAYS * DAY_MS)).rowCount;
    const c5 = await deleteInChunks('DELETE FROM users WHERE uid IN (SELECT uid FROM users WHERE last_seen > 0 AND last_seen < ? LIMIT 5000)', now - KEEP_USER_DAYS * DAY_MS);
    log(`[cleanup] removed chats=${c1} gifts=${c2} samples=${c3} exps=${c3b} sessions=${c4} users=${c5}`);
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
    report('timeout');
    process.exit(1);
  }, 8000);
  try {
    if (!await drainWrites()) {
      report('incomplete');
      exitCode = 1;
    }
    await db.pool.end();
  } catch {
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

const schedule = maintenanceQueue({
  cleanup, log, running: () => running, formatDay: formatYmd,
  async rollup(day) {
    const n = await rollupDay(db, day);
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
