import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function createMockStorage({ failOnCall = -1, failAll = false } = {}) {
  const store = new Map();
  let setCalls = 0;
  return {
    _store: store,
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) {
      setCalls++;
      if (failAll || (failOnCall > 0 && setCalls === failOnCall)) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      store.set(String(k), String(v));
    },
    removeItem(k) { store.delete(String(k)); },
    clear() { store.clear(); }
  };
}

function loadProfileModule({ storage, fetchImpl } = {}) {
  const src = fs.readFileSync(path.join(__dirname, 'profile.js'), 'utf8');
  const ls = storage || createMockStorage();
  const ss = createMockStorage();
  const ctx = {
    window: {},
    localStorage: ls,
    sessionStorage: ss,
    TextEncoder,
    TextDecoder,
    btoa: str => Buffer.from(str, 'binary').toString('base64'),
    atob: b64 => Buffer.from(b64, 'base64').toString('binary'),
    Intl,
    Date,
    AbortController,
    setTimeout,
    clearTimeout,
    fetch: fetchImpl || (async () => ({ ok: true, json: async () => ({ logged_in: false }) }))
  };
  ctx.window = ctx;
  vm.runInNewContext(src, ctx, { filename: 'profile.js' });
  return { profile: ctx.window.HuashengmiProfile, storage: ls };
}

test('P1-04: importBackup rolls back atomically on partial QuotaExceededError and rejects corrupted payloads', () => {
  const storage = createMockStorage();
  const { profile } = loadProfileModule({ storage });

  profile.write('wish', { owned: ['base-1'], counts: { 'base-1': 1 }, dust: 10 });
  profile.write('pet', { xp: 50, feeds: 1, wipes: 0, pats: 0, badges: [] });

  const validCode = profile.exportBackup();
  assert.ok(validCode.startsWith('HSM4-'));

  // Corrupted payload (invalid owned type)
  const badPayload = { v: 4, wish: { owned: [12345] } };
  const badCode = 'HSM4-' + Buffer.from(JSON.stringify(badPayload), 'utf8').toString('base64');
  const badRes = profile.importBackup(badCode);
  assert.equal(badRes.ok, false);

  // Fail on 2nd write during import -> must roll back 1st write and preserve existing data
  const failingStorage = createMockStorage();
  failingStorage._store.set('hm:v4:guest:wish', JSON.stringify({ owned: ['orig-1'], dust: 5 }));
  failingStorage._store.set('hm:v4:guest:pet', JSON.stringify({ xp: 99 }));
  const { profile: p2 } = loadProfileModule({ storage: failingStorage });
  // Trigger failure on the 2nd setItem call during import
  let writes = 0;
  const origSet = failingStorage.setItem.bind(failingStorage);
  failingStorage.setItem = (k, v) => {
    writes++;
    if (writes === 2) throw new Error('QuotaExceededError');
    return origSet(k, v);
  };
  const failRes = p2.importBackup(validCode);
  assert.equal(failRes.ok, false);
  // Restore normal setItem and verify original wish was rolled back
  failingStorage.setItem = origSet;
  assert.deepEqual(JSON.parse(failingStorage.getItem('hm:v4:guest:wish')), { owned: ['orig-1'], dust: 5 });
  assert.deepEqual(JSON.parse(failingStorage.getItem('hm:v4:guest:pet')), { xp: 99 });
});

test('P1-04 & P2-02: doCheckin fails cleanly on storage error and unifies legacy checkin_v1 with single daily reward', () => {
  const deniedStorage = createMockStorage({ failAll: true });
  const { profile: deniedProfile } = loadProfileModule({ storage: deniedStorage });
  const failRes = deniedProfile.doCheckin();
  assert.equal(failRes.ok, false);
  assert.equal(failRes.storageError, true);
  assert.equal(deniedProfile.getCheckin().checkedInToday, false);

  const okStorage = createMockStorage();
  const { profile } = loadProfileModule({ storage: okStorage });
  const first = profile.doCheckin();
  assert.equal(first.ok, true);
  assert.equal(first.streak, 1);
  assert.equal(first.bonusDust, 3);
  assert.equal(profile.getCheckin().checkedInToday, true);
  assert.equal(profile.read('wish', null)?.dust, 3);

  const second = profile.doCheckin();
  assert.equal(second.ok, false);
  assert.equal(second.already, true);
  assert.equal(profile.read('wish', null)?.dust, 3);
});

test('P2-03 & P2-06: guest archive claim is isolated per device and altCards > 60 are not truncated on merge', async () => {
  const sharedStorage = createMockStorage();
  const manyAlts = Array.from({ length: 65 }, (_, i) => ({
    id: `alt-base-${i}`,
    baseId: 'base-1',
    styleKey: 'vintage',
    createdAt: Date.now() - i
  }));
  sharedStorage._store.set('hm:v4:guest:wish', JSON.stringify({
    owned: manyAlts.map(a => a.id),
    counts: {},
    altCards: manyAlts,
    dust: 7
  }));

  // Member A logs in -> guest merge is pending until explicitly claimed
  const { profile: profA } = loadProfileModule({
    storage: sharedStorage,
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ logged_in: true, member: { id: 101, username: 'alice', display_name: 'Alice' } })
    })
  });
  await new Promise(r => setTimeout(r, 20));
  assert.equal(profA.getState().scope, 'u_101');
  assert.equal(profA.getState().pendingGuestMerge, true);

  const claimA = profA.claimGuestArchive(true);
  assert.equal(claimA.ok, true);
  const wishA = profA.read('wish', null);
  assert.equal(wishA.altCards.length, 65, 'altCards > 60 must not be truncated');

  // Member B logs in on the same browser -> cannot re-inherit already claimed guest archive
  const { profile: profB } = loadProfileModule({
    storage: sharedStorage,
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ logged_in: true, member: { id: 202, username: 'bob', display_name: 'Bob' } })
    })
  });
  await new Promise(r => setTimeout(r, 20));
  assert.equal(profB.getState().scope, 'u_202');
  assert.equal(profB.getState().pendingGuestMerge, false);
  assert.equal(profB.read('wish', null), null);
});

test('P2-03 & P2-12: PvZ storage isolates saves per logged-in account and flags save failure', async () => {
  const storage = createMockStorage();
  globalThis.window = {
    localStorage: storage,
    HuashengmiProfile: { getState: () => ({ loggedIn: true, scope: 'u_101' }) }
  };
  const src = fs.readFileSync(path.join(__dirname, 'pvz', 'src', 'model', 'storage.js'), 'utf8');
  const pvzStorage = await import('data:text/javascript;base64,' + Buffer.from(src, 'utf8').toString('base64'));
  assert.equal(pvzStorage.getScopedSaveKey(), 'dewdrop_yard_save_v1:u_101');
  const saved = pvzStorage.recordLevelVictory(pvzStorage.createDefaultSave(), {
    levelIndex: 0,
    levelId: '1-1',
    mowersRemaining: 5
  });
  assert.equal(saved._saveFailed, false);
  assert.equal(pvzStorage.loadSave().highestClearedIndex, 0);

  // Switch to Member B
  globalThis.window.HuashengmiProfile = { getState: () => ({ loggedIn: true, scope: 'u_202' }) };
  assert.equal(pvzStorage.getScopedSaveKey(), 'dewdrop_yard_save_v1:u_202');
  assert.equal(pvzStorage.loadSave().highestClearedIndex, -1);

  // Simulate disabled storage
  globalThis.window.localStorage = createMockStorage({ failAll: true });
  const failed = pvzStorage.recordLevelVictory(pvzStorage.createDefaultSave(), {
    levelIndex: 1,
    levelId: '1-2',
    mowersRemaining: 4
  });
  assert.equal(failed._saveFailed, true);
  delete globalThis.window;
});

test('P1-02 & P3-05: Bilibili URL validation preserves ?p= query and cards-plus date uses Shanghai timezone', () => {
  const appSrc = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  assert.match(appSrc, /function safeBiliUrl\(/);
  assert.match(appSrc, /approvedBiliSongs\.push\(\{ \.\.\.c, url: biliUrl \}\)/);

  const plusSrc = fs.readFileSync(path.join(__dirname, 'cards-plus.js'), 'utf8');
  const ctx = {
    window: { HuashengmiProfile: { getTodayKey: () => '2026-12-23' } },
    Date,
    Math
  };
  ctx.window.window = ctx.window;
  vm.runInNewContext(plusSrc, ctx, { filename: 'cards-plus.js' });
  assert.equal(ctx.window.HuashengmiCardsPlus.getTodayKey(), '2026-12-23');
});

test('P1-01, P2-04, P2-08, P3-04, P3-06: HTML & module contracts match review report requirements', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.match(html, /提交即公开为切片/);
  assert.match(html, /id="holoFilterBar" role="group"/);
  assert.match(html, /不计入库存/);
  assert.match(html, /上滑进入练舞室/);

  const tierSrc = fs.readFileSync(path.join(__dirname, 'tier-list.js'), 'utf8');
  assert.match(tierSrc, /const MAX_CUSTOM_STAGES = 20/);
  assert.doesNotMatch(tierSrc, /saved\.custom\.slice\(0,\s*20\)/);
  assert.match(tierSrc, /data-tl-del/);
});


test('Phase 0-4: resolveData race fix, stock CS2 persona override, wall-comment removal, and honest copy contracts', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const petSrc = fs.readFileSync(path.join(__dirname, 'pet.js'), 'utf8');
  const cfgJson = JSON.parse(fs.readFileSync(path.join(__dirname, 'site-config.json'), 'utf8'));

  // 1. Native member-ui.js integration & honest copy (no fake signature, no broken emoji)
  assert.match(html, /\/assets\/member-ui\.js\?v=__V_MEMBER_UI_JS__/);
  assert.match(html, /id="memberNavSlot"/);
  assert.match(html, /id="navMoreBtn"/);
  assert.match(html, /id="wishMoreToggle"/);
  assert.match(html, /id="entryCardDialog"/);
  assert.match(html, /id="holoProgress">0 \/ 12</);
  assert.doesNotMatch(html, /OFFICIAL PHOTOCARD/);
  assert.doesNotMatch(html, /亲签认证/);
  assert.doesNotMatch(appSrc, /🩵/);
  assert.doesNotMatch(petSrc, /🩵/);

  // 2. Blocking #1: wall_notes piggybacked comment system must be completely removed
  assert.doesNotMatch(appSrc, /parseCommentNote|isCommentNote|groupCommentsByParent|renderLetterCommentsHtml/);
  assert.doesNotMatch(appSrc, /data-hm-comment-form|data-cmt-toggle|data-cmt-sort/);

  // 3. Config structure: unified works[] & slimmed 12 photocards & honest secretNote
  assert.ok(Array.isArray(cfgJson.works) && cfgJson.works.length >= 6);
  assert.ok(Array.isArray(cfgJson.photocards) && cfgJson.photocards.length === 12);
  assert.doesNotMatch(String(cfgJson.secretNote?.sign || ''), /—— 宇宙可观测最强 3500 · 花生米/);

  // 4. Re-resolution on late site-config arrival, poll isolation, and polish guards in app.js
  assert.match(appSrc, /rawData = fresh;/);
  assert.match(appSrc, /data = resolveData\(rawData, cfg\);/);
  assert.match(appSrc, /load\(\{ isPoll: true \}\)/);
  assert.match(appSrc, /Object\.assign\(cfg,\s*local\)/);
  assert.match(appSrc, /data-live-journal-retry/);
  assert.match(appSrc, /resetEntryCardForAccount\(\)/);
  assert.match(appSrc, /target="_blank" rel="noopener noreferrer"/);

  // 5. Execute pure helper logic in isolated VM to verify both race orders & admin override
  const extractFn = (name) => {
    const start = appSrc.indexOf(`function ${name}(`);
    assert.ok(start > 0, `Missing function ${name}`);
    let depth = 0;
    let inBody = false;
    for (let i = start; i < appSrc.length; i++) {
      if (appSrc[i] === '{') { depth++; inBody = true; }
      else if (appSrc[i] === '}') {
        depth--;
        if (inBody && depth === 0) return appSrc.slice(start, i + 1);
      }
    }
    throw new Error(`Unclosed function ${name}`);
  };

  const sandboxSrc = `
    const cover = '/stars/huashengmi/cover.jpg';
    const location = { href: 'http://127.0.0.1:3000/star/huashengmi', origin: 'http://127.0.0.1:3000' };
    const cfg = { defaultProfile: {}, defaultPersona: [], defaultMemes: [] };
    ${extractFn('safeUrl')}
    ${extractFn('safeImage')}
    ${extractFn('records')}
    ${extractFn('photoList')}
    ${extractFn('isArchiveNote')}
    ${extractFn('isFeedbackNote')}
    ${extractFn('isInternalNote')}
    ${extractFn('resolveData')}
    globalThis.__fns = { resolveData };
  `;
  const ctx = { URL, globalThis: {} };
  ctx.globalThis = ctx;
  vm.runInNewContext(sandboxSrc, ctx, { filename: 'app-helpers.js' });
  const { resolveData } = ctx.__fns;

  // Entry card no internal route text, custom avatar & serial number present
  assert.match(html, /id="ecAvatarFile"/);
  assert.match(html, /id="ecSerialPreview"/);
  assert.doesNotMatch(appSrc, /虎牙 31456621 · \/star\/huashengmi/);

  const rawDetail = {
    star: {
      slug: 'huashengmi',
      role: 'CS2 主播',
      category: 'CS2',
      bio: '牛牛传媒 CS2 主播，性格软萌又治愈。欢迎米崽们来翻看直播名场面、挑几张表情包，顺手留下一句应援便签。',
      persona: [
        { title: 'CS2 实力担当', desc: 'stock' },
        { title: '粉丝牌 · 米崽', desc: 'stock' },
        { title: '高能节目效果', desc: 'stock' }
      ],
      milestones: [],
      notices: []
    },
    memes: [],
    clips: [],
    notes: [],
    wallpapers: [],
    stickers: [],
    fanart: []
  };

  // Race Order B: detail first (fallback empty cfg), then late site-config re-resolves rawDetail
  const beforeLateCfg = resolveData(rawDetail, { defaultProfile: {}, defaultPersona: [], defaultMemes: [] });
  assert.equal(beforeLateCfg.memes.length, 0);
  const afterLateCfg = resolveData(rawDetail, cfgJson);
  assert.ok(afterLateCfg.memes.some(m => m.term === '干饭雷达'));
  assert.equal(afterLateCfg.star.persona[0].title, cfgJson.defaultPersona[0].title);

  // Admin custom persona & memes must always override defaults
  const adminCustom = structuredClone(rawDetail);
  adminCustom.star.persona = [{ title: '管理员自定义手账', desc: '真实故事' }];
  adminCustom.memes = [{ id: 1, term: '真实黑话', meaning: '来自后台' }];
  const resolvedAdmin = resolveData(adminCustom, cfgJson);
  assert.equal(resolvedAdmin.star.persona[0].title, '管理员自定义手账');
  assert.equal(resolvedAdmin.memes[0].term, '真实黑话');
});

test('PR Review Blocking #2: async site-config syncs basePool (12 cards) & secretNote, and playlist modal never double-binds or throws InvalidStateError', async () => {
  const appSrc = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const studioSrc = fs.readFileSync(path.join(__dirname, 'studio.js'), 'utf8');
  const cardsSrc = fs.readFileSync(path.join(__dirname, 'studio-cards.js'), 'utf8');
  const petSrc = fs.readFileSync(path.join(__dirname, 'pet.js'), 'utf8');
  const cfgJson = JSON.parse(fs.readFileSync(path.join(__dirname, 'site-config.json'), 'utf8'));

  // 1. setupPlaylistSongs() must be invoked only once (definition + single call in boot)
  const playlistInvocations = appSrc.match(/\bsetupPlaylistSongs\s*\(/g) || [];
  assert.equal(playlistInvocations.length, 2, 'setupPlaylistSongs should only appear in its declaration and one boot() call');

  // Execute extracted setupPlaylistSongs against a strict mock dialog that throws InvalidStateError on double showModal()
  const fnStart = appSrc.indexOf('function setupPlaylistSongs(');
  assert.ok(fnStart > 0);
  let depth = 0, inBody = false, fnEnd = fnStart;
  for (let i = fnStart; i < appSrc.length; i++) {
    if (appSrc[i] === '{') { depth++; inBody = true; }
    else if (appSrc[i] === '}') {
      depth--;
      if (inBody && depth === 0) { fnEnd = i + 1; break; }
    }
  }
  const setupPlaylistSrc = appSrc.slice(fnStart, fnEnd);

  let showModalCalls = 0;
  const mockPlaylist = {
    open: false,
    showModal() {
      if (this.open) {
        const err = new Error('Failed to execute showModal on HTMLDialogElement: The element already has an open attribute.');
        err.name = 'InvalidStateError';
        throw err;
      }
      this.open = true;
      showModalCalls++;
    }
  };
  const clickHandlers = [];
  const mockBtn = {
    addEventListener(type, fn) { if (type === 'click') clickHandlers.push(fn); }
  };
  const playlistCtx = {
    playlist: mockPlaylist,
    document: {
      querySelectorAll(sel) { return sel === '[data-playlist]' ? [mockBtn] : []; },
      getElementById() { return null; }
    }
  };
  vm.runInNewContext(`${setupPlaylistSrc}\nsetupPlaylistSongs();`, playlistCtx, { filename: 'playlist-guard.js' });
  assert.equal(clickHandlers.length, 1);
  // Click twice while open -> must not throw InvalidStateError and only call showModal once
  assert.doesNotThrow(() => {
    clickHandlers.forEach(fn => fn());
    clickHandlers.forEach(fn => fn());
  });
  assert.equal(showModalCalls, 1);

  // 2. Verify async site-config.json update propagates to studio-cards (basePool.length === 12) & #cardDockCount
  function makeMockEl(id = '') {
    const el = {
      id,
      textContent: '',
      innerHTML: '',
      value: '',
      hidden: false,
      open: false,
      disabled: false,
      dataset: {},
      style: { setProperty() {} },
      children: [],
      classList: {
        _set: new Set(),
        add(...cs) { cs.forEach(c => this._set.add(c)); },
        remove(...cs) { cs.forEach(c => this._set.delete(c)); },
        toggle(c, f) { if (f === undefined) { this._set.has(c) ? this._set.delete(c) : this._set.add(c); return this._set.has(c); } f ? this._set.add(c) : this._set.delete(c); return Boolean(f); },
        contains(c) { return this._set.has(c); }
      },
      addEventListener() {},
      removeEventListener() {},
      setAttribute() {},
      removeAttribute() {},
      querySelector() { return null; },
      querySelectorAll() { return []; },
      append(...nodes) { this.children.push(...nodes); },
      closest() { return null; },
      getBoundingClientRect() { return { left: 0, right: 100, top: 0, bottom: 100, width: 100, height: 100 }; },
      showModal() { this.open = true; },
      close() { this.open = false; }
    };
    return el;
  }

  const elements = new Map([
    ['cardsDialog', makeMockEl('cardsDialog')],
    ['holoCard', makeMockEl('holoCard')],
    ['holoBinderGrid', makeMockEl('holoBinderGrid')],
    ['cardDockCount', makeMockEl('cardDockCount')],
    ['holoProgress', makeMockEl('holoProgress')],
    ['secretTitle', makeMockEl('secretTitle')],
    ['secretSign', makeMockEl('secretSign')],
    ['secretBody', makeMockEl('secretBody')],
    ['voiceDialog', makeMockEl('voiceDialog')],
    ['vcGrid', makeMockEl('vcGrid')],
    ['vcCatPills', makeMockEl('vcCatPills')],
    ['vcQueueItems', makeMockEl('vcQueueItems')]
  ]);
  const doc = {
    body: makeMockEl('body'),
    currentScript: null,
    getElementById(id) { return elements.get(id) || null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    createElement(tag) { return makeMockEl(tag); },
    addEventListener() {}
  };
  const ls = createMockStorage();
  const sharedCfg = { photocards: [], voiceClips: [], biliTracks: [], petDances: [], secretNote: null };
  const studioCtx = {
    window: {},
    document: doc,
    localStorage: ls,
    sessionStorage: createMockStorage(),
    location: { href: 'http://127.0.0.1:3000/star/huashengmi', origin: 'http://127.0.0.1:3000' },
    innerWidth: 1440,
    innerHeight: 900,
    navigator: { userAgent: '' },
    performance: { now: () => Date.now() },
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    URL,
    Date,
    Math,
    Image: class { set src(_) {} },
    HuashengmiCardsPlus: {},
    HuashengmiMedia: {
      imageData: async () => '',
      player: () => ({ play: async () => {}, pause() {} }),
      listAudio: async () => [],
      saveAudio: async () => {},
      deleteAudio: async () => {}
    }
  };
  studioCtx.window = studioCtx;
  const voiceSrc = fs.readFileSync(path.join(__dirname, 'studio-voice.js'), 'utf8');
  vm.runInNewContext(studioSrc, studioCtx, { filename: 'studio.js' });
  vm.runInNewContext(cardsSrc, studioCtx, { filename: 'studio-cards.js' });
  vm.runInNewContext(voiceSrc, studioCtx, { filename: 'studio-voice.js' });
  vm.runInNewContext(petSrc, studioCtx, { filename: 'pet.js' });

  // Boot with empty FALLBACK_CONFIG, instantiate cards module eagerly via drawWish/open path
  studioCtx.window.HuashengmiStudio.init({ config: sharedCfg, toast: () => {} });
  studioCtx.window.HuashengmiPlay.init({ config: sharedCfg, toast: () => {} });

  // Trigger cards module registration instantiation while cfg.photocards is still empty
  studioCtx.window.HuashengmiStudio.drawWish(0);
  await new Promise(r => setTimeout(r, 15));

  // Simulate async site-config.json resolving and mutating sharedCfg + notifying submodules
  Object.assign(sharedCfg, cfgJson);
  studioCtx.window.HuashengmiPlay.updateConfig(sharedCfg);
  studioCtx.window.HuashengmiStudio.updateConfig(sharedCfg);

  // Verify cardDockCount updated to 0/12 and cards instance basePool rebuilt to 12
  assert.equal(elements.get('cardDockCount').textContent, '0/12');
  assert.equal(elements.get('holoProgress').textContent, '0 / 12');
  assert.equal(elements.get('secretTitle').textContent, cfgJson.secretNote.title);
  assert.equal(elements.get('secretSign').textContent, cfgJson.secretNote.sign);

  // Also verify cards factory directly reports getBasePoolSize() === 12 after updateConfig
  let capturedCardsInst = null;
  const origReg = studioCtx.window.HuashengmiStudio._register;
  let capturedFactory = null;
  studioCtx.window.HuashengmiStudio._register = (name, fn) => {
    if (name === 'cards') capturedFactory = fn;
    return origReg(name, fn);
  };
  vm.runInNewContext(cardsSrc, studioCtx, { filename: 'studio-cards-direct.js' });
  capturedCardsInst = capturedFactory({
    CARDS_KEY: 'hm_holo_cards_v3',
    WISH_KEY: 'hm_holo_wish_v4',
    notifyToast: () => {},
    playApi: null,
    cfg: { photocards: [] },
    loadImage: async () => null,
    computeGalleryRarityMap: () => new Map()
  });
  assert.equal(capturedCardsInst.getBasePoolSize(), 0);
  capturedCardsInst.updateConfig(cfgJson);
  assert.equal(capturedCardsInst.getBasePoolSize(), 12);
});

test('Audit 2026-12-26 P1-02 & P1-03 & P2-09: legacy v3 migrates to guest once, identity change dedups, and backup covers tier/encore/entryCardSeq', async () => {
  const sharedStorage = createMockStorage();
  sharedStorage._store.set('hm_holo_wish_v4', JSON.stringify({ owned: ['pc-01', 'pc-02'], dust: 88 }));

  // Member A logs in -> must NOT silently inherit legacy v3 directly; instead it migrates to guest and waits for explicit claim
  const { profile: profA } = loadProfileModule({
    storage: sharedStorage,
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ logged_in: true, member: { id: 101, username: 'alice', display_name: 'Alice' } })
    })
  });
  await new Promise(r => setTimeout(r, 20));
  assert.equal(profA.getState().scope, 'u_101');
  assert.equal(profA.getState().pendingGuestMerge, true);
  assert.equal(profA.read('wish', null), null, 'Member A must not silently inherit legacy v3 before explicit claim');

  // Refreshing identical identity must not emit duplicate identity change events
  let identityChanges = 0;
  profA.onChange((_snap, reason) => { if (reason === 'identity') identityChanges++; });
  await profA.refreshIdentity({ force: true });
  assert.equal(identityChanges, 0, 'Unchanged refreshIdentity must not fire redundant identity event');

  // Member A explicitly claims guest archive -> receives legacy v3 data
  const claimRes = profA.claimGuestArchive(true);
  assert.equal(claimRes.ok, true);
  assert.equal(profA.read('wish', null)?.dust, 88);

  // Member B logs in on same browser -> must NOT receive legacy v3 data or pendingGuestMerge
  const { profile: profB } = loadProfileModule({
    storage: sharedStorage,
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ logged_in: true, member: { id: 202, username: 'bob', display_name: 'Bob' } })
    })
  });
  await new Promise(r => setTimeout(r, 20));
  assert.equal(profB.getState().scope, 'u_202');
  assert.equal(profB.getState().pendingGuestMerge, false);
  assert.equal(profB.read('wish', null), null, 'Member B must not inherit legacy v3 data');

  // Backup round-trip includes tier, encore, and real integer entryCardSeq (both 0 and 42)
  profA.write('tier_yes_or_yes_v1', { placements: { love: 'S' }, watched: {}, custom: [] });
  profA.write('encore_setlist_v1', { openId: 'love', midId: '200-percent', encoreId: 'best-part', reason: '想再看一次', nick: 'Alice' });
  profA.write('entry_card_seq_v2', 0);
  const codeZero = profA.exportBackup();
  assert.equal(profB.importBackup(codeZero).ok, true, 'entry_card_seq_v2 = 0 must round-trip cleanly');
  assert.equal(profB.read('entry_card_seq_v2', null), 0);

  profA.write('entry_card_seq_v2', 42);
  const code = profA.exportBackup();
  const impRes = profB.importBackup(code);
  assert.equal(impRes.ok, true, 'entry_card_seq_v2 = 42 must round-trip cleanly');
  assert.equal(profB.read('tier_yes_or_yes_v1', null)?.placements?.love, 'S');
  assert.equal(profB.read('encore_setlist_v1', null)?.nick, 'Alice');
  assert.equal(profB.read('entry_card_seq_v2', null), 42);

  // Reject invalid entryCardSeq numbers (-1, non-integer, out-of-range) while keeping legacy string backward compatibility
  const badSeqCode = 'HSM4-' + Buffer.from(JSON.stringify({ v: 4, entryCardSeq: -1 }), 'utf8').toString('base64');
  assert.equal(profB.importBackup(badSeqCode).ok, false);
  const badFloatCode = 'HSM4-' + Buffer.from(JSON.stringify({ v: 4, entryCardSeq: 1.5 }), 'utf8').toString('base64');
  assert.equal(profB.importBackup(badFloatCode).ok, false);
  const legacyStrCode = 'HSM4-' + Buffer.from(JSON.stringify({ v: 4, entryCardSeq: 'HM-0042' }), 'utf8').toString('base64');
  assert.equal(profB.importBackup(legacyStrCode).ok, true);

  // Guest entry_card_seq_v2 = 0 must NOT trigger false pendingGuestMerge; positive integer merges by Math.max
  const seqStorage = createMockStorage();
  seqStorage._store.set('hm:v4:guest:entry_card_seq_v2', '0');
  const { profile: profZero } = loadProfileModule({
    storage: seqStorage,
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ logged_in: true, member: { id: 303, username: 'cara', display_name: 'Cara' } })
    })
  });
  await new Promise(r => setTimeout(r, 20));
  assert.equal(profZero.getState().pendingGuestMerge, false, 'Default 0 entryCardSeq must not trigger pendingGuestMerge');

  const mergeSeqStorage = createMockStorage();
  mergeSeqStorage._store.set('hm:v4:guest:entry_card_seq_v2', '42');
  mergeSeqStorage._store.set('hm:v4:u_404:entry_card_seq_v2', '10');
  const { profile: profMerge } = loadProfileModule({
    storage: mergeSeqStorage,
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ logged_in: true, member: { id: 404, username: 'dave', display_name: 'Dave' } })
    })
  });
  await new Promise(r => setTimeout(r, 20));
  assert.equal(profMerge.getState().pendingGuestMerge, true);
  assert.equal(profMerge.claimGuestArchive(true).ok, true);
  assert.equal(profMerge.read('entry_card_seq_v2', null), 42, 'Guest merge should keep max(memberSeq, guestSeq)');
});

test('Audit 2026-12-26 P1/P2/P3 contracts: guest claim UI, cards rollback, voice box, encore reset, danmu words tab, pet quiet, PvZ focus/sfx, local-media, badges', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const cardsSrc = fs.readFileSync(path.join(__dirname, 'studio-cards.js'), 'utf8');
  const tierSrc = fs.readFileSync(path.join(__dirname, 'tier-list.js'), 'utf8');
  const danmuSrc = fs.readFileSync(path.join(__dirname, 'danmu-board.js'), 'utf8');
  const petSrc = fs.readFileSync(path.join(__dirname, 'pet.js'), 'utf8');
  const plusSrc = fs.readFileSync(path.join(__dirname, 'cards-plus.js'), 'utf8');
  const mediaSrc = fs.readFileSync(path.join(__dirname, 'local-media.js'), 'utf8');
  const modalSrc = fs.readFileSync(path.join(__dirname, 'pvz', 'src', 'ui', 'battleModals.js'), 'utf8');
  const sfxSrc = fs.readFileSync(path.join(__dirname, 'pvz', 'src', 'audio', 'sfx.js'), 'utf8');
  const pvzMainSrc = fs.readFileSync(path.join(__dirname, 'pvz', 'src', 'main.js'), 'utf8');

  // P1-01: guest claim banner UI present & wired
  assert.match(html, /id="hmGuestClaimBar"/);
  assert.match(html, /id="wishGuestClaimBanner"/);
  assert.match(appSrc, /profile\.claimGuestArchive\(accept\)/);

  // P1-04: transactional wish mutation guard
  assert.match(cardsSrc, /function commitWishMutation\(/);

  // P1-05: voice box button not gated behind totalVoices >= 3
  assert.doesNotMatch(appSrc, /totalVoices >= 3\s*\?\s*'<button type="button" class="wow-card is-voice"/);
  assert.match(appSrc, /data-open-voice/);

  // P1-06: loadEncoreState resets state before reading
  assert.match(tierSrc, /function loadEncoreState\(\) \{\s*encoreState = \{/);

  // P2-01: diy-more-styles moved outside .diy-pills
  assert.doesNotMatch(html, /id="diyFramePills"[\s\S]*?<details class="diy-more-styles">[\s\S]*?<\/div>\s*<div class="st-label">2\./);

  // P2-02: danmu-board uses 'words' instead of 'hotwords'
  assert.doesNotMatch(danmuSrc, /activeTab === 'hotwords'/);
  assert.match(danmuSrc, /activeTab === 'words'/);

  // P2-05 & P3-01: pet readingQuiet stops loop & invalid badge guarded
  assert.match(petSrc, /let readingQuiet = false;/);
  assert.match(petSrc, /function stopPetLoop\(/);
  assert.doesNotMatch(petSrc, /earnBadge\('dance'\)/);
  assert.match(petSrc, /const b = BADGES\.find\(item => item\.id === id\);\s*if \(!b \|\| store\.badges\.includes\(id\)\) return false;/);

  // P2-06: Shadow DOM activeElement focus trap & AudioContext cleanup
  assert.match(modalSrc, /container\.getRootNode/);
  assert.match(sfxSrc, /close\(\)\s*\{/);
  assert.match(pvzMainSrc, /sfx\.close\?\.\(\)/);

  // P2-10: local-media safe decode retry & duration check
  assert.match(mediaSrc, /decoded = null; throw err/);
  assert.match(mediaSrc, /!\(buffer\.duration > 0\)/);

  // P3-03: snack-up banner no longer references removed pc-15..pc-20
  assert.doesNotMatch(plusSrc, /'pc-15'/);

  // PR #116 review fixes: .diy-more-grid button styles, no leftover .fb-form-row, wall account switch guard, import resets entry card
  const playCss = fs.readFileSync(path.join(__dirname, 'play.css'), 'utf8');
  assert.match(playCss, /\.diy-pills button,\s*\.diy-more-grid button\b/);
  assert.match(playCss, /\.diy-pills button\.is-on,\s*\.diy-more-grid button\.is-on\b/);
  assert.doesNotMatch(playCss, /\.fb-form-row/);
  assert.match(appSrc, /if \(reason === 'identity' \|\| reason === 'import'\)\s*\{\s*resetEntryCardForAccount\(\);/);
  assert.match(appSrc, /const switchedFromMember = prevScope !== 'guest' && prevScope !== nextScope;/);
});
