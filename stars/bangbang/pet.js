// 桌宠：四个造型、六个动作，加一个藏起来的皇帝邦。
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
  const pageLines = {
    archive: '三分钟认识我，从翻卡片开始', memes: '看不懂弹幕？这里有答案', clips: '先说好，笑出声不怪我',
    gallery: '拖我到照片上试试？', wall: '写一张嘛，就一张', submit: '好东西快交出来！'
  };
  const photoLines = [t => `「${t}」，这张我也喜欢！`, t => `「${t}」，可以当壁纸`, t => `「${t}」？再看一眼`];
  // ===================================================

  const $ = s => document.querySelector(s);
  const pet = $('#companion'), actor = pet.querySelector('.pet-actor'), art = actor.firstElementChild;
  const menu = pet.querySelector('.pet-menu'), fold = pet.querySelector('.pet-fold'), bubble = pet.querySelector('.pet-line');
  const panel = $('#petPanel');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const docked = matchMedia('(max-width:860px)');
  const names = {A: '海岛邦', B: '御姐邦', C: '熊猫邦', D: '邦邦两拳', E: '皇帝邦'};
  const scenes = dayCycle.pets;
  const poses = ['待机', '开心', '生气', '害羞', '睡觉', '拎起'];
  const lines = {
    A: ['', '一起去吹风！', '头发都乱啦', '别看啦～', '晚安呀', '带我去哪？'],
    B: ['', '来得正好', '嗯？再戳一下试试', '就这一次哦', '让我歇一会儿', '慢点，鞋要掉了'],
    C: ['', '抱抱！', '哼，没竹子了', '脸红了…', '呼噜呼噜', '熊猫起飞！'],
    D: ['', '哈哈哈哈哈', '邦邦给你两拳！', '才没有害羞', '下把叫我', '救命！我没买甲！'],
    E: ['', '朕来了！', '大胆！', '朕…朕才没害羞', '退朝，朕要睡了', '放朕下来！']
  };
  // 帽子戴在哪：每个动作的头顶 [横, 竖, 歪几度]，按 320×320 一格量的
  const heads = {
    A: [[169, 18, 5], [157, 18, 9], [147, 18, 0], [163, 20, 0], [134, 62, -10], [155, 40, 2]],
    B: [[168, 16, 3], [152, 16, 7], [155, 16, 0], [163, 18, -4], [148, 99, 6], [150, 52, 2]],
    C: [[180, 22, 3], [171, 24, 8], [145, 28, 0], [172, 24, 2], [125, 70, -15], [145, 24, 0]],
    D: [[164, 28, 0], [160, 26, 2], [160, 28, 0], [155, 32, -5], [144, 66, -10], [158, 38, 3]]
  };
  const hats = {
    santa: '<svg viewBox="0 0 100 76"><path class="h-red" d="M14 62C18 28 40 6 66 8c14 1 22 11 25 25-9-8-14-6-16-2 6 10 10 20 11 31z"/><rect class="h-trim" x="7" y="56" width="86" height="18" rx="9"/><circle class="h-trim" cx="91" cy="36" r="9"/></svg>',
    party: '<svg viewBox="0 0 100 76"><path class="h-gold" d="M50 8l30 62q-30 8-60 0z"/><path class="h-red" d="M41 27l17-3 7 14-31 5zM28 54l43-7 6 14-55 4z"/><circle class="h-trim" cx="50" cy="9" r="8"/></svg>'
  };
  // 手机、菜单和图鉴里都显示得小，用小图就够清楚
  const source = dayCycle.petSource;
  const thumb = who => `url('/stars/bangbang/assets/pet-${who}-480.webp')`;
  const spot = pose => `${(pose % 3) * 50}% ${Math.floor(pose / 3) * 100}%`;

  // ---- 存档：只在这台设备上 ----
  const KEY = dayCycle.petKey;
  const store = {mode: 'auto', mini: true, unlocked: false, seen: [], full: false, said: {}};
  try {
    const old = dayCycle.petState;
    store.unlocked = old.unlocked === true;
    if (Object.hasOwn(names, old.mode) && (old.mode !== 'E' || store.unlocked)) store.mode = old.mode;
    // 每次打开封面先显示缩略头像，保留桌宠选择和解锁记录。
    store.full = old.full === true;
    if (Array.isArray(old.seen)) store.seen = [...new Set(old.seen)].filter(x => /^[A-D][0-5]$/.test(x));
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

  // ================= 显示 =================
  let timer, drag, guest = null, guestTimer, running = false;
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
    const src = source(who);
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
    const [x, y, tilt] = heads[who]?.[pose] || [];
    hat.hidden = !x;
    if (x) hat.style.cssText = `left:${x / 3.2}%;top:${y / 3.2}%;rotate:${tilt}deg;width:${{A: 20, B: 17}[who] || 25}%`;
  }
  function warmChoices() {
    if (navigator.connection?.saveData) return;
    for (const key of store.unlocked ? 'ABCDE' : 'ABCD') prepare(source(key), 'low');
  }
  function warmHolidayPet() {
    if (!store.mini && store.mode === 'auto') prepare(source(scenes.christmas), 'high');
  }
  const holiday = document.querySelector('[data-choice=christmas]');
  for (const type of ['pointerenter','pointerdown','focus']) holiday.addEventListener(type, warmHolidayPet);
  menu.addEventListener('pointerenter', warmChoices, {once:true});
  addEventListener('load', () => {
    if (!store.mini && !document.hidden && !/2g/.test(navigator.connection?.effectiveType)) {
      if (window.requestIdleCallback) requestIdleCallback(warmChoices);
      else setTimeout(warmChoices, 600);
    }
  }, {once:true});

  // say 不传就用这个动作自带的台词；hold 是台词停留多久；href 让气泡可以点
  function show(pose = 0, {who = selected(), say, hold = 3300, href} = {}) {
    clearTimeout(timer);
    now = {who, pose};
    pet.classList.toggle('mini', store.mini);
    if (!store.mini) display(who, pose);
    menu.setAttribute('aria-label', store.mini ? '展开桌宠' : `${names[who]}，切换桌宠与动作`);
    menu.firstElementChild.textContent = names[who];
    menu.style.backgroundImage = store.mini ? thumb(who) : '';
    actor.setAttribute('aria-label', `${names[who]} · ${poses[pose]}，点击互动或拖动`);
    const words = say ?? lines[who][pose];
    bubble.textContent = words;
    if (href) { bubble.href = href; bubble.target = '_blank'; bubble.rel = 'noopener noreferrer'; }
    else bubble.removeAttribute('href');
    fitBubble();
    if (store.mini) return;
    meet(who, pose);
    if (drag || (pose === 4 && !say)) return;
    // 说完回到待机；待机一分钟没人理就睡觉
    timer = setTimeout(() => pose || say ? show() : show(4, {who: store.mode === 'auto' && !guest ? 'C' : selected()}), pose || say ? hold : 60000);
  }
  function fitBubble() {
    bubble.style.bottom = bubble.style.width = '';
    bubble.classList.remove('is-snug');
    if (!bubble.textContent || store.mini) return;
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
  const guarded = () => docked.matches && !first.hidden && !store.mini && !drag && bubble.textContent;
  function dodge() {
    if (!guarded()) return;
    const keep = [...boxes(KEEP), tabs.getBoundingClientRect()], all = [...keep, ...boxes(EASE)];
    const top = pet.getBoundingClientRect().top, middle = pet.offsetLeft + pet.offsetWidth / 2;
    // 人脸都在照片上半截，气泡只能落在它下面（靠右，碰不到下巴）
    const roof = Math.max(64, innerWidth * .64 - scrollY);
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
    bubble.style.bottom = `calc(100% + ${best.up}px)`;
  }
  // 页面滚动或缩略图横滑时，它们会跑到气泡底下，碰上了再让一次
  let dodging = 0;
  const recheck = () => {
    if (!bubble.textContent || !docked.matches) return;
    dodging ||= requestAnimationFrame(() => {
      dodging = 0;
      if (!guarded()) return;
      const box = bubble.getBoundingClientRect();
      if (boxes(KEEP).some(r => overlap(box, r))) fitBubble();
    });
  };
  addEventListener('scroll', recheck, {passive: true});
  first.querySelector('.timeline').addEventListener('scroll', recheck, {passive: true});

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
    if (isLive && auto('live', AGAIN.live, 1, {say: '邦邦开播啦！冲！', hold: 12000, href: 'https://www.huya.com/31460373'})) return;
    const hour = new Date().getHours();
    if (hour >= 1 && hour < 5 && auto('late', AGAIN.late, 3, {who: 'C', say: '这么晚还不睡？看完这张就去睡觉', hold: 7000})) return;
    if (festival && auto('fest', AGAIN.fest, 1, {say: festival.lines[Math.floor(Math.random() * festival.lines.length)], hold: 6000})) return;
    const p = page();
    if (pageLines[p]) auto('page.' + p, AGAIN.page, 1, {say: pageLines[p]});
  }
  addEventListener('hashchange', () => setTimeout(chat, 900));
  setTimeout(chat, 2600);
  setInterval(chat, 30000);
  // 翻到梗百科那一段时说一句
  const memes = new IntersectionObserver(list => {
    if (list.some(x => x.isIntersecting)) auto('page.memes', AGAIN.page, 1, {say: pageLines.memes});
  }, {threshold: .5});
  new MutationObserver(() => {
    const el = $('#bbMemes');
    if (el && !el.watched) { el.watched = true; memes.observe(el); }
  }).observe($('#bbView'), {childList: true});

  function live(on) {
    if (on && !isLive && live.known) delete store.said.live; // 亲眼看到开播，马上说
    live.known = true;
    isLive = on;
    pet.classList.toggle('is-live', on);
    if (on) chat();
  }

  // ================= 图鉴 =================
  const ALL = 24;
  function meet(who, pose) {
    const id = who + pose;
    if (who === 'E' || store.seen.includes(id)) return;
    store.seen.push(id);
    const done = store.seen.length === ALL && !store.full;
    if (done) store.full = true;
    save();
    if (panel.open) drawBook();
    if (done) setTimeout(() => show(1, {say: '桌宠全收集！24 个我都被你找到啦', hold: 7000}), 2200);
  }
  const book = panel.querySelector('.pet-book');
  function drawBook() {
    panel.querySelector('.pet-count').textContent = `${store.seen.length} / ${ALL}`;
    panel.querySelector('.pet-medal').hidden = !store.full;
    const cells = [];
    for (const who of 'ABCD') for (let i = 0; i < 6; i++) {
      const got = store.seen.includes(who + i);
      cells.push(`<li class="${got ? '' : 'is-new'}"><span role="img" aria-label="${got ? `${names[who]} · ${poses[i]}` : '还没见过'}" style="background-image:${thumb(who)};background-position:${spot(i)}"></span></li>`);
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
  const choices = () => panel.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === store.mode));
  panel.addEventListener('click', event => {
    if (event.target === panel) return panel.close();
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
      show(1);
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
  function hide() { store.mini = true; resetTaps(); save(); panel.close(); show(); home(); }
  fold.onclick = () => { hide(); menu.focus({preventScroll: true}); };
  panel.querySelector('#petMin').onclick = hide;
  panel.querySelector('#petReset').onclick = () => { home(); panel.close(); show(); };

  // ================= 位置 =================
  function home() { pet.style.removeProperty('left'); pet.style.removeProperty('top'); fitBubble(); }
  function place(x, y) {
    pet.style.left = Math.max(0, Math.min(innerWidth - pet.offsetWidth, x)) + 'px';
    pet.style.top = Math.max(40, Math.min(innerHeight - pet.offsetHeight - 6, y)) + 'px';
    fitBubble();
  }
  function clamp() { if (pet.style.left) place(pet.offsetLeft, pet.offsetTop); else fitBubble(); }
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
    if (!drag.moved) { drag.moved = true; resetTaps(); show(5); }
    if (!drag.width) {
      drag.width = pet.offsetWidth;
      drag.height = pet.offsetHeight;
      drag.half = bubble.offsetWidth / 2 + 6;
      bubble.style.left = '50%';
    }
    drag.xNext = Math.max(0, Math.min(innerWidth - drag.width, drag.left + dx));
    drag.yNext = Math.max(40, Math.min(innerHeight - drag.height - 6, drag.top + dy));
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
  let count = 0, startedAs, settle;
  const combo = document.createElement('span');
  combo.className = 'pet-combo';
  combo.setAttribute('aria-hidden', 'true');
  actor.append(combo);
  function resetTaps() {
    count = 0;
    clearTimeout(settle);
    combo.textContent = '';
  }
  function settleTaps() {
    clearTimeout(settle);
    settle = setTimeout(() => {
      const n = count;
      resetTaps();
      if (n > 3) play(n);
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
    // 前三次松手立即回应。需要区分最终次数的彩蛋等连击结束，只触发一次。
    if (count <= 3) play(count, onHead);
    if (count > RUSH) { resetTaps(); return runAway(); }
    settleTaps();
  }
  actor.onclick = e => { if (!e.detail && !running) { press(); tap(false); } };

  function play(n, head) {
    const who = selected();
    if (n === 1) show(head ? 3 : 1);
    else if (n === 2) show(3, {who: store.mode === 'auto' && !guest ? 'A' : who});
    else if (n === 3) show(2, {who: who === 'E' ? 'E' : 'D'});
    else if (n === 5 && night() && startedAs === 'C') { show(1, {say: '竹子！都是我的！'}); fall('bamboo', 26); }
    else if (n === 5) { show(1, {say: 'Headshot！'}); aim(1); }
    else if (n === 6) { visit(); show(1, {say: '上朝！i邦还不接驾？', hold: 5000}); }
    else if (n === 10) { show(1, {say: 'ACE！'}); aim(5); }
    else if (n >= 23) {
      store.unlocked = true;
      save();
      visit();
      show(1, {say: 'i邦平身！', hold: 6000});
      fall('ribbon', 70);
    } else show(n % 2 ? 1 : 2, {who, say: n < 9 ? '再戳要收费啦' : '手速可以啊'});
  }
  // 皇帝邦客串一会儿就走
  function endGuest() { guest = null; clearTimeout(guestTimer); }
  function visit() {
    endGuest();
    guest = 'E';
    guestTimer = setTimeout(() => { guest = null; if (!drag && !count) show(); }, GUEST);
  }
  function runAway() {
    show(2, {say: '别戳了！', hold: 5200});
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
  const cheer = text => { if (!store.mini) { spoke = performance.now(); show(1, {say: text, hold: 4600}); } };
  return {cheer, live};
})();
