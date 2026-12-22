import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {levelPasswordStatus} from '../exam-beta.mjs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const cosmos=read('cosmos.mjs');
test('old v3 records do not reserve a resident v4 first draw',()=>{
 const q=cosmos.split('SELECT DISTINCT ON (level) level, questions_json')[1].split('ORDER BY')[0];
 assert.ok(q.includes('questions_json LIKE'));
 assert.ok(q.includes('v4-%'));
});
test('review rate and UUID checks precede owned completed record query',()=>{
 const route=cosmos.split("pathname === '/api/member/exam/review'")[1].split("pathname === '/api/member/exam/start'")[0];
 const db=route.indexOf('await db.qGet');
 assert.ok(route.indexOf("'exam_review'")<db);
 assert.ok(route.indexOf('test(attemptId)')<db);
 assert.ok(route.includes('WHERE id = ? AND member_id = ?'));
 assert.ok(route.includes('allowBetaPassword(member,body,row.level)'));
});
test('graduate history requires dedicated password and bank',()=>{
 assert.equal(levelPasswordStatus('graduate',undefined,{NNCM_EXAM_BETA_PASSWORD:'resident'}),503);
 assert.match(cosmos,/if \(levelPasswordStatus\('graduate', undefined\) !== 503\)/);
});
