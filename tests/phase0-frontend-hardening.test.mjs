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

const TOUCHED_JS_FILES = [
  'public/assets/cosmos.js',
  'public/assets/home-pro.js',
  'stars/liaoliao/christmas.js',
  'stars/liaoliao/ambience.js',
  'stars/liaoliao/home.js',
  'stars/liaoliao/pet.js',
  'stars/bangbang/christmas.js',
  'stars/bangbang/music.js',
  'stars/bangbang/app.js',
  'stars/bangbang/pet.js',
  'stars/qiaoqiao/room.js',
  'stars/huashengmi/pet.js',
];

test('all modified JS files pass node --check syntax validation', () => {
  for (const rel of TOUCHED_JS_FILES) {
    assert.doesNotThrow(
      () => execFileSync(process.execPath, ['--check', path.join(ROOT, rel)], { stdio: 'pipe' }),
      `node --check failed for ${rel}`,
    );
  }
});

test('cosmos.js cancels/gates rAF on hidden, off-stage, and motionPaused and exposes home loading state', () => {
  const src = readRepo('public/assets/cosmos.js');
  assert.match(src, /function canRunLoop\(\)\s*\{\s*return !document\.hidden && stageVisible && !motionPaused;\s*\}/);
  assert.match(src, /cancelAnimationFrame\(rafId\)/);
  assert.match(src, /function ensureLoop\(\)/);
  assert.match(src, /document\.addEventListener\('visibilitychange',\s*ensureLoop\)/);
  assert.match(src, /window\.__COSMOS_HOME_STATE\s*=\s*'loading'/);
  assert.match(src, /window\.__COSMOS_HOME_STATE\s*=\s*'loaded'/);
  assert.doesNotMatch(src, /function loop\(now\)\s*\{[\s\S]{0,220}if \(!document\.hidden && stageVisible\)[\s\S]{0,300}requestAnimationFrame\(loop\);\s*\}/);
});

test('liaoliao christmas.js stops the opening and cancels rAF on visibilitychange', () => {
  const src = readRepo('stars/liaoliao/christmas.js');
  assert.match(src, /function draw\(now\)\s*\{\s*if\s*\(document\.hidden\)\s*return;/);
  assert.match(src, /document\.addEventListener\('visibilitychange',\s*stop\)/);
  assert.match(src, /function stop\(\)\s*\{[^}]*cancelAnimationFrame\(frame\)/);
});

test('bangbang christmas.js pauses rAF when hidden and resumes on visibilitychange', () => {
  const src = readRepo('stars/bangbang/christmas.js');
  assert.match(src, /function draw\(now\)\s*\{\s*frame\s*=\s*0;\s*if\s*\(!intro\.open\s*\|\|\s*document\.hidden\)\s*return;/);
  assert.match(src, /document\.addEventListener\('visibilitychange'/);
  assert.match(src, /if\s*\(document\.hidden\)\s*\{[\s\S]{0,120}cancelAnimationFrame\(frame\)/);
});

test('all targeted setInterval callbacks guard against document.hidden', () => {
  const files = [
    'stars/liaoliao/ambience.js',
    'stars/liaoliao/home.js',
    'stars/liaoliao/pet.js',
    'stars/bangbang/app.js',
    'stars/bangbang/pet.js',
    'stars/qiaoqiao/room.js',
    'stars/huashengmi/pet.js',
  ];

  for (const rel of files) {
    const src = readRepo(rel);
    const matches = [...src.matchAll(/setInterval\s*\(/g)];
    assert.ok(matches.length > 0, `${rel} should have at least one setInterval`);
    for (const m of matches) {
      const snippet = src.slice(m.index, m.index + 260);
      assert.match(
        snippet,
        /document\.hidden/,
        `${rel} has unguarded setInterval near index ${m.index}: ${snippet.slice(0, 100)}`,
      );
    }
  }
});

test('bangbang/pet.js bounds 400ms hello interval and fixes full-collection template string', () => {
  const src = readRepo('stars/bangbang/pet.js');
  assert.match(src, /if\s*\(script\.failed\)\s*\{\s*clearInterval\(hello\);/);
  assert.match(src, /MAX_HELLO_TRIES/);
  assert.match(src, /clearInterval\(hello\)/);
  assert.doesNotMatch(src, /'桌宠全收集！\$\{ALL\}/, 'literal single-quoted ${ALL} template bug must be fixed');
  assert.match(src, /`桌宠全收集！\$\{ALL\} 个我都被你找到啦`/);
});

test('bangbang/music.js uses streaming <audio preload="none"> without decodeAudioData and supports fade/switch/duck/visibility', async () => {
  const src = readRepo('stars/bangbang/music.js');
  assert.doesNotMatch(src, /decodeAudioData/);
  assert.doesNotMatch(src, /OfflineAudioContext/);
  assert.doesNotMatch(src, /\bfetch\s*\(/);
  assert.match(src, /new Audio\(\)/);
  assert.match(src, /preload\s*=\s*['"]none['"]/);

  // Behavioral VM test of bangbang/music.js
  let nowMs = 1000;
  const createdAudios = [];
  const docListeners = new Map();
  const rafQueue = new Map();
  let nextRafId = 1;
  const observers = [];
  const storage = new Map();

  class FakeAudio {
    constructor() {
      this.preload = 'auto';
      this.loop = false;
      this.volume = 1;
      this.src = '';
      this.paused = true;
      this.playCalls = 0;
      this.pauseCalls = 0;
      this.removedSrc = false;
      createdAudios.push(this);
    }
    play() {
      this.playCalls++;
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.pauseCalls++;
      this.paused = true;
    }
    removeAttribute(name) {
      if (name === 'src') {
        this.src = '';
        this.removedSrc = true;
      }
    }
  }

  function makeBtn(id) {
    const attrs = {};
    const handlers = {};
    return {
      id,
      title: '',
      attrs,
      setAttribute(k, v) { attrs[k] = String(v); },
      addEventListener(type, fn) { (handlers[type] ||= []).push(fn); },
      click() { (handlers.click || []).forEach(fn => fn()); },
    };
  }

  const musicBtn = makeBtn('music');
  const hallMusicBtn = makeBtn('hall-music');
  const root = { dataset: { theme: 'summer' } };
  const hall = { open: false, dataset: { state: 'idle' } };
  const toastEl = { textContent: '', hidden: true };

  const doc = {
    hidden: false,
    documentElement: root,
    querySelector(sel) { return sel === '#overture' ? hall : null; },
    querySelectorAll(sel) { return sel === '#music,#hall-music' ? [musicBtn, hallMusicBtn] : []; },
    getElementById(id) { return id === 'bbToast' ? toastEl : null; },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    dispatch(type, detail) {
      for (const fn of docListeners.get(type) || []) fn({ type, detail, target: {} });
    },
  };

  class FakeMutationObserver {
    constructor(cb) { this.cb = cb; observers.push(this); }
    observe() {}
    trigger() { this.cb(); }
  }

  const ctx = {
    Audio: FakeAudio,
    MutationObserver: FakeMutationObserver,
    document: doc,
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
    },
    performance: { now: () => nowMs },
    requestAnimationFrame: cb => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame: id => { rafQueue.delete(id); },
    matchMedia: () => ({ matches: false }),
    dayCycle: { thrifty: false },
    setTimeout,
    clearTimeout,
  };

  function flushRaf(advanceMs) {
    nowMs += advanceMs;
    const entries = [...rafQueue.entries()];
    rafQueue.clear();
    for (const [, cb] of entries) cb(nowMs);
  }

  vm.runInNewContext(src, ctx, { filename: 'bangbang-music.js' });

  // Nothing downloaded before user enables music
  assert.equal(createdAudios.length, 0);

  // Toggle ON -> creates streaming Audio with preload="none" & loop=true for day track
  musicBtn.click();
  await new Promise(r => setImmediate(r));
  assert.equal(createdAudios.length, 1);
  const dayTrack = createdAudios[0];
  assert.equal(dayTrack.preload, 'none');
  assert.equal(dayTrack.loop, true);
  assert.equal(dayTrack.src, '/stars/bangbang/assets/bgm/bgm-day.m4a?v=1');
  assert.equal(dayTrack.paused, false);
  assert.equal(storage.get('bangbang.music'), '1');

  // Step fade to full volume (LEVEL = 0.35)
  flushRaf(2500);
  assert.ok(Math.abs(dayTrack.volume - 0.35) < 0.001, `expected volume ~0.35, got ${dayTrack.volume}`);
  assert.equal(rafQueue.size, 0, 'rAF should stop when fade settles');

  // Voice ducking drops volume to LEVEL * WHISPER (0.35 * 0.25 = 0.0875)
  doc.dispatch('bangbang:voice', true);
  flushRaf(200);
  assert.ok(Math.abs(dayTrack.volume - 0.0875) < 0.001, `expected ducked volume ~0.0875, got ${dayTrack.volume}`);
  doc.dispatch('bangbang:voice', false);
  flushRaf(500);
  assert.ok(Math.abs(dayTrack.volume - 0.35) < 0.001, `expected restored volume ~0.35, got ${dayTrack.volume}`);

  // Theme switch summer -> night crossfades to bgm-night.m4a and releases old day track
  root.dataset.theme = 'night';
  observers[0].trigger();
  await new Promise(r => setImmediate(r));
  assert.equal(createdAudios.length, 2);
  const nightTrack = createdAudios[1];
  assert.equal(nightTrack.preload, 'none');
  assert.equal(nightTrack.src, '/stars/bangbang/assets/bgm/bgm-night.m4a?v=1');
  flushRaf(2500);
  assert.equal(dayTrack.paused, true);
  assert.equal(dayTrack.removedSrc, true);
  assert.ok(Math.abs(nightTrack.volume - 0.35) < 0.001);

  // Hidden tab pauses immediately; visible tab resumes
  doc.hidden = true;
  doc.dispatch('visibilitychange');
  assert.equal(nightTrack.paused, true);
  assert.equal(rafQueue.size, 0);

  doc.hidden = false;
  doc.dispatch('visibilitychange');
  assert.equal(nightTrack.paused, false);
});

test('bangbang/index.html removes duplicate preloads for inlined first-textures and BGM LICENSE.txt covers all 3 tracks', () => {
  const html = readRepo('stars/bangbang/index.html');
  const styleMatch = html.match(/<style id="first-textures">([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'first-textures style block should exist');
  const inlinedNames = [...styleMatch[1].matchAll(/--([a-z-]+):url\(data:/g)].map(m => m[1]);
  assert.ok(inlinedNames.includes('wings'));
  assert.ok(inlinedNames.includes('thorax'));
  assert.ok(inlinedNames.includes('prism'));

  const headScript = html.slice(0, html.indexOf('<style id="first-textures">'));
  for (const tex of inlinedNames) {
    assert.doesNotMatch(
      headScript,
      new RegExp(`['"]${tex}\\.(?:webp|png)['"]`),
      `head preload must not duplicate inlined texture ${tex}`,
    );
  }

  const licensePath = path.join(ROOT, 'stars/bangbang/assets/bgm/LICENSE.txt');
  assert.ok(fs.existsSync(licensePath), 'stars/bangbang/assets/bgm/LICENSE.txt must exist');
  const licenseText = fs.readFileSync(licensePath, 'utf8');
  for (const track of ['bgm-day.m4a', 'bgm-night.m4a', 'bgm-christmas.m4a']) {
    assert.ok(licenseText.includes(track), `LICENSE.txt must mention ${track}`);
  }
});

test('qiaoqiao/index.html and xiaoshuang/index.html use proper ?v=__V_CSS__ / ?v=__V_JS__ cache busting', () => {
  const qiaoHtml = readRepo('stars/qiaoqiao/index.html');
  assert.doesNotMatch(qiaoHtml, /\.css\?v=__V_JS__/);
  const qiaoLocalCss = [...qiaoHtml.matchAll(/href="(\/stars\/qiaoqiao\/[^"]+\.css[^"]*)"/g)].map(m => m[1]);
  assert.ok(qiaoLocalCss.length >= 10);
  for (const href of qiaoLocalCss) {
    assert.match(href, /\?v=__V_CSS__$/, `expected ?v=__V_CSS__ on ${href}`);
  }

  const xsHtml = readRepo('stars/xiaoshuang/index.html');
  assert.match(xsHtml, /href="\/stars\/xiaoshuang\/style\.css\?v=__V_CSS__"/);
  assert.match(xsHtml, /src="\/stars\/xiaoshuang\/app\.js\?v=__V_JS__"/);
});

test('home-pro.js eliminates 1.5s duplicate /api/cosmos/home fetch storm, bumpMo offsetWidth reflow, and spark MO storm', () => {
  const src = readRepo('public/assets/home-pro.js');
  // No 1500ms unconditional fallback fetch
  assert.doesNotMatch(src, /setTimeout\([\s\S]{0,220}fetch\('\/api\/cosmos\/home'[\s\S]{0,180}1500\)/);
  // bumpMo block has zero offsetWidth forced reflow
  const bumpStart = src.indexOf('var bumpMo = new MutationObserver');
  assert.ok(bumpStart > 0);
  const bumpBlock = src.slice(bumpStart, bumpStart + 900);
  assert.doesNotMatch(bumpBlock, /offsetWidth/);

  // Behavioral VM test of home-pro.js
  function runHomePro({ cosmosState, lastData = null }) {
    const fetches = [];
    const winListeners = new Map();
    const docListeners = new Map();
    const mos = [];
    const rafs = [];
    let offsetWidthReads = 0;

    function makeEl(id = '', classes = []) {
      const cls = new Set(classes);
      const attrs = {};
      const el = {
        id,
        nodeType: 1,
        hidden: false,
        innerHTML: '',
        textContent: '',
        children: [],
        parentElement: null,
        style: { setProperty() {}, removeProperty() {} },
        classList: {
          add(...xs) { xs.forEach(x => cls.add(x)); },
          remove(...xs) { xs.forEach(x => cls.delete(x)); },
          toggle(x, f) {
            if (f === undefined) { cls.has(x) ? cls.delete(x) : cls.add(x); return cls.has(x); }
            f ? cls.add(x) : cls.delete(x);
            return !!f;
          },
          contains(x) { return cls.has(x); },
        },
        get offsetWidth() {
          offsetWidthReads++;
          return 120;
        },
        getAttribute(k) { return attrs[k] ?? null; },
        setAttribute(k, v) { attrs[k] = String(v); },
        hasAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k); },
        addEventListener() {},
        appendChild(child) { this.children.push(child); return child; },
        insertBefore(child) { this.children.push(child); return child; },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        closest() { return null; },
        getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 40 }; },
      };
      return el;
    }

    const scrollMembers = makeEl('scrollMembers');
    const wallConst = makeEl('wallConstellation');
    const pbBig = makeEl('bentoTotalRev', ['pb-big', 'is-bump']);
    const mainStart = makeEl('mainStart');
    const byId = new Map([
      ['scrollMembers', scrollMembers],
      ['wallConstellation', wallConst],
      ['mainStart', mainStart],
    ]);

    const doc = {
      body: makeEl('body'),
      documentElement: { scrollHeight: 2000, scrollTop: 0 },
      getElementById(id) { return byId.get(id) || null; },
      querySelector() { return null; },
      querySelectorAll(sel) { return sel === '.pb-v, .pb-big' ? [pbBig] : []; },
      createElement(tag) { return makeEl(tag); },
      addEventListener(type, fn) {
        if (!docListeners.has(type)) docListeners.set(type, []);
        docListeners.get(type).push(fn);
      },
    };

    class FakeMO {
      constructor(cb) { this.cb = cb; this.targets = []; mos.push(this); }
      observe(target) { this.targets.push(target); }
    }

    const win = {
      document: doc,
      MutationObserver: FakeMO,
      matchMedia: () => ({ matches: false }),
      pageYOffset: 0,
      innerHeight: 900,
      scrollTo() {},
      requestAnimationFrame(cb) { rafs.push(cb); return rafs.length; },
      setTimeout: () => 0,
      clearTimeout: () => {},
      __COSMOS_HOME_STATE: cosmosState,
      __COSMOS_LAST_DATA: lastData,
      fetch(url) {
        fetches.push(url);
        return Promise.resolve({
          json: () => Promise.resolve({ stars: [{ slug: 'bangbang', name: '邦邦', is_core: false }], highlights: { notes: [] } }),
        });
      },
      addEventListener(type, fn) {
        if (!winListeners.has(type)) winListeners.set(type, []);
        winListeners.get(type).push(fn);
      },
      dispatch(type, detail) {
        for (const fn of winListeners.get(type) || []) fn({ type, detail });
      },
    };
    win.window = win;

    vm.runInNewContext(src, win, { filename: 'home-pro.js' });
    return { win, fetches, mos, rafs, scrollMembers, wallConst, pbBig, makeEl, getOffsetWidthReads: () => offsetWidthReads };
  }

  // Case 1: cosmos.js is loading -> load event must NOT fire duplicate /api/cosmos/home fetch
  const envLoading = runHomePro({ cosmosState: 'loading' });
  envLoading.win.dispatch('load');
  assert.equal(envLoading.fetches.length, 0, 'must not duplicate /api/cosmos/home while cosmos.js is loading');

  // When cosmos:data arrives, scrollMembers & wallConstellation render
  envLoading.win.dispatch('cosmos:data', {
    stars: [{ slug: 'bangbang', name: '邦邦', is_core: false }],
    highlights: { notes: [] },
  });
  assert.equal(envLoading.scrollMembers.getAttribute('data-ready'), '1');
  assert.equal(envLoading.wallConst.getAttribute('data-ready'), '1');

  // Case 2: cosmos.js never loaded -> single fallback fetch on load
  const envMissing = runHomePro({ cosmosState: undefined });
  envMissing.win.dispatch('load');
  envMissing.win.dispatch('load');
  assert.deepEqual(envMissing.fetches, ['/api/cosmos/home'], 'fallback should fire at most once when cosmos.js never ran');

  // Case 3: bumpMo toggles .is-bump via rAF with ZERO offsetWidth forced reflow
  const bumpMo = envLoading.mos.find(m => m.targets.includes(envLoading.pbBig));
  assert.ok(bumpMo, 'bumpMo observer should observe .pb-big');
  envLoading.rafs.length = 0;
  bumpMo.cb([{ target: envLoading.pbBig }]);
  assert.equal(envLoading.pbBig.classList.contains('is-bump'), false);
  assert.equal(envLoading.getOffsetWidthReads(), 0, 'bumpMo must never read offsetWidth');
  // Flush double rAF
  while (envLoading.rafs.length) {
    const batch = envLoading.rafs.splice(0);
    batch.forEach(fn => fn());
  }
  assert.equal(envLoading.pbBig.classList.contains('is-bump'), true);
  assert.equal(envLoading.getOffsetWidthReads(), 0);

  // Case 4: main MO ignores hp-mini-spark insertions
  const mainMo = envLoading.mos.find(m => m.targets.some(t => t.id === 'mainStart'));
  assert.ok(mainMo);
  envLoading.rafs.length = 0;
  const spark = envLoading.makeEl('', ['hp-mini-spark']);
  mainMo.cb([{ addedNodes: [spark] }]);
  assert.equal(envLoading.rafs.length, 0, 'hp-mini-spark additions must not trigger main MutationObserver rAF');
});
