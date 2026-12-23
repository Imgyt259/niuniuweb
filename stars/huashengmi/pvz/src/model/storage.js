// 花生米大战僵尸 · 版本化本地存档（容错坏档、禁用存储与旧版迁移）

export const SAVE_STORAGE_KEY = 'dewdrop_yard_save_v1';
export const SAVE_VERSION = 1;

export function getScopedSaveKey() {
  try {
    const st = window.HuashengmiProfile?.getState?.();
    if (st?.loggedIn && st.scope && st.scope !== 'guest') {
      return `${SAVE_STORAGE_KEY}:${st.scope}`;
    }
  } catch {}
  return SAVE_STORAGE_KEY;
}

export function createDefaultSave(prefersReducedMotion = false) {
  return {
    version: SAVE_VERSION,
    highestClearedIndex: -1, // -1 未通关, 0 已过 1-1, 1 已过 1-2, 2 已过 1-3
    bestMowersByLevel: {},
    settings: {
      showCardNames: false,
      sfxEnabled: true,
      sfxVolume: 0.65,
      reducedMotion: Boolean(prefersReducedMotion),
    },
  };
}

function clampVolume(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0.65;
  return Math.max(0, Math.min(1, n));
}

export function normalizeSave(raw, prefersReducedMotion = false) {
  const base = createDefaultSave(prefersReducedMotion);
  if (!raw || typeof raw !== 'object') return base;

  // 兼容旧版未带版本号或 version < 1 的记录
  const clearedRaw =
    typeof raw.highestClearedIndex === 'number'
      ? raw.highestClearedIndex
      : typeof raw.cleared === 'number'
      ? raw.cleared - 1
      : -1;
  base.highestClearedIndex = Number.isInteger(clearedRaw)
    ? Math.max(-1, Math.min(2, clearedRaw))
    : -1;

  if (raw.bestMowersByLevel && typeof raw.bestMowersByLevel === 'object') {
    for (const [k, v] of Object.entries(raw.bestMowersByLevel)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 5) {
        base.bestMowersByLevel[k] = Math.floor(v);
      }
    }
  }

  if (raw.settings && typeof raw.settings === 'object') {
    if (typeof raw.settings.showCardNames === 'boolean') {
      base.settings.showCardNames = raw.settings.showCardNames;
    }
    if (typeof raw.settings.sfxEnabled === 'boolean') {
      base.settings.sfxEnabled = raw.settings.sfxEnabled;
    }
    if (raw.settings.sfxVolume !== undefined) {
      base.settings.sfxVolume = clampVolume(raw.settings.sfxVolume);
    }
    if (typeof raw.settings.reducedMotion === 'boolean') {
      base.settings.reducedMotion = raw.settings.reducedMotion;
    }
  }

  return base;
}

export function loadSave(prefersReducedMotion = false) {
  try {
    const text = window.localStorage.getItem(getScopedSaveKey());
    if (!text) return createDefaultSave(prefersReducedMotion);
    const parsed = JSON.parse(text);
    return normalizeSave(parsed, prefersReducedMotion);
  } catch {
    return createDefaultSave(prefersReducedMotion);
  }
}

export function persistSave(saveData) {
  try {
    const clean = normalizeSave(saveData);
    window.localStorage.setItem(getScopedSaveKey(), JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

export function recordLevelVictory(saveData, { levelIndex, levelId, mowersRemaining }) {
  const next = normalizeSave(saveData);
  if (typeof levelIndex === 'number' && levelIndex > next.highestClearedIndex) {
    next.highestClearedIndex = Math.min(2, levelIndex);
  }
  if (levelId && typeof mowersRemaining === 'number' && Number.isFinite(mowersRemaining)) {
    const prev = next.bestMowersByLevel[levelId];
    if (prev === undefined || mowersRemaining > prev) {
      next.bestMowersByLevel[levelId] = Math.max(0, Math.floor(mowersRemaining));
    }
  }
  const saved = persistSave(next);
  Object.defineProperty(next, '_saveFailed', { value: !saved, enumerable: false, configurable: true });
  return next;
}
