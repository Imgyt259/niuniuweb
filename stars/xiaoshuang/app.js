/* 小爽 · 晴空樱花拍立得日记 — 气泡胶囊导航 + V2 融合精华模块 */
(function () {
  'use strict';

  var SLUG = 'xiaoshuang';
  var view = document.getElementById('xsView');
  var liveEl = document.getElementById('xsLive');
  var lightboxDialog = document.getElementById('lightboxDialog');
  var lbTitle = document.getElementById('lbTitle');
  var lbBody = document.getElementById('lbBody');
  var toastEl = document.getElementById('xsToast');

  var state = { data: null, route: 'home' };
  var ui = { clipPlat: 'all', galFilter: 'all', memeQ: '', memeCat: 'all', openMemeId: 0, submitKind: 'clip' };
  var toastTimer = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fmtDur(sec) { var s = Math.max(0, Math.round(Number(sec) || 0)); if (s <= 0) return '未开播'; if (s < 60) return '1 分钟'; var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h > 0 ? (m > 0 ? h + '小时' + m + '分' : h + '小时') : (m + ' 分钟'); }
  function fmtInt(n) { return (Number(n) || 0).toLocaleString('zh-CN'); }
  function toast(msg) {
    toastEl.textContent = msg; toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 3200);
  }
  if (document.getElementById('lbClose')) document.getElementById('lbClose').onclick = function () { lightboxDialog.close(); };

  function openLightbox(item) {
    if (!lightboxDialog || !item) return;
    lbTitle.textContent = item.title || '拍立得大图';
    lbBody.innerHTML = '<img src="' + esc(item.image_url) + '" alt="' + esc(item.title) + '"><div style="margin-top:14px"><a class="xs-btn xs-btn-sky" href="' + esc(item.image_url) + '" download>下载原图<svg class="ni-ico ni-ico-d" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3.2v6.6"/><path d="M5 7.2l3 3 3-3"/><path d="M3.2 12.6h9.6"/></svg></a></div>';
    lightboxDialog.showModal();
  }

  function parseRoute() {
    var h = (location.hash || '#/home').replace(/^#\/?/, '').split('?')[0].toLowerCase();
    if (h === 'memes') return 'archive';
    if (h === 'stickers') return 'clips';
    return ['home', 'archive', 'clips', 'gallery', 'wall', 'submit'].indexOf(h) >= 0 ? h : 'home';
  }
  function syncNav() {
    document.querySelectorAll('[data-route]').forEach(function (a) {
      a.classList.toggle('is-on', a.getAttribute('data-route') === state.route);
    });
  }

  function renderHome(d) {
    var s = d.star;
    var liveOn = s.live && s.live.live_status === 'ON';
    return '<div class="xs-page">' +
      '<div class="balcony-hero">' +
        '<div class="instax-stack">' +
          '<div class="instax-back" aria-hidden="true"></div>' +
          '<div class="instax-card">' +
            '<img src="' + esc(s.cover_url || '/stars/xiaoshuang/cover.jpg') + '" alt="小爽晴空樱花拍立得日记" fetchpriority="high">' +
            '<div class="instax-foot"><span>SUMMER SODA · SKY DIARY</span><span>ROOM ' + esc(s.room_id) + '</span></div>' +
          '</div>' +
        '</div>' +
        '<section class="diary-intro">' +
          '<div class="di-chip"><img src="' + esc(s.avatar_proxy) + '" alt="' + esc(s.name) + '"><span>' + esc(s.name) + ' · 粉丝牌 爽儿</span></div>' +
          '<h1>晴空、冰汽水与小爽的樱花日记</h1>' +
          '<p>' + esc(s.bio) + '</p>' +
          '<div class="fizz-stats">' +
            '<div class="fizz"><small>今日直播时长</small><strong>' + esc(fmtDur(s.live ? s.live.live_seconds : 0)) + '</strong></div>' +
            '<div class="fizz"><small>今日弹幕</small><strong>' + fmtInt(s.live ? s.live.chats : 0) + '</strong></div>' +
            '<div class="fizz"><small>晴空状态</small><strong>' + (liveOn ? '开播中' : '充电中') + '</strong></div>' +
          '</div>' +
          '<div class="xs-acts">' +
            '<a class="xs-btn xs-btn-sky" href="' + esc(s.huya_url) + '" target="_blank" rel="noopener noreferrer">进入虎牙直播间<svg class="ni-ico ni-ico-ur" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.8 11.2L11.2 4.8"/><path d="M5.8 4.8h5.4v5.4"/></svg></a>' +
            '<a class="xs-btn xs-btn-pink" href="#/archive">新人入坑档案</a>' +
            '<a class="xs-btn" href="#/wall">写应援便签</a>' +
          '</div>' +
        '</section>' +
      '</div>' +
      window.NiuniuStarModules.renderHomeExtras(d) +
    '</div>';
  }

  function render() {
    if (!state.data || !window.NiuniuStarModules) return;
    syncNav();
    var d = state.data;
    if (liveEl) {
      var on = d.star.live && d.star.live.live_status === 'ON';
      liveEl.classList.toggle('is-on', on);
      liveEl.innerHTML = '<i></i>' + (on ? ('直播中 · ' + fmtDur(d.star.live.live_seconds)) : ('休息中 · 今日弹幕 ' + fmtInt(d.star.live ? d.star.live.chats : 0)));
    }
    var M = window.NiuniuStarModules;
    var html = '';
    if (state.route === 'home') html = renderHome(d);
    else if (state.route === 'archive') html = '<div class="xs-page">' + M.renderArchivePage(d, ui) + '</div>';
    else if (state.route === 'clips') html = '<div class="xs-page">' + M.renderClipsPage(d, ui) + '</div>';
    else if (state.route === 'gallery') html = '<div class="xs-page">' + M.renderGalleryPage(d, ui) + '</div>';
    else if (state.route === 'wall') html = '<div class="xs-page">' + M.renderWallPage(d) + '</div>';
    else if (state.route === 'submit') html = '<div class="xs-page">' + M.renderSubmitPage(d, ui) + '</div>';
    view.innerHTML = html;
  }

  window.NiuniuStarModules.bindInteractions({
    root: view,
    slug: SLUG,
    getData: function () { return state.data; },
    ui: ui,
    rerender: render,
    toast: toast,
    openLightbox: openLightbox,
  });

  function showLoadError(msg) {
    if (liveEl) {
      liveEl.classList.remove('is-on');
      liveEl.textContent = '暂时离线';
    }
    if (!view) return;
    if (window.NNCore && typeof window.NNCore.showNetError === 'function') {
      view.textContent = '';
      window.NNCore.showNetError(view, msg, loadStar);
      return;
    }
    view.textContent = '';
    var box = document.createElement('div');
    box.className = 'xs-loading';
    box.setAttribute('role', 'alert');
    var p = document.createElement('p');
    p.textContent = msg;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'xs-btn xs-btn-sky';
    btn.textContent = '重新加载';
    btn.addEventListener('click', loadStar);
    box.appendChild(p);
    box.appendChild(btn);
    view.appendChild(box);
  }

  function loadStar() {
    if (view && !state.data) {
      view.textContent = '';
      var loading = document.createElement('div');
      loading.className = 'xs-loading';
      loading.textContent = '正在翻开小爽的晴空樱花日记…';
      view.appendChild(loading);
    }
    fetch('/api/cosmos/star/' + SLUG, { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (d) {
        if (!d || !d.star) throw new Error('invalid');
        state.data = d;
        render();
      })
      .catch(function () {
        showLoadError('日记加载失败，请检查网络后重试');
      });
  }

  window.addEventListener('hashchange', function () { state.route = parseRoute(); render(); window.scrollTo({ top: 0, behavior: 'instant' }); });
  state.route = parseRoute();
  loadStar();
})();
