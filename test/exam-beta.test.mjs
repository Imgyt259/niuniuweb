import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {bank} from './exam-fixture.mjs';
import {levelPasswordStatus,levelRequiresPassword,passwordStatus,publicQuestions,pendingMetadata,publicHistoryResult,loadPrivateExamPool} from '../exam-beta.mjs';
test('共享密码配置缺失时拒绝，正确时通过，大小写必须一致',()=>{assert.equal(passwordStatus('abc',''),503);assert.equal(passwordStatus('abc','ABC'),403);assert.equal(passwordStatus('ABC','ABC'),200)});
test('抽题、待答元数据和历史列表不泄露答案',()=>{const [q]=publicQuestions(bank.sections[0].questions);assert.equal(q.answer,undefined);assert.equal(q.source_url,undefined);assert.equal(pendingMetadata({id:'id',questions_json:'secret'}).questions_json,undefined);assert.equal(publicHistoryResult({score:80,review:['secret']}).review,undefined)});
test('正式题库必须在应用目录外；版本和数量正确方可读取（支持精简至每人 60 题起）',()=>{const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'exam-'));try{const file=path.join(tmp,'exam-bank.json');fs.writeFileSync(file,JSON.stringify(bank));assert.equal(loadPrivateExamPool(file,process.cwd()).length,200);assert.throws(()=>loadPrivateExamPool(file,tmp));const trimmed={...bank,total_questions:120,sections:bank.sections.map(s=>({...s,count:60,questions:s.questions.slice(0,60)}))};const trimmedFile=path.join(tmp,'exam-bank-120.json');fs.writeFileSync(trimmedFile,JSON.stringify(trimmed));assert.equal(loadPrivateExamPool(trimmedFile,process.cwd()).length,120);const tooSmall={...bank,total_questions:119,sections:[{...bank.sections[0],count:59,questions:bank.sections[0].questions.slice(0,59)},{...bank.sections[1],count:60,questions:bank.sections[1].questions.slice(0,60)}]};const smallFile=path.join(tmp,'exam-bank-119.json');fs.writeFileSync(smallFile,JSON.stringify(tooSmall));assert.throws(()=>loadPrivateExamPool(smallFile,process.cwd()),/Insufficient balanced bank|Private bank version\/size\/type invalid/);}finally{fs.rmSync(tmp,{recursive:true})}});
test('不接受旧题库、公开 uploads 目录中的题库或重复事实',()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'exam-final-'));try{const file=path.join(dir,'exam-bank.json');fs.writeFileSync(file,JSON.stringify({...bank,version:'4.2'}));assert.throws(()=>loadPrivateExamPool(file,process.cwd()),/4.3/);fs.writeFileSync(file,JSON.stringify(bank));assert.throws(()=>loadPrivateExamPool(file,process.cwd(),[dir]),/uploads/);const broken=structuredClone(bank);broken.sections[0].questions[1].fact_id=broken.sections[0].questions[0].fact_id;fs.writeFileSync(file,JSON.stringify(broken));assert.throws(()=>loadPrivateExamPool(file,process.cwd()),/Invalid exam question/)}finally{fs.rmSync(dir,{recursive:true})}});

test('研究生与传统题库独立，缺失、误配时均不能开考；填空答案不泄露',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'exam-grad-'));try{
 const file=path.join(dir,'bank.json');fs.writeFileSync(file,JSON.stringify(bank));
 assert.throws(()=>loadPrivateExamPool(file,process.cwd(),[],'graduate'));
 const q={id:'v4-grad-test',type:'fill',question:'测试',accepted_answers:['答案'],answer_text:'答案'};
 assert.deepEqual(publicQuestions([q]),[{id:'v4-grad-test',type:'fill',person:undefined,question:'测试',options:undefined,topic:undefined}]);
 }finally{fs.rmSync(dir,{recursive:true})}
});

test('研究生多空题只返回空数和分值，不泄漏逐空答案',()=>{
 const q={id:'v4-grad-blank',type:'fill',points:4,blanks:[{accepted_answers:['甲']},{accepted_answers:['乙']}]};
 const [pub]=publicQuestions([q]);assert.equal(pub.blank_count,2);assert.equal(pub.points,4);assert.equal(pub.blanks,undefined);assert.equal(JSON.stringify(pub).includes('甲'),false);
});

test('居民与研究生密码严格分离，缺失研究生密码不回退',()=>{
 const env={NNCM_EXAM_BETA_PASSWORD:'resident-demo',NNCM_GRAD_EXAM_BETA_PASSWORD:'graduate-demo'};
 assert.equal(levelRequiresPassword('calf',env),true);
 assert.equal(levelPasswordStatus('calf','resident-demo',env),200);
 assert.equal(levelPasswordStatus('star','graduate-demo',env),403);
 assert.equal(levelRequiresPassword('graduate',env),true);
 assert.equal(levelPasswordStatus('graduate','graduate-demo',env),200);
 assert.equal(levelPasswordStatus('graduate','resident-demo',env),403);
 assert.equal(levelPasswordStatus('graduate','resident-demo',{NNCM_EXAM_BETA_PASSWORD:'resident-demo'}),503);
 assert.equal(publicHistoryResult({candidate:{name:'private',room:'1'},review:[],score:100}).candidate,undefined)
});

test('前四级留空 NNCM_EXAM_BETA_PASSWORD 时免密码开放，研究生仍强制校验专用内测密码',()=>{
 const openEnv={NNCM_EXAM_BETA_PASSWORD:'',NNCM_GRAD_EXAM_BETA_PASSWORD:'grad-only'};
 for(const lvl of ['calf','satellite','planet','star']){
  assert.equal(levelRequiresPassword(lvl,openEnv),false);
  assert.equal(levelPasswordStatus(lvl,undefined,openEnv),200);
  assert.equal(levelPasswordStatus(lvl,'',openEnv),200);
 }
 assert.equal(levelRequiresPassword('graduate',openEnv),true);
 assert.equal(levelPasswordStatus('graduate',undefined,openEnv),403);
 assert.equal(levelPasswordStatus('graduate','grad-only',openEnv),200);
 assert.equal(levelRequiresPassword('graduate',{}),true);
 assert.equal(levelPasswordStatus('graduate','grad-only',{}),503);
});
