import { LEVELS, prerequisites, drawResident, drawGraduate, earnedPoints, normalizeCandidate, fillMarks, grade, normalizeResponse, responseCorrect, responseText, questionType } from './exam-engine.mjs';
import { levelPasswordStatus, levelRequiresPassword, publicQuestions, pendingMetadata, publicHistoryResult, loadPrivateExamPool, isCurrentQuestion } from './exam-beta.mjs';
import { SnapshotCache, errorCode } from './runtime.mjs';
import { AnalysisBusy } from './analysis-control.mjs';
import { createMediaPipeline } from './media-pipeline.mjs';
import { buildResponseEntry, createEdgeCache } from './edge-cache.mjs';
import {
  BILI_UA,
  BILI_ALLOWED_HOSTS,
  normalizeBiliCover,
  extractBvidFromUrl,
  parseUpInput,
  parseStarSlugsJson,
  createBiliSyncEngine,
} from './bili-sync.mjs';
// 牛牛宇宙 · NIUNIU COSMOS 社区后端模块（PostgreSQL 16 异步连接池 + 本地图片/视频上传托管 + 多水友管理员 RBAC 协作）
import crypto from 'node:crypto';
import { readPet, actOnPet, insertSubmission, grantDailyQuizReward } from './qiaoqiao-pet.mjs';
import { readXiaoweiSave, actOnXiaoweiSave } from './xiaowei-save.mjs';
import { weeklyBallot } from './qiaoqiao-week.mjs';
import { createGuideHandler, postgresGuides } from './liaoliao-guides.mjs';
import { createKevinContributorsService } from './kevin-contributors.mjs';
import { isVerificationChat } from './rollup.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const __cosmosDir = path.dirname(fileURLToPath(import.meta.url));
const cardCfgCache = new Map();
function loadStarCardConfig(slug) {
  const cleanSlug = String(slug || '').trim().toLowerCase();
  if (!/^[a-z0-9_-]+$/.test(cleanSlug)) return null;
  const fp = path.join(__cosmosDir, 'stars', cleanSlug, 'card.json');
  try {
    const st = fs.statSync(fp);
    const cached = cardCfgCache.get(cleanSlug);
    if (cached && cached.mtimeMs === st.mtimeMs) return cached.val;
    const raw = JSON.parse(fs.readFileSync(fp, 'utf8'));
    const out = {};
    const cov = String(raw && raw.cover || '').trim().replace(/^\/+/, '');
    if (cov && !cov.includes('..') && !cov.includes('\\') && /^[a-z0-9_./-]+\.(?:jpg|jpeg|png|webp|gif)$/i.test(cov)) {
      out.cover_url = `/stars/${encodeURIComponent(cleanSlug)}/${cov}`;
    }
    const pos = String(raw && raw.cover_position || '').trim();
    if (pos && /^[a-z0-9%\s.-]{2,32}$/i.test(pos)) {
      out.cover_position = pos;
    }
    const acc = String(raw && raw.accent_color || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(acc)) {
      out.accent_color = acc;
    }
    const rawBuilders = Array.isArray(raw && raw.builders)
      ? raw.builders
      : (raw && raw.builder && typeof raw.builder === 'object' ? [raw.builder] : []);
    if (rawBuilders.length) {
      const seenB = new Set();
      const builders = [];
      for (const b of rawBuilders.slice(0, 20)) {
        if (!b || typeof b !== 'object') continue;
        const bName = safeStr(b.name || b.github, 32);
        const bGh = String(b.github || '').trim().replace(/^@/, '');
        const bNote = safeStr(b.note, 64);
        if (!bName) continue;
        const k = (bGh || bName).toLowerCase();
        if (seenB.has(k)) continue;
        seenB.add(k);
        builders.push({
          name: bName,
          github: /^[a-zA-Z0-9-]{1,39}$/.test(bGh) ? bGh : '',
          note: bNote,
        });
      }
      if (builders.length) {
        out.builders = builders;
        out.builder = builders[0];
      }
    }
    cardCfgCache.set(cleanSlug, { mtimeMs: st.mtimeMs, val: out });
    return out;
  } catch {
    cardCfgCache.delete(cleanSlug);
    return null;
  }
}

export const STAR_ROSTER = [
  {
    slug: 'dank1ng',
    room_id: '10188',
    name: 'DANK1NG',
    badge_name: '黑心大老板',
    role: '黑心大老板',
    category: 'CS2',
    is_core: 1,
    orbit_tier: 0,
    orbit_angle: 205,
    theme_key: 'core-platinum',
    accent_color: '#C8963E',
    tagline: '黑心大老板 · 影子董事长',
    bio: '牛牛传媒黑心大老板与幕后影子董事长，虎牙实时直播与全维度数据已全面接入。',
    schedule_text: '不定时空降巡房 / CS2 整活开黑',
    announcement: '黑心大老板空降巡房中，直达虎牙现场围观。',
    tags: ['黑心大老板', 'CS2'],
  },
  {
    slug: 'sudi',
    room_id: '116864',
    name: 'Karsamzing苏弟',
    badge_name: 'SU神',
    role: '牛牛老板',
    category: '无畏契约',
    is_core: 1,
    orbit_tier: 0,
    orbit_angle: 25,
    theme_key: 'core-sunrise',
    accent_color: '#FF6A1A',
    tagline: '双核恒星 · 牛牛传媒老板 · 指挥舰长',
    bio: '牛牛宇宙双核恒星之一，牛牛传媒掌门人。苏总指挥舰专属分站正在打造中，实时直播与全维度数据已全面接入。',
    schedule_text: '晚间常驻 / 无畏契约 & 公会连麦',
    announcement: '苏总指挥舰专属分站即将启航，敬请期待。',
    tags: ['双核恒星', '牛牛老板', 'SU神'],
  },
  {
    slug: 'liaoliao',
    room_id: '31460383',
    name: '了了【牛牛】',
    badge_name: 'i了',
    role: 'CS2 主播',
    category: 'CS2',
    is_core: 0,
    orbit_tier: 1,
    orbit_angle: 22,
    theme_key: 'film-zine',
    accent_color: '#9F2B3F',
    tagline: '法式胶片画报星 · 清冷氛围感与高能整活并存',
    bio: '牛牛传媒 CS2 主播，直播间节目效果拉满、金句频出。欢迎 i了 们进来翻看名场面切片、收藏壁纸表情包或在留言墙打卡。',
    schedule_text: '每日晚间开播（具体以直播间动态为准）',
    announcement: '欢迎来到「了了」的胶片画报星球！名场面切片、高清壁纸与表情包持续征集中。',
    tags: ['法式胶片画报', 'i了', 'CS2'],
  },
  {
    slug: 'qiaoqiao',
    room_id: '31442620',
    name: '乔乔乔大王',
    badge_name: 'ihu',
    role: '无畏契约核心',
    category: '无畏契约',
    is_core: 0,
    orbit_tier: 1,
    orbit_angle: 145,
    theme_key: 'cat-cafe',
    accent_color: '#F45D7A',
    tagline: '甜酷奶油猫咖星 · 无畏契约元气大王',
    bio: '牛牛传媒无畏契约人气主播，枪法在线又爱整活。这里收录乔乔的高光切片、水友表情包、高清美图与 ihu 应援留言。',
    schedule_text: '晚间至深夜档（以实际开播提醒为准）',
    announcement: '欢迎光临乔乔的奶油猫咖星球！快来投稿你珍藏的表情包和神回切片吧。',
    tags: ['奶油猫咖漫画', 'ihu', '无畏契约'],
  },
  {
    slug: 'huashengmi',
    room_id: '31456621',
    name: '花生米【牛牛】',
    badge_name: '米崽',
    role: 'CS2 主播',
    category: 'CS2',
    is_core: 0,
    orbit_tier: 1,
    orbit_angle: 268,
    theme_key: 'plush-journal',
    accent_color: '#D9822B',
    tagline: '日系毛绒手账星 · 奶油花生治愈小窝',
    bio: '牛牛传媒 CS2 主播，性格软萌又治愈。欢迎米崽们来翻看直播名场面、挑几张表情包，顺手留下一句应援便签。',
    schedule_text: '晚间档常驻开播',
    announcement: '米崽集合！花生米的暖阳手账星球开张啦，欢迎贴便签、投壁纸！',
    tags: ['日系毛绒手账', '米崽', 'CS2'],
  },
  {
    slug: 'xiaowei',
    room_id: '31461014',
    name: '小唯【牛牛】',
    badge_name: '豆奶',
    role: 'CS2 主播',
    category: 'CS2',
    is_core: 0,
    orbit_tier: 2,
    orbit_angle: 68,
    theme_key: 'sakura-cloud',
    accent_color: '#EC4899',
    tagline: '樱粉豆奶云朵星 · 二次元甜妹梦境画廊',
    bio: '牛牛传媒 CS2 主播，轻甜治愈系直播氛围。豆奶们可以在这里看切片、下壁纸、存表情包，也可以给小唯留言互动。',
    schedule_text: '晚间常驻开播',
    announcement: '欢迎飘进小唯的樱粉云朵星球，来给豆奶画廊添一张新壁纸吧！',
    tags: ['樱粉豆奶云朵', '豆奶', 'CS2'],
  },
  {
    slug: 'bangbang',
    room_id: '31460373',
    name: '邦邦【牛牛】',
    badge_name: 'i邦',
    role: 'CS2 主播',
    category: 'CS2',
    is_core: 0,
    orbit_tier: 2,
    orbit_angle: 192,
    theme_key: 'rose-salon',
    accent_color: '#E11D48',
    tagline: '法式玫瑰花园星 · 明艳浪漫的直播画展',
    bio: '牛牛传媒 CS2 主播，直播氛围明快又有趣。欢迎 i邦 们来逛名场面切片、高清壁纸库与粉丝留言墙。',
    schedule_text: '晚间常驻开播',
    announcement: '欢迎步入邦邦的法式玫瑰花园！期待 i邦 们投递更多名场面与美图。',
    tags: ['法式玫瑰花园', 'i邦', 'CS2'],
  },
  {
    slug: 'liyuxuan',
    room_id: '25294100',
    name: '鲤鱼炫【牛牛】',
    badge_name: '电饭煲',
    role: 'CS2 主播',
    category: 'CS2',
    is_core: 0,
    orbit_tier: 2,
    orbit_angle: 315,
    theme_key: 'warm-zine',
    accent_color: '#EA580C',
    tagline: '暖调日杂烟火星 · 温柔治愈的电饭煲生活志',
    bio: '牛牛传媒 CS2 主播，温柔又有烟火气的日常聊天与游戏直播。欢迎各位电饭煲常来逛逛切片、表情包和留言墙。',
    schedule_text: '晚间不定期开播',
    announcement: '电饭煲开饭啦！欢迎向鲤鱼炫的生活志星球投喂美食美图与名场面切片。',
    tags: ['暖调日杂生活志', '电饭煲', 'CS2'],
  },
  {
    slug: 'kevin',
    room_id: '30279668',
    name: '凯文KING【牛牛】',
    badge_name: '凯文',
    role: 'CS2 主播',
    category: 'CS2',
    is_core: 0,
    orbit_tier: 3,
    orbit_angle: 112,
    theme_key: 'anime-striker',
    accent_color: '#2563EB',
    tagline: '白蓝热血日漫星 · 干净利落的竞技主场',
    bio: '牛牛传媒 CS2 男生主播，操作利落、直播间干货与梗齐飞。这里收录凯文的高能操作切片、水友梗百科与留言板。',
    schedule_text: '晚间常驻开播',
    announcement: '欢迎来到凯文KING的热血竞技主场！欢迎投稿精彩操作切片与直播间名梗。',
    tags: ['白蓝热血日漫', '凯文', 'CS2'],
  },
  {
    slug: 'xiaoshuang',
    room_id: '31460449',
    name: '小爽【牛牛】',
    badge_name: '爽儿',
    role: 'CS2 主播',
    category: 'CS2',
    is_core: 0,
    orbit_tier: 3,
    orbit_angle: 238,
    theme_key: 'sky-blossom',
    accent_color: '#0EA5E9',
    tagline: '晴空樱花日记星 · 夏日汽水般的元气宇宙',
    bio: '牛牛传媒 CS2 主播，元气清澈、直播间互动感满满。欢迎爽儿们来补课名场面切片、逛表情包库和留下应援留言。',
    schedule_text: '晚间不定期开播',
    announcement: '晴空万里！欢迎来到小爽的夏日樱花日记星球，留下一句气泡应援吧！',
    tags: ['晴空樱花日记', '爽儿', 'CS2'],
  },
];

export const STAR_BY_SLUG = new Map(STAR_ROSTER.map((s) => [s.slug, s]));
export const STAR_BY_ROOM = new Map(STAR_ROSTER.map((s) => [s.room_id, s]));

const RESIDENT_LEVEL_PRIORITY = Object.freeze(['graduate', 'star', 'planet', 'satellite', 'calf']);
const RESIDENT_LEVEL_PROGRESSION = Object.freeze(['calf', 'satellite', 'planet', 'star', 'graduate']);

export function formatResidentNo(memberId) {
  if (memberId === null || memberId === '' || typeof memberId === 'boolean') return '';
  const n = Number(memberId);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) return '';
  return 'NN-' + String(Math.trunc(n)).padStart(6, '0');
}

export function normalizeHomeStarSlug(rawSlug) {
  if (rawSlug === null || rawSlug === undefined || rawSlug === '') return '';
  if (typeof rawSlug !== 'string') return null;
  const slug = rawSlug.trim().toLowerCase();
  if (!slug) return '';
  return STAR_BY_SLUG.has(slug) ? slug : null;
}

export const COSMETIC_CATALOG = Object.freeze([
  { id: 'title-niuniu-veteran', category: 'title', obtain_type: 'shop', name: '牛牛老住户', subtitle: '在牛牛宇宙留下足迹', description: '专属会员称号，展示你的老住户身份。', price: 35, rarity: '普通', icon: '✦' },
  { id: 'title-meme-scholar', category: 'title', obtain_type: 'shop', name: '名场面研究员', subtitle: '梗点捕捉能力认证', description: '献给认真补课、熟悉名场面的水友。', price: 75, rarity: '稀有', icon: '⌘' },
  { id: 'title-cosmos-legend', category: 'title', obtain_type: 'shop', name: '牛牛宇宙传说', subtitle: '星际级收藏称号', description: '高阶收藏称号，彰显你的宇宙资历。', price: 160, rarity: '典藏', icon: '♛' },
  { id: 'frame-golden-orbit', category: 'frame', obtain_type: 'shop', name: '鎏金轨道', subtitle: '暖金星环头像框', description: '多层金属镶边、细密高光与星芒装饰，可在数据查询和应援中展示。', price: 65, rarity: '普通', icon: '◎' },
  { id: 'frame-nebula', category: 'frame', obtain_type: 'shop', name: '星云漫游', subtitle: '紫蓝星云头像框', description: '多层金属镶边、细密高光与星芒装饰，可在数据查询和应援中展示。', price: 115, rarity: '稀有', icon: '✧' },
  { id: 'frame-supernova', category: 'frame', obtain_type: 'shop', name: '超新星', subtitle: '高亮爆发头像框', description: '多层金属镶边、细密高光与星芒装饰，可在数据查询和应援中展示。', price: 220, rarity: '典藏', icon: '✹' },
  { id: 'badge-first-light', category: 'badge', obtain_type: 'shop', name: '初见星光', subtitle: '牛牛宇宙启程纪念', description: '记录你成为牛牛宇宙水友的第一枚勋章。', price: 25, rarity: '普通', icon: '★' },
  { id: 'badge-exam-master', category: 'badge', obtain_type: 'shop', name: '名场面通关者', subtitle: '居民认证考试纪念勋章', description: '纪念你在牛牛宇宙居民认证考试中的成绩。', price: 65, rarity: '稀有', icon: '◆' },
  { id: 'badge-double-core', category: 'badge', obtain_type: 'shop', name: '双核见证者', subtitle: '双核恒星特别纪念', description: '献给见证牛牛传媒双核故事的水友。', price: 120, rarity: '典藏', icon: '✪' },
  { id: 'frame-egg', category: 'frame', obtain_type: 'shop', name: '铁蛋·紫焰', subtitle: '金紫珐琅蛋壳', description: '多层金属镶边、细密高光与星芒装饰，可在数据查询和应援中展示。', price: 80, rarity: '稀有', icon: '◈' },
  { id: 'frame-bull', category: 'frame', obtain_type: 'shop', name: '牛人·翡翠角', subtitle: '青金牛角星环', description: '多层金属镶边、细密高光与星芒装饰，可在数据查询和应援中展示。', price: 80, rarity: '稀有', icon: '◇' },
  { id: 'frame-dual', category: 'frame', obtain_type: 'shop', name: '蛋牛·双核共振', subtitle: '双阵营交错光环', description: '多层金属镶边、细密高光与星芒装饰，可在数据查询和应援中展示。', price: 240, rarity: '典藏', icon: '✦' },
  { id: 'nick-egg', category: 'nickname', obtain_type: 'shop', name: '铁蛋紫金', subtitle: '紫金渐变昵称', description: '专属渐变字色与轻微流光，站内数据查询与应援同步展示。', price: 55, rarity: '稀有', icon: '◈' },
  { id: 'nick-bull', category: 'nickname', obtain_type: 'shop', name: '牛人翡翠', subtitle: '翡翠青绿昵称', description: '专属渐变字色与轻微流光，站内数据查询与应援同步展示。', price: 55, rarity: '稀有', icon: '◇' },
  { id: 'nick-rose', category: 'nickname', obtain_type: 'shop', name: '星河玫瑰', subtitle: '玫瑰紫蓝昵称', description: '专属渐变字色与轻微流光，站内数据查询与应援同步展示。', price: 85, rarity: '稀有', icon: '✦' },
  { id: 'nick-dual', category: 'nickname', obtain_type: 'shop', name: '双核虹彩', subtitle: '双核炫彩昵称', description: '专属渐变字色与轻微流光，站内数据查询与应援同步展示。', price: 160, rarity: '典藏', icon: '✧' },
  { id: 'nick-gold', category: 'nickname', obtain_type: 'shop', name: '恒星鎏金', subtitle: '金属金昵称', description: '专属渐变字色与轻微流光，站内数据查询与应援同步展示。', price: 110, rarity: '稀有', icon: '★' },
  { id: 'frame-egg-crown', category: 'frame', obtain_type: 'shop', name: '铁蛋·冠冕', subtitle: '紫晶鎏金双层皇冠', description: '紫晶、金丝与星钻构成的典藏蛋壳星环。', price: 175, rarity: '典藏', icon: '♛' },
  { id: 'frame-bull-crown', category: 'frame', obtain_type: 'shop', name: '牛人·翡翠王座', subtitle: '碧玉金角双层星环', description: '翡翠、香槟金和琉璃高光，牛系收藏款。', price: 175, rarity: '典藏', icon: '♜' },
  { id: 'nick-aurora', category: 'nickname', obtain_type: 'shop', name: '蛋牛·极光流彩', subtitle: '晨金、紫晶与翡翠流光', description: '三色流光缓慢过渡，双核收藏昵称。', price: 180, rarity: '典藏', icon: '✦' },
  { id: 'badge-cert-calf', category: 'badge', obtain_type: 'exam', exam_level: 'calf', name: '牛犊居民章', subtitle: '通过初级牛犊认证解锁', description: '通过初级牛犊认证考试自动解锁的居民纪念勋章。', price: 0, rarity: '普通', icon: '✦' },
  { id: 'badge-cert-satellite', category: 'badge', obtain_type: 'exam', exam_level: 'satellite', name: '卫星通行章', subtitle: '通过卫星通行证考试解锁', description: '通过卫星通行证考试自动解锁的居民纪念勋章。', price: 0, rarity: '普通', icon: '◎' },
  { id: 'badge-cert-planet', category: 'badge', obtain_type: 'exam', exam_level: 'planet', name: '行星通行章', subtitle: '通过行星通行证考试解锁', description: '通过行星通行证考试自动解锁的居民纪念勋章。', price: 0, rarity: '稀有', icon: '✧' },
  { id: 'badge-cert-star', category: 'badge', obtain_type: 'exam', exam_level: 'star', name: '恒星通行章', subtitle: '通过恒星通行证考试解锁', description: '通过恒星通行证考试自动解锁的居民纪念勋章。', price: 0, rarity: '典藏', icon: '✹' },
  { id: 'badge-cert-graduate', category: 'badge', obtain_type: 'exam', exam_level: 'graduate', name: '牛大研究生章', subtitle: '通过牛牛传媒研究生准入考试解锁', description: '通过牛牛传媒研究生准入考试自动解锁的最高荣誉纪念勋章。', price: 0, rarity: '典藏', icon: '♛' },
].map((item) => Object.freeze(item)));

export const COSMETIC_BY_ID = new Map(COSMETIC_CATALOG.map((item) => [item.id, item]));
export const EXAM_BADGE_BY_LEVEL = new Map(
  COSMETIC_CATALOG.filter((item) => item.obtain_type === 'exam' && item.exam_level).map((item) => [item.exam_level, item])
);

export function buildResidentCardSummary({ member, passedLevels = [], ownedBadges = [], equippedCosmetics = [] } = {}) {
  const passedSet = new Set(
    (Array.isArray(passedLevels) ? passedLevels : [])
      .map((lv) => String(lv || ''))
      .filter((lv) => Object.hasOwn(LEVELS, lv))
  );
  const orderedPassed = RESIDENT_LEVEL_PROGRESSION.filter((lv) => passedSet.has(lv));
  const highestLevel = RESIDENT_LEVEL_PRIORITY.find((lv) => passedSet.has(lv)) || null;
  const highestCert = highestLevel ? String(LEVELS[highestLevel].certificate || '') : '';
  const normalizedHome = normalizeHomeStarSlug(member && member.home_star_slug ? String(member.home_star_slug) : '');
  const star = normalizedHome ? STAR_BY_SLUG.get(normalizedHome) : null;
  const seenBadges = new Set();
  const badges = [];
  for (const row of (Array.isArray(ownedBadges) ? ownedBadges : [])) {
    const id = String((row && (row.item_id || row.id)) || '');
    if (!id || seenBadges.has(id)) continue;
    const item = COSMETIC_BY_ID.get(id);
    if (!item || item.category !== 'badge') continue;
    seenBadges.add(id);
    badges.push({
      id: item.id,
      name: item.name,
      subtitle: item.subtitle,
      icon: item.icon,
      rarity: item.rarity,
      obtain_type: item.obtain_type,
      exam_level: item.exam_level || null,
      equipped: Boolean(row && row.equipped),
    });
  }
  const seenEquipped = new Set();
  const equipped = [];
  for (const row of (Array.isArray(equippedCosmetics) ? equippedCosmetics : [])) {
    const id = String((row && (row.item_id || row.id)) || '');
    if (!id || seenEquipped.has(id)) continue;
    const item = COSMETIC_BY_ID.get(id);
    if (!item) continue;
    seenEquipped.add(id);
    equipped.push({
      item_id: item.id,
      category: item.category,
      name: item.name,
      icon: item.icon,
      rarity: item.rarity,
    });
  }
  return {
    resident_no: formatResidentNo(member && member.id),
    display_name: String((member && (member.huya_nick || member.display_name || member.username)) || '牛牛居民'),
    huya_bound: Boolean(member && member.huya_uid),
    huya_nick: String((member && member.huya_nick) || ''),
    home_star: star
      ? {
          slug: star.slug,
          name: star.name,
          badge_name: star.badge_name,
          accent_color: star.accent_color,
        }
      : null,
    passed_levels: orderedPassed,
    highest_level: highestLevel,
    highest_certificate: highestCert,
    badges,
    equipped,
  };
}

async function syncPassedExamBadges(db, memberId) {
  const mid = Number(memberId);
  if (!Number.isSafeInteger(mid) || mid <= 0) return [];
  const passedRows = await db.qAll(
    "SELECT DISTINCT level FROM member_exam_attempts WHERE member_id = ? AND status = 'completed' AND score >= 80",
    mid
  );
  const passedLevels = passedRows
    .map((r) => String((r && r.level) || ''))
    .filter((lv) => Object.hasOwn(LEVELS, lv));
  if (!passedLevels.length) return [];
  const existingRows = await db.qAll(
    "SELECT item_id FROM member_cosmetics WHERE member_id = ? AND category = 'badge'",
    mid
  );
  const ownedSet = new Set(existingRows.map((r) => String((r && r.item_id) || '')));
  const nowMs = Date.now();
  for (const lv of passedLevels) {
    const badge = EXAM_BADGE_BY_LEVEL.get(lv);
    if (!badge || ownedSet.has(badge.id)) continue;
    await db.qRun(
      "INSERT INTO member_cosmetics (member_id, item_id, category, equipped, created_at) VALUES (?, ?, 'badge', 0, ?) ON CONFLICT (member_id, item_id) DO NOTHING",
      mid, badge.id, nowMs
    );
    ownedSet.add(badge.id);
  }
  return passedLevels;
}

const MAX_JSON_BODY = 12 * 1024 * 1024; // 12MB（支持最大 8MB 图片 base64 上传）
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024; // 流式直写磁盘上限 8MB，避免 base64 展开爆内存
const MAX_STATIC_UPLOAD_BYTES = 2 * 1024 * 1024;
const MAX_GIF_UPLOAD_BYTES = 3 * 1024 * 1024;
const SESSION_TTL_MS = 14 * 24 * 3600 * 1000;
const MEMBER_SESSION_TTL_MS = 30 * 24 * 3600 * 1000;
const HUYA_CODE_TTL_MS = 5 * 60 * 1000;
const HUYA_RESET_COOLDOWN_MS = 60 * 1000;
const PRIVACY_CACHE_TTL_MS = 15 * 1000;
const CAPTCHA_MAX = 5000;
const CAPTCHA_TTL_MS = 5 * 60 * 1000;
const MAX_SCRYPT_CONCURRENCY = 2;
const MAX_SCRYPT_QUEUE = 16;
const scryptAsync = promisify(crypto.scrypt);
let scryptActive = 0;
const scryptQueue = [];

function withScryptSlot(fn) {
  return new Promise((resolve, reject) => {
    const run = async () => {
      scryptActive++;
      try {
        resolve(await fn());
      } catch (e) {
        reject(e);
      } finally {
        scryptActive--;
        const next = scryptQueue.shift();
        if (next) next();
      }
    };
    if (scryptActive < MAX_SCRYPT_CONCURRENCY) {
      run();
    } else if (scryptQueue.length < MAX_SCRYPT_QUEUE) {
      scryptQueue.push(run);
    } else {
      const err = new Error('SCRYPT_BUSY');
      err.code = 'SCRYPT_BUSY';
      reject(err);
    }
  });
}

async function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await withScryptSlot(() => scryptAsync(String(plain), salt, 64));
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

async function verifyPassword(plain, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  let derived;
  try {
    derived = await withScryptSlot(() => scryptAsync(String(plain), salt, 64));
  } catch (e) {
    if (e && e.code === 'SCRYPT_BUSY') throw e;
    return false;
  }
  try {
    const target = Buffer.from(hex, 'hex');
    if (derived.length !== target.length) return false;
    return crypto.timingSafeEqual(derived, target);
  } catch {
    return false;
  }
}

const RESERVED_USER_PREFIXES = ['admin', 'root', 'system', 'super_admin', '官方', '管理员', '神秘水友'];
const MEMBER_USERNAME_RE = /^[\u4e00-\u9fa5a-zA-Z0-9_]{3,24}$/;
const MEMBER_CTRL_RE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

function normalizeMemberUsername(raw) {
  const normalized = String(raw == null ? '' : raw).normalize('NFKC').replace(MEMBER_CTRL_RE, '').trim();
  const len = Array.from(normalized).length;
  if (len < 3 || len > 24 || !MEMBER_USERNAME_RE.test(normalized)) {
    return { ok: false, error: '用户名须为 3–24 位中英文、数字或下划线' };
  }
  const lower = normalized.toLowerCase();
  for (const prefix of RESERVED_USER_PREFIXES) {
    if (lower.startsWith(prefix.toLowerCase())) {
      return { ok: false, error: '该用户名为系统保留前缀，请更换其他名称' };
    }
  }
  return { ok: true, username: normalized, username_lower: lower };
}

function validateMemberPassword(raw) {
  const pw = String(raw == null ? '' : raw);
  if (pw.length < 6 || pw.length > 72) {
    return { ok: false, error: '密码长度须为 6–72 位字符' };
  }
  return { ok: true, password: pw };
}

function sanitizeMember(row) {
  if (!row) return null;
  const huyaUid = row.huya_uid ? String(row.huya_uid) : null;
  const lbVis = ['anonymous', 'masked', 'public'].includes(String(row.leaderboard_visibility))
    ? String(row.leaderboard_visibility)
    : 'anonymous';
  return {
    id: Number(row.id),
    resident_no: formatResidentNo(row.id),
    username: String(row.username),
    display_name: String(row.display_name || row.username),
    huya_uid: huyaUid,
    huya_nick: String(row.huya_nick || ''),
    huya_avatar: String(row.huya_avatar || ''),
    bound: Boolean(huyaUid),
    bound_at: Number(row.bound_at) || 0,
    home_star_slug: String(row.home_star_slug || ''),
    leaderboard_visibility: lbVis,
    profile_public: Number(row.profile_public) === 1,
    created_at: Number(row.created_at) || 0,
    last_login_at: Number(row.last_login_at) || 0,
  };
}

function detectImageType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) {
    return { ext: '.png', ct: 'image/png' };
  }
  // JPEG
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) {
    return { ext: '.jpg', ct: 'image/jpeg' };
  }
  // GIF
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) {
    return { ext: '.gif', ct: 'image/gif' };
  }
  // WebP
  if (
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) {
    return { ext: '.webp', ct: 'image/webp' };
  }
  return null;
}

function safeStr(v, maxLen = 200) {
  return Array.from(String(v == null ? '' : v).trim()).slice(0, maxLen).join('');
}

export function sanitizeNoticeLink(raw) {
  const s = safeStr(raw, 120);
  if (!s) return '';
  if (/^(#|\/(?!\/)|https?:\/\/)/i.test(s)) return s;
  return '';
}

const SITE_NOTICE_TONES = new Set(['info', 'warn', 'alert']);
export function normalizeSiteNotice(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const toneRaw = String(obj.tone || '').trim();
  const tone = SITE_NOTICE_TONES.has(toneRaw) ? toneRaw : 'info';
  const tag = safeStr(obj.tag, 20) || '全站公告';
  const text = safeStr(obj.text, 240);
  const link = sanitizeNoticeLink(obj.link);
  const link_text = link ? (safeStr(obj.link_text, 24) || '查看详情') : '';
  const enabled = Boolean(obj.enabled) && Boolean(text);
  const dismissible = obj.dismissible !== false;
  const updatedNum = Number(obj.updated_at);
  const updated_at = Number.isFinite(updatedNum) && updatedNum > 0 ? Math.trunc(updatedNum) : 0;
  const updated_by = safeStr(obj.updated_by, 32);
  return { enabled, tone, tag, text, link, link_text, dismissible, updated_at, updated_by };
}

export function publicSiteNotice(notice) {
  const n = normalizeSiteNotice(notice);
  if (!n.enabled || !n.text) return null;
  return {
    enabled: true,
    tone: n.tone,
    tag: n.tag,
    text: n.text,
    link: n.link,
    link_text: n.link_text,
    dismissible: n.dismissible,
    updated_at: n.updated_at,
  };
}

async function readResponseBufferBounded(upstream, maxBytes) {
  const declared = Number(upstream.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    try { await upstream.body?.cancel(); } catch {}
    throw new Error('UPSTREAM_TOO_LARGE');
  }
  if (!upstream.body || typeof upstream.body.getReader !== 'function') {
    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.length > maxBytes) throw new Error('UPSTREAM_TOO_LARGE');
    return buf;
  }
  const reader = upstream.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
      total += chunk.length;
      if (total > maxBytes) {
        try { await reader.cancel(); } catch {}
        throw new Error('UPSTREAM_TOO_LARGE');
      }
      chunks.push(chunk);
    }
  } finally {
    try { reader.releaseLock(); } catch {}
  }
  return Buffer.concat(chunks, total);
}

function hashClientIp(ip) {
  return crypto.createHash('sha1').update(String(ip || 'unknown')).digest('hex').slice(0, 12);
}

// 轻量内容防线：拦截广告引流、灰黑产违禁词与手机号/身份证隐私泄露
const SPAM_AD_RE = /(加微|加v|威信|v信|微信号|wx[:：\s]*[a-z0-9_-]{5,}|代刷|代充|刷钻|外挂|透视自瞄|辅助软件|博彩|赌博|时时彩|棋牌代理|菠菜|裸聊|约炮|色情|刷单|兼职日结|网贷|办证|代开发票|telegram|t\.me\/|qq群\s*\d{6,}|加群\s*\d{6,})/i;
const PHONE_LEAK_RE = /(?<!\d)1[3-9]\d{9}(?!\d)/;
const IDCARD_LEAK_RE = /(?<!\d)[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/;
const UNSAFE_URL_RE = /(?:https?:\/\/|www\.)\S+/i;

function checkSubmissionSafety(fields, opts = {}) {
  const joined = fields.map((x) => String(x || '')).join(' ');
  const compact = joined.replace(/[\s\-_.*·•|\/\\]+/g, '');
  if (SPAM_AD_RE.test(joined) || SPAM_AD_RE.test(compact)) {
    return { ok: false, error: '内容包含疑似广告引流或违规词，请修改后再提交' };
  }
  if (PHONE_LEAK_RE.test(joined) || IDCARD_LEAK_RE.test(joined)) {
    return { ok: false, error: '为保护隐私，请勿在公开投稿中包含手机号或身份证号' };
  }
  if (!opts.allowUrl && UNSAFE_URL_RE.test(joined)) {
    return { ok: false, error: '应援留言/梗百科暂不支持附带外部网址链接哦' };
  }
  return { ok: true };
}

function safeHttpUrl(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    return u.toString().slice(0, 800);
  } catch {
    return '';
  }
}

function safeClipUrl(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return '';
  if (s.startsWith('/uploads/') && !s.includes('..') && !s.includes('\\') && /\.(?:mp4|webm)$/i.test(s)) return s.slice(0, 200);
  return safeHttpUrl(s);
}

function safeImageUrl(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return '';
  if (s.startsWith('/uploads/') && !s.includes('..') && !s.includes('\\')) return s.slice(0, 200);
  if (s.startsWith('/assets/') && !s.includes('..') && !s.includes('\\')) return s.slice(0, 200);
  return safeHttpUrl(s);
}

function normalizeContributorLink(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return '';
  if (/^(?:space\.bilibili\.com|b23\.tv|www\.bilibili\.com|live\.bilibili\.com|www\.huya\.com|www\.douyin\.com|github\.com|weibo\.com)\//i.test(s)) {
    return safeHttpUrl(`https://${s}`);
  }
  return safeHttpUrl(s);
}

function detectContributorLinkLabel(url, explicit) {
  const custom = safeStr(explicit, 20);
  if (custom) return custom;
  const s = String(url || '').trim();
  if (!s) return '';
  try {
    const host = new URL(s).hostname.toLowerCase();
    if (host === 'b23.tv' || host === 'bilibili.com' || host.endsWith('.bilibili.com')) return 'B站主页';
    if (host === 'huya.com' || host.endsWith('.huya.com')) return '虎牙直播间';
    if (host === 'douyin.com' || host.endsWith('.douyin.com')) return '抖音主页';
    if (host === 'weibo.com' || host.endsWith('.weibo.com')) return '微博主页';
    if (host === 'github.com' || host.endsWith('.github.com')) return 'GitHub';
    return '个人主页';
  } catch {
    return '';
  }
}

function parseCookies(req) {
  const out = {};
  const raw = String(req.headers.cookie || '');
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (!k) continue;
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function isHttpsReq(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https' || Boolean(req.socket && req.socket.encrypted);
}

function buildCookie(name, val, maxAgeSec, req, pathStr = '/') {
  const sec = isHttpsReq(req) ? '; Secure' : '';
  return `${name}=${encodeURIComponent(String(val == null ? '' : val))}; Path=${pathStr}; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${sec}`;
}

function extractUrlHost(raw) {
  try {
    return new URL(String(raw || '')).host.toLowerCase();
  } catch {
    return '';
  }
}

function verifySameOriginPost(req, res, sendJson, opts = null) {
  const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  const ct = String(req.headers['content-type'] || '').toLowerCase();
  const origin = String(req.headers.origin || '').trim();
  const referer = String(req.headers.referer || '').trim();
  const hasBody = Number(req.headers['content-length'] || 0) > 0;
  const allowAudio = Boolean(opts && opts.allowAudioStream);
  const ctOk = ct.includes('application/json') || (allowAudio && (ct.includes('audio/mpeg') || ct.includes('audio/mp3')));

  if (origin) {
    const originHost = extractUrlHost(origin);
    if (!originHost || !reqHost || originHost !== reqHost) {
      sendJson(res, 403, { error: '非法跨站请求' });
      return false;
    }
  } else if (referer) {
    const refHost = extractUrlHost(referer);
    if (!refHost || !reqHost || refHost !== reqHost) {
      sendJson(res, 403, { error: '非法跨站请求' });
      return false;
    }
  } else if (!ctOk) {
    sendJson(res, 403, { error: '非法跨站请求' });
    return false;
  }

  if (hasBody && !ctOk) {
    sendJson(res, 403, { error: '非法跨站请求' });
    return false;
  }
  return true;
}

function readJsonBody(req, maxBytes = MAX_JSON_BODY, { destroyOnLimit = true } = {}) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      if (total > maxBytes) return;
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        // Opt-in callers drain the remaining bytes so the client can receive 413.
        if (destroyOnLimit) req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (total > maxBytes) return;
      if (!chunks.length) { resolve({}); return; }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function safeJsonParse(raw, fallback) {
  try { return JSON.parse(raw); } catch { return fallback; }
}

function detectPlatform(urlStr) {
  const s = String(urlStr || '').toLowerCase();
  if (s.includes('bilibili.com') || s.includes('b23.tv')) return 'bilibili';
  if (s.includes('douyin.com') || s.includes('iesdouyin.com')) return 'douyin';
  if (s.includes('huya.com')) return 'huya';
  if (s.includes('xiaohongshu.com') || s.includes('xhslink.com')) return 'xhs';
  return 'other';
}

export async function createCosmosService({ db, dataDir, log, getLiveOverviewToday, getLivePulse, getUserChatCountInRoom, checkRateLimit, checkRateLimitInfo, getClientIp, onHiddenUidsChange, onPrivacyStateChange, onDigestChange, biliSyncOptions, edgeCache, invalidationBus, sendResponse }) {
  const edge = edgeCache || createEdgeCache('');
  const bus = invalidationBus || { notify() {}, close() {} };
  function notifyDigestChange() {
    if (typeof onDigestChange === 'function') {
      try { onDigestChange(); } catch {}
    }
  }
  const precompress = String(process.env.NNCM_PRECOMPRESS ?? '1').trim() !== '0';
  const mediaMode = String(process.env.NNCM_MEDIA_MODE || 'inproc').trim().toLowerCase();
  const biliSyncInApi = String(process.env.NNCM_BILI_SYNC_IN_API ?? '1').trim() !== '0';
  const rawSessionCacheMs = process.env.NNCM_SESSION_CACHE_MS;
  const defaultSessionCacheMs = process.env.NODE_ENV === 'production' ? 5000 : 0;
  const sessionCacheMs = (rawSessionCacheMs === undefined || rawSessionCacheMs === '')
    ? defaultSessionCacheMs
    : Math.max(0, Number.parseInt(rawSessionCacheMs, 10) || 0);
  const SESSION_CACHE_MAX = 10000;
  const sessionCache = new Map();

  function sendPublicEntry(req, res, entry, sendJson, extraHeaders = {}) {
    if (typeof sendResponse === 'function') {
      sendResponse(req, res, entry, { headers: extraHeaders });
      return;
    }
    sendJson(res, 200, entry.rawBuf.toString('utf8'), extraHeaders);
  }

  function sessionCacheGet(key) {
    if (sessionCacheMs <= 0) return undefined;
    const hit = sessionCache.get(key);
    if (!hit) return undefined;
    if (hit.exp <= Date.now()) {
      sessionCache.delete(key);
      return undefined;
    }
    sessionCache.delete(key);
    sessionCache.set(key, hit);
    return hit.value;
  }

  function sessionCacheSet(key, kind, userId, value, expiresAt) {
    if (sessionCacheMs <= 0 || !value) return;
    const now = Date.now();
    const exp = Math.min(now + sessionCacheMs, Number(expiresAt) || (now + sessionCacheMs));
    if (exp <= now) return;
    if (sessionCache.has(key)) sessionCache.delete(key);
    while (sessionCache.size >= SESSION_CACHE_MAX) {
      const oldest = sessionCache.keys().next().value;
      if (oldest === undefined) break;
      sessionCache.delete(oldest);
    }
    sessionCache.set(key, { value, exp, kind, userId: Number(userId) || 0 });
  }

  function evictSessionToken(kind, token, { broadcast = true } = {}) {
    const t = String(token || '').trim();
    if (!t) return;
    sessionCache.delete(`${kind}:${t}`);
    if (broadcast) bus.notify('session', `${kind}:t:${t}`);
  }

  function evictSessionsByUser(kind, userId, { broadcast = true } = {}) {
    const uid = Number(userId) || 0;
    if (uid <= 0) return;
    for (const [k, v] of sessionCache.entries()) {
      if (v.kind === kind && v.userId === uid) sessionCache.delete(k);
    }
    if (broadcast) bus.notify('session', `${kind}:u:${uid}`);
  }

  function getSessionCacheStats() {
    return { size: sessionCache.size, max: SESSION_CACHE_MAX, ttl_ms: sessionCacheMs };
  }
  const rateLimitDetailed = typeof checkRateLimitInfo === 'function'
    ? checkRateLimitInfo
    : (key, bucket, maxReq, windowMs) => {
        const ok = typeof checkRateLimit === 'function' ? Boolean(checkRateLimit(key, bucket, maxReq, windowMs)) : true;
        return { ok, retryAfterSec: ok ? 0 : Math.ceil(windowMs / 1000), remaining: ok ? 1 : 0 };
      };
  const biliEngine = createBiliSyncEngine({ log, ...(biliSyncOptions || {}) });
  const notifyPrivacyChange = (opts = {}) => {
    if (typeof onPrivacyStateChange === 'function') {
      onPrivacyStateChange(opts);
    } else if (typeof onHiddenUidsChange === 'function') {
      onHiddenUidsChange(opts);
    }
  };
  // Private to this API instance. Never fall back to the legacy public directory.
  const quizFile = path.join(dataDir, 'exam-private', 'qiaoqiao-quiz-bank.json');
  let quizList, quizToday, quizLoading, retryQuizAt = 0;
  async function readQuizList() {
    const st = await fs.promises.lstat(quizFile);
    if (!st.isFile() || st.size > 2 ** 20) throw Error();
    const { questions } = JSON.parse(await fs.promises.readFile(quizFile, 'utf8'));
    if (!Array.isArray(questions) || !questions.length || questions.length > 2000 ||
        new Set(questions.map(q => q.id)).size !== questions.length) throw Error();
    return questions;
  }
  const uploadsDir = path.join(dataDir, 'uploads');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(uploadsDir, { recursive: true });
  const mediaPipeline = createMediaPipeline({
    uploadsDir,
    log,
    onDerivativeReady: () => {
      try { invalidateHomeCache(); } catch {}
    },
  });

  const biliCacheDir = path.join(uploadsDir, 'bili_cache');
  fs.mkdirSync(biliCacheDir, { recursive: true });
  const MAX_BILI_CACHE_ENTRIES = 4000;
  const biliCacheFiles = new Map();
  const biliCoverInFlight = new Map();
  function rememberBiliCacheFile(key, filename) {
    if (biliCacheFiles.has(key)) biliCacheFiles.delete(key);
    biliCacheFiles.set(key, filename);
    while (biliCacheFiles.size > MAX_BILI_CACHE_ENTRIES) {
      const oldest = biliCacheFiles.keys().next().value;
      if (!oldest) break;
      biliCacheFiles.delete(oldest);
    }
  }
  try {
    for (const f of fs.readdirSync(biliCacheDir)) {
      const m = f.match(/^([0-9a-f]{40})\.(webp|jpg|jpeg|png|gif)$/i);
      if (m) rememberBiliCacheFile(m[1].toLowerCase(), f);
    }
  } catch {}
  const ghAvatarDir = path.join(uploadsDir, 'gh_avatars');
  fs.mkdirSync(ghAvatarDir, { recursive: true });
  const ghAvatarInFlight = new Map();
  const MAX_GH_AVATAR_FILES = 400;
  const GH_AVATAR_ALLOWED_HOST = /^(?:github\.com|(?:[a-z0-9-]+\.)*githubusercontent\.com)$/i;
  let lastGhAvatarPruneAt = 0;
  function pruneGhAvatarCacheIfNeeded() {
    const nowMs = Date.now();
    if (nowMs - lastGhAvatarPruneAt < 5 * 60 * 1000) return;
    lastGhAvatarPruneAt = nowMs;
    try {
      const files = fs.readdirSync(ghAvatarDir)
        .filter((f) => f.endsWith('.img'))
        .map((f) => {
          const fp = path.join(ghAvatarDir, f);
          try { return { fp, mtimeMs: fs.statSync(fp).mtimeMs }; } catch { return null; }
        })
        .filter(Boolean);
      if (files.length <= MAX_GH_AVATAR_FILES) return;
      files.sort((a, b) => a.mtimeMs - b.mtimeMs);
      for (const item of files.slice(0, files.length - MAX_GH_AVATAR_FILES)) {
        try { fs.unlinkSync(item.fp); } catch {}
      }
    } catch {}
  }

  // ---------- 开源共建者贡献榜（1 小时缓存 + 站内 GitHub 头像代理） ----------
  const GH_REPO = 'Soonkeira/niuniuweb';
  const GH_CACHE_TTL_MS = 3600 * 1000;
  let ghContribCache = { at: 0, list: [] };
  let ghContribInFlight = null;

  async function fetchGithubContributorsCached() {
    const nowMs = Date.now();
    if (ghContribCache.list.length && (nowMs - ghContribCache.at) < GH_CACHE_TTL_MS) {
      return ghContribCache.list;
    }
    if (!ghContribInFlight) {
      ghContribInFlight = (async () => {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 6000);
        try {
          const r = await fetch(`https://api.github.com/repos/${GH_REPO}/contributors?per_page=30`, {
            signal: ctrl.signal,
            headers: {
              'Accept': 'application/vnd.github+json',
              'User-Agent': 'niuniu-cosmos-contributors',
            },
          });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const arr = await r.json();
          if (Array.isArray(arr) && arr.length) {
            const clean = arr
              .filter((x) => x && x.login && x.type !== 'Bot')
              .map((x) => ({
                login: String(x.login),
                contributions: Number(x.contributions) || 0,
                html_url: `https://github.com/${encodeURIComponent(String(x.login))}`,
              }));
            ghContribCache = { at: Date.now(), list: clean };
          }
        } catch {
          // 保持旧缓存或走本地 card.json 兜底
        } finally {
          clearTimeout(t);
          ghContribInFlight = null;
        }
        return ghContribCache.list;
      })();
    }
    if (ghContribCache.list.length) return ghContribCache.list;
    return ghContribInFlight;
  }

  async function buildContributorsList(stars) {
    const [ghList, manualRows] = await Promise.all([
      fetchGithubContributorsCached(),
      db.qAll('SELECT * FROM community_contributors ORDER BY sort_order ASC, id ASC').catch(() => []),
    ]);
    const byLogin = new Map();
    const avVer = Math.floor(Date.now() / 3600000);
    const ensure = (login, displayName) => {
      const key = String(login || displayName || '').toLowerCase();
      if (!key) return null;
      let cur = byLogin.get(key);
      if (!cur) {
        const validGh = /^[a-zA-Z0-9-]{1,39}$/.test(String(login || '')) ? String(login) : '';
        cur = {
          login: validGh || String(displayName || ''),
          name: String(displayName || validGh || ''),
          github: validGh,
          html_url: validGh ? `https://github.com/${encodeURIComponent(validGh)}` : '',
          link_label: validGh ? 'GitHub' : '',
          link_url_2: '',
          link_label_2: '',
          github_url: validGh ? `https://github.com/${encodeURIComponent(validGh)}` : '',
          avatar_proxy: validGh ? `/api/gh-avatar/${encodeURIComponent(validGh)}?v=${avVer}` : '/assets/logo.png',
          contributions: 0,
          role: '社区共建者',
          note: '',
          stars: [],
          is_founder: false,
          is_manual: false,
          sort_order: 100,
          hidden: false,
        };
        byLogin.set(key, cur);
      }
      return cur;
    };

    const founder = ensure('Soonkeira', 'Soonkeira');
    founder.is_founder = true;
    founder.sort_order = 0;
    founder.role = '项目发起 · 全栈架构';
    founder.note = '牛牛宇宙框架、实时数据中心与开源维护';

    for (const g of ghList) {
      const item = ensure(g.login, g.login);
      if (item) {
        item.contributions = Math.max(item.contributions, Number(g.contributions) || 0);
      }
    }

    for (const st of stars) {
      if (st.is_core) continue;
      const bList = Array.isArray(st.builders) && st.builders.length ? st.builders : (st.builder ? [st.builder] : []);
      if (!bList.length) continue;
      const cleanStarName = String(st.name || st.slug).replace(/【牛牛】/g, '');
      for (const b of bList) {
        if (!b || !b.name) continue;
        const item = ensure(b.github || b.name, b.name);
        if (!item) continue;
        if (!item.stars.some((x) => x.slug === st.slug)) {
          item.stars.push({
            slug: st.slug,
            name: cleanStarName,
            accent_color: st.card_accent_color || st.accent_color || '#FF6A1A',
          });
        }
        if (!item.is_founder) {
          item.role = item.stars.length > 1
            ? `${item.stars[0].name} 等 ${item.stars.length} 站共建`
            : `${cleanStarName} 独立站共建`;
          if (b.note) {
            const notes = item.note ? item.note.split(' · ') : [];
            if (!notes.includes(b.note)) notes.push(b.note);
            item.note = notes.slice(0, 3).join(' · ');
          }
        }
      }
    }

    for (const row of manualRows) {
      const mName = safeStr(row.name, 32);
      if (!mName) continue;
      const rawGh = String(row.github || '').trim().replace(/^@/, '');
      const validGh = /^[a-zA-Z0-9-]{1,39}$/.test(rawGh) ? rawGh : '';
      let item = null;
      if (validGh) {
        item = ensure(validGh, mName);
      } else {
        const nameKey = mName.toLowerCase();
        if (byLogin.has(nameKey) && !byLogin.get(nameKey).is_founder) {
          item = byLogin.get(nameKey);
        } else {
          const mKey = `manual:${row.id}`;
          item = {
            login: mName,
            name: mName,
            github: '',
            html_url: '',
            link_label: '',
            link_url_2: '',
            link_label_2: '',
            github_url: '',
            avatar_proxy: '/assets/logo.png',
            contributions: 0,
            role: '社区共建者',
            note: '',
            stars: [],
            is_founder: false,
            is_manual: true,
            sort_order: 100,
            hidden: false,
          };
          byLogin.set(mKey, item);
        }
      }
      if (!item) continue;
      item.is_manual = true;
      item.name = mName;
      if (Number(row.hidden) === 1) {
        item.hidden = true;
        continue;
      }
      const mRole = safeStr(row.role, 40);
      if (mRole) item.role = mRole;
      const mNote = safeStr(row.note, 200);
      if (mNote) item.note = mNote;
      const mSort = Number(row.sort_order);
      if (Number.isFinite(mSort)) item.sort_order = Math.trunc(mSort);
      const mAvatar = safeImageUrl(row.avatar_url);
      if (mAvatar) {
        item.avatar_proxy = mAvatar;
      } else if (validGh && (!item.avatar_proxy || item.avatar_proxy === '/assets/logo.png')) {
        item.avatar_proxy = `/api/gh-avatar/${encodeURIComponent(validGh)}?v=${avVer}`;
      }
      const mLink = normalizeContributorLink(row.link_url);
      if (mLink) {
        item.html_url = mLink;
        item.link_label = detectContributorLinkLabel(mLink, row.link_label);
      } else if (validGh) {
        item.html_url = `https://github.com/${encodeURIComponent(validGh)}`;
        item.link_label = safeStr(row.link_label, 20) || 'GitHub';
      }
      const mLink2 = normalizeContributorLink(row.link_url_2);
      if (mLink2) {
        item.link_url_2 = mLink2;
        item.link_label_2 = detectContributorLinkLabel(mLink2, row.link_label_2);
      }
      item.github_url = validGh ? `https://github.com/${encodeURIComponent(validGh)}` : '';
    }

    return Array.from(byLogin.values())
      .filter((x) => !x.hidden)
      .sort((a, b) => {
        if (a.is_founder !== b.is_founder) return a.is_founder ? -1 : 1;
        const aIsGh = a.contributions > 0 || Boolean(a.github);
        const bIsGh = b.contributions > 0 || Boolean(b.github);
        if (aIsGh !== bIsGh) return aIsGh ? -1 : 1;
        if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
        if (b.stars.length !== a.stars.length) return b.stars.length - a.stars.length;
        return b.contributions - a.contributions;
      });
  }

  async function fetchGithubAvatarUpstream(login) {
    let curUrl = `https://github.com/${encodeURIComponent(login)}.png?size=120`;
    for (let hops = 0; hops <= 2; hops++) {
      const parsed = new URL(curUrl);
      if (parsed.protocol !== 'https:' || !GH_AVATAR_ALLOWED_HOST.test(parsed.hostname)) {
        return null;
      }
      const upstream = await fetch(parsed.toString(), {
        signal: AbortSignal.timeout(8000),
        redirect: 'manual',
        headers: { 'User-Agent': 'niuniu-cosmos-avatar' },
      });
      if (upstream.status >= 300 && upstream.status < 400) {
        const loc = upstream.headers.get('location');
        try { await upstream.body?.cancel(); } catch {}
        if (!loc || hops === 2) return null;
        curUrl = new URL(loc, parsed).toString();
        continue;
      }
      if (!upstream.ok) {
        try { await upstream.body?.cancel(); } catch {}
        return null;
      }
      const buf = await readResponseBufferBounded(upstream, 512 * 1024);
      const info = detectImageType(buf);
      if (!info || buf.length <= 100) return null;
      return { buf, info };
    }
    return null;
  }

  async function serveGithubAvatar(req, res, rawLogin) {
    const login = String(rawLogin || '').trim();
    if (!/^[a-zA-Z0-9-]{1,39}$/.test(login)) {
      res.writeHead(400, { 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
    const cacheKey = login.toLowerCase();
    const cacheFile = path.join(ghAvatarDir, `${cacheKey}.img`);
    try {
      const st = fs.statSync(cacheFile);
      if (st.isFile() && st.size > 100 && (Date.now() - st.mtimeMs) < 3600 * 1000) {
        const buf = fs.readFileSync(cacheFile);
        const info = detectImageType(buf);
        if (info) {
          const etag = `"ghav-${crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12)}"`;
          res.writeHead(200, {
            'Content-Type': info.ct,
            'Content-Length': buf.length,
            'ETag': etag,
            'Cache-Control': 'public, max-age=600, must-revalidate',
          });
          res.end(req.method === 'HEAD' ? undefined : buf);
          return;
        }
      }
    } catch {}

    if (!checkRateLimit(getClientIp(req), 'gh_avatar', 60, 60 * 1000)) {
      res.writeHead(429, { 'Cache-Control': 'no-store' });
      res.end();
      return;
    }

    try {
      let pending = ghAvatarInFlight.get(cacheKey);
      if (!pending) {
        pending = fetchGithubAvatarUpstream(login)
          .then((fetched) => {
            if (fetched) {
              try {
                const tmpPath = `${cacheFile}.${process.pid}.${Date.now()}.tmp`;
                fs.writeFileSync(tmpPath, fetched.buf);
                fs.chmodSync(tmpPath, 0o644);
                fs.renameSync(tmpPath, cacheFile);
                pruneGhAvatarCacheIfNeeded();
              } catch {}
            }
            return fetched;
          })
          .finally(() => {
            if (ghAvatarInFlight.get(cacheKey) === pending) ghAvatarInFlight.delete(cacheKey);
          });
        ghAvatarInFlight.set(cacheKey, pending);
      }
      const fetched = await pending;
      if (!fetched) {
        res.writeHead(302, { Location: '/assets/logo.png', 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      const etag = `"ghav-${crypto.createHash('sha1').update(fetched.buf).digest('hex').slice(0, 12)}"`;
      res.writeHead(200, {
        'Content-Type': fetched.info.ct,
        'Content-Length': fetched.buf.length,
        'ETag': etag,
        'Cache-Control': 'public, max-age=600, must-revalidate',
      });
      res.end(req.method === 'HEAD' ? undefined : fetched.buf);
    } catch {
      res.writeHead(302, { Location: '/assets/logo.png', 'Cache-Control': 'no-store' });
      res.end();
    }
  }

  function defaultModulesFor(row) {
    const cleanName = String(row.name || '').replace(/【牛牛】/g, '');
    const cat = row.category || 'CS2';
    const badge = row.badge_name || '水友';
    const schedule = [
      { day: '周一', time: '20:00 - 23:30', content: `${cat} 日常排位 / 互动`, off: false },
      { day: '周二', time: '20:00 - 23:30', content: `${cat} 娱乐开黑 / 弹幕整活`, off: false },
      { day: '周三', time: '20:00 - 23:30', content: `${cat} 上分冲刺`, off: false },
      { day: '周四', time: '休', content: '固定休息（以公告为准）', off: true },
      { day: '周五', time: '20:00 - 24:00', content: '周末狂欢场 / 组排连麦', off: false },
      { day: '周六', time: '19:30 - 24:00', content: `${cat} 水友赛 / 节目效果`, off: false },
      { day: '周日', time: '20:00 - 23:30', content: '轻松聊天局 / 复盘总结', off: false },
    ];
    const notices = [
      { date: '置顶', kind: '活动', text: row.announcement || `欢迎来到 ${cleanName} 主页！名场面切片、高清写真与表情包持续征集中。`, link: '#/submit', link_text: '去投稿' },
      { date: '常驻', kind: '公告', text: `${row.schedule_text || '晚间常驻开播'}，临时请假或加播将第一时间更新在这里。`, link: '#/wall', link_text: '去留言' },
    ];
    const persona = [
      { title: `${cat} 实力担当`, desc: `牛牛传媒 ${cat} 频道核心主播，日常操作与直播间互动节奏感十足。`, quote: `「欢迎来到 ${cleanName} 直播间！」` },
      { title: `粉丝牌 · ${badge}`, desc: `弹幕氛围融洽又爱整活，新来的朋友刷几句就能快速融入 ${badge} 大家庭。`, quote: `「${badge} 集合，今天不准提前下班！」` },
      { title: '高能节目效果', desc: '无论是逆风翻盘还是欢乐整活，名场面切片和表情包都持续更新在站点里。', quote: '「这波切片素材有了！」' },
    ];
    const milestones = [
      { year: 'CHAPTER 01', date: '加入牛牛', title: '加入牛牛传媒', desc: `正式亮相虎牙 ${row.room_id} 直播间，开启 ${cat} 直播之旅。`, stamp: 'ORIGIN' },
      { year: 'CHAPTER 02', date: '粉丝集结', title: `${badge} 粉丝牌成长`, desc: '直播间弹幕活跃度持续攀升，形成独具特色的黑话与互动文化。', stamp: 'GROWING' },
      { year: 'NOW', date: '主页上线', title: '牛牛宇宙专属主页上线', desc: '实时接入虎牙数据看板，名场面放映室、写真画廊与应援墙正式开放。', stamp: 'LIVE NOW' },
    ];
    return { schedule, notices, persona, milestones };
  }

  // 1. 初始化 10 位主播默认档案（幂等，不覆盖管理员已修改内容）
  const now = Date.now();
  for (const s of STAR_ROSTER) {
    await db.qRun(
      `INSERT INTO star_profiles (
         slug, room_id, name, badge_name, role, category, is_core, orbit_tier, orbit_angle,
         theme_key, accent_color, tagline, bio, schedule_text, announcement, tags_json, cover_url, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?)
       ON CONFLICT (slug) DO NOTHING`,
      s.slug, s.room_id, s.name, s.badge_name, s.role, s.category, s.is_core, s.orbit_tier, s.orbit_angle,
      s.theme_key, s.accent_color, s.tagline, s.bio, s.schedule_text, s.announcement,
      JSON.stringify(s.tags || []), now
    );
  }

  // 2. 初始化总站长账号（仅当 admin_users 为空时创建一次）
  const adminCountRow = await db.qGet('SELECT COUNT(*) AS c FROM admin_users');
  if (!adminCountRow || Number(adminCountRow.c) === 0) {
    const initUser = safeStr(process.env.COSMOS_ADMIN_USER || 'admin', 32) || 'admin';
    const initPass = String(process.env.COSMOS_ADMIN_PASSWORD || '').trim() || crypto.randomBytes(9).toString('base64url');
    await db.qRun(
      `INSERT INTO admin_users (username, display_name, password_hash, role, allowed_stars, disabled, created_at)
       VALUES (?, ?, ?, 'super_admin', '["*"]', 0, ?)`,
      initUser, '牛牛宇宙总站长', await hashPassword(initPass), now
    );
    const credFile = path.join(dataDir, '.cosmos_init_admin.txt');
    try {
      fs.writeFileSync(credFile, `username=${initUser}\npassword=${initPass}\ncreated_at=${new Date(now).toISOString()}\n`, { mode: 0o600 });
    } catch {}
    log(`[cosmos] initialized super_admin account "${initUser}" (credentials saved to ${credFile})`);
  }

  // 2.5 幂等初始化隐私策略与高光回放 HMAC 密钥
  await db.qRun(
    "INSERT INTO meta (key, value) VALUES ('privacy_revenue_policy', 'admin_only') ON CONFLICT(key) DO NOTHING"
  );
  await db.qRun(
    "INSERT INTO meta (key, value) VALUES ('replay_hmac_secret', ?) ON CONFLICT(key) DO NOTHING",
    crypto.randomBytes(32).toString('hex')
  );

  // 3. 首发示例应援留言（仅当 wall_notes 为空时写入 3 条欢迎语，避免空页冷启动）
  const noteCountRow = await db.qGet('SELECT COUNT(*) AS c FROM wall_notes');
  if (!noteCountRow || Number(noteCountRow.c) === 0) {
    const seedNotes = [
      ['liaoliao', '牛牛宇宙值班员', '欢迎来到「了了」的法式胶片画报星球！名场面切片、高清壁纸和表情包正在火热征集中，快来留下你的第一张应援信签吧！', 12, now - 600000],
      ['qiaoqiao', '牛牛宇宙值班员', '欢迎光临乔乔乔大王的奶油猫咖星球！ihu 们可以在这里翻梗、收表情包，也可以直接免注册留一句话上墙！', 9, now - 540000],
      ['huashengmi', '牛牛宇宙值班员', '米崽集合！花生米的暖阳手账星球开张啦，欢迎贴便签、分享可爱壁纸和名场面！', 8, now - 480000],
    ];
    for (const sn of seedNotes) {
      await db.qRun(
        `INSERT INTO wall_notes (star_slug, nick, huya_uid, content, pinned, likes, status, created_at)
         VALUES (?, ?, '', ?, 1, ?, 'approved', ?)`,
        ...sn
      );
    }
  }

  // ---------- 辅助函数 ----------
  async function addAudit(admin, action, targetType, targetId, detail) {
    try {
      await db.qRun(
        `INSERT INTO audit_logs (admin_id, admin_name, action, target_type, target_id, detail, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        admin.id, admin.display_name || admin.username, action, targetType, String(targetId || ''), safeStr(detail, 240), Date.now()
      );
    } catch {}
  }

  async function getAdminFromReq(req) {
    const cookies = parseCookies(req);
    const token = String(cookies.nn_admin_sid || '').trim();
    if (!token || token.length < 20) return null;
    const cacheKey = `a:${token}`;
    const cached = sessionCacheGet(cacheKey);
    if (cached !== undefined) return cached;
    const row = await db.qGet(
      `SELECT s.token, s.expires_at, u.id, u.username, u.display_name, u.role, u.allowed_stars, u.disabled
       FROM admin_sessions s
       JOIN admin_users u ON u.id = s.admin_id
       WHERE s.token = ?`,
      token
    );
    if (!row) return null;
    if (Number(row.disabled) || Number(row.expires_at) < Date.now()) {
      try { await db.qRun('DELETE FROM admin_sessions WHERE token = ?', token); } catch {}
      return null;
    }
    const allowed = safeJsonParse(row.allowed_stars, []);
    const adminObj = {
      id: Number(row.id),
      username: String(row.username),
      display_name: String(row.display_name),
      role: String(row.role),
      allowed_stars: Array.isArray(allowed) ? allowed : [],
      token: String(row.token),
    };
    sessionCacheSet(cacheKey, 'a', adminObj.id, adminObj, row.expires_at);
    return adminObj;
  }

  async function getMemberFromReq(req) {
    const cookies = parseCookies(req);
    const token = String(cookies.nn_member_sid || '').trim();
    if (!token || token.length < 20) return null;
    const cacheKey = `m:${token}`;
    const cached = sessionCacheGet(cacheKey);
    if (cached !== undefined) return cached;
    const row = await db.qGet(
      `SELECT s.token, s.expires_at,
              u.id, u.username, u.username_lower, u.display_name,
              u.huya_uid, u.huya_nick, u.huya_avatar, u.bound_at,
              u.home_star_slug,
              u.leaderboard_visibility, u.profile_public, u.disabled,
              u.created_at, u.last_login_at, u.updated_at
       FROM member_sessions s
       JOIN member_users u ON u.id = s.member_id
       WHERE s.token = ?`,
      token
    );
    if (!row) return null;
    if (Number(row.disabled) || Number(row.expires_at) < Date.now()) {
      return null;
    }
    const memberObj = {
      id: Number(row.id),
      username: String(row.username),
      username_lower: String(row.username_lower || row.username.toLowerCase()),
      display_name: String(row.display_name || row.username),
      huya_uid: row.huya_uid ? String(row.huya_uid) : null,
      huya_nick: String(row.huya_nick || ''),
      huya_avatar: String(row.huya_avatar || ''),
      bound_at: Number(row.bound_at) || 0,
      home_star_slug: String(row.home_star_slug || ''),
      leaderboard_visibility: ['anonymous', 'masked', 'public'].includes(String(row.leaderboard_visibility))
        ? String(row.leaderboard_visibility)
        : 'anonymous',
      profile_public: Number(row.profile_public) === 1 ? 1 : 0,
      created_at: Number(row.created_at) || 0,
      last_login_at: Number(row.last_login_at) || 0,
      updated_at: Number(row.updated_at) || 0,
      token: String(row.token),
    };
    sessionCacheSet(cacheKey, 'm', memberObj.id, memberObj, row.expires_at);
    return memberObj;
  }

  const privacyCache = new SnapshotCache('privacy', 4);
  async function getRevenuePolicy() {
    return privacyCache.get('policy', PRIVACY_CACHE_TTL_MS, async () => {
      const row = await db.qGet("SELECT value FROM meta WHERE key = 'privacy_revenue_policy'");
      return row?.value === 'bound_members' ? 'bound_members' : 'admin_only';
    }).catch(() => 'admin_only');
  }

  async function getHiddenUidSet() {
    return privacyCache.get('hidden', PRIVACY_CACHE_TTL_MS, async () => {
      const rows = await db.qAll('SELECT uid FROM hidden_uids');
      return new Set((rows || []).map((r) => String(r.uid)));
    }).catch(() => new Set());
  }

  async function attachWallNoteCosmetics(rawNotes) {
    if (!Array.isArray(rawNotes) || !rawNotes.length) return [];
    const candidateIds = new Set();
    for (const r of rawNotes) {
      const mid = Number(r && r.member_id) || 0;
      if (Number(r && r.member_verified) === 1 && mid > 0) candidateIds.add(mid);
    }
    const cosByMemberId = new Map();
    if (candidateIds.size > 0) {
      const [privacyMap, hiddenUids] = await Promise.all([
        getMemberPrivacyMap(),
        getHiddenUidSet(),
      ]);
      const eligibleIds = [];
      for (const pref of privacyMap.values()) {
        if (!pref || !candidateIds.has(pref.id)) continue;
        if (!pref.huya_uid || !pref.profile_public || pref.leaderboard_visibility !== 'public') continue;
        if (hiddenUids.has(pref.huya_uid)) continue;
        eligibleIds.push(pref.id);
      }
      if (eligibleIds.length > 0) {
        const rows = await db.qAll(
          'SELECT member_id, item_id, category FROM member_cosmetics WHERE member_id = ANY(?::bigint[]) AND equipped = 1',
          eligibleIds
        );
        for (const c of (rows || [])) {
          const mid = Number(c.member_id) || 0;
          if (!(mid > 0)) continue;
          let list = cosByMemberId.get(mid);
          if (!list) {
            list = [];
            cosByMemberId.set(mid, list);
          }
          list.push({ item_id: c.item_id, category: c.category });
        }
      }
    }
    return rawNotes.map((r) => {
      const { member_id, ...rest } = r;
      const mid = Number(member_id) || 0;
      let cosmetics;
      if (member_id !== undefined) {
        cosmetics = (Number(r.member_verified) === 1 && mid > 0) ? (cosByMemberId.get(mid) || []) : [];
      } else {
        cosmetics = Array.isArray(r.cosmetics) ? r.cosmetics : [];
      }
      return { ...rest, cosmetics };
    });
  }

  async function getMemberPrivacyMap() {
    return privacyCache.get('members', PRIVACY_CACHE_TTL_MS, async () => {
      const rows = await db.qAll(
        `SELECT id, username, display_name, huya_uid, huya_nick, huya_avatar, leaderboard_visibility, profile_public,
         COALESCE((SELECT json_agg(json_build_object('item_id',c.item_id,'category',c.category)) FROM member_cosmetics c WHERE c.member_id=member_users.id AND c.equipped=1), '[]'::json) AS cosmetics
         FROM member_users
         WHERE huya_uid IS NOT NULL AND disabled = 0`
      );
      const map = new Map();
      for (const r of rows) {
        if (!r.huya_uid) continue;
        const uid = String(r.huya_uid);
        map.set(uid, {
          id: Number(r.id),
          username: String(r.username),
          display_name: String(r.display_name || r.username),
          huya_uid: uid,
          huya_nick: String(r.huya_nick || ''),
          huya_avatar: String(r.huya_avatar || ''),
          leaderboard_visibility: ['anonymous', 'masked', 'public'].includes(String(r.leaderboard_visibility))
            ? String(r.leaderboard_visibility)
            : 'anonymous',
          profile_public: Number(r.profile_public) === 1,
          cosmetics: Array.isArray(r.cosmetics) ? r.cosmetics : [],
        });
      }
      return map;
    }).catch(() => new Map());
  }

  let replayHmacSecretCache = '';
  async function getReplayHmacSecret() {
    if (replayHmacSecretCache) return replayHmacSecretCache;
    try {
      const row = await db.qGet("SELECT value FROM meta WHERE key = 'replay_hmac_secret'");
      if (row && row.value) {
        replayHmacSecretCache = String(row.value);
        return replayHmacSecretCache;
      }
      const created = crypto.randomBytes(32).toString('hex');
      await db.qRun(
        "INSERT INTO meta (key, value) VALUES ('replay_hmac_secret', ?) ON CONFLICT(key) DO NOTHING",
        created
      );
      const reread = await db.qGet("SELECT value FROM meta WHERE key = 'replay_hmac_secret'");
      replayHmacSecretCache = String((reread && reread.value) || created);
      return replayHmacSecretCache;
    } catch {
      if (!replayHmacSecretCache) replayHmacSecretCache = crypto.randomBytes(32).toString('hex');
      return replayHmacSecretCache;
    }
  }

  const kevinContributors = createKevinContributorsService({ db, beijingDayStr });

  function invalidatePrivacyState(opts = {}) {
    const broadcast = opts.broadcast !== false;
    const notifyServer = opts.notifyServer !== false;
    // ihu考试与每日一考排行榜缓存：匿名榜、禁用会员、hidden_uids 等隐私状态变化时同步失效，
    // 清除在途 single-flight 并递增 epoch，避免旧昵称/记录回填缓存
    globalThis.__nnQuizTestLbCache?.clear();
    globalThis.__nnQuizTestLbEpoch = (globalThis.__nnQuizTestLbEpoch || 0) + 1;
    globalThis.__nnQuizTestLbFlight = null;
    globalThis.__nnQuizScoreLbCache?.clear();
    globalThis.__nnQuizScoreLbEpoch = (globalThis.__nnQuizScoreLbEpoch || 0) + 1;
    kevinContributors.invalidate();
    if (opts.cosmeticsOnly) {
      privacyCache.delete('members');
      globalThis.__nnCoinLbCache?.clear();
      if (opts.clearHome !== false) invalidateHomeCache({ broadcast });
      if (notifyServer) notifyPrivacyChange({ cosmeticsOnly: true, broadcast });
      return;
    }
    globalThis.__nnCoinLbCache?.clear();
    if (opts.displayUid) {
      privacyCache.delete('members');
      invalidateHomeCache({ broadcast }); // Public pulse and support notes contain projected cosmetics.
    } else {
      privacyCache.clear();
      if (opts.clearHome) invalidateHomeCache({ broadcast });
    }
    if (notifyServer) notifyPrivacyChange({ ...opts, broadcast });
  }

  // ---------- 内存算术验证码（上限 5000，5 分钟 TTL） ----------
  const captchaStore = new Map();
  function cleanupExpiredCaptchas(nowMs = Date.now()) {
    for (const [k, v] of captchaStore.entries()) {
      if (!v || v.expires_at < nowMs) captchaStore.delete(k);
    }
  }
  function createCaptcha() {
    const nowMs = Date.now();
    if (captchaStore.size >= CAPTCHA_MAX) {
      cleanupExpiredCaptchas(nowMs);
      if (captchaStore.size >= CAPTCHA_MAX) {
        const dropCount = Math.max(1, captchaStore.size - CAPTCHA_MAX + 1);
        let dropped = 0;
        for (const k of captchaStore.keys()) {
          captchaStore.delete(k);
          if (++dropped >= dropCount) break;
        }
      }
    }
    const isAdd = crypto.randomInt(0, 2) === 0;
    let a = crypto.randomInt(2, 20);
    let b = crypto.randomInt(1, 15);
    if (!isAdd && b >= a) {
      const tmp = a;
      a = b + crypto.randomInt(1, 8);
      b = tmp;
    }
    const answer = isAdd ? a + b : a - b;
    const question = isAdd ? `${a} + ${b} = ?` : `${a} - ${b} = ?`;
    const captchaId = crypto.randomBytes(16).toString('hex');
    captchaStore.set(captchaId, { answer, expires_at: nowMs + CAPTCHA_TTL_MS });
    return { captcha_id: captchaId, question };
  }
  function consumeCaptcha(captchaId, userAnswer) {
    const id = String(captchaId || '').trim();
    if (!id) return false;
    const entry = captchaStore.get(id);
    if (!entry) return false;
    captchaStore.delete(id);
    if (entry.expires_at < Date.now()) return false;
    const parsed = Number.parseInt(String(userAnswer == null ? '' : userAnswer).trim(), 10);
    return Number.isFinite(parsed) && parsed === entry.answer;
  }

  // 64 个日常无敏感词汉字词库，3 词组合约 25 万种，规避虎牙反广告系统静默吞 6 位随机数字弹幕
  const HUYA_CODE_WORDS = [
    '小熊', '奶茶', '晴空', '橘子', '星河', '草莓', '晚风', '云朵',
    '布丁', '可乐', '薄荷', '松果', '海浪', '月光', '樱桃', '暖阳',
    '棉花', '冰块', '芝士', '抹茶', '柠檬', '桃子', '汽水', '糖果',
    '烟花', '彩虹', '风铃', '纸鹤', '灯塔', '贝壳', '琥珀', '琉璃',
    '山茶', '茉莉', '青提', '芒果', '椰奶', '蛋挞', '曲奇', '泡芙',
    '拿铁', '摩卡', '苏打', '沙冰', '雪糕', '松饼', '团子', '麻薯',
    '年糕', '汤圆', '饺子', '火锅', '烤肉', '串串', '炸鸡', '薯条',
    '汉堡', '披萨', '拉面', '寿司', '微风', '晨露', '晚霞', '极光',
  ];
  function generateHuyaPhraseCode() {
    const picked = [];
    const usedIdx = new Set();
    while (picked.length < 3) {
      const idx = crypto.randomInt(0, HUYA_CODE_WORDS.length);
      if (usedIdx.has(idx)) continue;
      usedIdx.add(idx);
      picked.push(HUYA_CODE_WORDS[idx]);
    }
    return picked.join('');
  }
  function buildHuyaCodeRegex(purpose, code) {
    const c = String(code || '').trim();
    if (/^\d{4,6}$/.test(c)) {
      const prefix = purpose === 'reset_pw' ? '牛牛改密' : '牛牛认证';
      return `^\\s*${prefix}\\s*${c}[\\s[:punct:]！。？，、~～!?.]*$`;
    }
    const prefix = purpose === 'reset_pw' ? '牛牛回家' : '牛牛暗号';
    const chars = Array.from(c);
    if (chars.length === 6) {
      const w1 = chars.slice(0, 2).join('');
      const w2 = chars.slice(2, 4).join('');
      const w3 = chars.slice(4, 6).join('');
      return `^\\s*(?:${prefix}[\\s：:，,、\\-—]*)?${w1}\\s*${w2}\\s*${w3}[\\s[:punct:]！。？，、~～!?.]*$`;
    }
    const escRe = c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return `^\\s*(?:${prefix}[\\s：:，,、\\-—]*)?${escRe}[\\s[:punct:]！。？，、~～!?.]*$`;
  }

  async function getBindRoomsAndHealth() {
    const [roomRows, hbRow] = await Promise.all([
      db.qAll('SELECT room_id, nick, live_status, category FROM rooms'),
      db.qGet("SELECT value FROM meta WHERE key = 'collector_heartbeat'").catch(() => null),
    ]);
    const rooms = roomRows
      .map((r) => {
        const rid = String(r.room_id);
        const st = STAR_BY_ROOM.get(rid);
        return {
          room_id: rid,
          slug: st ? st.slug : '',
          nick: String(r.nick || (st && st.name) || rid),
          live_status: String(r.live_status || 'OFF'),
          category: String(r.category || (st && st.category) || ''),
          huya_url: `https://www.huya.com/${encodeURIComponent(rid)}`,
        };
      })
      .sort((a, b) => {
        const la = a.live_status === 'ON' ? 1 : 0;
        const lb = b.live_status === 'ON' ? 1 : 0;
        if (lb !== la) return lb - la;
        return a.room_id.localeCompare(b.room_id);
      });
    const hbRaw = hbRow && hbRow.value ? Number(hbRow.value) : 0;
    const hbMs = hbRaw > 0 ? (hbRaw < 1e12 ? hbRaw * 1000 : hbRaw) : 0;
    const collectorDegraded = hbMs > 0 ? (Date.now() - hbMs) > 120 * 1000 : false;
    return { rooms, collector_degraded: collectorDegraded };
  }

  const memberCleanTimer = setInterval(async () => {
    const nowMs = Date.now();
    try {
      await db.qRun('DELETE FROM member_sessions WHERE expires_at < ?', nowMs);
      await db.qRun(
        'DELETE FROM member_huya_codes WHERE (expires_at < ? OR used_at > 0) AND created_at < ?',
        nowMs,
        nowMs - 24 * 3600 * 1000
      );
      cleanupExpiredCaptchas(nowMs);
    } catch {}
  }, 15 * 60 * 1000);
  memberCleanTimer.unref();

  function canManageStar(admin, slug) {
    if (!admin) return false;
    if (admin.role === 'super_admin') return true;
    if (admin.allowed_stars.includes('*')) return true;
    return admin.allowed_stars.includes(String(slug));
  }

  function saveUploadedImage(dataUrl) {
    const raw = String(dataUrl || '').trim();
    const m = /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(raw);
    if (!m) return { error: '仅支持 PNG / JPG / WebP / GIF 格式图片' };
    const buf = Buffer.from(m[1].replace(/\s+/g, ''), 'base64');
    if (!buf.length || buf.length > MAX_UPLOAD_BYTES) {
      return { error: '图片大小不能超过 8MB' };
    }
    const info = detectImageType(buf);
    if (!info) return { error: '无效的图片文件内容' };
    if (info.ct === 'image/gif' && buf.length > MAX_GIF_UPLOAD_BYTES) {
      return { error: '动图 GIF 大小不能超过 3MB' };
    }
    if (info.ct !== 'image/gif' && buf.length > MAX_STATIC_UPLOAD_BYTES) {
      return { error: '静态图片大小不能超过 2MB，请先压缩或通过网页端上传' };
    }
    const fname = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}${info.ext}`;
    fs.writeFileSync(path.join(uploadsDir, fname), buf);
    if (mediaMode === 'worker') {
      const nowMs = Date.now();
      Promise.resolve()
        .then(() => db.qRun(
          `INSERT INTO media_jobs (filename, status, attempts, created_at, updated_at)
           VALUES (?, 'pending', 0, ?, ?)
           ON CONFLICT (filename) DO UPDATE SET status='pending', attempts=0, updated_at=EXCLUDED.updated_at`,
          fname, nowMs, nowMs
        ))
        .then(() => db.qRun("SELECT pg_notify('nncm_media_job', ?)", fname))
        .catch((err) => {
          if (log) log(`[media-job] enqueue failed filename=${fname} code=${errorCode(err)}`);
        });
    } else {
      mediaPipeline.enqueue(fname);
    }
    return { url: `/uploads/${fname}`, bytes: buf.length, ct: info.ct };
  }

  function serializeStarProfile(row, liveRoom, totalWeightForShare = 0, shareMetric = 'chats') {
    const roster = STAR_BY_SLUG.get(row.slug) || {};
    const lr = liveRoom || null;
    const isCore = Number(row.is_core) === 1;
    const cardCfg = isCore ? null : loadStarCardConfig(row.slug);
    const defaultCover = isCore ? '' : ((cardCfg && cardCfg.cover_url) || `/stars/${encodeURIComponent(row.slug)}/cover.jpg`);
    const customCover = row.cover_url || '';
    const defs = defaultModulesFor(row);
    const parsedSchedule = safeJsonParse(row.schedule_json, null);
    const parsedNotices = safeJsonParse(row.notices_json, null);
    const parsedPersona = safeJsonParse(row.persona_json, null);
    const parsedMilestones = safeJsonParse(row.milestones_json, null);
    const weight = lr
      ? (shareMetric === 'active_users' ? (Number(lr.active_users) || 0) : (Number(lr.chats) || 0))
      : 0;
    const sharePct = totalWeightForShare > 0 ? Math.round((weight / totalWeightForShare) * 1000) / 10 : 0;
    return {
      slug: row.slug,
      room_id: row.room_id,
      name: row.name,
      badge_name: row.badge_name || (lr && lr.badge_name) || '',
      role: row.role,
      category: row.category || (lr && lr.category) || '',
      is_core: isCore,
      orbit_tier: Number(row.orbit_tier) || 0,
      orbit_angle: Number(row.orbit_angle) || 0,
      theme_key: row.theme_key,
      accent_color: (cardCfg && cardCfg.accent_color) || row.accent_color,
      card_accent_color: (cardCfg && cardCfg.accent_color) || '',
      cover_position: (cardCfg && cardCfg.cover_position) || '',
      builder: (cardCfg && cardCfg.builder) || null,
      builders: (cardCfg && cardCfg.builders) || [],
      tagline: row.tagline,
      bio: row.bio,
      schedule_text: row.schedule_text,
      announcement: row.announcement,
      tags: safeJsonParse(row.tags_json, roster.tags || []),
      schedule: Array.isArray(parsedSchedule) && parsedSchedule.length ? parsedSchedule : defs.schedule,
      notices: Array.isArray(parsedNotices) && parsedNotices.length
        ? parsedNotices.map((n) => (n && typeof n === 'object' ? { ...n, link: sanitizeNoticeLink(n.link) } : n))
        : defs.notices,
      persona: Array.isArray(parsedPersona) && parsedPersona.length ? parsedPersona : defs.persona,
      milestones: Array.isArray(parsedMilestones) && parsedMilestones.length ? parsedMilestones : defs.milestones,
      cover_url: customCover || defaultCover,
      cover_preview_url: mediaPipeline.resolveVariants(customCover || defaultCover).preview_url,
      cover_thumb_url: mediaPipeline.resolveVariants(customCover || defaultCover).thumb_url,
      default_cover_url: defaultCover,
      has_custom_cover: !!customCover,
      avatar_proxy: `/api/room-avatar/${encodeURIComponent(row.room_id)}`,
      huya_url: `https://www.huya.com/${encodeURIComponent(row.room_id)}`,
      live: lr ? {
        live_status: lr.live_status || 'OFF',
        online_now: Number(lr.online_now) || 0,
        fans: Number(lr.fans) || 0,
        live_seconds: Number(lr.live_seconds) || 0,
        share_pct: sharePct,
        chats: Number(lr.chats) || 0,
        title: lr.title || '',
      } : {
        live_status: 'OFF',
        online_now: 0,
        fans: 0,
        live_seconds: 0,
        share_pct: 0,
        chats: 0,
        title: '',
      },
    };
  }

  async function getLiveMap() {
    let overview;
    try {
      overview = await getLiveOverviewToday();
    } catch (err) {
      if (err instanceof AnalysisBusy) throw err;
      log('[cosmos] overview unavailable code='+errorCode(err));
      throw new AnalysisBusy('overviewUnavailable');
    }
    if (!Array.isArray(overview?.rooms)) throw new AnalysisBusy('missingOverview');
    return { overview, byRoom:new Map(overview.rooms.map(r => [String(r.room_id),r])) };
  }

  function liveExpiry(entry) {
    if (!(entry.until > Date.now())) throw new AnalysisBusy('expiredOverview');
    return entry.until;
  }

  const GLOBAL_PUBLIC_CLIP_FILTER_SQL =
    "NOT (star_slug = 'huashengmi' AND (btrim(title) LIKE '[亲唱]%' OR btrim(title) LIKE '[语音]%'))";
  const GLOBAL_PUBLIC_NOTE_FILTER_SQL =
    "NOT (star_slug = 'huashengmi' AND (btrim(content) LIKE '[意见反馈]%' OR btrim(content) LIKE '[档案手账]%' OR btrim(content) LIKE '[档案手账投稿]%'))";

  async function buildCosmosHome() {
    const [
      { overview, byRoom },
      rows,
      memeCnts,
      clipCnts,
      galCnts,
      noteCnts,
      allApprovedClips,
      totalClipsRow,
      latestGalleryRaw,
      latestNotesRaw,
      rawPulse,
    ] = await Promise.all([
      getLiveMap(),
      db.qAll('SELECT * FROM star_profiles ORDER BY is_core DESC, orbit_tier ASC, orbit_angle ASC'),
      db.qAll("SELECT star_slug, COUNT(*) AS c FROM memes WHERE status='approved' GROUP BY star_slug"),
      db.qAll("SELECT star_slug, COUNT(*) AS c FROM clips WHERE status='approved' GROUP BY star_slug"),
      db.qAll("SELECT star_slug, COUNT(*) AS c FROM gallery_items WHERE status='approved' GROUP BY star_slug"),
      db.qAll("SELECT star_slug, COUNT(*) AS c FROM wall_notes WHERE status='approved' GROUP BY star_slug"),
      db.qAll(`
        SELECT id, star_slug, title, platform, url, cover_url, duration, tags, featured, author_nick,
               bvid, description, play_count, pub_ts, source, member_verified, created_at
        FROM clips WHERE status = 'approved' AND ${GLOBAL_PUBLIC_CLIP_FILTER_SQL}
        ORDER BY featured DESC, COALESCE(NULLIF(pub_ts, 0), created_at) DESC, play_count DESC LIMIT 360
      `),
      db.qGet(`SELECT COUNT(*) AS c FROM clips WHERE status = 'approved' AND ${GLOBAL_PUBLIC_CLIP_FILTER_SQL}`),
      db.qAll(`
        SELECT id, star_slug, kind, title, image_url, aspect, tags, author_nick, downloads, likes, member_verified, created_at
        FROM gallery_items WHERE status = 'approved'
        ORDER BY created_at DESC LIMIT 9
      `),
      db.qAll(`
        SELECT id, star_slug, nick, content, pinned, likes, member_verified, created_at, member_id
        FROM wall_notes WHERE status = 'approved' AND ${GLOBAL_PUBLIC_NOTE_FILTER_SQL}
        ORDER BY pinned DESC, created_at DESC LIMIT 12
      `),
      typeof getLivePulse === 'function' ? Promise.resolve(getLivePulse()).catch(() => ({ chats: [], gifts: [] })) : Promise.resolve({ chats: [], gifts: [] }),
    ]);

    const countMap = new Map();
    for (const [k, list] of [['memes', memeCnts], ['clips', clipCnts], ['gallery', galCnts], ['notes', noteCnts]]) {
      for (const r of list) {
        const cur = countMap.get(r.star_slug) || { memes: 0, clips: 0, gallery: 0, notes: 0 };
        cur[k] = Number(r.c) || 0;
        countMap.set(r.star_slug, cur);
      }
    }

    let sumChatsAll = 0;
    let sumActiveAll = 0;
    for (const row of rows) {
      const lr = byRoom.get(String(row.room_id));
      sumChatsAll += lr ? (Number(lr.chats) || 0) : 0;
      sumActiveAll += lr ? (Number(lr.active_users) || 0) : 0;
    }
    const shareMetric = sumChatsAll > 0 ? 'chats' : 'active_users';
    const sumShareAll = sumChatsAll > 0 ? sumChatsAll : sumActiveAll;

    const stars = rows.map((row) => ({
      ...serializeStarProfile(row, byRoom.get(String(row.room_id)), sumShareAll, shareMetric),
      counts: countMap.get(row.slug) || { memes: 0, clips: 0, gallery: 0, notes: 0 },
    }));

    const starNameMap = new Map(stars.map((s) => [s.slug, { name: s.name, accent_color: s.accent_color, avatar_proxy: s.avatar_proxy }]));
    const totalClipsCount = Number(totalClipsRow && totalClipsRow.c) || allApprovedClips.length;
    const perStarCount = new Map();
    const latestClips = [];
    for (const r of allApprovedClips) {
      const c = perStarCount.get(r.star_slug) || 0;
      if (c >= 6) continue;
      perStarCount.set(r.star_slug, c + 1);
      const resolvedCover = resolveClipCoverUrl(r.cover_url);
      const coverVar = mediaPipeline.resolveVariants(resolvedCover);
      latestClips.push({
        ...r,
        cover_url: resolvedCover,
        cover_preview_url: coverVar.preview_url,
        cover_thumb_url: coverVar.thumb_url,
        star: starNameMap.get(r.star_slug) || null,
      });
    }

    const latestGallery = latestGalleryRaw.map((r) => ({
      ...mediaPipeline.attachGalleryVariants(r),
      star: starNameMap.get(r.star_slug) || null,
    }));
    const latestNotesDecorated = await attachWallNoteCosmetics(latestNotesRaw);
    const latestNotes = latestNotesDecorated.map((r) => ({ ...r, star: starNameMap.get(r.star_slug) || null }));

    const T = (overview && overview.totals) || {};
    let topRoomRaw = null;
    let topRoomWeight = 0;
    if (overview && Array.isArray(overview.rooms)) {
      for (const r of overview.rooms) {
        const w = shareMetric === 'active_users' ? (Number(r.active_users) || 0) : (Number(r.chats) || 0);
        if (w > topRoomWeight) {
          topRoomWeight = w;
          topRoomRaw = r;
        }
      }
    }
    const topRoom = topRoomRaw
      ? {
          nick: topRoomRaw.nick,
          share_pct: sumShareAll > 0 ? Math.round((topRoomWeight / sumShareAll) * 1000) / 10 : 0,
          slug: (STAR_BY_ROOM.get(String(topRoomRaw.room_id)) || {}).slug || '',
        }
      : null;

    // 老板 vs 牛牛全员实时弹幕热度占比战报（按今日弹幕量，0 弹幕时回退活跃人数，彻底不暴露流水比例）
    let weightBehind = 0;
    let weightBoss = 0;
    let weightStaff = 0;
    let topStaffWeight = 0;
    const duelBehind = { slug: 'dank1ng', name: 'DANK1NG', role: '黑心大老板', pct: 0, chats: 0, live: 0, live_seconds: 0 };
    const duelBoss = { slug: 'sudi', name: 'Karsamzing苏弟', role: '牛牛老板', pct: 0, chats: 0, live: 0, live_seconds: 0 };
    const duelStaff = { pct: 0, chats: 0, live: 0, live_seconds: 0, count: 0, top: null };
    for (const row of rows) {
      const lr = byRoom.get(String(row.room_id));
      const chats = lr ? (Number(lr.chats) || 0) : 0;
      const weight = lr ? (shareMetric === 'active_users' ? (Number(lr.active_users) || 0) : chats) : 0;
      const liveSec = lr ? (Number(lr.live_seconds) || 0) : 0;
      const isLive = lr && lr.live_status === 'ON' ? 1 : 0;
      if (row.slug === 'dank1ng') {
        weightBehind = weight; duelBehind.chats = chats; duelBehind.live = isLive; duelBehind.live_seconds = liveSec;
      } else if (row.slug === 'sudi') {
        weightBoss = weight; duelBoss.chats = chats; duelBoss.live = isLive; duelBoss.live_seconds = liveSec;
      } else {
        weightStaff += weight; duelStaff.chats += chats; duelStaff.live += isLive; duelStaff.live_seconds += liveSec; duelStaff.count++;
        if (weight > topStaffWeight) {
          topStaffWeight = weight;
          duelStaff.top = {
            slug: row.slug,
            name: row.name.replace(/【牛牛】/g, ''),
            pct: sumShareAll > 0 ? Math.round((weight / sumShareAll) * 1000) / 10 : 0,
          };
        }
      }
    }
    const duelTotal = weightBehind + weightBoss + weightStaff;
    if (duelTotal > 0) {
      duelBehind.pct = Math.round((weightBehind / duelTotal) * 1000) / 10;
      duelBoss.pct = Math.round((weightBoss / duelTotal) * 1000) / 10;
      duelStaff.pct = Math.max(0, Math.round((100 - duelBehind.pct - duelBoss.pct) * 10) / 10);
    }

    let duelHeadline = '牛牛全员齐心营业中，今天谁能拿下热度榜一？';
    if (weightBehind > weightBoss + weightStaff && weightBehind > 0) {
      duelHeadline = '黑心大老板热度降维打击，全员瑟瑟发抖';
    } else if (weightStaff > weightBoss && weightStaff >= weightBehind && weightStaff > 0) {
      duelHeadline = duelStaff.top && topStaffWeight > 0
        ? `牛牛员工热度领跑，${duelStaff.top.name} 带头扛大旗！`
        : '牛牛员工热度领跑，弹幕火力全开！';
    } else if (duelBoss.live === 0 && duelBehind.live === 0 && duelStaff.live > 0) {
      duelHeadline = '两位老板暂未开播，全靠员工苦苦支撑';
    } else if (weightBoss >= weightStaff && weightBoss > 0) {
      duelHeadline = '苏老板亲自下场扛热度，带头冲锋中';
    } else if (duelBoss.live === 0 && duelBehind.live === 0 && duelStaff.live === 0) {
      duelHeadline = '全员休整蓄力中，晚间黄金档见分晓';
    }

    const pulseSafe = rawPulse || { chats: [], gifts: [] };
    const enrichPulse = (item) => {
      const meta = STAR_BY_ROOM.get(String(item.room_id));
      const { amount, ...rest } = item;
      return {
        ...rest,
        star_slug: meta ? meta.slug : '',
        star_name: meta ? meta.name.replace(/【牛牛】/g, '') : '',
        accent_color: meta ? meta.accent_color : '#FF6A1A',
      };
    };

    const [contributors, siteStats, siteNotice] = await Promise.all([
      buildContributorsList(stars),
      getSiteVisitStats(),
      getSiteNotice(),
    ]);

    const home = {
      generated_at: overview?.generated_at ?? Date.now(),
      site_stats: siteStats,
      site_notice: publicSiteNotice(siteNotice),
      telemetry: {
        live_seconds: Number(T.live_seconds) || 0,
        chats: Number(T.chats) || 0,
        live_rooms: Number(T.live_rooms) || 0,
        total_rooms: stars.length,
        active_users: Number(T.active_users) || 0,
        top_room: topRoom,
      },
      boss_duel: {
        has_data: duelTotal > 0,
        behind: duelBehind,
        boss: duelBoss,
        staff: duelStaff,
        headline: duelHeadline,
      },
      pulse: {
        chats: (pulseSafe.chats || []).map(enrichPulse),
        gifts: (pulseSafe.gifts || []).map(enrichPulse),
      },
      stars,
      contributors,
      highlights: {
        clips: latestClips,
        clips_total: totalClipsCount,
        gallery: latestGallery,
        notes: latestNotes,
      },
    };
    return { entry: buildResponseEntry(home, { precompress }), until: overview.validUntil };
  }

  async function buildStarDetail(slug) {
    const cleanSlug = String(slug || '').trim().toLowerCase();
    const row = await db.qGet('SELECT * FROM star_profiles WHERE slug = ?', cleanSlug);
    if (!row) return null;

    const [{ byRoom, overview }, memes, clips, gallery, rawNotes, allStarsRaw] = await Promise.all([
      getLiveMap(),
      db.qAll(`
        SELECT id, term, meaning, category, example, author_nick, member_verified, created_at
        FROM memes WHERE star_slug = ? AND status = 'approved'
        ORDER BY id DESC LIMIT 100
      `, cleanSlug),
      db.qAll(`
        SELECT id, title, platform, url, cover_url, duration, tags, featured, author_nick,
               bvid, description, play_count, pub_ts, source, member_verified, created_at
        FROM clips WHERE star_slug = ? AND status = 'approved'
        ORDER BY featured DESC, COALESCE(NULLIF(pub_ts, 0), created_at) DESC, play_count DESC LIMIT 200
      `, cleanSlug),
      db.qAll(`
        SELECT id, kind, title, image_url, aspect, tags, author_nick, source_url, downloads, likes, member_verified, created_at
        FROM gallery_items WHERE star_slug = ? AND status = 'approved'
        ORDER BY created_at DESC LIMIT 120
      `, cleanSlug),
      db.qAll(`
        SELECT id, nick, content, pinned, likes, member_verified, created_at, member_id
        FROM wall_notes WHERE star_slug = ? AND status = 'approved'
        ORDER BY pinned DESC, created_at DESC LIMIT 100
      `, cleanSlug),
      db.qAll('SELECT slug, room_id, name, badge_name, is_core, theme_key, accent_color FROM star_profiles ORDER BY is_core DESC, orbit_tier ASC, orbit_angle ASC'),
    ]);

    const star = serializeStarProfile(row, byRoom.get(String(row.room_id)));
    const decoratedNotes = await attachWallNoteCosmetics(rawNotes);
    const notes = decoratedNotes.map((n) => ({
      ...n,
      member_verified: Number(n.member_verified) === 1 ? 1 : 0,
    }));

    const allStars = allStarsRaw.map((s) => ({
      ...s,
      is_core: Number(s.is_core) === 1,
      avatar_proxy: `/api/room-avatar/${encodeURIComponent(s.room_id)}`,
      live_status: (byRoom.get(String(s.room_id)) || {}).live_status || 'OFF',
    }));

    const galleryWithVariants = gallery.map((g) => mediaPipeline.attachGalleryVariants(g));
    const detail = {
      star,
      memes,
      clips: clips.map((c) => {
        const resolvedCover = resolveClipCoverUrl(c.cover_url);
        const cv = mediaPipeline.resolveVariants(resolvedCover);
        return { ...c, cover_url: resolvedCover, cover_preview_url: cv.preview_url, cover_thumb_url: cv.thumb_url };
      }),
      wallpapers: galleryWithVariants.filter((g) => g.kind === 'wallpaper'),
      stickers: galleryWithVariants.filter((g) => g.kind === 'sticker'),
      fanart: galleryWithVariants.filter((g) => g.kind === 'fanart'),
      notes,
      siblings: allStars,
    };
    return { detail, entry: buildResponseEntry(detail, { precompress }), until: overview.validUntil };
  }

  // 流式写入 MP3 至磁盘（仅占几十 KB 缓冲内存，边写边校验魔数与 8MB 上限）
  function streamUploadedAudio(req, maxBytes = MAX_AUDIO_BYTES) {
    const fname = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}.mp3`;
    const finalPath = path.join(uploadsDir, fname);
    const tmpPath = `${finalPath}.tmp`;
    const contentLen = Number(req.headers['content-length'] || 0);
    if (contentLen > maxBytes) {
      req.resume();
      return Promise.resolve({ error: 'MP3 文件大小不能超过 8MB' });
    }
    return new Promise((resolve) => {
      let bytes = 0;
      let settled = false;
      let headerBuf = Buffer.alloc(0);
      let headerChecked = false;
      const ws = fs.createWriteStream(tmpPath, { mode: 0o644 });
      const fail = (msg) => {
        if (settled) return;
        settled = true;
        try { ws.destroy(); } catch {}
        try { fs.unlinkSync(tmpPath); } catch {}
        req.resume();
        resolve({ error: msg });
      };
      ws.on('error', () => fail('音频写入磁盘失败'));
      req.on('error', () => fail('音频上传连接中断'));
      req.on('data', (chunk) => {
        if (settled) return;
        bytes += chunk.length;
        if (bytes > maxBytes) {
          fail('MP3 文件大小不能超过 8MB');
          return;
        }
        if (!headerChecked) {
          headerBuf = headerBuf.length ? Buffer.concat([headerBuf, chunk]) : chunk;
          if (headerBuf.length >= 3) {
            const hasId3 = headerBuf[0] === 0x49 && headerBuf[1] === 0x44 && headerBuf[2] === 0x33;
            const hasFrameSync = headerBuf[0] === 0xff && (headerBuf[1] & 0xe0) === 0xe0;
            if (!hasId3 && !hasFrameSync) {
              fail('无效的 MP3 文件内容');
              return;
            }
            headerChecked = true;
            headerBuf = Buffer.alloc(0);
          }
        }
        if (!ws.write(chunk)) {
          req.pause();
          ws.once('drain', () => { if (!settled) req.resume(); });
        }
      });
      req.on('end', () => {
        if (settled) return;
        if (!headerChecked || bytes < 128) {
          fail('MP3 文件为空或格式无效');
          return;
        }
        ws.end(() => {
          if (settled) return;
          settled = true;
          try {
            fs.chmodSync(tmpPath, 0o644);
            fs.renameSync(tmpPath, finalPath);
            resolve({ url: `/uploads/${fname}`, bytes, ct: 'audio/mpeg' });
          } catch {
            try { fs.unlinkSync(tmpPath); } catch {}
            resolve({ error: '保存音频文件失败' });
          }
        });
      });
    });
  }

  const songsCache = new Map();
  function invalidateSongsCache(slug) {
    if (slug) songsCache.delete(String(slug).toLowerCase());
    else songsCache.clear();
  }

  const INTERACTION_STARS = new Set(['kevin']);
  const INTERACTION_TOTALS_TTL_MS = 15 * 1000;
  const CLIP_KEY_RE = /^(?:BV[0-9A-Za-z]{8,14}|#[1-9]\d{0,9})$/;
  const VOTE_KEY_RE = /^(?:meme:[1-9]\d{0,9}|wish:[1-9]\d{0,9}|term:[A-Za-z0-9_-]{1,40}|quote:[A-Za-z0-9_-]{1,40})$/;
  const VISITOR_COOKIE_NAME = 'nn_vid';
  const interactionsTotalsCache = new Map();
  const staticInteractionKeysCache = new Map();

  /* ---------- 全家福画卷打卡 ----------
     复用 star_checkins 表，用 star_slug = 'family' 作为不指向具体主播的维度，
     不新建表、不加列、不迁移。主键 (star_slug, day_key, voter_key) 天然防重复。
     读写都走 voter_key：登录为 m:<member_id>（跨设备保留），未登录为 v:<cookie>。

     性能约束：
     - 打卡状态是账号相关数据，不进 /api/cosmos/home 的公共快照缓存
       （那是 8s TTL、所有人共用的响应，混进去会泄露状态或迫使缓存按身份拆分）。
     - 状态读取单独走轻量接口，单次主键查询，不 JOIN、不扫描。
     - 写入后只失效 family 这一个维度的计数缓存。 */
  const FAMILY_SLUG = 'family';
  const familyStampCache = new Map();   // voterKey -> { dayKey, stamped, exp }
  const FAMILY_STAMP_TTL_MS = 5 * 1000;
  let familyStampWriteSeq = 0;

  function setFamilyStampCache(voterKey, dayKey, stamped) {
    if (!voterKey) return;
    /* 缓存按 voterKey 累积会无界增长：超过 500 条时清空旧项，保留最新写入。 */
    if (familyStampCache.size >= 500 && !familyStampCache.has(voterKey)) {
      familyStampCache.clear();
    }
    familyStampCache.set(voterKey, {
      dayKey,
      stamped: !!stamped,
      exp: Date.now() + FAMILY_STAMP_TTL_MS,
    });
  }

  function invalidateFamilyStamp(voterKey) {
    familyStampWriteSeq += 1;
    if (voterKey) familyStampCache.delete(voterKey);
    else familyStampCache.clear();
  }

  async function getFamilyStamp(voterKey, dayKey) {
    if (!voterKey) return false;
    const now = Date.now();
    const hit = familyStampCache.get(voterKey);
    if (hit && hit.dayKey === dayKey && now < hit.exp) return hit.stamped;
    const seq = familyStampWriteSeq;
    const row = await db.qGet(
      'SELECT 1 AS ok FROM star_checkins WHERE star_slug = ? AND day_key = ? AND voter_key = ?',
      FAMILY_SLUG, dayKey, voterKey
    );
    const stamped = !!row;
    if (familyStampWriteSeq === seq) {
      setFamilyStampCache(voterKey, dayKey, stamped);
    }
    return stamped;
  }

  function invalidateInteractionsCache(slug) {
    if (slug) {
      const clean = String(slug).toLowerCase();
      interactionsTotalsCache.delete(clean);
      edge.unlink(`cosmos-star-${clean}`);
    } else {
      interactionsTotalsCache.clear();
      edge.clearPrefix('cosmos-star-');
    }
    kevinContributors.invalidate(slug);
  }

  function getStaticInteractionKeys(slug) {
    const clean = String(slug || '').toLowerCase();
    if (staticInteractionKeysCache.has(clean)) return staticInteractionKeysCache.get(clean);
    const out = { clips: [], votes: [] };
    const readJson = (file) => {
      try {
        const raw = fs.readFileSync(path.join(__cosmosDir, 'stars', clean, 'data', file), 'utf8');
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    };
    for (const c of readJson('highlights.json')) {
      const bv = String(c?.bvid || '').trim();
      if (CLIP_KEY_RE.test(bv)) out.clips.push(bv);
    }
    for (const m of readJson('memes.json')) {
      const id = String(m?.voteId || m?.bvid || '').trim();
      const key = 'term:' + id;
      if (VOTE_KEY_RE.test(key)) out.votes.push(key);
    }
    for (const q of readJson('quotes.json')) {
      const id = String(q?.voteId || q?.bvid || '').trim();
      const key = 'quote:' + id;
      if (VOTE_KEY_RE.test(key)) out.votes.push(key);
    }
    staticInteractionKeysCache.set(clean, out);
    return out;
  }

  async function resolveVoter(req, mintIfMissing = false, resolvedMember = undefined) {
    const member = resolvedMember !== undefined ? resolvedMember : await getMemberFromReq(req);
    if (member && member.id) {
      return { voterKey: `m:${member.id}`, member, setCookie: null };
    }
    const cookies = parseCookies(req);
    const existing = String(cookies[VISITOR_COOKIE_NAME] || '').trim();
    if (/^[a-f0-9]{32}$/.test(existing)) {
      return { voterKey: `v:${existing}`, member: null, setCookie: null };
    }
    if (!mintIfMissing) return { voterKey: '', member: null, setCookie: null };
    const token = crypto.randomBytes(16).toString('hex');
    return {
      voterKey: `v:${token}`,
      member: null,
      setCookie: buildCookie(VISITOR_COOKIE_NAME, token, 365 * 24 * 3600, req),
    };
  }

  async function getInteractionTotals(slug, dayKey) {
    const clean = String(slug || '').toLowerCase();
    const cached = interactionsTotalsCache.get(clean);
    const now = Date.now();
    if (cached && cached.dayKey === dayKey && now - cached.at < INTERACTION_TOTALS_TTL_MS) {
      return cached;
    }
    const [checkinRows, clipRows, voteRows] = await Promise.all([
      db.qAll('SELECT side, COUNT(*)::int AS c FROM star_checkins WHERE star_slug = ? AND day_key = ? GROUP BY side', clean, dayKey),
      db.qAll('SELECT clip_key, COUNT(*)::int AS c FROM star_clip_likes WHERE star_slug = ? GROUP BY clip_key', clean),
      db.qAll("SELECT target_key, vote, COUNT(*)::int AS c FROM star_votes WHERE star_slug = ? AND target_key NOT LIKE 'wall:%' GROUP BY target_key, vote", clean),
    ]);
    const checkin = { love: 0, devil: 0 };
    for (const r of checkinRows) {
      if (r.side === 'love') checkin.love = Number(r.c) || 0;
      else if (r.side === 'devil') checkin.devil = Number(r.c) || 0;
    }
    const clips = Object.create(null);
    for (const r of clipRows) clips[r.clip_key] = Number(r.c) || 0;
    const votes = Object.create(null);
    for (const r of voteRows) {
      if (!votes[r.target_key]) votes[r.target_key] = { up: 0, down: 0 };
      if (r.vote === 'up') votes[r.target_key].up = Number(r.c) || 0;
      else if (r.vote === 'down') votes[r.target_key].down = Number(r.c) || 0;
    }
    const entry = { dayKey, at: now, checkin, clips, votes };
    interactionsTotalsCache.set(clean, entry);
    return entry;
  }

  async function buildStarInteractions(slug, detail, req, preResolvedMember = undefined, preDayKey = '') {
    const clean = String(slug || '').toLowerCase();
    const dayKey = preDayKey || beijingDayStr(Date.now());
    const [{ voterKey, member }, totals] = await Promise.all([
      resolveVoter(req, false, preResolvedMember),
      getInteractionTotals(clean, dayKey),
    ]);
    let mySide = null;
    const myClips = new Set();
    const myVotes = Object.create(null);
    const myWallLikes = new Set();
    if (voterKey) {
      const [cRow, lRows, vRows] = await Promise.all([
        db.qGet('SELECT side FROM star_checkins WHERE star_slug = ? AND day_key = ? AND voter_key = ?', clean, dayKey, voterKey),
        db.qAll('SELECT clip_key FROM star_clip_likes WHERE star_slug = ? AND voter_key = ?', clean, voterKey),
        db.qAll('SELECT target_key, vote FROM star_votes WHERE star_slug = ? AND voter_key = ?', clean, voterKey),
      ]);
      if (cRow && (cRow.side === 'love' || cRow.side === 'devil')) mySide = cRow.side;
      for (const r of lRows) myClips.add(r.clip_key);
      for (const r of vRows) {
        if (r.vote === 'up' || r.vote === 'down') {
          if (voterKey.startsWith('m:') && r.vote === 'up') {
            const wm = /^wall:([1-9]\d{0,9})$/.exec(String(r.target_key || ''));
            if (wm) {
              myWallLikes.add(Number(wm[1]));
              continue;
            }
          }
          myVotes[r.target_key] = r.vote;
        }
      }
    }
    const staticKeys = getStaticInteractionKeys(clean);
    const clips = {};
    const addClip = (k) => {
      if (!k || !CLIP_KEY_RE.test(k)) return;
      clips[k] = { likes: Number(totals.clips[k]) || 0, liked: myClips.has(k) };
    };
    for (const k of staticKeys.clips) addClip(k);
    for (const c of (detail?.clips || [])) {
      const key = (c && typeof c.bvid === 'string' && /^BV[0-9A-Za-z]{8,14}$/.test(c.bvid))
        ? c.bvid
        : (Number.isSafeInteger(Number(c?.id)) && Number(c.id) > 0 ? '#' + Number(c.id) : '');
      addClip(key);
    }
    for (const k of Object.keys(totals.clips)) addClip(k);

    const votes = {};
    const addVote = (k, baseLikes = 0) => {
      if (!k || !VOTE_KEY_RE.test(k)) return;
      const vt = totals.votes[k] || { up: 0, down: 0 };
      votes[k] = {
        likes: Math.max(0, Number(baseLikes) || 0) + (Number(vt.up) || 0),
        dislikes: Number(vt.down) || 0,
        vote: myVotes[k] || null,
      };
    };
    for (const k of staticKeys.votes) addVote(k, 0);
    for (const m of (detail?.memes || [])) {
      if (m?.id > 0) addVote(`meme:${Number(m.id)}`, 0);
    }
    for (const n of (detail?.notes || [])) {
      if (n?.id > 0 && String(n.content || '').trim().startsWith('【直播许愿】')) {
        addVote(`wish:${Number(n.id)}`, Number(n.likes) || 0);
      }
    }
    for (const k of Object.keys(totals.votes)) {
      if (!Object.prototype.hasOwnProperty.call(votes, k) && !k.startsWith('wish:')) addVote(k, 0);
    }

    return {
      interactions: {
        checkin: {
          date: dayKey,
          love: totals.checkin.love,
          devil: totals.checkin.devil,
          side: mySide,
          writable: true,
        },
        clips,
        clipLikesWritable: true,
        votes,
        memeVotesWritable: true,
        wishVotesWritable: true,
      },
      member,
      myWallLikes,
    };
  }

  // ---------- 静态上传文件出流（支持图片与 MP3/MP4/WebM HTTP Range 流式播放） ----------
  function serveUpload(req, res, filename) {
    const clean = String(filename || '').trim();
    if (!/^(?:bili_cache\/[0-9a-f]{40}\.(?:webp|jpg|jpeg|png|gif)|(?:thumbs|previews)\/[a-z0-9_-]+\.webp|[a-z0-9_-]+\.(?:png|jpg|gif|webp|mp3|mp4|webm))$/i.test(clean)) {
      res.writeHead(404, { 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
    const full = path.join(uploadsDir, clean);
    let st;
    try { st = fs.statSync(full); } catch {
      res.writeHead(404, { 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
    if (!st.isFile()) {
      res.writeHead(404, { 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
    const ext = path.extname(clean).toLowerCase();
    const ctMap = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
      '.mp3': 'audio/mpeg',
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
    };
    const ct = ctMap[ext] || 'application/octet-stream';
    const total = st.size;
    function pipeFile(status, headers, streamOpts) {
      if (req.method === 'HEAD') {
        res.writeHead(status, headers);
        res.end();
        return;
      }
      const stream = streamOpts ? fs.createReadStream(full, streamOpts) : fs.createReadStream(full);
      stream.on('open', () => {
        if (res.destroyed || res.writableEnded) { stream.destroy(); return; }
        res.writeHead(status, headers);
        stream.pipe(res);
      });
      stream.on('error', (err) => {
        if (!res.headersSent) {
          res.writeHead(err && err.code === 'ENOENT' ? 404 : 500, { 'Cache-Control': 'no-store' });
          res.end();
        } else {
          res.destroy();
        }
      });
      res.on?.('close', () => {
        if (!res.writableEnded) stream.destroy();
      });
    }
    const rangeHdr = req.headers.range;
    if (rangeHdr && (ext === '.mp3' || ext === '.mp4' || ext === '.webm')) {
      const m = String(rangeHdr).match(/^bytes=(\d*)-(\d*)$/);
      if (m) {
        const start = m[1] ? parseInt(m[1], 10) : 0;
        const end = m[2] ? Math.min(parseInt(m[2], 10), total - 1) : total - 1;
        if (start >= 0 && start <= end && end < total) {
          pipeFile(206, {
            'Content-Type': ct,
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
            'Cache-Control': 'public, max-age=31536000, immutable',
          }, { start, end });
          return;
        }
      }
    }
    pipeFile(200, {
      'Content-Type': ct,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Length': total,
    });
  }

  // ---------- B站切片定点 UP 主同步引擎 + SSRF 安全封面代理 ----------
  function biliCacheKeyFromUrl(rawUrl) {
    let target;
    try {
      target = new URL(String(rawUrl || '').trim());
    } catch {
      return '';
    }
    if ((target.protocol !== 'https:' && target.protocol !== 'http:') || !BILI_ALLOWED_HOSTS.has(target.hostname.toLowerCase())) {
      return '';
    }
    target.search = '';
    target.hash = '';
    const baseUrl = target.toString();
    const fetchUrl = baseUrl.includes('@') ? baseUrl : `${baseUrl}@640w_400h_1c.webp`;
    return crypto.createHash('sha1').update(fetchUrl).digest('hex');
  }

  function resolveClipCoverUrl(rawCover) {
    const s = String(rawCover || '').trim();
    if (!s.startsWith('/api/bili-cover?')) return s;
    try {
      const u = new URL(s, 'http://local');
      const key = biliCacheKeyFromUrl(u.searchParams.get('url') || '');
      if (key) {
        const fname = biliCacheFiles.get(key);
        if (fname) return `/uploads/bili_cache/${fname}`;
      }
    } catch {}
    return s;
  }

  function redirectBiliCache(res, filename) {
    res.writeHead(301, {
      'Location': `/uploads/bili_cache/${filename}`,
      'Cache-Control': 'public, max-age=604800, immutable',
    });
    res.end();
  }

  async function serveBiliCover(req, res, rawUrl) {
    let target;
    try {
      target = new URL(String(rawUrl || '').trim());
    } catch {
      res.writeHead(400, { 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
    if ((target.protocol !== 'https:' && target.protocol !== 'http:') || !BILI_ALLOWED_HOSTS.has(target.hostname.toLowerCase())) {
      res.writeHead(403, { 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
    // Strip arbitrary query/hash strings so callers cannot cache-bust disk/RAM with ?x=1..N
    target.search = '';
    target.hash = '';
    const baseUrl = target.toString();
    const fetchUrl = baseUrl.includes('@') ? baseUrl : `${baseUrl}@640w_400h_1c.webp`;
    const key = crypto.createHash('sha1').update(fetchUrl).digest('hex');

    const existing = biliCacheFiles.get(key);
    if (existing) {
      const existingPath = path.join(biliCacheDir, existing);
      try {
        const st = fs.statSync(existingPath);
        if (st.isFile() && st.size > 100) {
          redirectBiliCache(res, existing);
          return;
        }
        biliCacheFiles.delete(key);
      } catch {
        biliCacheFiles.delete(key);
      }
    }

    // 兼容旧版 .img 缓存文件：识别真实图片格式并重命名后交由 Caddy 静态直出
    const legacyPath = path.join(biliCacheDir, `${key}.img`);
    try {
      const st = fs.statSync(legacyPath);
      if (st.isFile() && st.size > 100) {
        const buf = fs.readFileSync(legacyPath);
        const info = detectImageType(buf);
        if (info) {
          const filename = `${key}${info.ext}`;
          const finalPath = path.join(biliCacheDir, filename);
          fs.renameSync(legacyPath, finalPath);
          try { fs.chmodSync(finalPath, 0o644); } catch {}
          rememberBiliCacheFile(key, filename);
          redirectBiliCache(res, filename);
          return;
        }
      }
    } catch {}

    if (!checkRateLimit(getClientIp(req), 'bili_cover', 120, 60 * 1000)) {
      res.writeHead(429, { 'Cache-Control': 'no-store' });
      res.end();
      return;
    }

    async function fetchUpstreamCover(u) {
      return await fetch(u, {
        signal: AbortSignal.timeout(10000),
        redirect: 'manual',
        headers: { 'User-Agent': BILI_UA, 'Referer': 'https://www.bilibili.com/' },
      });
    }

    try {
      let pending = biliCoverInFlight.get(key);
      if (!pending) {
        pending = (async () => {
          let upstream = await fetchUpstreamCover(fetchUrl);
          if (!upstream.ok && fetchUrl !== baseUrl) {
            try { await upstream.body?.cancel(); } catch {}
            upstream = await fetchUpstreamCover(baseUrl);
          }
          if (!upstream.ok || (upstream.status >= 300 && upstream.status < 400)) {
            try { await upstream.body?.cancel(); } catch {}
            return { status: 502 };
          }
          const buf = await readResponseBufferBounded(upstream, 3 * 1024 * 1024);
          const info = detectImageType(buf);
          if (!info || buf.length <= 100) {
            return { status: 502 };
          }
          const filename = `${key}${info.ext}`;
          const finalPath = path.join(biliCacheDir, filename);
          try {
            const tmpPath = `${finalPath}.${process.pid}.${Date.now()}.tmp`;
            fs.writeFileSync(tmpPath, buf);
            fs.chmodSync(tmpPath, 0o644);
            fs.renameSync(tmpPath, finalPath);
            rememberBiliCacheFile(key, filename);
          } catch {}
          return { status: 200, buf, ct: info.ct };
        })().finally(() => {
          if (biliCoverInFlight.get(key) === pending) biliCoverInFlight.delete(key);
        });
        biliCoverInFlight.set(key, pending);
      }
      const result = await pending;
      if (!result || result.status !== 200) {
        res.writeHead(502, { 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      res.writeHead(200, {
        'Content-Type': result.ct,
        'Content-Length': result.buf.length,
        'Cache-Control': 'public, max-age=604800, immutable',
      });
      if (req.method === 'HEAD') { res.end(); return; }
      res.end(result.buf);
    } catch {
      res.writeHead(504, { 'Cache-Control': 'no-store' });
      res.end();
    }
  }

  const BILI_SYNC_INTERVAL_MS = 2 * 3600 * 1000;
  let biliSyncRunning = false;
  let lastBiliSyncAt = 0;

  async function getBiliSyncMeta() {
    try {
      const [rAt, rHist] = await Promise.all([
        db.qGet("SELECT value FROM meta WHERE key = 'bili_last_sync_at'"),
        db.qGet("SELECT value FROM meta WHERE key = 'bili_sync_history'"),
      ]);
      const at = Number(rAt && rAt.value) || lastBiliSyncAt || 0;
      const history = safeJsonParse(rHist && rHist.value, []);
      return {
        last_sync_at: at,
        interval_ms: BILI_SYNC_INTERVAL_MS,
        history: Array.isArray(history) ? history.slice(0, 20) : [],
      };
    } catch {
      return { last_sync_at: lastBiliSyncAt || 0, interval_ms: BILI_SYNC_INTERVAL_MS, history: [] };
    }
  }

  async function recordBiliSyncRun(entry) {
    try {
      const cur = await getBiliSyncMeta();
      const nextHist = [entry, ...cur.history].slice(0, 20);
      await db.qRun(
        "INSERT INTO meta(key, value) VALUES ('bili_sync_history', ?) ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value",
        JSON.stringify(nextHist)
      );
      if (entry.ok) {
        await db.qRun(
          "INSERT INTO meta(key, value) VALUES ('bili_last_sync_at', ?) ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value",
          String(entry.at)
        );
      }
    } catch {}
  }

  async function syncBiliClips(targetOrOpts = '', trigger = 'auto') {
    if (biliSyncRunning) return { ok: false, error: '同步正在进行中，请稍候' };
    biliSyncRunning = true;
    const opts = (targetOrOpts && typeof targetOrOpts === 'object')
      ? targetOrOpts
      : { starSlug: String(targetOrOpts || '').trim().toLowerCase() };
    try {
      const result = await biliEngine.syncWatchUps({
        db,
        upId: Number(opts.upId) || 0,
        starSlug: String(opts.starSlug || '').trim().toLowerCase(),
        trigger,
        invalidateHomeCache,
        recordBiliSyncRun,
      });
      if (result.ok) {
        lastBiliSyncAt = result.synced_at || Date.now();
        if ((Number(result.added) || 0) > 0 || (Number(result.updated) || 0) > 0) {
          notifyDigestChange();
        }
      }
      return result;
    } catch (e) {
      const errMsg = String(e && e.message || e);
      await recordBiliSyncRun({
        at: Date.now(),
        trigger,
        target: opts.upId ? `up:${opts.upId}` : (opts.starSlug || 'all'),
        ok: false,
        added: 0,
        updated: 0,
        error: errMsg.slice(0, 120),
      });
      if (log) log(`[bili-sync] error trigger=${trigger}: ${errMsg}`);
      return { ok: false, error: errMsg };
    } finally {
      biliSyncRunning = false;
    }
  }

  // 启动 10 秒后检查数据库持久化记录：仅当配置了启用的定点 UP 主且距上次同步已满 2 小时时自动补扫
  const biliBootTimer = biliSyncInApi ? setTimeout(async () => {
    try {
      const [upCntRow, meta] = await Promise.all([
        db.qGet('SELECT COUNT(*) AS c FROM bili_watch_ups WHERE enabled = 1').catch(() => ({ c: 0 })),
        getBiliSyncMeta(),
      ]);
      const upCnt = Number(upCntRow && upCntRow.c) || 0;
      if (upCnt <= 0) return;
      const elapsed = Date.now() - (Number(meta.last_sync_at) || 0);
      if (!meta.last_sync_at || elapsed >= BILI_SYNC_INTERVAL_MS) {
        await syncBiliClips({}, 'boot');
      }
    } catch {}
  }, 10000) : null;
  const biliSyncTimer = biliSyncInApi ? setInterval(() => { syncBiliClips({}, 'auto'); }, BILI_SYNC_INTERVAL_MS) : null;

  // 定期清理孤儿上传文件（数据库不再引用且超过宽限期的 /uploads/* 文件及 /uploads/bili_cache/* 封面缓存）
  async function cleanupOrphanUploads(minAgeMs = 3600 * 1000) {
    let files = [];
    try { files = fs.readdirSync(uploadsDir); } catch { return { scanned: 0, removed: 0, freed_bytes: 0, bili_cache_removed: 0 }; }
    const [pRows, cRows, gRows, ctRows, songRows, upRows] = await Promise.all([
      db.qAll("SELECT cover_url FROM star_profiles WHERE cover_url LIKE '/uploads/%'"),
      db.qAll("SELECT cover_url, url FROM clips WHERE cover_url <> '' OR url LIKE '/uploads/%'"),
      db.qAll("SELECT image_url FROM gallery_items WHERE image_url LIKE '/uploads/%'"),
      db.qAll("SELECT avatar_url FROM community_contributors WHERE avatar_url LIKE '/uploads/%'").catch(() => []),
      db.qAll("SELECT audio_url FROM daily_songs WHERE audio_url LIKE '/uploads/%'").catch(() => []),
      db.qAll("SELECT face_url FROM bili_watch_ups WHERE face_url <> ''").catch(() => []),
    ]);
    const used = new Set();
    const usedBiliKeys = new Set();
    const mark = (u) => {
      const s = String(u || '').trim();
      if (s.startsWith('/uploads/bili_cache/')) {
        const base = path.basename(s.split('?')[0]);
        const m = base.match(/^([0-9a-f]{40})\./i);
        if (m) usedBiliKeys.add(m[1].toLowerCase());
      } else if (s.startsWith('/uploads/')) {
        used.add(path.basename(s.split('?')[0]));
      } else if (s.startsWith('/api/bili-cover?')) {
        try {
          const parsed = new URL(s, 'http://local');
          const key = biliCacheKeyFromUrl(parsed.searchParams.get('url') || '');
          if (key) usedBiliKeys.add(key);
        } catch {}
      }
    };
    for (const r of pRows) mark(r.cover_url);
    for (const r of cRows) { mark(r.cover_url); mark(r.url); }
    for (const r of gRows) mark(r.image_url);
    for (const r of ctRows) mark(r.avatar_url);
    for (const r of songRows) mark(r.audio_url);
    for (const r of upRows) mark(r.face_url);

    const nowMs = Date.now();
    let removed = 0;
    let freedBytes = 0;
    for (const name of files) {
      if (!name || name.startsWith('.') || used.has(name)) continue;
      const fp = path.join(uploadsDir, name);
      try {
        const st = fs.statSync(fp);
        if (!st.isFile()) continue;
        if (nowMs - st.mtimeMs < minAgeMs) continue;
        fs.unlinkSync(fp);
        removed++;
        freedBytes += st.size;
      } catch {}
    }
    const derivClean = mediaPipeline.cleanupOrphanDerivatives(used, minAgeMs);
    removed += derivClean.removed;
    freedBytes += derivClean.freed_bytes;

    // 同步回收 uploads/bili_cache 中已无任何切片或白名单 UP 主引用的旧封面缓存（至少 24h 宽限，手工触发时沿用 minAgeMs）
    const biliMinAgeMs = Math.max(minAgeMs, 5 * 60 * 1000);
    let biliCacheRemoved = 0;
    try {
      for (const name of fs.readdirSync(biliCacheDir)) {
        const m = name.match(/^([0-9a-f]{40})\.(webp|jpg|jpeg|png|gif|img)$/i);
        if (!m) continue;
        const key = m[1].toLowerCase();
        if (usedBiliKeys.has(key)) continue;
        const fp = path.join(biliCacheDir, name);
        try {
          const st = fs.statSync(fp);
          if (!st.isFile()) continue;
          if (nowMs - st.mtimeMs < biliMinAgeMs) continue;
          fs.unlinkSync(fp);
          biliCacheFiles.delete(key);
          biliCacheRemoved++;
          removed++;
          freedBytes += st.size;
        } catch {}
      }
    } catch {}

    return { scanned: files.length, removed, freed_bytes: freedBytes, bili_cache_removed: biliCacheRemoved };
  }
  const orphanCleanTimer = setInterval(() => {
    cleanupOrphanUploads().catch(() => {});
  }, 6 * 3600 * 1000);
  orphanCleanTimer.unref();

  async function checkIpBanned(ip) {
    const ipHash = hashClientIp(ip);
    const nowMs = Date.now();
    const row = await db.qGet('SELECT ip_hash, reason, expires_at FROM banned_ips WHERE ip_hash = ? AND expires_at > ?', ipHash, nowMs);
    return { ipHash, ban: row || null };
  }

  // ---------- 全站访客统计（匿名不可逆哈希 UV/PV，不存明文 IP） ----------
  function beijingDayStr(ms = Date.now()) {
    const d = new Date(ms + 8 * 3600 * 1000);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  }
  const BOT_UA_RE = /bot|spider|crawl|slurp|curl|wget|python|go-http-client|uptime|monitor|lighthouse|pingdom|datadog|axios|node-fetch|postman/i;
  let siteVisitCache = { day: '', total_uv: 0, today_uv: 0, total_pv: 0, loaded_at: 0 };
  let siteVisitMetaSeeded = false;
  let siteVisitSeedFlight = null;
  const visitDebounce = new Map();

  async function readSiteVisitMetaRows() {
    const rows = await db.qAll("SELECT key, value FROM meta WHERE key IN ('site_uv_total', 'site_pv_total')");
    if (!Array.isArray(rows) || rows.length < 2) return null;
    let uv = null;
    let pv = null;
    for (const r of rows) {
      if (r && r.key === 'site_uv_total') uv = Number(r.value);
      else if (r && r.key === 'site_pv_total') pv = Number(r.value);
    }
    if (!Number.isFinite(uv) || !Number.isFinite(pv)) return null;
    siteVisitMetaSeeded = true;
    return { uv: Math.max(0, uv), pv: Math.max(0, pv) };
  }

  async function ensureSiteVisitMetaSeeded() {
    if (siteVisitSeedFlight) return siteVisitSeedFlight;
    siteVisitSeedFlight = (async () => {
      const existing = await readSiteVisitMetaRows();
      if (existing) return existing;
      const totRow = await db.qGet('SELECT COUNT(*) AS uv, COALESCE(SUM(visits), 0) AS pv FROM site_visitors');
      const uv = Math.max(0, Number(totRow && totRow.uv) || 0);
      const pv = Math.max(0, Number(totRow && totRow.pv) || 0);
      try {
        await db.qRun(
          "INSERT INTO meta (key, value) VALUES ('site_uv_total', ?), ('site_pv_total', ?) ON CONFLICT (key) DO NOTHING",
          String(uv), String(pv)
        );
        const confirmed = await readSiteVisitMetaRows();
        if (confirmed) return confirmed;
      } catch {}
      return { uv, pv };
    })().finally(() => {
      siteVisitSeedFlight = null;
    });
    return siteVisitSeedFlight;
  }

  async function getSiteVisitStats(force = false) {
    const day = beijingDayStr();
    const nowMs = Date.now();
    if (!force && siteVisitCache.day === day && nowMs - siteVisitCache.loaded_at < 30000) {
      return {
        total_uv: siteVisitCache.total_uv,
        today_uv: siteVisitCache.today_uv,
        total_pv: siteVisitCache.total_pv,
      };
    }
    try {
      const [totals, dayRow] = await Promise.all([
        siteVisitMetaSeeded
          ? readSiteVisitMetaRows().then((m) => m || ensureSiteVisitMetaSeeded())
          : ensureSiteVisitMetaSeeded(),
        db.qGet('SELECT COUNT(*) AS uv FROM site_daily_visits WHERE day = ?', day),
      ]);
      siteVisitCache = {
        day,
        total_uv: Number(totals && totals.uv) || 0,
        today_uv: Number(dayRow && dayRow.uv) || 0,
        total_pv: Number(totals && totals.pv) || 0,
        loaded_at: nowMs,
      };
    } catch {}
    return {
      total_uv: siteVisitCache.total_uv,
      today_uv: siteVisitCache.today_uv,
      total_pv: siteVisitCache.total_pv,
    };
  }

  async function recordSiteVisit(req, ip) {
    const ua = String(req.headers['user-agent'] || '').trim();
    if (!ua || BOT_UA_RE.test(ua)) return;
    const cleanIp = String(ip || '').trim();
    if (!cleanIp || cleanIp === '127.0.0.1' || cleanIp === '::1') return;
    const nowMs = Date.now();
    const day = beijingDayStr(nowMs);
    const uaKey = ua.slice(0, 96).toLowerCase();
    const vHash = crypto.createHash('sha256').update(`niuniu-uv:${cleanIp}|${uaKey}`).digest('hex').slice(0, 24);
    const dKey = `${day}:${vHash}`;
    const prev = visitDebounce.get(dKey) || 0;
    if (nowMs - prev < 30 * 60 * 1000) return;
    if (visitDebounce.size >= 12000) {
      for (const [k, ts] of visitDebounce.entries()) {
        if (!k.startsWith(day + ':') || nowMs - ts > 30 * 60 * 1000) visitDebounce.delete(k);
      }
      while (visitDebounce.size >= 12000) {
        const oldest = visitDebounce.keys().next().value;
        if (!oldest) break;
        visitDebounce.delete(oldest);
      }
    }
    visitDebounce.set(dKey, nowMs);
    try {
      const [rTot, rDay] = await Promise.all([
        db.qGet(
          `INSERT INTO site_visitors (visitor_hash, first_seen, last_seen, visits)
           VALUES (?, ?, ?, 1)
           ON CONFLICT (visitor_hash) DO UPDATE SET last_seen = EXCLUDED.last_seen, visits = site_visitors.visits + 1
           RETURNING (xmax = 0) AS is_new`,
          vHash, nowMs, nowMs
        ),
        db.qGet(
          `INSERT INTO site_daily_visits (day, visitor_hash, hits)
           VALUES (?, ?, 1)
           ON CONFLICT (day, visitor_hash) DO UPDATE SET hits = site_daily_visits.hits + 1
           RETURNING (xmax = 0) AS is_new_today`,
          day, vHash
        ),
      ]);
      // 原子递增 meta 计数器（若尚未种子化，则一次性由 site_visitors 种子化且不重复 +1）
      try {
        const alreadySeeded = siteVisitMetaSeeded || Boolean(await readSiteVisitMetaRows());
        if (alreadySeeded) {
          if (rTot && rTot.is_new) {
            await db.qRun(
              `UPDATE meta
               SET value = (COALESCE(NULLIF(value, ''), '0')::bigint + 1)::text
               WHERE key IN ('site_uv_total', 'site_pv_total')`
            );
          } else {
            await db.qRun(
              `UPDATE meta
               SET value = (COALESCE(NULLIF(value, ''), '0')::bigint + 1)::text
               WHERE key = 'site_pv_total'`
            );
          }
        } else {
          await ensureSiteVisitMetaSeeded();
        }
      } catch {}
      if (siteVisitCache.day !== day) {
        await getSiteVisitStats(true);
      } else if (siteVisitCache.loaded_at > 0) {
        if (rTot && rTot.is_new) siteVisitCache.total_uv += 1;
        if (rDay && rDay.is_new_today) siteVisitCache.today_uv += 1;
        siteVisitCache.total_pv += 1;
      }
    } catch {}
  }

  // ---------- 全站切片库分页检索 ----------
  async function queryAllClips({ star = 'all', q = '', sort = 'latest', page = 1, limit = 24 } = {}) {
    const cleanStar = String(star || 'all').trim().toLowerCase();
    const filterStar = cleanStar !== 'all' && STAR_BY_SLUG.has(cleanStar) ? cleanStar : '';
    const kw = safeStr(q, 40);
    const pg = Math.max(1, Math.min(200, Number.parseInt(page, 10) || 1));
    const lim = Math.max(6, Math.min(48, Number.parseInt(limit, 10) || 24));
    const offset = (pg - 1) * lim;

    const where = ["status = 'approved'", GLOBAL_PUBLIC_CLIP_FILTER_SQL];
    const params = [];
    if (filterStar) {
      where.push('star_slug = ?');
      params.push(filterStar);
    }
    if (kw) {
      const like = `%${kw}%`;
      where.push('(title ILIKE ? OR description ILIKE ? OR author_nick ILIKE ? OR tags ILIKE ?)');
      params.push(like, like, like, like);
    }
    const whereSql = where.join(' AND ');
    const orderSql = sort === 'play'
      ? 'play_count DESC, COALESCE(NULLIF(pub_ts, 0), created_at) DESC, id DESC'
      : 'featured DESC, COALESCE(NULLIF(pub_ts, 0), created_at) DESC, play_count DESC, id DESC';

    const [totRow, starCntRows, rows, profileRows] = await Promise.all([
      db.qGet(`SELECT COUNT(*) AS c FROM clips WHERE ${whereSql}`, ...params),
      db.qAll(`SELECT star_slug, COUNT(*) AS c FROM clips WHERE status = 'approved' AND ${GLOBAL_PUBLIC_CLIP_FILTER_SQL} GROUP BY star_slug`),
      db.qAll(
        `SELECT id, star_slug, title, platform, url, cover_url, duration, tags, featured, author_nick,
                bvid, description, play_count, pub_ts, source, member_verified, created_at
         FROM clips WHERE ${whereSql}
         ORDER BY ${orderSql}
         LIMIT ? OFFSET ?`,
        ...params, lim, offset
      ),
      db.qAll('SELECT slug, room_id, name, accent_color FROM star_profiles'),
    ]);

    const starMeta = new Map();
    for (const p of profileRows) {
      starMeta.set(p.slug, {
        slug: p.slug,
        name: p.name,
        accent_color: p.accent_color,
        avatar_proxy: `/api/room-avatar/${encodeURIComponent(p.room_id)}`,
      });
    }
    const countsByStar = {};
    let allTotal = 0;
    for (const r of starCntRows) {
      const n = Number(r.c) || 0;
      countsByStar[r.star_slug] = n;
      allTotal += n;
    }
    const total = Number(totRow && totRow.c) || 0;
    const items = rows.map((r) => ({
      ...r,
      cover_url: resolveClipCoverUrl(r.cover_url),
      play_count: Number(r.play_count) || 0,
      pub_ts: Number(r.pub_ts) || 0,
      created_at: Number(r.created_at) || 0,
      star: starMeta.get(r.star_slug) || null,
    }));
    return {
      total,
      all_total: allTotal,
      page: pg,
      limit: lim,
      has_more: offset + items.length < total,
      counts_by_star: countsByStar,
      items,
    };
  }

  const homeCache = new SnapshotCache('home',1,3000);
  const starCache = new SnapshotCache('star',16,3000);
  const siteNoticeCache = new SnapshotCache('site_notice',1,3000);
  let homeDebounceTimer = null;

  async function getSiteNoticeBundle() {
    try {
      return await siteNoticeCache.get('current', 15000, async () => {
        const row = await db.qGet("SELECT value FROM meta WHERE key = 'site_notice'");
        const parsed = row && row.value ? safeJsonParse(row.value, null) : null;
        const notice = normalizeSiteNotice(parsed);
        const publicEntry = buildResponseEntry({ notice: publicSiteNotice(notice) }, { precompress });
        edge.write('cosmos-site-notice', publicEntry);
        return { notice, publicEntry };
      });
    } catch {
      const notice = normalizeSiteNotice(null);
      return { notice, publicEntry: buildResponseEntry({ notice: publicSiteNotice(notice) }, { precompress }) };
    }
  }
  async function getSiteNotice() {
    return (await getSiteNoticeBundle()).notice;
  }

  function scheduleDebouncedHomeInvalidate() {
    if (homeDebounceTimer) return;
    homeDebounceTimer = setTimeout(() => {
      homeDebounceTimer = null;
      homeCache.clear();
      edge.unlink('cosmos-home');
    }, 3000);
    homeDebounceTimer.unref?.();
  }

  function invalidateStarEngagement(starSlug, { broadcast = true } = {}) {
    const clean = String(starSlug || '').trim().toLowerCase();
    if (clean) {
      starCache.deletePrefix(clean + '/');
      invalidateInteractionsCache(clean);
      edge.unlink(`cosmos-star-${clean}`);
    }
    scheduleDebouncedHomeInvalidate();
    if (broadcast && clean) bus.notify('star', clean);
  }

  function invalidateHomeCache({ broadcast = true } = {}) {
    if (homeDebounceTimer) {
      clearTimeout(homeDebounceTimer);
      homeDebounceTimer = null;
    }
    homeCache.clear();
    starCache.clear(); // sibling navigation also uses the roster
    siteNoticeCache.clear();
    kevinContributors.invalidate();
    edge.unlink('cosmos-home');
    edge.unlink('cosmos-site-notice');
    edge.clearPrefix('cosmos-star-');
    if (broadcast) bus.notify('home', '');
  }

  function handleInvalidation(msg) {
    if (!msg || typeof msg !== 'object') return;
    const scope = String(msg.scope || '');
    const key = String(msg.key || '');
    if (scope === 'home') {
      try { mediaPipeline.syncIndex(true); } catch {}
      invalidateHomeCache({ broadcast: false });
      return;
    }
    if (scope === 'star') {
      invalidateStarEngagement(key, { broadcast: false });
      return;
    }
    if (scope === 'session') {
      if (key.startsWith('m:t:')) evictSessionToken('m', key.slice(4), { broadcast: false });
      else if (key.startsWith('a:t:')) evictSessionToken('a', key.slice(4), { broadcast: false });
      else if (key.startsWith('m:u:')) evictSessionsByUser('m', Number(key.slice(4)), { broadcast: false });
      else if (key.startsWith('a:u:')) evictSessionsByUser('a', Number(key.slice(4)), { broadcast: false });
      else sessionCache.clear();
      return;
    }
    if (scope === 'privacy') {
      invalidatePrivacyState({ clearHome: true, broadcast: false, notifyServer: false });
    }
  }

  // 小课堂首次访问时建表并种子初始化。并发请求共享同一次初始化，失败后可重试。
  let guideHandler;
  function getGuideHandler() {
    guideHandler ??= postgresGuides(db)
      .then(store => createGuideHandler(store, { getAdminFromReq, getMemberFromReq, verifySameOriginPost, readJsonBody, checkSubmissionSafety }))
      .catch(err => { guideHandler = undefined; throw err; });
    return guideHandler;
  }

  // ---------- HTTP 路由分发（返回 true 表示已处理） ----------
  async function handleRequest(req, res, url, pathname, sendJson) {
    if (pathname === '/api/liaoliao/guides') {
      res.setHeader('Cache-Control', 'private, no-store');
      const reqIp = getClientIp(req);
      const write = req.method === 'POST';
      if (write) {
        const { ban } = await checkIpBanned(reqIp);
        if (ban) {
          sendJson(res, 403, { error: '当前网络已被临时限制投稿，请稍后再试' });
          return true;
        }
      }
      if (!checkRateLimit(reqIp, write ? 'liaoliao_guides_write' : 'liaoliao_guides_read', write ? 60 : 180, 60000)) {
        sendJson(res, 429, { error: '操作太频繁，请稍后再试' });
        return true;
      }
      const handleGuides = await getGuideHandler();
      await handleGuides(req, res, sendJson);
      return true;
    }

    if (pathname === '/api/bili-cover') {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: 'method not allowed' });
        return true;
      }
      await serveBiliCover(req, res, url.searchParams.get('url') || '');
      return true;
    }

    const mgha = pathname.match(/^\/api\/gh-avatar\/([a-zA-Z0-9-]{1,39})$/);
    if (mgha) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: 'method not allowed' });
        return true;
      }
      await serveGithubAvatar(req, res, mgha[1]);
      return true;
    }

    if (pathname.startsWith('/uploads/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: 'method not allowed' });
        return true;
      }
      serveUpload(req, res, pathname.slice('/uploads/'.length));
      return true;
    }

    // /api/member/ledger 由 server.mjs 处理
    if (pathname === '/api/member/ledger') {
      return false;
    }

    if (!pathname.startsWith('/api/cosmos') && !pathname.startsWith('/api/admin') && !pathname.startsWith('/api/member')) {
      return false;
    }

    if (pathname.startsWith('/api/member/') || pathname.startsWith('/api/admin/')) {
      res.setHeader('Cache-Control', 'private, no-store');
    }

    if ((req.method === 'POST' || req.method === 'DELETE') && (pathname.startsWith('/api/member/') || pathname.startsWith('/api/admin/'))) {
      const allowAudioStream = req.method === 'POST' && /^\/api\/admin\/star\/[a-z0-9_-]+\/songs$/i.test(pathname);
      if (!verifySameOriginPost(req, res, sendJson, { allowAudioStream })) return true;
    }

    const songsPublic = pathname.match(/^\/api\/cosmos\/star\/([a-z0-9_-]+)\/songs$/i);
    if (songsPublic && req.method === 'GET') {
      const slug = songsPublic[1].toLowerCase();
      if (!STAR_BY_SLUG.has(slug)) { sendJson(res, 404, { error: 'star not found' }); return true; }
      const cached = songsCache.get(slug);
      if (cached) {
        sendJson(res, 200, cached);
        return true;
      }
      const songs = await db.qAll(`
        SELECT id, title, artist, display_date AS date, audio_url, active, created_at, updated_at
        FROM daily_songs WHERE star_slug = ? ORDER BY active DESC, created_at DESC LIMIT 50
      `, slug);
      const active = songs.find((s) => Number(s.active) === 1) || songs[0] || null;
      const payload = { songs, active_id: active ? Number(active.id) : '' };
      songsCache.set(slug, payload);
      sendJson(res, 200, payload);
      return true;
    }

    const ip = getClientIp(req);

    try {
    // 答题者身份：登录用户用 member:id，游客用 cookie 里的 guest id（旧 /api/member/daily-quiz/* 已下线）
    async function getQuizActor() {
      const member = await getMemberFromReq(req);
      if (member) {
        return { actorKey: 'm:' + member.id, memberId: member.id, loggedIn: true, setCookie: null };
      }
      const cookies = parseCookies(req);
      let gid = String(cookies.nn_quiz_gid || '').trim();
      if (!/^[0-9a-f-]{16,64}$/i.test(gid)) {
        gid = crypto.randomUUID();
      }
      return {
        actorKey: 'g:' + gid,
        memberId: null,
        loggedIn: false,
        setCookie: buildCookie('nn_quiz_gid', gid, 365 * 24 * 3600, req),
      };
    }

    if (pathname.startsWith('/api/member/daily-quiz/')) {
      sendJson(res, 410, { error: '旧版每日一考接口已下线，请刷新页面使用新版答题' });
      return true;
    }

    // ===== 你就不会（每日一考）：每天 0 点换题、全员同题；会员每天首次答对 +10 虎粮 =====
    // 每 len 天为一轮：用轮次号做种子做 Fisher-Yates 洗牌，轮内每天按顺序取一题；
    // 一轮内每题恰好一次、相邻两天不重复（含两轮交界处）。
    function qiaoQuizShuffle(cycle, len) {
      let s = (Math.imul(cycle, 0x9E3779B1) + 0x85EBCA6B) >>> 0;
      const rand = () => {
        s = (s + 0x6D2B79F5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      const order = Array.from({ length: len }, (_, i) => i);
      for (let i = len - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
      }
      return order;
    }
    function qiaoQuizCycleOrder(cycle, len) {
      if (len <= 1) return [0];
      if (len === 2) return [0, 1];
      const order = qiaoQuizShuffle(cycle, len);
      const prevLast = qiaoQuizShuffle(cycle - 1, len)[len - 1];
      if (order[0] === prevLast) {
        const tmp = order[0]; order[0] = order[1]; order[1] = tmp;
      }
      return order;
    }
    function qiaoQuizDailyIndex(dayKey, len) {
      if (!len || len < 1) return 0;
      const parts = String(dayKey).split('-').map(Number);
      const dayNum = Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000);
      const cycle = Math.floor(dayNum / len);
      const pos = dayNum - cycle * len;
      return qiaoQuizCycleOrder(cycle, len)[pos];
    }
    async function qiaoQuizDailyQuestion(dayKey) {
      if (quizToday?.day_key === dayKey) return quizToday;
      if (Date.now() < retryQuizAt) return null;
      try {
        if (!quizList) {
          quizLoading ??= readQuizList().finally(() => { quizLoading = null; });
          quizList = await quizLoading;
        }
        const raw = quizList[qiaoQuizDailyIndex(dayKey, quizList.length)];
        const { id, type, question, hint, topic } = raw;
        const text = v => typeof v === 'string' && !!v.trim();
        if (!text(id) || !text(question) || !['single','multiple','number','english','word'].includes(type)) throw Error();
        const visible = { id, type, question };
        if (text(hint)) visible.hint = hint;
        if (text(topic)) visible.topic = topic;
        if (type === 'single' || type === 'multiple') {
          const keys = [...'ABCD'].filter(k => text(raw.options?.[k]));
          if (keys.length < 2 || !text(raw.answer) || ![...raw.answer].every(k => keys.includes(k)) ||
              (type === 'single' && raw.answer.length !== 1)) throw Error();
          visible.options = Object.fromEntries(keys.map(k => [k, raw.options[k]]));
        } else {
          if (!text(raw.answer_text)) throw Error();
          if (type !== 'word' && raw.choices != null) {
            if (!Array.isArray(raw.choices) || !raw.choices.every(text)) throw Error();
            visible.choices = raw.choices;
          }
        }
        quizToday = { day_key: dayKey, raw, visible };
        return quizToday;
      } catch {
        quizList = null;
        retryQuizAt = Date.now() + 30000;
        return null;
      }
    }
    if (pathname === '/api/member/quiz-question' && req.method === 'GET') {
      res.setHeader('Cache-Control', 'private, no-store');
      if (!checkRateLimit(ip, 'qiao_quiz_question', 60, 60000)) {
        sendJson(res, 429, { error: '访问过于频繁，请稍后再试' });
        return true;
      }
      const dayKey = beijingDayStr();
      const today = await qiaoQuizDailyQuestion(dayKey);
      if (!today) {
        sendJson(res, 503, { error: '题库暂不可用，请稍后再试' });
        return true;
      }
      const actor = await getQuizActor();
      const payload = { day_key: today.day_key, question: today.visible, logged_in: actor.loggedIn };
      // 仅登录会员：今天已作答时附带已答状态与正确答案，前端据此锁定并只展示正确答案（刷新/重进同样锁定）。
      // 游客不返回任何答案信息，避免先用游客身份套出答案再登录刷分。
      if (actor.loggedIn) {
        const row = await db.qGet(
          'SELECT correct, selected FROM member_daily_quiz_answers WHERE actor_key = ? AND day_key = ?',
          actor.actorKey, dayKey
        );
        if (row) {
          payload.answered = true;
          payload.correct = Number(row.correct) === 1;
          payload.selected = String(row.selected || '');
          payload.correct_answer = String(today.raw.answer || today.raw.answer_text || '');
          payload.correct_text = qiaoQuizCorrectText(today.raw);
        }
      }
      sendJson(res, 200, payload, actor.setCookie ? { 'Set-Cookie': actor.setCookie } : null);
      return true;
    }
    function qiaoQuizJudge(q, answer) {
      const type = q.type || 'single';
      if (type === 'single') return String(answer).trim().toUpperCase() === String(q.answer || '').toUpperCase();
      if (type === 'multiple') {
        const picked = [...String(answer).toUpperCase()].filter((c) => c >= 'A' && c <= 'Z').sort().join('');
        const right = [...String(q.answer || '').toUpperCase()].filter((c) => c >= 'A' && c <= 'Z').sort().join('');
        return Boolean(right) && picked === right;
      }
      const norm = (v) => String(v ?? '').toLowerCase().replace(/[\s.,，。、\/\\\-年月份日]/g, '');
      return Boolean(norm(answer)) && norm(answer) === norm(q.answer_text);
    }
    // 正确答案的可读文本：选择题给出「A. 选项 / B. 选项」，其他题型直接返回标准答案文本（仅发给已作答的登录会员）
    function qiaoQuizCorrectText(q) {
      if (q.options && (q.type === 'single' || q.type === 'multiple')) {
        return [...String(q.answer || '').toUpperCase()]
          .filter((k) => q.options[k])
          .map((k) => k + '. ' + q.options[k])
          .join(' / ');
      }
      return String(q.answer_text ?? '');
    }

    // ===== ihu考试（乔乔题库全题测试）：服务端出题、判题、计时与上榜 =====
    // 仅登录会员可参加（游客调用 start/answer/end 直接 401，不写库）；题库与每日一考共用同一份服务端私有文件
    // （DATA_DIR/exam-private/qiaoqiao-quiz-bank.json），只取其中单选/多选题组卷，并排除该日每日一考题目，
    // 避免会员通过重开考试套取当日每日一考答案。
    // 题目顺序与每题的选项打乱都由本轮 seed 在服务端派生，答案、原始选项键映射、判题与计时都不下发、不信任客户端。
    const QUIZ_TEST_ROUND_TTL_MS = 6 * 60 * 60 * 1000;
    const QUIZ_TEST_CHOICE_TYPES = new Set(['single', 'multiple']);
    const QUIZ_TEST_LB_TTL_MS = 10 * 1000;
    const QUIZ_TEST_LB_LIMIT = 20;
    function qiaoQuizTestOptionKeys(raw) {
      if (!raw || !QUIZ_TEST_CHOICE_TYPES.has(raw.type) || typeof raw.question !== 'string' || !raw.question.trim()) return null;
      const keys = [...'ABCD'].filter((k) => typeof raw.options?.[k] === 'string' && raw.options[k].trim());
      if (keys.length < 2) return null;
      const ans = String(raw.answer || '').toUpperCase();
      if (!ans || new Set(ans).size !== ans.length || ![...ans].every((k) => keys.includes(k))) return null;
      if (raw.type === 'single' && ans.length !== 1) return null;
      return keys;
    }
    async function qiaoQuizTestBank() {
      if (Date.now() < retryQuizAt) return null;
      try {
        if (!quizList) {
          quizLoading ??= readQuizList().finally(() => { quizLoading = null; });
          quizList = await quizLoading;
        }
        const list = quizList.filter((q) => qiaoQuizTestOptionKeys(q));
        return list.length ? list : null;
      } catch {
        quizList = null;
        retryQuizAt = Date.now() + 30000;
        return null;
      }
    }
    // 某日 ihu 考试可用题库：全部合法选择题，但排除该日每日一考题目（避免套取当日每日一考答案）
    // 直接按 qiaoQuizDailyIndex 计算排除题 ID，不覆写全局每日一考缓存 quizToday
    async function qiaoQuizTestExamBank(dayKey) {
      const bank = await qiaoQuizTestBank();
      if (!bank || !quizList?.length) return bank;
      const excludeId = quizList[qiaoQuizDailyIndex(dayKey, quizList.length)]?.id;
      if (!excludeId) return bank;
      const list = bank.filter((q) => q.id !== excludeId);
      return list.length ? list : bank;
    }
    // 仅登录会员可参加：游客直接 401，不创建回合、不写库、不下发答案
    function qiaoQuizTestLoginRequired(actor, res, headers) {
      if (actor.loggedIn) return false;
      sendJson(res, 401, { error: '请先登录水友账号后再参加 ihu 考试', login_required: true }, headers);
      return true;
    }
    function qiaoQuizTestPublicName(row) {
      const vis = row.leaderboard_visibility || 'anonymous';
      const label = String(row.display_name || row.username || '居民');
      const name = vis === 'public'
        ? label
        : vis === 'masked'
          ? (Array.from(label).slice(0, 1).join('') + '***')
          : '匿名水友';
      return { name, visibility: vis };
    }
    function qiaoQuizTestRand(seed) {
      let s = (Number(seed) >>> 0) || 0x9E3779B9;
      return () => {
        s = (s + 0x6D2B79F5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    function qiaoQuizTestShuffle(list, rand) {
      const a = list.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
      }
      return a;
    }
    function qiaoQuizTestOrder(len, seed) {
      return qiaoQuizTestShuffle(Array.from({ length: len }, (_, i) => i), qiaoQuizTestRand(seed));
    }
    function qiaoQuizTestSeed() {
      return crypto.randomBytes(4).readUInt32BE(0);
    }
    // 固定 seed 下某一题的选项视图：显示位置 A/B/C/D 与题库原始选项键的映射只保留在服务端
    function qiaoQuizTestView(raw, seed) {
      const keys = qiaoQuizTestOptionKeys(raw) || [];
      let h = 0x811C9DC5;
      for (const ch of String(seed >>> 0) + ':' + raw.id) {
        h ^= ch.codePointAt(0);
        h = Math.imul(h, 0x01000193);
      }
      let order = qiaoQuizTestShuffle(keys, qiaoQuizTestRand(h >>> 0));
      if (keys.length > 1 && order.join('') === keys.join('')) order = order.slice(1).concat(order[0]);
      const options = {};
      const map = {};
      order.forEach((k, i) => {
        const letter = 'ABCD'[i];
        options[letter] = raw.options[k];
        map[letter] = k;
      });
      return { options, map };
    }
    function qiaoQuizTestQuestion(raw, index, number, seed) {
      const { options } = qiaoQuizTestView(raw, seed);
      return { qid: raw.id, type: raw.type, question: raw.question, options, index, number };
    }
    // 校验并判分：客户端提交的是打乱后的显示字母，先映射回题库原始选项键再由服务端对照标准答案
    function qiaoQuizTestFeedback(raw, seed, selected) {
      const { options, map } = qiaoQuizTestView(raw, seed);
      const s = String(selected || '').trim().toUpperCase();
      if (!/^[ABCD]{1,4}$/.test(s) || new Set(s).size !== s.length) return null;
      if (![...s].every((c) => options[c])) return null;
      if (raw.type === 'single' && s.length !== 1) return null;
      const picked = [...s].sort().join('');
      const original = [...picked].map((c) => map[c]).join('');
      const correct = qiaoQuizJudge(raw, original);
      const answerKeys = String(raw.answer || '').toUpperCase();
      const correctLetters = Object.keys(map).filter((c) => answerKeys.includes(map[c])).sort().join('');
      const correctText = [...correctLetters].map((c) => c + '. ' + options[c]).join(' / ');
      return { picked, correct, correct_answer: correctLetters, correct_text: correctText };
    }

    // 提交答案：后端判题，积分答对 +1 / 答错 -1；会员每天首次答对发放 10 虎粮（写进专属虎虎存档）；
    // 登录会员每个自然日仅可作答一次（无论对错），重复提交返回首次结果，不重新判题。
    // A distinct route keeps a new tab from writing to an older API after rollback.
    if (pathname === '/api/member/quiz-answer' && req.method === 'POST') {
      sendJson(res, 409, { error: '答题页面已更新，请刷新后再答' });
      return true;
    }
    if (pathname === '/api/member/quiz-question/answer' && req.method === 'POST') {
      res.setHeader('Cache-Control', 'private, no-store');
      if (!checkRateLimit(ip, 'qiao_quiz_submit', 90, 60000)) {
        sendJson(res, 429, { error: '提交过于频繁，请稍后再试' });
        return true;
      }
      const actor = await getQuizActor();
      if (!checkRateLimit(actor.actorKey, 'quiz_answer', 30, 60 * 1000)) {
        sendJson(res, 429, { error: '提交过于频繁，请稍后再试' }, actor.setCookie ? { 'Set-Cookie': actor.setCookie } : null);
        return true;
      }
      const body = await readJsonBody(req, 4 * 1024);
      const nowMs = Date.now();
      const dayKey = beijingDayStr(nowMs);
      const question = (await qiaoQuizDailyQuestion(dayKey))?.raw;
      if (!question) {
        sendJson(res, 503, { error: '题库暂不可用，请稍后再试' });
        return true;
      }
      if (body?.day_key !== dayKey || body.qid !== question.id) {
        sendJson(res, 409, { error: '今日题目已刷新，请刷新页面后再答', qid: question.id });
        return true;
      }
      const answer = typeof body.answer === 'string' ? body.answer.trim() : '';
      if (!answer || (question.options && ['single','multiple'].includes(question.type) &&
          ((question.type === 'single' && answer.length !== 1) || new Set(answer).size !== answer.length ||
           ![...answer].every(k => 'ABCD'.includes(k) && question.options[k])))) {
        sendJson(res, 400, { error: '请先作答' });
        return true;
      }
      const correct = qiaoQuizJudge(question, answer);
      const delta = correct ? 1 : -1;
      // 未登录游客：只能自测对错，不写数据库、不上积分榜、不发虎粮；响应不下发标准答案
      if (!actor.loggedIn) {
        sendJson(res, 200, {
          ok: true,
          correct,
          delta: 0,
          already: false,
          score: null,
          reward: 0,
          already_rewarded: false,
          food: null,
          logged_in: false,
        }, actor.setCookie ? { 'Set-Cookie': actor.setCookie } : null);
        return true;
      }
      const expired = new Error('quiz expired');
      const result = await db.withTx(async (tx) => {
        // 每位登录会员每个北京时间自然日仅可作答一次（无论对错）；已作答则直接返回已有作答结果，不重复记分、不发奖
        const existing = await tx.qGet(
          'SELECT correct, selected FROM member_daily_quiz_answers WHERE actor_key = ? AND day_key = ?',
          actor.actorKey, dayKey
        );
        if (existing) {
          const row = await tx.qGet('SELECT score FROM member_quiz_scores WHERE actor_key = ?', actor.actorKey);
          return {
            already: true,
            correct: Number(existing.correct) === 1,
            selected: String(existing.selected || ''),
            delta: 0,
            score: Number(row && row.score) || 0,
            reward: 0,
            alreadyRewarded: false,
            alreadyScored: true,
            food: null,
          };
        }
        // ON CONFLICT 防并发重复提交：仅首次插入成功才计分/发奖
        const recorded = await tx.qGet(
          `INSERT INTO member_daily_quiz_answers (actor_key, member_id, day_key, correct, selected, answered_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (actor_key, day_key) DO NOTHING
           RETURNING actor_key`,
          actor.actorKey, actor.memberId, dayKey, correct ? 1 : 0, answer.slice(0, 64), nowMs
        );
        if (!recorded) {
          // 并发提交时已有记录：以已存的结果为准，不采用本次提交的判题结果
          const ans = await tx.qGet(
            'SELECT correct, selected FROM member_daily_quiz_answers WHERE actor_key = ? AND day_key = ?',
            actor.actorKey, dayKey
          );
          const row = await tx.qGet('SELECT score FROM member_quiz_scores WHERE actor_key = ?', actor.actorKey);
          return {
            already: true,
            correct: Boolean(ans) && Number(ans.correct) === 1,
            selected: String((ans && ans.selected) || ''),
            delta: 0,
            score: Number(row && row.score) || 0,
            reward: 0,
            alreadyRewarded: false,
            alreadyScored: true,
            food: null,
          };
        }
        await tx.qRun(
          `INSERT INTO member_quiz_scores (actor_key, member_id, score, right_count, wrong_count, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (actor_key) DO UPDATE SET
             score = member_quiz_scores.score + EXCLUDED.score,
             right_count = member_quiz_scores.right_count + EXCLUDED.right_count,
             wrong_count = member_quiz_scores.wrong_count + EXCLUDED.wrong_count,
             member_id = COALESCE(EXCLUDED.member_id, member_quiz_scores.member_id),
             updated_at = EXCLUDED.updated_at`,
          actor.actorKey, actor.memberId, delta, correct ? 1 : 0, correct ? 0 : 1, nowMs
        );
        const row = await tx.qGet('SELECT score FROM member_quiz_scores WHERE actor_key = ?', actor.actorKey);
        let reward = 0, alreadyRewarded = false, food = null;
        if (correct && actor.memberId) {
          const grant = await grantDailyQuizReward(tx, actor.memberId);
          reward = grant.granted;
          alreadyRewarded = grant.already;
          food = grant.food;
        }
        // Waiting for the member/pet lock can span midnight. Roll back both writes.
        if (beijingDayStr() !== dayKey) throw expired;
        return {
          already: false,
          correct,
          selected: answer.slice(0, 64),
          delta,
          score: Number(row && row.score) || 0,
          reward,
          alreadyRewarded,
          alreadyScored: false,
          food,
        };
      }).catch(err => {
        if (err !== expired) throw err;
        return null;
      });
      if (!result) {
        sendJson(res, 409, { error: '今日题目已刷新，请刷新页面后再答' });
        return true;
      }
      if (!result.alreadyScored) {
        globalThis.__nnQuizScoreLbCache?.clear();
        globalThis.__nnQuizScoreLbEpoch = (globalThis.__nnQuizScoreLbEpoch || 0) + 1;
      }
      sendJson(res, 200, {
        ok: true,
        correct: result.correct,
        delta: result.delta,
        already: result.already,
        already_scored: result.alreadyScored,
        score: result.score,
        reward: result.reward,
        already_rewarded: result.alreadyRewarded,
        selected: result.selected,
        correct_answer: String(question.answer || question.answer_text || ''),
        correct_text: qiaoQuizCorrectText(question),
        food: result.food,
        logged_in: actor.loggedIn,
      }, actor.setCookie ? { 'Set-Cookie': actor.setCookie } : null);
      return true;
    }

    // 积分榜：按净积分降序，最多 20 人（10s 内存缓存；不对外暴露 actor_key，逐请求计算 is_me）
    if (pathname === '/api/member/quiz-leaderboard' && req.method === 'GET') {
      res.setHeader('Cache-Control', 'private, no-store');
      if (!checkRateLimit(ip, 'quiz_score_lb', 60, 60 * 1000)) {
        sendJson(res, 429, { error: '排行榜请求过于频繁，请稍后再试' }); return true;
      }
      const limit = Math.max(5, Math.min(20, Number.parseInt(url.searchParams.get('limit') || '20', 10) || 20));
      const actor = await getQuizActor();
      const nowMs = Date.now();
      const cache = globalThis.__nnQuizScoreLbCache || (globalThis.__nnQuizScoreLbCache = new Map());
      let items = cache.get(limit);
      if (!items || !items.exp || items.exp <= nowMs) {
        const scoreLbEpoch = globalThis.__nnQuizScoreLbEpoch || 0;
        const rows = await db.qAll(`
          SELECT s.actor_key, s.score, u.username, u.display_name, u.leaderboard_visibility
          FROM member_quiz_scores s
          JOIN member_users u ON u.id = s.member_id
          WHERE u.disabled = 0
            AND (u.huya_uid IS NULL OR NOT EXISTS (SELECT 1 FROM hidden_uids h WHERE h.uid = u.huya_uid))
          ORDER BY s.score DESC, s.updated_at ASC
          LIMIT ?
        `, limit);
        items = {
          exp: nowMs + 10 * 1000,
          list: rows.map((r, i) => {
            const vis = r.leaderboard_visibility || 'anonymous';
            const label = String(r.display_name || r.username || '居民');
            const name = vis === 'public'
              ? label
              : vis === 'masked'
                ? (Array.from(label).slice(0, 1).join('') + '***')
                : '匿名水友';
            return {
              rank: i + 1,
              _actorKey: r.actor_key,
              name,
              score: Number(r.score) || 0,
              visibility: vis,
            };
          }),
        };
        if ((globalThis.__nnQuizScoreLbEpoch || 0) === scoreLbEpoch) {
          cache.set(limit, items);
        }
      }
      const payload = {
        items: items.list.map(({ _actorKey, ...pub }) => ({
          ...pub,
          is_me: Boolean(actor.loggedIn && _actorKey === actor.actorKey),
        })),
        logged_in: actor.loggedIn,
      };
      sendJson(res, 200, payload, actor.setCookie ? { 'Set-Cookie': actor.setCookie } : null);
      return true;
    }

    // ===== ihu考试：服务端私有题库出题（题目顺序与选项打乱）、逐题判题、服务端计时 =====
    // 仅登录会员可参加；答完全部题目（status=completed）的轮次进入排行榜，提前结束、重开、过期均不上榜。
    if (pathname === '/api/member/quiz-test/start' && req.method === 'POST') {
      res.setHeader('Cache-Control', 'private, no-store');
      if (!checkRateLimit(ip, 'qiao_quiz_test_start', 60, 60000)) {
        sendJson(res, 429, { error: '操作过于频繁，请稍后再试' });
        return true;
      }
      const actor = await getQuizActor();
      if (qiaoQuizTestLoginRequired(actor, res)) return true;
      const headers = actor.setCookie ? { 'Set-Cookie': actor.setCookie } : null;
      if (!checkRateLimit(actor.actorKey, 'quiz_test_start', 20, 60000)) {
        sendJson(res, 429, { error: '操作过于频繁，请稍后再试' }, headers);
        return true;
      }
      const nowMs = Date.now();
      const bank = await qiaoQuizTestExamBank(beijingDayStr(nowMs));
      if (!bank) {
        sendJson(res, 503, { error: '题库暂不可用，请稍后再试' }, headers);
        return true;
      }
      const created = await db.withTx(async (tx) => {
        // 同一答题者只保留一轮进行中的考试；重开或过期旧轮次不再接受提交
        await tx.qRun(
          `UPDATE member_quiz_test_rounds SET status = 'abandoned', finished_at = ?
           WHERE actor_key = ? AND status = 'active'`,
          nowMs, actor.actorKey
        );
        // 全局限批清理：超过 24 小时的未完成轮次（含已注销会员的轮次）每次最多清 500 行，SKIP LOCKED 避免并发阻塞
        await tx.qRun(
          `DELETE FROM member_quiz_test_rounds
           WHERE id IN (
             SELECT id FROM member_quiz_test_rounds
             WHERE (status <> 'completed' OR member_id IS NULL) AND created_at < ?
             ORDER BY created_at ASC
             LIMIT 500
             FOR UPDATE SKIP LOCKED
           )`,
          nowMs - 24 * 60 * 60 * 1000
        );
        const prev = await tx.qGet(
          'SELECT order_sig FROM member_quiz_test_rounds WHERE actor_key = ? ORDER BY id DESC LIMIT 1',
          actor.actorKey
        );
        const naturalSig = Array.from({ length: bank.length }, (_, i) => i).join(',');
        let seed = qiaoQuizTestSeed();
        let order = qiaoQuizTestOrder(bank.length, seed);
        let sig = order.join(',');
        // 避开题库原顺序与上一轮顺序；重洗仍撞上（几乎不可能）时沿用最后一次结果
        for (let tries = 0; tries < 8 && bank.length > 1 && (sig === naturalSig || sig === prev?.order_sig); tries++) {
          seed = qiaoQuizTestSeed();
          order = qiaoQuizTestOrder(bank.length, seed);
          sig = order.join(',');
        }
        const roundKey = crypto.randomBytes(18).toString('hex');
        await tx.qRun(
          `INSERT INTO member_quiz_test_rounds
             (round_key, actor_key, member_id, seed, question_count, order_sig, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`,
          roundKey, actor.actorKey, actor.memberId, seed, bank.length, sig, nowMs
        );
        return { roundKey, first: qiaoQuizTestQuestion(bank[order[0]], 0, 1, seed) };
      });
      sendJson(res, 200, {
        ok: true,
        round_id: created.roundKey,
        total: bank.length,
        logged_in: actor.loggedIn,
        question: created.first,
      }, headers);
      return true;
    }

    if (pathname === '/api/member/quiz-test/answer' && req.method === 'POST') {
      res.setHeader('Cache-Control', 'private, no-store');
      if (!checkRateLimit(ip, 'qiao_quiz_test_answer', 240, 60000)) {
        sendJson(res, 429, { error: '提交过于频繁，请稍后再试' });
        return true;
      }
      const actor = await getQuizActor();
      if (qiaoQuizTestLoginRequired(actor, res)) return true;
      const headers = actor.setCookie ? { 'Set-Cookie': actor.setCookie } : null;
      if (!checkRateLimit(actor.actorKey, 'quiz_test_answer', 120, 60000)) {
        sendJson(res, 429, { error: '提交过于频繁，请稍后再试' }, headers);
        return true;
      }
      const body = await readJsonBody(req, 4 * 1024);
      const roundKey = typeof body?.round_id === 'string' ? body.round_id.trim() : '';
      const qid = typeof body?.qid === 'string' ? body.qid.trim() : '';
      const selected = typeof body?.selected === 'string' ? body.selected : '';
      if (!/^[0-9a-f]{16,64}$/i.test(roundKey) || !qid || !selected) {
        sendJson(res, 400, { error: '参数不完整，请重新开始本轮' }, headers);
        return true;
      }
      const nowMs = Date.now();
      // 回合最多 6 小时：仅跨日窗口（00:00–06:00）才可能存在昨日创建的有效回合
      const dayNow = beijingDayStr(nowMs);
      const bankNow = await qiaoQuizTestExamBank(dayNow);
      if (!bankNow) {
        sendJson(res, 503, { error: '题库暂不可用，请稍后再试' }, headers);
        return true;
      }
      const dayPrev = beijingDayStr(nowMs - QUIZ_TEST_ROUND_TTL_MS);
      const bankPrev = dayPrev === dayNow ? bankNow : await qiaoQuizTestExamBank(dayPrev);
      const outcome = await db.withTx(async (tx) => {
        const round = await tx.qGet('SELECT * FROM member_quiz_test_rounds WHERE round_key = ? FOR UPDATE', roundKey);
        if (!round || round.actor_key !== actor.actorKey) {
          return { status: 404, payload: { error: '本轮已失效，请重新开始' } };
        }
        if (round.status !== 'active') {
          return { status: 409, payload: { error: '本轮已结束，请重新开始', finished: round.status === 'completed', status: round.status } };
        }
        if (nowMs - Number(round.created_at) > QUIZ_TEST_ROUND_TTL_MS) {
          await tx.qRun("UPDATE member_quiz_test_rounds SET status = 'abandoned', finished_at = ? WHERE id = ?", nowMs, round.id);
          return { status: 409, payload: { error: '本轮已过期，请重新开始', status: 'abandoned' } };
        }
        const bank = beijingDayStr(Number(round.created_at)) !== dayNow ? (bankPrev || bankNow) : bankNow;
        if (bank.length !== Number(round.question_count)) {
          await tx.qRun("UPDATE member_quiz_test_rounds SET status = 'abandoned', finished_at = ? WHERE id = ?", nowMs, round.id);
          return { status: 409, payload: { error: '题库已更新，请重新开始', status: 'abandoned' } };
        }
        const seed = Number(round.seed);
        const order = qiaoQuizTestOrder(bank.length, seed);
        const idx = Number(round.answered_count) || 0;
        const raw = bank[order[idx]];
        // 每题只能提交一次：重复/并发提交会因题号错位被拒绝，不会重复计分或改变已判结果
        if (!raw || raw.id !== qid) {
          return { status: 409, payload: { error: '题目已变化，请重新开始', status: 'mismatch' } };
        }
        const fb = qiaoQuizTestFeedback(raw, seed, selected);
        if (!fb) return { status: 400, payload: { error: '请选择有效选项' } };
        const right = (Number(round.right_count) || 0) + (fb.correct ? 1 : 0);
        const wrong = (Number(round.wrong_count) || 0) + (fb.correct ? 0 : 1);
        const answered = idx + 1;
        // 计时从第 1 题判完开始，到最后一题判完结束；提前结束由 /end 停表
        const firstAt = Number(round.first_answered_at) || nowMs;
        const finished = answered >= bank.length;
        const duration = finished ? Math.max(0, nowMs - firstAt) : 0;
        await tx.qRun(
          `UPDATE member_quiz_test_rounds
           SET answered_count = ?, right_count = ?, wrong_count = ?, first_answered_at = ?,
               duration_ms = ?, status = ?, finished_at = ?
           WHERE id = ?`,
          answered, right, wrong, firstAt, duration,
          finished ? 'completed' : 'active', finished ? nowMs : 0, round.id
        );
        const next = finished ? null : qiaoQuizTestQuestion(bank[order[answered]], answered, answered + 1, seed);
        return {
          status: 200,
          payload: {
            ok: true,
            correct: fb.correct,
            correct_answer: fb.correct_answer,
            correct_text: fb.correct_text,
            right,
            wrong,
            answered,
            total: bank.length,
            finished,
            duration_ms: duration,
            logged_in: actor.loggedIn,
            next,
          },
        };
      });
      if (outcome.status === 200 && outcome.payload.finished && actor.loggedIn) {
        globalThis.__nnQuizTestLbCache?.clear();
        globalThis.__nnQuizTestLbEpoch = (globalThis.__nnQuizTestLbEpoch || 0) + 1;
        globalThis.__nnQuizTestLbFlight = null;
      }
      sendJson(res, outcome.status, outcome.payload, headers);
      return true;
    }

    if (pathname === '/api/member/quiz-test/end' && req.method === 'POST') {
      res.setHeader('Cache-Control', 'private, no-store');
      if (!checkRateLimit(ip, 'qiao_quiz_test_end', 60, 60000)) {
        sendJson(res, 429, { error: '操作过于频繁，请稍后再试' });
        return true;
      }
      const actor = await getQuizActor();
      if (qiaoQuizTestLoginRequired(actor, res)) return true;
      const headers = actor.setCookie ? { 'Set-Cookie': actor.setCookie } : null;
      if (!checkRateLimit(actor.actorKey, 'quiz_test_end', 20, 60000)) {
        sendJson(res, 429, { error: '操作过于频繁，请稍后再试' }, headers);
        return true;
      }
      const body = await readJsonBody(req, 1024);
      const roundKey = typeof body?.round_id === 'string' ? body.round_id.trim() : '';
      if (!/^[0-9a-f]{16,64}$/i.test(roundKey)) {
        sendJson(res, 400, { error: '参数不完整，请重新开始本轮' }, headers);
        return true;
      }
      const nowMs = Date.now();
      const outcome = await db.withTx(async (tx) => {
        const round = await tx.qGet('SELECT * FROM member_quiz_test_rounds WHERE round_key = ? FOR UPDATE', roundKey);
        if (!round || round.actor_key !== actor.actorKey) {
          return { status: 404, payload: { error: '本轮已失效，请重新开始' } };
        }
        const answered = Number(round.answered_count) || 0;
        const right = Number(round.right_count) || 0;
        const wrong = Number(round.wrong_count) || 0;
        const total = Number(round.question_count) || 0;
        if (round.status === 'active') {
          const firstAt = Number(round.first_answered_at) || 0;
          // 与 answer 相同的 6 小时 TTL：过期回合置为 abandoned，时长钳制在 TTL 内，避免超长空闲写入异常值或 INTEGER 溢出
          const expired = nowMs - Number(round.created_at) > QUIZ_TEST_ROUND_TTL_MS;
          const elapsed = firstAt ? Math.min(Math.max(0, nowMs - firstAt), QUIZ_TEST_ROUND_TTL_MS) : 0;
          await tx.qRun(
            'UPDATE member_quiz_test_rounds SET status = ?, duration_ms = ?, finished_at = ? WHERE id = ?',
            expired ? 'abandoned' : 'ended', elapsed, nowMs, round.id
          );
          return {
            status: 200,
            payload: {
              ok: true,
              ended: !expired,
              finished: false,
              expired,
              status: expired ? 'abandoned' : 'ended',
              answered, right, wrong, total,
              elapsed_ms: elapsed,
            },
          };
        }
        return {
          status: 200,
          payload: {
            ok: true,
            ended: round.status === 'ended',
            finished: round.status === 'completed',
            answered, right, wrong, total,
            elapsed_ms: Number(round.duration_ms) || 0,
          },
        };
      });
      sendJson(res, outcome.status, outcome.payload, headers);
      return true;
    }

    if (pathname === '/api/member/quiz-test/leaderboard' && req.method === 'GET') {
      res.setHeader('Cache-Control', 'private, no-store');
      if (!checkRateLimit(ip, 'qiao_quiz_test_lb', 60, 60000)) {
        sendJson(res, 429, { error: '排行榜请求过于频繁，请稍后再试' });
        return true;
      }
      const actor = await getQuizActor();
      const headers = actor.setCookie ? { 'Set-Cookie': actor.setCookie } : null;
      const limit = Math.max(5, Math.min(20, Number.parseInt(url.searchParams.get('limit') || '20', 10) || 20));
      const nowMs = Date.now();
      // 10s 进程内缓存（与积分榜同模式）：仅缓存公开榜单前 20 名快照；is_me / me 逐请求按当前身份计算
      const cache = globalThis.__nnQuizTestLbCache || (globalThis.__nnQuizTestLbCache = new Map());
      let board = cache.get('top');
      if (!board || board.exp <= nowMs) {
        const currentEpoch = globalThis.__nnQuizTestLbEpoch || 0;
        // single-flight：仅复用同一 epoch 的在途查询，避免隐私状态变化后将旧结果回填缓存
        let flight = globalThis.__nnQuizTestLbFlight;
        if (!flight || flight.epoch !== currentEpoch) {
          const newFlight = { epoch: currentEpoch, promise: null };
          newFlight.promise = (async () => {
            const rows = await db.qAll(`
              SELECT t.member_id, t.right_count, t.question_count, t.duration_ms, t.finished_at,
                     t.username, t.display_name, t.leaderboard_visibility
              FROM (
                SELECT DISTINCT ON (r.member_id)
                       r.member_id, r.right_count, r.question_count, r.duration_ms, r.finished_at, r.id,
                       u.username, u.display_name, u.leaderboard_visibility
                FROM member_quiz_test_rounds r
                JOIN member_users u ON u.id = r.member_id
                WHERE r.status = 'completed' AND r.member_id IS NOT NULL
                  AND u.disabled = 0
                  AND (u.huya_uid IS NULL OR NOT EXISTS (SELECT 1 FROM hidden_uids h WHERE h.uid = u.huya_uid))
                ORDER BY r.member_id, r.right_count DESC, r.duration_ms ASC, r.finished_at ASC, r.id ASC
              ) t
              ORDER BY t.right_count DESC, t.duration_ms ASC, t.finished_at ASC, t.member_id ASC
              LIMIT 20
            `);
            return {
              exp: Date.now() + QUIZ_TEST_LB_TTL_MS,
              list: rows.slice(0, QUIZ_TEST_LB_LIMIT).map((r) => {
                const pub = qiaoQuizTestPublicName(r);
                return {
                  member_id: Number(r.member_id) || 0,
                  name: pub.name,
                  visibility: pub.visibility,
                  correct: Number(r.right_count) || 0,
                  total: Number(r.question_count) || 0,
                  duration_ms: Number(r.duration_ms) || 0,
                };
              }),
            };
          })().finally(() => {
            if (globalThis.__nnQuizTestLbFlight === newFlight) globalThis.__nnQuizTestLbFlight = null;
          });
          globalThis.__nnQuizTestLbFlight = newFlight;
          flight = newFlight;
        }
        const fresh = await flight.promise;
        // 仅当 epoch 与该次 flight 启动时一致才写入缓存，防止旧隐私快照回填
        if ((globalThis.__nnQuizTestLbEpoch || 0) === flight.epoch) {
          cache.set('top', fresh);
          board = fresh;
        } else {
          board = cache.get('top') || fresh;
        }
      }
      const memberId = actor.loggedIn ? Number(actor.memberId) || 0 : 0;
      const items = board.list.slice(0, limit).map((it, i) => ({
        rank: i + 1,
        name: it.name,
        correct: it.correct,
        total: it.total,
        duration_ms: it.duration_ms,
        visibility: it.visibility,
        is_me: Boolean(memberId && it.member_id === memberId),
      }));
      let me = null;
      if (memberId) {
        const idx = board.list.findIndex((it) => it.member_id === memberId);
        if (idx >= 0) {
          const it = board.list[idx];
          me = { rank: idx + 1, name: it.name, correct: it.correct, total: it.total, duration_ms: it.duration_ms };
        } else {
          // 先走 idx_quiz_test_rounds_best 单行索引查询当前会员个人最佳；从未完成过的用户 O(log N) 直接返回 null，避免全榜扫描
          const mine = await db.qGet(`
            SELECT r.right_count, r.question_count, r.duration_ms, r.finished_at,
                   u.username, u.display_name, u.leaderboard_visibility
            FROM member_quiz_test_rounds r
            JOIN member_users u ON u.id = r.member_id
            WHERE r.member_id = ? AND r.status = 'completed'
              AND u.disabled = 0
              AND (u.huya_uid IS NULL OR NOT EXISTS (SELECT 1 FROM hidden_uids h WHERE h.uid = u.huya_uid))
            ORDER BY r.right_count DESC, r.duration_ms ASC, r.finished_at ASC, r.id ASC
            LIMIT 1
          `, memberId);
          if (mine) {
            const better = await db.qGet(`
              SELECT COUNT(*)::int AS c
              FROM (
                SELECT DISTINCT ON (r.member_id)
                       r.member_id, r.right_count, r.duration_ms, r.finished_at
                FROM member_quiz_test_rounds r
                JOIN member_users u ON u.id = r.member_id
                WHERE r.status = 'completed' AND r.member_id IS NOT NULL
                  AND u.disabled = 0
                  AND (u.huya_uid IS NULL OR NOT EXISTS (SELECT 1 FROM hidden_uids h WHERE h.uid = u.huya_uid))
                ORDER BY r.member_id, r.right_count DESC, r.duration_ms ASC, r.finished_at ASC, r.id ASC
              ) b
              WHERE (b.right_count > ?)
                 OR (b.right_count = ? AND b.duration_ms < ?)
                 OR (b.right_count = ? AND b.duration_ms = ? AND b.finished_at < ?)
                 OR (b.right_count = ? AND b.duration_ms = ? AND b.finished_at = ? AND b.member_id < ?)
            `,
              mine.right_count,
              mine.right_count, mine.duration_ms,
              mine.right_count, mine.duration_ms, mine.finished_at,
              mine.right_count, mine.duration_ms, mine.finished_at, memberId
            );
            const pub = qiaoQuizTestPublicName(mine);
            me = {
              rank: (Number(better?.c) || 0) + 1,
              name: pub.name,
              correct: Number(mine.right_count) || 0,
              total: Number(mine.question_count) || 0,
              duration_ms: Number(mine.duration_ms) || 0,
            };
          }
        }
      }
      sendJson(res, 200, { items, me, logged_in: actor.loggedIn }, headers);
      return true;
    }

    // ===== 牛币排行榜：只展示主动选择公开/匿名展示的会员（30s 内存缓存） =====
    const coinLbCache = globalThis.__nnCoinLbCache || (globalThis.__nnCoinLbCache = new Map());
    if (pathname === '/api/member/coin-leaderboard' && req.method === 'GET') {
      if (!checkRateLimit(ip, 'coin_leaderboard', 60, 60 * 1000)) {
        sendJson(res, 429, { error: '排行榜请求过于频繁，请稍后再试' }); return true;
      }
      const limit = Math.max(5, Math.min(50, Number.parseInt(url.searchParams.get('limit') || '20', 10) || 20));
      const nowMs = Date.now();
      const cached = coinLbCache.get(limit);
      if (cached && cached.exp > nowMs) {
        sendJson(res, 200, cached.payload);
        return true;
      }
      const rows = await db.qAll(`
        SELECT w.balance, w.total_earned, u.username, u.display_name, u.leaderboard_visibility,
          CASE WHEN u.huya_uid IS NOT NULL AND u.huya_uid <> '' AND u.profile_public=1 AND u.leaderboard_visibility='public' THEN
            COALESCE((SELECT json_agg(json_build_object('item_id',c.item_id,'category',c.category)) FROM member_cosmetics c WHERE c.member_id=u.id AND c.equipped=1), '[]'::json) ELSE '[]'::json END AS cosmetics
        FROM member_wallets w
        JOIN member_users u ON u.id = w.member_id
        WHERE u.disabled = 0 AND u.leaderboard_visibility IN ('public', 'masked')
          AND (u.huya_uid IS NULL OR NOT EXISTS (SELECT 1 FROM hidden_uids h WHERE h.uid = u.huya_uid))
        ORDER BY w.balance DESC, w.total_earned DESC, w.updated_at ASC
        LIMIT ?
      `, limit);
      const payload = { items: rows.map((r, i) => {
        const label = String(r.display_name || r.username || '居民');
        return {
          rank: i + 1,
          name: r.leaderboard_visibility === 'public'
            ? label
            : (Array.from(label).slice(0, 1).join('') + '***'),
          balance: Number(r.balance) || 0,
          total_earned: Number(r.total_earned) || 0,
          visibility: r.leaderboard_visibility,
          cosmetics: r.leaderboard_visibility === 'public' && Array.isArray(r.cosmetics) ? r.cosmetics : [],
        };
      }) };
      coinLbCache.set(limit, { exp: nowMs + 30 * 1000, payload });
      sendJson(res, 200, payload);
      return true;
    }

    // ===== 牛币钱包：余额、收支流水与每日签到 =====
    if (pathname === '/api/member/wallet' && req.method === 'GET') {
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      await db.qRun(
        'INSERT INTO member_wallets (member_id, balance, total_earned, total_spent, updated_at) VALUES (?, 0, 0, 0, ?) ON CONFLICT (member_id) DO NOTHING',
        member.id, Date.now()
      );
      const todayKey = beijingDayStr();
      const [wallet, transactions, claimToday] = await Promise.all([
        db.qGet('SELECT balance, total_earned, total_spent, updated_at FROM member_wallets WHERE member_id = ?', member.id),
        db.qAll('SELECT id, delta, balance_after, kind, title, created_at FROM member_wallet_transactions WHERE member_id = ? ORDER BY id DESC LIMIT 50', member.id),
        db.qGet('SELECT id FROM member_wallet_transactions WHERE member_id = ? AND reference_key = ?',member.id,'daily-checkin:'+todayKey),
      ]);
      sendJson(res, 200, {
        wallet: {
          balance: Number(wallet && wallet.balance) || 0,
          total_earned: Number(wallet && wallet.total_earned) || 0,
          total_spent: Number(wallet && wallet.total_spent) || 0,
          updated_at: Number(wallet && wallet.updated_at) || 0,
        },
        transactions,
        daily_checkin_reward: 5,
        checked_in_today: Boolean(claimToday),
      });
      return true;
    }

    if (pathname === '/api/member/wallet/checkin' && req.method === 'POST') {
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      if (!checkRateLimit(`m:${member.id}`, 'wallet_checkin', 5, 60 * 1000)) {
        sendJson(res, 429, { error: '操作过于频繁，请稍后再试' });
        return true;
      }
      const dayKey = beijingDayStr();
      const referenceKey = 'daily-checkin:' + dayKey;
      const nowMs = Date.now();
      const result = await db.withTx(async (tx) => {
        await tx.qRun(
          'INSERT INTO member_wallets (member_id, balance, total_earned, total_spent, updated_at) VALUES (?, 0, 0, 0, ?) ON CONFLICT (member_id) DO NOTHING',
          member.id, nowMs
        );
        const wallet = await tx.qGet('SELECT balance FROM member_wallets WHERE member_id = ? FOR UPDATE', member.id);
        const prior = await tx.qGet(
          'SELECT id FROM member_wallet_transactions WHERE member_id = ? AND reference_key = ?',
          member.id, referenceKey
        );
        if (prior) return { claimed: false, balance: Number(wallet.balance) || 0 };
        const reward = 5;
        const balance = (Number(wallet.balance) || 0) + reward;
        await tx.qRun(
          'UPDATE member_wallets SET balance = ?, total_earned = total_earned + ?, updated_at = ? WHERE member_id = ?',
          balance, reward, nowMs, member.id
        );
        await tx.qRun(
          'INSERT INTO member_wallet_transactions (member_id, delta, balance_after, kind, title, reference_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          member.id, reward, balance, 'checkin', '每日签到奖励', referenceKey, nowMs
        );
        return { claimed: true, reward, balance };
      });
      coinLbCache.clear();
      sendJson(res, 200, result.claimed
        ? { ok: true, ...result, message: '签到成功，获得 5 牛币' }
        : { ok: true, ...result, message: '今天已经签到过啦，明天再来' });
      return true;
    }

    // ===== 牛币商城：服务端扣款、库存与装扮管理 =====
    if (pathname === '/api/member/shop' && req.method === 'GET') {
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      try { await syncPassedExamBadges(db, member.id); } catch {}
      const owned = await db.qAll('SELECT item_id, category, equipped, created_at FROM member_cosmetics WHERE member_id = ? ORDER BY created_at DESC', member.id);
      const wallet = await db.qGet('SELECT balance FROM member_wallets WHERE member_id = ?', member.id);
      const ownedMap = new Map(owned.map((x) => [x.item_id, x]));
      sendJson(res, 200, {
        balance: Number(wallet && wallet.balance) || 0,
        catalog: COSMETIC_CATALOG
          .filter((item) => item.obtain_type === 'shop')
          .map((item) => ({ ...item, owned: ownedMap.has(item.id), equipped: Boolean(ownedMap.get(item.id) && ownedMap.get(item.id).equipped) })),
        exam_badges: COSMETIC_CATALOG
          .filter((item) => item.obtain_type === 'exam')
          .map((item) => ({ ...item, owned: ownedMap.has(item.id), equipped: Boolean(ownedMap.get(item.id) && ownedMap.get(item.id).equipped) })),
        inventory: owned.map((x) => ({ ...x, item: COSMETIC_BY_ID.get(x.item_id) || null })),
      });
      return true;
    }

    if (pathname === '/api/member/shop/redeem' && req.method === 'POST') {
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      if (!checkRateLimit(`m:${member.id}`, 'shop_redeem', 12, 60 * 60 * 1000)) { sendJson(res, 429, { error: '兑换太频繁，请稍后再试' }); return true; }
      const body = await readJsonBody(req);
      const item = COSMETIC_BY_ID.get(String(body.item_id || ''));
      if (!item) { sendJson(res, 400, { error: '奖励不存在或已下架' }); return true; }
      if (item.obtain_type !== 'shop') {
        sendJson(res, 400, { error: '该纪念勋章仅可通过居民认证考试解锁，不可用牛币兑换' });
        return true;
      }
      const nowMs = Date.now();
      const result = await db.withTx(async (tx) => {
        await tx.qRun('INSERT INTO member_wallets (member_id, balance, total_earned, total_spent, updated_at) VALUES (?, 0, 0, 0, ?) ON CONFLICT (member_id) DO NOTHING', member.id, nowMs);
        const wallet = await tx.qGet('SELECT balance FROM member_wallets WHERE member_id = ? FOR UPDATE', member.id);
        const prior = await tx.qGet('SELECT item_id FROM member_cosmetics WHERE member_id = ? AND item_id = ?', member.id, item.id);
        if (prior) return { error: '你已经拥有这件奖励了', status: 409 };
        const balanceNow = Number(wallet && wallet.balance) || 0;
        if (balanceNow < item.price) return { error: '牛币余额不足', status: 400, balance: balanceNow };
        const balance = balanceNow - item.price;
        await tx.qRun('UPDATE member_wallets SET balance = ?, total_spent = total_spent + ?, updated_at = ? WHERE member_id = ?', balance, item.price, nowMs, member.id);
        await tx.qRun('INSERT INTO member_wallet_transactions (member_id, delta, balance_after, kind, title, reference_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', member.id, -item.price, balance, 'shop', '兑换：' + item.name, 'shop:' + item.id, nowMs);
        await tx.qRun('INSERT INTO member_cosmetics (member_id, item_id, category, equipped, created_at) VALUES (?, ?, ?, 0, ?)', member.id, item.id, item.category, nowMs);
        return { ok: true, item, balance };
      });
      if (result.error) { sendJson(res, result.status || 400, result); return true; }
      coinLbCache.clear();
      sendJson(res, 200, result);
      return true;
    }

    if (pathname === '/api/member/shop/equip' && req.method === 'POST') {
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      if (!checkRateLimit('member:' + member.id, 'shop_equip', 20, 60 * 1000) || !checkRateLimit(ip, 'shop_equip_ip', 60, 60 * 1000)) {
        sendJson(res, 429, { error: '切换装扮太频繁，请稍后再试' });
        return true;
      }
      const body = await readJsonBody(req);
      const item = COSMETIC_BY_ID.get(String(body.item_id || ''));
      if (!item) { sendJson(res, 400, { error: '装扮不存在' }); return true; }
      const result = await db.withTx(async (tx) => {
        await tx.qGet('SELECT id FROM member_users WHERE id = ? FOR UPDATE', member.id);
        const owned = await tx.qGet('SELECT item_id, equipped FROM member_cosmetics WHERE member_id = ? AND item_id = ? FOR UPDATE', member.id, item.id);
        if (!owned) return { error: item.obtain_type === 'exam' ? '请先通过对应居民认证考试解锁这枚勋章' : '请先兑换这件奖励', status: 404 };
        if (body.equipped === false) {
          await tx.qRun('UPDATE member_cosmetics SET equipped = 0 WHERE member_id = ? AND item_id = ?', member.id, item.id);
        } else {
          await tx.qRun('UPDATE member_cosmetics SET equipped = 0 WHERE member_id = ? AND category = ?', member.id, item.category);
          await tx.qRun('UPDATE member_cosmetics SET equipped = 1 WHERE member_id = ? AND item_id = ?', member.id, item.id);
        }
        return { ok: true, item_id: item.id, category: item.category };
      });
      if (result.error) { sendJson(res, result.status, result); return true; }
      invalidatePrivacyState({ cosmeticsOnly: true, clearHome: true });
      sendJson(res, 200, result);
      return true;
    }

    // ===== 牛牛宇宙居民认证考试：服务端抽题、判分与牛币奖励 =====
    if (pathname === '/api/member/exam/current' && req.method === 'GET') {
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      const row = await db.qGet(
        "SELECT id, level, started_at, expires_at FROM member_exam_attempts WHERE member_id = ? AND status = 'pending' AND expires_at > ? AND questions_json LIKE '%\"id\":\"v4-%' ORDER BY started_at DESC LIMIT 1",
        member.id, Date.now()
      );
      const residentBeta = levelRequiresPassword('calf');
      sendJson(res, 200, { attempt: pendingMetadata(row), beta: residentBeta, resident_password_required: residentBeta, graduate_password_required: true });
      return true;
    }

    if (pathname === '/api/member/exam/history' && req.method === 'GET') {
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      const rows = await db.qAll(
        "SELECT id, level, score, correct_count, total_count, reward, result_json, started_at, completed_at FROM member_exam_attempts WHERE member_id = ? AND status = 'completed' ORDER BY completed_at DESC LIMIT 20",
        member.id
      );
      const passedRows = await db.qAll("SELECT DISTINCT level FROM member_exam_attempts WHERE member_id = ? AND status = 'completed' AND score >= 80", member.id);
      let graduateAvailable=false;
      if (levelPasswordStatus('graduate', undefined) !== 503) {
        try { loadPrivateExamPool(process.env.NNCM_GRAD_EXAM_BANK_PATH||'',__cosmosDir,[uploadsDir],'graduate'); graduateAvailable=true; } catch {}
      }
      sendJson(res, 200, { graduate_available: graduateAvailable, resident_password_required: levelRequiresPassword('calf'), graduate_password_required: true, passed_levels: passedRows.map(r=>r.level), history: rows.map((r) => ({
        id: r.id, level: r.level, score: Number(r.score), correct_count: Number(r.correct_count),
        total_count: Number(r.total_count), reward: Number(r.reward), started_at: Number(r.started_at),
        completed_at: Number(r.completed_at), result: publicHistoryResult(safeJsonParse(r.result_json, {}))
      })) });
      return true;
    }

    function betaPasswordError(member, body, level) {
      if (!levelRequiresPassword(level)) return null;
      const status = levelPasswordStatus(level,body?.password);
      if(status===503)return {status:503,error:'牛牛考试内测尚未配置，请联系维护者'};
      // Enforce throttling before successful access too; never log submitted passwords.
      const memberOk=checkRateLimit(`m:${member.id}`,'exam_beta_verify',12,15*60*1000);
      const ipOk=checkRateLimit(ip,'exam_beta_verify_ip',40,15*60*1000);
      if(!memberOk||!ipOk)return {status:429,error:'验证过于频繁，请15分钟后重试'};
      if(status!==200){
        const m=checkRateLimit(`m:${member.id}`,'exam_beta_failed',5,15*60*1000);
        const i=checkRateLimit(ip,'exam_beta_failed_ip',20,15*60*1000);
        return {status:m&&i?403:429,error:m&&i?'内测密码不正确':'尝试次数过多，请15分钟后重试'};
      }
      return null;
    }
    function allowBetaPassword(member,body,level){
      const failure=betaPasswordError(member,body,level);
      if(failure){sendJson(res,failure.status,failure);return false;}
      return true;
    }
    if (pathname === '/api/member/exam/review' && req.method === 'POST') {
      const member=await getMemberFromReq(req);
      if(!member){sendJson(res,401,{error:'请先登录水友账号'});return true;}
      if (!checkRateLimit(`m:${member.id}`, 'exam_review', 20, 60*60*1000) || !checkRateLimit(ip, 'exam_review_ip', 60, 60*60*1000)) { sendJson(res,429,{error:'复盘请求过于频繁，请稍后再试'});return true; }
      const body=await readJsonBody(req,8*1024);
      const attemptId=String(body.attempt_id||'');
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(attemptId)) { sendJson(res,400,{error:'考试记录编号无效'});return true; }
      const row=await db.qGet("SELECT level, result_json FROM member_exam_attempts WHERE id = ? AND member_id = ? AND status = 'completed'",attemptId,member.id);
      if(!row){sendJson(res,404,{error:'考试记录不存在'});return true;}
      if(!allowBetaPassword(member,body,row.level))return true;
      sendJson(res,200,{result:safeJsonParse(row.result_json,{})});return true;
    }

    if (pathname === '/api/member/exam/start' && req.method === 'POST') {
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      const body = await readJsonBody(req, 8 * 1024);
      const key = String(body.level || '');
      const level = Object.hasOwn(LEVELS,key) ? LEVELS[key] : null;
      if (!level) { sendJson(res, 400, { error: '考试等级无效' }); return true; }
      if(!allowBetaPassword(member,body,key))return true;
      const passedRows = await db.qAll("SELECT DISTINCT level FROM member_exam_attempts WHERE member_id = ? AND status = 'completed' AND score >= 80", member.id);
      if (!prerequisites(key, passedRows.map(r=>r.level))) { sendJson(res,403,{error:'请先通过前一级认证'}); return true; }
      const current = await db.qGet(
        "SELECT id, level, questions_json, started_at, expires_at FROM member_exam_attempts WHERE member_id = ? AND status = 'pending' AND expires_at > ? AND questions_json LIKE '%\"id\":\"v4-%' ORDER BY started_at DESC LIMIT 1",
        member.id, Date.now()
      );
      if (current) {
        if(current.level!==key){sendJson(res,409,{error:levelRequiresPassword(current.level)?'请返回大厅，使用原考试级别密码续考':'你还有一场未完成的考试，请返回大厅继续原级别答题'});return true;}
        const stored = JSON.parse(current.questions_json || '[]');
        sendJson(res, 200, { attempt: {
          id: current.id, level: current.level, started_at: Number(current.started_at), expires_at: Number(current.expires_at),
          paper:stored[0]?.paper, questions: publicQuestions(stored)
        }, resumed: true });
        return true;
      }
      const graduatePaper=String(body.paper||'');
      if(key==='graduate'&&!['A','B','C'].includes(graduatePaper)){sendJson(res,400,{error:'请选择 A、B 或 C 卷'});return true;}
      if (!checkRateLimit(`m:${member.id}`, 'exam_start', 6, 60 * 60 * 1000) || !checkRateLimit(ip,'exam_start_ip',30,60*60*1000)) {
        sendJson(res, 429, { error: '新开考试过于频繁，请稍后再试' }); return true;
      }
      let pool;
      try { pool=key==='graduate'?loadPrivateExamPool(process.env.NNCM_GRAD_EXAM_BANK_PATH||'',__cosmosDir,[uploadsDir],'graduate'):loadPrivateExamPool(process.env.NNCM_EXAM_BANK_PATH,__cosmosDir,[uploadsDir]); }
      catch { sendJson(res,503,{error:key==='graduate'?'研究生准入考试题库尚未开放，请等待通知':'内测题库尚未配置或校验失败，请联系维护者'});return true; }
      const nowMs = Date.now();
      const attemptId = crypto.randomUUID();
      const expiresAt = nowMs + 4 * 60 * 60 * 1000;
      const started = await db.withTx(async tx=>{
        await tx.qGet('SELECT id FROM member_users WHERE id = ? FOR UPDATE', member.id);
        const pending = await tx.qGet("SELECT id, level, questions_json, started_at, expires_at FROM member_exam_attempts WHERE member_id = ? AND status = 'pending' AND expires_at > ? AND questions_json LIKE '%\"id\":\"v4-%' ORDER BY started_at DESC LIMIT 1",member.id,nowMs);
        if(pending&&pending.level!==key)return {error:levelRequiresPassword(pending.level)?'请返回大厅，使用原考试级别密码续考':'你还有一场未完成的考试，请返回大厅继续原级别答题',status:409};
        if(pending) return {attempt:{id:pending.id,level:pending.level,started_at:Number(pending.started_at),expires_at:Number(pending.expires_at),paper:JSON.parse(pending.questions_json)[0]?.paper,questions:publicQuestions(JSON.parse(pending.questions_json))},resumed:true};
        let chosen;
        try {
          if(key==='graduate')chosen=drawGraduate(pool,graduatePaper);
          else {
            const rows=await tx.qAll("SELECT DISTINCT ON (level) level, questions_json FROM member_exam_attempts WHERE member_id = ? AND level IN ('calf','satellite','planet','star') AND questions_json LIKE '%\"id\":\"v4-%' ORDER BY level, started_at, id", member.id);
            chosen=drawResident(pool,key,rows.map(r=>({level:r.level,questions:JSON.parse(r.questions_json||'[]')})));
          }
        } catch { return {error:'有效未重复题目数量不足，请联系维护者',status:503}; }
        await tx.qRun("INSERT INTO member_exam_attempts (id, member_id, level, questions_json, status, total_count, started_at, expires_at) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?)",attemptId,member.id,key,JSON.stringify(chosen),level.count,nowMs,expiresAt);
        return {attempt:{id:attemptId,level:key,started_at:nowMs,expires_at:expiresAt,paper:chosen[0]?.paper,questions:publicQuestions(chosen)},resumed:false};
      });
      sendJson(res,started.status||200,started);
      return true;
    }

    if (pathname === '/api/member/exam/submit' && req.method === 'POST') {
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      if (!checkRateLimit(`m:${member.id}`, 'exam_submit', 20, 60 * 60 * 1000)) {
        sendJson(res, 429, { error: '交卷操作过于频繁，请稍后再试' }); return true;
      }
      const body = await readJsonBody(req, 64 * 1024);
      const attemptId = String(body.attempt_id || '').trim();
      if (!/^[0-9a-f-]{36}$/i.test(attemptId)) { sendJson(res, 400, { error: '考试记录无效' }); return true; }
      const result = await db.withTx(async (tx) => {
        const attempt = await tx.qGet('SELECT * FROM member_exam_attempts WHERE id = ? AND member_id = ? FOR UPDATE', attemptId, member.id);
        if (!attempt) return { error: '找不到这场考试，请重新进入考试大厅', status: 404 };
        const passwordFailure=betaPasswordError(member,body,attempt.level);
        if(passwordFailure)return passwordFailure;
        if (attempt.status === 'completed') return { result: safeJsonParse(attempt.result_json, {}), already_completed: true };
        if (Number(attempt.expires_at) < Date.now()) return { error: '本场考试已超时，请重新开始', status: 410 };
        const questions = JSON.parse(attempt.questions_json || '[]');
        const answers = body.answers && typeof body.answers === 'object' ? body.answers : {};
        const meta = LEVELS[attempt.level];
        if (!meta || !questions.length) return { error: '考试数据异常，请联系管理员', status: 500 };
        if (questions.some(q=>!isCurrentQuestion(q)||q.id.startsWith('v4-grad-')!==(attempt.level==='graduate'))) return {error:'题库已更新，请返回大厅重新开始',status:410};
        if (questions.some(q=>normalizeResponse(q,answers[q.id])===null)) return {error:'请完成全部题目后交卷',status:400};
        const formalPaper=attempt.level==='graduate'&&questions.length===28&&questions.every(q=>Number.isFinite(q.points));
        const candidate=formalPaper?normalizeCandidate(body.candidate):null;
        if(formalPaper&&!candidate)return {error:'请填写姓名（可用昵称）和数字直播间号',status:400};
        const review = questions.map((q) => {
          const validSelected = normalizeResponse(q,answers[q.id]);
          const correct = responseCorrect(q,validSelected);
          return {
            id: q.id, person: q.person, question: q.question, options: q.options,
            user_answer: validSelected, user_text: responseText(q,validSelected), type: questionType(q), correct_answer: q.answer, correct_text: q.answer_text, ...(Array.isArray(q.blanks)?{blank_marks:fillMarks(q,validSelected)}:{}),
            is_correct: correct, ...(Number.isFinite(q.points)?{points:q.points,earned_points:earnedPoints(q,validSelected)}:{}), topic:q.topic, source_url:q.source_url, ...(Array.isArray(q.source_urls)?{source_urls:q.source_urls}:{})
          };
        });
        const correctCount = review.filter((q) => q.is_correct).length;
        const total = review.length;
        const profile = grade(review, attemptId);
        const {score, passed, perfect} = profile;
        const passRef = 'exam-pass:' + attempt.level;
        const perfectRef = 'exam-perfect:' + attempt.level;
        const perfectBonus = Math.round(meta.reward * 0.5);
        const nowMs = Date.now();
        let reward = 0;
        let rewardNote = '';
        let walletBalance = null;
        let unlockedBadge = null;
        if (passed) {
          await tx.qRun(
            'INSERT INTO member_wallets (member_id, balance, total_earned, total_spent, updated_at) VALUES (?, 0, 0, 0, ?) ON CONFLICT (member_id) DO NOTHING',
            member.id, nowMs
          );
          const wallet = await tx.qGet('SELECT balance FROM member_wallets WHERE member_id = ? FOR UPDATE', member.id);
          let balance = Number(wallet && wallet.balance) || 0;
          const existingRewards = await tx.qAll(
            'SELECT reference_key FROM member_wallet_transactions WHERE member_id = ? AND reference_key IN (?, ?)',
            member.id, passRef, perfectRef
          );
          const claimedSet = new Set(existingRewards.map((r) => String(r.reference_key || '')));
          const grants = [];
          if (!claimedSet.has(passRef)) {
            grants.push({ amount: meta.reward, ref: passRef, title: meta.label + '首次通关奖励' });
          }
          if (perfect && !claimedSet.has(perfectRef) && perfectBonus > 0) {
            grants.push({ amount: perfectBonus, ref: perfectRef, title: meta.label + '首次满分奖励' });
          }
          for (const g of grants) {
            balance += g.amount;
            reward += g.amount;
            await tx.qRun(
              'UPDATE member_wallets SET balance = ?, total_earned = total_earned + ?, updated_at = ? WHERE member_id = ?',
              balance, g.amount, nowMs, member.id
            );
            await tx.qRun(
              'INSERT INTO member_wallet_transactions (member_id, delta, balance_after, kind, title, reference_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
              member.id, g.amount, balance, 'exam', g.title, g.ref, nowMs
            );
          }
          const examBadge = EXAM_BADGE_BY_LEVEL.get(attempt.level);
          if (examBadge) {
            await tx.qRun(
              "INSERT INTO member_cosmetics (member_id, item_id, category, equipped, created_at) VALUES (?, ?, 'badge', 0, ?) ON CONFLICT (member_id, item_id) DO NOTHING",
              member.id, examBadge.id, nowMs
            );
            unlockedBadge = {
              id: examBadge.id,
              name: examBadge.name,
              subtitle: examBadge.subtitle,
              icon: examBadge.icon,
              rarity: examBadge.rarity,
            };
          }
          walletBalance = balance;
          if (grants.length === 2) rewardNote = '已发放首次通关及满分奖励';
          else if (grants.length === 1 && grants[0].ref === perfectRef) rewardNote = '首通奖励已领，本次补发首次满分差额';
          else if (grants.length === 1) rewardNote = '已发放首次通关奖励（首次满分可再补发 ' + perfectBonus + ' 牛币）';
          else rewardNote = '该等级' + (perfect ? '首通与满分' : '首次通关') + '奖励已领取，本次仅记录成绩与复盘';
        }
        const resultPayload = {
          ...(questions[0]?.paper?{paper:questions[0].paper}:{}), ...(candidate?{candidate}:{}),
          attempt_id: attemptId, level: attempt.level, level_label: meta.label,
          certificate: passed ? meta.certificate : '', score, correct_count: correctCount,
          wrong_count: total - correctCount, total_count: total, reward, reward_note: rewardNote, passed, perfect,
          ...(unlockedBadge ? { unlocked_badge: unlockedBadge } : {}),
          ...profile, review, completed_at: nowMs
        };
        if (walletBalance != null) resultPayload.wallet_balance = walletBalance;
        await tx.qRun(
          "UPDATE member_exam_attempts SET status = 'completed', score = ?, correct_count = ?, reward = ?, result_json = ?, completed_at = ? WHERE id = ? AND member_id = ?",
          score, correctCount, reward, JSON.stringify(resultPayload), nowMs, attemptId, member.id
        );
        return { result: resultPayload, already_completed: false };
      });
      if (result.error) { sendJson(res, result.status || 400, { error: result.error }); return true; }
      coinLbCache.clear();
      sendJson(res, 200, { ok: true, ...result });
      return true;
    }

    if (pathname === '/api/member/exam/report' && req.method === 'POST') {
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      const { ban } = await checkIpBanned(ip);
      if (ban) { sendJson(res, 403, { error: '当前网络已被临时限制操作' }); return true; }
      if (!checkRateLimit(`m:${member.id}`, 'exam_report', 10, 60 * 60 * 1000) || !checkRateLimit(ip, 'exam_report_ip', 30, 60 * 60 * 1000)) {
        sendJson(res, 429, { error: '题目纠错提交过于频繁，请稍后再试' });
        return true;
      }
      const body = await readJsonBody(req, 8 * 1024);
      const questionId = safeStr(body.question_id, 48);
      if (!/^v4-[A-Za-z0-9_-]{1,40}$/.test(questionId)) {
        sendJson(res, 400, { error: '题目编号无效' });
        return true;
      }
      const attemptId = safeStr(body.attempt_id, 64);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(attemptId)) {
        sendJson(res, 400, { error: '考试记录编号无效' });
        return true;
      }
      const reason = safeStr(body.reason, 240);
      if (reason.length < 4) {
        sendJson(res, 400, { error: '请填写至少 4 个字的纠错说明' });
        return true;
      }
      const attempt = await db.qGet(
        "SELECT id, level, questions_json FROM member_exam_attempts WHERE id = ? AND member_id = ? AND status = 'completed'",
        attemptId, member.id
      );
      if (!attempt) { sendJson(res, 404, { error: '考试记录不存在或尚未交卷' }); return true; }
      const storedQuestions = safeJsonParse(attempt.questions_json, []);
      if (!Array.isArray(storedQuestions) || !storedQuestions.some((q) => q && q.id === questionId)) {
        sendJson(res, 400, { error: '该题目不属于本场考试记录' });
        return true;
      }
      const existing = await db.qGet(
        "SELECT id FROM exam_question_reports WHERE member_id = ? AND question_id = ? AND status = 'open' LIMIT 1",
        member.id, questionId
      );
      if (existing) {
        sendJson(res, 409, { error: '你已提交过这道题的纠错反馈，站长正在核对中' });
        return true;
      }
      const reporterNick = safeStr(member.display_name || member.huya_nick || member.username || '', 40);
      const inserted = await db.qGet(
        `INSERT INTO exam_question_reports (question_id, level, attempt_id, member_id, reporter_nick, reason, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'open', ?) RETURNING id`,
        questionId, String(attempt.level || ''), attemptId, member.id, reporterNick, reason, Date.now()
      );
      sendJson(res, 201, {
        ok: true,
        id: Number(inserted?.id || 0),
        message: '已收到题目纠错反馈，核实后会更新题库',
      });
      return true;
    }

    // ===== 独立水友账号接口（/api/member/*） =====
    if (pathname === '/api/member/captcha' && req.method === 'GET') {
      if (!checkRateLimit(ip, 'member_captcha', 30, 60 * 1000)) {
        sendJson(res, 429, { error: '请求过于频繁，请稍后再试' });
        return true;
      }
      sendJson(res, 200, createCaptcha());
      return true;
    }

    if (pathname === '/api/member/register' && req.method === 'POST') {
      const { ipHash, ban } = await checkIpBanned(ip);
      if (ban) {
        sendJson(res, 403, { error: '当前网络已被临时限制操作' });
        return true;
      }
      const body = await readJsonBody(req, 16 * 1024);
      if (body.website && String(body.website).trim() !== '') {
        sendJson(res, 400, { error: '请求异常，请刷新重试' });
        return true;
      }
      if (!consumeCaptcha(body.captcha_id, body.captcha_answer)) {
        sendJson(res, 400, { error: '验证码错误或已过期，请刷新重试' });
        return true;
      }
      const uCheck = normalizeMemberUsername(body.username);
      if (!uCheck.ok) { sendJson(res, 400, { error: uCheck.error }); return true; }
      const pCheck = validateMemberPassword(body.password);
      if (!pCheck.ok) { sendJson(res, 400, { error: pCheck.error }); return true; }

      const nowMs = Date.now();
      const cntRow = await db.qGet(
        'SELECT COUNT(*) AS c FROM member_users WHERE ip_hash = ? AND created_at >= ?',
        ipHash,
        nowMs - 24 * 3600 * 1000
      );
      if (Number(cntRow && cntRow.c) >= 5) {
        sendJson(res, 429, { error: '当前网络 24 小时内注册数量已达上限，请明天再试' });
        return true;
      }

      const displayName = safeStr(body.display_name || uCheck.username, 24) || uCheck.username;
      const pwHash = await hashPassword(pCheck.password);
      let created;
      try {
        created = await db.qGet(
          `INSERT INTO member_users (
             username, username_lower, display_name, password_hash,
             huya_uid, huya_nick, huya_avatar, bound_at,
             leaderboard_visibility, profile_public, disabled,
             ip_hash, created_at, last_login_at, updated_at
           ) VALUES (?, ?, ?, ?, NULL, '', '', 0, 'anonymous', 0, 0, ?, ?, ?, ?)
           RETURNING id, username, display_name, huya_uid, huya_nick, huya_avatar, bound_at,
                     home_star_slug, leaderboard_visibility, profile_public, created_at, last_login_at`,
          uCheck.username, uCheck.username_lower, displayName, pwHash, ipHash, nowMs, nowMs, nowMs
        );
      } catch (e) {
        if (e && e.code === '23505') {
          sendJson(res, 409, { error: '该用户名已被注册，请换一个试试' });
          return true;
        }
        throw e;
      }
      const token = crypto.randomBytes(32).toString('hex');
      await db.qRun(
        'INSERT INTO member_sessions (token, member_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
        token, created.id, nowMs + MEMBER_SESSION_TTL_MS, nowMs
      );
      const cookie = buildCookie('nn_member_sid', token, Math.floor(MEMBER_SESSION_TTL_MS / 1000), req);
      sendJson(res, 200, { ok: true, member: sanitizeMember(created) }, { 'Set-Cookie': cookie });
      return true;
    }

    if (pathname === '/api/member/login' && req.method === 'POST') {
      if (!checkRateLimit(ip, 'member_login', 15, 10 * 60 * 1000)) {
        sendJson(res, 429, { error: '登录尝试过多，请 10 分钟后再试' });
        return true;
      }
      const body = await readJsonBody(req, 16 * 1024);
      const rawUser = String(body.username || '').normalize('NFKC').replace(MEMBER_CTRL_RE, '').trim();
      const userLower = rawUser.toLowerCase();
      const password = String(body.password || '');
      if (!userLower || !password) {
        sendJson(res, 400, { error: '请输入用户名和密码' });
        return true;
      }
      const user = await db.qGet('SELECT * FROM member_users WHERE username_lower = ?', userLower);
      if (!user) {
        sendJson(res, 401, { error: '用户名或密码错误' });
        return true;
      }
      const okPw = await verifyPassword(password, user.password_hash);
      if (!okPw) {
        sendJson(res, 401, { error: '用户名或密码错误' });
        return true;
      }
      if (Number(user.disabled)) {
        sendJson(res, 403, { error: '该账号已被管理员停用' });
        return true;
      }
      const token = crypto.randomBytes(32).toString('hex');
      const nowMs = Date.now();
      await db.qRun(
        'INSERT INTO member_sessions (token, member_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
        token, user.id, nowMs + MEMBER_SESSION_TTL_MS, nowMs
      );
      await db.qRun('UPDATE member_users SET last_login_at = ? WHERE id = ?', nowMs, user.id);
      const cookie = buildCookie('nn_member_sid', token, Math.floor(MEMBER_SESSION_TTL_MS / 1000), req);
      sendJson(res, 200, { ok: true, member: sanitizeMember({ ...user, last_login_at: nowMs }) }, { 'Set-Cookie': cookie });
      return true;
    }

    if (pathname === '/api/member/logout' && req.method === 'POST') {
      const cookies = parseCookies(req);
      const token = String(cookies.nn_member_sid || '').trim();
      if (token && token.length >= 20) {
        try { await db.qRun('DELETE FROM member_sessions WHERE token = ?', token); } catch {}
        evictSessionToken('m', token);
      }
      const cookie = buildCookie('nn_member_sid', '', 0, req);
      sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookie });
      return true;
    }

    if (pathname === '/api/member/liyuxuan-weather-consent') {
      res.setHeader('Cache-Control', 'private, no-store');
      if (req.method !== 'GET' && req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' });
        return true;
      }
      // Do not let background preference reads consume the opt-out budget.
      const ipBucket = req.method === 'GET' ? 'liyuxuan_weather_read_ip' : 'liyuxuan_weather_write_ip';
      if (!checkRateLimit(ip, ipBucket, 60, 60000)) {
        sendJson(res, 429, { error: '请稍后再操作' });
        return true;
      }
      const member = await getMemberFromReq(req);
      if (!member) {
        if (req.method === 'GET') sendJson(res, 200, { memberId: null, enabled: false });
        else sendJson(res, 401, { error: '请先登录水友账号' });
        return true;
      }
      if (req.method === 'GET') {
        const row = await db.qGet('SELECT 1 FROM liyuxuan_weather_consents WHERE member_id = ?', member.id);
        sendJson(res, 200, { memberId: member.id, enabled: Boolean(row) });
        return true;
      }
      if (!checkRateLimit('m:' + member.id, 'liyuxuan_weather_consent', 60, 60000)) {
        sendJson(res, 429, { error: '请稍后再操作' });
        return true;
      }
      const body = await readJsonBody(req, 1024, { destroyOnLimit: false });
      if (typeof body?.enabled !== 'boolean' || !Number.isSafeInteger(body.memberId) ||
          Object.keys(body).length !== 2) {
        sendJson(res, 400, { error: '天气授权参数无效' });
        return true;
      }
      // The ID guards against switching accounts in another tab. Only the
      // authenticated session can select the row to read or write.
      if (body.memberId !== member.id) {
        sendJson(res, 409, { error: '水友账户已切换，请重新确认' });
        return true;
      }
      if (body.enabled) {
        await db.qRun('INSERT INTO liyuxuan_weather_consents (member_id) VALUES (?) ON CONFLICT DO NOTHING', member.id);
      } else {
        await db.qRun('DELETE FROM liyuxuan_weather_consents WHERE member_id = ?', member.id);
      }
      sendJson(res, 200, { memberId: member.id, enabled: body.enabled });
      return true;
    }

    if (pathname === '/api/member/qiaoqiao-week') {
      res.setHeader('Cache-Control', 'private, no-store');
      const write = req.method === 'POST';
      if (!write && req.method !== 'GET') {
        sendJson(res, 405, { error: 'method not allowed' });
        return true;
      }
      const member = await getMemberFromReq(req);
      if (write && !member) {
        sendJson(res, 401, { error: '请先登录水友账号' });
        return true;
      }
      if (!checkRateLimit(member ? 'm:' + member.id : getClientIp(req), 'qiaoqiao_week', 60, 60000)) {
        sendJson(res, 429, { error: '请稍后再操作' });
        return true;
      }
      try {
        const body = write ? await readJsonBody(req, 1024) : undefined;
        sendJson(res, 200, await weeklyBallot(db, member?.id ?? null, body));
      } catch (err) {
        if (!err.ballotStatus) throw err;
        sendJson(res, err.ballotStatus, { error: err.message });
      }
      return true;
    }

    if (pathname === '/api/member/qiaoqiao-pet') {
      res.setHeader('Cache-Control', 'private, no-store');
      if (!['GET', 'POST'].includes(req.method)) {
        sendJson(res, 405, { error: 'method not allowed' });
        return true;
      }
      const member = await getMemberFromReq(req);
      if (!member) {
        sendJson(res, 401, { error: '请先登录水友账号' });
        return true;
      }
      if (!checkRateLimit('m:' + member.id, 'qiaoqiao_pet', 120, 60000)) {
        sendJson(res, 429, { error: '请稍后再操作' });
        return true;
      }
      try {
        const pet = req.method === 'GET'
          ? await readPet(db, member.id, url.searchParams.get('journal') === '1')
          : await actOnPet(db, member.id, await readJsonBody(req, 8192));
        sendJson(res, 200, pet);
      } catch (err) {
        if (!err.petStatus) throw err;
        sendJson(res, err.petStatus, { error: err.message });
      }
      return true;
    }

    if (pathname === '/api/member/xiaowei-save') {
      res.setHeader('Cache-Control', 'private, no-store');
      if (req.method !== 'GET' && req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' });
        return true;
      }
      const ipBucket = req.method === 'GET' ? 'xiaowei_save_read_ip' : 'xiaowei_save_write_ip';
      if (!checkRateLimit(ip, ipBucket, 120, 60000)) {
        sendJson(res, 429, { error: '请稍后再操作' });
        return true;
      }
      const member = await getMemberFromReq(req);
      if (!member) {
        sendJson(res, 401, { error: '请先登录水友账号' });
        return true;
      }
      if (req.method === 'GET') {
        sendJson(res, 200, await readXiaoweiSave(db, member.id));
        return true;
      }
      if (!checkRateLimit('m:' + member.id, 'xiaowei_save', 120, 60000)) {
        sendJson(res, 429, { error: '请稍后再操作' });
        return true;
      }
      const body = await readJsonBody(req, 8192, { destroyOnLimit: false });
      try {
        sendJson(res, 200, await actOnXiaoweiSave(db, member.id, body));
      } catch (err) {
        if (!err.saveStatus) throw err;
        sendJson(res, err.saveStatus, { error: err.message });
      }
      return true;
    }

    if (pathname === '/api/member/me' && req.method === 'GET') {
      const [member, admin, policy] = await Promise.all([
        getMemberFromReq(req),
        getAdminFromReq(req),
        getRevenuePolicy(),
      ]);
      sendJson(res, 200, {
        logged_in: Boolean(member),
        member: member ? {...sanitizeMember(member), cosmetics:(await db.qAll('SELECT item_id, category FROM member_cosmetics WHERE member_id = ? AND equipped = 1', member.id)).filter(x=>COSMETIC_BY_ID.has(x.item_id))} : null,
        is_super_admin: Boolean(admin && admin.role === 'super_admin'),
        is_admin: Boolean(admin),
        revenue_policy: policy,
      });
      return true;
    }

    if (pathname === '/api/member/resident-profile') {
      res.setHeader('Cache-Control', 'private, no-store');
      if (req.method !== 'GET' && req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' }, { Allow: 'GET, POST' });
        return true;
      }
      if (req.method === 'GET') {
        if (!checkRateLimit(ip, 'resident_profile_read_ip', 120, 60 * 1000)) {
          sendJson(res, 429, { error: '请求过于频繁，请稍后再试' });
          return true;
        }
        const member = await getMemberFromReq(req);
        if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
        let passedLevels = [];
        try {
          passedLevels = await syncPassedExamBadges(db, member.id);
        } catch {
          const passedRows = await db.qAll(
            "SELECT DISTINCT level FROM member_exam_attempts WHERE member_id = ? AND status = 'completed' AND score >= 80",
            member.id
          );
          passedLevels = passedRows.map((r) => String((r && r.level) || ''));
        }
        const ownedCosmetics = await db.qAll(
          'SELECT item_id, category, equipped, created_at FROM member_cosmetics WHERE member_id = ? ORDER BY created_at DESC',
          member.id
        );
        const ownedBadges = ownedCosmetics.filter((x) => x.category === 'badge' || COSMETIC_BY_ID.get(x.item_id)?.category === 'badge');
        const equippedCosmetics = ownedCosmetics.filter((x) => Number(x.equipped) === 1);
        const profile = buildResidentCardSummary({
          member,
          passedLevels,
          ownedBadges,
          equippedCosmetics,
        });
        const stars = STAR_ROSTER.map((s) => ({
          slug: s.slug,
          name: s.name,
          badge_name: s.badge_name,
          accent_color: s.accent_color,
          is_core: Boolean(s.is_core),
        }));
        sendJson(res, 200, { ok: true, profile, stars });
        return true;
      }

      if (!verifySameOriginPost(req, res, sendJson)) return true;
      if (!checkRateLimit(ip, 'resident_profile_write_ip', 60, 60 * 1000)) {
        sendJson(res, 429, { error: '操作过于频繁，请稍后再试' });
        return true;
      }
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      if (!checkRateLimit(`m:${member.id}`, 'resident_profile_write', 30, 60 * 1000)) {
        sendJson(res, 429, { error: '保存过于频繁，请稍后再试' });
        return true;
      }
      const body = await readJsonBody(req, 2048, { destroyOnLimit: false });
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        sendJson(res, 400, { error: '请求参数格式无效' });
        return true;
      }
      const normalized = normalizeHomeStarSlug(body.home_star_slug);
      if (normalized === null) {
        sendJson(res, 400, { error: '所选主播星球无效' });
        return true;
      }
      const nowMs = Date.now();
      await db.qRun(
        'UPDATE member_users SET home_star_slug = ?, updated_at = ? WHERE id = ?',
        normalized, nowMs, member.id
      );
      evictSessionsByUser('m', member.id);
      const updatedMember = { ...member, home_star_slug: normalized, updated_at: nowMs };
      let passedLevels = [];
      try {
        passedLevels = await syncPassedExamBadges(db, member.id);
      } catch {
        const passedRows = await db.qAll(
          "SELECT DISTINCT level FROM member_exam_attempts WHERE member_id = ? AND status = 'completed' AND score >= 80",
          member.id
        );
        passedLevels = passedRows.map((r) => String((r && r.level) || ''));
      }
      const ownedCosmetics = await db.qAll(
        'SELECT item_id, category, equipped, created_at FROM member_cosmetics WHERE member_id = ? ORDER BY created_at DESC',
        member.id
      );
      const ownedBadges = ownedCosmetics.filter((x) => x.category === 'badge' || COSMETIC_BY_ID.get(x.item_id)?.category === 'badge');
      const equippedCosmetics = ownedCosmetics.filter((x) => Number(x.equipped) === 1);
      const profile = buildResidentCardSummary({
        member: updatedMember,
        passedLevels,
        ownedBadges,
        equippedCosmetics,
      });
      sendJson(res, 200, {
        ok: true,
        resident_no: formatResidentNo(member.id),
        home_star_slug: normalized,
        profile,
      });
      return true;
    }

    if (pathname === '/api/member/password' && req.method === 'POST') {
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      if (!checkRateLimit(`m:${member.id}`, 'member_password', 10, 10 * 60 * 1000)) {
        sendJson(res, 429, { error: '操作过于频繁，请稍后再试' });
        return true;
      }
      const body = await readJsonBody(req, 16 * 1024);
      const oldPw = String(body.old_password || '');
      const pCheck = validateMemberPassword(body.new_password);
      if (!pCheck.ok) { sendJson(res, 400, { error: pCheck.error }); return true; }
      const row = await db.qGet('SELECT password_hash FROM member_users WHERE id = ?', member.id);
      if (!row || !(await verifyPassword(oldPw, row.password_hash))) {
        sendJson(res, 400, { error: '原密码不正确' });
        return true;
      }
      const nextHash = await hashPassword(pCheck.password);
      await db.qRun('UPDATE member_users SET password_hash = ?, updated_at = ? WHERE id = ?', nextHash, Date.now(), member.id);
      await db.qRun('DELETE FROM member_sessions WHERE member_id = ? AND token <> ?', member.id, member.token);
      evictSessionsByUser('m', member.id);
      sendJson(res, 200, { ok: true });
      return true;
    }

    if (pathname === '/api/member/delete' && req.method === 'POST') {
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      if (!checkRateLimit(ip, 'member_delete', 5, 10 * 60 * 1000)) {
        sendJson(res, 429, { error: '操作过于频繁，请稍后再试' });
        return true;
      }
      const body = await readJsonBody(req, 16 * 1024);
      const pw = String(body.password || '');
      const row = await db.qGet('SELECT password_hash FROM member_users WHERE id = ?', member.id);
      if (!row || !(await verifyPassword(pw, row.password_hash))) {
        sendJson(res, 400, { error: '密码验证失败' });
        return true;
      }
      await db.qRun('DELETE FROM member_users WHERE id = ?', member.id);
      evictSessionsByUser('m', member.id);
      invalidatePrivacyState({ clearHome: true });
      const cookie = buildCookie('nn_member_sid', '', 0, req);
      sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookie });
      return true;
    }

    // ===== 6 位弹幕反向认证绑定与防劫持找回密码 =====
    if (pathname === '/api/member/huya/bind/start' && req.method === 'POST') {
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      if (!checkRateLimit(`m:${member.id}`, 'member_bind_start', 5, 10 * 60 * 1000)) {
        sendJson(res, 429, { error: '获取验证码太频繁，请稍后再试' });
        return true;
      }
      if (member.huya_uid) {
        sendJson(res, 409, { error: '已绑定虎牙账号，如需换绑请先解绑' });
        return true;
      }
      const nowMs = Date.now();
      const expiresAt = nowMs + HUYA_CODE_TTL_MS;
      await db.qRun(
        "UPDATE member_huya_codes SET used_at = ? WHERE member_id = ? AND purpose = 'bind' AND used_at = 0",
        nowMs, member.id
      );
      let code = '';
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = generateHuyaPhraseCode();
        try {
          await db.qRun(
            `INSERT INTO member_huya_codes (member_id, purpose, code, target_huya_uid, challenge_token_hash, expires_at, used_at, created_at)
             VALUES (?, 'bind', ?, '', '', ?, 0, ?)`,
            member.id, candidate, expiresAt, nowMs
          );
          code = candidate;
          break;
        } catch (e) {
          if (!(e && e.code === '23505')) throw e;
        }
      }
      if (!code) {
        sendJson(res, 500, { error: '生成暗号失败，请稍后重试' });
        return true;
      }
      const { rooms, collector_degraded } = await getBindRoomsAndHealth();
      sendJson(res, 200, {
        ok: true,
        code,
        code_text: `牛牛暗号 ${code}`,
        expires_at: expiresAt,
        rooms,
        collector_degraded,
      });
      return true;
    }

    if (pathname === '/api/member/huya/bind/verify' && req.method === 'POST') {
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      if (!checkRateLimit(`m:${member.id}`, 'member_bind_verify', 40, 2 * 60 * 1000)) {
        sendJson(res, 429, { error: '核验过于频繁，请稍后再试' });
        return true;
      }
      const codeRow = await db.qGet(
        `SELECT id, code, created_at, expires_at
         FROM member_huya_codes
         WHERE member_id = ? AND purpose = 'bind' AND used_at = 0
         ORDER BY created_at DESC LIMIT 1`,
        member.id
      );
      const nowMs = Date.now();
      if (!codeRow || Number(codeRow.expires_at) < nowMs) {
        sendJson(res, 200, { ok: false, status: 'expired' });
        return true;
      }
      const rawCode = String(codeRow.code || '').trim();
      const re = buildHuyaCodeRegex('bind', rawCode);
      const fromTs = Number(codeRow.created_at) - 10000;
      const toTs = Number(codeRow.expires_at) + 15000;
      const isNumericCode = /^\d{4,6}$/.test(rawCode);
      const canonicalPhrase = `${isNumericCode ? '牛牛认证' : '牛牛暗号'} ${rawCode}`;
      const alwaysVerifyIndexed = isNumericCode || isVerificationChat(rawCode);
      let match = null;
      if (isVerificationChat(canonicalPhrase)) {
        match = await db.qGet(
          `SELECT c.uid,
                  COALESCE(NULLIF(u.nick, ''), NULLIF(c.nick, ''), '虎牙水友') AS nick,
                  COALESCE(NULLIF(u.avatar, ''), c.avatar, '') AS avatar
           FROM chats c
           LEFT JOIN users u ON u.uid = c.uid
           WHERE c.is_verify = 1
             AND c.uid ~ '^[1-9][0-9]{4,20}$'
             AND c.ts >= ? AND c.ts <= ?
             AND c.content ~ ?
           ORDER BY c.ts ASC, c.id ASC
           LIMIT 1`,
          fromTs, toTs, re
        );
      }
      if (!match && !alwaysVerifyIndexed) {
        match = await db.qGet(
          `SELECT c.uid,
                  COALESCE(NULLIF(u.nick, ''), NULLIF(c.nick, ''), '虎牙水友') AS nick,
                  COALESCE(NULLIF(u.avatar, ''), c.avatar, '') AS avatar
           FROM chats c
           LEFT JOIN users u ON u.uid = c.uid
           WHERE c.uid ~ '^[1-9][0-9]{4,20}$'
             AND c.ts >= ? AND c.ts <= ?
             AND c.content ~ ?
           ORDER BY c.ts ASC, c.id ASC
           LIMIT 1`,
          fromTs, toTs, re
        );
      }
      if (!match) {
        sendJson(res, 200, { ok: true, status: 'pending', expires_at: Number(codeRow.expires_at) });
        return true;
      }
      let updatedMember;
      try {
        updatedMember = await db.withTx(async (tx) => {
          const used = await tx.qGet(
            'UPDATE member_huya_codes SET used_at = ? WHERE id = ? AND used_at = 0 AND expires_at >= ? RETURNING id',
            nowMs, codeRow.id, nowMs
          );
          if (!used) return { expired: true };
          const row = await tx.qGet(
            `UPDATE member_users
             SET huya_uid = ?, huya_nick = ?, huya_avatar = ?, bound_at = ?, updated_at = ?
             WHERE id = ?
             RETURNING id, username, display_name, huya_uid, huya_nick, huya_avatar, bound_at,
                       home_star_slug, leaderboard_visibility, profile_public, created_at, last_login_at`,
            String(match.uid), String(match.nick || '虎牙水友'), String(match.avatar || ''), nowMs, nowMs, member.id
          );
          return { member: row };
        });
      } catch (e) {
        if (e && e.code === '23505') {
          sendJson(res, 409, { error: '该虎牙账号已被其他水友绑定', code: 'HUYA_UID_TAKEN' });
          return true;
        }
        throw e;
      }
      if (updatedMember && updatedMember.expired) {
        sendJson(res, 200, { ok: false, status: 'expired' });
        return true;
      }
      evictSessionsByUser('m', member.id);
      invalidatePrivacyState({ clearHome: true });
      sendJson(res, 200, { ok: true, status: 'bound', member: sanitizeMember(updatedMember.member) });
      return true;
    }

    if (pathname === '/api/member/huya/unbind' && req.method === 'POST') {
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      if (!member.huya_uid) { sendJson(res, 400, { error: '当前账号尚未绑定虎牙账号' }); return true; }
      if (!checkRateLimit(`m:${member.id}`, 'member_unbind', 5, 10 * 60 * 1000)) {
        sendJson(res, 429, { error: '操作过于频繁，请稍后再试' });
        return true;
      }
      const body = await readJsonBody(req, 16 * 1024);
      const pw = String(body.password || '');
      const row = await db.qGet('SELECT password_hash FROM member_users WHERE id = ?', member.id);
      if (!row || !(await verifyPassword(pw, row.password_hash))) {
        sendJson(res, 400, { error: '密码不正确' });
        return true;
      }
      const updated = await db.qGet(
        `UPDATE member_users
         SET huya_uid = NULL, huya_nick = '', huya_avatar = '', bound_at = 0,
             leaderboard_visibility = 'anonymous', profile_public = 0, updated_at = ?
         WHERE id = ?
         RETURNING id, username, display_name, huya_uid, huya_nick, huya_avatar, bound_at,
                   home_star_slug, leaderboard_visibility, profile_public, created_at, last_login_at`,
        Date.now(), member.id
      );
      evictSessionsByUser('m', member.id);
      invalidatePrivacyState({ clearHome: true });
      sendJson(res, 200, { ok: true, member: sanitizeMember(updated) });
      return true;
    }

    if (pathname === '/api/member/password/reset/start' && req.method === 'POST') {
      if (!checkRateLimit(ip, 'member_reset_start', 5, 10 * 60 * 1000)) {
        sendJson(res, 429, { error: '操作过于频繁，请稍后再试' });
        return true;
      }
      const body = await readJsonBody(req, 16 * 1024);
      const identifier = String(body.identifier || '').normalize('NFKC').replace(MEMBER_CTRL_RE, '').trim();
      if (!identifier) {
        sendJson(res, 400, { error: '请输入用户名或已绑定的虎牙 UID' });
        return true;
      }
      const user = await db.qGet(
        'SELECT id, username, huya_uid, disabled FROM member_users WHERE (username_lower = ? OR huya_uid = ?) AND disabled = 0 LIMIT 1',
        identifier.toLowerCase(),
        identifier
      );
      if (!user || !user.huya_uid) {
        sendJson(res, 200, {
          ok: false,
          error: '若该账号存在且已绑定虎牙，将生成重置口令；未绑定虎牙暂不支持自助找回',
        });
        return true;
      }
      const nowMs = Date.now();
      const recentCode = await db.qGet(
        `SELECT id, created_at FROM member_huya_codes
         WHERE member_id = ? AND purpose = 'reset_pw' AND used_at = 0
         ORDER BY created_at DESC LIMIT 1`,
        user.id
      );
      if (recentCode && (nowMs - Number(recentCode.created_at)) < HUYA_RESET_COOLDOWN_MS) {
        sendJson(res, 429, { error: '请等待 60 秒后再重新生成重置口令' });
        return true;
      }
      await db.qRun(
        "UPDATE member_huya_codes SET used_at = ? WHERE member_id = ? AND purpose = 'reset_pw' AND used_at = 0",
        nowMs, user.id
      );
      const resetToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
      const expiresAt = nowMs + HUYA_CODE_TTL_MS;
      let code = '';
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = generateHuyaPhraseCode();
        try {
          await db.qRun(
            `INSERT INTO member_huya_codes (member_id, purpose, code, target_huya_uid, challenge_token_hash, expires_at, used_at, created_at)
             VALUES (?, 'reset_pw', ?, ?, ?, ?, 0, ?)`,
            user.id, candidate, String(user.huya_uid), tokenHash, expiresAt, nowMs
          );
          code = candidate;
          break;
        } catch (e) {
          if (!(e && e.code === '23505')) throw e;
        }
      }
      if (!code) {
        sendJson(res, 500, { error: '生成重置暗号失败，请稍后重试' });
        return true;
      }
      const { rooms, collector_degraded } = await getBindRoomsAndHealth();
      const resetCookie = buildCookie('nn_reset_tok', resetToken, Math.floor(HUYA_CODE_TTL_MS / 1000), req, '/api/member/password/reset');
      sendJson(res, 200, {
        ok: true,
        code,
        code_text: `牛牛回家 ${code}`,
        expires_at: expiresAt,
        rooms,
        collector_degraded,
      }, { 'Set-Cookie': resetCookie });
      return true;
    }

    if (pathname === '/api/member/password/reset/confirm' && req.method === 'POST') {
      if (!checkRateLimit(ip, 'member_reset_confirm', 10, 10 * 60 * 1000)) {
        sendJson(res, 429, { error: '操作过于频繁，请稍后再试' });
        return true;
      }
      const cookies = parseCookies(req);
      const resetToken = String(cookies.nn_reset_tok || '').trim();
      if (!resetToken || resetToken.length < 32) {
        sendJson(res, 403, { error: '重置会话已失效或非发起设备，请重新发起找回密码', code: 'INVALID_RESET_TOKEN' });
        return true;
      }
      const body = await readJsonBody(req, 16 * 1024);
      const identifier = String(body.identifier || '').normalize('NFKC').replace(MEMBER_CTRL_RE, '').trim();
      const pCheck = validateMemberPassword(body.new_password);
      if (!identifier) { sendJson(res, 400, { error: '请输入用户名或已绑定的虎牙 UID' }); return true; }
      if (!pCheck.ok) { sendJson(res, 400, { error: pCheck.error }); return true; }

      const tokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
      const codeRow = await db.qGet(
        `SELECT c.id, c.member_id, c.code, c.target_huya_uid, c.created_at, c.expires_at,
                u.username, u.username_lower, u.huya_uid, u.disabled
         FROM member_huya_codes c
         JOIN member_users u ON u.id = c.member_id
         WHERE c.purpose = 'reset_pw'
           AND c.used_at = 0
           AND c.challenge_token_hash = ?
           AND u.disabled = 0
         ORDER BY c.created_at DESC LIMIT 1`,
        tokenHash
      );
      if (!codeRow) {
        sendJson(res, 403, { error: '重置会话已失效或非发起设备，请重新发起找回密码', code: 'INVALID_RESET_TOKEN' });
        return true;
      }
      const idLower = identifier.toLowerCase();
      if (String(codeRow.username_lower) !== idLower && String(codeRow.huya_uid || '') !== identifier) {
        sendJson(res, 403, { error: '重置会话已失效或非发起设备，请重新发起找回密码', code: 'INVALID_RESET_TOKEN' });
        return true;
      }
      const nowMs = Date.now();
      if (Number(codeRow.expires_at) < nowMs) {
        sendJson(res, 200, { ok: false, status: 'expired' });
        return true;
      }
      const re = buildHuyaCodeRegex('reset_pw', codeRow.code);
      const match = await db.qGet(
        `SELECT c.id
         FROM chats c
         WHERE c.uid = ?
           AND c.ts >= ? AND c.ts <= ?
           AND c.content ~ ?
         ORDER BY c.ts ASC, c.id ASC
         LIMIT 1`,
        String(codeRow.target_huya_uid),
        Number(codeRow.created_at) - 10000,
        Number(codeRow.expires_at) + 15000,
        re
      );
      if (!match) {
        sendJson(res, 200, { ok: false, status: 'pending', expires_at: Number(codeRow.expires_at) });
        return true;
      }
      const nextHash = await hashPassword(pCheck.password);
      const txRes = await db.withTx(async (tx) => {
        const used = await tx.qGet(
          'UPDATE member_huya_codes SET used_at = ? WHERE id = ? AND used_at = 0 AND expires_at >= ? RETURNING id',
          nowMs, codeRow.id, nowMs
        );
        if (!used) return { expired: true };
        await tx.qRun('UPDATE member_users SET password_hash = ?, updated_at = ? WHERE id = ?', nextHash, nowMs, codeRow.member_id);
        await tx.qRun('DELETE FROM member_sessions WHERE member_id = ?', codeRow.member_id);
        return { ok: true };
      });
      if (txRes && txRes.expired) {
        sendJson(res, 200, { ok: false, status: 'expired' });
        return true;
      }
      evictSessionsByUser('m', codeRow.member_id);
      const clearResetCookie = buildCookie('nn_reset_tok', '', 0, req, '/api/member/password/reset');
      sendJson(res, 200, { ok: true, status: 'reset', username: String(codeRow.username) }, { 'Set-Cookie': clearResetCookie });
      return true;
    }

    if (pathname === '/api/member/privacy' && req.method === 'POST') {
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      if (!member.huya_uid) { sendJson(res, 400, { error: '请先绑定虎牙账号后再设置隐私偏好' }); return true; }
      if (!checkRateLimit(`m:${member.id}`, 'member_privacy', 30, 10 * 60 * 1000)) {
        sendJson(res, 429, { error: '操作过于频繁，请稍后再试' });
        return true;
      }
      const body = await readJsonBody(req, 16 * 1024);
      const vis = String(body.leaderboard_visibility || '');
      if (!['anonymous', 'masked', 'public'].includes(vis)) {
        sendJson(res, 400, { error: '无效的榜单展示选项' });
        return true;
      }
      const profilePublic = body.profile_public ? 1 : 0;
      const updated = await db.qGet(
        `UPDATE member_users
         SET leaderboard_visibility = ?, profile_public = ?, updated_at = ?
         WHERE id = ?
         RETURNING id, username, display_name, huya_uid, huya_nick, huya_avatar, bound_at,
                   home_star_slug, leaderboard_visibility, profile_public, created_at, last_login_at`,
        vis, profilePublic, Date.now(), member.id
      );
      evictSessionsByUser('m', member.id);
      invalidatePrivacyState({ displayUid: updated?.huya_uid, clearHome: true });
      sendJson(res, 200, { ok: true, member: sanitizeMember(updated) });
      return true;
    }

    // ===== 公开接口 =====
    if (pathname === '/api/cosmos/visit' && req.method === 'POST') {
      if (!verifySameOriginPost(req, res, sendJson)) return true;
      if (!checkRateLimit(ip, 'cosmos_visit', 30, 60 * 1000)) {
        sendJson(res, 429, { error: 'too many requests' });
        return true;
      }
      recordSiteVisit(req, ip).catch(() => {});
      if (res && typeof res.writeHead === 'function' && typeof res.end === 'function') {
        res.writeHead(204, { 'Cache-Control': 'no-store' });
        res.end();
      } else {
        sendJson(res, 204, '');
      }
      return true;
    }

    if (pathname === '/api/cosmos/site-notice' && req.method === 'GET') {
      const hit = siteNoticeCache.getSync('current');
      const bundle = hit || await getSiteNoticeBundle();
      sendPublicEntry(req, res, bundle.publicEntry, sendJson, { 'Cache-Control': 'public, max-age=15' });
      return true;
    }

    if (pathname === '/api/cosmos/home' && req.method === 'GET') {
      recordSiteVisit(req, ip).catch(() => {});
      const day = beijingDayStr(Date.now());
      const cached = homeCache.getSync(day);
      if (cached) {
        sendPublicEntry(req, res, cached.entry, sendJson);
        return true;
      }
      const { entry } = await homeCache.get(day, 8000, async () => {
        const built = await buildCosmosHome();
        edge.write('cosmos-home', built.entry);
        return built;
      }, { stale: 172000, hardUntil: liveExpiry });
      sendPublicEntry(req, res, entry, sendJson);
      return true;
    }

    if (pathname === '/api/cosmos/clips' && req.method === 'GET') {
      const data = await queryAllClips({
        star: url.searchParams.get('star') || 'all',
        q: url.searchParams.get('q') || '',
        sort: url.searchParams.get('sort') || 'latest',
        page: url.searchParams.get('page') || '1',
        limit: url.searchParams.get('limit') || '24',
      });
      sendJson(res, 200, data);
      return true;
    }

    /* ---------- 全家福画卷打卡 ----------
       GET  读「我今天是否已打卡」——无 cookie 游客直接返回未打卡，不查库、不种 cookie；
            已登录或已有访客 cookie 走单次主键查询，结果按 voterKey 缓存 5s。
       POST 打卡 / 取消打卡——同源校验、IP 限流/封禁、请求体校验、按会员追加限流后主键写入。
       响应一律 private, no-store：账号相关状态不能被中间层缓存。 */
    if (pathname === '/api/cosmos/family-stamp') {
      res.setHeader('Cache-Control', 'private, no-store');
      const noStoreHeaders = { 'Cache-Control': 'private, no-store' };

      if (req.method !== 'GET' && req.method !== 'POST') {
        res.setHeader('Allow', 'GET, POST');
        sendJson(res, 405, { error: '不支持的请求方法' }, { ...noStoreHeaders, Allow: 'GET, POST' });
        return true;
      }

      const dayKey = beijingDayStr(Date.now());

      if (req.method === 'GET') {
        if (!checkRateLimit(ip, 'family_stamp_read_ip', 120, 60 * 1000)) {
          sendJson(res, 429, { error: '操作太频繁啦，请稍后再试' }, noStoreHeaders);
          return true;
        }
        const { voterKey } = await resolveVoter(req, false);
        if (!voterKey) {
          sendJson(res, 200, { ok: true, date: dayKey, stamped: false, bound: false }, noStoreHeaders);
          return true;
        }
        const stamped = await getFamilyStamp(voterKey, dayKey);
        sendJson(res, 200, { ok: true, date: dayKey, stamped, bound: voterKey.startsWith('m:') }, noStoreHeaders);
        return true;
      }

      if (!checkRateLimit(ip, 'family_stamp_write_ip', 60, 60 * 1000)) {
        sendJson(res, 429, { error: '操作太频繁啦，请稍后再试' }, noStoreHeaders);
        return true;
      }
      if (!verifySameOriginPost(req, res, sendJson)) return true;
      const { ban } = await checkIpBanned(ip);
      if (ban) {
        sendJson(res, 403, { error: '当前网络已被临时限制操作' }, noStoreHeaders);
        return true;
      }
      const body = await readJsonBody(req, 1024, { destroyOnLimit: false });
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        sendJson(res, 400, { error: '请求体必须是 JSON 对象' }, noStoreHeaders);
        return true;
      }
      if (body.stamped !== undefined && typeof body.stamped !== 'boolean') {
        sendJson(res, 400, { error: '参数 stamped 必须为布尔值' }, noStoreHeaders);
        return true;
      }
      const { voterKey, setCookie } = await resolveVoter(req, true);
      if (voterKey.startsWith('m:') && !checkRateLimit(voterKey, 'family_stamp_write', 60, 60 * 1000)) {
        sendJson(res, 429, { error: '操作太频繁啦，请稍后再试' }, noStoreHeaders);
        return true;
      }
      const headers = {
        ...noStoreHeaders,
        ...(setCookie ? { 'Set-Cookie': setCookie } : {}),
      };
      const want = body.stamped !== false;   // 默认打卡；stamped:false 表示取消
      let stamped;
      if (want) {
        await db.qRun(
          `INSERT INTO star_checkins (star_slug, day_key, voter_key, side, created_at)
           VALUES (?, ?, ?, 'love', ?) ON CONFLICT (star_slug, day_key, voter_key) DO NOTHING`,
          FAMILY_SLUG, dayKey, voterKey, Date.now()
        );
        stamped = true;
      } else {
        await db.qRun(
          'DELETE FROM star_checkins WHERE star_slug = ? AND day_key = ? AND voter_key = ?',
          FAMILY_SLUG, dayKey, voterKey
        );
        stamped = false;
      }
      familyStampWriteSeq += 1;
      setFamilyStampCache(voterKey, dayKey, stamped);
      sendJson(res, 200, { ok: true, date: dayKey, stamped, bound: voterKey.startsWith('m:') }, headers);
      return true;
    }

    const interactionPost = pathname.match(/^\/api\/cosmos\/star\/([a-z0-9_-]+)\/(checkin|clip-like|vote)$/i);
    if (interactionPost && req.method === 'POST') {
      const slug = interactionPost[1].toLowerCase();
      const action = interactionPost[2].toLowerCase();
      if (!INTERACTION_STARS.has(slug) || !STAR_BY_SLUG.has(slug)) {
        sendJson(res, 404, { error: 'interactions not enabled' });
        return true;
      }
      if (!verifySameOriginPost(req, res, sendJson)) return true;
      const { ban } = await checkIpBanned(ip);
      if (ban) { sendJson(res, 403, { error: '当前网络已被临时限制操作' }); return true; }
      if (!checkRateLimit(ip, `star_${action}`, 60, 10 * 60 * 1000)) {
        sendJson(res, 429, { error: '操作太频繁啦，请稍后再试' });
        return true;
      }
      const body = await readJsonBody(req, 4 * 1024);
      const { voterKey, setCookie } = await resolveVoter(req, true);
      const headers = { 'Cache-Control': 'private, no-store', ...(setCookie ? { 'Set-Cookie': setCookie } : {}) };
      const nowMs = Date.now();
      const dayKey = beijingDayStr(nowMs);

      if (action === 'checkin') {
        const reqDate = safeStr(body.date, 16);
        const side = safeStr(body.side, 8);
        if (reqDate !== dayKey || (side !== 'love' && side !== 'devil')) {
          sendJson(res, 400, { error: '打卡参数无效或日期已跨天，请刷新重试' }, headers);
          return true;
        }
        await db.qRun(
          `INSERT INTO star_checkins (star_slug, day_key, voter_key, side, created_at)
           VALUES (?, ?, ?, ?, ?) ON CONFLICT (star_slug, day_key, voter_key) DO NOTHING`,
          slug, dayKey, voterKey, side, nowMs
        );
        invalidateInteractionsCache(slug);
        const [mine, rows] = await Promise.all([
          db.qGet('SELECT side FROM star_checkins WHERE star_slug = ? AND day_key = ? AND voter_key = ?', slug, dayKey, voterKey),
          db.qAll('SELECT side, COUNT(*)::int AS c FROM star_checkins WHERE star_slug = ? AND day_key = ? GROUP BY side', slug, dayKey),
        ]);
        let love = 0, devil = 0;
        for (const r of rows) {
          if (r.side === 'love') love = Number(r.c) || 0;
          else if (r.side === 'devil') devil = Number(r.c) || 0;
        }
        sendJson(res, 200, { ok: true, date: dayKey, side: mine?.side || side, love, devil }, headers);
        return true;
      }

      if (action === 'clip-like') {
        const clipKey = safeStr(body.clip, 24);
        if (!CLIP_KEY_RE.test(clipKey)) {
          sendJson(res, 400, { error: '切片编号无效' }, headers);
          return true;
        }
        await db.qRun(
          `INSERT INTO star_clip_likes (star_slug, clip_key, voter_key, created_at)
           VALUES (?, ?, ?, ?) ON CONFLICT (star_slug, clip_key, voter_key) DO NOTHING`,
          slug, clipKey, voterKey, nowMs
        );
        invalidateInteractionsCache(slug);
        const row = await db.qGet('SELECT COUNT(*)::int AS c FROM star_clip_likes WHERE star_slug = ? AND clip_key = ?', slug, clipKey);
        sendJson(res, 200, { ok: true, clip: clipKey, liked: true, likes: Number(row?.c) || 0 }, headers);
        return true;
      }

      if (action === 'vote') {
        const targetKey = safeStr(body.key, 48);
        const rawVote = body.vote;
        const vote = rawVote === null ? null : (rawVote === 'up' || rawVote === 'down' ? rawVote : undefined);
        if (!VOTE_KEY_RE.test(targetKey) || vote === undefined) {
          sendJson(res, 400, { error: '投票参数无效' }, headers);
          return true;
        }
        let baseLikes = 0;
        if (targetKey.startsWith('wish:')) {
          const wishId = Number(targetKey.slice(5));
          const row = await db.qGet("SELECT likes FROM wall_notes WHERE id = ? AND star_slug = ? AND status = 'approved'", wishId, slug);
          if (!row) { sendJson(res, 404, { error: '许愿记录不存在' }, headers); return true; }
          baseLikes = Math.max(0, Number(row.likes) || 0);
        } else if (targetKey.startsWith('meme:')) {
          const memeId = Number(targetKey.slice(5));
          const row = await db.qGet("SELECT id FROM memes WHERE id = ? AND star_slug = ? AND status = 'approved'", memeId, slug);
          if (!row) { sendJson(res, 404, { error: '梗词条不存在' }, headers); return true; }
        }
        if (vote === null) {
          await db.qRun('DELETE FROM star_votes WHERE star_slug = ? AND target_key = ? AND voter_key = ?', slug, targetKey, voterKey);
        } else {
          await db.qRun(
            `INSERT INTO star_votes (star_slug, target_key, voter_key, vote, updated_at)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT (star_slug, target_key, voter_key) DO UPDATE SET vote = EXCLUDED.vote, updated_at = EXCLUDED.updated_at`,
            slug, targetKey, voterKey, vote, nowMs
          );
        }
        invalidateInteractionsCache(slug);
        const rows = await db.qAll('SELECT vote, COUNT(*)::int AS c FROM star_votes WHERE star_slug = ? AND target_key = ? GROUP BY vote', slug, targetKey);
        let up = 0, down = 0;
        for (const r of rows) {
          if (r.vote === 'up') up = Number(r.c) || 0;
          else if (r.vote === 'down') down = Number(r.c) || 0;
        }
        sendJson(res, 200, { ok: true, key: targetKey, vote, likes: baseLikes + up, dislikes: down }, headers);
        return true;
      }
    }

    const ms = pathname.match(/^\/api\/cosmos\/star\/([a-z0-9_-]+)$/i);
    if (ms && req.method === 'GET') {
      recordSiteVisit(req, ip).catch(() => {});
      const slug = ms[1].toLowerCase();
      const dayKey = beijingDayStr(Date.now());
      const cacheKey = slug + '/' + dayKey;
      const isInteractionStar = INTERACTION_STARS.has(slug);
      let entry = starCache.getSync(cacheKey);
      if (entry === undefined) {
        entry = await starCache.get(cacheKey, 30000, async () => {
          const built = await buildStarDetail(slug);
          if (built && !isInteractionStar) edge.write(`cosmos-star-${slug}`, built.entry);
          return built;
        }, { hardUntil: liveExpiry });
      }
      const detail = entry?.detail;
      if (!detail) { sendJson(res, 404, { error: 'star not found' }); return true; }
      if (isInteractionStar) {
        const member = await getMemberFromReq(req);
        const [{ interactions, myWallLikes }, contributors] = await Promise.all([
          buildStarInteractions(slug, detail, req, member, dayKey),
          kevinContributors.buildResponse({ slug, dayKey, member }),
        ]);
        const notes = member && member.id > 0
          ? detail.notes.map((n) => ({ ...n, liked: myWallLikes.has(Number(n.id)) }))
          : detail.notes;
        const payloadObj = { ...detail, notes, interactions, contributors };
        if (!String(req.headers?.cookie || '').trim()) {
          const pubEntry = buildResponseEntry(payloadObj, { precompress });
          edge.write(`cosmos-star-${slug}`, pubEntry);
          sendPublicEntry(req, res, pubEntry, sendJson, { 'Cache-Control': 'private, no-store' });
          return true;
        }
        sendJson(res, 200, payloadObj, { 'Cache-Control': 'private, no-store' });
        return true;
      }
      sendPublicEntry(req, res, entry.entry, sendJson);
      return true;
    }

    // 轻量免注册水友投稿（先发后审：内容防线 + IP 封禁校验 + 自动通过上架 + 管理员可随时下架）
    if (pathname === '/api/cosmos/submit/wall' && req.method === 'POST') {
      if (!verifySameOriginPost(req, res, sendJson)) return true;
      const { ipHash, ban } = await checkIpBanned(ip);
      if (ban) {
        sendJson(res, 403, { error: '当前网络已被管理员临时限制投稿（24小时内），请文明发言' });
        return true;
      }
      if (!checkRateLimit(ip, 'cosmos_submit', 8, 10 * 60 * 1000)) {
        sendJson(res, 429, { error: '提交太频繁啦，请过几分钟再试' });
        return true;
      }
      const body = await readJsonBody(req, 64 * 1024);
      const member = await getMemberFromReq(req);
      const memberId = member ? member.id : 0;
      const memberVerified = (member && member.huya_uid) ? 1 : 0;
      const slug = safeStr(body.star_slug, 32).toLowerCase();
      const nick = memberVerified === 1
        ? safeStr(member.huya_nick || member.display_name || member.username, 24)
        : safeStr(body.nick, 24);
      const huyaUid = memberVerified === 1 ? String(member.huya_uid) : '';
      const content = safeStr(body.content, 240);
      if (!STAR_BY_SLUG.has(slug)) { sendJson(res, 400, { error: '无效的主播星球' }); return true; }
      if (!nick || nick.length < 1) { sendJson(res, 400, { error: '请填写你的昵称' }); return true; }
      if (!content || content.length < 2) { sendJson(res, 400, { error: '应援留言至少写 2 个字哦' }); return true; }
      const coreText = content.replace(/[\s\p{P}\p{S}]+/gu, '');
      const isCheerNumber = /^(?:6{3,16}|23{2,12}|520|521|1314|888|999)$/.test(coreText);
      const isCheerPhrase = isCheerNumber || /^(?:[哈呵嘿嘻啊呀呜冲牛赞强帅美爱6]{2,16}|(?:加油|冲鸭|好耶|太强了|牛牛){2,6})$/u.test(coreText);
      if (!coreText || (/^\d+$/.test(coreText) && !isCheerNumber)) {
        sendJson(res, 400, { error: '请写一句真实的应援内容，不能是纯数字或标点符号哦' });
        return true;
      }
      if (!isCheerPhrase) {
        // 放行常见笑声/应援字（如 哈哈哈哈哈、66666），仅拦截超长刷屏或无意义字符重复
        if (/(.)\1{15,}/u.test(content) || /([^哈呵嘿嘻啊呀呜冲牛赞强帅美爱6])\1{7,}/u.test(content)) {
          sendJson(res, 400, { error: '请不要连续重复刷同一个字或符号哦' });
          return true;
        }
        const coreChars = Array.from(coreText);
        const nonCheerChars = coreChars.filter((ch) => !/[哈呵嘿嘻啊呀呜冲牛赞强帅美爱6]/u.test(ch));
        if ((nonCheerChars.length >= 8 && new Set(nonCheerChars).size <= 1) || (coreChars.length >= 16 && new Set(coreChars).size <= 2)) {
          sendJson(res, 400, { error: '应援内容重复度过高啦，换句真诚的话吧' });
          return true;
        }
      }
      const safeCheck = checkSubmissionSafety([nick, content], { allowUrl: false });
      if (!safeCheck.ok) { sendJson(res, 400, { error: safeCheck.error }); return true; }
      const nowMs = Date.now();
      const dupRow = await db.qGet(
        `SELECT id FROM wall_notes
         WHERE (star_slug = ? OR ip_hash = ?)
           AND LOWER(content) = LOWER(?)
           AND created_at >= ?
           AND status <> 'rejected'
         LIMIT 1`,
        slug, ipHash, content, nowMs - 60 * 1000
      );
      if (dupRow) {
        sendJson(res, 429, { error: '刚刚已经发过同样的应援啦，请 60 秒后再试' });
        return true;
      }
      const info = await insertSubmission(db, slug, memberId, 'note', `
        INSERT INTO wall_notes (star_slug, nick, huya_uid, content, pinned, likes, status, ip_hash, member_id, member_verified, created_at)
        VALUES (?, ?, ?, ?, 0, 0, 'approved', ?, ?, ?, ?) RETURNING id
      `, slug, nick, huyaUid, content, ipHash, memberId, memberVerified, nowMs);
      invalidateHomeCache();
      sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid), status: 'approved', member_verified: memberVerified, message: '留言已发布，已立刻挂上应援墙！' });
      return true;
    }

    if (pathname === '/api/cosmos/submit/meme' && req.method === 'POST') {
      if (!verifySameOriginPost(req, res, sendJson)) return true;
      const { ipHash, ban } = await checkIpBanned(ip);
      if (ban) {
        sendJson(res, 403, { error: '当前网络已被管理员临时限制投稿（24小时内），请文明发言' });
        return true;
      }
      if (!checkRateLimit(ip, 'cosmos_submit', 8, 10 * 60 * 1000)) {
        sendJson(res, 429, { error: '投稿太频繁啦，请稍后再试' });
        return true;
      }
      const body = await readJsonBody(req, 64 * 1024);
      const member = await getMemberFromReq(req);
      const memberId = member ? member.id : 0;
      const memberVerified = (member && member.huya_uid) ? 1 : 0;
      const slug = safeStr(body.star_slug, 32).toLowerCase();
      const term = safeStr(body.term, 40);
      const meaning = safeStr(body.meaning, 260);
      const category = safeStr(body.category || '弹幕黑话', 20) || '弹幕黑话';
      const example = safeStr(body.example, 160);
      const authorNick = memberVerified === 1
        ? safeStr(member.huya_nick || member.display_name || member.username, 24)
        : (safeStr(body.author_nick || '匿名水友', 24) || '匿名水友');
      if (!STAR_BY_SLUG.has(slug)) { sendJson(res, 400, { error: '无效的主播星球' }); return true; }
      if (!term || !meaning) { sendJson(res, 400, { error: '请填写梗名和解释' }); return true; }
      const safeCheck = checkSubmissionSafety([term, meaning, example, authorNick], { allowUrl: false });
      if (!safeCheck.ok) { sendJson(res, 400, { error: safeCheck.error }); return true; }
      const info = await insertSubmission(db, slug, memberId, 'submit', `
        INSERT INTO memes (star_slug, term, meaning, category, example, author_nick, status, ip_hash, member_id, member_verified, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'approved', ?, ?, ?, ?) RETURNING id
      `, slug, term, meaning, category, example, authorNick, ipHash, memberId, memberVerified, Date.now());
      invalidateHomeCache();
      sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid), status: 'approved', member_verified: memberVerified, message: '新梗已发布，已立刻收录到梗百科！' });
      return true;
    }

    if (pathname === '/api/cosmos/submit/clip' && req.method === 'POST') {
      if (!verifySameOriginPost(req, res, sendJson)) return true;
      const { ipHash, ban } = await checkIpBanned(ip);
      if (ban) {
        sendJson(res, 403, { error: '当前网络已被管理员临时限制投稿（24小时内），请文明发言' });
        return true;
      }
      const body = await readJsonBody(req, MAX_JSON_BODY);
      const member = await getMemberFromReq(req);
      const memberId = member ? member.id : 0;
      const memberVerified = (member && member.huya_uid) ? 1 : 0;
      const slug = safeStr(body.star_slug, 32).toLowerCase();
      const title = safeStr(body.title, 80);
      const clipUrl = safeHttpUrl(body.url);
      let duration = safeStr(body.duration, 16);
      const tags = safeStr(body.tags, 60);
      const authorNick = memberVerified === 1
        ? safeStr(member.huya_nick || member.display_name || member.username, 24)
        : (safeStr(body.author_nick || '匿名水友', 24) || '匿名水友');
      if (!STAR_BY_SLUG.has(slug)) { sendJson(res, 400, { error: '无效的主播星球' }); return true; }
      if (!title || !clipUrl) { sendJson(res, 400, { error: '请填写切片标题与有效的 B站/抖音/虎牙 链接' }); return true; }
      const safeCheck = checkSubmissionSafety([title, tags, authorNick], { allowUrl: true });
      if (!safeCheck.ok) { sendJson(res, 400, { error: safeCheck.error }); return true; }

      const bvid = extractBvidFromUrl(clipUrl);
      const dupRow = bvid
        ? await db.qGet("SELECT id FROM clips WHERE star_slug = ? AND bvid = ? AND status != 'rejected' LIMIT 1", slug, bvid)
        : await db.qGet("SELECT id FROM clips WHERE star_slug = ? AND url = ? AND status != 'rejected' LIMIT 1", slug, clipUrl);
      if (dupRow) {
        sendJson(res, 409, { error: '该切片已经收录过啦，无需重复投稿' });
        return true;
      }

      // 切片独立分级限流：游客 IP 6次/10分；普通登录会员 20次/10分；已绑定虎牙认证会员 40次/10分
      const rlKey = memberId > 0 ? `m:${memberId}` : ip;
      const rlMax = memberVerified === 1 ? 40 : (memberId > 0 ? 20 : 6);
      const rl = rateLimitDetailed(rlKey, 'cosmos_submit_clip', rlMax, 10 * 60 * 1000);
      if (!rl.ok) {
        const waitSec = Math.max(1, Number(rl.retryAfterSec) || 60);
        sendJson(res, 429, {
          error: `切片投稿太频繁啦，请等待 ${waitSec} 秒后再继续投稿`,
          retry_after_sec: waitSec,
        }, { 'Retry-After': String(waitSec) });
        return true;
      }

      let coverUrl = safeImageUrl(body.cover_url);
      if (!coverUrl && body.cover_data) {
        const up = saveUploadedImage(body.cover_data);
        if (up.error) { sendJson(res, 400, { error: up.error }); return true; }
        coverUrl = up.url;
      }
      let playCount = 0;
      let pubTs = 0;
      let description = '';
      if (bvid && !coverUrl) {
        const brief = await biliEngine.fetchVideoBrief(bvid);
        if (brief) {
          if (brief.cover_url) coverUrl = brief.cover_url;
          if (!duration && brief.duration) duration = brief.duration;
          if (brief.play_count > 0) playCount = brief.play_count;
          if (brief.pub_ts > 0) pubTs = brief.pub_ts;
          if (brief.description) description = brief.description;
        }
      }
      const platform = safeStr(body.platform, 20) || detectPlatform(clipUrl);
      const info = await insertSubmission(db, slug, memberId, 'submit', `
        INSERT INTO clips (star_slug, title, platform, url, cover_url, duration, tags, featured, author_nick, status, bvid, description, play_count, pub_ts, source, ip_hash, member_id, member_verified, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 'approved', ?, ?, ?, ?, 'manual', ?, ?, ?, ?) RETURNING id
      `, slug, title, platform, clipUrl, coverUrl, duration, tags, authorNick, bvid, description, playCount, pubTs, ipHash, memberId, memberVerified, Date.now());
      invalidateHomeCache();
      notifyDigestChange();
      sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid), status: 'approved', member_verified: memberVerified, bvid, message: '名场面切片已发布，已立刻上架！' });
      return true;
    }

    if (pathname === '/api/cosmos/submit/gallery' && req.method === 'POST') {
      if (!verifySameOriginPost(req, res, sendJson)) return true;
      const { ipHash, ban } = await checkIpBanned(ip);
      if (ban) {
        sendJson(res, 403, { error: '当前网络已被管理员临时限制投稿（24小时内），请文明发言' });
        return true;
      }
      if (!checkRateLimit(ip, 'cosmos_upload', 6, 10 * 60 * 1000)) {
        sendJson(res, 429, { error: '图片上传太频繁啦，请稍后再试' });
        return true;
      }
      const body = await readJsonBody(req, MAX_JSON_BODY);
      const member = await getMemberFromReq(req);
      const memberId = member ? member.id : 0;
      const memberVerified = (member && member.huya_uid) ? 1 : 0;
      const slug = safeStr(body.star_slug, 32).toLowerCase();
      const kindRaw = safeStr(body.kind, 20);
      const kind = ['wallpaper', 'sticker', 'fanart'].includes(kindRaw) ? kindRaw : 'wallpaper';
      const title = safeStr(body.title, 60);
      const aspectRaw = safeStr(body.aspect, 16);
      const aspect = ['desktop', 'mobile', 'square'].includes(aspectRaw) ? aspectRaw : (kind === 'sticker' ? 'square' : 'desktop');
      const tags = safeStr(body.tags, 60);
      const authorNick = memberVerified === 1
        ? safeStr(member.huya_nick || member.display_name || member.username, 24)
        : (safeStr(body.author_nick || '水友投稿', 24) || '水友投稿');
      const sourceUrl = safeHttpUrl(body.source_url);
      if (!STAR_BY_SLUG.has(slug)) { sendJson(res, 400, { error: '无效的主播星球' }); return true; }
      if (!title) { sendJson(res, 400, { error: '请给作品起个名字' }); return true; }
      const safeCheck = checkSubmissionSafety([title, tags, authorNick], { allowUrl: false });
      if (!safeCheck.ok) { sendJson(res, 400, { error: safeCheck.error }); return true; }
      let imageUrl = '';
      if (body.image_data) {
        const up = saveUploadedImage(body.image_data);
        if (up.error) { sendJson(res, 400, { error: up.error }); return true; }
        imageUrl = up.url;
      } else {
        imageUrl = safeImageUrl(body.image_url);
      }
      if (!imageUrl) { sendJson(res, 400, { error: '请上传图片文件' }); return true; }
      const info = await insertSubmission(db, slug, memberId, 'submit', `
        INSERT INTO gallery_items (star_slug, kind, title, image_url, aspect, tags, author_nick, source_url, status, ip_hash, member_id, member_verified, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?, ?, ?, ?) RETURNING id
      `, slug, kind, title, imageUrl, aspect, tags, authorNick, sourceUrl, ipHash, memberId, memberVerified, Date.now());
      invalidateHomeCache();
      sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid), status: 'approved', member_verified: memberVerified, message: '图片投稿成功，已立刻公开展示！' });
      return true;
    }

    const ml = pathname.match(/^\/api\/cosmos\/wall\/(\d+)\/like$/);
    if (ml && req.method === 'POST') {
      res.setHeader('Cache-Control', 'private, no-store');
      if (!checkRateLimit(ip, 'cosmos_like', 40, 60 * 1000)) {
        sendJson(res, 429, { error: 'too many likes' }, { 'Cache-Control': 'private, no-store' });
        return true;
      }
      if (!verifySameOriginPost(req, res, sendJson)) return true;
      const { ban } = await checkIpBanned(ip);
      if (ban) {
        sendJson(res, 403, { error: '当前网络已被临时限制操作' }, { 'Cache-Control': 'private, no-store' });
        return true;
      }
      const id = Number(ml[1]);
      if (!Number.isSafeInteger(id) || id <= 0) {
        sendJson(res, 404, { error: '留言不存在' }, { 'Cache-Control': 'private, no-store' });
        return true;
      }
      const [note, member] = await Promise.all([
        db.qGet("SELECT id, star_slug, likes FROM wall_notes WHERE id = ? AND status = 'approved'", id),
        getMemberFromReq(req),
      ]);
      if (!note) {
        sendJson(res, 404, { error: '留言不存在' }, { 'Cache-Control': 'private, no-store' });
        return true;
      }
      if (member && member.id > 0) {
        const nowMs = Date.now();
        const result = await db.withTx(async (tx) => {
          const ins = await tx.qGet(
            `INSERT INTO star_votes (star_slug, target_key, voter_key, vote, updated_at)
             VALUES (?, ?, ?, 'up', ?)
             ON CONFLICT (star_slug, target_key, voter_key) DO NOTHING
             RETURNING 1 AS inserted`,
            note.star_slug, `wall:${id}`, `m:${member.id}`, nowMs
          );
          if (!ins) {
            const cur = await tx.qGet("SELECT likes FROM wall_notes WHERE id = ? AND status = 'approved'", id);
            if (!cur) return { missing: true };
            return { missing: false, already: true, likes: Math.max(0, Number(cur.likes) || 0) };
          }
          const upd = await tx.qGet(
            "UPDATE wall_notes SET likes = likes + 1 WHERE id = ? AND status = 'approved' RETURNING likes",
            id
          );
          if (!upd) {
            await tx.qRun(
              'DELETE FROM star_votes WHERE star_slug = ? AND target_key = ? AND voter_key = ?',
              note.star_slug, `wall:${id}`, `m:${member.id}`
            );
            return { missing: true };
          }
          return { missing: false, already: false, likes: Math.max(0, Number(upd.likes) || 0) };
        });
        if (result.missing) {
          sendJson(res, 404, { error: '留言不存在' }, { 'Cache-Control': 'private, no-store' });
          return true;
        }
        if (!result.already) {
          invalidateStarEngagement(note.star_slug);
        }
        sendJson(res, 200, { ok: true, likes: result.likes, liked: true, already: result.already }, { 'Cache-Control': 'private, no-store' });
        return true;
      }
      const upd = await db.qGet(
        "UPDATE wall_notes SET likes = likes + 1 WHERE id = ? AND status = 'approved' RETURNING likes",
        id
      );
      if (!upd) {
        sendJson(res, 404, { error: '留言不存在' }, { 'Cache-Control': 'private, no-store' });
        return true;
      }
      invalidateStarEngagement(note.star_slug);
      sendJson(res, 200, { ok: true, likes: Math.max(0, Number(upd.likes) || 0), liked: true, already: false }, { 'Cache-Control': 'private, no-store' });
      return true;
    }

    const md = pathname.match(/^\/api\/cosmos\/gallery\/(\d+)\/(download|like)$/);
    if (md && req.method === 'POST') {
      if (!checkRateLimit(ip, 'cosmos_like', 60, 60 * 1000)) {
        sendJson(res, 429, { error: 'too many requests' });
        return true;
      }
      if (!verifySameOriginPost(req, res, sendJson)) return true;
      const id = Number(md[1]);
      const col = md[2] === 'download' ? 'downloads' : 'likes';
      await db.qRun(`UPDATE gallery_items SET ${col} = ${col} + 1 WHERE id = ? AND status = 'approved'`, id);
      const r = await db.qGet('SELECT * FROM gallery_items WHERE id = ?', id);
      const value = Number(r && (r[col] ?? r.v)) || 0;
      invalidateStarEngagement(r && r.star_slug ? r.star_slug : '');
      sendJson(res, 200, { ok: true, value });
      return true;
    }

    // ===== 管理员认证接口 =====
    if (pathname === '/api/admin/login' && req.method === 'POST') {
      if (!checkRateLimit(ip, 'admin_login', 12, 10 * 60 * 1000)) {
        sendJson(res, 429, { error: '登录尝试过多，请 10 分钟后再试' });
        return true;
      }
      const body = await readJsonBody(req, 16 * 1024);
      const username = safeStr(body.username, 32);
      const password = String(body.password || '');
      const user = await db.qGet('SELECT * FROM admin_users WHERE username = ?', username);
      if (!user || Number(user.disabled) || !(await verifyPassword(password, user.password_hash))) {
        sendJson(res, 401, { error: '账号或密码错误' });
        return true;
      }
      const token = crypto.randomBytes(32).toString('hex');
      const nowMs = Date.now();
      await db.qRun('INSERT INTO admin_sessions (token, admin_id, expires_at, created_at) VALUES (?, ?, ?, ?)', token, user.id, nowMs + SESSION_TTL_MS, nowMs);
      await db.qRun('UPDATE admin_users SET last_login_at = ? WHERE id = ?', nowMs, user.id);
      await db.qRun('DELETE FROM admin_sessions WHERE expires_at < ?', nowMs);
      const cookie = buildCookie('nn_admin_sid', token, Math.floor(SESSION_TTL_MS / 1000), req);
      sendJson(res, 200, {
        ok: true,
        admin: {
          id: Number(user.id),
          username: user.username,
          display_name: user.display_name,
          role: user.role,
          allowed_stars: safeJsonParse(user.allowed_stars, []),
        },
      }, { 'Set-Cookie': cookie });
      return true;
    }

    if (pathname === '/api/admin/logout' && req.method === 'POST') {
      const admin = await getAdminFromReq(req);
      if (admin) {
        await db.qRun('DELETE FROM admin_sessions WHERE token = ?', admin.token);
        evictSessionToken('a', admin.token);
      }
      sendJson(res, 200, { ok: true }, { 'Set-Cookie': buildCookie('nn_admin_sid', '', 0, req) });
      return true;
    }

    if (pathname === '/api/admin/me' && req.method === 'GET') {
      const admin = await getAdminFromReq(req);
      if (!admin) { sendJson(res, 401, { error: '未登录' }); return true; }
      const stars = (await db.qAll('SELECT slug, room_id, name, badge_name, is_core, theme_key, accent_color FROM star_profiles WHERE is_core = 0 ORDER BY orbit_tier ASC, orbit_angle ASC'))
        .filter((s) => canManageStar(admin, s.slug))
        .map((s) => ({ ...s, is_core: false, avatar_proxy: `/api/room-avatar/${encodeURIComponent(s.room_id)}` }));
      sendJson(res, 200, {
        admin: {
          id: admin.id,
          username: admin.username,
          display_name: admin.display_name,
          role: admin.role,
          allowed_stars: admin.allowed_stars,
        },
        manageable_stars: stars,
      });
      return true;
    }

    // 以下全部需要管理员登录态
    const admin = await getAdminFromReq(req);
    if (!admin) {
      sendJson(res, 401, { error: '请先登录管理员账号' });
      return true;
    }

    // ===== 牛币运营后台：仅总站长可查看与调整，所有调整必须带幂等请求号 =====
    if (pathname === '/api/admin/coins/overview' && req.method === 'GET') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可管理牛币账本' }); return true; }
      const [summary, top, recent] = await Promise.all([
        db.qGet(`
          SELECT COUNT(*) AS wallet_count, COALESCE(SUM(balance),0) AS total_balance,
                 COALESCE(SUM(total_earned),0) AS total_earned,
                 COALESCE(SUM(total_spent),0) AS total_spent
          FROM member_wallets
        `),
        db.qAll(`
          SELECT u.id, u.username, u.display_name, w.balance, w.total_earned, w.total_spent
          FROM member_wallets w JOIN member_users u ON u.id = w.member_id
          WHERE u.disabled = 0 ORDER BY w.balance DESC, w.total_earned DESC LIMIT 10
        `),
        db.qAll(`
          SELECT t.id, t.member_id, u.username, u.display_name, t.delta, t.balance_after,
                 t.kind, t.title, t.created_at
          FROM member_wallet_transactions t JOIN member_users u ON u.id = t.member_id
          ORDER BY t.id DESC LIMIT 20
        `),
      ]);
      sendJson(res, 200, {
        summary: {
          wallet_count: Number(summary && summary.wallet_count) || 0,
          total_balance: Number(summary && summary.total_balance) || 0,
          total_earned: Number(summary && summary.total_earned) || 0,
          total_spent: Number(summary && summary.total_spent) || 0,
        },
        top: top.map(r => ({ member_id: Number(r.id), username: r.username, display_name: r.display_name,
          balance: Number(r.balance) || 0, total_earned: Number(r.total_earned) || 0, total_spent: Number(r.total_spent) || 0 })),
        recent: recent.map(r => ({ ...r, member_id: Number(r.member_id), delta: Number(r.delta),
          balance_after: Number(r.balance_after), created_at: Number(r.created_at) })),
      });
      return true;
    }

    if (pathname === '/api/admin/coins/adjust' && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可调整牛币' }); return true; }
      if (!checkRateLimit('admin:' + admin.id, 'coin_adjust', 30, 60 * 60 * 1000)) {
        sendJson(res, 429, { error: '牛币调整操作过于频繁，请稍后再试' }); return true;
      }
      const body = await readJsonBody(req, 8 * 1024);
      const memberId = Number(body.member_id);
      const delta = Number(body.delta);
      const reason = safeStr(body.reason, 80);
      const requestId = String(body.request_id || '').trim();
      if (!Number.isSafeInteger(memberId) || memberId <= 0 ||
          !Number.isSafeInteger(delta) || delta === 0 || Math.abs(delta) > 100000 ||
          !reason || !/^[a-zA-Z0-9_-]{12,80}$/.test(requestId)) {
        sendJson(res, 400, { error: '请填写有效会员、非零整数牛币数量（最多 100000）、原因和唯一请求编号' }); return true;
      }
      const target = await db.qGet('SELECT id, username FROM member_users WHERE id = ? AND disabled = 0', memberId);
      if (!target) { sendJson(res, 404, { error: '会员不存在或已停用' }); return true; }
      const nowMs = Date.now();
      const result = await db.withTx(async tx => {
        const ref = 'admin-adjust:' + requestId;
        await tx.qRun('INSERT INTO member_wallets (member_id, balance, total_earned, total_spent, updated_at) VALUES (?, 0, 0, 0, ?) ON CONFLICT (member_id) DO NOTHING', memberId, nowMs);
        const wallet = await tx.qGet('SELECT balance FROM member_wallets WHERE member_id = ? FOR UPDATE', memberId);
        // 先锁会员钱包再查幂等键，避免并发重复请求同时通过预检查。
        const duplicate = await tx.qGet('SELECT id FROM member_wallet_transactions WHERE member_id = ? AND reference_key = ?', memberId, ref);
        const before = Number(wallet && wallet.balance) || 0;
        if (duplicate) return { duplicate: true, balance: before };
        const after = before + delta;
        if (after < 0) return { error: '扣除失败：会员牛币余额不足', status: 400, balance: before };
        await tx.qRun(`
          UPDATE member_wallets SET balance = ?, total_earned = total_earned + ?,
            total_spent = total_spent + ?, updated_at = ? WHERE member_id = ?
        `, after, Math.max(delta, 0), Math.max(-delta, 0), nowMs, memberId);
        await tx.qRun(`
          INSERT INTO member_wallet_transactions
            (member_id, delta, balance_after, kind, title, reference_key, created_at)
          VALUES (?, ?, ?, 'admin_adjust', ?, ?, ?)
        `, memberId, delta, after, '管理员调整：' + reason, ref, nowMs);
        // 将审计记录与钱包变更放在同一事务中，确保账本调整不会无审计落库。
        await tx.qRun(`
          INSERT INTO audit_logs
            (admin_id, admin_name, action, target_type, target_id, detail, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `, admin.id, admin.display_name || admin.username, 'adjust_member_coins',
          'member_user', String(memberId),
          safeStr(target.username + ': delta=' + delta + ', reason=' + reason + ', request=' + requestId, 240),
          nowMs);
        return { balance: after, previous_balance: before };
      });
      if (result.error) { sendJson(res, result.status || 400, result); return true; }
      if (!result.duplicate) coinLbCache.clear();
      sendJson(res, 200, { ok: true, duplicate: Boolean(result.duplicate), member_id: memberId,
        delta: result.duplicate ? 0 : delta, balance: result.balance, message: result.duplicate ? '该请求已处理，未重复记账' : '牛币调整成功' });
      return true;
    }

    const songCreate = pathname.match(/^\/api\/admin\/star\/([a-z0-9_-]+)\/songs$/i);
    if (songCreate && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可上传歌曲' }); return true; }
      const slug = songCreate[1].toLowerCase();
      if (!STAR_BY_SLUG.has(slug)) { sendJson(res, 404, { error: 'star not found' }); return true; }
      if (!checkRateLimit('admin:' + admin.id, 'song_upload', 10, 10 * 60 * 1000)) {
        sendJson(res, 429, { error: '歌曲上传过于频繁，请稍后再试' });
        return true;
      }
      const title = safeStr(url.searchParams.get('title'), 80);
      const artist = safeStr(url.searchParams.get('artist'), 60);
      const displayDate = safeStr(url.searchParams.get('date'), 20);
      if (!title) { sendJson(res, 400, { error: '请填写歌曲标题' }); return true; }
      const ct = String(req.headers['content-type'] || '').toLowerCase();
      if (!ct.includes('audio/mpeg') && !ct.includes('audio/mp3')) {
        sendJson(res, 400, { error: '请使用 MP3 二进制流上传（上限 8MB）' });
        return true;
      }
      const up = await streamUploadedAudio(req, MAX_AUDIO_BYTES);
      if (up.error) { sendJson(res, 400, { error: up.error }); return true; }
      const now = Date.now();
      const created = await db.withTx(async (tx) => {
        const existing = await tx.qGet('SELECT COUNT(*) AS c FROM daily_songs WHERE star_slug = ?', slug);
        const active = Number(existing && existing.c) > 0 ? 0 : 1;
        const row = await tx.qRun(`
          INSERT INTO daily_songs (star_slug, title, artist, display_date, audio_url, active, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id
        `, slug, title, artist, displayDate, up.url, active, now, now);
        return { id: Number(row.lastInsertRowid), active };
      });
      invalidateSongsCache(slug);
      await addAudit(admin, 'create_song', 'daily_song', created.id, `${slug}:${title}`);
      sendJson(res, 201, { ok: true, id: created.id, active: created.active, audio_url: up.url, bytes: up.bytes });
      return true;
    }

    const songActive = pathname.match(/^\/api\/admin\/star\/([a-z0-9_-]+)\/songs\/(\d+)\/active$/i);
    if (songActive && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可切换今日歌曲' }); return true; }
      const slug = songActive[1].toLowerCase();
      const id = Number(songActive[2]);
      if (!STAR_BY_SLUG.has(slug)) { sendJson(res, 404, { error: 'star not found' }); return true; }
      const row = await db.qGet('SELECT id FROM daily_songs WHERE id = ? AND star_slug = ?', id, slug);
      if (!row) { sendJson(res, 404, { error: '歌曲不存在' }); return true; }
      await db.withTx(async (tx) => {
        await tx.qRun('UPDATE daily_songs SET active = 0, updated_at = ? WHERE star_slug = ?', Date.now(), slug);
        await tx.qRun('UPDATE daily_songs SET active = 1, updated_at = ? WHERE id = ? AND star_slug = ?', Date.now(), id, slug);
      });
      invalidateSongsCache(slug);
      await addAudit(admin, 'activate_song', 'daily_song', id, slug);
      sendJson(res, 200, { ok: true, id });
      return true;
    }

    const songDelete = pathname.match(/^\/api\/admin\/star\/([a-z0-9_-]+)\/songs\/(\d+)$/i);
    if (songDelete && req.method === 'DELETE') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可删除歌曲' }); return true; }
      const slug = songDelete[1].toLowerCase();
      const id = Number(songDelete[2]);
      if (!STAR_BY_SLUG.has(slug)) { sendJson(res, 404, { error: 'star not found' }); return true; }
      const row = await db.qGet('SELECT audio_url FROM daily_songs WHERE id = ? AND star_slug = ?', id, slug);
      if (!row) { sendJson(res, 404, { error: '歌曲不存在' }); return true; }
      await db.qRun('DELETE FROM daily_songs WHERE id = ? AND star_slug = ?', id, slug);
      const fileName = String(row.audio_url || '').replace(/^\/uploads\//, '');
      if (/^[a-z0-9_-]+\.mp3$/i.test(fileName)) {
        try { fs.unlinkSync(path.join(uploadsDir, fileName)); } catch {}
      }
      const next = await db.qGet('SELECT id FROM daily_songs WHERE star_slug = ? ORDER BY created_at DESC LIMIT 1', slug);
      if (next) await db.qRun('UPDATE daily_songs SET active = 1, updated_at = ? WHERE id = ?', Date.now(), next.id);
      invalidateSongsCache(slug);
      await addAudit(admin, 'delete_song', 'daily_song', id, slug);
      sendJson(res, 200, { ok: true, id });
      return true;
    }

    // 上传图片（管理员直传）
    if (pathname === '/api/admin/upload' && req.method === 'POST') {
      const body = await readJsonBody(req, MAX_JSON_BODY);
      const up = saveUploadedImage(body.image_data);
      if (up.error) { sendJson(res, 400, { error: up.error }); return true; }
      sendJson(res, 201, { ok: true, url: up.url, bytes: up.bytes });
      return true;
    }

    // 投稿巡检与收件箱（支持待审核历史稿件 + 最新自动上架巡检流 + 已下架恢复；分批查询 + SQL 聚合避免全表拉取）
    if (pathname === '/api/admin/pending' && req.method === 'GET') {
      const filt = (rows) => rows.filter((r) => canManageStar(admin, r.star_slug));
      const [pNotes, pMemes, pClips, pGal] = await Promise.all([
        db.qAll("SELECT * FROM wall_notes WHERE status = 'pending' ORDER BY created_at DESC LIMIT 100"),
        db.qAll("SELECT * FROM memes WHERE status = 'pending' ORDER BY created_at DESC LIMIT 100"),
        db.qAll("SELECT * FROM clips WHERE status = 'pending' ORDER BY created_at DESC LIMIT 100"),
        db.qAll("SELECT * FROM gallery_items WHERE status = 'pending' ORDER BY created_at DESC LIMIT 100"),
      ]);
      const [rNotes, rGal, rMemes, rClips] = await Promise.all([
        db.qAll("SELECT * FROM wall_notes WHERE status = 'approved' ORDER BY created_at DESC LIMIT 40"),
        db.qAll("SELECT * FROM gallery_items WHERE status = 'approved' ORDER BY created_at DESC LIMIT 40"),
        db.qAll("SELECT * FROM memes WHERE status = 'approved' ORDER BY created_at DESC LIMIT 30"),
        db.qAll("SELECT * FROM clips WHERE status = 'approved' AND COALESCE(source, '') != 'bili_auto' ORDER BY created_at DESC LIMIT 30"),
      ]);
      const [tNotes, tGal, tMemes, tClips] = await Promise.all([
        db.qAll("SELECT * FROM wall_notes WHERE status = 'rejected' ORDER BY created_at DESC LIMIT 20"),
        db.qAll("SELECT * FROM gallery_items WHERE status = 'rejected' ORDER BY created_at DESC LIMIT 20"),
        db.qAll("SELECT * FROM memes WHERE status = 'rejected' ORDER BY created_at DESC LIMIT 20"),
        db.qAll("SELECT * FROM clips WHERE status = 'rejected' ORDER BY created_at DESC LIMIT 20"),
      ]);
      const [aNotes, aMemes, aClips, aGal] = await Promise.all([
        db.qAll("SELECT star_slug, COUNT(*)::int AS c FROM wall_notes WHERE status = 'approved' GROUP BY star_slug"),
        db.qAll("SELECT star_slug, COUNT(*)::int AS c FROM memes WHERE status = 'approved' GROUP BY star_slug"),
        db.qAll("SELECT star_slug, COUNT(*)::int AS c FROM clips WHERE status = 'approved' GROUP BY star_slug"),
        db.qAll("SELECT star_slug, COUNT(*)::int AS c FROM gallery_items WHERE status = 'approved' GROUP BY star_slug"),
      ]);
      const notes = filt(pNotes);
      const memes = filt(pMemes);
      const clips = filt(pClips);
      const gallery = filt(pGal);
      const tagType = (rows, t) => rows.map((r) => ({ ...r, _type: t }));
      const recent = [
        ...tagType(filt(rNotes), 'wall'),
        ...tagType(filt(rGal), 'gallery'),
        ...tagType(filt(rMemes), 'meme'),
        ...tagType(filt(rClips), 'clip'),
      ].sort((a, b) => (Number(b.created_at) || 0) - (Number(a.created_at) || 0)).slice(0, 60);

      const takedowns = [
        ...tagType(filt(tNotes), 'wall'),
        ...tagType(filt(tGal), 'gallery'),
        ...tagType(filt(tMemes), 'meme'),
        ...tagType(filt(tClips), 'clip'),
      ].sort((a, b) => (Number(b.created_at) || 0) - (Number(a.created_at) || 0)).slice(0, 30);

      const sumManaged = (rows) => filt(rows).reduce((acc, r) => acc + (Number(r.c) || 0), 0);
      const approvedCount = sumManaged(aNotes) + sumManaged(aMemes) + sumManaged(aClips) + sumManaged(aGal);
      const [activeBans, hiddenUids, biliSync] = await Promise.all([
        admin.role === 'super_admin'
          ? db.qAll('SELECT ip_hash, reason, banned_by, expires_at, created_at FROM banned_ips WHERE expires_at > ? ORDER BY created_at DESC LIMIT 40', Date.now())
          : Promise.resolve([]),
        admin.role === 'super_admin'
          ? db.qAll('SELECT uid, nick, reason, added_by, created_at FROM hidden_uids ORDER BY created_at DESC LIMIT 100')
          : Promise.resolve([]),
        getBiliSyncMeta(),
      ]);
      sendJson(res, 200, {
        total: notes.length + memes.length + clips.length + gallery.length,
        approved_total: approvedCount,
        takedown_total: takedowns.length,
        notes, memes, clips, gallery,
        recent,
        takedowns,
        active_bans: activeBans,
        hidden_uids: hiddenUids,
        bili_sync: biliSync,
      });
      return true;
    }

    // 总站长专属：隐私屏蔽名单（全站隐藏指定水友 UID 的弹幕检索、个人档案与欧非榜展示）
    if (pathname === '/api/admin/privacy/hidden-uids' && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可管理隐私屏蔽名单' }); return true; }
      const body = await readJsonBody(req, 16 * 1024);
      const uid = safeStr(body.uid, 32).replace(/[^\d]/g, '');
      const reason = safeStr(body.reason || '本人隐私隐藏申请', 100) || '本人隐私隐藏申请';
      if (!uid) { sendJson(res, 400, { error: '请输入有效的虎牙数字 UID' }); return true; }
      const uRow = await db.qGet('SELECT nick FROM users WHERE uid = ?', uid);
      const nick = safeStr(body.nick || (uRow && uRow.nick) || '', 32);
      await db.qRun(`
        INSERT INTO hidden_uids (uid, nick, reason, added_by, created_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (uid) DO UPDATE SET nick = EXCLUDED.nick, reason = EXCLUDED.reason, added_by = EXCLUDED.added_by, created_at = EXCLUDED.created_at
      `, uid, nick, reason, admin.display_name || admin.username, Date.now());
      invalidatePrivacyState({ clearHome: true, bumpEpoch: true });
      await addAudit(admin, 'hide_uid', 'privacy', uid, `${nick || uid}: ${reason}`);
      sendJson(res, 200, { ok: true, uid, nick });
      return true;
    }

    if (pathname === '/api/admin/privacy/hidden-uids/remove' && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可管理隐私屏蔽名单' }); return true; }
      const body = await readJsonBody(req, 16 * 1024);
      const uid = safeStr(body.uid, 32).replace(/[^\d]/g, '');
      if (!uid) { sendJson(res, 400, { error: 'uid required' }); return true; }
      await db.qRun('DELETE FROM hidden_uids WHERE uid = ?', uid);
      invalidatePrivacyState({ clearHome: true, bumpEpoch: true });
      await addAudit(admin, 'unhide_uid', 'privacy', uid, '取消隐私隐藏');
      sendJson(res, 200, { ok: true });
      return true;
    }

    // 总站长专属：考题纠错反馈查看与状态处理
    if (pathname === '/api/admin/exam/reports' && req.method === 'GET') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可查看考题纠错反馈' }); return true; }
      const rawStatus = String(url.searchParams.get('status') || 'open').trim().toLowerCase();
      const filterStatus = rawStatus === 'resolved' || rawStatus === 'all' ? rawStatus : 'open';
      const [items, counts] = await Promise.all([
        filterStatus === 'all'
          ? db.qAll('SELECT id, question_id, level, attempt_id, member_id, reporter_nick, reason, status, created_at, resolved_at, resolved_by FROM exam_question_reports ORDER BY created_at DESC LIMIT 100')
          : db.qAll('SELECT id, question_id, level, attempt_id, member_id, reporter_nick, reason, status, created_at, resolved_at, resolved_by FROM exam_question_reports WHERE status = ? ORDER BY created_at DESC LIMIT 100', filterStatus),
        db.qGet("SELECT COUNT(*) FILTER (WHERE status = 'open')::int AS open_count, COUNT(*)::int AS total_count FROM exam_question_reports"),
      ]);
      sendJson(res, 200, {
        status: filterStatus,
        open_count: Number(counts?.open_count || 0),
        total_count: Number(counts?.total_count || 0),
        items: items || [],
      });
      return true;
    }

    const examReportMatch = pathname.match(/^\/api\/admin\/exam\/reports\/(\d+)$/);
    if (examReportMatch && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可处理考题纠错反馈' }); return true; }
      const reportId = Number(examReportMatch[1]);
      const body = await readJsonBody(req, 4 * 1024);
      const action = String(body.action || '').trim().toLowerCase();
      if (!['resolve', 'reopen', 'delete'].includes(action)) {
        sendJson(res, 400, { error: '不支持的操作类型' });
        return true;
      }
      const existing = await db.qGet('SELECT id, question_id, status FROM exam_question_reports WHERE id = ?', reportId);
      if (!existing) { sendJson(res, 404, { error: '纠错记录不存在' }); return true; }
      const now = Date.now();
      if (action === 'delete') {
        await db.qRun('DELETE FROM exam_question_reports WHERE id = ?', reportId);
      } else if (action === 'resolve') {
        await db.qRun(
          "UPDATE exam_question_reports SET status = 'resolved', resolved_at = ?, resolved_by = ? WHERE id = ?",
          now, admin.username, reportId
        );
      } else {
        await db.qRun(
          "UPDATE exam_question_reports SET status = 'open', resolved_at = 0, resolved_by = '' WHERE id = ?",
          reportId
        );
      }
      await addAudit(admin, `exam_report_${action}`, 'exam_question_reports', reportId, `${existing.question_id}`);
      sendJson(res, 200, { ok: true });
      return true;
    }

    // 总站长专属：全站顶部公告栏（首页 / 与数据中心 /data 同步展示）
    if (pathname === '/api/admin/site-notice' && req.method === 'GET') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可查看全站公告设置' }); return true; }
      const notice = await getSiteNotice();
      sendJson(res, 200, { notice });
      return true;
    }

    if (pathname === '/api/admin/site-notice' && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可修改全站公告' }); return true; }
      const body = await readJsonBody(req, 16 * 1024);
      const rawTone = String(body.tone || 'info').trim();
      if (!SITE_NOTICE_TONES.has(rawTone)) {
        sendJson(res, 400, { error: '无效的公告样式，仅支持 info、warn 或 alert' });
        return true;
      }
      const rawLink = String(body.link ?? '').trim();
      const cleanLink = sanitizeNoticeLink(rawLink);
      if (rawLink && !cleanLink) {
        sendJson(res, 400, { error: '跳转链接仅支持站内路径（/ 或 #）或 http(s):// 链接' });
        return true;
      }
      const text = safeStr(body.text, 240);
      const enabled = Boolean(body.enabled);
      if (enabled && !text) {
        sendJson(res, 400, { error: '开启公告时请填写公告正文' });
        return true;
      }
      const next = normalizeSiteNotice({
        enabled,
        tone: rawTone,
        tag: safeStr(body.tag, 20) || '全站公告',
        text,
        link: cleanLink,
        link_text: safeStr(body.link_text, 24),
        dismissible: body.dismissible !== false,
        updated_at: Date.now(),
        updated_by: admin.display_name || admin.username || 'admin',
      });
      await db.qRun(
        "INSERT INTO meta (key, value) VALUES ('site_notice', ?) ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value",
        JSON.stringify(next)
      );
      await addAudit(
        admin,
        'update_site_notice',
        'site',
        'site_notice',
        `${next.enabled ? 'on' : 'off'}|${next.tone}|${next.tag}:${next.text.slice(0, 80)}`
      );
      invalidateHomeCache();
      sendJson(res, 200, { ok: true, notice: next });
      return true;
    }

    // 总站长专属：全站流水隐私策略切换（admin_only ↔ bound_members）
    if (pathname === '/api/admin/privacy/policy' && req.method === 'GET') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可查看全站隐私策略' }); return true; }
      const [policy, statsRow] = await Promise.all([
        getRevenuePolicy(),
        db.qGet(`
          SELECT COUNT(*) AS total_members,
                 SUM(CASE WHEN huya_uid IS NOT NULL THEN 1 ELSE 0 END) AS bound_members,
                 SUM(CASE WHEN huya_uid IS NOT NULL AND profile_public = 1 AND disabled = 0 THEN 1 ELSE 0 END) AS public_profiles,
                 SUM(CASE WHEN disabled = 1 THEN 1 ELSE 0 END) AS disabled_members
          FROM member_users
        `),
      ]);
      sendJson(res, 200, {
        policy,
        stats: {
          total_members: Number(statsRow && statsRow.total_members) || 0,
          bound_members: Number(statsRow && statsRow.bound_members) || 0,
          public_profiles: Number(statsRow && statsRow.public_profiles) || 0,
          disabled_members: Number(statsRow && statsRow.disabled_members) || 0,
        },
      });
      return true;
    }

    if (pathname === '/api/admin/privacy/policy' && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可修改全站隐私策略' }); return true; }
      const body = await readJsonBody(req, 16 * 1024);
      const policy = String(body.policy || '');
      if (policy !== 'admin_only' && policy !== 'bound_members') {
        sendJson(res, 400, { error: '无效的策略值，仅支持 admin_only 或 bound_members' });
        return true;
      }
      await db.qRun(
        "INSERT INTO meta (key, value) VALUES ('privacy_revenue_policy', ?) ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value",
        policy
      );
      await addAudit(admin, 'update_privacy_policy', 'privacy', 'revenue_policy', policy);
      invalidatePrivacyState({ clearHome: true, bumpEpoch: true });
      sendJson(res, 200, { ok: true, policy });
      return true;
    }

    // 总站长专属：水友账号巡检与管理
    if (pathname === '/api/admin/members' && req.method === 'GET') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可查看水友账号列表' }); return true; }
      const q = safeStr(url.searchParams.get('q') || '', 40);
      const bound = String(url.searchParams.get('bound') || 'all');
      const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
      const limit = 30;
      const offset = (page - 1) * limit;

      const where = [];
      const params = [];
      if (bound === 'yes') where.push('huya_uid IS NOT NULL');
      else if (bound === 'no') where.push('huya_uid IS NULL');
      if (q) {
        const like = `%${q}%`;
        where.push('(username ILIKE ? OR display_name ILIKE ? OR huya_uid ILIKE ? OR huya_nick ILIKE ?)');
        params.push(like, like, like, like);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const [statsRow, totalRow, rows] = await Promise.all([
        db.qGet(`
          SELECT COUNT(*) AS total_members,
                 SUM(CASE WHEN huya_uid IS NOT NULL THEN 1 ELSE 0 END) AS bound_members,
                 SUM(CASE WHEN huya_uid IS NOT NULL AND profile_public = 1 AND disabled = 0 THEN 1 ELSE 0 END) AS public_profiles,
                 SUM(CASE WHEN disabled = 1 THEN 1 ELSE 0 END) AS disabled_members
          FROM member_users
        `),
        db.qGet(`SELECT COUNT(*) AS c FROM member_users ${whereSql}`, ...params),
        db.qAll(
          `SELECT id, username, display_name, huya_uid, huya_nick, huya_avatar, bound_at,
                  leaderboard_visibility, profile_public, disabled, created_at, last_login_at, updated_at
           FROM member_users ${whereSql}
           ORDER BY created_at DESC LIMIT ? OFFSET ?`,
          ...params, limit, offset
        ),
      ]);
      const total = Number(totalRow && totalRow.c) || 0;
      sendJson(res, 200, {
        stats: {
          total_members: Number(statsRow && statsRow.total_members) || 0,
          bound_members: Number(statsRow && statsRow.bound_members) || 0,
          public_profiles: Number(statsRow && statsRow.public_profiles) || 0,
          disabled_members: Number(statsRow && statsRow.disabled_members) || 0,
        },
        items: rows.map((r) => ({ ...sanitizeMember(r), disabled: Number(r.disabled) === 1 })),
        pagination: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) },
      });
      return true;
    }

    const mam = pathname.match(/^\/api\/admin\/members\/(\d+)$/);
    if (mam && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可管理水友账号' }); return true; }
      const targetId = Number(mam[1]);
      const target = await db.qGet('SELECT * FROM member_users WHERE id = ?', targetId);
      if (!target) { sendJson(res, 404, { error: '水友账号不存在' }); return true; }
      const body = await readJsonBody(req, 16 * 1024);
      const nowMs = Date.now();
      const details = [];
      let nextDisabled = Number(target.disabled) === 1 ? 1 : 0;
      let forceUnbind = Boolean(body.force_unbind_huya);

      if (typeof body.disabled === 'boolean') {
        nextDisabled = body.disabled ? 1 : 0;
        if (nextDisabled === 0 && target.huya_uid && !forceUnbind) {
          const conflict = await db.qGet(
            'SELECT id, username FROM member_users WHERE huya_uid = ? AND disabled = 0 AND id <> ? LIMIT 1',
            String(target.huya_uid), targetId
          );
          if (conflict) {
            sendJson(res, 409, { error: `该账号绑定的虎牙 UID 已被「${conflict.username}」占用，请先强制解绑后再启用` });
            return true;
          }
        }
        details.push(nextDisabled ? 'disable' : 'enable');
      }

      if (forceUnbind) {
        details.push(`force_unbind:${target.huya_uid || 'none'}`);
      }

      let updated;
      try {
        updated = await db.qGet(
          forceUnbind
            ? `UPDATE member_users
               SET disabled = ?, huya_uid = NULL, huya_nick = '', huya_avatar = '', bound_at = 0,
                   leaderboard_visibility = 'anonymous', profile_public = 0, updated_at = ?
               WHERE id = ?
               RETURNING id, username, display_name, huya_uid, huya_nick, huya_avatar, bound_at,
                         leaderboard_visibility, profile_public, disabled, created_at, last_login_at, updated_at`
            : `UPDATE member_users
               SET disabled = ?, updated_at = ?
               WHERE id = ?
               RETURNING id, username, display_name, huya_uid, huya_nick, huya_avatar, bound_at,
                         leaderboard_visibility, profile_public, disabled, created_at, last_login_at, updated_at`,
          nextDisabled, nowMs, targetId
        );
      } catch (e) {
        if (e && e.code === '23505') {
          sendJson(res, 409, { error: '该虎牙 UID 已被其他启用中的水友账号绑定' });
          return true;
        }
        throw e;
      }

      if (nextDisabled === 1) {
        await db.qRun('DELETE FROM member_sessions WHERE member_id = ?', targetId);
      }
      evictSessionsByUser('m', targetId);
      await addAudit(admin, 'update_member', 'member_user', targetId, `${target.username}: ${details.join(',') || 'noop'}`);
      invalidatePrivacyState({ clearHome: true });
      sendJson(res, 200, { ok: true, member: { ...sanitizeMember(updated), disabled: Number(updated.disabled) === 1 } });
      return true;
    }

    // 总站长专属：解封 IP / 手动清理全站孤儿上传文件
    if (pathname === '/api/admin/bans/unban' && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可解封 IP' }); return true; }
      const body = await readJsonBody(req, 16 * 1024);
      const ipHash = safeStr(body.ip_hash, 32);
      if (!ipHash) { sendJson(res, 400, { error: 'ip_hash required' }); return true; }
      await db.qRun('DELETE FROM banned_ips WHERE ip_hash = ?', ipHash);
      await addAudit(admin, 'unban_ip', 'ip', ipHash, '提前解封');
      sendJson(res, 200, { ok: true });
      return true;
    }

    if (pathname === '/api/admin/uploads/cleanup' && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可清理全站孤儿图片' }); return true; }
      const result = await cleanupOrphanUploads(5 * 60 * 1000);
      await addAudit(admin, 'cleanup_uploads', 'uploads', 'all', `removed=${result.removed} freed=${result.freed_bytes}B`);
      sendJson(res, 200, { ok: true, ...result });
      return true;
    }

    if (pathname === '/api/member/exam/report' && req.method === 'POST') {
      const member = await getMemberFromReq(req);
      if (!member) { sendJson(res, 401, { error: '请先登录水友账号' }); return true; }
      const { ban } = await checkIpBanned(ip);
      if (ban) { sendJson(res, 403, { error: '当前网络已被临时限制操作' }); return true; }
      if (!checkRateLimit(`m:${member.id}`, 'exam_report', 10, 60 * 60 * 1000) || !checkRateLimit(ip, 'exam_report_ip', 30, 60 * 60 * 1000)) {
        sendJson(res, 429, { error: '题目纠错提交过于频繁，请稍后再试' });
        return true;
      }
      const body = await readJsonBody(req, 8 * 1024);
      const questionId = safeStr(body.question_id, 48);
      if (!/^v4-[A-Za-z0-9_-]{1,40}$/.test(questionId)) {
        sendJson(res, 400, { error: '题目编号无效' });
        return true;
      }
      const attemptId = safeStr(body.attempt_id, 64);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(attemptId)) {
        sendJson(res, 400, { error: '考试记录编号无效' });
        return true;
      }
      const reason = safeStr(body.reason, 240);
      if (reason.length < 4) {
        sendJson(res, 400, { error: '请填写至少 4 个字的纠错说明' });
        return true;
      }
      const attempt = await db.qGet(
        "SELECT id, level, questions_json FROM member_exam_attempts WHERE id = ? AND member_id = ? AND status = 'completed'",
        attemptId, member.id
      );
      if (!attempt) { sendJson(res, 404, { error: '考试记录不存在或尚未交卷' }); return true; }
      const storedQuestions = safeJsonParse(attempt.questions_json, []);
      if (!Array.isArray(storedQuestions) || !storedQuestions.some((q) => q && q.id === questionId)) {
        sendJson(res, 400, { error: '该题目不属于本场考试记录' });
        return true;
      }
      const existing = await db.qGet(
        "SELECT id FROM exam_question_reports WHERE member_id = ? AND question_id = ? AND status = 'open' LIMIT 1",
        member.id, questionId
      );
      if (existing) {
        sendJson(res, 409, { error: '你已提交过这道题的纠错反馈，站长正在核对中' });
        return true;
      }
      const reporterNick = safeStr(member.display_name || member.huya_nick || member.username || '', 40);
      const inserted = await db.qGet(
        `INSERT INTO exam_question_reports (question_id, level, attempt_id, member_id, reporter_nick, reason, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'open', ?) RETURNING id`,
        questionId, String(attempt.level || ''), attemptId, member.id, reporterNick, reason, Date.now()
      );
      sendJson(res, 201, {
        ok: true,
        id: Number(inserted?.id || 0),
        message: '已收到题目纠错反馈，核实后会更新题库',
      });
      return true;
    }

    // 审核动作（通过/恢复上架 / 下架 / 驳回 / 置顶 / 取消置顶 / 删除）
    if (pathname === '/api/admin/moderate' && req.method === 'POST') {
      const body = await readJsonBody(req, 32 * 1024);
      const type = String(body.type || '');
      const id = Number(body.id || 0);
      const action = String(body.action || '');
      const tableMap = { wall: 'wall_notes', meme: 'memes', clip: 'clips', gallery: 'gallery_items' };
      const tbl = tableMap[type];
      if (!tbl || !(id > 0)) { sendJson(res, 400, { error: '参数错误' }); return true; }
      const item = await db.qGet(`SELECT * FROM ${tbl} WHERE id = ?`, id);
      if (!item) { sendJson(res, 404, { error: '记录不存在' }); return true; }
      if (!canManageStar(admin, item.star_slug)) { sendJson(res, 403, { error: '无权管理该主播内容' }); return true; }

      if (action === 'approve') {
        await db.qRun(`UPDATE ${tbl} SET status = 'approved' WHERE id = ?`, id);
        if (tbl === 'clips' && item.bvid) {
          await db.qRun('DELETE FROM bili_blocked WHERE star_slug = ? AND bvid = ?', item.star_slug, item.bvid);
        }
      } else if (action === 'reject' || action === 'takedown') {
        await db.qRun(`UPDATE ${tbl} SET status = 'rejected' WHERE id = ?`, id);
        if (tbl === 'clips' && item.bvid) {
          await db.qRun('INSERT INTO bili_blocked (star_slug, bvid, created_at) VALUES (?, ?, ?) ON CONFLICT (star_slug, bvid) DO NOTHING', item.star_slug, item.bvid, Date.now());
        }
      } else if (action === 'delete') {
        if (admin.role !== 'super_admin') {
          sendJson(res, 403, { error: '仅总站长可彻底删除内容，分站管理员请使用「下架」移入回收站' });
          return true;
        }
        await db.qRun(`DELETE FROM ${tbl} WHERE id = ?`, id);
        if (tbl === 'clips' && item.bvid) {
          await db.qRun('INSERT INTO bili_blocked (star_slug, bvid, created_at) VALUES (?, ?, ?) ON CONFLICT (star_slug, bvid) DO NOTHING', item.star_slug, item.bvid, Date.now());
        }
      } else if (action === 'ban_ip_24h') {
        if (admin.role !== 'super_admin') {
          sendJson(res, 403, { error: '全站封禁 IP 仅限总站长操作，分站管理员请使用「下架」处理单站内容' });
          return true;
        }
        await db.qRun(`UPDATE ${tbl} SET status = 'rejected' WHERE id = ?`, id);
        if (tbl === 'clips' && item.bvid) {
          await db.qRun('INSERT INTO bili_blocked (star_slug, bvid, created_at) VALUES (?, ?, ?) ON CONFLICT (star_slug, bvid) DO NOTHING', item.star_slug, item.bvid, Date.now());
        }
        const targetHash = safeStr(item.ip_hash, 32);
        if (!targetHash) {
          invalidateHomeCache();
          if (type === 'clip') notifyDigestChange();
          sendJson(res, 400, { error: '该条历史投稿未记录来源标识，已下架内容但无法封禁 IP' });
          return true;
        }
        const nowMs = Date.now();
        const reason = safeStr(`${item.star_slug}: ${item.title || item.term || item.content || ''}`, 120);
        await db.qRun(`
          INSERT INTO banned_ips (ip_hash, reason, banned_by, expires_at, created_at)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT (ip_hash) DO UPDATE SET reason = EXCLUDED.reason, banned_by = EXCLUDED.banned_by, expires_at = EXCLUDED.expires_at, created_at = EXCLUDED.created_at
        `, targetHash, reason, admin.display_name || admin.username, nowMs + 24 * 3600 * 1000, nowMs);
      } else if (action === 'pin' && tbl === 'wall_notes') {
        await db.qRun('UPDATE wall_notes SET pinned = 1 WHERE id = ?', id);
      } else if (action === 'unpin' && tbl === 'wall_notes') {
        await db.qRun('UPDATE wall_notes SET pinned = 0 WHERE id = ?', id);
      } else if (action === 'feature' && tbl === 'clips') {
        await db.qRun('UPDATE clips SET featured = 1 WHERE id = ?', id);
      } else if (action === 'unfeature' && tbl === 'clips') {
        await db.qRun('UPDATE clips SET featured = 0 WHERE id = ?', id);
      } else {
        sendJson(res, 400, { error: '不支持的操作' });
        return true;
      }
      await addAudit(admin, `moderate:${action}`, type, id, `${item.star_slug}: ${item.title || item.term || item.content || ''}`);
      invalidateHomeCache();
      if (type === 'clip') notifyDigestChange();
      sendJson(res, 200, { ok: true });
      return true;
    }

    // 全站内容统一检索与服务端分页（突破 60 / 120 条截断；分站管理员自动限定在授权站点）
    if (pathname === '/api/admin/content' && req.method === 'GET') {
      const typeParam = String(url.searchParams.get('type') || 'all').trim().toLowerCase();
      const allowedTypes = ['all', 'clip', 'wall', 'gallery', 'meme'];
      const type = allowedTypes.includes(typeParam) ? typeParam : 'all';
      const starParam = safeStr(url.searchParams.get('star') || 'all', 32).toLowerCase();
      const statusParam = String(url.searchParams.get('status') || 'approved').trim().toLowerCase();
      const status = ['all', 'approved', 'rejected', 'pending'].includes(statusParam) ? statusParam : 'approved';
      const sourceParam = String(url.searchParams.get('source') || 'all').trim().toLowerCase();
      const source = ['all', 'bili_auto', 'manual'].includes(sourceParam) ? sourceParam : 'all';
      const upMid = safeStr(url.searchParams.get('up_mid') || '', 24).replace(/[^\d]/g, '');
      const q = safeStr(url.searchParams.get('q') || '', 60);
      const page = Math.max(1, Math.min(200, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1));
      const limit = Math.max(1, Math.min(50, Number.parseInt(url.searchParams.get('limit') || '30', 10) || 30));
      const offset = (page - 1) * limit;

      let targetSlugs = null; // null 表示全站不限
      if (starParam && starParam !== 'all') {
        if (!STAR_BY_SLUG.has(starParam)) { sendJson(res, 400, { error: '无效的主播筛选' }); return true; }
        if (!canManageStar(admin, starParam)) { sendJson(res, 403, { error: '无权查看该主播内容' }); return true; }
        targetSlugs = [starParam];
      } else if (admin.role !== 'super_admin' && !admin.allowed_stars.includes('*')) {
        targetSlugs = admin.allowed_stars.filter((s) => STAR_BY_SLUG.has(s));
        if (!targetSlugs.length) {
          sendJson(res, 200, {
            items: [],
            pagination: { page, limit, total: 0, total_pages: 1 },
            counts: { clip: 0, wall: 0, gallery: 0, meme: 0, total: 0 },
          });
          return true;
        }
      }

      const buildScope = (alias = '') => {
        const prefix = alias ? `${alias}.` : '';
        const clauses = [];
        const params = [];
        if (targetSlugs) {
          clauses.push(`${prefix}star_slug IN (${targetSlugs.map(() => '?').join(',')})`);
          params.push(...targetSlugs);
        }
        if (status !== 'all') {
          clauses.push(`${prefix}status = ?`);
          params.push(status);
        }
        return { clauses, params };
      };

      const decorateItem = (row, kind) => {
        const base = { ...row, _type: kind, id: Number(row.id) };
        if (kind === 'clip') {
          const resolvedCover = resolveClipCoverUrl(row.cover_url || '');
          const cv = mediaPipeline.resolveVariants(resolvedCover);
          return { ...base, cover_url: resolvedCover, thumb_url: cv.thumb_url || resolvedCover };
        }
        if (kind === 'gallery') {
          const gv = mediaPipeline.attachGalleryVariants(row);
          return { ...base, thumb_url: gv.thumb_url || gv.preview_url || gv.image_url };
        }
        return base;
      };

      const buildSingleSpec = (kind) => {
        const { clauses, params } = buildScope();
        if (kind === 'clip') {
          if (source === 'bili_auto') clauses.push("COALESCE(source, 'manual') = 'bili_auto'");
          else if (source === 'manual') clauses.push("COALESCE(source, 'manual') != 'bili_auto'");
          if (upMid) { clauses.push('up_mid = ?'); params.push(upMid); }
          if (q) {
            const like = `%${q}%`;
            clauses.push('(title ILIKE ? OR author_nick ILIKE ? OR bvid ILIKE ? OR url ILIKE ? OR tags ILIKE ?)');
            params.push(like, like, like, like, like);
          }
          return { table: 'clips', where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
        }
        if (source === 'bili_auto' || upMid) {
          return { table: null, empty: true, where: 'WHERE 1=0', params: [] };
        }
        if (kind === 'wall') {
          if (q) {
            const like = `%${q}%`;
            clauses.push('(nick ILIKE ? OR content ILIKE ? OR huya_uid ILIKE ?)');
            params.push(like, like, like);
          }
          return { table: 'wall_notes', where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
        }
        if (kind === 'gallery') {
          if (q) {
            const like = `%${q}%`;
            clauses.push('(title ILIKE ? OR author_nick ILIKE ? OR tags ILIKE ? OR kind ILIKE ?)');
            params.push(like, like, like, like);
          }
          return { table: 'gallery_items', where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
        }
        if (q) {
          const like = `%${q}%`;
          clauses.push('(term ILIKE ? OR meaning ILIKE ? OR category ILIKE ? OR author_nick ILIKE ?)');
          params.push(like, like, like, like);
        }
        return { table: 'memes', where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
      };

      const specs = {
        clip: buildSingleSpec('clip'),
        wall: buildSingleSpec('wall'),
        gallery: buildSingleSpec('gallery'),
        meme: buildSingleSpec('meme'),
      };

      const countOne = async (spec) => {
        if (spec.empty || !spec.table) return 0;
        const row = await db.qGet(`SELECT COUNT(*)::int AS c FROM ${spec.table} ${spec.where}`, ...spec.params);
        return Number(row && row.c) || 0;
      };

      const [cClip, cWall, cGal, cMeme] = await Promise.all([
        countOne(specs.clip),
        countOne(specs.wall),
        countOne(specs.gallery),
        countOne(specs.meme),
      ]);
      const counts = { clip: cClip, wall: cWall, gallery: cGal, meme: cMeme, total: cClip + cWall + cGal + cMeme };

      let items = [];
      let total = 0;
      if (type !== 'all') {
        total = counts[type] || 0;
        const spec = specs[type];
        if (!spec.empty && spec.table && total > 0) {
          const rows = await db.qAll(
            `SELECT * FROM ${spec.table} ${spec.where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
            ...spec.params, limit, offset
          );
          items = rows.map((r) => decorateItem(r, type));
        }
      } else {
        total = counts.total;
        if (total > 0) {
          const unionParts = [];
          const unionParams = [];
          if (!specs.clip.empty) {
            unionParts.push(`SELECT 'clip'::text AS _type, id, star_slug, status, created_at FROM clips ${specs.clip.where}`);
            unionParams.push(...specs.clip.params);
          }
          if (!specs.wall.empty) {
            unionParts.push(`SELECT 'wall'::text AS _type, id, star_slug, status, created_at FROM wall_notes ${specs.wall.where}`);
            unionParams.push(...specs.wall.params);
          }
          if (!specs.gallery.empty) {
            unionParts.push(`SELECT 'gallery'::text AS _type, id, star_slug, status, created_at FROM gallery_items ${specs.gallery.where}`);
            unionParams.push(...specs.gallery.params);
          }
          if (!specs.meme.empty) {
            unionParts.push(`SELECT 'meme'::text AS _type, id, star_slug, status, created_at FROM memes ${specs.meme.where}`);
            unionParams.push(...specs.meme.params);
          }
          if (unionParts.length) {
            const pageRefs = await db.qAll(
              `SELECT _type, id, created_at FROM (${unionParts.join(' UNION ALL ')}) u ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
              ...unionParams, limit, offset
            );
            const idsByType = { clip: [], wall: [], gallery: [], meme: [] };
            for (const ref of pageRefs) {
              if (idsByType[ref._type]) idsByType[ref._type].push(Number(ref.id));
            }
            const fetchByIds = async (tbl, ids) => {
              if (!ids.length) return new Map();
              const rows = await db.qAll(`SELECT * FROM ${tbl} WHERE id IN (${ids.map(() => '?').join(',')})`, ...ids);
              return new Map(rows.map((r) => [Number(r.id), r]));
            };
            const [mClip, mWall, mGal, mMeme] = await Promise.all([
              fetchByIds('clips', idsByType.clip),
              fetchByIds('wall_notes', idsByType.wall),
              fetchByIds('gallery_items', idsByType.gallery),
              fetchByIds('memes', idsByType.meme),
            ]);
            const byType = { clip: mClip, wall: mWall, gallery: mGal, meme: mMeme };
            items = pageRefs
              .map((ref) => {
                const row = byType[ref._type] && byType[ref._type].get(Number(ref.id));
                return row ? decorateItem(row, ref._type) : null;
              })
              .filter(Boolean);
          }
        }
      }

      sendJson(res, 200, {
        items,
        pagination: {
          page,
          limit,
          total,
          total_pages: Math.max(1, Math.min(200, Math.ceil(total / limit))),
        },
        counts,
      });
      return true;
    }

    // 批量审核/下架/恢复/物理删除（上限 100 条；delete 仅总站长；editor 逐条强校验 canManageStar）
    if (pathname === '/api/admin/content/batch' && req.method === 'POST') {
      const body = await readJsonBody(req, 64 * 1024);
      const action = String(body.action || '').trim();
      if (!['takedown', 'approve', 'delete'].includes(action)) {
        sendJson(res, 400, { error: '不支持的批量操作类型' });
        return true;
      }
      if (action === 'delete' && admin.role !== 'super_admin') {
        sendJson(res, 403, { error: '仅总站长可执行批量彻底删除，分站管理员请使用「批量下架」' });
        return true;
      }
      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (!rawItems.length || rawItems.length > 100) {
        sendJson(res, 400, { error: '单次批量操作请选择 1–100 条内容' });
        return true;
      }
      const tableMap = { wall: 'wall_notes', meme: 'memes', clip: 'clips', gallery: 'gallery_items' };
      const normalized = [];
      const dedup = new Set();
      for (const it of rawItems) {
        const t = String(it && it.type || '');
        const id = Number(it && it.id || 0);
        if (!tableMap[t] || !Number.isSafeInteger(id) || id <= 0) {
          sendJson(res, 400, { error: '批量参数包含无效记录' });
          return true;
        }
        const k = `${t}:${id}`;
        if (dedup.has(k)) continue;
        dedup.add(k);
        normalized.push({ type: t, tbl: tableMap[t], id });
      }

      // 按表分桶批量查出并鉴权（<= 4 次 SELECT），任一越权项则整批拒绝
      const byTable = new Map();
      for (const entry of normalized) {
        let bucket = byTable.get(entry.tbl);
        if (!bucket) {
          bucket = [];
          byTable.set(entry.tbl, bucket);
        }
        bucket.push(entry);
      }
      const fetchedGroups = await Promise.all(
        [...byTable.entries()].map(async ([tbl, entries]) => {
          const rowMap = new Map();
          if (entries.length === 1) {
            const row = await db.qGet(`SELECT * FROM ${tbl} WHERE id = ?`, entries[0].id);
            if (row) rowMap.set(Number(row.id), row);
          } else {
            const wantedIds = new Set(entries.map((e) => e.id));
            const rows = await db.qAll(`SELECT * FROM ${tbl} WHERE id = ANY(?::bigint[])`, [...wantedIds]);
            for (const r of (rows || [])) {
              const rid = Number(r && r.id);
              if (wantedIds.has(rid)) rowMap.set(rid, r);
            }
          }
          return [tbl, rowMap];
        })
      );
      const rowsByTable = new Map(fetchedGroups);

      const loaded = [];
      for (const entry of normalized) {
        const rowMap = rowsByTable.get(entry.tbl);
        const row = rowMap ? rowMap.get(entry.id) : null;
        if (!row) continue;
        if (!canManageStar(admin, row.star_slug)) {
          sendJson(res, 403, { error: `无权操作主播 ${row.star_slug} 的内容，已中止整批操作` });
          return true;
        }
        loaded.push({ ...entry, row });
      }
      if (!loaded.length) {
        sendJson(res, 200, { ok: true, affected: 0 });
        return true;
      }

      const loadedByTable = new Map();
      const clipBvids = [];
      const seenBvid = new Set();
      for (const item of loaded) {
        let ids = loadedByTable.get(item.tbl);
        if (!ids) {
          ids = [];
          loadedByTable.set(item.tbl, ids);
        }
        ids.push(item.id);
        if (item.tbl === 'clips' && item.row.bvid) {
          const k = `${item.row.star_slug}\0${item.row.bvid}`;
          if (!seenBvid.has(k)) {
            seenBvid.add(k);
            clipBvids.push({ star_slug: item.row.star_slug, bvid: item.row.bvid });
          }
        }
      }

      const nowMs = Date.now();
      await db.withTx(async (tx) => {
        for (const [tbl, ids] of loadedByTable.entries()) {
          if (action === 'approve') {
            if (ids.length === 1) {
              await tx.qRun(`UPDATE ${tbl} SET status = 'approved' WHERE id = ?`, ids[0]);
            } else {
              await tx.qRun(`UPDATE ${tbl} SET status = 'approved' WHERE id = ANY(?::bigint[])`, ids);
            }
          } else if (action === 'takedown') {
            if (ids.length === 1) {
              await tx.qRun(`UPDATE ${tbl} SET status = 'rejected' WHERE id = ?`, ids[0]);
            } else {
              await tx.qRun(`UPDATE ${tbl} SET status = 'rejected' WHERE id = ANY(?::bigint[])`, ids);
            }
          } else if (action === 'delete') {
            if (ids.length === 1) {
              await tx.qRun(`DELETE FROM ${tbl} WHERE id = ?`, ids[0]);
            } else {
              await tx.qRun(`DELETE FROM ${tbl} WHERE id = ANY(?::bigint[])`, ids);
            }
          }
        }
        if (clipBvids.length === 1) {
          const { star_slug, bvid } = clipBvids[0];
          if (action === 'approve') {
            await tx.qRun('DELETE FROM bili_blocked WHERE star_slug = ? AND bvid = ?', star_slug, bvid);
          } else {
            await tx.qRun(
              'INSERT INTO bili_blocked (star_slug, bvid, created_at) VALUES (?, ?, ?) ON CONFLICT (star_slug, bvid) DO NOTHING',
              star_slug, bvid, nowMs
            );
          }
        } else if (clipBvids.length > 1) {
          const starsArr = clipBvids.map((x) => x.star_slug);
          const bvidsArr = clipBvids.map((x) => x.bvid);
          if (action === 'approve') {
            await tx.qRun(
              `DELETE FROM bili_blocked b
               USING unnest(?::text[], ?::text[]) AS u(star_slug, bvid)
               WHERE b.star_slug = u.star_slug AND b.bvid = u.bvid`,
              starsArr, bvidsArr
            );
          } else {
            await tx.qRun(
              `INSERT INTO bili_blocked (star_slug, bvid, created_at)
               SELECT u.star_slug, u.bvid, ?
               FROM unnest(?::text[], ?::text[]) AS u(star_slug, bvid)
               ON CONFLICT (star_slug, bvid) DO NOTHING`,
              nowMs, starsArr, bvidsArr
            );
          }
        }
      });

      const summary = loaded.slice(0, 5).map((x) => `${x.type}#${x.id}(${x.row.star_slug})`).join(', ');
      await addAudit(admin, `batch:${action}`, 'content', String(loaded.length), `count=${loaded.length} ${summary}${loaded.length > 5 ? '…' : ''}`);
      invalidateHomeCache();
      if (loadedByTable.has('clips')) notifyDigestChange();
      sendJson(res, 200, { ok: true, affected: loaded.length });
      return true;
    }

    // 管理员查看单个主播完整内容（含已上架、待审核）
    const mas = pathname.match(/^\/api\/admin\/star\/([a-z0-9_-]+)$/i);
    if (mas && req.method === 'GET') {
      const slug = mas[1].toLowerCase();
      if (!canManageStar(admin, slug)) { sendJson(res, 403, { error: '无权查看该主播后台' }); return true; }
      const profile = await db.qGet('SELECT * FROM star_profiles WHERE slug = ?', slug);
      if (!profile) { sendJson(res, 404, { error: 'star not found' }); return true; }
      const [memes, clips, gallery, notes] = await Promise.all([
        db.qAll("SELECT * FROM memes WHERE star_slug = ? AND status != 'rejected' ORDER BY id DESC LIMIT 120", slug),
        db.qAll("SELECT * FROM clips WHERE star_slug = ? AND status != 'rejected' ORDER BY featured DESC, id DESC LIMIT 120", slug),
        db.qAll("SELECT * FROM gallery_items WHERE star_slug = ? AND status != 'rejected' ORDER BY id DESC LIMIT 150", slug),
        db.qAll("SELECT * FROM wall_notes WHERE star_slug = ? AND status != 'rejected' ORDER BY pinned DESC, id DESC LIMIT 120", slug),
      ]);
      const isCore = Number(profile.is_core) === 1;
      const defaultCover = isCore ? '' : `/stars/${encodeURIComponent(profile.slug)}/cover.jpg`;
      const defs = defaultModulesFor(profile);
      const parsedSchedule = safeJsonParse(profile.schedule_json, null);
      const parsedNotices = safeJsonParse(profile.notices_json, null);
      const parsedPersona = safeJsonParse(profile.persona_json, null);
      const parsedMilestones = safeJsonParse(profile.milestones_json, null);
      sendJson(res, 200, {
        profile: {
          ...profile,
          tags: safeJsonParse(profile.tags_json, []),
          schedule: Array.isArray(parsedSchedule) && parsedSchedule.length ? parsedSchedule : defs.schedule,
          notices: Array.isArray(parsedNotices) && parsedNotices.length ? parsedNotices : defs.notices,
          persona: Array.isArray(parsedPersona) && parsedPersona.length ? parsedPersona : defs.persona,
          milestones: Array.isArray(parsedMilestones) && parsedMilestones.length ? parsedMilestones : defs.milestones,
          is_core: isCore,
          avatar_proxy: `/api/room-avatar/${encodeURIComponent(profile.room_id)}`,
          default_cover_url: defaultCover,
          effective_cover_url: profile.cover_url || defaultCover,
          has_custom_cover: !!profile.cover_url,
        },
        memes,
        clips,
        gallery,
        notes,
      });
      return true;
    }

    // 管理员保存结构化模块（每周排班 / 公告请假时间线 / 人设标签卡 / 高光里程碑）
    const mamod = pathname.match(/^\/api\/admin\/star\/([a-z0-9_-]+)\/modules$/i);
    if (mamod && req.method === 'POST') {
      const slug = mamod[1].toLowerCase();
      if (!canManageStar(admin, slug)) { sendJson(res, 403, { error: '无权编辑该主播模块' }); return true; }
      const existing = await db.qGet('SELECT schedule_json, notices_json, persona_json, milestones_json FROM star_profiles WHERE slug = ?', slug);
      if (!existing) { sendJson(res, 404, { error: 'star not found' }); return true; }
      const body = await readJsonBody(req, 512 * 1024);
      let nextSched = existing.schedule_json || '';
      let nextNotices = existing.notices_json || '';
      let nextPersona = existing.persona_json || '';
      let nextMiles = existing.milestones_json || '';

      if (Array.isArray(body.schedule)) {
        const clean = body.schedule.slice(0, 7).map((it, idx) => ({
          day: safeStr(it && it.day, 12) || ['周一','周二','周三','周四','周五','周六','周日'][idx],
          time: safeStr(it && it.time, 24) || '休',
          content: safeStr(it && it.content, 48) || '',
          off: !!(it && it.off),
        }));
        nextSched = JSON.stringify(clean);
      }
      if (Array.isArray(body.notices)) {
        const clean = body.notices.slice(0, 12).map((it) => ({
          date: safeStr(it && it.date, 16) || '最新',
          kind: ['活动', '请假', '公告'].includes(String(it && it.kind)) ? String(it.kind) : '公告',
          text: safeStr(it && it.text, 160),
          link: sanitizeNoticeLink(it && it.link),
          link_text: safeStr(it && it.link_text, 20),
        })).filter((x) => x.text);
        nextNotices = JSON.stringify(clean);
      }
      if (Array.isArray(body.persona)) {
        const clean = body.persona.slice(0, 4).map((it) => ({
          title: safeStr(it && it.title, 24),
          desc: safeStr(it && it.desc, 120),
          quote: safeStr(it && it.quote, 60),
        })).filter((x) => x.title);
        nextPersona = JSON.stringify(clean);
      }
      if (Array.isArray(body.milestones)) {
        const clean = body.milestones.slice(0, 12).map((it) => ({
          year: safeStr(it && it.year, 8) || '2026',
          date: safeStr(it && it.date, 16),
          title: safeStr(it && it.title, 36),
          desc: safeStr(it && it.desc, 140),
          stamp: safeStr(it && it.stamp, 16) || 'HIGHLIGHT',
        })).filter((x) => x.title);
        nextMiles = JSON.stringify(clean);
      }
      await db.qRun(`
        UPDATE star_profiles
        SET schedule_json = ?, notices_json = ?, persona_json = ?, milestones_json = ?, updated_at = ?
        WHERE slug = ?
      `, nextSched, nextNotices, nextPersona, nextMiles, Date.now(), slug);
      await addAudit(admin, 'update_modules', 'star', slug, Object.keys(body).join(','));
      invalidateHomeCache();
      sendJson(res, 200, { ok: true });
      return true;
    }

    // 管理员上传/替换/恢复主播封面照片（覆盖首页卡片与独立站主视觉）
    const macov = pathname.match(/^\/api\/admin\/star\/([a-z0-9_-]+)\/cover$/i);
    if (macov && req.method === 'POST') {
      const slug = macov[1].toLowerCase();
      if (!canManageStar(admin, slug)) { sendJson(res, 403, { error: '无权修改该主播封面' }); return true; }
      const profile = await db.qGet('SELECT slug, is_core FROM star_profiles WHERE slug = ?', slug);
      if (!profile) { sendJson(res, 404, { error: 'star not found' }); return true; }
      const body = await readJsonBody(req, MAX_JSON_BODY);
      const defaultCover = Number(profile.is_core) === 1 ? '' : `/stars/${encodeURIComponent(slug)}/cover.jpg`;
      if (body.reset === true) {
        await db.qRun('UPDATE star_profiles SET cover_url = ?, updated_at = ? WHERE slug = ?', '', Date.now(), slug);
        await addAudit(admin, 'reset_cover', 'star', slug, '恢复默认封面');
        invalidateHomeCache();
        sendJson(res, 200, { ok: true, cover_url: defaultCover, has_custom_cover: false });
        return true;
      }
      let nextUrl = '';
      if (body.cover_data) {
        const up = saveUploadedImage(body.cover_data);
        if (up.error) { sendJson(res, 400, { error: up.error }); return true; }
        nextUrl = up.url;
      } else if (body.cover_url) {
        nextUrl = safeImageUrl(body.cover_url);
      }
      if (!nextUrl) { sendJson(res, 400, { error: '请选择一张有效的图片文件' }); return true; }
      await db.qRun('UPDATE star_profiles SET cover_url = ?, updated_at = ? WHERE slug = ?', nextUrl, Date.now(), slug);
      await addAudit(admin, 'update_cover', 'star', slug, nextUrl);
      invalidateHomeCache();
      sendJson(res, 200, { ok: true, cover_url: nextUrl, has_custom_cover: true });
      return true;
    }

    // 管理员更新主播档案
    const maprof = pathname.match(/^\/api\/admin\/star\/([a-z0-9_-]+)\/profile$/i);
    if (maprof && req.method === 'POST') {
      const slug = maprof[1].toLowerCase();
      if (!canManageStar(admin, slug)) { sendJson(res, 403, { error: '无权编辑该主播档案' }); return true; }
      const existing = await db.qGet('SELECT tagline, bio, schedule_text, announcement, tags_json, cover_url FROM star_profiles WHERE slug = ?', slug);
      const body = await readJsonBody(req, MAX_JSON_BODY);
      const tagline = body.tagline !== undefined ? safeStr(body.tagline, 120) : (existing ? (existing.tagline || '') : '');
      const bio = body.bio !== undefined ? safeStr(body.bio, 500) : (existing ? (existing.bio || '') : '');
      const scheduleText = body.schedule_text !== undefined ? safeStr(body.schedule_text, 120) : (existing ? (existing.schedule_text || '') : '');
      const announcement = body.announcement !== undefined ? safeStr(body.announcement, 240) : (existing ? (existing.announcement || '') : '');
      let tagsJson = existing ? (existing.tags_json || '[]') : '[]';
      if (body.tags !== undefined) {
        const tagsArr = Array.isArray(body.tags)
          ? body.tags.map((x) => safeStr(x, 20)).filter(Boolean).slice(0, 6)
          : String(body.tags || '').split(/[,，\s]+/).map((x) => safeStr(x, 20)).filter(Boolean).slice(0, 6);
        tagsJson = JSON.stringify(tagsArr);
      }
      let coverUrl = existing ? (existing.cover_url || '') : '';
      if (body.reset_cover === true) {
        coverUrl = '';
      } else if (body.cover_data) {
        const up = saveUploadedImage(body.cover_data);
        if (up.error) { sendJson(res, 400, { error: up.error }); return true; }
        coverUrl = up.url;
      } else if (body.cover_url !== undefined) {
        coverUrl = safeImageUrl(body.cover_url);
      }
      await db.qRun(`
        UPDATE star_profiles
        SET tagline = ?, bio = ?, schedule_text = ?, announcement = ?, tags_json = ?, cover_url = ?, updated_at = ?
        WHERE slug = ?
      `, tagline, bio, scheduleText, announcement, tagsJson, coverUrl, Date.now(), slug);
      await addAudit(admin, 'update_profile', 'star', slug, bio.slice(0, 60));
      invalidateHomeCache();
      sendJson(res, 200, { ok: true });
      return true;
    }

    // 管理员直发梗 / 切片 / 图片壁纸表情包二创（直接 approved 上架）
    const macreate = pathname.match(/^\/api\/admin\/star\/([a-z0-9_-]+)\/(memes|clips|gallery)$/i);
    if (macreate && req.method === 'POST') {
      const slug = macreate[1].toLowerCase();
      const kindRoute = macreate[2].toLowerCase();
      if (!canManageStar(admin, slug)) { sendJson(res, 403, { error: '无权发布该主播内容' }); return true; }
      const body = await readJsonBody(req, MAX_JSON_BODY);
      const tsNow = Date.now();

      if (kindRoute === 'memes') {
        const term = safeStr(body.term, 40);
        const meaning = safeStr(body.meaning, 260);
        const category = safeStr(body.category || '弹幕黑话', 20) || '弹幕黑话';
        const example = safeStr(body.example, 160);
        if (!term || !meaning) { sendJson(res, 400, { error: '请填写梗名和解释' }); return true; }
        const info = await db.qRun(`
          INSERT INTO memes (star_slug, term, meaning, category, example, author_nick, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, 'approved', ?) RETURNING id
        `, slug, term, meaning, category, example, admin.display_name || admin.username, tsNow);
        await addAudit(admin, 'create_meme', 'meme', info.lastInsertRowid, `${slug}: ${term}`);
        invalidateHomeCache();
        sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid) });
        return true;
      }

      if (kindRoute === 'clips') {
        const title = safeStr(body.title, 80);
        const clipUrl = safeClipUrl(body.url);
        let duration = safeStr(body.duration, 16);
        const tags = safeStr(body.tags, 60);
        const featured = body.featured ? 1 : 0;
        if (!title || !clipUrl) { sendJson(res, 400, { error: '请填写切片标题与有效链接' }); return true; }
        const bvid = extractBvidFromUrl(clipUrl);
        if (bvid) {
          const dup = await db.qGet("SELECT id FROM clips WHERE star_slug = ? AND bvid = ? AND status != 'rejected' LIMIT 1", slug, bvid);
          if (dup) { sendJson(res, 409, { error: `该 B站切片 (${bvid}) 已收录在该主播下，无需重复发布` }); return true; }
        }
        let coverUrl = safeImageUrl(body.cover_url);
        if (body.cover_data) {
          const up = saveUploadedImage(body.cover_data);
          if (up.error) { sendJson(res, 400, { error: up.error }); return true; }
          coverUrl = up.url;
        }
        let playCount = 0;
        let pubTs = 0;
        let description = '';
        if (bvid && !coverUrl) {
          const brief = await biliEngine.fetchVideoBrief(bvid);
          if (brief) {
            if (brief.cover_url) coverUrl = brief.cover_url;
            if (!duration && brief.duration) duration = brief.duration;
            if (brief.play_count > 0) playCount = brief.play_count;
            if (brief.pub_ts > 0) pubTs = brief.pub_ts;
            if (brief.description) description = brief.description;
          }
        }
        const platform = safeStr(body.platform, 20) || detectPlatform(clipUrl);
        const info = await db.qRun(`
          INSERT INTO clips (star_slug, title, platform, url, cover_url, duration, tags, featured, author_nick, status, bvid, description, play_count, pub_ts, source, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?, ?, ?, ?, 'manual', ?) RETURNING id
        `, slug, title, platform, clipUrl, coverUrl, duration, tags, featured, admin.display_name || admin.username, bvid, description, playCount, pubTs, tsNow);
        await addAudit(admin, 'create_clip', 'clip', info.lastInsertRowid, `${slug}: ${title}`);
        invalidateHomeCache();
        notifyDigestChange();
        sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid), bvid });
        return true;
      }

      if (kindRoute === 'gallery') {
        const kindRaw = safeStr(body.kind, 20);
        const kind = ['wallpaper', 'sticker', 'fanart'].includes(kindRaw) ? kindRaw : 'wallpaper';
        const title = safeStr(body.title, 60);
        const aspectRaw = safeStr(body.aspect, 16);
        const aspect = ['desktop', 'mobile', 'square'].includes(aspectRaw) ? aspectRaw : (kind === 'sticker' ? 'square' : 'desktop');
        const tags = safeStr(body.tags, 60);
        const authorNick = safeStr(body.author_nick || admin.display_name || admin.username, 24);
        const sourceUrl = safeHttpUrl(body.source_url);
        if (!title) { sendJson(res, 400, { error: '请填写标题' }); return true; }
        let imageUrl = safeImageUrl(body.image_url);
        if (body.image_data) {
          const up = saveUploadedImage(body.image_data);
          if (up.error) { sendJson(res, 400, { error: up.error }); return true; }
          imageUrl = up.url;
        }
        if (!imageUrl) { sendJson(res, 400, { error: '请上传图片' }); return true; }
        const info = await db.qRun(`
          INSERT INTO gallery_items (star_slug, kind, title, image_url, aspect, tags, author_nick, source_url, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?) RETURNING id
        `, slug, kind, title, imageUrl, aspect, tags, authorNick, sourceUrl, tsNow);
        await addAudit(admin, 'create_gallery', 'gallery', info.lastInsertRowid, `${slug} [${kind}]: ${title}`);
        invalidateHomeCache();
        sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid), image_url: imageUrl });
        return true;
      }
    }

    // 修改本人密码
    if (pathname === '/api/admin/password' && req.method === 'POST') {
      const body = await readJsonBody(req, 16 * 1024);
      const oldPw = String(body.old_password || '');
      const newPw = String(body.new_password || '');
      if (newPw.length < 6) { sendJson(res, 400, { error: '新密码至少 6 位' }); return true; }
      const row = await db.qGet('SELECT password_hash FROM admin_users WHERE id = ?', admin.id);
      if (!row || !(await verifyPassword(oldPw, row.password_hash))) {
        sendJson(res, 400, { error: '原密码不正确' });
        return true;
      }
      await db.qRun('UPDATE admin_users SET password_hash = ? WHERE id = ?', await hashPassword(newPw), admin.id);
      evictSessionsByUser('a', admin.id);
      await addAudit(admin, 'change_password', 'admin_user', admin.id, '修改个人密码');
      sendJson(res, 200, { ok: true });
      return true;
    }

    // 总站长专属：社区贡献榜维护（支持非 PR 贡献者、自定义头像及 B站主页等外链跳转）
    if (pathname === '/api/admin/contributors' && req.method === 'GET') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可管理贡献榜' }); return true; }
      const rows = await db.qAll('SELECT * FROM community_contributors ORDER BY sort_order ASC, id ASC');
      const items = rows.map((r) => ({
        ...r,
        id: Number(r.id),
        sort_order: Number(r.sort_order) || 100,
        hidden: Number(r.hidden) === 1,
        detected_label: detectContributorLinkLabel(r.link_url, r.link_label),
        detected_label_2: detectContributorLinkLabel(r.link_url_2, r.link_label_2),
      }));
      sendJson(res, 200, { items });
      return true;
    }

    if (pathname === '/api/admin/contributors' && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可管理贡献榜' }); return true; }
      const body = await readJsonBody(req, MAX_JSON_BODY);
      const name = safeStr(body.name, 32);
      if (!name) { sendJson(res, 400, { error: '请填写贡献者显示名称' }); return true; }
      const rawGh = String(body.github || '').trim().replace(/^@/, '');
      const github = rawGh ? (/^[a-zA-Z0-9-]{1,39}$/.test(rawGh) ? rawGh : '') : '';
      if (rawGh && !github) { sendJson(res, 400, { error: 'GitHub 用户名格式不正确' }); return true; }
      const role = safeStr(body.role || '社区共建者', 40) || '社区共建者';
      const note = safeStr(body.note, 200);
      const rawLink = String(body.link_url || '').trim();
      const linkUrl = rawLink ? normalizeContributorLink(rawLink) : '';
      if (rawLink && !linkUrl) { sendJson(res, 400, { error: '跳转链接仅支持 http/https 网址（如 https://space.bilibili.com/...）' }); return true; }
      const linkLabel = safeStr(body.link_label, 20);
      const rawLink2 = String(body.link_url_2 || '').trim();
      const linkUrl2 = rawLink2 ? normalizeContributorLink(rawLink2) : '';
      if (rawLink2 && !linkUrl2) { sendJson(res, 400, { error: '备用链接仅支持 http/https 网址' }); return true; }
      const linkLabel2 = safeStr(body.link_label_2, 20);
      let avatarUrl = safeImageUrl(body.avatar_url);
      if (body.avatar_data) {
        const up = saveUploadedImage(body.avatar_data);
        if (up.error) { sendJson(res, 400, { error: up.error }); return true; }
        avatarUrl = up.url;
      }
      const sortRaw = Number(body.sort_order);
      const sortOrder = Number.isFinite(sortRaw) ? Math.max(-999, Math.min(9999, Math.trunc(sortRaw))) : 100;
      const hidden = body.hidden ? 1 : 0;
      const nowMs = Date.now();
      const info = await db.qRun(`
        INSERT INTO community_contributors (name, github, role, note, link_url, link_label, link_url_2, link_label_2, avatar_url, sort_order, hidden, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id
      `, name, github, role, note, linkUrl, linkLabel, linkUrl2, linkLabel2, avatarUrl, sortOrder, hidden, nowMs, nowMs);
      await addAudit(admin, 'create_contributor', 'contributor', info.lastInsertRowid, `${name}${linkUrl ? ' -> ' + linkUrl : ''}`);
      sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid) });
      return true;
    }

    const mctDel = pathname.match(/^\/api\/admin\/contributors\/(\d+)\/delete$/);
    if (mctDel && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可管理贡献榜' }); return true; }
      const targetId = Number(mctDel[1]);
      const target = await db.qGet('SELECT id, name FROM community_contributors WHERE id = ?', targetId);
      if (!target) { sendJson(res, 404, { error: '记录不存在' }); return true; }
      await db.qRun('DELETE FROM community_contributors WHERE id = ?', targetId);
      await addAudit(admin, 'delete_contributor', 'contributor', targetId, target.name);
      sendJson(res, 200, { ok: true });
      return true;
    }

    const mct = pathname.match(/^\/api\/admin\/contributors\/(\d+)$/);
    if (mct && (req.method === 'POST' || req.method === 'DELETE')) {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可管理贡献榜' }); return true; }
      const targetId = Number(mct[1]);
      const target = await db.qGet('SELECT * FROM community_contributors WHERE id = ?', targetId);
      if (!target) { sendJson(res, 404, { error: '记录不存在' }); return true; }
      if (req.method === 'DELETE') {
        await db.qRun('DELETE FROM community_contributors WHERE id = ?', targetId);
        await addAudit(admin, 'delete_contributor', 'contributor', targetId, target.name);
        sendJson(res, 200, { ok: true });
        return true;
      }
      const body = await readJsonBody(req, MAX_JSON_BODY);
      const name = body.name != null ? safeStr(body.name, 32) : target.name;
      if (!name) { sendJson(res, 400, { error: '请填写贡献者显示名称' }); return true; }
      let github = target.github;
      if (body.github != null) {
        const rawGh = String(body.github || '').trim().replace(/^@/, '');
        if (rawGh && !/^[a-zA-Z0-9-]{1,39}$/.test(rawGh)) {
          sendJson(res, 400, { error: 'GitHub 用户名格式不正确' });
          return true;
        }
        github = rawGh;
      }
      const role = body.role != null ? (safeStr(body.role, 40) || '社区共建者') : target.role;
      const note = body.note != null ? safeStr(body.note, 200) : target.note;
      let linkUrl = target.link_url;
      if (body.link_url != null) {
        const rawLink = String(body.link_url || '').trim();
        linkUrl = rawLink ? normalizeContributorLink(rawLink) : '';
        if (rawLink && !linkUrl) {
          sendJson(res, 400, { error: '跳转链接仅支持 http/https 网址（如 https://space.bilibili.com/...）' });
          return true;
        }
      }
      const linkLabel = body.link_label != null ? safeStr(body.link_label, 20) : target.link_label;
      let linkUrl2 = target.link_url_2 || '';
      if (body.link_url_2 != null) {
        const rawLink2 = String(body.link_url_2 || '').trim();
        linkUrl2 = rawLink2 ? normalizeContributorLink(rawLink2) : '';
        if (rawLink2 && !linkUrl2) {
          sendJson(res, 400, { error: '备用链接仅支持 http/https 网址' });
          return true;
        }
      }
      const linkLabel2 = body.link_label_2 != null ? safeStr(body.link_label_2, 20) : (target.link_label_2 || '');
      let avatarUrl = target.avatar_url;
      if (body.clear_avatar) {
        avatarUrl = '';
      } else if (body.avatar_data) {
        const up = saveUploadedImage(body.avatar_data);
        if (up.error) { sendJson(res, 400, { error: up.error }); return true; }
        avatarUrl = up.url;
      } else if (body.avatar_url != null) {
        avatarUrl = safeImageUrl(body.avatar_url);
      }
      const sortOrder = body.sort_order != null && Number.isFinite(Number(body.sort_order))
        ? Math.max(-999, Math.min(9999, Math.trunc(Number(body.sort_order))))
        : Number(target.sort_order);
      const hidden = typeof body.hidden === 'boolean' ? (body.hidden ? 1 : 0) : Number(target.hidden);
      await db.qRun(`
        UPDATE community_contributors
        SET name = ?, github = ?, role = ?, note = ?, link_url = ?, link_label = ?, link_url_2 = ?, link_label_2 = ?, avatar_url = ?, sort_order = ?, hidden = ?, updated_at = ?
        WHERE id = ?
      `, name, github, role, note, linkUrl, linkLabel, linkUrl2, linkLabel2, avatarUrl, sortOrder, hidden, Date.now(), targetId);
      await addAudit(admin, 'update_contributor', 'contributor', targetId, `${name}${hidden ? ' [隐藏]' : ''}`);
      sendJson(res, 200, { ok: true });
      return true;
    }

    // 总站长专属：多水友管理员账号管理
    if (pathname === '/api/admin/users' && req.method === 'GET') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可管理账号' }); return true; }
      const users = (await db.qAll('SELECT id, username, display_name, role, allowed_stars, disabled, created_at, last_login_at FROM admin_users ORDER BY id ASC'))
        .map((u) => ({ ...u, allowed_stars: safeJsonParse(u.allowed_stars, []), disabled: Number(u.disabled) === 1 }));
      sendJson(res, 200, { users });
      return true;
    }

    if (pathname === '/api/admin/users' && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可创建管理员账号' }); return true; }
      const body = await readJsonBody(req, 16 * 1024);
      const username = safeStr(body.username, 32).replace(/[^a-zA-Z0-9_-]/g, '');
      const displayName = safeStr(body.display_name || username, 32);
      const password = String(body.password || '');
      const role = body.role === 'super_admin' ? 'super_admin' : 'editor';
      const allowed = Array.isArray(body.allowed_stars)
        ? body.allowed_stars.filter((s) => s === '*' || STAR_BY_SLUG.has(String(s)))
        : [];
      if (!username || username.length < 3) { sendJson(res, 400, { error: '用户名至少 3 位英文或数字' }); return true; }
      if (password.length < 6) { sendJson(res, 400, { error: '初始密码至少 6 位' }); return true; }
      try {
        const info = await db.qRun(`
          INSERT INTO admin_users (username, display_name, password_hash, role, allowed_stars, disabled, created_at)
          VALUES (?, ?, ?, ?, ?, 0, ?) RETURNING id
        `, username, displayName, await hashPassword(password), role, JSON.stringify(role === 'super_admin' ? ['*'] : allowed), Date.now());
        await addAudit(admin, 'create_admin', 'admin_user', info.lastInsertRowid, `${username} (${role})`);
        sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid) });
      } catch (e) {
        sendJson(res, 409, { error: '该用户名已存在' });
      }
      return true;
    }

    const mau = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
    if (mau && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可编辑账号' }); return true; }
      const targetId = Number(mau[1]);
      const target = await db.qGet('SELECT * FROM admin_users WHERE id = ?', targetId);
      if (!target) { sendJson(res, 404, { error: '账号不存在' }); return true; }
      const body = await readJsonBody(req, 16 * 1024);
      if (body.display_name != null) {
        await db.qRun('UPDATE admin_users SET display_name = ? WHERE id = ?', safeStr(body.display_name, 32) || target.username, targetId);
      }
      if (Array.isArray(body.allowed_stars) && target.role !== 'super_admin') {
        const allowed = body.allowed_stars.filter((s) => s === '*' || STAR_BY_SLUG.has(String(s)));
        await db.qRun('UPDATE admin_users SET allowed_stars = ? WHERE id = ?', JSON.stringify(allowed), targetId);
      }
      if (typeof body.disabled === 'boolean' && targetId !== admin.id) {
        if (body.disabled && target.role === 'super_admin') {
          const activeSuper = await db.qGet("SELECT COUNT(*)::int AS c FROM admin_users WHERE role = 'super_admin' AND disabled = 0 AND id <> ?", targetId);
          if (!(Number(activeSuper && activeSuper.c) > 0)) {
            sendJson(res, 400, { error: '不能停用全站最后一位启用中的总站长账号' });
            return true;
          }
        }
        await db.qRun('UPDATE admin_users SET disabled = ? WHERE id = ?', body.disabled ? 1 : 0, targetId);
        if (body.disabled) await db.qRun('DELETE FROM admin_sessions WHERE admin_id = ?', targetId);
      }
      if (body.reset_password && String(body.reset_password).length >= 6) {
        await db.qRun('UPDATE admin_users SET password_hash = ? WHERE id = ?', await hashPassword(String(body.reset_password)), targetId);
        await db.qRun('DELETE FROM admin_sessions WHERE admin_id = ?', targetId);
      }
      evictSessionsByUser('a', targetId);
      await addAudit(admin, 'update_admin', 'admin_user', targetId, target.username);
      sendJson(res, 200, { ok: true });
      return true;
    }

    // 总站长专属：B站定点 UP 主白名单管理、解析与同步（已彻底停用全站关键词盲搜）
    if (pathname === '/api/admin/bili/ups' && req.method === 'GET') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可管理 B站定点 UP 主采集' }); return true; }
      const [upsRaw, syncMeta, blockedRows] = await Promise.all([
        db.qAll('SELECT * FROM bili_watch_ups ORDER BY enabled DESC, id ASC'),
        getBiliSyncMeta(),
        db.qAll('SELECT star_slug, bvid, created_at FROM bili_blocked ORDER BY created_at DESC LIMIT 100'),
      ]);
      const ups = upsRaw.map((u) => ({
        ...u,
        id: Number(u.id),
        enabled: Number(u.enabled) === 1,
        max_pages: Number(u.max_pages) || 1,
        last_added: Number(u.last_added) || 0,
        total_synced: Number(u.total_synced) || 0,
        star_slugs: parseStarSlugsJson(u.star_slugs, STAR_BY_SLUG),
        face_url: resolveClipCoverUrl(u.face_url || ''),
      }));
      sendJson(res, 200, {
        ups,
        bili_sync: syncMeta,
        blocked: blockedRows,
        has_cookie: biliEngine.hasCookie(),
        sync_running: biliSyncRunning,
      });
      return true;
    }

    if (pathname === '/api/admin/bili/ups/resolve' && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可解析或搜索 UP 主' }); return true; }
      const body = await readJsonBody(req, 16 * 1024);
      const parsed = parseUpInput(body.input);
      if (parsed.kind === 'empty') {
        sendJson(res, 400, { error: '请输入 B站 UP 主主页链接、UID 或昵称' });
        return true;
      }
      if (parsed.kind === 'mid') {
        const resUp = await biliEngine.resolveUpByMid(parsed.value);
        if (resUp.ok) {
          sendJson(res, 200, { ok: true, mode: 'direct', up: resUp.up, candidates: [resUp.up] });
          return true;
        }
        sendJson(res, 200, {
          ok: true,
          mode: 'direct_fallback',
          risk_blocked: Boolean(resUp.riskBlocked),
          warning: resUp.error,
          up: {
            mid: parsed.value,
            name: `UP_${parsed.value}`,
            face_url: '',
            fans: 0,
            sign: '',
            space_url: `https://space.bilibili.com/${parsed.value}`,
          },
          candidates: [],
        });
        return true;
      }
      const searchRes = await biliEngine.searchUpByName(parsed.value);
      if (!searchRes.ok) {
        sendJson(res, 502, { ok: false, error: searchRes.error, risk_blocked: Boolean(searchRes.riskBlocked) });
        return true;
      }
      sendJson(res, 200, { ok: true, mode: 'search', candidates: searchRes.candidates });
      return true;
    }

    if (pathname === '/api/admin/bili/ups' && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可添加定点 UP 主' }); return true; }
      const body = await readJsonBody(req, 16 * 1024);
      const parsed = parseUpInput(body.mid || body.space_url || body.input);
      const mid = parsed.kind === 'mid' ? parsed.value : '';
      if (!/^\d{1,16}$/.test(mid)) {
        sendJson(res, 400, { error: '请提供有效的 B站 UP 主 UID 或主页链接（space.bilibili.com/数字）' });
        return true;
      }
      const bindMode = body.bind_mode === 'all' ? 'all' : 'single';
      let starSlugs = parseStarSlugsJson(body.star_slugs, STAR_BY_SLUG);
      if (bindMode === 'single') {
        starSlugs = starSlugs.filter((s) => s !== '*').slice(0, 1);
        if (!starSlugs.length) {
          sendJson(res, 400, { error: '专属绑定模式必须指定 1 位主播' });
          return true;
        }
      } else if (!starSlugs.length) {
        starSlugs = ['*'];
      }
      const enabled = body.enabled === false ? 0 : 1;
      const maxPages = Math.max(1, Math.min(3, Math.trunc(Number(body.max_pages) || 1)));
      const excludeKeywords = safeStr(body.exclude_keywords, 200);
      const note = safeStr(body.note, 160);
      let name = safeStr(body.name, 40);
      let faceUrl = safeImageUrl(body.face_url);
      if (faceUrl && !faceUrl.startsWith('/api/bili-cover?')) faceUrl = normalizeBiliCover(faceUrl) || '';
      if (!name) name = `UP_${mid}`;
      const spaceUrl = `https://space.bilibili.com/${mid}`;
      const nowMs = Date.now();
      try {
        const info = await db.qRun(`
          INSERT INTO bili_watch_ups (mid, name, face_url, space_url, bind_mode, star_slugs, enabled, max_pages, exclude_keywords, note, added_by, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id
        `, mid, name, faceUrl, spaceUrl, bindMode, JSON.stringify(starSlugs), enabled, maxPages, excludeKeywords, note, admin.display_name || admin.username, nowMs, nowMs);
        await addAudit(admin, 'create_bili_up', 'bili_watch_up', info.lastInsertRowid, `${name} (mid=${mid}, mode=${bindMode}, stars=${starSlugs.join(',')})`);
        sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid), mid, name });
      } catch (e) {
        if (e && e.code === '23505') {
          sendJson(res, 409, { error: `UID 为 ${mid} 的 UP 主已在采集白名单中` });
          return true;
        }
        throw e;
      }
      return true;
    }

    const mBiliUp = pathname.match(/^\/api\/admin\/bili\/ups\/(\d+)$/);
    if (mBiliUp && (req.method === 'POST' || req.method === 'DELETE')) {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可管理定点 UP 主' }); return true; }
      const targetId = Number(mBiliUp[1]);
      const target = await db.qGet('SELECT * FROM bili_watch_ups WHERE id = ?', targetId);
      if (!target) { sendJson(res, 404, { error: '未找到该定点 UP 主配置' }); return true; }

      if (req.method === 'DELETE') {
        const cntRow = await db.qGet("SELECT COUNT(*)::int AS c FROM clips WHERE up_mid = ? AND status != 'rejected'", target.mid).catch(() => ({ c: 0 }));
        await db.qRun('DELETE FROM bili_watch_ups WHERE id = ?', targetId);
        await addAudit(admin, 'delete_bili_up', 'bili_watch_up', targetId, `${target.name} (mid=${target.mid})`);
        sendJson(res, 200, { ok: true, kept_clips: Number(cntRow && cntRow.c) || 0 });
        return true;
      }

      const body = await readJsonBody(req, 16 * 1024);
      const nextBindMode = body.bind_mode != null ? (body.bind_mode === 'all' ? 'all' : 'single') : target.bind_mode;
      let nextStars = body.star_slugs != null
        ? parseStarSlugsJson(body.star_slugs, STAR_BY_SLUG)
        : parseStarSlugsJson(target.star_slugs, STAR_BY_SLUG);
      if (nextBindMode === 'single') {
        nextStars = nextStars.filter((s) => s !== '*').slice(0, 1);
        if (!nextStars.length) {
          sendJson(res, 400, { error: '专属绑定模式必须指定 1 位主播' });
          return true;
        }
      } else if (!nextStars.length) {
        nextStars = ['*'];
      }
      const nextName = body.name != null ? (safeStr(body.name, 40) || target.name) : target.name;
      const nextEnabled = typeof body.enabled === 'boolean' ? (body.enabled ? 1 : 0) : Number(target.enabled);
      const nextMaxPages = body.max_pages != null
        ? Math.max(1, Math.min(3, Math.trunc(Number(body.max_pages) || 1)))
        : (Number(target.max_pages) || 1);
      const nextExclude = body.exclude_keywords != null ? safeStr(body.exclude_keywords, 200) : target.exclude_keywords;
      const nextNote = body.note != null ? safeStr(body.note, 160) : target.note;

      await db.qRun(`
        UPDATE bili_watch_ups
        SET name = ?, bind_mode = ?, star_slugs = ?, enabled = ?, max_pages = ?, exclude_keywords = ?, note = ?, updated_at = ?
        WHERE id = ?
      `, nextName, nextBindMode, JSON.stringify(nextStars), nextEnabled, nextMaxPages, nextExclude, nextNote, Date.now(), targetId);
      await addAudit(admin, 'update_bili_up', 'bili_watch_up', targetId, `${nextName} (mid=${target.mid}, enabled=${nextEnabled}, mode=${nextBindMode})`);
      sendJson(res, 200, { ok: true });
      return true;
    }

    if (pathname === '/api/admin/bili/blocked/remove' && req.method === 'POST') {
      if (admin.role !== 'super_admin') { sendJson(res, 403, { error: '仅总站长可解除切片屏蔽' }); return true; }
      const body = await readJsonBody(req, 16 * 1024);
      const slug = safeStr(body.star_slug, 32).toLowerCase();
      const bvid = safeStr(body.bvid, 32);
      if (!slug || !bvid) { sendJson(res, 400, { error: '参数不完整' }); return true; }
      await db.qRun('DELETE FROM bili_blocked WHERE star_slug = ? AND bvid = ?', slug, bvid);
      await addAudit(admin, 'unblock_bili', 'bili_blocked', bvid, `${slug}: ${bvid}`);
      sendJson(res, 200, { ok: true });
      return true;
    }

    // 总站长手动触发 B站定点 UP 主同步
    if (pathname === '/api/admin/bili/sync' && req.method === 'POST') {
      if (admin.role !== 'super_admin') {
        sendJson(res, 403, { error: '仅总站长可触发 B站定点 UP 主同步' });
        return true;
      }
      const body = await readJsonBody(req, 16 * 1024).catch(() => ({}));
      const upId = Number(body.up_id) || 0;
      const targetSlug = safeStr(body.star_slug, 32).toLowerCase();
      const result = await syncBiliClips({ upId, starSlug: targetSlug }, 'manual');
      if (result.ok) {
        await addAudit(admin, 'sync_bili', 'clips', upId ? `up:${upId}` : (targetSlug || 'all'), `added=${result.added} updated=${result.updated}`);
      }
      sendJson(res, result.status || (result.ok ? 200 : 500), result);
      return true;
    }

    if (pathname === '/api/admin/logs' && req.method === 'GET') {
      const page = Math.max(1, Math.min(100, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1));
      const limit = Math.max(1, Math.min(100, Number.parseInt(url.searchParams.get('limit') || '40', 10) || 40));
      const offset = (page - 1) * limit;
      const where = [];
      const params = [];
      if (admin.role !== 'super_admin') {
        where.push('admin_id = ?');
        params.push(admin.id);
      } else {
        const filterAdminId = Number(url.searchParams.get('admin_id') || 0);
        if (Number.isSafeInteger(filterAdminId) && filterAdminId > 0) {
          where.push('admin_id = ?');
          params.push(filterAdminId);
        }
      }
      const actionQ = safeStr(url.searchParams.get('action') || '', 40);
      if (actionQ) {
        where.push('action ILIKE ?');
        params.push(`%${actionQ}%`);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const [totRow, rows] = await Promise.all([
        db.qGet(`SELECT COUNT(*)::int AS c FROM audit_logs ${whereSql}`, ...params),
        db.qAll(`SELECT * FROM audit_logs ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`, ...params, limit, offset),
      ]);
      const total = Number(totRow && totRow.c) || 0;
      sendJson(res, 200, {
        logs: rows,
        pagination: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) },
      });
      return true;
    }

    sendJson(res, 404, { error: 'not found' });
    return true;
    } catch (e) {
      if (e && e.code === 'SCRYPT_BUSY') {
        sendJson(res, 429, { error: '系统认证繁忙，请稍后再试' });
        return true;
      }
      if (e && e.message === 'PAYLOAD_TOO_LARGE') {
        sendJson(res, 413, { error: '提交内容过大，请精简后重试' });
        return true;
      }
      if (e && e.message === 'INVALID_JSON') {
        sendJson(res, 400, { error: '请求格式不是有效的 JSON' });
        return true;
      }
      throw e;
    }
  }

  function close() {
    if (homeDebounceTimer) { clearTimeout(homeDebounceTimer); homeDebounceTimer = null; }
    if (biliBootTimer) clearTimeout(biliBootTimer);
    if (biliSyncTimer) clearInterval(biliSyncTimer);
    clearInterval(orphanCleanTimer);
    clearInterval(memberCleanTimer);
  }

  return {
    handleRequest,
    close,
    syncBiliClips,
    recordSiteVisit,
    getAdminFromReq,
    getMemberFromReq,
    getRevenuePolicy,
    getMemberPrivacyMap,
    getReplayHmacSecret,
    invalidatePrivacyState,
    invalidateStarEngagement,
    handleInvalidation,
    getSessionCacheStats,
  };
}
