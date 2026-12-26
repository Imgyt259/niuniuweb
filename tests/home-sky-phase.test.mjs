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

function makeClassList(initial = []) {
  const set = new Set(initial);
  return {
    add: (...cls) => cls.forEach((c) => set.add(c)),
    remove: (...cls) => cls.forEach((c) => set.delete(c)),
    contains: (c) => set.has(c),
    toggle: (c, force) => {
      const next = force === undefined ? !set.has(c) : !!force;
      if (next) set.add(c);
      else set.delete(c);
      return next;
    },
    toArray: () => Array.from(set),
  };
}

function makeFakeDateClass(fixedMs, fixedLocalHour) {
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(fixedMs);
      else super(...args);
    }
    static now() {
      return fixedMs;
    }
    getHours() {
      if (fixedLocalHour !== undefined && this.getTime() === fixedMs) {
        return fixedLocalHour;
      }
      return super.getHours();
    }
  }
  return FakeDate;
}

function bootCosmosVm({ nowMs = Date.parse('2026-05-15T04:00:00Z'), stageWidth = 1440, stageHeight = 900 } = {}) {
  const src = readRepo('public/assets/cosmos.js');
  const styleProps = new Map();
  const rootEl = {
    dataset: {},
    classList: makeClassList(),
    style: {
      setProperty: (k, v) => styleProps.set(k, v),
      removeProperty: (k) => styleProps.delete(k),
      getPropertyValue: (k) => styleProps.get(k) || '',
    },
  };
  const festivalChip = { id: 'stageFestivalChip', hidden: true, textContent: '' };
  const drawnArcs = [];
  const canvasCtx = {
    setTransform() {},
    clearRect() {},
    beginPath() {},
    arc(x, y, r) { drawnArcs.push({ x, y, r, fillStyle: this.fillStyle, alpha: this.globalAlpha }); },
    fill() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    createLinearGradient() { return { addColorStop() {} }; },
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'round',
  };
  const canvasEl = {
    width: 0,
    height: 0,
    getContext: (type) => (type === '2d' ? canvasCtx : null),
  };
  const stageEl = {
    clientWidth: stageWidth,
    clientHeight: stageHeight,
    classList: makeClassList(),
    addEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, right: stageWidth, bottom: stageHeight, width: stageWidth, height: stageHeight }),
    querySelector: () => null,
  };
  const elements = new Map([
    ['cosmosStage', stageEl],
    ['cosmosCanvas', canvasEl],
    ['stageFestivalChip', festivalChip],
  ]);

  let rafCb = null;
  let nextRaf = 1;
  const intervals = [];

  const doc = {
    hidden: false,
    documentElement: rootEl,
    body: { appendChild() {}, classList: makeClassList() },
    getElementById: (id) => elements.get(id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    createElement: () => ({
      className: '',
      dataset: {},
      style: { setProperty() {}, removeProperty() {} },
      classList: makeClassList(),
      setAttribute() {},
      addEventListener() {},
      appendChild() {},
      querySelector: () => null,
      querySelectorAll: () => [],
    }),
  };

  const sandbox = {
    Date: makeFakeDateClass(nowMs),
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    JSON,
    RegExp,
    Error,
    Promise,
    parseInt,
    parseFloat,
    isNaN,
    encodeURIComponent,
    decodeURIComponent,
    console,
    performance: { now: () => 1000 },
    history: { state: null, replaceState() {} },
    location: { hash: '', href: 'https://niuniu.example/' },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({ stars: [] }) }),
    requestAnimationFrame: (fn) => { rafCb = fn; return nextRaf++; },
    cancelAnimationFrame() { rafCb = null; },
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval: (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; },
    clearInterval() {},
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    document: doc,
    innerWidth: stageWidth,
    innerHeight: stageHeight,
    devicePixelRatio: 1,
    addEventListener() {},
    dispatchEvent() {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  vm.runInNewContext(src, sandbox, { filename: 'public/assets/cosmos.js' });

  return {
    NNHomeSky: sandbox.window.NNHomeSky,
    rootEl,
    festivalChip,
    styleProps,
    drawnArcs,
    stepFrame(now) {
      if (rafCb) {
        const fn = rafCb;
        rafCb = null;
        fn(now);
      }
    },
  };
}

function extractHeadInlineScript() {
  const html = readRepo('public/cosmos.html');
  const headMatch = html.match(/<head>([\s\S]*?)<\/head>/i);
  assert.ok(headMatch, 'cosmos.html should have a <head>');
  const scriptMatch = headMatch[1].match(/<script>([\s\S]*?)<\/script>/i);
  assert.ok(scriptMatch, 'cosmos.html <head> should have an inline bootstrap <script>');
  return scriptMatch[1];
}

function runHeadScript({ storedMode = null, localHour = 12, systemDark = false, throwStorage = false } = {}) {
  const scriptSrc = extractHeadInlineScript();
  const rootEl = { dataset: {}, classList: makeClassList() };
  const themeMeta = { content: '#F5F5F7' };
  const appended = [];
  const baseMs = Date.parse('2026-06-15T12:00:00Z');

  const sandbox = {
    Date: makeFakeDateClass(baseMs, localHour),
    localStorage: {
      getItem: () => {
        if (throwStorage) throw new Error('blocked');
        return storedMode;
      },
    },
    matchMedia: () => ({ matches: systemDark }),
    location: { hash: '', replace() {} },
    fetch: () => Promise.resolve({ ok: true }),
    document: {
      documentElement: rootEl,
      head: { appendChild: (el) => appended.push(el) },
      createElement: (tag) => ({ tagName: tag.toUpperCase() }),
      querySelector: (sel) => (sel === 'meta[name="theme-color"]' ? themeMeta : null),
    },
  };
  sandbox.window = sandbox;

  vm.runInNewContext(scriptSrc, sandbox, { filename: 'cosmos.html#head-script' });

  const preloads = appended.filter((el) => el.tagName === 'LINK' && el.rel === 'preload' && el.as === 'image');
  return { rootEl, themeMeta, preloads };
}

test('syntax checks pass for cosmos.js and home-pro.js', () => {
  for (const rel of ['public/assets/cosmos.js', 'public/assets/home-pro.js']) {
    assert.doesNotThrow(
      () => execFileSync(process.execPath, ['--check', path.join(ROOT, rel)], { stdio: 'pipe' }),
      `node --check failed for ${rel}`,
    );
  }
});

test('resolveSkyPhase maps all local hour boundaries accurately', () => {
  const { NNHomeSky } = bootCosmosVm();
  assert.ok(NNHomeSky && typeof NNHomeSky.resolveSkyPhase === 'function');

  const expected = [
    [0, 'night'],
    [4, 'night'],
    [5, 'dawn'],
    [8, 'dawn'],
    [9, 'day'],
    [16, 'day'],
    [17, 'dusk'],
    [19, 'dusk'],
    [20, 'night'],
    [23, 'night'],
  ];

  for (const [hour, phase] of expected) {
    assert.equal(NNHomeSky.resolveSkyPhase(hour), phase, `hour ${hour} should resolve to ${phase}`);
  }
});

test('resolveThemeState enforces mode precedence and preload alignment', () => {
  const { NNHomeSky } = bootCosmosVm();
  const CLOUD = '/assets/cloud-sky-a1de18b3.webp';
  const SPACE = '/assets/deep-space-0a1cd4fd.webp';

  const dateAtHour = (hour) => new Date(2026, 5, 15, hour, 30, 0);

  // Unset or invalid defaults to auto
  const dawnAuto = { ...NNHomeSky.resolveThemeState(undefined, dateAtHour(6), true) };
  assert.deepEqual(dawnAuto, { mode: 'auto', skyPhase: 'dawn', isNight: false, preloadImage: CLOUD });

  const duskInvalid = { ...NNHomeSky.resolveThemeState('sepia', dateAtHour(18), true) };
  assert.deepEqual(duskInvalid, { mode: 'auto', skyPhase: 'dusk', isNight: false, preloadImage: CLOUD });

  const dayAuto = { ...NNHomeSky.resolveThemeState(null, dateAtHour(12), true) };
  assert.deepEqual(dayAuto, { mode: 'auto', skyPhase: 'day', isNight: false, preloadImage: CLOUD });

  const nightAuto = { ...NNHomeSky.resolveThemeState('auto', dateAtHour(22), false) };
  assert.deepEqual(nightAuto, { mode: 'auto', skyPhase: 'night', isNight: true, preloadImage: SPACE });

  // Explicit light and dark are never overridden by local hour or systemDark
  assert.deepEqual(
    { ...NNHomeSky.resolveThemeState('light', dateAtHour(23), true) },
    { mode: 'light', skyPhase: 'day', isNight: false, preloadImage: CLOUD },
  );
  assert.deepEqual(
    { ...NNHomeSky.resolveThemeState('dark', dateAtHour(12), false) },
    { mode: 'dark', skyPhase: 'night', isNight: true, preloadImage: SPACE },
  );

  // System follows systemDark regardless of hour
  assert.deepEqual(
    { ...NNHomeSky.resolveThemeState('system', dateAtHour(12), true) },
    { mode: 'system', skyPhase: 'night', isNight: true, preloadImage: SPACE },
  );
  assert.deepEqual(
    { ...NNHomeSky.resolveThemeState('system', dateAtHour(23), false) },
    { mode: 'system', skyPhase: 'day', isNight: false, preloadImage: CLOUD },
  );
});

test('resolveFestival matches Beijing calendar dates across UTC timezone boundaries and 2026-2030 table', () => {
  const { NNHomeSky } = bootCosmosVm();
  const { resolveFestival, FESTIVAL_PRESETS } = NNHomeSky;

  // Validate registry structure
  for (const key of ['default', 'newyear', 'spring', 'midautumn', 'winter']) {
    const p = FESTIVAL_PRESETS[key];
    assert.ok(p, `preset ${key} must exist`);
    assert.equal(p.id, key);
    assert.equal(typeof p.label, 'string');
    assert.ok(Array.isArray(p.colors) && p.colors.length > 0);
    assert.equal(p.vx.length, 2);
    assert.equal(p.vy.length, 2);
    assert.equal(p.r.length, 2);
    assert.equal(p.alpha.length, 2);
    assert.equal(typeof p.sway, 'number');
    assert.equal(typeof p.meteors, 'boolean');
    assert.equal(typeof p.accent, 'string');
  }

  // Timezone boundary checks (UTC+8)
  assert.equal(resolveFestival(Date.parse('2026-12-20T16:30:00Z')).id, 'winter');
  assert.equal(resolveFestival(Date.parse('2026-12-20T15:59:59Z')).id, 'default');
  assert.equal(resolveFestival(Date.parse('2026-12-26T15:59:59Z')).id, 'winter');
  assert.equal(resolveFestival(Date.parse('2026-12-26T16:00:00Z')).id, 'default');

  assert.equal(resolveFestival(Date.parse('2026-02-15T16:30:00Z')).id, 'spring');
  assert.equal(resolveFestival(Date.parse('2026-02-15T15:59:59Z')).id, 'default');
  assert.equal(resolveFestival(Date.parse('2026-02-23T15:59:59Z')).id, 'spring');
  assert.equal(resolveFestival(Date.parse('2026-02-23T16:00:00Z')).id, 'default');

  assert.equal(resolveFestival(Date.parse('2026-09-24T16:30:00Z')).id, 'midautumn');
  assert.equal(resolveFestival(Date.parse('2026-09-27T16:00:00Z')).id, 'default');

  assert.equal(resolveFestival(Date.parse('2026-12-31T16:30:00Z')).id, 'newyear');
  assert.equal(resolveFestival(Date.parse('2027-01-03T15:59:59Z')).id, 'newyear');
  assert.equal(resolveFestival(Date.parse('2027-01-03T16:00:00Z')).id, 'default');

  // Ordinary day
  assert.equal(resolveFestival(Date.parse('2026-05-15T04:00:00Z')).id, 'default');

  // 2027-2030 lunar table coverage
  assert.equal(resolveFestival(Date.parse('2027-02-06T04:00:00Z')).id, 'spring');
  assert.equal(resolveFestival(Date.parse('2028-01-26T04:00:00Z')).id, 'spring');
  assert.equal(resolveFestival(Date.parse('2029-02-13T04:00:00Z')).id, 'spring');
  assert.equal(resolveFestival(Date.parse('2030-02-03T04:00:00Z')).id, 'spring');

  assert.equal(resolveFestival(Date.parse('2027-09-16T04:00:00Z')).id, 'midautumn');
  assert.equal(resolveFestival(Date.parse('2028-10-04T04:00:00Z')).id, 'midautumn');
  assert.equal(resolveFestival(Date.parse('2029-09-23T04:00:00Z')).id, 'midautumn');
  assert.equal(resolveFestival(Date.parse('2030-09-13T04:00:00Z')).id, 'midautumn');
});

test('cosmos.js applies festival dataset/chip, wraps upward and downward particles, and preserves canvas caps', () => {
  const winterRun = bootCosmosVm({ nowMs: Date.parse('2026-12-20T16:30:00Z'), stageWidth: 1440, stageHeight: 900 });
  assert.equal(winterRun.rootEl.dataset.festival, 'winter');
  assert.equal(winterRun.festivalChip.hidden, false);
  assert.equal(winterRun.festivalChip.textContent, winterRun.NNHomeSky.FESTIVAL_PRESETS.winter.label);
  winterRun.stepFrame(1040);
  assert.equal(winterRun.drawnArcs.length, 110, 'desktop stage should cap particles at 110');
  for (let f = 1; f <= 120; f++) {
    winterRun.drawnArcs.length = 0;
    winterRun.stepFrame(1040 + f * 40);
  }
  assert.equal(winterRun.drawnArcs.length, 110);
  for (const arc of winterRun.drawnArcs) {
    assert.ok(arc.y >= -6 && arc.y <= 906, `winter particle y=${arc.y} must wrap cleanly within stage bounds`);
    assert.ok(arc.x >= -6 && arc.x <= 1446, `winter particle x=${arc.x} must wrap cleanly within stage bounds`);
  }

  const mobileOrdinary = bootCosmosVm({ nowMs: Date.parse('2026-05-15T04:00:00Z'), stageWidth: 390, stageHeight: 700 });
  assert.equal(mobileOrdinary.rootEl.dataset.festival, undefined);
  assert.equal(mobileOrdinary.festivalChip.hidden, true);
  assert.equal(mobileOrdinary.festivalChip.textContent, '');
  mobileOrdinary.stepFrame(1040);
  assert.equal(mobileOrdinary.drawnArcs.length, 48, 'mobile stage (<720px) should cap particles at 48');
  for (let f = 1; f <= 120; f++) {
    mobileOrdinary.drawnArcs.length = 0;
    mobileOrdinary.stepFrame(1040 + f * 40);
  }
  assert.equal(mobileOrdinary.drawnArcs.length, 48);
  for (const arc of mobileOrdinary.drawnArcs) {
    assert.ok(arc.y >= -6 && arc.y <= 706, `default particle y=${arc.y} must wrap cleanly within stage bounds`);
    assert.ok(arc.x >= -6 && arc.x <= 396, `default particle x=${arc.x} must wrap cleanly within stage bounds`);
  }
});

test('cosmos.html inline head script sets theme/skyPhase/night and preloads only active sky WebP', () => {
  const CLOUD = '/assets/cloud-sky-a1de18b3.webp';
  const SPACE = '/assets/deep-space-0a1cd4fd.webp';

  const cases = [
    { name: 'unset at dawn (6h)', opts: { storedMode: null, localHour: 6, systemDark: true }, mode: 'auto', phase: 'dawn', night: false, href: CLOUD },
    { name: 'unset at day (12h)', opts: { storedMode: null, localHour: 12, systemDark: true }, mode: 'auto', phase: 'day', night: false, href: CLOUD },
    { name: 'unset at dusk (18h)', opts: { storedMode: null, localHour: 18, systemDark: true }, mode: 'auto', phase: 'dusk', night: false, href: CLOUD },
    { name: 'unset at night (22h)', opts: { storedMode: null, localHour: 22, systemDark: false }, mode: 'auto', phase: 'night', night: true, href: SPACE },
    { name: 'invalid mode falls back to auto', opts: { storedMode: 'retro', localHour: 18, systemDark: false }, mode: 'auto', phase: 'dusk', night: false, href: CLOUD },
    { name: 'explicit light at night', opts: { storedMode: 'light', localHour: 23, systemDark: true }, mode: 'light', phase: 'day', night: false, href: CLOUD },
    { name: 'explicit dark at noon', opts: { storedMode: 'dark', localHour: 12, systemDark: false }, mode: 'dark', phase: 'night', night: true, href: SPACE },
    { name: 'system dark at noon', opts: { storedMode: 'system', localHour: 12, systemDark: true }, mode: 'system', phase: 'night', night: true, href: SPACE },
    { name: 'system light at midnight', opts: { storedMode: 'system', localHour: 1, systemDark: false }, mode: 'system', phase: 'day', night: false, href: CLOUD },
    { name: 'storage blocked still resolves auto', opts: { throwStorage: true, localHour: 21, systemDark: false }, mode: 'auto', phase: 'night', night: true, href: SPACE },
  ];

  for (const tc of cases) {
    const res = runHeadScript(tc.opts);
    assert.equal(res.rootEl.dataset.homeTheme, tc.mode, `${tc.name}: homeTheme`);
    assert.equal(res.rootEl.dataset.skyPhase, tc.phase, `${tc.name}: skyPhase`);
    assert.equal(res.rootEl.classList.contains('night'), tc.night, `${tc.name}: .night`);
    assert.equal(res.preloads.length, 1, `${tc.name}: must preload exactly one sky image`);
    assert.equal(res.preloads[0].href, tc.href, `${tc.name}: preload href`);
    assert.equal(res.themeMeta.content, tc.night ? '#101b31' : '#f5f5f7', `${tc.name}: theme-color`);
  }
});

test('home-pro.js cycles auto/light/dark/system via NNHomeSky and refreshes auto mode on visibilitychange', () => {
  const { NNHomeSky } = bootCosmosVm();
  const homeProSrc = readRepo('public/assets/home-pro.js');

  let currentHour = 7; // dawn
  let docHidden = false;
  const docListeners = new Map();
  const stored = new Map();
  const rootEl = { dataset: { homeTheme: 'auto', skyPhase: 'dawn' }, classList: makeClassList() };
  const themeMeta = { content: '#f5f5f7' };
  const attrs = new Map();
  const themeBtn = {
    title: '',
    onclick: null,
    setAttribute: (k, v) => attrs.set(k, v),
    getAttribute: (k) => attrs.get(k),
  };

  const RealDate = Date;
  class MutableHourDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(2026, 5, 15, currentHour, 0, 0);
      else super(...args);
    }
    getHours() {
      return currentHour;
    }
  }

  let intervalCalls = 0;
  const doc = {
    get hidden() { return docHidden; },
    documentElement: rootEl,
    body: { appendChild() {}, classList: makeClassList() },
    getElementById: (id) => (id === 'homeTheme' ? themeBtn : null),
    querySelector: (sel) => (sel === 'meta[name="theme-color"]' ? themeMeta : null),
    querySelectorAll: () => [],
    addEventListener: (evt, fn) => {
      if (!docListeners.has(evt)) docListeners.set(evt, []);
      docListeners.get(evt).push(fn);
    },
    createElement: () => ({
      className: '',
      type: '',
      innerHTML: '',
      style: {},
      classList: makeClassList(),
      setAttribute() {},
      querySelector: () => null,
      addEventListener() {},
    }),
  };

  const sandbox = {
    Date: MutableHourDate,
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    JSON,
    RegExp,
    Promise,
    console,
    NNHomeSky,
    localStorage: {
      getItem: (k) => (stored.has(k) ? stored.get(k) : null),
      setItem: (k, v) => stored.set(k, v),
      removeItem: (k) => stored.delete(k),
    },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    requestAnimationFrame: () => 1,
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval: () => { intervalCalls++; return intervalCalls; },
    clearInterval() {},
    document: doc,
    innerHeight: 900,
    pageYOffset: 0,
    addEventListener() {},
  };
  sandbox.window = sandbox;

  vm.runInNewContext(homeProSrc, sandbox, { filename: 'public/assets/home-pro.js' });

  // No polling interval added by home-pro.js
  assert.equal(intervalCalls, 0, 'home-pro.js must not poll time with setInterval');
  assert.equal(rootEl.dataset.homeTheme, 'auto');
  assert.equal(rootEl.dataset.skyPhase, 'dawn');
  assert.equal(rootEl.classList.contains('night'), false);
  assert.match(themeBtn.title, /按时段光照/);

  // Tab returns from hidden at night (22h) while in auto mode -> updates to night
  currentHour = 22;
  docHidden = false;
  (docListeners.get('visibilitychange') || []).forEach((fn) => fn());
  assert.equal(rootEl.dataset.skyPhase, 'night');
  assert.equal(rootEl.classList.contains('night'), true);
  assert.equal(themeMeta.content, '#101b31');

  // Cycle: auto -> light -> dark -> system -> auto
  themeBtn.onclick();
  assert.equal(rootEl.dataset.homeTheme, 'light');
  assert.equal(rootEl.dataset.skyPhase, 'day');
  assert.equal(rootEl.classList.contains('night'), false);
  assert.equal(stored.get('nn-home-theme'), 'light');

  themeBtn.onclick();
  assert.equal(rootEl.dataset.homeTheme, 'dark');
  assert.equal(rootEl.dataset.skyPhase, 'night');
  assert.equal(rootEl.classList.contains('night'), true);

  themeBtn.onclick();
  assert.equal(rootEl.dataset.homeTheme, 'system');
  assert.equal(rootEl.dataset.skyPhase, 'day');
  assert.equal(rootEl.classList.contains('night'), false);

  themeBtn.onclick();
  assert.equal(rootEl.dataset.homeTheme, 'auto');
  assert.equal(rootEl.dataset.skyPhase, 'night');
  assert.equal(rootEl.classList.contains('night'), true);
});

test('cosmos.html #hub upgrades /data#/digest to 每日宇宙记忆 without duplicate mini-link and adds hidden festival chip', () => {
  const html = readRepo('public/cosmos.html');

  const hubMatch = html.match(/<section class="sec" id="hub">([\s\S]*?)<\/section>/);
  assert.ok(hubMatch, '#hub section must exist');
  const hubHtml = hubMatch[1];

  const digestMatches = hubHtml.match(/href="\/data#\/digest"/g) || [];
  assert.equal(digestMatches.length, 1, '#hub must contain exactly one /data#/digest link');
  assert.match(hubHtml, /<a class="btn btn-outline pb-memory-btn" href="\/data#\/digest">每日宇宙记忆<\/a>/);

  const miniMatch = hubHtml.match(/<div class="pb-mini-links">([\s\S]*?)<\/div>/);
  assert.ok(miniMatch, '.pb-mini-links must exist in #hub');
  assert.doesNotMatch(miniMatch[1], /\/data#\/digest/, '.pb-mini-links must not duplicate /data#/digest');
  assert.match(miniMatch[1], /href="\/data#\/highlights">高光雷达<\/a>/);
  assert.match(miniMatch[1], /href="\/data#\/gifters">欧非榜<\/a>/);

  const stageLeftMatch = html.match(/<div class="stage-corner-left">([\s\S]*?)<div class="stage-corner-right">/);
  assert.ok(stageLeftMatch, '.stage-corner-left must exist');
  assert.match(stageLeftMatch[1], /<div class="stage-chips-row">[\s\S]*<div class="stage-festival-chip" id="stageFestivalChip" hidden><\/div>/);
});
