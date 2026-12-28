/* 小唯 · 喵喵来信。依赖牛牛宇宙同源 API。不包含模拟直播数据。 */
(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const SLUG = 'xiaowei',
    API = '/api/cosmos/star/' + SLUG;
  const FALLBACK = '/stars/xiaowei/cover.jpg';
  const content = window.XiaoweiContent || { clips: [], photos: [], replays: [], danmaku: [] };
  const profile = content.profile || {};
  const nativeWall = document.documentElement.dataset.guestbook === 'native';
  const visitorToken = window.XW.token;
  const WALL_PAGE_SIZE = 10;
  let wallData = [],
    wallError = false,
    wallLoaded = false,
    wallBusy = false,
    wallTotal = 0,
    wallSort = 'newest',
    wallPage = 1,
    wallExpanded = false;
  const state = {
    data: null,
    loading: false,
    error: false,
    time: null,
    route: 'home',
    search: '',
    filter: 'all',
    media: 'clips',
    kind: 'clip',
    photos: [],
    photoIndex: 0,
  };
  const view = $('#view');
  const esc = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  function safeUrl(value, fallback = '') {
    if (typeof value !== 'string' || !value.trim()) return fallback;
    const s = value.trim();
    if (/[\u0000-\u001f\\]/.test(s) || s.startsWith('//')) return fallback;
    try {
      const u = new URL(s, location.protocol === 'file:' ? 'https://nncm.top' : location.origin);
      return ['http:', 'https:'].includes(u.protocol) ? u.href : fallback;
    } catch {
      return fallback;
    }
  }
  const list = (key) =>
    Array.isArray(state.data?.[key]) ? state.data[key].filter((v) => v && typeof v === 'object') : [];
  const originalNotes = () =>
    Array.isArray(state.data?.notes) ? list('notes') : content.original_notes || [];
  const wallNotes = () =>
    nativeWall
      ? [
          ...wallData,
          ...originalNotes().map((n) => ({ ...n, id: 'upstream:' + n.id, origin: 'niuniu', mine: false })),
        ].sort(
          (a, b) =>
            Number(b.pinned || 0) - Number(a.pinned || 0) || Number(b.created_at) - Number(a.created_at),
        )
      : originalNotes();
  const number = (n) =>
    n !== null && n !== '' && n !== undefined && Number.isFinite(Number(n)) && Number(n) >= 0
      ? Number(n).toLocaleString('zh-CN')
      : '—';
  function duration(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n)) || Number(n) < 0) return '—';
    const m = Math.floor(Number(n) / 60);
    return `${Math.floor(m / 60)} 时 ${String(m % 60).padStart(2, '0')} 分`;
  }
  function readLocal(key, fallback = null) {
    return window.XW.get('xw:' + key, fallback);
  }
  function writeLocal(key, value) {
    return window.XW.set('xw:' + key, value);
  }
  function toast(text) {
    $('#toast').textContent = text;
    $('#toast').hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => ($('#toast').hidden = true), 4200);
  }
  function title(eyebrow, heading, text = '', link = '') {
    return `<div class="section-head"><div><span class="eyebrow">${eyebrow}</span><h2>${heading}</h2>${text ? `<p>${esc(text)}</p>` : ''}</div>${link}</div>`;
  }
  function empty(heading, text, action = '') {
    return `<div class="empty"><img class="empty-cat" src="/stars/xiaowei/assets/ruanruan-sleep.webp" alt="睡觉的软软"><h3>${esc(heading)}</h3><p>${esc(text)}</p>${action}</div>`;
  }
  function noContent(label) {
    return state.data
      ? empty(
          `${label}，等你一起收藏`,
          '这里会展示站内已经发布的内容。',
          '<a class="button outline" href="#/submit">分享你的收藏</a>',
        )
      : empty(
          state.loading ? '正在打开云朵收藏' : '云朵信号暂时走散了',
          state.loading ? '正在连接牛牛宇宙公开数据。' : '数据连接恢复后，内容会自动出现。你也可以手动重试。',
          '<button class="button outline" data-retry>重新连接</button>',
        );
  }
  function filters(items) {
    return `<div class="filters" role="group" aria-label="内容筛选">${items.map(([id, label]) => `<button data-filter="${id}" aria-pressed="${state.filter === id}">${label}</button>`).join('')}</div>`;
  }
  function allImages() {
    const result = [],
      seen = new Set();
    for (const [items, kind] of [
      [content.photos, 'wallpaper'],
      [list('wallpapers'), 'wallpaper'],
      [list('fanart'), 'fanart'],
      [list('stickers'), 'sticker'],
    ])
      for (const item of items) {
        const src = safeUrl(item.image_url);
        if (!src || seen.has(src)) continue;
        seen.add(src);
        result.push({ ...item, kind: item.kind || kind, image_url: src });
      }
    return result;
  }
  function allClips() {
    const result = [],
      seen = new Set();
    const originals = Array.isArray(state.data?.clips) ? list('clips') : content.original_clips || [];
    for (const c of [...originals, ...content.clips]) {
      const info = `${c.title || ''} ${c.tags || ''} ${c.description || ''}`;
      // The star API already scopes its moderated clips. Keep originals and their own covers before supplements.
      if (!originals.includes(c) && !c.verified && !/小唯/.test(info)) continue;
      const key = c.bvid || String(c.url || '').match(/BV[a-zA-Z0-9]+/)?.[0] || c.url;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      result.push(
        !c.cover_url && content.bili_covers?.[key] && Object.hasOwn(content.bili_covers, key)
          ? { ...c, cover_url: content.bili_covers[key] }
          : c,
      );
    }
    return result;
  }
  function clipCard(c) {
    const href = safeUrl(c.url),
      cover = safeUrl(c.cover_thumb_url) || safeUrl(c.cover_preview_url) || safeUrl(c.cover_url);
    return `<article class="clip">${href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">` : '<div>'}<div class="clip-image">${cover ? `<img data-video-cover src="${esc(cover)}" alt="${esc(c.title || '视频封面')}" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '<span class="cover-missing">原视频暂无封面</span>'}<span class="play" aria-hidden="true">▷</span>${c.duration ? `<span class="duration">${esc(c.duration)}</span>` : ''}</div><h3>${esc(c.title || '未命名切片')}</h3><p class="meta">${esc(c.author_nick || '水友分享')} · ${esc({ bilibili: '哔哩哔哩', huya: '虎牙', douyin: '抖音', local: '站内视频' }[c.platform] || c.platform || '视频')}${c.play_count != null ? ' · ' + number(c.play_count) + ' 次播放' : ''}</p>${href ? '</a>' : '</div>'}</article>`;
  }
  function galleryCards(items) {
    state.galleryPhotos = items;
    return `<div class="gallery">${items.map((g, i) => {
      const thumb = safeUrl(g.thumb_url) || safeUrl(g.preview_url) || (window.XiaoweiPhotoQuality ? window.XiaoweiPhotoQuality.thumb(g.image_url) : g.image_url);
      const preview = safeUrl(g.preview_url) || g.image_url;
      const srcset = thumb && preview && thumb !== preview && preview !== g.image_url ? ` srcset="${esc(thumb)} 480w, ${esc(preview)} 1280w" sizes="(max-width: 800px) 44vw, 24vw"` : '';
      return `<article class="gallery-card"><button data-photo="${i}" aria-label="查看 ${esc(g.title || '图片')}"><img src="${esc(thumb)}"${srcset} alt="${esc(g.title || '粉丝作品')}" loading="lazy" decoding="async"></button><div class="gallery-caption"><h3>${esc(g.title || '云朵收藏')}</h3><p class="meta">${esc(g.author_nick || '水友分享')}</p></div></article>`;
    }).join('')}</div>`;
  }

  const XW = window.XW,
    main = $('#main'),
    homePanel = $('#wonderland'),
    inner = $('#inner');
  const compose = document.createElement('section');
  compose.className = 'compose';
  compose.innerHTML = `<form id="wallForm" class="form-panel"><div class="mail-cat-photo"><img src="/stars/xiaowei/assets/ruanruan-hug.webp" alt="小唯抱着软软" loading="lazy" decoding="async"><span>猫咪邮局 · 营业中 ฅ</span></div><h3>寄一封喵喵来信</h3><p>填写展示 ID 就能留言，不需要注册。寄出的来信会展示给所有访客。</p><div id="wallMemberTip" class="wall-member-tip" data-state="guest"></div><label class="field"><span>你的 ID / 昵称</span><input name="nick" maxlength="24" required autocomplete="nickname" placeholder="留下豆奶们熟悉的名字" value="${esc(readLocal('display-id', ''))}"></label><label class="field field-grow"><span>想对小唯说的话</span><textarea name="content" minlength="2" maxlength="240" required placeholder="今天也辛苦啦…"></textarea></label><div class="emoji-bar" role="group" aria-label="添加表情">${['♡', '加油！', '晚安 ☾', '软软 ฅ^•ﻌ•^ฅ', '豆奶集合！'].map((t) => `<button type="button" data-emoji="${esc(t)}">${esc(t)}</button>`).join('')}</div><div class="compose-meta"><span>草稿自动保存</span><output id="wallCount">0 / 240</output></div><button class="button primary" type="submit">寄出这封信</button><p class="form-feedback" role="status"></p></form>`;
  const wallForm = $('#wallForm', compose);
  const wallMemberTip = $('#wallMemberTip', compose);
  let wallMember = { logged_in: false, member: null };
  function renderWallMemberTip() {
    if (!wallMemberTip) return;
    if (nativeWall) {
      wallMemberTip.hidden = true;
      return;
    }
    wallMemberTip.hidden = false;
    const logged = Boolean(wallMember.logged_in && wallMember.member?.id);
    wallMemberTip.dataset.state = logged ? 'logged' : 'guest';
    if (logged) {
      const name = esc(String(wallMember.member.name || '水友').trim() || '水友');
      wallMemberTip.innerHTML = `<span>☁ 已登录：<strong>${name}</strong>（绑定虎牙后留言自动展示认证徽章与装扮，点赞跨设备保留）</span>`;
      return;
    }
    wallMemberTip.innerHTML =
      '<span>登录并绑定虎牙可带认证徽章与装扮，且点赞跨设备保留</span>' +
      (parent !== window ? '<button type="button" class="wall-member-btn" data-wall-login>去登录 →</button>' : '');
  }
  wallMemberTip?.addEventListener('click', (e) => {
    if (!e.target?.closest?.('[data-wall-login]')) return;
    if (parent !== window) {
      try {
        parent.postMessage({ type: 'xiaowei:open-login' }, location.origin);
      } catch {}
    }
  });
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin) return;
    if (e.data?.type !== 'xiaowei:member') return;
    wallMember = {
      logged_in: Boolean(e.data.logged_in && e.data.member?.id),
      member: e.data.logged_in && e.data.member?.id ? { id: Number(e.data.member.id), name: String(e.data.member.name || '水友') } : null,
    };
    renderWallMemberTip();
  });
  renderWallMemberTip();
  if (nativeWall)
    wallForm.querySelector('p').textContent =
      '填好 ID 就能留言。来信会公开在这个预览站，暂不与牛牛宇宙同步。';
  // The original four front-page photos stay independent of the V14 stage picker.
  function setupEncore() {
    const root = $('#encore'),
      frame = $('#slideOpen'),
      dots = $('#slideDots'),
      play = $('#slidePlay');
    const slides = content.spotlights
      .map((src) => content.photos.find((p) => p.image_url === src))
      .filter(Boolean);
    if (!slides.length) {
      root.hidden = true;
      return;
    }
    let current = 0,
      timer = 0,
      paused = XW.reduced.matches,
      visible = false,
      start = null;
    const thumbs = [],
      images = [];
    for (const [index, photo] of slides.entries()) {
      const image = document.createElement('img');
      image.alt = photo.title;
      image.fetchPriority = 'low';
      image.src = safeUrl(photo.image_url);
      image.draggable = false;
      images.push(image);
      frame.append(image);
      const thumb = document.createElement('button');
      thumb.type = 'button';
      thumb.setAttribute('aria-label', '查看' + photo.title);
      const duplicate = image.cloneNode();
      duplicate.alt = '';
      thumb.append(duplicate);
      thumb.onclick = () => show(index);
      thumbs.push(thumb);
      dots.append(thumb);
    }
    function schedule() {
      clearTimeout(timer);
      if (
        visible &&
        !paused &&
        !document.hidden &&
        !document.querySelector('dialog[open], #concert:not([hidden])') &&
        !homePanel.hidden
      )
        timer = setTimeout(() => show(current + 1), 4600);
    }
    function show(index) {
      current = (index + slides.length) % slides.length;
      images.forEach((img, i) => {
        img.classList.toggle('show', i === current);
        img.setAttribute('aria-hidden', i !== current);
        thumbs[i].setAttribute('aria-pressed', i === current);
      });
      $('#slideTitle').textContent = slides[current].title;
      frame.setAttribute('aria-label', '放大查看' + slides[current].title);
      $('#slideNo').textContent = String(current + 1).padStart(2, '0');
      play.textContent = paused ? '▶' : 'Ⅱ';
      play.setAttribute('aria-label', paused ? '播放轮播' : '暂停轮播');
      schedule();
    }
    play.onclick = () => {
      paused = !paused;
      show(current);
    };
    $('#slidePrev').onclick = () => show(current - 1);
    $('#slideNext').onclick = () => show(current + 1);
    frame.onclick = () => openPhoto(slides, current);
    root.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      show(current + (event.key === 'ArrowRight' ? 1 : -1));
    });
    frame.addEventListener(
      'touchstart',
      (e) => {
        start = e.touches.length === 1 ? e.touches[0] : null;
        clearTimeout(timer);
      },
      { passive: true },
    );
    frame.addEventListener(
      'touchcancel',
      () => {
        start = null;
        schedule();
      },
      { passive: true },
    );
    frame.addEventListener(
      'touchend',
      (e) => {
        if (!start) {
          schedule();
          return;
        }
        const dx = e.changedTouches[0].clientX - start.clientX,
          dy = e.changedTouches[0].clientY - start.clientY;
        start = null;
        if (Math.abs(dx) > Math.max(42, Math.abs(dy))) {
          if (e.cancelable) e.preventDefault();
          show(current - Math.sign(dx));
        } else schedule();
      },
      { passive: false },
    );
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        (entries) => {
          visible = entries.some((e) => e.isIntersecting);
          schedule();
        },
        { threshold: 0.08 },
      ).observe(root);
    } else visible = true;
    XW.reduced.addEventListener('change', () => {
      paused = XW.reduced.matches;
      show(current);
    });
    for (const dialog of $$('dialog')) dialog.addEventListener('close', schedule);
    document.addEventListener('visibilitychange', schedule);
    document.addEventListener('xw:layout', schedule);
    new MutationObserver(schedule).observe($('#concert'), { attributes: true, attributeFilter: ['hidden'] });
    show(0);
  }
  function renderHighlights() {
    const clips = allClips();
    const dances = content.dances.map((d) => {
      const match = clips.find((c) => c.bvid === d.bvid);
      return { ...d, cover_url: safeUrl(match?.cover_url) ? match.cover_url : d.cover_url };
    });
    const rows = clips.filter(
      (c) => safeUrl(c.cover_url) && safeUrl(c.url) && !dances.some((d) => d.bvid === c.bvid),
    );
    if (clipOrder === 'popular')
      rows.sort((a, b) => (Number(b.play_count) || 0) - (Number(a.play_count) || 0));
    const top = rows.slice(0, 4),
      key = JSON.stringify([top, dances]);
    if (lastHome !== key) {
      lastHome = key;
      $('#homeClips').innerHTML = top.map(clipCard).join('') || '<a href="#/clips">打开快乐放映室 ↗</a>';
      $('#danceList').innerHTML = dances
        .map(
          (d, index) =>
            `<a target="_blank" rel="noopener noreferrer" href="${esc(safeUrl(d.url))}"><div class="danceCover"><img data-video-cover fetchpriority="low" src="${esc(safeUrl(d.cover_url))}" alt="" referrerpolicy="no-referrer"><small>${esc(d.duration)}</small></div><div><small>NO. 0${index + 1}　／　BILIBILI</small><h3>${esc(d.title)}</h3><span>UP　${esc(d.author_nick)}</span></div><i aria-hidden="true">↗</i></a>`,
        )
        .join('');
    }
  }
  let clipOrder = 'popular',
    homeOrder = 'newest';
  function sortControls(name, change) {
    const controls = $$('[data-' + name + ']');
    for (const b of controls)
      b.onclick = () => {
        for (const n of controls) n.setAttribute('aria-pressed', n === b);
        change(b.dataset[name]);
      };
  }
  sortControls('inbox', (order) => {
    homeOrder = order;
    homeLetters();
    XW.enter($('#notes'));
  });
  sortControls('reel', (order) => {
    clipOrder = order;
    renderHighlights();
    XW.enter($('#homeClips'));
  });
  const featureMode=new URLSearchParams(location.search).get('mode');
  if(!featureMode)setupEncore();

  function home() {
    if(featureMode)return;
    renderHighlights();
    const announcement = state.data?.star?.announcement;
    $('#noticeStar').textContent = announcement || '';
    $('#noticeStar').hidden = !announcement;
    paintWall();
  }
  let lastHome = '';
  function homeLetters() {
    const popular = homeOrder === 'popular';
    const mail = wallNotes()
      .slice()
      .sort(
        (l, r) =>
          (popular ? Number(r.likes) - Number(l.likes) : 0) || Number(r.created_at) - Number(l.created_at),
      )
      .slice(0, popular ? 3 : 2);
    $('#notes').classList.toggle('popular14', popular);
    const total = nativeWall ? wallTotal + originalNotes().length : originalNotes().length;
    $('#inboxLink').textContent = total ? '全部 ' + number(total) + ' 封来信 ↗' : '全部来信 ↗';
    $('#notes').innerHTML =
      (wallError ? '<p class="source-note" role="status">同步暂时中断，现有来信已保留。</p>' : '') +
      (mail.length ? notes(mail) : '<p class="source-note">软软在等第一封来信。</p>');
  }

  function archive() {
    const s = state.data?.star;
    return (
      title('NICE TO MEET YOU', '认识小唯', '从一场直播开始，慢慢熟悉彼此。') +
      `<div class="archive-intro"><p>${esc(profile.bio || s?.bio || '欢迎来到小唯的豆奶小屋。')}</p><div class="tags"><span>虎牙 · 31461014</span><span>${esc(profile.category || '全能')}</span><span>粉丝团 · ${esc(profile.fan_group || '豆奶')}</span><span>粉丝牌 · ${esc(profile.fan_badge || '唯唯豆奶')}</span></div><div class="hero-actions"><a class="button primary" href="https://www.huya.com/31461014" target="_blank" rel="noopener noreferrer">前往虎牙直播间</a><a class="button outline" href="/data#/room/31461014">查看实时数据档案</a></div></div>` +
      `<dl class="profile-grid">${[
        ['生日', profile.birthday],
        ['星座', profile.constellation],
        ['应援色', profile.support_colors],
        ['开播时间', profile.schedule],
        ['直播内容', profile.category],
        ['喜欢的动物', profile.animals],
        ['喜欢的食物', profile.food],
        ['喜欢的颜色', profile.favorite_colors],
        ['最爱的猫咪', profile.cats],
      ]
        .map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v || '待补充')}</dd></div>`)
        .join('')}</dl>` +
      title('THE INSIDE JOKES', '云朵小词典', '看不懂的直播间黑话，在这里找答案。') +
      '<label class="field"><span>搜索梗名与解释</span><input id="contentSearch" class="search" type="search" placeholder="搜一个你听过的梗…" value="' +
      esc(state.search) +
      '"></label><div id="results">' +
      dictionary() +
      '</div>'
    );
  }
  function dictionary() {
    const items = (state.data ? list('memes') : content.original_memes || []).filter((m) =>
      `${m.term || ''} ${m.meaning || ''}`.toLowerCase().includes(state.search.toLowerCase()),
    );
    return items.length
      ? `<div class="dictionary">${items.map((m) => `<details><summary>${esc(m.term)}</summary><p>${esc(m.meaning)}</p>${m.example ? `<p>弹幕例句：${esc(m.example)}</p>` : ''}</details>`).join('')}</div>`
      : state.search
        ? empty('还没找到这个梗', '换一个关键词，或到投稿中心补充。')
        : noContent('梗词典');
  }
  function clips() {
    return (
      title(
        'PRESS PLAY, FEEL HAPPY',
        '小唯的快乐放映室',
        '精选牛牛小唯相关内容，每一份快乐都有出处。',
        '<a href="#/submit?kind=clip">投稿切片</a>',
      ) +
      `<div class="media-nav" role="group" aria-label="放映室栏目">${[
        ['clips', '精选切片'],
        ['replays', '直播回放'],
        ['danmaku', '弹幕回声'],
      ]
        .map(
          ([key, label]) =>
            `<button data-media="${key}" aria-pressed="${state.media === key}">${label}</button>`,
        )
        .join(
          '',
        )}<a href="${esc(safeUrl(content.source_search))}" target="_blank" rel="noopener noreferrer">去 B站找更多</a></div>` +
      (state.media === 'clips'
        ? filters([
            ['all', '全部'],
            ['bilibili', 'B站切片'],
            ['huya', '虎牙'],
            ['douyin', '抖音'],
            ['local', '站内视频'],
          ])
        : '') +
      `<label class="field"><span>搜索${state.media === 'clips' ? '切片' : state.media === 'replays' ? '回放' : '弹幕'}</span><input id="contentSearch" class="search" type="search" placeholder="搜索标题、日期、UP主或弹幕内容" value="${esc(state.search)}"></label><div id="results">${mediaResults()}</div>`
    );
  }
  function mediaResults() {
    return state.media === 'replays'
      ? replayResults()
      : state.media === 'danmaku'
        ? danmakuResults()
        : clipResults();
  }
  function clipResults() {
    const items = allClips().filter(
      (c) =>
        (state.filter === 'all' || c.platform === state.filter) &&
        `${c.title || ''} ${c.author_nick || ''}`.toLowerCase().includes(state.search.toLowerCase()),
    );
    return items.length
      ? `<div class="clips-grid">${items.map(clipCard).join('')}</div>`
      : state.search || state.filter !== 'all'
        ? empty('没有符合条件的切片', '试试其他分类或关键词。')
        : noContent('快乐放映室');
  }
  function replayResults() {
    const items = content.replays.filter((r) =>
      `${r.title} ${r.date} ${r.author_nick}`.includes(state.search),
    );
    return (
      '<p class="source-note">普通版与弹幕版均前往 UP 主原视频观看。以下为 2026-12-19 核对的回放合集。</p>' +
      (items.length
        ? `<div class="replay-grid">${items.map((r) => `<article class="replay-card"><div class="replay-image"><img data-video-cover referrerpolicy="no-referrer" src="${esc(safeUrl(r.cover_url, FALLBACK))}" alt="${esc(r.source_title)}" loading="lazy" decoding="async"><span>${esc(r.date)}</span></div><div class="replay-body"><h3>${esc(r.title)}</h3><p class="meta">${esc(r.duration)} · ${esc(r.parts)} 个分P · <a href="${esc(safeUrl(r.author_url))}" target="_blank" rel="noopener noreferrer">${esc(r.author_nick)}</a></p><div class="replay-actions"><a class="button outline" href="${esc(safeUrl(r.normal_url))}" target="_blank" rel="noopener noreferrer">普通回放</a><a class="button primary" href="${esc(safeUrl(r.danmaku_url))}" target="_blank" rel="noopener noreferrer">看弹幕版</a></div></div></article>`).join('')}</div>`
        : empty('没有找到这场回放', '试试搜索日期或其他关键词。'))
    );
  }
  function stamp(seconds) {
    const s = Math.floor(seconds);
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }
  function danmakuResults() {
    const items = content.danmaku.filter((d) => (d.text + ' ' + d.source_title).includes(state.search));
    return (
      '<div class="danmaku-intro"><span class="eyebrow">ECHOES FROM BILIBILI</span><h3>那些一起笑过的瞬间。</h3><p>摘自 B站视频的历史弹幕，非虎牙实时弹幕。点击出处可回到原视频对应分P与时间点。</p><small>摘录核对：2026-12-19 · 保留弹幕原文</small></div>' +
      (items.length
        ? `<div class="danmaku-grid">${items.map((d) => `<blockquote class="danmaku-card"><p>${esc(d.text)}</p><a href="${esc(safeUrl(d.url))}" target="_blank" rel="noopener noreferrer"><span>P${esc(d.page)} · ${stamp(d.seconds)}</span><cite>${esc(d.source_title)}</cite></a></blockquote>`).join('')}</div>`
        : empty('没有找到这条弹幕', '换一个关键词试试看。'))
    );
  }
  function gallery() {
    const images = allImages().filter(
      (g) =>
        state.filter === 'all' ||
        (['live', 'cats'].includes(state.filter)
          ? g.collection === state.filter
          : state.filter === 'mobile'
            ? g.kind === 'wallpaper' && g.aspect === 'mobile'
            : state.filter === 'desktop'
              ? g.kind === 'wallpaper' && g.aspect !== 'mobile'
              : g.kind === state.filter),
    );
    return (
      title(
        'COLLECT THE BEAUTIFUL',
        '小唯写真集',
        '把喜欢的画面，收藏成日常。',
        '<a href="#/submit?kind=gallery">投递作品</a>',
      ) +
      filters([
        ['all', '全部'],
        ['live', '直播瞬间'],
        ['cats', '软软相册'],
        ['desktop', '横屏壁纸'],
        ['mobile', '竖屏写真'],
        ['fanart', '粉丝二创'],
        ['sticker', '表情包'],
      ]) +
      (images.length
        ? galleryCards(images)
        : state.filter !== 'all'
          ? empty('这个展厅还在等待作品', '可以切换分类，或投递你的收藏。')
          : noContent('小唯写真集'))
    );
  }
  // Only use public cosmetic IDs projected by the existing wall API.
  function noteAuthor(n) {
    const items = Number(n.member_verified) === 1 && Array.isArray(n.cosmetics) ? n.cosmetics : [];
    const frame = items.find(x => x?.category === 'frame' && /^frame-(golden-orbit|nebula|supernova|egg|bull|dual|egg-crown|bull-crown)$/.test(x.item_id));
    const nick = items.find(x => x?.category === 'nickname' && /^nick-(egg|bull|rose|dual|gold|aurora)$/.test(x.item_id));
    const name = n.nick || '一位水友';
    return (frame ? '<span class="xw-note-avatar xw-'+frame.item_id+'">'+esc(Array.from(name)[0]||'牛')+'</span>' : '') + '<span class="xw-note-name'+(nick?' xw-'+nick.item_id:'')+'">'+esc(name)+'</span>';
  }
  function notes(items) {
    return `<div class="notes-grid">${items.map((n) => `<article class="note" data-note-id="${esc(n.id)}">${n.pinned ? '<small>馆藏置顶</small>' : ''}${n.origin === 'niuniu' ? '<small class="note-source">原站留言</small>' : ''}<p>${esc(n.content)}</p><div class="note-footer"><span>来自 ${noteAuthor(n)}</span>${n.origin === 'niuniu' ? `<a class="original-likes" href="https://nncm.top/star/xiaowei#/wall" target="_blank" rel="noopener noreferrer" title="去牛牛宇宙点赞" aria-label="原站 ${number(n.likes ?? 0)} 个赞，去牛牛宇宙点赞">♡ ${number(n.likes ?? 0)}</a>` : `<button data-like="${esc(n.id)}" aria-pressed="${!!n.liked}" aria-label="${nativeWall && n.liked ? '取消点赞' : '为这封来信点赞'}">${n.liked ? '♥' : '♡'} ${number(n.likes ?? 0)}</button>`}</div>${Number.isFinite(new Date(n.created_at).getTime()) && n.created_at ? `<time class="note-time" datetime="${new Date(n.created_at).toISOString()}">${new Date(n.created_at).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })}${n.updated_at > n.created_at ? ' · 已编辑' : ''}</time>` : ''}${nativeWall && n.mine ? `<div class="note-tools"><span>我的来信</span><button data-edit-note="${esc(n.id)}">修改</button><button data-delete-note="${esc(n.id)}">删除</button></div>` : ''}</article>`).join('')}</div>`;
  }
  function wallPageWindow(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const list = [1];
    const start = Math.max(2, current - 1),
      end = Math.min(total - 1, current + 1);
    if (start > 2) list.push('…');
    for (let i = start; i <= end; i++) list.push(i);
    if (end < total - 1) list.push('…');
    list.push(total);
    return list;
  }
  function wallPager(current, total) {
    if (total <= 1) return '';
    const buttons = wallPageWindow(current, total)
      .map((tok) =>
        tok === '…'
          ? '<span class="wall-page-gap" aria-hidden="true">…</span>'
          : `<button type="button" class="wall-page-num" data-wall-page="${tok}"${tok === current ? ' aria-current="page"' : ''}>${tok}</button>`,
      )
      .join('');
    return `<nav class="wall-pager" aria-label="应援墙分页"><span class="wall-page-stat">第 ${current} / ${total} 页</span><div class="wall-page-controls"><button type="button" class="wall-page-step" data-wall-page="${current - 1}"${current <= 1 ? ' disabled' : ''} aria-label="上一页">‹ 上一页</button><div class="wall-page-nums">${buttons}</div><button type="button" class="wall-page-step" data-wall-page="${current + 1}"${current >= total ? ' disabled' : ''} aria-label="下一页">下一页 ›</button></div></nav>`;
  }
  function wallViewState() {
    const items = [...wallNotes()].sort(
      (a, b) =>
        Number(b.pinned || 0) - Number(a.pinned || 0) ||
        (wallSort === 'popular'
          ? Number(b.likes) - Number(a.likes) || Number(b.created_at) - Number(a.created_at)
          : Number(b.created_at) - Number(a.created_at)),
    );
    const totalCount = nativeWall ? wallTotal + originalNotes().length : items.length;
    const totalPages = Math.max(1, Math.ceil(items.length / WALL_PAGE_SIZE));
    wallPage = Math.max(1, Math.min(wallPage, totalPages));
    const startIdx = (wallPage - 1) * WALL_PAGE_SIZE;
    const pageItems = items.slice(startIdx, startIdx + WALL_PAGE_SIZE);
    return { items, totalCount, totalPages, startIdx, pageItems };
  }
  function wallToolbarHtml(ws) {
    const rangeText = ws.items.length ? `<small>第 ${ws.startIdx + 1}–${ws.startIdx + ws.pageItems.length} 封</small>` : '';
    const expandBtn =
      ws.items.length > 2
        ? `<button type="button" class="wall-expand-btn" data-wall-expand aria-pressed="${wallExpanded}">${wallExpanded ? '收起固定 ▴' : '展开全部 ▾'}</button>`
        : '';
    return `<div class="wall-toolbar"><span class="wall-summary"><strong>${ws.totalCount} 封来信</strong>${rangeText}</span><div role="group" aria-label="来信控制"><button type="button" data-sort="newest" aria-pressed="${wallSort === 'newest'}">最新</button><button type="button" data-sort="popular" aria-pressed="${wallSort === 'popular'}">最暖</button>${expandBtn}<button type="button" data-refresh-wall>刷新</button></div></div>`;
  }
  function wallBodyHtml(ws) {
    return (
      (wallError ? '<p class="source-note" role="status">留言暂时无法刷新，已保留现有内容。</p>' : '') +
      (ws.pageItems.length
        ? `<div class="wall-stage${wallExpanded ? ' is-expanded' : ''}" id="wallStage" tabindex="0" aria-label="应援来信列表">${notes(ws.pageItems)}</div>${wallPager(wallPage, ws.totalPages)}`
        : empty(
            nativeWall && !wallLoaded ? '正在接收喵喵来信' : '下一封来信，会是你的吗？',
            nativeWall && !wallLoaded ? '稍等一下，正在打开信箱。' : '填写展示 ID，写下你的第一句应援吧。',
          ))
    );
  }
  function wall() {
    const ws = wallViewState();
    return (
      `<div class="wall-head-row">${title('LETTERS TO XIAOWEI', '豆奶应援墙', '把想说的话放进信封，让温柔有迹可循。', '')}<div id="wallToolbar">${wallToolbarHtml(ws)}</div></div>` +
      `<div class="wall-layout${wallExpanded ? ' is-expanded' : ''}" id="wallLayout"><div id="wallMount"></div><div id="wallResults">${wallBodyHtml(ws)}</div></div>`
    );
  }
  function submit() {
    if (nativeWall)
      return (
        '<div class="submit-wrap">' +
        title(
          'MADE WITH YOU',
          '一起布置豆奶小屋',
          '来信可以直接在本站发布。切片、图片与新梗由牛牛宇宙原站接收投稿。',
        ) +
        '<div class="form-panel"><h3>分享你的快乐收藏</h3><p>本站已开放留言、点赞，以及自己来信的修改和删除。素材投稿请前往牛牛宇宙小唯专区，发布后会按本站内容规则展示。</p><div class="hero-actions"><a class="button primary" href="https://nncm.top/star/xiaowei#/submit" target="_blank" rel="noopener noreferrer">去原站投稿素材</a><a class="button outline" href="#/wall">在这里写来信</a></div></div></div>'
      );
    const kind = state.kind;
    let fields = '';
    if (kind === 'clip')
      fields =
        '<label class="field"><span>切片标题 *</span><input name="title" required maxlength="80" placeholder="给这个瞬间起个名字"></label><label class="field"><span>视频链接 *</span><input name="url" type="url" required placeholder="B站、虎牙或抖音视频链接"></label><label class="field"><span>自定义封面（可选，最大 8 MB）</span><input type="file" name="file" accept="image/png,image/jpeg,image/webp,image/gif"></label>';
    else if (kind === 'meme')
      fields =
        '<label class="field"><span>梗名 *</span><input name="term" required maxlength="40"></label><label class="field"><span>分类</span><input name="category" maxlength="20" value="弹幕黑话"></label><label class="field"><span>解释与出处 *</span><textarea name="meaning" required maxlength="260"></textarea></label><label class="field"><span>弹幕例句（可选）</span><input name="example" maxlength="160"></label>';
    else
      fields = `<label class="field"><span>作品类别</span><select name="kind"><option value="wallpaper">写真 / 壁纸</option><option value="fanart">粉丝二创</option><option value="sticker" ${kind === 'sticker' ? 'selected' : ''}>表情包</option></select></label><label class="field"><span>作品标题 *</span><input name="title" required maxlength="60"></label><label class="field"><span>上传图片 *（最大 8 MB）</span><input type="file" name="file" required accept="image/png,image/jpeg,image/webp,image/gif"></label>`;
    return `<div class="submit-wrap">${title('MADE WITH YOU', '让豆奶小屋，多一点你。', '分享快乐瞬间、写真作品或直播间的新梗。')}<div class="filters" role="group" aria-label="投稿类别">${[
      ['clip', '名场面'],
      ['gallery', '写真 / 二创'],
      ['sticker', '表情包'],
      ['meme', '直播间新梗'],
    ]
      .map(([k, t]) => `<button data-kind="${k}" aria-pressed="${kind === k}">${t}</button>`)
      .join(
        '',
      )}</div><form id="submitForm" class="form-panel"><p>投稿将公开展示。请确认拥有分享素材的权限，图片支持 JPG、PNG、WebP、GIF。</p>${fields}<label class="field"><span>你的署名（可选）</span><input name="author_nick" maxlength="24" placeholder="一位云朵收藏家"></label><button class="button primary" type="submit">发布到豆奶小屋</button><p class="form-feedback" role="status"></p></form></div>`;
  }
  const renderers = { home, archive, clips, gallery, wall, submit };
  function draftKey(form) {
    return form.id + (form.id === 'submitForm' ? ':' + (form.dataset.kind || state.kind) : '');
  }
  function saveDraft(form) {
    const payload = {};
    for (const [key, value] of new FormData(form)) if (typeof value === 'string') payload[key] = value;
    writeLocal('draft:' + draftKey(form), payload);
  }
  function restoreDraft(form) {
    const values = readLocal('draft:' + draftKey(form), {});
    for (const [key, value] of Object.entries(values)) {
      const el = form.elements.namedItem(key);
      if (el && el.type !== 'file' && typeof value === 'string') el.value = value;
    }
  }

  function render() {
    const isHome = state.route === 'home';
    document.body.classList.toggle('inside', !isHome);
    homePanel.hidden = !isHome;
    inner.hidden = isHome;
    for (const link of $$('[data-route]')) {
      if (link.dataset.route === state.route) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    if (isHome) {
      if (view.contains(compose)) $('#homeCompose').append(compose);
      view.replaceChildren();
      home();
    } else {
      $('#notes').replaceChildren();
      if (compose.isConnected && view.contains(compose)) $('#homeCompose').append(compose);
      view.innerHTML = renderers[state.route]();
      if (state.route === 'submit') {
        const form = $('#submitForm', view);
        if (form) {
          form.dataset.kind = state.kind;
          restoreDraft(form);
        }
      }
    }
    const mount = state.route === 'wall' ? $('#wallMount') : $('#homeCompose');
    if (compose.parentElement !== mount) mount.append(compose);
    updateCount();
    document.dispatchEvent(new Event('xw:layout'));
  }
  function updateCount() {
    const form = wallForm;
    $('#wallCount', form).textContent = form.elements.content.value.length + ' / 240';
  }
  function paintWall(opts = {}) {
    if (state.route === 'wall' && $('#wallResults')) {
      const prevStage = $('#wallStage');
      const prevScroll = prevStage ? prevStage.scrollTop : 0;
      const ws = wallViewState();
      if ($('#wallToolbar')) $('#wallToolbar').innerHTML = wallToolbarHtml(ws);
      $('#wallResults').innerHTML = wallBodyHtml(ws);
      $('#wallLayout')?.classList.toggle('is-expanded', wallExpanded);
      const nextStage = $('#wallStage');
      if (nextStage) nextStage.scrollTop = opts.resetScroll ? 0 : prevScroll;
      if (opts.scrollIntoView) {
        $('#wallResults').scrollIntoView({ behavior: XW.reduced.matches ? 'instant' : 'smooth', block: 'start' });
      }
    }
    if (state.route === 'home') homeLetters();
    document.dispatchEvent(new Event('xw:layout'));
  }
  let pendingWall = false;

  async function loadWall() {
    if (!nativeWall) return;
    if (wallBusy) {
      pendingWall = true;
      return;
    }
    wallBusy = true;
    try {
      const r = await fetch('/api/guestbook', {
        headers: { 'X-Visitor-Token': visitorToken },
        cache: 'no-store',
        signal: XW.signal(),
      });
      if (!r.ok) throw Error();
      const data = await r.json();
      if (!Array.isArray(data.notes)) throw Error();
      wallData = data.notes;
      wallTotal = data.total;
      wallError = false;
      wallLoaded = true;
    } catch {
      wallError = true;
    } finally {
      wallBusy = false;
      paintWall();
      if (pendingWall) {
        pendingWall = false;
        loadWall();
      }
    }
  }

  const titles = {
    home: '小唯 · GEMINI 0609',
    wall: '豆奶应援墙',
    archive: '小唯档案',
    clips: '切片与回放',
    gallery: '直播写真',
    submit: '粉丝投稿',
  };
  let navigation = 0;
  function route(first = false) {
    const hash = location.hash || '#/home';
    const [name, query = ''] = hash.replace(/^#\/?/, '').split('?');
    const raw = name.toLowerCase();
    const alias = raw === 'memes' ? 'archive' : raw === 'stickers' ? 'clips' : raw;
    const anchor = /^#(main|stage|ticket|book|wall|ruan|collector|club|encore)$/.test(hash)
      ? document.getElementById(raw)
      : null;
    const next = !anchor && Object.hasOwn(renderers, alias) ? alias : 'home';
    const prev = state.route;
    if (!first) {
      for (const d of $$('dialog[open]')) d.close();
      document.dispatchEvent(new Event('xw:navigate'));
    }
    state.route = next;
    state.search = '';
    state.filter = 'all';
    if (prev !== next) state.media = 'clips';
    const kind = new URLSearchParams(query).get('kind');
    if (['clip', 'gallery', 'sticker', 'meme'].includes(kind)) state.kind = kind;
    document.title = titles[next] + ' | 唯唯豆奶应援站';
    const tick = ++navigation;
    const swap = () => {
      if (tick !== navigation) return;
      if (first || next !== 'home' || prev !== next) render();
      if (!first) main.focus({ preventScroll: true });
      const smooth = prev === next && !first && !XW.reduced.matches;
      const start = anchor ? anchor.getBoundingClientRect().top + scrollY : 0;
      window.scrollTo({ top: start, behavior: smooth ? 'smooth' : 'instant' });
      if (!first && prev !== next) XW.enter(next === 'home' ? $('.hero') : inner);
    };
    if (!first && prev !== next && !XW.reduced.matches && document.startViewTransition && !document.hidden) {
      const cross = document.startViewTransition(swap);
      cross.ready.catch(() => {});
    } else swap();
    if (!first && (next === 'wall' || (anchor && raw === 'wall'))) loadWall();
  }

  function updateStatus() {
    const live = state.data?.star?.live;
    const on = live?.live_status === 'ON',
      off = live?.live_status === 'OFF';
    $('#liveStatus').textContent = state.error
      ? state.data
        ? '数据暂未更新'
        : '暂时无法连接'
      : !state.data
        ? '正在连接'
        : on
          ? '小唯正在直播'
          : off
            ? '小唯正在休息'
            : '直播状态待确认';
    $('#liveDot').classList.toggle('on', !state.error && on);
    $('#liveDuration').textContent = duration(live?.live_seconds);
    $('#liveChats').textContent = number(live?.chats);
    $('#liveFans').textContent = number(live?.fans);
    $('#updatedAt').textContent = state.time
      ? `最近读取 ${state.time.toLocaleTimeString('zh-CN', { hour12: false })}${state.error ? ' · 数据可能已过期' : ' · 每 60 秒刷新'}`
      : state.error
        ? '未取得平台数据'
        : '正在读取牛牛宇宙数据';
    const m = $('#connectionMessage');
    m.hidden = !state.error;
    m.textContent = state.data
      ? '暂时无法获取最新数据，以下保留上次读取的内容。请稍后刷新。'
      : '暂时无法连接牛牛宇宙数据服务。写真、精选切片和历史回放仍可浏览。实时数字与站内最新内容将在连接恢复后展示。';
    $('#refreshData').disabled = state.loading;
    $('#refreshData').textContent = state.loading ? '正在连接…' : '刷新数据';
  }
  let refreshAfterLoad = false;
  async function load(manual = false) {
    if (state.loading) return;
    state.loading = true;
    updateStatus();
    if (XW.offline) {
      state.loading = false;
      state.error = true;
      updateStatus();
      return;
    }
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), 16000);
    try {
      const response = await fetch(API, {
        cache: 'no-store',
        signal: controller.signal,
        credentials: 'same-origin',
      });
      if (!response.ok) throw new Error('数据服务暂不可用');
      const data = await response.json();
      if (!data || typeof data.star !== 'object' || !data.star || (data.star.slug && data.star.slug !== SLUG))
        throw new Error('主播资料格式异常');
      const first = !state.data;
      state.data = data;
      state.time = new Date(data._source?.fetched_at || Date.now());
      state.error = data._source?.stale === true;
      // Images and video covers load lazily as sections scroll into view.
      if (state.route === 'home') home();
      else if (state.route === 'wall') paintWall();
      else if (state.route === 'archive' && !$('#contentSearch')?.matches(':focus')) {
        if (first) render();
        else if (!$('#results details[open]')) $('#results').innerHTML = dictionary();
      } else if (state.route === 'gallery' && !$('#lightbox').open) render();
      else if (
        state.route === 'clips' &&
        state.media === 'clips' &&
        !$('#contentSearch')?.matches(':focus') &&
        $('#results')
      )
        $('#results').innerHTML = mediaResults();

      if (manual) toast(state.error ? '上游暂未响应，显示最近成功读取的数据' : '已更新牛牛宇宙数据');
    } catch {
      state.error = true;
      if (manual) toast('连接失败，请稍后重试');
    } finally {
      clearTimeout(timer);
      state.loading = false;
      updateStatus();
      if (!state.data && state.route === 'archive' && $('#results')) $('#results').innerHTML = dictionary();
      if (refreshAfterLoad) {
        refreshAfterLoad = false;
        load();
      }
    }
  }
  function openPhoto(items, index = 0) {
    if (!items.length) return;
    state.photos = items;
    state.photoIndex = (index + items.length) % items.length;
    const g = items[state.photoIndex],
      src = safeUrl(g.image_url);
    if (!src) return;
    const preview = safeUrl(g.preview_url) || safeUrl(g.thumb_url);
    const imgEl = $('#lightboxImage');
    $('#lightboxTitle').textContent = g.title || '小唯写真集';
    XW.enter(imgEl);
    if (window.XiaoweiPhotoQuality) {
      window.XiaoweiPhotoQuality.detail(imgEl, src, $('#lightbox').open ? 85 : 0, preview || undefined);
    } else {
      imgEl.src = src;
    }
    imgEl.alt = g.title || '小唯写真集图片';
    $('#imageDownload').href = src;
    $('#imageCount').textContent = `${state.photoIndex + 1} / ${items.length}`;
    $('#prevImage').disabled = $('#nextImage').disabled = items.length < 2;
    if (!$('#lightbox').open) $('#lightbox').showModal();
  }
  $('#lightbox').addEventListener('close', () => window.XiaoweiPhotoQuality?.cancel($('#lightboxImage')));
  async function post(url, payload, method = 'POST') {
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), 20000);
    try {
      const r = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(url.startsWith('/api/guestbook') ? { 'X-Visitor-Token': visitorToken } : {}),
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
        credentials: 'same-origin',
      });
      let data;
      try {
        data = await r.json();
      } catch {
        throw new Error('服务未返回有效结果，请检查是否已发布后再重试。');
      }
      if (!r.ok || data.ok !== true) throw new Error(data.error || '提交未成功，请稍后再试。');
      return data;
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('请求超时，发布结果暂未确认。请检查内容列表后再重试。');
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }
  function readFile(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(new Error('图片读取失败'));
      r.readAsDataURL(file);
    });
  }
  main.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    if (!['wallForm', 'submitForm'].includes(form.id) || form.dataset.busy === 'true') return;
    const button = $('button[type=submit]', form),
      feedback = $('.form-feedback', form);
    let payload = { star_slug: SLUG },
      endpoint;
    saveDraft(form);
    form.dataset.busy = 'true';
    button.disabled = true;
    feedback.textContent = '正在提交…';
    try {
      const fd = new FormData(form);
      for (const [k, v] of fd) if (typeof v === 'string') payload[k] = v.trim();
      if (form.id === 'wallForm') {
        if (!payload.nick || payload.content.length < 2) throw new Error('请填写展示 ID，并写至少 2 个字。');
        endpoint = 'wall';
        writeLocal('display-id', payload.nick);
        const pending = readLocal('wall-pending', {});
        payload.request_id =
          pending.nick === payload.nick && pending.content === payload.content ? pending.id : XW.uuid();
        writeLocal('wall-pending', { nick: payload.nick, content: payload.content, id: payload.request_id });
      } else {
        endpoint = state.kind === 'sticker' ? 'gallery' : state.kind;
        if (endpoint === 'clip') {
          const url = safeUrl(payload.url);
          if (!url) throw new Error('请输入有效的视频链接。');
          const host = new URL(url).hostname;
          if (
            !['bilibili.com', 'b23.tv', 'huya.com', 'douyin.com'].some(
              (h) => host === h || host.endsWith('.' + h),
            )
          )
            throw new Error('请使用 B站、虎牙或抖音链接。');
          payload.url = url;
        }
        const file = fd.get('file');
        if (file?.size) {
          if (file.size > 8 * 1024 * 1024) throw new Error('图片不能超过 8 MB。');
          if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type))
            throw new Error('请选择 JPG、PNG、WebP 或 GIF 图片。');
          payload[endpoint === 'clip' ? 'cover_data' : 'image_data'] = await readFile(file);
        }
      }
      const data = await post(
        nativeWall && endpoint === 'wall' ? '/api/guestbook' : '/api/cosmos/submit/' + endpoint,
        payload,
      );
      form.reset();
      writeLocal('draft:' + draftKey(form), {});
      if (endpoint === 'wall') {
        form.elements.nick.value = readLocal('display-id', '');
        writeLocal('wall-pending', {});
        updateCount();
      }
      feedback.textContent = data.message || '已发布，感谢你为豆奶小屋留下美好。';
      if (endpoint === 'wall') {
        homeOrder = 'newest';
        wallSort = 'newest';
        wallPage = 1;
        for (const b of document.querySelectorAll('[data-inbox]'))
          b.setAttribute('aria-pressed', b.dataset.inbox === 'newest');
      }
      toast(data.message || '发布成功');
      if (nativeWall && endpoint === 'wall') await loadWall();
      else {
        if (state.loading) refreshAfterLoad = true;
        else await load();
      }
    } catch (e) {
      feedback.textContent = e.message || '连接失败，草稿已保留。';
    } finally {
      delete form.dataset.busy;
      button.disabled = false;
    }
  });
  main.addEventListener('input', (e) => {
    if (e.target.id === 'contentSearch') {
      state.search = e.target.value;
      $('#results').innerHTML = state.route === 'archive' ? dictionary() : mediaResults();
    }
    const form = e.target.closest('form');
    if (form) {
      saveDraft(form);
      updateCount();
    }
  });
  main.addEventListener('change', (e) => {
    const form = e.target.closest('form');
    if (form) saveDraft(form);
  });
  main.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-open-cheer')) {
      $('#cheer').click();
      return;
    }
    if (b.hasAttribute('data-retry')) {
      load(true);
      return;
    }
    if (b.hasAttribute('data-refresh-wall')) {
      if (nativeWall) loadWall();
      load(true);
      return;
    }
    if (b.dataset.sort) {
      wallSort = b.dataset.sort === 'popular' ? 'popular' : 'newest';
      wallPage = 1;
      paintWall({ resetScroll: true });
      return;
    }
    if (b.hasAttribute('data-wall-expand')) {
      wallExpanded = !wallExpanded;
      paintWall();
      return;
    }
    if (b.dataset.wallPage) {
      const nextPage = Number(b.dataset.wallPage);
      if (Number.isInteger(nextPage) && nextPage >= 1 && nextPage !== wallPage) {
        wallPage = nextPage;
        paintWall({ resetScroll: true, scrollIntoView: wallExpanded });
      }
      return;
    }
    if (b.dataset.emoji) {
      const input = $('#wallForm textarea');
      const start = input.selectionStart,
        end = input.selectionEnd;
      const value = input.value.slice(0, start) + b.dataset.emoji + input.value.slice(end);
      if (value.length > 240) {
        toast('来信最多 240 字');
        return;
      }
      input.value = value;
      input.focus();
      input.setSelectionRange(start + b.dataset.emoji.length, start + b.dataset.emoji.length);
      saveDraft($('#wallForm'));
      updateCount();
      return;
    }
    if (b.dataset.editNote) {
      const note = wallData.find((n) => n.id === b.dataset.editNote && n.mine);
      if (!note) return;
      const form = $('#editNoteForm');
      form.elements.id.value = note.id;
      form.elements.content.value = note.content;
      $('.form-feedback', form).textContent = '';
      $('#editNoteDialog').showModal();
      return;
    }
    if (b.dataset.deleteNote) {
      const note = wallData.find((n) => n.id === b.dataset.deleteNote && n.mine);
      if (!note) return;
      $('#confirmDeleteNote').dataset.id = note.id;
      $('.form-feedback', $('#deleteNoteDialog')).textContent = '';
      $('#deleteNoteDialog').showModal();
      return;
    }
    if (b.dataset.media && ['clips', 'replays', 'danmaku'].includes(b.dataset.media)) {
      state.media = b.dataset.media;
      state.search = '';
      state.filter = 'all';
      render();
      return;
    }
    if (b.dataset.filter) {
      state.filter = b.dataset.filter;
      render();
      return;
    }
    if (b.dataset.kind) {
      const form = $('form', view);
      if (form) {
        if (form.dataset.busy === 'true') return;
        saveDraft(form);
      }
      state.kind = b.dataset.kind;
      render();
      return;
    }
    if (b.hasAttribute('data-photo')) {
      openPhoto(state.galleryPhotos || [], Number(b.dataset.photo));
      return;
    }
    if (b.hasAttribute('data-like')) {
      const id = b.dataset.like;
      if (!(nativeWall ? /^[a-f0-9-]{36}$/i : /^\d+$/).test(id)) return;
      const note = wallNotes().find((n) => String(n.id) === id);
      b.disabled = true;
      try {
        const d = await post(
          nativeWall
            ? '/api/guestbook/' + id + '/like'
            : '/api/cosmos/wall/' + encodeURIComponent(id) + '/like',
          nativeWall ? { liked: !note?.liked } : {},
        );
        if (note) {
          note.likes = d.likes;
          note.liked = nativeWall ? d.liked : true;
        }
        b.textContent = (note?.liked ? '♥' : '♡') + ' ' + number(d.likes);
        b.setAttribute('aria-pressed', !!note?.liked);
        b.setAttribute('aria-label', nativeWall && note?.liked ? '取消点赞' : '为这封来信点赞');
        XW.animate(b, [{ transform: 'scale(1.3)' }, { transform: 'scale(1)' }]);
      } catch (err) {
        toast(err.message || '点赞未成功');
      } finally {
        b.disabled = false;
      }
    }
  });
  document.addEventListener(
    'error',
    (e) => {
      const img = e.target;
      if (img?.tagName === 'IMG' && img.hasAttribute('data-video-cover')) {
        img.hidden = true;
        img.parentElement.classList.add('cover-unavailable');
        const msg = document.createElement('span');
        msg.className = 'cover-missing';
        msg.textContent = '封面暂未加载 · 打开原视频';
        img.after(msg);
        return;
      }
      if (
        img?.tagName === 'IMG' &&
        img.closest('#view') &&
        img.id !== 'lightboxImage' &&
        !img.dataset.fallback
      ) {
        img.dataset.fallback = 'true';
        img.src = FALLBACK;
      }
    },
    true,
  );
  const wishes = [
    '小喵拍拍你，今天已经很努力啦。',
    '把开心存一点，留给平凡的明天。',
    '今天也值得一杯热豆奶，和一句辛苦啦。',
    '慢慢来，属于你的花会按时开。',
    '今日份的小开心：一口豆奶，还有一只撒娇的小猫。',
    '愿你忙有所得，闲有所乐。',
  ];
  let wishIndex =
    Number(
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', day: 'numeric' }).format(new Date()),
    ) % wishes.length;
  function wish() {
    $('#wishText').textContent = wishes[wishIndex];
    if (!$('#wishDialog').open) $('#wishDialog').showModal();
  }
  $('#petWish').onclick = wish;
  $('#anotherWish').onclick = () => {
    wishIndex = (wishIndex + 1) % wishes.length;
    wish();
  };
  $$('[data-close]').forEach((b) => (b.onclick = () => b.closest('dialog').close()));
  $('#editNoteForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target,
      button = $('button[type=submit]', form);
    button.disabled = true;
    try {
      await post(
        '/api/guestbook/' + form.elements.id.value,
        { content: form.elements.content.value },
        'PATCH',
      );
      $('#editNoteDialog').close();
      toast('来信已更新');
      await loadWall();
    } catch (err) {
      $('.form-feedback', form).textContent = err.message;
    } finally {
      button.disabled = false;
    }
  });
  $('#confirmDeleteNote').onclick = async () => {
    const button = $('#confirmDeleteNote');
    button.disabled = true;
    try {
      await post('/api/guestbook/' + button.dataset.id, {}, 'DELETE');
      $('#deleteNoteDialog').close();
      toast('来信已删除');
      await loadWall();
    } catch (err) {
      $('.form-feedback', $('#deleteNoteDialog')).textContent = err.message;
    } finally {
      button.disabled = false;
    }
  };
  $('#prevImage').onclick = () => openPhoto(state.photos, state.photoIndex - 1);
  $('#nextImage').onclick = () => openPhoto(state.photos, state.photoIndex + 1);
  $('#lightbox').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') {
      $('#prevImage').click();
      e.preventDefault();
    }
    if (e.key === 'ArrowRight') {
      $('#nextImage').click();
      e.preventDefault();
    }
  });
  $('#refreshData').onclick = () => load(true);
  for (const d of $$('dialog')) {
    let outside = false;
    const off = (e) => {
      const r = d.getBoundingClientRect();
      return (
        e.target === d &&
        (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      );
    };
    d.addEventListener('pointerdown', (e) => (outside = off(e)));
    d.addEventListener('click', (e) => {
      if (outside && off(e)) d.close();
      outside = false;
    });
  }
  restoreDraft(wallForm);
  addEventListener('hashchange', () => route());
  document.addEventListener('click', (e) => {
    const el = e.target.closest?.('a[href^="#"]');
    if (!e.defaultPrevented && el && el.hash === location.hash) {
      e.preventDefault();
      route();
    }
  });
  route(true);
  // Parent refreshes live status. Only the letter wall needs the guestbook feed.
  if(['cards','club','cheer'].includes(featureMode))return;
  load();
  loadWall();
  setInterval(() => {
    if (!document.hidden) load();
  }, 60000);
  setInterval(() => {
    if (!document.hidden && ['wall', 'home'].includes(state.route)) loadWall();
  }, 30000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      if (!state.time || Date.now() - state.time.getTime() > 60000) load();
      loadWall();
    }
  });
})();

