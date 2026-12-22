(function () {
  'use strict';

  var SLUG = 'liaoliao';
  var view = document.getElementById('bbView');

  var toastEl = document.getElementById('bbToast');

  var state = { data: null, route: 'home' };
  var ui = { clipPlat: 'all', galFilter: 'all', memeQ: '', memeCat: 'all', openMemeId: 0, submitKind: '' };
  var toastTimer = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function toast(msg) {
    toastEl.textContent = msg; toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 3200);
  }

  const openLightbox = BangbangLightbox.open;
  // 公共模块只给出点中的那一张，这里补上同一组的其它张，好左右翻
  function openWork(item) {
    const groups = [BangbangWorks.works(state.data, ui.galFilter), state.data.stickers || []];
    openLightbox(item, groups.find(list => list.includes(item)));
  }

  function parseRoute() {
    var parts = (location.hash || '#/home').replace(/^#\/?/, '').split('?');
    var h = parts[0].toLowerCase();
    // 「投一张写真」这类入口带着类型过来，直接展开对应表单
    if (h === 'submit') ui.submitKind = new URLSearchParams(parts[1]).get('kind') || '';
    if (h === 'memes') return 'archive';
    if (h === 'stickers') return 'clips';
    return ['home', 'archive', 'clips', 'gallery', 'wall', 'guides', 'games', 'submit'].indexOf(h) >= 0 ? h : 'home';
  }
  function syncNav() {
    document.querySelectorAll('[data-route]').forEach(function (a) {
      var on = a.getAttribute('data-route') === state.route;
      a.classList.toggle('is-on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      // 手机底栏没有「投稿」，它的入口在应援墙里

    });
  }

  const home = document.getElementById('home');

  const guidePanel = document.getElementById('guides');
  const guides = window.LiaoliaoGuides?.({ esc, toast });
  if (!guides) guidePanel.textContent = '小课堂未加载，请刷新页面重试。';
  // 复用总站水友入口。
  const members = window.NNMemberUI;
  if (members) {
    members.init({ mount:'#memberNavSlot' });
    // 用户可能在另一标签页登录或退出，也可能从浏览器的页面缓存返回。
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) members.refresh();
    });
    window.addEventListener('pageshow', e => { if (e.persisted) members.refresh(); });
  } else {
    document.getElementById('memberNavSlot').textContent = '账号加载失败';
  }

  const modules = window.NiuniuStarModules;
  const pages = {
    home: BangbangHome.home,
    archive: BangbangArchive.archive,
    clips: BangbangWorks.clips,
    gallery: BangbangWorks.gallery,
    wall: BangbangWall.wall,
    submit: BangbangWorks.submit
  };

  function render() {
    document.body.dataset.page=state.route;
    syncNav();
    home.hidden = state.route !== 'home';

    document.body.classList.toggle('inside', home.hidden);
    if (state.route === 'guides' || state.route === 'games') return;
    if (state.data) {
      const html = pages[state.route](state.data, ui);
      // 首页每分钟刷新一次数据，内容没变就不重画，避免闪动
      if (state.route === 'home') {
        if (view.shown !== html) BangbangHome.paint(view, html, openLightbox);
      } else if (state.route === 'archive') BangbangArchive.paint(view, html, state.data.memes||[]);
      else if (state.route === 'wall') BangbangWall.paint(view, html, state.data, toast);
      else if (state.route === 'clips') BangbangWorks.paintClips(view, html, render);
      else if (state.route === 'gallery') BangbangWorks.paintGallery(view, html, openLightbox);
      else BangbangWorks.paintSubmit(view, html);
      view.shown = html;
      return;
    } else if (state.error) {
      view.innerHTML = '<p class="message">档案数据暂时无法加载。 <button class="button" id="retry">重新连接</button></p>';
      document.getElementById('retry').onclick = load;
    } else {
      view.innerHTML = '<p class="message">正在加载档案动态…</p>';
    }
    view.shown = null;
  }

  document.addEventListener('portraitchange',()=>{if(state.data && state.route==='home')render()});
  function prepareData(data) {
    data.star = BangbangPages.correct(data.star);
    // 主站保留两次投稿，只在分站列表和灯箱中合并这对重复表情。
    const stickers = data.stickers || [];
    const isSalute = item => item.title?.trim() === '二等兵了了报道';
    if (stickers.some(item => Number(item.id) === 49 && isSalute(item))) {
      data.stickers = stickers.filter(item => Number(item.id) !== 47 || !isSalute(item));
    }
  }
  async function load() {
    if (state.loading) return;
    state.loading = true;
    state.error = false;
    if (!state.data) render();
    try {
      const response = await fetch('/api/cosmos/star/' + SLUG, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error(response.status);
      const data = await response.json();
      if (!data.star) throw new Error('缺少主播资料');
      prepareData(data);
      BangbangHome.today(data.star.live ?? null);
      if (data.star.live) BangbangPet.live(data.star.live.live_status === 'ON');
      if (!state.data || state.route === 'home') {
        state.data = data;
        render();
      }
    } catch (error) {
      console.warn('档案数据加载失败', error);
      state.error = true;
      BangbangHome.today(null);
      if (!state.data) render();
    } finally {
      state.loading = false;
    }
  }

  modules.bindInteractions({
    root: view, slug: SLUG, getData: () => state.data, ui,
    rerender: () => {
      if (state.data && state.data.star) prepareData(state.data);
      render();
    },
    openLightbox: openWork,
    toast: message => { toast(message); BangbangWall.settle(); }
  });
  // 小课堂和游乐园独立于档案刷新。
  const gamePanel = document.getElementById('games');
  function syncPanels() {
    const inGuides = state.route === 'guides', inGames = state.route === 'games';
    if ((inGuides || inGames) && !view.hidden) {
      // 移除上一栏的播放器，让名场面等模块按原有机制停止播放。
      view.replaceChildren();
      view.shown = null;
    }
    view.hidden = inGuides || inGames;
    if (inGuides || !guidePanel.hidden) {
      guidePanel.hidden = !inGuides;
      guides?.navigate(inGuides);
    }
    if (!inGames && gamePanel.hidden) return;
    if (inGames && !gamePanel.hidden) return window.LiaoliaoGames?.navigate();
    gamePanel.hidden = !inGames;
    const games = window.LiaoliaoGames;
    if (!inGames) {
      games?.destroy();
      gamePanel.replaceChildren();
    } else if (games) {
      gamePanel.innerHTML = games.renderPage();
      games.mount(gamePanel, { toast, data:state.data });
    } else {
      gamePanel.textContent = '游乐园未加载，请刷新页面重试。';
    }
  }
  window.addEventListener('hashchange', () => {
    const from=state.route,to=parseRoute();
    window.turn92(from,to,()=>{
      if(parseRoute()!==to)return;
      state.route=to;
      syncPanels();
      render();
      if(to==='home')load();
    });
  });
  BangbangWorks.watch(render);
  state.route = parseRoute();
  syncPanels();
  load();
  // 首页每分钟刷新；别的页面三分钟看一次开播了没，不重画
  let ticks = 0;
  setInterval(() => {
    if (!document.hidden && (state.route === 'home' || ++ticks % 3 === 0)) load();
  }, 60000);
  const hero = home.querySelector('#glow85');
  let pastAt = hero.offsetHeight * .82 - 64;
  const onScroll = () => {
    const past = !home.hidden && scrollY > pastAt;
    document.body.classList.toggle('scrolled', scrollY > 24);
    document.body.classList.toggle('past', past);
  };
  new ResizeObserver(([entry]) => {
    pastAt = entry.contentRect.height * .82 - 64;
    onScroll();
  }).observe(hero);
  addEventListener('scroll', onScroll, {passive: true});
  onScroll();
})();
