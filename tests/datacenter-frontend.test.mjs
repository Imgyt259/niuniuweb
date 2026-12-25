import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const APP_PATH = 'public/assets/app.js';

function createAppHarness({
  nowStart = 1_770_000_000_000,
  fetchImpl = null,
  memberRefreshImpl = null,
  promptValue = 'pass1234',
  clipboard = { writeText: () => Promise.resolve() },
  execCommandImpl = null,
} = {}) {
  let now = nowStart;
  let nextTimerId = 1;
  const intervals = new Map();
  const timeouts = new Map();
  const clearedIntervals = [];
  const docListeners = new Map();
  const winListeners = new Map();
  const elements = new Map();
  const alerts = [];
  const createdElements = [];
  const bodyChildren = [];
  const execCommands = [];

  function makeEl(id, tag = 'div') {
    const attrs = {};
    let _innerHTML = '';
    let innerHtmlWrites = 0;
    const el = {
      id,
      tagName: String(tag).toUpperCase(),
      hidden: false,
      textContent: '',
      value: '',
      max: '',
      className: '',
      dataset: {},
      style: {},
      parentNode: null,
      scrollTop: 0,
      selectionStart: 0,
      selectionEnd: 0,
      get innerHTML() { return _innerHTML; },
      set innerHTML(v) {
        innerHtmlWrites++;
        _innerHTML = String(v);
      },
      get _innerHtmlWrites() { return innerHtmlWrites; },
      classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
      setAttribute(k, v) { attrs[k] = String(v); },
      removeAttribute(k) { delete attrs[k]; },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
      querySelector(sel) {
        if (sel && sel.startsWith('#')) return elements.get(sel.slice(1)) || null;
        if (sel === '.um' && elements.has('__um')) return elements.get('__um');
        if (sel === '.um-body' && elements.has('__umBody')) return elements.get('__umBody');
        return null;
      },
      querySelectorAll() { return []; },
      focus() { document.activeElement = el; },
      select() {},
      setSelectionRange(a, b) { el.selectionStart = a; el.selectionEnd = b; },
      getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; },
    };
    return el;
  }

  for (const id of [
    'view', 'content', 'progress', 'clock', 'paletteRoot', 'modalRoot',
    'adminViewBanner', 'siteNoticeBar', 'railHost', 'meBindCountdown',
    'meBindPollStatus', 'customFrom', 'customTo', 'rangePop', 'rangeErr',
    'roomSearchBody', 'roomSearchQ',
  ]) {
    elements.set(id, makeEl(id));
  }

  const document = {
    readyState: 'complete',
    hidden: false,
    visibilityState: 'visible',
    title: '',
    activeElement: null,
    body: {
      appendChild(child) {
        child.parentNode = document.body;
        bodyChildren.push(child);
        return child;
      },
      removeChild(child) {
        const idx = bodyChildren.indexOf(child);
        if (idx >= 0) bodyChildren.splice(idx, 1);
        child.parentNode = null;
        return child;
      },
      contains(child) { return bodyChildren.includes(child); },
    },
    documentElement: { classList: { toggle() {} } },
    getElementById(id) { return elements.get(id) || null; },
    querySelector(sel) {
      if (sel && sel.startsWith('#')) return elements.get(sel.slice(1)) || null;
      return null;
    },
    querySelectorAll() { return []; },
    createElement(tag) {
      const el = makeEl('', tag);
      createdElements.push(el);
      return el;
    },
    execCommand(cmd) {
      execCommands.push(cmd);
      return execCommandImpl ? execCommandImpl(cmd) : true;
    },
    addEventListener(ev, fn) {
      if (!docListeners.has(ev)) docListeners.set(ev, []);
      docListeners.get(ev).push(fn);
    },
    contains() { return false; },
  };

  const windowObj = {
    innerWidth: 1440,
    innerHeight: 900,
    location: { hash: '#/me', pathname: '/data', search: '' },
    scrollTo() {},
    prompt() { return promptValue; },
    alert(msg) { alerts.push(String(msg)); },
    matchMedia() { return { matches: false }; },
    addEventListener(ev, fn) {
      if (!winListeners.has(ev)) winListeners.set(ev, []);
      winListeners.get(ev).push(fn);
    },
    NNMemberUI: {
      init() {},
      refresh: memberRefreshImpl === undefined ? (() => Promise.resolve()) : memberRefreshImpl,
    },
  };

  const defaultFetch = () => Promise.resolve({
    ok: true,
    status: 200,
    headers: { get() { return null; } },
    json: () => Promise.resolve({}),
  });

  const sandbox = {
    window: windowObj,
    document,
    location: windowObj.location,
    navigator: { platform: 'Win32', userAgent: 'Mozilla/5.0', clipboard },
    localStorage: { getItem: () => null, setItem() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    AbortController: class { constructor() { this.signal = {}; } abort() {} },
    URLSearchParams,
    encodeURIComponent,
    decodeURIComponent,
    isFinite,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Math,
    JSON,
    Promise,
    Error,
    RegExp,
    console,
    innerWidth: 1440,
    innerHeight: 900,
    getComputedStyle: () => ({ gridTemplateColumns: '1fr' }),
    fetch: (url, opts) => (fetchImpl ? fetchImpl(url, opts) : defaultFetch(url, opts)),
    setInterval(fn, ms) {
      const id = nextTimerId++;
      intervals.set(id, { id, fn, ms });
      return id;
    },
    clearInterval(id) {
      clearedIntervals.push(id);
      intervals.delete(id);
    },
    setTimeout(fn, ms) {
      const id = nextTimerId++;
      timeouts.set(id, { id, fn, ms });
      return id;
    },
    clearTimeout(id) {
      timeouts.delete(id);
    },
    __now: () => now,
  };
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;

  const src = readFileSync(APP_PATH, 'utf8');
  const tailRe = /\r?\n\s*if \(document\.readyState === 'loading'\) document\.addEventListener\('DOMContentLoaded', init\);\r?\n\s*else init\(\);\r?\n\}\)\(\);\s*$/;
  assert.match(src, tailRe, 'app.js bootstrap tail should match expected pattern');

  const instrumented = src.replace(
    tailRe,
    '\n  globalThis.__api = { state, fmtShYMD, shiftYmd, putDataCache, getDataCache: function () { return dataCache; }, clearDataCache, memberAuthSig, handleMemberAuthChange, onRouteChange, refreshCurrentView, executePaletteItem, overviewMainHTML, renderConsumersContent, renderConsumerDetailContent, loadConsumerDetail, renderMeContent, renderDigestContent, loadDigest, openPopover, userDnaCardHTML, openUserModal, renderModal, loadUserModal, loadMoreModal, setModalScope, openChatModal, runChatModalSearch, openReplayModal, renderReplayModal, setRange, applyCustom, onClick, loadUniverseGifters, applyArenaTop2Preset, startMeBind, verifyMeBind, unbindMeHuya, saveMePrivacy, stopMeBindTimers, resetMeBind, resetRoomSearch, maybeVerifyMeBindOnFocus, ME_BIND_POLL_MS, ME_BIND_FOCUS_COOLDOWN_MS, init };\n})();\n'
  );

  const ctx = vm.createContext(sandbox);
  vm.runInContext('Date.now = __now;\n' + instrumented, ctx, { filename: APP_PATH });

  return {
    api: ctx.__api,
    elements,
    makeEl,
    document,
    window: windowObj,
    intervals,
    timeouts,
    clearedIntervals,
    alerts,
    docListeners,
    winListeners,
    createdElements,
    bodyChildren,
    execCommands,
    advanceNow(ms) { now += ms; },
    setNow(val) { now = val; },
    fireDoc(ev) {
      for (const fn of (docListeners.get(ev) || [])) fn({ type: ev });
    },
    fireWin(ev) {
      for (const fn of (winListeners.get(ev) || [])) fn({ type: ev });
    },
  };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

function makeClickEvent(dataset) {
  const actEl = { dataset };
  return {
    target: {
      closest(sel) {
        if (sel === '[data-action]') return actEl;
        return null;
      },
    },
    preventDefault() {},
  };
}

test('public/assets/app.js passes node --check syntax validation', () => {
  execFileSync(process.execPath, ['--check', APP_PATH], { stdio: 'pipe' });
});

test('#B1-6: #/me ROI tab displays rt.ticket_count (with rt.count fallback) instead of always 0', () => {
  const h = createAppHarness();
  const { state, renderMeContent } = h.api;
  state.route = { name: 'me' };
  state.memberAuth = {
    logged_in: true,
    member: { id: 7, username: 'tester', huya_uid: '90001', huya_nick: '欧皇小牛', leaderboard_visibility: 'anonymous', profile_public: 0 },
    is_super_admin: false,
    is_admin: false,
    revenue_policy: 'admin_only',
  };
  state.me.tab = 'roi';
  state.me._tabChosen = true;
  state.me.data = {
    user_detail: { stats: { chat_count: 3, gift_count: 17 }, chats: [], gifts: [] },
    consumer_detail: {
      summary: { spend: 220, ticket_spend: 220, output: 240, prize_output: 240, pnl: 20, roi_pct: 109.1, room_count: 1 },
      rooms: [],
      ticket_roi: [
        { activity: 'egg', name: '灵蛋盲盒', ticket_count: 17, spend: 170, output: 200, roi_pct: 117.6 },
        { activity: 'legacy', name: '旧字段回退', count: 5, spend: 50, output: 40, roi_pct: 80.0 },
      ],
    },
  };

  renderMeContent();
  const html = h.elements.get('content').innerHTML;
  assert.match(html, /<td>灵蛋盲盒<\/td><td class="ta-r mono">17<\/td>/);
  assert.match(html, /<td>旧字段回退<\/td><td class="ta-r mono">5<\/td>/);
});

test('#B1-3: #/gifters note bar shows ¥50 ROI tier hint when revenue_hidden or sorting by ROI', () => {
  const h = createAppHarness();
  const { state, renderConsumersContent } = h.api;
  state.route = { name: 'gifters' };
  const baseData = {
    summary: { spender_count: 10, overall_roi_pct: 88.5 },
    pagination: { page: 1, total_pages: 1, total: 10, page_size: 50 },
    items: [],
    catalog_activities: [{ name: '灵蛋' }],
  };

  state.consumers.sort = 'count';
  state.consumers.data = { ...baseData, revenue_hidden: true };
  renderConsumersContent();
  assert.match(h.elements.get('content').innerHTML, /回报率排行优先展示盲盒门票 ≥ ¥50/);

  for (const sort of ['roi_desc', 'roi_asc']) {
    state.consumers.sort = sort;
    state.consumers.data = { ...baseData, revenue_hidden: false };
    renderConsumersContent();
    assert.match(h.elements.get('content').innerHTML, /回报率排行优先展示盲盒门票 ≥ ¥50/);
  }

  state.consumers.sort = 'spend';
  state.consumers.data = { ...baseData, revenue_hidden: false };
  renderConsumersContent();
  assert.doesNotMatch(h.elements.get('content').innerHTML, /回报率排行优先展示盲盒门票 ≥ ¥50/);
});

test('#B2-4a: handleMemberAuthChange and onRouteChange cleanly reset state.roomSearch and bump seq', async () => {
  const h = createAppHarness();
  const { state, init, handleMemberAuthChange, onRouteChange } = h.api;
  init();

  state.memberAuth = {
    logged_in: true,
    member: { id: 1, username: 'alice', huya_uid: '1001', leaderboard_visibility: 'public', profile_public: 1 },
    is_super_admin: false,
    is_admin: false,
    revenue_policy: 'admin_only',
  };

  Object.assign(state.roomSearch, {
    roomId: '10188',
    q: '私密弹幕',
    rangeOverride: 'all',
    items: [{ id: 1, content: '私密弹幕' }],
    users: [{ uid: '1001', nick: 'alice' }],
    loading: true,
    loadingMore: true,
    error: 'stale error',
    hasMore: true,
    nextBeforeId: 12345,
    engine: 'pg_trgm',
    optInOnly: true,
    hasHistoryMatches: true,
    historyCount: 9,
    seq: 4,
  });

  handleMemberAuthChange({ logged_in: false, member: null, is_super_admin: false, is_admin: false, revenue_policy: 'admin_only' });
  assert.equal(state.roomSearch.seq, 5);
  assert.equal(state.roomSearch.roomId, '');
  assert.equal(state.roomSearch.q, '');
  assert.equal(state.roomSearch.rangeOverride, '');
  assert.deepEqual([...state.roomSearch.items], []);
  assert.deepEqual([...state.roomSearch.users], []);
  assert.equal(state.roomSearch.loading, false);
  assert.equal(state.roomSearch.loadingMore, false);
  assert.equal(state.roomSearch.error, '');
  assert.equal(state.roomSearch.hasMore, false);
  assert.equal(state.roomSearch.nextBeforeId, null);
  assert.equal(state.roomSearch.hasHistoryMatches, false);
  assert.equal(state.roomSearch.historyCount, 0);

  Object.assign(state.roomSearch, {
    roomId: '10188',
    q: 'old query',
    items: [{ id: 2 }],
    users: [{ uid: '2002' }],
    loading: true,
    error: 'old err',
    hasMore: true,
    nextBeforeId: 77,
    seq: 10,
  });
  h.window.location.hash = '#/room/116864';
  state.route = { name: 'room', id: '10188' };
  onRouteChange();
  assert.equal(state.roomSearch.seq, 11);
  assert.equal(state.roomSearch.q, '');
  assert.deepEqual([...state.roomSearch.items], []);
  assert.deepEqual([...state.roomSearch.users], []);
  assert.equal(state.roomSearch.loading, false);
  assert.equal(state.roomSearch.hasMore, false);
  assert.equal(state.roomSearch.nextBeforeId, null);
  await flush();
  await flush();
});

test('#B2-4b: saveMePrivacy does not pre-mutate memberAuth, invalidates caches, and falls back when refresh() fails/missing', async () => {
  let visibilityBeforeRefresh = null;
  let profileBeforeRefresh = null;
  let refreshCalled = false;
  let h;

  h = createAppHarness({
    fetchImpl(url) {
      if (url === '/api/member/privacy') {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true }) });
      }
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
    },
    memberRefreshImpl() {
      refreshCalled = true;
      visibilityBeforeRefresh = h.api.state.memberAuth.member.leaderboard_visibility;
      profileBeforeRefresh = h.api.state.memberAuth.member.profile_public;
      h.api.handleMemberAuthChange({
        logged_in: true,
        member: { id: 7, username: 'tester', huya_uid: '90001', leaderboard_visibility: 'public', profile_public: 1 },
        is_super_admin: false,
        is_admin: false,
        revenue_policy: 'admin_only',
      });
      return Promise.resolve();
    },
  });

  const { state, putDataCache, getDataCache, saveMePrivacy } = h.api;
  state.route = { name: 'me' };
  state.memberAuth = {
    logged_in: true,
    member: { id: 7, username: 'tester', huya_uid: '90001', leaderboard_visibility: 'anonymous', profile_public: 0 },
    is_super_admin: false,
    is_admin: false,
    revenue_policy: 'admin_only',
  };

  putDataCache('overview|today', { rooms: [{ room_id: '10188' }] }, Date.now());
  state.data = { rooms: [] };
  state.dataKey = 'overview|today';
  state.consumers.key = 'today|g=all';
  state.consumers.data = { items: [{ nick: '神秘水友 #1' }] };
  state.consumerDetail.key = '90001|today';
  state.consumerDetail.data = { uid: '90001' };
  state.digest.date = '2026-12-25';
  state.digest.data = { headline: 'cached' };
  state.gifters.key = 'today';
  state.gifters.data = { items: [] };
  state.roomSearch.q = 'mine';
  state.roomSearch.items = [{ id: 1 }];
  state.roomSearch.seq = 3;

  saveMePrivacy('public', true);
  await flush();
  await flush();

  assert.equal(refreshCalled, true);
  assert.equal(visibilityBeforeRefresh, 'anonymous', 'memberAuth.member must not be mutated before refresh()');
  assert.equal(profileBeforeRefresh, 0, 'memberAuth.member.profile_public must not be mutated before refresh()');

  assert.deepEqual(Object.keys(getDataCache()), []);
  assert.equal(state.data, null);
  assert.equal(state.dataKey, '');
  assert.equal(state.consumers.key, '');
  assert.equal(state.consumers.data, null);
  assert.equal(state.consumerDetail.key, '');
  assert.equal(state.consumerDetail.data, null);
  assert.equal(state.digest.date, '');
  assert.equal(state.digest.data, null);
  assert.equal(state.gifters.key, '');
  assert.equal(state.gifters.data, null);
  assert.equal(state.roomSearch.q, '');
  assert.deepEqual([...state.roomSearch.items], []);
  assert.ok(state.roomSearch.seq > 3);

  assert.equal(state.memberAuth.member.leaderboard_visibility, 'public');
  assert.equal(state.memberAuth.member.profile_public, 1);
  assert.equal(state.me.privacy.saving, false);
  assert.equal(state.me.privacy.msgTone, 'ok');
  assert.match(state.me.privacy.msg, /已实时生效/);

  // Fallback path: NNMemberUI.refresh rejects -> cloned member still applied cleanly
  const hFallback = createAppHarness({
    fetchImpl(url) {
      if (url === '/api/member/privacy') {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true }) });
      }
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
    },
    memberRefreshImpl() {
      return Promise.reject(new Error('network blip'));
    },
  });
  hFallback.api.state.route = { name: 'me' };
  hFallback.api.state.memberAuth = {
    logged_in: true,
    member: { id: 8, username: 'fallbackUser', huya_uid: '90002', leaderboard_visibility: 'anonymous', profile_public: 0 },
    is_super_admin: false,
    is_admin: false,
    revenue_policy: 'admin_only',
  };
  const origMemberRef = hFallback.api.state.memberAuth.member;
  hFallback.api.saveMePrivacy('masked', true);
  await flush();
  await flush();
  assert.equal(origMemberRef.leaderboard_visibility, 'anonymous', 'original member reference must not be mutated in place');
  assert.equal(hFallback.api.state.memberAuth.member.leaderboard_visibility, 'masked');
  assert.equal(hFallback.api.state.memberAuth.member.profile_public, 1);
  assert.equal(hFallback.api.state.me.privacy.msgTone, 'ok');
});

test('#B2-4c: Huya bind uses 5000ms hidden-guarded poll, 3000ms focus cooldown, handles 429, and cleans up on auth change & unbind', async () => {
  const verifyCalls = [];
  let nextVerifyResponse = { status: 200, body: { status: 'pending' } };

  const h = createAppHarness({
    fetchImpl(url) {
      if (url === '/api/member/huya/bind/start') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({
            code: '春风化雨',
            code_text: '牛牛暗号 春风化雨',
            expires_at: 1_770_000_300_000,
            rooms: [{ room_id: '10188', nick: '主播A', live_status: 'ON' }],
          }),
        });
      }
      if (url === '/api/member/huya/bind/verify') {
        verifyCalls.push(h.api.state.me.bind.lastVerifyAt);
        const r = nextVerifyResponse;
        return Promise.resolve({
          ok: r.status < 400,
          status: r.status,
          json: () => Promise.resolve(r.body),
        });
      }
      if (url === '/api/member/huya/unbind') {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ ok: true }),
        });
      }
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
    },
  });

  const { state, init, startMeBind, verifyMeBind, unbindMeHuya, handleMemberAuthChange, putDataCache, getDataCache, ME_BIND_POLL_MS, ME_BIND_FOCUS_COOLDOWN_MS } = h.api;
  assert.ok(ME_BIND_POLL_MS >= 5000, 'bind poll interval must be >= 5000ms');
  assert.ok(ME_BIND_FOCUS_COOLDOWN_MS >= 3000, 'focus/visibility cooldown must be >= 3000ms');

  init();
  state.route = { name: 'me' };
  state.memberAuth = {
    logged_in: true,
    member: { id: 10, username: 'userA', huya_uid: '', leaderboard_visibility: 'anonymous', profile_public: 0 },
    is_super_admin: false,
    is_admin: false,
    revenue_policy: 'admin_only',
  };

  startMeBind();
  await flush();
  await flush();

  assert.equal(state.me.bind.polling, true);
  assert.equal(state.me.bind.codeText, '牛牛暗号 春风化雨');
  const pollTimerEntry = h.intervals.get(state.me.bind.pollTimer);
  assert.ok(pollTimerEntry, 'pollTimer should be registered');
  assert.equal(pollTimerEntry.ms, 5000);

  // Hidden tab skips poll tick
  h.document.hidden = true;
  pollTimerEntry.fn();
  await flush();
  assert.equal(verifyCalls.length, 0, 'hidden document must skip poll tick');
  h.document.hidden = false;

  // visibilitychange + focus in rapid succession -> only 1 verify call due to 3000ms cooldown
  h.fireDoc('visibilitychange');
  await flush();
  await flush();
  assert.equal(verifyCalls.length, 1);

  h.advanceNow(500);
  h.fireWin('focus');
  await flush();
  assert.equal(verifyCalls.length, 1, 'focus within 3000ms cooldown must be throttled');

  h.advanceNow(2600);
  h.fireWin('focus');
  await flush();
  await flush();
  assert.equal(verifyCalls.length, 2, 'focus after >=3000ms cooldown should verify');

  // HTTP 429 on silent verify stops polling and displays a clear warning
  nextVerifyResponse = { status: 429, body: { error: '核验过于频繁，请稍后再试' } };
  verifyMeBind(true);
  await flush();
  await flush();
  assert.equal(state.me.bind.polling, false, '429 must stop bind polling');
  assert.equal(state.me.bind.pollTimer, null);
  assert.equal(state.me.bind.msgTone, 'warn');
  assert.match(state.me.bind.msg, /频繁|暂停/);

  // Switching accounts clears bind timers, bind code/msg, and privacy msg
  nextVerifyResponse = { status: 200, body: { status: 'pending' } };
  startMeBind();
  await flush();
  await flush();
  assert.equal(state.me.bind.polling, true);
  state.me.privacy.msg = '隐私设置已实时生效！';

  handleMemberAuthChange({
    logged_in: true,
    member: { id: 11, username: 'userB', huya_uid: '', leaderboard_visibility: 'anonymous', profile_public: 0 },
    is_super_admin: false,
    is_admin: false,
    revenue_policy: 'admin_only',
  });
  assert.equal(state.me.bind.polling, false);
  assert.equal(state.me.bind.pollTimer, null);
  assert.equal(state.me.bind.countdownTimer, null);
  assert.equal(state.me.bind.code, '');
  assert.equal(state.me.bind.codeText, '');
  assert.equal(state.me.bind.expiresAt, 0);
  assert.equal(state.me.bind.msg, '');
  assert.equal(state.me.bind.msgTone, '');
  assert.equal(state.me.privacy.msg, '');

  // unbindMeHuya clears stale green bind success banner and caches
  putDataCache('overview|today', { rooms: [] }, Date.now());
  state.me.bind.msg = '绑定成功！正在加载你的专属账本…';
  state.me.bind.msgTone = 'ok';
  unbindMeHuya();
  await flush();
  await flush();
  assert.equal(state.me.bind.msg, '');
  assert.equal(state.me.bind.msgTone, '');
  assert.deepEqual(Object.keys(getDataCache()), []);
});

test('#B3-F1: room-filter pills in userDnaCardHTML open scoped User Modal on #/gifter/:uid and #/me, and switch scope when modal is open', async () => {
  const fetched = [];
  const h = createAppHarness({
    fetchImpl(url) {
      fetched.push(url);
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get() { return null; } },
        json: () => Promise.resolve({
          uid: '8801',
          nick: '榜一大哥',
          stats: { amount: 520, gift_count: 4, chat_count: 12 },
          gifts: [],
          chats: [],
          rooms: [{ room_id: '10188', nick: '主播A' }, { room_id: '116864', nick: '主播B' }],
        }),
      });
    },
  });
  const { state, init, renderConsumerDetailContent, renderMeContent, onClick } = h.api;
  init();

  state.route = { name: 'gifter', uid: '8801' };
  state.range = '7d';
  state.consumerDetail.uid = '8801';
  state.consumerDetail.tab = 'timeline';
  state.consumerDetail.data = {
    uid: '8801',
    nick: '榜一大哥',
    avatar: 'https://example.com/a.png',
    summary: { spend: 520, ticket_spend: 0, output: 520, prize_output: 0, pnl: 0, room_count: 2 },
    room_breakdown: [
      { room_id: '10188', nick: '主播A', share_pct: 60, chats: 10, amount: 300 },
      { room_id: '116864', nick: '主播B', share_pct: 40, chats: 5, amount: 220 },
    ],
    daily: [],
    recent: [],
  };
  renderConsumerDetailContent();
  const cdHtml = h.elements.get('content').innerHTML;
  assert.match(cdHtml, /data-action="modal-scope" data-room="10188" data-uid="8801" data-nick="榜一大哥" data-avatar="https:\/\/example\.com\/a\.png" data-range="7d"/);

  fetched.length = 0;
  onClick(makeClickEvent({ action: 'modal-scope', room: '10188', uid: '8801', nick: '榜一大哥', avatar: 'https://example.com/a.png', range: '7d' }));
  await flush();
  await flush();
  assert.equal(state.modal.open, true);
  assert.equal(state.modal.uid, '8801');
  assert.equal(state.modal.scopeRoom, '10188');
  assert.equal(state.modal.range, '7d');
  assert.ok(fetched.some((u) => u.includes('api/user/8801?range=7d&room=10188')));

  fetched.length = 0;
  onClick(makeClickEvent({ action: 'modal-scope', room: '116864', uid: '8801' }));
  await flush();
  await flush();
  assert.equal(state.modal.open, true);
  assert.equal(state.modal.scopeRoom, '116864');
  assert.ok(fetched.some((u) => u.includes('api/user/8801?range=7d&room=116864')));

  state.modal.open = false;
  state.route = { name: 'me' };
  state.range = 'today';
  state.me.range = '30d';
  state.memberAuth = {
    logged_in: true,
    member: { id: 7, username: 'tester', huya_uid: '90001', huya_nick: '欧皇小牛', huya_avatar: 'https://example.com/me.png', leaderboard_visibility: 'anonymous', profile_public: 0 },
    is_super_admin: false,
    is_admin: false,
    revenue_policy: 'admin_only',
  };
  state.me.data = {
    user_detail: {
      stats: { chat_count: 15, gift_count: 2 },
      chats: [],
      gifts: [],
      room_breakdown: [{ room_id: '10188', nick: '主播A', share_pct: 100, chats: 15, amount: 0 }],
    },
    consumer_detail: { summary: { spend: 0, output: 0, pnl: 0, room_count: 1 }, rooms: [], ticket_roi: [] },
  };
  renderMeContent();
  const meHtml = h.elements.get('content').innerHTML;
  assert.match(meHtml, /data-action="modal-scope" data-room="10188" data-uid="90001" data-nick="欧皇小牛" data-avatar="https:\/\/example\.com\/me\.png" data-range="30d"/);

  fetched.length = 0;
  onClick(makeClickEvent({ action: 'modal-scope', room: '10188' }));
  await flush();
  await flush();
  assert.equal(state.modal.open, true);
  assert.equal(state.modal.uid, '90001');
  assert.equal(state.modal.scopeRoom, '10188');
  assert.equal(state.modal.range, '30d');
  assert.ok(fetched.some((u) => u.includes('api/user/90001?range=30d&room=10188')));
});

test('#B3-F2: #/me user-detail modal buttons carry data-range matching state.me.range', async () => {
  const fetched = [];
  const h = createAppHarness({
    fetchImpl(url) {
      fetched.push(url);
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get() { return null; } },
        json: () => Promise.resolve({ uid: '90001', nick: '欧皇小牛', stats: {}, gifts: [], chats: [] }),
      });
    },
  });
  const { state, init, renderMeContent, onClick } = h.api;
  init();

  state.route = { name: 'me' };
  state.range = 'today';
  state.me.range = '30d';
  state.me.tab = 'chats';
  state.me._tabChosen = true;
  state.memberAuth = {
    logged_in: true,
    member: { id: 7, username: 'tester', huya_uid: '90001', huya_nick: '欧皇小牛', huya_avatar: '', leaderboard_visibility: 'anonymous', profile_public: 0 },
    is_super_admin: false,
    is_admin: false,
    revenue_policy: 'admin_only',
  };
  state.me.data = {
    user_detail: {
      stats: { chat_count: 120, gift_count: 0 },
      has_more_chats: true,
      chats: [{ ts: 1_770_000_000_000, content: '牛牛冲', room_nick: '主播A' }],
      gifts: [],
    },
    consumer_detail: { summary: { spend: 0, output: 0, pnl: 0, room_count: 1 }, rooms: [], ticket_roi: [] },
  };

  renderMeContent();
  const html30 = h.elements.get('content').innerHTML;
  assert.match(html30, /data-action="view-user"[^>]*data-range="30d"[^>]*>搜我的全部弹幕 &amp; 明细<\/button>/);
  assert.match(html30, /data-action="view-user"[^>]*data-range="30d"[^>]*>共 120 条弹幕 · 点击搜索关键词与翻页查看全部<\/button>/);

  state.me.range = '7d';
  renderMeContent();
  const html7 = h.elements.get('content').innerHTML;
  assert.match(html7, /data-action="view-user"[^>]*data-range="7d"[^>]*>搜我的全部弹幕 &amp; 明细<\/button>/);
  assert.match(html7, /data-action="view-user"[^>]*data-range="7d"[^>]*>共 120 条弹幕 · 点击搜索关键词与翻页查看全部<\/button>/);

  fetched.length = 0;
  onClick(makeClickEvent({ action: 'view-user', uid: '90001', nick: '欧皇小牛', avatar: '', range: '7d' }));
  await flush();
  assert.equal(state.modal.range, '7d');
  assert.ok(fetched.some((u) => u.includes('api/user/90001?range=7d')));
});

test('#B3-F3: loadConsumerDetail clears prior user data and accordion state when switching #/gifter/A -> #/gifter/B', async () => {
  let resolveFetchB;
  const h = createAppHarness({
    fetchImpl(url) {
      if (url.includes('api/consumer/B')) {
        return new Promise((resolve) => {
          resolveFetchB = () => resolve({
            ok: true,
            status: 200,
            headers: { get() { return null; } },
            json: () => Promise.resolve({
              uid: 'B',
              nick: '新用户B',
              summary: { spend: 88, ticket_spend: 0, output: 88, prize_output: 0, pnl: 0, room_count: 1 },
              rooms: [],
              ticket_roi: [],
            }),
          });
        });
      }
      return Promise.resolve({ ok: true, status: 200, headers: { get() { return null; } }, json: () => Promise.resolve({}) });
    },
  });
  const { state, loadConsumerDetail } = h.api;
  state.route = { name: 'gifter', uid: 'B' };
  state.consumerDetail.uid = 'A';
  state.consumerDetail.data = {
    uid: 'A',
    nick: '旧用户A',
    summary: { spend: 9999, ticket_spend: 0, output: 9999, prize_output: 0, pnl: 0, room_count: 2 },
    rooms: [{ room_id: '10188', nick: '主播A', spend: 9999, output: 9999, pnl: 0 }],
    ticket_roi: [],
  };
  state.consumerDetail.openRooms = { '10188': true };
  state.consumerDetail.roomMode = { '10188': 'output' };

  loadConsumerDetail('B', true);

  assert.equal(state.consumerDetail.uid, 'B');
  assert.equal(state.consumerDetail.data, null);
  assert.deepEqual({ ...state.consumerDetail.openRooms }, {});
  assert.deepEqual({ ...state.consumerDetail.roomMode }, {});
  const loadingHtml = h.elements.get('content').innerHTML;
  assert.match(loadingHtml, /正在生成欧非账本与盲盒爆率记录/);
  assert.doesNotMatch(loadingHtml, /旧用户A|9,999\.00/);

  resolveFetchB();
  await flush();
  await flush();
  assert.equal(state.consumerDetail.data.uid, 'B');
  assert.match(h.elements.get('content').innerHTML, /新用户B/);

  loadConsumerDetail('B', true);
  assert.equal(state.consumerDetail.data.uid, 'B');
});

test('#B3-F4a: handleMemberAuthChange reloads open User Modal on login-from-403 and re-checks privacy on logout', async () => {
  let modalStatus = 403;
  const modalFetches = [];
  const h = createAppHarness({
    fetchImpl(url) {
      if (url.startsWith('api/user/1001')) {
        modalFetches.push(url);
        if (modalStatus === 403) {
          return Promise.resolve({
            ok: false,
            status: 403,
            headers: { get() { return null; } },
            json: () => Promise.resolve({ code: 'PRIVACY_PROTECTED', error: '该水友未开启个人档案公开展示' }),
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get() { return null; } },
          json: () => Promise.resolve({
            uid: '1001',
            nick: '本人小牛',
            stats: { amount: 120, gift_count: 3, chat_count: 9 },
            gifts: [],
            chats: [],
          }),
        });
      }
      return Promise.resolve({ ok: true, status: 200, headers: { get() { return null; } }, json: () => Promise.resolve({}) });
    },
  });
  const { state, init, openUserModal, handleMemberAuthChange } = h.api;
  init();

  openUserModal('1001', { nick: '神秘水友' }, null, 'today');
  await flush();
  await flush();
  assert.equal(state.modal.open, true);
  assert.equal(state.modal.errorCode, 'PRIVACY_PROTECTED');
  assert.match(h.elements.get('modalRoot').innerHTML, /默认隐私保护中/);

  modalStatus = 200;
  modalFetches.length = 0;
  handleMemberAuthChange({
    logged_in: true,
    member: { id: 1, username: 'owner', huya_uid: '1001', leaderboard_visibility: 'anonymous', profile_public: 0 },
    is_super_admin: false,
    is_admin: false,
    revenue_policy: 'admin_only',
  });
  assert.equal(state.modal.loading, true);
  assert.equal(state.modal.data, null);
  assert.equal(state.modal.error, null);
  assert.equal(state.modal.errorCode, '');
  await flush();
  await flush();
  assert.equal(modalFetches.length, 1);
  assert.equal(state.modal.loading, false);
  assert.equal(state.modal.data.nick, '本人小牛');
  assert.match(h.elements.get('modalRoot').innerHTML, /本人小牛/);

  modalStatus = 403;
  modalFetches.length = 0;
  handleMemberAuthChange({
    logged_in: false,
    member: null,
    is_super_admin: false,
    is_admin: false,
    revenue_policy: 'admin_only',
  });
  assert.equal(state.modal.data, null);
  assert.equal(state.modal.loading, true);
  await flush();
  await flush();
  assert.equal(modalFetches.length, 1);
  assert.equal(state.modal.errorCode, 'PRIVACY_PROTECTED');
  assert.match(h.elements.get('modalRoot').innerHTML, /默认隐私保护中/);
});

test('#B3-F4b: setRange and applyCustom refresh active room search and applyCustom loads universeGifters on Overview', async () => {
  const fetched = [];
  const h = createAppHarness({
    fetchImpl(url) {
      fetched.push(url);
      if (url.startsWith('api/chats/search')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get() { return null; } },
          json: () => Promise.resolve({ items: [{ id: 1, ts: 1_770_000_000_000, uid: '1', nick: '水友', content: '牛牛' }], has_more: false, engine: 'pg_trgm' }),
        });
      }
      if (url.startsWith('api/group/gifters')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get() { return null; } },
          json: () => Promise.resolve({ gifters: [{ uid: '9', nick: '全宇宙大哥', amount: 888, count: 5, rooms: [] }] }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get() { return null; } },
        json: () => Promise.resolve({ rooms: [], revenue_hidden: false, range: { key: 'custom', label: '12-02 ~ 12-12' }, totals: {} }),
      });
    },
  });
  const { state, init, setRange, applyCustom } = h.api;
  init();

  state.route = { name: 'room', id: '10188' };
  state.tab = 'search';
  state.range = 'today';
  state.roomSearch.mode = 'chats';
  state.roomSearch.q = '牛牛';
  state.roomSearch.rangeOverride = 'all';

  fetched.length = 0;
  setRange('7d');
  await flush();
  await flush();
  assert.equal(state.roomSearch.rangeOverride, '');
  assert.ok(fetched.some((u) => u.startsWith('api/chats/search?') && u.includes('room=10188') && u.includes('range=7d')));

  h.elements.get('customFrom').value = '2026-12-01';
  h.elements.get('customTo').value = '2026-12-10';
  state.roomSearch.rangeOverride = 'all';
  fetched.length = 0;
  applyCustom();
  await flush();
  await flush();
  assert.equal(state.roomSearch.rangeOverride, '');
  assert.ok(fetched.some((u) => u.startsWith('api/chats/search?') && u.includes('room=10188') && u.includes('range=custom&from=2026-12-01&to=2026-12-10')));

  state.route = { name: 'overview' };
  state.overviewTab = 'gifters';
  state.group = 'all';
  state.data = { rooms: [], revenue_hidden: false, range: { key: 'today', label: '今天' }, totals: {} };
  state.memberAuth = {
    logged_in: true,
    member: { id: 1, username: 'admin', huya_uid: '100', leaderboard_visibility: 'public', profile_public: 1 },
    is_super_admin: true,
    is_admin: true,
    revenue_policy: 'admin_only',
  };
  h.elements.get('customFrom').value = '2026-12-02';
  h.elements.get('customTo').value = '2026-12-12';
  fetched.length = 0;
  applyCustom();
  await flush();
  await flush();
  assert.ok(fetched.some((u) => u.startsWith('api/group/gifters?range=custom&from=2026-12-02&to=2026-12-12&group=all')));
  assert.equal(state.gifters.loading, false);
  assert.equal(state.gifters.key, 'all|range=custom&from=2026-12-02&to=2026-12-12');
  assert.equal(state.gifters.data.gifters[0].nick, '全宇宙大哥');
  assert.match(h.elements.get('content').innerHTML, /全宇宙大哥/);
  assert.doesNotMatch(h.elements.get('content').innerHTML, /正在汇总全宇宙大哥榜/);
});

test('#R1: Overview summary KPIs clarify cross-room sums as 各房累计人次 / 各直播间人数合计', () => {
  const h = createAppHarness();
  const { state, overviewMainHTML } = h.api;
  state.route = { name: 'overview' };
  state.group = 'all';
  state.category = 'all';
  state.status = 'all';
  state.q = '';
  const payload = {
    revenue_hidden: true,
    range: { key: 'today', label: '今天', from: 1, to: 2 },
    totals: { chats: 500, chat_users: 120, gift_users: 35, active_users: 140, live_rooms: 2, online_now: 1000, peak_online: 1500 },
    growth: { chats: 10, active_users: 5, gift_users: -2 },
    rooms: [
      { room_id: '10188', nick: '主播A', group: 'boss_behind', live_status: 'ON', chats: 300, chat_users: 70, gift_users: 20, active_users: 80, gift_count: 25 },
      { room_id: '116864', nick: '主播B', group: 'boss_niuniu', live_status: 'ON', chats: 200, chat_users: 50, gift_users: 15, active_users: 60, gift_count: 18 },
    ],
  };
  state.data = payload;
  const htmlUnfiltered = overviewMainHTML(payload);
  assert.match(htmlUnfiltered, /各房累计人次/);
  assert.match(htmlUnfiltered, /各直播间人数合计/);
  assert.match(htmlUnfiltered, /各房活跃人次/);
  assert.doesNotMatch(htmlUnfiltered, /弹幕 ∪ 送礼 · 去重用户/);

  state.group = 'bosses';
  const htmlFiltered = overviewMainHTML(payload);
  assert.match(htmlFiltered, /各直播间人数合计/);
  assert.match(htmlFiltered, /各房弹幕人次/);
});

test('#R2: Topbar refresh and Command Palette refresh support ALL routes including #/me and overview gifters tab', async () => {
  const fetched = [];
  const h = createAppHarness({
    nowStart: Date.UTC(2026, 11, 25, 4, 0, 0),
    fetchImpl(url) {
      fetched.push(url);
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get() { return null; } },
        json: () => Promise.resolve({ rooms: [], items: [], gifters: [], has_data: true, range: { key: 'today', label: '今天' }, totals: {} }),
      });
    },
  });
  const { state, init, onClick, executePaletteItem } = h.api;
  init();

  const triggerTopbarRefresh = () => onClick(makeClickEvent({ action: 'refresh' }));
  const triggerPaletteRefresh = () => executePaletteItem({ kind: 'cmd', cmd: { kind: 'refresh' } });

  // 1. #/me (bound member)
  state.route = { name: 'me' };
  state.me.range = '30d';
  state.memberAuth = {
    logged_in: true,
    member: { id: 7, username: 'tester', huya_uid: '90001', huya_nick: '欧皇小牛', leaderboard_visibility: 'anonymous', profile_public: 0 },
    is_super_admin: true,
    is_admin: true,
    revenue_policy: 'admin_only',
  };
  fetched.length = 0;
  triggerTopbarRefresh();
  await flush();
  assert.ok(fetched.some((u) => u.startsWith('/api/member/ledger?range=30d')), 'topbar refresh on #/me must reload ledger');

  fetched.length = 0;
  triggerPaletteRefresh();
  await flush();
  assert.ok(fetched.some((u) => u.startsWith('/api/member/ledger?range=30d')), 'palette refresh on #/me must reload ledger');

  // 2. #/highlights
  state.route = { name: 'highlights' };
  fetched.length = 0;
  triggerPaletteRefresh();
  await flush();
  assert.ok(fetched.some((u) => u.startsWith('api/highlights?')), 'palette refresh on #/highlights must reload highlights');

  // 3. #/arena
  state.route = { name: 'arena' };
  fetched.length = 0;
  triggerPaletteRefresh();
  await flush();
  assert.ok(fetched.some((u) => u.startsWith('api/pk?')), 'palette refresh on #/arena must reload pk');
  assert.ok(fetched.some((u) => u.startsWith('api/attendance?')), 'palette refresh on #/arena must reload attendance');

  // 4. #/gifters
  state.route = { name: 'gifters' };
  fetched.length = 0;
  triggerPaletteRefresh();
  await flush();
  assert.ok(fetched.some((u) => u.startsWith('api/consumers?')), 'palette refresh on #/gifters must reload consumers');

  // 5. #/gifter/:uid
  state.route = { name: 'gifter', uid: '8801' };
  fetched.length = 0;
  triggerPaletteRefresh();
  await flush();
  assert.ok(fetched.some((u) => u.startsWith('api/consumer/8801?')), 'palette refresh on #/gifter/:uid must reload consumer detail');

  // 6. #/digest
  state.route = { name: 'digest' };
  state.digest.date = '2026-12-25';
  fetched.length = 0;
  triggerPaletteRefresh();
  await flush();
  assert.ok(fetched.some((u) => u === 'api/digest?date=2026-12-25'), 'palette refresh on #/digest must reload digest');

  // 7. overview with gifters tab
  state.route = { name: 'overview' };
  state.overviewTab = 'gifters';
  state.data = { rooms: [], revenue_hidden: false };
  fetched.length = 0;
  triggerTopbarRefresh();
  await flush();
  assert.ok(fetched.some((u) => u.startsWith('api/overview?')), 'refresh on overview gifters tab must reload overview');
  assert.ok(fetched.some((u) => u.startsWith('api/group/gifters?')), 'refresh on overview gifters tab must reload universe gifters');
});

test('#R3: Global Chat Search modal preserves custom range from/to in queries and when toggling back', async () => {
  const fetched = [];
  const h = createAppHarness({
    fetchImpl(url) {
      fetched.push(url);
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get() { return null; } },
        json: () => Promise.resolve({ items: [], has_more: false, engine: 'pg_trgm' }),
      });
    },
  });
  const { state, init, openChatModal, onClick } = h.api;
  init();

  state.range = 'custom';
  state.from = '2026-12-01';
  state.to = '2026-12-10';

  fetched.length = 0;
  openChatModal('牛牛');
  await flush();
  await flush();
  assert.equal(state.chatModal.range, 'custom');
  assert.equal(state.chatModal.from, '2026-12-01');
  assert.equal(state.chatModal.to, '2026-12-10');
  assert.ok(
    fetched.some((u) => u.includes('api/chats/search?') && u.includes('range=custom&from=2026-12-01&to=2026-12-10')),
    'openChatModal with custom range must send from & to parameters'
  );

  // Switch to 7d -> must NOT send from/to
  fetched.length = 0;
  onClick(makeClickEvent({ action: 'cm-range', range: '7d' }));
  await flush();
  assert.ok(fetched.some((u) => u.includes('range=7d') && !u.includes('from=')));

  // Switch back to custom -> preserved from/to still sent
  fetched.length = 0;
  onClick(makeClickEvent({ action: 'cm-range', range: 'custom' }));
  await flush();
  assert.ok(fetched.some((u) => u.includes('range=custom&from=2026-12-01&to=2026-12-10')));
});

test('#R4: User Modal renderModal(false) preserves #umChatQ DOM node & focus for Chinese IME composition', async () => {
  let fetchStep = 0;
  const h = createAppHarness({
    fetchImpl(url) {
      if (url.startsWith('api/user/8801')) {
        fetchStep++;
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get() { return null; } },
          json: () => Promise.resolve({
            uid: '8801',
            nick: '榜一大哥',
            stats: { amount: 100, gift_count: 1, chat_count: 50 },
            gifts: [{ ts: 1_770_000_000_000, item_name: '荧光棒', count: 1, amount: 100 }],
            chats: [{ ts: 1_770_000_000_000, content: fetchStep === 1 ? '初始弹幕' : '筛选后的弹幕' }],
            has_more_chats: fetchStep === 1,
            next_chat_before: 99,
          }),
        });
      }
      return Promise.resolve({ ok: true, status: 200, headers: { get() { return null; } }, json: () => Promise.resolve({}) });
    },
  });
  const { state, init, openUserModal, renderModal } = h.api;
  init();

  openUserModal('8801', { nick: '榜一大哥' }, null, 'today');
  await flush();
  await flush();

  const modalRoot = h.elements.get('modalRoot');
  assert.match(modalRoot.innerHTML, /id="umChatQ"/);
  assert.match(modalRoot.innerHTML, /id="umChatsWrap"/);
  assert.match(modalRoot.innerHTML, /id="umBodyTop"/);

  // Wire live DOM references matching rendered modal for uid 8801
  const umEl = h.makeEl('', 'div');
  umEl.dataset.uid = '8801';
  const umChatQ = h.makeEl('umChatQ', 'input');
  umChatQ.value = '筛选';
  const umChatsWrap = h.makeEl('umChatsWrap', 'div');
  const umBodyTop = h.makeEl('umBodyTop', 'div');
  const umChatCount = h.makeEl('umChatCount', 'span');
  const umSub = h.makeEl('umSub', 'div');
  const umToolbar = h.makeEl('umToolbar', 'div');
  h.elements.set('__um', umEl);
  h.elements.set('umChatQ', umChatQ);
  h.elements.set('umChatsWrap', umChatsWrap);
  h.elements.set('umBodyTop', umBodyTop);
  h.elements.set('umChatCount', umChatCount);
  h.elements.set('umSub', umSub);
  h.elements.set('umToolbar', umToolbar);
  umChatQ.focus();

  const writesBefore = modalRoot._innerHtmlWrites;
  state.modal.chatQ = '筛选';
  state.modal.data = {
    uid: '8801',
    nick: '榜一大哥',
    stats: { amount: 100, gift_count: 1, chat_count: 50 },
    gifts: [],
    chats: [{ ts: 1_770_000_000_000, content: '筛选后的弹幕' }],
    has_more_chats: false,
  };
  renderModal(false);

  assert.equal(modalRoot._innerHtmlWrites, writesBefore, 'renderModal(false) must NOT overwrite modalRoot.innerHTML when #umChatQ already exists for same uid');
  assert.equal(h.document.activeElement, umChatQ, 'focus on #umChatQ must remain untouched');
  assert.match(umChatsWrap.innerHTML, /筛选.*后的弹幕/);
  assert.equal(umChatCount.textContent, '1 条匹配');
});

test('#R5: Beijing UTC+8 fmtShYMD drives Daily Digest max/today and Custom Range max date across UTC midnight boundary', () => {
  // 2026-12-25 16:30 UTC == 2026-12-26 00:30 Beijing (UTC+8)
  const utcEveningMs = Date.UTC(2026, 11, 25, 16, 30, 0);
  const h = createAppHarness({ nowStart: utcEveningMs });
  const { state, fmtShYMD, shiftYmd, renderDigestContent, openPopover } = h.api;

  assert.equal(fmtShYMD(utcEveningMs), '2026-12-26');
  assert.equal(shiftYmd('2026-12-26', -1), '2026-12-25');
  assert.equal(shiftYmd('2026-12-31', 1), '2027-01-01');

  // Daily Digest uses Beijing today (2026-12-26) for max attribute and 后一天 disable check
  state.route = { name: 'digest' };
  state.digest.date = '2026-12-26';
  state.digest.data = { has_data: false };
  renderDigestContent();
  const dgHtml = h.elements.get('content').innerHTML;
  assert.match(dgHtml, /id="digestDate"[^>]*max="2026-12-26"/);
  assert.match(dgHtml, /data-action="digest-next" disabled/);

  // Yesterday in Beijing (2026-12-25) allows clicking 后一天
  state.digest.date = '2026-12-25';
  renderDigestContent();
  const dgHtmlYest = h.elements.get('content').innerHTML;
  assert.doesNotMatch(dgHtmlYest, /data-action="digest-next" disabled/);

  // Custom Range popover sets max & default values using Beijing UTC+8 date
  openPopover();
  assert.equal(h.elements.get('customFrom').max, '2026-12-26');
  assert.equal(h.elements.get('customTo').max, '2026-12-26');
  assert.equal(h.elements.get('customTo').value, '2026-12-26');
  assert.equal(h.elements.get('customFrom').value, '2026-12-20');
});

test('#R6: Arena pk-preset="top2" fetches active range overview (reusing matching state.data) instead of stale roomsIndex', async () => {
  const fetched = [];
  const h = createAppHarness({
    fetchImpl(url) {
      fetched.push(url);
      if (url === 'api/overview?range=30d') {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get() { return null; } },
          json: () => Promise.resolve({
            revenue_hidden: false,
            rooms: [
              { room_id: '30001', nick: '近30天第二', revenue: 5000, chats: 100 },
              { room_id: '30002', nick: '近30天第一', revenue: 9000, chats: 80 },
              { room_id: '10188', nick: '今日第一', revenue: 1000, chats: 50 },
            ],
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: { get() { return null; } },
        json: () => Promise.resolve({ a: { room: { room_id: '30002', nick: 'A' }, stats: {} }, b: { room: { room_id: '30001', nick: 'B' }, stats: {} }, overlap: {}, trend: [] }),
      });
    },
  });
  const { state, init, onClick } = h.api;
  init();

  state.route = { name: 'arena' };
  state.range = '30d';
  // Stale today roomsIndex
  state.roomsIndex = [
    { room_id: '10188', nick: '今日第一', revenue: 500 },
    { room_id: '116864', nick: '今日第二', revenue: 300 },
  ];

  fetched.length = 0;
  onClick(makeClickEvent({ action: 'pk-preset', preset: 'top2' }));
  await flush();
  await flush();
  assert.ok(fetched.includes('api/overview?range=30d'), 'top2 must fetch active range overview when not cached');
  assert.equal(state.arena.a, '30002');
  assert.equal(state.arena.b, '30001');
  assert.ok(fetched.some((u) => u.startsWith('api/pk?a=30002&b=30001&range=30d')));

  // Reuse matching state.data for range=7d with 0 extra api/overview requests
  state.range = '7d';
  state.dataKey = 'overview|range=7d';
  state.data = {
    revenue_hidden: true,
    rooms: [
      { room_id: '7001', nick: '热度二', chats: 400 },
      { room_id: '7002', nick: '热度一', chats: 900 },
      { room_id: '7003', nick: '热度三', chats: 100 },
    ],
  };
  fetched.length = 0;
  onClick(makeClickEvent({ action: 'pk-preset', preset: 'top2' }));
  await flush();
  assert.equal(fetched.filter((u) => u.startsWith('api/overview')).length, 0, 'matching overview state.data must be reused without extra fetch');
  assert.equal(state.arena.a, '7002');
  assert.equal(state.arena.b, '7001');
  assert.ok(fetched.some((u) => u.startsWith('api/pk?a=7002&b=7001&range=7d')));
});

test('#R7: Replay modal replay-win clears error & shows loading with existing data; me-bind-copy supports clipboard fallback', async () => {
  // Part A: replay-win clears error and shows visible loading state even when R.data exists
  let resolveReplay;
  const hReplay = createAppHarness({
    fetchImpl(url) {
      if (url.startsWith('api/highlights/replay')) {
        return new Promise((resolve) => {
          resolveReplay = () => resolve({
            ok: true,
            status: 200,
            headers: { get() { return null; } },
            json: () => Promise.resolve({
              room: { room_id: '10188', nick: '主播A' },
              from: 1_770_000_000_000,
              to: 1_770_000_240_000,
              total_in_window: 2,
              chats: [{ ts: 1_770_000_050_000, nick: '新弹幕用户', content: '新窗口弹幕' }],
            }),
          });
        });
      }
      return Promise.resolve({ ok: true, status: 200, headers: { get() { return null; } }, json: () => Promise.resolve({}) });
    },
  });
  hReplay.api.init();
  Object.assign(hReplay.api.state.replayModal, {
    open: true,
    room: '10188',
    ts: 1_770_000_060_000,
    windowSec: 60,
    loading: false,
    error: 'HTTP 500',
    data: {
      room: { room_id: '10188', nick: '主播A' },
      from: 1_770_000_000_000,
      to: 1_770_000_120_000,
      total_in_window: 1,
      chats: [{ ts: 1_770_000_030_000, nick: '旧用户', content: '旧弹幕' }],
    },
  });

  hReplay.api.onClick(makeClickEvent({ action: 'replay-win', sec: '120' }));
  assert.equal(hReplay.api.state.replayModal.windowSec, 120);
  assert.equal(hReplay.api.state.replayModal.loading, true);
  assert.equal(hReplay.api.state.replayModal.error, '');
  const loadingModalHtml = hReplay.elements.get('modalRoot').innerHTML;
  assert.match(loadingModalHtml, /aria-busy="true"/);
  assert.match(loadingModalHtml, /正在拉取 ±120秒/);
  assert.doesNotMatch(loadingModalHtml, /回放加载失败/);

  resolveReplay();
  await flush();
  await flush();
  assert.equal(hReplay.api.state.replayModal.loading, false);
  assert.match(hReplay.elements.get('modalRoot').innerHTML, /新窗口弹幕/);

  // Part B: me-bind-copy fallback when navigator.clipboard.writeText rejects (execCommand succeeds)
  const hCopyOk = createAppHarness({
    clipboard: { writeText: () => Promise.reject(new Error('NotAllowedError')) },
    execCommandImpl: () => true,
  });
  hCopyOk.api.init();
  hCopyOk.api.state.route = { name: 'me' };
  hCopyOk.api.state.memberAuth = { logged_in: true, member: { id: 1, username: 'u', huya_uid: '' } };
  hCopyOk.api.state.me.bind.codeText = '牛牛暗号 春风化雨';

  hCopyOk.api.onClick(makeClickEvent({ action: 'me-bind-copy' }));
  await flush();
  await flush();
  assert.deepEqual(hCopyOk.execCommands, ['copy']);
  assert.equal(hCopyOk.api.state.me.bind.msgTone, 'ok');
  assert.match(hCopyOk.api.state.me.bind.msg, /已复制口令：牛牛暗号 春风化雨/);
  assert.equal(hCopyOk.bodyChildren.length, 0, 'temporary textarea must be cleaned up');

  // Part C: me-bind-copy when navigator.clipboard is unavailable and execCommand returns false -> warn feedback
  const hCopyFail = createAppHarness({
    clipboard: null,
    execCommandImpl: () => false,
  });
  hCopyFail.api.init();
  hCopyFail.api.state.route = { name: 'me' };
  hCopyFail.api.state.memberAuth = { logged_in: true, member: { id: 1, username: 'u', huya_uid: '' } };
  hCopyFail.api.state.me.bind.codeText = '牛牛暗号 清风明月';

  hCopyFail.api.onClick(makeClickEvent({ action: 'me-bind-copy' }));
  await flush();
  assert.deepEqual(hCopyFail.execCommands, ['copy']);
  assert.equal(hCopyFail.api.state.me.bind.msgTone, 'warn');
  assert.match(hCopyFail.api.state.me.bind.msg, /自动复制失败|手动/);
});
