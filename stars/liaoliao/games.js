/* 知了游乐园 · 6款互动小游戏（12兔抽签图鉴、哄了了早睡、CS2几何靶场、老i了单多选测试、草莓晴天接接乐、白月光胶片翻翻乐） */
(() => {
  'use strict';

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);

  const STORE_MEDALS = 'liaoliao.games.medals.v1';
  const STORE_DEX = 'liaoliao.games.fortuneDex.v1';
  const STORE_AIM_BOARD = 'liaoliao.games.aimBoard.v1';
  const STORE_BERRY_BEST = 'liaoliao.games.berryBest.v1';
  const STORE_MEM_BEST = 'liaoliao.games.memBest.v1';
  const STORE_SFX = 'liaoliao.games.sfx.v1';

  const MEDAL_DEFS = [
    { id: 'dex4', icon: '🐇', label: '兔签小收藏' },
    { id: 'dex8', icon: '👑', label: '萌兔图鉴王' },
    { id: 'sleep', icon: '🛏️', label: '护肝哄睡师' },
    { id: 'aim', icon: '🎯', label: '大地球枪男' },
    { id: 'quiz', icon: '🎓', label: '十级老i了' },
    { id: 'berry', icon: '🍓', label: '草莓捕手' },
    { id: 'memory', icon: '🎞️', label: '胶片记忆家' }
  ];
  const medalIds = MEDAL_DEFS.map(m => m.id);

  // -------------------- 零依赖 Web Audio 轻量音效 --------------------
  let sfxCtx = null;
  let sfxEnabled = true;
  try {
    if (localStorage.getItem(STORE_SFX) === '0') sfxEnabled = false;
  } catch {}

  function tone(freq, dur = 0.14, type = 'sine', vol = 0.16, delay = 0) {
    if (!sfxEnabled) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!sfxCtx) sfxCtx = new AC();
      if (sfxCtx.state === 'suspended') sfxCtx.resume().catch(() => {});
      const t = sfxCtx.currentTime + delay;
      const osc = sfxCtx.createOscillator();
      const g = sfxCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g).connect(sfxCtx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {}
  }

  const SFX = {
    pop: (n = 0) => tone(520 + (n % 10) * 28, 0.08, 'triangle', 0.14),
    flip: () => tone(620, 0.06, 'sine', 0.11),
    blink: () => { tone(880, 0.07, 'sine', 0.14); tone(1320, 0.11, 'triangle', 0.13, 0.04); },
    good: () => { tone(784, 0.08, 'triangle', 0.15); tone(1046.5, 0.12, 'sine', 0.14, 0.05); },
    bad: () => tone(210, 0.16, 'sawtooth', 0.12),
    win: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.34, 'sine', 0.15, i * 0.08)),
    draw: () => { tone(440, 0.1, 'triangle', 0.13); tone(659.25, 0.16, 'sine', 0.14, 0.09); tone(880, 0.25, 'sine', 0.14, 0.18); }
  };

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  }
  function writeJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }

  let activeRoot = null;
  let activeCtx = null;
  let activeTab = null;
  let aimSubMode = 'range'; // 'range' | 'sleep'
  let scenery = null;
  const playing = (id) => {
    if (document.hidden) return false;
    if (id === 'aim') return activeTab === 'aim' && aimSubMode === 'range';
    if (id === 'sleep') return activeTab === 'aim' && aimSubMode === 'sleep';
    return activeTab === id;
  };
  const cleanups = [];
  const loopSyncs = [];

  function registerCleanup(fn) { cleanups.push(fn); }
  function registerLoopSync(fn) { loopSyncs.push(fn); }
  function syncLoops() { loopSyncs.forEach((fn) => fn()); }

  // 手机底栏包含安全区，桌面导航则在页头内。
  function gameViewport() {
    const header = document.querySelector('header');
    const nav = header.querySelector('nav');
    const bottom = getComputedStyle(nav).position === 'fixed'
      ? nav.getBoundingClientRect().top : window.innerHeight;
    return { top: header.getBoundingClientRect().bottom + 8, bottom: bottom - 8 };
  }

  function unlockMedal(id) {
    const unlocked = new Set(readJson(STORE_MEDALS, []));
    if (unlocked.has(id)) return;
    unlocked.add(id);
    writeJson(STORE_MEDALS, [...unlocked]);
    renderMedalsBar();
    const def = MEDAL_DEFS.find((m) => m.id === id);
    if (def && activeCtx?.toast) {
      activeCtx.toast(`🏅 解锁游乐园勋章：${def.icon} ${def.label}！`);
    }
  }

  function renderMedalsBar() {
    if (!activeRoot) return;
    const listEl = activeRoot.querySelector('#lgMedalsList');
    const titleEl = activeRoot.querySelector('#lgMedalsCount');
    if (!listEl) return;
    // 仅统计当前可获得的勋章，保留旧版存档中的其他记录。
    const saved = new Set(readJson(STORE_MEDALS, []));
    const unlocked = new Set(medalIds.filter(id => saved.has(id)));
    scenery?.light(unlocked);
    if (titleEl) titleEl.textContent = `${unlocked.size} / ${MEDAL_DEFS.length}`;
    listEl.innerHTML = MEDAL_DEFS.map((m) => `
      <span class="lg-medal ${unlocked.has(m.id) ? 'unlocked' : ''}" aria-label="${esc(m.label)}，${unlocked.has(m.id) ? '已解锁' : '未解锁'}" title="${unlocked.has(m.id) ? '已解锁' : '游玩对应小游戏解锁'}">
        ${m.icon} ${esc(m.label)}
      </span>
    `).join('');
  }

  // ==================== 四季抽兔签（12款独一无二的可爱手绘兔兔表情包） ====================
  const FORTUNES = [
    { id: 'moonlight', level: '上上签 · 白月光兔', title: '清冷心动', quote: '“这真的不是女明星吗？今天的好运断层领先！”', yi: '准点蹲晚间开播、玩一局胶片翻翻乐', ji: '提前下班、熬夜不睡', cap: '今天也是满分心动 ✨' },
    { id: 'strawberry', level: '甜心签 · 草莓干饭兔', title: '莓有烦恼', quote: '“一口一个甜甜的大草莓，今天所有的坏心情都会融化！”', yi: '买一盒新鲜草莓、穿白蓝粉柔和色', ji: '委屈自己、忘记吃甜品', cap: '草莓自由，莓有烦恼 🍓' },
    { id: 'catbun', level: '贴贴签 · 猫兔贴贴兔', title: '双倍软萌', quote: '“左拥小白兔、右抱小猫咪，今天是被毛茸茸偏爱的一天！”', yi: '撸猫看兔、去「知了成林」发一句夸夸', ji: '板着脸、独自生闷气', cap: '兔兔小猫一起贴贴 🐇🐱' },
    { id: 'autumn', level: '晴天签 · 金秋落叶兔', title: '秋日晴空', quote: '“晴天微风配上一片金黄秋叶，愿你像秋天一样温柔明朗。”', yi: '出门晒晒太阳、听陈绮贞与张悬', ji: '窝在暗处内耗', cap: '秋日晴天最适合想你 🍁☀️' },
    { id: 'teleport', level: '魔法签 · 瞬间传送兔', title: '闪现好运', quote: '“咻——发动瞬间传送超能力，下一秒直接空降广州喝早茶！”', yi: '说走就走、立刻去办想做的事', ji: '拖延症发作', cap: '咻！瞬间传送到广州 ⚡🗼' },
    { id: 'singer', level: '上吉 · 雨水一盒歌姬兔', title: '温柔晚安', quote: '“戴上耳机听一遍《雨水一盒》和《可惜我是水瓶座》，晚安好梦。”', yi: '单曲循环民谣、早点躺平休息', ji: '太晚不睡、思绪太重', cap: '晚安，听首雨水一盒吧 🎧' },
    { id: 'carrot', level: '大吉 · 元气呆毛兔', title: '呆毛满电', quote: '“呆毛竖起来啦！今天不管做什么都会顺顺利利！”', yi: '吃顿好吃的、去靶场刷个新纪录', ji: '忘记喝水、垂头丧气', cap: '呆毛满电，好运贴贴 ⚡' },
    { id: 'drool', level: '中吉 · 口水流流兔', title: '嘴角沾甜', quote: '“祝你天天开心了，口水流流了，哈哈！楼下口水巾已备好~”', yi: '炫一支便利店甜筒、随身带小口水巾', ji: '饿着肚子看美食图', cap: '口水流流了，快递口水巾 🧻' },
    { id: 'sleepy', level: '好运签 · 护肝晚安兔', title: '早睡早安', quote: '“慢一点也没关系，累了就歇，bb 记得好好睡觉。”', yi: '喝杯温热牛奶、盖好小被子', ji: '通宵排位、猛灌冰美式', cap: '求你好好睡觉 Zzz 🌙' },
    { id: 'egg', level: '转运签 · 38元占卜兔', title: '花38元转大运', quote: '“38 元占卜生效中！所有熬过的夜，都会变成下一站的光。”', yi: '相信好事情正在路上、保持可爱', ji: '怀疑自己、轻言放弃', cap: '38元占卜：今日必转运 ✨' },
    { id: 'postman', level: '限定签 · 四季邮差兔', title: '鸿雁传书', quote: '“你寄出去的每一份温柔，都会在下一季收到回信。”', yi: '去「知了成林」留一封信、拆一封水友来信', ji: '把想说的话憋在心里', cap: '叮咚！四季来信送达 ✉️' },
    { id: 'sudi', level: '老板签 · 好运卡死兔', title: '稳稳锁死', quote: '“苏哥看了都说好——今天的好运和快乐直接给你卡死！”', yi: '冲一波排位连胜、二等兵敬礼打卡', ji: '迟到忘记敬礼', cap: '把好运稳稳卡死！🐮' }
  ];

  function buildRabbitSvg(typeId, size = 132) {
    const base = `
      <ellipse cx="70" cy="128" rx="34" ry="7" fill="rgba(72,46,40,0.12)"/>
      <path d="M51 44 C43 16 54 8 61 18 C64 25 61 37 58 46 Z" fill="#FFFFFF" stroke="#482E28" stroke-width="2.3" stroke-linejoin="round"/>
      <path d="M52 40 C48 23 54 16 57 23 C59 27 57 35 56 41 Z" fill="#F7BAC6"/>
      <path d="M89 44 C97 16 86 8 79 18 C76 25 79 37 82 46 Z" fill="#FFFFFF" stroke="#482E28" stroke-width="2.3" stroke-linejoin="round"/>
      <path d="M88 40 C92 23 86 16 83 23 C81 27 83 35 84 41 Z" fill="#F7BAC6"/>
      <ellipse cx="70" cy="76" rx="35" ry="30" fill="#FFFFFF" stroke="#482E28" stroke-width="2.3"/>
      <ellipse cx="70" cy="112" rx="23" ry="16" fill="#F5EDE6" stroke="#482E28" stroke-width="2.1"/>
      <ellipse cx="48" cy="83" rx="6.5" ry="3.8" fill="#F9A8B8" opacity="0.72"/>
      <ellipse cx="92" cy="83" rx="6.5" ry="3.8" fill="#F9A8B8" opacity="0.72"/>
      <circle cx="88.5" cy="84" r="1.4" fill="#2B2224"/>
    `;
    const body = {
      moonlight: `${base}<path d="M68 47 C64 34 78 31 80 39" fill="none" stroke="#482E28" stroke-width="2.5" stroke-linecap="round"/><circle cx="57" cy="75" r="4.2" fill="#2C1D19"/><circle cx="58.6" cy="73.5" r="1.5" fill="#FFF"/><circle cx="83" cy="75" r="4.2" fill="#2C1D19"/><circle cx="84.6" cy="73.5" r="1.5" fill="#FFF"/><rect x="47" y="69" width="19" height="11" rx="3" fill="rgba(148,197,223,0.26)" stroke="#482E28" stroke-width="1.8"/><rect x="74" y="69" width="19" height="11" rx="3" fill="rgba(148,197,223,0.26)" stroke="#482E28" stroke-width="1.8"/><line x1="66" y1="74" x2="74" y2="74" stroke="#482E28" stroke-width="1.8"/><path d="M65 86 Q70 91 75 86" fill="none" stroke="#482E28" stroke-width="2" stroke-linecap="round"/><text x="104" y="56" font-size="16">✨</text><text x="16" y="62" font-size="15">✌️</text>`,
      strawberry: `${base}<path d="M53 75 Q57 70 61 75" fill="none" stroke="#2C1D19" stroke-width="2.4" stroke-linecap="round"/><path d="M79 75 Q83 70 87 75" fill="none" stroke="#2C1D19" stroke-width="2.4" stroke-linecap="round"/><path d="M64 85 Q70 92 76 85 Z" fill="#F28FA0" stroke="#482E28" stroke-width="1.5"/><path d="M70 97 C82 97 86 111 70 126 C54 111 58 97 70 97 Z" fill="#E34B60" stroke="#482E28" stroke-width="2"/><path d="M60 98 L66 102 L70 95 L74 102 L80 98" fill="none" stroke="#4E945B" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="65" cy="109" r="1.2" fill="#FFF5C2"/><circle cx="74" cy="108" r="1.2" fill="#FFF5C2"/><circle cx="70" cy="116" r="1.2" fill="#FFF5C2"/><text x="14" y="54" font-size="16">🍓</text><text x="105" y="54" font-size="15">💕</text>`,
      catbun: `${base}<circle cx="57" cy="74" r="4.1" fill="#2C1D19"/><circle cx="58.5" cy="72.5" r="1.5" fill="#FFF"/><circle cx="83" cy="74" r="4.1" fill="#2C1D19"/><circle cx="84.5" cy="72.5" r="1.5" fill="#FFF"/><path d="M65 85 Q70 89 75 85" fill="none" stroke="#482E28" stroke-width="2" stroke-linecap="round"/><g transform="translate(88 106)"><path d="M-16 -4 L-18 -18 L-6 -10 L6 -10 L18 -18 L16 -4 Q20 14 0 16 Q-20 14 -16 -4 Z" fill="#FCE5C4" stroke="#482E28" stroke-width="2"/><circle cx="-6" cy="0" r="2" fill="#2C1D19"/><circle cx="6" cy="0" r="2" fill="#2C1D19"/><path d="M-3 5 Q0 8 3 5" fill="none" stroke="#482E28" stroke-width="1.6" stroke-linecap="round"/></g><text x="14" y="54" font-size="15">💗</text><text x="105" y="52" font-size="15">🐾</text>`,
      autumn: `${base}<circle cx="57" cy="75" r="4.2" fill="#2C1D19"/><circle cx="58.6" cy="73.4" r="1.6" fill="#FFF"/><circle cx="83" cy="75" r="4.2" fill="#2C1D19"/><circle cx="84.6" cy="73.4" r="1.6" fill="#FFF"/><path d="M64 86 Q70 91 76 86" fill="none" stroke="#482E28" stroke-width="2" stroke-linecap="round"/><path d="M54 102 Q70 112 86 102 L82 114 Q70 120 58 114 Z" fill="#94C5DF" stroke="#482E28" stroke-width="1.8"/><circle cx="24" cy="34" r="11" fill="#FFD97D" stroke="#D98B3A" stroke-width="1.8"/><text x="98" y="60" font-size="22">🍁</text><text x="100" y="114" font-size="16">☀️</text>`,
      teleport: `${base}<path d="M37 104 Q70 92 103 104 L112 128 Q70 120 28 128 Z" fill="#4B82AD" stroke="#482E28" stroke-width="2"/><path d="M53 74 L57 70 L61 74 L57 78 Z" fill="#4B82AD"/><path d="M79 74 L83 70 L87 74 L83 78 Z" fill="#4B82AD"/><path d="M64 85 Q70 91 76 85" fill="none" stroke="#482E28" stroke-width="2" stroke-linecap="round"/><path d="M108 124 L114 82 L120 124 M110 100 H118" fill="none" stroke="#F6B7C6" stroke-width="2.5" stroke-linecap="round"/><text x="14" y="52" font-size="18">⚡</text><text x="100" y="48" font-size="16">✨</text>`,
      carrot: `${base}<path d="M70 46 L66 31 L74 33 L70 18" fill="none" stroke="#E57A44" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M53 75 L57 71 L61 75 L57 79 Z" fill="#B7443F"/><path d="M79 75 L83 71 L87 75 L83 79 Z" fill="#B7443F"/><path d="M64 85 Q70 93 76 85 Z" fill="#F28FA0" stroke="#482E28" stroke-width="1.5"/><path d="M56 108 L88 100 L78 122 Z" fill="#F28749" stroke="#482E28" stroke-width="1.8" stroke-linejoin="round"/><text x="16" y="54" font-size="15">⚡</text><text x="105" y="58" font-size="16">🥕</text>`,
      singer: `${base}<path d="M35 74 C35 42 105 42 105 74" fill="none" stroke="#4B82AD" stroke-width="4" stroke-linecap="round"/><rect x="29" y="65" width="9" height="19" rx="4.5" fill="#94C5DF" stroke="#482E28" stroke-width="1.8"/><rect x="102" y="65" width="9" height="19" rx="4.5" fill="#94C5DF" stroke="#482E28" stroke-width="1.8"/><path d="M51 75 Q57 70 63 75" fill="none" stroke="#2C1D19" stroke-width="2.4" stroke-linecap="round"/><path d="M77 75 Q83 70 89 75" fill="none" stroke="#2C1D19" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="70" cy="87" rx="4.2" ry="5.2" fill="#F28FA0" stroke="#482E28" stroke-width="1.6"/><rect x="82" y="102" width="5" height="18" rx="2" fill="#482E28" transform="rotate(24 84 111)"/><circle cx="89" cy="100" r="6" fill="#F6B7C6" stroke="#482E28" stroke-width="1.8"/><text x="14" y="50" font-size="15">🎵</text><text x="108" y="48" font-size="15">🎶</text>`,
      drool: `${base}<circle cx="57" cy="75" r="4.6" fill="#2C1D19"/><circle cx="58.8" cy="73.2" r="1.8" fill="#FFF"/><circle cx="83" cy="75" r="4.6" fill="#2C1D19"/><circle cx="84.8" cy="73.2" r="1.8" fill="#FFF"/><path d="M64 85 Q70 90 76 85" fill="none" stroke="#482E28" stroke-width="2" stroke-linecap="round"/><path d="M74 87 C77 92 77 97 74 99 C71 97 71 92 74 87 Z" fill="#9CE0F6" stroke="#459BB8" stroke-width="1.2"/><path d="M55 101 Q70 116 85 101 Q84 118 70 121 Q56 118 55 101 Z" fill="#F6B7C6" stroke="#482E28" stroke-width="1.8"/><text x="102" y="108" font-size="22">🍦</text><text x="16" y="58" font-size="15">🤤</text>`,
      sleepy: `${base}<path d="M51 76 Q57 81 63 76" fill="none" stroke="#2C1D19" stroke-width="2.3" stroke-linecap="round"/><path d="M77 76 Q83 81 89 76" fill="none" stroke="#2C1D19" stroke-width="2.3" stroke-linecap="round"/><circle cx="70" cy="87" r="2.8" fill="#F29AA8"/><path d="M36 106 Q70 96 104 106 L108 128 Q70 135 32 128 Z" fill="#94C5DF" stroke="#482E28" stroke-width="2.2"/><path d="M40 107 Q70 100 100 107" fill="none" stroke="#FFF9F2" stroke-width="4" stroke-linecap="round"/><text x="100" y="52" font-size="14" font-weight="800" fill="#4B82AD">Zzz</text><text x="16" y="54" font-size="16">🌙</text><text x="98" y="122" font-size="17">🥛</text>`,
      egg: `${base}<path d="M41 67 Q70 61 99 67 L96 81 Q70 76 44 81 Z" fill="#C84B5B" stroke="#482E28" stroke-width="1.8"/><path d="M49 71 L62 74 L52 78 Z" fill="#FFFFFF" stroke="#2C1D19" stroke-width="1.2"/><path d="M91 71 L78 74 L88 78 Z" fill="#FFFFFF" stroke="#2C1D19" stroke-width="1.2"/><path d="M63 87 Q71 92 78 85" fill="none" stroke="#482E28" stroke-width="2.1" stroke-linecap="round"/><rect x="82" y="95" width="44" height="24" rx="6" fill="#FFF9E6" stroke="#482E28" stroke-width="2"/><text x="104" y="111" text-anchor="middle" font-size="10.5" font-weight="800" fill="#B7443F">38元转运</text><text x="16" y="58" font-size="15">🔮</text>`,
      postman: `${base}<circle cx="57" cy="75" r="4.3" fill="#2C1D19"/><circle cx="58.6" cy="73.4" r="1.6" fill="#FFF"/><circle cx="83" cy="75" r="4.3" fill="#2C1D19"/><circle cx="84.6" cy="73.4" r="1.6" fill="#FFF"/><path d="M65 86 Q70 90 75 86" fill="none" stroke="#482E28" stroke-width="2" stroke-linecap="round"/><rect x="52" y="102" width="36" height="23" rx="4" fill="#FFFDF8" stroke="#B7443F" stroke-width="2"/><path d="M53 104 L70 116 L87 104" fill="none" stroke="#B7443F" stroke-width="1.8"/><circle cx="70" cy="114" r="2.8" fill="#CC5351"/><text x="15" y="54" font-size="16">✉️</text><text x="106" y="56" font-size="15">🌸</text>`,
      sudi: `${base}<path d="M50 72 L63 75 M90 72 L77 75" stroke="#482E28" stroke-width="2.2" stroke-linecap="round"/><circle cx="57" cy="77" r="3.8" fill="#2C1D19"/><circle cx="83" cy="77" r="3.8" fill="#2C1D19"/><path d="M64 87 Q70 91 76 87" fill="none" stroke="#482E28" stroke-width="2" stroke-linecap="round"/><rect x="82" y="95" width="44" height="24" rx="6" fill="#FFF8E8" stroke="#B7443F" stroke-width="2"/><text x="104" y="111" text-anchor="middle" font-size="10.5" font-weight="800" fill="#B7443F">卡合同!</text><text x="16" y="56" font-size="16">🐮</text>`
    };
    return `<svg viewBox="0 0 140 140" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">${body[typeId] || body.moonlight}</svg>`;
  }

  // ==================== 16题全真题库（含10条了了个人档案单/多选题，已彻底移除蛋神颜值0分，每次随机抽7题） ====================
  const QUIZ_BANK = [
    // 10 条本人档案题（多选题用 answers 数组标记）
    { q: '了了最喜欢的颜色是以下哪几种？（多选）', options: ['白色', '蓝色', '粉色', '荧光绿'], answers: [0, 1, 2], multi: true, explain: '白色、蓝色、粉色都是了了的心头好，温柔又清透！' },
    { q: '了了非常喜欢的歌手是哪两位？（多选）', options: ['陈绮贞', '张悬', '周传雄', '凤凰传奇'], answers: [0, 1], multi: true, explain: '陈绮贞和张悬！清澈细腻的文艺女声和了了的气质太搭啦。' },
    { q: '以下哪首歌曲是了了非常喜欢的歌？', options: ['《雨水一盒》', '《最炫民族风》', '《好汉歌》', '《孤勇者》'], answers: [0], multi: false, explain: '陈绮贞的《雨水一盒》，温柔又有故事感！' },
    { q: '了了最喜欢的两种小动物是什么？（多选）', options: ['兔子', '小猫', '仓鼠', '小鸭子'], answers: [0, 1], multi: true, explain: '兔子和小猫！软萌又治愈，游乐园里处处都有小兔陪伴~' },
    { q: '以下哪种食物是了了最喜欢的？', options: ['香菜拌面', '草莓', '榴莲酥', '芥末章鱼'], answers: [1], multi: false, explain: '是甜甜红红的草莓🍓！' },
    { q: '以下哪部电影是了了特别喜欢的？', options: ['《关于莉莉周的一切》', '《速度与激情9》', '《变形金刚》', '《哥斯拉大战金刚》'], answers: [0], multi: false, explain: '岩井俊二的《关于莉莉周的一切》，清冷又充满青春气息。' },
    { q: '一年四季里，了了最喜欢哪个季节？', options: ['春天', '夏天', '秋天', '冬天'], answers: [2], multi: false, explain: '秋天！微风爽朗、落叶温柔，最配晴天散步。' },
    { q: '在各种天气里，了了最喜欢哪种天气？', options: ['晴天', '台风天', '大雾天', '冰雹天'], answers: [0], multi: false, explain: '当然是阳光明媚的晴天☀️！' },
    { q: '以下哪座城市是了了最喜欢的城市？', options: ['哈尔滨', '广州', '乌鲁木齐', '拉萨'], answers: [1], multi: false, explain: '广州！美食多多、烟火气满满的城市。' },
    { q: '如果能拥有一种超能力，了了最想要的是什么？', options: ['读心术', '隐身术', '瞬间传送', '力大无穷'], answers: [2], multi: false, explain: '瞬间传送⚡！想去哪一秒就到，通勤零烦恼。' },
    // 6 条直播间精选暖心/趣味题（不含蛋神0分）
    { q: '了了在虎牙直播的房间号是多少？', options: ['31460383', '31415926', '88480383', '5201314'], answers: [0], multi: false, explain: '虎牙 31460383，老 i 了刻进 DNA 里的数字！' },
    { q: '以下哪首歌是了了下播前清唱、让水友念念不忘的晚安曲？', options: ['《可惜我是水瓶座》', '《青藏高原》', '《套马杆》', '《两只老虎》'], answers: [0], multi: false, explain: '下播清唱《可惜我是水瓶座》，清冷温柔直接拉满！' },
    { q: '加入牛牛传媒前，了了曾花 38 元做了一件很有仪式感的小事等转运，是什么？', options: ['买了一张刮刮乐', '花 38 元占卜等转运', '买了一盒盲盒', '点了一杯超大奶茶'], answers: [1], multi: false, explain: '花 38 元占卜等转运，结果真的迎来了 31460383 与大家相遇！' },
    { q: '水友们最常在直播间和来信里操心叮嘱了了的一件事是？', options: ['快去买彩票', 'bb 求你好好睡觉，别通宵！', '少吃草莓', '早点把眼镜摘了'], answers: [1], multi: false, explain: '之前早起播卖车、晚上熬夜播 CS2，全直播间都在劝她早点睡！' },
    { q: '了了首播被直播间热情感动落泪时，水友们刷出的护短名句是？', options: ['了了落一滴泪，我屠一座牛棚', '快给我寄张纸巾', '老板再扣三天工资', '今天早点关播吧'], answers: [0], multi: false, explain: '“了了落一滴泪，我屠一座牛棚”，i 了团魂拉满！' },
    { q: '在站内点击页面空白处蹦出的可爱小彩蛋图标是什么？', options: ['小口水巾', '小足球', '小平底锅', '小闹钟'], answers: [0], multi: false, explain: '呼应粉丝热梗“口水流流了，楼下卖口水巾都开法拉利啦”！' }
  ];

  // 靶场与哄睡共用一个座舱。
  const rides = [
    ['fortune', '抽兔签', '四季抽兔签 · 12兔图鉴', '#dfa2af', 'M7 10C2 0 9-2 11 9h2c2-11 9-9 4 1 8 5 3 12-5 12S-1 15 7 10ZM9 14v1m6-1v1m-4 2 1 1 1-1'],
    ['aim', '靶场 · 哄睡', 'CS2 靶场 · 哄睡双模式', '#89c1c3', 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 1v6m0 10v6M1 12h6m10 0h6M10 12h4m-2-2v4'],
    ['quiz', '浓度测试', '老 i 了浓度测试（随机7题）', '#e7bc65', 'M1 9l11-6 11 6-11 6zM5 12v5q7 5 14 0v-5m3-2v7'],
    ['berry', '草莓接接乐', '🍓 草莓晴天接接乐', '#eb8899', 'M12 4c5 0 8 5 5 11-2 4-5 6-5 6s-3-2-5-6C4 9 7 4 12 4ZM9 4l3 3 3-3'],
    ['memory', '胶片翻翻乐', '🎞️ 白月光胶片翻翻乐', '#7fb3d5', 'M4 5h16v14H4ZM8 5v14M16 5v14M4 9h4M16 9h4M4 15h4M16 15h4']
  ];

  function renderWheel() {
    const spokeCount = rides.length * 5;
    const spokes = Array.from({ length: spokeCount }, (_, i) => `
      <g transform="rotate(${360 * i / spokeCount} 250 235)">
        <path d="M250 65V209M250 65l46 21-46-1-46 1Z" opacity=".58"/>
        <circle cx="250" cy="65" r="3" fill="currentColor"/>
      </g>`).join('');
    const cabins = rides.map(([id, name, title, tint, icon], i) => {
      const a = (i * 2 * Math.PI) / rides.length;
      return `<a class="park-cabin" href="#/games?play=${id}" aria-label="${esc(title)}"
          style="left:${(50 + 34.5 * Math.sin(a)).toFixed(2)}%;top:${(47 - 34.5 * Math.cos(a)).toFixed(2)}%;--car:${tint}">
        <svg viewBox="0 0 84 78" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">
          <path d="M42 4v10M36 8h12" fill="none" stroke="#ffdfa0" stroke-width="3"/>
          <path d="M11 28h62l-5 35q-1 8-26 8T16 63Z" fill="var(--car)" stroke="#ffe3ac" stroke-width="2"/>
          <path d="M16 29h52l-3 23q-23 6-46 0Z" fill="#fff1ce"/>
          <path d="M6 29Q42-6 78 29v4Q69 38 60 33Q51 38 42 33Q33 38 24 33Q15 38 6 33Z" fill="var(--car)" stroke="#ffe3ac" stroke-width="1.5"/>
          <path d="M42 12Q26 15 24 33Q33 38 42 33ZM42 12Q58 15 60 33Q69 38 78 33V29Q59 12 42 12Z" fill="#fff0cb" opacity=".84"/>
          <path d="M20 61q22 6 44 0" stroke="#fff3d4" stroke-width="1.6" fill="none"/>
          <path transform="translate(32 34) scale(.83)" d="${icon}" fill="none" stroke="#523c39" stroke-width="2.2"/>
        </svg><span>${esc(name)}</span></a>`;
    }).join('');
    return `<div class="park-wheel">
      <svg id="fair-rim" class="park-frame" viewBox="0 0 500 500" aria-hidden="true" stroke="currentColor" fill="none">
        <path d="M250 218 160 465h20l70-191 70 191h20Z" fill="#372a42" stroke-width="3"/>
        <path d="m169 462 81-224 81 224M213 379h74M202 410h96M181 451h138" stroke-width="2"/>
        <circle cx="250" cy="235" r="177" stroke-width="2"/><circle cx="250" cy="235" r="164" stroke-width="3"/>
        <circle cx="250" cy="235" r="150"/><circle cx="250" cy="235" r="130" opacity=".46"/>
        ${spokes}
        <circle class="park-lights" cx="250" cy="235" r="170" stroke="#ffefb9" stroke-width="4" stroke-dasharray=".5 12.85" stroke-linecap="round"/>
        <circle cx="250" cy="235" r="43" fill="var(--sky)" stroke-width="2"/>
        <circle cx="250" cy="235" r="37" stroke-dasharray="1 4" stroke-width="2"/>
        <path fill="#ffdd97" d="M250 206q2 27 28 29-26 2-28 29-2-27-28-29 26-2 28-29Z"/>
        <path d="m236 221 28 28m-28 0 28-28M143 467h214m-239 8h264" stroke-width="2"/>
      </svg>
      <svg class="fair-reflection" preserveAspectRatio="none" viewBox="0 0 500 500" aria-hidden="true"><use href="#fair-rim" width="500" height="500"/></svg>
      ${cabins}</div>`;
  }

  function renderPage() {
    return `
      <section class="lg-arcade" aria-label="知了游乐园">
        <div class="park-bar" hidden>
          <a href="#/games">← 返回摩天轮</a>
          <h2 tabindex="-1"></h2>
        </div>
        <button type="button" class="lg-sfx-btn" id="lgSfxToggle" aria-pressed="${sfxEnabled}">
          ${sfxEnabled ? '🔊 游戏音效开' : '🔇 游戏音效关'}
        </button>
        <div class="park-lobby" hidden>
          ${window.LiaoliaoPark.render(medalIds)}
          <div class="park-intro">
            <span class="lg-kicker">✦　LIAOLIAO ARCADE　✦</span>
            <h2 tabindex="-1">知了游乐园</h2>
            <p>${rides.length} 个座舱 · 6 种玩法</p>
          </div>
          ${renderWheel()}
          <div class="lg-tabs" aria-label="游戏列表">
            ${rides.map(([id, name, title]) => `<a class="lg-tab" href="#/games?play=${id}" aria-label="${esc(title)}">${esc(name)}</a>`).join('')}
          </div>
          <div class="lg-badges-bar">
            <div class="lg-badges-title">我的勋章 <span id="lgMedalsCount">0 / ${MEDAL_DEFS.length}</span></div>
            <div class="lg-badges-list" id="lgMedalsList"></div>
            <button class="fair-replay" type="button" hidden>✦ 重看烟花秀</button>
          </div>
        </div>

        <!-- 四季抽兔签 & 12 兔图鉴 -->
        <div class="lg-panel lg-pane" id="lg-pane-fortune">
          <div class="lg-fortune-layout">
            <div class="lg-cylinder" id="lgCylinder">
              <div class="lg-cyl-icon">🐇</div>
              <div class="lg-cyl-title">四季来信兔签筒</div>
              <p class="lg-tip" style="margin:0">共有 12 款手绘萌兔表情包（含草莓兔、猫兔贴贴、金秋晴天兔、瞬间传送兔），快来收集！</p>
              <button type="button" class="btn primary" id="lgDrawFortune" style="min-height:44px;font-size:15px;">摇一摇 · 抽今日兔签</button>
            </div>
            <div class="lg-fortune-card" id="lgFortuneResult">
              <span class="lg-kicker">DAILY RABBIT FORTUNE</span>
              <h3 style="margin:6px 0 8px;font-family:var(--serif)">点击左侧签筒，看看今天抽到哪只了了小兔~</h3>
              <p class="lg-tip">每支签都有专属可爱兔兔表情包与宜忌文案，抽完可直接保存 PNG 发群里！</p>
            </div>
          </div>
          <div class="lg-dex">
            <div class="lg-dex-head">
              <strong>📚 萌兔签收集图鉴（<span id="lgDexCount">0 / 12</span>）</strong>
              <span class="lg-tip" style="margin:0">点击已解锁的小兔可随时重看与保存</span>
            </div>
            <div class="lg-dex-grid lg-dex-12" id="lgDexGrid"></div>
          </div>
        </div>

        <!-- 二合一：CS2 几何急停靶场 & 哄了了早睡大作战（内置双模式切换） -->
        <div class="lg-panel lg-pane" id="lg-pane-aim">
          <div class="lg-mode-switch" id="lgAimModeSwitch" role="tablist" aria-label="靶场与哄睡模式切换">
            <button type="button" class="lg-mode-btn active" data-aim-sub="range" role="tab" aria-selected="true">🎯 几何急停靶场</button>
            <button type="button" class="lg-mode-btn" data-aim-sub="sleep" role="tab" aria-selected="false">🛏️ 哄了了早睡大作战</button>
          </div>

          <div id="lgAimSubRange">
            <div class="lg-aim-top">
              <div>
                <h3 style="margin:0 0 4px;font-family:var(--serif)">🎯 CS2 几何急停靶场</h3>
                <p class="lg-tip" style="margin:0">不同物品对应不同几何靶标：●圆(草莓/牛奶)、▲三角(秋叶/晴天)、★星形(白月光/猫兔)、◆菱形(瞬间传送+30)，避开红警报 ⏰熬夜！</p>
              </div>
              <div class="lg-hud">
                <div class="lg-stat"><span>倒计时</span><strong id="lgAimTime">30s</strong></div>
                <div class="lg-stat"><span>得分</span><strong id="lgAimScore">0</strong></div>
                <div class="lg-stat"><span>连击</span><strong id="lgAimCombo">x0</strong></div>
                <div class="lg-stat"><span>命中率</span><strong id="lgAimAcc">100%</strong></div>
              </div>
            </div>
            <div class="lg-btn-row" style="margin-bottom:12px" id="lgAimDiffs">
              <button type="button" class="lg-diff-btn" data-diff="easy">🌿 休闲养生 (35s)</button>
              <button type="button" class="lg-diff-btn active" data-diff="normal">🎯 标准排位 (30s)</button>
              <button type="button" class="lg-diff-btn" data-diff="hard">🔥 牛牛魔王 (25s)</button>
            </div>
            <div class="lg-aim-arena" id="lgAimArena">
              <div class="lg-overlay" id="lgAimOverlay">
                <h4 id="lgAimTitle">准备好测试你的 i 了急停枪法了吗？</h4>
                <p id="lgAimDesc">7 阶专属枪法称号等你挑战！单局拿到 300 分以上即可解锁「大地球枪男」勋章。</p>
                <button type="button" class="btn primary" id="lgAimStartBtn" style="min-height:44px;font-size:15px;">🎯 开始急停点射</button>
              </div>
            </div>
            <div class="lg-board" id="lgAimBoard"></div>
          </div>

          <div id="lgAimSubSleep" hidden>
            <div class="lg-sleep-top">
              <div>
                <h3 style="margin:0 0 4px;font-family:var(--serif)">🛏️ 哄了了早睡大作战（45秒护肝）</h3>
                <p class="lg-tip" style="margin:0">点击 🥛热牛奶 / 🌙拉窗帘 / 🎵雨水一盒 / 🍓草莓抱枕 攒满 100% 困意，随手关掉 💻熬夜弹窗，别点 ☕冰美式！</p>
              </div>
              <div class="lg-sleep-meter">
                <div style="display:flex;justify-content:space-between;font-size:13px;">
                  <span>困意值 <strong id="lgSleepPct" style="color:var(--accent)">20%</strong></span>
                  <span>剩余时间 <strong id="lgSleepTime">45s</strong></span>
                </div>
                <div class="lg-progress-track"><div class="lg-progress-fill" id="lgSleepBar" style="width:20%"></div></div>
              </div>
            </div>
            <div class="lg-sleep-arena" id="lgSleepArena">
              <div class="lg-sleep-character" id="lgSleepChar">
                <div class="lg-sleep-status-bubble" id="lgSleepBubble">还不想睡，再和 i 了聊五分钟~</div>
                <div id="lgSleepSvgHost">${buildRabbitSvg('moonlight', 102)}</div>
              </div>
              <div class="lg-overlay" id="lgSleepOverlay">
                <h4 id="lgSleepEndTitle">bb 我只求你好好睡觉！</h4>
                <p id="lgSleepEndDesc">帮熬夜开播的小兔了了凑满 100% 困意，成功哄睡即可解锁「护肝哄睡师」勋章！</p>
                <button type="button" class="btn primary" id="lgSleepStartBtn" style="min-height:44px;font-size:15px;">🌙 开始哄睡挑战</button>
              </div>
            </div>
          </div>
        </div>

        <!-- 老 i 了浓度测试（随机7题 · 单选+多选） -->
        <div class="lg-panel lg-pane" id="lg-pane-quiz">
          <div class="lg-quiz-wrap" id="lgQuizBox"></div>
        </div>

        <!-- 草莓晴天接接乐 -->
        <div class="lg-panel lg-pane" id="lg-pane-berry">
          <div class="lg-aim-top">
            <div>
              <h3 style="margin:0 0 4px;font-family:var(--serif)">🍓 草莓晴天接接乐</h3>
              <p class="lg-tip" style="margin:0">左右移动鼠标 / 手指拖动 / 方向键控制小白兔接住 🍓草莓、🐱小猫、🍁秋叶；按空格或点「⚡瞬间传送」可闪现救场，避开 🌧️雨云！</p>
            </div>
            <div class="lg-hud">
              <div class="lg-stat"><span>得分</span><strong id="lgBerryScore">0</strong></div>
              <div class="lg-stat"><span>生命</span><strong id="lgBerryLives">♥♥♥</strong></div>
              <div class="lg-stat"><span>倒计时</span><strong id="lgBerryTime">40s</strong></div>
              <div class="lg-stat"><span>最高分</span><strong id="lgBerryBest">0</strong></div>
            </div>
          </div>
          <div class="lg-berry-wrap">
            <canvas class="lg-berry-canvas" id="lgBerryCanvas" width="760" height="400"></canvas>
            <div class="lg-overlay" id="lgBerryOverlay">
              <h4 id="lgBerryTitle">秋日晴天，和白兔一起接草莓吧！</h4>
              <p id="lgBerryDesc">40 秒内接住 220 分即可解锁「🍓 草莓捕手」勋章！支持发动「瞬间传送」闪现接大金草莓⚡</p>
              <button type="button" class="btn primary" id="lgBerryStartBtn" style="min-height:44px;font-size:15px;">🍓 开始接草莓</button>
            </div>
          </div>
          <div class="lg-btn-row" style="margin-top:12px;justify-content:space-between">
            <button type="button" class="lg-mini-btn primary" id="lgBerryBlinkBtn">⚡ 瞬间传送（空格键）</button>
            <span class="lg-tip" style="margin:0" id="lgBerryCdTip">超能力已就绪！点击自动瞬移到最有价值的掉落物下方~</span>
          </div>
        </div>

        <!-- 白月光胶片翻翻乐 -->
        <div class="lg-panel lg-pane" id="lg-pane-memory">
          <div class="lg-aim-top">
            <div>
              <h3 style="margin:0 0 4px;font-family:var(--serif)">🎞️ 白月光胶片翻翻乐</h3>
              <p class="lg-tip" style="margin:0">翻开两张相同卡片完成配对！可切换「了了喜好萌物版」或「真实胶片写真版」，全配对即可解锁「🎞️ 胶片记忆家」勋章。</p>
            </div>
            <div class="lg-hud">
              <div class="lg-stat"><span>步数</span><strong id="lgMemMoves">0</strong></div>
              <div class="lg-stat"><span>已配对</span><strong id="lgMemPairs">0/6</strong></div>
              <div class="lg-stat"><span>用时</span><strong id="lgMemTime">0s</strong></div>
              <div class="lg-stat"><span>最少步</span><strong id="lgMemBest">--</strong></div>
            </div>
          </div>
          <div class="lg-btn-row" style="margin-bottom:14px;justify-content:space-between">
            <div class="lg-btn-row" id="lgMemModes">
              <button type="button" class="lg-diff-btn active" data-mmode="icons-12">🍓 萌物轻松 (12张)</button>
              <button type="button" class="lg-diff-btn" data-mmode="icons-16">🐇 萌物进阶 (16张)</button>
              <button type="button" class="lg-diff-btn" data-mmode="photos-12">🎞️ 胶片写真 (12张)</button>
            </div>
            <button type="button" class="lg-mini-btn" id="lgMemRestart">↻ 重新洗牌</button>
          </div>
          <div class="lg-mem-grid" id="lgMemGrid"></div>
          <div class="lg-mem-banner" id="lgMemBanner" hidden></div>
        </div>
      </section>
    `;
  }

  // ==================== 四季抽兔签 + 12 兔图鉴 ====================
  function setupFortune(root, ctx) {
    const cyl = root.querySelector('#lgCylinder');
    const res = root.querySelector('#lgFortuneResult');
    const dexGrid = root.querySelector('#lgDexGrid');
    const dexCount = root.querySelector('#lgDexCount');

    function exportCard(pick, svgStr) {
      const style = getComputedStyle(root);
      const accent = style.getPropertyValue('--accent').trim() || '#905522';
      const paper = style.getPropertyValue('--paper').trim() || '#fffbf2';
      const c = document.createElement('canvas');
      c.width = 560; c.height = 660;
      const g = c.getContext('2d');
      g.fillStyle = paper; g.fillRect(0, 0, 560, 660);
      g.fillStyle = '#fffefa'; g.fillRect(20, 20, 520, 620);
      g.strokeStyle = accent; g.lineWidth = 4; g.strokeRect(20, 20, 520, 620);
      const img = new Image();
      img.onload = () => {
        g.drawImage(img, 180, 52, 200, 200);
        g.textAlign = 'center';
        g.fillStyle = accent; g.font = 'bold 18px sans-serif'; g.fillText(pick.level, 280, 290);
        g.fillStyle = '#482e28'; g.font = 'bold 34px serif'; g.fillText(`「${pick.title}」`, 280, 344);
        g.fillStyle = accent; g.font = '18px sans-serif'; g.fillText(pick.cap, 280, 392);
        g.fillStyle = '#775f57'; g.font = '16px sans-serif';
        g.fillText(`宜：${pick.yi}`, 280, 456);
        g.fillText(`忌：${pick.ji}`, 280, 492);
        g.font = '14px sans-serif'; g.fillText('了了 · 知了游乐园｜虎牙 31460383 萌兔签', 280, 588);
        const a = document.createElement('a');
        a.download = `liaoliao-rabbit-${pick.id}.png`;
        a.href = c.toDataURL('image/png');
        a.click();
        ctx.toast('已保存兔兔签表情包 PNG！');
      };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
    }

    function showPick(pick) {
      const svgStr = buildRabbitSvg(pick.id, 134);
      res.innerHTML = `
        <div class="lg-fortune-body">
          <div class="lg-rabbit-frame">${svgStr}<span class="lg-rabbit-cap">${esc(pick.cap)}</span></div>
          <div>
            <span class="lg-kicker">${esc(pick.level)}</span>
            <h3 style="margin:4px 0 8px;font:700 24px/1.3 var(--serif)">「${esc(pick.title)}」</h3>
            <p style="margin:0;color:var(--accent);font-size:15px;line-height:1.65">${esc(pick.quote)}</p>
            <div class="lg-yiji">
              <div><strong style="color:var(--accent)">🌿 今日宜</strong><div style="margin-top:4px">${esc(pick.yi)}</div></div>
              <div><strong style="color:#a3431a">🌙 今日忌</strong><div style="margin-top:4px">${esc(pick.ji)}</div></div>
            </div>
            <div class="lg-btn-row" style="margin-top:12px;justify-content:flex-end">
              <button type="button" class="lg-mini-btn" id="lgSaveFortune">💾 保存这张兔兔签 PNG</button>
            </div>
          </div>
        </div>
      `;
      res.querySelector('#lgSaveFortune').addEventListener('click', () => exportCard(pick, svgStr));
    }

    function renderDex() {
      const seen = new Set(readJson(STORE_DEX, []));
      const validSeen = FORTUNES.filter((f) => seen.has(f.id)).length;
      dexCount.textContent = `${validSeen} / ${FORTUNES.length}`;
      dexGrid.innerHTML = FORTUNES.map((f) => {
        const ok = seen.has(f.id);
        return `
          <button type="button" class="lg-dex-slot ${ok ? 'unlocked' : 'locked'}" data-dex="${f.id}" ${ok ? '' : 'disabled'}>
            ${ok ? buildRabbitSvg(f.id, 50) : '<span style="font-size:24px;line-height:50px">❔</span>'}
            <span>${ok ? esc(f.title) : '未解锁'}</span>
          </button>
        `;
      }).join('');
    }

    dexGrid.addEventListener('click', (e) => {
      const b = e.target.closest('[data-dex]');
      if (!b || b.disabled) return;
      const pick = FORTUNES.find((f) => f.id === b.dataset.dex);
      if (pick) showPick(pick);
    });

    root.querySelector('#lgDrawFortune').addEventListener('click', () => {
      cyl.classList.remove('shaking');
      void cyl.offsetWidth;
      cyl.classList.add('shaking');
      SFX.draw();
      const pick = FORTUNES[Math.floor(Math.random() * FORTUNES.length)];
      const t = setTimeout(() => {
        const seen = new Set(readJson(STORE_DEX, []));
        const before = seen.size;
        seen.add(pick.id);
        writeJson(STORE_DEX, [...seen]);
        const validCount = FORTUNES.filter((f) => seen.has(f.id)).length;
        if (validCount >= 4) unlockMedal('dex4');
        if (validCount >= 8) unlockMedal('dex8');
        if (validCount === FORTUNES.length && before < FORTUNES.length) {
          SFX.win();
          ctx.toast('🎉 恭喜集齐全部 12 款知了游乐园限定萌兔签！');
        }
        renderDex();
        showPick(pick);
      }, 320);
      registerCleanup(() => clearTimeout(t));
    });

    renderDex();
  }

  // ==================== 哄了了早睡大作战 ====================
  function setupSleepGame(root) {
    const arena = root.querySelector('#lgSleepArena');
    const overlay = root.querySelector('#lgSleepOverlay');
    const pctEl = root.querySelector('#lgSleepPct');
    const barEl = root.querySelector('#lgSleepBar');
    const timeEl = root.querySelector('#lgSleepTime');
    const bubbleEl = root.querySelector('#lgSleepBubble');
    const svgHost = root.querySelector('#lgSleepSvgHost');

    let running = false;
    let sleepVal = 20;
    let timeLeft = 45;
    let tickT = null;
    let spawnT = null;

    const SLEEP_ITEMS = [
      { icon: '🥛', label: '热牛奶 +12', kind: 'good', delta: 12, msg: '暖呼呼的牛奶好舒服~' },
      { icon: '🌙', label: '拉窗帘 +10', kind: 'good', delta: 10, msg: '房间暗下来有点困啦…' },
      { icon: '🎵', label: '雨水一盒 +14', kind: 'good', delta: 14, msg: '听着陈绮贞眼皮开始打架了~' },
      { icon: '🍓', label: '草莓抱枕 +11', kind: 'good', delta: 11, msg: '抱着软软的草莓兔枕好安心！' },
      { icon: '🐱', label: '小猫呼噜 +11', kind: 'good', delta: 11, msg: '小猫咪在被窝旁呼噜呼噜~' },
      { icon: '💻', label: '关CS2 +7', kind: 'disturb', delta: 7, msg: '好吧好吧，明天再打排位！' },
      { icon: '🐮', label: '婉拒查房 +8', kind: 'disturb', delta: 8, msg: '苏哥晚安，今晚准点下班啦~' },
      { icon: '☕', label: '冰美式 -15', kind: 'trap', delta: -15, msg: '糟了喝到咖啡，精神抖擞了！！' }
    ];

    let expression;
    function updateHud() {
      sleepVal = Math.max(0, Math.min(100, sleepVal));
      pctEl.textContent = `${sleepVal}%`;
      barEl.style.width = `${sleepVal}%`;
      timeEl.textContent = `${timeLeft}s`;
      const next = sleepVal >= 75 ? 'sleepy' : sleepVal >= 45 ? 'singer' : 'moonlight';
      if (next !== expression) {
        expression = next;
        svgHost.innerHTML = buildRabbitSvg(expression, 102);
      }
    }

    function stop(won) {
      running = false;
      clearInterval(tickT);
      clearInterval(spawnT);
      arena.querySelectorAll('.lg-sleep-item, .lg-pop-score').forEach((n) => n.remove());
      overlay.hidden = false;
      if (won) {
        SFX.win();
        unlockMedal('sleep');
        const grade = timeLeft >= 20 ? 'S 级哄睡大师 🏆' : timeLeft >= 10 ? 'A 级护肝守护神 ✨' : 'B 级贴心晚安使 🌙';
        root.querySelector('#lgSleepEndTitle').textContent = `哄睡成功！${grade}`;
        root.querySelector('#lgSleepEndDesc').textContent = `还剩 ${timeLeft} 秒就让小兔了了乖乖入睡，今晚全直播间护肝达标！`;
        bubbleEl.textContent = 'Zzz… 晚安 i 了们，梦里见 🌙';
      } else {
        SFX.bad();
        root.querySelector('#lgSleepEndTitle').textContent = `差一点点！（困意 ${sleepVal}%）`;
        root.querySelector('#lgSleepEndDesc').textContent = '冰美式太提神啦！再试一次，记得避开咖啡多递热牛奶和晚安曲~';
      }
      root.querySelector('#lgSleepStartBtn').textContent = '🌙 再哄一次';
    }

    function spawn() {
      if (!running) return;
      const spec = SLEEP_ITEMS[Math.floor(Math.random() * SLEEP_ITEMS.length)];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `lg-sleep-item ${spec.kind}`;
      btn.innerHTML = `<span>${spec.icon}</span><small>${spec.label}</small>`;
      const maxX = Math.max(20, arena.clientWidth - 108);
      const maxY = Math.max(20, arena.clientHeight - 185);
      btn.style.left = `${12 + Math.random() * maxX}px`;
      btn.style.top = `${14 + Math.random() * maxY}px`;

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!running) return;
        sleepVal += spec.delta;
        bubbleEl.textContent = spec.msg;
        if (spec.kind === 'trap') SFX.bad(); else SFX.good();
        const pop = document.createElement('span');
        pop.className = 'lg-pop-score';
        pop.style.left = btn.style.left;
        pop.style.top = btn.style.top;
        pop.style.color = spec.kind === 'trap' ? '#ff9aa5' : '#9ff0c4';
        pop.textContent = spec.delta > 0 ? `+${spec.delta}% 困意` : `${spec.delta}% 清醒!`;
        arena.append(pop);
        setTimeout(() => pop.remove(), 650);
        btn.remove();
        updateHud();
        if (sleepVal >= 100) stop(true);
      });

      arena.append(btn);
      setTimeout(() => {
        if (btn.isConnected && running && playing('sleep') && spec.kind === 'disturb') {
          sleepVal = Math.max(0, sleepVal - 4);
          updateHud();
        }
        btn.remove();
      }, 2100);
    }

    root.querySelector('#lgSleepStartBtn').addEventListener('click', () => {
      arena.querySelectorAll('.lg-sleep-item, .lg-pop-score').forEach((n) => n.remove());
      overlay.hidden = true;
      running = true;
      sleepVal = 20;
      timeLeft = 45;
      bubbleEl.textContent = '还不想睡，再播十分钟嘛~';
      updateHud();
      spawn();
      spawnT = setInterval(() => { if (playing('sleep')) spawn(); }, 760);
      tickT = setInterval(() => {
        if (!playing('sleep')) return;
        timeLeft--;
        updateHud();
        if (timeLeft <= 0) stop(false);
      }, 1000);
    });

    registerCleanup(() => {
      running = false;
      clearInterval(tickT);
      clearInterval(spawnT);
    });
  }

  // ==================== CS2 几何急停靶场（圆/三角/星/菱形/警报八边形 + 7阶枪法称号） ====================
  function buildShapeTargetSvg(shape, fill, stroke) {
    const shapes = {
      circle: `<circle cx="36" cy="36" r="32" fill="${fill}" stroke="${stroke}" stroke-width="3"/><circle cx="36" cy="36" r="24" fill="none" stroke="${stroke}" stroke-width="1" opacity=".3"/>`,
      triangle: `<polygon points="36,5 68,62 4,62" fill="${fill}" stroke="${stroke}" stroke-width="3" stroke-linejoin="round"/>`,
      star: `<polygon points="36,4 44,24 66,25 49,39 55,61 36,49 17,61 23,39 6,25 28,24" fill="${fill}" stroke="${stroke}" stroke-width="2.8" stroke-linejoin="round"/>`,
      diamond: `<polygon points="36,4 67,36 36,68 5,36" fill="${fill}" stroke="${stroke}" stroke-width="3" stroke-linejoin="round"/>`,
      octagon: `<polygon points="23,5 49,5 67,23 67,49 49,67 23,67 5,49 5,23" fill="${fill}" stroke="${stroke}" stroke-width="3" stroke-linejoin="round"/>`
    };
    return `<svg class="lg-shape-bg" viewBox="0 0 72 72" aria-hidden="true">${shapes[shape] || shapes.circle}</svg>`;
  }

  function getGunTitle(score) {
    if (score >= 540) return '知了游乐园 · 宇宙狙神 👑';
    if (score >= 430) return '大地球压枪战神 🏆';
    if (score >= 340) return '老鹰瞬狙护肝侠 🎯';
    if (score >= 260) return 'AK 红星爆头王 🔥';
    if (score >= 180) return '黄金急停稳如狗 ✨';
    if (score >= 100) return '白银养生小步枪 🔫';
    return '萌新人体描边兔 🐇';
  }

  function setupAimGame(root) {
    const arena = root.querySelector('#lgAimArena');
    const overlay = root.querySelector('#lgAimOverlay');
    const boardEl = root.querySelector('#lgAimBoard');
    const DIFFS = {
      easy: { time: 35, spawnMs: 820, lifeMs: 1750, size: 78, label: '休闲' },
      normal: { time: 30, spawnMs: 630, lifeMs: 1450, size: 70, label: '标准' },
      hard: { time: 25, spawnMs: 470, lifeMs: 1120, size: 60, label: '魔王' }
    };
    const TARGETS = [
      { shape: 'circle', fill: '#fff3f5', stroke: '#d84a5e', icon: '🍓', label: '+15', pts: 15, pop: '草莓爆头 +15' },
      { shape: 'circle', fill: '#f2f9fd', stroke: '#4b82ad', icon: '🥛', label: '+25', pts: 25, pop: '护肝牛奶 +25' },
      { shape: 'triangle', fill: '#fff5ea', stroke: '#ce8648', icon: '🍁', label: '+15', pts: 15, pop: '秋叶急停 +15' },
      { shape: 'triangle', fill: '#eef8ff', stroke: '#5fa4cb', icon: '✈️', label: '+18', pts: 18, pop: '晴天点射 +18' },
      { shape: 'star', fill: '#fffbe8', stroke: '#d49a3a', icon: '🐇', label: '+22', pts: 22, pop: '星兔连杀 +22' },
      { shape: 'star', fill: '#f7f1ff', stroke: '#8c6cc4', icon: '✨', label: '+25', pts: 25, pop: '白月光星 +25' },
      { shape: 'diamond', fill: '#fff9df', stroke: '#cf8e23', icon: '⚡', label: '传送+30', pts: 30, gold: true, pop: '瞬间传送 +30!' },
      { shape: 'diamond', fill: '#fff4f8', stroke: '#d26b8c', icon: '✉️', label: '+12', pts: 12, pop: '四季来信 +12' },
      { shape: 'octagon', fill: '#ffeef0', stroke: '#c83e4d', icon: '⏰', label: '熬夜-20', pts: -20, bad: true, pop: '-20 别熬夜!' }
    ];

    let diff = 'normal';
    let running = false;
    let score = 0, combo = 0, maxCombo = 0, hits = 0, shots = 0, left = 30;
    let tickT = null, spawnT = null;

    function renderBoard() {
      const list = readJson(STORE_AIM_BOARD, []);
      boardEl.innerHTML = list.length
        ? '<span>🏆 本机 Top 5 战绩：</span>' + list.map((r, i) => `<span class="lg-board-pill">#${i + 1} ${esc(r.score)}分 (${esc(r.diff)} · ${esc(r.acc)}%)</span>`).join('')
        : '<span>🏆 暂无历史记录，打一局留个战绩吧~</span>';
    }

    function hud() {
      root.querySelector('#lgAimTime').textContent = `${left}s`;
      root.querySelector('#lgAimScore').textContent = score;
      root.querySelector('#lgAimCombo').textContent = `x${combo}`;
      const acc = shots ? Math.round((hits / shots) * 100) : 100;
      root.querySelector('#lgAimAcc').textContent = `${acc}%`;
    }

    function fitArena() {
      if (!running || !arena.getClientRects().length) return;
      const { top, bottom } = gameViewport();
      arena.style.maxHeight = `${Math.max(DIFFS[diff].size + 18, bottom - top)}px`;
      const rect = arena.getBoundingClientRect();
      if (rect.top < top || rect.bottom > bottom) {
        window.scrollBy({ top: rect.top - top, behavior: 'instant' });
      }
    }

    function finish() {
      running = false;
      arena.style.maxHeight = '';
      clearInterval(tickT);
      clearInterval(spawnT);
      arena.querySelectorAll('.lg-target').forEach((n) => n.remove());
      const acc = shots ? Math.round((hits / shots) * 100) : 100;
      if (score >= 300) unlockMedal('aim');
      const board = readJson(STORE_AIM_BOARD, []);
      board.push({ score, acc, diff: DIFFS[diff].label });
      board.sort((a, b) => b.score - a.score);
      writeJson(STORE_AIM_BOARD, board.slice(0, 5));
      renderBoard();

      const rank = getGunTitle(score);
      root.querySelector('#lgAimTitle').textContent = `${score} 分 · ${rank}`;
      root.querySelector('#lgAimDesc').textContent = `难度：${DIFFS[diff].label} ｜ 命中率 ${acc}% ｜ 最高连击 x${maxCombo} ｜ 晚间来 31460383 看了了实战！`;
      root.querySelector('#lgAimStartBtn').textContent = '🎯 再来一局';
      overlay.hidden = false;
    }

    function spawn() {
      if (!running) return;
      const cfg = DIFFS[diff];
      const spec = TARGETS[Math.floor(Math.random() * TARGETS.length)];
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `lg-target lg-shape-target ${spec.bad ? 'bad' : ''} ${spec.gold ? 'gold' : ''}`;
      el.style.width = `${cfg.size}px`;
      el.style.height = `${cfg.size}px`;
      el.innerHTML = `${buildShapeTargetSvg(spec.shape, spec.fill, spec.stroke)}<span class="lg-shape-inner"><b>${spec.icon}</b><small>${spec.label}</small></span>`;
      // 使用可移动距离的比例，旋转屏幕后已生成的靶标也保留 8px 边距。
      const offset = () => `calc(8px + (100% - ${cfg.size + 16}px) * ${Math.random()})`;
      el.style.left = offset();
      el.style.top = offset();

      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!running) return;
        shots++;
        if (spec.bad) {
          combo = 0;
          score = Math.max(0, score + spec.pts);
          SFX.bad();
        } else {
          hits++;
          combo++;
          if (combo > maxCombo) maxCombo = combo;
          score += spec.pts + Math.min(15, Math.floor(combo / 3) * 5);
          SFX.good();
        }
        const pop = document.createElement('span');
        pop.className = 'lg-pop-score';
        pop.style.left = el.style.left;
        pop.style.top = el.style.top;
        pop.style.color = spec.bad ? '#c84b61' : (spec.gold ? '#b57b14' : '#14734b');
        pop.textContent = spec.pop;
        arena.append(pop);
        setTimeout(() => pop.remove(), 650);
        el.remove();
        hud();
      });
      arena.append(el);
      setTimeout(() => el.remove(), cfg.lifeMs);
    }

    arena.addEventListener('click', () => {
      if (!running) return;
      shots++;
      combo = 0;
      hud();
    });

    root.querySelector('#lgAimDiffs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-diff]');
      if (!b || running) return;
      diff = b.dataset.diff;
      root.querySelectorAll('[data-diff]').forEach((x) => x.classList.toggle('active', x === b));
      left = DIFFS[diff].time;
      hud();
    });

    root.querySelector('#lgAimStartBtn').addEventListener('click', (event) => {
      event.stopPropagation();
      const cfg = DIFFS[diff];
      arena.querySelectorAll('.lg-target, .lg-pop-score').forEach((n) => n.remove());
      overlay.hidden = true;
      running = true;
      score = 0; combo = 0; maxCombo = 0; hits = 0; shots = 0; left = cfg.time;
      hud();
      fitArena();
      spawn();
      spawnT = setInterval(() => { if (playing('aim')) spawn(); }, cfg.spawnMs);
      tickT = setInterval(() => {
        if (!playing('aim')) return;
        left--;
        hud();
        if (left <= 0) finish();
      }, 1000);
    });

    // 重新进入进行中的靶场时，场地会从隐藏恢复到可见。
    const resize = new ResizeObserver(() => {
      if (running && arena.getClientRects().length) requestAnimationFrame(fitArena);
    });
    resize.observe(arena);
    window.addEventListener('resize', fitArena);
    registerCleanup(() => {
      running = false;
      resize.disconnect();
      window.removeEventListener('resize', fitArena);
      clearInterval(tickT);
      clearInterval(spawnT);
    });

    renderBoard();
    hud();
  }

  // ==================== 老 i 了浓度测试（单选+多选，每次随机抽 7 题） ====================
  function setupQuiz(root, ctx) {
    const box = root.querySelector('#lgQuizBox');
    let questions = [];
    let idx = 0, score = 0, answered = false, timed = false, timeLeft = 60, timer = null;

    function clearT() { clearInterval(timer); timer = null; }
    registerCleanup(clearT);

    function exportCert(pct, rank, sc, tot) {
      const style = getComputedStyle(root);
      const accent = style.getPropertyValue('--accent').trim() || '#905522';
      const paper = style.getPropertyValue('--paper').trim() || '#fffbf2';
      const c = document.createElement('canvas');
      c.width = 680; c.height = 420;
      const g = c.getContext('2d');
      g.fillStyle = paper; g.fillRect(0, 0, 680, 420);
      g.fillStyle = '#fffefa'; g.fillRect(24, 24, 632, 372);
      g.strokeStyle = accent; g.lineWidth = 4; g.strokeRect(24, 24, 632, 372);
      g.strokeRect(34, 34, 612, 352);
      g.textAlign = 'center';
      g.fillStyle = accent; g.font = 'bold 15px Georgia, serif'; g.fillText('LIAOLIAO · ZHILIAO ARCADE · ROOM 31460383', 340, 82);
      g.font = 'bold 34px serif'; g.fillText('老 i 了 浓 度 鉴 定 证 书', 340, 140);
      g.font = 'bold 54px sans-serif'; g.fillText(`${pct}%`, 340, 222);
      g.fillStyle = '#482e28'; g.font = 'bold 26px serif'; g.fillText(`认证称号：${rank}`, 340, 278);
      g.fillStyle = '#775f57'; g.font = '16px sans-serif';
      g.fillText(`成绩：随机 7 题答对 ${sc} / ${tot} 题 · 知了游乐园盖章认证 🐇`, 340, 326);
      g.fillText(`发证日期：${new Date().toLocaleDateString('zh-CN')}`, 340, 356);
      const a = document.createElement('a');
      a.download = `i-liao-cert-${pct}.png`;
      a.href = c.toDataURL('image/png');
      a.click();
      ctx.toast('已导出《老 i 了浓度鉴定证书》PNG！');
    }

    function revealQuizHeading() {
      if (!box.getClientRects().length) return;
      const { top, bottom } = gameViewport();
      const startY = box.getBoundingClientRect().top;
      if (startY < top || box.querySelector('h3').getBoundingClientRect().bottom > bottom) {
        window.scrollBy({ top: startY - top, behavior: 'instant' });
      }
    }

    function renderStart() {
      clearT();
      box.innerHTML = `
        <div style="text-align:center;padding:12px 0">
          <span class="lg-kicker">i-LIAO QUIZ · 随机抽 7 题（含单选 & 多选）</span>
          <h3 style="margin:6px 0 10px;font:700 24px/1.35 var(--serif)">测测你有多了解了了？</h3>
          <p class="lg-tip" style="max-width:520px;margin:0 auto 20px">题库收录了了的专属喜好档案（颜色、歌手歌曲、小动物、电影、城市、超能力等）与直播间暖心回忆，每次随机抽取 7 题，答对 6 题及以上解锁「十级老i了」勋章！</p>
          <div class="lg-btn-row" style="justify-content:center">
            <button type="button" class="btn primary" id="lgQuizNormal" style="min-height:44px;font-size:15px;">🎓 随机 7 题（休闲模式）</button>
            <button type="button" class="btn" id="lgQuizSpeed" style="min-height:44px;font-size:15px;">⚡ 随机 7 题（60 秒极速）</button>
          </div>
        </div>
      `;
      box.querySelector('#lgQuizNormal').addEventListener('click', () => start(false));
      box.querySelector('#lgQuizSpeed').addEventListener('click', () => start(true));
      revealQuizHeading();
    }

    function start(isSpeed) {
      timed = isSpeed;
      const shuffled = [...QUIZ_BANK].sort(() => Math.random() - 0.5);
      questions = shuffled.slice(0, 7);
      idx = 0; score = 0; timeLeft = 60;
      clearT();
      if (timed) {
        timer = setInterval(() => {
          if (!playing('quiz')) return;
          timeLeft--;
          const tEl = box.querySelector('#lgQuizTimer');
          if (tEl) tEl.textContent = `⏱️ ${timeLeft}s`;
          if (timeLeft <= 0) { clearT(); renderResult(); }
        }, 1000);
      }
      renderQuestion();
    }

    function renderResult() {
      clearT();
      const pct = Math.round((score / questions.length) * 100);
      if (pct >= 85) unlockMedal('quiz');
      let rank = '萌新入坑小兔';
      let note = '欢迎加入 i 了大家庭！再抽一轮随机 7 题认识更多关于她的细节吧~';
      if (pct === 100) { rank = '满分灵魂共鸣 · 至尊老 i 了'; note = '7 题全对！她喜欢的颜色、歌单和城市全都记在心里了！'; }
      else if (pct >= 85) { rank = '十级核心老 i 了'; note = '非常懂了了！离满分只差一点点小细节~'; }
      else if (pct >= 57) { rank = '晴天守护小兔'; note = '已经很了解她啦，多刷一轮题库轻松冲满分！'; }
      box.innerHTML = `
        <div class="lg-cert">
          <span class="lg-kicker">OFFICIAL i-LIAO CERTIFICATE</span>
          <h3 style="margin:6px 0;font:700 24px/1.3 var(--serif)">《老 i 了浓度鉴定证书》</h3>
          <div style="font-size:38px;font-weight:800;color:var(--accent);margin:8px 0">${pct}% · ${esc(rank)}</div>
          <p style="margin:0;color:var(--muted)">随机 7 题答对 ${score} / ${questions.length} 题 — ${esc(note)}</p>
        </div>
        <div class="lg-btn-row" style="justify-content:center">
          <button type="button" class="btn primary" id="lgQuizCert" style="min-height:44px;font-size:15px;">💾 导出鉴定证书 PNG</button>
          <button type="button" class="btn" id="lgQuizRetry" style="min-height:44px;font-size:15px;">↻ 再抽 7 题</button>
        </div>
      `;
      box.querySelector('#lgQuizCert').addEventListener('click', () => exportCert(pct, rank, score, questions.length));
      box.querySelector('#lgQuizRetry').addEventListener('click', renderStart);
      revealQuizHeading();
    }

    function renderQuestion() {
      if (idx >= questions.length) return renderResult();
      const item = questions[idx];
      answered = false;
      const selected = new Set();

      box.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap">
          <span class="lg-kicker" style="margin:0">QUESTION ${idx + 1} / ${questions.length} ${item.multi ? '· 多选题' : '· 单选题'}</span>
          <span style="font-size:13px;color:var(--accent);font-weight:600">
            已答对 <span id="lgQuizScore">${score}</span> 题 ${timed ? `<span id="lgQuizTimer" style="margin-left:8px">⏱️ ${timeLeft}s</span>` : ''}
          </span>
        </div>
        <h3 style="margin:0 0 14px;font:700 19px/1.45 var(--serif)">
          ${item.multi ? '<span class="lg-multi-badge">多选</span> ' : ''}${esc(item.q)}
        </h3>
        <div id="lgQuizOpts">
          ${item.options.map((o, i) => `
            <button type="button" class="lg-quiz-opt" data-opt="${i}">
              <span class="lg-opt-mark">${item.multi ? '☐' : String.fromCharCode(65 + i) + '.'}</span> ${esc(o)}
            </button>
          `).join('')}
        </div>
        ${item.multi ? '<div class="lg-btn-row" style="margin-top:6px"><button type="button" class="lg-mini-btn primary" id="lgQuizSubmitMulti">确认提交本题 ✓</button></div>' : ''}
        <div id="lgQuizFb"></div>
      `;

      revealQuizHeading();

      function grade(chosenSet) {
        if (answered) return;
        answered = true;
        const ansSet = new Set(item.answers);
        const ok = chosenSet.size === ansSet.size && [...ansSet].every((a) => chosenSet.has(a));
        if (ok) { score++; SFX.good(); } else { SFX.bad(); }
        box.querySelector('#lgQuizScore').textContent = score;

        box.querySelectorAll('.lg-quiz-opt').forEach((b) => {
          const oi = Number(b.dataset.opt);
          b.disabled = true;
          b.classList.remove('selected');
          if (ansSet.has(oi)) b.classList.add('correct');
          else if (chosenSet.has(oi)) b.classList.add('wrong');
        });
        const submitBtn = box.querySelector('#lgQuizSubmitMulti');
        if (submitBtn) submitBtn.hidden = true;

        const rightLabels = item.answers.map((i) => item.options[i]).join('、');
        box.querySelector('#lgQuizFb').innerHTML = `
          <div class="lg-quiz-explain">${ok ? '✅ 回答正确！' : `💡 正确答案是：${esc(rightLabels)}。`} ${esc(item.explain)}</div>
          <button type="button" class="lg-mini-btn primary" id="lgQuizNext">${idx === questions.length - 1 ? '查看鉴定证书 →' : '下一题 →'}</button>
        `;
        box.querySelector('#lgQuizNext').addEventListener('click', () => { idx++; renderQuestion(); });
      }

      box.querySelectorAll('.lg-quiz-opt').forEach((b) => {
        b.addEventListener('click', () => {
          if (answered) return;
          const oi = Number(b.dataset.opt);
          if (!item.multi) {
            grade(new Set([oi]));
          } else {
            if (selected.has(oi)) { selected.delete(oi); b.classList.remove('selected'); b.querySelector('.lg-opt-mark').textContent = '☐'; }
            else { selected.add(oi); b.classList.add('selected'); b.querySelector('.lg-opt-mark').textContent = '☑'; }
            SFX.pop(oi);
          }
        });
      });

      const submitBtn = box.querySelector('#lgQuizSubmitMulti');
      if (submitBtn) {
        submitBtn.addEventListener('click', () => {
          if (!selected.size) { ctx.toast('这道是多选题，至少选一个答案再提交哦~'); return; }
          grade(selected);
        });
      }
    }

    renderStart();
  }

  // ==================== 🍓 草莓晴天接接乐 ====================
  function setupBerryGame(root, ctx) {
    const canvas = root.querySelector('#lgBerryCanvas');
    const g = canvas.getContext('2d');
    const overlay = root.querySelector('#lgBerryOverlay');
    const blinkBtn = root.querySelector('#lgBerryBlinkBtn');
    const cdTip = root.querySelector('#lgBerryCdTip');

    const W = canvas.width, H = canvas.height;
    let running = false;
    let score = 0, lives = 3, timeLeft = 40, combo = 0;
    let best = Number(readJson(STORE_BERRY_BEST, 0)) || 0;
    let playerX = W / 2, targetX = W / 2;
    let blinkCd = 0, blinkFlash = 0;
    let drops = [], floats = [];
    let rafId = 0, lastTs = 0, spawnAcc = 0, secAcc = 0;
    const keys = { left: false, right: false };

    const DROP_TYPES = [
      { icon: '🍓', pts: 12, speed: 155, r: 22, label: '+12' },
      { icon: '🐱', pts: 20, speed: 185, r: 23, label: '+20' },
      { icon: '🍁', pts: 15, speed: 135, r: 22, label: '+15' },
      { icon: '✉️', pts: 15, speed: 160, r: 22, label: '+15' },
      { icon: '🌟', pts: 35, speed: 230, r: 24, gold: true, label: '金草莓+35!' },
      { icon: '🌧️', pts: 0, speed: 175, r: 22, bad: true, label: '淋雨啦!' }
    ];

    function updateHud() {
      root.querySelector('#lgBerryScore').textContent = score;
      root.querySelector('#lgBerryLives').textContent = '♥'.repeat(Math.max(0, lives)) + '♡'.repeat(Math.max(0, 3 - lives));
      root.querySelector('#lgBerryTime').textContent = `${timeLeft}s`;
      root.querySelector('#lgBerryBest').textContent = best;
      if (blinkCd > 0) {
        blinkBtn.disabled = true;
        cdTip.textContent = `瞬间传送充能中（${blinkCd.toFixed(1)}s）…`;
      } else {
        blinkBtn.disabled = !running;
        cdTip.textContent = running ? '⚡ 瞬间传送已就绪！按空格或点按钮闪现接最贵掉落物！' : '开始游戏后可随时发动「瞬间传送」救场！';
      }
    }

    function doTeleport() {
      if (!running || blinkCd > 0) return;
      const goodies = drops.filter((d) => !d.bad && d.y > 40 && d.y < H - 40);
      if (!goodies.length) { ctx.toast('天上暂时没有可传送的目标~'); return; }
      goodies.sort((a, b) => (b.pts * 2 + b.y) - (a.pts * 2 + a.y));
      playerX = Math.max(40, Math.min(W - 40, goodies[0].x));
      targetX = playerX;
      blinkCd = 4.0;
      blinkFlash = 0.45;
      SFX.blink();
      floats.push({ x: playerX, y: H - 90, text: '⚡ 瞬间传送!', color: '#4b82ad', life: 0.7 });
      updateHud();
    }

    function endGame(reason) {
      running = false;
      cancelAnimationFrame(rafId);
      rafId = 0;
      if (score > best) {
        best = score;
        writeJson(STORE_BERRY_BEST, best);
      }
      if (score >= 220) unlockMedal('berry');
      if (score >= 220) SFX.win(); else SFX.draw();
      root.querySelector('#lgBerryTitle').textContent = `${score} 分 · ${score >= 320 ? '草莓园大赢家 🏆' : score >= 220 ? '晴天草莓捕手 🍓' : '秋日散步小兔 🐇'}`;
      root.querySelector('#lgBerryDesc').textContent = `${reason} ｜ 历史最高 ${best} 分，点下方再来一局！`;
      root.querySelector('#lgBerryStartBtn').textContent = '🍓 再玩一局';
      overlay.hidden = false;
      updateHud();
    }

    function syncBerryLoop() {
      if (!running || !playing('berry')) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        return;
      }
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(drawFrame);
      }
    }

    function drawFrame(ts) {
      rafId = 0;
      if (!running || !playing('berry')) return;
      const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
      lastTs = ts;

      // 键盘控制
      if (keys.left) targetX = Math.max(36, playerX - 440 * dt);
      if (keys.right) targetX = Math.min(W - 36, playerX + 440 * dt);
      playerX += (targetX - playerX) * Math.min(1, dt * 16);

      if (blinkCd > 0) blinkCd = Math.max(0, blinkCd - dt);
      if (blinkFlash > 0) blinkFlash = Math.max(0, blinkFlash - dt);

      secAcc += dt;
      if (secAcc >= 1) {
        secAcc -= 1;
        timeLeft--;
        updateHud();
        if (timeLeft <= 0) { endGame('时间到！满载而归~'); return; }
      } else if (blinkCd > 0) {
        updateHud();
      }

      spawnAcc += dt;
      if (spawnAcc >= 0.56) {
        spawnAcc = 0;
        const spec = DROP_TYPES[Math.floor(Math.random() * DROP_TYPES.length)];
        drops.push({ ...spec, x: 34 + Math.random() * (W - 68), y: -24, sway: Math.random() * 6 });
      }

      // 绘制秋日晴天柔彩天空背景（呼应白/蓝/粉）
      const skyGrad = g.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, '#cfe8f8');
      skyGrad.addColorStop(0.62, '#f9eef4');
      skyGrad.addColorStop(1, '#fffaf2');
      g.fillStyle = skyGrad;
      g.fillRect(0, 0, W, H);

      // 晴天小太阳 & 柔云
      g.fillStyle = '#ffe596';
      g.beginPath(); g.arc(W - 74, 56, 26, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.72)';
      g.beginPath(); g.arc(120, 68, 26, 0, Math.PI * 2); g.arc(150, 64, 32, 0, Math.PI * 2); g.arc(182, 70, 22, 0, Math.PI * 2); g.fill();

      // 草地底边
      g.fillStyle = '#e7efe6';
      g.fillRect(0, H - 34, W, 34);

      // 绘制与更新掉落物
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.y += d.speed * dt;
        d.x += Math.sin(d.y * 0.025 + d.sway) * 18 * dt;

        // 碰撞检测
        if (Math.abs(d.x - playerX) < 42 && d.y > H - 86 && d.y < H - 22) {
          if (d.bad) {
            lives--;
            combo = 0;
            SFX.bad();
            floats.push({ x: d.x, y: d.y, text: '🌧️ -1 ♥', color: '#c84b61', life: 0.75 });
            drops.splice(i, 1);
            updateHud();
            if (lives <= 0) { endGame('被雨云淋湿啦，快撑伞~'); return; }
            continue;
          } else {
            combo++;
            const gain = d.pts + Math.min(12, Math.floor(combo / 4) * 3);
            score += gain;
            SFX.good();
            floats.push({ x: d.x, y: d.y, text: `${d.label}`, color: d.gold ? '#c77f12' : '#d84a5e', life: 0.7 });
            drops.splice(i, 1);
            updateHud();
            continue;
          }
        }
        if (d.y > H + 30) { drops.splice(i, 1); continue; }

        g.save();
        if (d.gold) {
          g.fillStyle = 'rgba(255, 225, 130, 0.55)';
          g.beginPath(); g.arc(d.x, d.y, 26, 0, Math.PI * 2); g.fill();
        }
        g.font = '30px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(d.icon, d.x, d.y);
        g.restore();
      }

      // 绘制戴窄框眼镜的小白兔接物角色
      g.save();
      g.translate(playerX, H - 52);
      if (blinkFlash > 0) {
        g.strokeStyle = `rgba(75,130,173,${blinkFlash * 1.8})`;
        g.lineWidth = 4;
        g.beginPath(); g.arc(0, 0, 42 * (1.2 - blinkFlash), 0, Math.PI * 2); g.stroke();
      }
      // 篮子
      g.fillStyle = '#e7b57c';
      g.strokeStyle = '#6c4732';
      g.lineWidth = 2;
      g.beginPath(); g.roundRect?.(-28, -2, 56, 22, 8) || g.rect(-28, -2, 56, 22);
      g.fill(); g.stroke();
      // 小白兔头 + 兔耳 + 窄框眼镜
      g.fillStyle = '#ffffff';
      g.beginPath(); g.ellipse(-10, -34, 6, 15, -0.15, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(10, -34, 6, 15, 0.15, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#f6b7c6';
      g.beginPath(); g.ellipse(-10, -33, 2.6, 9, -0.15, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(10, -33, 2.6, 9, 0.15, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.ellipse(0, -14, 21, 17, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#2c1d19';
      g.beginPath(); g.arc(-7, -15, 2.5, 0, Math.PI * 2); g.arc(7, -15, 2.5, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#482e28'; g.lineWidth = 1.6;
      g.strokeRect(-14, -19, 12, 7); g.strokeRect(2, -19, 12, 7);
      g.beginPath(); g.moveTo(-2, -15.5); g.lineTo(2, -15.5); g.stroke();
      g.restore();

      // 飘字
      for (let i = floats.length - 1; i >= 0; i--) {
        const f = floats[i];
        f.life -= dt;
        f.y -= 42 * dt;
        if (f.life <= 0) { floats.splice(i, 1); continue; }
        g.save();
        g.globalAlpha = Math.min(1, f.life * 2);
        g.fillStyle = f.color;
        g.font = 'bold 16px sans-serif';
        g.textAlign = 'center';
        g.fillText(f.text, f.x, f.y);
        g.restore();
      }
      if (running && playing('berry')) rafId = requestAnimationFrame(drawFrame);
    }

    function movePointer(e) {
      if (!running) return;
      const rect = canvas.getBoundingClientRect();
      const pt = e.touches ? e.touches[0] : e;
      targetX = Math.max(36, Math.min(W - 36, ((pt.clientX - rect.left) / rect.width) * W));
    }

    canvas.addEventListener('pointermove', movePointer);
    canvas.addEventListener('pointerdown', movePointer);
    blinkBtn.addEventListener('click', doTeleport);

    const onKeyDown = (e) => {
      if (!playing('berry') || !running) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
      if (e.key === ' ') { e.preventDefault(); doTeleport(); }
    };
    const onKeyUp = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    root.querySelector('#lgBerryStartBtn').addEventListener('click', () => {
      overlay.hidden = true;
      running = true;
      score = 0; lives = 3; timeLeft = 40; combo = 0; blinkCd = 0; blinkFlash = 0;
      playerX = W / 2; targetX = W / 2;
      drops = []; floats = []; spawnAcc = 0; secAcc = 0;
      lastTs = performance.now();
      updateHud();
      cancelAnimationFrame(rafId);
      rafId = 0;
      syncBerryLoop();
    });

    registerLoopSync(syncBerryLoop);
    registerCleanup(() => {
      running = false;
      cancelAnimationFrame(rafId);
      rafId = 0;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    });

    updateHud();
  }

  // ==================== 🎞️ 白月光胶片翻翻乐 ====================
  function setupMemoryGame(root, ctx) {
    const gridEl = root.querySelector('#lgMemGrid');
    const bannerEl = root.querySelector('#lgMemBanner');
    const movesEl = root.querySelector('#lgMemMoves');
    const pairsEl = root.querySelector('#lgMemPairs');
    const timeEl = root.querySelector('#lgMemTime');
    const bestEl = root.querySelector('#lgMemBest');

    const ICON_DECK = [
      { key: 'berry', icon: '🍓', label: '甜草莓' },
      { key: 'bunny', icon: '🐇', label: '小白兔' },
      { key: 'kitty', icon: '🐱', label: '软小猫' },
      { key: 'autumn', icon: '🍁', label: '秋日叶' },
      { key: 'sunny', icon: '☀️', label: '大晴天' },
      { key: 'gz', icon: '🗼', label: '广州塔' },
      { key: 'song', icon: '📼', label: '雨水一盒' },
      { key: 'film', icon: '🎞️', label: '莉莉周' }
    ];

    let mode = 'icons-12';
    let cards = [];
    let firstCard = null;
    let lock = false;
    let moves = 0, matched = 0, totalPairs = 6, sec = 0, timer = null;

    function clearT() { clearInterval(timer); timer = null; }
    registerCleanup(clearT);

    function hud() {
      movesEl.textContent = moves;
      pairsEl.textContent = `${matched}/${totalPairs}`;
      timeEl.textContent = `${sec}s`;
      const bestMap = readJson(STORE_MEM_BEST, {});
      bestEl.textContent = bestMap[mode] ? `${bestMap[mode]}步` : '--';
    }

    function buildDeck() {
      const pairCount = mode === 'icons-16' ? 8 : 6;
      totalPairs = pairCount;
      let items;
      if (mode === 'photos-12') {
        const photos = window.collection98?.catalog.map(([id, title]) => ({
          key: 'p' + id,
          img: '/stars/liaoliao/media/folio/' + id + '-s.webp',
          label: title
        })) || (ctx.data?.wallpapers || []).map((w) => ({
          key: 'w' + w.id, img: w.image_url, label: w.title || '写真'
        }));
        if (photos.length >= 6) {
          items = [...photos].sort(() => Math.random() - 0.5).slice(0, 6);
        } else {
          items = ICON_DECK.slice(0, 6);
        }
      } else {
        items = ICON_DECK.slice(0, pairCount);
      }

      cards = [...items, ...items]
        .map((item, idx) => ({ ...item, uid: idx, flipped: false, done: false }))
        .sort(() => Math.random() - 0.5);
    }

    function startRound() {
      clearT();
      firstCard = null; lock = false;
      moves = 0; matched = 0; sec = 0;
      bannerEl.hidden = true;
      buildDeck();
      gridEl.classList.toggle('cols-4', mode === 'icons-16');
      gridEl.innerHTML = cards.map((c, idx) => `
        <button type="button" class="lg-mem-card" data-midx="${idx}" aria-label="翻开第 ${idx + 1} 张胶片卡">
          <span class="lg-mem-face lg-mem-back"><i>35MM</i><b>🐇</b></span>
          <span class="lg-mem-face lg-mem-front">
            ${c.img ? `<img src="${esc(c.img)}" alt="${esc(c.label)}" loading="lazy" decoding="async">` : `<span class="lg-mem-emoji">${c.icon}</span>`}
            <small>${esc(c.label)}</small>
          </span>
        </button>
      `).join('');
      hud();
      timer = setInterval(() => {
        if (!playing('memory') || matched >= totalPairs) return;
        sec++;
        hud();
      }, 1000);
    }

    gridEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.lg-mem-card');
      if (!btn || lock) return;
      const idx = Number(btn.dataset.midx);
      const card = cards[idx];
      if (!card || card.flipped || card.done) return;

      card.flipped = true;
      btn.classList.add('flipped');
      SFX.flip();

      if (!firstCard) {
        firstCard = { idx, btn, card };
        return;
      }

      moves++;
      if (firstCard.card.key === card.key) {
        firstCard.card.done = true;
        card.done = true;
        firstCard.btn.classList.add('matched');
        btn.classList.add('matched');
        matched++;
        SFX.good();
        firstCard = null;
        hud();
        if (matched >= totalPairs) {
          clearT();
          SFX.win();
          unlockMedal('memory');
          const bestMap = readJson(STORE_MEM_BEST, {});
          if (!bestMap[mode] || moves < bestMap[mode]) {
            bestMap[mode] = moves;
            writeJson(STORE_MEM_BEST, bestMap);
          }
          hud();
          const stars = moves <= totalPairs + 3 ? '⭐⭐⭐ 完美胶片记忆！' : moves <= totalPairs + 7 ? '⭐⭐ 记忆力超棒！' : '⭐ 顺利通关！';
          bannerEl.hidden = false;
          bannerEl.innerHTML = `<strong>🎞️ 配对完成！${stars}</strong><span>共用了 ${moves} 步 · ${sec} 秒，已解锁「胶片记忆家」勋章！</span>`;
        }
      } else {
        lock = true;
        const prev = firstCard;
        firstCard = null;
        hud();
        const t = setTimeout(() => {
          prev.card.flipped = false;
          card.flipped = false;
          prev.btn.classList.remove('flipped');
          btn.classList.remove('flipped');
          lock = false;
        }, 680);
        registerCleanup(() => clearTimeout(t));
      }
    });

    root.querySelector('#lgMemModes').addEventListener('click', (e) => {
      const b = e.target.closest('[data-mmode]');
      if (!b) return;
      mode = b.dataset.mmode;
      root.querySelectorAll('[data-mmode]').forEach((x) => x.classList.toggle('active', x === b));
      startRound();
    });
    root.querySelector('#lgMemRestart').addEventListener('click', startRound);

    startRound();
  }

  // -------------------- 生命周期挂载与清理 --------------------
  function destroy() {
    loopSyncs.length = 0;
    while (cleanups.length) {
      try { cleanups.pop()(); } catch {}
    }
    activeRoot = null;
    activeTab = null;
    activeCtx = null;
  }

  function setAimSubMode(mode) {
    aimSubMode = mode === 'sleep' ? 'sleep' : 'range';
    if (!activeRoot) return;
    const rangeBox = activeRoot.querySelector('#lgAimSubRange');
    const sleepBox = activeRoot.querySelector('#lgAimSubSleep');
    if (rangeBox) rangeBox.hidden = aimSubMode !== 'range';
    if (sleepBox) sleepBox.hidden = aimSubMode !== 'sleep';
    activeRoot.querySelectorAll('[data-aim-sub]').forEach((b) => {
      const on = b.dataset.aimSub === aimSubMode;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
  }

  function navigate() {
    if (!activeRoot) return;
    const rawId = new URLSearchParams(location.hash.split('?')[1]).get('play');
    // 兼容旧直达链接 ?play=sleep，自动进入二合一靶场舱并切到哄睡模式
    const id = rawId === 'sleep' ? 'aim' : rawId;
    const ride = rides.find(([key]) => key === id);
    activeTab = ride?.[0] || null;
    if (rawId === 'sleep') setAimSubMode('sleep');
    else if (rawId === 'aim') setAimSubMode(aimSubMode);
    const lobby = activeRoot.querySelector('.park-lobby');
    const bar = activeRoot.querySelector('.park-bar');
    lobby.hidden = !!ride;
    scenery?.activate();
    bar.hidden = !ride;
    if (ride) bar.querySelector('h2').textContent = ride[2];
    activeRoot.querySelectorAll('.lg-pane').forEach((p) => {
      p.classList.toggle('active', p.id === 'lg-pane-' + activeTab);
    });
    syncLoops();
    (ride ? bar : lobby).querySelector('h2').focus({ preventScroll: true });
  }

  function mount(container, ctx) {
    destroy();
    activeRoot = container;
    activeCtx = ctx || { data: null, toast: () => {} };
    document.addEventListener('visibilitychange', syncLoops);
    registerCleanup(() => document.removeEventListener('visibilitychange', syncLoops));
    scenery = window.LiaoliaoPark.setup(container.querySelector('.park-lobby'));
    registerCleanup(() => {
      scenery?.destroy();
      scenery = null;
    });
    renderMedalsBar();

    const sfxBtn = container.querySelector('#lgSfxToggle');
    sfxBtn.addEventListener('click', () => {
      sfxEnabled = !sfxEnabled;
      try { localStorage.setItem(STORE_SFX, sfxEnabled ? '1' : '0'); } catch {}
      sfxBtn.setAttribute('aria-pressed', String(sfxEnabled));
      sfxBtn.textContent = sfxEnabled ? '🔊 游戏音效开' : '🔇 游戏音效关';
      if (sfxEnabled) SFX.pop(3);
    });

    const aimSwitch = container.querySelector('#lgAimModeSwitch');
    aimSwitch.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-aim-sub]');
      if (!btn) return;
      setAimSubMode(btn.dataset.aimSub);
      SFX.pop(2);
    });

    setupFortune(container, activeCtx);
    setupSleepGame(container, activeCtx);
    setupAimGame(container, activeCtx);
    setupQuiz(container, activeCtx);
    setupBerryGame(container, activeCtx);
    setupMemoryGame(container, activeCtx);
    setAimSubMode('range');
    navigate();
  }

  const entry = document.querySelector('.park-entry');
  function spinUp(e) {
    if (!entry || e.button || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey ||
        matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const wheels = entry.querySelector('svg')?.getAnimations?.({ subtree: true })
      .filter((a) => a.animationName === 'park-turn');
    if (!wheels?.length) return;
    wheels.forEach((a) => a.updatePlaybackRate?.(32));
    setTimeout(() => wheels.forEach((a) => a.updatePlaybackRate?.(1)), 350);
  }
  if (entry) {
    entry.addEventListener('pointerdown', spinUp);
    entry.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.repeat) spinUp(e);
    });
  }

  window.LiaoliaoGames = { renderPage, mount, navigate, destroy };
})();
