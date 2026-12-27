/* 花生米的练舞室 · 3D 全息镭射 K-Pop 小卡祈愿机（按需懒加载模块） */
window.HuashengmiStudio?._register('cards', ctx => {
  'use strict';
  const { CARDS_KEY, WISH_KEY, notifyToast, playApi, cfg, loadImage, computeGalleryRarityMap } = ctx;
  let syncGalleryCardsFn = () => {};
  let syncStickerCardsFn = () => {};
  let triggerWishFn = () => false;
  let updateConfigFn = () => {};
  let getBasePoolSizeFn = () => 0;

  function setupHoloCards() {
    const dlg = document.getElementById('cardsDialog');
    const cardEl = document.getElementById('holoCard');
    const binderEl = document.getElementById('holoBinderGrid');
    const cinemaDlg = document.getElementById('wishCinemaDialog');
    if (!dlg || !cardEl || !binderEl) return;

    const plus = window.HuashengmiCardsPlus || {};
    const DUST_GAIN = { UR: 30, SSR: 12, SR: 3, R: 1 };
    const DUST_COST = { UR: 50, SSR: 28, SR: 12, R: 5 };
    const RANK_ORD = { UR: 4, SSR: 3, SR: 2, R: 1 };
    const STAR_COUNT = { UR: 5, SSR: 4, SR: 3, R: 2 };
    const RARITY_LABEL = { UR: 'UR · 金光限定', SSR: 'SSR · 紫光闪耀', SR: 'SR · 星芒珍藏', R: 'R · 日常记忆' };
    const SLEEVE_KEYS = ['none', 'clear', 'pearl', 'cyber', 'gold', 'strawberry', 'comic', 'pixel', 'catpaw', 'rainbow', 'drool', 'cloud', 'snack'];
    const LIVE_IDS = new Set(['pc-02', 'pc-04']);

    let basePool = (cfg.photocards || []).map(c => Object.assign({}, c));
    getBasePoolSizeFn = () => basePool.length;
    let galleryCards = [];
    let stickerCards = [];
    let pool = basePool.slice();

    const defaultAlbumPages = () => ([
      { title: '🌼 我的练舞室甜妹页', theme: 'cream', slots: Array(9).fill('') },
      { title: '🍿 干饭与抽象典藏页', theme: 'sakura', slots: Array(9).fill('') }
    ]);

    const profile = window.HuashengmiProfile || null;

    function createDefaultWish() {
      return {
        owned: [],
        counts: {},
        urPity: 0,
        ssrPity: 0,
        dust: 0,
        total: 0,
        favId: '',
        targetId: '',
        sleeve: 'none',
        sfx: true,
        bannerId: 'standard',
        altCards: [],
        cardMeta: {},
        albumPages: defaultAlbumPages(),
        daily: null,
        claimedGifts: [],
        history: [],
        urIntervals: [],
        sinceLastUr: 0
      };
    }

    const wish = createDefaultWish();

    function hydrateWish() {
      Object.assign(wish, createDefaultWish());
      try {
        let saved = null;
        if (profile) {
          saved = profile.read('wish', null);
        } else {
          const oldOwned = JSON.parse(localStorage.getItem(CARDS_KEY) || '[]');
          if (Array.isArray(oldOwned)) wish.owned = [...new Set(oldOwned)];
          saved = JSON.parse(localStorage.getItem(WISH_KEY) || '{}');
        }
        if (saved && typeof saved === 'object') {
          if (Array.isArray(saved.owned)) wish.owned = [...new Set(saved.owned)];
          if (saved.counts && typeof saved.counts === 'object') wish.counts = Object.assign({}, saved.counts);
          wish.urPity = Math.max(0, Math.min(29, Number(saved.urPity) || 0));
          wish.ssrPity = Math.max(0, Math.min(9, Number(saved.ssrPity) || 0));
          wish.dust = Math.max(0, Number(saved.dust) || 0);
          wish.total = Math.max(0, Number(saved.total) || 0);
          if (typeof saved.favId === 'string') wish.favId = saved.favId;
          if (typeof saved.targetId === 'string') wish.targetId = saved.targetId;
          if (SLEEVE_KEYS.includes(saved.sleeve)) wish.sleeve = saved.sleeve;
          if (typeof saved.sfx === 'boolean') wish.sfx = saved.sfx;
          if (typeof saved.bannerId === 'string') wish.bannerId = saved.bannerId;
          if (Array.isArray(saved.altCards)) wish.altCards = saved.altCards.filter(a => a && typeof a === 'object' && a.id && a.baseId).slice();
          if (saved.cardMeta && typeof saved.cardMeta === 'object') wish.cardMeta = Object.assign({}, saved.cardMeta);
          if (Array.isArray(saved.albumPages) && saved.albumPages.length) {
            wish.albumPages = saved.albumPages.slice(0, 6).map(p => ({
              title: String(p?.title || '我的活页手账').slice(0, 20),
              theme: ['cream', 'sakura', 'night', 'kraft'].includes(p?.theme) ? p.theme : 'cream',
              slots: Array.from({ length: 9 }, (_, i) => String(p?.slots?.[i] || ''))
            }));
          }
          if (saved.daily && typeof saved.daily === 'object') wish.daily = saved.daily;
          if (Array.isArray(saved.claimedGifts)) wish.claimedGifts = saved.claimedGifts.slice(-80);
          if (Array.isArray(saved.history)) wish.history = saved.history.slice(0, 60);
          if (Array.isArray(saved.urIntervals)) wish.urIntervals = saved.urIntervals.slice(0, 40);
          wish.sinceLastUr = Math.max(0, Number(saved.sinceLastUr) || 0);
        }
        wish.owned.forEach(id => {
          if (!wish.counts[id] || wish.counts[id] < 1) wish.counts[id] = 1;
        });
      } catch {}
    }

    hydrateWish();
    const saveWish = () => {
      try {
        if (profile) return Boolean(profile.write('wish', wish));
        localStorage.setItem(WISH_KEY, JSON.stringify(wish));
        return true;
      } catch { return false; }
    };

    function snapshotWish() {
      return JSON.parse(JSON.stringify(wish));
    }

    function restoreWish(snap) {
      if (!snap || typeof snap !== 'object') return;
      Object.assign(wish, createDefaultWish(), snap);
    }

    function commitWishMutation(mutator, failMsg = '浏览器存储空间不足或无痕模式禁用，本次操作未保存，已自动回滚') {
      const snap = snapshotWish();
      let value;
      try {
        value = mutator();
      } catch (err) {
        restoreWish(snap);
        throw err;
      }
      if (!saveWish()) {
        restoreWish(snap);
        syncHud();
        notifyToast(failMsg);
        return { ok: false, value: null };
      }
      return { ok: true, value };
    }

    const getCardCount = id => Math.max(0, Number(wish.counts[id]) || (wish.owned.includes(id) ? 1 : 0));
    const getCardTier = id => {
      const n = getCardCount(id);
      return n >= 3 ? 3 : (n >= 2 ? 2 : 1);
    };
    const starsText = r => '★'.repeat(STAR_COUNT[r] || 2);
    const getActiveBanner = () => (plus.BANNERS || []).find(b => b.id === wish.bannerId) || (plus.BANNERS || [])[0] || { id: 'standard', name: '阳光练舞室 · 常驻全池', tagline: '', upWeight: 1, match: () => false };

    const MAX_ALT_CARDS = 60;
    const ARCHIVED_PLACEHOLDER_IMG = '/stars/huashengmi/assets/pet-peanut.webp';

    function rememberCardMeta(c) {
      if (!c || !c.id || c.isArchived || c.isAltCard) return;
      if (!wish.cardMeta || typeof wish.cardMeta !== 'object') wish.cardMeta = {};
      wish.cardMeta[c.id] = {
        title: String(c.title || '典藏小卡').slice(0, 48),
        rarity: String(c.rarity || 'SR'),
        no: String(c.no || 'ARC'),
        isPhotoCard: Boolean(c.isPhotoCard),
        isStickerCard: Boolean(c.isStickerCard)
      };
    }

    function makeArchivedCard(id) {
      const meta = (wish.cardMeta && wish.cardMeta[id]) || {};
      return {
        id,
        no: meta.no || 'ARC',
        rarity: meta.rarity || 'SR',
        title: meta.title || `典藏小卡 (${String(id).slice(0, 12)})`,
        subtitle: '📦 已移出当前图库池（保留收藏记录）',
        image: ARCHIVED_PLACEHOLDER_IMG,
        thumb: ARCHIVED_PLACEHOLDER_IMG,
        bg: ARCHIVED_PLACEHOLDER_IMG,
        isPhotoCard: Boolean(meta.isPhotoCard),
        isStickerCard: Boolean(meta.isStickerCard),
        isArchived: true,
        note: '该素材当前不在最新图库池中或已撤下，系统为你保留收藏编号与记录，不展示已撤下原图。'
      };
    }

    function materializeAltCards() {
      const styles = plus.ALT_STYLES || [];
      return (wish.altCards || []).map((rec, idx) => {
        const liveBase = pool.find(c => c.id === rec.baseId);
        const base = liveBase || makeArchivedCard(rec.baseId);
        const st = styles.find(s => s.key === rec.styleKey) || styles[0] || { key: 'vintage', badge: '⚗️ 异画', suffix: '· 异画', desc: '' };
        const boosted = base.rarity === 'R' ? 'SR' : (base.rarity === 'SR' ? 'SSR' : 'UR');
        return {
          ...base,
          id: rec.id,
          no: 'ALT.' + String(idx + 1).padStart(2, '0'),
          rarity: boosted,
          title: `${base.title.split('·')[0].trim()} ${st.suffix}`,
          subtitle: liveBase ? `${st.badge} · 熔炼工坊限定异画` : `${st.badge} · 熔炼异画（底图暂离池）`,
          note: `${st.desc} ${base.note || ''}`.trim(),
          isAltCard: true,
          isArchived: !liveBase,
          altStyle: st.key,
          altBadge: st.badge
        };
      }).filter(Boolean);
    }

    function materializeArchivedOwnedCards(altList) {
      const known = new Set(pool.map(c => c.id));
      altList.forEach(c => known.add(c.id));
      const archived = [];
      for (const id of wish.owned) {
        if (!id || known.has(id)) continue;
        known.add(id);
        archived.push(makeArchivedCard(id));
      }
      return archived;
    }

    const isDrawableCard = c => Boolean(c && !c.isAltCard && !c.isArchived && pool.some(p => p.id === c.id));
    const getAllCards = () => {
      const alts = materializeAltCards();
      const archived = materializeArchivedOwnedCards(alts);
      return pool.concat(alts, archived);
    };
    const findCardById = id => getAllCards().find(c => c.id === id) || null;

    let currentCard = pool[0] || null;
    let activeFilter = 'ALL';
    let flashTimer = null;
    let lastTenResults = null;
    let lastTenDust = 0;
    let photoRarityMap = new Map();

    // ---------- 原神风 Web Audio 合成祈愿音效 ----------
    const WishAudio = (() => {
      let ctx = null;
      function getCtx() {
        if (!wish.sfx) return null;
        try {
          const Ctor = window.AudioContext || window.webkitAudioContext;
          if (!Ctor) return null;
          if (!ctx) ctx = new Ctor();
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          return ctx;
        } catch { return null; }
      }
      function playTone(c, freq, startOffset, dur, type = 'sine', gainVal = 0.09) {
        const now = c.currentTime + startOffset;
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(gainVal, now + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(g);
        g.connect(c.destination);
        osc.start(now);
        osc.stop(now + dur + 0.04);
      }
      function playMeteor(maxRarity) {
        const c = getCtx();
        if (!c) return;
        try {
          const bufLen = Math.floor(c.sampleRate * 1.4);
          const buf = c.createBuffer(1, bufLen, c.sampleRate);
          const data = buf.getChannelData(0);
          for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * 0.25;
          const noise = c.createBufferSource();
          noise.buffer = buf;
          const filter = c.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(340, c.currentTime);
          filter.frequency.exponentialRampToValueAtTime(maxRarity === 'UR' ? 2400 : 1500, c.currentTime + 1.15);
          filter.Q.value = 2.4;
          const ng = c.createGain();
          ng.gain.setValueAtTime(0.001, c.currentTime);
          ng.gain.linearRampToValueAtTime(0.06, c.currentTime + 0.45);
          ng.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 1.35);
          noise.connect(filter);
          filter.connect(ng);
          ng.connect(c.destination);
          noise.start();
          noise.stop(c.currentTime + 1.38);

          [392, 493.88, 587.33, 783.99].forEach((f, i) => playTone(c, f, i * 0.11, 0.7, 'triangle', 0.065));

          const shiftDelay = 0.76;
          if (maxRarity === 'UR') {
            [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => {
              playTone(c, f, shiftDelay + i * 0.075, 1.05, 'triangle', 0.095);
            });
          } else if (maxRarity === 'SSR') {
            [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) => {
              playTone(c, f, shiftDelay + i * 0.08, 0.9, 'triangle', 0.08);
            });
          } else {
            [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
              playTone(c, f, shiftDelay + i * 0.085, 0.75, 'sine', 0.065);
            });
          }
        } catch {}
      }
      function playReveal(rarity) {
        const c = getCtx();
        if (!c) return;
        try {
          if (rarity === 'UR') {
            [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
              playTone(c, f, i * 0.045, 1.15, i < 3 ? 'triangle' : 'sine', 0.09);
            });
          } else if (rarity === 'SSR') {
            [440, 554.37, 659.25, 880, 1318.5].forEach((f, i) => {
              playTone(c, f, i * 0.05, 0.88, 'triangle', 0.078);
            });
          } else if (rarity === 'SR') {
            [587.33, 739.99, 880].forEach((f, i) => playTone(c, f, i * 0.055, 0.55, 'sine', 0.065));
          } else {
            playTone(c, 523.25, 0, 0.35, 'sine', 0.055);
            playTone(c, 659.25, 0.06, 0.35, 'sine', 0.05);
          }
        } catch {}
      }
      function playFlip() {
        const c = getCtx();
        if (!c) return;
        try {
          playTone(c, 420, 0, 0.14, 'triangle', 0.05);
          playTone(c, 640, 0.05, 0.16, 'sine', 0.045);
        } catch {}
      }
      function playSummary(hasUr) {
        const c = getCtx();
        if (!c) return;
        try {
          const notes = hasUr ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [440, 554.37, 659.25, 880];
          notes.forEach((f, i) => playTone(c, f, i * 0.06, 0.85, 'triangle', 0.07));
        } catch {}
      }
      return { playMeteor, playReveal, playFlip, playSummary };
    })();

    // ---------- 通用 3D 卡片数据填充与倾斜绑定 ----------
    function populateCardFace(card, refs) {
      const count = getCardCount(card.id);
      const tier = getCardTier(card.id);
      refs.card.classList.remove('is-flipped', 'is-showing-back');
      refs.card.classList.toggle('is-photo', Boolean(card.isPhotoCard));
      refs.card.classList.toggle('is-sticker', Boolean(card.isStickerCard));
      refs.card.dataset.rarity = card.rarity;
      refs.card.dataset.tier = String(tier);
      refs.card.dataset.sleeve = wish.sleeve || 'none';
      refs.card.dataset.alt = card.altStyle || '';
      if (refs.bg) refs.bg.style.backgroundImage = 'url(' + JSON.stringify(card.bg) + ')';
      if (refs.img) { refs.img.src = card.image; refs.img.draggable = false; }
      if (refs.rarity) refs.rarity.textContent = card.rarity;
      if (refs.tierBadge) {
        if (card.isAltCard) { refs.tierBadge.hidden = false; refs.tierBadge.textContent = card.altBadge || '⚗️ 异画'; }
        else if (tier >= 3) { refs.tierBadge.hidden = false; refs.tierBadge.textContent = '👑 满星鎏金'; }
        else if (tier === 2) { refs.tierBadge.hidden = false; refs.tierBadge.textContent = '💎 碎钻觉醒'; }
        else { refs.tierBadge.hidden = true; }
      }
      if (refs.liveBadge) {
        refs.liveBadge.hidden = !(LIVE_IDS.has(card.id) || /love-options|pet-eat/i.test(card.image || ''));
      }
      if (refs.no) refs.no.textContent = card.no;
      if (refs.stars) refs.stars.textContent = starsText(card.rarity);
      if (refs.name) refs.name.textContent = card.title;
      if (refs.sub) refs.sub.textContent = card.subtitle;
      if (refs.backTitle) refs.backTitle.textContent = card.title;
      if (refs.backNote) refs.backNote.textContent = card.note;
      if (refs.backMeta) {
        refs.backMeta.textContent = card.isAltCard
          ? `${card.altBadge || '⚗️ 异画闪卡'} · 熔炼工坊独家典藏`
          : (count > 0
            ? `已持有 ${count} 张 · ${tier >= 3 ? '👑 满星鎏金觉醒' : (tier === 2 ? '💎 碎钻闪卡' : '✨ 已收录')}`
            : '尚未解锁 · 可祈愿或星辉兑换');
      }
      if (refs.backNo) refs.backNo.textContent = `${card.no} · ${card.rarity}`;
    }

    function bind3DTilt(el) {
      const glare = el.querySelector('.holo-glare');
      el.addEventListener('dragstart', e => e.preventDefault());
      el.addEventListener('pointermove', e => {
        if (el.classList.contains('is-flipped')) return;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const px = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
        const py = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
        el.style.setProperty('--ry', ((px - 0.5) * 24).toFixed(1) + 'deg');
        el.style.setProperty('--rx', ((0.5 - py) * 20).toFixed(1) + 'deg');
        if (glare) glare.style.transform = `translate3d(${((px - 0.5) * 34).toFixed(1)}%, ${((py - 0.5) * 30).toFixed(1)}%, 0)`;
      });
      el.addEventListener('pointerleave', () => {
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
        if (glare) glare.style.transform = 'translate3d(0, 0, 0)';
      });
    }

    const stageCardRefs = {
      card: cardEl,
      bg: document.getElementById('holoBg'),
      img: document.getElementById('holoImg'),
      rarity: document.getElementById('holoRarity'),
      tierBadge: document.getElementById('holoTierBadge'),
      no: document.getElementById('holoNo'),
      stars: document.getElementById('holoStars'),
      name: document.getElementById('holoName'),
      sub: document.getElementById('holoSub'),
      backTitle: document.getElementById('holoBackTitle'),
      backNote: document.getElementById('holoBackNote'),
      backMeta: document.getElementById('holoBackMeta'),
      backNo: document.getElementById('holoBackNo')
    };

    const heroCardEl = document.getElementById('wcHeroCard');
    const heroCardRefs = heroCardEl ? {
      card: heroCardEl,
      bg: document.getElementById('wcBg'),
      img: document.getElementById('wcImg'),
      rarity: document.getElementById('wcRarity'),
      tierBadge: document.getElementById('wcTierBadge'),
      liveBadge: document.getElementById('wcLiveBadge'),
      no: document.getElementById('wcNo'),
      stars: document.getElementById('wcCardStars'),
      name: document.getElementById('wcCardName'),
      sub: document.getElementById('wcCardSub'),
      backTitle: document.getElementById('wcBackTitle'),
      backNote: document.getElementById('wcBackNote'),
      backMeta: document.getElementById('wcBackMeta'),
      backNo: document.getElementById('wcBackNo')
    } : null;

    // 60fps 独立展示台 360° 弹簧引擎
    const turntable = (heroCardEl && plus.createCardTurntable) ? plus.createCardTurntable(heroCardEl, {
      onClickFlip: () => WishAudio.playFlip(),
      onAutoChange: on => {
        const btn = document.getElementById('wcAutoTiltBtn');
        if (!btn) return;
        btn.setAttribute('aria-pressed', String(on));
        btn.classList.toggle('is-on', on);
        btn.textContent = on ? '🌀 360° 巡展中' : '🌀 360° 巡展';
      }
    }) : null;

    // ---------- 高清实体小卡 PNG 导出 ----------
    function drawRoundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    async function exportPhotocardPng(card) {
      if (!card) return;
      notifyToast('🎨 正在渲染高清 3D 镭射小卡图…');
      const W = 760, H = 1088, pad = 34;
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const ctx = cv.getContext('2d');

      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      if (card.rarity === 'UR') { bgGrad.addColorStop(0, '#3a220b'); bgGrad.addColorStop(1, '#1a1026'); }
      else if (card.rarity === 'SSR') { bgGrad.addColorStop(0, '#2a1242'); bgGrad.addColorStop(1, '#130d26'); }
      else { bgGrad.addColorStop(0, '#182542'); bgGrad.addColorStop(1, '#261b2a'); }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      const cx = pad, cy = pad, cw = W - pad * 2, ch = H - pad * 2, cr = 46;
      ctx.save();
      drawRoundRect(ctx, cx, cy, cw, ch, cr);
      ctx.clip();

      const bgImg = await loadImage(card.bg);
      ctx.save();
      if (card.altStyle === 'vintage') ctx.filter = 'sepia(0.52) contrast(1.12) saturate(1.18)';
      else if (card.altStyle === 'cyber') ctx.filter = 'hue-rotate(38deg) saturate(1.65) contrast(1.16)';
      else if (card.altStyle === 'sakura') ctx.filter = 'hue-rotate(-18deg) saturate(1.28) brightness(1.08)';
      else if (card.altStyle === 'pixel') ctx.filter = 'contrast(1.28) saturate(1.42) sepia(0.24)';
      if (card.isStickerCard) ctx.filter = (ctx.filter && ctx.filter !== 'none' ? ctx.filter + ' ' : '') + 'blur(26px) saturate(1.25) brightness(0.92)';
      if (bgImg && bgImg.naturalWidth) {
        const extra = card.isStickerCard ? 1.18 : 1;
        const s = Math.max(cw / bgImg.naturalWidth, ch / bgImg.naturalHeight) * extra;
        const dw = bgImg.naturalWidth * s, dh = bgImg.naturalHeight * s;
        ctx.drawImage(bgImg, cx + (cw - dw) / 2, cy + (ch - dh) / 2, dw, dh);
      } else {
        ctx.fillStyle = '#3a2430';
        ctx.fillRect(cx, cy, cw, ch);
      }
      ctx.filter = 'none';

      if (!card.isPhotoCard) {
        const chImg = await loadImage(card.image);
        if (chImg && chImg.naturalWidth) {
          const maxW = cw * 0.78, maxH = ch * 0.54;
          const s = Math.min(maxW / chImg.naturalWidth, maxH / chImg.naturalHeight);
          const dw = chImg.naturalWidth * s, dh = chImg.naturalHeight * s;
          const dx = cx + (cw - dw) / 2;
          const dy = card.isStickerCard ? (cy + (ch - 180 - dh) / 2 + 12) : (cy + ch - 196 - dh);
          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,.38)';
          ctx.shadowBlur = 28;
          ctx.shadowOffsetY = 14;
          if (card.isStickerCard) {
            drawRoundRect(ctx, dx, dy, dw, dh, 28);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.shadowColor = 'transparent';
            ctx.save();
            drawRoundRect(ctx, dx, dy, dw, dh, 28);
            ctx.clip();
            ctx.drawImage(chImg, dx, dy, dw, dh);
            ctx.restore();
            ctx.strokeStyle = 'rgba(255,255,255,.95)';
            ctx.lineWidth = 10;
            drawRoundRect(ctx, dx, dy, dw, dh, 28);
            ctx.stroke();
          } else {
            ctx.drawImage(chImg, dx, dy, dw, dh);
          }
          ctx.restore();
        }
      }
      ctx.restore();

      const holo = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
      holo.addColorStop(0, 'rgba(255,154,196,.24)');
      holo.addColorStop(0.35, 'rgba(255,236,136,.24)');
      holo.addColorStop(0.68, 'rgba(130,224,255,.26)');
      holo.addColorStop(1, 'rgba(202,148,255,.24)');
      ctx.fillStyle = holo;
      ctx.fillRect(cx, cy, cw, ch);

      const sleeve = wish.sleeve || 'none';
      if (sleeve === 'clear') {
        ctx.strokeStyle = 'rgba(255,255,255,.55)';
        ctx.lineWidth = 14;
        drawRoundRect(ctx, cx + 10, cy + 10, cw - 20, ch - 20, cr - 8);
        ctx.stroke();
      } else if (sleeve === 'pearl') {
        ctx.strokeStyle = 'rgba(255,244,230,.92)';
        ctx.setLineDash([12, 16]);
        ctx.lineWidth = 10;
        drawRoundRect(ctx, cx + 14, cy + 14, cw - 28, ch - 28, cr - 10);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '46px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('🎀', cx + 32, cy + 126);
      } else if (sleeve === 'cyber') {
        ctx.strokeStyle = 'rgba(138,228,255,.85)';
        ctx.lineWidth = 8;
        drawRoundRect(ctx, cx + 10, cy + 10, cw - 20, ch - 20, cr - 8);
        ctx.stroke();
      } else if (sleeve === 'gold') {
        ctx.strokeStyle = '#ffe070';
        ctx.lineWidth = 10;
        drawRoundRect(ctx, cx + 10, cy + 10, cw - 20, ch - 20, cr - 8);
        ctx.stroke();
      } else if (sleeve === 'strawberry') {
        ctx.strokeStyle = '#ffa8c8';
        ctx.setLineDash([16, 12]);
        ctx.lineWidth = 10;
        drawRoundRect(ctx, cx + 12, cy + 12, cw - 24, ch - 24, cr - 8);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '44px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('🍓', cx + 32, cy + 126);
      } else if (sleeve === 'comic') {
        ctx.strokeStyle = '#241a15';
        ctx.lineWidth = 12;
        drawRoundRect(ctx, cx + 8, cy + 8, cw - 16, ch - 16, cr - 6);
        ctx.stroke();
        ctx.strokeStyle = '#ffea61';
        ctx.lineWidth = 6;
        drawRoundRect(ctx, cx + 18, cy + 18, cw - 36, ch - 36, cr - 12);
        ctx.stroke();
      } else if (sleeve === 'pixel') {
        ctx.strokeStyle = '#7de2d1';
        ctx.setLineDash([14, 10]);
        ctx.lineWidth = 10;
        drawRoundRect(ctx, cx + 12, cy + 12, cw - 24, ch - 24, cr - 8);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (sleeve === 'catpaw') {
        ctx.strokeStyle = '#ffd89b';
        ctx.setLineDash([10, 14]);
        ctx.lineWidth = 10;
        drawRoundRect(ctx, cx + 12, cy + 12, cw - 24, ch - 24, cr - 8);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '42px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('🐾', cx + 32, cy + 126);
      } else if (sleeve === 'rainbow') {
        const rg = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
        rg.addColorStop(0, '#ffb8d8');
        rg.addColorStop(0.5, '#fff09c');
        rg.addColorStop(1, '#a8e4ff');
        ctx.strokeStyle = rg;
        ctx.lineWidth = 12;
        drawRoundRect(ctx, cx + 10, cy + 10, cw - 20, ch - 20, cr - 8);
        ctx.stroke();
      } else if (sleeve === 'drool') {
        ctx.strokeStyle = '#ffd93d';
        ctx.setLineDash([18, 12]);
        ctx.lineWidth = 12;
        drawRoundRect(ctx, cx + 12, cy + 12, cw - 24, ch - 24, cr - 8);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '42px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('🧻', cx + 32, cy + 126);
      } else if (sleeve === 'cloud') {
        ctx.strokeStyle = '#a8deff';
        ctx.lineWidth = 10;
        drawRoundRect(ctx, cx + 10, cy + 10, cw - 20, ch - 20, cr - 8);
        ctx.stroke();
      } else if (sleeve === 'snack') {
        ctx.strokeStyle = '#ffb35c';
        ctx.lineWidth = 10;
        drawRoundRect(ctx, cx + 10, cy + 10, cw - 20, ch - 20, cr - 8);
        ctx.stroke();
        ctx.font = '42px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('🍿', cx + 32, cy + 126);
      }

      const pillG = ctx.createLinearGradient(cx + 28, cy + 28, cx + 150, cy + 78);
      if (card.rarity === 'UR') { pillG.addColorStop(0, '#fff099'); pillG.addColorStop(1, '#ff9c3b'); }
      else if (card.rarity === 'SSR') { pillG.addColorStop(0, '#f3c6ff'); pillG.addColorStop(1, '#b88cff'); }
      else { pillG.addColorStop(0, '#ffde79'); pillG.addColorStop(1, '#9cd8ff'); }
      ctx.fillStyle = pillG;
      drawRoundRect(ctx, cx + 28, cy + 28, 108, 46, 23);
      ctx.fill();
      ctx.fillStyle = '#3a1d0d';
      ctx.font = '900 24px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(card.rarity, cx + 82, cy + 52);

      ctx.fillStyle = 'rgba(34, 18, 12, .56)';
      drawRoundRect(ctx, cx + cw - 156, cy + 32, 130, 38, 19);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = '900 22px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(card.no, cx + cw - 91, cy + 52);

      ctx.fillStyle = 'rgba(255, 250, 243, 0.92)';
      drawRoundRect(ctx, cx + 26, cy + ch - 178, cw - 52, 150, 28);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = card.rarity === 'UR' ? '#e29612' : (card.rarity === 'SSR' ? '#9c4be0' : '#3087d6');
      ctx.font = '900 26px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(starsText(card.rarity), cx + 50, cy + ch - 138);
      ctx.fillStyle = '#46230d';
      ctx.font = '900 30px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(String(card.title || '').slice(0, 18), cx + 50, cy + ch - 94);
      ctx.fillStyle = '#7a5946';
      ctx.font = '700 21px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(String(card.subtitle || '').slice(0, 28), cx + 50, cy + ch - 54);
      ctx.restore();

      ctx.strokeStyle = getCardTier(card.id) >= 3 ? '#ffe066' : (card.rarity === 'UR' ? '#ffd866' : (card.rarity === 'SSR' ? '#e6b8ff' : '#fff7e6'));
      ctx.lineWidth = 10;
      drawRoundRect(ctx, cx, cy, cw, ch, cr);
      ctx.stroke();

      try {
        const url = cv.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = `花生米小卡-${card.no}-${card.rarity}.png`;
        a.click();
        notifyToast(`💾 已保存高清小卡【${card.rarity}】${card.title}！`);
      } catch {
        notifyToast('该拍立得原图受跨域限制暂无法合成导出，可尝试毛绒小卡或在拍立得馆下载原图～');
      }
    }

    // ---------- 卡池构建 & HUD / 战绩渲染 ----------
    function rebuildPool() {
      const ranks = new Set(galleryCards.map(c => c.rarity));
      const effectiveBase = basePool.map((c, idx) => {
        if (idx === 0 && !ranks.has('UR')) return { ...c, rarity: 'UR' };
        if (idx === 1 && !ranks.has('SSR')) return { ...c, rarity: 'SSR' };
        return c;
      });
      pool = galleryCards.concat(stickerCards, effectiveBase);
      let metaUpdated = false;
      pool.forEach(c => {
        if (wish.owned.includes(c.id)) {
          const prev = wish.cardMeta?.[c.id];
          if (!prev || prev.title !== c.title || prev.rarity !== c.rarity) {
            rememberCardMeta(c);
            metaUpdated = true;
          }
        }
      });
      if (metaUpdated) saveWish();
      if (wish.favId && pool.some(c => c.id === wish.favId) && (!currentCard || currentCard.id === pool[0]?.id)) {
        currentCard = pool.find(c => c.id === wish.favId);
      } else if (!currentCard || !pool.some(c => c.id === currentCard.id)) {
        currentCard = pool[0] || null;
      } else {
        currentCard = pool.find(c => c.id === currentCard.id) || pool[0];
      }
      const syncEl = document.getElementById('holoSyncBadge');
      if (syncEl) {
        if (galleryCards.length || stickerCards.length) {
          const parts = [];
          if (galleryCards.length) parts.push(`📸 拍立得墙 ${galleryCards.length} 张`);
          if (stickerCards.length) parts.push(`😆 表情包 ${stickerCards.length} 张`);
          syncEl.textContent = parts.join(' · ') + '已自动联动入池';
        } else {
          syncEl.textContent = '📸 拍立得墙与表情包新图将自动联动入池';
        }
      }
      if (dlg.open && currentCard) showCard(currentCard);
      else renderBinder();
    }

    updateConfigFn = nextCfg => {
      if (nextCfg && typeof nextCfg === 'object') {
        basePool = (Array.isArray(nextCfg.photocards) ? nextCfg.photocards : []).map(c => Object.assign({}, c));
        rebuildPool();
      }
    };

    syncGalleryCardsFn = items => {
      if (!Array.isArray(items)) return;
      const valid = items.filter(g => g && g.image_url && /^(https?:\/\/|\/(?!\/))/i.test(g.image_url));
      photoRarityMap = computeGalleryRarityMap(valid);
      galleryCards = valid.map((g, idx) => {
        const rawTitle = String(g.title || '拍立得典藏美图').trim();
        const rarity = photoRarityMap.get(String(g.id)) || 'SR';
        const cleanTitle = rawTitle.replace(/\[(UR|SSR|SR|R)\]/ig, '').trim() || '拍立得典藏美图';
        const likes = Number(g.likes) || 0;
        return {
          id: 'gal-' + g.id,
          no: 'WALL.' + String(idx + 1).padStart(2, '0'),
          rarity,
          likes,
          title: cleanTitle,
          subtitle: `📸 拍立得墙 · ♥ ${likes} 赞（人气评级 ${rarity}）`,
          image: g.image_url,
          thumb: g.thumb_url || g.preview_url || g.image_url,
          bg: g.preview_url || g.image_url,
          isPhotoCard: true,
          note: `来自星光拍立得馆的真实高阶照片卡！当前获赞 ♥ ${likes}（点赞越多稀有度越高），作者：@${g.author_nick || '水友分享'}。`
        };
      });
      rebuildPool();
    };

    syncStickerCardsFn = items => {
      if (!Array.isArray(items)) return;
      const valid = items.filter(g => g && g.image_url && /^(https?:\/\/|\/(?!\/))/i.test(g.image_url));
      const stickerRarityMap = computeGalleryRarityMap(valid);
      stickerCards = valid.map((g, idx) => {
        const cleanTitle = String(g.title || '表情包').trim() || '表情包';
        const isGif = /\.gif(?:\?|$)/i.test(g.image_url);
        const rarity = stickerRarityMap.get(String(g.id)) || 'SR';
        const likes = Number(g.likes) || 0;
        return {
          id: 'stk-' + g.id,
          no: 'MEME.' + String(idx + 1).padStart(2, '0'),
          rarity,
          likes,
          title: `${cleanTitle} · 表情包卡`,
          subtitle: `${isGif ? '🎞️ 动图表情包' : '😆 表情包'} · ♥ ${likes} 赞（人气评级 ${rarity}）`,
          image: g.image_url,
          thumb: g.thumb_url || g.preview_url || g.image_url,
          bg: g.preview_url || g.image_url,
          isPhotoCard: false,
          isStickerCard: true,
          note: `来自毛绒表情包贴纸袋的${isGif ? '会动表情包闪卡' : '搞怪表情包小卡'}！当前获赞 ♥ ${likes}（点赞越多稀有度越高），作者：@${g.author_nick || '水友分享'}。`
        };
      });
      rebuildPool();
    };

    function renderHistoryBox() {
      const sumEl = document.getElementById('wishHistSummary');
      const listEl = document.getElementById('wishHistList');
      if (!sumEl || !listEl) return;
      const urCount = wish.urIntervals.length;
      const avgUr = urCount ? (wish.urIntervals.reduce((a, b) => a + b, 0) / urCount).toFixed(1) : '--';
      let luckTitle = '🌱 蓄力待发 · 准备出金';
      if (urCount > 0) {
        const avg = Number(avgUr);
        if (avg <= 12) luckTitle = '👑 天选欧皇 3500';
        else if (avg <= 20) luckTitle = '✨ 紫气东来 · 欧气在线';
        else if (avg <= 26) luckTitle = '🐾 稳健米崽';
        else luckTitle = '🛡️ 钢铁保底战神';
      } else if (wish.total >= 20) {
        luckTitle = '🔥 金光已在路上!';
      }
      sumEl.textContent = '';
      const badge = document.createElement('span');
      badge.className = 'wish-luck-badge';
      badge.textContent = luckTitle;
      const m1 = document.createElement('span');
      m1.className = 'wish-hist-metric';
      m1.textContent = `🌟 累计出金：${urCount} 次`;
      const m2 = document.createElement('span');
      m2.className = 'wish-hist-metric';
      m2.textContent = `📊 平均出金：${avgUr} 抽`;
      const m3 = document.createElement('span');
      m3.className = 'wish-hist-metric';
      m3.textContent = `💎 满星觉醒卡：${pool.filter(c => getCardTier(c.id) >= 3).length} 张`;
      sumEl.append(badge, m1, m2, m3);

      listEl.textContent = '';
      if (!wish.history.length) {
        const empty = document.createElement('span');
        empty.style.cssText = 'font-size:12px;color:#8a654a';
        empty.textContent = '还没有祈愿记录，快点一次单抽或十连看看流星吧～';
        listEl.append(empty);
        return;
      }
      wish.history.slice(0, 36).forEach(h => {
        const chip = document.createElement('span');
        chip.className = 'wish-hist-chip r-' + h.rarity;
        chip.textContent = `${h.rarity} · ${String(h.title || '').slice(0, 8)}${h.hitUp ? ' 🎯' : ''}${h.isNew ? ' NEW' : ''}`;
        listEl.append(chip);
      });
    }

    function syncHud() {
      const ownedInPool = wish.owned.filter(id => pool.some(c => c.id === id)).length;
      const dockEl = document.getElementById('cardDockCount');
      const progEl = document.getElementById('holoProgress');
      const urEl = document.getElementById('wishUrPity');
      const ssrEl = document.getElementById('wishSsrPity');
      const dustEl = document.getElementById('wishDust');
      const totEl = document.getElementById('wishTotal');
      const targetPill = document.getElementById('wishTargetPill');
      const targetName = document.getElementById('wishTargetName');
      const sfxBtn = document.getElementById('wishSfxToggle');
      if (dockEl) dockEl.textContent = `${ownedInPool}/${pool.length}`;
      if (progEl) progEl.textContent = `${ownedInPool} / ${pool.length}`;
      if (urEl) urEl.textContent = `${Math.max(1, 30 - wish.urPity)} 抽`;
      if (ssrEl) ssrEl.textContent = `${Math.max(1, 10 - wish.ssrPity)} 抽`;
      if (dustEl) dustEl.textContent = String(wish.dust);
      if (totEl) totEl.textContent = `${wish.total} 抽`;
      const targetCard = pool.find(c => c.id === wish.targetId);
      if (targetName) {
        targetName.textContent = targetCard
          ? `${targetCard.rarity} ${targetCard.title.slice(0, 7)}`
          : (wish.targetId ? '目标离池(暂停)' : '未定轨');
      }
      if (targetPill) targetPill.classList.toggle('is-set', Boolean(targetCard));
      if (sfxBtn) {
        sfxBtn.textContent = wish.sfx ? '🔊 音效开' : '🔇 音效关';
        sfxBtn.setAttribute('aria-pressed', String(wish.sfx));
        sfxBtn.classList.toggle('is-on', wish.sfx);
      }
      renderHistoryBox();
      syncProfileBar();
    }

    function getTodayDateKey() {
      return profile?.getTodayKey?.() || plus.getTodayKey?.() || '';
    }

    function performDailyCheckin() {
      if (!profile) return null;
      const res = profile.doCheckin();
      if (!res.ok) {
        if (res.storageError) notifyToast(res.error || '浏览器存储写入失败，本次签到未保存');
        return res;
      }
      if (res.dustApplied) {
        const storedWish = profile.read('wish', null);
        if (storedWish && typeof storedWish.dust === 'number') {
          wish.dust = Math.max(wish.dust, storedWish.dust);
        } else {
          wish.dust += res.bonusDust;
          saveWish();
        }
      } else {
        wish.dust += res.bonusDust;
        if (!saveWish()) {
          wish.dust = Math.max(0, wish.dust - res.bonusDust);
          notifyToast('签到已记录，但小卡星辉保存失败（存储空间不足），请清理浏览器存储后重试');
          syncHud();
          return { ...res, wishSaved: false };
        }
      }
      playApi?.addXp?.(res.bonusXp);
      playApi?.earnBadge?.('checkin');
      if (res.streak >= 3) playApi?.earnBadge?.('koi3');
      syncHud();
      syncDailyDot();
      if (activeTab === 'daily') renderDaily();
      WishAudio.playFlip();
      notifyToast(`📅 签到成功（连签 ${res.streak} 天）！星辉 +${res.bonusDust}，已解锁今日免费锦鲤首抽 🎏！`);
      return res;
    }

    function executeDailyKoiDraw() {
      if (!pool.length) return false;
      const today = getTodayDateKey();
      if (wish.daily && wish.daily.date === today) {
        notifyToast('今日免费锦鲤首抽已经领过啦，明天 00:00 再来～');
        return false;
      }
      if (profile && !profile.getCheckin().checkedInToday) {
        notifyToast('请先完成今日签到，再开启免费锦鲤首抽哦～');
        return false;
      }
      const snap = snapshotWish();
      const res = rollSingleWish();
      wish.daily = plus.buildDailyFortune(res.card);
      wish.daily.date = today;
      if (!saveWish()) {
        restoreWish(snap);
        syncHud();
        notifyToast('浏览器存储空间不足或已禁用，今日免费锦鲤首抽未保存，请清理存储后重试');
        return false;
      }
      const koiRes = profile?.consumeKoiDraw?.(res.card);
      if (profile && koiRes && koiRes.saved === false) {
        restoreWish(snap);
        saveWish();
        syncHud();
        notifyToast('浏览器存储空间不足或已禁用，今日锦鲤领奖状态未保存，已自动回滚');
        return false;
      }
      showCard(res.card);
      renderDaily();
      syncProfileBar();
      playApi?.addXp?.(12);
      if (res.card.rarity === 'UR') playApi?.unlock3500?.('每日锦鲤首抽命中金光 UR！');
      playApi?.say?.(`🔮 今日锦鲤签：${wish.daily.rank}！推荐吃 ${wish.daily.food}～`, 4500);
      notifyToast(`🔮 今日免费锦鲤首抽：【${res.card.rarity}】${res.card.title}！桌宠亲密度 +12`);
      revealQueue = [res];
      revealTotalDust = res.dustGained;
      playMeteorCinema(res.card.rarity, false, () => showRevealStep(0));
      return true;
    }

    function syncProfileBar() {
      const badgeEl = document.getElementById('wishProfileBadge');
      const loginEl = document.getElementById('wishProfileLoginLink');
      const claimBanner = document.getElementById('wishGuestClaimBanner');
      const claimText = document.getElementById('wishGuestClaimText');
      const dailyBtn = document.getElementById('wishDailyKoiBtn');
      const dailyMeta = document.getElementById('wishDailyMeta');
      const st = profile ? profile.getState() : { loggedIn: false, label: '游客本地档案', pendingGuestMerge: false };

      if (badgeEl) {
        badgeEl.textContent = st.loggedIn ? `🐾 已绑定 ${st.label}` : '🐾 游客本地档案';
        badgeEl.classList.toggle('is-member', Boolean(st.loggedIn));
      }
      if (loginEl) loginEl.hidden = Boolean(st.loggedIn);
      if (claimBanner) {
        const showClaim = Boolean(st.loggedIn && st.pendingGuestMerge);
        claimBanner.hidden = !showClaim;
        if (showClaim && claimText) {
          claimText.textContent = `检测到本机有未认领的游客小卡 / 桌宠 / 打卡记录，是否合并到当前账号 @${st.shortLabel}？`;
        }
      }

      if (!dailyBtn) return;
      const today = getTodayDateKey();
      const ck = profile ? profile.getCheckin() : { checkedInToday: true, streak: 0, totalDays: 0 };
      const done = Boolean(wish.daily && wish.daily.date === today);
      dailyBtn.classList.remove('is-checkin', 'is-koi-ready', 'is-done');
      if (done) {
        dailyBtn.disabled = true;
        dailyBtn.classList.add('is-done');
        dailyBtn.textContent = ck.streak > 0 ? `✅ 今日已签（连签 ${ck.streak} 天）· 锦鲤已抽` : '✅ 今日锦鲤首抽已领';
        if (dailyMeta) {
          const c = findCardById(wish.daily.cardId);
          dailyMeta.textContent = c
            ? `今日锦鲤手气：【${c.rarity}】${c.title}（${wish.daily.rank}）· 明天 00:00 重置`
            : '今日锦鲤首抽已领取 · 明天 00:00 重置';
        }
      } else if (!ck.checkedInToday) {
        dailyBtn.disabled = false;
        dailyBtn.classList.add('is-checkin');
        dailyBtn.textContent = '📅 每日签到 · 解锁免费锦鲤首抽';
        if (dailyMeta) {
          dailyMeta.textContent = ck.totalDays > 0
            ? `累计已签 ${ck.totalDays} 天 · 签到送 +3 星辉 + 8 亲密度，并解锁今日免费锦鲤首抽`
            : '今日签到送 +3 星辉 + 8 亲密度，并解锁「每日锦鲤一抽」免费抽奖';
        }
      } else {
        dailyBtn.disabled = false;
        dailyBtn.classList.add('is-koi-ready');
        dailyBtn.textContent = '🎏 免费锦鲤首抽（已签到 · 立即开抽）';
        if (dailyMeta) {
          dailyMeta.textContent = `今日已签到（连签 ${ck.streak} 天）· 免费锦鲤首抽已解锁，点击立即抽取！`;
        }
      }
    }

    function showCard(c) {
      if (!c) return;
      currentCard = c;
      document.getElementById('holoFlipBtn')?.setAttribute('aria-pressed', 'false');
      populateCardFace(c, stageCardRefs);
      renderBinder();
    }

    function triggerWishFlash(rarity) {
      const fl = document.getElementById('wishFlash');
      const txt = document.getElementById('wishFlashText');
      if (!fl || !txt) return;
      fl.hidden = false;
      fl.className = 'wish-flash ' + (rarity === 'UR' ? 'is-ur' : (rarity === 'SSR' ? 'is-ssr' : 'is-sr'));
      txt.textContent = rarity === 'UR' ? '🌟 ★★★★★ 金光出货!!' : (rarity === 'SSR' ? '💜 ★★★★ 紫光闪耀!' : '✨ 祈愿成功!');
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => { fl.hidden = true; }, 760);
    }

    function getFilteredPool() {
      const all = getAllCards();
      const list = all.filter(c => {
        if (activeFilter === 'ALL') return true;
        if (activeFilter === 'PHOTO') return Boolean(c.isPhotoCard);
        if (activeFilter === 'ALT') return Boolean(c.isAltCard);
        if (activeFilter === 'LOCKED') return !wish.owned.includes(c.id);
        return c.rarity === activeFilter;
      });
      if (wish.favId) {
        list.sort((a, b) => (b.id === wish.favId ? 1 : 0) - (a.id === wish.favId ? 1 : 0));
      }
      return list;
    }

    function setTargetCard(c) {
      if (!c) return;
      if (c.isAltCard) {
        notifyToast('⚗️ 异画闪卡为熔炼工坊限定，无法通过祈愿定轨获取哦～');
        return;
      }
      if (!isDrawableCard(c)) {
        notifyToast('该小卡当前不在可抽卡池中，暂无法设置定轨');
        return;
      }
      if (wish.targetId === c.id) {
        wish.targetId = '';
        notifyToast('已取消心愿定轨～');
      } else {
        wish.targetId = c.id;
        notifyToast(`🎯 已定轨【${c.rarity}】${c.title}！抽到同稀有度时 60% 概率直接 UP 命中！`);
      }
      saveWish();
      renderBinder();
      syncSoloActionButtons();
    }

    function setFavCard(c) {
      if (!c) return;
      if (!wish.owned.includes(c.id)) {
        notifyToast('解锁这张小卡后才能设为本命展示卡哦～');
        return;
      }
      wish.favId = wish.favId === c.id ? '' : c.id;
      saveWish();
      renderBinder();
      syncSoloActionButtons();
      notifyToast(wish.favId ? `📌 已将【${c.title}】设为卡册本命置顶卡！` : '已取消本命卡置顶');
    }

    function renderBinder() {
      binderEl.textContent = '';
      const filtered = getFilteredPool();
      if (!filtered.length) {
        const empty = document.createElement('div');
        empty.style.cssText = 'grid-column:1/-1;padding:18px 8px;text-align:center;font-size:12.5px;color:var(--muted)';
        empty.textContent = activeFilter === 'LOCKED' ? '🎉 恭喜！所有小卡都已集齐啦！' : '当前筛选分类暂无小卡～';
        binderEl.append(empty);
        syncHud();
        return;
      }
      filtered.forEach(c => {
        const has = wish.owned.includes(c.id);
        const count = getCardCount(c.id);
        const tier = getCardTier(c.id);
        const cost = DUST_COST[c.rarity] || 12;
        const isTarget = wish.targetId === c.id;
        const isFav = wish.favId === c.id;

        const item = document.createElement('div');
        item.className = 'holo-mini'
          + (currentCard && currentCard.id === c.id ? ' is-active' : '')
          + (isTarget ? ' is-target' : '')
          + (has ? '' : ' is-locked');

        if (has && count > 1) {
          const cnt = document.createElement('span');
          cnt.className = 'hm-count-badge' + (tier >= 3 ? ' is-max' : '');
          cnt.textContent = tier >= 3 ? `👑×${count}` : `💎×${count}`;
          item.append(cnt);
        }
        if (isFav) {
          const fv = document.createElement('span');
          fv.className = 'hm-fav-mark';
          fv.title = '本命置顶卡';
          fv.textContent = '📌';
          item.append(fv);
        }

        const mainBtn = document.createElement('button');
        mainBtn.type = 'button';
        mainBtn.className = 'holo-mini-main';
        mainBtn.title = has ? `点击查看：${c.title}（再点「赏析」进入全屏独立展示）` : `未解锁 · 点击消耗 ${cost} 米粒星辉定轨兑换`;
        const img = document.createElement('img');
        img.loading = 'lazy';
        img.src = c.thumb || c.image;
        img.alt = has ? c.title : '未解锁小卡';
        img.draggable = false;
        const tag = document.createElement('span');
        tag.className = 'hm-r r-' + c.rarity;
        tag.textContent = `${c.rarity} · ${c.no}`;
        const name = document.createElement('span');
        name.textContent = has ? c.title.slice(0, 8) : '??? 未解锁';
        mainBtn.append(img, tag, name);

        if (!has) {
          const costEl = document.createElement('span');
          costEl.className = 'hm-cost';
          costEl.textContent = `✨ ${cost} 星辉换`;
          mainBtn.append(costEl);
          mainBtn.addEventListener('click', () => {
            if (wish.dust < cost) {
              notifyToast(`✨ 米粒星辉不足（当前 ${wish.dust} / 需要 ${cost}），多抽几发重复卡即可攒星辉兑换！`);
              return;
            }
            wish.dust -= cost;
            wish.owned.push(c.id);
            wish.counts[c.id] = 1;
            rememberCardMeta(c);
            if (!saveWish()) {
              wish.dust += cost;
              wish.owned.pop();
              delete wish.counts[c.id];
              notifyToast('浏览器存储写入失败，本次星辉兑换未保存，星辉已退回');
              return;
            }
            showCard(c);
            triggerWishFlash(c.rarity);
            notifyToast(`🎉 星辉定轨兑换成功！已收入【${c.rarity}】${c.title}！`);
            openSoloShowcase(c, false);
          });
        } else {
          mainBtn.addEventListener('click', () => showCard(c));
        }

        const acts = document.createElement('div');
        acts.className = 'holo-mini-acts';
        if (has) {
          const viewBtn = document.createElement('button');
          viewBtn.type = 'button';
          viewBtn.className = 'holo-mini-act';
          viewBtn.textContent = '🔍 赏析';
          viewBtn.addEventListener('click', e => {
            e.stopPropagation();
            showCard(c);
            openSoloShowcase(c, false);
          });
          acts.append(viewBtn);
        }
        const upBtn = document.createElement('button');
        upBtn.type = 'button';
        if (c.isAltCard) {
          upBtn.className = 'holo-mini-act';
          upBtn.disabled = true;
          upBtn.title = '熔炼工坊限定异画，无法定轨抽取';
          upBtn.textContent = '⚗️ 熔炼限定';
        } else if (!isDrawableCard(c)) {
          upBtn.className = 'holo-mini-act';
          upBtn.disabled = true;
          upBtn.title = '该小卡当前不在可抽卡池中';
          upBtn.textContent = '📦 已离池';
        } else {
          upBtn.className = 'holo-mini-act' + (isTarget ? ' is-on' : '');
          upBtn.textContent = isTarget ? '🎯 UP中' : '🎯 定轨';
          upBtn.addEventListener('click', e => {
            e.stopPropagation();
            setTargetCard(c);
          });
        }
        acts.append(upBtn);

        item.append(mainBtn, acts);
        binderEl.append(item);
      });
      syncHud();
    }

    // ---------- 原神风抽卡概率 + 心愿定轨 UP + 限时主题 UP 池加权 ----------
    function pickCardOfRarity(rarity) {
      const bucket = pool.filter(c => c.rarity === rarity);
      const target = bucket.find(c => c.id === wish.targetId);
      if (target && Math.random() < 0.60) {
        return { card: target, hitUp: true };
      }
      const list = bucket.length ? bucket : pool;
      const banner = getActiveBanner();
      if (banner && banner.upWeight > 1) {
        const weights = list.map(c => (banner.match(c) ? banner.upWeight : 1));
        const sum = weights.reduce((a, b) => a + b, 0);
        let r = Math.random() * sum;
        for (let i = 0; i < list.length; i++) {
          r -= weights[i];
          if (r <= 0) return { card: list[i], hitUp: false };
        }
      }
      return { card: list[Math.floor(Math.random() * list.length)], hitUp: false };
    }

    function rollSingleWish() {
      wish.total += 1;
      wish.urPity += 1;
      wish.ssrPity += 1;
      wish.sinceLastUr += 1;

      const urChance = wish.urPity >= 30 ? 1 : (wish.urPity >= 24 ? 0.02 + (wish.urPity - 23) * 0.14 : 0.02);
      const r = Math.random();
      let rarity = 'R';
      if (r < urChance) {
        rarity = 'UR';
      } else if (wish.ssrPity >= 10 || r < urChance + 0.10) {
        rarity = 'SSR';
      } else if (r < urChance + 0.10 + 0.33) {
        rarity = 'SR';
      }

      if (rarity === 'UR') {
        wish.urIntervals.unshift(wish.sinceLastUr);
        wish.urIntervals = wish.urIntervals.slice(0, 40);
        wish.sinceLastUr = 0;
        wish.urPity = 0;
        wish.ssrPity = 0;
      } else if (rarity === 'SSR') {
        wish.ssrPity = 0;
      }

      const { card, hitUp } = pickCardOfRarity(rarity);
      const isNew = !wish.owned.includes(card.id);
      const prevTier = getCardTier(card.id);
      let dustGained = 0;
      if (isNew) {
        wish.owned.push(card.id);
        wish.counts[card.id] = 1;
      } else {
        wish.counts[card.id] = getCardCount(card.id) + 1;
        dustGained = DUST_GAIN[card.rarity] || 1;
        wish.dust += dustGained;
      }
      rememberCardMeta(card);
      const newTier = getCardTier(card.id);
      const awakenedTier = !isNew && newTier > prevTier ? newTier : 0;

      wish.history.unshift({
        id: card.id,
        title: card.title,
        rarity: card.rarity,
        isNew,
        hitUp,
        at: Date.now()
      });
      wish.history = wish.history.slice(0, 60);

      return { card, isNew, hitUp, dustGained, awakenedTier };
    }

    // ---------- 原神风全屏祈愿演出剧场 & 独立展示台状态机 ----------
    const meteorLayer = document.getElementById('wcMeteorLayer');
    const skyCanvas = document.getElementById('wcSkyCanvas');
    const flashVeil = document.getElementById('wcFlashVeil');
    const meteorHint = document.getElementById('wcMeteorHint');
    const revealLayer = document.getElementById('wcRevealLayer');
    const summaryLayer = document.getElementById('wcSummaryLayer');
    const pipsEl = document.getElementById('wcPips');
    const particlesEl = document.getElementById('wcParticles');
    const starRowEl = document.getElementById('wcStarRow');

    let cinemaMode = 'idle';
    let meteorRaf = 0;
    let meteorEndTimer = 0;
    let revealQueue = [];
    let revealIndex = 0;
    let revealTotalDust = 0;
    let soloCard = null;
    let soloReturnToSummary = false;

    function stopMeteor() {
      if (meteorRaf) { cancelAnimationFrame(meteorRaf); meteorRaf = 0; }
      if (meteorEndTimer) { clearTimeout(meteorEndTimer); meteorEndTimer = 0; }
      flashVeil?.classList.remove('is-on', 'is-ur', 'is-ssr', 'is-sr');
    }

    function openCinemaDialog() {
      if (!cinemaDlg) return;
      if (!cinemaDlg.open) cinemaDlg.showModal();
    }

    function closeCinema() {
      stopMeteor();
      turntable?.stop();
      cinemaMode = 'idle';
      if (meteorLayer) meteorLayer.hidden = true;
      if (revealLayer) revealLayer.hidden = true;
      if (summaryLayer) summaryLayer.hidden = true;
      heroCardEl?.classList.remove('is-auto-tilt', 'is-flipped', 'is-showing-back');
      if (cinemaDlg?.open) cinemaDlg.close();
    }

    function spawnRevealParticles(rarity) {
      if (!particlesEl) return;
      particlesEl.textContent = '';
      const palette = rarity === 'UR'
        ? ['#fff4a8', '#ffd04d', '#ff9ec4', '#ffffff']
        : (rarity === 'SSR' ? ['#f2ccff', '#c97dff', '#ff9edb', '#ffffff'] : ['#b8e4ff', '#ffffff', '#ffd6ec']);
      const count = rarity === 'UR' ? 26 : (rarity === 'SSR' ? 20 : 14);
      for (let i = 0; i < count; i++) {
        const dot = document.createElement('span');
        dot.className = 'wc-star-dot';
        dot.style.setProperty('--x', (Math.random() * 96 + 2).toFixed(1) + '%');
        dot.style.setProperty('--y', (Math.random() * 88 + 6).toFixed(1) + '%');
        dot.style.setProperty('--sz', (Math.random() * 5 + 3).toFixed(1) + 'px');
        dot.style.setProperty('--dur', (Math.random() * 2.6 + 2.6).toFixed(2) + 's');
        dot.style.setProperty('--delay', (Math.random() * 1.8).toFixed(2) + 's');
        dot.style.setProperty('--col', palette[i % palette.length]);
        particlesEl.append(dot);
      }
    }

    function renderStarPop(rarity) {
      if (!starRowEl) return;
      starRowEl.textContent = '';
      const n = STAR_COUNT[rarity] || 2;
      for (let i = 0; i < n; i++) {
        const s = document.createElement('span');
        s.textContent = '★';
        s.style.setProperty('--sd', (0.08 + i * 0.085).toFixed(3) + 's');
        starRowEl.append(s);
      }
    }

    function syncSleeveButtons() {
      const cur = wish.sleeve || 'none';
      document.querySelectorAll('#wcSleeveBar button').forEach(btn => {
        btn.classList.toggle('is-on', btn.dataset.sleeve === cur);
      });
      cardEl.dataset.sleeve = cur;
      if (heroCardEl) heroCardEl.dataset.sleeve = cur;
    }

    function syncSoloActionButtons() {
      const c = soloCard;
      const favBtn = document.getElementById('wcFavBtn');
      const targetBtn = document.getElementById('wcTargetBtn');
      if (favBtn && c) {
        const isFav = wish.favId === c.id;
        favBtn.textContent = isFav ? '📌 已设本命卡' : '📌 设为本命卡';
        favBtn.classList.toggle('is-on', isFav);
      }
      if (targetBtn && c) {
        const isTarget = wish.targetId === c.id;
        targetBtn.textContent = isTarget ? '🎯 定轨UP中' : '🎯 设为定轨UP';
        targetBtn.classList.toggle('is-on', isTarget);
      }
    }

    function renderSpotlightCard(card, opts = {}) {
      if (!revealLayer || !heroCardRefs || !card) return;
      soloCard = card;
      revealLayer.dataset.rarity = card.rarity;
      populateCardFace(card, heroCardRefs);

      heroCardEl.classList.remove('is-entering');
      const infoPanel = revealLayer.querySelector('.wc-info-panel');
      infoPanel?.classList.remove('is-entering');
      void heroCardEl.offsetWidth;
      heroCardEl.classList.add('is-entering');
      infoPanel?.classList.add('is-entering');

      spawnRevealParticles(card.rarity);
      renderStarPop(card.rarity);

      const rarityPill = document.getElementById('wcRarityPill');
      const altPill = document.getElementById('wcAltPill');
      const newPill = document.getElementById('wcNewPill');
      const upPill = document.getElementById('wcUpPill');
      const dustPill = document.getElementById('wcDustPill');
      const awakePill = document.getElementById('wcAwakePill');
      if (rarityPill) rarityPill.textContent = RARITY_LABEL[card.rarity] || card.rarity;
      if (altPill) {
        altPill.hidden = !card.isAltCard;
        if (card.isAltCard) altPill.textContent = card.altBadge || '⚗️ 异画限定';
      }
      if (newPill) newPill.hidden = !opts.isNew;
      if (upPill) upPill.hidden = !opts.hitUp;
      if (dustPill) {
        dustPill.hidden = !(opts.dustGained > 0);
        if (opts.dustGained > 0) dustPill.textContent = `✨ 重复转化 +${opts.dustGained} 星辉`;
      }
      if (awakePill) {
        awakePill.hidden = !opts.awakenedTier;
        if (opts.awakenedTier === 3) awakePill.textContent = '👑 觉醒满星鎏金框!';
        else if (opts.awakenedTier === 2) awakePill.textContent = '💎 觉醒碎钻闪卡!';
      }

      const titleEl = document.getElementById('wcTitle');
      const subEl = document.getElementById('wcSubtitle');
      const noteEl = document.getElementById('wcNote');
      if (titleEl) titleEl.textContent = card.title;
      if (subEl) subEl.textContent = `${card.no} · ${card.subtitle}`;
      if (noteEl) noteEl.textContent = card.note;

      turntable?.start();
      turntable?.reset(false);
      syncSleeveButtons();
      syncSoloActionButtons();
    }

    // ---------- 阶段 1：星空流星划过 + 蓝转紫/蓝转金演出 ----------
    function playMeteorCinema(maxRarity, isTen, onFinish) {
      if (!cinemaDlg || !meteorLayer || !skyCanvas) { onFinish(); return; }
      stopMeteor();
      cinemaMode = 'meteor';
      openCinemaDialog();
      meteorLayer.hidden = false;
      if (revealLayer) revealLayer.hidden = true;
      if (summaryLayer) summaryLayer.hidden = true;
      if (meteorHint) meteorHint.textContent = isTen ? '🌟 十连星愿升空中…' : '✨ 星光祈愿中…';

      const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      WishAudio.playMeteor(maxRarity);

      if (reduced) {
        if (flashVeil) {
          flashVeil.className = 'wc-flash-veil is-on ' + (maxRarity === 'UR' ? 'is-ur' : (maxRarity === 'SSR' ? 'is-ssr' : 'is-sr'));
        }
        meteorEndTimer = setTimeout(() => {
          stopMeteor();
          onFinish();
        }, 320);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = Math.max(320, window.innerWidth);
      const H = Math.max(320, window.innerHeight);
      skyCanvas.width = Math.floor(W * dpr);
      skyCanvas.height = Math.floor(H * dpr);
      const ctx = skyCanvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const stars = Array.from({ length: 95 }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        r: Math.random() * 1.9 + 0.5,
        phase: Math.random() * Math.PI * 2,
        speed: Math.random() * 0.05 + 0.02
      }));

      const sparks = [];
      const companions = isTen ? Array.from({ length: 9 }, (_, i) => ({
        delay: 0.04 + i * 0.032,
        spreadX: (Math.random() - 0.5) * W * 0.22,
        spreadY: (Math.random() - 0.5) * H * 0.16,
        size: 2.8 + Math.random() * 2.5
      })) : [];

      const p0 = { x: W * 0.1, y: H * 0.12 };
      const p1 = { x: W * 0.72, y: H * 0.2 };
      const p2 = { x: W * 0.5, y: H * 0.54 };
      const bezier = t => {
        const u = 1 - t;
        return {
          x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
          y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y
        };
      };

      const DURATION = maxRarity === 'UR' ? 2150 : (maxRarity === 'SSR' ? 1950 : 1700);
      const SHIFT_T = 0.40;
      const startTime = performance.now();
      let shifted = false;
      let flashed = false;

      function getPalette(shiftedNow) {
        if (!shiftedNow) return { core: '#ffffff', glow: '#6cc8ff', trail: 'rgba(116, 206, 255, ' };
        if (maxRarity === 'UR') return { core: '#fffbe0', glow: '#ffbe2e', trail: 'rgba(255, 204, 72, ' };
        if (maxRarity === 'SSR') return { core: '#fff0ff', glow: '#c874ff', trail: 'rgba(206, 128, 255, ' };
        return { core: '#ffffff', glow: '#78d4ff', trail: 'rgba(136, 214, 255, ' };
      }

      function frame(now) {
        if (cinemaMode !== 'meteor') return;
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / DURATION);

        const skyG = ctx.createRadialGradient(W * 0.5, H * 0.35, 30, W * 0.5, H * 0.5, Math.max(W, H) * 0.85);
        if (t >= SHIFT_T && maxRarity === 'UR') {
          skyG.addColorStop(0, '#362218');
          skyG.addColorStop(0.55, '#191436');
          skyG.addColorStop(1, '#080716');
        } else if (t >= SHIFT_T && maxRarity === 'SSR') {
          skyG.addColorStop(0, '#2a1548');
          skyG.addColorStop(0.55, '#141133');
          skyG.addColorStop(1, '#070615');
        } else {
          skyG.addColorStop(0, '#1c2458');
          skyG.addColorStop(0.55, '#0e1030');
          skyG.addColorStop(1, '#060614');
        }
        ctx.fillStyle = skyG;
        ctx.fillRect(0, 0, W, H);

        stars.forEach(s => {
          s.phase += s.speed;
          const a = 0.25 + 0.7 * (0.5 + 0.5 * Math.sin(s.phase));
          ctx.fillStyle = `rgba(255, 250, 240, ${a.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        });

        if (t >= SHIFT_T && !shifted) {
          shifted = true;
          if (meteorHint) {
            meteorHint.textContent = maxRarity === 'UR'
              ? '🌟 ★★★★★ 璀璨金光降临!!'
              : (maxRarity === 'SSR' ? '💜 ★★★★ 炫彩紫光闪耀!' : '✨ 星光祈愿达成!');
          }
        }

        const flightT = Math.min(1, t / 0.86);
        const easeT = flightT < 0.5 ? 2 * flightT * flightT : 1 - Math.pow(-2 * flightT + 2, 2) / 2;
        const pos = bezier(easeT);
        const pal = getPalette(shifted);

        if (shifted) {
          const ringP = Math.min(1, (t - SHIFT_T) / 0.28);
          if (ringP < 1) {
            const shiftPos = bezier(0.42);
            ctx.save();
            ctx.strokeStyle = pal.trail + (1 - ringP).toFixed(2) + ')';
            ctx.lineWidth = (1 - ringP) * (maxRarity === 'UR' ? 10 : 6);
            ctx.beginPath();
            ctx.arc(shiftPos.x, shiftPos.y, 18 + ringP * Math.min(W, H) * 0.42, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }

        companions.forEach(cm => {
          const ct = Math.max(0, Math.min(1, (flightT - cm.delay) / (1 - cm.delay)));
          if (ct <= 0 || ct >= 0.99) return;
          const cp = bezier(ct);
          const cx = cp.x + cm.spreadX * (1 - ct * 0.65);
          const cy = cp.y + cm.spreadY * (1 - ct * 0.65);
          const prev = bezier(Math.max(0, ct - 0.08));
          const px = prev.x + cm.spreadX * (1 - Math.max(0, ct - 0.08) * 0.65);
          const py = prev.y + cm.spreadY * (1 - Math.max(0, ct - 0.08) * 0.65);
          const cg = ctx.createLinearGradient(px, py, cx, cy);
          cg.addColorStop(0, pal.trail + '0)');
          cg.addColorStop(1, pal.trail + '0.82)');
          ctx.strokeStyle = cg;
          ctx.lineWidth = cm.size;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(cx, cy);
          ctx.stroke();
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(cx, cy, cm.size * 0.85, 0, Math.PI * 2);
          ctx.fill();
        });

        const tailSteps = 22;
        for (let i = 0; i < tailSteps; i++) {
          const f1 = Math.max(0, easeT - (i / tailSteps) * 0.28);
          const f2 = Math.max(0, easeT - ((i + 1) / tailSteps) * 0.28);
          const a1 = bezier(f1);
          const a2 = bezier(f2);
          const alpha = (1 - i / tailSteps) * 0.88;
          ctx.strokeStyle = pal.trail + alpha.toFixed(2) + ')';
          ctx.lineWidth = (1 - i / tailSteps) * (maxRarity === 'UR' ? 18 : 13);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(a1.x, a1.y);
          ctx.lineTo(a2.x, a2.y);
          ctx.stroke();
        }

        if (flightT < 0.96) {
          const emitCount = maxRarity === 'UR' && shifted ? 5 : 3;
          for (let i = 0; i < emitCount; i++) {
            sparks.push({
              x: pos.x + (Math.random() - 0.5) * 14,
              y: pos.y + (Math.random() - 0.5) * 14,
              vx: (Math.random() - 0.5) * 3.4,
              vy: (Math.random() - 0.5) * 3.4,
              life: 1,
              r: Math.random() * 3.2 + 1.2,
              col: pal.trail
            });
          }
        }
        for (let i = sparks.length - 1; i >= 0; i--) {
          const sp = sparks[i];
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.life -= 0.032;
          if (sp.life <= 0) { sparks.splice(i, 1); continue; }
          ctx.fillStyle = sp.col + sp.life.toFixed(2) + ')';
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.r * sp.life, 0, Math.PI * 2);
          ctx.fill();
        }

        const glowR = (maxRarity === 'UR' && shifted) ? 74 : 52;
        const headG = ctx.createRadialGradient(pos.x, pos.y, 2, pos.x, pos.y, glowR);
        headG.addColorStop(0, pal.core);
        headG.addColorStop(0.32, pal.glow);
        headG.addColorStop(1, pal.trail + '0)');
        ctx.fillStyle = headG;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, glowR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        const crossLen = (maxRarity === 'UR' && shifted) ? 38 : 24;
        ctx.beginPath();
        ctx.moveTo(pos.x - crossLen, pos.y);
        ctx.lineTo(pos.x + crossLen, pos.y);
        ctx.moveTo(pos.x, pos.y - crossLen);
        ctx.lineTo(pos.x, pos.y + crossLen);
        ctx.stroke();

        if (t >= 0.82 && !flashed) {
          flashed = true;
          if (flashVeil) {
            flashVeil.className = 'wc-flash-veil is-on ' + (maxRarity === 'UR' ? 'is-ur' : (maxRarity === 'SSR' ? 'is-ssr' : 'is-sr'));
          }
        }

        if (t < 1) {
          meteorRaf = requestAnimationFrame(frame);
        } else {
          stopMeteor();
          onFinish();
        }
      }
      meteorRaf = requestAnimationFrame(frame);
    }

    // ---------- 阶段 2：逐张揭晓（单抽 / 十连 1→10） ----------
    function renderRevealPips() {
      if (!pipsEl) return;
      pipsEl.textContent = '';
      if (revealQueue.length <= 1) return;
      revealQueue.forEach((item, idx) => {
        const pip = document.createElement('span');
        pip.className = 'wc-pip'
          + (idx < revealIndex ? ' is-done r-' + item.card.rarity : '')
          + (idx === revealIndex ? ' is-now' : '');
        pipsEl.append(pip);
      });
    }

    function showRevealStep(idx) {
      if (!revealLayer) return;
      cinemaMode = 'reveal';
      revealIndex = idx;
      const item = revealQueue[idx];
      if (!item) { showSummaryWall(); return; }

      if (meteorLayer) meteorLayer.hidden = true;
      if (summaryLayer) summaryLayer.hidden = true;
      revealLayer.hidden = false;

      const modeBadge = document.getElementById('wcModeBadge');
      const skipBtn = document.getElementById('wcRevealSkipBtn');
      const backSumBtn = document.getElementById('wcBackSummaryBtn');
      const prevBtn = document.getElementById('wcPrevCardBtn');
      const nextBtn = document.getElementById('wcNextCardBtn');
      const footer = document.getElementById('wcRevealFooter');
      const tapTip = document.getElementById('wcTapTip');
      const nextCta = document.getElementById('wcNextRevealBtn');

      if (modeBadge) {
        modeBadge.textContent = revealQueue.length > 1
          ? `✨ 十连逐张揭晓 · 第 ${idx + 1} / ${revealQueue.length} 张`
          : '✨ 祈愿出货 · 独立展示';
      }
      if (skipBtn) skipBtn.hidden = revealQueue.length <= 1;
      if (backSumBtn) backSumBtn.hidden = true;
      if (prevBtn) prevBtn.hidden = true;
      if (nextBtn) nextBtn.hidden = true;
      if (footer) footer.hidden = false;

      const isLast = idx >= revealQueue.length - 1;
      if (tapTip) {
        tapTip.textContent = revealQueue.length > 1
          ? (isLast ? '最后一张啦！点击继续查看十连光柱结算墙 🌟' : '点击空白处或按空格键继续揭晓下一张 →')
          : '滑动卡面体验 3D 彩虹镭射，点击卡片可翻看背面！';
      }
      if (nextCta) {
        nextCta.textContent = revealQueue.length > 1
          ? (isLast ? '查看十连光柱结算 🌟' : `下一张 (${idx + 2}/${revealQueue.length}) →`)
          : '收入集卡册 ✨';
      }

      renderRevealPips();
      renderSpotlightCard(item.card, item);
      WishAudio.playReveal(item.card.rarity);
    }

    function advanceReveal() {
      if (cinemaMode !== 'reveal') return;
      if (revealIndex + 1 < revealQueue.length) {
        showRevealStep(revealIndex + 1);
      } else if (revealQueue.length > 1) {
        showSummaryWall();
      } else {
        closeCinema();
      }
    }

    // ---------- 阶段 3：原神风十连光柱结算墙 ----------
    function showSummaryWall() {
      if (!summaryLayer || !lastTenResults) { closeCinema(); return; }
      stopMeteor();
      cinemaMode = 'summary';
      openCinemaDialog();
      if (meteorLayer) meteorLayer.hidden = true;
      if (revealLayer) revealLayer.hidden = true;
      summaryLayer.hidden = false;

      const metaEl = document.getElementById('wcSummaryMeta');
      const pillarsEl = document.getElementById('wcPillars');
      const newCount = lastTenResults.filter(x => x.isNew).length;
      const hasUr = lastTenResults.some(x => x.card.rarity === 'UR');
      if (metaEl) {
        metaEl.textContent = `新收录 ${newCount} 张 · 重复转化 +${lastTenDust} 星辉 · 点击任意光柱可单独高清赏析`;
      }
      if (pillarsEl) {
        pillarsEl.textContent = '';
        lastTenResults.forEach((item, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'wc-pillar r-' + item.card.rarity;
          btn.style.setProperty('--pd', (idx * 0.055).toFixed(3) + 's');
          btn.title = `点击单独赏析：${item.card.title}`;

          const beam = document.createElement('span');
          beam.className = 'wc-pillar-beam';
          const art = document.createElement('div');
          art.className = 'wc-pillar-art' + (item.card.isPhotoCard ? '' : ' is-plush');
          const img = document.createElement('img');
          img.src = item.card.image;
          img.alt = item.card.title;
          img.draggable = false;
          art.append(img);

          const st = document.createElement('span');
          st.className = 'wc-pillar-stars';
          st.textContent = starsText(item.card.rarity);
          const nm = document.createElement('span');
          nm.className = 'wc-pillar-name';
          nm.textContent = item.card.title.slice(0, 10);
          const sb = document.createElement('span');
          sb.className = 'wc-pillar-sub';
          sb.textContent = `${item.card.rarity} · ${item.card.no}`;

          btn.append(beam, art, st, nm, sb);
          if (item.isNew) {
            const nw = document.createElement('span');
            nw.className = 'wc-pillar-tag';
            nw.textContent = 'NEW';
            btn.append(nw);
          }
          if (item.hitUp) {
            const up = document.createElement('span');
            up.className = 'wc-pillar-tag is-up';
            up.textContent = 'UP';
            btn.append(up);
          }
          btn.addEventListener('click', () => {
            showCard(item.card);
            openSoloShowcase(item.card, true);
          });
          pillarsEl.append(btn);
        });
      }
      WishAudio.playSummary(hasUr);
    }

    // ---------- 每张小卡独立全屏展示台 ----------
    function getOwnedCardsOrdered() {
      const all = getAllCards();
      const owned = all.filter(c => wish.owned.includes(c.id));
      return owned.length ? owned : all.slice();
    }

    function openSoloShowcase(card, returnToSummary = false) {
      if (!cinemaDlg || !revealLayer || !card) return;
      stopMeteor();
      cinemaMode = 'solo';
      soloReturnToSummary = Boolean(returnToSummary);
      openCinemaDialog();
      if (meteorLayer) meteorLayer.hidden = true;
      if (summaryLayer) summaryLayer.hidden = true;
      revealLayer.hidden = false;

      const list = getOwnedCardsOrdered();
      const idx = list.findIndex(x => x.id === card.id);
      const modeBadge = document.getElementById('wcModeBadge');
      const skipBtn = document.getElementById('wcRevealSkipBtn');
      const backSumBtn = document.getElementById('wcBackSummaryBtn');
      const prevBtn = document.getElementById('wcPrevCardBtn');
      const nextBtn = document.getElementById('wcNextCardBtn');
      const footer = document.getElementById('wcRevealFooter');

      if (pipsEl) pipsEl.textContent = '';
      if (modeBadge) {
        modeBadge.textContent = idx >= 0
          ? `🔍 单卡独立展示台 · ${idx + 1} / ${list.length}`
          : '🔍 单卡独立展示台';
      }
      if (skipBtn) skipBtn.hidden = true;
      if (backSumBtn) backSumBtn.hidden = !soloReturnToSummary;
      if (prevBtn) prevBtn.hidden = list.length <= 1;
      if (nextBtn) nextBtn.hidden = list.length <= 1;
      if (footer) footer.hidden = true;

      renderSpotlightCard(card, { isNew: false, hitUp: false, dustGained: 0, awakenedTier: 0 });
    }

    function stepSoloCard(delta) {
      if (cinemaMode !== 'solo' || !soloCard) return;
      const list = getOwnedCardsOrdered();
      if (list.length <= 1) return;
      const idx = list.findIndex(x => x.id === soloCard.id);
      const nextIdx = ((idx < 0 ? 0 : idx) + delta + list.length) % list.length;
      const nextCard = list[nextIdx];
      showCard(nextCard);
      openSoloShowcase(nextCard, soloReturnToSummary);
      WishAudio.playFlip();
    }

    function renderTenResults(results, totalDust) {
      const box = document.getElementById('wishTenBox');
      const grid = document.getElementById('wishTenGrid');
      const title = document.getElementById('wishTenTitle');
      if (!box || !grid) return;
      const newCount = results.filter(x => x.isNew).length;
      if (title) title.textContent = `🌟 十连祈愿结果（新卡 ${newCount} 张 · 重复转化 +${totalDust} 星辉）`;
      grid.textContent = '';
      results.forEach(item => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'wish-ten-item r-' + item.card.rarity;
        b.title = `点击单独展示：${item.card.title}`;
        const im = document.createElement('img');
        im.src = item.card.image;
        im.alt = item.card.title;
        im.draggable = false;
        const t = document.createElement('span');
        t.textContent = `${item.card.rarity} ${item.card.title.slice(0, 5)}`;
        b.append(im, t);
        if (item.isNew) {
          const nw = document.createElement('em');
          nw.textContent = 'NEW';
          b.append(nw);
        }
        b.addEventListener('click', () => {
          showCard(item.card);
          openSoloShowcase(item.card, false);
        });
        grid.append(b);
      });
      box.hidden = false;
    }

    function drawCards(count) {
      if (!pool.length) return false;
      const tx = commitWishMutation(() => {
        const results = [];
        let best = null;
        let totalDust = 0;
        for (let i = 0; i < count; i++) {
          const res = rollSingleWish();
          results.push(res);
          totalDust += res.dustGained;
          if (!best || (RANK_ORD[res.card.rarity] || 0) > (RANK_ORD[best.rarity] || 0)) best = res.card;
        }
        return { results, best, totalDust };
      }, '浏览器存储空间不足或无痕模式禁用，本次祈愿未保存，已自动回滚');
      if (!tx.ok || !tx.value) return false;
      const { results, best, totalDust } = tx.value;
      showCard(best);
      if (count >= 10) {
        lastTenResults = results;
        lastTenDust = totalDust;
        renderTenResults(results, totalDust);
      }

      const newCount = results.filter(x => x.isNew).length;
      if (best.rarity === 'UR') {
        playApi?.unlock3500?.('抽中金光 UR 闪卡！');
        notifyToast(`🌟 金光出货！欧气爆棚抽中【UR】${best.title}！`);
      } else if (count >= 10) {
        notifyToast(`💜 十连完成！最高【${best.rarity}】· 新卡 ${newCount} 张 · 星辉 +${totalDust}`);
      } else {
        notifyToast(newCount ? `✨ 新收录【${best.rarity}】${best.title}！` : `✨ 抽中【${best.rarity}】${best.title}（重复转化 +${totalDust} 星辉）`);
      }
      playApi?.addXp?.(count >= 10 ? 15 : 4);

      revealQueue = results;
      revealTotalDust = totalDust;
      playMeteorCinema(best.rarity, count >= 10, () => {
        showRevealStep(0);
      });
      return true;
    }
    triggerWishFn = (count = 1) => Boolean(drawCards(count));

    // ---------- 7 大扩展玩法渲染与交互 ----------
    let activeTab = 'wish';
    let albumPageIdx = 0;
    let albumSlotIdx = 0;
    let forgeSelectedIds = [];
    let pendingGift = null;

    function switchWishTab(tabKey) {
      activeTab = tabKey;
      document.querySelectorAll('#wishModeTabs button[data-wish-tab]').forEach(btn => {
        const on = btn.dataset.wishTab === tabKey;
        btn.classList.toggle('is-on', on);
        btn.setAttribute('aria-selected', String(on));
      });
      document.querySelectorAll('.wish-tab-panel[data-tab-panel]').forEach(panel => {
        panel.hidden = panel.dataset.tabPanel !== tabKey;
      });
      if (tabKey === 'album') renderAlbum();
      else if (tabKey === 'daily') renderDaily();
      else if (tabKey === 'forge') renderForge();
      else if (tabKey === 'gift') renderGiftPanel();
    }

    // (4) 限时主题 UP 卡池渲染
    function renderBanners() {
      const bar = document.getElementById('wishBannerBar');
      const note = document.getElementById('wishBannerNote');
      if (!bar) return;
      const list = plus.BANNERS || [];
      const cur = getActiveBanner();
      bar.textContent = '';
      list.forEach(b => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'wish-banner-card' + (b.id === cur.id ? ' is-on' : '');
        btn.dataset.theme = b.theme || 'standard';
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', String(b.id === cur.id));
        const top = document.createElement('div');
        top.className = 'wish-banner-top';
        const nm = document.createElement('span');
        nm.textContent = b.name;
        const bd = document.createElement('span');
        bd.className = 'wish-banner-badge';
        bd.textContent = b.badge;
        top.append(nm, bd);
        btn.append(top);
        btn.addEventListener('click', () => {
          wish.bannerId = b.id;
          saveWish();
          renderBanners();
          WishAudio.playFlip();
          notifyToast(`🎰 已切换祈愿池：【${b.name}】`);
        });
        bar.append(btn);
      });
      if (note) note.textContent = `🎰 当前卡池：${cur.tagline}`;
    }

    // (1) DIY 活页手账卡册渲染
    function renderAlbum() {
      if (!wish.albumPages.length) wish.albumPages = defaultAlbumPages();
      albumPageIdx = Math.max(0, Math.min(wish.albumPages.length - 1, albumPageIdx));
      const page = wish.albumPages[albumPageIdx];
      const book = document.getElementById('albumBook');
      const grid = document.getElementById('albumGrid');
      const picker = document.getElementById('albumPickerGrid');
      const titleInp = document.getElementById('albumTitleInput');
      const sheetTitle = document.getElementById('albumSheetTitle');
      const pageInd = document.getElementById('albumPageInd');
      const slotLbl = document.getElementById('albumSlotLabel');
      if (!grid || !picker) return;

      if (book) book.dataset.theme = page.theme || 'cream';
      if (titleInp && titleInp.value !== page.title) titleInp.value = page.title;
      if (sheetTitle) sheetTitle.textContent = page.title || '我的练舞室活页手账';
      if (pageInd) pageInd.textContent = `第 ${albumPageIdx + 1} / ${wish.albumPages.length} 页`;
      if (slotLbl) slotLbl.textContent = `第 ${albumSlotIdx + 1} 格`;
      document.querySelectorAll('#albumThemePills button').forEach(b => {
        b.classList.toggle('is-on', b.dataset.albumTheme === page.theme);
      });

      grid.textContent = '';
      for (let i = 0; i < 9; i++) {
        const cid = page.slots[i];
        const card = cid ? findCardById(cid) : null;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'album-slot' + (i === albumSlotIdx ? ' is-selected' : '');
        btn.title = card ? `第 ${i + 1} 格：${card.title}（选中后可在右侧替换，双击进 360° 赏析）` : `点击选中第 ${i + 1} 格透明卡袋`;
        if (card) {
          const im = document.createElement('img');
          im.src = card.image;
          im.alt = card.title;
          im.className = card.isPhotoCard ? '' : 'is-plush';
          im.draggable = false;
          const st = document.createElement('strong');
          st.textContent = card.title.slice(0, 7);
          btn.append(im, st);
          btn.addEventListener('dblclick', () => openSoloShowcase(card, false));
        } else {
          const em = document.createElement('span');
          em.className = 'album-slot-empty';
          em.textContent = `＋ 卡位 ${i + 1}`;
          btn.append(em);
        }
        btn.addEventListener('click', () => {
          albumSlotIdx = i;
          renderAlbum();
        });
        grid.append(btn);
      }

      picker.textContent = '';
      const owned = getAllCards().filter(c => wish.owned.includes(c.id));
      if (!owned.length) {
        const tip = document.createElement('div');
        tip.style.cssText = 'grid-column:1/-1;font-size:12px;color:var(--muted);padding:12px 4px';
        tip.textContent = '还没有已解锁的小卡，先去祈愿抽几张或领今日免费锦鲤卡吧～';
        picker.append(tip);
        return;
      }
      owned.forEach(c => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'album-pick-btn';
        b.title = `放入第 ${albumSlotIdx + 1} 格：${c.title}`;
        const im = document.createElement('img');
        im.src = c.image; im.alt = c.title; im.draggable = false;
        const tx = document.createElement('span');
        tx.textContent = `${c.rarity} ${c.title.slice(0, 5)}`;
        b.append(im, tx);
        b.addEventListener('click', () => {
          const prevSlotIdx = albumSlotIdx;
          const tx = commitWishMutation(() => {
            wish.albumPages[albumPageIdx].slots[albumSlotIdx] = c.id;
          }, '浏览器存储空间不足，活页卡位未能保存');
          if (!tx.ok) {
            albumSlotIdx = prevSlotIdx;
            renderAlbum();
            return;
          }
          albumSlotIdx = (albumSlotIdx + 1) % 9;
          renderAlbum();
          WishAudio.playFlip();
        });
        picker.append(b);
      });
    }

    // (5) 每日签到 + 每日免费锦鲤一抽
    function syncDailyDot() {
      const dot = document.getElementById('wishDailyDot');
      if (!dot) return;
      const today = getTodayDateKey();
      const done = Boolean(wish.daily && wish.daily.date === today);
      const checkedIn = profile ? profile.getCheckin().checkedInToday : true;
      dot.textContent = done ? '已领' : (checkedIn ? '免费' : '签到');
      dot.classList.toggle('is-done', done);
      syncProfileBar();
    }

    function renderDaily() {
      syncDailyDot();
      const body = document.getElementById('dailyBody');
      if (!body) return;
      body.textContent = '';
      const today = getTodayDateKey();
      const ck = profile ? profile.getCheckin() : { checkedInToday: true, streak: 0, totalDays: 0 };
      if (wish.daily && wish.daily.date === today) {
        const card = findCardById(wish.daily.cardId) || pool[0];
        const box = document.createElement('div');
        box.className = 'daily-result-card';
        const artBtn = document.createElement('button');
        artBtn.type = 'button';
        artBtn.className = 'daily-art-btn';
        if (card) {
          const im = document.createElement('img');
          im.src = card.image; im.alt = card.title; im.draggable = false;
          const sp = document.createElement('span');
          sp.textContent = '🔍 360° 赏析';
          artBtn.append(im, sp);
          artBtn.addEventListener('click', () => openSoloShowcase(card, false));
        }
        const info = document.createElement('div');
        const rk = document.createElement('span');
        rk.className = 'daily-rank';
        rk.textContent = wish.daily.rank;
        const tp = document.createElement('p');
        tp.className = 'daily-tip';
        tp.textContent = `今日锦鲤小卡：【${card?.rarity || 'SR'}】${card?.title || ''} — ${wish.daily.tip}`;
        const pills = document.createElement('div');
        pills.className = 'daily-pills';
        const p1 = document.createElement('span'); p1.textContent = `🍽️ 今日干饭推荐：${wish.daily.food}`;
        const p2 = document.createElement('span'); p2.textContent = `💃 幸运舞台：${wish.daily.song}`;
        const p3 = document.createElement('span'); p3.textContent = '🐾 桌宠亲密度 +12 已到账';
        pills.append(p1, p2, p3);
        if (ck.streak > 0) {
          const p4 = document.createElement('span');
          p4.textContent = `📅 已连签 ${ck.streak} 天（累计 ${ck.totalDays} 天）`;
          pills.append(p4);
        }
        info.append(rk, tp, pills);
        box.append(artBtn, info);
        body.append(box);
        return;
      }

      if (profile && !ck.checkedInToday) {
        const gate = document.createElement('div');
        gate.className = 'daily-checkin-gate';
        const hint = document.createElement('p');
        hint.className = 'daily-checkin-hint';
        hint.textContent = ck.totalDays > 0
          ? `你已累计在练舞室签到 ${ck.totalDays} 天！先完成今日签到（+3 星辉 / +8 亲密度），即可解锁今日免费锦鲤首抽 🎏`
          : '先完成今日练舞室签到（送 +3 星辉 & +8 桌宠亲密度），即可解锁今日免费锦鲤首抽 & 运势签 🎏';
        const checkBtn = document.createElement('button');
        checkBtn.type = 'button';
        checkBtn.className = 'st-btn-primary daily-draw-btn';
        checkBtn.textContent = '📅 立即每日签到 · 解锁免费锦鲤首抽';
        checkBtn.addEventListener('click', () => {
          performDailyCheckin();
        });
        gate.append(hint, checkBtn);
        body.append(gate);
        return;
      }

      if (ck.streak > 0) {
        const okTip = document.createElement('p');
        okTip.className = 'daily-checkin-hint';
        okTip.textContent = `✅ 今日已签到（连签 ${ck.streak} 天）· 免费锦鲤首抽已解锁！`;
        body.append(okTip);
      }

      const drawBtn = document.createElement('button');
      drawBtn.type = 'button';
      drawBtn.className = 'st-btn-wish10 daily-draw-btn';
      drawBtn.textContent = '🔮 立即抽取今日免费锦鲤小卡 & 运势签';
      drawBtn.addEventListener('click', executeDailyKoiDraw);
      body.append(drawBtn);
    }

    // (6) 隐藏异画卡熔炼工坊（三合一炼金）
    function getSpareCards() {
      return pool.filter(c => getCardCount(c.id) >= 2).map(c => ({
        card: c,
        spare: getCardCount(c.id) - 1
      }));
    }

    function renderForge() {
      const slotsEl = document.getElementById('forgeSlots');
      const srcEl = document.getElementById('forgeSourceGrid');
      const runBtn = document.getElementById('forgeRunBtn');
      const cntEl = document.getElementById('forgeAltCount');
      if (!slotsEl || !srcEl || !runBtn) return;

      if (cntEl) cntEl.textContent = `⚗️ 已解锁异画 ${(wish.altCards || []).length} 张`;

      // 校验已选槽位未超出当前多余张数
      const usedMap = {};
      forgeSelectedIds = forgeSelectedIds.filter(id => {
        const avail = Math.max(0, getCardCount(id) - 1);
        const used = usedMap[id] || 0;
        if (used < avail) { usedMap[id] = used + 1; return true; }
        return false;
      });

      slotsEl.textContent = '';
      for (let i = 0; i < 3; i++) {
        const cid = forgeSelectedIds[i];
        const card = cid ? findCardById(cid) : null;
        const slot = document.createElement('button');
        slot.type = 'button';
        slot.className = 'forge-slot' + (card ? ' is-filled' : '');
        if (card) {
          const im = document.createElement('img');
          im.src = card.image; im.alt = card.title; im.draggable = false;
          const sp = document.createElement('span');
          sp.textContent = card.title.slice(0, 6);
          slot.append(im, sp);
          slot.title = '点击移出熔炼槽';
          slot.addEventListener('click', () => {
            forgeSelectedIds.splice(i, 1);
            renderForge();
          });
        } else {
          slot.textContent = `✨ 槽位 ${i + 1}`;
        }
        slotsEl.append(slot);
      }

      const ready = forgeSelectedIds.length === 3;
      runBtn.disabled = !ready;
      runBtn.textContent = ready ? '⚗️ 注入星辉 · 熔炼隐藏异画闪卡！' : `⚗️ 还差 ${3 - forgeSelectedIds.length} 张多余重复卡`;

      srcEl.textContent = '';
      const spares = getSpareCards();
      if (!spares.length) {
        const empty = document.createElement('div');
        empty.style.cssText = 'grid-column:1/-1;font-size:12px;color:var(--muted);padding:12px 4px';
        empty.textContent = '暂无多余重复卡（抽到同一张卡 ≥ 2 张后，多出的卡片会自动出现在这里，绝不消耗你的最后 1 张收藏卡！）。';
        srcEl.append(empty);
        return;
      }
      spares.forEach(({ card, spare }) => {
        const inSlot = forgeSelectedIds.filter(x => x === card.id).length;
        const left = spare - inSlot;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'forge-src-btn';
        btn.disabled = left <= 0 || forgeSelectedIds.length >= 3;
        const im = document.createElement('img');
        im.src = card.image; im.alt = card.title; im.draggable = false;
        const nm = document.createElement('span');
        nm.textContent = `${card.rarity} ${card.title.slice(0, 6)}`;
        const sp = document.createElement('span');
        sp.className = 'forge-src-spare';
        sp.textContent = `多余 ×${left}`;
        btn.append(im, nm, sp);
        btn.addEventListener('click', () => {
          if (forgeSelectedIds.length >= 3 || left <= 0) return;
          forgeSelectedIds.push(card.id);
          renderForge();
          WishAudio.playFlip();
        });
        srcEl.append(btn);
      });
    }

    function runAlchemyForge() {
      if (forgeSelectedIds.length !== 3) return;
      if ((wish.altCards || []).length >= MAX_ALT_CARDS) {
        notifyToast(`⚗️ 异画卡槽已达上限（${MAX_ALT_CARDS} 张），本次未消耗重复卡`);
        return;
      }
      const cauldron = document.querySelector('.forge-cauldron');
      cauldron?.classList.remove('is-forging');
      void cauldron?.offsetWidth;
      cauldron?.classList.add('is-forging');

      // 快照旧状态，确保存储失败时可完整回滚
      const prevCounts = Object.assign({}, wish.counts);
      const prevOwned = wish.owned.slice();
      const prevAltCards = wish.altCards.slice();

      // 扣除 3 张多余重复卡
      const pickBaseId = forgeSelectedIds[Math.floor(Math.random() * 3)];
      const consumedIds = forgeSelectedIds.slice();
      consumedIds.forEach(id => {
        wish.counts[id] = Math.max(1, getCardCount(id) - 1);
      });
      forgeSelectedIds = [];

      const styles = plus.ALT_STYLES || [{ key: 'vintage' }];
      const ownedAltKeys = new Set((wish.altCards || []).filter(a => a.baseId === pickBaseId).map(a => a.styleKey));
      const freshStyles = styles.filter(s => !ownedAltKeys.has(s.key));
      const chosenStyle = (freshStyles.length ? freshStyles : styles)[Math.floor(Math.random() * (freshStyles.length ? freshStyles : styles).length)];

      const altId = `alt-${pickBaseId}-${chosenStyle.key}-${Date.now().toString(36).slice(-4)}`;
      wish.altCards.unshift({ id: altId, baseId: pickBaseId, styleKey: chosenStyle.key, createdAt: Date.now() });
      wish.owned.push(altId);
      wish.counts[altId] = 1;
      if (!saveWish()) {
        wish.counts = prevCounts;
        wish.owned = prevOwned;
        wish.altCards = prevAltCards;
        forgeSelectedIds = consumedIds;
        notifyToast('浏览器存储写入失败，熔炼已撤销，未消耗重复卡');
        renderForge();
        return;
      }

      const forgedCard = findCardById(altId);
      renderBinder();
      renderForge();
      if (forgedCard) {
        showCard(forgedCard);
        playApi?.addXp?.(16);
        notifyToast(`⚗️ 异画熔炼成功！诞生稀有隐藏闪卡【${forgedCard.title}】！`);
        revealQueue = [{ card: forgedCard, isNew: true, hitUp: false, dustGained: 0, awakenedTier: 0 }];
        revealTotalDust = 0;
        playMeteorCinema(forgedCard.rarity, false, () => showRevealStep(0));
      }
    }

    // (3) 盲盒互赠 & 撕开快递袋拆卡
    function renderGiftPanel() {
      const sel = document.getElementById('giftCardSelect');
      if (!sel) return;
      const spares = getSpareCards();
      sel.textContent = '';
      if (!spares.length) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = '暂无多余重复卡（先抽几发重复卡即可打包寄出）';
        sel.append(opt);
      } else {
        spares.forEach(({ card, spare }) => {
          const opt = document.createElement('option');
          opt.value = card.id;
          opt.textContent = `[${card.rarity}] ${card.title}（多余 ×${spare}）`;
          sel.append(opt);
        });
      }
    }

    function stageGiftEnvelope(decoded, isDemo = false) {
      const env = document.getElementById('giftEnvelope');
      const fromEl = document.getElementById('giftEnvFrom');
      const msgEl = document.getElementById('giftEnvMsg');
      if (!env || !decoded) return;
      pendingGift = { ...decoded, isDemo };
      env.classList.remove('is-ripping');
      env.hidden = false;
      if (fromEl) fromEl.textContent = `来自：${decoded.from}`;
      if (msgEl) msgEl.textContent = `“${decoded.msg}”`;
      WishAudio.playFlip();
    }

    // ---------- 交互事件绑定 ----------
    bind3DTilt(cardEl);
    document.getElementById('holoImg')?.addEventListener('dragstart', e => e.preventDefault());
    if (heroCardEl) {
      document.getElementById('wcImg')?.addEventListener('dragstart', e => e.preventDefault());
      if (!turntable) {
        bind3DTilt(heroCardEl);
        heroCardEl.addEventListener('click', e => {
          e.stopPropagation();
          heroCardEl.classList.toggle('is-flipped');
          WishAudio.playFlip();
        });
      }
    }

    const flipBtn = document.getElementById('holoFlipBtn');
    function flipCard() {
      const flipped = cardEl.classList.toggle('is-flipped');
      flipBtn?.setAttribute('aria-pressed', String(flipped));
      WishAudio.playFlip();
    }
    cardEl.addEventListener('click', flipCard);
    flipBtn?.addEventListener('click', flipCard);
    document.getElementById('holoSoloBtn')?.addEventListener('click', () => {
      if (currentCard) openSoloShowcase(currentCard, false);
    });
    document.getElementById('holoExportBtn')?.addEventListener('click', () => {
      if (currentCard) exportPhotocardPng(currentCard);
    });
    document.getElementById('holoDraw1Btn')?.addEventListener('click', () => drawCards(1));
    document.getElementById('holoDraw10Btn')?.addEventListener('click', () => drawCards(10));
    document.getElementById('wishDailyKoiBtn')?.addEventListener('click', () => {
      if (!profile) { executeDailyKoiDraw(); return; }
      const ck = profile.getCheckin();
      if (!ck.checkedInToday) {
        performDailyCheckin();
      } else {
        executeDailyKoiDraw();
      }
    });
    document.getElementById('wishBackupToggle')?.addEventListener('click', e => {
      const box = document.getElementById('wishBackupBox');
      if (!box) return;
      box.hidden = !box.hidden;
      e.currentTarget.setAttribute('aria-expanded', String(!box.hidden));
      e.currentTarget.classList.toggle('is-on', !box.hidden);
    });
    document.getElementById('wishExportCodeBtn')?.addEventListener('click', async () => {
      if (!profile) return;
      const code = profile.exportBackup();
      const input = document.getElementById('wishBackupInput');
      if (input) input.value = code;
      try {
        await navigator.clipboard.writeText(code);
        notifyToast('💾 本地存档码已复制到剪贴板，可粘贴到新设备恢复～');
      } catch {
        notifyToast('💾 已生成本地存档码，请手动复制输入框内容～');
      }
    });
    document.getElementById('wishImportCodeBtn')?.addEventListener('click', () => {
      if (!profile) return;
      const input = document.getElementById('wishBackupInput');
      const code = input ? input.value : '';
      if (!code.trim()) {
        notifyToast('请先粘贴以 HSM4- 开头的存档码再导入～');
        return;
      }
      const res = profile.importBackup(code);
      if (!res.ok) {
        notifyToast(res.error || '导入失败');
        return;
      }
      notifyToast('🎉 存档导入成功，已同步小卡册、签到、桌宠与点赞记录！');
    });
    document.getElementById('wishTenClose')?.addEventListener('click', () => {
      const box = document.getElementById('wishTenBox');
      if (box) box.hidden = true;
    });
    document.getElementById('wishTenReplay')?.addEventListener('click', () => {
      if (lastTenResults) showSummaryWall();
    });
    const exportCurrentTenReport = () => {
      if (!lastTenResults) { notifyToast('先抽一次十连再生成晒欧战报哦～'); return; }
      const newCount = lastTenResults.filter(x => x.isNew).length;
      plus.exportTenReportPng?.(lastTenResults, {
        newCount,
        totalDust: lastTenDust,
        totalPulls: wish.total,
        bannerName: getActiveBanner().name
      }, loadImage, notifyToast);
    };
    document.getElementById('wishTenReport')?.addEventListener('click', exportCurrentTenReport);
    document.getElementById('wcReportBtn')?.addEventListener('click', exportCurrentTenReport);

    // 5大分区 Tab 切换 + 进阶玩法折叠开关
    const moreToggleBtn = document.getElementById('wishMoreToggle');
    const advancedWrap = document.getElementById('wishAdvancedWrap');
    const bannerBarEl = document.getElementById('wishBannerBar');
    const bannerNoteEl = document.getElementById('wishBannerNote');
    const setAdvancedOpen = open => {
      if (advancedWrap) advancedWrap.hidden = !open;
      if (bannerBarEl) bannerBarEl.hidden = !open;
      if (bannerNoteEl) bannerNoteEl.hidden = !open;
      if (moreToggleBtn) {
        moreToggleBtn.setAttribute('aria-expanded', String(open));
        moreToggleBtn.textContent = open ? '收起更多玩法 ▴' : '更多玩法 ▾';
      }
      if (!open && activeTab !== 'wish') switchWishTab('wish');
    };
    setAdvancedOpen(false);
    moreToggleBtn?.addEventListener('click', () => {
      const next = advancedWrap ? advancedWrap.hidden : true;
      setAdvancedOpen(next);
    });

    document.getElementById('wishModeTabs')?.addEventListener('click', e => {
      const btn = e.target.closest('button[data-wish-tab]');
      if (!btn) return;
      switchWishTab(btn.dataset.wishTab || 'wish');
    });

    // 活页手账卡册按钮
    document.getElementById('albumPrevBtn')?.addEventListener('click', () => {
      albumPageIdx = (albumPageIdx - 1 + wish.albumPages.length) % wish.albumPages.length;
      renderAlbum();
    });
    document.getElementById('albumNextBtn')?.addEventListener('click', () => {
      albumPageIdx = (albumPageIdx + 1) % wish.albumPages.length;
      renderAlbum();
    });
    document.getElementById('albumAddPageBtn')?.addEventListener('click', () => {
      if (wish.albumPages.length >= 6) { notifyToast('活页卡册最多支持 6 页哦～'); return; }
      const prevIdx = albumPageIdx;
      const tx = commitWishMutation(() => {
        wish.albumPages.push({ title: `✨ 我的第 ${wish.albumPages.length + 1} 页活页`, theme: 'cream', slots: Array(9).fill('') });
      }, '浏览器存储空间不足，未能新增活页');
      if (!tx.ok) { albumPageIdx = prevIdx; renderAlbum(); return; }
      albumPageIdx = wish.albumPages.length - 1;
      renderAlbum();
    });
    document.getElementById('albumThemePills')?.addEventListener('click', e => {
      const btn = e.target.closest('button[data-album-theme]');
      if (!btn) return;
      commitWishMutation(() => {
        wish.albumPages[albumPageIdx].theme = btn.dataset.albumTheme || 'cream';
      }, '浏览器存储空间不足，活页主题未能保存');
      renderAlbum();
    });
    document.getElementById('albumTitleInput')?.addEventListener('input', e => {
      const nextTitle = String(e.target.value || '').slice(0, 20);
      const tx = commitWishMutation(() => {
        wish.albumPages[albumPageIdx].title = nextTitle;
      }, '浏览器存储空间不足，活页标题未能保存');
      const st = document.getElementById('albumSheetTitle');
      if (st) st.textContent = wish.albumPages[albumPageIdx].title || '我的练舞室活页手账';
      if (!tx.ok && e.target) e.target.value = wish.albumPages[albumPageIdx].title || '';
    });
    document.getElementById('albumAutoFillBtn')?.addEventListener('click', () => {
      const owned = getAllCards().filter(c => wish.owned.includes(c.id));
      if (!owned.length) { notifyToast('还没有已收集的小卡，先去祈愿抽几张吧～'); return; }
      const tx = commitWishMutation(() => {
        const page = wish.albumPages[albumPageIdx];
        for (let i = 0; i < 9; i++) {
          if (!page.slots[i] && owned[i % owned.length]) page.slots[i] = owned[i % owned.length].id;
        }
      }, '浏览器存储空间不足，自动填充未能保存');
      renderAlbum();
      if (tx.ok) notifyToast('✨ 已用你的收藏小卡自动填满本页活页！');
    });
    document.getElementById('albumClearSlotBtn')?.addEventListener('click', () => {
      commitWishMutation(() => {
        wish.albumPages[albumPageIdx].slots[albumSlotIdx] = '';
      }, '浏览器存储空间不足，清空卡位未能保存');
      renderAlbum();
    });
    document.getElementById('albumExportBtn')?.addEventListener('click', () => {
      plus.exportBinderPagePng?.(wish.albumPages[albumPageIdx], findCardById, loadImage, notifyToast);
    });

    // 异画熔炼按钮
    document.getElementById('forgeRunBtn')?.addEventListener('click', runAlchemyForge);
    document.getElementById('forgeAutoBtn')?.addEventListener('click', () => {
      forgeSelectedIds = [];
      const spares = getSpareCards();
      for (const item of spares) {
        for (let k = 0; k < item.spare && forgeSelectedIds.length < 3; k++) {
          forgeSelectedIds.push(item.card.id);
        }
      }
      if (forgeSelectedIds.length < 3) notifyToast(`当前共有 ${forgeSelectedIds.length} 张多余重复卡，集满 3 张即可熔炼异画～`);
      renderForge();
    });
    document.getElementById('forgeClearBtn')?.addEventListener('click', () => {
      forgeSelectedIds = [];
      renderForge();
    });

    // 盲盒互赠 & 撕袋拆卡按钮
    document.getElementById('giftPackBtn')?.addEventListener('click', () => {
      const cid = document.getElementById('giftCardSelect')?.value;
      if (!cid || getCardCount(cid) < 2) {
        notifyToast('需要至少持有 2 张相同的卡才能寄出多余卡片哦（会保留你的最后 1 张底卡）～');
        return;
      }
      const from = document.getElementById('giftFromInput')?.value || '热心米崽';
      const msg = document.getElementById('giftMsgInput')?.value || '送你一张练舞室好运小卡，祝你欧气爆棚！';
      const tx = commitWishMutation(() => {
        wish.counts[cid] = Math.max(1, getCardCount(cid) - 1);
      }, '浏览器存储空间不足或已禁用，扣卡未保存，盲盒口令未生成');
      if (!tx.ok) return;
      const code = plus.GiftCodec?.encode({ cid, from, msg });
      const outEl = document.getElementById('giftOutCode');
      const copyBtn = document.getElementById('giftCopyBtn');
      if (outEl) { outEl.value = code || ''; outEl.hidden = false; }
      if (copyBtn) copyBtn.hidden = false;
      renderGiftPanel();
      renderBinder();
      notifyToast('🎁 盲盒口令已生成！已扣除 1 张多余重复卡，快复制发给好友拆袋吧～');
    });
    document.getElementById('giftCopyBtn')?.addEventListener('click', async () => {
      const val = document.getElementById('giftOutCode')?.value || '';
      if (!val) return;
      try { await navigator.clipboard.writeText(val); notifyToast('📋 盲盒口令已复制！'); }
      catch { notifyToast('已选中口令，可按 Ctrl+C 复制～'); }
    });
    document.getElementById('giftLoadBtn')?.addEventListener('click', () => {
      const raw = document.getElementById('giftInCode')?.value || '';
      const decoded = plus.GiftCodec?.decode(raw);
      if (!decoded) { notifyToast('口令格式不正确或已损坏，请检查是否完整复制了 PEANUT-GIFT-... 哦～'); return; }
      if (wish.claimedGifts.includes(decoded.sig)) { notifyToast('这个盲盒快递你已经拆过啦～'); return; }
      stageGiftEnvelope(decoded, false);
    });
    document.getElementById('giftDemoBtn')?.addEventListener('click', () => {
      if (!pool.length) return;
      const c = pool[Math.floor(Math.random() * pool.length)];
      const demoCode = plus.GiftCodec?.encode({ cid: c.id, from: '练舞室快递员 · 3500', msg: '滴！你的练舞室限定测试盲盒已送达，快撕开看看～' });
      const decoded = plus.GiftCodec?.decode(demoCode);
      if (decoded) stageGiftEnvelope(decoded, true);
    });
    document.getElementById('giftRipBtn')?.addEventListener('click', () => {
      if (!pendingGift) return;
      const g = pendingGift;
      pendingGift = null;
      const env = document.getElementById('giftEnvelope');
      env?.classList.add('is-ripping');
      WishAudio.playFlip();
      setTimeout(() => {
        if (env) { env.hidden = true; env.classList.remove('is-ripping'); }
        const card = findCardById(g.cid);
        if (!card || card.isArchived) {
          notifyToast('该盲盒指定的小卡当前不在图库池中，暂无法拆出（已保留口令重试资格，请稍后再试）');
          return;
        }
        if (g.isDemo) {
          WishAudio.playReveal(card.rarity);
          notifyToast(`🧪 演示盲盒试拆：【${card.rarity}】${card.title}（演示模式，不计入正式库存）`);
          openSoloShowcase(card, false);
          return;
        }
        const prevOwned = wish.owned.slice();
        const prevCounts = Object.assign({}, wish.counts);
        const prevClaimed = wish.claimedGifts.slice();
        const isNew = !wish.owned.includes(card.id);
        if (isNew) { wish.owned.push(card.id); wish.counts[card.id] = 1; }
        else { wish.counts[card.id] = getCardCount(card.id) + 1; }
        rememberCardMeta(card);
        if (g.sig) wish.claimedGifts.push(g.sig);
        if (!saveWish()) {
          wish.owned = prevOwned;
          wish.counts = prevCounts;
          wish.claimedGifts = prevClaimed;
          notifyToast('浏览器存储写入失败，本次拆袋未保存（已保留口令重试资格）');
          return;
        }
        showCard(card);
        renderGiftPanel();
        WishAudio.playReveal(card.rarity);
        notifyToast(`🎉 撕袋成功！收到 @${g.from} 寄来的【${card.rarity}】${card.title}！`);
        openSoloShowcase(card, false);
      }, 280);
    });

    document.getElementById('wishRatesToggle')?.addEventListener('click', e => {
      const box = document.getElementById('wishRatesBox');
      if (!box) return;
      box.hidden = !box.hidden;
      e.currentTarget.setAttribute('aria-expanded', String(!box.hidden));
      e.currentTarget.classList.toggle('is-on', !box.hidden);
    });
    document.getElementById('wishHistoryToggle')?.addEventListener('click', e => {
      const box = document.getElementById('wishHistoryBox');
      if (!box) return;
      box.hidden = !box.hidden;
      e.currentTarget.setAttribute('aria-expanded', String(!box.hidden));
      e.currentTarget.classList.toggle('is-on', !box.hidden);
      if (!box.hidden) renderHistoryBox();
    });
    document.getElementById('wishSfxToggle')?.addEventListener('click', () => {
      wish.sfx = !wish.sfx;
      saveWish();
      syncHud();
      if (wish.sfx) WishAudio.playFlip();
    });
    document.getElementById('wishTargetPill')?.addEventListener('click', () => {
      if (wish.targetId) {
        wish.targetId = '';
        saveWish();
        renderBinder();
        notifyToast('已清除心愿定轨，可在卡册点任意卡片的「🎯 定轨」重新设置～');
      } else {
        notifyToast('💡 在下方集卡册点击任意卡片的「🎯 定轨」，同稀有度出货时 60% 直接命中它！');
      }
    });

    document.getElementById('holoFilterBar')?.addEventListener('click', e => {
      const btn = e.target.closest('button[data-card-filter]');
      if (!btn) return;
      activeFilter = btn.dataset.cardFilter || 'ALL';
      document.querySelectorAll('#holoFilterBar button').forEach(b => {
        const on = b === btn;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', String(on));
      });
      renderBinder();
    });

    document.getElementById('wcMeteorSkipBtn')?.addEventListener('click', () => {
      stopMeteor();
      if (revealQueue.length > 1) showSummaryWall();
      else showRevealStep(0);
    });
    document.getElementById('wcRevealSkipBtn')?.addEventListener('click', () => {
      if (revealQueue.length > 1) showSummaryWall();
      else closeCinema();
    });
    document.getElementById('wcNextRevealBtn')?.addEventListener('click', advanceReveal);
    document.getElementById('wcCloseBtn')?.addEventListener('click', closeCinema);
    document.getElementById('wcSummaryCloseBtn')?.addEventListener('click', closeCinema);
    document.getElementById('wcDoneBtn')?.addEventListener('click', closeCinema);
    document.getElementById('wcBackSummaryBtn')?.addEventListener('click', () => showSummaryWall());
    document.getElementById('wcPrevCardBtn')?.addEventListener('click', () => stepSoloCard(-1));
    document.getElementById('wcNextCardBtn')?.addEventListener('click', () => stepSoloCard(1));
    document.getElementById('wcAgain10Btn')?.addEventListener('click', () => drawCards(10));
    document.getElementById('wcAgain1Btn')?.addEventListener('click', () => drawCards(1));

    document.getElementById('wcFlipBtn')?.addEventListener('click', () => {
      if (turntable) turntable.flip();
      else heroCardEl?.classList.toggle('is-flipped');
      WishAudio.playFlip();
    });
    document.getElementById('wcAutoTiltBtn')?.addEventListener('click', () => {
      if (turntable) turntable.setAutoSpin(!turntable.isAutoSpin());
    });
    document.getElementById('wcFavBtn')?.addEventListener('click', () => setFavCard(soloCard));
    document.getElementById('wcTargetBtn')?.addEventListener('click', () => setTargetCard(soloCard));
    document.getElementById('wcExportBtn')?.addEventListener('click', () => exportPhotocardPng(soloCard));

    document.getElementById('wcSleeveBar')?.addEventListener('click', e => {
      const btn = e.target.closest('button[data-sleeve]');
      if (!btn) return;
      const key = btn.dataset.sleeve;
      if (!SLEEVE_KEYS.includes(key)) return;
      wish.sleeve = key;
      saveWish();
      syncSleeveButtons();
      WishAudio.playFlip();
    });

    revealLayer?.addEventListener('click', e => {
      if (cinemaMode !== 'reveal') return;
      if (e.target.closest('button, .wc-hero-card, .wc-sleeve-bar, .wc-action-row')) return;
      advanceReveal();
    });

    let touchX0 = 0;
    let touchOnCard = false;
    revealLayer?.addEventListener('touchstart', e => {
      if (cinemaMode !== 'solo' || !e.touches[0]) return;
      touchOnCard = Boolean(e.target.closest('.wc-hero-card'));
      touchX0 = e.touches[0].clientX;
    }, { passive: true });
    revealLayer?.addEventListener('touchend', e => {
      if (cinemaMode !== 'solo' || touchOnCard || !e.changedTouches[0]) return;
      const dx = e.changedTouches[0].clientX - touchX0;
      if (Math.abs(dx) > 54) stepSoloCard(dx < 0 ? 1 : -1);
    }, { passive: true });

    cinemaDlg?.addEventListener('cancel', e => {
      e.preventDefault();
      closeCinema();
    });
    cinemaDlg?.addEventListener('close', () => {
      stopMeteor();
      turntable?.stop();
      cinemaMode = 'idle';
      if (meteorLayer) meteorLayer.hidden = true;
      if (revealLayer) revealLayer.hidden = true;
      if (summaryLayer) summaryLayer.hidden = true;
      heroCardEl?.classList.remove('is-auto-tilt', 'is-flipped', 'is-showing-back');
    });
    document.addEventListener('keydown', e => {
      if (!cinemaDlg?.open) return;
      if (cinemaMode === 'reveal' && (e.code === 'Space' || e.key === 'Enter' || e.key === 'ArrowRight')) {
        e.preventDefault();
        advanceReveal();
      } else if (cinemaMode === 'solo' && e.key === 'ArrowRight') {
        e.preventDefault();
        stepSoloCard(1);
      } else if (cinemaMode === 'solo' && e.key === 'ArrowLeft') {
        e.preventDefault();
        stepSoloCard(-1);
      }
    });

    syncSleeveButtons();
    renderBanners();
    syncDailyDot();
    rebuildPool();
    profile?.onChange?.((snap, reason) => {
      if (reason === 'identity' || reason === 'import') {
        hydrateWish();
        syncSleeveButtons();
        renderBanners();
        syncDailyDot();
        renderBinder();
        if (activeTab === 'album') renderAlbum();
        else if (activeTab === 'daily') renderDaily();
        else if (activeTab === 'forge') renderForge();
        else if (activeTab === 'gift') renderGiftPanel();
        if (wish.favId && pool.some(c => c.id === wish.favId)) {
          currentCard = pool.find(c => c.id === wish.favId);
        }
        if (currentCard) showCard(currentCard);
      } else if (reason === 'checkin') {
        const storedWish = profile?.read?.('wish', null);
        if (storedWish && typeof storedWish.dust === 'number') {
          wish.dust = Math.max(wish.dust, storedWish.dust);
        }
        syncHud();
        syncDailyDot();
        if (activeTab === 'daily') renderDaily();
      } else {
        syncDailyDot();
        if (activeTab === 'daily') renderDaily();
      }
    });
    return {
      open() {
        renderBanners();
        syncDailyDot();
        renderBinder();
        if (activeTab === 'album') renderAlbum();
        else if (activeTab === 'daily') renderDaily();
        else if (activeTab === 'forge') renderForge();
        else if (activeTab === 'gift') renderGiftPanel();
        if (currentCard) showCard(currentCard);
        if (!dlg.open) dlg.showModal();
      }
    };
  }

  const handle = setupHoloCards() || {};
  return {
    open: handle.open || (() => {}),
    updateConfig: nextCfg => updateConfigFn(nextCfg),
    getBasePoolSize: () => getBasePoolSizeFn(),
    syncGalleryCards: items => syncGalleryCardsFn(items),
    syncStickerCards: items => syncStickerCardsFn(items),
    triggerWish: count => triggerWishFn(count)
  };
});
