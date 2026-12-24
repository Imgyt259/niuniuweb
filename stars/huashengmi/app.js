(() => {
  'use strict';

  const slug = 'huashengmi';
  const FALLBACK_CONFIG = {
    huyaRoomId: '31456621',
    danceVideoUrl: 'https://www.bilibili.com/video/BV1fWU3zKE16/',
    danceVideoTitle: '牛牛传媒花生米舞蹈合集 · 宇宙可观测最强 3500',
    danceVideoSubtitle: '练舞室 4 支代表翻跳收录合集',
    scenes: [
      { id: 'dance', label: '阳光练舞室', greeting: '米崽们，准备好了吗？', image: '/stars/huashengmi/assets/dance.webp', smallImage: '/stars/huashengmi/assets/dance-small.webp', position: '64% center', mobilePosition: '82% center', hasDisco: true },
      { id: 'music', label: '蓝墙听唱片', greeting: '戴上耳机，听花生米唱歌吧 ♪', image: '/stars/huashengmi/assets/music.webp', position: '62% center', mobilePosition: '78% center', hasDisco: true },
      { id: 'cinema', label: '干饭放映厅', greeting: '爆米花备好，整活开场啦', image: '/stars/huashengmi/assets/cinema.webp', position: '62% center', mobilePosition: '76% center', hasDisco: false }
    ],
    works: [
      {
        id: 'love',
        title: '恋爱的条件',
        originalTitle: '연애의 조건',
        aliases: ['恋爱的条件', '연애의 조건'],
        type: 'dance',
        typeLabel: '翻跳舞台',
        mood: '元气明快',
        sourceLabel: '翻跳合集 · B站 BV1fWU3zKE16',
        actionLabel: '看舞蹈合集',
        url: 'https://www.bilibili.com/video/BV1fWU3zKE16/',
        cover: '/stars/huashengmi/assets/dance-small.webp',
        icon: '/stars/huashengmi/assets/pet-peanut.webp',
        curatorNote: '练舞室里最具代表性的元气翻跳之一，动作舒展轻快。',
        letterPrompt: '你会把哪一个动作倒回去再看一遍？',
        arrivalOrder: 1
      },
      {
        id: 'magnetic',
        title: 'Magnetic',
        originalTitle: 'Magnetic',
        aliases: ['Magnetic'],
        type: 'dance',
        typeLabel: '翻跳舞台',
        mood: '甜酷灵动',
        sourceLabel: '翻跳合集 · B站 BV1fWU3zKE16',
        actionLabel: '看舞蹈合集',
        url: 'https://www.bilibili.com/video/BV1fWU3zKE16/',
        cover: '/stars/huashengmi/assets/dance.webp',
        icon: '/stars/huashengmi/assets/pet-idol.webp',
        curatorNote: '手指舞与节奏卡点都很利落，甜酷切换自然。',
        letterPrompt: '如果给朋友安利这支舞，你会选哪个片段？'
      },
      {
        id: 'alcohol-free',
        title: 'Alcohol-Free',
        originalTitle: 'Alcohol-Free',
        aliases: ['Alcohol-Free', 'Alcohol Free'],
        type: 'dance',
        typeLabel: '翻跳舞台',
        mood: '清爽夏日',
        sourceLabel: '翻跳合集 · B站 BV1fWU3zKE16',
        actionLabel: '看舞蹈合集',
        url: 'https://www.bilibili.com/video/BV1fWU3zKE16/',
        cover: '/stars/huashengmi/assets/dance-small.webp',
        icon: '/stars/huashengmi/assets/pet-pajama.webp',
        curatorNote: '带着微风感的松弛律动，像一段明朗的午后休息时光。',
        letterPrompt: '看完这支舞，你想到了怎样的夏天？'
      },
      {
        id: 'short-hair',
        title: '短发',
        originalTitle: '단발머리',
        aliases: ['短发', '단발머리'],
        type: 'dance',
        typeLabel: '翻跳舞台',
        mood: '俏皮复古',
        sourceLabel: '翻跳合集 · B站 BV1fWU3zKE16',
        actionLabel: '看舞蹈合集',
        url: 'https://www.bilibili.com/video/BV1fWU3zKE16/',
        cover: '/stars/huashengmi/assets/cinema.webp',
        icon: '/stars/huashengmi/assets/pet-cool.webp',
        curatorNote: '俏皮复古的女团编舞，节奏鲜明、表情灵动。',
        letterPrompt: '有没有一个瞬间，让你也想跟着跳起来？'
      },
      {
        id: '200-percent',
        title: '200%',
        originalTitle: '200%',
        aliases: ['200%'],
        type: 'vocal',
        typeLabel: '花生米亲唱',
        mood: '轻快清甜',
        sourceLabel: '亲唱原片 P1 · B站 BV1iUUHzfEu4',
        actionLabel: '听这首亲唱',
        url: 'https://www.bilibili.com/video/BV1iUUHzfEu4/?p=1',
        cover: '/stars/huashengmi/assets/music.webp',
        icon: '/stars/huashengmi/assets/pet-3500.webp',
        curatorNote: '轻盈明亮的亲唱版本，把松弛柔软的日常情绪留在旋律里。',
        letterPrompt: '你会在什么时候把这首歌分享给朋友？',
        arrivalOrder: 2
      },
      {
        id: 'best-part',
        title: 'Best Part',
        originalTitle: 'Best Part',
        aliases: ['Best Part'],
        type: 'vocal',
        typeLabel: '花生米亲唱',
        mood: '深夜温柔',
        sourceLabel: '亲唱原片 P2 · B站 BV1iUUHzfEu4',
        actionLabel: '听这首亲唱',
        url: 'https://www.bilibili.com/video/BV1iUUHzfEu4/?p=2',
        cover: '/stars/huashengmi/assets/music.webp',
        icon: '/stars/huashengmi/assets/pet-puppy.webp',
        curatorNote: '放慢呼吸后的一首安静亲唱，很适合戴上耳机听完。',
        letterPrompt: '在哪一个平常的日子里，你又想起了这首歌？',
        arrivalOrder: 3
      }
    ],
    storyChapters: [
      {
        id: 'ch-dance',
        kicker: 'CHAPTER 01 · 舞台篇',
        dateLabel: '翻跳合集收录',
        title: '从第一支舞认识她',
        desc: '在 B 站翻跳合集 BV1fWU3zKE16 中，收录了《恋爱的条件》《Magnetic》《Alcohol-Free》《短发》4 支代表翻跳。',
        source: '来源：B站翻跳合集 BV1fWU3zKE16',
        link: '#/clips?work=love',
        linkText: '翻开作品档案 →'
      },
      {
        id: 'ch-vocal',
        kicker: 'CHAPTER 02 · 亲唱篇',
        dateLabel: '亲唱分 P 收录',
        title: '从练舞室走到麦克风前',
        desc: '热闹的整活与起舞之外，她在亲唱视频 BV1iUUHzfEu4 中留下了《200%》（P1）与《Best Part》（P2）两首作品。',
        source: '来源：B站亲唱 BV1iUUHzfEu4（P1 / P2）',
        link: '#/clips?work=best-part',
        linkText: '去听《Best Part》 →'
      },
      {
        id: 'ch-live',
        kicker: 'CHAPTER 03 · 陪伴篇',
        dateLabel: '2026-12-15 起',
        title: '虎牙 31456621 的日常与回响',
        desc: '开播记录、弹幕高光与水友投稿切片都在不断更新，慢慢拼出更完整的花生米。',
        source: '来源：虎牙 31456621 实时采集数据',
        link: '#/archive?part=live',
        linkText: '查看近 30 天直播日志 →'
      }
    ],
    performedSongs: [
      { name: '연애의 조건 (恋爱的条件)', tag: '已跳舞台 · 元气明快' },
      { name: 'Magnetic', tag: '已跳舞台 · 甜酷灵动' },
      { name: 'Alcohol-Free', tag: '已跳舞台 · 清爽夏日' },
      { name: '단발머리 (短发)', tag: '已跳舞台 · 俏皮复古' }
    ],
    defaultProfile: {
      role: '最强 3500 · 练舞室与亲唱日常',
      category: 'K-Pop 翻跳 / 亲唱 / 干饭聊天',
      bio: '喜欢 KISS OF LIFE 与 K-Pop 翻跳，也会安静唱完一首《Best Part》，聊起美食眼睛发亮、直播间满是反差感与烟火气。这里收录她的舞台、亲唱、直播日常与米崽们的真实来信。',
      tags: ['最强 3500', 'K-Pop 翻跳', '花生米亲唱', '干饭日常', '米崽大家庭']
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
    arrivalIdx: 0,
    clipPlat: 'all',
    clipCat: 'all',
    clipSort: 'latest',
    clipLimit: 12,
    tvChannel: 0,
    archivePart: 'card',
    galFilter: 'all',
    galSort: 'hot',
    stickerSort: 'hot',
    wallSort: 'hot',
    wallView: 'list',
    wallReadIdx: 0,
    wallHideSign: false,
    wallComposeOpen: true,
    wallComposeWork: '',
    wallPreviewing: false,
    wallJustSentId: '',
    wallRefreshFailed: false,
    wallOpenComments: {},
    wallCommentSort: {},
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
  function parseCommentNote(n) {
    if (!n || !n.content) return null;
    const raw = String(n.content).trim();
    const m = raw.match(/^回复\s+@([^\s(（:：]{1,24})\s*[（(]#(\d+)[)）]\s*[:：]\s*([\s\S]+)$/);
    if (!m) return null;
    const body = m[3].trim();
    if (!body) return null;
    return {
      parentId: m[2],
      targetNick: m[1],
      body
    };
  }
  function isCommentNote(n) {
    return Boolean(parseCommentNote(n));
  }
  function isInternalNote(n) {
    return isArchiveNote(n) || isFeedbackNote(n) || isCommentNote(n);
  }
  function groupCommentsByParent(notes) {
    const map = new Map();
    for (const n of (Array.isArray(notes) ? notes : [])) {
      const parsed = parseCommentNote(n);
      if (!parsed) continue;
      if (!map.has(parsed.parentId)) map.set(parsed.parentId, []);
      map.get(parsed.parentId).push({
        id: String(n.id),
        nick: n.nick || '米崽',
        body: parsed.body,
        targetNick: parsed.targetNick,
        likes: Number(n.likes || 0),
        member_verified: n.member_verified,
        created_at: n.created_at
      });
    }
    return map;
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
  let rawData = null;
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
  let liveJournalState = { status: 'idle', attendance: null, highlights: null, fetchedAt: 0 };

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

  // 上游默认简介与默认 CS2 人设使用本站练舞室文案，管理员在后台修改后的内容始终优先。
  function resolveData(raw, configOverride = cfg) {
    if (!raw || !raw.star) return raw;
    const activeCfg = configOverride || FALLBACK_CONFIG;
    const s = raw.star;
    const rawBio = String(s.bio || '').trim();
    const isStockBio = !rawBio || rawBio === '牛牛传媒 CS2 主播，性格软萌又治愈。欢迎米崽们来翻看直播名场面、挑几张表情包，顺手留下一句应援便签。';
    const effectiveBio = isStockBio ? (activeCfg.defaultProfile?.bio || rawBio) : rawBio;

    const rawPersona = records(s.persona);
    const isStockPersona = rawPersona.length === 3 && /CS2\s*实力担当/i.test(String(rawPersona[0]?.title || ''));
    const effectivePersona = (rawPersona.length && !isStockPersona) ? rawPersona : (activeCfg.defaultPersona || rawPersona);

    const rawRole = String(s.role || '').trim();
    const effectiveRole = (!rawRole || /^CS2\s*主播$/i.test(rawRole)) ? (activeCfg.defaultProfile?.role || '最强 3500 · 练舞室与亲唱日常') : rawRole;
    const rawCat = String(s.category || '').trim();
    const effectiveCat = (!rawCat || /^CS2$/i.test(rawCat)) ? (activeCfg.defaultProfile?.category || 'K-Pop 翻跳 / 亲唱 / 干饭聊天') : rawCat;

    const realMemes = records(raw.memes);
    const memes = realMemes.length ? realMemes : (activeCfg.defaultMemes || []);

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

  // ---------- 统一作品索引 works[] 与来信关联 / 短句折叠纯函数 ----------
  function getCuratedWorks(d) {
    const base = (Array.isArray(cfg.works) && cfg.works.length ? cfg.works : FALLBACK_CONFIG.works).map(w => ({
      ...w,
      url: safeUrl(w.url) || FALLBACK_CONFIG.danceVideoUrl,
      cover: safeImage(w.cover) || '/stars/huashengmi/assets/dance-small.webp',
      icon: safeImage(w.icon) || '/stars/huashengmi/assets/pet-peanut.webp',
      aliases: Array.isArray(w.aliases) && w.aliases.length ? w.aliases : [w.title]
    }));
    const rawClips = (d && Array.isArray(d.clips)) ? d.clips.filter(c => !isSpecialClip(c)) : [];
    const enriched = clipsEngine ? clipsEngine.enrichAll(rawClips, cfg) : [];
    const moments = enriched
      .filter(c => c._cat === 'food' || c._cat === 'funny' || Number(c.featured) === 1)
      .filter(c => c._cat !== 'dance' && c._cat !== 'sing')
      .sort((a, b) => (Number(b.featured || 0) - Number(a.featured || 0)) || ((Number(b.play_count) || 0) - (Number(a.play_count) || 0)))
      .slice(0, 4)
      .map((c, idx) => ({
        id: 'moment-' + (c.id != null ? String(c.id) : String(idx + 1)),
        title: c._cleanTitle || c.title || '直播名场面',
        originalTitle: c._dateLabel || '直播切片',
        aliases: [c._cleanTitle || c.title].filter(Boolean),
        type: 'moment',
        typeLabel: '直播名场面',
        mood: c._catMeta?.label || '直播日常',
        sourceLabel: 'B站切片 · @' + (c.author_nick || '水友分享'),
        actionLabel: '去看原片',
        url: safeUrl(c.url),
        cover: safeImage(c.cover_url) || '/stars/huashengmi/assets/cinema.webp',
        icon: '/stars/huashengmi/assets/pet-eat.webp',
        curatorNote: c.description || '来自虎牙 31456621 的真实直播片段，展现花生米舞台之外的日常与反差感。',
        letterPrompt: '看到这个瞬间的时候，你最想在弹幕里发什么？',
        isDynamicMoment: true
      }))
      .filter(m => m.url);
    return base.concat(moments);
  }

  function matchWorksInNote(note, worksList) {
    if (!note || !note.content || isInternalNote(note)) return [];
    const text = String(note.content);
    const quoted = [];
    const re = /《([^《》]{1,42})》/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const inner = m[1].trim().toLowerCase();
      if (inner) quoted.push(inner);
    }
    if (!quoted.length) return [];
    const matched = [];
    for (const w of worksList) {
      const keys = [w.title, w.originalTitle, ...(Array.isArray(w.aliases) ? w.aliases : [])]
        .map(x => String(x || '').trim().toLowerCase())
        .filter(Boolean);
      if (quoted.some(q => keys.includes(q))) matched.push(w);
    }
    return matched;
  }

  function foldShortBurstNotes(notes) {
    const groups = new Map();
    const regular = [];
    for (const n of notes) {
      const rawText = String(n?.content || '').trim();
      const cpLen = Array.from(rawText).length;
      if (cpLen > 0 && cpLen < 6) {
        const key = rawText.toLowerCase();
        if (!groups.has(key)) groups.set(key, { text: rawText, items: [] });
        groups.get(key).items.push(n);
      } else {
        regular.push(n);
      }
    }
    const bursts = [];
    for (const grp of groups.values()) {
      if (grp.items.length >= 2) bursts.push(grp);
      else regular.push(...grp.items);
    }
    return { regular, bursts };
  }

  function renderArrivalCard() {
    const host = document.getElementById('hmArrivalHost');
    if (!host) return;
    const works = getCuratedWorks(data).filter(w => !w.isDynamicMoment);
    const candidates = works
      .filter(w => w.arrivalOrder)
      .sort((a, b) => (a.arrivalOrder || 99) - (b.arrivalOrder || 99));
    const list = candidates.length ? candidates : works.slice(0, 3);
    if (!list.length) { host.innerHTML = ''; return; }
    const idx = ((ui.arrivalIdx % list.length) + list.length) % list.length;
    const w = list[idx];
    host.innerHTML =
      '<article class="hm-arrival-card">' +
        '<div class="hm-arrival-thumb">' +
          '<img src="' + esc(w.cover) + '" alt="' + esc(w.title) + '" loading="lazy" decoding="async">' +
          '<span class="hm-arrival-idx">' + String(idx + 1).padStart(2, '0') + ' / ' + String(list.length).padStart(2, '0') + '</span>' +
        '</div>' +
        '<div class="hm-arrival-body">' +
          '<span class="hm-arrival-kicker">第一次来练舞室 · ' + esc(w.typeLabel) + '</span>' +
          '<h2 class="hm-arrival-title">从这首作品认识她：《' + esc(w.title) + '》</h2>' +
          '<p class="hm-arrival-prompt">' + esc(w.letterPrompt) + '</p>' +
        '</div>' +
        '<div class="hm-arrival-actions">' +
          '<a class="pg-btn is-solid" href="' + esc(w.url) + '" target="_blank" rel="noopener noreferrer">' + esc(w.actionLabel || '去看原片') + ' ↗</a>' +
          '<button type="button" class="hm-arrival-swap" id="hmArrivalSwap">换一首</button>' +
        '</div>' +
      '</article>';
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
    if (route !== 'home' && !isMine) return;
    if (route === 'home' && coverVisible && !isMine) return;
    if (driftLayer.childElementCount >= 4 && !isMine) return;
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
      if (document.hidden || route !== 'home' || !ui.driftEnabled || !publicNotes.length || coverVisible) return;
      const note = publicNotes[driftCursor % publicNotes.length];
      driftCursor += 1;
      spawnRealNoteBubble(note, false);
    }, 4200);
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

  // ==================== 暖纸内页渲染 ====================
  function renderHomeLower(d) {
    const notices = (Array.isArray(d.star.notices) ? d.star.notices : []).filter(n => n && String(n.text || '').trim());
    const pubClips = (Array.isArray(d.clips) ? d.clips : []).filter(c => !isSpecialClip(c));
    const pubNotes = (Array.isArray(d.notes) ? d.notes : []).filter(n => !isInternalNote(n));
    const topClip = pubClips[0];
    const topPhoto = (d.wallpapers && d.wallpapers[0]) || (d.fanart && d.fanart[0]);
    const topSticker = d.stickers && d.stickers[0];
    const topNote = pubNotes[0];

    const noticeHtml = notices.length
      ? '<section class="desk-board">' +
          '<div class="pg-head">' +
            '<div><span class="pg-kicker">NOTICE BOARD · 练舞室黑板报</span><h2 class="pg-title">练舞室公告与请假条</h2></div>' +
            '<span class="pg-meta">' + notices.length + ' 条记录</span>' +
          '</div>' +
          '<div class="desk-notices">' +
            notices.slice(0, 5).map(n => {
              const cls = n.kind === '请假' ? ' is-leave' : (n.kind === '活动' ? ' is-act' : '');
              return '<div class="desk-notice-item">' +
                '<span class="dn-date">' + esc(n.date || '最新') + '</span>' +
                '<span class="dn-kind' + cls + '">' + esc(n.kind || '公告') + '</span>' +
                '<div>' + esc(n.text) + (n.link ? ('<br><a class="dn-link" href="' + esc(n.link) + '">' + esc(n.link_text || '去看看 →') + '</a>') : '') + '</div>' +
              '</div>';
            }).join('') +
          '</div>' +
        '</section>'
      : '';

    const introHtml =
      '<section class="desk-welcome-card">' +
        '<div>' +
          '<span class="pg-kicker">MI MI MI · 关于花生米</span>' +
          '<div class="desk-welcome-row" style="margin-top:10px">' +
            '<img src="/stars/huashengmi/assets/pet-3500.webp" width="72" height="72" alt="">' +
            '<div><h3>认识「米米米米米」</h3><p>翻看花生米的专属名片、近 30 天真实直播日志、成长手账与名梗出处，也可以为自己生成一张米崽入坑档案卡。</p></div>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<a class="pg-btn is-solid" href="#/archive">进入米米米米米 →</a>' +
          '<button type="button" class="pg-btn" data-open-entry-card>生成入坑档案卡</button>' +
        '</div>' +
      '</section>';

    return '<div class="pg-wrap">' +
      (noticeHtml ? '<div class="home-desk-grid">' + noticeHtml + introHtml + '</div>' : introHtml) +
      '<section>' +
        '<div class="pg-head pg-head-light" style="margin-bottom:14px">' +
          '<div><span class="pg-kicker">ALL ROOMS</span><h2 class="pg-title">练舞室全部房间</h2></div>' +
          '<span class="pg-meta">真实数据同步</span>' +
        '</div>' +
        '<div class="home-portals">' +
          '<a class="hp-card" href="#/clips"><div class="hp-top"><span class="pg-kicker" style="margin:0">CLIPS</span><span class="hp-count">' + pubClips.length + ' 条切片</span></div><div><strong>作品档案与放映室</strong><p>' + esc(topClip ? topClip.title : '查看花生米翻跳合集、亲唱与直播名场面') + '</p></div></a>' +
          '<a class="hp-card" href="#/gallery"><div class="hp-top"><span class="pg-kicker" style="margin:0">GALLERY</span><span class="hp-count">' + ((d.wallpapers ? d.wallpapers.length : 0) + (d.fanart ? d.fanart.length : 0)) + ' 张</span></div><div><strong>星光拍立得馆</strong><p>' + esc(topPhoto ? topPhoto.title : '高清美图与粉丝二创展厅') + '</p></div></a>' +
          '<a class="hp-card" href="#/stickers"><div class="hp-top"><span class="pg-kicker" style="margin:0">STICKERS</span><span class="hp-count">' + (d.stickers ? d.stickers.length : 0) + ' 张</span></div><div><strong>表情包贴纸袋</strong><p>' + esc(topSticker ? topSticker.title : '一键复制直播间常用表情包') + '</p></div></a>' +
          '<a class="hp-card" href="#/wall"><div class="hp-top"><span class="pg-kicker" style="margin:0">LETTERS</span><span class="hp-count">' + pubNotes.length + ' 封</span></div><div><strong>米崽来信邮局</strong><p>' + esc(topNote ? ('@' + topNote.nick + '：' + topNote.content) : '给花生米寄出第一封信') + '</p></div></a>' +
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
      return (m.term + ' ' + m.meaning + ' ' + (m.example || '') + ' ' + (m.origin || '')).toLowerCase().includes(q);
    });
    if (!filtered.length) {
      return '<div class="plush-empty"><img src="/stars/huashengmi/assets/pet-cool.webp" alt=""><h3>没搜到这个黑话词条</h3><p>换个关键词试试，或者直接去投喂站补充新梗。</p><a class="pg-btn is-solid" href="#/submit?kind=meme">+ 补充直播间新梗</a></div>';
    }
    return '<div class="lex-grid">' + filtered.map(m => {
      const originText = String(m.origin || '').trim() || '最早起源待核实，欢迎米崽在投喂站补充出处线索。';
      return '<article class="lex-card">' +
        '<div class="lex-card-head"><span class="lex-term">' + esc(m.term) + '</span><span class="lex-cat">' + esc(m.category || '弹幕黑话') + '</span></div>' +
        '<div class="lex-meaning">' + esc(m.meaning) + '</div>' +
        '<details class="lex-origin-details">' +
          '<summary>用法与出处</summary>' +
          '<p><strong>出处状态：</strong>' + esc(originText) + '</p>' +
          (m.example ? '<p><strong>常见用法：</strong>' + esc(m.example) + '</p>' : '') +
        '</details>' +
        '<div class="lex-foot">词条整理：@' + esc(m.author_nick || '水友分享') + verifiedBadge(m.member_verified) + '</div>' +
      '</article>';
    }).join('') + '</div>';
  }

  function formatHourLabel(tsMs) {
    if (!Number.isFinite(tsMs) || tsMs <= 0) return '';
    try {
      const parts = new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
      }).formatToParts(new Date(tsMs));
      const get = t => parts.find(p => p.type === t)?.value || '';
      return `${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
    } catch {
      return new Date(tsMs).toLocaleString('zh-CN');
    }
  }

  async function ensureLiveJournalLoaded() {
    if (liveJournalState.status === 'loading' || liveJournalState.status === 'ready') return;
    liveJournalState.status = 'loading';
    const roomId = cfg.huyaRoomId || '31456621';
    try {
      const att = await requestJson(`/api/attendance?room=${encodeURIComponent(roomId)}&days=30`, undefined, 8000);
      liveJournalState = {
        status: 'ready',
        attendance: att,
        highlights: null,
        fetchedAt: Date.now()
      };
    } catch {
      liveJournalState = {
        status: 'error',
        attendance: null,
        highlights: null,
        fetchedAt: Date.now()
      };
    }
    if (route === 'archive' && ui.archivePart === 'live') {
      const host = document.getElementById('hmLiveJournalHost');
      if (host) host.innerHTML = renderLiveJournalHtml();
    }
  }

  function renderLiveJournalHtml() {
    const roomId = cfg.huyaRoomId || '31456621';
    if (liveJournalState.status === 'loading' || liveJournalState.status === 'idle') {
      return '<div class="live-journal-panel"><p class="pg-meta">正在读取虎牙 ' + esc(roomId) + ' 近 30 天公开开播记录…</p></div>';
    }
    if (liveJournalState.status === 'error' || !liveJournalState.attendance) {
      return '<div class="live-journal-panel">' +
        '<p class="pg-meta">直播日志数据暂时无法连接，你可以直接前往数据看板查看完整记录。</p>' +
        '<div><a class="pg-btn is-solid" href="/data#/room/' + esc(roomId) + '">前往虎牙 ' + esc(roomId) + ' 数据看板 ↗</a></div>' +
      '</div>';
    }
    const att = liveJournalState.attendance;
    const roomRec = Array.isArray(att?.rooms)
      ? (att.rooms.find(r => String(r.room_id) === String(roomId)) || att.rooms[0])
      : null;
    const dailyList = Array.isArray(roomRec?.daily) ? roomRec.daily : [];
    const dayLabels = dailyList.length
      ? dailyList.map(d => String(d.day || ''))
      : (Array.isArray(att?.day_labels) ? att.day_labels : []);
    const dayMap = new Map();
    dailyList.forEach(cell => {
      if (cell && cell.day) dayMap.set(String(cell.day), cell);
    });

    const activeDays = [];
    let totalSec = 0;
    const cellsHtml = dayLabels.map(dayStr => {
      const cell = dayMap.get(dayStr);
      const sec = Number(cell?.seconds ?? cell?.live_seconds ?? (cell?.hours ? cell.hours * 3600 : 0)) || 0;
      const hours = sec > 0 ? sec / 3600 : 0;
      if (sec > 0) { activeDays.push(dayStr); totalSec += sec; }
      const lvl = hours >= 4 ? 'lvl-3' : (hours >= 2 ? 'lvl-2' : (hours > 0 ? 'lvl-1' : ''));
      const label = hours > 0 ? (hours >= 1 ? hours.toFixed(1) + 'h' : Math.max(1, Math.round(sec / 60)) + 'm') : '休';
      return '<div class="lj-day ' + lvl + '" title="' + esc(dayStr + ' · ' + (hours > 0 ? ('直播 ' + label) : '未开播或无记录')) + '">' +
        '<strong>' + esc(dayStr.slice(5)) + '</strong><span>' + esc(label) + '</span>' +
      '</div>';
    }).join('');

    const streamedCount = Number(roomRec?.live_days ?? activeDays.length) || activeDays.length;
    const streakDays = Number(roomRec?.streak_days) || 0;
    const peakHour = roomRec?.peak_hour;
    const rhythmText = Number.isInteger(peakHour)
      ? (`约 ${String(peakHour).padStart(2, '0')}:00 活跃` + (roomRec?.chronotype ? ` · ${roomRec.chronotype}` : ''))
      : (roomRec?.total_hours ? `${Number(roomRec.total_hours).toFixed(1)} 小时` : '以当日记录为准');
    const totalHoursText = totalSec > 0
      ? (totalSec / 3600).toFixed(1) + ' 小时'
      : (roomRec?.total_hours ? Number(roomRec.total_hours).toFixed(1) + ' 小时' : '—');
    const startNote = att?.collection_started_at
      ? formatHourLabel(Number(att.collection_started_at)).slice(0, 5)
      : '12-15';

    return '<div class="live-journal-panel">' +
      '<div class="lj-summary-row is-two">' +
        '<div class="lj-stat-box"><span>近 30 天有记录开播</span><strong>' + streamedCount + ' 天' + (streakDays >= 2 ? (' · 连播 ' + streakDays + ' 天') : '') + '</strong></div>' +
        '<div class="lj-stat-box"><span>开播节律与时长</span><strong>' + esc(rhythmText) + '（' + esc(totalHoursText) + '）</strong></div>' +
      '</div>' +
      (cellsHtml
        ? '<div class="lj-cal-wrap">' +
            '<div class="lj-cal-head">' +
              '<h3>近 30 天开播日历</h3>' +
              '<span class="lj-cal-legend">' +
                '<span><i style="background:#fff;border:1px solid rgba(196,162,124,.4)"></i> 休</span>' +
                '<span><i style="background:#fff1c7"></i> &lt;2h</span>' +
                '<span><i style="background:#ffe08a"></i> 2-4h</span>' +
                '<span><i style="background:#f2be4b"></i> 4h+</span>' +
              '</span>' +
            '</div>' +
            '<div class="lj-heatmap">' + cellsHtml + '</div>' +
          '</div>'
        : '') +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">' +
        '<p class="pg-meta" style="margin:0">数据来自牛牛宇宙公开实时采集接口（虎牙 ' + esc(roomId) + '，自 ' + esc(startNote) + ' 起统计；按需读取，不后台轮询）。</p>' +
        '<a class="pg-btn" href="/data#/room/' + esc(roomId) + '">前往完整数据看板 ↗</a>' +
      '</div>' +
    '</div>';
  }

  function renderArchivePage(d) {
    const s = d.star;
    const cleanName = String(s.name || '花生米').replace(/【牛牛】/g, '');
    const basePersona = Array.isArray(s.persona) ? s.persona : [];
    const approvedUserCards = (Array.isArray(d.notes) ? d.notes : [])
      .filter(n => isArchiveNote(n) && Number(n.pinned) === 1)
      .map(parseArchiveNote);
    const persona = basePersona.concat(approvedUserCards);
    const chapters = Array.isArray(cfg.storyChapters) && cfg.storyChapters.length ? cfg.storyChapters : FALLBACK_CONFIG.storyChapters;
    const rawMilestones = Array.isArray(s.milestones) ? s.milestones : [];
    const customMilestones = rawMilestones.filter(ms => !/^(加入牛牛传媒|牛牛宇宙专属主页上线)$/.test(String(ms?.title || '').trim()) && !/粉丝牌成长$/.test(String(ms?.title || '').trim()));
    const memes = Array.isArray(d.memes) ? d.memes : [];
    const cats = ['all'];
    memes.forEach(m => { if (m.category && !cats.includes(m.category)) cats.push(m.category); });
    const part = ['card', 'live', 'story', 'lex'].includes(ui.archivePart) ? ui.archivePart : 'card';

    const tabsHtml =
      '<div class="arch-tabs-bar">' +
        '<div class="hm-seg-switch" role="tablist" aria-label="米米米米米档案分区">' +
          '<button type="button" role="tab" class="' + (part === 'card' ? 'is-on' : '') + '" aria-selected="' + (part === 'card') + '" data-arch-part="card">名片与手账</button>' +
          '<button type="button" role="tab" class="' + (part === 'live' ? 'is-on' : '') + '" aria-selected="' + (part === 'live') + '" data-arch-part="live">直播日志</button>' +
          '<button type="button" role="tab" class="' + (part === 'story' ? 'is-on' : '') + '" aria-selected="' + (part === 'story') + '" data-arch-part="story">成长手账</button>' +
          '<button type="button" role="tab" class="' + (part === 'lex' ? 'is-on' : '') + '" aria-selected="' + (part === 'lex') + '" data-arch-part="lex">名梗出处</button>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button type="button" class="pg-btn is-solid" data-open-entry-card>生成入坑档案卡</button>' +
          (part === 'card' ? '<button type="button" class="pg-btn" id="hmToggleArchSub">+ 补充档案手账</button>' : '') +
          (part === 'lex' ? '<a class="pg-btn" href="#/submit?kind=meme">+ 补充直播间新梗</a>' : '') +
        '</div>' +
      '</div>';

    let bodyHtml = '';
    if (part === 'card') {
      bodyHtml =
        '<form class="sub-panel" id="hmArchSubForm" method="post" hidden style="max-width:none;margin:0">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
            '<strong style="font-size:15px">补充档案手账（提交后将作为公开留言，经管理员精选后收入档案）</strong>' +
            '<span class="pg-meta">请勿填写私人联系方式</span>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">' +
            '<input class="post-inp" name="title" required maxlength="24" placeholder="手账标题（如：K-Pop 舞台瞬间）">' +
            '<input class="post-inp" name="nick" required maxlength="20" placeholder="你的米崽昵称">' +
            '<input class="post-inp" name="quote" maxlength="40" placeholder="出处或补充说明（选填）">' +
          '</div>' +
          '<textarea class="post-ta" name="desc" required maxlength="140" placeholder="写下你想补充进花生米档案手账的故事或名场面…"></textarea>' +
          '<div style="display:flex;justify-content:flex-end;gap:8px">' +
            '<button type="button" class="pg-btn" id="hmCancelArchSub">取消</button>' +
            '<button type="submit" class="pg-btn is-solid" id="hmArchSubBtn">公开发布并申请收录</button>' +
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
                    '<div class="id-row"><span>粉丝牌与称呼</span><b>' + esc(s.badge_name || '米崽') + ' · 米崽大家庭</b></div>' +
                    '<div class="id-row"><span>内容特色</span><b>' + esc(s.category) + '</b></div>' +
                    '<div class="id-row"><span>喜欢的女团</span><b>KISS OF LIFE</b></div>' +
                    '<div class="id-row"><span>常驻时段</span><b>' + esc(s.schedule_text || '晚间常驻开播') + '</b></div>' +
                  '</div>' +
                '</div>' +
                '<div class="id-flip-hint">点击名片翻面查看简介 ↻</div>' +
              '</div>' +
              '<div class="id-face id-back" aria-hidden="true">' +
                '<div>' +
                  '<div class="id-lanyard"></div>' +
                  '<div class="id-top-strip"><span>BACK SIDE · 练舞室简介</span><span>ROOM ' + esc(s.room_id) + '</span></div>' +
                  '<p style="margin:14px 0;font-size:13.8px;line-height:1.72">' + esc(s.bio) + '</p>' +
                  '<div class="id-rows">' +
                    '<div class="id-row"><span>已收录作品</span><b>翻跳合集 1 条（4 首）· 亲唱 2 首</b></div>' +
                    '<div class="id-row"><span>来源说明</span><b>粉丝站整理 · 持续核实更新</b></div>' +
                  '</div>' +
                '</div>' +
                '<div class="id-flip-hint">点击翻回正面 ↻</div>' +
              '</div>' +
            '</div>' +
            '<button type="button" class="id-flip-trigger" aria-label="翻转花生米专属名片" aria-pressed="false"></button>' +
          '</div>' +
          '<div class="dossier-grid">' +
            persona.map((p, idx) =>
              '<article class="dossier-card">' +
                '<span class="dossier-tab">' + (p.fromUser ? ('粉丝补充 · @' + esc(p.author)) : esc(p.sourceLabel || ('站方整理 0' + (idx + 1)))) + '</span>' +
                '<div><h3>' + esc(p.title) + '</h3><p style="margin-top:8px">' + esc(p.desc) + '</p></div>' +
                (p.quote ? '<div class="dossier-quote">' + esc(p.quote) + '</div>' : '') +
              '</article>'
            ).join('') +
          '</div>' +
        '</div>';
    } else if (part === 'live') {
      bodyHtml = '<div id="hmLiveJournalHost">' + renderLiveJournalHtml() + '</div>';
    } else if (part === 'story') {
      bodyHtml =
        '<div class="story-grid">' +
          chapters.map(ch =>
            '<article class="story-card">' +
              '<div class="story-top"><span>' + esc(ch.kicker || 'CHAPTER') + '</span><span>' + esc(ch.dateLabel || '已核实') + '</span></div>' +
              '<h3>' + esc(ch.title) + '</h3>' +
              '<p>' + esc(ch.desc) + '</p>' +
              '<div class="story-foot">' +
                '<span>' + esc(ch.source || '站内作品与公开记录整理') + '</span>' +
                (ch.link ? '<a href="' + esc(ch.link) + '">' + esc(ch.linkText || '去看看 →') + '</a>' : '') +
              '</div>' +
            '</article>'
          ).join('') +
          customMilestones.map(ms =>
            '<article class="story-card">' +
              '<div class="story-top"><span>' + esc(ms.year || 'MILESTONE') + '</span><span>' + esc(ms.date || '站长记录') + '</span></div>' +
              '<h3>' + esc(ms.title) + '</h3>' +
              '<p>' + esc(ms.desc) + '</p>' +
              '<div class="story-foot"><span>来源：站长后台维护</span><span>' + esc(ms.stamp || 'MARK') + '</span></div>' +
            '</article>'
          ).join('') +
        '</div>';
    } else {
      bodyHtml =
        '<div class="lex-tools">' +
          '<input class="lex-search" aria-label="检索直播间黑话" id="hmMemeSearch" type="search" value="' + esc(ui.memeQ) + '" placeholder="检索直播间黑话与出处：试试搜 3500 / 流口水 / 米崽…">' +
          cats.map(c => '<button type="button" class="lex-pill' + (ui.memeCat === c ? ' is-on' : '') + '" data-hm-mcat="' + esc(c) + '">' + (c === 'all' ? '全部' : esc(c)) + '</button>').join('') +
        '</div>' +
        '<div id="lexGridHost">' + renderLexGridHtml(d) + '</div>';
    }

    return '<div class="pg-wrap">' +
      '<div class="pg-head pg-head-light">' +
        '<div><span class="pg-kicker">MI MI MI · 米米米米米</span><h2 class="pg-title">花生米档案、直播日志与名梗出处</h2></div>' +
        '<span class="pg-meta">标注出处 · 真实更新</span>' +
      '</div>' +
      tabsHtml +
      bodyHtml +
    '</div>';
  }

  function renderWorksArchiveHtml(d) {
    const allWorks = getCuratedWorks(d);
    const q = String(ui.workQ || '').trim().toLowerCase();
    const filter = ui.workFilter || 'all';
    const filtered = allWorks.filter(w => {
      if (filter !== 'all' && w.type !== filter) return false;
      if (!q) return true;
      const hay = [w.title, w.originalTitle, w.mood, w.typeLabel, ...(w.aliases || [])].join(' ').toLowerCase();
      return hay.includes(q);
    });
    const active = allWorks.find(w => w.id === ui.workId) || filtered[0] || allWorks[0];
    const activeIdx = Math.max(0, allWorks.findIndex(w => w.id === active?.id));
    const pubNotes = (Array.isArray(d.notes) ? d.notes : []).filter(n => !isInternalNote(n));
    const relatedNotes = active ? pubNotes.filter(n => matchWorksInNote(n, [active]).length > 0).slice(0, 3) : [];
    const danceCount = allWorks.filter(w => w.type === 'dance').length;
    const vocalCount = allWorks.filter(w => w.type === 'vocal').length;
    const momentCount = allWorks.filter(w => w.type === 'moment').length;

    const trackListItems = filtered.length
      ? filtered.map(w => {
          const ord = String(allWorks.indexOf(w) + 1).padStart(2, '0');
          const isOn = active && w.id === active.id;
          return '<button type="button" class="work-track-item' + (isOn ? ' is-active' : '') + '" data-select-work="' + esc(w.id) + '">' +
            '<span class="wti-num">' + ord + '</span>' +
            '<img class="wti-ico" src="' + esc(w.icon || w.cover) + '" alt="" loading="lazy" decoding="async">' +
            '<span class="wti-meta"><strong>' + esc(w.title) + '</strong><span>' + esc(w.originalTitle && w.originalTitle !== w.title ? (w.originalTitle + ' · ' + w.mood) : (w.typeLabel + ' · ' + w.mood)) + '</span></span>' +
            '<span class="wti-dot">' + (isOn ? '●' : '›') + '</span>' +
          '</button>';
        }).join('')
      : '<div class="plush-empty" style="padding:20px"><p>没有找到匹配的曲目或片段。</p><button type="button" class="pg-btn is-solid" data-reset-work-filter>查看全部作品</button></div>';

    const unknownNotice = ui.workUnknown
      ? '<div class="wall-notice-tip">未找到编号为「' + esc(ui.workUnknown) + '」的作品，已为你打开第一支推荐作品。</div>'
      : '';

    return unknownNotice +
      '<div class="works-layout">' +
        '<div class="work-detail-col">' +
          (active
            ? '<article class="work-detail-card">' +
                '<div class="work-cover-box">' +
                  '<img src="' + esc(active.cover) + '" alt="' + esc(active.title) + '" data-fallback="/stars/huashengmi/assets/dance-small.webp">' +
                  '<span class="work-cover-badge">' + esc(active.typeLabel) + ' · ' + esc(active.mood) + '</span>' +
                '</div>' +
                '<div class="work-track-no">TRACK ' + String(activeIdx + 1).padStart(2, '0') + ' / ' + String(allWorks.length).padStart(2, '0') + '</div>' +
                '<div class="work-title-row">' +
                  '<h3>' + esc(active.title) + '</h3>' +
                  (active.originalTitle && active.originalTitle !== active.title ? '<span class="work-orig-title">' + esc(active.originalTitle) + '</span>' : '') +
                '</div>' +
                '<div class="work-source-meta">' + esc(active.sourceLabel) + (active.type === 'dance' ? '（舞蹈合集 1 条 · 共收录 ' + danceCount + ' 首曲目）' : '') + '</div>' +
                '<p class="work-curator-note">' + esc(active.curatorNote) + '</p>' +
                '<div class="work-prompt-box"><span>写信引子</span>' + esc(active.letterPrompt) + '</div>' +
                '<div class="work-actions">' +
                  '<a class="pg-btn is-solid" href="' + esc(active.url) + '" target="_blank" rel="noopener noreferrer">' + esc(active.actionLabel || '去看原片') + ' ↗</a>' +
                  '<a class="pg-btn" href="#/wall?write=' + esc(active.id) + '">' + (active.type === 'vocal' ? '写给这首歌' : (active.type === 'dance' ? '写给这支舞' : '写下你的感受')) + '</a>' +
                  '<button type="button" class="pg-btn" data-open-encore="' + esc(active.id) + '">编进今晚的返场</button>' +
                '</div>' +
              '</article>' +
              '<section class="work-letters-card">' +
                '<div class="work-letters-head">' +
                  '<h4>近期提到《' + esc(active.title) + '》的来信</h4>' +
                  '<a class="dn-link" style="margin:0;font-size:13px" href="#/wall?work=' + esc(active.id) + '">去邮局读信 →</a>' +
                '</div>' +
                (relatedNotes.length
                  ? '<div class="work-letters-list">' + relatedNotes.map(n =>
                      '<div class="work-letter-snippet">' +
                        '<div>' + esc(n.content) + '</div>' +
                        '<footer><span>@' + esc(n.nick) + '</span><span>' + Number(n.likes || 0) + ' 赞</span></footer>' +
                      '</div>'
                    ).join('') + '</div>'
                  : '<p class="pg-meta" style="margin:0">近期来信里还没有提到《' + esc(active.title) + '》，你可以成为第一个写下回忆的米崽。</p>') +
              '</section>'
            : '') +
        '</div>' +
        '<aside class="work-tracklist-card" id="worksTracklist" aria-label="作品目录">' +
          '<div class="work-tracklist-head">' +
            '<h4>作品目录</h4>' +
            '<span class="work-tracklist-count">翻跳 ' + danceCount + ' · 亲唱 ' + vocalCount + (momentCount ? (' · 名场面 ' + momentCount) : '') + '</span>' +
          '</div>' +
          '<input class="work-search-inp" id="hmWorkSearch" type="search" value="' + esc(ui.workQ) + '" placeholder="搜曲名，如 恋爱的条件 / Best Part…" aria-label="搜索作品">' +
          '<div class="work-filter-pills" role="group" aria-label="按类型筛选作品">' +
            '<button type="button" class="' + (filter === 'all' ? 'is-on' : '') + '" data-work-filter="all">全部</button>' +
            '<button type="button" class="' + (filter === 'dance' ? 'is-on' : '') + '" data-work-filter="dance">翻跳</button>' +
            '<button type="button" class="' + (filter === 'vocal' ? 'is-on' : '') + '" data-work-filter="vocal">亲唱</button>' +
            (momentCount ? '<button type="button" class="' + (filter === 'moment' ? 'is-on' : '') + '" data-work-filter="moment">直播名场面</button>' : '') +
          '</div>' +
          '<div class="work-track-items" id="hmWorkTrackItems">' + trackListItems + '</div>' +
        '</aside>' +
      '</div>';
  }

  function renderClipsPage(d) {
    const rawClips = (Array.isArray(d.clips) ? d.clips : []).filter(c => !isSpecialClip(c));
    const allClips = clipsEngine ? clipsEngine.enrichAll(rawClips, cfg) : rawClips.map(c => ({
      ...c, _cat: 'other', _catMeta: { id: 'other', label: '其他切片', emoji: '' }, _cleanTitle: c.title, _rawTitle: c.title, _dateLabel: ''
    }));
    const fallbackCover = d.star.cover_url || '/stars/huashengmi/cover.jpg';
    const featuredClips = allClips.filter(c => Number(c.featured) === 1).slice(0, 3);
    const plat = ui.clipPlat || 'all';
    const cat = ui.clipCat || 'all';
    const platClips = plat === 'all' ? allClips : allClips.filter(c => c.platform === plat);
    const catCounts = clipsEngine ? clipsEngine.countByCategory(platClips) : { all: platClips.length };
    const danceTimeline = clipsEngine ? clipsEngine.getDancePool(allClips, cfg) : [];
    const distinctDanceUrls = new Set(danceTimeline.map(x => x.url).filter(Boolean)).size;
    const performedSongs = Array.isArray(cfg.performedSongs) && cfg.performedSongs.length ? cfg.performedSongs : FALLBACK_CONFIG.performedSongs;

    const headerHtml =
      '<div class="pg-head pg-head-light">' +
        '<div><span class="pg-kicker">RETRO SCREENING ROOM · 放映室</span><h2 class="pg-title">复古电视放映室与全部切片</h2></div>' +
        '<a class="pg-btn is-solid" href="#/submit?kind=clip">+ 投稿名场面切片</a>' +
      '</div>';

    const channels = [
      {
        label: 'CH 01 · 舞蹈合集 BV1fWU3zKE16',
        tag: '练舞室舞蹈合集（1 条合集 · 收录 ' + performedSongs.length + ' 首曲目）',
        title: cfg.danceVideoTitle || FALLBACK_CONFIG.danceVideoTitle,
        desc: cfg.danceVideoSubtitle || FALLBACK_CONFIG.danceVideoSubtitle,
        url: safeUrl(cfg.danceVideoUrl) || FALLBACK_CONFIG.danceVideoUrl,
        songs: performedSongs
      }
    ].concat(featuredClips.map((c, idx) => ({
      label: `CH 0${idx + 2} · 管理员精选`,
      tag: '管理员置顶精选 · ' + (c.platform || 'B站'),
      title: c._cleanTitle || c.title,
      desc: c.description || ('由 @' + (c.author_nick || 'UP主') + ' 分享的精选高光切片。'),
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
    const cats = clipsEngine ? clipsEngine.CATEGORIES : [{ id: 'all', label: '全部切片', emoji: '' }];

    return '<div class="pg-wrap">' +
      headerHtml +
      '<section class="crt-tv-shell" aria-label="花生米复古粉色小电视放映机">' +
        '<div class="crt-screen">' +
          '<div>' +
            '<span class="crt-ch-tag">' + esc(activeCh.tag) + '</span>' +
            '<h3 style="margin-top:10px">' + esc(activeCh.title) + '</h3>' +
            '<p style="margin-top:6px">' + esc(activeCh.desc) + '</p>' +
          '</div>' +
          '<div class="crt-acts">' +
            '<a class="pg-btn is-solid" href="' + esc(activeCh.url) + '" target="_blank" rel="noopener noreferrer">前往原片 ↗</a>' +
            (distinctDanceUrls >= 3 ? '<button type="button" class="pg-btn" data-random-dance>随机看一支舞</button>' : '') +
            '<button type="button" class="pg-btn" data-open-tier>今晚的返场与排榜</button>' +
          '</div>' +
        '</div>' +
        '<div class="crt-panel">' +
          '<div class="crt-knobs" aria-hidden="true"><i></i><i></i></div>' +
          '<div class="crt-ch-list">' +
            channels.map((ch, idx) => '<button type="button" class="crt-ch-btn' + (idx === chIdx ? ' is-on' : '') + '" data-tv-ch="' + idx + '">' + esc(ch.label) + '</button>').join('') +
          '</div>' +
          '<div style="font-size:11.5px;text-align:center;opacity:.85">精选切片频道切换</div>' +
        '</div>' +
      '</section>' +

      '<section class="stage-timeline-sec" aria-label="花生米翻跳舞台列表">' +
        '<div class="pg-head pg-head-light">' +
          '<div><span class="pg-kicker">STAGE CHRONICLE · 舞台记忆</span><h2 class="pg-title">翻跳舞台收录（' + danceTimeline.length + ' 条）</h2></div>' +
          '<button type="button" class="pg-btn is-solid" data-open-tier>编排今晚的返场</button>' +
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
                '<span>' + esc(st.tag || (st.playCount ? fmtPlay(st.playCount) : '点击去 B 站观看 ↗')) + '</span>' +
              '</div>' +
            '</a>'
          ).join('') +
        '</div>' +
      '</section>' +

      '<section class="pg-wrap" style="gap:14px">' +
        '<div class="pg-head pg-head-light">' +
          '<div><span class="pg-kicker">VHS ARCHIVE · 切片库</span><h2 class="pg-title">全部切片（' + filtered.length + ' / ' + allClips.length + ' 条）</h2></div>' +
          '<a class="pg-btn is-solid" href="#/submit?kind=clip">+ 投稿名场面切片</a>' +
        '</div>' +
        '<div class="hm-cat-bar" role="group" aria-label="按内容主题筛选">' +
          cats.map(ct => '<button type="button" class="lex-pill' + (cat === ct.id ? ' is-on' : '') + '" data-hm-ccat="' + esc(ct.id) + '">' + esc(ct.label) + ' <em>' + (catCounts[ct.id] || 0) + '</em></button>').join('') +
        '</div>' +
        '<div class="hm-clips-toolbar">' +
          '<div style="display:flex;gap:7px;flex-wrap:wrap">' +
            plats.map(p => '<button type="button" class="lex-pill' + (plat === p[0] ? ' is-on' : '') + '" data-sm-cplat="' + p[0] + '">' + p[1] + '</button>').join('') +
          '</div>' +
          '<div class="hm-sort-group">' +
            '<button type="button" class="hm-sort-btn' + (ui.clipSort === 'latest' ? ' is-on' : '') + '" data-hm-csort="latest">最新上架</button>' +
            '<button type="button" class="hm-sort-btn' + (ui.clipSort === 'hot' ? ' is-on' : '') + '" data-hm-csort="hot">最热播放</button>' +
          '</div>' +
        '</div>' +

        (visible.length ? '<div class="vhs-grid">' + visible.map(c => {
          const isLocal = safeUrl(c.url, true) && /\.(?:mp4|webm)(?:\?|$)/i.test(c.url || '');
          const catBadge = '<span class="vhs-cat-tag">' + esc(c._catMeta?.label || '切片') + '</span>';
          if (isLocal) {
            return '<article class="vhs-card"><div class="vhs-thumb"><video controls playsinline preload="metadata"' + (c.cover_url ? ' poster="' + esc(c.cover_url) + '"' : '') + ' src="' + esc(c.url) + '"></video>' + catBadge + '</div><div class="vhs-body"><div class="vhs-title" title="' + esc(c._rawTitle) + '">' + esc(c._cleanTitle) + '</div><div class="vhs-foot"><span>@' + esc(c.author_nick || '水友') + '</span><a href="' + esc(c.url) + '" download>下载</a></div></div></article>';
          }
          return '<article class="vhs-card">' +
            '<a class="vhs-thumb" href="' + esc(c.url) + '" target="_blank" rel="noopener noreferrer">' +
              '<img src="' + esc(c.cover_url || fallbackCover) + '" data-fallback="' + esc(fallbackCover) + '" alt="' + esc(c._cleanTitle) + '" loading="lazy">' +
              catBadge +
              (Number(c.featured) === 1 ? '<span class="vhs-feat-ribbon">精选</span>' : '') +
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
        '<div><span class="pg-kicker">POLAROID GALLERY · 星光拍立得馆</span><h2 class="pg-title">花生米拍立得与二创画廊</h2></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button type="button" class="pg-btn is-solid" data-open-diy>打开拍立得工坊</button><button type="button" class="pg-btn" data-open-cards>打开小卡收藏册</button></div>' +
      '</div>' +
      '<div class="polaroid-rule-banner">拍立得墙与表情包点赞会自动同步到星光小卡收藏册评级（UR / SSR / SR），所有收藏仅保存在当前浏览器。</div>' +
      '<div class="hm-clips-toolbar">' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          tabs.map(t => '<button type="button" class="lex-pill' + (gf === t[0] ? ' is-on' : '') + '" data-sm-gfilt="' + t[0] + '">' + t[1] + '</button>').join('') +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
          '<div class="hm-sort-group" role="group" aria-label="拍立得排序">' +
            '<button type="button" class="hm-sort-btn' + (galSort === 'hot' ? ' is-on' : '') + '" data-hm-gsort="hot" aria-pressed="' + (galSort === 'hot') + '">最热点赞</button>' +
            '<button type="button" class="hm-sort-btn' + (galSort === 'latest' ? ' is-on' : '') + '" data-hm-gsort="latest" aria-pressed="' + (galSort === 'latest') + '">最新上架</button>' +
          '</div>' +
          '<a class="pg-btn is-cta" href="#/submit?kind=gallery">+ 投稿美图与二创</a>' +
        '</div>' +
      '</div>' +
      '<div class="corkboard">' +
        (list.length ? '<div class="polaroid-grid">' + list.map((g, idx) => {
          const rTag = rarityMap.get(String(g.id)) || 'SR';
          const imgSrc = g.preview_url || g.thumb_url || g.image_url;
          const fbChain = [...new Set([g.thumb_url, g.image_url, '/stars/huashengmi/assets/pet-peanut.webp'].filter(u => u && u !== imgSrc))];
          return '<article class="polaroid-card" style="--rot:' + rots[idx % rots.length] + '">' +
            '<span class="polaroid-rarity-tag r-' + esc(rTag) + '">小卡 ' + esc(rTag) + '</span>' +
            '<img src="' + esc(imgSrc) + '" data-fallbacks="' + esc(fbChain.join('|')) + '" alt="' + esc(g.title) + '" data-sm-lb="' + esc(g.id) + '" loading="lazy" decoding="async">' +
            '<div class="polaroid-cap"><div><strong>' + esc(g.title) + '</strong><span>@' + esc(g.author_nick || '水友分享') + verifiedBadge(g.member_verified) + '</span></div></div>' +
            '<div class="polaroid-acts">' +
              '<button type="button" class="polaroid-like-btn' + (visitLikedPhotos.has(String(g.id)) ? ' is-liked' : '') + '" data-hm-glike="' + esc(g.id) + '" title="' + (visitLikedPhotos.has(String(g.id)) ? '本次访问已给这张照片点过赞' : '给这张照片点赞') + '">♥ ' + g.likes + (visitLikedPhotos.has(String(g.id)) ? ' 已赞' : ' 赞') + '</button>' +
              '<a class="polaroid-dl" href="' + esc(g.image_url) + '" download data-sm-dl="' + esc(g.id) + '">原图 ↓</a>' +
            '</div>' +
          '</article>';
        }).join('') + '</div>' : '<div class="plush-empty"><img src="/stars/huashengmi/assets/pet-puppy.webp" alt=""><h3>星光拍立得馆正在等第一张作品</h3><p>打开拍立得工坊制作纪念卡，或投稿美图分享给更多米崽。</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="pg-btn is-solid" data-open-diy>打开拍立得工坊</button><a class="pg-btn" href="#/submit?kind=gallery">+ 上传作品</a></div></div>') +
      '</div>' +

      '<section class="sticker-pouch" id="smStickersSec">' +
        '<div class="pg-head" style="margin-bottom:10px">' +
          '<div><span class="pg-kicker">STICKER POUCH</span><h2 class="pg-title">表情包贴纸袋</h2></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
            '<div class="hm-sort-group" role="group" aria-label="表情包排序">' +
              '<button type="button" class="hm-sort-btn' + (stickerSort === 'hot' ? ' is-on' : '') + '" data-hm-ssort="hot" aria-pressed="' + (stickerSort === 'hot') + '">最热点赞</button>' +
              '<button type="button" class="hm-sort-btn' + (stickerSort === 'latest' ? ' is-on' : '') + '" data-hm-ssort="latest" aria-pressed="' + (stickerSort === 'latest') + '">最新上架</button>' +
            '</div>' +
            '<button type="button" class="pg-btn" data-open-diy>去工坊贴图</button>' +
            '<a class="pg-btn is-solid" href="#/submit?kind=sticker">+ 投递表情包</a>' +
          '</div>' +
        '</div>' +
        (stickers.length ? '<div class="sticker-grid">' + stickers.map(g => {
          const srTag = stickerRarityMap.get(String(g.id)) || 'SR';
          const liked = visitLikedPhotos.has(String(g.id));
          const stkSrc = g.thumb_url || g.preview_url || g.image_url;
          const stkFbChain = [...new Set([g.preview_url, g.image_url, '/stars/huashengmi/assets/pet-peanut.webp'].filter(u => u && u !== stkSrc))];
          return '<article class="sticker-item">' +
            '<span class="sticker-rarity-tag r-' + esc(srTag) + '">小卡 ' + esc(srTag) + '</span>' +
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

  function readWallDraft() {
    try {
      const saved = profile ? profile.read('wall_draft', null) : JSON.parse(sessionStorage.getItem('hm_wall_draft_v1') || 'null');
      if (saved && typeof saved === 'object') {
        return {
          nick: String(saved.nick || ''),
          content: String(saved.content || ''),
          workId: String(saved.workId || '')
        };
      }
    } catch {}
    return { nick: '', content: '', workId: '' };
  }

  function writeWallDraft(draft) {
    const clean = {
      nick: String(draft?.nick || '').slice(0, 24),
      content: String(draft?.content || '').slice(0, 240),
      workId: String(draft?.workId || '')
    };
    try {
      if (profile) profile.write('wall_draft', clean);
      else sessionStorage.setItem('hm_wall_draft_v1', JSON.stringify(clean));
    } catch {}
  }

  function clearWallDraft() {
    writeWallDraft({ nick: '', content: '', workId: '' });
  }

  function formatLetterDate(n) {
    const ms = itemTime(n);
    if (!ms) return '';
    try {
      const parts = new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
      }).formatToParts(new Date(ms));
      const get = t => parts.find(p => p.type === t)?.value || '';
      return `${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
    } catch { return ''; }
  }

  function letterWeekLabel(n) {
    const ms = itemTime(n);
    if (!ms) return '近期来信';
    const diffDays = Math.floor((Date.now() - ms) / 86400000);
    if (diffDays <= 7) return '近 7 天来信';
    if (diffDays <= 14) return '上一周来信';
    return '更早的近期来信';
  }

  function renderLetterCommentsHtml(note, commentsMap) {
    const noteId = String(note.id);
    const list = (commentsMap.get(noteId) || []).slice();
    const sortMode = ui.wallCommentSort[noteId] === 'latest' ? 'latest' : 'hot';
    if (sortMode === 'latest') {
      list.sort((a, b) => (itemTime(b) - itemTime(a)) || (itemIdNum(b) - itemIdNum(a)));
    } else {
      list.sort((a, b) => ((Number(b.likes) || 0) - (Number(a.likes) || 0)) || (itemTime(b) - itemTime(a)) || (itemIdNum(b) - itemIdNum(a)));
    }
    const defaultNick = profile?.getState?.().loggedIn ? profile.getState().shortLabel : '';
    return '<div class="letter-comments-box" data-cmt-box="' + esc(noteId) + '">' +
      '<div class="lc-head">' +
        '<span>评论（' + list.length + ' 条）</span>' +
        '<div class="lc-sort" role="group" aria-label="评论排序">' +
          '<button type="button" class="' + (sortMode === 'hot' ? 'is-on' : '') + '" data-cmt-sort="hot" data-cmt-parent="' + esc(noteId) + '">热门评论</button>' +
          '<button type="button" class="' + (sortMode === 'latest' ? 'is-on' : '') + '" data-cmt-sort="latest" data-cmt-parent="' + esc(noteId) + '">最新评论</button>' +
        '</div>' +
      '</div>' +
      (list.length
        ? '<div class="lc-list">' + list.map(cm => {
            const cmNick = ui.wallHideSign ? '一位米崽' : ('@' + String(cm.nick || '米崽'));
            const cmDate = formatLetterDate(cm);
            return '<div class="lc-item">' +
              '<div class="lc-item-txt">' + esc(cm.body) + '</div>' +
              '<div class="lc-item-foot">' +
                '<span>' + esc(cmNick) + (ui.wallHideSign ? '' : verifiedBadge(cm.member_verified, '✓ 认证')) + (cmDate ? (' · ' + esc(cmDate)) : '') + '</span>' +
                '<button type="button" class="paw-like" style="padding:2px 8px;font-size:11.5px" data-hm-wlike="' + esc(cm.id) + '"' + (visitLikedNotes.has(String(cm.id)) ? ' disabled' : '') + '>♥ ' + Number(cm.likes || 0).toLocaleString('zh-CN') + '</button>' +
              '</div>' +
            '</div>';
          }).join('') + '</div>'
        : '<p class="lc-empty">还没有人回复这封信，写下第一条同频评论吧。</p>') +
      '<form class="lc-form" data-hm-comment-form="' + esc(noteId) + '" data-target-nick="' + esc(String(note.nick || '米崽').replace(/\s+/g, '').slice(0, 18)) + '">' +
        '<div class="lc-form-row">' +
          '<input type="text" name="nick" required maxlength="20" value="' + esc(defaultNick) + '" placeholder="你的昵称" aria-label="评论昵称">' +
          '<input type="text" name="body" required minlength="1" maxlength="180" placeholder="回复这封信（公开展示，最多 180 字）…" aria-label="评论内容">' +
          '<button type="submit">回复</button>' +
        '</div>' +
      '</form>' +
    '</div>';
  }

  function renderLetterCard(n, idx, commentsMap, { readMode = false } = {}) {
    const noteId = String(n.id);
    const cmts = commentsMap.get(noteId) || [];
    const cmtOpen = readMode ? Boolean(ui.wallOpenComments[noteId] ?? cmts.length > 0) : Boolean(ui.wallOpenComments[noteId]);
    const displayNick = ui.wallHideSign ? '一位米崽' : ('@' + String(n.nick || '米崽'));
    const dateStr = formatLetterDate(n);
    const isSent = ui.wallJustSentId && noteId === String(ui.wallJustSentId);
    const cls = readMode
      ? ('wall-read-card' + (isSent ? ' is-just-sent' : ''))
      : ('letter-card letter-tint-' + (idx % 3) + (isSent ? ' is-just-sent' : ''));
    return '<article class="' + cls + '" data-note-id="' + esc(noteId) + '">' +
      (n.pinned ? '<div class="letter-pin">置顶来信</div>' : '') +
      '<div class="letter-txt">' + esc(n.content) + '</div>' +
      '<div class="letter-foot">' +
        '<span>' + esc(displayNick) + (ui.wallHideSign ? '' : verifiedBadge(n.member_verified, '✓ 虎牙认证')) + (dateStr ? (' · ' + esc(dateStr)) : '') + '</span>' +
        '<div class="letter-foot-acts">' +
          '<button type="button" class="letter-cmt-btn' + (cmtOpen ? ' is-open' : '') + '" data-cmt-toggle="' + esc(noteId) + '" aria-expanded="' + cmtOpen + '">评论' + (cmts.length ? (' ' + cmts.length) : '') + '</button>' +
          '<button type="button" class="paw-like" data-hm-wlike="' + esc(noteId) + '"' + (visitLikedNotes.has(noteId) ? ' disabled' : '') + '>♥ ' + Number(n.likes || 0).toLocaleString('zh-CN') + '</button>' +
        '</div>' +
      '</div>' +
      (cmtOpen ? renderLetterCommentsHtml(n, commentsMap) : '') +
    '</article>';
  }

  function renderWallLettersSection(d) {
    const wallSort = ui.wallSort === 'latest' ? 'latest' : 'hot';
    const rawNotes = Array.isArray(d.notes) ? d.notes : [];
    const commentsMap = groupCommentsByParent(rawNotes);
    const allPub = rawNotes.filter(n => !isInternalNote(n));

    const refreshWarn = ui.wallRefreshFailed
      ? '<div class="wall-notice-tip" style="display:flex;justify-content:space-between;align-items:center;gap:10px">' +
          '<span>你的来信已成功寄出，但刷新列表时遇到网络波动，请点击刷新查看（无需重复寄信）。</span>' +
          '<button type="button" class="pg-btn is-solid" data-wall-refresh>刷新列表</button>' +
        '</div>'
      : '';

    if (ui.wallView === 'read') {
      // 安静读信：一封一封读，严格按点赞数从高到低排序
      const ordered = allPub.slice().sort((a, b) =>
        ((Number(b.likes) || 0) - (Number(a.likes) || 0)) ||
        ((Number(b.pinned) || 0) - (Number(a.pinned) || 0)) ||
        (itemTime(b) - itemTime(a)) ||
        (itemIdNum(b) - itemIdNum(a))
      );
      const total = ordered.length;
      if (!total) {
        return refreshWarn + '<div class="plush-empty"><h3>暂时还没有来信可读</h3><button type="button" class="pg-btn is-solid" data-wall-toggle-read>返回米崽来信</button></div>';
      }
      const curIdx = Math.max(0, Math.min(total - 1, Number(ui.wallReadIdx) || 0));
      ui.wallReadIdx = curIdx;
      const curNote = ordered[curIdx];

      return refreshWarn +
        '<div class="wall-read-stage">' +
          '<div class="wall-read-meta">' +
            '<span>安静读信 · 按点赞数由高到低逐封阅读</span>' +
            '<label class="wall-hide-sign" style="color:#fff8ee"><input type="checkbox" id="hmWallHideSign"' + (ui.wallHideSign ? ' checked' : '') + '> 隐藏署名</label>' +
          '</div>' +
          renderLetterCard(curNote, 0, commentsMap, { readMode: true }) +
          '<div class="wall-read-nav">' +
            '<button type="button" class="pg-btn" data-wall-read-prev' + (curIdx <= 0 ? ' disabled' : '') + '>← 上一封</button>' +
            '<span class="wall-read-progress">第 ' + (curIdx + 1) + ' / ' + total + ' 封</span>' +
            '<button type="button" class="pg-btn is-solid" data-wall-read-next' + (curIdx >= total - 1 ? ' disabled' : '') + '>下一封 →</button>' +
          '</div>' +
        '</div>';
    }

    const sorted = allPub.slice();
    if (wallSort === 'latest') {
      sorted.sort((a, b) => ((Number(b.pinned) || 0) - (Number(a.pinned) || 0)) || (itemTime(b) - itemTime(a)) || (itemIdNum(b) - itemIdNum(a)));
    } else {
      sorted.sort((a, b) => ((Number(b.pinned) || 0) - (Number(a.pinned) || 0)) || ((Number(b.likes) || 0) - (Number(a.likes) || 0)) || (itemTime(b) - itemTime(a)) || (itemIdNum(b) - itemIdNum(a)));
    }

    const toolbarHtml =
      '<div class="wall-bar">' +
        '<div class="wall-bar-left">' +
          '<div class="hm-sort-group" role="group" aria-label="来信排序">' +
            '<button type="button" class="hm-sort-btn' + (wallSort === 'hot' ? ' is-on' : '') + '" data-hm-wsort="hot" aria-pressed="' + (wallSort === 'hot') + '">热门来信</button>' +
            '<button type="button" class="hm-sort-btn' + (wallSort === 'latest' ? ' is-on' : '') + '" data-hm-wsort="latest" aria-pressed="' + (wallSort === 'latest') + '">最新来信</button>' +
          '</div>' +
          '<label class="wall-hide-sign"><input type="checkbox" id="hmWallHideSign"' + (ui.wallHideSign ? ' checked' : '') + '> 隐藏署名</label>' +
        '</div>' +
        '<div class="wall-bar-right">' +
          '<span class="pg-meta">共 ' + sorted.length + ' 封米崽来信 · ' + (wallSort === 'hot' ? '按点赞数由高到低' : '按寄出时间由新到旧') + '</span>' +
          '<button type="button" class="pg-btn" data-wall-toggle-read>安静读信</button>' +
        '</div>' +
      '</div>';

    const colCount = wallColCount();
    const cols = Array.from({ length: colCount }, () => []);
    sorted.forEach((n, idx) => cols[idx % colCount].push(renderLetterCard(n, idx, commentsMap)));

    return refreshWarn + toolbarHtml +
      (sorted.length
        ? '<div class="post-letters" data-cols="' + colCount + '">' + cols.map(items => '<div class="post-letters-col">' + items.join('') + '</div>').join('') + '</div>'
        : '<div class="plush-empty"><img src="/stars/huashengmi/assets/pet-puppy.webp" alt=""><h3>米崽来信邮局等你寄出第一封信</h3></div>');
  }

  function renderWallComposeHtml(d) {
    if (ui.wallView === 'read') return '';
    const worksList = getCuratedWorks(d);
    const workObj = ui.wallComposeWork ? worksList.find(w => w.id === ui.wallComposeWork) : null;
    const draft = readWallDraft();
    const defaultNick = draft.nick || (profile?.getState?.().loggedIn ? profile.getState().shortLabel : '');
    const contentVal = draft.content;

    const previewHtml = ui.wallPreviewing
      ? '<div class="wall-preview-card">' +
          '<h4>发前预览（确认无误再寄出）</h4>' +
          '<div class="letter-txt">' + esc(contentVal || '（正文为空）') + '</div>' +
          '<div class="letter-foot"><span>@' + esc(defaultNick || '未填署名') + '</span><span>公开展示</span></div>' +
          '<div class="wall-notice-tip">署名和正文会公开展示，也可能在首页飘过。请勿填写私人联系方式。</div>' +
          '<div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap">' +
            '<button type="button" class="pg-btn" data-wall-edit-back>返回修改</button>' +
            '<button type="submit" class="pg-btn is-solid">确认寄出这封信</button>' +
          '</div>' +
        '</div>'
      : '';

    return '<form class="post-envelope" id="hmWallForm" method="post">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
        '<strong style="font-size:15px">写给花生米的一封公开来信</strong>' +
        '<span class="pg-meta">署名和正文会公开展示，请勿填写私人联系方式</span>' +
      '</div>' +
      (workObj
        ? '<div class="wall-prompt-banner" style="margin-top:10px">' +
            '<div><strong>关于《' + esc(workObj.title) + '》：</strong>' + esc(workObj.letterPrompt) + '</div>' +
          '</div>'
        : '') +
      '<div class="post-form-grid"' + (ui.wallPreviewing ? ' hidden' : '') + '>' +
        '<input class="post-inp" aria-label="米崽昵称" name="nick" required maxlength="24" value="' + esc(defaultNick) + '" placeholder="寄信米崽的昵称（必填，已登录虎牙认证账号将自动附带认证标识）">' +
        '<textarea class="post-ta" aria-label="应援信内容" name="content" required minlength="2" maxlength="240" placeholder="写下想对花生米说的话（2–240 字，寄出后同步贴上米崽来信墙）…">' + esc(contentVal) + '</textarea>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
          '<span class="pg-meta" id="hmWallCharCount">' + Array.from(contentVal).length + ' / 240 字</span>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<button type="button" class="pg-btn" data-wall-preview>预览来信</button>' +
            '<button type="submit" class="pg-btn is-solid">寄出应援信</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      previewHtml +
    '</form>';
  }

  function renderWallPage(d) {
    const notes = (Array.isArray(d.notes) ? d.notes : []).filter(n => !isInternalNote(n));
    return '<div class="pg-wrap">' +
      '<div class="pg-head pg-head-light">' +
        '<div><span class="pg-kicker">MIZAI POST OFFICE · 米崽来信邮局</span><h2 class="pg-title">给花生米寄一封真实应援信（' + notes.length + ' 封）</h2></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button type="button" class="pg-btn' + (ui.wallView === 'read' ? ' is-solid' : '') + '" data-wall-toggle-read>' + (ui.wallView === 'read' ? '返回来信墙' : '安静读信') + '</button>' +
        '</div>' +
      '</div>' +
      '<div id="hmWallComposeHost">' + renderWallComposeHtml(d) + '</div>' +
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

  const ARCADE_ICONS = {
    encore: '<span class="ac-ico-svg" aria-hidden="true"><svg viewBox="0 0 40 40" fill="none"><rect x="4" y="10" width="32" height="20" rx="5" fill="#fff5d6" stroke="#b3741c" stroke-width="2"/><path d="M13 10v20" stroke="#d99b26" stroke-width="1.6" stroke-dasharray="2.5 2.5"/><circle cx="4" cy="20" r="3" fill="#fffbf5" stroke="#b3741c" stroke-width="1.8"/><circle cx="36" cy="20" r="3" fill="#fffbf5" stroke="#b3741c" stroke-width="1.8"/><path d="M22 25V15.5l8-2V23" stroke="#6b3714" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="19.5" cy="25" r="2.5" fill="#d99b26"/><circle cx="27.5" cy="23" r="2.5" fill="#d99b26"/></svg></span>',
    entry: '<span class="ac-ico-svg" aria-hidden="true"><svg viewBox="0 0 40 40" fill="none"><rect x="5" y="8" width="30" height="24" rx="5" fill="#fff9ea" stroke="#b3741c" stroke-width="2"/><circle cx="14.5" cy="18.5" r="4.5" fill="#ffde79" stroke="#9b6809" stroke-width="1.6"/><path d="M10.5 27c1.2-2.2 2.6-3.2 4-3.2s2.8 1 4 3.2" stroke="#9b6809" stroke-width="1.6" stroke-linecap="round"/><path d="M22.5 15h8M22.5 20h8M22.5 25h5.5" stroke="#6b3714" stroke-width="1.9" stroke-linecap="round"/><circle cx="30" cy="25" r="1.6" fill="#d99b26"/></svg></span>',
    danmu: '<span class="ac-ico-svg" aria-hidden="true"><svg viewBox="0 0 40 40" fill="none"><path d="M7 11a4 4 0 0 1 4-4h18a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H17l-6 4.5V29h0a4 4 0 0 1-4-4V11Z" fill="#fff4d4" stroke="#b3741c" stroke-width="2" stroke-linejoin="round"/><rect x="13" y="19" width="3.5" height="6" rx="1.5" fill="#d99b26"/><rect x="18.5" y="13" width="3.5" height="12" rx="1.5" fill="#8b4219"/><rect x="24" y="16" width="3.5" height="9" rx="1.5" fill="#d99b26"/></svg></span>',
    random: '<span class="ac-ico-svg" aria-hidden="true"><svg viewBox="0 0 40 40" fill="none"><circle cx="20" cy="20" r="13" fill="#fff5d6" stroke="#b3741c" stroke-width="2"/><circle cx="20" cy="20" r="4.2" fill="#ffde79" stroke="#8b4219" stroke-width="1.8"/><circle cx="20" cy="11.5" r="2" fill="#8b4219"/><circle cx="20" cy="28.5" r="2" fill="#8b4219"/><circle cx="11.5" cy="20" r="2" fill="#8b4219"/><circle cx="28.5" cy="20" r="2" fill="#8b4219"/></svg></span>',
    pvz: '<span class="ac-ico-svg" aria-hidden="true"><svg viewBox="0 0 40 40" fill="none"><path d="M20 34V23" stroke="#4f8233" stroke-width="2.4" stroke-linecap="round"/><path d="M20 30c-4.2-.2-6.8-2.3-7.5-5.2 3.4-.3 6 1.4 7.5 5.2Z" fill="#7ab54d" stroke="#45732b" stroke-width="1.5" stroke-linejoin="round"/><path d="M20 29c4-.3 6.5-2.1 7.2-4.8-3.2-.2-5.7 1.3-7.2 4.8Z" fill="#92c962" stroke="#45732b" stroke-width="1.5" stroke-linejoin="round"/><circle cx="20" cy="15.5" r="9.2" fill="#ffde79" stroke="#b87618" stroke-width="1.8"/><circle cx="20" cy="15.5" r="6.2" fill="#fff2c2" stroke="#c78826" stroke-width="1.4"/><circle cx="17.8" cy="15" r="1.15" fill="#4a2611"/><circle cx="22.2" cy="15" r="1.15" fill="#4a2611"/><path d="M18.3 17.6c.9.9 2.5.9 3.4 0" stroke="#4a2611" stroke-width="1.35" stroke-linecap="round"/></svg></span>'
  };

  function renderArcadePage(d) {
    const pubClips = (Array.isArray(d?.clips) ? d.clips : []).filter(c => !isSpecialClip(c));
    const dancePool = clipsEngine ? clipsEngine.getDancePool(clipsEngine.enrichAll(pubClips, cfg), cfg) : [];
    const distinctDanceUrls = new Set(dancePool.map(x => x.url).filter(Boolean)).size;
    const totalVoices = (Array.isArray(cfg.voiceClips) ? cfg.voiceClips.length : 0) +
      (Array.isArray(d?.clips) ? d.clips.filter(c => Number(c.featured) === 1 && isVoiceClip(c)).length : 0);

    return '<div class="pg-wrap">' +
      '<div class="pg-head pg-head-light">' +
        '<div><span class="pg-kicker">PEANUT ARCADE · 练舞室游乐厅</span><h2 class="pg-title">节目单、纪念工坊与游乐厅</h2></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button type="button" class="club-pill is-blue" data-open-dance-pet>桌宠跳舞台</button>' +
          '<button type="button" class="club-pill is-yellow" data-open-dex>桌宠衣橱 <em id="dexBarCount">Lv.--</em></button>' +
        '</div>' +
      '</div>' +

      '<section class="arcade-hub" style="margin-top:0" aria-label="情感纪念与互动">' +
        '<div class="arcade-hub-head">' +
          '<div><span class="wow-kicker">CURATED INTERACTIONS</span><h3>纪念票根、节目单与实时弹幕榜</h3></div>' +
          '<span class="arcade-stats">纯前端保存 · 不涉及付费</span>' +
        '</div>' +
        '<div class="arcade-grid">' +
          '<button type="button" class="arcade-card is-tier" data-open-encore="">' +
            ARCADE_ICONS.encore +
            '<span class="ac-body"><strong>今晚的返场节目单 &amp; 舞台排榜</strong><span>挑选开场、中场、返场三首作品，生成暖纸演出票根或一键转成米崽来信；内置《米的 Yes or Yes》排榜。</span></span>' +
            '<span class="ac-go">编排节目单 →</span>' +
          '</button>' +
          '<button type="button" class="arcade-card is-rand" data-open-entry-card>' +
            ARCADE_ICONS.entry +
            '<span class="ac-body"><strong>我的米崽入坑档案卡</strong><span>自定义头像与专属编号，记录认识她的第一支作品与一句话，生成奶油暖纸纪念卡保存或分享。</span></span>' +
            '<span class="ac-go">生成档案卡 →</span>' +
          '</button>' +
          '<button type="button" class="arcade-card is-danmu" data-open-danmu>' +
            ARCADE_ICONS.danmu +
            '<span class="ac-body"><strong>虎牙弹幕榜单</strong><span>31456621 话痨榜 TOP 5 与弹幕热词榜，支持今日 / 昨日 / 近 7 天 / 近 30 天。</span></span>' +
            '<span class="ac-go">看榜单 →</span>' +
          '</button>' +
          (distinctDanceUrls >= 3
            ? '<button type="button" class="arcade-card is-rand" data-random-dance>' +
                ARCADE_ICONS.random +
                '<span class="ac-body"><strong>随机看一支舞</strong><span>不知道看哪支？随机抽取一支花生米翻跳舞台去 B 站回看。</span></span>' +
                '<span class="ac-go">抽一支 →</span>' +
              '</button>'
            : '') +
        '</div>' +
      '</section>' +

      '<section class="arcade-hub" style="margin-top:0" aria-label="纪念工坊与收藏">' +
        '<div class="arcade-hub-head">' +
          '<div><span class="wow-kicker">WORKSHOP &amp; COLLECTION</span><h3>拍立得工坊与星光小卡收藏册</h3></div>' +
        '</div>' +
        '<div class="wow-grid">' +
          '<button type="button" class="wow-card is-diy" data-open-diy>' +
            '<span class="wow-card-badge">本地导入 · 自由排版</span>' +
            '<span class="wow-card-body">' +
              '<img src="/stars/huashengmi/assets/pet-puppy.webp" width="76" height="76" alt="">' +
              '<span><strong>拍立得与咕卡工坊</strong><span class="wow-desc">内置复古胶片、明信片、演出票根等典雅相框，也支持导入本地照片与贴纸，一键存高清纪念图。</span></span>' +
            '</span>' +
            '<span class="wow-cta">打开拍立得工坊 →</span>' +
          '</button>' +
          '<button type="button" class="wow-card is-holo" data-open-cards>' +
            '<span class="wow-card-badge">本机收藏 · 拍立得联动</span>' +
            '<span class="wow-card-body">' +
              '<img src="/stars/huashengmi/assets/pet-3500.webp" width="76" height="76" alt="">' +
              '<span><strong>星光小卡收藏册</strong><span class="wow-desc">收录练舞室精选纪念卡与拍立得墙粉丝投稿美图；进阶玩法折叠在「更多玩法」内，既有存档全部保留。</span></span>' +
            '</span>' +
            '<span class="wow-cta">打开收藏册 (<em id="cardDockCount">--/--</em>) →</span>' +
          '</button>' +
          (totalVoices >= 3
            ? '<button type="button" class="wow-card is-voice" data-open-voice>' +
                '<span class="wow-card-badge">原声与切片投稿</span>' +
                '<span class="wow-card-body">' +
                  '<img src="/stars/huashengmi/assets/pet-cool.webp" width="76" height="76" alt="">' +
                  '<span><strong>花生米原声语音盒</strong><span class="wow-desc">收录多条原声与精选 B 站语音切片，支持拼句连播。</span></span>' +
                '</span>' +
                '<span class="wow-cta">打开语音盒 →</span>' +
              '</button>'
            : '') +
        '</div>' +
      '</section>' +

      '<section class="arcade-hub" style="margin-top:0" aria-label="休闲小游戏">' +
        '<div class="arcade-hub-head">' +
          '<div><span class="wow-kicker">MINI GAME</span><h3>休闲小游戏</h3></div>' +
          '<span class="arcade-stats">本机按账号保存关卡进度</span>' +
        '</div>' +
        '<div class="arcade-grid">' +
          '<button type="button" class="arcade-card is-pvz" data-open-pvz>' +
            ARCADE_ICONS.pvz +
            '<span class="ac-body"><strong>花生米大战僵尸 · 练舞院守卫记</strong><span>经典庭院塔防 · 3 关演进 · 8 种花生米守卫，支持点选与拖动种植。</span></span>' +
            '<span class="ac-go">开始游戏 →</span>' +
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

  function syncReadingQuiet() {
    const isReading = route === 'archive' || route === 'wall';
    play?.setReadingQuiet?.(isReading);
    if (route !== 'home' && driftLayer) {
      driftLayer.textContent = '';
    }
  }

  function render() {
    home.hidden = route !== 'home';
    document.body.classList.toggle('is-inner', route !== 'home');
    live.hidden = !data || home.hidden;
    renderMessage();
    if (route === 'home') renderArrivalCard();
    if (!data) return;
    renderLive(data.star);
    syncReadingQuiet();
    if (route === 'archive' && ui.archivePart === 'live') ensureLiveJournalLoaded();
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
    const archPartBtn = event.target.closest('[data-arch-part]');
    if (archPartBtn) {
      const nextPart = archPartBtn.dataset.archPart || 'card';
      if (nextPart !== ui.archivePart) {
        ui.archivePart = nextPart;
        history.replaceState(null, '', nextPart === 'card' ? '#/archive' : '#/archive?part=' + nextPart);
        render();
      }
      return;
    }
    const clipsTabBtn = event.target.closest('[data-clips-tab]');
    if (clipsTabBtn) {
      const nextTab = clipsTabBtn.dataset.clipsTab === 'tv' ? 'tv' : 'works';
      if (nextTab !== ui.clipsTab) {
        ui.clipsTab = nextTab;
        render();
      }
      return;
    }
    const workSelBtn = event.target.closest('[data-select-work]');
    if (workSelBtn) {
      ui.workId = workSelBtn.dataset.selectWork || 'love';
      ui.workUnknown = '';
      history.replaceState(null, '', '#/clips?work=' + encodeURIComponent(ui.workId));
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const workFiltBtn = event.target.closest('[data-work-filter]');
    if (workFiltBtn) {
      ui.workFilter = workFiltBtn.dataset.workFilter || 'all';
      render();
      return;
    }
    if (event.target.closest('[data-reset-work-filter]')) {
      ui.workFilter = 'all';
      ui.workQ = '';
      render();
      return;
    }
    if (event.target.closest('[data-jump-tracklist]')) {
      document.getElementById('worksTracklist')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const wallOpenBtn = event.target.closest('[data-wall-open-compose]');
    if (wallOpenBtn) {
      const targetWork = wallOpenBtn.dataset.wallOpenCompose || '';
      if (targetWork) {
        ui.wallComposeOpen = true;
        ui.wallComposeWork = targetWork;
        ui.wallPreviewing = false;
      } else {
        ui.wallComposeOpen = !ui.wallComposeOpen;
        if (!ui.wallComposeOpen) ui.wallPreviewing = false;
      }
      const host = document.getElementById('hmWallComposeHost');
      if (host && data) host.innerHTML = renderWallComposeHtml(data);
      else render();
      return;
    }
    if (event.target.closest('[data-wall-close-compose]')) {
      ui.wallComposeOpen = false;
      ui.wallPreviewing = false;
      const host = document.getElementById('hmWallComposeHost');
      if (host && data) host.innerHTML = renderWallComposeHtml(data);
      return;
    }
    const insertWorkBtn = event.target.closest('[data-wall-insert-work]');
    if (insertWorkBtn) {
      const title = insertWorkBtn.dataset.wallInsertWork || '';
      const ta = document.querySelector('#hmWallForm textarea[name="content"]');
      if (ta && title) {
        const tag = `《${title}》`;
        if (!ta.value.includes(tag)) {
          ta.value = ta.value ? `${tag} ${ta.value}` : `${tag} `;
          ta.dispatchEvent(new Event('input', { bubbles: true }));
        }
        ta.focus();
      }
      return;
    }
    if (event.target.closest('[data-wall-preview]')) {
      const form = document.getElementById('hmWallForm');
      if (form) {
        const nick = String(form.elements.nick?.value || '').trim();
        const content = String(form.elements.content?.value || '').trim();
        if (!nick) { toast('请先填写署名再预览'); form.elements.nick?.focus(); return; }
        if (content.length < 2) { toast('正文至少写 2 个字哦'); form.elements.content?.focus(); return; }
        writeWallDraft({ nick, content, workId: ui.wallComposeWork });
        ui.wallPreviewing = true;
        const host = document.getElementById('hmWallComposeHost');
        if (host && data) host.innerHTML = renderWallComposeHtml(data);
      }
      return;
    }
    if (event.target.closest('[data-wall-edit-back]')) {
      ui.wallPreviewing = false;
      const host = document.getElementById('hmWallComposeHost');
      if (host && data) host.innerHTML = renderWallComposeHtml(data);
      return;
    }
    if (event.target.closest('[data-wall-toggle-read]')) {
      ui.wallView = ui.wallView === 'read' ? 'list' : 'read';
      if (ui.wallView === 'read') ui.wallReadIdx = 0;
      history.replaceState(null, '', ui.wallView === 'read' ? '#/wall?view=read' : '#/wall');
      render();
      return;
    }
    if (event.target.closest('[data-wall-read-prev]')) {
      ui.wallReadIdx = Math.max(0, (Number(ui.wallReadIdx) || 0) - 1);
      const host = document.getElementById('hmWallLettersHost');
      if (host && data) host.innerHTML = renderWallLettersSection(data);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (event.target.closest('[data-wall-read-next]')) {
      ui.wallReadIdx = (Number(ui.wallReadIdx) || 0) + 1;
      const host = document.getElementById('hmWallLettersHost');
      if (host && data) host.innerHTML = renderWallLettersSection(data);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const cmtToggle = event.target.closest('[data-cmt-toggle]');
    if (cmtToggle) {
      const nid = cmtToggle.dataset.cmtToggle;
      if (nid) {
        ui.wallOpenComments[nid] = !ui.wallOpenComments[nid];
        const host = document.getElementById('hmWallLettersHost');
        if (host && data) host.innerHTML = renderWallLettersSection(data);
      }
      return;
    }
    const cmtSort = event.target.closest('[data-cmt-sort]');
    if (cmtSort) {
      const nid = cmtSort.dataset.cmtParent;
      if (nid) {
        ui.wallCommentSort[nid] = cmtSort.dataset.cmtSort === 'latest' ? 'latest' : 'hot';
        const host = document.getElementById('hmWallLettersHost');
        if (host && data) host.innerHTML = renderWallLettersSection(data);
      }
      return;
    }
    if (event.target.closest('[data-wall-refresh]')) {
      ui.wallRefreshFailed = false;
      load({ afterWrite: true });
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
      ui.wallSort = wallSortBtn.dataset.hmWsort === 'hot' ? 'hot' : 'latest';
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
    const commentParentId = form.dataset?.hmCommentForm || '';
    const quick = form.id === 'quickNoteForm';
    const archive = form.id === 'hmArchSubForm';
    const wall = form.id === 'hmWallForm';
    if (!quick && !archive && !wall && !commentParentId && form.id !== 'hmSubmitForm') return;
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
      if (commentParentId) {
        payload.nick = get('nick');
        const body = get('body');
        if (!payload.nick) throw new Error('请填写评论昵称');
        if (!body) throw new Error('请填写评论内容');
        const targetNick = String(form.dataset.targetNick || '米崽').replace(/[\s(（:：]/g, '').slice(0, 18) || '米崽';
        payload.content = `回复 @${targetNick} (#${commentParentId})：${body}`.slice(0, 240);
        if (button) button.textContent = '发送中…';
      } else if (quick || wall || archive) {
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
      if (wall) {
        clearWallDraft();
        ui.wallComposeOpen = false;
        ui.wallPreviewing = false;
        ui.wallJustSentId = result?.id != null ? String(result.id) : '';
        ui.wallRefreshFailed = false;
      }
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
      if (commentParentId) {
        ui.wallOpenComments[commentParentId] = true;
        toast(result.message || '评论已发布！');
        await load({ afterWrite: true });
      } else {
        toast(archive ? '手账已提交，经管理员审核精选后收录到档案。' : (result.message || (result.status === 'approved' ? '已公开寄出！' : '已提交！')));
        if (quick || wall) play?.addXp?.(8);
        if (wall) {
          const ch = document.getElementById('hmWallComposeHost');
          if (ch && data) ch.innerHTML = renderWallComposeHtml(data);
        }
        const okRefresh = await load({ afterWrite: true });
        if (wall && !okRefresh) {
          ui.wallRefreshFailed = true;
          const lh = document.getElementById('hmWallLettersHost');
          if (lh && data) lh.innerHTML = renderWallLettersSection(data);
        }
        if (quick || wall) {
          const note = data?.notes.find(n => String(n.id) === String(result.id));
          if (note && !isInternalNote(note)) spawnRealNoteBubble(note, true);
          if (wall && ui.wallJustSentId) {
            document.querySelector(`[data-note-id="${CSS.escape(ui.wallJustSentId)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }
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
    if (event.target && event.target.id === 'hmWorkSearch' && data) {
      ui.workQ = event.target.value;
      const allWorks = getCuratedWorks(data);
      const q = ui.workQ.trim().toLowerCase();
      const filter = ui.workFilter || 'all';
      const filtered = allWorks.filter(w => {
        if (filter !== 'all' && w.type !== filter) return false;
        if (!q) return true;
        return [w.title, w.originalTitle, w.mood, w.typeLabel, ...(w.aliases || [])].join(' ').toLowerCase().includes(q);
      });
      const host = document.getElementById('hmWorkTrackItems');
      if (host) {
        host.innerHTML = filtered.length
          ? filtered.map(w => {
              const ord = String(allWorks.indexOf(w) + 1).padStart(2, '0');
              const isOn = w.id === ui.workId;
              return '<button type="button" class="work-track-item' + (isOn ? ' is-active' : '') + '" data-select-work="' + esc(w.id) + '">' +
                '<span class="wti-num">' + ord + '</span>' +
                '<img class="wti-ico" src="' + esc(w.icon || w.cover) + '" alt="" loading="lazy" decoding="async">' +
                '<span class="wti-meta"><strong>' + esc(w.title) + '</strong><span>' + esc(w.originalTitle && w.originalTitle !== w.title ? (w.originalTitle + ' · ' + w.mood) : (w.typeLabel + ' · ' + w.mood)) + '</span></span>' +
                '<span class="wti-dot">' + (isOn ? '●' : '›') + '</span>' +
              '</button>';
            }).join('')
          : '<div class="plush-empty" style="padding:20px"><p>没有找到匹配的曲目或片段。</p><button type="button" class="pg-btn is-solid" data-reset-work-filter>查看全部作品</button></div>';
      }
    }
    if (event.target?.closest?.('#hmWallForm')) {
      const f = document.getElementById('hmWallForm');
      if (f) {
        const nick = String(f.elements.nick?.value || '');
        const content = String(f.elements.content?.value || '');
        writeWallDraft({ nick, content, workId: ui.wallComposeWork });
        const cntEl = document.getElementById('hmWallCharCount');
        if (cntEl) cntEl.textContent = Array.from(content).length + ' / 240 字';
      }
    }
    if (event.target?.closest?.('#hmSubmitForm')) saveCurrentSubmitDraft();
  });

  function updateAspect(form) {
    form.querySelector('#aspectField').hidden = form.elements.kind.value === 'sticker';
  }

  view.addEventListener('change', async event => {
    const input = event.target;
    if (input.id === 'hmWallWorkFilter') {
      ui.wallWork = input.value || 'all';
      const params = new URLSearchParams();
      if (ui.wallView === 'read') params.set('view', 'read');
      if (ui.wallWork !== 'all') params.set('work', ui.wallWork);
      history.replaceState(null, '', '#/wall' + (params.toString() ? '?' + params.toString() : ''));
      const host = document.getElementById('hmWallLettersHost');
      if (host && data) host.innerHTML = renderWallLettersSection(data);
      return;
    }
    if (input.id === 'hmWallHideSign') {
      ui.wallHideSign = Boolean(input.checked);
      const host = document.getElementById('hmWallLettersHost');
      if (host && data) host.innerHTML = renderWallLettersSection(data);
      return;
    }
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

  async function load({ afterWrite = false, isPoll = false } = {}) {
    if (loading) {
      if (!afterWrite) return loading;
      await loading;
      return load({ afterWrite: true });
    }
    const initial = !data;
    if (!isPoll) {
      failed = false;
      renderMessage();
    }
    let ok = false;
    loading = requestJson('/api/cosmos/star/' + slug).then(fresh => {
      if (!fresh.star || fresh.star.slug !== slug) throw new Error('缺少主播档案');
      rawData = fresh;
      data = resolveData(fresh);
      failed = false;
      ok = true;
      syncDerivedModules(data);
    }).catch(() => {
      if (!isPoll || !data) failed = true;
      ok = false;
    }).finally(() => {
      loading = null;
      renderMessage();
      if (!ok || !data) return;
      if (isPoll) {
        // 定时轮询只做局部状态更新，绝不重绘表单、搜索框或清除用户焦点
        renderLive(data.star);
        updateCheckinAndStatsUI();
        return;
      }
      if (afterWrite && route === 'wall') {
        ui.wallRefreshFailed = false;
        const host = document.getElementById('hmWallLettersHost');
        if (host) host.innerHTML = renderWallLettersSection(data);
      } else {
        const editing = view.querySelector('form:not([hidden])');
        const activeSearching = document.activeElement && (document.activeElement.id === 'hmMemeSearch' || document.activeElement.id === 'hmWorkSearch');
        if (initial || (!editing && !activeSearching)) render();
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
    await loading;
    return ok;
  }

  function navigate() {
    cancelCoverEntrance();
    const [path, query] = location.hash.replace(/^#\/?/, '').split('?');
    const name = path.toLowerCase();
    const params = new URLSearchParams(query || '');
    route = Object.hasOwn(pages, name) ? name : 'home';
    if (name === 'memes') { route = 'archive'; ui.archivePart = 'lex'; }
    if (name === 'stickers') route = 'gallery';
    if (route === 'archive' && name !== 'memes') {
      const part = params.get('part');
      if (['card', 'live', 'story', 'lex'].includes(part)) ui.archivePart = part;
      else if (!query) ui.archivePart = 'card';
    }
    if (route === 'wall') {
      const wWrite = params.get('write');
      const vMode = params.get('view');
      ui.wallView = vMode === 'read' ? 'read' : 'list';
      if (ui.wallView === 'read') ui.wallReadIdx = 0;
      if (wWrite) {
        ui.wallComposeOpen = true;
        ui.wallComposeWork = wWrite;
        ui.wallPreviewing = false;
      }
    }
    if (route === 'submit') {
      const kind = params.get('kind');
      ui.submitKind = ['clip', 'gallery', 'sticker', 'meme'].includes(kind) ? kind : 'clip';
    }
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    const navMoreMenu = document.getElementById('navMoreMenu');
    if (navMoreMenu) navMoreMenu.hidden = true;
    document.getElementById('navMoreBtn')?.setAttribute('aria-expanded', 'false');
    document.querySelectorAll('.masthead nav a').forEach(link => {
      if (link.hash === '#/' + route) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    if (route !== 'home' && !coverDismissed) dismissCover(true);
    render();
    window.scrollTo(0, 0);
    coverVisible = route === 'home' && !coverDismissed;
    syncCoverQuietState();
    syncReadingQuiet();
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

  function openWallWithDraft({ nick = '', content = '', workId = '' } = {}) {
    const existing = readWallDraft();
    writeWallDraft({
      nick: nick || existing.nick,
      content: content || existing.content,
      workId: workId || existing.workId
    });
    ui.wallComposeOpen = true;
    ui.wallComposeWork = workId || '';
    ui.wallPreviewing = false;
    ui.wallView = 'list';
    location.hash = workId ? ('#/wall?write=' + encodeURIComponent(workId)) : '#/wall';
    if (route === 'wall') render();
  }

  function setupNavMoreAndMember() {
    const moreBtn = document.getElementById('navMoreBtn');
    const moreMenu = document.getElementById('navMoreMenu');
    const setOpen = open => {
      if (!moreMenu) return;
      moreMenu.hidden = !open;
      moreBtn?.setAttribute('aria-expanded', String(open));
    };
    moreBtn?.addEventListener('click', e => {
      e.stopPropagation();
      setOpen(moreMenu?.hidden);
    });
    moreMenu?.addEventListener('click', e => {
      if (e.target.closest('a')) setOpen(false);
    });
    document.addEventListener('click', e => {
      if (moreMenu && !moreMenu.hidden && !e.target.closest('#navMoreMenu, #navMoreBtn')) {
        setOpen(false);
      }
      const loginTrigger = e.target.closest('[data-hm-login-trigger]');
      if (loginTrigger && window.NNMemberUI) {
        e.preventDefault();
        try {
          window.NNMemberUI.openModal('login');
        } catch {}
      }
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && moreMenu && !moreMenu.hidden) setOpen(false);
      if (route === 'wall' && ui.wallView === 'read' && !document.querySelector('dialog[open]') && !e.target?.closest?.('input, textarea, select')) {
        if (e.key === 'ArrowLeft') {
          const prev = document.querySelector('[data-wall-read-prev]');
          if (prev && !prev.disabled) prev.click();
        } else if (e.key === 'ArrowRight') {
          const next = document.querySelector('[data-wall-read-next]');
          if (next && !next.disabled) next.click();
        }
      }
    });

    // 原生接入主站统一水友登录组件（server.mjs 自动注入 __V_MEMBER_UI_JS__）
    const members = window.NNMemberUI;
    if (members) {
      try { members.init({ mount: '#memberNavSlot' }); } catch {}
      window.addEventListener('nn-member-change', () => {
        profile?.refreshIdentity?.();
      });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) members.refresh?.();
      });
      window.addEventListener('pageshow', e => {
        if (e.persisted) members.refresh?.();
      });
    }
  }

  function setupArrivalCardEvents() {
    document.getElementById('hmArrivalHost')?.addEventListener('click', e => {
      if (e.target.closest('#hmArrivalSwap')) {
        ui.arrivalIdx += 1;
        renderArrivalCard();
      }
    });
  }

  function setupEntryCardDialog() {
    const dlg = document.getElementById('entryCardDialog');
    const canvas = document.getElementById('ecCanvas');
    const nickEl = document.getElementById('ecNick');
    const dateEl = document.getElementById('ecDate');
    const workEl = document.getElementById('ecFirstWork');
    const customWorkEl = document.getElementById('ecCustomWork');
    const quoteEl = document.getElementById('ecQuote');
    const avatarInput = document.getElementById('ecAvatarFile');
    const avatarResetBtn = document.getElementById('ecAvatarResetBtn');
    const serialPreview = document.getElementById('ecSerialPreview');
    if (!dlg || !canvas || !workEl) return;

    const ctx = canvas.getContext('2d');
    let emblemImg = null;
    let customAvatarImg = null;

    function formatSerialNo(num) {
      const n = Math.max(0, Math.floor(Number(num) || 0));
      return 'NO.' + String(n).padStart(4, '0');
    }

    function readSerialNum() {
      try {
        const saved = profile ? profile.read('entry_card_seq_v2', null) : JSON.parse(localStorage.getItem('hm_entry_card_seq_v2') || 'null');
        if (typeof saved === 'number' && Number.isInteger(saved) && saved >= 0) return saved;
      } catch {}
      saveSerialNum(0);
      return 0;
    }

    function saveSerialNum(num) {
      const clean = Math.max(0, Math.floor(Number(num) || 0));
      try {
        if (profile) profile.write('entry_card_seq_v2', clean);
        else localStorage.setItem('hm_entry_card_seq_v2', JSON.stringify(clean));
      } catch {}
    }

    let currentSerialNum = readSerialNum();
    let currentSerial = formatSerialNo(currentSerialNum);

    const loadEmblem = () => {
      if (emblemImg) return Promise.resolve(emblemImg);
      return new Promise(resolve => {
        const img = new Image();
        img.onload = () => { emblemImg = img; resolve(img); };
        img.onerror = () => resolve(null);
        img.src = '/stars/huashengmi/assets/pet-peanut.webp';
      });
    };

    function drawCoverCircle(c, img, cx, cy, r) {
      const iw = img.naturalWidth || img.width || 1;
      const ih = img.naturalHeight || img.height || 1;
      const d = r * 2;
      const scale = Math.max(d / iw, d / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      c.save();
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.clip();
      c.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
      c.restore();
    }

    function wrapLines(c, text, maxW, maxLines) {
      const chars = Array.from(String(text || ''));
      const lines = [];
      let line = '';
      for (const ch of chars) {
        if (ch === '\n') {
          lines.push(line);
          line = '';
          if (lines.length >= maxLines) break;
          continue;
        }
        const test = line + ch;
        if (c.measureText(test).width > maxW && line) {
          lines.push(line);
          line = ch;
          if (lines.length >= maxLines) break;
        } else {
          line = test;
        }
      }
      if (line && lines.length < maxLines) lines.push(line);
      return lines;
    }

    function getEntryWorkOptions() {
      const base = getCuratedWorks(data).filter(x => !x.isDynamicMoment).map(w => ({
        id: w.id,
        title: w.title,
        label: `《${w.title}》 · ${w.typeLabel || '舞台'}`
      }));
      const seenTitles = new Set(base.map(x => String(x.title || '').trim().toLowerCase()));
      const rawClips = (data && Array.isArray(data.clips)) ? data.clips.filter(c => !isSpecialClip(c)) : [];
      const dancePool = clipsEngine ? clipsEngine.getDancePool(clipsEngine.enrichAll(rawClips, cfg), cfg) : [];
      for (const st of dancePool) {
        const t = String(st?.title || '').trim();
        if (!t || seenTitles.has(t.toLowerCase())) continue;
        seenTitles.add(t.toLowerCase());
        base.push({ id: 'stage:' + t, title: t, label: `《${t}》 · 收录舞台` });
      }
      return base;
    }

    function resolveSelectedWorkTitle() {
      if (workEl.value === '__custom__') {
        return String(customWorkEl?.value || '').trim() || '练舞室舞台';
      }
      const opts = getEntryWorkOptions();
      const hit = opts.find(x => x.id === workEl.value) || opts[0];
      return hit ? hit.title : '恋爱的条件';
    }

    function syncCustomWorkVisibility() {
      if (!customWorkEl) return;
      const isCustom = workEl.value === '__custom__';
      customWorkEl.hidden = !isCustom;
    }

    async function drawCard() {
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      const selectedTitle = resolveSelectedWorkTitle();
      const nick = String(nickEl?.value || '').trim() || (profile?.getState?.().loggedIn ? profile.getState().shortLabel : '一位米崽');
      const metDate = String(dateEl?.value || '').trim() || '在练舞室相遇的那一天';
      const quote = String(quoteEl?.value || '').trim() || '把热爱练成习惯，每一次起跳都有回响。';

      if (serialPreview) serialPreview.textContent = '专属编号：' + currentSerial;

      // 暖纸底色
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#fffdf8');
      grad.addColorStop(1, '#f9eed9');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 外框与细内框
      ctx.strokeStyle = 'rgba(180, 140, 88, 0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(20, 20, w - 40, h - 40);
      ctx.strokeStyle = 'rgba(180, 140, 88, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(28, 28, w - 56, h - 56);

      // 顶部栏：右上角为专属编号
      ctx.fillStyle = '#9b6809';
      ctx.font = '700 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText("PEANUT'S DANCE CLUB · MIZAI ARCHIVE CARD", 52, 66);
      ctx.textAlign = 'right';
      ctx.fillText(currentSerial, w - 52, 66);
      ctx.textAlign = 'left';

      ctx.strokeStyle = 'rgba(196, 156, 98, 0.35)';
      ctx.beginPath();
      ctx.moveTo(52, 82);
      ctx.lineTo(w - 52, 82);
      ctx.stroke();

      // 左侧头像圆章（支持自定义头像居中裁切）
      const img = customAvatarImg || (await loadEmblem());
      ctx.save();
      ctx.fillStyle = '#fff5dc';
      ctx.beginPath();
      ctx.arc(114, 166, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e5bc67';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
      if (img) drawCoverCircle(ctx, img, 114, 166, 48);

      // 主信息
      ctx.fillStyle = '#3f210e';
      ctx.font = '800 28px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(nick, 190, 152);
      ctx.fillStyle = '#8b5a2b';
      ctx.font = '600 15px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('初见时间 · ' + metDate, 190, 184);
      ctx.fillStyle = '#5c3718';
      ctx.font = '700 16px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('入坑作品 · 《' + selectedTitle + '》', 190, 214);

      // 引言盒
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.fillRect(52, 252, w - 104, 128);
      ctx.fillStyle = '#d99b26';
      ctx.fillRect(52, 252, 4, 128);

      ctx.fillStyle = '#4a2611';
      ctx.font = '500 19px "PingFang SC", "Microsoft YaHei", serif';
      const lines = wrapLines(ctx, '“' + quote + '”', w - 148, 3);
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, 76, 294 + idx * 34);
      });

      // 底部落款（不含内部路径字样）
      ctx.strokeStyle = 'rgba(196, 156, 98, 0.35)';
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(52, h - 72);
      ctx.lineTo(w - 52, h - 72);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#7c5e4a';
      ctx.font = '600 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('花生米的练舞室 · 粉丝站纪念档案卡', 52, h - 44);
      ctx.textAlign = 'right';
      ctx.fillText('虎牙 31456621 · 米崽留念', w - 52, h - 44);
      ctx.textAlign = 'left';
    }

    avatarInput?.addEventListener('change', async () => {
      const file = avatarInput.files?.[0];
      if (!file) return;
      try {
        const url = await media.imageData(file);
        const img = new Image();
        img.src = url;
        await img.decode();
        customAvatarImg = img;
        if (avatarResetBtn) avatarResetBtn.hidden = false;
        drawCard();
      } catch {
        toast('无法读取该头像图片，请换一张 JPG / PNG / WebP');
      } finally {
        avatarInput.value = '';
      }
    });

    avatarResetBtn?.addEventListener('click', () => {
      customAvatarImg = null;
      avatarResetBtn.hidden = true;
      drawCard();
    });

    function openEntryCard() {
      currentSerialNum = readSerialNum();
      currentSerial = formatSerialNo(currentSerialNum);
      const opts = getEntryWorkOptions();
      const prevVal = workEl.value;
      workEl.innerHTML =
        opts.map(o => '<option value="' + esc(o.id) + '">' + esc(o.label) + '</option>').join('') +
        '<option value="__custom__">自定义填写其他舞台 / 作品…</option>';
      if (prevVal && (prevVal === '__custom__' || opts.some(o => o.id === prevVal))) {
        workEl.value = prevVal;
      }
      syncCustomWorkVisibility();
      if (nickEl && !nickEl.value && profile?.getState?.().loggedIn) {
        nickEl.value = profile.getState().shortLabel;
      }
      if (!dlg.open) dlg.showModal();
      drawCard();
    }

    document.addEventListener('click', e => {
      if (e.target.closest('[data-open-entry-card]')) openEntryCard();
    });
    [nickEl, dateEl, customWorkEl, quoteEl].forEach(el => el?.addEventListener('input', drawCard));
    workEl.addEventListener('change', () => {
      syncCustomWorkVisibility();
      if (workEl.value === '__custom__') customWorkEl?.focus();
      drawCard();
    });

    document.getElementById('ecDownloadBtn')?.addEventListener('click', async () => {
      await drawCard();
      const issuedSerial = currentSerial;
      const a = document.createElement('a');
      a.download = `mizai-archive-card-${issuedSerial}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      currentSerialNum += 1;
      currentSerial = formatSerialNo(currentSerialNum);
      saveSerialNum(currentSerialNum);
      drawCard();
      toast(`已保存米崽入坑档案卡 ${issuedSerial} PNG`);
    });

    document.getElementById('ecToWallBtn')?.addEventListener('click', () => {
      const selectedTitle = resolveSelectedWorkTitle();
      const nick = String(nickEl?.value || '').trim();
      const quote = String(quoteEl?.value || '').trim();
      const text = selectedTitle
        ? (`《${selectedTitle}》` + (quote ? (' ' + quote) : ' 这是让我认识花生米的第一支作品。'))
        : quote;
      dlg.close();
      openWallWithDraft({ nick, content: text, workId: '' });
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
    setupNavMoreAndMember();
    setupArrivalCardEvents();
    setupPlaylistSongs();
    setupQuickNoteBar();
    setupCheckinAndStats();
    setupRandomDance();
    setupEntryCardDialog();
    play?.init?.({ toast, config: cfg });
    studio?.init?.({ toast, play, config: cfg });
    danmuBoard?.init?.({ toast });
    tierList?.init?.({
      toast,
      profile,
      getWorks: () => getCuratedWorks(data).filter(w => !w.isDynamicMoment),
      onSendToWall: ({ nick, content, workId }) => openWallWithDraft({ nick, content, workId })
    });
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
    setInterval(() => { if (route === 'home' && !document.hidden) load({ isPoll: true }); }, 60000);
    window.addEventListener('online', () => { if (failed) load(); });

    // 异步补充站点配置：若详情先于配置返回，使用保留的原始详情 rawData 重新 resolveData，修复竞态
    requestJson('/stars/huashengmi/site-config.json', undefined, 4500).then(local => {
      cfg = { ...FALLBACK_CONFIG, ...local };
      setupPlaylistSongs();
      updateCoverMetrics();
      if (route === 'home') renderArrivalCard();
      if (rawData) {
        data = resolveData(rawData, cfg);
        syncDerivedModules(data);
      } else if (data) {
        syncDerivedModules(data);
      } else if (tierList && clipsEngine) {
        tierList.setDancePool(clipsEngine.getDancePool([], cfg));
      }
      const editing = view.querySelector('form:not([hidden])');
      const activeSearching = document.activeElement && (document.activeElement.id === 'hmMemeSearch' || document.activeElement.id === 'hmWorkSearch');
      if (data && !editing && !activeSearching) {
        render();
      } else if (data && route === 'archive' && ui.archivePart === 'lex') {
        const host = document.getElementById('lexGridHost');
        if (host) host.innerHTML = renderLexGridHtml(data);
      }
    }).catch(() => {
      toast('部分互动配置未加载，已使用默认配置运行。');
    });
  }

  window.HuashengmiAppCore = {
    resolveData,
    matchWorksInNote,
    foldShortBurstNotes
  };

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
