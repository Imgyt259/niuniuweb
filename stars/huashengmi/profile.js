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
    identityStatus: 'pending',
    scope: 'guest',
    member: null,
    label: '游客本地档案',
    shortLabel: '游客',
    huyaVerified: false,
    pendingGuestMerge: false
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

  function lsRemove(key) {
    try { localStorage.removeItem(key); return true; } catch { return false; }
  }

  function writeBatch(entries) {
    if (!Array.isArray(entries) || !entries.length) return true;
    const prev = entries.map(e => ({ key: e.key, raw: lsGet(e.key) }));
    for (let i = 0; i < entries.length; i++) {
      const ok = entries[i].value === null ? lsRemove(entries[i].key) : lsSet(entries[i].key, entries[i].value);
      if (!ok) {
        for (let j = i - 1; j >= 0; j--) {
          if (prev[j].raw === null) lsRemove(prev[j].key);
          else lsSet(prev[j].key, prev[j].raw);
        }
        return false;
      }
    }
    return true;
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

    // 旧版 v3 本地存档仅按设备迁移一次到 guest，避免共享浏览器下多个登录账号重复继承同一份旧档
    if (scope === 'guest') {
      const migratedFlag = deviceKey('legacy_migrated_' + mod);
      if (!lsGet(migratedFlag)) {
        const legacy = readLegacyModule(mod);
        if (legacy != null) {
          if (writeBatch([
            { key, value: JSON.stringify(legacy) },
            { key: migratedFlag, value: '1' }
          ])) {
            return legacy;
          }
          return legacy;
        }
        lsSet(migratedFlag, '1');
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
      out.altCards = mAlts.concat(guestData.altCards.filter(x => x && !seen.has(String(x.id || ''))));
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

  function isValidEntryCardSeq(v) {
    if (typeof v === 'number') return Number.isInteger(v) && v >= 0 && v <= 999999;
    if (typeof v === 'string') return v.trim().length > 0 && v.length <= 64;
    return isPlainObject(v);
  }

  function entryCardSeqNum(v) {
    return (typeof v === 'number' && Number.isInteger(v) && v >= 0) ? v : 0;
  }

  function hasMeaningfulEntryCardSeq(v) {
    if (typeof v === 'number') return Number.isInteger(v) && v > 0;
    if (typeof v === 'string') return v.trim().length > 0;
    return isPlainObject(v) && Object.keys(v).length > 0;
  }

  function hasUnclaimedGuestData() {
    if (lsGet(deviceKey('guest_claimed_by'))) return false;
    const gWish = read('wish', null, 'guest');
    const gPet = read('pet', null, 'guest');
    const gLikes = read('likes', null, 'guest');
    const gCheckin = read('checkin', null, 'guest');
    const gCheckinV1 = read('checkin_v1', null, 'guest');
    const gTier = read('tier_yes_or_yes_v1', null, 'guest');
    const gEncore = read('encore_setlist_v1', null, 'guest');
    const gEntrySeq = read('entry_card_seq_v2', null, 'guest');
    return Boolean(gWish || gPet || gLikes || gCheckin || gCheckinV1 || gTier || gEncore || hasMeaningfulEntryCardSeq(gEntrySeq));
  }

  function mergeGuestIntoMember(memberScope, { force = false } = {}) {
    const mergedFlag = `${PREFIX}:merged_guest:${memberScope}`;
    if (lsGet(mergedFlag)) return { ok: true, already: true };
    const claimedBy = lsGet(deviceKey('guest_claimed_by'));
    if (claimedBy && claimedBy !== memberScope) {
      return { ok: false, error: '当前设备的游客档案已归属其他账号，避免重复继承' };
    }

    const gWish = read('wish', null, 'guest');
    const gPet = read('pet', null, 'guest');
    const gLikes = read('likes', null, 'guest');
    const gCheckin = readMergedCheckinRecord('guest');
    const gTier = read('tier_yes_or_yes_v1', null, 'guest');
    const gEncore = read('encore_setlist_v1', null, 'guest');
    const gEntrySeq = read('entry_card_seq_v2', null, 'guest');
    const hasGuestSeq = hasMeaningfulEntryCardSeq(gEntrySeq);
    if (!gWish && !gPet && !gLikes && !gCheckin.lastDay && !gTier && !gEncore && !hasGuestSeq) {
      lsSet(mergedFlag, String(Date.now()));
      return { ok: true, empty: true };
    }
    if (!force && !claimedBy) {
      state.pendingGuestMerge = true;
      return { ok: false, pending: true };
    }

    const entries = [];
    if (gWish) entries.push({ key: scopedKey('wish', memberScope), value: JSON.stringify(mergeWish(read('wish', null, memberScope), gWish)) });
    if (gPet) entries.push({ key: scopedKey('pet', memberScope), value: JSON.stringify(mergePet(read('pet', null, memberScope), gPet)) });
    if (gLikes) entries.push({ key: scopedKey('likes', memberScope), value: JSON.stringify(mergeLikes(read('likes', null, memberScope), gLikes)) });
    if (gCheckin.lastDay) entries.push({ key: scopedKey('checkin', memberScope), value: JSON.stringify(mergeCheckin(readMergedCheckinRecord(memberScope), gCheckin)) });
    if (gTier && !read('tier_yes_or_yes_v1', null, memberScope)) {
      entries.push({ key: scopedKey('tier_yes_or_yes_v1', memberScope), value: JSON.stringify(gTier) });
    }
    if (gEncore && !read('encore_setlist_v1', null, memberScope)) {
      entries.push({ key: scopedKey('encore_setlist_v1', memberScope), value: JSON.stringify(gEncore) });
    }
    if (hasGuestSeq) {
      const mEntrySeq = read('entry_card_seq_v2', null, memberScope);
      if (entryCardSeqNum(gEntrySeq) > 0) {
        const mergedSeq = Math.max(entryCardSeqNum(mEntrySeq), entryCardSeqNum(gEntrySeq));
        entries.push({ key: scopedKey('entry_card_seq_v2', memberScope), value: JSON.stringify(mergedSeq) });
      } else if (!hasMeaningfulEntryCardSeq(mEntrySeq)) {
        entries.push({ key: scopedKey('entry_card_seq_v2', memberScope), value: JSON.stringify(gEntrySeq) });
      }
    }
    entries.push({ key: mergedFlag, value: String(Date.now()) });
    entries.push({ key: deviceKey('guest_claimed_by'), value: memberScope });

    if (!writeBatch(entries)) {
      return { ok: false, storageError: true, error: '存储写入失败，游客档案合并未完成' };
    }
    state.pendingGuestMerge = false;
    emitChange('import');
    return { ok: true };
  }

  function claimGuestArchive(accept = true) {
    if (!state.loggedIn) return { ok: false, error: '请先登录水友账号' };
    if (!accept) {
      lsSet(`${PREFIX}:merged_guest:${state.scope}`, 'declined');
      state.pendingGuestMerge = false;
      emitChange('identity');
      return { ok: true, declined: true };
    }
    return mergeGuestIntoMember(state.scope, { force: true });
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

  function readMergedCheckinRecord(scope = state.scope) {
    const cur = normalizeCheckin(read('checkin', null, scope));
    const v1 = read('checkin_v1', null, scope) || (scope === 'guest' ? safeParse(lsGet('hm_checkin_v1'), null) : null);
    if (v1 && typeof v1 === 'object' && typeof v1.lastDate === 'string' && v1.lastDate) {
      const today = getTodayKey();
      const newerDay = v1.lastDate > cur.lastDay ? v1.lastDate : cur.lastDay;
      const merged = {
        ...cur,
        lastDay: newerDay,
        streak: Math.max(cur.streak, Math.max(0, Number(v1.streak) || 0)),
        totalDays: Math.max(cur.totalDays, Math.max(0, Number(v1.total) || 0)),
        koiReadyDay: newerDay === today && !cur.koiReadyDay ? today : cur.koiReadyDay
      };
      if (merged.lastDay !== cur.lastDay || merged.streak !== cur.streak || merged.totalDays !== cur.totalDays || merged.koiReadyDay !== cur.koiReadyDay) {
        write('checkin', merged, scope);
      }
      return merged;
    }
    return cur;
  }

  function getCheckin() {
    const today = getTodayKey();
    const data = readMergedCheckinRecord();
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
    const cur = readMergedCheckinRecord();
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
    const bonusDust = 3;
    const bonusXp = 8;
    const curWish = read('wish', null);
    const nextWish = (curWish && typeof curWish === 'object')
      ? Object.assign({}, curWish, { dust: Math.max(0, Number(curWish.dust) || 0) + bonusDust })
      : { dust: bonusDust };
    const saved = writeBatch([
      { key: scopedKey('checkin'), value: JSON.stringify(next) },
      { key: scopedKey('wish'), value: JSON.stringify(nextWish) }
    ]);
    if (!saved) {
      return {
        ok: false,
        already: false,
        storageError: true,
        error: '浏览器存储写入失败（空间不足或无痕模式禁用），本次签到未保存',
        state: getCheckin()
      };
    }
    const snapshot = getCheckin();
    emitChange('checkin');
    return {
      ok: true,
      already: false,
      streak,
      totalDays: next.totalDays,
      bonusDust,
      bonusXp,
      dustApplied: true,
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
    const saved = write('checkin', next);
    if (saved) emitChange('checkin');
    return Object.assign(getCheckin(), { saved });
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
      checkin: readMergedCheckinRecord(),
      tier: read('tier_yes_or_yes_v1', null),
      encore: read('encore_setlist_v1', null),
      entryCardSeq: read('entry_card_seq_v2', null)
    };
    return 'HSM4-' + encodeUtf8Base64(JSON.stringify(payload));
  }

  function isPlainObject(v) {
    return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  }

  function isNonNegFinite(v) {
    return typeof v === 'number' && Number.isFinite(v) && v >= 0;
  }

  function validateBackupPayload(json) {
    if (!isPlainObject(json) || json.v !== 4) {
      return '存档版本不兼容，请确认完整复制了存档码';
    }
    if (json.wish != null) {
      const w = json.wish;
      if (!isPlainObject(w)) return '存档中的小卡数据格式损坏';
      if (w.owned != null && (!Array.isArray(w.owned) || !w.owned.every(id => typeof id === 'string' && id.trim().length > 0 && id.length <= 120))) {
        return '存档中的已收藏卡 ID 格式无效';
      }
      if (w.counts != null) {
        if (!isPlainObject(w.counts)) return '存档中的卡册计数格式无效';
        for (const [k, v] of Object.entries(w.counts)) {
          if (!k || k.length > 120 || !isNonNegFinite(v) || v > 999999) return '存档中的卡册计数超出有效范围';
        }
      }
      for (const f of ['dust', 'total', 'urPity', 'ssrPity', 'sinceLastUr']) {
        if (w[f] != null && (!isNonNegFinite(w[f]) || w[f] > 9999999)) return '存档中的祈愿数值无效';
      }
      if (w.altCards != null && (!Array.isArray(w.altCards) || !w.altCards.every(a => isPlainObject(a) && typeof a.id === 'string' && a.id && typeof a.baseId === 'string' && a.baseId))) {
        return '存档中的异画记录格式无效';
      }
      if (w.albumPages != null && (!Array.isArray(w.albumPages) || !w.albumPages.every(p => isPlainObject(p) && Array.isArray(p.slots) && p.slots.every(s => typeof s === 'string')))) {
        return '存档中的活页卡册格式无效';
      }
      if (w.claimedGifts != null && (!Array.isArray(w.claimedGifts) || !w.claimedGifts.every(g => typeof g === 'string'))) {
        return '存档中的礼物记录格式无效';
      }
    }
    if (json.pet != null) {
      const p = json.pet;
      if (!isPlainObject(p)) return '存档中的桌宠数据格式损坏';
      for (const f of ['xp', 'feeds', 'wipes', 'pats']) {
        if (p[f] != null && (!isNonNegFinite(p[f]) || p[f] > 99999999)) return '存档中的桌宠数值无效';
      }
      if (p.badges != null && (!Array.isArray(p.badges) || !p.badges.every(b => typeof b === 'string'))) {
        return '存档中的徽章列表格式无效';
      }
    }
    if (json.likes != null) {
      const l = json.likes;
      if (!isPlainObject(l)) return '存档中的点赞数据格式损坏';
      for (const sub of ['photos', 'notes']) {
        if (l[sub] != null) {
          if (!isPlainObject(l[sub])) return '存档中的点赞记录格式无效';
          for (const v of Object.values(l[sub])) {
            if (!isNonNegFinite(v)) return '存档中的点赞时间戳无效';
          }
        }
      }
    }
    if (json.checkin != null) {
      const c = json.checkin;
      if (!isPlainObject(c)) return '存档中的签到数据格式损坏';
      if (c.lastDay != null && (typeof c.lastDay !== 'string' || (c.lastDay !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(c.lastDay)))) {
        return '存档中的签到日期格式无效';
      }
      for (const f of ['streak', 'totalDays']) {
        if (c[f] != null && (!isNonNegFinite(c[f]) || c[f] > 99999)) return '存档中的签到天数无效';
      }
    }
    if (json.tier != null && !isPlainObject(json.tier)) {
      return '存档中的舞台排榜数据格式损坏';
    }
    if (json.encore != null && !isPlainObject(json.encore)) {
      return '存档中的返场节目单数据格式损坏';
    }
    if (json.entryCardSeq != null && !isValidEntryCardSeq(json.entryCardSeq)) {
      return '存档中的入坑卡编号格式损坏';
    }
    return '';
  }

  function importBackup(rawCode) {
    const text = String(rawCode || '').trim();
    if (!text.startsWith('HSM4-')) {
      return { ok: false, error: '存档码格式不正确（应以 HSM4- 开头）' };
    }
    try {
      const json = JSON.parse(decodeUtf8Base64(text.slice(5)));
      const err = validateBackupPayload(json);
      if (err) return { ok: false, error: err };
      const entries = [];
      if (json.wish && isPlainObject(json.wish)) entries.push({ key: scopedKey('wish'), value: JSON.stringify(json.wish) });
      if (json.pet && isPlainObject(json.pet)) entries.push({ key: scopedKey('pet'), value: JSON.stringify(json.pet) });
      if (json.likes && isPlainObject(json.likes)) entries.push({ key: scopedKey('likes'), value: JSON.stringify(json.likes) });
      if (json.checkin && isPlainObject(json.checkin)) entries.push({ key: scopedKey('checkin'), value: JSON.stringify(normalizeCheckin(json.checkin)) });
      if (json.tier && isPlainObject(json.tier)) entries.push({ key: scopedKey('tier_yes_or_yes_v1'), value: JSON.stringify(json.tier) });
      if (json.encore && isPlainObject(json.encore)) entries.push({ key: scopedKey('encore_setlist_v1'), value: JSON.stringify(json.encore) });
      if (json.entryCardSeq != null && isValidEntryCardSeq(json.entryCardSeq)) {
        entries.push({ key: scopedKey('entry_card_seq_v2'), value: JSON.stringify(json.entryCardSeq) });
      }
      if (!writeBatch(entries)) {
        return { ok: false, error: '浏览器存储空间不足或已禁用，存档未导入，原有数据已保留' };
      }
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

  let identityReqSeq = 0;

  async function resolveIdentity(opts = {}) {
    const seq = ++identityReqSeq;
    const force = Boolean(opts && opts.force);
    const wasReady = state.ready;
    const prevSig = JSON.stringify([
      state.scope,
      state.loggedIn,
      state.shortLabel,
      state.huyaVerified,
      state.pendingGuestMerge,
      state.identityStatus
    ]);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      let ok = false;
      let data = null;
      const memberUI = window.NNMemberUI;
      if (!force && memberUI && (typeof memberUI.ready === 'function' || typeof memberUI.getState === 'function')) {
        let uiState = null;
        if (typeof memberUI.ready === 'function') {
          uiState = await memberUI.ready();
        } else {
          const cur = memberUI.getState();
          if (cur && cur.loaded) uiState = cur;
        }
        if (seq !== identityReqSeq) return getSnapshot();
        if (uiState && typeof uiState.logged_in === 'boolean') {
          if (uiState.ok !== false) {
            ok = true;
            data = uiState;
          } else {
            state.identityStatus = 'error';
            return getSnapshot();
          }
        }
      }
      if (!ok) {
        const res = await fetch('/api/member/me', {
          credentials: 'same-origin',
          cache: 'no-store',
          signal: controller.signal
        });
        if (seq !== identityReqSeq) return getSnapshot();
        if (res.ok) {
          data = await res.json();
          ok = true;
        }
      }
      if (seq !== identityReqSeq) return getSnapshot();
      if (ok && data) {
        if (data && data.logged_in && data.member && data.member.id != null) {
          const m = data.member;
          const nextScope = 'u_' + String(m.id);
          const nick = String(m.display_name || m.username || ('水友#' + m.id)).trim();
          state.loggedIn = true;
          state.identityStatus = 'member';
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
          state.pendingGuestMerge = false;
          mergeGuestIntoMember(nextScope);
        } else {
          state.loggedIn = false;
          state.identityStatus = 'guest';
          state.scope = 'guest';
          state.member = null;
          state.shortLabel = '游客';
          state.huyaVerified = false;
          state.pendingGuestMerge = false;
          state.label = '游客本地档案';
        }
      } else {
        state.identityStatus = 'error';
      }
    } catch {
      if (seq !== identityReqSeq) return getSnapshot();
      // dev-preview 或网络超时静默降级为游客本地档案，标记状态避免误合并
      state.identityStatus = 'error';
    } finally {
      clearTimeout(timer);
      if (seq === identityReqSeq) {
        state.ready = true;
        emitReady();
        const nextSig = JSON.stringify([
          state.scope,
          state.loggedIn,
          state.shortLabel,
          state.huyaVerified,
          state.pendingGuestMerge,
          state.identityStatus
        ]);
        if (!wasReady || nextSig !== prevSig) {
          emitChange('identity');
        }
      }
    }
    return getSnapshot();
  }

  resolveIdentity();

  return {
    getState: getSnapshot,
    refreshIdentity: resolveIdentity,
    getTodayKey,
    getYesterdayKey,
    read,
    write,
    readDevice,
    writeDevice,
    getCheckin,
    doCheckin,
    consumeKoiDraw,
    hasUnclaimedGuestData,
    claimGuestArchive,
    exportBackup,
    importBackup,
    onReady,
    onChange
  };
})();
