/* 花生米的练舞室 · 花生米翻跳舞台夯拉榜《米的 Yes or Yes》 */
window.HuashengmiTierList = (() => {
  'use strict';

  const TIERS = [
    { id: 'S', name: '夯', sub: '宇宙最强 3500 封神舞台', color: '#ff5a5f', bg: 'rgba(255, 90, 95, .14)' },
    { id: 'A', name: '顶级', sub: '循环十遍都看不够', color: '#ff922b', bg: 'rgba(255, 146, 43, .14)' },
    { id: 'B', name: '人上人', sub: '甜度 200% 闪闪发光', color: '#f5b800', bg: 'rgba(245, 184, 0, .15)' },
    { id: 'C', name: '超可爱', sub: '越看越上头的宝藏舞台', color: '#4dabf7', bg: 'rgba(77, 171, 247, .14)' },
    { id: 'D', name: 'Yes!', sub: '反差萌拉满的快乐源泉', color: '#9775fa', bg: 'rgba(151, 117, 250, .14)' }
  ];

  const STORAGE_MOD = 'tier_yes_or_yes_v1';
  const MAX_CUSTOM_STAGES = 20;

  let dialogEl = null;
  let rowsHost = null;
  let poolHost = null;
  let selectedId = null;
  let draggingId = null;
  let dancePool = [];
  let state = { placements: {}, watched: {}, custom: [] };
  let toastFn = () => {};
  let profile = null;

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function safeUrl(raw) {
    const text = String(raw || '').trim();
    if (!/^https?:\/\//i.test(text)) return '';
    return text;
  }

  function loadState() {
    state = { placements: {}, watched: {}, custom: [] };
    selectedId = null;
    draggingId = null;
    try {
      const saved = profile ? profile.read(STORAGE_MOD, null) : JSON.parse(localStorage.getItem('hm_' + STORAGE_MOD) || 'null');
      if (saved && typeof saved === 'object') {
        state = {
          placements: (saved.placements && typeof saved.placements === 'object') ? Object.assign({}, saved.placements) : {},
          watched: (saved.watched && typeof saved.watched === 'object') ? Object.assign({}, saved.watched) : {},
          custom: Array.isArray(saved.custom) ? saved.custom.filter(x => x && typeof x === 'object' && x.id).slice() : []
        };
      }
    } catch {}
  }

  function saveState() {
    try {
      const ok = profile ? Boolean(profile.write(STORAGE_MOD, state)) : (localStorage.setItem('hm_' + STORAGE_MOD, JSON.stringify(state)), true);
      if (!ok) toastFn('浏览器存储写入失败，本次排榜改动未能保存');
      return ok;
    } catch {
      toastFn('浏览器存储写入失败，本次排榜改动未能保存');
      return false;
    }
  }

  function allItems() {
    const map = new Map();
    for (const it of dancePool) map.set(it.id, it);
    for (const it of state.custom) {
      if (it && it.id && !map.has(it.id)) map.set(it.id, it);
    }
    return [...map.values()];
  }

  function renderCard(item) {
    const isSel = selectedId === item.id;
    const isWatched = Boolean(state.watched[item.id]);
    const isCustom = String(item.id || '').startsWith('custom:');
    const url = safeUrl(item.url);
    return `<div class="tl-card${isSel ? ' is-selected' : ''}${isWatched ? ' is-watched' : ''}" draggable="true" tabindex="0" role="button" aria-pressed="${isSel}" data-tl-card="${esc(item.id)}" title="${esc(item.rawTitle || item.title)}">` +
      `<div class="tl-card-thumb">` +
        `<img src="${esc(item.cover || '/stars/huashengmi/assets/dance-small.webp')}" alt="" loading="lazy" referrerpolicy="no-referrer" data-fallback="/stars/huashengmi/assets/dance-small.webp">` +
        (isWatched ? '<span class="tl-watched-tag">👁️ 已看</span>' : '') +
        (isCustom ? `<button type="button" class="tl-del-btn" data-tl-del="${esc(item.id)}" aria-label="删除自定义舞台 ${esc(item.title)}" title="删除这个自定义舞台">×</button>` : '') +
        (url ? `<a class="tl-watch-btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer" data-tl-watch="${esc(item.id)}" title="新标签打开 B 站看这支舞">▶ 看舞蹈</a>` : '') +
      `</div>` +
      `<div class="tl-card-name">${esc(item.title)}</div>` +
    `</div>`;
  }

  function render() {
    if (!rowsHost || !poolHost) return;
    const items = allItems();
    const byTier = Object.fromEntries(TIERS.map(t => [t.id, []]));
    const pool = [];

    for (const it of items) {
      const tid = state.placements[it.id];
      if (tid && byTier[tid]) byTier[tid].push(it);
      else pool.push(it);
    }

    rowsHost.innerHTML = TIERS.map(t => {
      const cnt = byTier[t.id].length;
      const density = cnt >= 7 ? ' is-dense' : (cnt >= 4 ? ' is-compact' : '');
      return `<div class="tl-row" data-tl-drop="${t.id}" tabindex="0" role="region" aria-label="${t.name}档位（${t.sub}）" style="--tc:${t.color};--tbg:${t.bg}">` +
        `<div class="tl-label" data-tl-drop="${t.id}">` +
          `<strong>${t.name}</strong>` +
          `<span>${t.sub}</span>` +
        `</div>` +
        `<div class="tl-slots${density}" data-tl-drop="${t.id}">` +
          (cnt
            ? byTier[t.id].map(renderCard).join('')
            : `<span class="tl-empty-hint">${selectedId ? '点这里把选中舞台放入「' + t.name + '」' : '从右侧拖拽或点选舞台放入此档'}</span>`) +
        `</div>` +
      `</div>`;
    }).join('');

    poolHost.innerHTML = pool.length
      ? pool.map(renderCard).join('')
      : '<div class="tl-empty-hint">🎉 所有翻跳舞台都已排完啦！快点下方「生成战报 PNG」发群晒图吧～</div>';

    const prog = document.getElementById('tlProgress');
    if (prog) {
      const rankedCount = items.length - pool.length;
      const watchedCount = items.filter(x => state.watched[x.id]).length;
      prog.textContent = `已排 ${rankedCount} / ${items.length} · 已看 ${watchedCount} 支`;
    }
  }

  function moveCard(cardId, tierId) {
    if (!cardId) return;
    if (tierId && TIERS.some(t => t.id === tierId)) {
      state.placements[cardId] = tierId;
    } else {
      delete state.placements[cardId];
    }
    selectedId = null;
    saveState();
    render();
  }

  function loadImageSafe(src) {
    return new Promise(resolve => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  async function exportPosterPng() {
    const items = allItems();
    const byTier = Object.fromEntries(TIERS.map(t => [t.id, []]));
    for (const it of items) {
      const tid = state.placements[it.id];
      if (tid && byTier[tid]) byTier[tid].push(it);
    }

    const totalRanked = Object.values(byTier).reduce((s, arr) => s + arr.length, 0);
    if (!totalRanked) {
      toastFn('先至少排 1 支舞台进榜单再生成战报哦～');
      return;
    }

    toastFn('正在合成《米的 Yes or Yes》高清战报…');

    const W = 1200;
    const pad = 36;
    const labelW = 190;
    const cardW = 148;
    const cardH = 114;
    const gap = 12;
    const cols = Math.floor((W - pad * 2 - labelW - 24) / (cardW + gap));

    const rowHeights = TIERS.map(t => {
      const cnt = Math.max(1, byTier[t.id].length);
      const lines = Math.ceil(cnt / cols);
      return Math.max(134, lines * (cardH + gap) + 20);
    });
    const headerH = 118;
    const footerH = 64;
    const H = headerH + rowHeights.reduce((a, b) => a + b + 12, 0) + footerH + pad;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 奶油暖色背景
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#fffaf0');
    grad.addColorStop(1, '#f8efe2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // 标题区
    ctx.fillStyle = '#3b2416';
    ctx.font = '900 38px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('💃 米的 Yes or Yes', pad, 62);
    ctx.fillStyle = '#7a5943';
    ctx.font = '600 18px "PingFang SC", "Microsoft YaHei", sans-serif';
    const today = profile?.getTodayKey?.() || window.HuashengmiProfile?.getTodayKey?.() || new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    ctx.fillText(`花生米的练舞室（虎牙 31456621）· 已排 ${totalRanked} 支舞台 · ${today}`, pad, 96);

    // 预加载封面图
    const imgCache = new Map();
    await Promise.all(items.map(async it => {
      if (!state.placements[it.id]) return;
      const img = await loadImageSafe(it.cover || '/stars/huashengmi/assets/dance-small.webp');
      if (img) imgCache.set(it.id, img);
    }));

    let y = headerH;
    for (let i = 0; i < TIERS.length; i++) {
      const t = TIERS[i];
      const rh = rowHeights[i];

      // 行底板
      drawRoundRect(ctx, pad, y, W - pad * 2, rh, 18);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = 'rgba(84, 52, 34, 0.14)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 左侧档位色块
      drawRoundRect(ctx, pad, y, labelW, rh, 18);
      ctx.fillStyle = t.color;
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = '900 32px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(t.name, pad + labelW / 2, y + rh / 2 - 4);
      ctx.font = '600 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText(t.sub, pad + labelW / 2, y + rh / 2 + 22);
      ctx.textAlign = 'left';

      const list = byTier[t.id];
      if (!list.length) {
        ctx.fillStyle = '#b9a392';
        ctx.font = '600 16px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText('（空位待定）', pad + labelW + 24, y + rh / 2 + 6);
      } else {
        list.forEach((it, idx) => {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const cx = pad + labelW + 16 + col * (cardW + gap);
          const cy = y + 12 + row * (cardH + gap);

          drawRoundRect(ctx, cx, cy, cardW, cardH, 12);
          ctx.fillStyle = '#fff9f2';
          ctx.fill();
          ctx.strokeStyle = 'rgba(84,52,34,0.16)';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          const img = imgCache.get(it.id);
          if (img) {
            ctx.save();
            drawRoundRect(ctx, cx + 4, cy + 4, cardW - 8, 72, 8);
            ctx.clip();
            const scale = Math.max((cardW - 8) / img.width, 72 / img.height);
            const dw = img.width * scale;
            const dh = img.height * scale;
            ctx.drawImage(img, cx + 4 + ((cardW - 8) - dw) / 2, cy + 4 + (72 - dh) / 2, dw, dh);
            ctx.restore();
          }

          ctx.fillStyle = '#3b2416';
          ctx.font = '700 13px "PingFang SC", "Microsoft YaHei", sans-serif';
          const shortName = String(it.title || '').slice(0, 10) + (String(it.title || '').length > 10 ? '…' : '');
          ctx.fillText(shortName, cx + 8, cy + 98);
        });
      }

      y += rh + 12;
    }

    // 页脚水印
    ctx.fillStyle = '#8b6b54';
    ctx.font = '600 15px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('由「花生米的练舞室」独立站生成 · 快来排你的《米的 Yes or Yes》舞台榜 🐾', pad, H - 24);

    try {
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `花生米-米的YesOrYes夯拉榜-${today}.png`;
      a.click();
      toastFn('🖼️ 战报 PNG 已开始下载，快去发群晒榜吧！');
    } catch {
      toastFn('导出图片受浏览器跨域限制，请直接截图保存榜单～');
    }
  }

  const ENCORE_STORAGE_MOD = 'encore_setlist_v1';
  let getWorksFn = () => [];
  let onSendToWallFn = null;
  let activeMode = 'encore';
  let encoreState = { openId: 'love', midId: '200-percent', encoreId: 'best-part', reason: '', nick: '' };

  function loadEncoreState() {
    encoreState = { openId: 'love', midId: '200-percent', encoreId: 'best-part', reason: '', nick: '' };
    try {
      const saved = profile
        ? profile.read(ENCORE_STORAGE_MOD, null)
        : JSON.parse(localStorage.getItem('hm_' + ENCORE_STORAGE_MOD) || 'null');
      if (saved && typeof saved === 'object') {
        encoreState = {
          openId: String(saved.openId || 'love'),
          midId: String(saved.midId || '200-percent'),
          encoreId: String(saved.encoreId || 'best-part'),
          reason: String(saved.reason || '').slice(0, 120),
          nick: String(saved.nick || '').slice(0, 20)
        };
      }
    } catch {}
  }

  function saveEncoreState() {
    try {
      if (profile) profile.write(ENCORE_STORAGE_MOD, encoreState);
      else localStorage.setItem('hm_' + ENCORE_STORAGE_MOD, JSON.stringify(encoreState));
    } catch {}
  }

  function resolveEncoreWorks() {
    const works = (typeof getWorksFn === 'function' ? getWorksFn() : []) || [];
    if (works.length) return works;
    return [
      { id: 'love', title: '恋爱的条件', typeLabel: '翻跳舞台' },
      { id: 'magnetic', title: 'Magnetic', typeLabel: '翻跳舞台' },
      { id: 'alcohol-free', title: 'Alcohol-Free', typeLabel: '翻跳舞台' },
      { id: 'short-hair', title: '短发', typeLabel: '翻跳舞台' },
      { id: '200-percent', title: '200%', typeLabel: '花生米亲唱' },
      { id: 'best-part', title: 'Best Part', typeLabel: '花生米亲唱' }
    ];
  }

  function renderEncore({ forceSyncInputs = false } = {}) {
    const slotsHost = document.getElementById('encoreSlotsHost');
    const previewEl = document.getElementById('encoreTicketPreview');
    const reasonEl = document.getElementById('encoreReason');
    const nickEl = document.getElementById('encoreNick');
    if (!slotsHost || !previewEl) return;

    const works = resolveEncoreWorks();
    const pick = (id, fallbackIdx) => works.find(w => w.id === id) || works[fallbackIdx % works.length] || works[0];
    const wOpen = pick(encoreState.openId, 0);
    const wMid = pick(encoreState.midId, Math.min(4, works.length - 1));
    const wEncore = pick(encoreState.encoreId, works.length - 1);
    encoreState.openId = wOpen.id;
    encoreState.midId = wMid.id;
    encoreState.encoreId = wEncore.id;

    const slots = [
      { key: 'openId', label: '01 · 开场曲目', val: wOpen.id },
      { key: 'midId', label: '02 · 中场曲目', val: wMid.id },
      { key: 'encoreId', label: '03 · 今晚的返场', val: wEncore.id }
    ];

    slotsHost.innerHTML = slots.map(sl =>
      '<div class="encore-slot">' +
        '<label for="encoreSel-' + sl.key + '">' + sl.label + '</label>' +
        '<select id="encoreSel-' + sl.key + '" data-encore-slot="' + sl.key + '">' +
          works.map(w => '<option value="' + esc(w.id) + '"' + (w.id === sl.val ? ' selected' : '') + '>《' + esc(w.title) + '》 · ' + esc(w.typeLabel || '作品') + '</option>').join('') +
        '</select>' +
      '</div>'
    ).join('');

    if (reasonEl && (forceSyncInputs || document.activeElement !== reasonEl)) reasonEl.value = encoreState.reason;
    if (nickEl && (forceSyncInputs || document.activeElement !== nickEl)) {
      nickEl.value = encoreState.nick || (profile?.getState?.().loggedIn ? profile.getState().shortLabel : '');
    }

    updateEncorePreview();
  }

  function updateEncorePreview() {
    const previewEl = document.getElementById('encoreTicketPreview');
    if (!previewEl) return;
    const works = resolveEncoreWorks();
    const find = id => works.find(w => w.id === id) || works[0];
    const wOpen = find(encoreState.openId);
    const wMid = find(encoreState.midId);
    const wEncore = find(encoreState.encoreId);
    const reason = String(encoreState.reason || '').trim() || '把最想留住的一支作品留到灯光暗下来的时候再听一遍。';
    const nick = String(encoreState.nick || '').trim() || (profile?.getState?.().loggedIn ? profile.getState().shortLabel : '一位米崽');

    previewEl.innerHTML =
      '<div class="etp-top"><span>TONIGHT\'S ENCORE · 练舞室节目单</span><span>ROOM 31456621</span></div>' +
      '<div class="etp-rows">' +
        '<div class="etp-row"><small>01 开场</small><strong>《' + esc(wOpen.title) + '》</strong></div>' +
        '<div class="etp-row"><small>02 中场</small><strong>《' + esc(wMid.title) + '》</strong></div>' +
        '<div class="etp-row"><small>03 返场</small><strong>《' + esc(wEncore.title) + '》</strong></div>' +
      '</div>' +
      '<div class="etp-reason">“' + esc(reason) + '”</div>' +
      '<div class="etp-foot"><span>编排人：' + esc(nick) + '</span><span>花生米的练舞室 · 纪念票根</span></div>';
  }

  function wrapCanvasLines(ctx, text, maxW, maxLines) {
    const chars = Array.from(String(text || ''));
    const lines = [];
    let cur = '';
    for (const ch of chars) {
      if (ch === '\n') { lines.push(cur); cur = ''; if (lines.length >= maxLines) break; continue; }
      const next = cur + ch;
      if (ctx.measureText(next).width > maxW && cur) {
        lines.push(cur);
        cur = ch;
        if (lines.length >= maxLines) break;
      } else {
        cur = next;
      }
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    return lines;
  }

  function exportEncoreTicketPng() {
    const works = resolveEncoreWorks();
    const find = id => works.find(w => w.id === id) || works[0];
    const wOpen = find(encoreState.openId);
    const wMid = find(encoreState.midId);
    const wEncore = find(encoreState.encoreId);
    const reason = String(encoreState.reason || '').trim() || '把最想留住的一支作品留到灯光暗下来的时候再听一遍。';
    const nick = String(encoreState.nick || '').trim() || (profile?.getState?.().loggedIn ? profile.getState().shortLabel : '一位米崽');

    const W = 820, H = 500;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#fffdf8');
    bg.addColorStop(1, '#f8edd7');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(184, 142, 84, 0.58)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, W - 40, H - 40);
    ctx.strokeStyle = 'rgba(184, 142, 84, 0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(28, 28, W - 56, H - 56);

    ctx.fillStyle = '#9b6809';
    ctx.font = '700 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("PEANUT'S DANCE CLUB · TONIGHT'S ENCORE", 54, 68);
    ctx.textAlign = 'right';
    ctx.fillText('HUYA 31456621', W - 54, 68);
    ctx.textAlign = 'left';

    ctx.strokeStyle = 'rgba(184, 142, 84, 0.36)';
    ctx.beginPath();
    ctx.moveTo(54, 84);
    ctx.lineTo(W - 54, 84);
    ctx.stroke();

    ctx.fillStyle = '#3f210e';
    ctx.font = '800 26px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('今晚的返场节目单', 54, 126);

    const rows = [
      ['01 开场', `《${wOpen.title}》`, wOpen.typeLabel || ''],
      ['02 中场', `《${wMid.title}》`, wMid.typeLabel || ''],
      ['03 返场', `《${wEncore.title}》`, wEncore.typeLabel || '']
    ];
    rows.forEach((r, i) => {
      const y = 176 + i * 44;
      ctx.fillStyle = '#9b6809';
      ctx.font = '700 14px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(r[0], 54, y);
      ctx.fillStyle = '#3f210e';
      ctx.font = '800 20px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(r[1], 144, y);
      ctx.fillStyle = '#8b6a52';
      ctx.font = '600 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(r[2], W - 54, y);
      ctx.textAlign = 'left';
    });

    ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
    ctx.fillRect(54, 304, W - 108, 108);
    ctx.fillStyle = '#d99b26';
    ctx.fillRect(54, 304, 4, 108);

    ctx.fillStyle = '#4a2611';
    ctx.font = '500 17px "PingFang SC", "Microsoft YaHei", serif';
    const lines = wrapCanvasLines(ctx, '“' + reason + '”', W - 148, 3);
    lines.forEach((ln, idx) => ctx.fillText(ln, 76, 338 + idx * 29));

    ctx.strokeStyle = 'rgba(184, 142, 84, 0.4)';
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(54, H - 64);
    ctx.lineTo(W - 54, H - 64);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#7c5e4a';
    ctx.font = '600 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('编排人：' + nick, 54, H - 38);
    ctx.textAlign = 'right';
    ctx.fillText('花生米的练舞室 · 纪念演出票根', W - 54, H - 38);
    ctx.textAlign = 'left';

    try {
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = 'peanut-encore-ticket.png';
      a.click();
      toastFn('已保存「今晚的返场」演出票根 PNG');
    } catch {
      toastFn('导出票根图片失败，请直接截图保存');
    }
  }

  function setMode(mode) {
    activeMode = mode === 'tier' ? 'tier' : 'encore';
    const encoreView = document.getElementById('tlEncoreView');
    const tierView = document.getElementById('tlTierView');
    if (encoreView) encoreView.hidden = activeMode !== 'encore';
    if (tierView) tierView.hidden = activeMode !== 'tier';
    document.querySelectorAll('#tlModeSwitch [data-tl-mode]').forEach(btn => {
      const on = btn.dataset.tlMode === activeMode;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-selected', String(on));
    });
    if (activeMode === 'encore') renderEncore();
    else render();
  }

  function setDancePool(items) {
    dancePool = Array.isArray(items) ? items : [];
    if (dialogEl?.open && activeMode === 'tier') render();
  }

  function open(mode = 'encore', preselectEncoreId = '') {
    if (!dialogEl) return;
    if (preselectEncoreId) {
      encoreState.encoreId = preselectEncoreId;
      saveEncoreState();
    }
    if (!dialogEl.open) dialogEl.showModal();
    setMode(mode);
  }

  function init({ toast, profile: prof, getWorks, onSendToWall } = {}) {
    if (typeof toast === 'function') toastFn = toast;
    if (typeof getWorks === 'function') getWorksFn = getWorks;
    if (typeof onSendToWall === 'function') onSendToWallFn = onSendToWall;
    profile = prof || window.HuashengmiProfile || null;
    loadState();
    loadEncoreState();

    profile?.onChange?.((snap, reason) => {
      if (reason === 'identity' || reason === 'import') {
        loadState();
        loadEncoreState();
        if (dialogEl?.open) {
          if (activeMode === 'encore') renderEncore({ forceSyncInputs: true });
          else render();
        }
      }
    });

    dialogEl = document.getElementById('tierListDialog');
    if (!dialogEl) return;
    rowsHost = document.getElementById('tlRowsHost');
    poolHost = document.getElementById('tlPoolHost');

    dialogEl.addEventListener('change', e => {
      const sel = e.target.closest('[data-encore-slot]');
      if (!sel) return;
      const key = sel.dataset.encoreSlot;
      if (key && Object.hasOwn(encoreState, key)) {
        encoreState[key] = sel.value;
        saveEncoreState();
        updateEncorePreview();
      }
    });

    dialogEl.addEventListener('input', e => {
      if (e.target?.id === 'encoreReason') {
        encoreState.reason = e.target.value.slice(0, 120);
        saveEncoreState();
        updateEncorePreview();
      }
      if (e.target?.id === 'encoreNick') {
        encoreState.nick = e.target.value.slice(0, 20);
        saveEncoreState();
        updateEncorePreview();
      }
    });

    // 点击交互（模式切换、返场导出、看舞蹈标记、选中、快捷排入、点击档位放入）
    dialogEl.addEventListener('click', e => {
      if (e.target === dialogEl) {
        const r = dialogEl.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialogEl.close();
        return;
      }

      const modeBtn = e.target.closest('[data-tl-mode]');
      if (modeBtn) {
        setMode(modeBtn.dataset.tlMode);
        return;
      }

      if (e.target.closest('#encoreExportBtn')) {
        exportEncoreTicketPng();
        return;
      }

      if (e.target.closest('#encoreToLetterBtn')) {
        const works = resolveEncoreWorks();
        const wEncore = works.find(w => w.id === encoreState.encoreId) || works[works.length - 1];
        const reason = String(encoreState.reason || '').trim();
        const nick = String(encoreState.nick || '').trim();
        const content = wEncore
          ? (`《${wEncore.title}》` + (reason ? (' ' + reason) : ' 想把这支作品留给今晚的返场。'))
          : reason;
        dialogEl.close();
        if (onSendToWallFn) {
          onSendToWallFn({ nick, content, workId: wEncore?.id || '' });
        }
        return;
      }

      const delBtn = e.target.closest('[data-tl-del]');
      if (delBtn) {
        e.stopPropagation();
        const id = delBtn.dataset.tlDel;
        state.custom = state.custom.filter(x => x.id !== id);
        delete state.placements[id];
        delete state.watched[id];
        if (selectedId === id) selectedId = null;
        saveState();
        render();
        toastFn('已删除该自定义舞台');
        return;
      }

      const watchLink = e.target.closest('[data-tl-watch]');
      if (watchLink) {
        const id = watchLink.dataset.tlWatch;
        state.watched[id] = Date.now();
        saveState();
        // 延后刷新，确保新标签正常打开
        setTimeout(() => render(), 60);
        return;
      }

      const quickBtn = e.target.closest('[data-tl-move]');
      if (quickBtn) {
        e.stopPropagation();
        moveCard(quickBtn.dataset.tlMove, quickBtn.dataset.tlTier);
        return;
      }

      const cardEl = e.target.closest('[data-tl-card]');
      if (cardEl) {
        const id = cardEl.dataset.tlCard;
        selectedId = selectedId === id ? null : id;
        render();
        return;
      }

      const dropEl = e.target.closest('[data-tl-drop]');
      if (dropEl && selectedId) {
        moveCard(selectedId, dropEl.dataset.tlDrop);
        return;
      }

      if (e.target.closest('#tlPoolHost') && selectedId && state.placements[selectedId]) {
        moveCard(selectedId, '');
        return;
      }

      if (e.target.closest('#tlResetBtn')) {
        state.placements = {};
        selectedId = null;
        saveState();
        render();
        toastFn('已重置榜单，重新开排！');
        return;
      }

      if (e.target.closest('#tlExportBtn')) {
        exportPosterPng();
        return;
      }

      if (e.target.closest('#tlAddToggle')) {
        const f = document.getElementById('tlAddForm');
        if (f) f.hidden = !f.hidden;
      }
    });

    // 键盘排榜操作（回车/空格选中卡片，1-5 或 S/A/B/C/D 放入档位，0/Backspace 放回待排池）
    dialogEl.addEventListener('keydown', e => {
      if (e.target.closest('input, textarea, select')) return;
      const cardEl = e.target.closest('[data-tl-card]');
      if (cardEl && (e.key === 'Enter' || e.key === ' ') && !e.target.closest('a, button')) {
        e.preventDefault();
        const id = cardEl.dataset.tlCard;
        selectedId = selectedId === id ? null : id;
        render();
        return;
      }
      const rowEl = e.target.closest('.tl-row[data-tl-drop]');
      if (rowEl && selectedId && (e.key === 'Enter' || e.key === ' ') && !e.target.closest('[data-tl-card], a, button')) {
        e.preventDefault();
        moveCard(selectedId, rowEl.dataset.tlDrop);
        return;
      }
      if (!selectedId) return;
      const keyMap = { '1': 'S', s: 'S', '2': 'A', a: 'A', '3': 'B', b: 'B', '4': 'C', c: 'C', '5': 'D', d: 'D' };
      const mapped = keyMap[String(e.key || '').toLowerCase()];
      if (mapped) {
        e.preventDefault();
        moveCard(selectedId, mapped);
      } else if (e.key === '0' || e.key === 'Backspace') {
        e.preventDefault();
        moveCard(selectedId, '');
      } else if (e.key === 'Escape') {
        selectedId = null;
        render();
      }
    });

    // 桌面端原生拖拽
    dialogEl.addEventListener('dragstart', e => {
      const cardEl = e.target.closest('[data-tl-card]');
      if (!cardEl) return;
      draggingId = cardEl.dataset.tlCard;
      cardEl.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', draggingId); } catch {}
    });

    dialogEl.addEventListener('dragend', () => {
      draggingId = null;
      dialogEl.querySelectorAll('.is-dragging, .is-over').forEach(el => el.classList.remove('is-dragging', 'is-over'));
    });

    dialogEl.addEventListener('dragover', e => {
      const dropEl = e.target.closest('[data-tl-drop], #tlPoolHost');
      if (!dropEl || !draggingId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const row = dropEl.closest('.tl-row') || dropEl;
      dialogEl.querySelectorAll('.is-over').forEach(el => { if (el !== row) el.classList.remove('is-over'); });
      row.classList.add('is-over');
    });

    dialogEl.addEventListener('drop', e => {
      const dropEl = e.target.closest('[data-tl-drop], #tlPoolHost');
      if (!dropEl || !draggingId) return;
      e.preventDefault();
      const targetTier = dropEl.id === 'tlPoolHost' ? '' : (dropEl.dataset.tlDrop || '');
      moveCard(draggingId, targetTier);
      draggingId = null;
    });

    // 自定义添加舞台
    const addForm = document.getElementById('tlAddForm');
    addForm?.addEventListener('submit', e => {
      e.preventDefault();
      if (state.custom.length >= MAX_CUSTOM_STAGES) {
        toastFn(`自定义舞台已达上限（最多 ${MAX_CUSTOM_STAGES} 项），请先点卡片右上角「×」删除不需要的自定义舞台后再新增`);
        return;
      }
      const fd = new FormData(addForm);
      const title = String(fd.get('title') || '').trim().slice(0, 32);
      const url = safeUrl(fd.get('url'));
      if (!title) { toastFn('请填写舞台名称'); return; }
      state.custom.push({
        id: 'custom:' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
        title,
        rawTitle: title,
        url,
        cover: '/stars/huashengmi/assets/dance-small.webp',
        date: '自定义舞台'
      });
      if (!saveState()) {
        state.custom.pop();
        return;
      }
      addForm.reset();
      addForm.hidden = true;
      render();
      toastFn(`已把「${title}」加入待排池！（当前自定义 ${state.custom.length}/${MAX_CUSTOM_STAGES}）`);
    });

    document.addEventListener('click', e => {
      const encBtn = e.target.closest('[data-open-encore]');
      if (encBtn) {
        open('encore', encBtn.dataset.openEncore || '');
        return;
      }
      if (e.target.closest('[data-open-tier]')) open('tier');
    });
  }

  return { init, open, setDancePool };
})();
