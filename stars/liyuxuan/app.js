(function () {
  'use strict';

  if (!window.LyPondScene) document.body.classList.remove('ly-opening');
  var SLUG = 'liyuxuan';
  var view = document.getElementById('kzView');
  var liveEl = document.getElementById('lyLive');
  var loadingHtml = view.innerHTML;
  var retryBox = document.getElementById('lyRetry');
  var retryButton = retryBox.querySelector('button');
  var refreshing = false;
  var lightboxDialog = document.getElementById('lightboxDialog');
  var lbTitle = document.getElementById('lbTitle');
  var lbStage = document.getElementById('lbStage');
  var lbZoom = document.getElementById('lbZoom');
  var lbStatus = document.getElementById('lbStatus');
  var lbRetry = document.getElementById('lbRetry');
  var lbDownload = document.getElementById('lbDownload');
  var galleryItems = [], lightboxItems = [], lightboxIndex = 0;
  var galleryPending = false;
  var toastEl = document.getElementById('kzToast');
  var playerEl = document.getElementById('lyGlobalPlayer');
  var audioEl = document.getElementById('lyGlobalAudio');
  var playerTitle = document.getElementById('lyPlayerTitle');
  var playerArtist = document.getElementById('lyPlayerArtist');
  var playerQueue = document.getElementById('lySongQueue');
  var toastTimer = null;
  var refreshTimer = null;
  var reflectionTimer = null;
  var reflectionIndex = 0;
  var photoTowAnimation = null;
  var photoTowObserver = null;
  var towVisibility = null;
  var playerSpaceObserver = null;
  var towMotion = null;
  var photoTowGeneration = 0;
  var photoTowHost = null;
  var photoTowReadyHandler = null;
  var photoTowTimerStartedAt = 0;
  var photoTowRemaining = 0;
  var photoTowCallback = null;
  var photoTowPaused = false;
  var photoTowPauseReasons = {};
  var songState = { songs: [], activeId: '', ready: false, error: '', serverActiveId: '' };
  var ui = { clipPlat: 'all', galFilter: null, memeQ: '', memeCat: 'all', openMemeId: 0, submitKind: 'clip', selectedNoteId: 0, wallPage: 0 };
  var state = { data: null, route: 'home', realLoaded: false };
  var clipBatchSize = 20, clipCount = 0, clipScroll = 0, clipQuery = '';
  var clipResults = [], clipObserver = null;
  var submissionDrafts = new Map();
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
  function fallbackData() { return { star: { slug: SLUG, name: '鲤鱼炫', role: '牛牛传媒主播', badge_name: '电饭煲', room_id: '25294100', huya_url: 'https://www.huya.com/25294100', cover_url: '/stars/liyuxuan/cover.jpg', avatar_proxy: '/stars/liyuxuan/assets/liyuxuan-mascot.png', bio: '把直播间的高光、鱼塘里的水纹和水友写下的信，放进一座会呼吸的蓝色鱼塘。', live: { live_status: 'OFF', live_seconds: 0, chats: 0 } }, wallpapers: [], fanart: [], clips: [], stickers: [], memes: [], notes: [], notices: [], milestones: [], persona: [] }; }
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
  var nav = document.getElementById('lyNav');
  var more = document.getElementById('lyMore');
  function closeMore() { more.setAttribute('aria-expanded', 'false'); }
  var navInk = document.createElement('span');
  navInk.className = 'ly-nav-ink';
  navInk.setAttribute('aria-hidden', 'true');
  var inkMotion = null;
  function syncNav(animate) {
    closeMore();
    var current;
    nav.querySelectorAll('[data-route]').forEach(function (link) {
      var active = link.dataset.route === state.route;
      link.classList.toggle('is-on', active);
      if (active) {
        link.setAttribute('aria-current', 'page');
        current = link;
      } else link.removeAttribute('aria-current');
    });
    if (!current) return;
    var folded = compactNav.matches && !!current.closest('.ly-nav-extra');
    more.classList.toggle('is-on', folded);
    var target = folded ? more : current;
    if (navInk.parentElement === target) return;
    // 连续切换从水纹当前所在位置接着游，选中态与 Hash 始终同步。
    var glide = animate && navInk.isConnected && navInk.animate &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches;
    var from = glide && navInk.getBoundingClientRect();
    if (inkMotion) inkMotion.cancel();
    target.appendChild(navInk);
    if (!from || !from.width) return;
    var to = navInk.getBoundingClientRect();
    if (!to.width) return;
    var dx = from.left - to.left + (from.width - to.width) / 2;
    inkMotion = navInk.animate([
      { transform: 'translateX(' + dx + 'px) scaleX(' + from.width / to.width + ')' },
      { transform: 'translateX(' + dx * .38 + 'px) scale(1.15,.9)', offset: .52 },
      { transform: 'translateX(0) scale(1)' }
    ], { duration: 550, easing: 'cubic-bezier(.35,.12,.18,1)' });
    // 使用当前帧的时间，避免连续选中多个栏目时一直等待合成线程起播。
    if (document.timeline && document.timeline.currentTime != null) inkMotion.startTime = document.timeline.currentTime;
  }
  more.addEventListener('click', function () {
    more.setAttribute('aria-expanded', String(more.getAttribute('aria-expanded') !== 'true'));
  });
  document.addEventListener('click', function (e) {
    if (!more.contains(e.target)) closeMore();
  });
  nav.addEventListener('focusout', function (e) {
    if (e.relatedTarget && !nav.contains(e.relatedTarget)) closeMore();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && more.getAttribute('aria-expanded') === 'true') {
      closeMore();
      more.focus();
    }
  });
  var compactNav = window.matchMedia('(max-width: 760px)');
  function reflowNav() { syncNav(false); }
  if (compactNav.addEventListener) compactNav.addEventListener('change', reflowNav);
  else compactNav.addListener(reflowNav);
  function syncTopbar() { var topbar = document.getElementById('lyTopbar'); if (topbar) topbar.classList.toggle('is-scrolled', window.scrollY > 22); }
  function connectionText() { return !state.realLoaded && (retryBox.hidden || refreshing) ? '连接中…' : '暂时无法获取'; }
  function updateLive(d) {
    if (!liveEl) return;
    var live = d.star.live || {};
    var on = live.live_status === 'ON';
    liveEl.classList.toggle('is-on', state.realLoaded && on);
    var status = on ? 'LIVE · ' + fmtDur(live.live_seconds) : 'OFF AIR · 今日弹幕 ' + fmtInt(live.chats);
    liveEl.innerHTML = '<i></i><span>' + (state.realLoaded && live.live_status ? status : connectionText()) + '</span>';
  }
  function itemCount(d) { return (d.clips || []).length + (d.wallpapers || []).length + (d.fanart || []).length + (d.stickers || []).length + (d.memes || []).length; }

  function activeSong() { return songState.songs.find(function (s) { return String(s.id) === String(songState.activeId); }) || songState.songs[0] || null; }
  function songSrc(song) { return song && (song.audio_url || song.url) ? (song.audio_url || song.url) : ''; }
  function songApi() { return '/api/cosmos/star/' + encodeURIComponent(SLUG) + '/songs'; }
  function adminSongApi(id, action) { return '/api/admin/star/' + encodeURIComponent(SLUG) + '/songs' + (id ? '/' + encodeURIComponent(id) : '') + (action ? '/' + action : ''); }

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
      playerArtist.textContent = songState.error || '前往每日一曲管理上传 MP3';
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
      if (playNow || changed) audioEl.play().catch(function () {});
    }
    renderSongQueue();
  }

  function syncHomeLiveCard(d) {
    var card = document.querySelector('.ly-live-card');
    if (!card || !d || !d.star) return;
    var live = d.star.live || {}, on = live.live_status === 'ON';
    var stateEl = card.querySelector('.ly-live-state');
    if (stateEl) { stateEl.classList.toggle('is-on', on); stateEl.innerHTML = '<i></i>' + (on ? '开播中' : '休息中'); }
    var values = { duration: on ? fmtDur(live.live_seconds) : '未开播', chats: fmtInt(live.chats), items: itemCount(d) + ' 项', room: d.star.room_id || '25294100', badge: d.star.badge_name || '电饭煲' };
    if (!state.realLoaded || !live.live_status) {
      stateEl.textContent = connectionText();
      values.duration = values.chats = '—';
      if (!state.realLoaded) values.items = '—';
    }
    card.querySelectorAll('[data-live-value]').forEach(function (el) { var key = el.getAttribute('data-live-value'); if (values[key] != null) el.textContent = values[key]; });
  }

  // Only dock the player if the entire notice list fits above it.
  function syncHomePlayer() {
    if (playerSpaceObserver) playerSpaceObserver.disconnect();
    playerEl.classList.remove('ly-has-space');
    if (state.route !== 'home') return;
    var bank = view.querySelector('.ly-home-right');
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

  function reflectionPhotos(d) {
    var seen = new Set();
    var legacyFanart = typeof fanartFiles !== 'undefined' ? fanartFiles : new Set();
    return (Array.isArray(d.wallpapers) ? d.wallpapers : []).filter(function (photo) {
      if (!photo || !photo.image_url || (photo.kind && photo.kind !== 'wallpaper')) return false;
      if (photo.tags !== galleryLabels.desktop && photo.tags !== galleryLabels.mobile) return false;
      var filename = String(photo.image_url).split(/[?#]/)[0].split('/').pop();
      if (legacyFanart.has(filename) || seen.has(photo.image_url)) return false;
      seen.add(photo.image_url);
      return true;
    });
  }

  function reflectionScenes(d, cycleIndex) {
    var landscape = [], portrait = [];
    reflectionPhotos(d).forEach(function (photo) {
      if (photo.tags === galleryLabels.desktop) landscape.push(photo);
      else portrait.push(photo);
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
    if (towVisibility) towVisibility.disconnect();
    towVisibility = null;
    photoTowPauseReasons = { hover: false, focus: false, dialog: false, hidden: document.hidden, outside: false };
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
    if (!(reason in photoTowPauseReasons) || photoTowPauseReasons[reason] === paused) return;
    photoTowPauseReasons[reason] = paused;
    syncPhotoTowPause();
  }

  function imageUrl(value) {
    return /^(?:https?:\/\/|\/(?![\/\\]))/i.test(value || '') ? value : '';
  }

  function preloadPhoto(photo) {
    return new Promise(function (resolve) {
      var image = new Image();
      image.decoding = 'async';
      image.onload = async function () {
        if (image.decode) await image.decode().catch(function () {});
        resolve(image.naturalHeight ? image : null);
      };
      var original = imageUrl(photo.image_url);
      var primary = imageUrl(photo.preview_url) || imageUrl(photo.thumb_url) || original;
      if (!primary) return resolve(null);
      var triedFallback = false;
      image.onerror = function () {
        if (!triedFallback && primary !== original && original) {
          triedFallback = true;
          image.src = original;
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
    var layoutKey = '';
    function layout() {
      if (!track.isConnected || motion !== towMotion) return;
      var style = getComputedStyle(board);
      // 首次 observe 也会回调。不重复重设同尺寸的护航画布。
      var key = [host.clientWidth, host.clientHeight, style.paddingLeft, style.getPropertyValue('--school'), window.devicePixelRatio].join('/');
      if (key === layoutKey) return;
      layoutKey = key;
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
    if (state.route !== 'home') return;
    var host = document.querySelector('[data-photo-tow-layer]');
    if (!host) return;
    photoTowHost = host;
    var generation = photoTowGeneration;
    var reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (window.IntersectionObserver) {
      // 观察固定的展示区，不能观察正从画面外游入的木板。
      towVisibility = new IntersectionObserver(function (entries) {
        if (generation === photoTowGeneration) setPhotoTowPause('outside', !entries[entries.length - 1].isIntersecting);
      });
      towVisibility.observe(host);
    }
    photoTowPauseReasons.hidden = document.hidden;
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
      var scenes = reflectionScenes(d, cycleIndex);
      if (generation !== photoTowGeneration || !host.isConnected || state.route !== 'home') return;
      if (!scenes.length) { photoTowHost = null; return; }
      reflectionIndex = 0;
      // Keep the decoded next scene even when the preview proxy disables HTTP caching.
      var queued = null;
      function advanceScene() {
        if (reflectionIndex + 1 < scenes.length) showScene(reflectionIndex + 1, 0);
        else startSceneCycle(cycleIndex + 1);
      }
      function showScene(index, attempts) {
        if (generation !== photoTowGeneration || !host.isConnected || state.route !== 'home') return;
        reflectionIndex = index % scenes.length;
        attempts = Number(attempts) || 0;
        var scene = scenes[reflectionIndex];
        var nextScene = scenes[reflectionIndex + 1];
        var current = queued || Promise.all(scene.photos.map(preloadPhoto));
        queued = null;
        current.then(function (loaded) {
          if (generation !== photoTowGeneration || !host.isConnected || state.route !== 'home') return;
          if (loaded.some(function (ok) { return !ok; })) {
            // 图片服务异常时不要一次扫完整个相册。三组连续失败后允许手动重试。
            var backoff = attempts + 1;
            function retry() { showScene((index + 1) % scenes.length, backoff); }
            if (backoff < scenes.length && backoff % 3) return retry();
            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'ly-btn ly-btn-ghost';
            button.textContent = '照片加载失败，点击重试';
            button.addEventListener('click', function () { startReflectionCarousel(state.data); });
            host.replaceChildren(button);
            if (backoff < scenes.length) schedulePhotoTow(retry, 10000, generation);
            else photoTowHost = null;
            return;
          }
          // 聚字期间仅准备首组，开场结束后才挂载木板，避免重复下载或提前漂过。
          if (document.body.classList.contains('ly-opening')) {
            photoTowReadyHandler = function () {
              photoTowReadyHandler = null;
              present(loaded);
            };
            document.addEventListener('ly-pond-ready', photoTowReadyHandler, { once: true });
          } else present(loaded);
        });

        function present(loaded) {
          if (generation !== photoTowGeneration || !host.isConnected) return;
          var track = buildTowTrack(host, scene, loaded);
          if (reducedMotion) { track.dataset.phase = 'rest'; return; }
          animatePhotoTow(track, 'enter', generation).then(function (entered) {
            if (!entered || generation !== photoTowGeneration) return;
            track.dataset.phase = 'rest';
            queued = nextScene ? Promise.all(nextScene.photos.map(preloadPhoto)) : null;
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
              if (queued) queued.then(leaveCurrentScene);
              else leaveCurrentScene();
            }, photoTowDuration('hold'), generation);
          });
        }
      }
      showScene(0);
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
    if (state.route === 'home' && state.data) {
      startReflectionCarousel(state.data);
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
      return songState.songs;
    }).catch(function (err) {
      songState.ready = true;
      songState.error = err.message || '歌曲库不可用';
      syncPlayer(false);
      return [];
    });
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

  function readFileDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(new Error('MP3 文件读取失败')); };
      reader.readAsDataURL(file);
    });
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
    if (!state.realLoaded) return '<section class="ly-pool-card ly-notice-card">' +
      homeHeading('notice', '公告 &amp; 请假记录') + '<span class="ly-status">' + connectionText() + '</span></section>';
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

  function renderHomePortals(d) {
    var note = d.notes[0], photo = d.wallpapers[0] || d.fanart[0];
    function portal(route, icon, label, count, text) {
      if (!state.realLoaded) { count = '—'; text = connectionText(); }
      return '<a class="sm-portal" href="#/' + route + '">' + homeIcon(icon) +
        '<div><div class="sm-p-t">' + label + '<small>' + count + '</small></div><div class="sm-p-s">' + esc(text) + '</div></div>' +
        homeIcon('arrow') + '</a>';
    }
    return '<section class="ly-pool-card sm-home-portal-wrap">' + homeHeading('waves', '快捷传送门', '<small>04 ROUTES</small>') +
      portal('clips', 'clip', '热门切片', d.clips.length, d.clips[0] ? d.clips[0].title : '等待水友投稿首条切片') +
      portal('gallery', 'photo', '写真与二创', d.wallpapers.length + d.fanart.length, photo ? photo.title : '高清美图画廊') +
      portal('gallery?tab=stickers', 'smile', '表情包仓库', d.stickers.length, d.stickers[0] ? d.stickers[0].title : '水友斗图表情包') +
      portal('wall', 'letter', '应援留言墙', d.notes.length, note ? '@' + note.nick + '：' + note.content : '留下第一张便签') +
      '</section>';
  }

  function renderHome(d) {
    var s = d.star, name = String(s.name || '鲤鱼炫').replace(/【牛牛】/g, '');
    function liveRow(label, key) {
      return '<div class="ly-live-row"><span>' + label + '</span><b data-live-value="' + key + '"></b></div>';
    }
    return '<section class="ly-page ly-home-page" data-route-page="home">' +
      '<div class="ly-home-copy ly-enter-card"><h1><span class="ly-title-line">烟火落进水面，</span><span class="ly-title-line is-accent"><span class="ly-title-name">鲤鱼炫</span>正在池心发光</span></h1></div>' +
      '<div class="ly-photo-tow" data-photo-tow-layer aria-live="off"></div>' +
      '<div class="ly-home-left">' +
        '<a class="ly-bottle-cta" href="#/wall">' + homeIcon('bottle') + '<div><b>池心有漂流瓶</b><small>点击进入水友留言湾</small></div>' + homeIcon('arrow') + '</a>' +
        '<section class="ly-pool-card sm-start-card">' + homeHeading('compass', '第一次来？', '<small>START HERE</small>') +
          '<p>三分钟认识 ' + esc(name) + '：主播通行证、性格标签、直播间黑话梗百科与高光大事件都在这里。</p>' +
          '<a class="ly-guide" href="#/archive">新人入坑指南' + homeIcon('arrow') + '</a></section>' +
        renderHomePortals(d) +
      '</div>' +
      '<div class="ly-home-right"><aside class="ly-live-card ly-pool-card">' +
        homeHeading('live', '直播现场', '<span class="ly-live-state"></span>') +
        liveRow('直播时长', 'duration') + liveRow('今日弹幕', 'chats') + liveRow('已收录内容', 'items') +
        liveRow('房间号', 'room') + liveRow('粉丝牌', 'badge') + '<button type="button" class="ly-live-row ly-sky-trigger" aria-haspopup="dialog" aria-controls="lyWeather"><span>鱼塘天气</span><b></b>' + homeIcon('arrow') + '</button>' +
      '</aside>' + renderHomeNotices(s) + '</div></section>';
  }

  var BOTTLES_PER_PAGE = 12;
  var bottleArt = '<span class="ly-bottle-float" aria-hidden="true">' +
    '<span class="ly-bottle-cap"></span><span class="ly-bottle-glass">' +
    '<span class="ly-bottle-paper"></span><span class="ly-bottle-shine"></span></span></span>';
  function bottlePosition(index) { var positions = [[11, 18], [30, 11], [50, 19], [70, 12], [86, 26], [17, 47], [38, 43], [60, 42], [82, 52], [12, 73], [36, 72], [65, 71]]; return positions[index % positions.length]; }
  function noteDetail(note) { if (!note) return '<div class="ly-wall-detail-empty"><span class="ly-bottle-big">◌</span><h3>点一只漂流瓶</h3><p>每一只瓶子里，都有水友写给鲤鱼炫的一句话。</p></div>'; var vBadge = Number(note.member_verified) === 1 ? ' <span class="ly-verified-badge">✓ 已认证虎牙</span>' : ''; return '<div class="ly-wall-detail-note"><div class="ly-detail-kicker">BOTTLE #' + esc(String(note.id).padStart(2, '0')) + '</div><h3>@' + esc(note.nick || '水友') + vBadge + '</h3><p>' + esc(note.content || '') + '</p><div class="ly-detail-foot"><span>' + esc(note.created_at ? new Date(note.created_at).toLocaleDateString('zh-CN') : '刚刚') + '</span><button type="button" class="ly-like-btn" data-sm-like="' + esc(note.id) + '">♥ ' + fmtInt(note.likes) + '</button></div></div>'; }
  function wallPond(d) {
    var notes = Array.isArray(d.notes) ? d.notes : [];
    var totalPages = Math.max(1, Math.ceil(notes.length / BOTTLES_PER_PAGE));
    ui.wallPage = Math.max(0, Math.min(totalPages - 1, Number(ui.wallPage) || 0));
    var start = ui.wallPage * BOTTLES_PER_PAGE;
    var pageNotes = notes.slice(start, start + BOTTLES_PER_PAGE);
    var selected = pageNotes.find(function (n) { return Number(n.id) === Number(ui.selectedNoteId); }) || null;
    var bottles = pageNotes.map(function (n, i) {
      var pos = bottlePosition(i);
      var nick = n.nick || '水友', content = n.content || '', mark = Number(n.member_verified) === 1 ? ' ✓' : '';
      var edge = (pos[0] <= 14 ? ' is-edge-left' : (pos[0] >= 80 ? ' is-edge-right' : '')) + (pos[1] <= 26 ? ' is-edge-top' : '');
      var placement = '--x:' + pos[0] + '%;--y:' + pos[1] + '%;--phase:-' + (i * 1370) + 'ms';
      return '<button type="button" class="ly-drift-bottle' + edge + (selected && Number(selected.id) === Number(n.id) ? ' is-selected' : '') + '" data-ly-bottle="' + esc(n.id) + '" style="' + placement + '" aria-label="查看 @' + esc(nick) + ' 的漂流瓶">' +
        bottleArt + '<span class="ly-bottle-nick">@' + esc(nick + mark) + '</span><span class="ly-bottle-tooltip"><span>' + esc('@' + nick + mark + '：' + content) + '</span></span></button>';
    }).join('');
    if (!bottles) bottles = '<button type="button" class="ly-drift-bottle is-empty" data-ly-empty-bottle aria-label="写下第一只漂流瓶">' + bottleArt + '<span class="ly-bottle-nick">第一只漂流瓶</span></button>';
    var pager = totalPages > 1
      ? '<div class="ly-wall-pager" role="navigation" aria-label="漂流瓶翻页">' +
          '<button type="button" class="ly-pager-btn" data-wall-prev' + (ui.wallPage <= 0 ? ' disabled' : '') + '>‹ 上一批</button>' +
          '<span class="ly-pager-info">' + (ui.wallPage + 1) + ' / ' + totalPages + ' 池</span>' +
          '<button type="button" class="ly-pager-btn" data-wall-next' + (ui.wallPage >= totalPages - 1 ? ' disabled' : '') + '>下一批 ›</button>' +
          '<button type="button" class="ly-pager-btn is-rand" data-wall-rand>换一批</button>' +
        '</div>'
      : '';
    var cleanName = String((d.star && d.star.name) || '鲤鱼炫').replace(/【牛牛】/g, '');
    var html = '<div class="ly-wall-water-label">' + esc(cleanName) + ' 的水友留言湾</div>' + bottles +
      (pager || '<div class="ly-wall-pond-hint">点一只瓶子查看留言</div>');
    return { html: html, selected: selected, name: cleanName, count: notes.length };
  }
  function renderWall(d) {
    var pond = wallPond(d);
    return '<section class="ly-page ly-wall-page" data-route-page="wall"><div class="ly-page-head"><div><div class="ly-kicker">DRIFT BOTTLE BAY · 漂流瓶湾</div><h1>把一句话，放进池心</h1><p>每池展示 12 只漂流瓶，点击瓶子查看完整留言，翻页可看全部。</p></div><span class="ly-count-badge">' + String(pond.count).padStart(2, '0') + ' 瓶</span></div><div class="ly-wall-grid"><div class="ly-wall-pond">' + pond.html + '</div><aside class="ly-wall-side"><div class="ly-wall-detail" id="lyWallDetail" aria-live="polite">' + noteDetail(pond.selected) + '</div><form class="ly-wall-form" id="smWallForm"><div class="ly-card-kicker">THROW A BOTTLE · 投放一只新瓶</div><input class="ly-input sm-inp" name="nick" required maxlength="24" aria-label="你的昵称" placeholder="你的昵称"><textarea class="ly-textarea sm-ta" name="content" required maxlength="240" aria-label="给鲤鱼炫的留言" placeholder="写下一句给 ' + esc(pond.name) + ' 的话"></textarea><button type="submit" class="ly-btn ly-btn-primary">放入漂流瓶 <span>↗</span></button></form></aside></div></section>';
  }
  function renderInner(route, content) { var names = { archive: '鱼塘档案', clips: '水下切片', gallery: '倒影图库', submit: '投放投稿' }, english = { archive: 'ARCHIVE', clips: 'CLIPS', gallery: 'GALLERY', submit: 'SUBMIT' }; return '<section class="ly-page ly-inner-page" data-route-page="' + route + '"><div class="ly-page-head"><div><div class="ly-kicker">' + english[route] + ' · 鲤鱼炫鱼塘</div><h1>' + names[route] + '</h1><p>从池面往下看，直播档案、切片、写真和水友投稿都在这里沉着光。</p></div><span class="ly-watermark">LIYUXUAN / POND</span></div><div class="ly-inner-content">' + content + '</div></section>'; }

  function renderSongAdmin() {
    var list = songState.songs.map(function (s) { return '<article class="ly-song-admin-item"><div><b>' + esc(s.title) + '</b><span>' + esc(s.artist || '鲤鱼炫鱼塘曲单') + ' · ' + esc(s.date || '未标日期') + '</span></div><div class="ly-song-admin-actions"><button type="button" class="ly-mini-btn" data-song-set="' + esc(s.id) + '">' + (String(songState.serverActiveId) === String(s.id) ? '今日播放中' : '设为今日') + '</button><button type="button" class="ly-mini-btn is-danger" data-song-delete="' + esc(s.id) + '">删除</button></div></article>'; }).join('');
    var authHint = songState.error && /401|登录|管理员/.test(songState.error) ? '<p class="ly-error">请先登录 <a href="/admin">后台管理员账号</a>，再上传或管理歌曲。</p>' : '';
    return '<section class="ly-page ly-song-admin-page" data-route-page="song-admin"><div class="ly-page-head"><div><div class="ly-kicker">SONG ROOM · 每日一曲</div><h1>管理鱼塘里的歌</h1><p>上传 MP3（≤ 8MB）到服务器，选择今天播放的声音。</p></div><a class="ly-btn ly-btn-ghost" href="#/home">返回池面 <span>→</span></a></div><div class="ly-song-admin-grid"><form class="ly-song-form" id="lySongForm"><div class="ly-card-kicker">UPLOAD A TRACK</div><label>歌曲标题<input class="ly-input" name="title" required maxlength="80" placeholder="例如：晴天的鱼鳞"></label><label>演唱者 / 来源<input class="ly-input" name="artist" maxlength="60" placeholder="可填写歌手或曲目来源"></label><label>展示日期<input class="ly-input" name="date" type="date"></label><label>MP3 音源（≤ 8MB）<input class="ly-file" name="file" type="file" accept="audio/mpeg,.mp3" required></label><button type="submit" class="ly-btn ly-btn-primary">上传到服务器 <span>↗</span></button><p class="ly-form-note">仅总站长可上传 MP3（二进制流直写磁盘，上限 8MB）。为保护音乐版权，请仅上传原创、无版权或已获授权音频，勿上传翻唱或商用歌曲。上传前请先登录 <a href="/admin">后台管理员</a>。</p>' + authHint + '</form><div class="ly-song-list"><div class="ly-card-kicker">SERVER PLAYLIST · 服务器曲库</div>' + (songState.error && !authHint ? '<p class="ly-error">' + esc(songState.error) + '</p>' : '') + (list || '<p class="ly-muted">还没有歌曲，先上传一首 MP3。</p>') + '</div></div></section>';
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
      var response = await fetch('/api/admin/me', { cache: 'no-store' });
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
    return template.innerHTML;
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
  var directionChecks = 0;
  function refreshGallery() {
    if (state.route !== 'gallery') return;
    if (lightboxDialog.open) { galleryPending = true; return; }
    var active = document.activeElement;
    var id = active.dataset.smLb, filter = active.dataset.smGfilt;
    var content = view.querySelector('.ly-inner-content');
    content.innerHTML = renderMedia('gallery', state.data, window.NiuniuStarModules);
    if (id || filter) {
      var old = Array.from(content.querySelectorAll('[data-sm-lb], [data-sm-gfilt]')).find(function (el) {
        return id ? el.dataset.smLb === id : el.dataset.smGfilt === filter;
      });
      if (old) old.focus({ preventScroll: true });
    }
  }
  function checkPhotoDirections(photos) {
    photos.forEach(function (photo) {
      var url = photo.image_url;
      if (photoDirections.has(url)) return;
      if (['desktop', 'mobile'].includes(photo.aspect) && photo.tags === galleryLabels[photo.aspect]) {
        photoDirections.set(url, photo.aspect);
        return;
      }
      photoDirections.set(url, null);
      directionChecks++;
      var img = new Image();
      function finish(direction) {
        photoDirections.set(url, direction);
        directionChecks--;
        if (directionChecks || galleryFrame || state.route !== 'gallery') return;
        galleryFrame = requestAnimationFrame(function () {
          galleryFrame = 0;
          refreshGallery();
        });
      }
      img.onload = function () { finish(img.naturalHeight > img.naturalWidth ? 'mobile' : 'desktop'); };
      img.onerror = function () { finish(photo.aspect === 'mobile' ? 'mobile' : 'desktop'); };
      var source = imageUrl(photo.thumb_url) || imageUrl(photo.preview_url) || imageUrl(url);
      if (source) img.src = source;
      else img.onerror();
    });
  }

  // 在完整列表上筛选，再交给公共组件生成这一批卡片。翻批期间保持同一份顺序。
  function clipBatch(d, offset, count) {
    var clips = clipResults.slice(offset, offset + count).map(function (clip) {
      var cover = imageUrl(clip.cover_thumb_url) || imageUrl(clip.cover_preview_url) || imageUrl(clip.cover_url);
      return { ...clip, cover_url: cover, url: imageUrl(clip.url) || '#', featured: !offset && clip.featured };
    });
    var template = document.createElement('template');
    template.innerHTML = window.NiuniuStarModules.renderClipsPage({ ...d, clips: clips, stickers: [] }, ui);
    var content = template.content;
    content.querySelector('#smStickersSec')?.remove();
    content.querySelectorAll('video').forEach(function (video) { video.preload = 'none'; });
    content.querySelectorAll('img').forEach(function (img) { img.decoding = 'async'; });
    clipCount = offset + clips.length;
    if (clipQuery.trim() && !clipCount) {
      var empty = content.querySelector('.sm-empty');
      empty.querySelector('h3').textContent = '没有找到匹配的切片';
      empty.querySelector('p').textContent = '试试其他标题、作者或平台。';
    }
    return template;
  }

  function filterClips(d) {
    var keyword = clipQuery.trim().toLowerCase();
    clipResults = d.clips.filter(function (clip) {
      return (ui.clipPlat === 'all' || ui.clipPlat === clip.platform) &&
        (!keyword || [clip.title, clip.author_nick].join(' ').toLowerCase().includes(keyword));
    });
  }

  function updateClipControls(root) {
    var moreClips = root.querySelector('[data-ly-more-clips]');
    moreClips.hidden = clipCount >= clipResults.length;
    var total = state.data.clips.length;
    root.querySelector('.sm-sec-meta').textContent = clipQuery.trim() || ui.clipPlat !== 'all'
      ? '匹配 ' + clipResults.length + ' / ' + total + ' 条'
      : String(total).padStart(2, '0') + ' CLIPS';
    root.querySelector('.ly-clip-count').textContent = '已显示 ' + clipCount + ' / ' + clipResults.length + ' 条';
    root.querySelectorAll('[data-sm-cplat]').forEach(function (button) {
      var active = button.dataset.smCplat === ui.clipPlat;
      button.classList.toggle('is-on', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function renderClips(d) {
    filterClips(d);
    var template = clipBatch(d, 0, Math.max(clipCount, clipBatchSize));
    var root = template.content;
    var filters = root.querySelector('.sm-lex-bar');
    filters.insertAdjacentHTML('beforeend', '<label class="ly-clip-search">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></svg>' +
      '<input type="search" aria-label="搜索切片标题或作者" placeholder="搜索标题或作者" value="' + esc(clipQuery) + '" maxlength="100"></label>');
    root.querySelector('.sm-sec').insertAdjacentHTML('beforeend', '<div class="ly-clip-footer"><span class="ly-clip-count" role="status"></span>' +
      '<button class="ly-btn ly-btn-ghost" type="button" data-ly-more-clips>加载更多</button></div>');
    updateClipControls(root);
    return template.innerHTML;
  }

  function updateClips(append) {
    var grid = view.querySelector('.sm-bili-grid, .sm-empty');
    if (!grid || state.route !== 'clips') return;
    if (append && clipCount >= clipResults.length) return;
    if (!append) filterClips(state.data);
    var batch = clipBatch(state.data, append ? clipCount : 0, clipBatchSize);
    var next = batch.content.querySelector('.sm-bili-grid, .sm-empty');
    if (append) {
      var first = next.firstElementChild;
      grid.append(...next.children);
      if (document.activeElement.matches('[data-ly-more-clips]:focus-visible')) {
        (first.querySelector('video') || first).focus({ preventScroll: true });
      }
    } else grid.replaceWith(next);
    updateClipControls(view);
  }

  function bindClips() {
    var search = view.querySelector('.ly-clip-search input');
    function searchClips(e) {
      if (e.isComposing || search.value === clipQuery) return;
      clipQuery = search.value;
      updateClips(false);
    }
    search.addEventListener('input', searchClips);
    search.addEventListener('compositionend', searchClips);
    var moreClips = view.querySelector('[data-ly-more-clips]');
    moreClips.addEventListener('click', function () { updateClips(true); });
    if (window.IntersectionObserver) {
      clipObserver = new IntersectionObserver(function (entries) {
        if (moreClips.isConnected && !moreClips.hidden && entries[entries.length - 1].isIntersecting) updateClips(true);
      }, { rootMargin: '0px 0px 240px' });
      clipObserver.observe(moreClips);
    }
  }

  function renderMedia(route, d, modules) {
    if (route === 'clips') return renderClips(d);
    var template = document.createElement('template');
    var groups = { desktop: [], mobile: [], fanart: d.fanart.slice(), stickers: d.stickers };
    var photos = [];
    d.wallpapers.forEach(function (item) {
      var filename = String(item.image_url || '').split(/[?#]/)[0].split('/').pop();
      if (fanartFiles.has(filename)) groups.fanart.push({ ...item, kind: 'fanart' });
      else photos.push(item);
    });
    checkPhotoDirections(photos);
    var loadingPhotos = false;
    photos.forEach(function (photo) {
      var direction = photoDirections.get(photo.image_url);
      if (direction) groups[direction].push(photo);
      else loadingPhotos = true;
    });
    var candidates = loadingPhotos ? ['desktop', 'mobile'] : Object.keys(groups);
    var activeTab = ui.galFilter || candidates.find(function (key) { return groups[key].length; }) || 'desktop';
    var onlyStickers = activeTab === 'stickers';
    // 只把选中分类传给公共组件，避免按接口的默认方向重复筛选。
    galleryItems = groups[activeTab];
    var galleryData = { ...d, wallpapers: galleryItems.map(function (item) {
      var original = imageUrl(item.image_url);
      var preview = imageUrl(item.preview_url);
      var thumb = imageUrl(item.thumb_url);
      return { ...item, id: Number(item.id), image_url: original, thumb_url: thumb,
        preview_url: original.toLowerCase().endsWith('.gif') ? (preview || original) : (thumb || preview) };
    }), fanart: [] };
    template.innerHTML = modules.renderGalleryPage(galleryData, { ...ui, galFilter: 'all' });
    var gallery = template.content;
    var masonry = gallery.querySelector('.sm-gal-masonry');
    if (masonry) masonry.dataset.lyLayout = activeTab;
    gallery.querySelectorAll('[data-sm-lb]').forEach(function (img) {
      img.tabIndex = 0;
      img.setAttribute('role', 'button');
      img.setAttribute('aria-label', '查看原图 ' + img.alt);
    });
    var filters = gallery.querySelector('.sm-lex-bar');
    gallery.querySelector('.sm-sec-h2').textContent = '写真、二创与表情包';
    var labels = galleryLabels;
    filters.replaceChildren();
    Object.keys(groups).forEach(function (key) {
      var tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'sm-fpill' + (key === activeTab ? ' is-on' : '');
      tab.dataset.smGfilt = key;
      tab.setAttribute('aria-pressed', String(key === activeTab));
      var loading = loadingPhotos && (key === 'desktop' || key === 'mobile');
      tab.textContent = labels[key] + ' (' + (loading ? '…' : groups[key].length) + ')';
      filters.append(tab);
    });
    if (!groups[activeTab].length) {
      var empty = gallery.querySelector('.sm-empty');
      if (loadingPhotos && (activeTab === 'desktop' || activeTab === 'mobile')) {
        empty.textContent = '正在整理图库…';
      } else {
        empty.querySelector('h3').textContent = '还没有' + labels[activeTab];
        empty.querySelector('p').textContent = '欢迎投递第一张' + labels[activeTab] + '！';
      }
    }
    gallery.querySelectorAll('a[href="#/submit"]').forEach(function (link) {
      link.href = onlyStickers ? submitUrl('sticker') : submitUrl('gallery', activeTab);
      link.textContent = '+ 投递' + labels[activeTab];
    });
    if (!onlyStickers) return template.innerHTML;
    gallery.querySelectorAll('[data-sm-dl]').forEach(function (save) {
      var copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'sm-gal-dl';
      copy.dataset.smCopy = save.getAttribute('href');
      copy.textContent = '复制';
      save.firstChild.textContent = '保存';
      save.before(copy);
    });
    return template.innerHTML;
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
    var kind = ui.submitKind;
    form.addEventListener('reset', function () {
      submissionDrafts.delete(kind);
      // 公共模块发布成功后 reset。同步清除上次识别的提示与校验状态。
      setTimeout(function () {
        if (!form.isConnected) return;
        if (kind === 'clip') form.elements.url.dispatchEvent(new Event('input'));
        if (kind === 'gallery') form.elements.kind.dispatchEvent(new Event('change'));
        if (kind === 'meme') {
          form.querySelector('.ly-new-category').setCustomValidity('');
          form.querySelector('select').dispatchEvent(new Event('change'));
        }
      }, 0);
    });
    if (ui.submitKind === 'meme') bindMemeForm(form, d.memes);
    else if (ui.submitKind === 'clip') bindClipForm(form);
    else bindGalleryForm(form);
    form.querySelectorAll('.sm-field').forEach(function (field, i) {
      var control = field.querySelector('input, select, textarea');
      control.id = 'lySubmitField' + i;
      field.querySelector('label').htmlFor = control.id;
    });
  }

  // 同一投稿页内切换类型时暂存表单节点（含文件），不把用户输入写进持久存储。
  function switchSubmission() {
    var previous = view.querySelector('#smSubmitForm');
    if (!previous || previous.dataset.smKind === ui.submitKind) return;
    var draft = submissionDrafts.get(ui.submitKind);
    view.querySelectorAll('[data-sm-skind]').forEach(function (button) {
      button.classList.toggle('is-on', button.dataset.smSkind === ui.submitKind);
    });
    if (draft) {
      previous.replaceWith(draft);
      submissionDrafts.delete(ui.submitKind);
      if (ui.submitKind === 'meme') populateMemeCategories(draft, state.data.memes);
      if (ui.submitKind === 'gallery') draft.elements.kind.dispatchEvent(new Event('change'));
    } else {
      var template = document.createElement('template');
      template.innerHTML = window.NiuniuStarModules.renderSubmitPage(state.data, ui);
      previous.replaceWith(template.content.querySelector('#smSubmitForm'));
      bindSubmission(state.data);
    }
  }

  function render(changePage) {
    if (!state.data || !window.NiuniuStarModules || !view) return;
    stopReflectionCarousel();
    if (clipObserver) { clipObserver.disconnect(); clipObserver = null; }
    view.classList.toggle('ly-new-page', changePage === true);
    syncNav(changePage === true); updateLive(state.data); syncTopbar();
    var d = state.data, M = window.NiuniuStarModules, html = '';
    var waiting = !state.realLoaded && !['home', 'song-admin', 'submit'].includes(state.route);
    if (waiting) html = retryBox.hidden ? loadingHtml : '';
    else if (state.route === 'home') html = renderHome(d);
    else if (state.route === 'wall') html = renderWall(d);
    else if (state.route === 'song-admin') html = renderSongAdmin();
    else if (state.route === 'archive') html = renderInner('archive', renderArchive(d, M));
    else if (state.route === 'clips' || state.route === 'gallery') html = renderInner(state.route, renderMedia(state.route, d, M));
    else if (state.route === 'submit') html = renderInner('submit', M.renderSubmitPage(d, ui));
    view.innerHTML = html;
    if (state.route === 'submit') bindSubmission(d);
    if (state.route === 'archive') syncMemeActions();
    if (!waiting && state.route === 'wall') bindWallBottles();
    if (!waiting && state.route === 'clips') bindClips();
    if (state.route === 'home') {
      syncHomeLiveCard(d);
      var weatherButton = view.querySelector('.ly-sky-trigger');
      if (weatherButton && window.LyWeather) window.LyWeather.bind(weatherButton);
      else if (weatherButton) weatherButton.hidden = true;
      if (state.realLoaded) startReflectionCarousel(state.data);
    }
    if (state.route === 'home' && window.LyPondScene) window.LyPondScene.setMode('home');
    if (state.route !== 'home' && state.route !== 'wall' && window.LyPondScene) window.LyPondScene.setMode('ambient');
    if (state.route === 'wall' && window.LyPondScene) window.LyPondScene.setMode('wall');
    if (!songState.ready) syncPlayer(false);
    if (playerEl) playerEl.classList.toggle('is-collapsed', state.route !== 'home');
    syncPlayerCollapse();
    syncHomePlayer();
  }

  // 保持同一个表单节点，翻页和刷新都不会清空未发送的昵称或正文。
  function updateWall(page, focus) {
    ui.wallPage = page;
    ui.selectedNoteId = 0;
    var pond = wallPond(state.data);
    view.querySelector('.ly-wall-pond').innerHTML = pond.html;
    view.querySelector('.ly-count-badge').textContent = String(pond.count).padStart(2, '0') + ' 瓶';
    view.querySelector('#lyWallDetail').innerHTML = noteDetail(null);
    bindWallBottles();
    if (focus) {
      var target = view.querySelector(focus + ':enabled') || view.querySelector('.ly-pager-btn:enabled');
      if (target) target.focus({ preventScroll: true });
    }
  }

  function bindWallBottles() {
    var notes = (state.data && Array.isArray(state.data.notes)) ? state.data.notes : [];
    var bottleBtns = view.querySelectorAll('[data-ly-bottle]');
    bottleBtns.forEach(function (button) {
      button.addEventListener('click', function () {
        var nextId = Number(button.getAttribute('data-ly-bottle')) || 0;
        ui.selectedNoteId = nextId;
        bottleBtns.forEach(function (btn) {
          btn.classList.toggle('is-selected', Number(btn.getAttribute('data-ly-bottle')) === nextId);
        });
        var detail = document.getElementById('lyWallDetail');
        if (detail) {
          var selected = notes.find(function (n) { return Number(n.id) === nextId; }) || null;
          detail.innerHTML = noteDetail(selected);
          if (window.innerWidth < 900) {
            detail.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'nearest' });
          }
        }
      });
    });
    var empty = view.querySelector('[data-ly-empty-bottle]');
    if (empty) empty.addEventListener('click', function () { var input = view.querySelector('[name="nick"]'); if (input) input.focus(); });
    var totalPages = Math.max(1, Math.ceil(notes.length / BOTTLES_PER_PAGE));
    var prevBtn = view.querySelector('[data-wall-prev]');
    var nextBtn = view.querySelector('[data-wall-next]');
    var randBtn = view.querySelector('[data-wall-rand]');
    if (prevBtn) prevBtn.addEventListener('click', function () { if (ui.wallPage > 0) updateWall(ui.wallPage - 1, '[data-wall-prev]'); });
    if (nextBtn) nextBtn.addEventListener('click', function () { if (ui.wallPage < totalPages - 1) updateWall(ui.wallPage + 1, '[data-wall-next]'); });
    if (randBtn) randBtn.addEventListener('click', function () {
      if (totalPages <= 1) return;
      var next = ui.wallPage;
      while (next === ui.wallPage) next = Math.floor(Math.random() * totalPages);
      updateWall(next, '[data-wall-rand]');
    });
  }
  function updateHomeContent() {
    var d = state.data;
    // 连接状态改变时保留现场的天气按钮、相框和播放器。
    view.querySelector('.sm-home-portal-wrap').outerHTML = renderHomePortals(d);
    view.querySelector('.ly-notice-card').outerHTML = renderHomeNotices(d.star);
    syncHomeLiveCard(d);
  }

  async function refreshStarData() {
    if (refreshing) return;
    refreshing = true;
    retryButton.disabled = true;
    var firstLoad = !state.realLoaded;
    var status = document.getElementById('lyRetryText');
    if (!retryBox.hidden) status.textContent = '正在重新连接鱼塘…';
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 15000);
    try {
      var response = await fetch('/api/cosmos/star/' + encodeURIComponent(SLUG), { cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error('请求失败');
      var fresh = await response.json();
      if (!fresh || !fresh.star || typeof fresh.star !== 'object') throw new Error('数据不完整');
      state.data = normalizeData(fresh);
      state.realLoaded = true;
      retryBox.hidden = true;
    } catch (_) {
      status.textContent = firstLoad ? '鱼塘数据暂时无法获取，请检查网络。' : '刷新失败，当前显示上次加载的内容。';
      retryBox.hidden = false;
    } finally {
      clearTimeout(timer);
      refreshing = false;
      retryButton.disabled = false;
    }
    updateLive(state.data);
    if (state.route === 'home') {
      if (firstLoad) updateHomeContent();
      else syncHomeLiveCard(state.data);
      if (state.realLoaded && !photoTowHost && !photoTowReadyHandler) startReflectionCarousel(state.data);
    } else if (state.route === 'submit') {
      // 只补齐分类，保留已经填写的文字和选择的文件。
      if (firstLoad && state.realLoaded && ui.submitKind === 'meme') populateMemeCategories(view.querySelector('#smSubmitForm'), state.data.memes);
    } else if (firstLoad && state.route !== 'song-admin') render();
  }
  retryButton.addEventListener('click', refreshStarData);

  function setZoom(zoomed) {
    var img = lbStage.querySelector('img');
    var width = img && img.clientWidth;
    lbStage.classList.toggle('is-zoomed', zoomed);
    lbZoom.setAttribute('aria-pressed', String(zoomed));
    lbZoom.textContent = zoomed ? '还原' : '放大';
    if (!img) return;
    img.style.width = zoomed ? (width * 2) + 'px' : '';
    if (zoomed) {
      lbStage.scrollLeft = (lbStage.scrollWidth - lbStage.clientWidth) / 2;
      lbStage.scrollTop = (lbStage.scrollHeight - lbStage.clientHeight) / 2;
    }
  }

  function showImage(step) {
    if (!lightboxItems.length) return;
    lightboxIndex = (lightboxIndex + step + lightboxItems.length) % lightboxItems.length;
    var item = lightboxItems[lightboxIndex];
    var src = imageUrl(item.image_url);
    lbTitle.textContent = item.title || '倒影原图';
    lbTitle.title = lbTitle.textContent;
    lbDownload.href = src;
    lbDownload.hidden = !src;
    document.getElementById('lbPager').hidden = lightboxItems.length < 2;
    document.getElementById('lbCount').textContent = (lightboxIndex + 1) + ' / ' + lightboxItems.length;
    lbStage.querySelector('img')?.remove();
    setZoom(false);
    lbZoom.disabled = true;
    lbRetry.hidden = true;
    lbStatus.parentNode.hidden = false;
    lbStatus.textContent = '正在加载原图…';
    var img = new Image();
    img.alt = item.title || '倒影原图';
    img.decoding = 'async';
    img.hidden = true;
    lbStage.append(img);
    img.onload = function () {
      if (!img.isConnected) return;
      img.hidden = false;
      lbStatus.parentNode.hidden = true;
      lbZoom.disabled = false;
    };
    img.onerror = function () {
      if (!img.isConnected) return;
      lbStatus.textContent = '原图暂时无法显示';
      lbRetry.hidden = !src;
    };
    if (src) img.src = src;
    else img.onerror();
  }

  function openLightbox(item) {
    if (!lightboxDialog || !item) return;
    // 池面只看点中的照片，图库在当前分类内连续浏览。
    var index = state.route === 'gallery' ? galleryItems.findIndex(function (photo) { return photo.id === item.id; }) : -1;
    lightboxItems = index < 0 ? [item] : galleryItems;
    lightboxIndex = Math.max(0, index);
    setPhotoTowPause('dialog', true);
    showImage(0);
    lightboxDialog.showModal();
  }

  function bindLightbox() {
    view.addEventListener('error', function (event) {
      var img = event.target;
      if (!img.matches('img[data-sm-lb]') || img.dataset.lyTried) return;
      var item = galleryItems.find(function (photo) { return String(photo.id) === img.dataset.smLb; });
      var preview = item && imageUrl(item.preview_url);
      if (preview && preview !== img.getAttribute('src')) {
        img.dataset.lyTried = '1';
        img.src = preview;
      }
    }, true);
    document.getElementById('lbClose').addEventListener('click', function () { lightboxDialog.close(); });
    document.getElementById('lbPrev').addEventListener('click', function () { showImage(-1); });
    document.getElementById('lbNext').addEventListener('click', function () { showImage(1); });
    lbRetry.addEventListener('click', function () { showImage(0); });
    lbZoom.addEventListener('click', function () { setZoom(!lbStage.classList.contains('is-zoomed')); });
    lbStage.addEventListener('dblclick', function (e) { if (e.target.tagName === 'IMG') lbZoom.click(); });
    lightboxDialog.addEventListener('keydown', function (e) {
      if (lightboxItems.length < 2 || lbStage.classList.contains('is-zoomed') || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        showImage(e.key === 'ArrowRight' ? 1 : -1);
      }
    });
    view.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-sm-lb]')) {
        e.preventDefault();
        e.target.click();
      }
    });
    var start;
    lbStage.addEventListener('touchstart', function (e) {
      start = e.touches.length === 1 && lightboxItems.length > 1 && !lbStage.classList.contains('is-zoomed') ? e.touches[0] : null;
    }, { passive: true });
    lbStage.addEventListener('touchcancel', function () { start = null; });
    lbStage.addEventListener('touchend', function (e) {
      if (!start) return;
      var dx = e.changedTouches[0].clientX - start.clientX;
      var dy = e.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx) > Math.max(44, Math.abs(dy) * 1.5)) showImage(dx < 0 ? 1 : -1);
    }, { passive: true });
    lightboxDialog.addEventListener('close', function () {
      if (lightboxDialog.open) return;
      lightboxItems = [];
      lbStage.querySelector('img')?.remove();
      if (galleryPending) { galleryPending = false; refreshGallery(); }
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

  bindLightbox();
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
  window.addEventListener('hashchange', function () {
    if (thanksDialog.open) thanksDialog.close();
    if (lightboxDialog.open) lightboxDialog.close();
    var rotation = document.getElementById('lyRotationDialog');
    if (rotation.open) rotation.close();
  });
  // 筛选仍由公共模块处理，地址同步后可直接分享或刷新当前分类。
  view.addEventListener('click', function (event) {
    var submit = event.target.closest('[data-sm-skind]');
    if (submit) {
      var kind = submit.dataset.smSkind;
      if (kind === ui.submitKind) {
        event.stopImmediatePropagation();
        return;
      }
      submissionDrafts.set(ui.submitKind, view.querySelector('#smSubmitForm'));
      ui.submitTab = 'desktop';
      ui.submitCategory = submissionDrafts.get(kind)?.querySelector('select')?.value ?? null;
      history.replaceState(history.state, '', submitUrl(kind));
    }
    var filter = event.target.closest('[data-sm-gfilt]');
    if (filter) {
      var tab = filter.dataset.smGfilt;
      history.replaceState(history.state, '', '#/gallery?tab=' + encodeURIComponent(tab));
    }
  });
  function refreshModule() {
    if (state.route === 'clips') updateClips(false);
    else if (state.route === 'wall') updateWall(ui.wallPage);
    else if (state.route === 'gallery') refreshGallery();
    else if (state.route === 'submit') switchSubmission();
    else render();
  }
  window.NiuniuStarModules.bindInteractions({ root: view, slug: SLUG, getData: function () { return state.data; }, ui: ui, rerender: refreshModule, toast: toast, openLightbox: openLightbox });
  bindSongEvents();
  window.addEventListener('hashchange', function () {
    if (state.route === 'clips') clipScroll = window.scrollY;
    submissionDrafts.clear();
    var previous = state.route;
    state.route = parseRoute();
    checkMemeAccess();
    render(previous !== state.route);
    window.scrollTo({ top: state.route === 'clips' ? clipScroll : 0, behavior: 'instant' });
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkMemeAccess(); });
  window.addEventListener('scroll', syncTopbar, { passive: true });
  state.route = parseRoute(); state.data = normalizeData(fallbackData()); render();
  checkMemeAccess();
  loadSongs().then(function () { if (state.route === 'song-admin') render(); });
  refreshStarData();
  refreshTimer = setInterval(function () { if (!document.hidden) refreshStarData(); }, 60000);
  document.fonts && document.fonts.ready ? document.fonts.ready.then(function () { document.body.classList.remove('ly-font-pending'); document.body.classList.add('ly-font-ready'); }) : document.body.classList.add('ly-font-ready');
  window.addEventListener('beforeunload', function () { clearInterval(refreshTimer); stopReflectionCarousel(); });
})();
