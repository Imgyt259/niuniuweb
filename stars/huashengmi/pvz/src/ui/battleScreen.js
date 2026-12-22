// 花生米大战僵尸 · 固定逻辑步解耦 + 节点复用渲染 + 实际网格命中 + pointerId 触控管理
import {
  CANVAS,
  PLANTS,
  ZOMBIES,
  LEVEL_CONFIG,
  INITIAL_BATTLE_SNAPSHOT,
  getLevelById,
  getPlantById,
  getPlantDescription,
  buildLevelDerivedMeta,
} from '../model/catalog.js';
import { buildBattleBackdropSvg, renderIcon } from '../art/sprites.js';
import { createFixedStepClock } from '../engine/fixedLoop.js';

const TOOL_NONE = Object.freeze({ kind: 'none', plantId: null });
const TOOL_SHOVEL = Object.freeze({ kind: 'shovel', plantId: null });
const makePlantTool = (plantId) => ({ kind: 'plant', plantId });

function cellCenter(idx) {
  const row = Math.floor(idx / CANVAS.cols);
  const col = idx % CANVAS.cols;
  return {
    row,
    col,
    x: CANVAS.gridX + col * CANVAS.cellW + CANVAS.cellW * 0.5,
    y: CANVAS.gridY + row * CANVAS.cellH + CANVAS.cellH * 0.5,
  };
}

function buildProjectileSvg(orb) {
  let body = '';
  if (orb.kind === 'star') {
    body = `<path d="M13 3l2.6 5.4 6 .8-4.4 4.2 1.1 5.9L13 16.5l-5.3 2.8 1.1-5.9-4.4-4.2 6-.8Z" fill="${orb.color}" stroke="#472d1c" stroke-width="2.1" stroke-linejoin="round"/>`;
  } else if (orb.kind === 'paw') {
    body = `<ellipse cx="13" cy="15" rx="7" ry="5.5" fill="${orb.color}" stroke="#2f5270" stroke-width="2"/><circle cx="7" cy="9" r="2.6" fill="${orb.color}" stroke="#2f5270" stroke-width="1.6"/><circle cx="13" cy="7" r="2.6" fill="${orb.color}" stroke="#2f5270" stroke-width="1.6"/><circle cx="19" cy="9" r="2.6" fill="${orb.color}" stroke="#2f5270" stroke-width="1.6"/>`;
  } else if (orb.kind === 'note') {
    body = `<path d="M10 19V7l10-3v11" fill="none" stroke="#472d1c" stroke-width="4.5" stroke-linecap="round"/><path d="M10 19V7l10-3v11" fill="none" stroke="${orb.color}" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="7.5" cy="19.5" rx="4" ry="3" fill="${orb.color}" stroke="#472d1c" stroke-width="1.8"/>`;
  } else if (orb.kind === 'beat') {
    body = `<circle cx="13" cy="13" r="8" fill="${orb.color}" stroke="#5c3416" stroke-width="2.4"/><path d="M11 16V9l6-2v7" fill="none" stroke="#5c3416" stroke-width="2.2" stroke-linecap="round"/>`;
  } else {
    body = `<ellipse cx="7" cy="13" rx="6" ry="3.5" fill="${orb.trail}" opacity="0.65"/><circle cx="14" cy="13" r="8.5" fill="${orb.color}" stroke="#472d1c" stroke-width="2.5"/><circle cx="11.5" cy="10.5" r="2.4" fill="#ffffff" opacity="0.85"/>`;
  }
  return `<svg viewBox="0 0 26 26">${body}</svg>`;
}

export function createBattleScreen(
  mount,
  { onOpenMenu, onOpenDetail, onAutoPause, onBattleEnd, getSettings, getExperiments, sfx }
) {
  const { sceneLayer, hudLayer, fxLayer, toastEl, canvasEl, mobileTopRail } = mount;

  let state = null;
  let clock = null;
  let rafId = null;
  let active = false;
  let statusTimer = null;
  let cardCalloutTimer = null;
  let dewDeltaTimer = null;
  let dewDeltaSum = 0;
  let waveAlertTimer = null;
  let longPressTimer = null;
  let longPressPointerId = null;
  let nextUid = 1;
  let dragState = null; // { id, pointerId, startX, startY, active, ghostEl, hoveredCell }
  let suppressNextClick = false;

  // 节点复用缓存（消除每帧 DOM 重建）
  const mowerEls = new Map();
  const zombieEls = new Map();
  const projectileEls = new Map();
  const warningEls = new Map();
  let cardBtnMap = new Map();
  let cellBtnList = [];
  let topToolsRoot = null;

  const uid = (prefix) => `${prefix}-${nextUid++}`;

  function getTopRoot() {
    return topToolsRoot || hudLayer;
  }

  function setBottomCommand(message, autoResetMs = 0, isPlantInfo = false) {
    clearTimeout(statusTimer);
    const labelEl = hudLayer.querySelector('#level-label');
    if (!labelEl) return;
    if (!message) {
      labelEl.textContent = state.levelName;
      labelEl.classList.remove('is-command', 'is-plant-info');
      return;
    }
    labelEl.textContent = message;
    labelEl.classList.add('is-command');
    labelEl.classList.toggle('is-plant-info', Boolean(isPlantInfo));
    if (autoResetMs > 0) {
      statusTimer = setTimeout(() => {
        if (!state) return;
        syncDefaultBottomCommand();
      }, autoResetMs);
    }
  }

  function showCardFunctionInBottomBar(plant, autoResetMs = 0) {
    if (!plant) return;
    const desc = getPlantDescription(plant);
    const text = desc
      ? `${plant.name}（${plant.cost}露珠）：${desc}`
      : `${plant.name} · ${plant.role}（${plant.cost} 露珠 · 冷却 ${plant.cooldown}s）`;
    setBottomCommand(text, autoResetMs, true);
  }

  function syncDefaultBottomCommand() {
    if (!state) return;
    if (state.activeTool.kind === 'shovel') {
      setBottomCommand('铲除模式 · 点击或拖至已种守卫移除');
    } else if (state.activeTool.kind === 'plant') {
      const p = getPlantById(state.activeTool.plantId);
      if (p) setBottomCommand(`${p.name}（${p.role}）· 点击或拖至空地放置`);
    } else {
      setBottomCommand('');
    }
  }

  function showCardCallout(plantId, text) {
    const root = getTopRoot();
    const calloutEl = root.querySelector('#card-callout');
    const cardBtn = cardBtnMap.get(plantId);
    if (!calloutEl || !cardBtn) return;
    clearTimeout(cardCalloutTimer);
    const parentRect = calloutEl.offsetParent?.getBoundingClientRect();
    const cardRect = cardBtn.getBoundingClientRect();
    if (parentRect && parentRect.width) {
      const centerX = cardRect.left + cardRect.width / 2 - parentRect.left;
      const scale =
        calloutEl.offsetParent === hudLayer
          ? CANVAS.width / parentRect.width
          : 1;
      const clamped = Math.max(76, Math.min(620, centerX * scale));
      calloutEl.style.left = `${clamped}px`;
    }
    calloutEl.textContent = text;
    calloutEl.classList.add('is-visible');
    cardCalloutTimer = setTimeout(() => {
      calloutEl.classList.remove('is-visible');
    }, 1500);
  }

  function showDewDelta(amount) {
    const deltaEl = getTopRoot().querySelector('#dew-delta');
    if (!deltaEl) return;
    clearTimeout(dewDeltaTimer);
    dewDeltaSum += amount;
    deltaEl.textContent = `+${dewDeltaSum}`;
    deltaEl.classList.remove('is-visible');
    void deltaEl.offsetWidth;
    deltaEl.classList.add('is-visible');
    dewDeltaTimer = setTimeout(() => {
      deltaEl.classList.remove('is-visible');
      dewDeltaSum = 0;
    }, 950);
  }

  function showWaveAlertPill(text, isUrgent = false) {
    const pillEl = hudLayer.querySelector('#wave-alert-pill');
    if (!pillEl) return;
    clearTimeout(waveAlertTimer);
    pillEl.textContent = text;
    pillEl.classList.toggle('is-urgent', isUrgent);
    pillEl.classList.add('is-visible');
    waveAlertTimer = setTimeout(() => {
      pillEl.classList.remove('is-visible');
    }, 3200);
  }

  function showTip(message) {
    toastEl.textContent = '';
    setBottomCommand(message, message ? 1900 : 0);
  }

  function openPlantDetail(plantId = null, liveUnit = null, triggerEl = null) {
    if (!state || state.ended) return;
    cancelSelection();
    setPaused(true);
    onOpenDetail?.({
      focusPlantId: plantId,
      liveUnit,
      deck: [...state.deck],
      triggerEl: triggerEl || getTopRoot().querySelector('#battle-info-btn'),
    });
  }

  function spawnFloatPop(x, y, text, extraClass = '') {
    const el = document.createElement('div');
    el.className = `float-pop ${extraClass}`.trim();
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    fxLayer.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }

  function spawnBoomRing(x, y) {
    const ring = document.createElement('div');
    ring.className = 'boom-ring';
    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;
    fxLayer.appendChild(ring);
    setTimeout(() => ring.remove(), 550);
  }

  function spawnChewCrumbs(x, y) {
    const colors = ['#9ed450', '#ffe38c', '#6fb03b'];
    for (let i = 0; i < 3; i++) {
      const crumb = document.createElement('span');
      crumb.className = 'chew-crumb';
      const dx = (Math.random() * 34 - 17).toFixed(1);
      const dy = (-12 - Math.random() * 18).toFixed(1);
      crumb.style.left = `${x + (Math.random() * 14 - 7)}px`;
      crumb.style.top = `${y + (Math.random() * 12 - 6)}px`;
      crumb.style.background = colors[i % colors.length];
      crumb.style.setProperty('--dx', `${dx}px`);
      crumb.style.setProperty('--dy', `${dy}px`);
      fxLayer.appendChild(crumb);
      setTimeout(() => crumb.remove(), 420);
    }
  }

  // 以实际 #lawn-grid 矩形换算命中格子（兼容桌面与手机横屏独立缩放，禁止硬编码画布偏移）
  function mapClientToCellIndex(clientX, clientY) {
    const gridEl = hudLayer.querySelector('#lawn-grid');
    if (!gridEl) return -1;
    const rect = gridEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return -1;
    if (
      clientX < rect.left ||
      clientX >= rect.right ||
      clientY < rect.top ||
      clientY >= rect.bottom
    ) {
      return -1;
    }
    const col = Math.floor(((clientX - rect.left) / rect.width) * CANVAS.cols);
    const row = Math.floor(((clientY - rect.top) / rect.height) * CANVAS.rows);
    if (col < 0 || col >= CANVAS.cols || row < 0 || row >= CANVAS.rows) return -1;
    return row * CANVAS.cols + col;
  }

  function clientToLogical(clientX, clientY) {
    const rect = canvasEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: -1, y: -1 };
    return {
      x: ((clientX - rect.left) * CANVAS.width) / rect.width,
      y: ((clientY - rect.top) * CANVAS.height) / rect.height,
    };
  }

  function syncTopRailPlacement() {
    if (!state || !topToolsRoot) return;
    const hostRoot = mount.rootEl || document.body;
    const isCompact = hostRoot.classList.contains('is-compact-landscape');
    const host = isCompact && mobileTopRail ? mobileTopRail : hudLayer.querySelector('#tools-slot');
    if (host && topToolsRoot.parentElement !== host) {
      host.appendChild(topToolsRoot);
    }
  }

  // 一次性构建卡槽与工具按钮 DOM，后续跨秒与选中仅局部更新节点，保持焦点与长按连续
  function mountTrayOnce() {
    cardBtnMap = new Map();
    const showNames = getSettings ? getSettings().showCardNames : false;

    const wrap = document.createElement('div');
    wrap.className = 'battle-top-controls';
    wrap.innerHTML = `
      <div id="card-tray" class="wood-frame">
        <div id="dew-bank" aria-label="当前幸福露珠 ${state.cash}">
          ${renderIcon('drop', 'dew-icon')}
          <b class="dew-count">${state.cash}</b>
          <span id="dew-delta" class="dew-delta" aria-hidden="true"></span>
        </div>
      </div>
      <div id="card-callout" class="card-callout" role="status" aria-live="polite"></div>
      <button
        type="button"
        class="shovel-btn"
        data-tool="shovel"
        title="铲除植物"
        aria-label="铲除植物"
        aria-pressed="false"
      >
        ${renderIcon('spade')}
      </button>
      <button
        type="button"
        id="battle-info-btn"
        class="info-tool-btn"
        title="查看守卫与来敌详情（暂停）"
        aria-label="查看详情"
      >
        <strong>?</strong>
        <span>详情</span>
      </button>
      <button type="button" id="menu-btn" class="stone-btn" aria-label="打开菜单">菜单</button>
    `;

    const trayEl = wrap.querySelector('#card-tray');
    for (const plantId of state.deck) {
      const plant = PLANTS[plantId];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seed-card';
      btn.dataset.cardId = String(plantId);
      btn.title = `${plant.name} · ${plant.cost}露珠（${plant.role}）`;
      btn.innerHTML = `
        ${renderIcon(plant.key, 'card-art')}
        ${showNames ? `<span class="card-badge-name">${plant.name}</span>` : ''}
        <span class="card-state-tag" hidden></span>
        <span class="card-cost">${plant.cost}</span>
        <span class="cooldown-mask" hidden></span>
      `;

      btn.addEventListener('mouseenter', () => {
        if (!dragState?.active) {
          showCardFunctionInBottomBar(plant);
        }
      });
      btn.addEventListener('mouseleave', () => {
        if (!dragState?.active) syncDefaultBottomCommand();
      });
      btn.addEventListener('click', () => {
        if (suppressNextClick) {
          suppressNextClick = false;
          return;
        }
        handleSelectCard(plantId);
      });
      btn.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        // 仅手机/触控端长按上方植物卡时在下方栏展示植物功能，电脑鼠标端不触发长按
        if (e.pointerType !== 'mouse') {
          clearTimeout(longPressTimer);
          longPressPointerId = e.pointerId;
          longPressTimer = setTimeout(() => {
            if (!dragState?.active && longPressPointerId === e.pointerId) {
              suppressNextClick = true;
              cleanupDrag();
              showCardFunctionInBottomBar(plant, 4200);
            }
          }, 350);
        }
        beginToolDrag(e, makePlantTool(plantId));
      });
      const stopPress = (e) => {
        if (longPressPointerId === e.pointerId) {
          clearTimeout(longPressTimer);
          longPressPointerId = null;
        }
      };
      btn.addEventListener('pointerup', stopPress);
      btn.addEventListener('pointercancel', stopPress);

      trayEl.appendChild(btn);
      cardBtnMap.set(plantId, btn);
    }

    const shovelBtn = wrap.querySelector('[data-tool="shovel"]');
    shovelBtn?.addEventListener('click', () => {
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }
      handleSelectShovel();
    });
    shovelBtn?.addEventListener('pointerdown', (e) => beginToolDrag(e, TOOL_SHOVEL));

    wrap.querySelector('#battle-info-btn')?.addEventListener('click', (e) => {
      const focusId = state.activeTool.kind === 'plant' ? state.activeTool.plantId : null;
      openPlantDetail(focusId, null, e.currentTarget);
    });

    wrap.querySelector('#menu-btn')?.addEventListener('click', (e) => {
      cancelSelection();
      setPaused(true);
      onOpenMenu?.({
        levelName: state.levelName,
        triggerEl: e.currentTarget,
      });
    });

    topToolsRoot = wrap;
    syncTopRailPlacement();
    patchTray();
  }

  // 局部更新卡槽状态（不重建节点，保持选中、焦点与长按连续）
  function patchTray() {
    if (!state || !topToolsRoot) return;
    const bankEl = topToolsRoot.querySelector('#dew-bank');
    const countEl = bankEl?.querySelector('.dew-count');
    if (countEl && countEl.textContent !== String(state.cash)) {
      countEl.textContent = String(state.cash);
      bankEl.setAttribute('aria-label', `当前幸福露珠 ${state.cash}`);
    }

    for (const plantId of state.deck) {
      const btn = cardBtnMap.get(plantId);
      if (!btn) continue;
      const plant = getPlantById(plantId);
      if (!plant) continue;
      const cd = state.locks[plantId] || 0;
      const cdSec = Math.ceil(cd);
      const unaffordable = plant.cost > state.cash;
      const selected = state.activeTool.kind === 'plant' && state.activeTool.plantId === plantId;

      btn.classList.toggle('is-selected', selected);
      btn.classList.toggle('is-unaffordable', unaffordable);
      btn.classList.toggle('is-cooling', cd > 0);
      btn.setAttribute('aria-pressed', String(selected));
      btn.setAttribute(
        'aria-label',
        `${plant.name}，消耗${plant.cost}露珠${cdSec > 0 ? `，冷却还剩${cdSec}秒` : ''}`
      );

      const tagEl = btn.querySelector('.card-state-tag');
      if (tagEl) {
        if (selected) {
          tagEl.hidden = false;
          tagEl.className = 'card-state-tag is-sel';
          tagEl.textContent = '已选';
        } else if (unaffordable && cd <= 0) {
          tagEl.hidden = false;
          tagEl.className = 'card-state-tag is-lack';
          tagEl.textContent = '缺露珠';
        } else {
          tagEl.hidden = true;
        }
      }

      const maskEl = btn.querySelector('.cooldown-mask');
      if (maskEl) {
        if (cd > 0) {
          const pct = Math.min(100, Math.max(18, (cd / plant.cooldown) * 100));
          maskEl.hidden = false;
          maskEl.style.height = `${pct}%`;
          maskEl.textContent = `${cdSec}s`;
        } else {
          maskEl.hidden = true;
        }
      }
    }

    const shovelBtn = topToolsRoot.querySelector('[data-tool="shovel"]');
    if (shovelBtn) {
      const isShovel = state.activeTool.kind === 'shovel';
      shovelBtn.classList.toggle('is-selected', isShovel);
      shovelBtn.setAttribute('aria-pressed', String(isShovel));
    }
  }

  // 一次性构建 45 格草坪 DOM，后续仅局部更新变动格
  function mountLawnOnce() {
    const gridEl = hudLayer.querySelector('#lawn-grid');
    if (!gridEl) return;
    gridEl.innerHTML = '';
    cellBtnList = [];

    for (let idx = 0; idx < CANVAS.rows * CANVAS.cols; idx++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lawn-cell';
      btn.dataset.cellIndex = String(idx);
      btn.innerHTML = `
        <span class="plant-unit" hidden></span>
        <span class="beat-pips" hidden><i></i><i></i><i></i><i></i><i></i><i></i></span>
        <span class="unit-hp-bar" hidden><i></i></span>
        <span class="ghost-preview" hidden></span>
        <span class="cell-invalid-tag" hidden></span>
      `;

      btn.addEventListener('mouseenter', () => {
        const unit = state.placed[idx];
        if (unit && !dragState?.active && state.activeTool.kind === 'none') {
          const p = getPlantById(unit.plantId);
          setBottomCommand(`${p.name} · 生命 ${Math.max(0, Math.ceil(unit.hp))}/${unit.maxHp}`);
        }
      });
      btn.addEventListener('mouseleave', () => {
        if (!dragState?.active && state.activeTool.kind === 'none') syncDefaultBottomCommand();
      });
      btn.addEventListener('click', () => {
        if (suppressNextClick) {
          suppressNextClick = false;
          return;
        }
        handleCellClick(idx);
      });

      gridEl.appendChild(btn);
      cellBtnList.push(btn);
    }
    patchLawn();
  }

  function patchLawn() {
    const gridEl = hudLayer.querySelector('#lawn-grid');
    if (!gridEl || !state) return;

    const isPlanting = state.activeTool.kind === 'plant';
    const isShoveling = state.activeTool.kind === 'shovel';
    gridEl.className = isPlanting ? 'mode-plant' : isShoveling ? 'mode-shovel' : '';

    for (let idx = 0; idx < cellBtnList.length; idx++) {
      const btn = cellBtnList[idx];
      const rowIdx = Math.floor(idx / CANVAS.cols);
      const laneOpen = state.activeRowSet.has(rowIdx);
      const unit = state.placed[idx];
      const hasPlant = Boolean(unit);
      const row = rowIdx + 1;
      const col = (idx % CANVAS.cols) + 1;
      const plant = hasPlant ? getPlantById(unit.plantId) : null;

      btn.classList.toggle('is-lane-locked', !laneOpen);
      btn.classList.toggle(
        'is-valid',
        laneOpen && ((isPlanting && !hasPlant) || (isShoveling && hasPlant))
      );
      btn.classList.toggle(
        'is-invalid',
        !laneOpen ? isPlanting || isShoveling : (isPlanting && hasPlant) || (isShoveling && !hasPlant)
      );
      btn.setAttribute(
        'aria-label',
        !laneOpen
          ? `第${row}行第${col}列 本关未开放`
          : `第${row}行第${col}列 ${hasPlant ? plant.name : '空地'}`
      );

      const unitEl = btn.querySelector('.plant-unit');
      if (hasPlant && plant) {
        if (unitEl.dataset.plantKey !== plant.key) {
          unitEl.dataset.plantKey = plant.key;
          unitEl.innerHTML = renderIcon(plant.key);
        }
        unitEl.hidden = false;
        unitEl.classList.toggle('is-charging', plant.mechanics?.kind === 'instant_burst');
        unitEl.classList.toggle('is-bitten', unit.bittenFlash > 0);
      } else {
        unitEl.hidden = true;
        delete unitEl.dataset.plantKey;
      }

      // 节拍米 6 段命中进度刻度
      const pipsEl = btn.querySelector('.beat-pips');
      if (hasPlant && plant?.mechanics?.hitsPerDrop) {
        pipsEl.hidden = false;
        const count = unit.hitProgress || 0;
        pipsEl.dataset.progress = String(count);
        [...pipsEl.children].forEach((dot, i) => {
          dot.classList.toggle('is-lit', i < count);
        });
      } else {
        pipsEl.hidden = true;
      }

      const hpBar = btn.querySelector('.unit-hp-bar');
      if (hasPlant && unit.hp < unit.maxHp) {
        hpBar.hidden = false;
        hpBar.firstElementChild.style.width = `${Math.max(0, Math.round((unit.hp / unit.maxHp) * 100))}%`;
      } else {
        hpBar.hidden = true;
      }

      const ghostEl = btn.querySelector('.ghost-preview');
      if (laneOpen && isPlanting && !hasPlant) {
        const ghostKey = getPlantById(state.activeTool.plantId)?.key;
        if (ghostKey && ghostEl.dataset.ghostKey !== ghostKey) {
          ghostEl.dataset.ghostKey = ghostKey;
          ghostEl.innerHTML = renderIcon(ghostKey);
        }
        ghostEl.hidden = !ghostKey;
      } else {
        ghostEl.hidden = true;
      }

      const invEl = btn.querySelector('.cell-invalid-tag');
      if (!laneOpen && (isPlanting || isShoveling)) {
        invEl.hidden = false;
        invEl.textContent = '未开放';
      } else if (isPlanting && hasPlant) {
        invEl.hidden = false;
        invEl.textContent = '已占用';
      } else if (isShoveling && !hasPlant) {
        invEl.hidden = false;
        invEl.textContent = '空地';
      } else {
        invEl.hidden = true;
      }
    }
  }

  // 按实体 ID 复用 #actors-layer 节点，消除每帧整层重建 DOM
  function renderActors() {
    const actorsEl = hudLayer.querySelector('#actors-layer');
    if (!actorsEl || !state) return;

    // 1. 小推车复用
    const activeMowers = new Set();
    for (const m of state.mowers) {
      if (m.state === 'gone') continue;
      const key = `m-${m.row}`;
      activeMowers.add(key);
      let el = mowerEls.get(key);
      if (!el) {
        el = document.createElement('div');
        el.className = 'mower-actor';
        el.innerHTML = renderIcon('mower');
        actorsEl.appendChild(el);
        mowerEls.set(key, el);
      }
      const y = CANVAS.gridY + m.row * CANVAS.cellH + 8;
      el.style.left = `${m.x.toFixed(1)}px`;
      el.style.top = `${y}px`;
      el.classList.toggle('is-running', m.state === 'running');
    }
    for (const [key, el] of mowerEls) {
      if (!activeMowers.has(key)) {
        el.remove();
        mowerEls.delete(key);
      }
    }

    // 2. 僵尸节点按 ID 复用（同一僵尸连续帧保持同一 DOM 引用）
    const activeZombies = new Set();
    for (const z of state.zombies) {
      activeZombies.add(z.id);
      let el = zombieEls.get(z.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'enemy-actor';
        el.dataset.enemyId = z.id;
        el.style.width = '96px';
        el.style.height = '122px';
        el.innerHTML = `
          <span class="enemy-hp-bar" hidden><i></i></span>
          <span class="enemy-dmg-mark" aria-hidden="true" hidden></span>
          <span class="rusher-ring" aria-hidden="true" hidden></span>
          ${renderIcon(z.sprite)}
        `;
        actorsEl.appendChild(el);
        zombieEls.set(z.id, el);
      }
      const hpRatio = z.hp / z.maxHp;
      const dmgTier = hpRatio <= 0.33 ? 2 : hpRatio <= 0.66 ? 1 : 0;
      const y = CANVAS.gridY + z.row * CANVAS.cellH - 18;
      el.style.left = `${z.x.toFixed(1)}px`;
      el.style.top = `${y}px`;
      el.dataset.dmgTier = String(dmgTier);
      el.dataset.rusherState = z.rusherState || '';
      el.classList.toggle('is-chilled', z.chilled > 0);
      el.classList.toggle('is-hit', z.hitFlash > 0);
      el.classList.toggle('is-eating', z.eating);
      el.classList.toggle('is-dmg-1', dmgTier === 1);
      el.classList.toggle('is-dmg-2', dmgTier === 2);
      el.classList.toggle('is-rusher-charge', z.rusherState === 'charge');
      el.classList.toggle('is-rusher-sprint', z.rusherState === 'sprint');

      const ringEl = el.querySelector('.rusher-ring');
      if (ringEl) {
        ringEl.hidden = z.rusherState !== 'charge' && z.rusherState !== 'sprint';
      }

      const hpBar = el.querySelector('.enemy-hp-bar');
      if (z.hp < z.maxHp) {
        hpBar.hidden = false;
        hpBar.firstElementChild.style.width = `${Math.max(0, Math.round(hpRatio * 100))}%`;
      } else {
        hpBar.hidden = true;
      }

      const dmgMark = el.querySelector('.enemy-dmg-mark');
      if (dmgTier === 2) {
        dmgMark.hidden = false;
        dmgMark.className = 'enemy-dmg-mark is-heavy';
        dmgMark.textContent = '✕✕';
      } else if (dmgTier === 1) {
        dmgMark.hidden = false;
        dmgMark.className = 'enemy-dmg-mark';
        dmgMark.textContent = '✕';
      } else {
        dmgMark.hidden = true;
      }
    }
    for (const [id, el] of zombieEls) {
      if (!activeZombies.has(id)) {
        el.remove();
        zombieEls.delete(id);
      }
    }

    // 3. 投射物按 ID 复用
    const activeOrbs = new Set();
    for (const orb of state.projectiles) {
      activeOrbs.add(orb.id);
      let el = projectileEls.get(orb.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'projectile-orb';
        el.style.width = '26px';
        el.style.height = '26px';
        el.innerHTML = buildProjectileSvg(orb);
        actorsEl.appendChild(el);
        projectileEls.set(orb.id, el);
      }
      el.style.left = `${(orb.x - 13).toFixed(1)}px`;
      el.style.top = `${(orb.y - 13).toFixed(1)}px`;
    }
    for (const [id, el] of projectileEls) {
      if (!activeOrbs.has(id)) {
        el.remove();
        projectileEls.delete(id);
      }
    }

    // 4. 右侧入口预警路标按行复用
    for (const row of state.warningLanes) {
      if (!warningEls.has(row)) {
        const el = document.createElement('div');
        el.className = 'lane-warning-badge';
        el.dataset.warnRow = String(row + 1);
        el.style.top = `${CANVAS.gridY + row * CANVAS.cellH + 34}px`;
        el.setAttribute('aria-label', `第${row + 1}路来敌预警`);
        el.textContent = '!';
        actorsEl.appendChild(el);
        warningEls.set(row, el);
      }
    }
    for (const [row, el] of warningEls) {
      if (!state.warningLanes.has(row)) {
        el.remove();
        warningEls.delete(row);
      }
    }
  }

  function renderDrops() {
    const dropsEl = hudLayer.querySelector('#drops-layer');
    if (!dropsEl || !state) return;

    const existing = new Map(
      [...dropsEl.querySelectorAll('.dew-token')].map((el) => [el.dataset.tokenId, el])
    );
    const activeIds = new Set(state.tokens.map((t) => t.id));

    for (const [id, el] of existing) {
      if (!activeIds.has(id)) el.remove();
    }

    for (const tok of state.tokens) {
      let btn = existing.get(tok.id);
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dew-token';
        btn.dataset.tokenId = tok.id;
        btn.setAttribute('aria-label', `收集 ${tok.amount} 露珠`);
        btn.innerHTML = renderIcon('drop');
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          handleGrabToken(tok.id);
        });
        dropsEl.appendChild(btn);
      }
      btn.style.left = `${tok.x.toFixed(1)}px`;
      btn.style.top = `${tok.y.toFixed(1)}px`;
      btn.classList.toggle('is-fading', tok.ttl < 3);
    }
  }

  function updateWaveHud() {
    const waveTextEl = hudLayer.querySelector('#wave-text');
    const fillEl = hudLayer.querySelector('#wave-fill');
    if (waveTextEl) {
      const nextText =
        state.spawnCursor >= state.spawnSchedule.length && state.zombies.length > 0
          ? `清场中 · 剩余 ${state.zombies.length}`
          : `第 ${state.waveCurrent} / ${state.levelMeta.waveCount} 波`;
      if (waveTextEl.textContent !== nextText) waveTextEl.textContent = nextText;
    }
    if (fillEl) {
      fillEl.style.width = `${Math.min(100, state.progressPct).toFixed(2)}%`;
    }
  }

  function pulseDewBank() {
    const countEl = getTopRoot().querySelector('#dew-bank .dew-count');
    if (!countEl) return;
    countEl.classList.remove('pulse');
    void countEl.offsetWidth;
    countEl.classList.add('pulse');
    setTimeout(() => countEl.classList.remove('pulse'), 180);
  }

  function handleSelectCard(plantId) {
    const plant = getPlantById(plantId);
    if (!plant) return;
    const cd = state.locks[plantId] || 0;

    if (cd > 0) {
      showCardCallout(plantId, `冷却还需 ${Math.ceil(cd)}s`);
      return;
    }
    if (plant.cost > state.cash) {
      showCardCallout(plantId, `差 ${plant.cost - state.cash} 露珠`);
      return;
    }

    const isSame = state.activeTool.kind === 'plant' && state.activeTool.plantId === plantId;
    state.activeTool = isSame ? TOOL_NONE : makePlantTool(plantId);
    patchTray();
    patchLawn();
    syncDefaultBottomCommand();
  }

  function handleSelectShovel() {
    state.activeTool = state.activeTool.kind === 'shovel' ? TOOL_NONE : TOOL_SHOVEL;
    patchTray();
    patchLawn();
    syncDefaultBottomCommand();
  }

  function handleGrabToken(tokenId) {
    const idx = state.tokens.findIndex((t) => t.id === tokenId);
    if (idx < 0) return;
    const tok = state.tokens[idx];
    state.tokens.splice(idx, 1);
    state.cash += tok.amount;
    sfx?.playDew();

    patchTray();
    renderDrops();
    showDewDelta(tok.amount);
    pulseDewBank();
  }

  function handleCellClick(cellIdx) {
    const rowIdx = Math.floor(cellIdx / CANVAS.cols);
    if (!state.activeRowSet.has(rowIdx)) {
      showTip('本关该路线未开放，请部署在开放草坪上');
      return;
    }
    const existing = state.placed[cellIdx];

    if (state.activeTool.kind === 'shovel') {
      if (!existing) {
        showTip('这里没有可铲除的植物');
        return;
      }
      const removed = getPlantById(existing.plantId);
      delete state.placed[cellIdx];
      state.activeTool = TOOL_NONE;
      sfx?.playShovel();
      showTip(`已铲除 ${removed?.name || '守卫'}`);
      patchTray();
      patchLawn();
      return;
    }

    if (state.activeTool.kind !== 'plant') {
      showTip(existing ? `${getPlantById(existing.plantId)?.name} · 正在守卫` : '先点选上方种子卡');
      return;
    }

    if (existing) {
      showTip('这格已经有植物了');
      return;
    }

    const plant = getPlantById(state.activeTool.plantId);
    if (!plant) return;
    if (plant.cost > state.cash) {
      showCardCallout(plant.id, `差 ${plant.cost - state.cash} 露珠`);
      state.activeTool = TOOL_NONE;
      patchTray();
      patchLawn();
      syncDefaultBottomCommand();
      return;
    }

    const m = plant.mechanics || {};
    const initialActionTimer =
      m.kind === 'producer'
        ? m.firstProduceSec
        : m.kind === 'instant_burst'
        ? m.fuseSec
        : m.initialFireDelaySec ?? 0.65;

    state.placed[cellIdx] = {
      plantId: plant.id,
      hp: plant.hp,
      maxHp: plant.hp,
      hitProgress: 0,
      bittenFlash: 0,
      actionTimer: initialActionTimer,
    };
    state.usedPlantIds.add(plant.id);
    state.cash -= plant.cost;
    state.locks[plant.id] = plant.cooldown;
    state.activeTool = TOOL_NONE;
    sfx?.playPlant();
    patchTray();
    patchLawn();
    syncDefaultBottomCommand();
  }

  function clearDragHighlight() {
    for (const el of cellBtnList) el.classList.remove('is-drag-over');
  }

  function cleanupDrag() {
    if (!dragState) return;
    dragState.ghostEl?.remove();
    clearDragHighlight();
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', onDragEnd);
    window.removeEventListener('pointercancel', onDragCancel);
    dragState = null;
  }

  function beginToolDrag(e, tool) {
    if (e.button !== 0 || !state || state.paused || state.ended) return;
    if (tool.kind === 'plant') {
      const plant = getPlantById(tool.plantId);
      if (!plant || (state.locks[tool.plantId] || 0) > 0 || plant.cost > state.cash) return;
    }

    cleanupDrag();
    dragState = {
      tool,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      ghostEl: null,
      hoveredCell: -1,
    };
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragEnd);
    window.addEventListener('pointercancel', onDragCancel);
  }

  function onDragMove(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (!dragState.active) {
      if (Math.hypot(dx, dy) < 8) return;
      clearTimeout(longPressTimer);
      longPressPointerId = null;
      dragState.active = true;
      state.activeTool = dragState.tool;
      patchTray();
      patchLawn();
      syncDefaultBottomCommand();

      const ghost = document.createElement('div');
      ghost.className = 'drag-ghost';
      const iconKey =
        dragState.tool.kind === 'shovel' ? 'spade' : getPlantById(dragState.tool.plantId)?.key;
      ghost.innerHTML = renderIcon(iconKey || 'p0');
      fxLayer.appendChild(ghost);
      dragState.ghostEl = ghost;
    }

    const pos = clientToLogical(e.clientX, e.clientY);
    if (dragState.ghostEl) {
      dragState.ghostEl.style.left = `${pos.x}px`;
      dragState.ghostEl.style.top = `${pos.y}px`;
    }

    const cellIdx = mapClientToCellIndex(e.clientX, e.clientY);
    if (cellIdx !== dragState.hoveredCell) {
      clearDragHighlight();
      dragState.hoveredCell = cellIdx;
      if (cellIdx >= 0 && cellBtnList[cellIdx]) {
        cellBtnList[cellIdx].classList.add('is-drag-over');
      }
    }
  }

  function onDragEnd(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const wasActive = dragState.active;
    const tool = dragState.tool;
    cleanupDrag();

    if (!wasActive) return;
    suppressNextClick = true;
    setTimeout(() => {
      suppressNextClick = false;
    }, 60);

    const cellIdx = mapClientToCellIndex(e.clientX, e.clientY);
    if (cellIdx >= 0) {
      state.activeTool = tool;
      handleCellClick(cellIdx);
    } else {
      state.activeTool = TOOL_NONE;
      patchTray();
      patchLawn();
      syncDefaultBottomCommand();
    }
  }

  function onDragCancel(e) {
    if (!dragState || (e && e.pointerId !== dragState.pointerId)) return;
    const wasActive = dragState.active;
    cleanupDrag();
    if (wasActive) {
      state.activeTool = TOOL_NONE;
      patchTray();
      patchLawn();
      syncDefaultBottomCommand();
    }
  }

  function cancelSelection() {
    clearTimeout(longPressTimer);
    longPressPointerId = null;
    cleanupDrag();
    if (state && state.activeTool.kind !== 'none') {
      state.activeTool = TOOL_NONE;
      patchTray();
      patchLawn();
      syncDefaultBottomCommand();
    }
  }

  function spawnDewToken(x, y, targetY, amount = LEVEL_CONFIG.dewdropValue) {
    state.tokens.push({
      id: uid('dew'),
      x,
      y,
      targetY,
      amount,
      ttl: 14,
    });
    state.dirtyDrops = true;
  }

  function spawnZombie(typeKey, row) {
    const def = ZOMBIES[typeKey] || ZOMBIES.basic;
    const isRusher = typeKey === 'rusher';
    state.zombies.push({
      id: uid('zom'),
      type: typeKey,
      sprite: def.id,
      row,
      x: CANVAS.width - 52,
      hp: def.hp,
      maxHp: def.hp,
      speed: def.speed,
      biteDps: def.biteDps,
      chilled: 0,
      moveSlowMultiplier: 1,
      biteSlowMultiplier: 1,
      hitFlash: 0,
      eating: false,
      chompTimer: 0.12,
      rusherState: isRusher ? 'walk' : '',
      rusherTimer: isRusher ? 4.5 : 0,
    });
  }

  function fireProjectile(plantId, sourceCellIdx, row, x, y) {
    const m = getPlantById(plantId)?.mechanics;
    if (!m || m.kind !== 'shooter') return;
    state.projectiles.push({
      id: uid('orb'),
      row,
      sourceCellIdx,
      x: x + (m.projectileKind === 'paw' || m.projectileKind === 'note' ? 26 : 28),
      y: y - (m.projectileKind === 'note' || m.splashDamage ? 6 : 4),
      vx: m.projectileSpeed,
      damage: m.damage,
      splash: m.splashDamage || 0,
      splashRadiusPx: m.splashRadiusPx || 0,
      chill: m.chillDurationSec || 0,
      moveSlowMultiplier: m.moveSlowMultiplier || 1,
      biteSlowMultiplier: m.biteSlowMultiplier || 1,
      knockback: m.knockbackPx || 0,
      hitsPerDrop: m.hitsPerDrop || 0,
      dropAmount: m.dropAmount || 0,
      kind: m.projectileKind,
      color: m.color,
      trail: m.trail,
      pierce: m.pierce || 1,
      hitIds: new Set(),
    });
  }

  function dispatchResultOnce(payload) {
    if (!state || state.resultDispatched) return;
    state.resultDispatched = true;
    state.ended = true;
    clock?.setPaused(true);
    onBattleEnd?.({
      ...payload,
      levelId: state.levelConfig.id,
      levelIndex: state.levelConfig.index,
      elapsedSec: Number(state.elapsed.toFixed(2)),
      mowersRemaining: state.mowers.filter((m) => m.state === 'ready').length,
      totalMowers: state.mowers.length,
      usedPlantIds: [...state.usedPlantIds],
      deck: [...state.deck],
      preview: false,
    });
  }

  // 纯逻辑步更新（与 DOM 绘制完全解耦）
  function stepSimulation(dt) {
    if (!state || state.paused || state.ended) return;

    state.elapsed += dt;

    // 1. 卡片冷却递减
    for (const key of Object.keys(state.locks)) {
      if (state.locks[key] > 0) {
        const prevSec = Math.ceil(state.locks[key]);
        state.locks[key] = Math.max(0, state.locks[key] - dt);
        if (Math.ceil(state.locks[key]) !== prevSec) state.dirtyTray = true;
      }
    }

    // 2. 天空自然掉落幸福露珠（仅落在当前关开放行范围内）
    state.skyDropTimer -= dt;
    if (state.skyDropTimer <= 0) {
      state.skyDropTimer = state.levelConfig.skyDropInterval;
      const dropX = CANVAS.gridX + 40 + Math.random() * (CANVAS.cols * CANVAS.cellW - 110);
      const minRow = state.levelMeta.activeRows[0];
      const maxRow = state.levelMeta.activeRows[state.levelMeta.activeRows.length - 1];
      const minY = CANVAS.gridY + minRow * CANVAS.cellH + 24;
      const maxY = CANVAS.gridY + (maxRow + 1) * CANVAS.cellH - 54;
      const targetY = minY + Math.random() * Math.max(20, maxY - minY);
      spawnDewToken(dropX, 118, targetY, state.levelConfig.dewdropValue);
    }

    // 3. 更新露珠下落与过期
    for (let i = state.tokens.length - 1; i >= 0; i--) {
      const tok = state.tokens[i];
      if (tok.y < tok.targetY) {
        tok.y = Math.min(tok.targetY, tok.y + 85 * dt);
        state.dirtyDrops = true;
      }
      const prevFading = tok.ttl < 3;
      tok.ttl -= dt;
      if (tok.ttl <= 0) {
        state.tokens.splice(i, 1);
        state.dirtyDrops = true;
      } else if (!prevFading && tok.ttl < 3) {
        state.dirtyDrops = true;
      }
    }

    // 4. 提前 3 秒入口预警 + 波次刷怪与进度更新
    state.warningLanes.clear();
    for (let i = state.spawnCursor; i < state.spawnSchedule.length; i++) {
      const upcoming = state.spawnSchedule[i];
      const dtAhead = upcoming.time - state.elapsed;
      if (dtAhead > 3.0) break;
      if (dtAhead > 0) {
        state.warningLanes.add(upcoming.row);
        if (upcoming.banner && !state.warnedWaves.has(upcoming.wave)) {
          state.warnedWaves.add(upcoming.wave);
          const warnText =
            upcoming.wave === state.levelMeta.waveCount
              ? '最终波 3 秒后来袭！'
              : `第 ${upcoming.wave} 波 3 秒后来袭！`;
          showWaveAlertPill(warnText, true);
        }
      }
    }

    while (
      state.spawnCursor < state.spawnSchedule.length &&
      state.elapsed >= state.spawnSchedule[state.spawnCursor].time
    ) {
      const item = state.spawnSchedule[state.spawnCursor++];
      if (item.wave > state.waveCurrent) state.waveCurrent = item.wave;
      if (item.banner && !state.announcedWaves.has(item.wave)) {
        state.announcedWaves.add(item.wave);
        showWaveAlertPill(item.banner, true);
      }
      spawnZombie(item.type, item.row);
    }
    state.progressPct =
      state.spawnSchedule.length > 0
        ? (state.spawnCursor / state.spawnSchedule.length) * 100
        : 100;

    // 5. 我方花生米守卫行为
    for (const [idxStr, unit] of Object.entries(state.placed)) {
      const idx = Number(idxStr);
      const pos = cellCenter(idx);
      if (unit.bittenFlash > 0) {
        unit.bittenFlash = Math.max(0, unit.bittenFlash - dt);
        if (unit.bittenFlash === 0) state.dirtyLawn = true;
      }
      unit.actionTimer -= dt;
      if (unit.actionTimer > 0) continue;

      const m = getPlantById(unit.plantId)?.mechanics;
      if (!m) continue;

      if (m.kind === 'producer') {
        unit.actionTimer = m.produceIntervalSec;
        spawnDewToken(
          pos.x - 20 + (Math.random() * 24 - 12),
          pos.y - 26,
          pos.y + 8,
          m.produceAmount
        );
      } else if (m.kind === 'instant_burst') {
        sfx?.playBoom();
        spawnBoomRing(pos.x, pos.y);
        spawnFloatPop(pos.x, pos.y - 16, m.burstLabel || '抽象爆裂！', 'pop-boom');
        for (const z of state.zombies) {
          const zRowDiff = Math.abs(z.row - pos.row);
          const zCenterX = z.x + 48;
          if (zRowDiff <= m.radiusRows && Math.abs(zCenterX - pos.x) <= CANVAS.cellW * m.radiusCols) {
            z.hp -= m.explosionDamage;
            z.hitFlash = 0.2;
          }
        }
        delete state.placed[idx];
        state.dirtyLawn = true;
      } else if (m.kind === 'shooter') {
        const hasTarget = state.zombies.some(
          (z) => z.row === pos.row && z.hp > 0 && z.x + 56 > pos.x
        );
        if (hasTarget) {
          fireProjectile(unit.plantId, idx, pos.row, pos.x, pos.y);
          sfx?.playShoot(m.projectileKind === 'star' ? 'star' : m.projectileKind === 'note' ? 'note' : 'orb');
          unit.actionTimer = m.fireIntervalSec;
        } else {
          unit.actionTimer = 0.25;
        }
      }
    }

    // 6. 投射物推进与命中
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const orb = state.projectiles[i];
      orb.x += orb.vx * dt;
      if (orb.x > CANVAS.width + 24) {
        state.projectiles.splice(i, 1);
        continue;
      }
      let consumed = false;
      for (const z of state.zombies) {
        if (z.row !== orb.row || z.hp <= 0 || orb.hitIds.has(z.id)) continue;
        if (orb.x >= z.x + 18 && orb.x <= z.x + 76) {
          orb.hitIds.add(z.id);
          sfx?.playHit();
          z.hp -= orb.damage;
          z.hitFlash = 0.14;
          if (orb.chill) {
            z.chilled = Math.max(z.chilled, orb.chill);
            z.moveSlowMultiplier = orb.moveSlowMultiplier;
            z.biteSlowMultiplier = orb.biteSlowMultiplier;
            // 奶茶米减速可打断赶拍客的蓄力与冲刺
            if (z.rusherState === 'charge' || z.rusherState === 'sprint') {
              z.rusherState = 'walk';
              z.rusherTimer = ZOMBIES.rusher.chargeIntervalSec;
            }
          }
          // 节拍米：每累计 6 次有效命中产 25 露珠
          if (orb.hitsPerDrop > 0 && state.placed[orb.sourceCellIdx]) {
            const srcUnit = state.placed[orb.sourceCellIdx];
            srcUnit.hitProgress = (srcUnit.hitProgress || 0) + 1;
            if (srcUnit.hitProgress >= orb.hitsPerDrop) {
              srcUnit.hitProgress = 0;
              const srcPos = cellCenter(orb.sourceCellIdx);
              spawnDewToken(srcPos.x - 16, srcPos.y - 22, srcPos.y + 8, orb.dropAmount || 25);
            }
            state.dirtyLawn = true;
          }
          if (orb.knockback) z.x = Math.min(CANVAS.width - 42, z.x + orb.knockback);
          if (orb.splash && orb.splashRadiusPx > 0) {
            for (const other of state.zombies) {
              if (other.id !== z.id && other.row === z.row && Math.abs(other.x - z.x) < orb.splashRadiusPx) {
                other.hp -= orb.splash;
                other.hitFlash = 0.14;
              }
            }
          }
          orb.pierce -= 1;
          if (orb.pierce <= 0) {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) state.projectiles.splice(i, 1);
    }

    // 7. 僵尸推进、啃食、触发小推车与失守判定
    for (let i = state.zombies.length - 1; i >= 0; i--) {
      const z = state.zombies[i];
      if (z.hp <= 0) {
        state.zombies.splice(i, 1);
        continue;
      }
      if (z.chilled > 0) z.chilled = Math.max(0, z.chilled - dt);
      if (z.hitFlash > 0) z.hitFlash = Math.max(0, z.hitFlash - dt);

      const frontCol = Math.floor((z.x + 28 - CANVAS.gridX) / CANVAS.cellW);
      let bitingCell = -1;
      if (frontCol >= 0 && frontCol < CANVAS.cols) {
        const idx = z.row * CANVAS.cols + frontCol;
        if (state.placed[idx]) bitingCell = idx;
      }

      if (bitingCell >= 0) {
        z.eating = true;
        // 阻挡打断赶拍客冲刺/蓄力
        if (z.rusherState === 'charge' || z.rusherState === 'sprint') {
          z.rusherState = 'walk';
          z.rusherTimer = ZOMBIES.rusher.chargeIntervalSec;
        }
        const target = state.placed[bitingCell];
        const prevRatio = Math.floor((target.hp / target.maxHp) * 10);
        const biteMul = z.chilled > 0 ? z.biteSlowMultiplier : 1;
        target.hp -= z.biteDps * biteMul * dt;

        z.chompTimer -= dt * biteMul;
        if (z.chompTimer <= 0) {
          z.chompTimer = 0.48;
          const pPos = cellCenter(bitingCell);
          spawnChewCrumbs(pPos.x + 12, pPos.y + 4);
          if (target.bittenFlash <= 0) state.dirtyLawn = true;
          target.bittenFlash = 0.22;
          if (state.elapsed - state.lastChompSfxAt > 0.28) {
            state.lastChompSfxAt = state.elapsed;
            sfx?.playChomp();
          }
        }

        if (target.hp <= 0) {
          delete state.placed[bitingCell];
          state.dirtyLawn = true;
        } else if (Math.floor((target.hp / target.maxHp) * 10) !== prevRatio) {
          state.dirtyLawn = true;
        }
      } else {
        z.eating = false;
        z.chompTimer = 0.12;
        // 赶拍客状态机：举牌蓄力 2 秒 -> 2.3x 冲刺 2.2 秒
        let rushMul = 1;
        if (z.type === 'rusher') {
          if (z.chilled > 0) {
            z.rusherState = 'walk';
            z.rusherTimer = Math.max(z.rusherTimer, 2.0);
          } else {
            z.rusherTimer -= dt;
            if (z.rusherState === 'walk' && z.rusherTimer <= 0) {
              z.rusherState = 'charge';
              z.rusherTimer = ZOMBIES.rusher.chargeDurationSec;
            } else if (z.rusherState === 'charge') {
              rushMul = 0.35;
              if (z.rusherTimer <= 0) {
                z.rusherState = 'sprint';
                z.rusherTimer = ZOMBIES.rusher.sprintDurationSec;
              }
            } else if (z.rusherState === 'sprint') {
              rushMul = ZOMBIES.rusher.sprintMultiplier;
              if (z.rusherTimer <= 0) {
                z.rusherState = 'walk';
                z.rusherTimer = ZOMBIES.rusher.chargeIntervalSec;
              }
            }
          }
        }
        const moveMul = z.chilled > 0 ? z.moveSlowMultiplier : rushMul;
        z.x -= z.speed * moveMul * dt;
      }

      if (z.x <= CANVAS.gridX - 24) {
        const mower = state.mowers.find((m) => m.row === z.row);
        if (mower && mower.state === 'ready') {
          mower.state = 'running';
          mower.triggeredAt = Number(state.elapsed.toFixed(2));
          sfx?.playBoom();
          spawnFloatPop(140, CANVAS.gridY + z.row * CANVAS.cellH + 40, '小推车出击！', 'pop-boom');
          showTip(`第 ${z.row + 1} 路小推车启动清场！`);
        } else if (!mower || mower.state === 'gone') {
          dispatchResultOnce({
            win: false,
            lostLane: z.row + 1,
            enemyType: z.type,
            laneMowerUsedAt: mower ? mower.triggeredAt : null,
          });
          return;
        }
      }
    }

    // 8. 小推车冲锋清怪
    for (const m of state.mowers) {
      if (m.state !== 'running') continue;
      m.x += 520 * dt;
      for (let i = state.zombies.length - 1; i >= 0; i--) {
        const z = state.zombies[i];
        if (z.row === m.row && z.x <= m.x + 62 && z.x >= m.x - 40) {
          state.zombies.splice(i, 1);
        }
      }
      if (m.x > CANVAS.width + 40) {
        m.state = 'gone';
      }
    }

    // 9. 胜利判定
    if (
      state.spawnCursor >= state.spawnSchedule.length &&
      state.zombies.length === 0 &&
      !state.ended
    ) {
      dispatchResultOnce({ win: true });
    }
  }

  // 每帧统一绘制（与逻辑步解耦）
  function renderFrame() {
    if (!state) return;
    if (state.dirtyTray) {
      state.dirtyTray = false;
      patchTray();
    }
    if (state.dirtyLawn) {
      state.dirtyLawn = false;
      patchLawn();
    }
    if (state.dirtyDrops) {
      state.dirtyDrops = false;
      renderDrops();
    }
    renderActors();
    updateWaveHud();
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function startLoop() {
    if (!active || document.hidden || !state || state.paused || rafId !== null) return;
    clock?.resetClock?.();
    rafId = requestAnimationFrame(loop);
  }

  function loop(ts) {
    rafId = null;
    if (!active || document.hidden || !state || state.paused) return;
    clock.tick(ts);
    if (active && !document.hidden && state && !state.paused) {
      rafId = requestAnimationFrame(loop);
    }
  }

  function clearCaches() {
    mowerEls.clear();
    zombieEls.clear();
    projectileEls.clear();
    warningEls.clear();
    cardBtnMap.clear();
    cellBtnList = [];
    if (topToolsRoot) {
      topToolsRoot.remove();
      topToolsRoot = null;
    }
  }

  function start(payload = null) {
    destroy();
    const customDeck = Array.isArray(payload) ? payload : payload?.deck;
    const levelId = payload && !Array.isArray(payload) ? payload.levelId : '1-3';
    const levelConfig = getLevelById(levelId);
    const experiments = getExperiments ? getExperiments() : {};

    const activeDeck =
      Array.isArray(customDeck) && customDeck.length === 6
        ? [...customDeck]
        : [...INITIAL_BATTLE_SNAPSHOT.deck];
    const levelMeta = buildLevelDerivedMeta(levelConfig, experiments);
    const activeRowSet = new Set(levelMeta.activeRows);

    state = {
      levelConfig,
      levelName: levelConfig.levelName,
      levelMeta,
      activeRowSet,
      waveCurrent: 1,
      progressPct: 0,
      cash: levelConfig.initialCash,
      deck: activeDeck,
      placed: {},
      usedPlantIds: new Set(),
      locks: {},
      tokens: [],
      zombies: [],
      projectiles: [],
      mowers: levelMeta.activeRows.map((row) => ({
        row,
        x: 34,
        state: 'ready',
        triggeredAt: null,
      })),
      spawnSchedule: levelMeta.schedule,
      spawnCursor: 0,
      warningLanes: new Set(),
      warnedWaves: new Set(),
      announcedWaves: new Set(),
      skyDropTimer: levelConfig.firstSkyDropSec,
      lastChompSfxAt: -1,
      elapsed: 0,
      activeTool: TOOL_NONE,
      paused: false,
      ended: false,
      resultDispatched: false,
      dirtyTray: false,
      dirtyLawn: false,
      dirtyDrops: false,
    };

    sceneLayer.innerHTML = buildBattleBackdropSvg();

    const flagsHtml = levelMeta.flags
      .map(
        (f) =>
          `<i class="wave-flag" data-flag-wave="${f.wave}" data-flag-ordinal="${f.ordinal}" style="left:${f.pct.toFixed(4)}%"></i>`
      )
      .join('');

    hudLayer.innerHTML = `
      <div id="tools-slot"></div>
      <div id="lawn-grid"></div>
      <div id="actors-layer"></div>
      <div id="drops-layer"></div>
      <div id="bottom-hud">
        <div id="level-label">${state.levelName}</div>
        <div id="wave-meter">
          <span id="wave-alert-pill" class="wave-alert-pill" role="status" aria-live="polite"></span>
          <span id="wave-text">第 1 / ${levelMeta.waveCount} 波</span>
          <b class="meter-track" aria-label="波次进度">
            <span class="meter-fill" id="wave-fill" style="width:0%"></span>
            ${flagsHtml}
          </b>
        </div>
      </div>
    `;

    mountTrayOnce();
    mountLawnOnce();
    renderActors();
    renderDrops();

    clock = createFixedStepClock({
      onStep: stepSimulation,
      onRender: renderFrame,
    });
    active = true;
    startLoop();
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      stopLoop();
      if (state && !state.paused && !state.ended) {
        cancelSelection();
        setPaused(true);
        onAutoPause?.({
          levelName: state.levelName,
          triggerEl: getTopRoot().querySelector('#menu-btn'),
        });
      }
    } else if (active && state && !state.paused && !state.ended) {
      startLoop();
    }
  }

  function setPaused(flag) {
    if (!state) return;
    state.paused = Boolean(flag);
    clock?.setPaused(state.paused);
    if (state.paused) {
      stopLoop();
    } else {
      startLoop();
    }
  }

  function destroy() {
    active = false;
    stopLoop();
    cleanupDrag();
    clearTimeout(statusTimer);
    clearTimeout(cardCalloutTimer);
    clearTimeout(dewDeltaTimer);
    clearTimeout(waveAlertTimer);
    clearTimeout(longPressTimer);
    longPressPointerId = null;
    dewDeltaSum = 0;
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    clearCaches();
    if (mobileTopRail) mobileTopRail.innerHTML = '';
  }

  return {
    start,
    destroy,
    cancelSelection,
    setPaused,
    syncLayout: syncTopRailPlacement,
    hasSelection: () => Boolean(state && state.activeTool.kind !== 'none'),
    getLevelId: () => (state ? state.levelConfig.id : LEVEL_CONFIG.id),
    getLevelName: () => (state ? state.levelName : LEVEL_CONFIG.levelName),
    getMenuButton: () => getTopRoot().querySelector('#menu-btn'),
  };
}
