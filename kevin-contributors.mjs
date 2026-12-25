// 凯文站水友贡献汇总与隐私脱敏榜单（纯领域投影 + SQL 加载 + 单飞/代际缓存）

export const WISH_PREFIX = '【直播许愿】';
export const BOARD_KINDS = Object.freeze(['wish', 'sticker', 'meme', 'love', 'devil']);
export const WORK_BOARD_KINDS = Object.freeze(['wish', 'sticker', 'meme']);
export const PERIOD_KINDS = Object.freeze({
  all: Object.freeze(['wish', 'sticker', 'meme', 'love', 'devil']),
  week: Object.freeze(['love', 'devil', 'meme']),
  month: Object.freeze(['love', 'devil', 'meme']),
});
export const POST_LIMIT = 500;
export const BOARD_LIMIT = 100;
export const CONTRIBUTOR_BOARDS_TTL_MS = 15 * 1000;

const WORK_BOARD_KIND_SET = new Set(WORK_BOARD_KINDS);
const DAY_MS = 24 * 3600 * 1000;
const BEIJING_OFFSET_MS = 8 * 3600 * 1000;
const MAX_BOARD_CACHE_KEYS = 16;

function nonNegInt(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.trunc(n);
}

function positiveId(v) {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function parseMemberVoterKey(voterKey) {
  const m = /^m:([1-9]\d{0,15})$/.exec(String(voterKey || ''));
  return m ? positiveId(m[1]) : 0;
}

function parseTargetId(targetKey, prefix) {
  const s = String(targetKey || '');
  if (!s.startsWith(prefix)) return 0;
  const rest = s.slice(prefix.length);
  if (!/^[1-9]\d{0,15}$/.test(rest)) return 0;
  return positiveId(rest);
}

function formatUtcDay(ms) {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getPeriodBoundaries(dayKey) {
  const clean = String(dayKey || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    throw new Error(`invalid dayKey: ${clean}`);
  }
  const dayStartMs = Date.parse(`${clean}T00:00:00+08:00`);
  if (!Number.isFinite(dayStartMs)) {
    throw new Error(`invalid dayKey: ${clean}`);
  }
  const monthStartDay = `${clean.slice(0, 8)}01`;
  const monthStartMs = Date.parse(`${monthStartDay}T00:00:00+08:00`);
  const offsetFromMonday = (new Date(`${clean}T00:00:00Z`).getUTCDay() + 6) % 7;
  const weekStartMs = dayStartMs - offsetFromMonday * DAY_MS;
  const weekStartDay = formatUtcDay(weekStartMs + BEIJING_OFFSET_MS);
  return {
    dayKey: clean,
    weekStartDay,
    monthStartDay,
    weekStartMs,
    monthStartMs,
  };
}

export function projectMemberVisibility(row) {
  if (!row || Number(row.disabled) !== 0 || Boolean(row.is_hidden)) {
    return null;
  }
  if (row.leaderboard_visibility === 'public') {
    const name = String(row.huya_nick || '').trim() || String(row.display_name || '').trim() || '水友';
    return {
      visibility: 'public',
      name,
      profile_public: Number(row.profile_public) === 1,
    };
  }
  if (row.leaderboard_visibility === 'masked') {
    return {
      visibility: 'masked',
      name: '匿名水友',
      profile_public: false,
    };
  }
  return null;
}

function createScoreBuckets() {
  const buckets = Object.create(null);
  for (const [period, kinds] of Object.entries(PERIOD_KINDS)) {
    buckets[period] = Object.create(null);
    for (const kind of kinds) {
      buckets[period][kind] = new Map();
    }
  }
  return buckets;
}

function recordBucket(buckets, period, kind, memberId, delta, workId = 0) {
  const map = buckets[period]?.[kind];
  if (!map || memberId <= 0) return;
  const add = nonNegInt(delta);
  let entry = map.get(memberId);
  if (!entry) {
    entry = { score: 0, workIds: new Set() };
    map.set(memberId, entry);
  }
  entry.score += add;
  if (workId > 0) entry.workIds.add(workId);
}

function aggregateBoardsRaw({
  wishes = [],
  wishVotes = [],
  stickers = [],
  memes = [],
  memeVotes = [],
  checkins = [],
}) {
  const buckets = createScoreBuckets();

  const wishUpById = new Map();
  for (const row of wishVotes) {
    const id = parseTargetId(row.target_key, 'wish:');
    if (id <= 0) continue;
    wishUpById.set(id, nonNegInt(row.up_count ?? row.all_up));
  }

  for (const row of wishes) {
    const id = positiveId(row.id);
    const memberId = positiveId(row.member_id);
    if (id <= 0 || memberId <= 0) continue;
    const score = nonNegInt(row.base_likes ?? row.likes) + (wishUpById.get(id) || 0);
    recordBucket(buckets, 'all', 'wish', memberId, score, id);
  }

  for (const row of stickers) {
    const id = positiveId(row.id);
    const memberId = positiveId(row.member_id);
    if (id <= 0 || memberId <= 0) continue;
    const score = nonNegInt(row.downloads);
    recordBucket(buckets, 'all', 'sticker', memberId, score, id);
  }

  const memeUpById = new Map();
  for (const row of memeVotes) {
    const id = parseTargetId(row.target_key, 'meme:');
    if (id <= 0) continue;
    memeUpById.set(id, {
      all: nonNegInt(row.all_up ?? row.up_count),
      week: nonNegInt(row.week_up),
      month: nonNegInt(row.month_up),
    });
  }

  for (const row of memes) {
    const id = positiveId(row.id);
    const memberId = positiveId(row.member_id);
    if (id <= 0 || memberId <= 0) continue;
    const counts = memeUpById.get(id);
    recordBucket(buckets, 'all', 'meme', memberId, counts ? counts.all : 0, id);
    if (counts && counts.week > 0) {
      recordBucket(buckets, 'week', 'meme', memberId, counts.week, id);
    }
    if (counts && counts.month > 0) {
      recordBucket(buckets, 'month', 'meme', memberId, counts.month, id);
    }
  }

  for (const row of checkins) {
    const memberId = parseMemberVoterKey(row.voter_key);
    const side = row.side;
    if (memberId <= 0 || (side !== 'love' && side !== 'devil')) continue;
    const allDays = nonNegInt(row.all_days);
    const weekDays = nonNegInt(row.week_days);
    const monthDays = nonNegInt(row.month_days);
    if (allDays > 0) recordBucket(buckets, 'all', side, memberId, allDays);
    if (weekDays > 0) recordBucket(buckets, 'week', side, memberId, weekDays);
    if (monthDays > 0) recordBucket(buckets, 'month', side, memberId, monthDays);
  }

  return buckets;
}

function collectPositiveMemberIds(buckets) {
  const ids = new Set();
  for (const [period, kinds] of Object.entries(PERIOD_KINDS)) {
    for (const kind of kinds) {
      for (const [memberId, entry] of buckets[period][kind].entries()) {
        if (entry.score > 0) ids.add(memberId);
      }
    }
  }
  return [...ids];
}

function materializeBoards(buckets, membersById) {
  const boards = {};
  const leadersByKind = new Map();

  for (const [period, kinds] of Object.entries(PERIOD_KINDS)) {
    boards[period] = {};
    for (const kind of kinds) {
      const ranked = [];
      for (const [memberId, entry] of buckets[period][kind].entries()) {
        if (entry.score <= 0) continue;
        const vis = projectMemberVisibility(membersById.get(memberId));
        if (!vis) continue;
        ranked.push({ memberId, score: entry.score, workIds: entry.workIds, vis });
      }
      ranked.sort((a, b) => (b.score - a.score) || (a.memberId - b.memberId));

      if (period === 'all') {
        const leaders = new Set();
        if (ranked.length > 0) {
          const topScore = ranked[0].score;
          for (const item of ranked) {
            if (item.score !== topScore) break;
            leaders.add(item.memberId);
          }
        }
        leadersByKind.set(kind, leaders);
      }

      const allowWorks = WORK_BOARD_KIND_SET.has(kind);
      boards[period][kind] = ranked.slice(0, BOARD_LIMIT).map((item) => {
        const row = {
          name: item.vis.name,
          visibility: item.vis.visibility,
          score: item.score,
        };
        if (allowWorks && item.vis.visibility === 'public' && item.vis.profile_public) {
          const workIds = [...item.workIds].sort((a, b) => b - a).slice(0, POST_LIMIT);
          if (workIds.length > 0) {
            row.profile_public = true;
            row.work_ids = workIds;
          }
        }
        return row;
      });
    }
  }

  return { boards, leadersByKind };
}

export function buildBoardsSnapshot(input) {
  const buckets = aggregateBoardsRaw(input || {});
  const rawMembers = input?.membersById;
  let membersById;
  if (rawMembers instanceof Map) {
    membersById = rawMembers;
  } else {
    membersById = new Map();
    for (const row of (Array.isArray(rawMembers) ? rawMembers : [])) {
      const id = positiveId(row?.id);
      if (id > 0) membersById.set(id, row);
    }
  }
  return materializeBoards(buckets, membersById);
}

export function buildMemberSummary({
  memberId,
  wallNotes = [],
  galleryItems = [],
  memes = [],
  clips = [],
  checkins = [],
  voteCounts = new Map(),
  leadersByKind = new Map(),
}) {
  const cleanMemberId = positiveId(memberId);
  const voteMap = voteCounts instanceof Map ? voteCounts : new Map(Object.entries(voteCounts || {}));
  const stats = { wish: 0, sticker: 0, meme: 0, love: 0, devil: 0 };
  const counts = { wish: 0, sticker: 0, meme: 0 };
  const postItems = [];

  for (const row of wallNotes) {
    const id = positiveId(row?.id);
    if (id <= 0) continue;
    const createdAt = nonNegInt(row.created_at);
    if (String(row.content || '').startsWith(WISH_PREFIX)) {
      counts.wish += 1;
      stats.wish += nonNegInt(row.base_likes ?? row.likes) + nonNegInt(voteMap.get(`wish:${id}`));
      postItems.push({ key: `wish:${id}`, id, createdAt });
    } else {
      postItems.push({ key: `wall:${id}`, id, createdAt });
    }
  }

  for (const row of galleryItems) {
    const id = positiveId(row?.id);
    if (id <= 0) continue;
    const createdAt = nonNegInt(row.created_at);
    if (row.kind === 'sticker') {
      counts.sticker += 1;
      stats.sticker += nonNegInt(row.downloads);
      postItems.push({ key: `sticker:${id}`, id, createdAt });
    } else {
      postItems.push({ key: `gallery:${id}`, id, createdAt });
    }
  }

  for (const row of memes) {
    const id = positiveId(row?.id);
    if (id <= 0) continue;
    const createdAt = nonNegInt(row.created_at);
    counts.meme += 1;
    stats.meme += nonNegInt(voteMap.get(`meme:${id}`));
    postItems.push({ key: `meme:${id}`, id, createdAt });
  }

  for (const row of clips) {
    const id = positiveId(row?.id);
    if (id <= 0) continue;
    const createdAt = nonNegInt(row.created_at);
    postItems.push({ key: `clip:${id}`, id, createdAt });
  }

  for (const row of checkins) {
    if (row?.side === 'love') stats.love += nonNegInt(row.days);
    else if (row?.side === 'devil') stats.devil += nonNegInt(row.days);
  }

  postItems.sort((a, b) => (b.createdAt - a.createdAt) || (b.id - a.id) || a.key.localeCompare(b.key));
  const posts = postItems.slice(0, POST_LIMIT).map((p) => p.key);
  const titles = BOARD_KINDS.filter((kind) => Boolean(leadersByKind?.get(kind)?.has(cleanMemberId)));

  return {
    member_id: cleanMemberId,
    stats,
    counts,
    titles,
    posts,
  };
}

async function loadBoardsSnapshot(db, slug, dayKey) {
  const { weekStartDay, monthStartDay, weekStartMs, monthStartMs } = getPeriodBoundaries(dayKey);
  const [wishes, stickers, memes, voteRows, checkins] = await Promise.all([
    db.qAll(
      `SELECT id, member_id, GREATEST(0, likes)::int AS base_likes
       FROM wall_notes
       WHERE star_slug = ? AND status = 'approved' AND member_id > 0 AND content LIKE ?`,
      slug,
      `${WISH_PREFIX}%`
    ),
    db.qAll(
      `SELECT id, member_id, GREATEST(0, downloads)::int AS downloads
       FROM gallery_items
       WHERE star_slug = ? AND kind = 'sticker' AND status = 'approved' AND member_id > 0`,
      slug
    ),
    db.qAll(
      `SELECT id, member_id
       FROM memes
       WHERE star_slug = ? AND status = 'approved' AND member_id > 0`,
      slug
    ),
    db.qAll(
      `SELECT target_key,
              COUNT(*)::int AS all_up,
              SUM(CASE WHEN updated_at >= ? THEN 1 ELSE 0 END)::int AS week_up,
              SUM(CASE WHEN updated_at >= ? THEN 1 ELSE 0 END)::int AS month_up
       FROM star_votes
       WHERE star_slug = ? AND vote = 'up' AND (target_key LIKE 'wish:%' OR target_key LIKE 'meme:%')
       GROUP BY target_key`,
      weekStartMs,
      monthStartMs,
      slug
    ),
    db.qAll(
      `SELECT voter_key, side,
              COUNT(*)::int AS all_days,
              SUM(CASE WHEN day_key >= ? THEN 1 ELSE 0 END)::int AS week_days,
              SUM(CASE WHEN day_key >= ? THEN 1 ELSE 0 END)::int AS month_days
       FROM star_checkins
       WHERE star_slug = ? AND voter_key LIKE 'm:%' AND side IN ('love', 'devil')
       GROUP BY voter_key, side`,
      weekStartDay,
      monthStartDay,
      slug
    ),
  ]);

  const wishVotes = [];
  const memeVotes = [];
  for (const row of voteRows) {
    const key = String(row.target_key || '');
    if (key.startsWith('wish:')) wishVotes.push(row);
    else if (key.startsWith('meme:')) memeVotes.push(row);
  }

  const buckets = aggregateBoardsRaw({ wishes, wishVotes, stickers, memes, memeVotes, checkins });
  const candidateIds = collectPositiveMemberIds(buckets);
  const membersById = new Map();
  if (candidateIds.length > 0) {
    const memberRows = await db.qAll(
      `SELECT u.id, u.display_name, u.huya_nick, u.leaderboard_visibility, u.profile_public, u.disabled,
              EXISTS (
                SELECT 1 FROM hidden_uids h
                WHERE u.huya_uid IS NOT NULL AND u.huya_uid <> '' AND h.uid = u.huya_uid
              ) AS is_hidden
       FROM member_users u
       WHERE u.id = ANY(?::bigint[])`,
      candidateIds
    );
    for (const row of memberRows) {
      const id = positiveId(row?.id);
      if (id > 0) membersById.set(id, row);
    }
  }

  return materializeBoards(buckets, membersById);
}

async function loadMemberRawData(db, slug, memberId) {
  const [wallNotes, galleryItems, memes, clips, checkins] = await Promise.all([
    db.qAll(
      `SELECT id, content, GREATEST(0, likes)::int AS base_likes, created_at
       FROM wall_notes
       WHERE star_slug = ? AND member_id = ? AND status = 'approved'`,
      slug,
      memberId
    ),
    db.qAll(
      `SELECT id, kind, GREATEST(0, downloads)::int AS downloads, created_at
       FROM gallery_items
       WHERE star_slug = ? AND member_id = ? AND status = 'approved'`,
      slug,
      memberId
    ),
    db.qAll(
      `SELECT id, created_at
       FROM memes
       WHERE star_slug = ? AND member_id = ? AND status = 'approved'`,
      slug,
      memberId
    ),
    db.qAll(
      `SELECT id, created_at
       FROM clips
       WHERE star_slug = ? AND member_id = ? AND status = 'approved'`,
      slug,
      memberId
    ),
    db.qAll(
      `SELECT side, COUNT(*)::int AS days
       FROM star_checkins
       WHERE star_slug = ? AND voter_key = ? AND side IN ('love', 'devil')
       GROUP BY side`,
      slug,
      `m:${memberId}`
    ),
  ]);

  const targetKeys = [];
  for (const row of wallNotes) {
    const id = positiveId(row?.id);
    if (id > 0 && String(row.content || '').startsWith(WISH_PREFIX)) {
      targetKeys.push(`wish:${id}`);
    }
  }
  for (const row of memes) {
    const id = positiveId(row?.id);
    if (id > 0) targetKeys.push(`meme:${id}`);
  }

  const voteCounts = new Map();
  if (targetKeys.length > 0) {
    const voteRows = await db.qAll(
      `SELECT target_key, COUNT(*)::int AS up_count
       FROM star_votes
       WHERE star_slug = ? AND vote = 'up' AND target_key = ANY(?::text[])
       GROUP BY target_key`,
      slug,
      targetKeys
    );
    for (const row of voteRows) {
      voteCounts.set(String(row.target_key || ''), nonNegInt(row.up_count));
    }
  }

  return { wallNotes, galleryItems, memes, clips, checkins, voteCounts };
}

export function createKevinContributorsService({
  db,
  beijingDayStr,
  now = () => Date.now(),
  ttlMs = CONTRIBUTOR_BOARDS_TTL_MS,
}) {
  const boardsCache = new Map();
  const inFlight = new Map();
  let cacheEpoch = 0;

  function invalidate(slug) {
    cacheEpoch += 1;
    inFlight.clear();
    if (slug) {
      const prefix = `${String(slug).trim().toLowerCase()}:`;
      for (const key of boardsCache.keys()) {
        if (key.startsWith(prefix)) boardsCache.delete(key);
      }
    } else {
      boardsCache.clear();
    }
  }

  async function getBoardsSnapshot(slug, dayKey) {
    const cleanSlug = String(slug || 'kevin').trim().toLowerCase();
    const cacheKey = `${cleanSlug}:${dayKey}`;
    const nowMs = now();
    const cached = boardsCache.get(cacheKey);
    if (cached && (nowMs - cached.at) < ttlMs) {
      return cached.snapshot;
    }
    const existing = inFlight.get(cacheKey);
    if (existing && existing.epoch === cacheEpoch) {
      return existing.promise;
    }

    const myEpoch = cacheEpoch;
    const promise = loadBoardsSnapshot(db, cleanSlug, dayKey)
      .then((snapshot) => {
        if (cacheEpoch === myEpoch) {
          if (boardsCache.size >= MAX_BOARD_CACHE_KEYS && !boardsCache.has(cacheKey)) {
            boardsCache.clear();
          }
          boardsCache.set(cacheKey, { at: now(), snapshot });
        }
        return snapshot;
      })
      .finally(() => {
        const cur = inFlight.get(cacheKey);
        if (cur && cur.promise === promise) inFlight.delete(cacheKey);
      });
    inFlight.set(cacheKey, { epoch: myEpoch, promise });
    return promise;
  }

  async function buildResponse({ slug = 'kevin', dayKey, member = null } = {}) {
    const cleanSlug = String(slug || 'kevin').trim().toLowerCase();
    const resolvedDay = dayKey || beijingDayStr(now());
    const memberId = positiveId(member?.id);
    if (memberId <= 0) {
      const snapshot = await getBoardsSnapshot(cleanSlug, resolvedDay);
      return { boards: snapshot.boards };
    }
    const [snapshot, rawMember] = await Promise.all([
      getBoardsSnapshot(cleanSlug, resolvedDay),
      loadMemberRawData(db, cleanSlug, memberId),
    ]);
    const me = buildMemberSummary({
      memberId,
      ...rawMember,
      leadersByKind: snapshot.leadersByKind,
    });
    return { boards: snapshot.boards, me };
  }

  return {
    invalidate,
    getBoardsSnapshot,
    buildResponse,
  };
}
