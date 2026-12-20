// 应援墙：一根绳子，便签一张张夹在上面。
window.BangbangWall = (() => {
  const {esc, arrow, heading, enter, monthDay} = BangbangPages;
  const LIMIT = 120, LIKED = 'bangbang.likedNotes';
  // 接口一次给最多 100 条，排序和翻页都在这些里做
  const PAGE = 20, orders = {latest: '最新', hot: '最热'};

  // 只记在这台设备上，防止手滑连点；存不了（隐私模式）也不影响使用
  const liked = new Set((() => {
    try { const ids = JSON.parse(localStorage.getItem(LIKED)); return Array.isArray(ids) ? ids : []; } catch { return []; }
  })());
  const remember = () => { try { localStorage.setItem(LIKED, JSON.stringify([...liked].slice(-500))); } catch {} };

  const count = n => (Number(n) || 0).toLocaleString('zh-CN');
  function day(time) {
    const at = new Date(Number(time) || NaN), now = new Date();
    if (isNaN(at)) return '';
    const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5);
    return days <= 0 ? '今天' : days === 1 ? '昨天'
      : monthDay(time);
  }

  const heart = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3C6.4 16 3 12.9 3 9.1 3 6.3 5.1 4.4 7.6 4.4c1.8 0 3.4 1 4.4 2.7 1-1.7 2.6-2.7 4.4-2.7C18.9 4.4 21 6.3 21 9.1c0 3.8-3.4 6.9-9 11.2z"/></svg>';

  function card(n) {
    const on = liked.has(n.id);
    return `<article class="w-note rise" data-note="${Number(n.id)}" data-tone="${Number(n.id) % 4}">
      ${n.pinned ? '<span class="w-pin">站长置顶</span>' : ''}
      <p class="w-text">${esc(n.content)}</p>
      <div class="w-foot"><span class="w-who"><b>${esc(n.nick)}</b><small>${day(n.created_at)}</small></span>
        <button type="button" class="w-like" data-like="${Number(n.id)}" aria-pressed="${on}" aria-label="喜欢 ${esc(n.nick)} 的便签">${heart}<span>${count(n.likes)}</span></button></div>
      ${Number(n.member_verified) === 1 ? `<span class="w-fan" tabindex="0" aria-describedby="fan${Number(n.id)}">✓ 已认证虎牙</span>
        <span class="w-tip" role="tooltip" id="fan${Number(n.id)}">已通过牛牛宇宙虎牙弹幕认证的真实水友</span>` : ''}
    </article>`;
  }

  // 提交仍由公共模块处理，它认 id 和字段名，所以这几个不能改
  const form = `<div class="w-note w-blank rise">
    <button type="button" class="w-open" aria-expanded="false" aria-controls="smWallForm"><i aria-hidden="true"></i><b>写一张便签</b><span>想对邦邦说什么，点这里写</span></button>
    <form id="smWallForm" hidden>
      <label for="wText">写给邦邦</label>
      <textarea id="wText" name="content" required maxlength="${LIMIT}" rows="5" placeholder="今天想说的话…" aria-describedby="wHint"></textarea>
      <p class="w-hint"><span id="wHint" role="status"></span><small>0/${LIMIT}</small></p>
      <label for="wNick">你的昵称</label>
      <input id="wNick" name="nick" required maxlength="24" autocomplete="nickname">
      <div class="w-do"><button type="submit" class="a-btn">夹上去</button><button type="button" class="w-close">先不写了</button></div>
    </form></div>`;

  function wall() {
    return `<section class="w-wall">${heading('应援墙', `<p>想说的话，夹在这里</p><a class="m-link" href="#/submit">投稿切片和写真${arrow}</a>`)}
      <div class="a-pills w-sort" role="group" aria-label="便签排序">${Object.entries(orders).map(([key, name]) =>
        `<button type="button" class="a-pill" data-sort="${key}">${name}</button>`).join('')}</div>
      <div class="w-line"><svg class="w-rope" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path d="M0 2Q50 54 100 2"/><path d="M0 2Q50 54 100 2"/></svg>
        <div class="w-cols"><div class="w-col">${form}</div></div></div>
      <p class="w-tail"><button type="button" class="a-btn w-more" hidden>加载更多</button></p></section>`;
  }

  // ---- 瀑布流：一列一串，新便签总是接在最短的那一串下面 ----
  const columns = () => innerWidth >= 1280 ? 4 : innerWidth >= 960 ? 3 : innerWidth >= 600 ? 2 : 1;
  let notes = [], cols = 0, order = 'latest', shown = PAGE;
  // 置顶一直在最前面；最热按喜欢数排，一样多就新的在前
  const sorted = () => [...notes].sort((a, b) => b.pinned - a.pinned
    || (order === 'hot' ? (Number(b.likes) || 0) - (Number(a.likes) || 0) : 0) || b.created_at - a.created_at);
  const seen = new Set();
  function hang(box) {
    cols = columns();
    const list = [...box.children];
    // 第一列一直留着：里面是写便签的表单，挪动会打断输入
    list.slice(1).forEach(x => x.remove());
    list[0].querySelectorAll('[data-note]').forEach(x => x.remove());
    while (box.children.length < cols) box.insertAdjacentHTML('beforeend', '<div class="w-col"></div>');
    box.style.setProperty('--cols', cols);
    [...box.children].forEach((col, i) => {
      const x = (i + .5) / cols;
      col.style.setProperty('--sag', (104 * x * (1 - x)).toFixed(1) + 'px');
      col.style.setProperty('--i', i);
    });
    put(box, sorted().slice(0, shown));
  }
  // 接着往下夹，已经在墙上的不动
  function put(box, list) {
    const tall = [...box.children].map(c => c.offsetHeight);
    list.forEach(n => {
      // 差得不多就从左往右排，置顶和最新的才会在最前面
      const low = Math.min(...tall) + 48, i = tall.findIndex(h => h <= low), col = box.children[i];
      col.insertAdjacentHTML('beforeend', card(n));
      if (seen.has(n.id)) col.lastElementChild.classList.add('is-in');
      seen.add(n.id);
      tall[i] = col.offsetHeight;
    });
    enter(box);
    const wall = box.closest('.w-wall');
    wall.querySelector('.w-more').hidden = shown >= notes.length;
    wall.querySelectorAll('[data-sort]').forEach(b => {
      b.classList.toggle('is-on', b.dataset.sort === order);
      b.setAttribute('aria-pressed', b.dataset.sort === order);
    });
  }
  function sortBy(key, box) {
    order = key;
    shown = PAGE;
    hang(box);
  }
  function more(box, button) {
    const next = sorted().slice(shown, shown + PAGE);
    shown += PAGE;
    const focused = button.matches(':focus-visible');
    put(box, next);
    // 按钮没了，键盘焦点落到新加的第一张上
    if (button.hidden && focused && next[0]) box.querySelector(`[data-like="${Number(next[0].id)}"]`)?.focus({preventScroll: true});
  }

  // ---- 写便签 ----
  const say = text => /(\S)(?:\s*\1){10,}/u.test(text) ? '换点别的话吧' : '';
  function setupForm(box) {
    const form = box.querySelector('form'), open = box.querySelector('.w-open');
    const text = form.elements.content, hint = form.querySelector('#wHint'), left = form.querySelector('.w-hint small');
    const toggle = on => {
      form.hidden = !on;
      open.hidden = on;
      open.setAttribute('aria-expanded', on);
      box.querySelector('.w-blank').classList.toggle('is-open', on);
    };
    const check = () => {
      const bad = say(text.value);
      left.textContent = `${text.value.length}/${LIMIT}`;
      if (hint.textContent !== bad) hint.textContent = bad;
      text.setAttribute('aria-invalid', !!bad);
      return bad;
    };
    open.onclick = () => { toggle(true); text.focus({preventScroll: true}); };
    form.querySelector('.w-close').onclick = () => { toggle(false); open.focus({preventScroll: true}); };
    text.oninput = check;
    form.addEventListener('submit', event => {
      const stop = why => { event.preventDefault(); event.stopPropagation(); if (why) hint.textContent = why; text.focus(); };
      if (form.busy) return stop();
      if (check()) return stop();
      if (text.value.trim().length < 2) return stop('再多写一点吧，至少两个字');
      settle(form, true);
    });
    // 公共模块发布成功后会清空表单，借这个时机把便签收起来
    form.addEventListener('reset', () => setTimeout(() => {
      check();
      toggle(false);
      // 刚贴的在「最新」最前面，切回去让人看得到
      if (order !== 'latest') sortBy('latest', box);
      BangbangPet.event('wall-posted');
    }));
  }
  function settle(form = document.getElementById('smWallForm'), busy = false) {
    if (!form) return;
    form.busy = busy;
    const button = form.querySelector('[type=submit]');
    button.setAttribute('aria-disabled', busy);
    button.textContent = busy ? '正在夹…' : '夹上去';
  }

  // ---- 点赞 ----
  async function like(button, toast) {
    const id = Number(button.dataset.like), note = notes.find(n => n.id === id);
    if (!note) return;
    if (liked.has(id)) return toast('这张已经点过啦');
    const show = on => {
      button.setAttribute('aria-pressed', on);
      button.querySelector('span').textContent = count(note.likes);
    };
    liked.add(id);
    note.likes = (Number(note.likes) || 0) + 1;
    show(true);
    button.classList.add('is-pop');
    try {
      const r = await fetch(`/api/cosmos/wall/${id}/like`, {method: 'POST'});
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(r.status);
      note.likes = j.likes;
      show(true);
      remember();
    } catch {
      liked.delete(id);
      note.likes--;
      show(false);
      toast('没点上，过一会儿再试试');
    }
  }

  function paint(view, html, data, toast) {
    notes = Array.isArray(data.notes) ? data.notes : [];
    const old = view.querySelector('.w-cols');
    if (old) return hang(old);
    view.innerHTML = html;
    const box = view.querySelector('.w-cols');
    seen.clear();
    order = 'latest';
    shown = PAGE;
    hang(box);
    enter(view);
    setupForm(box);
    box.addEventListener('click', event => {
      const button = event.target.closest('[data-like]');
      if (button) like(button, toast);
    });
    view.querySelector('.w-sort').addEventListener('click', event => {
      const key = event.target.closest('[data-sort]')?.dataset.sort;
      if (key && key !== order) sortBy(key, box);
    });
    const button = view.querySelector('.w-more');
    button.onclick = () => more(box, button);
    box.addEventListener('animationend', event => event.target.closest?.('.w-like')?.classList.remove('is-pop'));
  }
  addEventListener('resize', () => {
    const box = document.querySelector('.w-cols');
    if (box && columns() !== cols) hang(box);
  });

  return {wall, paint, settle: () => settle()};
})();
