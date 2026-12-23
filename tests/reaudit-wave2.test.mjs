import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createGuideHandler } from '../liaoliao-guides.mjs';

const [cosmosSrc, serverSrc, dbSrc, petSrc, dailyQuizJs] = await Promise.all([
  readFile(new URL('../cosmos.mjs', import.meta.url), 'utf8'),
  readFile(new URL('../server.mjs', import.meta.url), 'utf8'),
  readFile(new URL('../db.mjs', import.meta.url), 'utf8'),
  readFile(new URL('../qiaoqiao-pet.mjs', import.meta.url), 'utf8'),
  readFile(new URL('../stars/qiaoqiao/daily-quiz.js', import.meta.url), 'utf8'),
]);

test('Wave2-liaoliao: reviewer retains visibility and delete rights after withdraw; blocks withdraw with active draft; enforces safety & draft cap', async () => {
  const rows = new Map();
  const editors = new Set([2]);
  let draftCap = 0;
  const handle = createGuideHandler({
    isEditor: id => editors.has(id),
    grant: () => true,
    revoke: () => true,
    editors: () => [...editors],
    list: () => [...rows.values()],
    countDrafts: () => draftCap,
    create: row => rows.set(row.id, row),
    get: id => rows.get(id),
    change(id, version, next) {
      if (rows.get(id)?.version !== version) return false;
      if (next) rows.set(id, { ...rows.get(id), ...next, version: version + 1 });
      else rows.delete(id);
      return true;
    },
  }, {
    verifySameOriginPost: () => true,
    readJsonBody: req => req.body,
    getAdminFromReq: req => req.user === 'owner' ? { role: 'super_admin', id: 1 } : null,
    getMemberFromReq: req => ['writer', 'editor'].includes(req.user)
      ? { username: req.user, id: req.user === 'writer' ? 1 : 2 } : null,
    checkSubmissionSafety: fields => fields.join(' ').includes('代刷')
      ? { ok: false, error: '内容包含违规词' } : { ok: true },
  });
  const call = async (user, body, expected = 200) => {
    let out;
    await handle({ method: body ? 'POST' : 'GET', body, user }, {}, (_, status, data) => {
      assert.equal(status, expected, data?.error);
      out = data;
    });
    return out;
  };

  // Safety filter blocks spam
  await call('writer', { actor: 'member:1', action: 'draft', title: '代刷测试', category: '设备', summary: 'x', steps: ['a'] }, 400);

  // Draft cap blocks at 30
  draftCap = 30;
  await call('writer', { actor: 'member:1', action: 'draft', title: '正常标题', category: '设备', summary: 'x', steps: ['a'] }, 429);
  draftCap = 0;

  // Create, submit, approve
  const { id } = await call('writer', { actor: 'member:1', action: 'submit', title: '攻略A', category: '设备', summary: '简介', steps: ['步骤1'] }, 201);
  await call('editor', { actor: 'member:2', action: 'approve', id, version: 1 }, 200);

  // Writer submits a revision draft -> withdraw should return 409 rather than silently losing published version
  await call('writer', { actor: 'member:1', action: 'draft', id, version: 2, title: '修订', category: '设备', summary: '简介', steps: ['步骤2'] }, 200);
  await call('editor', { actor: 'member:2', action: 'withdraw', id, version: 3 }, 409);

  // Writer discards draft -> reviewer withdraws -> reviewer still sees and can delete it
  await call('writer', { actor: 'member:1', action: 'discard', id, version: 3 }, 200);
  await call('editor', { actor: 'member:2', action: 'withdraw', id, version: 4 }, 200);

  const editorView = await call('editor', null, 200);
  assert.equal(editorView.articles.length, 1);
  assert.equal(editorView.articles[0].canDelete, true);

  await call('editor', { actor: 'member:2', action: 'delete', id, version: 5 }, 200);
  assert.equal((await call('editor', null, 200)).articles.length, 0);
});

test('Wave2-cosmos: /api/admin/pending uses GROUP BY counts, leaderboards hide hidden_uids & actor_key, exam/submit uses level-specific throttled password verification', () => {
  const pendIdx = cosmosSrc.indexOf("pathname === '/api/admin/pending'");
  const pendBlock = cosmosSrc.slice(pendIdx, pendIdx + 2400);
  assert.match(pendBlock, /SELECT star_slug, COUNT\(\*\)::int AS c FROM wall_notes WHERE status = 'approved' GROUP BY star_slug/);
  assert.match(pendBlock, /SELECT star_slug, COUNT\(\*\)::int AS c FROM gallery_items WHERE status = 'approved' GROUP BY star_slug/);

  const qlbIdx = cosmosSrc.indexOf("pathname === '/api/member/quiz-leaderboard'");
  const qlbBlock = cosmosSrc.slice(qlbIdx, qlbIdx + 2200);
  assert.match(qlbBlock, /NOT EXISTS \(SELECT 1 FROM hidden_uids h WHERE h\.uid = u\.huya_uid\)/);
  assert.match(qlbBlock, /is_me:\s*Boolean\(actor\.loggedIn && _actorKey === actor\.actorKey\)/);
  assert.doesNotMatch(qlbBlock, /me_actor:/);

  const clbIdx = cosmosSrc.indexOf("pathname === '/api/member/coin-leaderboard'");
  const clbBlock = cosmosSrc.slice(clbIdx, clbIdx + 1600);
  assert.match(clbBlock, /NOT EXISTS \(SELECT 1 FROM hidden_uids h WHERE h\.uid = u\.huya_uid\)/);

  const adjIdx = cosmosSrc.indexOf("pathname === '/api/admin/coins/adjust'");
  const adjBlock = cosmosSrc.slice(adjIdx, adjIdx + 3600);
  assert.match(adjBlock, /if \(!result\.duplicate\) coinLbCache\.clear\(\)/);

  const exSubIdx = cosmosSrc.indexOf("pathname === '/api/member/exam/submit'");
  const exSubBlock = cosmosSrc.slice(exSubIdx, exSubIdx + 2200);
  assert.match(exSubBlock, /WHERE id = \? AND member_id = \? FOR UPDATE/);
  assert.match(exSubBlock, /const passwordFailure=betaPasswordError\(member,body,attempt.level\);/);
  assert.ok(exSubBlock.indexOf('if(passwordFailure)return passwordFailure;') < exSubBlock.indexOf("attempt.status === 'completed'"));
  assert.match(cosmosSrc, /checkRateLimit\(.*'exam_beta_verify'/);
  assert.match(cosmosSrc, /checkRateLimit\(.*'exam_beta_failed'/);

  assert.match(cosmosSrc, /if \(pathname\.startsWith\('\/api\/member\/daily-quiz\/'\)\)/);
  assert.doesNotMatch(cosmosSrc, /readFileSync\(path\.join\(__cosmosDir, 'exam-bank\.json'\)/);
  assert.match(cosmosSrc, /while \(visitDebounce\.size >= 12000\)/);
  assert.match(cosmosSrc, /e\.message === 'PAYLOAD_TOO_LARGE'/);
  assert.match(cosmosSrc, /e\.message === 'INVALID_JSON'/);
});

test('Wave2-server: recursive star dir hashing, __V_MEMBER_UI_JS__ injection, and runAnalysis coverage', () => {
  assert.match(serverSrc, /function collectStarFiles\(/);
  assert.match(serverSrc, /__V_MEMBER_UI_JS__:\s*'member-ui\.js'/);
  assert.match(serverSrc, /runAnalysis\(\(\) => buildHighlightReplay\(/);
  assert.match(serverSrc, /runAnalysis\(\(\) => buildAttendance\(/);
  assert.match(serverSrc, /runAnalysis\(computeLedger,\s*analysisOptions\(range\)\)/);
  assert.match(serverSrc, /runAnalysis\(\(\) => buildConsumerDetail\(/);
  assert.match(serverSrc, /runAnalysis\(\(\) => searchUsers\(/);
  assert.match(serverSrc, /runAnalysis\(\(\) => searchChats\(/);
  assert.match(serverSrc, /runAnalysis\(\(\) => buildUserDetail\(/);
  assert.match(serverSrc, /const cacheKey = `lottery_discover:\$\{rangeKey\(range\)\}`;/);
});

test('Wave2-qiaoqiao & db: import allows quiz-only seed, daily-quiz uses is_me & surfaces 429/503, and hot indexes exist', () => {
  assert.match(petSrc, /const onlyQuizSeed = action === 'import'/);
  assert.match(dailyQuizJs, /it\.is_me === true/);
  assert.match(dailyQuizJs, /\[400, 429, 503\]\.includes\(res\.status\)/);

  for (const idx of [
    'idx_member_wallets_rank',
    'idx_member_wallet_tx_mid_id',
    'idx_wall_star_member',
    'idx_clips_star_member',
    'idx_gallery_star_member',
    'idx_memes_star_member',
  ]) {
    assert.ok(dbSrc.includes(idx), `missing index ${idx} in db.mjs`);
  }
});
