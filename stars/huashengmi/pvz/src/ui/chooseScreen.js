// 花生米大战僵尸 · 战前选卡页面（支持多关卡 1-1/1-2/1-3、实验守卫/来敌与无低费卡提醒）
import {
  ZOMBIES,
  LEVEL_CONFIG,
  getLevelById,
  getAvailablePlants,
  getPlantById,
  buildLevelDerivedMeta,
} from '../model/catalog.js';
import { buildBattleBackdropSvg, renderIcon } from '../art/sprites.js';
import {
  renderPlantSummaryStrip,
  renderZombieDetailBlock,
  getZombieCounterIds,
} from './unitDetail.js';

const MAX_DECK_SIZE = 6;
const SMART_FILL_ORDER = [0, 4, 1, 3, 2, 5, 6, 7, 8];

export function createChooseScreen(mount, { onBackHome, onEnterBattle, getSettings, getExperiments }) {
  const { sceneLayer, hudLayer, toastEl } = mount;

  let currentLevel = LEVEL_CONFIG;
  let levelMeta = buildLevelDerivedMeta(currentLevel);
  let levelEnemyKeys = levelMeta.enemyTypes.filter((k) => Boolean(ZOMBIES[k]));
  let availablePlants = getAvailablePlants();

  let deck = [0, 1, 2, 3];
  let activeZombieKey = levelEnemyKeys[0] || 'basic';
  let tipTimer = null;
  let longPressTimer = null;
  let suppressClickOnce = false;

  function showTip(msg) {
    clearTimeout(tipTimer);
    toastEl.textContent = msg;
    if (msg) {
      tipTimer = setTimeout(() => {
        toastEl.textContent = '';
      }, 1900);
    }
  }

  function toggleCard(plantId) {
    const idx = deck.indexOf(plantId);
    if (idx >= 0) {
      deck.splice(idx, 1);
      showTip('');
    } else if (deck.length < MAX_DECK_SIZE) {
      deck.push(plantId);
      showTip('');
    } else {
      showTip('已选满 6 张，点击上方卡槽可换下');
    }
    render();
  }

  function fillDeck() {
    const availSet = new Set(availablePlants.map((p) => p.id));
    for (const id of SMART_FILL_ORDER) {
      if (deck.length >= MAX_DECK_SIZE) break;
      if (availSet.has(id) && !deck.includes(id)) deck.push(id);
    }
    showTip('');
    render();
  }

  function swapInAffordableStarter() {
    if (deck.includes(0)) return;
    if (deck.length < MAX_DECK_SIZE) {
      deck.push(0);
    } else {
      let maxIdx = 0;
      for (let i = 1; i < deck.length; i++) {
        if ((getPlantById(deck[i])?.cost || 0) > (getPlantById(deck[maxIdx])?.cost || 0)) {
          maxIdx = i;
        }
      }
      deck[maxIdx] = 0;
    }
    showTip('已换入露珠米（50 露珠）');
    render();
  }

  function showPlantTooltip(plantId) {
    const box = hudLayer.querySelector('#plant-info-box');
    if (!box) return;
    const p = getPlantById(plantId);
    if (!p) return;
    box.innerHTML = renderPlantSummaryStrip(p);
    box.classList.add('is-active');
  }

  function resetPlantTooltip() {
    const box = hudLayer.querySelector('#plant-info-box');
    if (!box) return;
    box.classList.remove('is-active');
    box.innerHTML = `<div class="info-placeholder">悬停或长按任意守卫卡，查看技能、属性与搭配建议</div>`;
  }

  function highlightCounterCards(zombieKey) {
    const counterSet = new Set(getZombieCounterIds(zombieKey));
    hudLayer.querySelectorAll('[data-pool-card]').forEach((el) => {
      const pid = Number(el.dataset.poolCard);
      el.classList.toggle('is-counter-pick', counterSet.has(pid));
    });
  }

  function updateZombieDetail(key) {
    activeZombieKey = key;
    const detailEl = hudLayer.querySelector('#zombie-detail-box');
    if (detailEl) {
      detailEl.innerHTML = renderZombieDetailBlock(key, levelMeta);
    }
    hudLayer.querySelectorAll('[data-zombie-key]').forEach((el) => {
      el.classList.toggle('is-active', el.dataset.zombieKey === key);
    });
    highlightCounterCards(key);
  }

  function renderCardButton(plantId, extraClass = '', dataAttr = '') {
    const plant = getPlantById(plantId);
    if (!plant) return '';
    const showNames = getSettings ? getSettings().showCardNames : false;
    return `
      <button
        type="button"
        class="seed-card ${extraClass}"
        ${dataAttr}
        data-info-plant="${plantId}"
        title="${plant.name} · ${plant.cost}露珠（${plant.role}）"
        aria-label="${plant.name}，消耗${plant.cost}露珠，${plant.role}"
      >
        ${renderIcon(plant.key, 'card-art')}
        ${showNames ? `<span class="card-badge-name">${plant.name}</span>` : ''}
        <span class="card-cost">${plant.cost}</span>
      </button>
    `;
  }

  function render() {
    const filledSlots = deck
      .map((id) => renderCardButton(id, '', `data-tray-card="${id}"`))
      .join('');

    const emptySlots = Array.from({ length: MAX_DECK_SIZE - deck.length }, (_, i) => {
      return `<div class="empty-slot" aria-label="空卡槽 ${deck.length + i + 1}">${deck.length + i + 1}</div>`;
    }).join('');

    const counterSet = new Set(getZombieCounterIds(activeZombieKey));
    const poolHtml = availablePlants
      .map((plant) => {
        const picked = deck.includes(plant.id);
        const isCounter = counterSet.has(plant.id);
        const cls = [picked ? 'is-picked' : '', isCounter ? 'is-counter-pick' : '']
          .filter(Boolean)
          .join(' ');
        return `
          <div class="pool-entry">
            ${renderCardButton(plant.id, cls, `data-pool-card="${plant.id}"`)}
            <small class="pool-label">${plant.name}${plant.experimental ? '·实验' : ''}</small>
          </div>
        `;
      })
      .join('');

    const enemiesHtml = levelEnemyKeys
      .map((key) => {
        const z = ZOMBIES[key];
        const fw = levelMeta.enemyFirstWave.get(key);
        return `
          <button
            type="button"
            class="preview-zombie ${key === activeZombieKey ? 'is-active' : ''}"
            data-zombie-key="${key}"
            aria-label="${z.name}，${z.trait}"
          >
            <div class="preview-zombie-art">${renderIcon(z.id)}</div>
            <span class="pz-name">${z.name}</span>
            <small class="pz-trait">第 ${fw} 波首现</small>
          </button>
        `;
      })
      .join('');

    const isReady = deck.length === MAX_DECK_SIZE;
    const minCost = deck.length ? Math.min(...deck.map((id) => getPlantById(id)?.cost || 999)) : 0;
    const noAffordableStarter = isReady && minCost > currentLevel.initialCash;

    const starterWarnHtml = noAffordableStarter
      ? `
        <div class="starter-warn-bar" id="starter-warn-bar" role="status">
          <span>开局 ${currentLevel.initialCash} 露珠，当前最便宜需 ${minCost}（可仍按原阵容进入）</span>
          <button type="button" id="btn-swap-starter" class="wood-btn starter-swap-btn">一键换入露珠米</button>
        </div>
      `
      : '';

    const poolGridClass = availablePlants.length > 8 ? 'seed-pool seed-pool-compact' : 'seed-pool';

    hudLayer.innerHTML = `
      <div id="card-tray" class="wood-frame">
        <div id="dew-bank" aria-label="初始幸福露珠 ${currentLevel.initialCash}">
          ${renderIcon('drop', 'dew-icon')}
          <b class="dew-count">${currentLevel.initialCash}</b>
        </div>
        ${filledSlots}
        ${emptySlots}
      </div>

      <button type="button" id="choose-back-btn" class="stone-btn">返回</button>

      <div class="wood-panel" id="pick-panel">
        <div class="paper-sheet pick-paper">
          <h2 class="pick-heading">挑选种子　${deck.length} / ${MAX_DECK_SIZE}</h2>
          <div class="${poolGridClass}">${poolHtml}</div>
          ${starterWarnHtml}
          <div id="plant-info-box" class="plant-info-box" aria-live="polite">
            <div class="info-placeholder">悬停或长按任意守卫卡，查看技能、属性与搭配建议</div>
          </div>
        </div>
        <div class="pick-footer">
          <button type="button" id="btn-fill-deck" class="wood-btn">一键配齐</button>
          <button type="button" id="btn-enter-battle" class="wood-btn green-btn" ${isReady ? '' : 'disabled'}>
            进入练舞院
          </button>
        </div>
      </div>

      <div class="paper-sheet" id="enemy-preview">
        <h2 class="preview-heading">${currentLevel.stageTitle}</h2>
        <div class="preview-stage-tag">关卡 ${currentLevel.stageCode} · ${levelMeta.activeRows.length} 路 · 共 ${levelMeta.waveCount} 波 ${levelMeta.totalSpawns} 只来敌</div>
        <div class="preview-goal-hint">${currentLevel.goalHint || ''}</div>
        <div class="preview-zombie-list">${enemiesHtml}</div>
        <div id="zombie-detail-box" class="zombie-detail-box" aria-live="polite">
          ${renderZombieDetailBlock(activeZombieKey, levelMeta)}
        </div>
        <div class="preview-counter-hint">点击来敌可高亮左侧推荐对策守卫</div>
      </div>
    `;

    hudLayer.querySelector('#choose-back-btn')?.addEventListener('click', onBackHome);
    hudLayer.querySelector('#btn-fill-deck')?.addEventListener('click', fillDeck);
    hudLayer.querySelector('#btn-swap-starter')?.addEventListener('click', swapInAffordableStarter);
    hudLayer.querySelector('#btn-enter-battle')?.addEventListener('click', () => {
      if (deck.length === MAX_DECK_SIZE) {
        onEnterBattle({ levelId: currentLevel.id, deck: [...deck] });
      }
    });

    hudLayer.querySelectorAll('[data-info-plant]').forEach((btn) => {
      const plantId = Number(btn.dataset.infoPlant);
      btn.addEventListener('mouseenter', () => showPlantTooltip(plantId));
      btn.addEventListener('focus', () => showPlantTooltip(plantId));
      btn.addEventListener('mouseleave', () => resetPlantTooltip());
      btn.addEventListener('blur', () => resetPlantTooltip());
      btn.addEventListener('pointerdown', (e) => {
        clearTimeout(longPressTimer);
        suppressClickOnce = false;
        longPressTimer = setTimeout(() => {
          suppressClickOnce = true;
          showPlantTooltip(plantId);
        }, e.pointerType === 'mouse' ? 420 : 350);
      });
      const cancelLongPress = () => clearTimeout(longPressTimer);
      btn.addEventListener('pointerup', cancelLongPress);
      btn.addEventListener('pointerleave', cancelLongPress);
      btn.addEventListener('pointercancel', cancelLongPress);
      btn.addEventListener('click', () => {
        if (suppressClickOnce) {
          suppressClickOnce = false;
          return;
        }
        toggleCard(plantId);
      });
    });

    hudLayer.querySelectorAll('[data-zombie-key]').forEach((btn) => {
      const key = btn.dataset.zombieKey;
      btn.addEventListener('mouseenter', () => updateZombieDetail(key));
      btn.addEventListener('focus', () => updateZombieDetail(key));
      btn.addEventListener('click', () => updateZombieDetail(key));
    });
  }

  function start(payload = null) {
    clearTimeout(tipTimer);
    clearTimeout(longPressTimer);
    toastEl.textContent = '';

    const experiments = getExperiments ? getExperiments() : {};
    const levelId = payload && !Array.isArray(payload) ? payload.levelId : null;
    const presetDeck = Array.isArray(payload) ? payload : payload?.deck;

    currentLevel = getLevelById(levelId || '1-3');
    levelMeta = buildLevelDerivedMeta(currentLevel, experiments);
    levelEnemyKeys = levelMeta.enemyTypes.filter((k) => Boolean(ZOMBIES[k]));
    availablePlants = getAvailablePlants(experiments);
    const availSet = new Set(availablePlants.map((p) => p.id));

    if (Array.isArray(presetDeck) && presetDeck.length > 0 && presetDeck.length <= MAX_DECK_SIZE) {
      deck = presetDeck.filter((id) => availSet.has(id));
    } else {
      deck = [0, 1, 2, 3].filter((id) => availSet.has(id));
    }
    activeZombieKey = levelEnemyKeys[0] || 'basic';
    sceneLayer.innerHTML = buildBattleBackdropSvg();
    render();
  }

  function destroy() {
    clearTimeout(tipTimer);
    clearTimeout(longPressTimer);
  }

  return {
    start,
    destroy,
    getDeck: () => [...deck],
  };
}
