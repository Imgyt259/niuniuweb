// 首页首屏以下的内容：今日便签、拍立得写真、公告笔记纸、新人入口，以及入场和视差动效。
window.BangbangHome = (() => {
  const {esc, sortNotices, noticeLink, arrow, scribble, heading, enter} = BangbangPages;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const {dir, photos, picks, scenes, ornaments, full} = BangbangPhotos;
  // 四景的小装饰都在，按 data-scene 只显示当前景那个
  const ornament = `<div class="m-orn rise" aria-hidden="true"><i></i>${Object.values(ornaments).join('')}<i></i></div>`;

  function polaroid(id, i) {
    const {text, at, small} = photos[id];
    return `<button class="m-shot rise" style="--i:${i}" data-photo="${id}" aria-label="看大图：${text}">
      <span class="m-frame"><img data-drift src="${dir}${small || `photo-${id}-640.webp`}" alt="${text}" style="object-position:${at}" loading="lazy" decoding="async"></span>
      <span class="m-cap">${text}</span></button>`;
  }

  // 公告旁边的小便签：挑墙上最近一张短留言（置顶优先，刷屏的重复字跳过），只在桌面显示
  function wallNote(notes) {
    const note = (Array.isArray(notes) ? [...notes] : []).sort((a, b) => b.pinned - a.pinned || b.created_at - a.created_at)
      .find(n => n.content && n.content.length <= 40 && !/^(.{1,4})\1{3,}$/.test(n.content));
    return `<a class="m-sticky rise" style="--i:2" href="#/wall"><span class="m-sticky-t">${note ? '墙上刚贴的' : '墙上还空着'}</span>
      <q>${esc(note ? note.content : '来贴第一张便签吧')}</q>${note ? `<small>${esc(note.nick)}</small>` : ''}
      <span class="m-link">我也写一张${arrow}</span></a>`;
  }

  function home(data) {
    const scene = document.documentElement.dataset.scene;
    const {pinned, rest} = sortNotices(Array.isArray(data.star.notices) ? data.star.notices : []);
    return `
      <section class="m-photos">
        ${heading('今日写真', `<p>${scenes[scene].name}的邦邦，先看这几张</p><a class="m-link" href="#/gallery">翻开整本写真集${arrow}</a>`)}
        <div class="m-row">${picks[scene].map(polaroid).join('')}</div>
      </section>
      ${ornament}
      <section class="m-words">
        <h2 class="m-h2 rise">给 i邦的话${scribble}</h2>
        <div class="m-letter rise" style="--i:1">
          ${pinned.map(n => `<div class="m-pin"><p>${esc(n.text)}</p>${noticeLink(n, 'm-link')}</div>`).join('')}
          ${rest.length ? `<ul>${rest.map(n => `
            <li><span>${esc([n.date, n.kind === '公告' ? '' : n.kind].filter(Boolean).join(' · ') || '最新')}</span><p>${esc(n.text)} ${noticeLink(n, 'm-link')}</p></li>`).join('')}</ul>`
            : '<p class="m-quiet">最近没有请假，睡醒就播。</p>'}
        </div>
        ${wallNote(data.notes)}
      </section>
      ${ornament}
      <a class="m-first" href="#/archive">
        <span class="m-first-pic rise"><span class="m-frame"><img data-drift src="${dir}passport-cover.webp" srcset="${dir}passport-cover-480.webp 480w, ${dir}passport-cover.webp 800w" sizes="300px" width="800" height="1000" alt="" loading="lazy" decoding="async"></span></span>
        <span class="m-first-txt rise" style="--i:1"><b>第一次来？${scribble}</b><span>先认识一下邦邦吧。主玩什么、几点开播、直播间里大家都在笑什么梗，三分钟就能看明白。</span><span class="m-link">带我认识邦邦${arrow}</span></span>
      </a>`;
  }

  const spell = sec => {
    const min = Math.max(1, Math.floor(sec / 60)), h = Math.floor(min / 60), m = min % 60;
    return (h ? h + ' 小时' : '') + (h && m ? ' ' : '') + (m || !h ? m + ' 分' : '');
  };
  let live;
  function today(next = live) {
    live = next;
    const el = document.querySelector('.live-text');
    if (!el) return;
    const on = live?.live_status === 'ON', sec = Number(live?.live_seconds) || 0;
    const chats = (Number(live?.chats) || 0).toLocaleString('zh-CN');
    const label = on ? '直播中' : '休息中';
    const html = live === undefined ? '正在看看开播了没…'
      : live === null ? '暂时看不到直播状态，晚点再来看看'
      : `<span>${label}</span><span>今日陪伴 <b>${sec ? spell(sec) : on ? '刚刚开播' : '0 分钟'}</b></span><span>弹幕 <b>${chats} 条</b></span>`;
    el.parentNode.classList.toggle('is-live', on);
    if (el.shown !== html) el.innerHTML = el.shown = html;
  }

  // 照片随滚动轻轻错位
  const nativeDrift = CSS.supports('(animation-timeline:view()) and (animation-range:0px 100svh)');
  let queued = 0;
  function drift() {
    queued = 0;
    if (reduced.matches || document.body.classList.contains('inside')) return;
    const h = innerHeight;
    // Read every visible frame before writing transforms. Keep scroll state off :root.
    const photos = [];
    for (const img of document.querySelectorAll('[data-drift]')) {
      const box = img.parentNode.getBoundingClientRect();
      if (box.bottom >= -60 && box.top <= h + 60) photos.push([img, (box.top + box.height / 2) / h - .5]);
    }
    for (const [img, value] of photos) img.style.setProperty('--drift', value.toFixed(3));
  }
  function queueDrift() {
    if (!nativeDrift && !reduced.matches && !document.body.classList.contains('inside')) {
      queued ||= requestAnimationFrame(drift);
    }
  }
  if (!nativeDrift) {
    addEventListener('scroll', queueDrift, {passive:true});
    addEventListener('resize', queueDrift);
  }

  // 只换了景就只换写真那一段，别的内容不重新入场
  function paint(view, html, openLightbox) {
    const next = document.createElement('template');
    next.innerHTML = html;
    const old = view.querySelector('.m-photos'), fresh = next.content.querySelector('.m-photos');
    const others = next.cloneNode(true);
    others.content.querySelector('.m-photos').remove();
    const rest = others.innerHTML;
    if (old && view.rest === rest) old.replaceWith(fresh);
    else view.replaceChildren(next.content);
    view.rest = rest;

    enter(view);
    const shots = [...view.querySelectorAll('[data-photo]')];
    const list = shots.map(b => ({title: photos[b.dataset.photo].text, image_url: full(b.dataset.photo)}));
    shots.forEach((b, i) => b.onclick = () => openLightbox(list[i], list));
    today();
    queueDrift();
  }
  return {home, paint, today};
})();
