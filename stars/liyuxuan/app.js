(function () {
  'use strict';

  if (!window.LyPondScene) document.body.classList.remove('ly-opening');
  var SLUG = 'liyuxuan';
  // The static Pages export supplies a public snapshot and disables mutations.
  const readOnly = !!document.querySelector('meta[name="preview-source"]');
  var view = document.getElementById('kzView');
  var liveEl = document.getElementById('lyLive');
  var lightboxDialog = document.getElementById('lightboxDialog');
  var lbTitle = document.getElementById('lbTitle');
  var lbBody = document.getElementById('lbBody');
  var toastEl = document.getElementById('kzToast');
  var playerEl = document.getElementById('lyGlobalPlayer');
  var audioEl = document.getElementById('lyGlobalAudio');
  var playerTitle = document.getElementById('lyPlayerTitle');
  var playerArtist = document.getElementById('lyPlayerArtist');
  var playerQueue = document.getElementById('lySongQueue');
  var toastTimer = null;
  var reflectionTimer = null;
  var reflectionIndex = 0;
  var photoTowAnimation = null;
  var photoTowObserver = null;
  var playerSpaceObserver = null;
  var towMotion = null;
  var photoTowGeneration = 0;
  var photoTowHost = null;
  var photoTowReadyHandler = null;
  var photoTowTimerStartedAt = 0;
  var photoTowRemaining = 0;
  var photoTowCallback = null;
  var photoTowPaused = false;
  var photoTowPauseReasons = { hover: false, focus: false, dialog: false, hidden: false };
  var songState = { songs: [], activeId: '', ready: false, error: '', serverActiveId: '' };
  var ui = { galFilter: null, memeQ: '', memeCat: 'all', openMemeId: 0, submitKind: 'clip', selectedNoteId: 0 };
  var state = { data: null, route: 'home', realLoaded: false };
  var avatarUrl = '/niuniuweb/stars/liyuxuan/assets/liyuxuan-avatar.jpg';
  var galleryLabels = { desktop: '横屏壁纸', mobile: '竖屏写真', fanart: '粉丝二创', stickers: '表情包' };
  var PHOTO_TOW_CONFIG_KEY = 'ly-photo-tow-config-v1';
  var PHOTO_TOW_DEFAULTS = { speed: 1, enter: 6, hold: 7, exit: 5.5 };
  var photoTowConfig = loadPhotoTowConfig();

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function fmtDur(sec) { var s = Math.max(0, Math.round(Number(sec) || 0)); if (s <= 0) return '未开播'; if (s < 60) return '1 分钟'; var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h > 0 ? (m > 0 ? h + '小时' + m + '分' : h + '小时') : (m + ' 分钟'); }
  function fmtInt(n) { return (Number(n) || 0).toLocaleString('zh-CN'); }
  function toast(msg) { if (!toastEl) return; toastEl.textContent = msg; toastEl.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.hidden = true; }, 3200); }
  function clampPhotoTow(value, min, max, fallback) { var n = Number(value); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback; }
  function normalizePhotoTowConfig(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    return {
      speed: clampPhotoTow(raw.speed, .5, 2, PHOTO_TOW_DEFAULTS.speed),
      enter: clampPhotoTow(raw.enter, .5, 12, PHOTO_TOW_DEFAULTS.enter),
      hold: clampPhotoTow(raw.hold, 1, 30, PHOTO_TOW_DEFAULTS.hold),
      exit: clampPhotoTow(raw.exit, .5, 12, PHOTO_TOW_DEFAULTS.exit),
    };
  }
  function loadPhotoTowConfig() {
    try { return normalizePhotoTowConfig(JSON.parse(localStorage.getItem(PHOTO_TOW_CONFIG_KEY) || 'null')); }
    catch (_) { return normalizePhotoTowConfig(PHOTO_TOW_DEFAULTS); }
  }
  function savePhotoTowConfig() {
    try { localStorage.setItem(PHOTO_TOW_CONFIG_KEY, JSON.stringify(photoTowConfig)); } catch (_) { /* Private browsing may disable local storage. */ }
  }
  function photoTowDuration(key) { return Math.max(200, Number(photoTowConfig[key]) * 1000 / photoTowConfig.speed); }
  function normalizeData(d) { var base = fallbackData(); d = d && typeof d === 'object' ? d : {}; d.star = Object.assign(base.star, d.star || {}); d.star.avatar_proxy = avatarUrl; ['wallpapers', 'fanart', 'clips', 'stickers', 'memes', 'notes', 'notices', 'milestones', 'persona'].forEach(function (key) { d[key] = Array.isArray(d[key]) ? d[key] : []; }); return d; }
  function parseRoute() {
    var parts = location.hash.replace(/^#\/?/, '').split('?');
    var h = parts[0].toLowerCase();
    var params = new URLSearchParams(parts[1]);
    if (h === 'memes') return 'archive';
    if (h === 'gallery' || h === 'stickers') {
      var tab = h === 'stickers' ? 'stickers' : params.get('tab');
      ui.galFilter = ['desktop', 'mobile', 'fanart', 'stickers'].includes(tab) ? tab : null;
      return 'gallery';
    }
    if (h === 'submit') {
      var kind = params.get('kind');
      ui.submitKind = ['sticker', 'gallery', 'meme'].includes(kind) ? kind : 'clip';
      ui.submitTab = ['desktop', 'mobile', 'fanart'].includes(params.get('tab')) ? params.get('tab') : 'desktop';
      ui.submitCategory = params.get('category');
    }
    return ['home', 'archive', 'clips', 'wall', 'submit', 'song-admin'].includes(h) ? h : 'home';
  }
  const more = document.getElementById('lyMore');
  const panel = document.getElementById('lyMorePanel');
  function closeMore() {
    panel.hidden = true;
    more.setAttribute('aria-expanded', 'false');
  }
  more.addEventListener('click', () => {
    if (!panel.hidden) return closeMore();
    panel.hidden = false;
    more.setAttribute('aria-expanded', 'true');
    positionMore();
  });
  function positionMore() {
    if (panel.hidden) return;
    const rect = more.getBoundingClientRect();
    panel.style.top = rect.bottom + 6 + 'px';
    panel.style.left = Math.max(8, Math.min(rect.right, innerWidth - 8) - panel.offsetWidth) + 'px';
    panel.style.maxHeight = Math.max(0, innerHeight - rect.bottom - 14) + 'px';
  }
  panel.addEventListener('click', e => {
    if (e.target.closest('a,button')) {
      closeMore();
      more.focus({ preventScroll: true });
    }
  }, true);
  document.addEventListener('keydown', e => {
    if (!panel.hidden && e.key === 'Escape') {
      closeMore();
      more.focus();
    }
  });
  function dismissMore(e) {
    if (!panel.hidden && !more.contains(e.target) && !panel.contains(e.target)) closeMore();
  }
  document.addEventListener('pointerdown', dismissMore);
  document.addEventListener('focusin', dismissMore);
  window.addEventListener('resize', closeMore);
  window.addEventListener('hashchange', closeMore);
  more.parentElement.addEventListener('scroll', positionMore);

  const dock = document.getElementById('dock');
  const info = document.getElementById('pondInfo');
  window.LyWeather?.bind(panel.querySelector('[data-info="weather"]'));
  panel.addEventListener('click', e => {
    const type = e.target.closest('[data-info]')?.dataset.info;
    if (type === 'live' || type === 'notice') openInfo(type);
  });
  document.getElementById('pondBroadcast').addEventListener('click', () => openInfo('live'));
  function openInfo(type) {
    if (!state.data) return;
    const live = type === 'live';
    info.setAttribute('aria-label', live ? '直播现场' : '公告与请假记录');
    document.getElementById('pondDetails').innerHTML = live
      ? renderLiveCard()
      : renderHomeNotices(state.data.star);
    if (live) syncHomeLiveCard(state.data);
    info.showModal();
    info.scrollTop = 0;
  }
  info.addEventListener('click', e => { if (e.target.closest('a')) info.close(); });
  info.addEventListener('close', () => document.getElementById('pondDetails').replaceChildren());

  function glint(tab) {
    if (!tab || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const icon = tab.querySelector('i');
    if (!icon) return;
    if (!icon.querySelector('.water-seat')) icon.insertAdjacentHTML('beforeend',
      '<span class="water-seat"></span><span class="highlight"></span>');
    tab.classList.remove('glint');
    void icon.offsetWidth;
    tab.classList.add('glint');
  }
  dock.addEventListener('click', e => glint(e.target.closest('#dock > a, #dock > button')));
  dock.addEventListener('pointerover', e => {
    const tab = e.target.closest('#dock > a, #dock > button');
    if (tab && !tab.contains(e.relatedTarget)) glint(tab);
  });
  let nextGlint = 0;
  setInterval(() => {
    if (document.hidden || dock.matches(':hover,:focus-within') || document.querySelector('dialog[open]')) return;
    const tabs = dock.querySelectorAll(':scope > a,:scope > button');
    glint(tabs[nextGlint++ % tabs.length]);
  }, 6200);

  function syncNav() { document.querySelectorAll('[data-route]').forEach(function (a) { a.classList.toggle('is-on', a.getAttribute('data-route') === state.route); }); }
  function syncTopbar() { var topbar = document.getElementById('lyTopbar'); if (topbar) topbar.classList.toggle('is-scrolled', window.scrollY > 22); }
  function connectionText() { return !state.realLoaded && (retryBox.hidden || refreshing) ? '连接中…' : '暂时无法获取'; }
  function updateLive(d) {
    if (!liveEl) return;
    if (readOnly) { liveEl.textContent = '只读预览'; return; }
    var live = d.star.live || {};
    var on = live.live_status === 'ON';
    liveEl.classList.toggle('is-on', state.realLoaded && on);
    var status = on ? 'LIVE · ' + fmtDur(live.live_seconds) : 'OFF AIR · 今日弹幕 ' + fmtInt(live.chats);
    liveEl.innerHTML = '<i></i><span>' + (state.realLoaded && live.live_status ? status : connectionText()) + '</span>';
  }
  function itemCount(d) { return (currentLibrary(d)?.length ?? d.clips.length) + (d.wallpapers || []).length + (d.fanart || []).length + (d.stickers || []).length + (d.memes || []).length; }

  function activeSong() { return songState.songs.find(function (s) { return String(s.id) === String(songState.activeId); }) || songState.songs[0] || null; }
  function songSrc(song) {
    const url = safeLink(song?.audio_url || song?.url);
    return url !== '#' ? url : '';
  }
  function renderSongQueue() {
    if (!playerQueue) return;
    if (!songState.songs.length) {
      playerQueue.innerHTML = '<p class="ly-player-empty">曲库还没有歌曲</p>';
      return;
    }
    playerQueue.innerHTML = songState.songs.map(function (song) {
      return '<button type="button" class="ly-player-song' + (String(song.id) === String(songState.activeId) ? ' is-active' : '') + '" data-song-select="' + esc(song.id) + '"><b>' + esc(song.title || '未命名歌曲') + '</b><span>' + esc(song.artist || '鲤鱼炫鱼塘曲单') + '</span></button>';
    }).join('');
  }

  function syncPlayer(playNow) {
    if (!playerEl) return;
    playerEl.hidden = false;
    var song = activeSong();
    if (!song) {
      playerTitle.textContent = songState.error ? '歌曲库暂时不可用' : '鱼塘还没有放歌';
      playerArtist.textContent = songState.error || '前往每日一曲本地试听';
      if (audioEl && audioEl.hasAttribute('src')) { audioEl.pause(); audioEl.removeAttribute('src'); }
      renderSongQueue();
      return;
    }
    playerTitle.textContent = song.title || '未命名歌曲';
    playerArtist.textContent = song.artist || '鲤鱼炫鱼塘曲单';
    var src = songSrc(song);
    // Render the queue without attaching media until playback is requested.
    if (audioEl && src && (playNow || !audioEl.paused)) {
      var changed = audioEl.getAttribute('src') !== src;
      if (changed) audioEl.src = src;
      if (playNow || changed) audioEl.play().catch(function () { toast('播放失败，请重试。'); });
    }
    renderSongQueue();
  }

  function syncHomeLiveCard(d) {
    if (!d?.star) return;
    const room = d.star.live || {};
    const on = room.live_status === 'ON';
    const ready = state.realLoaded && !readOnly;
    const status = readOnly ? '只读预览' : !ready || !room.live_status ? connectionText()
      : on ? '直播中' : room.live_status === 'REPLAY' ? '回放中' : '休息中';
    const metric = n => ready && Number.isFinite(n) ? n.toLocaleString('en-US') : '—';
    const values = {
      duration: !ready || !room.live_status ? '—' : on ? fmtDur(room.live_seconds) : '未开播',
      chats: metric(room.chats), fans: metric(room.fans),
      items: state.realLoaded ? itemCount(d) + ' 项' : '—',
      room: d.star.room_id || '25294100', badge: d.star.badge_name || '电饭煲'
    };
    const statusLabel = view.querySelector('#pondStatus');
    if (statusLabel) {
      statusLabel.textContent = status;
      statusLabel.classList.toggle('is-on', on && ready);
      view.querySelector('#pondChats').textContent = values.chats;
      view.querySelector('#pondFans').textContent = values.fans;
    }
    const card = info.querySelector('.ly-live-card');
    if (!card) return;
    const stateEl = card.querySelector('.ly-live-state');
    stateEl.classList.toggle('is-on', on && ready);
    stateEl.textContent = status;
    card.querySelectorAll('[data-live-value]').forEach(el => { el.textContent = values[el.dataset.liveValue]; });
  }

  // Keep the player clear of the photo controls.
  function syncHomePlayer() {
    if (playerSpaceObserver) playerSpaceObserver.disconnect();
    playerEl.classList.remove('ly-has-space');
    if (state.route !== 'home') return;
    var bank = view.querySelector('.ly-photo-tools');
    if (!bank) return;
    var header = document.getElementById('lyTopbar');
    playerSpaceObserver = new ResizeObserver(function () {
      if (!bank.isConnected) return;
      var bottom = bank.getBoundingClientRect().bottom + window.scrollY;
      playerEl.classList.toggle('ly-has-space', bottom + playerEl.offsetHeight + 34 <= window.innerHeight);
    });
    [bank, header, playerEl, document.documentElement].forEach(function (el) { playerSpaceObserver.observe(el); });
  }

  function syncPlayerCollapse() {
    if (!playerEl) return;
    var collapsed = playerEl.classList.contains('is-collapsed');
    var toggle = playerEl.querySelector('[data-player-collapse]');
    var expand = playerEl.querySelector('[data-player-expand]');
    if (toggle) { toggle.setAttribute('aria-expanded', String(!collapsed)); toggle.setAttribute('aria-label', collapsed ? '展开每日一曲' : '收起每日一曲'); toggle.textContent = collapsed ? '展开' : '收起'; }
    if (expand) expand.hidden = !collapsed;
  }

  function fallbackData() { return { star: { slug: SLUG, name: '鲤鱼炫', role: '牛牛传媒主播', badge_name: '电饭煲', room_id: '25294100', huya_url: 'https://www.huya.com/25294100', cover_url: '/niuniuweb/stars/liyuxuan/cover.jpg', avatar_proxy: '/niuniuweb/stars/liyuxuan/assets/liyuxuan-mascot.png', bio: '把直播间的高光、鱼塘里的水纹和水友写下的信，放进一座会呼吸的蓝色鱼塘。', live: { live_status: 'OFF', live_seconds: 0, chats: 0 } }, wallpapers: [], fanart: [], clips: [], stickers: [], memes: [], notes: [], notices: [], milestones: [], persona: [] }; }
  function allowedUrl(value) {
    return typeof value === 'string' && /^(?:https?:\/\/|\/(?![\/\\]))/i.test(value) && !/[\s\\]/.test(value);
  }

  // The gallery remains the source of truth. Titles only decorate the pond.
  function reflectionPhotos(d) {
    var seen = new Set();
    var legacyFanart = typeof fanartFiles !== 'undefined' ? fanartFiles : new Set();
    return (Array.isArray(d.wallpapers) ? d.wallpapers : []).filter(function (photo) {
      if (!photo || !allowedUrl(photo.image_url) || (photo.kind && photo.kind !== 'wallpaper')) return false;
      if (photo.tags !== galleryLabels.desktop && photo.tags !== galleryLabels.mobile) return false;
      var filename = String(photo.image_url).split(/[?#]/)[0].split('/').pop();
      if (legacyFanart.has(filename) || seen.has(photo.image_url)) return false;
      seen.add(photo.image_url);
      return true;
    });
  }
  function reflectionOrientation(photo) {
    if (photo.tags === galleryLabels.desktop) return Promise.resolve('landscape');
    if (photo.tags === galleryLabels.mobile) return Promise.resolve('portrait');
    return Promise.resolve(null);
  }

  async function reflectionScenes(d, cycleIndex) {
    var candidates = reflectionPhotos(d);
    var resolved = await Promise.all(candidates.map(async function (photo) {
      return { photo: photo, orientation: await reflectionOrientation(photo) };
    }));
    var landscape = [], portrait = [];
    resolved.forEach(function (item) {
      if (item.orientation === 'landscape') landscape.push(item.photo);
      else if (item.orientation === 'portrait') portrait.push(item.photo);
    });
    if (portrait.length % 2) portrait.splice((Number(cycleIndex) || 0) % portrait.length, 1);
    var scenes = [], portraitIndex = 0, landscapeIndex = 0;
    while (landscapeIndex < landscape.length || portraitIndex + 1 < portrait.length) {
      if (landscapeIndex < landscape.length) {
        scenes.push({ orientation: 'landscape', photos: [landscape[landscapeIndex++]] });
      }
      if (portraitIndex + 1 < portrait.length) {
        var first = portrait[portraitIndex++];
        var second = portrait[portraitIndex++];
        scenes.push({ orientation: 'portrait', photos: [first, second] });
      }
    }
    return scenes;
  }

  function clearReflectionTimer() {
    if (reflectionTimer) window.clearTimeout(reflectionTimer);
    reflectionTimer = null;
    photoTowCallback = null;
    photoTowRemaining = 0;
  }

  function stopReflectionCarousel() {
    photoTowGeneration++;
    if (photoTowReadyHandler) {
      document.removeEventListener('ly-pond-ready', photoTowReadyHandler);
      photoTowReadyHandler = null;
    }
    clearReflectionTimer();
    if (photoTowAnimation) {
      try { photoTowAnimation.cancel(); } catch (_) { /* The browser may already have finished it. */ }
    }
    photoTowAnimation = null;
    detachTow();
    if (photoTowHost) photoTowHost.replaceChildren();
    photoTowHost = null;
    photoTowPaused = false;
    photoTowPauseReasons = { hover: false, focus: false, dialog: false, hidden: !!document.hidden };
  }

  function schedulePhotoTow(callback, delay, generation) {
    clearReflectionTimer();
    photoTowCallback = callback;
    photoTowRemaining = delay;
    if (photoTowPaused || generation !== photoTowGeneration) return;
    photoTowTimerStartedAt = performance.now();
    reflectionTimer = window.setTimeout(function () {
      reflectionTimer = null;
      photoTowCallback = null;
      photoTowRemaining = 0;
      if (generation === photoTowGeneration && !photoTowPaused) callback();
    }, delay);
  }

  function syncPhotoTowPause() {
    var shouldPause = Object.keys(photoTowPauseReasons).some(function (key) { return photoTowPauseReasons[key]; });
    if (shouldPause === photoTowPaused) return;
    photoTowPaused = shouldPause;
    if (towMotion) towMotion.paused = shouldPause;
    if (shouldPause) {
      if (reflectionTimer) {
        photoTowRemaining = Math.max(0, photoTowRemaining - (performance.now() - photoTowTimerStartedAt));
        window.clearTimeout(reflectionTimer);
        reflectionTimer = null;
      }
      if (photoTowAnimation && photoTowAnimation.playState === 'running') photoTowAnimation.pause();
      return;
    }
    if (photoTowAnimation && photoTowAnimation.playState === 'paused') photoTowAnimation.play();
    if (photoTowCallback) schedulePhotoTow(photoTowCallback, photoTowRemaining, photoTowGeneration);
  }

  function setPhotoTowPause(reason, paused) {
    if (!(reason in photoTowPauseReasons)) return;
    photoTowPauseReasons[reason] = paused;
    syncPhotoTowPause();
  }

  function preloadPhoto(photo) {
    return new Promise(function (resolve) {
      var image = new Image();
      image.decoding = 'async';
      image.onload = async function () {
        if (image.decode) await image.decode().catch(function () {});
        resolve(image.naturalHeight ? image : null);
      };
      var primary = photo.preview_url || photo.thumb_url || photo.image_url;
      var triedFallback = false;
      image.onerror = function () {
        if (!triedFallback && primary !== photo.image_url && photo.image_url) {
          triedFallback = true;
          image.src = photo.image_url;
          return;
        }
        resolve(null);
      };
      image.src = primary;
    });
  }

  function detachTow() {
    if (photoTowObserver) photoTowObserver.disconnect();
    photoTowObserver = null;
    if (window.LyPondScene && window.LyPondScene.setTow) window.LyPondScene.setTow(null);
    towMotion = null;
  }

  function buildTowTrack(host, scene, images) {
    var track = document.createElement('div');
    track.className = 'ly-tow-track';
    var board = document.createElement('div');
    board.className = 'ly-tow-board';
    board.setAttribute('role', 'group');
    board.setAttribute('aria-label', scene.orientation === 'landscape' ? '锦鲤环游的横屏壁纸' : '锦鲤环游的两张竖屏写真');
    scene.photos.forEach(function (photo, index) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'ly-tow-photo';
      button.setAttribute('aria-label', '查看原图 ' + (photo.title || (index + 1)));
      images[index].alt = '';
      images[index].draggable = false;
      button.appendChild(images[index]);
      button.addEventListener('click', function () { openLightbox(photo); });
      board.appendChild(button);
    });
    var school = document.createElement('canvas');
    school.className = 'ly-tow-koi';
    school.setAttribute('aria-hidden', 'true');
    track.append(school, board);
    host.replaceChildren(track);

    // Keep the board centered. The school's canvas extends beyond all four edges.
    var ratios = images.map(function (img) { return img.naturalWidth / img.naturalHeight; });
    var combinedRatio = ratios.reduce(function (sum, ratio) { return sum + ratio; }, 0);
    var motion = {
      paused: photoTowPaused,
      get velocity() {
        if (!photoTowAnimation) return 0;
        var duration = photoTowAnimation.effect.getTiming().duration;
        var t = Math.min(1, photoTowAnimation.currentTime / duration);
        // Both easing curves have x control points close to 1/3 and 2/3.
        if (track.dataset.phase === 'exit') t = 1 - t;
        return motion.distance * 1000 / duration * (1 - t) * (1.2 + 2.4 * t);
      }
    };
    towMotion = motion;
    function layout() {
      if (!track.isConnected || motion !== towMotion) return;
      var style = getComputedStyle(board);
      var gaps = parseFloat(style.columnGap) * (images.length - 1);
      var width = host.clientWidth - 2 * parseFloat(style.paddingLeft) - gaps;
      var height = host.clientHeight - 2 * parseFloat(style.paddingTop);
      var imageHeight = Math.max(1, Math.min(height, width / combinedRatio));
      images.forEach(function (img, index) {
        img.style.width = (imageHeight * ratios[index]) + 'px';
        img.style.height = imageHeight + 'px';
      });
      motion.distance = (window.innerWidth + school.getBoundingClientRect().width) / 2 + 24;
      if (window.LyPondScene && window.LyPondScene.setTow) window.LyPondScene.setTow(school, motion);
    }
    layout();
    photoTowObserver = new ResizeObserver(layout);
    photoTowObserver.observe(host);
    return track;
  }

  function animatePhotoTow(track, phase, generation) {
    if (generation !== photoTowGeneration || !track.isConnected) return Promise.resolve(false);
    var entering = phase === 'enter';
    track.dataset.phase = phase;
    // Relative distances follow the viewport and board even during a rotation.
    var offscreen = entering ? 'translateX(calc(-50vw - 50% - var(--school) - 24px))' : 'translateX(calc(50vw + 50% + var(--school) + 24px))';
    var frames = [{ transform: offscreen }, { transform: 'translateX(0)' }];
    var pace = Math.max(.74, Math.min(1.6, Math.sqrt(window.innerWidth / 1440)));
    var animation = track.animate(entering ? frames : frames.reverse(), {
      duration: photoTowDuration(entering ? 'enter' : 'exit') * pace,
      easing: entering ? 'cubic-bezier(.33,.4,.67,1)' : 'cubic-bezier(.33,0,.67,.6)',
      fill: 'forwards'
    });
    photoTowAnimation = animation;
    if (photoTowPaused) animation.pause();
    return animation.finished.then(function () {
      if (photoTowAnimation === animation) photoTowAnimation = null;
      return generation === photoTowGeneration;
    }).catch(function () {
      if (photoTowAnimation === animation) photoTowAnimation = null;
      return false;
    });
  }

  function startReflectionCarousel(d) {
    stopReflectionCarousel();
    if (!state.realLoaded) return;
    if (document.body.classList.contains('ly-opening')) {
      var openingGeneration = photoTowGeneration;
      photoTowReadyHandler = function () {
        photoTowReadyHandler = null;
        if (openingGeneration === photoTowGeneration) startReflectionCarousel(d);
      };
      document.addEventListener('ly-pond-ready', photoTowReadyHandler, { once: true });
      return;
    }
    var host = document.querySelector('[data-photo-tow-layer]');
    if (!host) return;
    if (!d.wallpapers.length) return;
    photoTowHost = host;
    var generation = photoTowGeneration;
    var reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    photoTowPauseReasons.hidden = !!document.hidden;
    syncPhotoTowPause();
    if (!host.dataset.towEventsBound) {
      // A stationary pointer crossed by a passing board must not strand it half offscreen.
      host.addEventListener('pointermove', function (event) {
        if (event.pointerType === 'mouse' && host.isConnected) setPhotoTowPause('hover', true);
      });
      host.addEventListener('pointerleave', function () { setPhotoTowPause('hover', false); });
      host.addEventListener('focusin', function (event) {
        if (!event.target.matches(':focus-visible')) return;
        // Keep keyboard focus visible even if the board is between the banks.
        if (photoTowAnimation) {
          if (event.target.closest('[data-phase="enter"]')) photoTowAnimation.finish();
          else photoTowAnimation.currentTime = 0;
        }
        setPhotoTowPause('focus', true);
      });
      host.addEventListener('focusout', function () {
        window.setTimeout(function () {
          if (host.isConnected && !host.contains(document.activeElement) && !(lightboxDialog && lightboxDialog.open)) setPhotoTowPause('focus', false);
        }, 0);
      });
      host.dataset.towEventsBound = 'true';
    }
    if (lightboxDialog && !lightboxDialog.dataset.towEventsBound) {
      lightboxDialog.addEventListener('close', function () {
        var target = document.activeElement;
        setPhotoTowPause('focus', !!(photoTowHost && photoTowHost.contains(target) && target.matches(':focus-visible')));
        setPhotoTowPause('dialog', false);
      });
      lightboxDialog.dataset.towEventsBound = 'true';
    }
    if (!document.documentElement.dataset.towVisibilityBound) {
      document.addEventListener('visibilitychange', function () { setPhotoTowPause('hidden', !!document.hidden); });
      document.documentElement.dataset.towVisibilityBound = 'true';
    }

    function startSceneCycle(cycleIndex) {
      reflectionScenes(d, cycleIndex).then(function (scenes) {
        if (generation !== photoTowGeneration || !host.isConnected) return;
        if (!scenes.length) { photoTowHost = null; return; }
        reflectionIndex = 0;
        // Keep the decoded next scene even when the preview proxy disables HTTP caching.
        var queued = null;
        function advanceScene() {
          if (reflectionIndex + 1 < scenes.length) showScene(reflectionIndex + 1, 0);
          else startSceneCycle(cycleIndex + 1);
        }
        function showScene(index, attempts) {
          if (generation !== photoTowGeneration || !host.isConnected) return;
          reflectionIndex = index % scenes.length;
          attempts = Number(attempts) || 0;
          var scene = scenes[reflectionIndex];
          var nextScene = scenes[reflectionIndex + 1];
          var current = queued || Promise.all(scene.photos.map(preloadPhoto));
          var nextReady = nextScene ? Promise.all(nextScene.photos.map(preloadPhoto)) : null;
          queued = nextReady;
          current.then(function (loaded) {
            if (generation !== photoTowGeneration || !host.isConnected) return;
            if (loaded.some(function (ok) { return !ok; })) {
              if (attempts + 1 < scenes.length) showScene((reflectionIndex + 1) % scenes.length, attempts + 1);
              else photoTowHost = null;
              return;
            }
            var track = buildTowTrack(host, scene, loaded);
            if (reducedMotion) { track.dataset.phase = 'rest'; return; }
            animatePhotoTow(track, 'enter', generation).then(function (entered) {
              if (!entered || generation !== photoTowGeneration) return;
              track.dataset.phase = 'rest';
              schedulePhotoTow(function () {
                // Keep the current photo on screen until the next scene is decoded.
                // This avoids a blank pond when a large portrait is still loading.
                function leaveCurrentScene() {
                  if (generation !== photoTowGeneration || !track.isConnected) return;
                  animatePhotoTow(track, 'exit', generation).then(function (exited) {
                    if (!exited || generation !== photoTowGeneration) return;
                    detachTow();
                    track.remove();
                    advanceScene();
                  });
                }
                if (nextReady) nextReady.then(leaveCurrentScene);
                else leaveCurrentScene();
              }, photoTowDuration('hold'), generation);
            });
          });
        }
        showScene(0);
      }).catch(function () { /* A missing gallery image leaves the pond and page usable. */ });
    }
    startSceneCycle(0);
  }

  function rotationControlElements() {
    return {
      dialog: document.getElementById('lyRotationDialog'),
      form: document.getElementById('lyRotationForm'),
      speed: document.getElementById('lyRotationSpeed'),
      enter: document.getElementById('lyRotationEnter'),
      hold: document.getElementById('lyRotationHold'),
      exit: document.getElementById('lyRotationExit'),
      speedOutput: document.getElementById('lyRotationSpeedOutput'),
      enterOutput: document.getElementById('lyRotationEnterOutput'),
      holdOutput: document.getElementById('lyRotationHoldOutput'),
      exitOutput: document.getElementById('lyRotationExitOutput'),
      summary: document.getElementById('lyRotationSummary'),
    };
  }
  function syncRotationControls(config) {
    var controls = rotationControlElements();
    if (!controls.form) return;
    config = normalizePhotoTowConfig(config);
    controls.speed.value = String(config.speed);
    controls.enter.value = String(config.enter);
    controls.hold.value = String(config.hold);
    controls.exit.value = String(config.exit);
    controls.speedOutput.textContent = config.speed.toFixed(1) + '×';
    controls.enterOutput.textContent = config.enter.toFixed(1) + ' 秒';
    controls.holdOutput.textContent = config.hold.toFixed(1) + ' 秒';
    controls.exitOutput.textContent = config.exit.toFixed(1) + ' 秒';
    controls.summary.textContent = '实际入场 ' + (config.enter / config.speed).toFixed(1) + ' 秒 · 停留 ' + (config.hold / config.speed).toFixed(1) + ' 秒 · 出场 ' + (config.exit / config.speed).toFixed(1) + ' 秒';
  }
  function readRotationControls() {
    var controls = rotationControlElements();
    return normalizePhotoTowConfig({ speed: controls.speed.value, enter: controls.enter.value, hold: controls.hold.value, exit: controls.exit.value });
  }
  function applyRotationControls() {
    photoTowConfig = readRotationControls();
    savePhotoTowConfig();
    var controls = rotationControlElements();
    syncRotationControls(photoTowConfig);
    if (controls.dialog && controls.dialog.open) controls.dialog.close();
    if (state.data) {
      if (state.route === 'home') homeGallery.start(state.data);
      else startReflectionCarousel(state.data);
      toast('照片轮换已更新');
    }
  }
  function bindRotationControls() {
    var controls = rotationControlElements();
    var trigger = document.getElementById('lyRotationTrigger');
    var close = document.getElementById('lyRotationClose');
    var reset = document.getElementById('lyRotationReset');
    var apply = document.getElementById('lyRotationApply');
    if (!controls.dialog || !controls.form || !trigger) return;
    syncRotationControls(photoTowConfig);
    [controls.speed, controls.enter, controls.hold, controls.exit].forEach(function (input) {
      input.addEventListener('input', function () { syncRotationControls(readRotationControls()); });
    });
    trigger.addEventListener('click', function () { syncRotationControls(photoTowConfig); controls.dialog.showModal(); });
    if (close) close.addEventListener('click', function () { controls.dialog.close(); });
    if (reset) reset.addEventListener('click', function () { syncRotationControls(PHOTO_TOW_DEFAULTS); });
    if (apply) apply.addEventListener('click', applyRotationControls);
    controls.form.addEventListener('submit', function (event) { event.preventDefault(); applyRotationControls(); });
    controls.dialog.addEventListener('click', function (event) { if (event.target === controls.dialog) controls.dialog.close(); });
  }

  function setPlayerSong(id, autoplay) {
    var song = songState.songs.find(function (s) { return String(s.id) === String(id); });
    if (!song) return;
    songState.activeId = song.id;
    syncPlayer(autoplay);
  }

  function stepPlayer(delta) {
    if (!songState.songs.length) return;
    var index = songState.songs.findIndex(function (s) { return String(s.id) === String(songState.activeId); });
    if (index < 0) index = 0;
    index = (index + delta + songState.songs.length) % songState.songs.length;
    setPlayerSong(songState.songs[index].id, true);
  }


  // Keep these cards local: the shared homepage shows at most five notices.
  function homeIcon(name) {
    var paths = {
      compass: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16.5 7.5l-3 6-6 3 3-6z',
      waves: 'M2 7q2.5-3 5 0t5 0 5 0 5 0M2 12q2.5-3 5 0t5 0 5 0 5 0M2 17q2.5-3 5 0t5 0 5 0 5 0',
      live: 'M8 8a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
      notice: 'M3 7h5l12-4v16L8 15H3zM8 7v8m-3 0 2 6h4l-2-5',
      clip: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM10 8l6 4-6 4z',
      photo: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM4 17l5-5 3 3 4-5 5 6M9 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z',
      smile: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM9 9v1m6-1v1m-7 4q4 5 8 0',
      letter: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM3 6l9 7 9-7',
      bottle: 'M13 3l8 8m-7-7-3 3-4 1-5 5q-1 1 0 2l7 7q1 1 2 0l5-5 1-4 3-3M6 11l7 7M15 5l3-3 4 4-3 3',
      arrow: 'M4 12h15m-6-6 6 6-6 6'
    };
    return '<svg class="ly-home-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + paths[name] + '"/></svg>';
  }

  function homeHeading(icon, title, extra) {
    return '<div class="ly-home-heading">' + homeIcon(icon) + '<h2>' + title + '</h2>' + (extra || '') + '</div>';
  }

  function renderHomeNotices(star) {
    var notices = Array.isArray(star.notices) ? star.notices : [];
    return '<section class="ly-pool-card ly-notice-card">' +
      homeHeading('notice', '公告 &amp; 请假记录', '<small>' + notices.length + ' 条记录</small>') +
      '<div class="sm-notice-list">' + (notices.map(function (n) {
        var kind = n.kind === '请假' ? ' is-leave' : (n.kind === '活动' ? ' is-act' : '');
        var link = /^(?:https?:\/\/|#|\/(?!\/))/i.test(n.link || '') ?
          '<a class="sm-n-link" href="' + esc(n.link) + '">' + esc(n.link_text || '去看看') + homeIcon('arrow') + '</a>' : '';
        return '<div class="sm-notice-row"><span class="sm-n-kind' + kind + '">' + esc(n.kind || '公告') + '</span>' +
          '<span class="sm-n-date">' + esc(n.date || '最新') + '</span><div class="sm-n-txt">' + esc(n.text) + '</div>' + link + '</div>';
      }).join('') || '<p>暂无最新公告，欢迎随时逛逛切片、画廊与留言墙。</p>') + '</div></section>';
  }

  function renderLiveCard() {
    function liveRow(label, key) {
      return '<div class="ly-live-row"><span>' + label + '</span><b data-live-value="' + key + '"></b></div>';
    }
    return (
      '<aside class="ly-live-card ly-pool-card">' +
        homeHeading('live', '直播现场', '<span class="ly-live-state"></span>') +
        liveRow('直播时长', 'duration') + liveRow('今日弹幕', 'chats') + liveRow('粉丝', 'fans') + liveRow('已收录内容', 'items') +
        liveRow('房间号', 'room') + liveRow('粉丝牌', 'badge') + '</aside>');
  }

  var BOTTLES_PER_PAGE = 12;
  let bottleNo = 0;
  function jar(k) {
    const id = 'b' + ++bottleNo,
      swatches = [
        ['#9cfff7', '#30bdbf', '#197189', '#f07158', '#ffe291'],
        ['#ffe5a8', '#fcac5d', '#a05b59', '#d94749', '#fff3a2'],
        ['#eddafc', '#ba9eda', '#6267a3', '#e68ba7', '#ffde92'],
      ],
      [rim, light, deep, ribbon, shine] = swatches[k] || swatches[0];
    const shape = [
      'M40 28V35C39 41 22 41 20 59L19 75Q18 91 32 93H68Q82 91 81 75L80 59C78 41 61 41 60 35V28Z',
      'M40 28V36Q39 39 33 42A29 29 0 1 0 67 42Q61 39 60 36V28Z',
      'M40 28V36Q40 39 32 42L21 53L23 83L34 93H66L77 83L79 53L68 42Q60 39 60 36V28Z',
    ][k];
    return `<i class="jar jar-${k}" aria-hidden="true"><svg viewBox="0 0 100 102" fill="none" xmlns="http://www.w3.org/2000/svg">
 <defs>
 <linearGradient id="${id}c" x2="0.3" y2="1"><stop stop-color="#ffe2a1"/><stop offset=".6" stop-color="#bf7441"/><stop offset="1" stop-color="#844b36"/></linearGradient>
 <linearGradient id="${id}g" x2=".7" y2="1"><stop stop-color="${rim}"/><stop offset=".38" stop-color="${light}" stop-opacity=".68"/><stop offset="1" stop-color="${deep}" stop-opacity=".9"/></linearGradient>
 <radialGradient id="${id}l"><stop stop-color="#fff9c3" stop-opacity=".96"/><stop offset="1" stop-color="${shine}" stop-opacity="0"/></radialGradient>
 </defs>
 <g stroke-linecap="round" stroke-linejoin="round">
 <path d="M38 10Q50 6 62 10L60 26H40Z" fill="url(#${id}c)" stroke="#603e35" stroke-width="2.6"/>
 <ellipse cx="50" cy="10" rx="12" ry="3.3" fill="#f8c887" stroke="#945135" stroke-width="1.8"/>
 <path d="M44 15l1 5m10-4v2" stroke="#874432" stroke-width="2.1"/>
 <path d="${shape}" fill="url(#${id}g)" stroke="#123954" stroke-width="5"/>
 <path d="${shape}" stroke="${rim}" stroke-width="2.4"/>
 <ellipse cx="49" cy="67" rx="30" ry="29" fill="url(#${id}l)"/>
 <g transform="rotate(18 50 66)" stroke="#a16145" stroke-width="1.4">
 <path d="M38 47q9-5 20-2l4 4v35q-10-4-21 0l-3-2Z" fill="#ffde9e"/>
 <path d="M39 47q13-6 22-1v35q-11-3-19 1V51q-5 0-3-4" fill="#fff1c2"/>
 <path d="M42 51q8-4 19-2m-14 6h9m-9 4h6m-6 13h10m-10 3h5" stroke="#cc965d" stroke-width="1.15"/>
 <path d="M40 65q10-3 22 0M51 66l-4 9 4-2 3 3 1-10" stroke="${ribbon}" stroke-width="3"/>
 <circle cx="52" cy="65" r="5.8" fill="#cf5342" stroke="#913b2d"/><path d="M52 61l1.3 2.8L56 65l-2.7 1.2L52 69l-1.3-2.8L48 65l2.7-1.2Z" fill="#ffdc88" stroke="none"/></g>
 <path d="M25 75Q44 89 75 72Q76 92 51 91Q29 91 25 75" fill="${light}" opacity=".58"/>
 <path d="M28 78Q47 86 71 77" stroke="${rim}" stroke-width="2" opacity=".75"/>
 <rect x="34" y="21" width="32" height="9" rx="4.5" fill="${light}" stroke="#214454" stroke-width="2.3"/>
 <path d="M38 24h23" stroke="${rim}" stroke-width="2.9"/>
 <path d="M39 34q12 4 23-1M39 37q12 4 22-1" stroke="#99533a" stroke-width="4"/>
 <path d="M39 34q12 4 23-1M39 37q12 4 22-1" stroke="${shine}" stroke-width="1.8"/>
 <path d="M60 35q12 0 16 14l-7-2-1 4q-2-10-10-13" fill="${ribbon}" stroke="#834039" stroke-width="1.4"/>
 <path d="M60 35Q74 19 78 30Q78 38 60 35ZM60 35Q65 48 71 44Q75 37 60 35Z" fill="${ribbon}" stroke="#863e37" stroke-width="1.5"/>
 <circle cx="60" cy="35" r="3.7" fill="#ffdc88" stroke="#b67137" stroke-width="1.2"/>
 <path d="M32 50q-5 4-5 12" stroke="#f6ffff" stroke-width="4.3"/><path d="M27 68v2M69 82l4-5" stroke="#fcfff1" stroke-width="2.8"/>
 <path d="M72 48q1 9 8 10-7 2-8 10-2-8-8-10 7-2 8-10" fill="#fffee1"/>
 <circle cx="35" cy="73" r="1.8" fill="white"/><circle cx="65" cy="71" r="1.3" fill="#fffad9"/>
 </g></svg></i>`;
  }
  function bottlePosition(index) { var positions = [[11, 18], [30, 11], [50, 19], [70, 12], [86, 26], [17, 47], [38, 43], [60, 42], [82, 52], [12, 73], [36, 72], [65, 71]]; return positions[index % positions.length]; }
  function songUploadForm(){
    return `<form id="lySongForm" class="a-form">
      <label>歌曲标题<input name="title" maxlength="80" required></label>
      <label>演唱者 / 来源<input name="artist" maxlength="60"></label>
      <label>展示日期<input name="date" type="date"></label>
      <label>MP3 音源 · 最大 8 MB<input name="file" type="file" accept="audio/mpeg,.mp3" required></label>
      <button type="submit" class="a-btn a-gold">上传到服务器</button>
      <p role="status">${esc(songState.error)}</p>
    </form>`
  }

  var canManageMemes = false;
  var permissionCheck = 0;
  var deletingMemes = new Set();

  // 只在档案页查看当前管理员可管理的主播。实际删除仍由服务端按词条归属鉴权。
  async function checkMemeAccess() {
    var check = ++permissionCheck;
    canManageMemes = false;
    if (state.route !== 'archive') return;
    syncMemeActions();
    try {
      var response = await fetch('/api/admin/me', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
      if (!response.ok) return;
      var me = await response.json();
      if (check !== permissionCheck || state.route !== 'archive') return;
      canManageMemes = Array.isArray(me.manageable_stars) &&
        me.manageable_stars.some(function (star) { return star.slug === SLUG; });
      syncMemeActions();
    } catch { /* 无法确认权限时保持只读。 */ }
  }

  function syncMemeActions() {
    view.querySelectorAll('.ly-meme-actions').forEach(function (row) { row.remove(); });
    if (!canManageMemes || state.route !== 'archive') return;
    view.querySelectorAll('[data-sm-acc]').forEach(function (entry) {
      var id = Number(entry.dataset.smAcc);
      var body = entry.querySelector('.sm-acc-body');
      if (!body || !Number.isSafeInteger(id) || id <= 0) return;
      var row = document.createElement('div');
      row.className = 'ly-meme-actions';
      row.textContent = '词条 #' + id;
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'ly-mini-btn is-danger';
      button.disabled = deletingMemes.has(id);
      button.textContent = button.disabled ? '删除中…' : '删除词条';
      button.addEventListener('click', function () { deleteMeme(id); });
      row.append(button);
      body.append(row);
    });
  }

  async function deleteMeme(id) {
    if (!canManageMemes || state.route !== 'archive' || deletingMemes.has(id)) return;
    var meme = state.data.memes.find(function (item) { return Number(item.id) === id; });
    if (!meme) { render(); toast('词条列表已更新，请重新查看。'); return; }
    var message = '永久删除词条 #' + id + '「' + meme.term + '」？\n' +
      '整理人：@' + (meme.author_nick || '水友分享') + '\n' + meme.meaning +
      '\n\n仅删除这一条，操作无法撤销。';
    if (!window.confirm(message)) return;
    deletingMemes.add(id);
    syncMemeActions();
    try {
      var response = await fetch('/api/admin/moderate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'meme', id: id, action: 'delete' })
      });
      if (response.status === 401 || response.status === 403) {
        permissionCheck++;
        canManageMemes = false;
        toast(response.status === 401 ? '管理员登录已过期，请重新登录。' : '没有管理该词条的权限。');
        return;
      }
      var result = await response.json();
      if (!response.ok || !result.ok) {
        toast(result.error || '删除失败，请稍后重试。');
        return;
      }
      state.data.memes = state.data.memes.filter(function (item) { return Number(item.id) !== id; });
      if (Number(ui.openMemeId) === id) ui.openMemeId = 0;
      if (!state.data.memes.some(function (item) { return item.category === ui.memeCat; })) ui.memeCat = 'all';
      if (state.route === 'archive') render();
      toast('已删除词条 #' + id + '「' + meme.term + '」');
    } catch {
      toast('未能确认删除结果，请刷新后核对。');
    } finally {
      deletingMemes.delete(id);
      syncMemeActions();
    }
  }

  function renderArchive(d, modules) {
    // 平台分区不代表主播定位。只调整本页档案，不改接口数据或水友投稿。
    var star = { ...d.star };
    var cs2 = /CS\s*2/i;
    if (cs2.test(star.role)) star.role = '牛牛传媒主播';
    if (cs2.test(star.bio)) star.bio = '欢迎来到鲤鱼炫的蓝色鱼塘。这里收录了直播切片、写真和水友们的漂流瓶留言。';
    if (Array.isArray(star.persona)) {
      star.persona = star.persona.map(function (card) {
        if (!cs2.test([card.title, card.desc, card.quote].join(' '))) return card;
        return {
          title: '直播间日常',
          desc: '来直播间和鲤鱼炫聊聊天，错过的精彩片段可以在「水下切片」里找到。',
          quote: cs2.test(card.quote) ? '' : card.quote
        };
      });
    }
    if (Array.isArray(star.milestones)) {
      star.milestones = star.milestones.map(function (item) {
        if (!cs2.test(item.desc)) return item;
        return { ...item, desc: item.desc.replace(/，开启\s*CS\s*2\s*直播之旅/i, '').replace(/CS\s*2\s*/gi, '') };
      });
    }
    // 公共通行证会给空分区填上默认游戏名，需连同「主玩分区」整行移除。
    var template = document.createElement('template');
    template.innerHTML = modules.renderArchivePage({ ...d, star: star }, ui);
    template.content.querySelectorAll('a[href="#/submit"]').forEach(function (link) {
      link.href = submitUrl('meme', ui.memeCat === 'all' ? null : ui.memeCat);
    });
    template.content.querySelectorAll('.sm-pass-row').forEach(function (row) {
      if (row.querySelector('span')?.textContent === '主玩分区') row.remove();
    });
    return { html:template.innerHTML, star };
  }

  // 这三份二创在接口中归为壁纸。按文件名识别，兼容相对路径和预览域名。
  var fanartFiles = new Set([
    'mxu5p1g3-934daa1d62d0.jpg',
    'mxtt0fo9-04fea0d04c2c.jpg',
    'mxtfm05y-2b9002d5dd2f.jpg'
  ]);

  // 旧投稿的方向可能是接口默认值。新投稿有对应的分类标签，优先尊重投稿人的选择。
  var photoDirections = new Map();
  var galleryFrame = 0;
  function checkPhotoDirections(photos) {
    photos.forEach(function (photo) {
      var url = photo.image_url;
      if (photoDirections.has(url)) return;
      if (['desktop', 'mobile'].includes(photo.aspect) && photo.tags === galleryLabels[photo.aspect]) {
        photoDirections.set(url, photo.aspect);
        return;
      }
      photoDirections.set(url, null);
      var img = new Image();
      function finish(direction) {
        photoDirections.set(url, direction);
        if (galleryFrame || state.route !== 'gallery') return;
        galleryFrame = requestAnimationFrame(function () {
          galleryFrame = 0;
          if (state.route === 'gallery') render();
        });
      }
      img.onload = function () { finish(img.naturalHeight > img.naturalWidth ? 'mobile' : 'desktop'); };
      img.onerror = function () { finish(photo.aspect === 'mobile' ? 'mobile' : 'desktop'); };
      img.src = photo.thumb_url || photo.preview_url || url;
    });
  }

  function submitUrl(kind, selection) {
    var params = new URLSearchParams({ kind: kind });
    if (selection != null) params.set(kind === 'meme' ? 'category' : 'tab', selection);
    return '#/submit?' + params;
  }

  function populateMemeCategories(form, memes) {
    var select = form.querySelector('select');
    var custom = form.querySelector('.ly-new-category');
    var categories = new Set(memes.map(function (m) { return m.category; }).filter(Boolean));
    select.replaceChildren();
    categories.forEach(function (name) { select.add(new Option(name, name)); });
    select.add(new Option('自定义分类', ''));
    if (custom.value || ui.submitCategory === '' || categories.has(ui.submitCategory)) {
      select.value = custom.value ? '' : ui.submitCategory;
    }
    select.dispatchEvent(new Event('change'));
  }

  function bindMemeForm(form, memes) {
    var custom = form.elements.category;
    var select = document.createElement('select');
    select.className = 'sm-sel';
    custom.before(select);
    custom.value = custom.defaultValue = '';
    custom.placeholder = '填写新分类，最多 20 个字';
    custom.setAttribute('aria-label', '自定义分类名称');
    custom.classList.add('ly-new-category');
    select.addEventListener('change', function () {
      var isCustom = !select.value;
      select.name = isCustom ? '' : 'category';
      custom.name = isCustom ? 'category' : '';
      custom.hidden = custom.disabled = !isCustom;
      custom.required = isCustom;
      if (state.realLoaded) {
        ui.submitCategory = select.value;
        history.replaceState(history.state, '', submitUrl('meme', select.value));
      }
    });
    custom.addEventListener('input', function () {
      var name = custom.value.trim();
      custom.setCustomValidity(!name ? '请填写分类名称' : name === 'all' || name === '全部' ? '请使用具体的分类名称' : '');
    });
    populateMemeCategories(form, memes);
  }

  function bindGalleryForm(form) {
    var select = form.elements.kind;
    var sticker = ui.submitKind === 'sticker';
    form.elements.title.placeholder = sticker ? '给这张表情包起个名字' : '给这幅作品起个名字';
    if (sticker) {
      select.replaceChildren(new Option(galleryLabels.stickers, 'sticker', true, true));
      select.disabled = true;
      // 禁用的选择框不会进入 FormData，显式保留接口需要的作品类型。
      form.addEventListener('formdata', function (event) {
        event.formData.set('kind', 'sticker');
      });
      return;
    }
    var file = form.elements.file;
    var hint = document.createElement('small');
    hint.className = 'ly-submit-hint';
    hint.setAttribute('role', 'status');
    select.after(hint);
    select.replaceChildren();
    ['desktop', 'mobile', 'fanart'].forEach(function (tab) {
      select.add(new Option(galleryLabels[tab], tab));
    });
    select.value = ui.submitTab;
    function isPhoto() { return ['desktop', 'mobile'].includes(select.value); }
    function sync() {
      ui.submitTab = select.value;
      hint.textContent = isPhoto() ? '选择图片后自动识别横竖屏，也可以手动调整。' : '';
      history.replaceState(history.state, '', submitUrl('gallery', select.value));
    }
    var detection = 0;
    select.addEventListener('change', function () {
      detection++;
      file.setCustomValidity('');
      sync();
    });
    file.addEventListener('change', async function () {
      var id = ++detection;
      var image = file.files[0];
      file.setCustomValidity('');
      if (!isPhoto() || !image || image.size > 8 * 1024 * 1024) return;
      var bitmap;
      try {
        file.setCustomValidity('正在识别图片方向，请稍候');
        bitmap = await createImageBitmap(image);
        if (id !== detection || !form.isConnected) return;
        select.value = bitmap.height > bitmap.width ? 'mobile' : 'desktop';
        sync();
        hint.textContent = '已识别为' + galleryLabels[select.value] + '，可手动调整。';
      } catch {
        if (id === detection) hint.textContent = '无法识别图片方向，请手动选择类别。';
      } finally {
        if (bitmap) bitmap.close();
        if (id === detection) file.setCustomValidity('');
      }
    });
    // 横屏和竖屏共用 wallpaper 类型，方向单独提交。
    form.addEventListener('formdata', function (event) {
      if (!isPhoto()) return;
      event.formData.set('kind', 'wallpaper');
      event.formData.set('aspect', select.value);
      event.formData.set('tags', galleryLabels[select.value]);
    });
    sync();
  }

  function bindClipForm(form) {
    var url = form.elements.url;
    var hint = document.createElement('small');
    hint.className = 'ly-submit-hint';
    hint.setAttribute('role', 'status');
    url.after(hint);
    url.addEventListener('input', function () {
      var host = '';
      try { host = new URL(url.value).hostname; } catch { /* 输入中的地址可能不完整。 */ }
      var platform = /(^|\.)(bilibili\.com|b23\.tv)$/.test(host) ? 'B站'
        : /(^|\.)(douyin\.com|iesdouyin\.com)$/.test(host) ? '抖音'
        : /(^|\.)huya\.com$/.test(host) ? '虎牙'
        : /(^|\.)(xiaohongshu\.com|xhslink\.com)$/.test(host) ? '小红书' : '其他平台';
      hint.textContent = host ? '识别平台 · ' + platform : '';
    });
    url.parentElement.insertAdjacentHTML('afterend',
      '<div class="sm-field"><label>视频时长（选填）</label>' +
      '<input class="sm-inp" name="duration" maxlength="16" placeholder="例如 03:25 或 1:02:30" ' +
      'pattern="([0-9]+:)?[0-5]?[0-9]:[0-5][0-9]" title="请填写分:秒或时:分:秒"></div>');
  }

  function bindSubmission(d) {
    var form = view.querySelector('#smSubmitForm');
    if (ui.submitKind === 'meme') bindMemeForm(form, d.memes);
    else if (ui.submitKind === 'clip') bindClipForm(form);
    else bindGalleryForm(form);
    form.querySelectorAll('.sm-field').forEach(function (field, i) {
      var control = field.querySelector('input, select, textarea');
      control.id = 'lySubmitField' + i;
      field.querySelector('label').htmlFor = control.id;
    });
  }

  // Route-local UI state. Only the shared member and admin APIs determine privileges.
  const qA = (s, p = view) => p.querySelector(s),
    allA = (s, p = view) => [...p.querySelectorAll(s)];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const a = {
    top: {},
    query: '',
    platform: 'all',
    order: 'default',
    rank: 0,
    paused: still.matches,
    gal: {},
    wall: 0,
    opened: new Set(),
    words: '',
    nick: '',
    letter: '',
    drafts: {},
    timers: []
  };
  const aDate = (t) =>
    t
      ? new Date(t)
          .toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
          .replaceAll('/', '.')
      : '';
  const aAuthor = (s, v) =>
    `@${esc(s || '水友')}${+v === 1 ? '<span class="a-verified" title="已认证虎牙"> ✓ 已认证</span>' : ''}`;
  function safeLink(value) {
    const url = String(value || '').trim();
    return /^(?:#|\/(?![\/\\])|https?:\/\/)/i.test(url) && !/[\x00-\x1f\\]/.test(url) ? url : '#';
  }
  const aURL = (value) => esc(safeLink(value));
  const outside = 'target="_blank" rel="noopener noreferrer"';
  const aBtn = (label, attrs = '', type = '') =>
    `<button type="button" class="a-btn ${type}" ${attrs}>${label}</button>`;
  const aLink = (label, href, type = '', attrs = '') =>
    `<a class="a-btn ${type}" href="${aURL(href)}" ${attrs}>${label}</a>`;
  const aJump = (text, id, type = '') => aBtn(text, `data-jump="${id}"`, type);
  const aHeading = (title, right = '', info = '') =>
    `<div class="a-heading"><h2>${title}</h2>${info ? `<small>${info}</small>` : ''}<div class="a-row">${right}</div></div>`;
  const aSearch = (id, hint, val) =>
    `<label class="a-search"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input id="${id}" type="search" value="${esc(val)}" placeholder="${hint}" aria-label="${hint}"></label>`;
  function aGo(id, instant = false) {
    const el = document.getElementById(id);
    if (!el) return;
    const h = document.getElementById('lyTopbar').offsetHeight;
    if (!el.matches('button,a,input')) el.tabIndex = -1;
    el.focus({ preventScroll: true });
    scrollBy({
      top: el.getBoundingClientRect().top - h - 18,
      behavior: still.matches || instant ? 'instant' : 'smooth'
    });
  }
  function aBreak(i, len, id, what, step = 24) {
    if (!i || i % step || i >= len) return '';
    return (
      '<div class="a-break"><span>' +
      i +
      ' / ' +
      len +
      '</span>' +
      aJump(what + ' ↑', id, 'a-plain') +
      aBtn('回到顶部 ↑', 'data-top', 'a-plain') +
      '</div>'
    );
  }
  function aCleanup() {
    a.timers.splice(0).forEach((fn) => fn());
    if (lightboxDialog.open) lightboxDialog.close();
  }
  function aRemember() {
    if (!state.route) return;
    a.top[state.route] = window.scrollY;
    if (state.route === 'clips') {
      const y = document.getElementById('lyTopbar').offsetHeight;
      const match = allA('#catalog .a-clip').find((el) => {
        const r = el.getBoundingClientRect();
        return r.bottom > y && r.top <= y + 110;
      });
      a.readingClip = match?.id || null;
    }
    if (state.route === 'submit') aSaveForm();
  }
  function aResume() {
    if (location.hash.startsWith('#/memes')) return aGo('dict', true);
    if (state.route === 'clips' && a.top.clips) {
      const match = document.getElementById(a.readingClip);
      if (match && Math.abs(match.getBoundingClientRect().top + scrollY - a.top.clips) > innerHeight)
        return aGo(match.id, true);
      scrollTo(0, a.top.clips);
    }
  }
  function aPage(d, M) {
    const defs = {
      archive: ['鱼塘档案', '01', 'PROFILE', '直播间梗百科', 'dict', '高光里程碑', 'milestones', aProfile],
      clips: ['水下切片', '02', 'CLIPS', `全部 ${d.clips.length} 条`, 'library', '捞一段', 'lucky', aClips],
      gallery: ['倒影图库', '03', 'GALLERY', '浏览整组', 'photos', '投递作品', 'give', aGallery],
      wall: ['漂流瓶', '04', 'LETTERS', readOnly ? '读示例信件' : '读来信', 'letters', '写一封', 'writing', aWall],
      'song-admin': ['每日一曲', '05', 'MUSIC', '查看曲单', 'songs', '曲库管理', 'demo', aMusic],
      submit: ['投放投稿', '06', 'SUBMIT', '填写内容', 'details', '核对预览', 'review', aSubmit]
    };
    const [title, num, en, jump, id, action, anchor, make] = defs[state.route];
    document.title = `${title} · 鲤鱼炫的蓝色鱼塘`;
    const head = state.route === 'clips' ? aSearch('findClip', '搜片名、简介、作者或标签', a.query) : '';
    return `<div class="a-page" data-route-page="${state.route}">
         <header class="a-mast">
          <div class="a-ink"><div class="a-over"><i></i>${num}　/　${en}</div><h1>${title}</h1>
          <button type="button" class="ly-sky-trigger a-sky" aria-haspopup="dialog" aria-controls="lyWeather" aria-label="鱼塘天气"><b>鱼塘天气</b>　⌄</button></div>
          <div class="ly-photo-tow" data-photo-tow-layer aria-live="off"></div>
          <div class="a-nav">${head}<div class="a-row">${aJump(jump + ' ↓', id, 'a-gold')}${anchor === 'lucky' ? aBtn(action, 'data-lucky') : anchor === 'give' ? aLink(action + ' ↗', aGalSubmit()) : aJump(action, anchor)}</div></div>
         </header>
         ${make(d, M)}
         <div class="a-tail">${aLink('返回池面', '#/home', 'a-plain')}${aBtn('回到顶部 ↑', 'data-top')}</div>
         <button class="a-back" type="button" aria-label="回到顶部" data-top hidden>↑</button>
      </div>`;
  }
  function aMount(d, M) {
    const page = qA('.a-page'),
      back = qA('.a-back');
    view.setAttribute('aria-live', 'off');
    let scroll = () => (back.hidden = scrollY < innerHeight * 0.8);
    addEventListener('scroll', scroll, { passive: true });
    scroll();
    a.timers.push(() => {
      removeEventListener('scroll', scroll);
      view.setAttribute('aria-live', 'polite');
    });
    page.addEventListener('click', (e) => {
      const t = e.target.closest('button,a');
      if (!t) return;
      if (t.hasAttribute('data-top')) {
        window.scrollTo({ top: 0, behavior: still.matches ? 'instant' : 'smooth' });
        qA('h1').tabIndex = -1;
        qA('h1').focus({ preventScroll: true });
      }
      if (t.dataset.jump) aGo(t.dataset.jump);
      if (!still.matches && e.detail && !t.closest('.ly-photo-tow')) {
        const ripple = document.createElement('span');
        ripple.className = 'a-wave';
        ripple.style.left = e.clientX + 'px';
        ripple.style.top = e.clientY + 'px';
        document.body.appendChild(ripple);
        setTimeout(() => ripple.remove(), 900);
      }
    });
    const nav = document.querySelector('.ly-nav-link.is-on');
    if (nav) {
      const topAgain = (e) => {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: still.matches ? 'instant' : 'smooth' });
      };
      nav.addEventListener('click', topAgain);
      a.timers.push(() => nav.removeEventListener('click', topAgain));
    }
    const activeTab = panel.contains(nav) ? more : nav;
    if (activeTab)
      activeTab.parentElement.scrollLeft =
        activeTab.offsetLeft - activeTab.parentElement.offsetLeft - activeTab.parentElement.clientWidth * 0.35;
    const act = {
      archive: aBindProfile,
      clips: aBindClips,
      gallery: aBindGallery,
      wall: aBindWall,
      'song-admin': aBindMusic,
      submit: aBindSubmit
    };
    act[state.route](d, M);
  }
  const archiveIcons = {
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    play: '<path d="m8 5 11 7L8 19z" fill="currentColor"/>',
    focus: '<path d="M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6"/>',
  };
  const archiveIcon = (name) =>
    '<svg viewBox="0 0 24 24" class="arch-svg" aria-hidden="true">' + archiveIcons[name] + '</svg>';
  const turns = (prefix, subject) => `
    <button class="arch-turn back" data-${prefix}="-1" aria-label="上一${subject}">${archiveIcon('arrow')}</button>
    <button class="arch-turn" data-${prefix}="1" aria-label="下一${subject}">${archiveIcon('arrow')}</button>`;
  // The API owns milestone text and order. Only match artwork to known events.
  const archiveMilestones = [[134, '加入牛牛传媒'], [121, '电饭煲'], [157, '蓝色鱼塘上线']];
  const archiveHighlights = [
    [550, '满月纪念 · One Month, Not One Last Kiss'],
    [695, '下雪天'],
    [697, '看水友们做的网站'],
    [711, '满月直播，写给粉丝们的信'],
    [699, '下播前的每日一亲'],
    [660, '这个冬天'],
  ];
  function archiveReel(clip, title) {
    if (!clip || !allowedUrl(clip.url) || !allowedUrl(clip.cover_url)) return '';
    let url = clip.url;
    if (clip.platform === 'douyin') {
      const videoId = url.match(/[?&]modal_id=(\d+)(?:&|$)/)?.[1];
      if (videoId) url = 'https://www.douyin.com/video/' + videoId;
    }
    const duration = clip.duration || ({ douyin: '抖音', bilibili: '哔哩哔哩' }[clip.platform] || '');
    return `<a class="reel" href="${esc(url)}" target="_blank" rel="noopener noreferrer" title="${esc(clip.title)}">
        <div class="film"><img src="${esc(safeLink(clip.cover_thumb_url) !== '#' ? clip.cover_thumb_url : clip.cover_url)}" loading="lazy" alt="">
          <span>${archiveIcon('play')}</span><small>${esc(duration)}</small>
        </div><h3>${esc(title)}</h3><p>@${esc(clip.author_nick || '水友分享')}</p></a>`;
  }
  function highlights(d, star) {
    const photos = new Map(d.wallpapers.map(p => [Number(p.id), p]));
    const rows = Array.isArray(star.milestones) ? star.milestones : [];
    const memories = rows.map(event => {
      const ref = archiveMilestones.find(([id, name]) => event.title?.includes(name) ||
        (id === 157 && event.title?.includes('主页上线')));
      const picture = ref && photos.get(ref[0]);
      const image = picture ? safeLink(picture.thumb_url || picture.preview_url || picture.image_url) : '#';
      const photo = image === '#' ? '' : `<button type="button" data-enlarge="${+picture.id}" aria-label="放大写真 ${esc(picture.title)}">
        <img loading="lazy" src="${esc(image)}" alt="${esc(picture.title)}">${archiveIcon('focus')}</button>`;
      return `<article class="memory${photo ? '' : ' no-print'}"><div class="mem-photo">${photo}</div><div class="mem-dot"><b></b></div>
        <div class="mem-text"><div class="mem-index">${esc([event.year,event.date,event.stamp].filter(Boolean).join(' · '))}</div>
        <h3>${esc(event.title)}</h3><p>${esc(event.desc)}</p></div></article>`;
    }).join('');
    const clips = new Map(d.clips.map(c => [Number(c.id), c]));
    const reels = archiveHighlights.map(([id,title]) => archiveReel(clips.get(id),title)).join('');
    return `<section id="milestones" class="a-section">${aHeading('高光里程碑')}
      <div class="timeline"><div class="river"><div></div></div>${memories || '<p>暂无公开里程碑</p>'}</div></section>
      <section id="moments" class="a-section">${aHeading('名场面',aLink('全部切片 ↗','#/clips'))}
      ${reels ? `<div class="reels">${reels}</div><div class="reel-foot"><div class="reel-bar"><i></i></div>${turns('reel','组切片')}</div>` : '<p>暂无公开精选片段</p>'}</section>`;
  }
  function bindHighlights(d) {
    const root = qA('.a-archive'), snap = qA('.reels'), bar = qA('.reel-bar i');
    const river = qA('.river');
    const controller = new AbortController(), opts = {signal:controller.signal};
    let frame = 0;
    root.addEventListener('click', e => {
      const t = e.target.closest('button');
      if (t?.dataset.reel) snap.scrollBy({left: Number(t.dataset.reel) * (snap.firstElementChild.offsetWidth + 16) *
        Math.max(1,Math.floor((snap.clientWidth + 16) / (snap.firstElementChild.offsetWidth + 16))), behavior: still.matches ? 'instant' : 'smooth'});
      if (t?.dataset.enlarge) openLightbox(d.wallpapers.find(p => +p.id === +t.dataset.enlarge));
    }, opts);
    function updateFilm() {
      if (!bar) return;
      const limit = snap.scrollWidth - snap.clientWidth;
      bar.parentElement.hidden = limit <= 1;
      for (const b of root.querySelectorAll('[data-reel]')) b.hidden = limit <= 1;
      root.querySelector('[data-reel="-1"]').disabled = snap.scrollLeft < 2;
      root.querySelector('[data-reel="1"]').disabled = snap.scrollLeft >= limit - 2;
      bar.style.width = (100 * (snap.clientWidth + snap.scrollLeft)) / snap.scrollWidth + '%';
    }
    snap?.addEventListener('scroll', updateFilm, opts);
    function check() {
      frame = 0;
      if (!root.isConnected) return;
      const r = river.getBoundingClientRect();
      river.firstElementChild.style.transform =
        'scaleY(' + Math.max(0, Math.min(1, (innerHeight * 0.64 - r.top) / Math.max(1,r.height))) + ')';
      for (const m of root.querySelectorAll('.memory:not(.arrived)'))
        if (m.getBoundingClientRect().top < innerHeight * 0.91) m.classList.add('arrived');
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    window.addEventListener('scroll', schedule, { ...opts, passive: true });
    function resize() { schedule(); updateFilm(); }
    window.addEventListener('resize', resize, opts);
    resize();
    a.timers.push(() => { controller.abort(); cancelAnimationFrame(frame); });
  }
  function aProfile(d, M) {
    const root = document.createElement('div');
    const {html, star} = renderArchive(d, M);
    root.innerHTML = html;
    const bio = qA('.sm-pass-body p', root)?.textContent || star.bio || '',
      role = qA('.sm-pass-sub', root)?.textContent || star.role || '';
    const letter = d.clips.find((c) => c.title?.includes('满月直播写给粉丝们的信'));
    const dictionary = qA('.sm-lex-bar', root).parentElement;
    dictionary.id = 'dict';
    return `<section class="a-profile a-glass">
         <div><div class="a-over">虎牙　${esc(d.star.room_id)}　 / 　${esc(d.star.schedule_text || '晚间常驻开播')}</div>
         <h2>鲤鱼炫</h2><b>${esc(role)}</b><p>${esc(bio)}</p>
         <div class="a-row">${aBtn('认识电饭煲', 'id="badge" aria-expanded="false"', 'a-gold')}${letter ? aLink('满月来信 ↗', letter.url, '', outside) : ''}${aLink('去直播间 ↗', d.star.huya_url, '', outside)}${aLink('留一句话', '#/wall', 'a-plain')}</div>
         <p id="badgeNote" hidden>「电饭煲」是鲤鱼炫的粉丝牌。在鱼塘里看到这个名字，就知道遇见同好啦。</p></div>
         <div class="a-portrait" role="img" aria-label="鲤鱼炫侧影"></div></section>
         <div class="a-section ly-inner-content a-archive">${aHeading('直播间日常')}${qA('.sm-persona-grid', root)?.outerHTML || ''}
         ${highlights(d, star)}
         ${dictionary.outerHTML}</div>`;
  }
  function aBindProfile(d) {
    bindHighlights(d);

    qA('#badge').onclick = (e) => {
      const p = qA('#badgeNote');
      p.hidden = !p.hidden;
      e.currentTarget.setAttribute('aria-expanded', String(!p.hidden));
    };
    qA('#smMemeSearch').setAttribute('aria-label', '搜索直播间梗百科');
    if (location.hash.startsWith('#/memes') && !ui.memeQ) requestAnimationFrame(() => aGo('dict', true));
  }

  let libraryCache = null;
  function currentLibrary(d) {
    if (!libraryCache || performance.now() - libraryCache.at >= 60000) return null;
    return libraryCache.key === d.clips.map((c) => c.id).join(',') ? libraryCache.rows : null;
  }

  // Each visit owns its requests. Keep the last usable list until every page agrees.
  const aPlatforms = { all: '全部', bilibili: 'B 站', douyin: '抖音', huya: '虎牙', local: '站内直放' };
  const directA = (c) => safeLink(c.url) !== '#' && /\.(mp4|webm)(?:\?|$)/i.test(c.url);
  const platformA = (c) => (directA(c) ? 'local' : c.platform);
  const sourceA = (c) => (Object.hasOwn(aPlatforms, platformA(c)) ? aPlatforms[platformA(c)] : '外部视频');
  const playsA = (c) => (c.play_count > 0 ? Number(c.play_count).toLocaleString('zh-CN') + ' 次播放' : '播放量暂缺');
  function aPicture(c, hero = false) {
    return `<div class="a-cover${c.cover_url ? '' : ' a-missing'}">${c.cover_url ? `<img loading="${hero ? 'eager' : 'lazy'}" decoding="async" src="${aURL(c.cover_url)}" alt="${esc(c.title)}">` : '<span>鲤鱼炫<br><small>暂缺封面</small></span>'}
      ${hero ? '<span class="a-play" aria-hidden="true"></span>' : `<span class="a-platform">${sourceA(c)}</span>`}
      ${c.duration ? `<span class="a-duration">${esc(c.duration)}</span>` : ''}</div>`;
  }
  function aClipCard(c, i) {
    const front = directA(c),
      tag = front ? 'article' : 'a';
    return `<${tag} class="a-clip" id="clip-${+c.id}" data-clip="${+c.id}" ${front ? '' : `href="${aURL(c.url)}" ${outside}`}>
       ${front ? `<video controls playsinline preload="none" poster="${aURL(c.cover_url || '')}" src="${aURL(c.url)}"></video>` : aPicture(c)}
       <div class="a-clipText"><div class="a-info"><small>${String(i + 1).padStart(3, '0')}　${aDate(c.pub_ts || c.created_at)}</small><b>${playsA(c)}</b></div>
       <h3>${esc(c.title)}</h3><p>${esc(c.description?.trim() || '原片未提供简介')}</p>
       <div class="a-info"><span>${aAuthor(c.author_nick, c.member_verified)}</span>${front ? `<a href="${aURL(c.url)}" download>下载视频</a>` : `<span>看原片 ↗</span>`}</div></div></${tag}>`;
  }
  function aClips(d) {
    return `<div id="clipStatus" role="status" class="a-row"></div><section class="a-theater a-glass" aria-label="高播放量推荐">
     <div id="feature" aria-live="off"></div>
     <div class="a-controls">${aBtn('‹', 'data-shift="-1" aria-label="上一条推荐"', 'a-round')}<span id="featureNo"></span>${aBtn('›', 'data-shift="1" aria-label="下一条推荐"', 'a-round')}${aBtn(a.paused ? '自动轮播' : '暂停轮播', 'id="pauseReel"', 'a-plain')}</div></section>
     <section class="a-section" id="library">
      ${aHeading('全部切片', aLink('＋ 分享切片', '#/submit?kind=clip'), '<span id="result" role="status"></span>')}
      <div class="a-tools"><div id="platforms" class="a-row"></div>
      <div class="a-row"><select id="sortClips" aria-label="切片排序"><option value="default">默认顺序</option><option value="new">最近发布</option><option value="views">播放量从高到低</option><option value="old">最早发布</option></select>
      ${aBtn('清空筛选', 'data-reset', 'a-plain')}</div></div>
      <div class="a-row a-index" id="skipList"></div><div id="catalog" class="a-catalog"></div>
      <div id="clipEnd" class="a-end"></div></section>`;
  }
  function aBindClips(d) {
    const search = qA('#findClip'),
      sort = qA('#sortClips'),
      theater = qA('.a-theater'),
      list = qA('#catalog');
    let current = [],
      shown = [],
      hover = false,
      visible = true,
      complete = readOnly || !!currentLibrary(d);
    let rows = currentLibrary(d) || d.clips;
    const popularity = (x, y) => (y.play_count || 0) - (x.play_count || 0),
      age = (c) => c.pub_ts || c.created_at;
    function feature(delta = 0) {
      theater.hidden = !shown.length;
      if (!shown.length) return;
      a.rank = (a.rank + delta + shown.length) % shown.length;
      let c = shown[a.rank],
        source = sourceA(c);
      qA('#feature').innerHTML = `<a href="${aURL(c.url)}" ${outside} class="a-feature">${aPicture(c, true)}
         <div class="a-featureText"><div class="a-over"><i></i>${c.play_count ? '高播放推荐' : '切片推荐'}　/　${source}</div>
         <h2>${esc(c.title)}</h2><div class="a-row a-feet"><strong>${playsA(c)}</strong><span>${aAuthor(c.author_nick, c.member_verified)}</span><b>去${source}看 ↗</b></div></div></a>`;
      qA('#featureNo').textContent =
        String(a.rank + 1).padStart(2, '0') + ' / ' + String(shown.length).padStart(2, '0');
      qA('.a-controls').hidden = shown.length < 2;
    }
    function filter(reset = false) {
      a.query = search.value;
      a.order = sort.value;
      const terms = a.query.toLowerCase().trim().split(/\s+/);
      const hits = rows.filter((c) => {
        const text = [c.title, c.description, c.author_nick, c.bvid, c.tags].join(' ').toLowerCase();
        return terms.every((t) => text.includes(t));
      });
      const matches = (k) => hits.filter((c) => k === 'all' || platformA(c) === k);
      current = matches(a.platform);
      if (a.order !== 'default')
        current.sort(
          a.order === 'views'
            ? popularity
            : a.order === 'new'
              ? (x, y) => age(y) - age(x)
              : (x, y) => age(x) - age(y)
        );
      if (reset) a.rank = 0;
      shown = current
        .filter((c) => !directA(c))
        .sort(popularity)
        .slice(0, 5);
      feature();
      qA('#platforms').innerHTML = Object.entries(aPlatforms)
        .map(([k, label]) =>
          aBtn(
            `${label} <small>${matches(k).length}</small>`,
            `data-plat="${k}" aria-pressed="${a.platform === k}"`,
            'a-tab'
          )
        )
        .join('');
      qA('#result').textContent =
        `${a.query.trim() ? `「${a.query.trim()}」 · ` : ''}${current.length} / ${rows.length} 条`;
      qA('[data-jump="library"]').textContent =
        (a.platform === 'all' && !a.query ? (complete ? '全部' : '已载入') : '找到') + ` ${current.length} 条 ↓`;
      qA('#skipList').innerHTML =
        current.length > 40
          ? '<span>快速定位</span>' +
            current
              .map((c, i) =>
                i % 40 === 0
                  ? aJump(`${i + 1} – ${Math.min(i + 40, current.length)}`, 'clip-' + c.id, 'a-plain')
                  : ''
              )
              .join('') +
            aJump(complete ? '最后一条 ↓' : '已载入末条 ↓', 'clip-' + current.at(-1).id, 'a-plain')
          : '';
      const existing = new Map(allA('video', list).map((node) => [node.parentElement.id, node.parentElement]));
      const template = document.createElement('template');
      template.innerHTML = current
        .map((c, i) => aBreak(i, current.length, 'library', '平台与排序') + aClipCard(c, i))
        .join('');
      for (const video of template.content.querySelectorAll('video')) {
        const previous = existing.get(video.parentElement.id)?.querySelector('video');
        if (previous && previous.src === video.src) video.replaceWith(previous);
      }
      list.replaceChildren(template.content);
      qA('#clipEnd').innerHTML = current.length
        ? `已列出 ${current.length} 条${complete && current.length === rows.length ? ' · 已到片单末尾' : ''}　${aJump('回到片单 ↑', 'library')}`
        : `没有找到匹配的切片。　${aBtn('查看全部', 'data-reset', 'a-gold')}`;
      qA('[data-lucky]').disabled = !current.length;
    }
    const pause = qA('#pauseReel');
    sort.value = a.order;
    filter();
    if (!complete) {
      const controller = new AbortController();
      a.timers.push(() => controller.abort());
      const status = qA('#clipStatus');
      const retry = async () => {
        status.textContent = '正在核对完整片单…';
        try {
          const unique = new Map();
          let total;
          for (let page = 1; page <= 200; page++) {
            const res = await fetch('/api/cosmos/clips?star=liyuxuan&sort=latest&limit=48&page=' + page,
              {signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])});
            if (!res.ok) throw Error();
            const data = await res.json();
            total ??= data.total;
            if (!Number.isSafeInteger(total) || data.total !== total || data.page !== page || !Array.isArray(data.items) || data.items.length > 48) throw Error();
            for (const item of data.items) {
              if (item.star_slug !== SLUG || !item.id || unique.has(String(item.id))) throw Error();
              unique.set(String(item.id), item);
            }
            if (!data.has_more) break;
            if (unique.size >= total || !data.items.length) throw Error();
          }
          if (unique.size !== total || controller.signal.aborted) throw Error();
          const joined = new Map(d.clips.map(c => [String(c.id),c]));
          for (const [id,c] of unique) if (!joined.has(id)) joined.set(id,c);
          rows = [...joined.values()];
          libraryCache = {rows, key:d.clips.map(c=>c.id).join(','), at:performance.now()};
          complete = true;
          status.textContent = '';
          filter();
        } catch {
          if (controller.signal.aborted) return;
          status.innerHTML = '片单未加载完整，已保留现有切片。' + aBtn('重试');
          status.querySelector('button').onclick = retry;
        }
      };
      retry();
    }
    search.oninput = () => filter(true);
    search.onkeydown = (e) => {
      if (e.key === 'Enter') aGo('library');
    };
    sort.onchange = () => filter(true);
    qA('.a-page').addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      const v = t.dataset;
      if (v.shift) feature(+v.shift);
      if (t === pause) {
        a.paused = !a.paused;
        t.textContent = a.paused ? '自动轮播' : '暂停轮播';
      }
      if (v.plat) {
        a.platform = v.plat;
        filter(true);
        qA(`[data-plat="${v.plat}"]`).focus({ preventScroll: true });
        aGo('library', true);
      }
      if ('reset' in v) {
        search.value = '';
        sort.value = 'default';
        a.platform = 'all';
        filter(true);
        aGo('library', true);
      }
      if ('lucky' in v && current.length) {
        const id = 'clip-' + current[Math.floor(Math.random() * current.length)].id;
        aGo(id, true);
        qA('#' + id).classList.add('a-caught');
        setTimeout(() => document.getElementById(id)?.classList.remove('a-caught'), 2600);
      }
    });
    theater.onpointerenter = (e) => (hover = e.pointerType === 'mouse');
    theater.onpointerleave = () => (hover = false);
    const io = new IntersectionObserver(([r]) => (visible = r.isIntersecting));
    io.observe(theater);
    const timer = setInterval(() => {
      if (
        !a.paused &&
        visible &&
        !hover &&
        !document.hidden &&
        !qA('#feature').matches(':focus-within') &&
        shown.length > 1
      )
        feature(1);
    }, 7000);
    a.timers.push(() => {
      clearInterval(timer);
      io.disconnect();
    });
  }

  function aAlbums(d) {
    const groups = { desktop: [], mobile: [], fanart: [...d.fanart], stickers: d.stickers };
    const photos = [];
    for (const photo of d.wallpapers) {
      const file = String(photo.image_url || '')
        .split(/[?#]/)[0]
        .split('/')
        .pop();
      if (fanartFiles.has(file)) groups.fanart.push(photo);
      else photos.push(photo);
    }
    if (state.route === 'gallery') checkPhotoDirections(photos);
    for (const photo of photos) {
      const tag = photoDirections.get(photo.image_url) || photo.aspect;
      groups[tag === 'mobile' ? 'mobile' : 'desktop'].push(photo);
    }
    return groups;
  }
  function aGalSubmit() {
    return ui.galFilter === 'stickers' ? submitUrl('sticker') : submitUrl('gallery', ui.galFilter || 'desktop');
  }
  function aPicActions(x) {
    return (
      aBtn('看原图', `data-sm-lb="${+x.id}"`, 'a-plain') +
      (x.kind === 'sticker' || ui.galFilter === 'stickers'
        ? aBtn('复制', `data-copy-sticker="${+x.id}"`, 'a-plain')
        : '') +
      aLink(
        x.kind === 'sticker' || ui.galFilter === 'stickers' ? '保存 ↓' : '下载 ↓',
        x.image_url,
        'a-plain',
        `${outside} download="${esc(x.title)}" data-sm-dl="${+x.id}"`
      ) +
      (/^https?:/.test(x.source_url) ? aLink('来源 ↗', x.source_url, 'a-plain', outside) : '')
    );
  }
  function aGallery(d) {
    const groups = aAlbums(d),
      tab = ui.galFilter || Object.keys(groups).find((k) => groups[k].length) || 'desktop',
      album = groups[tab];
    if (state.realLoaded) ui.galFilter = tab;
    return `<div class="a-row a-tabs">${Object.entries(groups)
      .map(([k, arr]) =>
        aLink(
          `${galleryLabels[k]} <small>${arr.length}</small>`,
          '#/gallery?tab=' + k,
          'a-tab',
          `aria-current="${k === tab ? 'page' : 'false'}"`
        )
      )
      .join('')}</div>
     <section class="a-stage" id="stage" aria-label="组图预览">
       <div id="aPrint"></div>
       <div class="a-caption"><div class="a-row">${aBtn('‹', 'data-slide="-1" aria-label="上一张"', 'a-round')}<span id="aIndex"></span>${aBtn('›', 'data-slide="1" aria-label="下一张"', 'a-round')}</div>
         <div id="aLabel"></div><div class="a-strip" aria-label="同组缩略图"></div>
       </div>
     </section>
     <section class="a-section" id="photos">${aHeading(galleryLabels[tab], aLink('＋ 投递' + galleryLabels[tab], aGalSubmit()), `${album.length} 张`)}
     <div class="a-album a-${tab}">${album
       .map(
         (x, i) =>
           aBreak(i, album.length, 'stage', '回到大图', 12) +
           `<article class="a-tile">
      <button type="button" data-sm-lb="${+x.id}" aria-label="查看原图 ${esc(x.title)}"><img src="${aURL(x.thumb_url || x.preview_url || x.image_url)}" loading="lazy" decoding="async" alt="${esc(x.title)}"></button>
      <div><h3>${esc(x.title)}</h3><small>${aAuthor(x.author_nick, x.member_verified)} · ${fmtInt(x.downloads)} 次下载</small>
      <div class="a-row">${aPicActions(x)}${aBtn('投到水面 ↑', `data-project="${i}"`, 'a-plain')}</div></div></article>`
       )
       .join('')}</div></section>`;
  }
  function aBindGallery(d) {
    const tab = ui.galFilter || 'desktop',
      album = aAlbums(d)[tab],
      stage = qA('#stage');
    if (!album.length) {
      stage.innerHTML = '<p>暂时没有' + galleryLabels[tab] + '，欢迎投递作品。</p>';
      return;
    }
    let i = a.gal[tab] || 0;
    function show(index) {
      i = (index + album.length) % album.length;
      a.gal[tab] = i;
      const x = album[i],
        src =
          x.kind === 'sticker' || ui.galFilter === 'stickers'
            ? x.image_url
            : x.preview_url || x.thumb_url || x.image_url;
      qA('#aPrint').innerHTML =
        `<button type="button" class="a-print" data-sm-lb="${+x.id}" aria-label="查看原图 ${esc(x.title)}"><img alt="${esc(x.title)}" src="${aURL(src)}"></button>
         <button type="button" class="a-mirror" id="mirror" aria-label="轻触倒影，让水面泛起涟漪"><img src="${aURL(src)}" alt=""></button>`;
      qA('#aLabel').innerHTML =
        `<h2>${esc(x.title)}</h2><p>${aAuthor(x.author_nick, x.member_verified)}　${aDate(x.created_at)}</p><div class="a-row">${aPicActions(x)}</div>`;
      qA('#aIndex').textContent = i + 1 + ' / ' + album.length;
      const offset = Math.min(Math.max(0, i - 2), Math.max(0, album.length - 5));
      qA('.a-strip').innerHTML = album
        .slice(offset, offset + 5)
        .map(
          (p, j) =>
            `<button type="button" data-thumb="${offset + j}" aria-label="${esc(p.title)}" aria-pressed="${offset + j === i}"><img src="${aURL(p.thumb_url || p.preview_url || p.image_url)}" alt=""></button>`
        )
        .join('');
      qA('#mirror').onclick = (e) => {
        if (!still.matches)
          e.currentTarget.animate(
            [{ filter: 'blur(1px)' }, { filter: 'blur(5px)', transform: 'scaleX(1.08)' }, { filter: 'blur(1px)' }],
            950
          );
      };
    }
    show(i);
    qA('.a-page').addEventListener('click', async (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      const v = t.dataset;
      if (v.slide) show(i + Number(v.slide));
      if ('thumb' in v) {
        show(+v.thumb);
        qA(`[data-thumb="${v.thumb}"]`).focus({ preventScroll: true });
      }
      if ('project' in v) {
        show(+v.project);
        aGo('stage');
      }
      if (v.copySticker) {
        try {
          const img = new Image();
          img.src = safeLink(d.stickers.find((x) => x.id === +v.copySticker).image_url);
          await img.decode();
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          canvas.getContext('2d').drawImage(img, 0, 0);
          const png = await new Promise((res) => canvas.toBlob(res));
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
          toast('已复制静态图片，动图请使用「保存」');
        } catch {
          toast('浏览器未允许复制，请使用「保存」');
        }
      }
    });
    stage.onkeydown = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        show(i + (e.key === 'ArrowLeft' ? -1 : 1));
      }
    };
  }

  function aWall(d) {
    return `<section class="a-bay"><div><div class="a-bottles" aria-label="选择漂流瓶"></div>
       <div class="a-row a-pages">${aBtn('上一批', 'data-batch="-1"')}<span id="poolNo"></span>${aBtn('下一批', 'data-batch="1"')}${aBtn('换一批', 'data-batch="random"', 'a-plain')}</div></div>
       <div class="a-post" id="reading"><div id="envelope" aria-live="polite"></div>
       <div class="a-row">${aBtn('再捞一封', 'id="fishLetter"', 'a-gold')}${aJump('写一封 ↓', 'writing')}</div></div></section>
       <section class="a-section a-glass a-write" id="writing">
         <div><div class="a-over">寄给鲤鱼炫</div><h2>留一封信</h2><p>今天想把哪句话留在鱼塘？</p><small>${readOnly ? '信件均为示例，仅可预览草稿，不会发送或同步点赞。' : '装瓶前可以预览，发出后按站内规则审核。'}</small></div>
         <form id="smWallForm" class="a-form">
          <label>昵称<input required maxlength="24" name="nick" value="${esc(a.nick)}" placeholder="如何称呼你？"></label>
          <label>信的内容<textarea required minlength="2" maxlength="240" name="content" rows="4" placeholder="写下想说的话…">${esc(a.letter)}</textarea></label>
          <div class="a-row"><small id="chars"></small><button class="a-btn a-gold" type="button" id="previewLetter">预览装瓶</button><button class="a-btn" type="submit">发出漂流瓶</button></div>
          <div id="draftLetter" hidden></div>
         </form></section>
       <section class="a-section" id="letters">${aHeading(readOnly ? '示例来信' : '鱼塘来信', aSearch('findNote', '搜索昵称或正文', a.words), '<span id="noteCount" role="status"></span>')}
        <div id="letterGrid"></div><div class="a-end" id="noteEnd"></div></section>`;
  }
  function aBindWall(d) {
    const arr = d.notes,
      total = Math.max(1, Math.ceil(arr.length / BOTTLES_PER_PAGE)),
      form = qA('#smWallForm'),
      find = qA('#findNote');
    const byId = (id) => arr.find((x) => x.id === id);
    a.wall = Math.min(a.wall, total - 1);
    qA('[data-batch="random"]').disabled = total < 2;
    qA('#fishLetter').disabled = !arr.length;
    const like = (n) =>
      aBtn(
        '♥ ' + fmtInt(n.likes),
        `${readOnly ? 'disabled data-heart' : 'data-sm-like'}="${+n.id}" aria-pressed="${!!n.liked}" aria-label="喜欢这封信" ${n.liked ? 'disabled' : ''}`,
        'a-heart'
      );
    const name = (n) => aAuthor(n.nick, n.member_verified);
    function pool() {
      const start = a.wall * BOTTLES_PER_PAGE;
      qA('.a-bottles').innerHTML = arr
        .slice(start, start + BOTTLES_PER_PAGE)
        .map((n, i) => {
          const [x, y] = bottlePosition(i),
            picked = ui.selectedNoteId === n.id;
          return `<button type="button" aria-pressed="${picked}" data-letter="${+n.id}" class="ly-drift-bottle${picked ? ' is-selected' : ''}" style="--x:${x}%;--y:${y + 2}%;--phase:-${i * 1370}ms" aria-label="读 ${esc(n.nick)} 的信"><span class="ly-bottle-float">${jar(i % 3)}</span><span class="ly-bottle-nick">${a.opened.has(n.id) ? '✓ ' : ''}${esc(n.nick)}</span></button>`;
        })
        .join('');
      qA('#poolNo').textContent = a.wall + 1 + ' / ' + total;
      qA('[data-batch="-1"]').disabled = a.wall === 0;
      qA('[data-batch="1"]').disabled = a.wall === total - 1;
    }
    function read(n, go = false) {
      ui.selectedNoteId = n?.id || 0;
      if (n) {
        a.opened.add(n.id);
        a.wall = Math.floor(arr.indexOf(n) / BOTTLES_PER_PAGE);
        qA('#envelope').innerHTML =
          `<div class="a-info"><span>漂流瓶 #${+n.id}　·　${aDate(n.created_at)}</span>${aBtn('×', 'id="shutLetter" aria-label="收起信件"', 'a-round')}</div>
          <h3>${name(n)}</h3><p>${esc(n.content)}</p><div class="a-row">${like(n)}${n.pinned ? '<small>置顶</small>' : ''}</div>`;
        if (go) aGo('reading');
      } else
        qA('#envelope').innerHTML =
          '<div class="a-over">水面来信</div><h2>点一只漂流瓶</h2><p>看看谁在这里留了言。读过的瓶子会留下一个小勾。</p>';
      pool();
    }
    function letters() {
      a.words = find.value;
      const hits = arr.filter((n) =>
        (n.nick + ' ' + n.content).toLowerCase().includes(a.words.toLowerCase().trim())
      );
      qA('#noteCount').textContent = hits.length + ' / ' + arr.length + ' 封';
      qA('#letterGrid').innerHTML = hits
        .map(
          (n, i) =>
            aBreak(i, hits.length, 'letters', '搜索来信') +
            `<article class="a-note"><div class="a-info"><b>${name(n)}</b>${n.pinned ? '<strong>置顶</strong>' : ''}</div><p>${esc(n.content)}</p>
        <div class="a-row"><small>${aDate(n.created_at)}</small>${aBtn('找这只瓶 ↑', `data-locate="${+n.id}"`, 'a-plain')}${like(n)}</div></article>`
        )
        .join('');
      qA('#noteEnd').innerHTML = hits.length
        ? `共 ${hits.length} 封信　${aJump('回到水面 ↑', 'reading')}`
        : `没有匹配的信　${aBtn('清空搜索', 'id="resetLetters"')}`;
    }
    read(byId(ui.selectedNoteId) || arr[a.wall * BOTTLES_PER_PAGE]);
    letters();
    find.oninput = letters;
    qA('.a-page').addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      const v = t.dataset;
      if (v.batch) {
        a.wall =
          v.batch === 'random' ? (a.wall + 1 + Math.floor(Math.random() * (total - 1))) % total : a.wall + +v.batch;
        read(null);
      }
      if (v.letter || v.locate) read(byId(+(v.letter || v.locate)), !!v.locate || innerWidth <= 910);
      if (t.id === 'shutLetter') read(null);
      if (t.id === 'fishLetter')
        read(
          arr[
            (arr.findIndex((n) => n.id === ui.selectedNoteId) + 1 + Math.floor(Math.random() * (arr.length - 1))) %
              arr.length
          ]
        );
      if (t.id === 'resetLetters') {
        find.value = '';
        letters();
        find.focus();
      }
    });
    function save() {
      a.nick = form.elements.nick.value;
      a.letter = form.elements.content.value;
      qA('#chars').textContent = a.letter.length + ' / 240';
      qA('#draftLetter').hidden = true;
    }
    form.oninput = save;
    form.addEventListener('reset', () => { a.nick = a.letter = ''; form.elements.nick.defaultValue = form.elements.content.defaultValue = ''; queueMicrotask(save); });
    save();
    qA('#previewLetter').onclick = () => {
      if (!form.reportValidity()) return;
      if (!a.letter.trim() || !a.nick.trim()) return toast('请填写昵称和正文');
      const draft = qA('#draftLetter');
      draft.hidden = false;
      draft.innerHTML = `<small>瓶中草稿 · 仅自己可见</small><h3>@${esc(a.nick)}</h3><p>${esc(a.letter)}</p>`;
      aGo('draftLetter');
    };
  }

  function aMusic(d) {
    return `<section class="a-studio">
       <div class="a-record"><div class="a-vinyl"><i></i></div></div>
       <div class="a-listen"><div class="a-over">今日选曲</div><h2 id="nowSong"></h2><p id="artist"></p>
       <div id="listening"><input type="range" min="0" max="1000" value="0" id="progress" aria-label="播放进度"><small id="duration"></small>
       <div class="a-row">${aBtn('上一首', 'data-song-prev')}${aBtn('播放', 'data-song-toggle id="listen"', 'a-gold')}${aBtn('下一首', 'data-song-next')}</div></div>
       <div class="a-row" id="noAudio">${aJump('本地试听', 'demo', 'a-gold')}${aLink('去看切片 →', '#/clips')}</div>
       </div>
      </section>
      <section class="a-section" id="songs">${aHeading('鱼塘曲单', '', '<span id="songCount"></span>')}<div id="tracks"></div></section>
      <section class="a-section a-glass a-write" id="demo">
        <div><div class="a-over">每日一曲管理</div><h2>上传到鱼塘曲库</h2>
        <p>仅总站长可上传、设为今日或删除歌曲。请只选择原创、无版权或已获授权的音频。</p>
        ${readOnly ? '<small>预览不连接后台，无法上传、修改或删除歌曲。</small>' : ''}
        <p>本地试听只在当前设备播放，文件不会自动上传。</p>
        <label class="a-btn">选一首本地 MP3<input id="sampleSong" type="file" accept=".mp3,audio/mpeg" hidden></label>
        <audio id="sampleAudio" controls preload="none" hidden></audio></div>
        ${songUploadForm()}</section>
      <div id="relatedSongs">${relatedSongs(d)}</div>`;
  }
  function relatedSongs(d) {
    const songs = d.clips.filter((c) => c.title?.includes('唱歌'));
    if (!songs.length) return '';
    return `<section class="a-section">${aHeading('聊到唱歌的片段', aLink('全部切片 →', '#/clips'))}<div class="a-catalog">${songs.map(aClipCard).join('')}</div></section>`;
  }
  function refreshMusicClips(d) {
    qA('#relatedSongs').innerHTML = relatedSongs(d);
  }
  function aBindMusic() {
    const seek = qA('#progress');
    function status() {
      const s = activeSong();
      qA('#nowSong').textContent = s ? s.title : '今天还没有选曲';
      qA('#artist').textContent = s
        ? [s.artist, s.date].filter(Boolean).join('　·　')
        : songState.error || '鱼塘曲库暂时为空。你可以先听本机的歌，或下滑看看唱歌相关切片。';
      qA('#listening').hidden = !s;
      qA('#noAudio').hidden = !!s;
      qA('#listen').textContent = audioEl.paused ? '播放' : '暂停';
      allA('[data-song-select]').forEach((t) =>
        t.setAttribute('aria-pressed', String(t.dataset.songSelect === String(s?.id)))
      );
      time();
    }
    function time() {
      const fmt = (n) => Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0'),
        end = audioEl.duration || 0;
      seek.disabled = !end;
      seek.value = end ? (audioEl.currentTime / end) * 1000 : 0;
      qA('#duration').textContent = fmt(audioEl.currentTime) + ' / ' + fmt(end);
    }
    function tracks() {
      qA('#songCount').textContent = songState.songs.length
        ? `公开曲库 ${songState.songs.length} 首`
        : '公开曲库 0 首';
      qA('#tracks').innerHTML =
        songState.songs
          .map(
            (s) =>
              `<div class="a-track a-info"><div><h3>${esc(s.title)}</h3><small>${esc(s.artist || '鲤鱼炫鱼塘曲单')}　${esc(s.date)}</small></div><div class="a-row">${aBtn('播放', `data-song-select="${esc(s.id)}"`)}${aBtn(String(songState.serverActiveId) === String(s.id) ? '今日曲目' : '设为今日', `data-song-set="${esc(s.id)}"`)}${aBtn('删除', `data-song-delete="${esc(s.id)}"`, 'a-plain')}</div></div>`
          )
          .join('') ||
        `<div class="a-track a-info"><span>曲单还空着，可以先在本地试听。</span>${aJump('加入试听 ↓', 'demo', 'a-plain')}</div>`;
      status();
    }
    tracks();
    qA('#songs').addEventListener('songsloaded', tracks);
    function on(node, ev, fn) {
      node.addEventListener(ev, fn);
      a.timers.push(() => node.removeEventListener(ev, fn));
    }
    for (const ev of ['play', 'playing', 'pause', 'loadedmetadata', 'emptied']) on(audioEl, ev, status);
    on(audioEl, 'timeupdate', time);
    on(audioEl, 'error', () => toast('此文件未能播放，请检查 MP3 格式。'));
    on(document, 'click', (e) => {
      if (e.target.closest('[data-song-select],[data-song-prev],[data-song-next],[data-song-toggle]')) status();
    });
    seek.oninput = () => {
      if (audioEl.duration) audioEl.currentTime = (audioEl.duration * seek.value) / 1000;
    };

    const sample = qA('#sampleAudio');
    let sampleURL;
    qA('#sampleSong').onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (!/\.mp3$/i.test(file.name) || file.size > 8 * 1024 ** 2) return toast('请选择 8 MB 内的 MP3');
      if (sampleURL) URL.revokeObjectURL(sampleURL);
      sampleURL = URL.createObjectURL(file);
      sample.src = sampleURL;
      sample.hidden = false;
    };
    sample.onplay = () => audioEl.pause();
    on(audioEl, 'play', () => sample.pause());
    a.timers.push(() => {
      sample.pause();
      if (sampleURL) URL.revokeObjectURL(sampleURL);
    });
  }

  const aTypes = {
    clip: ['切片', '视频外链与封面', '水下切片'],
    gallery: ['图像', '壁纸、写真与二创', '倒影图库'],
    sticker: ['表情包', '静态图或 GIF', '倒影图库 · 表情包'],
    meme: ['直播间梗', '释义、出处与例句', '鱼塘档案 · 梗百科']
  };
  function aSaveForm() {
    const f = qA('#smSubmitForm');
    if (!f) return;
    const vals = Object.fromEntries(new FormData(f));
    if (f.elements.file) vals.file = f.elements.file.files[0] || null;
    if (f.dataset.smKind === 'meme') vals.custom = qA('.ly-new-category').value;
    a.drafts[f.dataset.smKind] = vals;
  }
  function aSubmit(d, M) {
    const tmp = document.createElement('div');
    tmp.innerHTML = M.renderSubmitPage(d, ui);
    const f = qA('form', tmp);
    f.firstElementChild.remove();
    f.lastElementChild.remove();
    f.className = 'a-form';
    f.insertAdjacentHTML(
      'beforeend',
      '<div class="a-row"><button id="smSubmitBtn" type="submit" class="a-btn a-gold">确认投稿</button><span id="check" role="status"></span></div>'
    );
    const kind = ui.submitKind;
    const examples = aExamples(kind, d);
    return `<section class="a-choice">${aHeading('选一份礼物', '', '01 / 选择投稿类型')}
      <div class="a-types">${Object.entries(aTypes)
        .map(
          (
            [key, [title, desc]],
            i
          ) => `<a href="${esc(submitUrl(key, key === 'gallery' ? a.drafts[key]?.aspect || a.drafts[key]?.kind : null))}" aria-current="${key === kind ? 'page' : 'false'}">
      <svg viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${['<rect x="3" y="6" width="26" height="20" rx="4"/><path d="M13 11v10l8-5z"/>', '<rect x="3" y="4" width="26" height="24" rx="4"/><circle cx="11" cy="11" r="2.5"/><path d="m4 23 7-5 4 3 7-8 7 8"/>', '<path d="M28 17V8q0-4-4-4H8Q4 4 4 8v16q0 4 4 4h9zM17 28v-7q0-4 4-4h7M10 11v1m8-1v1m-8 4q2 3 5 1"/>', '<path d="M4 8q0-4 4-4h16q4 0 4 4v12q0 4-4 4H14l-7 5v-5q-3 0-3-4zM10 12h12m-12 5h7"/>'][i]}</svg>
      <h3>${title}</h3><small>${desc}</small></a>`
        )
        .join('')}</div></section>
      <section class="a-section a-making" id="details">
      <div class="a-glass a-manuscript"><div class="a-over">02 / 填写内容</div><h2>${aTypes[kind][0]}投稿</h2>${f.outerHTML}</div>
      <div class="a-review" id="review"><div class="a-over">03 / 核对预览</div><h2 id="destination"></h2>
      <article id="mock"></article><div class="a-row">${aJump('返回修改 ↑', 'details', 'a-plain')}<span id="toPage"></span></div>
      <p>${readOnly ? '本页只供试填，不会上传文件或公开内容。预览不会提交。' : '请核对内容，确认投稿后按站内规则审核。'}切换类型保留草稿，刷新后清空。</p></div></section>
      <section class="a-section a-infoBox">${aHeading('投递前再看一眼')}<div class="a-row"><span>只投稿有权分享的内容。</span><span>检查署名和出处，避免留下私人信息。</span><span>外链需能直接打开对应原片。</span></div></section>${examples}`;
  }
  function aBindSubmit(d) {
    const kind = ui.submitKind,
      draft = a.drafts[kind],
      form = qA('#smSubmitForm');
    if (kind === 'meme' && ui.submitCategory == null && draft)
      ui.submitCategory = draft.custom ? '' : draft.category;
    bindSubmission(d);
    const el = form.elements;
    if (kind === 'clip') {
      el.title.placeholder = '例如：鲤鱼炫在满月直播里写给粉丝的信';
      qA('label[for="' + el.url.id + '"]').textContent = '视频外链 *（B 站、抖音、虎牙等，可自动补全 BV 封面）';
    }
    if (draft) {
      for (const key of ['author_nick', 'title', 'url', 'duration', 'term', 'meaning', 'example'])
        if (el[key] && draft[key]) el[key].value = draft[key];
      if (kind === 'meme' && draft.custom && !qA('.ly-new-category').hidden)
        qA('.ly-new-category').value = draft.custom;
      if (draft.file && el.file) {
        const dt = new DataTransfer();
        dt.items.add(draft.file);
        el.file.files = dt.files;
      }
      if (el.url) el.url.dispatchEvent(new Event('input'));
    }
    let last = null,
      preview = '';
    a.timers.push(() => {
      if (preview) URL.revokeObjectURL(preview);
    });
    function update() {
      if (!form.isConnected) return;
      qA('#check').textContent = '';
      const values = Object.fromEntries(new FormData(form)),
        file = el.file?.files[0],
        isImage = kind === 'gallery';
      if (file !== last) {
        if (preview) URL.revokeObjectURL(preview);
        last = file;
        preview = '';
        if (
          file &&
          ['image/webp', 'image/jpeg', 'image/png', 'image/gif'].includes(file.type) &&
          file.size <= (file.type === 'image/gif' ? 3 : 8) * 1024 ** 2
        )
          preview = URL.createObjectURL(file);
      }
      if (el.file && el.file.validationMessage !== '正在识别图片方向，请稍候')
        el.file.setCustomValidity(
          file && !preview ? '请选择 PNG、JPG 或 WebP（最多 8 MB），也可选 GIF（最多 3 MB）。' : ''
        );
      if (el.url)
        el.url.setCustomValidity(
          el.url.value && !/^https?:\/\//i.test(el.url.value) ? '请填写 http 或 https 视频链接' : ''
        );
      const title = values.title || values.term || '等待填写' + (kind === 'meme' ? '梗名' : '标题'),
        tab = el.kind?.value;
      if (isImage && form.dataset.ex !== tab) {
        form.dataset.ex = tab;
        qA('#examples').outerHTML = aExamples(kind, d);
      }
      const dest = isImage ? `倒影图库 · ${galleryLabels[tab]}` : aTypes[kind][2];
      qA('#destination').textContent = dest;
      qA('#mock').innerHTML =
        (kind === 'meme'
          ? `<small>${esc(values.category || '待填写分类')}</small>`
          : preview
            ? `<img src="${preview}" alt="所选投稿图片预览">`
            : `<div class="a-holder">${kind === 'clip' ? '切片封面 · 可选' : '选图后在此预览'}</div>`) +
        `<h3>${esc(title)}</h3>
            ${[values.url, values.duration, values.meaning, values.example]
              .filter(Boolean)
              .map((s) => `<p>${esc(s)}</p>`)
              .join('')}<small>@${esc(values.author_nick || '匿名水友')}</small>`;
      qA('#toPage').innerHTML = aLink(
        '去看展示位置 →',
        kind === 'clip' ? '#/clips' : kind === 'meme' ? '#/memes' : '#/gallery?tab=' + (isImage ? tab : 'stickers'),
        'a-plain'
      );
    }
    form.oninput = update;
    form.onchange = update;
    const obs = new MutationObserver(update);
    if (kind === 'gallery') obs.observe(qA('.ly-submit-hint'), { childList: true });
    a.timers.push(() => obs.disconnect());
    update();
  }

  function aExamples(kind, d) {
    let end = '',
      href = '#/clips';
    if (kind === 'clip') {
      const c = d.clips.slice(0, 3);
      end = `<div class="a-catalog">${c.map(aClipCard).join('')}</div>`;
    } else if (kind === 'meme') {
      href = '#/memes';
      end = `<div class="a-catalog">${d.memes
        .slice(0, 3)
        .map(
          (n) =>
            `<article class="a-note"><small>${esc(n.category)}</small><h3>${esc(n.term)}</h3><p>${esc(n.meaning)}</p><small>${aAuthor(n.author_nick, n.member_verified)}</small></article>`
        )
        .join('')}</div>`;
    } else {
      const tab = kind === 'sticker' ? 'stickers' : ui.submitTab;
      href = '#/gallery?tab=' + tab;
      end = `<div class="a-album a-${tab}">${aAlbums(d)
        [tab].slice(0, tab === 'desktop' || tab === 'fanart' ? 3 : 4)
        .map(
          (x) =>
            `<article class="a-tile"><button type="button" data-sm-lb="${+x.id}"><img loading="lazy" src="${aURL(x.thumb_url || x.preview_url || x.image_url)}" alt="${esc(x.title)}"></button><div><h3>${esc(x.title)}</h3><small>${aAuthor(x.author_nick, x.member_verified)}</small></div></article>`
        )
        .join('')}</div>`;
    }
    return `<section id="examples" class="a-section">${aHeading('看看水友的投稿', aLink('查看更多 →', href))}${end}</section>`;
  }

  const lake = document.getElementById('lake');
  const homeGallery = window.LyHomeGallery({
    state, photoTowDuration, openLightbox, reflectionPhotos, galleryLabels, lightboxDialog
  });
  function render() {
    if (!state.data || !window.NiuniuStarModules || !view) return;
    const d = state.data, M = window.NiuniuStarModules;
    const home = state.route === 'home';
    const carried = !home && photoTowHost?.isConnected ? photoTowHost : null;
    syncNav();
    updateLive(d);
    syncTopbar();
    aCleanup();
    if (!home && lake.isConnected) {
      homeGallery.stop();
      lake.remove();
    }
    if (home && (photoTowHost || photoTowReadyHandler)) stopReflectionCarousel();
    const next = document.createElement('template');
    next.innerHTML = home ? '<section class="ly-page ly-home-page" data-route-page="home"><div data-home-frame></div></section>' : aPage(d, M);
    if (home) {
      next.content.querySelector('[data-home-frame]').replaceWith(lake);
      lake.hidden = false;
    }
    const previous = [...view.children];
    const dest = next.content.querySelector('[data-photo-tow-layer]');
    view.append(next.content);
    if (carried && dest) {
      if (dest.parentNode.moveBefore) dest.parentNode.moveBefore(carried, dest);
      else dest.before(carried);
      dest.remove();
      setPhotoTowPause('focus', false);
      setPhotoTowPause('hover', false);
    }
    previous.forEach(n => n.remove());
    window.LyPondScene?.setMode(home ? 'home' : 'page');
    window.LyCompanion?.render(state.route);
    if (home) {
      syncHomeLiveCard(d);
      homeGallery.start(d);
    } else {
      aMount(d, M);
      if (!carried) startReflectionCarousel(d);
      if (state.route === 'archive' && !readOnly) checkMemeAccess();
    }
    if (readOnly) {
      view.querySelectorAll('form button[type="submit"], #lySongForm input, [data-heart]').forEach(el=>{
        el.disabled=true;
        el.title='只读预览，无法写入';
        if (el.type==='submit')el.textContent='仅正式站可提交';
      });
    }
    const weatherButton = view.querySelector('.ly-sky-trigger');
    if (weatherButton && window.LyWeather) window.LyWeather.bind(weatherButton);
    if (home) document.title = '鲤鱼炫 · 蓝色鱼塘';
    syncPlayer(false);
    if (playerEl) playerEl.classList.add('is-collapsed');
    syncPlayerCollapse();
    syncHomePlayer();
  }
  view.addEventListener(
    'error',
    function (event) {
      const image = event.target;
      if (!(image instanceof HTMLImageElement)) return;
      if (image.closest('.film,.mem-photo')) {
        image.hidden = true;
        return;
      }
      const cover = image.closest('.a-cover');
      if (!cover || (image.src.includes('/api/bili-cover') && Number(image.dataset.retry || 0) < 2)) return;
      cover.classList.add('a-missing');
      const message = document.createElement('span');
      message.textContent = '封面暂不可用';
      image.replaceWith(message);
    },
    true
  );
  function openLightbox(item) {
    if (!lightboxDialog || !item || safeLink(item.image_url) === '#') return;
    if (state.route !== 'home') setPhotoTowPause('dialog', true);
    lbTitle.textContent = item.title || '倒影原图';
    lbBody.innerHTML =
      '<img src="' +
      esc(item.image_url) +
      '" alt="' +
      esc(item.title) +
      '"><div style="margin-top:14px"><a class="ly-btn ly-btn-primary" href="' +
      esc(item.image_url) +
      '" download>下载原图</a></div>';

    const large = lbBody.querySelector('img'),
      save = lbBody.querySelector('a');
    save.target = '_blank';
    save.rel = 'noopener';
    large.onerror = () => {
      large.onerror = null;
      if (item.preview_url) large.src = safeLink(item.preview_url);
      save.insertAdjacentHTML('beforebegin', '<p>原图暂时无法载入，请稍后重试。</p>');
    };
    save.insertAdjacentHTML(
      'afterend',
      ` <a class="ly-btn ly-btn-ghost" target="_blank" rel="noopener" href="${esc(item.image_url)}">新窗口看原图 ↗</a>`
    );

    lightboxDialog.showModal();
  }

  function songApi() { return '/api/cosmos/star/' + encodeURIComponent(SLUG) + '/songs'; }
  function adminSongApi(id, action) { return '/api/admin/star/' + encodeURIComponent(SLUG) + '/songs' + (id ? '/' + encodeURIComponent(id) : '') + (action ? '/' + action : ''); }
  function loadSongs() {
    return fetch(songApi(), { cache: 'no-store' }).then(function (r) {
      return r.json().then(function (body) { if (!r.ok) throw new Error(body.error || '歌曲库读取失败'); return body; });
    }).then(function (body) {
      songState.songs = Array.isArray(body.songs) ? body.songs : [];
      songState.serverActiveId = body.active_id || (songState.songs[0] && songState.songs[0].id) || '';
      songState.activeId = songState.serverActiveId;
      songState.ready = true;
      songState.error = '';
      syncPlayer(false);
      qA('#songs')?.dispatchEvent(new Event('songsloaded'));
      return songState.songs;
    }).catch(function (err) {
      songState.ready = true;
      songState.error = err.message || '歌曲库不可用';
      syncPlayer(false);
      qA('#songs')?.dispatchEvent(new Event('songsloaded'));
      return [];
    });
  }

  function bindSongEvents() {
    if (document._lySongBound) return;
    document._lySongBound = true;
    document.addEventListener('submit', function (e) {
      if (!e.target || e.target.id !== 'lySongForm') return;
      e.preventDefault();
      var form = e.target, fd = new FormData(form), file = fd.get('file');
      if (!file || !file.name || !/\.mp3$/i.test(file.name)) { toast('请选择 MP3 文件'); return; }
      if (file.size > 8 * 1024 * 1024) { toast('MP3 文件不能超过 8MB'); return; }
      var qs = new URLSearchParams({
        title: String(fd.get('title') || '').trim(),
        artist: String(fd.get('artist') || '').trim(),
        date: String(fd.get('date') || '').trim(),
      });
      toast('正在流式上传 MP3 到服务器…');
      fetch(adminSongApi() + '?' + qs.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'audio/mpeg' },
        body: file,
      }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || '歌曲上传失败'); return j; }); }).then(function () { form.reset(); toast('歌曲已上传'); return loadSongs(); }).then(render).catch(function (err) { toast(err.message || '歌曲上传失败'); });
    });
    document.addEventListener('click', function (e) {
      var toggle = e.target.closest('[data-song-toggle]');
      if (toggle && audioEl) { if (audioEl.paused) syncPlayer(true); else audioEl.pause(); return; }
      var prev = e.target.closest('[data-song-prev]'); if (prev) { stepPlayer(-1); return; }
      var next = e.target.closest('[data-song-next]'); if (next) { stepPlayer(1); return; }
      var queue = e.target.closest('[data-song-queue]'); if (queue && playerQueue) { playerQueue.hidden = !playerQueue.hidden; return; }
      var collapse = e.target.closest('[data-player-collapse]'); if (collapse && playerEl) { playerEl.classList.toggle('is-collapsed'); syncPlayerCollapse(); return; }
      var expand = e.target.closest('[data-player-expand]'); if (expand && playerEl) { playerEl.classList.remove('is-collapsed'); syncPlayerCollapse(); return; }
      var select = e.target.closest('[data-song-select]'); if (select) { setPlayerSong(select.getAttribute('data-song-select'), true); if (playerQueue) playerQueue.hidden = true; return; }
      var set = e.target.closest('[data-song-set]');
      if (set) {
        fetch(adminSongApi(set.getAttribute('data-song-set'), 'active'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || '切换失败'); return j; }); }).then(function () { toast('已切换今日歌曲'); return loadSongs(); }).then(render).catch(function (err) { toast(err.message || '切换失败'); });
        return;
      }
      var del = e.target.closest('[data-song-delete]');
      if (del) {
        fetch(adminSongApi(del.getAttribute('data-song-delete')), { method: 'DELETE' }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || '删除失败'); return j; }); }).then(function () { toast('歌曲已删除'); return loadSongs(); }).then(render).catch(function (err) { toast(err.message || '删除失败'); });
      }
    });
    if (audioEl) {
      audioEl.addEventListener('play', function () { document.body.classList.add('ly-song-playing'); });
      audioEl.addEventListener('pause', function () { document.body.classList.remove('ly-song-playing'); });
      audioEl.addEventListener('ended', function () { stepPlayer(1); });
    }
  }

  if (document.getElementById('lbClose')) document.getElementById('lbClose').onclick = function () { lightboxDialog.close(); };
  var thanksDialog = document.getElementById('lyThanks');
  document.getElementById('lyThanksTrigger').addEventListener('click', function () {
    thanksDialog.showModal();
    thanksDialog.querySelector('.ly-thanks-content').scrollTop = 0;
  });
  thanksDialog.querySelector('.ly-thanks-close').addEventListener('click', function () { thanksDialog.close(); });
  thanksDialog.addEventListener('click', function (event) {
    if (event.target === thanksDialog) thanksDialog.close();
  });
  bindRotationControls();
  window.addEventListener('hashchange', function () { if (thanksDialog.open) thanksDialog.close(); });
  function refreshCurrentRoute() {
    if (state.route === 'submit' && qA('#smSubmitForm')) {
      const section = qA('#examples');
      if (section) section.outerHTML = aExamples(ui.submitKind, state.data);
      return;
    }
    render();
  }
  window.NiuniuStarModules.bindInteractions({ root: view, slug: SLUG, getData: function () { return state.data; }, ui: ui, rerender: refreshCurrentRoute, toast: toast, openLightbox: openLightbox });
  bindSongEvents();
  const retryBox = document.getElementById('lyRetry');
  let refreshing = false;
  window.addEventListener('hashchange', () => {
    if (state.data) aRemember();
    if (lightboxDialog.open) lightboxDialog.close();
    state.route = parseRoute();
    render();
    window.scrollTo({top:0,behavior:'instant'});
    if (state.data) aResume();
  });
  window.addEventListener('scroll', syncTopbar, {passive:true});
  state.route = parseRoute();
  // Read-only snapshot from the original six-page preview.
  state.data = normalizeData({"star":{"slug":"liyuxuan","room_id":"25294100","name":"鲤鱼炫【牛牛】","badge_name":"电饭煲","role":"CS2 主播","category":"CS2","tagline":"暖调日杂烟火星 · 温柔治愈的电饭煲生活志","bio":"牛牛传媒户外主播，温柔又有烟火气的日常聊天直播。欢迎各位电饭煲常来逛逛切片、表情包和留言墙。","schedule_text":"晚间不定期开播","tags":["暖调日杂生活志","电饭煲","CS2"],"huya_url":"https://www.huya.com/25294100","live":{},"notices":[{"date":"置顶","kind":"活动","text":"电饭煲开饭啦！欢迎向鲤鱼炫的生活志星球投喂美食美图与名场面切片。","link_text":"去投稿","link":"#/submit"},{"date":"常驻","kind":"公告","text":"晚间不定期开播，临时请假或加播将第一时间更新在这里。","link_text":"去留言","link":"#/wall"}],"persona":[{"title":"CS2 实力担当","desc":"牛牛传媒 CS2 频道核心主播，日常操作与直播间互动节奏感十足。","quote":"「欢迎来到 鲤鱼炫 直播间！」"},{"title":"粉丝牌 · 电饭煲","desc":"弹幕氛围融洽又爱整活，新来的朋友刷几句就能快速融入 电饭煲 大家庭。","quote":"「电饭煲 集合，今天不准提前下班！」"},{"title":"高能节目效果","desc":"无论是逆风翻盘还是欢乐整活，名场面切片和表情包都持续更新在站点里。","quote":"「这波切片素材有了！」"}],"milestones":[{"year":"CHAPTER 01","date":"加入牛牛","title":"加入牛牛传媒","desc":"正式亮相虎牙 25294100 直播间，开启 CS2 直播之旅。","stamp":"ORIGIN"},{"year":"CHAPTER 02","date":"粉丝集结","title":"电饭煲 粉丝牌成长","desc":"直播间弹幕活跃度持续攀升，形成独具特色的黑话与互动文化。","stamp":"GROWING"},{"year":"NOW","date":"主页上线","title":"牛牛宇宙专属主页上线","desc":"实时接入虎牙数据看板，名场面放映室、写真画廊与应援墙正式开放。","stamp":"LIVE NOW"}],"cover_url":"/niuniuweb/stars/liyuxuan/cover.jpg"},"clips":[{"id":548,"title":"【鲤鱼炫满月纪念】因为鲤鱼炫让我们的声音相聚，是我们的小幸运。","platform":"bilibili","url":"https://www.bilibili.com/video/BV1JhScz1EBo","duration":"04:22","tags":"鲤鱼炫,牛牛传媒,苏弟,dank1ng","bvid":"BV1JhScz1EBo","description":"鲤鱼炫直播满月快乐！！！感谢鲤鱼炫让我们相遇！！牛牛传媒会越来越好！！大家都会越来越好！！认识鲤鱼炫认识你们就是我的小幸运！！！ 大家有空多来鱼塘聊天呦","play_count":1319,"author_nick":"派星星_7ove","pub_ts":1797853820000,"created_at":1797853820000,"cover_url":"https://nncm.top/uploads/bili_cache/68e27de6e0b0aab14a98ad242a5b2731b90bfc7e.webp"},{"id":550,"title":"【鲤鱼炫满月纪念】One Month, Not One Last Kiss","platform":"bilibili","url":"https://www.bilibili.com/video/BV1EYSczVEzW","duration":"04:18","tags":"混剪,可爱,鲤鱼炫,牛牛传媒","bvid":"BV1EYSczVEzW","description":"剪了20个小时送给炫姐和所有电饭煲！炫姐直播满月快乐，以后天天开心，电饭煲永远爱你，我们细水长流！","play_count":730,"author_nick":"小落Yuki","pub_ts":1797853267000,"created_at":1797853267000,"cover_url":"https://nncm.top/uploads/bili_cache/fd0452c171c3fbe5e9de3c2cacde3bea9352ba4a.webp"},{"id":551,"title":"【鲤鱼炫满月纪念】万有引力定律表明 任何物体之间都有相互吸引力 包括鲤鱼炫和电饭煲","platform":"bilibili","url":"https://www.bilibili.com/video/BV1fYSczVEFr","duration":"07:39","tags":"鲤鱼炫,苏弟,dank1ng,电饭煲","bvid":"BV1fYSczVEFr","description":"鲤鱼炫直播满月快乐 希望你越来越好","play_count":784,"author_nick":"陆陆Luuuu","pub_ts":1797853220000,"created_at":1797853220000,"cover_url":"https://nncm.top/uploads/bili_cache/5b8336fb92564406d655ee70774365f9477aeb2b.webp"},{"id":727,"title":"圣诞街头大挑战！！！","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1798268849206,"cover_url":"https://nncm.top/uploads/my42ucdw-07045ec6dca5.webp"},{"id":726,"title":"I'm the captain！！！","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1798268834386,"cover_url":"https://nncm.top/uploads/my42u0ya-cd3746fc3852.webp"},{"id":725,"title":"每日一亲","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1798268817582,"cover_url":"https://nncm.top/uploads/my42tnzf-878f11c02cc9.webp"},{"id":724,"title":"《非人类》","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1798208840443,"cover_url":"https://nncm.top/uploads/my3345bu-ec1f4593df82.webp"},{"id":723,"title":"当你是个反派.....","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1798207695694,"cover_url":"https://nncm.top/uploads/my32fm16-9cdafa6b903b.webp"},{"id":722,"title":"这个好东西有点阴了......","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1798201584227,"cover_url":"https://nncm.top/uploads/my2ysmea-1f75ced22dca.webp"},{"id":721,"title":"看完....感觉...要发烧了........","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1798201570278,"cover_url":"https://nncm.top/uploads/my2ysbmn-6500e5529775.webp"},{"id":719,"title":"每日一亲","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1798131679937,"cover_url":"https://nncm.top/uploads/my1t6bwf-3c6338c88d4d.webp"},{"id":718,"title":"《下课铃声》","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1798129329201,"cover_url":"https://nncm.top/uploads/my1rry28-797be18c5958.webp"},{"id":717,"title":"这🐟有点流口水🤤","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1798129310023,"cover_url":"https://nncm.top/uploads/my1rrj9f-e34a3e38d970.webp"},{"id":716,"title":"“真的没有人想要吗”","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1798120388092,"cover_url":"https://nncm.top/uploads/my1mgb22-e3809456f4f7.webp"},{"id":715,"title":"奶炫圣诞树来了","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1798116015341,"cover_url":"https://nncm.top/uploads/my1jul0p-80229682a625.webp"},{"id":714,"title":"直播间“开战”怎么后面有两只大鹅","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1798030031668,"cover_url":"https://nncm.top/uploads/my04nnlb-5329036d4d1d.webp"},{"id":713,"title":"每天下播前的亲亲","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797965639762,"cover_url":"https://nncm.top/uploads/mxz2bihc-4765375baa9b.webp"},{"id":712,"title":"一个小时饺子馅也没买光试吃了谁绷得住","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797951111259,"cover_url":"https://nncm.top/uploads/mxyto47v-bc3ff2a34edb.webp"},{"id":711,"title":"鲤鱼炫满月直播写给粉丝们的信","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797951097873,"cover_url":"https://nncm.top/uploads/mxytntw1-b7faab518494.webp"},{"id":710,"title":"好精致的满月蛋糕！","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797951048799,"cover_url":"https://nncm.top/uploads/mxytms0u-1a43d45b714c.webp"},{"id":709,"title":"鲤鱼炫直播满月看水友做的视频 六段嗦！想看清晰视频可以去隔壁电视关注派星星。（感谢派星星 炫炫炫炫炫宣悬旋制作的视频以及所有参与录制的电饭煲们，也感谢所有的电饭","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797951027113,"cover_url":"https://nncm.top/uploads/mxytmbag-ccde35c01d6d.webp"},{"id":708,"title":"鲤鱼炫直播满月看水友做的视频 五段嗦！水友：小落 想看清晰视频可以去隔壁电视关注小落。（感谢小落制作的视频，也感谢所有的电饭煲们）","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797951004860,"cover_url":"https://nncm.top/uploads/mxytlu4c-d6b9a4e999e2.webp"},{"id":707,"title":"鲤鱼炫直播满月看水友做的视频 四段嗦！想看清晰视频可以去隔壁电视关注陆陆。（感谢陆陆制作的视频以及所有参与录制的电饭煲们，也感谢所有的电饭煲们！）","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797950981493,"cover_url":"https://nncm.top/uploads/mxytlc38-46c731e68d6e.webp"},{"id":706,"title":"鲤鱼炫直播满月读水友的信 三段嗦！水友：Tianskyt","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797950960338,"cover_url":"https://nncm.top/uploads/mxytkvrj-a17f72a7c18b.webp"},{"id":705,"title":"满月宴读水友写的信 二段嗦！水友：陆陆","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797950939806,"cover_url":"https://nncm.top/uploads/mxytkfxa-207e4825bf73.webp"},{"id":704,"title":"鲤鱼炫满月读水友手写信 开始嗦面！水友：爱吃酸菜鱼","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797950894647,"cover_url":"https://nncm.top/uploads/mxytjh2u-349469173f9f.webp"},{"id":703,"title":"水友二创多色奶娃（评论区自取）","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797950873975,"cover_url":"https://nncm.top/uploads/mxytj14m-3534c855d7ed.webp"},{"id":702,"title":"这首歌我真不敢听了","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797950859964,"cover_url":"https://nncm.top/uploads/mxytiqbf-cab136792930.webp"},{"id":701,"title":"小学生式讲解员","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797950843560,"cover_url":"https://nncm.top/uploads/mxytidnr-4b26de3101a7.webp"},{"id":700,"title":"“那一阵风我记了很多年“鲤鱼炫直播间水友投稿的🐢故事","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797950822143,"cover_url":"https://nncm.top/uploads/mxythx4u-63084bbe998b.webp"},{"id":699,"title":"鲤鱼炫下播前每日一亲","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797950792234,"cover_url":"https://nncm.top/uploads/mxytha20-3596122c0b92.webp"},{"id":698,"title":"鲤鱼炫直播看水友们做的网站（超精简版）","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797950777740,"cover_url":"https://nncm.top/uploads/mxytgyvf-7ec4ec451ed0.webp"},{"id":697,"title":"鲤鱼炫直播看水友们做的网站（完整版）","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797950762523,"cover_url":"https://nncm.top/uploads/mxytgn4q-b264a94293dd.webp"},{"id":696,"title":"3 2 分享 听抖音 识别画面 详情 @青椒贰拾 · 2天前 “今朝若是同淋雪,此生也算共白头”","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797950740605,"cover_url":"https://nncm.top/uploads/mxytg67x-252c5eb7422d.webp"},{"id":695,"title":"下雪天....","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797950725299,"cover_url":"https://nncm.top/uploads/mxytfueo-fcfd89fcaaf2.webp"},{"id":694,"title":"下雪天哇哦🤤哇哦🤤","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797950690929,"cover_url":""},{"id":693,"title":"鲤鱼炫三板斧《夜蝶》","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797950133615,"cover_url":"https://nncm.top/uploads/mxyt35v2-cdb3d529d4b0.webp"},{"id":692,"title":"雪花闪光（晚上记得开灯看）","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797950109808,"cover_url":"https://nncm.top/uploads/mxyt2nhr-708ba236bddb.webp"},{"id":691,"title":"鲤鱼炫《我要你》","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797950048992,"cover_url":"https://nncm.top/uploads/mxyt1ckf-e4efe61758fe.webp"},{"id":690,"title":"鲤鱼炫《左手右手》","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797948732937,"cover_url":"https://nncm.top/uploads/mxys953c-d01258cb04dd.webp"},{"id":689,"title":"下播前的每日一亲","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797948674932,"cover_url":"https://nncm.top/uploads/mxys7wc3-daf623642206.webp"},{"id":688,"title":"直播和豆包聊美了【豆包传媒来了】","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797948534736,"cover_url":"https://nncm.top/uploads/mxys4w5l-28278f64036e.webp"},{"id":687,"title":"什么！蛋肯一直想买的理查德米勒鲤鱼炫竟然有！！！！","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797948470126,"cover_url":"https://nncm.top/uploads/mxys3ib0-6aaad6f463d9.webp"},{"id":686,"title":"当我发现明天要上班并且是三个班belike：","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797948449909,"cover_url":"https://nncm.top/uploads/mxys32pg-c44136e8932a.webp"},{"id":685,"title":"震惊！鲤鱼炫和闪闪竟然有同人文！！！！","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797947187923,"cover_url":"https://nncm.top/uploads/mxyrc0y9-5be205bac1b6.webp"},{"id":684,"title":"鲤鱼炫《太聪明》","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797947136229,"cover_url":"https://nncm.top/uploads/mxyrax2b-a9bbb42c6051.webp"},{"id":683,"title":"🐟：这很小学生吗？","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797947110044,"cover_url":"https://nncm.top/uploads/mxyracuu-d32b7adc770b.webp"},{"id":682,"title":"读粉丝的大作文，直接开始二段嗦","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797946259850,"cover_url":"https://nncm.top/uploads/mxyqs4ui-f6a46d5964ed.webp"},{"id":681,"title":"danking：鲤鱼炫你这可以当🏀","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797946239816,"cover_url":"https://nncm.top/uploads/mxyqrpdx-c0395b1e80f3.webp"},{"id":680,"title":"做电饭煲......好没面.....😭😭😭😭😭😭","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797946179212,"cover_url":"https://nncm.top/uploads/mxyqqemg-38968dae5c6e.webp"},{"id":679,"title":"可爱捏","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797944061364,"cover_url":""},{"id":678,"title":"oi小妹妹！","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797944008215,"cover_url":"https://nncm.top/uploads/mxypfvh2-784bcb82f3b0.webp"},{"id":677,"title":"danking：谢谢宝宝~ 文杰：谢谢宝宝houye~","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797943986278,"cover_url":"https://nncm.top/uploads/mxypfejq-fc1c542a06db.webp"},{"id":676,"title":"牛牛传媒招聘2.0","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797943960792,"cover_url":"https://nncm.top/uploads/mxypeuvr-dcf8debc184d.webp"},{"id":675,"title":"《我必赢他好吧》","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797943917230,"cover_url":"https://nncm.top/uploads/mxypdx9p-f06edca7773e.webp"},{"id":674,"title":"直播听《小炫经》公开处刑","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797943898587,"cover_url":"https://nncm.top/uploads/mxypdivu-24480c2c4f18.webp"},{"id":673,"title":"用无限缩放回忆这段时间......","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797943883173,"cover_url":"https://nncm.top/uploads/mxypd6zn-743f34549d74.webp"},{"id":672,"title":"瓦被玩成体感游戏了","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797943863276,"cover_url":"https://nncm.top/uploads/mxypcrmv-9183d57c1ee0.webp"},{"id":669,"title":"这司机给鲤鱼炫吓得都不困了","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797935531079,"cover_url":"https://nncm.top/uploads/mxyke6h2-ae313b154772.webp"},{"id":668,"title":"绝美睡颜。","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797935514050,"cover_url":"https://nncm.top/uploads/mxykdtc2-1b3d987146c9.webp"},{"id":667,"title":"在滴滴车上猛睡觉","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797935478979,"cover_url":"https://nncm.top/uploads/mxykd29v-74daf6b5f97e.webp"},{"id":666,"title":"《默剧2.0》","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797935441725,"cover_url":"https://nncm.top/uploads/mxykc9j0-e1d3a9629263.webp"},{"id":665,"title":"卡哇伊。","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797935424501,"cover_url":"https://nncm.top/uploads/mxykbw8l-c301dcc1d388.webp"},{"id":664,"title":"三板斧《夜蝶》来了","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797935391083,"cover_url":"https://nncm.top/uploads/mxykb6gb-84920e12eb07.webp"},{"id":663,"title":"可爱史迪仔ootd","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797935373841,"cover_url":"https://nncm.top/uploads/mxykat5d-7c218e7a4c7e.webp"},{"id":662,"title":"《大城小爱》","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797935344020,"cover_url":"https://nncm.top/uploads/mxyka64z-ff6007f9b8fb.webp"},{"id":661,"title":"上班前的自我安慰belike：","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797935327048,"cover_url":"https://nncm.top/uploads/mxyk9t1j-0d3a37885754.webp"},{"id":660,"title":"这个冬天...","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797935302790,"cover_url":"https://nncm.top/uploads/mxyk9abq-58ae2a82d092.webp"},{"id":659,"title":"都是铜陵人我原本没想酱味大鸡。","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797935248835,"cover_url":"https://nncm.top/uploads/mxyk84oy-3c3ad56c1f6e.webp"},{"id":658,"title":"“你上班的时候，我变成孤单小狗”","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797934830889,"cover_url":""},{"id":657,"title":"与铜像聊天","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797934788067,"cover_url":"https://nncm.top/uploads/mxyjy95u-f27619e8c912.webp"},{"id":656,"title":"走着走着对视","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797934768879,"cover_url":"https://nncm.top/uploads/mxyjxucu-2b2e9a3443b8.webp"},{"id":655,"title":"鲤鱼炫锅盖直接表演《十二月的奇迹》","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797934749533,"cover_url":"https://nncm.top/uploads/mxyjxffh-2a1eb59b5b98.webp"},{"id":654,"title":"大马路上舌吻的来了","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797934731269,"cover_url":"https://nncm.top/uploads/mxyjx1c3-aa39b3102247.webp"},{"id":653,"title":"上车必有节目唱歌，《身骑白马》","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797932356232,"cover_url":"https://nncm.top/uploads/mxyii4qv-de6dde77f145.webp"},{"id":651,"title":"蛋肯身边.....没有.....正常人","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797932316554,"cover_url":"https://nncm.top/uploads/mxyiha4q-7f280b50247f.webp"},{"id":650,"title":"四分屏美图","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797932294044,"cover_url":"https://nncm.top/uploads/mxyigsrf-bedfb611401d.webp"},{"id":634,"title":"链接在哪里我要买3号链接","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797932278255,"cover_url":"https://nncm.top/uploads/mxyiggku-c1a22905da26.webp"},{"id":633,"title":"当同事在健身belike：","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797932264853,"cover_url":"https://nncm.top/uploads/mxyig68l-4beb0e520ad7.webp"},{"id":632,"title":"《胡闹厨房》做饭堪比做实验","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797932244772,"cover_url":"https://nncm.top/uploads/mxyifqqs-b71f37eb6c18.webp"},{"id":631,"title":"原来真的有外星人","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797932218635,"cover_url":"https://nncm.top/uploads/mxyif6kq-c84f0dec6ef4.webp"},{"id":635,"title":"蛋神看不得这些！danking看鲤鱼炫满月直播落泪，现在就剩小唯没哭过了真的假的？！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1uZUkz5E4c","duration":"05:21","tags":"鲤鱼炫,苏弟,星际战甲陶星系远征,DANK1NG","bvid":"BV1uZUkz5E4c","description":"UP主 冷库冻蛋 分享的 B站精选切片 · 鲤鱼炫 / 苏弟 / 星际战甲陶星系远征","play_count":365,"author_nick":"冷库冻蛋","pub_ts":1797932100000,"created_at":1797932100000,"cover_url":"https://nncm.top/uploads/bili_cache/92bd3f9561636d01705735ac2111a47e7636ad02.webp"},{"id":671,"title":"凯文复活了！吐槽自己在互联网没有隐私看炫姐跨栏！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1bLU6zNEF4","duration":"01:24","tags":"凯文,牛牛传媒团建,鲤鱼炫,乔乔乔大王","bvid":"BV1bLU6zNEF4","description":"UP主 苏伶安 分享的 B站精选切片 · 凯文 / 牛牛传媒团建 / 鲤鱼炫","play_count":484,"author_nick":"苏伶安","pub_ts":1797930591000,"created_at":1797930591000,"cover_url":"https://nncm.top/uploads/bili_cache/11a8c49278962d7a974535fd1402c493bb3c295e.webp"},{"id":636,"title":"【猛虎王】牛牛传媒冬至团建，猛虎王给鲤鱼炫和凯文看自己和牛人的对比图，我提一嘴，相似度很高！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1TJU6zaEFX","duration":"01:43","tags":"直播录像,鲤鱼炫,凯文,牛人","bvid":"BV1TJU6zaEFX","description":"大家多去关注乔乔乔大王！！！ 谢谢乔！！！","play_count":2903,"author_nick":"瓦片君来了","pub_ts":1797929902000,"created_at":1797929902000,"cover_url":"https://nncm.top/uploads/bili_cache/d942eaeaa3877b969176a0f8563a865df548f483.webp"},{"id":637,"title":"【猛虎王】牛牛传媒冬至团建，鲤鱼炫今天打扮得非常好看，但是怎么有个蘑菇力？","platform":"bilibili","url":"https://www.bilibili.com/video/BV1LcU6zyEq9","duration":"01:30","tags":"直播录像,鲤鱼炫,牛人,搞笑","bvid":"BV1LcU6zyEq9","description":"大家多去关注乔乔乔大王！！！ 谢谢乔！！！","play_count":1926,"author_nick":"瓦片君来了","pub_ts":1797928950000,"created_at":1797928950000,"cover_url":"https://nncm.top/uploads/bili_cache/e1a26918b7fece6c0046bca58aa0c118823c6e96.webp"},{"id":638,"title":"鲤鱼炫和猛虎王到凯文家过冬至包饺子都自己带了吃的 怕被猪味饺子毒死","platform":"bilibili","url":"https://www.bilibili.com/video/BV1LAU6zVEPz","duration":"04:27","tags":"鲤鱼炫牛牛传媒,凯文king牛牛传媒,鲤鱼炫,牛牛传媒","bvid":"BV1LAU6zVEPz","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 鲤鱼炫牛牛传媒 / 凯文king牛牛传媒 / 鲤鱼炫","play_count":1596,"author_nick":"无畏契约护苏宝","pub_ts":1797928561000,"created_at":1797928561000,"cover_url":"https://nncm.top/uploads/bili_cache/e3791ac6bfe969ac68858a789ee72596c8eb4006.webp"},{"id":630,"title":"什么！牛牛传媒001要反？","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797926750397,"cover_url":"https://nncm.top/uploads/mxyf5z98-e5aa6b9e5d75.webp"},{"id":629,"title":"买了几件餐具给老板留了一地腐乳汁","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797926733422,"cover_url":"https://nncm.top/uploads/mxyf5m5q-10c4a079fa4f.webp"},{"id":628,"title":"《三傻大闹菜市场》纯白嫖的来了","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797926688717,"cover_url":"https://nncm.top/uploads/mxyf4nnw-990ed6853cc7.webp"},{"id":627,"title":"12月2日牛牛传媒《胡闹厨房》选菜环节","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797926600141,"cover_url":"https://nncm.top/uploads/mxyf2rbg-855b2fff300e.webp"},{"id":626,"title":"蛋神一来......","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797926571375,"cover_url":"https://nncm.top/uploads/mxyf254f-1da976c74d9f.webp"},{"id":625,"title":"“蛋神爱喝咖啡吗”","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797926510433,"cover_url":"https://nncm.top/uploads/mxyf0u3l-8f5f297cd031.webp"},{"id":624,"title":"“豆包这个是不是砂锅呀？”","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797926480727,"cover_url":"https://nncm.top/uploads/mxyf076e-63e76e4deb5a.webp"},{"id":623,"title":"卓别林：“放在100年前成名的或许就是她了”","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797926446248,"cover_url":"https://nncm.top/uploads/mxyezgkn-b9fceb2ed911.webp"},{"id":622,"title":"\"我冬夜的手像滚烫的誓言\"","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797923115850,"cover_url":"https://nncm.top/uploads/mxyd02tm-0119e71005d3.webp"},{"id":621,"title":"目标锁定广场舞一秒融入广场舞","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797923075806,"cover_url":"https://nncm.top/uploads/mxycz7xa-82cb62f774c3.webp"},{"id":620,"title":"封上的路硬走达摩来了","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797923040181,"cover_url":"https://nncm.top/uploads/mxycygfo-fa33d1464fc9.webp"},{"id":619,"title":"《十二月的奇迹》","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797923007985,"cover_url":"https://nncm.top/uploads/mxycxrld-0e5fe57bba6f.webp"},{"id":618,"title":"走了一个半小时绕回家了？《一路向左》来了","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797922976332,"cover_url":"https://nncm.top/uploads/mxycx364-4523c9b3c51c.webp"},{"id":617,"title":"鲤鱼炫户外跳八段锦“开弓”","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797922950232,"cover_url":"https://nncm.top/uploads/mxycwj13-b09ab4138b8a.webp"},{"id":616,"title":"11月29日鲤鱼炫精彩回放 跳了三次至尊战舞","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797922924151,"cover_url":"https://nncm.top/uploads/mxycvywn-1e9048274aaa.webp"},{"id":615,"title":"11月27日鲤鱼炫户外精彩回放（几乎全是唱歌片段） 蛋苏大战疯狂开净化","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797922862283,"cover_url":"https://nncm.top/uploads/mxycun61-3dbfc3aff7a6.webp"},{"id":604,"title":"11月27日鲤鱼炫天禄总部精彩回放","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797878632210,"cover_url":"https://nncm.top/uploads/mxxmin0x-d0b61435aa3e.webp"},{"id":603,"title":"蛋苏大战旁边南宫问雅疯狂净化 纯属剧本请勿当真！！！","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797878600751,"cover_url":""},{"id":602,"title":"“这首歌的频率太快了就像逝去的青春”煲煲太美啦！！！！！","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797878574527,"cover_url":"https://nncm.top/uploads/mxxmheil-fca62acb8dbc.webp"},{"id":601,"title":"要不要亲亲呀","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797878548443,"cover_url":""},{"id":600,"title":"鲤鱼炫复刻DANK1NG名场面 原来真正萝莉音蛋神在这","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797878537564,"cover_url":""},{"id":599,"title":"鲤鱼炫跳法尔孔战舞 能绷住的也只有神人了","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797878513106,"cover_url":""},{"id":598,"title":"一开口直接开净化 牛牛传媒的南宫问炫！！！！歌名：《爱你》","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797878481649,"cover_url":""},{"id":597,"title":"唱得太好听了!!!!!!!!!!!歌名：《达尔文》","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797878440811,"cover_url":""},{"id":585,"title":"满月祝福者担心零零一变化后看鲤鱼炫的人变少，发现低估了炫姐和喜欢她的人的力量.","platform":"bilibili","url":"https://www.bilibili.com/video/BV1S5SAzPEPb","duration":"02:06","tags":"鲤鱼炫,英雄联盟,LOL,搞笑","bvid":"BV1S5SAzPEPb","description":"祝福者提到零零一相关变化，担心看鲤鱼炫、支持她的人会变少，后来发现自己低估了炫姐和真正喜欢她的人的力量。她也劝鲤鱼炫别因数据起落和路人评论否定自己，多休息、照顾身体。","play_count":944,"author_nick":"你似那璀璨星光","pub_ts":1797870385000,"created_at":1797870385000,"cover_url":"https://nncm.top/uploads/bili_cache/b423c1894191ac7380c4bf57f3e790f177b5ae0c.webp"},{"id":586,"title":"鲤鱼炫工作不顺想回成都随便找班上，遇到观众后留下杭州感叹还好没回去.","platform":"bilibili","url":"https://www.bilibili.com/video/BV1h3SAzKEJN","duration":"01:30","tags":"鲤鱼炫,牛牛传媒,娱乐观察局,苏弟","bvid":"BV1h3SAzKEJN","description":"鲤鱼炫回忆加入牛牛传媒前工作不顺，曾和妈妈说想回成都随便找个班上。准备回成都前几个月她遇到了直播间观众，后来决定留在杭州，还说还好我没回成都。","play_count":1449,"author_nick":"你似那璀璨星光","pub_ts":1797869825000,"created_at":1797869825000,"cover_url":"https://nncm.top/uploads/bili_cache/dc7bcbadef3fc2aeabe4c4ee0993cd4eb08d5661.webp"},{"id":587,"title":"鲤鱼炫被粉丝做的满月祝福视频感动落泪","platform":"bilibili","url":"https://www.bilibili.com/video/BV152SAzGEyi","duration":"05:28","tags":"生活记录,正能量,可爱,鲤鱼炫牛牛","bvid":"BV152SAzGEyi","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 生活记录 / 正能量 / 可爱","play_count":667,"author_nick":"无畏契约护苏宝","pub_ts":1797867974000,"created_at":1797867974000,"cover_url":"https://nncm.top/uploads/bili_cache/6cc043daa831e32674e2022de6d52b967f8ec3c1.webp"},{"id":565,"title":"【牛牛传媒】炫姐已哭成泪人😭看到电饭煲们制作的视频感动痛哭“我不知道说什么了，只能一直说谢谢你们😭”","platform":"bilibili","url":"https://www.bilibili.com/video/BV1c2SFz1EzA","duration":"30:41","tags":"生活记录,正能量,鲤鱼炫,牛牛传媒","bvid":"BV1c2SFz1EzA","description":"UP主 FPS蛋舰长 分享的 B站精选切片 · 生活记录 / 正能量 / 鲤鱼炫","play_count":3727,"author_nick":"FPS蛋舰长","pub_ts":1797864448000,"created_at":1797864448000,"cover_url":"https://nncm.top/uploads/bili_cache/708b9ca2796e346dfed1b42d2d1de451672bba0e.webp"},{"id":561,"title":"牛牛传媒三人组合照 电饭煲唱歌太太太太太太太好听了！！！！！！！！！！！！！！！！！炫炫炫炫炫炫炫炫炫炫","platform":"douyin","url":"https://www.douyin.com/user/self","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"青椒贰拾","pub_ts":0,"created_at":1797862461759,"cover_url":""},{"id":566,"title":"【鲤鱼炫】牛牛传媒长公主满月日，炫姐结尾给给大家一个一个去感谢，谢谢你的直播炫姐！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1CCSFz2Eue","duration":"04:24","tags":"直播录像,牛人,娱乐,鲤鱼炫","bvid":"BV1CCSFz2Eue","description":"大家多去关注鲤鱼炫！！！ 炫炫炫炫！！！","play_count":676,"author_nick":"瓦片君来了","pub_ts":1797861705000,"created_at":1797861705000,"cover_url":"https://nncm.top/uploads/bili_cache/4a608ffc5def880f10718ae8673652578191c8b6.webp"},{"id":567,"title":"鲤鱼炫团播结束后单播首日看到7000观众，愣住了说自己好像不再孤单.","platform":"bilibili","url":"https://www.bilibili.com/video/BV1kCSFz2EYW","duration":"04:23","tags":"鲤鱼炫,牛牛传媒,英雄联盟,娱乐观察局","bvid":"BV1kCSFz2EYW","description":"鲤鱼炫回忆自己前24年生活、工作和学业处处碰壁，面试牛牛传媒前一天家人生病，她赶去外地还在高铁上化妆。她一度因不自信想拒绝直播，团播结束后单播首日看到7000名观众，觉得自己好像不再孤单。","play_count":498,"author_nick":"库巴亚西咕噜喏_","pub_ts":1797861490000,"created_at":1797861490000,"cover_url":"https://nncm.top/uploads/bili_cache/3ca17d69975a16c36db9ae5a5b6ae8cf4408218a.webp"},{"id":568,"title":"鲤鱼炫致各位电饭煲的一封信 鲤鱼炫:你们无聊的时候 没事的时候来看看我 我就很开心了","platform":"bilibili","url":"https://www.bilibili.com/video/BV1sHSczDEL7","duration":"07:51","tags":"正能量,鲤鱼炫牛牛,鲤鱼炫,牛牛传媒","bvid":"BV1sHSczDEL7","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 正能量 / 鲤鱼炫牛牛 / 鲤鱼炫","play_count":533,"author_nick":"无畏契约护苏宝","pub_ts":1797861340000,"created_at":1797861340000,"cover_url":"https://nncm.top/uploads/bili_cache/87eb8ac517b1e77afff8eec84ee205819fdfa46a.webp"},{"id":610,"title":"【鲤鱼炫】给粉丝的一封信","platform":"bilibili","url":"https://www.bilibili.com/video/BV1WHSczDE8o","duration":"05:39","tags":"鲤鱼炫,牛牛传媒,苏弟,记录","bvid":"BV1WHSczDE8o","description":"UP主 Key牛牛 分享的 B站精选切片 · 鲤鱼炫 / 牛牛传媒 / 苏弟","play_count":189,"author_nick":"Key牛牛","pub_ts":1797861290000,"created_at":1797861290000,"cover_url":"https://nncm.top/uploads/bili_cache/340b030060c9b22257a853246ff25d6bcade1759.webp"},{"id":569,"title":"天禄真的有心了 鲤鱼炫直播满月牛牛传媒满月天禄准备电饭煲粉丝牌蛋糕","platform":"bilibili","url":"https://www.bilibili.com/video/BV1tLSczRE66","duration":"06:12","tags":"牛人,鲤鱼炫牛牛,鲤鱼炫,牛牛传媒","bvid":"BV1tLSczRE66","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 牛人 / 鲤鱼炫牛牛 / 鲤鱼炫","play_count":2969,"author_nick":"无畏契约护苏宝","pub_ts":1797861289000,"created_at":1797861289000,"cover_url":"https://nncm.top/uploads/bili_cache/9335cb980196bc2c767b8af90b0e256bcf9126d7.webp"},{"id":570,"title":"【牛牛传媒】鲤鱼炫满月宴读粉丝信，收到粉丝来信感性落泪，感谢遇到这么好的大家庭🥰","platform":"bilibili","url":"https://www.bilibili.com/video/BV1UGSczoEih","duration":"27:47","tags":"鲤鱼炫,牛牛传媒,苏弟,天禄公会","bvid":"BV1UGSczoEih","description":"UP主 FPS蛋舰长 分享的 B站精选切片 · 鲤鱼炫 / 牛牛传媒 / 苏弟","play_count":2899,"author_nick":"FPS蛋舰长","pub_ts":1797860902000,"created_at":1797860902000,"cover_url":"https://nncm.top/uploads/bili_cache/a666aeb8a6ef0ca7d79e16c511f35a28c35750a8.webp"},{"id":571,"title":"【鲤鱼炫】牛牛传媒长公主满月日，炫姐写论文告白粉丝们，炫姐！我嗦面了！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1yHSczDExH","duration":"05:18","tags":"牛人,娱乐,直播录像,鲤鱼炫","bvid":"BV1yHSczDExH","description":"大家多去关注鲤鱼炫！！！ 炫炫炫炫！！！","play_count":578,"author_nick":"瓦片君来了","pub_ts":1797860358000,"created_at":1797860358000,"cover_url":"https://nncm.top/uploads/bili_cache/cc91fda7aa2114c06b076ec3fd196650c69d8a73.webp"},{"id":572,"title":"牛牛传媒一姐落泪！DANK1NG看牛牛传媒一姐鲤鱼炫庆祝直播满月落泪，天禄总部是真用心了啊！我当时在天禄也过了个生日，然后就被踢了！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1PnSczpEyi","duration":"09:41","tags":"户外直播,搞笑,直播录像,蓝色星原旅谣公测","bvid":"BV1PnSczpEyi","description":"UP主 野生小蛋x 分享的 B站精选切片 · 户外直播 / 搞笑 / 直播录像","play_count":6005,"author_nick":"野生小蛋x","pub_ts":1797859388000,"created_at":1797859388000,"cover_url":"https://nncm.top/uploads/bili_cache/2f204709ef943d5f4a40a74cdcdf7dccea6da1e8.webp"},{"id":542,"title":"鲤鱼炫心情差本来不想开播，答应缘不知所起后被观众弹幕哄好还说自己很好哄.","platform":"bilibili","url":"https://www.bilibili.com/video/BV1b3ScztEzL","duration":"00:46","tags":"英雄联盟,鲤鱼炫,LOL,搞笑","bvid":"BV1b3ScztEzL","description":"鲤鱼炫说当天心情很差，本来不想开播，因为答应了缘不知所起还是开了。没想到看到观众在直播间发弹幕，她的心情一下变好。","play_count":282,"author_nick":"库巴亚西咕噜喏_","pub_ts":1797858141000,"created_at":1797858141000,"cover_url":"https://nncm.top/uploads/bili_cache/5b03c931ddda43b2cf01b7938cf078ed8a65ace2.webp"},{"id":543,"title":"【鲤鱼炫满月纪念】电饭煲对鲤鱼炫的满月祝福","platform":"bilibili","url":"https://www.bilibili.com/video/BV183ScztESc","duration":"12:34","tags":"鲤鱼炫,牛牛传媒,苏弟,danking","bvid":"BV183ScztESc","description":"鲤鱼炫满月快乐！其实在12月初我就想到了满月视频的想法。当时一开始其实是我有在考虑在12月7日我生日那天做个特辑视频，但是想到我这个账号更偏安利向，再加上到7号那天其实素材沉淀还不够多，我就想到了可以留着做满30天的视频，回顾这一个月的经历。所以大概到这个月10号左右我就在开始思","play_count":529,"author_nick":"三别333","pub_ts":1797857979000,"created_at":1797857979000,"cover_url":"https://nncm.top/uploads/bili_cache/40b7db112a10ff082e2db53c98e1312fe1d46d64.webp"},{"id":544,"title":"鲤鱼炫当天心情很差还怕开播状态不好，看到观众陪伴后感叹鱼塘像家.","platform":"bilibili","url":"https://www.bilibili.com/video/BV1b3ScztEaQ","duration":"00:40","tags":"鲤鱼炫,英雄联盟,LOL,搞笑","bvid":"BV1b3ScztEaQ","description":"鲤鱼炫说当天心情很差，被事情弄得很烦，开播前还担心状态不好。看到观众在弹幕里陪伴，她的心情好了很多，感叹鱼塘像家一样。","play_count":110,"author_nick":"你似那璀璨星光","pub_ts":1797857934000,"created_at":1797857934000,"cover_url":"https://nncm.top/uploads/bili_cache/bc459572ab4edb3c64a3ab8917ed99d94c2d61bd.webp"},{"id":545,"title":"鲤鱼炫说和团队交流不愉快，26号演出可能是最后一场.","platform":"bilibili","url":"https://www.bilibili.com/video/BV1v6SczBEJk","duration":"01:30","tags":"英雄联盟,LOL,搞笑,鲤鱼炫","bvid":"BV1v6SczBEJk","description":"鲤鱼炫说和团队交流得不太愉快，26号演出可能是最后一场，但去留还没定。她提到团建时间不冲突，相关安排仍在商量。","play_count":399,"author_nick":"你似那璀璨星光","pub_ts":1797857283000,"created_at":1797857283000,"cover_url":"https://nncm.top/uploads/bili_cache/c9962891d3c409abac88c24d21258302f67fdb72.webp"},{"id":546,"title":"鲤鱼炫满月宴读粉丝长信，信里提到德清开车送礼物，也劝她别给自己太大压力、不要内讧：你已经做得足够好了.","platform":"bilibili","url":"https://www.bilibili.com/video/BV1QUSczAEaA","duration":"04:26","tags":"鲤鱼炫,牛牛传媒,苏弟,英雄联盟","bvid":"BV1QUSczAEaA","description":"鲤鱼炫在满月宴读粉丝写来的信，信里回顾她直播一个月，肯定她面对坎坷仍努力向上。粉丝也说理解她作为一姐的压力，劝她相信自己、别内讧，早点休息。","play_count":231,"author_nick":"你似那璀璨星光","pub_ts":1797855988000,"created_at":1797855988000,"cover_url":"https://nncm.top/uploads/bili_cache/769a3e7f5955362b6b7ba11b3a4fadf64f52925f.webp"},{"id":547,"title":"鲤鱼炫满月活动读粉丝长信，回忆她过年不能陪妈妈、晕倒还心疼钱，粉丝看完热月视频开通虎牙第一个守护","platform":"bilibili","url":"https://www.bilibili.com/video/BV13USczAE7o","duration":"04:52","tags":"英雄联盟,LOL,搞笑,鲤鱼炫","bvid":"BV13USczAE7o","description":"粉丝在满月活动上读信，提到鲤鱼炫和热月等妈妈下夜班，得知妈妈要很晚才能回家时，写信的粉丝眼睛湿了。鲤鱼炫见到妈妈后落泪，粉丝读到这里也跟着哭，看完热月的视频后开通了自己在虎牙的第一个守护。","play_count":465,"author_nick":"库巴亚西咕噜喏_","pub_ts":1797855980000,"created_at":1797855980000,"cover_url":"https://nncm.top/uploads/bili_cache/eedd3afe36940aca6d19acc19081e1723e2a97ad.webp"},{"id":549,"title":"鲤鱼炫参观天禄地下室","platform":"bilibili","url":"https://www.bilibili.com/video/BV1nhSczyEtq","duration":"01:57","tags":"牛人,鲤鱼炫牛牛,鲤鱼炫,牛牛传媒","bvid":"BV1nhSczyEtq","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 牛人 / 鲤鱼炫牛牛 / 鲤鱼炫","play_count":2189,"author_nick":"无畏契约护苏宝","pub_ts":1797853599000,"created_at":1797853599000,"cover_url":"https://nncm.top/uploads/bili_cache/152019dc9e38450b5e569e7a4203e604ddaca809.webp"},{"id":532,"title":"明天小团建！冬至乔乔和鲤鱼炫凯文一起包饺子！苏哥不在去商务了","platform":"bilibili","url":"https://www.bilibili.com/video/BV1MdScztEpt","duration":"00:30","tags":"饺子,鲤鱼炫,牛牛传媒,乔乔乔大王","bvid":"BV1MdScztEpt","description":"UP主 鸭鸭蛋- 分享的 B站精选切片 · 饺子 / 鲤鱼炫 / 牛牛传媒","play_count":8753,"author_nick":"鸭鸭蛋-","pub_ts":1797849540000,"created_at":1797849540000,"cover_url":"https://nncm.top/uploads/bili_cache/31b3fc85f139768c07e6f4685a8fac7f3ac3fa1b.webp"},{"id":527,"title":"鲤鱼炫直播满月去财神庙祈福 鲤鱼炫:祝牛牛传媒 蛋神 苏哥 天禄 虎牙 电饭煲们 所有喜欢我的 我喜欢的 不喜欢我的 我不喜欢的 所有人发财平安","platform":"bilibili","url":"https://www.bilibili.com/video/BV1g2UfzdErv","duration":"05:03","tags":"牛人,鲤鱼炫牛牛,鲤鱼炫,牛牛传媒","bvid":"BV1g2UfzdErv","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 牛人 / 鲤鱼炫牛牛 / 鲤鱼炫","play_count":1534,"author_nick":"无畏契约护苏宝","pub_ts":1797838346000,"created_at":1797838346000,"cover_url":"https://nncm.top/uploads/bili_cache/85fa9bfa2e1f568fc596aeb9dc33b6b176f790d1.webp"},{"id":528,"title":"【鲤鱼炫】牛牛传媒长公主满月日，炫姐给牛牛传媒和直播间的兄弟们祈福，炫姐我要嗦面了！！！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1gUUfzsEwz","duration":"02:11","tags":"牛人,鲤鱼炫,直播录像,娱乐","bvid":"BV1gUUfzsEwz","description":"大家多去关注鲤鱼炫！！！ 炫炫炫炫！！！","play_count":2257,"author_nick":"瓦片君来了","pub_ts":1797838043000,"created_at":1797838043000,"cover_url":"https://nncm.top/uploads/bili_cache/493b3c8cdc0561d9f12e5b1b708ef50627f7c030.webp"},{"id":520,"title":"【鲤鱼炫】爬山途中放水友做的鲤鱼炫之歌","platform":"bilibili","url":"https://www.bilibili.com/video/BV1StSFzoErY","duration":"00:49","tags":"可爱,鲤鱼炫,苏弟,dank1ng","bvid":"BV1StSFzoErY","description":"点个关注谢谢喵，为爱发电。鲤鱼炫虎牙房间号：25294100，关注炫姐谢谢喵。","play_count":474,"author_nick":"小落Yuki","pub_ts":1797836535000,"created_at":1797836535000,"cover_url":"https://nncm.top/uploads/bili_cache/391eae8aaf08618501705ff9ad126ea698398be7.webp"},{"id":521,"title":"【鲤鱼炫】牛牛传媒长公主满月日，炫姐模仿自己的奶龙表情包，我提一嘴，相似度100%。","platform":"bilibili","url":"https://www.bilibili.com/video/BV1UYSFzWEG6","duration":"01:35","tags":"牛人,直播录像,鲤鱼炫,牛牛传媒","bvid":"BV1UYSFzWEG6","description":"大家多去关注鲤鱼炫！！！ 炫炫炫炫！！！","play_count":1721,"author_nick":"瓦片君来了","pub_ts":1797835739000,"created_at":1797835739000,"cover_url":"https://nncm.top/uploads/bili_cache/e4d2ed1fddb1a9f73f04ae536a4a739bc86e0ec3.webp"},{"id":522,"title":"苏弟不开播在鲤鱼炫直播间 鲤鱼炫:距离我吃苏哥烤肉已经一个月了 我开播前都提醒我小心苏哥的烤肉 结果凯文的排骨出事了","platform":"bilibili","url":"https://www.bilibili.com/video/BV1g8SFz4EF5","duration":"00:31","tags":"苏弟烤肉,凯文排骨,鲤鱼炫牛牛,鲤鱼炫","bvid":"BV1g8SFz4EF5","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 苏弟烤肉 / 凯文排骨 / 鲤鱼炫牛牛","play_count":2202,"author_nick":"无畏契约护苏宝","pub_ts":1797835171000,"created_at":1797835171000,"cover_url":"https://nncm.top/uploads/bili_cache/76bf107c99edbaf8a5d814c7db3645373fea5025.webp"},{"id":523,"title":"【鲤鱼炫】牛牛传媒长公主满月日，炫姐看到一个没有眼睛鼻子嘴巴的雪人，直接开唱眼鼻嘴。","platform":"bilibili","url":"https://www.bilibili.com/video/BV1ojSFzNEBg","duration":"02:06","tags":"直播录像,鲤鱼炫,牛牛传媒,苏弟","bvid":"BV1ojSFzNEBg","description":"大家多去关注牛人！！！ 谢谢哞！！！","play_count":1378,"author_nick":"瓦片君来了","pub_ts":1797834309000,"created_at":1797834309000,"cover_url":"https://nncm.top/uploads/bili_cache/25df173530cecfbf3030d2e75dc5816561d17b2d.webp"},{"id":524,"title":"【鲤鱼炫】牛牛传媒长公主满月日，炫姐问弹幕无不无聊，无聊可以表演跳山，炫姐你。。。断了！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1RvUozxEbj","duration":"01:40","tags":"牛人,娱乐,直播录像,鲤鱼炫","bvid":"BV1RvUozxEbj","description":"大家多去关注牛人！！！ 谢谢哞！！！","play_count":1664,"author_nick":"瓦片君来了","pub_ts":1797832687000,"created_at":1797832687000,"cover_url":"https://nncm.top/uploads/bili_cache/5ee902d1324eb5615beee350a1f62b3c20644405.webp"},{"id":492,"title":"鲤鱼炫聊跟地偶那边沟通出了一些问题 26号可能是最后一舞了 弹幕:那闪闪呢 鲤鱼炫:闪闪会跟我一起播一播 但她不会来牛牛传媒","platform":"bilibili","url":"https://www.bilibili.com/video/BV1sjUszEEnS","duration":"02:32","tags":"鲤鱼炫牛牛,生活记录,牛人,女神","bvid":"BV1sjUszEEnS","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 鲤鱼炫牛牛 / 生活记录 / 牛人","play_count":12971,"author_nick":"无畏契约护苏宝","pub_ts":1797780609000,"created_at":1797780609000,"cover_url":"https://nncm.top/uploads/bili_cache/0f9d05224e3a79f21360385889a4c8ab27c1e241.webp"},{"id":478,"title":"鲤鱼炫预告明天下午1点有深度节目，否认弹钢琴也没有嘉宾。张哥被弹幕提到后她说：我明天真不跟他一块播.","platform":"bilibili","url":"https://www.bilibili.com/video/BV1ubUxzFEbf","duration":"06:22","tags":"英雄联盟,鲤鱼炫,牛牛传媒,娱乐观察局","bvid":"BV1ubUxzFEbf","description":"鲤鱼炫独自在卧室床边预告明天下午1点有个有深度的节目，说内容和自己平时常提的东西有关。她否认弹钢琴、没有嘉宾，张哥被弹幕提到后，她说自己明天不跟他一块播。","play_count":1669,"author_nick":"库巴亚西咕噜喏_","pub_ts":1797768580000,"created_at":1797768580000,"cover_url":"https://nncm.top/uploads/bili_cache/38e148f0b73677eff6b738bf699bc1d35c0e72bf.webp"},{"id":479,"title":"鲤鱼炫聊明天21号下午一点满月宴 鲤鱼炫:明天的节目会很精彩 很有意义 你们绝对猜不到","platform":"bilibili","url":"https://www.bilibili.com/video/BV11qUxzXE9e","duration":"06:54","tags":"鲤鱼炫牛牛,鲤鱼炫,牛牛传媒,苏弟","bvid":"BV11qUxzXE9e","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 鲤鱼炫牛牛 / 鲤鱼炫 / 牛牛传媒","play_count":3651,"author_nick":"无畏契约护苏宝","pub_ts":1797768058000,"created_at":1797768058000,"cover_url":"https://nncm.top/uploads/bili_cache/c0705a793e2616fe2928056047aed046eba6f858.webp"},{"id":480,"title":"鲤鱼炫看粉丝做的网站还有念小炫经 鲤鱼炫:没有想到自己还能有专门的网站 开头还用鲤鱼拼成自己的名字 谢谢大家 谢谢所有人","platform":"bilibili","url":"https://www.bilibili.com/video/BV1NQUpz2E1p","duration":"12:28","tags":"生活记录,牛人,鲤鱼炫牛牛,鲤鱼炫","bvid":"BV1NQUpz2E1p","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 生活记录 / 牛人 / 鲤鱼炫牛牛","play_count":2014,"author_nick":"无畏契约护苏宝","pub_ts":1797767109000,"created_at":1797767109000,"cover_url":"https://nncm.top/uploads/bili_cache/44d5685846d8beb97ebffc1191b30e35b5965460.webp"},{"id":476,"title":"鲤鱼炫以后《说好不哭 》","platform":"bilibili","url":"https://www.bilibili.com/video/BV1Tm1PzdEEr","duration":"","tags":"","bvid":"BV1Tm1PzdEEr","description":"","play_count":0,"author_nick":"小落","pub_ts":0,"created_at":1797766913364,"cover_url":"https://nncm.top/uploads/mxvs047m-992dc1cf2b2d.png"},{"id":475,"title":"【鲤鱼炫】小炫终于读小炫经了！","platform":"bilibili","url":"https://www.bilibili.com/video/BV14UUpzUEw7","duration":"","tags":"","bvid":"BV14UUpzUEw7","description":"","play_count":0,"author_nick":"小落","pub_ts":0,"created_at":1797766725420,"cover_url":""},{"id":481,"title":"【鲤鱼炫】小炫终于读小炫经了！","platform":"bilibili","url":"https://www.bilibili.com/video/BV14UUpzUEw7","duration":"00:45","tags":"鲤鱼炫,苏弟,danking,户外","bvid":"BV14UUpzUEw7","description":"点个关注谢谢喵，为爱发电。鲤鱼炫虎牙房间号：25294100，关注炫姐谢谢喵。","play_count":428,"author_nick":"小落Yuki","pub_ts":1797766469000,"created_at":1797766469000,"cover_url":"https://nncm.top/uploads/bili_cache/1588dddf541fb2d6a3a0dc7d01a88218379e225d.webp"},{"id":469,"title":"炫姐这个萌～","platform":"bilibili","url":"https://b23.tv/3ue99gZ","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"落陈","pub_ts":0,"created_at":1797754036038,"cover_url":""},{"id":468,"title":"牛牛传媒长公主","platform":"bilibili","url":"https://b23.tv/q68psBK","duration":"","tags":"","bvid":"","description":"","play_count":0,"author_nick":"落陈","pub_ts":0,"created_at":1797753362368,"cover_url":""},{"id":467,"title":"【鲤鱼炫】小心红绿灯 一个20！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1aZUHzXE4d","duration":"02:20","tags":"直播录像,录屏,鲤鱼炫,牛牛传媒","bvid":"BV1aZUHzXE4d","description":"UP主 鲤鱼炫的放牛日常 分享的 B站精选切片 · 直播录像 / 录屏 / 鲤鱼炫","play_count":642,"author_nick":"鲤鱼炫的放牛日常","pub_ts":1797739365000,"created_at":1797739365000,"cover_url":"https://nncm.top/uploads/bili_cache/555cb4a2d968c170bbb15c31c9b43e47cb8fa19e.webp"},{"id":461,"title":"属于我和鲤鱼炫的一周年","platform":"bilibili","url":"https://www.bilibili.com/video/BV1UnUJzgEsM","duration":"02:16","tags":"一周年,鲤鱼炫","bvid":"BV1UnUJzgEsM","description":"粉色字体事内心活动或者补充说明类的 一周年快乐！","play_count":1187,"author_nick":"晴天的情书","pub_ts":1797731745000,"created_at":1797731745000,"cover_url":"https://nncm.top/uploads/bili_cache/89c762f9f42ee60174f00dc0a1ba64fd486d4b4a.webp"},{"id":439,"title":"鲤鱼炫牛棚一屋子人都在笑你 苏弟看鲤鱼炫打瓦奥丁开镜人跟着一起动 苏弟:她怎么跟着一起动的啊 体感游戏来了","platform":"bilibili","url":"https://www.bilibili.com/video/BV1dcU7zLE9Z","duration":"05:25","tags":"鲤鱼炫牛牛,鲤鱼炫,牛牛传媒,karsamzing苏弟","bvid":"BV1dcU7zLE9Z","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 鲤鱼炫牛牛 / 鲤鱼炫 / 牛牛传媒","play_count":5619,"author_nick":"无畏契约护苏宝","pub_ts":1797689559000,"created_at":1797689559000,"cover_url":"https://nncm.top/uploads/bili_cache/ea893c09bae22d6fe330d3c2b0ff7a612e59eebd.webp"},{"id":440,"title":"打车过一个红绿灯花20块钱？ 鲤鱼炫在车上鬼脑一动去网吧看切片结果网吧就在附近 了了在鲤鱼炫直播间花99灯牌点歌只唱半首 弹幕让了了别往拼好饭里面扔美元","platform":"bilibili","url":"https://www.bilibili.com/video/BV1c8U7z4ESv","duration":"09:23","tags":"唱歌,牛人,搞笑,了了牛牛","bvid":"BV1c8U7z4ESv","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 唱歌 / 牛人 / 搞笑","play_count":2658,"author_nick":"无畏契约护苏宝","pub_ts":1797688787000,"created_at":1797688787000,"cover_url":"https://nncm.top/uploads/bili_cache/a29a6c1d3cf787640dd6e169e787ccc2661fafb0.webp"},{"id":441,"title":"【鲤鱼炫】5分钟看完炫姐鬼脑发动去网吧，打车忘换地址","platform":"bilibili","url":"https://www.bilibili.com/video/BV1PWU7zhEWC","duration":"05:11","tags":"可爱,鲤鱼炫,苏弟,dank1ng","bvid":"BV1PWU7zhEWC","description":"点个关注谢谢喵，为爱发电。鲤鱼炫虎牙房间号：25294100，关注炫姐谢谢喵。","play_count":1725,"author_nick":"小落Yuki","pub_ts":1797685694000,"created_at":1797685694000,"cover_url":"https://nncm.top/uploads/bili_cache/b13a695dc6dd8cffc3a621e632d1a6b53c6ad516.webp"},{"id":418,"title":"鲤鱼炫回应弹幕说她胖，解释生病时脸肿了体重从85斤变成84斤：再说我胖我真的受不了.","platform":"bilibili","url":"https://www.bilibili.com/video/BV1cyU5zJEUc","duration":"01:21","tags":"生病脸肿,英雄联盟,LOL,搞笑","bvid":"BV1cyU5zJEUc","description":"鲤鱼炫说之前生病时脸肿了，现在体重从85斤变成84斤，最近也一直在控制。她强调自己没说胖，弹幕连着安慰她没胖，还劝她多吃点。","play_count":880,"author_nick":"你似那璀璨星光","pub_ts":1797683535000,"created_at":1797683535000,"cover_url":"https://nncm.top/uploads/bili_cache/0b77c668b2dc9017662bb6bf7a08236cedd875a5.webp"},{"id":419,"title":"鲤鱼炫说十二月底开始全职做主播，工作都协调好了：其他工作我都不干了.","platform":"bilibili","url":"https://www.bilibili.com/video/BV1DxU5zaEnH","duration":"02:16","tags":"英雄联盟,LOL,搞笑,鲤鱼炫","bvid":"BV1DxU5zaEnH","description":"鲤鱼炫说工作已经协调好，计划从十二月底开始全职做主播，其他工作都停掉。她提到一月还会正式切掉部分原有安排，之后偶尔接广告或参加活动。","play_count":623,"author_nick":"你似那璀璨星光","pub_ts":1797682670000,"created_at":1797682670000,"cover_url":"https://nncm.top/uploads/bili_cache/90363b178029ca1b932eb893a723ac4a484cb7da.webp"},{"id":420,"title":"猛虎王卵女大点兵 把所有人全暖了！苏弟 蛋总 炫姐 文杰 文蕊 锅盖 十一 小唯 小爽 牛牛传媒所有人！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1KYU5zoE7R","duration":"02:50","tags":"凯文,鲤鱼炫,牛牛传媒,乔乔乔大王","bvid":"BV1KYU5zoE7R","description":"UP主 森都_ 分享的 B站精选切片 · 凯文 / 鲤鱼炫 / 牛牛传媒","play_count":14722,"author_nick":"森都_","pub_ts":1797681222000,"created_at":1797681222000,"cover_url":"https://nncm.top/uploads/bili_cache/2c14996124b5dd1a73544a559547ee72a2d35674.webp"},{"id":421,"title":"鲤鱼炫带直播间看第一场雪 演起了MV 太有氛围感了","platform":"bilibili","url":"https://www.bilibili.com/video/BV1BaULzjEfE","duration":"03:54","tags":"鲤鱼炫牛牛,鲤鱼炫,牛牛传媒,karsamzing苏弟","bvid":"BV1BaULzjEfE","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 鲤鱼炫牛牛 / 鲤鱼炫 / 牛牛传媒","play_count":2299,"author_nick":"无畏契约护苏宝","pub_ts":1797676589000,"created_at":1797676589000,"cover_url":"https://nncm.top/uploads/bili_cache/2a558fa19f10f99946b91a6cdd87a1b2e74be807.webp"},{"id":422,"title":"【鲤鱼炫】牛牛传媒长公主发现外面下雪了，加上背景的音乐显得非常有意境，我以为拍电影呢。","platform":"bilibili","url":"https://www.bilibili.com/video/BV1oiULzCEK7","duration":"04:50","tags":"直播录像,鲤鱼炫,唱歌,牛人","bvid":"BV1oiULzCEK7","description":"大家多去关注炫姐！！！ 炫炫炫炫！！！","play_count":2299,"author_nick":"瓦片君来了","pub_ts":1797676000000,"created_at":1797676000000,"cover_url":"https://nncm.top/uploads/bili_cache/899008b818a1c9023b01f7ba1aa94ccf79174e02.webp"},{"id":423,"title":"【鲤鱼炫】牛牛传媒长公主献唱《认真的雪》，炫姐即使不会也在好好唱，炫炫炫炫！！！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1BYULz1EmS","duration":"04:56","tags":"唱歌,牛人,直播录像,可爱","bvid":"BV1BYULz1EmS","description":"大家多去关注炫姐！！！ 炫炫炫炫！！！","play_count":668,"author_nick":"瓦片君来了","pub_ts":1797675288000,"created_at":1797675288000,"cover_url":"https://nncm.top/uploads/bili_cache/959d13a26a89fb00157a7745a77d4d0732c01585.webp"},{"id":414,"title":"【鲤鱼炫】今日炫姐发型弹幕说像三笠，开头有彩蛋","platform":"bilibili","url":"https://www.bilibili.com/video/BV125ULzZEFe","duration":"03:04","tags":"鲤鱼炫,苏弟,三笠,女神","bvid":"BV125ULzZEFe","description":"点个关注谢谢喵，为爱发电。鲤鱼炫虎牙房间号：25294100，关注炫姐谢谢喵。","play_count":1303,"author_nick":"小落Yuki","pub_ts":1797674532000,"created_at":1797674532000,"cover_url":"https://nncm.top/uploads/bili_cache/f35ee31c3021cf4f93d2ae31c18badf212212cc8.webp"},{"id":415,"title":"苏弟查房鲤鱼炫 鲤鱼炫:苏哥昨天比赛太帅了 给苏哥放一首《iron战歌》直接给苏君王尬的上厕所了","platform":"bilibili","url":"https://www.bilibili.com/video/BV1HxULzHESt","duration":"05:07","tags":"直播,牛人,鲤鱼炫牛牛,鲤鱼炫","bvid":"BV1HxULzHESt","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 直播 / 牛人 / 鲤鱼炫牛牛","play_count":1102,"author_nick":"无畏契约护苏宝","pub_ts":1797673552000,"created_at":1797673552000,"cover_url":"https://nncm.top/uploads/bili_cache/d9cbd96becee0e88a3d9a4cb3642d664bac07a48.webp"},{"id":416,"title":"【苏弟】牛人OB牛牛传媒长公主鲤鱼炫，炫姐直夸牛人昨天的解说杯比赛打的很好！麒芳麒芳！举世无双！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1ynULz9Ev5","duration":"05:04","tags":"苏弟,解说杯,直播录像,无畏契约实况分享","bvid":"BV1ynULz9Ev5","description":"大家多去关注牛人！！！ 谢谢哞！！！","play_count":1986,"author_nick":"瓦片君来了","pub_ts":1797673389000,"created_at":1797673389000,"cover_url":"https://nncm.top/uploads/bili_cache/fa8d5b2a83ea008bca8a1fb78ea15e3e467510f0.webp"},{"id":5,"title":"鲤鱼炫（27）真的可爱捏","platform":"bilibili","url":"https://www.bilibili.com/video/BV1LQUYz4EbX","duration":"00:10","tags":"鲤鱼炫,牛牛传媒,苏弟,danking","bvid":"BV1LQUYz4EbX","description":"UP主 三别333 分享的 B站精选切片 · 鲤鱼炫 / 牛牛传媒 / 苏弟","play_count":157,"author_nick":"三别333","pub_ts":1797596250000,"created_at":1797596250000,"cover_url":"https://nncm.top/uploads/bili_cache/adc5ef27b835898e2d24eab47747216a5578fc1a.webp"},{"id":6,"title":"牛牛传媒鲤鱼炫 电饭煲来时路 不认识蛋神 叫牛人苏弟哥 给凯文取外号扎啤哥","platform":"bilibili","url":"https://www.bilibili.com/video/BV1S1UezJE83","duration":"05:05","tags":"鲤鱼炫牛牛,牛人,鲤鱼炫,牛牛传媒","bvid":"BV1S1UezJE83","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 鲤鱼炫牛牛 / 牛人 / 鲤鱼炫","play_count":7016,"author_nick":"无畏契约护苏宝","pub_ts":1797587390000,"created_at":1797587390000,"cover_url":"https://nncm.top/uploads/bili_cache/b6005a75b4013cadb4e5329d09718042efcf92c2.webp"},{"id":7,"title":"从鲤鱼炫开始天禄真的不一样了，公会来了个🥚哥后变好了：别什么都苏弟照顾，都35岁了最近看起来苍老了很多！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1LrUbzmEuz","duration":"02:03","tags":"牛人,鲤鱼炫,无畏契约教学,苏弟","bvid":"BV1LrUbzmEuz","description":"UP主 冷库冻蛋 分享的 B站精选切片 · 牛人 / 鲤鱼炫 / 无畏契约教学","play_count":4254,"author_nick":"冷库冻蛋","pub_ts":1797561000000,"created_at":1797561000000,"cover_url":"https://nncm.top/uploads/bili_cache/c33bc1e140c0a1ad1e6814b55f2ff362505ddbc8.webp"},{"id":8,"title":"蛋神幡然醒悟了！danking暂时开不了帝皇因为不如鲤鱼炫：不能再这样了！得先等EGG进了固定席位再买块理查德米勒！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1MoUbzqE7C","duration":"01:45","tags":"燕云二周年破界庆典,鲤鱼炫,牛人,牛牛传媒","bvid":"BV1MoUbzqE7C","description":"UP主 冷库冻蛋 分享的 B站精选切片 · 燕云二周年破界庆典 / 鲤鱼炫 / 牛人","play_count":2450,"author_nick":"冷库冻蛋","pub_ts":1797548700000,"created_at":1797548700000,"cover_url":"https://nncm.top/uploads/bili_cache/76bc4366824c50f5264d174df51f410f9799595d.webp"},{"id":9,"title":"【鲤鱼炫】炫姐感性回忆半个月经历：从团播嗦面到做饭","platform":"bilibili","url":"https://www.bilibili.com/video/BV1DtUtzqEDc","duration":"03:54","tags":"鲤鱼炫,苏弟,直播,danking","bvid":"BV1DtUtzqEDc","description":"点个关注谢谢喵，为爱发电。鲤鱼炫虎牙房间号：25294100，关注炫姐谢谢喵。","play_count":849,"author_nick":"小落Yuki","pub_ts":1797524294000,"created_at":1797524294000,"cover_url":"https://nncm.top/uploads/bili_cache/5adca8ca04b2ec902a09ae13b368dec2482015b3.webp"},{"id":10,"title":"炫姐你真有时光机 唱完说好不哭后 鲤鱼炫鬼脑上海团播时候嗦面被苏哥发现 没开播的时候嗦面被凯文安慰 说我没有琴了被弹幕发现","platform":"bilibili","url":"https://www.bilibili.com/video/BV1X4UtzMEFr","duration":"03:49","tags":"时光机,鲤鱼炫牛牛,鲤鱼炫,牛牛传媒","bvid":"BV1X4UtzMEFr","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 时光机 / 鲤鱼炫牛牛 / 鲤鱼炫","play_count":2927,"author_nick":"无畏契约护苏宝","pub_ts":1797523485000,"created_at":1797523485000,"cover_url":"https://nncm.top/uploads/bili_cache/56fcde3cc5f04f5ab2fef9c2d6aeba7114eb6142.webp"},{"id":11,"title":"【鲤鱼炫】炫姐再唱说好不哭","platform":"bilibili","url":"https://www.bilibili.com/video/BV1cMUtzHEG8","duration":"03:27","tags":"鲤鱼炫,苏弟,唱歌,女神","bvid":"BV1cMUtzHEG8","description":"点个关注谢谢喵，为爱发电。鲤鱼炫虎牙房间号：25294100，关注炫姐谢谢喵。","play_count":468,"author_nick":"小落Yuki","pub_ts":1797522699000,"created_at":1797522699000,"cover_url":"https://nncm.top/uploads/bili_cache/63944a6621b9fdc3e62e86ffcd69bb2f35b6f922.webp"},{"id":12,"title":"【鲤鱼炫】炫姐太聪明+左手右手净化现场","platform":"bilibili","url":"https://www.bilibili.com/video/BV1EGUtzUEWu","duration":"03:30","tags":"鲤鱼炫,苏弟,danking,户外","bvid":"BV1EGUtzUEWu","description":"点个关注谢谢喵，为爱发电。鲤鱼炫虎牙房间号：25294100，关注炫姐谢谢喵。","play_count":352,"author_nick":"小落Yuki","pub_ts":1797521906000,"created_at":1797521906000,"cover_url":"https://nncm.top/uploads/bili_cache/7f5e28dba7e65d6c80fd7eb00eea97b082f35303.webp"},{"id":13,"title":"【鲤鱼炫】炫姐有蛋神最想要的理查德米勒！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1fjmZzYECk","duration":"03:03","tags":"鲤鱼炫,苏弟,dank1ng,理查德米勒","bvid":"BV1fjmZzYECk","description":"点个关注谢谢喵，为爱发电。鲤鱼炫虎牙房间号：25294100，关注炫姐谢谢喵。","play_count":3607,"author_nick":"小落Yuki","pub_ts":1797520896000,"created_at":1797520896000,"cover_url":"https://nncm.top/uploads/bili_cache/49cb63480bfc9419e0aeefef886e002b19faf4cf.webp"},{"id":14,"title":"鲤鱼炫说18号要连赶三个班，早上拍洗发水广告再拍OPPO广告还要排练。她吐槽自己排太满：明天就不播了.","platform":"bilibili","url":"https://www.bilibili.com/video/BV1ATmZz6EU3","duration":"02:07","tags":"英雄联盟,鲤鱼炫,牛牛传媒,苏弟","bvid":"BV1ATmZz6EU3","description":"鲤鱼炫在卧室整理头发，说18号早上拍洗发水广告，接着拍OPPO广告，再去排练。她说自己给自己安排太多班，最后明确表示明天就不播了。","play_count":1993,"author_nick":"你似那璀璨星光","pub_ts":1797519440000,"created_at":1797519440000,"cover_url":"https://nncm.top/uploads/bili_cache/f531bc858a4a824ee14ca65f77ecc1da12b39808.webp"},{"id":15,"title":"牛牛传媒来了个直播天才 圈着米往她兜里飞 鲤鱼炫看呆花生米考试分心上电视 花生米:你们在说什么圈圈圈爆爆爆 来上波电视吧","platform":"bilibili","url":"https://www.bilibili.com/video/BV1UrmZzjEAo","duration":"01:41","tags":"花生米牛牛,鲤鱼炫牛牛,鲤鱼炫,牛牛传媒","bvid":"BV1UrmZzjEAo","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 花生米牛牛 / 鲤鱼炫牛牛 / 鲤鱼炫","play_count":9789,"author_nick":"无畏契约护苏宝","pub_ts":1797516786000,"created_at":1797516786000,"cover_url":"https://nncm.top/uploads/bili_cache/b4190e21712caf577b3e5b659e2c72d9a2ab18fa.webp"},{"id":16,"title":"【鲤鱼炫】炫姐展示调教豆包成果，复刻苏哥蛋神迷你亲亲","platform":"bilibili","url":"https://www.bilibili.com/video/BV12kmZz1EBn","duration":"10:58","tags":"鲤鱼炫,女神,可爱,苏弟","bvid":"BV12kmZz1EBn","description":"点个关注谢谢喵，为爱发电。鲤鱼炫虎牙房间号：25294100，关注炫姐谢谢喵。","play_count":779,"author_nick":"小落Yuki","pub_ts":1797516421000,"created_at":1797516421000,"cover_url":"https://nncm.top/uploads/bili_cache/f7e9674dea087ed657d2ee46312a59f0890d1312.webp"},{"id":108,"title":"鲤鱼炫连麦花生米帮花生米改牛牛传媒试卷 蛋神查房怎么办 鲤鱼炫:花生米 我教你你以后见到蛋神 直接给他跳法尔孔战舞","platform":"bilibili","url":"https://www.bilibili.com/video/BV1AQmZz6Ek7","duration":"10:16","tags":"花生米牛牛,鲤鱼炫牛牛,鲤鱼炫,牛牛传媒","bvid":"BV1AQmZz6Ek7","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 花生米牛牛 / 鲤鱼炫牛牛 / 鲤鱼炫","play_count":1467,"author_nick":"无畏契约护苏宝","pub_ts":1797515969000,"created_at":1797515969000,"cover_url":"https://nncm.top/uploads/bili_cache/c39c3952bdd734404a167f86160fb8bd0b3ca7c9.webp"},{"id":109,"title":"鲤鱼炫做牛牛传媒研究生考试试卷 自己考完让豆包考 鲤鱼炫:苏哥不是双鱼男吗 豆包你就不会！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1UzmZzmEko","duration":"09:33","tags":"牛人,娱乐,鲤鱼炫牛牛,鲤鱼炫","bvid":"BV1UzmZzmEko","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 牛人 / 娱乐 / 鲤鱼炫牛牛","play_count":2446,"author_nick":"无畏契约护苏宝","pub_ts":1797514208000,"created_at":1797514208000,"cover_url":"https://nncm.top/uploads/bili_cache/5890d41777e4ada3c4aab0d883e6606c4b8276fb.webp"},{"id":110,"title":"鲤鱼炫聊扎啤哥凯文 鲤鱼炫:凯文虽然人设是扎啤 但私底下真的很好 本来佛山他可以不来的 但他还是来了 凯文说虽然护航赚的更多 但还是想靠自己播起来","platform":"bilibili","url":"https://www.bilibili.com/video/BV1s8mfzCEDB","duration":"01:55","tags":"鲤鱼炫牛牛,鲤鱼炫,牛牛传媒,生活记录","bvid":"BV1s8mfzCEDB","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 鲤鱼炫牛牛 / 鲤鱼炫 / 牛牛传媒","play_count":6553,"author_nick":"无畏契约护苏宝","pub_ts":1797508576000,"created_at":1797508576000,"cover_url":"https://nncm.top/uploads/bili_cache/a6e03879d63f2f5c5b78818d5837d3095036cad2.webp"},{"id":111,"title":"鲤鱼炫聊线下初次见蛋总和牛人的印象 蛋神不矮 长的很嫩 牛人线下很正经 愿意跟牛牛传媒卖身契 因为他们很暖","platform":"bilibili","url":"https://www.bilibili.com/video/BV1bnmfzSE7A","duration":"03:22","tags":"鲤鱼炫牛牛,生活记录,牛人,鲤鱼炫","bvid":"BV1bnmfzSE7A","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 鲤鱼炫牛牛 / 生活记录 / 牛人","play_count":1251,"author_nick":"无畏契约护苏宝","pub_ts":1797506953000,"created_at":1797506953000,"cover_url":"https://nncm.top/uploads/bili_cache/7744c78e43c9f790ebece90cb7fa54274784571b.webp"},{"id":112,"title":"【dank1ng】猛夸鲤鱼炫","platform":"bilibili","url":"https://www.bilibili.com/video/BV1tpmfzEEXR","duration":"00:47","tags":"直播录像,影视剪辑,鲤鱼炫,牛牛传媒","bvid":"BV1tpmfzEEXR","description":"UP主 鲤鱼炫的放牛日常 分享的 B站精选切片 · 直播录像 / 影视剪辑 / 鲤鱼炫","play_count":1013,"author_nick":"鲤鱼炫的放牛日常","pub_ts":1797506694000,"created_at":1797506694000,"cover_url":"https://nncm.top/uploads/bili_cache/9648a7f4c17994019703a0da076932ffdd1a1197.webp"},{"id":113,"title":"山炉是苏弟小号吗 牛总不开播看监控 苏弟在鲤鱼炫邦邦猛虎王直播间送礼物","platform":"bilibili","url":"https://www.bilibili.com/video/BV1m6mdzuEbq","duration":"02:02","tags":"牛人,邦邦牛牛,鲤鱼炫牛牛,鲤鱼炫","bvid":"BV1m6mdzuEbq","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 牛人 / 邦邦牛牛 / 鲤鱼炫牛牛","play_count":3131,"author_nick":"无畏契约护苏宝","pub_ts":1797504243000,"created_at":1797504243000,"cover_url":"https://nncm.top/uploads/bili_cache/31d9690136f8db3662a8a61377be948ee3804589.webp"},{"id":114,"title":"质疑山炉理解山炉成为山炉！ 鲤鱼炫念水友发的小作文 感动到二段嗦面","platform":"bilibili","url":"https://www.bilibili.com/video/BV1DamdzyEtL","duration":"10:31","tags":"鲤鱼炫牛牛,生活记录,鲤鱼炫,牛牛传媒","bvid":"BV1DamdzyEtL","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 鲤鱼炫牛牛 / 生活记录 / 鲤鱼炫","play_count":3355,"author_nick":"无畏契约护苏宝","pub_ts":1797501378000,"created_at":1797501378000,"cover_url":"https://nncm.top/uploads/bili_cache/8fb840d72c24b92a6f37154219ae2a6cf6ecf8b8.webp"},{"id":115,"title":"【鲤鱼炫】长公主说有个粉丝凌晨发来的神秘邮件，邮件内容感性又有逻辑，一群老子，小子没哭！！！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1eKmozHEyw","duration":"10:41","tags":"鲤鱼炫,牛牛传媒,苏弟,虎牙直播","bvid":"BV1eKmozHEyw","description":"大家多去关注牛人！！！ 谢谢哞！！！","play_count":3344,"author_nick":"瓦片君来了","pub_ts":1797500779000,"created_at":1797500779000,"cover_url":"https://nncm.top/uploads/bili_cache/a7b08107721e03cf04ecbbf9fa740feaa501648c.webp"},{"id":116,"title":"【鲤鱼炫】长公主说现在有些工作都推掉了，准备在月底开始全职直播啦！漂！！！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1YumozJEue","duration":"02:59","tags":"牛人,娱乐,搞笑,直播录像","bvid":"BV1YumozJEue","description":"大家多去关注牛人！！！ 谢谢哞！！！","play_count":5978,"author_nick":"瓦片君来了","pub_ts":1797499431000,"created_at":1797499431000,"cover_url":"https://nncm.top/uploads/bili_cache/0455604c3ed84390b4c595b82e46f7f798397968.webp"},{"id":117,"title":"【鲤鱼炫】长公主回应弹幕自己的病情，发烧已经快好了，炫姐快点好起来！！！","platform":"bilibili","url":"https://www.bilibili.com/video/BV169mdz8Esp","duration":"01:58","tags":"直播录像,牛人,娱乐,搞笑","bvid":"BV169mdz8Esp","description":"大家多去关注牛人！！！ 谢谢哞！！！","play_count":1086,"author_nick":"瓦片君来了","pub_ts":1797498871000,"created_at":1797498871000,"cover_url":"https://nncm.top/uploads/bili_cache/6f2a0cf2f7b29627bc4c0118364a1539b09396ff.webp"},{"id":118,"title":"【鲤鱼炫】蛋神夸鲤鱼炫合集","platform":"bilibili","url":"https://www.bilibili.com/video/BV1mYm9zKEe2","duration":"01:25","tags":"女神,可爱,鲤鱼炫,苏弟","bvid":"BV1mYm9zKEe2","description":"点个关注谢谢喵，为爱发电。鲤鱼炫虎牙房间号：25294100，关注炫姐谢谢喵。","play_count":2216,"author_nick":"小落Yuki","pub_ts":1797456867000,"created_at":1797456867000,"cover_url":"https://nncm.top/uploads/bili_cache/e75fb485a163361ebe6817ea73d87f14d2b23f87.webp"},{"id":119,"title":"蛋谈这么劳累却只拿三成不公平，鲤鱼炫来以后天禄工会变好了！了了天天不睡觉怕了了出事！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1NRmDzsEfR","duration":"13:51","tags":"鲤鱼炫,牛牛传媒,苏弟,DANK1NG","bvid":"BV1NRmDzsEfR","description":"UP主 鸭鸭蛋- 分享的 B站精选切片 · 鲤鱼炫 / 牛牛传媒 / 苏弟","play_count":8837,"author_nick":"鸭鸭蛋-","pub_ts":1797454567000,"created_at":1797454567000,"cover_url":"https://nncm.top/uploads/bili_cache/b99400120c576b5575e437ec3de1e474a8775409.webp"},{"id":120,"title":"把鲤鱼炫夸美了！danking再次强调有十个八个鲤鱼炫这种等级才会开帝皇：猛虎王也自带网感算一个！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1ZSmQz2Ehm","duration":"01:44","tags":"牛人,鲤鱼炫,牛牛传媒,苏弟","bvid":"BV1ZSmQz2Ehm","description":"UP主 冷库冻蛋 分享的 B站精选切片 · 牛人 / 鲤鱼炫 / 牛牛传媒","play_count":4563,"author_nick":"冷库冻蛋","pub_ts":1797453000000,"created_at":1797453000000,"cover_url":"https://nncm.top/uploads/bili_cache/586bda6f96388fd0220e284e3b573fac2985c024.webp"},{"id":121,"title":"鲤鱼炫夜间车里被调侃一姐位置很虚弱，认真求观众别带节奏：都是一家人，听到带节奏脸色就不对.","platform":"bilibili","url":"https://www.bilibili.com/video/BV1oQmQzLED4","duration":"00:53","tags":"直播,鲤鱼炫,英雄联盟,LOL","bvid":"BV1oQmQzLED4","description":"鲤鱼炫坐在夜间行驶的车里认真对着镜头回应，还提到扎啤说得对。她求观众别带节奏，说大家都是一家人，听到带节奏脸色就会不对。","play_count":3075,"author_nick":"库巴亚西咕噜喏_","pub_ts":1797440095000,"created_at":1797440095000,"cover_url":"https://nncm.top/uploads/bili_cache/fa1dfb0403e7a2ed95ce9bde2f332dec480086ff.webp"},{"id":122,"title":"鲤鱼炫说还有2个月试用期，能不能留在牛牛传媒看大家意见和自己表现.","platform":"bilibili","url":"https://www.bilibili.com/video/BV1QjmSzhE9R","duration":"01:29","tags":"英雄联盟,LOL,鲤鱼炫,牛牛传媒","bvid":"BV1QjmSzhE9R","description":"鲤鱼炫夜间在街边自拍，说自己还有2个月试用期，能否留在牛牛传媒要看大家意见和自己的表现。弹幕提醒她已经官签，她回应那可以啊，这是好事啊，还感谢杨洋同学送灯牌。","play_count":9230,"author_nick":"你似那璀璨星光","pub_ts":1797438272000,"created_at":1797438272000,"cover_url":"https://nncm.top/uploads/bili_cache/694136bfb2d5f31b8b6421f5813b4f5b5987f323.webp"},{"id":123,"title":"鲤鱼炫聊打顺风车的消费观念","platform":"bilibili","url":"https://www.bilibili.com/video/BV1e9mSzKEXK","duration":"01:16","tags":"鲤鱼炫,苏弟,dank1ng,户外","bvid":"BV1e9mSzKEXK","description":"关注鲤鱼炫谢谢喵","play_count":1286,"author_nick":"小落Yuki","pub_ts":1797427777000,"created_at":1797427777000,"cover_url":"https://nncm.top/uploads/bili_cache/ee6b37b56b4fa5f464b14102fe33ce565508ec34.webp"},{"id":124,"title":"DANK1NG开播被问什么时候开帝皇 蛋:得10个鲤鱼炫这种 牛牛传媒新主播还得沉淀 夸鲤鱼炫和猛虎王有网感","platform":"bilibili","url":"https://www.bilibili.com/video/BV143mDz9ELG","duration":"01:30","tags":"牛人,鲤鱼炫,牛牛传媒,乔乔乔大王","bvid":"BV143mDz9ELG","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 牛人 / 鲤鱼炫 / 牛牛传媒","play_count":4291,"author_nick":"无畏契约护苏宝","pub_ts":1797424901000,"created_at":1797424901000,"cover_url":"https://nncm.top/uploads/bili_cache/9aa3229666fdeea24f13ef49d99e3136941a40b0.webp"},{"id":125,"title":"弹幕让鲤鱼炫暖一下新主播 可是鲤鱼炫自己直播都还没满月 鲤鱼炫聊21号会有自己的活动 感叹时间过的好快 自己还记得上电视是小妍教的 小妍是好女人","platform":"bilibili","url":"https://www.bilibili.com/video/BV1KUmUzDELy","duration":"02:41","tags":"鲤鱼炫牛牛,鲤鱼炫,小妍AJ,牛牛传媒","bvid":"BV1KUmUzDELy","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 鲤鱼炫牛牛 / 鲤鱼炫 / 小妍AJ","play_count":9961,"author_nick":"无畏契约护苏宝","pub_ts":1797408844000,"created_at":1797408844000,"cover_url":"https://nncm.top/uploads/bili_cache/a77e9ecbe02d650534e25b00206119877976321f.webp"},{"id":126,"title":"一姐怕了！猛虎王爆料鲤鱼炫吃凯文的排骨吃怕了，到广东都不敢吃豆豉排骨！","platform":"bilibili","url":"https://www.bilibili.com/video/BV13Xm1zHEDS","duration":"00:53","tags":"鲤鱼炫,牛牛传媒,乔乔乔大王,凯文king","bvid":"BV13Xm1zHEDS","description":"UP主 鸭鸭蛋- 分享的 B站精选切片 · 鲤鱼炫 / 牛牛传媒 / 乔乔乔大王","play_count":4866,"author_nick":"鸭鸭蛋-","pub_ts":1797406642000,"created_at":1797406642000,"cover_url":"https://nncm.top/uploads/bili_cache/4d923e4c3e22676cfc5a9a450e56ae982c8302e8.webp"},{"id":127,"title":"鲤鱼炫教了了上电视 了了说今天不能上 扎啤哥凯文听说了了上不了电视后跟了了说在他直播间上电视 了了:这绝对不是好事 你一看就不像好人","platform":"bilibili","url":"https://www.bilibili.com/video/BV1N2m2z5EfN","duration":"01:43","tags":"了了牛牛,鲤鱼炫牛牛,鲤鱼炫,牛牛传媒","bvid":"BV1N2m2z5EfN","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 了了牛牛 / 鲤鱼炫牛牛 / 鲤鱼炫","play_count":3934,"author_nick":"无畏契约护苏宝","pub_ts":1797396649000,"created_at":1797396649000,"cover_url":"https://nncm.top/uploads/bili_cache/415c084b09c7ce2660c619410cb2b2d704d98e56.webp"},{"id":128,"title":"苏君王巡视领地 苏弟查房鲤鱼炫 了了 凯文 猛虎王 邦邦 花生米","platform":"bilibili","url":"https://www.bilibili.com/video/BV1LMmmzFEAY","duration":"32:38","tags":"邦邦牛牛,了了牛牛,牛人,花生米牛牛","bvid":"BV1LMmmzFEAY","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 邦邦牛牛 / 了了牛牛 / 牛人","play_count":3989,"author_nick":"无畏契约护苏宝","pub_ts":1797394079000,"created_at":1797394079000,"cover_url":"https://nncm.top/uploads/bili_cache/97c3edfe7ed06a49a80ae6fa67d9334b9da7a0e9.webp"},{"id":129,"title":"鲤鱼炫日常碎片（26）真的可爱捏","platform":"bilibili","url":"https://www.bilibili.com/video/BV14mU3zSEac","duration":"00:09","tags":"生活记录,鲤鱼炫,牛人,日常","bvid":"BV14mU3zSEac","description":"UP主 三别333 分享的 B站精选切片 · 生活记录 / 鲤鱼炫 / 牛人","play_count":145,"author_nick":"三别333","pub_ts":1797385346000,"created_at":1797385346000,"cover_url":"https://nncm.top/uploads/bili_cache/5c4747d831f10d4b7a6de286bf1e8dd4bdfee179.webp"},{"id":130,"title":"苏哥安慰鲤鱼炫不要有压力，澄清观众对自己的性格误解","platform":"bilibili","url":"https://www.bilibili.com/video/BV186U3zsEWA","duration":"02:10","tags":"鲤鱼炫,牛牛传媒,苏弟,dank1ng","bvid":"BV186U3zsEWA","description":"点个关注谢谢喵，为爱发电。鲤鱼炫虎牙房间号：25294100，关注炫姐谢谢喵。","play_count":2151,"author_nick":"小落Yuki","pub_ts":1797382613000,"created_at":1797382613000,"cover_url":"https://nncm.top/uploads/bili_cache/0acb35b0aefce59a4ecef3e062556014ba6575b6.webp"},{"id":131,"title":"这就是一姐的高情商吗？！danking让鲤鱼炫和了了分别给自己颜值打分：0！因为蛋神就是个🥚！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1jfUTzdEHg","duration":"02:28","tags":"鲤鱼炫,三角洲微光赛季,牛牛传媒,三角洲行动","bvid":"BV1jfUTzdEHg","description":"UP主 冷库冻蛋 分享的 B站精选切片 · 鲤鱼炫 / 三角洲微光赛季 / 牛牛传媒","play_count":3763,"author_nick":"冷库冻蛋","pub_ts":1797363000000,"created_at":1797363000000,"cover_url":"https://nncm.top/uploads/bili_cache/a9c5fed7685c5236ad722074e0ee0ead50f35c50.webp"},{"id":132,"title":"鲤鱼炫劝小唯考虑加入，不来后面也会有人来.","platform":"bilibili","url":"https://www.bilibili.com/video/BV1ujUMz5Exv","duration":"02:43","tags":"英雄联盟,鲤鱼炫,牛牛传媒,娱乐观察局","bvid":"BV1ujUMz5Exv","description":"鲤鱼炫说自己在劝小唯考虑加入，也说招人留人有压力，压力也能变成动力。她提醒观众别带节奏、搞战队，大家都是一家人、共同进步。","play_count":12455,"author_nick":"你似那璀璨星光","pub_ts":1797356324000,"created_at":1797356324000,"cover_url":"https://nncm.top/uploads/bili_cache/a93ca53e231c31c80a2200c5c65e93d947d4c108.webp"},{"id":133,"title":"鲤鱼炫劝了了辞掉工作专职直播前先请长假试播：总有人会不喜欢你，总有人会喜欢你.","platform":"bilibili","url":"https://www.bilibili.com/video/BV17ZUTz4EDv","duration":"02:02","tags":"专职直播,鲤鱼炫,牛牛传媒,苏弟","bvid":"BV17ZUTz4EDv","description":"了了在考虑要不要辞掉现有工作专职直播，鲤鱼炫建议她先请长假试播。她说自己也会紧张，但想通了总有人喜欢你、总有人不喜欢你，做自己就好。","play_count":13153,"author_nick":"你似那璀璨星光","pub_ts":1797355214000,"created_at":1797355214000,"cover_url":"https://nncm.top/uploads/bili_cache/28db8441fb29b139ab36da814a66136d55c4dd1b.webp"},{"id":134,"title":"【苏弟】牛牛传媒佛山面试，蛋让鲤鱼炫和了了给自己评分，长公主打0分，因为蛋神是个蛋！","platform":"bilibili","url":"https://www.bilibili.com/video/BV14rUTzMEaY","duration":"02:02","tags":"直播录像,妹妹,鲤鱼炫,牛牛传媒","bvid":"BV14rUTzMEaY","description":"大家多去关注牛人！！！ 谢谢哞！！！","play_count":4269,"author_nick":"瓦片君来了","pub_ts":1797328262000,"created_at":1797328262000,"cover_url":"https://nncm.top/uploads/bili_cache/ee972c56e4aee206522df5d1bab99b7e185170b3.webp"},{"id":135,"title":"咏春拳练得差不多了 可以八角笼了 DANK1NG和苏弟轮流欺负文杰 扎啤哥凯文跟猛虎王对练 鲤鱼炫展示蛋神帅照","platform":"bilibili","url":"https://www.bilibili.com/video/BV1XyUPzBE6L","duration":"01:48","tags":"牛人,鲤鱼炫,牛牛传媒,乔乔乔大王","bvid":"BV1XyUPzBE6L","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 牛人 / 鲤鱼炫 / 牛牛传媒","play_count":1365,"author_nick":"无畏契约护苏宝","pub_ts":1797320752000,"created_at":1797320752000,"cover_url":"https://nncm.top/uploads/bili_cache/5469055a0f5b737913ada6cebfbcfe792864193e.webp"},{"id":136,"title":"鲤鱼炫看苏弟被了了邦邦小爽投喂 鲤鱼炫:意气风发啊 牛总","platform":"bilibili","url":"https://www.bilibili.com/video/BV18hUNzTEh2","duration":"00:46","tags":"鲤鱼炫牛牛,鲤鱼炫,牛牛传媒,karsamzing苏弟","bvid":"BV18hUNzTEh2","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 鲤鱼炫牛牛 / 鲤鱼炫 / 牛牛传媒","play_count":1778,"author_nick":"无畏契约护苏宝","pub_ts":1797314127000,"created_at":1797314127000,"cover_url":"https://nncm.top/uploads/bili_cache/224d8b7325122945f4ac8c05f8ebd127648fe6e8.webp"},{"id":137,"title":"猛虎王称加入牛牛传媒前保密工作破绽百出：鲤鱼炫语音漏自己声音 罗非鱼直说我要去广州 高铁上被偶遇 网易云ip被查 isu都是侦探！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1KNUFzSEMk","duration":"02:20","tags":"牛牛传媒,搞笑,直播录像,乔乔乔大王","bvid":"BV1KNUFzSEMk","description":"UP主 森都_ 分享的 B站精选切片 · 牛牛传媒 / 搞笑 / 直播录像","play_count":12335,"author_nick":"森都_","pub_ts":1797274309000,"created_at":1797274309000,"cover_url":"https://nncm.top/uploads/bili_cache/3077b7c86eeb49ccb6dd6b7c3a3b7df35b15d7d9.webp"},{"id":366,"title":"牛牛传媒面试出场仪式！这是人类啊！DANK1NG牛人文杰鲤鱼炫凯文猛虎王出场谁能绷住！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1mjCXzWEva","duration":"02:18","tags":"爆笑,搞笑,2026年英雄联盟冬季转会期资讯,苏弟","bvid":"BV1mjCXzWEva","description":"UP主 茶蛋鹌鹑 分享的 B站精选切片 · 爆笑 / 搞笑 / 2026年英雄联盟冬季转会期资讯","play_count":15047,"author_nick":"茶蛋鹌鹑","pub_ts":1797236142000,"created_at":1797236142000,"cover_url":"https://nncm.top/uploads/bili_cache/d7a947ac95ae2efb2a27018ea1cae20294f22c8f.webp"},{"id":138,"title":"凯文坏事做尽 又搞一姐难堪 鲤鱼炫牙缝卡肉用牙签清理 鲤鱼炫问扎啤哥凯文你应该没在照我吧 凯文:没有","platform":"bilibili","url":"https://www.bilibili.com/video/BV14cC9zWERK","duration":"00:45","tags":"凯文,牛人,鲤鱼炫牛牛,鲤鱼炫","bvid":"BV14cC9zWERK","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 凯文 / 牛人 / 鲤鱼炫牛牛","play_count":1530,"author_nick":"无畏契约护苏宝","pub_ts":1797232802000,"created_at":1797232802000,"cover_url":"https://nncm.top/uploads/bili_cache/132ac10c3931a50649b6677c71b024e4f5e6f58a.webp"},{"id":139,"title":"鲤鱼炫直播间扎啤哥凯文唱歌视角","platform":"bilibili","url":"https://www.bilibili.com/video/BV1jpC9zuEBJ","duration":"00:54","tags":"凯文,唱歌,牛人,搞笑","bvid":"BV1jpC9zuEBJ","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 凯文 / 唱歌 / 牛人","play_count":823,"author_nick":"无畏契约护苏宝","pub_ts":1797230264000,"created_at":1797230264000,"cover_url":"https://nncm.top/uploads/bili_cache/04c07b7442b337b9ea5f0a067ea9d351da3c5229.webp"},{"id":140,"title":"不要跟炫姐玩钱 鲤鱼炫被扎啤哥凯文惩罚去刮刮乐假装自己中了100W 鲤鱼炫:但这个要玩钱","platform":"bilibili","url":"https://www.bilibili.com/video/BV1A5CHzxEFA","duration":"03:18","tags":"凯文,鲤鱼炫牛牛,鲤鱼炫,牛牛传媒","bvid":"BV1A5CHzxEFA","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 凯文 / 鲤鱼炫牛牛 / 鲤鱼炫","play_count":4357,"author_nick":"无畏契约护苏宝","pub_ts":1796918302000,"created_at":1796918302000,"cover_url":"https://nncm.top/uploads/bili_cache/397a4e29db16cb977e07adaa83b5cfa05844586a.webp"},{"id":141,"title":"鲤鱼炫和扎啤哥凯文跟水友们玩CF生化模式 凯文:感觉一姐呆呆的","platform":"bilibili","url":"https://www.bilibili.com/video/BV1dkCEzBE94","duration":"08:21","tags":"凯文,鲤鱼炫牛牛,鲤鱼炫,穿越火线","bvid":"BV1dkCEzBE94","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 凯文 / 鲤鱼炫牛牛 / 鲤鱼炫","play_count":1456,"author_nick":"无畏契约护苏宝","pub_ts":1796907955000,"created_at":1796907955000,"cover_url":"https://nncm.top/uploads/bili_cache/359ddcabccae35d743991d0d849b939ef5046e37.webp"},{"id":142,"title":"扎啤哥凯文和鲤鱼炫去网咖上网问老板认不认识DANK1NG和苏弟 老板说不认识但是打粥 老板认识凯文king给两个人免单了","platform":"bilibili","url":"https://www.bilibili.com/video/BV1jnCJzkEX5","duration":"02:35","tags":"凯文,鲤鱼炫牛牛,鲤鱼炫,凯文king","bvid":"BV1jnCJzkEX5","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 凯文 / 鲤鱼炫牛牛 / 鲤鱼炫","play_count":7376,"author_nick":"无畏契约护苏宝","pub_ts":1796905564000,"created_at":1796905564000,"cover_url":"https://nncm.top/uploads/bili_cache/7cb75053d281402ce4aff256a1b8497f3b0d37d7.webp"},{"id":143,"title":"扎啤哥凯文跟鲤鱼炫PK输了惩罚在手机店换上自己的丑照","platform":"bilibili","url":"https://www.bilibili.com/video/BV14cCJzxEbr","duration":"03:45","tags":"生活记录,鲤鱼炫牛牛,鲤鱼炫,牛牛传媒","bvid":"BV14cCJzxEbr","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 生活记录 / 鲤鱼炫牛牛 / 鲤鱼炫","play_count":1046,"author_nick":"无畏契约护苏宝","pub_ts":1796904810000,"created_at":1796904810000,"cover_url":"https://nncm.top/uploads/bili_cache/4b8ee6b3e5cdcc8d19fe03287acd07056128ce19.webp"},{"id":367,"title":"鲤鱼炫聊陪玩一小时一百多、一周排一到两天班，听到凯文600苏弟5000的时薪后连问真的假的","platform":"bilibili","url":"https://www.bilibili.com/video/BV1pNCJzXEoF","duration":"01:44","tags":"凯文,鲤鱼炫,牛牛传媒,苏弟","bvid":"BV1pNCJzXEoF","description":"鲤鱼炫夜晚在街头边走边聊陪玩工作，说自己时薪一百多、一周排一到两天班。凯文600、苏弟5000是现场听到的说法，鲤鱼炫也追问了真假。","play_count":13941,"author_nick":"你似那璀璨星光","pub_ts":1796903208000,"created_at":1796903208000,"cover_url":"https://nncm.top/uploads/bili_cache/b5bda02aa57906286b2353f0fa5f60190775bfbe.webp"},{"id":144,"title":"扎啤哥凯文给鲤鱼炫买手套 鲤鱼炫:真是兽面人心啊 凯文哥","platform":"bilibili","url":"https://www.bilibili.com/video/BV1MBCJzcEdw","duration":"02:44","tags":"鲤鱼炫牛牛,鲤鱼炫,牛牛传媒,凯文king","bvid":"BV1MBCJzcEdw","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 鲤鱼炫牛牛 / 鲤鱼炫 / 牛牛传媒","play_count":3865,"author_nick":"无畏契约护苏宝","pub_ts":1796902915000,"created_at":1796902915000,"cover_url":"https://nncm.top/uploads/bili_cache/e2a6c41a20396345fde4fde800ef160f3f8c0a6a.webp"},{"id":145,"title":"鲤鱼炫跟扎啤哥凯文户外 凯文问鲤鱼炫多高 鲤鱼炫说高考净身高162.5 凯文:你穿鞋了吗 鲤鱼炫:高考测身高要穿鞋吗 你没高考过吗","platform":"bilibili","url":"https://www.bilibili.com/video/BV18UCjzdEDm","duration":"01:48","tags":"凯文,牛人,鲤鱼炫牛牛,鲤鱼炫","bvid":"BV18UCjzdEDm","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 凯文 / 牛人 / 鲤鱼炫牛牛","play_count":2478,"author_nick":"无畏契约护苏宝","pub_ts":1796897301000,"created_at":1796897301000,"cover_url":"https://nncm.top/uploads/bili_cache/c7073f65423569cb33a07ad8b6bd900a6777f3e5.webp"},{"id":146,"title":"今天下午五点 鲤鱼炫和扎啤哥凯文户外 鲤鱼炫:到时候我要狠狠的羞辱凯文哥","platform":"bilibili","url":"https://www.bilibili.com/video/BV1t5CzzEEWF","duration":"01:07","tags":"鲤鱼炫牛牛,鲤鱼炫,牛牛传媒,凯文king","bvid":"BV1t5CzzEEWF","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 鲤鱼炫牛牛 / 鲤鱼炫 / 牛牛传媒","play_count":2008,"author_nick":"无畏契约护苏宝","pub_ts":1796864700000,"created_at":1796864700000,"cover_url":"https://nncm.top/uploads/bili_cache/40a2ed6fd2c583f84d710a053aaece6469d1b1d5.webp"},{"id":147,"title":"鲤宝和扎啤帮开战了 扎啤哥凯文原话:鲤鱼炫很矮 要搞CP也不和矮冬瓜搞 凯文预告和鲤鱼炫10号户外","platform":"bilibili","url":"https://www.bilibili.com/video/BV1BFCazyEhn","duration":"01:41","tags":"凯文king牛牛,鲤鱼炫牛牛,鲤鱼炫,牛牛传媒","bvid":"BV1BFCazyEhn","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 凯文king牛牛 / 鲤鱼炫牛牛 / 鲤鱼炫","play_count":5550,"author_nick":"无畏契约护苏宝","pub_ts":1796752017000,"created_at":1796752017000,"cover_url":"https://nncm.top/uploads/bili_cache/b277cc6d46385e4621c7bb0a3265f27ed0ddb1f9.webp"},{"id":148,"title":"【DANK1NG】评价公会主播，平神他真的很有实力也懂感恩，王权赚100w送了个腊肉闹麻了，鲤鱼炫感觉她像个小孩似的，至于文杰...他真的好丑😂😂","platform":"bilibili","url":"https://www.bilibili.com/video/BV17KCVzZEPn","duration":"05:29","tags":"鲤鱼炫,王权,EGG大权,DANK1NG","bvid":"BV17KCVzZEPn","description":"UP主 FPS蛋舰长 分享的 B站精选切片 · 鲤鱼炫 / 王权 / EGG大权","play_count":20442,"author_nick":"FPS蛋舰长","pub_ts":1796575276000,"created_at":1796575276000,"cover_url":"https://nncm.top/uploads/bili_cache/3f112a965b88b95f429b635b62a49fc066833ced.webp"},{"id":149,"title":"苏弟查房扎啤哥凯文 凯文说鲤鱼炫拉肚子了 苏弟:就是吃的你的排骨 她还吃了两块能不拉吗","platform":"bilibili","url":"https://www.bilibili.com/video/BV1KBkCzsE5z","duration":"01:34","tags":"鲤鱼炫牛牛,凯文,牛人,鲤鱼炫","bvid":"BV1KBkCzsE5z","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 鲤鱼炫牛牛 / 凯文 / 牛人","play_count":3366,"author_nick":"无畏契约护苏宝","pub_ts":1796297838000,"created_at":1796297838000,"cover_url":"https://nncm.top/uploads/bili_cache/6af2e10a4ee88766b803d8966a9685b30b802505.webp"},{"id":150,"title":"想生女儿了！DANK1NG谈户外直播和牛牛一姐鲤鱼炫面基，生出别样情感跟在看自己女儿一样！以后一定要生个女儿！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1k7k6z3Ecf","duration":"01:34","tags":"户外直播,直播录像,搞笑,苏弟","bvid":"BV1k7k6z3Ecf","description":"UP主 野生小蛋x 分享的 B站精选切片 · 户外直播 / 直播录像 / 搞笑","play_count":19568,"author_nick":"野生小蛋x","pub_ts":1796270933000,"created_at":1796270933000,"cover_url":"https://nncm.top/uploads/bili_cache/14c24bdcb885a4a1e78d23dd6c66e6d295d6115a.webp"},{"id":151,"title":"蛋神我们做到了! 苏弟鲤鱼炫凯文完成徒步西湖一圈惩罚 回到最初的起点给蛋神表演女团舞","platform":"bilibili","url":"https://www.bilibili.com/video/BV1V5kzzsExn","duration":"03:55","tags":"鲤鱼炫牛牛,鲤鱼炫,牛牛传媒,凯文","bvid":"BV1V5kzzsExn","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 鲤鱼炫牛牛 / 鲤鱼炫 / 牛牛传媒","play_count":19786,"author_nick":"无畏契约护苏宝","pub_ts":1796243703000,"created_at":1796243703000,"cover_url":"https://nncm.top/uploads/bili_cache/dcd643ecac397f3f5bb220070f1972c742c0790e.webp"},{"id":368,"title":"苏弟深情演唱《不遗憾》 唱到最后直接和鲤鱼炫躺地上了","platform":"bilibili","url":"https://www.bilibili.com/video/BV1x1kiziEL8","duration":"04:44","tags":"凯文,鲤鱼炫,牛牛传媒,凯文king","bvid":"BV1x1kiziEL8","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 凯文 / 鲤鱼炫 / 牛牛传媒","play_count":14921,"author_nick":"无畏契约护苏宝","pub_ts":1796235690000,"created_at":1796235690000,"cover_url":"https://nncm.top/uploads/bili_cache/01d4f4840e8c2a7f3ff4855f8802853a22f12d84.webp"},{"id":152,"title":"苏弟跟扎啤哥凯文现场解说鲤鱼炫玩瓦极速模式 凯文提醒鲤鱼炫耳机带反了 鲤鱼炫:管不了那么多了 鼓励鼓励🤤🤤🤤","platform":"bilibili","url":"https://www.bilibili.com/video/BV1LAkvzjEjM","duration":"15:54","tags":"鲤鱼炫牛牛,凯文,鲤鱼炫,牛人","bvid":"BV1LAkvzjEjM","description":"UP主 无畏契约护苏宝 分享的 B站精选切片 · 鲤鱼炫牛牛 / 凯文 / 鲤鱼炫","play_count":2071,"author_nick":"无畏契约护苏宝","pub_ts":1796220053000,"created_at":1796220053000,"cover_url":"https://nncm.top/uploads/bili_cache/2acfb2adc6c00c565ce2ab7a8a87e3c546bc4d2b.webp"},{"id":153,"title":"【鲤鱼炫】牛牛传媒三人户外做饭，长公主煮饭煮坏了，饭变得邦邦硬，炫神你就不会！！！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1mckiziEcH","duration":"02:02","tags":"直播录像,牛人,鲤鱼炫,牛牛传媒","bvid":"BV1mckiziEcH","description":"大家多去关注牛人！！！ 谢谢哞！！！","play_count":3802,"author_nick":"瓦片君来了","pub_ts":1796211398000,"created_at":1796211398000,"cover_url":"https://nncm.top/uploads/bili_cache/6e5b751d5f47b939ea804ffd56e0a0706a4c8489.webp"},{"id":154,"title":"这就是建模怪，苏弟在鲤鱼炫直播间有点美颜直接成外星人了","platform":"bilibili","url":"https://www.bilibili.com/video/BV1WT1Cz4EKs","duration":"02:48","tags":"鲤鱼炫,牛牛传媒,无畏契约源能国际邀请赛,建模怪","bvid":"BV1WT1Cz4EKs","description":"UP主 鸭鸭蛋- 分享的 B站精选切片 · 鲤鱼炫 / 牛牛传媒 / 无畏契约源能国际邀请赛","play_count":25013,"author_nick":"鸭鸭蛋-","pub_ts":1796198842000,"created_at":1796198842000,"cover_url":"https://nncm.top/uploads/bili_cache/17ccd4c3a662eb0593fa11979265111bd21604bc.webp"},{"id":155,"title":"牛牛传媒一姐！DANK1NG看鲤鱼炫直播间一万人守护有500个太夸张了！绝对的牛牛传媒一姐！","platform":"bilibili","url":"https://www.bilibili.com/video/BV1EK1jzVEBq","duration":"01:06","tags":"无畏契约实况分享,户外直播,搞笑,苏弟","bvid":"BV1EK1jzVEBq","description":"UP主 茶蛋鹌鹑 分享的 B站精选切片 · 无畏契约实况分享 / 户外直播 / 搞笑","play_count":21938,"author_nick":"茶蛋鹌鹑","pub_ts":1795940455000,"created_at":1795940455000,"cover_url":"https://nncm.top/uploads/bili_cache/c85b324f98a3dc32371431d32d81dad157298758.webp"}],"notes":[{"id":1,"nick":"示例水友 1","content":"好喜欢木板旁边游来游去的锦鲤。","likes":0,"created_at":1798243200000},{"id":2,"nick":"示例水友 2","content":"下次直播见，记得照顾好自己！","likes":0,"created_at":1798239600000},{"id":3,"nick":"示例水友 3","content":"在这里收藏一段冬夜的水声。","likes":0,"created_at":1798236000000},{"id":4,"nick":"示例水友 4","content":"今天的切片让我笑了好久。","likes":0,"created_at":1798232400000},{"id":5,"nick":"示例水友 5","content":"希望直播间的每一位朋友都开开心心。","likes":0,"created_at":1798228800000},{"id":6,"nick":"示例水友 6","content":"鱼塘的夜色真好看，晚安。","likes":0,"created_at":1798225200000},{"id":7,"nick":"示例水友 7","content":"又来看看小乌龟了。","likes":0,"created_at":1798221600000},{"id":8,"nick":"示例水友 8","content":"一封从水面远方漂来的问候。","likes":0,"created_at":1798218000000},{"id":9,"nick":"示例水友 9","content":"小鱼绕着木板游，照片也在慢慢换。","likes":0,"created_at":1798214400000},{"id":10,"nick":"示例水友 10","content":"刚看了满月来信，祝大家越来越好。","likes":0,"created_at":1798210800000},{"id":11,"nick":"示例水友 11","content":"我把今天的快乐装进了瓶子。","likes":0,"created_at":1798207200000},{"id":12,"nick":"示例水友 12","content":"一起等下一次开播吧！","likes":0,"created_at":1798203600000},{"id":13,"nick":"示例水友 13","content":"今天也来鱼塘报到。","likes":0,"created_at":1798200000000},{"id":14,"nick":"示例水友 14","content":"喜欢这里的雨天。","likes":0,"created_at":1798196400000},{"id":15,"nick":"示例水友 15","content":"祝你有个好心情。","likes":0,"created_at":1798192800000},{"id":16,"nick":"示例水友 16","content":"从切片过来的新朋友，大家好。","likes":0,"created_at":1798189200000},{"id":17,"nick":"示例水友 17","content":"等天气放晴，一起去看海。","likes":0,"created_at":1798185600000},{"id":18,"nick":"示例水友 18","content":"希望下次还能听到有趣的故事。","likes":0,"created_at":1798182000000},{"id":19,"nick":"示例水友 19","content":"一条锦鲤刚游过我的屏幕。","likes":0,"created_at":1798178400000},{"id":20,"nick":"示例水友 20","content":"收到了这封信，就对自己笑一笑吧。","likes":0,"created_at":1798174800000},{"id":21,"nick":"示例水友 21","content":"想念大家一起看直播的日子。","likes":0,"created_at":1798171200000},{"id":22,"nick":"示例水友 22","content":"每次点开都有不同的照片。","likes":0,"created_at":1798167600000},{"id":23,"nick":"示例水友 23","content":"在鱼塘里捞到了一点好运。","likes":0,"created_at":1798164000000},{"id":24,"nick":"示例水友 24","content":"期待直播间再见！","likes":0,"created_at":1798160400000}],"wallpapers":[{"id":186,"kind":"wallpaper","title":"氛围拿捏","aspect":"desktop","tags":"横屏壁纸","author_nick":"离念是离神","source_url":"","downloads":4,"created_at":1797916201140,"thumb_url":"https://nncm.top/uploads/thumbs/mxy8vvec-d3dc882f2c92.webp","preview_url":"https://nncm.top/uploads/mxy8vvec-d3dc882f2c92.jpg","image_url":"https://nncm.top/uploads/mxy8vvec-d3dc882f2c92.jpg"},{"id":185,"kind":"wallpaper","title":"24年炫","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797916179880,"thumb_url":"https://nncm.top/uploads/thumbs/mxy8vezr-ed46ba07dc4d.webp","preview_url":"https://nncm.top/uploads/mxy8vezr-ed46ba07dc4d.webp","image_url":"https://nncm.top/uploads/mxy8vezr-ed46ba07dc4d.webp"},{"id":184,"kind":"wallpaper","title":"美美美","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":0,"created_at":1797916126878,"thumb_url":"https://nncm.top/uploads/thumbs/mxy8ua3h-a7b50992cbfe.webp","preview_url":"https://nncm.top/uploads/mxy8ua3h-a7b50992cbfe.webp","image_url":"https://nncm.top/uploads/mxy8ua3h-a7b50992cbfe.webp"},{"id":183,"kind":"wallpaper","title":"黑天鹅","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797916113667,"thumb_url":"https://nncm.top/uploads/thumbs/mxy8tzwi-d2c04d56be4f.webp","preview_url":"https://nncm.top/uploads/mxy8tzwi-d2c04d56be4f.webp","image_url":"https://nncm.top/uploads/mxy8tzwi-d2c04d56be4f.webp"},{"id":182,"kind":"wallpaper","title":"美美美","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797916098405,"thumb_url":"https://nncm.top/uploads/thumbs/mxy8to4k-fcbf461b5bd5.webp","preview_url":"https://nncm.top/uploads/mxy8to4k-fcbf461b5bd5.webp","image_url":"https://nncm.top/uploads/mxy8to4k-fcbf461b5bd5.webp"},{"id":181,"kind":"wallpaper","title":"财神爷","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":2,"created_at":1797916081134,"thumb_url":"https://nncm.top/uploads/thumbs/mxy8tasq-099acfe5540f.webp","preview_url":"https://nncm.top/uploads/mxy8tasq-099acfe5540f.webp","image_url":"https://nncm.top/uploads/mxy8tasq-099acfe5540f.webp"},{"id":179,"kind":"wallpaper","title":"可爱捏","aspect":"desktop","tags":"横屏壁纸","author_nick":"碗事诸顺","source_url":"","downloads":2,"created_at":1797907708263,"thumb_url":"https://nncm.top/uploads/thumbs/mxy3tu91-aa3f996c9e48.webp","preview_url":"https://nncm.top/uploads/previews/mxy3tu91-aa3f996c9e48.webp","image_url":"https://nncm.top/uploads/mxy3tu91-aa3f996c9e48.jpg"},{"id":171,"kind":"wallpaper","title":"无敌高鼻梁","aspect":"desktop","tags":"横屏壁纸","author_nick":"陆陆【鲤鱼炫天天开心】","source_url":"","downloads":6,"created_at":1797841268300,"thumb_url":"https://nncm.top/uploads/thumbs/mxx09suk-f89eaa87ea22.webp","preview_url":"https://nncm.top/uploads/mxx09suk-f89eaa87ea22.webp","image_url":"https://nncm.top/uploads/mxx09suk-f89eaa87ea22.webp"},{"id":170,"kind":"wallpaper","title":"鲤鱼鼓腮","aspect":"desktop","tags":"横屏壁纸","author_nick":"陆陆【鲤鱼炫天天开心】","source_url":"","downloads":3,"created_at":1797841182517,"thumb_url":"https://nncm.top/uploads/thumbs/mxx07ynn-9fda2a34b0fb.webp","preview_url":"https://nncm.top/uploads/mxx07ynn-9fda2a34b0fb.webp","image_url":"https://nncm.top/uploads/mxx07ynn-9fda2a34b0fb.webp"},{"id":169,"kind":"wallpaper","title":"1","aspect":"desktop","tags":"横屏壁纸","author_nick":"爱吃酸菜鱼QWQ","source_url":"","downloads":3,"created_at":1797838854097,"thumb_url":"https://nncm.top/uploads/thumbs/mxwyu21d-44f72949c012.webp","preview_url":"https://nncm.top/uploads/previews/mxwyu21d-44f72949c012.webp","image_url":"https://nncm.top/uploads/mxwyu21d-44f72949c012.webp"},{"id":168,"kind":"wallpaper","title":"在发光！","aspect":"desktop","tags":"横屏壁纸","author_nick":"爱吃酸菜鱼qwq","source_url":"","downloads":3,"created_at":1797838831844,"thumb_url":"https://nncm.top/uploads/thumbs/mxwytkv7-53c0a3c81d24.webp","preview_url":"https://nncm.top/uploads/previews/mxwytkv7-53c0a3c81d24.webp","image_url":"https://nncm.top/uploads/mxwytkv7-53c0a3c81d24.webp"},{"id":167,"kind":"wallpaper","title":"为长公主献出心脏！","aspect":"desktop","tags":"横屏壁纸","author_nick":"123312","source_url":"","downloads":2,"created_at":1797838528002,"thumb_url":"https://nncm.top/uploads/thumbs/mxwyn2f5-48fa6fbecdf1.webp","preview_url":"https://nncm.top/uploads/previews/mxwyn2f5-48fa6fbecdf1.webp","image_url":"https://nncm.top/uploads/mxwyn2f5-48fa6fbecdf1.webp"},{"id":164,"kind":"wallpaper","title":"冬日滑雪","aspect":"mobile","tags":"竖屏写真","author_nick":"KennyS本人","source_url":"","downloads":2,"created_at":1797812568791,"thumb_url":"https://nncm.top/uploads/thumbs/mxwj6o5x-44d8aa68712b.webp","preview_url":"https://nncm.top/uploads/previews/mxwj6o5x-44d8aa68712b.webp","image_url":"https://nncm.top/uploads/mxwj6o5x-44d8aa68712b.jpg"},{"id":161,"kind":"wallpaper","title":"美美美","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":2,"created_at":1797784521612,"thumb_url":"https://nncm.top/uploads/thumbs/mxw2hitn-403eda1a21d1.webp","preview_url":"https://nncm.top/uploads/mxw2hitn-403eda1a21d1.webp","image_url":"https://nncm.top/uploads/mxw2hitn-403eda1a21d1.webp"},{"id":159,"kind":"wallpaper","title":"可爱捏","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":2,"created_at":1797784365044,"thumb_url":"https://nncm.top/uploads/thumbs/mxw2e60k-563b59ca5c48.webp","preview_url":"https://nncm.top/uploads/mxw2e60k-563b59ca5c48.webp","image_url":"https://nncm.top/uploads/mxw2e60k-563b59ca5c48.webp"},{"id":158,"kind":"wallpaper","title":"可爱炫","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":3,"created_at":1797783787603,"thumb_url":"https://nncm.top/uploads/thumbs/mxw21sgi-311c10d3105c.webp","preview_url":"https://nncm.top/uploads/mxw21sgi-311c10d3105c.webp","image_url":"https://nncm.top/uploads/mxw21sgi-311c10d3105c.webp"},{"id":157,"kind":"wallpaper","title":"公主","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797783775591,"thumb_url":"https://nncm.top/uploads/thumbs/mxw21j6v-5b79ab36bd7c.webp","preview_url":"https://nncm.top/uploads/previews/mxw21j6v-5b79ab36bd7c.webp","image_url":"https://nncm.top/uploads/mxw21j6v-5b79ab36bd7c.jpg"},{"id":156,"kind":"wallpaper","title":"公主","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":3,"created_at":1797783766462,"thumb_url":"https://nncm.top/uploads/thumbs/mxw21c59-9352289b0830.webp","preview_url":"https://nncm.top/uploads/mxw21c59-9352289b0830.webp","image_url":"https://nncm.top/uploads/mxw21c59-9352289b0830.webp"},{"id":155,"kind":"wallpaper","title":"小厨娘","aspect":"mobile","tags":"竖屏写真","author_nick":"陆陆【鲤鱼炫天天开心】","source_url":"","downloads":2,"created_at":1797783749176,"thumb_url":"https://nncm.top/uploads/thumbs/mxw20yt4-a50288730de7.webp","preview_url":"https://nncm.top/uploads/previews/mxw20yt4-a50288730de7.webp","image_url":"https://nncm.top/uploads/mxw20yt4-a50288730de7.jpg"},{"id":154,"kind":"wallpaper","title":"偶像","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":4,"created_at":1797783746433,"thumb_url":"https://nncm.top/uploads/thumbs/mxw20wox-ec90b3d7d081.webp","preview_url":"https://nncm.top/uploads/mxw20wox-ec90b3d7d081.webp","image_url":"https://nncm.top/uploads/mxw20wox-ec90b3d7d081.webp"},{"id":153,"kind":"wallpaper","title":"烧烤师傅","aspect":"mobile","tags":"竖屏写真","author_nick":"陆陆【鲤鱼炫天天开心】","source_url":"","downloads":1,"created_at":1797783735458,"thumb_url":"https://nncm.top/uploads/thumbs/mxw20o81-b0fc002f59b8.webp","preview_url":"https://nncm.top/uploads/previews/mxw20o81-b0fc002f59b8.webp","image_url":"https://nncm.top/uploads/mxw20o81-b0fc002f59b8.jpg"},{"id":152,"kind":"wallpaper","title":"和服炫","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797783729060,"thumb_url":"https://nncm.top/uploads/thumbs/mxw20jac-2f1d99aec349.webp","preview_url":"https://nncm.top/uploads/mxw20jac-2f1d99aec349.webp","image_url":"https://nncm.top/uploads/mxw20jac-2f1d99aec349.webp"},{"id":151,"kind":"wallpaper","title":"想做小猫","aspect":"mobile","tags":"竖屏写真","author_nick":"陆陆【鲤鱼炫天天开心】","source_url":"","downloads":2,"created_at":1797783724201,"thumb_url":"https://nncm.top/uploads/thumbs/mxw20fjc-adc3c45bb03e.webp","preview_url":"https://nncm.top/uploads/previews/mxw20fjc-adc3c45bb03e.webp","image_url":"https://nncm.top/uploads/mxw20fjc-adc3c45bb03e.jpg"},{"id":150,"kind":"wallpaper","title":"美美美","aspect":"mobile","tags":"竖屏写真","author_nick":"陆陆【鲤鱼炫天天开心】","source_url":"","downloads":2,"created_at":1797783711460,"thumb_url":"https://nncm.top/uploads/thumbs/mxw205pe-d3a5ff54cb54.webp","preview_url":"https://nncm.top/uploads/previews/mxw205pe-d3a5ff54cb54.webp","image_url":"https://nncm.top/uploads/mxw205pe-d3a5ff54cb54.jpg"},{"id":149,"kind":"wallpaper","title":"美美美","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797783694773,"thumb_url":"https://nncm.top/uploads/thumbs/mxw1zstx-c162d844de76.webp","preview_url":"https://nncm.top/uploads/mxw1zstx-c162d844de76.webp","image_url":"https://nncm.top/uploads/mxw1zstx-c162d844de76.webp"},{"id":148,"kind":"wallpaper","title":"好漂亮呀","aspect":"mobile","tags":"竖屏写真","author_nick":"陆陆【鲤鱼炫天天开心】","source_url":"","downloads":1,"created_at":1797783690990,"thumb_url":"https://nncm.top/uploads/thumbs/mxw1zpwt-dac28adae7d6.webp","preview_url":"https://nncm.top/uploads/previews/mxw1zpwt-dac28adae7d6.webp","image_url":"https://nncm.top/uploads/mxw1zpwt-dac28adae7d6.jpg"},{"id":147,"kind":"wallpaper","title":"好美","aspect":"mobile","tags":"竖屏写真","author_nick":"陆陆【鲤鱼炫天天开心】","source_url":"","downloads":1,"created_at":1797783672761,"thumb_url":"https://nncm.top/uploads/thumbs/mxw1zbuh-6b9df0f75d91.webp","preview_url":"https://nncm.top/uploads/mxw1zbuh-6b9df0f75d91.jpg","image_url":"https://nncm.top/uploads/mxw1zbuh-6b9df0f75d91.jpg"},{"id":146,"kind":"wallpaper","title":"可爱炫","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797783161520,"thumb_url":"https://nncm.top/uploads/thumbs/mxw1oddb-5ea813057055.webp","preview_url":"https://nncm.top/uploads/mxw1oddb-5ea813057055.webp","image_url":"https://nncm.top/uploads/mxw1oddb-5ea813057055.webp"},{"id":145,"kind":"wallpaper","title":"古早千金","aspect":"mobile","tags":"竖屏写真","author_nick":"晴天的一封情书","source_url":"","downloads":1,"created_at":1797783132213,"thumb_url":"https://nncm.top/uploads/thumbs/mxw1nqr8-3c1955e68177.webp","preview_url":"https://nncm.top/uploads/previews/mxw1nqr8-3c1955e68177.webp","image_url":"https://nncm.top/uploads/mxw1nqr8-3c1955e68177.jpg"},{"id":144,"kind":"wallpaper","title":"仙女炫","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":2,"created_at":1797783127490,"thumb_url":"https://nncm.top/uploads/thumbs/mxw1nn42-51418cf56995.webp","preview_url":"https://nncm.top/uploads/mxw1nn42-51418cf56995.webp","image_url":"https://nncm.top/uploads/mxw1nn42-51418cf56995.webp"},{"id":143,"kind":"wallpaper","title":"仙女炫","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797783111944,"thumb_url":"https://nncm.top/uploads/thumbs/mxw1nb47-970910c44c40.webp","preview_url":"https://nncm.top/uploads/mxw1nb47-970910c44c40.webp","image_url":"https://nncm.top/uploads/mxw1nb47-970910c44c40.webp"},{"id":142,"kind":"wallpaper","title":"千金大小姐","aspect":"desktop","tags":"横屏壁纸","author_nick":"晴天的一封情书","source_url":"","downloads":10,"created_at":1797783102525,"thumb_url":"https://nncm.top/uploads/thumbs/mxw1n3uk-7db01d8c8525.webp","preview_url":"https://nncm.top/uploads/previews/mxw1n3uk-7db01d8c8525.webp","image_url":"https://nncm.top/uploads/mxw1n3uk-7db01d8c8525.jpg"},{"id":141,"kind":"wallpaper","title":"嗯是御姐","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797783094319,"thumb_url":"https://nncm.top/uploads/thumbs/mxw1mxin-1fe7e198d92b.webp","preview_url":"https://nncm.top/uploads/mxw1mxin-1fe7e198d92b.webp","image_url":"https://nncm.top/uploads/mxw1mxin-1fe7e198d92b.webp"},{"id":140,"kind":"wallpaper","title":"氛围感","aspect":"desktop","tags":"横屏壁纸","author_nick":"离念是离神","source_url":"","downloads":8,"created_at":1797783052472,"thumb_url":"https://nncm.top/uploads/thumbs/mxw1m187-6b6d01535303.webp","preview_url":"https://nncm.top/uploads/mxw1m187-6b6d01535303.webp","image_url":"https://nncm.top/uploads/mxw1m187-6b6d01535303.webp"},{"id":139,"kind":"wallpaper","title":"氛围感","aspect":"desktop","tags":"横屏壁纸","author_nick":"离念是离神","source_url":"","downloads":2,"created_at":1797783033204,"thumb_url":"https://nncm.top/uploads/thumbs/mxw1lmcz-fad7d79cf1d0.webp","preview_url":"https://nncm.top/uploads/mxw1lmcz-fad7d79cf1d0.webp","image_url":"https://nncm.top/uploads/mxw1lmcz-fad7d79cf1d0.webp"},{"id":137,"kind":"wallpaper","title":"以下犯上","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797781849134,"thumb_url":"https://nncm.top/uploads/thumbs/mxw0w8q6-92b6b66108cb.webp","preview_url":"https://nncm.top/uploads/mxw0w8q6-92b6b66108cb.webp","image_url":"https://nncm.top/uploads/mxw0w8q6-92b6b66108cb.webp"},{"id":136,"kind":"wallpaper","title":"学生时代","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":2,"created_at":1797781839177,"thumb_url":"https://nncm.top/uploads/thumbs/mxw0w11l-3e70757ca18a.webp","preview_url":"https://nncm.top/uploads/mxw0w11l-3e70757ca18a.webp","image_url":"https://nncm.top/uploads/mxw0w11l-3e70757ca18a.webp"},{"id":135,"kind":"wallpaper","title":"魔法少女","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797781825481,"thumb_url":"https://nncm.top/uploads/thumbs/mxw0vqh4-cb2847285d57.webp","preview_url":"https://nncm.top/uploads/mxw0vqh4-cb2847285d57.webp","image_url":"https://nncm.top/uploads/mxw0vqh4-cb2847285d57.webp"},{"id":134,"kind":"wallpaper","title":"氛围拿捏","aspect":"desktop","tags":"横屏壁纸","author_nick":"离念是离神","source_url":"","downloads":3,"created_at":1797781786045,"thumb_url":"https://nncm.top/uploads/thumbs/mxw0uw1p-5b0a37908ada.webp","preview_url":"https://nncm.top/uploads/mxw0uw1p-5b0a37908ada.webp","image_url":"https://nncm.top/uploads/mxw0uw1p-5b0a37908ada.webp"},{"id":133,"kind":"wallpaper","title":"氛围拿捏","aspect":"desktop","tags":"横屏壁纸","author_nick":"离念是离神","source_url":"","downloads":5,"created_at":1797781750791,"thumb_url":"https://nncm.top/uploads/thumbs/mxw0u4ue-7129e8e9b5de.webp","preview_url":"https://nncm.top/uploads/mxw0u4ue-7129e8e9b5de.jpg","image_url":"https://nncm.top/uploads/mxw0u4ue-7129e8e9b5de.jpg"},{"id":132,"kind":"wallpaper","title":"奶龙炫","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797780417316,"thumb_url":"https://nncm.top/uploads/thumbs/mxw01jxg-f6f2261d68fc.webp","preview_url":"https://nncm.top/uploads/mxw01jxg-f6f2261d68fc.webp","image_url":"https://nncm.top/uploads/mxw01jxg-f6f2261d68fc.webp"},{"id":131,"kind":"wallpaper","title":"夏日","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797780403721,"thumb_url":"https://nncm.top/uploads/thumbs/mxw019fs-cc27d8f80532.webp","preview_url":"https://nncm.top/uploads/mxw019fs-cc27d8f80532.webp","image_url":"https://nncm.top/uploads/mxw019fs-cc27d8f80532.webp"},{"id":130,"kind":"wallpaper","title":"夏日","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797780394710,"thumb_url":"https://nncm.top/uploads/thumbs/mxw012hi-1969dd177f09.webp","preview_url":"https://nncm.top/uploads/mxw012hi-1969dd177f09.webp","image_url":"https://nncm.top/uploads/mxw012hi-1969dd177f09.webp"},{"id":129,"kind":"wallpaper","title":"夏日","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797780382563,"thumb_url":"https://nncm.top/uploads/thumbs/mxw00t43-b1b837c4ba44.webp","preview_url":"https://nncm.top/uploads/mxw00t43-b1b837c4ba44.webp","image_url":"https://nncm.top/uploads/mxw00t43-b1b837c4ba44.webp"},{"id":128,"kind":"wallpaper","title":"美美美","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797780346019,"thumb_url":"https://nncm.top/uploads/thumbs/mxw000wy-b1f109e9c496.webp","preview_url":"https://nncm.top/uploads/mxw000wy-b1f109e9c496.webp","image_url":"https://nncm.top/uploads/mxw000wy-b1f109e9c496.webp"},{"id":126,"kind":"wallpaper","title":"风捎来的温柔","aspect":"mobile","tags":"竖屏写真","author_nick":"安苏绯","source_url":"","downloads":1,"created_at":1797780007707,"thumb_url":"https://nncm.top/uploads/thumbs/mxvzsrve-c9ede96f0610.webp","preview_url":"https://nncm.top/uploads/mxvzsrve-c9ede96f0610.webp","image_url":"https://nncm.top/uploads/mxvzsrve-c9ede96f0610.webp"},{"id":125,"kind":"wallpaper","title":"古装炫","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":2,"created_at":1797779675745,"thumb_url":"https://nncm.top/uploads/thumbs/mxvzlnq9-07991541389d.webp","preview_url":"https://nncm.top/uploads/mxvzlnq9-07991541389d.webp","image_url":"https://nncm.top/uploads/mxvzlnq9-07991541389d.webp"},{"id":124,"kind":"wallpaper","title":"古装炫","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":2,"created_at":1797779663598,"thumb_url":"https://nncm.top/uploads/thumbs/mxvzlect-53e54dc64952.webp","preview_url":"https://nncm.top/uploads/mxvzlect-53e54dc64952.webp","image_url":"https://nncm.top/uploads/mxvzlect-53e54dc64952.webp"},{"id":123,"kind":"wallpaper","title":"古装炫","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":3,"created_at":1797779579627,"thumb_url":"https://nncm.top/uploads/thumbs/mxvzjlka-1b506c0bcd80.webp","preview_url":"https://nncm.top/uploads/mxvzjlka-1b506c0bcd80.webp","image_url":"https://nncm.top/uploads/mxvzjlka-1b506c0bcd80.webp"},{"id":122,"kind":"wallpaper","title":"春日","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":2,"created_at":1797779555350,"thumb_url":"https://nncm.top/uploads/thumbs/mxvzj2tx-25c07fffd4aa.webp","preview_url":"https://nncm.top/uploads/mxvzj2tx-25c07fffd4aa.webp","image_url":"https://nncm.top/uploads/mxvzj2tx-25c07fffd4aa.webp"},{"id":121,"kind":"wallpaper","title":"春日","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":3,"created_at":1797779546471,"thumb_url":"https://nncm.top/uploads/thumbs/mxvzivza-ea8777a6114b.webp","preview_url":"https://nncm.top/uploads/mxvzivza-ea8777a6114b.webp","image_url":"https://nncm.top/uploads/mxvzivza-ea8777a6114b.webp"},{"id":120,"kind":"wallpaper","title":"公主","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":2,"created_at":1797779492667,"thumb_url":"https://nncm.top/uploads/thumbs/mxvzhqgq-b5468840c0d4.webp","preview_url":"https://nncm.top/uploads/mxvzhqgq-b5468840c0d4.webp","image_url":"https://nncm.top/uploads/mxvzhqgq-b5468840c0d4.webp"},{"id":119,"kind":"wallpaper","title":"圣诞限定","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":3,"created_at":1797779476059,"thumb_url":"https://nncm.top/uploads/thumbs/mxvzhdne-201a2a06b892.webp","preview_url":"https://nncm.top/uploads/mxvzhdne-201a2a06b892.webp","image_url":"https://nncm.top/uploads/mxvzhdne-201a2a06b892.webp"},{"id":118,"kind":"wallpaper","title":"圣诞限定","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":3,"created_at":1797779449162,"thumb_url":"https://nncm.top/uploads/thumbs/mxvzgsw9-e1b2b7fd952f.webp","preview_url":"https://nncm.top/uploads/mxvzgsw9-e1b2b7fd952f.webp","image_url":"https://nncm.top/uploads/mxvzgsw9-e1b2b7fd952f.webp"},{"id":117,"kind":"wallpaper","title":"美美美","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797779435642,"thumb_url":"https://nncm.top/uploads/thumbs/mxvzgigp-04746f521a44.webp","preview_url":"https://nncm.top/uploads/mxvzgigp-04746f521a44.webp","image_url":"https://nncm.top/uploads/mxvzgigp-04746f521a44.webp"},{"id":116,"kind":"wallpaper","title":"美美美","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":3,"created_at":1797778695126,"thumb_url":"https://nncm.top/uploads/thumbs/mxvz0n2u-3c25ce3b541e.webp","preview_url":"https://nncm.top/uploads/mxvz0n2u-3c25ce3b541e.webp","image_url":"https://nncm.top/uploads/mxvz0n2u-3c25ce3b541e.webp"},{"id":115,"kind":"wallpaper","title":"美美美","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":2,"created_at":1797778680703,"thumb_url":"https://nncm.top/uploads/thumbs/mxvz0by7-a507aa48537d.webp","preview_url":"https://nncm.top/uploads/mxvz0by7-a507aa48537d.webp","image_url":"https://nncm.top/uploads/mxvz0by7-a507aa48537d.webp"},{"id":114,"kind":"wallpaper","title":"美美美","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797778654264,"thumb_url":"https://nncm.top/uploads/thumbs/mxvyzrjs-25ad54a48916.webp","preview_url":"https://nncm.top/uploads/mxvyzrjs-25ad54a48916.webp","image_url":"https://nncm.top/uploads/mxvyzrjs-25ad54a48916.webp"},{"id":113,"kind":"wallpaper","title":"偶像","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":3,"created_at":1797778639690,"thumb_url":"https://nncm.top/uploads/thumbs/mxvyzgay-d763e734a26b.webp","preview_url":"https://nncm.top/uploads/mxvyzgay-d763e734a26b.webp","image_url":"https://nncm.top/uploads/mxvyzgay-d763e734a26b.webp"},{"id":112,"kind":"wallpaper","title":"氛围感","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797778629487,"thumb_url":"https://nncm.top/uploads/thumbs/mxvyz8fi-941f07459613.webp","preview_url":"https://nncm.top/uploads/mxvyz8fi-941f07459613.webp","image_url":"https://nncm.top/uploads/mxvyz8fi-941f07459613.webp"},{"id":111,"kind":"wallpaper","title":"公主","aspect":"desktop","tags":"横屏壁纸","author_nick":"离念是离神","source_url":"","downloads":2,"created_at":1797778529730,"thumb_url":"https://nncm.top/uploads/thumbs/mxvyx3gh-8a295b7b8862.webp","preview_url":"https://nncm.top/uploads/mxvyx3gh-8a295b7b8862.webp","image_url":"https://nncm.top/uploads/mxvyx3gh-8a295b7b8862.webp"},{"id":110,"kind":"wallpaper","title":"偶像","aspect":"desktop","tags":"横屏壁纸","author_nick":"离念是离神","source_url":"","downloads":2,"created_at":1797778494994,"thumb_url":"https://nncm.top/uploads/thumbs/mxvywcnl-b2367d069dd9.webp","preview_url":"https://nncm.top/uploads/mxvywcnl-b2367d069dd9.webp","image_url":"https://nncm.top/uploads/mxvywcnl-b2367d069dd9.webp"},{"id":109,"kind":"wallpaper","title":"学生","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797777933960,"thumb_url":"https://nncm.top/uploads/thumbs/mxvykbrc-8d14e137ccd6.webp","preview_url":"https://nncm.top/uploads/mxvykbrc-8d14e137ccd6.webp","image_url":"https://nncm.top/uploads/mxvykbrc-8d14e137ccd6.webp"},{"id":108,"kind":"wallpaper","title":"学生","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797777918710,"thumb_url":"https://nncm.top/uploads/thumbs/mxvyjzzp-a20298c58ed7.webp","preview_url":"https://nncm.top/uploads/mxvyjzzp-a20298c58ed7.webp","image_url":"https://nncm.top/uploads/mxvyjzzp-a20298c58ed7.webp"},{"id":107,"kind":"wallpaper","title":"偶像","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797777896077,"thumb_url":"https://nncm.top/uploads/thumbs/mxvyjij1-a93efe818f84.webp","preview_url":"https://nncm.top/uploads/mxvyjij1-a93efe818f84.webp","image_url":"https://nncm.top/uploads/mxvyjij1-a93efe818f84.webp"},{"id":106,"kind":"wallpaper","title":"偶像","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797777885055,"thumb_url":"https://nncm.top/uploads/thumbs/mxvyja0v-7fd51e8fa7bd.webp","preview_url":"https://nncm.top/uploads/mxvyja0v-7fd51e8fa7bd.webp","image_url":"https://nncm.top/uploads/mxvyja0v-7fd51e8fa7bd.webp"},{"id":105,"kind":"wallpaper","title":"氛围感","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797777828341,"thumb_url":"https://nncm.top/uploads/thumbs/mxvyi29h-8814007251ba.webp","preview_url":"https://nncm.top/uploads/mxvyi29h-8814007251ba.webp","image_url":"https://nncm.top/uploads/mxvyi29h-8814007251ba.webp"},{"id":103,"kind":"wallpaper","title":"氛围感","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797777375425,"thumb_url":"https://nncm.top/uploads/thumbs/mxvy8csh-b5cfb2e66c57.webp","preview_url":"https://nncm.top/uploads/mxvy8csh-b5cfb2e66c57.webp","image_url":"https://nncm.top/uploads/mxvy8csh-b5cfb2e66c57.webp"},{"id":102,"kind":"wallpaper","title":"氛围感","aspect":"mobile","tags":"竖屏写真","author_nick":"离念是离神","source_url":"","downloads":0,"created_at":1797777362932,"thumb_url":"https://nncm.top/uploads/thumbs/mxvy835g-0a39131f7eac.webp","preview_url":"https://nncm.top/uploads/mxvy835g-0a39131f7eac.webp","image_url":"https://nncm.top/uploads/mxvy835g-0a39131f7eac.webp"},{"id":100,"kind":"wallpaper","title":"高冷炫姐","aspect":"desktop","tags":"横屏壁纸","author_nick":"离念是离神","source_url":"","downloads":1,"created_at":1797777294971,"thumb_url":"https://nncm.top/uploads/thumbs/mxvy6mpn-078f8c3e2ce0.webp","preview_url":"https://nncm.top/uploads/mxvy6mpn-078f8c3e2ce0.webp","image_url":"https://nncm.top/uploads/mxvy6mpn-078f8c3e2ce0.webp"},{"id":99,"kind":"wallpaper","title":"高冷炫姐","aspect":"desktop","tags":"横屏壁纸","author_nick":"离念是离神","source_url":"","downloads":2,"created_at":1797777249621,"thumb_url":"https://nncm.top/uploads/thumbs/mxvy5npw-e44a19ef5dc4.webp","preview_url":"https://nncm.top/uploads/mxvy5npw-e44a19ef5dc4.webp","image_url":"https://nncm.top/uploads/mxvy5npw-e44a19ef5dc4.webp"},{"id":98,"kind":"wallpaper","title":"高冷炫姐","aspect":"desktop","tags":"横屏壁纸","author_nick":"离念是离神","source_url":"","downloads":2,"created_at":1797777163875,"thumb_url":"https://nncm.top/uploads/thumbs/mxvy3tk0-7ad412301d2b.webp","preview_url":"https://nncm.top/uploads/mxvy3tk0-7ad412301d2b.webp","image_url":"https://nncm.top/uploads/mxvy3tk0-7ad412301d2b.webp"},{"id":97,"kind":"wallpaper","title":"我的入坑神图","aspect":"desktop","tags":"横屏壁纸","author_nick":"Sev7n18","source_url":"","downloads":4,"created_at":1797767913663,"thumb_url":"https://nncm.top/uploads/thumbs/mxvslk1q-a000a6184081.webp","preview_url":"https://nncm.top/uploads/mxvslk1q-a000a6184081.webp","image_url":"https://nncm.top/uploads/mxvslk1q-a000a6184081.webp"},{"id":95,"kind":"wallpaper","title":"可爱捏","aspect":"mobile","tags":"竖屏写真","author_nick":"Sev7n18","source_url":"","downloads":2,"created_at":1797767742861,"thumb_url":"https://nncm.top/uploads/thumbs/mxvshw99-2c19d6c0a75d.webp","preview_url":"https://nncm.top/uploads/mxvshw99-2c19d6c0a75d.webp","image_url":"https://nncm.top/uploads/mxvshw99-2c19d6c0a75d.webp"},{"id":94,"kind":"wallpaper","title":"以下犯上","aspect":"desktop","tags":"横屏壁纸","author_nick":"离念是离神","source_url":"","downloads":2,"created_at":1797767737198,"thumb_url":"https://nncm.top/uploads/thumbs/mxvshrvx-5e07bc75308a.webp","preview_url":"https://nncm.top/uploads/mxvshrvx-5e07bc75308a.webp","image_url":"https://nncm.top/uploads/mxvshrvx-5e07bc75308a.webp"},{"id":90,"kind":"wallpaper","title":"鲤鱼炫の笑顔は私の心の中で一番です","aspect":"desktop","tags":"横屏壁纸","author_nick":"超高校级的甘雨","source_url":"","downloads":2,"created_at":1797744168419,"thumb_url":"https://nncm.top/uploads/thumbs/mxvegm3m-3d9826004217.webp","preview_url":"https://nncm.top/uploads/previews/mxvegm3m-3d9826004217.webp","image_url":"https://nncm.top/uploads/mxvegm3m-3d9826004217.jpg"},{"id":89,"kind":"wallpaper","title":"鲤鱼炫嫌弃脸","aspect":"mobile","tags":"竖屏写真","author_nick":"超高校级的甘雨","source_url":"","downloads":1,"created_at":1797743888789,"thumb_url":"https://nncm.top/uploads/thumbs/mxveamc3-9ce7d979bede.webp","preview_url":"https://nncm.top/uploads/mxveamc3-9ce7d979bede.webp","image_url":"https://nncm.top/uploads/mxveamc3-9ce7d979bede.webp"},{"id":44,"kind":"wallpaper","title":"超可爱","aspect":"desktop","tags":"","author_nick":"水友投稿","source_url":"","downloads":3,"created_at":1797668978837,"thumb_url":"https://nncm.top/uploads/thumbs/mxu5p1g3-934daa1d62d0.webp","preview_url":"https://nncm.top/uploads/previews/mxu5p1g3-934daa1d62d0.webp","image_url":"https://nncm.top/uploads/mxu5p1g3-934daa1d62d0.jpg"},{"id":27,"kind":"wallpaper","title":"炫炫炫炫炫炫","aspect":"desktop","tags":"","author_nick":"asan9Buzz","source_url":"","downloads":3,"created_at":1797647675490,"thumb_url":"https://nncm.top/uploads/thumbs/mxtt0fo9-04fea0d04c2c.webp","preview_url":"https://nncm.top/uploads/previews/mxtt0fo9-04fea0d04c2c.webp","image_url":"https://nncm.top/uploads/mxtt0fo9-04fea0d04c2c.jpg"},{"id":25,"kind":"wallpaper","title":"我愿称此图为最。。","aspect":"desktop","tags":"","author_nick":"我真是human","source_url":"","downloads":4,"created_at":1797625167192,"thumb_url":"https://nncm.top/uploads/thumbs/mxtfm05y-2b9002d5dd2f.webp","preview_url":"https://nncm.top/uploads/previews/mxtfm05y-2b9002d5dd2f.webp","image_url":"https://nncm.top/uploads/mxtfm05y-2b9002d5dd2f.jpg"}],"stickers":[{"id":166,"kind":"sticker","title":"财神炫","aspect":"square","tags":"","author_nick":"一位薛先生丶","source_url":"","downloads":1,"created_at":1797837949738,"thumb_url":"https://nncm.top/uploads/thumbs/mxwyao7x-ded2d5574ff6.webp","preview_url":"https://nncm.top/uploads/previews/mxwyao7x-ded2d5574ff6.webp","image_url":"https://nncm.top/uploads/mxwyao7x-ded2d5574ff6.gif"},{"id":96,"kind":"sticker","title":"海豹拍手","aspect":"square","tags":"","author_nick":"小落","source_url":"","downloads":3,"created_at":1797767858357,"thumb_url":"https://nncm.top/uploads/thumbs/mxvskdde-1c23ae48fffc.webp","preview_url":"https://nncm.top/uploads/previews/mxvskdde-1c23ae48fffc.webp","image_url":"https://nncm.top/uploads/mxvskdde-1c23ae48fffc.gif"},{"id":93,"kind":"sticker","title":"雪花闪光","aspect":"square","tags":"","author_nick":"小落","source_url":"","downloads":2,"created_at":1797767095404,"thumb_url":"https://nncm.top/uploads/thumbs/mxvs40oa-87fe24c5352c.webp","preview_url":"https://nncm.top/uploads/previews/mxvs40oa-87fe24c5352c.webp","image_url":"https://nncm.top/uploads/mxvs40oa-87fe24c5352c.gif"},{"id":76,"kind":"sticker","title":"奶龙炫","aspect":"square","tags":"","author_nick":"陆陆【鲤鱼炫天天开心】","source_url":"","downloads":1,"created_at":1797739083452,"thumb_url":"https://nncm.top/uploads/thumbs/mxvbfmih-1ac1f65e7eda.webp","preview_url":"https://nncm.top/uploads/previews/mxvbfmih-1ac1f65e7eda.webp","image_url":"https://nncm.top/uploads/mxvbfmih-1ac1f65e7eda.gif"},{"id":74,"kind":"sticker","title":"转转转","aspect":"square","tags":"","author_nick":"陆陆【鲤鱼炫天天开心】","source_url":"","downloads":1,"created_at":1797739017022,"thumb_url":"https://nncm.top/uploads/thumbs/mxvbe797-cf70a8e17c44.webp","preview_url":"https://nncm.top/uploads/previews/mxvbe797-cf70a8e17c44.webp","image_url":"https://nncm.top/uploads/mxvbe797-cf70a8e17c44.gif"},{"id":45,"kind":"sticker","title":"🤤🤤🤤🤤🤤","aspect":"square","tags":"","author_nick":"安苏绯","source_url":"","downloads":1,"created_at":1797686657931,"thumb_url":"https://nncm.top/uploads/thumbs/mxug7yq0-e754dc127636.webp","preview_url":"https://nncm.top/uploads/previews/mxug7yq0-e754dc127636.webp","image_url":"https://nncm.top/uploads/mxug7yq0-e754dc127636.png"}],"fanart":[{"id":165,"kind":"fanart","title":"鯉鱼炫のしい超絶ムード感冬の神顔","aspect":"desktop","tags":"","author_nick":"KennyS本人","source_url":"","downloads":1,"created_at":1797813641027,"thumb_url":"https://nncm.top/uploads/thumbs/mxwjtnib-59ae15fc2090.webp","preview_url":"https://nncm.top/uploads/previews/mxwjtnib-59ae15fc2090.webp","image_url":"https://nncm.top/uploads/mxwjtnib-59ae15fc2090.jpg"},{"id":127,"kind":"fanart","title":"可爱捏","aspect":"desktop","tags":"","author_nick":"陆陆【鲤鱼炫天天开心】","source_url":"","downloads":1,"created_at":1797780139919,"thumb_url":"https://nncm.top/uploads/thumbs/mxvzvlvy-472464873253.webp","preview_url":"https://nncm.top/uploads/previews/mxvzvlvy-472464873253.webp","image_url":"https://nncm.top/uploads/mxvzvlvy-472464873253.jpg"},{"id":91,"kind":"fanart","title":"像素风鲤鱼炫","aspect":"desktop","tags":"","author_nick":"落陈","source_url":"","downloads":1,"created_at":1797754978571,"thumb_url":"https://nncm.top/uploads/thumbs/mxvkwb9l-0d41c38187c1.webp","preview_url":"https://nncm.top/uploads/mxvkwb9l-0d41c38187c1.webp","image_url":"https://nncm.top/uploads/mxvkwb9l-0d41c38187c1.webp"}],"memes":[{"id":30,"term":"奶炫","meaning":"有人第一次将炫姐的头P到奶龙身上后，就一发不可收拾了.......","category":"主播个人梗","example":"","author_nick":"超高校级的甘雨","created_at":1797913947138},{"id":29,"term":"鸡煲杀手🥷","meaning":"一个星期里连续吃了四次鸡煲","category":"主播个人梗","example":"","author_nick":"碗事诸顺","created_at":1797907546904},{"id":28,"term":"徒步","meaning":"炫姐你的徒步我很怕....","category":"主播个人梗","example":"","author_nick":"陆陆【鲤鱼炫天天开心】","created_at":1797904810893},{"id":25,"term":"夜神炫的《死亡笔记》","meaning":"据不知名者描述，鲤鱼炫网购淘到一本黑色封皮的《死亡笔记》，弹幕瞬间刷满 “？？？”。每当有电饭煲搞主播难堪时就大概率会被记上。于是奇怪的事情发生，电饭煲们开始变得疯狂，都在想方设法地从多角度搞主播难堪，登上那耀眼的《死亡笔记》成为了电饭煲们一生追随的目标。至此称她为夜神炫。","category":"主播个人梗","example":"我想被写在第一页......","author_nick":"安苏绯","created_at":1797782603951},{"id":21,"term":"炫姐的早睡...我很怕","meaning":"🐟：今天我下播早点睡....","category":"主播个人梗","example":"","author_nick":"爱你ミ不改变","created_at":1797779952146},{"id":20,"term":"可是我没有琴了😭","meaning":"弹幕：“直播可以弹琴吗？”\n炫姐：“可是我没有琴了.....”\n弹幕：😭😭😭","category":"主播个人梗","example":"","author_nick":"鲤鱼炫的一号柴犬","created_at":1797776978738},{"id":19,"term":"《说好不哭》","meaning":"煲煲以后说好不哭...","category":"主播个人梗","example":"","author_nick":"鲤鱼炫的一号柴犬","created_at":1797776774743},{"id":17,"term":"二十块坐车过红绿灯","meaning":"司机：那一天，杭州突然下雪了，我像往常一样接客，3127，接到的是一位善良的女孩，像梦幻一般的美好，可惜的是我没能留住她。在往后的日子里，我时常怀念那个笨拙热心的女孩，还记得她笑着对我说谢谢，其实我才应该说谢谢。因为我知道，再也没有过个红绿灯就能拿二十块钱的单子了。","category":"黑话","example":"红绿灯：语轩，别害怕，奶奶都能过。","author_nick":"匿名水友","created_at":1797760681640},{"id":7,"term":"至尊战舞","meaning":"在出了价值十分高的礼物（如至尊守护，鲲鹏等）后，炫姐会在直播间跳一段魔性的舞蹈！但是.....这个舞我很怕！","category":"主播个人梗","example":"炫姐的至尊战舞....我很怕","author_nick":"超高校级的甘雨","created_at":1797694560609},{"id":1,"term":"嗦面","meaning":"团播那晚哭了，鲤鱼炫在屏幕外哭，弹幕说怎么鲤鱼炫在偷偷嗦面","category":"黑话","example":"等会儿嗦面了你们哄","author_nick":"青椒贰拾","created_at":1797666759346}]});
  state.realLoaded = true;
  render();
  if (readOnly) {
    view.addEventListener('submit', e => {e.preventDefault();e.stopImmediatePropagation()}, true);
    document.querySelectorAll('.ly-player-main button').forEach(el=>el.disabled=true);
  }
  document.fonts && document.fonts.ready ? document.fonts.ready.then(function () { document.body.classList.remove('ly-font-pending'); document.body.classList.add('ly-font-ready'); }) : document.body.classList.add('ly-font-ready');
  window.addEventListener('beforeunload', function () { homeGallery.stop(); stopReflectionCarousel(); });
})();
