// 虎牙大哥消费与活动盲盒归因引擎（零外部依赖，热加载 lottery_catalog.json）
// 口径：
//   - direct（普通直刷礼物）：spend = fen, output = fen, pnl = 0
//   - ticket（活动门票）：spend = fen, output = 0
//   - prize（活动开奖产出）：spend = 0, output = fen
// 判定策略：
//   1. 门票按 item_id / item_name 精确匹配；
//   2. 专属奖品按 item_id / item_name 直接归属对应活动产出；
//   3. 伴生奖品仅在同用户同房 ±5s（或同 pay_id）存在对应门票时归为该活动产出，否则按普通直刷处理（盈亏=0）；
//   4. 未知非白名单付费礼物在同用户同房 ±1.5s 紧跟某张门票出现时，自动配对为该门票的开奖产出（自动兼容抽铁/打鸟/新活动奖品）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CATALOG_PATH = path.join(__dirname, 'lottery_catalog.json');

const num = (v) => (v == null ? 0 : Number(v) || 0);
const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * 计算虎牙守护开通/续费/升级账单金额与数量：
 * - openDays > 0 && openDays < 30：按天折算（如 7 天 / 15 天短期体验或活动守护），count = 1
 * - openDays >= 30：按整月计费，months = Math.max(1, Math.floor(openDays / 30))
 */
export function calculateGuardBilling(unitFen, openDays) {
  const unit = Math.max(0, Number(unitFen) || 0);
  const days = Number(openDays) || 30;
  if (days > 0 && days < 30) {
    return { count: 1, amountFen: Math.round((unit * days) / 30) };
  }
  const months = Math.max(1, Math.floor(days / 30));
  return { count: months, amountFen: unit * months };
}

const CATALOG_TTL_MS = 60_000;
let cachedCatalog = { path: '', mtimeMs: 0, checkedAt: 0, compiled: null };

export function loadLotteryCatalog(catalogPath = DEFAULT_CATALOG_PATH) {
  const now = Date.now();
  if (
    cachedCatalog.compiled &&
    cachedCatalog.path === catalogPath &&
    now - cachedCatalog.checkedAt < CATALOG_TTL_MS
  ) {
    return cachedCatalog.compiled;
  }
  let mtimeMs = 0;
  try {
    mtimeMs = fs.statSync(catalogPath).mtimeMs;
  } catch {
    if (!cachedCatalog.compiled) {
      cachedCatalog = { path: catalogPath, mtimeMs: 0, checkedAt: now, compiled: compileCatalog({}) };
    } else if (cachedCatalog.path === catalogPath) {
      cachedCatalog.checkedAt = now;
    }
    return cachedCatalog.compiled;
  }
  if (cachedCatalog.compiled && cachedCatalog.path === catalogPath && cachedCatalog.mtimeMs === mtimeMs) {
    cachedCatalog.checkedAt = now;
    return cachedCatalog.compiled;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
    cachedCatalog = { path: catalogPath, mtimeMs, checkedAt: now, compiled: compileCatalog(raw) };
  } catch {
    if (!cachedCatalog.compiled) {
      cachedCatalog = { path: catalogPath, mtimeMs: 0, checkedAt: now, compiled: compileCatalog({}) };
    }
  }
  return cachedCatalog.compiled;
}

function compileCatalog(raw) {
  const windowMs = Math.max(1000, Number(raw && raw.attribution_window_ms) || 5000);
  const autoPairWindowMs = Math.max(500, Number(raw && raw.auto_pair_window_ms) || 1500);
  const directWhitelistIds = new Set((raw && Array.isArray(raw.direct_whitelist_ids) ? raw.direct_whitelist_ids : []).map(Number));
  const activities = [];
  const activityById = new Map();
  const ticketById = new Map();
  const ticketByName = new Map();
  const exclById = new Map();
  const exclByName = new Map();
  const compById = new Map();
  const compByName = new Map();

  for (const act of (raw && Array.isArray(raw.activities) ? raw.activities : [])) {
    if (!act || !act.id) continue;
    const def = {
      id: String(act.id),
      name: String(act.name || act.id),
      desc: String(act.desc || ''),
    };
    activities.push(def);
    activityById.set(def.id, def);
    for (const id of (act.ticket_ids || [])) ticketById.set(Number(id), def.id);
    for (const nm of (act.ticket_names || [])) ticketByName.set(String(nm).trim(), def.id);
    for (const id of (act.exclusive_prize_ids || [])) exclById.set(Number(id), def.id);
    for (const nm of (act.exclusive_prize_names || [])) exclByName.set(String(nm).trim(), def.id);
    for (const id of (act.companion_prize_ids || [])) compById.set(Number(id), def.id);
    for (const nm of (act.companion_prize_names || [])) compByName.set(String(nm).trim(), def.id);
  }

  return {
    windowMs,
    autoPairWindowMs,
    directWhitelistIds,
    activities,
    activityById,
    ticketById,
    ticketByName,
    exclById,
    exclByName,
    compById,
    compByName,
  };
}

function isAlwaysDirect(cat, itemId) {
  const id = Number(itemId) || 0;
  if (id < 0) return true; // 守护 / 贵族开通续费（合成 item_id；不参与盲盒门票自学习与未知活动兜底配对，仅显式配置为 companion_prize 时按对应活动归因）
  if (id >= 30000000) return true; // 主播定制专属直刷礼物
  return cat.directWhitelistIds.has(id);
}

// 虎牙系统派发盲盒开奖礼物的 pay_id 固定渠道码特征（第 15~16 位为 "00"）
function isServerPrizePayId(payId) {
  const s = String(payId || '').trim();
  return s.length >= 16 && s[14] === '0' && s[15] === '0';
}

/**
 * 对一组礼物行执行三层上下文归因（支持任意顺序输入，内部按 uid/room_id/ts 排序扫描）。
 * 1. 静态配置表（lottery_catalog.json）精确匹配；
 * 2. 零配置动态自学习：若任意未知非白名单客户端直购道具在同人同房 [-300ms, +3500ms] 内触发了
 *    虎牙系统派发奖品（pay_id[14..16] === '00'），自动将该道具识别为新活动盲盒门票（防新活动 0 点上线双算）；
 * 3. 伴生奖品与未知奖品上下文配对。
 * 输入行字段：{ id, ts, room_id, uid, item_id, item_name, count, amount_fen, pay_id? }
 * 输出对象数组：{ row, kind: 'direct'|'ticket'|'prize', activityId: string|null, activityName?: string, spendFen, outputFen }
 */
export function attributeGifts(rows, catalogPath = DEFAULT_CATALOG_PATH) {
  const cat = loadLotteryCatalog(catalogPath);
  if (!Array.isArray(rows) || !rows.length) return [];

  const autoTickets = discoverTickets(rows, cat);
  return classifyGifts(rows, cat, autoTickets);
}

function discoverTickets(rows, cat, autoTickets = new Map(), from = -Infinity, to = Infinity) {
  // 预扫描：基于虎牙系统派奖 pay_id 渠道码 "00" 动态识别未收录的新活动盲盒门票
  const byRoomUser = new Map(); // rid -> Map<uid, Row[]>
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (num(r.amount_fen) <= 0) continue;
    const uid = String(r.uid || '');
    if (!uid) continue;
    const rid = String(r.room_id || '');
    let uMap = byRoomUser.get(rid);
    if (!uMap) {
      uMap = new Map();
      byRoomUser.set(rid, uMap);
    }
    let arr = uMap.get(uid);
    if (!arr) {
      arr = [];
      uMap.set(uid, arr);
    }
    arr.push(r);
  }
  for (const uMap of byRoomUser.values()) {
    for (const arr of uMap.values()) {
      arr.sort((a, b) => (num(a.ts) - num(b.ts)) || (num(a.id) - num(b.id)));
      for (let i = 0; i < arr.length; i++) {
        const a = arr[i];
        if (a.ts < from || a.ts >= to) continue;
        const aId = num(a.item_id);
        const aName = String(a.item_name || '').trim();
        if (isAlwaysDirect(cat, aId)) continue;
        if (isServerPrizePayId(a.pay_id)) continue;
        if (cat.ticketById.has(aId) || cat.ticketByName.has(aName)) continue;
        if (cat.exclById.has(aId) || cat.exclByName.has(aName)) continue;
        if (cat.compById.has(aId) || cat.compByName.has(aName)) continue;
        // 检查 [-300ms, +3500ms] 内是否有系统派发（code=00）的开奖礼物，且没有更近的已知门票抢占
        let hasSysPrize = false;
        let hasKnownTicketNearby = false;
        for (let j = Math.max(0, i - 4); j < arr.length; j++) {
          if (j === i) continue;
          const b = arr[j];
          const dt = num(b.ts) - num(a.ts);
          if (dt > 3500) break;
          if (dt < -300) continue;
          const bId = num(b.item_id);
          const bName = String(b.item_name || '').trim();
          if (cat.ticketById.has(bId) || cat.ticketByName.has(bName)) {
            hasKnownTicketNearby = true;
          }
          if (bId !== aId && isServerPrizePayId(b.pay_id)) {
            hasSysPrize = true;
          }
        }
        if (hasSysPrize && !hasKnownTicketNearby) {
          if (!autoTickets.has(aId)) autoTickets.set(aId, aName || `活动盲盒#${aId}`);
        }
      }
    }
  }

  return autoTickets;
}

function ticketActivity(cat, itemId, name, autoTickets) {
  return cat.ticketById.get(itemId) || cat.ticketByName.get(name)
    || (autoTickets.has(itemId) ? 'auto:' + itemId : null);
}

function classifyGifts(rows, cat, autoTickets, globalPayments) {
  // 第一遍：找出全部门票事件（配置表 + 动态识别），按 room_id -> uid 建时间索引，并建 pay_id -> activityId 映射
  const ticketsByRoomUser = new Map(); // rid -> Map<uid, Ticket[]>
  const ticketByPayId = globalPayments || new Map();
  const initialKind = new Array(rows.length);

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const itemId = num(r.item_id);
    const name = String(r.item_name || '').trim();
    const tAct = ticketActivity(cat, itemId, name, autoTickets);
    if (tAct) {
      initialKind[i] = { role: 'ticket', actId: tAct, actName: autoTickets.get(itemId) || '' };
      const uid = String(r.uid || '');
      if (uid) {
        const rid = String(r.room_id || '');
        let uMap = ticketsByRoomUser.get(rid);
        if (!uMap) {
          uMap = new Map();
          ticketsByRoomUser.set(rid, uMap);
        }
        let arr = uMap.get(uid);
        if (!arr) {
          arr = [];
          uMap.set(uid, arr);
        }
        arr.push({ ts: num(r.ts), actId: tAct, actName: autoTickets.get(itemId) || '' });
      }
      const pid = String(r.pay_id || '').trim();
      if (pid && !globalPayments) ticketByPayId.set(pid, tAct);
    } else {
      const eAct = cat.exclById.get(itemId) || cat.exclByName.get(name) || null;
      if (eAct) {
        initialKind[i] = { role: 'exclusive_prize', actId: eAct };
      } else {
        const cAct = cat.compById.get(itemId) || cat.compByName.get(name) || null;
        if (cAct) initialKind[i] = { role: 'companion_prize', actId: cAct };
        else initialKind[i] = { role: 'unknown', actId: null };
      }
    }
  }

  // 对每个 room -> uid 的门票时间数组排序以便二分查找
  for (const uMap of ticketsByRoomUser.values()) {
    for (const arr of uMap.values()) {
      arr.sort((a, b) => a.ts - b.ts);
    }
  }

  function findNearbyTicket(uid, rid, ts, maxWinMs, requiredActId, maxAfterMs = maxWinMs) {
    if (!uid) return null;
    const uMap = ticketsByRoomUser.get(rid);
    if (!uMap) return null;
    const arr = uMap.get(uid);
    if (!arr || !arr.length) return null;
    // 二分找第一个 >= ts - maxWinMs
    let lo = 0;
    let hi = arr.length - 1;
    const target = ts - maxWinMs;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (arr[mid].ts < target) lo = mid + 1;
      else hi = mid;
    }
    let bestAct = null;
    let bestDist = Infinity;
    for (let j = lo; j < arr.length; j++) {
      const diff = arr[j].ts - ts;
      if (diff > maxAfterMs) break;
      if (diff < -maxWinMs) continue;
      const dist = Math.abs(diff);
      if (!requiredActId || arr[j].actId === requiredActId) {
        if (dist < bestDist) {
          bestDist = dist;
          bestAct = arr[j].actId;
        }
      }
    }
    return bestAct;
  }

  // 第二遍：最终归因
  const out = new Array(rows.length);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const fen = num(r.amount_fen);
    const meta = initialKind[i];
    const uid = String(r.uid || '');
    const rid = String(r.room_id || '');
    const ts = num(r.ts);
    const pid = String(r.pay_id || '').trim();

    if (meta.role === 'ticket') {
      out[i] = { row: r, kind: 'ticket', activityId: meta.actId, activityName: meta.actName || '', spendFen: fen, outputFen: 0 };
      continue;
    }
    if (meta.role === 'exclusive_prize') {
      out[i] = { row: r, kind: 'prize', activityId: meta.actId, spendFen: 0, outputFen: fen };
      continue;
    }
    if (meta.role === 'companion_prize') {
      const samePayAct = pid ? ticketByPayId.get(pid) : null;
      // 合成守护等高价值伴生奖品（item_id < 0）正常紧跟门票之后到达，仅容忍 ≤1s 乱序先到，避免先直充守护再抽磁铁被误归因
      const maxAfterMs = num(r.item_id) < 0 ? Math.min(cat.windowMs, 1000) : cat.windowMs;
      const nearAct = samePayAct === meta.actId
        ? meta.actId
        : findNearbyTicket(uid, rid, ts, cat.windowMs, meta.actId, maxAfterMs);
      if (nearAct) {
        out[i] = { row: r, kind: 'prize', activityId: nearAct, spendFen: 0, outputFen: fen };
      } else {
        // 单独直刷的伴生小礼物：消费 = 产出，盈亏 = 0
        out[i] = { row: r, kind: 'direct', activityId: null, spendFen: fen, outputFen: fen };
      }
      continue;
    }
    // 未知付费礼物：
    // 1) 虎牙系统派奖（code=00）且 item_id > 0 时，即使命中直刷白名单（如糖果空投开出荧光棒 20206）也允许配对临近门票；
    // 2) 非基础直刷白名单在 ±1.5s 内同人同房有门票（或同 pay_id）时，自动归为该门票开奖产出；
    // 3) 手动非 "00" 白名单礼物及 item_id < 0 合成道具不进入未知兜底配对。
    const itemId = num(r.item_id);
    const serverPrize = isServerPrizePayId(pid);
    if (fen > 0 && itemId > 0 && serverPrize) {
      const samePayAct = pid ? ticketByPayId.get(pid) : null;
      const nearAct = samePayAct || findNearbyTicket(uid, rid, ts, cat.windowMs, null, Math.min(cat.windowMs, 1000));
      if (nearAct) {
        const autoNm = nearAct.startsWith('auto:') ? (autoTickets.get(Number(nearAct.slice(5))) || '') : '';
        out[i] = { row: r, kind: 'prize', activityId: nearAct, activityName: autoNm, spendFen: 0, outputFen: fen };
        continue;
      }
    } else if (fen > 0 && !isAlwaysDirect(cat, itemId)) {
      const samePayAct = pid ? ticketByPayId.get(pid) : null;
      const nearAct = samePayAct || findNearbyTicket(uid, rid, ts, cat.autoPairWindowMs, null);
      if (nearAct) {
        const autoNm = nearAct.startsWith('auto:') ? (autoTickets.get(Number(nearAct.slice(5))) || '') : '';
        out[i] = { row: r, kind: 'prize', activityId: nearAct, activityName: autoNm, spendFen: 0, outputFen: fen };
        continue;
      }
    }
    out[i] = { row: r, kind: 'direct', activityId: null, spendFen: fen, outputFen: fen };
  }
  return out;
}

/**
 * 计算按房间的有效产出流水（用于修正总览/主播页/晚报的门票+奖品双算）。
 * 返回 Map<room_id, { outputFen, spendFen, ticketFen, prizeFen, directFen }>
 */
export function computeRoomOutputMap(giftRows, catalogPath = DEFAULT_CATALOG_PATH) {
  const attributed = attributeGifts(giftRows, catalogPath);
  const byRoom = new Map();
  for (const a of attributed) {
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

const REVENUE_SORTS = ['spend', 'output', 'profit', 'loss', 'roi_desc', 'roi_asc', 'count'];
const PUBLIC_SORTS = ['roi_desc', 'roi_asc', 'count'];
// 盲盒回报率排序门槛：门票投入 ≥ ¥50 优先参与 ROI 排行，避免 1 毛 / 1 块钱极小分母飙出数万% 失真霸榜
const MIN_ROI_TICKET_YUAN = 50;
const roiTier = (u) => {
  if (u.roi_pct == null) return 0;
  return u.ticket_spend >= MIN_ROI_TICKET_YUAN ? 2 : 1;
};
const CONSUMER_COMPARATORS = {
  spend: (a, b) => (b._spendFen - a._spendFen) || (b._outputFen - a._outputFen),
  output: (a, b) => (b._outputFen - a._outputFen) || (b._spendFen - a._spendFen),
  profit: (a, b) => (b._pnlFen - a._pnlFen) || (b._outputFen - a._outputFen),
  loss: (a, b) => (a._pnlFen - b._pnlFen) || (b._spendFen - a._spendFen),
  roi_desc: (a, b) => {
    const ta = roiTier(a);
    const tb = roiTier(b);
    if (ta !== tb) return tb - ta;
    if (ta > 0) return (b.roi_pct - a.roi_pct) || (b.count - a.count);
    return b.count - a.count;
  },
  roi_asc: (a, b) => {
    const ta = roiTier(a);
    const tb = roiTier(b);
    if (ta !== tb) return tb - ta;
    if (ta > 0) return (a.roi_pct - b.roi_pct) || (b.count - a.count);
    return b.count - a.count;
  },
  count: (a, b) => (b.count - a.count) || ((b.roi_pct ?? -1) - (a.roi_pct ?? -1)),
};

function filterAttributedWindow(attributed, windowFrom, windowTo) {
  const from = windowFrom == null ? NaN : Number(windowFrom);
  const to = windowTo == null ? NaN : Number(windowTo);
  const hasFrom = Number.isFinite(from) && from > 0;
  const hasTo = Number.isFinite(to) && to > 0;
  if (!hasFrom && !hasTo) return attributed;
  return attributed.filter((a) => {
    const ts = num(a.row.ts);
    if (hasFrom && ts < from) return false;
    if (hasTo && ts >= to) return false;
    return true;
  });
}

/**
 * 预聚合「大哥消费总榜」底表（与 sort/page/q 无关，可跨排序/分页/搜索共享缓存）。
 * 可选 opts.windowFrom / opts.windowTo：先用含前向缓冲（如 6s 跨零点门票上下文）的全量行归因，
 * 再过滤仅聚合 [windowFrom, windowTo) 窗口内的流水，防止跨零点开奖被误判为直刷或双算。
 */
export function buildConsumersBase(giftRows, opts = {}) {
  const cat = loadLotteryCatalog(opts.catalogPath);
  const attributed = filterAttributedWindow(
    attributeGifts(giftRows, opts.catalogPath),
    opts.windowFrom,
    opts.windowTo
  );
  const accumulator = consumerTotals(cat, opts);
  for (const a of attributed) accumulator.add(a);
  return accumulator.finish();
}

// The cursor is sorted by (ts, id). Keep both sides of a batch boundary for
// attribution, but emit each timestamp exactly once, even for equal timestamps.
async function scanGiftWindows(batches, halo, visit, onLimit) {
  let rows = [];
  let from = -Infinity;
  for await (const batch of batches()) {
    rows = rows.concat(batch);
    if (rows.length > 16384) onLimit();
    const to = rows.at(-1).ts - halo;
    if (to <= from || to <= rows[0].ts) continue;
    visit(rows, from, to);
    from = to;
    rows = rows.filter(r => r.ts >= from - halo);
  }
  if (rows.length) visit(rows, from, Infinity);
}

// Auto-learned tickets and same-payment matching are global to the requested
// range. Rewind the same PG snapshot so later events can affect earlier ones.
export async function buildConsumersFromBatches(batches, opts) {
  const cat = loadLotteryCatalog(opts.catalogPath);
  const halo = Math.max(3500, cat.windowMs, cat.autoPairWindowMs);
  const autoTickets = new Map();
  const shared = [];
  await scanGiftWindows(batches, halo, (rows, from, to) => {
    discoverTickets(rows, cat, autoTickets, from, to);
    if (autoTickets.size > 4096) opts.onLimit();
    for (const r of rows) {
      if (r.ts < from || r.ts >= to || !r.shared_pay) continue;
      const pid = String(r.pay_id || '').trim();
      if (!pid) continue;
      if (shared.length >= 65536) opts.onLimit();
      shared.push({ pid, id: num(r.item_id), name: String(r.item_name || '').trim() });
    }
  }, opts.onLimit);
  const payments = new Map();
  for (const { pid, id, name } of shared) {
    const activity = ticketActivity(cat, id, name, autoTickets);
    if (activity) payments.set(pid, activity);
  }
  shared.length = 0;

  const totals = consumerTotals(cat, opts);
  await scanGiftWindows(batches, halo, (rows, from, to) => {
    for (const a of classifyGifts(rows, cat, autoTickets, payments)) {
      const r = a.row;
      if (r.ts < from || r.ts >= to || r.ts < opts.windowFrom || r.ts >= opts.windowTo) continue;
      r.avatar = opts.normalizeAvatar(r.avatar);
      totals.add(a);
    }
  }, opts.onLimit);
  return totals;
}

function consumerTotals(cat, opts) {
  const nickMap = opts.roomNickMap || new Map();

  const byUser = new Map();
  let totalSpendFen = 0;
  let totalOutputFen = 0;
  let totalTicketFen = 0;
  let totalPrizeFen = 0;

  let roomCount = 0;
  function add(a) {
    const r = a.row;
    const uid = String(r.uid || '').trim();
    if (!uid) return;
    totalSpendFen += a.spendFen;
    totalOutputFen += a.outputFen;
    if (a.kind === 'ticket') totalTicketFen += a.spendFen;
    else if (a.kind === 'prize') totalPrizeFen += a.outputFen;

    let u = byUser.get(uid);
    if (!u) {
      if (byUser.size >= 40000 && opts.onLimit) opts.onLimit();
      u = {
        uid,
        nick: String(r.nick || '匿名'),
        avatar: String(r.avatar || ''),
        spendFen: 0,
        outputFen: 0,
        ticketFen: 0,
        prizeFen: 0,
        count: 0,
        rooms: new Map(),
      };
      byUser.set(uid, u);
    } else {
      if (r.nick && r.nick !== '匿名' && (!u.nick || u.nick === '匿名')) u.nick = String(r.nick);
      if (r.avatar && !u.avatar) u.avatar = String(r.avatar);
    }
    u.spendFen += a.spendFen;
    u.outputFen += a.outputFen;
    if (a.kind === 'ticket') u.ticketFen += a.spendFen;
    else if (a.kind === 'prize') u.prizeFen += a.outputFen;
    u.count += 1;

    const rid = String(r.room_id || '');
    let rm = u.rooms.get(rid);
    if (!rm) {
      if (++roomCount > 100000 && opts.onLimit) opts.onLimit();
      rm = { room_id: rid, nick: nickMap.get(rid) || rid, spendFen: 0, outputFen: 0 };
      u.rooms.set(rid, rm);
    }
    rm.spendFen += a.spendFen;
    rm.outputFen += a.outputFen;
  }

  function finish(profiles) {
    if (profiles) {
      for (const [uid, profile] of profiles) {
        const u = byUser.get(uid);
        if (profile.nick) u.nick = profile.nick;
        if (profile.avatar) u.avatar = profile.avatar;
      }
    }
    return finishConsumers(cat, byUser, totalSpendFen, totalOutputFen, totalTicketFen, totalPrizeFen);
  }
  return { add, uids: () => [...byUser.keys()], finish };
}

function finishConsumers(cat, byUser, totalSpendFen, totalOutputFen, totalTicketFen, totalPrizeFen) {
  const list = [...byUser.values()]
    .filter((u) => u.spendFen > 0 || u.outputFen > 0)
    .map((u) => {
      const pnlFen = u.outputFen - u.spendFen;
      const roomsArr = [...u.rooms.values()]
        .sort((a, b) => (b.spendFen - a.spendFen) || (b.outputFen - a.outputFen))
        .slice(0, 3)
        .map((rm) => ({
          room_id: rm.room_id,
          nick: rm.nick,
          spend: round2(rm.spendFen / 100),
          output: round2(rm.outputFen / 100),
        }));
      return {
        uid: u.uid,
        nick: u.nick || '匿名',
        _nickLower: (u.nick || '匿名').toLowerCase(),
        _uidLower: u.uid.toLowerCase(),
        avatar: u.avatar,
        spend: round2(u.spendFen / 100),
        output: round2(u.outputFen / 100),
        pnl: round2(pnlFen / 100),
        ticket_spend: round2(u.ticketFen / 100),
        prize_output: round2(u.prizeFen / 100),
        roi_pct: u.ticketFen > 0 ? round1((u.prizeFen / u.ticketFen) * 100) : null,
        count: u.count,
        room_count: u.rooms.size,
        rooms: roomsArr,
        _spendFen: u.spendFen,
        _outputFen: u.outputFen,
        _pnlFen: pnlFen,
        _ticketFen: u.ticketFen,
        _prizeFen: u.prizeFen,
      };
    });

  let luckiest = null;
  let unluckiest = null;
  let luckiestRoi = null;
  let unluckiestRoi = null;
  const uidSet = new Set();
  for (const u of list) {
    uidSet.add(u.uid);
    if (u._pnlFen > 0 && (!luckiest || u._pnlFen > luckiest._pnlFen)) luckiest = u;
    if (u._pnlFen < 0 && (!unluckiest || u._pnlFen < unluckiest._pnlFen)) unluckiest = u;
    if (u.roi_pct != null) {
      if (u.roi_pct > 100 && (!luckiestRoi || CONSUMER_COMPARATORS.roi_desc(u, luckiestRoi) < 0)) {
        luckiestRoi = u;
      } else if (u.roi_pct < 100 && (!unluckiestRoi || CONSUMER_COMPARATORS.roi_asc(u, unluckiestRoi) < 0)) {
        unluckiestRoi = u;
      }
    }
  }
  const sortedBy = {};
  for (const key of REVENUE_SORTS) {
    sortedBy[key] = list.slice().sort(CONSUMER_COMPARATORS[key]);
  }
  const strip = (u) => {
    if (!u) return null;
    const { _spendFen, _outputFen, _pnlFen, _ticketFen, _prizeFen, _nickLower, _uidLower, ...clean } = u;
    return clean;
  };
  return {
    list,
    sortedBy,
    _uidSet: uidSet,
    _luckiestRaw: luckiest,
    _unluckiestRaw: unluckiest,
    _luckiestRoiRaw: luckiestRoi,
    _unluckiestRoiRaw: unluckiestRoi,
    summary: {
      total_spend: round2(totalSpendFen / 100),
      total_output: round2(totalOutputFen / 100),
      total_pnl: round2((totalOutputFen - totalSpendFen) / 100),
      ticket_spend: round2(totalTicketFen / 100),
      prize_output: round2(totalPrizeFen / 100),
      overall_roi_pct: totalTicketFen > 0 ? round1((totalPrizeFen / totalTicketFen) * 100) : null,
      spender_count: byUser.size,
      luckiest: strip(luckiest),
      unluckiest: strip(unluckiest),
    },
    catalog_activities: cat.activities.map((a) => ({ id: a.id, name: a.name })),
  };
}

export function maskConsumerNick(nick) {
  const chars = Array.from(String(nick == null ? '' : nick).trim());
  if (!chars.length) return '匿名';
  if (chars.length === 1) return '*';
  if (chars.length === 2) return `${chars[0]}*`;
  if (chars.length <= 4) return `${chars[0]}**${chars[chars.length - 1]}`;
  return `${chars[0]}***${chars[chars.length - 1]}`;
}

export function maskUid(uid) {
  const s = String(uid == null ? '' : uid).trim();
  if (s.length <= 4) return '****';
  return `${s.slice(0, 3)}***${s.slice(-2)}`;
}

export function sliceConsumersBase(base, opts = {}) {
  const isSuperAdmin = Boolean(opts.isSuperAdmin);
  const effectiveCanSeeRevenue = Boolean(isSuperAdmin || opts.canSeeRevenue);
  const selfHuyaUid = String(opts.selfHuyaUid || '').trim();
  const memberPrivacyMap = opts.memberPrivacyMap instanceof Map ? opts.memberPrivacyMap : null;
  const hidden = opts.hiddenUids && opts.hiddenUids.size ? opts.hiddenUids : null;
  const filterHidden = Boolean(!isSuperAdmin && hidden);
  const q = String(opts.q || '').trim().toLowerCase();

  // 1. 排序键：无收入权限时（方案 A）强制收敛到 roi_desc / roi_asc / count
  const requestedSort = String(opts.sort || '').trim();
  const effectiveSort = effectiveCanSeeRevenue
    ? (REVENUE_SORTS.includes(requestedSort) ? requestedSort : 'spend')
    : (PUBLIC_SORTS.includes(requestedSort) ? requestedSort : 'roi_desc');

  const preSorted = base.sortedBy && Array.isArray(base.sortedBy[effectiveSort])
    ? base.sortedBy[effectiveSort]
    : null;

  // 2. 分页参数 + O(pageSize) 切片（非搜索且命中预排序时避免克隆与全量排序）
  const pageSize = Math.max(1, Math.min(100, Number(opts.pageSize) || 50));
  let visibleCount = base.list.length;
  let total = 0;
  let totalPages = 1;
  let page = 1;
  let startIdx = 0;
  let pageRows = [];

  if (preSorted && !q) {
    if (!filterHidden) {
      total = preSorted.length;
      visibleCount = total;
      totalPages = Math.max(1, Math.ceil(total / pageSize));
      page = Math.max(1, Math.min(totalPages, Number(opts.page) || 1));
      startIdx = (page - 1) * pageSize;
      pageRows = preSorted.slice(startIdx, startIdx + pageSize);
    } else {
      let hiddenInBase = 0;
      if (base._uidSet instanceof Set) {
        for (const h of hidden) {
          if (base._uidSet.has(h)) hiddenInBase += 1;
        }
      } else {
        for (let i = 0; i < base.list.length; i++) {
          if (hidden.has(base.list[i].uid)) hiddenInBase += 1;
        }
      }
      total = Math.max(0, preSorted.length - hiddenInBase);
      visibleCount = total;
      totalPages = Math.max(1, Math.ceil(total / pageSize));
      page = Math.max(1, Math.min(totalPages, Number(opts.page) || 1));
      startIdx = (page - 1) * pageSize;
      const endIdx = startIdx + pageSize;
      let seen = 0;
      for (let i = 0; i < preSorted.length && seen < endIdx; i++) {
        const u = preSorted[i];
        if (hidden.has(u.uid)) continue;
        if (seen >= startIdx) pageRows.push(u);
        seen += 1;
      }
    }
  } else {
    const matchesSearch = (u) => {
      if (isSuperAdmin) {
        return u._nickLower.includes(q) || u._uidLower.includes(q);
      }
      const isSelf = Boolean(selfHuyaUid && u.uid === selfHuyaUid);
      if (isSelf) {
        return u._nickLower.includes(q) || u._uidLower.includes(q);
      }
      const pref = memberPrivacyMap ? memberPrivacyMap.get(u.uid) : null;
      if (!pref || pref.leaderboard_visibility !== 'public') {
        return false;
      }
      if (u._nickLower.includes(q)) return true;
      if (pref.profile_public && u._uidLower.includes(q)) return true;
      return false;
    };

    if (filterHidden) {
      let hiddenInBase = 0;
      if (base._uidSet instanceof Set) {
        for (const h of hidden) {
          if (base._uidSet.has(h)) hiddenInBase += 1;
        }
      } else {
        for (let i = 0; i < base.list.length; i++) {
          if (hidden.has(base.list[i].uid)) hiddenInBase += 1;
        }
      }
      visibleCount = Math.max(0, base.list.length - hiddenInBase);
    }

    let list;
    if (preSorted) {
      // q 非空但已有预排序数组：直接过滤即可保持与先过滤后稳定排序完全一致
      list = preSorted.filter((u) => (!filterHidden || !hidden.has(u.uid)) && matchesSearch(u));
    } else {
      const visibleBase = filterHidden ? base.list.filter((u) => !hidden.has(u.uid)) : base.list;
      list = q ? visibleBase.filter(matchesSearch) : visibleBase.slice();
      list.sort(CONSUMER_COMPARATORS[effectiveSort] || CONSUMER_COMPARATORS.spend);
    }

    total = list.length;
    totalPages = Math.max(1, Math.ceil(total / pageSize));
    page = Math.max(1, Math.min(totalPages, Number(opts.page) || 1));
    startIdx = (page - 1) * pageSize;
    pageRows = list.slice(startIdx, startIdx + pageSize);
  }

  // 4 & 5. 6 态隐私投影 + 方案 A 金额脱敏
  const projectRow = (u, rank, isSingleAward = false) => {
    if (!u) return null;
    const isSelf = Boolean(selfHuyaUid && u.uid === selfHuyaUid);
    const pref = memberPrivacyMap ? memberPrivacyMap.get(u.uid) : null;
    const pnlDirection = u.ticket_spend > 0
      ? (u._pnlFen > 0 ? 'profit' : (u._pnlFen < 0 ? 'loss' : 'even'))
      : 'direct';

    let identity;
    if (isSuperAdmin) {
      identity = {
        uid: u.uid,
        uid_masked: maskUid(u.uid),
        nick: u.nick,
        avatar: u.avatar,
        anonymous: false,
        clickable: true,
        is_self: isSelf,
        verified: Boolean(pref),
        is_hidden: Boolean(hidden && hidden.has(u.uid)),
      };
    } else if (isSelf) {
      identity = {
        uid: u.uid,
        uid_masked: maskUid(u.uid),
        nick: u.nick,
        avatar: u.avatar,
        anonymous: false,
        clickable: true,
        is_self: true,
        verified: true,
      };
    } else if (!pref || pref.leaderboard_visibility === 'anonymous') {
      identity = {
        uid: null,
        uid_masked: null,
        nick: isSingleAward ? '神秘水友' : `神秘水友 #${rank}`,
        avatar: '',
        anonymous: true,
        clickable: false,
        is_self: false,
        verified: false,
      };
    } else if (pref.leaderboard_visibility === 'masked') {
      identity = {
        uid: null,
        uid_masked: null,
        nick: maskConsumerNick(u.nick),
        avatar: '',
        anonymous: false,
        clickable: false,
        is_self: false,
        verified: true,
      };
    } else if (pref.leaderboard_visibility === 'public') {
      const clickable = Boolean(pref.profile_public);
      identity = {
        uid: clickable ? u.uid : null,
        uid_masked: null,
        nick: u.nick,
        avatar: u.avatar,
        anonymous: false,
        clickable,
        is_self: false,
        verified: true,
      };
    } else {
      identity = {
        uid: null,
        uid_masked: null,
        nick: isSingleAward ? '神秘水友' : `神秘水友 #${rank}`,
        avatar: '',
        anonymous: true,
        clickable: false,
        is_self: false,
        verified: false,
      };
    }

    const showRmb = effectiveCanSeeRevenue || isSelf;
    const financials = showRmb
      ? {
          spend: u.spend,
          output: u.output,
          pnl: u.pnl,
          ticket_spend: u.ticket_spend,
          prize_output: u.prize_output,
          rooms: u.rooms,
        }
      : {
          spend: null,
          output: null,
          pnl: null,
          ticket_spend: null,
          prize_output: null,
          rooms: (u.rooms || []).map((rm) => ({ room_id: rm.room_id, nick: rm.nick })),
        };

    return {
      rank: isSingleAward ? null : rank,
      ...identity,
      ...financials,
      roi_pct: u.roi_pct,
      pnl_direction: pnlDirection,
      count: u.count,
      room_count: u.room_count,
    };
  };

  // 6. 复用预计算 luckiest / unluckiest（仅当 #1 本身被 hidden 且非超管时才回退重扫）
  // - 有收入权限时按真实净盈亏 _pnlFen 取最大/最小；
  // - 游客视图（金额隐藏）与 roi_desc / roi_asc 保持同一 ¥50 门槛优先级（优先 tier 2，其次 tier 1，tie-break count）。
  let luckiest = null;
  let unluckiest = null;
  if (effectiveCanSeeRevenue) {
    const hasPrecomputedAwards = Object.prototype.hasOwnProperty.call(base, '_luckiestRaw')
      && Object.prototype.hasOwnProperty.call(base, '_unluckiestRaw');
    if (hasPrecomputedAwards && !filterHidden) {
      luckiest = base._luckiestRaw;
      unluckiest = base._unluckiestRaw;
    } else {
      const canReuseLuckiest = hasPrecomputedAwards && (!base._luckiestRaw || !hidden.has(base._luckiestRaw.uid));
      const canReuseUnluckiest = hasPrecomputedAwards && (!base._unluckiestRaw || !hidden.has(base._unluckiestRaw.uid));
      if (canReuseLuckiest) luckiest = base._luckiestRaw;
      if (canReuseUnluckiest) unluckiest = base._unluckiestRaw;
      if (!canReuseLuckiest || !canReuseUnluckiest) {
        for (let i = 0; i < base.list.length; i++) {
          const u = base.list[i];
          if (filterHidden && hidden.has(u.uid)) continue;
          if (!canReuseLuckiest && u._pnlFen > 0 && (!luckiest || u._pnlFen > luckiest._pnlFen)) luckiest = u;
          if (!canReuseUnluckiest && u._pnlFen < 0 && (!unluckiest || u._pnlFen < unluckiest._pnlFen)) unluckiest = u;
        }
      }
    }
  } else {
    const hasPrecomputedRoiAwards = Object.prototype.hasOwnProperty.call(base, '_luckiestRoiRaw')
      && Object.prototype.hasOwnProperty.call(base, '_unluckiestRoiRaw');
    if (hasPrecomputedRoiAwards && !filterHidden) {
      luckiest = base._luckiestRoiRaw;
      unluckiest = base._unluckiestRoiRaw;
    } else {
      const canReuseLuckiest = hasPrecomputedRoiAwards && (!base._luckiestRoiRaw || !hidden.has(base._luckiestRoiRaw.uid));
      const canReuseUnluckiest = hasPrecomputedRoiAwards && (!base._unluckiestRoiRaw || !hidden.has(base._unluckiestRoiRaw.uid));
      if (canReuseLuckiest) luckiest = base._luckiestRoiRaw;
      if (canReuseUnluckiest) unluckiest = base._unluckiestRoiRaw;
      if (!canReuseLuckiest) {
        const roiDescArr = base.sortedBy && Array.isArray(base.sortedBy.roi_desc) ? base.sortedBy.roi_desc : null;
        if (roiDescArr) {
          for (let i = 0; i < roiDescArr.length; i++) {
            const u = roiDescArr[i];
            if (filterHidden && hidden.has(u.uid)) continue;
            if (u.roi_pct != null && u.roi_pct > 100) {
              luckiest = u;
              break;
            }
          }
        } else {
          for (let i = 0; i < base.list.length; i++) {
            const u = base.list[i];
            if (filterHidden && hidden.has(u.uid)) continue;
            if (u.roi_pct != null && u.roi_pct > 100 && (!luckiest || CONSUMER_COMPARATORS.roi_desc(u, luckiest) < 0)) {
              luckiest = u;
            }
          }
        }
      }
      if (!canReuseUnluckiest) {
        const roiAscArr = base.sortedBy && Array.isArray(base.sortedBy.roi_asc) ? base.sortedBy.roi_asc : null;
        if (roiAscArr) {
          for (let i = 0; i < roiAscArr.length; i++) {
            const u = roiAscArr[i];
            if (filterHidden && hidden.has(u.uid)) continue;
            if (u.roi_pct != null && u.roi_pct < 100) {
              unluckiest = u;
              break;
            }
          }
        } else {
          for (let i = 0; i < base.list.length; i++) {
            const u = base.list[i];
            if (filterHidden && hidden.has(u.uid)) continue;
            if (u.roi_pct != null && u.roi_pct < 100 && (!unluckiest || CONSUMER_COMPARATORS.roi_asc(u, unluckiest) < 0)) {
              unluckiest = u;
            }
          }
        }
      }
    }
  }

  const hiddenFiltered = Boolean(filterHidden && visibleCount < base.list.length);
  let visibleTotals = null;
  if (hiddenFiltered) {
    let spendFen = 0;
    let outputFen = 0;
    let ticketFen = 0;
    let prizeFen = 0;
    for (let i = 0; i < base.list.length; i++) {
      const u = base.list[i];
      if (hidden.has(u.uid)) continue;
      spendFen += u._spendFen != null ? u._spendFen : Math.round(num(u.spend) * 100);
      outputFen += u._outputFen != null ? u._outputFen : Math.round(num(u.output) * 100);
      ticketFen += u._ticketFen != null ? u._ticketFen : Math.round(num(u.ticket_spend) * 100);
      prizeFen += u._prizeFen != null ? u._prizeFen : Math.round(num(u.prize_output) * 100);
    }
    visibleTotals = {
      total_spend: round2(spendFen / 100),
      total_output: round2(outputFen / 100),
      total_pnl: round2((outputFen - spendFen) / 100),
      ticket_spend: round2(ticketFen / 100),
      prize_output: round2(prizeFen / 100),
      overall_roi_pct: ticketFen > 0 ? round1((prizeFen / ticketFen) * 100) : null,
    };
  }

  const summary = effectiveCanSeeRevenue
    ? {
        ...base.summary,
        ...(visibleTotals || {}),
        spender_count: filterHidden ? visibleCount : base.summary.spender_count,
        luckiest: projectRow(luckiest, null, true),
        unluckiest: projectRow(unluckiest, null, true),
      }
    : {
        total_spend: null,
        total_output: null,
        total_pnl: null,
        ticket_spend: null,
        prize_output: null,
        overall_roi_pct: visibleTotals ? visibleTotals.overall_roi_pct : base.summary.overall_roi_pct,
        spender_count: visibleCount,
        luckiest: projectRow(luckiest, null, true),
        unluckiest: projectRow(unluckiest, null, true),
      };

  const items = pageRows.map((u, idx) => projectRow(u, startIdx + idx + 1, false));

  return {
    revenue_hidden: !effectiveCanSeeRevenue,
    effective_sort: effectiveSort,
    summary,
    pagination: { page, page_size: pageSize, total, total_pages: totalPages },
    catalog_activities: base.catalog_activities,
    items,
  };
}

/**
 * 聚合「大哥消费总榜」数据。
 */
export function aggregateConsumers(giftRows, opts = {}) {
  return sliceConsumersBase(buildConsumersBase(giftRows, opts), opts);
}

/**
 * 聚合单个大哥的完整消费档案：
 *   - 顶部汇总（spend / output / pnl / ticket_spend / prize_output / roi_pct）
 *   - rooms：跨主播消费列表，每位主播内含 spend_items（消费明细聚合）与 output_items（产出明细聚合）
 *   - ticket_roi：按活动门票分类的 5 列回报率表（投入/产出/回报率/净盈亏）
 *   - daily：按北京时间自然日聚合的逐日消费与产出趋势
 *   - recent：最近 60 条精确到秒的送礼/开奖流水（带 kind 标签）
 */
export function aggregateConsumerDetail(giftRows, opts = {}) {
  const cat = loadLotteryCatalog(opts.catalogPath);
  const attributed = filterAttributedWindow(
    attributeGifts(giftRows, opts.catalogPath),
    opts.windowFrom,
    opts.windowTo
  );
  const roomInfoMap = opts.roomInfoMap || new Map();

  let totalSpendFen = 0;
  let totalOutputFen = 0;
  let totalTicketFen = 0;
  let totalPrizeFen = 0;

  const byRoom = new Map();
  const byActivity = new Map();
  const byDay = new Map();

  const SH_OFFSET_MS = 8 * 3600 * 1000;
  const pad2 = (n) => String(n).padStart(2, '0');
  const shYmd = (ts) => {
    const d = new Date(ts + SH_OFFSET_MS);
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  };

  for (const a of attributed) {
    const r = a.row;
    const rid = String(r.room_id || '');
    const itemName = String(r.item_name || '礼物');
    const itemId = num(r.item_id);
    const cnt = num(r.count);

    totalSpendFen += a.spendFen;
    totalOutputFen += a.outputFen;
    if (a.kind === 'ticket') totalTicketFen += a.spendFen;
    else if (a.kind === 'prize') totalPrizeFen += a.outputFen;

    // 按主播聚合
    let rm = byRoom.get(rid);
    if (!rm) {
      const info = roomInfoMap.get(rid) || {};
      rm = {
        room_id: rid,
        nick: info.nick || rid,
        avatar_proxy: info.avatar_proxy || '',
        group: info.group || 'niuniu',
        group_label: info.group_label || '牛牛传媒',
        role: info.role || '',
        spendFen: 0,
        outputFen: 0,
        count: 0,
        spendItems: new Map(),
        outputItems: new Map(),
      };
      byRoom.set(rid, rm);
    }
    rm.spendFen += a.spendFen;
    rm.outputFen += a.outputFen;
    rm.count += 1;

    if (a.spendFen > 0) {
      const k = `${itemId}:${itemName}:${a.kind}`;
      const prev = rm.spendItems.get(k) || { item_id: itemId, item_name: itemName, count: 0, fen: 0, kind: a.kind };
      prev.count += cnt;
      prev.fen += a.spendFen;
      rm.spendItems.set(k, prev);
    }
    if (a.outputFen > 0) {
      const k = `${itemId}:${itemName}:${a.kind}`;
      const prev = rm.outputItems.get(k) || { item_id: itemId, item_name: itemName, count: 0, fen: 0, kind: a.kind };
      prev.count += cnt;
      prev.fen += a.outputFen;
      rm.outputItems.set(k, prev);
    }

    // 按活动门票聚合回报率
    if (a.activityId) {
      const actDef = cat.activityById.get(a.activityId) || { id: a.activityId, name: a.activityName || a.activityId, desc: '自动识别活动盲盒' };
      let act = byActivity.get(a.activityId);
      if (!act) {
        act = {
          id: actDef.id,
          name: actDef.name,
          desc: actDef.desc,
          ticketCount: 0,
          spendFen: 0,
          outputFen: 0,
          prizes: new Map(),
        };
        byActivity.set(a.activityId, act);
      }
      if (a.kind === 'ticket') {
        act.ticketCount += cnt;
        act.spendFen += a.spendFen;
      } else if (a.kind === 'prize') {
        act.outputFen += a.outputFen;
        const pk = `${itemId}:${itemName}`;
        const prev = act.prizes.get(pk) || { item_name: itemName, count: 0, fen: 0 };
        prev.count += cnt;
        prev.fen += a.outputFen;
        act.prizes.set(pk, prev);
      }
    }

    // 按天聚合
    const ymd = shYmd(num(r.ts));
    const dPrev = byDay.get(ymd) || { day: ymd, spendFen: 0, outputFen: 0, count: 0 };
    dPrev.spendFen += a.spendFen;
    dPrev.outputFen += a.outputFen;
    dPrev.count += 1;
    byDay.set(ymd, dPrev);
  }

  const fmtItemMap = (m) =>
    [...m.values()]
      .sort((a, b) => (b.fen - a.fen) || (b.count - a.count))
      .map((x) => ({
        item_id: x.item_id,
        item_name: x.item_name,
        count: x.count,
        amount: round2(x.fen / 100),
        kind: x.kind,
      }));

  const sortRooms = opts.sort === 'output'
    ? (a, b) => (b.outputFen - a.outputFen) || (b.spendFen - a.spendFen)
    : (a, b) => (b.spendFen - a.spendFen) || (b.outputFen - a.outputFen);

  const rooms = [...byRoom.values()]
    .filter((rm) => rm.spendFen > 0 || rm.outputFen > 0)
    .sort(sortRooms)
    .map((rm) => ({
      room_id: rm.room_id,
      nick: rm.nick,
      avatar_proxy: rm.avatar_proxy,
      group: rm.group,
      group_label: rm.group_label,
      role: rm.role,
      spend: round2(rm.spendFen / 100),
      output: round2(rm.outputFen / 100),
      pnl: round2((rm.outputFen - rm.spendFen) / 100),
      count: rm.count,
      spend_items: fmtItemMap(rm.spendItems),
      output_items: fmtItemMap(rm.outputItems),
    }));

  const ticket_roi = [...byActivity.values()]
    .sort((a, b) => (b.spendFen - a.spendFen) || (b.outputFen - a.outputFen))
    .map((act) => ({
      id: act.id,
      name: act.name,
      desc: act.desc,
      ticket_count: act.ticketCount,
      spend: round2(act.spendFen / 100),
      output: round2(act.outputFen / 100),
      roi_pct: act.spendFen > 0 ? round2((act.outputFen / act.spendFen) * 100) : null,
      pnl: round2((act.outputFen - act.spendFen) / 100),
      top_prizes: [...act.prizes.values()]
        .sort((a, b) => b.fen - a.fen)
        .slice(0, 5)
        .map((p) => ({ item_name: p.item_name, count: p.count, amount: round2(p.fen / 100) })),
    }));

  const daily = [...byDay.values()]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((d) => ({
      day: d.day,
      spend: round2(d.spendFen / 100),
      output: round2(d.outputFen / 100),
      pnl: round2((d.outputFen - d.spendFen) / 100),
      count: d.count,
    }));

  const recent = attributed
    .slice(-60)
    .reverse()
    .map((a) => {
      const r = a.row;
      const info = roomInfoMap.get(String(r.room_id)) || {};
      const actDef = a.activityId ? (cat.activityById.get(a.activityId) || (a.activityName ? { name: a.activityName } : null)) : null;
      return {
        id: num(r.id),
        ts: num(r.ts),
        room_id: String(r.room_id),
        room_nick: info.nick || String(r.room_id),
        item_id: num(r.item_id),
        item_name: String(r.item_name || '礼物'),
        count: num(r.count),
        amount: round2(num(r.amount_fen) / 100),
        kind: a.kind,
        activity_name: actDef ? actDef.name : '',
      };
    });

  return {
    summary: {
      spend: round2(totalSpendFen / 100),
      output: round2(totalOutputFen / 100),
      pnl: round2((totalOutputFen - totalSpendFen) / 100),
      ticket_spend: round2(totalTicketFen / 100),
      prize_output: round2(totalPrizeFen / 100),
      roi_pct: totalTicketFen > 0 ? round2((totalPrizeFen / totalTicketFen) * 100) : null,
      gift_events: attributed.length,
      room_count: rooms.length,
    },
    rooms,
    ticket_roi,
    daily,
    recent,
  };
}

/**
 * 自动嗅探同人同房 ±2 秒高频共现的未收录付费礼物对，便于及时补充虎牙新活动。
 */
export function discoverUncatalogedPairs(giftRows, catalogPath = DEFAULT_CATALOG_PATH) {
  const cat = loadLotteryCatalog(catalogPath);
  const byGroup = new Map();
  for (const r of giftRows) {
    if (num(r.amount_fen) <= 0 || !r.uid) continue;
    const itemId = num(r.item_id);
    if (isAlwaysDirect(cat, itemId)) continue;
    const k = `${r.uid}|${r.room_id}`;
    if (!byGroup.has(k)) byGroup.set(k, []);
    byGroup.get(k).push(r);
  }

  const pairStats = new Map();
  for (const arr of byGroup.values()) {
    arr.sort((a, b) => num(a.ts) - num(b.ts));
    for (let i = 0; i < arr.length; i++) {
      const a = arr[i];
      for (let j = i + 1; j < arr.length; j++) {
        const b = arr[j];
        if (num(b.ts) - num(a.ts) > 2000) break;
        const idA = num(a.item_id);
        const idB = num(b.item_id);
        if (idA === idB) continue;
        const [x, y] = idA < idB ? [a, b] : [b, a];
        const xId = num(x.item_id);
        const yId = num(y.item_id);
        const xNm = String(x.item_name || '').trim();
        const yNm = String(y.item_name || '').trim();
        const xKnown = cat.ticketById.has(xId) || cat.ticketByName.has(xNm) || cat.exclById.has(xId) || cat.compById.has(xId);
        const yKnown = cat.ticketById.has(yId) || cat.ticketByName.has(yNm) || cat.exclById.has(yId) || cat.compById.has(yId);
        if (xKnown && yKnown) continue;
        const pk = `${xId}:${yId}`;
        const prev = pairStats.get(pk) || {
          a_id: xId,
          a_name: xNm,
          a_unit: round2((num(x.amount_fen) / Math.max(1, num(x.count))) / 100),
          b_id: yId,
          b_name: yNm,
          b_unit: round2((num(y.amount_fen) / Math.max(1, num(y.count))) / 100),
          pairs: 0,
        };
        prev.pairs++;
        pairStats.set(pk, prev);
      }
    }
  }

  return [...pairStats.values()]
    .filter((p) => p.pairs >= 2)
    .sort((a, b) => b.pairs - a.pairs)
    .slice(0, 30);
}
