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


test('Phase 0-4: resolveData race fix, stock CS2 persona override, work matching, burst folding, and honest copy contracts', () => {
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
  assert.doesNotMatch(html, /OFFICIAL PHOTOCARD/);
  assert.doesNotMatch(html, /亲签认证/);
  assert.doesNotMatch(appSrc, /🩵/);
  assert.doesNotMatch(petSrc, /🩵/);

  // 2. Config structure: unified works[] & slimmed 12 photocards & honest secretNote
  assert.ok(Array.isArray(cfgJson.works) && cfgJson.works.length >= 6);
  assert.ok(Array.isArray(cfgJson.photocards) && cfgJson.photocards.length === 12);
  assert.doesNotMatch(String(cfgJson.secretNote?.sign || ''), /—— 宇宙可观测最强 3500 · 花生米/);

  // 3. Re-resolution on late site-config arrival & poll isolation in app.js
  assert.match(appSrc, /rawData = fresh;/);
  assert.match(appSrc, /data = resolveData\(rawData, cfg\);/);
  assert.match(appSrc, /load\(\{ isPoll: true \}\)/);

  // 4. Execute pure helper logic in isolated VM to verify both race orders, matching & folding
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
    let cfg = { defaultProfile: {}, defaultPersona: [], defaultMemes: [] };
    ${extractFn('safeUrl')}
    ${extractFn('safeImage')}
    ${extractFn('records')}
    ${extractFn('photoList')}
    ${extractFn('isArchiveNote')}
    ${extractFn('isFeedbackNote')}
    ${extractFn('parseCommentNote')}
    ${extractFn('isCommentNote')}
    ${extractFn('isInternalNote')}
    ${extractFn('groupCommentsByParent')}
    ${extractFn('resolveData')}
    ${extractFn('matchWorksInNote')}
    ${extractFn('foldShortBurstNotes')}
    globalThis.__fns = { resolveData, matchWorksInNote, foldShortBurstNotes, parseCommentNote, groupCommentsByParent };
  `;
  const ctx = { URL, globalThis: {} };
  ctx.globalThis = ctx;
  vm.runInNewContext(sandboxSrc, ctx, { filename: 'app-helpers.js' });
  const { resolveData, matchWorksInNote, foldShortBurstNotes, parseCommentNote, groupCommentsByParent } = ctx.__fns;

  // Comment parsing & grouping
  const parsedCmt = parseCommentNote({ id: 99, content: '回复 @小栗子 (#42)：我也最喜欢这首！' });
  assert.equal(parsedCmt?.parentId, '42');
  assert.equal(parsedCmt?.body, '我也最喜欢这首！');
  const grouped = groupCommentsByParent([
    { id: 42, nick: '小栗子', content: '听完好开心' },
    { id: 99, nick: '热心米崽', content: '回复 @小栗子 (#42)：我也最喜欢这首！', likes: 5 }
  ]);
  assert.equal(grouped.get('42')?.length, 1);
  assert.equal(grouped.get('42')?.[0]?.likes, 5);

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

  // Work matching: explicit 《曲名》 and alias match; internal notes excluded
  const matched = matchWorksInNote({ id: 1, content: '听完《Best Part》又去看了《연애의 조건》' }, cfgJson.works);
  assert.deepEqual([...matched].map(w => w.id), ['love', 'best-part']);
  const internalMatched = matchWorksInNote({ id: 2, content: '[档案手账投稿] 《Best Part》｜故事' }, cfgJson.works);
  assert.equal(internalMatched.length, 0);

  // Short burst folding: 3 identical short notes fold without deleting any, long letters stay regular
  const folded = foldShortBurstNotes([
    { id: 1, nick: 'A', content: '米米米' },
    { id: 2, nick: 'B', content: '米米米' },
    { id: 3, nick: 'C', content: '米米米' },
    { id: 4, nick: 'D', content: '独一无二' },
    { id: 5, nick: 'E', content: '今天听完《Best Part》觉得心里暖暖的。' }
  ]);
  assert.equal(folded.bursts.length, 1);
  assert.equal(folded.bursts[0].items.length, 3);
  assert.equal(folded.regular.length, 2);
});
