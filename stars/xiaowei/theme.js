(() => {
  'use strict';
  const STORAGE_KEY = 'xw.theme';
  const VALID = new Set(['auto', 'light', 'dark']);
  const doc = document.documentElement;
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : { matches: false };

  function readPref() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return VALID.has(saved) ? saved : 'auto';
    } catch {
      return 'auto';
    }
  }

  function resolve(pref) {
    if (pref === 'light' || pref === 'dark') return pref;
    return mq.matches ? 'dark' : 'light';
  }

  function syncMeta(resolved = doc.dataset.theme || resolve(readPref())) {
    const body = document.body;
    const isCheer = body?.classList.contains('fusion-cheer') || doc.dataset.embed === 'cheer';
    const isHome = body?.classList.contains('home');
    const color = isCheer ? '#19111d' : isHome ? '#241e21' : resolved === 'dark' ? '#120f13' : '#faf6f8';
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta && document.head) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.append(meta);
    }
    if (meta) meta.content = color;
  }

  function broadcastToFrames(pref, resolved) {
    if (window.parent && window.parent !== window) return;
    document.querySelectorAll('iframe.legacy-feature').forEach((frame) => {
      try {
        frame.contentWindow?.postMessage({ type: 'xiaowei:theme', pref, resolved }, location.origin);
      } catch {}
    });
  }

  function apply(prefInput, opts = {}) {
    const pref = VALID.has(prefInput) ? prefInput : 'auto';
    const resolved = resolve(pref);
    const changed = doc.dataset.themePref !== pref || doc.dataset.theme !== resolved;
    doc.dataset.themePref = pref;
    doc.dataset.theme = resolved;
    doc.style.colorScheme = resolved;
    syncMeta(resolved);

    if (opts.persist) {
      try {
        if (pref === 'auto') localStorage.removeItem(STORAGE_KEY);
        else localStorage.setItem(STORAGE_KEY, pref);
      } catch {}
    }

    if (opts.broadcast !== false) broadcastToFrames(pref, resolved);

    if (changed || opts.forceEvent) {
      window.dispatchEvent(new CustomEvent('xw:themechange', { detail: { pref, resolved } }));
    }
    return { pref, resolved };
  }

  function nextPref(currentPref = readPref()) {
    const sys = mq.matches ? 'dark' : 'light';
    const opposite = sys === 'dark' ? 'light' : 'dark';
    const order = ['auto', opposite, sys];
    const idx = order.indexOf(currentPref);
    return order[(idx + 1) % order.length];
  }

  function labelFor(pref, resolved) {
    if (pref === 'auto') return `跟随系统（当前${resolved === 'dark' ? '深色' : '浅色'}）`;
    return pref === 'dark' ? '深色模式' : '浅色模式';
  }

  // Initial synchronous apply before first paint to prevent light/dark flash.
  apply(readPref(), { persist: false, broadcast: false });

  const onSystemChange = () => {
    if (readPref() === 'auto') apply('auto', { persist: false, broadcast: true });
  };
  if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onSystemChange);
  else if (typeof mq.addListener === 'function') mq.addListener(onSystemChange);

  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY || e.key === null) {
      apply(readPref(), { persist: false, broadcast: true });
    }
  });

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin) return;
    if (e.data?.type === 'xiaowei:theme' && VALID.has(e.data.pref)) {
      apply(e.data.pref, { persist: false, broadcast: false });
    }
  });

  window.XiaoweiTheme = {
    key: STORAGE_KEY,
    getPref: readPref,
    getResolved: () => doc.dataset.theme || resolve(readPref()),
    setPref: (pref) => apply(pref, { persist: true, broadcast: true, forceEvent: true }),
    cycle: () => apply(nextPref(doc.dataset.themePref || readPref()), { persist: true, broadcast: true, forceEvent: true }),
    syncMeta,
    labelFor,
    broadcast: () => broadcastToFrames(doc.dataset.themePref || readPref(), doc.dataset.theme || resolve(readPref())),
  };
})();
