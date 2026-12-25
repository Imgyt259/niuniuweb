(function () {
  'use strict';

  var SLUG = 'bangbang';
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
  document.getElementById("fullPhoto").onclick = () => {
    // 首屏显示哪张就打开哪张
    document.getElementById('scene-print').click();
  };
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
    return ['home', 'archive', 'clips', 'gallery', 'wall', 'submit'].indexOf(h) >= 0 ? h : 'home';
  }
  function syncNav() {
    document.querySelectorAll('[data-route]').forEach(function (a) {
      var on = a.getAttribute('data-route') === state.route;
      a.classList.toggle('is-on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      // 手机底栏没有「投稿」，它的入口在应援墙里
      a.classList.toggle('is-near', state.route === 'submit' && a.getAttribute('data-route') === 'wall');
    });
  }

  const home = document.getElementById('home');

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
    syncNav();
    home.hidden = state.route !== 'home';
    document.body.classList.toggle('inside', home.hidden);
    if (state.data) {
      const html = pages[state.route](state.data, ui);
      // 首页每分钟刷新一次数据，内容没变就不重画，避免闪动
      if (state.route === 'home') {
        if (view.shown !== html) BangbangHome.paint(view, html, openLightbox);
      } else if (state.route === 'archive') BangbangArchive.paint(view, html);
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

  const greetings = {
    summer: '早呀，和邦邦去吹吹风',
    sea: '正午，去海边看白鸥',
    sunset: '陪邦邦等一场日落',
    christmas: '陪邦邦等一场初雪',
    night: '夜深了，听一会儿雨'
  };
  const root = document.documentElement;
  const choices = document.querySelectorAll('[data-choice]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let photoFrame;
  function setTheme(key) {
    dayCycle.apply(key);
    home.querySelector('.greeting').textContent = greetings[key];
    const inscription = home.querySelector('.colophon');
    inscription.querySelector('span').textContent = greetings[key].replace('，', '　');
    inscription.querySelector('b').textContent = home.querySelector('[data-choice="' + key + '"] span').textContent;
    // 合并同一帧内的多次切换。
    cancelAnimationFrame(photoFrame);
    photoFrame = requestAnimationFrame(() => {
      if (state.data && state.route === 'home') render();
    });
    const index = scenes.findIndex(b => b.dataset.choice === key);
    for (const step of home.querySelectorAll('[data-step-scene]')) {
      const next = scenes[(index + Number(step.dataset.stepScene) + scenes.length) % scenes.length];
      step.dataset.target = next.dataset.choice;
      step.title = next.querySelector('span').textContent;
    }
  }
  const scenes = [...home.querySelectorAll('[data-choice]')];
  function stepScene(direction) {
    const step = home.querySelector('[data-step-scene="' + direction + '"]');
    coverPeriod=null;
    dayCycle.select(step.dataset.target);
    syncDay();
  }
  home.querySelectorAll('[data-step-scene]').forEach(button => {
    button.addEventListener('click', () => stepScene(button.dataset.stepScene));
  });
  let start;
  home.addEventListener('pointerdown', e => {
    start = e.isPrimary && e.pointerType === 'touch' && !e.target.closest('a,button') ? e : null;
  });
  home.addEventListener('pointercancel', () => { start = null; });
  home.addEventListener('pointerup', e => {
    if (!start || start.pointerId !== e.pointerId) return;
    const dx = e.clientX - start.clientX, dy = e.clientY - start.clientY;
    start = null;
    if (Math.abs(dx) > Math.max(52, Math.abs(dy) * 1.6)) stepScene(dx < 0 ? 1 : -1);
  });
  const clock = document.querySelector('.chapter time');
  // 海边封面从清晨起笔，圣诞两天改从圣诞景起笔。只覆盖本次进入，下一时段或手动换景恢复正常联动。
  let coverPeriod;
  document.addEventListener('cover-selected',()=>{
    coverPeriod=dayCycle.resolve(new Date());
    syncDay();
  });
  function syncDay() {
    const now = new Date();
    const period = dayCycle.resolve(now);
    if(period!==coverPeriod)coverPeriod=null;
    const key = coverPeriod ? (dayCycle.festive(now) ? 'christmas' : 'summer') : period;
    if (root.dataset.theme !== key || !clock.textContent) setTheme(key);
    const auto = dayCycle.mode === 'auto';
    const stamp = now.toTimeString().slice(0, 5);
    if (clock.dateTime === stamp && clock.dataset.mode === dayCycle.mode && clock.dataset.scene === key) return;
    clock.dataset.mode = dayCycle.mode;
    clock.dataset.scene = key;
    clock.dateTime = stamp;
    clock.textContent = stamp;
    choices.forEach(button => {
      button.setAttribute('aria-pressed', button.dataset.choice === (coverPeriod&&!auto ? key : dayCycle.mode));
      button.classList.toggle('current', auto && button.dataset.choice === key);
    });
  }
  choices.forEach(button => button.addEventListener('click', () => {
    coverPeriod=null;
    const turnOff = button.dataset.choice === 'auto' && dayCycle.mode === 'auto';
    dayCycle.select(turnOff ? root.dataset.theme : button.dataset.choice);
    syncDay();
  }));
  syncDay();
  setInterval(() => { if (document.hidden) return; syncDay(); }, 10000);
  window.addEventListener('pageshow', syncDay);
  document.addEventListener('visibilitychange', syncDay);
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
      data.star = BangbangPages.correct(data.star);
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
      if (state.data && state.data.star) state.data.star = BangbangPages.correct(state.data.star);
      render();
    },
    openLightbox: openWork,
    toast: message => { toast(message); BangbangWall.settle(); }
  });
  window.addEventListener('hashchange', () => {
    state.route = parseRoute();
    render();
    window.scrollTo(0, 0);
    if (state.route === 'home') load();
  });
  document.querySelector('.live-strip').onclick = () =>
    view.scrollIntoView({block: 'start', behavior: reduced.matches ? 'auto' : 'smooth'});
  BangbangWorks.watch(render);
  state.route = parseRoute();
  load();
  // 首页每分钟刷新；别的页面三分钟看一次开播了没，不重画
  let ticks = 0;
  setInterval(() => {
    if (document.hidden) return;
    if (state.route === 'home' || ++ticks % 3 === 0) load();
  }, 60000);
  const hero = home.querySelector('figure');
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
