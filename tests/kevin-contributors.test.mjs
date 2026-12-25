import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import test from 'node:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCosmosService, STAR_ROSTER } from '../cosmos.mjs';
import {
  WISH_PREFIX,
  BOARD_KINDS,
  WORK_BOARD_KINDS,
  PERIOD_KINDS,
  POST_LIMIT,
  BOARD_LIMIT,
  getPeriodBoundaries,
  projectMemberVisibility,
  buildBoardsSnapshot,
  buildMemberSummary,
  createKevinContributorsService,
} from '../kevin-contributors.mjs';

test('getPeriodBoundaries computes Beijing Monday and month-start boundaries across month/year edges', () => {
  // Friday 2026-12-25 -> Monday 2026-12-21, month start 2026-12-01
  const fri = getPeriodBoundaries('2026-12-25');
  assert.equal(fri.weekStartDay, '2026-12-21');
  assert.equal(fri.monthStartDay, '2026-12-01');
  assert.equal(fri.weekStartMs, Date.parse('2026-12-21T00:00:00+08:00'));
  assert.equal(fri.monthStartMs, Date.parse('2026-12-01T00:00:00+08:00'));

  // Sunday 2026-12-27 -> still Monday 2026-12-21
  const sun = getPeriodBoundaries('2026-12-27');
  assert.equal(sun.weekStartDay, '2026-12-21');

  // Monday 2026-12-28 -> Monday 2026-12-28
  const mon = getPeriodBoundaries('2026-12-28');
  assert.equal(mon.weekStartDay, '2026-12-28');

  // Tuesday 2026-12-01 -> Monday 2026-11-30 (crosses month boundary)
  const crossMonth = getPeriodBoundaries('2026-12-01');
  assert.equal(crossMonth.weekStartDay, '2026-11-30');
  assert.equal(crossMonth.monthStartDay, '2026-12-01');

  // Friday 2027-01-01 -> Monday 2026-12-28 (crosses year boundary)
  const crossYear = getPeriodBoundaries('2027-01-01');
  assert.equal(crossYear.weekStartDay, '2026-12-28');
  assert.equal(crossYear.monthStartDay, '2027-01-01');
});

test('projectMemberVisibility enforces public, masked, anonymous, disabled, hidden_uids, profile_public, and never leaks username', () => {
  assert.deepEqual(
    projectMemberVisibility({
      disabled: 0,
      is_hidden: false,
      leaderboard_visibility: 'public',
      huya_nick: '虎牙小明',
      display_name: '站内小明',
      username: 'secret_login',
      profile_public: 1,
    }),
    { visibility: 'public', name: '虎牙小明', profile_public: true }
  );

  // Falls back to display_name when huya_nick is blank, and to '水友' when both are blank — NEVER username
  assert.deepEqual(
    projectMemberVisibility({
      disabled: 0,
      is_hidden: false,
      leaderboard_visibility: 'public',
      huya_nick: '   ',
      display_name: '展示昵称',
      username: 'secret_login',
      profile_public: 0,
    }),
    { visibility: 'public', name: '展示昵称', profile_public: false }
  );

  assert.deepEqual(
    projectMemberVisibility({
      disabled: 0,
      is_hidden: false,
      leaderboard_visibility: 'public',
      huya_nick: '',
      display_name: '  ',
      username: 'secret_login_must_not_appear',
      profile_public: 1,
    }),
    { visibility: 'public', name: '水友', profile_public: true }
  );

  assert.deepEqual(
    projectMemberVisibility({
      disabled: 0,
      is_hidden: false,
      leaderboard_visibility: 'masked',
      huya_nick: '绝密昵称',
      display_name: '绝密展示名',
      username: 'secret_login',
      profile_public: 1,
    }),
    { visibility: 'masked', name: '匿名水友', profile_public: false }
  );

  assert.equal(
    projectMemberVisibility({
      disabled: 0,
      is_hidden: false,
      leaderboard_visibility: 'anonymous',
      huya_nick: '匿名者',
      profile_public: 1,
    }),
    null
  );

  assert.equal(
    projectMemberVisibility({
      disabled: 1,
      is_hidden: false,
      leaderboard_visibility: 'public',
      huya_nick: '封禁账号',
      profile_public: 1,
    }),
    null
  );

  assert.equal(
    projectMemberVisibility({
      disabled: 0,
      is_hidden: true,
      leaderboard_visibility: 'public',
      huya_nick: '隐藏UID账号',
      profile_public: 1,
    }),
    null
  );
});

test('buildBoardsSnapshot enforces period kinds, scores, privacy stripping, work_ids rules, and #1 ties', () => {
  const membersById = new Map([
    [1, { id: 1, huya_nick: '一号公开', display_name: 'd1', username: 'u1', leaderboard_visibility: 'public', profile_public: 1, disabled: 0, is_hidden: false }],
    [2, { id: 2, huya_nick: '二号不公开作品', display_name: 'd2', username: 'u2', leaderboard_visibility: 'public', profile_public: 0, disabled: 0, is_hidden: false }],
    [3, { id: 3, huya_nick: '三号脱敏', display_name: 'd3', username: 'u3', leaderboard_visibility: 'masked', profile_public: 1, disabled: 0, is_hidden: false }],
    [4, { id: 4, huya_nick: '四号匿名', display_name: 'd4', username: 'u4', leaderboard_visibility: 'anonymous', profile_public: 1, disabled: 0, is_hidden: false }],
    [5, { id: 5, huya_nick: '五号禁用', display_name: 'd5', username: 'u5', leaderboard_visibility: 'public', profile_public: 1, disabled: 1, is_hidden: false }],
    [6, { id: 6, huya_nick: '六号隐藏', display_name: 'd6', username: 'u6', leaderboard_visibility: 'public', profile_public: 1, disabled: 0, is_hidden: true }],
  ]);

  const { boards, leadersByKind } = buildBoardsSnapshot({
    wishes: [
      { id: 10, member_id: 1, base_likes: 3 },
      { id: 11, member_id: 1, base_likes: 0 },
      { id: 12, member_id: 2, base_likes: 5 },
      { id: 13, member_id: 3, base_likes: 5 },
      { id: 14, member_id: 4, base_likes: 99 }, // anonymous -> excluded
      { id: 15, member_id: 0, base_likes: 50 }, // guest -> excluded
    ],
    wishVotes: [
      { target_key: 'wish:10', up_count: 2 }, // member 1 total wish = 3 + 2 = 5 (3-way tie with 2 & 3!)
    ],
    stickers: [
      { id: 20, member_id: 1, downloads: 12 },
      { id: 21, member_id: 2, downloads: 8 },
      { id: 22, member_id: 5, downloads: 999 }, // disabled -> excluded
      { id: 23, member_id: 6, downloads: 888 }, // hidden -> excluded
    ],
    memes: [
      { id: 30, member_id: 1 },
      { id: 31, member_id: 1 },
      { id: 32, member_id: 2 },
      { id: 33, member_id: 3 },
    ],
    memeVotes: [
      { target_key: 'meme:30', all_up: 10, week_up: 2, month_up: 6 },
      { target_key: 'meme:31', all_up: 0, week_up: 0, month_up: 0 },
      { target_key: 'meme:32', all_up: 4, week_up: 4, month_up: 4 },
      { target_key: 'meme:33', all_up: 7, week_up: 0, month_up: 3 },
    ],
    checkins: [
      { voter_key: 'm:1', side: 'love', all_days: 15, week_days: 3, month_days: 10 },
      { voter_key: 'm:2', side: 'love', all_days: 15, week_days: 5, month_days: 8 },
      { voter_key: 'm:3', side: 'devil', all_days: 4, week_days: 1, month_days: 2 },
      { voter_key: 'v:guest123', side: 'love', all_days: 99, week_days: 7, month_days: 30 }, // guest ignored
    ],
    membersById,
  });

  // Domain registries: wish & sticker MUST NOT appear in week or month
  assert.deepEqual(Object.keys(boards.all), [...PERIOD_KINDS.all]);
  assert.deepEqual(Object.keys(boards.week), [...PERIOD_KINDS.week]);
  assert.deepEqual(Object.keys(boards.month), [...PERIOD_KINDS.month]);
  assert.equal(Object.hasOwn(boards.week, 'wish'), false);
  assert.equal(Object.hasOwn(boards.week, 'sticker'), false);
  assert.equal(Object.hasOwn(boards.month, 'wish'), false);
  assert.equal(Object.hasOwn(boards.month, 'sticker'), false);

  // Wish board: 3-way tie at 5, sorted by memberId ASC -> [1, 2, 3], only member 1 has profile_public + work_ids
  assert.deepEqual(boards.all.wish, [
    { name: '一号公开', visibility: 'public', score: 5, profile_public: true, work_ids: [11, 10] },
    { name: '二号不公开作品', visibility: 'public', score: 5 },
    { name: '匿名水友', visibility: 'masked', score: 5 },
  ]);
  assert.deepEqual([...leadersByKind.get('wish')], [1, 2, 3]);

  // Sticker board: disabled & hidden filtered out
  assert.deepEqual(boards.all.sticker, [
    { name: '一号公开', visibility: 'public', score: 12, profile_public: true, work_ids: [20] },
    { name: '二号不公开作品', visibility: 'public', score: 8 },
  ]);
  assert.deepEqual([...leadersByKind.get('sticker')], [1]);

  // Meme boards across all / week / month
  assert.deepEqual(boards.all.meme, [
    { name: '一号公开', visibility: 'public', score: 10, profile_public: true, work_ids: [31, 30] },
    { name: '匿名水友', visibility: 'masked', score: 7 },
    { name: '二号不公开作品', visibility: 'public', score: 4 },
  ]);
  assert.deepEqual(boards.week.meme, [
    { name: '二号不公开作品', visibility: 'public', score: 4 },
    { name: '一号公开', visibility: 'public', score: 2, profile_public: true, work_ids: [30] },
  ]);
  assert.deepEqual(boards.month.meme, [
    { name: '一号公开', visibility: 'public', score: 6, profile_public: true, work_ids: [30] },
    { name: '二号不公开作品', visibility: 'public', score: 4 },
    { name: '匿名水友', visibility: 'masked', score: 3 },
  ]);

  // Love & devil boards NEVER emit profile_public or work_ids
  assert.deepEqual(boards.all.love, [
    { name: '一号公开', visibility: 'public', score: 15 },
    { name: '二号不公开作品', visibility: 'public', score: 15 },
  ]);
  assert.deepEqual(boards.week.love, [
    { name: '二号不公开作品', visibility: 'public', score: 5 },
    { name: '一号公开', visibility: 'public', score: 3 },
  ]);
  assert.deepEqual(boards.all.devil, [
    { name: '匿名水友', visibility: 'masked', score: 4 },
  ]);
  assert.deepEqual([...leadersByKind.get('love')], [1, 2]);
  assert.deepEqual([...leadersByKind.get('devil')], [3]);

  // Ensure no private fields leak into any board row
  for (const period of Object.keys(boards)) {
    for (const kind of Object.keys(boards[period])) {
      for (const row of boards[period][kind]) {
        assert.equal(Object.hasOwn(row, 'member_id'), false);
        assert.equal(Object.hasOwn(row, 'memberId'), false);
        assert.equal(Object.hasOwn(row, 'username'), false);
        assert.equal(Object.hasOwn(row, 'huya_uid'), false);
        assert.equal(Object.hasOwn(row, 'ip_hash'), false);
      }
    }
  }
});

test('buildMemberSummary aggregates all 6 post kinds, stats, counts, titles, and empty posts array', () => {
  const leadersByKind = new Map([
    ['wish', new Set([7, 9])],
    ['sticker', new Set([9])],
    ['meme', new Set([7])],
    ['love', new Set()],
    ['devil', new Set([7])],
  ]);

  const summary = buildMemberSummary({
    memberId: 7,
    wallNotes: [
      { id: 101, content: `${WISH_PREFIX}想看打排骨`, base_likes: 3, created_at: 5000 },
      { id: 102, content: '普通应援留言', base_likes: 20, created_at: 6000 },
    ],
    galleryItems: [
      { id: 201, kind: 'sticker', downloads: 14, created_at: 7000 },
      { id: 202, kind: 'wallpaper', downloads: 99, created_at: 4000 },
      { id: 203, kind: 'fanart', downloads: 50, created_at: 3000 },
    ],
    memes: [
      { id: 301, created_at: 8000 },
      { id: 302, created_at: 2000 },
    ],
    clips: [
      { id: 401, created_at: 9000 },
    ],
    checkins: [
      { side: 'love', days: 4 },
      { side: 'devil', days: 9 },
    ],
    voteCounts: new Map([
      ['wish:101', 5],
      ['meme:301', 11],
      ['meme:302', 2],
    ]),
    leadersByKind,
  });

  assert.deepEqual(summary, {
    member_id: 7,
    stats: { wish: 8, sticker: 14, meme: 13, love: 4, devil: 9 },
    counts: { wish: 1, sticker: 1, meme: 2 },
    titles: ['wish', 'meme', 'devil'],
    posts: ['clip:401', 'meme:301', 'sticker:201', 'wall:102', 'wish:101', 'gallery:202', 'gallery:203', 'meme:302'],
  });

  // Authenticated member with zero posts gets posts: [] and zero stats/counts
  const empty = buildMemberSummary({ memberId: 88, leadersByKind });
  assert.deepEqual(empty, {
    member_id: 88,
    stats: { wish: 0, sticker: 0, meme: 0, love: 0, devil: 0 },
    counts: { wish: 0, sticker: 0, meme: 0 },
    titles: [],
    posts: [],
  });

  // Verify constants
  assert.equal(POST_LIMIT, 500);
  assert.equal(BOARD_LIMIT, 100);
  assert.deepEqual([...BOARD_KINDS], ['wish', 'sticker', 'meme', 'love', 'devil']);
  assert.deepEqual([...WORK_BOARD_KINDS], ['wish', 'sticker', 'meme']);
});

test('createKevinContributorsService coalesces concurrent board loads and guards against stale in-flight writes after invalidate', async () => {
  let loadCount = 0;
  let releaseFirst;
  const firstGate = new Promise((resolve) => { releaseFirst = resolve; });
  let stickerDownloads = 5;

  const fakeDb = {
    async qAll(sql) {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s.includes('FROM gallery_items') && s.includes("kind = 'sticker'")) {
        loadCount += 1;
        const snapshotDownloads = stickerDownloads;
        if (loadCount === 1) await firstGate;
        return [{ id: 1, member_id: 10, downloads: snapshotDownloads }];
      }
      if (s.includes('FROM member_users')) {
        return [{ id: 10, huya_nick: '凯文粉', display_name: '', leaderboard_visibility: 'public', profile_public: 1, disabled: 0, is_hidden: false }];
      }
      return [];
    },
  };

  let clock = 1000;
  const svc = createKevinContributorsService({
    db: fakeDb,
    beijingDayStr: () => '2026-12-25',
    now: () => clock,
    ttlMs: 15000,
  });

  // Two concurrent reads share the same single-flight load
  const p1 = svc.buildResponse({ slug: 'kevin', dayKey: '2026-12-25' });
  const p2 = svc.buildResponse({ slug: 'kevin', dayKey: '2026-12-25' });
  assert.equal(loadCount, 1);

  // Invalidate while p1/p2 are still in flight and mutate underlying data
  stickerDownloads = 99;
  svc.invalidate('kevin');

  // New request after invalidation starts a fresh epoch load immediately
  const fresh = await svc.buildResponse({ slug: 'kevin', dayKey: '2026-12-25' });
  assert.equal(fresh.boards.all.sticker[0].score, 99);
  assert.equal(Object.hasOwn(fresh, 'me'), false);
  assert.equal(loadCount, 2);

  // Release the stale in-flight load (score 5): it must NOT overwrite the fresher cached snapshot (score 99)
  releaseFirst();
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1.boards.all.sticker[0].score, 5);
  assert.equal(r2.boards.all.sticker[0].score, 5);

  // Subsequent call within TTL still serves the fresh epoch (99) without querying DB again
  const cached = await svc.buildResponse({ slug: 'kevin', dayKey: '2026-12-25' });
  assert.equal(cached.boards.all.sticker[0].score, 99);
  assert.equal(loadCount, 2);

  // After TTL expires, it reloads
  clock += 16000;
  stickerDownloads = 120;
  const reloaded = await svc.buildResponse({ slug: 'kevin', dayKey: '2026-12-25' });
  assert.equal(reloaded.boards.all.sticker[0].score, 120);
  assert.equal(loadCount, 3);
});

function hashIp(ip) {
  return crypto.createHash('sha1').update(String(ip || 'unknown')).digest('hex').slice(0, 12);
}

function beijingDay(ms = Date.now()) {
  const d = new Date(ms + 8 * 3600 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function makeRateLimiter() {
  const buckets = new Map();
  const checkRateLimit = (key, bucket, limit, windowMs) => {
    const now = Date.now();
    const k = `${bucket}:${key}`;
    let entry = buckets.get(k);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(k, entry);
    }
    entry.count += 1;
    return entry.count <= limit;
  };
  const checkRateLimitInfo = (key, bucket, limit, windowMs) => {
    const ok = checkRateLimit(key, bucket, limit, windowMs);
    return { ok, retryAfterSec: ok ? 0 : 60, remaining: ok ? 1 : 0 };
  };
  return { buckets, reset() { buckets.clear(); }, checkRateLimit, checkRateLimitInfo };
}

function createCosmosMemoryDb() {
  const now = Date.now();
  const today = beijingDay(now);
  const state = {
    star_profiles: STAR_ROSTER.map((s) => ({
      ...s,
      tags_json: JSON.stringify(s.tags || []),
      cover_url: '',
      schedule_json: '',
      notices_json: '',
      persona_json: '',
      milestones_json: '',
      updated_at: now,
    })),
    admin_users: [
      { id: 1, username: 'admin', display_name: '总站长', role: 'super_admin', allowed_stars: '["*"]', disabled: 0 },
    ],
    admin_sessions: [
      { token: 'adm_tok_0000000000000000000000000001', admin_id: 1, expires_at: now + 86400_000 },
    ],
    member_users: [
      {
        id: 101,
        username: 'login_alice_secret',
        username_lower: 'login_alice_secret',
        display_name: '阿丽丝',
        huya_uid: '900101',
        huya_nick: '虎牙阿丽丝',
        huya_avatar: '',
        bound_at: now - 10000,
        leaderboard_visibility: 'public',
        profile_public: 1,
        disabled: 0,
        created_at: now - 10000,
        last_login_at: now,
        updated_at: now,
      },
      {
        id: 202,
        username: 'login_bob_secret',
        username_lower: 'login_bob_secret',
        display_name: '鲍勃',
        huya_uid: '900202',
        huya_nick: '虎牙鲍勃',
        huya_avatar: '',
        bound_at: now - 10000,
        leaderboard_visibility: 'masked',
        profile_public: 1,
        disabled: 0,
        created_at: now - 10000,
        last_login_at: now,
        updated_at: now,
      },
    ],
    member_sessions: [
      { token: 'mem_tok_alice_00000000000000000001', member_id: 101, expires_at: now + 86400_000 },
      { token: 'mem_tok_bob_0000000000000000000002', member_id: 202, expires_at: now + 86400_000 },
    ],
    hidden_uids: new Set(),
    banned_ips: new Map(),
    wall_notes: [
      { id: 1, star_slug: 'kevin', nick: '虎牙阿丽丝', content: `${WISH_PREFIX}想看打排骨`, pinned: 0, likes: 4, status: 'approved', member_id: 101, member_verified: 1, created_at: now - 50000, cosmetics: [] },
      { id: 2, star_slug: 'kevin', nick: '虎牙阿丽丝', content: '凯文加油普通留言', pinned: 0, likes: 3, status: 'approved', member_id: 101, member_verified: 1, created_at: now - 40000, cosmetics: [] },
      // Old guest post sharing Member A's exact nickname -> must NOT be claimed by Member A
      { id: 3, star_slug: 'kevin', nick: '虎牙阿丽丝', content: `${WISH_PREFIX}游客同名旧许愿`, pinned: 0, likes: 99, status: 'approved', member_id: 0, member_verified: 0, created_at: now - 30000, cosmetics: [] },
      { id: 4, star_slug: 'kevin', nick: '未审核路人', content: '被下架留言', pinned: 0, likes: 0, status: 'rejected', member_id: 0, member_verified: 0, created_at: now - 20000, cosmetics: [] },
    ],
    gallery_items: [
      { id: 11, star_slug: 'kevin', kind: 'sticker', title: '扎啤表情包', image_url: '/uploads/s1.webp', aspect: 'square', tags: '', author_nick: '虎牙阿丽丝', source_url: '', downloads: 10, likes: 0, status: 'approved', member_id: 101, member_verified: 1, created_at: now - 35000 },
      { id: 12, star_slug: 'kevin', kind: 'wallpaper', title: '壁纸一张', image_url: '/uploads/w1.webp', aspect: 'desktop', tags: '', author_nick: '虎牙阿丽丝', source_url: '', downloads: 5, likes: 0, status: 'approved', member_id: 101, member_verified: 1, created_at: now - 34000 },
      { id: 13, star_slug: 'kevin', kind: 'sticker', title: '鲍勃表情包', image_url: '/uploads/s2.webp', aspect: 'square', tags: '', author_nick: '虎牙鲍勃', source_url: '', downloads: 6, likes: 0, status: 'approved', member_id: 202, member_verified: 1, created_at: now - 33000 },
    ],
    memes: [
      { id: 21, star_slug: 'kevin', term: '阿丽丝梗', meaning: '测试解释', category: '弹幕黑话', example: '', author_nick: '虎牙阿丽丝', status: 'approved', member_id: 101, member_verified: 1, created_at: now - 25000 },
      { id: 22, star_slug: 'kevin', term: '鲍勃梗', meaning: '测试解释2', category: '弹幕黑话', example: '', author_nick: '虎牙鲍勃', status: 'approved', member_id: 202, member_verified: 1, created_at: now - 24000 },
    ],
    clips: [
      { id: 31, star_slug: 'kevin', title: '阿丽丝切片', platform: 'bilibili', url: 'https://www.bilibili.com/video/BV1xx411c7mD', cover_url: '', duration: '01:00', tags: '', featured: 0, author_nick: '虎牙阿丽丝', status: 'approved', bvid: 'BV1xx411c7mD', description: '', play_count: 100, pub_ts: 0, source: 'manual', member_id: 101, member_verified: 1, created_at: now - 15000 },
    ],
    star_checkins: [
      { star_slug: 'kevin', day_key: '2026-12-01', voter_key: 'm:101', side: 'love', created_at: now - 86400_000 * 10 },
      { star_slug: 'kevin', day_key: today, voter_key: 'm:202', side: 'devil', created_at: now - 1000 },
    ],
    star_clip_likes: [],
    star_votes: [
      { star_slug: 'kevin', target_key: 'wish:1', voter_key: 'm:202', vote: 'up', updated_at: now - 5000 },
      { star_slug: 'kevin', target_key: 'meme:21', voter_key: 'm:202', vote: 'up', updated_at: now - 5000 },
    ],
    stats: { qGet: 0, qAll: 0, qRun: 0, memberSessionQueries: 0 },
  };

  const norm = (sql) => String(sql).replace(/\s+/g, ' ').trim();
  const db = {
    state,
    resetStats() {
      state.stats.qGet = 0;
      state.stats.qAll = 0;
      state.stats.qRun = 0;
      state.stats.memberSessionQueries = 0;
    },
    async withTx(fn) {
      return await fn(db);
    },
    async qGet(sql, ...params) {
      state.stats.qGet += 1;
      const s = norm(sql);
      if (s === 'SELECT COUNT(*) AS c FROM admin_users') return { c: state.admin_users.length };
      if (s === 'SELECT COUNT(*) AS c FROM wall_notes') return { c: state.wall_notes.length };
      if (s.includes('FROM member_sessions s JOIN member_users u')) {
        state.stats.memberSessionQueries += 1;
        const sess = state.member_sessions.find((x) => x.token === params[0]);
        if (!sess) return null;
        const u = state.member_users.find((x) => x.id === sess.member_id);
        return u ? { ...u, token: sess.token, expires_at: sess.expires_at } : null;
      }
      if (s.includes('FROM admin_sessions s JOIN admin_users u')) {
        const sess = state.admin_sessions.find((x) => x.token === params[0]);
        if (!sess) return null;
        const u = state.admin_users.find((x) => x.id === sess.admin_id);
        return u ? { ...u, token: sess.token, expires_at: sess.expires_at } : null;
      }
      if (s.startsWith('SELECT ip_hash, reason, expires_at FROM banned_ips')) {
        const row = state.banned_ips.get(params[0]);
        return row && row.expires_at > params[1] ? row : null;
      }
      if (s === 'SELECT * FROM star_profiles WHERE slug = ?') {
        return state.star_profiles.find((p) => p.slug === params[0]) || null;
      }
      if (s === 'SELECT side FROM star_checkins WHERE star_slug = ? AND day_key = ? AND voter_key = ?') {
        const row = state.star_checkins.find((c) => c.star_slug === params[0] && c.day_key === params[1] && c.voter_key === params[2]);
        return row ? { side: row.side } : null;
      }
      if (s === "SELECT id, star_slug, likes FROM wall_notes WHERE id = ? AND status = 'approved'") {
        const row = state.wall_notes.find((n) => n.id === params[0] && n.status === 'approved');
        return row ? { id: row.id, star_slug: row.star_slug, likes: row.likes } : null;
      }
      if (s === "SELECT likes FROM wall_notes WHERE id = ? AND status = 'approved'") {
        const row = state.wall_notes.find((n) => n.id === params[0] && n.status === 'approved');
        return row ? { likes: row.likes } : null;
      }
      if (s === "SELECT likes FROM wall_notes WHERE id = ? AND star_slug = ? AND status = 'approved'") {
        const row = state.wall_notes.find((n) => n.id === params[0] && n.star_slug === params[1] && n.status === 'approved');
        return row ? { likes: row.likes } : null;
      }
      if (s === "SELECT id FROM memes WHERE id = ? AND star_slug = ? AND status = 'approved'") {
        const row = state.memes.find((m) => m.id === params[0] && m.star_slug === params[1] && m.status === 'approved');
        return row ? { id: row.id } : null;
      }
      if (s.startsWith('INSERT INTO star_votes (star_slug, target_key, voter_key, vote, updated_at)') && s.includes('DO NOTHING RETURNING 1')) {
        const [starSlug, targetKey, voterKey, updatedAt] = params;
        const exists = state.star_votes.find((v) => v.star_slug === starSlug && v.target_key === targetKey && v.voter_key === voterKey);
        if (exists) return undefined;
        state.star_votes.push({ star_slug: starSlug, target_key: targetKey, voter_key: voterKey, vote: 'up', updated_at: updatedAt });
        return { inserted: 1 };
      }
      if (s === "UPDATE wall_notes SET likes = likes + 1 WHERE id = ? AND status = 'approved' RETURNING likes") {
        const row = state.wall_notes.find((n) => n.id === params[0] && n.status === 'approved');
        if (!row) return undefined;
        row.likes += 1;
        return { likes: row.likes };
      }
      if (s === 'SELECT downloads AS v FROM gallery_items WHERE id = ?') {
        const row = state.gallery_items.find((g) => g.id === params[0]);
        return row ? { v: row.downloads } : null;
      }
      if (s === 'SELECT likes AS v FROM gallery_items WHERE id = ?') {
        const row = state.gallery_items.find((g) => g.id === params[0]);
        return row ? { v: row.likes } : null;
      }
      if (s.startsWith('UPDATE member_users SET leaderboard_visibility = ?, profile_public = ?, updated_at = ? WHERE id = ? RETURNING')) {
        const [vis, pub, updatedAt, id] = params;
        const u = state.member_users.find((x) => x.id === id);
        if (!u) return null;
        u.leaderboard_visibility = vis;
        u.profile_public = pub;
        u.updated_at = updatedAt;
        return { ...u };
      }
      if (s === 'SELECT * FROM wall_notes WHERE id = ?') {
        return state.wall_notes.find((n) => n.id === params[0]) || null;
      }
      if (s === 'SELECT * FROM gallery_items WHERE id = ?') {
        return state.gallery_items.find((g) => g.id === params[0]) || null;
      }
      if (s === 'SELECT * FROM memes WHERE id = ?') {
        return state.memes.find((m) => m.id === params[0]) || null;
      }
      return null;
    },
    async qAll(sql, ...params) {
      state.stats.qAll += 1;
      const s = norm(sql);
      if (s.startsWith('SELECT id, term, meaning, category, example, author_nick, member_verified, created_at FROM memes')) {
        return state.memes.filter((m) => m.star_slug === params[0] && m.status === 'approved').map((m) => ({ ...m }));
      }
      if (s.startsWith('SELECT id, title, platform, url, cover_url, duration, tags, featured, author_nick')) {
        return state.clips.filter((c) => c.star_slug === params[0] && c.status === 'approved').map((c) => ({ ...c }));
      }
      if (s.startsWith('SELECT id, kind, title, image_url, aspect, tags, author_nick, source_url, downloads, likes')) {
        return state.gallery_items.filter((g) => g.star_slug === params[0] && g.status === 'approved').map((g) => ({ ...g }));
      }
      if (s.startsWith('SELECT id, nick, content, pinned, likes, member_verified, created_at') && s.includes('FROM wall_notes')) {
        return state.wall_notes.filter((n) => n.star_slug === params[0] && n.status === 'approved').map((n) => ({
          id: n.id, nick: n.nick, content: n.content, pinned: n.pinned, likes: n.likes,
          member_verified: n.member_verified, created_at: n.created_at, cosmetics: n.cosmetics || [],
        }));
      }
      if (s.startsWith('SELECT slug, room_id, name, badge_name, is_core, theme_key, accent_color FROM star_profiles')) {
        return state.star_profiles.map((p) => ({
          slug: p.slug, room_id: p.room_id, name: p.name, badge_name: p.badge_name,
          is_core: p.is_core, theme_key: p.theme_key, accent_color: p.accent_color,
        }));
      }
      if (s === 'SELECT side, COUNT(*)::int AS c FROM star_checkins WHERE star_slug = ? AND day_key = ? GROUP BY side') {
        const counts = new Map();
        for (const c of state.star_checkins) {
          if (c.star_slug === params[0] && c.day_key === params[1]) {
            counts.set(c.side, (counts.get(c.side) || 0) + 1);
          }
        }
        return [...counts.entries()].map(([side, c]) => ({ side, c }));
      }
      if (s === 'SELECT clip_key, COUNT(*)::int AS c FROM star_clip_likes WHERE star_slug = ? GROUP BY clip_key') {
        return [];
      }
      if (s === "SELECT target_key, vote, COUNT(*)::int AS c FROM star_votes WHERE star_slug = ? AND target_key NOT LIKE 'wall:%' GROUP BY target_key, vote") {
        const counts = new Map();
        for (const v of state.star_votes) {
          if (v.star_slug === params[0] && !v.target_key.startsWith('wall:')) {
            const k = `${v.target_key}|${v.vote}`;
            counts.set(k, (counts.get(k) || 0) + 1);
          }
        }
        return [...counts.entries()].map(([k, c]) => {
          const [target_key, vote] = k.split('|');
          return { target_key, vote, c };
        });
      }
      if (s === 'SELECT clip_key FROM star_clip_likes WHERE star_slug = ? AND voter_key = ?') {
        return state.star_clip_likes.filter((x) => x.star_slug === params[0] && x.voter_key === params[1]).map((x) => ({ clip_key: x.clip_key }));
      }
      if (s === 'SELECT target_key, vote FROM star_votes WHERE star_slug = ? AND voter_key = ?') {
        return state.star_votes.filter((v) => v.star_slug === params[0] && v.voter_key === params[1]).map((v) => ({ target_key: v.target_key, vote: v.vote }));
      }
      if (s === 'SELECT vote, COUNT(*)::int AS c FROM star_votes WHERE star_slug = ? AND target_key = ? GROUP BY vote') {
        const counts = new Map();
        for (const v of state.star_votes) {
          if (v.star_slug === params[0] && v.target_key === params[1]) {
            counts.set(v.vote, (counts.get(v.vote) || 0) + 1);
          }
        }
        return [...counts.entries()].map(([vote, c]) => ({ vote, c }));
      }
      // Kevin contributors boards SQL loaders
      if (s.startsWith("SELECT id, member_id, GREATEST(0, likes)::int AS base_likes FROM wall_notes WHERE star_slug = ? AND status = 'approved' AND member_id > 0 AND content LIKE ?")) {
        const prefix = String(params[1] || '').replace(/%$/, '');
        return state.wall_notes
          .filter((n) => n.star_slug === params[0] && n.status === 'approved' && n.member_id > 0 && String(n.content).startsWith(prefix))
          .map((n) => ({ id: n.id, member_id: n.member_id, base_likes: Math.max(0, n.likes) }));
      }
      if (s.startsWith("SELECT id, member_id, GREATEST(0, downloads)::int AS downloads FROM gallery_items WHERE star_slug = ? AND kind = 'sticker' AND status = 'approved' AND member_id > 0")) {
        return state.gallery_items
          .filter((g) => g.star_slug === params[0] && g.kind === 'sticker' && g.status === 'approved' && g.member_id > 0)
          .map((g) => ({ id: g.id, member_id: g.member_id, downloads: Math.max(0, g.downloads) }));
      }
      if (s.startsWith("SELECT id, member_id FROM memes WHERE star_slug = ? AND status = 'approved' AND member_id > 0")) {
        return state.memes
          .filter((m) => m.star_slug === params[0] && m.status === 'approved' && m.member_id > 0)
          .map((m) => ({ id: m.id, member_id: m.member_id }));
      }
      if (s.includes("FROM star_votes WHERE star_slug = ? AND vote = 'up' AND (target_key LIKE 'wish:%' OR target_key LIKE 'meme:%')")) {
        const [weekStartMs, monthStartMs, slug] = params;
        const map = new Map();
        for (const v of state.star_votes) {
          if (v.star_slug !== slug || v.vote !== 'up') continue;
          if (!v.target_key.startsWith('wish:') && !v.target_key.startsWith('meme:')) continue;
          const cur = map.get(v.target_key) || { target_key: v.target_key, all_up: 0, week_up: 0, month_up: 0 };
          cur.all_up += 1;
          if (v.updated_at >= weekStartMs) cur.week_up += 1;
          if (v.updated_at >= monthStartMs) cur.month_up += 1;
          map.set(v.target_key, cur);
        }
        return [...map.values()];
      }
      if (s.includes("FROM star_checkins WHERE star_slug = ? AND voter_key LIKE 'm:%' AND side IN ('love', 'devil')")) {
        const [weekStartDay, monthStartDay, slug] = params;
        const map = new Map();
        for (const c of state.star_checkins) {
          if (c.star_slug !== slug || !c.voter_key.startsWith('m:') || !['love', 'devil'].includes(c.side)) continue;
          const key = `${c.voter_key}|${c.side}`;
          const cur = map.get(key) || { voter_key: c.voter_key, side: c.side, all_days: 0, week_days: 0, month_days: 0 };
          cur.all_days += 1;
          if (c.day_key >= weekStartDay) cur.week_days += 1;
          if (c.day_key >= monthStartDay) cur.month_days += 1;
          map.set(key, cur);
        }
        return [...map.values()];
      }
      if (s.includes('FROM member_users u WHERE u.id = ANY(?::bigint[])')) {
        const idSet = new Set(params[0]);
        return state.member_users
          .filter((u) => idSet.has(u.id))
          .map((u) => ({
            id: u.id,
            display_name: u.display_name,
            huya_nick: u.huya_nick,
            leaderboard_visibility: u.leaderboard_visibility,
            profile_public: u.profile_public,
            disabled: u.disabled,
            is_hidden: Boolean(u.huya_uid && state.hidden_uids.has(u.huya_uid)),
          }));
      }
      // Kevin contributors personal summary SQL loaders
      if (s.startsWith("SELECT id, content, GREATEST(0, likes)::int AS base_likes, created_at FROM wall_notes WHERE star_slug = ? AND member_id = ? AND status = 'approved'")) {
        return state.wall_notes
          .filter((n) => n.star_slug === params[0] && n.member_id === params[1] && n.status === 'approved')
          .map((n) => ({ id: n.id, content: n.content, base_likes: Math.max(0, n.likes), created_at: n.created_at }));
      }
      if (s.startsWith("SELECT id, kind, GREATEST(0, downloads)::int AS downloads, created_at FROM gallery_items WHERE star_slug = ? AND member_id = ? AND status = 'approved'")) {
        return state.gallery_items
          .filter((g) => g.star_slug === params[0] && g.member_id === params[1] && g.status === 'approved')
          .map((g) => ({ id: g.id, kind: g.kind, downloads: Math.max(0, g.downloads), created_at: g.created_at }));
      }
      if (s.startsWith("SELECT id, created_at FROM memes WHERE star_slug = ? AND member_id = ? AND status = 'approved'")) {
        return state.memes
          .filter((m) => m.star_slug === params[0] && m.member_id === params[1] && m.status === 'approved')
          .map((m) => ({ id: m.id, created_at: m.created_at }));
      }
      if (s.startsWith("SELECT id, created_at FROM clips WHERE star_slug = ? AND member_id = ? AND status = 'approved'")) {
        return state.clips
          .filter((c) => c.star_slug === params[0] && c.member_id === params[1] && c.status === 'approved')
          .map((c) => ({ id: c.id, created_at: c.created_at }));
      }
      if (s.startsWith("SELECT side, COUNT(*)::int AS days FROM star_checkins WHERE star_slug = ? AND voter_key = ? AND side IN ('love', 'devil') GROUP BY side")) {
        const map = new Map();
        for (const c of state.star_checkins) {
          if (c.star_slug === params[0] && c.voter_key === params[1] && ['love', 'devil'].includes(c.side)) {
            map.set(c.side, (map.get(c.side) || 0) + 1);
          }
        }
        return [...map.entries()].map(([side, days]) => ({ side, days }));
      }
      if (s.startsWith("SELECT target_key, COUNT(*)::int AS up_count FROM star_votes WHERE star_slug = ? AND vote = 'up' AND target_key = ANY(?::text[]) GROUP BY target_key")) {
        const keySet = new Set(params[1]);
        const map = new Map();
        for (const v of state.star_votes) {
          if (v.star_slug === params[0] && v.vote === 'up' && keySet.has(v.target_key)) {
            map.set(v.target_key, (map.get(v.target_key) || 0) + 1);
          }
        }
        return [...map.entries()].map(([target_key, up_count]) => ({ target_key, up_count }));
      }
      return [];
    },
    async qRun(sql, ...params) {
      state.stats.qRun += 1;
      const s = norm(sql);
      if (s.startsWith('INSERT INTO star_checkins')) {
        const [starSlug, dayKey, voterKey, side, createdAt] = params;
        const exists = state.star_checkins.find((c) => c.star_slug === starSlug && c.day_key === dayKey && c.voter_key === voterKey);
        if (!exists) {
          state.star_checkins.push({ star_slug: starSlug, day_key: dayKey, voter_key: voterKey, side, created_at: createdAt });
          return { rowCount: 1 };
        }
        return { rowCount: 0 };
      }
      if (s.startsWith('INSERT INTO star_votes') && s.includes('ON CONFLICT')) {
        const [starSlug, targetKey, voterKey, vote, updatedAt] = params;
        const existing = state.star_votes.find((v) => v.star_slug === starSlug && v.target_key === targetKey && v.voter_key === voterKey);
        if (existing) {
          existing.vote = vote;
          existing.updated_at = updatedAt;
        } else {
          state.star_votes.push({ star_slug: starSlug, target_key: targetKey, voter_key: voterKey, vote, updated_at: updatedAt });
        }
        return { rowCount: 1 };
      }
      if (s === 'DELETE FROM star_votes WHERE star_slug = ? AND target_key = ? AND voter_key = ?') {
        const before = state.star_votes.length;
        state.star_votes = state.star_votes.filter((v) => !(v.star_slug === params[0] && v.target_key === params[1] && v.voter_key === params[2]));
        return { rowCount: before - state.star_votes.length };
      }
      if (s === "UPDATE gallery_items SET downloads = downloads + 1 WHERE id = ? AND status = 'approved'") {
        const row = state.gallery_items.find((g) => g.id === params[0] && g.status === 'approved');
        if (row) { row.downloads += 1; return { rowCount: 1 }; }
        return { rowCount: 0 };
      }
      if (s === "UPDATE wall_notes SET status = 'rejected' WHERE id = ?") {
        const row = state.wall_notes.find((n) => n.id === params[0]);
        if (row) { row.status = 'rejected'; return { rowCount: 1 }; }
        return { rowCount: 0 };
      }
      if (s === "UPDATE gallery_items SET status = 'rejected' WHERE id = ?") {
        const row = state.gallery_items.find((g) => g.id === params[0]);
        if (row) { row.status = 'rejected'; return { rowCount: 1 }; }
        return { rowCount: 0 };
      }
      return { rowCount: 0 };
    },
  };
  return db;
}

async function startCosmosHarness(t) {
  const dataDir = mkdtempSync(join(tmpdir(), 'nncm-kevin-contrib-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));

  const db = createCosmosMemoryDb();
  const rl = makeRateLimiter();
  const service = await createCosmosService({
    db,
    dataDir,
    getLiveOverviewToday: async () => ({ rooms: [], totals: {}, generated_at: Date.now(), validUntil: Date.now() + 30000 }),
    getLivePulse: async () => ({ chats: [], gifts: [] }),
    checkRateLimit: rl.checkRateLimit,
    checkRateLimitInfo: rl.checkRateLimitInfo,
    getClientIp: (req) => String(req.headers['x-test-ip'] || '127.0.0.1'),
    log: () => {},
  });
  t.after(() => service.close());

  function sendJson(res, status, body, extraHeaders = null) {
    const payload = typeof body === 'string' ? body : JSON.stringify(body);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': res.getHeader('Cache-Control') === 'private, no-store' ? 'private, no-store' : 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      ...(extraHeaders || {}),
    });
    res.end(payload);
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
      const handled = await service.handleRequest(req, res, url, url.pathname, sendJson);
      if (!handled) sendJson(res, 404, { error: 'not found' });
    } catch (err) {
      if (!res.headersSent) sendJson(res, 500, { error: String(err && err.message || err) });
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function request({ method = 'GET', path = '/api/cosmos/star/kevin', body, headers = {}, skipDefaultOrigin = false } = {}) {
    const hdrs = { ...headers };
    let payload;
    if (body !== undefined) {
      payload = JSON.stringify(body);
      hdrs['Content-Type'] = 'application/json';
    }
    if (method === 'POST' && !skipDefaultOrigin && hdrs.Origin === undefined && hdrs.origin === undefined) {
      hdrs.Origin = baseUrl;
    }
    const res = await fetch(`${baseUrl}${path}`, { method, headers: hdrs, body: payload });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, headers: res.headers, json, text };
  }

  return { db, rl, service, baseUrl, request };
}

test('GET /api/cosmos/star/kevin enforces guest omission, per-member isolation, no guest-post claiming, and single session lookup', async (t) => {
  const { db, request } = await startCosmosHarness(t);
  const aliceCookie = 'nn_member_sid=mem_tok_alice_00000000000000000001';
  const bobCookie = 'nn_member_sid=mem_tok_bob_0000000000000000000002';

  // 1. Guest response omits contributors.me and omits liked on notes
  const g1 = await request({ path: '/api/cosmos/star/kevin' });
  assert.equal(g1.status, 200);
  assert.equal(g1.headers.get('cache-control'), 'private, no-store');
  assert.equal(Object.hasOwn(g1.json.contributors, 'me'), false);
  for (const n of g1.json.notes) {
    assert.equal(Object.hasOwn(n, 'liked'), false, 'guest notes must not include liked field');
  }
  assert.deepEqual(g1.json.contributors.boards.all.wish, [
    { name: '虎牙阿丽丝', visibility: 'public', score: 5, profile_public: true, work_ids: [1] },
  ]);
  assert.equal(Object.hasOwn(g1.json.contributors.boards.week, 'wish'), false);
  assert.equal(Object.hasOwn(g1.json.contributors.boards.week, 'sticker'), false);

  // 2. Member A (Alice): single member_sessions lookup, gets only her own posts & stats (NOT guest post #3 with same nick!)
  db.resetStats();
  const a1 = await request({ path: '/api/cosmos/star/kevin', headers: { Cookie: aliceCookie } });
  assert.equal(a1.status, 200);
  assert.equal(a1.headers.get('cache-control'), 'private, no-store');
  assert.equal(db.state.stats.memberSessionQueries, 1, 'should consolidate getMemberFromReq to a single query');
  assert.deepEqual(a1.json.contributors.me, {
    member_id: 101,
    stats: { wish: 5, sticker: 10, meme: 1, love: 1, devil: 0 },
    counts: { wish: 1, sticker: 1, meme: 1 },
    titles: ['wish', 'sticker', 'meme', 'love'],
    posts: ['clip:31', 'meme:21', 'gallery:12', 'sticker:11', 'wall:2', 'wish:1'],
  });
  assert.equal(a1.json.contributors.me.posts.includes('wish:3'), false, 'same-nickname guest post must never be claimed');
  for (const n of a1.json.notes) {
    assert.equal(n.liked, false);
  }

  // 3. Member B (Bob): isolated summary, masked visibility on boards
  const b1 = await request({ path: '/api/cosmos/star/kevin', headers: { Cookie: bobCookie } });
  assert.equal(b1.status, 200);
  assert.deepEqual(b1.json.contributors.me, {
    member_id: 202,
    stats: { wish: 0, sticker: 6, meme: 0, love: 0, devil: 1 },
    counts: { wish: 0, sticker: 1, meme: 1 },
    titles: ['devil'],
    posts: ['meme:22', 'sticker:13'],
  });

  // 4. Subsequent guest GET must still NOT see liked on notes (proving starCache was never mutated)
  const g2 = await request({ path: '/api/cosmos/star/kevin' });
  assert.equal(g2.status, 200);
  assert.equal(Object.hasOwn(g2.json.contributors, 'me'), false);
  for (const n of g2.json.notes) {
    assert.equal(Object.hasOwn(n, 'liked'), false, 'starCache detail.notes must never be mutated with liked');
  }
});

test('Kevin boards cache invalidates immediately on privacy change, checkin, vote, sticker download, and moderation', async (t) => {
  const { request } = await startCosmosHarness(t);
  const aliceCookie = 'nn_member_sid=mem_tok_alice_00000000000000000001';
  const bobCookie = 'nn_member_sid=mem_tok_bob_0000000000000000000002';
  const adminCookie = 'nn_admin_sid=adm_tok_0000000000000000000000000001';

  // Prime cache
  const initial = await request({ path: '/api/cosmos/star/kevin' });
  assert.equal(initial.json.contributors.boards.all.sticker[0].score, 10);
  assert.equal(initial.json.contributors.boards.all.sticker[0].name, '虎牙阿丽丝');

  // 1. Sticker download invalidates boards immediately
  const dl = await request({ method: 'POST', path: '/api/cosmos/gallery/11/download' });
  assert.equal(dl.status, 200);
  assert.equal(dl.json.value, 11);
  const afterDl = await request({ path: '/api/cosmos/star/kevin' });
  assert.equal(afterDl.json.contributors.boards.all.sticker[0].score, 11);

  // 2. New vote invalidates boards immediately
  const vote = await request({
    method: 'POST',
    path: '/api/cosmos/star/kevin/vote',
    body: { key: 'meme:22', vote: 'up' },
    headers: { Cookie: aliceCookie },
  });
  assert.equal(vote.status, 200);
  const afterVote = await request({ path: '/api/cosmos/star/kevin' });
  assert.equal(afterVote.json.contributors.boards.week.meme.length, 2);

  // 3. New check-in invalidates boards immediately
  const today = beijingDay(Date.now());
  const checkin = await request({
    method: 'POST',
    path: '/api/cosmos/star/kevin/checkin',
    body: { date: today, side: 'love' },
    headers: { Cookie: aliceCookie },
  });
  assert.equal(checkin.status, 200);
  const afterCheckin = await request({ path: '/api/cosmos/star/kevin' });
  assert.equal(afterCheckin.json.contributors.boards.all.love[0].score, 2);
  assert.equal(afterCheckin.json.contributors.boards.week.love[0].score, 1);

  // 4. Privacy change (Alice switches to anonymous) invalidates boards immediately
  const priv = await request({
    method: 'POST',
    path: '/api/member/privacy',
    body: { leaderboard_visibility: 'anonymous', profile_public: false },
    headers: { Cookie: aliceCookie },
  });
  assert.equal(priv.status, 200);
  const afterPriv = await request({ path: '/api/cosmos/star/kevin' });
  assert.deepEqual(afterPriv.json.contributors.boards.all.wish, []);
  assert.deepEqual(afterPriv.json.contributors.boards.all.sticker, [
    { name: '匿名水友', visibility: 'masked', score: 6 },
  ]);

  // 5. Admin moderation (takedown Bob's sticker #13) invalidates boards immediately
  const mod = await request({
    method: 'POST',
    path: '/api/admin/moderate',
    body: { type: 'gallery', id: 13, action: 'takedown' },
    headers: { Cookie: adminCookie },
  });
  assert.equal(mod.status, 200);
  const afterMod = await request({ path: '/api/cosmos/star/kevin', headers: { Cookie: bobCookie } });
  assert.deepEqual(afterMod.json.contributors.boards.all.sticker, []);
  assert.equal(afterMod.json.contributors.me.counts.sticker, 0);
});

test('POST /api/cosmos/wall/:id/like deduplicates per logged-in member, syncs across devices, preserves guest likes, and enforces guards', async (t) => {
  const { db, rl, request } = await startCosmosHarness(t);
  const aliceCookie = 'nn_member_sid=mem_tok_alice_00000000000000000001';
  const bobCookie = 'nn_member_sid=mem_tok_bob_0000000000000000000002';

  // 1. Cross-origin rejected with 403 BEFORE DB
  db.resetStats();
  const csrf = await request({
    method: 'POST',
    path: '/api/cosmos/wall/2/like',
    headers: { Origin: 'https://evil.example', Cookie: aliceCookie, 'x-test-ip': '10.1.0.1' },
  });
  assert.equal(csrf.status, 403);
  assert.equal(csrf.headers.get('cache-control'), 'private, no-store');
  assert.equal(db.state.stats.qGet + db.state.stats.qAll + db.state.stats.qRun, 0);

  // 2. Banned IP gets 403
  db.state.banned_ips.set(hashIp('10.1.0.99'), { ip_hash: hashIp('10.1.0.99'), reason: 'spam', expires_at: Date.now() + 60_000 });
  const banned = await request({
    method: 'POST',
    path: '/api/cosmos/wall/2/like',
    headers: { 'x-test-ip': '10.1.0.99' },
  });
  assert.equal(banned.status, 403);
  assert.equal(banned.headers.get('cache-control'), 'private, no-store');

  // 3. Missing or unapproved note gets 404
  const missing = await request({ method: 'POST', path: '/api/cosmos/wall/9999/like', headers: { 'x-test-ip': '10.1.0.2' } });
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('cache-control'), 'private, no-store');
  const rejected = await request({ method: 'POST', path: '/api/cosmos/wall/4/like', headers: { 'x-test-ip': '10.1.0.2' } });
  assert.equal(rejected.status, 404);

  // 4. Logged-in Member A first like increments 3 -> 4 (already: false, liked: true)
  const aFirst = await request({
    method: 'POST',
    path: '/api/cosmos/wall/2/like',
    headers: { Cookie: aliceCookie, 'x-test-ip': '10.1.0.3' },
  });
  assert.equal(aFirst.status, 200);
  assert.equal(aFirst.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(aFirst.json, { ok: true, likes: 4, liked: true, already: false });

  // 5. Repeat & concurrent likes by Member A do NOT increment (already: true, liked: true)
  const [aDup1, aDup2] = await Promise.all([
    request({ method: 'POST', path: '/api/cosmos/wall/2/like', headers: { Cookie: aliceCookie, 'x-test-ip': '10.1.0.3' } }),
    request({ method: 'POST', path: '/api/cosmos/wall/2/like', headers: { Cookie: aliceCookie, 'x-test-ip': '10.1.0.3' } }),
  ]);
  assert.deepEqual(aDup1.json, { ok: true, likes: 4, liked: true, already: true });
  assert.deepEqual(aDup2.json, { ok: true, likes: 4, liked: true, already: true });

  // 6. Second device GET /api/cosmos/star/kevin as Alice sees note #2 liked === true, note #1 liked === false, and interactions.votes stays clean
  const deviceB = await request({ path: '/api/cosmos/star/kevin', headers: { Cookie: aliceCookie, 'x-test-ip': '10.1.0.4' } });
  assert.equal(deviceB.status, 200);
  const note2 = deviceB.json.notes.find((n) => n.id === 2);
  const note1 = deviceB.json.notes.find((n) => n.id === 1);
  assert.equal(note2.likes, 4);
  assert.equal(note2.liked, true);
  assert.equal(note1.liked, false);
  assert.equal(Object.hasOwn(deviceB.json.interactions.votes, 'wall:2'), false, 'wall:* must never leak into interactions.votes');

  // 7. Member B concurrent first-time likes on note #2: only one increments (4 -> 5), the other sees already: true
  const [b1, b2] = await Promise.all([
    request({ method: 'POST', path: '/api/cosmos/wall/2/like', headers: { Cookie: bobCookie, 'x-test-ip': '10.1.0.5' } }),
    request({ method: 'POST', path: '/api/cosmos/wall/2/like', headers: { Cookie: bobCookie, 'x-test-ip': '10.1.0.5' } }),
  ]);
  assert.equal(b1.status, 200);
  assert.equal(b2.status, 200);
  assert.equal(b1.json.liked, true);
  assert.equal(b2.json.liked, true);
  assert.deepEqual([b1.json.already, b2.json.already].sort(), [false, true]);
  assert.equal(Math.max(b1.json.likes, b2.json.likes), 5);
  assert.equal(db.state.wall_notes.find((n) => n.id === 2).likes, 5);

  // 8. Guest can still like note #2 and increment 5 -> 6
  const guestLike = await request({
    method: 'POST',
    path: '/api/cosmos/wall/2/like',
    headers: { 'x-test-ip': '10.1.0.6' },
  });
  assert.equal(guestLike.status, 200);
  assert.deepEqual(guestLike.json, { ok: true, likes: 6, liked: true, already: false });

  // 9. Rate limit returns 429 BEFORE DB
  rl.reset();
  for (let i = 0; i < 40; i++) {
    rl.checkRateLimit('10.1.0.77', 'cosmos_like', 40, 60 * 1000);
  }
  db.resetStats();
  const limited = await request({
    method: 'POST',
    path: '/api/cosmos/wall/2/like',
    headers: { 'x-test-ip': '10.1.0.77' },
  });
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('cache-control'), 'private, no-store');
  assert.equal(db.state.stats.qGet + db.state.stats.qAll + db.state.stats.qRun, 0, '429 must short-circuit before DB');
});

test('Kevin frontend community.js, ranks.js, and app.js honor server n.liked, contributors, and clear n.liked on account switch', async (t) => {
  const store = new Map();
  const prevDescriptors = new Map();
  const setGlobal = (key, value) => {
    prevDescriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  const notesContainer = { id: 'notes', innerHTML: '' };
  setGlobal('window', { isSecureContext: true });
  setGlobal('location', { search: '', href: 'https://nncm.top/star/kevin' });
  setGlobal('matchMedia', () => ({ matches: false }));
  setGlobal('localStorage', {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  });
  setGlobal('document', {
    querySelector: (sel) => (sel === '#wishes, #notes' ? notesContainer : null),
    getElementById: (id) => (id === 'notes' ? notesContainer : null),
  });
  let fetchCalls = [];
  setGlobal('fetch', async (url, opts) => {
    fetchCalls.push({ url, opts });
    return {
      ok: true,
      async json() { return { ok: true, likes: 11, liked: true, already: false }; },
    };
  });
  t.after(() => {
    for (const [k, desc] of prevDescriptors.entries()) {
      if (desc) Object.defineProperty(globalThis, k, desc);
      else delete globalThis[k];
    }
  });

  const community = await import('../stars/kevin/modules/community.js');
  const ranksMod = await import('../stars/kevin/modules/ranks.js');

  // 1. Device B with empty localStorage renders server-provided n.liked === true as disabled ♥
  community.reloadLikes({ id: 101 });
  const d = {
    epoch: 1,
    writeVersion: 0,
    switching: false,
    account: { id: 101, name: '虎牙阿丽丝', avatar: '', visibility: 'public' },
    notesStatus: 'ready',
    notes: [
      { id: 501, nick: '水友A', content: '已经点过赞的留言', likes: 4, liked: true, created_at: 1700000000000 },
      { id: 502, nick: '水友B', content: '还没点过赞的留言', likes: 10, liked: false, created_at: 1700000001000 },
    ],
    stickers: [{ id: 11, title: '表情包', image_url: '/uploads/s1.webp', downloads: 10, author_nick: '虎牙阿丽丝', created_at: 1700000000000 }],
    wallpapers: [],
    fanart: [],
    memes: [],
    clips: [],
    terms: [],
    quotes: [],
    rank: { kind: 'sticker', period: 'all', people: true },
    interactions: { checkin: { date: beijingDay(), love: 1, devil: 1, side: 'love', writable: true }, votes: {} },
    contributors: {
      boards: {
        all: {
          wish: [],
          sticker: [{ name: '虎牙阿丽丝', visibility: 'public', score: 10, profile_public: true, work_ids: [11] }],
          meme: [],
          love: [{ name: '匿名水友', visibility: 'masked', score: 2 }],
          devil: [],
        },
        week: { love: [], devil: [], meme: [] },
        month: { love: [], devil: [], meme: [] },
      },
      me: {
        member_id: 101,
        stats: { wish: 5, sticker: 10, meme: 1, love: 2, devil: 0 },
        counts: { wish: 1, sticker: 1, meme: 1 },
        titles: ['sticker'],
        posts: ['sticker:11'],
      },
    },
  };

  const html = community.notes(d);
  assert.match(html, /data-note="501" disabled[\s\S]*?aria-pressed="true">♥ 4<\/button>/);
  assert.match(html, /data-note="502" [\s\S]*?aria-pressed="false">♡ 10<\/button>/);

  // 2. Clicking like on note 501 (server liked === true) short-circuits without calling fetch
  fetchCalls = [];
  const btn501 = { dataset: { note: '501' }, disabled: false, closest: () => null };
  await community.like(btn501, d);
  assert.equal(fetchCalls.length, 0, 'like() must not POST when target.liked === true');

  // 3. Clicking like on note 502 calls POST and sets n.liked = true & updated likes
  const btn502 = { dataset: { note: '502' }, disabled: false, closest: () => null };
  await community.like(btn502, d);
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].url, '/api/cosmos/wall/502/like');
  assert.equal(d.notes[1].likes, 11);
  assert.equal(d.notes[1].liked, true);
  assert.match(notesContainer.innerHTML, /data-note="502" disabled[\s\S]*?aria-pressed="true">♥ 11<\/button>/);

  // 4. ranks.js renders contributors.boards (all-only for sticker, week/month/all for love) and passport renders me without [?]
  const stickerBoardHtml = ranksMod.ranks(d);
  assert.match(stickerBoardHtml, /虎牙阿丽丝 · 看作品/);
  assert.doesNotMatch(stickerBoardHtml, /data-period="week"/, 'sticker people board must only expose all period');
  d.rank = { kind: 'love', period: 'week', people: true };
  const loveBoardHtml = ranksMod.ranks(d);
  assert.match(loveBoardHtml, /data-period="week"/);
  assert.match(loveBoardHtml, /data-period="month"/);
  assert.match(loveBoardHtml, /data-period="all"/);

  const passHtml = ranksMod.passport(d);
  assert.match(passHtml, /斗图之王/);
  assert.doesNotMatch(passHtml, /\[\?\]/, 'passport with complete contributors.me should not show [?]');

  // 5. app.js accountChanged deletes note.liked before reloadLikes & replace('notes', notes)
  const appSrc = readFileSync(new URL('../stars/kevin/app.js', import.meta.url), 'utf8');
  const fnMatch = appSrc.match(/function accountChanged\(switched\)\s*\{([\s\S]*?)\n\}/);
  assert.ok(fnMatch, 'accountChanged function must exist in stars/kevin/app.js');
  const body = fnMatch[1];
  const delIdx = body.indexOf('delete note.liked');
  const replaceIdx = body.indexOf("replace('notes',notes)");
  assert.ok(delIdx > 0 && replaceIdx > delIdx, 'accountChanged must delete note.liked before re-rendering notes');
});
