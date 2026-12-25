(() => {
  'use strict';
  if (!window.QiaoInterior) return;
  const { landscape, furniture } = window.QiaoInterior;
  const themes = { dusk: '暮色莓果', rose: '蜜桃奶茶', mint: '薄荷森林' };
  const ids = Object.keys(furniture);
  const clamp = (x, min, max) => Math.max(min, Math.min(max, Math.round(x)));
  const clean = (id, x, y) => {
    const { w, top, bottom } = furniture[id];
    return [clamp(x, w / 2, 900 - w / 2), clamp(y, top, bottom)];
  };
  const initial = () => ({
    theme: 'dusk',
    photo: null,
    items: Object.fromEntries(
      ids.filter((id) => !furniture[id].price && id !== 'books').map((id) => [id, [...furniture[id].point]]),
    ),
  });
  function layout(saved) {
    if (!saved?.items) return initial();
    const items = {};
    for (const id of ids) {
      const p = saved.items[id];
      if (Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)) items[id] = clean(id, ...p);
    }
    return {
      items,
      theme: Object.hasOwn(themes, saved.theme) ? saved.theme : 'dusk',
      photo: /^\d{19}$/.test(saved.photo) ? saved.photo : null,
    };
  }
  const icons = {
    edit: 'M4 16 16 4l4 4L8 20H4ZM14 6l4 4',
    undo: 'M9 5 3 11l6 6M3 11h12a6 6 0 0 1 6 6v2',
    home: 'M3 11 12 3l9 8M5 10v11h14V10M10 21v-7h4v7',
    heart: 'M12 20C-7 8 7-1 12 7 17-1 31 8 12 20Z',
    feed: 'M3 11h18l-3 8H6ZM6 11a4 4 0 0 1 3-5 4 4 0 0 1 7 1 4 4 0 0 1 3 4',
    play: 'M12 3Q14 10 21 12 14 14 12 21 10 14 3 12 10 10 12 3Z',
    close: 'M6 6l12 12M6 18 18 6',
  };
  const icon = (id) =>
    `<svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" fill="none" aria-hidden="true"><path d="${icons[id]}"/></svg>`;
  window.createQiaoRoom = ({ info, play, save }) => {
    const den = document.getElementById('den');
    const find = (s) => den.querySelector(s);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    let draft,
      owned,
      version,
      editing,
      group,
      selected,
      undo,
      drag,
      saving,
      photos,
      walk,
      clock,
      busy,
      session = 0;
    const chosen = () => ids.filter((id) => draft.items[id] && furniture[id].price && !owned.includes(id));
    const price = () => chosen().reduce((sum, id) => sum + furniture[id].price, 0);
    const picture = () =>
      photos.find((p) => p.id === draft.photo) ||
      photos.find((p) => p.id === '7702728799179452901') ||
      photos[0];
    function load() {
      const { room } = info();
      draft = layout(room);
      version = room?.version || 0;
      owned = Array.isArray(room?.owned) ? room.owned : [];
      undo = [];
      selected = null;
      drag = null;
      group = 'items';
    }
    function say(t) {
      find('.den-say').textContent = t;
    }
    function time() {
      const d = new Date(),
        hr = d.getHours(),
        min = d.getMinutes();
      den.dataset.time = hr < 6 || hr >= 19 ? 'night' : hr >= 17 || hr < 8 ? 'sunset' : 'day';
      find('time').textContent = [hr, min].map((n) => String(n).padStart(2, '0')).join(':');
      den.style.setProperty('--hour', hr * 30 + min / 2 + 'deg');
      den.style.setProperty('--minute', min * 6 + 'deg');
    }
    function position(button, id) {
      const [x, y] = draft.items[id],
        f = furniture[id];
      Object.assign(button.style, {
        width: f.w / 9 + '%',
        height: f.h / 5 + '%',
        left: (x - f.w / 2) / 9 + '%',
        top: (y - f.h) / 5 + '%',
        zIndex: id === 'rug' ? 1 : y,
      });
    }
    const perches = {
      sofa: [0, -50, '沙发好软，给你也留个位置。'],
      tower: [-33, -198, '站在这里，可以看见整座城！'],
      bed: [0, -18, '呼噜……让我在这里睡一小会儿。'],
    };
    function perch(id) {
      const [x, y] = draft.items[id],
        [dx, dy, text] = perches[id];
      const pet = find('.den-pet');
      pet.className = 'den-pet resting jumping' + (id === 'bed' ? ' sleeping' : '');
      pet.style.left = clamp(x + dx, 50, 850) / 9 + '%';
      pet.style.top = clamp(y + dy, 95, 478) / 5 + '%';
      clearTimeout(busy);
      busy = setTimeout(() => pet.classList.remove('jumping'), 850);
      say(text);
    }
    function place() {
      den.dataset.theme = draft.theme;
      const layer = find('.den-layer');
      layer.replaceChildren();
      for (const id of ids) {
        if (!draft.items[id]) continue;
        const f = furniture[id],
          b = document.createElement('button');
        b.dataset.piece = id;
        b.setAttribute('aria-label', f.name);
        b.innerHTML = f.art;
        if (id === 'frame' && picture()) {
          const photo = new Image();
          photo.alt = picture().name;
          photo.src = picture().src;
          photo.draggable = false;
          b.append(photo);
        }
        b.disabled = !editing && !perches[id];
        if (!editing && perches[id]) b.setAttribute('aria-label', '让宠物去' + f.name);
        position(b, id);
        layer.append(b);
      }
      mark();
    }
    function mark() {
      for (const b of den.querySelectorAll('[data-piece]'))
        b.classList.toggle('picked', selected === b.dataset.piece);
      if (!editing) return;
      const take = find('[data-do="remove"]');
      take.disabled = !selected;
      take.textContent = selected ? '收起' + furniture[selected].name : '收起家具';
      find('[data-do="undo"]').disabled = !undo.length;
    }
    function remember() {
      if (undo.length >= 30) undo.shift();
      undo.push(structuredClone(draft));
    }
    function balances() {
      const { food, level, identity, cloud, synced, persistent, room } = info();
      find('.den-owner').textContent = identity + ' · Lv.' + level;
      find('.den-sync').textContent = cloud
        ? synced
          ? '私人 · 云端'
          : '连接中断'
        : persistent
          ? '私人 · 本机'
          : '仅本次有效';
      find('.den-food b').textContent = food;
      if (!editing) return;
      const cost = price(),
        accept = find('[data-do="save"]');
      const conflict = (room?.version || 0) !== version;
      accept.textContent = saving
        ? '保存中…'
        : cost > food
          ? `还差 ${cost - food} 份`
          : cost
            ? `花 ${cost} 虎粮保存`
            : '保存布置';
      accept.disabled = saving || !synced || cost > food || conflict;
      if (conflict && !saving) say('房间已在别处更新，取消编辑可查看最新布局。');
    }
    function shelf() {
      const rail = find('.den-list'),
        prev = rail.scrollLeft;
      rail.replaceChildren();
      for (const b of den.querySelectorAll('[data-group]'))
        b.setAttribute('aria-pressed', b.dataset.group === group);
      if (group === 'items') {
        rail.innerHTML = ids
          .map((id) => {
            const f = furniture[id],
              present = !!draft.items[id],
              paid = owned.includes(id);
            const label =
              f.price && !paid ? `${f.price} 虎粮` : present ? '已摆放' : paid ? '已兑换' : '免费';
            return `<button data-item="${id}" aria-pressed="${selected === id}">${f.art}<span>${f.name}<small>${label}</small></span></button>`;
          })
          .join('');
      } else if (group === 'theme') {
        rail.innerHTML = Object.entries(themes)
          .map(
            ([id, name]) =>
              `<button data-wall="${id}" aria-pressed="${draft.theme === id}"><i data-theme="${id}"></i>${name}</button>`,
          )
          .join('');
      } else {
        for (const p of photos) {
          const b = document.createElement('button');
          b.dataset.photo = p.id;
          b.title = p.name + ' · ' + p.subtitle;
          b.setAttribute('aria-pressed', draft.items.frame && p.id === picture()?.id ? 'true' : 'false');
          const img = new Image();
          img.alt = '';
          img.src = p.src;
          img.loading = 'lazy';
          b.append(img, document.createTextNode((p.favorite ? '♥ ' : '') + p.name));
          rail.append(b);
        }
      }
      rail.scrollLeft = prev;
    }
    function editor() {
      den.classList.toggle('editing', editing);
      if (editing) {
        const pet = find('.den-pet');
        pet.className = 'den-pet';
        pet.removeAttribute('style');
      }
      find('[data-do="close"]').setAttribute('aria-label', editing ? '取消布置' : '退出房间');
      find('.den-controls').innerHTML = editing
        ? `
   <div class="den-tools">
     <div class="den-groups"><button data-group="items">家具</button><button data-group="theme">配色</button><button data-group="photo">相框</button></div>
     <button data-do="remove">收起家具</button><button data-do="undo">${icon('undo')}撤销</button>
     <button data-do="reset">恢复初始</button>
   </div>
   <div class="den-list"></div>
   <div class="den-end"><small>免费试摆，保存时兑换。收起后可再次使用。</small><button data-do="cancel">取消</button><button class="den-primary" data-do="save">保存布置</button></div>`
        : `<div class="den-actions">
     <button data-touch="pat">${icon('heart')}摸摸</button>
     <button data-touch="feed">${icon('feed')}喂虎粮</button>
     <button data-touch="play">${icon('play')}逗玩</button>
     <button class="den-primary" data-do="edit">${icon('edit')}布置房间</button>
   </div>`;
      if (editing) shelf();
      place();
      balances();
    }
    function wander(x, y) {
      if (editing) return;
      const pet = find('.den-pet');
      if (pet.classList.contains('resting')) say('我下来啦！');
      pet.className = 'den-pet';
      pet.style.left = clamp(x, 74, 826) / 9 + '%';
      pet.style.top = clamp(y, 360, 478) / 5 + '%';
      clearTimeout(busy);
      pet.classList.add('walking');
      busy = setTimeout(() => pet.classList.remove('walking'), 1400);
    }
    function refresh(message) {
      if (!den.open) return;
      if (message) say(message);
      if (!editing && version !== (info().room?.version || 0)) {
        load();
        place();
      }
      if (!editing) find('.den-pet').innerHTML = info().sprite();
      balances();
    }
    function open() {
      if (den.open) return;
      session++;
      editing = false;
      saving = false;
      photos = window.QiaoPet.portraits?.() || [];
      load();
      den.innerHTML = `<div class="den-head">
    <div class="den-brand">${icon('home')}<h2 id="denTitle">乔乔猫的房间</h2></div>
    <span class="den-owner"></span><span class="den-sync"></span>
    <span class="den-food">${icon('feed')}虎粮 <b></b></span>
    <button data-do="close" aria-label="退出房间">${icon('close')}</button>
   </div>
   <div class="den-stage">${landscape()}<div class="den-layer"></div><button class="den-pet" aria-label="摸摸房间里的宠物">${info().sprite()}</button></div>
   <div class="den-line"><time></time><span class="den-say" role="status"></span></div>
   <div class="den-controls"></div>`;
      time();
      editor();
      say('欢迎回家！点点地板、沙发或猫爬架，我就过去。');
      den.showModal();
      den.scrollTop = 0;
      walk = setInterval(() => {
        if (
          !editing &&
          !document.hidden &&
          !reduce.matches &&
          !find('.den-pet').classList.contains('resting')
        )
          wander(175 + Math.random() * 550, 396 + Math.random() * 63);
      }, 10500);
      clock = setInterval(() => {
        if (document.hidden) return;
        time();
      }, 15000);
    }
    function close() {
      if (!den.open) return;
      session++;
      clearInterval(walk);
      clearInterval(clock);
      clearTimeout(busy);
      den.close();
      den.replaceChildren();
      drag = null;
      photos = [];
      draft = null;
    }
    function cancel() {
      editing = false;
      load();
      editor();
      say('已回到保存的布置。');
      find('[data-do="edit"]').focus({ preventScroll: true });
    }
    den.addEventListener('cancel', (e) => {
      e.preventDefault();
      if (!saving) editing ? cancel() : close();
    });
    function redraw(message) {
      say(message);
      place();
      shelf();
      balances();
    }
    const hint = '拖动家具或选中后点空位，方向键可微调。';
    async function finish() {
      const ticket = session,
        cost = price();
      if (cost > info().food || saving) return;
      saving = true;
      balances();
      const ok = await save(structuredClone(draft), version, cost, chosen());
      if (ticket !== session) return;
      saving = false;
      if (!ok) {
        balances();
        return;
      }
      editing = false;
      load();
      editor();
      say(
        !info().cloud && !info().persistent
          ? '浏览器无法保存，此次布置仅在当前页面有效。'
          : cost
            ? `已保存，兑换家具用了 ${cost} 份虎粮。`
            : '布置已保存，今晚就在这里看星星吧！',
      );
      find('[data-do="edit"]').focus({ preventScroll: true });
    }
    function point(e) {
      const r = find('.den-stage').getBoundingClientRect();
      return [((e.clientX - r.left) * 900) / r.width, ((e.clientY - r.top) * 500) / r.height];
    }
    den.addEventListener('click', (e) => {
      if (saving || drag) return;
      const b = e.target.closest('button');
      if (!b && e.target.closest('.den-stage')) {
        const [x, y] = point(e);
        if (!editing) wander(x, y);
        else if (selected) {
          remember();
          draft.items[selected] = clean(selected, x, y);
          position(find('.picked'), selected);
          mark();
        }
        return;
      }
      if (!b) return;
      const d = b.dataset;
      if (d.do === 'close') return editing ? cancel() : close();
      if (!editing) {
        if (d.piece && perches[d.piece]) return perch(d.piece);
        if (d.touch || b.matches('.den-pet')) return play(d.touch || 'pat');
        if (d.do === 'edit') {
          if (!info().supported) return say('当前服务器还未启用房间存档，可以先陪宠物玩。');
          load();
          editing = true;
          editor();
          say(hint);
          find('[data-group="items"]').focus({ preventScroll: true });
        }
        return;
      }
      if (d.do === 'cancel') return cancel();
      if (d.do === 'save') return finish();
      if (d.group) {
        group = d.group;
        find('.den-list').scrollLeft = 0;
        shelf();
        say(
          group === 'photo'
            ? '从作品展挑一张，收藏的照片排在前面。'
            : group === 'theme'
              ? '挑一个喜欢的房间颜色吧。'
              : hint,
        );
        return;
      }
      if (d.piece) {
        selected = d.piece;
        mark();
        shelf();
        say(furniture[selected].name + ' · ' + hint);
        return;
      }
      if (d.do === 'undo') {
        if (!undo.length) return;
        draft = undo.pop();
        selected = null;
      } else if (d.do === 'reset') {
        remember();
        draft = initial();
        selected = null;
      } else if (d.do === 'remove' && selected) {
        remember();
        delete draft.items[selected];
        selected = null;
      } else if (d.item) {
        selected = d.item;
        if (!draft.items[selected]) {
          remember();
          draft.items[selected] = [...furniture[selected].point];
        }
      } else if (d.wall) {
        remember();
        draft.theme = d.wall;
      } else if (d.photo) {
        remember();
        draft.photo = d.photo;
        selected = 'frame';
        draft.items.frame ??= [...furniture.frame.point];
      } else return;
      redraw(
        d.photo
          ? '照片挂好啦。拖动相框可以换位置。'
          : selected
            ? furniture[selected].name + ' · ' + hint
            : hint,
      );
      if (d.item || d.wall || d.photo)
        find(
          '[data-' +
            (d.item ? 'item' : d.wall ? 'wall' : 'photo') +
            '="' +
            (d.item || d.wall || d.photo) +
            '"]',
        ).focus({ preventScroll: true });
    });
    den.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-piece]');
      if (!b || !editing || saving || drag || !e.isPrimary || e.button !== 0) return;
      const id = b.dataset.piece;
      selected = id;
      mark();
      b.setPointerCapture(e.pointerId);
      drag = { id, b, pointer: e.pointerId, origin: point(e), start: draft.items[id], moved: false };
    });
    den.addEventListener('pointermove', (e) => {
      if (drag?.pointer !== e.pointerId) return;
      const { id, b, origin, start } = drag;
      const [x, y] = point(e),
        dx = x - origin[0],
        dy = y - origin[1];
      if (!drag.moved) {
        if (Math.hypot(dx, dy) < 4) return;
        remember();
        drag.moved = true;
      }
      draft.items[id] = clean(id, start[0] + dx, start[1] + dy);
      position(b, id);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
      den.addEventListener(type, (e) => {
        if (drag?.pointer !== e.pointerId) return;
        if (drag.moved && type === 'pointercancel') {
          draft = undo.pop();
          position(drag.b, drag.id);
        }
        drag = null;
        mark();
        shelf();
      });
    den.addEventListener('keydown', (e) => {
      const id = e.target.closest('[data-piece]')?.dataset.piece;
      if (
        !editing ||
        saving ||
        drag ||
        !id ||
        !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
      )
        return;
      e.preventDefault();
      selected = id;
      const [x, y] = draft.items[id],
        delta = e.shiftKey ? 16 : 4;
      if (!e.repeat) remember();
      draft.items[id] = clean(
        id,
        x + ({ ArrowLeft: -delta, ArrowRight: delta }[e.key] || 0),
        y + ({ ArrowUp: -delta, ArrowDown: delta }[e.key] || 0),
      );
      position(e.target, id);
      mark();
      shelf();
    });
    document.addEventListener('visibilitychange', () => {
      if (den.open && !document.hidden) time();
    });
    return {
      open,
      close,
      refresh,
      bounce() {
        if (den.open && !reduce.matches)
          find('.den-pet svg')?.animate(
            [{ translate: '0 0' }, { translate: '0 -15%' }, { translate: '0 0' }],
            { duration: 420 },
          );
      },
    };
  };
})();
