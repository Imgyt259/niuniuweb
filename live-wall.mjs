import crypto from 'node:crypto';

const DEFAULT_HUYA_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const CDN_LABELS = Object.freeze({
  AL: '阿里线',
  TX: '腾讯线',
  HS: '火山线',
  WS: '网宿线',
  BD: '百度线',
});

const VALID_POLICIES = new Set(['allow', 'client_guard', 'disabled']);
const ALLOWED_STREAM_HOST_RE = /^[a-z0-9-]+\.(?:flv|hls)\.huya\.com$/i;
const ALLOWED_COVER_HOST_RE = /^[a-z0-9-]+\.msstatic\.com$/i;

function md5Hex(input) {
  return crypto.createHash('md5').update(String(input)).digest('hex');
}

export function parseRoomId(raw) {
  const s = String(raw ?? '').trim();
  return /^\d{1,16}$/.test(s) ? s : null;
}

export function normalizePolicy(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  return VALID_POLICIES.has(s) ? s : 'allow';
}

function sanitizeHttpsUrl(rawUrl, hostRe) {
  const s = String(rawUrl ?? '').trim();
  if (!s) return '';
  try {
    const u = new URL(s.replace(/^http:\/\//i, 'https://'));
    if (u.protocol !== 'https:') return '';
    if (!hostRe.test(u.hostname)) return '';
    return u.href;
  } catch {
    return '';
  }
}

function normalizeCdnPrefix(rawUrl) {
  const s = String(rawUrl ?? '').trim().replace(/^http:\/\//i, 'https://').replace(/\/+$/, '');
  if (!s) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' || !ALLOWED_STREAM_HOST_RE.test(u.hostname)) return null;
    return { origin: u.origin, pathname: u.pathname.replace(/\/+$/, ''), host: u.hostname.toLowerCase() };
  } catch {
    return null;
  }
}

export function generateAnonymousViewerUid() {
  return 1400000000000 + crypto.randomInt(0, 99999999999);
}

export function signHuyaAntiCode({ streamName, antiCode, uid, nowMs = Date.now(), seqOffset = 0 }) {
  const sName = String(streamName ?? '').trim();
  if (!sName || !antiCode) return null;
  const params = new URLSearchParams(String(antiCode));
  const rawFm = params.get('fm');
  if (!rawFm) return null;

  let fm = '';
  try {
    fm = Buffer.from(decodeURIComponent(rawFm), 'base64').toString('utf8');
  } catch {
    try {
      fm = Buffer.from(rawFm, 'base64').toString('utf8');
    } catch {
      return null;
    }
  }
  if (!fm.includes('$0') || !fm.includes('$1') || !fm.includes('$2') || !fm.includes('$3')) {
    return null;
  }

  const numericUid = Number(uid);
  const safeUid = Number.isSafeInteger(numericUid) && numericUid > 0
    ? numericUid
    : generateAnonymousViewerUid();
  const seqid = String(safeUid + Math.floor(nowMs) + Math.floor(Number(seqOffset) || 0));
  const ctype = params.get('ctype') || 'tars_mp';
  const t = params.get('t') || '102';
  const fs = params.get('fs') || 'bgct';
  const wsTime = params.get('wsTime') || Math.floor(nowMs / 1000 + 21600).toString(16);

  const ss = md5Hex(`${seqid}|${ctype}|${t}`);
  const secretSource = fm
    .replace('$0', String(safeUid))
    .replace('$1', sName)
    .replace('$2', ss)
    .replace('$3', wsTime);
  const wsSecret = md5Hex(secretSource);

  const qs = new URLSearchParams({
    wsSecret,
    wsTime,
    ctype,
    seqid,
    u: String(safeUid),
    t,
    ver: '1',
    fs,
  });
  return qs.toString();
}

function normalizeBitrates(rawList) {
  const out = [];
  const seen = new Set();
  for (const item of Array.isArray(rawList) ? rawList : []) {
    if (!item || typeof item !== 'object') continue;
    const rate = Number(item.iBitRate ?? item.bitRate ?? -1);
    if (!Number.isFinite(rate) || rate < 0 || seen.has(rate)) continue;
    seen.add(rate);
    const name = String(item.sDisplayName || item.name || (rate === 0 ? '原画' : `${rate}K`)).trim().slice(0, 24);
    out.push({ name: name || (rate === 0 ? '原画' : `${rate}K`), bitrate: Math.floor(rate) });
  }
  if (!seen.has(0)) {
    out.unshift({ name: '原画', bitrate: 0 });
  }
  out.sort((a, b) => {
    if (a.bitrate === 0) return -1;
    if (b.bitrate === 0) return 1;
    return b.bitrate - a.bitrate;
  });
  return out;
}

function buildSignedLines(lineTemplates, { nowMs = Date.now(), viewerUid } = {}) {
  const lines = [];
  const baseUid = Number.isSafeInteger(Number(viewerUid)) && Number(viewerUid) > 0
    ? Number(viewerUid)
    : generateAnonymousViewerUid();

  for (let idx = 0; idx < lineTemplates.length; idx++) {
    const tpl = lineTemplates[idx];
    const lineUid = baseUid + idx;
    const flvQs = tpl.flvBase
      ? signHuyaAntiCode({ streamName: tpl.streamName, antiCode: tpl.flvAntiCode, uid: lineUid, nowMs, seqOffset: idx * 7 + 1 })
      : null;
    const hlsQs = tpl.hlsBase
      ? signHuyaAntiCode({ streamName: tpl.streamName, antiCode: tpl.hlsAntiCode || tpl.flvAntiCode, uid: lineUid, nowMs, seqOffset: idx * 7 + 2 })
      : null;
    if (!flvQs && !hlsQs) continue;

    lines.push({
      cdn: tpl.cdn,
      label: tpl.label,
      host: tpl.flvBase ? tpl.flvBase.host : (tpl.hlsBase ? tpl.hlsBase.host : ''),
      hls_host: tpl.hlsBase ? tpl.hlsBase.host : '',
      flv_url: tpl.flvBase && flvQs ? `${tpl.flvBase.origin}${tpl.flvBase.pathname}/${encodeURIComponent(tpl.streamName)}.${tpl.flvSuffix}?${flvQs}` : '',
      hls_url: tpl.hlsBase && hlsQs ? `${tpl.hlsBase.origin}${tpl.hlsBase.pathname}/${encodeURIComponent(tpl.streamName)}.${tpl.hlsSuffix}?${hlsQs}` : '',
    });
  }
  return lines;
}

function extractRoomTemplate(roomId, payload, { policy = 'allow', nowMs = Date.now(), ttlMs = 30000 } = {}) {
  const data = payload && typeof payload === 'object' ? payload.data : null;
  if (!data || typeof data !== 'object') {
    return null;
  }
  const profile = data.profileInfo && typeof data.profileInfo === 'object' ? data.profileInfo : {};
  const liveData = data.liveData && typeof data.liveData === 'object' ? data.liveData : {};
  const stream = data.stream && typeof data.stream === 'object' ? data.stream : {};
  const liveStatus = String(data.liveStatus || 'OFF').toUpperCase();
  const isLive = liveStatus === 'ON';

  const presenterUid = Number(profile.uid || liveData.uid || 0) || 0;
  const channelId = Number(data.chTopId || liveData.topSid || presenterUid) || presenterUid;
  const subChannelId = Number(data.subChId || liveData.subSid || presenterUid) || presenterUid;
  const viewerCount = Math.max(0, Math.floor(Number(liveData.totalCount || liveData.attendeeCount || 0) || 0));

  const bitrates = normalizeBitrates(stream.vMultiStreamInfo || stream.flv?.rateArray || []);
  const rawLines = Array.isArray(stream.baseSteamInfoList) ? stream.baseSteamInfoList : [];
  const lineTemplates = [];
  const seenCdn = new Set();

  if (isLive) {
    for (const item of rawLines) {
      if (!item || typeof item !== 'object') continue;
      const cdn = String(item.sCdnType || '').trim().toUpperCase();
      const streamName = String(item.sStreamName || '').trim();
      if (!cdn || !streamName || seenCdn.has(cdn)) continue;

      const flvBase = normalizeCdnPrefix(item.sFlvUrl);
      const hlsBase = normalizeCdnPrefix(item.sHlsUrl);
      const flvSuffix = String(item.sFlvUrlSuffix || 'flv').replace(/[^a-z0-9]/gi, '') || 'flv';
      const hlsSuffix = String(item.sHlsUrlSuffix || 'm3u8').replace(/[^a-z0-9]/gi, '') || 'm3u8';
      if (!flvBase && !hlsBase) continue;
      if (!item.sFlvAntiCode && !item.sHlsAntiCode) continue;

      seenCdn.add(cdn);
      lineTemplates.push({
        cdn,
        label: CDN_LABELS[cdn] || `${cdn}线`,
        streamName,
        flvBase,
        hlsBase,
        flvSuffix,
        hlsSuffix,
        flvAntiCode: String(item.sFlvAntiCode || ''),
        hlsAntiCode: String(item.sHlsAntiCode || item.sFlvAntiCode || ''),
      });
    }
  }

  return {
    meta: {
      room_id: String(roomId),
      policy: normalizePolicy(policy),
      live_status: isLive ? 'ON' : 'OFF',
      is_live: isLive,
      nick: String(profile.nick || liveData.nick || '').trim().slice(0, 64),
      title: String(liveData.introduction || liveData.roomName || '').trim().slice(0, 120),
      category: String(liveData.gameFullName || '').trim().slice(0, 48),
      cover_url: sanitizeHttpsUrl(liveData.screenshot || '', ALLOWED_COVER_HOST_RE),
      avatar_url: sanitizeHttpsUrl(profile.avatar180 || '', ALLOWED_COVER_HOST_RE),
      viewer_count: viewerCount,
      presenter_uid: presenterUid,
      channel_id: channelId,
      sub_channel_id: subChannelId,
      bitrates,
      huya_url: `https://www.huya.com/${encodeURIComponent(String(roomId))}`,
      fetched_at: nowMs,
      expires_at: nowMs + ttlMs,
    },
    lineTemplates,
  };
}

function materializeStreamResponse(template, { nowMs = Date.now(), viewerUid } = {}) {
  const lines = buildSignedLines(template.lineTemplates, { nowMs, viewerUid });
  return {
    ...template.meta,
    lines,
  };
}

export function parseProfileRoomPayload(roomId, payload, { policy = 'allow', nowMs = Date.now(), ttlMs = 30000, viewerUid } = {}) {
  const template = extractRoomTemplate(roomId, payload, { policy, nowMs, ttlMs });
  if (!template) return null;
  return materializeStreamResponse(template, { nowMs, viewerUid });
}

export async function defaultFetchHuyaProfileRoom(roomId, { timeoutMs = 8000 } = {}) {
  const url = `https://mp.huya.com/cache.php?m=Live&do=profileRoom&roomid=${encodeURIComponent(roomId)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': DEFAULT_HUYA_UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`huya upstream http ${res.status}`);
  }
  return res.json();
}

export function createLiveWallService({
  getWhitelistMap,
  fetchProfileRoom = defaultFetchHuyaProfileRoom,
  cacheTtlMs = 30000,
  refreshCooldownMs = 5000,
  maxCacheEntries = 64,
  now = () => Date.now(),
} = {}) {
  const cache = new Map();
  const inFlight = new Map();
  const lastRefreshAt = new Map();

  function evictIfNeeded() {
    if (cache.size < maxCacheEntries) return;
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }

  async function getStream(rawRoomId, { refresh = false } = {}) {
    const roomId = parseRoomId(rawRoomId);
    if (!roomId) {
      return { ok: false, status: 400, error: '无效的房间号' };
    }

    const whitelist = typeof getWhitelistMap === 'function' ? getWhitelistMap() : new Map();
    const entry = whitelist.get(roomId);
    if (!entry) {
      return { ok: false, status: 404, error: '直播间不在牛牛宇宙白名单内' };
    }

    const policy = normalizePolicy(entry.policy);
    if (policy === 'disabled') {
      return { ok: false, status: 403, error: '该直播间暂未开启同屏播放', policy };
    }

    const currentMs = now();
    const cached = cache.get(roomId);
    const canBypassCache = refresh && (currentMs - (lastRefreshAt.get(roomId) || 0) >= refreshCooldownMs);

    if (cached && cached.expiresAt > currentMs && !canBypassCache) {
      return {
        ok: true,
        status: 200,
        data: materializeStreamResponse(cached.template, { nowMs: currentMs }),
        cached: true,
      };
    }

    if (inFlight.has(roomId)) {
      const shared = await inFlight.get(roomId);
      if (shared && shared.ok && shared.template) {
        return {
          ok: true,
          status: 200,
          data: materializeStreamResponse(shared.template, { nowMs: now() }),
          cached: Boolean(shared.cached),
          ...(shared.stale ? { stale: true } : {}),
        };
      }
      return shared;
    }

    if (canBypassCache) {
      lastRefreshAt.set(roomId, currentMs);
    }

    const work = (async () => {
      try {
        const raw = await fetchProfileRoom(roomId);
        const fetchedAt = now();
        const template = extractRoomTemplate(roomId, raw, {
          policy,
          nowMs: fetchedAt,
          ttlMs: cacheTtlMs,
        });
        if (!template) {
          return { ok: false, status: 502, error: '虎牙直播间信息解析失败' };
        }
        if (!template.meta.nick && entry.name) template.meta.nick = entry.name;
        if (!template.meta.category && entry.category) template.meta.category = entry.category;
        evictIfNeeded();
        cache.set(roomId, { template, expiresAt: fetchedAt + cacheTtlMs });
        return { ok: true, status: 200, template, cached: false };
      } catch (err) {
        if (cached && cached.template) {
          return { ok: true, status: 200, template: cached.template, cached: true, stale: true };
        }
        return {
          ok: false,
          status: 502,
          error: '暂时无法获取虎牙直播流，请稍后重试或前往虎牙原直播间观看',
          detail: err && err.code ? String(err.code) : undefined,
        };
      } finally {
        inFlight.delete(roomId);
      }
    })();

    inFlight.set(roomId, work);
    const settled = await work;
    if (settled && settled.ok && settled.template) {
      return {
        ok: true,
        status: 200,
        data: materializeStreamResponse(settled.template, { nowMs: now() }),
        cached: Boolean(settled.cached),
        ...(settled.stale ? { stale: true } : {}),
      };
    }
    return settled;
  }

  function clearCache(roomId) {
    if (roomId) cache.delete(String(roomId));
    else cache.clear();
  }

  return { getStream, clearCache };
}
