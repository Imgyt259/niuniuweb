import assert from 'node:assert/strict';
import test from 'node:test';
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
