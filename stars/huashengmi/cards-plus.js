/* 花生米的练舞室 · 小卡进阶玩法引擎（60fps 360° 弹簧展台 / 主题UP池 / 活页手账 / 异画熔炼 / 盲盒口令 / 每日锦鲤 / 战报长图） */
window.HuashengmiCardsPlus = (() => {
  'use strict';

  // ==================== 1. 限时主题 UP 卡池定义 ====================
  const BANNERS = [
    {
      id: 'standard',
      name: '阳光练舞室 · 常驻全池',
      badge: '常驻全收录',
      tagline: '毛绒全系列 + 拍立得墙美图均衡出货，10 抽必出 SSR+ / 30 抽必出金光 UR',
      theme: 'standard',
      upWeight: 1,
      match: () => false
    },
    {
      id: 'gallery-up',
      name: '星光拍立得 · 真人高赞 UP',
      badge: '📸 拍立得 ×2.6',
      tagline: '拍立得墙真实高赞美图出货权重翻倍！想集齐真人典藏闪卡选这个池～',
      theme: 'gallery',
      upWeight: 2.6,
      match: c => Boolean(c && c.isPhotoCard)
    },
    {
      id: 'snack-up',
      name: '干饭整活 · 抽象限定 UP',
      badge: '🍿 整活 ×2.8',
      tagline: '3500、恋爱的条件、干饭吃播、墨镜抽象、草莓睡衣等毛绒限定卡大幅 UP！',
      theme: 'snack',
      upWeight: 2.8,
      match: c => Boolean(c && (c.isStickerCard || (!c.isPhotoCard && ['pc-01', 'pc-02', 'pc-04', 'pc-05', 'pc-06', 'pc-10', 'pc-15', 'pc-16', 'pc-17', 'pc-18', 'pc-19', 'pc-20'].includes(c.id))))
    }
  ];

  // ==================== 2. 隐藏异画风格定义（三合一熔炼产物） ====================
  const ALT_STYLES = [
    {
      key: 'vintage',
      name: '复古拍立得胶片',
      badge: '🎞️ 胶片异画',
      suffix: '· 胶片限定异画',
      desc: '暖黄胶片颗粒与暗角柔光，像从练舞室老相机里抽出的唯一一张拍立得。'
    },
    {
      key: 'cyber',
      name: '赛博霓虹幻彩',
      badge: '⚡ 霓虹异画',
      suffix: '· 霓虹幻彩异画',
      desc: '高饱和霓虹紫青流光，把练舞室瞬间变成深夜 K-Pop 未来打歌舞台！'
    },
    {
      key: 'sakura',
      name: '梦幻樱粉星云',
      badge: '🌸 樱云异画',
      suffix: '· 樱云限定异画',
      desc: '甜度爆表的樱花粉雾镀膜，只给把重复卡炼成真爱的资深米崽。'
    },
    {
      key: 'pixel',
      name: '星光金箔浮雕',
      badge: '✨ 金箔异画',
      suffix: '· 金箔典藏异画',
      desc: '全卡面鎏金对比浮雕质感，闪烁着宇宙可观测最强 3500 的传奇光芒！'
    }
  ];

  // ==================== 3. 每日锦鲤运势签文案 ====================
  const FORTUNE_TIERS = [
    { rank: '🌟 上上签 · 3500 天选欧皇', tip: '今天欧气值拉满，连点十连金光概率仿佛都在向你招手！' },
    { rank: '💖 大吉 · 甜度 200% 满格', tip: '今天适合循环《恋爱的条件》，好运会像爆米花一样噼里啪啦往外冒～' },
    { rank: '🍿 干饭大吉 · 宵夜绝对不踩雷', tip: '今日干饭雷达全开，想吃的奶茶炸鸡今晚通通安排上（记得递纸巾）！' },
    { rank: '✨ 中吉 · 练舞室节奏大师', tip: '踩点精准、元气满满，今天去直播间发弹幕一定会被一眼看到！' },
    { rank: '🐾 暖心吉 · 垂耳小狗贴贴日', tip: '被奶白垂耳小狗疯狂贴贴的一天，烦恼清零、快乐加倍！' }
  ];
  const FORTUNE_FOODS = [
    '🍿 焦糖奶油爆米花', '🧋 冰摇波霸芝士奶茶', '🍗 脆皮蒜香小炸鸡',
    '🍓 现切草莓奶油蛋糕', '🍢 深夜炭烤芝士年糕', '🍦 海盐芝士蛋筒冰淇淋'
  ];
  const FORTUNE_SONGS = [
    '《연애의 조건 (恋爱的条件)》', '《Magnetic》甜酷踩点舞台',
    '《Sticky》夏日热辣直拍', '《Midas Touch》金光律动',
    '《Alcohol-Free》微风清爽舞台', '《단발머리 (短发)》俏皮复古舞台'
  ];

  function getTodayKey() {
    if (window.HuashengmiProfile?.getTodayKey) {
      return window.HuashengmiProfile.getTodayKey();
    }
    const utc8 = new Date(Date.now() + 8 * 3600 * 1000);
    return utc8.toISOString().slice(0, 10);
  }

  function buildDailyFortune(card) {
    const f = FORTUNE_TIERS[Math.floor(Math.random() * FORTUNE_TIERS.length)];
    const food = FORTUNE_FOODS[Math.floor(Math.random() * FORTUNE_FOODS.length)];
    const song = FORTUNE_SONGS[Math.floor(Math.random() * FORTUNE_SONGS.length)];
    return {
      date: getTodayKey(),
      cardId: card.id,
      rank: f.rank,
      tip: f.tip,
      food,
      song
    };
  }

  // ==================== 4. 盲盒互赠口令编解码（纯前端 UTF-8 Base64 + 校验） ====================
  function toBase64Url(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function fromBase64Url(b64) {
    const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
    const pad = norm.length % 4 ? '='.repeat(4 - (norm.length % 4)) : '';
    const bin = atob(norm + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function checksum(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return ((h >>> 0) % 1679616).toString(36).toUpperCase().padStart(4, '0');
  }

  const GiftCodec = {
    encode(payload) {
      const clean = {
        v: 1,
        cid: String(payload.cid || '').slice(0, 48),
        alt: String(payload.alt || '').slice(0, 16),
        from: String(payload.from || '热心米崽').trim().slice(0, 18) || '热心米崽',
        msg: String(payload.msg || '送你一张练舞室好运小卡！').trim().slice(0, 60) || '送你一张练舞室好运小卡！',
        n: Math.random().toString(36).slice(2, 7)
      };
      const body = toBase64Url(JSON.stringify(clean));
      return `PEANUT-GIFT-${body}.${checksum(body)}`;
    },
    decode(raw) {
      const m = String(raw || '').trim().match(/PEANUT-GIFT-([A-Za-z0-9_-]+)\.([A-Z0-9]{4})/);
      if (!m) return null;
      if (checksum(m[1]) !== m[2]) return null;
      try {
        const obj = JSON.parse(fromBase64Url(m[1]));
        if (!obj || !obj.cid) return null;
        return {
          cid: String(obj.cid),
          alt: String(obj.alt || ''),
          from: String(obj.from || '神秘米崽').slice(0, 18),
          msg: String(obj.msg || '祝你今天抽卡欧气爆棚！').slice(0, 60),
          sig: m[1].slice(0, 12) + '.' + m[2]
        };
      } catch {
        return null;
      }
    }
  };

  // ==================== 5. 60fps 丝滑 360° 立体巡展 + 拖拽旋转引擎 ====================
  function createCardTurntable(cardEl, opts = {}) {
    const glareEl = cardEl.querySelector('.holo-glare');
    const onFlipChange = opts.onFlipChange || (() => {});
    const onAutoChange = opts.onAutoChange || (() => {});

    let rx = 0, ry = 0;
    let targetRx = 0, targetRy = 0;
    let baseRy = 0; // 0 = 正面, 180 = 背面
    let autoSpin = false;
    let dragging = false;
    let dragMoved = false;
    let dragStartX = 0, dragStartY = 0;
    let dragBaseRy = 0, dragBaseRx = 0;
    let rafId = 0;
    let lastTs = 0;
    let active = false;
    let lastBackState = false;

    function normAngle(a) {
      const m = ((a % 360) + 360) % 360;
      return m > 90 && m < 270;
    }

    function applyTransform() {
      cardEl.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      // 用纯 transform 驱动高光位置，彻底避免修改 CSS 变量触发整树重算与渐变重绘
      if (glareEl) {
        const nx = Math.sin((ry * Math.PI) / 180);
        const ny = Math.sin((rx * Math.PI) / 180);
        glareEl.style.transform = `translate3d(${(nx * 26).toFixed(1)}%, ${(-ny * 22).toFixed(1)}%, 0)`;
      }
      const isBack = normAngle(ry);
      if (isBack !== lastBackState) {
        lastBackState = isBack;
        cardEl.classList.toggle('is-showing-back', isBack);
        onFlipChange(isBack);
      }
    }

    function tick(ts) {
      if (!active || document.hidden) { rafId = 0; lastTs = 0; return; }
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;

      if (autoSpin && !dragging) {
        // 丝滑 360° 匀速立体巡展（约 9 秒一圈，正反面流畅展示）
        targetRy += dt * 42;
        baseRy = targetRy;
        targetRx = Math.sin(ts * 0.0014) * 7.5;
      }

      const ease = dragging ? 0.34 : 0.14;
      rx += (targetRx - rx) * ease;
      ry += (targetRy - ry) * ease;

      const settled = !autoSpin && !dragging && Math.abs(targetRx - rx) < 0.04 && Math.abs(targetRy - ry) < 0.04;
      if (settled) {
        rx = targetRx;
        ry = targetRy;
        applyTransform();
        rafId = 0;
        lastTs = 0;
        return;
      }
      applyTransform();
      rafId = requestAnimationFrame(tick);
    }

    function wake() {
      if (!active || document.hidden || rafId) return;
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    }

    function onVisibilityChange() {
      if (document.hidden) {
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        lastTs = 0;
      } else if (active) {
        wake();
      }
    }

    function start() {
      active = true;
      cardEl.style.transition = 'none';
      document.addEventListener('visibilitychange', onVisibilityChange);
      applyTransform();
      wake();
    }

    function stop() {
      active = false;
      autoSpin = false;
      dragging = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      onAutoChange(false);
    }

    function reset(flipped = false) {
      baseRy = flipped ? 180 : 0;
      rx = 0;
      ry = baseRy;
      targetRx = 0;
      targetRy = baseRy;
      lastBackState = flipped;
      cardEl.classList.toggle('is-showing-back', flipped);
      applyTransform();
      onFlipChange(flipped);
    }

    function flip() {
      // 吸附到最近的正面或背面，再转 180°
      const curHalf = Math.round(targetRy / 180) * 180;
      baseRy = curHalf + 180;
      targetRy = baseRy;
      targetRx = 0;
      wake();
    }

    function setAutoSpin(on) {
      autoSpin = Boolean(on);
      onAutoChange(autoSpin);
      if (autoSpin) wake();
      else {
        // 停止巡展时平稳吸附到当前看到的正面或背面
        baseRy = Math.round(targetRy / 180) * 180;
        targetRy = baseRy;
        targetRx = 0;
        wake();
      }
    }

    // 鼠标/触控 360° 拖拽 + 轻柔悬停倾斜 + 短按翻面
    cardEl.addEventListener('dragstart', e => e.preventDefault());
    cardEl.addEventListener('pointerdown', e => {
      if (e.button && e.button !== 0) return;
      dragging = true;
      dragMoved = false;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      dragBaseRy = ry;
      dragBaseRx = rx;
      if (autoSpin) setAutoSpin(false);
      try { cardEl.setPointerCapture(e.pointerId); } catch {}
      wake();
    });

    cardEl.addEventListener('pointermove', e => {
      if (dragging) {
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        if (Math.hypot(dx, dy) > 6) dragMoved = true;
        targetRy = dragBaseRy + dx * 0.72;
        targetRx = Math.max(-28, Math.min(28, dragBaseRx - dy * 0.35));
        baseRy = targetRy;
        wake();
        return;
      }
      if (autoSpin || e.pointerType === 'touch') return;
      const r = cardEl.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const px = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      const py = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
      targetRy = baseRy + (px - 0.5) * 26;
      targetRx = (0.5 - py) * 20;
      wake();
    });

    function endDrag(e) {
      if (!dragging) return;
      dragging = false;
      try { cardEl.releasePointerCapture(e.pointerId); } catch {}
      if (!dragMoved) {
        flip();
        opts.onClickFlip?.();
      } else {
        // 拖拽松手后，温柔停在当前 360° 角度或稍微回正 X 轴
        targetRx = Math.max(-12, Math.min(12, targetRx * 0.5));
        wake();
      }
    }
    cardEl.addEventListener('pointerup', endDrag);
    cardEl.addEventListener('pointercancel', endDrag);
    cardEl.addEventListener('pointerleave', () => {
      if (dragging || autoSpin) return;
      targetRx = 0;
      targetRy = baseRy;
      wake();
    });

    return {
      start,
      stop,
      reset,
      flip,
      setAutoSpin,
      isAutoSpin: () => autoSpin
    };
  }

  // ==================== 6. Canvas 圆角与长图导出工具（十连晒欧战报 & 活页手账页） ====================
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  async function exportTenReportPng(results, meta, loadImage, notify) {
    if (!Array.isArray(results) || !results.length) return;
    notify?.('🖼️ 正在生成高清十连晒欧战报长图…');
    const W = 1080, H = 1280;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');

    const hasUr = results.some(x => x.card.rarity === 'UR');
    const bg = ctx.createLinearGradient(0, 0, W, H);
    if (hasUr) { bg.addColorStop(0, '#2c190c'); bg.addColorStop(0.5, '#1d1434'); bg.addColorStop(1, '#0d0b1f'); }
    else { bg.addColorStop(0, '#181436'); bg.addColorStop(0.5, '#21143c'); bg.addColorStop(1, '#0d0c20'); }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 星点装饰
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,228,130,.55)' : 'rgba(255,255,255,.35)';
      ctx.beginPath();
      ctx.arc((i * 173) % W, (i * 257) % H, (i % 3) + 1.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 顶部标题栏
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe382';
    ctx.font = '900 22px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("PEANUT'S DANCE CLUB · 练舞室十连祈愿晒欧战报", W / 2, 66);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(hasUr ? '🌟 璀璨金光出货!! 欧气爆棚' : '💜 星光十连祈愿战报', W / 2, 126);

    ctx.fillStyle = 'rgba(255, 240, 220, .86)';
    ctx.font = '700 23px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      `新收录 ${meta.newCount} 张 · 重复转化 +${meta.totalDust} 星辉 · 累计祈愿 ${meta.totalPulls} 抽 · ${meta.bannerName || '练舞室祈愿'}`,
      W / 2, 174
    );

    // 2 行 × 5 列卡片墙
    const cols = 5, gap = 20, padX = 48, startY = 224;
    const cardW = (W - padX * 2 - gap * (cols - 1)) / cols;
    const cardH = 442;
    const starMap = { UR: '★★★★★', SSR: '★★★★', SR: '★★★', R: '★★' };

    for (let i = 0; i < Math.min(10, results.length); i++) {
      const item = results[i];
      const c = item.card;
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = padX + col * (cardW + gap);
      const y = startY + row * (cardH + 24);

      ctx.save();
      roundRect(ctx, x, y, cardW, cardH, 22);
      const fill = ctx.createLinearGradient(x, y, x, y + cardH);
      if (c.rarity === 'UR') { fill.addColorStop(0, 'rgba(255,222,102,.38)'); fill.addColorStop(1, 'rgba(255,152,32,.18)'); }
      else if (c.rarity === 'SSR') { fill.addColorStop(0, 'rgba(210,140,255,.36)'); fill.addColorStop(1, 'rgba(130,68,220,.18)'); }
      else if (c.rarity === 'SR') { fill.addColorStop(0, 'rgba(128,200,255,.28)'); fill.addColorStop(1, 'rgba(54,124,210,.14)'); }
      else { fill.addColorStop(0, 'rgba(255,255,255,.15)'); fill.addColorStop(1, 'rgba(255,255,255,.06)'); }
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = c.rarity === 'UR' ? '#ffd866' : (c.rarity === 'SSR' ? '#d9a1ff' : (c.rarity === 'SR' ? '#8fd0ff' : 'rgba(255,255,255,.28)'));
      ctx.lineWidth = c.rarity === 'UR' || c.rarity === 'SSR' ? 3.5 : 2;
      ctx.stroke();

      // 图片框
      const ix = x + 12, iy = y + 14, iw = cardW - 24, ih = 250;
      ctx.save();
      roundRect(ctx, ix, iy, iw, ih, 16);
      ctx.clip();
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      ctx.fillRect(ix, iy, iw, ih);
      const img = await loadImage(c.image);
      if (img && img.naturalWidth) {
        const s = c.isPhotoCard
          ? Math.max(iw / img.naturalWidth, ih / img.naturalHeight)
          : Math.min((iw - 14) / img.naturalWidth, (ih - 14) / img.naturalHeight);
        const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
        ctx.drawImage(img, ix + (iw - dw) / 2, iy + (ih - dh) / 2, dw, dh);
      }
      ctx.restore();

      if (item.isNew) {
        ctx.fillStyle = '#ff568f';
        roundRect(ctx, x + cardW - 62, y + 20, 52, 24, 12);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '900 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('NEW', x + cardW - 36, y + 36);
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = c.rarity === 'UR' ? '#ffe066' : (c.rarity === 'SSR' ? '#e4adff' : (c.rarity === 'SR' ? '#8fd2ff' : '#ddd7e8'));
      ctx.font = '900 20px sans-serif';
      ctx.fillText(starMap[c.rarity] || '★★', x + cardW / 2, y + 306);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 18px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(String(c.title || '').slice(0, 9), x + cardW / 2, y + 344);

      ctx.fillStyle = 'rgba(255,244,230,.78)';
      ctx.font = '700 15px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(`${c.rarity} · ${c.no}`, x + cardW / 2, y + 378);

      if (item.hitUp) {
        ctx.fillStyle = '#ffe070';
        ctx.font = '900 14px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText('🎯 心愿定轨命中', x + cardW / 2, y + 412);
      }
      ctx.restore();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,240,220,.72)';
    ctx.font = '800 22px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('花生米的练舞室 · 宇宙可观测最强 3500 · 虎牙 31456621 🐾', W / 2, H - 46);

    try {
      const a = document.createElement('a');
      a.href = cv.toDataURL('image/png');
      a.download = `花生米十连战报-${getTodayKey()}.png`;
      a.click();
      notify?.('🖼️ 已保存高清十连晒欧战报 PNG！快去群里晒欧吧～');
    } catch {
      notify?.('部分拍立得外链图受跨域限制暂无法合成战报，毛绒卡十连可直接导出哦～');
    }
  }

  async function exportBinderPagePng(page, getCardById, loadImage, notify) {
    if (!page) return;
    notify?.('📖 正在渲染高清 3×3 活页手账卡册 PNG…');
    const W = 1080, H = 1380;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');

    const themes = {
      cream: ['#fff8ea', '#ffeccf', '#e6c59c', '#4a2611'],
      sakura: ['#fff0f6', '#ffd9ea', '#f0aec9', '#6e2347'],
      night: ['#161534', '#261a4a', '#6d5ea8', '#fff5e0'],
      kraft: ['#f4e6d2', '#e4cca9', '#c29c70', '#4a2a12']
    };
    const [c1, c2, border, ink] = themes[page.theme] || themes.cream;
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, c1); bg.addColorStop(1, c2);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 活页装订孔装饰
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = 'rgba(0,0,0,.14)';
      ctx.beginPath();
      ctx.arc(38, 170 + i * 210, 14, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = ink;
    ctx.font = '900 38px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(`📖 ${page.title || '我的练舞室小卡活页本'}`, W / 2 + 16, 94);

    const startX = 96, startY = 148, gap = 22, cw = 296, ch = 368;
    for (let i = 0; i < 9; i++) {
      const col = i % 3, row = Math.floor(i / 3);
      const x = startX + col * (cw + gap);
      const y = startY + row * (ch + gap);
      ctx.save();
      roundRect(ctx, x, y, cw, ch, 24);
      ctx.fillStyle = page.theme === 'night' ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.72)';
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = 3;
      ctx.stroke();

      const cid = page.slots[i];
      const card = cid ? getCardById(cid) : null;
      if (card) {
        ctx.save();
        roundRect(ctx, x + 12, y + 12, cw - 24, ch - 82, 18);
        ctx.clip();
        const img = await loadImage(card.image);
        if (img && img.naturalWidth) {
          const iw = cw - 24, ih = ch - 82;
          const s = card.isPhotoCard
            ? Math.max(iw / img.naturalWidth, ih / img.naturalHeight)
            : Math.min((iw - 14) / img.naturalWidth, (ih - 14) / img.naturalHeight);
          const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
          ctx.fillStyle = '#2d1c26';
          ctx.fillRect(x + 12, y + 12, iw, ih);
          ctx.drawImage(img, x + 12 + (iw - dw) / 2, y + 12 + (ih - dh) / 2, dw, dh);
        }
        ctx.restore();
        ctx.fillStyle = ink;
        ctx.font = '900 20px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(card.title || '').slice(0, 11), x + cw / 2, y + ch - 38);
        ctx.font = '700 15px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.globalAlpha = 0.78;
        ctx.fillText(`${card.rarity} · ${card.no}`, x + cw / 2, y + ch - 14);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = ink;
        ctx.globalAlpha = 0.32;
        ctx.font = '800 20px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('空卡位 ✨', x + cw / 2, y + ch / 2);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.72;
    ctx.font = '800 20px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText("PEANUT'S DANCE CLUB · 花生米练舞室专属活页卡册 · 虎牙 31456621", W / 2 + 16, H - 36);

    try {
      const a = document.createElement('a');
      a.href = cv.toDataURL('image/png');
      a.download = `花生米活页卡册-${(page.title || '第1页').slice(0, 12)}.png`;
      a.click();
      notify?.('📖 活页手账卡册整页长图已保存！');
    } catch {
      notify?.('页内含跨域拍立得图暂无法导出合成，换放毛绒小卡即可一键导出长图～');
    }
  }

  return {
    BANNERS,
    ALT_STYLES,
    getTodayKey,
    buildDailyFortune,
    GiftCodec,
    createCardTurntable,
    exportTenReportPng,
    exportBinderPagePng
  };
})();
