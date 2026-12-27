import test from 'node:test';
import assert from 'node:assert/strict';
import {bank} from './exam-fixture.mjs';
import {normalizeCandidate,fillMarks,validateBank,draw,grade,prerequisites,LEVELS,PEOPLE,chooseOutfit,LEVEL_ORDER,normalizeResponse,responseCorrect,responseText,drawResident,drawGraduate,earnedPoints} from '../exam-engine.mjs';
const pool=validateBank(bank);
test('source-linked two-core bank metadata matches actual contents',()=>{assert.equal(pool.length,bank.total_questions);assert.deepEqual(PEOPLE.map(p=>pool.filter(q=>q.person===p).length),PEOPLE.map(p=>bank.sections.find(s=>s.person===p).count));assert.ok(PEOPLE.every(p=>pool.filter(q=>q.person===p).length>=LEVELS.star.count/2));assert.ok(pool.every(q=>!q.question.includes('鲤鱼炫')&&q.source_url));assert.ok(pool.length>=200);assert.ok(pool.every(q=>!q.question.toLowerCase().includes(q.answer_text.toLowerCase())));assert.equal(new Set(pool.map(q=>q.fact_id)).size,pool.length);assert.ok(pool.every(q=>q.source_type==='provided_clip_list'?q.source_rating>=4:q.source_type==='public_index'&&q.source_rating===null));});
test('all four levels balance both sources and shuffle choices without changing answers',()=>{for(const {count} of Object.values(LEVELS).slice(0,4)){for(let i=0;i<25;i++){const chosen=draw(pool,count);assert.equal(chosen.length,count);assert.equal(new Set(chosen.map(q=>q.id)).size,count);assert.deepEqual(PEOPLE.map(p=>chosen.filter(q=>q.person===p).length),[count/2,count/2]);assert.ok(chosen.every(q=>q.options[q.answer]===q.answer_text));}}});
test('strict sequential level unlock',()=>{assert.equal(prerequisites('calf',[]),true);assert.equal(prerequisites('star',['planet']),false);assert.equal(prerequisites('star',['calf','satellite','planet']),true);assert.equal(prerequisites('bogus',[]),false)});
test('feedback boundary, exact pass and stable title',()=>{for(const [n,feedback] of [[0,'你就不会'],[3,'你懂条毛'],[5,'鼓励鼓励…'],[8,'你真会啊'],[10,'你真的断了…']]){const review=Array.from({length:10},(_,i)=>({person:PEOPLE[i%2],topic:'直播梗',is_correct:i<n}));const a=grade(review,'same');assert.equal(a.feedback,feedback);assert.equal(a.passed,n>=8);assert.equal(a.perfect,n===10);assert.equal(a.personality,grade(review,'same').personality);}});
test('居民类型来自实际答题表现：满分、专线、主题与样本不足都有解释',()=>{
 const make=(person,topic,results)=>results.map(is_correct=>({person,topic,is_correct}));
 const perfect=grade([...make(PEOPLE[0],'直播梗',[true,true,true,true,true]),...make(PEOPLE[1],'赛场整活',[true,true,true,true,true])],'a');
 assert.equal(perfect.fan_profile.code,'DMHS');assert.equal(perfect.fan_profile.collection,'满分限定');assert.equal(perfect.fan_profile.axes.length,4);
 const egg=grade([...make(PEOPLE[0],'赛场整活',[true,true,true,true,true]),...make(PEOPLE[1],'直播梗',[false,false,false,false,false])],'b');
 assert.equal(egg.fan_profile.code,'PGRV');assert.equal(egg.fan_profile.side,'egg');assert.match(egg.personality,/铁蛋/);
 const bull=grade([...make(PEOPLE[0],'直播梗',[false,false,false,true,false]),...make(PEOPLE[1],'直播梗',[true,true,true,true,true])],'c');
 assert.equal(bull.fan_profile.side,'bull');assert.match(bull.personality,/牛人/);assert.match(bull.fan_profile.axes[3].evidence,/样本不足/);
 assert.equal(egg.personality,grade([...make(PEOPLE[0],'赛场整活',[true,true,true,true,true]),...make(PEOPLE[1],'直播梗',[false,false,false,false,false])],'different-id').personality);
});

test('原创装扮只采用明确游戏线索，不读取干扰选项',()=>{
 assert.equal(chooseOutfit([{topic:'无畏契约',is_correct:true}]).id,'valorant');
 assert.equal(chooseOutfit([{topic:'三角洲',is_correct:true}]).id,'delta');
 assert.equal(chooseOutfit([{topic:'CS2',is_correct:true}]).id,'cs');
 assert.equal(chooseOutfit([{topic:'名场面',options:{A:'无畏契约'},is_correct:true}]).id,'original');
 assert.equal(chooseOutfit([{topic:'无畏契约与CS2',is_correct:true}]).id,'original');
 assert.equal(chooseOutfit([{topic:'无畏契约',is_correct:false},{topic:'CS2',is_correct:true}]).id,'cs');
});

test('研究生最后一级，28题，无需通过前四级即可直接报考；兼容旧60题的历史试卷计分',()=>{
 assert.equal(LEVEL_ORDER.at(-1),'graduate');assert.equal(LEVELS.graduate.count,28);
 assert.equal(prerequisites('graduate',[]),true);
 assert.equal(prerequisites('graduate',['calf']),true);
 assert.equal(prerequisites('graduate',['calf','satellite','planet','star']),true);
 for(const n of [47,48,60]){const r=grade(Array.from({length:60},(_,i)=>({person:PEOPLE[i%2],is_correct:i<n})));assert.equal(r.passed,n>=48);assert.equal(r.score,Math.round(n/60*100));}
});
test('混合题型归一化、全选对得分、判断与填空、正确答案不因洗牌丢失',()=>{
 const q={person:PEOPLE[0],type:'multi',options:{A:'甲',B:'乙',C:'丙',D:'丁'},answer:['A','C'],answer_text:'甲；丙'};
 assert.equal(responseCorrect(q,['C','A']),true);assert.equal(responseCorrect(q,['A']),false);assert.equal(responseCorrect(q,['A','C','D']),false);assert.equal(normalizeResponse(q,['A','A']),null);
 const shuffled=draw([q,{...q,person:PEOPLE[1]}],2);for(const x of shuffled)assert.deepEqual(x.answer.map(k=>x.options[k]).sort(),['丙','甲'].sort());
 const fill={type:'fill',accepted_answers:['NiKo','尼爹']};assert.equal(responseCorrect(fill,'  ＮＩＫＯ '),true);assert.equal(responseCorrect(fill,'尼爹'),true);assert.equal(responseCorrect(fill,'其他'),false);assert.equal(normalizeResponse(fill,'。。。'),null);
 const judge={type:'judge',options:{A:'正确',B:'错误'},answer:'B'};assert.equal(responseCorrect(judge,'B'),true);assert.equal(normalizeResponse(judge,'C'),null);assert.equal(responseText(judge,'B'),'错误');
});

test('前四级首次发卷跨级不重复，120题各人60道；重考不改变首次记录',()=>{
 const first=[];
 for(const level of LEVEL_ORDER.slice(0,4)){
  const questions=drawResident(pool,level,first);
  first.push({level,questions});
  assert.equal(drawResident(pool,level,first).length,LEVELS[level].count);
 }
 const all=first.flatMap(r=>r.questions);
 assert.equal(all.length,120);assert.equal(new Set(all.map(q=>q.id)).size,120);
 assert.deepEqual(PEOPLE.map(p=>all.filter(q=>q.person===p).length),[60,60]);
});
test('新研究生卷多选少选2分、错选0分；填空独立计分；80分通过',()=>{
 const multi={type:'multi',points:5,answer:['A','B','C'],options:{A:'甲',B:'乙',C:'丙',D:'丁'}};
 for(const [v,p] of [[['A'],2],[['A','B'],2],[['A','B','C'],5],[['A','D'],0],[[],0]])assert.equal(earnedPoints(multi,v),p);
 const fill={type:'fill',points:4,blanks:[{accepted_answers:['甲']},{accepted_answers:['乙']}]};
 assert.equal(earnedPoints(fill,['甲','']),2);assert.equal(earnedPoints(fill,['甲','乙']),4);assert.equal(earnedPoints(fill,['错','乙']),2);
 for(const n of [79,80,100]){const r=grade([{points:100,earned_points:n,is_correct:n===100,person:PEOPLE[0]}]);assert.equal(r.score,n);assert.equal(r.passed,n>=80);assert.equal(r.perfect,n===100);}
 const paper=[{...multi,order:2,paper:'A'},{...fill,order:1,paper:'A'}];assert.deepEqual(drawGraduate(paper).map(q=>q.order),[1,2]);assert.deepEqual(drawGraduate(paper),drawGraduate(paper));
});

test('三套卷题目和知识点不重复：不同 paper 只抽该卷',()=>{
 const rows=['A','B','C'].flatMap(p=>Array.from({length:28},(_,i)=>({paper:p,order:i+1,id:p+i,type:'fill'})));
 const all=['A','B','C'].flatMap(p=>{const paper=drawGraduate(rows,p);assert.equal(paper.length,28);assert.ok(paper.every(q=>q.paper===p));assert.deepEqual(paper,drawGraduate(rows,p));return paper});
 assert.equal(new Set(all.map(q=>q.id)).size,84);
});

test('卷面姓名和直播间号验证，逐空批注与部分得分一致',()=>{
 assert.deepEqual(normalizeCandidate({name:' 水友 ',room:' 00123 '}),{name:'水友',room:'00123'});
 assert.equal(normalizeCandidate({name:'',room:'12'}),null);assert.equal(normalizeCandidate({name:'水友',room:'abc'}),null);
 const q={type:'fill',points:4,blanks:[{answer_text:'甲',accepted_answers:['甲']},{answer_text:'乙',accepted_answers:['乙']}]};
 assert.deepEqual(fillMarks(q,['甲','错']),[{answer:'甲',correct:true},{answer:'乙',correct:false}]);
 assert.equal(earnedPoints(q,['甲','错']),2);
});

test('居民四级按 difficulty 1-4 渐进抽题，保持双线均衡、不重复且缺档自动回退',()=>{
 const tieredBank={
  ...bank,
  sections:bank.sections.map(sec=>({
   ...sec,
   questions:sec.questions.map((q,i)=>({...q,difficulty:(i%4)+1}))
  }))
 };
 const tieredPool=validateBank(tieredBank);
 const first=[];
 const avgs=[];
 for(const level of LEVEL_ORDER.slice(0,4)){
  const questions=drawResident(tieredPool,level,first);
  first.push({level,questions});
  const counts=[1,2,3,4].map(d=>questions.filter(q=>q.difficulty===d).length);
  if(level==='calf')assert.deepEqual(counts,[8,2,0,0]);
  if(level==='satellite')assert.deepEqual(counts,[6,10,4,0]);
  if(level==='planet')assert.deepEqual(counts,[4,14,14,8]);
  if(level==='star')assert.deepEqual(counts,[0,10,20,20]);
  avgs.push(questions.reduce((s,q)=>s+q.difficulty,0)/questions.length);
 }
 assert.ok(avgs[0]<avgs[1]&&avgs[1]<avgs[2]&&avgs[2]<avgs[3]);
 assert.equal(new Set(first.flatMap(r=>r.questions.map(q=>q.id))).size,120);
 assert.throws(()=>validateBank({...bank,sections:[{...bank.sections[0],questions:[{...bank.sections[0].questions[0],difficulty:5},...bank.sections[0].questions.slice(1)]},bank.sections[1]]}),/Invalid exam question/);
});
