/* 花生米的练舞室 3.0 · 毛绒花生米跳《恋爱的条件》/ 吃东西动画 / 一体毛绒穿搭衣橱 / 进站柔声亲唱黑胶 BGM */
window.HuashengmiPlay = (() => {
  'use strict';

  const STORAGE_KEY = 'hm_dance_club_play_v3';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  const FORMS = [
    { id: 'peanut', name: '毛绒花生米', img: '/stars/huashengmi/assets/pet-peanut.webp', desc: '黄帽小花包，练舞室软萌原皮', hidden: false },
    { id: 'idol', name: '粉耳机练舞米', img: '/stars/huashengmi/assets/pet-idol.webp', desc: '针织粉耳机 + 格纹蝴蝶结 + 星星应援棒，K-Pop 舞台整套穿搭', hidden: false },
    { id: 'pajama', name: '垂耳睡衣米', img: '/stars/huashengmi/assets/pet-pajama.webp', desc: '软萌针织连体睡衣 + 草莓牛奶，宅家软萌整套穿搭', hidden: false },
    { id: 'cool', name: '墨镜抽象米', img: '/stars/huashengmi/assets/pet-cool.webp', desc: '墨镜一戴谁都不爱，随时开启整活', hidden: false },
    { id: 'puppy', name: '毛绒米崽', img: '/stars/huashengmi/assets/pet-puppy.webp', desc: '蓝格纹围巾垂耳毛绒伙伴，头号米崽', hidden: false },
    { id: '3500', name: '3500米', img: '/stars/huashengmi/assets/pet-3500.webp', desc: '隐藏套装 · 宇宙可观测最强 3500 限定造型（喂吃东西2次+擦口水1次，或抽中 UR 闪卡解锁）', hidden: true }
  ];

  const LEVELS = [
    { lv: 1, min: 0, title: 'Lv.1 路人米崽' },
    { lv: 2, min: 30, title: 'Lv.2 练舞室常客' },
    { lv: 3, min: 75, title: 'Lv.3 专属递纸巾员' },
    { lv: 4, min: 140, title: 'Lv.4 首席米崽' },
    { lv: 5, min: 220, title: 'Lv.5 3500 头号合伙米崽' }
  ];

  const BADGES = [
    { id: 'greet', icon: '👋', name: '初见练舞室', hint: '点一下桌宠打招呼' },
    { id: 'stage', icon: '💃', name: '直拍小舞王', hint: '看毛绒花生米跳《恋爱的条件》' },
    { id: 'eat', icon: '🍿', name: '干饭小能手', hint: '喂桌宠吃东西看专属吃播特效' },
    { id: 'wipe', icon: '🧻', name: '递纸巾天使', hint: '帮花生米擦一次口水' },
    { id: 'pat', icon: '🖐️', name: '摸头杀大师', hint: '在桌宠头顶来回滑动' },
    { id: 'oracle', icon: '✨', name: '桌宠抽卡师', hint: '让桌宠帮你祈愿抽出一张 3D 镭射小卡' },
    { id: 'cheer', icon: '✨', name: '首席打Call王', hint: '点亮应援棒为花生米打 Call' },
    { id: 'drag', icon: '🐾', name: '拎起来逛街', hint: '按住拖着桌宠到处走' },
    { id: 'checkin', icon: '📅', name: '练舞室签到员', hint: '在小卡机完成一次每日签到' },
    { id: 'koi3', icon: '🎏', name: '连签小锦鲤', hint: '连续 3 天签到领每日锦鲤首抽' }
  ];

  const ORACLES = [
    '🌟 上上签 · 今晚宜吃脆皮炸鸡配三分糖奶茶，去抽十连必出金光 UR！',
    '🍿 干饭吉 · 爆米花雷达响了！快点一份最爱的宵夜，顺手给花生米递纸巾 🧻',
    '💃 舞台大吉 · 切到 1.5x 倍速看毛绒花生米跳《恋爱的条件》，快乐翻倍！',
    '✨ 欧气爆棚签 · 快去星光拍立得馆给你最爱的照片点个赞，助它晋升 UR 金光卡！',
    '🍓 甜蜜签 · 今日幸运甜品：草莓奶油蛋糕！记得去米崽来信写句夸夸 💌',
    '🎧 治愈签 · 在星光留声机开启「窗外轻雨声」叠在《200%》底下，幸福感 200%！',
    '🕶️ 整活吉 · 墨镜一戴谁都不爱！今天不管遇到什么事，先笑出声再说！',
    '📸 创作大吉 · 去超级咕卡工坊选「拍立得墙」照片当贴纸，DIY 一张绝美纪念卡！',
    '🧋 续命签 · 检测到碳水偏低！建议立刻喝一杯三分糖波霸奶茶补充能量～',
    '🐾 贴贴大吉 · 在花生米小黄帽上左右轻滑三下「摸头杀」，解锁今日隐藏好运！'
  ];

  const DANCE_SPEEDS = [1, 1.5, 2, 0.5];

  const SNACKS = {
    popcorn: { id: 'popcorn', icon: '🍿', name: '焦糖爆米花', line: '啊呜！咔嚓咔嚓吃爆米花，脸颊都鼓起来啦～' },
    chicken: { id: 'chicken', icon: '🍗', name: '香酥小炸鸡', line: '呜呜好香！一口下去外酥里嫩，干饭人幸福值拉满！' },
    milktea: { id: 'milktea', icon: '🧋', name: '三分糖波霸奶茶', line: '吨吨吨～嚼着珍珠太快乐了，差点又要流口水啦！' },
    cake: { id: 'cake', icon: '🍓', name: '草莓奶油蛋糕', line: '啊呜一大口草莓蛋糕！吃饱了才有力气跳《恋爱的条件》！' },
    bone: { id: 'bone', icon: '🦴', name: '奶香小饼干', line: '嗷呜嚼嚼嚼！连米崽小伙伴都馋得开心转圈啦 🐾' }
  };

  const WIPE_LINES = [
    '哎呀！宇宙可观测最强 3500 只是被美食香到了，才不是说话流口水！',
    '谢谢米崽递纸巾 🧻 这件事天知地知你知我知，不许发去群里！',
    '擦干净啦！3500米郑重声明：刚才那是嘴角高光，不是口水！',
    '哼，流口水大王的称号纯属造谣（不过谢谢米崽递纸巾～）'
  ];

  const TAP_LINES = {
    peanut: [
      '米崽们，点一下「💃 跳舞」看毛绒花生米跳《恋爱的条件》！',
      '点「🍽️ 吃东西」喂我吃爆米花，给你看鼓腮帮子吃播动画！',
      '试试在我小黄帽上左右轻轻滑动「摸头杀」呀～',
      '去「📸 咕卡工坊」导入本地背景和贴纸，大小旋转都能随便调！'
    ],
    idol: [
      '粉色针织耳机 + 星星应援棒就位！练舞室主唱上线 ✨',
      '点「💃 跳舞」来一首《연애의 조건 (恋爱的条件)》吧！',
      '听听右上角黑胶唱机里的花生米亲唱 BGM ♪'
    ],
    pajama: [
      '换上软萌针织连体睡衣，抱着草莓牛奶最舒服啦 🍓',
      '下班回来窝在练舞室和米崽们贴贴～',
      '点「🍽️ 吃东西」再投喂一点小零食嘛！'
    ],
    puppy: [
      '嗨呀！头号米崽准时来练舞室报道 🐾',
      '喂点奶香小饼干给我嘛，我已经开心得原地转圈啦！',
      '花生米说话又流口水啦，我赶紧叼张纸巾过去 🧻'
    ],
    cool: [
      '墨镜一戴，谁都不爱 🕶️ 宇宙可观测最强 3500 登场！',
      '听听右上角黑胶里的花生米亲唱 BGM 吧 ♪',
      '去抽一张 3D 彩虹镭射小卡试试今天欧气！'
    ],
    '3500': [
      '宇宙可观测最强 3500，一手爆米花也要快乐满分 ✨🍿',
      '隐藏套装「3500米」报道！宇宙可观测最强 3500！',
      '嘴角那滴亮晶晶的不是口水，是 3500米 的幸福露珠 💧'
    ]
  };

  // ---------- 本地存档（账号进度按水友身份隔离，音量偏好保留设备级） ----------
  const profile = window.HuashengmiProfile || null;

  function createDefaultStore() {
    return {
      form: 'peanut',
      mini: window.matchMedia('(max-width: 900px)').matches,
      walk: false,
      walkInitV2: true,
      danceMode: false,
      danceSpeed: 1,
      unlocked3500: false,
      badges: [],
      xp: 0,
      hunger: 82,
      mood: 86,
      feeds: 0,
      wipes: 0,
      pats: 0,
      bgmVol: 0.05,
      bgmVolCustomV5: false,
      bgmLoopOne: false,
      bgmNoiseVol: 0.28,
      bgmMutedByUser: false,
      saidPages: {}
    };
  }

  const store = createDefaultStore();

  function hydrateStore() {
    const prevBgm = {
      bgmVol: store.bgmVol,
      bgmVolCustomV5: store.bgmVolCustomV5,
      bgmLoopOne: store.bgmLoopOne,
      bgmNoiseVol: store.bgmNoiseVol,
      bgmMutedByUser: store.bgmMutedByUser
    };
    Object.assign(store, createDefaultStore(), prevBgm);
    try {
      const raw = profile
        ? profile.read('pet', null)
        : JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (raw && typeof raw === 'object') {
        if (raw.unlocked3500 === true) store.unlocked3500 = true;
        if (FORMS.some(f => f.id === raw.form && (!f.hidden || store.unlocked3500))) store.form = raw.form;
        if (typeof raw.mini === 'boolean') store.mini = raw.mini;
        if (raw.walkInitV2 === true && typeof raw.walk === 'boolean') store.walk = raw.walk;
        if (typeof raw.danceMode === 'boolean') store.danceMode = raw.danceMode;
        if ([0.5, 1, 1.5, 2].includes(raw.danceSpeed)) store.danceSpeed = raw.danceSpeed;
        if (Array.isArray(raw.badges)) store.badges = [...new Set(raw.badges)].filter(id => BADGES.some(b => b.id === id));
        store.xp = Math.max(0, Number(raw.xp) || 0);
        store.hunger = Math.min(100, Math.max(10, Number(raw.hunger ?? 82)));
        store.mood = Math.min(100, Math.max(10, Number(raw.mood ?? 86)));
        store.feeds = Math.max(0, Number(raw.feeds) || 0);
        store.wipes = Math.max(0, Number(raw.wipes) || 0);
        store.pats = Math.max(0, Number(raw.pats) || 0);
        if (raw.saidPages && typeof raw.saidPages === 'object') store.saidPages = Object.assign({}, raw.saidPages);
      }
      const bgmRaw = profile ? (profile.readDevice('bgm', null) || raw) : raw;
      if (bgmRaw && typeof bgmRaw === 'object') {
        if (bgmRaw.bgmVolCustomV5 === true && typeof bgmRaw.bgmVol === 'number') {
          store.bgmVol = Math.min(1, Math.max(0, bgmRaw.bgmVol));
          store.bgmVolCustomV5 = true;
        }
        if (typeof bgmRaw.bgmLoopOne === 'boolean') store.bgmLoopOne = bgmRaw.bgmLoopOne;
        if (typeof bgmRaw.bgmNoiseVol === 'number') store.bgmNoiseVol = Math.min(1, Math.max(0, bgmRaw.bgmNoiseVol));
        if (typeof bgmRaw.bgmMutedByUser === 'boolean') store.bgmMutedByUser = bgmRaw.bgmMutedByUser;
      }
    } catch {}
  }

  hydrateStore();

  function saveStore() {
    try {
      if (profile) {
        const { bgmVol, bgmVolCustomV5, bgmLoopOne, bgmNoiseVol, bgmMutedByUser, ...accountPart } = store;
        profile.write('pet', accountPart);
        profile.writeDevice('bgm', { bgmVol, bgmVolCustomV5, bgmLoopOne, bgmNoiseVol, bgmMutedByUser });
      } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      }
    } catch {}
  }

  let notifyToast = msg => {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.hidden = true; }, 3200);
  };

  // ---------- DOM 引用 ----------
  const petEl = document.getElementById('peanutPet');
  const petStage = document.getElementById('petStage');
  const petActor = document.getElementById('petActor');
  const petImg = document.getElementById('petImg');
  const petDanceVid = document.getElementById('petDanceVid');
  const petDanceCanvas = document.getElementById('petDanceCanvas');
  const petDanceCtx = petDanceCanvas ? petDanceCanvas.getContext('2d') : null;
  const petDanceGlow = document.getElementById('petDanceGlow');
  const petEatAura = document.getElementById('petEatAura');
  const petFx = document.getElementById('petFx');
  const petDrool = document.getElementById('petDrool');
  const petZzz = document.getElementById('petZzz');
  const petBubble = document.getElementById('petBubble');
  const petCrave = document.getElementById('petCrave');
  const petSnackTray = document.getElementById('petSnackTray');
  const petDock = document.getElementById('petDock');
  const petMiniFab = document.getElementById('petMiniFab');
  const petDanceBtn = document.getElementById('petDanceBtn');
  const petSpeedBtn = document.getElementById('petSpeedBtn');
  const petWalkBtn = document.getElementById('petWalkBtn');
  const petWipeBtn = document.getElementById('petWipeBtn');
  const petSleepBtn = document.getElementById('petSleepBtn');
  const petOracleBtn = document.getElementById('petOracleBtn');
  const petCheerBtn = document.getElementById('petCheerBtn');
  const dexDialog = document.getElementById('petDexDialog');
  const secretDialog = document.getElementById('secretDialog');

  let siteConfig = {};
  let bubbleTimer = null;
  let poseTimer = null;
  let eatTimer = null;
  let autoWakeTimer = null;
  let isEating = false;
  let isDrooling = false;
  let cravingId = null;
  let coverQuiet = false;
  let readingQuiet = false;
  let tapCount = 0;
  let tapResetTimer = null;
  let liveAnnounced = false;
  let isManualDrag = false;
  let isSleeping = false;
  let dockOpen = false;

  // 16 帧《恋爱的条件》高能编舞 & 4 帧「搬桌子趴桌睡觉」动画状态
  const stripCache = new Map();
  let activeDanceStrip = null; // { img, frames, fps, acc, idx }
  let sleepAnim = null;        // { img, frames: 4, idx: 0, accMs: 0 }
  let danceBeatCount = 0;

  let anchored = true;
  let petX = window.innerWidth;
  let petY = window.innerHeight;
  let petTargetX = petX;
  let petTargetY = petY;
  let nextPatrolAt = Date.now() + 2600;
  let lastFrame = performance.now();

  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  function currentLevel() {
    let cur = LEVELS[0];
    for (const lv of LEVELS) if (store.xp >= lv.min) cur = lv;
    const next = LEVELS.find(l => l.lv === cur.lv + 1) || null;
    return { cur, next };
  }

  function updateDexBar() {
    const el = document.getElementById('dexBarCount');
    if (el) el.textContent = `Lv.${currentLevel().cur.lv}`;
  }

  function addXp(amount, reason = '') {
    const before = currentLevel().cur.lv;
    store.xp += amount;
    saveStore();
    const after = currentLevel().cur;
    updateDexBar();
    if (after.lv > before) {
      spawnFx(['🌟', '🐾', '💛']);
      notifyToast(`🎉 亲密度升级！解锁称号「${after.title}」`);
      say(`哇！你升级成「${after.title}」啦！以后一起贴贴！`, 4800);
    } else if (reason) {
      notifyToast(reason);
    }
    if (dexDialog && dexDialog.open) renderDex();
    ensurePetLoop();
  }

  function spawnFx(symbols) {
    if (!petFx || reduced.matches) return;
    symbols.forEach((sym, idx) => {
      const span = document.createElement('span');
      span.className = 'pet-fx-item';
      span.textContent = sym;
      span.style.setProperty('--dx', ((idx - (symbols.length - 1) / 2) * 26 + (Math.random() * 14 - 7)).toFixed(0) + 'px');
      span.style.animationDelay = (idx * 75) + 'ms';
      petFx.append(span);
      setTimeout(() => span.remove(), 1050);
    });
  }

  function say(text, duration = 4200, htmlLink = null) {
    if (!petBubble || store.mini || coverQuiet || readingQuiet) return;
    petBubble.textContent = '';
    petBubble.append(document.createTextNode(text));
    if (htmlLink) {
      petBubble.append(document.createElement('br'));
      const a = document.createElement('a');
      a.href = htmlLink.href;
      a.textContent = htmlLink.label;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      petBubble.append(a);
    }
    petBubble.hidden = false;
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => { petBubble.hidden = true; }, duration);
  }

  function setPose(pose, ms = 0) {
    if (!petEl) return;
    petEl.dataset.pose = pose;
    if (petZzz) petZzz.hidden = pose !== 'sleep';
    isSleeping = pose === 'sleep';
    const sleepBtn = document.getElementById('dexSleepBtn');
    if (sleepBtn) sleepBtn.textContent = isSleeping ? '☀️ 叫醒花生米' : '🌙 哄睡小憩';
    if (petSleepBtn) {
      petSleepBtn.classList.toggle('is-on', isSleeping);
      petSleepBtn.textContent = isSleeping ? '☀️ 叫醒' : '🌙 哄睡';
    }
    syncWalkUI();
    clearTimeout(poseTimer);
    if (ms > 0) {
      poseTimer = setTimeout(() => {
        if (!isEating && !isManualDrag && !isSleeping) {
          petEl.dataset.pose = store.danceMode ? 'stage-dance' : (isDrooling ? 'drool' : 'idle');
        }
      }, ms);
    }
  }

  function syncWalkUI() {
    const activeWalk = Boolean(store.walk && !store.danceMode && !isSleeping);
    if (petWalkBtn) {
      petWalkBtn.classList.toggle('is-on', activeWalk);
      petWalkBtn.textContent = activeWalk ? '⏹ 停止散步' : '🚶 自由散步';
    }
    const dexWalkBtn = document.getElementById('dexStopDanceBtn');
    if (dexWalkBtn) {
      dexWalkBtn.classList.toggle('is-on', activeWalk);
      dexWalkBtn.textContent = activeWalk ? '⏹ 停止散步' : '🚶 自由散步';
    }
  }

  function setDockOpen(flag) {
    dockOpen = Boolean(flag);
    if (petDock) petDock.hidden = !dockOpen;
    petActor?.setAttribute('aria-expanded', String(dockOpen));
    if (!dockOpen && petSnackTray) petSnackTray.hidden = true;
    if (!store.mini) requestAnimationFrame(() => applyPetPos(petX, petY));
  }

  function clearDeskSleepVisual() {
    clearTimeout(autoWakeTimer);
    autoWakeTimer = null;
    sleepAnim = null;
    if (!store.danceMode && petDanceCanvas) petDanceCanvas.hidden = true;
    if (!store.danceMode && !isEating && petImg) {
      petImg.hidden = false;
      const curForm = FORMS.find(f => f.id === store.form) || FORMS[0];
      if (curForm) petImg.src = curForm.img;
    }
  }

  function enterDeskSleep(opts = {}) {
    if (store.mini) setMini(false);
    isEating = false;
    clearTimeout(eatTimer);
    if (petEatAura) petEatAura.hidden = true;
    store.danceMode = false;
    activeDanceStrip = null;
    saveStore();
    if (petDanceBtn) petDanceBtn.classList.remove('is-on');
    if (petSpeedBtn) petSpeedBtn.hidden = true;
    if (petDanceVid) { petDanceVid.pause(); petDanceVid.hidden = true; }
    if (petDanceGlow) petDanceGlow.hidden = true;
    if (petSnackTray) petSnackTray.hidden = true;
    clearTimeout(autoWakeTimer);
    autoWakeTimer = null;

    setPose('sleep', 0);
    if (petDanceCanvas && petDanceCtx) {
      loadStripImage('/stars/huashengmi/assets/pet-sleep-desk-strip.webp').then(img => {
        if (!isSleeping) return;
        if (img) {
          sleepAnim = { img, frames: 4, idx: 0, accMs: 0 };
          drawDanceStripFrame(sleepAnim);
          petDanceCanvas.hidden = false;
          if (petImg) petImg.hidden = true;
          ensurePetLoop();
        }
      });
    }
    if (!opts.silent) {
      spawnFx(['🪑', '🌙', '💤']);
      say('搬来一张小木桌～打个哈欠趴桌上睡会儿 🌙 戳我随时叫醒我 Zzz', 4400);
    }
    if (opts.autoWakeMs) {
      autoWakeTimer = setTimeout(() => wakeFromSleep(true), opts.autoWakeMs);
    }
    if (dexDialog && dexDialog.open) renderDex();
    ensurePetLoop();
  }

  function wakeFromSleep(silent = false) {
    clearDeskSleepVisual();
    setPose(silent ? 'idle' : 'dance', silent ? 0 : 1100);
    if (!silent) {
      spawnFx(['☀️', '🌼', '✨']);
      say('伸个懒腰收起小桌子！花生米满血复活啦 ☀️', 3400);
    }
    if (dexDialog && dexDialog.open) renderDex();
    ensurePetLoop();
  }

  function earnBadge(id) {
    const b = BADGES.find(item => item.id === id);
    if (!b || store.badges.includes(id)) return false;
    store.badges.push(id);
    saveStore();
    notifyToast(`✨ 解锁桌宠徽章「${b.icon} ${b.name}」(${store.badges.length}/${BADGES.length})`);
    if (dexDialog && dexDialog.open) renderDex();
    return true;
  }

  function unlock3500(reason) {
    if (store.unlocked3500) return;
    store.unlocked3500 = true;
    saveStore();
    setForm('3500', false);
    spawnFx(['⚖️', '🍿', '✨', '🐾']);
    notifyToast(`🎉 解锁隐藏穿搭「3500米」！${reason || ''}`);
    if (dexDialog && dexDialog.open) renderDex();
    ensurePetLoop();
  }

  function loadStripImage(url) {
    if (!url) return Promise.resolve(null);
    if (stripCache.has(url)) return stripCache.get(url);
    const p = new Promise(resolve => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    stripCache.set(url, p);
    return p;
  }

  function drawDanceStripFrame(stripObj) {
    if (!petDanceCtx || !petDanceCanvas || !stripObj || !stripObj.img) return;
    const fw = stripObj.img.width / stripObj.frames;
    const fh = stripObj.img.height;
    petDanceCtx.clearRect(0, 0, petDanceCanvas.width, petDanceCanvas.height);
    petDanceCtx.drawImage(
      stripObj.img,
      stripObj.idx * fw, 0, fw, fh,
      0, 0, petDanceCanvas.width, petDanceCanvas.height
    );
  }

  // ---------- 16 帧毛绒花生米跳《恋爱的条件》引擎（唯一专属舞蹈 + 点击实时切倍速） ----------
  function cycleDanceSpeed() {
    const curI = DANCE_SPEEDS.indexOf(store.danceSpeed);
    store.danceSpeed = DANCE_SPEEDS[(curI + 1) % DANCE_SPEEDS.length];
    store.danceMode = true;
    saveStore();
    applyDanceStage(true);
  }

  function applyDanceStage(announce = false) {
    const dances = siteConfig.petDances || [];
    if (petEl) petEl.style.setProperty('--dance-speed', String(store.danceSpeed));
    if (petDanceBtn) petDanceBtn.classList.toggle('is-on', store.danceMode);
    if (petSpeedBtn) {
      petSpeedBtn.hidden = !store.danceMode;
      petSpeedBtn.textContent = `⚡ ${store.danceSpeed}x`;
    }
    syncWalkUI();

    if (!store.danceMode || !dances.length) {
      activeDanceStrip = null;
      if (petDanceVid) { petDanceVid.pause(); petDanceVid.hidden = true; }
      if (petDanceCanvas && !sleepAnim) petDanceCanvas.hidden = true;
      if (petDanceGlow) petDanceGlow.hidden = true;
      if (petImg && !isEating && !sleepAnim) {
        petImg.hidden = false;
        const curForm = FORMS.find(f => f.id === store.form) || FORMS[0];
        petImg.src = curForm.img;
      }
      if (!isEating && !isSleeping) setPose(isDrooling ? 'drool' : 'idle');
      if (dexDialog && dexDialog.open) renderDex();
      return;
    }

    clearDeskSleepVisual();
    const d = dances[0];
    earnBadge('stage');
    if (petDanceGlow) petDanceGlow.hidden = false;
    setPose('stage-dance');

    const mediaUrl = String(d.media || '');
    const isVideo = /\.(?:mp4|webm)(?:\?|$)/i.test(mediaUrl);

    if (d.strip && petDanceCanvas && petDanceCtx) {
      if (petDanceVid) { petDanceVid.pause(); petDanceVid.hidden = true; }
      loadStripImage(d.strip).then(img => {
        if (!store.danceMode || isEating) return;
        if (img) {
          const prevIdx = activeDanceStrip ? activeDanceStrip.idx : 0;
          activeDanceStrip = { img, frames: d.frames || 16, fps: d.fps || 4.4, acc: 0, idx: prevIdx % (d.frames || 16) };
          drawDanceStripFrame(activeDanceStrip);
          petDanceCanvas.hidden = false;
          if (petImg) petImg.hidden = true;
          ensurePetLoop();
        } else if (mediaUrl && petImg) {
          petDanceCanvas.hidden = true;
          petImg.hidden = false;
          petImg.src = mediaUrl;
        }
      });
    } else if (isVideo && petDanceVid) {
      activeDanceStrip = null;
      if (petDanceCanvas) petDanceCanvas.hidden = true;
      petDanceVid.src = mediaUrl;
      petDanceVid.playbackRate = store.danceSpeed;
      petDanceVid.onloadeddata = () => {
        petDanceVid.hidden = false;
        petImg.hidden = true;
        petDanceVid.play().catch(() => {});
      };
      petDanceVid.onerror = () => {
        petDanceVid.hidden = true;
        petImg.hidden = false;
        petImg.src = d.fallback || '/stars/huashengmi/assets/pet-peanut.webp';
      };
    } else if (mediaUrl) {
      activeDanceStrip = null;
      if (petDanceCanvas) petDanceCanvas.hidden = true;
      if (petDanceVid) { petDanceVid.pause(); petDanceVid.hidden = true; }
      petImg.hidden = false;
      const probe = new Image();
      probe.onload = () => { if (store.danceMode && !isEating) petImg.src = mediaUrl; };
      probe.onerror = () => { if (store.danceMode && !isEating) petImg.src = d.fallback || '/stars/huashengmi/assets/pet-peanut.webp'; };
      probe.src = mediaUrl;
    }

    if (announce) {
      spawnFx(['💃', '🎵', '💖']);
      const spTxt = store.danceSpeed === 0.5 ? '0.5x 慢放学舞' : (store.danceSpeed === 2 ? '2.0x 魔性加速' : `${store.danceSpeed}x 倍速`);
      say(`💃 毛绒花生米正在跳《${d.name}》（${spTxt}）！直接点我或「⚡」随时切倍速～`, 4000);
    }
    if (dexDialog && dexDialog.open) renderDex();
    ensurePetLoop();
  }

  function setForm(formId, announce = true) {
    const f = FORMS.find(item => item.id === formId);
    if (!f || (f.hidden && !store.unlocked3500)) return;
    clearDeskSleepVisual();
    isSleeping = false;
    isEating = false;
    clearTimeout(eatTimer);
    store.form = f.id;
    if (announce) store.danceMode = false;
    saveStore();
    applyDanceStage(false);
    if (petImg) { petImg.hidden = false; petImg.src = f.img; petImg.alt = f.name; }
    if (petMiniFab) { const fi = petMiniFab.querySelector('img'); if (fi) fi.src = f.img; }
    if (announce) {
      spawnFx(['✨', '🐾']);
      say(pick(TAP_LINES[f.id] || TAP_LINES.peanut));
    }
    if (dexDialog && dexDialog.open) renderDex();
    ensurePetLoop();
  }

  function setMini(flag, persist = true) {
    store.mini = Boolean(flag);
    if (persist) saveStore();
    if (petStage) petStage.hidden = store.mini;
    if (petMiniFab) petMiniFab.hidden = !store.mini;
    if (store.mini) {
      stopPetLoop();
      setDockOpen(false);
      if (petBubble) petBubble.hidden = true;
      if (petCrave) petCrave.hidden = true;
      if (petSnackTray) petSnackTray.hidden = true;
      if (petEl) { petEl.style.left = ''; petEl.style.top = ''; petEl.style.right = ''; petEl.style.bottom = ''; }
    } else if (!coverQuiet && !readingQuiet) {
      applyPetPos(petX, petY);
      ensurePetLoop();
    }
  }

  // ---------- 5 种食物专属定制吃播特效 ----------
  function spawnFoodFx(snackId) {
    if (!petFx || reduced.matches) return;
    const recipes = {
      popcorn: { cls: 'fx-popcorn', items: ['🍿', '🍿', '✨', '💛', '🍿', '⭐', '🍿', '✨'], spread: 86, stepMs: 95 },
      chicken: { cls: 'fx-steam', items: ['♨️', '💨', '🍗', '✨', '♨️', '🔥', '🍗', '💨'], spread: 64, stepMs: 120 },
      milktea: { cls: 'fx-boba', items: ['🫧', '⚫', '🧋', '🫧', '⚫', '💖', '🫧', '🧋'], spread: 68, stepMs: 110 },
      cake:    { cls: 'fx-petal', items: ['🍓', '🌸', '💖', '✨', '🍰', '🌸', '🍓', '💗', '✨'], spread: 92, stepMs: 105 },
      bone:    { cls: 'fx-paw', items: ['🐾', '🦴', '⭐', '💛', '🐾', '✨', '🦴', '🐾'], spread: 88, stepMs: 95 }
    };
    const r = recipes[snackId] || recipes.popcorn;
    const emitWave = delayOffset => {
      r.items.forEach((sym, i) => {
        setTimeout(() => {
          if (!petFx) return;
          const span = document.createElement('span');
          span.className = 'pet-fx-item ' + r.cls;
          span.textContent = sym;
          const dx = ((i / Math.max(1, r.items.length - 1)) - 0.5) * r.spread * 2 + (Math.random() * 18 - 9);
          span.style.setProperty('--dx', dx.toFixed(0) + 'px');
          span.style.setProperty('--dy', (-26 - Math.random() * 34).toFixed(0) + 'px');
          span.style.setProperty('--rot', (Math.random() * 36 - 18).toFixed(0) + 'deg');
          petFx.append(span);
          setTimeout(() => span.remove(), 1450);
        }, delayOffset + i * r.stepMs);
      });
    };
    emitWave(0);
    emitWave(1050);
  }

  // ---------- 新增趣味功能 1：桌宠祈愿抽小卡（联动原神风全屏流星抽卡特效） ----------
  function rollOracle() {
    if (store.mini) setMini(false);
    if (isEating) return;
    if (isSleeping) clearDeskSleepVisual();
    setPose('oracle', 1300);
    spawnFx(['✨', '🌟', '🎴', '💛']);
    earnBadge('oracle');
    if (typeof window.HuashengmiStudio?.drawWish === 'function' && window.HuashengmiStudio.drawWish(1)) {
      say('✨ 3500 祈愿启动！流星划过，帮你召唤一张练舞室小卡～', 4600);
      return;
    }
    addXp(5);
    const slip = pick(ORACLES);
    say(slip, 6200);
  }

  // ---------- 新增趣味功能 2：K-Pop 彩虹应援打 Call 模式 ----------
  function triggerCheer() {
    if (store.mini) setMini(false);
    if (isEating) return;
    if (isSleeping) clearDeskSleepVisual();
    if (petDanceGlow) petDanceGlow.hidden = false;
    setPose('cheer', 4200);
    store.mood = Math.min(100, store.mood + 10);
    saveStore();
    earnBadge('cheer');
    addXp(6);
    const wave = ['💖', '✨', '🌟', '🎵', '🌼', '💛'];
    spawnFx(wave);
    setTimeout(() => spawnFx(['✨', '💖', '🎵', '🐾']), 900);
    setTimeout(() => spawnFx(['🌟', '💛', '💖', '✨']), 1800);
    say('✨ 应援棒挥起来！宇宙可观测最强 3500 冲鸭！！米崽全员打 Call 中 💖🎵', 4500);
    setTimeout(() => {
      if (!store.danceMode && petDanceGlow) petDanceGlow.hidden = true;
    }, 4250);
  }

  function setCraving(snackId) {
    if (snackId && (coverQuiet || readingQuiet)) return;
    cravingId = snackId;
    if (!petCrave) return;
    if (!snackId || store.mini) { petCrave.hidden = true; return; }
    const sn = SNACKS[snackId];
    petCrave.textContent = `突然馋 ${sn.icon} ${sn.name}… 点我投喂!`;
    petCrave.hidden = false;
    setDrooling(true, `突然好想吃${sn.name} ${sn.icon}，嘴角亮晶晶了 💧`);
  }

  function setDrooling(flag, customLine = null) {
    isDrooling = Boolean(flag);
    if (petDrool) petDrool.hidden = !isDrooling;
    if (petWipeBtn) petWipeBtn.classList.toggle('is-alert', isDrooling);
    if (isDrooling && !store.mini && !coverQuiet && !readingQuiet) {
      say(customLine || '唔…刚刚想到炸鸡和奶茶，好像有点流口水了 💧 快点「🧻 擦口水」！', 5000);
    }
  }

  function eatSnack(snackId) {
    const sn = SNACKS[snackId] || SNACKS.popcorn;
    if (store.mini) setMini(false);
    if (petSnackTray) petSnackTray.hidden = true;
    if (isSleeping) { clearDeskSleepVisual(); isSleeping = false; }

    const wasDancing = store.danceMode;
    isEating = true;
    clearTimeout(eatTimer);

    // 播放毛绒花生米多帧吃东西透明动画（每次带上时间戳从张嘴第 1 帧开始播）
    if (petDanceCanvas) petDanceCanvas.hidden = true;
    if (petDanceVid) { petDanceVid.pause(); petDanceVid.hidden = true; }
    if (petImg) {
      petImg.hidden = false;
      petImg.src = '/stars/huashengmi/assets/pet-eat.webp?t=' + Date.now();
    }

    const hitCrave = cravingId === sn.id;
    store.feeds += 1;
    store.hunger = Math.min(100, store.hunger + (hitCrave ? 24 : 15));
    store.mood = Math.min(100, store.mood + (hitCrave ? 16 : 9));
    saveStore();
    setPose('eat', 2800);
    if (petEatAura) {
      petEatAura.className = 'pet-eat-aura food-' + sn.id;
      petEatAura.hidden = false;
    }
    spawnFoodFx(sn.id);

    if (hitCrave) {
      setCraving(null); setDrooling(false);
      addXp(18, `💖 命中嘴馋愿望「${sn.name}」！亲密度 +18`);
      say(`天呐！刚好就是我最想吃的${sn.name}！暴击幸福 200%！`, 4600);
    } else {
      addXp(8);
      say(sn.line, 4200);
    }
    earnBadge('eat');
    if (!store.unlocked3500 && store.feeds >= 2 && store.wipes >= 1) unlock3500('喂食 & 擦口水达成！');

    eatTimer = setTimeout(() => {
      isEating = false;
      if (petEatAura) petEatAura.hidden = true;
      if (wasDancing && store.danceMode) {
        applyDanceStage(false);
      } else {
        const curForm = FORMS.find(f => f.id === store.form) || FORMS[0];
        if (petImg && curForm) petImg.src = curForm.img;
        setPose(isDrooling ? 'drool' : 'idle');
      }
    }, 2800);
  }

  function wipePet() {
    if (store.mini) setMini(false);
    const wasDrooling = isDrooling;
    setDrooling(false);
    store.wipes += 1;
    store.mood = Math.min(100, store.mood + 10);
    saveStore();
    setPose('dance', 1700);
    spawnFx(['🧻', '✨', '🌼']);
    addXp(wasDrooling ? 12 : 5);
    say(wasDrooling ? pick(WIPE_LINES) : '嘴角明明干干净净的啦！不过谢谢米崽提前备好纸巾 🧻', 4600);
    earnBadge('wipe');
    if (!store.unlocked3500 && store.feeds >= 2 && store.wipes >= 1) unlock3500('投喂 & 擦口水达成！');
  }

  function handlePetTap() {
    if (!dockOpen) setDockOpen(true);
    if (isEating) return;
    if (isDrooling) { wipePet(); return; }
    if (isSleeping) {
      wakeFromSleep(false);
      return;
    }
    // 跳舞时点击桌宠直接切换倍速（1.0x → 1.5x → 2.0x → 0.5x）
    if (store.danceMode) {
      cycleDanceSpeed();
      return;
    }
    tapCount += 1;
    clearTimeout(tapResetTimer);
    tapResetTimer = setTimeout(() => { tapCount = 0; }, 1600);
    earnBadge('greet');
    addXp(2);
    if (tapCount >= 6) {
      tapCount = 0;
      const prevForm = store.form;
      if (petImg) petImg.src = '/stars/huashengmi/assets/pet-cool.webp';
      setPose('wild', 2200);
      spawnFx(['🕶️', '❓', '⚡']);
      say('再戳花生壳要裂开了！墨镜一戴谁都不爱 🕶️', 4600);
      setTimeout(() => { const cur = FORMS.find(f => f.id === prevForm); if (petImg && cur) petImg.src = cur.img; }, 2250);
      return;
    }
    setPose('dance', 1100);
    spawnFx(['🌼', '♪']);
    say(pick(TAP_LINES[store.form] || TAP_LINES.peanut));
  }

  function applyPetPos(x, y) {
    if (!petEl || store.mini || isManualDrag) return;
    const w = petEl.offsetWidth || 140;
    const h = petEl.offsetHeight || 140;
    const maxX = Math.max(12, window.innerWidth - w - 12);
    const inset = parseFloat(getComputedStyle(petEl).getPropertyValue('--pet-inset')) || 0;
    const maxY = Math.max(8, window.innerHeight - h - 12 - inset);
    const atCorner = anchored && !store.walk;
    petX = atCorner ? maxX : Math.min(maxX, Math.max(12, x));
    petY = atCorner ? maxY : Math.min(maxY, Math.max(78, y));
    petEl.style.left = petX + 'px';
    petEl.style.top = petY + 'px';
    petEl.style.right = 'auto';
    petEl.style.bottom = 'auto';
  }

  function pickFreeRoamTarget() {
    const w = (petEl && petEl.offsetWidth) || 150;
    const h = (petEl && petEl.offsetHeight) || 150;
    const minX = 18;
    const maxX = Math.max(minX + 10, window.innerWidth - w - 18);
    const minY = 86;
    const maxY = Math.max(minY + 10, window.innerHeight - h - 18);
    petTargetX = minX + Math.random() * (maxX - minX);
    petTargetY = minY + Math.random() * (maxY - minY);
  }

  let petLoopRaf = 0;
  let petPatrolWakeTimer = 0;

  function canFreeRoam() {
    return !store.danceMode && !isEating && store.walk && !isManualDrag && !dockOpen && !reduced.matches && !isSleeping && !['dance', 'eat', 'wild', 'pat', 'oracle', 'cheer'].includes(petEl?.dataset?.pose || '');
  }

  function shouldRunPetLoop() {
    if (store.mini || document.hidden || coverQuiet || readingQuiet) return false;
    if (store.danceMode && !isEating && activeDanceStrip && !reduced.matches) return true;
    if (isSleeping && sleepAnim) return true;
    if (canFreeRoam()) return true;
    return false;
  }

  function stopPetLoop() {
    if (petLoopRaf) { cancelAnimationFrame(petLoopRaf); petLoopRaf = 0; }
    if (petPatrolWakeTimer) { clearTimeout(petPatrolWakeTimer); petPatrolWakeTimer = 0; }
  }

  function ensurePetLoop() {
    if (petPatrolWakeTimer) { clearTimeout(petPatrolWakeTimer); petPatrolWakeTimer = 0; }
    if (petLoopRaf || !shouldRunPetLoop()) return;
    lastFrame = performance.now();
    petLoopRaf = requestAnimationFrame(stepPetLoop);
  }

  function stepPetLoop(now) {
    petLoopRaf = 0;
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    let waitPatrolMs = 0;
    const visibleActive = !store.mini && !document.hidden && !coverQuiet && !readingQuiet;
    if (visibleActive) {
      // 推进 16 帧《恋爱的条件》高能编舞雪碧图（每 4 拍伴随轻盈舞台音符粒子）
      if (store.danceMode && !isEating && activeDanceStrip && !reduced.matches) {
        activeDanceStrip.acc += dt * activeDanceStrip.fps * store.danceSpeed;
        if (activeDanceStrip.acc >= 1) {
          const advance = Math.floor(activeDanceStrip.acc);
          activeDanceStrip.acc -= advance;
          activeDanceStrip.idx = (activeDanceStrip.idx + advance) % activeDanceStrip.frames;
          drawDanceStripFrame(activeDanceStrip);
          danceBeatCount += advance;
          if (danceBeatCount >= 4) {
            danceBeatCount = 0;
            spawnFx([pick(['♪', '♫', '💖', '✨', '🌼'])]);
          }
        }
      }

      // 推进 4 帧「搬桌子 → 放下打哈欠 → 趴桌熟睡呼吸」哄睡动画
      if (isSleeping && sleepAnim) {
        const frameDurs = [620, 680, 860, 920];
        sleepAnim.accMs += dt * 1000;
        const curDur = frameDurs[sleepAnim.idx] || 860;
        if (sleepAnim.accMs >= curDur) {
          sleepAnim.accMs -= curDur;
          if (sleepAnim.idx < 2) sleepAnim.idx += 1;
          else sleepAnim.idx = sleepAnim.idx === 2 ? 3 : 2;
          drawDanceStripFrame(sleepAnim);
        }
      }

      // 全屏 2D 自由散步：在屏幕中随意来回漫步（打开选择框时暂停，方便点击按钮）
      if (canFreeRoam()) {
        const dx = petTargetX - petX;
        const dy = petTargetY - petY;
        const dist = Math.hypot(dx, dy);
        if (dist > 6) {
          if (Math.abs(dx) > 4) petEl.classList.toggle('is-flip', dx < 0);
          petEl.dataset.pose = 'walk';
          const step = Math.min(dist, 68 * dt);
          applyPetPos(petX + (dx / dist) * step, petY + (dy / dist) * step);
        } else {
          if (petEl.dataset.pose === 'walk') petEl.dataset.pose = 'idle';
          const nowMs = Date.now();
          if (nowMs > nextPatrolAt) {
            if (Math.random() < 0.14) {
              enterDeskSleep({ silent: true, autoWakeMs: 8500 });
              nextPatrolAt = nowMs + 10500;
            } else {
              pickFreeRoamTarget();
              nextPatrolAt = nowMs + 3400 + Math.random() * 4200;
            }
          } else {
            waitPatrolMs = Math.max(250, nextPatrolAt - nowMs);
          }
        }
      }
    }
    const activeAnim = visibleActive && (
      (store.danceMode && !isEating && activeDanceStrip && !reduced.matches) ||
      (isSleeping && sleepAnim)
    );
    if (activeAnim || (shouldRunPetLoop() && !waitPatrolMs)) {
      petLoopRaf = requestAnimationFrame(stepPetLoop);
    } else if (waitPatrolMs > 0 && visibleActive) {
      petPatrolWakeTimer = setTimeout(ensurePetLoop, waitPatrolMs);
    }
  }

  function setupPetInteractions() {
    if (!petActor || !petEl) return;
    let dragState = null, patTravel = 0, lastPatX = null, patCooldown = 0;

    petActor.addEventListener('pointermove', e => {
      if (dragState && dragState.moved) return;
      const rect = petActor.getBoundingClientRect();
      const relY = (e.clientY - rect.top) / rect.height;
      if (relY >= 0 && relY <= 0.56) {
        if (lastPatX !== null) {
          patTravel += Math.abs(e.clientX - lastPatX);
          if (patTravel > 95 && Date.now() > patCooldown) {
            patTravel = 0; patCooldown = Date.now() + 2600;
            store.pats += 1; store.mood = Math.min(100, store.mood + 8); saveStore();
            setPose('pat', 1500); spawnFx(['💗', '💕', '🌼']); earnBadge('pat'); addXp(6);
            say('呜哇～摸摸小黄帽好舒服呀，花生米眯眼撒娇中 💗', 3600);
          }
        }
        lastPatX = e.clientX;
      } else lastPatX = null;
    });
    petActor.addEventListener('pointerleave', () => { lastPatX = null; patTravel = 0; });

    petActor.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0) return;
      const rect = petEl.getBoundingClientRect();
      dragState = { id: e.pointerId, startX: e.clientX, startY: e.clientY, origLeft: rect.left, origTop: rect.top, moved: false };
      petActor.setPointerCapture(e.pointerId);
    });
    petActor.addEventListener('pointermove', e => {
      if (!dragState || e.pointerId !== dragState.id) return;
      const dx = e.clientX - dragState.startX, dy = e.clientY - dragState.startY;
      if (!dragState.moved && Math.hypot(dx, dy) > 10) {
        dragState.moved = true; anchored = false; isManualDrag = true; petEl.classList.add('is-dragging'); setPose('drag');
      }
      if (!dragState.moved) return;
      const maxX = Math.max(8, window.innerWidth - petEl.offsetWidth - 8);
      const maxY = Math.max(8, window.innerHeight - petEl.offsetHeight - 8);
      const nx = Math.min(maxX, Math.max(8, dragState.origLeft + dx));
      const ny = Math.min(maxY, Math.max(8, dragState.origTop + dy));
      petX = nx; petY = ny; petTargetX = nx; petTargetY = ny;
      petEl.style.left = nx + 'px'; petEl.style.top = ny + 'px';
      petEl.style.right = 'auto'; petEl.style.bottom = 'auto';
    });
    function endDrag(e) {
      if (!dragState || e.pointerId !== dragState.id) return;
      const wasMoved = dragState.moved;
      dragState = null; isManualDrag = false; petEl.classList.remove('is-dragging');
      if (wasMoved) {
        setPose(store.danceMode ? 'stage-dance' : 'idle');
        earnBadge('drag'); addXp(4);
      } else {
        handlePetTap();
      }
    }
    petActor.addEventListener('pointerup', endDrag);
    petActor.addEventListener('click', e => {
      if (e.detail === 0) handlePetTap();
    });
    petEl.addEventListener('keydown', e => {
      if (e.key === 'Escape' && dockOpen) {
        setDockOpen(false);
        petActor.focus();
      }
    });
    petActor.addEventListener('pointercancel', () => { dragState = null; isManualDrag = false; petEl.classList.remove('is-dragging'); });
  }

  function renderDex() {
    const dexProfile = document.getElementById('dexProfileBadge');
    if (dexProfile && profile) {
      const st = profile.getState();
      dexProfile.textContent = st.loggedIn ? `🐾 已绑定 ${st.label}` : '🐾 游客本地档案（登录主站可分账号保存）';
      dexProfile.classList.toggle('is-member', Boolean(st.loggedIn));
    }
    if (!dexDialog) return;
    const { cur, next } = currentLevel();
    document.getElementById('dexLvTitle').textContent = cur.title;
    const pct = next ? Math.min(100, Math.round(((store.xp - cur.min) / (next.min - cur.min)) * 100)) : 100;
    document.getElementById('dexXpText').textContent = next ? `亲密度 ${store.xp} / ${next.min}` : `亲密度 ${store.xp}（已满级！）`;
    document.getElementById('dexXpFill').style.width = pct + '%';
    document.getElementById('dexHunger').textContent = store.hunger + '%';
    document.getElementById('dexMood').textContent = store.mood + '%';
    document.getElementById('dexWipeNum').textContent = store.wipes + ' 次';
    document.getElementById('dexPatNum').textContent = store.pats + ' 次';
    document.getElementById('dexProgress').textContent = `${store.badges.length} / ${BADGES.length}`;

    // 唯一专属舞蹈：《恋爱的条件》（点击开跳，已在跳时直接切倍速）
    const dList = document.getElementById('dexDanceList');
    dList.textContent = '';
    (siteConfig.petDances || []).slice(0, 1).forEach(d => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dex-dance-btn' + (store.danceMode ? ' is-on' : '');
      const title = document.createElement('div');
      title.textContent = `💃 ${d.name}` + (store.danceMode ? `（播放中 · ${store.danceSpeed}x）` : '');
      const sub = document.createElement('span');
      sub.textContent = d.tag;
      btn.append(title, sub);
      btn.addEventListener('click', () => {
        if (store.mini) setMini(false);
        if (store.danceMode) { cycleDanceSpeed(); return; }
        store.danceMode = true;
        saveStore();
        applyDanceStage(true);
      });
      dList.append(btn);
    });
    document.querySelectorAll('[data-dance-speed]').forEach(b => {
      b.classList.toggle('is-on', Number(b.dataset.danceSpeed) === store.danceSpeed);
    });

    const formsEl = document.getElementById('dexForms');
    formsEl.textContent = '';
    FORMS.forEach(f => {
      const locked = f.hidden && !store.unlocked3500;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dex-form-card' + (!store.danceMode && store.form === f.id ? ' is-active' : '') + (locked ? ' is-locked' : '');
      btn.disabled = locked;
      const img = document.createElement('img'); img.src = f.img; img.alt = locked ? '未解锁' : f.name;
      const box = document.createElement('div');
      const t = document.createElement('b'); t.textContent = locked ? '???（隐藏形态）' : f.name;
      const ds = document.createElement('span'); ds.textContent = f.desc;
      box.append(t, ds); btn.append(img, box);
      if (!locked) btn.addEventListener('click', () => { if (store.mini) setMini(false); setForm(f.id, true); });
      formsEl.append(btn);
    });

    const badgesEl = document.getElementById('dexBadges');
    badgesEl.textContent = '';
    BADGES.forEach(b => {
      const got = store.badges.includes(b.id);
      const card = document.createElement('div');
      card.className = 'dex-badge' + (got ? ' is-got' : '');
      const ico = document.createElement('i'); ico.textContent = got ? b.icon : '❔';
      const txt = document.createElement('div'); txt.textContent = got ? b.name : b.hint;
      card.append(ico, txt); badgesEl.append(card);
    });
  }

  function openDex() {
    if (!dexDialog) return;
    renderDex();
    if (!dexDialog.open) dexDialog.showModal();
  }

  // ---------- 花生米星光留声机（进站首播 200% / 播完自动连播 Best Part / 8 款治愈白噪音 / 投稿审核） ----------
  const media = window.HuashengmiMedia;
  let bgmAudio = null;
  let playingTrackId = null;
  let playVersion = 0;

  const NOISE_PRESETS = [
    { id: 'rain', icon: '🌧️', name: '窗外轻雨声', desc: '柔雾细雨 · 放空助眠' },
    { id: 'nightrain', icon: '⛈️', name: '屋檐夜雨滴答', desc: '绵密雨幕 · 远处轻雷' },
    { id: 'cafe', icon: '☕', name: '练舞室咖啡馆', desc: '暖调黑胶沙沙氛围' },
    { id: 'ocean', icon: '🌊', name: '深夜轻柔海浪', desc: '缓慢起伏海风潮汐' },
    { id: 'fire', icon: '🔥', name: '暖炉柴火微响', desc: '温暖低频 · 轻微火星' },
    { id: 'wind', icon: '🍃', name: '夏夜微风树叶', desc: '清风拂过树梢沙沙声' },
    { id: 'chime', icon: '🎐', name: '檐下清风铃', desc: '轻柔微风 · 清脆叮咚' },
    { id: 'train', icon: '🚆', name: '深夜慢速列车', desc: '温柔规律的车轨低鸣' }
  ];

  let approvedExtraTracks = [];
  let approvedBiliTracks = [];
  let localUploadedTracks = [];
  let activeBgmTab = 'bili'; // 'bili' | 'vocal' | 'noise'
  let bgmTrackIdx = 0;
  let bgmPlaying = false;
  let welcomeAudio = null;
  let welcomePlaying = false;
  let welcomePlayedOnce = false;
  let welcomeGestureArmed = false;
  let synthCtx = null;
  let activeNoiseId = null;
  let noiseNodes = null;

  function getVocalTracks() {
    const base = Array.isArray(siteConfig.bgm?.tracks) ? siteConfig.bgm.tracks : [];
    return base.concat(approvedExtraTracks, localUploadedTracks);
  }

  function safeBiliUrl(raw) {
    const text = String(raw || '').trim();
    if (!text || /[\\\u0000-\u001f]/.test(text)) return '';
    try {
      const u = new URL(text);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
      if (u.username || u.password) return '';
      const host = u.hostname.toLowerCase();
      if (host === 'b23.tv' || host === 'bilibili.com' || host.endsWith('.bilibili.com')) return u.href;
      return '';
    } catch { return ''; }
  }

  function getBiliTracks() {
    const base = Array.isArray(siteConfig.bgm?.biliTracks) ? siteConfig.bgm.biliTracks : [];
    const seen = new Set();
    const out = [];
    base.concat(approvedBiliTracks).forEach(item => {
      const url = safeBiliUrl(item?.url);
      if (!url || seen.has(url)) return;
      seen.add(url);
      out.push(Object.assign({}, item, { url }));
    });
    return out;
  }

  function ensureAudioCtx() {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!synthCtx) synthCtx = new Ctor();
    if (synthCtx.state === 'suspended') synthCtx.resume().catch(() => {});
    return synthCtx;
  }

  function stopAmbientNoise() {
    if (noiseNodes) {
      if (noiseNodes.timer) clearInterval(noiseNodes.timer);
      try { noiseNodes.src.stop(); } catch {}
      try { noiseNodes.lfo?.stop(); } catch {}
      try { noiseNodes.gain.disconnect(); } catch {}
      noiseNodes = null;
    }
    activeNoiseId = null;
    syncBgmUI();
  }

  function toggleAmbientNoise(id) {
    if (activeNoiseId === id) {
      stopAmbientNoise();
      return;
    }
    stopAmbientNoise();
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const bufLen = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // 生成柔和粉红/布朗噪声缓冲
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      let sample = (b0 + b1 + b2 + white * 0.015) * 1.4;
      if (id === 'fire' && Math.random() < 0.00055) sample += (Math.random() * 2 - 1) * 0.58;
      if (id === 'cafe' && Math.random() < 0.00025) sample += (Math.random() * 2 - 1) * 0.25;
      if (id === 'nightrain' && Math.random() < 0.00035) sample += (Math.random() * 2 - 1) * 0.35;
      data[i] = Math.max(-1, Math.min(1, sample));
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    if (id === 'rain') { filter.type = 'bandpass'; filter.frequency.value = 1150; filter.Q.value = 0.55; }
    else if (id === 'nightrain') { filter.type = 'bandpass'; filter.frequency.value = 820; filter.Q.value = 0.45; }
    else if (id === 'cafe') { filter.type = 'lowpass'; filter.frequency.value = 620; }
    else if (id === 'ocean') { filter.type = 'lowpass'; filter.frequency.value = 460; }
    else if (id === 'wind' || id === 'chime') { filter.type = 'bandpass'; filter.frequency.value = 720; filter.Q.value = 1.2; }
    else if (id === 'train') { filter.type = 'lowpass'; filter.frequency.value = 260; }
    else { filter.type = 'lowpass'; filter.frequency.value = 340; }

    const gain = ctx.createGain();
    gain.gain.value = store.bgmNoiseVol * 0.35;

    let lfo = null;
    if (id === 'ocean' || id === 'wind' || id === 'chime') {
      lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = id === 'ocean' ? 0.14 : 0.22;
      lfoGain.gain.value = id === 'ocean' ? 240 : 280;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
    }

    // 特色周期氛围点缀（风铃叮咚 / 列车轨道 / 远方轻雷）
    let timer = null;
    if (id === 'chime') {
      const notes = [1046.5, 1174.66, 1318.5, 1567.98, 1760];
      timer = setInterval(() => {
        if (document.hidden || activeNoiseId !== 'chime' || !synthCtx) return;
        const now = synthCtx.currentTime;
        const f = notes[Math.floor(Math.random() * notes.length)];
        const o = synthCtx.createOscillator(), g = synthCtx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(store.bgmNoiseVol * 0.08, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
        o.connect(g); g.connect(synthCtx.destination);
        o.start(now); o.stop(now + 1.65);
      }, 2800);
    } else if (id === 'train') {
      let beat = 0;
      timer = setInterval(() => {
        if (document.hidden || activeNoiseId !== 'train' || !synthCtx) return;
        if (beat % 4 === 0 || beat % 4 === 1) {
          const now = synthCtx.currentTime;
          const o = synthCtx.createOscillator(), g = synthCtx.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(74, now);
          o.frequency.exponentialRampToValueAtTime(42, now + 0.08);
          g.gain.setValueAtTime(store.bgmNoiseVol * 0.14, now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
          o.connect(g); g.connect(synthCtx.destination);
          o.start(now); o.stop(now + 0.11);
        }
        beat += 1;
      }, 280);
    } else if (id === 'nightrain') {
      timer = setInterval(() => {
        if (document.hidden || activeNoiseId !== 'nightrain' || !synthCtx || Math.random() > 0.35) return;
        const now = synthCtx.currentTime;
        const o = synthCtx.createOscillator(), g = synthCtx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(58, now);
        o.frequency.exponentialRampToValueAtTime(34, now + 1.8);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(store.bgmNoiseVol * 0.12, now + 0.35);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 2.0);
        o.connect(g); g.connect(synthCtx.destination);
        o.start(now); o.stop(now + 2.1);
      }, 4500);
    }

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    noiseNodes = { src, filter, gain, lfo, timer };
    activeNoiseId = id;
    syncBgmUI();
    const np = NOISE_PRESETS.find(x => x.id === id);
    if (np) notifyToast(`${np.icon} 已开启白噪音「${np.name}」（可与亲唱歌曲同时叠加）`);
  }

  function stopBgm(byUser = false) {
    bgmPlaying = false;
    if (byUser) { store.bgmMutedByUser = true; saveStore(); }
    playVersion++;
    bgmAudio?.pause();
    syncBgmUI();
  }

  function syncBgmUI() {
    const vocalTracks = getVocalTracks();
    const biliTracks = getBiliTracks();
    const activeCur = vocalTracks[bgmTrackIdx] || {
      title: welcomePlaying ? (siteConfig.bgm?.welcomeTitle || '\\花生米/ 入站欢迎原声') : '星光留声机 · 亲唱直达',
      subtitle: '点下方亲唱新标签去 B 站听，或导入本机音频 / 听白噪音'
    };

    const pill = document.getElementById('vinylPill');
    const bigVinyl = document.getElementById('bgmVinylBig');
    const txt = document.getElementById('vinylTxt');
    const title = document.getElementById('bgmTrackTitle');
    const sub = document.getElementById('bgmTrackSub');
    const playBtn = document.getElementById('bgmPlayBtn');
    const loopBtn = document.getElementById('bgmLoopBtn');
    const volRange = document.getElementById('bgmVolRange');
    const volVal = document.getElementById('bgmVolVal');
    const nVolRange = document.getElementById('bgmNoiseVolRange');
    const nVolVal = document.getElementById('bgmNoiseVolVal');

    const anySound = bgmPlaying || welcomePlaying || Boolean(activeNoiseId);
    pill?.classList.toggle('is-playing', anySound);
    bigVinyl?.classList.toggle('is-playing', anySound);
    if (txt) {
      if (bgmPlaying) txt.textContent = activeCur.title;
      else if (welcomePlaying) txt.textContent = '📣 欢迎来练舞室';
      else if (activeNoiseId) {
        const np = NOISE_PRESETS.find(x => x.id === activeNoiseId);
        txt.textContent = np ? `${np.icon} ${np.name}` : '治愈白噪音';
      } else txt.textContent = '星光留声机';
      if (pill) {
        const label = txt.textContent.trim();
        pill.setAttribute('aria-label', label === '星光留声机' ? '打开星光留声机' : `${label}，打开星光留声机`);
      }
    }
    if (title) title.textContent = activeCur.title;
    if (sub) {
      const noiseSuffix = activeNoiseId ? (' · 叠加白噪音中 🌿') : '';
      sub.textContent = (activeCur.subtitle || '点击播放本机歌单或切换治愈白噪音') + noiseSuffix;
    }
    const hasLocalTracks = vocalTracks.length > 0;
    const localControls = document.getElementById('bgmLocalControls');
    const volRow = document.getElementById('bgmVolRow');
    const welcomeBtn = document.getElementById('bgmWelcomeBtn');
    if (localControls) localControls.hidden = !hasLocalTracks;
    if (volRow) volRow.hidden = !hasLocalTracks;
    if (welcomeBtn) {
      welcomeBtn.classList.toggle('is-main', !hasLocalTracks);
      welcomeBtn.textContent = welcomePlaying
        ? '🔊 正在播放…'
        : (hasLocalTracks ? '📣 欢迎词' : '📣 播放欢迎原声');
    }
    if (playBtn) playBtn.textContent = bgmPlaying ? '⏸ 暂停' : '▶ 播放';
    if (loopBtn) {
      loopBtn.textContent = store.bgmLoopOne ? '🔂 单曲' : '🔁 连播';
      loopBtn.classList.toggle('is-on', store.bgmLoopOne);
    }
    if (volRange) volRange.value = String(Math.round(store.bgmVol * 100));
    if (volVal) volVal.textContent = Math.round(store.bgmVol * 100) + '%';
    if (nVolRange) nVolRange.value = String(Math.round(store.bgmNoiseVol * 100));
    if (nVolVal) nVolVal.textContent = Math.round(store.bgmNoiseVol * 100) + '%';

    // Tab 切换视图
    document.querySelectorAll('[data-bgm-tab]').forEach(b => {
      const active = b.dataset.bgmTab === activeBgmTab;
      b.classList.toggle('is-on', active);
      b.setAttribute('aria-pressed', String(active));
    });
    const pB = document.getElementById('bgmPaneBili');
    const pV = document.getElementById('bgmPaneVocal');
    const pN = document.getElementById('bgmPaneNoise');
    if (pB) pB.hidden = activeBgmTab !== 'bili';
    if (pV) pV.hidden = activeBgmTab !== 'vocal';
    if (pN) pN.hidden = activeBgmTab !== 'noise';

    // 渲染亲唱 B 站直达歌单（新标签打开，当前页不跳转）
    const biliEl = document.getElementById('bgmBiliList');
    if (biliEl) {
      biliEl.textContent = '';
      biliTracks.forEach((tr, i) => {
        const a = document.createElement('a');
        a.className = 'bgm-track-item bgm-bili-item';
        a.href = tr.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        const left = document.createElement('span');
        const s1 = document.createElement('span');
        s1.textContent = `${i + 1}. ${tr.title}`;
        left.append(s1);
        if (tr.artist) {
          const sm = document.createElement('small');
          sm.textContent = tr.artist;
          left.append(sm);
        }
        const badge = document.createElement('span');
        badge.className = 'bgm-bili-badge';
        badge.textContent = '去 B 站听 ↗';
        a.append(left, badge);
        biliEl.append(a);
      });
    }

    // 渲染亲唱与管理员过审曲目列表
    const listEl = document.getElementById('bgmTrackList');
    if (listEl) {
      listEl.textContent = '';
      vocalTracks.forEach((tr, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'bgm-track-item' + (i === bgmTrackIdx ? ' is-on' : '');
        const left = document.createElement('span');
        const s1 = document.createElement('span'); s1.textContent = `${i + 1}. ${tr.title}`;
        left.append(s1);
        if (tr.artist) {
          const sm = document.createElement('small'); sm.textContent = tr.artist; left.append(sm);
        }
        const rightBox = document.createElement('span');
        rightBox.style.cssText = 'display:inline-flex;align-items:center;gap:6px';
        const s2 = document.createElement('span');
        s2.textContent = (i === bgmTrackIdx && bgmPlaying) ? '♪ 播放中' : '播放';
        rightBox.append(s2);
        b.append(left, rightBox);
        b.addEventListener('click', () => playBgmTrack(i));
        if (!tr.isLocalUpload) {
          listEl.append(b);
          return;
        }
        const row = document.createElement('div');
        row.className = 'bgm-local-row';
        const del = document.createElement('button');
        del.type = 'button';
        del.textContent = '移除';
        del.setAttribute('aria-label', '移除本机歌曲 ' + tr.title);
        del.addEventListener('click', async () => {
          del.disabled = true;
          try {
            await media.deleteAudio(tr.id);
            const currentId = getVocalTracks()[bgmTrackIdx]?.id;
            if (playingTrackId === tr.id) {
              stopBgm(true);
              bgmAudio = null;
              playingTrackId = null;
            }
            localUploadedTracks = localUploadedTracks.filter(x => x.id !== tr.id);
            bgmTrackIdx = Math.max(0, getVocalTracks().findIndex(x => x.id === currentId));
            syncBgmUI();
            notifyToast('已从本机移除「' + tr.title + '」');
          } catch {
            del.disabled = false;
            notifyToast('移除失败，请检查浏览器存储权限');
          }
        });
        row.append(b, del);
        listEl.append(row);
      });
    }

    // 渲染 8 款治愈白噪音按钮
    const nEl = document.getElementById('bgmNoiseGrid');
    if (nEl) {
      nEl.textContent = '';
      NOISE_PRESETS.forEach(np => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'bgm-noise-btn' + (activeNoiseId === np.id ? ' is-on' : '');
        const t = document.createElement('div'); t.textContent = `${np.icon} ${np.name}`;
        const d = document.createElement('span'); d.textContent = activeNoiseId === np.id ? '播放中 · 再点关闭' : np.desc;
        b.append(t, d);
        b.addEventListener('click', () => toggleAmbientNoise(np.id));
        nEl.append(b);
      });
    }
  }

  async function playBgmTrack(idx, isAutoAttempt = false, resume = false) {
    const tracks = getVocalTracks();
    if (!tracks.length) { notifyToast('暂无可播放歌曲，请导入本地音频'); return; }
    const next = ++playVersion;
    bgmTrackIdx = (idx + tracks.length) % tracks.length;
    const tr = tracks[bgmTrackIdx];
    store.bgmMutedByUser = false;
    saveStore();
    bgmPlaying = false;
    try {
      if (!resume || playingTrackId !== tr.id || !bgmAudio) {
        bgmAudio?.pause();
        bgmAudio = media.player(tr.audio);
        playingTrackId = tr.id;
      }
      bgmAudio.onended = () => {
        if (next === playVersion) playBgmTrack(bgmTrackIdx + (store.bgmLoopOne ? 0 : 1));
      };
      bgmAudio.volume = store.bgmVol;
      await bgmAudio.play();
      if (next !== playVersion) return;
      bgmPlaying = true;
    } catch (err) {
      if (next !== playVersion) return;
      if (err?.name === 'NotAllowedError' && isAutoAttempt) {
        armFirstGestureUnlock();
      } else {
        notifyToast('「' + tr.title + '」暂时无法播放，请检查音频格式或换一首');
      }
    }
    syncBgmUI();
  }

  let welcomePlaySeq = 0;

  function stopWelcomeVoice() {
    welcomePlaySeq++;
    if (welcomeAudio) {
      try { welcomeAudio.pause(); } catch {}
      welcomeAudio = null;
    }
    if (welcomePlaying) {
      welcomePlaying = false;
      syncBgmUI();
    }
  }

  function getWelcomeRepeat() {
    const n = Number(siteConfig.bgm?.welcomeRepeat);
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
  }

  function armWelcomeGesture() {
    if (welcomeGestureArmed || welcomePlayedOnce) return;
    welcomeGestureArmed = true;
    const onFirstGesture = (e) => {
      if (e?.target?.closest?.('#bgmWelcomeBtn')) return;
      if (coverQuiet || document.body.classList.contains('is-inner')) return;
      welcomeGestureArmed = false;
      ['click', 'keydown', 'touchend'].forEach(ev => window.removeEventListener(ev, onFirstGesture, true));
      if (!welcomePlayedOnce && !bgmPlaying && !activeNoiseId && !welcomeAudio) {
        playWelcomeVoice(true, getWelcomeRepeat());
      }
    };
    ['click', 'keydown', 'touchend'].forEach(ev => window.addEventListener(ev, onFirstGesture, { capture: true, passive: true }));
  }

  function tryAutoWelcome() {
    if (coverQuiet || welcomePlayedOnce || bgmPlaying || activeNoiseId || welcomeAudio) return;
    if (siteConfig.bgm?.welcomeAutoPlay === false) return;
    playWelcomeVoice(true, getWelcomeRepeat());
  }

  async function playWelcomeVoice(isAutoAttempt = false, repeatTimes = 1) {
    const src = siteConfig.bgm?.welcomeAudio || '/stars/huashengmi/assets/voice/huashengmi-call.mp3';
    if (!src) return;
    if (isAutoAttempt && (coverQuiet || welcomePlayedOnce || bgmPlaying || activeNoiseId || welcomeAudio)) return;
    stopWelcomeVoice();
    const seq = ++welcomePlaySeq;
    let remaining = Math.max(1, Math.floor(Number(repeatTimes) || 1));
    try {
      const player = (media && typeof media.player === 'function') ? media.player(src) : new Audio(src);
      welcomeAudio = player;
      player.volume = typeof siteConfig.bgm?.welcomeVolume === 'number' ? siteConfig.bgm.welcomeVolume : 0.15;
      player.onended = () => {
        if (seq !== welcomePlaySeq || welcomeAudio !== player) return;
        remaining -= 1;
        if (remaining > 0 && !bgmPlaying && !activeNoiseId) {
          try {
            player.currentTime = 0;
            const p = player.play();
            if (p && typeof p.catch === 'function') {
              p.catch(() => {
                if (seq !== welcomePlaySeq) return;
                if (welcomeAudio === player) welcomeAudio = null;
                welcomePlaying = false;
                syncBgmUI();
              });
            }
            return;
          } catch {}
        }
        welcomeAudio = null;
        welcomePlaying = false;
        syncBgmUI();
      };
      await player.play();
      if (seq !== welcomePlaySeq) {
        try { player.pause(); } catch {}
        return;
      }
      welcomePlayedOnce = true;
      welcomePlaying = true;
      syncBgmUI();
    } catch (err) {
      if (seq !== welcomePlaySeq) return;
      welcomeAudio = null;
      welcomePlaying = false;
      if (isAutoAttempt && err?.name === 'NotAllowedError') {
        armWelcomeGesture();
      } else if (!isAutoAttempt) {
        notifyToast('欢迎原声暂时无法播放：' + (err?.name || '未知错误'));
      }
      syncBgmUI();
    }
  }

  let gestureArmed = false;
  function armFirstGestureUnlock() {
    if (gestureArmed) return;
    gestureArmed = true;
    const unlock = () => {
      gestureArmed = false;
      ['pointerdown', 'keydown', 'touchend'].forEach(ev => window.removeEventListener(ev, unlock, true));
      if (!store.bgmMutedByUser && !bgmPlaying) {
        playBgmTrack(bgmTrackIdx, false);
      }
    };
    ['pointerdown', 'keydown', 'touchend'].forEach(ev => window.addEventListener(ev, unlock, { capture: true, passive: true }));
  }

  function setupBgmControls() {
    if (typeof siteConfig.bgm?.defaultVolume === 'number' && !store.bgmVolCustomV5) {
      store.bgmVol = siteConfig.bgm.defaultVolume;
    }

    document.querySelectorAll('[data-bgm-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeBgmTab = btn.dataset.bgmTab || 'vocal';
        syncBgmUI();
      });
    });

    document.getElementById('bgmWelcomeBtn')?.addEventListener('click', () => {
      playWelcomeVoice(false);
    });
    document.getElementById('bgmPlayBtn')?.addEventListener('click', () => {
      welcomePlayedOnce = true;
      stopWelcomeVoice();
      if (bgmPlaying) stopBgm(true);
      else playBgmTrack(bgmTrackIdx, false, true);
    });
    document.getElementById('bgmPrevBtn')?.addEventListener('click', () => playBgmTrack(bgmTrackIdx - 1, false));
    document.getElementById('bgmNextBtn')?.addEventListener('click', () => playBgmTrack(bgmTrackIdx + 1, false));
    document.getElementById('bgmLoopBtn')?.addEventListener('click', () => {
      store.bgmLoopOne = !store.bgmLoopOne;
      saveStore();
      syncBgmUI();
      notifyToast(store.bgmLoopOne ? '🔂 已切换为：单曲循环' : '🔁 已切换为：播完自动播放下一首');
    });
    document.getElementById('bgmVolRange')?.addEventListener('input', e => {
      store.bgmVol = Number(e.target.value) / 100;
      store.bgmVolCustomV5 = true;
      if (bgmAudio) bgmAudio.volume = store.bgmVol;
      saveStore();
      const val = document.getElementById('bgmVolVal');
      if (val) val.textContent = e.target.value + '%';
    });
    document.getElementById('bgmNoiseVolRange')?.addEventListener('input', e => {
      store.bgmNoiseVol = Number(e.target.value) / 100;
      if (noiseNodes && noiseNodes.gain) noiseNodes.gain.gain.value = store.bgmNoiseVol * 0.35;
      saveStore();
      const val = document.getElementById('bgmNoiseVolVal');
      if (val) val.textContent = e.target.value + '%';
    });

    // 本地音频上传加曲（IndexedDB 本机持久保存，立刻加入留声机歌单并支持随时播放/删除）
    let pendingBgmFile = null;
    const bgmFileInp = document.getElementById('bgmLocalAudioFile');
    const bgmFileTip = document.getElementById('bgmLocalFileTip');

    media.listAudio('bgm').then(recs => {
      if (!recs.length) return;
      recs.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      localUploadedTracks = recs.map(r => ({
        id: r.id,
        title: r.title,
        artist: `🎵 本地导入 · @${r.nick || '米崽'}`,
        subtitle: `由 @${r.nick || '米崽'} 本地导入（${r.fileName || '音频文件'}）`,
        audio: r.blob,
        isLocalUpload: true
      }));
      syncBgmUI();
    });

    document.getElementById('bgmSubmitToggle')?.addEventListener('click', () => {
      const form = document.getElementById('bgmSubmitForm');
      if (form) form.hidden = !form.hidden;
    });
    bgmFileInp?.addEventListener('change', e => {
      const f = e.target.files?.[0] || null;
      pendingBgmFile = f;
      const form = document.getElementById('bgmSubmitForm');
      const titleInp = form?.querySelector('input[name="title"]');
      if (f && titleInp && !titleInp.value.trim()) {
        titleInp.value = f.name.replace(/\.[^.]+$/, '').slice(0, 40);
      }
      if (bgmFileTip) {
        if (f) {
          const mb = (f.size / (1024 * 1024)).toFixed(2);
          bgmFileTip.textContent = `🎵 已选择本地音频：${f.name}（${mb} MB）`;
          bgmFileTip.hidden = false;
        } else {
          bgmFileTip.hidden = true;
        }
      }
    });
    document.getElementById('bgmSubmitForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      const form = e.currentTarget;
      const fd = new FormData(form);
      const songTitle = String(fd.get('title') || '').trim();
      const nick = String(fd.get('nick') || '').trim() || '米崽';
      if (!songTitle) { notifyToast('请填写歌名～'); return; }
      if (!pendingBgmFile) { notifyToast('请先点击「📂 选择本地音频」选取音频文件～'); return; }
      const btn = document.getElementById('bgmSubmitBtn');
      if (btn) btn.disabled = true;
      try {
        const rec = {
          id: 'local-bgm-' + Date.now(),
          kind: 'bgm',
          title: songTitle,
          nick,
          fileName: pendingBgmFile.name,
          blob: pendingBgmFile,
          createdAt: Date.now()
        };
        await media.saveAudio(rec);
        localUploadedTracks.push({
          id: rec.id,
          title: songTitle,
          artist: `🎵 本地导入 · @${nick}`,
          subtitle: `由 @${nick} 本地导入（${rec.fileName}）`,
          audio: rec.blob,
          isLocalUpload: true
        });
        pendingBgmFile = null;
        form.reset();
        if (bgmFileTip) bgmFileTip.hidden = true;
        form.hidden = true;
        syncBgmUI();
        notifyToast(`已将「${songTitle}」加入本机歌单 ♪`);
      } catch {
        notifyToast('本地音频保存失败，请检查浏览器存储权限或换一个小一点的音频文件～');
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    // B站亲唱链接投稿（提交即公开为切片，管理员在 /admin 点「设精选」后收入亲唱直达歌单）
    document.getElementById('bgmBiliSubmitToggle')?.addEventListener('click', () => {
      const form = document.getElementById('bgmBiliSubmitForm');
      if (form) form.hidden = !form.hidden;
    });
    document.getElementById('bgmBiliSubmitForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      const form = e.currentTarget;
      const btn = document.getElementById('bgmBiliSubmitBtn');
      if (btn?.disabled) return;
      const fd = new FormData(form);
      const songTitle = String(fd.get('title') || '').trim();
      const rawUrl = String(fd.get('url') || '').trim();
      const nick = String(fd.get('author_nick') || '').trim();
      const cleanUrl = safeBiliUrl(rawUrl);
      if (!songTitle) { notifyToast('请填写亲唱歌名～'); return; }
      if (!cleanUrl) {
        notifyToast('请填写有效的 B 站视频链接（bilibili.com 或 b23.tv）');
        return;
      }
      if (btn) { btn.disabled = true; btn.textContent = '提交中…'; }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetch('/api/cosmos/submit/clip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            star_slug: 'huashengmi',
            title: '[亲唱] ' + songTitle,
            url: cleanUrl,
            tags: 'bgm-link',
            author_nick: nick || '热心米崽'
          })
        });
        const j = await res.json().catch(() => ({}));
        if (res.status === 409) {
          throw new Error('该 B 站 BV 号已在站内切片库中（含同视频其他分 P）。如需归入亲唱直达或补充多 P，请联系站长在后台直接标记～');
        }
        if (!res.ok) throw new Error(j.error || '提交失败，请稍后重试');
        form.reset();
        form.hidden = true;
        notifyToast('🎤 已公开提交为切片！管理员精选后即可收入亲唱直达歌单～');
      } catch (err) {
        notifyToast(err?.name === 'AbortError' ? '提交超时，请刷新确认后再试' : (err.message || '提交失败，请稍后重试'));
      } finally {
        clearTimeout(timer);
        if (btn) { btn.disabled = false; btn.textContent = '📨 公开提交'; }
      }
    });

    syncBgmUI();
    if (!coverQuiet && !document.body.classList.contains('is-inner')) {
      tryAutoWelcome();
    }
    if (siteConfig.bgm?.autoPlay && !store.bgmMutedByUser && getVocalTracks().length) {
      playBgmTrack(0, true);
    }
  }

  // ---------- 迪斯科球派对 / Logo 秘密纸条 / 点击微粒 ----------
  let partyTimer = null;
  function triggerDiscoParty() {
    const hero = document.getElementById('heroStage');
    const party = document.getElementById('discoParty');
    if (!hero || !party) return;
    if (hero.classList.contains('is-party')) {
      hero.classList.remove('is-party'); party.textContent = ''; clearTimeout(partyTimer); return;
    }
    hero.classList.add('is-party');
    party.textContent = '';
    if (!reduced.matches) {
      const icons = ['🎵', '🎶', '✨', '🌼', '🐾', '💛', '★'];
      for (let i = 0; i < 18; i++) {
        const el = document.createElement('span');
        el.className = 'disco-note';
        el.textContent = icons[i % icons.length];
        el.style.left = (6 + Math.random() * 88).toFixed(1) + '%';
        el.style.animationDelay = (Math.random() * 1.8).toFixed(2) + 's';
        el.style.setProperty('--dur', (2.6 + Math.random() * 1.8).toFixed(2) + 's');
        party.append(el);
      }
    }
    earnBadge('stage'); addXp(8);
    if (!store.mini) { setPose('dance', 6000); spawnFx(['🪩', '🎵', '✨']); say('迪斯科球点亮啦！米崽们一起在练舞室蹦起来 🪩🎵', 5200); }
    clearTimeout(partyTimer);
    partyTimer = setTimeout(() => { hero.classList.remove('is-party'); party.textContent = ''; }, 6200);
  }

  function renderSecretNote() {
    const note = siteConfig.secretNote;
    const body = document.getElementById('secretBody');
    if (!body) return;
    if (note?.title) document.getElementById('secretTitle').textContent = note.title;
    if (note?.sign) document.getElementById('secretSign').textContent = note.sign;
    body.textContent = '';
    (note?.paragraphs || ['被你三连点找到啦！🐾']).forEach(p => {
      const el = document.createElement('p'); el.textContent = p; body.append(el);
    });
  }

  function setupLogoSecret() {
    const logo = document.getElementById('brandLogo');
    if (!logo || !secretDialog) return;
    let clicks = 0, timer = null;
    logo.addEventListener('click', () => {
      clicks += 1; clearTimeout(timer); timer = setTimeout(() => { clicks = 0; }, 1200);
      if (clicks >= 3) { clicks = 0; renderSecretNote(); if (!secretDialog.open) secretDialog.showModal(); }
    });
  }

  function setupClickSparks() {
    let lastAt = 0;
    document.addEventListener('click', e => {
      if (reduced.matches || e.target.closest('input, textarea, select, dialog')) return;
      const now = Date.now();
      if (now - lastAt < 180) return;
      lastAt = now;
      const spark = document.createElement('span');
      spark.className = 'hm-spark';
      spark.textContent = pick(['🌼', '🐾', '♪', '🍿', '✨']);
      spark.style.setProperty('--x', (e.clientX - 8) + 'px');
      spark.style.setProperty('--y', (e.clientY - 10) + 'px');
      spark.style.setProperty('--dx', (Math.random() * 34 - 17).toFixed(0) + 'px');
      spark.style.setProperty('--rot', (Math.random() * 40 - 20).toFixed(0) + 'deg');
      document.body.append(spark);
      setTimeout(() => spark.remove(), 900);
    });
  }

  function init(opts = {}) {
    if (opts.toast) notifyToast = opts.toast;
    if (opts.config) siteConfig = opts.config;

    setForm(store.form, false);
    setDockOpen(false);
    setMini(store.mini);
    if (document.body.classList.contains('cover-open')) {
      coverQuiet = true;
      if (petEl) petEl.classList.add('is-cover-hidden');
    }
    syncWalkUI();
    updateDexBar();
    renderSecretNote();
    setupBgmControls();
    setupPetInteractions();
    setupLogoSecret();
    setupClickSparks();
    ensurePetLoop();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) ensurePetLoop();
    });

    // 点击桌宠之外的空白区域自动收起下方选择框，让页面更清爽
    document.addEventListener('pointerdown', e => {
      if (dockOpen && !e.target.closest('#peanutPet')) { setDockOpen(false); ensurePetLoop(); }
    });
    if ('ResizeObserver' in window) {
      new ResizeObserver(() => requestAnimationFrame(() => applyPetPos(petX, petY))).observe(petEl);
    }
    window.addEventListener('resize', () => {
      if (!store.mini) applyPetPos(petX, petY);
    });

    // 好奇小眼神：鼠标靠近空闲桌宠时，桌宠会轻轻转向看着你的光标
    document.addEventListener('pointermove', e => {
      if (store.mini || isManualDrag || isEating || isSleeping || store.danceMode || !petEl || petEl.dataset.pose !== 'idle') return;
      const r = petEl.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      if (Math.hypot(e.clientX - cx, e.clientY - cy) < 260) {
        petEl.classList.toggle('is-flip', e.clientX < cx);
      }
    }, { passive: true });

    petDanceBtn?.addEventListener('click', () => {
      if (store.mini) setMini(false);
      store.danceMode = !store.danceMode;
      saveStore();
      applyDanceStage(store.danceMode);
    });
    petSpeedBtn?.addEventListener('click', cycleDanceSpeed);
    document.querySelectorAll('[data-dance-speed]').forEach(btn => {
      btn.addEventListener('click', () => {
        store.danceSpeed = Number(btn.dataset.danceSpeed) || 1;
        store.danceMode = true;
        saveStore();
        applyDanceStage(true);
      });
    });
    function toggleFreeWalk() {
      if (store.mini) setMini(false);
      const currentlyWalking = Boolean(store.walk && !store.danceMode && !isSleeping);
      if (currentlyWalking) {
        store.walk = false;
        saveStore();
        petTargetX = petX;
        petTargetY = petY;
        if (petEl && petEl.dataset.pose === 'walk') petEl.dataset.pose = 'idle';
        syncWalkUI();
        say('好呀～停止散步，乖乖原地站好陪你 🥜', 3000);
        return;
      }
      if (isSleeping) { clearDeskSleepVisual(); isSleeping = false; }
      store.danceMode = false;
      anchored = false;
      store.walk = true;
      saveStore();
      applyDanceStage(false);
      setDockOpen(false);
      pickFreeRoamTarget();
      nextPatrolAt = Date.now() + 3600;
      syncWalkUI();
      ensurePetLoop();
      say('开启全屏自由散步！再点我选「⏹ 停止散步」就能让我停下来～', 3600);
    }
    document.getElementById('dexStopDanceBtn')?.addEventListener('click', toggleFreeWalk);
    petWalkBtn?.addEventListener('click', toggleFreeWalk);
    function toggleDeskSleep() {
      if (store.mini) setMini(false);
      if (isSleeping) wakeFromSleep(false);
      else enterDeskSleep();
    }
    document.getElementById('dexSleepBtn')?.addEventListener('click', toggleDeskSleep);
    petSleepBtn?.addEventListener('click', toggleDeskSleep);

    document.getElementById('petFeedBtn')?.addEventListener('click', () => {
      if (petSnackTray) petSnackTray.hidden = !petSnackTray.hidden;
    });
    petSnackTray?.querySelectorAll('[data-eat-snack]').forEach(btn => {
      btn.addEventListener('click', () => eatSnack(btn.dataset.eatSnack));
    });
    petCrave?.addEventListener('click', () => { if (cravingId) eatSnack(cravingId); });
    document.getElementById('petWipeBtn')?.addEventListener('click', wipePet);
    petOracleBtn?.addEventListener('click', rollOracle);
    petCheerBtn?.addEventListener('click', triggerCheer);
    document.getElementById('petDexBtn')?.addEventListener('click', openDex);
    document.getElementById('petMiniBtn')?.addEventListener('click', () => setMini(true));
    petMiniFab?.addEventListener('click', () => { setMini(false); say('毛绒花生米回来啦！快点「🍽️ 吃东西」喂我吃爆米花 🍿'); });
    document.getElementById('discoBtn')?.addEventListener('click', triggerDiscoParty);

    document.addEventListener('click', e => {
      if (e.target.closest('[data-open-dex]')) { openDex(); return; }
      if (e.target.closest('[data-open-dance-pet]')) {
        if (store.mini) setMini(false);
        store.danceMode = true;
        saveStore();
        applyDanceStage(true);
        openDex();
      }
    });

    [dexDialog, secretDialog].forEach(dlg => {
      if (!dlg) return;
      dlg.addEventListener('click', e => {
        if (e.target !== dlg) return;
        const r = dlg.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
      });
    });

    profile?.onChange?.((snap, reason) => {
      if (reason === 'identity' || reason === 'import') {
        hydrateStore();
        updateDexBar();
        setMini(store.mini, false);
        setForm(store.form, false);
        if (dexDialog && dexDialog.open) renderDex();
      }
    });

    setInterval(() => {
      if (document.hidden || store.mini || store.danceMode || coverQuiet || readingQuiet) return;
      store.hunger = Math.max(20, store.hunger - 2);
      saveStore();
      if (!cravingId && !isDrooling && Math.random() < 0.4) setCraving(pick(Object.keys(SNACKS)));
    }, 65000);
  }

  return {
    init,
    addXp,
    earnBadge,
    unlock3500,
    say,
    updateDexBar,
    getLevel: () => currentLevel().cur.lv,
    syncApprovedTracks(list) {
      if (!Array.isArray(list)) return;
      const currentId = getVocalTracks()[bgmTrackIdx]?.id;
      approvedExtraTracks = list.map(c => ({
        id: 'approved-' + c.id,
        title: String(c.title || '过审曲目').replace(/^\[曲目投稿\]\s*/, '').replace(/^\[曲目\]\s*/, '').trim(),
        artist: `✓ 管理员审核通过 · @${c.author_nick || '水友点歌'}`,
        subtitle: `由 @${c.author_nick || '管理员'} 分享 · 管理员已审核上线`,
        audio: c.url
      }));
      const idx = getVocalTracks().findIndex(tr => tr.id === currentId);
      if (idx < 0 && playingTrackId === currentId && bgmAudio) stopBgm();
      bgmTrackIdx = Math.max(0, idx);
      syncBgmUI();
    },
    syncApprovedBiliTracks(list) {
      if (!Array.isArray(list)) return;
      const seen = new Set();
      approvedBiliTracks = [];
      list.forEach(c => {
        if (!c || (c.featured != null && Number(c.featured) !== 1)) return;
        const url = safeBiliUrl(c.url);
        if (!url || seen.has(url)) return;
        seen.add(url);
        approvedBiliTracks.push({
          id: 'bili-ap-' + c.id,
          title: String(c.title || '水友补充亲唱').replace(/^\[亲唱(?:投稿)?\]\s*/, '').trim(),
          artist: `✓ 管理员精选 · @${c.author_nick || '水友分享'}${Number(c.member_verified) === 1 ? ' ✓ 认证' : ''}`,
          url
        });
      });
      syncBgmUI();
    },
    setCoverQuiet(flag, isHome = !document.body.classList.contains('is-inner')) {
      const next = Boolean(flag);
      const wasQuiet = coverQuiet;
      coverQuiet = next;
      if (petEl) petEl.classList.toggle('is-cover-hidden', coverQuiet);
      if (coverQuiet) {
        stopPetLoop();
        if (petBubble) petBubble.hidden = true;
        if (petCrave) petCrave.hidden = true;
        if (petSnackTray) petSnackTray.hidden = true;
        setDockOpen(false);
      } else {
        if (wasQuiet && !store.mini && !readingQuiet) {
          applyPetPos(petX, petY);
          ensurePetLoop();
        }
        if (isHome) tryAutoWelcome();
      }
    },
    setReadingQuiet(flag) {
      readingQuiet = Boolean(flag);
      if (petEl) petEl.classList.toggle('is-reading-hidden', readingQuiet);
      if (readingQuiet) {
        stopPetLoop();
        if (petBubble) petBubble.hidden = true;
        if (petCrave) petCrave.hidden = true;
        if (petSnackTray) petSnackTray.hidden = true;
        setDockOpen(false);
      } else if (!coverQuiet && !store.mini) {
        applyPetPos(petX, petY);
        ensurePetLoop();
      }
    },
    onSceneChange(hasDisco) {
      const hotspot = document.getElementById('discoBtn');
      if (hotspot) hotspot.hidden = !hasDisco;
    },
    onRouteChange(routeName) {
      if (routeName === 'home' && !coverQuiet) {
        tryAutoWelcome();
      }
    },
    setLiveStatus(isOnline) {
      // 直播状态已由顶栏与首屏状态条展示，不再跨页弹出遮挡内容的气泡
      if (isOnline && !liveAnnounced) {
        liveAnnounced = true;
      }
    },
    updateConfig(nextCfg) {
      if (nextCfg && typeof nextCfg === 'object') siteConfig = nextCfg;
      renderSecretNote();
      syncBgmUI();
      applyDanceStage(false);
    }
  };
})();
