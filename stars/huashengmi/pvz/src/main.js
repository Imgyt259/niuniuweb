// 花生米大战僵尸 · 入口引导、版本化存档、三关演进路由与站内 Shadow DOM 挂载
import { CANVAS, LEVELS, getLevelById } from './model/catalog.js';
import { loadSave, persistSave, recordLevelVictory } from './model/storage.js';
import { buildSpriteDefs } from './art/sprites.js';
import { createHomeScreen } from './ui/homeScreen.js';
import { createChooseScreen } from './ui/chooseScreen.js';
import { createBattleScreen } from './ui/battleScreen.js';
import { createBattleModals } from './ui/battleModals.js';
import { createSfxEngine } from './audio/sfx.js';

export function mountPvzGame(shadowRoot, hostEl) {
  const rootEl = shadowRoot.querySelector('.pvz-root');
  const stageOuter = shadowRoot.getElementById('stage-outer');
  const gameCanvas = shadowRoot.getElementById('game-canvas');
  const svgDefs = shadowRoot.getElementById('svg-defs');
  const sceneLayer = shadowRoot.getElementById('scene-layer');
  const hudLayer = shadowRoot.getElementById('hud-layer');
  const fxLayer = shadowRoot.getElementById('fx-layer');
  const modalLayer = shadowRoot.getElementById('modal-layer');
  const toastEl = shadowRoot.getElementById('toast-tip');
  const mobileTopRail = shadowRoot.getElementById('mobile-top-rail');
  const portraitHint = shadowRoot.getElementById('portrait-hint');
  const dismissPortraitBtn = shadowRoot.getElementById('dismiss-portrait');
  const reopenPortraitBtn = shadowRoot.getElementById('reopen-portrait-hint');

  const params = new URLSearchParams(window.location.search);
  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let saveData = loadSave(prefersReducedMotion);
  const settings = saveData.settings;
  const experiments = {
    expBeatPlant: params.get('exp') === 'beat',
    expRusherEnemy: params.get('exp') === 'rusher',
  };

  const sfx = createSfxEngine(() => settings);
  let selectedDeck = null;
  let activeLevelId = params.get('level') || '1-3';
  let portraitDismissed = false;
  let destroyed = false;

  const getViewportSize = () => {
    const rect = hostEl?.getBoundingClientRect?.();
    const vw = rect && rect.width > 0 ? rect.width : window.innerWidth;
    const vh = rect && rect.height > 0 ? rect.height : window.innerHeight;
    return { vw, vh };
  };

  let { vw: initW, vh: initH } = getViewportSize();
  let lastOrientation = initW >= initH ? 'landscape' : 'portrait';

  function applyMotionPreference() {
    gameCanvas.classList.toggle('reduced-motion', Boolean(settings.reducedMotion));
  }
  applyMotionPreference();

  function updateSettings(patch) {
    Object.assign(settings, patch);
    saveData.settings = settings;
    applyMotionPreference();
    if (!persistSave(saveData) && toastEl) {
      toastEl.textContent = '浏览器存储不可用，本次设置未保存';
      toastEl.classList.add('is-visible');
      setTimeout(() => toastEl.classList.remove('is-visible'), 2400);
    }
  }

  svgDefs.innerHTML = buildSpriteDefs();

  const mount = {
    rootEl,
    shadowRoot,
    sceneLayer,
    hudLayer,
    fxLayer,
    modalLayer,
    toastEl,
    canvasEl: gameCanvas,
    mobileTopRail,
  };

  const battleModals = createBattleModals(mount);
  let currentScreen = null;
  let currentName = '';

  function updateCanvasScale() {
    if (destroyed) return;
    const { vw, vh } = getViewportSize();
    const isCompactLandscape = vh <= 460 && vw > vh;
    const isNarrowPortrait = vw < 600 && vh > vw;
    const nextOrientation = vw >= vh ? 'landscape' : 'portrait';

    rootEl.classList.toggle('is-compact-landscape', isCompactLandscape);

    if (isCompactLandscape && currentName === 'battle') {
      const railH = 74;
      const availH = Math.max(180, vh - railH - 4);
      const availW = vw - 8;
      const scale = Math.max(0.25, Math.min(availW / CANVAS.width, availH / 620));
      const offsetY = -140 * scale;
      gameCanvas.style.transform = `translateY(${offsetY}px) scale(${scale})`;
      stageOuter.style.width = `${CANVAS.width * scale}px`;
      stageOuter.style.height = `${620 * scale}px`;
    } else {
      const padX = 16;
      const padY = 16;
      const scale = Math.max(0.25, Math.min((vw - padX) / CANVAS.width, (vh - padY) / CANVAS.height));
      gameCanvas.style.transform = `scale(${scale})`;
      stageOuter.style.width = `${CANVAS.width * scale}px`;
      stageOuter.style.height = `${CANVAS.height * scale}px`;
    }

    portraitHint.classList.toggle('is-open', isNarrowPortrait && !portraitDismissed);
    reopenPortraitBtn?.classList.toggle('is-visible', isNarrowPortrait && portraitDismissed);

    if (nextOrientation !== lastOrientation) {
      lastOrientation = nextOrientation;
      if (currentName === 'battle' && !battleModals.isOpen()) {
        screens.battle.cancelSelection();
        openPauseDialog();
      }
    }

    if (currentName === 'battle') {
      screens.battle.syncLayout();
    }
  }

  function openPauseDialog(info) {
    if (battleModals.isOpen()) return;
    screens.battle.setPaused(true);
    battleModals.openPause({
      levelName: info?.levelName || screens.battle.getLevelName(),
      triggerEl: info?.triggerEl || screens.battle.getMenuButton(),
      settings,
      onUpdateSettings: updateSettings,
      sfx,
      onResume: () => screens.battle.setPaused(false),
      onRechoose: () => navigate('choose', { levelId: activeLevelId, deck: selectedDeck }),
      onGoHome: () => navigate('home'),
    });
  }

  function openDetailDialog(info) {
    if (battleModals.isOpen()) return;
    screens.battle.setPaused(true);
    battleModals.openDetail({
      focusPlantId: info?.focusPlantId ?? null,
      liveUnit: info?.liveUnit ?? null,
      deck: info?.deck || selectedDeck || [],
      triggerEl: info?.triggerEl,
      onClose: () => screens.battle.setPaused(false),
    });
  }

  function openRealResultDialog(resultEvent) {
    screens.battle.cancelSelection();
    screens.battle.setPaused(true);
    sfx.playResult(Boolean(resultEvent.win));

    const retryDeck =
      Array.isArray(resultEvent.deck) && resultEvent.deck.length === 6
        ? [...resultEvent.deck]
        : selectedDeck;
    selectedDeck = retryDeck;

    const lv = getLevelById(resultEvent.levelId || activeLevelId);
    let saveFailed = false;
    if (resultEvent.win) {
      saveData = recordLevelVictory(saveData, {
        levelIndex: lv.index,
        levelId: lv.id,
        mowersRemaining: resultEvent.mowersRemaining,
      });
      saveFailed = Boolean(saveData?._saveFailed);
    }

    const nextLevel = LEVELS[lv.index + 1] || null;

    battleModals.openResult({
      ...resultEvent,
      preview: false,
      saveFailed,
      hasNextLevel: Boolean(nextLevel),
      nextLevelCode: nextLevel ? nextLevel.id : null,
      onGoHome: () => navigate('home'),
      onPrimaryAction: () => {
        if (resultEvent.win) {
          if (nextLevel) {
            activeLevelId = nextLevel.id;
            navigate('choose', { levelId: nextLevel.id, deck: selectedDeck });
          } else {
            navigate('choose', { levelId: lv.id, deck: selectedDeck });
          }
        } else {
          navigate('battle', { levelId: lv.id, deck: selectedDeck });
        }
      },
    });
  }

  function openPreviewResultDialog(win) {
    screens.battle.cancelSelection();
    screens.battle.setPaused(true);
    battleModals.openResult({
      win,
      preview: true,
      hasNextLevel: false,
      lostLane: win ? null : 3,
      enemyType: null,
      elapsedSec: null,
      laneMowerUsedAt: null,
      mowersRemaining: null,
      usedPlantIds: [],
      onGoHome: () => navigate('home'),
      onPrimaryAction: () => {
        if (win) {
          navigate('choose', { levelId: activeLevelId, deck: selectedDeck });
        } else {
          navigate('battle', { levelId: activeLevelId, deck: selectedDeck });
        }
      },
    });
  }

  const screens = {
    home: createHomeScreen(mount, {
      onStartLevel: (levelId) => {
        sfx.playUi();
        activeLevelId = levelId || '1-1';
        navigate('choose', { levelId: activeLevelId, deck: selectedDeck });
      },
      settings,
      experiments,
      onUpdateSettings: updateSettings,
      onUpdateExperiments: (patch) => Object.assign(experiments, patch),
      getProgress: () => saveData,
      sfx,
    }),
    choose: createChooseScreen(mount, {
      onBackHome: () => {
        sfx.playUi();
        navigate('home');
      },
      onEnterBattle: ({ levelId, deck }) => {
        sfx.playUi();
        activeLevelId = levelId || activeLevelId;
        selectedDeck = [...deck];
        navigate('battle', { levelId: activeLevelId, deck: selectedDeck });
      },
      getSettings: () => settings,
      getExperiments: () => experiments,
    }),
    battle: createBattleScreen(mount, {
      onOpenMenu: (info) => {
        sfx.playUi();
        openPauseDialog(info);
      },
      onOpenDetail: (info) => {
        sfx.playUi();
        openDetailDialog(info);
      },
      onAutoPause: (info) => openPauseDialog(info),
      onBattleEnd: (resultEvent) => openRealResultDialog(resultEvent),
      getSettings: () => settings,
      getExperiments: () => experiments,
      sfx,
    }),
  };

  function navigate(name, payload = null) {
    if (destroyed) return;
    if (currentScreen && typeof currentScreen.destroy === 'function') {
      currentScreen.destroy();
    }
    battleModals.close();
    fxLayer.innerHTML = '';
    modalLayer.innerHTML = '';
    toastEl.textContent = '';
    hudLayer.inert = false;

    if (name === 'pause' || name === 'win' || name === 'lost') {
      currentName = 'battle';
      currentScreen = screens.battle;
      currentScreen.start(payload || { levelId: activeLevelId, deck: selectedDeck });
      updateCanvasScale();
      if (name === 'pause') {
        openPauseDialog();
      } else {
        openPreviewResultDialog(name === 'win');
      }
      return;
    }

    currentName = screens[name] ? name : 'home';
    currentScreen = screens[currentName];
    currentScreen.start(payload || { levelId: activeLevelId, deck: selectedDeck });
    updateCanvasScale();
  }

  const onDismissPortrait = () => {
    portraitDismissed = true;
    portraitHint.classList.remove('is-open');
    reopenPortraitBtn?.classList.add('is-visible');
  };
  const onReopenPortrait = () => {
    portraitDismissed = false;
    portraitHint.classList.add('is-open');
    reopenPortraitBtn?.classList.remove('is-visible');
  };
  const onContextMenu = (e) => {
    e.preventDefault();
    if (currentName === 'battle' && !battleModals.isOpen()) {
      screens.battle.cancelSelection();
    }
  };
  const onKeyDown = (e) => {
    if (destroyed || e.key !== 'Escape') return;
    if (currentName === 'home') {
      screens.home.handleEscape();
      return;
    }
    if (currentName === 'battle') {
      e.preventDefault();
      if (battleModals.isOpen()) {
        battleModals.handleEscape();
        return;
      }
      if (screens.battle.hasSelection()) {
        screens.battle.cancelSelection();
      } else {
        openPauseDialog();
      }
    }
  };

  dismissPortraitBtn?.addEventListener('click', onDismissPortrait);
  reopenPortraitBtn?.addEventListener('click', onReopenPortrait);
  gameCanvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('resize', updateCanvasScale);
  document.addEventListener('keydown', onKeyDown);

  let ro = null;
  if ('ResizeObserver' in window && hostEl) {
    ro = new ResizeObserver(() => requestAnimationFrame(updateCanvasScale));
    ro.observe(hostEl);
  }

  const initialView = params.get('view') || 'home';
  navigate(initialView);

  return {
    resize: updateCanvasScale,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (currentScreen && typeof currentScreen.destroy === 'function') {
        currentScreen.destroy();
      }
      battleModals.close();
      sfx.close?.();
      ro?.disconnect();
      dismissPortraitBtn?.removeEventListener('click', onDismissPortrait);
      reopenPortraitBtn?.removeEventListener('click', onReopenPortrait);
      gameCanvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('resize', updateCanvasScale);
      document.removeEventListener('keydown', onKeyDown);
    },
  };
}
