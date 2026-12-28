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
  var avatarUrl = '/stars/liyuxuan/assets/liyuxuan-avatar.jpg';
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

  function fallbackData() { return { star: { slug: SLUG, name: '鲤鱼炫', role: '牛牛传媒主播', badge_name: '电饭煲', room_id: '25294100', huya_url: 'https://www.huya.com/25294100', cover_url: '/stars/liyuxuan/cover.jpg', avatar_proxy: '/stars/liyuxuan/assets/liyuxuan-mascot.png', bio: '把直播间的高光、鱼塘里的水纹和水友写下的信，放进一座会呼吸的蓝色鱼塘。', live: { live_status: 'OFF', live_seconds: 0, chats: 0 } }, wallpapers: [], fanart: [], clips: [], stickers: [], memes: [], notes: [], notices: [], milestones: [], persona: [] }; }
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
  const photoIds = d => JSON.stringify(reflectionPhotos(d).map(p=>[p.id,p.image_url,p.tags,p.preview_url,p.thumb_url]));
  async function refreshStarData() {
    if (refreshing) return;
    refreshing = true;
    try {
      const res = await fetch('/api/cosmos/star/' + SLUG, {cache:'no-store', signal:AbortSignal.timeout(15000)});
      if (!res.ok) throw Error();
      const fresh = await res.json();
      if (!fresh?.star || fresh.star.slug !== SLUG) throw Error();
      const first = !state.realLoaded;
      const changed = !first && photoIds(state.data) !== photoIds(fresh);
      state.data = normalizeData(fresh);
      state.realLoaded = true;
      retryBox.hidden = true;
      if (first) render();
      else {
        updateLive(state.data);
        if (state.route === 'home') {
          syncHomeLiveCard(state.data);
          if (changed || !lake.querySelector('.ly-tow-board')) homeGallery.start(state.data);
        } else if (changed) startReflectionCarousel(state.data);
      }
    } catch {
      document.getElementById('lyRetryText').textContent = state.realLoaded ? '刷新失败，当前显示上次加载的内容。' : '鱼塘数据暂时无法获取，请检查网络。';
      retryBox.hidden = false;
    } finally { refreshing = false; }
  }
  retryBox.querySelector('button').onclick = refreshStarData;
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
  if (readOnly) {
    view.addEventListener('submit', e => {e.preventDefault();e.stopImmediatePropagation()}, true);
    document.querySelectorAll('.ly-player-main button').forEach(el=>el.disabled=true);
  } else {
    loadSongs();
    setInterval(() => { if (!document.hidden) refreshStarData(); }, 60000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && state.route === 'archive') checkMemeAccess();
    });
  }
  refreshStarData();
  document.fonts && document.fonts.ready ? document.fonts.ready.then(function () { document.body.classList.remove('ly-font-pending'); document.body.classList.add('ly-font-ready'); }) : document.body.classList.add('ly-font-ready');
  window.addEventListener('beforeunload', function () { homeGallery.stop(); stopReflectionCarousel(); });
})();
