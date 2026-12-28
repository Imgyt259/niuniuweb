(function () {
  'use strict';

  const STORAGE_KEY = 'nn_live_wall_v1';
  const MAX_TILES = 9;
  const ROOMS_POLL_MS = 60000;
  const HOT_SWAP_TIMEOUT_MS = 8500;
  const STARTUP_FALLBACK_TIMEOUT_MS = 7500;
  const HLS_STARTUP_TIMEOUT_MS = 9000;
  const VALID_LAYOUTS = new Set(['1', '2', '4', '9', 'focus']);
  const VALID_DENSITIES = new Set(['low', 'normal', 'high']);
  const VALID_QUALITY_MODES = new Set(['auto', 'source', 'hd', 'sd']);

  const DENSITY_CONFIG = Object.freeze({
    low: { maxActive: 10, lanes: 4, durationMs: 7600, minGapMs: 420 },
    normal: { maxActive: 22, lanes: 6, durationMs: 6800, minGapMs: 240 },
    high: { maxActive: 38, lanes: 8, durationMs: 6200, minGapMs: 130 },
  });

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function makeIcon(paths, size = 14) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.75');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    for (const d of paths) {
      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      svg.append(p);
    }
    return svg;
  }

  const ICONS = {
    muted: ['M9.5 4.5L5.8 7.5H3v5h2.8l3.7 3v-11z', 'M13.5 8l3.5 4', 'M17 8l-3.5 4'],
    sound: ['M9.5 4.5L5.8 7.5H3v5h2.8l3.7 3v-11z', 'M13 7.5a3.5 3.5 0 0 1 0 5', 'M15.2 5.3a6.5 6.5 0 0 1 0 9.4'],
    danmaku: ['M3 5.5h9', 'M6 10h11', 'M3 14.5h7'],
    focus: ['M3.5 8V4h4', 'M16.5 8V4h-4', 'M3.5 12v4h4', 'M16.5 12v4h-4'],
    reload: ['M16.5 10a6.5 6.5 0 1 1-1.9-4.6', 'M16.5 3.5v3.5h-3.5'],
    fullscreen: ['M3.5 7.5V4h3.5', 'M12.5 4h3.5v3.5', 'M16 12.5V16h-3.5', 'M7 16H3.5v-3.5'],
    close: ['M5.5 5.5l9 9', 'M14.5 5.5l-9 9'],
  };

  const els = {
    topbar: document.getElementById('lwTopbar'),
    topbarControls: document.getElementById('lwTopbarControls'),
    shell: document.getElementById('lwShell'),
    sidebar: document.getElementById('lwSidebar'),
    backdrop: document.getElementById('lwBackdrop'),
    togglePickerBtn: document.getElementById('lwTogglePickerBtn'),
    mobilePickerBtn: document.getElementById('lwMobilePickerBtn'),
    mobileCleanBtn: document.getElementById('lwMobileCleanBtn'),
    mobileMoreBtn: document.getElementById('lwMobileMoreBtn'),
    closeSidebarBtn: document.getElementById('lwCloseSidebarBtn'),
    selectedCount: document.getElementById('lwSelectedCount'),
    selectedCountMobile: document.getElementById('lwSelectedCountMobile'),
    liveSummary: document.getElementById('lwLiveSummary'),
    searchInput: document.getElementById('lwSearchInput'),
    liveOnlyCheck: document.getElementById('lwLiveOnlyCheck'),
    loadAllLiveBtn: document.getElementById('lwLoadAllLiveBtn'),
    clearWallBtn: document.getElementById('lwClearWallBtn'),
    refreshRoomsBtn: document.getElementById('lwRefreshRoomsBtn'),
    roomList: document.getElementById('lwRoomList'),
    qualityMode: document.getElementById('lwQualityMode'),
    danmakuToggleBtn: document.getElementById('lwDanmakuToggleBtn'),
    danmakuDensity: document.getElementById('lwDanmakuDensity'),
    muteAllBtn: document.getElementById('lwMuteAllBtn'),
    themeBtn: document.getElementById('lwThemeBtn'),
    cleanBtn: document.getElementById('lwCleanBtn'),
    shareBtn: document.getElementById('lwShareBtn'),
    singleStreamBtn: document.getElementById('lwSingleStreamBtn'),
    fullscreenBtn: document.getElementById('lwFullscreenBtn'),
    exitCleanPill: document.getElementById('lwExitCleanPill'),
    standbyBar: document.getElementById('lwStandbyBar'),
    exitStandbyBtn: document.getElementById('lwExitStandbyBtn'),
    toast: document.getElementById('lwToast'),
    stage: document.getElementById('lwStage'),
    noticeStrip: document.getElementById('lwNoticeStrip'),
    dismissNoticeBtn: document.getElementById('lwDismissNoticeBtn'),
    wallWrap: document.getElementById('lwWallWrap'),
    emptyState: document.getElementById('lwEmptyState'),
    emptyLoadLiveBtn: document.getElementById('lwEmptyLoadLiveBtn'),
    emptyOpenPickerBtn: document.getElementById('lwEmptyOpenPickerBtn'),
    grid: document.getElementById('lwGrid'),
    cdnStats: document.getElementById('lwCdnStats'),
    layoutButtons: Array.from(document.querySelectorAll('.lw-seg-btn[data-layout]')),
  };

  const state = {
    rooms: [],
    roomsById: new Map(),
    selectedIds: [],
    layout: '4',
    focusedRoomId: '',
    audibleRoomIds: new Set(),
    volumes: {},
    qualityMode: 'auto',
    danmakuEnabled: true,
    danmakuDensity: 'normal',
    theme: 'light',
    cleanMode: false,
    mobileToolsOpen: false,
    noticeDismissed: false,
    liveOnly: false,
    searchQuery: '',
    sidebarCollapsedDesktop: false,
    mobileDrawerOpen: false,
    draggingRoomId: '',
    singleAudibleBrowser: false,
    videoOnlyMutedMse: false,
    singleActiveVideoMode: false,
    activeSingleRoomId: '',
    lastAudioFocusRoomId: '',
    lastAudioFocusAt: 0,
    recentSwitchPauseCount: 0,
    toastTimer: null,
    tiles: new Map(),
    pollTimer: null,
  };

  function safePlay(videoEl) {
    if (!videoEl || typeof videoEl.play !== 'function') return Promise.resolve();
    try {
      const p = videoEl.play();
      if (p && typeof p.then === 'function') return p;
      return Promise.resolve();
    } catch (err) {
      return Promise.reject(err);
    }
  }

  function getFullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function exitDocumentFullscreen() {
    try {
      if (typeof document.exitFullscreen === 'function') {
        const p = document.exitFullscreen();
        if (p && typeof p.catch === 'function') p.catch(() => {});
        return;
      }
      if (typeof document.webkitExitFullscreen === 'function') {
        document.webkitExitFullscreen();
      }
    } catch {}
  }

  function requestElementFullscreen(el) {
    if (!el) return Promise.resolve(false);
    try {
      const fn = el.requestFullscreen || el.webkitRequestFullscreen;
      if (typeof fn !== 'function') return Promise.resolve(false);
      const res = fn.call(el);
      if (res && typeof res.then === 'function') {
        return res.then(() => true, () => false);
      }
      return Promise.resolve(true);
    } catch {
      return Promise.resolve(false);
    }
  }

  function setTileCssFullscreen(articleEl, active) {
    if (!articleEl) return;
    if (active) {
      for (const tile of state.tiles.values()) {
        if (tile.el !== articleEl) tile.el.classList.remove('is-css-fullscreen');
      }
    }
    articleEl.classList.toggle('is-css-fullscreen', Boolean(active));
    const anyActive = Boolean(document.querySelector('.lw-tile.is-css-fullscreen'));
    document.body.classList.toggle('has-css-fullscreen', anyActive);
  }

  function resolveSingleAudibleConflict(victimRoomId) {
    const winnerId =
      state.lastAudioFocusRoomId && state.lastAudioFocusRoomId !== victimRoomId && state.tiles.has(state.lastAudioFocusRoomId)
        ? state.lastAudioFocusRoomId
        : Array.from(state.audibleRoomIds).find((id) => id !== victimRoomId) || '';
    state.singleAudibleBrowser = true;
    state.lastAudioFocusRoomId = winnerId;
    state.lastAudioFocusAt = Date.now();
    state.recentSwitchPauseCount = 0;
    state.audibleRoomIds.clear();
    if (winnerId) state.audibleRoomIds.add(winnerId);
    syncAllTileAudio();
    const winnerMeta = winnerId ? state.roomsById.get(winnerId) : null;
    const winnerLabel = winnerMeta ? winnerMeta.name : (winnerId ? `直播间 ${winnerId}` : '当前房间');
    showToast(`当前浏览器仅支持单路出声，已切换为听 ${winnerLabel}（多路画面保持播放）`, 3200);
  }

  function hasAnyMutedMseWithAudioTrack() {
    for (const [rid, tile] of state.tiles.entries()) {
      if (!state.audibleRoomIds.has(rid) && tile.status === 'playing' && tile.player && tile.playerHasAudio) {
        return true;
      }
    }
    return false;
  }

  function enableVideoOnlyMutedMseMode() {
    if (state.videoOnlyMutedMse) return;
    state.videoOnlyMutedMse = true;
    for (const [rid, tile] of state.tiles.entries()) {
      if (!state.audibleRoomIds.has(rid) && tile.status === 'playing' && tile.player && tile.playerHasAudio) {
        tile.ensureAudioTrackMode(false);
      }
    }
  }

  function syncSingleStreamUI() {
    const on = Boolean(state.singleActiveVideoMode);
    if (els.singleStreamBtn) {
      els.singleStreamBtn.classList.toggle('is-on', on);
      els.singleStreamBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      const lbl = els.singleStreamBtn.querySelector('.lw-btn-label');
      if (lbl) lbl.textContent = on ? '单播保底中' : '单播保底';
    }
    if (els.standbyBar) {
      els.standbyBar.hidden = !(on && state.selectedIds.length > 1);
    }
  }

  function activateSingleStreamRoom(targetRoomId, { keepToast = false } = {}) {
    const target = state.tiles.get(targetRoomId);
    if (!target) return;
    state.activeSingleRoomId = targetRoomId;
    state.lastAudioFocusRoomId = targetRoomId;
    state.lastAudioFocusAt = Date.now();
    state.recentSwitchPauseCount = 0;

    // First release all other decoders cleanly so single-MediaPlayer browsers never see 2 active videos
    for (const [rid, tile] of state.tiles.entries()) {
      if (rid !== targetRoomId) {
        tile.enterStandby();
      }
    }

    state.audibleRoomIds.clear();
    state.audibleRoomIds.add(targetRoomId);
    syncAllTileAudio();
    syncSingleStreamUI();

    if (target.status === 'playing' && target.video && !target.video.paused) {
      target.syncAudioUI();
      return;
    }
    if (target.streamData && target.streamData.is_live && Array.isArray(target.streamData.lines) && target.streamData.lines.length) {
      const bitrate = pickBitrateForTile(target.streamData.bitrates, targetRoomId);
      const line = pickLeastLoadedLine(target.streamData.lines, '', targetRoomId, target.failedCdns);
      target.startPlayback(line, bitrate, { hotSwap: false });
      try { target.syncDanmakuState(); } catch {}
    } else {
      target.loadStream({ refresh: false, forceDirect: true });
    }
    if (!keepToast) {
      const meta = state.roomsById.get(targetRoomId);
      showToast(`已切换至 ${meta ? meta.name : targetRoomId}`, 1800);
    }
  }

  function setSingleActiveVideoMode(enabled, { preferredRoomId = '', reason = 'manual' } = {}) {
    const next = Boolean(enabled);
    state.singleActiveVideoMode = next;
    if (next) {
      const pick =
        (preferredRoomId && state.tiles.has(preferredRoomId) && preferredRoomId) ||
        Array.from(state.audibleRoomIds).find((id) => state.tiles.has(id)) ||
        state.selectedIds.find((id) => {
          const t = state.tiles.get(id);
          return t && t.status === 'playing' && t.video && !t.video.paused;
        }) ||
        state.selectedIds[0] ||
        '';
      syncSingleStreamUI();
      if (pick) {
        activateSingleStreamRoom(pick, { keepToast: true });
      }
      if (reason === 'browser-lock') {
        showToast('已自动开启单播保底（防卡顿），点任意待机卡片可秒切', 3600);
      } else {
        showToast('已开启单播保底，仅解码 1 路画面、点其他卡片秒切', 2600);
      }
      return;
    }

    state.activeSingleRoomId = '';
    syncSingleStreamUI();
    for (const tile of state.tiles.values()) {
      if (tile.status === 'standby') {
        tile.loadStream({ refresh: false, forceDirect: true });
      }
    }
    showToast('已恢复多路同播模式', 2000);
  }

  function showToast(msg, ms = 2200) {
    if (!els.toast || !msg) return;
    els.toast.textContent = String(msg);
    els.toast.hidden = false;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      els.toast.hidden = true;
      state.toastTimer = null;
    }, ms);
  }

  function isTouchOrCompactViewport() {
    return Boolean(window.matchMedia && window.matchMedia('(max-width: 680px), (hover: none)').matches);
  }

  function safeHttpUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (s.startsWith('/') && !s.startsWith('//')) return s;
    try {
      const u = new URL(s);
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
    } catch {}
    return '';
  }

  function isMobileViewport() {
    return window.matchMedia && window.matchMedia('(max-width: 1024px)').matches;
  }

  function resolveSharedHomeNightDefault() {
    try {
      const raw = localStorage.getItem('nn-home-theme');
      const mode = (raw === 'auto' || raw === 'light' || raw === 'dark' || raw === 'system') ? raw : 'auto';
      const sysDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme:dark)').matches);
      const hour = new Date().getHours();
      if (mode === 'dark') return true;
      if (mode === 'light') return false;
      if (mode === 'system') return sysDark;
      return hour < 5 || hour >= 20;
    } catch {
      return false;
    }
  }

  function loadPersistedState() {
    let hasExplicitTheme = false;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (VALID_LAYOUTS.has(String(parsed.layout))) state.layout = String(parsed.layout);
          if (Array.isArray(parsed.selectedIds)) {
            state.selectedIds = parsed.selectedIds
              .map((id) => String(id || '').trim())
              .filter((id) => /^\d{1,16}$/.test(id))
              .slice(0, MAX_TILES);
          }
          if (parsed.focusedRoomId && /^\d{1,16}$/.test(String(parsed.focusedRoomId))) {
            state.focusedRoomId = String(parsed.focusedRoomId);
          }
          if (typeof parsed.danmakuEnabled === 'boolean') state.danmakuEnabled = parsed.danmakuEnabled;
          if (VALID_DENSITIES.has(String(parsed.danmakuDensity))) state.danmakuDensity = String(parsed.danmakuDensity);
          if (VALID_QUALITY_MODES.has(String(parsed.qualityMode))) state.qualityMode = String(parsed.qualityMode);
          if (parsed.theme === 'dark' || parsed.theme === 'light') {
            state.theme = parsed.theme;
            hasExplicitTheme = true;
          }
          if (typeof parsed.noticeDismissed === 'boolean') state.noticeDismissed = parsed.noticeDismissed;
          if (parsed.volumes && typeof parsed.volumes === 'object') {
            const nextVols = {};
            for (const [k, v] of Object.entries(parsed.volumes).slice(0, 32)) {
              if (/^\d{1,16}$/.test(k) && Number.isFinite(Number(v))) {
                nextVols[k] = Math.round(Math.max(0, Math.min(1, Number(v))) * 20) / 20;
              }
            }
            state.volumes = nextVols;
          }
        }
      }
    } catch {}
    if (!hasExplicitTheme && resolveSharedHomeNightDefault()) {
      state.theme = 'dark';
    }

    try {
      const qs = new URLSearchParams(window.location.search);
      const qLayout = qs.get('layout');
      if (qLayout && VALID_LAYOUTS.has(qLayout)) state.layout = qLayout;
      const qRooms = qs.get('rooms');
      if (qRooms) {
        const ids = qRooms.split(',').map((s) => s.trim()).filter((s) => /^\d{1,16}$/.test(s));
        if (ids.length) state.selectedIds = Array.from(new Set(ids)).slice(0, MAX_TILES);
      }
      const qDm = qs.get('danmaku');
      if (qDm === '0' || qDm === 'false') state.danmakuEnabled = false;
      else if (qDm === '1' || qDm === 'true') state.danmakuEnabled = true;
      const qDensity = qs.get('density');
      if (qDensity && VALID_DENSITIES.has(qDensity)) state.danmakuDensity = qDensity;
      const qQuality = qs.get('quality');
      if (qQuality && VALID_QUALITY_MODES.has(qQuality)) state.qualityMode = qQuality;
    } catch {}
  }

  function persistState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        layout: state.layout,
        selectedIds: state.selectedIds,
        focusedRoomId: state.focusedRoomId,
        qualityMode: state.qualityMode,
        danmakuEnabled: state.danmakuEnabled,
        danmakuDensity: state.danmakuDensity,
        theme: state.theme,
        noticeDismissed: state.noticeDismissed,
        volumes: state.volumes,
      }));
    } catch {}
  }

  function getHostLoadCounts(excludeRoomId) {
    const counts = new Map();
    for (const [rid, tile] of state.tiles.entries()) {
      if (rid === excludeRoomId) continue;
      if (tile.activeHost) {
        counts.set(tile.activeHost, (counts.get(tile.activeHost) || 0) + 1);
      }
    }
    return counts;
  }

  function updateCdnStatsBar() {
    if (!els.cdnStats) return;
    const counts = getHostLoadCounts('');
    if (!counts.size) {
      els.cdnStats.textContent = '';
      return;
    }
    const parts = [];
    for (const [host, count] of counts.entries()) {
      const label = host.startsWith('al.') ? 'AL' : host.startsWith('tx.') ? 'TX' : host.startsWith('hs.') ? 'HS' : host.split('.')[0].toUpperCase();
      parts.push(`${label}×${count}`);
    }
    els.cdnStats.textContent = `当前分流：${parts.join(' / ')}`;
  }

  function pickLeastLoadedLine(lines, preferredCdn, excludeRoomId, failedCdns) {
    const list = Array.isArray(lines) ? lines.filter((l) => l && (l.flv_url || l.hls_url)) : [];
    if (!list.length) return null;
    if (preferredCdn) {
      const exact = list.find((l) => l.cdn === preferredCdn && !(failedCdns && failedCdns.has(l.cdn)));
      if (exact) return exact;
    }
    const candidates = failedCdns && failedCdns.size ? list.filter((l) => !failedCdns.has(l.cdn)) : list;
    const pool = candidates.length ? candidates : list;
    const hostCounts = getHostLoadCounts(excludeRoomId);

    // AL is measured most stable (0 early EOFs); allow up to 2 streams on AL before spilling to HS then TX,
    // while keeping max connections per origin well below Chrome's 6 HTTP/1.1 limit.
    const cdnRank = { AL: 0, HS: 1, TX: 2 };
    let best = pool[0];
    let bestScore = Infinity;
    for (let i = 0; i < pool.length; i++) {
      const line = pool[i];
      const host = line.host || line.hls_host || '';
      const rawLoad = hostCounts.get(host) || 0;
      const effectiveLoad = line.cdn === 'AL' && rawLoad < 2 ? 0 : rawLoad;
      const rank = Object.hasOwn(cdnRank, line.cdn) ? cdnRank[line.cdn] : (3 + i);
      const score = effectiveLoad * 10 + rank;
      if (score < bestScore) {
        bestScore = score;
        best = line;
      }
    }
    return best;
  }

  function pickBitrateForTile(bitrates, roomId) {
    const list = Array.isArray(bitrates) ? bitrates : [];
    const nonZero = list
      .filter((b) => b && b.bitrate > 0)
      .map((b) => b.bitrate)
      .sort((a, b) => a - b);

    if (state.qualityMode === 'source') return 0;
    if (state.qualityMode === 'sd') return nonZero.length ? nonZero[0] : 0;

    if (state.qualityMode === 'hd') {
      const exactHd = nonZero.find((r) => r >= 1800 && r <= 2500);
      if (exactHd) return exactHd;
      const below4k = nonZero.filter((r) => r >= 1200 && r <= 4000);
      if (below4k.length) return below4k[0];
      return 0;
    }

    const tileCount = Math.max(1, state.selectedIds.length);
    const isFocusedMain = state.layout === 'focus' && state.focusedRoomId === roomId;
    if (state.layout === '1' || tileCount <= 1 || state.singleActiveVideoMode) {
      return 0;
    }
    // On mobile phones with 2+ concurrent streams, cap auto mode to lightweight HD/SD instead of dual 蓝光
    // to prevent main-thread MSE demux stutter and mobile hardware decoder contention.
    if (isTouchOrCompactViewport() && tileCount >= 2) {
      const mobileHd = nonZero.find((r) => r >= 1200 && r <= 2500);
      return mobileHd || (nonZero.length ? nonZero[0] : 0);
    }
    if (state.layout === '2' || tileCount <= 2 || isFocusedMain) {
      return 0;
    }
    if (tileCount <= 4) {
      const hd = nonZero.find((r) => r >= 1800 && r <= 4000);
      return hd || 0;
    }
    return nonZero.length ? nonZero[0] : 0;
  }

  function formatResolutionLabel(videoEl) {
    if (!videoEl) return { short: '', full: '' };
    const w = Number(videoEl.videoWidth) || 0;
    const h = Number(videoEl.videoHeight) || 0;
    if (w <= 0 || h <= 0) return { short: '', full: '' };
    const shortDim = Math.min(w, h);
    let label = `${shortDim}p`;
    if (shortDim >= 2100) label = '4K';
    else if (shortDim >= 1400) label = '1440p';
    else if (shortDim >= 1000) label = '1080p';
    else if (shortDim >= 680) label = '720p';
    return { short: label, full: `${w}×${h}` };
  }

  function appendRatioToUrl(rawUrl, bitrate) {
    if (!rawUrl) return '';
    const rate = Number(bitrate) || 0;
    if (rate <= 0) return rawUrl;
    const sep = rawUrl.includes('?') ? '&' : '?';
    return `${rawUrl}${sep}ratio=${encodeURIComponent(String(rate))}`;
  }

  function supportsMpegtsFlv() {
    if (typeof window.mpegts === 'undefined' || typeof window.mpegts.isSupported !== 'function') {
      return false;
    }
    if (!window.mpegts.isSupported()) return false;
    if (typeof window.mpegts.getFeatureList === 'function') {
      try {
        const features = window.mpegts.getFeatureList();
        if (features && features.mseLivePlayback === false) return false;
      } catch {}
    }
    return true;
  }

  function supportsNativeHls(videoEl) {
    return Boolean(videoEl && typeof videoEl.canPlayType === 'function' && videoEl.canPlayType('application/vnd.apple.mpegurl'));
  }

  function disposeMpegtsPlayer(player, videoEl) {
    if (videoEl) {
      try { videoEl.pause(); } catch {}
    }
    if (player) {
      try { player.destroy(); } catch {}
    }
    if (videoEl) {
      videoEl.removeAttribute('src');
      videoEl.muted = true;
      try { videoEl.load(); } catch {}
    }
  }

  function createDanmakuOverlay(containerEl) {
    let activeCount = 0;
    const laneReadyAt = [];
    let lastSpawnAt = 0;
    const animations = new Set();

    function getBudget() {
      const base = DENSITY_CONFIG[state.danmakuDensity] || DENSITY_CONFIG.normal;
      const tileCount = Math.max(1, state.selectedIds.length);
      const compact = Boolean(window.matchMedia && window.matchMedia('(max-width: 680px)').matches);
      const scale = (tileCount >= 7 ? 0.55 : tileCount >= 4 ? 0.75 : 1) * (compact ? 0.65 : 1);
      return {
        maxActive: Math.max(3, Math.floor(base.maxActive * scale)),
        lanes: Math.max(2, Math.min(compact ? 4 : 99, Math.floor(base.lanes * (tileCount >= 7 ? 0.75 : 1)))),
        durationMs: base.durationMs,
        minGapMs: Math.round(base.minGapMs / scale),
        compact,
      };
    }

    function push(msg) {
      if (!msg || !msg.content || document.hidden || containerEl.hidden) return;
      const now = performance.now();
      const budget = getBudget();
      if (activeCount >= budget.maxActive) return;
      if (now - lastSpawnAt < budget.minGapMs) return;

      const width = containerEl.clientWidth || 480;
      const height = containerEl.clientHeight || 270;
      if (width < 120 || height < 80) return;

      let chosenLane = -1;
      let earliestLane = 0;
      let earliestTs = Infinity;
      for (let i = 0; i < budget.lanes; i++) {
        const readyTs = laneReadyAt[i] || 0;
        if (readyTs <= now) {
          chosenLane = i;
          break;
        }
        if (readyTs < earliestTs) {
          earliestTs = readyTs;
          earliestLane = i;
        }
      }
      if (chosenLane === -1) {
        if (earliestTs - now > 900) return;
        chosenLane = earliestLane;
      }

      const item = document.createElement('span');
      item.className = 'lw-danmaku-item';
      item.textContent = msg.content;
      if (msg.color && /^#[0-9a-f]{6}$/i.test(msg.color)) {
        item.style.color = msg.color;
      }
      const topOffset = budget.compact ? 10 : 42;
      const maxBand = budget.compact ? height * 0.48 : height * 0.48;
      const laneHeight = budget.compact
        ? Math.min(20, Math.max(15, Math.floor(maxBand / budget.lanes)))
        : Math.min(26, Math.max(18, Math.floor(maxBand / budget.lanes)));
      item.style.top = `${topOffset + chosenLane * laneHeight}px`;
      containerEl.append(item);

      const textWidth = item.offsetWidth || (msg.content.length * 14);
      const distance = width + textWidth + 32;
      const duration = budget.durationMs + Math.floor(Math.random() * 900);
      laneReadyAt[chosenLane] = now + Math.max(900, Math.round((textWidth / distance) * duration) + 320);
      lastSpawnAt = now;
      activeCount++;

      const cleanup = () => {
        activeCount = Math.max(0, activeCount - 1);
        item.remove();
      };

      if (typeof item.animate === 'function') {
        const anim = item.animate(
          [
            { transform: 'translate3d(0, 0, 0)' },
            { transform: `translate3d(-${distance}px, 0, 0)` },
          ],
          { duration, easing: 'linear', fill: 'forwards' }
        );
        animations.add(anim);
        anim.onfinish = () => {
          animations.delete(anim);
          cleanup();
        };
        anim.oncancel = () => {
          animations.delete(anim);
          cleanup();
        };
      } else {
        setTimeout(cleanup, duration);
      }
    }

    function clear() {
      for (const anim of Array.from(animations)) {
        try { anim.cancel(); } catch {}
      }
      animations.clear();
      activeCount = 0;
      containerEl.replaceChildren();
    }

    return { push, clear };
  }

  function createTileController(roomId) {
    const roomMeta = state.roomsById.get(roomId) || {
      room_id: roomId,
      name: `直播间 ${roomId}`,
      category: '',
      huya_url: `https://www.huya.com/${encodeURIComponent(roomId)}`,
      policy: 'allow',
    };

    const article = document.createElement('article');
    article.className = 'lw-tile';
    article.dataset.roomId = roomId;
    article.dataset.state = 'loading';

    const videoStage = document.createElement('div');
    videoStage.className = 'lw-video-stage';

    const configureInlineVideo = (v, cls) => {
      v.className = cls;
      v.playsInline = true;
      v.setAttribute('playsinline', '');
      v.setAttribute('webkit-playsinline', '');
      v.setAttribute('x5-playsinline', 'true');
      v.setAttribute('x5-video-player-type', 'h5');
      v.disableRemotePlayback = true;
      v.muted = true;
      v.autoplay = true;
      return v;
    };

    const videoA = configureInlineVideo(document.createElement('video'), 'lw-video is-active');
    const videoB = configureInlineVideo(document.createElement('video'), 'lw-video is-standby');

    const danmakuLayer = document.createElement('div');
    danmakuLayer.className = 'lw-danmaku-layer';
    danmakuLayer.setAttribute('aria-hidden', 'true');

    videoStage.append(videoA, videoB, danmakuLayer);

    // Corner Head HUD (draggable only on pointer/desktop devices to avoid touch drag ghosts)
    const head = document.createElement('div');
    head.className = 'lw-tile-head';
    if (!isTouchOrCompactViewport()) {
      head.draggable = true;
    }

    const titleBox = document.createElement('div');
    titleBox.className = 'lw-tile-title-box';
    const liveDot = document.createElement('span');
    liveDot.className = 'lw-tile-live-dot';
    const nameEl = document.createElement('span');
    nameEl.className = 'lw-tile-name';
    nameEl.textContent = roomMeta.name;
    const eqBars = document.createElement('span');
    eqBars.className = 'lw-audio-eq';
    eqBars.setAttribute('aria-hidden', 'true');
    eqBars.append(document.createElement('i'), document.createElement('i'), document.createElement('i'));
    const tagEl = document.createElement('span');
    tagEl.className = 'lw-tile-tag';
    tagEl.textContent = '连接中';
    const swapPill = document.createElement('span');
    swapPill.className = 'lw-tile-swap-pill';
    swapPill.textContent = '热切中…';
    swapPill.hidden = true;
    const quickUnmuteBtn = document.createElement('button');
    quickUnmuteBtn.type = 'button';
    quickUnmuteBtn.className = 'lw-quick-unmute-btn';
    quickUnmuteBtn.append(makeIcon(ICONS.sound, 12), document.createTextNode('点击开声'));
    quickUnmuteBtn.title = '开启当前直播间声音';
    quickUnmuteBtn.hidden = true;
    titleBox.append(liveDot, nameEl, eqBars, tagEl, swapPill, quickUnmuteBtn);

    const headActions = document.createElement('div');
    headActions.className = 'lw-tile-head-actions';

    const pinTopBtn = document.createElement('button');
    pinTopBtn.type = 'button';
    pinTopBtn.className = 'lw-ctl-btn lw-pin-top-btn';
    pinTopBtn.textContent = '置顶';
    pinTopBtn.title = '移动到第 1 格';
    pinTopBtn.hidden = true;

    const focusBtn = document.createElement('button');
    focusBtn.type = 'button';
    focusBtn.className = 'lw-ctl-btn';
    focusBtn.append(makeIcon(ICONS.focus, 13), document.createTextNode('聚焦'));
    focusBtn.title = '在聚焦模式下放大该画面（也可双击画面）';

    const dataLink = document.createElement('a');
    dataLink.className = 'lw-ctl-btn lw-head-ext-link';
    dataLink.href = `/data#/room/${encodeURIComponent(roomId)}`;
    dataLink.title = `查看 ${roomMeta.name} 实时数据看板`;
    dataLink.textContent = '数据';

    const starLink = (!roomMeta.is_core && roomMeta.star_url && String(roomMeta.star_url).startsWith('/star/'))
      ? (() => {
        const a = document.createElement('a');
        a.className = 'lw-ctl-btn lw-head-ext-link';
        a.href = roomMeta.star_url;
        a.title = `进入 ${roomMeta.name} 专属星球`;
        a.textContent = '星球';
        return a;
      })()
      : null;

    const extLink = document.createElement('a');
    extLink.className = 'lw-ctl-btn';
    extLink.href = safeHttpUrl(roomMeta.huya_url) || `https://www.huya.com/${encodeURIComponent(roomId)}`;
    extLink.target = '_blank';
    extLink.rel = 'noopener noreferrer';
    extLink.textContent = '虎牙 ↗';

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'lw-ctl-btn is-icon-only';
    removeBtn.append(makeIcon(ICONS.close, 13));
    removeBtn.title = `移出 ${roomMeta.name}`;
    removeBtn.setAttribute('aria-label', `移出 ${roomMeta.name}`);

    if (starLink) headActions.append(pinTopBtn, focusBtn, dataLink, starLink, extLink, removeBtn);
    else headActions.append(pinTopBtn, focusBtn, dataLink, extLink, removeBtn);
    head.append(titleBox, headActions);

    // Status overlay
    const overlay = document.createElement('div');
    overlay.className = 'lw-tile-overlay';
    const coverImg = document.createElement('img');
    coverImg.className = 'lw-tile-cover';
    coverImg.alt = '';
    coverImg.referrerPolicy = 'no-referrer';
    coverImg.hidden = true;
    const overlayTitle = document.createElement('div');
    overlayTitle.className = 'lw-overlay-title';
    overlayTitle.textContent = '正在获取虎牙直播流…';
    const overlayDesc = document.createElement('div');
    overlayDesc.className = 'lw-overlay-desc';
    const overlayActions = document.createElement('div');
    overlayActions.className = 'lw-overlay-actions';
    overlay.append(coverImg, overlayTitle, overlayDesc, overlayActions);

    // Floating Footer HUD
    const foot = document.createElement('div');
    foot.className = 'lw-tile-foot';

    const footLeft = document.createElement('div');
    footLeft.className = 'lw-foot-left';

    const audioBtn = document.createElement('button');
    audioBtn.type = 'button';
    audioBtn.className = 'lw-ctl-btn';
    audioBtn.title = '单击独立开关声音；双击或右键仅听这一路';
    const audioIconWrap = document.createElement('span');
    audioIconWrap.style.display = 'inline-flex';
    audioIconWrap.append(makeIcon(ICONS.muted, 14));
    const audioText = document.createElement('span');
    audioText.textContent = '静音';
    audioBtn.append(audioIconWrap, audioText);

    const savedVol = Number.isFinite(Number(state.volumes[roomId]))
      ? Math.max(0, Math.min(1, Number(state.volumes[roomId])))
      : 0.8;

    const volSlider = document.createElement('input');
    volSlider.type = 'range';
    volSlider.className = 'lw-vol-slider';
    volSlider.min = '0';
    volSlider.max = '1';
    volSlider.step = '0.05';
    volSlider.value = String(savedVol);
    volSlider.setAttribute('aria-label', `${roomMeta.name} 音量`);

    const tileDmBtn = document.createElement('button');
    tileDmBtn.type = 'button';
    tileDmBtn.className = 'lw-ctl-btn';
    const tileDmText = document.createElement('span');
    tileDmText.textContent = '弹幕开';
    tileDmBtn.append(makeIcon(ICONS.danmaku, 13), tileDmText);
    tileDmBtn.title = '开关当前画面弹幕';

    footLeft.append(audioBtn, volSlider, tileDmBtn);

    const footRight = document.createElement('div');
    footRight.className = 'lw-foot-right';

    const lineSelect = document.createElement('select');
    lineSelect.className = 'lw-ctl-select';
    lineSelect.setAttribute('aria-label', `${roomMeta.name} 线路`);

    const rateSelect = document.createElement('select');
    rateSelect.className = 'lw-ctl-select';
    rateSelect.setAttribute('aria-label', `${roomMeta.name} 清晰度`);

    const reloadBtn = document.createElement('button');
    reloadBtn.type = 'button';
    reloadBtn.className = 'lw-ctl-btn is-icon-only';
    reloadBtn.append(makeIcon(ICONS.reload, 13));
    reloadBtn.title = '重新拉流';
    reloadBtn.setAttribute('aria-label', `重新拉流 ${roomMeta.name}`);

    const tileFsBtn = document.createElement('button');
    tileFsBtn.type = 'button';
    tileFsBtn.className = 'lw-ctl-btn is-icon-only';
    tileFsBtn.append(makeIcon(ICONS.fullscreen, 13));
    tileFsBtn.title = '单格全屏';
    tileFsBtn.setAttribute('aria-label', `单格全屏 ${roomMeta.name}`);

    footRight.append(lineSelect, rateSelect, reloadBtn, tileFsBtn);
    foot.append(footLeft, footRight);

    article.append(videoStage, head, overlay, foot);

    const dmOverlay = createDanmakuOverlay(danmakuLayer);

    const ctrl = {
      roomId,
      el: article,
      video: videoA,
      standbyVideo: videoB,
      player: null,
      standbyPlayer: null,
      standbyTimer: null,
      retiringPlayer: null,
      retiringVideo: null,
      retiringTimer: null,
      streamData: null,
      activeLine: null,
      activeHost: '',
      activeBitrate: 0,
      manualBitrate: false,
      failedCdns: new Set(),
      guardAccepted: false,
      destroyed: false,
      retryToken: 0,
      swapToken: 0,
      status: 'loading',
      volume: savedVol,
      tileDanmakuOn: true,
      dmClient: null,
      dmUid: 0,
      watchdogTimer: null,
      lastWatchTime: 0,
      lastWatchPainted: 0,
      lastWatchRendered: 0,
      lastWatchTickAt: 0,
      stallTicks: 0,
      paintedFrames: 0,
      lastPaintedAt: 0,
      rvfcHandle: 0,
      rvfcVideo: null,
      lastHealAt: 0,
      autoHealCount: 0,
      mediaSig: '',
      lastMediaSwapAt: 0,
      controlsHideTimer: null,
      startupTimer: null,
      autoResumeTimer: null,
      stablePlayTimer: null,
      autoResumeWindowAt: 0,
      autoResumeCount: 0,
      browserSingleVideoPaused: false,
      inNativeFullscreen: false,
      suppressPause: false,
      playerHasAudio: true,
      pendingAudioMode: null,
      offlinePollCount: 0,

      clearControlsTimer() {
        if (ctrl.controlsHideTimer) {
          clearTimeout(ctrl.controlsHideTimer);
          ctrl.controlsHideTimer = null;
        }
      },

      clearStartupTimer() {
        if (ctrl.startupTimer) {
          clearTimeout(ctrl.startupTimer);
          ctrl.startupTimer = null;
        }
      },

      clearAutoResumeTimer() {
        if (ctrl.autoResumeTimer) {
          clearTimeout(ctrl.autoResumeTimer);
          ctrl.autoResumeTimer = null;
        }
      },

      clearStablePlayTimer() {
        if (ctrl.stablePlayTimer) {
          clearTimeout(ctrl.stablePlayTimer);
          ctrl.stablePlayTimer = null;
        }
      },

      hideControls() {
        ctrl.clearControlsTimer();
        article.classList.remove('is-controls-open');
      },

      showControlsTemporarily(ms = 3500) {
        if (ctrl.destroyed) return;
        article.classList.add('is-controls-open');
        ctrl.clearControlsTimer();
        if (ms > 0) {
          ctrl.controlsHideTimer = setTimeout(() => {
            ctrl.controlsHideTimer = null;
            if (!ctrl.destroyed && ctrl.status === 'playing') {
              article.classList.remove('is-controls-open');
            }
          }, ms);
        }
      },

      setPinVisible(visible) {
        pinTopBtn.hidden = !visible;
      },

      markOfflineSmooth(titleText) {
        ctrl.destroyPlayer();
        ctrl.stopDanmaku();
        ctrl.hideControls();
        ctrl.setState('offline', '已下播');
        ctrl.setOverlay(
          '主播当前未开播',
          titleText || '开播后会自动重新接入，或点击下方按钮手动刷新。',
          [
            { label: '刷新状态', primary: true, onClick: () => ctrl.loadStream({ refresh: true }) },
            { label: '去虎牙直播间 ↗', href: (ctrl.streamData && ctrl.streamData.huya_url) || roomMeta.huya_url },
          ],
          (ctrl.streamData && ctrl.streamData.cover_url) || roomMeta.avatar
        );
      },

      enterStandby() {
        if (ctrl.destroyed) return;
        ctrl.clearAutoResumeTimer();
        ctrl.clearStablePlayTimer();
        ctrl.destroyPlayer();
        ctrl.stopDanmaku();
        ctrl.hideControls();
        ctrl.browserSingleVideoPaused = false;
        ctrl.setState('standby', '待机 · 点此秒切');
        ctrl.setOverlay(
          `${roomMeta.name} · 单播保底待机`,
          '点击此卡片即可切换观看，释放后台解码避免手机卡顿。',
          [
            {
              label: '点击切换观看',
              primary: true,
              onClick: () => activateSingleStreamRoom(roomId),
            },
          ],
          (ctrl.streamData && ctrl.streamData.cover_url) || roomMeta.avatar
        );
      },

      setOverlay(title, desc, actions = [], coverUrl = '') {
        overlayTitle.textContent = title || '';
        overlayDesc.textContent = desc || '';
        overlayActions.replaceChildren();
        for (const act of actions) {
          if (act.href) {
            const a = document.createElement('a');
            a.className = 'lw-btn' + (act.primary ? ' lw-btn-primary' : '');
            a.href = safeHttpUrl(act.href);
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.textContent = act.label;
            overlayActions.append(a);
          } else {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'lw-btn' + (act.primary ? ' lw-btn-primary' : '');
            b.textContent = act.label;
            b.addEventListener('click', act.onClick);
            overlayActions.append(b);
          }
        }
        const safeCover = safeHttpUrl(coverUrl);
        if (safeCover) {
          coverImg.src = safeCover;
          coverImg.hidden = false;
        } else {
          coverImg.hidden = true;
        }
        overlay.hidden = false;
      },

      hideOverlay() {
        overlay.hidden = true;
      },

      setState(nextState, badgeText) {
        ctrl.status = nextState;
        article.dataset.state = nextState;
        if (badgeText != null) tagEl.textContent = badgeText;
      },

      refreshResolutionBadge() {
        if (ctrl.status !== 'playing' || !ctrl.activeLine) return;
        const rateLabel = ((ctrl.streamData && ctrl.streamData.bitrates) || []).find((b) => b.bitrate === ctrl.activeBitrate)?.name || '原画';
        const resInfo = formatResolutionLabel(ctrl.video);
        const parts = [ctrl.activeLine.label || ctrl.activeLine.cdn, rateLabel];
        if (resInfo.short) parts.push(resInfo.short);
        tagEl.textContent = parts.join(' · ');
        tagEl.title = resInfo.full ? `真实视频分辨率 ${resInfo.full}` : '';
      },

      syncAudioUI() {
        const isAudible = state.audibleRoomIds.has(roomId);
        if (isAudible && !(ctrl.volume > 0)) {
          ctrl.volume = 0.8;
          volSlider.value = '0.8';
        }
        ctrl.video.muted = !isAudible;
        ctrl.video.volume = ctrl.volume;
        ctrl.standbyVideo.muted = true;
        if (state.videoOnlyMutedMse && ctrl.status === 'playing' && ctrl.player) {
          if (!isAudible && ctrl.playerHasAudio) {
            ctrl.ensureAudioTrackMode(false);
          } else if (isAudible && !ctrl.playerHasAudio) {
            ctrl.ensureAudioTrackMode(true);
          } else if (ctrl.playerHasAudio === isAudible && ctrl.pendingAudioMode !== null) {
            ctrl.abortStandby();
          }
        }
        if (isAudible && ctrl.status === 'playing' && ctrl.video.paused && !ctrl.standbyPlayer && ctrl.pendingAudioMode !== true) {
          safePlay(ctrl.video).catch(() => {});
        }
        article.classList.toggle('is-audible', isAudible);
        audioBtn.classList.toggle('is-on', isAudible);
        audioIconWrap.replaceChildren(makeIcon(isAudible ? ICONS.sound : ICONS.muted, 14));
        audioText.textContent = isAudible ? '开声' : '静音';
        // Show an always-visible one-click unmute pill in the header when all tiles are muted and this tile is playing
        quickUnmuteBtn.hidden = !(ctrl.status === 'playing' && state.audibleRoomIds.size === 0);
      },

      stopDanmaku() {
        if (ctrl.dmClient) {
          ctrl.dmClient.close();
          ctrl.dmClient = null;
        }
        ctrl.dmUid = 0;
        dmOverlay.clear();
      },

      syncDanmakuState() {
        const effectiveOn = state.danmakuEnabled && ctrl.tileDanmakuOn;
        tileDmBtn.classList.toggle('is-on', effectiveOn);
        tileDmText.textContent = effectiveOn ? '弹幕开' : '弹幕关';
        danmakuLayer.hidden = !effectiveOn;

        const uid = Number(ctrl.streamData && ctrl.streamData.presenter_uid) || 0;
        const canConnect =
          effectiveOn &&
          !ctrl.destroyed &&
          Boolean(ctrl.streamData && ctrl.streamData.is_live) &&
          uid > 0 &&
          window.NNHuyaDanmaku &&
          typeof window.NNHuyaDanmaku.createClient === 'function';

        if (!canConnect) {
          ctrl.stopDanmaku();
          return;
        }

        if (ctrl.dmClient && ctrl.dmUid === uid) return;
        ctrl.stopDanmaku();
        ctrl.dmUid = uid;
        ctrl.dmClient = window.NNHuyaDanmaku.createClient({
          presenterUid: uid,
          onMessage: (msg) => {
            if (!ctrl.destroyed) dmOverlay.push(msg);
          },
        });
      },

      flushRetiringPlayer() {
        if (ctrl.retiringTimer) {
          clearTimeout(ctrl.retiringTimer);
          ctrl.retiringTimer = null;
        }
        if (ctrl.retiringPlayer) {
          const p = ctrl.retiringPlayer;
          const v = ctrl.retiringVideo;
          ctrl.retiringPlayer = null;
          ctrl.retiringVideo = null;
          disposeMpegtsPlayer(p, v);
        }
      },

      abortStandby() {
        ctrl.swapToken++;
        ctrl.pendingAudioMode = null;
        if (ctrl.standbyTimer) {
          clearTimeout(ctrl.standbyTimer);
          ctrl.standbyTimer = null;
        }
        ctrl.flushRetiringPlayer();
        if (ctrl.standbyPlayer) {
          disposeMpegtsPlayer(ctrl.standbyPlayer, ctrl.standbyVideo);
          ctrl.standbyPlayer = null;
        } else {
          ctrl.standbyVideo.removeAttribute('src');
        }
        swapPill.hidden = true;
      },

      async ensureAudioTrackMode(wantAudio) {
        const targetAudio = Boolean(wantAudio);
        if (ctrl.destroyed || ctrl.status !== 'playing' || !ctrl.player || !ctrl.activeLine) return;
        if (ctrl.playerHasAudio === targetAudio) {
          if (ctrl.pendingAudioMode !== null) ctrl.abortStandby();
          return;
        }
        if (ctrl.pendingAudioMode === targetAudio) return;
        if (!supportsMpegtsFlv()) return;
        ctrl.abortStandby();
        ctrl.pendingAudioMode = targetAudio;
        const myReqSwap = ctrl.swapToken;

        // Immediately mute & pause outgoing audible MSE video (keeping its last painted frame visible)
        // so Android Chromium releases AudioFocus right away before incoming tile unmutes.
        if (!targetAudio && ctrl.video) {
          ctrl.clearAutoResumeTimer();
          ctrl.video.muted = true;
          try { ctrl.video.pause(); } catch {}
        }

        let targetLine = ctrl.activeLine;
        try {
          const res = await fetch(`/api/live-wall/stream/${encodeURIComponent(roomId)}`, {
            headers: { Accept: 'application/json' },
            cache: 'no-store',
          });
          if (res.ok) {
            const payload = await res.json().catch(() => null);
            if (payload && payload.is_live && Array.isArray(payload.lines) && payload.lines.length) {
              ctrl.streamData = payload;
              const matched = payload.lines.find((l) => l.cdn === ctrl.activeLine.cdn);
              targetLine = matched || pickLeastLoadedLine(payload.lines, '', roomId, ctrl.failedCdns) || payload.lines[0];
            }
          }
        } catch {}

        if (ctrl.destroyed || ctrl.status !== 'playing' || ctrl.swapToken !== myReqSwap || ctrl.pendingAudioMode !== targetAudio) {
          if (ctrl.swapToken === myReqSwap && ctrl.pendingAudioMode === targetAudio) {
            ctrl.pendingAudioMode = null;
          }
          return;
        }
        ctrl.hotSwapPlayback(targetLine, ctrl.activeBitrate, {
          isRecovery: false,
          hasAudio: targetAudio,
          immediateRetire: true,
          silentPill: true,
        });
      },

      stopFrameTracker() {
        if (ctrl.rvfcHandle && ctrl.rvfcVideo && typeof ctrl.rvfcVideo.cancelVideoFrameCallback === 'function') {
          try { ctrl.rvfcVideo.cancelVideoFrameCallback(ctrl.rvfcHandle); } catch {}
        }
        ctrl.rvfcHandle = 0;
        ctrl.rvfcVideo = null;
      },

      startFrameTracker(videoEl) {
        ctrl.stopFrameTracker();
        if (!videoEl || typeof videoEl.requestVideoFrameCallback !== 'function') return;
        ctrl.rvfcVideo = videoEl;
        ctrl.lastPaintedMediaTime = -1;
        const onFrame = (_now, metadata) => {
          if (ctrl.destroyed || ctrl.rvfcVideo !== videoEl) return;
          const mediaTime = metadata && Number.isFinite(metadata.mediaTime) ? metadata.mediaTime : null;
          if (mediaTime === null || mediaTime !== ctrl.lastPaintedMediaTime) {
            if (mediaTime !== null) ctrl.lastPaintedMediaTime = mediaTime;
            ctrl.paintedFrames++;
            ctrl.lastPaintedAt = performance.now();
          }
          try {
            ctrl.rvfcHandle = videoEl.requestVideoFrameCallback(onFrame);
          } catch {
            ctrl.rvfcHandle = 0;
          }
        };
        try {
          ctrl.rvfcHandle = videoEl.requestVideoFrameCallback(onFrame);
        } catch {
          ctrl.rvfcHandle = 0;
        }
      },

      getRenderedFrames(videoEl) {
        if (!videoEl || typeof videoEl.getVideoPlaybackQuality !== 'function') return -1;
        const q = videoEl.getVideoPlaybackQuality();
        if (!q) return -1;
        return Math.max(0, (Number(q.totalVideoFrames) || 0) - (Number(q.droppedVideoFrames) || 0));
      },

      async triggerAutoHeal(reason, { rotateCdn = false, forceRefreshUpstream = false } = {}) {
        if (ctrl.destroyed || ctrl.healingInFlight) return;
        const now = Date.now();
        if (now - ctrl.lastHealAt < 3500) return;
        const rapidRepeat = ctrl.lastHealAt > 0 && (now - ctrl.lastHealAt < 60000);
        ctrl.lastHealAt = now;
        ctrl.lastHealReason = reason || 'auto';
        ctrl.autoHealCount++;
        ctrl.healingInFlight = true;

        try {
          if (ctrl.activeLine && (rotateCdn || rapidRepeat)) {
            ctrl.failedCdns.add(ctrl.activeLine.cdn);
          }
          // Fetch fresh per-request signed URLs (hits 30s RAM cache on NNCM with zero upstream Huya load unless forceRefreshUpstream)
          const qs = forceRefreshUpstream ? '?refresh=1' : '';
          let freshData = null;
          try {
            const res = await fetch(`/api/live-wall/stream/${encodeURIComponent(roomId)}${qs}`, {
              headers: { Accept: 'application/json' },
              cache: 'no-store',
            });
            if (res.ok) {
              const payload = await res.json().catch(() => null);
              if (payload && payload.is_live && Array.isArray(payload.lines) && payload.lines.length) {
                freshData = payload;
                ctrl.streamData = payload;
              } else if (payload && !payload.is_live) {
                ctrl.destroyPlayer();
                ctrl.stopDanmaku();
                ctrl.setState('offline', '暂未开播');
                ctrl.setOverlay('主播暂未开播', '稍后可点击刷新重试，或直接前往虎牙原直播间。', [
                  { label: '刷新状态', primary: true, onClick: () => ctrl.loadStream({ refresh: true }) },
                  { label: '去虎牙直播间 ↗', href: payload.huya_url || roomMeta.huya_url },
                ], payload.cover_url || roomMeta.avatar);
                return;
              }
            }
          } catch {}

          if (ctrl.destroyed) return;
          const lines = (freshData && freshData.lines) || (ctrl.streamData && ctrl.streamData.lines) || [];
          if (!lines.length) {
            ctrl.loadStream({ refresh: true, forceDirect: true });
            return;
          }
          if (ctrl.failedCdns.size >= lines.length) {
            ctrl.failedCdns.clear();
          }
          const preferredCdn = (rotateCdn || rapidRepeat) ? '' : (ctrl.activeLine ? ctrl.activeLine.cdn : '');
          const nextLine = pickLeastLoadedLine(lines, preferredCdn, roomId, ctrl.failedCdns) || lines[0];
          const isDead = !ctrl.video || ctrl.video.ended || ctrl.video.readyState < 2;
          const keepAudio = state.videoOnlyMutedMse ? state.audibleRoomIds.has(roomId) : true;
          if (isDead) {
            ctrl.startPlayback(nextLine, ctrl.activeBitrate, { hotSwap: false, hasAudio: keepAudio });
          } else {
            ctrl.hotSwapPlayback(nextLine, ctrl.activeBitrate, { isRecovery: true, reason, hasAudio: keepAudio });
          }
        } finally {
          ctrl.healingInFlight = false;
        }
      },

      stopWatchdog() {
        ctrl.stopFrameTracker();
        if (ctrl.watchdogTimer) {
          clearInterval(ctrl.watchdogTimer);
          ctrl.watchdogTimer = null;
        }
        ctrl.lastWatchTime = 0;
        ctrl.lastWatchPainted = 0;
        ctrl.lastWatchRendered = 0;
        ctrl.lastWatchTickAt = 0;
        ctrl.stallTicks = 0;
        ctrl.pauseTicks = 0;
      },

      startWatchdog() {
        ctrl.stopWatchdog();
        ctrl.startFrameTracker(ctrl.video);
        const nowStart = performance.now();
        ctrl.lastWatchTickAt = nowStart;
        ctrl.lastStreamDataAt = nowStart;
        ctrl.lastWatchTime = Number(ctrl.video && ctrl.video.currentTime) || 0;
        ctrl.lastWatchPainted = ctrl.paintedFrames;
        ctrl.lastWatchRendered = ctrl.getRenderedFrames(ctrl.video);

        ctrl.watchdogTimer = setInterval(() => {
          if (ctrl.destroyed || document.hidden || ctrl.status !== 'playing' || !ctrl.video) {
            return;
          }
          // Live streams have no user pause control: ended or stuck paused must self-heal immediately!
          if (ctrl.video.ended) {
            ctrl.triggerAutoHeal('video-ended', { rotateCdn: true });
            return;
          }
          if (ctrl.video.paused) {
            if (ctrl.inNativeFullscreen || ctrl.browserSingleVideoPaused || ctrl.autoResumeTimer || ctrl.standbyPlayer || ctrl.pendingAudioMode !== null) {
              return;
            }
            // If browser forcibly paused this tile due to multi-audio conflict, mute victim before resuming
            const otherAudible = state.audibleRoomIds.has(roomId) && state.audibleRoomIds.size > 1;
            if (otherAudible) {
              resolveSingleAudibleConflict(roomId);
              ctrl.pauseTicks = 0;
              safePlay(ctrl.video).catch(() => {});
              return;
            }
            ctrl.pauseTicks++;
            safePlay(ctrl.video).catch(() => {});
            if (ctrl.pauseTicks >= 2) {
              ctrl.pauseTicks = 0;
              ctrl.triggerAutoHeal('unexpected-pause', { rotateCdn: true });
            }
            return;
          }
          ctrl.pauseTicks = 0;

          const nowPerf = performance.now();
          const isMse = Boolean(ctrl.player);
          const ct = Number(ctrl.video.currentTime) || 0;
          const painted = ctrl.paintedFrames;
          const rendered = ctrl.getRenderedFrames(ctrl.video);
          const elapsedMs = nowPerf - ctrl.lastWatchTickAt;

          if (elapsedMs >= 2000 && ctrl.lastWatchTickAt > 0) {
            const dt = ct - ctrl.lastWatchTime;
            const dp = painted - ctrl.lastWatchPainted;
            const dr = rendered >= 0 && ctrl.lastWatchRendered >= 0 ? (rendered - ctrl.lastWatchRendered) : -1;

            // Case 1: Audio/media clock advanced >= 1.6s while ZERO painted/rendered frames arrived (Chrome MSE only;
            // native HLS MediaPlayerRenderer on Android/iOS does not reliably increment rvfc or totalVideoFrames)
            const hasRvfc = typeof ctrl.video.requestVideoFrameCallback === 'function';
            const videoFrozenWithAudio = isMse && dt >= 1.6 && ((hasRvfc && dp === 0) || (!hasRvfc && dr === 0));

            // Case 2: Both audio & video stalled (currentTime not moving for 2 consecutive ticks ~= 5s)
            if (dt < 0.15) ctrl.stallTicks++;
            else ctrl.stallTicks = 0;
            const fullStall = ctrl.stallTicks >= 2;

            // Case 3: HTTP stream delivered 0 bytes for >= 5.5s (STATISTICS_INFO only exists on mpegts.js MSE)
            const streamDry = isMse && ctrl.lastStreamDataAt > 0 && (nowPerf - ctrl.lastStreamDataAt >= 5500);

            // Case 4: Excessive live latency (> 9s behind buffer edge, MSE only; native HLS sliding window is 12-30s)
            let latency = 0;
            if (ctrl.video.buffered && ctrl.video.buffered.length) {
              latency = ctrl.video.buffered.end(ctrl.video.buffered.length - 1) - ct;
            }
            const extremeDrift = isMse && latency > 9.0;

            // Keep badge tooltip updated with live latency and stream speed
            const resInfo = formatResolutionLabel(ctrl.video);
            const tipParts = [];
            if (resInfo.full) tipParts.push(`分辨率 ${resInfo.full}`);
            if (Number.isFinite(latency) && latency >= 0) tipParts.push(`延迟 ${latency.toFixed(1)}s`);
            if (ctrl.streamSpeedKbps > 0) tipParts.push(`速度 ${Math.round(ctrl.streamSpeedKbps)} KB/s`);
            if (tipParts.length) tagEl.title = tipParts.join(' · ');

            if (videoFrozenWithAudio) {
              ctrl.triggerAutoHeal('video-frozen-audio-playing', { rotateCdn: true });
            } else if (fullStall) {
              ctrl.stallTicks = 0;
              ctrl.triggerAutoHeal('playback-stalled', { rotateCdn: true });
            } else if (streamDry) {
              ctrl.lastStreamDataAt = nowPerf;
              ctrl.triggerAutoHeal('stream-dry', { rotateCdn: true });
            } else if (extremeDrift) {
              ctrl.triggerAutoHeal('extreme-latency', { rotateCdn: false });
            }
          }

          ctrl.lastWatchTickAt = nowPerf;
          ctrl.lastWatchTime = ct;
          ctrl.lastWatchPainted = painted;
          ctrl.lastWatchRendered = rendered;
        }, 2500);
      },

      destroyPlayer() {
        ctrl.clearStartupTimer();
        ctrl.stopWatchdog();
        ctrl.abortStandby();
        ctrl.suppressPause = true;
        try {
          disposeMpegtsPlayer(ctrl.player, ctrl.video);
        } finally {
          ctrl.suppressPause = false;
        }
        ctrl.player = null;
        ctrl.playerHasAudio = true;
        ctrl.activeHost = '';
        updateCdnStatsBar();
      },

      populateSelectors() {
        const data = ctrl.streamData;
        lineSelect.replaceChildren();
        rateSelect.replaceChildren();
        if (!data) return;

        for (const line of data.lines || []) {
          const opt = document.createElement('option');
          opt.value = line.cdn;
          opt.textContent = line.label || line.cdn;
          if (ctrl.activeLine && ctrl.activeLine.cdn === line.cdn) opt.selected = true;
          lineSelect.append(opt);
        }

        for (const rate of data.bitrates || []) {
          const opt = document.createElement('option');
          opt.value = String(rate.bitrate);
          opt.textContent = rate.name;
          if (ctrl.activeBitrate === rate.bitrate) opt.selected = true;
          rateSelect.append(opt);
        }
      },

      buildMpegtsPlayer(url, { hasAudio = true } = {}) {
        const mediaDataSource = { type: 'flv', isLive: true, url, cors: true };
        if (hasAudio === false) {
          mediaDataSource.hasAudio = false;
        }
        return window.mpegts.createPlayer(
          mediaDataSource,
          {
            enableWorker: false,
            enableStashBuffer: true,
            stashInitialSize: 131072,
            liveBufferLatencyChasing: false,
            liveSync: true,
            liveSyncMaxLatency: 4.5,
            liveSyncTargetLatency: 1.8,
            liveSyncPlaybackRate: 1.15,
            fixAudioTimestampGap: true,
            autoCleanupSourceBuffer: true,
            autoCleanupMaxBackwardDuration: 60,
            autoCleanupMinBackwardDuration: 30,
          }
        );
      },

      attachActiveEventHandlers(player, line, bitrate, token) {
        ctrl.mediaSig = '';
        ctrl.lastStreamDataAt = performance.now();
        player.on(window.mpegts.Events.MEDIA_INFO, (info) => {
          if (ctrl.destroyed || token !== ctrl.retryToken || ctrl.player !== player || !info) return;
          const sig = `${info.width || 0}x${info.height || 0}:${info.videoCodec || ''}`;
          if (!ctrl.mediaSig) {
            ctrl.mediaSig = sig;
            return;
          }
          // Mid-stream H.264 SPS/resolution/level change: Chrome D3D11/DXVA MSE often freezes video while audio continues.
          // Proactively hot-swap to a clean MediaSource instance so video never stalls.
          if (sig !== ctrl.mediaSig && (Date.now() - ctrl.lastMediaSwapAt > 5000)) {
            ctrl.mediaSig = sig;
            ctrl.lastMediaSwapAt = Date.now();
            ctrl.triggerAutoHeal('sps-change', { rotateCdn: false });
          }
        });

        // Huya TX/HS edge nodes sometimes terminate live HTTP-FLV with a clean HTTP 200 EOF instead of an error.
        // mpegts.js emits LOADING_COMPLETE (not ERROR), which would otherwise drain the buffer and freeze forever.
        if (window.mpegts.Events.LOADING_COMPLETE) {
          player.on(window.mpegts.Events.LOADING_COMPLETE, () => {
            if (ctrl.destroyed || token !== ctrl.retryToken || ctrl.player !== player) return;
            ctrl.eofCount = (ctrl.eofCount || 0) + 1;
            ctrl.triggerAutoHeal('stream-eof', { rotateCdn: true });
          });
        }

        if (window.mpegts.Events.STATISTICS_INFO) {
          player.on(window.mpegts.Events.STATISTICS_INFO, (info) => {
            if (ctrl.destroyed || token !== ctrl.retryToken || ctrl.player !== player || !info) return;
            const speed = Number(info.speed) || 0;
            ctrl.streamSpeedKbps = Math.round(speed * 10) / 10;
            if (speed > 0.5) {
              ctrl.lastStreamDataAt = performance.now();
            }
          });
        }

        if (ctrl.video) {
          ctrl.video.onended = () => {
            if (ctrl.destroyed || token !== ctrl.retryToken || ctrl.player !== player) return;
            ctrl.eofCount = (ctrl.eofCount || 0) + 1;
            ctrl.triggerAutoHeal('video-ended', { rotateCdn: true });
          };
        }

        player.on(window.mpegts.Events.ERROR, (errType, errDetail, info) => {
          if (ctrl.destroyed || token !== ctrl.retryToken || ctrl.player !== player) return;
          const code = info && info.code ? Number(info.code) : 0;
          if (bitrate > 0 && (code === 403 || code === 404 || errType === window.mpegts.ErrorTypes.NETWORK_ERROR)) {
            ctrl.startPlayback(line, 0, { hotSwap: false });
            return;
          }
          // On iOS WKWebView / OEM browsers where MSE/FLV fails before first frame, fall back to native HLS
          if (ctrl.status !== 'playing' && supportsNativeHls(ctrl.video) && line.hls_url) {
            ctrl.startNativeHls(line, bitrate, token);
            return;
          }
          ctrl.failedCdns.add(line.cdn);
          const nextLine = pickLeastLoadedLine(ctrl.streamData && ctrl.streamData.lines, '', roomId, ctrl.failedCdns);
          if (nextLine && !ctrl.failedCdns.has(nextLine.cdn)) {
            ctrl.startPlayback(nextLine, bitrate, { hotSwap: false });
            return;
          }
          ctrl.destroyPlayer();
          ctrl.setState('error', '连接中断');
          ctrl.setOverlay(
            '直播流连接中断',
            `当前线路返回异常 (${errDetail || code || 'network'})，可重试或直接前往虎牙观看。`,
            [
              { label: '重新拉流', primary: true, onClick: () => ctrl.loadStream({ refresh: true }) },
              { label: '去虎牙观看 ↗', href: (ctrl.streamData && ctrl.streamData.huya_url) || roomMeta.huya_url },
            ],
            ctrl.streamData && ctrl.streamData.cover_url
          );
        });
      },

      startNativeHls(line, bitrate, token) {
        if (ctrl.destroyed || token !== ctrl.retryToken) return false;
        const hlsUrl = appendRatioToUrl(line && line.hls_url, bitrate);
        if (!supportsNativeHls(ctrl.video) || !hlsUrl) return false;

        ctrl.destroyPlayer();
        ctrl.activeHost = line.hls_host || '';
        updateCdnStatsBar();
        ctrl.browserSingleVideoPaused = false;

        const wantAudio = state.audibleRoomIds.has(roomId);
        if (wantAudio) {
          if (state.singleAudibleBrowser) {
            state.audibleRoomIds.clear();
            state.audibleRoomIds.add(roomId);
            syncAllTileAudio();
          }
          state.lastAudioFocusRoomId = roomId;
          state.lastAudioFocusAt = Date.now();
        }
        ctrl.video.muted = !state.audibleRoomIds.has(roomId);
        ctrl.video.volume = ctrl.volume;

        const onPlaying = () => {
          if (ctrl.destroyed || token !== ctrl.retryToken) return;
          ctrl.clearStartupTimer();
          ctrl.setState('playing', `${line.label} · HLS`);
          ctrl.offlinePollCount = 0;
          ctrl.browserSingleVideoPaused = false;
          ctrl.refreshResolutionBadge();
          ctrl.hideOverlay();
          ctrl.syncAudioUI();
          ctrl.syncDanmakuState();
          ctrl.startWatchdog();
          if (isTouchOrCompactViewport()) {
            ctrl.showControlsTemporarily(2500);
          }
        };
        const onError = (reasonText = '当前浏览器无法加载该 HLS 线路，可重试或前往虎牙观看。') => {
          if (ctrl.destroyed || token !== ctrl.retryToken) return;
          ctrl.clearStartupTimer();
          ctrl.failedCdns.add(line.cdn);
          const nextLine = pickLeastLoadedLine(ctrl.streamData && ctrl.streamData.lines, '', roomId, ctrl.failedCdns);
          if (nextLine && !ctrl.failedCdns.has(nextLine.cdn)) {
            ctrl.startPlayback(nextLine, bitrate, { hotSwap: false });
            return;
          }
          ctrl.setState('error', '播放失败');
          ctrl.setOverlay(
            '直播流播放失败',
            typeof reasonText === 'string' ? reasonText : '当前浏览器无法加载该 HLS 线路，可重试或前往虎牙观看。',
            [
              { label: '重新拉流', primary: true, onClick: () => ctrl.loadStream({ refresh: true }) },
              { label: '去虎牙观看 ↗', href: (ctrl.streamData && ctrl.streamData.huya_url) || roomMeta.huya_url },
            ],
            ctrl.streamData && ctrl.streamData.cover_url
          );
        };
        ctrl.video.addEventListener('playing', onPlaying, { once: true });
        ctrl.video.addEventListener('error', () => onError(), { once: true });
        ctrl.clearStartupTimer();
        ctrl.startupTimer = setTimeout(() => {
          ctrl.startupTimer = null;
          if (ctrl.destroyed || token !== ctrl.retryToken || ctrl.status === 'playing') return;
          onError('HLS 起播超时，当前浏览器可能拦截或不支持该直播流，可重试或前往虎牙观看。');
        }, HLS_STARTUP_TIMEOUT_MS);
        ctrl.video.src = hlsUrl;
        safePlay(ctrl.video).catch((err) => {
          if (ctrl.destroyed || token !== ctrl.retryToken || ctrl.status === 'error' || ctrl.status === 'offline' || ctrl.status === 'standby') return;
          if ((err && err.name === 'NotSupportedError') || ctrl.video.error) return;
          ctrl.video.muted = true;
          state.audibleRoomIds.delete(roomId);
          syncAllTileAudio();
          safePlay(ctrl.video).catch((err2) => {
            if (ctrl.destroyed || token !== ctrl.retryToken || ctrl.status === 'error' || ctrl.status === 'offline' || ctrl.status === 'standby') return;
            if ((err2 && err2.name === 'NotSupportedError') || ctrl.video.error) return;
            ctrl.setOverlay('浏览器限制自动播放', '点击下方按钮开始播放该画面。', [
              {
                label: '点击播放',
                primary: true,
                onClick: () => {
                  ctrl.hideOverlay();
                  if (state.singleAudibleBrowser) state.audibleRoomIds.clear();
                  state.audibleRoomIds.add(roomId);
                  state.lastAudioFocusRoomId = roomId;
                  state.lastAudioFocusAt = Date.now();
                  state.recentSwitchPauseCount = 0;
                  syncAllTileAudio();
                  safePlay(ctrl.video).catch(() => {});
                },
              },
            ], ctrl.streamData && ctrl.streamData.cover_url);
          });
        });
        return true;
      },

      hotSwapPlayback(line, bitrate, { isRecovery = false, hasAudio = undefined, immediateRetire = false, silentPill = false } = {}) {
        if (ctrl.destroyed) return;
        const nextBitrate = Number(bitrate) || 0;
        const wantAudioTrack = typeof hasAudio === 'boolean'
          ? hasAudio
          : (state.videoOnlyMutedMse ? state.audibleRoomIds.has(roomId) : true);
        const flvUrl = appendRatioToUrl(line.flv_url, nextBitrate);
        if (!supportsMpegtsFlv() || !flvUrl) {
          ctrl.startPlayback(line, nextBitrate, { hotSwap: false, hasAudio: wantAudioTrack });
          return;
        }

        ctrl.abortStandby();
        if (wantAudioTrack !== ctrl.playerHasAudio && (typeof hasAudio === 'boolean' || state.videoOnlyMutedMse)) {
          ctrl.pendingAudioMode = wantAudioTrack;
        }
        const mySwap = ++ctrl.swapToken;
        const rateLabel = ((ctrl.streamData && ctrl.streamData.bitrates) || []).find((b) => b.bitrate === nextBitrate)?.name || '原画';
        if (!silentPill) {
          swapPill.textContent = isRecovery ? '自动恢复画面…' : `热切 ${line.label} · ${rateLabel}…`;
          swapPill.hidden = false;
        }

        const targetVideo = ctrl.standbyVideo;
        targetVideo.muted = true;
        let standbyPlayer;
        try {
          standbyPlayer = ctrl.buildMpegtsPlayer(flvUrl, { hasAudio: wantAudioTrack });
          ctrl.standbyPlayer = standbyPlayer;
          standbyPlayer.attachMediaElement(targetVideo);
        } catch (err) {
          ctrl.abortStandby();
          throw err;
        }

        let committed = false;
        let fallbackCommitTimer = null;
        const clearFallbackTimer = () => {
          if (fallbackCommitTimer) {
            clearTimeout(fallbackCommitTimer);
            fallbackCommitTimer = null;
          }
        };

        const commitSwap = () => {
          if (committed || ctrl.destroyed || mySwap !== ctrl.swapToken) return;
          committed = true;
          clearFallbackTimer();
          if (ctrl.standbyTimer) {
            clearTimeout(ctrl.standbyTimer);
            ctrl.standbyTimer = null;
          }

          const oldPlayer = ctrl.player;
          const oldVideo = ctrl.video;

          ctrl.video = targetVideo;
          ctrl.standbyVideo = oldVideo;
          ctrl.player = standbyPlayer;
          ctrl.playerHasAudio = wantAudioTrack;
          ctrl.pendingAudioMode = null;
          ctrl.standbyPlayer = null;
          ctrl.activeLine = line;
          ctrl.activeBitrate = nextBitrate;
          ctrl.activeHost = line.host || '';

          ctrl.video.classList.add('is-active');
          ctrl.video.classList.remove('is-standby');
          ctrl.standbyVideo.classList.add('is-standby');
          ctrl.standbyVideo.classList.remove('is-active');
          ctrl.standbyVideo.muted = true;
          ctrl.standbyVideo.onended = null;

          if (immediateRetire) {
            ctrl.flushRetiringPlayer();
            disposeMpegtsPlayer(oldPlayer, oldVideo);
          }

          const activeToken = ++ctrl.retryToken;
          ctrl.attachActiveEventHandlers(ctrl.player, line, nextBitrate, activeToken);

          ctrl.setState('playing', `${line.label} · ${rateLabel}`);
          ctrl.offlinePollCount = 0;
          ctrl.refreshResolutionBadge();
          ctrl.populateSelectors();
          ctrl.syncAudioUI();
          ctrl.startWatchdog();
          if (isTouchOrCompactViewport() && !silentPill) {
            ctrl.showControlsTemporarily(2500);
          }
          swapPill.hidden = true;
          updateCdnStatsBar();

          if (!immediateRetire) {
            ctrl.flushRetiringPlayer();
            ctrl.retiringPlayer = oldPlayer;
            ctrl.retiringVideo = oldVideo;
            ctrl.retiringTimer = setTimeout(() => {
              ctrl.flushRetiringPlayer();
            }, 180);
          }
        };

        const waitForFirstFrame = () => {
          if (committed || ctrl.destroyed || mySwap !== ctrl.swapToken) return;
          // Commit on first painted video frame, with a 1.2s safety timer in case browser delays rvfc
          clearFallbackTimer();
          fallbackCommitTimer = setTimeout(() => commitSwap(), 1200);
          if (typeof targetVideo.requestVideoFrameCallback === 'function') {
            targetVideo.requestVideoFrameCallback(() => commitSwap());
          } else {
            commitSwap();
          }
        };

        const onStandbyFail = (errType, info) => {
          if (committed || ctrl.destroyed || mySwap !== ctrl.swapToken) return;
          clearFallbackTimer();
          const code = info && info.code ? Number(info.code) : 0;
          ctrl.abortStandby();
          if (nextBitrate > 0 && (code === 403 || code === 404 || errType === window.mpegts.ErrorTypes.NETWORK_ERROR)) {
            ctrl.hotSwapPlayback(line, 0, { isRecovery, hasAudio: wantAudioTrack, immediateRetire, silentPill });
            return;
          }
          if (isRecovery || silentPill) {
            // Never silently leave a frozen video unhealed: rotate CDN or refresh fresh signed URL
            ctrl.failedCdns.add(line.cdn);
            const altLine = pickLeastLoadedLine(ctrl.streamData && ctrl.streamData.lines, '', roomId, ctrl.failedCdns);
            if (altLine && altLine.cdn !== line.cdn) {
              ctrl.startPlayback(altLine, nextBitrate, { hotSwap: false, hasAudio: wantAudioTrack });
            } else {
              ctrl.loadStream({ refresh: true, forceDirect: true });
            }
            return;
          }
          ctrl.populateSelectors();
        };

        targetVideo.addEventListener('playing', waitForFirstFrame, { once: true });
        targetVideo.addEventListener('loadeddata', () => {
          if (targetVideo.readyState >= 2) waitForFirstFrame();
        }, { once: true });

        standbyPlayer.on(window.mpegts.Events.ERROR, (errType, _errDetail, info) => {
          onStandbyFail(errType, info);
        });
        if (window.mpegts.Events.LOADING_COMPLETE) {
          standbyPlayer.on(window.mpegts.Events.LOADING_COMPLETE, () => {
            onStandbyFail('eof', {});
          });
        }

        ctrl.standbyTimer = setTimeout(() => {
          if (!committed && !ctrl.destroyed && mySwap === ctrl.swapToken) {
            onStandbyFail('timeout', {});
          }
        }, HOT_SWAP_TIMEOUT_MS);

        try {
          standbyPlayer.load();
        } catch {
          onStandbyFail('load-error', {});
          return;
        }
        safePlay(targetVideo).catch(() => {});
      },

      startPlayback(line, bitrate, { hotSwap = false, hasAudio = undefined } = {}) {
        if (ctrl.destroyed) return;
        const wantAudioTrack = typeof hasAudio === 'boolean'
          ? hasAudio
          : (state.videoOnlyMutedMse ? state.audibleRoomIds.has(roomId) : true);
        if (hotSwap && ctrl.status === 'playing' && ctrl.player && line) {
          ctrl.hotSwapPlayback(line, bitrate, { hasAudio: wantAudioTrack });
          return;
        }

        ctrl.destroyPlayer();
        if (!line) {
          ctrl.setState('error', '无可用线路');
          ctrl.setOverlay('暂无可用直播线路', '请尝试刷新或前往虎牙原直播间观看。', [
            { label: '刷新重试', primary: true, onClick: () => ctrl.loadStream({ refresh: true }) },
            { label: '去虎牙观看 ↗', href: roomMeta.huya_url },
          ], ctrl.streamData && ctrl.streamData.cover_url);
          return;
        }

        ctrl.activeLine = line;
        ctrl.activeBitrate = Number(bitrate) || 0;
        ctrl.populateSelectors();

        const flvUrl = appendRatioToUrl(line.flv_url, ctrl.activeBitrate);
        const hlsUrl = appendRatioToUrl(line.hls_url, ctrl.activeBitrate);
        const rateLabel = ((ctrl.streamData && ctrl.streamData.bitrates) || []).find((b) => b.bitrate === ctrl.activeBitrate)?.name || '原画';

        ctrl.setState('loading', `${line.label} · ${rateLabel}`);
        ctrl.setOverlay('正在连接直播流…', `${line.label} (${rateLabel})`, [], ctrl.streamData && ctrl.streamData.cover_url);

        const currentToken = ++ctrl.retryToken;
        ctrl.browserSingleVideoPaused = false;

        if (supportsMpegtsFlv() && flvUrl) {
          try {
            ctrl.activeHost = line.host || '';
            updateCdnStatsBar();

            const player = ctrl.buildMpegtsPlayer(flvUrl, { hasAudio: wantAudioTrack });
            ctrl.player = player;
            ctrl.playerHasAudio = wantAudioTrack;
            player.attachMediaElement(ctrl.video);

            const onPlaying = () => {
              if (ctrl.destroyed || currentToken !== ctrl.retryToken) return;
              ctrl.clearStartupTimer();
              ctrl.setState('playing', `${line.label} · ${rateLabel}`);
              ctrl.offlinePollCount = 0;
              ctrl.browserSingleVideoPaused = false;
              ctrl.refreshResolutionBadge();
              ctrl.hideOverlay();
              ctrl.syncAudioUI();
              ctrl.syncDanmakuState();
              ctrl.startWatchdog();
              if (isTouchOrCompactViewport()) {
                ctrl.showControlsTemporarily(2500);
              }
            };
            ctrl.video.addEventListener('playing', onPlaying, { once: true });
            ctrl.attachActiveEventHandlers(player, line, ctrl.activeBitrate, currentToken);

            // Reliable startup timeout: if FLV stays stuck loading without firing ERROR, fall back to native HLS or rotate CDN
            ctrl.clearStartupTimer();
            ctrl.startupTimer = setTimeout(() => {
              ctrl.startupTimer = null;
              if (ctrl.destroyed || currentToken !== ctrl.retryToken || ctrl.status === 'playing') return;
              if (supportsNativeHls(ctrl.video) && hlsUrl) {
                ctrl.startNativeHls(line, ctrl.activeBitrate, currentToken);
                return;
              }
              ctrl.failedCdns.add(line.cdn);
              const nextLine = pickLeastLoadedLine(ctrl.streamData && ctrl.streamData.lines, '', roomId, ctrl.failedCdns);
              if (nextLine && !ctrl.failedCdns.has(nextLine.cdn)) {
                ctrl.startPlayback(nextLine, ctrl.activeBitrate, { hotSwap: false });
                return;
              }
              ctrl.destroyPlayer();
              ctrl.setState('error', '连接超时');
              ctrl.setOverlay(
                '直播流连接超时',
                '当前浏览器首帧加载超时，可尝试重新拉流或更换浏览器观看。',
                [
                  { label: '重新拉流', primary: true, onClick: () => ctrl.loadStream({ refresh: true }) },
                  { label: '去虎牙观看 ↗', href: (ctrl.streamData && ctrl.streamData.huya_url) || roomMeta.huya_url },
                ],
                ctrl.streamData && ctrl.streamData.cover_url
              );
            }, STARTUP_FALLBACK_TIMEOUT_MS);

            player.load();
            const wantAudio = state.audibleRoomIds.has(roomId);
            if (wantAudio) {
              if (state.singleAudibleBrowser) {
                state.audibleRoomIds.clear();
                state.audibleRoomIds.add(roomId);
                syncAllTileAudio();
              }
              state.lastAudioFocusRoomId = roomId;
              state.lastAudioFocusAt = Date.now();
            }
            ctrl.video.muted = !state.audibleRoomIds.has(roomId);
            ctrl.video.volume = ctrl.volume;
            safePlay(ctrl.video).catch((err) => {
              if (ctrl.destroyed || currentToken !== ctrl.retryToken || ctrl.status === 'error' || ctrl.status === 'offline' || ctrl.status === 'standby') return;
              if ((err && err.name === 'NotSupportedError') || ctrl.video.error) return;
              ctrl.video.muted = true;
              state.audibleRoomIds.delete(roomId);
              syncAllTileAudio();
              safePlay(ctrl.video).catch((err2) => {
                if (ctrl.destroyed || currentToken !== ctrl.retryToken || ctrl.status === 'error' || ctrl.status === 'offline' || ctrl.status === 'standby') return;
                if ((err2 && err2.name === 'NotSupportedError') || ctrl.video.error) return;
                ctrl.setOverlay('浏览器限制自动播放', '点击下方按钮开始播放该画面。', [
                  {
                    label: '点击播放',
                    primary: true,
                    onClick: () => {
                      ctrl.hideOverlay();
                      if (state.singleAudibleBrowser) state.audibleRoomIds.clear();
                      state.audibleRoomIds.add(roomId);
                      state.lastAudioFocusRoomId = roomId;
                      state.lastAudioFocusAt = Date.now();
                      state.recentSwitchPauseCount = 0;
                      syncAllTileAudio();
                      safePlay(ctrl.video).catch(() => {});
                    },
                  },
                ], ctrl.streamData && ctrl.streamData.cover_url);
              });
            });
            return;
          } catch {
            ctrl.destroyPlayer();
            if (ctrl.startNativeHls(line, ctrl.activeBitrate, currentToken)) {
              return;
            }
          }
        }

        if (ctrl.startNativeHls(line, ctrl.activeBitrate, currentToken)) {
          return;
        }

        ctrl.setState('error', '浏览器不支持');
        ctrl.setOverlay(
          '当前浏览器不支持 MSE 直播流解码',
          '请使用最新版 Chrome、Edge 或 Safari，或前往虎牙原直播间观看。',
          [{ label: '去虎牙观看 ↗', primary: true, href: roomMeta.huya_url }],
          ctrl.streamData && ctrl.streamData.cover_url
        );
      },

      async loadStream({ refresh = false, forceDirect = false } = {}) {
        if (ctrl.destroyed) return;
        const canHotSwap = !forceDirect && refresh && ctrl.status === 'playing' && Boolean(ctrl.player);
        ctrl.failedCdns.clear();
        if (!canHotSwap) {
          ctrl.setState('loading', '获取流地址…');
          ctrl.setOverlay('正在获取虎牙直播流…', roomMeta.name);
        } else {
          swapPill.textContent = '刷新热切中…';
          swapPill.hidden = false;
        }

        let res;
        let payload = {};
        try {
          const qs = refresh ? '?refresh=1' : '';
          res = await fetch(`/api/live-wall/stream/${encodeURIComponent(roomId)}${qs}`, {
            headers: { Accept: 'application/json' },
            cache: 'no-store',
          });
          payload = await res.json().catch(() => ({}));
        } catch {
          if (ctrl.destroyed) return;
          swapPill.hidden = true;
          if (!canHotSwap) {
            ctrl.setState('error', '网络异常');
            ctrl.setOverlay('网络请求失败', '请检查网络连接后重试。', [
              { label: '重试', primary: true, onClick: () => ctrl.loadStream({ refresh: true }) },
              { label: '去虎牙观看 ↗', href: roomMeta.huya_url },
            ]);
          }
          return;
        }

        if (ctrl.destroyed) return;
        if (!res.ok) {
          swapPill.hidden = true;
          ctrl.stopDanmaku();
          ctrl.setState(res.status === 403 ? 'blocked' : 'error', res.status === 403 ? '已关闭' : '获取失败');
          ctrl.setOverlay(
            res.status === 403 ? '该直播间暂未开启同屏' : '无法获取直播流',
            payload.error || `请求失败 (HTTP ${res.status})`,
            [
              ...(res.status === 403 ? [] : [{ label: '重试', primary: true, onClick: () => ctrl.loadStream({ refresh: true }) }]),
              { label: '去虎牙观看 ↗', href: roomMeta.huya_url },
            ]
          );
          return;
        }

        ctrl.streamData = payload;
        if (payload.nick) nameEl.textContent = payload.nick;
        if (payload.huya_url) extLink.href = safeHttpUrl(payload.huya_url) || extLink.href;

        if (!payload.is_live || !Array.isArray(payload.lines) || !payload.lines.length) {
          ctrl.destroyPlayer();
          ctrl.stopDanmaku();
          ctrl.setState('offline', '未开播');
          const offlineActions = [
            { label: '刷新状态', primary: true, onClick: () => ctrl.loadStream({ refresh: true }) },
            { label: '实时数据', href: `/data#/room/${encodeURIComponent(roomId)}` },
          ];
          if (!roomMeta.is_core && roomMeta.star_url && String(roomMeta.star_url).startsWith('/star/')) {
            offlineActions.push({ label: '专属星球', href: roomMeta.star_url });
          }
          offlineActions.push({ label: '去虎牙直播间 ↗', href: payload.huya_url || roomMeta.huya_url });
          ctrl.setOverlay(
            '主播当前未开播',
            payload.title || '开播后点击刷新即可自动拉流。',
            offlineActions,
            payload.cover_url
          );
          return;
        }

        if (payload.policy === 'client_guard' && !ctrl.guardAccepted) {
          ctrl.setState('blocked', '观时提示');
          ctrl.setOverlay(
            '虎牙有效观时提示',
            '网页同屏播放不计入虎牙官方有效观时。建议先在虎牙客户端打开直播间，或点击下方继续同屏观看。',
            [
              {
                label: '继续同屏观看',
                primary: true,
                onClick: () => {
                  ctrl.guardAccepted = true;
                  const bitrate = pickBitrateForTile(payload.bitrates, roomId);
                  const line = pickLeastLoadedLine(payload.lines, '', roomId, ctrl.failedCdns);
                  ctrl.startPlayback(line, bitrate, { hotSwap: false });
                },
              },
              { label: '去虎牙客户端看 ↗', href: payload.huya_url || roomMeta.huya_url },
            ],
            payload.cover_url
          );
          return;
        }

        const preferredCdn = canHotSwap && ctrl.activeLine ? ctrl.activeLine.cdn : '';
        const preferredRate = canHotSwap ? ctrl.activeBitrate : pickBitrateForTile(payload.bitrates, roomId);
        const line = pickLeastLoadedLine(payload.lines, preferredCdn, roomId, ctrl.failedCdns);
        try {
          ctrl.startPlayback(line, preferredRate, { hotSwap: canHotSwap });
        } catch (err) {
          if (ctrl.destroyed) return;
          swapPill.hidden = true;
          if (!canHotSwap) {
            const detail = err && err.message ? String(err.message).slice(0, 80) : '播放器初始化异常';
            ctrl.setState('error', '播放异常');
            ctrl.setOverlay('浏览器播放器初始化失败', `${detail}，可尝试刷新或更换系统浏览器。`, [
              { label: '重试', primary: true, onClick: () => ctrl.loadStream({ refresh: true }) },
              { label: '去虎牙观看 ↗', href: payload.huya_url || roomMeta.huya_url },
            ], payload.cover_url);
          }
          return;
        }
        try {
          ctrl.syncDanmakuState();
        } catch {}
      },

      destroy() {
        ctrl.destroyed = true;
        ctrl.clearControlsTimer();
        ctrl.clearStartupTimer();
        ctrl.clearAutoResumeTimer();
        ctrl.clearStablePlayTimer();
        setTileCssFullscreen(article, false);
        ctrl.stopDanmaku();
        ctrl.destroyPlayer();
        article.remove();
      },
    };

    const enableTileAudio = () => {
      if (state.singleAudibleBrowser) {
        state.audibleRoomIds.clear();
      }
      state.audibleRoomIds.add(roomId);
      state.lastAudioFocusRoomId = roomId;
      state.lastAudioFocusAt = Date.now();
      state.recentSwitchPauseCount = 0;
      syncAllTileAudio();
    };

    const toggleTileAudio = () => {
      if (state.audibleRoomIds.has(roomId)) {
        state.audibleRoomIds.delete(roomId);
        syncAllTileAudio();
      } else {
        enableTileAudio();
      }
    };
    const soloTileAudio = () => {
      state.audibleRoomIds.clear();
      state.audibleRoomIds.add(roomId);
      state.lastAudioFocusRoomId = roomId;
      state.lastAudioFocusAt = Date.now();
      state.recentSwitchPauseCount = 0;
      syncAllTileAudio();
      showToast(`已切换为仅听 ${roomMeta.name}`);
    };
    audioBtn.addEventListener('click', toggleTileAudio);
    audioBtn.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      soloTileAudio();
    });
    audioBtn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      soloTileAudio();
    });
    quickUnmuteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      enableTileAudio();
    });

    volSlider.addEventListener('input', () => {
      const v = Math.max(0, Math.min(1, Number(volSlider.value) || 0));
      ctrl.volume = v;
      state.volumes[roomId] = Math.round(v * 20) / 20;
      if (v > 0 && !state.audibleRoomIds.has(roomId)) {
        enableTileAudio();
      } else if (v === 0 && state.audibleRoomIds.has(roomId)) {
        state.audibleRoomIds.delete(roomId);
        syncAllTileAudio();
      } else {
        ctrl.video.volume = v;
      }
    });
    volSlider.addEventListener('change', () => {
      persistState();
    });

    tileDmBtn.addEventListener('click', () => {
      if (!state.danmakuEnabled) {
        state.danmakuEnabled = true;
        ctrl.tileDanmakuOn = true;
        syncGlobalDanmakuUI();
        persistState();
      } else {
        ctrl.tileDanmakuOn = !ctrl.tileDanmakuOn;
        ctrl.syncDanmakuState();
      }
    });

    lineSelect.addEventListener('change', () => {
      if (!ctrl.streamData) return;
      const chosen = (ctrl.streamData.lines || []).find((l) => l.cdn === lineSelect.value);
      if (chosen) {
        ctrl.failedCdns.clear();
        ctrl.startPlayback(chosen, ctrl.activeBitrate, { hotSwap: true });
      }
    });

    rateSelect.addEventListener('change', () => {
      if (!ctrl.activeLine) return;
      ctrl.manualBitrate = true;
      const nextRate = Number(rateSelect.value) || 0;
      ctrl.startPlayback(ctrl.activeLine, nextRate, { hotSwap: true });
    });

    for (const v of [videoA, videoB]) {
      const onMetaOrResize = () => {
        if (!ctrl.destroyed && ctrl.video === v) {
          ctrl.refreshResolutionBadge();
        }
      };
      v.addEventListener('loadedmetadata', onMetaOrResize);
      v.addEventListener('resize', onMetaOrResize);

      // Keep iOS Safari/WKWebView rolling after exiting native video fullscreen
      v.addEventListener('webkitbeginfullscreen', () => {
        if (ctrl.video === v) ctrl.inNativeFullscreen = true;
      });
      v.addEventListener('webkitendfullscreen', () => {
        if (ctrl.video === v) {
          ctrl.inNativeFullscreen = false;
          if (!ctrl.destroyed && ctrl.status === 'playing' && v.paused) {
            safePlay(v).catch(() => {});
          }
        }
      });

      // Reset consecutive pause counter once playback stays stable long enough (15s > HLS stall reconnect cycle)
      v.addEventListener('playing', () => {
        if (ctrl.destroyed || ctrl.video !== v) return;
        ctrl.browserSingleVideoPaused = false;
        ctrl.clearStablePlayTimer();
        ctrl.stablePlayTimer = setTimeout(() => {
          ctrl.stablePlayTimer = null;
          if (!ctrl.destroyed && ctrl.video === v && ctrl.status === 'playing' && !v.paused) {
            ctrl.autoResumeCount = 0;
          }
        }, 15000);
      });

      // Runtime single-AudioFocus detection with 3-tier recovery:
      // Tier 1: mute victim & resume after 220ms handoff (WeChat XWeb / simple single-AudioFocus)
      // Tier 2: if resuming muted MSE tile still pauses sibling (Chromium WasAlwaysMuted() trap),
      //         hot-swap muted MSE tiles to video-only (hasAudio: false) so multi-stream keeps playing
      // Tier 3: if browser enforces a hard single-video lock (e.g. Quark native player), enter singleActiveVideoMode
      v.addEventListener('pause', () => {
        if (ctrl.destroyed || ctrl.suppressPause || ctrl.video !== v || ctrl.standbyPlayer || ctrl.pendingAudioMode !== null || !v.paused || document.hidden || ctrl.status !== 'playing' || v.ended || ctrl.inNativeFullscreen) {
          return;
        }
        ctrl.clearStablePlayTimer();
        const now = Date.now();
        const isMultiAudioConflict =
          state.audibleRoomIds.has(roomId) &&
          (state.audibleRoomIds.size > 1 ||
            (state.lastAudioFocusRoomId && state.lastAudioFocusRoomId !== roomId && now - state.lastAudioFocusAt < 4000));

        if (isMultiAudioConflict) {
          resolveSingleAudibleConflict(roomId);
          v.muted = true;
          // Delay resume slightly so Android AudioManager / MIUI MediaSession finishes releasing focus cleanly
          ctrl.clearAutoResumeTimer();
          ctrl.autoResumeTimer = setTimeout(() => {
            ctrl.autoResumeTimer = null;
            if (ctrl.destroyed || ctrl.video !== v || ctrl.standbyPlayer || ctrl.pendingAudioMode !== null || document.hidden || ctrl.status !== 'playing' || !v.paused || v.ended) {
              return;
            }
            v.muted = true;
            safePlay(v).catch(() => {});
          }, 220);
          return;
        }

        // In single-audible browsers, Android AudioManager may deliver an async pause to either tile
        // right after an intentional audio switch.
        const isRecentAudioSwitch =
          state.singleAudibleBrowser &&
          now - state.lastAudioFocusAt < 2500;

        if (isRecentAudioSwitch) {
          state.recentSwitchPauseCount = (state.recentSwitchPauseCount || 0) + 1;
          const isAudibleTile = state.audibleRoomIds.has(roomId);
          // Tier 2: Chromium WasAlwaysMuted() keeps HasUnmutedAudio()=true on once-unmuted MSE videos even after muted=true.
          // If the audible tile gets paused back (or muted tile pauses twice), strip audio track on muted MSE tiles via hot-swap.
          if (
            !state.videoOnlyMutedMse &&
            hasAnyMutedMseWithAudioTrack() &&
            (isAudibleTile || state.recentSwitchPauseCount >= 2)
          ) {
            enableVideoOnlyMutedMseMode();
            if (isAudibleTile) {
              ctrl.clearAutoResumeTimer();
              ctrl.autoResumeTimer = setTimeout(() => {
                ctrl.autoResumeTimer = null;
                if (ctrl.destroyed || ctrl.video !== v || ctrl.standbyPlayer || ctrl.pendingAudioMode !== null || document.hidden || ctrl.status !== 'playing' || !v.paused || v.ended) {
                  return;
                }
                v.muted = false;
                safePlay(v).catch(() => {});
              }, 180);
            }
            return;
          }
          // Tier 3: if ping-pong persists >= 3 times during a single switch (non-MSE or hard single-video lock),
          // escalate immediately to singleActiveVideoMode instead of stuttering for 2.5s.
          if (state.recentSwitchPauseCount >= 3 && state.selectedIds.length > 1) {
            const preferredId =
              (state.lastAudioFocusRoomId && state.tiles.has(state.lastAudioFocusRoomId) && state.lastAudioFocusRoomId) ||
              Array.from(state.audibleRoomIds).find((id) => state.tiles.has(id)) ||
              state.selectedIds.find((id) => id !== roomId) ||
              roomId;
            setSingleActiveVideoMode(true, { preferredRoomId: preferredId, reason: 'browser-lock' });
            return;
          }
          ctrl.clearAutoResumeTimer();
          v.muted = !isAudibleTile;
          ctrl.autoResumeTimer = setTimeout(() => {
            ctrl.autoResumeTimer = null;
            if (ctrl.destroyed || ctrl.video !== v || ctrl.standbyPlayer || ctrl.pendingAudioMode !== null || document.hidden || ctrl.status !== 'playing' || !v.paused || v.ended) {
              return;
            }
            v.muted = !state.audibleRoomIds.has(roomId);
            safePlay(v).catch(() => {});
          }, 220);
          return;
        }

        // Handle browsers that pause even muted concurrent videos (e.g. Android Quark / MIUI single-player lock):
        // after 1 failed clean resume within 25s (covering 5-7s HLS stall-reconnect cycles), switch cleanly to singleActiveVideoMode.
        ctrl.clearAutoResumeTimer();
        if (now - ctrl.autoResumeWindowAt > 25000) {
          ctrl.autoResumeWindowAt = now;
          ctrl.autoResumeCount = 0;
        }
        if (ctrl.autoResumeCount >= 1 && state.selectedIds.length > 1) {
          const audiblePick = Array.from(state.audibleRoomIds).find((id) => state.tiles.has(id));
          const otherPlayingId = state.selectedIds.find((id) => {
            if (id === roomId) return false;
            const t = state.tiles.get(id);
            return t && t.status === 'playing' && t.video && !t.video.paused;
          }) || state.selectedIds.find((id) => id !== roomId) || roomId;
          setSingleActiveVideoMode(true, { preferredRoomId: audiblePick || otherPlayingId, reason: 'browser-lock' });
          return;
        }
        ctrl.autoResumeCount++;
        ctrl.autoResumeTimer = setTimeout(() => {
          ctrl.autoResumeTimer = null;
          if (ctrl.destroyed || ctrl.video !== v || ctrl.standbyPlayer || ctrl.pendingAudioMode !== null || document.hidden || ctrl.status !== 'playing' || !v.paused || v.ended) {
            return;
          }
          v.muted = !state.audibleRoomIds.has(roomId);
          safePlay(v).catch(() => {});
        }, 250);
      });
    }

    reloadBtn.addEventListener('click', () => {
      ctrl.loadStream({ refresh: true });
    });

    pinTopBtn.addEventListener('click', () => {
      moveRoomToIndex(roomId, 0);
      showToast(`已将 ${roomMeta.name} 置顶到第 1 格`);
    });

    focusBtn.addEventListener('click', () => {
      state.focusedRoomId = roomId;
      setLayout('focus');
    });

    // Desktop drag-and-drop reorder via tile header
    head.addEventListener('dragstart', (e) => {
      if (e.target && e.target.closest('button, a, select, input')) {
        e.preventDefault();
        return;
      }
      state.draggingRoomId = roomId;
      article.classList.add('is-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', roomId);
      }
    });
    head.addEventListener('dragend', () => {
      state.draggingRoomId = '';
      article.classList.remove('is-dragging');
      for (const tile of state.tiles.values()) tile.el.classList.remove('is-drag-over');
    });
    article.addEventListener('dragover', (e) => {
      if (!state.draggingRoomId || state.draggingRoomId === roomId) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      article.classList.add('is-drag-over');
    });
    article.addEventListener('dragleave', (e) => {
      if (!article.contains(e.relatedTarget)) {
        article.classList.remove('is-drag-over');
      }
    });
    article.addEventListener('drop', (e) => {
      e.preventDefault();
      article.classList.remove('is-drag-over');
      const fromId = state.draggingRoomId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
      state.draggingRoomId = '';
      if (!fromId || fromId === roomId) return;
      const targetIdx = state.selectedIds.indexOf(roomId);
      if (targetIdx >= 0) {
        moveRoomToIndex(fromId, targetIdx);
      }
    });

    // Keep mobile HUD open while user is actively interacting with buttons/selects inside it
    const keepHudAlive = () => {
      if (isTouchOrCompactViewport() && article.classList.contains('is-controls-open')) {
        ctrl.showControlsTemporarily(3500);
      }
    };
    head.addEventListener('pointerdown', keepHudAlive);
    foot.addEventListener('pointerdown', keepHudAlive);

    const toggleTileFullscreen = async () => {
      if (article.classList.contains('is-css-fullscreen')) {
        setTileCssFullscreen(article, false);
        return;
      }
      const fsEl = getFullscreenElement();
      if (fsEl === article || fsEl === ctrl.video) {
        exitDocumentFullscreen();
        return;
      }
      // Tier 1: Container fullscreen (keeps custom HUD + danmaku on desktop & Android Chrome/Xiaomi)
      const containerOk = await requestElementFullscreen(article);
      if (containerOk) return;
      // Tier 2: Native video fullscreen (iPhone Safari / iPhone Edge / iOS WKWebView)
      if (ctrl.video && typeof ctrl.video.webkitEnterFullscreen === 'function') {
        try {
          ctrl.video.webkitEnterFullscreen();
          return;
        } catch {}
      }
      const videoOk = await requestElementFullscreen(ctrl.video);
      if (videoOk) return;
      // Tier 3: Viewport CSS fullscreen (works in every embedded mobile browser like Quark)
      setTileCssFullscreen(article, true);
      ctrl.showControlsTemporarily(3500);
      showToast('已进入铺满全屏（再次点击全屏按钮退出）', 2200);
    };

    tileFsBtn.addEventListener('click', toggleTileFullscreen);

    removeBtn.addEventListener('click', () => {
      removeRoom(roomId);
    });

    overlay.addEventListener('click', (e) => {
      if (ctrl.status === 'standby' && !(e.target && e.target.closest('button, a'))) {
        activateSingleStreamRoom(roomId);
      }
    });

    videoStage.addEventListener('click', () => {
      if (ctrl.status === 'standby') {
        activateSingleStreamRoom(roomId);
        return;
      }
      if (isTouchOrCompactViewport()) {
        if (article.classList.contains('is-controls-open')) ctrl.hideControls();
        else ctrl.showControlsTemporarily(3500);
      } else {
        article.classList.toggle('is-controls-open');
      }
    });

    videoStage.addEventListener('dblclick', () => {
      if (state.selectedIds.length > 1) {
        if (state.layout === 'focus' && state.focusedRoomId === roomId) {
          setLayout(state.selectedIds.length <= 2 ? '2' : state.selectedIds.length <= 4 ? '4' : '9');
        } else {
          state.focusedRoomId = roomId;
          setLayout('focus');
        }
      } else {
        toggleTileFullscreen();
      }
    });

    ctrl.syncDanmakuState();
    return ctrl;
  }

  function syncAllTileAudio() {
    // Two-pass sync: always mute outgoing tiles FIRST, then unmute incoming tiles SECOND,
    // so single-AudioFocus mobile browsers never observe two unmuted <video> elements at once.
    for (const [rid, tile] of state.tiles.entries()) {
      if (!state.audibleRoomIds.has(rid)) {
        tile.syncAudioUI();
      }
    }
    for (const [rid, tile] of state.tiles.entries()) {
      if (state.audibleRoomIds.has(rid)) {
        tile.syncAudioUI();
      }
    }
  }

  function syncGlobalDanmakuUI() {
    if (els.danmakuToggleBtn) {
      els.danmakuToggleBtn.classList.toggle('is-on', state.danmakuEnabled);
      els.danmakuToggleBtn.setAttribute('aria-pressed', state.danmakuEnabled ? 'true' : 'false');
      const label = els.danmakuToggleBtn.querySelector('.lw-btn-label');
      if (label) label.textContent = state.danmakuEnabled ? '弹幕开' : '弹幕关';
    }
    if (els.danmakuDensity) {
      els.danmakuDensity.value = state.danmakuDensity;
    }
    for (const tile of state.tiles.values()) {
      tile.syncDanmakuState();
    }
  }

  function syncThemeUI() {
    const isDark = state.theme === 'dark';
    document.body.dataset.lwTheme = isDark ? 'dark' : 'light';
    const tc = document.querySelector('meta[name="theme-color"]');
    if (tc) tc.setAttribute('content', isDark ? '#0c0e14' : '#f5f5f7');
    if (els.themeBtn) {
      els.themeBtn.classList.toggle('is-on', isDark);
      els.themeBtn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      const lbl = els.themeBtn.querySelector('.lw-btn-label');
      if (lbl) lbl.textContent = isDark ? '开灯' : '关灯';
    }
  }

  function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    syncThemeUI();
    persistState();
  }

  function syncNoticeUI() {
    if (els.noticeStrip) {
      els.noticeStrip.hidden = state.noticeDismissed || state.cleanMode;
    }
    if (els.stage) {
      els.stage.classList.toggle('is-notice-hidden', state.noticeDismissed || state.cleanMode);
    }
  }

  function syncCleanModeUI() {
    const on = Boolean(state.cleanMode);
    document.body.classList.toggle('is-clean-mode', on);
    if (els.cleanBtn) {
      els.cleanBtn.classList.toggle('is-on', on);
      els.cleanBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      const lbl = els.cleanBtn.querySelector('.lw-btn-label');
      if (lbl) lbl.textContent = on ? '退出清屏' : '清屏';
    }
    if (els.mobileCleanBtn) {
      els.mobileCleanBtn.classList.toggle('is-on', on);
      els.mobileCleanBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      els.mobileCleanBtn.textContent = on ? '退出清屏' : '清屏';
    }
    if (els.exitCleanPill) {
      els.exitCleanPill.hidden = !on;
    }
    if (on) {
      setMobileToolsOpen(false);
      for (const tile of state.tiles.values()) tile.hideControls();
    }
    syncNoticeUI();
  }

  function toggleCleanMode(force) {
    const next = typeof force === 'boolean' ? force : !state.cleanMode;
    state.cleanMode = next;
    syncCleanModeUI();
    const enterTip = isTouchOrCompactViewport()
      ? '已进入清屏模式（点右下角退出）'
      : '已进入清屏模式（移开鼠标隐藏浮层，按 C 或点顶栏退出）';
    showToast(next ? enterTip : '已退出清屏模式', 2200);
  }

  function setMobileToolsOpen(open) {
    state.mobileToolsOpen = Boolean(open);
    if (els.topbar) {
      els.topbar.classList.toggle('is-mobile-tools-open', state.mobileToolsOpen);
    }
    if (els.mobileMoreBtn) {
      els.mobileMoreBtn.classList.toggle('is-on', state.mobileToolsOpen);
      els.mobileMoreBtn.setAttribute('aria-expanded', state.mobileToolsOpen ? 'true' : 'false');
      const label = els.mobileMoreBtn.querySelector('.lw-btn-label');
      if (label) label.textContent = state.mobileToolsOpen ? '收起' : '设置';
    }
  }

  async function shareCurrentWall() {
    if (!state.selectedIds.length) {
      showToast('请先添加至少 1 个直播间再分享');
      return;
    }
    const qs = new URLSearchParams({
      rooms: state.selectedIds.join(','),
      layout: state.layout,
      danmaku: state.danmakuEnabled ? '1' : '0',
      density: state.danmakuDensity,
      quality: state.qualityMode,
    });
    const shareUrl = `${window.location.origin}/live-wall?${qs.toString()}`;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareUrl);
        showToast(`已复制当前同屏链接（${state.selectedIds.length} 个直播间）`);
        return;
      }
    } catch {}
    try {
      const ta = document.createElement('textarea');
      ta.value = shareUrl;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.append(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast(`已复制当前同屏链接（${state.selectedIds.length} 个直播间）`);
    } catch {
      showToast('复制失败，请手动复制地址栏链接');
    }
  }

  function moveRoomToIndex(roomId, targetIndex) {
    const fromIdx = state.selectedIds.indexOf(roomId);
    if (fromIdx < 0) return;
    const bounded = Math.max(0, Math.min(state.selectedIds.length - 1, targetIndex));
    if (fromIdx === bounded) return;
    state.selectedIds.splice(fromIdx, 1);
    state.selectedIds.splice(bounded, 0, roomId);
    if (state.layout === 'focus' && bounded === 0) {
      state.focusedRoomId = roomId;
    }
    const moveNode = (node, ref) => {
      if ('moveBefore' in Element.prototype) {
        els.grid.moveBefore(node, ref);
      } else {
        els.grid.insertBefore(node, ref);
      }
    };
    for (let i = 0; i < state.selectedIds.length; i++) {
      const tile = state.tiles.get(state.selectedIds[i]);
      if (!tile) continue;
      const currentAtI = els.grid.children[i] || null;
      if (currentAtI !== tile.el) {
        moveNode(tile.el, currentAtI);
      }
    }
    applyLayoutToDom();
    if (els.stage && bounded === 0) els.stage.scrollTop = 0;
    persistState();
  }

  function applyQualityPolicyToPlayingTiles({ resetManual = false } = {}) {
    if (els.qualityMode) els.qualityMode.value = state.qualityMode;
    for (const [rid, tile] of state.tiles.entries()) {
      if (resetManual) tile.manualBitrate = false;
      if (tile.manualBitrate) continue;
      if (tile.status !== 'playing' || !tile.activeLine || !tile.streamData) continue;
      const targetRate = pickBitrateForTile(tile.streamData.bitrates, rid);
      if (targetRate !== tile.activeBitrate) {
        tile.startPlayback(tile.activeLine, targetRate, { hotSwap: true });
      }
    }
  }

  function applyLayoutToDom() {
    els.grid.dataset.layout = state.layout;
    for (const btn of els.layoutButtons) {
      const active = btn.dataset.layout === state.layout;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }

    if (state.layout === 'focus' && state.selectedIds.length) {
      if (!state.focusedRoomId || !state.tiles.has(state.focusedRoomId)) {
        state.focusedRoomId = state.selectedIds[0];
      }
      const focusTile = state.tiles.get(state.focusedRoomId);
      if (focusTile && els.grid.firstElementChild !== focusTile.el) {
        if ('moveBefore' in Element.prototype) {
          els.grid.moveBefore(focusTile.el, els.grid.firstElementChild);
        } else {
          els.grid.insertBefore(focusTile.el, els.grid.firstElementChild);
        }
      }
    }

    const multi = state.selectedIds.length > 1;
    for (const [rid, tile] of state.tiles.entries()) {
      tile.el.classList.toggle('is-focused', state.layout === 'focus' && rid === state.focusedRoomId);
      if (typeof tile.setPinVisible === 'function') {
        tile.setPinVisible(multi && state.selectedIds[0] !== rid);
      }
    }

    const hasTiles = state.selectedIds.length > 0;
    els.emptyState.hidden = hasTiles;
    els.grid.hidden = !hasTiles;
    const countLabel = `${state.selectedIds.length}/${MAX_TILES}`;
    els.selectedCount.textContent = countLabel;
    if (els.selectedCountMobile) els.selectedCountMobile.textContent = countLabel;
  }

  function setLayout(nextLayout) {
    if (!VALID_LAYOUTS.has(nextLayout)) return;
    state.layout = nextLayout;
    applyLayoutToDom();
    if (els.wallWrap && els.wallWrap.parentElement) {
      els.wallWrap.parentElement.scrollTop = 0;
    }
    if (state.qualityMode === 'auto') {
      applyQualityPolicyToPlayingTiles({ resetManual: false });
    }
    persistState();
  }

  function addRoom(roomId, { userInitiated = true } = {}) {
    const clean = String(roomId || '').trim();
    if (!clean || state.tiles.has(clean)) return;
    if (state.selectedIds.length >= MAX_TILES) return;
    state.selectedIds.push(clean);
    if (userInitiated && state.audibleRoomIds.size === 0) {
      state.audibleRoomIds.add(clean);
      state.lastAudioFocusRoomId = clean;
      state.lastAudioFocusAt = Date.now();
    }
    const tile = createTileController(clean);
    state.tiles.set(clean, tile);
    els.grid.append(tile.el);
    applyLayoutToDom();
    renderRoomList();
    syncSingleStreamUI();
    persistState();
    if (state.singleActiveVideoMode) {
      if (userInitiated || !state.activeSingleRoomId || !state.tiles.has(state.activeSingleRoomId)) {
        activateSingleStreamRoom(clean, { keepToast: true });
      } else {
        tile.enterStandby();
      }
    } else {
      tile.loadStream({ refresh: false });
    }
  }

  function removeRoom(roomId) {
    const clean = String(roomId || '').trim();
    const tile = state.tiles.get(clean);
    if (tile) {
      tile.destroy();
      state.tiles.delete(clean);
    }
    state.selectedIds = state.selectedIds.filter((id) => id !== clean);
    state.audibleRoomIds.delete(clean);
    if (state.focusedRoomId === clean) state.focusedRoomId = state.selectedIds[0] || '';
    if (state.activeSingleRoomId === clean) {
      state.activeSingleRoomId = '';
      if (state.singleActiveVideoMode && state.selectedIds.length) {
        activateSingleStreamRoom(state.selectedIds[0], { keepToast: true });
      }
    }
    applyLayoutToDom();
    renderRoomList();
    syncSingleStreamUI();
    updateCdnStatsBar();
    persistState();
  }

  function clearWall() {
    for (const tile of state.tiles.values()) {
      tile.destroy();
    }
    state.tiles.clear();
    state.selectedIds = [];
    state.audibleRoomIds.clear();
    state.focusedRoomId = '';
    applyLayoutToDom();
    renderRoomList();
    updateCdnStatsBar();
    persistState();
  }

  function loadAllLiveRooms() {
    const liveRooms = state.rooms.filter((r) => r.live_status === 'ON' && r.policy !== 'disabled');
    const target = liveRooms.length ? liveRooms : state.rooms.filter((r) => r.policy !== 'disabled').slice(0, 4);
    for (const room of target.slice(0, MAX_TILES)) {
      if (!state.tiles.has(room.room_id)) {
        addRoom(room.room_id);
      }
    }
    if (state.selectedIds.length === 1) setLayout('1');
    else if (state.selectedIds.length === 2) setLayout('2');
    else if (state.selectedIds.length <= 4) setLayout('4');
    else setLayout('9');
    setMobileDrawer(false);
  }

  function buildRoomItem(room) {
    const isSelected = state.tiles.has(room.room_id);
    const isLive = room.live_status === 'ON';
    const isDisabled = room.policy === 'disabled';

    const item = document.createElement('div');
    item.className = `lw-room-item${isLive ? ' is-live' : ' is-offline'}${isSelected ? ' is-selected' : ''}`;
    item.setAttribute('role', 'listitem');

    const avWrap = document.createElement('div');
    avWrap.className = 'lw-room-avatar-wrap';
    const av = document.createElement('img');
    av.className = 'lw-room-avatar';
    av.src = safeHttpUrl(room.avatar) || '/assets/logo.png';
    av.alt = '';
    av.loading = 'lazy';
    av.decoding = 'async';
    av.referrerPolicy = 'no-referrer';
    const dot = document.createElement('span');
    dot.className = 'lw-status-dot';
    avWrap.append(av, dot);

    const meta = document.createElement('div');
    meta.className = 'lw-room-meta';
    const nameRow = document.createElement('div');
    nameRow.className = 'lw-room-name-row';
    const name = document.createElement('span');
    name.className = 'lw-room-name';
    name.textContent = room.name;
    nameRow.append(name);

    const sub = document.createElement('div');
    sub.className = 'lw-room-sub';
    sub.textContent = `${isLive ? '直播中' : '未开播'} · ${room.category || room.role || '虎牙'} · ${room.room_id}`;

    const navLinks = document.createElement('div');
    navLinks.className = 'lw-room-links';
    const dataAnchor = document.createElement('a');
    dataAnchor.href = `/data#/room/${encodeURIComponent(room.room_id)}`;
    dataAnchor.textContent = '实时数据';
    dataAnchor.title = `查看 ${room.name} 实时数据看板`;
    navLinks.append(dataAnchor);
    if (!room.is_core && room.star_url && String(room.star_url).startsWith('/star/')) {
      const starAnchor = document.createElement('a');
      starAnchor.href = room.star_url;
      starAnchor.textContent = '专属星球';
      starAnchor.title = `进入 ${room.name} 专属星球`;
      navLinks.append(starAnchor);
    }
    meta.append(nameRow, sub, navLinks);

    const actions = document.createElement('div');
    actions.className = 'lw-room-actions';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = `lw-room-toggle-btn${isSelected ? ' is-in' : ''}`;
    if (isDisabled) {
      toggleBtn.textContent = '未开启';
      toggleBtn.disabled = true;
    } else if (isSelected) {
      toggleBtn.textContent = '移出';
    } else {
      toggleBtn.textContent = '+ 同屏';
      toggleBtn.disabled = state.selectedIds.length >= MAX_TILES;
    }

    const toggleAction = () => {
      if (isDisabled) return;
      if (isSelected) removeRoom(room.room_id);
      else addRoom(room.room_id);
    };

    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleAction();
    });

    item.addEventListener('click', (e) => {
      if (e.target && e.target.closest('a, button')) return;
      toggleAction();
    });

    const ext = document.createElement('a');
    ext.className = 'lw-room-ext';
    ext.href = safeHttpUrl(room.huya_url) || `https://www.huya.com/${encodeURIComponent(room.room_id)}`;
    ext.target = '_blank';
    ext.rel = 'noopener noreferrer';
    ext.title = `前往 ${room.name} 的虎牙直播间`;
    ext.textContent = '↗';

    actions.append(toggleBtn, ext);
    item.append(avWrap, meta, actions);
    return item;
  }

  function renderRoomList() {
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = state.rooms.filter((room) => {
      if (state.liveOnly && room.live_status !== 'ON') return false;
      if (!q) return true;
      return (
        String(room.name || '').toLowerCase().includes(q) ||
        String(room.room_id || '').includes(q) ||
        String(room.category || '').toLowerCase().includes(q) ||
        String(room.badge_name || '').toLowerCase().includes(q)
      );
    });

    const liveCount = state.rooms.filter((r) => r.live_status === 'ON').length;
    els.liveSummary.textContent = `${liveCount} / ${state.rooms.length} 开播`;

    els.roomList.replaceChildren();
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'lw-list-empty';
      empty.textContent = state.liveOnly ? '当前暂无开播主播，可取消「仅看开播」查看全部直播间。' : '未找到匹配的直播间。';
      els.roomList.append(empty);
      return;
    }

    const liveItems = filtered.filter((r) => r.live_status === 'ON');
    const offlineItems = filtered.filter((r) => r.live_status !== 'ON');
    const frag = document.createDocumentFragment();

    if (liveItems.length) {
      const lbl = document.createElement('div');
      lbl.className = 'lw-group-label is-live-group';
      lbl.textContent = `正在直播 · ${liveItems.length}`;
      frag.append(lbl);
      for (const room of liveItems) frag.append(buildRoomItem(room));
    }

    if (offlineItems.length) {
      const lbl = document.createElement('div');
      lbl.className = 'lw-group-label';
      lbl.textContent = `暂未开播 · ${offlineItems.length}`;
      frag.append(lbl);
      for (const room of offlineItems) frag.append(buildRoomItem(room));
    }

    els.roomList.append(frag);
  }

  function setMobileDrawer(open) {
    state.mobileDrawerOpen = Boolean(open);
    els.shell.classList.toggle('is-mobile-drawer-open', state.mobileDrawerOpen);
    els.backdrop.hidden = !state.mobileDrawerOpen;
    if (state.mobileDrawerOpen) setMobileToolsOpen(false);
    if (isMobileViewport()) {
      els.togglePickerBtn.setAttribute('aria-expanded', state.mobileDrawerOpen ? 'true' : 'false');
      if (els.mobilePickerBtn) {
        els.mobilePickerBtn.setAttribute('aria-expanded', state.mobileDrawerOpen ? 'true' : 'false');
      }
    }
  }

  function setDesktopSidebarCollapsed(collapsed) {
    state.sidebarCollapsedDesktop = Boolean(collapsed);
    els.shell.classList.toggle('is-sidebar-collapsed', state.sidebarCollapsedDesktop);
    els.togglePickerBtn.setAttribute('aria-expanded', state.sidebarCollapsedDesktop ? 'false' : 'true');
  }

  function toggleSidebar() {
    if (isMobileViewport()) {
      setMobileDrawer(!state.mobileDrawerOpen);
      return;
    }
    setDesktopSidebarCollapsed(!state.sidebarCollapsedDesktop);
  }

  async function fetchRooms({ autoRestore = false } = {}) {
    try {
      const res = await fetch('/api/live-wall/rooms', {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const list = Array.isArray(data && data.rooms) ? data.rooms : [];
      state.rooms = list;
      state.roomsById = new Map(list.map((r) => [String(r.room_id), r]));
      renderRoomList();

      if (autoRestore && state.selectedIds.length) {
        const validIds = state.selectedIds.filter((id) => state.roomsById.has(id));
        state.selectedIds = [];
        for (const id of validIds) {
          addRoom(id, { userInitiated: false });
        }
      } else {
        // Auto-start offline tiles when streamer goes live; smoothly converge ended/errored tiles when streamer goes offline
        for (const [rid, tile] of state.tiles.entries()) {
          const room = state.roomsById.get(rid);
          if (!room) continue;
          if (room.live_status === 'ON' && room.policy !== 'disabled') {
            tile.offlinePollCount = 0;
            if (tile.status === 'offline') {
              if (state.singleActiveVideoMode && state.activeSingleRoomId && state.activeSingleRoomId !== rid) {
                tile.enterStandby();
              } else {
                tile.loadStream({ refresh: true });
              }
            }
          } else if (room.live_status !== 'ON') {
            tile.offlinePollCount = (tile.offlinePollCount || 0) + 1;
            const streamEnded = tile.status === 'error' || (tile.video && tile.video.ended);
            if (tile.status !== 'offline' && (streamEnded || tile.offlinePollCount >= 2 && tile.status !== 'playing')) {
              tile.markOfflineSmooth();
            }
          }
        }
      }
      applyLayoutToDom();
    } catch {
      els.liveSummary.textContent = '加载失败';
      if (!state.rooms.length) {
        els.roomList.textContent = '无法获取直播间列表，请点击刷新重试。';
      }
    }
  }

  function bindEvents() {
    for (const btn of els.layoutButtons) {
      btn.addEventListener('click', () => setLayout(btn.dataset.layout));
    }
    els.togglePickerBtn.addEventListener('click', toggleSidebar);
    if (els.mobilePickerBtn) {
      els.mobilePickerBtn.addEventListener('click', () => setMobileDrawer(!state.mobileDrawerOpen));
    }
    if (els.mobileCleanBtn) {
      els.mobileCleanBtn.addEventListener('click', () => toggleCleanMode());
    }
    if (els.mobileMoreBtn) {
      els.mobileMoreBtn.addEventListener('click', () => setMobileToolsOpen(!state.mobileToolsOpen));
    }
    if (els.cleanBtn) {
      els.cleanBtn.addEventListener('click', () => toggleCleanMode());
    }
    if (els.exitCleanPill) {
      els.exitCleanPill.addEventListener('click', () => toggleCleanMode(false));
    }
    if (els.shareBtn) {
      els.shareBtn.addEventListener('click', shareCurrentWall);
    }
    if (els.singleStreamBtn) {
      els.singleStreamBtn.addEventListener('click', () => setSingleActiveVideoMode(!state.singleActiveVideoMode, { reason: 'manual' }));
    }
    if (els.exitStandbyBtn) {
      els.exitStandbyBtn.addEventListener('click', () => setSingleActiveVideoMode(false, { reason: 'manual' }));
    }
    els.closeSidebarBtn.addEventListener('click', () => setMobileDrawer(false));
    els.backdrop.addEventListener('click', () => setMobileDrawer(false));

    if (els.themeBtn) {
      els.themeBtn.addEventListener('click', toggleTheme);
    }

    if (els.dismissNoticeBtn) {
      els.dismissNoticeBtn.addEventListener('click', () => {
        state.noticeDismissed = true;
        syncNoticeUI();
        persistState();
      });
    }

    if (els.qualityMode) {
      els.qualityMode.addEventListener('change', () => {
        if (VALID_QUALITY_MODES.has(els.qualityMode.value)) {
          state.qualityMode = els.qualityMode.value;
          applyQualityPolicyToPlayingTiles({ resetManual: true });
          persistState();
        }
      });
    }

    if (els.danmakuToggleBtn) {
      els.danmakuToggleBtn.addEventListener('click', () => {
        state.danmakuEnabled = !state.danmakuEnabled;
        syncGlobalDanmakuUI();
        persistState();
      });
    }

    if (els.danmakuDensity) {
      els.danmakuDensity.addEventListener('change', () => {
        if (VALID_DENSITIES.has(els.danmakuDensity.value)) {
          state.danmakuDensity = els.danmakuDensity.value;
          persistState();
        }
      });
    }

    els.muteAllBtn.addEventListener('click', () => {
      state.audibleRoomIds.clear();
      syncAllTileAudio();
    });

    const toggleWallFullscreen = async () => {
      if (getFullscreenElement() === els.wallWrap) {
        exitDocumentFullscreen();
        return;
      }
      const ok = await requestElementFullscreen(els.wallWrap);
      if (!ok) {
        toggleCleanMode();
        if (state.cleanMode) {
          showToast('当前浏览器不支持系统整墙全屏，已切换为清屏铺满', 2600);
        }
      }
    };
    els.fullscreenBtn.addEventListener('click', toggleWallFullscreen);

    els.searchInput.addEventListener('input', () => {
      state.searchQuery = els.searchInput.value;
      renderRoomList();
    });

    els.liveOnlyCheck.addEventListener('change', () => {
      state.liveOnly = els.liveOnlyCheck.checked;
      renderRoomList();
    });

    els.loadAllLiveBtn.addEventListener('click', loadAllLiveRooms);
    els.emptyLoadLiveBtn.addEventListener('click', loadAllLiveRooms);
    els.emptyOpenPickerBtn.addEventListener('click', () => {
      if (isMobileViewport()) setMobileDrawer(true);
      else if (state.sidebarCollapsedDesktop) toggleSidebar();
      els.searchInput.focus();
    });
    els.clearWallBtn.addEventListener('click', clearWall);
    els.refreshRoomsBtn.addEventListener('click', () => fetchRooms({ autoRestore: false }));

    document.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      const k = String(e.key || '').toLowerCase();
      if (k === 'escape') {
        const cssFs = document.querySelector('.lw-tile.is-css-fullscreen');
        if (cssFs) setTileCssFullscreen(cssFs, false);
        return;
      }
      if (k === '1' || k === '2' || k === '4' || k === '9') setLayout(k);
      else if (k === '0') setLayout('focus');
      else if (k === 's') toggleSidebar();
      else if (k === 'l') toggleTheme();
      else if (k === 'c') toggleCleanMode();
      else if (k === 'd') {
        state.danmakuEnabled = !state.danmakuEnabled;
        syncGlobalDanmakuUI();
        persistState();
      } else if (k === 'm') {
        state.audibleRoomIds.clear();
        syncAllTileAudio();
      } else if (k === 'f') {
        toggleWallFullscreen();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        fetchRooms({ autoRestore: false });
        // Chrome may suspend MSE video decoding while tab is hidden; resync stale tiles on return
        const nowPerf = performance.now();
        for (const tile of state.tiles.values()) {
          if (tile.status !== 'playing' || !tile.video || tile.video.paused) continue;
          const isMse = Boolean(tile.player);
          if (!isMse) continue;
          let latency = 0;
          if (tile.video.buffered && tile.video.buffered.length) {
            latency = tile.video.buffered.end(tile.video.buffered.length - 1) - (Number(tile.video.currentTime) || 0);
          }
          const stalePaint = tile.lastPaintedAt > 0 && (nowPerf - tile.lastPaintedAt > 3500);
          if (latency > 5.0 || stalePaint) {
            tile.triggerAutoHeal('tab-resume');
          }
        }
      }
    });

    window.addEventListener('beforeunload', () => {
      for (const tile of state.tiles.values()) {
        tile.destroy();
      }
    });
  }

  function init() {
    loadPersistedState();
    bindEvents();
    if (isMobileViewport()) {
      els.togglePickerBtn.setAttribute('aria-expanded', 'false');
    }
    if (els.qualityMode) els.qualityMode.value = state.qualityMode;
    syncThemeUI();
    syncGlobalDanmakuUI();
    syncCleanModeUI();
    applyLayoutToDom();

    if (els.topbar) {
      let lastTopbarH = 0;
      let topbarRaf = 0;
      const applyTopbarHeight = () => {
        topbarRaf = 0;
        const h = Math.ceil(els.topbar.getBoundingClientRect().height);
        if (h > 0 && h !== lastTopbarH) {
          lastTopbarH = h;
          document.documentElement.style.setProperty('--lw-topbar-h', `${h}px`);
        }
      };
      const scheduleTopbarHeight = () => {
        if (topbarRaf) return;
        if (typeof requestAnimationFrame === 'function') {
          topbarRaf = requestAnimationFrame(applyTopbarHeight);
        } else {
          applyTopbarHeight();
        }
      };
      applyTopbarHeight();
      if (typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(scheduleTopbarHeight);
        ro.observe(els.topbar);
      } else {
        window.addEventListener('resize', scheduleTopbarHeight);
      }
    }

    if (window.NNMemberUI && typeof window.NNMemberUI.init === 'function') {
      try {
        window.NNMemberUI.init({ mount: '#memberNavSlot' });
      } catch {}
    }

    window.__NNLiveWallDebug = () => Array.from(state.tiles.values()).map((t) => {
      const v = t.video;
      const q = v && typeof v.getVideoPlaybackQuality === 'function' ? v.getVideoPlaybackQuality() : null;
      let latency = 0;
      if (v && v.buffered && v.buffered.length) {
        latency = Math.round((v.buffered.end(v.buffered.length - 1) - (Number(v.currentTime) || 0)) * 100) / 100;
      }
      return {
        roomId: t.roomId,
        status: t.status,
        mode: t.player ? 'mse' : 'hls',
        playerHasAudio: Boolean(t.playerHasAudio),
        cdn: t.activeLine ? t.activeLine.cdn : '',
        bitrate: t.activeBitrate,
        resolution: v ? `${v.videoWidth}x${v.videoHeight}` : '',
        currentTime: v ? Math.round((Number(v.currentTime) || 0) * 100) / 100 : 0,
        paused: v ? Boolean(v.paused) : true,
        ended: v ? Boolean(v.ended) : false,
        readyState: v ? Number(v.readyState) : 0,
        latency,
        paintedFrames: t.paintedFrames,
        totalFrames: q ? q.totalVideoFrames : -1,
        droppedFrames: q ? q.droppedVideoFrames : -1,
        autoHealCount: t.autoHealCount,
        eofCount: t.eofCount || 0,
        lastHealReason: t.lastHealReason || '',
        streamSpeedKbps: t.streamSpeedKbps || 0,
        mediaSig: t.mediaSig,
      };
    });

    fetchRooms({ autoRestore: true });

    state.pollTimer = window.setInterval(() => {
      if (document.hidden) return;
      fetchRooms({ autoRestore: false });
    }, ROOMS_POLL_MS);
  }

  init();
})();
