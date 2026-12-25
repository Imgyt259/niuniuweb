/* 牛牛宇宙 · 首页视觉与微交互增强（参考 DawnUI 微交互 + scaffold-master 珍珠玻璃/仪器读数语言）
   仅做前端 DOM 增强：顶部导航（宇宙中心/个人中心/移动抽屉）、滚动进度、回顶环、reveal、tilt、
   全家福画卷成员渲染与拖拽、星光便签星点、读数跳动。不改首屏星图、不改后端。 */
(function () {
  'use strict';
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var finePointer = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function escHtml(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ================= 顶部：宇宙中心大菜单 ================= */
  var uniBtn = document.getElementById('uniCenterBtn');
  var uniPanel = document.getElementById('uniCenterPanel');
  var uniWrap = document.getElementById('uniCenterWrap');
  var closeTimer = null;
  function openUni() {
    if (!uniBtn || !uniPanel) return;
    clearTimeout(closeTimer);
    uniPanel.hidden = false;
    requestAnimationFrame(function () {
      uniPanel.classList.add('is-open');
      uniBtn.setAttribute('aria-expanded', 'true');
    });
  }
  function closeUni() {
    if (!uniBtn || !uniPanel) return;
    uniPanel.classList.remove('is-open');
    uniBtn.setAttribute('aria-expanded', 'false');
    closeTimer = setTimeout(function () { uniPanel.hidden = true; }, reduceMotion ? 0 : 260);
  }
  if (uniBtn && uniPanel) {
    uniBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (uniPanel.classList.contains('is-open')) closeUni(); else openUni();
    });
    uniPanel.addEventListener('click', function (e) { if (e.target.closest('a')) closeUni(); });
    document.addEventListener('click', function (e) {
      if (uniBtn.getAttribute('aria-expanded') === 'true' && uniWrap && !uniWrap.contains(e.target)) closeUni();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && uniBtn.getAttribute('aria-expanded') === 'true') { closeUni(); uniBtn.focus(); }
    });
  }

  /* ================= 顶部：移动抽屉 ================= */
  var burger = document.getElementById('hpBurger');
  var drawer = document.getElementById('hpDrawer');
  var veil = document.getElementById('hpVeil');
  var drawerClose = document.getElementById('hpDrawerClose');
  function openDrawer() {
    if (!drawer) return;
    drawer.hidden = false;
    if (veil) veil.hidden = false;
    requestAnimationFrame(function () {
      drawer.classList.add('is-open');
      if (veil) veil.classList.add('is-open');
    });
    if (burger) burger.setAttribute('aria-expanded', 'true');
    document.body.classList.add('hp-lock');
  }
  function closeDrawer() {
    if (!drawer) return;
    drawer.classList.remove('is-open');
    if (veil) veil.classList.remove('is-open');
    if (burger) burger.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('hp-lock');
    setTimeout(function () {
      drawer.hidden = true;
      if (veil) veil.hidden = true;
    }, reduceMotion ? 0 : 340);
  }
  if (burger && drawer) {
    burger.addEventListener('click', function () {
      if (drawer.classList.contains('is-open')) closeDrawer(); else openDrawer();
    });
    if (drawerClose) drawerClose.addEventListener('click', closeDrawer);
    if (veil) veil.addEventListener('click', closeDrawer);
    $$('[data-drawer-close]', drawer).forEach(function (a) { a.addEventListener('click', function () { setTimeout(closeDrawer, 60); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && drawer.classList.contains('is-open')) closeDrawer(); });
  }

  /* ================= 顶部：主导航滑动药丸 + 当前区段高亮 ================= */
  var nav = document.getElementById('hpNav');
  var pill = document.getElementById('hpNavPill');
  var navLinks = $$('.hp-link', nav || document);
  var activeLink = navLinks[0] || null;
  function movePill(link) {
    if (!nav || !pill || !link) return;
    var r = link.getBoundingClientRect();
    var nr = nav.getBoundingClientRect();
    pill.style.width = r.width.toFixed(1) + 'px';
    pill.style.transform = 'translateX(' + (r.left - nr.left).toFixed(1) + 'px)';
  }
  function setActive(link) {
    if (!link) return;
    navLinks.forEach(function (x) { x.classList.toggle('is-on', x === link); });
    activeLink = link;
    movePill(link);
  }
  navLinks.forEach(function (l) {
    l.addEventListener('pointerenter', function () { if (finePointer && !reduceMotion) movePill(l); });
    l.addEventListener('focus', function () { movePill(l); });
    l.addEventListener('click', function () { setActive(l); });
  });
  if (nav) nav.addEventListener('pointerleave', function () { movePill(activeLink); });
  window.addEventListener('resize', function () { movePill(activeLink); });
  window.addEventListener('load', function () { movePill(activeLink); });

  if ('IntersectionObserver' in window && navLinks.length) {
    var secMap = { cosmosStage: 'star', worlds: 'worlds', cinema: 'cinema', builders: 'builders' };
    var secObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          var key = secMap[en.target.id];
          var link = navLinks.filter(function (l) { return l.getAttribute('data-hp') === key; })[0];
          if (link) setActive(link);
        }
      });
    }, { rootMargin: '-32% 0px -56% 0px', threshold: 0 });
    Object.keys(secMap).forEach(function (id) { var el = document.getElementById(id); if (el) secObs.observe(el); });
  }

  /* ================= 滚动进度条 + 回到顶部 ================= */
  var prog = document.getElementById('hpProgress');
  var topBtn = document.createElement('button');
  topBtn.className = 'hp-top';
  topBtn.type = 'button';
  topBtn.setAttribute('aria-label', '回到顶部');
  topBtn.innerHTML = '<svg viewBox="0 0 46 46" aria-hidden="true"><circle class="ring-bg" cx="23" cy="23" r="20"></circle><circle class="ring-fg" cx="23" cy="23" r="20"></circle></svg><span class="arr" aria-hidden="true">↑</span>';
  document.body.appendChild(topBtn);
  var ringFg = topBtn.querySelector('.ring-fg');
  var ringLen = 2 * Math.PI * 20;
  if (ringFg) ringFg.style.strokeDasharray = ringLen.toFixed(1);
  if (ringFg) ringFg.style.strokeDashoffset = ringLen.toFixed(1);
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var doc = document.documentElement;
      var y = window.pageYOffset || doc.scrollTop || 0;
      var max = Math.max(1, doc.scrollHeight - window.innerHeight);
      var p = Math.min(1, Math.max(0, y / max));
      if (prog) prog.style.transform = 'scaleX(' + p.toFixed(4) + ')';
      if (ringFg) ringFg.style.strokeDashoffset = (ringLen * (1 - p)).toFixed(1);
      topBtn.classList.toggle('is-show', y > 520);
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  topBtn.addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  });
  onScroll();

  /* ================= Reveal / Tilt / Blur-up ================= */
  var io = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -5% 0px' });
  }
  function bindTilt(el) {
    if (!finePointer || reduceMotion || el._hptilt) return;
    el._hptilt = true;
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var px = (e.clientX - r.left) / r.width;
      var py = (e.clientY - r.top) / r.height;
      el.classList.add('is-tilting');
      el.style.setProperty('--rx', ((0.5 - py) * 7).toFixed(2) + 'deg');
      el.style.setProperty('--ry', ((px - 0.5) * 7).toFixed(2) + 'deg');
      el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
      el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
    });
    el.addEventListener('pointerleave', function () {
      el.classList.remove('is-tilting');
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    });
  }
  function markImages(root) {
    $$('.poster-img, .sm-avatar img', root || document).forEach(function (img) {
      if (img._hpimg) return;
      img._hpimg = true;
      var card = img.closest ? img.closest('.poster-card') : null;
      function done() { img.classList.add('is-loaded'); if (card) card.classList.add('is-ready'); }
      if (img.complete && img.naturalWidth) done();
      else { img.addEventListener('load', done); img.addEventListener('error', done); }
    });
  }
  function enhance(root) {
    root = root || document;
    var nodes = $$('[data-rv], .poster-card, .star-note, .architect-card, .pulse-band', root);
    nodes.forEach(function (el) {
      if (el._hpseen) return;
      el._hpseen = true;
      var parent = el.parentElement;
      if (parent && !el.hasAttribute('data-rv')) {
        var idx = Array.prototype.indexOf.call(parent.children, el);
        el.style.setProperty('--rv-i', String(Math.min(idx, 11)));
      }
      el.classList.add('rv');
      if (io) io.observe(el); else el.classList.add('in');
      if (el.classList.contains('poster-card') || el.classList.contains('architect-card')) bindTilt(el);
    });
    markImages(root);
  }
  window.hpEnhance = enhance;

  var mainEl = document.getElementById('mainStart') || document.body;
  if ('MutationObserver' in window) {
    var moScheduled = false;
    var mo = new MutationObserver(function (muts) {
      var added = false;
      for (var i = 0; i < muts.length && !added; i++) {
        var nodes = muts[i].addedNodes;
        if (!nodes || !nodes.length) continue;
        for (var j = 0; j < nodes.length; j++) {
          var n = nodes[j];
          if (n.nodeType === 1 && n.classList && n.classList.contains('hp-mini-spark')) continue;
          added = true;
          break;
        }
      }
      if (added && !moScheduled) {
        moScheduled = true;
        requestAnimationFrame(function () {
          moScheduled = false;
          enhance(document);
          ensureScrollMembers();
          applyWallFilter();
        });
      }
    });
    mo.observe(mainEl, { childList: true, subtree: true });
  }

  /* ================= 星光便签：hover 星点迸发 (Star Spark) ================= */
  document.addEventListener('pointerover', function (e) {
    if (reduceMotion) return;
    var note = e.target && e.target.closest ? e.target.closest('.star-note') : null;
    if (!note || note._hpspark) return;
    note._hpspark = true;
    setTimeout(function () { note._hpspark = false; }, 420);
    var col = (getComputedStyle(note).getPropertyValue('--wn-col') || '#FFC06A').trim();
    for (var i = 0; i < 4; i++) {
      var s = document.createElement('span');
      s.className = 'hp-mini-spark';
      s.textContent = '✦';
      s.style.left = (12 + Math.random() * 72).toFixed(1) + '%';
      s.style.top = (20 + Math.random() * 55).toFixed(1) + '%';
      s.style.color = col;
      note.appendChild(s);
      if (s.animate) {
        (function (el) {
          var an = el.animate([
            { transform: 'translateY(0) scale(.4) rotate(0deg)', opacity: 0 },
            { transform: 'translateY(-10px) scale(1) rotate(24deg)', opacity: 1, offset: 0.3 },
            { transform: 'translateY(-26px) scale(.2) rotate(52deg)', opacity: 0 }
          ], { duration: 620 + Math.random() * 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
          an.onfinish = function () { el.remove(); };
        })(s);
      } else {
        s.remove();
      }
    }
  });

  /* ================= 读数更新时轻微跳动 ================= */
  if ('MutationObserver' in window && !reduceMotion) {
    var bumpQueue = [];
    var bumpRaf = 0;
    var bumpMo = new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        var el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        if (!el || !el.classList) return;
        if (!el.classList.contains('pb-v') && !el.classList.contains('pb-big')) return;
        el.classList.remove('is-bump');
        if (bumpQueue.indexOf(el) < 0) bumpQueue.push(el);
      });
      if (bumpQueue.length && !bumpRaf) {
        bumpRaf = requestAnimationFrame(function () {
          bumpRaf = requestAnimationFrame(function () {
            bumpRaf = 0;
            var batch = bumpQueue;
            bumpQueue = [];
            for (var i = 0; i < batch.length; i++) batch[i].classList.add('is-bump');
          });
        });
      }
    });
    $$('.pb-v, .pb-big').forEach(function (el) { bumpMo.observe(el, { childList: true, characterData: true, subtree: true }); });
  }

  /* ================= 全家福画卷：由 /api/cosmos/home 渲染 10 位成员 ================= */
  var scrollMembers = document.getElementById('scrollMembers');
  function cleanName(n) { return String(n || '').replace(/【牛牛】/g, ''); }
  function renderScrollMembers(data) {
    if (!scrollMembers || !data || !Array.isArray(data.stars)) return;
    if (scrollMembers.getAttribute('data-ready') === '1') return;
    // 星印落款：围绕中央原版合影左右两簇随机错落，无基线、无编号、无先后
    var SCATTER = [
      { slug: 'kevin',      x: 7,  y: 22, tilt: -5 },
      { slug: 'huashengmi', x: 21, y: 12, tilt: 4 },
      { slug: 'qiaoqiao',   x: 30, y: 44, tilt: -3 },
      { slug: 'sudi',       x: 13, y: 56, tilt: 3 },
      { slug: 'xiaoshuang', x: 25, y: 84, tilt: 5 },
      { slug: 'dank1ng',    x: 72, y: 16, tilt: 4 },
      { slug: 'liyuxuan',   x: 88, y: 13, tilt: -4 },
      { slug: 'liaoliao',   x: 95, y: 43, tilt: 3 },
      { slug: 'bangbang',   x: 76, y: 62, tilt: -4 },
      { slug: 'xiaowei',    x: 88, y: 84, tilt: 2 }
    ];
    var bySlug = {};
    data.stars.forEach(function (s) { bySlug[s.slug] = s; });
    var ordered = [];
    var used = {};
    SCATTER.forEach(function (pos) {
      var s = bySlug[pos.slug];
      if (!s || used[pos.slug]) return;
      used[pos.slug] = true;
      ordered.push({ s: s, p: pos });
    });
    data.stars.forEach(function (s) {
      if (used[s.slug]) return;
      var pos = SCATTER[ordered.length] || { x: 50, y: 50, tilt: 0 };
      ordered.push({ s: s, p: pos });
    });
    scrollMembers.innerHTML = ordered.map(function (it, i) {
      var s = it.s, p = it.p;
      var cn = cleanName(s.name);
      var href = s.is_core ? (s.huya_url || '#') : ('/star/' + encodeURIComponent(s.slug));
      var ext = s.is_core ? ' target="_blank" rel="noopener noreferrer"' : '';
      var col = s.accent_color || s.card_accent_color || '#FF6A1A';
      /* --sz：成员在立体册里的景深高度。外圈（离中央合影远）的落款更靠近观察者，
         形成前后分层；范围 14–44px，由 SCATTER 的横向位置推导，不用随机值。 */
      var depth = 14 + Math.round(Math.abs(p.x - 50) / 50 * 30);
      return '<a class="scroll-member" href="' + escHtml(href) + '"' + ext + ' title="' + escHtml(cn) + '" style="--th:' + escHtml(col) + ';--i:' + i + ';--sx:' + p.x + '%;--sy:' + p.y + '%;--tilt:' + p.tilt + 'deg;--sz:' + depth + 'px">' +
        '<span class="sm-avatar"><img src="' + escHtml(s.avatar_proxy || '/assets/logo.png') + '" alt="' + escHtml(cn) + '" loading="lazy" decoding="async"></span>' +
        '<span class="sm-name"' + (cn.length > 5 ? ' style="font-size:10.5px;letter-spacing:0"' : '') + '>' + escHtml(cn) + '</span></a>';
    }).join('');
    scrollMembers.setAttribute('data-ready', '1');
    enhance(scrollMembers);
    initScrollDrag();
  }
  function ensureScrollMembers() {
    if (window.__COSMOS_LAST_DATA) {
      renderScrollMembers(window.__COSMOS_LAST_DATA);
      renderWallConstellation(window.__COSMOS_LAST_DATA);
    }
  }
  var homeFallbackStarted = false;
  function needsHomeData() {
    return (scrollMembers && scrollMembers.getAttribute('data-ready') !== '1') ||
      (wallConst && wallConst.getAttribute('data-ready') !== '1');
  }
  function fallbackHomeFetch() {
    if (homeFallbackStarted || !needsHomeData()) return;
    if (window.__COSMOS_LAST_DATA) { ensureScrollMembers(); return; }
    if (window.__COSMOS_HOME_STATE === 'loading' || window.__COSMOS_HOME_STATE === 'loaded') return;
    homeFallbackStarted = true;
    var req = window.__COSMOS_PREFETCH__ || fetch('/api/cosmos/home', { cache: 'no-store' });
    window.__COSMOS_PREFETCH__ = null;
    req
      .then(function (r) { return r.json(); })
      .then(function (d) { renderScrollMembers(d); renderWallConstellation(d); })
      .catch(function () {});
  }
  window.addEventListener('cosmos:data', function (e) {
    renderScrollMembers(e.detail);
    renderWallConstellation(e.detail);
    applyWallFilter();
  });
  if (window.__COSMOS_LAST_DATA) ensureScrollMembers();
  window.addEventListener('load', fallbackHomeFetch);

  /* ================= 全家福画卷：鼠标横向拖拽 ================= */
  var dragBound = false;
  function initScrollDrag() {
    if (dragBound) return;
    dragBound = true;
    var vp = document.getElementById('scrollViewport');
    if (!vp) return;
    var down = false, startX = 0, startLeft = 0, moved = false;
    vp.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch') return;
      down = true;
      moved = false;
      startX = e.clientX;
      startLeft = vp.scrollLeft;
      vp.classList.add('is-drag');
    });
    window.addEventListener('pointermove', function (e) {
      if (!down) return;
      var dx = e.clientX - startX;
      if (Math.abs(dx) > 4) moved = true;
      vp.scrollLeft = startLeft - dx;
    });
    window.addEventListener('pointerup', function () {
      if (!down) return;
      down = false;
      vp.classList.remove('is-drag');
    });
    vp.addEventListener('click', function (e) {
      if (moved) {
        e.preventDefault();
        e.stopPropagation();
        moved = false;
      }
    }, true);
  }
  initScrollDrag();

  /* ================= 星光应援墙：星座筛选 + 流星（DawnUI Flock Filter / Star Spark） ================= */
  var wallBoard = document.querySelector('.hp-wall-board');
  var wallConst = document.getElementById('wallConstellation');
  var wallFilterSlug = '';
  var wallStars = [];
  function applyWallFilter() {
    var feed = document.getElementById('wallFeed');
    if (!feed) return;
    feed.style.height = wallFilterSlug ? 'auto' : '';
    var notes = $$('.star-note', feed);
    var shown = 0;
    notes.forEach(function (n) {
      var ok = !wallFilterSlug || n.getAttribute('data-slug') === wallFilterSlug;
      n.classList.toggle('is-hidden', !ok);
      if (ok) shown++;
    });
    var empty = document.getElementById('wallEmpty');
    if (empty) {
      if (shown === 0 && notes.length > 0) {
        var stE = wallStars.filter(function (x) { return x.slug === wallFilterSlug; })[0];
        var nmEl = empty.querySelector('.we-name');
        if (nmEl) nmEl.textContent = stE ? cleanName(stE.name) : '';
        empty.style.display = 'flex';
        feed.style.display = 'none';
      } else {
        empty.style.display = 'none';
        feed.style.display = '';
      }
    }
    var hint = document.getElementById('wallCountHint');
    if (hint) {
      if (!wallFilterSlug) hint.textContent = '展示最新 ' + notes.length + ' 条应援';
      else {
        var st = wallStars.filter(function (x) { return x.slug === wallFilterSlug; })[0];
        hint.textContent = '只看「' + cleanName(st && st.name) + '」· ' + shown + ' 条';
      }
    }
    if (wallConst) {
      $$('.wc-star', wallConst).forEach(function (b) {
        var on = b.getAttribute('data-slug') === wallFilterSlug;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      var allBtn = $('.wc-all', wallConst);
      if (allBtn) { allBtn.classList.toggle('is-on', !wallFilterSlug); allBtn.setAttribute('aria-pressed', !wallFilterSlug ? 'true' : 'false'); }
    }
  }
  function renderWallConstellation(data) {
    if (!wallConst || !data || !Array.isArray(data.stars)) return;
    if (wallConst.getAttribute('data-ready') === '1') return;
    var counts = {};
    ((data.highlights && data.highlights.notes) || []).forEach(function (n) {
      var k = n.star_slug || '';
      counts[k] = (counts[k] || 0) + 1;
    });
    var planets = data.stars.filter(function (s) { return !s.is_core; });
    wallStars = planets;
    wallConst.innerHTML = '<button type="button" class="wc-all is-on" aria-pressed="true" title="查看全部应援">全部</button>' +
      planets.map(function (s, i) {
        var cn = cleanName(s.name);
        var col = s.accent_color || s.card_accent_color || '#FF6A1A';
        return '<button type="button" class="wc-star" data-slug="' + escHtml(s.slug) + '" style="--th:' + escHtml(col) + ';--i:' + i + '" aria-pressed="false" title="只看 ' + escHtml(cn) + ' 的应援">' +
          '<img src="' + escHtml(s.avatar_proxy || '/assets/logo.png') + '" alt="" loading="lazy" decoding="async"><span>' + escHtml(cn) + '</span><i class="wc-n">' + (counts[s.slug] || 0) + '</i></button>';
      }).join('');
    wallConst.setAttribute('data-ready', '1');
    if (wallBoard && !document.getElementById('wallEmpty')) {
      var we = document.createElement('div');
      we.id = 'wallEmpty'; we.className = 'hp-wall-empty';
      we.innerHTML = '<span class="we-spark" aria-hidden="true">✦</span><p class="we-msg">「<b class="we-name"></b>」还没有收到应援</p><p class="we-sub">来做第一个给 TA 点亮星光的人</p><button type="button" class="we-go">写下第一条应援 →</button>';
      var wform = wallBoard.querySelector('.wall-quick-form');
      if (wform && wform.parentNode) wform.parentNode.insertBefore(we, wform); else wallBoard.appendChild(we);
      we.addEventListener('click', function (e) {
        if (!e.target.closest('.we-go')) return;
        var sel = document.getElementById('wqfStar');
        if (sel && wallFilterSlug) sel.value = wallFilterSlug;
        var inp = document.getElementById('wqfContent');
        if (inp) { inp.focus(); inp.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      });
    }
    wallConst.addEventListener('click', function (e) {
      var all = e.target.closest('.wc-all');
      var btn = e.target.closest('.wc-star');
      if (!all && !btn) return;
      var slug = btn ? (btn.getAttribute('data-slug') || '') : '';
      if (all) wallFilterSlug = '';
      else wallFilterSlug = (wallFilterSlug === slug) ? '' : slug;
      applyWallFilter();
      var sel = document.getElementById('wqfStar');
      if (sel && wallFilterSlug) sel.value = wallFilterSlug;
      var feed = document.getElementById('wallFeed');
      if (feed) feed.scrollTop = 0;
    });
    applyWallFilter();
  }
  if (wallBoard && !wallBoard.querySelector('.hp-shoot')) {
    for (var si = 0; si < 2; si++) {
      var sh = document.createElement('span');
      sh.className = 'hp-shoot hp-shoot-' + (si + 1);
      sh.setAttribute('aria-hidden', 'true');
      wallBoard.appendChild(sh);
    }
  }

  /* ================= 建造者：复制昵称（DawnUI Copy Done） ================= */
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.arch-copy') : null;
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    var txt = btn.getAttribute('data-copy') || '';
    function done() {
      btn.classList.add('is-done');
      clearTimeout(btn._hpCopyT);
      btn._hpCopyT = setTimeout(function () { btn.classList.remove('is-done'); }, 1400);
    }
    function fallbackCopy() {
      try {
        var ta = document.createElement('textarea');
        ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
        done();
      } catch (err) { /* ignore */ }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  });

  /* ================= 全家福纪念册：入场（Fold Open + Pop-up Card） =================
     默认可见，动画是渐进增强：is-anim 只在 JS 跑通后添加，
     JS 失败或 IntersectionObserver 不可用时内容保持完整可见。 */
  var scrollStage = document.getElementById('scrollStage');
  var scrollOpened = false;
  function openScrollStage() {
    if (!scrollStage || scrollOpened) return;
    scrollOpened = true;
    scrollStage.classList.add('is-open');
  }
  function initScrollReveal() {
    if (!scrollStage || scrollStage._rvInit) return;
    scrollStage._rvInit = true;
    if (reduceMotion) { openScrollStage(); return; }   // 减少动效：直接到位，不做入场
    scrollStage.classList.add('is-anim');
    if (!('IntersectionObserver' in window)) { openScrollStage(); return; }
    var so = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) { openScrollStage(); so.disconnect(); return; }
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -5% 0px' });
    so.observe(scrollStage);
    /* 兜底：观察器 4 秒内没触发就强制展开，避免任何情况下长时间留白 */
    setTimeout(openScrollStage, 4000);
  }

  /* ================= 全家福纪念册：盖章打卡（Rubber Stamp） =================
     打卡状态以服务端 /api/cosmos/family-stamp 为准（登录账号跨设备保留，游客按浏览器 cookie 隔离）；
     localStorage 仅在接口不可用时作为当日只读降级，不伪造服务端同步。 */
  var scrollStamp = document.getElementById('scrollStamp');
  var scrollStampNote = document.getElementById('scrollStampNote');
  var STAMP_KEY = 'nncm_family_stamp_v1';
  var STAMP_API = '/api/cosmos/family-stamp';
  var stampState = { stamped: false, date: '', bound: false, loading: false };
  var stampReqSeq = 0;
  function localToday() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  /* 本机降级：接口不可用时（离线、本地预览只支持 GET）退回 localStorage 读取，
     仅认可当天且 stamped === true 的记录，并在提示里写明「仅本机」。
     写入一律走服务端，本机只做读降级，不做写降级——否则会出现两套状态。 */
  function readLocal() {
    try {
      var v = JSON.parse(localStorage.getItem(STAMP_KEY) || 'null');
      return (v && v.date === localToday() && v.stamped === true) ? v : null;
    } catch (e) {
      return null;
    }
  }
  function clearLocal() {
    try { localStorage.removeItem(STAMP_KEY); } catch (e) {}
  }
  function paintStamp(note) {
    if (!scrollStamp) return;
    var s = stampState;
    scrollStamp.classList.toggle('is-stamped', s.stamped);
    scrollStamp.setAttribute('aria-pressed', String(s.stamped));
    if (scrollStampNote) {
      scrollStampNote.textContent = note != null ? note
        : (s.stamped ? ('已打卡 · ' + s.date + (s.bound ? '' : '（仅本机）')) : '');
    }
    scrollStamp.title = s.stamped ? ('已打卡 ' + s.date + '，点击取消') : '点击打卡盖章';
    scrollStamp.disabled = s.loading;
  }
  function stampRequest(method, body) {
    return fetch(STAMP_API, {
      method: method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    }).then(function (r) {
      if (!r.ok) return r.json().catch(function () { return {}; }).then(function (d) {
        var err = new Error(d.error || ('HTTP ' + r.status));
        err.status = r.status;
        throw err;
      });
      return r.json();
    });
  }
  function loadStamp() {
    if (!scrollStamp) return;
    var reqSeq = ++stampReqSeq;
    stampState.loading = true;
    paintStamp();
    stampRequest('GET')
      .then(function (d) {
        if (reqSeq !== stampReqSeq) return;
        stampState.stamped = !!d.stamped;
        stampState.date = d.date || localToday();
        stampState.bound = !!d.bound;
        /* 服务端已是权威：无论已打卡还是未打卡，清掉本机残留避免旧降级状态残留 */
        clearLocal();
        stampState.loading = false;
        paintStamp();
      })
      .catch(function () {
        if (reqSeq !== stampReqSeq) return;
        /* 接口不可用：退回本机当日状态，并明确标注仅本机 */
        var v = readLocal();
        stampState.stamped = !!v;
        stampState.date = v ? v.date : localToday();
        stampState.bound = false;
        stampState.loading = false;
        paintStamp(v ? ('已打卡 · ' + v.date + '（仅本机）') : '');
      });
  }
  function playStampPress() {
    if (reduceMotion) return;
    scrollStamp.classList.remove('is-stamping');
    void scrollStamp.offsetWidth;          // 强制重排，让动画能重播
    scrollStamp.classList.add('is-stamping');
  }
  if (scrollStamp) {
    scrollStamp.addEventListener('click', function () {
      if (stampState.loading) return;
      var reqSeq = ++stampReqSeq;
      var want = !stampState.stamped;
      var prev = stampState.stamped;
      stampState.loading = true;
      paintStamp();
      stampRequest('POST', { stamped: want })
        .then(function (d) {
          if (reqSeq !== stampReqSeq) return;
          stampState.stamped = !!d.stamped;
          stampState.date = d.date || localToday();
          stampState.bound = !!d.bound;
          /* 服务端是权威状态：本机残留一律清掉，避免两套状态并存 */
          clearLocal();
          stampState.loading = false;
          paintStamp();
          if (stampState.stamped) playStampPress();
        })
        .catch(function (err) {
          if (reqSeq !== stampReqSeq) return;
          stampState.loading = false;
          stampState.stamped = prev;
          /* 失败不伪造成功：明确提示并保留重试入口（再点一次即可） */
          paintStamp(err && err.status === 429 ? '操作太频繁，请稍后再试' : '打卡失败，请重试');
        });
    });
    window.addEventListener('nn-member-change', function () {
      stampReqSeq += 1;
      stampState.loading = false;
      loadStamp();
    });
    paintStamp();
    loadStamp();
  }

  /* ================= 全家福纪念册：放大镜（Loupe Preview） =================
     跟随指针在合影上放大局部。仅 fine pointer 且非减少动效时启用；
     触摸设备不启用（没有 hover），点击仍走原有 lightbox。 */
  (function () {
    var btn = document.getElementById('scrollPhotoBtn');
    var loupe = document.getElementById('scrollLoupe');
    if (!btn || !loupe || !finePointer || reduceMotion) return;
    var srcImg = btn.querySelector('img');
    var bigImg = loupe.querySelector('img');
    if (!srcImg || !bigImg) return;
    loupe.classList.add('is-enabled');   // 默认 display:none，启用后才显示
    var R = 84;            // 放大镜半径（px），与 CSS 的 168px 直径一致
    var ZOOM = 2.6;
    var on = false;
    function place(e) {
      var r = srcImg.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > r.width || y > r.height) { hide(); return; }
      var lw = loupe.offsetWidth, lh = loupe.offsetHeight;
      loupe.style.left = (x - lw / 2) + 'px';
      loupe.style.top = (y - lh / 2) + 'px';
      /* 让放大图里指针所指的点落在放大镜中心 */
      var bw = r.width * ZOOM, bh = r.height * ZOOM;
      bigImg.style.width = bw + 'px';
      bigImg.style.height = bh + 'px';
      bigImg.style.left = (lw / 2 - x * ZOOM) + 'px';
      bigImg.style.top = (lh / 2 - y * ZOOM) + 'px';
      if (!on) { on = true; loupe.classList.add('is-on'); }
    }
    function hide() { if (on) { on = false; loupe.classList.remove('is-on'); } }
    btn.addEventListener('pointerenter', function (e) { if (e.pointerType === 'touch') return; place(e); });
    btn.addEventListener('pointermove', function (e) { if (e.pointerType === 'touch') return; place(e); });
    btn.addEventListener('pointerleave', hide);
    btn.addEventListener('blur', hide);
  })();

  /* ================= 全家福画卷：点击中央原版合影打开大图 ================= */
  var scrollPhotoBtn = document.getElementById('scrollPhotoBtn');
  if (scrollPhotoBtn) {
    scrollPhotoBtn.addEventListener('click', function () {
      var b = document.getElementById('familyOpenLightbox');
      if (b) b.click();
    });
  }

  /* ================= 启动 ================= */
  initScrollReveal();
  enhance(document);
  window.addEventListener('load', function () {
    movePill(activeLink);
    enhance(document);
    ensureScrollMembers();
  });
  setTimeout(function () { enhance(document); ensureScrollMembers(); }, 700);
})();
