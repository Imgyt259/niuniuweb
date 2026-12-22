// 首页和内页共用同一份主题与封面配置。
const dayCycle = (() => {
  if (new URLSearchParams(location.search).get('motion') === 'full') {
    document.documentElement.dataset.previewMotion = 'full';
  }
  const storageKey = 'liaoliao.dayMode';
  const modes = ['auto', 'summer', 'sea', 'sunset', 'night', 'christmas'];
  // data-theme 供环境音、桌宠和天气使用；data-scene 驱动 scenes.css 里的颜色变量。
  const scenes = {summer: 'dawn', sea: 'noon', sunset: 'dusk', night: 'night', christmas: 'christmas'};
  const portraits=[['photo-night-1','night','回眸','#ffe1ac'],['photo-noon-1','sea','青花与绿叶','#f6efc6'],['hero-night','sunset','暖灯','#f9d8c9']];
  let mode='night';
  try{const saved=localStorage.getItem(storageKey);if(portraits.some(p=>p[1]===saved))mode=saved}catch{}
  const currentPortrait=()=>portraits.find(p=>p[1]===mode)||portraits[0];
  function resolve() {return mode}
  function apply(key) {
    const root = document.documentElement;
    root.dataset.scene = scenes[key];
    root.dataset.theme = key;
    const choice=portraits.find(p=>p[1]===key);
    if(choice)root.style.setProperty('--glow-ink',choice[3]);
  }

  const widths = {summer:1152, sea:1440, sunset:1440, night:1151};
  const sizes = '(max-width:860px) 100vw, 72vw';
  function candidates(key) {
    const path = '/stars/liaoliao/assets/hero-' + key;
    const small = path + '-640.webp 640w, ' + path + '-960.webp 960w';
    return small + ', ' + path + '.webp ' + widths[key] + 'w';
  }

  // 四张大图只先下载当前景，其余等切换到或页面空闲时再取。
  function loadPhoto(key, urgent) {
    const img = document.querySelector('.portrait.' + key);
    if (!img) return;
    if (urgent) img.fetchPriority = 'high';
    if (img.hasAttribute('src')) return;
    if (!document.querySelector('.portrait[aria-hidden]')) {
      // 首屏直接复用 head 预载的高清原图，不经过缩略图或渐进替换。
      document.querySelectorAll('.portrait').forEach(item => item.setAttribute('aria-hidden', item !== img));
      img.decoding = 'sync';
      if (key !== 'christmas') img.addEventListener('error', () => {
        img.src = img.dataset.full.replace('.webp', '-960.webp');
      }, {once:true});
    } else if (key !== 'christmas') {
      img.sizes = sizes;
      img.srcset = candidates(key);
    }
    img.src = img.dataset.full;
  }

  const initial = resolve(new Date());
  apply(initial);
  // 解析页面头部时就请求当前景的高清图。
  if (/^(#\/?(home)?)?$/.test(location.hash)) {
    const photo = document.createElement('link');
    photo.rel = 'preload';
    photo.as = 'image';
    photo.fetchPriority = 'high';
    photo.href = '/stars/liaoliao/assets/'+currentPortrait()[0]+'.webp';
    document.head.append(photo);
  }
  const dust = new Image();
  function warmChristmas() {
    if (!dust.src) dust.src = '/stars/liaoliao/assets/christmas-dust.webp?v=7';
  }
  if (initial === 'christmas' && !matchMedia('(prefers-reduced-motion: reduce)').matches) warmChristmas();
  const pets = {summer:'E', sea:'C', sunset:'H', night:'D', christmas:'A'};
  const petKey = 'liaoliao.looks.v5';
  let petState = {};
  try { petState = JSON.parse(localStorage.getItem(petKey)) || {}; } catch {}
  const chosen = /^[A-H]$/.test(petState.mode||'');
  // 小图是三列精灵表，每帧只有 160px，只用于缩略图和低像素密度的底栏。
  function petSource(who, mini = false) {
    if(who==='A')return '/stars/liaoliao/assets/snow83.webp';
    if(who==='G'||who==='H')return '/stars/liaoliao/assets/arrival.webp';
    const compact = mini || (matchMedia('(max-width:860px)').matches && devicePixelRatio <= 2);
    return '/stars/liaoliao/assets/pet-' + who + (compact ? '-480' : '') + '.webp';
  }
  const firstPet = new Image();
  firstPet.fetchPriority = 'high';
  firstPet.src = petSource(chosen ? petState.mode : petState.mode==='auto'?pets[initial]:'G', petState.mini === true);
  return {
    dust, warmChristmas, pets, petKey, petState, firstPet, petSource,
    portraits,currentPortrait,resolve,
    apply,
    loadPhoto,
    get mode() { return mode; },
    select(value) {
      if (!modes.includes(value)) return;
      mode = value;
      const url = new URL(location.href);
      if (url.searchParams.get('theme') === 'christmas') {
        url.searchParams.delete('theme');
        history.replaceState(history.state, '', url);
      }
      try { localStorage.setItem(storageKey, mode); } catch {}
    }
  };
})();
