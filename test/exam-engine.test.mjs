import test from 'node:test';
import assert from 'node:assert/strict';
import {bank} from './exam-fixture.mjs';
import {validateBank,draw,grade,prerequisites,LEVELS,PEOPLE,chooseOutfit} from '../exam-engine.mjs';
const pool=validateBank(bank);
test('source-linked two-core bank metadata matches actual contents',()=>{assert.equal(pool.length,bank.total_questions);assert.deepEqual(PEOPLE.map(p=>pool.filter(q=>q.person===p).length),PEOPLE.map(p=>bank.sections.find(s=>s.person===p).count));assert.ok(PEOPLE.every(p=>pool.filter(q=>q.person===p).length>=LEVELS.star.count/2));assert.ok(pool.every(q=>!q.question.includes('鲤鱼炫')&&q.source_url));assert.ok(pool.length>=200);assert.ok(pool.every(q=>!q.question.toLowerCase().includes(q.answer_text.toLowerCase())));assert.equal(new Set(pool.map(q=>q.fact_id)).size,pool.length);assert.ok(pool.every(q=>q.source_type==='provided_clip_list'?q.source_rating>=4:q.source_type==='public_index'&&q.source_rating===null));});
test('all four levels balance both sources and shuffle choices without changing answers',()=>{for(const {count} of Object.values(LEVELS)){for(let i=0;i<25;i++){const chosen=draw(pool,count);assert.equal(chosen.length,count);assert.equal(new Set(chosen.map(q=>q.id)).size,count);assert.deepEqual(PEOPLE.map(p=>chosen.filter(q=>q.person===p).length),[count/2,count/2]);assert.ok(chosen.every(q=>q.options[q.answer]===q.answer_text));}}});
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
