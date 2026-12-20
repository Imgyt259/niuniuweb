/* 花生米的练舞室 · 本地身份与娱乐存档层（通过 /api/member/me 间接绑定水友账号，纯前端隔离存储） */
window.HuashengmiProfile = (() => {
  'use strict';

  const PREFIX = 'hm:v4';
  const LEGACY_KEYS = {
    wish: 'hm_holo_wish_v4',
    wishOld: 'hm_holo_cards_v3',
    pet: 'hm_dance_club_play_v3',
    likesSession: 'hm_visit_likes_v2'
  };

  const readyListeners = [];
  const changeListeners = [];

  const state = {
    ready: false,
    loggedIn: false,
    scope: 'guest',
    member: null,
    label: '游客本地档案',
    shortLabel: '游客',
    huyaVerified: false
  };

  function safeParse(raw, fallback) {
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
    } catch {
      return fallback;
    }
  }

  function lsGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function lsSet(key, val) {
    try { localStorage.setItem(key, val); return true; } catch { return false; }
  }

  function ssGet(key) {
    try { return sessionStorage.getItem(key); } catch { return null; }
  }

  function formatShanghaiDate(dateObj) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Shanghai',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).formatToParts(dateObj);
      const y = parts.find(p => p.type === 'year')?.value;
      const m = parts.find(p => p.type === 'month')?.value;
      const d = parts.find(p => p.type === 'day')?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    } catch {}
    const utc8 = new Date(dateObj.getTime() + 8 * 3600 * 1000);
    return utc8.toISOString().slice(0, 10);
  }

  function getTodayKey() {
    return formatShanghaiDate(new Date());
  }

  function getYesterdayKey() {
    return formatShanghaiDate(new Date(Date.now() - 24 * 3600 * 1000));
  }

  function scopedKey(mod, scope = state.scope) {
    return `${PREFIX}:${scope}:${mod}`;
  }

  function deviceKey(name) {
    return `${PREFIX}:device:${name}`;
  }

  function readDevice(name, fallback = null) {
    const raw = lsGet(deviceKey(name));
    if (raw == null) return fallback;
    return safeParse(raw, fallback);
  }

  function writeDevice(name, val) {
    return lsSet(deviceKey(name), JSON.stringify(val));
  }

  function readLegacyModule(mod) {
    if (mod === 'wish') {
      const saved = safeParse(lsGet(LEGACY_KEYS.wish), null);
      if (saved && typeof saved === 'object') return saved;
      const oldOwned = safeParse(lsGet(LEGACY_KEYS.wishOld), null);
      if (Array.isArray(oldOwned) && oldOwned.length) {
        return { owned: [...new Set(oldOwned)] };
      }
      return null;
    }
    if (mod === 'pet') {
      const saved = safeParse(lsGet(LEGACY_KEYS.pet), null);
      return saved && typeof saved === 'object' ? saved : null;
    }
    if (mod === 'likes') {
      const saved = safeParse(ssGet(LEGACY_KEYS.likesSession), null);
      if (!saved || typeof saved !== 'object') return null;
      const now = Date.now();
      const photos = {};
      const notes = {};
      for (const id of Array.isArray(saved.photos) ? saved.photos : []) photos[String(id)] = now;
      for (const id of Array.isArray(saved.notes) ? saved.notes : []) notes[String(id)] = now;
      if (!Object.keys(photos).length && !Object.keys(notes).length) return null;
      return { photos, notes };
    }
    return null;
  }

  function read(mod, fallback = null, scope = state.scope) {
    const key = scopedKey(mod, scope);
    const raw = lsGet(key);
    if (raw != null) return safeParse(raw, fallback);

    // 首次升级时无感迁移旧本地存档
    const migratedFlag = `${PREFIX}:migrated:${scope}:${mod}`;
    if (!lsGet(migratedFlag)) {
      const legacy = readLegacyModule(mod);
      lsSet(migratedFlag, '1');
      if (legacy != null) {
        lsSet(key, JSON.stringify(legacy));
        return legacy;
      }
    }
    return fallback;
  }

  function write(mod, val, scope = state.scope) {
    return lsSet(scopedKey(mod, scope), JSON.stringify(val));
  }

  function mergeWish(memberData, guestData) {
    if (!guestData || typeof guestData !== 'object') return memberData;
    if (!memberData || typeof memberData !== 'object') return Object.assign({}, guestData);
    const out = Object.assign({}, memberData);
    const ownedSet = new Set([
      ...(Array.isArray(memberData.owned) ? memberData.owned : []),
      ...(Array.isArray(guestData.owned) ? guestData.owned : [])
    ]);
    out.owned = [...ownedSet];
    const counts = Object.assign({}, memberData.counts || {});
    for (const [id, cnt] of Object.entries(guestData.counts || {})) {
      counts[id] = Math.max(Number(counts[id]) || 0, Number(cnt) || 0);
    }
    out.counts = counts;
    out.dust = Math.max(Number(memberData.dust) || 0, Number(guestData.dust) || 0);
    out.total = Math.max(Number(memberData.total) || 0, Number(guestData.total) || 0);
    out.urPity = Math.max(Number(memberData.urPity) || 0, Number(guestData.urPity) || 0);
    out.ssrPity = Math.max(Number(memberData.ssrPity) || 0, Number(guestData.ssrPity) || 0);
    if (!out.favId && guestData.favId) out.favId = guestData.favId;
    if (!out.targetId && guestData.targetId) out.targetId = guestData.targetId;
    if (!out.bannerId && guestData.bannerId) out.bannerId = guestData.bannerId;
    if (Array.isArray(guestData.altCards) && guestData.altCards.length) {
      const mAlts = Array.isArray(out.altCards) ? out.altCards : [];
      const seen = new Set(mAlts.map(x => String(x?.id || '')));
      out.altCards = mAlts.concat(guestData.altCards.filter(x => x && !seen.has(String(x.id || '')))).slice(0, 60);
    }
    if (Array.isArray(guestData.claimedGifts) && guestData.claimedGifts.length) {
      out.claimedGifts = [...new Set([...(Array.isArray(out.claimedGifts) ? out.claimedGifts : []), ...guestData.claimedGifts])].slice(-80);
    }
    if ((!out.daily || String(guestData.daily?.date || '') > String(out.daily?.date || '')) && guestData.daily) {
      out.daily = guestData.daily;
    }
    if ((!Array.isArray(out.history) || !out.history.length) && Array.isArray(guestData.history)) {
      out.history = guestData.history.slice(0, 60);
    }
    return out;
  }

  function mergePet(memberData, guestData) {
    if (!guestData || typeof guestData !== 'object') return memberData;
    if (!memberData || typeof memberData !== 'object') return Object.assign({}, guestData);
    const out = Object.assign({}, memberData);
    out.xp = Math.max(Number(memberData.xp) || 0, Number(guestData.xp) || 0);
    out.feeds = Math.max(Number(memberData.feeds) || 0, Number(guestData.feeds) || 0);
    out.wipes = Math.max(Number(memberData.wipes) || 0, Number(guestData.wipes) || 0);
    out.pats = Math.max(Number(memberData.pats) || 0, Number(guestData.pats) || 0);
    out.unlocked3500 = Boolean(memberData.unlocked3500 || guestData.unlocked3500);
    out.badges = [...new Set([
      ...(Array.isArray(memberData.badges) ? memberData.badges : []),
      ...(Array.isArray(guestData.badges) ? guestData.badges : [])
    ])];
    return out;
  }

  function mergeLikes(memberData, guestData) {
    if (!guestData || typeof guestData !== 'object') return memberData;
    if (!memberData || typeof memberData !== 'object') return Object.assign({}, guestData);
    const photos = Object.assign({}, guestData.photos || {}, memberData.photos || {});
    const notes = Object.assign({}, guestData.notes || {}, memberData.notes || {});
    return { photos, notes };
  }

  function mergeCheckin(memberData, guestData) {
    if (!guestData || typeof guestData !== 'object') return memberData;
    if (!memberData || typeof memberData !== 'object') return Object.assign({}, guestData);
    const mLast = String(memberData.lastDay || '');
    const gLast = String(guestData.lastDay || '');
    const newer = gLast > mLast ? guestData : memberData;
    return {
      lastDay: gLast > mLast ? gLast : mLast,
      streak: Math.max(Number(memberData.streak) || 0, Number(guestData.streak) || 0),
      totalDays: Math.max(Number(memberData.totalDays) || 0, Number(guestData.totalDays) || 0),
      koiReadyDay: String(newer.koiReadyDay || ''),
      koiUsedDay: String(memberData.koiUsedDay || '') >= String(guestData.koiUsedDay || '')
        ? String(memberData.koiUsedDay || '')
        : String(guestData.koiUsedDay || ''),
      koiCardId: String(newer.koiCardId || memberData.koiCardId || ''),
      koiCardTitle: String(newer.koiCardTitle || memberData.koiCardTitle || ''),
      koiCardRarity: String(newer.koiCardRarity || memberData.koiCardRarity || '')
    };
  }

  function mergeGuestIntoMember(memberScope) {
    const mergedFlag = `${PREFIX}:merged_guest:${memberScope}`;
    if (lsGet(mergedFlag)) return;

    const gWish = read('wish', null, 'guest');
    const gPet = read('pet', null, 'guest');
    const gLikes = read('likes', null, 'guest');
    const gCheckin = read('checkin', null, 'guest');

    if (gWish) write('wish', mergeWish(read('wish', null, memberScope), gWish), memberScope);
    if (gPet) write('pet', mergePet(read('pet', null, memberScope), gPet), memberScope);
    if (gLikes) write('likes', mergeLikes(read('likes', null, memberScope), gLikes), memberScope);
    if (gCheckin) write('checkin', mergeCheckin(read('checkin', null, memberScope), gCheckin), memberScope);

    lsSet(mergedFlag, String(Date.now()));
  }

  function normalizeCheckin(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    return {
      lastDay: typeof r.lastDay === 'string' ? r.lastDay : '',
      streak: Math.max(0, Number(r.streak) || 0),
      totalDays: Math.max(0, Number(r.totalDays) || 0),
      koiReadyDay: typeof r.koiReadyDay === 'string' ? r.koiReadyDay : '',
      koiUsedDay: typeof r.koiUsedDay === 'string' ? r.koiUsedDay : '',
      koiCardId: typeof r.koiCardId === 'string' ? r.koiCardId : '',
      koiCardTitle: typeof r.koiCardTitle === 'string' ? r.koiCardTitle : '',
      koiCardRarity: typeof r.koiCardRarity === 'string' ? r.koiCardRarity : ''
    };
  }

  function getCheckin() {
    const today = getTodayKey();
    const data = normalizeCheckin(read('checkin', null));
    const checkedInToday = data.lastDay === today;
    const koiClaimedToday = data.koiUsedDay === today;
    const koiAvailable = checkedInToday && data.koiReadyDay === today && !koiClaimedToday;
    return {
      ...data,
      today,
      checkedInToday,
      koiAvailable,
      koiClaimedToday
    };
  }

  function doCheckin() {
    const today = getTodayKey();
    const yesterday = getYesterdayKey();
    const cur = normalizeCheckin(read('checkin', null));
    if (cur.lastDay === today) {
      return { ok: false, already: true, state: getCheckin() };
    }
    const streak = cur.lastDay === yesterday ? cur.streak + 1 : 1;
    const next = {
      ...cur,
      lastDay: today,
      streak,
      totalDays: cur.totalDays + 1,
      koiReadyDay: today
    };
    write('checkin', next);
    const snapshot = getCheckin();
    emitChange('checkin');
    return {
      ok: true,
      already: false,
      streak,
      totalDays: next.totalDays,
      bonusDust: 3,
      bonusXp: 8,
      state: snapshot
    };
  }

  function consumeKoiDraw(card) {
    const today = getTodayKey();
    const cur = normalizeCheckin(read('checkin', null));
    const next = {
      ...cur,
      koiUsedDay: today,
      koiCardId: card ? String(card.id || '') : '',
      koiCardTitle: card ? String(card.title || '') : '',
      koiCardRarity: card ? String(card.rarity || '') : ''
    };
    write('checkin', next);
    emitChange('checkin');
    return getCheckin();
  }

  function encodeUtf8Base64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function decodeUtf8Base64(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function exportBackup() {
    const payload = {
      v: 4,
      exportedAt: Date.now(),
      label: state.shortLabel,
      wish: read('wish', null),
      pet: read('pet', null),
      likes: read('likes', null),
      checkin: read('checkin', null)
    };
    return 'HSM4-' + encodeUtf8Base64(JSON.stringify(payload));
  }

  function importBackup(rawCode) {
    const text = String(rawCode || '').trim();
    if (!text.startsWith('HSM4-')) {
      return { ok: false, error: '存档码格式不正确（应以 HSM4- 开头）' };
    }
    try {
      const json = JSON.parse(decodeUtf8Base64(text.slice(5)));
      if (!json || typeof json !== 'object' || json.v !== 4) {
        return { ok: false, error: '存档版本不兼容，请确认完整复制了存档码' };
      }
      if (json.wish && typeof json.wish === 'object') write('wish', json.wish);
      if (json.pet && typeof json.pet === 'object') write('pet', json.pet);
      if (json.likes && typeof json.likes === 'object') write('likes', json.likes);
      if (json.checkin && typeof json.checkin === 'object') write('checkin', json.checkin);
      emitChange('import');
      return { ok: true };
    } catch {
      return { ok: false, error: '存档码解析失败，请检查是否缺少字符' };
    }
  }

  function getSnapshot() {
    return Object.assign({}, state);
  }

  function emitReady() {
    const snap = getSnapshot();
    readyListeners.forEach(fn => { try { fn(snap); } catch {} });
  }

  function emitChange(reason) {
    const snap = getSnapshot();
    changeListeners.forEach(fn => { try { fn(snap, reason); } catch {} });
  }

  function onReady(fn) {
    if (typeof fn !== 'function') return;
    readyListeners.push(fn);
    if (state.ready) {
      try { fn(getSnapshot()); } catch {}
    }
  }

  function onChange(fn) {
    if (typeof fn !== 'function') return;
    changeListeners.push(fn);
  }

  async function resolveIdentity() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch('/api/member/me', {
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.logged_in && data.member && data.member.id != null) {
          const m = data.member;
          const nextScope = 'u_' + String(m.id);
          const nick = String(m.display_name || m.username || ('水友#' + m.id)).trim();
          state.loggedIn = true;
          state.scope = nextScope;
          state.member = {
            id: m.id,
            username: String(m.username || ''),
            display_name: nick,
            huya_uid: m.huya_uid ? String(m.huya_uid) : '',
            huya_nick: String(m.huya_nick || '')
          };
          state.shortLabel = nick;
          state.huyaVerified = Boolean(m.huya_uid);
          state.label = state.huyaVerified ? `@${nick}（虎牙已认证 · 本地档案）` : `@${nick}（本地档案）`;
          mergeGuestIntoMember(nextScope);
        }
      }
    } catch {
      // dev-preview 或网络超时静默降级为游客本地档案
    } finally {
      clearTimeout(timer);
      state.ready = true;
      emitReady();
      emitChange('identity');
    }
  }

  resolveIdentity();

  return {
    getState: getSnapshot,
    getTodayKey,
    getYesterdayKey,
    read,
    write,
    readDevice,
    writeDevice,
    getCheckin,
    doCheckin,
    consumeKoiDraw,
    exportBackup,
    importBackup,
    onReady,
    onChange
  };
})();
