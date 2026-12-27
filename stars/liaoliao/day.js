// 首页和内页共用同一份主题与封面配置。
const dayCycle = (() => {
  const params = new URLSearchParams(location.search);
  if (params.get('motion') === 'full') {
    document.documentElement.dataset.previewMotion = 'full';
  }
  // data-theme 供环境音、桌宠和天气使用；data-scene 驱动 scenes.css 里的颜色变量。
  const scenes = {summer: 'dawn', sea: 'noon', sunset: 'dusk', night: 'night', christmas: 'christmas'};
  const portraits = [
    ['photo-night-1.webp', 'night', '回眸', '#ffe1ac'],
    ['photo-noon-1.webp', 'sea', '青花与绿叶', '#f6efc6'],
    ['hero-night.webp', 'sunset', '暖灯', '#f9d8c9'],
    ['christmas-bunny.jpg', 'christmas', '圣诞特辑 · 兔耳了了', '#ffe3ac']
  ];
  const portraitSrc = portrait => '/stars/liaoliao/assets/' + portrait[0];
  const hasPortrait = theme => portraits.some(p => p[1] === theme);
  // 未指定 theme 的节日先识别日期，注册同名封面后自动启用。
  const calendar = [
    {id:'spring-festival', name:'春节', lunar:true, includeEve:true, start:'01-01', end:'01-07'},
    {id:'lantern', name:'元宵', lunar:true, start:'01-15'},
    {id:'dragon-boat', name:'端午', lunar:true, start:'05-05'},
    {id:'qixi', name:'七夕', lunar:true, start:'07-07'},
    {id:'mid-autumn', name:'中秋', lunar:true, start:'08-15'},
    {id:'christmas', theme:'christmas', start:'12-25', opening:true}
  ];

  // 由 .NET ChineseLunisolarCalendar 的年首、月长和闰月数据生成，避免不同 ICU 版本相差一天。
  // 高位为正月初一距公历元旦的天数；第 4–16 位依次标记各月是否 30 天（含闰月）；
  // 低 4 位表示在哪个月后置闰，0 表示无闰月。
  const lunarYears = [
    0x627520, 0x4cea50, 0x3964a5, 0x5c64b0, 0x44a9b0, 0x315564, 0x5656a0, 0x40b590, 0x2b7522, 0x507520, // 1901–1910
    0x3bb256, 0x60b250, 0x48a4b0, 0x334ab5, 0x582ad0, 0x4256b0, 0x2cb692, 0x52da90, 0x3fd927, 0x64e920, // 1911–1920
    0x4cd250, 0x37a4d5, 0x5ca560, 0x462b60, 0x2f5b54, 0x566d40, 0x40ea90, 0x2de922, 0x50e920, 0x3ad266, // 1921–1930
    0x5e52b0, 0x48a570, 0x332b65, 0x58b5a0, 0x446d40, 0x2eec93, 0x527490, 0x3d6937, 0x62a930, 0x4c52b0, // 1931–1940
    0x34a5b6, 0x5aaad0, 0x4656a0, 0x31b554, 0x56ba40, 0x40b490, 0x2ba932, 0x50a950, 0x3952d7, 0x5e5360, // 1941–1950
    0x48aad0, 0x355aa5, 0x585b20, 0x42da50, 0x2fd4a3, 0x54d4a0, 0x3ca958, 0x60a970, 0x4c5560, 0x36ab56, // 1951–1960
    0x5aad50, 0x466d20, 0x30ea54, 0x56ea50, 0x4064a0, 0x28c973, 0x4ea9b0, 0x3b55a7, 0x5e56a0, 0x48b690, // 1961–1970
    0x357525, 0x5ab520, 0x42b250, 0x2d64b4, 0x52a4b0, 0x3d4ab8, 0x602ad0, 0x4a56d0, 0x36b696, 0x5cda90, // 1971–1980
    0x46d920, 0x31d254, 0x56d250, 0x41a4da, 0x64a560, 0x4e2b60, 0x385b56, 0x5e6d50, 0x48ea90, 0x35e925, // 1981–1990
    0x5ae920, 0x44d260, 0x2ca563, 0x50a570, 0x3d4d68, 0x6235a0, 0x4a6d50, 0x376c95, 0x5c7490, 0x466930, // 1991–2000
    0x2f52b4, 0x5452b0, 0x3ea5b0, 0x2b55a2, 0x4e56a0, 0x39b557, 0x60ba40, 0x4ab490, 0x33a935, 0x58a950, // 2001–2010
    0x4252d0, 0x2caad4, 0x50ab50, 0x3d5aa9, 0x625d20, 0x4cda50, 0x37d4a6, 0x5cd4a0, 0x46c950, 0x3152e4, // 2011–2020
    0x545560, 0x3eab50, 0x2b5b22, 0x506d20, 0x38ea56, 0x5e7250, 0x4864b0, 0x32c975, 0x56cab0, 0x4255a0, // 2021–2030
    0x2cad63, 0x52b690, 0x3d752b, 0x62b520, 0x4cb250, 0x37a4b6, 0x5aa4b0, 0x444ab0, 0x2e55b5, 0x545ad0, // 2031–2040
    0x3eb6a0, 0x2bb522, 0x50d920, 0x3bd257, 0x5ed250, 0x48a550, 0x334ad5, 0x584b60, 0x405b50, 0x2cdaa3, // 2041–2050
    0x52ec90, 0x3fe928, 0x62e920, 0x4cd260, 0x36a566, 0x5aa570, 0x444d60, 0x2e6d54, 0x547550, 0x407490, // 2051–2060
    0x28e933, 0x4e6930, 0x3952b7, 0x5e52b0, 0x46a5b0, 0x3355a5, 0x5856a0, 0x42b650, 0x2d74a4, 0x52b4a0, // 2061–2070
    0x3da958, 0x62a950, 0x4a52d0, 0x34aad6, 0x5aab50, 0x465aa0, 0x2eba54, 0x54da50, 0x40d4a0, 0x2bc953, // 2071–2080
    0x4ec960, 0x3994e7, 0x5e5560, 0x48ab50, 0x335b25, 0x586d20, 0x42ea50, 0x2ee4a4, 0x5068b0, 0x3ac978, // 2081–2090
    0x604ab0, 0x4a55b0, 0x34ad66, 0x5ab6a0, 0x467520, 0x317254, 0x54b450, 0x3ea8b0, 0x2949b2, 0x4e4ab0, // 2091–2100
  ];
  const monthDay = (m, d) => String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  function lunarDate(date, addDays = 0) {
    // 取访客本地年月日后再用 UTC 算整天差，避开夏令时和跨时区偏移。
    let year = date.getFullYear();
    const day = Date.UTC(year, date.getMonth(), date.getDate() + addDays);
    for (let i = 0; i < 2; i++, year--) {
      const code = lunarYears[year - 1901];
      if (!code) continue;
      let offset = (day - Date.UTC(year, 0, 1)) / 86400000 - (code >>> 17);
      if (offset < 0) continue;
      const leap = code & 15;
      for (let slot = 1; slot <= (leap ? 13 : 12); slot++) {
        const days = 29 + ((code >>> (slot + 3)) & 1);
        if (offset < days) {
          // 闰月不重复过节，之后的月份仍按原月序识别。
          if (leap && slot === leap + 1) return null;
          const month = leap && slot > leap ? slot - 1 : slot;
          return {year, md:monthDay(month, offset + 1)};
        }
        offset -= days;
      }
      break;
    }
    return null;
  }

  function findHoliday(date, entries = calendar) {
    const solar = {year:date.getFullYear(), md:monthDay(date.getMonth() + 1, date.getDate())};
    const lunar = lunarDate(date);
    let detected = null;
    for (const entry of entries) {
      // 除夕可能是腊月廿九或三十，按次日正月初一归入同一春节档。
      const tomorrow = entry.includeEve ? lunarDate(date, 1) : null;
      const isEve = tomorrow?.md === '01-01';
      const current = isEve ? tomorrow : entry.lunar ? lunar : solar;
      if (!current) continue;
      const {md} = current;
      const {start, end = start} = entry;
      const wraps = end < start;
      if (wraps ? md < start && md > end : md < start || md > end) continue;
      const year = current.year - (wraps && md <= end ? 1 : 0);
      if (entry.year != null && entry.year !== year) continue;
      const theme = entry.theme ?? entry.id;
      const match = {...entry, year};
      if (isEve) match.name = '除夕';
      if (hasPortrait(theme)) return {...match, theme};
      if (!entry.theme && !detected) detected = match;
    }
    return detected;
  }
  const holiday = findHoliday(new Date());
  document.documentElement.classList.toggle('holiday', !!holiday);
  if (holiday) document.documentElement.dataset.holiday = holiday.id;
  // 复用原有圣诞偏好键，跨年活动的前后两段也共用一份选择。
  const period = holiday?.theme && holiday.id + '.' + holiday.year;
  const storageKey = period ? 'liaoliao.dayMode.' + period : 'liaoliao.dayMode';
  let mode = holiday?.theme ?? 'night';
  try {
    const saved = localStorage.getItem(storageKey);
    if (hasPortrait(saved)) mode = saved;
  } catch {}
  if (hasPortrait(params.get('theme'))) mode = params.get('theme');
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

  // 各主题在 defer 脚本中注册开屏。等首图就绪，用户已经开始操作时不再打断。
  function onOpening(theme, start) {
    const preview = params.get('opening') === '1';
    if (theme !== mode || params.get('opening') === '0') return;
    if (!preview && (!holiday?.opening || holiday.theme !== theme)) return;
    if (!isHome || (params.get('motion') !== 'full' && matchMedia('(prefers-reduced-motion:reduce)').matches)) return;
    const key = 'liaoliao.opening.' + period;
    if (!preview) {
      try { if (localStorage.getItem(key)) return; } catch { return; }
    }
    const guard = new AbortController();
    const cancel = () => guard.abort();
    for (const type of ['pointerdown', 'keydown', 'hashchange', 'pagehide', 'portraitchange']) {
      window.addEventListener(type, cancel, {capture:true, signal:guard.signal});
    }
    document.addEventListener('DOMContentLoaded', async () => {
      const image = document.querySelector('#glow85 .shot85 img');
      try { await image?.decode(); } catch { cancel(); return; }
      if (guard.signal.aborted) return;
      cancel();
      if (!image?.naturalWidth || document.hidden || scrollY > 4 || mode !== theme ||
          document.body.dataset.page !== 'home' || document.querySelector('dialog[open]')) return;
      if (start() && !preview) {
        try { localStorage.setItem(key, '1'); } catch {}
      }
    }, {once:true, signal:guard.signal});
  }
  const initial = resolve();
  apply(initial);
  // 解析页面头部时就请求当前景的高清图。
  const isHome = /^(#\/?(home)?)?$/i.test(location.hash.split('?')[0]);
  if (isHome) {
    const photo = document.createElement('link');
    photo.rel = 'preload';
    photo.as = 'image';
    photo.fetchPriority = 'high';
    photo.href = portraitSrc(currentPortrait());
    document.head.append(photo);
  }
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
    holiday, findHoliday, onOpening,
    pets, petKey, petState, firstPet, petSource,
    portraits,portraitSrc,currentPortrait,resolve,
    apply,
    loadPhoto,
    get mode() { return mode; },
    select(value) {
      if (!hasPortrait(value) && value !== 'auto' && value !== 'summer') return;
      mode = value;
      const url = new URL(location.href);
      if (hasPortrait(url.searchParams.get('theme')) || url.searchParams.has('opening')) {
        url.searchParams.delete('theme');
        url.searchParams.delete('opening');
        history.replaceState(history.state, '', url);
      }
      try { localStorage.setItem(storageKey, mode); } catch {}
    }
  };
})();
