/* 花生米的练舞室 · B站切片分类、标题整理、舞台编年史与随机看舞引擎 */
window.HuashengmiClipsEngine = (() => {
  'use strict';

  const CATEGORIES = [
    { id: 'all', label: '全部切片', emoji: '📺' },
    { id: 'dance', label: '翻跳舞台', emoji: '💃' },
    { id: 'sing', label: '亲唱唱歌', emoji: '🎤' },
    { id: 'food', label: '干饭吃播', emoji: '🍿' },
    { id: 'funny', label: '抽象整活', emoji: '🤪' },
    { id: 'other', label: '其他切片', emoji: '🎬' }
  ];

  const CAT_MAP = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

  // 强舞台表演短语（高权重，代表画面真的在跳舞）
  const STRONG_DANCE_PHRASES = [
    '舞蹈合集', '翻跳', '跳女团舞', '女团舞', '跳舞全过程', '户外跳舞', '跳起了舞',
    '跳一段舞', '大大方方开跳', '海底捞跳舞', '韩舞表演', '一起跳', '直拍', '编舞',
    '练舞', '手势舞', '跳舞时却在发光', '跳舞巨巨巨自信', 'cover dance', 'choreo'
  ];

  const DANCE_KW = [
    '翻跳', '跳舞', '舞蹈', '舞', '直拍', '编舞', '副歌', '练舞', '手势舞', '女团舞', '韩舞',
    'k-pop', 'kpop', 'dance', 'choreo', 'challenge', 'cover dance',
    'magnetic', 'alcohol-free', 'alcohol free', '短发', '단발머리', '恋爱的条件', '연애의 조건',
    'sticky', 'midas touch', 'shhh', 'nobody knows', 'kiss of life', 'yes or yes',
    'supernova', 'whiplash', 'hype boy', 'ditto', 'queencard', 'antifragile', 'smart',
    'armageddon', 'mantra', 'apt', 'bubble gum', 'how sweet', 'spicy', 'drama', 'next level'
  ];

  // 非跳舞语境（聊跳舞/查房/回忆/连麦/改试卷/夸后缀等，不是实际舞台表演）
  const NON_DANCE_CONTEXT = [
    '回忆', '没学会', '评价', '连麦', '试卷', '怎么办', '我教你', '以后见到',
    '查房', '老九', '天识', '问那个', '支持牛牛', '面试第一个通过', '能当法务', '法尔孔战舞'
  ];

  const SING_KW = [
    '亲唱', '清唱', '翻唱', '唱歌', '唱了', '唱', '歌单', '点歌', '弹唱', '吉他', '合唱', '献唱',
    'vocal', 'sing', 'cover', '200%', 'best part', '小幸运', '情歌', '高音', '声乐', 'ktv', '一首'
  ];

  const FOOD_KW = [
    '干饭', '吃播', '宵夜', '美食', '奶茶', '炸鸡', '外卖', '火锅', '烧烤', '烤肉',
    '草莓', '爆米花', '蛋糕', '甜品', '吃东西', '饿了', '点菜', '夜宵', '波霸', '年糕'
  ];

  const FUNNY_KW = [
    '抽象', '整活', '3500', '鬼畜', '爆笑', '绷不住', '名场面', '喜剧', '墨镜',
    '递纸巾', '流口水', '口水', '破防', '搞笑', '节目效果', '哈哈', '笑死', '逆天', '离谱'
  ];

  // 同场次去重主题特征（不同 UP 主切同一场活动时自动合并，仅保留播放最高/最优质的一条）
  const SCENE_SIGNATURES = [
    { key: 'haidilao', re: /海底捞/ },
    { key: 'kaoyan', re: /考研失败|空悲切/ },
    { key: 'liaoliao-dance', re: /了了.*跳舞|跳舞.*了了/ },
    { key: 'outdoor-ep2', re: /户外跳舞\s*ep\.?0?2/i },
    { key: 'foshan-interview', re: /佛山面试|小金同学|🐯🦷一号|虎牙一号/ },
    { key: 'wenjie-kpop', re: /五女一王文杰|猛虎王.*韩舞|迷你跳韩舞/ },
    { key: 'pk-punish', re: /pk输了.*跳|惩罚.*跳一段舞/i },
    { key: 'sudi-ob-dance', re: /^苏弟\s*ob\s*花生米跳舞$/i }
  ];

  function extractBvid(url) {
    const m = String(url || '').match(/(BV[0-9A-Za-z]{8,14})/i);
    return m ? m[1] : '';
  }

  function extractQuotedSong(text) {
    const raw = String(text || '');
    const patterns = [
      /《([^《》]{1,42})》/,
      /「([^「」]{1,42})」/,
      /『([^『』]{1,42})』/,
      /“([^“”]{2,36})”/,
      /"([^"]{2,36})"/
    ];
    for (const re of patterns) {
      const m = raw.match(re);
      if (m && m[1]) {
        const cand = m[1].trim();
        if (cand && !/^(?:牛牛|牛牛传媒|花生米|虎牙|录播|切片|直播)$/i.test(cand)) {
          return cand;
        }
      }
    }
    return '';
  }

  function cleanNoiseTitle(rawTitle) {
    let t = String(rawTitle || '').trim();
    if (!t) return '未命名切片';

    const noiseTags = [
      /【\s*(?:牛牛传媒|牛牛|花生米|虎牙|录播|切片|直播|纯享|高能|名场面|31456621|3500|米崽)\s*】/gi,
      /\[\s*(?:牛牛传媒|牛牛|花生米|虎牙|录播|切片|直播|31456621)\s*\]/gi,
      /(?:^|\s)[#|｜|·|-]*\s*(?:虎牙\s*31456621|31456621|牛牛传媒|花生米(?:的)?(?:直播)?(?:录播)?切片)\s*/gi,
      /(?:202\d[-/.年]\d{1,2}[-/.月]\d{1,2}日?)/g,
      /(?:\b\d{6,8}\b)/g,
      /(?:录播切片|直播切片|完整版录播|高清录播|P\d+\s*$)/gi
    ];
    for (const re of noiseTags) t = t.replace(re, ' ');

    t = t
      .replace(/^[\s\-_|｜·—:：,，!！.。/]+/, '')
      .replace(/[\s\-_|｜·—:：,，/]+$/, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

    if (t.length < 2) {
      t = String(rawTitle || '').replace(/【牛牛传媒】|【牛牛】/g, '').trim();
    }
    return t.slice(0, 42) || '花生米精彩切片';
  }

  function scoreKeywords(textLower, keywords) {
    let score = 0;
    for (const kw of keywords) {
      if (textLower.includes(kw)) score += kw.length >= 4 ? 2 : 1;
    }
    return score;
  }

  function formatDateLabel(clip) {
    const raw = clip?.pubdate || clip?.published_at || clip?.created_at || '';
    if (!raw) return '近期收录';
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      const ms = raw > 1e12 ? raw : raw * 1000;
      const d = new Date(ms);
      if (!Number.isNaN(d.getTime())) {
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      }
    }
    const s = String(raw).trim();
    const m = s.match(/(202\d[-/.]\d{1,2}[-/.]\d{1,2})/);
    if (m) return m[1].replace(/[/.]/g, '-');
    const parsed = Date.parse(s);
    if (Number.isFinite(parsed)) {
      const d = new Date(parsed);
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    return '近期收录';
  }

  function clipTimestamp(clip) {
    const raw = clip?.pubdate || clip?.published_at || clip?.created_at;
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw > 1e12 ? raw : raw * 1000;
    if (typeof raw === 'string' && raw.trim()) {
      const n = Number(raw);
      if (Number.isFinite(n)) return n > 1e12 ? n : n * 1000;
      const p = Date.parse(raw);
      if (Number.isFinite(p)) return p;
    }
    return Number(clip?.id) || 0;
  }

  function parseDurationSec(dur) {
    if (typeof dur === 'number' && Number.isFinite(dur)) return dur;
    const s = String(dur || '').trim();
    if (!s) return 0;
    const parts = s.split(':').map(x => Number(x));
    if (parts.some(x => !Number.isFinite(x))) return 0;
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return parts[0] || 0;
  }

  function classifyClip(clip, overrides = {}) {
    const rawTitle = String(clip?.title || '').trim();
    const desc = String(clip?.description || '').trim();
    const bvid = extractBvid(clip?.url);
    const idKey = clip?.id != null ? String(clip.id) : '';
    const ov = (bvid && overrides[bvid]) || (idKey && overrides[idKey]) || null;

    const quotedSong = extractQuotedSong(rawTitle) || extractQuotedSong(desc);
    const mergedLower = (rawTitle + ' ' + desc).toLowerCase();
    const titleLower = rawTitle.toLowerCase();

    let cat = 'other';
    let confidence = 'low';

    if (ov && ov.category && CAT_MAP[ov.category]) {
      cat = ov.category;
      confidence = 'manual';
    } else {
      const scores = {
        dance: scoreKeywords(mergedLower, DANCE_KW),
        sing: scoreKeywords(mergedLower, SING_KW),
        food: scoreKeywords(mergedLower, FOOD_KW),
        funny: scoreKeywords(mergedLower, FUNNY_KW)
      };

      // 强舞台表演短语额外加权
      const strongDanceHits = STRONG_DANCE_PHRASES.filter(p => titleLower.includes(p)).length;
      if (strongDanceHits > 0) scores.dance += strongDanceHits * 5;

      // 标题直接命中加权
      if (scoreKeywords(titleLower, DANCE_KW) > 0) scores.dance += 2;
      if (scoreKeywords(titleLower, SING_KW) > 0) scores.sing += 2.5;
      if (scoreKeywords(titleLower, FOOD_KW) > 0) scores.food += 1.5;
      if (scoreKeywords(titleLower, FUNNY_KW) > 0) scores.funny += 1.5;

      // 非跳舞语境扣分（聊天/回忆/查房/改试卷/OB吐槽）
      const nonDanceHits = NON_DANCE_CONTEXT.filter(p => titleLower.includes(p)).length;
      if (nonDanceHits > 0 && strongDanceHits === 0) {
        scores.dance = 0;
        if (scores.funny < 2) scores.funny += 1.5;
      }

      const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
      if (ranked[0][1] >= 2) {
        cat = ranked[0][0];
        confidence = ranked[0][1] >= 4 ? 'high' : 'medium';
      } else if (ranked[0][1] >= 1) {
        cat = ranked[0][0];
        confidence = 'low';
      }
    }

    let cleanTitle = ov?.title ? String(ov.title).trim() : '';
    const songName = ov?.song ? String(ov.song).trim() : quotedSong;

    if (!cleanTitle) {
      const baseClean = cleanNoiseTitle(rawTitle);
      if (cat === 'dance' && songName && !baseClean.includes(songName)) {
        cleanTitle = `《${songName}》翻跳舞台`;
      } else if (cat === 'sing' && songName && !baseClean.includes(songName)) {
        cleanTitle = `《${songName}》亲唱`;
      } else {
        cleanTitle = baseClean;
      }
    }

    return {
      ...clip,
      _bvid: bvid,
      _cat: cat,
      _catMeta: CAT_MAP[cat] || CAT_MAP.other,
      _cleanTitle: cleanTitle,
      _rawTitle: rawTitle,
      _songName: songName,
      _confidence: confidence,
      _manual: Boolean(ov),
      _dateLabel: formatDateLabel(clip),
      _ts: clipTimestamp(clip),
      _durSec: parseDurationSec(clip?.duration)
    };
  }

  function enrichAll(clips, config) {
    const overrides = (config && typeof config.clipOverrides === 'object' && config.clipOverrides) ? config.clipOverrides : {};
    const list = Array.isArray(clips) ? clips : [];
    return list.map(c => classifyClip(c, overrides));
  }

  function countByCategory(enrichedClips) {
    const counts = { all: enrichedClips.length, dance: 0, sing: 0, food: 0, funny: 0, other: 0 };
    for (const c of enrichedClips) {
      if (Object.hasOwn(counts, c._cat)) counts[c._cat] += 1;
      else counts.other += 1;
    }
    return counts;
  }

  function detectSceneKey(title) {
    const t = String(title || '').trim();
    for (const sig of SCENE_SIGNATURES) {
      if (sig.re.test(t)) return sig.key;
    }
    return '';
  }

  function bigrams(str) {
    const clean = String(str || '').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
    const set = new Set();
    for (let i = 0; i < clean.length - 1; i++) set.add(clean.slice(i, i + 2));
    return set;
  }

  function titleSimilarity(a, b) {
    const sa = bigrams(a);
    const sb = bigrams(b);
    if (!sa.size || !sb.size) return 0;
    let inter = 0;
    for (const g of sa) if (sb.has(g)) inter += 1;
    return (2 * inter) / (sa.size + sb.size);
  }

  function getDancePool(enrichedClips, config) {
    const mainUrl = config?.danceVideoUrl || 'https://www.bilibili.com/video/BV1fWU3zKE16/';
    const mainBvid = extractBvid(mainUrl);

    // 优先找出真实 B 站列表里的镇馆合集（拿到原视频封面）
    const mainClip = enrichedClips.find(c => mainBvid && c._bvid === mainBvid);

    // 筛选真实翻跳舞台切片，并按播放量优先去重同场次切片
    const rawDances = enrichedClips
      .filter(c => c._cat === 'dance' && (!mainBvid || c._bvid !== mainBvid))
      .slice()
      .sort((a, b) => ((Number(b.featured) || 0) - (Number(a.featured) || 0)) || ((Number(b.play_count) || 0) - (Number(a.play_count) || 0)) || (b._ts - a._ts));

    const deduped = [];
    const seenBvid = new Set();
    const seenScenes = new Set();

    for (const c of rawDances) {
      const key = c._bvid || String(c.id || c.url);
      if (seenBvid.has(key)) continue;
      const sceneKey = detectSceneKey(c._rawTitle || c.title);
      if (sceneKey && seenScenes.has(sceneKey)) continue;
      if (deduped.some(kept => titleSimilarity(kept._cleanTitle, c._cleanTitle) >= 0.52)) continue;

      seenBvid.add(key);
      if (sceneKey) seenScenes.add(sceneKey);
      deduped.push(c);
    }

    // 去重后再按发布时间从新到旧排列
    deduped.sort((a, b) => b._ts - a._ts);

    const items = deduped.map(c => ({
      id: 'clip:' + (c._bvid || String(c.id || c.url)),
      bvid: c._bvid,
      title: c._cleanTitle,
      rawTitle: c._rawTitle,
      song: c._songName || c._cleanTitle,
      url: c.url,
      cover: c.cover_url || '/stars/huashengmi/assets/dance-small.webp',
      date: c._dateLabel,
      duration: c.duration || '',
      playCount: Number(c.play_count) || 0,
      author: c.author_nick || 'UP主',
      isCollection: false
    }));

    // #01 置顶镇馆舞蹈合集，优先使用真实原视频封面
    if (mainClip) {
      items.unshift({
        id: 'clip:' + mainBvid,
        bvid: mainBvid,
        title: '花生米舞蹈合集 · 最强 3500',
        rawTitle: mainClip._rawTitle || config?.danceVideoTitle || '花生米舞蹈合集',
        song: '舞蹈合集',
        url: mainClip.url || mainUrl,
        cover: mainClip.cover_url || '/stars/huashengmi/assets/dance-small.webp',
        date: mainClip._dateLabel || '镇馆收录',
        duration: mainClip.duration || '',
        playCount: Number(mainClip.play_count) || 0,
        author: mainClip.author_nick || 'UP主',
        isCollection: true
      });
    } else if (mainBvid && !items.length) {
      items.push({
        id: 'clip:' + mainBvid,
        bvid: mainBvid,
        title: '花生米舞蹈合集 · 最强 3500',
        rawTitle: config?.danceVideoTitle || '花生米舞蹈合集',
        song: '舞蹈合集',
        url: mainUrl,
        cover: '/stars/huashengmi/assets/dance-small.webp',
        date: '镇馆收录',
        duration: '',
        playCount: 0,
        author: '练舞室精选',
        isCollection: true
      });
    }

    return items;
  }

  let lastRandomId = '';
  function pickRandomDance(enrichedClips, config) {
    const pool = getDancePool(enrichedClips, config);
    const candidates = pool.length > 1 ? pool.filter(x => x.id !== lastRandomId) : pool;
    const picked = candidates[Math.floor(Math.random() * candidates.length)] || null;
    if (picked) lastRandomId = picked.id;
    return picked;
  }

  return {
    CATEGORIES,
    CAT_MAP,
    extractBvid,
    classifyClip,
    enrichAll,
    countByCategory,
    getDancePool,
    pickRandomDance
  };
})();
