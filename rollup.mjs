import { AnalysisBusy } from './analysis-control.mjs';
// 轻量每日汇总滚存（daily_room_stats / room_minute_stats / daily_room_user_stats / sliding_window_snapshots）
// + 高频弹幕热词提取（零外部依赖，永久留存不随 60 天明细清理删除）
import { attributeGifts } from './spending.mjs';

export const SH_OFFSET_MS = 8 * 3600 * 1000;
export const DAY_MS = 24 * 3600 * 1000;
export const MINUTE_MS = 60 * 1000;
export const GIFT_HALO_MS = 10 * 1000;
export const ATTR_LOOKBACK_MS = 6000;
export const MAX_HIGHLIGHT_SPAN_MS = 30 * 60 * 1000;
const UNNEST_CHUNK_SIZE = 1000;
const DEFAULT_SNAPSHOT_INTERVAL_MS = 5 * 60 * 1000;

const STOP_WORDS = new Set([
  '的', '了', '吗', '呢', '吧', '啊', '呀', '哦', '嗯', '哈', '呵', '嘛', '么',
  '我', '你', '他', '她', '它', '们', '这', '那', '是', '在', '有', '不', '就',
  '都', '也', '还', '把', '被', '给', '到', '说', '去', '来', '看', '个', '一',
]);

export function formatYmd(ts) {
  const d = new Date(Number(ts) + SH_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function dayBoundsMs(dayStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dayStr || '').trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  const start = Date.UTC(y, mo - 1, d, 0, 0, 0, 0) - SH_OFFSET_MS;
  const end = Date.UTC(y, mo - 1, d + 1, 0, 0, 0, 0) - SH_OFFSET_MS;
  return { start, end };
}

export function attrLookbackFrom(from) {
  const n = Number(from);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.max(0, n - ATTR_LOOKBACK_MS);
}

export function attributeGiftsInWindow(rows, from, to, catalogPath) {
  if (!Array.isArray(rows) || !rows.length) return [];
  const attributed = catalogPath !== undefined
    ? attributeGifts(rows, catalogPath)
    : attributeGifts(rows);
  const hasFrom = from != null && Number.isFinite(Number(from));
  const hasTo = to != null && Number.isFinite(Number(to));
  if (!hasFrom && !hasTo) return attributed;
  const f = hasFrom ? Number(from) : -Infinity;
  const t = hasTo ? Number(to) : Infinity;
  return attributed.filter((a) => {
    const ts = Number(a && a.row && a.row.ts);
    return ts >= f && ts < t;
  });
}

export function roomOutputMapFromAttributed(attributed) {
  const byRoom = new Map();
  if (!Array.isArray(attributed)) return byRoom;
  for (let i = 0; i < attributed.length; i++) {
    const a = attributed[i];
    if (!a || !a.row) continue;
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

export function mergePaidGiftsForAttribution(paidRows, recentRows, fallbackRoomId = '') {
  const out = [];
  const seenIds = new Set();
  if (Array.isArray(paidRows)) {
    for (const r of paidRows) {
      if (!r) continue;
      const id = Number(r.id);
      if (id > 0) {
        if (seenIds.has(id)) continue;
        seenIds.add(id);
      }
      out.push(r);
    }
  }
  if (Array.isArray(recentRows)) {
    for (const r of recentRows) {
      if (!r || !(Number(r.amount_fen) > 0)) continue;
      const id = Number(r.id);
      if (id > 0 && seenIds.has(id)) continue;
      if (id > 0) seenIds.add(id);
      const rid = (r.room_id != null && String(r.room_id) !== '') ? r.room_id : fallbackRoomId;
      out.push({
        id: r.id,
        ts: r.ts,
        room_id: rid,
        uid: r.uid,
        nick: r.nick,
        avatar: r.avatar,
        item_id: r.item_id,
        item_name: r.item_name,
        count: r.count,
        amount_fen: r.amount_fen,
        pay_id: r.pay_id,
      });
    }
  }
  return out;
}

export function mergeHighlightSpikes(spikes, opts = {}) {
  if (!Array.isArray(spikes) || !spikes.length) return [];
  const rangeFrom = Number(opts.rangeFrom) || 0;
  const hasRangeTo = opts.rangeTo != null && Number.isFinite(Number(opts.rangeTo));
  const rangeTo = hasRangeTo ? Number(opts.rangeTo) : Infinity;
  const bucketMs = Math.max(1000, Number(opts.bucketMs) || 60 * 1000);
  const mergeGapBuckets = Math.max(0, Number(opts.mergeGapBuckets ?? 2));
  const maxSpanMs = Math.max(bucketMs, Number(opts.maxSpanMs) || MAX_HIGHLIGHT_SPAN_MS);

  const sorted = spikes.slice().sort((a, b) => Number(a.b) - Number(b.b));
  const out = [];
  let cur = null;

  const flushCur = () => {
    if (!cur) return;
    const bucketStart = rangeFrom + cur.firstB * bucketMs;
    const rawEnd = rangeFrom + (cur.lastB + 1) * bucketMs;
    const bucketEnd = Math.max(bucketStart, Math.min(rawEnd, rangeTo));
    const peakStart = rangeFrom + cur.peakB * bucketMs;
    const peakTs = Math.max(bucketStart, Math.min(peakStart + Math.floor(bucketMs / 2), bucketEnd));
    out.push({
      firstB: cur.firstB,
      lastB: cur.lastB,
      peakB: cur.peakB,
      peakC: cur.peakC,
      totalC: cur.totalC,
      ts: peakTs,
      bucket_start: bucketStart,
      bucket_end: bucketEnd,
      duration_sec: Math.max(0, Math.round((bucketEnd - bucketStart) / 1000)),
    });
    cur = null;
  };

  for (const sp of sorted) {
    const b = Number(sp.b);
    const c = Number(sp.c);
    if (!cur) {
      cur = { firstB: b, lastB: b, peakB: b, peakC: c, totalC: c };
      continue;
    }
    const gapOk = (b - cur.lastB) <= mergeGapBuckets;
    const candidateStart = rangeFrom + cur.firstB * bucketMs;
    const candidateRawEnd = rangeFrom + (b + 1) * bucketMs;
    const candidateEnd = Math.min(candidateRawEnd, rangeTo);
    const spanOk = (candidateEnd - candidateStart) <= maxSpanMs;
    if (gapOk && spanOk) {
      cur.lastB = b;
      cur.totalC += c;
      if (c > cur.peakC) {
        cur.peakC = c;
        cur.peakB = b;
      }
    } else {
      flushCur();
      cur = { firstB: b, lastB: b, peakB: b, peakC: c, totalC: c };
    }
  }
  flushCur();
  return out;
}

export function resolveDigestSource({ isToday = false, hasRawDetail = false, hasLiveSession = false, hasRollup = false } = {}) {
  if (isToday) {
    if (hasRawDetail || hasLiveSession) return 'live';
    if (hasRollup) return 'rollup';
    return 'none';
  }
  if (hasRawDetail) return 'live';
  if (hasRollup) return 'rollup';
  if (hasLiveSession) return 'live';
  return 'none';
}

export const SNAPSHOT_SETTLE_DELAY_MS = 5 * 60 * 1000;

export function shouldPersistDigestSnapshot(raw, { nowMs = Date.now(), todayStr = '', dayEndMs = null } = {}) {
  if (!raw || raw.has_data !== true || raw.source !== 'live' || raw.is_today === true) return false;
  const dateStr = typeof raw.date === 'string' ? raw.date.trim() : '';
  if (!dateStr) return false;
  const bounds = dayBoundsMs(dateStr);
  if (!bounds) return false;
  const effectiveToday = todayStr ? String(todayStr).trim() : formatYmd(nowMs);
  if (!effectiveToday || dateStr >= effectiveToday) return false;
  const resolvedEnd = (dayEndMs != null && Number.isFinite(Number(dayEndMs)) && Number(dayEndMs) > 0)
    ? Number(dayEndMs)
    : bounds.end;
  return Number(nowMs) >= resolvedEnd + SNAPSHOT_SETTLE_DELAY_MS;
}

export function hydrateDigestSnapshot(storedPayload, { minDate = '', todayStr = '' } = {}) {
  let parsed = storedPayload;
  if (typeof parsed === 'string') {
    try { parsed = JSON.parse(parsed); } catch { return null; }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const resolvedToday = todayStr ? String(todayStr).trim() : formatYmd(Date.now());
  const prevMin = parsed.available_range && parsed.available_range.min_date
    ? String(parsed.available_range.min_date).trim()
    : '';
  const resolvedMin = minDate ? String(minDate).trim() : (prevMin || resolvedToday);
  const { clips: _ignoredClips, ...rest } = parsed;
  return {
    ...rest,
    is_today: false,
    source: 'snapshot',
    available_range: {
      min_date: resolvedMin,
      max_date: resolvedToday,
    },
  };
}

export function isDigestReplayAvailable(dateStr, { todayStr = '', retentionDays = 30, nowMs = Date.now() } = {}) {
  const bounds = dayBoundsMs(dateStr);
  if (!bounds) return false;
  const effectiveToday = todayStr ? String(todayStr).trim() : formatYmd(nowMs);
  if (effectiveToday && String(dateStr).trim() >= effectiveToday) return true;
  const days = Math.max(1, Number(retentionDays) || 30);
  const cutoff = Number(nowMs) - days * DAY_MS;
  return bounds.end > cutoff;
}

function resolveStarDisplayName(starNameMap, slug) {
  if (!slug) return '';
  if (starNameMap instanceof Map) {
    const val = starNameMap.get(slug);
    if (typeof val === 'string' && val.trim()) return val.trim();
    if (val && typeof val === 'object' && typeof val.name === 'string' && val.name.trim()) return val.name.trim();
  } else if (starNameMap && typeof starNameMap === 'object') {
    const val = starNameMap[slug];
    if (typeof val === 'string' && val.trim()) return val.trim();
    if (val && typeof val === 'object' && typeof val.name === 'string' && val.name.trim()) return val.name.trim();
  }
  return slug;
}

function safePublicClipUrl(raw) {
  const s = String(raw ?? '').trim();
  if (!s || !/^https?:\/\//i.test(s)) return '';
  return s;
}

function safePublicCoverUrl(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (/^\/uploads\/[a-zA-Z0-9._/-]+$/.test(s) && !s.includes('..')) return s;
  return '';
}

export function normalizeDigestClips(rows, starNameMap = null) {
  if (!Array.isArray(rows) || !rows.length) return [];
  const out = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    if (row.status !== undefined && String(row.status) !== 'approved') continue;
    const url = safePublicClipUrl(row.url);
    if (!url) continue;
    const starSlug = String(row.star_slug ?? '').trim().toLowerCase();
    const effectiveTs = Number(row.effective_ts ?? (Number(row.pub_ts) > 0 ? row.pub_ts : row.created_at)) || 0;
    out.push({
      id: Number(row.id) || 0,
      star_slug: starSlug,
      star_name: resolveStarDisplayName(starNameMap, starSlug),
      title: String(row.title ?? '').trim(),
      url,
      cover_url: safePublicCoverUrl(row.cover_url),
      duration: String(row.duration ?? '').trim(),
      play_count: Math.max(0, Number(row.play_count) || 0),
      author_nick: String(row.author_nick ?? '').trim(),
      effective_ts: effectiveTs,
    });
  }
  return out;
}

export function normalizeChatToken(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  // 去掉首尾标点、常见空白及易引起叠压的装饰字符
  s = s.replace(/[\uA980-\uA9DF\u200B-\u200F\uFE0E\uFE0F]/g, '');
  s = s.replace(/[\s~～!！?？.,。，、;；:：'"“”‘’()（）\[\]【】<>《》\-—_+=/\\|]+/g, ' ').trim();
  if (!s) return '';
  // 折叠连续重复字符：如 "哈哈哈哈哈" -> "哈哈", "666666" -> "666", "了了了了了" -> "了了"
  s = s.replace(/(.)\1{2,}/g, (m, ch) => (ch === '6' ? '666' : ch + ch));
  return s;
}

export const VERIFICATION_CHAT_SQL_REGEX = '^\\s*牛牛(?:(?:认证|改密)\\s*[0-9]{4,6}(?:[^0-9]|$)|(?:暗号|回家)[\\s：:，,、\\-—]*[一-龥]{2}\\s*[一-龥]{2}\\s*[一-龥]{2})';
export const VERIFICATION_CHAT_RE = /^\s*牛牛(?:(?:认证|改密)\s*\d{4,6}(?:[^0-9]|$)|(?:暗号|回家)[\s：:，,、\-—]*[\u4e00-\u9fa5]{2}\s*[\u4e00-\u9fa5]{2}\s*[\u4e00-\u9fa5]{2})/;

export function isVerificationChat(content) {
  return VERIFICATION_CHAT_RE.test(String(content ?? ''));
}

export function extractTopKeywords(messages, topN = 3) {
  if (!Array.isArray(messages) || !messages.length) return [];
  const counts = new Map();
  for (const raw of messages) {
    if (isVerificationChat(raw)) continue;
    const norm = normalizeChatToken(raw);
    if (!norm) continue;
    const chars = Array.from(norm);
    if (chars.length === 1 && STOP_WORDS.has(norm)) continue;
    if (chars.length <= 10) {
      const key = norm.toLowerCase();
      const prev = counts.get(key);
      if (prev) prev.count++;
      else counts.set(key, { text: norm, count: 1 });
    } else {
      // 长弹幕切空格短语统计
      for (const part of norm.split(' ')) {
        const pc = Array.from(part);
        if (pc.length < 2 || pc.length > 8) continue;
        const key = part.toLowerCase();
        const prev = counts.get(key);
        if (prev) prev.count++;
        else counts.set(key, { text: part, count: 1 });
      }
    }
  }
  return [...counts.values()]
    .filter((x) => x.count >= 2 && !STOP_WORDS.has(x.text))
    .sort((a, b) => (b.count - a.count) || (b.text.length - a.text.length))
    .slice(0, topN);
}

export async function ensureDailyStatsTable() {
  // 表与索引已由 db.mjs initPgSchema() 统一创建
}

function computeExpFullStartFromMinTs(minTs) {
  const t = Number(minTs) || 0;
  if (!(t > 0)) return null;
  // 取首次采集经验后的下一个东八区 00:00 整点，确保全员 10 房在边界前均已有经验锚点
  const shDay = Math.floor((t + SH_OFFSET_MS) / DAY_MS);
  const sameMidnight = shDay * DAY_MS - SH_OFFSET_MS;
  return t <= sameMidnight + 60 * 1000 ? sameMidnight : (shDay + 1) * DAY_MS - SH_OFFSET_MS;
}

export async function getExpFullStartMs(db) {
  try {
    const saved = await db.qGet("SELECT value FROM meta WHERE key = 'exp_full_start_ms'");
    const savedNum = Number(saved && saved.value);
    if (Number.isFinite(savedNum) && savedNum > 0) return savedNum;
  } catch (err) {
    if (err instanceof AnalysisBusy) throw err;
  }
  try {
    const row = await db.qGet('SELECT MIN(ts) AS t FROM exp_samples');
    return computeExpFullStartFromMinTs(row && row.t);
  } catch (err) {
    if (err instanceof AnalysisBusy) throw err;
    return null;
  }
}

export async function persistExpFullStartMs(db) {
  if (!db || typeof db.qGet !== 'function' || typeof db.qRun !== 'function') return null;
  try {
    const existing = await db.qGet("SELECT value FROM meta WHERE key = 'exp_full_start_ms'");
    const existingNum = Number(existing && existing.value);
    if (Number.isFinite(existingNum) && existingNum > 0) return existingNum;
    const row = await db.qGet('SELECT MIN(ts) AS t FROM exp_samples');
    const computed = computeExpFullStartFromMinTs(row && row.t);
    if (computed == null) return null;
    await db.qRun(
      "INSERT INTO meta(key, value) VALUES ('exp_full_start_ms', ?) ON CONFLICT(key) DO NOTHING",
      String(computed)
    );
    return computed;
  } catch (err) {
    if (err instanceof AnalysisBusy) throw err;
    return null;
  }
}

export const expRevenueLagSql = `/* exp-revenue-lag */
  WITH win AS (
    SELECT room_id, ts, id, exp
    FROM exp_samples
    WHERE ts >= ? AND ts < ? AND exp > 0
  ),
  win_rooms AS (
    SELECT DISTINCT room_id FROM win
  ),
  anchors AS (
    SELECT a.room_id, a.ts, a.id, a.exp
    FROM win_rooms r
    CROSS JOIN LATERAL (
      SELECT room_id, ts, id, exp
      FROM exp_samples e
      WHERE e.room_id = r.room_id AND e.ts < ?
      ORDER BY e.ts DESC, e.id DESC
      LIMIT 1
    ) a
    WHERE a.exp > 0
  ),
  series AS (
    SELECT room_id, 0 AS ord, ts, id, exp FROM anchors
    UNION ALL
    SELECT room_id, 1 AS ord, ts, id, exp FROM win
  ),
  stepped AS (
    SELECT
      room_id,
      ord,
      exp,
      LAG(exp) OVER w AS prev_exp,
      LEAD(exp) OVER w AS next_exp
    FROM series
    WINDOW w AS (PARTITION BY room_id ORDER BY ord ASC, ts ASC, id ASC)
  )
  SELECT
    room_id,
    COALESCE(SUM(CASE WHEN prev_exp IS NOT NULL AND exp > prev_exp THEN exp - prev_exp ELSE 0 END), 0)::bigint AS delta_exp,
    COALESCE(MAX(exp) FILTER (WHERE next_exp IS NULL), 0)::bigint AS latest_exp,
    COUNT(*)::int AS points,
    BOOL_OR(ord = 0) AS has_anchor
  FROM stepped
  GROUP BY room_id
  HAVING COUNT(*) >= 2`;

export async function computeExpRevenueMap(db, from, to) {
  const out = new Map();
  if (!(from < to)) return out;
  const rows = await db.qAll(expRevenueLagSql, from, to, from);
  for (const r of rows) {
    const rid = String(r.room_id);
    const deltaExp = Number(r.delta_exp) || 0;
    out.set(rid, {
      expRevenueFen: deltaExp * 10,
      latestExp: Number(r.latest_exp) || 0,
      points: Number(r.points) || 0,
      hasAnchor: Boolean(r.has_anchor),
    });
  }
  return out;
}

// Each (room, UID) contributes once to active users, regardless of event count.
// Blank and NULL IDs contribute events, but never people.
export const audienceSql = `/* room-audience */
  SELECT room_id, SUM(chats)::bigint AS c, SUM(gifts)::bigint AS gift_count,
         COUNT(uid) FILTER (WHERE chats > 0) AS u,
         COUNT(uid) FILTER (WHERE gifts > 0) AS gift_users,
         COUNT(uid) AS active_users
  FROM (
    SELECT room_id, NULLIF(uid,'') AS uid,
           COUNT(*) FILTER (WHERE chat) AS chats,
           COUNT(*) FILTER (WHERE NOT chat) AS gifts
    FROM (
      SELECT room_id, uid, true AS chat FROM chats
        WHERE ts >= ? AND ts < ? AND is_verify = 0
      UNION ALL
      SELECT room_id, uid, false AS chat FROM gifts WHERE ts >= ? AND ts < ?
    ) events
    GROUP BY room_id, NULLIF(uid,'')
  ) people GROUP BY room_id`;

export async function roomAudience(db, from, to) {
  const rows = await db.qAll(audienceSql, from, to, from, to);
  const chatMap = new Map(), giftMap = new Map(), activeMap = new Map();
  for (const row of rows) {
    const id = String(row.room_id);
    if (row.c) chatMap.set(id, { room_id: id, c: row.c, u: row.u });
    if (row.gift_count) giftMap.set(id, { room_id: id, c: row.gift_count, u: row.gift_users });
    activeMap.set(id, { room_id: id, u: row.active_users });
  }
  return { chatMap, giftMap, activeMap };
}

export async function highlightSamples(db, events, hiddenUids = null) {
  const samples = events.map(() => []);
  const hiddenArr = hiddenUids && typeof hiddenUids[Symbol.iterator] === 'function'
    ? [...new Set([...hiddenUids].map((u) => String(u || '').trim()).filter(Boolean))]
    : [];
  const hasHidden = hiddenArr.length > 0;
  for (let offset = 0; offset < events.length; offset += 20) {
    const batch = events.slice(offset, offset + 20);
    const sql = hasHidden
      ? `
      SELECT w.n, c.content
      FROM unnest(?::text[], ?::bigint[]) WITH ORDINALITY AS w(room_id, ts, n)
      CROSS JOIN LATERAL (
        SELECT id, content FROM chats
        WHERE room_id = w.room_id AND ts BETWEEN w.ts - 60000 AND w.ts + 60000
          AND is_verify = 0
          AND (uid IS NULL OR uid <> ALL(?::text[]))
        ORDER BY id LIMIT 450
      ) c
      ORDER BY w.n, c.id`
      : `
      SELECT w.n, c.content
      FROM unnest(?::text[], ?::bigint[]) WITH ORDINALITY AS w(room_id, ts, n)
      CROSS JOIN LATERAL (
        SELECT id, content FROM chats
        WHERE room_id = w.room_id AND ts BETWEEN w.ts - 60000 AND w.ts + 60000
          AND is_verify = 0
        ORDER BY id LIMIT 450
      ) c
      ORDER BY w.n, c.id`;
    const params = hasHidden
      ? [batch.map((e) => e.room_id), batch.map((e) => e.ts), hiddenArr]
      : [batch.map((e) => e.room_id), batch.map((e) => e.ts)];
    const rows = await db.qAll(sql, ...params);
    for (const row of rows) samples[offset + Number(row.n) - 1].push(String(row.content ?? ''));
  }
  return samples;
}

function readTopKeywordFromMap(roomKeywordsMap, rid) {
  if (!(roomKeywordsMap instanceof Map)) return '';
  const list = roomKeywordsMap.get(rid);
  if (!Array.isArray(list) || !list.length) return '';
  const first = list[0];
  if (typeof first === 'string') return first;
  if (first && typeof first === 'object') {
    return String(first.word ?? first.text ?? '');
  }
  return '';
}

function minuteBucket(ts) {
  return Math.floor(Number(ts) / MINUTE_MS) * MINUTE_MS;
}

function distributeLiveSecondsByMinute(sessionRows, from, liveTo) {
  const intervalsByRoom = new Map();
  for (const r of sessionRows) {
    const rid = String(r.room_id);
    const s = Math.max(from, Number(r.start_ts) || 0);
    const e = Math.min(liveTo, Number(r.end_ts) || 0);
    if (!(e > s)) continue;
    let list = intervalsByRoom.get(rid);
    if (!list) { list = []; intervalsByRoom.set(rid, list); }
    list.push([s, e]);
  }
  const byKey = new Map();
  for (const [rid, rawList] of intervalsByRoom.entries()) {
    rawList.sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
    const merged = [];
    for (const seg of rawList) {
      if (!merged.length || seg[0] > merged[merged.length - 1][1]) {
        merged.push([seg[0], seg[1]]);
      } else if (seg[1] > merged[merged.length - 1][1]) {
        merged[merged.length - 1][1] = seg[1];
      }
    }
    for (const [s, e] of merged) {
      let b = minuteBucket(s);
      while (b < e) {
        const segStart = Math.max(s, b);
        const segEnd = Math.min(e, b + MINUTE_MS);
        if (segEnd > segStart) {
          const key = `${rid}\0${b}`;
          const prevMs = byKey.get(key) || 0;
          byKey.set(key, Math.min(MINUTE_MS, prevMs + (segEnd - segStart)));
        }
        b += MINUTE_MS;
      }
    }
  }
  const out = new Map();
  for (const [key, ms] of byKey.entries()) {
    const sec = Math.max(0, Math.min(60, Math.round(ms / 1000)));
    if (sec > 0) out.set(key, sec);
  }
  return out;
}

async function upsertRoomMinuteStatsBatch(tx, rows, mode = 'replace') {
  if (!rows.length) return 0;
  const sql = mode === 'delta'
    ? `INSERT INTO room_minute_stats (
         room_id, bucket_ts, chats, gifts, revenue_fen, spend_fen, exp_delta_fen, peak_online, live_seconds
       )
       SELECT t.room_id, t.bucket_ts, t.chats, t.gifts, t.revenue_fen, t.spend_fen, t.exp_delta_fen, t.peak_online, t.live_seconds
       FROM unnest(
         ?::text[], ?::bigint[], ?::integer[], ?::integer[],
         ?::bigint[], ?::bigint[], ?::bigint[], ?::integer[], ?::smallint[]
       ) AS t(room_id, bucket_ts, chats, gifts, revenue_fen, spend_fen, exp_delta_fen, peak_online, live_seconds)
       ON CONFLICT (room_id, bucket_ts) DO UPDATE SET
         chats = room_minute_stats.chats + EXCLUDED.chats,
         gifts = room_minute_stats.gifts + EXCLUDED.gifts,
         revenue_fen = room_minute_stats.revenue_fen + EXCLUDED.revenue_fen,
         spend_fen = room_minute_stats.spend_fen + EXCLUDED.spend_fen,
         exp_delta_fen = room_minute_stats.exp_delta_fen + EXCLUDED.exp_delta_fen,
         peak_online = GREATEST(room_minute_stats.peak_online, EXCLUDED.peak_online),
         live_seconds = GREATEST(room_minute_stats.live_seconds, EXCLUDED.live_seconds)`
    : `INSERT INTO room_minute_stats (
         room_id, bucket_ts, chats, gifts, revenue_fen, spend_fen, exp_delta_fen, peak_online, live_seconds
       )
       SELECT t.room_id, t.bucket_ts, t.chats, t.gifts, t.revenue_fen, t.spend_fen, t.exp_delta_fen, t.peak_online, t.live_seconds
       FROM unnest(
         ?::text[], ?::bigint[], ?::integer[], ?::integer[],
         ?::bigint[], ?::bigint[], ?::bigint[], ?::integer[], ?::smallint[]
       ) AS t(room_id, bucket_ts, chats, gifts, revenue_fen, spend_fen, exp_delta_fen, peak_online, live_seconds)
       ON CONFLICT (room_id, bucket_ts) DO UPDATE SET
         chats = EXCLUDED.chats,
         gifts = EXCLUDED.gifts,
         revenue_fen = EXCLUDED.revenue_fen,
         spend_fen = EXCLUDED.spend_fen,
         exp_delta_fen = EXCLUDED.exp_delta_fen,
         peak_online = EXCLUDED.peak_online,
         live_seconds = EXCLUDED.live_seconds`;

  for (let i = 0; i < rows.length; i += UNNEST_CHUNK_SIZE) {
    const chunk = rows.slice(i, i + UNNEST_CHUNK_SIZE);
    await tx.qRun(
      sql,
      chunk.map((r) => r.roomId),
      chunk.map((r) => r.bucketTs),
      chunk.map((r) => r.chats),
      chunk.map((r) => r.gifts),
      chunk.map((r) => r.revenueFen),
      chunk.map((r) => r.spendFen),
      chunk.map((r) => r.expDeltaFen),
      chunk.map((r) => r.peakOnline),
      chunk.map((r) => r.liveSeconds)
    );
  }
  return rows.length;
}

async function upsertDailyRoomUserStatsBatch(tx, rows, mode = 'replace') {
  if (!rows.length) return 0;
  const sql = mode === 'delta'
    ? `INSERT INTO daily_room_user_stats (
         day, room_id, uid, chats, gifts, spend_fen, output_fen, ticket_fen, prize_fen
       )
       SELECT t.day, t.room_id, t.uid, t.chats, t.gifts, t.spend_fen, t.output_fen, t.ticket_fen, t.prize_fen
       FROM unnest(
         ?::text[], ?::text[], ?::text[], ?::integer[], ?::integer[],
         ?::bigint[], ?::bigint[], ?::bigint[], ?::bigint[]
       ) AS t(day, room_id, uid, chats, gifts, spend_fen, output_fen, ticket_fen, prize_fen)
       ON CONFLICT (day, room_id, uid) DO UPDATE SET
         chats = daily_room_user_stats.chats + EXCLUDED.chats,
         gifts = daily_room_user_stats.gifts + EXCLUDED.gifts,
         spend_fen = daily_room_user_stats.spend_fen + EXCLUDED.spend_fen,
         output_fen = daily_room_user_stats.output_fen + EXCLUDED.output_fen,
         ticket_fen = daily_room_user_stats.ticket_fen + EXCLUDED.ticket_fen,
         prize_fen = daily_room_user_stats.prize_fen + EXCLUDED.prize_fen`
    : `INSERT INTO daily_room_user_stats (
         day, room_id, uid, chats, gifts, spend_fen, output_fen, ticket_fen, prize_fen
       )
       SELECT t.day, t.room_id, t.uid, t.chats, t.gifts, t.spend_fen, t.output_fen, t.ticket_fen, t.prize_fen
       FROM unnest(
         ?::text[], ?::text[], ?::text[], ?::integer[], ?::integer[],
         ?::bigint[], ?::bigint[], ?::bigint[], ?::bigint[]
       ) AS t(day, room_id, uid, chats, gifts, spend_fen, output_fen, ticket_fen, prize_fen)
       ON CONFLICT (day, room_id, uid) DO UPDATE SET
         chats = EXCLUDED.chats,
         gifts = EXCLUDED.gifts,
         spend_fen = EXCLUDED.spend_fen,
         output_fen = EXCLUDED.output_fen,
         ticket_fen = EXCLUDED.ticket_fen,
         prize_fen = EXCLUDED.prize_fen`;

  for (let i = 0; i < rows.length; i += UNNEST_CHUNK_SIZE) {
    const chunk = rows.slice(i, i + UNNEST_CHUNK_SIZE);
    await tx.qRun(
      sql,
      chunk.map((r) => r.day),
      chunk.map((r) => r.roomId),
      chunk.map((r) => r.uid),
      chunk.map((r) => r.chats),
      chunk.map((r) => r.gifts),
      chunk.map((r) => r.spendFen),
      chunk.map((r) => r.outputFen),
      chunk.map((r) => r.ticketFen),
      chunk.map((r) => r.prizeFen)
    );
  }
  return rows.length;
}

export async function rollupDay(db, dayStr, opts = {}) {
  const bounds = dayBoundsMs(dayStr);
  if (!bounds) return 0;
  const { start: from, end: to } = bounds;
  const now = Number(opts.nowMs) || Date.now();
  const liveTo = Math.min(to, now);
  const serial = opts.serial !== false;
  const hasKeywordsMap = opts.roomKeywordsMap instanceof Map;

  const rooms = (await db.qAll('SELECT room_id FROM rooms')).map((r) => String(r.room_id));
  if (!rooms.length) return 0;

  const giftHaloFrom = from - GIFT_HALO_MS;
  const giftHaloTo = to + GIFT_HALO_MS;

  const runAudience = () => roomAudience(db, from, to);
  const runPaidGifts = () => db.qAll(
    `SELECT id, ts, room_id, uid, item_id, item_name, count, amount_fen, pay_id
     FROM gifts WHERE ts >= ? AND ts < ? AND amount_fen > 0`,
    giftHaloFrom, giftHaloTo
  );
  const runPeaks = () => db.qAll(
    `SELECT room_id, MAX(online) AS p FROM online_samples WHERE ts >= ? AND ts < ? GROUP BY room_id`,
    from, to
  );
  const runLives = () => db.qAll(
    `SELECT room_id, SUM(GREATEST(0, LEAST(COALESCE(end_ts, ?), ?) - GREATEST(start_ts, ?))) AS sec
     FROM live_sessions
     WHERE start_ts < ? AND (end_ts IS NULL OR end_ts > ?)
     GROUP BY room_id`,
    liveTo, liveTo, from, liveTo, from
  );
  const runExp = () => computeExpRevenueMap(db, from, to);

  let audience;
  let paidGiftRows;
  let peakRows;
  let liveRows;
  let expMap;
  if (serial) {
    audience = await runAudience();
    paidGiftRows = await runPaidGifts();
    peakRows = await runPeaks();
    liveRows = await runLives();
    expMap = await runExp();
  } else {
    [audience, paidGiftRows, peakRows, liveRows, expMap] = await Promise.all([
      runAudience(),
      runPaidGifts(),
      runPeaks(),
      runLives(),
      runExp(),
    ]);
  }
  const { chatMap, giftMap, activeMap } = audience;

  const peakMap = new Map(peakRows.map((r) => [String(r.room_id), r]));
  const liveMap = new Map(liveRows.map((r) => [String(r.room_id), r]));

  // 10 秒跨午夜盲盒归因光晕：先在 [from - 10s, to + 10s) 上完成归因，再按 [from, to) 过滤回当日产出
  const attributed = attributeGiftsInWindow(paidGiftRows, from, to);
  const outputByRoom = new Map();
  const userOutByRoom = new Map();
  for (const a of attributed) {
    if (a.outputFen <= 0) continue;
    const rid = String(a.row.room_id);
    outputByRoom.set(rid, (outputByRoom.get(rid) || 0) + a.outputFen);
    const uid = String(a.row.uid || '').trim();
    if (uid) {
      let um = userOutByRoom.get(rid);
      if (!um) { um = new Map(); userOutByRoom.set(rid, um); }
      um.set(uid, (um.get(uid) || 0) + a.outputFen);
    }
  }
  for (const [rid, gf] of giftMap.entries()) {
    gf.fen = outputByRoom.get(rid) || 0;
  }

  // 所有热词查询与 JS 分词统计必须在 db.withTx 之外完成，禁止在写事务内持有长查询或 CPU 计算
  const preparedRows = [];
  for (const rid of rooms) {
    const ch = chatMap.get(rid);
    const gf = giftMap.get(rid);
    const ac = activeMap.get(rid);
    const pk = peakMap.get(rid);
    const lv = liveMap.get(rid);
    const ex = expMap.get(rid);
    const chatsCnt = Number(ch && ch.c) || 0;
    const giftCnt = Number(gf && gf.c) || 0;
    const liveSec = Math.max(0, Math.round((Number(lv && lv.sec) || 0) / 1000));
    const peakOn = Number(pk && pk.p) || 0;
    if (!chatsCnt && !giftCnt && !liveSec && !peakOn) continue;

    let topGifterUid = '';
    let topGifterFen = 0;
    const roomUsers = userOutByRoom.get(rid);
    if (roomUsers) {
      for (const [u, f] of roomUsers.entries()) {
        if (f > topGifterFen) { topGifterFen = f; topGifterUid = u; }
      }
    }

    let topKw = '';
    if (hasKeywordsMap) {
      topKw = readTopKeywordFromMap(opts.roomKeywordsMap, rid);
    } else if (chatsCnt > 0) {
      const msgs = (await db.qAll(
        `SELECT content FROM chats WHERE room_id = ? AND ts >= ? AND ts < ? AND is_verify = 0 ORDER BY ts DESC LIMIT 3000`,
        rid, from, to
      )).map((x) => x.content);
      const kws = extractTopKeywords(msgs, 1);
      topKw = kws.length ? kws[0].text : '';
    }

    preparedRows.push({
      rid,
      revenueFen: Number(gf && gf.fen) || 0,
      expRevenueFen: Number(ex && ex.expRevenueFen) || 0,
      chatsCnt,
      chatUsers: Number(ch && ch.u) || 0,
      giftUsers: Number(gf && gf.u) || 0,
      activeUsers: Number(ac && ac.u) || 0,
      giftCnt,
      peakOn,
      liveSec,
      topGifterUid,
      topGifterFen,
      topKw,
    });
  }

  if (!preparedRows.length) return 0;

  await persistExpFullStartMs(db);

  let written = 0;
  await db.withTx(async (tx) => {
    for (const row of preparedRows) {
      await tx.qRun(
        `INSERT INTO daily_room_stats(
           day, room_id, revenue_fen, exp_revenue_fen, chats, chat_users, gift_users, active_users,
           gift_count, peak_online, live_seconds, top_gifter_uid, top_gifter_fen, top_keyword, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(day, room_id) DO UPDATE SET
           revenue_fen = EXCLUDED.revenue_fen,
           exp_revenue_fen = EXCLUDED.exp_revenue_fen,
           chats = EXCLUDED.chats,
           chat_users = EXCLUDED.chat_users,
           gift_users = EXCLUDED.gift_users,
           active_users = EXCLUDED.active_users,
           gift_count = EXCLUDED.gift_count,
           peak_online = EXCLUDED.peak_online,
           live_seconds = EXCLUDED.live_seconds,
           top_gifter_uid = EXCLUDED.top_gifter_uid,
           top_gifter_fen = EXCLUDED.top_gifter_fen,
           top_keyword = EXCLUDED.top_keyword,
           updated_at = EXCLUDED.updated_at`,
        dayStr,
        row.rid,
        row.revenueFen,
        row.expRevenueFen,
        row.chatsCnt,
        row.chatUsers,
        row.giftUsers,
        row.activeUsers,
        row.giftCnt,
        row.peakOn,
        row.liveSec,
        row.topGifterUid,
        row.topGifterFen,
        row.topKw,
        now
      );
      written++;
    }
  });
  return written;
}

export async function rollupDayUsers(db, dayStr) {
  const bounds = dayBoundsMs(dayStr);
  if (!bounds) return 0;
  const { start: from, end: to } = bounds;

  // 严格串行读取，避免连接池峰值抢占
  const chatRows = await db.qAll(
    `SELECT room_id, uid, COUNT(*)::int AS chats
     FROM chats
     WHERE ts >= ? AND ts < ? AND is_verify = 0 AND uid IS NOT NULL AND uid <> ''
     GROUP BY room_id, uid`,
    from, to
  );
  const giftCountRows = await db.qAll(
    `SELECT room_id, uid, COUNT(*)::int AS gifts
     FROM gifts
     WHERE ts >= ? AND ts < ? AND uid IS NOT NULL AND uid <> ''
     GROUP BY room_id, uid`,
    from, to
  );
  const paidGiftRows = await db.qAll(
    `SELECT id, ts, room_id, uid, item_id, item_name, count, amount_fen, pay_id
     FROM gifts
     WHERE ts >= ? AND ts < ? AND amount_fen > 0`,
    from - GIFT_HALO_MS, to + GIFT_HALO_MS
  );

  const byKey = new Map();
  const ensure = (roomId, uid) => {
    const key = `${roomId}\0${uid}`;
    let entry = byKey.get(key);
    if (!entry) {
      entry = {
        day: dayStr,
        roomId,
        uid,
        chats: 0,
        gifts: 0,
        spendFen: 0,
        outputFen: 0,
        ticketFen: 0,
        prizeFen: 0,
      };
      byKey.set(key, entry);
    }
    return entry;
  };

  for (const r of chatRows) {
    const uid = String(r.uid || '').trim();
    if (!uid) continue;
    ensure(String(r.room_id), uid).chats += Number(r.chats) || 0;
  }
  for (const r of giftCountRows) {
    const uid = String(r.uid || '').trim();
    if (!uid) continue;
    ensure(String(r.room_id), uid).gifts += Number(r.gifts) || 0;
  }

  const attributed = attributeGiftsInWindow(paidGiftRows, from, to);
  for (const a of attributed) {
    const uid = String(a.row.uid || '').trim();
    if (!uid) continue;
    const entry = ensure(String(a.row.room_id), uid);
    entry.spendFen += a.spendFen;
    entry.outputFen += a.outputFen;
    if (a.kind === 'ticket') entry.ticketFen += a.spendFen;
    else if (a.kind === 'prize') entry.prizeFen += a.outputFen;
  }

  const merged = [...byKey.values()];
  await db.withTx(async (tx) => {
    await tx.qRun('DELETE FROM daily_room_user_stats WHERE day = ?', dayStr);
    await upsertDailyRoomUserStatsBatch(tx, merged, 'replace');
  });
  return merged.length;
}

const expMinuteLagSql = `/* exp-minute-lag */
  WITH win AS (
    SELECT room_id, ts, id, exp
    FROM exp_samples
    WHERE ts >= ? AND ts < ? AND exp > 0
  ),
  win_rooms AS (
    SELECT DISTINCT room_id FROM win
  ),
  anchors AS (
    SELECT a.room_id, a.ts, a.id, a.exp
    FROM win_rooms r
    CROSS JOIN LATERAL (
      SELECT room_id, ts, id, exp
      FROM exp_samples e
      WHERE e.room_id = r.room_id AND e.ts < ?
      ORDER BY e.ts DESC, e.id DESC
      LIMIT 1
    ) a
    WHERE a.exp > 0
  ),
  series AS (
    SELECT room_id, 0 AS ord, ts, id, exp FROM anchors
    UNION ALL
    SELECT room_id, 1 AS ord, ts, id, exp FROM win
  ),
  stepped AS (
    SELECT
      room_id,
      ord,
      ts,
      exp,
      LAG(exp) OVER (PARTITION BY room_id ORDER BY ord ASC, ts ASC, id ASC) AS prev_exp
    FROM series
  )
  SELECT
    room_id,
    (ts - (ts % 60000))::bigint AS bucket_ts,
    (COALESCE(SUM(CASE WHEN prev_exp IS NOT NULL AND exp > prev_exp THEN exp - prev_exp ELSE 0 END), 0) * 10)::bigint AS exp_delta_fen
  FROM stepped
  WHERE ord = 1
  GROUP BY room_id, (ts - (ts % 60000))
  HAVING SUM(CASE WHEN prev_exp IS NOT NULL AND exp > prev_exp THEN exp - prev_exp ELSE 0 END) > 0`;

export async function rollupDayMinuteStats(db, dayStr, opts = {}) {
  const bounds = dayBoundsMs(dayStr);
  if (!bounds) return 0;
  const { start: from, end: to } = bounds;
  const now = Number(opts.nowMs) || Date.now();
  const liveTo = Math.min(to, now);

  // 严格串行读取
  const chatRows = await db.qAll(
    `SELECT room_id, (ts - (ts % 60000))::bigint AS bucket_ts, COUNT(*)::int AS chats
     FROM chats
     WHERE ts >= ? AND ts < ? AND is_verify = 0
     GROUP BY room_id, (ts - (ts % 60000))`,
    from, to
  );
  const giftCountRows = await db.qAll(
    `SELECT room_id, (ts - (ts % 60000))::bigint AS bucket_ts, COUNT(*)::int AS gifts
     FROM gifts
     WHERE ts >= ? AND ts < ?
     GROUP BY room_id, (ts - (ts % 60000))`,
    from, to
  );
  const paidGiftRows = await db.qAll(
    `SELECT id, ts, room_id, uid, item_id, item_name, count, amount_fen, pay_id
     FROM gifts
     WHERE ts >= ? AND ts < ? AND amount_fen > 0`,
    from - GIFT_HALO_MS, to + GIFT_HALO_MS
  );
  const onlineRows = await db.qAll(
    `SELECT room_id, (ts - (ts % 60000))::bigint AS bucket_ts, MAX(online)::int AS peak_online
     FROM online_samples
     WHERE ts >= ? AND ts < ?
     GROUP BY room_id, (ts - (ts % 60000))`,
    from, to
  );
  const expRows = await db.qAll(expMinuteLagSql, from, to, from);
  const liveSessionRows = liveTo > from
    ? await db.qAll(
        `SELECT room_id, start_ts, COALESCE(end_ts, ?) AS end_ts
         FROM live_sessions
         WHERE start_ts < ? AND (end_ts IS NULL OR end_ts > ?)`,
        liveTo, liveTo, from
      )
    : [];

  const byKey = new Map();
  const ensure = (roomId, bucketTs) => {
    const key = `${roomId}\0${bucketTs}`;
    let entry = byKey.get(key);
    if (!entry) {
      entry = {
        roomId,
        bucketTs,
        chats: 0,
        gifts: 0,
        revenueFen: 0,
        spendFen: 0,
        expDeltaFen: 0,
        peakOnline: 0,
        liveSeconds: 0,
      };
      byKey.set(key, entry);
    }
    return entry;
  };

  for (const r of chatRows) {
    ensure(String(r.room_id), Number(r.bucket_ts)).chats += Number(r.chats) || 0;
  }
  for (const r of giftCountRows) {
    ensure(String(r.room_id), Number(r.bucket_ts)).gifts += Number(r.gifts) || 0;
  }
  const attributed = attributeGiftsInWindow(paidGiftRows, from, to);
  for (const a of attributed) {
    const t = Number(a.row.ts);
    const entry = ensure(String(a.row.room_id), minuteBucket(t));
    entry.revenueFen += a.outputFen;
    entry.spendFen += a.spendFen;
  }
  for (const r of onlineRows) {
    const entry = ensure(String(r.room_id), Number(r.bucket_ts));
    entry.peakOnline = Math.max(entry.peakOnline, Number(r.peak_online) || 0);
  }
  for (const r of expRows) {
    ensure(String(r.room_id), Number(r.bucket_ts)).expDeltaFen += Number(r.exp_delta_fen) || 0;
  }
  const liveByMinute = distributeLiveSecondsByMinute(liveSessionRows, from, liveTo);
  for (const [key, sec] of liveByMinute.entries()) {
    const sep = key.indexOf('\0');
    const rid = key.slice(0, sep);
    const b = Number(key.slice(sep + 1));
    ensure(rid, b).liveSeconds = sec;
  }

  const merged = [...byKey.values()];
  await db.withTx(async (tx) => {
    await tx.qRun('DELETE FROM room_minute_stats WHERE bucket_ts >= ? AND bucket_ts < ?', from, to);
    await upsertRoomMinuteStatsBatch(tx, merged, 'replace');
  });
  return merged.length;
}

export async function refreshSlidingWindowSnapshots(db, nowMs = Date.now()) {
  const todayStr = formatYmd(nowMs);
  const todayStart = dayBoundsMs(todayStr).start;

  const specs = [
    {
      key: 'overview:7d',
      from: todayStart - 6 * DAY_MS,
      to: nowMs,
      fromDay: formatYmd(todayStart - 6 * DAY_MS),
      toDay: todayStr,
    },
    {
      key: 'overview:30d',
      from: todayStart - 29 * DAY_MS,
      to: nowMs,
      fromDay: formatYmd(todayStart - 29 * DAY_MS),
      toDay: todayStr,
    },
    {
      key: 'overview:7d:prev',
      from: todayStart - 13 * DAY_MS,
      to: todayStart - 6 * DAY_MS,
      fromDay: formatYmd(todayStart - 13 * DAY_MS),
      toDay: formatYmd(todayStart - 7 * DAY_MS),
    },
    {
      key: 'overview:30d:prev',
      from: todayStart - 59 * DAY_MS,
      to: todayStart - 29 * DAY_MS,
      fromDay: formatYmd(todayStart - 59 * DAY_MS),
      toDay: formatYmd(todayStart - 30 * DAY_MS),
    },
  ];

  const snapshots = {};
  for (const spec of specs) {
    const globalRow = await db.qGet(
      `SELECT
         COUNT(DISTINCT uid)::int AS active_users,
         COUNT(DISTINCT uid) FILTER (WHERE chats > 0)::int AS active_chatters,
         COUNT(DISTINCT uid) FILTER (WHERE gifts > 0)::int AS active_gifters
       FROM daily_room_user_stats
       WHERE day >= ? AND day <= ?`,
      spec.fromDay, spec.toDay
    );
    const roomUserRows = await db.qAll(
      `SELECT
         room_id,
         COUNT(DISTINCT uid)::int AS active_users,
         COUNT(DISTINCT uid) FILTER (WHERE chats > 0)::int AS chat_users,
         COUNT(DISTINCT uid) FILTER (WHERE gifts > 0)::int AS gift_users,
         COALESCE(SUM(chats), 0)::bigint AS user_chats,
         COALESCE(SUM(gifts), 0)::bigint AS user_gifts,
         COALESCE(SUM(spend_fen), 0)::bigint AS spend_fen,
         COALESCE(SUM(output_fen), 0)::bigint AS output_fen,
         COALESCE(SUM(ticket_fen), 0)::bigint AS ticket_fen,
         COALESCE(SUM(prize_fen), 0)::bigint AS prize_fen
       FROM daily_room_user_stats
       WHERE day >= ? AND day <= ?
       GROUP BY room_id`,
      spec.fromDay, spec.toDay
    );
    const roomDailyRows = await db.qAll(
      `SELECT
         room_id,
         COALESCE(SUM(revenue_fen), 0)::bigint AS revenue_fen,
         COALESCE(SUM(exp_revenue_fen), 0)::bigint AS exp_revenue_fen,
         COALESCE(SUM(chats), 0)::bigint AS chats,
         COALESCE(SUM(gift_count), 0)::bigint AS gift_count,
         COALESCE(MAX(peak_online), 0)::bigint AS peak_online,
         COALESCE(SUM(live_seconds), 0)::bigint AS live_seconds,
         COUNT(*) FILTER (WHERE exp_revenue_fen > 0)::int AS exp_days
       FROM daily_room_stats
       WHERE day >= ? AND day <= ?
       GROUP BY room_id`,
      spec.fromDay, spec.toDay
    );

    const userMap = new Map(roomUserRows.map((r) => [String(r.room_id), r]));
    const dailyMap = new Map(roomDailyRows.map((r) => [String(r.room_id), r]));
    const roomIds = [...new Set([...userMap.keys(), ...dailyMap.keys()])].sort();

    const rooms = roomIds.map((rid) => {
      const u = userMap.get(rid);
      const d = dailyMap.get(rid);
      return {
        room_id: rid,
        revenue_fen: d ? (Number(d.revenue_fen) || 0) : (Number(u && u.output_fen) || 0),
        exp_revenue_fen: Number(d && d.exp_revenue_fen) || 0,
        has_exp: (Number(d && d.exp_days) || 0) > 0,
        chats: d ? (Number(d.chats) || 0) : (Number(u && u.user_chats) || 0),
        chat_users: Number(u && u.chat_users) || 0,
        gift_users: Number(u && u.gift_users) || 0,
        active_users: Number(u && u.active_users) || 0,
        gift_count: d ? (Number(d.gift_count) || 0) : (Number(u && u.user_gifts) || 0),
        peak_online: Number(d && d.peak_online) || 0,
        live_seconds: Number(d && d.live_seconds) || 0,
        spend_fen: Number(u && u.spend_fen) || 0,
        output_fen: Number(u && u.output_fen) || 0,
        ticket_fen: Number(u && u.ticket_fen) || 0,
        prize_fen: Number(u && u.prize_fen) || 0,
      };
    });

    snapshots[spec.key] = {
      window_key: spec.key,
      from: spec.from,
      to: spec.to,
      from_day: spec.fromDay,
      to_day: spec.toDay,
      active_users: Number(globalRow && globalRow.active_users) || 0,
      active_chatters: Number(globalRow && globalRow.active_chatters) || 0,
      active_gifters: Number(globalRow && globalRow.active_gifters) || 0,
      rooms,
      generated_at: nowMs,
    };
  }

  await db.withTx(async (tx) => {
    for (const spec of specs) {
      await tx.qRun(
        `INSERT INTO sliding_window_snapshots (window_key, as_of_ts, payload_json, updated_at)
         VALUES (?, ?, ?::jsonb, ?)
         ON CONFLICT (window_key) DO UPDATE SET
           as_of_ts = EXCLUDED.as_of_ts,
           payload_json = EXCLUDED.payload_json,
           updated_at = EXCLUDED.updated_at`,
        spec.key,
        nowMs,
        JSON.stringify(snapshots[spec.key]),
        nowMs
      );
    }
  });

  return snapshots;
}

export async function getWatermark(db, name) {
  const row = await db.qGet(
    'SELECT name, last_id, last_ts, value_text, updated_at FROM rollup_watermarks WHERE name = ?',
    String(name)
  );
  if (!row) return null;
  return {
    name: String(row.name),
    lastId: Number(row.last_id) || 0,
    lastTs: Number(row.last_ts) || 0,
    valueText: String(row.value_text || ''),
    updatedAt: Number(row.updated_at) || 0,
  };
}

export async function setWatermark(db, name, { lastId = 0, lastTs = 0, valueText = '' } = {}) {
  const now = Date.now();
  const cleanId = Math.trunc(Number(lastId) || 0);
  const cleanTs = Math.trunc(Number(lastTs) || 0);
  const cleanText = String(valueText ?? '');
  await db.qRun(
    `INSERT INTO rollup_watermarks (name, last_id, last_ts, value_text, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (name) DO UPDATE SET
       last_id = EXCLUDED.last_id,
       last_ts = EXCLUDED.last_ts,
       value_text = EXCLUDED.value_text,
       updated_at = EXCLUDED.updated_at`,
    String(name),
    cleanId,
    cleanTs,
    cleanText,
    now
  );
  return {
    name: String(name),
    lastId: cleanId,
    lastTs: cleanTs,
    valueText: cleanText,
    updatedAt: now,
  };
}

async function resolveInitialWatermarkId(db, tableName, todayStart) {
  let row = null;
  if (tableName === 'chats') {
    row = await db.qGet(
      'SELECT id, ts FROM chats WHERE ts < ? AND is_verify = 0 ORDER BY ts DESC, id DESC LIMIT 1',
      todayStart
    );
  } else if (tableName === 'gifts') {
    row = await db.qGet(
      'SELECT id, ts FROM gifts WHERE ts < ? ORDER BY ts DESC, id DESC LIMIT 1',
      todayStart
    );
  } else if (tableName === 'online_samples') {
    row = await db.qGet(
      'SELECT id, ts FROM online_samples WHERE ts < ? ORDER BY ts DESC, id DESC LIMIT 1',
      todayStart
    );
  } else if (tableName === 'exp_samples') {
    row = await db.qGet(
      'SELECT id, ts FROM exp_samples WHERE ts < ? ORDER BY ts DESC, id DESC LIMIT 1',
      todayStart
    );
  }
  return {
    lastId: Number(row && row.id) || 0,
    lastTs: Number(row && row.ts) || 0,
  };
}

async function refreshDailyRoomStatsFromRollups(db, dayStr, nowMs, roomKeywordsMap) {
  const bounds = dayBoundsMs(dayStr);
  if (!bounds) return 0;
  const { start: from, end: to } = bounds;
  const liveTo = Math.min(to, nowMs);
  const hasKeywordsMap = roomKeywordsMap instanceof Map;

  const rooms = (await db.qAll('SELECT room_id FROM rooms')).map((r) => String(r.room_id));
  if (!rooms.length) return 0;

  const minuteRows = await db.qAll(
    `SELECT
       room_id,
       COALESCE(SUM(chats), 0)::bigint AS chats,
       COALESCE(SUM(gifts), 0)::bigint AS gift_count,
       COALESCE(SUM(revenue_fen), 0)::bigint AS revenue_fen,
       COALESCE(SUM(exp_delta_fen), 0)::bigint AS exp_revenue_fen,
       COALESCE(MAX(peak_online), 0)::bigint AS peak_online
     FROM room_minute_stats
     WHERE bucket_ts >= ? AND bucket_ts < ?
     GROUP BY room_id`,
    from, to
  );
  const userAggRows = await db.qAll(
    `SELECT
       room_id,
       COUNT(*) FILTER (WHERE chats > 0)::bigint AS chat_users,
       COUNT(*) FILTER (WHERE gifts > 0)::bigint AS gift_users,
       COUNT(*)::bigint AS active_users
     FROM daily_room_user_stats
     WHERE day = ?
     GROUP BY room_id`,
    dayStr
  );
  const topGifterRows = await db.qAll(
    `SELECT DISTINCT ON (room_id) room_id, uid, output_fen
     FROM daily_room_user_stats
     WHERE day = ? AND output_fen > 0
     ORDER BY room_id, output_fen DESC, uid ASC`,
    dayStr
  );
  const liveSessionRows = liveTo > from
    ? await db.qAll(
        `SELECT room_id, start_ts, COALESCE(end_ts, ?) AS end_ts
         FROM live_sessions
         WHERE start_ts < ? AND (end_ts IS NULL OR end_ts > ?)`,
        liveTo, liveTo, from
      )
    : [];

  const liveByMinute = distributeLiveSecondsByMinute(liveSessionRows, from, liveTo);
  const liveSecByRoom = new Map();
  const liveMinuteUpdates = [];
  for (const [key, sec] of liveByMinute.entries()) {
    const sep = key.indexOf('\0');
    const rid = key.slice(0, sep);
    const b = Number(key.slice(sep + 1));
    liveSecByRoom.set(rid, (liveSecByRoom.get(rid) || 0) + sec);
    liveMinuteUpdates.push({
      roomId: rid,
      bucketTs: b,
      chats: 0,
      gifts: 0,
      revenueFen: 0,
      spendFen: 0,
      expDeltaFen: 0,
      peakOnline: 0,
      liveSeconds: sec,
    });
  }

  const minuteMap = new Map(minuteRows.map((r) => [String(r.room_id), r]));
  const userMap = new Map(userAggRows.map((r) => [String(r.room_id), r]));
  const topGifterMap = new Map(topGifterRows.map((r) => [String(r.room_id), r]));

  const upserts = [];
  for (const rid of rooms) {
    const m = minuteMap.get(rid);
    const u = userMap.get(rid);
    const tg = topGifterMap.get(rid);
    const chatsCnt = Number(m && m.chats) || 0;
    const giftCnt = Number(m && m.gift_count) || 0;
    const peakOn = Number(m && m.peak_online) || 0;
    const liveSec = Number(liveSecByRoom.get(rid)) || 0;
    if (!chatsCnt && !giftCnt && !liveSec && !peakOn) continue;
    upserts.push({
      rid,
      revenueFen: Number(m && m.revenue_fen) || 0,
      expRevenueFen: Number(m && m.exp_revenue_fen) || 0,
      chatsCnt,
      chatUsers: Number(u && u.chat_users) || 0,
      giftUsers: Number(u && u.gift_users) || 0,
      activeUsers: Number(u && u.active_users) || 0,
      giftCnt,
      peakOn,
      liveSec,
      topGifterUid: tg ? String(tg.uid || '') : '',
      topGifterFen: tg ? (Number(tg.output_fen) || 0) : 0,
      topKw: hasKeywordsMap ? readTopKeywordFromMap(roomKeywordsMap, rid) : null,
    });
  }

  if (!upserts.length && !liveMinuteUpdates.length) return 0;

  await db.withTx(async (tx) => {
    if (liveMinuteUpdates.length) {
      await upsertRoomMinuteStatsBatch(tx, liveMinuteUpdates, 'delta');
    }
    for (const row of upserts) {
      if (row.topKw !== null) {
        await tx.qRun(
          `INSERT INTO daily_room_stats(
             day, room_id, revenue_fen, exp_revenue_fen, chats, chat_users, gift_users, active_users,
             gift_count, peak_online, live_seconds, top_gifter_uid, top_gifter_fen, top_keyword, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(day, room_id) DO UPDATE SET
             revenue_fen = EXCLUDED.revenue_fen,
             exp_revenue_fen = EXCLUDED.exp_revenue_fen,
             chats = EXCLUDED.chats,
             chat_users = EXCLUDED.chat_users,
             gift_users = EXCLUDED.gift_users,
             active_users = EXCLUDED.active_users,
             gift_count = EXCLUDED.gift_count,
             peak_online = EXCLUDED.peak_online,
             live_seconds = EXCLUDED.live_seconds,
             top_gifter_uid = EXCLUDED.top_gifter_uid,
             top_gifter_fen = EXCLUDED.top_gifter_fen,
             top_keyword = EXCLUDED.top_keyword,
             updated_at = EXCLUDED.updated_at`,
          dayStr, row.rid, row.revenueFen, row.expRevenueFen, row.chatsCnt,
          row.chatUsers, row.giftUsers, row.activeUsers, row.giftCnt,
          row.peakOn, row.liveSec, row.topGifterUid, row.topGifterFen, row.topKw, nowMs
        );
      } else {
        await tx.qRun(
          `INSERT INTO daily_room_stats(
             day, room_id, revenue_fen, exp_revenue_fen, chats, chat_users, gift_users, active_users,
             gift_count, peak_online, live_seconds, top_gifter_uid, top_gifter_fen, top_keyword, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?)
           ON CONFLICT(day, room_id) DO UPDATE SET
             revenue_fen = EXCLUDED.revenue_fen,
             exp_revenue_fen = EXCLUDED.exp_revenue_fen,
             chats = EXCLUDED.chats,
             chat_users = EXCLUDED.chat_users,
             gift_users = EXCLUDED.gift_users,
             active_users = EXCLUDED.active_users,
             gift_count = EXCLUDED.gift_count,
             peak_online = EXCLUDED.peak_online,
             live_seconds = EXCLUDED.live_seconds,
             top_gifter_uid = EXCLUDED.top_gifter_uid,
             top_gifter_fen = EXCLUDED.top_gifter_fen,
             updated_at = EXCLUDED.updated_at`,
          dayStr, row.rid, row.revenueFen, row.expRevenueFen, row.chatsCnt,
          row.chatUsers, row.giftUsers, row.activeUsers, row.giftCnt,
          row.peakOn, row.liveSec, row.topGifterUid, row.topGifterFen, nowMs
        );
      }
    }
  });
  return upserts.length;
}

export async function rollupIncrementalTick(db, opts = {}) {
  const nowMs = Number(opts.nowMs) || Date.now();
  const batchLimit = Math.max(100, Math.min(50000, Number(opts.batchLimit) || 10000));
  const snapshotIntervalMs = Number.isFinite(opts.snapshotIntervalMs)
    ? Math.max(0, Number(opts.snapshotIntervalMs))
    : DEFAULT_SNAPSHOT_INTERVAL_MS;
  const roomKeywordsMap = opts.roomKeywordsMap instanceof Map ? opts.roomKeywordsMap : null;
  const reconcileMinutes = Boolean(opts.reconcileMinutes);

  const todayStr = formatYmd(nowMs);
  const todayStart = dayBoundsMs(todayStr).start;
  const affectedDays = new Set([todayStr]);

  let chatsProcessed = 0;
  let giftsProcessed = 0;
  let onlineProcessed = 0;
  let expProcessed = 0;

  // 1. 增量推进 chats 水位线（严格 1 条串行连接，禁止 Promise.all 并发打满连接池）
  let chatWm = await getWatermark(db, 'inc_chats');
  if (!chatWm) {
    const init = await resolveInitialWatermarkId(db, 'chats', todayStart);
    chatWm = await setWatermark(db, 'inc_chats', { lastId: init.lastId, lastTs: init.lastTs, valueText: todayStr });
  }
  const newChats = await db.qAll(
    `SELECT id, room_id, ts, uid, is_verify
     FROM chats
     WHERE id > ?
     ORDER BY id ASC
     LIMIT ?`,
    chatWm.lastId, batchLimit
  );
  if (newChats.length) {
    const minuteMap = new Map();
    const userMap = new Map();
    let maxId = chatWm.lastId;
    let maxTs = chatWm.lastTs;
    for (const r of newChats) {
      const id = Number(r.id) || 0;
      const ts = Number(r.ts) || 0;
      if (id > maxId) maxId = id;
      if (ts > maxTs) maxTs = ts;
      if (Number(r.is_verify) !== 0) continue;
      const rid = String(r.room_id);
      const b = minuteBucket(ts);
      const mk = `${rid}\0${b}`;
      let m = minuteMap.get(mk);
      if (!m) {
        m = { roomId: rid, bucketTs: b, chats: 0, gifts: 0, revenueFen: 0, spendFen: 0, expDeltaFen: 0, peakOnline: 0, liveSeconds: 0 };
        minuteMap.set(mk, m);
      }
      m.chats += 1;

      const day = formatYmd(ts);
      affectedDays.add(day);
      const uid = String(r.uid || '').trim();
      if (uid) {
        const uk = `${day}\0${rid}\0${uid}`;
        let u = userMap.get(uk);
        if (!u) {
          u = { day, roomId: rid, uid, chats: 0, gifts: 0, spendFen: 0, outputFen: 0, ticketFen: 0, prizeFen: 0 };
          userMap.set(uk, u);
        }
        u.chats += 1;
      }
    }
    await db.withTx(async (tx) => {
      if (!reconcileMinutes) await upsertRoomMinuteStatsBatch(tx, [...minuteMap.values()], 'delta');
      await upsertDailyRoomUserStatsBatch(tx, [...userMap.values()], 'delta');
      await setWatermark(tx, 'inc_chats', { lastId: maxId, lastTs: maxTs, valueText: todayStr });
    });
    chatsProcessed = newChats.length;
  }

  // 2. 增量推进 gifts 水位线（携带前置 10s 光晕上下文以精确归因盲盒）
  let giftWm = await getWatermark(db, 'inc_gifts');
  if (!giftWm) {
    const init = await resolveInitialWatermarkId(db, 'gifts', todayStart);
    giftWm = await setWatermark(db, 'inc_gifts', { lastId: init.lastId, lastTs: init.lastTs, valueText: todayStr });
  }
  const newGifts = await db.qAll(
    `SELECT id, ts, room_id, uid, item_id, item_name, count, amount_fen, pay_id
     FROM gifts
     WHERE id > ?
     ORDER BY id ASC
     LIMIT ?`,
    giftWm.lastId, batchLimit
  );
  if (newGifts.length) {
    const minuteMap = new Map();
    const userMap = new Map();
    const ensureMin = (rid, b) => {
      const mk = `${rid}\0${b}`;
      let m = minuteMap.get(mk);
      if (!m) {
        m = { roomId: rid, bucketTs: b, chats: 0, gifts: 0, revenueFen: 0, spendFen: 0, expDeltaFen: 0, peakOnline: 0, liveSeconds: 0 };
        minuteMap.set(mk, m);
      }
      return m;
    };
    const ensureUsr = (day, rid, uid) => {
      const uk = `${day}\0${rid}\0${uid}`;
      let u = userMap.get(uk);
      if (!u) {
        u = { day, roomId: rid, uid, chats: 0, gifts: 0, spendFen: 0, outputFen: 0, ticketFen: 0, prizeFen: 0 };
        userMap.set(uk, u);
      }
      return u;
    };

    let maxId = giftWm.lastId;
    let maxTs = giftWm.lastTs;
    let minPaidTs = Infinity;
    const newPaidRows = [];
    const newPaidIds = new Set();

    for (const r of newGifts) {
      const id = Number(r.id) || 0;
      const ts = Number(r.ts) || 0;
      if (id > maxId) maxId = id;
      if (ts > maxTs) maxTs = ts;
      const rid = String(r.room_id);
      const b = minuteBucket(ts);
      ensureMin(rid, b).gifts += 1;

      const day = formatYmd(ts);
      affectedDays.add(day);
      const uid = String(r.uid || '').trim();
      if (uid) {
        ensureUsr(day, rid, uid).gifts += 1;
      }
      if ((Number(r.amount_fen) || 0) > 0) {
        if (ts < minPaidTs) minPaidTs = ts;
        newPaidRows.push(r);
        newPaidIds.add(id);
      }
    }

    if (newPaidRows.length) {
      const haloRows = giftWm.lastId > 0
        ? await db.qAll(
            `SELECT id, ts, room_id, uid, item_id, item_name, count, amount_fen, pay_id
             FROM gifts
             WHERE ts >= ? AND ts <= ? AND id <= ? AND amount_fen > 0`,
            minPaidTs - GIFT_HALO_MS, minPaidTs, giftWm.lastId
          )
        : [];
      const attributed = attributeGifts(haloRows.length ? haloRows.concat(newPaidRows) : newPaidRows);
      for (const a of attributed) {
        const id = Number(a.row.id) || 0;
        if (!newPaidIds.has(id)) continue;
        const ts = Number(a.row.ts) || 0;
        const rid = String(a.row.room_id);
        const m = ensureMin(rid, minuteBucket(ts));
        m.revenueFen += a.outputFen;
        m.spendFen += a.spendFen;

        const uid = String(a.row.uid || '').trim();
        if (uid) {
          const u = ensureUsr(formatYmd(ts), rid, uid);
          u.spendFen += a.spendFen;
          u.outputFen += a.outputFen;
          if (a.kind === 'ticket') u.ticketFen += a.spendFen;
          else if (a.kind === 'prize') u.prizeFen += a.outputFen;
        }
      }
    }

    await db.withTx(async (tx) => {
      if (!reconcileMinutes) await upsertRoomMinuteStatsBatch(tx, [...minuteMap.values()], 'delta');
      await upsertDailyRoomUserStatsBatch(tx, [...userMap.values()], 'delta');
      await setWatermark(tx, 'inc_gifts', { lastId: maxId, lastTs: maxTs, valueText: todayStr });
    });
    giftsProcessed = newGifts.length;
  }

  // 3. 增量推进 online_samples 水位线
  let onlineWm = await getWatermark(db, 'inc_online_samples');
  if (!onlineWm) {
    const init = await resolveInitialWatermarkId(db, 'online_samples', todayStart);
    onlineWm = await setWatermark(db, 'inc_online_samples', { lastId: init.lastId, lastTs: init.lastTs, valueText: todayStr });
  }
  const newOnline = await db.qAll(
    `SELECT id, room_id, ts, online
     FROM online_samples
     WHERE id > ?
     ORDER BY id ASC
     LIMIT ?`,
    onlineWm.lastId, batchLimit
  );
  if (newOnline.length) {
    const minuteMap = new Map();
    let maxId = onlineWm.lastId;
    let maxTs = onlineWm.lastTs;
    for (const r of newOnline) {
      const id = Number(r.id) || 0;
      const ts = Number(r.ts) || 0;
      if (id > maxId) maxId = id;
      if (ts > maxTs) maxTs = ts;
      const rid = String(r.room_id);
      const b = minuteBucket(ts);
      affectedDays.add(formatYmd(ts));
      const mk = `${rid}\0${b}`;
      let m = minuteMap.get(mk);
      if (!m) {
        m = { roomId: rid, bucketTs: b, chats: 0, gifts: 0, revenueFen: 0, spendFen: 0, expDeltaFen: 0, peakOnline: 0, liveSeconds: 0 };
        minuteMap.set(mk, m);
      }
      m.peakOnline = Math.max(m.peakOnline, Number(r.online) || 0);
    }
    await db.withTx(async (tx) => {
      if (!reconcileMinutes) await upsertRoomMinuteStatsBatch(tx, [...minuteMap.values()], 'delta');
      await setWatermark(tx, 'inc_online_samples', { lastId: maxId, lastTs: maxTs, valueText: todayStr });
    });
    onlineProcessed = newOnline.length;
  }

  // 4. 增量推进 exp_samples 水位线（按房查单条前序锚点，计算正单调经验增量）
  let expWm = await getWatermark(db, 'inc_exp_samples');
  if (!expWm) {
    const init = await resolveInitialWatermarkId(db, 'exp_samples', todayStart);
    expWm = await setWatermark(db, 'inc_exp_samples', { lastId: init.lastId, lastTs: init.lastTs, valueText: todayStr });
  }
  const newExp = await db.qAll(
    `SELECT id, room_id, ts, exp
     FROM exp_samples
     WHERE id > ?
     ORDER BY id ASC
     LIMIT ?`,
    expWm.lastId, batchLimit
  );
  if (newExp.length) {
    let maxId = expWm.lastId;
    let maxTs = expWm.lastTs;
    const byRoom = new Map();
    for (const r of newExp) {
      const id = Number(r.id) || 0;
      const ts = Number(r.ts) || 0;
      if (id > maxId) maxId = id;
      if (ts > maxTs) maxTs = ts;
      affectedDays.add(formatYmd(ts));
      const rid = String(r.room_id);
      let list = byRoom.get(rid);
      if (!list) { list = []; byRoom.set(rid, list); }
      list.push({ id, ts, exp: Number(r.exp) || 0 });
    }

    const minuteMap = new Map();
    for (const [rid, list] of byRoom.entries()) {
      list.sort((a, b) => (a.ts - b.ts) || (a.id - b.id));
      const first = list[0];
      const firstDayStart = dayBoundsMs(formatYmd(first.ts)).start;
      const anchor = await db.qGet(
        `SELECT exp FROM exp_samples
         WHERE room_id = ? AND (
           (ts >= ? AND (ts < ? OR (ts = ? AND id < ?)) AND exp > 0)
           OR ts < ?
         )
         ORDER BY ts DESC, id DESC
         LIMIT 1`,
        rid, firstDayStart, first.ts, first.ts, first.id, firstDayStart
      );
      const anchorExp = Number(anchor && anchor.exp) || 0;
      let prev = anchorExp > 0 ? anchorExp : null;
      for (const cur of list) {
        if (!(cur.exp > 0)) continue;
        if (prev != null && cur.exp > prev) {
          const deltaFen = (cur.exp - prev) * 10;
          const b = minuteBucket(cur.ts);
          const mk = `${rid}\0${b}`;
          let m = minuteMap.get(mk);
          if (!m) {
            m = { roomId: rid, bucketTs: b, chats: 0, gifts: 0, revenueFen: 0, spendFen: 0, expDeltaFen: 0, peakOnline: 0, liveSeconds: 0 };
            minuteMap.set(mk, m);
          }
          m.expDeltaFen += deltaFen;
        }
        prev = cur.exp;
      }
    }

    await db.withTx(async (tx) => {
      if (!reconcileMinutes) await upsertRoomMinuteStatsBatch(tx, [...minuteMap.values()], 'delta');
      await setWatermark(tx, 'inc_exp_samples', { lastId: maxId, lastTs: maxTs, valueText: todayStr });
    });
    expProcessed = newExp.length;
  }

  // 5. 由 room_minute_stats + daily_room_user_stats 刷写今日（及受影响日）daily_room_stats
  const hasNewData = chatsProcessed > 0 || giftsProcessed > 0 || onlineProcessed > 0 || expProcessed > 0;
  let roomsUpdated = 0;
  for (const day of [...affectedDays].sort()) {
    if (reconcileMinutes && hasNewData) {
      await rollupDayMinuteStats(db, day);
    }
    roomsUpdated += await refreshDailyRoomStatsFromRollups(
      db,
      day,
      nowMs,
      day === todayStr ? roomKeywordsMap : null
    );
  }

  // 6. 每 5 分钟刷新一次 7d / 30d 滑动窗口快照
  let snapshotsRefreshed = false;
  const snapWm = await getWatermark(db, 'sliding_snapshots');
  if (opts.forceRefreshSnapshots || !snapWm || (nowMs - snapWm.lastTs) >= snapshotIntervalMs) {
    await refreshSlidingWindowSnapshots(db, nowMs);
    await setWatermark(db, 'sliding_snapshots', { lastId: 0, lastTs: nowMs, valueText: todayStr });
    snapshotsRefreshed = true;
  }

  return {
    day: todayStr,
    chatsProcessed,
    giftsProcessed,
    onlineProcessed,
    expProcessed,
    roomsUpdated,
    snapshotsRefreshed,
  };
}
