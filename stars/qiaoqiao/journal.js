(() => {
  'use strict';
  window.createQiaoJournal = ({ info, read, write, entries, action, leave }) => {
    const book = document.getElementById('journal');
    const sections = ['我的足迹', '收藏', '投稿', '时光信箱'];
    const titles = { note: '来信', clip: '切片', gallery: '图片', meme: '梗' };
    let section,
      owner,
      request = 0,
      draft = '',
      period = 7;
    const find = (s) => book.querySelector(s);
    const escape = (t) =>
      String(t ?? '').replace(
        /[&<>"']/g,
        (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
      );
    const shortDate = (stamp) =>
      new Date(stamp).toLocaleString('zh-CN', {
        hour12: false,
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    const localMail = () => 'letter.' + owner;
    const capsule = () => (info().online ? info().capsule : read(localMail()));
    function list(items, empty) {
      if (!items.length) return `<p class="book-empty">${empty}</p>`;
      return items
        .map((item) => {
          const inner = `<span>${escape(item.title)}</span><small>${escape(item.hint || '查看 ↗')}</small>`;
          if (!item.href) return `<div class="entry">${inner}</div>`;
          const inside = item.href.startsWith('#/');
          return `<a class="entry" href="${escape(item.href)}" ${inside ? 'data-inside' : 'target="_blank" rel="noopener noreferrer"'}>${inner}</a>`;
        })
        .join('');
    }
    function stamps() {
      const s = info(),
        library = window.QiaoPet.library();
      const badges = [
        ['初见惜乔', true, '第一次相遇'],
        ['布置新家', !!s.room, '保存一次房间'],
        ['胶片收藏家', library.favorites.length >= 20, '收藏 20 件'],
        ['常驻观众', s.days >= 30, '喂养 30 天'],
        ['小虎饲养员', s.level >= 15, '达到 15 级'],
        ['星夜守护者', s.level === 30, '达到 30 级'],
      ];
      return `<div class="book-badges">${badges.map(([name, on, desc]) => `<div class="${on ? 'earned' : ''}"><b>${on ? '✦ ' : '◇ '}${name}</b><small>${desc}</small></div>`).join('')}</div>
   <a class="trail-open" href="#/journey" data-inside>打开陪伴时间轴　→</a>
   <h3>最近打开 · 仅本机</h3>${list(library.recent, '从作品展或切片里，选一段喜欢的回忆吧。')}`;
    }
    function letterBox() {
      const s = info(),
        letter = capsule();
      const where = s.online ? '保存在会员账号，只有登录后才能查看。' : '保存在当前浏览器，清理数据会丢失。';
      if (!letter)
        return `<form id="letterForm">
    <h3>写给未来的自己</h3>
    <p>${where}不会投到公开应援墙。一次保留一封，请勿填写敏感信息。</p>
    <textarea required maxlength="240" rows="4" placeholder="下次读到这里的时候，你还记得今天的惜乔吗？" aria-label="给未来的自己的信">${escape(draft)}</textarea>
    <div class="letter-send"><select aria-label="多久后拆信">${[1, 7, 30, 365].map((v) => `<option value="${v}" ${v === period ? 'selected' : ''}>${v} 天后</option>`).join('')}</select><button class="btn primary">封存这封信</button></div>
   </form>`;
      const opened = Date.now() >= letter.opens && letter.text;
      return `<div class="sealed"><h3>${opened ? '过去的你，寄来了一封信' : '信已封存'}</h3>
     <p>${escape(shortDate(letter.opens))} 可拆</p>
     ${opened ? `<p class="ink-letter">${escape(letter.text)}</p>` : '<p>到期后重新打开手账，来看看你写下的那一天。</p>'}
     <button data-discard data-opens="${Number(letter.opens)}">删除这封信</button></div>`;
    }
    async function render() {
      const serial = ++request;
      const s = info();
      book.innerHTML = `<div class="nest-bar"><h2 id="journalTitle">我的放映手账</h2><button aria-label="收起手账" data-close>×</button></div>
    <div class="book-header"><b>${escape(s.identity)} · Lv.${s.level}</b><span>喂养 ${s.days} 天　/　成长 ${s.xp}</span></div>
    <div class="nest-tabs">${sections.map((name, i) => `<button data-page="${i}" aria-pressed="${i === section}">${name}</button>`).join('')}</div>
    <section id="bookBody"></section><div id="bookStatus" role="status"></div>`;
      const body = find('#bookBody');
      book.scrollTop = 0;
      if (section === 0) body.innerHTML = stamps();
      if (section === 1)
        body.innerHTML =
          `<h3>我的珍藏 · ${s.online ? '会员同步' : '本机收藏'}</h3>` +
          list(window.QiaoPet.library().favorites, '点一下作品或切片上的爱心，就可以在这里找到它。');
      if (section === 3) body.innerHTML = letterBox();
      if (section !== 2) return;
      if (!s.online) {
        body.textContent = '登录支持手账的会员账号后，可查看最近的公开留言和投稿。';
        return;
      }
      body.textContent = '正在翻找来信…';
      try {
        const rows = await entries();
        if (request !== serial || !book.open) return;
        body.innerHTML =
          '<h3>最近公开的投稿与留言 · 最多 30 条</h3>' +
          list(
            rows.map((row) => ({
              title: row.title,
              hint: titles[row.kind] || '投稿',
              href: row.kind === 'note' ? '#/wall?note=' + Number(row.id) : '',
            })),
            '还没有公开的投稿。',
          );
      } catch {
        if (request === serial) body.textContent = '读取失败，请重新打开投稿页。';
      }
    }
    function open() {
      owner = info().key;
      section = 0;
      draft = '';
      period = 7;
      render();
      book.showModal();
    }
    function close() {
      request++;
      draft = '';
      if (book.open) book.close();
      book.replaceChildren();
    }
    async function change(body) {
      const serial = request,
        member = info().online;
      if (!member && (body.action === 'seal' ? !!capsule() : capsule()?.opens !== body.opens)) {
        render();
        find('#bookStatus').textContent = '信箱已在其他页面更新，请重新查看。';
        return;
      }
      const controls = book.querySelectorAll('button,textarea,select');
      controls.forEach((b) => (b.disabled = true));
      let ok = true;
      if (member) ok = await action(body);
      else
        write(
          localMail(),
          body.action === 'seal' ? { text: body.text, opens: Date.now() + body.days * 86400000 } : null,
        );
      if (request !== serial || !book.open) return;
      if (ok) draft = '';
      render();
      if (!ok) find('#bookStatus').textContent = '暂时未能确认，请重新同步小窝。';
      else if (!member && !info().persistent)
        find('#bookStatus').textContent = '浏览器存储不可用，本次关闭网页后将丢失。';
    }
    book.addEventListener('cancel', (e) => {
      e.preventDefault();
      close();
    });
    book.addEventListener('click', (e) => {
      const b = e.target.closest('button,a');
      if (!b) return;
      const d = b.dataset;
      if ('inside' in d) {
        close();
        leave();
      } else if ('close' in d) close();
      else if (d.page !== undefined) {
        section = Number(d.page);
        render();
        find(`[data-page="${section}"]`).focus({ preventScroll: true });
      } else if ('discard' in d) {
        if (!d.discard) {
          b.dataset.discard = 'confirm';
          b.textContent = '确认永久删除';
          return;
        }
        change({ action: 'discard', opens: Number(d.opens) });
      }
    });
    book.addEventListener('input', (e) => {
      if (e.target.tagName === 'TEXTAREA') draft = e.target.value;
      else if (e.target.tagName === 'SELECT') period = Number(e.target.value);
    });
    book.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!draft.trim()) {
        find('#bookStatus').textContent = '先写下想说的话吧。';
        return;
      }
      change({ action: 'seal', text: draft.trim(), days: period });
    });
    return { open, close };
  };
})();
