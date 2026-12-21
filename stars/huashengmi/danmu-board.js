/* 花生米的练舞室 · 虎牙直播间 31456621 全天弹幕榜单（今日/昨日全天话痨榜 TOP 5 + 全天弹幕热词） */
window.HuashengmiDanmuBoard = (() => {
  'use strict';

  const ROOM_ID = '31456621';
  const RANGES = [
    { id: 'today', label: '今日全天' },
    { id: 'yesterday', label: '昨日全天' },
    { id: '7d', label: '近 7 天' },
    { id: '30d', label: '近 30 天' },
    { id: 'all', label: '总榜' }
  ];

  const TABS = [
    { id: 'chatters', label: '🏆 话痨榜 TOP 5' },
    { id: 'words', label: '💬 弹幕热词榜' }
  ];

  const cache = new Map();
  const CACHE_TTL = 45 * 1000;

  let curRange = 'today';
  let curTab = 'chatters';
  let dialogEl = null;
  let bodyEl = null;
  let statusEl = null;
  let toastFn = () => {};

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function fmtNum(n) {
    return (Number(n) || 0).toLocaleString('zh-CN');
  }

  async function fetchJson(url, timeoutMs = 10000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function loadRange(range, force = false) {
    const hit = cache.get(range);
    if (!force && hit && (Date.now() - hit.at < CACHE_TTL)) return hit.data;

    const [roomRes, hlRes] = await Promise.allSettled([
      fetchJson(`/api/room/${ROOM_ID}?range=${encodeURIComponent(range)}`),
      fetchJson(`/api/highlights?room=${ROOM_ID}&range=${encodeURIComponent(range)}&limit=40&sort=peak`)
    ]);

    const roomData = roomRes.status === 'fulfilled' ? roomRes.value : null;
    const hlData = hlRes.status === 'fulfilled' ? hlRes.value : null;
    if (!roomData) throw new Error('弹幕数据暂时无法连接，请稍后重试');

    const pack = { room: roomData, highlights: hlData, loadedAt: Date.now() };
    cache.set(range, { at: Date.now(), data: pack });
    return pack;
  }

  function computeFullDayHotWords(pack) {
    const counts = new Map();
    const bump = (raw, weight = 1) => {
      const text = String(raw || '').trim();
      if (!text || text.length < 2) return;
      const norm = text.replace(/\s+/g, ' ').slice(0, 24);
      if (/^[\p{P}\p{S}\s]+$/u.test(norm)) return;
      counts.set(norm, (counts.get(norm) || 0) + weight);
    };

    // 汇总全天所有高光时段提取的热词与样本弹幕
    const hlItems = pack?.highlights?.items || [];
    for (const ev of hlItems) {
      const kws = Array.isArray(ev?.keywords) ? ev.keywords : [];
      for (const kw of kws) {
        if (typeof kw === 'string') bump(kw, Math.max(2, Math.round((Number(ev.count) || 20) / 40)));
        else if (kw && typeof kw === 'object') {
          bump(kw.word || kw.text || kw.term, Math.max(1, Number(kw.count) || 2));
        }
      }
      if (typeof ev?.sample === 'string') bump(ev.sample, 2);
      else if (ev?.sample && typeof ev.sample === 'object') bump(ev.sample.content || ev.sample.text, 2);
    }

    // 补充当日实时弹幕样本
    const recent = pack?.room?.recent_chats || [];
    for (const c of recent) bump(c?.content, 1);

    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 30)
      .map(([text, count]) => ({ text, count }));
  }

  function renderChatters(pack) {
    const list = (pack?.room?.top_chatters || []).slice(0, 5);
    const totalChats = pack?.room?.stats?.chats ?? pack?.room?.stats?.chat_count ?? null;
    const rangeLabel = RANGES.find(r => r.id === curRange)?.label || '今日全天';
    if (!list.length) {
      return `<div class="dm-empty">${rangeLabel}暂时还没有弹幕话痨记录，换个时间段看看吧～</div>`;
    }
    const maxCnt = Math.max(1, Number(list[0]?.count) || 1);
    const header = totalChats != null
      ? `<div class="dm-summary">${rangeLabel}累计弹幕 <b>${fmtNum(totalChats)}</b> 条 · 话痨榜 TOP ${list.length}</div>`
      : `<div class="dm-summary">虎牙 31456621 ${rangeLabel}话痨榜 TOP ${list.length}</div>`;

    return header + '<ol class="dm-rank-list">' + list.map((u, idx) => {
      const rank = idx + 1;
      const medal = rank === 1 ? '🥇' : (rank === 2 ? '🥈' : (rank === 3 ? '🥉' : String(rank)));
      const pct = Math.max(8, Math.round(((Number(u.count) || 0) / maxCnt) * 100));
      const av = u.avatar || '/stars/huashengmi/assets/pet-puppy.webp';
      return `<li class="dm-rank-item${rank <= 3 ? ' is-top' + rank : ''}">` +
        `<span class="dm-rank-no">${medal}</span>` +
        `<img class="dm-rank-av" src="${esc(av)}" alt="" loading="lazy" data-fallback="/stars/huashengmi/assets/pet-puppy.webp">` +
        `<div class="dm-rank-main">` +
          `<div class="dm-rank-row"><strong>${esc(u.nick || '匿名米崽')}</strong><em>${fmtNum(u.count)} 条</em></div>` +
          `<div class="dm-rank-bar"><i style="width:${pct}%"></i></div>` +
        `</div>` +
      `</li>`;
    }).join('') + '</ol>';
  }

  function renderHotWords(pack) {
    const words = computeFullDayHotWords(pack);
    const rangeLabel = RANGES.find(r => r.id === curRange)?.label || '今日全天';
    if (!words.length) {
      return `<div class="dm-empty">${rangeLabel}暂无足够的弹幕热词，可以切到「近 7 天」或「总榜」看看～</div>`;
    }
    const maxCnt = Math.max(1, words[0].count);
    return `<div class="dm-summary">${rangeLabel}直播间弹幕热词榜 🔥</div>` +
      '<div class="dm-word-cloud">' + words.map((w, idx) => {
        const ratio = w.count / maxCnt;
        const tier = ratio >= 0.7 ? 'is-hot' : (ratio >= 0.35 ? 'is-warm' : '');
        return `<span class="dm-word-pill ${tier}"><small>#${idx + 1}</small><b>${esc(w.text)}</b><em>×${w.count}</em></span>`;
      }).join('') + '</div>';
  }

  async function renderCurrent(force = false) {
    if (!bodyEl || !dialogEl) return;
    dialogEl.querySelectorAll('[data-dm-range]').forEach(b => b.classList.toggle('is-on', b.dataset.dmRange === curRange));
    dialogEl.querySelectorAll('[data-dm-tab]').forEach(b => b.classList.toggle('is-on', b.dataset.dmTab === curTab));
    if (statusEl) statusEl.textContent = '正在读取虎牙 31456621 全天弹幕数据…';
    bodyEl.innerHTML = '<div class="dm-loading">🐾 正在整理一整天的弹幕记录…</div>';

    try {
      const pack = await loadRange(curRange, force);
      if (statusEl) {
        const rangeName = RANGES.find(r => r.id === curRange)?.label || '今日全天';
        statusEl.textContent = `虎牙 31456621 · ${rangeName}弹幕榜单`;
      }
      if (curTab === 'chatters') bodyEl.innerHTML = renderChatters(pack);
      else bodyEl.innerHTML = renderHotWords(pack);
    } catch (err) {
      if (statusEl) statusEl.textContent = '数据读取失败';
      bodyEl.innerHTML = `<div class="dm-empty"><p>${esc(err.message || '加载失败')}</p><button type="button" class="st-btn-primary" id="dmRetryBtn">重新加载</button></div>`;
      bodyEl.querySelector('#dmRetryBtn')?.addEventListener('click', () => renderCurrent(true));
    }
  }

  function open(initialRange, initialTab) {
    if (!dialogEl) return;
    if (initialRange && RANGES.some(r => r.id === initialRange)) curRange = initialRange;
    if (initialTab && TABS.some(t => t.id === initialTab)) curTab = initialTab;
    if (!dialogEl.open) dialogEl.showModal();
    renderCurrent(false);
  }

  function init({ toast } = {}) {
    if (typeof toast === 'function') toastFn = toast;
    dialogEl = document.getElementById('danmuBoardDialog');
    if (!dialogEl) return;
    bodyEl = document.getElementById('dmBoardBody');
    statusEl = document.getElementById('dmBoardStatus');

    const rangeHost = document.getElementById('dmRangeTabs');
    if (rangeHost) {
      rangeHost.innerHTML = RANGES.map(r =>
        `<button type="button" class="dm-pill${r.id === curRange ? ' is-on' : ''}" data-dm-range="${r.id}">${r.label}</button>`
      ).join('');
    }
    const tabHost = document.getElementById('dmTypeTabs');
    if (tabHost) {
      tabHost.innerHTML = TABS.map(t =>
        `<button type="button" class="dm-tab${t.id === curTab ? ' is-on' : ''}" data-dm-tab="${t.id}">${t.label}</button>`
      ).join('');
    }

    dialogEl.addEventListener('click', e => {
      if (e.target === dialogEl) {
        const r = dialogEl.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialogEl.close();
        return;
      }
      const rb = e.target.closest('[data-dm-range]');
      if (rb) { curRange = rb.dataset.dmRange; renderCurrent(false); return; }
      const tb = e.target.closest('[data-dm-tab]');
      if (tb) { curTab = tb.dataset.dmTab; renderCurrent(false); return; }
      if (e.target.closest('#dmRefreshBtn')) { renderCurrent(true); toastFn('已刷新最新全天弹幕榜'); }
    });

    document.addEventListener('click', e => {
      const trigger = e.target.closest('[data-open-danmu]');
      if (trigger) open(trigger.dataset.dmRange || undefined, trigger.dataset.dmTab || undefined);
    });
  }

  return { init, open };
})();
