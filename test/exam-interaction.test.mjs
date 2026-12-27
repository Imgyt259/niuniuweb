import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';

const script=fs.readFileSync(new URL('../public/assets/exam.js',import.meta.url),'utf8');
import {bank} from './exam-fixture.mjs';
const questions=bank.sections.flatMap(s=>s.questions.slice(0,5).map(q=>({id:q.id,question:q.question,person:s.person,options:q.options,topic:q.topic})));
const attempt={id:'fixture',level:'calf',questions};

function fixture(storage=new Map(),active=false,failSubmit=false,gradePassed=true,reduced=false,alreadyCompleted=false,customAttempt=attempt,residentBeta=false){
 const nodes=new Map(),apiCalls=[],scheduled=new Map();let timerId=0;
 const make=()=>{
  const attributes=new Map();
  return {hidden:false,open:false,textContent:'',innerHTML:'',dataset:{},style:{setProperty(k,v){this[k]=v}},disabled:false,
   classList:{add(){},remove(){},toggle(){}},setAttribute(k,v){attributes.set(k,v)},getAttribute(k){return attributes.get(k)},
   focus(){},querySelector(){return make()},closest(){return make()},
   showModal(){this.open=true},close(){this.open=false},parentElement:{setAttribute(){}}};
 };
 const get=id=>{if(!nodes.has(id))nodes.set(id,make());return nodes.get(id)};
 const level=make();level.dataset.level=customAttempt.level;
 const drawText=[];const ctx=new Proxy({}, {get(_obj,k){if(k==='createLinearGradient')return ()=>({addColorStop(){}});if(k==='fillText')return (...args)=>drawText.push(args[0]);return ()=>{}},set(){return true}});
 const doc={createElement(tag){if(tag==='canvas')return{getContext:()=>ctx,toDataURL:()=> 'data:image/png;base64,TEST'};return make()},getElementById:get,querySelectorAll:()=>[level],body:make(),addEventListener(){}};
 const member={logged_in:true,member:{id:'test',display_name:'测试水友'}};
 const needsPw=customAttempt.level==='graduate'||residentBeta;
 const fetch=async(url,opts)=>{
  apiCalls.push({url,opts});
  let d={};
  if(url.endsWith('/wallet'))d={wallet:{balance:0}};
  if(url.endsWith('/history'))d={history:[{id:'hist-1',level:customAttempt.level,score:80,reward:10,completed_at:Date.now()}],passed_levels:[],graduate_available:true,resident_password_required:residentBeta,graduate_password_required:true};
  if(url.endsWith('/current'))d={attempt:active?{id:customAttempt.id,level:customAttempt.level}:null,resident_password_required:residentBeta,graduate_password_required:true};
  if(url.endsWith('/start')){if(needsPw&&JSON.parse(opts.body).password!=='fixture-password')return {ok:false,status:403,json:async()=>({error:'内测密码不正确'})};d={attempt:customAttempt}}
  if(url.endsWith('/review')){if(needsPw&&JSON.parse(opts.body).password!=='fixture-password')return {ok:false,status:403,json:async()=>({error:'内测密码不正确'})};d={result:{level:customAttempt.level,score:80,feedback:'你真会啊',passed:true,personality:'双核考子',personality_copy:'复盘测试',correct_count:8,wrong_count:2,reward:10,person_stats:[],topic_stats:[],review:[]}}}
  if(url.endsWith('/submit')&&failSubmit)return {ok:false,status:503,json:async()=>({error:'判卷暂不可用'})};
  if(url.endsWith('/submit')&&customAttempt.level==='graduate'&&customAttempt.questions.length===28){
   const body=JSON.parse(opts.body), review=customAttempt.questions.map(q=>({...q,user_answer:body.answers[q.id],correct_answer:q.type==='multi'?['A','C']:'A',correct_text:'参考示例',is_correct:true,earned_points:q.points,...(q.type==='fill'?{blank_marks:Array.from({length:q.blank_count},()=>({answer:'测试',correct:true}))}:{})}));
   d={result:{level:'graduate',paper:'B',candidate:body.candidate,score:100,perfect:true,feedback:'满分',passed:true,personality:'蛋牛满分考子',personality_copy:'测试评语',correct_count:28,wrong_count:0,reward:90,review}};
  }
  else if(url.endsWith('/submit'))d={already_completed:alreadyCompleted,result:{level:'calf',score:gradePassed?80:60,feedback:gradePassed?'你真会啊':'鼓励鼓励…',passed:gradePassed,personality:'双核考子',personality_copy:'仅测试',fan_profile:{code:'PMHS',title:'铁蛋·名场面典藏家',side:'egg',motif:'紫色舞步',collection:'居民图鉴',outfit:{id:'cs',name:'深蓝解说服'},axes:[]},correct_count:8,wrong_count:2,reward:10,person_stats:[{person:'DANK1NG',accuracy:100,total:5,correct:5},{person:'Karsamzing苏弟',accuracy:60,total:5,correct:3}],topic_stats:[{topic:'兄弟联动',accuracy:50,total:4,correct:2}],review:[{person:'Karsamzing苏弟',question:'测试问题',topic:'兄弟联动',options:{A:'测试'},user_answer:'A',correct_text:'测试',is_correct:false,source_url:'https://www.bilibili.com/video/BV1DN4y1D7WN/'}]}};
  return {ok:true,json:async()=>d};
 };
 const window={scrollTo(){},matchMedia:()=>({matches:reduced}),NNMemberUI:{init:async()=>member}};
 vm.runInNewContext(script,{window,document:doc,fetch,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},setTimeout(fn,ms){const id=++timerId;scheduled.set(id,{fn,ms});return id},clearTimeout(id){scheduled.delete(id)},console});
 return {get,level,apiCalls,drawText,async verify(p='fixture-password'){if(!get('betaDialog').open){await flush();return}get('betaPassword').value=p;await get('betaForm').onsubmit({preventDefault(){}})},runTimers(ms){for(const [id,t] of [...scheduled])if(t.ms===ms){scheduled.delete(id);t.fn()}},choose(k){get('questionOptions').onclick({target:{closest:()=>({dataset:{answer:k}})}})},jump(i){get('answerMap').onclick({target:{closest:()=>({dataset:{jump:String(i)}})}})}};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test('双线进度、存疑、跳题、刷新恢复、交卷检查与战报；不提交客户端游戏状态',async()=>{
 const storage=new Map(),f=fixture(storage);await flush();await f.level.onclick();await f.verify();await flush();
 f.get('markQuestion').onclick();assert.equal(f.get('markedCount').textContent,1);
 f.choose('A');assert.equal(f.get('eggCount').textContent,'1 / 5 已答');assert.equal(f.get('fuseSpark').style.transform,'rotate(198deg) translateX(var(--ring-radius)) rotate(-198deg)');assert.equal(f.get('fuseProgress').dataset.phase,'burning');assert.equal(f.get('fuseRunner').style.transform,'rotate(162deg) translateX(var(--runner-radius)) rotate(-162deg)');
 f.choose('B');assert.match(f.get('arenaMessage').textContent,/已更新/);
 f.get('skipQuestion').onclick();assert.equal(f.get('questionIndex').textContent,'第 2 题');
 f.get('jumpMarked').onclick();assert.equal(f.get('questionIndex').textContent,'第 1 题');
 f.get('companionSwitch').onclick();assert.equal(f.get('arenaComment').hidden,true);
 const r=fixture(storage,true);await flush();r.get('resumeBtn').onclick();await r.verify();
 assert.equal(r.get('fuseSpark').style.transform,'rotate(198deg) translateX(var(--ring-radius)) rotate(-198deg)');assert.equal(r.get('markedCount').textContent,1);assert.equal(r.get('arenaComment').hidden,true);
 assert.match(r.get('questionOptions').innerHTML,/selected[^>]+data-answer="B"/);
 for(let i=0;i<10;i++){r.jump(i);r.choose('C')}
 assert.equal(r.get('eggCount').textContent,'5 / 5 已答');assert.equal(r.get('bullCount').textContent,'5 / 5 已答');assert.equal(r.get('arenaStage').textContent,'双线收麦');assert.equal(r.get('fuseSpark').style.transform,'rotate(360deg) translateX(var(--ring-radius)) rotate(-360deg)');assert.equal(r.get('fuseProgress').dataset.phase,'ready');assert.equal(r.get('fuseRunner').style.transform,'rotate(0deg) translateX(var(--runner-radius)) rotate(0deg)');
 await r.get('submitExam').onclick();assert.equal(r.get('reviewSubmitDialog').open,true);assert.match(r.get('submitDialogSummary').textContent,/1 道存疑/);
 assert.equal(r.apiCalls.filter(c=>c.url.endsWith('/submit')).length,0);r.get('cancelSubmit').onclick();
 assert.equal(r.get('questionIndex').textContent,'第 1 题');await r.get('submitExam').onclick();const pending=r.get('confirmSubmit').onclick();await flush();assert.equal(r.get('fuseProgress').dataset.phase,'burst');assert.equal(r.get('examResult').hidden,true);r.runTimers(1850);await flush();assert.equal(r.get('kissDialog').open,true);assert.equal(r.get('examResult').hidden,true);r.get('kissSkip').onclick();await pending;await flush();
 const call=r.apiCalls.find(c=>c.url.endsWith('/submit'));const payload=JSON.parse(call.opts.body);assert.deepEqual(Object.keys(payload).sort(),['answers','attempt_id','password']);assert.equal(Object.keys(payload.answers).length,10);
 assert.match(r.get('fanDebrief').innerHTML,/铁蛋频道优先/);assert.match(r.get('clipRecapList').innerHTML,/BV1DN4y1D7WN/);
 assert.equal(r.get('betelDialog').open,false);assert.equal(r.get('portraitDialog').open,true);assert.equal(r.get('resultPortraitPanel').hidden,false);assert.equal(r.get('portraitImage').hidden,false);assert.equal(r.get('portraitImage').src,r.get('resultPortraitImage').src);assert.ok(r.drawText.includes('铁蛋·名场面典藏家'));assert.ok(r.drawText.includes('名场面场记'));assert.equal(storage.size,0);
});

test('交卷失败不会提前爆开，也不会丢失答题记录',async()=>{
 const storage=new Map(),f=fixture(storage,false,true);await flush();await f.level.onclick();await f.verify();for(let i=0;i<10;i++){f.jump(i);f.choose('A')}
 await f.get('submitExam').onclick();await f.get('confirmSubmit').onclick();
 assert.equal(f.get('fuseProgress').dataset.phase,'ready');assert.equal(f.get('examResult').hidden,true);assert.equal(storage.size,1);
});
test('连答可关闭，标记题不会自动跳转，蛋牛问候可交互',async()=>{
 const f=fixture();await flush();f.get('greetEgg').onclick();assert.match(f.get('lobbyReaction').textContent,/铁蛋/);f.get('greetBull').onclick();assert.match(f.get('lobbyReaction').textContent,/牛/);
 await f.level.onclick();await f.verify();f.get('rapidSwitch').onclick();f.choose('A');f.runTimers(650);assert.equal(f.get('questionIndex').textContent,'第 2 题');
 f.get('markQuestion').onclick();f.choose('A');f.runTimers(650);assert.equal(f.get('questionIndex').textContent,'第 2 题');
 f.jump(2);f.choose('A');f.get('rapidSwitch').onclick();f.runTimers(650);assert.equal(f.get('questionIndex').textContent,'第 3 题');
 assert.equal(f.apiCalls.filter(c=>c.url.endsWith('/submit')).length,0);
});

test('前四级免密码直入开考、续考与复盘；研究生及开启内测密码时每次进入须验证',async()=>{
 const open=fixture();await flush();
 await open.level.onclick();await flush();
 assert.equal(open.get('betaDialog').open,false);assert.equal(open.get('examPlay').hidden,false);
 open.get('backLobby').onclick();assert.equal(open.get('questionOptions').innerHTML,'');
 await open.get('resumeBtn').onclick();await flush();
 assert.equal(open.get('betaDialog').open,false);assert.equal(open.get('examPlay').hidden,false);
 open.get('backLobby').onclick();
 await open.get('examHistory').onclick({target:{closest:()=>({dataset:{history:'hist-1'}})}});await flush();
 assert.equal(open.get('betaDialog').open,false);assert.equal(open.get('examResult').hidden,false);

 const grad=fixture(new Map(),false,false,true,true,false,{id:'grad-gate',level:'graduate',questions:questions.slice(0,2)});await flush();
 grad.level.onclick();assert.equal(grad.get('betaDialog').open,true);assert.equal(grad.get('examPlay').hidden,true);
 await grad.verify('bad');assert.equal(grad.get('betaDialog').open,true);assert.equal(grad.get('examPlay').hidden,true);assert.match(grad.get('betaError').textContent,/不正确/);
 await grad.verify();assert.equal(grad.get('examPlay').hidden,false);
 grad.get('backLobby').onclick();assert.equal(grad.get('questionOptions').innerHTML,'');
 grad.get('resumeBtn').onclick();assert.equal(grad.get('betaDialog').open,true);
 await grad.verify();assert.equal(grad.get('examPlay').hidden,false);

 const gated=fixture(new Map(),false,false,true,false,false,attempt,true);await flush();
 gated.level.onclick();assert.equal(gated.get('betaDialog').open,true);assert.equal(gated.get('examPlay').hidden,true);
 await gated.verify('bad');assert.equal(gated.get('betaDialog').open,true);
 await gated.verify();assert.equal(gated.get('examPlay').hidden,false);
});

test('未过考试：牛粪演出之后，满屏槟榔闪光必须先于成绩；可跳过且不改变成绩',async()=>{
 const f=fixture(new Map(),false,false,false);await flush();f.level.onclick();await f.verify();
 for(let i=0;i<10;i++){f.jump(i);f.choose('A')}
 await f.get('submitExam').onclick();const pending=f.get('confirmSubmit').onclick();await flush();
 assert.equal(f.get('betelDialog').open,false);assert.equal(f.get('examResult').hidden,true);
 f.runTimers(1850);await flush();assert.equal(f.get('betelDialog').open,true);assert.equal(f.get('examResult').hidden,true);
 f.get('betelSkip').onclick();await pending;assert.equal(f.get('betelDialog').open,false);assert.equal(f.get('examResult').hidden,false);assert.equal(f.get('resultScore').innerHTML,'60<span>%</span>');
});
test('减少动态效果自动降级，已完成的考试不会重复触发闪光',async()=>{
 for(const repeat of [false,true]){
  const f=fixture(new Map(),false,false,false,true,repeat);await flush();f.level.onclick();await f.verify();
  for(let i=0;i<10;i++){f.jump(i);f.choose('A')}
  await f.get('submitExam').onclick();const pending=f.get('confirmSubmit').onclick();await flush();
  if(!repeat){assert.equal(f.get('betelDialog').dataset.reduced,'true');assert.equal(f.get('betelDialog').open,true);f.runTimers(850)}else assert.equal(f.get('betelDialog').open,false);
  await pending;assert.equal(f.get('examResult').hidden,false);
 }
});
test('参考动作新版演出 3.5 秒后自动揭晓成绩，不需手动跳过',async()=>{
 const f=fixture(new Map(),false,false,false);await flush();f.level.onclick();await f.verify();
 for(let i=0;i<10;i++){f.jump(i);f.choose('A')}
 await f.get('submitExam').onclick();const pending=f.get('confirmSubmit').onclick();await flush();f.runTimers(1850);await flush();
 assert.equal(f.get('betelDialog').open,true);assert.equal(f.get('examResult').hidden,true);
 f.runTimers(3500);await pending;assert.equal(f.get('betelDialog').open,false);assert.equal(f.get('examResult').hidden,false);
});

test('研究生混合题型全部答完可以交卷，提交数组和文本',async()=>{
 const q=questions.slice(0,4).map((q,i)=>({...q,type:['single','multi','judge','fill'][i],options:i===2?{A:'正确',B:'错误'}:i===3?undefined:q.options}));
 const f=fixture(new Map(),false,false,true,true,false,{id:'graduate-fixture',level:'graduate',questions:q});await flush();f.level.onclick();await f.verify();
 f.choose('A');f.jump(1);f.choose('A');f.choose('C');f.jump(2);f.choose('B');f.jump(3);f.get('fillAnswer').value='答案';f.get('fillAnswer').oninput();
 assert.equal(f.get('ringCount').textContent,'4 / 4');
 await f.get('submitExam').onclick();assert.equal(f.get('reviewSubmitDialog').open,true);
 const pending=f.get('confirmSubmit').onclick();await flush();assert.equal(f.get('kissDialog').open,true);f.runTimers(900);await pending;const payload=JSON.parse(f.apiCalls.find(c=>c.url.endsWith('/submit')).opts.body);
 assert.deepEqual(payload.answers[q[1].id],['A','C']);assert.equal(payload.answers[q[3].id],'答案');
});

test('通关：炸牛粪后出现亲亲庆祝，3.35秒自动显示成绩，不触发失败动画',async()=>{
 const f=fixture();await flush();f.level.onclick();await f.verify();
 for(let i=0;i<10;i++){f.jump(i);f.choose('A')}
 await f.get('submitExam').onclick();const pending=f.get('confirmSubmit').onclick();await flush();
 assert.equal(f.get('kissDialog').open,false);assert.equal(f.get('examResult').hidden,true);
 f.runTimers(1850);await flush();assert.equal(f.get('kissDialog').open,true);assert.equal(f.get('betelDialog').open,false);assert.equal(f.get('examResult').hidden,true);
 f.runTimers(3350);await pending;assert.equal(f.get('kissDialog').open,false);assert.equal(f.get('examResult').hidden,false);assert.equal(f.get('resultScore').innerHTML,'80<span>%</span>');assert.equal(f.get('portraitDialog').open,true);
});
test('通关亲亲支持减少动态效果、跳过；已完成成绩不重复播放',async()=>{
 for(const repeat of [false,true]){
  const f=fixture(new Map(),false,false,true,true,repeat);await flush();f.level.onclick();await f.verify();
  for(let i=0;i<10;i++){f.jump(i);f.choose('A')}
  await f.get('submitExam').onclick();const pending=f.get('confirmSubmit').onclick();await flush();
  if(!repeat){assert.equal(f.get('kissDialog').dataset.reduced,'true');assert.equal(f.get('kissDialog').open,true);f.get('kissSkip').onclick()}else assert.equal(f.get('kissDialog').open,false);
  await pending;assert.equal(f.get('examResult').hidden,false);assert.equal(f.get('betelDialog').open,false);
 }
});

test('研究生多空输入支持部分作答并正确提交数组',async()=>{
 const q=[{...questions[0],type:'fill',blank_count:2,points:4,options:undefined}];
 const f=fixture(new Map(),false,false,true,true,false,{id:'graduate-v2-fixture',level:'graduate',questions:q});await flush();f.level.onclick();await f.verify();
 f.get('fillAnswer0').value='甲';f.get('fillAnswer0').oninput();assert.equal(f.get('ringCount').textContent,'1 / 1');
 await f.get('submitExam').onclick();const pending=f.get('confirmSubmit').onclick();await flush();f.runTimers(900);await pending;
 const payload=JSON.parse(f.apiCalls.find(c=>c.url.endsWith('/submit')).opts.body);assert.deepEqual(payload.answers[q[0].id],['甲','']);
});

test('研究生整卷先填身份、连续作答，提交后完整红笔批改并保留身份与总分',async()=>{
 const qs=Array.from({length:28},(_,i)=>({id:'formal-'+i,person:i%2?'DANK1NG':'Karsamzing苏弟',question:'模拟题 '+(i+1),type:i<12?'single':i<18?'multi':'fill',points:i<12?3:i<18?5:i<25?4:2,blank_count:i<18?undefined:i<25?2:1,options:{A:'甲',B:'乙',C:'丙',D:'丁'}}));
 const f=fixture(new Map(),false,false,true,true,false,{id:'formal-fixture',level:'graduate',paper:'B',questions:qs});await flush();f.level.onclick();await f.verify();
 assert.match(f.get('gradPaperLive').innerHTML,/牛牛传媒研究生准入考试/);
 assert.match(f.get('gradPaperLive').innerHTML,/模拟题 28/);
 assert.match(f.get('gradPaperLive').innerHTML,/paperCandidateRoom/);
 await f.get('paperSubmit').onclick();assert.equal(f.get('reviewSubmitDialog').open,false);
 f.get('paperCandidateName').oninput({target:{value:'预览串子'}});f.get('paperCandidateRoom').oninput({target:{value:'123456'}});
 for(let i=0;i<18;i++){
  for(const k of i<12?['A']:['A','C'])f.get('gradPaperLive').onclick({target:{closest(sel){return sel==='[data-paper-i]'?{dataset:{paperI:String(i),paperK:k}}:{querySelectorAll:()=>[]}}}});
 }
 for(let i=18;i<28;i++)for(let j=0;j<qs[i].blank_count;j++)f.get('gradPaperLive').oninput({target:{matches:()=>true,dataset:{paperFill:String(i),blank:String(j)},value:'测试'}});
 assert.equal(f.get('paperAnswered').textContent,'已答 28 / 28 题');
 await f.get('paperSubmit').onclick();assert.equal(f.get('reviewSubmitDialog').open,true);
 const pending=f.get('confirmSubmit').onclick();await flush();f.runTimers(900);await pending;
 const body=JSON.parse(f.apiCalls.find(c=>c.url.endsWith('/submit')).opts.body);
 assert.deepEqual(body.candidate,{name:'预览串子',room:'123456'});
 assert.match(f.get('gradPaperMarked').innerHTML,/预览串子/);assert.match(f.get('gradPaperMarked').innerHTML,/123456/);
 assert.match(f.get('gradPaperMarked').innerHTML,/paper-score-number">100/);
 assert.match(f.get('gradPaperMarked').innerHTML,/paper-question-mark/);assert.match(f.get('gradPaperMarked').innerHTML,/本场娱乐人格分析/);
 assert.equal(f.get('classicReviewPanel').hidden,true);
});
