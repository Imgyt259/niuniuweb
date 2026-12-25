// 乔乔猫会员存档。所有时间按北京时间结算，客户端只提交操作。
const hour = 3600000;
const dayMs = 24 * hour;
const shift = 8 * hour;
const dayIndex = (t) => Math.floor((t + shift) / dayMs);
const day = (t) => new Date(t + shift).toISOString().slice(0, 10);
// 与乔乔独立站的本机存档使用相同的成长曲线。满级至少消耗 1080 份虎粮。
const thresholds = [
  0, 3, 8, 16, 27, 39, 55, 72, 92, 115, 140, 168, 197, 230, 265, 302, 341, 384, 428, 475, 525, 577, 631, 688,
  747, 809, 873, 939, 1009, 1080,
];
const maxXp = thresholds.at(-1);
const dailyFeeds = 10;
const unlock = {
  form: [1, 15, 23, 30],
  hat: [1, 1, 1, 2, 4, 8, 12, 25],
  eyes: [1, 1, 1, 3, 9, 1, 20, 1],
  neck: [1, 1, 1, 5, 18, 28],
  fur: [1, 1, 1, 2, 6, 7, 10],
};
const rewards = { clip: 3, dy: 3, note: 2, submit: 2 };
const isWatch = (task) => task === 'clip' || task === 'dy';
const integer = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;
function requirePet(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { petStatus: status });
}
function fresh(now) {
  return {
    xp: 0,
    food: 3,
    days: 0,
    began: 0,
    done: {},
    counts: { feed: 0, pat: 0, play: 0 },
    hunger: 65,
    joy: 68,
    last: now,
    date: day(now),
    outfit: { form: 0, hat: 0, eyes: 0, neck: 0, fur: 0 },
    started: {},
  };
}
function level(s) {
  return thresholds.filter((x) => s.xp >= x).length;
}
function advance(s, now) {
  if (s.date !== day(now)) {
    s.date = day(now);
    s.counts = fresh(now).counts;
    s.done = {};
  }
  const hours = Math.floor((now - s.last) / hour);
  if (hours > 0) {
    s.hunger = Math.max(10, s.hunger - 4 * hours);
    s.joy = Math.max(10, s.joy - 3 * hours);
    s.last += hours * hour;
  }
}
function result(id, s, revision, earned = 0) {
  const { started, capsule, footprints, quizSeedOnly, imported, ...state } = s;
  // 只在到期后把正文交给当前会员；所有读写响应都经这一处投影。
  if (capsule) state.capsule = capsule.opens <= Date.now() ? capsule : { opens: capsule.opens };
  return {
    memberId: id,
    revision,
    roomVersion: 1,
    journalVersion: 1,
    trailVersion: 1,
    state,
    level: level(s),
    earned,
  };
}
// 房间只存家具编号、坐标和站内作品编号。房间版本独立于喂养动作，不接受客户端报价或已购清单。
// 坐标为 900 × 500 场景内家具底边中点。依次为半宽、最低/最高 Y、首次摆放费用。
const furniture = {
  frame: [57, 164, 289, 0],
  clock: [39, 96, 277, 0],
  rug: [210, 413, 493, 0],
  sofa: [135, 350, 490, 0],
  lamp: [47, 346, 490, 0],
  plant: [49, 345, 490, 0],
  tower: [88, 351, 490, 0],
  books: [48, 350, 490, 0],
  yarn: [35, 350, 490, 1],
  bed: [83, 350, 490, 2],
  stars: [43, 350, 490, 4],
  player: [69, 350, 490, 5],
};
function layout(room) {
  const { theme, photo, items } = room || {};
  requirePet(
    ['dusk', 'mint', 'rose'].includes(theme) &&
      (photo === null || (typeof photo === 'string' && /^\d{19}$/.test(photo))) &&
      items &&
      typeof items === 'object' &&
      !Array.isArray(items),
    '无效的房间布置。',
  );
  for (const [id, point] of Object.entries(items)) {
    requirePet(Object.hasOwn(furniture, id), '家具不存在。');
    const [half, top, bottom] = furniture[id];
    requirePet(
      Array.isArray(point) &&
        point.length === 2 &&
        integer(point[0], half, 900 - half) &&
        integer(point[1], top, bottom),
      '家具摆放位置无效。',
    );
  }
  return { theme, photo, items };
}
function furnish(s, body) {
  const version = s.room?.version || 0;
  requirePet(body.version === version, '其他设备已更新房间，请取消编辑后重新布置。', 409);
  const room = layout(body.room);
  const owned = new Set(s.room?.owned || []);
  let cost = 0;
  for (const id of Object.keys(room.items)) {
    const price = furniture[id][3];
    if (price && !owned.has(id)) {
      cost += price;
      owned.add(id);
    }
  }
  requirePet(body.cost === cost, '兑换金额已变化，请刷新小窝。', 409);
  requirePet(s.food >= cost, '虎粮不足，请先赚虎粮。', 409);
  s.food -= cost;
  s.room = { ...room, version: version + 1, owned: [...owned] };
}
function wearable(s, slot, index) {
  return (
    Object.hasOwn(unlock, slot) &&
    integer(index, 0, unlock[slot].length - 1) &&
    unlock[slot][index] <= level(s)
  );
}
// 仅空存档允许一次导入。旧版无签名，按本地版最早上线日、喂养天数、每日收支约束可继承的数值。
function importLegacy(old, now) {
  requirePet(old && typeof old === 'object' && !Array.isArray(old), '未找到本地存档');
  const s = fresh(now);
  const firstDay = Date.parse('2026-12-19T00:00:00+08:00');
  const available = Math.max(1, dayIndex(now) - dayIndex(firstDay) + 1);
  const today = s.date.split('-').map(Number).join('-');
  const sameDay = old.date === today || old.date === s.date;
  if (sameDay) {
    for (const task of Object.keys(rewards)) if (old.done?.[task] === true) s.done[task] = true;
    for (const k of Object.keys(s.counts))
      if (integer(old.counts?.[k], 0, k === 'feed' ? dailyFeeds : 3)) s.counts[k] = old.counts[k];
  }
  if (old.food !== undefined) {
    const { days, xp, food, began } = old;
    const meals = s.counts.feed;
    const previousDays = days - (meals ? 1 : 0);
    const maxIncome = (available - 1) * 10 + Object.keys(s.done).reduce((sum, k) => sum + rewards[k], 0);
    requirePet(
      integer(days, 0, available) &&
        integer(xp, 0, maxXp) &&
        integer(food, 0, 3 + maxIncome - xp) &&
        (days === 0
          ? began === 0
          : integer(began, firstDay, now) && days <= dayIndex(now) - dayIndex(began) + 1) &&
        previousDays >= 0 &&
        previousDays < available &&
        xp >= Math.min(maxXp, previousDays + meals) &&
        xp <= dailyFeeds * previousDays + meals,
      '本地存档日期或收支异常，未覆盖云端进度。',
    );
    Object.assign(s, { days, xp, food, began });
    if (old.room) {
      const room = layout(old.room);
      const owned = Object.keys(furniture).filter(
        (id) =>
          furniture[id][3] &&
          (Object.hasOwn(room.items, id) || (Array.isArray(old.room.owned) && old.room.owned.includes(id))),
      );
      const spent = owned.reduce((total, id) => total + furniture[id][3], 0);
      requirePet(food + spent <= 3 + maxIncome - xp, '本机家具收支异常。');
      s.room = { ...room, version: 1, owned };
    }
  } else s.counts.feed = 0;
  for (const k of ['hunger', 'joy']) if (integer(old[k], 10, 100)) s[k] = old[k];
  for (const slot of Object.keys(unlock)) {
    const index = old.outfit?.[slot];
    if (wearable(s, slot, index)) s.outfit[slot] = index;
  }
  return s;
}
function credit(s, task) {
  if (s.done[task]) return 0;
  s.done[task] = true;
  s.food += rewards[task];
  return rewards[task];
}
// 每日一考答对奖励：每位会员每个北京时间自然日首次答对 +10 份虎粮。必须在事务内调用。
const dailyQuizReward = 10;
export async function grantDailyQuizReward(tx, id) {
  await tx.qRun('INSERT INTO qiaoqiao_pets(member_id) VALUES (?) ON CONFLICT DO NOTHING', id);
  const row = await tx.qGet('SELECT state,revision FROM qiaoqiao_pets WHERE member_id=? FOR UPDATE', id);
  const now = Date.now();
  const s = row.state ?? fresh(now);
  if (!row.revision) s.quizSeedOnly = true;
  advance(s, now); // 跨天会清空 done，因此 done.quiz 天然每天只能领一次
  s.done ||= {};
  if (s.done.quiz) return { granted: 0, already: true, food: s.food };
  s.done.quiz = true;
  s.food += dailyQuizReward;
  await tx.qRun(
    'UPDATE qiaoqiao_pets SET state=?::jsonb, revision=revision+1, updated_at=? WHERE member_id=?',
    JSON.stringify(s),
    now,
    id,
  );
  return { granted: dailyQuizReward, already: false, food: s.food };
}
function care(s, k, now) {
  if (k === 'feed') {
    requirePet(s.counts.feed < dailyFeeds, '今天已经喂满 10 次啦。', 409);
    requirePet(s.food > 0, '虎粮用完啦，去赚虎粮吧。', 409);
    if (!s.began) s.began = now;
    if (!s.counts.feed) s.days++;
    s.food--;
    s.xp = Math.min(maxXp, s.xp + 1);
  }
  s.counts[k] = Math.min(s.counts[k] + 1, k === 'feed' ? dailyFeeds : 3);
  s.hunger = Math.max(10, Math.min(100, s.hunger + (k === 'feed' ? 22 : k === 'play' ? -4 : 0)));
  s.joy = Math.min(100, s.joy + (k === 'feed' ? 4 : k === 'play' ? 18 : 9));
}
// 仅用户打开手账时查询，日常轮询不联查投稿。
export async function readPet(db, id, journal = false) {
  const row = await db.qGet('SELECT state,revision FROM qiaoqiao_pets WHERE member_id=?', id);
  const now = Date.now(),
    s = row?.state ?? fresh(now);
  advance(s, now);
  const snapshot = result(id, s, row?.revision ?? 0);
  if (journal) {
    snapshot.footprints = (s.footprints || []).filter((row) => row.date >= day(now - 89 * dayMs));
    snapshot.entries = await db.qAll(
      `SELECT * FROM (
        SELECT 'note' AS kind, id, content AS title, created_at FROM wall_notes WHERE star_slug='qiaoqiao' AND member_id=? AND status='approved'
        UNION ALL SELECT 'clip', id, title, created_at FROM clips WHERE star_slug='qiaoqiao' AND member_id=? AND status='approved'
        UNION ALL SELECT 'gallery', id, title, created_at FROM gallery_items WHERE star_slug='qiaoqiao' AND member_id=? AND status='approved'
        UNION ALL SELECT 'meme', id, term, created_at FROM memes WHERE star_slug='qiaoqiao' AND member_id=? AND status='approved'
      ) AS own ORDER BY created_at DESC, id DESC LIMIT 30`,
      id,
      id,
      id,
      id,
    );
  }
  return snapshot;
}
// 仅保留最近 90 天有互动的日期。每个自然日一条，不保存投稿、信件正文或浏览内容。
function recordDay(s, now, action, earned, previousLevel) {
  if (!earned && !['pat', 'play', 'feed', 'furnish', 'wear'].includes(action)) return;
  const first = day(now - 89 * dayMs);
  const rows = (s.footprints || []).filter((row) => row.date >= first && row.date <= s.date);
  let row = rows.at(-1);
  if (row?.date !== s.date) {
    row = { date: s.date };
    rows.push(row);
  }
  row.feed = s.counts.feed;
  row.pat = !!s.counts.pat;
  row.play = !!s.counts.play;
  if (action === 'furnish') row.room = true;
  if (action === 'wear') row.wear = true;
  if (earned) row.earned = (row.earned || 0) + earned;
  if (level(s) > previousLevel) row.level = level(s);
  s.footprints = rows;
}
// 必须在同一事务内调用。首次并发创建也走同一把行锁。
async function mutate(tx, id, body, submission) {
  await tx.qRun('INSERT INTO qiaoqiao_pets(member_id) VALUES (?) ON CONFLICT DO NOTHING', id);
  const row = await tx.qGet('SELECT state,revision FROM qiaoqiao_pets WHERE member_id=? FOR UPDATE', id);
  const now = Date.now();
  let s = row.state ?? fresh(now),
    earned = 0;
  advance(s, now);
  const previousLevel = level(s);
  if (submission) earned = credit(s, submission);
  else {
    const { action, task, slot, index } = body;
    switch (action) {
      case 'create':
      case 'import': {
        const onlyQuizSeed = action === 'import' && row.revision > 0
          && Boolean(s.quizSeedOnly || s.done?.quiz)
          && !s.imported
          && !s.xp && !s.began && !s.days && !(s.counts?.feed) && !(s.counts?.pat) && !(s.counts?.play)
          && !(s.room?.version) && !(s.owned?.length) && !(s.favorites?.length) && !s.letter && !s.capsule
          && Object.values(s.outfit || {}).every((v) => !v);
        requirePet(!row.revision || onlyQuizSeed, '已有云端存档，已保留云端进度。', 409);
        if (action === 'import') {
          const quizBonus = onlyQuizSeed && s.done?.quiz ? Math.max(0, (s.food || 0) - 6) : 0;
          const hadQuiz = Boolean(onlyQuizSeed && s.done?.quiz);
          s = importLegacy(body.legacy, now);
          s.imported = true;
          if (hadQuiz) {
            s.done ||= {};
            s.done.quiz = true;
            s.food = Math.min(999, (s.food || 0) + quizBonus);
          }
        } else {
          delete s.quizSeedOnly;
        }
        break;
      }
      case 'pat':
      case 'play':
      case 'feed':
        care(s, action, now);
        break;
      case 'wear':
        requirePet(typeof slot === 'string' && wearable(s, slot, index), '装扮不存在或还未解锁。');
        s.outfit[slot] = index;
        break;
      case 'furnish':
        furnish(s, body);
        break;
      case 'favorite': {
        const { item, active } = body;
        requirePet(
          typeof item === 'string' &&
            /^(cos:\d{19}|clip:[1-9]\d{0,15})$/.test(item) &&
            typeof active === 'boolean',
          '收藏编号无效。',
        );
        const keys = new Set(s.favorites || []);
        if (active) keys.add(item);
        else keys.delete(item);
        requirePet(keys.size <= 500, '收藏已满，请先整理收藏。');
        s.favorites = [...keys];
        break;
      }
      case 'seal': {
        requirePet(!s.capsule, '已有一封信，请先查看手账。', 409);
        requirePet(
          [1, 7, 30, 365].includes(body.days) &&
            typeof body.text === 'string' &&
            body.text.trim().length > 0 &&
            body.text.length <= 240 &&
            !body.text.includes('\0'),
          '请检查时间和信件内容。',
        );
        s.capsule = { opens: now + body.days * dayMs, text: body.text.trim() };
        break;
      }
      case 'discard':
        requirePet(s.capsule && body.opens === s.capsule.opens, '信件已变化，请重新查看手账。', 409);
        delete s.capsule;
        break;
      case 'begin':
      case 'finish':
        requirePet(isWatch(task), '请选择切片或抖音任务。');
        if (s.done[task]) break;
        if (action === 'begin') {
          s.started[task] = now;
        } else {
          const elapsed = now - s.started[task];
          requirePet(
            elapsed >= 10000 && elapsed <= 2 * hour,
            '请从本站重新打开作品，观看满 10 秒后返回。',
            409,
          );
          delete s.started[task];
          earned = credit(s, task);
        }
        break;
      default:
        requirePet(false, '无效的养成操作');
    }
  }
  recordDay(s, now, body?.action, earned, previousLevel);
  const saved = await tx.qGet(
    'UPDATE qiaoqiao_pets SET state=?::jsonb, revision=revision+1, updated_at=? WHERE member_id=? RETURNING revision',
    JSON.stringify(s),
    now,
    id,
  );
  return result(id, s, saved.revision, earned);
}
export function actOnPet(db, id, body) {
  requirePet(body?.memberId === id, '登录账号已变化，请刷新小窝。', 409);
  return db.withTx((tx) => mutate(tx, id, body, null));
}
// 只有真实投稿写入后才发粮，投稿与发粮在同一事务提交。其他主播和游客仍按原路径写入。
export function insertSubmission(db, slug, memberId, task, sql, ...params) {
  if (slug !== 'qiaoqiao' || !memberId) return db.qRun(sql, ...params);
  return db.withTx(async (tx) => {
    const info = await tx.qRun(sql, ...params);
    await mutate(tx, memberId, null, task);
    return info;
  });
}
