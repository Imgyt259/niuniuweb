// 花生米大战僵尸 · 暂停菜单（含离开确认与 Esc 逐级返回）与真实战果结算弹窗
import { PLANTS, ZOMBIES } from '../model/catalog.js';
import { renderIcon } from '../art/sprites.js';
import { renderPlantSummaryStrip, renderAlmanacGridHtml } from './unitDetail.js';

function trapFocus(container) {
  const onKeyDown = (e) => {
    if (e.key !== 'Tab') return;
    const focusables = [...container.querySelectorAll('button:not(:disabled), input:not(:disabled)')];
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const root = typeof container.getRootNode === 'function' ? container.getRootNode() : document;
    const activeEl = root?.activeElement || document.activeElement;
    if (e.shiftKey && (activeEl === first || !container.contains(activeEl))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (activeEl === last || !container.contains(activeEl))) {
      e.preventDefault();
      first.focus();
    }
  };
  container.addEventListener('keydown', onKeyDown);
  return () => container.removeEventListener('keydown', onKeyDown);
}

function formatSec(sec) {
  if (typeof sec !== 'number' || !Number.isFinite(sec)) return null;
  return `${sec.toFixed(1)} 秒`;
}

function buildDefeatAdvice({ enemyType, lostLane, laneMowerUsedAt, usedPlantIds }) {
  const used = new Set(Array.isArray(usedPlantIds) ? usedPlantIds : []);
  if (!enemyType || !ZOMBIES[enemyType]) {
    return '建议复盘该路火力与前排衔接，提前部署经济与减速守卫。';
  }
  const laneText = typeof lostLane === 'number' ? `第 ${lostLane} 路` : '受压路线';
  if (used.size === 0) {
    return `本局尚未部署守卫，${laneText}被${ZOMBIES[enemyType].name}突破；开局优先种露珠米并在首波路线补应援米。`;
  }
  if (enemyType === 'bucket') {
    if (!used.has(3)) {
      return `${laneText}遭遇铁桶僵尸，建议带入并提前放置奶茶米减速，配合睡衣盾拖住推进。`;
    }
    return `${laneText}铁桶压力过大，建议前置睡衣盾并补足最强3500或墨镜米清场。`;
  }
  if (enemyType === 'cone') {
    if (laneMowerUsedAt !== null && laneMowerUsedAt !== undefined) {
      return `${laneText}小推车已于 ${laneMowerUsedAt.toFixed(1)} 秒用完，路障再度压境时需补双射手或最强3500。`;
    }
    return `${laneText}被路障僵尸突破，建议在单株输出前补睡衣盾或叠加第二株射手。`;
  }
  if (laneMowerUsedAt !== null && laneMowerUsedAt !== undefined) {
    return `${laneText}小推车已于 ${laneMowerUsedAt.toFixed(1)} 秒消耗，清车后需及时补一株基础射手封路。`;
  }
  return `${laneText}出现漏怪，建议提前在该路补放一株应援米或米崽稳住防线。`;
}

export function createBattleModals(mount) {
  const { modalLayer, hudLayer, toastEl } = mount;

  let activeKind = null; // 'pause' | 'confirm' | 'win' | 'lost' | null
  let releaseTrap = null;
  let returnFocusEl = null;
  let confirmCancelHandler = null;
  let pauseResumeHandler = null;

  function clearTrap() {
    if (releaseTrap) {
      releaseTrap();
      releaseTrap = null;
    }
  }

  function close() {
    clearTrap();
    activeKind = null;
    confirmCancelHandler = null;
    pauseResumeHandler = null;
    modalLayer.innerHTML = '';
    hudLayer.inert = false;
    if (returnFocusEl && typeof returnFocusEl.focus === 'function') {
      returnFocusEl.focus({ preventScroll: true });
    }
    returnFocusEl = null;
  }

  function mountDialog(kind, innerHtml, extraClass = '', focusSelector = 'button') {
    clearTrap();
    activeKind = kind;
    toastEl.textContent = '';
    hudLayer.inert = true;

    modalLayer.innerHTML = `
      <div class="wood-panel ${extraClass}" role="dialog" aria-modal="true" data-modal-kind="${kind}">
        <div class="paper-sheet">
          ${innerHtml}
        </div>
      </div>
    `;

    const panel = modalLayer.querySelector('.wood-panel');
    releaseTrap = trapFocus(panel);
    const target = panel.querySelector(focusSelector) || panel.querySelector('button');
    target?.focus({ preventScroll: true });
  }

  function openLeaveConfirm({ title, desc, onConfirm, onCancel }) {
    confirmCancelHandler = onCancel;
    mountDialog(
      'confirm',
      `
        <h2 class="modal-title">${title}</h2>
        <p class="modal-desc">${desc}</p>
        <div class="modal-actions">
          <button type="button" id="btn-cancel-leave" class="stone-btn">留在本局</button>
          <button type="button" id="btn-confirm-leave" class="wood-btn green-btn">确认离开</button>
        </div>
      `,
      'modal-compact',
      '#btn-cancel-leave'
    );

    modalLayer.querySelector('#btn-cancel-leave')?.addEventListener('click', () => {
      confirmCancelHandler = null;
      onCancel();
    });
    modalLayer.querySelector('#btn-confirm-leave')?.addEventListener('click', () => {
      clearTrap();
      activeKind = null;
      confirmCancelHandler = null;
      pauseResumeHandler = null;
      modalLayer.innerHTML = '';
      hudLayer.inert = false;
      onConfirm();
    });
  }

  function openPause({
    levelName,
    triggerEl,
    settings,
    onUpdateSettings,
    sfx,
    onResume,
    onRechoose,
    onGoHome,
  }) {
    if (triggerEl) returnFocusEl = triggerEl;
    pauseResumeHandler = onResume;

    const showMainPause = (focusSelector = '#btn-resume-game') => {
      confirmCancelHandler = null;
      const sfxOn = settings ? settings.sfxEnabled : true;
      const volPct = Math.round(((settings ? settings.sfxVolume : 0.65) ?? 0.65) * 100);

      mountDialog(
        'pause',
        `
          <h2 class="modal-title">游戏暂停</h2>
          <p class="modal-sub">${levelName}</p>
          <div class="pause-audio-bar">
            <button type="button" id="pause-toggle-sfx" class="stone-btn pause-sfx-btn">
              ${sfxOn ? '音效：开' : '音效：关'}
            </button>
            <div class="volume-control">
              <input
                type="range"
                id="pause-sfx-range"
                min="0"
                max="100"
                value="${volPct}"
                ${sfxOn ? '' : 'disabled'}
                aria-label="音效音量"
              />
              <strong id="pause-sfx-val">${volPct}%</strong>
            </div>
          </div>
          <div class="pause-stack">
            <button type="button" id="btn-resume-game" class="wood-btn green-btn">继续游戏</button>
            <button type="button" id="btn-rechoose" class="wood-btn">重新布阵</button>
            <button type="button" id="btn-pause-home" class="stone-btn">返回首页</button>
          </div>
        `,
        'modal-pause',
        focusSelector
      );

      modalLayer.querySelector('#pause-toggle-sfx')?.addEventListener('click', () => {
        onUpdateSettings?.({ sfxEnabled: !settings.sfxEnabled });
        if (settings?.sfxEnabled) sfx?.playUi();
        showMainPause('#pause-toggle-sfx');
      });

      const rangeEl = modalLayer.querySelector('#pause-sfx-range');
      const valEl = modalLayer.querySelector('#pause-sfx-val');
      rangeEl?.addEventListener('input', (e) => {
        const pct = Number(e.target.value);
        onUpdateSettings?.({ sfxVolume: pct / 100 });
        if (valEl) valEl.textContent = `${pct}%`;
      });
      rangeEl?.addEventListener('change', () => {
        sfx?.playDew();
      });

      modalLayer.querySelector('#btn-resume-game')?.addEventListener('click', () => {
        close();
        onResume?.();
      });

      modalLayer.querySelector('#btn-rechoose')?.addEventListener('click', () => {
        openLeaveConfirm({
          title: '放弃当前对局？',
          desc: '返回选卡页重新布阵将清空本局进度',
          onCancel: () => showMainPause('#btn-rechoose'),
          onConfirm: onRechoose,
        });
      });

      modalLayer.querySelector('#btn-pause-home')?.addEventListener('click', () => {
        openLeaveConfirm({
          title: '返回首页？',
          desc: '当前尚未通关，离开将不会保留本局进度',
          onCancel: () => showMainPause('#btn-pause-home'),
          onConfirm: onGoHome,
        });
      });
    };

    showMainPause();
  }

  function openResult({
    win,
    preview = false,
    saveFailed = false,
    hasNextLevel = false,
    nextLevelCode = null,
    lostLane = null,
    enemyType = null,
    elapsedSec = null,
    laneMowerUsedAt = null,
    mowersRemaining = null,
    totalMowers = 5,
    usedPlantIds = [],
    onGoHome,
    onPrimaryAction,
  }) {
    returnFocusEl = null;
    confirmCancelHandler = null;
    pauseResumeHandler = null;

    const previewTag = preview
      ? `<div class="result-preview-tag" data-preview-badge="true">界面演示 · 非真实战果</div>`
      : '';
    const saveWarnTag = saveFailed
      ? `<div class="result-preview-tag" role="alert" style="background:#5a1f1f;color:#ffe6e6">⚠️ 浏览器存储写入失败，本次进度未保存</div>`
      : '';

    if (win) {
      const timeLabel = formatSec(elapsedSec) || '—';
      const mowerLabel =
        typeof mowersRemaining === 'number' ? `${mowersRemaining} / ${totalMowers} 台` : '—';
      const usedList = Array.isArray(usedPlantIds)
        ? usedPlantIds.filter((id) => Boolean(PLANTS[id]))
        : [];
      const usedHtml = usedList.length
        ? usedList
            .map(
              (id) => `
                <span class="result-unit-chip" title="${PLANTS[id].name}">
                  <span class="result-unit-icon">${renderIcon(PLANTS[id].key)}</span>
                  <em>${PLANTS[id].name}</em>
                </span>
              `
            )
            .join('')
        : `<span class="result-unit-empty">本局未部署守卫</span>`;

      const primaryWinText = hasNextLevel
        ? `下一关 (${nextLevelCode || ''})`.replace(' ()', '')
        : '重新选卡';

      mountDialog(
        'win',
        `
          ${previewTag}
          ${saveWarnTag}
          <h2 class="modal-title result-win-title">练舞院守住了！</h2>
          <div class="result-stats-row">
            <div class="result-stat">
              <span>剩余小推车</span>
              <strong>${mowerLabel}</strong>
            </div>
            <div class="result-stat">
              <span>本局用时</span>
              <strong>${timeLabel}</strong>
            </div>
          </div>
          <div class="result-used-block">
            <div class="result-used-label">本局已使用守卫</div>
            <div class="result-used-list">${usedHtml}</div>
          </div>
          <div class="modal-actions">
            <button type="button" id="btn-result-home" class="stone-btn">回首页</button>
            <button type="button" id="btn-result-primary" class="wood-btn green-btn">${primaryWinText}</button>
          </div>
        `,
        'modal-result'
      );
    } else {
      const zDef = enemyType && ZOMBIES[enemyType] ? ZOMBIES[enemyType] : null;
      const badgeHtml = zDef
        ? `<div class="result-art result-art-tall" data-breach-enemy="${zDef.key}">${renderIcon(zDef.id)}</div>`
        : `<div class="result-art-fallback" data-breach-enemy="unknown">!</div>`;

      const laneText = typeof lostLane === 'number' ? `第 ${lostLane} 路防线被突破` : '防线被突破';
      const whoText = zDef ? `突破敌人：${zDef.name}` : '突破敌人：未知来敌';
      const timeText = formatSec(elapsedSec) ? `失守时刻：${formatSec(elapsedSec)}` : null;
      const mowerText =
        typeof laneMowerUsedAt === 'number'
          ? `该路小推车消耗于 ${formatSec(laneMowerUsedAt)}`
          : null;
      const metaLine = [whoText, timeText, mowerText].filter(Boolean).join(' · ');
      const advice = buildDefeatAdvice({ enemyType, lostLane, laneMowerUsedAt, usedPlantIds });

      mountDialog(
        'lost',
        `
          ${previewTag}
          <h2 class="modal-title result-lost-title">练舞院失守了</h2>
          <div class="result-badge result-lost-badge">${badgeHtml}</div>
          <p class="result-highlight">${laneText}</p>
          <p class="result-meta-line">${metaLine}</p>
          <p class="result-note">${advice}</p>
          <div class="modal-actions">
            <button type="button" id="btn-result-home" class="stone-btn">回首页</button>
            <button type="button" id="btn-result-primary" class="wood-btn green-btn">再试一次</button>
          </div>
        `,
        'modal-result'
      );
    }

    modalLayer.querySelector('#btn-result-home')?.addEventListener('click', () => {
      clearTrap();
      activeKind = null;
      modalLayer.innerHTML = '';
      hudLayer.inert = false;
      onGoHome?.();
    });

    modalLayer.querySelector('#btn-result-primary')?.addEventListener('click', () => {
      clearTrap();
      activeKind = null;
      modalLayer.innerHTML = '';
      hudLayer.inert = false;
      onPrimaryAction?.();
    });
  }

  function openDetail({ focusPlantId = null, liveUnit = null, deck = [], triggerEl, onClose }) {
    if (triggerEl) returnFocusEl = triggerEl;
    pauseResumeHandler = onClose;

    const focusHtml =
      focusPlantId !== null && PLANTS[focusPlantId]
        ? `<div class="detail-focus-card">${renderPlantSummaryStrip(PLANTS[focusPlantId], liveUnit)}</div>`
        : '';

    const deckIds = Array.isArray(deck) && deck.length ? deck : PLANTS.map((p) => p.id);
    const { plantCards, zombieCards } = renderAlmanacGridHtml(deckIds);

    mountDialog(
      'detail',
      `
        <h2 class="modal-title">战斗详情（已暂停）</h2>
        ${focusHtml}
        <div class="dex-scroll-body">
          <div class="dex-grid dex-grid-3">${plantCards}</div>
          <div class="dex-divider">本关来敌</div>
          <div class="dex-zombie-row">${zombieCards}</div>
        </div>
        <div class="modal-actions">
          <button type="button" id="btn-close-detail" class="wood-btn green-btn">继续战斗</button>
        </div>
      `,
      'modal-almanac',
      '#btn-close-detail'
    );

    modalLayer.querySelector('#btn-close-detail')?.addEventListener('click', () => {
      close();
      onClose?.();
    });
  }

  // 统一 Esc 键处理：确认框 -> 返回暂停并恢复按钮焦点；暂停/详情框 -> 继续游戏；结算框 -> 拦截
  function handleEscape() {
    if (activeKind === 'win' || activeKind === 'lost') {
      return true;
    }
    if (activeKind === 'confirm' && confirmCancelHandler) {
      const fn = confirmCancelHandler;
      confirmCancelHandler = null;
      fn();
      return true;
    }
    if (activeKind === 'pause' || activeKind === 'detail') {
      const resumeFn = pauseResumeHandler;
      close();
      resumeFn?.();
      return true;
    }
    return false;
  }

  return {
    openPause,
    openDetail,
    openResult,
    handleEscape,
    close,
    getKind: () => activeKind,
    isOpen: () => activeKind !== null,
  };
}
