/* 花生米的练舞室 · 虎牙直播间 31456621 弹幕榜单（话痨榜 TOP 5 + 弹幕热词榜） */
window.HuashengmiDanmuBoard = (() => {
  'use strict';

  const ROOM_ID = '31456621';
  const RANGES = [
    { id: 'today', label: '今日' },
    { id: 'yesterday', label: '昨日' },
    { id: '7d', label: '近 7 天' },
    { id: '30d', label: '近 30 天' }
  ];

  const TABS = [
    { id: 'chatters', label: '🏆 话痨榜 TOP 5' },
    { id: 'words', label: '💬 弹幕热词榜' }
  ];

  const HOT_WORD_CFG = {
    DEFAULT_KW_SCORE: 2,
    WINDOW_BONUS: 3,
    MIN_EVIDENCE: 2,
    COLOR_MIN_SCORE: 3,
    TOP_HOT_RANK: 5,
    TOP_WARM_RANK: 12,
    MAX_WORDS: 30,
    MAX_DISPLAY_CHARS: 24,
    OVERLAP_MS: 60000,
    MAX_RECENT_PER_UID: 2
  };

  const cache = new Map();
  const CACHE_TTL = 45 * 1000;

  let curRange = 'today';
  let curTab = 'chatters';
  let reqSeq = 0;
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

  function parseValidMs(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
    if (typeof raw === 'string' && raw.trim() && /^\d+$/.test(raw.trim())) {
      const n = Number(raw.trim());
      if (Number.isFinite(n) && n > 0) return n;
    }
    return null;
  }

  function isVisibleUid(raw) {
    if (raw == null) return false;
    const s = String(raw).trim();
    if (!s || s === '0') return false;
    if (/^(?:anon|anonymous|guest|null|undefined)$/i.test(s)) return false;
    if (s.includes('*')) return false;
    return true;
  }

  function normalizeRangeId(raw) {
    const r = String(raw || '').trim().toLowerCase();
    if (r === 'all') return '30d';
    if (RANGES.some(item => item.id === r)) return r;
    return null;
  }

  /**
   * 统一统计键规范化（前端独立实现，对齐 rollup.mjs 并保留有意思的纯表情/趣味标点）：
   * 1. Unicode NFKC + 清理零宽字符与变体选择符
   * 2. 含文字或数字时：按 rollup.mjs 清理标点与空白，折叠连续 3+ 相同字符（6 保留 3 个），至少 2 码点
   * 3. 纯表情或趣味标点（如 ???、!!!、...、😂、🧻💧、🐾）保留并做合理归一化；单个无意义标点过滤
   * 4. 返回 { key, text }，不在此处截断，仅在渲染时按 24 码点截断
   */
  function normalizeHotWordToken(raw) {
    if (typeof raw !== 'string') return null;
    let s = raw.normalize('NFKC').trim();
    if (!s) return null;
    s = s.replace(/[\uA980-\uA9DF\u200B-\u200F\u2060\uFE0E\uFE0F]/g, '').trim();
    if (!s) return null;

    // 情况 A：含文字或数字（中文、英文、韩文、666/520 等）
    if (/[\p{L}\p{N}]/u.test(s)) {
      let cleaned = s.replace(/[\s~～!！?？.,。，、;；:：'"“”‘’()（）\[\]【】<>《》\-—_+=/\\|]+/g, ' ').trim();
      if (!cleaned) return null;
      cleaned = cleaned.replace(/(.)\1{2,}/gu, (m, ch) => (ch === '6' ? '666' : ch + ch));
      const cpLen = Array.from(cleaned).length;
      if (cpLen < 2) return null;
      return { key: cleaned.toLowerCase(), text: cleaned };
    }

    // 情况 B：纯表情（保留有趣的表情串，连续 3+ 相同表情折叠为 2 个）
    const compact = s.replace(/\s+/g, '');
    if (/\p{Extended_Pictographic}/u.test(compact)) {
      const folded = compact.replace(/(\p{Extended_Pictographic})\1{2,}/gu, '$1$1');
      if (!folded) return null;
      return { key: 'emoji:' + folded, text: folded };
    }

    // 情况 C：有意思的纯标点/符号组合（??? / !!! / ... / ?! / 颜文字），过滤单字符无意义标点
    const cpLen = Array.from(compact).length;
    if (cpLen < 2) return null;
    if (/^[?？]{2,}$/.test(compact)) return { key: 'sym:???', text: '???' };
    if (/^[!！]{2,}$/.test(compact)) return { key: 'sym:!!!', text: '!!!' };
    if (/^[.。…]{2,}$/.test(compact)) return { key: 'sym:...', text: '...' };
    if (/^[?？!！]{2,}$/.test(compact)) return { key: 'sym:?!', text: '?!' };
    // 颜文字（至少含 2 种不同符号，如 >_<、^_^、T_T 等）
    if (new Set(Array.from(compact)).size >= 2 && cpLen <= 12) {
      return { key: 'sym:' + compact, text: compact };
    }
    return null;
  }

  function parseKeywordScore(kw) {
    if (typeof kw === 'string') {
      return { raw: kw, score: HOT_WORD_CFG.DEFAULT_KW_SCORE };
    }
    if (!kw || typeof kw !== 'object') return null;
    const raw = kw.text ?? kw.word ?? kw.term;
    if (typeof raw !== 'string' || !raw.trim()) return null;

    if (kw.count === undefined || kw.count === null || kw.count === '') {
      return { raw, score: HOT_WORD_CFG.DEFAULT_KW_SCORE };
    }
    const n = typeof kw.count === 'number' ? kw.count : (typeof kw.count === 'string' && /^\d+$/.test(kw.count.trim()) ? Number(kw.count.trim()) : NaN);
    if (!Number.isInteger(n) || n <= 0) return null;
    return { raw, score: n };
  }

  function resolveEventKey(ev) {
    if (!ev || typeof ev !== 'object') return null;
    if (ev.id != null && String(ev.id).trim() !== '') {
      return 'id:' + String(ev.id).trim();
    }
    const room = ev.room_id != null && String(ev.room_id).trim() !== '' ? String(ev.room_id).trim() : ROOM_ID;
    const ts = parseValidMs(ev.ts);
    if (ts != null) return `ts:${room}:${ts}`;
    return null;
  }

  function computeHotWords(pack) {
    const entries = new Map();
    const getEntry = (norm) => {
      let e = entries.get(norm.key);
      if (!e) {
        e = {
          key: norm.key,
          text: norm.text,
          kByEvent: new Map(),
          anonK: 0,
          eventTimes: [],
          r: 0,
          uidCounts: new Map()
        };
        entries.set(norm.key, e);
      }
      return e;
    };

    // 1. 高光关键词：按事件去重、同事件同词取最大次数、不计 sample
    const hlItems = Array.isArray(pack?.highlights?.items) ? pack.highlights.items : [];
    for (const ev of hlItems) {
      if (!ev || typeof ev !== 'object') continue;
      const evKey = resolveEventKey(ev);
      const evTs = parseValidMs(ev.ts);
      const kws = Array.isArray(ev.keywords) ? ev.keywords : [];

      for (const kw of kws) {
        const parsed = parseKeywordScore(kw);
        if (!parsed) continue;
        const norm = normalizeHotWordToken(parsed.raw);
        if (!norm) continue;
        const entry = getEntry(norm);

        if (evKey) {
          const prev = entry.kByEvent.get(evKey) || 0;
          if (parsed.score > prev) entry.kByEvent.set(evKey, parsed.score);
        } else {
          entry.anonK += parsed.score;
        }
        if (evTs != null && !entry.eventTimes.includes(evTs)) {
          entry.eventTimes.push(evTs);
        }
      }
    }

    // 2. 近期弹幕：按 1) 非空 ID 去重 -> 2) 同词 60s 窗口排重 -> 3) 可见 UID 单词最多 2 分
    const recent = Array.isArray(pack?.room?.recent_chats) ? pack.room.recent_chats : [];
    const seenChatIds = new Set();

    for (const chat of recent) {
      if (!chat || typeof chat !== 'object') continue;
      const rawId = chat.id != null ? String(chat.id).trim() : '';
      if (rawId) {
        if (seenChatIds.has(rawId)) continue;
        seenChatIds.add(rawId);
      }

      const norm = normalizeHotWordToken(chat.content);
      if (!norm) continue;
      const entry = getEntry(norm);

      const chatTs = parseValidMs(chat.ts);
      if (chatTs != null && entry.eventTimes.length) {
        const overlapped = entry.eventTimes.some(evTs => Math.abs(chatTs - evTs) <= HOT_WORD_CFG.OVERLAP_MS);
        if (overlapped) continue;
      }

      if (isVisibleUid(chat.uid)) {
        const uidKey = String(chat.uid).trim();
        const used = entry.uidCounts.get(uidKey) || 0;
        if (used >= HOT_WORD_CFG.MAX_RECENT_PER_UID) continue;
        entry.uidCounts.set(uidKey, used + 1);
      }

      entry.r += 1;
    }

    // 3. 汇总 K、W、R 并筛选排序
    const results = [];
    for (const e of entries.values()) {
      let K = e.anonK;
      for (const v of e.kByEvent.values()) K += v;
      const W = e.kByEvent.size;
      const R = e.r;
      const evidence = K + R;
      if (evidence < HOT_WORD_CFG.MIN_EVIDENCE) continue;
      const score = evidence + HOT_WORD_CFG.WINDOW_BONUS * Math.max(0, W - 1);
      results.push({ key: e.key, text: e.text, score, K, W, R, evidence });
    }

    results.sort((a, b) =>
      (b.score - a.score) ||
      (b.W - a.W) ||
      (b.K - a.K) ||
      (a.key < b.key ? -1 : (a.key > b.key ? 1 : 0))
    );

    return results.slice(0, HOT_WORD_CFG.MAX_WORDS);
  }

  function truncateCodePoints(text, maxLen) {
    const chars = Array.from(String(text || ''));
    if (chars.length <= maxLen) return { shown: text, truncated: false };
    return { shown: chars.slice(0, maxLen).join('') + '…', truncated: true };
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

  async function fetchHighlights(range, force = false) {
    if (!force) {
      const cached = cache.get(range);
      if (cached && (Date.now() - cached.at < CACHE_TTL) && cached.data?.highlightsOk) {
        return { ok: true, items: Array.isArray(cached.data.highlights?.items) ? cached.data.highlights.items : [] };
      }
    }
    try {
      const data = await fetchJson(`/api/highlights?room=${ROOM_ID}&range=${encodeURIComponent(range)}&limit=40&sort=peak`);
      if (data && typeof data === 'object') {
        return { ok: true, items: Array.isArray(data.items) ? data.items : [] };
      }
      return { ok: false, items: [] };
    } catch {
      return { ok: false, items: [] };
    }
  }

  async function loadRange(range, force = false) {
    const hit = cache.get(range);
    if (!force && hit && (Date.now() - hit.at < CACHE_TTL)) return hit.data;

    const hlRanges = (range === '7d' || range === '30d') ? [range, 'today', 'yesterday'] : [range];
    const [roomRes, ...hlResults] = await Promise.all([
      fetchJson(`/api/room/${ROOM_ID}?range=${encodeURIComponent(range)}`).then(
        v => ({ ok: Boolean(v && typeof v === 'object'), value: v }),
        () => ({ ok: false, value: null })
      ),
      ...hlRanges.map(r => fetchHighlights(r, force))
    ]);

    const roomOk = roomRes.ok;
    const primaryHighlightOk = Boolean(hlResults[0]?.ok);
    const fallbackHighlightOk = hlResults.slice(1).some(r => r.ok);
    const allHighlightsOk = hlResults.every(r => r.ok);
    const highlightsOk = hlResults.some(r => r.ok);
    const hlStatus = {};
    hlRanges.forEach((r, idx) => { hlStatus[r] = Boolean(hlResults[idx]?.ok); });
    const mergedItems = [];
    for (const r of hlResults) {
      if (r.ok && Array.isArray(r.items)) mergedItems.push(...r.items);
    }

    const pack = {
      range,
      room: roomOk ? roomRes.value : null,
      highlights: highlightsOk ? { items: mergedItems } : null,
      roomOk,
      highlightsOk,
      primaryHighlightOk,
      fallbackHighlightOk,
      allHighlightsOk,
      hlStatus,
      loadedAt: Date.now()
    };

    if (roomOk && allHighlightsOk) {
      cache.set(range, { at: Date.now(), data: pack });
    }
    return pack;
  }

  function renderChatters(pack, rangeLabel) {
    if (!pack.roomOk) {
      return '<div class="dm-empty"><p>话痨榜数据暂时无法加载，请稍后重试</p><button type="button" class="st-btn-primary" id="dmRetryBtn">重新加载</button></div>';
    }
    const list = (Array.isArray(pack.room?.top_chatters) ? pack.room.top_chatters : []).slice(0, 5);
    const totalChats = pack.room?.stats?.chats ?? pack.room?.stats?.chat_count ?? null;
    if (!list.length) {
      return `<div class="dm-empty">${esc(rangeLabel)}暂时还没有弹幕话痨记录，换个时间段看看吧～</div>`;
    }
    const maxCnt = Math.max(1, Number(list[0]?.count) || 1);
    const header = totalChats != null
      ? `<div class="dm-summary">${esc(rangeLabel)}累计弹幕 <b>${fmtNum(totalChats)}</b> 条 · 话痨榜 TOP ${list.length}</div>`
      : `<div class="dm-summary">虎牙 31456621 ${esc(rangeLabel)}话痨榜 TOP ${list.length}</div>`;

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

  function renderHotWords(pack, rangeLabel) {
    if (!pack.roomOk && !pack.highlightsOk) {
      return '<div class="dm-empty"><p>弹幕热词数据暂时无法加载，请稍后重试</p><button type="button" class="st-btn-primary" id="dmRetryBtn">重新加载</button></div>';
    }

    const hlItems = Array.isArray(pack.highlights?.items) ? pack.highlights.items : [];
    const sourceNotes = [];
    let hasPartialFail = false;
    if (!pack.primaryHighlightOk) {
      hasPartialFail = true;
      if (pack.range === '7d' || pack.range === '30d') {
        sourceNotes.push(pack.fallbackHighlightOk
          ? `${rangeLabel}高光不可用，当前只显示近期样本`
          : `${rangeLabel}高光不可用，当前仅依据近期弹幕样本`);
      } else {
        sourceNotes.push('高光数据暂不可用，当前仅依据近期弹幕样本');
      }
    } else if (!pack.allHighlightsOk) {
      hasPartialFail = true;
      sourceNotes.push('部分补充高光样本暂不可用，当前显示已加载时段');
    }
    if (!pack.roomOk) {
      hasPartialFail = true;
      sourceNotes.push('近期弹幕暂不可用，当前仅依据高光关键词');
    } else if (pack.primaryHighlightOk && !hlItems.length) {
      sourceNotes.push('所选时段暂无高光记录，当前仅依据近期样本');
    }

    const words = computeHotWords(pack);
    const retryInline = hasPartialFail ? ' <button type="button" class="st-btn-soft" id="dmRetryBtn" style="margin-left:6px;padding:2px 8px;font-size:11.5px">重试缺失项</button>' : '';
    const noteHtml = sourceNotes.length
      ? `<div class="dm-source-note">⚠️ ${esc(sourceNotes.join('；'))}${retryInline}</div>`
      : '';

    if (!words.length) {
      return `${noteHtml}<div class="dm-empty">这个时段还没有重复出现的热词，换个时间段看看吧～</div>`;
    }

    const displayTitle = (!pack.primaryHighlightOk && (pack.range === '7d' || pack.range === '30d'))
      ? `${rangeLabel}（近期样本）· 弹幕热词榜`
      : `${rangeLabel} · 弹幕热词榜`;
    const summaryHtml =
      `<div class="dm-summary">` +
        `<strong>${esc(displayTitle)}</strong>` +
        `<span class="dm-summary-sub">根据高光关键词和该时段最后一批弹幕估算，分值仅表示相对热度</span>` +
      `</div>` +
      noteHtml;

    return summaryHtml + '<div class="dm-word-cloud">' + words.map((w, idx) => {
      const rank = idx + 1;
      const colored = w.score >= HOT_WORD_CFG.COLOR_MIN_SCORE;
      let tier = '';
      if (colored) {
        if (rank <= HOT_WORD_CFG.TOP_HOT_RANK) tier = 'is-hot';
        else if (rank <= HOT_WORD_CFG.TOP_WARM_RANK) tier = 'is-warm';
      }
      const { shown, truncated } = truncateCodePoints(w.text, HOT_WORD_CFG.MAX_DISPLAY_CHARS);
      const fire = (rank === 1 && colored) ? '🔥 ' : '';
      const titleAttr = truncated ? ` title="${esc(w.text)}"` : '';
      return `<span class="dm-word-pill ${tier}"${titleAttr}>` +
        `<small>#${rank}</small>` +
        `<b>${fire}${esc(shown)}</b>` +
        `<em>· ${w.score} 热度</em>` +
      `</span>`;
    }).join('') + '</div>';
  }

  async function renderCurrent(force = false, fromManualRefresh = false) {
    if (!bodyEl || !dialogEl) return;
    const mySeq = ++reqSeq;
    const activeRange = curRange;
    const activeTab = curTab;
    const rangeLabel = RANGES.find(r => r.id === activeRange)?.label || '今日';

    dialogEl.querySelectorAll('[data-dm-range]').forEach(b => {
      const on = b.dataset.dmRange === activeRange;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    dialogEl.querySelectorAll('[data-dm-tab]').forEach(b => {
      const on = b.dataset.dmTab === activeTab;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    if (statusEl) statusEl.textContent = `正在读取虎牙 31456621 ${rangeLabel}弹幕数据…`;
    bodyEl.innerHTML = '<div class="dm-loading">🐾 正在整理所选时段的弹幕记录…</div>';

    try {
      const pack = await loadRange(activeRange, force);
      if (mySeq !== reqSeq) return;

      const failedForTab = activeTab === 'chatters' ? !pack.roomOk : (!pack.roomOk && !pack.highlightsOk);
      const partialFail = activeTab === 'hotwords' && !failedForTab && (!pack.roomOk || !pack.primaryHighlightOk || !pack.allHighlightsOk);
      if (statusEl) {
        if (failedForTab) {
          statusEl.textContent = `虎牙 31456621 · ${rangeLabel}数据读取失败`;
        } else if (activeTab === 'hotwords' && !pack.primaryHighlightOk && (activeRange === '7d' || activeRange === '30d')) {
          statusEl.textContent = `虎牙 31456621 · ${rangeLabel}高光不可用（当前为近期样本）`;
        } else {
          statusEl.textContent = `虎牙 31456621 · ${rangeLabel}弹幕榜单`;
        }
      }
      bodyEl.innerHTML = activeTab === 'chatters'
        ? renderChatters(pack, rangeLabel)
        : renderHotWords(pack, rangeLabel);

      bodyEl.querySelector('#dmRetryBtn')?.addEventListener('click', () => renderCurrent(true, true));

      if (fromManualRefresh) {
        if (failedForTab) toastFn('刷新失败，请稍后重试');
        else if (partialFail) toastFn(`${rangeLabel}部分数据暂不可用，已显示可用样本`);
        else toastFn(`已刷新${rangeLabel}弹幕榜单`);
      }
    } catch (err) {
      if (mySeq !== reqSeq) return;
      if (statusEl) statusEl.textContent = '数据读取失败';
      bodyEl.innerHTML = `<div class="dm-empty"><p>${esc(err.message || '加载失败')}</p><button type="button" class="st-btn-primary" id="dmRetryBtn">重新加载</button></div>`;
      bodyEl.querySelector('#dmRetryBtn')?.addEventListener('click', () => renderCurrent(true, true));
      if (fromManualRefresh) toastFn('刷新失败，请稍后重试');
    }
  }

  function open(initialRange, initialTab) {
    if (!dialogEl) return;
    const mapped = normalizeRangeId(initialRange);
    if (mapped) curRange = mapped;
    if (initialTab && TABS.some(t => t.id === initialTab)) curTab = initialTab;
    if (!dialogEl.open) dialogEl.showModal();
    renderCurrent(false, false);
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
        `<button type="button" class="dm-pill${r.id === curRange ? ' is-on' : ''}" data-dm-range="${r.id}" aria-pressed="${r.id === curRange}">${r.label}</button>`
      ).join('');
    }
    const tabHost = document.getElementById('dmTypeTabs');
    if (tabHost) {
      tabHost.innerHTML = TABS.map(t =>
        `<button type="button" role="tab" aria-selected="${t.id === curTab}" tabindex="${t.id === curTab ? 0 : -1}" class="dm-tab${t.id === curTab ? ' is-on' : ''}" data-dm-tab="${t.id}">${t.label}</button>`
      ).join('');
      tabHost.addEventListener('keydown', e => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
        const tabs = [...tabHost.querySelectorAll('[role="tab"]')];
        const idx = tabs.indexOf(document.activeElement);
        if (idx < 0 || !tabs.length) return;
        e.preventDefault();
        let nextIdx = idx;
        if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = tabs.length - 1;
        tabs[nextIdx].focus();
        tabs[nextIdx].click();
      });
    }

    dialogEl.addEventListener('click', e => {
      if (e.target === dialogEl) {
        const r = dialogEl.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialogEl.close();
        return;
      }
      const rb = e.target.closest('[data-dm-range]');
      if (rb) {
        const mapped = normalizeRangeId(rb.dataset.dmRange);
        if (mapped) curRange = mapped;
        renderCurrent(false, false);
        return;
      }
      const tb = e.target.closest('[data-dm-tab]');
      if (tb) {
        curTab = tb.dataset.dmTab;
        renderCurrent(false, false);
        return;
      }
      if (e.target.closest('#dmRefreshBtn')) {
        renderCurrent(true, true);
      }
    });

    document.addEventListener('click', e => {
      const trigger = e.target.closest('[data-open-danmu]');
      if (trigger) open(trigger.dataset.dmRange || undefined, trigger.dataset.dmTab || undefined);
    });
  }

  return {
    init,
    open,
    computeHotWords,
    normalizeHotWordToken,
    normalizeRangeId,
    HOT_WORD_CFG,
    RANGES
  };
})();
