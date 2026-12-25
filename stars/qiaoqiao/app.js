/* 乔乔猫咖。作品使用公开静态封面并链接作者原帖。 */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const view = $('view');
  const shared = window.NiuniuStarModules;
  const fallback = '/stars/qiaoqiao/cover.jpg';
  const room = 'https://www.huya.com/31442620';
  const external = 'target="_blank" rel="noopener noreferrer"';
  const profiles = [
    [
      '乔乔乔大王',
      '68982149034',
      'MS4wLjABAAAAKy9g026pzDg8wcc07SKTKEFFx8Yir6J0CmxnU5tf9HImBs7FAKF-_k21Qo2OK-Y6',
    ],
    [
      '乔乔乔小王',
      '29427102132',
      'MS4wLjABAAAAepfoKOQOMgf4tWUjPKI5VPi_9RTz11PeonDx_0bHuYo2BvCO2u-_hgqXTDFn6ewp',
    ],
  ];
  // 视频取自大王，图文取自小王。只用对应原帖的公开静态封面。
  const works = [
    //qwer增添
    ['源千代', '蓝色星原', '7720922372857170673', '钢板成精了？'],
    ['嘟嘟嘟', '舞王僵尸', '7716908566770445029', '这你嘟我'],
    ['女医', '三角洲', '7713903606488013497', '曼波'],
    ['格温', 'lol', '7708188239055999717', '就在将将'],
    ['上官婉儿', '王者荣耀', '7700209900370262693', '后面的留下'],
    ['捷风', '无畏契约', '7697262316651587749', '手瓦神话暴力炸'],
    ['艾莲', '绝区零', '7684517874803721466', '“很”不高兴为您服务'],
    ['蕾米埃尔', '绝区零', '7670813301660051173', '抽卡给我抽好的呀'],
    ['姜月初', '万妖图录传', '7672231709190285413', '你刚刚提到了正太扭腰对吧'],
    ['萧薰儿', '斗破苍穹', '7668636869718941861', '三年之期已到'],
    ['霓虹', '无畏契约', '7670534745852376229', '这是啥子'],
    ['小南', '火影忍者', '7661592925113597361', '可曾在六点后穿三？'],
    ['Saber', 'Fate', '7661510697704080549', '又吃？'],
    ['弥海砂', '死亡笔记', '7660838227137301157', '在虐什么？'],
    ['小舞', '斗罗大陆', '7659286615583686053', '下一步准备老吴'],
    ['离恨烟', '王者荣耀', '7656745314057858235', '遥望玉京十二楼'],
    ['山田小姐', '超市后门吞云吐雾两人', '7652270031909004645', '开崩'],
    ['爻光', '崩坏：星穹铁道', '7652662106853116325', '这也泰难挺了'],
    ['流萤', '崩坏：星穹铁道', '7643299590926639013', '如果全世界指责你 那我蹲下抱抱你'],
    ['银狼', '崩坏：星穹铁道', '7648240004795329265', '依旧蛇形刁手'],
    ['焰影苇草', '明日方舟', '7635409167939338363', '你是说你只花了五分钟就让余额清零了？'],
    ['庄方宜', '明日方舟终末地', '7634413333605716155', '看完这段舞蹈能绷住的都是神人了'],
    ['孙尚香', '王者荣耀', '7622582437830815333', '还有更糟糕的？'],
    ['殷紫萍', '永劫无间', '7616470395215051441', '半改殷紫萍'],
    ['开拓者', '崩坏：星穹铁道', '7609978152249397413', '懂你意思'],
    ['爱弥斯', '鸣潮', '7608158524951365041', '如果是小爱的请求……'],
    ['庄方宜', '明日方舟终末地', '7604164114113465189', '生日快乐'],
    ['佩丽卡', '明日方舟终末地', '7603320903209254138', '我？？？'],
    ['陈千语', '明日方舟终末地', '7601380495591743097', 'we are falcons'],
    ['李慕婉', '仙逆', '7600335035656834170', '补药！'],
    //
    ['星神阿哈', '崩坏：星穹铁道', '7710214352695970149', '又在肘？'],
    ['暮蝶', '无畏契约', '7627487146228196027', '你要啥烟'],
    ['小猫', '造型手记', '7702728799179452901', '可是我本来就是小猫呀'],
    ['祀', '明日方舟：终末地', '7704597722871641573', '劲爆尾杀'],
    ['长沙站', '无畏契约', '7664104101193615098', '那颗黯淡的星星是我的故乡'],
    ['星神阿哈', '崩坏：星穹铁道', '7707625830864462714', '武魂融合技你怕不怕'],
    ['星神阿哈', '崩坏：星穹铁道', '7707208186051193467', '别怕，我更怕'],
    ['星神阿哈', '崩坏：星穹铁道', '7706834484347556325', '这你能秒我？'],
    ['星神阿哈', '崩坏：星穹铁道', '7708370171132055291', '哦咧咧哦啦啦'],
    ['厦门', '小王的日常', '7717933619134148977', '厦门 · 旅行相册'],
    ['成为自己', '小王的日常', '7714796472516166251', '可我还是想成为自己'],
    ['大画家', '小王的日常', '7703779055313228218', '大画家！'],
    ['背对背', '小王的日常', '7698685492615458171', '背对背'],
    ['Watch me', '小王的日常', '7697242124006063845', 'Watch me'],
    ['Oh nice', '小王的日常', '7696499411886688357', 'Ohnice'],
    ['纳尼', '小王的日常', '7715742254886968058', '纳尼'],
    ['破过西波哟', '小王的日常', '7716614759399226085', '破过西波哟～'],
    ['水瓶女', '小王的日常', '7697053333156170417', '史上无敌水瓶女'],
    ['Oh yeah', '小王的日常', '7696900203856966629', 'Ohyeah'],
    // 已核实原作但未公开展示独立封面的条目，在作品索引中保留。
    ['暮蝶', '无畏契约', '7620432588843221425', '好想像暮蝶这样活一次', false],
    ['流萤', '崩坏：星穹铁道', '7605412694254559099', '祝我梦到你', false],
    ['申鹤', '原神', '7511279489751092531', '申鹤花嫁', false],
    ['星', '崩坏：星穹铁道', '7541004425671216441', '谁敢和她对视三秒？', false],
    ['知更鸟与星期日', '崩坏：星穹铁道', '7527177255639813435', '知更鸟的狂热粉丝', false],
    ['暮蝶', '无畏契约', '7621023259882877093', '那又怎样', false],
  ].map(([name, series, id, subtitle, cover = true]) => {
    const daily = series === '小王的日常';
    return {
      name,
      series,
      id,
      subtitle,
      by: profiles[daily ? 1 : 0][0],
      daily,
      src: cover ? '/stars/qiaoqiao/covers/' + id + '.jpg' : '',
      href: 'https://www.douyin.com/' + (daily ? 'note/' : 'video/') + id,
    };
  });
  const showPhotos = works
    .filter((w) => w.src)
    .map((w) => ({
      id: -works.indexOf(w) - 1,
      title: w.daily ? w.subtitle : w.name + ' · ' + w.subtitle,
      daily: w.daily,
      tags: w.series,
      image_url: w.src,
      kind: 'wallpaper',
      aspect: 'mobile',
      author_nick: w.by,
      source_url: w.href,
      fromShow: true,
    }));
  const dailyPhotos = showPhotos.filter((g) => g.daily);
  const albums = ['全部', '竖屏写真', '横屏壁纸', 'Cos 封面', '小王的日常', '粉丝二创', '表情包'];

  const labels = {
    home: '首页',
    daily: '乔乔日报',
    journey: '我的陪伴足迹',
    vote: '每周选角',
    works: 'Cos 作品',
    rider: '骑手生涯',
    clips: '直播切片',
    stickers: '表情包',
    gallery: '写真相册',
    archive: '认识乔乔',
    memes: '直播间梗百科',
    wall: 'ihu 应援墙',
    submit: '水友投稿',
    quizbank: 'ihu考试',
  };
  const platforms = { bilibili: '哔哩哔哩', douyin: '抖音', huya: '虎牙', local: '站内播放' };
  const categories = { clip: '视频切片', gallery: '写真与二创', sticker: '表情包', meme: '直播间新梗' };
  const ui = {
    submitKind: 'clip',
    q: '',
    period: '',
    topic: '',
    sort: 'new',
    plat: '',
    limit: 12,
    series: '全部',
    album: '全部',
    photoQuery: '',
    fav: false,
  };
  const favKey = 'qiaoqiao.favorites.v1';
  let saved = new Set(),
    shelfKey = '',
    cloudShelf = false,
    loadingShelf = true;
  const readList = (k) => {
    try {
      const v = JSON.parse(localStorage.getItem(k));
      return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  };
  const storedShelf = () => (shelfKey === 'guest.1' ? favKey : favKey + '.' + shelfKey);
  const recentKey = () => 'qiaoqiao.recent.' + shelfKey;
  function recordView(item) {
    if (!shelfKey) return;
    try {
      localStorage.setItem(
        recentKey(),
        JSON.stringify([item, ...readList(recentKey()).filter((x) => x !== item)].slice(0, 12)),
      );
    } catch {}
  }
  let data = {
    star: { slug: 'qiaoqiao', name: '乔乔乔大王' },
    clips: [],
    notes: [],
    wallpapers: [],
    stickers: [],
    fanart: [],
    memes: [],
  };
  // 相框只引用公开展品编号。收藏只影响本机选图顺序，不放进房间存档。
  window.QiaoPet.portraits = () =>
    works
      .filter((w) => w.src)
      .map((w) => ({
        id: w.id,
        name: w.name,
        subtitle: w.subtitle,
        src: w.src,
        favorite: saved.has('cos:' + w.id),
      }))
      .sort((a, b) => Number(b.favorite) - Number(a.favorite));
  let ready = false,
    route = 'home',
    photoIndex = 0;
  let slide = 0,
    pictures = [],
    toastTimer;
  const esc = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  function url(value, backup = '') {
    if (!value) return backup;
    try {
      const u = new URL(value, location.origin);
      if (u.origin === location.origin || u.protocol === 'https:' || u.protocol === 'http:') return u.href;
    } catch {}
    return backup;
  }
  const num = (v) => (Number(v) || 0).toLocaleString('zh-CN');
  const duration = (s) =>
    s >= 3600
      ? Math.floor(s / 3600) + ' 小时 ' + Math.floor((s % 3600) / 60) + ' 分'
      : Math.floor((s || 0) / 60) + ' 分钟';
  const img = (source, title = '', eager = false) =>
    `<img src="${esc(url(source, fallback))}" alt="${esc(title)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'}>`;
  const empty = (text, href = '', label = '') =>
    `<div class="empty">${esc(text)}${href ? `<a href="${href}">${label} →</a>` : ''}</div>`;
  const heading = (title, action = '') => `<div class="row"><h2>${esc(title)}</h2>${action}</div>`;
  const title = (label, desc = '', action = '') =>
    `<div class="row page-title"><div><h1>${label}</h1>${desc ? `<p>${esc(desc)}</p>` : ''}</div>${action}</div>`;
  const submit = (type) =>
    `<a class="write" href="#/submit?type=${type}">＋ ${{ clip: '投稿切片', gallery: '投稿美图', sticker: '投表情包', meme: '补充新梗' }[type]}</a>`;
  function toast(text) {
    clearTimeout(toastTimer);
    $('toast').textContent = text;
    $('toast').hidden = false;
    toastTimer = setTimeout(() => ($('toast').hidden = true), 3600);
  }
  function social(detail = false) {
    return profiles
      .map(
        ([
          name,
          no,
          id,
        ]) => `<a href="https://www.douyin.com/user/${id}" ${external} aria-label="抖音 ${name} ${no}">
      <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13 2h4a5 5 0 0 0 5 5v4a9 9 0 0 1-5-1.5V16a7 7 0 1 1-7-7v4a3 3 0 1 0 3 3Z"/></svg>
      <span>${name}${detail ? `<small>抖音号 ${no}</small>` : ''}</span> ↗</a>`,
      )
      .join('');
  }
  function liveStatus() {
    const live = data.star.live;
    const on = live?.live_status === 'ON';
    const off = live?.live_status === 'OFF';
    const name = on ? '直播中' : off ? '打盹中' : '状态待确认';
    const roomBtn = `<a class="btn ${on ? 'primary' : ''}" href="${room}" ${external}>${on ? '进虎牙直播间' : '虎牙直播间'} ↗</a>`;
    const contentClass = on ? '' : 'primary';
    const storyBtn = `<button type="button" class="btn duel" data-duel>新宿决战：守护一群vs侦察力量幻影 <span>→</span></button>`;
    const clipBtn = `<a class="btn ${contentClass}" href="#/clips">看切片 <span>→</span></a>`;
    const galleryBtn = `<a class="btn ${contentClass}" href="#/gallery">看相册 <span>→</span></a>`;
    const riderBtn = `<a class="btn" href="#/rider">看下棋记录 <span>→</span></a>`;
    if ($('status')) {
      $('status').closest('.hero').classList.toggle('is-live', on);
      $('status').classList.toggle('on', on);
      $('status').textContent = name;
      $('actions').innerHTML = storyBtn + clipBtn + galleryBtn + riderBtn + roomBtn;
      $('roomInfo').textContent = on ? '已播 ' + duration(live.live_seconds) : '虎牙 31442620';
    }
    if ($('numbers'))
      $('numbers').innerHTML =
        `<b>${name}</b><span>今日开播 ${live ? duration(live.live_seconds) : '—'}</span><span>今日弹幕 ${live ? num(live.chats) : '—'}</span>`;
  }
  const cosPhotos = works
    .filter((w) => !w.daily && w.src)
    .map((w) => ({ image_url: w.src, title: w.name + ' · ' + w.subtitle }));
  const photoDay = window.QiaoPet.photoDay;
  const club = window.createQiaoClub({ works, esc, view, pet: window.QiaoPet });
  const daily = window.createQiaoDaily({
    data,
    esc,
    img,
    clip,
    heading,
    num,
    duration,
    photoDay,
    room,
    external,
  });
  const programDay = () => Math.floor(Date.parse(photoDay()) / 86400000);
  // 按北京时间轮换，不在刷新页面时重新抽签。一个角色每天最多出现一次。
  function castOfDay() {
    const roles = new Map();
    for (const w of works.filter((w) => !w.daily && w.src)) {
      if (!roles.has(w.name)) roles.set(w.name, []);
      roles.get(w.name).push(w);
    }
    const groups = [...roles.values()],
      day = programDay();
    return groups.slice(0, 3).map((_, i) => {
      const group = groups[(day + i) % groups.length];
      return group[Math.floor(day / groups.length) % group.length];
    });
  }
  let currentDay = '',
    portraitTimer,
    paused = matchMedia('(prefers-reduced-motion: reduce)').matches,
    slideRequest = 0;
  function dailyRoll() {
    // 同日保持顺序。投稿、Cos 与写真分别抽取，再打散排列。
    const today = photoDay();
    let seed = Number(today.replaceAll('-', ''));
    function shuffle(list) {
      const a = [...list];
      for (let i = a.length - 1; i > 0; i--) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        const j = Math.floor((seed / 4294967296) * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }
    const pool = shuffle([...data.wallpapers, ...data.fanart].filter((g) => url(g.image_url)));
    const chosen = shuffle([
      ...pool.slice(0, 2),
      ...shuffle(cosPhotos).slice(0, 2),
      ...shuffle(dailyPhotos).slice(0, 1),
    ]);
    const distinct = new Map();
    for (const g of [...chosen, ...shuffle([...pool, ...cosPhotos, ...dailyPhotos])]) {
      distinct.set(url(g.image_url), g);
      if (distinct.size === 5) break;
    }
    if (currentDay !== today) slide = 0;
    currentDay = today;
    pictures = [...distinct.values()];
    if (!pictures.length) pictures = [{ image_url: data.star.cover_url || fallback, title: '乔乔乔大王' }];
    slide %= pictures.length;
  }
  function autoRoll() {
    clearTimeout(portraitTimer);
    if (route !== 'home' || paused || pictures.length < 2) return;
    portraitTimer = setTimeout(() => {
      if (route !== 'home') return;
      if (document.hidden || document.querySelector('dialog[open]') || $('portrait')?.matches(':hover'))
        return autoRoll();
      showSlide((slide + 1) % pictures.length, 1);
    }, 6200);
  }
  async function showSlide(i, direction = Math.sign(i - slide)) {
    const holder = $('portrait'),
      id = ++slideRequest;
    const next = new Image();
    next.alt = pictures[i].title || '惜乔';
    next.src = url(pictures[i].image_url, fallback);
    try {
      await next.decode();
    } catch {
      if (id === slideRequest) {
        const following = (i + 1) % pictures.length;
        if (following !== slide) showSlide(following, 1);
        else autoRoll();
      }
      return;
    }
    if (id !== slideRequest || holder !== $('portrait')) return;
    slide = i;
    updateReel();
    const old = holder.lastElementChild;
    holder.append(next);
    turnPair(next, old, direction, 39);
    view
      .querySelectorAll('[data-slide]')
      .forEach((btn) => btn.setAttribute('aria-pressed', String(Number(btn.dataset.slide) === slide)));
    autoRoll();
  }
  function updateReel() {
    const counter = $('frameCount');
    if (!counter) return;
    counter.textContent = number(slide + 1) + ' / ' + number(pictures.length);
    view.querySelectorAll('[data-reel]').forEach((b) => {
      const index = (slide + Number(b.dataset.reel) + pictures.length) % pictures.length;
      const image = b.querySelector('img');
      image.src = url(pictures[index].image_url, fallback);
      if (!reduceMotion.matches) image.animate?.([{ opacity: 0.5 }, { opacity: 1 }], { duration: 400 });
    });
  }
  function portrait() {
    dailyRoll();
    const neighbor = (offset) => pictures[(slide + offset + pictures.length) % pictures.length].image_url;
    return `<div class="print">
      <button class="wing wing-left film-only" data-reel="-1" aria-label="轮播上一张">${img(neighbor(-1))}</button>
      <button class="wing wing-right film-only" data-reel="1" aria-label="轮播下一张">${img(neighbor(1))}</button>
      <div class="reel">
      <div class="film-only stock" aria-hidden="true"><span>▶　XI QIAO　35</span><span id="frameCount">${number(slide + 1)} / ${number(pictures.length)}</span></div>
      <button id="portrait" aria-label="放大乔乔的照片">${img(pictures[slide].image_url, pictures[slide].title, true)}</button>
      <button id="rollToggle" aria-label="${paused ? '播放轮播' : '暂停轮播'}">${paused ? '▶' : 'Ⅱ'}</button>
      <span class="tape"></span>
      <svg class="stars" aria-hidden="true" viewBox="0 0 72 92"><use href="#spark"/></svg>
      ${pictures.length > 1 ? `<div class="dots">${pictures.map((_, i) => `<button data-slide="${i}" aria-label="第 ${i + 1} 张照片" aria-pressed="${i === slide}"></button>`).join('')}</div>` : ''}

      </div>
      <svg class="glints film-only" aria-hidden="true" viewBox="0 0 100 110" fill="none">
        <path fill="#ffe6ac" d="M56 2Q58 45 86 45Q58 48 56 91Q54 48 27 45Q54 44 56 2M25 55Q27 76 42 78Q27 79 25 99Q24 79 9 78Q24 76 25 55M85 59Q86 72 97 73Q86 74 85 87Q84 74 73 73Q84 72 85 59"/>
      </svg>
    </div>`;
  }
  function dailyNote() {
    const entries = data.notes.filter(
      (n) => !n.pinned && String(n.content || '').trim() && Number.isSafeInteger(n.id),
    );
    const today = programDay();
    const letters = entries.filter((n) => {
      const text = n.content.replace(/\s/g, '');
      return text.length >= 6 && text.length <= 45 && new Set(text).size >= 5 && !/(.{1,4})\1{3}/u.test(text);
    });
    const choices = letters.length ? letters : entries;
    let note;
    try {
      const last = JSON.parse(localStorage.getItem('qiaoqiao.dailyNote'));
      if (last?.day === today) note = choices.find((n) => n.id === last.id);
    } catch {}
    // 同一天不因新增投稿跳动。撤下的留言直接从候选中移除。
    if (!note && entries.length) {
      note = choices[today % choices.length];
      try {
        localStorage.setItem('qiaoqiao.dailyNote', JSON.stringify({ day: today, id: note.id }));
      } catch {}
    }
    return note
      ? `<a class="daily-line" href="#/wall?note=${note.id}" title="${esc(note.content)}">
      <b>每日粉丝留言</b><span>${esc(note.content)}</span><em>@${esc(note.nick || 'ihu')}</em></a>`
      : '<a class="daily-line" href="#/wall"><b>每日粉丝留言</b><span>写一张给惜乔的便签 →</span></a>';
  }
  // 只展示应援墙公开的非置顶留言。按轨道轮换，刷新数据时保留正在播放的内容。
  let sideCursor = 0;
  function syncSideNotes() {
    const sides = view.querySelectorAll('.side-notes');
    if (!sides.length) return;
    const texts = new Set();
    for (const note of data.notes) {
      if (note.pinned) continue;
      const line = String(note.content || '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!line) continue;
      const chars = Array.from(line);
      texts.add(chars.length > 36 ? chars.slice(0, 36).join('') + '…' : line);
    }
    const queue = [...texts];
    const count = Math.min(queue.length, 8);
    const occupied = new Set();
    function advance(row) {
      const old = row.textContent;
      for (let i = 0; i < queue.length; i++) {
        const line = queue[sideCursor++ % queue.length];
        if (occupied.has(line)) continue;
        occupied.delete(old);
        occupied.add(line);
        row.textContent = line;
        return;
      }
    }
    const rows = [];
    sides.forEach((side, i) => {
      const size = Math.floor((count + 1 - i) / 2);
      while (side.childElementCount > size) side.lastElementChild.remove();
      while (side.childElementCount < size) side.append(document.createElement('span'));
      for (const row of side.children) {
        if (texts.has(row.textContent)) occupied.add(row.textContent);
        else row.textContent = '';
        row.onanimationiteration = () => advance(row);
        rows.push(row);
      }
    });
    for (const row of rows) if (!row.textContent) advance(row);
  }
  function jumpToNote() {
    const id = Number(new URLSearchParams(location.hash.split('?')[1]).get('note'));
    if (!id || route !== 'wall') return;
    if (starView && $('skyLetter') && skyEntries().some((n) => n.id === id)) {
      $('skyLetter').scrollIntoView({
        block: 'center',
        behavior: reduceMotion.matches ? 'instant' : 'smooth',
      });
      return;
    }
    const node = $('note-' + id);
    if (node) {
      node.classList.add('chosen');
      node.scrollIntoView({ block: 'center', behavior: reduceMotion.matches ? 'instant' : 'smooth' });
    }
  }
  function hero() {
    return `<section class="hero${paused ? ' is-paused' : ''}">
      <div class="side-notes film-only" aria-hidden="true"></div>
      <div class="side-notes right-side film-only" aria-hidden="true"></div>
      <div class="copy">
        <div class="status"><span class="flag" id="status"></span><span id="roomInfo"></span></div>
        <h1>乔乔乔<span>大王</span>
          <svg class="signature film-only" viewBox="0 0 240 78" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round">
            <path d="M8 27Q30 5 37 28T75 58M69 7Q45 19 15 60M61 43Q43 65 77 41M70 32l2-2M100 37Q95 31 83 42C65 58 91 49 102 36C95 47 81 75 69 71S100 49 115 42C95 62 136 34 129 35M121 32l3-2M145 39C143 30 120 53 132 52Q139 51 148 39C136 60 165 41 166 37C154 41 149 56 162 51S166 35 165 38Q173 47 196 37M63 64Q126 54 207 58M136 65Q163 60 187 63"/>
            <path d="M206 38C190 19 206 15 209 26C221 8 234 17 206 38Z" />
          </svg>
        </h1>
        <p class="desc">ihu会一辈子陪着惜乔，猛虎王天天开心</p>
        <div id="dailyNote">${dailyNote()}</div>
        <div class="acts" id="actions"></div>
        <div class="meta">${social()}</div>
      </div>${portrait()}
    </section>
    <dialog id="duelStory" class="duel-story" aria-labelledby="duelStoryTitle">
      <div class="row"><h2 id="duelStoryTitle"><span class="duel-tag duel-blue">五条悟</span>新宿决战：守护一群vs侦察力量幻影<span class="duel-tag duel-red">宿傩</span></h2><button id="closeDuel" aria-label="关闭新宿决战">×</button></div>
      <div class="duel-body">
        <p class="duel-note duel-disclaimer">注：此内容为娱乐向内容，仅供娱乐，请勿较真。</p>
        <p>时间很快来到 12 月 24 日。</p>
        <p>这一天，乔乔乔大王看到日历上写着圣诞节，决定去延庆路星星灯处拍照。</p>
        <p>傍晚 5 点 41 分，乔乔乔大王开启了户外直播。理由很简单：今天是圣诞节，延庆路的星星灯一定好看，去那儿拍几张照片，仅此而已。至于危险，她一点也没有察觉。</p>
        <p>而这个夜晚的走向，因为守护群的一条消息，彻底偏了航。晚上 7 点22 分，守护群的 TngZK 低头看了一眼定位，确认了一个近乎荒唐的事实：自己离乔乔乔大王，近得离谱。没人蹲守，也没人提前布置——是他看到位置那么近，才萌生了那个大胆的念头。消息传到守护 1 群，ihu 们瞬间沸腾。在兄弟们的鼓励下，TngZK 做出了决定：线下真实主播。</p>
        <p>没过多久，乔乔乔大王的直播间里突然传来“守护群兄弟要抓你了”，紧接着，满弹幕都是“抓乔乔！抓乔乔！”。乔乔乔大王这才明白：自己被发现了。她迅速切换到“侦察力量幻影”的账号，悄然潜入守护群，偷窥消息。确认守护群真的组织起逮捕行动后，她二话不说，拔腿就跑，并时不时回头看看有没有可疑人物。</p>
        <p>在接下来的时间里，乔乔乔大王完成了数次几乎可以编入教科书的随机应变：她多次偷窥守护群的消息，从中获取情报；又多次遮挡摄像头、晃动手机，干扰方向信息……靠着一连串反侦察操作，硬是从围堵中抢出了喘息的机会。</p>
        <p>然而，意图线下的 TngZK 也明白，正面对抗很难阻止“侦察力量幻影”继续在群里收集情报。于是，在她以为自己即将拿下这场猫鼠游戏胜利的时候，TngZK 报出假点，又摆出一副假装放弃的姿态，用假情报干扰了“侦察力量幻影”的判断。谁能想到，他的“放弃”，只是为了让对方误判形势的即兴表演。</p>
        <p>晚上 7 点 48 分，胜负已无悬念。TngZK 出现在乔乔乔大王面前，成功将其当场逮捕。面对“审讯”，乔乔乔大王只得承认，自己就是守护一群所有 ihu 的 JL 子。直播间里的观众呆呆地看着屏幕，仍不可置信。</p>
        <div class="duel-lines">
          <p>“也就是说……”</p>
          <p>“没错，是 TngZK 赢了！”</p>
          <p>“是守护一群全体 ihu 赢了！”</p>
        </div>
        <p class="duel-cheer">“全场欢呼-----------”</p>
        <p class="duel-note">注：守护群所有 ihu 和乔乔关系非常好，不存在开玩笑过头等方面，照片内容已做打码处理，所有 ihu 发言均在开玩笑，不存在辱骂主播，主播不尊重 ihu 等场景，请勿过度解读，如你反感，请退出此界面。</p>
        <div class="duel-shots">
          <figure class="duel-shot" title="点击查看完整长图">
            <img src="/stars/qiaoqiao/assets/duel-chat-111.webp" width="640" height="1678" alt="守护群刷屏：TngZK 永远是一群的老师" loading="lazy" decoding="async" draggable="false" />
          </figure>
          <figure class="duel-shot" title="点击查看完整长图">
            <img src="/stars/qiaoqiao/assets/duel-chat-222.webp" width="640" height="1559" alt="守护群刷屏：括弧 猛虎王是一群的 JL 子" loading="lazy" decoding="async" draggable="false" />
          </figure>
        </div>
      </div>
    </dialog>`;
  }

  function starButton(key) {
    const marked = saved.has(key);
    return `<button class="fav" data-save="${esc(key)}" aria-label="${marked ? '取消收藏' : '收藏'}" aria-pressed="${marked}">${marked ? '♥' : '♡'}</button>`;
  }
  const spotlights = works.filter((w) => w.src && !w.daily);
  let roleQuery = '',
    solo = '',
    focusId = spotlights[programDay() % spotlights.length].id;
  const exhibit = $('exhibit');
  const number = (i) => String(i).padStart(2, '0');
  const favoriteKey = (w) => 'cos:' + w.id;
  const original = (w) => `<a href="${w.href}" ${external}>抖音原作 ↗</a>`;
  function matchesWork(w) {
    if (solo && (solo === '日常' ? !w.daily : w.name !== solo)) return false;
    const inGroup =
      ui.series === '全部' ||
      ui.series === w.series ||
      (ui.series === '我的收藏' && saved.has(favoriteKey(w)));
    return (
      inGroup &&
      [w.name, w.series, w.subtitle, w.by].some((t) =>
        t.toLowerCase().includes(roleQuery.trim().toLowerCase()),
      )
    );
  }
  function previews() {
    return works.filter((w) => w.src && (route !== 'works' || matchesWork(w)));
  }
  function printCard(w) {
    return `<article class="print-card">
      <button data-open-work="${w.id}" aria-label="展开展品 ${esc(w.name + ' · ' + w.subtitle)}">
        ${img(w.src, w.name + ' · ' + w.subtitle)}
        <span><b>${esc(w.name)}</b></span>
      </button>${starButton(favoriteKey(w))}
    </article>`;
  }
  function stageMarkup(list) {
    if (!list.length) return '';
    const index = Math.max(
      0,
      list.findIndex((w) => w.id === focusId),
    );
    const w = list[index];
    focusId = w.id;
    const next = list[(index + 1) % list.length];
    const third = list[(index + 2) % list.length];
    return `<section class="showstage" aria-label="惜乔作品展">
      <img class="wash" src="${w.src}" alt="">
      <div class="showcopy">
        <div class="edition">XI QIAO　/　${w.daily ? 'DIARY' : 'COSPLAY'}</div>
        <div class="workline"><h1>${esc(w.name)}</h1><span>${esc(w.series)}</span></div>
        <p>${esc(w.subtitle)}　·　@${w.by}</p>
        <div class="showlinks"><button data-open-work="${w.id}">沉浸观展　↗</button>${original(w)}</div>
      </div>
      <div class="prints">
        <button class="lead" data-open-work="${w.id}" aria-label="放大 ${esc(w.name)}">${img(w.src, w.name, true)}</button>
        ${list.length > 1 ? `<button class="behind" data-pick="${next.id}" aria-label="下一幅 ${esc(next.name)}">${img(next.src)}<span>${esc(next.name)}</span></button>` : ''}
        ${list.length > 2 ? `<button class="behind second" data-pick="${third.id}" aria-label="跳至 ${esc(third.name)}">${img(third.src)}<span>${esc(third.name)}</span></button>` : ''}
      </div>
      <div class="showcontrols" ${list.length < 2 ? 'hidden' : ''}>
        <button data-step="-1" aria-label="上一幅" ${list.length === 1 ? 'disabled' : ''}>←</button>
        <span aria-live="polite">${number(index + 1)} / ${number(list.length)}</span>
        <button data-step="1" aria-label="下一幅" ${list.length === 1 ? 'disabled' : ''}>→</button>
      </div>
    </section>`;
  }
  function drawStage() {
    if ($('stage')) $('stage').innerHTML = stageMarkup(previews());
  }
  function searchWorks() {
    const list = works.filter(matchesWork);
    const photoList = list.filter((w) => w.src);
    const links = list.filter((w) => !w.src);
    drawStage();
    const favorites = ui.series === '我的收藏';
    const grouped = !favorites && ui.series !== '全部';
    $('favoriteWorks').setAttribute('aria-pressed', String(favorites));
    $('chooseSeries').classList.toggle('filtered', grouped);
    $('workCount').textContent = `${list.length} 件${grouped ? ' · ' + ui.series : ''}`;
    $('clearWorks').hidden = !(solo || roleQuery || ui.series !== '全部');
    view.querySelectorAll('[data-series]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.series === ui.series)),
    );
    view
      .querySelectorAll('[data-solo]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.solo === solo &&
        (!!solo || (!roleQuery && ui.series === '全部')))));
    $('wallOfPrints').innerHTML =
      (photoList.length
        ? `<div class="contact-sheet">${photoList.map(printCard).join('')}</div>`
        : '') +
      (links.length
        ? heading('更多往期原作') +
          `<div class="grid">${links.map((w) => `<div class="index-work"><a href="${w.href}" ${external}><b>${esc(w.name)} ↗</b><small>${esc(w.subtitle)}</small></a>${starButton(favoriteKey(w))}</div>`).join('')}</div>`
        : '') +
      (list.length
        ? ''
        : empty(
            ui.series === '我的收藏' && !roleQuery
              ? '点一下封面上的爱心，把喜欢的作品留在这里。'
              : '没有匹配的作品。试试其他角色或系列。',
          ));
    if (!photoList.length && $('stage').getBoundingClientRect().top < 0) window.scrollTo(0, 0);
  }
  function castRail() {
    const groups = new Map();
    for (const w of works) {
      const label = w.daily ? '日常' : w.name;
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(w);
    }
    return `<div class="cast-rail filters" role="group" aria-label="角色专场">
      <button data-solo=""><i aria-hidden="true">✦</i><span>全部</span></button>
      ${[...groups]
        .map(([name, group]) => {
          const cover = group.find((w) => w.src);
          return `<button data-solo="${esc(name)}">${cover ? img(cover.src) : `<i>${esc(name[0])}</i>`}
          <span>${esc(name)}</span></button>`;
        })
        .join('')}
    </div>`;
  }
  function worksPage() {
    const tabs = ['全部', ...new Set(works.map((w) => w.series))];
    return (
      `<div id="stage"></div>
      <div class="cast-wrap"><button data-rail="-1" aria-label="上一组角色">‹</button>${castRail()}<button data-rail="1" aria-label="下一组角色">›</button></div>
      <div class="collection-bar">
        <div class="collection-title"><h2>光影作品集</h2><span id="workCount" role="status"></span><button id="clearWorks" hidden>重置</button></div>
        <div class="collection-tools">
          <label class="cast-search"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
            <input type="search" id="roleSearch" placeholder="搜角色或系列" aria-label="搜索 Cos 作品" value="${esc(roleQuery)}">
          </label>
          <button id="chooseSeries" aria-label="筛选系列" aria-haspopup="dialog" aria-controls="seriesDrawer">系列 <span aria-hidden="true">⌄</span></button>
          <button id="favoriteWorks" aria-label="我的收藏"><span aria-hidden="true">♡</span> 收藏</button>
        </div>
      </div>
      <dialog id="seriesDrawer" aria-labelledby="seriesTitle">
        <div class="row"><h2 id="seriesTitle">按系列浏览</h2><button id="closeSeries" aria-label="关闭系列筛选">×</button></div>
        ${filters(tabs, ui.series, 'series')}
      </dialog>
      <div id="wallOfPrints"></div>` +
      heading('在抖音找到乔乔') +
      `<div class="social">${social(true)}</div>`
    );
  }
  let reelTimer,
    playing = false;
  function scheduleReel() {
    clearTimeout(reelTimer);
    if (!playing || !exhibit.open || document.hidden) return;
    reelTimer = setTimeout(() => cycle(1), 5500);
  }
  document.addEventListener('visibilitychange', scheduleReel);
  async function shareWork() {
    const id = focusId;
    const link = location.origin + location.pathname + '#/works?work=' + id;
    const control = $('shareWork');
    try {
      await navigator.clipboard.writeText(link);
      control.textContent = '已复制';
      setTimeout(() => (control.textContent = '复制链接'), 2200);
    } catch {
      const input = document.createElement('input');
      input.readOnly = true;
      input.value = link;
      input.setAttribute('aria-label', '复制当前作品链接');
      control.replaceWith(input);
      input.select();
    }
  }
  function theater() {
    const list = previews();
    if (!list.length) {
      exhibit.close();
      return;
    }
    const i = Math.max(
      0,
      list.findIndex((x) => x.id === focusId),
    );
    const w = list[i];
    focusId = w.id;
    recordView(favoriteKey(w));
    $('showroom').innerHTML = `<img class="wash" src="${w.src}" alt="">
      <div class="ex-top"><span>${number(i + 1)} / ${number(list.length)}</span>
      <button id="autoExhibit" ${list.length < 2 ? 'disabled' : ''} aria-pressed="${playing}">${playing ? '暂停放映' : '自动放映'}</button>
      <button id="shareWork">复制链接</button></div>
      <figure>${img(w.src, w.name + ' · ' + w.subtitle, true)}</figure>
      <div class="ex-info"><div aria-live="polite"><strong>${esc(w.name)}</strong>　${esc(w.series)}
      <p>${esc(w.subtitle)} · @${w.by}</p></div>
      ${starButton(favoriteKey(w))}${original(w)}</div>
      <div class="filmstrip">${list.map((x) => `<button data-pick="${x.id}" aria-label="切换到 ${esc(x.subtitle)}" aria-pressed="${x === w}">${img(x.src)}</button>`).join('')}</div>`;
    if (!exhibit.open) exhibit.showModal();
    const strip = exhibit.querySelector('.filmstrip'),
      current = strip.querySelector('[aria-pressed=true]');
    strip.scrollLeft = current.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
    exhibit.querySelectorAll('[data-step]').forEach((b) => (b.disabled = list.length === 1));
    scheduleReel();
  }
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function appear(el, distance = 12) {
    if (!el || reduceMotion.matches || !el.animate) return;
    el.animate(
      [
        { opacity: 0.3, transform: `translateX(${distance}px)` },
        { opacity: 1, transform: 'translateX(0)' },
      ],
      { duration: 285, easing: 'cubic-bezier(.22, .72, .25, 1)' },
    );
  }

  const easeOut = 'cubic-bezier(.22,.75,.18,1)';
  // 旧画面保留到新图解码完毕，快速连翻时只显示最后一次选择。
  const turns = new WeakMap();
  async function turnPair(next, old, direction, distance = 70) {
    const host = next.parentElement;
    const last = turns.get(host);
    last?.animation?.cancel();
    last?.old?.remove();
    if (!direction || !old || reduceMotion.matches || !next.animate) {
      old?.remove();
      return;
    }
    const turn = { old };
    turns.set(host, turn);
    old.inert = true;
    old.setAttribute('aria-hidden', 'true');
    old.classList.add('turn-out');
    if (old.parentElement !== host) host.append(old);
    const image = next.matches('img') ? next : next.querySelector('.lead img,img');
    if (image && !image.complete) {
      next.style.opacity = '0';
      try {
        await image.decode();
      } catch {}
      next.style.opacity = '';
    }
    if (turns.get(host) !== turn || !next.isConnected || reduceMotion.matches) {
      old.remove();
      return;
    }
    const offset = direction * Math.min(distance, host.clientWidth * 0.19);
    const timing = { duration: 340, easing: easeOut, fill: 'both' };
    const exit = old.animate(
      [
        { opacity: 1, translate: '0 0' },
        { opacity: 0, translate: `${-offset * 0.8}px 0` },
      ],
      timing,
    );
    turn.animation = next.animate(
      [
        { opacity: 0, translate: `${offset}px 0` },
        { opacity: 1, translate: '0 0' },
      ],
      timing,
    );
    try {
      await turn.animation.finished;
    } catch {
    } finally {
      old.remove();
      exit.cancel();
      turn.animation.cancel();
      if (turns.get(host) === turn) turns.delete(host);
    }
  }

  // 观察卡片进出视口，不拦截滚轮或触屏的原生惯性。
  const cards = '.grid > *, .contact-sheet > *, .photo, .milestone';
  function enableReveals() {
    if (!window.IntersectionObserver) return;
    const sides = new WeakMap();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target;
        if (!entry.isIntersecting) {
          sides.set(el, entry.boundingClientRect.bottom <= 0 ? -1 : 1);
          continue;
        }
        const from = sides.get(el);
        sides.delete(el);
        if (!from || !el.isConnected || reduceMotion.matches || document.hidden || !el.animate) continue;
        el.animate(
          [
            { opacity: 0.45, translate: `0 ${from * 16}px` },
            { opacity: 1, translate: '0 0' },
          ],
          { duration: 325, easing: easeOut },
        );
      }
    });
    function track(node, added) {
      if (node.nodeType !== 1) return;
      const visit = (el) => {
        if (added) observer.observe(el);
        else {
          observer.unobserve(el);
          sides.delete(el);
        }
      };
      if (node.matches(cards)) visit(node);
      node.querySelectorAll(cards).forEach(visit);
    }
    new MutationObserver((records) => {
      for (const r of records) {
        r.removedNodes.forEach((n) => track(n, false));
        r.addedNodes.forEach((n) => track(n, true));
      }
    }).observe(view, { childList: true, subtree: true });
  }
  enableReveals();
  // 复用原导航节点，保留各模块的事件监听和无脚本时的入口。
  const nav = document.querySelector('header .nav');
  const navItems = [...nav.children];
  const more = document.createElement('details');
  more.className = 'nav-more';
  more.innerHTML =
    '<summary>更多</summary><div class="nav-panel"><div class="nav-col page-col"></div><div class="nav-col site-col"></div></div>';
  const panel = more.lastElementChild;
  const [pageCol, siteCol] = panel.children;
  const thanksItem = navItems.find((el) => el.classList.contains('thanks-trigger'));
  const navByHash = new Map(navItems.filter((el) => el.hash).map((el) => [el.hash.slice(2), el]));
  // 桌面与手机一级导航保持一致：只留首页、ihu 考试、Cos 作品、应援墙，切片和相册收进「更多」。
  const primaryKeys = ['home', 'quizbank', 'works', 'wall'];
  const panelOrder = ['clips', 'gallery', 'daily', 'rider', 'archive'];
  // 页面顺序固定按导航顺序，避免换页方向随宽度或收起状态变化。
  const pagesInOrder = ['home', 'quizbank', 'works', 'clips', 'gallery', 'wall', 'daily', 'rider', 'archive'];
  nav.append(more);
  const outer = document.querySelector('header .outer');
  const siteLinks = [...outer.querySelectorAll('a:not(.write)')];
  const narrowBar = matchMedia('(max-width: 730px)');
  function arrangeNav() {
    more.open = false;
    for (const key of primaryKeys) nav.insertBefore(navByHash.get(key), more);
    for (const key of panelOrder) pageCol.append(navByHash.get(key));
    if (thanksItem) pageCol.append(thanksItem);
    if (narrowBar.matches) siteCol.append(...siteLinks);
    else outer.prepend(...siteLinks);
    more.classList.toggle('current', !!panel.querySelector('[aria-current]'));
  }
  narrowBar.addEventListener('change', arrangeNav);
  arrangeNav();
  nav.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !nav.contains(e.relatedTarget)) more.open = false;
  });
  document.addEventListener('click', (e) => {
    if (!more.contains(e.target) || e.target.closest('a,button')) more.open = false;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && more.open) {
      more.open = false;
      more.firstElementChild.focus();
    }
  });
  const parentPage = (page) =>
    ({ stickers: 'clips', memes: 'archive', journey: 'wall', vote: 'wall' })[page] || page;
  const pageIndex = (page) => pagesInOrder.indexOf(parentPage(page));
  function cycle(n, pick) {
    const list = previews();
    if (list.length < 2) return;
    const current = list.findIndex((w) => w.id === focusId);
    const target = pick ? list.findIndex((w) => w.id === pick) : (current + n + list.length) % list.length;
    if (target < 0 || target === current) return;
    const direction = Math.sign(n || target - current);
    const full = exhibit.open;
    const area = full ? $('showroom') : $('stage');
    const selector = full ? 'figure' : '.prints';
    const previous = area.querySelector(selector);
    const strip = area.querySelector('.filmstrip');
    const activeStep = document.activeElement?.dataset.step;
    focusId = list[target].id;
    if (full) theater();
    else drawStage();
    const fresh = area.querySelector(selector);
    if (strip) {
      const nextStrip = area.querySelector('.filmstrip');
      const left = nextStrip.scrollLeft;
      nextStrip.scrollLeft = strip.scrollLeft;
      nextStrip.scrollTo({ left, behavior: reduceMotion.matches ? 'instant' : 'smooth' });
      if (pick) nextStrip.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
    } else if (activeStep)
      area.querySelector('[data-step="' + activeStep + '"]')?.focus({ preventScroll: true });
    turnPair(fresh, previous, direction, full ? 110 : 62);
    appear(area.querySelector(full ? '.ex-info > div' : '.workline'), direction * 14);
    const wash = area.querySelector('.wash');
    if (wash?.animate && !reduceMotion.matches)
      wash.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 350 });
  }

  function showClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'autoExhibit') {
      playing = !playing;
      b.setAttribute('aria-pressed', String(playing));
      b.textContent = playing ? '暂停放映' : '自动放映';
      scheduleReel();
    } else if (b.id === 'shareWork') shareWork();
    else if (b.dataset.openWork) {
      focusId = b.dataset.openWork;
      theater();
    } else if (b.dataset.pick) {
      cycle(0, b.dataset.pick);
    } else if (b.dataset.step) cycle(Number(b.dataset.step));
    else if (exhibit.open && b.dataset.save) {
      save(b);
      if (exhibit.open) theater();
    }
  }
  view.addEventListener('click', showClick);
  exhibit.addEventListener('click', showClick);
  exhibit.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      cycle(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  // 通过同一手势识别器处理相片、展台与顶层栏目。避开浏览器边缘返回、横向列表、视频和表单。
  function swipeOn(root) {
    let start = null,
      suppressClickUntil = 0;
    root.addEventListener(
      'touchstart',
      (e) => {
        start = null;
        if (e.touches.length !== 1) return;
        const p = e.touches[0],
          el = e.target;
        if (p.clientX < 24 || p.clientX > innerWidth - 24) return;
        let go;
        if (el.closest('#portrait'))
          go = (n) => showSlide((slide + n + pictures.length) % pictures.length, n);
        else if (el.closest('.prints,#showroom figure')) go = (n) => cycle(n);
        else if (el.closest('#full')) go = step;
        else if (
          root === view &&
          !el.closest(
            'a,button,video,input,select,textarea,summary,.filters,.filmstrip,.issue-photos,[contenteditable]',
          )
        ) {
          const i = pageIndex(route);
          if (i >= 0)
            go = (n) => {
              if (pagesInOrder[i + n]) location.hash = '#/' + pagesInOrder[i + n];
            };
        }
        if (go) start = { x: p.clientX, y: p.clientY, go };
      },
      { passive: true },
    );
    root.addEventListener(
      'touchcancel',
      () => {
        start = null;
      },
      { passive: true },
    );
    root.addEventListener(
      'touchend',
      (e) => {
        if (!start) return;
        const { x, y, go } = start;
        start = null;
        const dx = e.changedTouches[0].clientX - x,
          dy = e.changedTouches[0].clientY - y;
        if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.65) return;
        suppressClickUntil = performance.now() + 380;
        go(dx > 0 ? -1 : 1);
      },
      { passive: true },
    );
    root.addEventListener(
      'click',
      (e) => {
        if (e.detail && performance.now() < suppressClickUntil) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true,
    );
  }
  [view, exhibit, $('light')].forEach(swipeOn);

  $('leaveShow').onclick = () => exhibit.close();
  exhibit.addEventListener('close', () => {
    playing = false;
    clearTimeout(reelTimer);
    if (exhibit.open) return;
    if (route === 'works' && new URLSearchParams(location.hash.split('?')[1]).has('work'))
      history.replaceState(history.state, '', '#/works');
    $('showroom').replaceChildren();
    if (route === 'works') searchWorks();
    else if (route === 'home')
      view.querySelectorAll('.print-card .fav').forEach((b) => (b.outerHTML = starButton(b.dataset.save)));
  });

  function filters(options, current, type) {
    return `<div class="filters">${options.map((v) => `<button data-${type}="${esc(v)}" aria-pressed="${v === current}">${esc(v)}</button>`).join('')}</div>`;
  }

  const videoKey = (c) => 'clip:' + c.id;
  function clip(c, short = '', tag = '') {
    const href = esc(url(c.url, '#/clips'));
    const isVideo = /\.(mp4|webm)(?:[?#]|$)/i.test(c.url);
    const caption = esc(c.title);
    const action = isVideo ? 'download' : external;
    const cover = c.cover_url || data.star.cover_url;
    const date = daily.dayOf(daily.when(c));
    const summary = daily.summary(c);
    const media = isVideo
      ? `<video controls playsinline preload="none" poster="${esc(url(cover, fallback))}" src="${href}"></video>`
      : `<a href="${href}" ${external} aria-label="播放 ${caption}">${img(cover)}${c.duration ? `<time>${esc(c.duration)}</time>` : ''}</a>`;
    return `<article class="clip" data-clip-key="${esc(videoKey(c))}">
      <div class="thumb">${media}${tag ? `<span class="program-tag">${tag}</span>` : ''}${starButton(videoKey(c))}</div>
      <div class="caption">
        ${date && route !== 'home' ? `<div class="clip-stamp">${date.replaceAll('-', '.')} ${Number(c.pub_ts) > 0 ? '发布' : '收录'}</div>` : ''}
        <a href="${href}" ${action} title="${caption}">${esc(short || c.title)}${isVideo ? ' ↓' : ''}</a>
        <small>${esc(platforms[c.platform] || '视频')} · ${esc(c.author_nick || '水友')}${c.member_verified ? ' ✓' : ''}${c.play_count ? ' · ' + num(c.play_count) + ' 播放' : ''}</small>
        ${route !== 'home' && summary && summary !== c.title ? `<details class="clip-summary"><summary>切片简介</summary><p>${esc(summary)}</p></details>` : ''}
      </div>
    </article>`;
  }
  function selectedClips() {
    const selections = [
      ['BV19ZU5zzERj', '乔乔带你看杭州的初雪'],
      ['BV1X6UizhEDU', '乔乔乔大王 · Snowman'],
      ['BV15rmRzSEzN', '看 DANKING 模仿视频，笑到停不下'],
    ];
    const available = [...new Map(data.clips.map((c) => [c.bvid || c.url || c.id, c])).values()];
    const curated = available.filter((c) => c.featured);
    const match = (c) => selections.find(([id]) => c.bvid === id || c.url?.endsWith(id));
    const featured = curated.length ? curated : available.filter(match);
    const day = programDay();
    const picks = [];
    function take(item, tag) {
      if (!item) return;
      picks.push(clip(item, match(item)?.[1], tag));
      available.splice(available.indexOf(item), 1);
    }
    if (featured.length) take(featured[day % featured.length], '站内精选');
    available.sort((a, b) => (b.pub_ts || b.created_at || 0) - (a.pub_ts || a.created_at || 0));
    take(available[0], '近期收录');
    for (const tag of ['今日回忆', '再看一条']) {
      if (!available.length || picks.length === 3) break;
      take(available[day % available.length], tag);
    }
    return picks.join('');
  }
  function clipsPage(stickers = false) {
    const sources = [...new Set(data.clips.map((c) => c.platform).filter(Boolean))];
    const tabs = `<div class="row tabs"><div><a href="#/clips" ${!stickers ? 'aria-current="page"' : ''}>直播切片</a><a href="#/stickers" ${stickers ? 'aria-current="page"' : ''}>表情包</a></div>
      ${submit(stickers ? 'sticker' : 'clip')}</div>`;
    if (stickers) return tabs + galleryGrid(data.stickers, true);
    const available = [...new Set(data.clips.map((c) => daily.dayOf(daily.when(c))).filter(Boolean))]
      .sort()
      .reverse();
    if (ui.period && ui.period !== 'week' && !available.includes(ui.period)) available.unshift(ui.period);
    return (
      tabs +
      `<section class="clip-browser" aria-label="检索切片">
      <div class="clip-topics">${['', ...Object.keys(daily.topics)].map((t) => `<button data-topic="${t}" aria-pressed="${ui.topic === t}">${t || '全部主题'}</button>`).join('')}</div>
      <div class="filters">
      <input id="search" type="search" maxlength="100" placeholder="搜标题、简介、标签或作者" aria-label="搜索切片" value="${esc(ui.q)}">
      <select id="period" aria-label="切片日期"><option value="">全部日期</option><option value="week" ${ui.period === 'week' ? 'selected' : ''}>近七天</option>${available.map((day) => `<option value="${day}" ${ui.period === day ? 'selected' : ''}>${day}</option>`).join('')}</select>
      ${sources.length > 1 ? `<select id="platform" aria-label="选择平台"><option value="">全部平台</option>${sources.map((p) => `<option value="${esc(p)}" ${ui.plat === p ? 'selected' : ''}>${esc(platforms[p] || p)}</option>`).join('')}</select>` : ''}
      <select id="sort" aria-label="切片排序"><option value="new">最新发布</option><option value="hot" ${ui.sort === 'hot' ? 'selected' : ''}>播放最多</option></select>
      <button id="favorites" aria-pressed="${ui.fav}">♡ 我的收藏</button><button id="random">随机看一条</button>
    </div><div class="clip-info"><span id="clipCount" role="status"></span><button id="resetClips">清除筛选</button></div></section><div id="results"></div>`
    );
  }
  function matches() {
    return data.clips
      .filter(
        (c) =>
          (!ui.plat || c.platform === ui.plat) && (!ui.fav || saved.has(videoKey(c))) && daily.fits(c, ui),
      )
      .sort((a, b) =>
        ui.sort === 'hot' ? (b.play_count || 0) - (a.play_count || 0) : daily.when(b) - daily.when(a),
      );
  }
  function results() {
    const list = matches();
    $('clipCount').textContent = ready ? `${list.length} 条切片 · 按发布或收录日期` : '正在读取切片…';
    $('resetClips').disabled = !(ui.q || ui.plat || ui.topic || ui.period || ui.fav || ui.sort === 'hot');
    $('random').disabled = !list.length;
    if (!ready) {
      $('results').replaceChildren();
      return;
    }
    $('results').innerHTML = list.length
      ? `<div class="grid">${list
          .slice(0, ui.limit)
          .map((c) => clip(c))
          .join(
            '',
          )}</div>${list.length > ui.limit ? `<button class="btn more" id="more">再看 ${Math.min(list.length - ui.limit, 12)} 条 ↓</button>` : ''}`
      : empty(ui.fav ? '还没有符合条件的收藏。点一下视频封面上的爱心吧。' : '没找到切片，试试别的关键词。');
  }
  function galleryGrid(items, sticker = false) {
    if (!items.length)
      return empty('这里还没有作品。', '#/submit?type=' + (sticker ? 'sticker' : 'gallery'), '来投第一张');
    return `<div class="${route === 'gallery' ? 'album-grid' : 'stickers'}">${items
      .map(
        (g) => `<article class="photo">
      <button data-sm-lb="${Number(g.id)}" aria-label="查看大图 ${esc(g.title)}">${img(sticker ? (g.thumb_url || g.preview_url || g.image_url) : (g.preview_url || g.thumb_url || g.image_url), g.title)}</button>
      <div><span><b>${esc(g.title)}</b><small>@${esc(g.author_nick || '水友')}${g.member_verified ? ' ✓' : ''}</small></span>
        ${sticker || g.kind === 'sticker' ? `<button data-sm-copy="${esc(url(g.image_url))}">复制</button>` : ''}
        <a href="${esc(url(g.image_url))}" download ${g.fromShow ? '' : `data-sm-dl="${Number(g.id)}"`}>${g.fromShow ? '存封面' : '保存'} ↓</a>${g.fromShow ? `<a href="${esc(g.source_url)}" ${external}>原帖 ↗</a>` : ''}
      </div></article>`,
      )
      .join('')}</div>`;
  }
  const orientations = new Map();
  function orientation(image) {
    const ratio = image.naturalWidth / image.naturalHeight;
    return ratio === 1 ? 'square' : ratio < 1 ? 'mobile' : 'desktop';
  }
  view.addEventListener(
    'load',
    (e) => {
      const el = e.target;
      if (el.tagName !== 'IMG' || el.dataset.fallback || !el.closest('[data-sm-lb],#portrait,.profile'))
        return;
      const before = orientations.get(el.src);
      const aspect = orientation(el);
      orientations.set(el.src, aspect);
      if (route === 'gallery' && before !== aspect && ['横屏壁纸', '竖屏写真'].includes(ui.album)) {
        if (!$('light').open && !photos().some((g) => url(g.image_url) === el.src)) refreshGallery();
      }
    },
    true,
  );
  function photos() {
    if (route === 'daily') return daily.story(daily.selected()).photos;
    if (route === 'stickers') return data.stickers;
    if (route === 'home')
      return [
        ...pictures,
        ...data.wallpapers.filter((g) => !pictures.some((p) => p.image_url === g.image_url)),
      ];
    const pool = [...data.wallpapers, ...data.fanart, ...data.stickers, ...showPhotos];
    const words = ui.photoQuery.trim().normalize('NFKC').toLowerCase().split(/\s+/);
    return pool.filter((g) => {
      const meta = [
        g.title,
        g.tags,
        g.author_nick,
        g.kind === 'sticker' ? '表情包' : '',
        g.fromShow && !g.daily ? 'Cos 封面' : '',
      ]
        .join(' ')
        .normalize('NFKC')
        .toLowerCase();
      if (!words.every((w) => meta.includes(w))) return false;
      switch (ui.album) {
        case 'Cos 封面':
          return g.fromShow && !g.daily;
        case '小王的日常':
          return g.daily;
        case '粉丝二创':
          return g.kind === 'fanart';
        case '表情包':
          return g.kind === 'sticker';
        case '横屏壁纸':
        case '竖屏写真':
          return (
            !g.fromShow &&
            g.kind === 'wallpaper' &&
            (orientations.get(url(g.preview_url || g.thumb_url || g.image_url)) || orientations.get(url(g.image_url)) || g.aspect) ===
              (ui.album === '竖屏写真' ? 'mobile' : 'desktop')
          );
        default:
          return true;
      }
    });
  }
  function refreshGallery() {
    const items = photos();
    $('albumRows').dataset.shape =
      ui.album === '横屏壁纸' ? 'wide' : ui.album === '表情包' ? 'square' : 'portrait';
    $('albumCount').textContent =
      `${items.length} 张${ui.album === 'Cos 封面' || ui.album === '小王的日常' ? ' · 作品封面，原帖可看完整内容' : ''}`;
    $('drawPhoto').disabled = items.length === 0;
    $('albumReset').hidden = ui.album === '全部' && !ui.photoQuery;
    $('albumRows').innerHTML = items.length
      ? galleryGrid(items, ui.album === '表情包')
      : empty('没有匹配的图片，试试其他关键词或分类。');
  }
  function filterAlbum() {
    const params = new URLSearchParams();
    if (ui.album !== '全部') params.set('album', ui.album);
    if (ui.photoQuery) params.set('q', ui.photoQuery);
    history.replaceState(history.state, '', '#/gallery' + (params.size ? '?' + params : ''));
    view
      .querySelectorAll('[data-album]')
      .forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.album === ui.album)));
    refreshGallery();
  }
  function galleryPage() {
    return (
      title('乔乔的相册', '找一张喜欢的照片，留在今天。', submit('gallery')) +
      `<section class="album-tools"><div class="album-pick"><input id="photoQuery" maxlength="80" type="search" aria-label="搜索相册" placeholder="搜角色、照片标题、标签或投稿人" value="${esc(ui.photoQuery)}">
        <button id="drawPhoto">✦ 随机一张</button></div>` +
      filters(albums, ui.album, 'album') +
      `<div class="clip-info"><span id="albumCount" role="status"></span><button id="albumReset">清除筛选</button></div></section><div id="albumRows"></div>`
    );
  }
  let lightItems = [];
  function lightbox(item, direction = 0) {
    if (!direction) lightItems = photos();
    const list = lightItems;
    photoIndex = list.findIndex((g) => g.image_url === item.image_url);
    if (photoIndex < 0) return;
    $('caption').textContent = item.title || '乔乔的相册';
    const previous = direction ? $('full').cloneNode(false) : null;
    if (previous) previous.removeAttribute('id');
    $('full').alt = $('caption').textContent;
    $('photoPosition').textContent =
      `${photoIndex + 1} / ${list.length}${item.author_nick ? '　@' + item.author_nick : ''}`;
    $('photoSize').textContent = '';
    const source = url(item.source_url);
    $('photoOrigin').hidden = !source;
    $('photoOrigin').href = source;
    $('download').textContent = item.fromShow ? '保存封面 ↓' : '保存原图 ↓';
    $('download').hidden = false;
    $('full').src = url(item.preview_url || item.image_url, fallback);
    $('download').href = url(item.image_url, fallback);
    if (item.id > 0) $('download').dataset.smDl = Number(item.id);
    else delete $('download').dataset.smDl;
    $('prev').disabled = $('next').disabled = list.length < 2;
    if (!$('light').open) $('light').showModal();
    turnPair($('full'), previous, direction, 98);
    if (direction) appear($('caption'), direction * 10);
  }
  function step(offset) {
    const list = lightItems;
    if (list.length > 1) {
      lightbox(list[(photoIndex + list.length + offset) % list.length], offset);
    }
  }
  $('prev').onclick = () => step(-1);
  $('full').onload = () => {
    const { naturalWidth: w, naturalHeight: h } = $('full');
    $('photoSize').textContent = `${w} × ${h} · ${w === h ? '方图' : w > h ? '横图' : '竖图'}`;
  };
  $('full').onerror = () => {
    $('photoSize').textContent = '原图暂时不可用';
    $('download').hidden = true;
  };
  $('light').addEventListener('close', () => {
    if ($('light').open) return;
    lightItems = [];
    if (
      route === 'gallery' &&
      ['横屏壁纸', '竖屏写真'].includes(ui.album) &&
      $('albumRows') &&
      photos().length !== $('albumRows').querySelectorAll('article').length
    )
      refreshGallery();
  });
  $('next').onclick = () => step(1);
  $('close').onclick = () => $('light').close();
  $('light').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') step(1);
    if (e.key === 'ArrowLeft') step(-1);
  });
  $('light').addEventListener('click', (e) => {
    if (e.target === $('light')) $('light').close();
    if (e.target.dataset.smDl)
      fetch('/api/cosmos/gallery/' + Number(e.target.dataset.smDl) + '/download', { method: 'POST' }).catch(
        () => {},
      );
  });
  document.addEventListener('click', (e) => {
    if (e.target instanceof HTMLDialogElement && e.target.classList.contains('duel-story')) e.target.close();
    const shot = e.target instanceof Element ? e.target.closest('.duel-shot') : null;
    if (shot && shot.closest('#duelStory')) shot.classList.toggle('open');
  });
  function announcementText(text) {
    // 原仓库的固定欢迎语随主题切换，其他公告原文保留。
    if (text !== '欢迎光临乔乔的奶油猫咖星球！快来投稿你珍藏的表情包和神回切片吧。') return esc(text);
    return `<span class="cafe-only">${esc(text)}</span><span class="film-only">欢迎来到惜乔放映室，来投稿你珍藏的表情包和直播切片吧。</span>`;
  }
  function notices() {
    const items = data.star.notices || [];
    return (
      items
        .map((n) => {
          const href = n.link?.startsWith('#/') ? n.link : url(n.link);
          return `<div class="notice"><b>${esc(n.date)} · ${esc(n.kind)}</b><p>${announcementText(n.text)}</p>${href ? `<a href="${esc(href)}">${esc(n.link_text || '查看')} →</a>` : ''}</div>`;
        })
        .join('') || empty('暂时没有新公告。')
    );
  }
  function glossary() {
    const entry = Number(new URLSearchParams(location.hash.split('?')[1]).get('entry'));
    const words = data.memes.slice().sort((a, b) => Number(b.id === entry) - Number(a.id === entry));
    if (!words.length)
      return ready ? empty('还没有词条。', '#/submit?type=meme', '来补一条') : empty('正在翻开梗百科…');
    return `<div class="lex-tools"><input id="memeSearch" type="search" placeholder="搜索梗名、分类、释义或例句" aria-label="搜索梗百科">
    <span id="termCount" role="status">${words.length} 个词条</span></div><div id="glossary">${words
      .map((m) => {
        const query = String(m.term || '').trim();
        const matched = query ? data.clips.filter((c) => daily.fits(c, { q: query })) : [];
        const related = matched.length
          ? `<a href="#/clips?q=${encodeURIComponent(query)}">相关切片 · ${matched.length} →</a>`
          : '<a href="#/submit?type=clip">补充相关切片 →</a>';
        return `<details class="term" ${entry === m.id ? 'open' : ''} data-index="${esc([m.term, m.category, m.meaning, m.example].join(' ').toLowerCase())}">
      <summary><span>${esc(m.term)}</span><small>${esc(m.category || '直播间用语')}</small></summary>
      <p>${esc(m.meaning)}</p>${m.example ? `<blockquote>${esc(m.example)}</blockquote>` : ''}
      <div class="term-foot"><small>投稿 · ${esc(m.author_nick || 'ihu')}</small>${related}<button data-link-term="${Number(m.id)}">复制词条链接</button></div></details>`;
      })
      .join('')}</div><p hidden id="noMeme">没有匹配的词条。试试短一点的关键词。</p>`;
  }
  function memePage() {
    return (
      title('直播间梗百科', '来自 ihu 的投稿。相关切片按关键词匹配。', submit('meme')) +
      glossary() +
      '<a class="back-bio" href="#/archive">← 回到乔乔档案</a>'
    );
  }
  function archive() {
    const s = data.star;
    return (
      title('认识乔乔') +
      `<section class="profile">
      ${img(s.cover_url, '乔乔乔大王', true)}
      <div><h2>乔乔乔大王</h2>
      <p>20 岁，Coser，也是无畏契约主播。镜头前的她可以是暮蝶，也可以是流萤。回到直播间，她会看着一段模仿视频笑个不停，也会认真聊起和 ihu 在一起的日子。</p>
      <p>粉丝牌 <b>ihu</b>　·　${esc(s.schedule_text || '开播时间以虎牙为准')}</p>
      <div id="numbers"></div>
      <div class="acts"><a href="${room}" class="btn primary" ${external}>虎牙 31442620 ↗</a><a href="#/works" class="btn">翻翻作品集</a></div></div>
    </section><div class="social">${social(true)}</div>` +
      heading('小站公告') +
      notices() +
      heading('直播间梗百科', '<a href="#/memes">打开梗百科 →</a>') +
      glossary() +
      (s.milestones?.length
        ? heading('一路走来') +
          `<div class="grid">${s.milestones.map((x) => `<div class="milestone"><small>${esc(x.date)}</small><h3>${esc(x.title)}</h3><p>${esc(x.desc)}</p></div>`).join('')}</div>`
        : '')
    );
  }
  // 骑手生涯 · 下棋战绩：不按铲铲 / 云顶分类，统一按时间排列（第一条时间最早，依次靠后）
  const riderMatches = [
    { game: '铲铲', rank: '第一', comp: '天才大龙' },
    { game: '铲铲', rank: '第一', comp: '自创阵容' },
    { game: '云顶', rank: '第二', comp: '爵士九五' },
    { game: '云顶', rank: '第一', comp: '五杀乐队' },
    { mode: '红包局', rank: '第六', comp: '低能流行' },
    { mode: '红包局', rank: '第五', comp: '低智蚂蚱' },
    { game: '铲铲', rank: '第一', comp: '十五6滴血锁血北伐' },
    { game: '云顶', rank: '第二', comp: '低能流行' },
    { game: '云顶', rank: '第一', comp: '非主流3星兔子' },
    { game: '云顶', rank: '第一', comp: '低智蚂蚱' },
    { game: '云顶', rank: '第一', comp: '五杀乐队' },
    { game: '云顶', rank: '第一', comp: '五杀乐队' },
    { game: '云顶', rank: '第二', comp: '五杀乐队' },
    { game: '云顶', rank: '第一', comp: '低能流行' },
    { game: '铲铲', rank: '第三', comp: '五个妮寇三不了铁男(4-1+5)', date: '2026-12-23' },
    { game: '铲铲', rank: '第一', comp: '海之歌辛德拉', date: '2026-12-24' },
    { game: '铲铲', rank: '第一', comp: '低能流行', date: '2026-12-24' },
    { game: '铲铲', rank: '第二', comp: '海之歌，追三星四费失败', date: '2026-12-24' },
  ];
  // 下棋战绩 · 记录截至日期
  // 初始 18 条战绩截至 2026-12-24；以后新增战绩（条数变多）时，刷新后自动把截至日期改成当天（北京时间）并记住。
  // 新战绩也可以写 `date: 'YYYY-MM-DD'`，跨设备访问时会以最晚的 date 为准。
  const RIDER_BASE = { count: 18, date: '2026-12-24' };
  const RIDER_CUTOFF_KEY = 'qiaoqiao.riderCutoff';
  function beijingToday(ms = Date.now()) {
    return new Date(ms + 8 * 3600000).toISOString().slice(0, 10);
  }
  function riderCutoff(total) {
    let state = null;
    try {
      state = JSON.parse(localStorage.getItem(RIDER_CUTOFF_KEY));
    } catch {}
    const valid =
      state &&
      Number.isInteger(state.count) &&
      /^\d{4}-\d{2}-\d{2}$/.test(state.date || '');
    if (!valid) state = { count: RIDER_BASE.count, date: RIDER_BASE.date };
    if (total <= RIDER_BASE.count) {
      // 回到初始条数及以下：恢复初始截至日期
      state = { count: total, date: RIDER_BASE.date };
    } else if (total > state.count) {
      // 新增了战绩：截至日期自动改为当天
      state = { count: total, date: beijingToday() };
    } else if (total < state.count) {
      // 删除了部分新增战绩：保留之前的截至日期
      state = { count: total, date: state.date };
    }
    try {
      localStorage.setItem(RIDER_CUTOFF_KEY, JSON.stringify(state));
    } catch {}
    let cutoff = state.date;
    const dated = riderMatches
      .map((m) => (typeof m.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.date) ? m.date : ''))
      .filter(Boolean)
      .sort();
    if (dated.length && dated[dated.length - 1] > cutoff) cutoff = dated[dated.length - 1];
    return cutoff;
  }
  function rider() {
    const totalMatches = riderMatches.length;
    const firstCount = riderMatches.filter((m) => m.rank === '第一').length;
    const firstRate = totalMatches ? (firstCount / totalMatches) * 100 : 0;
    const rateText = `${firstRate.toFixed(1)}%`;
    const ringPct = firstRate.toFixed(2);
    const cutoff = riderCutoff(totalMatches);
    const matchStats = `<div class="rm-meta">
        <div class="rm-tier" title="铲铲目前段位：铂金"><span class="rm-tier-game">铲铲</span><span class="rm-tier-label">目前段位</span><b>铂金</b></div>
        <div class="rm-stats" title="记录截至 ${cutoff} · 第一次数 ${firstCount} / 总局数 ${totalMatches} · 吃鸡率 ${rateText} · 按时间从晚到早">
          <span class="rm-ring" style="--p:${ringPct}" aria-hidden="true"><i>${firstCount}/${totalMatches}</i></span>
          <span class="rm-stat-copy">
            <b>吃鸡率 ${rateText}</b>
            <small class="rider-count"><span class="rm-cutoff">记录截至 ${cutoff}</span> · 共 ${totalMatches} 局<span class="rm-order"> · 按时间从晚到早</span></small>
          </span>
        </div>
      </div>`;
    const rows = riderMatches
      .map((m, i) => {
        const tags = [
          m.game
            ? `<span class="rm-tag rm-game ${m.game === '铲铲' ? 'rm-chanchan' : m.game === '云顶' ? 'rm-yunding' : ''}">${esc(m.game)}</span>`
            : '',
          m.mode ? `<span class="rm-tag rm-mode">${esc(m.mode)}</span>` : '',
        ].join('');
        const rankCls = m.rank === '第一' ? ' rm-gold' : m.rank === '第二' ? ' rm-silver' : '';
        const dateTag = m.date ? `<span class="rm-date" title="${esc(m.date)}">${esc(m.date.slice(5))}</span>` : '';
        return `<li class="rm-card">
        <span class="rm-seq">${String(i + 1).padStart(2, '0')}</span>
        <div class="rm-body">
          <div class="rm-head"><b class="rm-rank${rankCls}">${esc(m.rank)}</b>${tags}</div>
          <div class="rm-comp">${esc(m.comp)}</div>
        </div>
        ${dateTag}
      </li>`;
      })
      // 展示顺序倒过来（最新在最上面），但序号仍按时间从早到晚编号（数字不变）
      .reverse()
      .join('');
    return (
      title(
        '骑手生涯<span class="rider-sub">(老子外卖呢！)</span>',
        '风与路的故事，一路骑行的足迹。',
        '<button type="button" class="rider-jump" data-jump="rider-history">查看史记<span class="rider-jump-arrow" aria-hidden="true">↓</span></button>',
      ) +
      `<div class="row"><div class="rm-title"><h2>下棋战绩</h2><span class="rm-quip">哇🤣，这是谁?虎总!三星铁男都塞嘴巴里了合不出来?</span></div>${matchStats}</div>` +
      `<ol class="rider-matches">${rows}</ol>` +
      `<section id="rider-history" class="rider-history-sec">` +
      heading('史记') +
      `<ol class="rider-history">
        <li><time>2026年12月23日 晚上8点29分</time><p>为什么卖那个铁男</p></li>
        <li class="rider-story"><p>真拿你没办法，坐好喽。那是 2026 年 12 月 23 号晚上 8:27，一把足以载入乔乔乔大王史册的操作，就发生在金铲铲的棋盘上。决胜就在最后一口气上，棋盘上已经风声鹤唳。备战席上，四个铁男列阵而立，五个大妮扣握着改写命运的机会——只等一声令下，九张铁男就能在众目睽睽之下合出三星，把整局游戏按在地上摩擦。对面还在算经济、看站位，完全不知道真正的审判马上就要落下来。谁也不会想到，乔乔乔大王没有点大妮扣，也没有接着D牌，他手一滑，把一张铁男稳稳送上了出售台。鼠标轻轻一点，金币到账，备战席上突然只剩三个铁男了。五个大妮扣你看看我，我看看你：我们是来帮你凑九张的，不是来替你补窟窿的。那一刻，乔乔乔大王卖掉的哪里是一张铁男，分明是通往三星的最后一级台阶。八缺一，棋盘寂静无声，只有那张被卖掉的铁男，在另一个时间线里缓缓合成了三星。</p></li>
        <li><time>2026年12月24日 1点41分</time><p>为什么要漏那一张狐狸</p></li>
      </ol></section>`
    );
  }
  function notes(list) {
    return list.length
      ? `<div class="grid notes">${list
          .map(
            (n) => `<article class="note" id="note-${Number(n.id)}">
      ${n.pinned ? '<b>站长置顶</b>' : ''}<p>${esc(n.content)}</p>
      <div><small>@${esc(n.nick)}${n.member_verified ? ' ✓ 已认证虎牙' : ''}</small>
      <button data-like="${Number(n.id)}" ${n.liked ? 'disabled' : ''}>♥ ${num(n.likes)}</button></div>
    </article>`,
          )
          .join('')}</div>`
      : empty('还没有便签，来写第一张吧。');
  }
  let starView = false,
    starId = 0;
  const skyEntries = () =>
    data.notes.filter((n) => !n.pinned && Number.isSafeInteger(n.id) && String(n.content || '').trim());
  // 点下一封 / 点人物时从动画池里随机挑一个（相邻不重复）；新增动图只需往对应数组追加 { still, anim }
  const skyAnims = [
    {
      still: '/stars/qiaoqiao/assets/qiaoqiao-newlook-still.webp',
      anim: '/stars/qiaoqiao/assets/qiaoqiao-newlook.webp',
    },
  ];
  const skyShortAnims = [
    {
      still: '/stars/qiaoqiao/assets/qiaoqiao-short-still.webp',
      anim: '/stars/qiaoqiao/assets/qiaoqiao-short-anim.webp',
    },
  ];
  let skyPick = 0,
    shortPick = 0;
  const pickNextAnim = (pool, last) => {
    if (pool.length <= 1) return 0;
    const k = Math.floor(Math.random() * (pool.length - 1));
    return k >= last ? k + 1 : k;
  };
  let skyPlushTimer = 0,
    skyShortTimer = 0,
    skyPlushBusy = false,
    skyShortBusy = false;
  // 重播动图：先回静帧，下一帧再切动图；地址不带时间戳，重复点击直接走浏览器缓存
  function playSkyAnim(img, a) {
    img.src = a.still;
    requestAnimationFrame(() => {
      if (img.isConnected) img.src = a.anim;
    });
  }
  // 动画播放期间锁定：不重启、不叠加，完整播完（5.4s 后回静帧）才接受下一次播放
  function playSkyPlushOnce() {
    if (skyPlushBusy || skyShortBusy) return;
    const img = $('skyHost')?.querySelector('.sky-plush img');
    if (!img) return;
    const a = skyAnims[skyPick] || skyAnims[0];
    skyPlushBusy = true;
    clearTimeout(skyPlushTimer);
    playSkyAnim(img, a);
    skyPlushTimer = setTimeout(() => {
      skyPlushBusy = false;
      const el = $('skyHost')?.querySelector('.sky-plush img');
      if (el) el.src = a.still;
    }, 5400);
  }
  function playSkyShortOnce() {
    if (skyPlushBusy || skyShortBusy) return;
    const img = $('skyHost')?.querySelector('.sky-short img');
    if (!img) return;
    const a = skyShortAnims[shortPick] || skyShortAnims[0];
    skyShortBusy = true;
    clearTimeout(skyShortTimer);
    playSkyAnim(img, a);
    skyShortTimer = setTimeout(() => {
      skyShortBusy = false;
      const el = $('skyHost')?.querySelector('.sky-short img');
      if (el) el.src = a.still;
    }, 5400);
  }
  // 应援墙语音：点「下一封」或人物时随机播一段（相邻不重复）
  // 循环逻辑与陪伴语音一致：220ms 防抖、播放中点击不打断不重播、受右上角声音开关控制
  const SKY_VOICES = [
    '/stars/qiaoqiao/assets/audio/entry-voice.m4a',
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
  const SKY_VOICE_WAIT = 220;
  let skyVoiceTimer = 0,
    skyVoiceAudio = null,
    skyVoiceLast = -1,
    skyVoiceWatched = false;
  function stopSkyVoice() {
    clearTimeout(skyVoiceTimer);
    skyVoiceTimer = 0;
    if (skyVoiceAudio) {
      try {
        skyVoiceAudio.pause();
        skyVoiceAudio.currentTime = 0;
      } catch (e) {}
    }
  }
  function watchSkySound() {
    if (skyVoiceWatched) return;
    const sound = window.QiaoSound;
    if (!sound || typeof sound.onChange !== 'function') return;
    skyVoiceWatched = true;
    sound.onChange((on) => {
      if (!on) stopSkyVoice();
    });
  }
  function pickSkyVoice() {
    const n = SKY_VOICES.length;
    if (n <= 1) return SKY_VOICES[0];
    let i = Math.floor(Math.random() * n);
    if (i === skyVoiceLast) i = (i + 1) % n;
    skyVoiceLast = i;
    return SKY_VOICES[i];
  }
  function skyVoice() {
    watchSkySound();
    const sound = window.QiaoSound;
    if (!sound || typeof sound.play !== 'function' || !sound.isOn()) {
      stopSkyVoice();
      return;
    }
    // 正在完整播放：本次点击不打断、不重播，等当前这段播完
    if (skyVoiceAudio && !skyVoiceAudio.ended && !skyVoiceAudio.paused) return;
    clearTimeout(skyVoiceTimer);
    skyVoiceTimer = setTimeout(() => {
      skyVoiceTimer = 0;
      if (!sound.isOn() || !$('skyHost')?.querySelector('.night-mail')) return;
      if (skyVoiceAudio) {
        try {
          skyVoiceAudio.pause();
          skyVoiceAudio.currentTime = 0;
        } catch (e) {}
      }
      const audio = sound.play(pickSkyVoice(), { volume: 0.8 });
      if (audio) skyVoiceAudio = audio;
    }, SKY_VOICE_WAIT);
  }
  function skyLetter() {
    const entries = skyEntries();
    let i = entries.findIndex((n) => n.id === starId);
    if (i < 0) i = 0;
    const n = entries[i];
    starId = n.id;
    return `<div id="skyLetter">
        <div class="letter-index">I H U　 /　 ${number(i + 1)}　·　${entries.length}</div>
        <div aria-live="polite" class="letter-text"><p>${esc(n.content)}</p><small>—— @${esc(n.nick || 'ihu')}${n.member_verified ? ' ✓' : ''}</small></div>
        <div class="letter-tools"><button data-like="${n.id}" ${n.liked ? 'disabled' : ''}>♥ ${num(n.likes)}</button>
        <button data-sky-step="-1" aria-label="上一封" ${entries.length === 1 ? 'disabled' : ''}>←</button><button data-sky-step="1" ${entries.length === 1 ? 'disabled' : ''}>下一封 →</button></div>
      </div>`;
  }
  function sky() {
    const entries = skyEntries();
    if (!entries.length) return '';
    const a = skyAnims[skyPick] || skyAnims[0];
    const s = skyShortAnims[shortPick] || skyShortAnims[0];
    return `<section class="night-mail" aria-label="星空来信">
      <div class="sky-map">
        <button class="sky-plush" data-sky-step="1" data-sky-play="plush" aria-label="点一下读下一封来信" title="点一下，读一封来信">
          <img src="${a.still}" alt="捧着信封的乔乔" loading="lazy" decoding="async">
        </button>
        <button class="sky-short" data-sky-step="1" data-sky-play="short" type="button" aria-label="点一下读下一封来信" title="点一下，读一封来信"><img src="${s.still}" alt="捧着信封的短发乔乔" loading="lazy" decoding="async"></button>
        <span>点一下乔乔，读下一封来信</span>
      </div>
      ${skyLetter()}
    </section>`;
  }
  function skyControls() {
    return `<div class="filters sky-tabs"><button data-sky-view="stars" aria-pressed="${starView}">✦ 星空来信</button><button data-sky-view="notes" aria-pressed="${!starView}">全部留言</button></div>`;
  }
  function fillWall() {
    if (!ready) return;
    const query = $('wallQuery').value.trim().normalize('NFKC').toLowerCase();
    const terms = query.split(/\s+/);
    const hot = $('wallOrder').value === 'hot';
    const list = data.notes.filter((n) => {
      if (starView) return n.pinned;
      const text = ('@' + n.nick + ' ' + n.content).normalize('NFKC').toLowerCase();
      return terms.every((t) => text.includes(t));
    });
    list.sort((a, b) =>
      Number(!!b.pinned) - Number(!!a.pinned) ||
      (hot ? b.likes - a.likes : 0) ||
      b.created_at - a.created_at || b.id - a.id,
    );
    $('wallCount').textContent = query ? `找到 ${list.length} / ${data.notes.length} 条` : `已加载 ${list.length} 条`;
    $('wallPost').innerHTML = starView && !list.length ? '' :
      !list.length && query ? empty('没有匹配的留言，试试别的昵称或关键词。') : notes(list);
    if (!starView && starId) $('note-' + starId)?.classList.add('chosen');
  }
  function showWall() {
    $('wallFilter').hidden = starView;
    if (!starView) {
      clearTimeout(skyPlushTimer);
      clearTimeout(skyShortTimer);
      skyPlushBusy = false;
      skyShortBusy = false;
      stopSkyVoice();
    }
    $('skyHost').innerHTML = starView && ready ? sky() || empty('还没有星空来信。') : '';
    fillWall();
  }
  function wall() {
    return (
      title('ihu 应援墙', '', `<div class="wall-links"><a href="#/journey">陪伴足迹</a><a href="#/vote">每周选角</a><button class="btn primary" id="writeNote" aria-expanded="false" aria-controls="smWallForm">＋ 写留言</button></div>`) +
      `<form id="smWallForm" class="paper" hidden>
        <input name="nick" aria-label="昵称" maxlength="24" placeholder="你的昵称" required>
        <textarea name="content" aria-label="给乔乔的便签" placeholder="写下想和乔乔分享的心情…" maxlength="240" rows="3" required></textarea>
        <div class="row"><small>发布后，昵称和留言将公开展示。</small><button class="btn primary">贴上便签</button></div>
      </form>` +
      `<div class="wall-tools">${skyControls()}
        <div id="wallFilter" class="filters">
          <input type="search" id="wallQuery" aria-label="搜索昵称或留言" placeholder="搜昵称或留言内容" maxlength="80">
          <select id="wallOrder" aria-label="留言排序"><option value="new">最新发布</option><option value="hot">最多点赞</option></select>
          <span id="wallCount" role="status"></span>
        </div>
      </div><div id="skyHost"></div><div id="wallPost">${ready ? '' : empty('正在读取留言…')}</div>`
    );
  }
  // ihu考试：题目、判题、计时与排行榜均由服务端接口提供（独立实现在 ihu-exam.js）
  function quizTestPage() {
    return (
      title('ihu考试', 'ihu考试：猛虎王题库全题测试，题目与选项随机打乱，答完自动进入下一题，答完全部题目才计入排行榜；仅登录水友可参加，游客可查看排行榜。') +
      '<div class="dq-board" id="quizTestBoard"><div class="dq-empty">正在确认登录状态…</div></div>' +
      '<div class="dq-board qt-lb" id="quizTestLbBoard"><div class="dq-board-title">答题排行 <small>仅登录水友上榜 · 取个人最佳成绩（答对题数多优先，同题数用时短优先） · 每 60 秒自动刷新</small></div><div class="qt-lb-body"><div class="dq-empty">排行榜加载中…</div></div></div>'
    );
  }
  function submission() {
    // 复用全站字段和上传压缩逻辑，类型由 URL 决定，便于分享和返回。
    const template = document.createElement('template');
    template.innerHTML = shared.renderSubmitPage(data, ui);
    const form = template.content.querySelector('form');
    form.className = 'paper';
    form.querySelectorAll('.sm-field').forEach((f, i) => {
      const input = f.querySelector('input,select,textarea');
      input.id = 'field' + i;
      f.querySelector('label').htmlFor = input.id;
    });
    const file = form.querySelector('input[type=file]');
    if (file) file.insertAdjacentHTML('afterend', '<img id="filePreview" hidden alt="所选图片预览">');
    return `<div class="submission">${title('投给惜乔', '请分享自己的作品，或已获得授权的内容。')}
      <div class="filters">${Object.entries(categories)
        .map(
          ([key, name]) =>
            `<a href="#/submit?type=${key}" ${ui.submitKind === key ? 'aria-current="page"' : ''}>${name}</a>`,
        )
        .join('')}</div>
      ${form.outerHTML}</div>`;
  }
  function bulletin() {
    const list = data.star.notices || [];
    const first = list.find((n) => n.kind === '请假') || list[0];
    if (!first) return '';
    return `<details class="bulletin"><summary><b><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2" aria-hidden="true"><path d="M3 10v5h5l11 4V5L8 10ZM6 15l2 6h3l-2-6M22 10v4"/></svg><span class="film-only">放映公告</span><span class="cafe-only">猫咖公告</span></b><span>${first.kind === '请假' ? '请假 · ' : ''}${announcementText(first.text)}</span><em>全部 ${list.length}⌄</em></summary>${notices()}</details>`;
  }
  function home() {
    return (
      bulletin() +
      hero() +
      `<section class="issue-ticket" aria-label="今日乔乔">${ready ? daily.ticket() : '正在整理日报…'}</section>` +
      heading('你就不会', '<span class="dq-head-sub">（每日答对一题可获得10虎粮喂养你的专属虎虎；未登录游客无法领取虎粮和加入积分排行嗷）</span>') +
      `<div class="dq-board" id="dailyQuizBoard"><div class="dq-empty">排行榜加载中…</div></div>` +
      `<div class="row tabs screening"><div><h2>今日放映</h2><a href="#/stickers">表情包</a></div><a href="#/clips">全部切片 →</a></div>
      <div class="grid highlights">${selectedClips() || empty('暂时没有可用切片。')}</div>` +
      `<section class="home-photos" aria-label="今日惜乔">
        <div class="row"><h2>今日惜乔</h2>
          <div class="photo-switch">
            <button data-hall="roles" aria-pressed="true">角色</button>
            ${data.wallpapers.length ? '<button data-hall="snaps" aria-pressed="false">写真</button>' : ''}
          </div>
          <a href="#/works" id="hallLink">全部作品 →</a>
        </div>
        <div id="roles" class="contact-sheet home-sheet">${castOfDay().map(printCard).join('')}</div>
        <div id="snaps" class="contact-sheet home-sheet" hidden>${data.wallpapers.slice(0, 3).map((g) =>
          `<article class="print-card"><button data-sm-lb="${Number(g.id)}" aria-label="查看大图 ${esc(g.title)}">${img(g.preview_url || g.thumb_url || g.image_url, g.title)}</button></article>`,
        ).join('')}</div>
      </section>` +
      `<div class="home-actions">
        <a href="#/journey">陪伴足迹</a><a href="#/vote">每周选角</a><a href="#/memes">梗百科</a>
      </div>` +
      heading('ihu 应援墙', '<a href="#/wall">全部留言 →</a>') +
      notes(data.notes.filter((n) => !n.pinned).slice(0, 3))
    );
  }

  let objectUrl;
  function releaseImage() {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }
  function render() {
    releaseImage();
    const pages = {
      home,
      journey: () => club.page('journey'),
      vote: () => club.page('vote'),
      daily: () => (ready ? daily.page() : empty('正在整理日报…')),
      works: worksPage,
      rider,
      archive,
      memes: memePage,
      wall,
      submit: submission,
      quizbank: quizTestPage,
      clips: () => clipsPage(),
      stickers: () => clipsPage(true),
      gallery: galleryPage,
    };
    slideRequest++;
    view.dataset.page = route;
    view.innerHTML = pages[route]();
    daily.mount();
    club.mount(route);
    if (route === 'wall') showWall();
    if (route === 'quizbank' && window.QuizTest) window.QuizTest.mount();
    if (route === 'home') {
      syncSideNotes();
      if (window.DailyQuiz) window.DailyQuiz.mount();
    }
    autoRoll();
    if (route === 'clips') results();
    if (route === 'gallery') refreshGallery();
    if (route === 'works') searchWorks();
    liveStatus();
    if (route === 'submit' && $('smSubmitForm').elements.kind) {
      const select = $('smSubmitForm').elements.kind;
      select
        .closest('.sm-field')
        .insertAdjacentHTML(
          'afterend',
          '<div class="sm-field"><label for="aspect">图片方向</label><select id="aspect" name="aspect"><option value="desktop">横屏</option><option value="mobile">竖屏</option><option value="square">方形</option></select></div>',
        );
      $('aspect').value = select.value === 'sticker' ? 'square' : 'desktop';
    }
  }
  function navigate() {
    more.open = false;
    if (exhibit.open) exhibit.close();
    if ($('light').open) $('light').close();
    const [path, params] = location.hash.replace(/^#\/?/, '').split('?');
    route = Object.hasOwn(labels, path) ? path : 'home';
    const query = new URLSearchParams(params);
    if (route === 'daily') daily.select(query.get('day'));
    if (route === 'clips') readFilters(query);
    if (route === 'gallery') {
      ui.album = albums.includes(query.get('album')) ? query.get('album') : '全部';
      ui.photoQuery = (query.get('q') || '').slice(0, 80);
    }
    const sharedId = query.get('work');
    const requestedNote = Number(new URLSearchParams(params).get('note'));
    if (route === 'wall') {
      starView = !requestedNote;
      starId = requestedNote || 0;
    }
    const sharedWork = route === 'works' && works.find((w) => w.id === sharedId && w.src);
    if (sharedWork) {
      focusId = sharedWork.id;
      solo = roleQuery = '';
      ui.series = '全部';
    }
    const kind = new URLSearchParams(params).get('type');
    ui.submitKind = Object.hasOwn(categories, kind) ? kind : 'clip';
    document.title =
      labels[route] +
      ' · 乔乔乔大王 | ' +
      (document.documentElement.dataset.scene === 'cinema' ? '惜乔放映室' : '乔乔猫咖');
    document.querySelectorAll('header a').forEach((a) => {
      if (a.hash === '#/' + parentPage(route)) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    more.classList.toggle('current', !!panel.querySelector('[aria-current]'));
    render();
    window.scrollTo(0, 0);
    jumpToNote();
    if (sharedWork) theater();
  }
  function readFilters(query) {
    const period = query.get('day') || '';
    ui.period = /^(week|\d{4}-\d\d-\d\d)$/.test(period) ? period : '';
    ui.q = (query.get('q') || '').slice(0, 100);
    ui.sort = query.get('sort') === 'hot' ? 'hot' : 'new';
    ui.topic = Object.hasOwn(daily.topics, query.get('topic')) ? query.get('topic') : '';
    ui.plat = (query.get('platform') || '').slice(0, 40);
    ui.fav = query.get('fav') === '1';
    ui.limit = 12;
  }
  function updateList() {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries({
      day: ui.period,
      q: ui.q,
      topic: ui.topic,
      platform: ui.plat,
      sort: ui.sort === 'hot' ? 'hot' : '',
      fav: ui.fav ? '1' : '',
    }))
      if (value) query.set(key, value);
    history.replaceState(history.state, '', '#/clips' + (query.size ? '?' + query : ''));
    ui.limit = 12;
    results();
  }
  view.addEventListener('input', (e) => {
    const target = e.target;
    if (target.id === 'wallQuery') fillWall();
    if (target.id === 'search') {
      ui.q = target.value;
      updateList();
    }
    if (target.id === 'photoQuery') {
      ui.photoQuery = target.value;
      filterAlbum();
    }
    if (target.id === 'roleSearch') {
      solo = '';
      roleQuery = target.value;
      searchWorks();
    }
    if (target.id === 'memeSearch') {
      const items = [...view.querySelectorAll('#glossary .term')];
      items.forEach((d) => (d.hidden = !d.dataset.index.includes(target.value.trim().toLowerCase())));
      $('termCount').textContent = items.filter((d) => !d.hidden).length + ' 个词条';
      $('noMeme').hidden = items.some((d) => !d.hidden);
    }
  });
  view.addEventListener('change', (e) => {
    const el = e.target;
    if (el.id === 'wallOrder') fillWall();
    if (el.id === 'period') {
      ui.period = el.value;
      updateList();
    }
    if (el.id === 'sort') {
      ui.sort = el.value;
      updateList();
    }
    if (el.id === 'platform') {
      ui.plat = el.value;
      updateList();
    }
    if (el.type === 'file') {
      releaseImage();
      const preview = $('filePreview');
      const file = el.files[0];
      preview.hidden = true;
      el.setCustomValidity('');
      if (!file) return;
      if (
        file.size > 8 * 1024 * 1024 ||
        !['image/jpeg', 'image/webp', 'image/gif', 'image/png'].includes(file.type)
      ) {
        el.setCustomValidity('请选用 8 MB 以内的 JPG、PNG、WebP 或 GIF 图片。');
        el.reportValidity();
        return;
      }
      objectUrl = URL.createObjectURL(file);
      preview.onload = () => {
        preview.hidden = false;
        if ($('aspect')) $('aspect').value = orientation(preview);
      };
      preview.onerror = () => {
        el.setCustomValidity('无法打开这张图片。');
        el.reportValidity();
      };
      preview.src = objectUrl;
    }
  });
  function paintFavorites() {
    if (route === 'works' && ui.series === '我的收藏') searchWorks();
    if (route === 'clips' && ui.fav) results();
    document.querySelectorAll('button[data-save]').forEach((b) => {
      const active = saved.has(b.dataset.save);
      b.setAttribute('aria-pressed', String(active));
      b.setAttribute('aria-label', active ? '取消收藏' : '收藏');
      b.textContent = active ? '♥' : '♡';
    });
    if (exhibit.open && ui.series === '我的收藏' && route === 'works') theater();
  }
  window.QiaoPet.onShelf = (account, keys) => {
    const next = new Set(keys || []);
    const changed =
      shelfKey !== account || loadingShelf !== (keys === null) || cloudShelf !== Array.isArray(keys);
    if (!changed && (!cloudShelf || (next.size === saved.size && [...next].every((x) => saved.has(x)))))
      return;
    shelfKey = account;
    cloudShelf = Array.isArray(keys);
    loadingShelf = keys === null;
    saved = keys === undefined ? new Set(readList(storedShelf())) : next;
    if (changed && exhibit.open && !loadingShelf) recordView(favoriteKey({ id: focusId }));
    paintFavorites();
  };
  window.QiaoPet.library = () => {
    const describe = (item) => {
      const work = works.find((w) => favoriteKey(w) === item);
      if (work)
        return {
          title: work.name + ' · ' + work.subtitle,
          href: work.src ? '#/works?work=' + work.id : work.href,
        };
      const clip = data.clips.find((c) => videoKey(c) === item);
      return clip ? { title: clip.title, href: url(clip.url, '#/clips') } : null;
    };
    return {
      recent: readList(recentKey()).map(describe).filter(Boolean),
      favorites: [...saved].reverse().map(describe).filter(Boolean),
    };
  };
  view.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    const item = a?.closest('[data-clip-key]')?.dataset.clipKey;
    if (item) recordView(item);
  });
  view.addEventListener(
    'play',
    (e) => {
      const item = e.target.closest('[data-clip-key]')?.dataset.clipKey;
      if (item) recordView(item);
    },
    true,
  );
  const pendingFavorites = new Set();
  async function save(button) {
    const key = button.dataset.save;
    if (loadingShelf) {
      toast('正在读取收藏，请稍后再试。');
      return;
    }
    if (cloudShelf) {
      const account = shelfKey;
      if (pendingFavorites.has(key)) return;
      const active = !saved.has(key);
      pendingFavorites.add(key);
      try {
        const ok = await window.QiaoPet.favorite(key, active);
        if (account === shelfKey)
          toast(ok ? (active ? '已收藏到会员账号' : '已取消收藏') : '收藏未同步，请打开乔乔猫检查存档。');
      } finally {
        pendingFavorites.delete(key);
      }
      return;
    }
    if (saved.has(key)) saved.delete(key);
    else saved.add(key);
    try {
      localStorage.setItem(storedShelf(), JSON.stringify([...saved]));
      toast(saved.has(key) ? '已收藏到这台设备' : '已取消收藏');
    } catch {
      toast('浏览器未开启本地存储，收藏仅在本次打开期间有效。');
    }
    if (route === 'works' && ui.series === '我的收藏') render();
    else if (route === 'clips' && ui.fav) results();
    else {
      const active = saved.has(key);
      button.setAttribute('aria-pressed', String(active));
      button.setAttribute('aria-label', active ? '取消收藏' : '收藏');
      button.textContent = active ? '♥' : '♡';
    }
  }
  const pendingLikes = new Set();
  async function like(button) {
    const id = Number(button.dataset.like);
    if (pendingLikes.has(id)) return;
    pendingLikes.add(id);
    button.disabled = true;
    try {
      const res = await fetch('/api/cosmos/wall/' + id + '/like', { method: 'POST' });
      const result = await res.json();
      if (!res.ok || !result.ok) throw new Error(result.error || '点赞失败');
      const note = data.notes.find((n) => Number(n.id) === id);
      if (note) Object.assign(note, { liked: true, likes: result.likes });
      const current = view.querySelector(`[data-like="${id}"]`);
      if (current) {
        current.textContent = '♥ ' + num(result.likes);
        current.disabled = true;
      }
      const star = view.querySelector('[data-star="' + id + '"]');
      if (star && !reduceMotion.matches)
        star.animate([{ scale: 1 }, { scale: 1.6 }, { scale: 1 }], { duration: 620 });
    } catch (error) {
      button.disabled = false;
      toast(error.message);
    } finally {
      pendingLikes.delete(id);
    }
  }
  view.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if ('duel' in d) {
      const story = $('duelStory');
      if (story && !story.open) story.showModal();
    } else if (d.hall) {
      const roles = d.hall === 'roles';
      $('roles').hidden = !roles;
      $('snaps').hidden = roles;
      $('hallLink').href = roles ? '#/works' : '#/gallery';
      $('hallLink').textContent = roles ? '全部作品 →' : '全部照片 →';
      view.querySelectorAll('[data-hall]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn === b)));
      appear($(d.hall), roles ? -12 : 12);
    } else if (d.linkTerm) {
      const link = location.origin + location.pathname + '#/memes?entry=' + d.linkTerm;
      navigator.clipboard?.writeText
        ? navigator.clipboard
            .writeText(link)
            .then(() => toast('已复制词条链接'))
            .catch(() => window.prompt('复制词条链接', link))
        : window.prompt('复制词条链接', link);
    } else if (d.jump) {
      const target = $(d.jump);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ behavior: reduceMotion.matches ? 'instant' : 'smooth' });
    } else if ('reloadPeaks' in d) daily.mount();
    else if ('topic' in d) {
      ui.topic = d.topic;
      view.querySelectorAll('[data-topic]').forEach((n) => n.setAttribute('aria-pressed', String(n === b)));
      updateList();
    } else if (b.id === 'closeDuel') $('duelStory').close();
    else if (b.id === 'resetClips') {
      readFilters(new URLSearchParams());
      history.replaceState(history.state, '', '#/clips');
      render();
      $('search').focus({ preventScroll: true });
    } else if (b.id === 'writeNote') {
      const form = $('smWallForm');
      form.hidden = !form.hidden;
      b.setAttribute('aria-expanded', String(!form.hidden));
      b.textContent = form.hidden ? '＋ 写留言' : '收起输入框';
      if (!form.hidden) form.elements.nick.focus();
    } else if (d.skyView) {
      starView = d.skyView === 'stars';
      view
        .querySelectorAll('[data-sky-view]')
        .forEach((btn) => btn.setAttribute('aria-pressed', String(btn === b)));
      showWall();
    } else if (d.star || d.skyStep) {
      const entries = skyEntries();
      const index = entries.findIndex((n) => n.id === starId);
      starId = d.star
        ? Number(d.star)
        : entries[(index + Number(d.skyStep) + entries.length) % entries.length].id;
      const stepNext = Number(d.skyStep) === 1;
      const who = d.skyPlay || (stepNext ? (Math.random() < 0.5 ? 'plush' : 'short') : '');
      // 点「下一封」或两个人物形象时随机播一段应援墙语音（上一封、深链跳转不播）
      if (stepNext) skyVoice();
      // 动画播放中：只换信纸内容，不重绘人物、不重启动画；等本次播完后再响应新的播放
      const canPlay = stepNext && !skyPlushBusy && !skyShortBusy;
      if (canPlay) {
        if (who === 'plush') skyPick = pickNextAnim(skyAnims, skyPick);
        else shortPick = pickNextAnim(skyShortAnims, shortPick);
      }
      const host = $('skyHost');
      const letter = host?.querySelector('#skyLetter');
      if (host && letter) letter.outerHTML = skyLetter();
      else if (host) host.innerHTML = sky();
      if (canPlay) {
        if (who === 'plush') playSkyPlushOnce();
        else playSkyShortOnce();
      }
      const target = d.star
        ? '[data-star="' + starId + '"]'
        : d.skyPlay
          ? '.sky-' + d.skyPlay
          : '#skyLetter [data-sky-step="' + d.skyStep + '"]';
      view.querySelector(target)?.focus({ preventScroll: true });
      appear(view.querySelector('.letter-text'));
    } else if (d.smLb && Number(d.smLb) < 0) {
      const photo = showPhotos.find((g) => g.id === Number(d.smLb));
      if (photo) lightbox(photo);
    } else if (d.save) save(b);
    else if (d.like) like(b);
    else if (d.rail) {
      const rail = view.querySelector('.cast-rail');
      rail.scrollBy({
        left: Number(d.rail) * rail.clientWidth * 0.82,
        behavior: reduceMotion.matches ? 'instant' : 'smooth',
      });
    } else if (b.id === 'chooseSeries') {
      $('seriesDrawer').showModal();
    } else if (b.id === 'closeSeries') {
      $('seriesDrawer').close();
    } else if (d.solo !== undefined || b.id === 'clearWorks') {
      solo = d.solo || '';
      roleQuery = '';
      ui.series = '全部';
      $('roleSearch').value = '';
      if (!solo) view.querySelector('.cast-rail').scrollLeft = 0;
      searchWorks();
      appear($('stage'));
      window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'instant' : 'smooth' });
    } else if (d.series || b.id === 'favoriteWorks') {
      solo = '';
      ui.series = d.series || (ui.series === '我的收藏' ? '全部' : '我的收藏');
      $('seriesDrawer').close();
      searchWorks();
      appear($('wallOfPrints'));
    } else if (d.album || b.id === 'albumReset') {
      ui.album = d.album || '全部';
      if (!d.album) ui.photoQuery = $('photoQuery').value = '';
      filterAlbum();
      appear($('albumRows'));
    } else if (b.id === 'drawPhoto') {
      const items = photos();
      if (items.length) lightbox(items[Math.floor(Math.random() * items.length)]);
    } else if (d.reel) {
      const n = Number(d.reel);
      showSlide((slide + n + pictures.length) % pictures.length, n);
    } else if (d.slide !== undefined) {
      showSlide(Number(d.slide));
    } else if (b.id === 'rollToggle') {
      paused = !paused;
      b.closest('.hero').classList.toggle('is-paused', paused);
      b.textContent = paused ? '▶' : 'Ⅱ';
      b.setAttribute('aria-label', paused ? '播放轮播' : '暂停轮播');
      autoRoll();
    } else if (b.id === 'portrait') lightbox(photos()[slide]);
    else if (b.id === 'favorites') {
      ui.fav = !ui.fav;
      b.setAttribute('aria-pressed', String(ui.fav));
      updateList();
    } else if (b.id === 'more') {
      ui.limit += 12;
      results();
    } else if (b.id === 'random') {
      const list = matches();
      const item = list[Math.floor(Math.random() * list.length)];
      if (item) {
        $('results').innerHTML =
          `<div class="random"><div class="row"><h2>乔乔猫选中了这条</h2><button id="backList">返回列表</button></div>${clip(item)}</div>`;
      }
    } else if (b.id === 'backList') results();
  });
  view.addEventListener(
    'error',
    (e) => {
      const el = e.target;
      if (el.tagName !== 'IMG' || el.id === 'filePreview' || el.dataset.fallback) return;
      el.dataset.fallback = '1';
      if (el.src.includes('/api/bili-cover')) {
        el.dataset.fallback = location.origin + fallback;
        return;
      }
      el.src = fallback;
    },
    true,
  );
  $('up').onclick = () => window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'instant' : 'smooth' });
  shared.bindInteractions({
    root: view,
    slug: 'qiaoqiao',
    getData: () => data,
    ui,
    rerender: render,
    toast,
    openLightbox: lightbox,
  });
  let loading = false;
  async function refresh() {
    if (loading) return;
    loading = true;
    try {
      const res = await fetch('/api/cosmos/star/qiaoqiao', {
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error('load');
      const fresh = await res.json();
      if (fresh.star?.slug !== 'qiaoqiao') throw new Error('invalid');
      $('network').hidden = true;
      window.QiaoPet.setAlbum(
        [...(fresh.wallpapers || []), ...dailyPhotos].map((g) => url(g.image_url)).filter(Boolean),
      );
      if (!ready) {
        Object.assign(data, fresh);
        ready = true;
        // 首次响应到达前，用户可能已开始填写表单。
        if (route === 'wall') {
          showWall();
          jumpToNote();
        } else if (!['submit', 'works', 'journey', 'vote', 'quizbank'].includes(route)) render();
      } else {
        data.star.live = fresh.star.live;
        const changed = JSON.stringify(data.star.notices) !== JSON.stringify(fresh.star.notices);
        data.star.notices = fresh.star.notices;
        if (route === 'home' && changed) {
          const previous = view.querySelector('.bulletin');
          if (!previous) view.insertAdjacentHTML('afterbegin', bulletin());
          else if (!previous.open) previous.outerHTML = bulletin();
        }
        if (route === 'daily' && !$('light').open) {
          const previous = daily.selected(),
            snapshot = JSON.stringify(daily.story(previous));
          Object.assign(data, fresh);
          daily.select(new URLSearchParams(location.hash.split('?')[1]).get('day'));
          if (previous !== daily.selected() || snapshot !== JSON.stringify(daily.story(daily.selected())))
            render();
          else if (previous === photoDay() && $('issueTime')) {
            daily.updateStatus();
          }
        }
        if (route !== 'clips' && Array.isArray(fresh.clips)) data.clips = fresh.clips;
        if (route === 'home' && !$('light').open) {
          for (const type of ['wallpapers', 'fanart', 'stickers', 'notes', 'memes'])
            if (Array.isArray(fresh[type])) data[type] = fresh[type];
          const ticket = view.querySelector('.issue-ticket');
          if (ticket && !ticket.contains(document.activeElement)) ticket.innerHTML = daily.ticket();
        }
        if (route === 'home' && !$('light').open && !exhibit.open && currentDay !== photoDay()) {
          data.wallpapers = fresh.wallpapers || [];
          data.fanart = fresh.fanart || [];
          render();
        }
        if (Array.isArray(fresh.notes) && route === 'home') {
          data.notes = fresh.notes;
          if ($('dailyNote')) $('dailyNote').innerHTML = dailyNote();
          syncSideNotes();
        }
        liveStatus();
      }
    } catch {
      $('network').hidden = false;
      $('network').innerHTML = '暂时无法更新直播数据。 <button id="retry">重新连接</button>';
      $('retry').onclick = refresh;
      data.star.live = null;
      liveStatus();
      if (route === 'daily') daily.updateStatus();
      if (route === 'home' && ready) view.querySelector('.issue-ticket').innerHTML = daily.ticket();
    } finally {
      loading = false;
    }
  }
  let transition;
  function changePage() {
    transition?.skipTransition();
    const to = location.hash.slice(2).split('?')[0];
    const direction = Math.sign(pageIndex(to) - pageIndex(route)) || 1;
    document.documentElement.style.setProperty('--page-shift', direction * 36 + 'px');
    if (reduceMotion.matches || exhibit.open || $('light').open || document.hidden) {
      navigate();
      return;
    }
    if (!document.startViewTransition) {
      navigate();
      appear(view, direction * 28);
      return;
    }
    const goal = location.hash;
    const t = document.startViewTransition(() => {
      if (location.hash === goal) navigate();
    });
    transition = t;
    // 视口变化或连续切页时浏览器会跳过快照，路由更新仍然生效。
    t.ready.catch((error) => {
      if (!['AbortError', 'InvalidStateError'].includes(error.name)) console.error(error);
    });
    t.finished.finally(() => {
      if (transition === t) transition = null;
    });
  }
  window.addEventListener('hashchange', changePage);
  window.QiaoPet.setAlbum(
    dailyPhotos.map((g) => url(g.image_url)),
    true,
  );
  navigate();
  window.QiaoPet.refreshShelf();
  refresh();
  setInterval(() => {
    if (!document.hidden) refresh();
  }, 90000);
  let lastVisRefreshAt = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    const now = Date.now();
    if (now - lastVisRefreshAt < 15000) return;
    lastVisRefreshAt = now;
    refresh();
  });
})();
