/* 小唯会员云存档桥接：复用主站会话、跨账号隔离、一次性本机导入与旧后端 404 优雅降级。 */
(() => {
  'use strict';
  const ENDPOINT = '/api/member/xiaowei-save';
  const CARD_COUNT = 69;
  const LEGACY_ORDER = [8, 2, 1, 3, 5, 9, 13, 10, 4, 6];
  const embedMode = new URLSearchParams(location.search).get('mode');
  const activeModes = new Set(['cards', 'club']);
  const syncEnabled = !embedMode || activeModes.has(embedMode);

  const esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (x) => String(x).padStart(2, '0');
  const integer = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : 0);
  const uniqueInts = (arr, min, max) =>
    Array.isArray(arr)
      ? [...new Set(arr.filter((v) => Number.isSafeInteger(v) && v >= min && v <= max))].sort((a, b) => a - b)
      : [];

  let status = 'guest'; // guest | loading | ready | needs_choice | unavailable | error
  let member = null; // null | { id, name }
  let snapshot = null;
  let pendingLegacy = null;
  let busy = false;
  let epoch = 0;
  let statusMessage = '';
  let barEl = null;
  let clubInlineEl = null;
  let initReceived = false;

  function readLocal(key, fallback = null) {
    return window.XW ? window.XW.get(key, fallback) : fallback;
  }

  function collectLegacySnapshot(serverToday) {
    const rawDates = uniqueInts(readLocal('gemini.dates', []), 0, 1000000);
    // 兼容 UTC+9/+10 时区旧本地签到日期比北京时间早 1 天的情况，温和折叠到当日
    const dates = [...new Set(rawDates.map((d) => (d === serverToday + 1 ? serverToday : d)))].sort((a, b) => a - b);

    const pink = readLocal('xiaowei-pink-flash-v3', []);
    const previous = readLocal('xw:photo-cards-v1', []);
    const legacyTen = LEGACY_ORDER.map((id) =>
      Number(
        (Array.isArray(pink) && pink.includes(id)) ||
          (Array.isArray(previous) && previous.includes('card-' + pad(id))),
      ),
    );
    const current = readLocal('gemini.secret13', null);
    const old69 = readLocal('gemini.collection69', null);
    const rawDeck = Array.isArray(current?.counts) ? current : old69;
    const counts = Array.from({ length: CARD_COUNT }, (_, i) => Math.max(legacyTen[i] || 0, integer(rawDeck?.counts?.[i])));

    const usedTodayRaw =
      Math.max(integer(rawDeck?.used?.[serverToday]), integer(rawDeck?.used?.[String(serverToday)])) +
      Math.max(integer(rawDeck?.used?.[serverToday + 1]), integer(rawDeck?.used?.[String(serverToday + 1)]));
    const todayLimit = dates.includes(serverToday) ? 7 * dates.length : 0;
    const usedToday = Math.min(todayLimit, usedTodayRaw);
    const used = usedToday > 0 ? { [String(serverToday)]: usedToday } : {};

    const fridge = uniqueInts(readLocal('gemini.fridge10', []), 0, 7);
    const rawMilkDay = readLocal('gemini.milkDay', -1);
    const milkDay = rawMilkDay === serverToday || rawMilkDay === serverToday + 1 ? serverToday : -1;
    const found = uniqueInts(readLocal('gemini.found10', []), 0, 4);
    const pats = Math.min(9999, integer(readLocal('gemini.pats10', 0)));

    const bRaw = readLocal('gemini.binder13', null);
    const binder = {};
    if (bRaw && typeof bRaw === 'object') {
      const customOrder = Array.isArray(bRaw.order)
        ? [...new Set(bRaw.order.filter((id) => Number.isSafeInteger(id) && id >= 1 && id <= CARD_COUNT))]
        : [];
      if (customOrder.length === CARD_COUNT) binder.order = customOrder;
      if (Number.isSafeInteger(bRaw.skin) && bRaw.skin >= 0 && bRaw.skin <= 2) binder.skin = bRaw.skin;
      if (Number.isSafeInteger(bRaw.pin) && bRaw.pin >= 0 && bRaw.pin <= CARD_COUNT) binder.pin = bRaw.pin;
      const locks = uniqueInts(bRaw.locks, 1, CARD_COUNT);
      if (locks.length) binder.locks = locks;
    }

    const totalCards = counts.reduce((acc, c) => acc + (c > 0 ? 1 : 0), 0);
    const hasData =
      dates.length > 0 || totalCards > 0 || fridge.length > 0 || found.length > 0 || pats > 0;
    return {
      hasData,
      summary: { days: dates.length, cards: totalCards, fridge: fridge.length, secrets: found.length },
      payload: { dates, used, counts, fridge, milkDay, found, pats, binder },
    };
  }

  function showNotice(text) {
    const n = document.getElementById('notice10');
    if (!n) return;
    n.hidden = false;
    n.textContent = text;
    clearTimeout(showNotice.timer);
    showNotice.timer = setTimeout(() => {
      n.hidden = true;
    }, 3200);
  }

  function notifyParent(payload) {
    if (parent !== window) {
      try {
        parent.postMessage(payload, location.origin);
      } catch {}
    }
  }

  function emitChange(accountChanged = false) {
    renderBar();
    document.dispatchEvent(
      new CustomEvent('xw:cloud-change', {
        detail: { status, member, snapshot, accountChanged },
      }),
    );
  }

  function handleAction(act) {
    if (act === 'login') {
      notifyParent({ type: 'xiaowei:open-login' });
    } else if (act === 'retry') {
      if (member) loadCloud(member, false);
    } else if (act === 'import' && pendingLegacy) {
      submitChoice('import', pendingLegacy.payload);
    } else if (act === 'create') {
      submitChoice('create');
    } else if (act === 'choice') {
      promptChoice();
    }
  }

  function renderInlineTip(scopeLabel = '当前活动') {
    const label = esc(scopeLabel);
    const canPromptLogin = parent !== window;
    if (status === 'guest') {
      return (
        '<div class="xw-inline-cloud" data-state="guest"><span>' +
        label +
        (canPromptLogin
          ? '当前仅保存在本机浏览器，登录后可云端同步</span><button type="button" class="xw-inline-cloud-btn" data-cloud-act="login">去登录 →</button></div>'
          : '当前仅保存在本机浏览器，请登录后同步云端</span></div>')
      );
    }
    if (status === 'loading') {
      return (
        '<div class="xw-inline-cloud" data-state="loading"><span>正在同步云存档（' +
        esc(member?.name || '水友') +
        '）…</span></div>'
      );
    }
    if (status === 'needs_choice') {
      return (
        '<div class="xw-inline-cloud" data-state="choice"><span>已登录账号，请先在顶部选择继承本机记录或全新开始</span>' +
        '<button type="button" class="xw-inline-cloud-btn" data-cloud-act="choice">去选择 →</button></div>'
      );
    }
    if (status === 'ready') {
      return (
        '<div class="xw-inline-cloud" data-state="ready"><span>☁ ' +
        label +
        '已同步至云端账号（' +
        esc(member?.name || '水友') +
        ' · 北京时间结算）</span></div>'
      );
    }
    if (status === 'unavailable') {
      return (
        '<div class="xw-inline-cloud" data-state="unavailable"><span>云存档暂未启用，' +
        label +
        '已自动保存在本机浏览器</span></div>'
      );
    }
    return (
      '<div class="xw-inline-cloud" data-state="error"><span>云存档连接异常，请稍后重试</span>' +
      '<button type="button" class="xw-inline-cloud-btn" data-cloud-act="retry">重试</button></div>'
    );
  }

  function renderClubInlineTip() {
    if (embedMode !== 'club' || typeof document.querySelector !== 'function') return;
    const anchor = document.querySelector('.cozy-legacy-title');
    if (!anchor) return;
    if (!clubInlineEl || !clubInlineEl.isConnected) {
      clubInlineEl = document.getElementById('clubInlineCloudTip');
      if (!clubInlineEl) {
        clubInlineEl = document.createElement('div');
        clubInlineEl.id = 'clubInlineCloudTip';
        clubInlineEl.className = 'xw-club-inline-tip';
        if (typeof anchor.append === 'function') anchor.append(clubInlineEl);
      }
    }
    clubInlineEl.innerHTML = renderInlineTip('豆奶便利店、秘密发现册与签到护照');
  }

  function ensureBar() {
    if (!syncEnabled) return null;
    const host = document.getElementById('wonderland');
    if (!host) return null;
    if (barEl && barEl.isConnected) {
      if (host.firstElementChild !== barEl) host.prepend(barEl);
      return barEl;
    }
    barEl = document.createElement('section');
    barEl.id = 'xwCloudBar';
    barEl.className = 'xw-cloud-bar';
    barEl.setAttribute('aria-label', '云存档同步状态');
    host.prepend(barEl);
    barEl.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('button[data-cloud-act]');
      if (!btn || btn.disabled) return;
      handleAction(btn.dataset.cloudAct);
    });
    return barEl;
  }

  function renderBar() {
    renderClubInlineTip();
    const el = ensureBar();
    if (!el) return;
    if (status === 'guest') {
      el.dataset.state = 'guest';
      el.innerHTML =
        '<div class="xw-cloud-copy"><strong>本机存档模式</strong><span>签到护照、69 款小卡、豆奶便利店与秘密发现册当前仅保存在本机浏览器，登录后可跨设备同步。</span></div>' +
        '<div class="xw-cloud-actions"><button type="button" class="xw-cloud-primary" data-cloud-act="login">登录同步云端</button></div>';
      return;
    }
    if (status === 'loading') {
      el.dataset.state = 'loading';
      el.innerHTML =
        '<div class="xw-cloud-copy"><strong>正在同步云存档…</strong><span>账号：' +
        esc(member?.name || '水友') +
        '</span></div>';
      return;
    }
    if (status === 'needs_choice' && pendingLegacy) {
      const s = pendingLegacy.summary;
      el.dataset.state = 'choice';
      el.innerHTML =
        '<div class="xw-cloud-copy"><strong>带本机记录一起搬家到云端？</strong><span>检测到本机进度：签到 ' +
        s.days +
        ' 天 · 小卡 ' +
        s.cards +
        '/69 · 豆奶 ' +
        s.fridge +
        '/8 · 秘密 ' +
        s.secrets +
        '/5。首次建档仅可选择一次，原数据会保留在本机。' +
        (statusMessage ? '<em>' + esc(statusMessage) + '</em>' : '') +
        '</span></div>' +
        '<div class="xw-cloud-actions"><button type="button" class="xw-cloud-primary" data-cloud-act="import"' +
        (busy ? ' disabled' : '') +
        '>继承到云端</button><button type="button" data-cloud-act="create"' +
        (busy ? ' disabled' : '') +
        '>全新开始</button></div>';
      return;
    }
    if (status === 'ready' && snapshot) {
      el.dataset.state = 'ready';
      el.innerHTML =
        '<div class="xw-cloud-copy"><strong>☁ 云存档已开启</strong><span>' +
        esc(member?.name || '水友') +
        ' · 已同步签到 ' +
        snapshot.state.dates.length +
        ' 天 · 小卡 ' +
        snapshot.totalCards +
        '/69 · 豆奶 ' +
        snapshot.state.fridge.length +
        '/8 · 秘密 ' +
        snapshot.state.found.length +
        '/5（北京时间结算）</span></div>';
      return;
    }
    if (status === 'unavailable') {
      el.dataset.state = 'unavailable';
      el.innerHTML =
        '<div class="xw-cloud-copy"><strong>云存档暂未启用</strong><span>当前服务端尚未开启云存档接口，已自动保持本机浏览器保存，不影响正常使用。</span></div>';
      return;
    }
    el.dataset.state = 'error';
    el.innerHTML =
      '<div class="xw-cloud-copy"><strong>云存档连接失败</strong><span>' +
      esc(statusMessage || '网络波动，请稍后重试。') +
      '</span></div>' +
      '<div class="xw-cloud-actions"><button type="button" data-cloud-act="retry">重试同步</button></div>';
  }

  async function handleUnauthorized(res, ticket, expectedMemberId, isWrite) {
    const errData = await res.json().catch(() => null);
    if (ticket !== epoch) return;
    // 旧版 cosmos.mjs 未注册 /api/member/xiaowei-save 时会落入管理员鉴权兜底返回 401
    if (typeof errData?.error === 'string' && errData.error.includes('管理员')) {
      status = 'unavailable';
      snapshot = null;
      pendingLegacy = null;
      emitChange(false);
      if (isWrite) showNotice('云存档接口暂未启用，已切回本机保存');
      return;
    }
    // 二次核验 /api/member/me：若水友会话实际有效但本接口返回 401，则降级为本机模式，彻底避免 200↔401 循环
    try {
      const meRes = await fetch('/api/member/me', { cache: 'no-store', credentials: 'same-origin' });
      const meData = meRes.ok ? await meRes.json().catch(() => null) : null;
      if (ticket !== epoch) return;
      if (meData?.logged_in && Number(meData?.member?.id) === expectedMemberId) {
        status = 'unavailable';
        snapshot = null;
        pendingLegacy = null;
        emitChange(false);
        if (isWrite) showNotice('云存档接口暂未启用，已切回本机保存');
        return;
      }
    } catch {}
    if (ticket !== epoch) return;
    member = null;
    snapshot = null;
    pendingLegacy = null;
    status = 'guest';
    notifyParent({ type: 'xiaowei:member-refresh' });
    emitChange(true);
    if (isWrite) showNotice('登录已过期，请重新登录');
  }

  async function loadCloud(targetMember, accountChanged) {
    const ticket = ++epoch;
    busy = false;
    member = targetMember;
    snapshot = null;
    pendingLegacy = null;
    statusMessage = '';
    status = 'loading';
    emitChange(accountChanged);
    try {
      const res = await fetch(ENDPOINT, {
        cache: 'no-store',
        credentials: 'same-origin',
        signal: window.XW ? window.XW.signal(10000) : undefined,
      });
      if (ticket !== epoch) return;
      if (res.status === 404) {
        status = 'unavailable';
        emitChange(false);
        return;
      }
      if (res.status === 401) {
        await handleUnauthorized(res, ticket, targetMember.id, false);
        return;
      }
      const data = await res.json().catch(() => null);
      if (ticket !== epoch) return;
      if (!res.ok || !data || data.memberId !== targetMember.id || !data.state) {
        status = 'error';
        statusMessage = data?.error || '读取云存档失败，请稍后重试。';
        emitChange(false);
        return;
      }
      snapshot = data;
      if (data.revision === 0) {
        const legacy = collectLegacySnapshot(data.today);
        if (legacy.hasData) {
          pendingLegacy = legacy;
          status = 'needs_choice';
          emitChange(false);
          return;
        }
      }
      status = 'ready';
      emitChange(false);
    } catch {
      if (ticket !== epoch) return;
      status = 'error';
      statusMessage = '网络异常，暂时无法连接云存档服务。';
      emitChange(false);
    }
  }

  async function submitChoice(action, legacyPayload) {
    const res = await act(action === 'import' ? { action: 'import', legacy: legacyPayload } : { action: 'create' });
    if (res) {
      pendingLegacy = null;
      status = 'ready';
      statusMessage = '';
      showNotice(action === 'import' ? '已将本机记录继承到云端 ✦' : '已开启全新云存档 ✦');
      emitChange(false);
    }
  }

  async function act(payload) {
    if (!member) return null;
    if (busy) {
      showNotice('正在同步中，请稍候…');
      return null;
    }
    const ticket = epoch;
    const expectedMemberId = member.id;
    busy = true;
    renderBar();
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, memberId: expectedMemberId }),
        signal: window.XW ? window.XW.signal(12000) : undefined,
      });
      if (ticket !== epoch) return null;
      if (res.status === 404) {
        status = 'unavailable';
        snapshot = null;
        emitChange(false);
        showNotice('云存档接口暂未启用，已切回本机保存');
        return null;
      }
      if (res.status === 401) {
        await handleUnauthorized(res, ticket, expectedMemberId, true);
        return null;
      }
      const data = await res.json().catch(() => null);
      if (ticket !== epoch) return null;
      if (!res.ok) {
        const msg = data?.error || (res.status === 429 ? '操作太频繁，请稍后再试' : '同步失败，请稍后重试');
        statusMessage = msg;
        showNotice(msg);
        if (res.status === 409) {
          // 并发或跨设备冲突时重新拉取服务端权威状态
          loadCloud(member, false);
        } else {
          renderBar();
        }
        return null;
      }
      if (!data || data.memberId !== expectedMemberId || !data.state) {
        showNotice('云端返回数据异常，请刷新重试');
        return null;
      }
      snapshot = data;
      if (status === 'needs_choice' && data.revision > 0) {
        pendingLegacy = null;
        status = 'ready';
      }
      statusMessage = '';
      emitChange(false);
      return data;
    } catch {
      if (ticket !== epoch) return null;
      showNotice('网络波动，本次操作未能同步到云端');
      return null;
    } finally {
      if (ticket === epoch) {
        busy = false;
        renderBar();
      }
    }
  }

  function applyMemberState(detail) {
    initReceived = true;
    if (!syncEnabled) return;
    const next = detail?.logged_in && detail?.member?.id
      ? { id: Number(detail.member.id), name: String(detail.member.name || '水友') }
      : null;
    const prevId = member?.id ?? null;
    const nextId = next?.id ?? null;
    if (
      prevId === nextId &&
      (nextId === null || status === 'ready' || status === 'loading' || status === 'needs_choice' || status === 'unavailable')
    ) {
      if (next && member && member.name !== next.name) {
        member = next;
        renderBar();
      }
      return;
    }
    if (!next) {
      epoch++;
      member = null;
      snapshot = null;
      pendingLegacy = null;
      busy = false;
      statusMessage = '';
      status = 'guest';
      emitChange(prevId !== null);
      return;
    }
    loadCloud(next, prevId !== nextId);
  }

  function promptChoice() {
    for (const id of ['wonder', 'deck', 'booklet']) {
      const dlg = document.getElementById(id);
      if (dlg?.open && typeof dlg.close === 'function') dlg.close();
    }
    showNotice('请先在顶部选择「继承到云端」或「全新开始」');
    const el = ensureBar();
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el?.classList.remove('xw-cloud-pulse');
    void el?.offsetWidth;
    el?.classList.add('xw-cloud-pulse');
  }

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin) return;
    if (e.data?.type === 'xiaowei:member') applyMemberState(e.data);
  });

  if (syncEnabled && typeof document.addEventListener === 'function') {
    document.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('button[data-cloud-act]');
      if (!btn || btn.disabled) return;
      if (barEl && typeof barEl.contains === 'function' && barEl.contains(btn)) return;
      handleAction(btn.dataset.cloudAct);
    });
  }

  // 独立打开或父页尚未推送时兜底拉取一次 /api/member/me
  async function bootProbe() {
    if (!syncEnabled || initReceived || location.protocol === 'file:') return;
    try {
      const r = await fetch('/api/member/me', { cache: 'no-store', credentials: 'same-origin' });
      if (!r.ok || initReceived) return;
      const d = await r.json();
      if (initReceived) return;
      const m = d?.logged_in && d?.member
        ? { id: Number(d.member.id), name: d.member.display_name || d.member.huya_nick || d.member.username || '水友' }
        : null;
      applyMemberState({ logged_in: Boolean(m), member: m });
    } catch {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      renderBar();
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(renderBar);
      setTimeout(bootProbe, parent === window ? 0 : 250);
    });
  } else {
    renderBar();
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(renderBar);
    setTimeout(bootProbe, parent === window ? 0 : 250);
  }

  window.XiaoweiCloud = Object.freeze({
    isActive: () => status === 'ready' && Boolean(member && snapshot),
    isBlocked: () => status === 'loading' || status === 'error',
    needsChoice: () => status === 'needs_choice',
    status: () => status,
    snapshot: () => snapshot,
    state: () => snapshot?.state || null,
    today: () => snapshot?.today ?? null,
    todayKey: () => snapshot?.todayKey ?? '',
    act,
    promptChoice,
    renderInlineTip,
    openLogin: () => notifyParent({ type: 'xiaowei:open-login' }),
    refresh: () => (member ? loadCloud(member, false) : Promise.resolve()),
    _applyMemberState: applyMemberState,
  });
})();
