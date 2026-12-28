// Home only. The six inner headers keep the Pages wooden-board carousel.
'use strict';
window.LyHomeGallery = function ({state, photoTowDuration, openLightbox, reflectionPhotos, galleryLabels, lightboxDialog}) {
  const byId = id => document.getElementById(id);
  var reflectionTimer = null;
  var photoTowAnimation = null;
  var photoTowObserver = null;
  var towMotion = null;
  var photoTowGeneration = 0;
  var photoTowHost = null;
  var photoTowReadyHandler = null;
  var photoTowTimerStartedAt = 0;
  var photoTowRemaining = 0;
  var photoTowCallback = null;
  var photoTowPaused = false;
  let pondController = null;
  document.addEventListener('ly-pond-activity', (e) => {
    if (e.detail) pondController?.clearWater();
    else pondController?.releaseWater();
  });
  var photoTowPauseReasons = { hover: false, focus: false, dialog: false, hidden: false, box: false, outside: false, route: false };
  function allowedUrl(value) {
    return typeof value === 'string' && /^(?:https?:\/\/|\/(?![\/\\]))/i.test(value) && !/[\s\\]/.test(value);
  }
  function reflectionScenes(d, cycleIndex) {
    const photos = reflectionPhotos(d);
    const landscape = photos.filter(p => p.tags === galleryLabels.desktop);
    const portrait = photos.filter(p => p.tags === galleryLabels.mobile);
    // For an odd portrait count, rotate the omitted photo on each pass.
    if (portrait.length > 1 && portrait.length % 2) portrait.splice(cycleIndex % portrait.length, 1);
    var scenes = [],
      portraitIndex = 0,
      landscapeIndex = 0;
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
    if (portrait.length === 1) scenes.push({ orientation: 'portrait', photos: portrait });
    return scenes;
  }

  // 按公开图库 ID 配置，未配置的照片留白。两张照片标题相同时只在左侧题字。
  const byPhotoId = {
    94: ['以下犯上', 'Rebel'],
    98: ['蓝调回眸', 'Blue Hour'],
    99: ['长廊听雪', 'Hushed Snow'],
    100: ['雪落眉间', 'Snowfall'],
    102: ['掌心微光', 'A Little Light'],
    110: ['白纱夜曲', 'Veil of Night'],
    111: ['粉色约定', 'Pink Promise'],
    113: ['一曲未央', 'Mid Song'],
    118: ['圣诞限定', 'Christmas Special'],
    119: ['圣诞限定', 'Christmas Special'],
    120: ['流光加冕', 'Crowned in Light'],
    121: ['春日', 'Spring'],
    122: ['春日', 'Spring'],
    123: ['朱檐飞白', 'Under the Eaves'],
    124: ['簪花小像', 'Floral Portrait'],
    125: ['簪花小像', 'Floral Portrait'],
    126: ['风捎来的温柔', 'A Gentle Breeze'],
    129: ['夏日', 'Summer'],
    130: ['夏日', 'Summer'],
    133: ['暮色临江', 'River at Dusk'],
    134: ['江畔星火', 'River Sparks'],
    135: ['魔法少女', 'Magical Girl'],
    136: ['学生时代', 'School Days'],
    139: ['街灯初上', 'First Lights'],
    140: ['领结心事', 'Tied in a Bow'],
    141: ['灯下红裙', 'Scarlet Night'],
    142: ['千金大小姐', 'The Heiress'],
    143: ['人间花火', 'Wild Sparks'],
    144: ['人间花火', 'Wild Sparks'],
    145: ['琥珀灯影', 'Amber Light'],
    152: ['花笺寄愿', 'A Paper Wish'],
    153: ['炭火正暖', 'Warm Embers'],
    155: ['小厨娘', 'Little Chef'],
    156: ['蓝裙夜游', 'A Night in Blue'],
    157: ['晴天来信', 'Dear Summer'],
    158: ['午后玩伴', 'Playmates'],
    164: ['雪场初晴', 'Winter Sun'],
    167: ['为长公主献出心脏！', 'My Heart for the Princess Royal!'],
    168: ['发梢微光', 'Rim Light'],
    170: ['鲤鱼鼓腮', 'Puffed Cheeks'],
    171: ['逆光侧影', 'In Silhouette'],
    179: ['绒绒冬日', 'Soft Winter'],
    181: ['财神爷', 'God of Wealth'],
    183: ['黑天鹅', 'Black Swan'],
    185: ['灯市回眸', 'City Lights'],
    186: ['日落之后', 'Afterglow'],
  };
  function inscription(photo) {
    const pair = byPhotoId[photo.id];
    return pair ? { title: pair[0], english: pair[1] } : null;
  }
  function decorate(scene) {
    const titles = scene.photos.map(inscription);
    const same = titles.length === 2 && titles[0] && titles[0].title === titles[1]?.title;
    if (same) titles[1] = null;
    return {
      ...scene,
      titles,
      title: titles
        .filter(Boolean)
        .map(x => x.title)
        .join(' · '),
      theme: scene.orientation,
      shared: !!same,
    };
  }
  // 选集沿用轮播分组及原始序号。打开后才创建缩略图，筛选不改变轮播顺序。
  let thumbObserver;
  function installIndex(scenes, selectedIndex) {
    const modal = byId('sequence'),
      list = byId('sequenceList'),
      indexButton = byId('indexTrigger');
    const choices = [...modal.querySelectorAll('[data-layout]')];
    thumbObserver?.disconnect();
    list.replaceChildren();
    let built = false;
    byId('sequenceCount').textContent =
      scenes.length + ' 组 · ' + scenes.reduce((n, s) => n + s.photos.length, 0) + ' 张';
    function loadThumb(img) {
      if (img.hasAttribute('src')) return;
      const sources = [
        ...new Set([img.dataset.thumb, img.dataset.preview, img.dataset.original].filter(allowedUrl)),
      ];
      img.onload = () => img.classList.add('ready');
      img.onerror = () => {
        if (sources.length) img.src = sources.shift();
        else {
          img.alt = '图片暂不可用';
          img.classList.add('missing');
        }
      };
      if (sources.length) img.src = sources.shift();
    }
    thumbObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (modal.open && entry.isIntersecting) {
            thumbObserver.unobserve(entry.target);
            loadThumb(entry.target);
          }
      },
      { root: list, rootMargin: '85px 0px' }
    );
    modal.onclose = () => thumbObserver?.disconnect();
    function showLayout(layout, locate) {
      for (const c of choices) c.setAttribute('aria-pressed', String(c.dataset.layout === layout));
      const current = selectedIndex();
      [...list.children].forEach((b, i) => {
        b.hidden = layout !== 'all' && b.dataset.count !== layout;
        b.setAttribute('aria-current', String(i === current));
      });
      list.scrollTop = 0;
      const active = list.children[current];
      if (locate && active) {
        const rect = active.getBoundingClientRect();
        list.scrollTop = rect.top - list.getBoundingClientRect().top - (list.clientHeight - rect.height) / 2;
      }
      thumbObserver.disconnect();
      for (const img of list.querySelectorAll('button:not([hidden]) img:not([src])'))
        thumbObserver.observe(img);
    }
    for (const c of choices) c.onclick = () => showLayout(c.dataset.layout, false);
    byId('locateFrame').onclick = () => {
      showLayout('all', true);
      list.children[selectedIndex()]?.focus({ preventScroll: true });
    };
    function buildIndex() {
      scenes.forEach((scene, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.scene = String(i + 1);
        b.dataset.count = String(scene.photos.length);
        b.setAttribute(
          'aria-label',
          '第 ' +
            (i + 1) +
            ' 组，' +
            (scene.photos.length === 2 ? '双幅' : '单幅') +
            (scene.title ? '，' + scene.title : '')
        );
        const strip = document.createElement('div');
        strip.className = 'proof-strip';
        for (const photo of scene.photos) {
          const img = new Image();
          img.alt = '';
          img.decoding = 'async';
          img.draggable = false;
          img.dataset.thumb = photo.thumb_url || '';
          img.dataset.preview = photo.preview_url || '';
          img.dataset.original = photo.image_url || '';
          strip.append(img);
        }
        const label = document.createElement('div');
        label.className = 'proof-caption';
        const n = document.createElement('b');
        n.textContent = String(i + 1).padStart(2, '0');
        label.append(n);
        if (scene.title) {
          const t = document.createElement('span');
          t.textContent = scene.title;
          label.append(t);
        }
        b.append(strip, label);
        b.onclick = () => {
          modal.close();
          jump?.(i - selectedIndex(), i);
        };
        list.append(b);
      });
      built = true;
    }
    indexButton.onclick = () => {
      if (!built) buildIndex();
      if (!modal.open) modal.showModal();
      showLayout('all', true);
    };
    if (modal.open) indexButton.onclick();
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let autoplay = !reduced.matches,
    jump = null,
    clockAnim = null;
  // 组号始终对应选集。只打乱播放路径，保留竖图配对、题字和组号深链。
  let chosen = null, playOrder = [];
  function preparePhotoOrder(scenes) {
    const count = scenes.length;
    if (!count || playOrder.length === count) return;
    playOrder = scenes.map((_, i) => i);
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [playOrder[i], playOrder[j]] = [playOrder[j], playOrder[i]];
    }

    // 重新进入池面、修改轮播设置时，继续当前组。首次打开优先使用指定组号。
    const requested = Number(new URLSearchParams(location.search).get('group'));
    if (chosen !== null) chosen %= count;
    else if (Number.isInteger(requested) && requested >= 1 && requested <= count) chosen = requested - 1;
    else {
      // 同一标签页刷新时尽量换一组开场，不存整份播放记录。
      const key = 'ly-photo-first';
      const firstId = () => String(scenes[playOrder[0]].photos[0].id);
      try {
        if (count > 1 && sessionStorage.getItem(key) === firstId()) {
          const j = 1 + Math.floor(Math.random() * (count - 1));
          [playOrder[0], playOrder[j]] = [playOrder[j], playOrder[0]];
        }
        sessionStorage.setItem(key, firstId());
      } catch (_) { /* 禁用存储时仍使用本次的随机顺序。 */ }
      chosen = playOrder[0];
    }
    const start = playOrder.indexOf(chosen);
    [playOrder[0], playOrder[start]] = [playOrder[start], playOrder[0]];
  }
  const rail = document.querySelector('.folio');
  const progressFill = rail.querySelector('.folio-progress > span');
  const photoStatus = document.getElementById('photoStatus');
  function galleryMessage(text) {
    rail.hidden = true;
    photoStatus.hidden = false;
    photoStatus.querySelector('span').textContent = text;
  }
  const switcher = document.getElementById('toggle');
  function displaySwitch() {
    switcher.classList.toggle('paused', !autoplay);
    switcher.setAttribute('aria-label', autoplay ? '暂停自动轮播' : '继续自动轮播');
    switcher.title = switcher.getAttribute('aria-label');
  }
  let railTimer;
  function wakeRail() {
    clearTimeout(railTimer);
    rail.classList.add('awake');
    railTimer = setTimeout(() => rail.classList.remove('awake'), 1800);
  }
  rail.addEventListener('pointerdown', wakeRail, { passive: true });

  function step(delta) {
    if (!lake.dataset.waterScene && jump && !document.querySelector('dialog[open]')) jump(delta);
  }
  displaySwitch();
  switcher.onclick = () => {
    autoplay = !autoplay;
    displaySwitch();
    step(0);
  };
  document.getElementById('previous').onclick = () => step(-1);
  document.getElementById('next').onclick = () => step(1);
  window.addEventListener('keydown', e => {
    if (
      (state.route !== 'home' && !lake.contains(e.target)) ||
      e.target.closest?.('input,textarea,select,[contenteditable],#friend,.lyx') ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.repeat ||
      document.querySelector('dialog[open]')
    )
      return;
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      wakeRail();
      step(e.key === 'ArrowRight' ? 1 : -1);
    }
  });
  let gesture = null,
    noTapUntil = 0;
  const lake = document.getElementById('lake');
  lake.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.target.closest('.folio,#dock')) return;
    gesture = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointercancel', () => (gesture = null));
  window.addEventListener('pointerup', e => {
    if (!gesture || gesture.id !== e.pointerId) return;
    const dx = e.clientX - gesture.x,
      dy = e.clientY - gesture.y;
    gesture = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > 1.3 * Math.abs(dy)) {
      noTapUntil = performance.now() + 380;
      step(Math.sign(dx));
    }
  });
  lake.addEventListener(
    'click',
    e => {
      if (performance.now() < noTapUntil && e.target.closest('.ly-tow-photo')) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true
  );
  function clearReflectionTimer() {
    if (reflectionTimer) window.clearTimeout(reflectionTimer);
    reflectionTimer = null;
    photoTowCallback = null;
    photoTowRemaining = 0;
  }

  function stopReflectionCarousel() {
    pondController?.cancelVisit();
    pondController = null;
    thumbObserver?.disconnect();
    byId('sequenceList').replaceChildren();
    jump = null;
    clockAnim?.cancel();
    clockAnim = null;
    photoTowGeneration++;
    rail.hidden = true;
    if (photoTowReadyHandler) {
      document.removeEventListener('ly-pond-ready', photoTowReadyHandler);
      photoTowReadyHandler = null;
    }
    clearReflectionTimer();
    if (photoTowAnimation) {
      try {
        photoTowAnimation.cancel();
      } catch (_) {
        /* The browser may already have finished it. */
      }
    }
    photoTowAnimation = null;
    detachTow();
    if (photoTowHost) photoTowHost.replaceChildren();
    photoTowHost = null;
    photoTowPaused = false;
    photoTowPauseReasons = { hover: false, focus: false, dialog: false, hidden: !!document.hidden, box: false, outside: false, route: false };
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

  function pauseHoldTimer() {
    if (!reflectionTimer) return;
    photoTowRemaining = Math.max(0, photoTowRemaining - (performance.now() - photoTowTimerStartedAt));
    window.clearTimeout(reflectionTimer);
    reflectionTimer = null;
  }

  function syncPhotoTowPause() {
    var shouldPause = Object.keys(photoTowPauseReasons).some(function (key) {
      return photoTowPauseReasons[key];
    });
    if (shouldPause === photoTowPaused) return;
    photoTowPaused = shouldPause;
    if (towMotion) towMotion.paused = shouldPause;
    if (clockAnim && clockAnim.playState !== 'idle') {
      if (shouldPause) clockAnim.pause();
      else if (autoplay && !lake.dataset.waterScene) clockAnim.play();
    }
    if (shouldPause) {
      pauseHoldTimer();
      if (photoTowAnimation && photoTowAnimation.playState === 'running') photoTowAnimation.pause();
      return;
    }
    if (photoTowAnimation && photoTowAnimation.playState === 'paused') photoTowAnimation.play();
    if (!lake.dataset.waterScene && autoplay && photoTowCallback) schedulePhotoTow(photoTowCallback, photoTowRemaining, photoTowGeneration);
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
      var primary = [photo.preview_url, photo.thumb_url, photo.image_url].find(allowedUrl);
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

  // 只在照片入场时采样题字下方的 12 × 6 个像素，跨域照片保留默认渐变。
  function setCaptionShade(ink, src, id) {
    try {
      const probe = document.createElement('canvas');
      probe.width = 12;
      probe.height = 6;
      const ctx = probe.getContext('2d');
      const right = [98, 94, 103].includes(Number(id));
      ctx.drawImage(
        src,
        src.naturalWidth * (right ? 0.4 : 0.02),
        src.naturalHeight * 0.66,
        src.naturalWidth * 0.58,
        src.naturalHeight * 0.32,
        0,
        0,
        12,
        6
      );
      const pixels = ctx.getImageData(0, 0, 12, 6).data;
      let sum = 0;
      for (let i = 0; i < pixels.length; i += 4)
        sum += pixels[i] * 0.2126 + pixels[i + 1] * 0.7152 + pixels[i + 2] * 0.0722;
      const light = sum / (probe.width * probe.height);
      ink.style.setProperty('--shade', (0.28 + 0.49 * Math.min(1, light / 192)).toFixed(2));
    } catch {
      /* 采样失败不影响看图。 */
    }
  }

  function buildTowTrack(host, scene, images) {
    var track = document.createElement('div');
    track.className = 'ly-tow-track';
    var board = document.createElement('div');
    board.className = 'ly-tow-board';
    board.setAttribute('role', 'group');
    board.setAttribute('aria-label', scene.title || '鱼塘写真');
    scene.photos.forEach(function (photo, index) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'ly-tow-photo';
      button.setAttribute('aria-label', '查看原图 ' + (photo.title || index + 1));
      images[index].alt = '';
      images[index].draggable = false;
      button.appendChild(images[index]);
      button.addEventListener('click', function () {
        openLightbox(photo);
      });
      board.appendChild(button);
    });
    board.dataset.theme = scene.theme;
    board.classList.toggle('pair', images.length === 2);
    board.classList.toggle('shared', scene.shared);
    scene.photos.forEach((photo, i) => {
      const button = board.children[i],
        copy = scene.titles[i];
      button.dataset.photo = String(photo.id);
      if (!copy) return;
      const ink = document.createElement('span');
      setCaptionShade(ink, images[i], photo.id);
      ink.className = 'imprint';
      ink.setAttribute('aria-hidden', 'true');
      const han = document.createElement('span');
      han.className = 'han';
      han.textContent = copy.title;
      if (copy.english) {
        const en = document.createElement('span');
        en.className = 'eng';
        en.textContent = copy.english;
        ink.append(en);
      }
      ink.append(han);
      button.append(ink);
    });
    var school = document.createElement('canvas');
    school.className = 'ly-tow-koi';
    school.setAttribute('aria-hidden', 'true');
    track.append(school, board);
    host.replaceChildren(track);

    // Keep the board centered. The school's canvas extends beyond all four edges.
    var ratios = images.map(function (img) {
      return img.naturalWidth / img.naturalHeight;
    });
    var combinedRatio = ratios.reduce(function (sum, ratio) {
      return sum + ratio;
    }, 0);
    var motion = {
      paused: photoTowPaused,
      sway: (Math.random() < .5 ? -1 : 1) * (.78 + Math.random() * .22),
      get moving() { return !!photoTowAnimation && !photoTowPaused; },
      // Start the push a little before the photo gains speed.
      get thrust() {
        if (!photoTowAnimation) return 0;
        const { duration, frequency, phase } = motion.run;
        const t = (photoTowAnimation.currentTime || 0) / duration;
        return Math.cos(frequency * t + phase + .9) * Math.sin(Math.PI * t) ** 2;
      },
      get velocity() {
        if (!photoTowAnimation) return 0;
        // Sample the same path as the compositor, including changes of pace.
        const { path, duration, direction, origin } = motion.run;
        const i = Math.min(path.length - 2, Math.floor((photoTowAnimation.currentTime || 0) * (path.length - 1) / duration));
        const travel = direction * motion.distance - origin;
        return travel * (path[i + 1] - path[i]) * (path.length - 1) * 1000 / duration;
      },
    };
    towMotion = motion;
    function layout() {
      if (!track.isConnected || motion !== towMotion) return;
      var style = getComputedStyle(board);
      const pair = images.length === 2,
        frameRatios = ratios;
      board.classList.toggle('single', !pair);
      var gaps = pair ? parseFloat(style.columnGap) : 0;
      var width = host.clientWidth - 2 * parseFloat(style.paddingLeft) - gaps;
      var height = host.clientHeight - 2 * parseFloat(style.paddingTop);
      var imageHeight = Math.max(1, Math.min(height, width / combinedRatio));
      // On phones keep wide photographs clear of the floating companion.
      const spot = document.getElementById('buddy');
      let delta = 0;
      if (spot && !spot.hidden && innerWidth < 960 && innerHeight > 500) {
        const r = spot.getBoundingClientRect(),
          box = host.getBoundingClientRect();
        const extra = Math.min(box.height * 0.27, Math.max(0, r.bottom + 9 - box.top));
        if (
          r.top < box.top + box.height * 0.18 &&
          r.left > innerWidth * 0.58 &&
          (innerWidth + imageHeight * combinedRatio) * 0.5 > r.left + 5
        ) {
          imageHeight = Math.min(imageHeight, height - extra);
          delta = Math.max(0, extra - (height - imageHeight) / 2);
        }
      }
      track.style.top = Math.round(delta) + 'px';
      images.forEach(function (img, index) {
        img.style.width = imageHeight * frameRatios[index] + 'px';
        img.style.height = imageHeight + 'px';
      });
      board.style.setProperty('--unit', Math.min(imageHeight * 0.01, combinedRatio * imageHeight * 0.009) + 'px');
      board.style.setProperty('--iw', combinedRatio * imageHeight + 'px');
      for (const b of board.querySelectorAll('.ly-tow-photo')) {
        const ink = b.querySelector('.imprint');
        if (!ink) continue;
        const w = b.offsetWidth,
          h = b.offsetHeight;
        const sz = Math.min(
          (w * 0.84) / (ink.querySelector('.han').textContent.length * 1.12),
          h * (pair ? 0.084 : 0.105),
          w * (pair ? 0.128 : 0.087),
          pair ? 44 : 65
        );
        ink.style.setProperty('--cn', Math.max(11, sz) + 'px');
        ink.style.setProperty('--en', Math.max(11, Math.min(24, sz * 0.48)) + 'px');
        ink.classList.toggle('compact', h < 146 || w < 139 || sz < 15);
        ink.classList.toggle('narrow', w < 92 || h < 79);
      }
      const room = Math.max(0, (host.clientHeight - board.offsetHeight) / 2);
      rail.style.setProperty('--near', Math.round(Math.min(innerHeight * .085, room * .79)) + 'px');
      // Use the unrotated canvas bounds, including on a mid-glide resize.
      // Only one of the two margins travels past the bank. The outer
      // margin is for fish peeling away from the stationary frame.
      motion.distance = window.innerWidth / 2 + (track.offsetWidth + school.offsetWidth) / 4 + 24;
      if (window.LyPondScene && window.LyPondScene.setTow) window.LyPondScene.setTow(school, motion);
    }
    layout();
    photoTowObserver = new ResizeObserver(layout);
    if (!photoTowPauseReasons.route) photoTowObserver.observe(host);
    return track;
  }

  function driftFrames(entering, direction, from, duration, startSlope, endSlope) {
    const height = Math.min(26, innerHeight * .028, innerWidth * .038);
    const roll = Math.min(2.2, 1.85 * innerHeight / innerWidth * 1.6);
    const strength = towMotion.sway * Math.min(1, duration / 1900);
    const steps = Math.max(24, Math.min(144, Math.ceil(duration / 65)));
    const phase = Math.random() * Math.PI * 2;
    const frequency = 2 * Math.PI * Math.max(1, duration / (1550 + Math.random() * 500));
    const frames = [], path = [];
    // Vary the rate along the cubic. The envelope and its derivative vanish
    // at both ends, so a redirect keeps its momentum and a landing stays level.
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const swell = Math.sin(Math.PI * t) ** 2;
      const beat = frequency * t + phase;
      const pulse = Math.sin(beat) * swell * Math.min(.15, duration / 19000) / frequency;
      const u = t + pulse, v = 1 - u;
      const progress = u * (v * v * startSlope + u * v * (3 - endSlope) + u * u);
      path.push(progress);
      const coast = 1 - t * t * (3 - 2 * t);
      const lift = (entering ? -.66 : .52) * Math.sin(2 * Math.PI * t) + .16 * Math.sin(beat - .8);
      const lean = direction * ((entering ? -.88 : .78) * Math.cos(1.35 * Math.PI * t) + .12 * Math.sin(beat));
      const y = (from?.y ?? 0) * coast + height * strength * swell * lift;
      const angle = (from?.angle ?? 0) * coast + roll * strength * swell * lean;
      const edge = direction * (entering ? (from ? 0 : progress - 1) : progress);
      const x = (from?.x ?? 0) * (1 - progress);
      frames.push({
        translate: 'calc((50vw + 50% + var(--school) + 24px) * ' + edge + ' + ' + x + 'px)',
        transform: 'translateY(' + y + 'px) rotate(' + angle + 'deg)',
      });
    }
    towMotion.run = { path, duration, frequency, phase, direction: entering && from ? 0 : direction, origin: from?.x ?? 0 };
    return frames;
  }

  function animatePhotoTow(track, phase, generation, direction = 1, manual = false, from = null, water = false) {
    if (generation !== photoTowGeneration || !track.isConnected) return Promise.resolve(false);
    var entering = phase === 'enter';
    track.dataset.phase = phase;
    track.dataset.direction = String(direction);
    const pace = Math.max(0.74, Math.min(1.6, Math.sqrt(window.innerWidth / 1440)));
    let duration = photoTowDuration(phase) * pace;
    let startSlope = entering ? 1.2 : 0, endSlope = entering ? 0 : 1.2;
    if (manual && !water) {
      const distance = towMotion.distance;
      const travel = from ? (entering ? 0 : direction * distance) - from.x : direction * distance;
      // Short course corrections need time to turn, even close to the center.
      const scale = Math.max(0.88, Math.min(1.16, pace));
      duration = Math.max(200, (entering ? 1050 : 790) * scale * Math.sqrt(Math.abs(travel) / distance));
      // Carry momentum through a redirect. Limit overshoot near either bank.
      startSlope = from
        ? Math.max(-0.85, Math.min(1.6, travel ? from.velocity * duration / (1000 * travel) : 0))
        : 1.25;
      endSlope = entering ? 0 : 1.1;
    }
    if (water) {
      const span = Math.max(1, towMotion.distance);
      const travel = (entering ? 0 : direction * span) - (from?.x ?? -direction * span);
      const full = entering ? 1460 : 1230;
      duration = Math.max(
        210,
        Math.min(
          entering ? 1580 : 1280,
          full * Math.sqrt(Math.abs(travel) / span) * Math.max(0.9, Math.min(1.06, pace)),
        ),
      );
      startSlope = from
        ? Math.max(-0.52, Math.min(1.52, (from.velocity * duration) / (1000 * (travel || 1))))
        : 1.34;
      endSlope = entering ? 0 : 1.22;
    }
    const frames = driftFrames(entering, direction, from, duration, startSlope, endSlope);
    const animation = track.animate(frames, {
      duration,
      fill: 'forwards',
    });
    photoTowAnimation = animation;
    if (photoTowPaused) animation.pause();
    return animation.finished
      .then(function () {
        if (photoTowAnimation !== animation || generation !== photoTowGeneration) return false;
        photoTowAnimation = null;
        track.style.translate = entering ? '' : frames[frames.length - 1].translate;
        animation.cancel();
        return true;
      })
      .catch(function () {
        if (photoTowAnimation === animation) photoTowAnimation = null;
        return false;
      });
  }

  function startReflectionCarousel(d, firstGroup) {
    stopReflectionCarousel();
    const initial = reflectionScenes(d, 0);
    preparePhotoOrder(initial);
    if (document.body.classList.contains('ly-opening')) {
      // Download and decode only the selected group during the opening. The
      // original ready event still controls when the board may enter.
      const first = initial[chosen];
      const pending = first && Promise.all(first.photos.map(preloadPhoto));
      var openingGeneration = photoTowGeneration;
      photoTowReadyHandler = function () {
        photoTowReadyHandler = null;
        if (openingGeneration === photoTowGeneration) startReflectionCarousel(d, pending);
      };
      document.addEventListener('ly-pond-ready', photoTowReadyHandler, { once: true });
      return;
    }
    var host = lake.querySelector('[data-photo-tow-layer]');
    if (!host) return;
    photoTowHost = host;
    var generation = photoTowGeneration;

    photoTowPauseReasons.hidden = !!document.hidden;
    photoTowPauseReasons.box = !!document.querySelector('dialog[open]');
    syncPhotoTowPause();
    if (!host.dataset.galleryEventsBound) {
      // A stationary pointer crossed by a passing board must not strand it half offscreen.
      host.addEventListener('pointermove', function (event) {
        if (event.pointerType === 'mouse' && event.target.closest('[data-phase=rest][data-caption=on]'))
          setPhotoTowPause('hover', true);
      });
      host.addEventListener('pointerleave', function () {
        setPhotoTowPause('hover', false);
      });
      host.addEventListener('focusin', function (event) {
        if (!event.target.matches(':focus-visible') || !event.target.closest('[data-phase=rest][data-caption=on]'))
          return;
        // Keep keyboard focus visible even if the board is between the banks.
        if (photoTowAnimation) {
          if (event.target.closest('[data-phase="enter"]')) photoTowAnimation.finish();
          else photoTowAnimation.currentTime = 0;
        }
        setPhotoTowPause('focus', true);
      });
      host.addEventListener('focusout', function () {
        window.setTimeout(function () {
          if (host.isConnected && !host.contains(document.activeElement) && !(lightboxDialog && lightboxDialog.open))
            setPhotoTowPause('focus', false);
        }, 0);
      });
      host.dataset.galleryEventsBound = 'true';
    }
    if (lightboxDialog && !lightboxDialog.dataset.galleryEventsBound) {
      lightboxDialog.addEventListener('close', function () {
        var target = document.activeElement;
        setPhotoTowPause(
          'focus',
          !!(photoTowHost && photoTowHost.contains(target) && target.matches(':focus-visible'))
        );
        setPhotoTowPause('dialog', false);
      });
      lightboxDialog.dataset.galleryEventsBound = 'true';
    }
    if (!document.documentElement.dataset.homeVisibilityBound) {
      document.addEventListener('visibilitychange', function () {
        setPhotoTowPause('hidden', !!document.hidden);
      });
      document.documentElement.dataset.homeVisibilityBound = 'true';
    }

    let cycle = 0;
    let scenes = initial.map(decorate);
    if (!scenes.length) {
      photoTowHost = null;
      galleryMessage('暂无可展示的写真');
      return;
    }
    const portraitCount = reflectionPhotos(d).filter(p => p.tags === galleryLabels.mobile).length;
    const rotateOdd = portraitCount > 1 && portraitCount % 2 === 1;
    const order = playOrder;
    const atPosition = position => order[(position + order.length) % order.length];
    let active = null, pending = null;
    // Automatic departure still belongs to the visible group. Repeated manual
    // steps, on the other hand, are relative to the last requested destination.
    const selectedIndex = () => pending?.manual ? pending.index : chosen;
    installIndex(scenes, selectedIndex);
    let queued = firstGroup ? { index: chosen, groups: scenes, ready: firstGroup } : null;
    const loadGroup = (index, groups = scenes) => Promise.all(groups[index].photos.map(preloadPhoto));
    async function getGroup(index, dir, groups = scenes, move = null) {
      for (let n = 0; n < scenes.length; n++) {
        const loaded = await (queued?.index === index && queued.groups === groups
          ? queued.ready
          : loadGroup(index, groups));
        if (!alive() || (pending !== move && visit?.waiting !== move)) return null;
        if (loaded.every(Boolean)) return { index, loaded };
        index = atPosition(order.indexOf(index) + dir);
      }
      return null;
    }
    function updateIndexLabel(index = chosen) {
      byId('indexTrigger').setAttribute(
        'aria-label',
        '写真选集，当前第 ' + (index + 1) + ' 组，共 ' + scenes.length + ' 组'
      );
    }
    const alive = () => generation === photoTowGeneration && host.isConnected;
    // Keep this carousel and its original decoded frame alive throughout a pond visit.
    let visit = null,
      settleTimer;
    function setWaterPhase(phase) {
      if (phase) lake.dataset.waterScene = phase;
      else delete lake.dataset.waterScene;
      host.inert = rail.inert = !!phase;
      if (towMotion) towMotion.moored = phase === 'clear';
    }
    // Recheck once the book or the radial menu closes, without polling an idle tab.
    const waitForWater = new MutationObserver(resumeIfReady);
    function cancelReturn() {
      clearTimeout(settleTimer);
      waitForWater.disconnect();
      document.removeEventListener('visibilitychange', resumeIfReady);
    }
    function resumeIfReady() {
      cancelReturn();
      returnPrint();
    }
    function cancelVisit() {
      cancelReturn();
      visit = null;
      setWaterPhase('');
    }
    function clearWater() {
      cancelReturn();
      if (visit && !visit.returning) {
        visit.busy = true;
        return;
      }
      const previous = visit;
      const job = {
        busy: true,
        returning: false,
        waiting: previous?.waiting || pending,
        continueHold: previous ? previous.continueHold : active?.dataset.phase === 'rest' && !pending,
      };
      visit = job;
      pending = null;
      pauseHoldTimer();
      clockAnim?.pause();
      gesture = null;
      setWaterPhase('leaving');
      setPhotoTowPause('hover', false);
      setPhotoTowPause('focus', false);
      const pet = document.querySelector('#buddy')?.getBoundingClientRect();
      const bank = pet && pet.x + pet.width * 0.5 < innerWidth * 0.5 ? 1 : -1;
      job.edge = bank;
      if (!active) {
        setWaterPhase('clear');
        return;
      }
      const from = interrupt();
      active.dataset.caption = 'off';
      const sign = Math.sign(from.x);
      // If a print is already near a bank, coast there instead of crossing the pool twice.
      if (Math.abs(from.x) > towMotion.distance * 0.23) job.edge = sign;
      else if (Math.abs(from.velocity) > 90) job.edge = Math.sign(from.velocity);
      const moor = () => {
        if (!alive() || visit !== job || job.returning) return;
        setWaterPhase('clear');
        active.dataset.phase = 'moored';
      };
      if (reduced.matches || Math.abs(from.x) >= towMotion.distance - 2) return moor();
      animatePhotoTow(active, 'exit', generation, job.edge, true, from, true).then((ok) => {
        if (ok) moor();
      });
    }
    function releaseWater() {
      if (!visit || visit.returning) return;
      visit.busy = false;
      clearTimeout(settleTimer);
      settleTimer = setTimeout(returnPrint, reduced.matches ? 0 : 800);
    }
    async function returnPrint() {
      const job = visit;
      if (!job || job.busy || job.returning || !alive()) return;
      if (document.hidden) {
        document.addEventListener('visibilitychange', resumeIfReady, { once: true });
        return;
      }
      const panel = document.querySelector('#fin-book[open],#friend:not([hidden])');
      if (panel) {
        waitForWater.observe(panel, { attributes: true, attributeFilter: ['open', 'hidden'] });
        return;
      }
      if (job.waiting) {
        const move = job.waiting;
        const result = await move.ready;
        if (!alive() || job !== visit || job.busy) return;
        job.waiting = null;
        if (result) {
          if (cycle !== move.cycle) {
            cycle = move.cycle;
            scenes = move.groups;
            installIndex(scenes, selectedIndex);
          }
          detachTow();
          active.remove();
          show(result.index, result.loaded);
        } else updateIndexLabel();
      }
      if (!active) return cancelVisit();
      job.returning = true;
      const midway = !!photoTowAnimation;
      const from = midway ? interrupt() : null;
      setWaterPhase('returning');
      if (!reduced.matches) {
        const ok = await animatePhotoTow(active, 'enter', generation, -job.edge, true, from, true);
        if (!ok || !alive() || visit !== job) return;
      } else active.style.translate = '';
      setWaterPhase('');
      visit = null;
      active.dataset.phase = 'rest';
      active.dataset.caption = 'on';
      if (!job.continueHold || !clockAnim) return hold();
      if (autoplay && !photoTowPaused) {
        clockAnim.play();
        if (photoTowCallback) schedulePhotoTow(photoTowCallback, photoTowRemaining, generation);
      }
    }
    pondController = { clearWater, releaseWater, cancelVisit };
    if (document.querySelector('#buddy[data-play],.tackle')) clearWater();
    function hold() {
      if (!alive() || !active || pending || visit) return;
      active.dataset.phase = 'rest';
      active.dataset.caption = 'on';
      const duration = photoTowDuration('hold');
      clearReflectionTimer();
      clockAnim?.cancel();
      clockAnim = progressFill.animate(
        [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
        { duration, fill: 'forwards' }
      );
      if (!autoplay || photoTowPaused) clockAnim.pause();
      if (autoplay && (scenes.length > 1 || rotateOdd)) schedulePhotoTow(() => change(1, false), duration, generation);
    }
    function interrupt() {
      const rect = active.getBoundingClientRect();
      const bounds = host.getBoundingClientRect();
      const x = rect.left + rect.width / 2 - bounds.left - bounds.width / 2;
      const transform = getComputedStyle(active).transform;
      const matrix = new DOMMatrixReadOnly(transform === 'none' ? undefined : transform);
      const angle = Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
      const velocity = towMotion.velocity;
      photoTowAnimation?.cancel();
      photoTowAnimation = null;
      active.style.translate = '';
      return { x, y: matrix.f, angle, velocity };
    }
    function enter(direction, manual, from = null) {
      if (reduced.matches || from?.x === 0) return hold();
      animatePhotoTow(active, 'enter', generation, direction, manual, from).then(ok => {
        if (ok) hold();
      });
    }
    function restoreCurrent() {
      pending = null;
      photoStatus.hidden = true;
      updateIndexLabel();
      const from = interrupt();
      enter(-Math.sign(from.x), true, from);
    }
    function togglePlayback() {
      if (pending || active.dataset.phase !== 'rest') {
        // Pausing cancels automatic departure, but honors an explicit selection.
        if (!autoplay && !pending?.manual) restoreCurrent();
        return;
      }
      if (!autoplay) {
        pauseHoldTimer();
        clockAnim?.pause();
      } else if (photoTowCallback) {
        if (!photoTowPaused) {
          clockAnim?.play();
          schedulePhotoTow(photoTowCallback, photoTowRemaining, generation);
        }
      } else hold();
    }
    async function change(delta, manual, target) {
      if (!alive() || !active || visit) return;
      if (!delta && target === undefined) return togglePlayback();
      const base = selectedIndex();
      const prior = pending?.manual ? pending : null;
      const position = order.indexOf(base) + delta;
      const index = target ?? atPosition(position);
      const wraps = rotateOdd && target === undefined && (position < 0 || position >= order.length);
      const nextCycle = (prior?.cycle ?? cycle) + (wraps ? Math.sign(delta) : 0);
      if (manual) {
        setPhotoTowPause('hover', false);
        setPhotoTowPause('focus', false);
        if (index === chosen && nextCycle === cycle) {
          if (pending || active.dataset.phase !== 'rest') restoreCurrent();
          return;
        }
        if (prior && !delta) return;
        updateIndexLabel(index);
      }
      clearReflectionTimer();
      clockAnim?.cancel();
      active.dataset.caption = 'off';
      let groups = scenes;
      if (nextCycle !== cycle) {
        if (prior?.cycle === nextCycle) groups = prior.groups;
        else if (nextCycle === cycle + 1 && queued.index === order[0]) groups = queued.groups;
        else groups = reflectionScenes(d, nextCycle).map(decorate);
      }
      const move = { index, cycle: nextCycle, groups, manual };
      pending = move;
      // 下一组统一向右推进，上一组向左。自动播放、箭头与手势共用方向。
      const direction = Math.sign(delta);
      const ready = getGroup(index, direction, groups, move);
      move.ready = ready;
      if (manual) {
        // Share one exit across rapid taps. A superseded load cannot replace
        // the latest selection, even if it finishes after the board has left.
        if (prior) move.exit = prior.exit;
        else {
          const from = interrupt();
          // 进场中继续翻组时顺着指定方向走，只有已经退场的照片才沿原岸离开。
          const leaving = active.dataset.phase === 'exit' && Math.abs(from.x) > towMotion.distance * 0.2;
          const edge = leaving ? Math.sign(from.x) : direction;
          move.exit = reduced.matches || animatePhotoTow(active, 'exit', generation, edge, true, from);
        }
        if (!(await move.exit) || !alive() || pending !== move) return;
        photoStatus.hidden = false;
      } else {
        await new Promise(ok => setTimeout(ok, reduced.matches ? 0 : scenes[chosen].title ? 360 : 60));
      }
      const result = await ready;
      if (!alive() || pending !== move) return;
      if (!result) return restoreCurrent();
      if (!manual && !reduced.matches && !(await animatePhotoTow(active, 'exit', generation, direction))) return;
      if (!alive() || pending !== move) return;
      pending = null;
      if (cycle !== nextCycle) {
        cycle = nextCycle;
        scenes = groups;
        installIndex(scenes, selectedIndex);
      }
      detachTow();
      active.remove();
      show(result.index, result.loaded, direction, manual);
    }
    function show(index, loaded, direction = 1, manual = false) {
      if (!alive()) return;
      chosen = index;
      updateIndexLabel();
      const ahead = atPosition(order.indexOf(index) + 1);
      // Only preload the next group, including the first frame of the next pass.
      const groups = rotateOdd && ahead === order[0] ? reflectionScenes(d, cycle + 1).map(decorate) : scenes;
      queued = { index: ahead, groups, ready: loadGroup(ahead, groups) };
      photoStatus.hidden = true;
      rail.hidden = scenes.length < 2 && !rotateOdd;
      active = buildTowTrack(host, scenes[index], loaded);
      if (visit) {
        active.dataset.phase='moored';
        active.dataset.caption='off';
        setWaterPhase('clear');
        return;
      }
      enter(direction, manual);
    }
    jump = (delta, target) => change(delta, true, target);
    getGroup(chosen, 1).then(result => {
      if (!alive()) return;
      if (result) show(result.index, result.loaded);
      else {
        photoTowHost = null;
        galleryMessage('写真加载失败，稍后自动重试');
      }
    });
  }
  function boxPause() {
    setPhotoTowPause('box', !!document.querySelector('dialog[open]'));
  }
  new MutationObserver(boxPause).observe(document.body, { attributes: true, attributeFilter: ['open'], subtree: true });
  const sequence = byId('sequence');
  sequence.querySelector('.dismiss').onclick = () => sequence.close();
  sequence.addEventListener('click', e => {
    if (e.target !== sequence) return;
    const r = sequence.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) sequence.close();
  });
  const visible = new IntersectionObserver(([entry]) => {
    setPhotoTowPause('outside', !entry.isIntersecting);
  });
  return {
    suspend() {
      if (sequence.open) sequence.close();
      setPhotoTowPause('route', true);
      visible.disconnect();
      photoTowObserver?.disconnect();
    },
    reposition() {
      if (photoTowPauseReasons.route) {
        if (photoTowHost) photoTowObserver?.observe(photoTowHost);
        visible.observe(lake);
        setPhotoTowPause('route', false);
      }
      setPhotoTowPause('hover', false);
      setPhotoTowPause('focus', false);
      boxPause();
    },
    start(data) {
      startReflectionCarousel(data);
      visible.disconnect();
      visible.observe(lake);
    },
    stop() {
      visible.disconnect();
      if (sequence.open) sequence.close();
      stopReflectionCarousel();
    }
  };
};
