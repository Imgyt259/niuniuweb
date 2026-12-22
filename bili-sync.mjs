// B站定点 UP 主白名单切片采集引擎（WBI 签名 + 专属/全员双模式分发 + 单视频元数据补全）
// 彻底停用全站关键词盲搜；所有外调仅访问固定 api.bilibili.com 路径并强制超时、manual redirect、有界读取。
import crypto from 'node:crypto';

export const BILI_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
export const BILI_ALLOWED_HOSTS = new Set([
  'i0.hdslb.com',
  'i1.hdslb.com',
  'i2.hdslb.com',
  'archive.biliimg.com',
  's1.hdslb.com',
  's2.hdslb.com',
]);

export const BILI_VOD_RE = /直播回放|全程录播|弹幕版\]|\[202\d-\d{2}-\d{2}/i;

// 仅用于「全员/多主播切片号」在可信白名单 UP 主投稿范围内按标题/简介归属主播
export const BILI_STAR_DISPATCH_RULES = {
  liaoliao:   { match: /(?<![不完死得算疯哭笑跑走])了了|i了/i },
  liyuxuan:   { match: /鲤鱼炫|炫姐|电饭煲/i },
  qiaoqiao:   { match: /乔乔|乔大王|ihu/i },
  huashengmi: { match: /花生米|米崽/i },
  xiaowei:    { match: /小唯|唯唯|豆奶/i },
  bangbang:   { match: /邦邦|i邦/i },
  kevin:      { match: /凯文|扎啤哥|扎啤帮/i, badRe: /aj\s*凯文|扎啤圣诞帽/i },
  xiaoshuang: { match: /小爽|爽儿/i },
};

export const BILI_DISPATCH_SLUGS = Object.keys(BILI_STAR_DISPATCH_RULES);

const WBI_MIXIN_KEY_ENC_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35,
  27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13,
  37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4,
  22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52,
];

export function stripBiliHtml(str) {
  return String(str || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseBiliDurSec(durStr) {
  if (typeof durStr === 'number' && Number.isFinite(durStr)) return Math.max(0, Math.trunc(durStr));
  const raw = String(durStr || '').trim();
  if (/^\d+$/.test(raw)) return parseInt(raw, 10) || 0;
  const parts = raw.split(':').map((x) => parseInt(x, 10) || 0);
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

export function fmtBiliDur(durStr) {
  const sec = parseBiliDurSec(durStr);
  if (!sec) return String(durStr || '').trim();
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function normalizeBiliCover(rawPic) {
  let u = String(rawPic || '').trim();
  if (!u) return '';
  if (u.startsWith('//')) u = 'https:' + u;
  if (u.startsWith('http://')) u = 'https://' + u.slice(7);
  try {
    const parsed = new URL(u);
    if (!BILI_ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) return '';
    return '/api/bili-cover?url=' + encodeURIComponent(parsed.toString());
  } catch {
    return '';
  }
}

// 纯字符串从白名单 bilibili.com URL 提取标准 BV 号（严禁跟随任意短链重定向，防 SSRF）
export function extractBvidFromUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    const host = u.hostname.toLowerCase();
    if (host !== 'bilibili.com' && !host.endsWith('.bilibili.com')) return '';
    const m = u.pathname.match(/\/video\/(BV[0-9A-Za-z]{10})(?:\/|$)/i)
      || u.search.match(/[?&]bvid=(BV[0-9A-Za-z]{10})(?:&|$)/i);
    return m ? ('BV' + m[1].slice(2)) : '';
  } catch {
    return '';
  }
}

export function parseUpInput(rawInput) {
  const s = String(rawInput || '').trim();
  if (!s) return { kind: 'empty', value: '' };
  if (/^\d{1,16}$/.test(s)) return { kind: 'mid', value: s };
  const spaceMatch = s.match(/(?:https?:\/\/)?(?:space|m)\.bilibili\.com\/(\d{1,16})(?:[/?#]|$)/i)
    || s.match(/(?:https?:\/\/)?(?:www\.)?bilibili\.com\/space\/(\d{1,16})(?:[/?#]|$)/i);
  if (spaceMatch) return { kind: 'mid', value: spaceMatch[1] };
  return { kind: 'name', value: s.slice(0, 40) };
}

export function getWbiMixinKey(orig) {
  const src = String(orig || '');
  let out = '';
  for (const idx of WBI_MIXIN_KEY_ENC_TAB) {
    if (idx < src.length) out += src[idx];
  }
  return out.slice(0, 32);
}

export function extractWbiKeyFromUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  const tail = s.slice(s.lastIndexOf('/') + 1);
  const dot = tail.indexOf('.');
  return dot > 0 ? tail.slice(0, dot) : tail;
}

export function signWbiParams(params, imgKey, subKey, nowSec = Math.floor(Date.now() / 1000)) {
  const mixinKey = getWbiMixinKey(String(imgKey || '') + String(subKey || ''));
  const clean = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (v === undefined || v === null) continue;
    clean[k] = String(v).replace(/[!'()*]/g, '');
  }
  clean.wts = String(Math.trunc(nowSec));
  const query = Object.keys(clean)
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(clean[k])}`)
    .join('&');
  const wRid = crypto.createHash('md5').update(query + mixinKey).digest('hex');
  return `${query}&w_rid=${wRid}`;
}

export function parseStarSlugsJson(raw, validSlugsSet) {
  let arr = [];
  if (Array.isArray(raw)) arr = raw;
  else {
    try { arr = JSON.parse(String(raw || '[]')); } catch { arr = []; }
  }
  if (!Array.isArray(arr)) return [];
  const out = [];
  const seen = new Set();
  for (const x of arr) {
    const s = String(x || '').trim().toLowerCase();
    if (!s || seen.has(s)) continue;
    if (s === '*' || (validSlugsSet ? validSlugsSet.has(s) : Boolean(BILI_STAR_DISPATCH_RULES[s]))) {
      seen.add(s);
      out.push(s);
    }
  }
  return out;
}

export function parseExcludeKeywords(raw) {
  return String(raw || '')
    .split(/[,，\n|]+/)
    .map((x) => x.trim().toLowerCase())
    .filter((x) => x.length >= 1)
    .slice(0, 30);
}

// 为白名单 UP 主的一条视频判定应归属哪些主播分站
export function matchStarsForUpVideo(video, upConfig, allDispatchSlugs = BILI_DISPATCH_SLUGS) {
  const title = stripBiliHtml(video && video.title);
  const desc = stripBiliHtml(video && video.description);
  const durSec = parseBiliDurSec(video && (video.length != null ? video.length : video.duration));
  if (!title) return [];
  if (durSec > 40 * 60 || BILI_VOD_RE.test(title)) return [];

  const excludes = parseExcludeKeywords(upConfig && upConfig.exclude_keywords);
  if (excludes.length) {
    const hayLower = `${title} ${desc}`.toLowerCase();
    for (const kw of excludes) {
      if (hayLower.includes(kw)) return [];
    }
  }

  const mode = String((upConfig && upConfig.bind_mode) || 'single');
  const configured = Array.isArray(upConfig && upConfig.star_slugs)
    ? upConfig.star_slugs
    : parseStarSlugsJson(upConfig && upConfig.star_slugs);

  if (mode === 'single') {
    const target = configured.find((s) => s !== '*');
    return target ? [target] : [];
  }

  // mode === 'all'：仅在该白名单 UP 主的视频范围内，按目标主播称呼/外号精准分发
  const candidates = (!configured.length || configured.includes('*'))
    ? allDispatchSlugs
    : configured.filter((s) => Boolean(BILI_STAR_DISPATCH_RULES[s]));
  const text = `${title} ${desc}`;
  const matched = [];
  for (const slug of candidates) {
    const rule = BILI_STAR_DISPATCH_RULES[slug];
    if (!rule) continue;
    if (!rule.match.test(text)) continue;
    if (rule.badRe && rule.badRe.test(text)) continue;
    matched.push(slug);
  }
  return matched;
}

async function readJsonBounded(resp, maxBytes = 1024 * 1024) {
  const declared = Number(resp.headers && resp.headers.get && resp.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    try { await resp.body?.cancel(); } catch {}
    throw new Error('UPSTREAM_TOO_LARGE');
  }
  if (!resp.body || typeof resp.body.getReader !== 'function') {
    const text = await resp.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) throw new Error('UPSTREAM_TOO_LARGE');
    return JSON.parse(text);
  }
  const reader = resp.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
      total += chunk.length;
      if (total > maxBytes) {
        try { await reader.cancel(); } catch {}
        throw new Error('UPSTREAM_TOO_LARGE');
      }
      chunks.push(chunk);
    }
  } finally {
    try { reader.releaseLock(); } catch {}
  }
  return JSON.parse(Buffer.concat(chunks, total).toString('utf8'));
}

export function createBiliSyncEngine({
  fetchImpl = (...args) => globalThis.fetch(...args),
  cookie = process.env.NNCM_BILI_COOKIE || '',
  delayMs = 1500,
  log = () => {},
} = {}) {
  const WBI_TTL_MS = 30 * 60 * 1000;
  const SPI_TTL_MS = 6 * 3600 * 1000;
  const BRIEF_TTL_MS = 5 * 60 * 1000;
  let wbiCache = { at: 0, imgKey: '', subKey: '' };
  let spiCache = { at: 0, buvid3: '', buvid4: '' };
  const briefCache = new Map();

  function buildCookieHeader() {
    const parts = [];
    const envCookie = String(cookie || '').trim();
    if (envCookie) parts.push(envCookie);
    if (spiCache.buvid3 && !envCookie.includes('buvid3=')) parts.push(`buvid3=${spiCache.buvid3}`);
    if (spiCache.buvid4 && !envCookie.includes('buvid4=')) parts.push(`buvid4=${spiCache.buvid4}`);
    return parts.join('; ');
  }

  async function ensureBuvid() {
    if (spiCache.buvid3 && (Date.now() - spiCache.at) < SPI_TTL_MS) return;
    try {
      const resp = await fetchImpl('https://api.bilibili.com/x/frontend/finger/spi', {
        signal: AbortSignal.timeout(10000),
        redirect: 'manual',
        headers: { 'User-Agent': BILI_UA, 'Referer': 'https://www.bilibili.com/' },
      });
      if (!resp.ok || (resp.status >= 300 && resp.status < 400)) return;
      const json = await readJsonBounded(resp, 64 * 1024).catch(() => null);
      const b3 = json && json.data && json.data.b_3;
      const b4 = json && json.data && json.data.b_4;
      if (b3) {
        spiCache = { at: Date.now(), buvid3: String(b3), buvid4: String(b4 || '') };
      }
    } catch {}
  }

  async function ensureWbiKeys() {
    if (wbiCache.imgKey && wbiCache.subKey && (Date.now() - wbiCache.at) < WBI_TTL_MS) {
      return wbiCache;
    }
    await ensureBuvid();
    const hdr = { 'User-Agent': BILI_UA, 'Referer': 'https://www.bilibili.com/' };
    const ck = buildCookieHeader();
    if (ck) hdr.Cookie = ck;
    const resp = await fetchImpl('https://api.bilibili.com/x/web-interface/nav', {
      signal: AbortSignal.timeout(10000),
      redirect: 'manual',
      headers: hdr,
    });
    if (!resp.ok || (resp.status >= 300 && resp.status < 400)) {
      throw new Error(`B站 WBI 密钥接口响应异常 (${resp.status})`);
    }
    const json = await readJsonBounded(resp, 256 * 1024);
    const wbiImg = json && json.data && json.data.wbi_img;
    const imgKey = extractWbiKeyFromUrl(wbiImg && wbiImg.img_url);
    const subKey = extractWbiKeyFromUrl(wbiImg && wbiImg.sub_url);
    if (!imgKey || !subKey) {
      throw new Error('无法获取 B站 WBI 签名密钥');
    }
    wbiCache = { at: Date.now(), imgKey, subKey };
    return wbiCache;
  }

  async function apiGet(url, { referer = 'https://www.bilibili.com/', timeoutMs = 10000, maxBytes = 1024 * 1024 } = {}) {
    await ensureBuvid();
    const hdr = { 'User-Agent': BILI_UA, 'Referer': referer };
    const ck = buildCookieHeader();
    if (ck) hdr.Cookie = ck;
    const resp = await fetchImpl(url, {
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'manual',
      headers: hdr,
    });
    if (!resp.ok || (resp.status >= 300 && resp.status < 400)) {
      throw new Error(`B站接口 HTTP ${resp.status}`);
    }
    return await readJsonBounded(resp, maxBytes);
  }

  async function resolveUpByMid(mid) {
    const cleanMid = String(mid || '').trim();
    if (!/^\d{1,16}$/.test(cleanMid)) return { ok: false, error: '无效的 UP 主 UID' };
    try {
      const cardJson = await apiGet(
        `https://api.bilibili.com/x/web-interface/card?mid=${encodeURIComponent(cleanMid)}`,
        { referer: `https://space.bilibili.com/${cleanMid}`, maxBytes: 256 * 1024 }
      );
      if (cardJson && cardJson.code === 0 && cardJson.data && cardJson.data.card) {
        const c = cardJson.data.card;
        return {
          ok: true,
          up: {
            mid: String(c.mid || cleanMid),
            name: stripBiliHtml(c.name).slice(0, 40) || `UP_${cleanMid}`,
            face_url: normalizeBiliCover(c.face),
            fans: Number(c.fans || cardJson.data.follower) || 0,
            sign: stripBiliHtml(c.sign).slice(0, 120),
            space_url: `https://space.bilibili.com/${cleanMid}`,
          },
        };
      }
      const code = cardJson ? cardJson.code : -1;
      if (code === -404 || code === -400) return { ok: false, error: `未找到 UID 为 ${cleanMid} 的 B站用户` };
      if (code === -352 || code === -401 || code === -799) {
        return { ok: false, riskBlocked: true, error: `B站风控拦截（code=${code}），仍可凭 UID 直接保存或配置只读 Cookie` };
      }
      return { ok: false, error: `查询 UP 主信息失败（code=${code}）` };
    } catch (e) {
      return { ok: false, error: String(e && e.message || e).slice(0, 120) };
    }
  }

  async function searchUpByName(keyword) {
    const kw = String(keyword || '').trim().slice(0, 40);
    if (!kw) return { ok: false, error: '请输入 UP 主昵称、UID 或主页链接' };
    try {
      const j = await apiGet(
        `https://api.bilibili.com/x/web-interface/search/type?search_type=bili_user&keyword=${encodeURIComponent(kw)}&page=1&page_size=10`,
        { referer: 'https://search.bilibili.com/', maxBytes: 512 * 1024 }
      );
      if (j && (j.code === -352 || j.code === -401 || j.code === -799)) {
        return { ok: false, riskBlocked: true, error: `B站搜索风控拦截（code=${j.code}），建议直接粘贴 UP 主主页链接或 UID 添加` };
      }
      const list = (j && j.code === 0 && j.data && Array.isArray(j.data.result)) ? j.data.result : [];
      const candidates = list.slice(0, 8).map((u) => {
        const mid = String(u.mid || '').trim();
        return {
          mid,
          name: stripBiliHtml(u.uname).slice(0, 40),
          face_url: normalizeBiliCover(u.upic),
          fans: Number(u.fans) || 0,
          videos: Number(u.videos) || 0,
          sign: stripBiliHtml(u.usign).slice(0, 100),
          space_url: mid ? `https://space.bilibili.com/${mid}` : '',
        };
      }).filter((x) => /^\d{1,16}$/.test(x.mid));
      return { ok: true, candidates };
    } catch (e) {
      return { ok: false, error: `搜索 UP 主失败：${String(e && e.message || e).slice(0, 100)}` };
    }
  }

  async function fetchUpVideos(mid, maxPages = 1) {
    const cleanMid = String(mid || '').trim();
    const pages = Math.max(1, Math.min(3, Math.trunc(Number(maxPages) || 1)));
    const { imgKey, subKey } = await ensureWbiKeys();
    const items = [];
    const seen = new Set();
    for (let pn = 1; pn <= pages; pn++) {
      const qs = signWbiParams({ mid: cleanMid, ps: 30, tid: 0, pn, order: 'pubdate' }, imgKey, subKey);
      const j = await apiGet(
        `https://api.bilibili.com/x/space/wbi/arc/search?${qs}`,
        { referer: `https://space.bilibili.com/${cleanMid}/video`, maxBytes: 1024 * 1024 }
      );
      if (!j || j.code !== 0) {
        const code = j ? j.code : -1;
        const riskBlocked = code === -352 || code === -401 || code === -799 || code === -412;
        return {
          ok: false,
          riskBlocked,
          code,
          error: riskBlocked
            ? `B站风控拦截（code=${code}），请配置/更新服务器只读 NNCM_BILI_COOKIE 或降低同步频率`
            : `空间投稿接口返回异常（code=${code}${j && j.message ? ': ' + String(j.message).slice(0, 60) : ''}）`,
        };
      }
      const vlist = j.data && j.data.list && Array.isArray(j.data.list.vlist) ? j.data.list.vlist : [];
      for (const v of vlist) {
        const bvid = String(v && v.bvid || '').trim();
        if (!bvid || seen.has(bvid)) continue;
        seen.add(bvid);
        items.push(v);
      }
      if (vlist.length < 30) break;
      if (pn < pages && delayMs > 0) {
        await new Promise((r) => setTimeout(r, Math.min(delayMs, 1200)));
      }
    }
    return { ok: true, items };
  }

  async function fetchVideoBrief(bvid) {
    const clean = String(bvid || '').trim();
    if (!/^BV[0-9A-Za-z]{10}$/.test(clean)) return null;
    const cached = briefCache.get(clean);
    if (cached && (Date.now() - cached.at) < BRIEF_TTL_MS) return cached.val;
    try {
      const j = await apiGet(
        `https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(clean)}`,
        { referer: `https://www.bilibili.com/video/${clean}`, timeoutMs: 2000, maxBytes: 256 * 1024 }
      );
      if (!j || j.code !== 0 || !j.data) return null;
      const d = j.data;
      const val = {
        bvid: clean,
        title: stripBiliHtml(d.title).slice(0, 88),
        description: stripBiliHtml(d.desc).slice(0, 140),
        cover_url: normalizeBiliCover(d.pic),
        duration: fmtBiliDur(d.duration),
        author_nick: stripBiliHtml(d.owner && d.owner.name).slice(0, 28),
        play_count: Number(d.stat && d.stat.view) || 0,
        pub_ts: (Number(d.pubdate) || 0) * 1000,
      };
      if (briefCache.size >= 300) {
        const firstKey = briefCache.keys().next().value;
        if (firstKey) briefCache.delete(firstKey);
      }
      briefCache.set(clean, { at: Date.now(), val });
      return val;
    } catch {
      return null;
    }
  }

  async function syncWatchUps({
    db,
    upId = 0,
    starSlug = '',
    trigger = 'auto',
    invalidateHomeCache = () => {},
    recordBiliSyncRun = async () => {},
  }) {
    const cleanUpId = Number(upId) || 0;
    const cleanStar = String(starSlug || '').trim().toLowerCase();
    let ups = [];
    if (cleanUpId > 0) {
      const one = await db.qGet('SELECT * FROM bili_watch_ups WHERE id = ?', cleanUpId);
      if (!one) return { ok: false, status: 404, error: '未找到指定的定点 UP 主' };
      ups = [one];
    } else {
      ups = await db.qAll('SELECT * FROM bili_watch_ups WHERE enabled = 1 ORDER BY id ASC');
      if (cleanStar) {
        ups = ups.filter((u) => {
          const slugs = parseStarSlugsJson(u.star_slugs);
          return slugs.includes(cleanStar) || (u.bind_mode === 'all' && (!slugs.length || slugs.includes('*')));
        });
      }
    }

    const nowMs = Date.now();
    if (!ups.length) {
      const targetLabel = cleanUpId > 0 ? `up:${cleanUpId}` : (cleanStar || 'all');
      await recordBiliSyncRun({
        at: nowMs,
        trigger,
        target: targetLabel,
        ok: true,
        added: 0,
        updated: 0,
        note: '白名单为空，未执行扫描',
      });
      return { ok: true, added: 0, updated: 0, empty_watchlist: true, per_up: [], synced_at: nowMs };
    }

    const blockedRows = await db.qAll('SELECT star_slug, bvid FROM bili_blocked');
    const blockedByStar = new Map();
    for (const r of blockedRows) {
      let set = blockedByStar.get(r.star_slug);
      if (!set) { set = new Set(); blockedByStar.set(r.star_slug, set); }
      set.add(r.bvid);
    }

    let totalAdded = 0;
    let totalUpdated = 0;
    let anyRiskBlocked = false;
    let failCount = 0;
    const perUp = [];

    for (let i = 0; i < ups.length; i++) {
      const up = ups[i];
      if (i > 0 && delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
      const isFirstSync = !(Number(up.last_sync_at) > 0);
      const pagesToFetch = Math.max(Number(up.max_pages) || 1, isFirstSync ? 2 : 1);
      let upAdded = 0;
      let upUpdated = 0;
      let upMatched = 0;
      let upName = up.name;
      const syncTs = Date.now();

      try {
        const res = await fetchUpVideos(up.mid, pagesToFetch);
        if (!res.ok) {
          failCount++;
          if (res.riskBlocked) anyRiskBlocked = true;
          const st = res.riskBlocked ? 'risk_blocked' : 'error';
          await db.qRun(
            'UPDATE bili_watch_ups SET last_sync_at = ?, last_status = ?, last_error = ?, last_added = 0, updated_at = ? WHERE id = ?',
            syncTs, st, String(res.error || '同步失败').slice(0, 200), syncTs, up.id
          );
          perUp.push({ id: Number(up.id), mid: up.mid, name: up.name, ok: false, status: st, error: res.error });
          continue;
        }

        const upSlugs = parseStarSlugsJson(up.star_slugs);
        const upCfg = {
          bind_mode: up.bind_mode,
          star_slugs: upSlugs,
          exclude_keywords: up.exclude_keywords,
        };

        for (const v of res.items) {
          const bvid = String(v && v.bvid || '').trim();
          if (!bvid) continue;
          const author = stripBiliHtml(v.author) || upName || `UP_${up.mid}`;
          if (v.author && author && author !== upName) upName = author.slice(0, 40);
          const cover = normalizeBiliCover(v.pic);
          if (!cover) continue;
          const matchedSlugs = matchStarsForUpVideo(v, upCfg);
          if (!matchedSlugs.length) continue;

          const title = stripBiliHtml(v.title).slice(0, 88);
          const rawDesc = stripBiliHtml(v.description);
          const cleanDesc = (rawDesc && rawDesc !== '-' && rawDesc.toLowerCase() !== 'none')
            ? rawDesc.slice(0, 140)
            : `UP主 ${author} 分享的 B站精选切片`;
          const duration = fmtBiliDur(v.length != null ? v.length : v.duration);
          const playCount = Number(v.play) || 0;
          const pubTs = (Number(v.created) || Number(v.pubdate) || 0) * 1000;
          const urlStr = `https://www.bilibili.com/video/${bvid}`;

          for (const slug of matchedSlugs) {
            const bSet = blockedByStar.get(slug);
            if (bSet && bSet.has(bvid)) continue;
            upMatched++;
            const exists = await db.qGet(
              'SELECT id, source, cover_url, duration FROM clips WHERE star_slug = ? AND bvid = ?',
              slug, bvid
            );
            if (exists) {
              if (exists.source === 'bili_auto') {
                await db.qRun(`
                  UPDATE clips
                  SET title = ?, description = ?, cover_url = ?, duration = ?, author_nick = ?, play_count = ?, pub_ts = ?, up_mid = ?
                  WHERE id = ?
                `, title, cleanDesc, cover, duration, author.slice(0, 28), playCount, pubTs, up.mid, exists.id);
              } else {
                // 水友/管理员手工投稿：绝不覆盖人工标题/封面，仅补全空字段与播放统计
                await db.qRun(`
                  UPDATE clips
                  SET cover_url = CASE WHEN cover_url = '' THEN ? ELSE cover_url END,
                      duration = CASE WHEN duration = '' THEN ? ELSE duration END,
                      play_count = GREATEST(play_count, ?),
                      pub_ts = CASE WHEN pub_ts = 0 THEN ? ELSE pub_ts END
                  WHERE id = ?
                `, cover, duration, playCount, pubTs, exists.id);
              }
              upUpdated++;
              totalUpdated++;
            } else {
              await db.qRun(`
                INSERT INTO clips (star_slug, title, platform, url, cover_url, duration, tags, featured, author_nick, status, bvid, description, play_count, pub_ts, source, up_mid, created_at)
                VALUES (?, ?, 'bilibili', ?, ?, ?, '', 0, ?, 'approved', ?, ?, ?, ?, 'bili_auto', ?, ?)
              `, slug, title, urlStr, cover, duration, author.slice(0, 28), bvid, cleanDesc, playCount, pubTs, up.mid, pubTs || syncTs);
              upAdded++;
              totalAdded++;
            }
          }
        }

        await db.qRun(`
          UPDATE bili_watch_ups
          SET name = ?, last_sync_at = ?, last_status = 'ok', last_error = '', last_added = ?,
              total_synced = total_synced + ?, updated_at = ?
          WHERE id = ?
        `, upName || up.name, syncTs, upAdded, upAdded, syncTs, up.id);
        perUp.push({ id: Number(up.id), mid: up.mid, name: upName || up.name, ok: true, status: 'ok', matched: upMatched, added: upAdded, updated: upUpdated });
      } catch (e) {
        failCount++;
        const msg = String(e && e.message || e).slice(0, 180);
        await db.qRun(
          'UPDATE bili_watch_ups SET last_sync_at = ?, last_status = \'error\', last_error = ?, last_added = 0, updated_at = ? WHERE id = ?',
          syncTs, msg, syncTs, up.id
        );
        perUp.push({ id: Number(up.id), mid: up.mid, name: up.name, ok: false, status: 'error', error: msg });
      }
    }

    const doneAt = Date.now();
    const overallOk = failCount < ups.length;
    if (totalAdded > 0 || totalUpdated > 0) invalidateHomeCache();
    const targetLabel = cleanUpId > 0 ? `up:${cleanUpId}` : (cleanStar || 'all');
    const summaryErr = failCount > 0
      ? (anyRiskBlocked ? `${failCount}/${ups.length} 个 UP 主遇 B站风控拦截` : `${failCount}/${ups.length} 个 UP 主同步异常`)
      : '';
    await recordBiliSyncRun({
      at: doneAt,
      trigger,
      target: targetLabel,
      ok: overallOk,
      added: totalAdded,
      updated: totalUpdated,
      risk_blocked: anyRiskBlocked,
      error: summaryErr,
    });
    if (log) {
      log(`[bili-sync] trigger=${trigger} target=${targetLabel} ups=${ups.length} added=${totalAdded} updated=${totalUpdated} failed=${failCount}`);
    }
    return {
      ok: overallOk,
      added: totalAdded,
      updated: totalUpdated,
      failed: failCount,
      risk_blocked: anyRiskBlocked,
      error: summaryErr || undefined,
      per_up: perUp,
      synced_at: doneAt,
    };
  }

  return {
    resolveUpByMid,
    searchUpByName,
    fetchUpVideos,
    fetchVideoBrief,
    syncWatchUps,
    hasCookie: () => Boolean(String(cookie || '').trim()),
  };
}
