/* NNCore: SWR/ETag fetchJSON, visibility rAF/interval hub, daily visit beacon, safe retry banner */
(function () {
  'use strict';
  if (typeof window === 'undefined' || window.NNCore) return;

  const MAX_CACHE = 64, cache = new Map(), inFlight = new Map();
  const abortErr = () => Object.assign(new Error('Aborted'), { name: 'AbortError' });

  function withAbort(p, sig) {
    if (!sig) return p;
    if (sig.aborted) return Promise.reject(abortErr());
    return new Promise((res, rej) => {
      const onA = () => rej(abortErr());
      sig.addEventListener('abort', onA, { once: true });
      p.then(
        (v) => { sig.removeEventListener('abort', onA); res(v); },
        (e) => { sig.removeEventListener('abort', onA); rej(e); },
      );
    });
  }

  function putCache(k, v) {
    if (cache.has(k)) cache.delete(k);
    cache.set(k, v);
    if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
  }

  function fetchJSON(url, opts = {}) {
    const key = String(url || '');
    const swrMs = typeof opts.swrMs === 'number' ? opts.swrMs : 15000;
    const dedupe = opts.dedupe !== false;
    const useEtag = opts.etag !== false;
    const sig = opts.signal;
    const hit = cache.get(key);
    if (hit && swrMs > 0 && Date.now() - hit.at < swrMs) return withAbort(Promise.resolve(hit.data), sig);
    if (dedupe && inFlight.has(key)) return withAbort(inFlight.get(key), sig);

    const headers = { Accept: 'application/json' };
    if (useEtag && hit && hit.etag) headers['If-None-Match'] = hit.etag;

    const run = fetch(key, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers,
      signal: dedupe ? undefined : sig,
    }).then((res) => {
      const etag = useEtag && res.headers && res.headers.get ? (res.headers.get('etag') || '') : '';
      if (res.status === 304 && hit) {
        putCache(key, { data: hit.data, etag: etag || hit.etag, at: Date.now() });
        return hit.data;
      }
      if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { status: res.status });
      return res.json().then((data) => {
        putCache(key, { data, etag, at: Date.now() });
        return data;
      });
    });

    if (!dedupe) return run;
    inFlight.set(key, run);
    const done = () => { if (inFlight.get(key) === run) inFlight.delete(key); };
    run.then(done, done);
    return withAbort(run, sig);
  }

  const subs = new Set(), timers = new Set();
  let rafId = 0, lastNow = 0;
  const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reduced = Boolean(mq && mq.matches);
  const hidden = () => typeof document !== 'undefined' && Boolean(document.hidden);
  const subOn = (s) => !hidden() && s.vis && (!s.rm || !reduced);
  const anyOn = () => { for (const s of subs) if (subOn(s)) return true; return false; };

  function tick(now) {
    rafId = 0;
    if (hidden() || !anyOn()) return;
    const dt = Math.min(100, Math.max(0, now - lastNow));
    lastNow = now;
    for (const s of [...subs]) if (subs.has(s) && subOn(s)) try { s.fn(now, dt); } catch (_) {}
    if (!hidden() && anyOn() && !rafId) rafId = requestAnimationFrame(tick);
  }

  function syncLoop() {
    if (!hidden() && anyOn()) {
      if (!rafId) {
        lastNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
        rafId = requestAnimationFrame(tick);
      }
    } else if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function startT(t) {
    if (!t.on || t.id || hidden()) return;
    t.id = setInterval(() => { if (t.on && !hidden()) try { t.fn(); } catch (_) {} }, t.ms);
  }
  function stopT(t) { if (t.id) { clearInterval(t.id); t.id = 0; } }

  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', () => {
      syncLoop();
      if (hidden()) { for (const t of timers) stopT(t); }
      else {
        for (const t of [...timers]) {
          if (!t.on) continue;
          if (t.runOnShow) try { t.fn(); } catch (_) {}
          startT(t);
        }
      }
    });
  }
  if (mq) {
    const onMq = (e) => { reduced = Boolean(e && e.matches); syncLoop(); };
    if (mq.addEventListener) mq.addEventListener('change', onMq);
    else if (mq.addListener) mq.addListener(onMq);
  }

  const frame = {
    subscribe(fn, opts = {}) {
      if (typeof fn !== 'function') return () => {};
      const s = { fn, rm: opts.respectReducedMotion !== false, vis: true, io: null };
      if (opts.element && typeof IntersectionObserver === 'function') {
        try {
          s.io = new IntersectionObserver((es) => {
            s.vis = Boolean(es[0] && es[0].isIntersecting);
            syncLoop();
          }, { threshold: 0.01 });
          s.io.observe(opts.element);
        } catch (_) {}
      }
      subs.add(s);
      syncLoop();
      return () => {
        if (!subs.has(s)) return;
        subs.delete(s);
        if (s.io) { try { s.io.disconnect(); } catch (_) {} s.io = null; }
        syncLoop();
      };
    },
    interval(fn, ms, opts = {}) {
      if (typeof fn !== 'function') return () => {};
      const t = { fn, ms: Math.max(50, Number(ms) || 1000), runOnShow: Boolean(opts.runOnShow), id: 0, on: true };
      timers.add(t);
      startT(t);
      return () => { t.on = false; stopT(t); timers.delete(t); };
    },
  };

  const VISIT_KEY = 'nncm_visit_day';
  let lastVisitDay = '';
  const bjDay = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);

  function reportVisit(path = '/api/cosmos/visit') {
    const today = bjDay();
    let stored = '';
    try { stored = sessionStorage.getItem(VISIT_KEY) || ''; } catch (_) {}
    if (stored === today || lastVisitDay === today) return false;
    lastVisitDay = today;
    try { sessionStorage.setItem(VISIT_KEY, today); } catch (_) {}
    const url = String(path || '/api/cosmos/visit');
    let sent = false;
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      try { sent = Boolean(navigator.sendBeacon(url, '{}')); } catch (_) {}
    }
    if (!sent && typeof fetch === 'function') {
      try { fetch(url, { method: 'POST', keepalive: true, credentials: 'same-origin', body: '{}' }).catch(() => {}); } catch (_) {}
    }
    return true;
  }

  function showNetError(container, message, onRetry) {
    if (!container || typeof document === 'undefined') return null;
    if (container.querySelector) {
      const prev = container.querySelector('.nn-net-error');
      if (prev && prev.parentNode) prev.parentNode.removeChild(prev);
    }
    const box = document.createElement('div');
    box.className = 'nn-net-error';
    box.setAttribute('role', 'alert');
    box.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 16px;margin:8px 0;border-radius:12px;border:1px solid #fdba74;background:#fff7ed;color:#9a3412;font-size:13.5px';
    const msgEl = document.createElement('span');
    msgEl.className = 'nn-net-error-msg';
    msgEl.textContent = String(message || '网络加载失败，请稍后重试');
    box.appendChild(msgEl);
    if (typeof onRetry === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nn-net-error-btn';
      btn.textContent = '重新加载';
      btn.style.cssText = 'padding:6px 14px;border-radius:999px;border:0;background:#ea580c;color:#fff;font-size:12.5px;font-weight:600;cursor:pointer';
      btn.addEventListener('click', () => {
        if (box.parentNode) box.parentNode.removeChild(box);
        onRetry();
      });
      box.appendChild(btn);
    }
    if (typeof container.prepend === 'function') container.prepend(box);
    else if (typeof container.appendChild === 'function') container.appendChild(box);
    return box;
  }

  window.NNCore = { fetchJSON, frame, reportVisit, showNetError };
})();
