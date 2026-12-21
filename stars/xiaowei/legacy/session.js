/* Shared preferences and visitor identity. No account or third-party scripts. */
(() => {
  'use strict';
  const temporary = new Map();
  const get = (key, def) => {
    if (temporary.has(key)) return temporary.get(key);
    try {
      return JSON.parse(localStorage.getItem(key)) ?? def;
    } catch {
      return def;
    }
  };
  let warned = false;
  const set = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      temporary.delete(key);
      return true;
    } catch {
      temporary.set(key, value);
      if (!warned) {
        warned = true;
        const hint = document.createElement('p');
        hint.className = 'storageHint';
        hint.role = 'status';
        hint.textContent = '浏览器没有开放本地存储。签到、收藏与草稿仅在本次打开期间有效。';
        document.getElementById('club').after(hint);
      }
      return false;
    }
  };
  function uuid() {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    return [...bytes]
      .map((v, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + v.toString(16).padStart(2, '0'))
      .join('');
  }
  const native = document.documentElement.dataset.guestbook === 'native';
  let token = native ? get('xw:visitor-token', '') : '';
  if (native && !/^[a-f0-9-]{72}$/i.test(token)) {
    token = uuid() + uuid();
    set('xw:visitor-token', token);
  }
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  let motion = get('xw:motion', null);
  const reduced = new EventTarget();
  Object.defineProperty(reduced, 'matches', { get: () => (motion === null ? preference.matches : !motion) });
  function apply() {
    document.body.classList.toggle('motion-off', reduced.matches);
    const btn = document.getElementById('motionToggle');
    btn.setAttribute('aria-pressed', String(!reduced.matches));
    btn.textContent = '页面动效 · ' + (reduced.matches ? '关' : '开');
    reduced.dispatchEvent(new Event('change'));
  }
  document.getElementById('motionToggle').onclick = () => {
    motion = reduced.matches;
    set('xw:motion', motion);
    apply();
  };
  preference.addEventListener?.('change', apply);
  apply();
  function animate(el, frames, ms = 360) {
    if (!el || reduced.matches || !el.animate) return;
    return el.animate(frames, { duration: ms, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  function enter(el) {
    animate(el, [
      { opacity: 0.4, transform: 'translate3d(0,12px,0)' },
      { opacity: 1, transform: 'translate3d(0,0,0)' },
    ]);
  }
  function signal(timeout = 10000) {
    if (AbortSignal.timeout) return AbortSignal.timeout(timeout);
    const c = new AbortController();
    setTimeout(() => c.abort(), timeout);
    return c.signal;
  }
  const copy = new Map(),
    queue = [];
  let working = 0;
  const parallel = navigator.connection?.saveData ? 1 : 2;
  function pump() {
    while (working < parallel && queue.length) {
      const src = queue.shift();
      working++;
      const i = new Image();
      i.decoding = 'async';
      i.fetchPriority = 'low';
      i.referrerPolicy = 'no-referrer';
      const done = () => {
        working--;
        i.onload = i.onerror = null;
        pump();
      };
      i.onload = done;
      i.onerror = () => {
        copy.delete(src);
        done();
      };
      i.src = src;
    }
  }
  // Prime every series at startup. The page and controls never wait for the queue.
  function prime(images) {
    for (const s of images)
      if (s && !copy.has(s)) {
        copy.set(s, true);
        queue.push(s);
      }
    pump();
  }
  const more = document.getElementById('moreMenu');
  document.getElementById('moreBtn').onclick = () => more.showModal();
  for (const a of document.querySelectorAll('dialog a[href^="#"]'))
    a.addEventListener('click', () => a.closest('dialog').close());
  const observe = new MutationObserver((changes) => {
    for (const { target } of changes) if (target.open) enter(target);
  });
  for (const d of document.querySelectorAll('dialog'))
    observe.observe(d, { attributes: true, attributeFilter: ['open'] });
  // Serialize collection updates in browsers that share storage across tabs.
  async function lock(name, fn) {
    let entered = false;
    try {
      if (navigator.locks?.request)
        return await navigator.locks.request(name, () => {
          entered = true;
          return fn();
        });
    } catch (e) {
      if (entered || e.name !== 'SecurityError') throw e;
    }
    return fn();
  }
  window.XW = Object.freeze({
    get,
    set,
    uuid,
    lock,
    native,
    token,
    reduced,
    animate,
    enter,
    signal,
    prime,
    offline: location.protocol === 'file:',
  });
})();

