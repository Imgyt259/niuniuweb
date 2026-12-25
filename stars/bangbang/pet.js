// 桌宠：四个造型、十二个动作，加一个藏起来的皇帝邦。
// 会说的话、对话选项和语音都在 voice-lines.json 里；补录后放进同名文件、把 recorded 改成 true 就会出声。
window.BangbangPet = (() => {
  // ================= 配置：改这里就行 =================
  // 节日按访客本地日期算，from/to 是「月-日」，两头都算，可以跨年
  const FESTIVALS = [
    {from: '12-24', to: '12-26', hat: 'santa', lines: ['圣诞快乐！礼物是我', '叮叮当，帽子好看吗？']},
    {from: '12-31', to: '01-01', hat: 'party', lines: ['新年快乐！今年也一起玩', '新的一年，第一个遇见你']}
  ];
  const SETTLE = 720;                   // 连点停下多久才结算次数
  const RUSH = 30;                      // 一口气点超过这么多下就跑掉
  const GUEST = 15000;                  // 皇帝邦客串多久
  const QUIET = 20000;                  // 两句自动台词至少隔这么久
  const AGAIN = {page: 30 * 60e3, live: 3 * 3600e3, late: 6 * 3600e3, fest: 12 * 3600e3}; // 同一句多久后才再说
  const SIZES = {s: 1, l: 1.25, xl: 1.5}; // 大小三档
  const CAP = 1.3;                      // 很窄的手机和小窗口最多放到这么大
  const ASIDE = 8000;                   // 对话选项多久没人理就收起
  const pageLines = {
    archive: '三分钟认识我，从翻卡片开始', memes: '看不懂弹幕？这里有答案', clips: '先说好，笑出声不怪我',
    gallery: '拖我到照片上试试？', wall: '写一张嘛，就一张', submit: '好东西快交出来！'
  };
  const photoLines = [t => `「${t}」，这张我也喜欢！`, t => `「${t}」，可以当壁纸`, t => `「${t}」？再看一眼`];
  // ===================================================

  const $ = s => document.querySelector(s);
  const pet = $('#companion'), actor = pet.querySelector('.pet-actor'), art = actor.firstElementChild;
  const talk = pet.querySelector('.pet-chat');
  const quick = pet.querySelector('.pet-quick'), [quickVoice, quickSize] = quick.children;
  const menu = pet.querySelector('.pet-menu'), fold = pet.querySelector('.pet-fold'), bubble = pet.querySelector('.pet-line');
  const panel = $('#petPanel');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const docked = matchMedia('(max-width:860px)');
  const names = {A: '海岛邦', B: '御姐邦', C: '熊猫邦', D: '邦邦两拳', E: '皇帝邦'};
  const scenes = dayCycle.pets;
  // 前六个在 pet-X，后六个在 pet-X-2；英文名对应 voice-lines.json 里的 pose
  const poses = ['待机', '开心', '生气', '害羞', '睡觉', '拎起', '挥手', '比心', '嗦面', '化妆', '打游戏', '哭哭'];
  const acts = ['idle', 'happy', 'angry', 'shy', 'sleep', 'lifted', 'wave', 'heart', 'slurp', 'makeup', 'game', 'cry'];
  // 帽子戴在哪：每个动作的头顶 [横, 竖, 歪几度]，按 320×320 一格量的
  const heads = {
    A: [[169, 18, 5], [157, 18, 9], [147, 18, 0], [163, 20, 0], [134, 62, -10], [155, 40, 2],
      [165, 44, 0], [160, 44, 0], [168, 47, 0], [160, 28, 2], [135, 32, -10], [162, 32, 0]],
    B: [[168, 16, 3], [152, 16, 7], [155, 16, 0], [163, 18, -4], [148, 99, 6], [150, 52, 2],
      [162, 28, 0], [160, 28, 0], [165, 28, 2], [160, 24, 0], [152, 27, -6], [160, 26, 0]],
    C: [[180, 22, 3], [171, 24, 8], [145, 28, 0], [172, 24, 2], [125, 70, -15], [145, 24, 0],
      [178, 30, 5], [160, 32, 0], [165, 31, 0], [168, 37, 3], [145, 50, -6], [160, 38, 0]],
    D: [[164, 28, 0], [160, 26, 2], [160, 28, 0], [155, 32, -5], [144, 66, -10], [158, 38, 3],
      [175, 34, 3], [154, 34, -2], [172, 34, 4], [158, 32, 0], [140, 46, -8], [155, 36, 0]]
  };
  const hats = {
    santa: '<svg viewBox="0 0 100 76"><path class="h-red" d="M14 62C18 28 40 6 66 8c14 1 22 11 25 25-9-8-14-6-16-2 6 10 10 20 11 31z"/><rect class="h-trim" x="7" y="56" width="86" height="18" rx="9"/><circle class="h-trim" cx="91" cy="36" r="9"/></svg>',
    party: '<svg viewBox="0 0 100 76"><path class="h-gold" d="M50 8l30 62q-30 8-60 0z"/><path class="h-red" d="M41 27l17-3 7 14-31 5zM28 54l43-7 6 14-55 4z"/><circle class="h-trim" cx="50" cy="9" r="8"/></svg>'
  };
  // 手机、菜单和图鉴里都显示得小，用小图就够清楚
  const second = (url, pose) => pose > 5 ? url.replace(/(pet-.)/, '$1-2') : url;
  // 放大以后小图不够清楚，换成大图
  const source = (who, pose = 0) => {
    const url = second(dayCycle.petSource(who), pose);
    return scale > 1 ? url.replace('-480', '') : url;
  };
  const thumb = (who, pose = 0) => `url('${second(dayCycle.petSource(who, true), pose)}')`;
  const spot = pose => `${(pose % 3) * 50}% ${Math.floor(pose % 6 / 3) * 100}%`;

  // ---- 存档：只在这台设备上 ----
  const KEY = dayCycle.petKey;
  const store = {mode: 'auto', mini: true, unlocked: false, seen: [], full: false, said: {}, size: 's', sound: false, day: ''};
  try {
    const old = dayCycle.petState;
    store.unlocked = old.unlocked === true;
    if (Object.hasOwn(names, old.mode) && (old.mode !== 'E' || store.unlocked)) store.mode = old.mode;
    // 每次打开封面先显示缩略头像，保留桌宠选择和解锁记录。
    if (Array.isArray(old.seen)) store.seen = [...new Set(old.seen)].filter(x => /^[A-D](\d|1[01])$/.test(x));
    store.full = store.seen.length === 48;
    if (Object.hasOwn(SIZES, old.size)) store.size = old.size;
    store.sound = old.sound === true;
    if (typeof old.day === 'string') store.day = old.day;
    if (old.said && typeof old.said === 'object') store.said = old.said;
  } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };

  const festival = (() => {
    const now = new Date(), day = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return FESTIVALS.find(f => f.from <= f.to ? day >= f.from && day <= f.to : day >= f.from || day <= f.to);
  })();
  const hat = document.createElement('i');
  hat.className = 'pet-hat';
  if (festival) { hat.innerHTML = hats[festival.hat]; art.append(hat); }

  // ================= 台词：全部来自 voice-lines.json =================
  const script = (() => {
    const base = '/stars/bangbang/';
    const byId = new Map();
    let data, last, failed = false;
    const find = x => x.ref ? byId.get(x.ref) : x;
    // 不连着说同一句
    const key = x => x?.line || x?.ref || x?.id;
    // 还没录音的台词不显示也不抽；补上音频、改成 true 就会自己回来
    const ready = (pool = []) => pool.filter(x => byId.has(key(x)));
    function pick(all) {
      const pool = ready(all);
      const fresh = pool.filter(x => key(x) !== last), from = fresh.length ? fresh : pool;
      const one = from[Math.floor(Math.random() * from.length)];
      last = key(one) || last;
      return one;
    }
    async function load() {
      try {
        const answer = await fetch(base + 'voice-lines.json');
        if (!answer.ok) { failed = true; return; }
        const json = await answer.json();
        for (const group of [json.scenes, json.forms, json.events]) for (const part of Object.values(group))
          for (const line of part.lines || []) if (line.id && line.recorded) byId.set(line.id, line);
        data = json;
        voice.setup(base + json.basePath, json.cooldownMs);
      } catch { failed = true; }
    }
    const scene = name => pick(data?.scenes[name]?.lines);
    function options(who) {
      if (!data) return [];
      const {extraOptions = [], addReplies = {}} = data.chat.formOverrides[who] || {};
      return [...extraOptions, ...data.chat.options].map(o => ({
        ...o, replies: ready([...(o.replies || (isLive ? o.whenLive : o.whenOff) || []), ...(addReplies[o.id] || [])])
      })).filter(o => o.replies.length);
    }
    return {
      load, scene, options,
      line: id => byId.get(id),
      get ready() { return !!data; },
      get failed() { return failed; },
      event(key) {
        const item = data?.events[key], line = item && find(pick(item.lines));
        return {line, pose: Math.max(1, acts.indexOf(item?.pose))};
      },
      // 形态专属的优先，偶尔说通用的
      tap(who) {
        const own = data?.forms[who]?.lines;
        return (Math.random() < .67 && pick(own)) || scene('tap');
      },
      reply(option) {
        const one = pick(option.replies);
        return {line: byId.get(one.line), pose: acts.indexOf(one.pose)};
      },
      // 菜单里直接选动作：有专门的场景就用，没有就借对话里配这个动作的那几句
      forPose(pose, who) {
        const key = acts[pose];
        if (data?.scenes[key]) return scene(key);
        const pool = options(who).flatMap(o => o.replies).filter(r => r.pose === key);
        return byId.get(pick(pool)?.line);
      }
    };
  })();

  // ================= 语音：默认静音 =================
  // 用 AudioContext 解码，不依赖服务器给的文件类型；没解锁或下载失败就只留气泡
  const voice = (() => {
    const files = new Map();
    let base = '', gap = 1500, context, source, turn = 0, began = -Infinity;
    const duck = on => document.dispatchEvent(new CustomEvent('bangbang:voice', {detail: on}));
    function wake() {
      if (!store.sound) return;
      try {
        context ||= new AudioContext();
        if (context.state !== 'running') context.resume().catch(() => {});
      } catch {}
    }
    function stop() {
      turn++;
      if (!source) return;
      source.onended = null;
      source.stop();
      source = null;
      duck(false);
    }
    function load(name) {
      if (!files.has(name)) files.set(name, fetch(base + encodeURIComponent(name))
        .then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status))
        .then(bytes => new Promise((done, fail) => context.decodeAudioData(bytes, done, fail)))
        .catch(() => { files.delete(name); return null; }));
      return files.get(name);
    }
    async function say(line) {
      stop();
      if (!store.sound || document.hidden) return;
      wake();
      if (!context) return;
      const mine = turn;
      const sound = await load(line.audio);
      const left = began + gap - performance.now();
      if (left > 0) await new Promise(r => setTimeout(r, left));
      if (mine !== turn || !sound || context.state !== 'running') return;
      began = performance.now();
      source = context.createBufferSource();
      source.buffer = sound;
      source.connect(context.destination);
      source.onended = () => { source = null; duck(false); };
      duck(true);
      source.start();
      // 话比气泡长，气泡就多留一会儿
      if (timer && now.pose !== 4 && !drag && bubble.textContent === line.text) rest(Math.max(3300, sound.duration * 1000 + 700));
    }
    // 上次开过声音的人，这次第一下点击时就准备好
    for (const type of ['pointerup', 'click', 'keydown']) document.addEventListener(type, wake, {capture: true, passive: true});
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
    return {say, stop, wake, setup(path, ms) { base = path; if (ms >= 0) gap = Math.max(1500, ms); }};
  })();

  const NAP = 5600;                     // 对话里选了睡觉，眯一会儿就醒

  // ================= 显示 =================
  let timer, drag, guest = null, guestTimer, running = false, scale = 1;
  const night = () => document.documentElement.dataset.scene === 'night';
  const selected = () => guest || (store.mode === 'auto' ? scenes[document.documentElement.dataset.theme] : store.mode);
  let now = {who: '', pose: 0};
  // 当前形态只显示目标分辨率，解码完成前保留上一帧。
  let currentSrc, previous, fading;
  const sheets = new Map();
  function prepare(src, priority = 'auto') {
    if (!sheets.has(src)) {
      const image = src === dayCycle.firstPet.getAttribute('src') ? dayCycle.firstPet : new Image();
      if (!image.src) {
        image.fetchPriority = priority;
        image.src = src;
      }
      const ready = image.decode().then(() => image, () => {
        sheets.delete(src);
        return null;
      });
      sheets.set(src, {ready, image});
    }
    const sheet = sheets.get(src);
    if (priority === 'high') sheet.image.fetchPriority = 'high';
    return sheet.ready;
  }
  async function display(who, pose) {
    const request = now;
    const src = source(who, pose);
    if (currentSrc !== src) {
      const image = await prepare(src, 'high');
      if (request !== now || store.mini || !image) return;
    } else if (pet.dataset.pose === String(pose)) return;
    previous?.remove();
    fading?.cancel();
    if (pet.dataset.role && !reduced.matches && !drag) {
      const old = art.cloneNode(true);
      previous = old;
      old.style.animation = 'none';
      old.setAttribute('aria-hidden', 'true');
      actor.insertBefore(old, art);
      const timing = {duration: pet.dataset.role === who ? 95 : 180, easing:'ease-in-out'};
      old.animate([{opacity:1},{opacity:0}], timing).onfinish = () => old.remove();
      fading = art.animate([{opacity:0},{opacity:1}], timing);
    }
    pet.dataset.pose = pose;
    pet.dataset.role = who;
    currentSrc = src;
    art.style.backgroundImage = 'url("' + src + '")';
    art.style.backgroundPosition = spot(pose);
    art.style.setProperty('--grow', grow(who, pose));
    art.classList.toggle('is-bust', who === 'A' && pose > 5);
    const [x, y, tilt] = heads[who]?.[pose] || [];
    hat.hidden = !x;
    if (x) hat.style.cssText = `left:${x / 3.2}%;top:${y / 3.2}%;rotate:${tilt}deg;width:${who === 'A' && pose > 5 ? 32 : {A: 20, B: 17}[who] || 25}%`;
  }
  // 御姐邦又高又瘦，站着的时候放大一点，看起来才和别人差不多
  const grow = (who, pose) => who === 'B' && pose !== 4 ? 1.14 : 1;
  function warmChoices() {
    if (navigator.connection?.saveData) return;
    prepare(source(selected(), 6), 'low');
    for (const key of store.unlocked ? 'ABCDE' : 'ABCD') prepare(source(key), 'low');
  }
  function warmHolidayPet() {
    if (!store.mini && store.mode === 'auto') prepare(source(scenes.christmas), 'high');
  }
  const holiday = document.querySelector('[data-choice=christmas]');
  for (const type of ['pointerenter','pointerdown','focus']) holiday.addEventListener(type, warmHolidayPet);
  menu.addEventListener('pointerenter', warmChoices, {once:true});
  // 展开以后趁空把新动作那张图备好，点选项时不用等
  const idle = run => window.requestIdleCallback ? requestIdleCallback(run) : setTimeout(run, 600);
  const warmNext = () => { if (!navigator.connection?.saveData) idle(() => prepare(source(selected(), 6), 'low')); };
  const loadScript = () => script.load().then(() => { if (isLive) chat(); });
  if (document.readyState === 'complete') loadScript(); else addEventListener('load', loadScript, {once: true});
  addEventListener('load', () => {
    if (!store.mini && !document.hidden && !/2g/.test(navigator.connection?.effectiveType)) {
      idle(warmChoices);
    }
  }, {once:true});

  // line 是 voice-lines.json 里的一句，say 是没有配音的提示；都不传就按动作抽一句。
  // hold 是台词停留多久；href 让气泡可以点；peek 让收起的头像也探出来说一句
  function show(pose = 0, {who = selected(), line, say, hold = 3300, href, peek = false} = {}) {
    clearTimeout(timer);
    if (pose || say) closeTalk();
    peek &&= store.mini;
    pet.classList.toggle('peek', peek);
    if (!store.mini && pose && !line && !say) line = script.forPose(pose, who);
    if (line) say = line.text;
    now = {who, pose};
    pet.classList.toggle('mini', store.mini);
    if (!store.mini) display(who, pose);
    menu.setAttribute('aria-label', store.mini ? '展开桌宠' : `${names[who]}，切换桌宠与动作`);
    menu.firstElementChild.textContent = names[who];
    menu.style.backgroundImage = store.mini ? thumb(who, peek ? pose : 0) : '';
    // 头像平时只露脸，打招呼时拉远一点，看得到手
    menu.style.backgroundSize = peek ? '360% 240%' : '';
    menu.style.backgroundPosition = peek ? `${((pose % 3) * 1.2 + .1) / .026}% ${(Math.floor(pose % 6 / 3) * 1.2 + .02) / .014}%` : '';
    pet.style.setProperty('--lift', (store.mini ? 0 : Math.max(actor.offsetHeight * (grow(who, pose) - 1), -quick.offsetTop)) + 'px');
    actor.setAttribute('aria-label', `${names[who]} · ${poses[pose]}，点击互动或拖动`);
    bubble.textContent = say || '';
    if (href) { bubble.href = href; bubble.target = '_blank'; bubble.rel = 'noopener noreferrer'; }
    else bubble.removeAttribute('href');
    fitBubble();
    if (line) voice.say(line);
    else if (pose || say) voice.stop();
    if (store.mini) { if (peek) timer = setTimeout(show, hold); return; }
    meet(who, pose);
    if (drag || (pose === 4 && hold !== NAP)) return;
    rest(pose || say ? hold : 0);
  }
  // 说完回到待机；待机一分钟没人理就睡觉
  function rest(hold) {
    clearTimeout(timer);
    timer = setTimeout(() => hold ? show() : show(4, {who: store.mode === 'auto' && !guest ? 'C' : selected()}), hold || 60000);
  }
  const hushed = () => store.mini && !pet.classList.contains('peek');
  function fitBubble() {
    bubble.style.bottom = bubble.style.width = '';
    bubble.classList.remove('is-snug');
    if (!bubble.textContent || hushed()) return;
    const half = bubble.offsetWidth / 2 + 6;
    bubble.style.left = Math.max(half - pet.offsetLeft, Math.min(pet.offsetWidth / 2, innerWidth - half - pet.offsetLeft)) + 'px';
    dodge();
  }

  // 手机首屏：气泡往上找一块空地，不压缩略图、按钮和底栏；放不下一行就折成两三行
  const first = $('#home'), tabs = $('nav');
  const KEEP = '.timeline button,.credits a,.credits button';
  const EASE = '.masthead,.cover-copy p,.live-text,#return-flight,.site-links';
  const overlap = (a, b, gap = 0) => a.left < b.right + gap && a.right > b.left - gap && a.top < b.bottom + gap && a.bottom > b.top - gap;
  const boxes = query => [...first.querySelectorAll(query)].map(el => el.getBoundingClientRect())
    .filter(r => r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth);
  const guarded = () => !first.hidden && !hushed() && !drag && bubble.textContent;
  function dodge() {
    if (!guarded()) return;
    const keep = [...boxes(KEEP), tabs.getBoundingClientRect()], all = [...keep, ...boxes(EASE)];
    const lift = parseFloat(pet.style.getPropertyValue('--lift')) || 0;
    const top = pet.offsetTop - lift, middle = pet.offsetLeft + pet.offsetWidth / 2;
    // 人脸都在照片上半截，气泡只能落在它下面（靠右，碰不到下巴）
    const roof = docked.matches ? Math.max(64, innerWidth * .64 - scrollY) : 64;
    if (!keep.some(r => overlap(bubble.getBoundingClientRect(), r, 2))) return;
    let best;
    bubble.classList.add('is-snug');
    const natural = bubble.offsetWidth;
    for (const width of [natural, 150, 128, 112, 96, 90, 80]) {
      if (width > natural) continue;
      bubble.style.width = width === natural ? '' : width + 'px';
      const height = bubble.offsetHeight, center = Math.max(width / 2 + 5, Math.min(middle, innerWidth - width / 2 - 5));
      for (let up = 4; top - up - height > roof; up += 4) {
        const box = {left: center - width / 2, right: center + width / 2, top: top - up - height, bottom: top - up};
        if (keep.some(r => overlap(box, r, 3))) continue;
        // 宁可高一点，也别盖住名字和简介；越靠近桌宠、行数越少越好
        const cost = up + height + (all.some(r => overlap(box, r, 2)) ? 1000 : 0);
        if (!best || cost < best.cost) best = {cost, up, center, width: bubble.style.width};
      }
    }
    if (!best) { bubble.classList.remove('is-snug'); bubble.style.width = ''; return; }
    bubble.style.width = best.width;
    bubble.style.left = best.center - pet.offsetLeft + 'px';
    bubble.style.bottom = `calc(100% + ${best.up + lift}px)`;
  }
  // 页面滚动或缩略图横滑时，它们会跑到气泡底下，碰上了再让一次
  let dodging = 0;
  const recheck = () => {
    if (!bubble.textContent) return;
    dodging ||= requestAnimationFrame(() => {
      dodging = 0;
      if (!guarded()) return;
      const box = bubble.getBoundingClientRect();
      if (boxes(KEEP).some(r => overlap(box, r))) fitBubble();
    });
  };
  addEventListener('scroll', recheck, {passive: true});
  first.querySelector('.timeline').addEventListener('scroll', recheck, {passive: true});

  // ================= 对话选项 =================
  let talkTimer, batch = 0, offered = [];
  function drawTalk() {
    const four = Array.from({length: Math.min(4, offered.length)}, (_, i) => offered[(batch + i) % offered.length]);
    talk.replaceChildren(...four.map(option => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = option.label;
      b.onclick = () => {
        const {line, pose} = script.reply(option);
        const inside = talk.contains(document.activeElement);
        closeTalk();
        if (inside) actor.focus({preventScroll: true});
        show(pose, {line, hold: pose === 4 ? NAP : 4200});
      };
      return b;
    }));
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'pet-more';
    more.textContent = '换一批';
    more.onclick = () => {
      batch = (batch + 4) % offered.length;
      drawTalk();
      placeTalk();
      talk.querySelector('.pet-more').focus({preventScroll: true});
      keepTalk();
    };
    talk.append(more);
    [...talk.children].forEach((b, i) => b.style.setProperty('--i', i * .03 + 's'));
  }
  function openTalk() {
    if (store.mini || drag || running || panel.open || !script.ready) return;
    if (talk.hidden) { batch = 0; offered = script.options(now.who || selected()); drawTalk(); }
    talk.hidden = false;
    placeTalk();
    keepTalk();
  }
  function closeTalk() { clearTimeout(talkTimer); clearTimeout(opening); talk.hidden = true; }
  function keepTalk() { clearTimeout(talkTimer); talkTimer = setTimeout(closeTalk, ASIDE); }
  // 在桌宠附近找一块空地：不压顶栏、底栏、首页按钮、桌宠自己和气泡，尽量也不压便签和标题
  function placeTalk() {
    const self = petBox(), header = $('header').getBoundingClientRect();
    const hard = [header, tabs.getBoundingClientRect(), self, ...(first.hidden ? [] : boxes(KEEP + ',#return-flight'))];
    const words = bubble.textContent ? bubble.getBoundingClientRect() : null;
    const soft = [...(first.hidden ? [] : boxes(EASE)), ...noteBoxes()];
    const roof = docked.matches && !first.hidden ? Math.max(64, innerWidth * .64 - scrollY) : 0;
    let best;
    for (const tall of [false, true]) {
      talk.classList.toggle('is-tall', tall);
      const width = talk.offsetWidth, height = talk.offsetHeight;
      for (let y = 8; y + height <= innerHeight - 8; y += 6) for (let x = 8; x + width <= innerWidth - 8; x += 6) {
        const box = {left: x, right: x + width, top: y, bottom: y + height};
        const dx = Math.max(0, self.left - box.right, box.left - self.right), dy = Math.max(0, self.top - box.bottom, box.top - self.bottom);
        let cost = Math.hypot(dx, dy) + Math.abs((box.top + box.bottom - self.top - self.bottom) / 2) * .2 + (tall ? 12 : 0);
        if (best && cost >= best.cost) continue;
        if (words && overlap(box, words, 4)) cost += 4000;
        if (y < roof) cost += 5000; // 宁可收起气泡，也不挡脸
        for (const r of hard) if (overlap(box, r, 4)) cost += 9000;
        for (const r of soft) if (overlap(box, r, 2)) cost += 160;
        if (!best || cost < best.cost) best = {cost, x, y, tall};
      }
    }
    if (!best) return closeTalk();
    talk.classList.toggle('is-tall', best.tall);
    talk.style.left = best.x - pet.offsetLeft + 'px';
    talk.style.top = best.y - pet.offsetTop + 'px';
    // 很矮的小屏实在排不开时，先让位给选项
    if (words && overlap({left: best.x, right: best.x + talk.offsetWidth, top: best.y, bottom: best.y + talk.offsetHeight}, words)) bubble.textContent = '';
  }
  for (const type of ['pointermove', 'focusin', 'keydown']) talk.addEventListener(type, keepTalk);
  document.addEventListener('pointerdown', e => { if (!talk.hidden && !talk.contains(e.target) && !actor.contains(e.target)) closeTalk(); }, true);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || talk.hidden) return;
    const inside = talk.contains(document.activeElement);
    closeTalk();
    if (inside) actor.focus({preventScroll: true});
  });
  addEventListener('hashchange', closeTalk);
  addEventListener('scroll', closeTalk, {passive: true});

  // ================= 大小 =================
  const tight = matchMedia('(max-width:359px),(max-width:1023px) and (hover:hover) and (pointer:fine)');
  // 连同快捷按钮一起算：电脑上在脚下，手机上叠在右边
  const petBox = () => {
    const left = pet.offsetLeft, top = pet.offsetTop, height = quick.offsetHeight;
    return {left, right: left + pet.offsetWidth, top: top + (height ? Math.min(0, quick.offsetTop) : 0),
      bottom: top + Math.max(pet.offsetHeight, quick.offsetTop + height)};
  };
  const below = () => Math.max(0, quick.offsetTop + quick.offsetHeight - pet.offsetHeight);
  // 便签会随着滚动经过，所以整列都算占用
  const noteBoxes = () => [...document.querySelectorAll('#bbView .w-col')].map(el => el.getBoundingClientRect()).filter(r => r.width);
  // 放大后会压住按钮、状态条、底栏或便签的话，换个站的地方；实在没地方就先缩一点
  function fit() {
    const set = (size, stand = 0) => {
      scale = size;
      pet.style.setProperty('--scale', size);
      pet.style.setProperty('--stand', stand + 'px');
      pet.classList.toggle('stands', stand > 0);
    };
    const want = tight.matches ? Math.min(CAP, SIZES[store.size]) : SIZES[store.size];
    set(1);
    if (store.mini) return;
    const notes = noteBoxes().map(r => ({left: r.left, right: r.right, top: -1e5, bottom: 1e5}));
    const keep = [...notes, ...(first.hidden ? [] : boxes(KEEP)), tabs.getBoundingClientRect()];
    const blocked = () => { const box = petBox(); return keep.find(r => overlap(box, r, 2)); };
    const slot = docked.matches && !pet.style.left;
    // 往上找落脚点：站到底栏或首页按钮的上沿
    const climb = size => {
      const roof = Math.max(64, first.hidden ? 0 : innerWidth * .64 - scrollY);
      let hit, stand = 0;
      set(size);
      while ((hit = blocked()) && hit.top > roof) {
        const next = innerHeight - hit.top + 4;
        if (next <= stand) return false; // 没能再往上，别原地打转
        set(size, stand = next);
      }
      return !hit && petBox().top > roof;
    };
    for (let size = want; size > 1.04; size -= .05) {
      if (slot) { if (climb(size)) return; }
      else { set(size); if (!blocked()) return; }
    }
    set(1);
    // 标准大小平时待在底栏那一格；首页的时间轴在它背后时，也往上让一让
    if (slot && !first.hidden && boxes('.timeline button').some(r => overlap(petBox(), r, 2)) && !climb(1)) set(1);
  }
  let fitting;
  function refit() {
    if (store.mini || (store.size === 's' && !docked.matches)) return;
    clearTimeout(fitting);
    fitting = setTimeout(() => {
      if (drag || running || store.mini) return refit();
      const size = scale, stand = pet.style.getPropertyValue('--stand');
      fit();
      const moved = scale !== size || pet.style.getPropertyValue('--stand') !== stand;
      if (!moved) return;
      const size2 = scale, stand2 = pet.style.getPropertyValue('--stand');
      const apply = (a, b) => { scale = a; pet.style.setProperty('--scale', a); pet.style.setProperty('--stand', b); pet.classList.toggle('stands', parseFloat(b) > 0); };
      apply(size, stand);
      glide(() => apply(size2, stand2), 420);
      closeTalk();
      display(now.who, now.pose);
      fitBubble();
    }, 180);
  }
  addEventListener('scroll', refit, {passive: true});
  addEventListener('hashchange', refit);

  // ================= 自动台词：有冷却，排着说 =================
  let spoke = -Infinity, isLive = false;
  const due = (key, gap) => Date.now() - (Number(store.said[key]) || 0) > gap;
  function auto(key, gap, pose, options) {
    if (store.mini || drag || running || count || document.hidden || panel.open || !due(key, gap)) return false;
    // 开播和深夜提醒更要紧，不用等上一句的冷却
    if (key !== 'live' && key !== 'late' && performance.now() - spoke < QUIET) return false;
    if (performance.now() - spoke < 3500) return false;
    spoke = performance.now();
    store.said[key] = Date.now();
    save();
    show(pose, {hold: 5200, ...options});
    return true;
  }
  const page = () => {
    const h = location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
    return {stickers: 'clips', '': 'home'}[h] || h;
  };
  function chat() {
    if (isLive && script.ready && auto('live', AGAIN.live, 1, {line: script.line('live-on-01'), hold: 12000, href: 'https://www.huya.com/31460373'})) return;
    const hour = new Date().getHours();
    if (hour >= 1 && hour < 5 && auto('late', AGAIN.late, 3, {who: 'C', say: '这么晚还不睡？看完这张就去睡觉', hold: 7000})) return;
    if (festival && auto('fest', AGAIN.fest, 1, {say: festival.lines[Math.floor(Math.random() * festival.lines.length)], hold: 6000})) return;
    const p = page();
    if (pageLines[p]) auto('page.' + p, AGAIN.page, 1, {say: pageLines[p]});
  }
  addEventListener('hashchange', () => setTimeout(chat, 900));
  setTimeout(chat, 2600);
  setInterval(() => { if (document.hidden) return; chat(); }, 30000);
  // 翻到梗百科那一段时说一句
  const memes = new IntersectionObserver(list => {
    if (list.some(x => x.isIntersecting)) auto('page.memes', AGAIN.page, 1, {say: pageLines.memes});
  }, {threshold: .5});
  new MutationObserver(() => {
    refit();
    const el = $('#bbMemes');
    if (el && !el.watched) { el.watched = true; memes.observe(el); }
  }).observe($('#bbView'), {childList: true, subtree: true});

  // 当天第一次打开网站：挥手打个招呼，收起时也从头像里探出来。有大厅或圣诞开场就等它们关掉
  const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-'); };
  if (store.day !== today()) {
    let calm = 0, tries = 0;
    const MAX_HELLO_TRIES = 150;
    const hello = setInterval(() => {
      if (script.failed) { clearInterval(hello); return; }
      if (document.hidden) { calm = 0; return; }
      if (++tries >= MAX_HELLO_TRIES) { clearInterval(hello); return; }
      if (!script.ready || document.querySelector('dialog[open]') || drag || running || count) { calm = 0; return; }
      if (++calm < 3) return;
      clearInterval(hello);
      store.day = today();
      save();
      event('first-visit');
    }, 400);
  }

  function live(on) {
    if (on && !isLive && live.known) delete store.said.live; // 亲眼看到开播，马上说
    live.known = true;
    isLive = on;
    pet.classList.toggle('is-live', on);
    if (on) chat();
  }

  // ================= 图鉴 =================
  const ALL = 48;
  function meet(who, pose) {
    const id = who + pose;
    if (who === 'E' || store.seen.includes(id)) return;
    store.seen.push(id);
    const done = store.seen.length === ALL && !store.full;
    if (done) store.full = true;
    save();
    if (panel.open) drawBook();
    if (done) setTimeout(() => show(1, {say: `桌宠全收集！${ALL} 个我都被你找到啦`, hold: 7000}), 2200);
  }
  const book = panel.querySelector('.pet-book');
  function drawBook() {
    panel.querySelector('.pet-count').textContent = `${store.seen.length} / ${ALL}`;
    panel.querySelector('.pet-medal').hidden = !store.full;
    const cells = [];
    for (const who of 'ABCD') for (let i = 0; i < poses.length; i++) {
      const got = store.seen.includes(who + i);
      cells.push(`<li class="${got ? '' : 'is-new'}"><span role="img" aria-label="${got ? `${names[who]} · ${poses[i]}` : '还没见过'}" style="background-image:${thumb(who, i)};background-position:${spot(i)}"></span></li>`);
    }
    cells.push(store.unlocked
      ? `<li class="pet-secret"><span role="img" aria-label="皇帝邦" style="background-image:${thumb('E')};background-position:${spot(0)}"></span><b>皇帝邦</b></li>`
      : '<li class="pet-secret is-hidden"><b>???</b></li>');
    book.innerHTML = cells.join('');
  }

  // ================= 菜单 =================
  const list = panel.querySelector('.pet-list');
  function drawPanel() {
    list.innerHTML = Object.keys(names).filter(k => k !== 'E' || store.unlocked).map(k =>
      `<button type="button" data-mode="${k}"><span style="background-image:${thumb(k)}"></span>${names[k]}</button>`).join('');
    choices();
    drawBook();
  }
  const soundKey = panel.querySelector('#petSound');
  function choices() {
    panel.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === store.mode));
    panel.querySelectorAll('[data-size]').forEach(b => b.setAttribute('aria-pressed', b.dataset.size === store.size));
    soundKey.setAttribute('aria-checked', store.sound);
    soundKey.lastElementChild.textContent = store.sound ? '开' : '关';
    quickVoice.textContent = store.sound ? '🔊' : '🔇';
    quickVoice.setAttribute('aria-pressed', store.sound);
    quickVoice.title = store.sound ? '关掉桌宠声音' : '打开桌宠声音';
    quickVoice.setAttribute('aria-label', quickVoice.title);
    const named = {s: '标准', l: '大', xl: '特大'}[store.size];
    quickSize.textContent = named[0];
    quickSize.title = `大小：${named}，点一下换一档`;
    quickSize.setAttribute('aria-label', quickSize.title);
  }
  function toggleSound() {
    store.sound = !store.sound;
    save();
    choices();
    if (store.sound) voice.wake(); else voice.stop();
  }
  function resize(size) {
    store.size = size;
    save();
    choices();
    fit();
    display(now.who, now.pose);
    fitBubble();
  }
  soundKey.onclick = quickVoice.onclick = toggleSound;
  quickSize.onclick = () => {
    const all = Object.keys(SIZES);
    resize(all[(all.indexOf(store.size) + 1) % all.length]);
  };
  choices();
  panel.addEventListener('click', event => {
    if (event.target === panel) return panel.close();
    const size = event.target.closest('[data-size]')?.dataset.size;
    if (size) return resize(size);
    const b = event.target.closest('[data-mode]');
    if (!b) return;
    store.mode = b.dataset.mode;
    endGuest();
    choices();
    save();
    show(1);
  });
  const poseBox = panel.querySelector('.pet-poses');
  poseBox.innerHTML = poses.map((p, i) => `<button type="button" data-act="${i}">${p}</button>`).join('');
  poseBox.onclick = event => {
    const b = event.target.closest('[data-act]');
    if (b) { panel.close(); show(Number(b.dataset.act)); }
  };
  menu.onclick = () => {
    if (store.mini) {
      store.mini = false;
      save();
      pet.classList.remove('mini', 'peek'); // 先换回展开的样子再量位置
      fit();
      show(1);
      warmNext();
      clamp();
      if (!reduced.matches) pet.animate([
        {opacity:0, transform:'translateY(26px)'}, {opacity:1, transform:'none'}
      ], {duration:800, easing:'cubic-bezier(.22,1,.36,1)'});
      return;
    }
    resetTaps();
    show();
    warmChoices();
    drawPanel();
    panel.showModal();
  };
  function hide() { store.mini = true; voice.stop(); closeTalk(); resetTaps(); save(); panel.close(); show(); home(); }
  fold.onclick = () => { hide(); menu.focus({preventScroll: true}); };
  panel.querySelector('#petMin').onclick = hide;
  panel.querySelector('#petReset').onclick = () => { home(); panel.close(); show(); };

  // ================= 位置 =================
  function home() { for (const key of ['left', 'top', 'bottom']) pet.style.removeProperty(key); fit(); fitBubble(); }
  function place(x, y) {
    pet.style.bottom = 'auto';
    pet.style.left = Math.max(0, Math.min(innerWidth - pet.offsetWidth, x)) + 'px';
    pet.style.top = Math.max(40, Math.min(innerHeight - pet.offsetHeight - 6 - below(), y)) + 'px';
    fitBubble();
  }
  function clamp() { closeTalk(); fit(); if (pet.style.left) place(pet.offsetLeft, pet.offsetTop); else fitBubble(); }
  addEventListener('resize', clamp);
  docked.addEventListener('change', () => { home(); show(); });
  // 先挪到位，再从原来的地方跑过去
  function glide(move, ms = 700) {
    const a = pet.getBoundingClientRect();
    move();
    const b = pet.getBoundingClientRect();
    if (!reduced.matches) pet.animate([{transform: `translate(${a.left - b.left}px,${a.top - b.top}px)`}, {transform: 'none'}], {duration: ms, easing: 'cubic-bezier(.4,.1,.3,1)'});
  }
  // 手机和平板上没有空白处可待，放下后说完话就自己走回底栏
  let back;
  function headHome(wait) {
    clearTimeout(back);
    if (docked.matches) back = setTimeout(() => { if (!drag) glide(home); }, wait);
  }

  // ================= 拖动 =================
  // 拖动只合成位移，放下时才写回布局坐标。
  let dragFrame = 0;
  function movePet() {
    dragFrame = 0;
    const {left, top, xNext, yNext, width, half} = drag;
    pet.style.translate = (xNext - left) + 'px ' + (yNext - top) + 'px';
    const center = xNext + width / 2;
    const offset = Math.max(half - center, Math.min(0, innerWidth - half - center));
    bubble.style.translate = offset + 'px';
  }
  function finishDrag() {
    cancelAnimationFrame(dragFrame);
    dragFrame = 0;
    if (drag.moved) {
      pet.style.translate = bubble.style.translate = '';
      place(drag.xNext, drag.yNext);
    }
    drag = null;
  }
  actor.onpointerdown = e => {
    if (e.button !== 0 || drag || running) return;
    actor.setPointerCapture(e.pointerId);
    if (!count) clearTimeout(timer);
    clearTimeout(back);
    clearTimeout(settle);
    press();
    drag = {id: e.pointerId, x: e.clientX, y: e.clientY, left: pet.offsetLeft, top: pet.offsetTop};
  };
  actor.onpointermove = e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 14 : 8)) return;
    if (!drag.moved) { drag.moved = true; resetTaps(); closeTalk(); show(5); }
    if (!drag.width) {
      drag.width = pet.offsetWidth;
      drag.height = pet.offsetHeight;
      drag.below = below();
      drag.half = bubble.offsetWidth / 2 + 6;
      bubble.style.left = '50%';
    }
    drag.xNext = Math.max(0, Math.min(innerWidth - drag.width, drag.left + dx));
    drag.yNext = Math.max(40, Math.min(innerHeight - drag.height - 6 - drag.below, drag.top + dy));
    dragFrame ||= requestAnimationFrame(movePet);
  };
  actor.onpointerup = e => {
    if (drag?.id !== e.pointerId) return;
    const moved = drag.moved;
    finishDrag();
    if (!moved) return tap(e.clientY < actor.getBoundingClientRect().top + actor.offsetHeight * .35);
    const text = photoUnder(e.clientX, e.clientY);
    if (text) show(3, {say: photoLines[Math.floor(Math.random() * photoLines.length)](text), hold: 4600});
    else show(1);
    headHome(text ? 4600 : 2400);
  };
  actor.onlostpointercapture = e => {
    if (drag?.id !== e.pointerId) return;
    finishDrag();
    if (count) settleTaps();
    else { show(); headHome(600); }
  };
  function photoUnder(x, y) {
    for (const el of document.elementsFromPoint(x, y)) {
      const shot = el.closest('.m-shot,.g-shot,.m-first,.a-card');
      if (!shot || pet.contains(el)) continue;
      const text = (shot.querySelector('.m-cap,:scope>span,.g-by b')?.textContent || shot.querySelector('img')?.alt || '').trim();
      const name = shot.matches('.m-first,.a-card') ? '选手卡' : text;
      return name.length > 14 ? name.slice(0, 13) + '…' : name;
    }
    return '';
  }

  // 连点时即时显示次数，长连击留出更长的换手时间。
  let count = 0, startedAs, settle, opening;
  const combo = document.createElement('span');
  combo.className = 'pet-combo';
  combo.setAttribute('aria-hidden', 'true');
  actor.append(combo);
  function resetTaps() {
    count = 0;
    clearTimeout(opening);
    clearTimeout(settle);
    combo.textContent = '';
  }
  function settleTaps() {
    clearTimeout(settle);
    settle = setTimeout(() => {
      const n = count;
      resetTaps();
      if (n > 3) play(n);
      else if (n === 2) openTalk();
    }, count >= 7 ? 1000 : SETTLE);
  }
  let feedback;
  function press() {
    if (reduced.matches) return;
    feedback?.cancel();
    feedback = art.animate([{scale:'1.05 .93'}, {scale:1}], {duration:135, easing:'ease-out'});
  }
  function tap(onHead) {
    if (running) return;
    count++;
    combo.textContent = '×' + count;
    if (count === 1) startedAs = now.who;
    clearTimeout(settle);
    clearTimeout(timer);
    clearTimeout(opening);
    // 前三次松手立即回应。需要区分最终次数的彩蛋等连击结束，只触发一次。
    if (count <= 3) play(count, onHead);
    if (count > RUSH) { resetTaps(); return runAway(); }
    settleTaps();
    // 只点一下：很快弹出对话选项；接着连点就让开
    if (count === 1) opening = setTimeout(openTalk, 260);
  }
  actor.onclick = e => { if (!e.detail && !running) { press(); tap(false); } };

  function play(n, head) {
    const who = selected();
    if (n === 1) {
      const off = live.known && !isLive && Math.random() < .12;
      if (head) show(3);
      else if (off) show(11, {line: script.scene('live-off')});
      else show(1, {line: script.tap(who)});
    }
    else if (n === 2) show(3, {who: store.mode === 'auto' && !guest ? 'A' : who});
    else if (n === 3) show(11, {who: who === 'E' ? 'E' : 'D', line: script.event('too-many-taps').line});
    else if (n === 5 && night() && startedAs === 'C') { show(1, {say: '竹子！都是我的！'}); fall('bamboo', 26); }
    else if (n === 5) { show(1, {say: 'Headshot！'}); aim(1); }
    else if (n === 6) { visit(); show(1, {say: '上朝！i邦还不接驾？', hold: 5000}); }
    else if (n === 10) { show(1, {say: 'ACE！'}); aim(5); }
    else if (n >= 23) {
      store.unlocked = true;
      save();
      visit();
      show(1, {line: script.event('unlock-23').line, hold: 6000});
      fall('ribbon', 70);
    } else show(11, {who, line: script.event('too-many-taps').line});
  }
  // 皇帝邦客串一会儿就走
  function endGuest() { guest = null; clearTimeout(guestTimer); }
  function visit() {
    endGuest();
    guest = 'E';
    guestTimer = setTimeout(() => { guest = null; if (!drag && !count) show(); }, GUEST);
  }
  function runAway() {
    show(11, {line: script.event('too-many-taps').line, hold: 5200});
    if (reduced.matches) return;
    running = true;
    const x = pet.style.left, y = pet.style.top, box = pet.getBoundingClientRect();
    glide(() => place(box.left + box.width / 2 > innerWidth / 2 ? 8 : innerWidth - box.width - 8,
      box.top + box.height / 2 > innerHeight / 2 ? 96 : innerHeight - box.height - 90), 620);
    setTimeout(() => { running = false; glide(() => { if (x && !docked.matches) { pet.style.left = x; pet.style.top = y; clamp(); } else home(); }); }, 5200);
  }

  // ================= 特效：开了「减少动态效果」就都不出现 =================
  function aim(times) {
    if (reduced.matches) return;
    const box = actor.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'pet-aim';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="30"/><path d="M50 4v30M50 66v30M4 50h30M66 50h30"/><circle class="dot" cx="50" cy="50" r="3"/></svg>';
    el.style.cssText = `left:${box.left + box.width / 2}px;top:${box.top + box.height * .22}px;--times:${times}`;
    document.body.append(el);
    setTimeout(() => el.remove(), 420 * times + 300);
  }
  function fall(kind, n) {
    if (reduced.matches) return;
    const sky = document.createElement('div');
    sky.className = `pet-sky is-${kind}`;
    sky.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < n; i++) {
      const bit = document.createElement('i');
      if (kind === 'bamboo') bit.textContent = '🎋';
      bit.style.cssText = `left:${Math.random() * 100}%;animation-delay:${(Math.random() * 1.8).toFixed(2)}s;animation-duration:${(2.6 + Math.random() * 1.8).toFixed(2)}s;--sway:${Math.round(Math.random() * 140 - 70)}px;--turn:${Math.round(Math.random() * 900 - 450)}deg;--s:${(.7 + Math.random() * .7).toFixed(2)}`;
      sky.append(bit);
    }
    document.body.append(sky);
    setTimeout(() => sky.remove(), 6400);
  }

  new MutationObserver(() => {
    if (store.mode === 'auto' && !guest && !drag && !running && !count) show();
  }).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
  show();

  // 别的页面做成了什么事，来这里说一声；这是访客自己触发的，不受冷却限制
  function event(name) {
    const {pose, line} = script.event(name);
    if (!line) return;
    spoke = performance.now();
    show(pose, {line, hold: 4600, peek: true});
  }
  return {event, live};
})();
