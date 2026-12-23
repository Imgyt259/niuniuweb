/* 牛牛宇宙 · 宽幅 Bento × New Swiss 旗舰主页交互引擎（60fps 星环 + 微遥测分段条 + Medusa 筛选 + ⌘K 命令面板） */
(function () {
  'use strict';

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
  var orbitOffset = 0;
  var lastFrameMs = performance.now();
  var popoverHideTimer = null;

  var worldFilter = 'all';
  var worldQuery = '';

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
  function pulseAuthor(n){
    var frame=cosmeticClass(n.cosmetics,'frame'),nick=cosmeticClass(n.cosmetics,'nickname');
    var label=esc(n.nick||'神秘水友'),first=esc(Array.from(n.nick||'牛')[0]||'牛');
    var avatar=typeof n.avatar==='string'&&n.avatar.startsWith('/api/avatar?u=')?'<img src="'+esc(n.avatar)+'" alt="" loading="lazy" decoding="async" onerror="this.remove()">':'';
    return '<span class="pulse-author">'+(frame?'<span class="nnc-wall-avatar'+frame+'">'+first+avatar+'</span>':'')+'<b class="'+nick+'">'+label+'</b></span>';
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

  function syncMotionUi() {
    if (!stage || !motionLabel || !motionIcon) return;
    stage.classList.toggle('is-paused', motionPaused);
    motionIcon.textContent = motionPaused ? '▶' : '⏸';
    motionLabel.textContent = motionPaused ? '恢复动效' : '暂停动效';
    if (motionToggle) motionToggle.setAttribute('aria-label', motionLabel.textContent);
  }
  if (motionToggle) {
    motionToggle.addEventListener('click', function () { motionPaused = !motionPaused; syncMotionUi(); });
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

  /* ---------- 60fps Canvas 星空 + 流星 ---------- */
  var ctx = canvas ? canvas.getContext('2d') : null;
  var cw = 0, ch = 0, dpr = 1;
  var particles = [];
  var meteors = [];
  var nextMeteorAt = performance.now() + 2200;

  function resizeCanvas() {
    if (!canvas || !stage) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = stage.clientWidth; ch = stage.clientHeight;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var cnt = cw < 720 ? 48 : 110;
    particles = [];
    for (var i = 0; i < cnt; i++) {
      var warm = Math.random() < 0.4;
      particles.push({
        x: Math.random() * cw, y: Math.random() * ch, r: 0.7 + Math.random() * 1.9,
        baseA: 0.28 + Math.random() * 0.62, phase: Math.random() * Math.PI * 2,
        tw: 0.0012 + Math.random() * 0.0026, vx: (Math.random() - 0.5) * 0.08, vy: -0.05 - Math.random() * 0.1,
        col: warm ? '255,232,190' : '255,255,255',
      });
    }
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
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      if (!motionPaused) {
        p.x += p.vx * (dt * 0.06); p.y += p.vy * (dt * 0.06);
        if (p.y < -6) { p.y = ch + 6; p.x = Math.random() * cw; }
        if (p.x < -6) p.x = cw + 6;
        if (p.x > cw + 6) p.x = -6;
      }
      var a = p.baseA * (0.55 + 0.45 * Math.sin(p.phase + now * p.tw));
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + p.col + ',' + a.toFixed(3) + ')'; ctx.fill();
    }
    if (!motionPaused && now >= nextMeteorAt && meteors.length < 2) spawnMeteor(now);
    for (var m = meteors.length - 1; m >= 0; m--) {
      var mt = meteors[m];
      if (!motionPaused) { mt.x += mt.vx; mt.y += mt.vy; mt.life++; }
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
  function measureOrrery() {
    if (!orreryWrap) return;
    ow = orreryWrap.clientWidth || 1000; oh = orreryWrap.clientHeight || 520;
    if (orrerySvg) {
      orrerySvg.setAttribute('preserveAspectRatio', isMobView() ? 'none' : 'xMidYMid meet');
    }
  }
  measureOrrery();
  window.addEventListener('resize', measureOrrery);

  function positionNodes(dt) {
    if (!nodeEls.length) return;
    if (!motionPaused) orbitOffset += dt * (hoverSlowdown ? 0.12 : 1.0);
    var corePhase = orbitOffset * 0.00024;
    var mob = isMobView();
    var coreRx = mob ? 0.145 : 0.072;
    var coreRy = mob ? 0.088 : 0.056;
    for (var i = 0; i < nodeEls.length; i++) {
      var item = nodeEls[i];
      var x, y;
      if (item.isCore) {
        var ca = item.baseAngle + corePhase;
        x = ow * (0.5 + Math.cos(ca) * coreRx); y = oh * (0.5 + Math.sin(ca) * coreRy);
      } else {
        var a = item.baseAngle + orbitOffset * item.speed;
        var rx = mob ? Math.min(0.43, item.rx * 1.04) : item.rx;
        var ry = mob ? Math.min(0.44, item.ry * 1.12) : item.ry;
        x = ow * (0.5 + Math.cos(a) * rx); y = oh * (0.5 + Math.sin(a) * ry);
      }
      item.px = x; item.py = y;
      item.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) translate(-50%,-50%)';
    }
  }

  function highlightOrbit(tier) {
    document.querySelectorAll('.orbit-track').forEach(function (el) {
      el.classList.toggle('is-hot', Number(el.getAttribute('data-tier')) === Number(tier));
    });
  }

  function showStarPopover(item) {
    if (!starPopover || !orreryWrap) return;
    if (popoverHideTimer) { clearTimeout(popoverHideTimer); popoverHideTimer = null; }
    var s = item.star;
    hoverSlowdown = true;
    highlightOrbit(s.orbit_tier);
    nodeEls.forEach(function (n) { n.el.classList.toggle('is-active', n.star.slug === s.slug); });

    var liveOn = s.live && s.live.live_status === 'ON';
    var ctaText = s.is_core ? '直达虎牙现场<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg>' : '进入专属主页<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg>';
    var ctaAttr = s.is_core ? ' target="_blank" rel="noopener noreferrer"' : '';
    var subText = (s.role || '') + (s.category ? ' · ' + s.category : '') + (s.badge_name ? ' · 粉丝牌 ' + s.badge_name : '');

    starPopover.innerHTML =
      '<div class="sc-core">' +
        '<div class="sc-top">' +
          '<img src="' + esc(s.avatar_proxy) + '" alt="' + esc(s.name) + '">' +
          '<div style="flex:1;min-width:0">' +
            '<div class="sc-name">' + esc(s.name.replace(/【牛牛】/g, '')) + (liveOn ? '<span class="badge badge-ok"><span class="dot"></span>LIVE</span>' : '') + '</div>' +
            '<div class="sc-role">虎牙房间 ' + esc(s.room_id) + '</div>' +
          '</div>' +
          (isMobView() ? '<button type="button" class="btn btn-outline" id="scMobClose" style="padding:3px 8px;font-size:12px" aria-label="关闭">✕</button>' : '') +
        '</div>' +
        '<div class="sc-tag">' + esc(subText) + '</div>' +
        '<div class="sc-metrics">' +
          '<div><div class="sc-mk">今日直播时长</div><div class="sc-mv">' + fmtDur(s.live ? s.live.live_seconds : 0) + '</div></div>' +
          '<div><div class="sc-mk">今日弹幕</div><div class="sc-mv">' + fmtInt(s.live ? s.live.chats : 0) + '</div></div>' +
        '</div>' +
        '<div class="sc-acts">' +
          '<a class="btn btn-cta" href="' + esc(starHref(s)) + '"' + ctaAttr + '>' + ctaText + '</a>' +
          '<a class="btn btn-outline" href="/data#/room/' + encodeURIComponent(s.room_id) + '">数据</a>' +
        '</div>' +
      '</div>';

    starPopover.hidden = false;
    var popW = starPopover.offsetWidth || 296, popH = starPopover.offsetHeight || 200;
    var left, top;
    if (isMobView()) {
      starPopover.style.transform = '';
      var cBtn = document.getElementById('scMobClose');
      if (cBtn) cBtn.onclick = function (e) { e.preventDefault(); e.stopPropagation(); hidePopoverNow(); };
    } else {
      left = item.px > ow * 0.56 ? (item.px - popW - 44) : (item.px + 44);
      top = item.py - popH * 0.45;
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

  function buildOrrery(stars) {
    if (!orreryNodes) return;
    orreryNodes.innerHTML = ''; nodeEls = []; measureOrrery();
    stars.forEach(function (s) {
      var a = document.createElement('a');
      a.className = 'star-node' + (s.is_core ? ' is-core' : '');
      a.href = starHref(s);
      if (s.is_core) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      a.style.setProperty('--star-col', s.accent_color || '#FF6A1A');
      var liveOn = s.live && s.live.live_status === 'ON';
      a.innerHTML =
        '<div class="star-orb">' +
          (s.is_core ? '<span class="star-core-badge">' + esc(s.role) + '<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg></span>' : '') +
          '<img src="' + esc(s.avatar_proxy) + '" alt="' + esc(s.name) + '" width="' + (s.is_core ? 74 : 52) + '" height="' + (s.is_core ? 74 : 52) + '">' +
          (liveOn ? '<span class="star-live-ring" aria-hidden="true"></span><span class="star-live-tag">LIVE</span>' : '') +
        '</div>' +
        '<span class="star-label"><i class="dot" aria-hidden="true"></i><span>' + esc(s.name.replace(/【牛牛】/g, '')) + '</span></span>';
      var t = TIERS[s.orbit_tier] || TIERS[1];
      var item = { star: s, el: a, isCore: !!s.is_core, baseAngle: (Number(s.orbit_angle) || 0) * Math.PI / 180, rx: t.rx, ry: t.ry, speed: t.speed, px: ow * 0.5, py: oh * 0.5 };
      a.addEventListener('pointerenter', function (ev) { if (ev.pointerType !== 'touch') showStarPopover(item); });
      a.addEventListener('click', function (ev) {
        if (isMobView()) {
          ev.preventDefault();
          showStarPopover(item);
        }
      });
      a.addEventListener('focus', function () { if (!isMobView()) showStarPopover(item); });
      a.addEventListener('pointerleave', scheduleHidePopover);
      a.addEventListener('blur', scheduleHidePopover);
      orreryNodes.appendChild(a); nodeEls.push(item);
    });
    positionNodes(0);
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

  function worldCardHtml(s) {
    var col = s.card_accent_color || WORLD_ACCENT[s.slug] || s.accent_color || '#18181B';
    var live = s.live && s.live.live_status === 'ON';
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
    return '<article class="poster-card" data-theme="' + esc(theme) + '" data-slug="' + esc(s.slug) + '" style="--th:' + esc(col) + '">' +
      '<a class="poster-hit" href="/star/' + encodeURIComponent(s.slug) + '" aria-label="进入' + esc(cleanName) + '的独立星球">' +
        '<div class="poster-art">' +
          '<img class="poster-img" src="' + esc(coverSrc) + '" alt="' + esc(cleanName) + '"' + coverPosStyle + ' loading="lazy" decoding="async">' +
          '<div class="poster-shade"></div>' +
          '<div class="poster-deco" aria-hidden="true"><i></i><i></i><i></i></div>' +
        '</div>' +
        '<div class="poster-top">' +
          '<span class="poster-live ' + (live ? 'is-live' : '') + '"><i></i>' + (live ? '直播中' : '休息中') + '</span>' +
          '<span class="poster-room mono">ROOM ' + esc(s.room_id) + '</span>' +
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
          '<a href="' + esc(s.huya_url) + '" target="_blank" rel="noopener noreferrer">虎牙</a>' +
          '<a href="/data#/room/' + encodeURIComponent(s.room_id) + '">数据</a>' +
        '</span>' +
      '</div>' +
    '</article>';
  }

  function renderWorlds() {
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

    if (!filtered.length) {
      box.innerHTML = '<div class="poster-empty">当前筛选条件下暂无主播，点击「全部 8」查看所有主播主页。</div>';
      return;
    }
    box.innerHTML = '<div class="poster-grid">' + filtered.map(worldCardHtml).join('') + '</div>';
    if (window.hpEnhance) window.hpEnhance(box);
  }

  /* ---------- 实时脉搏气泡（星体旁） + 底部高能快讯轨 ---------- */
  var pulseItems = [];
  var pulseChats = [];
  var pulseIdx = 0;
  var bubbleIdx = 0;
  var pulseTimer = null;
  var bubbleTimer = null;
  var activeBubbles = [];
  var MAX_CONCURRENT_BUBBLES = 4;
  var BUBBLE_LIFE_MS = 4250;

  function updatePulseFeed(pulse) {
    pulseChats = (pulse && Array.isArray(pulse.chats)) ? pulse.chats : [];
    var gifts = (pulse && Array.isArray(pulse.gifts)) ? pulse.gifts : [];
    var merged = [];
    var maxL = Math.max(gifts.length, pulseChats.length);
    for (var i = 0; i < maxL; i++) {
      if (gifts[i]) merged.push({ kind: 'gift', d: gifts[i] });
      if (pulseChats[i]) merged.push({ kind: 'chat', d: pulseChats[i] });
    }
    pulseItems = merged;
    if (!pulseTimer) {
      renderNextPulseItem();
      pulseTimer = setInterval(function () { if (!document.hidden) renderNextPulseItem(); }, 4200);
    }
    if (!bubbleTimer) {
      setTimeout(spawnLiveBubble, 650);
      setTimeout(spawnLiveBubble, 1550);
      bubbleTimer = setInterval(function () { if (!document.hidden) spawnLiveBubble(); }, 1350);
    }
  }

  function renderNextPulseItem() {
    var track = document.getElementById('pulseDockTrack');
    if (!track) return;
    if (!pulseItems.length) {
      track.innerHTML = '<span class="pulse-dock-item">全公会 10 间直播间实时同步中 · 点击任意星体进入现场</span>';
      return;
    }
    var cur = pulseItems[pulseIdx % pulseItems.length];
    pulseIdx++;
    var d = cur.d;
    var roomHref = '/data#/room/' + encodeURIComponent(d.room_id);
    if (cur.kind === 'gift') {
      track.innerHTML = '<a class="pulse-dock-item" href="' + roomHref + '">' +
        '<span class="pd-room">' + esc(d.star_name || '直播间') + '</span>' +
        '<span>' + pulseAuthor(d) + ' 送出 <b>' + esc(d.item_name) + ' ×' + esc(d.count) + '</b></span>' +
      '</a>';
    } else {
      track.innerHTML = '<a class="pulse-dock-item" href="' + roomHref + '">' +
        '<span class="pd-room">' + esc(d.star_name || '直播间') + '</span>' +
        '<span>' + pulseAuthor(d) + '：' + esc(d.content) + '</span>' +
      '</a>';
    }
  }

  function spawnLiveBubble() {
    var layer = document.getElementById('liveBubbleLayer');
    if (!layer || motionPaused || isMobView() || !nodeEls.length || !pulseChats.length) return;
    if (starPopover && !starPopover.hidden) return;

    var now = Date.now();
    activeBubbles = activeBubbles.filter(function (ab) {
      return ab.el && ab.el.parentNode && (now - ab.createdAt) < BUBBLE_LIFE_MS;
    });
    if (activeBubbles.length >= MAX_CONCURRENT_BUBBLES) return;

    var busyRooms = {};
    activeBubbles.forEach(function (ab) {
      busyRooms[ab.roomId] = Math.max(busyRooms[ab.roomId] || 0, ab.createdAt);
    });

    // Prefer a chat from a room that does not currently have an active bubble
    var chosen = null;
    var fallback = null;
    var n = pulseChats.length;
    for (var step = 0; step < n; step++) {
      var idx = (bubbleIdx + step) % n;
      var cand = pulseChats[idx];
      var rid = String(cand.room_id);
      if (!busyRooms[rid]) {
        chosen = { chat: cand, nextIdx: idx + 1 };
        break;
      }
      if (!fallback && (now - busyRooms[rid]) >= 1650) {
        fallback = { chat: cand, nextIdx: idx + 1 };
      }
    }
    var pick = chosen || fallback;
    if (!pick) return;

    var ch = pick.chat;
    bubbleIdx = pick.nextIdx;
    var ridStr = String(ch.room_id);
    var targetNode = null;
    for (var i = 0; i < nodeEls.length; i++) {
      if (String(nodeEls[i].star.room_id) === ridStr) { targetNode = nodeEls[i]; break; }
    }
    if (!targetNode || !targetNode.px) return;

    var bw = 236;
    var candidates = [
      { x: targetNode.px + 28, y: targetNode.py - 12 },
      { x: targetNode.px - bw - 22, y: targetNode.py - 16 },
      { x: targetNode.px + 28, y: targetNode.py - 68 },
      { x: targetNode.px - bw - 22, y: targetNode.py + 30 },
    ];
    var bx = Math.min(Math.max(12, candidates[0].x), Math.max(12, ow - bw - 12));
    var by = Math.min(Math.max(58, candidates[0].y), Math.max(58, oh - 62));
    for (var c = 0; c < candidates.length; c++) {
      var cx = Math.min(Math.max(12, candidates[c].x), Math.max(12, ow - bw - 12));
      var cy = Math.min(Math.max(58, candidates[c].y), Math.max(58, oh - 62));
      var overlaps = activeBubbles.some(function (ab) {
        return Math.abs(cx - ab.x) < (bw - 12) && Math.abs(cy - ab.y) < 58;
      });
      if (!overlaps) { bx = cx; by = cy; break; }
    }

    var b = document.createElement('div');
    b.className = 'live-bubble';
    b.style.left = bx.toFixed(1) + 'px';
    b.style.top = by.toFixed(1) + 'px';
    b.innerHTML =
      '<div class="live-bubble-head"><span class="live-bubble-dot" style="background:' + esc(ch.accent_color || '#FF6A1A') + '"></span><span>' + esc(ch.star_name || '') + ' · </span>' + pulseAuthor(ch) + '</div>' +
      '<div class="live-bubble-txt">' + esc(ch.content) + '</div>';
    layer.appendChild(b);

    var rec = { el: b, roomId: ridStr, x: bx, y: by, createdAt: now };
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
    if (img) { img.src = opts.src; img.alt = opts.title || '大图预览'; }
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
          '<img src="' + esc(cover) + '" alt="' + esc(c.title) + '" loading="lazy" decoding="async">' +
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

  function renderBiliShareCards() {
    var stageEl = document.getElementById('cinemaStage');
    var filterEl = document.getElementById('biliFilterRow');
    var badgeEl = document.getElementById('cinemaNowBadge');
    if (!stageEl) return;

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
        biliFilterSlug = btn.getAttribute('data-bili-slug') || 'all';
        renderBiliShareCards();
        var selected = filterEl.querySelector('[aria-pressed="true"]');
        if (selected) selected.focus({ preventScroll: true });
      };
    }

    var list = biliFilterSlug === 'all'
      ? cinemaClips
      : cinemaClips.filter(function (c) { return c.star_slug === biliFilterSlug; });

    if (badgeEl) {
      badgeEl.innerHTML = '<span class="dot"></span>全站已收录 ' + (cinemaTotalCount || cinemaClips.length) + ' 条切片';
    }

    if (!list.length) {
      stageEl.innerHTML = '<div class="ef-empty" style="grid-column:1/-1">正在自动同步 B站最新切片，稍候刷新即可看到。</div>';
      return;
    }

    // 微信风格 B站分享卡：标题 + 左简介/右缩略图（带时长）+ 底部 B站标识/UP/播放量
    stageEl.innerHTML = list.slice(0, 6).map(biliCardHtml).join('');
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
    if (galStrip) {
      if (gal.length) {
        galStrip.innerHTML = gal.slice(0, 6).map(function (g, idx) {
          var sn = g.star ? g.star.name.replace(/【牛牛】/g, '') : g.star_slug;
          var thumbSrc = g.thumb_url || g.preview_url || g.image_url;
          return '<button type="button" class="cg-thumb" data-gal-idx="' + idx + '" title="' + esc(sn + ' · ' + g.title) + '">' +
            '<img src="' + esc(thumbSrc) + '" alt="' + esc(g.title) + '" loading="lazy" decoding="async">' +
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
    if (wallFeed) {
      var noteRots = [-2.2, 1.6, -1.3, 2.3, -1.7, 1.3, -2.6, 1.9, -1.1, 2.1, -1.8, 1.5];
      wallFeed.innerHTML = displayNotes.length
        ? displayNotes.map(function (n, idx) {
            var sn = n.star ? n.star.name.replace(/【牛牛】/g, '') : n.star_slug;
            var col = WORLD_ACCENT[n.star_slug] || (n.star && n.star.accent_color) || '#FF6A1A';
            var likes = Number(n.likes) || 0;
            return '<a class="wall-note star-note" data-slug="' + esc(n.star_slug) + '" style="--wn-col:' + col + ';--wn-rot:' + noteRots[idx % noteRots.length] + 'deg" href="/star/' + encodeURIComponent(n.star_slug) + '#/wall">' +
              '<span class="sn-spark" aria-hidden="true">✦</span>' +
              '<div class="wall-note-txt">' + esc(n.content) + '</div>' +
              '<div class="wall-note-meta">' +
                '<span class="wall-note-star">' + (n.star ? '<img src="' + esc(n.star.avatar_proxy) + '" alt="">' : '') + '<em>致 ' + esc(sn) + '</em></span>' +
                '<span class="wn-by">' + decoratedNote(n) + (n.member_verified ? '<span class="wall-verified-badge">✓</span>' : '') + '</span>' +
              '</div>' +
              '<span class="wn-like" aria-hidden="true">♥ ' + likes + '</span>' +
            '</a>';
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
      }
      var nickInp = document.getElementById('wqfNick');
      var syncVerifiedNick = function (st) {
        var m = st && st.member;
        if (!nickInp || !m || !m.huya_uid) return;
        var vNick = (m.huya_nick || m.display_name || m.username || '').trim();
        if (vNick && !nickInp.value.trim()) {
          nickInp.value = vNick;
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
          if (btn) btn.disabled = true;
          fetch('/api/cosmos/submit/wall', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ star_slug: slug, nick: nick, content: content }),
          }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
            .then(function (res) {
              if (btn) btn.disabled = false;
              if (res.ok) {
                if (fb) { fb.className = 'wqf-msg'; fb.textContent = res.j.message || '应援已发布，已立刻挂上应援墙！'; }
                var cInp = document.getElementById('wqfContent');
                if (cInp) cInp.value = '';
                var wf = document.getElementById('wallFeed');
                if (wf) wf.scrollTop = 0;
                loadHome(false);
              } else {
                if (fb) { fb.className = 'wqf-msg is-err'; fb.textContent = (res.j && res.j.error) || '提交失败，请稍后重试'; }
              }
            }).catch(function () {
              if (btn) btn.disabled = false;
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
    searchInp.addEventListener('input', function () { worldQuery = searchInp.value; renderWorlds(); });
  }

  var famDlg = document.getElementById('familyDialog');
  if (famDlg) {
    var openFamily = function () {
      openPhotoLightbox({ src: '/assets/niuniu-family.jpg', title: '牛牛传媒全员全家福', filename: '牛牛传媒全家福.jpg' });
    };
    var b1 = document.getElementById('familyPosterBtn');
    var b2 = document.getElementById('familyOpenLightbox');
    var bc = document.getElementById('familyDialogClose');
    if (b1) b1.onclick = openFamily;
    if (b2) b2.onclick = openFamily;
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
      { title: '实时数据中心', sub: '总览 / 高光 / PK / 晚报', href: '/data', badge: 'DATA' },
      { title: '欧非消费榜', sub: '水友实付产出与盲盒明细', href: '/data#/gifters', badge: 'RANK' },
      { title: '牛币中心', sub: '账户余额 / 积分流水 / 每日签到', href: '/wallet', badge: 'COIN' },
      { title: '名场面考试', sub: '四档认证 / 牛币奖励 / 错题复盘', href: '/exam', badge: 'EXAM' },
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
    if (cmdInp) { cmdInp.value = ''; cmdInp.focus(); }
  }
  if (cmdBtn) cmdBtn.onclick = openCmd;
  var mobCmdBtn = document.getElementById('mobCmdBtn');
  if (mobCmdBtn) mobCmdBtn.onclick = openCmd;
  var shortcut = cmdBtn && cmdBtn.querySelector('.kbd');
  if (shortcut && !/Mac|iPhone|iPad/.test(navigator.platform)) shortcut.textContent = 'Ctrl K';

  /* 桌面和移动导航共用当前阅读位置。 */
  var navLinks = document.querySelectorAll('.tb-link, .ms-link');
  var sections = document.querySelectorAll('.main-canvas .sec');
  var activeSection = '';
  var navPending = false;
  function syncSection() {
    navPending = false;
    var current = '/';
    sections.forEach(function (sec) {
      if (sec.getBoundingClientRect().top <= 150) current = '#' + sec.id;
    });
    if (current === activeSection) return;
    activeSection = current;
    navLinks.forEach(function (link) {
      var selected = link.getAttribute('href') === current;
      link.classList.toggle('is-on', selected);
      if (selected) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  function queueSection() {
    if (navPending) return;
    navPending = true;
    requestAnimationFrame(syncSection);
  }
  window.addEventListener('scroll', queueSection, { passive: true });
  window.addEventListener('resize', queueSection);
  syncSection();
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

  var stageVisible = true;
  if (stage && 'IntersectionObserver' in window) {
    try {
      var stageIo = new IntersectionObserver(function (entries) {
        stageVisible = !!(entries[0] && entries[0].isIntersecting);
      }, { threshold: 0.02 });
      stageIo.observe(stage);
    } catch (e) {}
  }

  function loop(now) {
    var dt = Math.min(60, Math.max(0, now - lastFrameMs));
    lastFrameMs = now;
    if (!document.hidden && stageVisible) {
      renderCanvas(now, dt);
      positionNodes(dt);
      if (bgWrap && !motionPaused && !prefersReduced) {
        curPx += (targetPx - curPx) * 0.055; curPy += (targetPy - curPy) * 0.055;
        bgWrap.style.transform = 'translate3d(' + curPx.toFixed(2) + 'px,' + curPy.toFixed(2) + 'px,0)';
      }
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  function renderBuilders(contributors, stars) {
    var listEl = document.getElementById('buildersList');
    var hintEl = document.getElementById('buildersCountHint');
    var badgeEl = document.getElementById('claimProgressBadge');
    var fillEl = document.getElementById('claimBarFill');
    var rosterEl = document.getElementById('claimRoster');

    if (hintEl) {
      hintEl.textContent = '共 ' + contributors.length + ' 位建造者 · 代码与社区共同维护';
    }
    if (listEl) {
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
    }

    var planets = (stars || []).filter(function (s) { return !s.is_core; });
    var getStarBuilders = function (s) {
      return Array.isArray(s.builders) && s.builders.length ? s.builders : (s.builder ? [s.builder] : []);
    };
    var claimed = planets.filter(function (s) { return getStarBuilders(s).length > 0; });
    if (badgeEl) badgeEl.textContent = claimed.length + ' / ' + planets.length + ' 已共建';
    if (fillEl) fillEl.style.width = Math.max(8, Math.round((claimed.length / Math.max(1, planets.length)) * 100)) + '%';
    if (rosterEl) {
      rosterEl.innerHTML = planets.map(function (s) {
        var cn = s.name.replace(/【牛牛】/g, '');
        var bl = getStarBuilders(s);
        var hasBuilder = bl.length > 0;
        var href = hasBuilder ? ('/star/' + encodeURIComponent(s.slug)) : 'https://github.com/Soonkeira/niuniuweb/blob/main/CONTRIBUTING.md';
        var ext = hasBuilder ? '' : ' target="_blank" rel="noopener noreferrer"';
        var col = s.card_accent_color || WORLD_ACCENT[s.slug] || s.accent_color || '#18181B';
        var rightTxt = !hasBuilder ? '待共建' : (bl.length === 1 ? ('@' + bl[0].name) : (bl.length + ' 人共建'));
        return '<a class="claim-item' + (hasBuilder ? ' is-claimed' : '') + '" style="--cl-col:' + esc(col) + '" href="' + esc(href) + '"' + ext + '>' +
          '<span class="cl-l"><i class="cl-dot" aria-hidden="true"></i><b>' + esc(cn) + '</b></span>' +
          '<span class="cl-r">' + esc(rightTxt) + '</span>' +
        '</a>';
      }).join('');
    }
  }

  var SITE_NOTICE_DISMISS_KEY = 'nncm_site_notice_dismissed_v1';
  function safeNoticeUrl(raw) {
    var s = String(raw || '').trim();
    return /^(#|\/(?!\/)|https?:\/\/)/i.test(s) ? s : '';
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
    var isExt = /^https?:\/\//i.test(href);
    el.className = 'site-notice-bar is-' + tone;
    el.innerHTML =
      '<div class="site-notice-in">' +
        '<div class="site-notice-body">' +
          '<span class="site-notice-tag">' + esc(notice.tag || '全站公告') + '</span>' +
          '<span class="site-notice-text">' + esc(notice.text) + '</span>' +
          (href ? ('<a class="site-notice-link" href="' + esc(href) + '"' + (isExt ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + esc(notice.link_text || '查看详情') + ' →</a>') : '') +
        '</div>' +
        (notice.dismissible !== false ? '<button type="button" class="site-notice-close" id="siteNoticeCloseBtn" aria-label="关闭公告" title="关闭公告">✕</button>' : '') +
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

  function loadHome(initial) {
    var reqP = (initial && window.__COSMOS_PREFETCH__) ? window.__COSMOS_PREFETCH__ : fetch('/api/cosmos/home', { cache: 'no-store' });
    if (initial) window.__COSMOS_PREFETCH__ = null;
    reqP
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !Array.isArray(d.stars)) return;
        starsData = d.stars;
        highlightsData = d.highlights;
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
          nodeEls.forEach(function (item) { if (bySlug[item.star.slug]) item.star = bySlug[item.star.slug]; });
        }
        renderHubAndFeed(starsData, highlightsData, d.telemetry, d.boss_duel);
        renderWorlds();
        renderBuilders(d.contributors || [], starsData);
        updatePulseFeed(d.pulse);
      })
      .catch(function () {});
  }

  document.addEventListener('error', function (e) {
    var img = e.target;
    if (!img || img.tagName !== 'IMG') return;
    var src = img.getAttribute('src') || '';
    if (src.indexOf('/api/bili-cover') < 0) return;
    var tries = Number(img.dataset.retry || 0);
    if (tries < 2) {
      img.dataset.retry = String(tries + 1);
      var base = src.replace(/[&?]_r=\d+/, '');
      var sep = base.indexOf('?') >= 0 ? '&' : '?';
      setTimeout(function () { img.src = base + sep + '_r=' + (tries + 1); }, tries === 0 ? 800 : 2000);
    }
  }, true);

  if (window.NNMemberUI) window.NNMemberUI.init({ mount: '#memberNavSlot' });
  loadHome(true);
  setInterval(function () { if (!document.hidden) loadHome(false); }, 30000);
})();
