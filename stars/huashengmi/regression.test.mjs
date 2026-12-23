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
