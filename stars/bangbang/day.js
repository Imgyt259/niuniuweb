// Apply the saved mode before first paint. Older theme-only visits start on Auto.
const dayCycle = (() => {
  const storageKey = 'bangbang.dayMode';
  const modes = ['auto', 'summer', 'sea', 'sunset', 'night', 'christmas'];
  // data-theme 供环境音、桌宠和天气使用；data-scene 驱动 scenes.css 里的颜色变量。
  const scenes = {summer: 'dawn', sea: 'noon', sunset: 'dusk', night: 'night', christmas: 'christmas'};
  let mode = 'auto';
  try {
    const saved = localStorage.getItem(storageKey);
    if (modes.includes(saved)) mode = saved;
  } catch {}

  if (new URLSearchParams(location.search).get('theme') === 'christmas') mode = 'christmas';

  const festive = now => now.getMonth() === 11 && [24, 25].includes(now.getDate());
  function resolve(now) {
    if (mode !== 'auto') return mode;
    if (festive(now)) return 'christmas';
    const hour = now.getHours();
    if (hour < 5 || hour >= 22) return 'night';
    if (hour < 11) return 'summer';
    if (hour < 17) return 'sea';
    return 'sunset';
  }

  function apply(key) {
    const root = document.documentElement;
    root.dataset.scene = scenes[key];
    root.dataset.theme = key;
  }

  const initial = resolve(new Date());
  apply(initial);
  // 手机照片最多一屏宽，960 的图已经够清楚；开了省流也用它。看大图仍是原图
  const thrifty = navigator.connection?.saveData === true;
  const lean = thrifty || matchMedia('(max-width:680px)').matches;
  const large = name => '/stars/bangbang/assets/' + name + (lean ? '-960.webp' : name === 'hero-christmas' ? '.jpg' : '.webp');
  // 首屏大照片
  const covers = {summer: 'hero-summer', sea: 'photo-noon-1', sunset: 'hero-sunset', night: 'photo-night-1', christmas: 'hero-christmas'};
  if (/^(#\/?(home)?)?$/.test(location.hash)) {
    if (!document.getElementById('overture').open) fetchCover(covers[initial], 'high');
    // 从大厅进首页平时是清晨那张，圣诞两天是圣诞那张；等大厅自己的图下完再取
    else if (!thrifty) addEventListener('load', () => fetchCover(covers[festive(new Date()) ? 'christmas' : 'summer'], 'low'), {once: true});
  }
  function fetchCover(name, priority) {
    const img = new Image();
    img.fetchPriority = priority;
    img.src = large(name);
  }
  // 大厅看过没有，只记在这台设备上
  const hallKey = 'bangbang.hall';
  const hall = {
    get met() { try { return localStorage.getItem(hallKey) === '1'; } catch { return false; } },
    meet() { try { localStorage.setItem(hallKey, '1'); } catch {} }
  };
  if (document.getElementById('overture').open) hall.meet();
  const dust = new Image();
  function warmChristmas() {
    if (!dust.src) dust.src = '/stars/bangbang/assets/christmas-dust.webp?v=12';
  }
  if (initial === 'christmas' && !matchMedia('(prefers-reduced-motion: reduce)').matches) warmChristmas();
  const pets = {summer:'A', sea:'D', sunset:'B', night:'C', christmas:'B'};
  const petKey = 'bangbang.pet.v1';
  let petState = {};
  try { petState = JSON.parse(localStorage.getItem(petKey)) || {}; } catch {}
  const chosen = ['A','B','C','D'].includes(petState.mode) ||
    (petState.mode === 'E' && petState.unlocked === true);
  // 小图是三列精灵表，每帧只有 160px，只用于缩略图和低像素密度的底栏。
  function petSource(who, mini = false) {
    const compact = mini || (matchMedia('(max-width:860px)').matches && devicePixelRatio <= 2);
    return '/stars/bangbang/assets/pet-' + who + (compact ? '-480' : '') + (who === 'E' ? '.webp?v=2' : '.webp');
  }
  const firstPet = new Image();
  firstPet.fetchPriority = matchMedia('(max-width:680px)').matches ? 'low' : 'high';
  firstPet.src = petSource(chosen ? petState.mode : pets[initial], true);
  return {
    hall, thrifty, large, covers, dust, warmChristmas, pets, petKey, petState, firstPet, petSource,
    resolve, festive,
    apply,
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
