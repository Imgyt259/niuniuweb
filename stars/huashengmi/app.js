(() => {
  'use strict';

  const slug = 'huashengmi';
  const FALLBACK_CONFIG = {
    danceVideoUrl: 'https://www.bilibili.com/video/BV1fWU3zKE16/',
    danceVideoTitle: '牛牛传媒花生米舞蹈合集 · 宇宙可观测最强 3500！',
    danceVideoSubtitle: '牛牛传媒的流口水大王翻跳合集 · 练舞室高甜舞台名场面',
    scenes: [
      { id: 'dance', label: '阳光练舞室', greeting: '米崽们，准备好了吗？', image: '/stars/huashengmi/assets/dance.webp', smallImage: '/stars/huashengmi/assets/dance-small.webp', position: '64% center', mobilePosition: '82% center', hasDisco: true },
      { id: 'music', label: '蓝墙听唱片', greeting: '戴上耳机，听花生米唱歌吧 ♪', image: '/stars/huashengmi/assets/music.webp', position: '62% center', mobilePosition: '78% center', hasDisco: true },
      { id: 'cinema', label: '干饭放映厅', greeting: '爆米花备好，整活开场啦 🍿', image: '/stars/huashengmi/assets/cinema.webp', position: '62% center', mobilePosition: '76% center', hasDisco: false }
    ],
    performedSongs: [
      { name: 'Magnetic', tag: '已跳舞台 · 甜酷灵动' },
      { name: 'Alcohol-Free', tag: '已跳舞台 · 清爽夏日' },
      { name: '단발머리 (短发)', tag: '已跳舞台 · 俏皮复古' },
      { name: '연애의 조건 (恋爱的条件)', tag: '已跳舞台 · 元气可爱' }
    ],
    defaultProfile: {
      role: '最强 3500 · 练舞干饭人',
      category: 'K-Pop 跳舞 / 抽象整活 / 干饭聊天',
      bio: '宇宙可观测最强 3500！喜欢 KISS OF LIFE 和跳 K-Pop 舞，爱吃东西，观众老调侃她说话流口水。欢迎米崽们来练舞室听亲唱、抽镭射小卡、DIY 拍立得、留下真实应援信～',
      tags: ['✨ 最强 3500', '💃 K-Pop 练舞', '🍿 爱吃东西', '💧 流口水大王', '🐾 米崽集合']
    },
    defaultPersona: [],
    defaultMemes: []
  };

  const modules = window.NiuniuStarModules;
  const play = window.HuashengmiPlay;
  const studio = window.HuashengmiStudio;
  const clipsEngine = window.HuashengmiClipsEngine;
  const danmuBoard = window.HuashengmiDanmuBoard;
  const tierList = window.HuashengmiTierList;
  const home = document.getElementById('home');
  const view = document.getElementById('hmView');
  const live = document.getElementById('live');
  const message = document.getElementById('message');
  const retry = document.getElementById('retry');
  const playlist = document.getElementById('playlist');
  const lightbox = document.getElementById('lightbox');
  const photo = document.getElementById('photo');
  const driftLayer = document.getElementById('notesDriftLayer');
  const coverEl = document.getElementById('hmCover');
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  // 同步判定初始 hash，直达非首页频道或别名时直接隐藏开场封面
  let coverDismissed = false;
  (() => {
    const rawHash = location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
    const innerRoutes = new Set(['archive', 'clips', 'gallery', 'arcade', 'wall', 'submit', 'memes', 'stickers']);
    if (innerRoutes.has(rawHash)) {
      coverDismissed = true;
      if (coverEl) coverEl.hidden = true;
      if (home) home.hidden = true;
      document.body.classList.remove('cover-open');
      document.body.classList.add('is-inner');
    } else {
      document.body.classList.add('cover-open');
    }
  })();

  const ui = {
    clipPlat: 'all',
    clipCat: 'all',
    clipSort: 'latest',
    clipLimit: 12,
    tvChannel: 0,
    galFilter: 'all',
    galSort: 'hot',
    stickerSort: 'hot',
    wallSort: 'hot',
    memeQ: '',
    memeCat: 'all',
    submitKind: 'clip',
    driftEnabled: true
  };

  const cover = '/stars/huashengmi/cover.jpg';
  const media = window.HuashengmiMedia;
  const profile = window.HuashengmiProfile || null;
  const visitLikedPhotos = new Set();
  const visitLikedNotes = new Set();
  const pendingLikes = new Set();
  const visitKey = 'hm_visit_likes_v2';
  let likedMap = { photos: {}, notes: {} };

  function loadLikesFromProfile() {
    visitLikedPhotos.clear();
    visitLikedNotes.clear();
    likedMap = { photos: {}, notes: {} };
    try {
      const saved = profile
        ? profile.read('likes', null)
        : JSON.parse(sessionStorage.getItem(visitKey) || '{}');
      if (saved && typeof saved === 'object') {
        const now = Date.now();
        if (Array.isArray(saved.photos)) {
          for (const id of saved.photos) { likedMap.photos[String(id)] = now; visitLikedPhotos.add(String(id)); }
        } else if (saved.photos && typeof saved.photos === 'object') {
          for (const [id, ts] of Object.entries(saved.photos)) {
            likedMap.photos[String(id)] = Number(ts) || now;
            visitLikedPhotos.add(String(id));
          }
        }
        if (Array.isArray(saved.notes)) {
          for (const id of saved.notes) { likedMap.notes[String(id)] = now; visitLikedNotes.add(String(id)); }
        } else if (saved.notes && typeof saved.notes === 'object') {
          for (const [id, ts] of Object.entries(saved.notes)) {
            likedMap.notes[String(id)] = Number(ts) || now;
            visitLikedNotes.add(String(id));
          }
        }
      }
    } catch {}
  }

  loadLikesFromProfile();

  function saveVisitLikes() {
    try {
      if (profile) {
        profile.write('likes', likedMap);
      } else {
        sessionStorage.setItem(visitKey, JSON.stringify({ photos: [...visitLikedPhotos], notes: [...visitLikedNotes] }));
      }
    } catch {}
  }

  function syncLikeButtonsInDom() {
    view.querySelectorAll('[data-hm-glike]').forEach(btn => {
      const id = btn.dataset.hmGlike;
      const liked = visitLikedPhotos.has(id);
      btn.disabled = liked;
      btn.classList.toggle('is-liked', liked);
    });
    view.querySelectorAll('[data-hm-wlike]').forEach(btn => {
      const id = btn.dataset.hmWlike;
      const liked = visitLikedNotes.has(id);
      btn.disabled = liked;
      btn.classList.toggle('is-liked', liked);
    });
  }

  profile?.onChange?.((snap, reason) => {
    if (reason === 'identity' || reason === 'import' || reason === 'checkin') {
      loadLikesFromProfile();
      syncLikeButtonsInDom();
      updateCheckinAndStatsUI();
      play?.updateDexBar?.();
      studio?.syncArcadeCounters?.();
    }
  });

  function safeUrl(raw, sameOrigin = false) {
    const text = String(raw || '').trim();
    if (!/^(?:https?:\/\/|\/(?!\/)|#\/)/i.test(text) || /[\\\u0000-\u001f]/.test(text)) return '';
    try {
      const url = new URL(text, location.href);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
      if (sameOrigin && url.origin !== location.origin) return '';
      return text;
    } catch { return ''; }
  }

  function safeBiliUrl(raw) {
    const text = String(raw || '').trim();
    if (!text || /[\\\u0000-\u001f]/.test(text)) return '';
    try {
      const url = new URL(text);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
      const host = url.hostname.toLowerCase();
      if (host === 'b23.tv' || host === 'bilibili.com' || host.endsWith('.bilibili.com')) return url.href;
      return '';
    } catch { return ''; }
  }

  function safeImage(raw) {
    const src = safeUrl(raw);
    if (!src || src.startsWith('#')) return '';
    const u = new URL(src, location.href);
    if (u.origin === location.origin) return src;
    // 与生产 Caddy 的 img-src 保持一致，其他封面使用站内图片。
    return u.protocol === 'https:' && /(?:\.msstatic\.com$|^(?:downhdlogo\.yy\.com|thirdwx\.qlogo\.cn|thirdqq\.qlogo\.cn)$)/.test(u.hostname) ? src : '';
  }

  function records(value) {
    return Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];
  }

  function photoList(value) {
    return records(value).map(g => ({
      ...g,
      image_url: safeImage(g.image_url),
      thumb_url: safeImage(g.thumb_url),
      preview_url: safeImage(g.preview_url),
      likes: Math.max(0, Number(g.likes) || 0)
    })).filter(g => g.image_url && /^\d+$/.test(String(g.id)));
  }

  async function requestJson(path, body, timeout = 12000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(path, {
        cache: 'no-store',
        signal: controller.signal,
        ...(body === undefined ? {} : {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
        })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result || (body !== undefined && !result.ok)) {
        throw new Error(result?.error || '请求未成功，请稍后重试');
      }
      return result;
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('请求超时，请刷新确认后再试');
      if (error instanceof TypeError) throw new Error('网络连接失败，请检查网络后重试');
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  function isBgmTrackClip(c) {
    if (!c) return false;
    const tags = String(c.tags || '').toLowerCase();
    const title = String(c.title || '');
    return tags.includes('bgm-track') || /^\[曲目(?:投稿)?\]/.test(title);
  }
  function isBgmLinkClip(c) {
    if (!c) return false;
    const tags = String(c.tags || '').toLowerCase();
    const title = String(c.title || '');
    return tags.includes('bgm-link') || /^\[亲唱(?:投稿)?\]/.test(title);
  }
  function isVoiceClip(c) {
    if (!c) return false;
    const tags = String(c.tags || '').toLowerCase();
    const title = String(c.title || '');
    return tags.includes('voice-clip') || tags.includes('voice-link') || /^\[语音(?:投稿)?\]/.test(title);
  }
  function isSpecialClip(c) {
    return isBgmTrackClip(c) || isBgmLinkClip(c) || isVoiceClip(c);
  }
  function isArchiveNote(n) {
    return Boolean(n && /^\[档案手账(?:投稿)?\]/.test(String(n.content || '').trim()));
  }
  function isFeedbackNote(n) {
    return Boolean(n && /^\[意见反馈\]/.test(String(n.content || '').trim()));
  }
  function isInternalNote(n) {
    return isArchiveNote(n) || isFeedbackNote(n);
  }
  function parseFeedbackNote(n) {
    const body = String(n.content || '').trim().replace(/^\[意见反馈\]\s*/, '');
    const m = body.match(/^【([^】]{1,16})】\s*([\s\S]*)$/);
    return {
      id: String(n.id),
      cat: m ? m[1].trim() : '功能点子',
      text: (m ? m[2] : body).trim(),
      author: n.nick || '热心米崽',
      likes: Number(n.likes) || 0,
      created_at: n.created_at || ''
    };
  }
  function parseArchiveNote(n) {
    const body = String(n.content || '').trim().replace(/^\[档案手账(?:投稿)?\]\s*/, '');
    const parts = body.split('｜');
    return {
      title: (parts[0] || '粉丝补充手账').trim(),
      desc: (parts[1] || body).trim(),
      quote: (parts[2] || '').trim(),
      author: n.nick || '米崽',
      fromUser: true
    };
  }
  function syncDerivedModules(d) {
    if (!d) return;
    const allPhotos = d.wallpapers.concat(d.fanart);
    studio?.syncGalleryCards?.(allPhotos);
    studio?.syncStickerPouch?.(Array.isArray(d.stickers) ? d.stickers : []);
    const allRawClips = Array.isArray(d.clips) ? d.clips : [];

    // 托管音频继续严格同源；亲唱和视频语音分别验证 B 站及 b23.tv 外链并去重
    const approvedSongs = [];
    const seenSongUrl = new Set();
    const approvedBiliSongs = [];
    const seenBiliSongUrl = new Set();
    const approvedVoices = [];
    const seenVoiceUrl = new Set();

    allRawClips.forEach(c => {
      if (!c || Number(c.featured) !== 1) return;
      if (isBgmTrackClip(c)) {
        const audioUrl = safeUrl(c.url, true);
        if (audioUrl && !seenSongUrl.has(audioUrl)) {
          seenSongUrl.add(audioUrl);
          approvedSongs.push(c);
        }
        return;
      }
      if (isBgmLinkClip(c)) {
        const biliUrl = safeBiliUrl(c.url);
        if (biliUrl && !seenBiliSongUrl.has(biliUrl)) {
          seenBiliSongUrl.add(biliUrl);
          approvedBiliSongs.push({ ...c, url: biliUrl });
        }
        return;
      }
      if (isVoiceClip(c)) {
        const rawTags = String(c.tags || '');
        const biliUrl = safeBiliUrl(c.url);
        if (biliUrl || /\bbili\b|voice-link/i.test(rawTags)) {
          if (biliUrl && !seenVoiceUrl.has(biliUrl)) {
            seenVoiceUrl.add(biliUrl);
            approvedVoices.push({ ...c, url: biliUrl });
          }
        } else {
          const audioUrl = safeUrl(c.url, true);
          if (audioUrl && !seenVoiceUrl.has(audioUrl)) {
            seenVoiceUrl.add(audioUrl);
            approvedVoices.push({ ...c, url: audioUrl });
          }
        }
      }
    });

    play?.syncApprovedTracks?.(approvedSongs);
    play?.syncApprovedBiliTracks?.(approvedBiliSongs);
    studio?.syncApprovedVoiceClips?.(approvedVoices);
    const pubClips = allRawClips.filter(c => !isSpecialClip(c));
    const enrichedClips = clipsEngine ? clipsEngine.enrichAll(pubClips, cfg) : pubClips;
    if (tierList && clipsEngine) {
      tierList.setDancePool(clipsEngine.getDancePool(enrichedClips, cfg));
    }
    updateCoverMetrics();
    updateCheckinAndStatsUI();
  }

  let cfg = FALLBACK_CONFIG;
  let data;
  let route;
  let loading = null;
  let failed = false;
  let toastTimer;
  let lastHomeHtml;
  let driftTimer = null;
  let driftCursor = 0;
  let coverVisible = true;
  let isFirstNav = true;
  let coverAnims = [];
  let initialDriftNote = null;
  let initialDriftShown = false;
  let lastPaperSize = '';
  let motifFallRaf = 0;
  let coverMotifNodes = [];

  const COVER_DRAWINGS = {
    daisy: '<g fill="currentColor">' + [0, 72, 144, 216, 288].map(x => '<ellipse transform="rotate(' + x + ')" cy="-3.4" rx="2.3" ry="3.5"/>').join('') + '</g><circle r="1.7" fill="#fff5db"/>',
    note: '<path d="M-1.5 4.8V-4.6L5.5-6.2V2.6" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" fill="none"/><ellipse cx="-3.1" cy="4.8" rx="2.3" ry="1.7" transform="rotate(-18 -3.1 4.8)" fill="currentColor"/><ellipse cx="3.9" cy="2.8" rx="2.3" ry="1.7" transform="rotate(-18 3.9 2.8)" fill="currentColor"/>',
    peanut: '<path d="M0 -6.4C2.9 -6.4 4.2 -4.2 3.3 -1.8C2.8 -0.6 2.8 0.6 3.5 1.9C4.4 4.3 2.9 6.5 0 6.5C-2.9 6.5 -4.4 4.3 -3.5 1.9C-2.8 0.6 -2.8 -0.6 -3.3 -1.8C-4.2 -4.2 -2.9 -6.4 0 -6.4Z" fill="currentColor"/><path d="M-1.4 -3.2h2.8M-1.8 2.4h3.6" stroke="#fff8eb" stroke-width=".7" stroke-linecap="round" opacity=".65"/>',
    spark: '<path d="M0 -7Q1 -1 6 0Q1 1 0 7Q-1 1 -6 0Q-1 -1 0 -7" fill="currentColor"/>',
    petal: '<path d="M0 -6.5C3.8 -4.4 4.5 1.6 0 6.2C-4.5 1.6 -3.8 -4.4 0 -6.5Z" fill="currentColor"/>',
    leaf: '<path d="M0 4 Q-3 2 -8 -1 Q-6 -6 -1 -6 L0 -4 L1 -6 Q7 -6 8 -1 Q3 2 0 4" fill="currentColor"/><path d="M0 3 Q0 6 2 8" stroke="currentColor" stroke-width=".8" fill="none"/>'
  };

  function cancelCoverMotifsFall() {
    if (motifFallRaf) {
      cancelAnimationFrame(motifFallRaf);
      motifFallRaf = 0;
    }
  }

  function settleCoverMotifsNow() {
    cancelCoverMotifsFall();
    for (const m of coverMotifNodes) {
      m.el.style.opacity = String(m.op);
      m.el.style.transform = 'translate3d(0,0,0) rotate(' + m.rot + 'deg)';
    }
  }

  function startCoverMotifsFall() {
    cancelCoverMotifsFall();
    if (!coverMotifNodes.length) return;
    if (reducedMotionQuery.matches || document.body.classList.contains('hm-cover-paused')) {
      settleCoverMotifsNow();
      return;
    }
    const startTs = performance.now();
    const maxDelay = 850;
    const fallSpan = 2600;
    for (const m of coverMotifNodes) {
      m.el.style.opacity = '0';
      m.el.style.transform = 'translate3d(' + m.startX + 'px,' + (-m.drop) + 'px,0) rotate(' + (m.rot + m.spin) + 'deg)';
    }
    const tick = now => {
      const elapsed = now - startTs;
      let allDone = true;
      for (const m of coverMotifNodes) {
        const lt = (elapsed - m.delay) / 1000;
        if (lt <= 0) {
          allDone = false;
          continue;
        }
        // 参考 Innei 首页 PaperBackground 的临界阻尼下落公式：轻盈飘落数帧后自然落定静止
        const rest = (1 + 3.2 * lt) * Math.exp(-3.2 * lt);
        if (rest > 0.008) {
          allDone = false;
          const fade = Math.min(1, lt / 0.45);
          const dx = Math.sin(lt * 2.3 + m.phase) * m.sway * rest;
          const dy = -(m.drop + Math.cos((lt * 2.3 + m.phase) * 2.0) * 5) * rest;
          const deg = m.rot + m.spin * rest;
          m.el.style.opacity = (m.op * fade).toFixed(3);
          m.el.style.transform = 'translate3d(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) + 'px,0) rotate(' + deg.toFixed(1) + 'deg)';
        } else {
          m.el.style.opacity = String(m.op);
          m.el.style.transform = 'translate3d(0,0,0) rotate(' + m.rot + 'deg)';
        }
      }
      if (!allDone && elapsed < maxDelay + fallSpan) {
        motifFallRaf = requestAnimationFrame(tick);
      } else {
        settleCoverMotifsNow();
      }
    };
    motifFallRaf = requestAnimationFrame(tick);
  }

  function drawCoverPaper(force = false) {
    const canvas = document.getElementById('hmCoverPaper');
    const details = document.getElementById('hmCoverDetails');
    if (!canvas || !details) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const sizeKey = w + 'x' + h;
    if (!force && sizeKey === lastPaperSize) return;
    lastPaperSize = sizeKey;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      let seed = 9143;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const layer = document.createElement('canvas');
      layer.width = layer.height = 160;
      const c = layer.getContext('2d');
      if (c) {
        const dots = c.createImageData(160, 160);
        for (let i = 0; i < dots.data.length; i += 4) {
          const v = rnd() > 0.5 ? 255 : 49;
          dots.data[i] = dots.data[i + 1] = dots.data[i + 2] = v;
          dots.data[i + 3] = rnd() * (v === 255 ? 44 : 10);
        }
        c.putImageData(dots, 0, 0);
        const pat = ctx.createPattern(layer, 'repeat');
        if (pat) {
          ctx.fillStyle = pat;
          ctx.fillRect(0, 0, w, h);
        }
      }
      for (let i = 0; i < (w * h) / 2600; i++) {
        const x = rnd() * (w + 260) - 130;
        const y = rnd() * (h + 240) - 120;
        const a = rnd() * 6.28;
        const b = rnd() * 1.3 - 0.65;
        const l = 20 + rnd() ** 2 * 260;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(l * 0.52, b * l, l, b * l * 0.68);
        ctx.lineWidth = rnd() * 0.85 + 0.35;
        ctx.strokeStyle = rnd() > 0.23
          ? 'rgba(255,255,255,' + (0.31 + rnd() * 0.54) + ')'
          : 'rgba(176,159,133,.065)';
        ctx.stroke();
        ctx.restore();
      }
      for (let i = 0; i < (w * h) / 2700; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        if (x > w * 0.29 && x < w * 0.71 && y > h * 0.18 && y < h * 0.8) continue;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rnd() * 6.28);
        ctx.fillStyle = 'rgba(186,137,53,' + (0.08 + rnd() * 0.19) + ')';
        ctx.fillRect(0, 0, rnd() * 2.7 + 0.4, rnd() * 1.8 + 0.4);
        ctx.restore();
      }
    }

    let seed2 = 4219;
    const rnd2 = () => { seed2 = (seed2 * 16807) % 2147483647; return seed2 / 2147483647; };
    const arr = [
      [5, 11, 13, 0], [8, 23, 12, 1], [15, 78, 13, 4], [20, 44, 11, 2], [26, 14, 18, 5],
      [34, 23, 12, 0], [39, 56, 10, 3], [24, 66, 15, 1], [9, 91, 14, 0], [45, 11, 11, 3],
      [59, 17, 12, 4], [73, 36, 11, 3], [82, 42, 15, 2], [87, 19, 14, 0], [94, 76, 16, 4],
      [74, 64, 15, 1], [66, 81, 13, 5], [53, 89, 11, 3], [81, 90, 15, 0], [94, 32, 11, 4],
      [29, 92, 10, 3], [71, 9, 14, 0], [83, 70, 12, 1], [4, 58, 11, 2], [36, 84, 12, 4]
    ];
    // 0: 小雏菊, 1: 八分音符, 2: 小花生, 3: 四角星芒, 4: 樱花瓣, 5: 银杏叶
    const shapes = ['daisy', 'note', 'peanut', 'spark', 'petal', 'leaf'];
    const colors = ['#c49532', '#9b7b56', '#d19b4a', '#caad6a', '#cf8871', '#a9b8a0'];
    const items = [];
    details.innerHTML = arr.map(([x, y, size, t], idx) => {
      if (w < 700 && ((x > 13 && x < 87 && y > 19 && y < 81) || idx % 4 === 3)) return '';
      const sz = (size * (w < 700 ? 0.78 : 1)).toFixed(1);
      const op = Number((0.28 + rnd2() * 0.18).toFixed(3));
      const rot = Number((rnd2() * 360).toFixed(1));
      const delay = Math.round(rnd2() * 820);
      const drop = Math.round(72 + rnd2() * 42);
      const sway = Number((12 + rnd2() * 14).toFixed(1));
      const phase = Number((rnd2() * 6.28).toFixed(2));
      const spin = Number(((rnd2() > 0.5 ? 1 : -1) * (14 + rnd2() * 18)).toFixed(1));
      items.push({ op, rot, delay, drop, sway, phase, spin, startX: Number((Math.sin(phase) * sway).toFixed(1)) });
      return '<svg style="left:' + x + '%;top:' + y + '%;width:' + sz + 'px;color:' + colors[t] + ';opacity:' + op + ';transform:rotate(' + rot + 'deg)" viewBox="-8 -8 16 16">' + COVER_DRAWINGS[shapes[t]] + '</svg>';
    }).join('');
    const svgs = [...details.querySelectorAll('svg')];
    coverMotifNodes = svgs.map((el, i) => ({ el, ...items[i] }));
  }

  function cancelCoverEntrance() {
    coverAnims.forEach(a => { try { a.cancel(); } catch {} });
    coverAnims = [];
    cancelCoverMotifsFall();
  }

  function playCoverEntrance(isFull) {
    cancelCoverEntrance();
    if (!coverEl || route !== 'home') return;
    drawCoverPaper();
    if (reducedMotionQuery.matches || document.body.classList.contains('hm-cover-paused')) {
      settleCoverMotifsNow();
      return;
    }
    if (typeof Element.prototype.animate !== 'function') {
      settleCoverMotifsNow();
      return;
    }

    const small = window.innerWidth <= 760;
    if (!isFull) {
      settleCoverMotifsNow();
      const greet = document.getElementById('hmCoverGreet');
      if (greet) {
        coverAnims.push(greet.animate(
          [{ opacity: 0.12, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
          { duration: small ? 230 : 320, easing: 'cubic-bezier(.22, 1, .36, 1)' }
        ));
      }
      return;
    }

    const times = small ? [40, 115, 235, 350, 470] : [100, 200, 400, 600, 800];
    const dur = small ? 480 : 600;
    const dy = small ? 7 : 12;
    ['#hmCoverHeadshot', '.hm-cover-title', '.hm-cover-byline', '.hm-cover-postscript', '.hm-cover-quick'].forEach((sel, i) => {
      const el = coverEl.querySelector(sel);
      if (el) {
        coverAnims.push(el.animate(
          [{ opacity: 0, transform: 'translateY(' + dy + 'px)' }, { opacity: 1, transform: 'none' }],
          { duration: dur, delay: times[i], easing: 'cubic-bezier(.2, .72, .21, 1)', fill: 'backwards' }
        ));
      }
    });
    startCoverMotifsFall();
    const wave = coverEl.querySelector('.hm-cover-wave');
    if (wave) {
      coverAnims.push(wave.animate(
        [0, 14, -6, 12, -3, 0].map(n => ({ transform: 'rotate(' + n + 'deg)' })),
        { delay: 480, duration: 980, easing: 'ease-in-out' }
      ));
    }
  }

  function calcLiveDays() {
    const raw = String(cfg.debutDate || '2026-12-15').trim();
    const m = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!m) return 1;
    const startUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const nowBj = new Date(Date.now() + 8 * 3600 * 1000);
    const todayUtc = Date.UTC(nowBj.getUTCFullYear(), nowBj.getUTCMonth(), nowBj.getUTCDate());
    return Math.max(1, Math.floor((todayUtc - startUtc) / 86400000) + 1);
  }

  function updateCoverMetrics() {
    const stageCountEl = document.getElementById('hmCoverStageCount');
    const stageSepEl = document.getElementById('hmCoverStageSep');
    const daysEl = document.getElementById('hmCoverLiveDays');
    const daysSepEl = document.getElementById('hmCoverDaysSep');
    const liveLinkEl = document.getElementById('hmCoverLiveLink');

    if (liveLinkEl && cfg.huyaUrl) {
      const safe = safeUrl(cfg.huyaUrl);
      if (safe) liveLinkEl.href = safe;
    }

    const performed = Array.isArray(cfg.performedSongs) ? cfg.performedSongs.filter(s => s && s.name) : [];

    const rawClips = (data && Array.isArray(data.clips)) ? data.clips : [];
    const pubClips = rawClips.filter(c => !isSpecialClip(c));
    const enriched = clipsEngine ? clipsEngine.enrichAll(pubClips, cfg) : pubClips;
    const dancePool = (clipsEngine && data) ? clipsEngine.getDancePool(enriched, cfg) : [];
    const stageKeys = new Set();
    dancePool.forEach(item => {
      const k = String(item.bvid || item.id || item.song || item.title || '').trim().toLowerCase();
      if (k) stageKeys.add(k);
    });
    const stageCount = stageKeys.size;
    const songCount = new Set(performed.map(s => String(s.name).trim().toLowerCase())).size;

    const liveDays = calcLiveDays();

    if (stageCountEl && stageSepEl) {
      const hasStage = stageCount > 0 || songCount > 0;
      stageCountEl.hidden = !hasStage;
      stageSepEl.hidden = !hasStage;
      if (stageCount > 0) stageCountEl.textContent = stageCount + ' 支舞台视频';
      else if (songCount > 0) stageCountEl.textContent = songCount + ' 首合集曲目';
    }
    if (daysEl && daysSepEl) {
      daysEl.hidden = false;
      daysSepEl.hidden = false;
      daysEl.textContent = '相伴 ' + liveDays + ' 天';
    }
  }

  function setBackgroundInert(inert) {
    Array.from(document.body.children).forEach(el => {
      if (el === coverEl) return;
      if (el.tagName === 'DIALOG' || el.tagName === 'SCRIPT' || el.id === 'toast') return;
      el.inert = Boolean(inert);
    });
  }

  function syncCoverQuietState() {
    const quiet = route === 'home' && coverVisible && !coverDismissed;
    setBackgroundInert(quiet);
    play?.setCoverQuiet?.(quiet, route === 'home');
    if (quiet) {
      if (driftLayer) driftLayer.textContent = '';
    } else if (route === 'home' && ui.driftEnabled && initialDriftNote && !initialDriftShown) {
      initialDriftShown = true;
      const note = initialDriftNote;
      setTimeout(() => {
        if (route === 'home' && !coverVisible && ui.driftEnabled) spawnRealNoteBubble(note);
      }, 450);
    }
  }

  function dismissCover(immediate = false) {
    if (coverDismissed || !coverEl) return;
    coverDismissed = true;
    coverVisible = false;
    cancelCoverEntrance();
    const popover = document.getElementById('coverMoreMenu');
    if (popover) popover.hidden = true;
    document.getElementById('coverMoreBtn')?.setAttribute('aria-expanded', 'false');
    document.getElementById('coverMobileBtn')?.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('cover-open');
    syncCoverQuietState();

    const focusAfterDismiss = () => {
      if (immediate) return;
      const target = document.getElementById('brandLogo') || document.querySelector('main');
      if (target && typeof target.focus === 'function') {
        try { target.focus({ preventScroll: true }); } catch {}
      }
    };

    if (immediate || reducedMotionQuery.matches) {
      coverEl.hidden = true;
      coverEl.classList.remove('is-leaving');
      window.dispatchEvent(new Event('resize'));
      focusAfterDismiss();
      return;
    }

    coverEl.classList.add('is-leaving');
    setTimeout(() => {
      coverEl.hidden = true;
      coverEl.classList.remove('is-leaving');
      window.dispatchEvent(new Event('resize'));
      focusAfterDismiss();
    }, 600);
  }

  function syncCoverBrush() {
    const navEl = document.getElementById('coverNav');
    const brush = document.getElementById('coverBrush');
    if (!navEl || !brush || navEl.offsetParent === null) return;
    const active = navEl.querySelector('a[aria-current]');
    if (!active) return;
    const navRect = navEl.getBoundingClientRect();
    const itemRect = active.getBoundingClientRect();
    brush.style.left = Math.round(itemRect.left - navRect.left) + 'px';
    brush.style.width = Math.max(24, Math.round(itemRect.width)) + 'px';
  }

  function setupCover() {
    if (!coverEl) return;
    if (!coverDismissed) {
      drawCoverPaper(true);
      syncCoverBrush();
    }
    updateCoverMetrics();

    // 封面顶部「更多」/ 手机端频道下拉
    const moreBtn = document.getElementById('coverMoreBtn');
    const mobileBtn = document.getElementById('coverMobileBtn');
    const popover = document.getElementById('coverMoreMenu');
    const setPopOpen = open => {
      if (!popover) return;
      popover.hidden = !open;
      moreBtn?.setAttribute('aria-expanded', String(open));
      mobileBtn?.setAttribute('aria-expanded', String(open));
    };
    moreBtn?.addEventListener('click', e => { e.stopPropagation(); setPopOpen(popover?.hidden); });
    mobileBtn?.addEventListener('click', e => { e.stopPropagation(); setPopOpen(popover?.hidden); });
    popover?.addEventListener('click', e => {
      const a = e.target.closest('a');
      if (!a) return;
      setPopOpen(false);
      if (a.hasAttribute('data-enter-home')) {
        e.preventDefault();
        dismissCover(false);
      }
    });
    coverEl.addEventListener('click', e => {
      if (popover && !popover.hidden && !e.target.closest('#coverMoreMenu, #coverMoreBtn, #coverMobileBtn')) {
        setPopOpen(false);
        return;
      }
      if (e.target.closest('[data-enter-home]')) {
        e.preventDefault();
        dismissCover(false);
        return;
      }
      // 点击空白区域直接揭幕进入原本主页
      if (e.target.closest('a, button, input, .hm-cover-bar, .hm-cover-metrics')) return;
      dismissCover(false);
    });

    document.getElementById('hmCoverBrand')?.addEventListener('click', () => dismissCover(false));
    document.getElementById('hmCoverJump')?.addEventListener('click', () => dismissCover(false));

    document.getElementById('hmCoverHeadshot')?.addEventListener('click', () => {
      if (coverDismissed) return;
      playCoverEntrance(true);
    });

    const motionBtn = document.getElementById('hmCoverMotionToggle');
    motionBtn?.addEventListener('click', () => {
      const paused = document.body.classList.toggle('hm-cover-paused');
      motionBtn.setAttribute('aria-pressed', String(paused));
      motionBtn.setAttribute('aria-label', paused ? '恢复封面装饰动效' : '暂停封面装饰动效');
      motionBtn.title = paused ? '恢复封面装饰动效' : '暂停封面装饰动效';
      if (paused) {
        cancelCoverEntrance();
        settleCoverMotifsNow();
      }
    });

    // 滚轮向下 / 触摸上滑 / 键盘方向键揭幕进入原本主页
    coverEl.addEventListener('wheel', e => {
      if (coverDismissed) return;
      if (e.deltaY > 12) {
        e.preventDefault();
        dismissCover(false);
      }
    }, { passive: false });

    let touchStartY = null;
    coverEl.addEventListener('touchstart', e => {
      if (coverDismissed || !e.touches.length) return;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });
    coverEl.addEventListener('touchend', e => {
      if (coverDismissed || touchStartY === null || !e.changedTouches.length) return;
      const dy = touchStartY - e.changedTouches[0].clientY;
      touchStartY = null;
      if (dy > 36) dismissCover(false);
    }, { passive: true });

    window.addEventListener('keydown', e => {
      if (coverDismissed || document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape' && popover && !popover.hidden) {
        setPopOpen(false);
        return;
      }
      if (['ArrowDown', 'PageDown'].includes(e.key) || (e.key === ' ' && !e.target.closest('a, button, input'))) {
        e.preventDefault();
        dismissCover(false);
      }
    });

    if ('ResizeObserver' in window) {
      new ResizeObserver(() => requestAnimationFrame(() => {
        if (!coverDismissed) {
          drawCoverPaper();
          syncCoverBrush();
        }
      })).observe(coverEl);
    }
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtPlay(n) {
    const v = Number(n) || 0;
    if (v >= 10000) return (v / 10000).toFixed(1) + '万播放';
    if (v >= 1000) return (v / 1000).toFixed(1) + 'k 播放';
    return v > 0 ? v + ' 播放' : '点击观看';
  }

  function verifiedBadge(flag, label) {
    if (Number(flag) !== 1) return '';
    return ' <span class="sm-verified-badge" style="display:inline-flex;align-items:center;padding:1px 6px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(16,185,129,.14);color:#065e45;border:1px solid rgba(16,185,129,.26)">' + esc(label || '✓ 已认证') + '</span>';
  }

  function toast(text) {
    const box = document.getElementById('toast');
    // 原生模态框位于顶层，普通页面上的提示会被遮住。
    const parent = document.querySelector('dialog[open]') || document.body;
    if (box.parentNode !== parent) parent.append(box);
    box.textContent = text;
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.hidden = true; }, 3200);
  }

  // 上游默认简介使用本站文案，站长自定义内容优先。
  function resolveData(raw) {
    if (!raw || !raw.star) return raw;
    const s = raw.star;
    const rawBio = String(s.bio || '').trim();
    const isStockBio = !rawBio || rawBio === '牛牛传媒 CS2 主播，性格软萌又治愈。欢迎米崽们来翻看直播名场面、挑几张表情包，顺手留下一句应援便签。';
    const effectiveBio = isStockBio ? (cfg.defaultProfile?.bio || rawBio) : rawBio;

    const rawPersona = records(s.persona);
    // 档案手账优先直接使用原站实时内容（管理员可在 /admin 直接编辑），仅在完全为空时回退默认手账
    const effectivePersona = rawPersona.length ? rawPersona : (cfg.defaultPersona || []);

    const rawRole = String(s.role || '').trim();
    const effectiveRole = (!rawRole || /^CS2\s*主播$/i.test(rawRole)) ? (cfg.defaultProfile?.role || '最强 3500 · 练舞干饭人') : rawRole;
    const rawCat = String(s.category || '').trim();
    const effectiveCat = (!rawCat || /^CS2$/i.test(rawCat)) ? (cfg.defaultProfile?.category || 'K-Pop 跳舞 / 整活聊天') : rawCat;

    const realMemes = records(raw.memes);
    const memes = realMemes.length ? realMemes : (cfg.defaultMemes || []);

    return Object.assign({}, raw, {
      star: Object.assign({}, s, {
        bio: effectiveBio,
        role: effectiveRole,
        category: effectiveCat,
        persona: effectivePersona,
        milestones: records(s.milestones),
        notices: records(s.notices).map(n => ({ ...n, link: safeUrl(n.link) })),
        avatar_proxy: safeImage(s.avatar_proxy) || cover,
        cover_url: safeImage(s.cover_url) || cover
      }),
      memes,
      wallpapers: photoList(raw.wallpapers),
      stickers: photoList(raw.stickers),
      fanart: photoList(raw.fanart),
      clips: records(raw.clips).map(c => ({
        ...c, url: safeUrl(c.url), cover_url: safeImage(c.cover_url)
      })).filter(c => c.url && !c.url.startsWith('#')),
      notes: records(raw.notes).filter(n => /^\d+$/.test(String(n.id)))
    });
  }

  // ---------- 全景固定背景 & 滚动压柔（仿 /star/liyuxuan） ----------
  function setupPanoramicBackdrop() {
    const header = document.querySelector('.masthead');
    const measure = () => document.documentElement.style.setProperty('--header-height', header.offsetHeight + 'px');
    measure();
    if ('ResizeObserver' in window) new ResizeObserver(() => requestAnimationFrame(measure)).observe(header);
    const host = document.getElementById('panoSlides');
    const scenes = (cfg.scenes && cfg.scenes.length) ? cfg.scenes : FALLBACK_CONFIG.scenes;
    host.textContent = '';

    const discoBtn = document.getElementById('discoBtn');
    const heroStage = document.getElementById('heroStage');
    const DISCO_ANCHORS = {
      dance: { x: 0.779, y: 0.123, size: 0.188 },
      music: { x: 0.784, y: 0.123, size: 0.188 }
    };
    const parseObjPos = raw => {
      const parts = String(raw || '50% 50%').trim().split(/\s+/);
      const toRatio = (tok, fallback) => {
        if (!tok) return fallback;
        if (tok === 'left' || tok === 'top') return 0;
        if (tok === 'right' || tok === 'bottom') return 1;
        if (tok === 'center') return 0.5;
        if (tok.endsWith('%')) {
          const n = parseFloat(tok);
          return Number.isFinite(n) ? n / 100 : fallback;
        }
        return fallback;
      };
      return [toRatio(parts[0], 0.5), toRatio(parts[1], 0.5)];
    };
    let discoRaf = 0;
    const syncDiscoHotspot = () => {
      discoRaf = 0;
      if (!discoBtn || !heroStage || heroStage.offsetParent === null) return;
      const sc = scenes[current];
      const img = imgs[current];
      if (!sc || sc.hasDisco === false || !img) return;
      const hostRect = host.getBoundingClientRect();
      const heroRect = heroStage.getBoundingClientRect();
      const boxW = hostRect.width;
      const boxH = hostRect.height;
      if (!boxW || !boxH) return;
      const anchor = sc.discoAnchor || DISCO_ANCHORS[sc.id] || DISCO_ANCHORS.dance;
      const natW = img.naturalWidth || 1942;
      const natH = img.naturalHeight || 809;
      const [posX, posY] = parseObjPos(getComputedStyle(img).objectPosition);
      const scale = Math.max(boxW / natW, boxH / natH);
      const drawW = natW * scale;
      const drawH = natH * scale;
      const offX = (boxW - drawW) * posX;
      const offY = (boxH - drawH) * posY;
      const cx = (hostRect.left - heroRect.left) + offX + anchor.x * drawW;
      const cy = (hostRect.top - heroRect.top) + offY + anchor.y * drawH;
      const diam = Math.max(52, Math.round(anchor.size * drawH * 1.04));
      const left = Math.round(Math.min(Math.max(8, cx - diam / 2), Math.max(8, heroRect.width - diam - 8)));
      const top = Math.round(Math.min(Math.max(12, cy - diam / 2), Math.max(12, heroRect.height - diam - 12)));
      discoBtn.style.left = left + 'px';
      discoBtn.style.top = top + 'px';
      discoBtn.style.right = 'auto';
      discoBtn.style.width = diam + 'px';
      discoBtn.style.height = diam + 'px';
    };
    const scheduleDiscoSync = () => {
      if (!discoRaf) discoRaf = requestAnimationFrame(syncDiscoHotspot);
    };

    const imgs = scenes.map((sc, i) => {
      const img = document.createElement('img');
      img.className = 'pano-slide' + (i === 0 ? ' is-current' : '');
      img.alt = sc.label || '';
      img.draggable = false;
      img.style.setProperty('--pos', sc.position || '62% center');
      img.style.setProperty('--mpos', sc.mobilePosition || '80% center');
      img.addEventListener('load', scheduleDiscoSync);
      if (i === 0) {
        img.src = sc.image;
        if (sc.smallImage) {
          img.srcset = `${sc.smallImage} 1152w, ${sc.image} 1942w`;
          img.sizes = '(max-width: 740px) 160vw, 100vw';
        }
        img.fetchPriority = 'high';
      } else {
        img.dataset.src = sc.image;
      }
      host.append(img);
      return img;
    });

    let current = 0;
    let requested = 0;
    const totalEl = document.getElementById('panoTotal');
    if (totalEl) totalEl.textContent = String(scenes.length).padStart(2, '0');

    async function select(nextIdx) {
      const idx = (nextIdx + scenes.length) % scenes.length;
      requested = idx;
      const img = imgs[idx];
      if (img.dataset.src && !img.src) img.src = img.dataset.src;
      try { await img.decode(); } catch {
        if (requested === idx) {
          requested = current;
          img.removeAttribute('src');
          toast('场景加载失败，请重试');
        }
        return;
      }
      if (requested !== idx) return;
      current = idx;
      imgs.forEach((el, i) => el.classList.toggle('is-current', i === current));
      const sc = scenes[current];
      document.getElementById('panoIdx').textContent = String(current + 1).padStart(2, '0');
      document.getElementById('panoBarFill').style.width = ((current + 1) / scenes.length * 100) + '%';
      document.getElementById('panoLabel').textContent = sc.label || '';
      document.getElementById('greeting').textContent = sc.greeting || '米崽们，准备好了吗？';
      play?.onSceneChange?.(sc.hasDisco !== false);
      scheduleDiscoSync();
    }

    document.getElementById('scenePrev')?.addEventListener('click', () => select(requested - 1));
    document.getElementById('sceneNext')?.addEventListener('click', () => select(requested + 1));
    bindSwipe(heroStage, step => select(requested + step));
    play?.onSceneChange?.(scenes[0]?.hasDisco !== false);
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(scheduleDiscoSync);
      ro.observe(host);
      if (heroStage) ro.observe(heroStage);
    }
    window.addEventListener('resize', scheduleDiscoSync, { passive: true });
    scheduleDiscoSync();

    // 平滑滚动状态同步（导航浅底切换 + --scroll）
    let ticking = false;
    function syncScroll() {
      ticking = false;
      const maxH = Math.max(320, window.innerHeight * 0.72);
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxH));
      document.documentElement.style.setProperty('--scroll', ratio.toFixed(3));
      document.body.classList.toggle('is-scrolled', window.scrollY > 10);
    }
    window.addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(syncScroll); }
    }, { passive: true });
    syncScroll();
  }

  // ---------- 真实粉丝留言飘屏（严格只展示真实留言，无假弹幕） ----------
  function spawnRealNoteBubble(note, isMine = false) {
    if (!driftLayer || !ui.driftEnabled || !note || !note.content) return;
    if (route === 'home' && coverVisible && !isMine) return;
    if (driftLayer.childElementCount >= 5 && !isMine) return;
    const el = document.createElement('div');
    el.className = 'drift-note' + (isMine ? ' is-mine' : '');
    const ico = document.createTextNode(note.pinned ? '📌 ' : '💌 ');
    const nick = document.createElement('b');
    nick.textContent = '@' + String(note.nick || '热心米崽').slice(0, 14) + '：';
    const txt = document.createTextNode(String(note.content).slice(0, 48));
    el.append(ico, nick, txt);
    const lanes = [4, 24, 46, 68];
    const laneTop = lanes[Math.floor(Math.random() * lanes.length)];
    el.style.top = laneTop + '%';
    const dur = 15 + Math.random() * 6;
    el.style.setProperty('--dur', dur.toFixed(1) + 's');
    driftLayer.append(el);
    setTimeout(() => el.remove(), (dur + 0.5) * 1000);
  }

  function startRealNotesDrift() {
    clearInterval(driftTimer);
    driftTimer = setInterval(() => {
      const publicNotes = (data && Array.isArray(data.notes)) ? data.notes.filter(n => !isInternalNote(n)) : [];
      if (document.hidden || !ui.driftEnabled || !publicNotes.length || (route === 'home' && coverVisible)) return;
      const note = publicNotes[driftCursor % publicNotes.length];
      driftCursor += 1;
      spawnRealNoteBubble(note, false);
    }, 3600);
  }

  function setupQuickNoteBar() {
    const toggleBtn = document.getElementById('driftToggleBtn');
    toggleBtn?.addEventListener('click', () => {
      ui.driftEnabled = !ui.driftEnabled;
      toggleBtn.setAttribute('aria-pressed', String(ui.driftEnabled));
      toggleBtn.textContent = ui.driftEnabled ? '💌 真实留言飘屏：开' : '💌 真实留言飘屏：关';
      if (!ui.driftEnabled && driftLayer) driftLayer.textContent = '';
    });

    document.getElementById('quickNoteForm')?.addEventListener('submit', submitForm);
    document.getElementById('quickNoteSubmit').disabled = false;
  }

  function bindSwipe(area, step) {
    if (!area) return;
    let start;
    area.addEventListener('pointerdown', event => {
      start = null;
      if (!event.isPrimary || event.button !== 0 || event.target.closest('button, a, input')) return;
      start = { x: event.clientX, y: event.clientY, id: event.pointerId };
      area.setPointerCapture(event.pointerId);
    });
    area.addEventListener('lostpointercapture', () => { start = null; });
    area.addEventListener('pointerup', event => {
      if (!start || start.id !== event.pointerId) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
      start = null;
    });
    area.addEventListener('keydown', event => {
      if (event.key === 'ArrowRight') step(1);
      if (event.key === 'ArrowLeft') step(-1);
    });
  }

  function setupPlaylistSongs() {
    document.querySelectorAll('[data-playlist]').forEach(button => {
      button.addEventListener('click', () => playlist.showModal());
    });
  }

  // ==================== 5 个奶油毛玻璃独创页面 ====================
  function renderHomeLower(d) {
    const notices = Array.isArray(d.star.notices) ? d.star.notices : [];
    const pubClips = (Array.isArray(d.clips) ? d.clips : []).filter(c => !isSpecialClip(c));
    const pubNotes = (Array.isArray(d.notes) ? d.notes : []).filter(n => !isInternalNote(n));
    const topClip = pubClips[0];
    const topPhoto = (d.wallpapers && d.wallpapers[0]) || (d.fanart && d.fanart[0]);
    const topSticker = d.stickers && d.stickers[0];
    const topNote = pubNotes[0];

    return '<div class="pg-wrap">' +
      '<div class="home-desk-grid">' +
        '<section class="desk-board">' +
          '<div class="pg-head">' +
            '<div><span class="pg-kicker">NOTICE BOARD · 练舞室黑板报</span><h2 class="pg-title">练舞室公告 &amp; 请假条</h2></div>' +
            '<span class="pg-meta">' + notices.length + ' 条记录</span>' +
          '</div>' +
          '<div class="desk-notices">' +
            (notices.length ? notices.slice(0, 5).map(n => {
              const cls = n.kind === '请假' ? ' is-leave' : (n.kind === '活动' ? ' is-act' : '');
              return '<div class="desk-notice-item">' +
                '<span class="dn-date">' + esc(n.date || '最新') + '</span>' +
                '<span class="dn-kind' + cls + '">' + esc(n.kind || '公告') + '</span>' +
                '<div>' + esc(n.text) + (n.link ? ('<br><a class="dn-link" href="' + esc(n.link) + '">' + esc(n.link_text || '去看看 →') + '</a>') : '') + '</div>' +
              '</div>';
            }).join('') : '<p class="pg-meta">暂无最新公告，先逛逛上面的拍立得咕卡工坊和 3D 镭射小卡机吧～</p>') +
          '</div>' +
        '</section>' +
        '<section class="desk-welcome-card">' +
          '<div>' +
            '<span class="pg-kicker">FIRST VISIT · 新米崽报道</span>' +
            '<div class="desk-welcome-row" style="margin-top:10px">' +
              '<img src="/stars/huashengmi/assets/pet-3500.webp" width="76" height="76" alt="">' +
              '<div><h3>3 分钟认识最强 3500</h3><p>翻看可 3D 翻转的花生米专属名片、人设手卡和直播间黑话词典，顺手看看右下角会跳《恋爱的条件》的毛绒桌宠！</p></div>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<a class="pg-btn is-solid" href="#/archive">进入 米米米米米 →</a>' +
            '<button type="button" class="pg-btn" data-open-cards>✨ 抽 3D 镭射小卡</button>' +
          '</div>' +
        '</section>' +
      '</div>' +

      '<section>' +
        '<div class="pg-head pg-head-light" style="margin-bottom:14px">' +
          '<div><span class="pg-kicker">ALL ROOMS</span><h2 class="pg-title">练舞室全部房间传送门</h2></div>' +
          '<span class="pg-meta">真实数据实时同步</span>' +
        '</div>' +
        '<div class="home-portals">' +
          '<a class="hp-card" href="#/clips"><div class="hp-top"><span>📺</span><span class="hp-count">' + pubClips.length + ' 条</span></div><div><strong>复古电视放映室</strong><p>' + esc(topClip ? topClip.title : '去看花生米舞蹈合集与高能切片') + '</p></div></a>' +
          '<a class="hp-card" href="#/gallery"><div class="hp-top"><span>📸</span><span class="hp-count">' + ((d.wallpapers ? d.wallpapers.length : 0) + (d.fanart ? d.fanart.length : 0)) + ' 张</span></div><div><strong>花生米星光拍立得馆</strong><p>' + esc(topPhoto ? topPhoto.title : '高清美图与粉丝二创展厅（同步接入小卡池）') + '</p></div></a>' +
          '<a class="hp-card" href="#/stickers"><div class="hp-top"><span>😆</span><span class="hp-count">' + (d.stickers ? d.stickers.length : 0) + ' 张</span></div><div><strong>毛绒表情包贴纸袋</strong><p>' + esc(topSticker ? topSticker.title : '一键复制斗图表情包') + '</p></div></a>' +
          '<a class="hp-card" href="#/wall"><div class="hp-top"><span>💌</span><span class="hp-count">' + pubNotes.length + ' 封</span></div><div><strong>米崽来信邮局</strong><p>' + esc(topNote ? ('@' + topNote.nick + '：' + topNote.content) : '给花生米寄出第一封信') + '</p></div></a>' +
        '</div>' +
      '</section>' +
    '</div>';
  }

  function renderLexGridHtml(d) {
    const memes = Array.isArray(d.memes) ? d.memes : [];
    const q = String(ui.memeQ || '').trim().toLowerCase();
    const cat = ui.memeCat || 'all';
    const filtered = memes.filter(m => {
      if (cat !== 'all' && m.category !== cat) return false;
      if (!q) return true;
      return (m.term + ' ' + m.meaning + ' ' + (m.example || '')).toLowerCase().includes(q);
    });
    if (!filtered.length) {
      return '<div class="plush-empty"><img src="/stars/huashengmi/assets/pet-cool.webp" alt=""><h3>没搜到这个黑话词条</h3><p>换个关键词试试，或者直接去投喂站补充新梗！</p><a class="pg-btn is-solid" href="#/submit?kind=meme">+ 补充直播间新梗</a></div>';
    }
    return '<div class="lex-grid">' + filtered.map(m =>
      '<article class="lex-card">' +
        '<div class="lex-card-head"><span class="lex-term">' + esc(m.term) + '</span><span class="lex-cat">' + esc(m.category || '弹幕黑话') + '</span></div>' +
        '<div class="lex-meaning">' + esc(m.meaning) + '</div>' +
        (m.example ? '<div class="lex-ex">💬 弹幕例句：' + esc(m.example) + '</div>' : '') +
        '<div class="lex-foot">词条整理：@' + esc(m.author_nick || '水友分享') + verifiedBadge(m.member_verified) + '</div>' +
      '</article>'
    ).join('') + '</div>';
  }

  function renderArchivePage(d) {
    const s = d.star;
    const cleanName = String(s.name || '花生米').replace(/【牛牛】/g, '');
    const basePersona = Array.isArray(s.persona) ? s.persona : [];
    const approvedUserCards = (Array.isArray(d.notes) ? d.notes : [])
      .filter(n => isArchiveNote(n) && Number(n.pinned) === 1)
      .map(parseArchiveNote);
    const persona = basePersona.concat(approvedUserCards);
    const milestones = Array.isArray(s.milestones) ? s.milestones : [];
    const memes = Array.isArray(d.memes) ? d.memes : [];
    const cats = ['all'];
    memes.forEach(m => { if (m.category && !cats.includes(m.category)) cats.push(m.category); });

    return '<div class="pg-wrap">' +
      '<div class="pg-head pg-head-light">' +
        '<div><span class="pg-kicker">MI MI MI · 米米米米米</span><h2 class="pg-title">花生米专属名片 &amp; 档案手账</h2></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button type="button" class="pg-btn is-solid" id="hmToggleArchSub">➕ 补充档案手账</button>' +
          '<button type="button" class="pg-btn" data-open-cards>✨ 抽 3D 镭射小卡</button>' +
        '</div>' +
      '</div>' +

      '<form class="sub-panel" id="hmArchSubForm" method="post" hidden style="max-width:none;margin:0">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
          '<strong style="font-size:15px">📒 补充档案手账（内容会作为公开留言发布）</strong>' +
          '<span class="pg-meta">提交后经管理员审核精选即收录进分站档案，请勿填写隐私信息。</span>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">' +
          '<input class="post-inp" name="title" required maxlength="24" placeholder="手账标题（如：K-Pop 舞台瞬间）">' +
          '<input class="post-inp" name="nick" required maxlength="20" placeholder="你的米崽昵称">' +
          '<input class="post-inp" name="quote" maxlength="40" placeholder="名台词 / 补充金句（选填）">' +
        '</div>' +
        '<textarea class="post-ta" name="desc" required maxlength="140" placeholder="写下你想补充进花生米档案手账的故事、人设或名场面…"></textarea>' +
        '<div style="display:flex;justify-content:flex-end;gap:8px">' +
          '<button type="button" class="pg-btn" id="hmCancelArchSub">取消</button>' +
          '<button type="submit" class="pg-btn is-solid" id="hmArchSubBtn">📨 公开发布并申请收录</button>' +
        '</div>' +
      '</form>' +

      '<div class="arch-hero">' +
        '<div class="id-flip-scene" id="idFlipScene">' +
          '<div class="id-flip-card">' +
            '<div class="id-face id-front">' +
              '<div>' +
                '<div class="id-lanyard"></div>' +
                '<div class="id-top-strip"><span>PEANUT CARD · NO.3500</span><span>ROOM ' + esc(s.room_id) + '</span></div>' +
                '<div class="id-main-person">' +
                  '<img src="' + esc(s.avatar_proxy || '/stars/huashengmi/cover.jpg') + '" alt="' + esc(cleanName) + '">' +
                  '<div><div class="id-name">' + esc(cleanName) + '</div><div class="id-role">' + esc(s.role) + '</div></div>' +
                '</div>' +
                '<div class="id-rows">' +
                  '<div class="id-row"><span>粉丝牌 / 粉丝称呼</span><b>' + esc(s.badge_name || '米崽') + ' · 米崽大家庭</b></div>' +
                  '<div class="id-row"><span>主营特色</span><b>' + esc(s.category) + '</b></div>' +
                  '<div class="id-row"><span>本命女团</span><b>KISS OF LIFE</b></div>' +
                  '<div class="id-row"><span>开播规律</span><b>' + esc(s.schedule_text || '晚间常驻开播') + '</b></div>' +
                '</div>' +
              '</div>' +
              '<div class="id-flip-hint">✨ 点一下名片，3D 翻面查看背面档案 ↻</div>' +
            '</div>' +
            '<div class="id-face id-back" aria-hidden="true">' +
              '<div>' +
                '<div class="id-lanyard"></div>' +
                '<div class="id-top-strip"><span>BACK SIDE · 米米米简介</span><span>🥜 × 🐾</span></div>' +
                '<p style="margin:14px 0;font-size:13.8px;line-height:1.72">' + esc(s.bio) + '</p>' +
                '<div class="id-rows">' +
                  '<div class="id-row"><span>合集曲目</span><b>' + ((Array.isArray(cfg.performedSongs) && cfg.performedSongs.length) ? (cfg.performedSongs.length + ' 首（BV1fWU3zKE16）') : '待同步') + '</b></div>' +
                  '<div class="id-row"><span>隐藏技能</span><b>干饭 &amp; 嘴硬不认流口水</b></div>' +
                '</div>' +
              '</div>' +
              '<div class="id-flip-hint">↻ 点击翻回正面</div>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="id-flip-trigger" aria-label="翻转花生米专属名片" aria-pressed="false"></button>' +
        '</div>' +

        '<div class="dossier-grid">' +
          persona.map((p, idx) =>
            '<article class="dossier-card">' +
              '<span class="dossier-tab">' + (p.fromUser ? ('粉丝补充 · @' + esc(p.author)) : ('FILE 0' + (idx + 1))) + '</span>' +
              '<div><h3>' + esc(p.title) + '</h3><p style="margin-top:8px">' + esc(p.desc) + '</p></div>' +
              (p.quote ? '<div class="dossier-quote">' + esc(p.quote) + '</div>' : '') +
            '</article>'
          ).join('') +
        '</div>' +
      '</div>' +

      '<section class="pg-wrap" style="gap:14px">' +
        '<div class="pg-head pg-head-light">' +
          '<div><span class="pg-kicker">LEXICON · 黑话词典</span><h2 class="pg-title">直播间名梗手卡</h2></div>' +
          '<a class="pg-btn is-solid" href="#/submit?kind=meme">+ 补充直播间新梗</a>' +
        '</div>' +
        '<div class="lex-tools">' +
          '<input class="lex-search" aria-label="检索直播间黑话" id="hmMemeSearch" type="search" value="' + esc(ui.memeQ) + '" placeholder="实时检索黑话：试试搜 3500 / 流口水 / 米崽…">' +
          cats.map(c => '<button type="button" class="lex-pill' + (ui.memeCat === c ? ' is-on' : '') + '" data-hm-mcat="' + esc(c) + '">' + (c === 'all' ? '全部' : esc(c)) + '</button>').join('') +
        '</div>' +
        '<div id="lexGridHost">' + renderLexGridHtml(d) + '</div>' +
      '</section>' +

      '<section class="pg-wrap" style="gap:14px">' +
        '<div class="pg-head pg-head-light">' +
          '<div><span class="pg-kicker">MILESTONES</span><h2 class="pg-title">高光成长时间轴</h2></div>' +
          '<span class="pg-meta">持续更新 · 实时同步</span>' +
        '</div>' +
        '<div class="mile-grid">' +
          milestones.map(ms =>
            '<article class="mile-card">' +
              '<div class="mile-top"><span>' + esc([ms.year, ms.date].filter(Boolean).join(' · ') || 'CHAPTER') + '</span><span class="mile-stamp">' + esc(ms.stamp || 'MARK') + '</span></div>' +
              '<h3>' + esc(ms.title) + '</h3><p>' + esc(ms.desc) + '</p>' +
            '</article>'
          ).join('') +
        '</div>' +
      '</section>' +
    '</div>';
  }

  function renderClipsPage(d) {
    const rawClips = (Array.isArray(d.clips) ? d.clips : []).filter(c => !isSpecialClip(c));
    const allClips = clipsEngine ? clipsEngine.enrichAll(rawClips, cfg) : rawClips.map(c => ({
      ...c, _cat: 'other', _catMeta: { id: 'other', label: '其他切片', emoji: '🎬' }, _cleanTitle: c.title, _rawTitle: c.title, _dateLabel: ''
    }));
    const fallbackCover = d.star.cover_url || '/stars/huashengmi/cover.jpg';
    const featuredClips = allClips.filter(c => Number(c.featured) === 1).slice(0, 3);
    const plat = ui.clipPlat || 'all';
    const cat = ui.clipCat || 'all';
    const platClips = plat === 'all' ? allClips : allClips.filter(c => c.platform === plat);
    const catCounts = clipsEngine ? clipsEngine.countByCategory(platClips) : { all: platClips.length };
    const danceTimeline = clipsEngine ? clipsEngine.getDancePool(allClips, cfg) : [];
    const performedSongs = Array.isArray(cfg.performedSongs) && cfg.performedSongs.length ? cfg.performedSongs : FALLBACK_CONFIG.performedSongs;

    const channels = [
      {
        label: 'CH 01 · 舞蹈合集 BV1fWU3zKE16',
        tag: '💃 练舞室镇馆合集 · 共 ' + performedSongs.length + ' 首曲目',
        title: cfg.danceVideoTitle || FALLBACK_CONFIG.danceVideoTitle,
        desc: cfg.danceVideoSubtitle || FALLBACK_CONFIG.danceVideoSubtitle,
        url: safeUrl(cfg.danceVideoUrl) || FALLBACK_CONFIG.danceVideoUrl,
        songs: performedSongs
      }
    ].concat(featuredClips.map((c, idx) => ({
      label: `CH 0${idx + 2} · 管理员精选`,
      tag: '⭐ 管理员置顶精选 · ' + (c.platform || 'B站'),
      title: c._cleanTitle || c.title,
      desc: c.description || ('由 @' + (c.author_nick || 'UP主') + ' 分享的精选高光切片！'),
      url: c.url,
      songs: []
    })));

    const chIdx = Math.min(ui.tvChannel, channels.length - 1);
    const activeCh = channels[chIdx] || channels[0];

    const filtered = platClips.filter(c => cat === 'all' || c._cat === cat);
    const sorted = filtered.slice();
    if (ui.clipSort === 'hot') {
      sorted.sort((a, b) => ((Number(b.play_count) || 0) - (Number(a.play_count) || 0)) || (itemIdNum(b) - itemIdNum(a)));
    } else {
      sorted.sort((a, b) => (itemTime(b) - itemTime(a)) || (itemIdNum(b) - itemIdNum(a)));
    }
    const visible = sorted.slice(0, ui.clipLimit);
    const remain = sorted.length - visible.length;
    const plats = [['all', '全平台'], ['bilibili', 'B站'], ['douyin', '抖音'], ['huya', '虎牙'], ['local', '站内直放']];
    const cats = clipsEngine ? clipsEngine.CATEGORIES : [{ id: 'all', label: '全部切片', emoji: '📺' }];

    return '<div class="pg-wrap">' +
      '<section class="crt-tv-shell" aria-label="花生米复古粉色小电视放映机">' +
        '<div class="crt-screen">' +
          '<div>' +
            '<span class="crt-ch-tag">' + esc(activeCh.tag) + '</span>' +
            '<h3 style="margin-top:10px">' + esc(activeCh.title) + '</h3>' +
            '<p style="margin-top:6px">' + esc(activeCh.desc) + '</p>' +
          '</div>' +
          '<div class="crt-acts">' +
            '<a class="pg-btn is-solid" href="' + esc(activeCh.url) + '" target="_blank" rel="noopener noreferrer">▶ 立即播放 ↗</a>' +
            '<button type="button" class="pg-btn" data-random-dance>🎲 随机看一支舞</button>' +
            '<button type="button" class="pg-btn" data-open-tier>🏆 米的 Yes or Yes</button>' +
          '</div>' +
        '</div>' +
        '<div class="crt-panel">' +
          '<div class="crt-knobs" aria-hidden="true"><i></i><i></i></div>' +
          '<div class="crt-ch-list">' +
            channels.map((ch, idx) => '<button type="button" class="crt-ch-btn' + (idx === chIdx ? ' is-on' : '') + '" data-tv-ch="' + idx + '">' + esc(ch.label) + '</button>').join('') +
          '</div>' +
          '<div style="font-size:11.5px;text-align:center;opacity:.85">精选优质切片自动上电视 📺</div>' +
        '</div>' +
      '</section>' +

      '<section class="stage-timeline-sec" aria-label="花生米翻跳舞台编年史">' +
        '<div class="pg-head pg-head-light">' +
          '<div><span class="pg-kicker">STAGE CHRONICLE · 舞台记忆</span><h2 class="pg-title">💃 花生米舞台编年史（' + danceTimeline.length + ' 支）</h2></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<button type="button" class="pg-btn" data-random-dance>🎲 随机看一支舞</button>' +
            '<button type="button" class="pg-btn is-solid" data-open-tier>🏆 去排《米的 Yes or Yes》</button>' +
          '</div>' +
        '</div>' +
        '<div class="stage-timeline-track">' +
          danceTimeline.map((st, idx) =>
            '<a class="stage-card" href="' + esc(st.url) + '" target="_blank" rel="noopener noreferrer" title="' + esc(st.rawTitle || st.title) + '">' +
              '<div class="stage-card-thumb">' +
                '<img src="' + esc(st.cover || fallbackCover) + '" alt="' + esc(st.title) + '" loading="lazy" referrerpolicy="no-referrer" data-fallback="/stars/huashengmi/assets/dance-small.webp">' +
                '<span class="stage-idx">#' + String(idx + 1).padStart(2, '0') + '</span>' +
                '<span class="stage-date">' + esc(st.date || '舞台收录') + '</span>' +
              '</div>' +
              '<div class="stage-card-body">' +
                '<strong>' + esc(st.title) + '</strong>' +
                '<span>' + esc(st.tag || (st.playCount ? fmtPlay(st.playCount) : '点击去 B 站看舞台 ↗')) + '</span>' +
              '</div>' +
            '</a>'
          ).join('') +
        '</div>' +
      '</section>' +

      '<section class="pg-wrap" style="gap:14px">' +
        '<div class="pg-head pg-head-light">' +
          '<div><span class="pg-kicker">VHS ARCHIVE · 录像带切片库</span><h2 class="pg-title">名场面切片（' + filtered.length + ' / ' + allClips.length + ' 条）</h2></div>' +
          '<a class="pg-btn is-solid" href="#/submit?kind=clip">+ 投稿名场面切片</a>' +
        '</div>' +
        '<div class="hm-cat-bar" role="group" aria-label="按内容主题筛选">' +
          cats.map(ct => '<button type="button" class="lex-pill' + (cat === ct.id ? ' is-on' : '') + '" data-hm-ccat="' + esc(ct.id) + '">' + ct.emoji + ' ' + esc(ct.label) + ' <em>' + (catCounts[ct.id] || 0) + '</em></button>').join('') +
        '</div>' +
        '<div class="hm-clips-toolbar">' +
          '<div style="display:flex;gap:7px;flex-wrap:wrap">' +
            plats.map(p => '<button type="button" class="lex-pill' + (plat === p[0] ? ' is-on' : '') + '" data-sm-cplat="' + p[0] + '">' + p[1] + '</button>').join('') +
          '</div>' +
          '<div class="hm-sort-group">' +
            '<button type="button" class="hm-sort-btn' + (ui.clipSort === 'latest' ? ' is-on' : '') + '" data-hm-csort="latest">最新上架</button>' +
            '<button type="button" class="hm-sort-btn' + (ui.clipSort === 'hot' ? ' is-on' : '') + '" data-hm-csort="hot">最热播放 🔥</button>' +
          '</div>' +
        '</div>' +

        (visible.length ? '<div class="vhs-grid">' + visible.map(c => {
          const isLocal = safeUrl(c.url, true) && /\.(?:mp4|webm)(?:\?|$)/i.test(c.url || '');
          const catBadge = '<span class="vhs-cat-tag">' + esc(c._catMeta?.emoji || '🎬') + ' ' + esc(c._catMeta?.label || '切片') + '</span>';
          if (isLocal) {
            return '<article class="vhs-card"><div class="vhs-thumb"><video controls playsinline preload="metadata"' + (c.cover_url ? ' poster="' + esc(c.cover_url) + '"' : '') + ' src="' + esc(c.url) + '"></video>' + catBadge + '</div><div class="vhs-body"><div class="vhs-title" title="' + esc(c._rawTitle) + '">' + esc(c._cleanTitle) + '</div><div class="vhs-foot"><span>@' + esc(c.author_nick || '水友') + '</span><a href="' + esc(c.url) + '" download>下载</a></div></div></article>';
          }
          return '<article class="vhs-card">' +
            '<a class="vhs-thumb" href="' + esc(c.url) + '" target="_blank" rel="noopener noreferrer">' +
              '<img src="' + esc(c.cover_url || fallbackCover) + '" data-fallback="' + esc(fallbackCover) + '" alt="' + esc(c._cleanTitle) + '" loading="lazy">' +
              catBadge +
              (Number(c.featured) === 1 ? '<span class="vhs-feat-ribbon">⭐ 精选</span>' : '') +
              (c.duration ? '<span class="vhs-dur">' + esc(c.duration) + '</span>' : '') +
            '</a>' +
            '<div class="vhs-body">' +
              '<a class="vhs-title" href="' + esc(c.url) + '" target="_blank" rel="noopener noreferrer" title="原题：' + esc(c._rawTitle) + '">' + esc(c._cleanTitle) + '</a>' +
              '<div class="vhs-foot"><span>@' + esc(c.author_nick || 'UP主') + verifiedBadge(c.member_verified) + '</span><span class="vhs-foot-r">' + esc(fmtPlay(c.play_count)) + ' ↗</span></div>' +
            '</div>' +
          '</article>';
        }).join('') + '</div>' : '<div class="plush-empty"><img src="/stars/huashengmi/assets/pet-peanut.webp" alt=""><h3>这个分区暂时还没有切片</h3><a class="pg-btn is-solid" href="#/submit?kind=clip">+ 投稿第一条切片</a></div>') +

        (sorted.length > 12 ? '<div class="hm-clips-pager">' +
          (remain > 0 ? '<button type="button" class="hm-pager-btn" data-hm-cmore>展开更多切片（还剩 ' + remain + ' 条）</button>' : '') +
          (visible.length > 12 ? '<button type="button" class="hm-pager-btn is-ghost" data-hm-cless>收起列表</button>' : '') +
        '</div>' : '') +
      '</section>' +
    '</div>';
  }

  function itemTime(item) {
    const raw = item?.created_at;
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw === 'string' && raw.trim()) {
      const num = Number(raw);
      if (Number.isFinite(num)) return num;
      const parsed = Date.parse(raw);
      if (Number.isFinite(parsed)) return parsed;
    }
    return 0;
  }

  function itemIdNum(item) {
    const n = Number(item?.id);
    return Number.isFinite(n) ? n : 0;
  }

  function renderGalleryPage(d) {
    const all = d.wallpapers.concat(d.fanart);
    const stickers = (Array.isArray(d.stickers) ? d.stickers : []).slice();
    const rarityMap = studio?.computeGalleryRarityMap?.(all) || new Map();
    const stickerRarityMap = studio?.computeGalleryRarityMap?.(stickers) || new Map();
    const gf = ui.galFilter || 'all';
    const galSort = ui.galSort === 'latest' ? 'latest' : 'hot';
    const stickerSort = ui.stickerSort === 'latest' ? 'latest' : 'hot';
    if (stickerSort === 'latest') {
      stickers.sort((a, b) => (itemTime(b) - itemTime(a)) || (itemIdNum(b) - itemIdNum(a)));
    } else {
      stickers.sort((a, b) => ((Number(b.likes) || 0) - (Number(a.likes) || 0)) || (itemTime(b) - itemTime(a)) || (itemIdNum(b) - itemIdNum(a)));
    }
    const list = all.filter(g => {
      if (gf === 'desktop') return g.kind === 'wallpaper' && g.aspect !== 'mobile';
      if (gf === 'mobile') return g.kind === 'wallpaper' && g.aspect === 'mobile';
      if (gf === 'fanart') return g.kind === 'fanart';
      return true;
    });
    if (galSort === 'latest') {
      list.sort((a, b) => (itemTime(b) - itemTime(a)) || (itemIdNum(b) - itemIdNum(a)));
    } else {
      list.sort((a, b) => ((Number(b.likes) || 0) - (Number(a.likes) || 0)) || (itemTime(b) - itemTime(a)) || (itemIdNum(b) - itemIdNum(a)));
    }
    const tabs = [['all', '全部 (' + all.length + ')'], ['desktop', '横屏壁纸'], ['mobile', '竖屏写真'], ['fanart', '粉丝二创 (' + (d.fanart ? d.fanart.length : 0) + ')']];
    const rots = ['-2.1deg', '1.4deg', '-1.2deg', '2deg', '-0.8deg', '1.6deg'];

    return '<div class="pg-wrap">' +
      '<div class="pg-head pg-head-light">' +
        '<div><span class="pg-kicker">POLAROID GALLERY · 星光拍立得馆</span><h2 class="pg-title">花生米星光拍立得 &amp; 二创画廊</h2></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button type="button" class="pg-btn is-solid" data-open-diy>📸 导入本地照片 DIY 拍立得</button><button type="button" class="pg-btn" data-open-cards>✨ 抽拍立得联动小卡</button></div>' +
      '</div>' +
      '<div class="polaroid-rule-banner">✨ <b>拍立得点赞决定 3D 小卡稀有度</b>：给喜欢的照片点赞，点赞越多越稀有（≥10赞或人气榜首 ≥3赞 晋升 <b>🌟 UR 金光卡</b> · ≥3赞或人气前列晋升 <b>💜 SSR 紫光卡</b>），站内卡通毛绒卡为普通 R/SR 档！</div>' +
      '<div class="hm-clips-toolbar">' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          tabs.map(t => '<button type="button" class="lex-pill' + (gf === t[0] ? ' is-on' : '') + '" data-sm-gfilt="' + t[0] + '">' + t[1] + '</button>').join('') +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
          '<div class="hm-sort-group" role="group" aria-label="拍立得排序">' +
            '<button type="button" class="hm-sort-btn' + (galSort === 'hot' ? ' is-on' : '') + '" data-hm-gsort="hot" aria-pressed="' + (galSort === 'hot') + '">最热点赞 🔥</button>' +
            '<button type="button" class="hm-sort-btn' + (galSort === 'latest' ? ' is-on' : '') + '" data-hm-gsort="latest" aria-pressed="' + (galSort === 'latest') + '">最新上架</button>' +
          '</div>' +
          '<a class="pg-btn is-cta" href="#/submit?kind=gallery">📤 投稿美图 / 二创 ✨</a>' +
        '</div>' +
      '</div>' +
      '<div class="corkboard">' +
        (list.length ? '<div class="polaroid-grid">' + list.map((g, idx) => {
          const rTag = rarityMap.get(String(g.id)) || 'SR';
          const rIco = rTag === 'UR' ? '🌟' : (rTag === 'SSR' ? '💜' : '🩵');
          const imgSrc = g.preview_url || g.thumb_url || g.image_url;
          const fbChain = [...new Set([g.thumb_url, g.image_url, '/stars/huashengmi/assets/pet-peanut.webp'].filter(u => u && u !== imgSrc))];
          return '<article class="polaroid-card" style="--rot:' + rots[idx % rots.length] + '">' +
            '<span class="polaroid-rarity-tag r-' + esc(rTag) + '">' + rIco + ' 小卡 ' + esc(rTag) + '</span>' +
            '<img src="' + esc(imgSrc) + '" data-fallbacks="' + esc(fbChain.join('|')) + '" alt="' + esc(g.title) + '" data-sm-lb="' + esc(g.id) + '" loading="lazy" decoding="async">' +
            '<div class="polaroid-cap"><div><strong>' + esc(g.title) + '</strong><span>@' + esc(g.author_nick || '水友分享') + verifiedBadge(g.member_verified) + '</span></div></div>' +
            '<div class="polaroid-acts">' +
              '<button type="button" class="polaroid-like-btn' + (visitLikedPhotos.has(String(g.id)) ? ' is-liked' : '') + '" data-hm-glike="' + esc(g.id) + '" title="' + (visitLikedPhotos.has(String(g.id)) ? '本次访问已给这张照片点过赞' : '给这张照片点赞（提升 3D 小卡稀有度）') + '">♥ ' + g.likes + (visitLikedPhotos.has(String(g.id)) ? ' 已赞' : ' 赞') + '</button>' +
              '<a class="polaroid-dl" href="' + esc(g.image_url) + '" download data-sm-dl="' + esc(g.id) + '">原图 ↓</a>' +
            '</div>' +
          '</article>';
        }).join('') + '</div>' : '<div class="plush-empty"><img src="/stars/huashengmi/assets/pet-puppy.webp" alt=""><h3>星光拍立得馆正在等第一张作品</h3><p>点上方「📸 导入本地照片 DIY 拍立得」立刻做一张，或者投稿美图（上传后会自动加入 3D 镭射小卡池哦！）</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="pg-btn is-solid" data-open-diy>📸 打开咕卡工坊</button><a class="pg-btn" href="#/submit?kind=gallery">+ 上传作品</a></div></div>') +
      '</div>' +

      '<section class="sticker-pouch" id="smStickersSec">' +
        '<div class="pg-head" style="margin-bottom:10px">' +
          '<div><span class="pg-kicker">STICKER POUCH</span><h2 class="pg-title">毛绒表情包贴纸袋</h2></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
            '<div class="hm-sort-group" role="group" aria-label="表情包排序">' +
              '<button type="button" class="hm-sort-btn' + (stickerSort === 'hot' ? ' is-on' : '') + '" data-hm-ssort="hot" aria-pressed="' + (stickerSort === 'hot') + '">最热点赞 🔥</button>' +
              '<button type="button" class="hm-sort-btn' + (stickerSort === 'latest' ? ' is-on' : '') + '" data-hm-ssort="latest" aria-pressed="' + (stickerSort === 'latest') + '">最新上架</button>' +
            '</div>' +
            '<button type="button" class="pg-btn" data-open-diy>🎨 去咕卡工坊贴图</button>' +
            '<a class="pg-btn is-solid" href="#/submit?kind=sticker">+ 投递表情包</a>' +
          '</div>' +
        '</div>' +
        '<div class="polaroid-rule-banner" style="margin-bottom:14px">✨ <b>表情包点赞同样决定 3D 小卡稀有度</b>：给喜欢的表情包点赞，点赞越高越稀有，自动联动小卡祈愿池！</div>' +
        (stickers.length ? '<div class="sticker-grid">' + stickers.map(g => {
          const srTag = stickerRarityMap.get(String(g.id)) || 'SR';
          const srIco = srTag === 'UR' ? '🌟' : (srTag === 'SSR' ? '💜' : '🩵');
          const liked = visitLikedPhotos.has(String(g.id));
          const stkSrc = g.thumb_url || g.preview_url || g.image_url;
          const stkFbChain = [...new Set([g.preview_url, g.image_url, '/stars/huashengmi/assets/pet-peanut.webp'].filter(u => u && u !== stkSrc))];
          return '<article class="sticker-item">' +
            '<span class="sticker-rarity-tag r-' + esc(srTag) + '">' + srIco + ' 小卡 ' + esc(srTag) + '</span>' +
            '<img src="' + esc(stkSrc) + '" data-fallbacks="' + esc(stkFbChain.join('|')) + '" alt="' + esc(g.title) + '" data-sm-lb="' + esc(g.id) + '" loading="lazy" decoding="async">' +
            '<div class="sticker-name">' + esc(g.title) + '</div>' +
            '<div class="sticker-btns">' +
              '<button type="button" class="polaroid-like-btn' + (liked ? ' is-liked' : '') + '" data-hm-glike="' + esc(g.id) + '" title="' + (liked ? '本次访问已给这张表情包点过赞' : '给这张表情包点赞（提升 3D 小卡稀有度）') + '">♥ ' + Number(g.likes || 0) + (liked ? ' 已赞' : ' 赞') + '</button>' +
              '<button type="button" class="polaroid-dl" data-sm-copy="' + esc(g.image_url) + '" title="复制表情包到剪贴板">复制</button>' +
              '<a class="polaroid-dl" href="' + esc(g.image_url) + '" download data-sm-dl="' + esc(g.id) + '">保存 ↓</a>' +
            '</div>' +
          '</article>';
        }).join('') + '</div>' : '<div class="plush-empty"><img src="/stars/huashengmi/assets/pet-3500.webp" alt=""><h3>表情包贴纸袋还空着呢</h3><p>把群里最好笑的花生米表情包投进来，点赞即可升级小卡稀有度，还能带去咕卡工坊贴贴！</p><a class="pg-btn is-solid" href="#/submit?kind=sticker">+ 投递第一张表情包</a></div>') +
      '</section>' +
    '</div>';
  }

  function wallColCount() {
    const w = window.innerWidth || 1280;
    if (w <= 600) return 1;
    if (w <= 900) return 2;
    return 3;
  }

  function renderLetterCard(n, idx) {
    return '<article class="letter-card letter-tint-' + (idx % 3) + '">' +
      (n.pinned ? '<div class="letter-pin">📌 邮局置顶来信</div>' : '') +
      '<div class="letter-txt">' + esc(n.content) + '</div>' +
      '<div class="letter-foot">' +
        '<span>@' + esc(n.nick) + verifiedBadge(n.member_verified, '✓ 虎牙认证') + '</span>' +
        '<button type="button" class="paw-like" data-hm-wlike="' + esc(n.id) + '"' + (visitLikedNotes.has(String(n.id)) ? ' disabled' : '') + '>🐾 ' + Number(n.likes || 0).toLocaleString('zh-CN') + '</button>' +
      '</div>' +
    '</article>';
  }

  function renderWallLettersSection(d) {
    const wallSort = ui.wallSort === 'latest' ? 'latest' : 'hot';
    const notes = (Array.isArray(d.notes) ? d.notes : []).filter(n => !isInternalNote(n)).slice();
    if (wallSort === 'latest') {
      notes.sort((a, b) => ((Number(b.pinned) || 0) - (Number(a.pinned) || 0)) || (itemTime(b) - itemTime(a)) || (itemIdNum(b) - itemIdNum(a)));
    } else {
      notes.sort((a, b) => ((Number(b.pinned) || 0) - (Number(a.pinned) || 0)) || ((Number(b.likes) || 0) - (Number(a.likes) || 0)) || (itemTime(b) - itemTime(a)) || (itemIdNum(b) - itemIdNum(a)));
    }
    const colCount = wallColCount();
    const cols = Array.from({ length: colCount }, () => []);
    notes.forEach((n, idx) => cols[idx % colCount].push(renderLetterCard(n, idx)));
    return '<div class="hm-clips-toolbar hm-wall-toolbar">' +
        '<span class="pg-meta">共 ' + notes.length + ' 封米崽来信 · ' + (wallSort === 'hot' ? '按点赞数由高到低排列' : '按寄出时间由新到旧排列') + '</span>' +
        '<div class="hm-sort-group" role="group" aria-label="来信排序">' +
          '<button type="button" class="hm-sort-btn' + (wallSort === 'hot' ? ' is-on' : '') + '" data-hm-wsort="hot" aria-pressed="' + (wallSort === 'hot') + '">最热点赞 🔥</button>' +
          '<button type="button" class="hm-sort-btn' + (wallSort === 'latest' ? ' is-on' : '') + '" data-hm-wsort="latest" aria-pressed="' + (wallSort === 'latest') + '">最新来信</button>' +
        '</div>' +
      '</div>' +
      (notes.length ? '<div class="post-letters" data-cols="' + colCount + '">' + cols.map(items => '<div class="post-letters-col">' + items.join('') + '</div>').join('') + '</div>' : '<div class="plush-empty"><img src="/stars/huashengmi/assets/pet-puppy.webp" alt=""><h3>米崽来信邮局等你寄出第一封信</h3></div>');
  }

  function renderWallPage(d) {
    const notes = (Array.isArray(d.notes) ? d.notes : []).filter(n => !isInternalNote(n));
    return '<div class="pg-wrap">' +
      '<div class="pg-head pg-head-light">' +
        '<div><span class="pg-kicker">MIZAI POST OFFICE · 米崽来信邮局</span><h2 class="pg-title">给花生米寄一封真实应援信（' + notes.length + ' 封）</h2></div>' +
        '<span class="pg-meta">真实留言同步飘过全景背景 · 管理员可置顶</span>' +
      '</div>' +

      '<form class="post-envelope" id="hmWallForm" method="post">' +
        '<div style="font-size:14px;font-weight:850">💌 航空毛绒信封 · 写下你想对宇宙可观测最强 3500 说的话</div>' +
        '<div class="post-form-grid">' +
          '<input class="post-inp" aria-label="米崽昵称" name="nick" required maxlength="24" placeholder="寄信米崽的昵称（必填）">' +
          '<textarea class="post-ta" aria-label="应援信内容" name="content" required minlength="2" maxlength="240" placeholder="给花生米夸夸、安利宵夜、或者递张纸巾擦口水吧…（寄出即刻贴上米崽来信墙）"></textarea>' +
          '<div style="display:flex;justify-content:flex-end"><button type="submit" class="pg-btn is-solid">💌 盖上米崽邮戳寄出！</button></div>' +
        '</div>' +
      '</form>' +

      '<div id="hmWallLettersHost" class="hm-wall-letters-host">' + renderWallLettersSection(d) + '</div>' +
    '</div>';
  }

  function renderSubmitPage() {
    const kind = ui.submitKind || 'clip';
    const tabs = [
      ['clip', '🎬 投稿名场面切片', 'B站 / 抖音 / 虎牙链接'],
      ['gallery', '📸 上传美图 / 二创', '进入星光拍立得馆并自动联动小卡池'],
      ['sticker', '😆 投递表情包', '收入毛绒表情包贴纸袋'],
      ['meme', '📖 补充直播间新梗', '写入 3500 黑话词典']
    ];
    let fields = '';
    if (kind === 'clip') {
      fields =
        '<div class="sub-field"><label>切片标题 *</label><input class="post-inp" name="title" required maxlength="80" placeholder="例如：花生米跳 Magnetic 高甜名场面"></div>' +
        '<div class="sub-field"><label>视频外链 *（B站 / 抖音 / 虎牙）</label><input class="post-inp" name="url" type="url" required placeholder="https://www.bilibili.com/video/BV..."></div>' +
        '<div class="sub-field"><label>自定义封面图（选填，静图源 ≤ 8MB 自动压缩至 ≤ 2MB，GIF ≤ 3MB）</label><input class="post-inp" name="file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-hm-file-preview><img class="sub-preview" id="hmSubPreview" hidden alt="封面预览"></div>' +
        '<div class="sub-field"><label>你的署名</label><input class="post-inp" name="author_nick" maxlength="24" placeholder="某只米崽"></div>';
    } else if (kind === 'meme') {
      fields =
        '<div class="sub-field"><label>梗名 / 黑话 *</label><input class="post-inp" name="term" required maxlength="40" placeholder="输入直播间名梗"></div>' +
        '<div class="sub-field"><label>分类</label><input class="post-inp" name="category" maxlength="20" value="弹幕黑话"></div>' +
        '<div class="sub-field"><label>详细解释与出处 *</label><textarea class="post-ta" name="meaning" required maxlength="260" placeholder="讲讲这个梗是怎么来的…"></textarea></div>' +
        '<div class="sub-field"><label>弹幕例句（选填）</label><input class="post-inp" name="example" maxlength="160"></div>' +
        '<div class="sub-field"><label>你的署名</label><input class="post-inp" name="author_nick" maxlength="24" placeholder="某只米崽"></div>';
    } else {
      fields =
        '<div class="sub-field"><label>作品类别</label><select class="post-inp" name="kind">' +
          '<option value="wallpaper"' + (kind === 'gallery' ? ' selected' : '') + '>写真 / 高清壁纸</option>' +
          '<option value="sticker"' + (kind === 'sticker' ? ' selected' : '') + '>水友表情包</option>' +
          '<option value="fanart">粉丝二创</option>' +
        '</select></div>' +
        '<div class="sub-field" id="aspectField"' + (kind === 'sticker' ? ' hidden' : '') + '><label>画面方向</label><select class="post-inp" name="aspect"><option value="auto">根据图片自动识别</option><option value="desktop">横屏壁纸</option><option value="mobile">竖屏写真</option><option value="square">方形</option></select></div>' +
        '<div class="sub-field"><label>作品标题 *</label><input class="post-inp" name="title" required maxlength="60" placeholder="给作品起个可爱的名字"></div>' +
        '<div class="sub-field"><label>选择图片 *（静图源 ≤ 8MB 自动压缩至 ≤ 2MB 发送，动图 GIF ≤ 3MB）</label><input class="post-inp" name="file" type="file" required accept="image/png,image/jpeg,image/webp,image/gif" data-hm-file-preview><img class="sub-preview" id="hmSubPreview" hidden alt="图片预览"></div>' +
        '<div class="sub-field"><label>你的署名</label><input class="post-inp" name="author_nick" maxlength="24" placeholder="米崽分享"></div>';
    }

    return '<div class="pg-wrap">' +
      '<div class="pg-head pg-head-light">' +
        '<div><span class="pg-kicker">FEEDING STATION · 练舞室投喂站</span><h2 class="pg-title">免注册投稿给花生米</h2></div>' +
        '<span class="pg-meta">发布即刻上架 · 共同维护友善氛围</span>' +
      '</div>' +
      '<div class="sub-tab-grid">' +
        tabs.map(t => '<button type="button" class="sub-tab-card' + (kind === t[0] ? ' is-on' : '') + '" data-sm-skind="' + t[0] + '">' + t[1] + '<span>' + t[2] + '</span></button>').join('') +
      '</div>' +
      '<form class="sub-panel" id="hmSubmitForm" method="post" data-hm-kind="' + esc(kind) + '">' +
        '<div class="pg-meta">投递至 <b>花生米的练舞室</b> 独立站，提交后会公开展示。请确保有权分享；静态图源文件不超过 8 MB（发送前自动压缩至 ≤ 2 MB），动图 GIF 不超过 3 MB。</div>' +
        fields +
        '<div><button type="submit" class="pg-btn is-solid" id="hmSubmitBtn">✨ 立即发布上架</button></div>' +
      '</form>' +
    '</div>';
  }

  function renderArcadePage(d) {
    const pubClips = (Array.isArray(d?.clips) ? d.clips : []).filter(c => !isSpecialClip(c));
    const danceCnt = clipsEngine ? clipsEngine.getDancePool(clipsEngine.enrichAll(pubClips, cfg), cfg).length : 0;
    return '<div class="pg-wrap">' +
      '<div class="pg-head pg-head-light">' +
        '<div><span class="pg-kicker">PEANUT ARCADE · 练舞室游乐厅</span><h2 class="pg-title">🎮 练舞室游乐厅 · 全部小游戏、榜单与工坊</h2></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button type="button" class="club-pill is-blue" data-open-dance-pet>💃 桌宠跳舞台</button>' +
          '<button type="button" class="club-pill is-yellow" data-open-dex>🐾 桌宠衣橱 <em id="dexBarCount">Lv.--</em></button>' +
        '</div>' +
      '</div>' +

      '<section class="arcade-hub" style="margin-top:0" aria-label="小游戏与互动榜单">' +
        '<div class="arcade-hub-head">' +
          '<div><span class="wow-kicker">GAMES &amp; RANKINGS</span><h3>🎮 小游戏 &amp; 互动榜单</h3></div>' +
          '<span class="arcade-stats">已收录 ' + danceCnt + ' 支翻跳舞台 · 随时开玩</span>' +
        '</div>' +
        '<div class="arcade-grid">' +
          '<button type="button" class="arcade-card is-pvz" data-open-pvz>' +
            '<span class="ac-ico">🌻</span>' +
            '<span class="ac-body"><strong>花生米大战僵尸 · 练舞院守卫记</strong><span>经典庭院塔防 · 3 关演进 · 8 种花生米守卫，支持点选与拖动种植！</span></span>' +
            '<span class="ac-go">立即开玩 →</span>' +
          '</button>' +
          '<button type="button" class="arcade-card is-tier" data-open-tier>' +
            '<span class="ac-ico">🏆</span>' +
            '<span class="ac-body"><strong>米的 Yes or Yes</strong><span>翻跳舞台夯拉榜，左右分栏边看边排，一键导出高清战报图！</span></span>' +
            '<span class="ac-go">去排榜 →</span>' +
          '</button>' +
          '<button type="button" class="arcade-card is-danmu" data-open-danmu>' +
            '<span class="ac-ico">🔥</span>' +
            '<span class="ac-body"><strong>虎牙弹幕榜单</strong><span>31456621 话痨榜 TOP 5 与弹幕热词榜，支持今日 / 昨日 / 近 7 天 / 近 30 天！</span></span>' +
            '<span class="ac-go">看榜单 →</span>' +
          '</button>' +
          '<button type="button" class="arcade-card is-rand" data-random-dance>' +
            '<span class="ac-ico">🎲</span>' +
            '<span class="ac-body"><strong>随机看一支舞</strong><span>不知道看哪支？一键随机抽取花生米翻跳舞台去 B 站考古！</span></span>' +
            '<span class="ac-go">抽一支 →</span>' +
          '</button>' +
        '</div>' +
      '</section>' +

      '<section class="arcade-hub" style="margin-top:0" aria-label="互动工坊与收藏">' +
        '<div class="arcade-hub-head">' +
          '<div><span class="wow-kicker">WORKSHOP &amp; COLLECTION</span><h3>✨ 拍立得工坊、3D 镭射小卡 &amp; 语音盒</h3></div>' +
        '</div>' +
        '<div class="wow-grid">' +
          '<button type="button" class="wow-card is-diy" data-open-diy>' +
            '<span class="wow-card-badge">📸 本地导入 · 自由贴贴</span>' +
            '<span class="wow-card-body">' +
              '<img src="/stars/huashengmi/assets/pet-puppy.webp" width="82" height="82" alt="">' +
              '<span><strong>超级咕卡 &amp; 拍立得工坊</strong><span class="wow-desc">支持导入本地照片、本地背景与自定义贴纸！10+ 可爱背景、K-Pop 透明咕卡套、30+ 贴纸自由拖拽缩放旋转，一键存高清图！</span></span>' +
            '</span>' +
            '<span class="wow-cta">✨ 开始制作我的纪念卡 →</span>' +
          '</button>' +
          '<button type="button" class="wow-card is-holo" data-open-cards>' +
            '<span class="wow-card-badge">✨ 3D 全息镭射 · 保底抽卡</span>' +
            '<span class="wow-card-body">' +
              '<img src="/stars/huashengmi/assets/pet-3500.webp" width="82" height="82" alt="">' +
              '<span><strong>K-Pop 镭射小卡祈愿机</strong><span class="wow-desc">真实 3D 彩虹镭射反光 + 透明爆率 &amp; 10连/30抽金光大保底！支持星辉定轨兑换，并自动联动拍立得墙美图入池！</span></span>' +
            '</span>' +
            '<span class="wow-cta">🌟 立即祈愿抽卡 &amp; 看卡册 (<em id="cardDockCount">--/--</em>) →</span>' +
          '</button>' +
          '<button type="button" class="wow-card is-voice" data-open-voice>' +
            '<span class="wow-card-badge">🔊 鬼畜叠音 · 拼句连播</span>' +
            '<span class="wow-card-body">' +
              '<img src="/stars/huashengmi/assets/pet-cool.webp" width="82" height="82" alt="">' +
              '<span><strong>花生米原声语音盒</strong><span class="wow-desc">点一下听米崽应援，也可以导入自己的语音，叠音播放或拼成一段专属应援。</span></span>' +
            '</span>' +
            '<span class="wow-cta">🎙️ 打开原声语音板 →</span>' +
          '</button>' +
        '</div>' +
      '</section>' +
    '</div>';
  }

  const pages = {
    home: renderHomeLower,
    arcade: renderArcadePage,
    archive: renderArchivePage,
    clips: renderClipsPage,
    gallery: renderGalleryPage,
    wall: renderWallPage,
    submit: renderSubmitPage
  };

  // ---------- 灯箱 ----------
  let photos = [], photoIndex = 0;
  function changePhoto(step) {
    if (!photos.length) return;
    photoIndex = (photoIndex + step + photos.length) % photos.length;
    const item = photos[photoIndex];
    const title = item.title || '相片预览';
    document.getElementById('photoTitle').textContent = title;
    document.getElementById('count').textContent = (photoIndex + 1) + ' / ' + photos.length;
    photo.alt = title;
    const lbSrc = item.preview_url || item.image_url;
    const lbFb = [...new Set([item.image_url, '/stars/huashengmi/assets/pet-peanut.webp'].filter(u => u && u !== lbSrc))];
    delete photo.dataset.triedFb;
    photo.dataset.fallbacks = lbFb.join('|');
    photo.src = lbSrc;
    const saveLink = document.getElementById('save');
    if (saveLink) {
      saveLink.href = item.image_url;
      saveLink.dataset.hmLbDl = String(item.id);
    }
  }

  document.getElementById('save')?.addEventListener('click', e => {
    const id = e.currentTarget?.dataset?.hmLbDl;
    if (id) {
      fetch('/api/cosmos/gallery/' + encodeURIComponent(id) + '/download', { method: 'POST' }).catch(() => {});
    }
  });

  function openLightbox(item) {
    const all = [...(data.wallpapers || []), ...(data.fanart || []), ...(data.stickers || [])];
    const byId = new Map(all.map(entry => [String(entry.id), entry]));
    photos = [...view.querySelectorAll('[data-sm-lb]')]
      .map(image => byId.get(image.dataset.smLb))
      .filter(entry => entry && /^(https?:\/\/|\/(?!\/))/i.test(entry.image_url));
    photoIndex = photos.indexOf(item);
    if (photoIndex < 0) return;
    document.getElementById('prev').disabled = photos.length < 2;
    document.getElementById('next').disabled = photos.length < 2;
    changePhoto(0);
    lightbox.showModal();
  }

  document.getElementById('prev').onclick = () => changePhoto(-1);
  document.getElementById('next').onclick = () => changePhoto(1);
  photo.draggable = false;
  bindSwipe(lightbox, changePhoto);
  for (const dialog of [lightbox, playlist]) {
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
  }

  // ---------- 实时动态与路由 ----------
  function duration(seconds) {
    if (!(Number(seconds) > 0)) return '未开播';
    const minutes = Math.max(1, Math.floor(seconds / 60));
    if (minutes < 60) return minutes + ' 分钟';
    return Math.floor(minutes / 60) + ' 小时 ' + (minutes % 60) + ' 分';
  }

  function renderLive(star) {
    const status = document.getElementById('status');
    const online = star.live?.live_status === 'ON';
    status.textContent = star.live ? (online ? '直播中' : '休息中') : '状态待更新';
    status.classList.toggle('online', online);
    const avatar = document.getElementById('avatar');
    if (avatar.dataset.src !== star.avatar_proxy) {
      avatar.dataset.src = star.avatar_proxy;
      avatar.src = star.avatar_proxy;
    }
    document.getElementById('bio').textContent = star.bio || star.tagline || '';
    document.getElementById('duration').textContent = star.live ? duration(star.live.live_seconds) : '—';
    document.getElementById('chats').textContent = star.live ? Number(star.live.chats || 0).toLocaleString('zh-CN') : '—';

    const heroPill = document.getElementById('heroLivePill');
    const heroText = document.getElementById('heroLiveText');
    if (heroPill) heroPill.classList.toggle('is-on', online);
    if (heroText) {
      heroText.textContent = !star.live ? '直播状态待更新' : online
        ? '虎牙 31456621 正在直播' + (star.live.live_seconds > 0 ? ' · 已播 ' + duration(star.live.live_seconds) : '')
        : `休息充电中 · 今日弹幕 ${Number(star.live.chats || 0).toLocaleString('zh-CN')} 条`;
    }

    const coverLiveDot = document.getElementById('hmCoverLiveDot');
    const coverLiveText = document.getElementById('hmCoverLiveText');
    const coverLiveLink = document.getElementById('hmCoverLiveLink');
    const roomId = cfg.huyaRoomId || '31456621';
    if (coverLiveDot) coverLiveDot.hidden = !online;
    if (coverLiveLink) coverLiveLink.classList.toggle('is-live', online);
    if (coverLiveText) coverLiveText.textContent = online ? ('直播中 · 虎牙 ' + roomId) : ('虎牙 ' + roomId);

    const tagsHost = document.getElementById('profileTags');
    if (tagsHost && !tagsHost.childElementCount) {
      (cfg.defaultProfile?.tags || FALLBACK_CONFIG.defaultProfile.tags).forEach(t => {
        const span = document.createElement('span');
        span.textContent = t;
        tagsHost.append(span);
      });
    }
    play?.setLiveStatus?.(online);
  }

  function renderMessage() {
    message.hidden = Boolean(data) && !failed;
    message.querySelector('span').textContent = failed
      ? (data ? '更新失败，正在显示上次加载的数据' : '主播动态暂时无法加载')
      : '正在读取主播动态…';
    if (!data) document.getElementById('heroLiveText').textContent = failed ? '直播状态待更新' : '正在连接练舞室…';
    retry.hidden = !failed;
  }

  function render() {
    home.hidden = route !== 'home';
    document.body.classList.toggle('is-inner', route !== 'home');
    live.hidden = !data || home.hidden;
    renderMessage();
    if (!data) return;
    renderLive(data.star);
    const html = pages[route](data, ui);
    if (route === 'home' && lastHomeHtml === html) return;
    lastHomeHtml = route === 'home' ? html : null;
    view.innerHTML = html;
    view.querySelectorAll('.sub-field label').forEach(label => {
      const field = label.nextElementSibling;
      if (field?.name) {
        field.id = 'hmField-' + field.name;
        label.htmlFor = field.id;
      }
    });
    view.querySelectorAll('#hmArchSubForm [name]').forEach(field => field.setAttribute('aria-label', field.placeholder));
    view.querySelectorAll('[data-sm-lb]').forEach(image => {
      image.tabIndex = 0;
      image.setAttribute('role', 'button');
    });
    play?.updateDexBar?.();
    studio?.syncArcadeCounters?.();
  }

  const submitDrafts = {};
  const submitDraftFiles = {};

  function saveCurrentSubmitDraft() {
    const form = document.getElementById('hmSubmitForm');
    if (!form) return;
    const kind = form.dataset.hmKind || ui.submitKind || 'clip';
    const fields = {};
    form.querySelectorAll('input:not([type="file"]), textarea, select').forEach(el => {
      if (el.name) fields[el.name] = el.value;
    });
    submitDrafts[kind] = fields;
  }

  function restoreSubmitDraft(kind) {
    const form = document.getElementById('hmSubmitForm');
    if (!form) return;
    const saved = submitDrafts[kind];
    if (saved) {
      form.querySelectorAll('input:not([type="file"]), textarea, select').forEach(el => {
        if (el.name && Object.hasOwn(saved, el.name)) el.value = saved[el.name];
      });
      if (form.querySelector('#aspectField')) updateAspect(form);
    }
    const savedFile = submitDraftFiles[kind];
    const img = form.querySelector('#hmSubPreview');
    const fileInput = form.querySelector('input[type="file"]');
    if (savedFile && img) {
      img.src = savedFile.previewUrl;
      img.hidden = false;
      if (fileInput) fileInput.required = false;
    }
  }

  // 捕获阶段拦截投稿类型标签：重复点击当前标签不触发共享模块重绘，切换类型时保留草稿
  view.addEventListener('click', event => {
    const tab = event.target.closest('[data-sm-skind]');
    if (!tab) return;
    const nextKind = tab.dataset.smSkind;
    if (!nextKind) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (nextKind === ui.submitKind) return;
    saveCurrentSubmitDraft();
    ui.submitKind = nextKind;
    history.replaceState(null, '', '#/submit?kind=' + nextKind);
    render();
    restoreSubmitDraft(nextKind);
  }, true);

  view.addEventListener('click', event => {
    if (event.target.closest('#hmToggleArchSub')) {
      const f = document.getElementById('hmArchSubForm');
      if (f) f.hidden = !f.hidden;
      return;
    }
    if (event.target.closest('#hmCancelArchSub')) {
      const f = document.getElementById('hmArchSubForm');
      if (f) f.hidden = true;
      return;
    }
    const flip = event.target.closest('#idFlipScene');
    if (flip) {
      const flipped = flip.classList.toggle('is-flipped');
      flip.querySelector('.id-flip-trigger').setAttribute('aria-pressed', String(flipped));
      flip.querySelector('.id-front').setAttribute('aria-hidden', String(flipped));
      flip.querySelector('.id-back').setAttribute('aria-hidden', String(!flipped));
      return;
    }
    const tvBtn = event.target.closest('[data-tv-ch]');
    if (tvBtn) { ui.tvChannel = Number(tvBtn.dataset.tvCh) || 0; render(); return; }
    const mcat = event.target.closest('[data-hm-mcat]');
    if (mcat) {
      ui.memeCat = mcat.dataset.hmMcat;
      view.querySelectorAll('[data-hm-mcat]').forEach(btn => btn.classList.toggle('is-on', btn === mcat));
      document.getElementById('lexGridHost').innerHTML = renderLexGridHtml(data);
      return;
    }
    const ccatBtn = event.target.closest('[data-hm-ccat]');
    if (ccatBtn) { ui.clipCat = ccatBtn.dataset.hmCcat || 'all'; ui.clipLimit = 12; render(); return; }
    const sortBtn = event.target.closest('[data-hm-csort]');
    if (sortBtn) { ui.clipSort = sortBtn.dataset.hmCsort === 'hot' ? 'hot' : 'latest'; ui.clipLimit = 12; render(); return; }
    const galSortBtn = event.target.closest('[data-hm-gsort]');
    if (galSortBtn) { ui.galSort = galSortBtn.dataset.hmGsort === 'latest' ? 'latest' : 'hot'; render(); return; }
    const stickerSortBtn = event.target.closest('[data-hm-ssort]');
    if (stickerSortBtn) { ui.stickerSort = stickerSortBtn.dataset.hmSsort === 'latest' ? 'latest' : 'hot'; render(); return; }
    const wallSortBtn = event.target.closest('[data-hm-wsort]');
    if (wallSortBtn) {
      ui.wallSort = wallSortBtn.dataset.hmWsort === 'latest' ? 'latest' : 'hot';
      const host = document.getElementById('hmWallLettersHost');
      if (host && data) host.innerHTML = renderWallLettersSection(data);
      else render();
      return;
    }
    if (event.target.closest('[data-hm-cmore]')) { ui.clipLimit += 12; render(); return; }
    if (event.target.closest('[data-hm-cless]')) { ui.clipLimit = 12; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (event.target.closest('[data-sm-cplat]')) { ui.clipLimit = 12; }
    const tab = event.target.closest('[data-sm-skind]');
    if (tab) history.replaceState(null, '', '#/submit?kind=' + tab.dataset.smSkind);
    const button = event.target.closest('[data-hm-glike], [data-hm-wlike]');
    if (button && data) like(button);
  });

  async function like(button) {
    const gallery = button.hasAttribute('data-hm-glike');
    const id = gallery ? button.dataset.hmGlike : button.dataset.hmWlike;
    const liked = gallery ? visitLikedPhotos : visitLikedNotes;
    const source = gallery ? 'gallery' : 'wall';
    const key = source + '/' + id;
    if (pendingLikes.has(key)) return;
    if (liked.has(id)) { toast('你已经为这条点过赞啦～'); return; }
    pendingLikes.add(key);
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    try {
      const result = await requestJson('/api/cosmos/' + key + '/like', {});
      const count = gallery ? result.value : result.likes;
      if (!Number.isSafeInteger(count) || count < 1) throw new Error('未能确认点赞，请刷新后重试');
      liked.add(id);
      if (gallery) likedMap.photos[String(id)] = Date.now();
      else likedMap.notes[String(id)] = Date.now();
      saveVisitLikes();
      const list = gallery ? data.wallpapers.concat(data.fanart, data.stickers) : data.notes;
      const item = list.find(row => String(row.id) === id);
      if (item) item.likes = count;
      if (gallery) {
        syncDerivedModules(data);
        if (route === 'gallery') render();
        play?.addXp?.(3);
      } else {
        const host = route === 'wall' ? document.getElementById('hmWallLettersHost') : null;
        if (host) {
          host.innerHTML = renderWallLettersSection(data);
        } else {
          const current = view.querySelector('[data-hm-wlike="' + id + '"]');
          if (current) {
            current.textContent = '🐾 ' + count.toLocaleString('zh-CN');
            current.disabled = true;
          }
        }
      }
      toast('点赞成功，当前 ' + count + ' 赞');
    } catch (error) {
      button.disabled = false;
      toast(error.message);
    } finally {
      pendingLikes.delete(key);
      button.removeAttribute('aria-busy');
    }
  }

  const MAX_STATIC_SOURCE_BYTES = 8 * 1024 * 1024;
  const MAX_STATIC_SEND_BYTES = 2 * 1024 * 1024;
  const MAX_GIF_SEND_BYTES = 3 * 1024 * 1024;

  function dataUrlByteSize(dataUrl) {
    const str = String(dataUrl || '');
    const comma = str.indexOf(',');
    if (comma < 0) return 0;
    const b64 = str.slice(comma + 1).replace(/\s+/g, '');
    const pad = b64.endsWith('==') ? 2 : (b64.endsWith('=') ? 1 : 0);
    return Math.max(0, Math.floor((b64.length * 3) / 4) - pad);
  }

  function checkFile(file) {
    if (!/^image\/(jpeg|png|gif|webp)$/i.test(file.type)) throw new Error('请使用 JPG、PNG、GIF 或 WebP 图片');
    if (/^image\/gif$/i.test(file.type)) {
      if (file.size > MAX_GIF_SEND_BYTES) throw new Error('动图 GIF 发送上限为 3 MB，请压缩或裁剪后再上传');
      return;
    }
    if (file.size > MAX_STATIC_SOURCE_BYTES) throw new Error('静态图源文件超过 8 MB 上限，请先缩小后重试');
  }

  async function prepareUploadImage(file, maxDim = 1600) {
    checkFile(file);
    const rawDataUrl = await media.imageData(file);
    const image = new Image();
    image.src = rawDataUrl;
    await image.decode().catch(() => { throw new Error('图片无法读取，请换一张'); });
    const natW = image.naturalWidth || 1;
    const natH = image.naturalHeight || 1;
    const rawBytes = dataUrlByteSize(rawDataUrl);

    if (/^image\/gif$/i.test(file.type)) {
      if (rawBytes > MAX_GIF_SEND_BYTES) throw new Error('动图 GIF 发送上限为 3 MB，请压缩或裁剪后再上传');
      return { dataUrl: rawDataUrl, width: natW, height: natH };
    }
    if (rawBytes <= 800 * 1024 && Math.max(natW, natH) <= maxDim) {
      return { dataUrl: rawDataUrl, width: natW, height: natH };
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      if (rawBytes <= MAX_STATIC_SEND_BYTES) return { dataUrl: rawDataUrl, width: natW, height: natH };
      throw new Error('当前浏览器无法压缩图片，且原图超过 2 MB 发送上限，请先手动压缩');
    }

    const preferMimes = /^image\/png$/i.test(file.type)
      ? ['image/webp', 'image/jpeg']
      : ['image/jpeg', 'image/webp'];
    const baseScale = Math.min(1, maxDim / Math.max(natW, natH));
    const scaleSteps = [1, 0.85, 0.72, 0.58, 0.45];
    const qualities = [0.85, 0.75, 0.65, 0.52];

    let bestUrl = rawBytes <= MAX_STATIC_SEND_BYTES ? rawDataUrl : '';
    let bestBytes = rawBytes <= MAX_STATIC_SEND_BYTES ? rawBytes : Infinity;
    let bestW = natW;
    let bestH = natH;

    for (const step of scaleSteps) {
      const cw = Math.max(1, Math.round(natW * baseScale * step));
      const ch = Math.max(1, Math.round(natH * baseScale * step));
      canvas.width = cw;
      canvas.height = ch;
      ctx.clearRect(0, 0, cw, ch);
      ctx.drawImage(image, 0, 0, cw, ch);
      for (const q of qualities) {
        for (const mime of preferMimes) {
          const candidate = canvas.toDataURL(mime, q);
          if (!candidate || !candidate.startsWith('data:image/')) continue;
          const bytes = dataUrlByteSize(candidate);
          if (bytes <= MAX_STATIC_SEND_BYTES) {
            if (bytes < bestBytes) {
              bestUrl = candidate;
              bestBytes = bytes;
              bestW = cw;
              bestH = ch;
            }
            return { dataUrl: bestUrl, width: bestW, height: bestH };
          }
        }
      }
    }
    if (bestUrl) return { dataUrl: bestUrl, width: bestW, height: bestH };
    throw new Error('静态图压缩后仍超过 2 MB 发送上限，请裁切或降低分辨率后再试');
  }

  async function submitForm(event) {
    const form = event.target;
    const quick = form.id === 'quickNoteForm';
    const archive = form.id === 'hmArchSubForm';
    const wall = form.id === 'hmWallForm';
    if (!quick && !archive && !wall && form.id !== 'hmSubmitForm') return;
    event.preventDefault();
    if (form.dataset.pending) return;
    const fd = new FormData(form);
    const get = key => String(fd.get(key) || '').trim();
    const button = form.querySelector('button[type="submit"]');
    const origBtnText = button ? button.textContent : '';
    form.dataset.pending = 'true';
    if (button) button.disabled = true;
    try {
      const payload = { star_slug: slug };
      let type = 'wall';
      if (quick || wall || archive) {
        payload.nick = get('nick');
        if (!payload.nick) throw new Error('请填写米崽昵称');
        if (archive) {
          const parts = ['title', 'desc', 'quote'].map(key => get(key).replaceAll('｜', '|'));
          if (!parts[0] || !parts[1]) throw new Error('请填写标题和故事');
          payload.content = '[档案手账投稿] ' + parts.filter(Boolean).join('｜');
        } else {
          payload.content = get('content');
          if (payload.content.length < 2) throw new Error('应援留言至少写 2 个字哦');
        }
        if (button) button.textContent = '发送中…';
      } else {
        const submitKind = form.dataset.hmKind || ui.submitKind || 'clip';
        type = submitKind === 'sticker' ? 'gallery' : submitKind;
        for (const [name, value] of fd) {
          if (typeof value === 'string') payload[name] = value.trim();
        }
        if (type === 'clip' && !/^https?:\/\//i.test(safeUrl(payload.url))) throw new Error('请填写有效的视频链接');
        const file = form.querySelector('input[type="file"]')?.files?.[0] || submitDraftFiles[submitKind]?.file;
        if (type === 'gallery' && !file) throw new Error('请先选择要上传的图片');
        if (file) {
          if (button) button.textContent = '压缩优化图片中…';
          const maxDim = type === 'clip' ? 960 : (payload.kind === 'sticker' ? 800 : 1600);
          const prepped = await prepareUploadImage(file, maxDim);
          if (type === 'clip') payload.cover_data = prepped.dataUrl;
          else {
            payload.image_data = prepped.dataUrl;
            if (payload.kind === 'sticker') payload.aspect = 'square';
            else if (payload.aspect === 'auto') payload.aspect = prepped.height > prepped.width ? 'mobile' : 'desktop';
          }
        }
        if (button) button.textContent = '正在上传发布…';
      }
      const result = await requestJson('/api/cosmos/submit/' + type, payload, 30000);
      form.reset();
      if (form.id === 'hmSubmitForm') {
        const submitKind = form.dataset.hmKind || ui.submitKind || 'clip';
        delete submitDrafts[submitKind];
        delete submitDraftFiles[submitKind];
        const fileInput = form.querySelector('input[type="file"]');
        if (fileInput && submitKind !== 'clip') fileInput.required = true;
      }
      const preview = form.querySelector('#hmSubPreview');
      if (preview) { preview.hidden = true; preview.removeAttribute('src'); }
      if (archive) form.hidden = true;
      if (form.querySelector('#aspectField')) updateAspect(form);
      toast(archive ? '手账已提交，经管理员审核精选后收录到档案。' : result.message || '已发布！');
      if (quick || wall) play?.addXp?.(8);
      await load({ afterWrite: true });
      if (quick || wall) {
        const note = data?.notes.find(n => String(n.id) === String(result.id));
        if (note && !isInternalNote(note)) spawnRealNoteBubble(note, true);
      }
    } catch (error) {
      toast(error.message);
    } finally {
      delete form.dataset.pending;
      if (button) {
        button.disabled = false;
        if (origBtnText) button.textContent = origBtnText;
      }
    }
  }
  view.addEventListener('submit', submitForm);

  let lastWallCols = wallColCount();
  window.addEventListener('resize', () => {
    const nextCols = wallColCount();
    if (nextCols === lastWallCols) return;
    lastWallCols = nextCols;
    if (route === 'wall' && data) {
      const host = document.getElementById('hmWallLettersHost');
      if (host) host.innerHTML = renderWallLettersSection(data);
    }
  });

  view.addEventListener('input', event => {
    if (event.target && event.target.id === 'hmMemeSearch' && data) {
      ui.memeQ = event.target.value;
      const host = document.getElementById('lexGridHost');
      if (host) host.innerHTML = renderLexGridHtml(data);
    }
    if (event.target?.closest?.('#hmSubmitForm')) saveCurrentSubmitDraft();
  });

  function updateAspect(form) {
    form.querySelector('#aspectField').hidden = form.elements.kind.value === 'sticker';
  }

  view.addEventListener('change', async event => {
    const input = event.target;
    if (input.matches('select[name="kind"]')) updateAspect(input.form);
    if (input.closest?.('#hmSubmitForm') && input.type !== 'file') saveCurrentSubmitDraft();
    if (!input.matches('[data-hm-file-preview]')) return;
    const submitKind = input.form?.dataset?.hmKind || ui.submitKind || 'clip';
    const file = input.files?.[0];
    const img = document.getElementById('hmSubPreview');
    if (!img) return;
    img.hidden = true;
    img.removeAttribute('src');
    delete submitDraftFiles[submitKind];
    if (!file) return;
    try {
      checkFile(file);
      const url = await media.imageData(file);
      if (input.files?.[0] !== file) return;
      img.src = url;
      await img.decode();
      if (input.files?.[0] === file) {
        img.hidden = false;
        submitDraftFiles[submitKind] = { file, previewUrl: url };
      }
    } catch (error) {
      if (input.files?.[0] !== file) return;
      input.value = '';
      toast(error.name === 'EncodingError' ? '图片无法读取，请重新选择' : error.message);
    }
  });

  view.addEventListener('keydown', event => {
    if (event.target.matches('[data-sm-lb]') && ['Enter', ' '].includes(event.key)) {
      event.preventDefault(); event.target.click();
    }
  });

  function scrollToSection() {
    if (location.hash === '#/stickers') document.getElementById('smStickersSec')?.scrollIntoView();
    if (location.hash === '#/memes') document.getElementById('hmMemeSearch')?.scrollIntoView();
  }

  async function load({ afterWrite = false } = {}) {
    if (loading) {
      if (!afterWrite) return loading;
      // 已在途的 GET 可能早于本次写入，需要再读一次。
      await loading;
      return load({ afterWrite: true });
    }
    const initial = !data;
    failed = false;
    renderMessage();
    loading = requestJson('/api/cosmos/star/' + slug).then(fresh => {
      if (!fresh.star || fresh.star.slug !== slug) throw new Error('缺少主播档案');
      data = resolveData(fresh);
      syncDerivedModules(data);
    }).catch(() => {
      failed = true;
    }).finally(() => {
      loading = null;
      renderMessage();
      if (failed || !data) return;
      // 从首页切到表单时，迟到的响应不能清空用户输入；留言墙提交后只局部刷新来信区。
      if (afterWrite && route === 'wall') {
        const host = document.getElementById('hmWallLettersHost');
        if (host) host.innerHTML = renderWallLettersSection(data);
      } else {
        const editing = view.querySelector('form:not([hidden])');
        if (initial || !editing) render();
      }
      if (initial) {
        const first = data.notes.find(n => !isInternalNote(n));
        if (first) {
          initialDriftNote = first;
          if (route === 'home' && !coverVisible && ui.driftEnabled && !initialDriftShown) {
            initialDriftShown = true;
            setTimeout(() => {
              if (route === 'home' && !coverVisible && ui.driftEnabled) spawnRealNoteBubble(first);
            }, 900);
          }
        }
        scrollToSection();
      }
    });
    return loading;
  }

  function navigate() {
    cancelCoverEntrance();
    const prevRoute = route;
    const [path, query] = location.hash.replace(/^#\/?/, '').split('?');
    const name = path.toLowerCase();
    route = Object.hasOwn(pages, name) ? name : 'home';
    if (name === 'memes') route = 'archive';
    if (name === 'stickers') route = 'gallery';
    if (route === 'submit') {
      const kind = new URLSearchParams(query).get('kind');
      ui.submitKind = ['clip', 'gallery', 'sticker', 'meme'].includes(kind) ? kind : 'clip';
    }
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    document.querySelectorAll('.masthead nav a').forEach(link => {
      if (link.hash === '#/' + route) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    if (route !== 'home' && !coverDismissed) dismissCover(true);
    render();
    window.scrollTo(0, 0);
    coverVisible = route === 'home' && !coverDismissed;
    syncCoverQuietState();
    if (route === 'home' && !coverDismissed && isFirstNav) {
      playCoverEntrance(true);
    }
    isFirstNav = false;
    scrollToSection();
    play?.onRouteChange?.(route);
    if (route === 'home' || !data) load();
  }

  // ---------- 今日打卡、收录状态展示与随机看一支舞 ----------
  function getTodayKey() {
    if (profile?.getTodayKey) return profile.getTodayKey();
    return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function getYesterdayKey() {
    if (profile?.getYesterdayKey) return profile.getYesterdayKey();
    return new Date(Date.now() + 8 * 3600 * 1000 - 86400 * 1000).toISOString().slice(0, 10);
  }

  function readCheckin() {
    if (profile?.getCheckin) {
      const ck = profile.getCheckin();
      return { lastDate: ck.lastDay || '', streak: ck.streak || 0, total: ck.totalDays || 0, checkedInToday: Boolean(ck.checkedInToday) };
    }
    try {
      const saved = JSON.parse(localStorage.getItem('hm_checkin_v1') || 'null');
      if (saved && typeof saved === 'object') {
        const lastDate = String(saved.lastDate || '');
        return {
          lastDate,
          streak: Math.max(0, Number(saved.streak) || 0),
          total: Math.max(0, Number(saved.total) || 0),
          checkedInToday: lastDate === getTodayKey()
        };
      }
    } catch {}
    return { lastDate: '', streak: 0, total: 0, checkedInToday: false };
  }

  function writeCheckin(rec) {
    try {
      localStorage.setItem('hm_checkin_v1', JSON.stringify(rec));
      return true;
    } catch { return false; }
  }

  function updateCheckinAndStatsUI() {
    const btn = document.getElementById('hmCheckinBtn');
    const statsEl = document.getElementById('hmVisitorStats');
    const today = getTodayKey();
    const rec = readCheckin();
    const serverCheckin = data?.interactions?.checkin;
    const checkedToday = rec.lastDate === today || Boolean(serverCheckin?.mine);

    if (btn) {
      btn.classList.toggle('is-done', checkedToday);
      const serverCnt = serverCheckin ? ((Number(serverCheckin.love) || 0) + (Number(serverCheckin.devil) || 0)) : 0;
      if (checkedToday) {
        btn.textContent = serverCnt > 0
          ? `✅ 今日已打卡 · 连续 ${Math.max(1, rec.streak)} 天（今日 ${serverCnt} 位米崽）`
          : `✅ 今日已打卡 · 连续 ${Math.max(1, rec.streak)} 天`;
      } else {
        btn.textContent = serverCnt > 0
          ? `🐾 今日练舞室打卡（今日 ${serverCnt} 位米崽）`
          : '🐾 今日练舞室打卡';
      }
    }

    if (statsEl) {
      if (!data) {
        statsEl.textContent = failed ? '练舞室数据暂不可用' : '正在加载练舞室数据…';
      } else {
        const parts = [];
        const pubNotes = Array.isArray(data.notes) ? data.notes.filter(n => !isInternalNote(n)).length : 0;
        const pubClips = Array.isArray(data.clips) ? data.clips.filter(c => !isSpecialClip(c)).length : 0;
        if (pubClips > 0) parts.push(`近期收录 ${pubClips} 条切片`);
        if (pubNotes > 0) parts.push(`${pubNotes} 封近期米崽来信`);
        statsEl.textContent = parts.length ? parts.join(' · ') : '暂无公开切片与来信，欢迎去投喂站投稿～';
      }
    }
  }

  function setupCheckinAndStats() {
    const btn = document.getElementById('hmCheckinBtn');
    btn?.addEventListener('click', async () => {
      const today = getTodayKey();
      let nextStreak = 1;
      let bonusXp = 8;
      if (profile?.doCheckin) {
        const res = profile.doCheckin();
        if (res.already) {
          toast(`今天已经打过卡啦！当前连续 ${Math.max(1, res.state.streak)} 天，累计 ${Math.max(1, res.state.totalDays)} 天 🐾`);
          return;
        }
        if (!res.ok) {
          toast(res.error || '浏览器存储写入失败（空间不足或无痕模式禁用），本次打卡未保存');
          return;
        }
        nextStreak = res.streak;
        bonusXp = res.bonusXp || 8;
      } else {
        const rec = readCheckin();
        if (rec.lastDate === today) {
          toast(`今天已经打过卡啦！当前连续 ${Math.max(1, rec.streak)} 天，累计 ${Math.max(1, rec.total)} 天 🐾`);
          return;
        }
        nextStreak = rec.lastDate === getYesterdayKey() ? rec.streak + 1 : 1;
        if (!writeCheckin({ lastDate: today, streak: nextStreak, total: rec.total + 1 })) {
          toast('浏览器存储写入失败（空间不足或无痕模式禁用），本次打卡未保存');
          return;
        }
      }
      play?.addXp?.(bonusXp, `🐾 练舞室第 ${nextStreak} 天打卡成功！亲密度 +${bonusXp}`);
      play?.earnBadge?.('checkin');
      if (nextStreak >= 3) play?.earnBadge?.('koi3');

      // 若后端白名单已开启，自动同步全站打卡计数
      if (data?.interactions?.writable) {
        try {
          const res = await requestJson(`/api/cosmos/star/${slug}/checkin`, { date: today, side: 'love' }, 8000);
          if (res?.ok && data.interactions) {
            data.interactions.checkin = { date: res.date, mine: res.side, love: res.love, devil: res.devil };
          }
        } catch {}
      }
      updateCheckinAndStatsUI();
      toast(`🐾 打卡成功！连续来练舞室 ${nextStreak} 天，星辉 +3、桌宠亲密度 +${bonusXp}，并解锁今日免费锦鲤首抽！`);
    });

    updateCheckinAndStatsUI();
  }

  function renderRandomDanceCard() {
    const host = document.getElementById('rdCardHost');
    if (!host) return;
    const rawClips = (data && Array.isArray(data.clips)) ? data.clips.filter(c => !isSpecialClip(c)) : [];
    const enriched = clipsEngine ? clipsEngine.enrichAll(rawClips, cfg) : [];
    const picked = clipsEngine ? clipsEngine.pickRandomDance(enriched, cfg) : null;
    if (!picked) {
      host.innerHTML = '<div class="dm-empty">暂时还没有可抽取的翻跳舞台，快去投喂站投稿第一支舞吧～</div>';
      return;
    }
    host.innerHTML =
      '<div class="rd-card">' +
        '<div class="rd-thumb">' +
          '<img src="' + esc(picked.cover || '/stars/huashengmi/assets/dance-small.webp') + '" alt="' + esc(picked.title) + '" referrerpolicy="no-referrer" data-fallback="/stars/huashengmi/assets/dance-small.webp">' +
          '<span class="rd-badge">' + esc(picked.date || '翻跳舞台') + '</span>' +
        '</div>' +
        '<div class="rd-info">' +
          '<h3>' + esc(picked.title) + '</h3>' +
          (picked.rawTitle && picked.rawTitle !== picked.title ? '<p class="rd-raw">原题：' + esc(picked.rawTitle) + '</p>' : '') +
          '<div class="rd-meta"><span>@' + esc(picked.author || '练舞室精选') + '</span>' + (picked.playCount ? '<span>' + esc(fmtPlay(picked.playCount)) + '</span>' : '') + '</div>' +
          '<a class="st-btn-primary rd-go-btn" href="' + esc(picked.url) + '" target="_blank" rel="noopener noreferrer">▶ 去 B 站看这支舞 ↗</a>' +
        '</div>' +
      '</div>';
  }

  function setupRandomDance() {
    const dlg = document.getElementById('randomDanceDialog');
    if (!dlg) return;
    document.addEventListener('click', e => {
      if (e.target.closest('[data-random-dance]')) {
        renderRandomDanceCard();
        if (!dlg.open) dlg.showModal();
      }
    });
    document.getElementById('rdRollAgainBtn')?.addEventListener('click', () => {
      renderRandomDanceCard();
    });
    dlg.addEventListener('click', e => {
      if (e.target !== dlg) return;
      const r = dlg.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
    });
  }

  function boot() {
    setupPanoramicBackdrop();
    setupCover();
    setupPlaylistSongs();
    setupQuickNoteBar();
    setupCheckinAndStats();
    setupRandomDance();
    play?.init?.({ toast, config: cfg });
    studio?.init?.({ toast, play, config: cfg });
    danmuBoard?.init?.({ toast });
    tierList?.init?.({ toast, profile });
    const pvzDlg = document.getElementById('pvzGameDialog');
    const pvzHost = document.getElementById('pvzHost');
    const pvzCloseBtn = document.getElementById('pvzCloseBtn');
    const pvzFsBtn = document.getElementById('pvzFullscreenBtn');
    if (pvzDlg && pvzHost) {
      let pvzApp = null;
      let pvzLoading = false;
      let pvzSessionId = 0;
      const renderPvzStateBox = (shadow, message, allowRetry = false) => {
        shadow.innerHTML =
          '<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;height:100%;min-height:260px;padding:24px;color:#fff8ee;font:600 15px/1.6 system-ui,sans-serif;text-align:center;background:#1e1610">' +
            '<p style="margin:0">' + esc(message) + '</p>' +
            (allowRetry ? '<button type="button" id="pvzRetryBtn" style="padding:8px 18px;border:0;border-radius:999px;background:#f4b942;color:#2b1a0c;font:700 14px/1.2 system-ui,sans-serif;cursor:pointer">🔄 重试加载</button>' : '') +
          '</div>';
        if (allowRetry) {
          shadow.getElementById('pvzRetryBtn')?.addEventListener('click', () => loadPvzIntoDialog());
        }
      };
      const mountPvzStageDom = (shadow, sessionId) => {
        shadow.innerHTML = '';
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = pvzHost.dataset.css || '/stars/huashengmi/pvz/styles/game.css';
        const root = document.createElement('div');
        root.className = 'pvz-root';
        root.hidden = true;
        root.innerHTML =
          '<div id="mobile-top-rail" aria-label="移动端快捷工具栏"></div>' +
          '<div id="stage-outer"><div id="game-canvas" role="application" aria-label="花生米大战僵尸战斗画面">' +
          '<svg id="svg-sprite-bank" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden"><defs id="svg-defs"></defs></svg>' +
          '<div id="scene-layer"></div><div id="hud-layer"></div><div id="fx-layer" aria-hidden="true"></div>' +
          '<div id="modal-layer"></div><div id="toast-tip" role="status" aria-live="polite"></div></div></div>' +
          '<button type="button" id="reopen-portrait-hint" class="stone-btn reopen-portrait-btn" aria-label="查看横屏建议">横屏提示</button>' +
          '<div id="portrait-hint" aria-hidden="true"><div class="hint-board"><h2>建议横屏游玩</h2>' +
          '<p>旋转设备以获得完整的庭院视野与更舒适的放卡手感</p>' +
          '<button type="button" id="dismiss-portrait" class="wood-btn green-btn">继续当前视图</button></div></div>';
        const loadingOverlay = document.createElement('div');
        loadingOverlay.style.cssText = 'display:flex;align-items:center;justify-content:center;height:100%;min-height:260px;color:#fff8ee;font:600 15px/1.6 system-ui,sans-serif;background:#1e1610';
        loadingOverlay.textContent = '🌻 正在加载庭院样式与关卡资源…';
        shadow.append(link, loadingOverlay, root);
        return new Promise((resolve, reject) => {
          let settled = false;
          const finish = (ok, err) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (sessionId !== pvzSessionId) {
              reject(new Error('stale'));
              return;
            }
            if (ok) {
              loadingOverlay.remove();
              root.hidden = false;
              resolve();
            } else {
              reject(err || new Error('样式加载失败'));
            }
          };
          const timer = setTimeout(() => finish(false, new Error('样式加载超时')), 5000);
          link.addEventListener('load', () => finish(true), { once: true });
          link.addEventListener('error', () => finish(false, new Error('游戏样式加载失败')), { once: true });
        });
      };
      const unmountPvz = () => {
        pvzSessionId++;
        pvzLoading = false;
        if (pvzApp) {
          pvzApp.destroy();
          pvzApp = null;
        }
        if (pvzHost.shadowRoot) pvzHost.shadowRoot.innerHTML = '';
      };
      const loadPvzIntoDialog = async () => {
        if (pvzLoading || !pvzDlg.open) return;
        pvzLoading = true;
        const sessionId = ++pvzSessionId;
        const shadow = pvzHost.shadowRoot || pvzHost.attachShadow({ mode: 'open' });
        try {
          const [mod] = await Promise.all([
            import('/stars/huashengmi/pvz/src/main.js'),
            mountPvzStageDom(shadow, sessionId)
          ]);
          if (sessionId !== pvzSessionId || !pvzDlg.open) {
            if (!pvzDlg.open) unmountPvz();
            return;
          }
          pvzApp = mod.mountPvzGame(shadow, pvzHost);
        } catch (err) {
          if (sessionId !== pvzSessionId || !pvzDlg.open) return;
          renderPvzStateBox(shadow, (err?.message && err.message !== 'stale' ? err.message : '小游戏资源加载失败') + '，请点击重试或关闭窗口', true);
        } finally {
          if (sessionId === pvzSessionId) pvzLoading = false;
        }
      };
      const openPvz = () => {
        if (pvzDlg.open || pvzLoading) return;
        pvzDlg.showModal();
        loadPvzIntoDialog();
      };
      const closePvz = () => {
        if (document.fullscreenElement === pvzDlg) {
          document.exitFullscreen?.().catch(() => {});
        }
        if (pvzDlg.open) pvzDlg.close();
      };
      document.addEventListener('click', e => {
        if (e.target.closest('[data-open-pvz]')) openPvz();
      });
      pvzCloseBtn?.addEventListener('click', closePvz);
      pvzFsBtn?.addEventListener('click', () => {
        if (document.fullscreenElement === pvzDlg) {
          document.exitFullscreen?.().catch(() => {});
        } else {
          pvzDlg.requestFullscreen?.().catch(() => {});
        }
      });
      document.addEventListener('fullscreenchange', () => {
        if (pvzFsBtn) {
          pvzFsBtn.textContent = document.fullscreenElement === pvzDlg ? '⤢ 退出全屏' : '⛶ 全屏';
        }
        pvzApp?.resize?.();
      });
      pvzDlg.addEventListener('close', unmountPvz);
      pvzDlg.addEventListener('click', e => {
        if (e.target !== pvzDlg) return;
        const r = pvzDlg.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closePvz();
      });
    }
    if (tierList && clipsEngine) {
      tierList.setDancePool(clipsEngine.getDancePool([], cfg));
    }
    modules.bindInteractions({ root: view, slug, getData: () => data, ui, rerender: render, toast, openLightbox });
    retry.onclick = () => load();
    window.addEventListener('hashchange', navigate);
    navigate();
    startRealNotesDrift();
    setInterval(() => { if (route === 'home' && !document.hidden) load(); }, 60000);
    window.addEventListener('online', () => { if (failed) load(); });

    // 异步补充站点配置，不阻塞封面交互与首屏入口
    requestJson('/stars/huashengmi/site-config.json', undefined, 4500).then(local => {
      cfg = { ...FALLBACK_CONFIG, ...local };
      setupPlaylistSongs();
      updateCoverMetrics();
      if (data) syncDerivedModules(data);
      else if (tierList && clipsEngine) tierList.setDancePool(clipsEngine.getDancePool([], cfg));
      const editing = view.querySelector('form:not([hidden])');
      if (data && !editing) render();
    }).catch(() => {
      toast('部分互动配置未加载，已使用默认配置运行。');
    });
  }

  document.addEventListener('error', event => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement)) return;
    const tried = new Set((img.dataset.triedFb || '').split('|').filter(Boolean));
    const curSrc = img.getAttribute('src') || '';
    if (curSrc) tried.add(curSrc);
    if (img.dataset.fallbacks) {
      const candidates = img.dataset.fallbacks.split('|').filter(Boolean);
      const next = candidates.find(u => !tried.has(u));
      if (next) {
        tried.add(next);
        img.dataset.triedFb = [...tried].join('|');
        img.src = next;
        return;
      }
    }
    const fb = img.dataset.fallback;
    if (fb && !tried.has(fb)) {
      tried.add(fb);
      img.dataset.triedFb = [...tried].join('|');
      img.src = fb;
      return;
    }
    if (img.id !== 'avatar' && !img.matches('.id-main-person img, .vhs-thumb img')) return;
    if (curSrc && curSrc !== cover && !curSrc.includes('/api/bili-cover') && !tried.has(cover)) {
      tried.add(cover);
      img.dataset.triedFb = [...tried].join('|');
      img.src = cover;
    }
  }, true);

  boot();
})();
