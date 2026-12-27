(() => {
  'use strict';
  const q = (s) => document.querySelector(s),
    pet = q('#buddy');
  const paths = {
    back: 'M20 12H4m7-7-7 7 7 7',
    next: 'M9 5l7 7-7 7',
    prev: 'M15 5l-7 7 7 7',
    close: 'M6 6l12 12M6 18 18 6',
    pen: 'M5 15 16.5 3.5a2.8 2.8 0 0 1 4 4L9 19l-5 1 1-5ZM14 6l4 4M13 21h8',
    star: 'M12 2Q13 11 22 12Q13 13 12 22Q11 13 2 12Q11 11 12 2ZM19 2v5m-2.5-2.5h5',
    letter: 'M3 5h18v14H3ZM3 6l9 7 9-7',
    check: 'M4 13l5 5L20 6',
    shuffle: 'M3 6h2q3 0 7 6t7 6h2m-4-4 4 4-4 4M3 18h2q2 0 4-3m6-7q2-2 4-2h2m-4-4 4 4-4 4',
    expand: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
    out: 'M5 19 19 5H7m12 0v12',
    heart: 'M12 20S2 14 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 6-10 12-10 12Z',
    shirt: 'm8 3-6 4 3 5 2-1v10h10V11l2 1 3-5-6-4Q12 10 8 3Z',
    map: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16 8l-2.5 5.5L8 16l2.5-5.5Z',
    plus: 'M12 4v16M4 12h16',
    leaf: 'M4 19Q1 4 21 3q0 19-17 16ZM2 22 15 9',
    hide: 'M4 12h16',
    photo: 'M3 4h18v16H3ZM3 17l6-6 5 5 3-3 4 4M15 8a1 1 0 1 0 .1 0',
  };
  const ic = (n) =>
    `<svg class="l-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[n]}"/></svg>`;
  const btn = (a, html, t = '', cl = '') =>
    `<button type="button" class="${cl}" data-do="${a}" ${t ? 'aria-label="' + t + '" title="' + t + '"' : ''}>${html}</button>`;
  const skins = ['初雪', '春日', '花朝', '星光', '绒耳'];
  let skin = 4, route = '', active = true, hideTimer;
  try {
    skin = Math.max(
      0,
      Math.min(skins.length - 1, Math.trunc(Number(localStorage.getItem('xuan-look') ?? 4)) || 0),
    );
  } catch {}
  const avatar = (i = skin) => `<i class="model model-${i}" aria-hidden="true"></i>`;
  const launcher = document.createElement('button');
  launcher.type = 'button';
  launcher.dataset.panel = 'companion';
  launcher.setAttribute('aria-haspopup', 'dialog');
  launcher.innerHTML = '<i aria-hidden="true"></i>小炫陪伴';
  launcher.addEventListener('click', showHomeBuddy);
  // Keep the map with the other controls, outside the character's touch target.
  const shortcut = document.createElement('button');
  shortcut.type = 'button';
  shortcut.className = 'quick';
  shortcut.dataset.do = 'quick';
  shortcut.title = '导航';
  shortcut.setAttribute('aria-label', '导航');
  shortcut.setAttribute('aria-controls', 'friend');
  shortcut.setAttribute('aria-haspopup', 'dialog');
  shortcut.setAttribute('aria-expanded', 'false');
  shortcut.innerHTML = ic('map');
  shortcut.addEventListener('click', e => {
    if (!fly.hidden && wheel === 'map') closeFly();
    else showFly('map', shortcut, e.detail === 0);
  });
  const fly = document.createElement('section');
  fly.id = 'friend';
  fly.className = 'lyx';
  fly.hidden = true;
  fly.setAttribute('role', 'dialog');
  fly.setAttribute('aria-label', '小炫陪伴');
  document.body.append(fly);
  let lastTrigger = null,
    restoreTimer,
    automatic = true;
  try {
    active = localStorage.getItem('xuan-visible') !== 'no';
  } catch {
    active = true;
  }
  function storeActive(on) {
    active = on;
    try {
      localStorage.setItem('xuan-visible', on ? 'yes' : 'no');
    } catch {}
  }
  function refreshLook() {
    launcher.querySelector('i').innerHTML = '<span class="model model-' + skin + '"></span>';
    launcher.lastChild.textContent = active ? '小炫陪伴' : '显示小炫';
    launcher.classList.add('lyx-face');
    shortcut.hidden = !active;
    if (!active) {
      const lake = q('#lake');
      lake?.style.removeProperty('--portrait-limit');
      lake?.style.removeProperty('--toolbar-shift');
    }
    launcher.title = active ? '小炫陪伴' : '重新显示小炫';
    launcher.setAttribute('aria-label', active ? '小炫陪伴' : '小炫陪伴，重新显示小炫');
  }
  let wheel = 'main';
  const wheelPages = {
    main: [
      ['pond-fish', '钓鱼', 0],
      ['pond-feed', '喂鱼', 1],
      ['collection', '图鉴', 6],
      ['closet', '换装', 2],
      ['map', '导航', 4],
      ['hide', '隐藏', 5],
    ],
    map: [
      ['#/archive', '鱼塘档案', 0],
      ['#/clips', '水下切片', 1],
      ['#/gallery', '倒影图库', 2],
      ['#/wall', '漂流瓶', 3],
    ],
    closet: skins.map((s, i) => ['look-' + i, s, i]),
  };
  function orb([key, name, k], j) {
    let content,
      attrs = '',
      pos = (k % 3) * 50 + '% ' + (k < 3 ? 0 : 100) + '%';
    const picture = '<i class="pearl-art" style="--pos:' + pos + '"></i>';
    if (wheel === 'closet') {
      content = '<span class="portrait">' + avatar(k) + '</span><i class="owned">' + ic('check') + '</i>';
      attrs = ' aria-pressed="' + (skin === k) + '"';
    } else content = picture;
    const isLink = key.startsWith('#'),
      tag = isLink ? 'a' : 'button',
      act = isLink ? 'href="' + key + '"' : 'type="button" data-do="' + key + '"';
    return (
      '<' +
      tag +
      ' ' +
      act +
      attrs +
      ' class="pearl p-' +
      j +
      '" aria-label="' +
      (key === 'hide' ? '隐藏小炫' : name) +
      '" style="--idx:' +
      j +
      '"><span class="shell"><span class="shine"></span>' +
      content +
      '<span class="pname">' +
      name +
      '</span></span></' +
      tag +
      '>'
    );
  }
  function placement(count, rect) {
    const W = innerWidth,
      H = innerHeight,
      cx = rect.x + rect.width * 0.5,
      cy = rect.y + rect.height * 0.5;
    const portrait = W < 600,
      short = H <= 520,
      compact = portrait || short || W < 960;
    const base = short
      ? 53
      : portrait
        ? clip(W * 0.147, 52, 60)
        : compact
          ? 68
          : clip(Math.min(W * 0.06, H * 0.093), 70, 92);
    const ideal = base * (wheel === 'map' ? 1.11 : wheel === 'closet' ? 1.1 : 1);
    const side = cx > W * 0.5 ? -1 : 1;
    const prefer = Math.atan2((H * 0.47 - cy) * 0.76, side * Math.max(W * 0.32, Math.abs(W * 0.5 - cx)));
    const blocked = ['#dock', '.ly-photo-tools', '#lyTopbar', '.ly-home-copy', '#lyGlobalPlayer']
      .map((sel) => q(sel)?.getBoundingClientRect())
      .filter((b) => b && b.width);
    const gap = (x, y, b) =>
      Math.hypot(Math.max(b.left - x, x - b.right, 0), Math.max(b.top - y, y - b.bottom, 0));
    const min = wheel === 'map' ? 61 : 48;
    let best = null;
    for (let size = ideal; size >= Math.min(min, ideal) - 0.2; size = Math.max(min, size - 5)) {
      const outset = size / 2 + 8,
        space = size + Math.max(8, size * 0.18);
      let radius0 = Math.max(
        space * 0.93 + rect.width * 0.38,
        rect.height * 0.5 + outset + 11,
        Math.min(2.04 * base, Math.min(W, H) * 0.375),
      );
      if (portrait && !short && count >= 5) radius0 = base * 2.82;
      for (const ratio of [1, 1.1, 0.92, 1.24, 1.39, 1.54, 1.77, 1.98, 2.18]) {
        const radius = radius0 * ratio,
          step = 2 * Math.asin(Math.min(0.96, space / (radius * 2)));
        if (step * (count - 1) > Math.PI * 1.24) continue;
        for (let a = 0; a < 72; a++) {
          const angle = prefer + ((a % 2 ? -1 : 1) * Math.ceil(a / 2) * Math.PI) / 36,
            pts = [];
          let cost = 5 * (angle - prefer) ** 2 + 54 * (ratio - 1) ** 2 + 1.8 * (ideal - size);
          if (best && cost >= best.cost) continue;
          for (let j = 0; j < count; j++) {
            const phi = angle + (j - (count - 1) * 0.5) * step * -side;
            const x = cx + Math.cos(phi) * radius,
              y = cy + Math.sin(phi) * radius;
            if (x < outset || x > W - outset || y < outset || y > H - outset || gap(x, y, rect) < outset - 3)
              break;
            for (const b of blocked) cost += Math.max(0, outset - gap(x, y, b)) * (portrait ? 0.47 : 0.087);
            if (portrait && count >= 4 && cy < H * 0.45)
              cost +=
                Math.max(
                  0,
                  outset - gap(x, y, { left: W * 0.38, right: W * 0.59, top: H * 0.394, bottom: H * 0.54 }),
                ) * 0.4;
            pts.push({ x, y, phi });
          }
          if (pts.length === count && (!best || cost < best.cost))
            best = { cost, pts, size, radius, angle, step, side, cx, cy };
        }
      }
      if (size <= min || (best && best.cost < 11)) break;
    }
    if (!best) {
      const size = Math.min(52, ideal),
        pts = [];
      for (let y = size * 0.5 + 8; y < H - size * 0.5; y += size + 9)
        for (let x = size * 0.5 + 8; x < W - size * 0.5; x += size + 9)
          if (gap(x, y, rect) > size * 0.5 + 7)
            pts.push({ x, y, phi: Math.atan2(y - cy, x - cx), d: Math.hypot(x - cx, y - cy) });
      best = { pts: pts.sort((a, b) => a.d - b.d).slice(0, count), size, radius: 0, cx, cy, side };
    }
    return best;
  }
  function positionFly() {
    if (fly.hidden || !fly.children.length) return;
    const r = pet.getBoundingClientRect();
    const moon = fly.querySelector('[data-do=hide]');
    const small = innerWidth < 600 && innerHeight > 500;
    if (moon) moon.classList.toggle('satellite', small);
    const items = [...fly.querySelectorAll('.pearl:not(.satellite)')];
    const { pts, size, radius, cx, cy, side } = placement(items.length, r);
    fly.style.setProperty('--diam', size + 'px');
    fly.style.setProperty('--cx', cx + 'px');
    fly.style.setProperty('--cy', cy + 'px');
    fly.style.setProperty('--shade', Math.max(radius + size * 1.7, size * 3.25) + 'px');
    function locate(b, x, y) {
      b.style.left = x + 'px';
      b.style.top = y + 'px';
      b.style.setProperty('--startx', (cx - x) * 0.68 + 'px');
      b.style.setProperty('--starty', (cy - y) * 0.68 + 'px');
    }
    items.forEach((b, j) => locate(b, pts[j].x, pts[j].y));
    let close = fly.querySelector('.pearl-x');
    const circles = pts.map((p) => [p.x, p.y, size / 2]);
    function utility(button, d, selection) {
      let spot = null;
      const R = d * 0.5;
      for (const ratio of [1, 1.22, 1.56, 1.96, 2.42]) {
        for (let j = 0; j < 36; j++) {
          const phi = (j * TAU) / 36;
          const x = clip(cx + Math.cos(phi) * (r.width * 0.48 + R * 0.76) * ratio, R + 6, innerWidth - R - 6);
          const y = clip(cy + Math.sin(phi) * (r.height * 0.51 + R * 0.76) * ratio, R + 6, innerHeight - R - 6);
          const dx = x - cx,
            dy = y - cy;
          const gap = Math.min(...circles.map(([a, b, r]) => Math.hypot(x - a, y - b) - r - R));
          const face = Math.hypot(dx, dy + r.height * 0.21) - r.height * 0.239 - R;
          const away = Math.hypot(dx / (r.width * 0.32 + R), dy / (r.height * 0.44 + R));
          const aim =
            selection === 'hide' ? [side * 0.85, 0.67] : small ? [-side * 0.38, 1] : [-side * 0.84, -0.79];
          const cost =
            Math.hypot(dx / (r.width * 0.48 + R) - aim[0], dy / (r.height * 0.5 + R) - aim[1]) +
            Math.max(0, 9 - gap) * 2 +
            Math.max(0, -face) * 0.3 +
            Math.max(0, 1 - away) * 7 +
            (ratio - 1) * 0.42;
          if (!spot || spot.cost > cost) spot = { x, y, cost };
        }
      }
      circles.push([spot.x, spot.y, R]);
      locate(button, spot.x, spot.y);
    }
    if (small && moon) utility(moon, 50, 'hide');
    utility(close, close.offsetWidth, 'close');
    const halo = fly.querySelector('.tide');
    halo.setAttribute('viewBox', '0 0 ' + innerWidth + ' ' + innerHeight);
    let paths = '';
    if (radius) {
      const path = (r, a, b) =>
        'M' +
        (cx + r * Math.cos(a)) +
        ' ' +
        (cy + r * Math.sin(a)) +
        ' A' +
        r +
        ' ' +
        r +
        ' 0 ' +
        (Math.abs(b - a) > Math.PI ? 1 : 0) +
        ' ' +
        (side < 0 ? 1 : 0) +
        ' ' +
        (cx + r * Math.cos(b)) +
        ' ' +
        (cy + r * Math.sin(b));
      const a = pts[0].phi,
        b = pts.at(-1).phi;
      paths =
        '<path d="' +
        path(radius, a, b) +
        '" stroke="#ffe4ab" stroke-opacity=".66" stroke-width="1.1"/><path d="' +
        path(radius - 6, a, b) +
        '" stroke="#c7faff" stroke-opacity=".54" stroke-dasharray="1 5" stroke-linecap="round"/>';
      for (let j = 1; j < pts.length; j++) {
        const f = (pts[j - 1].phi + pts[j].phi) * 0.5,
          dx = cx + radius * Math.cos(f),
          dy = cy + radius * Math.sin(f);
        paths +=
          '<path transform="translate(' +
          dx +
          ',' +
          dy +
          ')" d="M0 -4 Q.6 -.6 3.6 0 Q.6 .6 0 4 Q-.6 .6 -3.6 0 Q-.6 -.6 0 -4" fill="#ffe8ac"/>';
      }
    }
    halo.innerHTML = paths;
  }
  function closeFly(focus = false) {
    if (fly.hidden) return;
    if (!motionPref.matches && route === 'home') {
      const origin = pet.getBoundingClientRect();
      const trail = document.createElement('div');
      trail.className = 'lyx ebb';
      trail.setAttribute('aria-hidden', 'true');
      for (const child of fly.querySelectorAll('.pearl')) {
        const r = child.getBoundingClientRect(),
          chip = document.createElement('span');
        chip.className = 'fading';
        chip.style.cssText =
          'left:' + r.x + 'px;top:' + r.y + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
        chip.style.setProperty('--dx', (origin.x + origin.width * 0.5 - r.x - r.width * 0.5) * 0.54 + 'px');
        chip.style.setProperty('--dy', (origin.y + origin.height * 0.5 - r.y - r.height * 0.5) * 0.54 + 'px');
        trail.append(chip);
      }
      document.body.append(trail);
      setTimeout(() => trail.remove(), 198);
    }
    fly.hidden = true;
    fly.replaceChildren();
    shortcut.setAttribute('aria-expanded', 'false');
    launcher.classList.remove('chosen');
    pet.classList.remove('wheel-open');
    pet.querySelector('.mini-model')?.setAttribute('aria-expanded', 'false');
    launcher.setAttribute('aria-expanded', 'false');
    if (focus && lastTrigger?.isConnected) lastTrigger.focus({ preventScroll: true });
  }
  function showFly(page, trigger, focus = false) {
    still?.stop();
    if (route !== 'home' || pet.hidden) return;
    if (pet.classList.contains('by-heading') && scrollY > 9) window.scrollTo({ top: 0, behavior: 'instant' });
    if (page === 'closet') prioritizeCloset();
    if (page === 'main' && skin !== 4 && !saver && !motionPref.matches) loadWater();
    if (trigger && !fly.contains(trigger)) lastTrigger = trigger;
    if (fly.hidden) {
      requestPose('idle');
      pet.querySelector('.say')?.classList.remove('show');
      if (!motionPref.matches) {
        const r = pet.getBoundingClientRect();
        water()?.waveAt(r.x + r.width / 2, r.bottom, 0.71);
      }
    }
    wheel = page;
    fly.hidden = false;
    launcher.classList.add('chosen');
    pet.classList.add('wheel-open');
    pet.querySelector('.mini-model')?.setAttribute('aria-expanded', 'true');
    launcher.setAttribute('aria-expanded', 'true');
    shortcut.setAttribute('aria-expanded', String(page === 'map'));
    fly.dataset.ring = page;
    fly.setAttribute('aria-label', { main: '小炫陪伴', closet: '换装', map: '导航' }[page]);
    fly.innerHTML =
      '<svg class="tide" aria-hidden="true" fill="none"></svg>' +
      wheelPages[page].map(orb).join('') +
      btn(
        page === 'main' ? 'dismiss' : 'orbit',
        ic(page === 'main' ? 'close' : 'back'),
        page === 'main' ? '关闭' : '返回',
        'pearl-x',
      );
    positionFly();
    if (focus || trigger?.matches(':focus-visible')) fly.querySelector('.pearl')?.focus({ preventScroll: true });
  }
  fly.addEventListener('keydown', (e) => {
    const all = [...fly.querySelectorAll('.pearl,.pearl-x')],
      n = all.indexOf(document.activeElement);
    if (n < 0) return;
    const d = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
    if (!d) return;
    e.preventDefault();
    all[(n + d + all.length) % all.length].focus({ preventScroll: true });
  });

  function showHomeBuddy() {
    launcher.classList.remove('bring-back');
    if (!active) {
      storeActive(true);
      automatic = true;
      mini();
      requestPose('wave');
    }
    if (!fly.hidden) {
      closeFly();
      return;
    }
    showFly('main', launcher, launcher.matches(':focus-visible'));
  }

  function homeSpot() {
    const lake = q('#lake');
    if (route !== 'home' || !lake || pet.hidden || !automatic || pet.dataset.play) return;
    const top = q('#lyTopbar').offsetHeight;
    const tools = lake.querySelector('.ly-photo-tools');
    const area = lake.querySelector('.ly-photo-tow');
    const small = innerWidth <= 1040;
    const landscape = small && innerHeight <= 540 && innerWidth >= 540;
    const height = small
      ? landscape ? clip(innerHeight * .32, 96, 152) : clip(Math.min(innerWidth * .36, innerHeight * .19), 110, 180)
      : clip(innerHeight * .23, 140, 280);
    pet.style.width = Math.round(height * .8) + 'px';
    pet.classList.toggle('by-heading', small);
    if (small) {
      // The upper right corner is beside the two-line heading on narrow screens.
      position(innerWidth - pet.offsetWidth - 12, top + 9);
      clipAtHeader();
      return;
    }
    const bank = q('.ly-home-right').getBoundingClientRect();
    const slot = lake.getBoundingClientRect();
    const width = Math.min(pet.offsetWidth, Math.max(100, slot.width - tools.offsetWidth - 10));
    pet.style.width = width + 'px';
    const space = innerHeight - pet.offsetHeight - 22;
    const start = area.getBoundingClientRect().top + scrollY;
    lake.style.setProperty('--portrait-limit', Math.max(130, Math.floor(space - start)) + 'px');
    const x = Math.min(bank.left - width - 12, slot.right - width);
    const center = slot.left + (slot.width + tools.offsetWidth) / 2;
    lake.style.setProperty('--toolbar-shift', Math.min(0, Math.floor(x - center - 10)) + 'px');
    position(x, start + area.offsetHeight + 7);
  }
  // On a stacked page the default spot scrolls away with the heading, behind the sticky header.
  function clipAtHeader() {
    if (pet.hidden || !pet.classList.contains('by-heading')) return;
    pet.style.setProperty('--page-offset', clip(scrollY, 0, 220) + 'px');
  }
  window.addEventListener('scroll', clipAtHeader, { passive: true });
  const layoutObserver = new ResizeObserver(() => {
    if (route === 'home' && !drag) homeSpot();
  });
  layoutObserver.observe(q('#lyTopbar'));
  layoutObserver.observe(q('#lake .ly-photo-tools'));
  // Keep the shoreline controls clear of the board, navigation and content cards.
  function openSpot(x, y, margin, avoid = []) {
    const rects = [...document.querySelectorAll(
      '.ly-topbar,.ly-pool-card,.ly-home-copy,.ly-bottle-cta,.ly-photo-tools,#lyGlobalPlayer,#buddy'
    )].filter(el => el.checkVisibility?.() !== false).map(el => el.getBoundingClientRect()).filter(b => b.width);
    const north = q('#lyTopbar').getBoundingClientRect().bottom;
    let score = Infinity, best = [x, y];
    function tryPoint(a, b) {
      if (a < margin || b < north + margin || a > innerWidth - margin || b > innerHeight - margin) return;
      let cost = Math.hypot(a - x, b - y);
      for (const r of rects) {
        const gap = Math.hypot(Math.max(0,r.left-a,a-r.right), Math.max(0,r.top-b,b-r.bottom));
        cost += 200 * Math.max(0,margin-gap);
      }
      for (const p of avoid) cost += 200 * Math.max(0,margin+24-Math.hypot(a-p[0],b-p[1]));
      if (cost < score) { score = cost; best = [a,b]; }
    }
    tryPoint(x,y);
    if (score) {
      const step = Math.max(12,Math.round(Math.min(innerWidth, innerHeight)/40));
      for(let a=margin; a<innerWidth-margin; a+=step)
        for(let b=north+margin; b<innerHeight-margin; b+=step) tryPoint(a,b);
    }
    return best;
  }
  function mini() {
    refreshLook();
    pet.hidden = !active || route !== 'home';
    if (pet.hidden) {
      releaseMotion();
      return;
    }
    pet.innerHTML =
      '<div class="say" role="status"></div>' +
      btn('buddy', avatar(), '小炫，点击展开互动菜单，拖动换位置', 'mini-model');
    pet.querySelector('.mini-model').setAttribute('aria-expanded', 'false');
    pet.querySelector('.mini-model').setAttribute('aria-controls', 'friend');
    homeSpot();
    if (!automatic) position(pet.offsetLeft, pet.offsetTop);
    bindMotion();
    requestAnimationFrame(homeSpot);
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.querySelector('dialog[open]') && !fly.hidden) {
      e.preventDefault();
      if (wheel === 'main' || (wheel === 'map' && lastTrigger === shortcut)) closeFly(true);
      else showFly('main', null, true);
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!fly.contains(e.target) && !pet.contains(e.target) && !launcher.contains(e.target) && !shortcut.contains(e.target) && !document.querySelector('dialog[open]'))
      closeFly();
  });
  document.addEventListener('focusin', (e) => {
    if (!fly.contains(e.target) && !pet.contains(e.target) && !launcher.contains(e.target) && !shortcut.contains(e.target) && !document.querySelector('dialog[open]'))
      closeFly();
  });
  new ResizeObserver(() => {
    if (!fly.hidden) positionFly();
  }).observe(pet);
  window.addEventListener('resize', () => {
    if (pet.hidden) return;
    requestPose('idle');
    automatic = true;
    homeSpot();
    positionFly();
    requestAnimationFrame(homeSpot);
  });

  function say(s) {
    const label = pet.querySelector('.say');
    if (!label) return;
    label.textContent = s;
    label.classList.add('show');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => label.classList.remove('show'), 2800);
  }
  let drag,
    skipClick = false;
  // Source rectangles, foot anchors and eyelids use the original drawing coordinates.
  const cels = [
    [
      [85, 9, 189, 391, 178],
      [388, 9, 192, 391, 484],
      [694, 9, 194, 391, 789],
      [988, 9, 213, 391, 1099],
      [76, 429, 189, 388, 173],
      [387, 438, 180, 378, 481],
      [686, 429, 183, 388, 783],
      [979, 423, 237, 341, 1091],
      [66, 848, 219, 392, 175],
      [381, 848, 199, 392, 486],
      [674, 848, 228, 391, 793],
      [992, 849, 202, 390, 1101],
    ],
    [
      [118, 14, 198, 335, 207],
      [464, 14, 197, 335, 553],
      [809, 14, 201, 335, 902],
      [1145, 14, 212, 335, 1250],
      [112, 370, 202, 329, 209],
      [462, 379, 196, 320, 557],
      [808, 371, 199, 328, 903],
      [1141, 370, 231, 295, 1254],
      [80, 730, 222, 330, 201],
      [433, 729, 207, 332, 548],
      [777, 730, 223, 330, 898],
      [1127, 729, 205, 332, 1241],
    ],
    [
      [130, 9, 162, 335, 209],
      [471, 9, 163, 335, 551],
      [807, 8, 169, 336, 889],
      [1129, 9, 199, 335, 1235],
      [103, 370, 205, 335, 206],
      [466, 375, 162, 330, 548],
      [808, 371, 164, 334, 890],
      [1118, 364, 226, 310, 1231],
      [119, 730, 183, 336, 207],
      [461, 730, 171, 337, 547],
      [802, 730, 187, 336, 889],
      [1146, 730, 170, 337, 1232],
    ],
    [
      [49, 18, 237, 375, 176],
      [351, 18, 237, 375, 479],
      [654, 18, 235, 374, 781],
      [951, 17, 239, 376, 1081],
      [44, 426, 249, 376, 175],
      [348, 439, 259, 361, 480],
      [654, 431, 249, 368, 783],
      [934, 417, 292, 353, 1086],
      [32, 832, 261, 396, 173],
      [335, 829, 255, 399, 476],
      [638, 834, 277, 390, 783],
      [955, 830, 256, 398, 1091],
    ],
  ];
  const anchors = [
    [186, 491, 798, 1106, 183, 474, 792, 1097, 186, 502, 806, 1115],
    [204, 550, 897, 1243, 206, 550, 899, 1252, 211, 553, 913, 1258],
    [205, 545, 883, 1233, 207, 549, 889, 1234, 218, 555, 898, 1241],
    [179, 482, 784, 1086, 175, 484, 784, 1080, 183, 488, 805, 1101],
  ];
  const eyes = [
    [
      [181, 125, 486, 131],
      [229, 116, 534, 120],
    ],
    [
      [177, 119, 522, 120],
      [217, 106, 565, 108],
    ],
    [
      [175, 119, 517, 119],
      [213, 106, 556, 106],
    ],
    [
      [177, 133, 480, 137],
      [222, 117, 532, 119],
    ],
  ];
  // 07 · 绒耳
  cels.push([
    [58, 13, 209, 397],
    [362, 13, 213, 397],
    [675, 13, 213, 397],
    [978, 13, 228, 397],
    [24, 435, 297, 392],
    [366, 435, 213, 392],
    [673, 435, 219, 392],
    [976, 434, 265, 376],
    [40, 857, 250, 384],
    [351, 856, 256, 385],
    [656, 858, 233, 372],
    [963, 861, 278, 368],
  ]);
  anchors.push([172, 478, 791, 1106, 171, 483, 794, 1107, 164, 476, 778, 1088]);
  eyes.push([
    [163, 118, 469, 123],
    [218, 106, 524, 110],
  ]);
  const turns = [
    [64, 16, 206, 290, 169],
    [389, 16, 185, 290, 484],
    [701, 16, 173, 290, 800],
    [1013, 16, 157, 290, 1110],
    [85, 328, 154, 291, 182],
    [393, 327, 166, 293, 488],
    [697, 328, 183, 291, 790],
    [990, 328, 211, 291, 1094],
    [79, 642, 181, 291, 170],
    [392, 642, 166, 291, 481],
    [703, 642, 167, 291, 792],
    [1014, 642, 168, 291, 1102],
    [82, 955, 170, 290, 165],
    [392, 956, 176, 289, 479],
    [698, 955, 171, 290, 785],
    [1013, 956, 167, 289, 1099],
  ];
  const gestures = [
    [83, 12, 162, 295, 175],
    [396, 12, 164, 295, 489],
    [710, 12, 162, 295, 802],
    [1024, 12, 162, 295, 1115],
    [76, 343, 180, 277, 166],
    [384, 369, 188, 250, 481],
    [689, 328, 216, 291, 791],
    [1003, 321, 210, 282, 1109],
    [79, 640, 186, 294, 175],
    [374, 640, 204, 294, 489],
    [686, 629, 215, 305, 802],
    [992, 642, 234, 292, 1112],
    [82, 953, 171, 295, 175],
    [396, 953, 163, 295, 489],
    [699, 953, 175, 295, 802],
    [1018, 955, 167, 293, 1114],
  ];
  let turnSheet, playSheet, turnWork, playWork;
  function prepareHood() {
    const suffix = '-m.webp';
    const load = (name) => {
      const pic = imageAt('/niuniuweb/stars/liyuxuan/assets/companion/' + name + suffix, 'low');
      return pic.decode().then(() => {
        pic.sx = pic.naturalWidth / 1254;
        pic.sy = pic.naturalHeight / 1254;
        return pic;
      });
    };
    if (!turnWork)
      turnWork = load('turn')
        .then((pic) => (turnSheet = pic))
        .catch(() => (turnWork = null));
    if (!playWork)
      playWork = load('play')
        .then((pic) => (playSheet = pic))
        .catch(() => (playWork = null));
  }
  const turnSteps = [
    [61, 0],
    [137, 13],
    [210, 14],
    [270, 15],
    [323, 16],
    [376, 17],
    [424, 18],
    [474, 19],
    [525, -18],
    [578, -17],
    [634, -16],
    [692, -15],
    [752, -14],
    [825, -13],
    [886, 20],
    [950, 21],
    [2014, 22],
    [2086, 21],
    [2155, 20],
    [2221, 0],
  ];
  // Only fixed artwork and the five sets of limb dimensions are used as keys.
  // Keep animation transforms on the context, never on the shared paths.
  const posePaths = new Map();
  function posePath(shape) {
    let path = posePaths.get(shape);
    if (!path) {
      path = new Path2D(shape);
      posePaths.set(shape, path);
    }
    return path;
  }

  function drawExtra(p, frame, side, sway) {
    const playing = frame >= 28;
    const [x, y, w, h, foot] = playing ? gestures[frame - 28] : turns[frame - 12];
    const sheet = playing ? playSheet : turnSheet,
      k = 500 / (playing ? 295 : 291);
    p.clearRect(0, 0, 520, 550);
    p.save();
    p.translate(260, 535);
    p.scale(side * k, k);
    p.translate(x - foot, -h);
    const sprite = () => blit(p, sheet, x - 2, y - 2, w + 4, h + 4, -2, -2, w + 4, h + 4);
    if (frame !== 22 || !sway) {
      sprite();
      p.restore();
      return;
    }
    const a = 0.193 * sway,
      dx = 54 * Math.sin(a),
      dy = 54 * (1 - Math.cos(a));
    const layer = (clip, x, y, r, dx = 0, dy = 0) => {
      p.save();
      p.translate(x + dx, y + dy);
      p.rotate(r);
      p.translate(-x, -y);
      p.clip(posePath(clip));
      sprite();
      p.restore();
    };
    layer('M0 252H168V294H0Z', 0, 0, 0);
    layer('M41 197H88V263Q65 257 34 265Z', 61, 262, a);
    layer('M88 197H135L141 265Q116 257 88 263Z', 115, 262, a);

    layer('M-3 -3H170V215L128 218Q107 221 89 240Q72 222 40 218L-3 215Z', 89, 208, -0.078 * sway, dx, dy);
    p.restore();
  }

  function pondLean(fx, fishing, t, rt, dip) {
    const pulse = (t, a, b, c) => between(t, a, b) * (1 - between(t, b, c));
    if (!fishing)
      return (
        dip *
        (-0.036 * pulse(t, 398, 653, 935) - 0.043 * pulse(t, 1560, 1980, 2240) + 0.021 * pulse(t, 2660, 2910, 3410))
      );
    return (
      dip *
      (0.049 * pulse(t, 270, 455, 651) +
        0.017 * pulse(t, 812, 1085, 1476) +
        (fx.caught ? 0.048 : 0.015) * pulse(rt, 318, 520, 946) -
        0.019 * pulse(rt, 763, 997, 1275))
    );
  }
  function hoodWater(p, img, fx, kind, t, world) {
    const fishing = kind === 'fish',
      rt = t - fx.reel,
      rise = fishing ? rt - 1380 : t - 4050;
    const journey = Math.min(t, 650 - rise),
      dip = between(journey, 20, 640);
    const tug =
      between(rt, 20, fx.caught ? 302 : 472) *
      (1 - between(rt, fx.caught ? 650 : 488, fx.caught ? 1150 : 954)) *
      (fx.caught ? 1 : 0.34);
    const cast = between(t, 464, 680) * (1 - between(t, 718, 1090));
    const scatter =
      between(t, 610, 1030) * (1 - between(t, 1360, 1800)) +
      0.96 * between(t, 1990, 2350) * (1 - between(t, 2580, 3070));
    const tension = fx.biting && rt < 0 ? Math.sin(t * 0.016) : 0;
    const n =
      journey < 148
        ? 0
        : journey < 275
          ? 5
          : journey < 400
            ? 10
            : fishing
              ? Math.max(cast, tug) > 0.57
                ? 9
                : 8
              : scatter > 0.46
                ? 11
                : 10;
    const [x, y, w, h] = cels[4][n];
    const [ax, wx, wy] = {
      0: [175, 248, 306],
      5: [482, 493, 647],
      8: [164, 218, 1111],
      9: [476, 574, 1014],
      10: [778, 835, 1106],
      11: [1088, 1213, 1071],
    }[n];
    const k = (500 - 99 * dip) / h,
      lean =
        (fishing ? -0.079 * cast - 0.11 * tug + 0.011 * tension : 0.076 * scatter) +
        0.012 * Math.sin(t * 0.0036) +
        0.056 * Math.sin(Math.PI * dip) + pondLean(fx,fishing,t,rt,dip);
    p.clearRect(0, 0, 520, 550);
    lily(p, dip, t);
    p.save();
    p.translate(260 - world * 10 * dip, 534 - 6 * dip + 2 * Math.sin(t * 0.003));
    p.scale(world * k, k);
    p.rotate(lean);
    p.translate(-ax, -y - h);
    blit(p, img, x - 3, y - 3, w + 6, h + 6, x - 3, y - 3, w + 6, h + 6);
    const pos = p.getTransform().transformPoint(new DOMPoint(wx, wy));
    p.restore();
    const sc = fx.r.height / 500;
    return {
      x: fx.cx + (pos.x - 260) * sc,
      y: fx.r.bottom + (pos.y - 535) * sc,
      pose: { 0: 4, 5: 0, 8: 1, 9: 5, 10: 2, 11: 3 }[n],
    };
  }

  const motionPref = matchMedia('(prefers-reduced-motion: reduce)');
  const bank = new Map(),
    rnd = (a, b) => a + Math.random() * (b - a),
    clip = (v, a, b) => Math.min(b, Math.max(a, v));
  let puppet = null,
    lastTap = 0,
    tapIndex = 0,
    lastKind = '';
  function touchKind(b, e) {
    const now = performance.now(),
      fast = lastTap && now - lastTap < 520;
    lastTap = now;
    let kind;
    if (fast) kind = lastKind === 'jump' ? 'heart' : 'jump';
    else if (b.classList.contains('outline') || e.detail === 0)
      kind = ['bow', 'heart', 'special', 'wave'][tapIndex++ % 4];
    else {
      const r = b.getBoundingClientRect(),
        x = (e.clientX - r.left) / r.width,
        y = (e.clientY - r.top) / r.height;
      const pool =
        skin === 4 && y < 0.36
          ? ['hood', 'bow']
          : y < 0.39
            ? ['bow', 'heart', 'special']
            : y > 0.79
              ? ['jump', 'bow']
              : x < 0.36 || x > 0.64
                ? ['wave', 'special']
                : ['heart', 'special', 'wave'];
      kind = pool[0] === lastKind ? pool[1 + Math.floor(Math.random() * (pool.length - 1))] : pool[0];
    }
    lastKind = kind;
    return kind;
  }
  const sizes = [
    [1254, 1254],
    [1448, 1086],
    [1448, 1086],
    [1247, 1261],
    [1254, 1254],
    [1254, 1254],
    [1254, 1254],
  ];
  const waterTier = 'm-';
  const readyLooks = new Map(),
    inflight = new Map(),
    hot = [];
  const saver = navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '');
  function registerImage(img, i) {
    img.sx = img.naturalWidth / sizes[i][0];
    img.sy = img.naturalHeight / sizes[i][1];
    return img;
  }
  function blit(g, img, x, y, w, h, ...placement) {
    g.drawImage(img, x * img.sx, y * img.sy, w * img.sx, h * img.sy, ...placement);
  }
  function imageAt(url, priority = 'low') {
    const image = new Image();
    image.decoding = 'async';
    image.fetchPriority = priority;
    image.src = url;
    return image;
  }
  let portraitsReady;
  function warmPortraits() {
    if (!portraitsReady) {
      const images = ['m-models.webp', 'm-bend.webp'].map(src => {
        const img = imageAt('/niuniuweb/stars/liyuxuan/assets/companion/' + src);
        hot.push(img);
        return img.decode();
      });
      portraitsReady = Promise.allSettled(images);
    }
    return portraitsReady;
  }
  let shellReady = false;
  function warmShell() {
    if (shellReady) return;
    shellReady = true;
    for (const src of ['orbs.webp', 'creel.svg', 'ear.webp']) {
      const i = imageAt('/niuniuweb/stars/liyuxuan/assets/companion/' + src, 'auto');
      hot.push(i);
      i.decode().catch(() => {});
    }
    document.fonts?.load('500 16px RingLabels', '钓鱼喂鱼图鉴换装导航隐藏').catch(() => {});
  }
  // Keep one promise per outfit and start with the selected look only.
  function upgrade(i, priority = 'low') {
    if (bank.has(i)) {
      if (priority === 'high' && inflight.has(i)) inflight.get(i).fetchPriority = 'high';
      return bank.get(i);
    }
    const img = imageAt('/niuniuweb/stars/liyuxuan/assets/companion/m-step' + i + '.webp', priority);
    inflight.set(i, img);
    const task = img
      .decode()
      .then(() => {
        registerImage(img, i);
        readyLooks.set(i, img);
        return img;
      })
      .catch(() => {
        bank.delete(i);
        return null;
      })
      .finally(() => inflight.delete(i));
    bank.set(i, task);
    return task;
  }
  // Let the selected atlas and first photo start first. An early skip or a
  // direct visit to the pond must not wait for the opening timer.
  function anticipate(signal) {
    warmShell();
    if (skin !== 4 || saver || (turnWork && playWork)) return;
    if (!document.body.classList.contains('ly-opening')) return prepareHood();
    const warm = () => {
      clearTimeout(timer);
      document.removeEventListener('ly-pond-ready', warm);
      if (!signal.aborted && skin === 4) prepareHood();
    };
    const timer = setTimeout(warm, 650);
    document.addEventListener('ly-pond-ready', warm, { once: true, signal });
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  }
  async function prioritizeCloset() {
    if (saver) return;
    // Keep one speculative download at a time. Explicit choices bypass this
    // queue via atlas(), including while the portraits are still decoding.
    await warmPortraits();
    for (const i of skins.keys()) {
      await Promise.all(bank.values());
      if (fly.hidden || wheel !== 'closet') return;
      if (i !== skin && !bank.has(i)) upgrade(i, 'low');
    }
  }
  // Pointer, touch and keyboard intent can precede the actual selection.
  function warmChoice(event) {
    if (saver) return;
    const key = event.target.closest('[data-do]')?.dataset.do;
    if (key === 'closet') warmPortraits();
    else if (key?.startsWith('look-')) upgrade(Number(key.slice(5)), 'high');
  }
  for (const type of ['pointerover', 'pointerdown', 'focusin']) fly.addEventListener(type, warmChoice);
  function atlas(i) {
    return upgrade(i, 'high');
  }

  const TAU = Math.PI * 2;
  const water = () => window.LyPondScene?.companion;
  const fishNames = ['红白', '大正三色', '昭和三色', '黄金', '银月', '浅葱', '墨羽', '琥珀'];
  // Device-local collection only. It never grants an account perk or reward.
  const ledgerKey = 'liyuxuan:koi-book:1';
  let memory = { counts: Array(8).fill(0), last: 0 },
    disk = true;
  function readLedger() {
    if (!disk) return memory;
    try {
      const value = JSON.parse(localStorage.getItem(ledgerKey));
      if (!value) return (memory = { counts: Array(8).fill(0), last: 0 });
      return (memory = {
        counts: fishNames.map((n, i) => Math.max(0, Math.min(999999, parseInt(value.counts?.[i], 10) || 0))),
        last: clip(parseInt(value.last, 10) || 0, 0, 7),
      });
    } catch {
      disk = false;
      return memory;
    }
  }
  function keepKoi(k) {
    const log = readLedger(),
      i = k.index % 8;
    log.counts[i] = Math.min(999999, log.counts[i] + 1);
    log.last = i;
    try {
      if (disk) localStorage.setItem(ledgerKey, JSON.stringify(log));
    } catch {
      disk = false;
    }
  }
  const book = document.createElement('dialog');
  book.id = 'fin-book';
  book.className = 'lyx';
  book.setAttribute('aria-label', '锦鲤图鉴');
  document.body.append(book);
  let bookHero, bookFish;
  let pageIndex = 0,
    bookFrame = 0,
    bookStart = 0,
    bookLast = 0;
  function exitBook(where) {
    cancelAnimationFrame(bookFrame);
    if (!book.open) return;
    book.close();
    book.replaceChildren();
    bookHero = bookFish = null;
    if (where === 'menu') showFly('main', pet.querySelector('.mini-model'), true);
    else if (where === 'fish') pondAction('fish');
    else if (!pet.hidden) pet.querySelector('.mini-model')?.focus({ preventScroll: true });
  }
  function fillBook(i) {
    pageIndex = i;
    const count = memory.counts[i],
      hero = bookHero;
    hero.classList.toggle('unseen', !count);
    book.querySelector('.variety').textContent = fishNames[i] + '锦鲤';
    book.querySelector('.quantity').textContent = count ? '已钓起  ' + count + '  尾' : '未收集';
    book.querySelector('.fin-total').textContent = '已收集  ' + memory.counts.filter(Boolean).length + ' / 8';
    for (const [j, button] of [...book.querySelectorAll('.specimen')].entries()) {
      button.setAttribute('aria-pressed', String(i === j));
      button.setAttribute(
        'aria-label',
        fishNames[j] + '锦鲤，' + (memory.counts[j] ? memory.counts[j] + '尾' : '未收集'),
      );
      button.classList.toggle('unseen', !memory.counts[j]);
      button.querySelector('.tally').textContent = memory.counts[j] ? '×' + memory.counts[j] : '';
    }
    bookStart = performance.now();
    bookLast = 0;
    if (!motionPref.matches)
      hero.animate(
        [
          { opacity: 0.1, transform: 'translateX(-7%) scale(.92)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 360, easing: 'ease-out' },
      );
    paintBook(bookStart);
  }
  function paintBook(now) {
    cancelAnimationFrame(bookFrame);
    if (!book.open || document.hidden) return;
    if (!bookLast || now - bookLast > 40) {
      bookLast = now;
      water().specimen(bookHero, pageIndex, now, true);
      for (const [j, c] of bookFish.entries()) {
        if (!c.dataset.sketch || memory.counts[j]) {
          water().specimen(c, j, now, false);
          c.dataset.sketch = 1;
        }
      }
    }
    if (!motionPref.matches) bookFrame = requestAnimationFrame(paintBook);
  }
  function openBook() {
    still?.stop();
    if (book.open || !water()) return;
    closeFly();
    requestPose('idle');
    const log = readLedger();
    let ring = '';
    for (let i = 0; i < 8; i++) {
      const a = ((i - 2) * Math.PI) / 4;
      ring +=
        '<button type="button" class="specimen" style="left:' +
        (50 + Math.cos(a) * 40) +
        '%;top:' +
        (50 + Math.sin(a) * 40) +
        '%" data-i="' +
        i +
        '"><canvas width="216" height="178"></canvas><small class="tally"></small><i class="padlock"></i></button>';
    }
    book.innerHTML =
      '<div class="vault"><div class="crest"><i></i><h2>锦鲤图鉴</h2><i></i></div><div class="fin-total"></div><div class="dial"><div class="tide-marks"></div><div class="well"><div class="caustic"></div><canvas class="pool-fish" width="604" height="320"></canvas><div class="roll" aria-live="polite"><strong class="variety"></strong><span class="quantity"></span></div></div>' +
      ring +
      '</div><div class="book-actions"><button type="button" data-go="menu" aria-label="返回互动菜单">' +
      ic('back') +
      '</button><button type="button" data-go="fish" aria-label="去钓鱼"><i></i>去钓鱼</button><button type="button" data-go="close" aria-label="关闭图鉴">' +
      ic('close') +
      '</button></div></div>';
    bookHero = book.querySelector('.pool-fish');
    bookFish = book.querySelectorAll('.specimen canvas');
    book.showModal();
    fillBook(log.last);
    book.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
  }
  book.addEventListener('cancel', (e) => {
    e.preventDefault();
    exitBook();
  });
  book.addEventListener('click', (e) => {
    const cell = e.target.closest('[data-i]'),
      act = e.target.closest('[data-go]');
    if (cell) fillBook(Number(cell.dataset.i));
    else if (act) exitBook(act.dataset.go);
    else if (e.target === book) exitBook();
  });
  book.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (step) {
      e.preventDefault();
      fillBook((pageIndex + step + 8) % 8);
      book.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
    }
  });
  window.addEventListener('hashchange', () => {
    if (book.open) exitBook();
  });
  window.addEventListener('storage', (e) => {
    if (book.open && (e.key === ledgerKey || e.key === null)) {
      readLedger();
      fillBook(pageIndex);
    }
  });

  const isWater = (k) => ['fish', 'feed'].includes(k);
  let reelFocus = false,
    trailAt = 0,
    offer = null;
  const shoreTap = (e) => {
    if (
      route !== 'home' ||
      pet.hidden ||
      !fly.hidden ||
      drag ||
      e.button !== 0 ||
      !e.isPrimary ||
      e.target.closest('.ly-tow-board,#dock,#lyTopbar,#friend,#buddy,.folio,.poem,.ly-topbar')
    )
      return false;
    const model = pet.querySelector('.mini-model');
    if (!model || !['idle', 'wave', 'blink', 'bow', 'heart'].includes(model.dataset.motion)) return false;
    const r = model.getBoundingClientRect(),
      cx = r.left + r.width * 0.5;
    const dx = (e.clientX - cx) * (cx > innerWidth * 0.5 ? -1 : 1),
      dy = e.clientY - r.bottom;
    if (
      dx < r.width * 0.42 ||
      Math.hypot(dx, dy) > clip(2.15 * r.height, 162, 342) ||
      dy < -r.height * 1.05 ||
      dy > r.height * 0.55
    )
      return false;
    offer = [e.clientX, e.clientY];
    pondAction('feed');
    offer = null;
    return !!pet.dataset.play;
  };
  function pondActivity(active) {
    document.dispatchEvent(new CustomEvent('ly-pond-activity', { detail: active }));
  }
  let still = null;
  function stillFishing() {
    still?.stop();
    const target = pet.getBoundingClientRect(),
      ui = document.createElement('div');
    const [left,top] = openSpot(target.x + target.width / 2 + (target.left > innerWidth / 2 ? -85 : 85),
      target.y + target.height / 2, 36);
    ui.className = 'lyx tackle';
    ui.dataset.state = 'wait';
    ui.innerHTML =
      '<button class="lift-line" type="button" aria-label="收竿" data-do="reel"><i class="rod-icon"></i></button>';
    const b = ui.firstChild;
    b.style.left = left + 'px';
    b.style.top = top + 'px';
    document.body.append(ui);
    pondActivity('fish');
    const school = water().gather('fish', left, top);
    const action = () => {
      if (ui.dataset.state === 'bite') {
        const k = school.group.keys().next().value;
        if (k) keepKoi(k);
        ui.dataset.state = 'caught';
        b.className = 'collect-orb';
        b.dataset.do = 'collection';
        b.setAttribute('aria-label', '查看锦鲤图鉴');
        b.innerHTML = '<i class="creel-icon"></i>';
        clearTimeout(end);
        end = setTimeout(stop, 1600);
      } else stop();
    };
    const bite = setTimeout(() => {
      ui.dataset.state = 'bite';
      b.setAttribute('aria-label', '鱼漂下沉，收竿');
    }, 2200);
    let end = setTimeout(stop, 4500);
    function stop() {
      clearTimeout(bite);
      clearTimeout(end);
      ui.remove();
      water()?.stop();
      still = null;
      pondActivity(null);
    }
    still = { lift: action, stop };
  }
  window.addEventListener('resize', () => still?.stop());

  function pondAction(key) {
    if (route !== 'home' || !water()) return;
    closeFly();
    pet.querySelector('.say')?.classList.remove('show');
    if (key === 'fish' && puppet?.reel?.()) return;
    if (motionPref.matches && key === 'fish') {
      stillFishing();
      return;
    }
    if (motionPref.matches) {
      let r = pet.getBoundingClientRect();
      water()?.waveAt(r.x + r.width / 2, r.bottom);
      say('水面泛起了涟漪。');
      return;
    }
    requestPose(key);
  }
  const sheets = [];
  let sheetsReady = false,
    unavailable = false,
    loadingWater;
  function loadWater(priority = 'low') {
    if (loadingWater) {
      if (priority === 'high') for (const pic of sheets) pic.fetchPriority = 'high';
      return loadingWater;
    }
    unavailable = false;
    const pics = ['rest', 'bend'].map(
      (name, i) =>
        (sheets[i] = imageAt('/niuniuweb/stars/liyuxuan/assets/companion/' + waterTier + name + '.webp', priority)),
    );
    return (loadingWater = Promise.all(
      pics.map((pic, i) => pic.decode().then(() => registerImage(pic, i + skins.length))),
    )
      .then(() => (sheetsReady = true))
      .catch(() => {
        unavailable = true;
        loadingWater = null;
      }));
  }
  // All anchors in sheet coordinates. Feet and palms stay registered to the water and tackle.
  const marks = [
    [
      [177, 309],
      [477, 304, 515, 245],
      [772, 308, 820, 206],
      [1082, 309, 1203, 224],
      [171, 313],
      [473, 306, 515, 192],
      [772, 311],
      [1073, 310, 1174, 230],
    ],
    [
      [177, 621],
      [473, 620, 517, 549],
      [774, 620, 823, 519],
      [1081, 621, 1200, 531],
      [176, 623],
      [468, 619, 519, 499],
      [777, 619],
      [1070, 619, 1177, 532],
    ],
    [
      [178, 935],
      [469, 932, 516, 863],
      [779, 935, 812, 827],
      [1078, 934, 1200, 845],
      [174, 935],
      [467, 934, 510, 808],
      [774, 934],
      [1067, 934, 1172, 842],
    ],
    [
      [178, 1248],
      [476, 1244, 518, 1170],
      [776, 1247, 821, 1149],
      [1081, 1247, 1200, 1151],
      [179, 1248],
      [472, 1245, 518, 1121],
      [775, 1247],
      [1068, 1247, 1164, 1153],
    ],
  ];
  const irisLandmarks = [
    [
      [487, 139, 524, 138],
      [478, 139, 511, 136],
      [803, 139, 840, 139],
      [1119, 140, 1151, 138],
    ],
    [
      [488, 452, 522, 450],
      [478, 441, 511, 439],
      [804, 453, 841, 450],
      [1118, 453, 1155, 451],
    ],
    [
      [486, 761, 527, 759],
      [481, 751, 512, 747],
      [802, 764, 841, 759],
      [1118, 765, 1157, 760],
    ],
    [
      [489, 1080, 528, 1077],
      [480, 1070, 513, 1067],
      [805, 1081, 842, 1076],
      [1119, 1082, 1157, 1077],
    ],
  ];
  function lid(p, left, top, right, y) {
    for (const [x, z, r] of [
      [left, top, 14],
      [right, y, 10.4],
    ]) {
      p.save();
      p.translate(x, z);
      p.scale(r / 14, 1);
      p.rotate(-0.067);
      const g = p.createRadialGradient(0, -1, 7, 0, -1, 18);
      g.addColorStop(0, '#ffdfce');
      g.addColorStop(0.4, '#ffe3d2');
      g.addColorStop(1, '#ffe3d200');
      p.fillStyle = g;
      p.fillRect(-19, -19, 38, 38);
      p.fillStyle = '#492126';
      p.beginPath();
      p.moveTo(-12, -1);
      p.quadraticCurveTo(0, 7, 11, -1);
      p.quadraticCurveTo(0, 14, -12, -1);
      p.fill();
      p.restore();
    }
  }
  function springPose(p, img, frame, closed, waveTime, bloom) {
    const [x, y, w, h] = cels[1][frame],
      foot = anchors[1][frame],
      ox = x - foot;
    const basis = frame === 0 ? 0 : frame === 6 ? 4 : 2;
    const draw = () => blit(p, img, x - 2, y - 2, w + 4, h + 4, -2, -2, w + 4, h + 4);
    p.save();
    p.translate(ox, -h);
    const jaw =
      'M-6 117L14 120L26 132L43 134L56 140L75 138L88 136L105 128L120 129L133 126L145 114L169 120L190 134L214 135';
    p.save();
    p.translate(0, -basis);
    p.clip(posePath(jaw + 'L215 360H-6Z'));
    p.translate(0, basis);
    draw();
    if (waveTime !== null) greetingBody(p, img, cels[1], 1);
    p.restore();
    p.save();
    p.translate(0, -basis);
    p.beginPath();
    p.ellipse(92, 132, 10, 9, 0, 0, TAU);
    p.fillStyle = '#f4bdab';
    p.fill();
    p.save();
    p.beginPath();
    p.ellipse(41, 125, 13, 19, 0, 0, TAU);
    p.clip();
    blit(p, img, x + 30, y + 134, 26, 30, 28, 106, 27, 39);
    p.restore();
    p.save();
    p.beginPath();
    p.ellipse(44, 129, 13, 15, -0.22, 0, TAU);
    p.clip();
    blit(p, img, x + 28, y + 141, 26, 26, 30, 115, 27, 29);
    p.restore();
    p.save();
    p.beginPath();
    p.ellipse(34, 125, 14, 12, -0.32, 0, TAU);
    p.clip();
    blit(p, img, x + 9, y + 118, 40, 30, 15, 112, 40, 30);
    p.restore();
    p.translate(85, 136);
    p.rotate(0.199);
    p.translate(-87, -134);
    p.clip(posePath(jaw + 'L214 -5H-6Z'));
    p.translate(0, basis);
    draw();
    if (closed && (frame === 0 || frame === 4)) {
      let n = 0;
      for (const [ax, ay, cx, cy] of eyes[1]) {
        p.save();
        if (frame === 4)
          p.translate(
            ...[
              [68, 108],
              [112, 96],
            ][n++],
          );
        else p.translate(ax - x, ay - y);
        p.rotate(-0.21);
        p.beginPath();
        p.ellipse(0, 0, 17, 14, 0, 0, TAU);
        p.clip();
        p.rotate(0.21);
        blit(p, img, cx - 24, cy - 24, 48, 48, -24, -24, 48, 48);
        p.restore();
      }
    }
    p.restore();
    if (frame === 4 && bloom > 0) {
      p.save();
      const hands = posePath(
        'M69 164Q74 161 84 166L89 163Q81 158 87 145Q96 133 110 141Q123 154 111 163L117 166Q131 160 132 165Q132 195 113 194L99 189L83 194Q70 193 69 164Z',
      );
      p.save();
      p.clip(hands);
      const backing = p.createLinearGradient(0, 145, 0, 195);
      backing.addColorStop(0, '#f2edeb');
      backing.addColorStop(0.5, '#d4e0fa');
      backing.addColorStop(1, '#879edb');
      p.fillStyle = backing;
      p.fillRect(60, 130, 80, 75);
      p.restore();
      p.translate(-2 * bloom, -11 * bloom);
      p.clip(hands);
      draw();
      p.restore();
    }
    if (waveTime !== null) greetingArm(p, 1, waveTime, img);
    p.restore();
  }
  let leafPaint, palmPaint, cuffPaint;
  function lily(p, dip, clock) {
    const k = between(dip, 0.07, 0.93);
    if (k < 0.002) return;
    p.save();
    p.globalAlpha = k;
    p.translate(260, 522);
    p.scale(0.36 + 0.64 * k, 0.48 + 0.52 * k);
    p.rotate(0.016 * Math.sin(clock * 0.0021));
    const leaf = posePath(
      'M160 14C125 39 45 40 5 39C-78 40-208 20-183-4C-161-34-30-43 58-36C142-31 204-14 177 4L47 10Z',
    );
    if (!leafPaint) {
      const g = p.createLinearGradient(0, -34, 0, 40);
      g.addColorStop(0, '#538e76');
      g.addColorStop(0.57, '#236d63');
      g.addColorStop(0.93, '#408f79');
      g.addColorStop(1, '#b6c77b');
      leafPaint = g;
    }
    p.fillStyle = leafPaint;
    p.fill(leaf);
    p.lineWidth = 2.2;
    p.strokeStyle = '#9fd19c';
    p.stroke(leaf);
    p.clip(leaf);
    for (let a = 0.25; a < 6.3; a += 0.48) {
      p.beginPath();
      p.moveTo(8, 0);
      p.quadraticCurveTo(85 * Math.cos(a), 17 * Math.sin(a + 0.21), 192 * Math.cos(a), 45 * Math.sin(a));
      p.strokeStyle = '#c9efaa57';
      p.lineWidth = 1.7;
      p.stroke();
    }
    p.fillStyle = '#0d364980';
    p.beginPath();
    p.ellipse(-4, 3, 113, 17, 0, 0, TAU);
    p.fill();
    for (let [x, y, b] of [
      [118, -11, 6],
      [-121, 19, 5],
      [-109, 20, 2],
      [133, -6, 2],
    ]) {
      p.fillStyle = '#a3f6ebaf';
      p.beginPath();
      p.ellipse(x, y, b, b * 0.7, 0, 0, TAU);
      p.fill();
      p.fillStyle = '#fffedd';
      p.beginPath();
      p.arc(x - 2, y - 2, b * 0.34, 0, TAU);
      p.fill();
    }
    p.restore();
  }
  // Raised and resting grips use separate elbow pivots and sleeve outlines.
  const sleeves = [
    [
      [449, 246, 'M435 235Q446 228 463 233L484 238Q511 221 521 241Q527 254 509 256L451 260Q433 257 435 235Z'],
      [459, 226, 'M447 220L483 196L499 178Q520 173 522 198L509 212L476 239Q448 254 447 220Z'],
    ],
    [
      [457, 549, 'M448 544L463 537L493 538Q510 525 523 544L516 559L459 560Q448 560 448 544Z'],
      [474, 534, 'M466 527L492 504L501 484Q513 474 524 489L525 502L494 537Q479 551 466 540Z'],
    ],
    [
      [464, 871, 'M441 854L470 854L487 859Q496 844 518 851L526 865L513 877L482 882L460 895Q436 891 441 854Z'],
      [459, 846, 'M448 830L478 817L494 794Q514 784 519 809L491 837L469 858L450 858Z'],
    ],
    [
      [459, 1171, 'M446 1162L459 1158L495 1160L507 1151Q528 1151 524 1171L511 1181L459 1182Q446 1182 446 1162Z'],
      [471, 1156, 'M463 1144L499 1120Q504 1101 520 1108Q538 1123 516 1139L483 1172L464 1167Z'],
    ],
  ].map((pair) => pair.map(([x, y, path]) => [x, y, posePath(path)]));
  function swing(p, img, i, pose, load, box) {
    const [ax, ay, path] = sleeves[i][pose === 5 ? 1 : 0];
    const a = pose === 5 ? (1 - load) * 0.69 : -load * 0.65;
    if (Math.abs(a) < 0.05) return;
    const [x, y, w, h] = box;
    p.save();
    p.clip(path);
    const tone = [
      ['#263455', '#485374'],
      ['#7497d7', '#cbdefb'],
      ['#bd6564', '#f4b293'],
      ['#df8da5', '#ffd7cb'],
    ][i];
    const g = p.createLinearGradient(ax, ay + 14, ax + 5, ay - 16);
    g.addColorStop(0, tone[0]);
    g.addColorStop(1, tone[1]);
    p.fillStyle = g;
    p.fillRect(ax - 10, ay - 64, 67, 88);
    if (pose === 1) {
      p.clearRect(ax + 48, ay - 27, 48, 48);
      if (i === 1 || i === 3) {
        blit(p, img, ax + 59, ay - 43, 13, 24, ax + 48, ay - 20, 12, 26);
      }
      p.fillStyle = tone[1];
      p.fillRect(ax + 39, ay - 22, 9, 31);
    }
    p.fillStyle = tone[0];
    p.beginPath();
    p.ellipse(ax + 22, ay + 16, 29, 7, -0.12, 0, TAU);
    p.fill();
    p.restore();
    p.translate(ax, ay);
    p.rotate(a);
    p.translate(-ax, -ay);
    p.save();
    p.clip(path);
    blit(p, img, x, y, w, h, x, y, w, h);
    p.restore();
  }

  function waterPose(p, fx, i, kind, t, world) {
    const fishing = kind === 'fish',
      rt = t - fx.reel;
    const rise = fishing ? rt - 1380 : t - 4050;
    const journey = Math.min(t, 650 - rise);
    const dip = between(journey, 20, 640),
      lift =
        between(rt, 20, fx.caught ? 302 : 472) *
        (1 - between(rt, fx.caught ? 650 : 488, fx.caught ? 1150 : 954)) *
        (fx.caught ? 1 : 0.34);
    let pose = journey < 170 ? 4 : journey < 318 ? 0 : journey < 474 ? 6 : fishing ? 1 : 2;
    const seated = journey >= 474;
    const release =
      between(t, 610, 1030) * (1 - between(t, 1360, 1800)) +
      0.96 * between(t, 1990, 2350) * (1 - between(t, 2580, 3070));
    const cast = between(t, 464, 680) * (1 - between(t, 718, 1090));
    const tension = fx.biting && rt < 0 ? Math.sin(t * 0.016) : 0;
    if (seated && fishing && Math.max(cast, lift) > 0.56) pose = 5;
    if (seated && !fishing && release > 0.14) pose = release > 0.7 ? 3 : 7;
    const [anchor, bottom, wx = anchor + 32, wy = bottom - 74] = marks[i][pose];
    const source = sheets[pose >> 2],
      col = pose % 4;
    const x = [12, 320, 635, 947][col],
      y = [0, 315, 627, 938][i],
      w = [292, 298, 301, 307][col],
      h = [314, 310, 310, 316][i];
    const natural = [0.889, 0.764, 0.773, 0.765, 0.992, 0.767, 0.803, 0.765][pose];
    const k = (500 * natural) / [308, 282, 284, 284, 309, 283, 284, 281][pose];
    const lurch =
      (fishing
        ? -0.053 * cast -
          0.091 * lift +
          0.012 * tension +
          (fx.caught ? -0.025 : 0.093) * between(rt, 440, 715) * (1 - between(rt, 940, 1340))
        : 0.077 * release) +
      0.013 * Math.sin(t * 0.0036) +
      0.055 * Math.sin(Math.PI * dip) + pondLean(fx,fishing,t,rt,dip);
    const dipIn = between(journey, 44, 532);
    const drop = clip((natural - (0.99 - 0.225 * dipIn)) * 500, -4, 21);
    const bx = 260 + world * (fishing ? -10 : 0) * dip;
    const by = 532 - dip * 4 + Math.sin(t * 0.003) * 2.5 * dip + drop;
    p.clearRect(0, 0, 520, 550);
    lily(p, dip, t);
    p.save();
    p.beginPath();
    p.rect(0, 0, 520, 535);
    p.clip();
    p.translate(bx, by);
    p.scale(world * k, k);
    p.rotate(lurch);
    p.translate(-anchor, -bottom);
    blit(p, source, x, y, w, h, x, y, w, h);
    if (
      (pose === 1 || pose === 2 || pose === 3) &&
      ((t > 1710 && t < 1825) || (t > 3510 && t < 3625) || (t > 5960 && t < 6070))
    ) {
      lid(p, ...irisLandmarks[i][pose === 1 ? 0 : pose === 2 ? 2 : 3]);
    }
    if (pose === 1 || pose === 5) swing(p, source, i, pose, Math.max(cast, lift, 0), [x, y, w, h]);
    const point = p.getTransform().transformPoint(new DOMPoint(wx, wy));
    p.restore();
    const s = fx.r.height / 500;
    return { x: fx.cx + (point.x - 260) * s, y: fx.r.bottom + (point.y - 535) * s, pose };
  }

  const turnBase = [1, -1, -1, 1, 1];
  function paintPond(node, action, side) {
    const r = node.getBoundingClientRect(),
      h = r.height,
      cx = r.left + r.width / 2;
    const s = clip(h / 153, 0.56, 1.25),
      reach = clip(h * 1.31, 86, Math.max(125, Math.min(235, innerWidth * 0.117))),
      floor = r.bottom + 0.01 * h;
    let x = clip(cx + side * reach, 24, innerWidth - 24),
      y = clip(floor - h * 0.082, 68, innerHeight - 30);
    if (action === 'feed' && offer) [x, y] = offer;
    else [x,y] = openSpot(x, y, 24);
    const canvas = document.createElement('canvas');
    canvas.className = 'pet-water';
    canvas.setAttribute('aria-hidden', 'true');
    const pad = Math.max(164, 172 * s),
      ox = Math.max(0, Math.floor(Math.min(cx, x) - pad)),
      oy = Math.max(0, Math.floor(Math.min(r.top, y - h) - h * 0.73)),
      w = Math.ceil(Math.min(innerWidth, Math.max(cx, x) + pad) - ox),
      height = Math.ceil(Math.min(innerHeight, Math.max(floor, y) + 97 * s) - oy);
    const dp = Math.min(devicePixelRatio || 1, 2);
    canvas.width = w * dp;
    canvas.height = height * dp;
    Object.assign(canvas.style, { left: ox + 'px', top: oy + 'px', width: w + 'px', height: height + 'px' });
    document.body.append(canvas);
    const p = canvas.getContext('2d');
    p.setTransform(dp, 0, 0, dp, -ox * dp, -oy * dp);
    p.lineCap = 'round';
    p.lineJoin = 'round';
    let events = [],
      school = null,
      reelAt = Infinity,
      biteAt = Infinity,
      finished = false,
      lap = 0;
    let requested = '',
      outcome = '',
      landing = null;
    const windowMs = 2300;
    const tackle = document.createElement('div');
    let lift = null,
      bitePulse = 0,
      hitArea = null,
      bag = null,
      stars = [],
      from = null;
    const [reachX,reachY] = openSpot(x + side * clip(h * .56,56,88), y - clip(h * .43,35,60), 36, [[x,y]]);
    if (action === 'fish') {
      tackle.className = 'lyx tackle';
      tackle.innerHTML =
        '<button type="button" class="lift-line" data-do="reel" aria-label="收竿"><i class="rod-icon"></i></button><button type="button" class="float-hit" data-do="reel" tabindex="-1" aria-label="点击鱼漂收竿"></button><button hidden type="button" class="collect-orb" data-do="collection" aria-label="查看锦鲤图鉴"><i class="creel-icon"></i></button>';
      [lift, hitArea, bag] = tackle.children;
      for (const el of [bag, lift]) {
        el.style.left = reachX + 'px';
        el.style.top = reachY + 'px';
      }
      hitArea.style.left = x + 'px';
      hitArea.style.top = y + 'px';
      document.body.append(tackle);
      if (reelFocus) lift.focus({ preventScroll: true });
      reelFocus = false;
      tackle.dataset.state = 'wait';
    }
    function phase(key) {
      tackle.dataset.state = key;
      if (key === 'bite') lift.setAttribute('aria-label', '鱼漂下沉，收竿');
      else {
        if (document.activeElement === lift) node.focus({ preventScroll: true });
        lift.hidden = hitArea.hidden = true;
      }
    }
    function gatherLights(point, rt) {
      if (rt < 525) return;
      if (!from) {
        from = { x: point?.bodyX ?? x, y: point?.bodyY ?? y - 0.44 * h };
        stars = Array.from({ length: 34 }, (_, j) => ({
          start: rnd(0, 218),
          lag: rnd(462, 690),
          drift: rnd(-18, 18) * s,
          h: rnd(26, 62) * s,
          r: rnd(1.25, 3.6) * s,
          dy: rnd(-22, 22) * s,
          hot: j % 4 === 0,
        }));
        bag.hidden = false;
      }
      if (rt >= 1310 && !bag.classList.contains('received')) bag.classList.add('received');
      if (rt > 1590) return;
      p.save();
      p.globalCompositeOperation = 'lighter';
      for (const a of stars) {
        const u = (rt - 525 - a.start) / a.lag;
        if (u <= 0 || u > 1) continue;
        const v = u * u * (2 - u),
          w = 1 - v;
        const xx = (from.x + a.drift) * w + reachX * v,
          yy = (from.y + a.dy) * w + reachY * v - a.h * 4 * u * (1 - u);
        const b = a.r * Math.min(1, u * 8, (1 - u) * 7);
        const gradient = p.createRadialGradient(xx, yy, 0, xx, yy, b * 4);
        gradient.addColorStop(0, '#ffd06be0');
        gradient.addColorStop(1, '#fead3200');
        oval(xx, yy, b * 4, b * 4, gradient);
        oval(xx, yy, b, b, '#fff0b9');
        if (a.hot) {
          oval(xx, yy, b * 2.7, b * 0.28, '#ffefa4');
          oval(xx, yy, b * 0.28, b * 3.5, '#fff6c9');
        }
      }
      p.restore();
    }

    function pull() {
      if (!lift || reelAt !== Infinity || requested) return true;
      requested = biteAt === Infinity ? 'early' : performance.now() - biteAt < windowMs ? 'caught' : 'late';
      lift.disabled = true;
      return true;
    }
    pet.dataset.play = action;
    pondActivity(action);
    const dots = Array.from({ length: 8 }, (_, i) => ({
      x: x + Math.cos(i * 2.4) * s * rnd(12, 40),
      y: y + Math.sin(i * 2.4) * s * rnd(6, 23),
      start: (i < 4 ? 945 : 2270) + (i % 4) * 75,
      ms: rnd(425, 674),
      up: rnd(0.135, 0.29) * h,
    }));
    for (const e of dots) {
      e.x = clip(e.x, 10, innerWidth - 10);
      e.y = clip(e.y, 10, innerHeight - 10);
    }
    function oval(x, y, a, b, color, angle = 0) {
      p.beginPath();
      p.ellipse(x, y, a, b, angle, 0, TAU);
      p.fillStyle = color;
      p.fill();
    }
    function line(x1, y1, x2, y2, c, a) {
      p.beginPath();
      p.moveTo(x1, y1);
      p.lineTo(x2, y2);
      p.strokeStyle = c;
      p.lineWidth = a;
      p.stroke();
    }
    function burst(x, y, t, n = 12, k = 1) {
      for (let j = 0; j < n; j++)
        events.push({
          x,
          y,
          t: t + rnd(0, 69),
          ms: rnd(390, 750),
          dx: rnd(-66, 66) * s * k,
          z: rnd(12, 56) * s * k,
          dy: rnd(-11, 11) * s,
          b: rnd(1.35, 3.4) * s,
        });
    }
    function ring(x, y, u, k = 1) {
      if (u < 0 || u > 1) return;
      const a = (7 + Math.sqrt(u) * 43) * s * k;
      p.save();
      p.globalAlpha = (1 - u) * 0.85;
      for (let j = 0; j < 2; j++) {
        p.beginPath();
        p.ellipse(x, y, a * (1 - j * 0.21), a * (0.28 - j * 0.058), 0, 0.18 + j * 2.9, 2.84 + j * 2.9);
        p.strokeStyle = j ? '#8de8ec' : '#edffef';
        p.lineWidth = 1.6 * s;
        p.stroke();
      }
      p.restore();
    }
    function paint(t, hand) {
      p.clearRect(ox, oy, w, height);
      const { x: hx, y: hy } = hand;
      let rt = t - reelAt;
      if (action === 'fish') {
        const now = performance.now();
        if (reelAt === Infinity) {
          if (t >= 1310 && !school && !requested) {
            school = water().gather(action, x, y);
            water().waveAt(x, y);
            burst(x, y, t, 8, 0.57);
          }
          if (!requested && school?.bite && biteAt === Infinity) {
            biteAt = now;
            phase('bite');
            burst(x, y, t, 10, 0.68);
          }
          if (!requested && biteAt !== Infinity && now - biteAt >= windowMs) requested = 'late';
          if (!requested && biteAt === Infinity && t > 9200) requested = 'quiet';
          if (requested && t >= 1320) {
            reelAt = t;
            rt = 0;
            lap = 0;
            outcome = requested;
            finished = outcome === 'caught';
            if (finished) {
              landing = water().reel(side, p, x, y, s);
              keepKoi(school.bite);
              burst(x, y, t, 16, 1.01);
              water().waveAt(x, y, 1.12);
            } else {
              water().stop();
              if (school?.bite) {
                const k = school.bite;
                const angle = (side < 0 ? Math.PI : 0) + side * (y > innerHeight * 0.68 ? -0.42 : 0.42);
                k.dart = { t: now, angle, v: 3.7 };
                burst(x, y, t, 5, 0.47);
              }
              water().waveAt(x, y, 0.42);
            }
            phase(outcome);
          }
        }
        const age = now - biteAt;
        const hooked = age >= 0 && rt < 0;
        const tug = hooked ? 0.6 * Math.sin(age * 0.021) + 0.4 * Math.sin(age * 0.035) : 0;
        const fishPoint = landing?.frame(rt);
        if (fishPoint && lap === 0 && rt > 230) {
          lap = 1;
          burst(x, y, t, 10, 0.85);
        }
        if (finished) gatherLights(fishPoint, rt);
        if (hooked) {
          const chop = (age % 590) / 590;
          ring(x, y, chop, 1.06);
          ring(x, y, ((age + 289) % 590) / 590, 0.76);
          if (Math.floor(age / 590) > bitePulse) {
            bitePulse++;
            burst(x, y, t, 5, 0.51);
          }
        }
        const launch = between(t, 675, 1110),
          pull =
            between(rt, 0, finished ? 335 : 462) *
            (1 - between(rt, finished ? 630 : 530, finished ? 1200 : 1000)) *
            (finished ? 1 : 0.36);
        const angle =
          (h < 122 ? 0.86 : 1.03) -
          (h < 122 ? 0.51 : 0.68) * launch +
          (h < 122 ? 0.38 : 0.61) * pull +
          0.023 * Math.sin(t * 0.005) +
          tug * 0.048;
        const len =
          clip(Math.abs(x - hx) * 0.88, 65 * s, 1.16 * h) *
          (1 - between(rt, finished ? 905 : 608, finished ? 1350 : 1050)) *
          between(t, 430, 728);
        const tipX = hx + side * len * Math.cos(angle),
          tipY = hy - len * Math.sin(angle);
        const flex = (0.105 + 0.092 * pull + 0.022 * tug) * len;
        p.save();
        p.globalAlpha = between(t, 430, 610) * (1 - between(rt, finished ? 1050 : 710, finished ? 1340 : 1010));
        const rod = (z) => [hx + (tipX - hx) * z, hy + (tipY - hy) * z - 4 * flex * z * (1 - z)];
        for (let layer = 0; layer < 3; layer++)
          for (let j = 0; j < 38; j++) {
            const a = j / 38,
              b = (j + 1) / 38,
              A = rod(a),
              B = rod(b),
              d = (4.6 - 3.1 * a) * s;
            if (layer === 0) line(...A, ...B, '#523426', d + 1.5 * s);
            if (layer === 1) line(...A, ...B, j < 5 ? '#964124' : j % 9 === 0 ? '#643820' : '#ffcf75', d);
            if (layer === 2 && j % 9 === 1) line(...A, ...B, '#ffecae', d + 0.2 * s);
          }
        const reelX = hx + side * 9 * s;
        oval(reelX, hy + 3 * s, 5.2 * s, 5.2 * s, '#553731');
        oval(reelX, hy + 3 * s, 3.7 * s, 3.7 * s, '#e6b15a');
        oval(reelX, hy + 3 * s, 2 * s, 2 * s, '#663731');
        const d = between(t, 675, 1310),
          a = between(rt, 0, finished ? 668 : 495),
          f = d * (1 - a);
        let bx = tipX + (x - tipX) * f + Math.sin(t * 0.004) * 2 * s * f,
          by =
            tipY +
            12 * s +
            (y - tipY - 12 * s) * f -
            4 * d * (1 - d) * h * (h < 122 ? 0.16 : 0.53) +
            f * Math.sin(t * 0.005) * 2 * s;
        let tension = 0;
        if (hooked) {
          const dip = Math.pow(0.5 + 0.5 * Math.sin(age * 0.014 + 0.8), 2);
          const k = school.bite,
            lead = 1.38 * k.depth * k.size;
          const mouthX = x + k.x - school.x + lead * Math.cos(k.heading);
          const mouthY = y + k.y - school.y + lead * Math.sin(k.heading);
          bx += clip(mouthX - bx, -18 * s, 18 * s) * between(age, 0, 100);
          by += clip(mouthY - by, -10 * s, 10 * s) * between(age, 0, 100);
          bx += tug * 2 * s;
          by += s * (dip * 10 + 2 * tug);
          tension = 0.8;
        }
        if (fishPoint) {
          const weight = 1 - between(rt, 714, 966);
          bx += (fishPoint.x - bx) * weight;
          by += (fishPoint.y - by) * weight;
          tension = weight;
        }
        if (!a && hitArea && !hitArea.hidden) {
          hitArea.style.transform = 'translate(' + Math.round(bx - x) + 'px,' + Math.round(by - y) + 'px)';
        }
        p.beginPath();
        p.moveTo(tipX, tipY);
        p.quadraticCurveTo(
          (tipX + bx) * 0.5 + side * (7 + 10 * (1 - f)) * s * (1 - tension),
          (tipY + by) * 0.5 + 10 * s * (1 - tension),
          bx,
          by,
        );
        p.strokeStyle = '#e4f9eced';
        p.lineWidth = Math.max(1, 1.1 * s);
        p.stroke();
        if (d === 1 && !a) {
          ring(x, y, ((t - 1310) % 1550) / 1550, 0.8);
          ring(x, y, ((t - 1310 + 720) % 1550) / 1550, 0.55);
          oval(x, y + 3 * s, 12 * s, 2.8 * s, '#063b5577');
        }
        p.save();
        if (hooked) {
          p.beginPath();
          p.rect(
            bx - 20 * s,
            by - 48 * s,
            40 * s,
            50 * s - 8 * s * Math.pow(0.5 + 0.5 * Math.sin(age * 0.014 + 0.8), 2),
          );
          p.clip();
        }
        p.translate(bx, by);
        const scale = s * (h < 122 ? 1.31 : 1.06);
        p.scale(scale, scale);
        p.rotate(
          0.13 * Math.sin(t * 0.005) + tug * 0.55 + (fishPoint ? Math.atan2(tipX - bx, by - tipY) * tension : 0),
        );
        line(0, -16, 0, 3, '#63271c', 2.7);
        line(0, -16, 0, -5, '#ffcf6b', 1.65);
        oval(0, -5, 5, 8, '#fff3cb');
        oval(0, -8, 5.1, 5.2, '#ff5338');
        oval(-1.8, -10, 1.3, 1.6, '#fff4cf');
        if (t > 1300 && rt < 0) line(-4, 0, 4, 0, '#f9923c', 1.6);

        if (rt > 90 && !finished) {
          p.beginPath();
          p.moveTo(0, 2);
          p.lineTo(0, 16);
          p.bezierCurveTo(0, 24, 11, 22, 9, 14);
          p.lineTo(6, 17);
          p.strokeStyle = '#ecfaff';
          p.lineWidth = 1.7;
          p.stroke();
          if (rt > 440 && rt < 820) {
            const f = (rt - 440) / 380;
            oval(5, 24 + f * f * 44, 2.5 * (1 - f), 4 * (1 - f), '#c4f4ff');
          }
        }
        p.restore();
        p.restore();
      } else if (action === 'feed') {
        for (const e of dots) {
          if (t < e.start) continue;
          if (!e.from) e.from = { x: hx, y: hy };
          const d = clip((t - e.start) / e.ms, 0, 1);
          if (d < 1) {
            const px = e.from.x + (e.x - e.from.x) * d,
              py = e.from.y + (e.y - e.from.y) * d - e.up * 4 * d * (1 - d);
            oval(px, py, 3 * s, 2.6 * s, '#a35c2b');
            oval(px, py - 1, 2.75 * s, 2.3 * s, '#ffdf87');
          } else if (!e.landed) {
            e.landed = t;
            if (!school) school = water().gather('feed', x, y);
            water().pellet(e.x, e.y);
            burst(e.x, e.y, t, 3, 0.29);
          }
          if (e.landed) ring(e.x, e.y, (t - e.landed) / 760, 0.52);
        }
      }
      for (let e of events) {
        const u = (t - e.t) / e.ms;
        if (u < 0 || u >= 1) continue;
        const px = e.x + u * e.dx,
          py = e.y - 4 * e.z * u * (1 - u) + u * e.dy;
        const b = e.b * (1 - u * u);
        oval(px, py, b, b * 1.68, '#87e7f3cc', Math.atan2(e.dx, 4 * e.z * (1 - 2 * u)));
        oval(px - b * 0.24, py - b * 0.33, b * 0.52, b * 0.81, '#f5ffff');
      }
      events = events.filter((e) => t - e.t < e.ms);
      return action === 'fish' ? rt > (finished ? 2560 : 1890) : t > 4690;
    }
    return {
      paint,
      r,
      cx,
      get biting() {
        return biteAt !== Infinity;
      },
      get reel() {
        return reelAt;
      },
      get caught() {
        return finished;
      },
      pull,
      clear() {
        landing?.release();
        tackle.remove();
        water()?.stop();
        canvas.remove();
        delete pet.dataset.play;
        pondActivity(null);
      },
    };
  }

  const smooth = (t) => ((t = clip(t, 0, 1)), t * t * (3 - 2 * t));
  const between = (t, a, b) => smooth((t - a) / (b - a));
  function lightShow(node, look, modelHeight) {
    const color = [
      ['#9ae7ff', '#73a7ff'],
      ['#a1f9df', '#6ecdee'],
      ['#ffb0c1', '#fa897e'],
      ['#ffc2f1', '#d19bfd'],
      ['#9ce8ff', '#ffc1bd'],
    ][look];
    const layers = ['under', 'over'].map((n) => {
      const c = document.createElement('canvas');
      c.className = 'moon-fx ' + n;
      c.width = c.height = Math.round(clip(modelHeight * 2 * devicePixelRatio, 384, 1140));
      node.append(c);
      const p = c.getContext('2d');
      p.setTransform(c.width / 1000, 0, 0, c.height / 1000, c.width / 2, c.height / 2);
      return p;
    });
    const [back, front] = layers;
    const sparks = Array.from({ length: 47 }, (_, j) => [
      TAU * ((j * 0.618) % 1),
      rnd(155, 394),
      rnd(4, 18),
      rnd(-0.14, 0.17),
    ]);
    function glow(p, x, y, r, hue, intensity) {
      if (intensity < 0.01 || r < 1) return;
      p.save();
      p.globalAlpha = clip(intensity, 0, 1);
      let g = p.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, '#fffce9');
      g.addColorStop(0.22, hue + 'bc');
      g.addColorStop(0.65, hue + '42');
      g.addColorStop(1, hue + '00');
      p.fillStyle = g;
      p.fillRect(x - r, y - r, 2 * r, 2 * r);
      p.restore();
    }
    function star(p, x, y, r, hue, angle = 0) {
      p.save();
      p.translate(x, y);
      p.rotate(angle);
      p.scale(r, r);
      p.fillStyle = hue;
      p.beginPath();
      p.moveTo(0, -1.45);
      p.quadraticCurveTo(0.1, -0.15, 0.93, 0);
      p.quadraticCurveTo(0.11, 0.14, 0, 1.45);
      p.quadraticCurveTo(-0.1, 0.12, -0.93, 0);
      p.quadraticCurveTo(-0.1, -0.15, 0, -1.45);
      p.closePath();
      p.fill();
      p.restore();
    }
    function blossom(p, x, y, r, a) {
      p.save();
      p.translate(x, y);
      p.rotate(a);
      p.fillStyle = '#fff3e1';
      p.strokeStyle = color[0];
      p.lineWidth = 2.4;
      for (let n = 0; n < (look === 0 ? 6 : 5); n++) {
        p.rotate(TAU / (look === 0 ? 6 : 5));
        p.beginPath();
        if (!look) {
          p.moveTo(0, 0);
          p.lineTo(0, -r);
          p.moveTo(-r * 0.25, -r * 0.82);
          p.lineTo(0, -r * 0.55);
          p.lineTo(r * 0.25, -r * 0.82);
          p.stroke();
        } else {
          p.ellipse(0, -r * 0.57, r * 0.29, r * 0.52, 0, 0, TAU);
          p.fill();
        }
      }
      p.fillStyle = '#ffca76';
      p.beginPath();
      p.arc(0, 0, r * 0.26, 0, TAU);
      p.fill();
      p.restore();
    }
    function render(t) {
      const open = between(t, 0, 0.16),
        fade = 1 - between(t, 0.65, 1),
        mid = between(t, 0.14, 0.43) * (1 - between(t, 0.52, 0.79)),
        pulse = Math.exp(-(((t - 0.474) / 0.079) ** 2)),
        alpha = open * fade;
      for (let p of layers) {
        p.clearRect(-501, -501, 1002, 1002);
        p.lineCap = 'round';
        p.globalAlpha = 1;
      }
      glow(back, 0, -18, 340 + 80 * mid, color[1], alpha * 0.91);
      glow(back, 0, -25, 258, color[0], mid);
      back.save();
      back.globalAlpha = alpha * 0.7;
      back.translate(0, -15);
      back.rotate(t * 0.78);
      for (let j = 0; j < 2; j++) {
        back.strokeStyle = j ? '#ffecad' : '#f9fff6';
        back.lineWidth = j ? 2.4 : 1.3;
        back.beginPath();
        back.arc(0, 0, open * (270 + j * 18) + t * 24, 0, TAU);
        back.stroke();
      }
      for (let j = 0; j < 16; j++) {
        back.rotate(TAU / 16);
        const rr = open * 287 + t * 24;
        star(back, 0, rr, j % 4 ? 7 : 18, '#fff3be');
        if (j % 2 === 0) {
          back.beginPath();
          back.moveTo(-12, rr - 14);
          back.quadraticCurveTo(0, rr - 37, 12, rr - 14);
          back.stroke();
        }
      }
      back.restore();
      for (let j = 0; j < 3; j++) {
        const life = between(t, 0.01 + 0.074 * j, 0.43 + 0.072 * j);
        back.save();
        back.globalAlpha = 0.85 * (1 - life) * open;
        back.strokeStyle = j % 2 ? color[0] : '#fff2c0';
        back.lineWidth = 5 - 3 * life;
        back.beginPath();
        back.ellipse(0, 233, 65 + 280 * life, 12 + 51 * life, 0, 0, TAU);
        back.stroke();
        back.restore();
      }
      for (let j = 0; j < 2; j++) {
        const s = clip((t - j * 0.077) / 0.76, 0, 1),
          head = between(s, 0, 0.92),
          end = Math.max(0, head - 0.56 * (1 - between(s, 0.53, 1)));
        const point = (u) => {
          const a = u * TAU * 1.76 + j * Math.PI + t * 1.75,
            r = 82 + 132 * Math.sin(Math.PI * u);
          return [Math.cos(a) * r, 239 - u * 577 + Math.sin(a) * r * 0.21, Math.sin(a)];
        };
        for (let n = 0; n < 94; n++) {
          const v = n / 94,
            u = end + (head - end) * v,
            [x, y, z] = point(u),
            [x1, y1] = point(u + (head - end) / 94),
            p = z > 0 ? front : back;
          const width = Math.sin(v * Math.PI) ** 0.8 * 20 + 2;
          p.globalAlpha = alpha * (1 - between(s, 0.72, 0.96)) * (0.45 + 0.55 * v);
          p.beginPath();
          p.moveTo(x, y);
          p.lineTo(x1, y1);
          p.lineWidth = width * 1.8;
          p.strokeStyle = color[j] + '52';
          p.stroke();
          p.lineWidth = width;
          p.strokeStyle = j ? color[0] : '#ffdfa3';
          p.stroke();
          p.lineWidth = width * 0.32;
          p.strokeStyle = '#fffef3';
          p.stroke();
        }
        const [x, y] = point(head);
        front.globalAlpha = alpha * (1 - between(s, 0.75, 0.96));
        glow(front, x, y, 48, '#fff5bd', front.globalAlpha);
        star(front, x, y, 22, '#fffef9', t * 4);
      }
      back.globalAlpha = 1;
      front.globalAlpha = 1;
      if (pulse > 0.04) {
        front.save();
        front.translate(0, -16);
        front.scale(0.74, 1.24);
        glow(front, 0, 0, 345, '#fff2c5', pulse);
        front.restore();
        front.save();
        front.globalAlpha = pulse * 0.84;
        front.rotate(t);
        for (let i = 0; i < 14; i++) {
          front.rotate(TAU / 14);
          front.fillStyle = i % 2 ? '#fff9d6' : '#fffbdfc7';
          front.beginPath();
          front.moveTo(-5, 55);
          front.lineTo(0, 300 + 90 * (i % 2));
          front.lineTo(5, 55);
          front.closePath();
          front.fill();
        }
        front.restore();
      }
      sparks.forEach(([a, r, b, delay], i) => {
        const k = clip((t + delay * 0.46 - 0.37) / 0.68, 0, 1),
          spread = 1 - (1 - k) ** 3;
        const out = i % 3 !== 0,
          f = out ? k : clip((t - delay - 0.02) * 1.95, 0, 1);
        const rad = out ? 45 + r * spread : r * 0.59 + 40,
          theta = a + t * (out ? 0.63 : 3.4),
          x = Math.cos(theta) * rad,
          y = out ? Math.sin(theta) * rad - 50 + k * k * 85 : 220 - f * 510 + Math.sin(theta) * 42;
        const p = Math.abs(x) < 96 && y < 0 ? back : front,
          vis = Math.sin(Math.PI * f) ** 0.59 * alpha;
        if (vis < 0.03) return;
        p.globalAlpha = vis;
        const hue = i % 2 ? color[0] : '#fff1b3';
        if (i % 5 === 0 && look !== 3) blossom(p, x, y, b * 1.2, t * 3 + a);
        else {
          glow(p, x, y, b * 2.2, hue, vis * 0.7);
          star(p, x, y, b * (0.77 + 0.25 * Math.cos(a + 26 * t)), '#fffce2', a + t * 0.9);
        }
      });
    }
    return {
      render,
      clear() {
        layers.forEach((p) => p.canvas.remove());
      },
    };
  }
  let wishId = 0;
  async function changeLook(index) {
    if (index === 4) prepareHood();
    const current = puppet;
    if (!current) return;
    if (index === current.requested) {
      if (index === skin) requestPose('special');
      return;
    }
    const ticket = ++wishId;
    current.requested = index;
    const mount = fly;
    const buttons = mount.querySelectorAll('.pearl[data-do^=look-]');
    buttons.forEach((b, k) => b.classList.toggle('waiting', index === k));
    const ready = readyLooks.get(index) || (await atlas(index));
    if (ticket !== wishId || current !== puppet) return;
    buttons.forEach((b) => b.classList.remove('waiting'));
    if (!ready) {
      current.requested = skin;
      say('点击重新加载');
      return;
    }
    current.change(index, ready);
  }
  function commitLook(i) {
    skin = i;
    try {
      localStorage.setItem('xuan-look', String(i));
    } catch {}
    refreshLook();
    fly
      .querySelectorAll('.pearl[data-do^=look-]')
      .forEach((button, k) => button.setAttribute('aria-pressed', String(i === k)));
    pet.querySelector('.say')?.classList.remove('show');
  }
  function releaseMotion() {
    still?.stop();
    if (!puppet) return;
    cancelAnimationFrame(puppet.raf);
    puppet.ctl.abort();
    puppet = null;
    drag = null;
  }
  function requestPose(name) {
    puppet?.start(name, true);
  }
  // Local shoulder, arm lengths and sleeve dimensions in the neutral cel.
  const greetingRigs = [
    [80, 188, 37, 45, 12.7, 0.33, 1.05, 0.32, 2.81, 1.03],
    [71, 166, 29, 32, 8.2, 0.42, 1.0, 0.58, 2.82, 0.885],
    [53, 178, 28, 29, 8, 0.43, 0.93, 0.48, 2.86, 0.85],
    [116, 177, 36, 36, 9.5, 0.31, 1.07, 0.62, 2.8, 0.95],
    [87, 206, 42, 42, 19.8, 0.386, 1.17, 0.317, 2.86, 1.17],
  ];
  function greetingBody(p, img, frames, index) {
    const [x, y, w, h] = frames[2],
      [ax, ay] = frames[0];
    if (index === 4) {
      p.save();
      p.clip(posePath('M62 204Q78 183 96 193L107 209L100 256L86 291L76 313L32 314L29 265L44 230Z'));
      p.clearRect(22, 220, 110, 101);
      blit(p, img, x, y + 220, w, 100, -2, 220, w, 100);
      p.restore();
      return;
    }
    const patch = [
      'M79 171Q102 177 96 207L81 253L65 300L27 302L25 264L39 222L59 195Z',
      'M58 163L73 157L82 173L72 201L46 236L23 239L17 225L31 211L43 200L52 179Z',
      'M-5 155L34 155L42 194L49 210L34 241L22 270L-3 269Z',
      'M105 161L124 162L131 181L122 215L100 242L84 258L59 258L55 229L82 224L88 197Z',
    ][index];
    const [dx, dy] = [
      [-4, 0],
      [-6, -2],
      [-1, 1],
      [-4, 0],
    ][index];
    p.save();
    p.clip(posePath(patch));
    p.clearRect(-5, -5, 300, 400);
    p.restore();
    p.save();
    p.clip(posePath(patch));
    p.save();
    p.beginPath();
    p.rect(-6, [224, 188, 203, 201][index], 260, 210);
    p.clip();
    blit(p, img, x, y, w, h, dx, dy, w, h);
    p.restore();
    if (index === 0) {
      p.clearRect(10, 155, 100, 71);
      p.save();
      p.clip(posePath('M21 190L68 154Q63 218 48 241L29 241Z'));
      blit(p, img, ax + 21, ay + 143, 38, 116, 28, 143, 38, 116);
      p.restore();

      let shade = p.createLinearGradient(60, 215, 95, 221);
      shade.addColorStop(0, '#12142c');
      shade.addColorStop(0.4, '#2a2c53');
      shade.addColorStop(1, '#161831');
      p.fillStyle = shade;
      p.fill(posePath('M80 174Q104 167 105 213L88 253L61 270L71 230Q76 214 73 202Z'));
      p.fillStyle = '#1b1d3b';
      p.fill(posePath('M71 232L88 208L91 225L66 248Z'));
    } else if (index === 1) {
      p.clearRect(10, 143, 80, 46);
      p.save();
      p.clip(posePath('M25 178L42 163L48 179L42 203L25 213Z'));
      blit(p, img, ax + 19, ay + 160, 27, 58, 23, 160, 27, 58);
      p.restore();
      p.fillStyle = '#92afe5';
      p.fill(posePath('M63 147L89 161L83 191L60 199Q69 174 63 147Z'));
      p.fillStyle = '#bedafa';
      p.fill(posePath('M70 165Q62 181 70 188L76 188Z'));
    } else if (index === 2) {
      p.clearRect(-5, 146, 40, 68);
      p.clearRect(34, 170, 14, 32);
      p.save();
      p.clip(posePath('M29 160L55 165L60 195L38 206L34 214Q41 199 36 189Z'));
      blit(p, img, ax + 25, ay + 154, 45, 61, 25, 154, 45, 61);
      p.restore();
    } else {
      p.clearRect(60, 146, 93, 55);
      p.fillStyle = '#e196a7';
      p.fill(posePath('M117 164Q134 168 141 185L128 209L110 215Q117 206 115 195Z'));
      p.fillStyle = '#fac6c9';
      p.fill(posePath('M122 179Q137 187 130 207L122 205Q127 186 122 179Z'));
    }
    p.restore();
  }
  function greetingArm(p, index, u, img, rig = null) {
    const [sx, sy, upper, lower, r, at, raised, low, high, scale] = greetingRigs[index];
    const lift = between(u, 0.02, 0.255) * (1 - between(u, 0.743, 0.985));
    const bend = between(u, 0.045, 0.248) * (1 - between(u, 0.744, 0.953));
    const wave = between(u, 0.18, 0.305) * (1 - between(u, 0.68, 0.806));
    const cycle = TAU * ((u - 0.218) * 3.57 + 0.019 * index);
    const stroke = (shape, fill, edge, width = 1.15) => {
      const a = posePath(shape);
      p.fillStyle = fill;
      p.fill(a);
      if (edge) {
        p.strokeStyle = edge;
        p.lineWidth = width;
        p.stroke(a);
      }
    };
    const rotUpper = rig ? rig.angle : at + (raised - at) * lift + 0.018 * wave * Math.sin(cycle - 0.65);
    const rotLower = rig ? rig.elbow : low + (high - low) * bend + 0.092 * wave * Math.sin(cycle - 0.28);
    const flick = rig
      ? rig.flick
      : 0.035 * lift + 0.345 * wave * Math.sin(cycle - 0.63) - 0.11 * Math.sin(Math.PI * bend);
    const ex = sx - upper * Math.sin(rotUpper),
      ey = sy + upper * Math.cos(rotUpper);
    const wx = ex - lower * Math.sin(rotLower),
      wy = ey + lower * Math.cos(rotLower);
    const plush = index === 4,
      cloth = index === 0 || plush,
      rose = index === 2;
    const edge = plush ? '#62657c' : cloth ? '#66546a' : rose ? '#68413d' : '#965e59';
    function limb(x, y, a, len, r0, r1, top) {
      p.save();
      p.translate(x, y);
      p.rotate(a);
      if (plush) {
        if (!top) {
          if (!cuffPaint) {
            const pad = p.createRadialGradient(-6, 0.2, 1, 0, 0, 20);
            pad.addColorStop(0, '#c2cee0');
            pad.addColorStop(1, '#a1b1ca');
            cuffPaint = pad;
          }
          p.beginPath();
          p.arc(0, 0, 19.6, 0, TAU);
          p.fillStyle = cuffPaint;
          p.fill();
        }
        const [x, y] = cels[4][0];
        p.rotate(top ? -0.386 : -0.317);
        p.translate(top ? -87 : -71, top ? -206 : -245);
        p.clip(
          posePath(
            top
              ? 'M53 237Q60 215 72 193Q81 179 98 188Q112 195 103 226L96 253Q84 266 64 261Q39 258 53 237Z'
              : 'M51 243Q54 232 71 231Q91 231 95 242L88 269Q84 286 76 290Q59 278 44 282L44 272Q38 262 51 243Z',
          ),
        );
        blit(p, img, x + 31, y + 180, 84, 118, 31, 180, 84, 118);
        p.restore();
        return;
      }
      const g = p.createLinearGradient(-r0, 0, r0, 0);
      const stops = plush
        ? ['#8796b3', '#c9d6e9', '#b0c0d8', '#8391ac']
        : cloth
          ? ['#c3b5d5', '#fcf9ff', '#eae5f4', '#afa2c4']
          : rose
            ? ['#b75c55', '#f3aba7', '#f6ba9f', '#cb686d']
            : ['#e6a493', '#ffdfcf', '#ffdfd0', '#f2b8a4'];
      [0, 0.26, 0.68, 1].forEach((f, j) => g.addColorStop(f, stops[j]));
      const path = `M${-r0} 0 C${-r0} ${-r0 * 1.32} ${r0} ${-r0 * 1.32} ${r0} 0 Q${r0 + 1} ${len * 0.5} ${r1} ${len} C${r1} ${len + r1 * 1.14} ${-r1} ${len + r1 * 1.14} ${-r1} ${len} Q${-r0 - 1} ${len * 0.47} ${-r0} 0Z`;
      stroke(path, g, top ? edge : null, 1.02);
      if (!top) {
        p.strokeStyle = edge;
        p.lineWidth = 1.04;
        p.stroke(
          posePath(
            `M${-r0} 0Q${-r0 - 1} ${len * 0.47} ${-r1} ${len}M${r0} 0Q${r0 + 1} ${len * 0.5} ${r1} ${len}`,
          ),
        );
      }
      if (cloth) {
        if (top) {
          stroke('M-11 2Q-4-12 9-4Q-2-7-11 2', '#ffffffa6');
          stroke('M-11 18Q-2 28 8 18Q-3 24-11 18', '#877aa442');
        } else {
          stroke('M-10 27Q-7 19 8 22Q-5 23-10 32', '#8c7fad4f');
          stroke('M-8 18Q-6 8 3 14L5 20Q0 13-8 18', '#fffaffaa');
        }
      }
      if (!top && !rose) {
        p.fillStyle = g;
        p.beginPath();
        p.arc(0, 0, r0 - 0.4, 0, TAU);
        p.fill();
        if (cloth) stroke('M-10 3Q-5 11 7 11Q-2 13-10 3', '#9687ab61');
      }
      if (rose) {
        for (let [cx, cy, b] of [
          [1, 6, 3],
          [-6, 15, 2.5],
          [4, 20, 3.2],
          [7, 10, 1.65],
        ]) {
          p.fillStyle = '#bf6166';
          for (let n = 0; n < 5; n++) {
            p.beginPath();
            p.arc(
              cx + b * 0.76 * Math.sin((TAU * n) / 5),
              cy + b * 0.76 * Math.cos((TAU * n) / 5),
              b * 0.6,
              0,
              TAU,
            );
            p.fill();
          }
          p.fillStyle = '#f4da9c';
          p.beginPath();
          p.arc(cx, cy, 1.3, 0, TAU);
          p.fill();
        }
      }
      p.restore();
    }
    p.save();
    p.lineJoin = 'round';
    p.lineCap = 'round';
    limb(sx, sy, rotUpper, upper, r, plush ? 19 : cloth ? 11.6 : rose ? 10 : r * 0.92, true);
    if (index === 1) {
      p.save();
      p.translate(sx, sy);
      p.rotate(rotUpper * 0.57);
      stroke('M-11 5Q-16-3-9-9Q3-16 10-6L12 5L8 7Q4 4-1 8Q-4 5-10 8Z', '#c2d6f8', '#7e95c0');
      stroke('M-10-1Q-9-10 3-9L-4-4L-6 4Z', '#e7effd');
      p.restore();
    }
    if (rose) {
      const [x, y] = cels[index][0];
      p.save();
      p.clip(posePath('M38 175L54 151L74 164L60 207L37 220L33 216L36 195Z'));
      blit(p, img, x, y, 100, 260, 0, 0, 100, 260);
      p.restore();
    }
    limb(
      ex,
      ey,
      rotLower,
      lower,
      plush ? 19 : cloth ? 11.7 : rose ? 10 : r * 0.95,
      plush ? 15 : cloth ? 10 : rose ? 14 : 6,
      false,
    );
    p.save();
    p.translate(wx, wy);
    p.rotate(rotLower - Math.PI + flick);
    p.scale(scale * (0.78 + 0.22 * bend), scale * (0.67 + 0.33 * bend));
    if (rig?.hold) {
      stroke('M-7 2Q-13-7-10-15Q-10-22-5-22Q5-24 9-18Q13-14 9-5L6 2Z', '#ffdfc8', '#8c534a', 1.15);
      stroke('M-7-8Q-13-15-7-18L2-15Q4-12 0-11L-5-12', '#ffe6d1', '#a2685b', 1.05);
      stroke('M2-16L9-14M2-12L9-10M1-8L8-6', null, '#d48e78', 0.9);
    } else {
      if (!palmPaint) {
        const palm = p.createLinearGradient(1, 2, 0, -34);
        palm.addColorStop(0, '#f3b59f');
        palm.addColorStop(0.44, '#ffddc7');
        palm.addColorStop(1, '#fff0df');
        palmPaint = palm;
      }
      stroke(
        'M-6 3Q-6-2-10-8L-16-17Q-18-20-16-21Q-14-22-12-19L-8-15L-13-26Q-14-29-12-30Q-10-31-8-28L-4-19L-6-32Q-6-36-3.4-36Q-.8-36 0-32L1-20L3-31Q4-34 6-33Q8-32.5 8-29L7-15L11-19Q14-22 16-20Q17-18 15-15L12-10Q11-6 7-2L6 3Z',
        palmPaint,
        '#905953',
        1.15,
      );
      stroke('M-2-7Q1-14 7-14Q2-12-2-7', '#dc9583');
      stroke('M-7-12Q-6-8-3-7Q-8-7-7-12', '#fdb8a5');
    }
    p.restore();
    if ((cloth || rose) && !plush) {
      p.save();
      p.translate(wx, wy);
      p.rotate(rotLower);
      if (cloth) stroke('M-11-10Q0-7 11-10L11 2Q0 5-11 2Z', '#f7f2f8', '#84738f');
      else {
        stroke('M-14-6Q0-2 14-6L14 1Q0 5-14 1Z', '#ffe6be', '#70483c');
        stroke('M-14-2Q0 2 14-2L14 1Q0 5-14 1Z', '#4e3537');
      }
      p.restore();
    }
    p.restore();
  }

  function bindMotion() {
    releaseMotion();
    const node = pet.querySelector('.mini-model');
    if (!node || pet.hidden) return;
    let i = skin;
    const ctl = new AbortController(),
      signal = ctl.signal;
    delete node.dataset.frame;
    node.style.translate = '0px 0px';
    node.dataset.look = i;
    const obj = (puppet = {
      ctl,
      raf: 0,
      requested: i,
      change: (...a) => {
        obj.early = a;
      },
      start: (name) => {
        obj.pending = name;
      },
    });

    const rootShadow = document.createElement('i');
    rootShadow.className = 'ground-cast';
    node.prepend(rootShadow);

    const previous = node.querySelector('.model');
    node.dataset.motion = 'loading';

    const selected = atlas(i);
    anticipate(signal);
    selected.then((img) => {
      if (ctl.signal.aborted || node.isConnected === false) return;
      if (!img) {
        node.dataset.motion = 'retry';
        say('点击重新加载');
        obj.start = () => bindMotion();
        return;
      }
      previous?.remove();
      const cvs = document.createElement('canvas');
      cvs.className = 'xuan-cel';
      cvs.width = 520;
      cvs.height = 550;
      node.append(cvs);
      const pen = cvs.getContext('2d');
      pen.imageSmoothingEnabled = true;
      pen.imageSmoothingQuality = 'high';
      // Local paper and water accents. The layer is dormant outside a gesture.
      const accent = document.createElement('canvas');
      accent.className = 'gesture-ink';
      accent.width = 440;
      accent.height = 400;
      accent.setAttribute('aria-hidden', 'true');
      node.append(accent);
      const brush = accent.getContext('2d');
      let inkVisible = false,
        landed = false;
      function flourish(u, reduced, face, up) {
        const active = !reduced && ['special', 'heart', 'jump', 'hood', 'land'].includes(kind);
        if (!active && !inkVisible) return;
        inkVisible = active;
        const g = brush;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, 440, 400);
        if (!active) return;
        g.setTransform(2.5 * face, 0, 0, 2.5, 220, 90);
        const pulse = (from, to) => Math.sin(Math.PI * clip((u - from) / (to - from), 0, 1)) ** 2;
        function stamp(x, y, r, shape, color, angle = 0, alpha = 1) {
          if (r < 0.01 || alpha < 0.005) return;
          g.save();
          g.globalAlpha = alpha;
          g.translate(x, y);
          g.rotate(angle);
          g.scale(r, r);
          g.fillStyle = color;
          g.strokeStyle = '#fffbdf';
          g.lineWidth = 0.08;
          g.beginPath();
          if (shape === 'heart') {
            g.moveTo(0, 0.83);
            g.bezierCurveTo(-2, -0.4, -0.6, -1.45, 0, -0.57);
            g.bezierCurveTo(0.6, -1.45, 2, -0.4, 0, 0.83);
          } else if (shape === 'petal') {
            g.moveTo(0, 0.94);
            g.bezierCurveTo(-0.45, 0.59, -1, -0.71, -0.15, -1);
            g.lineTo(0.01, -0.69);
            g.quadraticCurveTo(1.2, -1.22, 0, 0.94);
          } else if (shape === 'note') {
            g.scale(face, 1);
            g.ellipse(-0.35, 0.52, 0.52, 0.34, -0.54, 0, TAU);
            g.rect(0.02, -0.98, 0.18, 1.47);
            g.moveTo(0.12, -1);
            g.quadraticCurveTo(1.1, -0.48, 0.77, 0.04);
            g.quadraticCurveTo(0.58, -0.32, 0.12, -0.36);
          } else {
            g.moveTo(0, -1.18);
            for (let a = 0; a < 4; a++) {
              g.quadraticCurveTo(0.105, -0.1, 1.18, 0);
              g.rotate(Math.PI / 2);
            }
          }
          g.closePath();
          g.fill();
          g.stroke();
          g.restore();
        }
        if (kind === 'jump' || kind === 'land') {
          const v = kind === 'land' ? u : (u - 0.755) / 0.245;
          if (v < 0) return;
          if (!landed && kind === 'jump') {
            const r = node.getBoundingClientRect();
            water()?.waveAt(r.left + r.width / 2, r.bottom, 0.47);
            landed = true;
          }
          for (let j = 0; j < 6; j++) {
            const a = j % 3;
            stamp(
              (j < 3 ? -1 : 1) * (12 + v * (11 + 5 * a)),
              99 - 4 * v * (1 - v) * (9 + a * 4),
              1.6 * (1 - v * v),
              'petal',
              '#b9f5fa',
              j < 3 ? -0.7 : 0.7,
            );
          }
          return;
        }
        if (kind === 'heart') {
          for (let j = 0; j < 3; j++) {
            const v = clip((u - 0.18 - 0.105 * j) / 0.44, 0, 1);
            stamp(
              (j === 1 ? -1 : 1) * (12 + v * 27),
              48 - 43 * v - up * 100 - j * 4,
              Math.sin(Math.PI * v) * [6, 4.6, 3.8][j],
              'heart',
              ['#ff8290', '#ffc5bc', '#ffd5a5'][j],
              v * 0.42 - 0.1,
            );
          }
        } else if (kind === 'hood') {
          for (const s of [-1, 1])
            stamp(
              s * 28,
              15 + 8 * Math.cos(11 * u),
              4 * (pulse(0.12, 0.43) + pulse(0.54, 0.82)),
              'star',
              '#fff1ad',
              s * u,
            );
        } else if (i === 0) {
          stamp(-21, 19, 6 * pulse(0.19, 0.51), 'star', '#ffe8a2', u * 0.6);
          stamp(-29, 12, 3.5 * pulse(0.28, 0.61), 'star', '#fffdea', -0.16);
          stamp(20, 8, 4.6 * pulse(0.49, 0.81), 'star', '#e4fbff', -0.36);
        } else if (i === 1 || i === 2) {
          for (let j = 0; j < 7; j++) {
            const v = clip((u - 0.1 - j * 0.064) / 0.5, 0, 1),
              s = j % 2 ? -1 : 1;
            const x =
              i === 1 ? -2 + s * (21 + 19 * v) + Math.sin(v * 8 + j) * 3 : s * (31 + 7 * Math.sin(v * 4 + j));
            const y = i === 1 ? 47 - 58 * v + 12 * v * v + 4 * Math.cos(j) : 19 + 68 * v - 17 * Math.sin(v * 4 + j);
            stamp(
              x,
              y,
              (3.6 + (j % 3)) * Math.sin(Math.PI * v) ** 0.65,
              'petal',
              i === 1 ? ['#fff6bf', '#fffdf3', '#e2f0a1'][j % 3] : ['#ffafbc', '#ffe1d6', '#fcd0ba'][j % 3],
              j + v * 4,
            );
          }
        } else if (i === 3) {
          for (let j = 0; j < 3; j++) {
            const v = clip((u - 0.14 - j * 0.15) / 0.43, 0, 1);
            stamp(
              21 + v * 20 + 5 * Math.sin(6 * v + j),
              42 - v * 44,
              Math.sin(Math.PI * v) * 6,
              'note',
              j === 1 ? '#ffabbf' : '#ffe38c',
              0.25 * Math.sin(5 * v + j),
            );
          }
          const v = clip((u - 0.48) / 0.44, 0, 1);
          stamp(-15 - v * 27, 47 - v * 35, 7.5 * Math.sin(Math.PI * v) ** 0.75, 'heart', '#ff849b', -0.31 * v);
        } else {
          for (let j = 0; j < 2; j++) {
            const v = clip((u - 0.429 - j * 0.234) / 0.224, 0, 1);
            stamp((j ? -1 : 1) * (23 + 8 * v), 69 - 13 * v, 4 * Math.sin(Math.PI * v), 'star', '#fff2bb', 0.38);
          }
        }
      }
      let modelHeight = node.clientHeight;
      const measure = new ResizeObserver(() => {
        modelHeight = node.clientHeight;
      });
      measure.observe(node);
      let dialogOpen = !!document.querySelector('dialog[open]');
      const dialogs = new MutationObserver(() => {
        dialogOpen = !!document.querySelector('dialog[open]');
      });
      dialogs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
      signal.addEventListener('abort', () => {
        measure.disconnect();
        dialogs.disconnect();
      }, { once: true });
      let frames = cels[i],
        idleH = frames[0][3],
        pondFx = null,
        rig = null;
      function dispose() {
        if (pondFx) {
          lastPose = '';
          delete node.dataset.pose;
        }
        pondFx?.clear();
        pondFx = null;
        rig = null;
      }
      signal.addEventListener('abort', dispose, { once: true });
      obj.reel = () => kind === 'fish' && pondFx?.pull();
      function sign() {
        const b = node.getBoundingClientRect();
        return (b.x + b.width / 2 > innerWidth * 0.5 ? -1 : 1) * turnBase[i];
      }
      let clock = 0,
        prev = performance.now(),
        begin = 0,
        kind = 'idle',
        duration = 0,
        hi = motionPref.matches ? Infinity : 530;
      let nextBlink = rnd(1250, 2650),
        blinkAt = -500,
        nextMove = rnd(2100, 3650),
        lastAuto = '',
        hover = false;
      let usePullSheet = false,
        sway = 0,
        lastPose = '',
        phase = rnd(0, 6);
      function draw(frame, closed, side, waveTime = null, detail = 0) {
        const key =
          (rig ? [rig.angle, rig.elbow].map((x) => x.toFixed(3)).join() : '.') +
          frame +
          '|' +
          closed +
          '|' +
          side +
          '|' +
          waveTime +
          '|' +
          detail.toFixed(3) +
          (i === 4 && frame === 22 ? '~' + sway.toFixed(4) : '');
        if (key === lastPose) return;
        lastPose = key;
        if (i === 4 && frame >= 12) {
          drawExtra(pen, frame, side, sway);
          node.dataset.frame = String(frame);
          return;
        }
        const [x, y, w, h] = frames[frame],
          foot = anchors[i][frame];
        const ratio = frame === 7 ? [0.88, 0.89, 0.92, 0.93, 0.93][i] : frame === 5 ? 0.988 : 1;
        const factor = (500 * ratio) / h;
        pen.clearRect(0, 0, 520, 550);
        pen.save();
        pen.translate(260, 535);
        pen.scale(side * factor, factor);
        if (i === 1 && [0, 4, 6].includes(frame)) {
          springPose(pen, img, frame, closed, waveTime, detail);
          pen.restore();
          node.dataset.frame = String(frame);
          return;
        }
        blit(pen, img, x - 3, y - 3, w + 6, h + 6, x - foot - 3, -h - 3, w + 6, h + 6);
        if (i === 3 && frame === 4 && detail) {
          // Finger heart on a bent elbow. The upper arm stays attached to the shoulder.
          pen.save();
          pen.translate(x - foot, -h);
          const region = posePath('M82 150L109 151L119 162L115 173L123 184L134 196L127 211L96 214L80 189Z');
          pen.save();
          pen.clip(region);
          pen.clearRect(76, 148, 62, 66);
          pen.restore();
          pen.translate(120, 195);
          pen.rotate(0.22 * detail);
          pen.translate(-120, -195);
          pen.clip(region);
          blit(pen, img, x, y, w, h, 0, 0, w, h);
          pen.restore();
        }
        if (waveTime !== null || rig) {
          pen.save();
          pen.translate(x - foot, -h);
          greetingBody(pen, img, frames, i);
          greetingArm(pen, i, rig?.g * 0.39 || waveTime, img, rig);
          pen.restore();
        }
        if (closed && frame === 0) {
          const size = idleH * 0.054;
          for (const [ox, oy, cx, cy] of eyes[i]) {
            pen.save();
            pen.translate(ox - foot, oy - y - h);
            pen.rotate(-0.21);
            pen.beginPath();
            pen.ellipse(0, 0, size * 1.01, size * 0.85, 0, 0, Math.PI * 2);
            pen.clip();
            pen.rotate(0.21);
            blit(
              pen,
              img,
              cx - size * 1.4,
              cy - size * 1.4,
              size * 2.8,
              size * 2.8,
              -size * 1.4,
              -size * 1.4,
              size * 2.8,
              size * 2.8,
            );
            pen.restore();
          }
        }
        pen.restore();
        node.dataset.frame =
          waveTime !== null ? 'w' + Math.round(waveTime * 100) : closed && frame === 0 ? '1' : String(frame);
      }
      let face = sign(),
        spell = null,
        afterSpell = null,
        afterJump = null,
        restAt = -1000;
      function setSkin(n, image) {
        i = n;
        img = readyLooks.get(n) || image;
        frames = cels[n];
        idleH = frames[0][3];
        lastPose = '';
        commitLook(n);
        node.dataset.look = n;
        face = sign();
      }
      function stopSpell() {
        if (!spell) return;
        spell.show.clear();
        spell = null;
        node.classList.remove('enchanted');
        pet.classList.remove('enchanted');
        cvs.style.filter = '';
        delete node.dataset.progress;
      }
      signal.addEventListener('abort', stopSpell, { once: true });
      obj.change = (n, image) => {
        if (!spell && n === i) {
          start('special', true);
          return;
        }
        if (motionPref.matches) {
          stopSpell();
          setSkin(n, image);
          start('idle');
          draw(0, false, face);
          return;
        }
        if (spell) {
          if (!spell.swapped) {
            spell.n = n;
            spell.image = image;
            spell.show.clear();
            spell.show = lightShow(node, n, modelHeight);
            return;
          }
          afterSpell = [n, image];
          return;
        }
        afterJump = null;
        start('change', true);
        spell = { n, image, show: lightShow(node, n, modelHeight), swapped: false };
        node.classList.add('enchanted');
        pet.classList.add('enchanted');
        node.dataset.progress = '0';
      };

      function start(name, manual = false, dest) {
        if (signal.aborted) return;
        if (kind === 'wave' && name === 'wave' && clock - begin < duration * 0.85) return;
        if (name === 'special' && i === 4 && !turnSheet) {
          prepareHood();
          const at = begin;
          turnWork.then(() => {
            if (turnSheet && !signal.aborted && at === begin && i === 4) start('special', manual);
          });
          return;
        }
        if (spell && name !== 'change') {
          if (name !== 'carry') {
            return;
          }
          if (!spell.swapped) setSkin(spell.n, spell.image);
          stopSpell();
          afterSpell = null;
          obj.requested = i;
        }
        if (kind === 'jump' && clock - begin < duration * 0.84 && name !== 'carry' && name !== 'change') {
          if (name !== 'idle' && name !== 'jump') afterJump = [name, manual, dest];
          return;
        }
        if (name === 'carry' || name === 'change') afterJump = null;
        if (name === 'idle') restAt = clock;
        if (hi !== Infinity) hi = Infinity;
        dispose();
        if (isWater(name)) {
          if (!water()) return;
          // The hooded outfit already has both water poses in its own atlas.
          if (i !== 4) loadWater('high');
          face = sign();
          pondFx = paintPond(node, name, face * turnBase[i]);
        }
        if (name === 'land' || name === 'carry' || name === 'idle') face = sign();
        if (name === 'jump' && kind === 'jump' && clock - begin < 660) return;
        if (name === 'hood') {
          prepareHood();
          usePullSheet = !!playSheet;
        }
        landed = false;
        kind = name;
        begin = clock;
        blinkAt = -500;
        duration =
          {
            idle: Infinity,
            blink: 225,
            change: 1730,
            wave: rnd(1660, 1790),
            bow: 960,
            special: [1810, 2210, 2140, 2030, 2220][i],
            hood: 1600,
            heart: 1210,
            jump: 835,
            fish: Infinity,
            feed: Infinity,
            carry: Infinity,
            land: 380,
          }[kind] || 800;
        nextBlink = clock + (Number.isFinite(duration) ? duration : 0) + rnd(780, 2600);
        if (name !== 'carry') nextMove = clock + (Number.isFinite(duration) ? duration : 0) + rnd(3800, 6800);
        if (name === 'idle') nextMove = clock + rnd(7100, 12800);
        node.dataset.motion = name;
        node.dataset.manual = String(manual);
      }
      obj.start = start;
      node.addEventListener(
        'pointerenter',
        (e) => {
          if (e.pointerType === 'mouse') hover = true;
        },
        { signal },
      );
      node.addEventListener('pointerleave', () => (hover = false), { signal });
      window.addEventListener(
        'resize',
        () => {
          face = sign();
          if (isWater(kind)) start('idle');
        },
        { signal },
      );
      const pause = () => {
        cancelAnimationFrame(obj.raf);
        prev = performance.now();
        if (!document.hidden) obj.raf = requestAnimationFrame(tick);
      };
      document.addEventListener('visibilitychange', pause, { signal });
      function tick(t) {
        if (signal.aborted || !node.isConnected || document.hidden) return;
        obj.raf = requestAnimationFrame(tick);
        const dt = t - prev;
        if (dt < 14.5) return;
        prev = t;
        if (
          document.hidden ||
          document.body.classList.contains('ly-opening') ||
          dialogOpen
        )
          return;
        const reduced = motionPref.matches;
        if (drag && !skipClick) return;
        clock += Math.min(dt, 48);
        if (clock >= hi) {
          hi = Infinity;
          if (!reduced) start('wave');
        }
        if (clock - begin >= duration) {
          const was = kind;
          if (was === 'change') stopSpell();
          start('idle');
          if (was === 'change' && afterSpell) {
            let job = afterSpell;
            afterSpell = null;
            obj.change(...job);
          } else if (was === 'change' && !reduced) {
            start('special', true);
          } else if (was === 'jump' && afterJump) {
            let job = afterJump;
            afterJump = null;
            start(...job);
          }
        }
        if (kind === 'idle' && !reduced) {
          if (clock >= nextBlink) {
            blinkAt = clock;
            nextBlink = clock + (Math.random() < 0.12 ? 310 : rnd(2040, 5060));
          }
          if (clock > nextMove && !hover && !drag && fly.hidden) {
            const options = ['wave', 'blink', 'heart', 'bow', 'special'].filter((k) => k !== lastAuto);
            lastAuto = options[Math.floor(Math.random() * options.length)];
            start(lastAuto);
          }
        }
        const elapsed = clock - begin,
          u = clip(elapsed / duration, 0, 1);
        let frame = 0,
          dir = face,
          up = 0,
          angle = 0,
          shift = 0,
          ground = 1;
        const arc = Math.sin(Math.PI * u),
          breath = Math.sin(phase + clock * 0.00195);
        let closed = kind === 'blink' || (kind === 'idle' && !reduced && clock - blinkAt < 119);
        if (kind === 'idle') {
          const strength = between(clock - restAt, 0, 270);
          angle = 0.47 * breath * strength;
          up = 0.0028 * (1 + breath) * strength;
          shift = 0.0025 * Math.sin(clock * 0.0014) * strength;
        }
        let waveTime = null, handMotion = 0;
        if (kind === 'wave') {
          const lift = between(u, 0.02, 0.265) * (1 - between(u, 0.737, 0.99));
          if (u > 0.012 && u < 0.986) waveTime = u;
          closed = u > 0.081 && u < 0.145;
          angle = face * (-0.89 * lift + 0.17 * lift * Math.sin(u * TAU * 3.8));
          up = 0.0022 * lift;
          shift = 0;
        }
        sway = 0;
        if (kind === 'bow' || kind === 'hood' || (kind === 'special' && (i === 4 || reduced)) || (kind === 'heart' && reduced)) {
          const hold = between(u, 0, 0.235) * (1 - between(u, 0.75, 0.998));
          frame = u < 0.107 || u > 0.889 ? 0 : kind === 'bow' ? 5 : kind === 'heart' ? 6 : 4;
          angle = face * hold * (kind === 'bow' ? -0.7 : 1.35 * Math.sin(u * TAU));
          up = kind === 'bow' ? -0.007 * hold : 0.011 * hold - 0.006 * Math.sin(u * 3 * Math.PI) * arc;
          closed = kind === 'bow' && ((u < 0.13 && u > 0.035) || (u > 0.89 && u < 0.946));
        }
        if (kind === 'hood' && i === 4 && usePullSheet && !reduced) {
          const t = Math.min(elapsed, duration - elapsed);
          frame = t < 70 ? 0 : t < 133 ? 28 : t < 200 ? 36 : t < 288 ? 37 : t < 392 ? 38 : 39;
        }
        if (kind === 'special' && i === 4 && turnSheet) {
          if (reduced) {
            frame = 22;
            up = angle = shift = 0;
          } else {
            const n = turnSteps.find((k) => elapsed < k[0])?.[1] || 0;
            frame = Math.abs(n);
            dir = n < 0 ? -face : face;
            const pulse = (t, d) => Math.sin(Math.PI * clip((elapsed - t) / d, 0, 1)) ** 2;
            const lift = pulse(95, 755),
              pivot = between(elapsed, 0, 870);
            up = 0.018 * lift - 0.006 * pulse(0, 145) - 0.006 * pulse(775, 190);
            angle = face * 1.3 * Math.sin(TAU * pivot);
            shift = face * 0.009 * Math.sin(TAU * pivot);
            ground = 1 - 0.095 * lift;
            // Shift weight twice after the turn, keeping both feet planted.
            sway = 0.98 * (
              between(elapsed, 946, 1220) - between(elapsed, 1220, 1480) -
              between(elapsed, 1480, 1742) + between(elapsed, 1742, 2014)
            );
          }
        }
        if (kind === 'jump') {
          if (u < 0.18) {
            up = -0.012 * Math.sin((u / 0.18) * Math.PI);
            closed = u > 0.067;
            angle = -1.4 * face * Math.sin((u / 0.18) * Math.PI);
          } else if (u < 0.766) {
            let v = (u - 0.18) / 0.586;
            frame = 7;
            up = 4 * v * (1 - v) * 0.239;
            angle = face * Math.sin(TAU * v) * 2.45;
            ground = 1 - up * 2.44;
          } else {
            const v = (u - 0.766) / 0.234;
            closed = v < 0.27;
            up = -0.013 * Math.sin(v * TAU) * (1 - v);
            angle = 0.78 * face * Math.sin(Math.PI * v);
          }
        }
        if (kind === 'carry') {
          frame = 7;
          angle = Math.sin(clock * 0.0065) * 3.25;
          up = 0.072;
          ground = 0.55;
        }
        if (kind === 'land') {
          closed = u < 0.33;
          up = -0.014 * Math.sin(TAU * u) * (1 - u);
        }
        if (kind === 'carry') {
          const box = node.getBoundingClientRect();
          if (Math.abs(box.x + box.width / 2 - innerWidth * 0.5) > 14) face = sign();
          dir = face;
        }
        const heading = face * turnBase[i] > 0 ? 'right' : 'left';
        if (node.dataset.facing !== heading) node.dataset.facing = heading;
        if (pondFx) {
          if (i !== 4 && !sheetsReady) {
            begin = clock;
            if (unavailable) {
              start('idle');
              say('动作加载失败，请刷新。');
            }
            return;
          }
          const hand =
            i === 4
              ? hoodWater(pen, img, pondFx, kind, elapsed, face)
              : waterPose(pen, pondFx, i, kind, elapsed, face * turnBase[i]);
          const label = ['bend', 'sit', 'cup', 'throw', 'stand', 'pull', 'kneel', 'reach'][hand.pose];
          if (node.dataset.pose !== label) node.dataset.pose = label;
          if (pondFx.paint(elapsed, hand)) start('idle');
        }
        if (kind === 'change' && spell) {
          let t = u;
          node.dataset.progress = t.toFixed(2);
          if (!spell.swapped && t >= 0.466) {
            setSkin(spell.n, spell.image);
            spell.swapped = true;
          }
          dir = face;
          const bright = between(t, 0.34, 0.463) * (1 - between(t, 0.48, 0.608));
          const hover = between(t, 0.05, 0.425) * (1 - between(t, 0.585, 0.94));
          const twirl = between(t, 0.14, 0.4) * (1 - between(t, 0.53, 0.87));
          const lift = 0.118;
          up = lift * hover + 0.008 * Math.sin(Math.PI * t);
          angle = face * 4.3 * Math.sin(t * TAU) * twirl;
          ground = 1 - hover * 0.52;
          closed = t > 0.11 && t < 0.46;
          frame = t >= 0.48 && t < 0.84 ? 6 : 0;
          cvs.style.filter =
            bright > 0.01
              ? 'brightness(' +
                (1 + bright * 0.66) +
                ') saturate(' +
                (1 - 0.28 * bright) +
                ') drop-shadow(0 0 ' +
                modelHeight * 0.045 * bright +
                'px #ffecac)'
              : '';
          spell.show.render(t);
        }

        if (!reduced && ['special', 'heart', 'hood', 'jump'].includes(kind)) {
          const peak = (a, b, c) => between(u, a, b) * (1 - between(u, b, c));
          const hold = (a, b, c, d) => between(u, a, b) * (1 - between(u, c, d));
          if (kind === 'special' && i !== 4) {
            const ready = peak(0, 0.092, 0.232),
              settle = peak(0.73, 0.879, 1);
            const e = Math.min(u, 1 - u);
            closed = (u > 0.038 && u < 0.102) || (u > 0.888 && u < 0.953);
            frame = e < 0.139 ? 0 : 4;
            if (i === 0) {
              frame = e < 0.185 ? 0 : 4;
              if (frame === 0 && e > 0.018) waveTime = 0.24 * between(e, 0.018, 0.19);
              const tip = peak(0.14, 0.264, 0.44),
                holdHat = hold(0.11, 0.27, 0.688, 0.96),
                nod = peak(0.43, 0.506, 0.652);
              shift = face * (0.009 * ready - 0.013 * holdHat + 0.009 * tip);
              angle = face * (1.4 * ready - 2.55 * holdHat + 1.55 * tip + 1.7 * nod + 0.58 * settle);
              up = -0.008 * ready + 0.008 * tip - 0.008 * nod - 0.005 * settle;
            } else if (i === 1) {
              const smell = hold(0.182, 0.442, 0.562, 0.795);
              angle = face * (0.72 * ready - 1.82 * smell + 0.75 * settle);
              up =
                -0.006 * ready + 0.008 * peak(0.15, 0.279, 0.422) - 0.012 * smell + 0.005 * peak(0.57, 0.72, 0.868);
              shift = face * (0.009 * ready - 0.011 * smell);
              handMotion = smell;
              if (smell > 0.9 && u < 0.536) closed = true;
            } else if (i === 2) {
              const skirt = hold(0.055, 0.288, 0.702, 0.94);
              const bend = hold(0.26, 0.48, 0.537, 0.81);
              frame = e < 0.114 ? 0 : bend > 0.76 ? 5 : 4;
              shift = face * (0.012 * skirt - 0.018 * bend);
              up = 0.008 * peak(0.077, 0.22, 0.36) - 0.029 * bend - 0.004 * settle;
              angle = face * (-1.52 * skirt + 4.2 * bend + 0.52 * settle);
            } else {
              const beat = hold(0.06, 0.26, 0.7, 0.96);
              const step = Math.sin((u - 0.18) * TAU * 1.56);
              const send = peak(0.481, 0.64, 0.81);
              handMotion = send - 0.36 * peak(0.24, 0.374, 0.513);
              shift = face * beat * (0.015 * step - 0.014 * send);
              angle = face * (beat * 2.64 * step - 1.85 * send + ready);
              up =
                0.009 * beat * (0.5 + 0.5 * Math.cos(4.52 * TAU * u)) -
                0.008 * ready +
                0.012 * send -
                0.006 * settle;
            }
          }
          if (kind === 'heart') {
            const hug = hold(0.075, 0.31, 0.664, 0.938);
            angle = face * (2.6 * hug - 0.72 * peak(0, 0.09, 0.2) - 0.49 * peak(0.84, 0.926, 1));
            up =
              -0.011 * peak(0.01, 0.116, 0.26) + 0.016 * peak(0.153, 0.333, 0.5) + 0.007 * peak(0.45, 0.58, 0.81);
            const e = Math.min(u, 1 - u);
            frame = e < 0.13 ? 0 : e < 0.223 ? 5 : 6;
            if (i === 4 && playSheet) frame = e < 0.04 ? 0 : e < 0.093 ? 28 : e < 0.144 ? 29 : e < 0.226 ? 30 : 31;
          }
          if (kind === 'hood' && usePullSheet) {
            const peek = peak(0.39, 0.535, 0.694);
            if (peek > 0.55) frame = 38;
            angle = face * (peak(0.11, 0.29, 0.5) * 1.5 - peek * 3.9 + peak(0.695, 0.8, 0.966) * 1.1);
            shift = -0.014 * face * peek;
            up = 0.014 * peak(0.08, 0.215, 0.33) - 0.019 * hold(0.226, 0.335, 0.67, 0.82) + 0.026 * peek;
          }
          if (kind === 'jump') {
            if (i === 4 && playSheet)
              frame =
                u < 0.03
                  ? 0
                  : u < 0.088
                    ? 32
                    : u < 0.18
                      ? 33
                      : u < 0.347
                        ? 34
                        : u < 0.61
                          ? 35
                          : u < 0.766
                            ? 34
                            : u < 0.82
                              ? 33
                              : u < 0.919
                                ? 32
                                : 0;
          }
          if (kind === 'special' && i === 4 && frame === 22) {
            angle = face * (0.82 * sway);
            up = 0.002 * Math.abs(sway);
          }
        }
        flourish(u, reduced, dir, up);
        if (reduced) {
          angle = 0;
          up = 0;
          shift = 0;
        }
        if (!pondFx) draw(frame, closed, dir, waveTime, handMotion);
        cvs.style.transform =
          'translate3d(' +
          (-50 + shift * 100).toFixed(2) +
          '%,' +
          (-up * modelHeight).toFixed(2) +
          'px,0) rotate(' +
          angle.toFixed(2) +
          'deg)';
        rootShadow.style.transform = 'translateX(-50%) scale(' + ground + ')';
        rootShadow.style.opacity = 0.55 * ground;
      }
      start('idle');
      hi = motionPref.matches ? Infinity : 530;
      if (obj.early) obj.change(...obj.early);
      else if (obj.pending) start(obj.pending, true);
      draw(0, false, face);
      obj.raf = requestAnimationFrame(tick);
    });
  }

  function position(x, y) {
    const w = pet.offsetWidth,
      h = pet.offsetHeight;
    x = Math.min(innerWidth - w - 5, Math.max(5, x));
    y = Math.min(innerHeight - h - 6, Math.max(6, y));
    Object.assign(pet.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto' });
    pet.classList.toggle('no-room', y + h + 38 > innerHeight);
    pet.classList.toggle('lefty', x + w / 2 < innerWidth / 2);
    pet.classList.toggle('low', y < 210);
  }
  pet.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.mini-model')) return;
    const b = pet.getBoundingClientRect();
    drag = [e.clientX, e.clientY, b.x, b.y];
    skipClick = false;
    e.target.closest('button').setPointerCapture(e.pointerId);
  });
  pet.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag[0],
      dy = e.clientY - drag[1];
    if (Math.abs(dx) + Math.abs(dy) > 6) {
      if (!skipClick) requestPose('carry');
      skipClick = true;
      automatic = false;
      pet.classList.remove('by-heading');
      closeFly();
      position(drag[2] + dx, drag[3] + dy);
      const b = pet.getBoundingClientRect();
      if (performance.now() - trailAt > 162 && !motionPref.matches) {
        water()?.waveAt(b.x + b.width * 0.5, b.bottom, 0.34);
        trailAt = performance.now();
      }
    }
  });
  for (const t of ['pointerup', 'pointercancel'])
    pet.addEventListener(t, () => {
      if (drag && skipClick) {
        requestPose('land');
        const b = pet.getBoundingClientRect();
        water()?.waveAt(b.x + b.width / 2, b.bottom, 1.2);
        setTimeout(() => {
          if (!drag) skipClick = false;
        }, 60);
      }
      drag = null;
    });
  document.addEventListener('click', (e) => {
    if (e.target.closest('#friend a')) closeFly();
    const b = e.target.closest('.lyx [data-do]');
    if (!b) return;
    const [a, v] = b.dataset.do.split('-'),
      i = Number(v);
    if (a === 'look') changeLook(i);
    if (a === 'collection') {
      openBook();
      return;
    }
    if (a === 'reel' && still) {
      still.lift();
      return;
    }
    if (a === 'reel') {
      puppet?.reel?.();
      return;
    }
    if (a === 'pond' && v === 'fish') reelFocus = e.detail === 0;
    if (a === 'pond') {
      pondAction(v);
      return;
    }
    if (a === 'buddy') {
      if (skipClick) {
        skipClick = false;
        return;
      }
      if (pet.dataset.play === 'fish' && document.querySelector('.lift-line:not([hidden])') && puppet?.reel?.())
        return;
      if (!fly.hidden) {
        closeFly(true);
        return;
      }
      showFly('main', b, e.detail === 0);
      const k = touchKind(b, e);
      requestPose(k);
    }
    if (a === 'dismiss') closeFly(true);
    if (a === 'orbit') showFly('main', null, b.matches(':focus-visible'));
    if (a === 'hide') {
      closeFly();
      releaseMotion();
      storeActive(false);
      pet.hidden = true;
      refreshLook();
      launcher.focus({ preventScroll: true });
      launcher.classList.add('bring-back');
      clearTimeout(restoreTimer);
      restoreTimer = setTimeout(() => launcher.classList.remove('bring-back'), 2800);
    }
    if (a === 'closet' || a === 'map') showFly(a, null, b.matches(':focus-visible'));
  });
  function render(name) {
    if (name === 'home') q('#dock')?.append(launcher, shortcut);
    if (route === name) { homeSpot(); return; }
    closeFly();
    still?.stop();
    if (book.open) exitBook();
    route = name;
    mini();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(bookFrame);
      still?.stop();
    } else if (book.open) paintBook(performance.now());
  });
  launcher.setAttribute('aria-controls', 'friend');
  launcher.setAttribute('aria-expanded', 'false');
  window.LyCompanion = { open: showHomeBuddy, render, shoreTap };
})();
