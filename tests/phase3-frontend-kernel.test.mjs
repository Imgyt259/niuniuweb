import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function readRepo(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

const MODIFIED_FILES = [
  'public/assets/nn-core.js',
  'public/assets/member-ui.js',
  'public/assets/cosmos.js',
  'public/assets/home-pro.js',
  'server.mjs',
  'stars/huashengmi/profile.js',
  'stars/qiaoqiao/companion.js',
  'stars/qiaoqiao/ihu-exam.js',
  'stars/qiaoqiao/app.js',
  'stars/liyuxuan/weather.js',
  'stars/kevin/modules/member.js',
  'stars/xiaoshuang/app.js',
];

function makeDomNode(tag = 'div', id = '') {
  const attrs = {};
  const listeners = {};
  const cls = new Set();
  let _innerHTML = '';
  let _textContent = '';
  let innerHtmlWrites = 0;
  const node = {
    tagName: tag.toUpperCase(),
    id,
    hidden: false,
    disabled: false,
    get textContent() { return _textContent; },
    set textContent(v) {
      _textContent = String(v);
      this.children.length = 0;
    },
    value: '',
    children: [],
    parentNode: null,
    dataset: {},
    style: { cssText: '', setProperty() {}, removeProperty() {} },
    classList: {
      add(...xs) { xs.forEach((x) => cls.add(x)); },
      remove(...xs) { xs.forEach((x) => cls.delete(x)); },
      toggle(x, f) {
        if (f === undefined) { cls.has(x) ? cls.delete(x) : cls.add(x); return cls.has(x); }
        f ? cls.add(x) : cls.delete(x);
        return Boolean(f);
      },
      contains(x) { return cls.has(x); },
    },
    get className() { return [...cls].join(' '); },
    set className(v) {
      cls.clear();
      String(v || '').split(/\s+/).filter(Boolean).forEach((x) => cls.add(x));
    },
    get innerHTML() { return _innerHTML; },
    set innerHTML(v) {
      innerHtmlWrites++;
      _innerHTML = String(v);
      if (_innerHTML === '') this.children.length = 0;
    },
    get _innerHtmlWrites() { return innerHtmlWrites; },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    removeAttribute(k) { delete attrs[k]; },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    removeEventListener(type, fn) {
      if (!listeners[type]) return;
      listeners[type] = listeners[type].filter((f) => f !== fn);
    },
    dispatch(type, ev = {}) {
      for (const fn of [...(listeners[type] || [])]) fn(ev);
    },
    click() {
      this.dispatch('click', { preventDefault() {}, stopPropagation() {}, target: this });
    },
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    prepend(child) {
      child.parentNode = this;
      this.children.unshift(child);
      return child;
    },
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) this.children.splice(idx, 1);
      child.parentNode = null;
      return child;
    },
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    },
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    },
    querySelectorAll(sel) {
      const parts = String(sel).trim().split(/\s+/);
      const matchesOne = (el, part) => {
        if (part.startsWith('.')) return el.classList.contains(part.slice(1));
        if (part.startsWith('#')) return el.id === part.slice(1);
        return el.tagName === part.toUpperCase();
      };
      const collect = (root, part) => {
        const out = [];
        for (const c of root.children) {
          if (matchesOne(c, part)) out.push(c);
          out.push(...collect(c, part));
        }
        return out;
      };
      let roots = [this];
      for (const part of parts) {
        const next = [];
        for (const r of roots) next.push(...collect(r, part));
        roots = next;
      }
      return roots;
    },
    closest() { return null; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 40 }; },
    contains(el) {
      if (el === this) return true;
      return this.children.some((c) => c.contains(el));
    },
  };
  return node;
}

function createCoreSandbox({ hidden = false, reducedMotion = false, fetchImpl, sendBeaconImpl, nowMs = Date.UTC(2026, 11, 25, 2, 0, 0) } = {}) {
  let currentNow = nowMs;
  let perfNow = 1000;
  const docListeners = new Map();
  const mqListeners = [];
  const rafQueue = new Map();
  let nextRafId = 1;
  const intervals = new Map();
  let nextIntervalId = 1;
  const ioInstances = [];
  const ssMap = new Map();

  class FakeIO {
    constructor(cb) {
      this.cb = cb;
      this.observed = [];
      this.disconnected = false;
      ioInstances.push(this);
    }
    observe(el) { this.observed.push(el); }
    disconnect() { this.disconnected = true; }
    emit(isIntersecting) { this.cb([{ isIntersecting }]); }
  }

  class FakeDate extends Date {
    constructor(...args) {
      if (args.length === 0) super(currentNow);
      else super(...args);
    }
    static now() { return currentNow; }
  }

  const doc = {
    hidden,
    createElement: (tag) => makeDomNode(tag),
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    dispatch(type) {
      for (const fn of [...(docListeners.get(type) || [])]) fn({ type });
    },
  };

  const mqObj = {
    matches: reducedMotion,
    addEventListener(type, fn) { if (type === 'change') mqListeners.push(fn); },
  };

  const win = {
    document: doc,
    Date: FakeDate,
    performance: { now: () => perfNow },
    matchMedia: () => mqObj,
    IntersectionObserver: FakeIO,
    AbortController,
    requestAnimationFrame(cb) {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame(id) { rafQueue.delete(id); },
    setInterval(fn, ms) {
      const id = nextIntervalId++;
      intervals.set(id, { fn, ms });
      return id;
    },
    clearInterval(id) { intervals.delete(id); },
    sessionStorage: {
      getItem: (k) => (ssMap.has(k) ? ssMap.get(k) : null),
      setItem: (k, v) => ssMap.set(String(k), String(v)),
      removeItem: (k) => ssMap.delete(String(k)),
    },
    navigator: sendBeaconImpl ? { sendBeacon: sendBeaconImpl } : {},
    fetch: fetchImpl || (async () => ({ ok: true, status: 200, headers: new Headers(), json: async () => ({}) })),
  };
  win.window = win;

  vm.runInNewContext(readRepo('public/assets/nn-core.js'), win, { filename: 'nn-core.js' });

  return {
    NNCore: win.NNCore,
    doc,
    rafQueue,
    intervals,
    ioInstances,
    ssMap,
    setNow(ms) { currentNow = ms; },
    advanceMs(ms) { currentNow += ms; perfNow += ms; },
    setReducedMotion(val) {
      mqObj.matches = val;
      for (const fn of mqListeners) fn({ matches: val });
    },
    stepRaf(deltaMs = 16) {
      perfNow += deltaMs;
      const entries = [...rafQueue.entries()];
      rafQueue.clear();
      for (const [, cb] of entries) cb(perfNow);
    },
    tickIntervals() {
      for (const [, t] of [...intervals.entries()]) t.fn();
    },
  };
}

test('all Phase 3 modified JS/MJS files pass node --check and nn-core.js stays <= 8 KB raw', () => {
  for (const rel of MODIFIED_FILES) {
    assert.doesNotThrow(
      () => execFileSync(process.execPath, ['--check', path.join(ROOT, rel)], { stdio: 'pipe' }),
      `node --check failed for ${rel}`,
    );
  }
  const rawBytes = fs.statSync(path.join(ROOT, 'public/assets/nn-core.js')).size;
  assert.ok(rawBytes <= 8192, `nn-core.js must be <= 8192 bytes raw, got ${rawBytes}`);
});

test('NNCore.fetchJSON deduplicates concurrent callers, hits SWR cache, and reuses cached payload on 304 ETag with 0 JSON re-parse', async () => {
  const requests = [];
  let jsonParseCount = 0;
  let releaseFirst;
  const firstGate = new Promise((r) => { releaseFirst = r; });

  const env = createCoreSandbox({
    fetchImpl: async (url, opts) => {
      requests.push({ url, headers: opts?.headers || {} });
      if (requests.length === 1) {
        await firstGate;
        return {
          ok: true,
          status: 200,
          headers: new Map([['etag', '"v1-etag"']]),
          async json() {
            jsonParseCount++;
            return { version: 1, stars: ['qiaoqiao'] };
          },
        };
      }
      assert.equal(opts.headers['If-None-Match'], '"v1-etag"');
      return {
        ok: false,
        status: 304,
        headers: new Map([['etag', '"v1-etag"']]),
        async json() {
          jsonParseCount++;
          throw new Error('304 must never call res.json()');
        },
      };
    },
  });

  // 5 concurrent callers + 1 aborted caller -> 1 single network fetch; sibling callers still succeed
  const abortCtrl = new AbortController();
  const concurrent = [
    env.NNCore.fetchJSON('/api/cosmos/home', { swrMs: 15000 }),
    env.NNCore.fetchJSON('/api/cosmos/home', { swrMs: 15000 }),
    env.NNCore.fetchJSON('/api/cosmos/home', { swrMs: 15000 }),
    env.NNCore.fetchJSON('/api/cosmos/home', { swrMs: 15000 }),
    env.NNCore.fetchJSON('/api/cosmos/home', { swrMs: 15000 }),
  ];
  const abortedCall = env.NNCore.fetchJSON('/api/cosmos/home', { swrMs: 15000, signal: abortCtrl.signal });
  abortCtrl.abort();
  await assert.rejects(abortedCall, { name: 'AbortError' });

  assert.equal(requests.length, 1, '5 concurrent calls must share 1 single fetch');
  releaseFirst();
  const results = await Promise.all(concurrent);
  for (const r of results) assert.deepEqual(r, { version: 1, stars: ['qiaoqiao'] });
  assert.equal(jsonParseCount, 1);

  // Within swrMs (5s < 15s) -> instant SWR hit, 0 network fetch
  env.advanceMs(5000);
  const swrHit = await env.NNCore.fetchJSON('/api/cosmos/home', { swrMs: 15000 });
  assert.deepEqual(swrHit, { version: 1, stars: ['qiaoqiao'] });
  assert.equal(requests.length, 1, 'SWR hit must not trigger network fetch');

  // After swrMs expires (20s > 15s) -> sends If-None-Match, gets 304, 0 JSON re-parse
  env.advanceMs(20000);
  const revalidated = await env.NNCore.fetchJSON('/api/cosmos/home', { swrMs: 15000 });
  assert.deepEqual(revalidated, { version: 1, stars: ['qiaoqiao'] });
  assert.equal(requests.length, 2);
  assert.equal(jsonParseCount, 1, '304 Not Modified must reuse cached object with 0 res.json()');
});

test('NNCore.frame runs 0 rAF when hidden, offscreen, or reduced-motion and pauses visibility-guarded intervals', () => {
  const env = createCoreSandbox({ hidden: true, reducedMotion: false });
  let frames = 0;
  const fakeEl = makeDomNode('section', 'stage');

  // Subscribing while document.hidden === true schedules 0 rAF
  const unsub = env.NNCore.frame.subscribe(() => { frames++; }, { element: fakeEl, respectReducedMotion: true });
  assert.equal(env.rafQueue.size, 0, '0 rAF scheduled while hidden');

  // Show document -> rAF starts cleanly
  env.doc.hidden = false;
  env.doc.dispatch('visibilitychange');
  assert.equal(env.rafQueue.size, 1);
  env.stepRaf(16);
  assert.equal(frames, 1);
  assert.equal(env.rafQueue.size, 1);

  // Offscreen via IntersectionObserver -> cancels rAF
  env.ioInstances[0].emit(false);
  assert.equal(env.rafQueue.size, 0, 'offscreen element must stop rAF');

  // Back onscreen -> resumes
  env.ioInstances[0].emit(true);
  assert.equal(env.rafQueue.size, 1);
  env.stepRaf(16);
  assert.equal(frames, 2);

  // Reduced motion -> pauses subscriber
  env.setReducedMotion(true);
  assert.equal(env.rafQueue.size, 0, 'reduced motion must stop rAF');
  env.setReducedMotion(false);
  assert.equal(env.rafQueue.size, 1);

  // Visibility-guarded interval
  let ticks = 0;
  const clearInt = env.NNCore.frame.interval(() => { ticks++; }, 5000, { runOnShow: true });
  assert.equal(env.intervals.size, 1);
  env.tickIntervals();
  assert.equal(ticks, 1);

  // Hide document -> stops both rAF and interval
  env.doc.hidden = true;
  env.doc.dispatch('visibilitychange');
  assert.equal(env.rafQueue.size, 0);
  assert.equal(env.intervals.size, 0);

  // Show again -> runOnShow fires once + restarts interval + resumes rAF
  env.doc.hidden = false;
  env.doc.dispatch('visibilitychange');
  assert.equal(ticks, 2, 'runOnShow should invoke callback on show');
  assert.equal(env.intervals.size, 1);
  assert.equal(env.rafQueue.size, 1);

  clearInt();
  unsub();
  assert.equal(env.intervals.size, 0);
  assert.equal(env.rafQueue.size, 0);
  assert.equal(env.ioInstances[0].disconnected, true);
});

test('NNCore.reportVisit sends at most 1 sendBeacon per Beijing calendar day and falls back to keepalive fetch when needed', () => {
  const beacons = [];
  const fetches = [];
  // 2026-12-25 23:30 Beijing time = 2026-12-25 15:30 UTC
  const env = createCoreSandbox({
    nowMs: Date.UTC(2026, 11, 25, 15, 30, 0),
    sendBeaconImpl: (url, body) => { beacons.push({ url, body }); return true; },
    fetchImpl: async (url, opts) => { fetches.push({ url, opts }); return { ok: true, status: 204 }; },
  });

  assert.equal(env.NNCore.reportVisit(), true);
  assert.equal(env.NNCore.reportVisit(), false);
  assert.equal(env.NNCore.reportVisit(), false);
  assert.equal(beacons.length, 1);
  assert.deepEqual(beacons[0], { url: '/api/cosmos/visit', body: '{}' });
  assert.equal(env.ssMap.get('nncm_visit_day'), '2026-12-25');

  // Cross Beijing midnight (2026-12-26 00:05 BJT = 2026-12-25 16:05 UTC) -> allowed once more
  env.setNow(Date.UTC(2026, 11, 25, 16, 5, 0));
  assert.equal(env.NNCore.reportVisit(), true);
  assert.equal(env.NNCore.reportVisit(), false);
  assert.equal(beacons.length, 2);
  assert.equal(env.ssMap.get('nncm_visit_day'), '2026-12-26');
  assert.equal(fetches.length, 0);

  // Fallback to keepalive fetch when sendBeacon is missing
  const fallbackFetches = [];
  const envNoBeacon = createCoreSandbox({
    nowMs: Date.UTC(2026, 11, 25, 4, 0, 0),
    sendBeaconImpl: null,
    fetchImpl: async (url, opts) => { fallbackFetches.push({ url, opts }); return { ok: true, status: 204 }; },
  });
  assert.equal(envNoBeacon.NNCore.reportVisit(), true);
  assert.equal(fallbackFetches.length, 1);
  assert.equal(fallbackFetches[0].url, '/api/cosmos/visit');
  assert.equal(fallbackFetches[0].opts.method, 'POST');
  assert.equal(fallbackFetches[0].opts.keepalive, true);
});

test('NNCore.showNetError renders XSS-safe alert banner, deduplicates, and triggers onRetry', () => {
  const env = createCoreSandbox();
  const container = makeDomNode('div', 'box');
  let retries = 0;
  const xssPayload = '<img src=x onerror=alert(1)> 网络异常';

  const banner1 = env.NNCore.showNetError(container, xssPayload, () => { retries++; });
  assert.equal(banner1.getAttribute('role'), 'alert');
  assert.equal(container.children.length, 1);
  assert.equal(banner1._innerHtmlWrites, 0, 'must never use innerHTML');
  const msgEl = banner1.querySelector('.nn-net-error-msg');
  assert.equal(msgEl.textContent, xssPayload);

  // Calling again replaces previous banner instead of stacking
  const banner2 = env.NNCore.showNetError(container, '再次失败', () => { retries++; });
  assert.equal(container.children.length, 1);
  const btn = banner2.querySelector('.nn-net-error-btn');
  btn.click();
  assert.equal(retries, 1);
  assert.equal(container.children.length, 0);
});

test('NNMemberUI.ready() shares 1 single /api/member/me fetch across concurrent callers and syncs sibling tabs via BroadcastChannel', async () => {
  const memberSrc = readRepo('public/assets/member-ui.js');
  const channels = new Map();

  function makeBroadcastChannelClass() {
    return class FakeBroadcastChannel {
      constructor(name) {
        this.name = name;
        this.onmessage = null;
        if (!channels.has(name)) channels.set(name, new Set());
        channels.get(name).add(this);
      }
      postMessage(data) {
        for (const peer of channels.get(this.name) || []) {
          if (peer !== this && typeof peer.onmessage === 'function') {
            peer.onmessage({ data });
          }
        }
      }
      close() { channels.get(this.name)?.delete(this); }
    };
  }

  function bootMemberTab({ fetchImpl }) {
    const slot = makeDomNode('div', 'memberNavSlot');
    const head = makeDomNode('head');
    const body = makeDomNode('body');
    const winEvents = [];
    const doc = {
      head,
      body,
      getElementById: (id) => (id === 'memberNavSlot' ? slot : null),
      querySelector: (sel) => (sel === '#memberNavSlot' ? slot : null),
      createElement: (tag) => makeDomNode(tag),
      addEventListener() {},
    };
    const win = {
      document: doc,
      BroadcastChannel: makeBroadcastChannelClass(),
      CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
      dispatchEvent(ev) { winEvents.push(ev); },
      fetch: fetchImpl,
      setTimeout,
      clearTimeout,
      Date,
    };
    win.window = win;
    vm.runInNewContext(memberSrc, win, { filename: 'member-ui.js' });
    return { ui: win.NNMemberUI, winEvents };
  }

  let tab1Fetches = 0;
  let tab1Member = { logged_in: true, member: { id: 42, username: 'alice', display_name: 'Alice' } };
  let releaseInit;
  const initGate = new Promise((r) => { releaseInit = r; });

  const tab1 = bootMemberTab({
    fetchImpl: async (url) => {
      assert.equal(url, '/api/member/me');
      tab1Fetches++;
      if (tab1Fetches === 1) await initGate;
      return { ok: true, status: 200, json: async () => tab1Member };
    },
  });

  // Concurrent init() + 4 ready() callers share 1 single HTTP request
  const pInit = tab1.ui.init({ mount: '#memberNavSlot' });
  const pR1 = tab1.ui.ready();
  const pR2 = tab1.ui.ready();
  const pR3 = tab1.ui.ready();
  const pR4 = tab1.ui.ready();
  assert.equal(tab1Fetches, 1, 'init() + 4 concurrent ready() must issue exactly 1 /api/member/me');
  releaseInit();
  const allStates = await Promise.all([pInit, pR1, pR2, pR3, pR4]);
  for (const s of allStates) {
    assert.equal(s.logged_in, true);
    assert.equal(s.member.id, 42);
  }
  // Subsequent ready() while fresh makes 0 requests
  const cached = await tab1.ui.ready();
  assert.equal(cached.member.id, 42);
  assert.equal(tab1Fetches, 1);

  // Boot sibling tab2 and listen on BroadcastChannel('nncm-auth')
  let tab2Fetches = 0;
  let tab2Member = { logged_in: true, member: { id: 42, username: 'alice', display_name: 'Alice' } };
  const observedBroadcasts = [];
  const spyChannel = new (makeBroadcastChannelClass())('nncm-auth');
  spyChannel.onmessage = (ev) => observedBroadcasts.push(ev.data);

  const tab2 = bootMemberTab({
    fetchImpl: async () => {
      tab2Fetches++;
      return { ok: true, status: 200, json: async () => tab2Member };
    },
  });
  await tab2.ui.ready();
  assert.equal(tab2Fetches, 1);

  // Simulate account switch / logout in tab1 -> broadcasts clean signal, tab2 refreshes once with zero loop
  tab1Member = { logged_in: false, member: null };
  tab2Member = { logged_in: false, member: null };
  await tab1.ui.refresh({ force: true, broadcast: true, reason: 'logout' });
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(observedBroadcasts.length, 1, 'logout must broadcast once without echo loop');
  assert.equal(observedBroadcasts[0].type, 'auth-change');
  assert.ok(!JSON.stringify(observedBroadcasts[0]).includes('password'));
  assert.ok(!JSON.stringify(observedBroadcasts[0]).includes('token'));
  assert.equal(tab2Fetches, 2, 'sibling tab2 must refresh after receiving auth-change broadcast');
  assert.equal(tab2.ui.getState().logged_in, false);
});

test('subsite /api/member/me deduplication: huashengmi/profile.js and qiaoqiao/ihu-exam.js reuse NNMemberUI.ready()', async () => {
  // 1) huashengmi/profile.js
  let hmDirectFetch = 0;
  let hmReadyCalls = 0;
  const hmStore = new Map();
  const hmCtx = {
    window: {},
    localStorage: {
      getItem: (k) => (hmStore.has(k) ? hmStore.get(k) : null),
      setItem: (k, v) => hmStore.set(String(k), String(v)),
      removeItem: (k) => hmStore.delete(String(k)),
    },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    TextEncoder, TextDecoder, btoa: (s) => Buffer.from(s, 'binary').toString('base64'), atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    Intl, Date, AbortController, setTimeout, clearTimeout,
    NNMemberUI: {
      async ready() {
        hmReadyCalls++;
        return { loaded: true, ok: true, logged_in: true, member: { id: 88, username: 'mizi', display_name: '米崽' } };
      },
    },
    fetch: async () => { hmDirectFetch++; return { ok: true, json: async () => ({ logged_in: false }) }; },
  };
  hmCtx.window = hmCtx;
  vm.runInNewContext(readRepo('stars/huashengmi/profile.js'), hmCtx, { filename: 'huashengmi-profile.js' });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(hmReadyCalls, 1);
  assert.equal(hmDirectFetch, 0, 'huashengmi/profile.js must not issue direct /api/member/me when NNMemberUI.ready() is available');
  assert.equal(hmCtx.window.HuashengmiProfile.getState().scope, 'u_88');

  // 2) qiaoqiao/ihu-exam.js
  let examDirectMemberFetch = 0;
  let examReadyCalls = 0;
  const board = makeDomNode('div', 'quizTestBoard');
  board.isConnected = true;
  const lbBody = makeDomNode('div');
  lbBody.className = 'qt-lb-body';
  const lbBoard = makeDomNode('div', 'quizTestLbBoard');
  lbBoard.appendChild(lbBody);
  const examCtx = {
    window: {},
    document: {
      hidden: false,
      getElementById: (id) => (id === 'quizTestBoard' ? board : id === 'quizTestLbBoard' ? lbBoard : null),
      querySelector: (sel) => (sel === '#quizTestLbBoard .qt-lb-body' ? lbBody : null),
      querySelectorAll: () => [],
    },
    AbortSignal,
    setTimeout, clearTimeout,
    setInterval: () => 1,
    clearInterval() {},
    addEventListener() {},
    NNMemberUI: {
      async ready() {
        examReadyCalls++;
        return { loaded: true, ok: true, logged_in: false, member: null };
      },
    },
    fetch: async (url) => {
      if (String(url).includes('/api/member/me')) examDirectMemberFetch++;
      return { ok: true, status: 200, json: async () => ({ logged_in: false, items: [], me: null }) };
    },
  };
  examCtx.window = examCtx;
  vm.runInNewContext(readRepo('stars/qiaoqiao/ihu-exam.js'), examCtx, { filename: 'qiaoqiao-ihu-exam.js' });
  examCtx.window.QuizTest.mount();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(examReadyCalls, 1);
  assert.equal(examDirectMemberFetch, 0, 'ihu-exam.js must reuse NNMemberUI.ready() instead of fetching /api/member/me');

  // 3) Static contract check for qiaoqiao/companion.js & kevin/modules/member.js
  const compSrc = readRepo('stars/qiaoqiao/companion.js');
  assert.match(compSrc, /memberUI\.ready\(\)/);
  const kevinMemberSrc = readRepo('stars/kevin/modules/member.js');
  assert.match(kevinMemberSrc, /memberUI\.ready\(\)/);
});

test('qiaoqiao/app.js 15s visibilitychange cooldown and liyuxuan/weather.js hidden guard + 300000ms idle poll + 15s cooldown', async () => {
  // qiaoqiao/app.js 15s visibilitychange cooldown check
  const qiaoSrc = readRepo('stars/qiaoqiao/app.js');
  assert.match(qiaoSrc, /let lastVisRefreshAt\s*=\s*Date\.now\(\);/);
  assert.match(qiaoSrc, /visibilitychange[\s\S]{0,160}now\s*-\s*lastVisRefreshAt\s*<\s*15000/);

  // liyuxuan/weather.js behavioral VM check
  const weatherSrc = readRepo('stars/liyuxuan/weather.js');
  assert.match(weatherSrc, /const CONSENT_POLL_MS\s*=\s*300000/);
  assert.match(weatherSrc, /function scheduleRefresh\(\)\s*\{\s*clearTimeout\(timer\);\s*if \(document\.hidden\) return;/);

  let fakeNow = 100000;
  const scheduledTimeouts = [];
  let consentFetches = 0;
  let directMeFetches = 0;
  let memberReadyCalls = 0;
  const docListeners = new Map();
  const winListeners = new Map();

  class FakeDate extends Date {
    constructor(...args) { super(...(args.length ? args : [fakeNow])); }
    static now() { return fakeNow; }
  }

  const fields = new Map(['Now', 'Time', 'Status', 'Consent', 'ConsentState', 'ConsentText', 'Sync', 'Auto', 'Period', 'Season', 'Weather', 'Preview']
    .map((k) => ['lySky' + k, makeDomNode('div', 'lySky' + k)]));
  const scene = makeDomNode('div', 'lyPondScene');
  scene.dispatchEvent = () => {};
  const dialog = makeDomNode('dialog', 'lyWeather');
  dialog.open = false;

  const doc = {
    hidden: false,
    getElementById: (id) => (id === 'lyPondScene' ? scene : id === 'lyWeather' ? dialog : fields.get(id) || null),
    querySelector: () => null,
    addEventListener(type, fn) { (docListeners.has(type) ? docListeners.get(type) : docListeners.set(type, []).get(type)).push(fn); },
    dispatch(type) { for (const fn of docListeners.get(type) || []) fn({ type }); },
  };
  const win = {
    document: doc,
    Date: FakeDate,
    Intl,
    Event: class { constructor(t) { this.type = t; } },
    AbortController,
    URLSearchParams,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    NNMemberUI: {
      async ready() {
        memberReadyCalls++;
        return { loaded: true, ok: true, logged_in: false, member: null };
      },
    },
    setTimeout(fn, ms) {
      const id = scheduledTimeouts.length + 1;
      scheduledTimeouts.push({ id, fn, ms, cleared: false });
      return id;
    },
    clearTimeout(id) {
      const item = scheduledTimeouts.find((t) => t.id === id);
      if (item) item.cleared = true;
    },
    addEventListener(type, fn) { (winListeners.has(type) ? winListeners.get(type) : winListeners.set(type, []).get(type)).push(fn); },
    dispatch(type) { for (const fn of winListeners.get(type) || []) fn({ type }); },
    fetch: async (url) => {
      if (String(url).includes('/api/member/me')) {
        directMeFetches++;
        return { ok: true, status: 200, json: async () => ({ logged_in: false }) };
      }
      consentFetches++;
      return { ok: false, status: 404, json: async () => ({}) };
    },
  };
  win.window = win;

  vm.runInNewContext(weatherSrc, win, { filename: 'liyuxuan-weather.js' });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(consentFetches, 1, 'initial visible boot checks consent once');
  assert.equal(memberReadyCalls, 1, '404 fallback must reuse NNMemberUI.ready()');
  assert.equal(directMeFetches, 0, 'must not issue duplicate direct /api/member/me');

  // Verify idle poll timeout is 300000ms (5 minutes)
  const activePoll = scheduledTimeouts.find((t) => !t.cleared && t.ms >= 60000);
  assert.ok(activePoll && activePoll.ms === 300000, `expected 300000ms idle poll, got ${activePoll?.ms}`);

  // Rapid hide/show within 5s (< 15s cooldown) -> must NOT re-fetch consent
  doc.hidden = true;
  doc.dispatch('visibilitychange');
  fakeNow += 5000;
  doc.hidden = false;
  doc.dispatch('visibilitychange');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(consentFetches, 1, 'visibilitychange within 15s cooldown must not spam consent endpoint');

  // After 16s (> 15s cooldown) -> refreshes cleanly
  fakeNow += 16000;
  doc.dispatch('visibilitychange');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(consentFetches, 2, 'visibilitychange after 15s cooldown must refresh');

  // Auth event (nn-member-change) always refreshes immediately regardless of cooldown
  win.dispatch('nn-member-change');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(consentFetches, 3, 'nn-member-change must refresh immediately');
});

test('home preloads only the active sky, omits removed planet atlas preload, and defaults to local-time auto phase', () => {
  const html = readRepo('public/cosmos.html');
  assert.doesNotMatch(html, /planets-ae675508\.webp/);
  assert.equal(fs.existsSync(path.join(ROOT, 'public/assets/planets-ae675508.webp')), false);
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const makeFakeDate = (hour) => class FakeDate extends Date {
    getHours() { return hour; }
  };
  for (const [mode, systemDark, hour, night, expectedPhase] of [
    [null, true, 12, false, 'day'],
    [null, true, 7, false, 'dawn'],
    [null, true, 18, false, 'dusk'],
    [null, false, 22, true, 'night'],
    ['light', true, 22, false, 'day'],
    ['dark', false, 12, true, 'night'],
    ['system', false, 22, false, 'day'],
    ['system', true, 12, true, 'night'],
  ]) {
    const classes = new Set();
    const preloads = [];
    const dataset = {};
    vm.runInNewContext(script, {
      Date: makeFakeDate(hour),
      localStorage: { getItem: () => mode },
      matchMedia: () => ({ matches: systemDark }),
      document: {
        documentElement: { dataset, classList: {
          toggle: (name, on) => on && classes.add(name),
          contains: name => classes.has(name),
        } },
        createElement: () => ({}),
        head: { appendChild: link => preloads.push(link.href) },
      },
      location: { hash: '' }, window: {}, fetch: () => {},
    });
    assert.equal(classes.has('night'), night);
    assert.equal(dataset.skyPhase, expectedPhase);
    assert.equal(preloads.length, 1);
    assert.match(preloads[0], night ? /deep-space-/ : /cloud-sky-/);
    assert.ok(fs.existsSync(path.join(ROOT, 'public', preloads[0])));
  }
});

test('cosmos.html + server.mjs wire __V_NN_CORE_JS__; cosmos.js calls reportVisit, skips unchanged DOM writes on 30s tick, and shows retry banner on initial error', async (t) => {
  const html = readRepo('public/cosmos.html');
  assert.match(html, /<script defer src="\/assets\/nn-core\.js\?v=__V_NN_CORE_JS__"><\/script>/);
  const serverSrc = readRepo('server.mjs');
  assert.match(serverSrc, /__V_NN_CORE_JS__:\s*'nn-core\.js'/);

  // Behavioral VM test of cosmos.js:
  // (A) initial failure -> shows NNCore.showNetError retry banner, retry succeeds
  // (B) 30s background tick with identical payload -> 0 extra DOM writes on buildersList, claimRoster, wallFeed, cinemaStage, worldsShowcase
  const ids = [
    'cosmosStage', 'cosmosBgWrap', 'cosmosCanvas', 'orreryWrap', 'orreryNodes', 'starPopover', 'mobCosmos', 'liveBubbleLayer',
    'feedToggle', 'feedHistory', 'feedList', 'homeHighlights', 'highlightToggle', 'stagePulseDock', 'pulseDockTrack', 'feedLabel',
    'motionToggle', 'motionIcon', 'motionLabel', 'worldsShowcase', 'ringStage', 'ringRot', 'ringReadout', 'ringCaption',
    'builderSky', 'builderExpand', 'buildersList', 'buildersCountHint', 'claimProgressBadge', 'claimBarFill', 'claimRoster', 'wallFeed', 'wallCountHint',
    'cinemaStage', 'biliFilterRow', 'cinemaNowBadge', 'cinemaGalStrip', 'stageLiveSummary', 'mainStart', 'wqfStar', 'wqfNick',
    'wqfContent', 'wqfFeedback', 'quickWallForm',
  ];
  const elMap = new Map(ids.map((id) => [id, makeDomNode('div', id)]));
  elMap.get('cosmosCanvas').getContext = () => ({
    setTransform() {}, clearRect() {}, beginPath() {}, arc() {}, fill() {}, stroke() {}, moveTo() {}, lineTo() {},
    createLinearGradient: () => ({ addColorStop() {} }),
  });
  elMap.get('cosmosStage').clientWidth = 1280;
  elMap.get('cosmosStage').clientHeight = 720;
  elMap.get('orreryWrap').clientWidth = 1000;
  elMap.get('orreryWrap').clientHeight = 520;

  let reportVisitCalls = 0;
  let showNetErrorCalls = 0;
  let savedRetryFn = null;
  let highlightCalls = 0;
  let homePayloadCalls = 0;
  let pollFn = null;
  const windowEvents = makeDomNode();
  let frame, bubbleTick;

  const samplePayload = {
    stars: [
      { slug: 'dank1ng', room_id: '10188', name: 'DANK1NG', is_core: true, huya_url: 'https://huya.com/10188', avatar_proxy: '/api/avatar?u=1', live: { live_status: 'ON', live_seconds: 1200, chats: 50, share_pct: 50 } },
      { slug: 'qiaoqiao', room_id: '20001', name: '乔乔乔大王', is_core: false, category: 'CS2', huya_url: 'https://huya.com/20001', avatar_proxy: '/api/avatar?u=2', accent_color: '#E85D5A', live: { live_status: 'ON', live_seconds: 600, chats: 20, share_pct: 50 }, counts: { clips: 1, gallery: 1, notes: 1 }, builders: [{ name: 'builderA' }] },
    ],
    highlights: {
      clips_total: 2,
      clips: [{ id: 2, star_slug: 'qiaoqiao', title: '选片 <test>', url: 'https://www.bilibili.com/video/BV2' },
        { id: 1, star_slug: 'qiaoqiao', title: '名场面', url: 'https://www.bilibili.com/video/BV1', platform: 'bilibili', author_nick: 'UP', play_count: 100 }],
      gallery: [{ id: 10, star_slug: 'qiaoqiao', title: '写真', image_url: '/uploads/a.webp', thumb_url: '/uploads/a-t.webp' }],
      notes: [{ id: 100, star_slug: 'qiaoqiao', nick: '水友', content: '加油', likes: 3, created_at: 1700000000000 }],
    },
    contributors: [{ name: 'builderA', contributions: 12, role: '共建者', stars: [{ slug: 'qiaoqiao', name: '乔乔', accent_color: '#E85D5A' }] }],
    telemetry: { live_rooms: 2, total_rooms: 10, chats: 70, live_seconds: 1800, active_users: 10 },
    site_stats: { total_uv: 100, today_uv: 10, total_pv: 200 },
    pulse: { chats: [], gifts: [] },
  };

  const doc = {
    hidden: false,
    body: makeDomNode('body'),
    documentElement: makeDomNode('html'),
    getElementById: (id) => elMap.get(id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => makeDomNode(tag),
    addEventListener() {},
  };

  const win = {
    document: doc,
    innerWidth: 1440,
    devicePixelRatio: 1,
    navigator: { platform: 'Win32' },
    location: { href: 'http://127.0.0.1/' },
    performance: { now: () => 1000 },
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    dispatchEvent() {},
    addEventListener: windowEvents.addEventListener,
    requestAnimationFrame(fn) { frame = fn; return 1; },
    cancelAnimationFrame() {},
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval(fn, ms) {
      if (ms === 30000) pollFn = fn;
      if (ms === 1350) bubbleTick = fn;
      return 1;
    },
    clearInterval() {},
    NNCore: {
      reportVisit() { reportVisitCalls++; return true; },
      showNetError(container, msg, onRetry) {
        showNetErrorCalls++;
        savedRetryFn = onRetry;
        const b = makeDomNode('div');
        b.className = 'nn-net-error';
        b.textContent = msg;
        container.prepend(b);
        return b;
      },
    },
    AbortController,
    fetch: async (url) => {
      if (url.startsWith('/api/highlights?')) {
        highlightCalls++;
        return { ok: true, json: async () => ({ items: [
          { ts: Date.now(), nick: '<img onerror="bad">', count: 321 },
        ] }) };
      }
      homePayloadCalls++;
      if (homePayloadCalls === 1) throw new Error('offline');
      return { ok: true, status: 200, json: async () => samplePayload };
    },
  };
  win.window = win;

  vm.runInNewContext(readRepo('public/assets/cosmos.js'), win, { filename: 'cosmos.js' });
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(reportVisitCalls, 1, 'cosmos.js must call NNCore.reportVisit() on boot');
  assert.equal(showNetErrorCalls, 1, 'initial load failure must invoke NNCore.showNetError');
  assert.equal(win.__COSMOS_HOME_STATE, 'error');
  assert.equal(typeof savedRetryFn, 'function');

  // Retry succeeds -> renders all sections once
  savedRetryFn();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(win.__COSMOS_HOME_STATE, 'loaded');

  const expand = elMap.get('builderExpand');
  assert.match(elMap.get('builderSky').innerHTML, /@builderA/);
  assert.equal(expand.getAttribute('aria-expanded'), 'false');
  expand.onclick();
  assert.equal(expand.getAttribute('aria-expanded'), 'true');
  const cinema = elMap.get('cinemaStage');
  assert.match(cinema.innerHTML, /选片 &lt;test&gt;/);
  const screen = makeDomNode('div');
  screen.classList.add('screen');
  cinema.appendChild(screen);
  cinema.onclick({ target: { closest: () => ({ dataset: { pick: '1' } }) } });
  assert.match(screen.innerHTML, /video\/BV1/);

  const watchedIds = ['feedList', 'builderSky', 'buildersList', 'claimRoster', 'wallFeed', 'cinemaStage', 'cinemaGalStrip', 'worldsShowcase'];
  const writesBeforeTick = Object.fromEntries(watchedIds.map((id) => [id, elMap.get(id)._innerHtmlWrites]));
  for (const id of watchedIds) {
    assert.ok(writesBeforeTick[id] >= 1, `${id} should have rendered initially`);
  }

  // Run 30s background poll with identical payload -> 0 DOM innerHTML writes on all watched sections!
  assert.equal(typeof pollFn, 'function');
  pollFn();
  await new Promise((r) => setTimeout(r, 20));
  for (const id of watchedIds) {
    assert.equal(
      elMap.get(id)._innerHtmlWrites,
      writesBeforeTick[id],
      `unchanged 30s tick must skip innerHTML rewrite for #${id}`,
    );
  }
  assert.equal(expand.getAttribute('aria-expanded'), 'true');
  assert.match(screen.innerHTML, /video\/BV1/);
  assert.equal(highlightCalls, 0, 'no analysis request on initial load or polling');
  elMap.get('homeHighlights').hidden = true;
  const toggle = elMap.get('highlightToggle');
  await toggle.onclick();
  assert.equal(highlightCalls, 1);
  assert.match(elMap.get('homeHighlights').innerHTML, /321/);
  assert.doesNotMatch(elMap.get('homeHighlights').innerHTML, /<img/);
  await toggle.onclick();
  await toggle.onclick();
  assert.equal(highlightCalls, 1, 'rapid reopening reuses the result');

  const gift = { ts: Date.now() - 120000, star_slug:'qiaoqiao', room_id:20001, item_name:'test', count:2 };
  samplePayload.pulse.gifts = [gift, gift];
  pollFn();
  await new Promise(setImmediate);
  assert.equal(elMap.get('feedLabel').textContent, '最近动态');
  assert.equal(elMap.get('feedList').innerHTML.match(/<time>/g)?.length, 1);
  gift.ts = Date.now();
  pollFn();
  await new Promise(setImmediate);
  assert.equal(elMap.get('feedLabel').textContent, '此刻现场');

  let now = 1000;
  await t.test('avatar-as-planet nodes omit legacy surface/tag and toggle live state cleanly on 30s tick', async () => {
    const nodes = elMap.get('orreryNodes').children;
    assert.equal(nodes.length, 2);
    for (const node of nodes) {
      assert.equal(node.querySelector('.planet-surface'), null);
      assert.equal(node.querySelector('.star-live-tag'), null);
      assert.ok(node.querySelector('.star-orb img'), 'each star orb must render an avatar img');
      assert.equal(node.classList.contains('is-live'), true);
      assert.equal(node.querySelectorAll('.star-live-ring').length, 1);
    }
    const qiaoNode = nodes[1];
    assert.equal(qiaoNode.querySelector('.star-orb img').src, '/api/avatar?u=2');

    // Simulate 30s poll where qiaoqiao goes offline
    samplePayload.stars = samplePayload.stars.map((s) => (
      s.slug === 'qiaoqiao' ? { ...s, live: { ...s.live, live_status: 'OFF' } } : s
    ));
    pollFn();
    await new Promise(setImmediate);
    assert.equal(qiaoNode.classList.contains('is-live'), false);
    assert.equal(qiaoNode.querySelectorAll('.star-live-ring').length, 0);
    assert.equal(qiaoNode.querySelector('.star-live-tag'), null);
    assert.equal(nodes[0].classList.contains('is-live'), true);
    assert.equal(nodes[0].querySelectorAll('.star-live-ring').length, 1);

    // Simulate 30s poll where qiaoqiao comes back online
    samplePayload.stars = samplePayload.stars.map((s) => (
      s.slug === 'qiaoqiao' ? { ...s, live: { ...s.live, live_status: 'ON' } } : s
    ));
    pollFn();
    await new Promise(setImmediate);
    assert.equal(qiaoNode.classList.contains('is-live'), true);
    assert.equal(qiaoNode.querySelectorAll('.star-live-ring').length, 1);
    assert.equal(qiaoNode.querySelector('.star-live-tag'), null);
    assert.equal(qiaoNode.querySelector('.planet-surface'), null);
  });

  await t.test('mobile planets orbit tilted tiers at distinct speeds and hold still during touch', () => {
    win.innerWidth = 390;
    Object.assign(elMap.get('orreryWrap'), { clientWidth: 370, clientHeight: 490 });
    windowEvents.dispatch('resize');
    const nodes = elMap.get('orreryNodes');
    const positions = () => nodes.children.map(n => n.style.transform);
    assert.equal(nodes.children.length, 2);
    elMap.get('motionToggle').click(); // leave the initial reduced-motion state
    frame(now);
    const initial = positions();
    nodes.dispatch('pointerdown', { isPrimary: true, pointerId: 1, target: { closest: () => nodes.children[0] } });
    for (let i = 0; i < 10; i++) frame(now += 50);
    assert.deepEqual(positions(), initial);
    windowEvents.dispatch('pointercancel', { pointerId: 1 });
    const xy = s => s.match(/-?[\d.]+(?=px)/g).map(Number);
    const [cx0, cy0] = xy(initial[0]);
    const [sx0, sy0] = xy(initial[1]);
    // Core tier reaches the opposite quadrant after 15s (half of its 30s orbit).
    for (let i = 0; i < 300; i++) frame(now += 50);
    const [cx15, cy15] = xy(positions()[0]);
    assert.ok((cx15 - 185) * (cx0 - 185) < 0 && (cy15 - 245) * (cy0 - 245) < 0);
    // At 30s the core tier completes a full turn while tier 2 (40s) is still 3/4 through.
    for (let i = 0; i < 300; i++) frame(now += 50);
    const [cx30, cy30] = xy(positions()[0]);
    assert.ok((cx30 - 185) * (cx0 - 185) > 0 && (cy30 - 245) * (cy0 - 245) > 0);
    assert.notEqual(positions()[1], initial[1]);
    // Full 120s cycle (1800 more 50ms ticks) brings both tiers back to their initial positions.
    for (let i = 0; i < 1800; i++) frame(now += 50);
    assert.deepEqual(positions(), initial);
  });

  await t.test('mobile chat moves with the source and stays within the two-bubble limit', async () => {
    elMap.get('starPopover').hidden = elMap.get('feedHistory').hidden = true;
    samplePayload.pulse.chats = samplePayload.stars.map(s => ({
      room_id: s.room_id, star_name: s.name, content: '晚上好', ts: Date.now(),
    }));
    pollFn();
    await new Promise(setImmediate);
    bubbleTick();
    const bubbles = elMap.get('liveBubbleLayer').children;
    assert.equal(bubbles.length, 1);
    frame(now += 50);
    const start = bubbles[0].style.translate;
    frame(now += 50);
    assert.notEqual(bubbles[0].style.translate, start);
    bubbleTick();
    bubbleTick();
    assert.equal(bubbles.length, 2);
  });
});

test('xiaoshuang/app.js renders visible offline error + working retry button instead of empty catch', async () => {
  const xsSrc = readRepo('stars/xiaoshuang/app.js');
  assert.doesNotMatch(xsSrc, /\.catch\(\s*function\s*\(\)\s*\{\s*\}\s*\)/);

  const view = makeDomNode('main', 'xsView');
  const liveEl = makeDomNode('span', 'xsLive');
  const toastEl = makeDomNode('div', 'xsToast');
  let fetchCount = 0;
  let renderedHome = false;

  const doc = {
    getElementById: (id) => (id === 'xsView' ? view : id === 'xsLive' ? liveEl : id === 'xsToast' ? toastEl : null),
    querySelectorAll: () => [],
    createElement: (tag) => makeDomNode(tag),
  };

  const win = {
    document: doc,
    location: { hash: '#/home' },
    scrollTo() {},
    addEventListener() {},
    setTimeout,
    clearTimeout,
    NiuniuStarModules: {
      bindInteractions() {},
      renderHomeExtras() { renderedHome = true; return '<div>extras</div>'; },
    },
    fetch: async () => {
      fetchCount++;
      if (fetchCount === 1) throw new Error('network down');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          star: { slug: 'xiaoshuang', name: '小爽', room_id: '31460449', bio: '晴空日记', huya_url: 'https://www.huya.com/31460449', avatar_proxy: '/api/avatar?u=3', live: { live_status: 'OFF', chats: 0 } },
        }),
      };
    },
  };
  win.window = win;

  vm.runInNewContext(xsSrc, win, { filename: 'xiaoshuang-app.js' });
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(fetchCount, 1);
  assert.equal(liveEl.textContent, '暂时离线');
  const alertBox = view.children[0];
  assert.ok(alertBox, 'error box must be rendered inside #xsView');
  assert.equal(alertBox.getAttribute('role'), 'alert');
  const retryBtn = alertBox.children.find((c) => c.tagName === 'BUTTON');
  assert.ok(retryBtn, 'retry button must be present');

  // Clicking retry fetches again and renders home view
  retryBtn.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(fetchCount, 2);
  assert.equal(renderedHome, true);
});
