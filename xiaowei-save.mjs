// 小唯站会员云存档：签到护照 / 69 款小卡卡册 / 豆奶便利店 / 秘密发现册
// 所有日期按北京时间（UTC+8）结算；客户端只提交动作，状态更新与抽卡随机均在服务端行锁事务内完成。
import { randomInt, randomUUID } from 'node:crypto';

const HOUR_MS = 3600000;
const DAY_MS = 24 * HOUR_MS;
const BJ_SHIFT_MS = 8 * HOUR_MS;

export const CARD_COUNT = 69;
export const FLAVOR_COUNT = 8;
export const SECRET_COUNT = 5;
export const DRAWS_PER_DAY_MULTIPLIER = 7;
export const MAX_PATS = 9999;

// 与仓库上线日期对齐（2026-12-19 UTC+8），约束一次性本机存档导入的日期下界。
export const LAUNCH_DAY_NUM = Math.floor((Date.parse('2026-12-19T00:00:00+08:00') + BJ_SHIFT_MS) / DAY_MS);

// 与 stars/xiaowei/legacy/app.js 保持完全一致的 69 款小卡稀有度分组与概率（1 + 4 + 15 + 30 + 50 = 100）。
const EXPLICIT_TIERS = [
  ['SP', 1, [1, 30, 53, 12, 11, 60]],
  ['UR', 4, [9, 8, 29, 27, 33, 45, 39, 50, 67]],
  ['SSR', 15, [2, 5, 13, 15, 21, 26, 36, 44, 46, 51, 59, 62, 63, 69]],
  ['SR', 30, [3, 4, 7, 10, 14, 17, 18, 19, 23, 24, 28, 32, 34, 35, 40, 42, 47, 52, 54, 61, 68]],
];

const assignedIds = new Set(EXPLICIT_TIERS.flatMap((t) => t[2]));
const rTierIds = [];
for (let id = 1; id <= CARD_COUNT; id++) {
  if (!assignedIds.has(id)) rTierIds.push(id);
}

export const TIERS = [...EXPLICIT_TIERS, ['R', 50, rTierIds]];
const CARD_TIER_INDEX = new Int8Array(CARD_COUNT + 1).fill(-1);
TIERS.forEach(([, , ids], idx) => {
  for (const id of ids) CARD_TIER_INDEX[id] = idx;
});

const DEFAULT_ORDER = Array.from({ length: CARD_COUNT }, (_, i) => i + 1);

function integer(v, min, max) {
  return Number.isSafeInteger(v) && v >= min && v <= max;
}

function requireSave(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { saveStatus: status });
}

export function bjDayNum(now = Date.now()) {
  return Math.floor((now + BJ_SHIFT_MS) / DAY_MS);
}

export function bjDateParts(now = Date.now()) {
  const d = new Date(now + BJ_SHIFT_MS);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const pad = (x) => String(x).padStart(2, '0');
  return { year, month, day, key: `${year}-${pad(month)}-${pad(day)}` };
}

function computeStreak(dates, today) {
  if (!dates.length) return 0;
  const set = new Set(dates);
  const last = set.has(today) ? today : today - 1;
  let streak = 0;
  while (set.has(last - streak)) streak++;
  return streak;
}

function computeMaxStreak(dates) {
  if (!dates.length) return 0;
  let best = 1;
  let cur = 1;
  for (let i = 1; i < dates.length; i++) {
    if (dates[i] === dates[i - 1] + 1) {
      cur++;
      if (cur > best) best = cur;
    } else if (dates[i] !== dates[i - 1]) {
      cur = 1;
    }
  }
  return best;
}

function freshState() {
  return {
    dates: [],
    week: false,
    month: false,
    counts: Array(CARD_COUNT).fill(0),
    usedDay: -1,
    usedCount: 0,
    pending: null,
    binder: {
      order: DEFAULT_ORDER.slice(),
      skin: 0,
      pin: 0,
      locks: [],
    },
    fridge: [],
    milkDay: -1,
    found: [],
    pats: 0,
  };
}

function normalizeStoredState(raw) {
  const base = freshState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const dates = Array.isArray(raw.dates)
    ? [...new Set(raw.dates.filter((d) => integer(d, 0, 1000000)))].sort((a, b) => a - b)
    : [];
  const counts = Array.isArray(raw.counts) && raw.counts.length === CARD_COUNT
    ? raw.counts.map((c) => (integer(c, 0, 1000000) ? c : 0))
    : base.counts;
  const usedDay = integer(raw.usedDay, -1, 1000000) ? raw.usedDay : -1;
  const usedCount = integer(raw.usedCount, 0, 1000000) ? raw.usedCount : 0;
  let pending = null;
  if (
    raw.pending &&
    typeof raw.pending === 'object' &&
    integer(raw.pending.id, 1, CARD_COUNT) &&
    counts[raw.pending.id - 1] > 0 &&
    typeof raw.pending.ticket === 'string' &&
    raw.pending.ticket.length > 0 &&
    raw.pending.ticket.length <= 64
  ) {
    pending = {
      id: raw.pending.id,
      ticket: raw.pending.ticket,
      first: Boolean(raw.pending.first),
      source: raw.pending.source === 'forge' ? 'forge' : 'draw',
      last: Boolean(raw.pending.last) && counts.every((c) => c > 0),
    };
  }
  const bRaw = raw.binder && typeof raw.binder === 'object' ? raw.binder : {};
  const customOrder = Array.isArray(bRaw.order)
    ? [...new Set(bRaw.order.filter((id) => integer(id, 1, CARD_COUNT)))]
    : [];
  const order = customOrder.length === CARD_COUNT
    ? customOrder
    : [...customOrder, ...DEFAULT_ORDER.filter((id) => !customOrder.includes(id))];
  const skin = integer(bRaw.skin, 0, 2) ? bRaw.skin : 0;
  const pin = integer(bRaw.pin, 1, CARD_COUNT) && counts[bRaw.pin - 1] > 0 ? bRaw.pin : 0;
  const locks = Array.isArray(bRaw.locks)
    ? [...new Set(bRaw.locks.filter((id) => integer(id, 1, CARD_COUNT)))].sort((a, b) => a - b)
    : [];
  const fridge = Array.isArray(raw.fridge)
    ? [...new Set(raw.fridge.filter((i) => integer(i, 0, FLAVOR_COUNT - 1)))].sort((a, b) => a - b)
    : [];
  const milkDay = integer(raw.milkDay, -1, 1000000) ? raw.milkDay : -1;
  const found = Array.isArray(raw.found)
    ? [...new Set(raw.found.filter((i) => integer(i, 0, SECRET_COUNT - 1)))].sort((a, b) => a - b)
    : [];
  const pats = integer(raw.pats, 0, MAX_PATS) ? raw.pats : 0;
  return {
    dates,
    week: Boolean(raw.week),
    month: Boolean(raw.month),
    counts,
    usedDay,
    usedCount,
    pending,
    binder: { order, skin, pin, locks },
    fridge,
    milkDay,
    found,
    pats,
  };
}

function project(memberId, s, revision, now) {
  const today = bjDayNum(now);
  const { key: todayKey } = bjDateParts(now);
  const signed = s.dates.includes(today);
  const streak = computeStreak(s.dates, today);
  const limit = signed ? DRAWS_PER_DAY_MULTIPLIER * s.dates.length : 0;
  const usedToday = s.usedDay === today ? s.usedCount : 0;
  const left = Math.max(0, limit - usedToday);
  const totalCards = s.counts.reduce((acc, c) => acc + (c > 0 ? 1 : 0), 0);
  const milkUsed = s.milkDay === today;
  return {
    memberId,
    revision,
    schemaVersion: 1,
    today,
    todayKey,
    signed,
    streak,
    limit,
    left,
    totalCards,
    milkUsed,
    state: {
      dates: s.dates.slice(),
      week: s.week,
      month: s.month,
      counts: s.counts.slice(),
      used: usedToday > 0 ? { [String(today)]: usedToday } : {},
      pending: s.pending ? { ...s.pending } : null,
      binder: {
        order: s.binder.order.slice(),
        skin: s.binder.skin,
        pin: s.binder.pin,
        locks: s.binder.locks.slice(),
      },
      fridge: s.fridge.slice(),
      milkDay: s.milkDay,
      found: s.found.slice(),
      pats: s.pats,
    },
  };
}

function validateOrder(order) {
  if (!Array.isArray(order) || order.length !== CARD_COUNT) return null;
  const seen = new Set();
  for (const id of order) {
    if (!integer(id, 1, CARD_COUNT) || seen.has(id)) return null;
    seen.add(id);
  }
  return order.slice();
}

function validateUniqueRange(list, min, max) {
  if (!Array.isArray(list)) return null;
  const seen = new Set();
  for (const v of list) {
    if (!integer(v, min, max)) return null;
    seen.add(v);
  }
  return [...seen].sort((a, b) => a - b);
}

// 仅空云端存档允许一次导入。对旧本机数据执行日期范围、抽卡上限、口味/彩蛋自洽校验，不信任未揭晓卡与徽章布尔值。
export function validateLegacyImport(legacy, now = Date.now()) {
  requireSave(legacy && typeof legacy === 'object' && !Array.isArray(legacy), '未找到可导入的本机存档。');
  const today = bjDayNum(now);
  const minDay = Math.min(today, LAUNCH_DAY_NUM);

  const rawDates = legacy.dates === undefined ? [] : legacy.dates;
  requireSave(Array.isArray(rawDates), '本机签到日期格式无效。');
  const dateSet = new Set();
  for (const d of rawDates) {
    requireSave(integer(d, minDay, today), '本机签到日期超出有效范围，未覆盖云端进度。');
    dateSet.add(d);
  }
  const dates = [...dateSet].sort((a, b) => a - b);
  const signed = dates.includes(today);
  const maxStreak = computeMaxStreak(dates);
  const week = maxStreak >= 7;
  const month = maxStreak >= 30;

  let usedToday = 0;
  if (legacy.used !== undefined) {
    requireSave(legacy.used && typeof legacy.used === 'object' && !Array.isArray(legacy.used), '本机抽卡计数格式无效。');
    const rawUsed = legacy.used[String(today)] ?? legacy.used[today] ?? 0;
    const maxToday = signed ? DRAWS_PER_DAY_MULTIPLIER * dates.length : 0;
    requireSave(integer(rawUsed, 0, maxToday), '本机今日已用抽数超出上限。');
    usedToday = rawUsed;
  }

  let counts = Array(CARD_COUNT).fill(0);
  if (legacy.counts !== undefined) {
    requireSave(Array.isArray(legacy.counts) && legacy.counts.length === CARD_COUNT, '本机小卡数组格式无效。');
    const prevDays = signed ? dates.length - 1 : dates.length;
    const maxHistoricalDraws =
      (DRAWS_PER_DAY_MULTIPLIER * prevDays * (prevDays + 1)) / 2 + (signed ? usedToday : 0);
    let sum = 0;
    for (let i = 0; i < CARD_COUNT; i++) {
      const c = legacy.counts[i];
      requireSave(integer(c, 0, maxHistoricalDraws + (i < 10 ? 1 : 0)), '本机小卡数量异常，未覆盖云端进度。');
      if (dates.length === 0 && i >= 10) {
        requireSave(c === 0, '未签到时不能持有非经典系列小卡。');
      }
      sum += c;
    }
    requireSave(sum <= maxHistoricalDraws + 10, '本机持卡总数超出可累计抽卡上限，未覆盖云端进度。');
    counts = legacy.counts.slice();
  }

  const pats = legacy.pats === undefined ? 0 : legacy.pats;
  requireSave(integer(pats, 0, MAX_PATS), '本机软软互动次数格式无效。');

  const found = legacy.found === undefined ? [] : validateUniqueRange(legacy.found, 0, SECRET_COUNT - 1);
  requireSave(found !== null, '本机秘密发现册格式无效。');
  if (found.includes(2)) {
    requireSave(pats >= 9, '本机猫爪卡彩蛋与互动次数不一致。');
  }

  const fridge = legacy.fridge === undefined ? [] : validateUniqueRange(legacy.fridge, 0, FLAVOR_COUNT - 1);
  requireSave(fridge !== null, '本机豆奶冰箱格式无效。');
  requireSave(fridge.length <= dates.length, '本机豆奶收藏数量超过签到天数，未覆盖云端进度。');
  if (fridge.includes(3)) requireSave(maxStreak >= 7, '本机巧克力豆奶与连续签到天数不一致。');
  if (fridge.includes(6)) requireSave(pats > 0, '本机软软豆奶与互动次数不一致。');
  if (fridge.includes(7)) requireSave(found.includes(3), '本机双子豆奶与镜面秘密状态不一致。');

  let milkDay = -1;
  if (legacy.milkDay !== undefined && legacy.milkDay !== -1 && legacy.milkDay !== null) {
    requireSave(integer(legacy.milkDay, minDay, today), '本机领豆奶日期无效。');
    if (legacy.milkDay === today) {
      requireSave(signed && fridge.length > 0, '本机今日领豆奶状态异常。');
      milkDay = today;
    }
  }

  const binder = { order: DEFAULT_ORDER.slice(), skin: 0, pin: 0, locks: [] };
  if (legacy.binder !== undefined) {
    requireSave(legacy.binder && typeof legacy.binder === 'object' && !Array.isArray(legacy.binder), '本机卡册配置格式无效。');
    if (legacy.binder.order !== undefined) {
      const parsed = validateOrder(legacy.binder.order);
      requireSave(parsed !== null, '本机卡册排序无效。');
      binder.order = parsed;
    }
    if (legacy.binder.skin !== undefined) {
      requireSave(integer(legacy.binder.skin, 0, 2), '本机卡册册皮无效。');
      binder.skin = legacy.binder.skin;
    }
    if (legacy.binder.pin !== undefined) {
      requireSave(integer(legacy.binder.pin, 0, CARD_COUNT), '本机封面卡编号无效。');
      binder.pin = legacy.binder.pin > 0 && counts[legacy.binder.pin - 1] > 0 ? legacy.binder.pin : 0;
    }
    if (legacy.binder.locks !== undefined) {
      const locks = validateUniqueRange(legacy.binder.locks, 1, CARD_COUNT);
      requireSave(locks !== null, '本机锁定卡片列表无效。');
      binder.locks = locks;
    }
  }

  return {
    dates,
    week,
    month,
    counts,
    usedDay: usedToday > 0 ? today : -1,
    usedCount: usedToday,
    pending: null,
    binder,
    fridge,
    milkDay,
    found,
    pats,
  };
}

function drawRandomCard(rng = randomInt) {
  let roll = rng(0, 100);
  let chosenIds = TIERS[TIERS.length - 1][2];
  for (const [, prob, ids] of TIERS) {
    if (roll < prob) {
      chosenIds = ids;
      break;
    }
    roll -= prob;
  }
  return chosenIds[rng(0, chosenIds.length)];
}

function applyCheckin(s, today) {
  if (!s.dates.includes(today)) {
    s.dates.push(today);
    s.dates.sort((a, b) => a - b);
  }
  const streak = computeStreak(s.dates, today);
  if (streak >= 7) s.week = true;
  if (streak >= 30) s.month = true;
}

function applyAction(s, rowRevision, body, now, rng = randomInt) {
  requireSave(body && typeof body === 'object' && !Array.isArray(body), '请求体格式无效。');
  const action = body.action;
  const today = bjDayNum(now);

  switch (action) {
    case 'create': {
      requireSave(rowRevision === 0, '已有云端存档，已保留云端进度。', 409);
      return freshState();
    }
    case 'import': {
      requireSave(rowRevision === 0, '已有云端存档，已保留云端进度。', 409);
      return validateLegacyImport(body.legacy, now);
    }
    case 'checkin': {
      applyCheckin(s, today);
      return s;
    }
    case 'milk': {
      const { flavor, scene } = body;
      requireSave(integer(flavor, 0, FLAVOR_COUNT - 1), '豆奶口味无效。');
      requireSave(integer(scene, 0, 4), '舞台场景无效。');
      if (scene === 4) {
        requireSave(s.found.includes(0), '双子极光舞台尚未解锁。', 409);
      }
      requireSave(s.milkDay !== today, '今日已领取过豆奶啦。', 409);
      const streak = computeStreak(s.dates, today);
      const { month, day } = bjDateParts(now);
      const eligible = [
        true,
        scene < 2,
        scene >= 2,
        streak >= 7,
        month >= 3 && month <= 5,
        month === 6 && day === 9,
        s.pats > 0,
        s.found.includes(3),
      ];
      requireSave(eligible[flavor], '当前不满足该口味豆奶的领取条件。', 409);
      applyCheckin(s, today);
      s.milkDay = today;
      if (!s.fridge.includes(flavor)) {
        s.fridge.push(flavor);
        s.fridge.sort((a, b) => a - b);
      }
      return s;
    }
    case 'pat': {
      if (s.pats < MAX_PATS) s.pats += 1;
      if (s.pats >= 9 && !s.found.includes(2)) {
        s.found.push(2);
        s.found.sort((a, b) => a - b);
      }
      return s;
    }
    case 'secret': {
      const { id, pin } = body;
      requireSave(integer(id, 0, SECRET_COUNT - 1), '秘密编号无效。');
      requireSave(id !== 2, '猫爪卡需要摸软软满 9 次解锁。', 409);
      if (id === 1) {
        requireSave(pin === '0609', '秘密数字不正确。', 400);
      }
      if (!s.found.includes(id)) {
        s.found.push(id);
        s.found.sort((a, b) => a - b);
      }
      return s;
    }
    case 'draw': {
      requireSave(!s.pending, '请先揭晓上一张待拆封的小卡。', 409);
      requireSave(s.dates.includes(today), '请先完成今日签到后再抽卡。', 409);
      const limit = DRAWS_PER_DAY_MULTIPLIER * s.dates.length;
      const usedToday = s.usedDay === today ? s.usedCount : 0;
      requireSave(usedToday < limit, '今日抽卡次数已用完啦。', 409);
      const cardId = drawRandomCard(rng);
      s.usedDay = today;
      s.usedCount = usedToday + 1;
      const first = s.counts[cardId - 1] === 0;
      s.counts[cardId - 1] += 1;
      const last = first && s.counts.every((c) => c > 0);
      s.pending = { id: cardId, ticket: randomUUID(), first, source: 'draw', last };
      return s;
    }
    case 'reveal': {
      const { ticket } = body;
      requireSave(typeof ticket === 'string' && ticket.length > 0 && ticket.length <= 64, '揭晓凭证无效。');
      if (!s.pending) return s;
      requireSave(s.pending.ticket === ticket, '待揭晓小卡已更新，请刷新卡册。', 409);
      s.pending = null;
      return s;
    }
    case 'forge': {
      requireSave(!s.pending, '请先揭晓上一张待拆封的小卡。', 409);
      const { ids } = body;
      requireSave(Array.isArray(ids) && ids.length === 5, '合成需要恰好选择 5 张同级副本。');
      const lockSet = new Set(s.binder.locks);
      const tally = new Map();
      let tierIdx = -1;
      for (const id of ids) {
        requireSave(integer(id, 1, CARD_COUNT), '包含无效的卡片编号。');
        const t = CARD_TIER_INDEX[id];
        requireSave(t >= 1 && t <= 4, 'SP 等级小卡无法继续向上合成。');
        if (tierIdx === -1) tierIdx = t;
        requireSave(t === tierIdx, '合成的 5 张小卡必须属于同一稀有度等级。');
        requireSave(!lockSet.has(id), '锁定的小卡副本不能用于合成。', 409);
        tally.set(id, (tally.get(id) || 0) + 1);
      }
      for (const [id, need] of tally.entries()) {
        requireSave(s.counts[id - 1] - need >= 1, '每款小卡需至少保留 1 张，可用副本不足。', 409);
      }
      for (const [id, need] of tally.entries()) {
        s.counts[id - 1] -= need;
      }
      const nextIds = TIERS[tierIdx - 1][2];
      const wonId = nextIds[rng(0, nextIds.length)];
      const first = s.counts[wonId - 1] === 0;
      s.counts[wonId - 1] += 1;
      const last = first && s.counts.every((c) => c > 0);
      s.pending = { id: wonId, ticket: randomUUID(), first, source: 'forge', last };
      return s;
    }
    case 'binder': {
      const allowedKeys = new Set(['action', 'memberId', 'order', 'skin', 'pin', 'locks']);
      const keys = Object.keys(body);
      requireSave(keys.every((k) => allowedKeys.has(k)), '包含不支持的卡册字段。');
      const hasPatch =
        body.order !== undefined ||
        body.skin !== undefined ||
        body.pin !== undefined ||
        body.locks !== undefined;
      requireSave(hasPatch, '请提供至少一项卡册设置。');
      if (body.order !== undefined) {
        const parsed = validateOrder(body.order);
        requireSave(parsed !== null, '卡册排序必须包含 1 到 69 号全部卡片。');
        s.binder.order = parsed;
      }
      if (body.skin !== undefined) {
        requireSave(integer(body.skin, 0, 2), '卡册册皮编号无效。');
        s.binder.skin = body.skin;
      }
      if (body.pin !== undefined) {
        requireSave(integer(body.pin, 0, CARD_COUNT), '封面卡编号无效。');
        if (body.pin > 0) {
          requireSave(s.counts[body.pin - 1] > 0, '只能将已收藏的小卡设为封面。', 409);
        }
        s.binder.pin = body.pin;
      }
      if (body.locks !== undefined) {
        const locks = validateUniqueRange(body.locks, 1, CARD_COUNT);
        requireSave(locks !== null, '锁定卡片列表无效。');
        s.binder.locks = locks;
      }
      return s;
    }
    default:
      requireSave(false, '无效的存档操作。');
  }
}

export async function readXiaoweiSave(db, memberId, { now = Date.now() } = {}) {
  const row = await db.qGet('SELECT state, revision FROM xiaowei_saves WHERE member_id = ?', memberId);
  const s = normalizeStoredState(row?.state);
  return project(memberId, s, Number(row?.revision) || 0, now);
}

export function actOnXiaoweiSave(db, memberId, body, { now = Date.now(), rng = randomInt } = {}) {
  requireSave(body && typeof body === 'object' && !Array.isArray(body), '请求体格式无效。');
  requireSave(integer(body.memberId, 1, Number.MAX_SAFE_INTEGER), '缺少有效的会员编号。');
  requireSave(body.memberId === memberId, '登录账号已变化，请刷新页面后重试。', 409);
  return db.withTx(async (tx) => {
    await tx.qRun('INSERT INTO xiaowei_saves(member_id) VALUES (?) ON CONFLICT DO NOTHING', memberId);
    const row = await tx.qGet('SELECT state, revision FROM xiaowei_saves WHERE member_id = ? FOR UPDATE', memberId);
    const currentRevision = Number(row?.revision) || 0;
    const state = normalizeStoredState(row?.state);
    const nextState = applyAction(state, currentRevision, body, now, rng);
    const saved = await tx.qGet(
      'UPDATE xiaowei_saves SET state = ?::jsonb, revision = revision + 1, updated_at = ? WHERE member_id = ? RETURNING revision',
      JSON.stringify(nextState),
      now,
      memberId,
    );
    return project(memberId, nextState, Number(saved.revision), now);
  });
}
