/* GEMINI 0609 · 双面舞台 / 应援 / 护照 / 软软 / 便利店 / 四格 / 小卡 */
(() => {
  'use strict';
  const XW = window.XW, photos=window.XiaoweiPhotoQuality;
  const integer = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : 0);
  const unique = (list, check) =>
    Array.isArray(list) ? [...new Set(list.filter((v) => Number.isSafeInteger(v) && check(v)))] : [];
  const buckets = (list, n) => unique(list, (i) => i >= 0 && i < n);
  const datesOf = (list) => unique(list, (d) => d >= 0 && d < 1000000).sort((a, b) => a - b);

  const pics = {
      1: '/stars/xiaowei/assets/wei-01.webp',
      2: '/stars/xiaowei/assets/wei-02.webp',
      3: '/stars/xiaowei/assets/wei-03.webp',
      4: '/stars/xiaowei/assets/wei-04.webp',
      5: '/stars/xiaowei/assets/wei-05.webp',
      6: '/stars/xiaowei/assets/wei-06.webp',
      8: '/stars/xiaowei/assets/wei-08.webp',
      9: '/stars/xiaowei/assets/wei-09.webp',
      10: '/stars/xiaowei/assets/wei-10.webp',
      13: '/stars/xiaowei/assets/wei-13.webp',
    },
    $ = (s) => document.querySelector(s),
    order = [8, 2, 1, 3, 5, 9, 13, 10, 4, 6],
    titles = [
      '晴日蓝裙',
      '午后甜点',
      '晚风街角',
      '冬日限定',
      '红墙白纱',
      '灯下红幕',
      '猫咪来信',
      '粉色闪光',
      '夜间花园',
      '街头日光',
    ];
  let n = 0,
    k = 0;
  const looks = [
    null,
    '/stars/xiaowei/assets/look-01.webp',
    '/stars/xiaowei/assets/look-02.webp',
    '/stars/xiaowei/assets/look-03.webp',
    '/stars/xiaowei/assets/look-04.webp',
    '/stars/xiaowei/assets/look-05.webp',
    '/stars/xiaowei/assets/look-06.webp',
    '/stars/xiaowei/assets/look-07.webp',
    '/stars/xiaowei/assets/look-08.webp',
    '/stars/xiaowei/assets/look-09.webp',
    '/stars/xiaowei/assets/look-10.webp',
    '/stars/xiaowei/assets/look-11.webp',
    '/stars/xiaowei/assets/look-12.webp',
    '/stars/xiaowei/assets/look-13.webp',
    '/stars/xiaowei/assets/look-14.webp',
    '/stars/xiaowei/assets/look-15.webp',
    '/stars/xiaowei/assets/look-16.webp',
    '/stars/xiaowei/assets/look-17.webp',
    '/stars/xiaowei/assets/look-18.webp',
    '/stars/xiaowei/assets/look-19.webp',
    '/stars/xiaowei/assets/look-20.webp',
    '/stars/xiaowei/assets/look-21.webp',
    '/stars/xiaowei/assets/look-22.webp',
    '/stars/xiaowei/assets/look-23.webp',
    '/stars/xiaowei/assets/look-24.webp',
    '/stars/xiaowei/assets/look-25.webp',
    '/stars/xiaowei/assets/look-26.webp',
    '/stars/xiaowei/assets/look-27.webp',
    '/stars/xiaowei/assets/look-28.webp',
    '/stars/xiaowei/assets/look-29.webp',
    '/stars/xiaowei/assets/look-30.webp',
    '/stars/xiaowei/assets/look-31.webp',
    '/stars/xiaowei/assets/look-32.webp',
    '/stars/xiaowei/assets/look-33.webp',
    '/stars/xiaowei/assets/look-34.webp',
    '/stars/xiaowei/assets/look-35.webp',
    '/stars/xiaowei/assets/look-36.webp',
    '/stars/xiaowei/assets/look-37.webp',
    '/stars/xiaowei/assets/look-38.webp',
    '/stars/xiaowei/assets/look-39.webp',
    '/stars/xiaowei/assets/look-40.webp',
    '/stars/xiaowei/assets/look-41.webp',
    '/stars/xiaowei/assets/look-42.webp',
    '/stars/xiaowei/assets/look-43.webp',
    '/stars/xiaowei/assets/look-44.webp',
    '/stars/xiaowei/assets/look-45.webp',
    '/stars/xiaowei/assets/look-46.webp',
    '/stars/xiaowei/assets/look-47.webp',
    '/stars/xiaowei/assets/look-48.webp',
    '/stars/xiaowei/assets/look-49.webp',
  ];
  const names11 =
    '蓝焰喷泉 宝石面纱 红缨夜游 霓虹糖果 白羽回眸 和软软贴贴 暖灯微笑 木色午后 碧水晴光 后台来信 山间晴空 银灰肖像 回眸一笑 冷调定格 侧影花絮 旋转木马 林荫冰饮 红白冬日 雪绒耳朵 草莓奶霜 粉雾香氛 暮色游园 撞色节拍 夜花园 路灯下 粉桃笑意 绿荫浅笑 薄荷街角 星月发夹 灰帽晚风 夜色邀约 林荫回首 树下花絮 藏蓝条纹 玫瑰耳畔 窗边红玫瑰 午后格影 回望红花 暖阳剪影 黑兔星夜 眨眼心愿 红缨灯火 甜甜圈乐园 金色侧光 晴日粉绿 夏日招呼 白兔阶梯 彩条发梢 粉色双尾'.split(
      ' ',
    );
  const series11 = [
    [20, 19, 18, 16, 7, 8, 26, 27, 41, 47, 6],
    [17, 11, 23, 4, 9, 28, 32, 33, 43, 45, 46, 48, 49],
    [2, 5, 24, 22, 10, 35, 36, 37, 38, 39, 44],
    [1, 21, 3, 25, 12, 13, 14, 15, 29, 30, 31, 34, 40, 42],
    [4, 1, 20, 2],
  ];
  const pairs11 = [
    [
      [20, 19],
      [16, 18],
      [7, 8],
    ],
    [
      [17, 11],
      [23, 4],
      [17, 9],
    ],
    [
      [5, 2],
      [22, 24],
      [10, 2],
    ],
    [
      [21, 1],
      [3, 25],
      [13, 14],
    ],
    [
      [4, 1],
      [20, 2],
      [17, 3],
    ],
  ];
  const focus11 = { 1: 66, 5: 62, 8: 59, 10: 42, 16: 60, 23: 59 };
  const vertical11 = { 9: 76, 11: 66, 10: 38, 8: 26, 7: 28, 2: 27, 5: 25, 23: 26 };
  let edit11 = 0;
  const embedMode=new URLSearchParams(location.search).get('mode');
  function cover(step) {
    const list = pairs11[edit11];
    n = (n + step + list.length) % list.length;
    const pair = list[n],
      tw = $('#twins');
    if (embedMode && embedMode!=='cheer')return;
    if (!embedMode && tw.dataset.pair !== pair.join('-')) {
      tw.dataset.pair = pair.join('-');
      pair.forEach((id, i) => {
        const image = $(i ? '#night' : '#sugar'),
          url = looks[id],
          side = i ? 'sideB' : 'sideA';
        const paint = () => {
          if (tw.dataset.pair !== pair.join('-')) return;
          if (
            image.complete &&
            image.naturalWidth &&
            image.getAttribute('src') !== url &&
            !XW.reduced.matches
          ) {
            const old = image.cloneNode(false);
            old.removeAttribute('id');
            old.alt = '';
            old.classList.add('afterimage');
            old.setAttribute('aria-hidden', 'true');
            tw.querySelector('.afterimage.' + side)?.remove();
            tw.insertBefore(old, $('#line'));
            const fade = XW.animate(old, [{ opacity: 1 }, { opacity: 0 }], 480);
            if (fade) fade.onfinish = fade.oncancel = () => old.remove();
            else old.remove();
          }
          image.classList.add(side);
          image.classList.toggle('poolLook', id === 9 || id === 11);
          image.src = url;
          image.alt = names11[id - 1];
          image.style.objectPosition = (focus11[id] || 50) + '% ' + (vertical11[id] || 20) + '%';
        };
        if (!image.hasAttribute('src')) paint();
        else if (image.getAttribute('src') !== url) {
          const next = new Image();
          next.fetchPriority = 'high';
          next.onload = () =>
            next.decode
              ? next
                  .decode()
                  .catch(() => {})
                  .then(paint)
              : paint();
          next.onerror = () => {
            if (tw.dataset.pair === pair.join('-')) $('#count').textContent = '写真未能加载，请切换重试';
          };
          next.src = url;
        }
      });
    }
    const id = pair[+$('#split').value >= 50 ? 0 : 1];
    if ($('#cover').dataset.look !== String(id)) {
      $('#cover').dataset.look = id;
      if(embedMode)$('#cover').dataset.source=looks[id];
      else $('#cover').src = looks[id];
      $('#count').textContent = '0' + (n + 1) + ' / 03　' + names11[id - 1];
    }
  }
  $('#prev').onclick = () => cover(-1);
  $('#next').onclick = () => cover(1);
  document.querySelectorAll('[data-p]').forEach(i=>{i.loading='lazy';if(i.closest('.stack'))photos.tile(i,pics[i.dataset.p]);else i.src=pics[i.dataset.p]});

  const original11 = order.map((id, i) => ({ src: pics[id], title: titles[i] }));
  function look11(id) {
    return { id, src: looks[id], title: names11[id - 1] };
  }
  let gallery11 = original11;
  function show(j, items = gallery11) {
    gallery11 = items;
    k = (j + items.length) % items.length;
    XW.enter($('#full'));
    $('#full').src = items[k].src;
    $('#full').alt = items[k].title;
    $('#caption').textContent = k + 1 + ' / ' + items.length + '　' + items[k].title;
    let d = $('#galleryViewer');
    if (!d.open) d.showModal();
  }
  function edition11(index) {
    if(embedMode)return;
    const items = index === 4 ? original11 : series11[index].map(look11);
    const grid = $('#book .grid');
    grid.replaceChildren();
    XW.enter(grid);
    [...$('#editions').children].forEach((b, i) => b.setAttribute('aria-pressed', i === index));
    items.forEach(({ id, src, title }, i) => {
      let b = document.createElement('button');
      b.className = 'photo' + (id === 6 ? ' wide' : '');
      b.innerHTML =
        '<img loading="lazy" alt=""><span><b>' + String(i + 1).padStart(2, '0') + '</b>' + title + '</span>';
      b.firstChild.loading='lazy';
      b.firstChild.src = src;
      b.onclick = () => show(i, items);
      grid.append(b);
    });
  }
  $('#still').onclick = () => show(4, original11);
  $('#close').onclick = () => $('#galleryViewer').close();
  $('#forward').onclick = () => show(k + 1);
  $('#back').onclick = () => show(k - 1);
  document.onkeydown = (e) => {
    if (
      /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) ||
      !$('#concert').hidden ||
      $('#booklet').open ||
      $('#catDialog').open
    )
      return;
    if ($('.pearl[open]')) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      let d = e.key === 'ArrowRight' ? 1 : -1;
      if ($('#galleryViewer').open) show(k + d);
      else if (!$('#wonderland').hidden) cover(d);
    }
  };
  document.querySelectorAll('.bioBtn').forEach((b) => (b.onclick = () => $('#profile').showModal()));
  document.querySelectorAll('.x').forEach((b) => (b.onclick = () => b.closest('dialog').close()));
  (() => {
    const concert = $('#concert'),
      sea = $('#sea'),
      dust = $('#dust'),
      ctx = sea.getContext('2d'),
      pen = dust.getContext('2d'),
      reduce = XW.reduced,
      toggle = $('#trailToggle');
    let w,
      h,
      sticks = [],
      start,
      origin,
      frame,
      prior,
      particles = [],
      tailFrame,
      trail = XW.get('xw:star-trail', true),
      enabled = trail && !reduce.matches,
      last;
    let concertMotion = XW.get('xw:concert-motion', null),
      lastFocus = null;
    function stillLight() {
      return concertMotion === null ? reduce.matches : !concertMotion;
    }
    function setLight() {
      const paused = stillLight();
      $('#concertMotionToggle').textContent = paused ? '开启动效' : '暂停动效';
      $('#concertMotionToggle').setAttribute('aria-pressed', String(!paused));
      concert.classList.toggle('paused', paused);
      if (!concert.hidden) {
        if (running14) playback14();
        cancelAnimationFrame(frame);
        if (!concert.classList.contains('freeze14')) paint(performance.now());
      }
    }
    $('#concertMotionToggle').onclick = () => {
      concertMotion = stillLight();
      XW.set('xw:concert-motion', concertMotion);
      setLight();
    };
    setLight();

    const sprites = ['#ff519f', '#fff3fb', '#ff99cd'].map((color) => {
      const c = document.createElement('canvas');
      c.width = 80;
      c.height = 120;
      const g = c.getContext('2d');
      const glow = g.createRadialGradient(40, 35, 2, 40, 35, 37);
      glow.addColorStop(0, color);
      glow.addColorStop(0.35, color + '6a');
      glow.addColorStop(1, color + '00');
      g.fillStyle = glow;
      g.fillRect(0, 0, 80, 80);
      g.fillStyle = '#361534';
      g.fillRect(37, 56, 6, 50);
      g.lineCap = 'round';
      g.lineWidth = 10;
      g.strokeStyle = color;
      g.beginPath();
      g.moveTo(40, 13);
      g.lineTo(40, 59);
      g.stroke();
      g.lineWidth = 4;
      g.strokeStyle = 'white';
      g.stroke();
      return c;
    });
    function fit(c, g) {
      let d = Math.min(1.5, devicePixelRatio);
      c.width = w * d;
      c.height = h * d;
      g.setTransform(d, 0, 0, d, 0, 0);
    }
    function size() {
      w = innerWidth;
      h = innerHeight;
      fit(dust, pen);
      particles = [];
      last = null;
      if (concert.hidden) return;
      fit(sea, ctx);
      fit(sky, sc);
      sticks = [];
      for (let r = 0; r < 16; r++) {
        let z = r / 15,
          s = (0.085 + z * z * 0.54) * Math.min(1.3, h / 820),
          gap = 4 + z * 16;
        for (let x = -40; x < w + 45; x += gap) {
          let a = x + Math.random() * gap;
          sticks.push({
            x: a,
            y: h * (0.71 + 0.365 * z - 0.135 * Math.pow((2 * a) / w - 1, 2) + 0.025 * Math.random()),
            s,
            p: Math.random() * 6.28,
            c: sprites[Math.floor(Math.random() * 3)],
          });
        }
      }
      if (stillLight()) paint(performance.now());
    }
    function paint(now) {
      let t = (now - start) / 1000;
      if (stillLight()) t = 3;
      ctx.clearRect(0, 0, w, h);
      drawSky(now);
      live14(now);
      for (let b of sticks) {
        let delay = Math.abs(b.x / w - origin) * 1.24 + (1 - b.y / h) * 0.65,
          dt = t - delay;
        let lit = Math.min(1, Math.max(0, dt * 5)),
          pulse = Math.exp(-Math.pow((dt - 0.28) * 4, 2)),
          angle = 0.38 * Math.sin(t * 2.3 + (b.x / w) * 8) + 0.25 * Math.sin(b.p + t * 1.4);
        let s = b.s * (1 + pulse * 0.5);
        ctx.globalAlpha = 0.065 + lit * (0.54 + 0.22 * Math.sin(t * 2 + b.p));
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(chain14 >= 30 ? 0.55 * Math.sin(now * 0.006 + (b.x / w) * 4) : angle);
        ctx.drawImage(paints14[((b.p * 10) | 0) % 3], -40 * s, -100 * s, 80 * s, 120 * s);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      if (!stillLight() && !concert.hidden && !document.hidden) frame = requestAnimationFrame(paint);
    }
    function wave(e) {
      origin = e.detail ? e.clientX / w : 0.5;
      let time = performance.now();
      if (!start || time - start > 1550) start = time;
      cancelAnimationFrame(frame);
      paint(time);
    }
    const local = !XW.native,
      counterKey = 'xw:upstream-cheers',
      endpoint = '/api/xiaowei/cheers',
      details = $('#details');
    let disconnected = false;
    let total = null,
      hideTimer,
      temp = false;
    function renderTotal(value) {
      if (Number.isSafeInteger(value) && value >= 0) total = Math.max(total || 0, value);
      const label = total === null ? '—' : total.toLocaleString('en-US');
      $('#total').textContent = label;
      $('#total').classList.toggle('long', label.length > 8);
      $('#details small').textContent = concert.classList.contains('stats') ? '返回现场 ‹' : '应援总数 ↗';
      $('#num').textContent = label;
      $('#scope').textContent = local ? (temp ? '本次预览' : '本机累计') : statusText();
    }
    function feedback(s) {
      clearTimeout(hideTimer);
      let el = document.createElement('span');
      el.textContent = s;
      $('#feedback').replaceChildren(el);
      hideTimer = setTimeout(() => $('#feedback').replaceChildren(), 1500);
    }

    // A tap is immediate. The global number advances only after the server has confirmed it.
    // Keep the same operation ID on a retry, including a reload after an interrupted request.
    const journal = 'xw:cheer-pending:',
      outbox = [];
    let sending = false,
      updateTimer,
      sendAfter = 0,
      failures = 0;
    function rememberBatch(b) {
      try {
        localStorage.setItem(journal + b.request_id, JSON.stringify(b));
      } catch {}
    }
    function dropBatch(b) {
      try {
        localStorage.removeItem(journal + b.request_id);
      } catch {}
    }
    function statusText() {
      return disconnected ? '网络波动 · 待同步' : outbox.length ? '全站累计 · 同步中' : '全站累计';
    }
    function schedule() {
      clearTimeout(updateTimer);
      if (!outbox.length || sending || navigator.onLine === false) return;
      const wait = sendAfter - Date.now();
      if (wait < 1) transmit();
      else updateTimer = setTimeout(transmit, wait);
    }
    async function transmit() {
      if (!outbox.length || sending) return;
      const b = outbox[0];
      b.sealed = true;
      rememberBatch(b);
      sending = true;
      sendAfter = Date.now() + 650;
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'X-XW-Cheer': '1', 'X-Visitor-Token': XW.token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ request_id: b.request_id, count: b.count }),
          signal: XW.signal(11000),
          cache: 'no-store',
          keepalive: true,
        });
        if ([400, 401, 403].includes(response.status)) {
          dropBatch(b);
          outbox.shift();
          feedback('应援未能确认，请刷新后再试');
          throw Error();
        }
        if (response.status === 429) sendAfter = Date.now() + 30000;
        const result = await response.json();
        if (!response.ok || !Number.isSafeInteger(result.total)) throw Error();
        dropBatch(b);
        outbox.shift();
        disconnected = false;
        failures = 0;
        renderTotal(result.total);
      } catch {
        disconnected = true;
        failures++;
        sendAfter = Math.max(sendAfter, Date.now() + Math.min(60000, 1000 * 2 ** Math.min(failures, 6)));
        renderTotal(total);
      } finally {
        sending = false;
        schedule();
      }
    }
    function restoreQueue() {
      if (local) return;
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (!k?.startsWith(journal)) continue;
          const b = XW.get(k, null);
          if (
            !b ||
            b.at < Date.now() - 3600000 ||
            !Number.isSafeInteger(b.at) ||
            k !== journal + b.request_id ||
            !/^[a-f0-9-]{36}$/i.test(b.request_id) ||
            !Number.isInteger(b.count) ||
            b.count < 1 ||
            b.count > 12
          ) {
            localStorage.removeItem(k);
            continue;
          }
          // Only sealed requests can have reached the service. A second tab may retry them safely.
          if (b.sealed || Date.now() - b.at > 2000) {
            b.sealed = true;
            outbox.push(b);
          }
        }
      } catch {}
      outbox.sort((a, b) => a.at - b.at);
      schedule();
    }
    async function sync(add = false) {
      if (add) charge();
      if (local) {
        const value = Math.max(integer(XW.get(counterKey, 0)), integer(XW.get('xw-light-v5', 0)));
        if (add) temp = !XW.set(counterKey, value + 1);
        renderTotal(value + (add ? 1 : 0));
        return;
      }
      if (add) {
        let b = outbox.at(-1);
        if (!b || b.sealed || b.count >= 12 || Date.now() - b.at > 650) {
          b = { request_id: XW.uuid(), at: Date.now(), count: 0, sealed: false };
          outbox.push(b);
        }
        b.count++;
        rememberBatch(b);
        disconnected = navigator.onLine === false || failures > 0;
        renderTotal(total);
        schedule();
        return;
      }
      try {
        const r = await fetch(endpoint, { cache: 'no-store', signal: XW.signal(9000) });
        const d = await r.json();
        if (!r.ok || !Number.isSafeInteger(d.total)) throw Error();
        disconnected = failures > 0;
        renderTotal(d.total);
      } catch {
        disconnected = true;
        renderTotal(total);
      }
    }
    addEventListener('online', () => {
      if (!local) {
        sendAfter = 0;
        schedule();
        if (!concert.hidden) sync();
      }
    });
    addEventListener('pagehide', () => {
      if (!local && outbox.length) {
        for (const b of outbox) {
          b.sealed = true;
          rememberBatch(b);
        }
        if (!sending) transmit();
      }
    });
    restoreQueue();

    function stats(on) {
      cancelInput14();
      details.setAttribute('aria-expanded', String(on));
      concert.classList.toggle('stats', on);
      $('#countPage').hidden = !on;
      $('#waveText').textContent = on ? '为小唯应援' : '再来一波';
      renderTotal(total);
      if (on) sync();
    }
    details.onclick = () => stats(!concert.classList.contains('stats'));
    function cheer(e) {
      hit14(e);
      wave(e);
      sync(true);
    }
    setInterval(() => {
      if (!concert.hidden && !document.hidden && !local) sync();
    }, 4000);
    addEventListener('storage', (e) => {
      if (local && e.key === counterKey) sync();
    });

    $('#cheer').onclick = (e) => {
      if (!concert.hidden) return;
      lastFocus = document.activeElement;
      prior = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      $('#portrait').fetchPriority='high';
      const src=$('#cover').dataset.source||$('#cover').src;
      window.XiaoweiPhotoQuality.apply($('#portrait'),src,{hd:true});
      $('#portrait').src=src;
      $('#portrait').style.objectPosition = '';
      concert.hidden = false;
      $('#ruan14').replaceChildren('♛', kitty.querySelector('svg').cloneNode(true));
      document.body.classList.add('cheering');
      document.querySelectorAll('#mast,main,#foot,.walker,#petMenu,#skip').forEach((x) => (x.inert = true));
      size();
      stats(false);
      if(e.isTrusted) cheer(e);
      $('#leave').focus({ preventScroll: true });
    };
    function exit() {
      reset14();
      start = 0;
      bloomAt = -1e5;
      concert.classList.remove('bloom');
      clearTimeout(finish);
      bar();
      concert.hidden = true;
      document.body.classList.remove('cheering');
      cancelAnimationFrame(frame);
      document.body.style.overflow = prior;
      document.querySelectorAll('#mast,main,#foot,.walker,#petMenu,#skip').forEach((x) => (x.inert = false));
      (lastFocus?.isConnected ? lastFocus : $('#cheer')).focus({ preventScroll: true });
    }
    document.addEventListener('xw:navigate', () => {
      if (!concert.hidden) exit();
    });
    document.addEventListener('visibilitychange', () => {
      cancelAnimationFrame(frame);
      if (!concert.hidden) {
        if (running14) playback14();
        if (!document.hidden && !concert.classList.contains('freeze14')) paint(performance.now());
      }
    });
    $('#leave').onclick = exit;
    addEventListener('keydown', (e) => {
      if (concert.hidden || box.open) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (!panel14.hidden) help14(false);
        else if (running14) stopShow14();
        else if (concert.classList.contains('stats')) stats(false);
        else exit();
      }
      if (e.key === 'Tab') {
        const focus = [...(panel14.hidden ? concert : panel14).querySelectorAll('button')].filter(
          (b) => !b.disabled && b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden',
        );
        if (!focus.includes(document.activeElement)) {
          e.preventDefault();
          focus[0]?.focus();
          return;
        }
        if (e.shiftKey && document.activeElement === focus[0]) {
          e.preventDefault();
          focus.at(-1).focus();
        } else if (!e.shiftKey && document.activeElement === focus.at(-1)) {
          e.preventDefault();
          focus[0].focus();
        }
      }
    });

    const dustSprites = {};
    for (const color of ['#ff78b5', '#fff']) {
      for (const isStar of [false, true]) {
        const c = document.createElement('canvas');
        c.width = c.height = 36;
        const g = c.getContext('2d');
        g.shadowBlur = 7;
        g.shadowColor = '#ff4396';
        g.fillStyle = color;
        g.beginPath();
        if (isStar) {
          for (let j = 0; j < 8; j++) {
            const a = (j * Math.PI) / 4,
              l = j % 2 ? 2.5 : 9;
            g.lineTo(18 + Math.cos(a) * l, 18 + Math.sin(a) * l);
          }
        } else g.arc(18, 18, 5, 0, Math.PI * 2);
        g.fill();
        dustSprites[color + (isStar ? ':s' : ':d')] = c;
      }
    }
    function animate(t) {
      pen.clearRect(0, 0, w, h);
      if (document.hidden) {
        tailFrame = 0;
        return;
      }
      particles = particles.filter((b) => t - b.t < 460);
      for (let b of particles) {
        let q = Math.max(0, (t - b.t) / 460),
          r = b.r * (1 - q);
        if (r <= 0.1) continue;
        pen.globalAlpha = 0.87 * (1 - q);
        let x = b.x + b.dx * q,
          y = b.y + q * 16;
        const sprite = dustSprites[b.color + (b.star ? ':s' : ':d')];
        const sz = r * (b.star ? 4 : 7.2);
        pen.drawImage(sprite, x - sz / 2, y - sz / 2, sz, sz);
      }
      pen.globalAlpha = 1;
      tailFrame = particles.length ? requestAnimationFrame(animate) : 0;
    }
    function label() {
      toggle.textContent = '星光拖尾 · ' + (enabled ? '开' : '关');
      toggle.setAttribute('aria-pressed', enabled);
    }
    toggle.onclick = () => {
      trail = !enabled;
      enabled = trail;
      if (trail && reduce.matches) $('#motionToggle').click();
      XW.set('xw:star-trail', trail);
      last = null;
      label();
    };
    label();
    addEventListener('pointermove', (e) => {
      if (!concert.hidden || e.pointerType !== 'mouse' || !enabled || e.target.closest('textarea,dialog')) {
        last = null;
        return;
      }
      let x = e.clientX,
        y = e.clientY,
        t = performance.now();
      if (!last || t - last.t > 90) last = { x, y, t };
      let n = Math.min(15, Math.ceil(Math.hypot(x - last.x, y - last.y) / 7));
      for (let i = 0; i < n; i++) {
        let star = Math.random() < 0.24;
        particles.push({
          x: last.x + ((x - last.x) * i) / n,
          y: last.y + ((y - last.y) * i) / n,
          t,
          dx: Math.random() * 18 - 9,
          r: star ? 5 + Math.random() * 4 : 1 + Math.random() * 2,
          star,
          color: Math.random() < 0.5 ? '#ff78b5' : '#fff',
        });
      }
      last = { x, y, t };
      if (particles.length > 85) particles.splice(0, particles.length - 85);
      if (!tailFrame) tailFrame = requestAnimationFrame(animate);
    });
    addEventListener('resize', size);
    size();
    reduce.addEventListener('change', () => {
      enabled = trail && !reduce.matches;
      label();
      setLight();
    });
    const box = $('#booklet'),
      inside = $('#inside');
    const get = (key, fallback) => XW.get('gemini.' + key, fallback);
    const save = (key, value) => XW.set('gemini.' + key, value);
    const cloud = () => window.XiaoweiCloud;
    const cloudReady = () => Boolean(cloud()?.isActive());
    const cloudTip = (scope) => (typeof cloud()?.renderInlineTip === 'function' ? cloud().renderInlineTip(scope) : '');
    const cloudGuard = () => {
      const c = cloud();
      if (!c) return false;
      if (c.needsChoice()) {
        c.promptChoice();
        return true;
      }
      if (c.isBlocked()) {
        notify10('云存档同步中，请稍候再试');
        return true;
      }
      return false;
    };

    function openBook(name, content) {
      $('#heading').textContent = name;
      inside.innerHTML = content;
      if (!box.open) box.showModal();
      box.scrollTop = 0;
    }
    function theme(s) {
      document.body.classList.toggle('sweet', s);
      n = 0;
      cover(0);
    }
    const flip = $('#flip');
    flip.onpointermove = (e) => {
      if (reduce.matches || flip.classList.contains('flipped')) return;
      let r = flip.getBoundingClientRect(),
        x = (e.clientX - r.left) / r.width,
        y = (e.clientY - r.top) / r.height;
      flip.style.cssText =
        '--rx:' +
        (0.5 - y) * 26 +
        'deg;--ry:' +
        (x - 0.5) * 27 +
        'deg;--light:' +
        x * 100 +
        '% ' +
        y * 100 +
        '%';
    };
    flip.onpointerleave = () => (flip.style.cssText = '');
    let energy = integer(get('energy', 0));
    let bloomAt = -1e5,
      sky = $('#sky'),
      sc = sky.getContext('2d'),
      finish;
    function bar() {
      let v = energy % 100;
      $('#power').textContent = '能量 ' + v + ' / 100';
      $('#arc').style.strokeDasharray = '100';
      $('#arc').style.strokeDashoffset = 100 - v;
      $('#wave').setAttribute('aria-label', '点亮应援棒，能量 ' + v + ' / 100');
    }
    bar();
    function charge() {
      energy = Math.max(energy, integer(get('energy', 0))) + 1;
      save('energy', energy);
      bar();
      if (concert.hidden || running14) return;
      if (energy % 609 === 0) {
        show14();
        return;
      }
      if (energy % 100 === 0) {
        feedback('双子星光 ✦ 能量满格');
        fire();
        $('#arc').style.strokeDashoffset = 0;
        $('#power').textContent = '100 / 100 ✦';
      }
    }
    function fire() {
      if (concert.hidden) {
        if (!stillLight()) $('#clock').animate([{ opacity: 0.4 }, { opacity: 1 }], 800);
        return;
      }
      bloomAt = performance.now();
      concert.classList.add('bloom');
      clearTimeout(finish);
      if (stillLight()) drawSky(bloomAt + 2400);
      finish = setTimeout(() => {
        concert.classList.remove('bloom');
        bar();
        if (stillLight()) drawSky(bloomAt + 6000);
      }, 5200);
    }
    let chain14 = 0,
      stamp14 = 0,
      comboTimer14,
      hold14,
      shakeOn14 = false,
      lastShake14 = 0,
      liveCards = () => [],
      running14 = false,
      showStart14 = 0,
      showTimer14;
    const panel14 = $('#helpPanel14'),
      stage14 = $('#show14'),
      wand14 = $('#wave'),
      colors14 = [
        ['双子渐变', '#ff66c4', '#95a3ff'],
        ['樱花粉', '#ff479d', '#ffb6d1'],
        ['冰晶蓝', '#4baaff', '#9afaff'],
        ['梦幻紫', '#ac75ff', '#debfff'],
        ['月光银', '#e3ebff', '#fffad9'],
      ];
    let paints14 = sprites,
      shade14 = integer(get('shade14', 0)) % colors14.length,
      scene14 = 0,
      sparks14 = [],
      trail14 = [],
      down14 = new Map(),
      multi14 = false;
    function tint14() {
      const [name, a, b] = colors14[shade14];
      $('#color14').textContent = name;
      concert.style.setProperty('--a14', a);
      concert.style.setProperty('--b14', b);
      const stops = $('#glass').querySelectorAll('stop');
      stops[1].setAttribute('stop-color', b);
      stops[2].setAttribute('stop-color', a);
      stops[3].setAttribute('stop-color', b);
      paints14 = [a, b, '#fff3fe'].map((color) => {
        const c = document.createElement('canvas');
        c.width = 80;
        c.height = 120;
        const g = c.getContext('2d');
        g.drawImage(sprites[1], 0, 0);
        g.globalCompositeOperation = 'source-in';
        g.fillStyle = color;
        g.fillRect(0, 0, 80, 120);
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = 'white';
        g.fillRect(38, 12, 4, 47);
        return c;
      });
      if (!concert.hidden && stillLight()) paint(performance.now());
    }
    tint14();
    $('#color14').onclick = () => {
      shade14 = (shade14 + 1) % colors14.length;
      save('shade14', shade14);
      tint14();
    };
    $('#scene14').onclick = () => {
      const pic = $('#portrait'),
        ids = [20, 2, 29, 3, 18, 43, 1, 41];
      let id = ids[scene14++ % ids.length];
      if (pic.getAttribute('src') === looks[id] || pic.src === new URL(looks[id], document.baseURI).href)
        id = ids[scene14++ % ids.length];
      pic.src = looks[id];
      pic.style.objectPosition = '50% ' + (vertical11[id] || 20) + '%';
      if (!stillLight()) pic.animate([{ opacity: 0.05 }, { opacity: 0.94 }], 650);
    };
    function help14(on) {
      cancelInput14();
      panel14.hidden = !on;
      $('#help14').setAttribute('aria-expanded', String(on));
      for (const el of concert.children) if (el !== panel14) el.inert = on;
      (on ? $('#closeHelp14') : $('#help14')).focus({ preventScroll: true });
    }
    $('#help14').onclick = () => help14(true);
    $('#closeHelp14').onclick = () => help14(false);
    $('#shine14').onclick = () => {
      help14(false);
      stats(false);
      feedback('双子星光 ✦');
      fire();
    };
    function pop14(x, y, kind = 'spark') {
      if (stillLight()) return;
      sparks14.push({
        x,
        y,
        kind,
        time: performance.now(),
        color: colors14[shade14][1 + Math.floor(Math.random() * 2)],
      });
      if (sparks14.length > 16) sparks14.shift();
    }
    function clearChain14() {
      chain14 = 0;
      $('#combo14').textContent = '0';
      concert.classList.remove('fever14');
      $('#streak14 i').style.width = '0';
    }
    function hit14(e) {
      const now = performance.now();
      if (now - stamp14 > 2000) clearChain14();
      stamp14 = now;
      chain14++;
      $('#combo14').textContent = chain14;
      clearTimeout(comboTimer14);
      comboTimer14 = setTimeout(clearChain14, 2000);
      const meter = $('#streak14 i');
      meter.getAnimations?.().forEach((a) => a.cancel());
      meter.style.width = '100%';
      if (!stillLight()) meter.animate([{ width: '100%' }, { width: '0%' }], 2000);
      const r = wand14.getBoundingClientRect();
      let x = e.detail ? e.clientX : w / 2,
        y = e.detail ? e.clientY : r.y;
      pop14(x, y);
      if (!stillLight()) $('#combo14').animate([{ scale: '1.3' }, { scale: '1' }], 200);
      const msg = {
        10: '星光环绕',
        30: '全场同频',
        66: '爱心雨',
        99: '聚光时刻',
        131: '我要和小唯在一起一辈子',
        520: '喜欢你，直到星河尽头',
      };
      if (chain14 === 609) show14();
      else if (msg[chain14]) {
        feedback(chain14 + ' ✦ ' + msg[chain14]);
        if (chain14 === 99) concert.classList.add('fever14');
        if (chain14 === 66) pop14(w / 2, 0, 'rain');
        if (chain14 === 131) fire();
        if (chain14 === 520)
          for (let i = 0; i < 7; i++)
            pop14(w * (0.12 + 0.126 * i), h * (0.15 + 0.27 * Math.random()), 'heart');
        if (chain14 === 10 || chain14 === 30) pop14(w * 0.5, h * 0.46, 'burst');
      } else if (chain14 < 3) feedback('✦ +1');
    }
    function endHold14() {
      clearInterval(hold14);
      hold14 = null;
      wand14.classList.remove('holding14');
    }
    function perform14(x, y) {
      if (!concert.hidden && !running14 && panel14.hidden) cheer({ detail: 1, clientX: x, clientY: y });
    }
    function heart14(path) {
      if (path.length < 12) return false;
      const xs = path.map((p) => p.x),
        ys = path.map((p) => p.y),
        l = Math.min(...xs),
        r = Math.max(...xs),
        t = Math.min(...ys),
        b = Math.max(...ys);
      if (r - l < 55 || b - t < 50 || Math.hypot(xs[0] - xs.at(-1), ys[0] - ys.at(-1)) > (r - l) * 0.48)
        return false;
      const mid = path
        .filter((p) => Math.abs((p.x - l) / (r - l) - 0.5) < 0.08)
        .map((p) => (p.y - t) / (b - t));
      return (
        Math.min(...mid) > 0.055 &&
        Math.min(...mid) < 0.5 &&
        Math.max(...mid) > 0.83 &&
        [0.25, 0.75].every((f) =>
          path.some((p) => Math.abs((p.x - l) / (r - l) - f) < 0.17 && p.y < t + (b - t) * 0.14),
        )
      );
    }
    concert.addEventListener('pointerdown', (e) => {
      if (
        running14 ||
        !panel14.hidden ||
        e.button !== 0 ||
        e.target.closest('button:not(#wave),#helpPanel14,#mix14') ||
        (concert.classList.contains('stats') && !e.target.closest('#wave'))
      )
        return;
      let point = {
        x: e.clientX,
        y: e.clientY,
        time: performance.now(),
        wand: !!e.target.closest('#wave'),
        path: [],
      };
      down14.set(e.pointerId, point);
      concert.setPointerCapture(e.pointerId);
      if (down14.size > 1) {
        multi14 = true;
        endHold14();
        return;
      }
      if (point.wand) {
        wand14.classList.add('holding14');
        hold14 = setInterval(() => {
          point.repeat = true;
          perform14(point.x, point.y);
        }, 250);
      }
    });
    concert.addEventListener('pointermove', (e) => {
      const d = down14.get(e.pointerId);
      if (!d || multi14) return;
      const p = { x: e.clientX, y: e.clientY, time: performance.now() };
      d.path.push(p);
      if (d.path.length > 600) d.path.shift();
      trail14.push(p);
      if (trail14.length > 70) trail14.shift();
      if (Math.hypot(p.x - d.x, p.y - d.y) > 25) {
        endHold14();
        wand14.style.rotate = Math.max(-38, Math.min(38, (p.x - d.x) * 0.4)) + 'deg';
      }
    });
    function release14(e) {
      const d = down14.get(e.pointerId);
      if (!d) return;
      down14.delete(e.pointerId);
      endHold14();
      wand14.style.rotate = '';
      if (e.type !== 'pointerup') {
        cancelInput14();
        return;
      }
      if (multi14) {
        if (!down14.size) {
          multi14 = false;
          perform14(w / 2, h * 0.5);
          fire();
        }
        return;
      }
      const held = !!d.repeat;
      if (!held) perform14(e.clientX, e.clientY);
      if (heart14(d.path) || (held && performance.now() - d.time > 650)) {
        pop14(w / 2, h * 0.36, 'heart');
        feedback('♡ 送给小唯');
      } else if (Math.abs(e.clientX - d.x) > 55) pop14(e.clientX, e.clientY, 'burst');
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
      concert.addEventListener(type, release14);
    wand14.onclick = (e) => {
      if (!e.detail && !running14 && panel14.hidden) cheer(e);
    };
    function cancelInput14() {
      endHold14();
      down14.clear();
      multi14 = false;
      wand14.style.rotate = '';
    }
    addEventListener('blur', cancelInput14);
    document.addEventListener('visibilitychange', cancelInput14);
    function shake14(e) {
      if (document.hidden || concert.hidden || !panel14.hidden || running14) return;
      let a = e.acceleration || e.accelerationIncludingGravity;
      if (a && Math.hypot(a.x, a.y, a.z) > 18 && performance.now() - lastShake14 > 650) {
        lastShake14 = performance.now();
        perform14(w / 2, h * 0.6);
      }
    }
    function motion14(on) {
      shakeOn14 = on;
      $('#shake14').setAttribute('aria-pressed', String(on));
      window[on ? 'addEventListener' : 'removeEventListener']('devicemotion', shake14);
      $('#shake14').textContent = on ? '关闭摇一摇' : '开启摇一摇';
    }
    $('#shake14').onclick = async () => {
      try {
        if (!window.DeviceMotionEvent || !window.isSecureContext) throw Error();
        if (
          !shakeOn14 &&
          DeviceMotionEvent.requestPermission &&
          (await DeviceMotionEvent.requestPermission()) !== 'granted'
        )
          throw Error();
        if (!concert.hidden && !panel14.hidden) motion14(!shakeOn14);
      } catch {
        $('#shake14').textContent = '未获授权或设备不支持';
      }
    };
    let frozen14 = null,
      static14 = false;
    function playback14() {
      if (!running14) return;
      if (static14) {
        if (!stillLight() && !document.hidden) {
          stopShow14();
          show14();
        }
        return;
      }
      const pause = document.hidden || stillLight();
      if (pause === (frozen14 !== null)) return;
      const now = performance.now();
      const animations = ['#ring14', '#ruan14', '#xw14', '.lyrics']
        .flatMap((q) => concert.querySelector(q).getAnimations?.() || [])
        .filter((anim) => anim.id === 'gemini-show' && anim.playState !== 'finished');
      concert.classList.toggle('freeze14', pause);
      if (pause) {
        frozen14 = now;
        clearTimeout(showTimer14);
        for (const anim of animations) anim.pause();
        if (now - showStart14 < 2500) concert.classList.add('brief14');
        if (!concert.hidden) drawSky(now);
      } else {
        showStart14 += now - frozen14;
        frozen14 = null;
        concert.classList.remove('brief14');
        for (const anim of animations) anim.play();
        showTimer14 = setTimeout(stopShow14, Math.max(0, 15000 - now + showStart14));
      }
    }
    function stopShow14() {
      clearTimeout(showTimer14);
      if (running14) {
        for (const el of concert.querySelectorAll('#ring14,#ruan14,#xw14,.lyrics'))
          el.getAnimations?.().forEach((a) => a.cancel());
        for (const el of concert.querySelectorAll('#mix14,#tools')) el.inert = false;
      }
      running14 = false;
      static14 = false;
      frozen14 = null;
      stage14.hidden = true;
      concert.classList.remove('showing14', 'freeze14', 'brief14');
      $('#demo').textContent = '✧ 609 大秀';
      $('#demo').setAttribute('aria-pressed', 'false');
      $('#ring14').replaceChildren();
      sparks14 = [];
      bar();
      if (stillLight() && !concert.hidden) drawSky(performance.now());
    }
    function reset14() {
      if (!panel14.hidden) help14(false);
      cancelInput14();
      clearTimeout(comboTimer14);
      clearChain14();
      motion14(false);
      stopShow14();
      trail14 = [];
      clearTimeout(hideTimer);
      $('#feedback').replaceChildren();
    }
    function show14() {
      if (running14 || concert.hidden) return;
      cancelInput14();
      stats(false);
      panel14.hidden = true;
      running14 = true;
      showStart14 = performance.now();
      stage14.hidden = false;
      concert.classList.add('showing14');
      $('#demo').textContent = '结束演出';
      $('#feedback').replaceChildren();
      static14 = stillLight();
      concert.classList.toggle('brief14', static14);
      $('#demo').setAttribute('aria-pressed', 'true');
      $('#demo').focus({ preventScroll: true });
      for (const el of concert.querySelectorAll('#mix14,#tools')) el.inert = true;
      clearTimeout(finish);
      concert.classList.remove('bloom');
      bloomAt = -1e5;
      clearTimeout(comboTimer14);
      clearChain14();
      trail14 = [];
      sparks14 = [];
      const owned = liveCards();
      if (!owned.length)
        for (let i = 0; i < 8; i++) {
          const star = document.createElement('i');
          star.style.setProperty('--angle', i * 45 + 'deg');
          star.textContent = i % 2 ? '✧' : '✦';
          $('#ring14').append(star);
        }
      owned.forEach((c, i) => {
        let img = new Image();
        photos.tile(img,c.src);
        img.alt = '';
        img.style.setProperty('--angle', (i * 360) / owned.length + 'deg');
        $('#ring14').append(img);
      });
      if (!stillLight()) {
        for (const [id, start, duration] of [
          ['#ring14', 2100, 5200],
          ['#ruan14', 6100, 3400],
          ['#xw14', 8700, 3100],
          ['.lyrics', 11300, 3700],
        ]) {
          const el = concert.querySelector(id);
          el.getAnimations?.().forEach((a) => a.cancel());
          const anim = el.animate(
            [
              { opacity: 0, scale: '.62' },
              { opacity: 1, scale: '1', offset: 0.24 },
              { opacity: 1, scale: '1.03', offset: 0.84 },
              { opacity: 0, scale: '1.12' },
            ],
            { delay: start, duration, easing: 'ease-in-out' },
          );
          anim.id = 'gemini-show';
        }
      } else {
        feedback('609 ✦ 我要和小唯在一起一辈子');
        drawSky(performance.now());
      }
      showTimer14 = setTimeout(stopShow14, stillLight() ? 12000 : 15000);
    }
    $('#demo').onclick = () => (running14 ? stopShow14() : show14());
    function live14(now) {
      const g = sc,
        u = Math.min(w, h),
        t = stillLight() ? 0 : now / 1000,
        s = (now - showStart14) / 1000;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 1;
      const [, a, b] = colors14[shade14];
      for (let side of [-1, 1])
        for (let j = 0; j < 3; j++) {
          let x = w * (0.5 + side * (0.48 - 0.065 * j)),
            end = x - side * w * (0.14 + 0.12 * Math.sin(t * 1.2 + j + side)),
            y = h * 0.66;
          let grad = g.createLinearGradient(x, 0, end, y);
          grad.addColorStop(0, (side === 1 ? a : b) + '87');
          grad.addColorStop(1, (side === 1 ? a : b) + '00');
          g.fillStyle = grad;
          g.globalAlpha = running14 || chain14 >= 99 ? 0.93 : 0.42;
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(end - u * 0.13, y);
          g.lineTo(end + u * 0.13, y);
          g.closePath();
          g.fill();
        }
      if (stillLight()) {
        g.restore();
        return;
      }
      function pyro(x, y, q, heart, color, small = false) {
        if (q < 0 || q >= 1) return;
        const r = (1 - Math.pow(1 - q, 3)) * (small ? 55 : u * 0.26),
          n = small ? 14 : 90;
        for (let i = 0; i < n; i++) {
          const theta = (i * 6.283) / n,
            k = heart ? 1 : 0.45 + (0.55 * (i % 7)) / 6;
          const dx = heart ? Math.sin(theta) ** 3 : Math.cos(theta) * k,
            dy = heart
              ? -(
                  13 * Math.cos(theta) -
                  5 * Math.cos(2 * theta) -
                  2 * Math.cos(3 * theta) -
                  Math.cos(4 * theta)
                ) / 16
              : Math.sin(theta) * k;
          let xx = x + r * dx,
            yy = y + r * dy + q * q * u * (small ? 0.025 : 0.12);
          g.strokeStyle = i % 3 ? color : '#fff7be';
          g.lineWidth = 1.7;
          g.globalAlpha = (1 - q) * 0.83;
          g.beginPath();
          g.moveTo(xx, yy);
          g.lineTo(xx - dx * 12 * (1 - q), yy - dy * 12 * (1 - q));
          g.stroke();
          if (i % 3 === 0) star(xx, yy, 5 * (1 - q), '#fff', 1 - q);
        }
      }
      trail14 = trail14.filter((p) => now - p.time < 400);
      for (let i = 1; i < trail14.length; i++) {
        let p = trail14[i],
          l = trail14[i - 1];
        if (p.time - l.time > 80) continue;
        g.lineWidth = (6 * i) / trail14.length;
        g.strokeStyle = a;
        g.globalAlpha = 1 - (now - p.time) / 400;
        g.beginPath();
        g.moveTo(l.x, l.y);
        g.lineTo(p.x, p.y);
        g.stroke();
        star(p.x, p.y, 5, 'white', g.globalAlpha);
      }
      sparks14 = sparks14.filter((p) => now - p.time < 3000);
      for (let p of sparks14) {
        let age = now - p.time;
        if (p.kind === 'rain') {
          g.fillStyle = '#ffb7d3';
          g.font = '23px Georgia';
          g.globalAlpha = 1 - age / 3000;
          for (let i = 0; i < 56; i++) g.fillText('♥', (i * 157) % w, h * (age / 2100 - (i % 11) / 21));
        } else
          pyro(
            p.x,
            p.y,
            age / (p.kind === 'spark' ? 540 : 1900),
            p.kind === 'heart',
            p.color,
            p.kind === 'spark',
          );
      }
      if (chain14 >= 10) {
        let r = wand14.getBoundingClientRect();
        for (let i = 0; i < 9; i++)
          star(
            r.x + r.width * (0.5 + 0.58 * Math.cos(t * 2 + i * 0.698)),
            r.y + r.height * (0.5 + 0.58 * Math.sin(t * 2 + i * 0.698)),
            6,
            i % 2 ? a : b,
            0.95,
          );
      }
      if (running14) {
        for (let sign of [-1, 1])
          for (let i = 0; i < 48; i++) {
            let q = s - i * 0.015;
            star(
              w / 2 + sign * u * 0.31 * Math.sin(q * 2.3),
              h * (0.42 + 0.15 * Math.cos(q * 2.3) + 0.33 * Math.max(0, 1 - q / 2)),
              i === 0 ? 28 : 4,
              sign === 1 ? a : b,
              1 - i / 48,
            );
          }
        for (let j = 0; j < 15; j++)
          pyro(
            w * (0.17 + 0.66 * ((j * 0.618) % 1)),
            h * (0.2 + (0.25 * (j % 3)) / 3),
            (s - 2.1 - j * 0.81) / 1.95,
            j % 4 === 1,
            j % 2 ? a : b,
          );
        if (s > 9)
          for (let i = 0; i < 120; i++) {
            g.globalAlpha = 0.8;
            g.fillStyle = [a, b, '#ffe6ac'][i % 3];
            g.fillRect((i * 137.3) % w, h * ((s - 9) * 0.24 - (i % 41) / 27), 5 * Math.sin(i + t * 6), 9);
          }
      }
      g.restore();
    }

    function star(x, y, r, c, alpha) {
      sc.save();
      sc.translate(x, y);
      sc.globalAlpha = alpha;
      sc.fillStyle = c;
      sc.beginPath();
      for (let a = 0; a < 4; a++) {
        sc.moveTo(0, -r);
        sc.quadraticCurveTo(0, 0, r * 0.74, 0);
        sc.lineTo(0, 0);
        sc.closePath();
        sc.rotate(Math.PI / 2);
      }
      sc.fill();
      sc.restore();
    }
    function drawSky(now) {
      let g = sc,
        T = stillLight() ? 0 : now * 0.001,
        t = (now - bloomAt) / 1000,
        u = Math.min(w, h),
        active = t >= 0 && t < 5.2;
      g.clearRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 154; i++) {
        let a = ((i * 97.317) % 113) / 113,
          b = (((i * i * 1.718 + i * 12.117) % 83) / 83) * 0.7;
        if (Math.abs(a - 0.5) * w < h * 0.21 && b < 0.52) continue;
        star(
          a * w,
          b * h,
          i % 12 ? 1.6 : 5 + (i % 7),
          i % 2 ? '#ffc9ef' : '#ccd5ff',
          0.5 + 0.39 * Math.sin(T * 1.4 + i * 73),
        );
      }
      g.save();
      g.translate(w * 0.5, h * 0.395);
      g.rotate(-0.15);
      let R = Math.min(w * 0.465, h * 0.59);
      for (let j = 0; j < 2; j++) {
        g.beginPath();
        g.ellipse(0, 0, R + j * 6, h * 0.185 + j * 4, 0, 0, Math.PI * 2);
        let line = g.createLinearGradient(-R, 0, R, 0);
        for (let [s, c] of [
          [0, '#ffdffc66'],
          [0.26, '#fff0'],
          [0.75, '#fff0'],
          [1, '#ffc4ef99'],
        ])
          line.addColorStop(s, c);
        g.strokeStyle = line;
        g.lineWidth = j ? 0.5 : 1;
        g.stroke();
      }
      for (let i = 0; i < 2; i++) {
        let a = T * 0.18 + i * Math.PI + 0.5;
        let x = R * Math.cos(a),
          y = h * 0.185 * Math.sin(a);
        if (Math.abs(x) > R * 0.53) star(x, y, 10, 'white', 0.83);
      }
      g.restore();
      if (!active) return;
      let strength = Math.min(1, t * 1.8, (5.2 - t) * 0.74);
      for (let side of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
          let c = ['255,99,187', '145,143,255', '255,210,247'][j];
          g.beginPath();
          for (let i = 0; i <= 70; i++) {
            let q = i / 70,
              x = w * (0.5 + side * q * 0.56),
              y =
                h *
                (0.72 - q * (0.49 + 0.08 * Math.sin(4 * q + t + j * 0.8)) + 0.04 * Math.sin(q * 9 + t + j));
            g.lineTo(x, y);
          }
          g.lineTo(w * (0.5 + 0.56 * side), 0);
          g.lineTo(w * 0.5, 0);
          g.closePath();
          let fill = g.createLinearGradient(w * 0.5, 0, w * (0.5 + side * 0.5), h * 0.36);
          fill.addColorStop(0, 'rgba(' + c + ',0)');
          fill.addColorStop(0.7, 'rgba(' + c + ',.03)');
          fill.addColorStop(1, 'rgba(' + c + ',.22)');
          g.fillStyle = fill;
          g.globalAlpha = strength;
          g.fill();
        }
        for (let i = 0; i < 130; i++) {
          let q = i / 130,
            x = w * (0.5 + side * q * 0.57),
            y = h * (0.74 - q * (0.5 + 0.11 * Math.sin(q * 6 + t * 1.3)) + 0.044 * Math.sin(q * 9 - t));
          let glow = g.createLinearGradient(0, y - h * 0.38, 0, y + h * 0.04);
          glow.addColorStop(0, '#efafff00');
          glow.addColorStop(0.88, side > 0 ? '#a794ff' : '#ff91da');
          glow.addColorStop(1, '#ffdbff00');
          g.fillStyle = glow;
          g.globalAlpha = strength * q * (0.13 + 0.1 * Math.sin(i * 0.42 + t * 2));
          g.fillRect(x, y - h * 0.38, w * 0.0044 + 1, h * 0.42);
        }
        function path(q) {
          return [
            w * (0.5 + side * (0.35 * Math.sin(Math.PI * q * 0.775) + 0.027 * Math.sin(q * 11))),
            h * (0.78 - q * 0.545 + 0.075 * Math.sin(q * 5)),
          ];
        }
        let p = Math.min(1, t / 2.25),
          [X, Y] = path(p);
        for (let i = 0; i < 90; i++) {
          let q = p - i * 0.005;
          if (q < 0) break;
          let [x, y] = path(q);
          g.globalAlpha = (1 - i / 90) * strength;
          g.fillStyle = side > 0 ? '#ffbde9' : '#c7bfff';
          g.beginPath();
          g.arc(x, y, 1.6, 0, 7);
          g.fill();
          star(
            x + Math.sin(i * 23 + t) * i * 0.38,
            y + Math.cos(i * 32) * i * 0.35,
            (1 - i / 90) * 5,
            '#ffdbff',
            strength * 0.9,
          );
        }
        let flare = g.createRadialGradient(X, Y, 0, X, Y, u * 0.11);
        flare.addColorStop(0, '#fff');
        flare.addColorStop(0.2, '#fb82d998');
        flare.addColorStop(1, '#935cff00');
        g.globalAlpha = strength;
        g.fillStyle = flare;
        g.fillRect(X - u * 0.11, Y - u * 0.11, u * 0.22, u * 0.22);
        star(X, Y, u * 0.057, 'white', strength);
        let age = Math.max(0, t - 1.95);
        if (age > 0)
          for (let i = 0; i < 65; i++) {
            let a = i * 2.4,
              r = u * (0.09 + (0.21 * (i % 7)) / 7) * (1 - Math.exp(-age * 1.7));
            star(
              X + r * Math.sin(a),
              Y + r * Math.cos(a) + age * age * u * 0.047,
              ((i % 6) + 1) * 1.4,
              '#ffe7ff',
              strength * Math.min(1, age * 3) * (0.62 + 0.34 * Math.sin(t * 4 + i)),
            );
          }
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
    function prize(name, id) {
      openBook(
        name,
        '<img class="award" alt="限定纪念卡"><p>✦　GEMINI 0609　✦</p><a download="Xiaowei-' +
          id +
          '.webp">保存写真 ↓</a>',
      );
      inside.querySelector('img').src = inside.querySelector('a').href = pics[id];
    }
    const pad = (x) => String(x).padStart(2, '0'),
      day = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000,
      activeDay = () => (cloudReady() ? cloud().today() : day(new Date()));
    let today, dates, streak;
    function clock() {
      let now = new Date(),
        yr = now.getFullYear(),
        target = new Date(yr, 5, 9),
        happy = day(now) === day(target);
      if (now > target && !happy) target = new Date(yr + 1, 5, 9);
      let s = Math.ceil((target - now) / 1000);
      $('#clock').textContent = happy
        ? '小唯，生日快乐 ♡'
        : Math.floor(s / 86400) +
          '天 ' +
          [Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].map(pad).join(':');
      const curDay = activeDay();
      if (today !== curDay) {
        today = curDay;
        refreshDays();
        if (happy) fire();
      }
    }
    function refreshDays() {
      today = activeDay();
      const cs = cloudReady() ? cloud().state() : null;
      dates = datesOf(cs ? cs.dates : get('dates', []));
      let signed = dates.includes(today),
        last = signed ? today : today - 1;
      streak = 0;
      while (dates.includes(last - streak)) streak++;
      $('#days').textContent = '已陪伴 ' + dates.length + ' 天';
      $('#signIn').disabled = signed;
      $('#signIn').textContent = signed ? '今日已签到 ✓' : '今日签到 ✦';
      document.dispatchEvent(new Event('passport69'));
      if (!cs) {
        if (streak >= 7) save('week', true);
        if (streak >= 30) save('month', true);
      }
    }
    function passport(afterSign = false) {
      refreshDays();
      const cs = cloudReady() ? cloud().state() : null;
      const hasWeek = cs ? !!cs.week : get('week', false);
      const hasMonth = cs ? !!cs.month : get('month', false);
      openBook(
        'My Passport',
        '<div class="stamp">唯唯豆奶　♡　累计 ' +
          dates.length +
          ' 天<br>连续签到 ' +
          streak +
          ' 天</div><p>连续 7 天领取限定卡 · 30 天点亮徽章</p>' +
          (hasWeek ? '<button id="weekly">领取七日限定卡 ♡</button>' : '') +
          (hasMonth ? '<p>✦ 月光守护者 ✦</p>' : '') +
          '<p>' +
          dates
            .slice(-14)
            .reverse()
            .map((d) => new Date(d * 86400000).toISOString().slice(5, 10) + ' ✓')
            .join('　') +
          '</p>' +
          (cloudTip('签到护照') ||
            '<small>' +
              (cs ? '已同步至云端账号（北京时间结算）' : '记录保存在本机浏览器') +
              '</small>'),
      );
      if ($('#weekly')) $('#weekly').onclick = () => prize('Seven Days', 2);
      if (afterSign) document.dispatchEvent(new Event('xw:passport-signed'));
    }
    $('#passport').onclick = () => passport(false);
    $('#signIn').onclick = async () => {
      clock();
      if (cloudGuard()) return;
      if (cloudReady()) {
        const btn = $('#signIn');
        btn.disabled = true;
        const res = await cloud().act({ action: 'checkin' });
        if (!res) {
          refreshDays();
          return;
        }
        passport(true);
        return;
      }
      refreshDays();
      if (!dates.includes(today)) {
        dates.push(today);
        save('dates', dates);
      }
      passport(true);
    };
    clock();
    const clockMode = new URLSearchParams(location.search).get('mode');
    if (!clockMode || ['cards', 'club'].includes(clockMode)) {
      setInterval(() => { if (!document.hidden) clock(); }, 1000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) clock(); });
    }
    $('#wish').onclick = () => {
      openBook(
        'Dear Xiaowei',
        '<p>6 月 9 日 · 写给小唯的生日祝福</p><textarea aria-label="写给小唯的生日祝福" maxlength="200" rows="4" placeholder="生日快乐，小唯！"></textarea><button class="pill dark">保存到本机</button><p id="saved">仅自己可见</p>',
      );
      let t = inside.querySelector('textarea');
      t.value = get('wish', '');
      inside.querySelector('button').onclick = () => {
        $('#saved').textContent = save('wish', t.value) ? '祝福已保存 ♡' : '祝福仅在本次打开期间保留';
      };
    };
    const catPics = [
        '/stars/xiaowei/assets/cat-01.webp',
        '/stars/xiaowei/assets/cat-02.webp',
        '/stars/xiaowei/assets/cat-03.webp',
        '/stars/xiaowei/assets/cat-04.webp',
        '/stars/xiaowei/assets/cat-05.webp',
        '/stars/xiaowei/assets/cat-06.webp',
        '/stars/xiaowei/assets/cat-07.webp',
        '/stars/xiaowei/assets/cat-08.webp',
        '/stars/xiaowei/assets/cat-09.webp',
        '/stars/xiaowei/assets/cat-10.webp',
      ],
      catNames = [
        '小黄花寿星',
        '再睡五分钟',
        '和小唯照镜子',
        '盯紧小蛋糕',
        '高处的午睡',
        '陪玩中',
        '陪玩睡着了',
        '凑近一点',
        '偷舔一口',
        '等摸头',
      ],
      positions = [
        '45% 19%',
        '42% 47%',
        '50% 33%',
        '50% 30%',
        '54% 70%',
        '50% 65%',
        '50% 90%',
        '50% 24%',
        '50% 50%',
        '50% 48%',
      ];
    const catDialog = $('#catDialog'),
      catMedia = $('#catMedia');
    function catView(node, label) {
      catMedia.replaceChildren(node);
      $('#mediaTitle').textContent = label;
      catDialog.showModal();
    }
    catDialog.onclose = () => {
      const old = catMedia.querySelector('video');
      if (old) {
        old.pause();
        old.removeAttribute('src');
        old.load();
      }
      catMedia.replaceChildren();
    };

    const kitty = document.createElement('button');
    kitty.className = 'purr';
    kitty.title = '摸摸软软';
    kitty.innerHTML =
      '<svg viewBox="0 0 100 100" aria-hidden="true"><g stroke="#c28436" stroke-width="1.4" fill="#ffda58">' +
      Array.from(
        { length: 10 },
        (_, i) => '<ellipse cx="50" cy="19" rx="14" ry="16" transform="rotate(' + i * 36 + ' 50 50)"/>',
      ).join('') +
      '</g><path d="M18 39Q14 28 15 12Q18 9 35 21Q51 15 66 21Q83 9 86 13L82 39Q92 50 86 61L90 63L82 67Q73 82 50 83Q27 82 18 67L10 63L15 60Q9 48 18 39Z" fill="#efbd83" stroke="#965c40" stroke-width="2"/><path fill="#ffb9ac" d="M21 34L19 18L32 24ZM70 25L81 18L79 34Z"/><path fill="#fff3d9" d="M16 55Q29 61 50 44Q71 61 84 55Q84 73 50 81Q17 76 16 55Z"/><path fill="#c5834e" d="M35 22L43 20L44 36ZM46 19H55L50 38ZM59 20L66 22L57 36Z"/><g class="eyes" fill="#423126"><circle cx="34" cy="50" r="8"/><circle cx="66" cy="50" r="8"/><g fill="white"><circle cx="31" cy="47" r="2.7"/><circle cx="63" cy="47" r="2.7"/></g></g><g fill="none" stroke="#633726" stroke-linecap="round"><path class="wink" stroke-width="3" d="M26 49Q34 55 41 49M59 49Q66 55 74 49"/><path d="M50 62Q46 68 42 64M50 62Q54 68 58 64" stroke-width="2"/><path d="M28 61L9 58M28 64L11 68M72 61L91 58M72 64L89 68"/></g><path d="M44 58Q50 55 56 58L50 63Z" fill="#d78380"/></svg>软软';
    const pet = document.createElement('aside'),
      menu = document.createElement('aside'),
      prop = document.createElement('div');
    pet.className = 'ruanruan-widget walker';
    pet.hidden = true;
    pet.setAttribute('aria-label', '软软桌宠');
    pet.innerHTML =
      '<button class="cloud-pet" id="cloudPet" aria-describedby="petStatus"><span class="flowers" aria-hidden="true"></span><img id="petImage" width="104" height="98" alt="软软" draggable="false"></button><button id="petOptions" aria-controls="petMenu" aria-expanded="false"><span id="petLabel"></span> <i>⋯</i></button><span class="sr-only" id="petStatus" aria-live="polite"></span>';
    const paw = pet.querySelector('#cloudPet'),
      photo = pet.querySelector('#petImage'),
      opts = pet.querySelector('#petOptions');
    const images = { idle: 'idle', yawn: 'yawn', sleep: 'sleep', wake: 'idle' };
    const captions = {
      idle: ['摸摸软软', '摸摸软软，让它打个哈欠', '软软乖乖陪着你。'],
      yawn: ['哈～好困', '轻轻唤醒软软', '软软打了个大大的哈欠。'],
      sleep: ['睡着啦', '软软睡着了，轻点唤醒', '软软睡着了。可以轻点叫醒它。'],
      wake: ['醒啦', '摸摸软软', '软软醒来了，蹭蹭你的手。'],
    };
    const petURL = (name) => photos.thumb('/stars/xiaowei/assets/ruanruan-' + name + '.webp');
    if(!embedMode)XW.prime(['idle', 'sleep', 'yawn', 'letter'].map(petURL));
    pet.querySelector('.flowers').innerHTML = Array.from(
      { length: 9 },
      (_, i) => '<i style="--petal:' + i + '"></i>',
    ).join('');
    function statePet(name) {
      pet.dataset.petState = name;
      const [label, aria, message] = captions[name];
      photo.src = petURL(images[name]);
      pet.querySelector('#petLabel').textContent = label;
      paw.setAttribute('aria-label', aria);
      opts.setAttribute('aria-label', '和软软玩，打开互动菜单');
      pet.querySelector('#petStatus').textContent = message;
    }

    menu.id = 'petMenu';
    menu.hidden = true;
    menu.setAttribute('aria-label', '和软软玩');
    prop.id = 'catProp';
    prop.hidden = true;
    prop.setAttribute('aria-hidden', 'true');
    menu.innerHTML =
      '<div class="row"><b>软软 ♡</b><small id="bond"></small><button id="shut" aria-label="关闭互动菜单">×</button></div><div class="hearts"></div><span id="mood" role="status">今天想怎么玩？</span><div class="acts">' +
      [
        ['♡', '摸摸头'],
        ['🐟', '喂小鱼'],
        ['🧶', '追毛球'],
        ['☾', '打个盹'],
        ['🌻', '摘花圈'],
        ['▧', '送照片'],
      ]
        .map(
          ([icon, title], i) =>
            '<button data-action="' +
            i +
            '"><i aria-hidden="true">' +
            icon +
            '</i><span>' +
            title +
            '</span></button>',
        )
        .join('') +
      '</div><div class="row"><small><button id="petWish">✩ 今日心情签</button></small><button id="retire">收起桌宠</button></div>';
    document.body.append(pet, menu, prop);
    photos.tile($('#face img'),catPics[7]);
    $('#kittens').prepend(kitty);
    $('#kittens').insertAdjacentHTML(
      'afterend',
      '<button id="petsOn">放出桌宠</button>',
    );
    const embeddedPet = Boolean(embedMode || document.documentElement.dataset.embed);
    const compactPet = () => embeddedPet && innerWidth <= 800;
    const bottom = () => {
      const ph = pet.offsetHeight || (innerWidth <= 800 ? 84 : 115);
      return Math.max(10, innerHeight - ph - (embeddedPet ? 12 : 24));
    };
    const rightEdge = () => {
      const pw = pet.offsetWidth || (innerWidth <= 800 ? 64 : 104);
      return Math.max(8, innerWidth - pw - (embeddedPet ? 10 : 18));
    };
    let x = rightEdge(),
      y = bottom(),
      sleeping = false,
      flower = !!get('flower', true),
      drag = null,
      blocked = false,
      until = 0,
      points = integer(get('bond', 0)),
      idleAt = Date.now(),
      task = 0,
      delay,
      resetMood,
      lastCard = -1;
    const acts = menu.querySelectorAll('[data-action]'),
      mood = $('#mood');
    function dress() {
      pet.classList.toggle('garland', flower);
      acts[4].lastChild.textContent = flower ? '摘花圈' : '戴花圈';
    }
    function rest(on) {
      sleeping = on;
      pet.classList.toggle('asleep', on);
      pet.classList.toggle('happy', on);
      acts[3].lastChild.textContent = on ? '叫醒软软' : '打个盹';
      acts[3].firstChild.textContent = on ? '☀' : '☾';
      statePet(on ? 'sleep' : 'idle');
    }
    function cuddle(wake = false) {
      stopPet();
      displayMenu(false);
      delete pet.dataset.say;
      if (wake || sleeping || pet.dataset.petState === 'yawn') {
        rest(false);
        statePet('wake');
        delay = setTimeout(() => statePet('idle'), 1100);
        return;
      }
      petPat();
      bond(1);
      statePet('yawn');
      effect('♡', [{ transform: 'translateY(0)' }, { transform: 'translateY(-35px)', opacity: 0 }], 850);
      delay = setTimeout(() => rest(true), 1450);
    }
    function move(X, Y) {
      const pw = pet.offsetWidth || 100,
        ph = pet.offsetHeight || 115;
      x = Math.max(6, Math.min(innerWidth - pw - 6, X));
      y = Math.max(12, Math.min(innerHeight - ph - 10, Y));
      pet.style.left = x + 'px';
      pet.style.top = y + 'px';
      if (menu.hidden) return;
      const mw = menu.offsetWidth,
        mh = menu.offsetHeight;
      menu.style.left = Math.max(6, Math.min(innerWidth - mw - 6, x + pw / 2 - mw / 2)) + 'px';
      let ty = y > mh + 13 ? y - mh - 9 : y + ph + 7;
      if (ty + mh > innerHeight - 5 && innerWidth > mw + pw + 25) {
        menu.style.left = (x > mw + 14 ? x - mw - 8 : x + pw + 8) + 'px';
        ty = y - mh / 2;
      }
      menu.style.top = Math.max(5, Math.min(innerHeight - mh - 5, ty)) + 'px';
    }
    function displayMenu(show) {
      menu.hidden = !show;
      opts.setAttribute('aria-expanded', String(show));
      if (show) {
        delete pet.dataset.say;
        XW.enter(menu);
      }
      move(x, y);
    }

    function bond(add = 0) {
      points += add;
      if (add) save('bond', points);
      $('#bond').textContent = '亲密度 ' + points;
      $('.hearts').innerHTML = Array.from(
        { length: 10 },
        (_, i) => '<i class="' + (i < (points ? ((points - 1) % 10) + 1 : 0) ? 'on' : '') + '"></i>',
      ).join('');
    }
    function stopPet() {
      task++;
      clearTimeout(delay);
      clearTimeout(resetMood);
      prop.hidden = true;
      (prop.getAnimations?.() || []).forEach((a) => a.cancel());
      pet.style.transform = '';
      pet.classList.toggle('happy', sleeping);
      until = Date.now() + 4800;
      idleAt = Date.now();
    }
    function toggleCats(show, expand = false) {
      stopPet();
      pet.hidden = !show;
      rest(false);
      if (show && expand) {
        x = rightEdge();
        y = bottom();
      }
      displayMenu(show && expand);
      for (let b of [$('#petsOn'), $('#summon')])
        b.textContent = show ? '收起桌宠' : '放出桌宠';
      save('cats', show);
    }
    function say(t) {
      mood.textContent = t;
      if (menu.hidden && y > 70) {
        pet.dataset.say = t;
        clearTimeout(resetMood);
        resetMood = setTimeout(() => delete pet.dataset.say, 2300);
      }
    }
    function effect(text, frames, ms) {
      if (reduce.matches) return;
      prop.textContent = text;
      prop.style.left = x + 27 + 'px';
      prop.style.top = y + 18 + 'px';
      prop.hidden = false;
      let a = prop.animate(frames, { duration: ms, easing: 'ease-in-out' });
      a.onfinish = () => (prop.hidden = true);
    }
    function rubPet() {
      pet.classList.add('happy');
      say(['蹭蹭你的手 ♡', '舒服得眯起了眼睛', '呼噜呼噜～'][Math.floor(Math.random() * 3)]);
      effect('💕', [{ transform: 'translateY(0)' }, { transform: 'translateY(-44px)', opacity: 0 }], 950);
      delay = setTimeout(() => pet.classList.remove('happy'), 1250);
    }
    function chase() {
      displayMenu(false);
      say('抓住它！');
      let dx = (x > innerWidth / 2 ? -1 : 1) * Math.min(250, innerWidth * 0.39),
        from = x,
        stamp = task;
      if (reduce.matches) {
        move(from + dx, y);
        say('抓到了！');
        return;
      }
      effect(
        '🧶',
        [
          { transform: 'translate(0,15px)' },
          { transform: 'translate(' + dx * 0.6 + 'px,-44px) rotate(230deg)' },
          { transform: 'translate(' + dx + 'px,38px) rotate(480deg)' },
          { transform: 'translate(' + dx + 'px,38px) rotate(490deg)' },
        ],
        1600,
      );
      const start = performance.now();
      function run(now) {
        if (stamp !== task) return;
        let q = Math.min(1, Math.max(0, (now - start - 300) / 1250));
        move(from + dx * (q * q * (3 - 2 * q)), y);
        pet.style.transform = 'translateY(' + -Math.abs(Math.sin(q * Math.PI * 3)) * 17 + 'px)';
        if (q < 1) requestAnimationFrame(run);
        else {
          pet.style.transform = '';
          say('抓到了！');
        }
      }
      requestAnimationFrame(run);
    }
    function interact(i) {
      stopPet();
      delete pet.dataset.say;
      let was = sleeping;
      rest(false);
      if (i === 0) {
        petPat();
        rubPet();
        bond(1);
      }
      if (i === 1) {
        say('小鱼干，啊呜一口！');
        effect(
          '🐟',
          [{ transform: 'translate(-12px,34px) scale(1.25)' }, { transform: 'translate(0,12px) scale(.2)' }],
          900,
        );
        if (!reduce.matches)
          photo.animate(
            [{ transform: 'none' }, { transform: 'translateY(6px) rotate(8deg)' }, { transform: 'none' }],
            { duration: 410, iterations: 2 },
          );
        delay = setTimeout(() => say('吃饱啦，谢谢豆奶 ♡'), 930);
        bond(2);
      }
      if (i === 2) {
        chase();
        bond(3);
      }
      if (i === 3) {
        if (was) cuddle(true);
        else cuddle();
        say(was ? '睡醒啦，陪你玩！' : '哈～晚安，豆奶。');
      }
      if (i === 4) {
        flower = !flower;
        dress();
        save('flower', flower);
        say(flower ? '小黄花戴好啦！' : '今天露出小耳朵。');
      }
      if (i === 5) {
        displayMenu(false);
        lastCard = (lastCard + 1 + Math.floor(Math.random() * 9)) % 10;
        const gift=new Image();
        gift.src=catPics[lastCard];gift.alt=catNames[lastCard];
        catView(gift,'软软送给你 · '+catNames[lastCard]);
        bond(1);
      }
    }
    acts.forEach((b, i) => (b.onclick = () => interact(i)));
    paw.onpointerdown = (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      drag = { sx: e.clientX, sy: e.clientY, x, y };
      blocked = false;
      paw.setPointerCapture(e.pointerId);
    };
    paw.onpointermove = (e) => {
      if (!drag) return;
      let dx = e.clientX - drag.sx,
        dy = e.clientY - drag.sy;
      if (!blocked && Math.hypot(dx, dy) < 6) return;
      if (!blocked) {
        stopPet();
        if (!sleeping) rest(false);
        displayMenu(false);
      }
      blocked = true;
      move(drag.x + dx, drag.y + dy);
    };
    paw.onlostpointercapture = () => (drag = null);
    paw.onclick = (e) => {
      if (blocked && e.detail) {
        blocked = false;
        return;
      }
      cuddle();
    };
    opts.onclick = () => {
      blocked = false;
      displayMenu(menu.hidden);
    };
    $('#letterCat').onclick = () => {
      if (pet.hidden) toggleCats(true);
      cuddle();
      XW.animate(
        $('#letterCat'),
        [
          { transform: 'rotate(0)' },
          { transform: 'rotate(-6deg)' },
          { transform: 'rotate(4deg)' },
          { transform: 'rotate(0)' },
        ],
        600,
      );
    };
    kitty.onclick = () => {
      toggleCats(true, true);
      interact(0);
      $('#meow').textContent = '呼噜呼噜，谢谢你 ♡';
    };
    $('#petWish').addEventListener('click', () => displayMenu(false));
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      if (pet.dataset.petState === 'yawn') {
        stopPet();
        rest(true);
      }
      if (pet.dataset.petState === 'wake') {
        stopPet();
        rest(false);
      }
    });

    $('#shut').onclick = () => displayMenu(false);
    $('#retire').onclick = () => toggleCats(false);
    $('#face').onclick = () => toggleCats(true, true);
    $('#petsOn').onclick = $('#summon').onclick = () => toggleCats(pet.hidden, true);
    document.addEventListener('pointerdown', (e) => {
      if (!menu.hidden && !menu.contains(e.target) && !pet.contains(e.target)) displayMenu(false);
    });
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape') displayMenu(false);
    });
    addEventListener('resize', () => {
      if (compactPet()) move(rightEdge(), bottom());
      else move(x, y);
    });
    addEventListener('pointermove', (e) => {
      if (reduce.matches || pet.hidden || sleeping || drag || e.pointerType !== 'mouse') return;
      photo.style.setProperty('--tilt', Math.tanh((e.clientX - x - 42) / 320) * 3 + 'deg');
    });
    setInterval(() => {
      if (
        pet.hidden ||
        sleeping ||
        drag ||
        !menu.hidden ||
        document.hidden ||
        !concert.hidden ||
        document.querySelector('dialog[open]') ||
        Date.now() < until
      )
        return;
      if (Date.now() - idleAt > 60000) {
        rest(true);
        say('眯一会儿…');
        return;
      }
      if (reduce.matches || compactPet()) return;
      let from = x,
        dx = (x < 70 ? 1 : x > innerWidth - 150 ? -1 : Math.random() < 0.5 ? 1 : -1) * 43,
        start = performance.now(),
        stamp = task;
      function step(now) {
        if (stamp !== task || !menu.hidden) return;
        let q = Math.min(1, (now - start) / 1500);
        move(from + dx * q, y);
        pet.style.transform = 'translateY(' + -4 * Math.abs(Math.sin(q * Math.PI * 4)) + 'px)';
        if (q < 1) requestAnimationFrame(step);
        else schedulePerch();
      }
      requestAnimationFrame(step);
    }, 5500);
    bond();
    dress();
    toggleCats(get('cats', true));
    document.addEventListener('xw:navigate', () => {
      displayMenu(false);
      if (!pet.hidden) {
        move(rightEdge(), bottom());
        until = Date.now() + 5300;
      }
    });
    // Keep the cat near its current position without covering buttons and form controls.
    // Only remeasure after layout changes or scrolling, never while dragging or playing.
    let pendingPerch = 0,
      grace = 0;
    const interactive =
      '#mast a,#mast button,main :is(input,textarea,select,button,a,summary),#foot :is(button,a),.cozy-intro h1,.cozy-legacy-title,#collector h2,.form-panel :is(h3,p),.wall-member-tip,#toast,#notice10';
    function spots() {
      const height = innerHeight;
      const items = [];
      for (const node of document.querySelectorAll(interactive)) {
        if (node.id === 'split') continue;
        const r = node.getBoundingClientRect();
        if (!r.width || !r.height || r.top > height || r.bottom < 0) continue;
        items.push(r);
      }
      return items;
    }
    function avoid() {
      if (
        pet.hidden ||
        drag ||
        !menu.hidden ||
        !concert.hidden ||
        document.querySelector('dialog[open]') ||
        Date.now() < grace
      )
        return;
      if (compactPet()) {
        move(rightEdge(), bottom());
        return;
      }
      const obstacles = spots(),
        w = pet.offsetWidth,
        h = pet.offsetHeight;
      const canSit = (a, b) =>
        !obstacles.some(
          (r) => r.left < a + w + 4 && r.right > a - 4 && r.top < b + h + 3 && r.bottom > b - 3,
        );
      if (canSit(x, y)) return;
      const maxY = innerHeight - h - 9,
        maxX = innerWidth - w - 7;
      const right = x + w / 2 > innerWidth / 2;
      const sides = [right ? maxX : 7, right ? 7 : maxX];
      const candidates = [];
      for (const a of sides) {
        for (let b = maxY; b >= 12; b -= 12) {
          if (canSit(a, b)) {
            const cost = Math.abs(a - x) * 0.6 + Math.abs(b - y) + (b < 90 ? 80 : 0);
            candidates.push({ a, b, cost });
          }
        }
      }
      const best = candidates.sort((a, b) => a.cost - b.cost)[0];
      if (best) {
        move(best.a, best.b);
        until = Date.now() + 3000;
      }
    }
    function schedulePerch() {
      cancelAnimationFrame(pendingPerch);
      pendingPerch = requestAnimationFrame(avoid);
    }
    function manualMove() {
      grace = Date.now() + 7000;
    }
    paw.addEventListener('pointerdown', manualMove);
    paw.addEventListener('keydown', manualMove);
    opts.addEventListener('click', manualMove);
    window.addEventListener('scroll', schedulePerch, { passive: true });
    window.addEventListener('resize', schedulePerch);
    document.addEventListener('xw:navigate', () => {
      grace = 0;
      avoid();
      schedulePerch();
    });
    document.addEventListener('xw:layout', schedulePerch);
    document.addEventListener('close', schedulePerch, true);
    if (window.ResizeObserver) new ResizeObserver(schedulePerch).observe($('#main'));
    schedulePerch();

    // Wonderland · stages and discoveries
    const W = $('#wonder'),
      panel = $('#content10'),
      split = $('#split'),
      twins = $('#twins');
    const stages = ['棉花糖梦境', '心动气泡', '珠光玫瑰', '午夜心动', '双子极光'],
      english = ['Cotton Dream', 'Bubble Pop', 'Royal Bloom', 'Midnight Crush', 'Gemini Aurora'];
    const finds = ['双子极光', '秘密写真', '猫爪卡', '镜面共鸣', '软软偷喝豆奶'],
      tips = [
        '轻点页首标志六次',
        '在下方输入生日四位数',
        '摸摸软软九次',
        '把镜面推到两端',
        '拖动软软到便利店',
      ];
    const readFound = () => (cloudReady() ? buckets(cloud().state().found, 5) : buckets(get('found10', []), 5));
    let found = readFound(),
      lock = get('scene10', null),
      scene,
      edges = 0,
      noticeTimer;
    if (![0, 1, 2, 3, ...(found.includes(0) ? [4] : [])].includes(lock)) lock = null;
    const hinted = ['cotton', 'bubble', 'rose', 'midnight'].indexOf(
      new URLSearchParams(location.search).get('scene'),
    );
    if (hinted !== -1) lock = hinted;

    function pop(title, html) {
      $('#wTitle').textContent = title;
      panel.innerHTML = html;
      if (!W.open) W.showModal();
      W.scrollTop = 0;
    }
    function notify10(t) {
      let a = $('#notice10');
      a.hidden = false;
      a.textContent = t;
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => (a.hidden = true), 2800);
    }
    function unlock(i, extra) {
      if (cloudGuard()) return false;
      if (cloudReady()) {
        if (i === 2) return false;
        found = readFound();
        if (found.includes(i)) return false;
        cloud()
          .act({ action: 'secret', id: i, ...(extra || {}) })
          .then((res) => {
            if (!res) return;
            found = buckets(res.state.found, 5);
            if (found.includes(i)) notify10('发现秘密 ✦ ' + finds[i]);
            if (W.open && $('#wTitle').textContent === 'Secret Book') secrets();
          });
        return true;
      }
      if (!found.includes(i)) {
        found.push(i);
        save('found10', found);
        notify10('发现秘密 ✦ ' + finds[i]);
        return true;
      }
    }
    function autoScene() {
      let h = new Date().getHours();
      return h < 6 ? 3 : h < 11 ? 0 : h < 17 ? 1 : h < 21 ? 2 : 3;
    }
    function mirror(v) {
      if (twins.style.getPropertyValue('--cut') === v + '%') return;
      split.value = v;
      twins.style.setProperty('--cut', split.value + '%');
      cover(0);
      if (v <= 13) edges |= 1;
      if (v >= 87) edges |= 2;
      if (edges === 3) unlock(3);
    }
    function setScene(s) {
      if (scene !== undefined && scene !== s) XW.enter($('.hero>div:not(#twins)'));
      edit11 = scene = s;
      theme(s < 2);
      edition11(s === 4 ? 3 : s);
      document.body.dataset.scene = s;
      $('#theme').textContent = '✦ ' + stages[s] + ' ▾';
      $('#sceneName').textContent = stages[s];
      $('.sub em').textContent = english[s];
      n = 0;
      cover(0);
      mirror(s === 4 ? 50 : s < 2 ? 54 : 46);
      $('#glitter').innerHTML = Array.from(
        { length: 15 },
        (_, i) =>
          '<i style="left:' +
          ((i * 37) % 100) +
          '%;top:' +
          ((i * 73) % 99) +
          '%;animation-delay:-' +
          i * 1.1 +
          's;font-size:' +
          (12 + (i % 5) * 6) +
          'px">' +
          ['❀', '◯', '✧', '✦', '♡'][s] +
          '</i>',
      ).join('');
      pet.dataset.charm = ['✿', '○', '♛', '★', '♥'][s];
    }
    function choose(s) {
      const link = new URL(location.href);
      if (link.searchParams.has('scene')) {
        link.searchParams.delete('scene');
        history.replaceState(history.state, '', link);
      }
      lock = s;
      save('scene10', s);
      setScene(s ?? autoScene());
      W.close();
    }
    function stagePicker() {
      pop(
        'Concept Stage',
        '<p>选择后锁定舞台，也可以跟随设备时间。</p>' +
          english
            .map((t, i) =>
              i === 4 && !found.includes(0)
                ? ''
                : '<button class="choice" data-id="' +
                  i +
                  '" aria-pressed="' +
                  (scene === i) +
                  '">' +
                  ['06–11', '11–17', '17–21', '21–06', '06.09'][i] +
                  '　' +
                  stages[i] +
                  ' · ' +
                  t +
                  '</button>',
            )
            .join('') +
          '<button id="auto10">◷ 跟随时间' +
          (lock === null ? ' ✓' : '') +
          '</button>',
      );
      panel.querySelectorAll('.choice').forEach((b) => (b.onclick = () => choose(+b.dataset.id)));
      $('#auto10').onclick = () => choose(null);
    }
    $('#theme').onclick = $('#scenes').onclick = stagePicker;
    const heart10 = $('#heart');
    let grab10 = null,
      slid10 = false;
    heart10.onpointerdown = (e) => {
      grab10 = e.clientX;
      slid10 = false;
      heart10.setPointerCapture(e.pointerId);
    };
    heart10.onpointermove = (e) => {
      if (grab10 === null || (Math.abs(e.clientX - grab10) < 4 && !slid10)) return;
      slid10 = true;
      let r = twins.getBoundingClientRect();
      mirror(Math.max(12, Math.min(88, Math.round(((e.clientX - r.left) * 100) / r.width))));
    };
    heart10.onlostpointercapture = () => (grab10 = null);
    heart10.onclick = (e) => {
      if (!slid10 || !e.detail) stagePicker();
      slid10 = false;
    };

    split.oninput = () => mirror(+split.value);
    twins.onpointermove = (e) => {
      if (e.pointerType === 'mouse' && !e.buttons && e.target === split && !reduce.matches) {
        let r = twins.getBoundingClientRect();
        mirror(Math.max(12, Math.min(88, Math.round((100 * (e.clientX - r.left)) / r.width))));
      }
    };
    [...stages.slice(0, 4), '经典写真'].forEach((title, i) => {
      let b = document.createElement('button');
      b.textContent = title;
      b.onclick = () => edition11(i);
      $('#editions').append(b);
    });
    setScene(lock ?? autoScene());
    const syncScene = () => {
      if (document.hidden) return;
      if (lock === null && autoScene() !== scene) setScene(autoScene());
    };
    setInterval(syncScene, 30000);
    document.addEventListener('visibilitychange', syncScene);
    let taps = 0,
      code = '';
    $('header .logo').onclick = (e) => {
      if (++taps % 6 === 0) {
        e.preventDefault();
        unlock(0);
        choose(4);
      }
    };
    function hiddenPhoto() {
      if (cloudGuard()) return;
      unlock(1, { pin: '0609' });
      pop('Secret 0609', '<img alt="秘密写真" src="' + pics[5] + '"><p>06 / 09　✦　红墙白纱 · 特别版</p>');
    }
    addEventListener('keydown', (e) => {
      if (/INPUT|TEXTAREA/.test(e.target.tagName) || !concert.hidden || $('dialog[open]')) return;
      code = (code + e.key).slice(-4);
      if (code === '0609') hiddenPhoto();
    });
    function secrets() {
      found = readFound();
      pop(
        'Secret Book',
        '<p>秘密发现册　' +
          found.length +
          ' / 5</p>' +
          tips
            .map(
              (t, i) =>
                '<button class="choice" data-i="' +
                i +
                '" ' +
                (found.includes(i) ? '' : 'disabled') +
                '>' +
                (found.includes(i) ? '★ ' + finds[i] + ' ↗' : '☆ ' + t) +
                '</button>',
            )
            .join('') +
          '<input id="pin10" inputmode="numeric" maxlength="4" placeholder="四位秘密数字" aria-label="四位秘密数字">' +
          cloudTip('秘密发现册'),
      );
      $('#pin10').oninput = (e) => {
        if (e.target.value === '0609') hiddenPhoto();
      };
      panel.querySelectorAll('.choice').forEach(
        (b) =>
          (b.onclick = () =>
            [
              () => choose(4),
              hiddenPhoto,
              () =>
                pop(
                  'Paw Edition',
                  '<img alt="猫爪限定卡" src="/stars/xiaowei/assets/cat-01.webp"><p>🐾　软软的第九次摸头</p>',
                ),
              () => {
                W.close();
                mirror(50);
                twins.scrollIntoView({ block: 'center' });
              },
              shop,
            ][b.dataset.i]()),
      );
    }
    $('#secrets').onclick = secrets;

    // Milk shop shares the original passport
    const flavors = ['原味', '草莓', '蓝莓', '巧克力', '樱花', '生日', '软软', '双子'],
      inks = ['#ffe4a7', '#ff9ac1', '#aad3ff', '#d7a189', '#ffcde6', '#c4f6e7', '#ffbb74', '#c7b3ff'];
    const readFridge = () => (cloudReady() ? buckets(cloud().state().fridge, 8) : buckets(get('fridge10', []), 8));
    const readPats = () => (cloudReady() ? integer(cloud().state().pats) : integer(get('pats10', 0)));
    let fridge = readFridge(),
      pats = readPats();
    function petPat() {
      if (cloudGuard()) return;
      if (cloudReady()) {
        const hadCat = readFound().includes(2);
        cloud()
          .act({ action: 'pat' })
          .then((res) => {
            if (!res) return;
            pats = integer(res.state.pats);
            found = buckets(res.state.found, 5);
            if (!hadCat && found.includes(2)) notify10('发现秘密 ✦ ' + finds[2]);
          });
        return;
      }
      save('pats10', ++pats);
      if (pats >= 9) unlock(2);
    }
    function shop() {
      clock();
      refreshDays();
      fridge = readFridge();
      pats = readPats();
      found = readFound();
      let m, dayOfMonth;
      if (cloudReady() && cloud().todayKey()) {
        const parts = cloud().todayKey().split('-');
        m = Number(parts[1]) || 1;
        dayOfMonth = Number(parts[2]) || 1;
      } else {
        const now = new Date();
        m = now.getMonth() + 1;
        dayOfMonth = now.getDate();
      }
      let signed = dates.includes(today);
      const eligible = [
        true,
        scene < 2,
        scene >= 2,
        streak >= 7,
        m >= 3 && m <= 5,
        m === 6 && dayOfMonth === 9,
        pats > 0,
        found.includes(3),
      ];
      const rules = [
        '每日可选',
        '甜妹舞台',
        '酷妹舞台',
        '连续签到七天',
        '三月至五月',
        '六月九日',
        '摸摸软软',
        '解开镜面秘密',
      ];
      const used = cloudReady() ? Boolean(cloud().snapshot().milkUsed) : get('milkDay', -1) === today;
      pop(
        'Milk Shop',
        '<p>唯唯豆奶便利店　·　已收藏 ' +
          fridge.length +
          ' / 8</p><div id="ice">' +
          flavors
            .map(
              (v, i) =>
                '<button style="--ink:' +
                inks[i] +
                '" data-i="' +
                i +
                '"><b>WEI<br>' +
                ['♡', '✿', '◉', '◆', '❀', '♛', 'ฅ', '✦'][i] +
                '</b>' +
                v +
                (fridge.includes(i) ? ' ✓' : '') +
                '</button>',
            )
            .join('') +
          '</div><p id="rule10">' +
          (used ? '今日已领取，点选包装查看收藏。' : '每天可选一盒，领取时自动签到。') +
          '</p><button id="take10" hidden></button>' +
          cloudTip('豆奶便利店'),
      );
      panel.querySelectorAll('#ice button').forEach(
        (b) =>
          (b.onclick = () => {
            let i = +b.dataset.i;
            panel.querySelectorAll('#ice button').forEach((a) => a.setAttribute('aria-pressed', a === b));
            $('#rule10').textContent = flavors[i] + '豆奶 · ' + rules[i] + (used ? ' · 今日已领' : '');
            let take = $('#take10');
            take.hidden = used || !eligible[i];
            take.textContent = (signed ? '' : '签到并') + '领取' + flavors[i] + '豆奶';
            take.onclick = async () => {
              clock();
              if (cloudGuard()) return;
              if (cloudReady()) {
                take.disabled = true;
                const res = await cloud().act({ action: 'milk', flavor: i, scene });
                if (!res) {
                  shop();
                  return;
                }
                refreshDays();
                shop();
                $('#rule10').textContent = '已放入冰箱！拆出「' + flavors[i] + '」四格相框 ♡';
                $('#take10').hidden = false;
                $('#take10').textContent = '去拍人生四格 ↗';
                $('#take10').onclick = () => studio(i);
                return;
              }
              refreshDays();
              if (get('milkDay', -1) === today) {
                shop();
                return;
              }
              if (!dates.includes(today)) {
                dates.push(today);
                save('dates', dates);
                refreshDays();
              }
              save('milkDay', today);
              if (!fridge.includes(i)) fridge.push(i);
              save('fridge10', fridge);
              shop();
              $('#rule10').textContent = '已放入冰箱！拆出「' + flavors[i] + '」四格相框 ♡';
              $('#take10').hidden = false;
              $('#take10').textContent = '去拍人生四格 ↗';
              $('#take10').onclick = () => studio(i);
            };
          }),
      );
    }
    $('#milk').onclick = shop;
    document.addEventListener('xw:passport-signed', () => {
      if (box.open) {
        let b = document.createElement('button');
        b.textContent = '去领今日豆奶 ↗';
        b.onclick = () => {
          box.close();
          shop();
        };
        inside.append(b);
      }
    });
    pet.addEventListener('pointerup', (e) => {
      if (!blocked || !drag) return;
      let r = $('#milk').getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
        unlock(4);
        say('只闻一下嘛！');
        shop();
      }
    });
    $('#deck').addEventListener('close', () => {
      if (!pet.hidden && !sleeping) {
        say('给我也看看小卡！');
        if (!reduce.matches)
          pet.animate([{ translate: '0 0' }, { translate: '0 -30px' }, { translate: '0 0' }], 450);
      }
    });
    $('#leave').addEventListener('click', () => {
      if (!pet.hidden && !sleeping) say('粉白灯海真漂亮！');
    });
    let visit = 0;
    setInterval(() => {
      if (
        pet.hidden ||
        sleeping ||
        drag ||
        !menu.hidden ||
        document.hidden ||
        !concert.hidden ||
        $('dialog[open]') ||
        Date.now() < until ||
        reduce.matches
      )
        return;
      const dest = [$('#milk'), $('#booth'), $('#collector'), $('#book'), $('header')].filter(
        (el) => {
          let r = el.getBoundingClientRect();
          return r.top > 92 && r.top < innerHeight - 35;
        },
      );
      if (!dest.length) return;
      let el = dest[visit++ % dest.length],
        r = el.getBoundingClientRect(),
        sx = x,
        sy = y,
        stamp = ++task,
        t = performance.now();
      function jump(now) {
        if (stamp !== task || drag || !menu.hidden) return;
        let q = Math.min(1, (now - t) / 950);
        move(
          sx + (r.left + r.width * 0.5 - 43 - sx) * q,
          sy + (r.top - 85 - sy) * q - 65 * Math.sin(q * Math.PI),
        );
        if (q < 1) requestAnimationFrame(jump);
        else {
          schedulePerch();
          say(
            {
              milk: '闻到豆奶啦！',
              booth: '拍照带上我！',
              collector: '小卡藏在哪？',
              book: '这张好看！',
              ruan: '这是我的相册',
            }[el.id] || '这里看得远！',
          );
        }
      }
      until = Date.now() + 2500;
      requestAnimationFrame(jump);
    }, 14500);

    // Local-only photo strip
    $('#booth').onclick = () => studio();
    function studio(flavor = -1) {
      const catalog11 = [...new Set([...series11[scene], ...series11.slice(0, 4).flat()])]
        .map(look11)
        .concat(original11);
      fridge = readFridge();
      pop(
        'Photo Booth',
        '<div id="lab"><canvas id="strip10" width="800" height="2480"></canvas><div><b>人生四格</b><p>选一格，再点写真替换。个人照片只在本页使用。</p><div id="pick10"></div><div id="thumb10"></div><label id="localPhoto" tabindex="0" role="button">＋ 选本机照片<input hidden type="file" accept="image/*" id="upload10"></label><select id="frame10" aria-label="相框"><option value="-1">Sweet · 樱粉</option><option value="-2">Cool · 黑粉</option><option value="-3">Gemini · 珠光</option><option value="-4">软软 · 奶油</option>' +
          fridge.map((i) => '<option value="' + i + '">' + flavors[i] + '豆奶限定</option>').join('') +
          '</select><div id="deco10"></div><button id="pen10">涂鸦</button><button id="wipe10">清除笔迹</button><button id="print10">保存高清长图 ↓</button><p id="msg10" role="status"></p></div></div>',
      );
      $('#localPhoto').onkeydown = (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          $('#upload10').click();
        }
      };
      const canvas = $('#strip10'),
        c = canvas.getContext('2d'),
        frame = $('#frame10'),
        msg = $('#msg10'),
        images = [],
        slots = [0, 1, 2, 3],
        deco = ['✦', '♡', '✦', '♡'];
      let index = 0,
        penOn = false,
        drawing = false;
      let ink = document.createElement('canvas');
      ink.width = 800;
      ink.height = 2480;
      let brush = ink.getContext('2d');
      brush.lineWidth = 10;
      brush.strokeStyle = '#ff4899';
      brush.lineCap = 'round';
      function render() {
        let f = +frame.value,
          dark = f === -2;
        c.fillStyle = inks[f] || ['#ffd8eb', '#20192c', '#dbd5ff', '#ffedcc'][-1 - f];
        c.fillRect(0, 0, 800, 2480);
        c.fillStyle = dark ? '#ffbcdf' : '#452038';
        c.font = 'italic bold 63px Georgia';
        c.fillText('Xiaowei', 42, 87);
        c.font = 'bold 30px Arial';
        c.fillText(
          f >= 0
            ? flavors[f] + '豆奶  /  0609'
            : ['SWEET', 'COOL', 'GEMINI', 'RUANRUAN'][-1 - f] + '   ✦   0609',
          460,
          80,
        );
        slots.forEach((id, i) => {
          let a = images[id],
            top = 130 + i * 555;
          if (!a?.naturalWidth) return;
          let z = Math.max(720 / a.naturalWidth, 528 / a.naturalHeight),
            sw = 720 / z,
            sh = 528 / z;
          c.drawImage(
            a,
            (a.naturalWidth - sw) / 2,
            ((a.naturalHeight - sh) * (vertical11[catalog11[id]?.id] || 23)) / 100,
            sw,
            sh,
            40,
            top,
            720,
            528,
          );
          c.save();
          c.font = '70px "Segoe UI Emoji",Arial';
          c.fillStyle = 'white';
          c.shadowBlur = 8;
          c.shadowColor = '#5e193b';
          c.fillText(deco[i], 624, top + 490);
          c.restore();
        });
        c.font = 'bold 30px Arial';
        c.fillText('GEMINI WONDERLAND   /   ' + new Date().toLocaleDateString('sv-SE'), 44, 2415);
        c.drawImage(ink, 0, 0);
      }
      frame.value = flavor;
      frame.onchange = render;
      function btn(parent, t, fn) {
        let b = document.createElement('button');
        b.textContent = t;
        b.onclick = fn;
        $(parent).append(b);
        return b;
      }
      function select(i) {
        index = i;
        [...$('#pick10').children].forEach((b, j) => b.setAttribute('aria-pressed', i === j));
      }
      for (let i = 0; i < 4; i++) btn('#pick10', i + 1, () => select(i));
      select(0);
      [...catalog11.map((item) => item.src), ...catPics, '/stars/xiaowei/assets/wei-07.jpg'].forEach(
        (src, id) => {
          let a = new Image();
          images.push(a);
          a.onload = () => {
            if (canvas.isConnected && slots.includes(id)) render();
          };
          if(slots.includes(id))a.src=src;
          let b = btn('#thumb10', '', () => {
            if(!a.hasAttribute('src'))a.src=src;
            slots[index] = id;
            render();
          });
          let thumb = new Image();
          thumb.style.objectPosition = '50% ' + (vertical11[catalog11[id]?.id] || 23) + '%';
          thumb.alt = catalog11[id]?.title || '软软';
          thumb.loading='lazy';thumb.decoding='async';thumb.src=window.XiaoweiPhotoQuality.thumb(src);
          b.append(thumb);
        },
      );
      for (let s of ['♡', '✦', '🎀', '🐾', '🥛', ''])
        btn('#deco10', s || '无', () => {
          deco[index] = s;
          render();
        });
      $('#upload10').onchange = (e) => {
        let file = e.target.files[0];
        if (!file) return;
        if (!/^image\/(jpeg|png|webp|gif|avif|heic|heif)$/i.test(file.type) || file.size > 24 * 1024 * 1024) {
          msg.textContent = '请使用小于 24 MB 的照片';
          e.target.value = '';
          return;
        }
        let i = index,
          a = new Image(),
          url = URL.createObjectURL(file);
        a.onload = () => {
          slots[i] = images.push(a) - 1;
          render();
          URL.revokeObjectURL(url);
        };
        a.onerror = () => {
          msg.textContent = '照片无法读取，请试试 JPG 或 PNG';
          URL.revokeObjectURL(url);
        };
        a.src = url;
        e.target.value = '';
      };
      $('#pen10').onclick = (e) => {
        penOn = !penOn;
        e.target.setAttribute('aria-pressed', penOn);
        canvas.style.touchAction = penOn ? 'none' : 'auto';
      };
      $('#wipe10').onclick = () => {
        brush.clearRect(0, 0, 800, 2480);
        render();
      };
      function pos(e) {
        let r = canvas.getBoundingClientRect();
        return [((e.clientX - r.left) * 800) / r.width, ((e.clientY - r.top) * 2480) / r.height];
      }
      canvas.onpointerdown = (e) => {
        let p = pos(e);
        if (!penOn) {
          select(Math.max(0, Math.min(3, Math.floor((p[1] - 130) / 555))));
          return;
        }
        canvas.setPointerCapture(e.pointerId);
        drawing = true;
        brush.beginPath();
        brush.moveTo(...p);
      };
      canvas.onpointermove = (e) => {
        if (drawing) {
          brush.lineTo(...pos(e));
          brush.stroke();
          render();
        }
      };
      canvas.onlostpointercapture = () => (drawing = false);
      $('#print10').onclick = () => {
        try {
          if (!slots.every((i) => images[i].naturalWidth)) throw Error();
          render();
          let link = document.createElement('a');
          link.download = 'Xiaowei-0609.png';
          link.href = canvas.toDataURL();
          link.click();
          if (!reduce.matches)
            canvas.animate([{ opacity: 0.1, transform: 'translateY(-12px)' }, { opacity: 1 }], 600);
          msg.textContent = '已生成 800 × 2480 PNG';
        } catch {
          msg.textContent = '请等四张照片加载完成后再保存。';
        }
      };
    }

    // 06.09 collection. Stable IDs 1–10 retain the legacy album order.
    {
      const deck = $('#deck'),
        storeKey = 'secret13',
        groups = ['经典写真', ...stages.slice(0, 4), '软软珍藏'];
      let deckCloudTip = $('#deckCloudTip');
      if (!deckCloudTip && $('#balance69')) {
        deckCloudTip = document.createElement('div');
        deckCloudTip.id = 'deckCloudTip';
        $('#balance69').after(deckCloudTip);
      }
      const tiers = [
        ['SP', 1, [1, 30, 53, 12, 11, 60], '#962454'],
        ['UR', 4, [9, 8, 29, 27, 33, 45, 39, 50, 67], '#89500c'],
        ['SSR', 15, [2, 5, 13, 15, 21, 26, 36, 44, 46, 51, 59, 62, 63, 69], '#58399a'],
        [
          'SR',
          30,
          [3, 4, 7, 10, 14, 17, 18, 19, 23, 24, 28, 32, 34, 35, 40, 42, 47, 52, 54, 61, 68],
          '#126576',
        ],
        ['R', 50, [], '#525568'],
      ];
      const cards = [
        ...original11,
        ...looks.slice(1).map((_, i) => look11(i + 1)),
        ...catPics.map((src, i) => ({ src, title: catNames[i] })),
      ].map((item, i) => {
        const id = i + 1,
          group =
            i < 10 ? 0 : i >= 59 ? 5 : 1 + series11.slice(0, 4).findIndex((ids) => ids.includes(id - 10));
        const tier = tiers.find((t) => t[2].includes(id)) || tiers[4];
        if (tier === tiers[4]) tier[2].push(id);
        if (id === 7) item = { src: '/stars/xiaowei/assets/wei-07.jpg', title: '金灯夜游' };
        return { ...item, id, group, rank: tier[0], color: tier[3] };
      });
      // The show only borrows cards the fan has actually collected.
      liveCards = () => {
        const { data } = state();
        return cards.filter((c) => data.counts[c.id - 1]).slice(0, 10);
      };
      const filters = $('#filters69'),
        rates = $('#rates69');
      rates.innerHTML = tiers
        .map(
          ([rank, prob, ids, color]) =>
            '<span style="color:' +
            color +
            '">' +
            rank +
            ' ' +
            prob +
            '%<small>' +
            ids.length +
            ' 款</small></span>',
        )
        .join('');
      for (const [sel, values] of [
        ['#series69', groups],
        ['#rank69', tiers.map((t) => t[0])],
      ])
        values.forEach((v) => $(sel).add(new Option(v, v)));
      // V12 numbers and today's spent draws survive the edition change. Card 07 keeps its count.
      const activeIds = cards.map((c) => c.id),
        validId = (id) => Number.isInteger(id) && id >= 1 && id <= cards.length;
      function getLegacy() {
        const pink = XW.get('xiaowei-pink-flash-v3', []),
          previous = XW.get('xw:photo-cards-v1', []);
        return order.map((id) =>
          Number(
            (Array.isArray(pink) && pink.includes(id)) ||
              (Array.isArray(previous) && previous.includes('card-' + pad(id))),
          ),
        );
      }
      const legacy = getLegacy();
      function state() {
        if (cloudReady()) {
          const snap = cloud().snapshot();
          const cs = snap.state;
          const counts = cards.map((_, i) => integer(cs.counts?.[i]));
          const d = snap.today;
          const used = cs.used && typeof cs.used === 'object' ? { ...cs.used } : {};
          const data = { counts, used };
          const item = cs.pending;
          if (validId(item?.id) && counts[item.id - 1]) {
            data.pending = {
              id: item.id,
              source: item.source === 'forge' ? 'forge' : 'draw',
              first: !!item.first,
              last: !!item.last && counts.every(Boolean),
              ticket: typeof item.ticket === 'string' ? item.ticket : 'cloud-' + item.id,
            };
          }
          return {
            data,
            d,
            limit: snap.limit,
            left: snap.left,
            signed: snap.signed,
            total: snap.totalCards,
          };
        }
        const current = get(storeKey, null),
          old = get('collection69', null);
        const raw = Array.isArray(current?.counts) ? current : old;
        const d = day(new Date()),
          days = new Set(datesOf(get('dates', []))),
          signed = days.has(d);
        const counts = cards.map((_, i) => Math.max(legacy[i] || 0, integer(raw?.counts?.[i])));
        const used = { [d]: integer(raw?.used?.[d]) },
          data = { counts, used };
        const item = raw?.pending;
        if (validId(item?.id) && counts[item.id - 1]) {
          data.pending = {
            id: item.id,
            source: item.source === 'forge' ? 'forge' : 'draw',
            first: !!item.first,
            last: !!item.last && counts.every(Boolean),
            ticket: typeof item.ticket === 'string' ? item.ticket : 'legacy-' + item.id,
          };
        }
        const limit = signed ? 7 * days.size : 0,
          left = Math.max(0, limit - used[d]);
        return { data, d, limit, left, signed, total: counts.filter(Boolean).length };
      }
      function refresh() {
        const { data, total, left, limit, signed } = state();
        $('#progress').textContent = '已收藏 ' + total + ' / 69' + (total === 69 ? ' ♡ 全套集齐' : '');
        $('#meter').innerHTML = '<i class="yes" style="flex:none;width:' + (total / 69) * 100 + '%"></i>';
        const info = signed ? '今日剩余 ' + left + ' / ' + limit + ' 抽' : '今日尚未签到';
        $('#quota69').textContent = $('#balance69').textContent = info;
        if ($('#hint')) {
          const st = cloud()?.status?.() || 'guest';
          const canLogin = parent !== window;
          if (cloudReady()) {
            $('#hint').textContent =
              '每日签到后可抽 7 × 累计签到天数次，当天有效（北京时间结算）。每次独立抽取，允许重复。同等级内等概率，收藏已同步至云端。';
          } else if (st === 'needs_choice') {
            $('#hint').innerHTML =
              '每日签到后可抽 7 × 累计签到天数次，当天有效。已登录账号，请先在顶部选择继承本机记录或全新开始。<button type="button" class="xw-cloud-link" data-cloud-act="choice">去选择 →</button>';
          } else if (st === 'unavailable') {
            $('#hint').textContent =
              '每日签到后可抽 7 × 累计签到天数次，当天有效。每次独立抽取，允许重复。同等级内等概率，当前云存档暂未启用，收藏保存在本机。';
          } else {
            $('#hint').innerHTML =
              '每日签到后可抽 7 × 累计签到天数次，当天有效。每次独立抽取，允许重复。同等级内等概率，当前仅保存在本机浏览器，登录后可云端同步。' +
              (canLogin ? '<button type="button" class="xw-cloud-link" data-cloud-act="login">去登录 →</button>' : '');
          }
        }
        if (deckCloudTip) deckCloudTip.innerHTML = cloudTip('69 款小卡与卡册');
        document.querySelectorAll('.draw').forEach((b) => {
          b.disabled = signed && !left && !data.pending;
          b.textContent = data.pending
            ? '继续揭晓'
            : !signed
              ? '签到解锁抽卡'
              : !left
                ? '今日已抽完'
                : b.closest('.hero')
                  ? '✦ 抽小卡'
                  : '✦ 抽一张';
        });
        $('.mapLink').textContent = total === 69 ? '✦ 重温终章' : '✧ 寻找散落的双子星';
      }
      function pick() {
        let x = Math.random() * 100;
        const ids = tiers.find((t) => (x -= t[1]) < 0)[2];
        return cards[ids[Math.floor(Math.random() * ids.length)] - 1];
      }
      const extra = $('#extra13'),
        bonus = { id: 70, rank: 'SECRET', title: '第 69 颗星', src: pics[13], color: '#9c355b' };
      let page = 0,
        selection = 0,
        visible = [],
        spread = [],
        motion = 0;
      function readPrefs() {
        const raw = cloudReady() ? cloud().state().binder : get('binder13', null),
          custom = unique(raw?.order, validId);
        return {
          order: [...custom, ...activeIds.filter((id) => !custom.includes(id))],
          skin: integer(raw?.skin) % 3,
          pin: validId(raw?.pin) ? raw.pin : 0,
          locks: unique(raw?.locks, validId),
        };
      }
      let prefs = readPrefs(),
        cancelHold = () => {},
        stepDirection = null,
        revealingCloud = false;
      function coverCard() {
        const card = cards[prefs.pin - 1],
          img = $('.stack img');
        const url = card && state().data.counts[card.id - 1] ? card.src : pics[6];
        if(img.getAttribute('src')!==photos.thumb(url))photos.tile(img,url);
      }
      async function remember() {
        if (cloudGuard()) {
          prefs = readPrefs();
          coverCard();
          return false;
        }
        if (cloudReady()) {
          coverCard();
          const res = await cloud().act({
            action: 'binder',
            order: prefs.order,
            skin: prefs.skin,
            pin: prefs.pin,
            locks: prefs.locks,
          });
          if (!res) {
            prefs = readPrefs();
            coverCard();
            return false;
          }
          return true;
        }
        save('binder13', prefs);
        coverCard();
        return true;
      }
      coverCard();
      const locked = (fn) => XW.lock('gemini-draw', fn);
      function view(mode, title, html = '') {
        cancelHold();
        stepDirection = null;
        const previous = deck.open ? deck.dataset.mode : null,
          top = deck.scrollTop;
        motion++;
        deck.dataset.mode = mode;
        deck.removeAttribute('data-rank');
        delete deck.dataset.foil;
        $('#shelf').hidden = mode !== 'album';
        $('#result').hidden = mode !== 'card';
        extra.hidden = !$('#result').hidden || !$('#shelf').hidden;
        extra.innerHTML = html;
        $('#status').textContent = title;
        if (!deck.open) deck.showModal();
        deck.scrollTop = previous === mode && mode === 'album' ? top : 0;
        if (previous !== mode)
          XW.enter(mode === 'card' ? $('#result') : mode === 'album' ? $('#shelf') : extra);
      }

      function cat13() {
        return '<div class="courier">' + kitty.querySelector('svg').outerHTML + '<b>♡</b></div>';
      }
      function commit(data, card, source) {
        const first = !data.counts[card.id - 1]++;
        data.pending = {
          id: card.id,
          ticket: XW.uuid(),
          first,
          source,
          last: first && data.counts.every(Boolean),
        };
        save(storeKey, data);
        refresh();
        unpack(data.pending);
      }
      async function draw() {
        clock();
        if (cloudGuard()) return;
        const { data, signed, left, d } = state();
        if (data.pending) return unpack(data.pending);
        if (!signed) {
          deck.close();
          $('#signIn').click();
          refresh();
          return;
        }
        if (!left) {
          refresh();
          return;
        }
        if (cloudReady()) {
          const res = await cloud().act({ action: 'draw' });
          if (!res) {
            refresh();
            return;
          }
          refresh();
          if (res.state.pending) unpack(res.state.pending);
          return;
        }
        const card = pick();
        data.used[d] = (data.used[d] || 0) + 1;
        commit(data, card, 'draw');
      }
      function unpack(p) {
        const card = cards[p.id - 1];
        photos.detail($('#picked'),card.src);
        if (p.source === 'forge') return scratch(card, p);
        view(
          'pack',
          'GEMINI  /  VOL. 14',
          '<div class="package"><div class="insert">✦<br>06 / 09</div><div class="jacket"><small>THE SECRET ERA</small><strong>XW</strong><i>Gemini</i><span>✦　06　09　✦</span><div class="wrap13"></div></div></div><p id="guide13"></p><button class="pill dark" id="step13"></button><button id="skip13">跳过动画</button>',
        );
        const area = $('.package');
        let step = 0,
          start = null;
        function advance() {
          if (step === 3) return scratch(card, p);
          area.dataset.step = step;
          $('#guide13').textContent = ['横划封条，拆开透明包装', '向右抽出写真册', '向上滑，取出夹层小卡'][
            step
          ];
          $('#step13').textContent = ['撕开封条', '抽出写真册', '取出小卡'][step++];
        }
        advance();
        $('#step13').onclick = advance;
        $('#skip13').onclick = () => finish(p, true);
        area.onpointerdown = (e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          start = { id: e.pointerId, x: e.clientX, y: e.clientY };
          area.setPointerCapture(e.pointerId);
        };
        area.onpointerup = (e) => {
          if (!start || start.id !== e.pointerId) return;
          const dx = e.clientX - start.x,
            dy = e.clientY - start.y;
          if (
            step === 3
              ? -dy > 28 && -dy > Math.abs(dx)
              : Math.abs(dx) > Math.abs(dy) && (step === 2 ? dx : Math.abs(dx)) > 28
          )
            advance();
          start = null;
        };
        area.onpointercancel = area.onlostpointercapture = () => (start = null);
      }
      function finish(p, skip = false) {
        const stamp = motion;
        locked(async () => {
          const { data } = state();
          if (!deck.open || motion !== stamp) return;
          if (data.pending?.ticket !== p.ticket) return album();
          if (cloudReady()) {
            revealingCloud = true;
            let res;
            try {
              res = await cloud().act({ action: 'reveal', ticket: p.ticket });
            } finally {
              revealingCloud = false;
            }
            if (!res || !deck.open || motion !== stamp) return;
            refresh();
            reveal(cards[p.id - 1], { ...p, skip });
            return;
          }
          delete data.pending;
          save(storeKey, data);
          refresh();
          reveal(cards[p.id - 1], { ...p, skip });
        });
      }

      const palette = {
        R: ['#e8ded5', '#fffdf5', '#cbb9ad', '拍立得'],
        SR: ['#f3b7d3', '#fff9ef', '#df9fbf', '珠光闪粉'],
        SSR: ['#ad95ff', '#acfaff', '#ffabe3', '彩虹镭射'],
        UR: ['#667387', '#fff', '#a9b8d2', '液态银'],
        SP: ['#ffb558', '#fff7c6', '#fa76bd', '双子星降临'],
        SECRET: ['#b092ef', '#fff1ca', '#ff9cc8', '星河纪念'],
      };
      function scratch(card, p) {
        if (state().data.pending?.ticket !== p.ticket) return album();
        view(
          'scratch',
          p.source === 'forge' ? '合成成功 · 揭晓新等级' : '揭晓你的星光',
          '<div id="scratch13"><img alt=""><canvas width="320" height="448" aria-label="划开涂层"></canvas></div><p>在卡面上滑动，刮开星尘</p><button class="pill dark" id="clear13">直接揭晓</button>',
        );
        deck.dataset.foil = card.rank;
        if (p.source === 'forge' && !reduce.matches)
          $('#scratch13').animate(
            [
              { transform: 'perspective(700px) rotateY(90deg) scale(.4)', filter: 'brightness(3)' },
              { transform: 'none', filter: 'none' },
            ],
            800,
          );
        const [a, b, c] = palette[card.rank],
          level = 5 - tiers.findIndex((t) => t[0] === card.rank);
        const cv = $('#scratch13 canvas'),
          ctx = cv.getContext('2d', { willReadFrequently: true }),
          img = $('#scratch13 img');
        img.alt = '待揭晓的小卡';
        photos.tile(img,card.src);
        if ([6, 16].includes(card.id)) img.style.objectFit = 'contain';
        let g = ctx.createLinearGradient(0, 0, 300, 448);
        for (let j = 0; j <= level * 2; j++) g.addColorStop(j / (level * 2), [a, b, c, b][j % 4]);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 320, 448);
        ctx.strokeStyle = '#ffffffcc';
        ctx.strokeRect(12, 12, 296, 424);
        for (let i = 0; i < level * 43; i++) {
          ctx.fillStyle = i % 2 ? '#ffffffbc' : '#50345022';
          ctx.font = 5 + (i % 16) + 'px Georgia';
          ctx.fillText(['·', '✧', '✦', '◇', '★'][level - 1], (i * 137) % 320, (i * i * 13) % 448);
        }
        ctx.textAlign = 'center';
        ctx.fillStyle = '#40203f';
        ctx.font = 'italic bold 72px Georgia';
        ctx.fillText('XW', 160, 225);
        ctx.font = 'bold 13px Georgia';
        ctx.fillText('S C R A T C H    ✦    0 6 0 9', 160, 260);
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 62;
        ctx.lineCap = 'round';
        let lastPoint,
          done = false,
          frame13 = 0, lastCheck = 0;
        function clear() {
          if (done) return;
          done = true;
          finish(p);
        }
        function rub(e) {
          if (done || !cv.hasPointerCapture(e.pointerId)) return;
          let r = cv.getBoundingClientRect(),
            pt = [((e.clientX - r.left) * 320) / r.width, ((e.clientY - r.top) * 448) / r.height];
          ctx.beginPath();
          ctx.moveTo(...(lastPoint || pt));
          ctx.lineTo(...pt);
          ctx.stroke();
          lastPoint = pt;
          if (frame13++ % 3 === 0 && !reduce.matches) {
            const host = cv.parentElement,
              x = e.clientX - r.left,
              y = e.clientY - r.top;
            if (level !== 4) burst(host, x, y, level);
            let fx = document.createElement('i');
            fx.className = 'trace13';
            fx.style.left = x + 'px';
            fx.style.top = y + 'px';
            host.append(fx);
            const paths = [
              ['translate(-8px,28px) rotate(95deg)'],
              ['translate(0,-38px) scale(.5)'],
              ['rotate(-40deg) scaleX(6)'],
              ['scale(5)'],
              ['rotate(165deg) scale(3.8)'],
            ];
            fx.animate(
              [
                { opacity: 1, transform: 'scale(.5)' },
                { opacity: 0, transform: paths[level - 1][0] },
              ],
              310 + level * 95,
            ).onfinish = () => fx.remove();
          }
          const now=performance.now();
          if(now-lastCheck>110){lastCheck=now;check()}
        }
        function check() {
          let pixels = ctx.getImageData(0, 0, 320, 448).data,
            n = 0;
          for (let j = 3; j < pixels.length; j += 68) if (!pixels[j]) n++;
          if (n > (pixels.length / 68) * 0.42) clear();
        }
        cv.onpointerdown = (e) => {
          if (!e.isPrimary || e.button !== 0) return;
          lastPoint = null;
          cv.setPointerCapture(e.pointerId);
          rub(e);
        };
        cv.onpointermove = rub;
        cv.onlostpointercapture = () => {
          lastPoint = null;
          if (cv.isConnected && deck.open) check();
        };
        $('#clear13').onclick = clear;
      }
      function burst(host, x, y, count) {
        if (reduce.matches) return;
        for (let i = 0; i < count; i++) {
          const part = document.createElement('i');
          part.className = 'dust13';
          part.textContent = ['·', '✧', '✦', '◇', '★'][i % 5];
          part.style.cssText =
            'left:' + x + 'px;top:' + y + 'px;color:' + ['#fff', '#ffdf95', '#abfaff', '#ffc2ea'][i % 4];
          host.append(part);
          let angle = Math.random() * 6.28,
            dist = 18 + Math.random() * Math.min(235, 30 * count);
          part.animate(
            [
              { transform: 'scale(.7)' },
              {
                transform:
                  'translate(' +
                  Math.cos(angle) * dist +
                  'px,' +
                  Math.sin(angle) * dist +
                  'px) rotate(130deg) scale(1.5)',
                opacity: 0,
              },
            ],
            450 + Math.min(count, 10) * 60,
          ).onfinish = () => part.remove();
        }
      }
      function reveal(card, p) {
        const { id, title, src, color, rank, group } = card,
          { data, total } = state(),
          secret = id === 70;
        view(
          'card',
          secret
            ? '隐藏纪念卡 · 70'
            : (p ? (p.first ? '新卡 ✦' : '再次相遇') : '收藏') +
                ' · ' +
                groups[group] +
                ' ×' +
                data.counts[id - 1],
        );
        $('#front .autograph')?.remove();
        if (rank === 'SP' || secret)
          $('#front').insertAdjacentHTML(
            'beforeend',
            '<svg class="autograph" viewBox="0 0 125 60" aria-hidden="true"><path d="M6 20Q24 -1 34 43M46 5Q13 50 6 43Q0 40 57 13Q45 62 70 17Q52 73 108 4M32 52Q75 36 117 36" fill="none" stroke="#fff7c3" stroke-width="3" stroke-linecap="round"/></svg>',
          );
        deck.dataset.rank = rank;
        deck.style.setProperty('--rarity', color);
        flip.classList.remove('flipped');
        flip.setAttribute('aria-pressed', 'false');
        photos.detail($('#picked'),src);
        $('#picked').alt = title;
        $('#picked').style.objectFit = [6, 16].includes(id) ? 'contain' : 'cover';
        $('#picked').style.objectPosition = id >= 60 && !secret ? positions[id - 60] : '50% 30%';
        $('#label').textContent = rank + '  /  ' + pad(id) + '　' + title;
        $('#flip .backside i').textContent = secret ? '小唯与软软' : groups[group];
        flip.style.cssText = '';
        $('#craft').innerHTML = palette[rank][3] + ' · 点击翻面';
        $('#after13').innerHTML = secret
          ? '小唯与软软　♡　收藏纪念'
          : (p?.first ? '<button id="lit13">✦ 第 ' + total + ' 颗双子星亮了</button>' : '') +
            '<button id="pin13">' +
            (prefs.pin === id ? '取消首页展示' : '设为收藏区封面') +
            '</button><button id="lock13">' +
            (prefs.locks.includes(id) ? '解锁合成' : '锁定副本') +
            '</button>';
        if (!secret) {
          if ($('#lit13')) $('#lit13').onclick = map13;
          $('#pin13').onclick = async () => {
            if (cloudGuard()) return;
            const btn = $('#pin13');
            if (btn) btn.disabled = true;
            const stamp = motion;
            const prev = readPrefs();
            prefs = { ...prev, order: prev.order.slice(), locks: prev.locks.slice(), pin: prev.pin === id ? 0 : id };
            const ok = await remember();
            if (!ok) {
              prefs = readPrefs();
              coverCard();
            }
            if (deck.open && deck.dataset.mode === 'card' && motion === stamp) reveal(card);
          };
          $('#lock13').onclick = async () => {
            if (cloudGuard()) return;
            const btn = $('#lock13');
            if (btn) btn.disabled = true;
            const stamp = motion;
            const prev = readPrefs();
            prefs = {
              ...prev,
              order: prev.order.slice(),
              locks: prev.locks.includes(id) ? prev.locks.filter((n) => n !== id) : [...prev.locks, id],
            };
            const ok = await remember();
            if (!ok) {
              prefs = readPrefs();
              coverCard();
            }
            if (deck.open && deck.dataset.mode === 'card' && motion === stamp) reveal(card);
          };
        }
        if (p) {
          const tier = 5 - tiers.findIndex((t) => t[0] === rank);
          if (!reduce.matches && !p.skip) {
            $('#front').animate(
              [
                { transform: 'translateY(32px) scale(.75) rotate(-6deg)', opacity: 0 },
                { transform: 'none', opacity: 1 },
              ],
              330 + tier * 90,
            );
            burst($('#craft'), $('#craft').clientWidth / 2, 90, tier * tier * 2);
          }
          if (rank === 'SP') {
            $('#craft').insertAdjacentHTML('beforeend', cat13());
            if (!reduce.matches && !p.skip)
              $('#craft .courier').animate(
                [{ translate: '-180px 0' }, { translate: '0 -24px' }, { translate: '0 0' }],
                1100,
              );
          }
          if (p.last) {
            const stamp = motion;
            setTimeout(
              () => {
                if (deck.open && stamp === motion) map13();
              },
              reduce.matches ? 900 : 2450,
            );
          }
        }
      }
      function forge() {
        prefs = readPrefs();
        const { data } = state();
        if (data.pending) return unpack(data.pending);
        view(
          'forge',
          '重复卡合成',
          '<h2>Star Press</h2><p>5 张同级副本换 1 张随机上级卡。保留每款最后一张，锁定的副本不会消耗。合成不扣抽数，结果可能重复。</p><div id="press13"></div><div id="tray13"></div><p id="recipe13">点选 5 张副本，可重复选择同款。</p><button id="reset13">重选</button><button class="pill dark" id="make13" disabled>开始合成</button><button id="back13">卡册</button>',
        );
        let chosen = [],
          tier = 4;
        const available = (i) => (prefs.locks.includes(i) ? 0 : Math.max(0, data.counts[i - 1] - 1));
        tier =
          [4, 3, 2, 1].find((i) => tiers[i][2].reduce((n, id) => n + available(id), 0) >= 5) ??
          [4, 3, 2, 1].find((i) => tiers[i][2].some(available)) ??
          4;
        function render() {
          $('#press13').replaceChildren();
          $('#tray13').replaceChildren();
          for (let i = 4; i > 0; i--) {
            let [name, , ids] = tiers[i],
              b = document.createElement('button');
            b.textContent = name + ' · ' + ids.reduce((n, id) => n + available(id), 0);
            b.setAttribute('aria-pressed', i === tier);
            b.onclick = () => {
              tier = i;
              chosen = [];
              render();
            };
            $('#press13').append(b);
          }
          for (const id of tiers[tier][2].filter(available)) {
            let b = document.createElement('button'),
              left = available(id) - chosen.filter((n) => n === id).length;
            b.innerHTML = '<img alt="">' + pad(id) + ' ×' + left;
            b.dataset.card = id;
            b.setAttribute('aria-label', cards[id - 1].title + '，还可选 ' + left + ' 张');
            b.firstChild.loading='lazy';photos.tile(b.firstChild,cards[id - 1].src);
            b.disabled = !left || chosen.length >= 5;
            b.onclick = () => {
              chosen.push(id);
              render();
            };
            $('#tray13').append(b);
          }
          if (!$('#tray13').children.length) $('#tray13').textContent = '这个等级还没有可用副本';
          $('#recipe13').textContent =
            '已选 ' +
            chosen.length +
            ' / 5　→　' +
            tiers[tier - 1][0] +
            (chosen.length ? '　' + chosen.map(pad).join(' · ') : '');
          $('#make13').disabled = chosen.length !== 5;
        }
        $('#reset13').onclick = () => {
          chosen = [];
          render();
        };
        $('#back13').onclick = album;
        const stamp = motion;
        $('#make13').onclick = () => {
          if (chosen.length !== 5) return;
          if (cloudGuard()) return;
          $('#make13').disabled = true;
          locked(async () => {
            if (!deck.open || motion !== stamp) return;
            prefs = readPrefs();
            const fresh = state().data;
            if (fresh.pending || chosen.length !== 5) return forge();
            if (cloudReady()) {
              const ids = chosen.slice();
              const res = await cloud().act({ action: 'forge', ids });
              if (!res || !deck.open || motion !== stamp) return;
              chosen = [];
              refresh();
              if (res.state.pending) unpack(res.state.pending);
              else album();
              return;
            }
            for (const id of chosen) {
              if (!tiers[tier][2].includes(id) || fresh.counts[id - 1] <= 1 || prefs.locks.includes(id))
                return forge();
              fresh.counts[id - 1]--;
            }
            const ids = tiers[tier - 1][2];
            chosen = [];
            commit(fresh, cards[ids[Math.floor(Math.random() * ids.length)] - 1], 'forge');
          });
        };
        render();
      }

      let editing = false;
      const bindings = ['#c0809a', '#8274ad', '#426282'];
      function album() {
        const { data, total } = state(),
          slots = $('#slots');
        if (data.pending) return unpack(data.pending);
        view('album', '我的卡册　' + total + ' / 69');
        visible = prefs.order
          .map((id) => cards[id - 1])
          .filter(
            (c) =>
              (!$('#series69').value || groups[c.group] === $('#series69').value) &&
              (!$('#rank69').value || c.rank === $('#rank69').value),
          );
        const pages = Math.ceil(visible.length / 8) || 1;
        page = Math.max(0, Math.min(pages - 1, page));
        spread = visible.slice(page * 8, page * 8 + 8);
        photos.warmTiles(visible.slice((page+1)*8,(page+2)*8).filter(c=>data.counts[c.id-1]).map(c=>c.src));
        slots.replaceChildren();
        $('#binder').style.setProperty('--binding', bindings[prefs.skin]);
        for (const card of spread) {
          const { id, rank, color, src, title } = card,
            num = data.counts[id - 1],
            b = document.createElement('button');
          b.dataset.card = id;
          b.setAttribute(
            'aria-label',
            pad(id) + ' · ' + rank + ' · ' + (num ? title + '，已拥有 ' + num + ' 张' : '尚未收藏'),
          );
          b.setAttribute('aria-disabled', String(!num));
          b.tabIndex = num ? 0 : -1;
          b.style.setProperty('--rarity', color);
          b.classList.toggle('selected13', selection === id);
          b.classList.toggle('locked13', prefs.locks.includes(id));
          b.innerHTML =
            '<b>' +
            rank +
            '</b><span>' +
            pad(id) +
            (num ? ' ×' + num : '') +
            (prefs.pin === id ? ' ♥' : '') +
            '</span>';
          if (num) {
            let img = new Image();
            photos.tile(img,src);
            img.alt = title;
            img.draggable = false;
            b.prepend(img);
            b.onclick = async () => {
              if (clickedByDrag) return;
              if (!editing) return reveal(card);
              if (!selection) {
                selection = id;
                album();
                return;
              }
              if (selection === id) {
                selection = 0;
                album();
                return;
              }
              if (cloudGuard()) return;
              const prev = readPrefs();
              const nextOrder = prev.order.slice();
              const a = nextOrder.indexOf(selection),
                z = nextOrder.indexOf(id);
              if (a === -1 || z === -1) {
                selection = 0;
                album();
                return;
              }
              nextOrder[a] = id;
              nextOrder[z] = selection;
              selection = 0;
              prefs = { ...prev, order: nextOrder, locks: prev.locks.slice() };
              album();
              const ok = await remember();
              if (!ok) {
                prefs = readPrefs();
                coverCard();
                if (deck.open && deck.dataset.mode === 'album') album();
              }
            };
          }
          slots.append(b);
        }
        if (!spread.length) slots.textContent = '暂无匹配卡片';
        $('#tools13').innerHTML =
          '<div><button id="prev13">← 上页</button>　' +
          pad(page + 1) +
          ' / ' +
          pad(pages) +
          '　<button id="next13">下页 →</button></div><small>' +
          (editing
            ? selection
              ? '已选 ' + pad(selection) + ' 号，再选一张交换位置'
              : '选择两张已收集的卡，可跨页互换'
            : '左右滑动翻页 · 轻触或长按查看') +
          '</small><div><button id="skin13">换册皮</button><button id="sort13">' +
          (editing ? '完成整理' : '整理卡位') +
          '</button><button id="export13">保存本页</button></div><button id="smelt13">重复卡合成</button><button id="sky13">✧ ' +
          (total === 69 ? '重温终章' : '星图') +
          '</button>';
        function turn(dir) {
          if (!deck.open || deck.dataset.mode !== 'album') return;
          if (page + dir < 0 || page + dir >= pages) return;
          slots.getAnimations().forEach(anim=>anim.cancel());
          page += dir;
          album();
          if (!reduce.matches)
            slots.animate(
              [
                { transform: 'translateX(' + dir * 12 + 'px)', opacity: 0.65 },
                { transform: 'none', opacity: 1 },
              ],
              {duration:165,easing:'ease-out'},
            );
        }
        $('#prev13').disabled = !page;
        $('#next13').disabled = page >= pages - 1;
        $('#prev13').onclick = () => turn(-1);
        $('#next13').onclick = () => turn(1);
        $('#skin13').onclick = async () => {
          if (cloudGuard()) return;
          const prev = readPrefs();
          prefs = {
            ...prev,
            order: prev.order.slice(),
            locks: prev.locks.slice(),
            skin: (prev.skin + 1) % bindings.length,
          };
          album();
          const ok = await remember();
          if (!ok) {
            prefs = readPrefs();
            coverCard();
            if (deck.open && deck.dataset.mode === 'album') album();
          }
        };
        $('#sort13').onclick = () => {
          editing = !editing;
          selection = 0;
          album();
        };
        $('#export13').onclick = exportPage;
        $('#smelt13').onclick = forge;
        $('#sky13').onclick = map13;
        stepDirection = turn;
        let press = null,
          timer,
          clickedByDrag = false;
        const clear = () => {
          clearTimeout(timer);
          press = null;
        };
        cancelHold = clear;
        slots.onpointerdown = (e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          clear();
          clickedByDrag = false;
          const target = e.target.closest('button');
          press = { x: e.clientX, y: e.clientY, id: e.pointerId };
          if (target && target.getAttribute('aria-disabled') === 'false' && !editing)
            timer = setTimeout(() => {
              if (deck.open && deck.dataset.mode === 'album' && target.isConnected && press) {
                press = null;
                target.click();
              }
            }, 520);
        };
        slots.onpointermove = (e) => {
          if (!press || e.pointerId !== press.id) return;
          if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) {
            clearTimeout(timer);
            clickedByDrag = true;
          }
        };
        slots.onpointerleave = (e) => {
          if (e.pointerType === 'mouse') clear();
        };
        slots.onpointercancel = clear;
        slots.onpointerup = (e) => {
          if (!press || e.pointerId !== press.id) return;
          const dx = e.clientX - press.x,
            dy = e.clientY - press.y;
          clear();
          if (Math.abs(dx) > 35 && Math.abs(dx) > Math.abs(dy)) turn(dx < 0 ? 1 : -1);
          setTimeout(() => (clickedByDrag = false), 0);
        };
      }
      async function exportPage() {
        const button = $('#export13');
        if (!button || button.disabled) return;
        button.disabled = true;
        button.textContent = '生成中…';
        try {
          const cv = document.createElement('canvas'),
            pen = cv.getContext('2d'),
            items = spread.slice(),
            { data } = state(),
            num = page + 1;
          cv.width = 1440;
          cv.height = 1100;
          pen.fillStyle = bindings[prefs.skin];
          pen.fillRect(0, 0, 1440, 1100);
          pen.fillStyle = 'white';
          pen.font = 'italic 48px Georgia';
          pen.fillText('Gemini    /    The Secret Era', 50, 75);
          pen.fillText('XW   ·   ' + pad(num), 1180, 75);
          for (let [i, c] of items.entries()) {
            const x = 46 + Math.floor(i / 4) * 700 + Math.floor((i % 4) / 2) * 330,
              y = 118 + (i % 2) * 482;
            pen.fillStyle = '#fff4f8';
            pen.fillRect(x, y, 304, 452);
            if (data.counts[c.id - 1]) {
              const img = new Image();
              img.src = c.src;
              await img.decode();
              if (!img.naturalWidth) throw Error();
              const scale = Math.max(284 / img.width, 390 / img.height),
                w = 284 / scale,
                h = 390 / scale;
              pen.drawImage(img, (img.width - w) / 2, (img.height - h) * 0.3, w, h, x + 10, y + 10, 284, 390);
            }
            pen.fillStyle = c.color;
            pen.font = 'bold 22px Arial';
            pen.fillText(
              c.rank + '   ' + pad(c.id) + '   ' + (data.counts[c.id - 1] ? c.title : '✧'),
              x + 15,
              y + 433,
              275,
            );
          }
          const link = document.createElement('a');
          link.download = 'Gemini-' + pad(num) + '.png';
          link.href = cv.toDataURL();
          link.click();
          button.textContent = '已生成 PNG';
        } catch {
          button.textContent = '图片未就绪，请重试';
        } finally {
          button.disabled = false;
        }
      }

      function map13() {
        const { data, total } = state(),
          full = total === 69;
        if (data.pending) return unpack(data.pending);
        let svg = '',
          index = 0;
        for (let row = 0; row < 4; row++) {
          let coords = [],
            prev = false;
          for (let i = 0; i < (row ? 17 : 18); i++) {
            let u = i / (row ? 16 : 17),
              x = row < 2 ? 26 + 268 * u : row === 2 ? 94 : 226,
              y = row < 2 ? 32 + 34 * Math.sin(Math.PI * u) : 65 + 170 * u;
            if (row === 1) y = 300 - y;
            let lit = data.counts[index++] > 0;
            if (prev && lit)
              svg +=
                '<line x1="' +
                coords[0] +
                '" y1="' +
                coords[1] +
                '" x2="' +
                x +
                '" y2="' +
                y +
                '" stroke="#e7c8ff"/>';
            svg +=
              '<circle cx="' +
              x +
              '" cy="' +
              y +
              '" r="' +
              (lit ? 3.6 : 2.1) +
              '" fill="' +
              (lit ? '#fff2b6' : '#827998') +
              '"><title>' +
              pad(index) +
              (lit ? ' ' + cards[index - 1].title : ' 未收集') +
              '</title></circle>';
            coords = [x, y];
            prev = lit;
          }
        }
        view(
          'map',
          '寻找散落的 69 颗双子星',
          '<div id="night13"><svg viewBox="0 0 320 300">' +
            svg +
            (full
              ? '<text x="160" y="162" text-anchor="middle" fill="#ffdb9a" font-size="36" font-style="italic">XW</text>'
              : '') +
            '</svg><strong>' +
            total +
            ' / 69</strong></div>' +
            (full
              ? cat13() +
                '<p class="letter13">谢谢你，找到了全部的我。<br>无论是甜甜的我，还是酷酷的我，无论是舞台上的我，还是生活中的我，都很开心能被你喜欢。<br>第 69 颗星星，送给一直陪伴我的你。</p><button class="pill dark" id="gift13">拆开软软带来的隐藏卡</button>'
              : '<p>每收集一款新卡，就会点亮一颗星。<br>还差 ' +
                (69 - total) +
                ' 颗，软软在星河尽头等你。</p>') +
            '<button id="return13">回到卡册</button>',
        );
        if (full) $('#gift13').onclick = () => reveal(bonus);
        $('#return13').onclick = album;
      }
      filters.onchange = () => {
        page = 0;
        selection = 0;
        album();
      };
      deck.addEventListener('close',()=>{photos.warmTiles([]);photos.cancel($('#picked'))});
      $('#album').onclick = $('#list').onclick = album;
      document.addEventListener('keydown', (e) => {
        if (
          !deck.open ||
          deck.dataset.mode !== 'album' ||
          e.target.closest('select,input,textarea') ||
          !stepDirection ||
          e.ctrlKey ||
          e.altKey ||
          e.metaKey
        )
          return;
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          stepDirection(e.key === 'ArrowRight' ? 1 : -1);
        }
      });
      deck.addEventListener('close', () => {
        if (deck.open) return;
        motion++;
        cancelHold();
        stepDirection = null;
        selection = 0;
        editing = false;
      });
      flip.onclick = () => flip.setAttribute('aria-pressed', String(flip.classList.toggle('flipped')));
      let drawing = false;
      document.querySelectorAll('.draw').forEach(
        (b) =>
          (b.onclick = async () => {
            if (drawing) return;
            drawing = true;
            try {
              await locked(draw);
            } finally {
              drawing = false;
            }
          }),
      );

      $('.forgeLink').onclick = forge;
      $('.mapLink').onclick = map13;
      document.addEventListener('xw:passport-signed', () => {
        if (box.open) {
          let b = document.createElement('button');
          b.textContent = '去抽小卡 ✦';
          b.onclick = () => {
            box.close();
            if (embedMode && embedMode !== 'cards' && parent !== window) {
              parent.postMessage({ type: 'xiaowei:navigate', route: 'cards' }, location.origin);
            } else if ($('#wonderland').hidden) location.hash = 'collector';
            else $('#collector').scrollIntoView({ block: 'center' });
          };
          inside.prepend(b);
        }
      });
      document.addEventListener('xw:cloud-change', (e) => {
        found = readFound();
        if (scene === 4 && !found.includes(0)) {
          if (lock === 4) lock = null;
          setScene(autoScene());
        }
        fridge = readFridge();
        pats = readPats();
        prefs = readPrefs();
        refreshDays();
        coverCard();
        refresh();
        if (e.detail?.accountChanged) {
          if (deck.open) deck.close();
          if (W.open) W.close();
          if (box.open) box.close();
          return;
        }
        if (deck.open && deck.dataset.mode === 'album') album();
        else if (deck.open && deck.dataset.mode === 'forge') forge();
        else if (!revealingCloud && deck.open && ['scratch', 'pack'].includes(deck.dataset.mode) && !state().data.pending)
          album();
        if (W.open && $('#wTitle').textContent === 'Milk Shop') shop();
        else if (W.open && $('#wTitle').textContent === 'Secret Book') secrets();
        if (box.open && $('#heading').textContent === 'My Passport') passport(false);
      });
      document.addEventListener('passport69', refresh);
      addEventListener('storage', (e) => {
        const changed = e.key;
        if (changed === 'gemini.dates' || changed === null) refreshDays();
        if (changed === 'gemini.energy') {
          energy = integer(get('energy', 0));
          bar();
        }
        if (changed === 'gemini.fridge10') fridge = readFridge();
        if (changed === 'gemini.found10') found = readFound();
        if (['gemini.binder13', 'gemini.secret13', 'gemini.collection69', null].includes(changed)) {
          prefs = readPrefs();
          coverCard();
          refresh();
          if (deck.open && deck.dataset.mode === 'album') album();
          else if (deck.open && deck.dataset.mode === 'forge') forge();
          else if (deck.open && ['scratch', 'pack'].includes(deck.dataset.mode) && !state().data.pending)
            album();
        }
      });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
          clock();
          refreshDays();
        }
      });
      refresh();
    }

    // Load full gallery photos and ruanruan.mp4 on demand to avoid ~20MB eager downloads per visit.
  })();
})();

