/* 牛牛宇宙 · 宽幅 Bento × New Swiss 旗舰主页交互引擎（60fps 星环 + 微遥测分段条 + Medusa 筛选 + ⌘K 命令面板） */
(function () {
  'use strict';

  /* ---------- 四时段光照 + 北京时间节日天象（纯表驱动） ---------- */
  var SKY_IMAGES = {
    light: '/assets/cloud-sky-a1de18b3.webp',
    night: '/assets/deep-space-0a1cd4fd.webp',
  };

  var SKY_PHASE_RULES = [
    { phase: 'dawn', start: 5, end: 8 },
    { phase: 'day', start: 9, end: 16 },
    { phase: 'dusk', start: 17, end: 19 },
  ];

  function resolveSkyPhase(hour) {
    var h = Number(hour);
    if (!Number.isFinite(h)) return 'day';
    h = ((Math.floor(h) % 24) + 24) % 24;
    for (var i = 0; i < SKY_PHASE_RULES.length; i++) {
      if (h >= SKY_PHASE_RULES[i].start && h <= SKY_PHASE_RULES[i].end) {
        return SKY_PHASE_RULES[i].phase;
      }
    }
    return 'night';
  }

  var THEME_MODE_RESOLVERS = {
    auto: function (date) { return resolveSkyPhase(date.getHours()); },
    light: function () { return 'day'; },
    dark: function () { return 'night'; },
    system: function (_date, systemDark) { return systemDark ? 'night' : 'day'; },
  };

  function resolveThemeState(mode, date, systemDark) {
    var normalized = Object.prototype.hasOwnProperty.call(THEME_MODE_RESOLVERS, mode) ? mode : 'auto';
    var d = date instanceof Date ? date : (date != null ? new Date(date) : new Date());
    if (isNaN(d.getTime())) d = new Date();
    var skyPhase = THEME_MODE_RESOLVERS[normalized](d, !!systemDark);
    var isNight = skyPhase === 'night';
    return {
      mode: normalized,
      skyPhase: skyPhase,
      isNight: isNight,
      preloadImage: isNight ? SKY_IMAGES.night : SKY_IMAGES.light,
    };
  }

  var FESTIVAL_PRESETS = {
    default: {
      id: 'default',
      label: '',
      colors: ['#ffffff', '#ffffff', '#ffffff', '#ffe8be', '#ffe8be'],
      vx: [-0.04, 0.04],
      vy: [-0.15, -0.05],
      r: [0.7, 2.6],
      alpha: [0.28, 0.90],
      sway: 0,
      meteors: true,
      accent: '',
    },
    newyear: {
      id: 'newyear',
      label: '元旦星雨',
      colors: ['#fff6d6', '#ffd27d', '#ff9e6d', '#ffffff'],
      vx: [-0.06, 0.06],
      vy: [-0.18, -0.06],
      r: [0.9, 2.5],
      alpha: [0.35, 0.92],
      sway: 0.04,
      meteors: true,
      accent: '#f5a623',
    },
    spring: {
      id: 'spring',
      label: '新春灯火',
      colors: ['#ffcf70', '#ff8c42', '#ff5e5b', '#ffe8b6'],
      vx: [-0.05, 0.05],
      vy: [-0.26, -0.10],
      r: [1.3, 3.0],
      alpha: [0.38, 0.92],
      sway: 0.14,
      meteors: true,
      accent: '#e85d3f',
    },
    midautumn: {
      id: 'midautumn',
      label: '中秋桂月',
      colors: ['#fff4cc', '#ffd98a', '#f7c56b', '#ffffff'],
      vx: [-0.05, 0.05],
      vy: [-0.12, -0.03],
      r: [0.9, 2.4],
      alpha: [0.34, 0.88],
      sway: 0.08,
      meteors: true,
      accent: '#e0a938',
    },
    winter: {
      id: 'winter',
      label: '冬日初雪',
      colors: ['#ffffff', '#e8f4ff', '#d6ecff'],
      vx: [-0.08, 0.08],
      vy: [0.16, 0.42],
      r: [1.0, 2.8],
      alpha: [0.36, 0.90],
      sway: 0.22,
      meteors: false,
      accent: '#6db5ff',
    },
  };

  var FESTIVAL_CALENDAR = [
    { id: 'newyear', kind: 'mmdd', ranges: [['01-01', '01-03']] },
    {
      id: 'spring',
      kind: 'ymd',
      ranges: [
        ['2026-02-16', '2026-02-23'],
        ['2027-02-05', '2027-02-12'],
        ['2028-01-25', '2028-02-01'],
        ['2029-02-12', '2029-02-19'],
        ['2030-02-02', '2030-02-09'],
      ],
    },
    {
      id: 'midautumn',
      kind: 'ymd',
      ranges: [
        ['2026-09-25', '2026-09-27'],
        ['2027-09-15', '2027-09-17'],
        ['2028-10-03', '2028-10-05'],
        ['2029-09-22', '2029-09-24'],
        ['2030-09-12', '2030-09-14'],
      ],
    },
    { id: 'winter', kind: 'mmdd', ranges: [['12-21', '12-26']] },
  ];

  function resolveFestival(dateMs) {
    var ms = dateMs instanceof Date ? dateMs.getTime() : (typeof dateMs === 'number' && Number.isFinite(dateMs) ? dateMs : Date.now());
    var bjDate = new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10);
    var mmdd = bjDate.slice(5);
    for (var i = 0; i < FESTIVAL_CALENDAR.length; i++) {
      var entry = FESTIVAL_CALENDAR[i];
      var key = entry.kind === 'mmdd' ? mmdd : bjDate;
      for (var j = 0; j < entry.ranges.length; j++) {
        if (key >= entry.ranges[j][0] && key <= entry.ranges[j][1]) {
          return FESTIVAL_PRESETS[entry.id];
        }
      }
    }
    return FESTIVAL_PRESETS.default;
  }

  window.NNHomeSky = {
    resolveSkyPhase: resolveSkyPhase,
    resolveThemeState: resolveThemeState,
    resolveFestival: resolveFestival,
    FESTIVAL_PRESETS: FESTIVAL_PRESETS,
  };

  var activeFestival = resolveFestival(Date.now());
  function applyFestivalUi(preset) {
    var rootEl = document.documentElement;
    if (rootEl && rootEl.dataset) {
      if (preset && preset.id && preset.id !== 'default') {
        rootEl.dataset.festival = preset.id;
        if (preset.accent && rootEl.style && rootEl.style.setProperty) {
          rootEl.style.setProperty('--festival-accent', preset.accent);
        }
      } else {
        delete rootEl.dataset.festival;
        if (rootEl.style && rootEl.style.removeProperty) {
          rootEl.style.removeProperty('--festival-accent');
        }
      }
    }
    var chip = document.getElementById('stageFestivalChip');
    if (chip) {
      if (preset && preset.id !== 'default' && preset.label) {
        chip.textContent = preset.label;
        chip.hidden = false;
      } else {
        chip.textContent = '';
        chip.hidden = true;
      }
    }
  }
  applyFestivalUi(activeFestival);

  var stage = document.getElementById('cosmosStage');
  var bgWrap = document.getElementById('cosmosBgWrap');
  var canvas = document.getElementById('cosmosCanvas');
  var orreryWrap = document.getElementById('orreryWrap');
  var orreryNodes = document.getElementById('orreryNodes');
  var starPopover = document.getElementById('starPopover');
  var mobCosmos = document.getElementById('mobCosmos');
  var motionToggle = document.getElementById('motionToggle');
  var motionIcon = document.getElementById('motionIcon');
  var motionLabel = document.getElementById('motionLabel');

  var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var motionPaused = !!prefersReduced;
  var hoverSlowdown = false;
  var starsData = [];
  var highlightsData = null;
  var nodeEls = [];
  var orbitOffset = Number(window.history && history.state && history.state.homeOrbit) || 0;
  window.addEventListener('pagehide', function () {
    history.replaceState(Object.assign({}, history.state, {homeOrbit: orbitOffset}), '');
  });
  var lastFrameMs = performance.now();
  var popoverHideTimer = null;

  var worldFilter = 'all';
  var worldQuery = '';
  var worldMode = 'ring';   // 'ring' 星际探索（默认） | 'grid' 海报
  var lastWorldsSig = '';
  var lastClipsSig = '';
  var lastGalSig = '';
  var lastWallSig = '';
  var lastBuildersSig = '';
  var lastRosterSig = '';

  function sigOf(v) {
    try { return JSON.stringify(v); } catch (e) { return ''; }
  }

  var WORLD_ACCENT = {
    liaoliao: '#9F2B3F',
    liyuxuan: '#EA580C',
    qiaoqiao: '#E85D5A',
    huashengmi: '#C67C2B',
    xiaowei: '#DF6C94',
    bangbang: '#B52F4B',
    kevin: '#1B5BFF',
    xiaoshuang: '#1890E8',
  };

  function cosmeticClass(items,category){
    var row=(Array.isArray(items)?items:[]).find(function(x){return x.category===category && (category==='frame'?/^frame-(golden-orbit|nebula|supernova|egg|bull|dual|egg-crown|bull-crown)$/:/^nick-(egg|bull|rose|dual|gold|aurora)$/).test(x.item_id)});
    return row?' nnc-'+row.item_id:'';
  }
  function decoratedNote(n){
    var frame=cosmeticClass(n.cosmetics,'frame'),nick=cosmeticClass(n.cosmetics,'nickname');
    return (frame?'<span class="nnc-wall-avatar'+frame+'">'+esc(String(n.nick||'牛').slice(0,1))+'</span>':'')+'<span class="nnc-wall-nick'+nick+'">@'+esc(n.nick)+'</span>';
  }
  function pulseAuthor(n, bubble){
    var frame=cosmeticClass(n.cosmetics,'frame'),nick=cosmeticClass(n.cosmetics,'nickname');
    var label=esc(n.nick||'神秘水友'),first=esc(Array.from(n.nick||'牛')[0]||'牛');
    var avatar=typeof n.avatar==='string'&&n.avatar.startsWith('/api/avatar?u=')?'<img src="'+esc(n.avatar)+'" alt="" loading="lazy" decoding="async" onerror="this.remove()">':'';
    return '<span class="pulse-author">'+(frame || bubble?'<span class="nnc-wall-avatar'+frame+'">'+first+avatar+'</span>':'')+'<b class="'+nick+'">'+label+'</b></span>';
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fmtInt(n) { return (Number(n) || 0).toLocaleString('zh-CN'); }
  function fmtDur(sec, isTotal) {
    var s = Math.max(0, Math.round(Number(sec) || 0));
    if (s <= 0) return isTotal ? '0 分钟' : '未开播';
    if (s < 60) return '1 分钟';
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    if (h > 0) return m > 0 ? (h + '小时' + m + '分') : (h + '小时');
    return m + ' 分钟';
  }
  function starHref(s) { return s.is_core ? s.huya_url : ('/star/' + encodeURIComponent(s.slug)); }

  var ICO_PAUSE = '<svg class="ni-ico motion-ico" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3.5" y="2.8" width="3.2" height="10.4" rx="1"/><rect x="9.3" y="2.8" width="3.2" height="10.4" rx="1"/></svg>';
  var ICO_PLAY = '<svg class="ni-ico motion-ico" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4.5 3.1a.9.9 0 0 1 1.36-.77l7.3 4.4a.9.9 0 0 1 0 1.54l-7.3 4.4A.9.9 0 0 1 4.5 11.9V3.1z"/></svg>';
  var ICO_CLOSE = '<svg class="ni-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  var ICO_STAR = '<svg class="ni-ico" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1.6l1.95 3.95 4.36.63-3.15 3.08.74 4.34L8 11.55 4.1 13.6l.74-4.34L1.69 6.18l4.36-.63L8 1.6z"/></svg>';
  var ICO_SPARK = '<svg class="ni-ico" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1.4l1.65 4.95L14.6 8l-4.95 1.65L8 14.6l-1.65-4.95L1.4 8l4.95-1.65L8 1.4z"/></svg>';
  var ICO_CHECK = '<svg class="ni-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.2 8.4l3 3 6.6-6.8"/></svg>';
  var ICO_HEART = '<svg class="ni-ico" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 13.8S2.1 10.1 2.1 5.8a3.2 3.2 0 0 1 5.9-1.7 3.2 3.2 0 0 1 5.9 1.7c0 4.3-5.9 8-5.9 8z"/></svg>';
  var ICO_SEND = '<svg class="ni-ico" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M14.4 2.2L2.1 7.1a.6.6 0 0 0 .05 1.13l4.6 1.42 1.42 4.6a.6.6 0 0 0 1.13.05l4.9-12.3a.6.6 0 0 0-.78-.78z"/></svg>';

  function syncMotionUi() {
    if (!stage || !motionLabel || !motionIcon) return;
    stage.classList.toggle('is-paused', motionPaused);
    document.documentElement.classList.toggle('space-paused', motionPaused);
    motionIcon.innerHTML = motionPaused ? ICO_PLAY : ICO_PAUSE;
    motionLabel.textContent = motionPaused ? '恢复动效' : '暂停动效';
    if (motionToggle) motionToggle.setAttribute('aria-label', motionLabel.textContent);
  }
  if (motionToggle) {
    motionToggle.addEventListener('click', function () {
      motionPaused = !motionPaused;
      if (motionPaused) activeBubbles.forEach(function (bubble) {
        if (bubble.flash) bubble.flash.cancel();
      });
      syncMotionUi();
      ensureLoop();
    });
  }
  syncMotionUi();

  var targetPx = 0, targetPy = 0, curPx = 0, curPy = 0;
  if (stage && !prefersReduced) {
    stage.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || motionPaused) return;
      var r = stage.getBoundingClientRect();
      targetPx = ((e.clientX - r.left) / r.width - 0.5) * -16;
      targetPy = ((e.clientY - r.top) / r.height - 0.5) * -10;
    }, { passive: true });
    stage.addEventListener('pointerleave', function () { targetPx = 0; targetPy = 0; });
  }

  /* ---------- Canvas 星空 + 流星 ---------- */
  var ctx = canvas ? canvas.getContext('2d') : null;
  var cw = 0, ch = 0, dpr = 1;
  var particles = [];
  var meteors = [];
  var nextMeteorAt = performance.now() + 2200;

  function randRange(pair) {
    return pair[0] + Math.random() * (pair[1] - pair[0]);
  }

  function resizeCanvas() {
    if (!canvas || !stage) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = stage.clientWidth; ch = stage.clientHeight;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var cnt = cw < 720 ? 48 : 110;
    var preset = activeFestival || FESTIVAL_PRESETS.default;
    var palette = preset.colors && preset.colors.length ? preset.colors : FESTIVAL_PRESETS.default.colors;
    particles = [];
    for (var i = 0; i < cnt; i++) {
      particles.push({
        x: Math.random() * cw,
        y: Math.random() * ch,
        r: randRange(preset.r),
        baseA: randRange(preset.alpha),
        phase: Math.random() * Math.PI * 2,
        tw: 0.0012 + Math.random() * 0.0026,
        vx: randRange(preset.vx),
        vy: randRange(preset.vy),
        swayAmp: preset.sway ? preset.sway * (0.6 + Math.random() * 0.8) : 0,
        swayFreq: 0.0008 + Math.random() * 0.0014,
        col: palette[Math.floor(Math.random() * palette.length)],
      });
    }
    if (motionPaused) renderCanvas(performance.now(), 0);
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  function spawnMeteor(now) {
    var sx = cw * (0.2 + Math.random() * 0.72), sy = ch * (0.04 + Math.random() * 0.25);
    var ang = Math.PI * (0.68 + Math.random() * 0.14), spd = 7.5 + Math.random() * 5;
    meteors.push({ x: sx, y: sy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, len: 80 + Math.random() * 75, life: 0, maxLife: 44 + Math.random() * 22 });
    nextMeteorAt = now + 3200 + Math.random() * 4200;
  }

  function renderCanvas(now, dt) {
    if (!ctx || !cw || !ch) return;
    ctx.clearRect(0, 0, cw, ch);
    var step = dt * 0.06;
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      if (!motionPaused) {
        var driftX = p.vx + (p.swayAmp ? Math.sin(p.phase + now * p.swayFreq) * p.swayAmp : 0);
        p.x += driftX * step;
        p.y += p.vy * step;
        if (p.y < -6) { p.y = ch + 6; p.x = Math.random() * cw; }
        else if (p.y > ch + 6) { p.y = -6; p.x = Math.random() * cw; }
        if (p.x < -6) p.x = cw + 6;
        else if (p.x > cw + 6) p.x = -6;
      }
      var a = p.baseA * (0.55 + 0.45 * Math.sin(p.phase + now * p.tw));
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.col;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    var allowMeteors = !activeFestival || activeFestival.meteors !== false;
    if (!motionPaused && allowMeteors && now >= nextMeteorAt && meteors.length < 2) spawnMeteor(now);
    for (var m = meteors.length - 1; m >= 0; m--) {
      var mt = meteors[m];
      if (!motionPaused) {
        var frames = dt * 0.06;
        mt.x += mt.vx * frames; mt.y += mt.vy * frames; mt.life += frames;
      }
      var prog = mt.life / mt.maxLife;
      if (prog >= 1) { meteors.splice(m, 1); continue; }
      var al = Math.sin(prog * Math.PI) * 0.86;
      var mag = Math.hypot(mt.vx, mt.vy) || 1;
      var tx = mt.x - (mt.vx / mag) * mt.len, ty = mt.y - (mt.vy / mag) * mt.len;
      var mg = ctx.createLinearGradient(mt.x, mt.y, tx, ty);
      mg.addColorStop(0, 'rgba(255,253,242,' + al.toFixed(3) + ')');
      mg.addColorStop(1, 'rgba(255,214,152,0)');
      ctx.strokeStyle = mg; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(mt.x, mt.y); ctx.lineTo(tx, ty); ctx.stroke();
    }
  }

  /* ---------- GPU 椭圆公转星环 ---------- */
  var TIERS = {
    1: { rx: 0.205, ry: 0.197, speed: 0.00018 },
    2: { rx: 0.318, ry: 0.300, speed: -0.00012 },
    3: { rx: 0.420, ry: 0.393, speed: 0.00009 },
  };
  var ow = 1000, oh = 520;
  var orrerySvg = orreryWrap ? orreryWrap.querySelector('.orrery-svg') : null;
  function isMobView() { return window.innerWidth <= 860; }
  // Project concentric circles into the same tilted plane as the SVG (1000 × 580).
  var mobileRadii = [0.37, 0.67, 0.85, 1];
  var orbitX = 0.405, orbitSlope = -0.225, orbitY = 0.365;
  if (orrerySvg) {
    var tracks = document.createElementNS(orrerySvg.namespaceURI, 'g');
    tracks.setAttribute('class', 'mobile-tracks');
    tracks.setAttribute('transform', 'matrix(' + [1000 * orbitX, 580 * orbitSlope, 0, 580 * orbitY, 500, 290].join(' ') + ')');
    mobileRadii.forEach(function (radius, index) {
      var track = document.createElementNS(orrerySvg.namespaceURI, 'circle');
      track.setAttribute('r', radius);
      track.setAttribute('class', 'orbit-track');
      track.setAttribute('data-tier', index + 1);
      track.setAttribute('vector-effect', 'non-scaling-stroke');
      tracks.appendChild(track);
    });
    orrerySvg.appendChild(tracks);
  }

  function setMobilePath(item) {
    // Two central stars, three satellites and five interleaved across the outer lanes.
    var outer = !item.isCore && item.slot >= 3;
    var index = outer ? item.slot - 3 : item.slot;
    item.mobileTier = item.isCore ? 1 : outer ? 4 - index % 2 : 2;
    item.phase = (item.isCore ? 1.2 : outer ? 0.75 : 1.5) +
      index * Math.PI * 2 / (item.isCore ? 2 : outer ? 5 : 3);
    item.speed = Math.PI * 2 / (item.isCore ? 30000 : outer ? 60000 : 40000);
  }

  function positionMobileNodes() {
    var coreHx = Math.min(56, Math.max(47, ow * 0.156));
    var satHx = Math.min(40, Math.max(36.5, ow * 0.114));
    for (var i = 0; i < nodeEls.length; i++) {
      var item = nodeEls[i];
      var angle = item.phase + orbitOffset * item.speed;
      var radius = mobileRadii[item.mobileTier - 1];
      var x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
      item.px = ow * (0.5 + orbitX * x);
      item.py = oh * (0.5 + orbitSlope * x + orbitY * y);
      item.hx = item.isCore ? coreHx : satHx;
      item.top = item.isCore ? 51 : 39;
      item.bot = item.isCore ? 47 : 38;
      item.el.style.setProperty('--orbit-scale', (1 + y * 0.12).toFixed(2));
      item.el.style.setProperty('--orbit-z', String(Math.round((item.isCore ? 12 : 4) + (y + 1) * 3)));
    }
    // Separate approaching labels using anisotropic rounded boxes before painting,
    // including close passes where several planets line up at once.
    for (var pass = 0; pass < 16; pass++) {
      var moved = false;
      for (var j = 0; j < nodeEls.length; j++) {
        var a = nodeEls[j];
        for (var k = j + 1; k < nodeEls.length; k++) {
          var b = nodeEls[k], dx = b.px - a.px, dy = b.py - a.py;
          var gx = a.hx + b.hx;
          var gy = dy >= 0 ? (a.bot + b.top) : (b.bot + a.top);
          if (Math.abs(dx) >= gx || Math.abs(dy) >= gy) continue;
          var nx = dx / gx, ny = dy / gy;
          var nx2 = nx * nx, ny2 = ny * ny;
          var d = Math.pow(nx2 * nx2 * nx2 + ny2 * ny2 * ny2, 1 / 6);
          if (d >= 0.999 || !d) continue;
          var push = (1 / d - 1) / 2;
          a.px -= dx * push; b.px += dx * push;
          a.py -= dy * push; b.py += dy * push;
          moved = true;
        }
        var padX = Math.min(a.hx, ow * 0.156);
        a.px = Math.max(padX, Math.min(ow - padX, a.px));
        a.py = Math.max(a.top, Math.min(oh - a.bot, a.py));
      }
      if (!moved) break;
    }
  }
  var heldPointer = null;
  if (orreryNodes) {
    orreryNodes.addEventListener('pointerdown', function (ev) {
      if (isMobView() && ev.isPrimary && ev.target.closest('.star-node')) heldPointer = ev.pointerId;
    });
    function releasePlanet(ev) {
      if (ev.pointerId === heldPointer) heldPointer = null;
    }
    window.addEventListener('pointerup', releasePlanet, true);
    window.addEventListener('pointercancel', releasePlanet, true);
    window.addEventListener('blur', function () { heldPointer = null; });
  }
  var titleRight = 0, titleBottom = 0;
  function measureOrrery() {
    if (!orreryWrap) return;
    if (activeBubbles) activeBubbles.forEach(function (ab) { ab.el.remove(); });
    ow = orreryWrap.clientWidth || 1000; oh = orreryWrap.clientHeight || 520;
    var title = (stage.querySelector('.stage-corner-left') || stage).getBoundingClientRect();
    var wrap = orreryWrap.getBoundingClientRect();
    titleRight = title.right - wrap.left + 72;
    titleBottom = title.bottom - wrap.top + 56;
    if (orrerySvg) {
      orrerySvg.setAttribute('preserveAspectRatio', isMobView() ? 'none' : 'xMidYMid meet');
    }
    if (nodeEls.length) positionNodes(0);
  }
  measureOrrery();
  window.addEventListener('resize', measureOrrery);
  window.addEventListener('load', measureOrrery);

  function positionNodes(dt) {
    if (!nodeEls.length) return;
    var mob = isMobView();
    if (!motionPaused && !hoverSlowdown && (!mob || heldPointer === null)) orbitOffset += dt;
    if (mob) positionMobileNodes();
    var corePhase = orbitOffset * 0.00024;
    for (var i = 0; i < nodeEls.length; i++) {
      var item = nodeEls[i], x, y;
      if (mob) {
        x = item.px;
        y = item.py;
      } else {
        if (!item.isCore) item.tier = ow < 1160 ? 3 : 3 - item.slot % 2;
        var a = item.baseAngle + (item.isCore ? corePhase : orbitOffset * TIERS[3].speed);
        x = ow * (0.5 + Math.cos(a) * (item.isCore ? 0.094 : TIERS[item.tier].rx));
        y = oh * (0.5 + Math.sin(a) * (item.isCore ? 0.128 : TIERS[item.tier].ry));
        // Bend the upper-left arc around the title without snapping at its edge.
        if (!item.isCore && x < titleRight + 40 && y < titleBottom) {
          var blend = Math.min(1, (titleRight + 40 - x) / 40);
          if (ow < 970) x -= Math.min(44, (titleBottom - y) * 0.5) * blend;
          y += (titleBottom - y) * blend;
        }
      }
      item.px = x; item.py = y;
      var transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) translate(-50%,-50%)';
      if (item.transform !== transform) {
        item.el.style.transform = transform;
        item.transform = transform;
      }
    }
    if (activeBubbles) activeBubbles.forEach(function (bubble) {
      if (!bubble.el.parentNode) return;
      if (mob) {
        followMobileBubble(bubble);
        return;
      }
      if (nodeEls.some(function (n) {
        return n.px > bubble.x - 56 && n.px < bubble.x + bubble.width + 56 &&
          n.py > bubble.y - 74 && n.py < bubble.y + 78;
      })) bubble.el.remove();
    });
    /* 有焦点时每帧重算景深：星体在公转，离焦程度会随之变化 */
    if (focusSlug) applyDepth();
  }

  function highlightOrbit(tier) {
    document.querySelectorAll('.orbit-track').forEach(function (el) {
      el.classList.toggle('is-hot', Number(el.getAttribute('data-tier')) === Number(tier));
    });
  }

  /* ---------- 景深（Focus Pull） ----------
     每个星体到焦点的屏幕距离 d 决定三层变化：缩放、压暗、轻微模糊。
     全部由 CSS 变量驱动，transform/opacity 仍是合成层属性，不新增每帧 JS 计算。
     blur 只给离焦的少数星体用，且是静态值（不是逐帧插值），避免滤镜重绘。 */
  var focusSlug = '';
  var FOCUS_SPAN = 0.36;   // 归一化距离（占舞台宽）达到此值时完全离焦
  var BLUR_MAX = 2;        // 同时最多给几个星体加模糊滤镜（filter 在合成层上代价高）
  function setFocusSlug(slug) {
    if (focusSlug === slug) return;
    focusSlug = slug;
    if (orreryWrap) orreryWrap.classList.toggle('has-focus', !!slug);
    applyDepth();
  }
  function applyDepth() {
    if (!nodeEls.length) return;
    var span = Math.max(ow, 1) * FOCUS_SPAN;
    var focus = null;
    if (focusSlug) {
      for (var j = 0; j < nodeEls.length; j++) if (nodeEls[j].star.slug === focusSlug) { focus = nodeEls[j]; break; }
    }
    var ranked = [];
    for (var i = 0; i < nodeEls.length; i++) {
      var it = nodeEls[i], u;
      if (!focus || it === focus) u = 0;
      else {
        var dx = (it.px - focus.px) / span, dy = (it.py - focus.py) / span;
        u = Math.min(1, Math.sqrt(dx * dx + dy * dy));
      }
      var e = u * u * (3 - 2 * u);              // smoothstep
      it.depth = e;
      /* 焦点星放大到 1.18，其余按距离退到 0.82 */
      var sc = focus ? (it === focus ? 1.18 : 1 - 0.18 * e) : 1;
      it.el.style.setProperty('--fd-scale', sc.toFixed(3));
      it.el.style.setProperty('--fd-dim', (0.55 * e).toFixed(3));
      it.el.classList.toggle('is-focus', !!focus && it === focus);
      if (focus && it !== focus && e > 0.5) ranked.push({ it: it, e: e });
    }
    /* 无焦点时 ranked 为空，之前带模糊的星体不会经过下面的循环，必须先清掉 */
    for (var c = 0; c < nodeEls.length; c++) {
      if (nodeEls[c].blurred) { nodeEls[c].blurred = false; nodeEls[c].el.classList.remove('is-blur'); }
    }
    /* 只给离焦最远的 BLUR_MAX 个星体加模糊，其余只用缩放+压暗表达景深。
       filter: blur 会让该合成层逐帧重绘，10 个星体全挂会明显掉帧。 */
    ranked.sort(function (a, b) { return b.e - a.e; });
    for (var r = 0; r < ranked.length; r++) {
      var q = ranked[r], on = r < BLUR_MAX;
      if (on) {
        q.it.blurred = true; q.it.el.classList.add('is-blur');
        q.it.el.style.setProperty('--fd-blur', ((q.e - 0.5) * 4).toFixed(2) + 'px');
      }
    }
  }

  function showStarPopover(item) {
    if (!starPopover || !orreryWrap) return;
    if (popoverHideTimer) { clearTimeout(popoverHideTimer); popoverHideTimer = null; }
    var s = item.star;
    hoverSlowdown = true;
    highlightOrbit(isMobView() ? item.mobileTier : item.tier);
    if (!motionPaused && !isMobView()) {
      orreryWrap.style.setProperty('--pan-x', (0.5 - item.px / ow) * 32 + 'px');
      orreryWrap.style.setProperty('--pan-y', (0.5 - item.py / oh) * 22 + 'px');
    }
    setFocusSlug(s.slug);
    nodeEls.forEach(function (n) { n.el.classList.toggle('is-active', n.star.slug === s.slug); });

    var liveOn = s.live && s.live.live_status === 'ON';
    var isHomeStar = !!(currentHomeStarSlug && s.slug === currentHomeStarSlug);
    var ctaText = s.is_core ? '直达虎牙现场<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg>' : '进入专属主页<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg>';
    var ctaAttr = s.is_core ? ' target="_blank" rel="noopener noreferrer"' : '';
    var subText = (s.role || '') + (s.category ? ' · ' + s.category : '') + (s.badge_name ? ' · 粉丝牌 ' + s.badge_name : '');

    starPopover.innerHTML =
      '<div class="sc-core">' +
        '<div class="sc-top">' +
          '<img src="' + esc(s.avatar_proxy) + '" alt="' + esc(s.name) + '">' +
          '<div style="flex:1;min-width:0">' +
            '<div class="sc-name">' + esc(s.name.replace(/【牛牛】/g, '')) + (liveOn ? '<span class="badge badge-ok"><span class="dot"></span>LIVE</span>' : '') + (isHomeStar ? '<span class="badge badge-accent">' + ICO_STAR + '我的主星</span>' : '') + '</div>' +
            '<div class="sc-role">虎牙房间 ' + esc(s.room_id) + '</div>' +
          '</div>' +
          (isMobView() ? '<button type="button" class="btn btn-outline" id="scMobClose" style="padding:3px 8px;font-size:12px" aria-label="关闭">' + ICO_CLOSE + '</button>' : '') +
        '</div>' +
        '<div class="sc-tag">' + esc(subText) + '</div>' +
        '<div class="sc-metrics">' +
          '<div><div class="sc-mk">今日直播时长</div><div class="sc-mv">' + fmtDur(s.live ? s.live.live_seconds : 0) + '</div></div>' +
          '<div><div class="sc-mk">今日弹幕</div><div class="sc-mv">' + fmtInt(s.live ? s.live.chats : 0) + '</div></div>' +
        '</div>' +
        '<div class="sc-acts">' +
          '<a class="btn btn-cta" href="' + esc(starHref(s)) + '"' + ctaAttr + '>' + ctaText + '</a>' +
          '<a class="btn btn-outline" href="/live-wall?rooms=' + encodeURIComponent(s.room_id) + '&amp;layout=1">同屏</a>' +
          '<a class="btn btn-outline" href="/data#/room/' + encodeURIComponent(s.room_id) + '">数据</a>' +
        '</div>' +
      '</div>';

    if (!item.isCore) {
      starPopover.querySelector('.btn-cta').addEventListener('click', function (e) {
        if (e.button || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.defaultPrevented) return;
        e.preventDefault();
        zoomInto(item, this.href);
      });
    }
    starPopover.hidden = false;
    var popW = starPopover.offsetWidth || 296, popH = starPopover.offsetHeight || 200;
    var left, top;
    if (isMobView()) {
      starPopover.style.transform = '';
      var covered = item.el.getBoundingClientRect().bottom - starPopover.getBoundingClientRect().top + 16;
      if (covered > 0) window.scrollBy({ top: covered, behavior: motionPaused ? 'instant' : 'smooth' });
      var cBtn = document.getElementById('scMobClose');
      if (cBtn) cBtn.onclick = function (e) { e.preventDefault(); e.stopPropagation(); hidePopoverNow(); };
    } else {
      left = 8;
      top = item.py - popH * 0.45;
      var best = Infinity;
      [item.px + 55, item.px - popW - 55].forEach(function (x) {
        if (x < 8 || x + popW > ow - 8) return;
        [0.5, 0.2, 0.8].forEach(function (ratio) {
          var y = Math.max(8, Math.min(oh - popH - 8, item.py - popH * ratio));
          var score = nodeEls.filter(function (n) {
            return n !== item && n.px > x - 50 && n.px < x + popW + 50 &&
              n.py > y - 54 && n.py < y + popH + 54;
          }).length;
          if (score < best) { best = score; left = x; top = y; }
        });
      });
      left = Math.max(8, Math.min(ow - popW - 8, left));
      top = Math.max(8, Math.min(oh - popH - 8, top));
      starPopover.style.transform = 'translate3d(' + Math.round(left) + 'px,' + Math.round(top) + 'px,0)';
    }
  }

  function hidePopoverNow() {
    if (popoverHideTimer) { clearTimeout(popoverHideTimer); popoverHideTimer = null; }
    if (starPopover) starPopover.hidden = true;
    hoverSlowdown = false;
    highlightOrbit(-1);
    setFocusSlug('');
    nodeEls.forEach(function (n) { n.el.classList.remove('is-active'); });
  }

  function scheduleHidePopover() {
    if (isMobView()) return;
    if (popoverHideTimer) clearTimeout(popoverHideTimer);
    popoverHideTimer = setTimeout(hidePopoverNow, 220);
  }
  document.addEventListener('click', function (e) {
    if (!starPopover || starPopover.hidden) return;
    if (!starPopover.contains(e.target) && !e.target.closest('.star-node')) hidePopoverNow();
  });
  if (starPopover) {
    starPopover.addEventListener('pointerenter', function () {
      if (popoverHideTimer) { clearTimeout(popoverHideTimer); popoverHideTimer = null; }
      hoverSlowdown = true;
    });
    starPopover.addEventListener('pointerleave', scheduleHidePopover);
  }

  /* ---------- 景深转场（Zoom Into） ----------
     独立 ghost 元素承载放大动画：星体自身的 transform 每帧被 positionNodes 改写，
     直接在它上面加动画会打架。ghost 是 fixed 定位的独立合成层。
     核心星（is_core）是 target=_blank 跳虎牙，不拦截，保持原生行为。 */
  var WARP_MS = 620;
  var warpEl = null, warpTimer = null;
  function clearWarp() {
    if (warpTimer) { clearTimeout(warpTimer); warpTimer = null; }
    if (warpEl && warpEl.parentNode) warpEl.parentNode.removeChild(warpEl);
    warpEl = null;
    document.querySelectorAll('.star-warp').forEach(function (el) {
      if (el.parentNode) el.parentNode.removeChild(el);
    });
    if (stage) stage.classList.remove('is-warping');
  }
  /* 浏览器后退（bfcache）恢复首页时清掉残余的转场遮罩与 .is-warping */
  window.addEventListener('pageshow', clearWarp);
  function zoomInto(item, href) {
    /* 减少动态效果或站内动效已暂停：直接跳转，不做转场 */
    if (prefersReduced || motionPaused || !stage || !item.el) {
      window.location.href = href;
      return;
    }
    var r = item.el.querySelector('.star-orb').getBoundingClientRect();
    var sr = stage.getBoundingClientRect();
    if (!r.width || !sr.width) { window.location.href = href; return; }

    hidePopoverNow();
    clearWarp();
    var g = document.createElement('div');
    g.className = 'star-warp';
    g.setAttribute('aria-hidden', 'true');
    g.style.left = (r.left + r.width / 2).toFixed(1) + 'px';
    g.style.top = (r.top + r.height / 2).toFixed(1) + 'px';
    var size = Math.min(r.width, r.height);
    g.style.width = size.toFixed(1) + 'px';
    g.style.height = size.toFixed(1) + 'px';
    g.style.setProperty('--warp-col', item.star.accent_color || '#FF6A1A');
    var orbImg = item.el.querySelector('.star-orb img');
    if (orbImg) g.appendChild(orbImg.cloneNode(false));
    document.body.appendChild(g);
    warpEl = g;
    /* 下一帧再加 class，让初始态先落地，transition 才会触发 */
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (!warpEl) return;
        stage.classList.add('is-warping');
        warpEl.classList.add('is-on');
      });
    });
    warpTimer = setTimeout(function () { window.location.href = href; }, WARP_MS);
  }

  function buildOrrery(stars) {
    if (!orreryNodes) return;
    orreryNodes.innerHTML = ''; nodeEls = []; measureOrrery();
    stars.forEach(function (s) {
      var a = document.createElement('a');
      var liveOn = !!(s.live && s.live.live_status === 'ON');
      a.className = 'star-node' + (s.is_core ? ' is-core' : '') + (liveOn ? ' is-live' : '');
      a.dataset.planet = s.slug;
      a.href = starHref(s);
      if (s.is_core) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      a.style.setProperty('--star-col', s.accent_color || '#FF6A1A');
      var orb = document.createElement('div');
      orb.className = 'star-orb';
      var belt = document.createElement('span');
      belt.className = 'planet-belt';
      belt.setAttribute('aria-hidden', 'true');
      orb.appendChild(belt);
      if (s.is_core) {
        var front = document.createElement('span');
        front.className = 'planet-belt belt-front';
        front.setAttribute('aria-hidden', 'true');
        orb.appendChild(front);
        var badge = document.createElement('span');
        badge.className = 'star-core-badge';
        badge.innerHTML = esc(s.role) + '<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg>';
        orb.appendChild(badge);
      }
      var img = document.createElement('img');
      img.src = s.avatar_proxy || '';
      img.alt = s.name || '';
      img.width = s.is_core ? 84 : 62;
      img.height = s.is_core ? 84 : 62;
      orb.appendChild(img);
      if (liveOn) {
        var ring = document.createElement('span');
        ring.className = 'star-live-ring';
        ring.setAttribute('aria-hidden', 'true');
        orb.appendChild(ring);
      }
      var label = document.createElement('span');
      label.className = 'star-label';
      label.innerHTML = '<i class="dot" aria-hidden="true"></i><span>' + esc(s.name.replace(/【牛牛】/g, '')) + '</span>';
      a.appendChild(orb);
      a.appendChild(label);
      var item = { star: s, el: a, isCore: !!s.is_core, baseAngle: (Number(s.orbit_angle) || 0) * Math.PI / 180, px: ow * 0.5, py: oh * 0.5 };
      a.addEventListener('pointerenter', function (ev) { if (ev.pointerType !== 'touch') showStarPopover(item); });
      a.addEventListener('click', function (ev) {
        if (isMobView()) {
          ev.preventDefault();
          showStarPopover(item);
          return;
        }
        /* 桌面：非核心星走景深转场。新标签页/新窗口/下载一律不拦截，保持原生行为。 */
        if (item.isCore) return;
        if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        if (ev.defaultPrevented) return;
        ev.preventDefault();
        zoomInto(item, a.href);
      });
      a.addEventListener('focus', function () { if (!isMobView()) showStarPopover(item); });
      a.addEventListener('pointerleave', scheduleHidePopover);
      a.addEventListener('blur', scheduleHidePopover);
      orreryNodes.appendChild(a); nodeEls.push(item);
    });
    // Phase-lock adjacent orbits to prevent overtaking and overlap.
    [true, false].forEach(function (core) {
      var group = nodeEls.filter(function (n) { return n.isCore === core; });
      group.sort(function (a,b) { return a.baseAngle - b.baseAngle; });
      group.forEach(function (n, i) {
        n.slot = i;
        setMobilePath(n);
        n.baseAngle = (i + (core ? 0 : 0.5)) * Math.PI * 2 / group.length;
        n.tier = core ? 1 : 3 - i % 2;
      });
    });
    positionNodes(0);
    applyDepth();
  }

  function buildMobileCosmos(stars) {
    if (!mobCosmos) return;
    var cores = stars.filter(function (s) { return s.is_core; });
    var planets = stars.filter(function (s) { return !s.is_core; });
    mobCosmos.innerHTML =
      '<div class="mob-cores">' + cores.map(function (s) {
        return '<a class="mob-core-card" href="' + esc(s.huya_url) + '" target="_blank" rel="noopener noreferrer">' +
          '<img src="' + esc(s.avatar_proxy) + '" alt="' + esc(s.name) + '">' +
          '<div><div class="mob-p-name">' + esc(s.name) + '<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg></div><div class="mob-p-sub">' + esc(fmtDur(s.live ? s.live.live_seconds : 0)) + '</div></div></a>';
      }).join('') + '</div>' +
      '<div class="mob-planets">' + planets.map(function (s) {
        return '<a class="mob-p-card" href="/star/' + encodeURIComponent(s.slug) + '">' +
          '<img src="' + esc(s.avatar_proxy) + '" alt="' + esc(s.name) + '">' +
          '<div><div class="mob-p-name">' + esc(s.name.replace(/【牛牛】/g, '')) + '</div><div class="mob-p-sub">' + esc(fmtDur(s.live ? s.live.live_seconds : 0)) + '</div></div></a>';
      }).join('') + '</div>';
  }

  /* ---------- 主播专区：固定展示顺序 + 实时筛选 ---------- */
  var WORLD_ORDER = [
    'kevin', 'liyuxuan', 'qiaoqiao', 'liaoliao',
    'xiaowei', 'bangbang', 'huashengmi', 'xiaoshuang',
  ];

  var MASONRY_SIZE = {
    liyuxuan: 'is-tall',
    liaoliao: 'is-med',
    qiaoqiao: 'is-compact',
    huashengmi: 'is-tall',
    xiaowei: 'is-med',
    bangbang: 'is-compact',
    kevin: 'is-compact',
    xiaoshuang: 'is-med',
  };

  var ICO_UR = '<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg>';

  var currentHomeStarSlug = '';
  function syncHomeStarState(st) {
    var m = st && st.logged_in && st.member ? st.member : null;
    var nextSlug = m && m.home_star_slug ? String(m.home_star_slug) : '';
    var changed = nextSlug !== currentHomeStarSlug;
    currentHomeStarSlug = nextSlug;
    var sel = document.getElementById('wqfStar');
    if (sel && nextSlug && !sel.dataset.userPicked) {
      for (var i = 0; i < sel.options.length; i++) {
        if (sel.options[i].value === nextSlug) { sel.value = nextSlug; break; }
      }
    }
    if (changed && starsData.length) renderWorlds({ background: true });
  }

  function worldCardHtml(s) {
    var col = s.card_accent_color || WORLD_ACCENT[s.slug] || s.accent_color || '#18181B';
    var live = s.live && s.live.live_status === 'ON';
    var isHomeStar = !!(currentHomeStarSlug && s.slug === currentHomeStarSlug);
    var coverSrc = s.cover_preview_url || s.cover_url || ('/stars/' + encodeURIComponent(s.slug) + '/cover.jpg');
    var coverPosStyle = s.cover_position ? (' style="object-position:' + esc(s.cover_position) + '"') : '';
    var cleanName = s.name.replace(/【牛牛】/g, '');
    var cnt = s.counts || {};
    var bl = Array.isArray(s.builders) && s.builders.length ? s.builders : (s.builder ? [s.builder] : []);
    var builderTxt = '';
    if (bl.length) {
      builderTxt = bl.length === 1 ? ('@' + bl[0].name + ' 建造') : (bl.length + ' 位建造者');
    }
    var theme = s.theme_key || 'star';
    var tagline = (s.tagline || '').replace(/\s*·\s*/g, ' · ');
    var share = Number(s.live && s.live.share_pct) || 0;
    var chats = fmtInt(s.live ? s.live.chats : 0);
    return '<article class="poster-card' + (isHomeStar ? ' is-home-star' : '') + '" data-theme="' + esc(theme) + '" data-slug="' + esc(s.slug) + '" style="--th:' + esc(col) + '">' +
      '<a class="poster-hit" href="/star/' + encodeURIComponent(s.slug) + '" aria-label="进入' + esc(cleanName) + '的独立星球">' +
        '<div class="poster-art">' +
          '<img class="poster-img" src="' + esc(coverSrc) + '" alt="' + esc(cleanName) + '"' + coverPosStyle + ' loading="lazy" decoding="async">' +
          '<div class="poster-shade"></div>' +
          '<div class="poster-deco" aria-hidden="true"><i></i><i></i><i></i></div>' +
        '</div>' +
        '<div class="poster-top">' +
          '<span class="poster-live ' + (live ? 'is-live' : '') + '"><i></i>' + (live ? '直播中' : '休息中') + '</span>' +
          (isHomeStar ? '<span class="poster-homestar-pill">' + ICO_STAR + '我的主星</span>' : '<span class="poster-room mono">ROOM ' + esc(s.room_id) + '</span>') +
        '</div>' +
        '<div class="poster-body">' +
          '<div class="poster-kicker mono">' + esc(s.category || 'CS2') + ' · ' + esc(String(theme).replace(/-/g, ' ').toUpperCase()) + '</div>' +
          '<h3 class="poster-name">' + esc(cleanName) + '</h3>' +
          '<div class="poster-badge">' + (s.badge_name ? ('粉丝牌 · ' + esc(s.badge_name)) : '独立星球') + '</div>' +
          '<p class="poster-tag">' + esc(tagline) + '</p>' +
        '</div>' +
        '<div class="poster-foot">' +
          '<div class="poster-stats">' +
            '<span><b class="mono">' + (cnt.clips || 0) + '</b>切片</span>' +
            '<span><b class="mono">' + (cnt.gallery || 0) + '</b>写真</span>' +
            '<span><b class="mono">' + (cnt.notes || 0) + '</b>留言</span>' +
          '</div>' +
          '<span class="poster-go">进入星球' + ICO_UR + '</span>' +
        '</div>' +
      '</a>' +
      '<div class="poster-sub">' +
        '<span class="poster-share mono">今日热度 ' + share.toFixed(1) + '% · 弹幕 ' + chats + '</span>' +
        '<span class="poster-links">' +
          (builderTxt ? ('<a class="poster-builder" href="#builders" title="查看宇宙建造者">' + esc(builderTxt) + '</a>') : '') +
          '<a href="/live-wall?rooms=' + encodeURIComponent(s.room_id) + '&amp;layout=1">同屏</a>' +
          '<a href="' + esc(s.huya_url) + '" target="_blank" rel="noopener noreferrer">虎牙</a>' +
          '<a href="/data#/room/' + encodeURIComponent(s.room_id) + '">数据</a>' +
        '</span>' +
      '</div>' +
    '</article>';
  }

  /* ---------- 星际探索模式（环形轮播） ----------
     唯一状态量是连续角度 theta，卡片位置/朝向/缩放/压暗/序号全部由 theta 纯函数推导，
     代码里不存在「当前第几张」这种可跳变的离散索引。
     theta 与物理状态存在模块级变量里，与 DOM 生命周期解耦：
     renderWorlds() 每 30 秒轮询、筛选切换、搜索输入都会整体重建 #worldsShowcase，
     重建后从当前 theta 重新推导全部卡片，不重置浏览位置。 */
  var ring = {
    N: 8, TAU: Math.PI * 2, STEP: Math.PI / 4, DEG: Math.PI / 180,
    KY: 0.5,                 // 朝向系数：ry = KY·a，不 1:1，保住侧卡可点面积
    TILT_DEG: -21,            // 环的俯视倾角：8 张卡在纯水平线上不可能全部错开，必须靠纵向分离
    FRICTION_TAU: 0.30,       // 惯性衰减时间常数（秒）
    INERTIA_STOP: 0.03,       // 低于此角速度交棒给弹簧
    FLICK_MIN: 1.1,           // 高于此角速度保证至少前进一张
    SPRING_WN: 13,            // 弹簧固有频率（rad/s）
    SPRING_ZETA: 0.9,         // 阻尼比，近似临界，无明显回弹
    SPRING_POS_EPS: 0.0003, SPRING_VEL_EPS: 0.02,
    DRAG_SLOP: 6,             // 超过此位移才算拖动（此后禁用 hover 与 click）
    VEL_WINDOW: 100, VEL_FRESH: 80, TWEEN_MS: 180,
    HOVER_OMEGA: 0.15,
    HIT_LIMIT: 100 * Math.PI / 180,   // 超过此角度的卡不接收点击，防误触背景卡
    VIS_START: 120 * Math.PI / 180, VIS_END: Math.PI, VIS_MIN: 0.4,
    DIM_SPAN: 110 * Math.PI / 180, GLOW_SPAN: 30 * Math.PI / 180,
    theta: 0, omega: 0, mode: 'idle',
    spring: null, tween: null, pending: null, drag: null,
    frontIdx: -1, hoverEl: null,
    raf: 0, last: 0,
    W: 200, H: 282, R: 380, P: 1300, Y0: 0, sFront: 1, gain: 0,
    cards: [], slugs: [], stage: null, box: null, readout: null, caption: null,
    reduce: false, built: false, pendingRefresh: false
  };

  function ringNorm(a) { a = (a + Math.PI) % ring.TAU; if (a < 0) a += ring.TAU; return a - Math.PI; }
  function ringClamp01(u) { return u < 0 ? 0 : u > 1 ? 1 : u; }
  function ringSmooth(u) { u = ringClamp01(u); return u * u * (3 - 2 * u); }
  /* 卡 i 的角度是 theta + i·STEP，所以「卡 i 在正面」等价于 theta ≡ -i·STEP */
  function ringThetaFor(i) { return -i * ring.STEP; }
  function ringFrontIndex() { var i = Math.round(-ring.theta / ring.STEP) % ring.N; if (i < 0) i += ring.N; return i; }
  function ringNearestTo(ang) { return ring.theta + ringNorm(ang - ring.theta); }
  function ringGlowOf(a) { return ringClamp01(1 - Math.abs(a) / ring.GLOW_SPAN); }
  function ringScaleOf(a) { return 1 + 0.06 * ringGlowOf(a) - 0.16 * (1 - Math.cos(a)) / 2; }
  function ringDimOf(a) {
    /* 压暗只作用于离焦的卡。焦点附近留出余量（STEP·0.35）不压，
       否则正面卡会被压成灰白，封面与主题美术都看不清。 */
    var u = Math.abs(a), start = ring.STEP * 0.35;
    return u <= start ? 0 : 0.62 * ringSmooth((u - start) / (ring.DIM_SPAN - start));
  }
  function ringVisOf(a) {
    var u = Math.abs(a);
    return u <= ring.VIS_START ? 1 : u >= ring.VIS_END ? ring.VIS_MIN
      : 1 - (1 - ring.VIS_MIN) * ringSmooth((u - ring.VIS_START) / (ring.VIS_END - ring.VIS_START));
  }
  function ringMetaOf(a) { return ringClamp01(1 - Math.abs(a) / (ring.STEP * 0.5)); }

  function ringMeasure() {
    var vw = window.innerWidth;
    if (vw <= 560) { ring.W = 116; ring.H = 164; ring.R = Math.min(175, vw * 0.41); ring.P = 560; }
    else if (vw <= 1000) { ring.W = 170; ring.H = 240; ring.R = 300; ring.P = 1000; }
    else { ring.W = 184; ring.H = 259; ring.R = Math.min(398, vw * 0.36); ring.P = 1300; }
    var tilt = ring.TILT_DEG * ring.DEG;
    ring.Y0 = ring.R * Math.tan(tilt) * 0.58;
    ring.sFront = ring.P / (ring.P - ring.R * Math.cos(tilt) - ring.Y0 * Math.sin(tilt));
    var rs = document.documentElement.style;
    rs.setProperty('--ring-card-w', ring.W + 'px');
    rs.setProperty('--ring-card-h', ring.H + 'px');
    rs.setProperty('--ring-persp', ring.P + 'px');
    var e = ringExtent(tilt);
    rs.setProperty('--ring-stage-h', Math.round(2 * Math.max(Math.abs(e.minY), Math.abs(e.maxY)) + (vw <= 560 ? 48 : 76)) + 'px');
    /* 跟手增益 = 正面卡屏幕位移对 theta 的导数的倒数，抓住正面卡时它 1:1 跟指针 */
    ring.gain = 1 / (ring.R * ring.sFront);
  }

  function ringExtent(tilt) {
    var cosT = Math.cos(tilt), sinT = Math.sin(tilt), minY = Infinity, maxY = -Infinity;
    for (var d = 0; d < 360; d += 5) {
      var a = d * ring.DEG, z = ring.R * Math.cos(a);
      var sc = ringScaleOf(a);
      var y3 = ring.Y0 * cosT - z * sinT, z3 = ring.Y0 * sinT + z * cosT;
      var s = ring.P / (ring.P - z3), hh = ring.H / 2 * sc * s, sy = y3 * s;
      if (sy - hh < minY) minY = sy - hh;
      if (sy + hh > maxY) maxY = sy + hh;
    }
    return { minY: minY, maxY: maxY };
  }

  function ringCardHtml(s, idx) {
    var col = s.card_accent_color || WORLD_ACCENT[s.slug] || s.accent_color || '#18181B';
    var live = s.live && s.live.live_status === 'ON';
    var coverSrc = s.cover_preview_url || s.cover_url || ('/stars/' + encodeURIComponent(s.slug) + '/cover.jpg');
    var coverPosStyle = s.cover_position ? (' style="object-position:' + esc(s.cover_position) + '"') : '';
    var cleanName = s.name.replace(/【牛牛】/g, '');
    var theme = s.theme_key || 'star';
    var no = String(idx + 1).padStart(2, '0');
    return '<button type="button" class="ring-card" data-theme="' + esc(theme) + '" data-slug="' + esc(s.slug) + '"' +
      ' data-idx="' + idx + '" tabindex="-1" style="--th:' + esc(col) + '"' +
      ' aria-label="' + esc(cleanName) + '，' + (live ? '直播中' : '休息中') + '，第 ' + no + ' 张">' +
      '<span class="ring-lift">' +
        '<img class="ring-reflection" src="' + esc(coverSrc) + '" alt=""' + coverPosStyle + ' loading="lazy" decoding="async">' +
        '<span class="ring-glass">' +
        '<span class="ring-art">' +
          '<img class="ring-img" src="' + esc(coverSrc) + '" alt=""' + coverPosStyle + ' loading="lazy" decoding="async">' +
          '<span class="poster-shade"></span>' +
          '<span class="poster-deco" aria-hidden="true"><i></i><i></i><i></i></span>' +
        '</span>' +
        '<span class="ring-top">' +
          '<span class="poster-live ' + (live ? 'is-live' : '') + '"><i></i>' + (live ? '直播中' : '休息中') + '</span>' +
          '<span class="poster-room mono">房间 ' + esc(s.room_id) + '</span>' +
        '</span>' +
        '<span class="ring-no mono">' + no + '</span>' +
        '<span class="ring-meta">' +
          '<span class="ring-name">' + esc(cleanName) + '</span>' +
          '<span class="ring-tag">' + esc(s.category || 'CS2') + (s.badge_name ? ' · ' + esc(s.badge_name) : '') + '</span>' +
        '</span>' +
        '<span class="ring-shine" aria-hidden="true"></span><span class="ring-dim"></span><span class="ring-glow"></span><span class="ring-edge"></span>' +
      '</span></span>' +
    '</button>';
  }

  function renderRing(list, opts) {
    var box = document.getElementById('worldsShowcase');
    if (!box) return;
    /* 后台 30s 轮询刷新时若用户正在拖动，推迟到 pointerup 后重建，避免拆毁 #ringStage 导致拖动死锁 */
    if (opts && opts.background && ring.drag) {
      ring.pendingRefresh = true;
      return;
    }
    ring.pendingRefresh = false;
    if (ring.drag) {
      if (ring.stage) {
        try { ring.stage.releasePointerCapture(ring.drag.id); } catch (_) {}
      }
      ring.drag = null;
      if (ring.mode === 'drag') ring.mode = 'idle';
    }
    ring.box = box;
    var prevSlugs = ring.slugs || [];
    var prevFrontCard = (ring.built && ring.cards.length) ? ring.cards[ringFrontIndex()] : null;
    var prevFrontSlug = prevFrontCard ? prevFrontCard.slug : ring.lastSlug;
    var nextSlugs = list.map(function (s) { return s.slug; });
    var listChanged = prevSlugs.length !== nextSlugs.length || nextSlugs.some(function (sl, idx) { return sl !== prevSlugs[idx]; });
    var n = list.length;
    ring.N = n;
    ring.STEP = ring.TAU / n;
    ring.slugs = nextSlugs;
    /* 筛选/搜索导致卡片集合或数量变化时，重新对齐 theta，避免单张/少量结果落在背面（-π）不可点击 */
    if (listChanged) {
      ring.pending = null;
      ring.spring = null;
      ring.tween = null;
      ring.omega = 0;
      ring.mode = 'idle';
      var keepIdx = prevFrontSlug ? nextSlugs.indexOf(prevFrontSlug) : -1;
      ring.theta = keepIdx >= 0 ? ringThetaFor(keepIdx) : 0;
    }
    box.innerHTML =
      '<div class="ring-hud">' +
        '<div class="ring-readout"><i class="ring-emblem" aria-hidden="true"></i><span class="ring-num mono" id="ringReadout">01</span><span class="ring-of mono">/ ' + String(n).padStart(2, '0') + '</span></div>' +
        '<div class="ring-cap" id="ringCaption" aria-live="polite"></div>' +
        (n > 1 ? '<div class="ring-controls"><button type="button" data-step="-1" aria-label="上一位主播">‹</button>' +
          '<button type="button" data-step="1" aria-label="下一位主播">›</button></div>' : '') +
      '</div>' +
      '<div class="ring-stage" id="ringStage" aria-label="主播星球环形轮播">' +
        '<div class="ring-rot" id="ringRot" style="transform:rotateX(' + ring.TILT_DEG + 'deg)"></div>' +
      '</div>' +
      '<p class="ring-hint">左右滑动选卡 · 点击正面卡进入星球<span> · 也可使用滚轮或方向键</span></span></p>';
    ring.stage = document.getElementById('ringStage');
    ring.rot = document.getElementById('ringRot');
    ring.readout = document.getElementById('ringReadout');
    ring.caption = document.getElementById('ringCaption');
    box.querySelectorAll('.ring-controls button').forEach(function (btn) {
      btn.onclick = function () { ringAdvance(Number(btn.dataset.step)); };
    });
    ring.cards = [];
    ring.hoverEl = null;
    ring.rot.innerHTML = list.map(function (s, i) { return ringCardHtml(s, i); }).join('');
    var nodes = ring.rot.querySelectorAll('.ring-card');
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      (function (nd) {
        nd.addEventListener('pointerenter', function (e) {
          if (e.pointerType === 'touch' || !ringCanHover()) return;
          ringSetHover(nd);
        });
        nd.addEventListener('pointerleave', function () { if (ring.hoverEl === nd) ringClearHover(); });
      })(node);
      ring.cards.push({
        i: i, slug: list[i].slug, el: node, name: list[i].name.replace(/【牛牛】/g, ''),
        live: !!(list[i].live && list[i].live.live_status === 'ON'),
        shine: node.querySelector('.ring-shine'), reflection: node.querySelector('.ring-reflection'),
        dim: node.querySelector('.ring-dim'), glow: node.querySelector('.ring-glow'),
        img: node.querySelector('.ring-img'), meta: null
      });
    }
    ring.built = true;
    ringMeasure();
    ring.frontIdx = -1;
    ringRender();
    ringBindStage();
  }

  /* 渲染：全部由 theta 纯函数推导，不读布局 */
  function ringRender() {
    if (!ring.built) return;
    var R = ring.R, TILT = ring.TILT_DEG;
    for (var k = 0; k < ring.cards.length; k++) {
      var c = ring.cards[k];
      var a = ringNorm(ring.theta + c.i * ring.STEP);
      var sn = Math.sin(a), cs = Math.cos(a), g = ringGlowOf(a);
      c.el.style.transform =
        'translate3d(' + (R * sn).toFixed(2) + 'px,' + ring.Y0.toFixed(2) + 'px,' + (R * cs).toFixed(2) + 'px) ' +
        'rotateX(' + (-TILT).toFixed(2) + 'deg) ' +
        'rotateY(' + (ring.KY * Math.sin(a) * 1.65 / ring.DEG).toFixed(3) + 'deg) scale(' + ringScaleOf(a).toFixed(4) + ')';
      c.el.style.opacity = ringVisOf(a).toFixed(3);
      c.reflection.style.opacity = (0.28 * ringClamp01(cs * 2)).toFixed(2);
      c.shine.style.transform = 'translateX(' + (sn * 55).toFixed(1) + '%)';
      c.glow.style.opacity = g.toFixed(3);
      c.dim.style.opacity = ringDimOf(a).toFixed(3);
      var mv = ringMetaOf(a).toFixed(2);
      if (c.meta !== mv) { c.meta = mv; c.el.style.setProperty('--ring-meta', mv); }
      c.el.style.pointerEvents = Math.abs(a) > ring.HIT_LIMIT ? 'none' : 'auto';
    }
    if (ring.hoverEl && !ringCanHover()) ringClearHover();
    var idx = ringFrontIndex();
    if (idx !== ring.frontIdx) { ring.frontIdx = idx; ringOnFront(idx); }
  }

  function ringOnFront(idx) {
    var c = ring.cards[idx];
    if (!c) return;
    ring.lastSlug = c.slug;
    if (ring.stage.contains(document.activeElement)) c.el.focus({ preventScroll: true });
    if (ring.readout) ring.readout.textContent = String(idx + 1).padStart(2, '0');
    if (ring.caption) ring.caption.textContent = c.name + ' · ' + (c.live ? '直播中' : '休息中');
    for (var k = 0; k < ring.cards.length; k++) ring.cards[k].el.tabIndex = k === idx ? 0 : -1;
  }

  /* 物理：惯性 → 越过目标卡位 → 弹簧。dt 积分，帧率无关 */
  function ringStep(dt) {
    if (ring.mode === 'drag') return;
    if (ring.mode === 'tween') {
      ring.tween.t += dt * 1000;
      var u = ringClamp01(ring.tween.t / ring.TWEEN_MS), prev = ring.theta;
      ring.theta = ring.tween.from + (ring.tween.to - ring.tween.from) * (1 - Math.pow(1 - u, 3));
      ring.omega = dt > 0 ? (ring.theta - prev) / dt : 0;
      if (u >= 1) { ring.theta = ring.tween.to; ring.omega = 0; ring.tween = null; ring.mode = 'idle'; }
      return;
    }
    if (ring.mode === 'inertia') {
      ring.omega *= Math.exp(-dt / ring.FRICTION_TAU);
      ring.theta += ring.omega * dt;
      /* 交接条件是「theta 实际越过目标卡位」，不是「预测停止角越过目标」——
         后者因为目标本就由预测角算出，会在第一帧恒为真，把惯性整个跳过。
         只有目标在运动方向前方时才用越界判定；目标在身后时让惯性自然衰减完。 */
      var p = ring.pending;
      var crossed = p && p.ahead && (p.dir > 0 ? ring.theta >= p.target : ring.theta <= p.target);
      if (crossed || Math.abs(ring.omega) < ring.INERTIA_STOP) ringSettle();
      return;
    }
    if (ring.mode === 'spring') {
      var n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
      for (var k = 0; k < n; k++) {
        var x = ring.theta - ring.spring.target;
        ring.omega += (-ring.SPRING_WN * ring.SPRING_WN * x - 2 * ring.SPRING_ZETA * ring.SPRING_WN * ring.omega) * h;
        ring.theta += ring.omega * h;
      }
      if (Math.abs(ring.theta - ring.spring.target) < ring.SPRING_POS_EPS && Math.abs(ring.omega) < ring.SPRING_VEL_EPS) {
        ring.theta = ring.spring.target; ring.omega = 0; ring.spring = null; ring.mode = 'idle';
      }
    }
  }

  function ringSettle() {
    var t = ring.pending ? ring.pending.target : Math.round(ring.theta / ring.STEP) * ring.STEP;
    ring.pending = null;
    ringGoTo(t, ring.omega);
  }

  function ringGoTo(target, w0) {
    if (ring.reduce) { ring.tween = { from: ring.theta, to: target, t: 0 }; ring.mode = 'tween'; }
    else { ring.spring = { target: target }; ring.omega = w0; ring.mode = 'spring'; }
    ringKick();
  }

  function ringRelease(w) {
    if (ring.reduce) {   // 减少动效：不惯性、不弹簧，短缓动到最近卡位
      ring.pending = null;
      ringGoTo(Math.round(ring.theta / ring.STEP) * ring.STEP, 0);
      return;
    }
    var slot = Math.round(ring.theta / ring.STEP);
    var target = slot * ring.STEP, dir = 0;
    if (Math.abs(w) > 0.05) {
      dir = w > 0 ? 1 : -1;
      target = Math.round((ring.theta + w * ring.FRICTION_TAU) / ring.STEP) * ring.STEP;
      if (Math.abs(w) > ring.FLICK_MIN && Math.abs(target - slot * ring.STEP) < ring.STEP * 0.5) {
        target = (slot + dir) * ring.STEP;   // 轻弹至少前进一张
      }
    }
    ring.pending = { dir: dir, target: target, ahead: dir !== 0 && Math.sign(target - ring.theta) === dir };
    ring.omega = w;
    ring.mode = 'inertia';
    ringKick();
  }

  /* 帧循环：空闲即停，不空转 */
  function ringKick() {
    if (ring.raf || document.hidden) return;
    ring.last = performance.now();
    ring.raf = requestAnimationFrame(ringFrame);
  }
  function ringFrame(now) {
    ring.raf = 0;
    var raw = now - ring.last;
    ring.last = now;
    ringStep(Math.min(0.032, Math.max(0, raw / 1000)));
    ringRender();
    // Keep the frame timestamp so rendering time counts toward the next physics step.
    if (ring.mode !== 'idle' && ring.mode !== 'drag' && !document.hidden) {
      ring.raf = requestAnimationFrame(ringFrame);
    }
  }

  function ringCanHover() { return !ring.drag && ring.mode !== 'drag' && Math.abs(ring.omega) < ring.HOVER_OMEGA; }
  function ringSetHover(node) { if (ring.hoverEl === node) return; ringClearHover(); ring.hoverEl = node; node.classList.add('is-hover'); }
  function ringClearHover() { if (ring.hoverEl) ring.hoverEl.classList.remove('is-hover'); ring.hoverEl = null; }

  function ringEndDrag(e, cancelled) {
    if (!ring.drag || e.pointerId !== ring.drag.id) return;
    var d = ring.drag;
    ring.drag = null;
    try { ring.stage.releasePointerCapture(d.id); } catch (_) {}
    ring.stage.classList.remove('is-drag');
    if (!d.active) {
      ring.mode = 'idle';
      if (!cancelled && performance.now() - d.t0 < 700 && d.card) ringTap(d.card);
      if (ring.pendingRefresh) {
        ring.pendingRefresh = false;
        renderWorlds({ background: true });
      }
      return;
    }
    var now = performance.now(), s = d.s, tail = s[s.length - 1], w = 0;
    if (s.length >= 2 && now - tail.t < ring.VEL_FRESH) {
      var span = (tail.t - s[0].t) / 1000;
      if (span > 0.004) w = (tail.th - s[0].th) / span;
    }
    if (cancelled) {
      ring.pending = null;
      ringGoTo(Math.round(ring.theta / ring.STEP) * ring.STEP, 0);
    } else {
      ringRelease(w);
    }
    if (ring.pendingRefresh) {
      ring.pendingRefresh = false;
      renderWorlds({ background: true });
    }
  }

  function ringTap(node) {
    var c = null;
    for (var k = 0; k < ring.cards.length; k++) if (ring.cards[k].el === node) { c = ring.cards[k]; break; }
    if (!c) return;
    if (c.i === ringFrontIndex()) { goStar(c.el.getAttribute('data-slug')); return; }
    ring.pending = null;
    ringGoTo(ringNearestTo(ringThetaFor(c.i)), ring.omega);
  }

  function goStar(slug) {
    if (!slug) return;
    window.location.href = '/star/' + encodeURIComponent(slug);
  }

  /* 每次 renderRing 都会新建 #ringStage 元素，事件必须重新绑定到新元素上，
     否则 30 秒轮询或筛选重建后环会变成死的（无拖动、无键盘）。 */
  function ringAdvance(step) {
    if (ring.drag || ring.N < 2) return;
    ring.pending = null;
    var target = ringNearestTo(ringThetaFor(ringFrontIndex() + step));
    if (motionPaused || ring.reduce) {
      ring.mode = 'idle';
      ring.theta = target;
      ring.omega = 0;
      ringRender();
      return;
    }
    ringGoTo(target, ring.omega);
  }

  function ringBindStage() {
    var st = ring.stage;
    if (!st || st._ringBound) return;
    st._ringBound = true;
    var settleTimer;
    st.addEventListener('wheel', function (e) {
      if (e.ctrlKey || e.metaKey || ring.drag || ring.reduce || ring.N < 2 || !e.cancelable) return;
      var horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!horizontal && !e.target.closest('.ring-card')) return;
      var delta = (horizontal ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? st.clientHeight : 1);
      if (!delta) return;
      e.preventDefault();
      ring.mode = 'idle';
      ring.pending = ring.spring = ring.tween = null;
      ring.omega = 0;
      ring.theta -= Math.max(-240, Math.min(240, delta)) * ring.STEP / 175;
      ringKick();
      clearTimeout(settleTimer);
      settleTimer = setTimeout(function () {
        if (st === ring.stage && ring.built && !ring.drag && ring.mode === 'idle') ringRelease(0);
      }, 135);
    }, { passive: false });
    st.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || ring.reduce || ring.drag) return;
      var r = st.getBoundingClientRect();
      ring.rot.style.translate = ((e.clientX - r.left) / r.width - 0.5) * 34 + 'px 0';
    });
    st.addEventListener('pointerleave', function () { ring.rot.style.translate = ''; });
    st.addEventListener('pointerdown', function (e) {
      if (e.button || ring.drag) return;
      ring.rot.style.translate = '';
      ring.drag = {
        id: e.pointerId, x0: e.clientX, y0: e.clientY, th0: ring.theta,
        t0: performance.now(), active: false,
        card: e.target.closest ? e.target.closest('.ring-card') : null,
        s: [{ t: performance.now(), th: ring.theta }]
      };
      try { st.setPointerCapture(e.pointerId); } catch (_) {}
    });
    st.addEventListener('pointermove', function (e) {
      if (!ring.drag || e.pointerId !== ring.drag.id) return;
      var d = ring.drag, dx = e.clientX - d.x0, dy = e.clientY - d.y0;
      if (!d.active) {
        if (Math.abs(dx) <= ring.DRAG_SLOP || Math.abs(dx) <= Math.abs(dy)) return;
        d.active = true; ring.mode = 'drag'; ringClearHover();
        st.classList.add('is-drag');
      }
      ring.theta = d.th0 + dx * ring.gain;
      ring.omega = 0;
      var t = performance.now();
      d.s.push({ t: t, th: ring.theta });
      while (d.s.length > 2 && t - d.s[0].t > ring.VEL_WINDOW) d.s.shift();
      ringKick();
    });
    st.addEventListener('pointerup', function (e) { ringEndDrag(e, false); });
    st.addEventListener('pointercancel', function (e) { ringEndDrag(e, true); });
    /* 键盘与读屏激活走 button 原生 click（detail === 0）。
       指针点击已在 ringEndDrag 里处理，且指针被 stage 捕获后 click 落在 stage 上，不会冒泡到 ring。 */
    st.addEventListener('click', function (e) {
      if (e.detail !== 0) return;
      var node = e.target.closest ? e.target.closest('.ring-card') : null;
      if (node) ringTap(node);
    });
    st.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey || ring.drag) return;
      var k = e.key;
      if (k === 'ArrowRight') { e.preventDefault(); ringAdvance(1); }
      else if (k === 'ArrowLeft') { e.preventDefault(); ringAdvance(-1); }
      else if (k === 'Home') { e.preventDefault(); ring.pending = null; ringGoTo(ringNearestTo(ringThetaFor(0)), ring.omega); }
      else if (k === 'End') { e.preventDefault(); ring.pending = null; ringGoTo(ringNearestTo(ringThetaFor(ring.N - 1)), ring.omega); }
    });
  }

  var formation;
  function renderWorlds(opts) {
    var box = document.getElementById('worldsShowcase');
    if (!box) return;
    if (formation) formation.skipTransition();
    if (opts || ring.reduce || !document.startViewTransition || !box.childElementCount) {
      paintWorlds(opts);
      return;
    }
    function nameCards() {
      box.querySelectorAll('[data-slug]').forEach(function (card) {
        card.style.viewTransitionName = 'world-' + CSS.escape(card.dataset.slug);
      });
    }
    nameCards();
    var change = formation = document.startViewTransition(function () {
      paintWorlds();
      nameCards();
    });
    change.finished.finally(function () {
      if (formation !== change) return;
      formation = null;
      box.querySelectorAll('[data-slug]').forEach(function (card) { card.style.viewTransitionName = ''; });
    });
  }

  function paintWorlds(opts) {
    var box = document.getElementById('worldsShowcase');
    if (!box) return;
    var planets = starsData.filter(function (s) { return !s.is_core; }).sort(function (a, b) {
      var ia = WORLD_ORDER.indexOf(a.slug);
      var ib = WORLD_ORDER.indexOf(b.slug);
      if (ia < 0) ia = 999;
      if (ib < 0) ib = 999;
      return ia - ib;
    });
    var q = worldQuery.trim().toLowerCase();
    var filtered = planets.filter(function (s) {
      if (worldFilter === 'live' && !(s.live && s.live.live_status === 'ON')) return false;
      if ((worldFilter === 'CS2' || worldFilter === '无畏契约') && s.category !== worldFilter) return false;
      if (q) {
        var hay = (s.name + ' ' + s.room_id + ' ' + (s.badge_name || '') + ' ' + (s.category || '')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });

    var worldsSig = sigOf([worldMode, worldFilter, q, filtered.map(function (s) {
      var cnt = s.counts || {};
      var bl = Array.isArray(s.builders) && s.builders.length ? s.builders : (s.builder ? [s.builder] : []);
      return [
        s.slug, s.name, s.live && s.live.live_status, s.live && s.live.chats, s.live && s.live.share_pct,
        s.cover_preview_url || s.cover_url, s.cover_position, s.card_accent_color || s.accent_color,
        cnt.clips || 0, cnt.gallery || 0, cnt.notes || 0, bl.length,
      ];
    })]);
    if (opts && opts.background && worldsSig && worldsSig === lastWorldsSig) return;

    if (!filtered.length) {
      lastWorldsSig = worldsSig;
      ringReset();
      box.innerHTML = '<div class="poster-empty">当前筛选条件下暂无主播，点击「全部 8」查看所有主播主页。</div>';
      return;
    }
    if (worldMode === 'ring') {
      if (!(opts && opts.background && ring.drag)) lastWorldsSig = worldsSig;
      renderRing(filtered, opts);
      return;
    }
    lastWorldsSig = worldsSig;
    ringReset();
    box.innerHTML = '<div class="poster-grid">' + filtered.map(worldCardHtml).join('') + '</div>';
    if (window.hpEnhance) window.hpEnhance(box);
  }

  /* 环形 DOM 被替换（空态或切回海报模式）时，清掉指向旧元素的拖动状态，
     否则 pointerup 会打到已分离的节点上。theta 保留，不重置浏览位置。 */
  function ringReset() {
    if (ring.drag && ring.stage) {
      try { ring.stage.releasePointerCapture(ring.drag.id); } catch (_) {}
    }
    ring.drag = null;
    ring.pendingRefresh = false;
    ring.built = false;
    ring.frontIdx = -1;
    ring.hoverEl = null;
    ring.pending = null;
    ring.spring = null;
    ring.tween = null;
    if (ring.mode !== 'idle') { ring.mode = 'idle'; ring.omega = 0; }
  }

  /* ---------- 实时脉搏气泡（星体旁） + 底部高能快讯轨 ---------- */
  var pulseItems = [];
  var pulseChats = [];
  var bubbleIdx = 0;
  var displayedChats = new Set();
  var pulseTimer = null;
  var bubbleTimer = null;
  var activeBubbles = [];
  var MAX_CONCURRENT_BUBBLES = 4;
  var BUBBLE_LIFE_MS = 4250;

  var feedButton = document.getElementById('feedToggle');
  var feedHistory = document.getElementById('feedHistory');
  var feedLabel = document.getElementById('feedLabel');
  var dock = document.getElementById('stagePulseDock');
  var previousLive = new Map(), shown = new Set(), feedQueue = [];
  var currentEvent, liveNow = false, historySignature;
  var feedList = document.getElementById('feedList');
  var highlightList = document.getElementById('homeHighlights');
  var highlightBtn = document.getElementById('highlightToggle');
  var highlightsUntil = 0;
  function selectHighlights(open) {
    feedList.hidden = open;
    highlightList.hidden = !open;
    highlightBtn.setAttribute('aria-pressed', String(open));
    highlightBtn.textContent = open ? '返回快讯' : '今日高光';
  }
  if (highlightBtn) highlightBtn.onclick = async function () {
    var open = highlightList.hidden;
    selectHighlights(open);
    if (!open || highlightList.getAttribute('aria-busy') === 'true' || Date.now() < highlightsUntil) return;
    highlightList.setAttribute('aria-busy', 'true');
    highlightList.textContent = '正在读取高光…';
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 6500);
    try {
      // Share the data centre's default query/cache key. Never poll the analysis endpoint.
      var response = await fetch('/api/highlights?range=today&sort=time&limit=30', {signal:controller.signal, cache:'no-store'});
      if (!response.ok) throw new Error('highlights');
      var data = await response.json();
      if (!Array.isArray(data.items)) throw new Error('items');
      var rows = data.items.slice(0,8).filter(function (ev) {
        return Number.isFinite(ev.ts) && ev.ts > 0 && Number.isFinite(ev.count);
      });
      highlightList.innerHTML = rows.map(function (ev) {
        var clock = new Date(ev.ts).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});
        return '<a class="pulse-dock-item" href="/data#/highlights"><time>' + esc(clock) +
          '</time><span class="pd-room">' + esc(ev.nick || ev.room_id) + '</span><span>弹幕峰值 <b>' +
          fmtInt(ev.count) + '</b> 条 / ' + Math.max(1,Math.round((data.bucket_sec || 60)/60)) + ' 分钟</span></a>';
      }).join('') || '今日暂无高光';
      highlightsUntil = Date.now() + 30000;
    } catch (_) {
      highlightList.textContent = '暂时无法加载，稍后可重新打开。';
    } finally {
      clearTimeout(timeout);
      highlightList.removeAttribute('aria-busy');
    }
  };
  function expandFeed(open) {
    if (!open && highlightBtn) selectHighlights(false);
    feedHistory.hidden = !open;
    feedButton.setAttribute('aria-expanded', String(open));
  }
  if (feedButton) {
    feedButton.onclick = function () { expandFeed(feedHistory.hidden); };
    document.addEventListener('click', function (e) {
      if (!feedHistory.hidden && (!dock.contains(e.target) || e.target.closest('a'))) expandFeed(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !feedHistory.hidden) { expandFeed(false); feedButton.focus(); }
    });
  }
  function fresh(ts) { var age = Date.now() - ts; return age >= -5000 && age <= 90000; }
  function eventLine(event) {
    var d = event.d;
    var when = new Date(d.ts);
    var time = when.toLocaleTimeString('zh-CN', {hour:'2-digit',minute:'2-digit'});
    if (!fresh(d.ts)) time = when.toLocaleDateString('zh-CN') + ' ' + time;
    var body = event.kind === 'gift' ? pulseAuthor(d) + ' 送出 <b>' + esc(d.item_name) + ' ×' + esc(d.count) + '</b>'
      : event.kind === 'chat' ? pulseAuthor(d) + '：' + esc(d.content) : esc(d.content);
    return '<a class="pulse-dock-item" href="' + (event.href || '/data#/room/' + encodeURIComponent(d.room_id)) + '">' +
      '<time>' + esc(time) + '</time><span class="pd-room">' + esc(d.star_name) + '</span><span>' + body + '</span></a>';
  }
  function updatePulseFeed(pulse, home) {
    if (!feedButton) return;
    var events = new Map();
    function add(kind, d, priority, href) {
      if (!Number.isFinite(d.ts) || d.ts <= 0) return;
      var key = JSON.stringify([kind,d.ts,d.room_id,d.nick,d.item_name,d.count,d.content]);
      events.set(key, {key:key,kind:kind,d:d,priority:priority,href:href});
    }
    liveNow = false;
    starsData.forEach(function (star) {
      var status = star.live && star.live.live_status;
      if (!status) return;
      var on = status === 'ON';
      liveNow = liveNow || on;
      if (previousLive.has(star.slug) && previousLive.get(star.slug) !== on && fresh(home.generated_at)) {
        add('status', {room_id:star.room_id,star_name:star.name,ts:home.generated_at,
          content:on ? '检测到开播' : '检测到下播'}, 3);
      }
      previousLive.set(star.slug,on);
    });
    var notice = home.site_notice;
    if (notice && notice.enabled && fresh(notice.updated_at)) {
      add('notice',{ts:notice.updated_at,star_name:'全站公告',content:notice.text},4,'#cosmosStage');
    }
    ((home.highlights && home.highlights.clips) || []).slice(0,3).forEach(function (clip) {
      if (fresh(clip.created_at)) add('clip',{ts:clip.created_at,star_name:'新切片',content:clip.title},2,'#cinema');
    });
    ((pulse && pulse.gifts) || []).slice(0,32).forEach(function (d) { add('gift',d,2); });
    ((pulse && pulse.chats) || []).slice(0,48).forEach(function (d) { add('chat',d,1); });
    pulseItems = Array.from(events.values()).sort(function (a,b) { return b.d.ts-a.d.ts; });
    displayedChats.forEach(function (key) { if (!events.has(key)) displayedChats.delete(key); });
    pulseChats = pulseItems.filter(function (e) {
      return e.kind === 'chat' && fresh(e.d.ts) && !displayedChats.has(e.key);
    });
    bubbleIdx = 0;
    feedQueue = pulseItems.filter(function (e) { return fresh(e.d.ts) && !shown.has(e.key); })
      .sort(function (a,b) { return b.priority-a.priority; }).slice(0,12);
    var historyHtml = pulseItems.slice(0,12).map(eventLine).join('') || '暂无消息';
    if (historySignature !== historyHtml) {
      feedList.innerHTML = historyHtml;
      historySignature = historyHtml;
    }
    if (feedQueue.length || !currentEvent || !events.has(currentEvent.key) || !fresh(currentEvent.d.ts) || !liveNow) renderNextPulseItem();
    if (!pulseTimer) pulseTimer = setInterval(function () {
      if (!document.hidden && stageVisible && feedHistory.hidden && !dock.contains(document.activeElement)) renderNextPulseItem();
    },4200);
    if (!bubbleTimer) bubbleTimer = setInterval(function () {
      if (liveNow && !document.hidden && feedHistory.hidden) spawnLiveBubble();
    },1350);
  }

  function renderNextPulseItem() {
    var track = document.getElementById('pulseDockTrack');
    var next;
    while (feedQueue.length && !next) {
      var candidate = feedQueue.shift();
      if (fresh(candidate.d.ts) && (liveNow || candidate.priority >= 3)) next = candidate;
    }
    var firstDisplay = !!next;
    if (next) {
      shown.add(next.key);
      if (shown.size > 128) shown.delete(shown.values().next().value);
    } else next = pulseItems[0];
    var recent = next && fresh(next.d.ts) && liveNow;
    var label = !liveNow ? '休眠中' : recent ? '此刻现场' : '最近动态';
    var line = next ? eventLine(next) : '<span>暂无新消息</span>';
    if (feedLabel.textContent === label && track._lastLine === line) return;
    track._lastLine = line;
    currentEvent = next;
    feedLabel.textContent = label;
    dock.dataset.kind = recent ? next.kind : 'rest';
    track.innerHTML = line;
    if (recent && next.kind === 'gift' && !motionPaused && stageVisible && !document.hidden && firstDisplay) {
      var target = nodeEls.find(function (n) { return n.star.slug === next.d.star_slug; });
      if (!target || !dock.animate) return;
      var from = dock.getBoundingClientRect(), to = target.el.getBoundingClientRect();
      var spark = document.createElement('i');
      spark.className = 'feed-spark';
      dock.appendChild(spark);
      spark.animate([{opacity:0},{opacity:1,offset:0.2},{opacity:0,transform:'translate(' +
        (to.left+to.width/2-from.left-32) + 'px,' + (to.top-from.top) + 'px) scale(2)'}],
        {duration:850,easing:'ease-out'}).onfinish = function () { spark.remove(); };
    }
  }

  // Include the badge and label in the clearance without reading layout on each frame.
  function mobileBubbleFits(x, y, width, self) {
    if (x < 4 || x + width > ow - 4 || y < 4 || y > oh - 36) return false;
    if (activeBubbles.some(function (b) {
      return b !== self && b.el.parentNode && Math.abs(y - b.y) < 36 &&
        x < b.x + b.width + 6 && x + width + 6 > b.x;
    })) return false;
    return !nodeEls.some(function (n) {
      var half = n.isCore ? 56 : 42;
      return n.px > x - half && n.px < x + width + half &&
        n.py > y - (n.isCore ? 47 : 39) && n.py < y + (n.isCore ? 85 : 71);
    });
  }

  function mobileBubbleSpot(target, width) {
    var best, distance = Infinity;
    for (var y = 6; y <= oh - 36; y += 12) {
      for (var x = 6; x <= ow - width - 4; x += 12) {
        var dx = x + width / 2 - target.px, dy = y + 15 - target.py;
        var d = dx * dx + dy * dy;
        if (d < distance && mobileBubbleFits(x, y, width)) {
          best = { x: x, y: y };
          distance = d;
        }
      }
    }
    return best;
  }

  function followMobileBubble(b) {
    var x = Math.max(4, Math.min(ow - b.width - 4, b.target.px + b.dx));
    var y = Math.max(4, Math.min(oh - 36, b.target.py + b.dy));
    if (!mobileBubbleFits(x, y, b.width, b)) {
      // Slide along a planet's boundary; retire a bubble if its gap closes.
      if (mobileBubbleFits(x, b.y, b.width, b)) y = b.y;
      else if (mobileBubbleFits(b.x, y, b.width, b)) x = b.x;
      else if (mobileBubbleFits(b.x, b.y, b.width, b)) return;
      else { b.el.remove(); return; }
    }
    b.x = x;
    b.y = y;
    b.el.style.translate = (x - b.originX).toFixed(1) + 'px ' + (y - b.originY).toFixed(1) + 'px';
  }

  function bubbleSpot(targetNode, mobile, bw) {
    if (mobile) return mobileBubbleSpot(targetNode, bw);
    var candidates = [76, -bw - 76].flatMap(function (dx) {
      return [-20, -72, 30, -106, 80].map(function (dy) {
        return { x: targetNode.px + dx, y: targetNode.py + dy, tail: dx > 0 ? 'left' : 'right' };
      });
    });
    candidates.push({x: targetNode.px - bw / 2, y: targetNode.py - 112},
      {x: targetNode.px - bw / 2, y: targetNode.py + 88});
    return candidates.find(function (p) {
      if (p.x < 4 || p.x + bw > ow - 4 || p.y < 12 || p.y > oh - 46) return false;
      if (p.x < titleRight && p.y < titleBottom) return false;
      if (activeBubbles.some(function (ab) {
        return Math.abs(p.x - ab.x) < bw + 8 && Math.abs(p.y - ab.y) < 56;
      })) return false;
      return !nodeEls.some(function (n) {
        return n.px > p.x - 72 && n.px < p.x + bw + 72 &&
          n.py > p.y - 78 && n.py < p.y + 82;
      });
    });
  }

  function spawnLiveBubble() {
    var layer = document.getElementById('liveBubbleLayer');
    if (!layer || !stageVisible || motionPaused || !nodeEls.length || !pulseChats.length) return;
    if (starPopover && !starPopover.hidden) return;

    var now = Date.now();
    activeBubbles = activeBubbles.filter(function (ab) {
      return ab.el && ab.el.parentNode && (now - ab.createdAt) < BUBBLE_LIFE_MS;
    });
    var mobile = isMobView();
    if (activeBubbles.length >= (mobile ? 2 : MAX_CONCURRENT_BUBBLES)) return;

    var busyRooms = {};
    activeBubbles.forEach(function (ab) {
      busyRooms[ab.roomId] = Math.max(busyRooms[ab.roomId] || 0, ab.createdAt);
    });

    var bw = mobile ? Math.min(166, Math.floor(ow * .36)) : Math.min(218, Math.round(ow * .18));
    if (bw < 80) return;

    // Try each room once before giving up on a crowded orbit.
    var tried = new Set();
    var fallback, pick;
    for (var step = 0; step < pulseChats.length; step++) {
      var idx = (bubbleIdx + step) % pulseChats.length;
      var event = pulseChats[idx];
      var rid = String(event.d.room_id);
      if (!fresh(event.d.ts) || displayedChats.has(event.key) || tried.has(rid)) continue;
      tried.add(rid);
      if (busyRooms[rid] && (fallback || now - busyRooms[rid] < 1650)) continue;
      var target = nodeEls.find(function (node) { return String(node.star.room_id) === rid; });
      if (!target || !target.px) continue;
      var spot = bubbleSpot(target, mobile, bw);
      if (!spot) continue;
      var candidate = { event: event, spot: spot, target: target, nextIdx: idx + 1 };
      if (busyRooms[rid]) fallback = candidate;
      else { pick = candidate; break; }
    }
    pick = pick || fallback;
    if (!pick) return;
    bubbleIdx = pick.nextIdx;
    var ch = pick.event.d;
    var ridStr = String(ch.room_id);
    var bx = pick.spot.x, by = pick.spot.y;
    var b = document.createElement('div');
    b.className = 'live-bubble';
    b.style.left = bx.toFixed(1) + 'px';
    b.style.top = by.toFixed(1) + 'px';
    b.style.maxWidth = bw + 'px';
    if (pick.spot.tail) b.dataset.tail = pick.spot.tail;
    if (pick.spot.tail === 'right') {
      b.style.left = 'auto';
      b.style.right = (ow - bx - bw) + 'px';
    }
    b.innerHTML = (mobile ? '<b>' + esc(ch.star_name) + '</b>' : pulseAuthor(ch, true)) +
      '<span class="live-bubble-txt">' + esc(ch.content) + '</span>';
    displayedChats.add(pick.event.key);
    layer.appendChild(b);
    // Link the message to its moving source without changing the orbit transform.
    var orb = pick.target.el.querySelector('.star-orb');
    var flash = null;
    if (!prefersReduced && orb && orb.animate) {
      flash = orb.animate([
        { outline: '1px solid #fff0', outlineOffset: '1px' },
        { outline: '2px solid #fff', outlineOffset: '3px', offset: 0.24 },
        { outline: '1px solid #fff0', outlineOffset: '12px' }
      ], { duration: 820, easing: 'ease-out' });
    }

    var rec = { el: b, flash: flash, roomId: ridStr, x: bx, y: by, width: bw, createdAt: now };
    if (mobile) Object.assign(rec, {
      target: pick.target, originX: bx, originY: by, dx: bx - pick.target.px, dy: by - pick.target.py
    });
    activeBubbles.push(rec);
    setTimeout(function () {
      if (b.parentNode) b.parentNode.removeChild(b);
      var pos = activeBubbles.indexOf(rec);
      if (pos >= 0) activeBubbles.splice(pos, 1);
    }, BUBBLE_LIFE_MS);
  }

  /* ---------- 老板 vs 全员 KPI 拉锯战 + B站微信分享卡 + 实时应援墙 ---------- */
  var cinemaClips = [];
  var cinemaTotalCount = 0;
  var biliFilterSlug = 'all';
  var quickFormInited = false;
  var BILI_TV_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="3"/><path d="M8 3l3 4M16 3l-3 4"/><path d="M9 12v2M15 12v2"/></svg>';

  function fmtPlay(n) {
    var v = Number(n) || 0;
    if (v >= 10000) return (v / 10000).toFixed(1) + '万';
    if (v >= 1000) return (v / 1000).toFixed(1) + 'k';
    return v > 0 ? String(v) : '';
  }

  function openPhotoLightbox(opts) {
    var dlg = document.getElementById('familyDialog');
    if (!dlg) return;
    var img = document.getElementById('dialogImg');
    var ttl = document.getElementById('dialogTitle');
    var dl = document.getElementById('dialogDownload');
    var sl = document.getElementById('dialogStarLink');
    if (img) { img.classList.remove('enlarged'); img.src = opts.src; img.alt = opts.title || '大图预览'; }
    if (ttl) ttl.textContent = opts.title || '大图预览';
    if (dl) { dl.href = opts.downloadUrl || opts.src; dl.setAttribute('download', opts.filename || 'niuniu.jpg'); }
    if (sl) {
      if (opts.starHref) { sl.href = opts.starHref; sl.textContent = '逛 ' + (opts.starName || 'TA') + ' 主页'; sl.hidden = false; }
      else sl.hidden = true;
    }
    dlg.showModal();
  }

  function biliCardHtml(c) {
    var sn = c.star ? c.star.name.replace(/【牛牛】/g, '') : c.star_slug;
    var desc = (c.description && c.description.trim())
      ? c.description.trim()
      : ('UP主 ' + (c.author_nick || '水友') + ' 分享的 ' + sn + ' 精选切片，点击直接前往观看。');
    var playTxt = fmtPlay(c.play_count);
    var cover = c.cover_thumb_url || c.cover_preview_url || c.cover_url || ('/stars/' + encodeURIComponent(c.star_slug) + '/cover.jpg');
    var isBili = (c.platform || '').toLowerCase() === 'bilibili';
    return '<a class="bili-card" href="' + esc(c.url) + '" target="_blank" rel="noopener noreferrer">' +
      '<div class="bc-title">' + esc(c.title) + '</div>' +
      '<div class="bc-body">' +
        '<div class="bc-desc">' + esc(desc) + '</div>' +
        '<div class="bc-thumb">' +
          '<img src="' + esc(cover) + '" data-preview="' + esc(c.cover_preview_url || c.cover_url || '') + '" alt="' + esc(c.title) + '" loading="lazy" decoding="async">' +
          (c.duration ? '<span class="bc-dur">' + esc(c.duration) + '</span>' : '') +
        '</div>' +
      '</div>' +
      '<div class="bc-foot">' +
        '<span class="bc-brand">' +
          '<span class="bc-bili-tag">' + BILI_TV_SVG + (isBili ? '哔哩哔哩' : esc((c.platform || 'VIDEO').toUpperCase())) + '</span>' +
          '<span class="bc-star-pill">' + esc(sn) + '</span>' +
          '<span style="overflow:hidden;text-overflow:ellipsis">@' + esc(c.author_nick || 'UP主') + '</span>' +
        '</span>' +
        '<span class="bc-meta">' + (playTxt ? ('<span>' + esc(playTxt) + '播放</span>') : '') + ICO_UR + '</span>' +
      '</div>' +
    '</a>';
  }

  var selectedClipUrl = '';
  function renderBiliShareCards() {
    var stageEl = document.getElementById('cinemaStage');
    var filterEl = document.getElementById('biliFilterRow');
    var badgeEl = document.getElementById('cinemaNowBadge');
    if (!stageEl) return;

    if (biliFilterSlug !== 'all' && !cinemaClips.some(function (c) { return c.star_slug === biliFilterSlug; })) {
      biliFilterSlug = 'all';
      selectedClipUrl = '';
    }
    var list = biliFilterSlug === 'all'
      ? cinemaClips
      : cinemaClips.filter(function (c) { return c.star_slug === biliFilterSlug; });

    var clipsSig = sigOf([biliFilterSlug, cinemaTotalCount, list.slice(0, 6).map(function (c) {
      return [c.id || c.bvid || c.url, c.title, c.description, c.star_slug, c.url, c.play_count, c.cover_thumb_url || c.cover_preview_url || c.cover_url, c.duration, c.author_nick];
    })]);
    if (clipsSig && clipsSig === lastClipsSig) return;
    lastClipsSig = clipsSig;

    // 渲染主播筛选胶囊
    if (filterEl) {
      var pills = [{ slug: 'all', label: '全部精选' }];
      var seenSlug = {};
      starsData.forEach(function (s) {
        if (s.is_core || seenSlug[s.slug]) return;
        var has = cinemaClips.some(function (c) { return c.star_slug === s.slug; });
        if (has) {
          seenSlug[s.slug] = true;
          pills.push({ slug: s.slug, label: s.name.replace(/【牛牛】/g, '') });
        }
      });
      filterEl.innerHTML = pills.map(function (p) {
        return '<button type="button" class="bf-pill' + (p.slug === biliFilterSlug ? ' is-on' : '') + '" aria-pressed="' + (p.slug === biliFilterSlug) + '" data-bili-slug="' + esc(p.slug) + '">' + esc(p.label) + '</button>';
      }).join('');
      filterEl.onclick = function (e) {
        var btn = e.target.closest('[data-bili-slug]');
        if (!btn) return;
        selectedClipUrl = '';
        biliFilterSlug = btn.getAttribute('data-bili-slug') || 'all';
        renderBiliShareCards();
        var selected = filterEl.querySelector('[aria-pressed="true"]');
        if (selected) selected.focus({ preventScroll: true });
      };
    }

    if (badgeEl) {
      badgeEl.innerHTML = '<span class="dot"></span>全站已收录 ' + (cinemaTotalCount || cinemaClips.length) + ' 条切片';
    }

    if (!list.length) {
      stageEl.onclick = null;
      stageEl.innerHTML = '<div class="ef-empty" style="grid-column:1/-1">正在自动同步 B站最新切片，稍候刷新即可看到。</div>';
      return;
    }

    var picks = list.slice(0, 6);
    var index = Math.max(0, picks.findIndex(function (clip) { return clip.url === selectedClipUrl; }));
    var strip = picks.length > 1 ? '<div class="clip-strip" role="group" aria-label="切换精选切片">' +
      picks.map(function (clip, i) {
        var cover = clip.cover_thumb_url || clip.cover_preview_url || clip.cover_url ||
          '/stars/' + encodeURIComponent(clip.star_slug) + '/cover.jpg';
        return '<button type="button" data-pick="' + i + '" aria-pressed="' + (index === i) +
          '" title="' + esc(clip.title) + '"><img loading="lazy" src="' + esc(cover) +
          '" alt=""><span>' + esc(clip.title) + '</span></button>';
      }).join('') + '</div>' : '';
    stageEl.innerHTML = '<div class="screen" aria-live="polite">' + biliCardHtml(picks[index]) + '</div>' + strip;
    stageEl.onclick = function (event) {
      var btn = event.target.closest('[data-pick]');
      if (!btn) return;
      var next = Number(btn.dataset.pick);
      if (!picks[next] || next === index) return;
      index = next;
      selectedClipUrl = picks[next].url;
      stageEl.querySelector('.screen').innerHTML = biliCardHtml(picks[next]);
      stageEl.querySelectorAll('[data-pick]').forEach(function (el) {
        el.setAttribute('aria-pressed', String(el === btn));
      });
    };
  }

  /* 内容会随战报刷新，提示只在固定容器上绑定一次。 */
  var segBar = document.getElementById('revSegBar');
  var segHint = document.getElementById('segHoverHint');
  if (segBar && segHint) {
    var defaultHint = segHint.textContent;
    function showShare(e) {
      var cell = e.target.closest('[data-seg-info]');
      if (cell) segHint.textContent = cell.getAttribute('data-seg-info');
    }
    function clearShare() { segHint.textContent = defaultHint; }
    segBar.addEventListener('mouseover', showShare);
    segBar.addEventListener('focusin', showShare);
    segBar.addEventListener('mouseleave', clearShare);
    segBar.addEventListener('focusout', clearShare);
  }

  function playWallEffect(button, slug) {
    if (motionPaused || document.hidden || !button || !button.animate) return;
    var origin = button.getBoundingClientRect();
    if (origin.bottom < 0 || origin.top > window.innerHeight) return;
    var x = origin.left + origin.width / 2, y = origin.top + origin.height / 2;
    function launch(iconHtml, frames, duration) {
      var piece = document.createElement('span');
      piece.className = slug ? 'wall-flight is-plane' : 'wall-flight';
      piece.setAttribute('aria-hidden','true');
      piece.innerHTML = iconHtml;
      piece.style.left = x + 'px';
      piece.style.top = y + 'px';
      document.body.appendChild(piece);
      var flight = piece.animate(frames, { duration:duration, easing:'ease-out' });
      flight.onfinish = flight.oncancel = function () { piece.remove(); };
    }
    if (!slug) {
      for (var i = -2; i <= 2; i++) {
        launch(ICO_HEART, [
          {transform:'scale(.3)', opacity:0},
          {opacity:1, offset:.18},
          {transform:'translate(' + i*17 + 'px,' + (-64+Math.abs(i)*12) + 'px) scale(.85)',opacity:0}
        ], 540 + Math.abs(i)*60);
      }
      return;
    }
    var target = Array.from(document.querySelectorAll('#wallConstellation .wc-star')).find(function (el) { return el.dataset.slug === slug; });
    if (!target) return;
    var rect = (target.querySelector('img') || target).getBoundingClientRect();
    var dx = rect.left + rect.width / 2 - x, dy = Math.max(76,rect.top + rect.height/2) - y;
    var angle = Math.atan2(dy,dx) * 180 / Math.PI;
    launch(ICO_SEND, [
      {transform:'rotate(' + angle + 'deg) scale(.45)',opacity:0},
      {transform:'translate(' + (dx*.55-24) + 'px,' + (dy*.4) + 'px) rotate(' + angle + 'deg) scale(1.5)',opacity:1,offset:.47},
      {transform:'translate(' + dx + 'px,' + dy + 'px) rotate(' + (angle+18) + 'deg) scale(.6)',opacity:0}
    ], 790);
  }

  var wall = document.getElementById('wallFeed');
  var counter = document.getElementById('wallCount');
  var message = document.getElementById('wqfContent');
  var wallEpoch = 0;
  function countMessage() { if (counter) counter.textContent = message.value.length + ' / 140'; }
  if (message) message.addEventListener('input', countMessage);
  window.addEventListener('nn-member-change', function () {
    wallEpoch++;
    var feedback = document.getElementById('wqfFeedback');
    if (feedback) feedback.textContent = '';
    var status = document.getElementById('wallLikeStatus');
    if (status) status.textContent = '';
    if (wall) wall.querySelectorAll('.wn-like').forEach(function (btn) {
      btn.disabled = false;
      btn.classList.remove('liked');
    });
  });
  if (wall) wall.addEventListener('click', function (e) {
    var btn = e.target.closest('.wn-like');
    if (!btn || btn.disabled) return;
    var epoch = wallEpoch;
    var status = document.getElementById('wallLikeStatus');
    status.textContent = '';
    btn.disabled = true;
    fetch('/api/cosmos/wall/' + encodeURIComponent(btn.dataset.note) + '/like', {method:'POST'})
      .then(function (response) { return response.json().then(function (body) {
        if (!response.ok || !body.ok || !Number.isFinite(body.likes)) throw new Error(body.error || '点赞失败，请重试');
        if (wallEpoch !== epoch || !btn.isConnected) return;
        btn.innerHTML = ICO_HEART + '<span>' + body.likes + '</span>';
        btn.setAttribute('aria-label','点赞，已有 ' + body.likes + ' 个赞');
        btn.classList.add('liked');
        status.textContent = body.already ? '你已经赞过这条留言了' : '点赞成功';
        if (!body.already && btn.animate && !motionPaused) {
          playWallEffect(btn);
          btn.animate([{transform:'scale(1)'},{transform:'scale(1.45)'},{transform:'scale(1)'}],{duration:340});
        }
      }); })
      .catch(function (err) {
        if (epoch === wallEpoch) status.textContent = err.message || '网络异常，请重试';
      }).finally(function () { if (epoch === wallEpoch) btn.disabled = false; });
  });

  function renderHubAndFeed(stars, hl, tel, duel) {
    /* 0. 老板 vs 员工 KPI 实时拉锯战 */
    var duelHead = document.getElementById('duelHeadline');
    var duelBox = document.getElementById('bossDuelBox');
    var topStaffEl = document.getElementById('bentoTopStaff');
    if (duel) {
      if (duelHead) duelHead.textContent = duel.headline || '全员实时营业中';
      if (topStaffEl) {
        topStaffEl.textContent = (duel.staff && duel.staff.top && duel.staff.top.pct > 0)
          ? (duel.staff.top.name + ' · 占比 ' + duel.staff.top.pct.toFixed(1) + '%')
          : '蓄力中';
      }
      if (duelBox) {
        var hasData = !!duel.has_data;
        var pBehind = hasData ? (Number(duel.behind.pct) || 0) : 33.3;
        var pBoss = hasData ? (Number(duel.boss.pct) || 0) : 33.3;
        var pStaff = hasData ? (Number(duel.staff.pct) || 0) : 33.4;
        duelBox.innerHTML =
          '<div class="duel-bar">' +
            '<div class="duel-seg is-behind" style="width:' + pBehind.toFixed(1) + '%"></div>' +
            '<div class="duel-seg is-boss" style="width:' + pBoss.toFixed(1) + '%"></div>' +
            '<div class="duel-seg is-staff" style="width:' + pStaff.toFixed(1) + '%"></div>' +
          '</div>' +
          '<div class="duel-legend">' +
            '<div class="duel-leg-item"><span class="duel-leg-k"><i class="duel-leg-dot is-behind"></i>黑心大老板 · DANK1NG</span><span class="duel-leg-v">' + pBehind.toFixed(1) + '%</span></div>' +
            '<div class="duel-leg-item"><span class="duel-leg-k"><i class="duel-leg-dot is-boss"></i>牛牛老板 · 苏弟</span><span class="duel-leg-v">' + pBoss.toFixed(1) + '%</span></div>' +
            '<div class="duel-leg-item"><span class="duel-leg-k"><i class="duel-leg-dot is-staff"></i>牛牛 8 位主力员工</span><span class="duel-leg-v">' + pStaff.toFixed(1) + '%</span></div>' +
          '</div>';
      }
    }

    /* 1. 按今日热度占比排序（仅展示占比，不展示具体金额） */
    if (segBar) {
      var sortedByShare = stars.slice().sort(function (a, b) {
        return (Number(b.live && b.live.share_pct) || 0) - (Number(a.live && a.live.share_pct) || 0);
      });
      segBar.innerHTML = sortedByShare.map(function (s, idx) {
        var pct = Number(s.live && s.live.share_pct) || 0;
        var cls = idx === 0 && pct > 0 ? ' is-on' : '';
        var cn = s.name.replace(/【牛牛】/g, '');
        var infoTxt = cn + ' · 今日弹幕热度占比 ' + pct.toFixed(1) + '%';
        return '<a class="seg-cell' + cls + '" href="' + esc(starHref(s)) + '"' + (s.is_core ? ' target="_blank" rel="noopener noreferrer"' : '') +
          ' data-seg-info="' + esc(infoTxt) + '" aria-label="' + esc(infoTxt) + '">' +
          '<span>' + esc(cn) + '</span><span class="seg-track"><span class="seg-fill" style="width:' +
          Math.max(0, Math.min(100, pct)) + '%"></span></span><b>' + pct.toFixed(1) + '%</b></a>';
      }).join('');
    }

    /* 2. 全员头像直达条 */
    var familyRoster = document.getElementById('familyRoster');
    if (familyRoster) {
      familyRoster.innerHTML = stars.map(function (s) {
        var cn = s.name.replace(/【牛牛】/g, '');
        var ext = s.is_core ? ' target="_blank" rel="noopener noreferrer"' : '';
        return '<a class="fr-chip" href="' + esc(starHref(s)) + '"' + ext + '>' +
          '<img src="' + esc(s.avatar_proxy) + '" alt="' + esc(cn) + '" loading="lazy">' +
          '<span>' + esc(cn) + '</span>' +
        '</a>';
      }).join('');
    }

    /* 3. 双老板直通卡片 */
    var bossSplit = document.getElementById('bossSplit');
    var cores = stars.filter(function (s) { return s.is_core; });
    if (bossSplit) {
      bossSplit.innerHTML = cores.map(function (s) {
        var live = s.live && s.live.live_status === 'ON';
        return '<div class="boss-card">' +
          '<div class="boss-top">' +
            '<img src="' + esc(s.avatar_proxy) + '" alt="' + esc(s.name) + '" loading="lazy">' +
            '<div>' +
              '<div class="boss-name">' + esc(s.name) + ' <span class="badge ' + (live ? 'badge-ok' : '') + '"><span class="dot"></span>' + (live ? '直播中' : '休息中') + '</span></div>' +
              '<div class="boss-meta">' + esc(s.role) + ' · ' + esc(s.category) + ' · ROOM ' + esc(s.room_id) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="boss-stats">' +
            '<div class="boss-stat-box"><small>今日直播时长</small><strong>' + esc(fmtDur(s.live ? s.live.live_seconds : 0)) + '</strong></div>' +
            '<div class="boss-stat-box"><small>今日实时弹幕</small><strong>' + fmtInt(s.live ? s.live.chats : 0) + '</strong></div>' +
          '</div>' +
          '<div class="boss-acts">' +
            '<a class="btn btn-cta" href="' + esc(s.huya_url) + '" target="_blank" rel="noopener noreferrer">直达虎牙现场' + ICO_UR + '</a>' +
            '<a class="btn btn-outline" href="/data#/room/' + encodeURIComponent(s.room_id) + '">实时数据</a>' +
          '</div>' +
        '</div>';
      }).join('');
    }

    /* 4. [03] B站微信分享卡网格 + 画廊条 + 实时水友应援墙 */
    var clips = (hl && hl.clips) || [];
    var gal = (hl && hl.gallery) || [];
    var notes = (hl && hl.notes) || [];

    cinemaClips = clips;
    cinemaTotalCount = (hl && hl.clips_total) ? Number(hl.clips_total) : clips.length;
    renderBiliShareCards();

    var galStrip = document.getElementById('cinemaGalStrip');
    var galSig = sigOf(gal.slice(0, 6).map(function (g) {
      return [g.id, g.star_slug, g.title, g.thumb_url || g.preview_url || g.image_url];
    }));
    if (galStrip && (!galSig || galSig !== lastGalSig)) {
      lastGalSig = galSig;
      if (gal.length) {
        galStrip.innerHTML = gal.slice(0, 6).map(function (g, idx) {
          var sn = g.star ? g.star.name.replace(/【牛牛】/g, '') : g.star_slug;
          var thumbSrc = g.thumb_url || g.preview_url || g.image_url;
          return '<button type="button" class="cg-thumb" style="--order:' + (idx + 1) + '" data-gal-idx="' + idx + '" title="' + esc(sn + ' · ' + g.title) + '">' +
            '<img src="' + esc(thumbSrc) + '" data-preview="' + esc(g.preview_url || g.image_url || '') + '" alt="' + esc(g.title) + '" loading="lazy" decoding="async">' +
          '</button>';
        }).join('');
        galStrip.onclick = function (e) {
          var btn = e.target.closest('[data-gal-idx]');
          if (!btn) return;
          var item = gal[Number(btn.getAttribute('data-gal-idx'))];
          if (!item) return;
          var sn = item.star ? item.star.name.replace(/【牛牛】/g, '') : item.star_slug;
          openPhotoLightbox({
            src: item.preview_url || item.image_url,
            downloadUrl: item.image_url,
            title: sn + ' · ' + (item.title || '高清写真'),
            filename: (sn || 'niuniu') + '_' + item.id + (String(item.image_url || '').match(/\.(?:gif|png|webp|jpg|jpeg)(?:\?|$)/i)?.[0]?.split('?')[0] || '.jpg'),
            starHref: '/star/' + encodeURIComponent(item.star_slug) + '#/gallery',
            starName: sn,
          });
        };
      } else {
        galStrip.innerHTML = '<div class="ef-empty" style="grid-column:1/-1">高清写真与二创作品将实时展示</div>';
      }
    }

    var wallFeed = document.getElementById('wallFeed');
    var wallHint = document.getElementById('wallCountHint');
    var seenNoteKey = {};
    var displayNotes = (notes || []).slice().sort(function (a, b) {
      return (Number(b.created_at) || 0) - (Number(a.created_at) || 0);
    }).filter(function (n) {
      var k = String(n.star_slug || '') + '|' + String(n.nick || '').trim() + '|' + String(n.content || '').trim();
      if (seenNoteKey[k]) return false;
      seenNoteKey[k] = true;
      return true;
    });
    if (wallHint) wallHint.textContent = '展示最新 ' + displayNotes.length + ' 条应援';
    var wallSig = sigOf(displayNotes.map(function (n) {
      return [n.id, n.star_slug, n.nick, n.content, n.likes, n.member_verified, n.cosmetics];
    }));
    if (wallFeed && (!wallSig || wallSig !== lastWallSig)) {
      lastWallSig = wallSig;
      var noteRots = [-2.2, 1.6, -1.3, 2.3, -1.7, 1.3, -2.6, 1.9, -1.1, 2.1, -1.8, 1.5];
      wallFeed.innerHTML = displayNotes.length
        ? displayNotes.map(function (n, idx) {
            var sn = n.star ? n.star.name.replace(/【牛牛】/g, '') : n.star_slug;
            var col = WORLD_ACCENT[n.star_slug] || (n.star && n.star.accent_color) || '#FF6A1A';
            var likes = Number(n.likes) || 0;
            return '<article class="wall-note star-note" data-slug="' + esc(n.star_slug) + '" style="--wn-col:' + col + ';--wn-rot:' + noteRots[idx % noteRots.length] + 'deg"><a class="note-target" href="/star/' + encodeURIComponent(n.star_slug) + '#/wall">' +
              '<span class="sn-spark" aria-hidden="true">' + ICO_SPARK + '</span>' +
              '<div class="wall-note-txt">' + esc(n.content) + '</div>' +
              '<div class="wall-note-meta">' +
                '<span class="wall-note-star">' + (n.star ? '<img src="' + esc(n.star.avatar_proxy) + '" alt="">' : '') + '<em>致 ' + esc(sn) + '</em></span>' +
                '<span class="wn-by">' + decoratedNote(n) + (n.member_verified ? '<span class="wall-verified-badge" aria-label="已认证">' + ICO_CHECK + '</span>' : '') + '</span>' +
              '</div>' +
              '</a><button class="wn-like" type="button" data-note="' + esc(n.id) + '" aria-label="点赞，已有 ' + likes + ' 个赞">' + ICO_HEART + '<span>' + likes + '</span></button>' +
            '</article>';
          }).join('')
        : '<div class="ef-empty">在下方留下牛牛宇宙第一句应援留言吧！</div>';
      if (window.hpEnhance) window.hpEnhance(wallFeed);
    }

    // 快捷应援表单只初始化一次，防止 15s 刷新清空用户输入
    if (!quickFormInited) {
      var sel = document.getElementById('wqfStar');
      if (sel) {
        var planets = stars.filter(function (s) { return !s.is_core; });
        sel.innerHTML = planets.map(function (s) {
          return '<option value="' + esc(s.slug) + '">送给：' + esc(s.name.replace(/【牛牛】/g, '')) + '</option>';
        }).join('');
        sel.addEventListener('change', function () { sel.dataset.userPicked = '1'; });
        if (currentHomeStarSlug) {
          for (var si = 0; si < sel.options.length; si++) {
            if (sel.options[si].value === currentHomeStarSlug) { sel.value = currentHomeStarSlug; break; }
          }
        }
      }
      var nickInp = document.getElementById('wqfNick');
      var syncVerifiedNick = function (st) {
        var m = st && st.member;
        if (!nickInp) return;
        if (nickInp.value === nickInp.getAttribute('data-verified-nick')) nickInp.value = '';
        nickInp.removeAttribute('data-verified-nick');
        nickInp.placeholder = '你的水友昵称';
        if (!m || !m.huya_uid) return;
        var vNick = (m.huya_nick || m.display_name || m.username || '').trim();
        if (vNick && !nickInp.value.trim()) {
          nickInp.value = vNick;
          nickInp.setAttribute('data-verified-nick', vNick);
          nickInp.placeholder = '已认证水友：' + vNick;
        }
      };
      if (window.NNMemberUI) syncVerifiedNick(window.NNMemberUI.getState());
      window.addEventListener('nn-member-change', function (ev) { syncVerifiedNick(ev.detail); });
      var form = document.getElementById('quickWallForm');
      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var fb = document.getElementById('wqfFeedback');
          var btn = document.getElementById('wqfSubmitBtn');
          var slug = (document.getElementById('wqfStar') || {}).value || '';
          var nick = ((document.getElementById('wqfNick') || {}).value || '').trim();
          var content = ((document.getElementById('wqfContent') || {}).value || '').trim();
          if (!slug || !nick || content.length < 2) {
            if (fb) { fb.className = 'wqf-msg is-err'; fb.textContent = '请填好昵称并至少写 2 个字的应援哦'; }
            return;
          }
          var submitEpoch = wallEpoch;
          if (btn) btn.disabled = true;
          if (fb) { fb.className = 'wqf-msg'; fb.textContent = '正在发送…'; }
          fetch('/api/cosmos/submit/wall', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ star_slug: slug, nick: nick, content: content }),
          }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
            .then(function (res) {
              if (btn) btn.disabled = false;
              if (submitEpoch !== wallEpoch) return;
              if (res.ok && res.j.ok) {
                var published = res.j.status === 'approved';
                if (fb) { fb.className = 'wqf-msg'; fb.textContent = res.j.message || (published ? '应援已发布' : '应援已提交，等待审核'); }
                if (published && btn && btn.animate && !motionPaused) {
                  playWallEffect(btn, slug);
                  btn.animate([{transform:'translateY(0)'},{transform:'translateY(-7px)'},{transform:'translateY(0)'}],{duration:350});
                }
                var cInp = document.getElementById('wqfContent');
                if (cInp && cInp.value.trim() === content) { cInp.value = ''; countMessage(); }
                var wf = document.getElementById('wallFeed');
                if (wf) wf.scrollTop = 0;
                loadHome(false);
              } else {
                if (fb) { fb.className = 'wqf-msg is-err'; fb.textContent = (res.j && res.j.error) || '提交失败，请稍后重试'; }
              }
            }).catch(function () {
              if (btn) btn.disabled = false;
              if (submitEpoch !== wallEpoch) return;
              if (fb) { fb.className = 'wqf-msg is-err'; fb.textContent = '网络开小差了，请稍后重试'; }
            });
        });
      }
      quickFormInited = true;
    }
  }

  function renderTelemetry(t) {
    if (!t) return;
    var elRev = document.getElementById('tbRevenue');
    var elBentoRev = document.getElementById('bentoTotalRev');
    var elLive = document.getElementById('tbLive');
    var elChats = document.getElementById('tbChats');
    var elChamp = document.getElementById('tbChamp');
    var elSum = document.getElementById('stageLiveSummary');
    var elBadgeTxt = document.getElementById('tbLiveBadgeTxt');
    var elActive = document.getElementById('bentoActiveUsers');
    var elSub = document.getElementById('bentoSubText');

    var durStr = fmtDur(t.live_seconds, true);
    if (elRev) elRev.textContent = durStr;
    if (elBentoRev) elBentoRev.textContent = fmtInt(t.chats) + ' 条弹幕';
    if (elLive) elLive.textContent = (t.live_rooms || 0) + ' / ' + (t.total_rooms || 10);
    if (elChats) elChats.textContent = fmtInt(t.chats);
    if (elActive) elActive.textContent = fmtInt(t.active_users || 0);
    if (elChamp) elChamp.textContent = (t.top_room && t.top_room.share_pct > 0) ? (t.top_room.nick.replace(/【牛牛】/g, '') + ' · 占比 ' + Number(t.top_room.share_pct).toFixed(1) + '%') : '蓄力中';
    if (elSum) elSum.textContent = '当前 ' + (t.live_rooms || 0) + ' 位直播中 · 今日弹幕 ' + fmtInt(t.chats) + ' 条';
    if (elBadgeTxt) elBadgeTxt.textContent = (t.live_rooms || 0) + ' / ' + (t.total_rooms || 10) + ' 直播中';
    if (elSub) elSub.textContent = '10 间直播间累计开播 ' + durStr + ' · 活跃水友 ' + fmtInt(t.active_users || 0) + ' 人 · 进度条仅展示相对占比';
  }

  function renderSiteStats(st) {
    if (!st) return;
    var uv = Math.max(0, Number(st.total_uv) || 0);
    var todayUv = Math.max(0, Number(st.today_uv) || 0);
    var pv = Math.max(0, Number(st.total_pv) || 0);
    var elChip = document.getElementById('stageVisitTxt');
    var elVal = document.getElementById('tbVisitors');
    var elSub = document.getElementById('tbVisitorsSub');
    if (elChip) {
      elChip.textContent = uv > 0
        ? ('已有 ' + fmtInt(uv) + ' 人来过 · 今日 ' + fmtInt(todayUv) + ' 人')
        : '全站访客统计已开启';
    }
    if (elVal) elVal.textContent = fmtInt(uv) + ' 人';
    if (elSub) {
      elSub.textContent = '今日 +' + fmtInt(todayUv) + ' 位 · 累计 ' + fmtInt(pv) + ' 次访问';
    }
  }

  /* ---------- 全站 B站切片库弹窗 ---------- */
  var clipsDlg = document.getElementById('clipsDialog');
  var clipsModalGrid = document.getElementById('clipsModalGrid');
  var clipsModalStars = document.getElementById('clipsModalStars');
  var clipsModalSearch = document.getElementById('clipsModalSearch');
  var clipsModalSort = document.getElementById('clipsModalSort');
  var clipsModalTotal = document.getElementById('clipsModalTotal');
  var clipsModalStatus = document.getElementById('clipsModalStatus');
  var clipsModalMore = document.getElementById('clipsModalMore');
  var clipsModalBody = document.getElementById('clipsModalBody');
  var clipsState = { star: 'all', q: '', sort: 'latest', page: 1, limit: 24, total: 0, allTotal: 0, loaded: 0, counts: {}, loading: false, reqSeq: 0 };
  var clipsSearchTimer = null;

  function renderClipsModalStars() {
    if (!clipsModalStars) return;
    var allCnt = clipsState.allTotal || cinemaTotalCount || 0;
    var pills = [{ slug: 'all', label: '全部' + (allCnt ? (' ' + allCnt) : '') }];
    starsData.forEach(function (s) {
      if (s.is_core) return;
      var cnt = clipsState.counts[s.slug];
      if (cnt === undefined) cnt = (s.counts && s.counts.clips) || 0;
      var cn = s.name.replace(/【牛牛】/g, '');
      pills.push({ slug: s.slug, label: cn + (cnt > 0 ? (' ' + cnt) : '') });
    });
    clipsModalStars.innerHTML = pills.map(function (p) {
      return '<button type="button" class="bf-pill' + (p.slug === clipsState.star ? ' is-on' : '') + '" aria-pressed="' + (p.slug === clipsState.star) + '" data-cstar="' + esc(p.slug) + '">' + esc(p.label) + '</button>';
    }).join('');
  }

  function fetchAllClips(reset) {
    if (!clipsModalGrid) return;
    if (reset) {
      clipsState.page = 1;
      clipsState.loaded = 0;
      clipsModalGrid.innerHTML = '<div class="ef-empty" style="grid-column:1/-1">正在加载全站切片…</div>';
      if (clipsModalBody) clipsModalBody.scrollTop = 0;
    }
    clipsState.loading = true;
    var seq = ++clipsState.reqSeq;
    if (clipsModalMore) {
      clipsModalMore.disabled = true;
      clipsModalMore.textContent = '加载中…';
    }
    var qs = 'star=' + encodeURIComponent(clipsState.star) +
      '&q=' + encodeURIComponent(clipsState.q) +
      '&sort=' + encodeURIComponent(clipsState.sort) +
      '&page=' + clipsState.page +
      '&limit=' + clipsState.limit;
    fetch('/api/cosmos/clips?' + qs, { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (seq !== clipsState.reqSeq || !d) return;
        clipsState.loading = false;
        clipsState.total = Number(d.total) || 0;
        clipsState.allTotal = Number(d.all_total) || clipsState.total;
        if (d.counts_by_star) clipsState.counts = d.counts_by_star;
        renderClipsModalStars();
        var items = Array.isArray(d.items) ? d.items : [];
        if (reset) {
          clipsModalGrid.innerHTML = items.length
            ? items.map(biliCardHtml).join('')
            : '<div class="ef-empty" style="grid-column:1/-1">当前筛选条件下暂无匹配的切片，换个关键词或主播试试吧。</div>';
          clipsState.loaded = items.length;
        } else {
          clipsModalGrid.insertAdjacentHTML('beforeend', items.map(biliCardHtml).join(''));
          clipsState.loaded += items.length;
        }
        if (clipsModalTotal) {
          clipsModalTotal.textContent = '全站共 ' + fmtInt(clipsState.allTotal) + ' 条切片';
        }
        if (clipsModalStatus) {
          clipsModalStatus.textContent = clipsState.total > 0
            ? ('已展示 ' + fmtInt(clipsState.loaded) + ' / ' + fmtInt(clipsState.total) + ' 条')
            : '暂无匹配结果';
        }
        if (clipsModalMore) {
          clipsModalMore.hidden = !d.has_more;
          clipsModalMore.disabled = false;
          clipsModalMore.textContent = '加载更多切片';
        }
      })
      .catch(function () {
        if (seq !== clipsState.reqSeq) return;
        clipsState.loading = false;
        if (reset) {
          clipsModalGrid.innerHTML = '<div class="ef-empty" style="grid-column:1/-1">切片库加载失败，请稍后重试。</div>';
        }
        if (clipsModalMore) {
          clipsModalMore.disabled = false;
          clipsModalMore.textContent = '重试加载';
        }
      });
  }

  function openAllClipsModal(initialSlug) {
    if (!clipsDlg) return;
    clipsState.star = initialSlug || biliFilterSlug || 'all';
    clipsState.q = '';
    clipsState.sort = 'latest';
    if (clipsModalSearch) clipsModalSearch.value = '';
    if (clipsModalSort) {
      clipsModalSort.querySelectorAll('[data-csort]').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-csort') === 'latest');
        b.setAttribute('aria-pressed', String(b.getAttribute('data-csort') === 'latest'));
      });
    }
    renderClipsModalStars();
    clipsDlg.showModal();
    fetchAllClips(true);
  }

  var openClipsBtn = document.getElementById('openAllClipsBtn');
  if (openClipsBtn) {
    openClipsBtn.addEventListener('click', function () { openAllClipsModal(biliFilterSlug); });
  }
  var clipsDlgClose = document.getElementById('clipsDialogClose');
  if (clipsDlgClose && clipsDlg) {
    clipsDlgClose.addEventListener('click', function () { clipsDlg.close(); });
  }
  if (clipsDlg) {
    clipsDlg.addEventListener('click', function (e) { if (e.target === clipsDlg) clipsDlg.close(); });
  }
  if (clipsModalStars) {
    clipsModalStars.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-cstar]');
      if (!btn) return;
      var next = btn.getAttribute('data-cstar') || 'all';
      if (next === clipsState.star) return;
      clipsState.star = next;
      renderClipsModalStars();
      var selected = clipsModalStars.querySelector('[aria-pressed="true"]');
      if (selected) selected.focus({ preventScroll: true });
      fetchAllClips(true);
    });
  }
  if (clipsModalSort) {
    clipsModalSort.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-csort]');
      if (!btn) return;
      var next = btn.getAttribute('data-csort') || 'latest';
      if (next === clipsState.sort) return;
      clipsState.sort = next;
      clipsModalSort.querySelectorAll('[data-csort]').forEach(function (b) {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-pressed', String(b === btn));
      });
      fetchAllClips(true);
    });
  }
  if (clipsModalSearch) {
    clipsModalSearch.addEventListener('input', function () {
      var val = clipsModalSearch.value.trim();
      if (clipsSearchTimer) clearTimeout(clipsSearchTimer);
      clipsSearchTimer = setTimeout(function () {
        if (val === clipsState.q) return;
        clipsState.q = val;
        fetchAllClips(true);
      }, 260);
    });
  }
  if (clipsModalMore) {
    clipsModalMore.addEventListener('click', function () {
      if (clipsState.loading) return;
      clipsState.page += 1;
      fetchAllClips(false);
    });
  }

  /* ---------- 筛选控件 + 全家福弹窗 + ⌘K 快捷面板 ---------- */
  var tabBox = document.getElementById('worldFilterTabs');
  if (tabBox) {
    tabBox.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-wfilter]');
      if (!btn) return;
      worldFilter = btn.getAttribute('data-wfilter');
      tabBox.querySelectorAll('.seg-tab').forEach(function (b) {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-pressed', String(b === btn));
      });
      renderWorlds();
    });
  }
  var searchInp = document.getElementById('worldSearchInp');
  if (searchInp) {
    /* 搜索防抖：原来每次击键都整体重建 #worldsShowcase，
       在环形模式下会打断正在进行的拖动与惯性。 */
    var searchTimer = null;
    searchInp.addEventListener('input', function () {
      worldQuery = searchInp.value;
      if (searchTimer) clearTimeout(searchTimer);
      searchTimer = setTimeout(function () { searchTimer = null; renderWorlds(); }, 260);
    });
  }

  /* 浏览模式切换：星际探索（默认）/ 海报。两种模式共用同一份筛选与搜索状态，
     海报模式的 DOM 与行为完全沿用原有实现，不受影响。 */
  var modeTabs = document.getElementById('worldModeTabs');
  if (modeTabs) {
    modeTabs.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-wmode]');
      if (!btn || btn.getAttribute('data-wmode') === worldMode) return;
      worldMode = btn.getAttribute('data-wmode');
      modeTabs.querySelectorAll('.seg-tab').forEach(function (b) {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-pressed', String(b === btn));
      });
      renderWorlds();
    });
  }

  /* 环形模式：窗口尺寸变化时重算几何并重绘（theta 不动） */
  window.addEventListener('resize', function () {
    if (!ring.built || worldMode !== 'ring') return;
    if (ring.drag) {
      try { ring.stage.releasePointerCapture(ring.drag.id); } catch (_) {}
      ring.drag = null;
      ring.stage.classList.remove('is-drag');
      ring.mode = 'idle';
    }
    ringMeasure();
    ringRender();
  });

  /* 环形模式：后台标签页切回前台时恢复未完成的惯性/弹簧动画，防止停在半空禁用 hover */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || !ring.built) return;
    if (ring.mode === 'drag' && !ring.drag) {
      ring.pending = null;
      ringGoTo(Math.round(ring.theta / ring.STEP) * ring.STEP, 0);
      return;
    }
    if (ring.mode !== 'idle') ringKick();
  });

  /* 环形模式：尊重系统的「减少动态效果」偏好，并与站内的动效开关同步 */
  var ringMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function ringSyncReduce() {
    ring.reduce = !!(ringMq && ringMq.matches) || !!motionPaused;
    if (ring.reduce && ring.rot) ring.rot.style.translate = '';
    if (ring.reduce && (ring.mode === 'inertia' || ring.mode === 'spring')) {
      ring.pending = null; ring.spring = null;
      ringGoTo(Math.round(ring.theta / ring.STEP) * ring.STEP, 0);
    }
  }
  if (ringMq) {
    if (ringMq.addEventListener) ringMq.addEventListener('change', ringSyncReduce);
    else if (ringMq.addListener) ringMq.addListener(ringSyncReduce);
  }
  if (motionToggle) motionToggle.addEventListener('click', ringSyncReduce);
  ringSyncReduce();

  var bigPhoto = document.getElementById('dialogImg');
  if (bigPhoto) {
    bigPhoto.onclick = function (e) {
      var bounds = bigPhoto.getBoundingClientRect();
      var x = e.detail ? (e.clientX-bounds.left)/bounds.width : 0.5;
      var y = e.detail ? (e.clientY-bounds.top)/bounds.height : 0.5;
      var zoomed = bigPhoto.classList.toggle('enlarged');
      var viewer = bigPhoto.parentElement;
      viewer.scrollLeft = zoomed ? x * bigPhoto.offsetWidth - viewer.clientWidth / 2 : 0;
      viewer.scrollTop = zoomed ? y * bigPhoto.offsetHeight - viewer.clientHeight / 2 : 0;
    };
    bigPhoto.onkeydown = function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bigPhoto.click(); }
    };
  }
  var famDlg = document.getElementById('familyDialog');
  if (famDlg) {
    var openFamily = function () {
      openPhotoLightbox({ src: '/assets/niuniu-family.jpg', title: '牛牛传媒全员全家福', filename: '牛牛传媒全家福.jpg' });
    };
    var openBtn = document.getElementById('familyOpenLightbox');
    var photoBtn = document.getElementById('scrollPhotoBtn');
    var bc = document.getElementById('familyDialogClose');
    if (openBtn) openBtn.onclick = openFamily;
    if (photoBtn) photoBtn.onclick = openFamily;
    if (bc) bc.onclick = function () { famDlg.close(); };
    famDlg.addEventListener('click', function (e) { if (e.target === famDlg) famDlg.close(); });
  }

  var cmdDlg = document.getElementById('cmdDialog');
  var cmdInp = document.getElementById('cmdInput');
  var cmdList = document.getElementById('cmdList');
  var cmdBtn = document.getElementById('cmdOpenBtn');

  function renderCmdItems(q) {
    if (!cmdList) return;
    var kw = String(q || '').trim().toLowerCase();
    var quick = [
      { title: '同屏直播影院', sub: '多路直连虎牙直播流 · 自由分屏与混音', href: '/live-wall', badge: 'LIVE' },
      { title: '实时数据中心', sub: '总览 / 高光 / 对决与作息 / 晚报', href: '/data', badge: 'DATA' },
      { title: '高光名场面雷达', sub: '弹幕密度尖峰与 ±60s 现场回放', href: '/data#/highlights', badge: 'RADAR' },
      { title: '对决与作息矩阵', sub: '双主播同周期 PK 与 24 小时勤奋热力图', href: '/data#/arena', badge: 'PK' },
      { title: '欧非消费榜', sub: '水友实付产出与盲盒明细', href: '/data#/gifters', badge: 'RANK' },
      { title: '每日宇宙晚报', sub: '10 人日结头版与历史记忆快照', href: '/data#/digest', badge: 'DAILY' },
      { title: '我的账本与居民证', sub: '近 30 天记录 / 主星设置 / 隐私开关', href: '/data#/me', badge: 'ME' },
      { title: '牛币中心', sub: '账户余额 / 每日签到 / 装扮商城', href: '/wallet', badge: 'COIN' },
      { title: '居民认证考试', sub: '五级认证 / 粉丝画像 / 牛币与勋章奖励', href: '/exam', badge: 'EXAM' },
      { title: '水友协作后台', sub: '封面上传 / 审核 / 内容管理', href: '/admin', badge: 'ADMIN' },
    ];
    var html = '';
    starsData.forEach(function (s) {
      var cn = s.name.replace(/【牛牛】/g, '');
      var hay = (cn + ' ' + s.room_id + ' ' + (s.badge_name || '') + ' ' + (s.category || '')).toLowerCase();
      if (kw && hay.indexOf(kw) < 0) return;
      var ext = s.is_core ? ' target="_blank" rel="noopener noreferrer"' : '';
      html += '<a class="cmd-item" href="' + esc(starHref(s)) + '"' + ext + '>' +
        '<div class="cmd-item-l"><img src="' + esc(s.avatar_proxy) + '" alt=""><div><div class="cmd-item-t">' + esc(cn) + '</div><div class="cmd-item-s">' + esc(s.category) + ' · ROOM ' + esc(s.room_id) + (s.badge_name ? (' · ' + esc(s.badge_name)) : '') + '</div></div></div>' +
        '<span class="badge">' + (s.is_core ? '直达虎牙<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg>' : '专属主页<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg>') + '</span>' +
      '</a>';
    });
    quick.forEach(function (it) {
      if (kw && (it.title + ' ' + it.sub).toLowerCase().indexOf(kw) < 0) return;
      html += '<a class="cmd-item" href="' + esc(it.href) + '">' +
        '<div class="cmd-item-l"><div><div class="cmd-item-t">' + esc(it.title) + '</div><div class="cmd-item-s">' + esc(it.sub) + '</div></div></div>' +
        '<span class="badge">' + esc(it.badge) + '</span>' +
      '</a>';
    });
    cmdList.innerHTML = html || '<div style="padding:20px;text-align:center;color:var(--ink-3)">未找到匹配的主播或页面</div>';
  }
  function openCmd() {
    if (!cmdDlg) return;
    renderCmdItems('');
    cmdDlg.showModal();
    if (!motionPaused && cmdDlg.animate) {
      var anchor = (isMobView() ? mobCmdBtn : cmdBtn).getBoundingClientRect();
      var panel = cmdDlg.getBoundingClientRect();
      cmdDlg.animate([{ transformOrigin:'top right', transform:'translate(' + (anchor.right-panel.right) + 'px,' + (anchor.top-panel.top) + 'px) scale(.22,.08)', opacity:0 },
        {transformOrigin:'top right', transform:'none', opacity:1}], {duration:320, easing:'cubic-bezier(.2,.8,.24,1)'});
    }
    if (cmdInp) { cmdInp.value = ''; cmdInp.focus(); }
  }
  if (cmdBtn) cmdBtn.onclick = openCmd;
  var mobCmdBtn = document.getElementById('mobCmdBtn');
  if (mobCmdBtn) mobCmdBtn.onclick = openCmd;
  var shortcut = cmdBtn && cmdBtn.querySelector('.kbd');
  if (shortcut && !/Mac|iPhone|iPad/.test(navigator.platform)) shortcut.textContent = 'Ctrl K';

  if (cmdInp) cmdInp.addEventListener('input', function () { renderCmdItems(cmdInp.value); });
  if (cmdDlg) {
    cmdDlg.addEventListener('click', function (e) {
      if (e.target === cmdDlg || e.target.id === 'cmdCloseBtn') cmdDlg.close();
    });
    cmdDlg.addEventListener('keydown', function (e) {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        cmdDlg.close();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        var links = cmdList.querySelectorAll('a');
        if (!links.length) return;
        e.preventDefault();
        var idx = Array.prototype.indexOf.call(links, e.target);
        var next = idx + (e.key === 'ArrowDown' ? 1 : -1);
        if (next < 0 || next >= links.length) cmdInp.focus();
        else links[next].focus();
      } else if (e.key === 'Enter' && e.target === cmdInp && cmdList.querySelector('a')) {
        e.preventDefault();
        cmdList.querySelector('a').click();
      }
    });
  }
  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (cmdDlg && cmdDlg.open) cmdDlg.close();
      else openCmd();
    }
  });

  // Cap background draws independently from pointer input and card physics.
  var lastSkyDraw = 0;
  var stageVisible = true;
  var rafId = 0;
  function canRunLoop() {
    return !document.hidden && stageVisible && !motionPaused;
  }
  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }
  function ensureLoop() {
    if (!canRunLoop()) {
      stopLoop();
      return;
    }
    if (!rafId) {
      lastFrameMs = performance.now();
      lastSkyDraw = 0;
      rafId = requestAnimationFrame(loop);
    }
  }
  if (stage && 'IntersectionObserver' in window) {
    try {
      var stageIo = new IntersectionObserver(function (entries) {
        stageVisible = !!(entries[0] && entries[0].isIntersecting);
        stage.classList.toggle('offscreen', !stageVisible);
        ensureLoop();
      }, { threshold: 0.02 });
      stageIo.observe(stage);
    } catch (e) {}
  }
  document.addEventListener('visibilitychange', ensureLoop);

  function loop(now) {
    rafId = 0;
    if (!canRunLoop()) return;
    var dt = Math.min(60, Math.max(0, now - lastFrameMs));
    lastFrameMs = now;
    if (!lastSkyDraw || now - lastSkyDraw >= 1000 / 30 - 1) {
      var elapsed = lastSkyDraw ? Math.min(80, now - lastSkyDraw) : 0;
      renderCanvas(now, elapsed);
      if (!hoverSlowdown) positionNodes(elapsed);
      lastSkyDraw = now;
    }
    if (bgWrap && !prefersReduced && (Math.abs(targetPx-curPx) > .02 || Math.abs(targetPy-curPy) > .02)) {
      var ease = 1 - Math.pow(0.945, dt * 0.06);
      curPx += (targetPx - curPx) * ease; curPy += (targetPy - curPy) * ease;
      if (canvas) canvas.style.translate = (-curPx * 0.7) + 'px ' + (-curPy * 0.7) + 'px';
      bgWrap.style.transform = 'translate3d(' + curPx.toFixed(2) + 'px,' + curPy.toFixed(2) + 'px,0)';
    }
    rafId = requestAnimationFrame(loop);
  }
  if (motionPaused) renderCanvas(performance.now(), 0);
  ensureLoop();

  var selectedBuilder = '';
  function setupBuilderSky(list, contributors) {
    var sky = document.getElementById('builderSky');
    var toggle = document.getElementById('builderExpand');
    if (!sky || !toggle) return;
    sky.hidden = toggle.hidden = !contributors.length;
    if (!contributors.length) return;
    var index = Math.max(0, contributors.findIndex(function (c) { return c.name === selectedBuilder; }));
    var cards = list.querySelectorAll('.architect-card');
    sky.innerHTML = contributors.map(function (c, i) {
      var label = esc('@' + c.name);
      return '<button type="button" data-builder="' + i + '" title="' + label +
        '" aria-label="查看 ' + label + ' 的贡献"><img src="' + esc(c.avatar_proxy || '/assets/logo.png') +
        '" alt="" loading="lazy"><span>' + label + '</span></button>';
    }).join('');
    function show(expanded) {
      selectedBuilder = contributors[index].name;
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.textContent = expanded ? '收起名册' : '展开完整名册';
      list.classList.toggle('is-spotlight', !expanded);
      sky.querySelectorAll('button').forEach(function (button, i) {
        button.setAttribute('aria-pressed', String(!expanded && i === index));
      });
      cards.forEach(function (card, i) { card.hidden = !expanded && i !== index; });
      if (!expanded) list.setAttribute('aria-label', selectedBuilder + ' 的贡献');
      else list.setAttribute('aria-label', '完整建造者名册');
    }
    sky.onclick = function (event) {
      var button = event.target.closest('[data-builder]');
      if (!button) return;
      index = Number(button.dataset.builder);
      show(false);
    };
    toggle.onclick = function () { show(toggle.getAttribute('aria-expanded') !== 'true'); };
    show(toggle.getAttribute('aria-expanded') === 'true');
  }

  function renderBuilders(contributors, stars) {
    var listEl = document.getElementById('buildersList');
    var hintEl = document.getElementById('buildersCountHint');
    var badgeEl = document.getElementById('claimProgressBadge');
    var fillEl = document.getElementById('claimBarFill');
    var rosterEl = document.getElementById('claimRoster');

    if (hintEl) {
      hintEl.textContent = '共 ' + contributors.length + ' 位 · 点头像看贡献';
    }
    var buildersSig = sigOf((contributors || []).map(function (c) {
      return [
        c.name, c.contributions, c.role, c.note, c.is_founder, c.link_label, c.link_label_2, c.html_url, c.link_url_2, c.github_url, c.avatar_proxy,
        (c.stars || []).map(function (s) { return s.slug; }),
      ];
    }));
    if (listEl && (!buildersSig || buildersSig !== lastBuildersSig)) {
      lastBuildersSig = buildersSig;
      if (!contributors.length) {
        listEl.innerHTML = '<div class="arch-empty">建造者名册同步中…</div>';
      } else {
        listEl.innerHTML = contributors.map(function (c, idx) {
          var rankNum = String(idx + 1).padStart(2, '0');
          var stList = Array.isArray(c.stars) ? c.stars : [];
          var planetChips = '';
          if (stList.length) {
            planetChips = stList.map(function (st) {
              return '<a class="arch-planet" style="--pl:' + esc(st.accent_color || '#FF6A1A') + '" href="/star/' + encodeURIComponent(st.slug) + '"><i></i>' + esc(String(st.name).replace(/【牛牛】/g, '')) + '</a>';
            }).join('');
          } else if (c.is_founder) {
            planetChips = '<span class="arch-planet is-foundation" style="--pl:#C8963E"><i></i>宇宙底座</span>';
          } else if (/UI|主站|视觉|设计/i.test((c.role || '') + (c.note || ''))) {
            planetChips = '<span class="arch-planet is-foundation" style="--pl:#5B6CFF"><i></i>主站与界面</span>';
          } else {
            planetChips = '<span class="arch-planet is-foundation" style="--pl:#8A8F98"><i></i>社区共建</span>';
          }
          var mainUrl = c.html_url || '';
          var linkCls = function (u) {
            return /bilibili\.com|b23\.tv/i.test(u) ? ' is-bili' : (/douyin\.com/i.test(u) ? ' is-douyin' : '');
          };
          var linkText = function (u, lb) {
            return lb || (/bilibili\.com|b23\.tv/i.test(u) ? 'B站' : (/douyin\.com/i.test(u) ? '抖音' : (/github\.com/i.test(u) ? 'GitHub' : '主页')));
          };
          var linkBtns = '';
          if (mainUrl) linkBtns += '<a class="arch-link' + linkCls(mainUrl) + '" href="' + esc(mainUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(c.link_label || linkText(mainUrl)) + ICO_UR + '</a>';
          if (c.link_url_2 && c.link_url_2 !== mainUrl) linkBtns += '<a class="arch-link' + linkCls(c.link_url_2) + '" href="' + esc(c.link_url_2) + '" target="_blank" rel="noopener noreferrer">' + esc(linkText(c.link_url_2, c.link_label_2)) + ICO_UR + '</a>';
          if (c.github_url && !/github\.com/i.test(mainUrl) && !/github\.com/i.test(c.link_url_2 || '')) linkBtns += '<a class="arch-link" href="' + esc(c.github_url) + '" target="_blank" rel="noopener noreferrer">GitHub' + ICO_UR + '</a>';
          var av = '<img src="' + esc(c.avatar_proxy || '/assets/logo.png') + '" alt="' + esc(c.name) + '" loading="lazy" width="48" height="48">';
          var avWrap = mainUrl
            ? '<a class="arch-av" href="' + esc(mainUrl) + '" target="_blank" rel="noopener noreferrer">' + av + '</a>'
            : '<div class="arch-av">' + av + '</div>';
          var nameHtml = mainUrl
            ? '<a class="arch-name" href="' + esc(mainUrl) + '" target="_blank" rel="noopener noreferrer">@' + esc(c.name) + '</a>'
            : '<span class="arch-name">@' + esc(c.name) + '</span>';
          var commits = c.contributions > 0 ? (fmtInt(c.contributions) + ' <small>commits</small>') : '社区 <small>贡献</small>';
          var copyBtn = '<button type="button" class="arch-copy" data-copy="@' + esc(c.name) + '" aria-label="复制 @' + esc(c.name) + '" title="复制昵称"><span class="ac-ic">⧉</span></button>';
          return '<article class="architect-card' + (c.is_founder ? ' is-founder' : '') + '" style="--arch-i:' + idx + '">' +
            '<div class="arch-top">' +
              '<span class="arch-rank mono">#' + rankNum + '</span>' +
              avWrap +
              '<div class="arch-meta">' +
                '<div class="arch-name-row">' + nameHtml + copyBtn + (c.is_founder ? '<span class="arch-crown">总建筑师</span>' : '') + '</div>' +
                '<div class="arch-role">' + esc(c.role || '社区共建者') + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="arch-built"><span class="arch-built-k">建造了</span><div class="arch-planets">' + planetChips + '</div></div>' +
            (c.note ? '<p class="arch-note">' + esc(c.note) + '</p>' : '') +
            '<div class="arch-foot">' +
              '<span class="arch-commits mono">' + commits + '</span>' +
              '<div class="arch-links">' + linkBtns + '</div>' +
            '</div>' +
          '</article>';
        }).join('');
        if (window.hpEnhance) window.hpEnhance(listEl);
      }
      setupBuilderSky(listEl, contributors);
    }

    var planets = (stars || []).filter(function (s) { return !s.is_core; });
    var getStarBuilders = function (s) {
      return Array.isArray(s.builders) && s.builders.length ? s.builders : (s.builder ? [s.builder] : []);
    };
    var claimed = planets.filter(function (s) { return getStarBuilders(s).length > 0; });
    if (badgeEl) badgeEl.textContent = claimed.length + ' / ' + planets.length + ' 已共建';
    if (badgeEl) {
      badgeEl.style.setProperty('--filled', (claimed.length / Math.max(1, planets.length) * 360) + 'deg');
      badgeEl.style.setProperty('--step', (360 / Math.max(1, planets.length)) + 'deg');
    }
    if (fillEl) fillEl.style.width = Math.max(0, Math.round((claimed.length / Math.max(1, planets.length)) * 100)) + '%';
    var rosterSig = sigOf(planets.map(function (s) {
      var bl = getStarBuilders(s);
      return [s.slug, s.name, s.card_accent_color || s.accent_color || '', bl.map(function (b) { return b.name; })];
    }));
    if (rosterEl && (!rosterSig || rosterSig !== lastRosterSig)) {
      lastRosterSig = rosterSig;
      rosterEl.innerHTML = planets.map(function (s) {
        var cn = s.name.replace(/【牛牛】/g, '');
        var bl = getStarBuilders(s);
        var hasBuilder = bl.length > 0;
        var href = hasBuilder ? ('/star/' + encodeURIComponent(s.slug)) : 'https://github.com/Soonkeira/niuniuweb/blob/main/CONTRIBUTING.md';
        var ext = hasBuilder ? '' : ' target="_blank" rel="noopener noreferrer"';
        var col = s.card_accent_color || WORLD_ACCENT[s.slug] || s.accent_color || '#18181B';
        var people = bl.map(function (b) { return b.name; }).join('、');
        var stack = bl.length > 1 ? '<span class="builder-stack" aria-hidden="true">' + bl.slice(0,3).map(function (b) {
          var person = (contributors || []).find(function (p) { return p.name === b.name; });
          return person && person.avatar_proxy ? '<img alt="" loading="lazy" src="' + esc(person.avatar_proxy) + '">' :
            '<i>' + esc(Array.from(b.name || '星')[0]) + '</i>';
        }).join('') + '</span>' : '';
        var rightTxt = !hasBuilder ? '待共建' : (bl.length === 1 ? ('@' + bl[0].name) : (bl.length + ' 人共建'));
        return '<a class="claim-item' + (hasBuilder ? ' is-claimed' : '') + '" style="--cl-col:' + esc(col) + '" href="' + esc(href) + '"' + ext + '>' +
          '<span class="cl-l"><i class="cl-dot" aria-hidden="true"></i><b>' + esc(cn) + '</b></span>' +
          '<span class="cl-r" title="' + esc(people) + '">' + stack + esc(rightTxt) + '</span>' +
        '</a>';
      }).join('');
    }
  }

  var SITE_NOTICE_DISMISS_KEY = 'nncm_site_notice_dismissed_v1';
  function safeNoticeUrl(raw) {
    var s = String(raw || '').trim();
    return /^(#|\/(?!\/)|https?:\/\/)/i.test(s) ? s : '';
  }
  function isSameNoticeTarget(href) {
    if (!href || href.charAt(0) !== '/' || href.charAt(1) === '/') return false;
    var parts = href.split('#');
    var targetPath = parts[0].split('?')[0].replace(/\/+$/, '') || '/';
    var curPath = String((location && location.pathname) || '/').replace(/\/+$/, '') || '/';
    if (targetPath !== curPath) return false;
    return !parts[1];
  }
  function renderSiteNotice(notice) {
    var el = document.getElementById('siteNoticeBar');
    if (!el) return;
    if (!notice || !notice.enabled || !notice.text) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    var ver = String(notice.updated_at || notice.text);
    if (notice.dismissible !== false) {
      try {
        if (localStorage.getItem(SITE_NOTICE_DISMISS_KEY) === ver) {
          el.hidden = true;
          el.innerHTML = '';
          return;
        }
      } catch (e) {}
    }
    var tone = notice.tone === 'warn' || notice.tone === 'alert' ? notice.tone : 'info';
    var href = safeNoticeUrl(notice.link);
    var showLink = !!(href && !isSameNoticeTarget(href));
    var isExt = /^https?:\/\//i.test(href);
    el.className = 'site-notice-bar is-' + tone;
    el.innerHTML =
      '<div class="site-notice-in">' +
        '<div class="site-notice-body">' +
          '<span class="site-notice-tag">' + esc(notice.tag || '全站公告') + '</span>' +
          '<span class="site-notice-text" title="' + esc(notice.text) + '">' + esc(notice.text) + '</span>' +
        '</div>' +
        '<div class="site-notice-acts">' +
          (showLink ? ('<a class="site-notice-link" href="' + esc(href) + '"' + (isExt ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + esc(notice.link_text || '查看详情') + ' ↗</a>') : '') +
          (notice.dismissible !== false ? '<button type="button" class="site-notice-close" id="siteNoticeCloseBtn" aria-label="关闭公告" title="关闭公告">' + ICO_CLOSE + '</button>' : '') +
        '</div>' +
      '</div>';
    el.hidden = false;
    var btn = document.getElementById('siteNoticeCloseBtn');
    if (btn) {
      btn.onclick = function () {
        el.hidden = true;
        try { localStorage.setItem(SITE_NOTICE_DISMISS_KEY, ver); } catch (e) {}
      };
    }
  }

  function clearHomeLoadError() {
    var box = document.getElementById('worldsShowcase') || document.getElementById('mainStart');
    if (box && box.querySelector) {
      var prev = box.querySelector('.nn-net-error');
      if (prev && prev.parentNode) prev.parentNode.removeChild(prev);
    }
  }

  function showHomeLoadError() {
    var sumEl = document.getElementById('stageLiveSummary');
    if (sumEl && !starsData.length) sumEl.textContent = '实时数据暂时无法连接，请检查网络后重试';
    var box = document.getElementById('worldsShowcase') || document.getElementById('mainStart');
    if (!box) return;
    var msg = '首页实时数据加载失败，请检查网络后重试';
    if (window.NNCore && typeof window.NNCore.showNetError === 'function') {
      window.NNCore.showNetError(box, msg, function () { loadHome(true); });
      return;
    }
    clearHomeLoadError();
    var el = document.createElement('div');
    el.className = 'nn-net-error';
    el.setAttribute('role', 'alert');
    var txt = document.createElement('span');
    txt.textContent = msg;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-cta';
    btn.textContent = '重新加载';
    btn.addEventListener('click', function () {
      if (el.parentNode) el.parentNode.removeChild(el);
      loadHome(true);
    });
    el.appendChild(txt);
    el.appendChild(btn);
    if (box.prepend) box.prepend(el);
    else box.appendChild(el);
  }

  function loadHome(initial) {
    if (initial) window.__COSMOS_HOME_STATE = 'loading';
    var reqP = (initial && window.__COSMOS_PREFETCH__) ? window.__COSMOS_PREFETCH__ : fetch('/api/cosmos/home', { cache: 'no-store' });
    if (initial) window.__COSMOS_PREFETCH__ = null;
    reqP
      .then(function (r) {
        if (!r || (typeof r.ok === 'boolean' && !r.ok)) throw new Error('HTTP ' + (r ? r.status : 0));
        return r.json();
      })
      .then(function (d) {
        if (!d || !Array.isArray(d.stars)) {
          if (initial && window.__COSMOS_HOME_STATE === 'loading') {
            window.__COSMOS_HOME_STATE = 'error';
            try { window.dispatchEvent(new CustomEvent('cosmos:error')); } catch (e) {}
            if (!starsData.length) showHomeLoadError();
          }
          return;
        }
        clearHomeLoadError();
        starsData = d.stars;
        highlightsData = d.highlights;
        window.__COSMOS_HOME_STATE = 'loaded';
        window.__COSMOS_LAST_DATA = d;
        try { window.dispatchEvent(new CustomEvent('cosmos:data', { detail: d })); } catch (e) {}
        renderTelemetry(d.telemetry);
        renderSiteStats(d.site_stats);
        renderSiteNotice(d.site_notice);
        if (initial || !nodeEls.length) {
          buildOrrery(starsData);
          buildMobileCosmos(starsData);
        } else {
          var bySlug = {};
          starsData.forEach(function (s) { bySlug[s.slug] = s; });
          nodeEls.forEach(function (item) {
            var next = bySlug[item.star.slug];
            if (!next) return;
            var wasLive = !!(item.star.live && item.star.live.live_status === 'ON');
            var nowLive = !!(next.live && next.live.live_status === 'ON');
            item.star = next;
            if (wasLive === nowLive) return;
            item.el.classList.toggle('is-live', nowLive);
            var orb = item.el.querySelector('.star-orb');
            if (orb) {
              if (nowLive) {
                if (!orb.querySelector('.star-live-ring')) {
                  var ring = document.createElement('span');
                  ring.className = 'star-live-ring';
                  ring.setAttribute('aria-hidden', 'true');
                  orb.appendChild(ring);
                }
              } else {
                orb.querySelectorAll('.star-live-ring').forEach(function (el) { el.remove(); });
              }
            }
            if (focusSlug === next.slug) showStarPopover(item);
          });
        }
        renderHubAndFeed(starsData, highlightsData, d.telemetry, d.boss_duel);
        renderWorlds({ background: !initial });
        renderBuilders(d.contributors || [], starsData);
        updatePulseFeed(d.pulse, d);
      })
      .catch(function () {
        if (initial && window.__COSMOS_HOME_STATE === 'loading') {
          window.__COSMOS_HOME_STATE = 'error';
          try { window.dispatchEvent(new CustomEvent('cosmos:error')); } catch (e) {}
          if (!starsData.length) showHomeLoadError();
        }
      });
  }

  document.addEventListener('error', function (e) {
    var img = e.target;
    if (!img || img.tagName !== 'IMG') return;
    var src = img.getAttribute('src') || '';
    if (src.indexOf('/api/gh-avatar/') === 0) { img.src = '/assets/logo.png'; return; }
    if (img.dataset.preview && src !== img.dataset.preview) {
      img.src = img.dataset.preview;
      delete img.dataset.preview;
      return;
    }
    if (src.indexOf('/api/bili-cover') < 0) return;
    var tries = Number(img.dataset.retry || 0);
    if (tries < 2) {
      img.dataset.retry = String(tries + 1);
      var base = src.replace(/[&?]_r=\d+/, '');
      var sep = base.indexOf('?') >= 0 ? '&' : '?';
      setTimeout(function () { img.src = base + sep + '_r=' + (tries + 1); }, tries === 0 ? 800 : 2000);
    }
  }, true);

  if (window.NNCore && typeof window.NNCore.reportVisit === 'function') window.NNCore.reportVisit();
  window.addEventListener('nn-member-change', function (ev) { syncHomeStarState(ev && ev.detail); });
  if (window.NNMemberUI) {
    var initP = window.NNMemberUI.init({ mount: '#memberNavSlot' });
    if (initP && typeof initP.then === 'function') initP.then(syncHomeStarState);
  }
  loadHome(true);
  setInterval(function () { if (!document.hidden) loadHome(false); }, 30000);
})();
