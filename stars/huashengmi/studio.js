/* 花生米的练舞室 · 互动工坊调度核心（按需懒加载 咕卡工坊 / 3D镭射小卡机 / 原声语音盒） */
window.HuashengmiStudio = (() => {
  'use strict';

  const CARDS_KEY = 'hm_holo_cards_v3';
  const WISH_KEY = 'hm_holo_wish_v4';
  const studioScriptSrc = document.currentScript?.src
    || document.querySelector('script[src*="/stars/huashengmi/studio.js"]')?.src
    || '';
  const verMatch = studioScriptSrc.match(/[?&]v=([^&#]+)/);
  const verQuery = verMatch ? ('?v=' + encodeURIComponent(decodeURIComponent(verMatch[1]))) : '';
  const MODULE_URLS = {
    diy: '/stars/huashengmi/studio-diy.js' + verQuery,
    cardsPlus: '/stars/huashengmi/cards-plus.js' + verQuery,
    cards: '/stars/huashengmi/studio-cards.js' + verQuery,
    voice: '/stars/huashengmi/studio-voice.js' + verQuery
  };

  let notifyToast = () => {};
  let playApi = null;
  let cfg = {};
  let initialized = false;

  let lastGalleryItems = null;
  let lastStickerItems = null;
  let lastApprovedVoices = null;

  const factories = Object.create(null);
  const instances = Object.create(null);
  const loadingPromises = Object.create(null);
  const scriptPromises = new Map();

  const media = window.HuashengmiMedia;
  const IMAGE_CACHE_MAX = 48;
  const GIF_CACHE_MAX = 12;
  const imageCache = new Map();
  function putBounded(map, key, val, limit) {
    if (map.has(key)) map.delete(key);
    map.set(key, val);
    while (map.size > limit) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
  }
  function loadImage(src) {
    if (!src) return Promise.resolve(null);
    if (imageCache.has(src)) {
      const hit = imageCache.get(src);
      putBounded(imageCache, src, hit, IMAGE_CACHE_MAX);
      return hit;
    }
    const p = new Promise(resolve => {
      const img = new Image();
      if (!/^data:/i.test(src) && !/^blob:/i.test(src)) img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => {
        if (imageCache.get(src) === p) imageCache.delete(src);
        resolve(null);
      };
      img.src = src;
    });
    putBounded(imageCache, src, p, IMAGE_CACHE_MAX);
    return p;
  }

  async function readLocalImage(file) {
    if (!file) return null;
    try {
      const img = new Image();
      img.src = await media.imageData(file);
      await img.decode();
      return { img, name: file.name };
    } catch {
      notifyToast('无法读取这张图片，请试试 JPG、PNG 或 WebP 图片。');
      return null;
    }
  }

  function drawOfficialStamp(ctx, cx, cy, r) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.2);
    ctx.strokeStyle = 'rgba(196, 48, 43, 0.88)';
    ctx.fillStyle = 'rgba(196, 48, 43, 0.88)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, r - 7, 0, Math.PI * 2); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('★', 0, -6);
    ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('宇宙可观测最强', 0, -r + 18);
    ctx.font = '900 15px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('3500认证', 0, 22);
    ctx.restore();
  }

  const gifFramesCache = new Map();
  function decodeGifFrames(src) {
    if (!src || typeof window.ImageDecoder !== 'function') return Promise.resolve(null);
    if (gifFramesCache.has(src)) {
      const hit = gifFramesCache.get(src);
      putBounded(gifFramesCache, src, hit, GIF_CACHE_MAX);
      return hit;
    }
    const p = (async () => {
      let decoder = null;
      try {
        const res = await fetch(src, { credentials: 'same-origin' });
        if (!res.ok) return null;
        const buf = await res.arrayBuffer();
        decoder = new window.ImageDecoder({ data: buf, type: 'image/gif' });
        await decoder.tracks.ready;
        const total = decoder.tracks.selectedTrack?.frameCount || 0;
        if (total <= 1) return null;
        const maxSample = 36;
        const indices = [];
        if (total <= maxSample) {
          for (let i = 0; i < total; i++) indices.push(i);
        } else {
          for (let i = 0; i < maxSample; i++) {
            indices.push(Math.round((i * (total - 1)) / (maxSample - 1)));
          }
        }
        const frames = [];
        for (const frameIndex of indices) {
          const { image } = await decoder.decode({ frameIndex });
          try {
            const w = image.displayWidth || image.codedWidth || 1;
            const h = image.displayHeight || image.codedHeight || 1;
            const scale = Math.min(1, 360 / Math.max(w, h));
            const cw = Math.max(1, Math.round(w * scale));
            const ch = Math.max(1, Math.round(h * scale));
            const c = document.createElement('canvas');
            c.width = cw;
            c.height = ch;
            c.getContext('2d').drawImage(image, 0, 0, cw, ch);
            frames.push(c);
          } finally {
            image.close();
          }
        }
        return frames.length > 1 ? frames : null;
      } catch {
        return null;
      } finally {
        try { decoder?.close?.(); } catch {}
      }
    })().then(res => {
      if (!res && gifFramesCache.get(src) === p) gifFramesCache.delete(src);
      return res;
    });
    putBounded(gifFramesCache, src, p, GIF_CACHE_MAX);
    return p;
  }

  function computeGalleryRarityMap(items) {
    const map = new Map();
    if (!Array.isArray(items)) return map;
    const sorted = items.slice().sort((a, b) => (Number(b.likes) || 0) - (Number(a.likes) || 0) || (Number(b.id) || 0) - (Number(a.id) || 0));
    const maxLikes = sorted.length ? (Number(sorted[0].likes) || 0) : 0;
    const n = sorted.length;
    sorted.forEach((g, rank) => {
      const likes = Number(g.likes) || 0;
      let rarity = 'SR';
      if (maxLikes > 0) {
        if (likes >= 10 || (rank === 0 && likes >= 3) || (rank < Math.max(1, Math.ceil(n * 0.15)) && likes >= 3)) rarity = 'UR';
        else if (likes >= 3 || (rank < Math.max(2, Math.ceil(n * 0.5)) && likes >= 1)) rarity = 'SSR';
        else rarity = 'SR';
      } else {
        if (rank === 0) rarity = 'UR';
        else if (rank <= 2) rarity = 'SSR';
        else rarity = 'SR';
      }
      map.set(String(g.id), rarity);
    });
    return map;
  }

  function loadScript(src) {
    if (scriptPromises.has(src)) return scriptPromises.get(src);
    const p = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        scriptPromises.delete(src);
        s.remove();
        reject(new Error('互动模块加载失败，请检查网络后重试'));
      };
      document.head.appendChild(s);
    });
    scriptPromises.set(src, p);
    return p;
  }

  function buildContext() {
    return {
      CARDS_KEY,
      WISH_KEY,
      notifyToast: msg => notifyToast(msg),
      playApi,
      cfg,
      media,
      loadImage,
      readLocalImage,
      drawOfficialStamp,
      decodeGifFrames,
      computeGalleryRarityMap
    };
  }

  function replayPendingData(name, inst) {
    if (!inst) return;
    if (name === 'diy') {
      if (lastGalleryItems) inst.syncWallStickers?.(lastGalleryItems);
      if (lastStickerItems) inst.syncStickerPouch?.(lastStickerItems);
    } else if (name === 'cards') {
      if (lastGalleryItems) inst.syncGalleryCards?.(lastGalleryItems);
      if (lastStickerItems) inst.syncStickerCards?.(lastStickerItems);
    } else if (name === 'voice') {
      if (lastApprovedVoices) inst.syncApprovedVoices?.(lastApprovedVoices);
    }
  }

  async function ensureModule(name) {
    if (instances[name]) return instances[name];
    if (loadingPromises[name]) return loadingPromises[name];

    const slowTimer = setTimeout(() => {
      const labels = { diy: '咕卡工坊', cards: '3D 镭射小卡机', voice: '原声语音盒' };
      notifyToast('正在加载' + (labels[name] || '互动模块') + '…');
    }, 280);

    loadingPromises[name] = (async () => {
      try {
        if (name === 'cards' && !window.HuashengmiCardsPlus) {
          await loadScript(MODULE_URLS.cardsPlus);
        }
        if (!factories[name]) {
          await loadScript(MODULE_URLS[name]);
        }
        if (!factories[name]) throw new Error('模块初始化异常，请刷新重试');
        const inst = factories[name](buildContext());
        instances[name] = inst;
        replayPendingData(name, inst);
        return inst;
      } catch (err) {
        notifyToast(err?.message || '加载失败，请稍后重试');
        return null;
      } finally {
        clearTimeout(slowTimer);
        delete loadingPromises[name];
      }
    })();

    return loadingPromises[name];
  }

  function updateInitialCardDockCount() {
    const dockEl = document.getElementById('cardDockCount');
    if (!dockEl) return;
    try {
      const prof = window.HuashengmiProfile;
      const saved = prof?.read ? prof.read('wish', null) : JSON.parse(localStorage.getItem(WISH_KEY) || 'null');
      const ownedArr = Array.isArray(saved?.owned) ? saved.owned : [];
      const baseList = (Array.isArray(cfg.photocards) && cfg.photocards.length)
        ? cfg.photocards
        : (Array.isArray(cfg.holoCards) && cfg.holoCards.length ? cfg.holoCards : []);
      const poolIds = new Set(baseList.map(c => c && c.id).filter(Boolean));
      const baseFallbackCount = poolIds.size || 12;
      if (Array.isArray(lastGalleryItems)) {
        lastGalleryItems.forEach(g => { if (g && g.id != null) poolIds.add('gal-' + g.id); });
      }
      if (Array.isArray(lastStickerItems)) {
        lastStickerItems.forEach(g => { if (g && g.id != null) poolIds.add('stk-' + g.id); });
      }
      const total = poolIds.size || baseFallbackCount;
      const ownedCount = poolIds.size
        ? new Set(ownedArr.filter(id => poolIds.has(id))).size
        : Math.min(new Set(ownedArr).size, total);
      dockEl.textContent = `${ownedCount}/${total}`;
    } catch {
      dockEl.textContent = '--/--';
    }
  }

  function init(opts = {}) {
    if (opts.toast) notifyToast = opts.toast;
    if (opts.play) playApi = opts.play;
    if (opts.config) cfg = opts.config;
    if (initialized) return;
    initialized = true;

    updateInitialCardDockCount();

    document.addEventListener('click', e => {
      if (e.target.closest('[data-open-diy]')) {
        ensureModule('diy').then(m => m?.open?.());
        return;
      }
      if (e.target.closest('[data-open-cards]')) {
        ensureModule('cards').then(m => m?.open?.());
        return;
      }
      if (e.target.closest('[data-open-voice]')) {
        ensureModule('voice').then(m => m?.open?.());
      }
    });

    ['diyDialog', 'cardsDialog', 'voiceDialog'].forEach(id => {
      const dlg = document.getElementById(id);
      if (!dlg) return;
      dlg.addEventListener('click', e => {
        if (e.target !== dlg) return;
        const r = dlg.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
      });
    });
  }

  return {
    init,
    updateConfig(nextCfg) {
      if (nextCfg && typeof nextCfg === 'object') cfg = nextCfg;
      instances.cards?.updateConfig?.(cfg);
      instances.voice?.updateConfig?.(cfg);
      instances.diy?.updateConfig?.(cfg);
      updateInitialCardDockCount();
    },
    syncArcadeCounters: updateInitialCardDockCount,
    _register(name, factory) {
      factories[name] = factory;
    },
    syncGalleryCards(items) {
      lastGalleryItems = items;
      instances.cards?.syncGalleryCards?.(items);
      instances.diy?.syncWallStickers?.(items);
      if (!instances.cards) updateInitialCardDockCount();
    },
    syncStickerPouch(items) {
      lastStickerItems = items;
      instances.diy?.syncStickerPouch?.(items);
      instances.cards?.syncStickerCards?.(items);
      if (!instances.cards) updateInitialCardDockCount();
    },
    syncApprovedVoiceClips(list) {
      lastApprovedVoices = list;
      instances.voice?.syncApprovedVoices?.(list);
    },
    drawWish(count = 1) {
      if (instances.cards) return Boolean(instances.cards.triggerWish?.(count));
      ensureModule('cards').then(m => m?.triggerWish?.(count));
      return true;
    },
    computeGalleryRarityMap
  };
})();
