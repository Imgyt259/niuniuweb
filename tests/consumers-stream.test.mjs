import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { AnalysisBusy, runAnalysis } from '../analysis-control.mjs';
import { SnapshotCache } from '../runtime.mjs';
import { attrLookbackFrom } from '../rollup.mjs';
import { buildConsumersBase, buildConsumersFromBatches, sliceConsumersBase } from '../spending.mjs';
import { sandbox, start } from './fixture.mjs';

const normalizeAvatar = value => String(value || '').trim().replace(/^http:/, 'https:');
const onLimit = () => { throw new AnalysisBusy('consumerLimit'); };
const opts = { windowFrom: start, windowTo: start + 120000, normalizeAvatar, onLimit };

test('consumer batches match whole-window attribution and privacy across boundaries', async () => {
  const rows = [];
  function gift(ms, uid, item, pay = '', room = '1') {
    rows.push({ id: rows.length + 1, ts: start + ms, uid, room_id: room, item_id: item,
      item_name: String(item), amount_fen: 101 + rows.length, pay_id: pay, shared_pay: pay === 'shared' });
  }
  gift(-1000, '1', 23865);
  gift(0, '1', 23131);
  gift(1, '2', 90001);
  gift(10, '3', 23131, 'shared');
  gift(15000, '4', 23131);
  gift(20000, '4', 23865);
  gift(20000, '4', 23131, '', '2');
  gift(30000, '5', -1020001);
  gift(31001, '5', 21299);
  gift(40000, '6', 90001);
  gift(43500, '6', 90002, '1234567890123400');
  gift(80000, '7', 23865, 'shared');
  gift(120000, '8', 23865);
  const expected = buildConsumersBase(rows, opts);
  for (const size of [1, 2, 3, 5, 12, 64]) {
    async function* batches() {
      for (let i = 0; i < rows.length; i += size) yield structuredClone(rows.slice(i, i + size));
    }
    const actual = (await buildConsumersFromBatches(batches, opts)).finish();
    assert.deepEqual(actual, expected);
    for (const viewer of [{}, { selfHuyaUid: '2' }, { selfHuyaUid: '1' }, { isSuperAdmin: true }]) {
      const view = { ...viewer, hiddenUids: new Set(['4']), sort: 'spend', pageSize: 5 };
      assert.deepEqual(sliceConsumersBase(actual, view), sliceConsumersBase(expected, view));
    }
  }
});

test('oversized timestamp groups fail closed without returning a partial ranking', async () => {
  async function* batches() {
    for (let i = 0; i < 5; i++) yield Array(4096).fill({ ts: start });
  }
  await assert.rejects(buildConsumersFromBatches(batches, opts), AnalysisBusy);
});

test('consumer cursor rewinds one snapshot, merges concurrent requests and releases after failure',
  { skip: !process.env.NNCM_TEST_DATABASE_URL }, async () => sandbox(async db => {
    const src = readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
    const profile = src.slice(src.indexOf('async function getUserProfileMap('), src.indexOf('async function buildRoomDetail('));
    const leaderboard = src.slice(src.indexOf('function spendingQuery('), src.indexOf('async function buildConsumers('));
    const get = runInNewContext(profile + leaderboard + '\ngetConsumersBaseCached', {
      db, qAll: db.qAll, SnapshotCache, AnalysisBusy, runAnalysis, attrLookbackFrom, normalizeAvatar,
      rangeKey: r => r.key, analysisOptions: () => ({ long: true }), buildConsumersFromBatches,
    });
    await db.pool.query(`
      INSERT INTO users(uid,nick,avatar) VALUES ('a','profile','http://example.invalid/a');
      INSERT INTO gifts(room_id,ts,uid,item_id,count,amount_fen,pay_id,nick) VALUES
        ('1',${start-100},'a',23865,1,100,'x','old'),
        ('1',${start},'a',23131,1,200,'','old'),
        ('1',${start+1},'b',23131,1,300,'shared','fallback'),
        ('2',${start+1},'b',23865,1,400,'','other');
      INSERT INTO gifts(room_id,ts,uid,item_id,count,amount_fen)
        SELECT '1',${start}+i*10,'c',20206,1,1 FROM generate_series(1,8192) i;
      INSERT INTO gifts(room_id,ts,uid,item_id,count,amount_fen,pay_id)
        VALUES ('1',${start+100000},'d',23865,1,800,'shared')`);
    const read = () => get({ key: 'test', from: start, to: opts.windowTo }, 'test', ['1'], new Map());
    const [one, two] = await Promise.all([read(), read()]);
    assert.equal(one, two);
    const rows = await db.qAll(`SELECT g.*, COALESCE(u.nick,g.nick) AS nick, u.avatar AS avatar
      FROM gifts g LEFT JOIN users u ON u.uid=g.uid WHERE room_id='1' ORDER BY g.ts, g.id`);
    for (const row of rows) row.avatar = normalizeAvatar(row.avatar);
    assert.deepEqual(one.data, buildConsumersBase(rows, opts));
    await runAnalysis(async () => {
      await db.scanAnalysis('SELECT uid FROM users WHERE uid = ?', ['a'], async batches => {
        for await (const batch of batches()) assert.equal(batch.length, 1);
        await db.pool.query("DELETE FROM users WHERE uid='a'");
        const seen = [];
        for await (const batch of batches()) seen.push(...batch);
        assert.deepEqual(seen, [{ uid: 'a' }]);
      });
      await assert.rejects(db.scanAnalysis('SELECT 1', [], onLimit), AnalysisBusy);
      assert.equal((await db.qGet('SELECT 1 AS n')).n, 1);
    });
    assert.equal(db.pool.waitingCount, 0);
    assert.equal(db.pool.idleCount, db.pool.totalCount);
  }));
