// 会员养成由服务器结算，游客存档与设备布局保存在本机。
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const buddy = $('buddy'),
    nest = $('nest'),
    layer = $('daylight');
  const maxFade = 20;
  const memory = new Map();
  const prefix = 'qiaoqiao.companion.v1.';
  let persistent = true;
  const read = (k) => {
    try {
      return JSON.parse(localStorage.getItem(prefix + k)) ?? memory.get(k);
    } catch {
      return memory.get(k);
    }
  };
  function write(k, v) {
    memory.set(k, v);
    try {
      localStorage.setItem(prefix + k, JSON.stringify(v));
    } catch {
      persistent = false;
    }
  }
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const day = () => {
    const d = new Date();
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-');
  };
  // 与首页胶片共用北京时间日期，独立于宠物的游客存档。
  const photoDay = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  let album = [],
    wallTimer,
    painted = '',
    generation = 0;
  function wallpaper() {
    if (!album.length) return;
    const today = photoDay(),
      last = read('background');
    let pick = last?.image;
    if (
      (last?.day !== today && last?.day !== today.split('-').map(Number).join('-')) ||
      !album.includes(pick)
    ) {
      const next = album.filter((src) => src !== pick);
      pick = next[Math.floor(Math.random() * next.length)] || album[0];
      write('background', { image: pick, day: today });
    }
    if (pick === painted) return;
    const img = new Image(),
      seq = ++generation;
    img.onload = () => {
      if (seq !== generation) return;
      painted = pick;
      layer.replaceChildren(img);
      // 仅在图片加载成功后替换，各页面沿用同一张已加载的照片。
      const root = document.documentElement;
      root.style.setProperty('--daily-image', 'url(' + JSON.stringify(img.src) + ')');
      root.style.setProperty('--daily-aspect', String(img.naturalWidth / img.naturalHeight));
      root.dataset.photoShape = img.naturalWidth < img.naturalHeight ? 'portrait' : 'landscape';
    };
    img.onerror = () => {
      if (seq !== generation) return;
      album = album.filter((s) => s !== pick);
      wallpaper();
    };
    img.alt = '';
    img.decoding = 'async';
    img.src = pick;
  }
  window.QiaoPet = {
    photoDay,
    setAlbum(list, initial = false) {
      album = [...new Set(list.filter(Boolean))];
      clearTimeout(wallTimer);
      // 当日已选图优先。新的随机选择等站内相册到达后再做。
      if (initial) {
        const saved = read('background');
        if (saved?.day !== photoDay() || !album.includes(saved.image)) {
          wallTimer = setTimeout(wallpaper, 5000);
          return;
        }
      }
      wallpaper();
    },
  };
  const clothing = {
    form: [
      ['乔乔猫', 1],
      ['小老虎', 15],
      ['雪山白虎', 23],
      ['星夜虎王', 30],
    ],
    hat: [
      ['皇冠', 1],
      ['桃心结', 1],
      ['贝雷帽', 1],
      ['兔耳朵', 2],
      ['小夜巫', 4],
      ['蓝莓帽', 8],
      ['玫瑰金冠', 12],
      ['极光冠', 25],
    ],
    eyes: [
      ['墨镜', 1],
      ['星星眼', 1],
      ['圆眼镜', 1],
      ['爱心镜', 3],
      ['草莓镜', 9],
      ['琥珀眼', 1],
      ['海蓝镜', 20],
      ['克罗心眼镜', 1],
    ],
    neck: [
      ['原味', 1],
      ['领结', 1],
      ['铃铛', 1],
      ['冬日围巾', 5],
      ['海蓝领结', 18],
      ['星光铃铛', 28],
    ],
    fur: [
      ['奶油', 1],
      ['橘子', 1],
      ['奶茶', 1],
      ['樱花', 2],
      ['薄荷', 6],
      ['月光紫', 7],
      ['金虎', 10],
    ],
  };
  const slotName = { form: '形态', hat: '头饰', eyes: '眼睛', neck: '颈饰', fur: '毛色' };
  const colors = ['#fffbf2', '#ffd398', '#d8b698', '#ffd5e6', '#c3eddb', '#e1d6ff', '#ffd678'];
  const levels = [
    '初次见面',
    '蹭蹭掌心',
    '悄悄跟班',
    '窗边玩伴',
    '心有灵犀',
    '甜心搭档',
    '贴身守卫',
    '形影不离',
    '闪耀明星',
    '猫咖挚友',
    '午后值班生',
    '花园巡逻员',
    '片场小助手',
    '森林来客',
    '小虎初长成',
    '山林探险家',
    '追风小将',
    '海岸领航员',
    '云端旅伴',
    '月夜守望者',
    '月光猎手',
    '雪原足迹',
    '雪山白虎',
    '极光信使',
    '极光守护者',
    '星河旅人',
    '逐星小虎',
    '繁星守卫',
    '星夜领主',
    '猛虎大王',
  ];
  const unlocks = Object.entries(clothing)
    .flatMap(([slot, items]) =>
      items.map(([name, required]) => [required, name + (slot === 'form' ? '形态' : '')]),
    )
    .filter(([required]) => required > 1)
    .sort(([a], [b]) => a - b);
  function unlockTip(lv) {
    const target = unlocks.find(([n]) => n > lv)?.[0];
    if (!target) return '已满级，星夜虎王和全部装扮都已解锁。';
    const names = unlocks.filter(([n]) => n === target).map(([, name]) => name);
    return (
      'Lv.' +
      target +
      ' 解锁' +
      names.join('、') +
      '，还差 ' +
      (threshold[target - 1] - state.xp) +
      ' 点成长。'
    );
  }
  function levelUp(lv) {
    const names = unlocks.filter(([n]) => n === lv).map(([, name]) => name);
    return '升到 Lv.' + lv + ' 啦！' + (names.length ? '解锁' + names.join('、') + '。' : levels[lv - 1]);
  }
  const actions = {
    pat: ['呼噜噜……再摸一下耳朵嘛。', '好舒服，爪爪都松开啦。', '这只手我认得，是你呀！'],
    feed: ['啊呜！这一口好香！', '嘴角有碎屑吗？帮我擦擦。', '好吃！给惜乔也留一口。'],
    play: ['抓到你啦！这回换我躲。', '再来一局，我让你一只爪！', '尾巴都摇起来了！'],
  };
  const tigerLines = {
    pat: ['嗷呜……大王也喜欢摸头。', '只许你摸我的王字哦！', '我没撒娇，是胡须在蹭你。'],
    feed: ['嗷呜！这口虎粮够劲！', '吃饱了，换我保护你和惜乔！', '小老虎宣布，你是最佳饲养员！'],
    play: ['猛虎出山！咦，你躲哪儿了？', '接招！软乎乎的虎掌！', '嘘，我在练习悄悄扑过来。'],
  };
  let lastLine = '';
  function pickLine(lines) {
    const pool = lines.filter((line) => line !== lastLine);
    lastLine = pool[Math.floor(Math.random() * pool.length)];
    return lastLine;
  }
  function reply(k) {
    if (k === 'feed' && state.counts.feed === 1) {
      const special = {
        1: '第一口虎粮！记住啦，这是我们一起吃饭的第一天。',
        7: '一起吃了七天饭，以后也给你留个座。',
        30: '已经有三十天等到你啦。今天换我陪你。',
        100: '第一百个一起吃饭的日子，想跟你拍张合照！',
      };
      if (special[state.days]) return special[state.days];
    }
    if (k === 'pat' && state.hunger < 35) return '蹭蹭你的手。悄悄告诉你，肚子有点空。';
    if (k === 'play' && state.counts.feed && state.counts.play === 1) return '吃饱啦，今天换我来追你！';
    const lines = [...(state.outfit.form ? tigerLines : actions)[k]];
    if (k === 'feed' && state.hunger >= 90) lines.push('肚子圆滚滚的，想靠着你打个盹。');
    if (k === 'pat' && state.joy < 45) lines.push('刚才有点想你，现在好多了。');
    if (k === 'play' && state.joy >= 85) lines.push('今天跟你玩得最开心！');
    return pickLine(lines);
  }
  function hello() {
    const hour = new Date().getHours();
    const sound = state.outfit.form ? '嗷呜' : '喵';
    if (state.hunger < 30) return sound + '，等你等到肚子咕咕叫啦。';
    if (state.joy < 30) return '你来啦！今天想多蹭蹭你。';
    return pickLine([
      sound + '！给你留了前排的位置。',
      hour < 6
        ? '还没睡呀？陪你看一会儿。'
        : hour < 12
          ? '早呀，今天也和惜乔一起加油！'
          : hour < 18
            ? '下午好，一起看看惜乔的新照片？'
            : '晚上好呀，今天辛苦啦。',
      state.outfit.form ? '小老虎报到，今天也要开心！' : '你一来，我的尾巴就翘起来啦！',
    ]);
  }
  const greeting = $('petGreeting');
  function positionGreeting() {
    if (greeting.hidden) return;
    const box = buddy.getBoundingClientRect();
    const center = box.left + box.width / 2;
    const left = clamp(
      center - greeting.offsetWidth / 2,
      12,
      document.documentElement.clientWidth - greeting.offsetWidth - 12,
    );
    const below = box.top < greeting.offsetHeight + 22;
    greeting.classList.toggle('below', below);
    greeting.style.left = left + 'px';
    greeting.style.top = (below ? box.bottom + 9 : box.top - greeting.offsetHeight - 6) + 'px';
    greeting.style.setProperty('--tip', clamp(center - left - 5, 14, greeting.offsetWidth - 25) + 'px');
  }
  function greetOnce() {
    if (read('quiet.' + key)) return;
    if (document.hidden) {
      document.addEventListener('visibilitychange', greetOnce, { once: true });
      return;
    }
    if (drag || buddy.classList.contains('yielding') || document.querySelector('dialog[open]')) return;
    greeting.textContent = hello();
    greeting.hidden = false;
    positionGreeting();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      greeting.animate(
        [
          { opacity: 0, transform: 'translateY(5px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: 240 },
      );
    setTimeout(() => (greeting.hidden = true), 4200);
  }
  const tasks = {
    clip: ['看切片', 3, '#/clips', '看一条直播切片'],
    dy: ['看抖音', 3, '#/works', '看乔乔的抖音作品或主页'],
    submit: ['投稿', 2, '#/submit', '成功发布一份作品'],
    note: ['留言', 2, '#/wall', '成功贴一张应援便签'],
  };
  // 每天四项任务共 10 份。成长值是累计喂养数，不设额外日期门槛。
  const dailyFeeds = 10;
  const threshold = [
    0, 3, 8, 16, 27, 39, 55, 72, 92, 115, 140, 168, 197, 230, 265, 302, 341, 384, 428, 475, 525, 577, 631,
    688, 747, 809, 873, 939, 1009, 1080,
  ];
  const maxXp = threshold.at(-1);
  function level() {
    return threshold.filter((t) => state.xp >= t).length;
  }
  function feed() {
    if (state.counts.feed >= dailyFeeds) return '今天已喂满 10 次，剩下的虎粮留到明天。';
    if (state.food < 1) return '虎粮吃完啦，去「赚虎粮」做任务吧。';
    if (!state.began) state.began = Date.now();
    if (!state.counts.feed) state.days++;
    state.food--;
    state.xp = Math.min(maxXp, state.xp + 1);
    return '';
  }
  const taskNotice = $('taskNotice');
  let flashTimeout,
    watch = null;
  function flash(text) {
    clearTimeout(flashTimeout);
    const destination = document.querySelector('dialog[open]') || document.body;
    if (taskNotice.parentElement !== destination) destination.append(taskNotice);
    taskNotice.textContent = text;
    taskNotice.hidden = false;
    flashTimeout = setTimeout(() => (taskNotice.hidden = true), 4400);
  }
  function earn(type, account) {
    if (!key || key !== account || !Object.hasOwn(tasks, type)) return;
    if (memberMode()) {
      if (!canAct()) return;
      const viewing = type === 'clip' || type === 'dy';
      return syncPet(viewing ? { action: 'finish', task: type } : null, account, (data, previous) => {
        const reward = viewing
          ? data.earned
          : !previous?.state.done[type] && data.state.done[type]
            ? tasks[type][1]
            : 0;
        if (reward) cloudNote(tasks[type][0] + '完成，虎粮 +' + reward + '，现有 ' + state.food + ' 份');
      });
    }
    // 从该账号最新存档结算，避免在多个标签重复领取同一项。
    const apply = () => {
      if (key !== account) return;
      restore();
      if (state.done[type]) return;
      state.done[type] = true;
      state.food += tasks[type][1];
      rememberDay('task', tasks[type][1]);
      commit();
      const message = tasks[type][0] + '完成，虎粮 +' + tasks[type][1] + '，现有 ' + state.food + ' 份';
      if (nest.open) {
        notice = message;
        panel();
      } else flash(message);
    };
    if (navigator.locks) navigator.locks.request('qiaoqiao-food-' + account, apply);
    else apply();
  }
  // 只记录从本站作品入口离开、返回的时间。不读取其他网站的浏览内容。
  function startWatch(e) {
    if (e.defaultPrevented || !key || e.button > 1) return;
    const a = e.target.closest('a[target="_blank"]');
    if (!a) return;
    const link = new URL(a.href);
    if (!['http:', 'https:'].includes(link.protocol) || link.origin === location.origin) return;
    const isDouyin =
      link.hostname === 'www.douyin.com' && /^\/(?:(?:video|note)\/\d+|user\/[\w-]+)/.test(link.pathname);
    const type = a.closest('.clip') ? 'clip' : isDouyin ? 'dy' : '';
    if (type) {
      startTimer(type);
      watch = { type, account: key, click: Date.now(), left: 0 };
    }
  }
  function depart() {
    if (watch && !watch.left) {
      if (Date.now() - watch.click > 8000) {
        watch = null;
        return;
      }
      watch.left = Date.now();
    }
  }
  async function returnFromWork() {
    if (document.hidden) return;
    const checked = identityCheck();
    if (!watch?.left) return;
    const pending = watch;
    watch = null;
    const elapsed = Date.now() - pending.left;
    if (elapsed < 10000) {
      if (!state.done[pending.type]) flash('观看满 10 秒后回到猫咖，即可领虎粮。');
      return;
    }
    await checked;
    earn(pending.type, pending.account);
  }
  document.addEventListener('click', startWatch);
  document.addEventListener('auxclick', startWatch);
  window.addEventListener('blur', depart);
  window.addEventListener('focus', returnFromWork);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) depart();
    else {
      returnFromWork();
      wallpaper();
    }
  });
  const playback = new WeakMap();
  document.addEventListener(
    'timeupdate',
    (e) => {
      const v = e.target;
      if (!v.matches?.('.clip video') || document.hidden || v.paused) return;
      let record = playback.get(v);
      if (!record || record.account !== key || record.date !== state.date) {
        record = { last: v.currentTime, played: 0, account: key, date: state.date };
        startTimer('clip');
      }
      const delta = v.currentTime - record.last;
      if (delta > 0 && delta < 1) record.played += delta;
      record.last = v.currentTime;
      playback.set(v, record);
      if (record.played >= 10 && !state.done.clip && !record.claimed) {
        record.claimed = true;
        earn('clip', record.account);
      }
    },
    true,
  );
  // 公共模块收到成功响应后才会 reset 对应表单。每次提交只监听该表单，失败不计奖。
  const pendingForms = new WeakMap();
  document.addEventListener(
    'submit',
    (e) => {
      const form = e.target;
      if (!['smWallForm', 'smSubmitForm'].includes(form.id)) return;
      if (memberMode() && pendingLegacy) {
        e.preventDefault();
        e.stopImmediatePropagation();
        cloudNote('请先打开乔乔猫选择存档，再提交作品或留言。');
        return;
      }
      const account = key;
      if (pendingForms.has(form)) form.removeEventListener('reset', pendingForms.get(form));
      const complete = () => {
        if (account) earn(form.id === 'smWallForm' ? 'note' : 'submit', account);
      };
      pendingForms.set(form, complete);
      form.addEventListener('reset', complete, { once: true });
    },
    true,
  );
  function pantry() {
    return `<div class="missions">${Object.entries(tasks)
      .map(
        ([id, [label, bowls, href, desc]]) =>
          `<a href="${href}" class="${state.done[id] ? 'complete' : ''}"><span>${label}<small>${desc}</small></span><b>${state.done[id] ? '✓ 已领' : '+' + bowls + ' 份　→'}</b></a>`,
      )
      .join('')}</div>
      <p class="care-tip">${memberMode() ? '北京时间' : '本地时间'}每天零点刷新，每项限领一次。站内切片播放满 10 秒即可领取。外站无法核实播放时长，从这里打开切片、抖音原作或乔乔的抖音主页，离开本页满 10 秒再回来即可领取。</p>
      <p class="care-tip">四项任务每天共 10 份虎粮，可累积。每天最多喂 10 份，每份增加 1 点成长。15 级解锁小老虎，1080 点升到 30 级。中断不会掉级。</p>`;
  }

  let key = '',
    state,
    tab = 'care',
    notice = '',
    guest = clamp(Number(read('guest')) || 1, 1, 3),
    identity = '',
    drag = null,
    identityRequest = null;

  function defaultPet() {
    return {
      xp: 0,
      food: 3,
      days: 0,
      began: 0,
      done: {},
      hunger: 65,
      joy: 68,
      last: Date.now(),
      date: day(),
      counts: { pat: 0, feed: 0, play: 0 },
      outfit: { form: 0, hat: 0, eyes: 0, neck: 0, fur: 0 },
      x: 1,
      y: 1,
      fade: 8,
      mini: false,
    };
  }
  function settle() {
    const hours = Math.floor((Date.now() - state.last) / 3600000);
    if (hours > 0) {
      state.hunger = Math.max(10, state.hunger - 4 * hours);
      state.joy = Math.max(10, state.joy - 3 * hours);
      state.last += hours * 3600000;
    }
    if (state.date !== day()) {
      state.date = day();
      state.counts = defaultPet().counts;
      state.done = {};
    }
  }
  function restore() {
    state = defaultPet();
    const old = read(key);
    if (!old || typeof old !== 'object') return;
    for (const [k, max] of Object.entries({
      xp: maxXp,
      food: 100000,
      days: 100000,
      began: Date.now(),
      hunger: 100,
      joy: 100,
      last: Date.now(),
      fade: maxFade,
      x: 1,
      y: 1,
    })) {
      if (Number.isFinite(old[k])) state[k] = clamp(old[k], 0, max);
    }
    if (!Number.isFinite(old.food)) {
      // 初版互动存档保留已选装扮和可用进度，新的计时从首次实际喂粮开始。
      state.xp = Math.min(state.xp, 75);
      old.counts = { ...old.counts, feed: 0 };
    }
    if (old.date === day()) for (const t in tasks) if (old.done?.[t] === true) state.done[t] = true;
    state.mini = old.mini === true;
    if (old.room) state.room = old.room;
    if (Array.isArray(old.footprints)) state.footprints = old.footprints.slice(-90);
    if (old.date === day())
      for (const a in actions)
        state.counts[a] = clamp(Math.floor(Number(old.counts?.[a]) || 0), 0, a === 'feed' ? dailyFeeds : 3);
    for (const k in clothing) {
      const i = old.outfit?.[k];
      if (Number.isInteger(i) && clothing[k][i]?.[1] <= level()) state.outfit[k] = i;
    }
    settle();
  }

  // 游客按本地自然日记足迹，会员只读服务端确认的记录。
  const localDate = () =>
    state.date
      .split('-')
      .map((v) => v.padStart(2, '0'))
      .join('-');
  function rememberDay(action, earned = 0, previous = level()) {
    const date = localDate();
    const rows = (state.footprints || []).filter(
      (r) => r?.date <= date && Date.parse(date) - Date.parse(r.date) < 90 * 86400000,
    );
    let row = rows.at(-1);
    if (row?.date !== date) {
      row = { date };
      rows.push(row);
    }
    Object.assign(row, { feed: state.counts.feed, pat: !!state.counts.pat, play: !!state.counts.play });
    if (action === 'wear' || action === 'room') row[action] = true;
    if (earned) row.earned = (row.earned || 0) + earned;
    if (level() > previous) row.level = level();
    state.footprints = rows;
  }
  // 主站的会员身份与可选的宠物云存档分开处理。
  let hasPetApi = true;
  const memberMode = () => hasPetApi && key.startsWith('member.');
  let cloud = null,
    syncFailed = false,
    pendingLegacy = null,
    chain = Promise.resolve();
  const petUrl = '/api/member/qiaoqiao-pet';
  function device() {
    const { x, y, fade, mini } = state;
    return { x, y, fade, mini };
  }
  function commit() {
    if (key) {
      if (memberMode()) write('device.' + key, device());
      else write(key, state);
    }
    draw();
  }
  function switchPet(next, name) {
    identity = name;
    if (key === next) {
      if (!memberMode() && state.date !== day()) {
        settle();
        commit();
        if (nest.open) panel();
      } else if (level() !== drawnLevel) {
        draw();
        if (nest.open) panel();
      }
      return;
    }
    drag = null;
    watch = null;
    room?.close();
    journal?.close();
    key = next;
    cloud = null;
    syncFailed = false;
    pendingLegacy = null;
    notice = '';
    tab = 'care';
    taskNotice.hidden = true;
    if (memberMode()) {
      const previous = read('device.' + key) || read(key);
      state = defaultPet();
      for (const k of ['x', 'y', 'fade'])
        if (Number.isFinite(previous?.[k])) state[k] = clamp(previous[k], 0, k === 'fade' ? maxFade : 1);
      state.mini = previous?.mini === true;
    } else restore();
    publishShelf();
    draw();
    if (nest.open) panel();
  }
  function legacyChoice() {
    for (const k of [key, 'guest.' + guest, 'offline']) {
      const old = read(k);
      if (!old || read('imported.' + k) || !old.outfit) continue;
      if (
        !old.xp &&
        !old.room &&
        old.food === 3 &&
        !Object.values(old.outfit).some(Boolean) &&
        !Object.keys(old.done || {}).length
      )
        continue;
      return {
        key: k,
        name: k === key ? '本机会员存档' : k === 'offline' ? '离线小窝' : '游客小窝 ' + guest,
        old,
      };
    }
    return null;
  }
  function cloudNote(message) {
    if (nest.open) {
      notice = message;
      panel();
    } else flash(message);
  }
  // 仅排队发送动作。任何设备都不直接回写整份会员存档。
  function syncPet(body = null, account = key, after = null) {
    if (!memberMode() || key !== account) return;
    chain = chain.then(async () => {
      if (key !== account || !memberMode()) return;
      const memberId = Number(account.split('.')[1]);
      const previous = cloud;
      try {
        const response = await fetch(petUrl, {
          method: body ? 'POST' : 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
          headers: body ? { 'Content-Type': 'application/json' } : {},
          body: body ? JSON.stringify({ ...body, memberId }) : undefined,
          signal: AbortSignal.timeout(8500),
          keepalive: body?.action === 'begin',
        });
        if (key !== account) return;
        // 未部署宠物接口时，主站的兜底路由会要求管理员登录。
        // 这条 401 与水友会话无关，仅首次读取允许转为按账号存储。
        const adminFallback =
          response.status === 401 &&
          (await response.json().catch(() => null))?.error === '请先登录管理员账号';
        if (key !== account) return;
        if (!body && !previous && (response.status === 404 || adminFallback)) {
          hasPetApi = false;
          syncFailed = false;
          restore();
          publishShelf();
          draw();
          if (nest.open) panel();
          return;
        }
        if (response.status === 401 && !adminFallback) {
          switchPet('guest.' + guest, '游客小窝 ' + guest);
          return;
        }
        if (!response.ok) {
          if (body && [400, 409].includes(response.status)) {
            const error = await response.json();
            if (key !== account) return;
            cloudNote(error.error || '操作未完成，正在刷新。');
            if (response.status === 409) identityCheck(true);
            return;
          }
          throw Error('cloud unavailable');
        }
        const data = await response.json();
        if (key !== account) return;
        if (data.memberId !== memberId || !data.state || !Number.isSafeInteger(data.revision))
          throw Error('invalid snapshot');
        if (previous && data.revision < previous.revision) return;
        const recovered = syncFailed;
        cloud = data;
        syncFailed = false;
        pendingLegacy = data.revision === 0 ? legacyChoice() : null;
        state = { ...data.state, ...device() };
        publishShelf();
        if (!drag) draw();
        if (
          nest.open &&
          (body ||
            recovered ||
            !previous ||
            previous.revision !== data.revision ||
            previous.level !== data.level ||
            previous.state.date !== state.date ||
            previous.state.last !== state.last)
        )
          panel();
        if (after) after(data, previous);
      } catch {
        if (key !== account) return;
        syncFailed = true;
        if (body) cloudNote('暂时无法确认结果，请重新同步后查看。');
        else if (nest.open) panel();
        window.dispatchEvent(new Event('qiao-progress'));
      }
    });
    return chain;
  }
  function canAct() {
    if (!memberMode()) return true;
    if (syncFailed || !cloud) {
      cloudNote('正在连接云端，请稍后重试。');
      identityCheck();
      return false;
    }
    if (pendingLegacy) {
      cloudNote('请先打开乔乔猫，选择是否继承本机存档。');
      return false;
    }
    return true;
  }
  function publishShelf() {
    window.QiaoPet.onShelf?.(
      key,
      cloud?.journalVersion === 1 ? state.favorites || [] : memberMode() && !cloud ? null : undefined,
    );
  }
  window.QiaoPet.refreshShelf = () => {
    if (key) publishShelf();
  };
  // 每日一考答对领到虎粮后，重新读取会员存档并刷新浮窗/小窝面板
  window.QiaoPet.refresh = () => (memberMode() ? identityCheck() : Promise.resolve());
  window.QiaoPet.favorite = async (item, active) => {
    if (cloud?.journalVersion !== 1 || !canAct()) return false;
    let ok = false;
    await syncPet({ action: 'favorite', item, active }, key, () => {
      ok = true;
    });
    return ok;
  };
  function startTimer(type) {
    if (memberMode() && canAct() && !state.done[type]) syncPet({ action: 'begin', task: type });
  }
  function syncStatus() {
    if (!memberMode()) return '';
    if (syncFailed)
      return '<div class="sync-box">云端暂时不可用，已暂停养成。<button data-cloud="retry">重新同步</button></div>';
    if (!cloud) return '<p class="care-tip">正在读取会员存档…</p>';
    if (pendingLegacy) {
      const xp = Number(pendingLegacy.old.xp) || 0,
        food = Number(pendingLegacy.old.food) || 0;
      return `<div class="sync-box"><b>带乔乔猫一起搬家？</b><p>${pendingLegacy.name} · ${xp} 点成长 · ${food} 份虎粮</p><p>首次建档只能选择一次，原存档会留在这台设备上。</p><div class="tools"><button data-cloud="import">继承到云端</button><button data-cloud="create">全新开始</button></div></div>`;
    }
    return '';
  }
  function identityCheck(force = false) {
    if (!identityRequest)
      identityRequest = loadIdentity(force).finally(() => {
        identityRequest = null;
      });
    return identityRequest;
  }
  async function loadIdentity(force = false) {
    try {
      let who = null;
      const memberUI = window.NNMemberUI;
      if (!force && memberUI) {
        if (typeof memberUI.ready === 'function') {
          who = await memberUI.ready();
        } else if (typeof memberUI.getState === 'function') {
          const st = memberUI.getState();
          if (st && st.loaded) who = st;
        }
        if (who && who.ok === false) throw Error();
      }
      if (!who || typeof who.logged_in !== 'boolean') {
        const response = await fetch('/api/member/me', {
          cache: 'no-store',
          credentials: 'same-origin',
          signal: AbortSignal.timeout(6500),
        });
        if (!response.ok) throw Error();
        who = await response.json();
      }
      if (who.logged_in === true && Number.isSafeInteger(who.member?.id) && who.member.id > 0) {
        switchPet('member.' + who.member.id, who.member.display_name || who.member.username || '已登录会员');
        await syncPet();
      } else if (who.logged_in === false) switchPet('guest.' + guest, '游客小窝 ' + guest);
      else throw Error();
    } catch {
      if (memberMode()) {
        syncFailed = true;
        if (nest.open) panel();
        window.dispatchEvent(new Event('qiao-progress'));
      } else switchPet('offline', '离线小窝');
    }
  }
  window.addEventListener('nn-member-change', async () => {
    // 登录变化可能发生在旧账号的请求期间，必须再读取一次最新身份。
    await identityRequest;
    await identityCheck();
  });

  // 分层矢量造型。全站浮窗和衣柜预览共用同一只猫。
  function sprite(previewForm) {
    const { hat, eyes, neck, fur } = state.outfit;
    const hats = [
      '<path fill="#ffd965" d="M52 35 43 9 63 20 73 4 85 20 107 10 96 37Z"/><path fill="#ff8bab" d="m73 16 6 7-6 6-6-6Z" stroke-width="1.8"/>',
      '<g fill="#fa7295" transform="rotate(-12 74 23)"><path d="M73 25Q38-4 43 26T73 25Q105-4 105 25T73 25"/><circle cx="74" cy="26" r="9" fill="#ffe780"/></g>',
      '<path d="M42 39C18 6 108-4 112 18Q119 31 103 39Z" fill="#ad3456"/><path d="M72 12 66 5M50 31Q81 22 100 29" fill="none"/><circle cx="95" cy="18" r="5" fill="#ffe789"/>',
      '<path fill="#fff9ef" d="M53 40Q18-1 39-4Q52-4 62 38M84 38Q96-11 111-4Q126 2 94 41"/><path d="m40 8 13 20m54-20L95 28" stroke="#fa9ab1" stroke-width="6"/>',
      '<path fill="#8864b5" d="M35 39 59 2 103-6 87 9 109 37Z"/><path fill="#ffc34f" d="M41 27 101 25 106 40 34 38Z"/><ellipse fill="#5b467f" cx="72" cy="39" rx="51" ry="7"/><circle cx="102" cy="-5" r="6" fill="#ffef85"/>',
    ];
    hats.push(hats[2].replace('#ad3456', '#6b6abc'));
    hats.push(
      hats[0].replace('#ffd965', '#ff9db6'),
      hats[0].replace('#ffd965', '#8deada').replace('#ff8bab', '#956efa'),
    );
    const glasses = [
      '<g fill="#392530"><rect x="29" y="61" width="39" height="27" rx="12"/><rect x="80" y="61" width="39" height="27" rx="12"/><path d="M68 69Q74 65 80 69M20 63 29 68M119 68 128 63" fill="none"/></g><path stroke="white" stroke-width="4" d="m38 75 8-8m-3 13 5-5m42 0 8-8m-3 13 5-5"/>',
      '<path fill="#ffdc51" d="m47 60 4 10 11 1-8 7 2 10-9-5-9 5 2-10-8-7 11-1ZM101 60l4 10 11 1-8 7 2 10-9-5-9 5 2-10-8-7 11-1Z"/>',
      '<g fill="#fff9"><circle cx="47" cy="74" r="18"/><circle cx="101" cy="74" r="18"/></g><path d="M65 72Q74 66 83 72" fill="none"/><path stroke-width="7" d="M48 71v7m52-7v7"/>',
      '<path fill="#fa7089" d="M47 88C5 59 43 52 47 66C58 50 88 62 47 88M101 88C59 59 97 52 101 66C112 50 142 62 101 88"/><path d="M66 73H82"/>',
    ];
    glasses.push(glasses[0].replace('#392530', '#d7436c'));
    glasses.push(
      [47, 101]
        .map(
          (x) => `<g transform="translate(${x} 74)">
      <ellipse rx="10.8" ry="13" fill="#422637"/><path d="M-8 4Q0 10 8 3Q6 12 0 12T-8 4" stroke="none" fill="#cb7542"/>
      <circle cx="-3" cy="-5" r="4" fill="#fff" stroke="none"/><circle cx="4" cy="3" r="2" fill="#fff5bb" stroke="none"/>
    </g>`,
        )
        .join(''),
    );
    glasses.push(glasses[0].replace('#392530', '#335595'));
    // 双层银框、烟紫镜片和镜腿十字花，避免多处渲染时 SVG 标识冲突。
    const lens = `<path d="M26 63Q41 58 64 63Q70 65 67 76L65 82Q63 89 47 89Q32 90 28 83L24 70Q23 65 26 63Z" fill="#342638" stroke-width="5"/>
        <path d="M26 63Q41 58 64 63Q70 65 67 76L65 82Q63 89 47 89Q32 90 28 83L24 70Q23 65 26 63Z" fill="#353148" stroke="#dfdfed" stroke-width="2.4"/>
        <path d="M30 77Q45 85 63 73L61 82Q50 89 34 84Z" fill="#665a7d" stroke="none"/>
        <path d="M37 74 45 66M43 76 50 69" stroke="#fffcfe" stroke-width="2.7"/>
        <g transform="translate(25 70)" stroke-width="1.4" fill="#fff9f2">
          <path d="M0-11 4-7 2-3 6-4 10 0 6 4 2 2 4 8 0 13-4 8-2 2-6 4-10 0-6-4-2-3-4-7Z"/>
          <path d="M0-7V8M-6 0H6" stroke="#898599" stroke-width="1.1"/>
          <circle r="2" fill="#b6b2ca"/>
        </g>`;
    glasses.push(
      `<path d="M65 70Q74 64 83 70" stroke-width="6"/><path d="M65 70Q74 64 83 70" stroke="#dedeee" stroke-width="2"/>${lens}<g transform="translate(148 0) scale(-1 1)">${lens}</g>`,
    );
    const collars = [
      '',
      '<path fill="#ee6e90" d="M74 121 54 110V136L74 126 94 136V110Z"/><circle fill="#ffe568" cx="74" cy="123" r="6"/>',
      '<path stroke="#bf344b" stroke-width="7" d="M52 116Q74 128 96 116" fill="none"/><circle fill="#ffdd68" cx="74" cy="125" r="10"/><path d="M67 124H81M74 125V134"/>',
      '<path fill="#75c9c5" d="M37 109Q73 121 112 109L108 122 119 142H100L91 128Q61 134 38 124Z"/><path stroke="#fff2e7" d="M57 116v11m15-9v10m15-11v10M104 134h8"/>',
    ];
    collars.push(
      collars[1].replace('#ee6e90', '#5a9aff'),
      collars[2].replace('#bf344b', '#6b56c4').replace('#ffdd68', '#fff3a2'),
    );
    const form = Number.isInteger(previewForm) ? previewForm : state.outfit.form || 0;
    if (form) {
      const coat =
        form === 3
          ? '#51577e'
          : form === 2
            ? '#fffaf1'
            : ['#ffb44d', '#ff943c', '#dfa26d', '#ffb4bd', '#91dbc7', '#c5b6f9', '#ffc633'][fur];
      const stripe = form === 3 ? '#ffde8d' : form === 2 ? '#6a7396' : '#673629';
      const side = `<circle cx="28" cy="43" r="21" fill="${coat}"/>
        <circle cx="28" cy="43" r="13" fill="#ff959e"/><path d="M15 34Q19 24 31 25" stroke="#fff4c9" stroke-width="3" fill="none"/>`;
      const cheek = `<path fill="${stripe}" stroke="none" d="M18 54Q29 55 36 61L16 61ZM12 69 28 75 12 79ZM11 87 26 85 14 94Z"/>
        <ellipse cx="34" cy="94" rx="10" ry="5.3" fill="#ff8c94" stroke="none"/>
        <path stroke="#ffdad4" stroke-width="1.6" d="m31 92-2 4m7-4-2 4"/>
        <path d="M19 90 4 87M20 98 7 101" fill="none" stroke-width="2.5"/>`;
      return `<svg viewBox="-4 -13 156 160" aria-hidden="true"><g stroke="#382332" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round">
        ${side}<g transform="translate(148 0) scale(-1 1)">${side}</g>
        <path fill="${coat}" d="M13 72Q21 29 74 30Q127 29 135 72L140 84 135 85 140 96 134 96Q126 124 74 124Q22 124 14 96L8 96 13 85 8 84Z"/>
        <path fill="#fff6dc" stroke="none" d="M17 96Q27 82 47 91Q57 83 74 88Q91 83 101 91Q121 82 131 96Q123 122 74 122Q25 122 17 96"/>
        ${cheek}<g transform="translate(148 0) scale(-1 1)">${cheek}</g>
        <g transform="translate(8 -5) scale(.89 .92)">${hats[hat]}</g>
        <path stroke="${stripe}" fill="none" stroke-width="4.3" d="M63 39Q74 37 85 39M66 47H82M74 38V55M62 56Q74 54 86 56"/>
        ${form === 3 ? '<path fill="#ffdf8c" stroke="none" d="M43 39 46 46 53 48 46 51 43 58 40 51 33 48 40 46ZM105 39 108 46 115 48 108 51 105 58 102 51 95 48 102 46Z"/>' : ''}
        ${glasses[eyes]}
        <path fill="#ff8997" d="M68 90Q74 87 80 90Q79 94 74 96Q69 94 68 90Z" stroke-width="2.7"/>
        <path d="M68 101Q74 114 80 101" fill="#ff8492" stroke-width="2.5"/>
        <path d="M61 98Q67 105 74 96Q81 105 87 98" fill="#fff6dc" stroke-width="2.8"/>
        <path d="M54 96h.1M59 92h.1M94 96h.1M89 92h.1" stroke="${stripe}" stroke-width="2.4"/>
        <path fill="#fff7e6" d="M26 124Q26 109 42 108Q59 108 60 124Q60 135 43 134Q26 135 26 124ZM88 124Q89 108 106 108Q122 109 122 124Q122 135 105 134Q88 135 88 124Z"/>
        <path d="M37 126v6m10-6v6m54-6v6m10-6v6" stroke-width="2.3"/>${collars[neck]}
      </g></svg>`;
    }
    return `<svg viewBox="-4 -13 156 160" aria-hidden="true">
      <g stroke="#372431" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round">
      <path fill="${colors[fur]}" d="M19 67Q11 15 26 21L54 40Q73 35 95 40L121 21Q135 15 128 68C154 112 109 124 74 123C32 123-4 107 19 67Z"/>
      <path fill="#ff9fb9" stroke="none" d="M25 55 24 32 45 46ZM104 46 124 32 122 55Z"/>
      ${hats[hat]}<path fill="#ffcbda" stroke-width="2" d="M52 41Q74 34 97 41Q96 55 77 60L80 51Q72 57 61 56L65 49Q58 53 47 52Z"/>
      ${fur === 6 ? '<path stroke="#aa6430" stroke-width="6" d="m22 78 6 3m-7 9 6-1m99-11-6 3m7 9-6-1"/>' : ''}${glasses[eyes]}
      <path fill="none" d="M64 96q5 9 10 0 5 9 10 0M4 80l15 4M6 98l14-3m108-11 16-4m-16 15 14 3"/>
      <path stroke="#ff94ab" stroke-width="7" d="M36 96h11m54 0h11"/>
      <path fill="${colors[fur]}" d="M29 128c-11-11 8-31 24-20 12 8 10 22-2 24q-14 2-22-4Zm90 0c11-11-8-31-24-20-12 8-10 22 2 24q14 2 22-4Z"/>
      <path fill="none" stroke-width="2" d="m36 123-1 7m9-6-1 7m69-8 1 7m-9-6 1 7"/>${collars[neck]}</g></svg>`;
  }
  function bounds() {
    const width = document.documentElement.clientWidth,
      height = innerHeight;
    return {
      x: Math.max(1, width - buddy.offsetWidth - 20),
      y: Math.max(1, height - buddy.offsetHeight - 22),
    };
  }
  function place() {
    const r = bounds();
    buddy.style.left = Math.round(10 + r.x * state.x) + 'px';
    buddy.style.top = Math.round(9 + r.y * state.y) + 'px';
    positionGreeting();
    checkOverlap();
  }
  // 保留拖好的位置。宽屏默认停在内容右侧，窄屏让开重要操作。
  let overlapFrame;
  function checkOverlap() {
    if (overlapFrame) return;
    overlapFrame = requestAnimationFrame(() => {
      overlapFrame = 0;
      const areas = document.querySelectorAll(
        '#view form, #view .letter-tools, .wall-links, .wall-tools, .issue-jump, .issue-actions, .issue-counts, .issue-print, .peak-list, .clip-browser, .issue-mail, #results .clip-summary, .album-tools, .term-foot, .lex-tools, .club-links, .club-tools, .form-grid, .vote-actions, .paw-calendar, #clubBody .club-minor, .log-day a, footer a, footer button',
      );
      const gutter = document.querySelector('header .shell').getBoundingClientRect().left;
      const dock = !drag && state.x === 1 && gutter >= 72;
      const scale = dock ? Math.min(1, (gutter - 19) / buddy.offsetWidth) : 1;
      buddy.style.scale = scale < 1 ? String(scale) : '';
      const box = {
        left: buddy.offsetLeft + buddy.offsetWidth * (1 - scale),
        top: buddy.offsetTop + buddy.offsetHeight * (1 - scale),
        right: buddy.offsetLeft + buddy.offsetWidth,
        bottom: buddy.offsetTop + buddy.offsetHeight,
      };
      // 临时让开“全部切片”等入口，保留用户拖动后保存的位置。
      let shift = 0;
      if (!drag) {
        for (const link of document.querySelectorAll('#view > .row > a')) {
          const r = link.getBoundingClientRect();
          if (r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top) {
            shift = r.bottom + 6 - box.top;
            if (box.bottom + shift > innerHeight - 4) shift = Math.max(4 - box.top, r.top - 6 - box.bottom);
            break;
          }
        }
      }
      box.top += shift;
      box.bottom += shift;
      const intersects = (el) => {
        const r = el.getBoundingClientRect();
        return r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top;
      };
      const album = $('albumRows');
      const wall = $('wallPost');
      const controls = document.querySelectorAll(
        '.cast-wrap, .collection-bar, .showlinks, .showcontrols, .home-actions, .home-photos>.row, .screening, .issue-ticket, .print-card .fav, .highlights .fav, .highlights .caption',
      );
      const overlaps =
        !drag &&
        ([...areas].some(intersects) ||
          [...controls].some(intersects) ||
          (wall && intersects(wall) && [...wall.querySelectorAll('[data-like]')].some(intersects)) ||
          (album && intersects(album) && [...album.querySelectorAll('.photo>div')].some(intersects)));
      // 操作区相邻时优先停到页边，不写回账号中保存的坐标。
      const side = overlaps && gutter >= 72;
      if (side) {
        const right = document.documentElement.clientWidth - 10;
        const dx = state.x >= 0.5 ? right - box.right : gutter - 8 - box.right;
        buddy.style.scale = String(Math.min(1, (gutter - 19) / buddy.offsetWidth));
        buddy.style.translate = dx + 'px 0';
      } else {
        buddy.style.translate = shift ? '0 ' + shift + 'px' : '';
      }
      buddy.classList.toggle('yielding', !!overlaps && !side);
      if (overlaps && !side) greeting.hidden = true;
      else if (!greeting.hidden) positionGreeting();
    });
  }
  window.addEventListener('scroll', checkOverlap, { passive: true });
  let readingTimer;
  window.addEventListener('scroll', () => {
    if (drag || !['home', 'works'].includes($('view').dataset.page)) return;
    buddy.classList.add('reading');
    clearTimeout(readingTimer);
    readingTimer = setTimeout(() => buddy.classList.remove('reading'), 460);
  }, { passive: true });
  window.addEventListener('hashchange', checkOverlap);
  if (window.ResizeObserver) new ResizeObserver(checkOverlap).observe($('view'));
  let drawnLevel;
  function draw() {
    drawnLevel = level();
    buddy.classList.toggle('mini', state.mini);
    buddy.innerHTML =
      sprite() +
      `<span>${state.outfit.form ? clothing.form[state.outfit.form][0] : '乔乔猫'} · Lv.${level()}</span>`;
    layer.style.opacity = state.fade / 100;
    // 保留原有 0–14% 的视觉效果，在新增范围内逐渐增强，避免高档位被截断。
    const strength = state.fade <= 14 ? state.fade / 14 : 1 + (state.fade - 14) / 24;
    document.documentElement.style.setProperty('--daily-strength', strength);
    place();
    window.dispatchEvent(new Event('qiao-progress'));
  }
  const bar = (name, value, max) =>
    `<label class="gauge">${name}<progress value="${value}" max="${max}"></progress><small>${value} / ${max}</small></label>`;
  function care() {
    const lv = level(),
      full = lv === threshold.length;
    return `<button class="foodbar" data-gofood>
      <span>虎粮 <b>${state.food}</b> 份</span><span>已喂 ${state.days} 天 · 今天 ${state.counts.feed}/${dailyFeeds} ›</span>
    </button>
    <div class="meters">
      ${bar('成长', state.xp, threshold[lv] || maxXp)}
      ${bar('饱腹', state.hunger, 100)}${bar('心情', state.joy, 100)}
    </div>
    <div class="treats">
      <button data-care="pat">摸摸<small>心情 +9</small></button>
      <button data-care="feed">喂虎粮<small>${state.counts.feed >= dailyFeeds ? '今日已喂满' : !state.food ? '暂无虎粮' : '消耗 1 份'}</small></button>
      <button data-care="play">逗猫<small>心情 +18</small></button>
    </div>
    <button class="trail-open" data-trail>成长图鉴与陪伴足迹　→</button>
    <p class="care-tip">${unlockTip(lv)}</p>
    <p class="care-tip">${full ? '每天还可以继续喂养和互动。' : '每份虎粮增加 1 点成长，距离下一级还差 ' + (threshold[lv] - state.xp) + ' 点。'}${lv >= 15 ? ' 在装扮里切换猫和虎。' : ' 15 级可变身小老虎。'}</p>
    ${state.counts.pat === 3 ? '<a class="bonus" href="https://www.douyin.com/video/7702728799179452901" target="_blank" rel="noopener noreferrer">乔乔猫的秘密 · 去看小猫 ↗</a>' : ''}`;
  }

  function wardrobe() {
    return Object.entries(clothing)
      .map(
        ([k, options]) =>
          `<div class="outfits"><b>${slotName[k]}</b><div>${options
            .map(
              ([name, required], i) =>
                `<button data-slot="${k}" data-index="${i}" aria-pressed="${(state.outfit[k] || 0) === i}" ${required > level() ? 'disabled' : ''}>${k === 'fur' ? `<i style="background:${colors[i]}"></i>` : ''}${name}${required > level() ? ' · Lv.' + required : ''}</button>`,
            )
            .join('')}</div></div>`,
      )
      .join('');
  }
  function preferences() {
    const guestMode = key.startsWith('guest.');
    return `<div class="prefs">
      ${guestMode ? `<label>游客存档<select id="guestSlot">${[1, 2, 3].map((i) => `<option value="${i}" ${i === guest ? 'selected' : ''}>游客小窝 ${i}</option>`).join('')}</select></label>` : ''}
      ${memberMode() ? '<p>等级、虎粮、喂养天数与装扮跟随会员账号。位置、大小与背景浓度仅保存在本设备。</p><div class="tools"><button data-cloud="retry">同步最新进度</button><button data-cloud="logout">退出会员登录</button></div>' : key.startsWith('member.') ? '<p>本站暂未启用云存档。进度和装扮按账号保存在当前浏览器，换设备后不会同步。</p><div class="tools"><button data-cloud="logout">退出会员登录</button></div>' : '<p>游客与离线进度只存于本机。</p><div class="tools"><button data-cloud="login">登录牛牛宇宙</button></div>'}
      ${persistent ? '' : '<p>浏览器存储已禁用，本机数据关闭后会丢失。</p>'}
      <label>每日背景 <output id="opacityVal">${state.fade}%</output>
      <input id="opacity" type="range" min="0" max="${maxFade}" step="1" value="${state.fade}"></label>
      <p>每天从相册随机选一张，放映室封面会更清晰。调到 0% 即可隐藏背景照片。</p>
      <div class="tools"><button data-tool="size">${state.mini ? '还原大小' : '缩小乔乔猫'}</button><button data-tool="reset">回到右下角</button></div>
      <div class="tools"><button data-tool="quiet" aria-pressed="${!!read('quiet.' + key)}">进站问候 · ${read('quiet.' + key) ? '已关闭' : '已开启'}</button></div>
      <p>拖动猫咪就能换位置，也可以用方向键微调。</p>
    </div>`;
  }
  function panel() {
    room?.refresh(notice);
    const keep = nest.scrollTop;
    const focused = document.activeElement;
    const focusKey = nest.contains(focused) ? focused?.dataset?.focus : null;
    nest.innerHTML = `<div class="nest-bar"><h2 id="nestTitle">乔乔猫的小窝</h2>
      ${room ? '<button id="visitDen"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 11 12 3 22 11M5 10V21H19V10M10 21V14H14V21"/></svg>我的房间</button>' : ''}
      <button id="nestSound" type="button" aria-label="声音：开（点击关闭）" aria-pressed="true" title="声音：开（点击关闭）"><svg class="snd-on" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor" stroke="none"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></svg><svg class="snd-off" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor" stroke="none"/><path d="m16.5 9.5 5 5m0-5-5 5"/></svg></button>
      <button id="shutNest" aria-label="收起小窝">×</button></div>
      <div class="roomscene">
        <button class="avatar" data-care="pat" aria-label="摸摸乔乔猫">${sprite()}</button>
        <div><small id="owner"></small><strong>Lv.${level()} · ${levels[level() - 1]}</strong>
        <p role="status"></p></div>
      </div>
      ${syncStatus()}<div class="nest-tabs">${[
        ['care', '陪伴'],
        ['food', '赚虎粮'],
        ['wardrobe', '装扮'],
        ['journal', '手账'],
        ['settings', '小窝设置'],
      ]
        .map(([k, n]) => `<button data-tab="${k}" aria-pressed="${k === tab}">${n}</button>`)
        .join('')}</div>
      <section class="nest-body">${tab === 'food' ? pantry() : tab === 'care' ? care() : tab === 'wardrobe' ? wardrobe() : preferences()}</section>`;
    $('owner').textContent =
      identity +
      (memberMode()
        ? syncFailed
          ? ' · 连接中断'
          : cloud?.revision
            ? ' · 已同步'
            : cloud
              ? ' · 首次建档'
              : ' · 同步中'
        : ' · 仅本机');
    nest.querySelector('.roomscene p').textContent =
      notice ||
      (state.hunger < 30
        ? '有点饿了，想吃小鱼干。'
        : state.joy < 30
          ? '有空陪我玩一会儿吗？'
          : '今天也和惜乔一起，开开心心。');
    nest.querySelectorAll('button').forEach((b, i) => (b.dataset.focus = String(i)));
    if (focusKey) nest.querySelector('[data-focus="' + focusKey + '"]')?.focus({ preventScroll: true });
    nest.scrollTop = keep;
    watchSound();
    syncNestSound();
  }
  // 互动语音（点击音效）：点击「摸摸 / 喂虎粮 / 逗猫」（含小窝头像）时播放，受声音开关控制
  // 连续点击只在最后一次点击后完整播放一次：每次点击都会重置等待定时器（防抖），
  // 停止点击约 220ms 后从音效池随机挑一段从头播放，且不会连续两次抽到同一段；
  // 正在完整播放期间再次点击不会中断当前播放（本次点击被忽略），播完后点击才会播下一段；
  // 以后新增音频只需把路径加到 CARE_VOICES 里。若声音开关关着则取消待播并不播放。
  const CARE_VOICES = [
    '/stars/qiaoqiao/assets/audio/care-voice.m4a',
    '/stars/qiaoqiao/assets/audio/care-voice-2.m4a',
    '/stars/qiaoqiao/assets/audio/care-voice-3.m4a',
    '/stars/qiaoqiao/assets/audio/care-voice-4.m4a',
    '/stars/qiaoqiao/assets/audio/care-voice-5.m4a',
    '/stars/qiaoqiao/assets/audio/care-voice-6.m4a',
    '/stars/qiaoqiao/assets/audio/care-voice-7.m4a',
    '/stars/qiaoqiao/assets/audio/care-voice-8.m4a',
    '/stars/qiaoqiao/assets/audio/care-voice-9.m4a',
    '/stars/qiaoqiao/assets/audio/care-voice-10.m4a',
    '/stars/qiaoqiao/assets/audio/care-voice-11.m4a',
    '/stars/qiaoqiao/assets/audio/care-voice-12.m4a',
    '/stars/qiaoqiao/assets/audio/care-voice-13.m4a',
    '/stars/qiaoqiao/assets/audio/care-voice-14.m4a',
  ];
  const CARE_VOICE_WAIT = 220;
  let careVoiceTimer = 0;
  let careVoiceAudio = null;
  let careVoiceLast = -1;
  let soundWatched = false;
  function syncNestSound() {
    const b = document.getElementById('nestSound');
    if (!b) return;
    const sound = window.QiaoSound;
    const on = !sound || typeof sound.isOn !== 'function' || sound.isOn();
    const tip = on ? '声音：开（点击关闭）' : '声音：关（点击开启）';
    b.title = tip;
    b.setAttribute('aria-label', tip);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function stopCareVoice() {
    clearTimeout(careVoiceTimer);
    careVoiceTimer = 0;
    if (careVoiceAudio) {
      try {
        careVoiceAudio.pause();
        careVoiceAudio.currentTime = 0;
      } catch (e) {}
    }
  }
  function watchSound() {
    if (soundWatched) return;
    const sound = window.QiaoSound;
    if (!sound || typeof sound.onChange !== 'function') return;
    soundWatched = true;
    sound.onChange((on) => {
      if (!on) stopCareVoice();
      syncNestSound();
    });
  }
  function pickCareVoice() {
    const n = CARE_VOICES.length;
    if (n <= 1) return CARE_VOICES[0];
    let i = Math.floor(Math.random() * n);
    if (i === careVoiceLast) i = (i + 1) % n;
    careVoiceLast = i;
    return CARE_VOICES[i];
  }
  function careVoice(k) {
    if (k !== 'pat' && k !== 'feed' && k !== 'play') return;
    watchSound();
    const sound = window.QiaoSound;
    if (!sound || typeof sound.play !== 'function' || !sound.isOn()) {
      stopCareVoice();
      return;
    }
    // 正在完整播放：这次点击不打断、不重播，等当前这段播完
    if (careVoiceAudio && !careVoiceAudio.ended && !careVoiceAudio.paused) return;
    clearTimeout(careVoiceTimer);
    careVoiceTimer = setTimeout(() => {
      careVoiceTimer = 0;
      if (!sound.isOn()) return;
      if (careVoiceAudio) {
        try {
          careVoiceAudio.pause();
          careVoiceAudio.currentTime = 0;
        } catch (e) {}
      }
      const audio = sound.play(pickCareVoice(), { volume: 0.8 });
      if (audio) careVoiceAudio = audio;
    }, CARE_VOICE_WAIT);
  }
  function play(k) {
    careVoice(k);
    if (memberMode()) {
      if (!canAct()) return;
      return syncPet({ action: k }, key, (data, previous) => {
        notice = data.level > previous.level ? levelUp(data.level) : reply(k);
        if (nest.open) {
          panel();
          bounce();
        }
      });
    }
    settle();
    const lv = level();
    if (k === 'feed') {
      const reason = feed();
      if (reason) {
        notice = reason;
        panel();
        return;
      }
    }
    state.counts[k] = Math.min(state.counts[k] + 1, k === 'feed' ? dailyFeeds : 3);
    state.hunger = clamp(state.hunger + (k === 'feed' ? 22 : k === 'play' ? -4 : 0), 10, 100);
    state.joy = clamp(state.joy + (k === 'feed' ? 4 : k === 'play' ? 18 : 9), 10, 100);
    notice = level() > lv ? levelUp(level()) : reply(k);
    rememberDay(k, 0, lv);
    commit();
    panel();
    bounce();
  }
  function bounce() {
    room?.bounce();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      nest
        .querySelector('.avatar svg')
        .animate(
          [
            { transform: 'translateY(0)' },
            { transform: 'translateY(-8px) rotate(-6deg)' },
            { transform: 'translateY(0)' },
          ],
          { duration: 390 },
        );
    }
  }
  nest.addEventListener('click', (e) => {
    if (e.target.closest('.missions a')) {
      nest.close();
      return;
    }
    if (e.target === nest) {
      nest.close();
      return;
    }
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (b.id === 'visitDen') {
      if (canAct()) {
        notice = '';
        room.open();
      }
      return;
    }
    if (b.id === 'shutNest') {
      nest.close();
      return;
    }
    if (b.id === 'nestSound') {
      if (window.QiaoSound && typeof window.QiaoSound.toggle === 'function') window.QiaoSound.toggle();
      watchSound();
      syncNestSound();
      return;
    }
    if (d.cloud === 'login') {
      if (!window.NNMemberUI) {
        cloudNote('登录组件暂时不可用。');
        return;
      }
      nest.close();
      window.NNMemberUI.init();
      window.NNMemberUI.openModal('login');
      return;
    }
    if (d.cloud === 'logout') {
      b.disabled = true;
      fetch('/api/member/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
        .then(async (response) => {
          if (!response.ok) throw Error();
          await identityRequest;
          if (window.NNMemberUI && typeof window.NNMemberUI.refresh === 'function') {
            await window.NNMemberUI.refresh({ force: true, broadcast: true, reason: 'logout' });
          }
          await identityCheck(true);
        })
        .catch(() => cloudNote('未能退出，请重试。'))
        .finally(() => (b.disabled = false));
      return;
    }
    if (d.cloud === 'retry') {
      notice = '';
      const account = key;
      identityCheck(true).then(() => {
        if (key === account && cloud && !syncFailed) cloudNote('已经同步到最新进度。');
      });
      return;
    }
    if (d.cloud === 'import' || d.cloud === 'create') {
      const source = pendingLegacy;
      if (!source) return;
      const account = key;
      for (const button of nest.querySelectorAll('[data-cloud]')) button.disabled = true;
      syncPet({ action: d.cloud, legacy: d.cloud === 'import' ? source.old : undefined }, account, () => {
        if (d.cloud === 'import') write('imported.' + source.key, true);
        cloudNote(d.cloud === 'import' ? '已继承本机存档。' : '云端小窝已建好。');
      });
      return;
    }
    if ('trail' in d) {
      nest.close();
      location.hash = '#/journey';
      return;
    }
    if (d.gofood !== undefined) {
      tab = 'food';
      notice = '';
      panel();
      return;
    }
    if (d.care) {
      play(d.care);
      return;
    }
    if (d.tab === 'journal') {
      if (journal && canAct()) journal.open();
      return;
    }
    if (d.tab) {
      tab = d.tab;
      notice = '';
      panel();
      return;
    }
    if (d.slot) {
      const item = clothing[d.slot]?.[d.index];
      if (!item || item[1] > level()) return;
      if (memberMode()) {
        if (canAct())
          syncPet({ action: 'wear', slot: d.slot, index: Number(d.index) }, key, () =>
            cloudNote('换好啦，今天是' + item[0] + '造型。'),
          );
        return;
      }
      state.outfit[d.slot] = Number(d.index);
      rememberDay('wear');
      notice = '换好啦，今天是' + item[0] + '造型。';
    } else if (d.tool === 'size') state.mini = !state.mini;
    else if (d.tool === 'quiet') {
      write('quiet.' + key, !read('quiet.' + key));
      greeting.hidden = true;
    } else if (d.tool === 'reset') {
      state.x = 1;
      state.y = 1;
      notice = '回到右下角啦。';
    } else return;
    commit();
    panel();
  });
  nest.addEventListener('change', (e) => {
    if (e.target.id === 'guestSlot' && key.startsWith('guest.')) {
      guest = Number(e.target.value);
      write('guest', guest);
      switchPet('guest.' + guest, '游客小窝 ' + guest);
      tab = 'settings';
      panel();
    }
  });
  nest.addEventListener('input', (e) => {
    if (e.target.id === 'opacity') {
      state.fade = clamp(Number(e.target.value), 0, maxFade);
      $('opacityVal').textContent = state.fade + '%';
      commit();
    }
  });
  let ignoreClick = false;
  buddy.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    ignoreClick = false;
    greeting.hidden = true;
    buddy.setPointerCapture(e.pointerId);
    const actual = buddy.getBoundingClientRect();
    drag = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: (actual.right - buddy.offsetWidth - 10) / bounds().x,
      y: (actual.bottom - buddy.offsetHeight - 9) / bounds().y,
    };
  });
  function moveBuddy(e) {
    if (e.pointerId !== drag?.id) return;
    const dx = e.clientX - drag.startX,
      dy = e.clientY - drag.startY;
    if (!ignoreClick && Math.hypot(dx, dy) < 5) return;
    ignoreClick = true;
    const size = bounds();
    state.x = clamp(drag.x + dx / size.x, 0, 1);
    state.y = clamp(drag.y + dy / size.y, 0, 1);
    place();
  }
  window.addEventListener('pointermove', moveBuddy);
  function drop(e) {
    if (e.pointerId !== drag?.id) return;
    if (e.type === 'pointerup') moveBuddy(e);
    drag = null;
    if (ignoreClick) commit();
  }
  ['pointerup', 'pointercancel'].forEach((t) => window.addEventListener(t, drop));
  window.addEventListener('blur', () => {
    if (drag) {
      drag = null;
      commit();
    }
  });
  buddy.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const r = bounds();
    state.x = clamp(state.x + ({ ArrowLeft: -16, ArrowRight: 16 }[e.key] || 0) / r.x, 0, 1);
    state.y = clamp(state.y + ({ ArrowUp: -16, ArrowDown: 16 }[e.key] || 0) / r.y, 0, 1);
    commit();
  });
  function openNest() {
    if (!key || document.querySelector('dialog[open]')) return;
    if (!memberMode()) settle();
    notice = '';
    tab = 'care';
    panel();
    greeting.hidden = true;
    nest.showModal();
    nest.scrollTop = 0;
  }
  $('openCompanion').addEventListener('click', () => buddy.click());
  buddy.addEventListener('click', async (e) => {
    if (ignoreClick && e.detail !== 0) {
      ignoreClick = false;
      return;
    }
    if (!key) {
      buddy.setAttribute('aria-busy', 'true');
      await identityCheck();
      buddy.removeAttribute('aria-busy');
    } else identityCheck();
    openNest();
  });
  window.addEventListener('resize', place);
  if (window.ResizeObserver) new ResizeObserver(place).observe(document.documentElement);
  if (window.ResizeObserver) new ResizeObserver(place).observe(buddy);
  window.addEventListener('storage', (e) => {
    if (!memberMode() && e.key === prefix + key && !drag) {
      restore();
      draw();
      if (nest.open) panel();
    }
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) returnFromWork();
  });
  setInterval(() => {
    if (!document.hidden) {
      if (!memberMode() && state.date !== day()) {
        settle();
        commit();
        if (nest.open) panel();
      }
      wallpaper();
      identityCheck();
    }
  }, 60000);
  async function personalHistory(signal) {
    const account = key;
    const res = await fetch(petUrl + '?journal=1', {
      cache: 'no-store',
      signal: signal || AbortSignal.timeout(8500),
    });
    if (!res.ok) throw Error();
    const data = await res.json();
    if (key !== account || data.memberId !== Number(account.split('.')[1])) throw Error();
    return { entries: data.entries || [], footprints: data.footprints || [] };
  }
  const journal = window.createQiaoJournal?.({
    info: () => ({
      identity,
      key,
      persistent,
      level: level(),
      days: state.days,
      xp: state.xp,
      food: state.food,
      room: state.room,
      online: cloud?.journalVersion === 1,
      capsule: state.capsule,
      revision: cloud?.revision,
    }),
    read,
    write,
    async entries() {
      return (await personalHistory()).entries;
    },
    async action(body) {
      if (!canAct() || cloud?.journalVersion !== 1) return false;
      let ok = false;
      await syncPet(body, key, () => {
        ok = true;
      });
      return ok;
    },
    leave: () => nest.close(),
  });
  const room = window.createQiaoRoom?.({
    info: () => ({
      identity,
      sprite,
      food: state.food,
      level: level(),
      room: state.room,
      cloud: memberMode(),
      supported: !memberMode() || cloud?.roomVersion === 1,
      synced: !memberMode() || !syncFailed,
      persistent,
    }),
    play,
    async save(layout, version, cost, bought) {
      notice = '';
      if (!canAct()) return false;
      if (memberMode()) {
        if (cloud.roomVersion !== 1) return false;
        let saved = false;
        await syncPet({ action: 'furnish', room: layout, version, cost }, key, () => {
          saved = true;
        });
        return saved;
      }
      if ((state.room?.version || 0) !== version || state.food < cost) {
        cloudNote('存档有变化，请取消后重新布置。');
        return false;
      }
      state.food -= cost;
      state.room = {
        ...layout,
        version: version + 1,
        owned: [...new Set([...(state.room?.owned || []), ...bought])],
      };
      rememberDay('room');
      commit();
      panel();
      return true;
    },
  });
  window.QiaoPet.journey = () => {
    if (!key) return null;
    if (memberMode() && (!cloud || syncFailed || pendingLegacy))
      return { pending: true, failed: syncFailed, legacy: !!pendingLegacy };
    const lv = level();
    return {
      identity,
      key,
      revision: cloud?.revision,
      outfit: state.outfit,
      online: memberMode(),
      persistent,
      history: cloud?.trailVersion === 1,
      date: memberMode() ? state.date : localDate(),
      level: lv,
      title: levels[lv - 1],
      food: state.food,
      days: state.days,
      xp: state.xp,
      feed: state.counts.feed,
      form: state.outfit.form || 0,
      next: threshold[lv],
      base: threshold[lv - 1],
      forms: clothing.form.map(([name, required], i) => ({
        name,
        required,
        xp: threshold[required - 1],
        image: sprite(i),
      })),
      footprints: memberMode() ? [] : state.footprints || [],
      began: state.began,
      nextUnlock: unlockTip(lv),
    };
  };
  window.QiaoPet.personalHistory = personalHistory;
  window.QiaoPet.visit = (dest) => {
    if (!key || document.querySelector('dialog[open]')) return;
    identityCheck();
    openNest();
    if (!nest.open || !canAct()) return;
    if (dest === 'journal') journal.open();
    else if (dest === 'room') room.open();
    else if (['wardrobe', 'food'].includes(dest)) {
      tab = dest;
      panel();
    }
  };
  state = defaultPet();
  draw();
  identityCheck().then(() => {
    // 直达入口只打开本人的房间，不从链接读取账号或覆盖布置。
    if (room && new URLSearchParams(location.search).get('room') === 'mine') {
      openNest();
      if (nest.open && canAct()) room.open();
    } else greetOnce();
  });
})();
