// 名场面、写真集、投稿三页。筛选、复制、保存和表单提交仍走公共模块，认的是 data-sm-* 和表单 id。
window.BangbangWorks = (() => {
  const {esc, safeLink, arrow, heading, swap, masonry, monthDay} = BangbangPages;
  const {photos, scenes, groups, ornaments, full, small} = BangbangPhotos;
  const arr = x => Array.isArray(x) ? x : [];
  const pill = (name, value, on, text) => `<button type="button" class="a-pill${on ? ' is-on' : ''}" aria-pressed="${on}" ${name}="${esc(value)}">${text}</button>`;
  const empty = (words, link, text) => `<div class="a-grow rise"><p>${words.map(w => `<span>${w}</span>`).join('')}</p><a class="a-btn" href="${link}">${text}</a></div>`;

  // ================= 名场面 =================
  const plats = {bilibili: 'B站', douyin: '抖音', huya: '虎牙', local: '站内直放'};


  const cover = '/stars/liaoliao/assets/hero-summer-960.webp';
  const play = '<svg class="c-play" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="23"/><path d="M19 14.5v19L35 24z"/></svg>';
  const plays = n => n >= 10000 ? `${(n / 10000).toFixed(1).replace('.0', '')} 万次播放` : n > 0 ? `${n} 次播放` : '';

  function clip(c, i) {
    const video = /\.(?:mp4|webm)(?:\?|$)/i.test(c.url || ''), url = c.bvid==='BV1hPmXzTERa'?'https://www.bilibili.com/video/BV1hPmXzTERa/?t=1':safeLink(c.url);
    const about = [plats[c.platform] || '视频', monthDay(c.pub_ts || c.created_at)].filter(Boolean).join(' · ');
    const words = `<span class="c-words">${c.featured ? '<span class="c-best">精选</span>' : ''}<b>${esc(c.title)}</b><small>${esc(c.author_nick || '水友')}</small><small>${about}</small></span>`;
    const pic = video ? `<span class="c-cover"><video controls playsinline preload="metadata"${c.cover_url ? ` poster="${esc(safeLink(c.cover_url))}"` : ''} src="${esc(url)}"></video></span>`
      : `<span class="c-cover"><img src="${esc(safeLink(c.cover_url) || cover)}" data-fallback="${cover}" alt="" width="640" height="360" loading="lazy" decoding="async">${play}${c.bvid==="BV1hPmXzTERa"?'<span class="cue">00:01　敬礼</span>':""}${c.duration ? `<span class="c-time">${esc(c.duration)}</span>` : ''}</span>`;
    const inside = pic + words;
    return `<article class="c-clip rise" style="--i:${i % 3}">${video
      ? `${inside}<a class="m-link" href="${esc(url)}" download>下载视频</a>`
      : `<a href="${esc(url || '#/clips')}" target="_blank" rel="noopener noreferrer">${inside}</a>`}${window.clipMarks?.(c.bvid)||""}</article>`;
  }
  const topics={
    BV1hPmXzTERa:['户外','来晚了，先敬个礼','salute'],
    BV1xhUvzUEYL:['户外','和花生米练舞','dance'],
    BV1EuU5z5EV7:['日常','早起的圆框眼镜','glasses'],
    BV1PPUjzxEx1:['清唱','紧急联络人'],BV1CPUjzsEnv:['清唱','连名带姓'],BV1z2UvzBEcU:['清唱','可惜我是水瓶座'],
    BV1gRmozUE13:['初见','再聊佛山面试'],BV14rUTzMEaY:['初见','十分打十一分'],BV1jfUTzdEW5:['初见','第一次开播'],
    BV1YZUvzcERf:['户外','镜头转向了了'],BV1CEUiz2E7z:['户外','街头调查'],BV1rjUuzAEhS:['户外','凯哥的提问'],
    BV1PrUjzFE2L:['日常','以为蛋神来了'],BV1MvUjzPEsK:['清唱','温柔版「书包佬」'],BV1JaUbz9Evq:['日常','送灯牌']
  };
  function collection(items){return window.Cinema88.build(items,topics,esc,safeLink,clip)}
  function clips(data, ui) {
    const all = arr(data.clips), plat = ui.clipPlat;

    const list = plat === 'all' ? all : all.filter(c => c.platform === plat);
    // 只列出真有内容的平台，以后来了抖音、虎牙的切片会自己出现
    const has = Object.keys(plats).filter(p => p === plat || all.some(c => c.platform === p));
    const stickers = arr(data.stickers);
    return `<section class="c-page">${heading('一鸣惊了', `<a class="m-link" href="#/submit?kind=clip">投一条切片${arrow}</a>`)}
        ${has.length>1 ? `<div class="a-pills c-pills">${pill('data-sm-cplat', 'all', plat === 'all', '全部')}${has.map(p => pill('data-sm-cplat', p, plat === p, plats[p])).join('')}</div>` : ''}
        <div class="c-list">${list.length?collection(list):empty(["还没有切片"],"#/submit?kind=clip","投稿")}</div></section>
      <section class="a-sec" id="smStickersSec">${heading('表情包', `<a class="m-link" href="#/submit?kind=sticker">投一张表情包${arrow}</a>`)}
        <div class="c-stickers">${stickers.length ? stickers.map((g, i) => `<article class="c-sticker rise" style="--i:${i % 5}">
          <button type="button" class="c-look" data-sm-lb="${Number(g.id)}" aria-label="看大图：${esc(g.title)}"><img src="${esc(safeLink(g.image_url))}" alt="${esc(g.title)}" loading="lazy" decoding="async"></button>
          <b>${esc(g.title)}</b><small>${esc(g.author_nick || '水友')}</small>
          <div><button type="button" data-sm-copy="${esc(safeLink(g.image_url))}">复制</button><a href="${esc(safeLink(g.image_url))}" download data-sm-dl="${Number(g.id)}">保存</a></div></article>`).join('')
        : ''}</div></section>`;
  }
  function paintClips(view,html){swap(view,html,'.c-page',['.c-pills','.c-list','.c-stickers']);window.Cinema88.mount(view)}
  const columns = () => innerWidth >= 1000 ? 3 : 2;
  let cols = 0;
  const filters = {all: '全部', desktop: '横屏壁纸', mobile: '竖屏写真', fanart: '粉丝二创'};
  function works(data, filter) {
    const all = [...arr(data.wallpapers), ...arr(data.fanart)];
    return filter === 'all' ? all : all.filter(g => filter === 'fanart' ? g.kind === 'fanart'
      : g.kind === 'wallpaper' && (g.aspect === 'mobile') === (filter === 'mobile'));
  }
  const work = g => ({ratio: g.aspect === 'mobile' ? 1.5 : g.aspect === 'square' ? 1 : .62, html: `<article class="g-shot rise">
    <button type="button" class="c-look" data-sm-lb="${Number(g.id)}" aria-label="看大图：${esc(g.title)}"><img src="${esc(safeLink(g.image_url))}" alt="${esc(g.title)}" loading="lazy" decoding="async"></button>
    <div class="g-by"><b>${esc(g.title)}</b><small>${esc(g.author_nick || '水友')}${g.kind === 'fanart' ? ' · 二创' : ''}</small><a href="${esc(safeLink(g.image_url))}" download data-sm-dl="${Number(g.id)}">存原图</a></div></article>`});

  function gallery(data, ui) {
    cols = columns();
    const all = works(data, 'all'), list = works(data, ui.galFilter);
    return `<div class="g-page"><div class="m-head rise"><h2 class="m-h2">一眼万了${BangbangPages.scribble}</h2><button id="keptOnly" hidden></button><a class="m-link" href="#/submit?kind=gallery">投一张写真${arrow}</a></div>
      ${Folio89.album()}
      <section class="a-sec" ${all.length?"":"hidden"}>${heading('水友作品', all.length ? '<p>壁纸、写真和二创</p>' : '')}
        <div class="g-works">${all.length ? `<div class="a-pills">${Object.keys(filters).map(f => pill('data-sm-gfilt', f, ui.galFilter === f, filters[f])).join('')}</div>` : ''}
          ${list.length ? masonry(list.map(work), cols) : all.length ? '<p class="a-none">这一类还没有作品，换一类看看。</p>' : '<a class="m-link" href="#/submit?kind=gallery&amp;type=fanart">投一张二创</a>'}</div></section></div>`;
  }
  function paintGallery(view, html, open) {
    swap(view,html,'.g-page',['.g-groups','.g-works']);Folio89.mount(view,open);
  }
  function watch(again) {
    addEventListener('resize', () => { if (document.querySelector('.g-page') && columns() !== cols) again(); });
  }

  // ================= 投稿 =================
  const svg = d => `<svg viewBox="0 0 48 48" aria-hidden="true">${d}</svg>`;
  const kinds = {
    clip: {name: '直播切片', line: '贴个视频链接就行', done: ['#/clips', '一鸣惊了'], icon: svg('<rect class="f" x="6" y="11" width="36" height="26" rx="4"/><path class="k" d="M20.5 18v12L31 24z"/>')},
    gallery: {name: '写真', line: '壁纸、美图、二创', done: ['#/gallery', '一眼万了'], icon: svg('<path class="f" d="M8 8h32v33H8z"/><path d="M12 12h24v20H12z"/><path class="k" d="M12 32l8-10 6 7 4-4 6 7z"/><circle cx="30" cy="18" r="2.4"/>')},
    sticker: {name: '表情包', line: '好玩的都丢过来', done: ['#/clips', '表情包'], icon: svg('<circle class="f" cx="24" cy="24" r="17"/><path d="M15 21c1-2 4-2 5 0M28 21c1-2 4-2 5 0"/><path class="k" d="M15 28c3 8 15 8 18 0z"/>')},
    meme: {name: '新梗', line: '给梗百科添一条', done: ['#/archive', '梗百科'], icon: svg('<path class="f" d="M7 10h34v23H24l-9 8v-8H7z"/><path d="M15 18h18M15 25h11"/>')}
  };
  const field = (id, label, input, tip = '') => `<div class="s-field"><label for="${id}">${label}${tip ? ` <small>${tip}</small>` : ''}</label>${input}</div>`;
  const signed = field('sNick', '你的署名', '<input id="sNick" name="author_nick" maxlength="24" autocomplete="nickname">', '可不填');
  const file = (need, text) => `<div class="s-field"><label for="sFile">${text} <small>${need ? '' : '可不填，'}PNG、JPG、WebP 限 8MB，GIF 限 3MB</small></label>
    <div class="s-file"><img alt="" hidden><span>点这里选图，或者拖进来</span><input id="sFile" name="file" type="file" accept="image/png,image/jpeg,image/webp,image/gif"${need ? ' required' : ''} aria-describedby="sHint"></div></div>`;
  const forms = {
    clip: field('sUrl', '视频链接', '<input id="sUrl" name="url" type="url" required inputmode="url" placeholder="https://">', 'B站、抖音、虎牙都可以')
      + field('sTitle', '起个标题', '<input id="sTitle" name="title" required maxlength="80">') + file(false, '封面') + signed,
    gallery: file(true, '图片') + field('sTitle', '起个名字', '<input id="sTitle" name="title" required maxlength="60">')
      + `<fieldset class="s-field"><legend>这是</legend><label><input type="radio" name="kind" value="wallpaper" checked>写真或壁纸</label><label><input type="radio" name="kind" value="fanart">粉丝二创</label></fieldset>` + signed,
    sticker: '<input type="hidden" name="kind" value="sticker">' + file(true, '图片') + field('sTitle', '起个名字', '<input id="sTitle" name="title" required maxlength="60">') + signed,
    meme: field('sTerm', '梗名', '<input id="sTerm" name="term" required maxlength="40">')
      + field('sMean', '是什么意思，怎么来的', '<textarea id="sMean" name="meaning" required maxlength="260" rows="4"></textarea>')
      + field('sEx', '弹幕里怎么说', '<input id="sEx" name="example" maxlength="160">', '可不填')
      + field('sCat', '分类', '<input id="sCat" name="category" maxlength="20" value="弹幕黑话">') + signed
  };
  function submit(data, ui) {
    const kind = kinds[ui.submitKind] ? ui.submitKind : '';
    return `<section class="s-page">${heading('万千知语', '')}
      <div class="s-kinds">${Object.entries(kinds).map(([k, x], i) => `<button type="button" class="s-kind rise${k === kind ? ' is-on' : ''}" style="--i:${i}" aria-pressed="${k === kind}" data-sm-skind="${k}">${x.icon}<b>${x.name}</b></button>`).join('')}</div>
      <div class="s-body">${kind ? `<form class="s-form rise" id="smSubmitForm" data-sm-kind="${kind}">${forms[kind]}
        <p class="s-hint" id="sHint" role="status"></p>
        <div class="w-do"><button type="submit" class="a-btn" id="smSubmitBtn">提交</button></div></form>` : ''}</div></section>`;
  }
  function paintSubmit(view, html) {
    const oldForm = view.querySelector('#smSubmitForm');
    const nick = oldForm?.elements.author_nick.value;
    // 署名换类型时带过去；卡片只改选中状态，不重新入场
    const first = swap(view, html, '.s-page', ['.s-body']);
    const form = view.querySelector('#smSubmitForm'), kind = form?.dataset.smKind || '';
    if (!first) view.querySelectorAll('.s-kind').forEach(b => {
      const on = b.dataset.smSkind === kind;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on);
    });
    if (!form || form === oldForm) return;
    if (nick) form.elements.author_nick.value = nick;
    if (!first) form.scrollIntoView({block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
    setupForm(form, kind);
    if (kind==='gallery' && new URLSearchParams(location.hash.split('?')[1]).get('type')==='fanart') form.elements.kind.value='fanart';
    if(first && kind==='meme') form.elements.term.focus({preventScroll:true});
  }
  function setupForm(form, kind) {
    const hint = form.querySelector('.s-hint'), pick = form.elements.file;
    const pic = form.querySelector('.s-file img'), tip = form.querySelector('.s-file span');
    const clear = () => { if (pic) { pic.hidden = true; pic.removeAttribute('src'); tip.textContent = '点这里选图，或者拖进来'; } };
    if (pick) pick.onchange = () => {
      clear();
      hint.textContent = '';
      const f = pick.files[0];
      if (!f) return;
      const bad = !/^image\/(png|jpeg|webp|gif)$/.test(f.type) ? '这个文件不是支持的图片格式' : f.type === 'image/gif' && f.size > 3 * 1024 * 1024 ? '动图 GIF 不能超过 3MB' : f.size > 8 * 1024 * 1024 ? '图片超过 8MB 了，换一张小一点的' : '';
      if (bad) { hint.textContent = bad; pick.value = ''; return; }
      const reader = new FileReader();
      reader.onload = () => { if (pick.files[0] === f) { pic.src = reader.result; pic.hidden = false; tip.textContent = f.name; } };
      reader.readAsDataURL(f);
      // 接口本来就收横竖，旧表单没传，结果竖图都被算成横屏
      pic.onload = () => {
        if (kind !== 'gallery') return;
        if (!form.elements.aspect) form.insertAdjacentHTML('beforeend', '<input type="hidden" name="aspect">');
        form.elements.aspect.value = pic.naturalHeight > pic.naturalWidth ? 'mobile' : 'desktop';
      };
    };
    form.addEventListener('input', () => { if (hint.firstElementChild) hint.textContent = ''; });
    // 公共模块只在发布成功后清空表单
    form.addEventListener('reset', () => {
      clear();
      const [href, name] = kinds[kind].done;
      hint.innerHTML = `已收录到「${name}」 <a class="m-link" href="${href}">去看看${arrow}</a>`;
    });
  }

  return {clips, paintClips, gallery, paintGallery, works, watch, submit, paintSubmit};
})();
