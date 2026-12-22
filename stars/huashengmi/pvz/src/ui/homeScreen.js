// 花生米大战僵尸 · 主菜单（木柱招牌 + 练舞室远景 + 共享图鉴 + 音效/减少动态设置）
import { buildHomeBackdropSvg } from '../art/sprites.js';
import { LEVELS, getAvailablePlants, buildLevelDerivedMeta } from '../model/catalog.js';
import { renderAlmanacGridHtml } from './unitDetail.js';

export function createHomeScreen(
  mount,
  { onStartLevel, settings, experiments, onUpdateSettings, onUpdateExperiments, getProgress, sfx }
) {
  const { sceneLayer, hudLayer, modalLayer, toastEl } = mount;

  let lastTrigger = null;

  function closeModal() {
    modalLayer.innerHTML = '';
    hudLayer.inert = false;
    if (lastTrigger && typeof lastTrigger.focus === 'function') {
      lastTrigger.focus({ preventScroll: true });
    }
    lastTrigger = null;
  }

  function openModal(innerHtml, triggerEl, extraClass = '') {
    lastTrigger = triggerEl || document.activeElement;
    toastEl.textContent = '';
    hudLayer.inert = true;
    modalLayer.innerHTML = `
      <div class="wood-panel ${extraClass}" role="dialog" aria-modal="true">
        <div class="paper-sheet">
          ${innerHtml}
        </div>
      </div>
    `;

    modalLayer.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);
    const firstBtn = modalLayer.querySelector('button');
    firstBtn?.focus({ preventScroll: true });
  }

  function openAlmanac(triggerEl) {
    const availIds = getAvailablePlants(experiments).map((p) => p.id);
    const meta = buildLevelDerivedMeta(LEVELS[2], experiments);
    const { plantCards, zombieCards } = renderAlmanacGridHtml(availIds, meta);
    openModal(
      `
        <h2 class="modal-title">练舞院图鉴</h2>
        <div class="dex-scroll-body">
          <div class="dex-grid">${plantCards}</div>
          <div class="dex-divider">本关来敌</div>
          <div class="dex-zombie-row">${zombieCards}</div>
        </div>
        <div class="modal-actions">
          <button type="button" class="wood-btn green-btn" data-close-modal>返回小院</button>
        </div>
      `,
      triggerEl,
      'modal-almanac'
    );
  }

  function openSettings(triggerEl) {
    const labelText = settings.showCardNames ? '卡面名称：已开启' : '卡面名称：纯净默认';
    const sfxText = settings.sfxEnabled ? '音效开关：已开启' : '音效开关：已关闭';
    const motionText = settings.reducedMotion ? '减少动态：已开启' : '减少动态：默认动效';
    const beatText = experiments?.expBeatPlant ? '节拍米：已开启' : '节拍米：关闭';
    const rusherText = experiments?.expRusherEnemy ? '赶拍客：已开启' : '赶拍客：关闭';
    const volPct = Math.round((settings.sfxVolume ?? 0.65) * 100);

    openModal(
      `
        <h2 class="modal-title">游戏设置</h2>
        <div class="settings-list">
          <div class="setting-row">
            <span class="setting-label">游戏音效</span>
            <button type="button" class="stone-btn setting-toggle" id="toggle-sfx-enabled">${sfxText}</button>
          </div>
          <div class="setting-row">
            <label class="setting-label" for="sfx-volume-range">音效音量</label>
            <div class="volume-control">
              <input
                type="range"
                id="sfx-volume-range"
                min="0"
                max="100"
                value="${volPct}"
                ${settings.sfxEnabled ? '' : 'disabled'}
                aria-label="音效音量"
              />
              <strong id="sfx-volume-value">${volPct}%</strong>
            </div>
          </div>
          <div class="setting-row">
            <span class="setting-label">卡面样式</span>
            <button type="button" class="stone-btn setting-toggle" id="toggle-card-names">${labelText}</button>
          </div>
          <div class="setting-row">
            <span class="setting-label">动态效果</span>
            <button type="button" class="stone-btn setting-toggle" id="toggle-reduced-motion">${motionText}</button>
          </div>
          <div class="setting-row">
            <span class="setting-label">策略实验</span>
            <div class="exp-toggle-group">
              <button type="button" class="stone-btn exp-mini-btn" id="toggle-exp-beat">${beatText}</button>
              <button type="button" class="stone-btn exp-mini-btn" id="toggle-exp-rusher">${rusherText}</button>
            </div>
          </div>
        </div>
        <div class="modal-actions">
          <button type="button" class="wood-btn green-btn" data-close-modal>确定</button>
        </div>
      `,
      triggerEl
    );

    modalLayer.querySelector('#toggle-sfx-enabled')?.addEventListener('click', () => {
      onUpdateSettings({ sfxEnabled: !settings.sfxEnabled });
      if (settings.sfxEnabled) sfx?.playUi();
      openSettings(triggerEl);
    });

    const volRange = modalLayer.querySelector('#sfx-volume-range');
    const volLabel = modalLayer.querySelector('#sfx-volume-value');
    volRange?.addEventListener('input', (e) => {
      const pct = Number(e.target.value);
      onUpdateSettings({ sfxVolume: pct / 100 });
      if (volLabel) volLabel.textContent = `${pct}%`;
    });
    volRange?.addEventListener('change', () => {
      sfx?.playDew();
    });

    modalLayer.querySelector('#toggle-card-names')?.addEventListener('click', () => {
      sfx?.playUi();
      onUpdateSettings({ showCardNames: !settings.showCardNames });
      openSettings(triggerEl);
    });

    modalLayer.querySelector('#toggle-reduced-motion')?.addEventListener('click', () => {
      sfx?.playUi();
      onUpdateSettings({ reducedMotion: !settings.reducedMotion });
      openSettings(triggerEl);
    });

    modalLayer.querySelector('#toggle-exp-beat')?.addEventListener('click', () => {
      sfx?.playUi();
      onUpdateExperiments?.({ expBeatPlant: !experiments?.expBeatPlant });
      openSettings(triggerEl);
    });

    modalLayer.querySelector('#toggle-exp-rusher')?.addEventListener('click', () => {
      sfx?.playUi();
      onUpdateExperiments?.({ expRusherEnemy: !experiments?.expRusherEnemy });
      openSettings(triggerEl);
    });
  }

  function start() {
    closeModal();
    toastEl.textContent = '';
    sceneLayer.innerHTML = buildHomeBackdropSvg();

    const progress = getProgress ? getProgress() : { highestClearedIndex: -1, bestMowersByLevel: {} };
    const nextIdx = Math.min(LEVELS.length - 1, progress.highestClearedIndex + 1);
    const nextLevel = LEVELS[nextIdx];
    const primaryLabel =
      progress.highestClearedIndex >= 0 ? `继续 · ${nextLevel.id}` : '进入练舞院';

    const levelPillsHtml = LEVELS.map((lv) => {
      const unlocked = lv.index <= progress.highestClearedIndex + 1;
      const bestMowers = progress.bestMowersByLevel?.[lv.id];
      const badge =
        bestMowers !== undefined
          ? `保车 ${bestMowers}/${lv.activeRows.length}`
          : unlocked
          ? '可挑战'
          : '未解锁';
      return `
        <button
          type="button"
          class="home-level-pill ${unlocked ? '' : 'is-locked'}"
          data-level-id="${lv.id}"
          ${unlocked ? '' : 'disabled'}
        >
          <strong>${lv.id}</strong>
          <small>${badge}</small>
        </button>
      `;
    }).join('');

    hudLayer.innerHTML = `
      <div class="home-title">
        <div class="home-title-main">花生米大战僵尸</div>
        <div class="home-title-sub">练 舞 院 守 卫 记</div>
      </div>

      <div class="home-sign-stack" role="navigation" aria-label="主菜单入口">
        <button type="button" id="btn-start-adventure" class="wood-btn green-btn sign-primary">
          ${primaryLabel}
        </button>
        <div class="home-level-row" aria-label="关卡选择">${levelPillsHtml}</div>
        <button type="button" id="btn-open-almanac" class="wood-btn sign-secondary">
          练舞院图鉴
        </button>
        <button type="button" id="btn-open-settings" class="stone-btn sign-tertiary">
          游戏设置
        </button>
      </div>
    `;

    hudLayer.querySelector('#btn-start-adventure')?.addEventListener('click', () => {
      onStartLevel(nextLevel.id);
    });
    hudLayer.querySelectorAll('[data-level-id]').forEach((btn) => {
      btn.addEventListener('click', () => onStartLevel(btn.dataset.levelId));
    });
    hudLayer.querySelector('#btn-open-almanac')?.addEventListener('click', (e) => {
      openAlmanac(e.currentTarget);
    });
    hudLayer.querySelector('#btn-open-settings')?.addEventListener('click', (e) => {
      openSettings(e.currentTarget);
    });
  }

  function destroy() {
    closeModal();
  }

  return {
    start,
    destroy,
    handleEscape: () => {
      if (modalLayer.innerHTML) {
        closeModal();
        return true;
      }
      return false;
    },
  };
}
