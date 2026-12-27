import { randomInt } from 'node:crypto';
export const LEVELS = Object.freeze({
 calf:{count:10,reward:10,label:'初级牛犊认证',certificate:'牛牛宇宙居住证'},
 satellite:{count:20,reward:20,label:'卫星通行证',certificate:'牛牛宇宙卫星通行证'},
 planet:{count:40,reward:40,label:'行星通行证',certificate:'牛牛宇宙行星通行证'},
 star:{count:50,reward:50,label:'恒星通行证',certificate:'牛牛宇宙恒星通行证'},
 graduate:{count:28,reward:60,label:'牛牛传媒研究生准入考试',certificate:'牛牛传媒研究生准入证'}
});
export const RESIDENT_DIFFICULTY_QUOTAS = Object.freeze({
 calf: Object.freeze({ 1: 4, 2: 1, 3: 0, 4: 0 }),
 satellite: Object.freeze({ 1: 3, 2: 5, 3: 2, 4: 0 }),
 planet: Object.freeze({ 1: 2, 2: 7, 3: 7, 4: 4 }),
 star: Object.freeze({ 1: 0, 2: 5, 3: 10, 4: 10 })
});
export const LEVEL_ORDER=Object.keys(LEVELS);
export const PEOPLE=['DANK1NG','Karsamzing苏弟'];
export const KEYS=['A','B','C','D'];
export function prerequisites(level,passed){if(level==='graduate')return true;let index=LEVEL_ORDER.indexOf(level);return index>=0 && LEVEL_ORDER.slice(0,index).every(x=>passed.includes(x));}
export function shuffle(input){const a=[...input];for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}return a;}
export const questionType=q=>q.type||'single';
export const normalizeFill=s=>String(s??'').normalize('NFKC').trim().toLowerCase().replace(/[\s\p{P}]/gu,'');
export function normalizeCandidate(value){
 if(!value||typeof value.name!=='string'||typeof value.room!=='string')return null;
 const name=value.name.trim(),room=value.room.trim();
 if(!name||name.length>30||/[\p{Cc}\p{Cf}]/u.test(name)||!/^\d{1,20}$/.test(room))return null;
 return {name,room};
}
export function fillMarks(q,value){
 if(questionType(q)!=='fill'||!Array.isArray(q.blanks))return undefined;
 return q.blanks.map((b,i)=>({answer:b.answer_text,correct:b.accepted_answers.some(a=>normalizeFill(a)===normalizeFill(value?.[i]))}));
}
export function normalizeResponse(q,value){
 const type=questionType(q);
 if(type==='fill'&&Array.isArray(q.blanks))return Array.isArray(value)&&value.length===q.blanks.length&&value.every(v=>typeof v==='string'&&v.trim().length<=120)&&value.some(normalizeFill)?value.map(v=>v.trim()):null;
 if(type==='fill')return typeof value==='string'&&value.trim().length<=120&&normalizeFill(value)?value.trim():null;
 if(type==='multi')return Array.isArray(value)&&value.length>0&&value.every(k=>KEYS.includes(k))&&new Set(value).size===value.length?[...value].sort():null;
 return typeof value==='string'&&Object.hasOwn(q.options||{},value.toUpperCase())?value.toUpperCase():null;
}
export function responseCorrect(q,value){
 const v=normalizeResponse(q,value),type=questionType(q);if(v===null)return false;
 if(type==='fill'&&Array.isArray(q.blanks))return q.blanks.every((b,i)=>b.accepted_answers.some(a=>normalizeFill(a)===normalizeFill(v[i])));
 if(type==='fill')return q.accepted_answers.some(a=>normalizeFill(a)===normalizeFill(v));
 if(type==='multi')return v.join(',')===[...q.answer].sort().join(',');
 return v===q.answer;
}
export function responseText(q,value){
 const v=normalizeResponse(q,value);return v===null?'未答':questionType(q)==='fill'?(Array.isArray(v)?v.map(x=>x||'未填').join('；'):v):Array.isArray(v)?v.map(k=>q.options[k]).join('；'):q.options[v];
}
export function validateBank(bank,{graduate=false}={}){
 const pool=(bank.sections||[]).flatMap(s=>(s.questions||[]).map(q=>({...q,person:s.person})));
 const ids=new Set(), stems=new Set(), facts=new Set();
 for(const q of pool){const stem=q.question.normalize('NFKC').replace(/[\p{P}\s]/gu,'');
 const type=questionType(q),allowed=type==='judge'?['A','B']:type==='fill'?[]:KEYS;
 const vals=allowed.map(k=>String(q.options?.[k]||'').trim());
 const optionsValid=type==='fill'?(!q.options||Object.keys(q.options).length===0):Object.keys(q.options||{}).length===allowed.length&&allowed.every(k=>typeof q.options?.[k]==='string')&&vals.every(Boolean)&&new Set(vals.map(v=>v.toLowerCase())).size===vals.length;
 const validBlank=b=>Array.isArray(b?.accepted_answers)&&b.accepted_answers.length>0&&b.accepted_answers.every(a=>typeof a==='string'&&normalizeFill(a))&&b.accepted_answers.includes(b.answer_text);
 const answerValid=type==='fill'&&Array.isArray(q.blanks)?q.blanks.length>0&&q.blanks.every(validBlank)&&q.answer_text===q.blanks.map(b=>b.answer_text).join('；'):type==='fill'?Array.isArray(q.accepted_answers)&&q.accepted_answers.length>0&&q.accepted_answers.every(a=>typeof a==='string'&&normalizeFill(a))&&q.accepted_answers.includes(q.answer_text):type==='multi'?Array.isArray(q.answer)&&q.answer.length>=2&&q.answer.length<4&&new Set(q.answer).size===q.answer.length&&q.answer.every(k=>KEYS.includes(k))&&q.answer.map(k=>q.options[k]).join('；')===q.answer_text:allowed.includes(q.answer)&&q.options[q.answer]===q.answer_text;
 const difficultyValid=q.difficulty===undefined||q.difficulty===null||(Number.isInteger(q.difficulty)&&q.difficulty>=1&&q.difficulty<=4);
 if(!PEOPLE.includes(q.person)||typeof q.id!=='string'||!q.id||!stem||typeof q.fact_id!=='string'||!q.fact_id||facts.has(q.fact_id)||ids.has(q.id)||stems.has(stem)||!(graduate?['single','multi','judge','fill']:['single']).includes(type)||!optionsValid||!answerValid||!difficultyValid||!/^https:\/\/www\.bilibili\.com\/video\/BV[\w]+\/$/.test(q.source_url))throw Error('Invalid exam question '+q.id);
 ids.add(q.id);stems.add(stem);facts.add(q.fact_id);}
 if(Number(bank.total_questions)!==pool.length||(!graduate&&PEOPLE.some(p=>pool.filter(q=>q.person===p).length<60)))throw Error('Insufficient balanced bank');
 if(graduate){
  const types={single:12,multi:6,fill:10};
  if(pool.length!==84||pool.some(q=>!['A','B','C'].includes(q.paper)||!Array.isArray(q.source_fact_ids)||!q.source_fact_ids.length||q.source_fact_ids.some(f=>typeof f!=='string'||!f)))throw Error('Graduate papers invalid');
  const sourcedFacts=pool.flatMap(q=>q.source_fact_ids);if(new Set(sourcedFacts).size!==sourcedFacts.length)throw Error('Graduate source facts overlap');
  for(const paper of ['A','B','C']){
   const qs=pool.filter(q=>q.paper===paper);
   if(qs.length!==28||Object.entries(types).some(([t,n])=>qs.filter(q=>questionType(q)===t).length!==n)||qs.filter(q=>questionType(q)==='fill').reduce((n,q)=>n+(q.blanks?.length||0),0)!==17||qs.some(q=>q.points!==(questionType(q)==='single'?3:questionType(q)==='multi'?5:2*(q.blanks?.length||0)))||new Set(qs.map(q=>q.order)).size!==28||qs.some(q=>!Number.isInteger(q.order)||q.order<1||q.order>28))throw Error('Graduate format invalid: '+paper);
  }
 }
 return pool;
}
function pickByDifficulty(group,quotas){
 const buckets=new Map([[1,[]],[2,[]],[3,[]],[4,[]]]);
 for(const q of shuffle(group)){
  const tier=Number.isInteger(q.difficulty)&&q.difficulty>=1&&q.difficulty<=4?q.difficulty:2;
  buckets.get(tier).push(q);
 }
 const chosen=[];
 for(const tier of [1,2,3,4]){
  let need=quotas[tier]||0;
  const searchOrder=[tier,...[1,2,3,4].filter(t=>t!==tier).sort((a,b)=>Math.abs(a-tier)-Math.abs(b-tier)||a-b)];
  for(const srcTier of searchOrder){
   const list=buckets.get(srcTier);
   while(need>0&&list.length){chosen.push(list.pop());need--;}
   if(!need)break;
  }
 }
 return chosen;
}
export function draw(pool,count,level){
 if(!Number.isInteger(count)||count%2||count<2)throw Error('Invalid count');
 const quotas=level?RESIDENT_DIFFICULTY_QUOTAS[level]:null;
 const hasDifficulty=Boolean(quotas)&&pool.some(q=>Number.isInteger(q.difficulty)&&q.difficulty>=1&&q.difficulty<=4);
 return shuffle(PEOPLE.flatMap(p=>{
  const group=pool.filter(q=>q.person===p);
  if(group.length<count/2)throw Error('Insufficient bank');
  return hasDifficulty?pickByDifficulty(group,quotas):shuffle(group).slice(0,count/2);
 })).map(shuffleOptions);
}
function shuffleOptions(q,fixedOrder){
 const type=questionType(q);if(type==='fill'||type==='judge')return {...q};
 const order=Array.isArray(fixedOrder)?fixedOrder:shuffle(KEYS),options=Object.fromEntries(KEYS.map((k,i)=>[k,q.options[order[i]]]));
 const answer=type==='multi'?q.answer.map(k=>KEYS[order.indexOf(k)]).sort():KEYS[order.indexOf(q.answer)];
 return {...q,options,answer};
}
// Same published paper for every candidate, including choice order.
const choicePermutations=KEYS.flatMap(a=>KEYS.filter(b=>b!==a).flatMap(b=>KEYS.filter(c=>c!==a&&c!==b).map(c=>[a,b,c,KEYS.find(d=>d!==a&&d!==b&&d!==c)])));
export function drawGraduate(pool,paper='A'){return pool.filter(q=>q.paper===paper).sort((a,b)=>a.order-b.order).map(q=>shuffleOptions(q,choicePermutations[(q.order*7+3)%24]));}
export function drawResident(pool,level,firstAttempts=[]){
 const first=firstAttempts.find(row=>row.level===level);
 const used=new Set(firstAttempts.filter(row=>row.level!==level).flatMap(row=>row.questions.map(q=>q.id)));
 // Retries do not reserve additional questions. First issued papers remain reserved even if abandoned.
 return draw(first?pool:pool.filter(q=>!used.has(q.id)),LEVELS[level].count,level);
}
export function earnedPoints(q,value){
 const v=normalizeResponse(q,value);if(v===null)return 0;
 if(questionType(q)==='multi')return v.some(k=>!q.answer.includes(k))?0:v.length===q.answer.length?5:2;
 if(questionType(q)==='fill'&&Array.isArray(q.blanks))return 2*q.blanks.filter((b,i)=>b.accepted_answers.some(a=>normalizeFill(a)===normalizeFill(v[i]))).length;
 return responseCorrect(q,v)?q.points:0;
}
export function grade(review,attemptId){
 const correct=review.filter(q=>q.is_correct).length,total=review.length,weighted=review.every(q=>Number.isFinite(q.points)&&Number.isFinite(q.earned_points)),score=weighted?review.reduce((n,q)=>n+q.earned_points,0):Math.round(100*correct/total),passed=weighted?score>=80:correct*5>=total*4,perfect=weighted?score===100:correct===total;
 const feedback=perfect?'你真的断了…':passed?'你真会啊':score>=50?'鼓励鼓励…':score>=30?'你懂条毛':'你就不会';
 function group(key){const m=new Map();for(const q of review){const k=q[key]||'经典名场面';const v=m.get(k)||{total:0,correct:0};v.total++;v.correct+=Number(q.is_correct);m.set(k,v);}return [...m].map(([name,v])=>({[key]:name,...v,accuracy:Math.round(100*v.correct/v.total)}));}
 const stats=group('person'),topics=group('topic');
 const d=stats.find(x=>x.person===PEOPLE[0])?.accuracy||0,s=stats.find(x=>x.person===PEOPLE[1])?.accuracy||0;
 const fan_profile=buildFanProfile({stats,topics,review,passed,perfect,score,d,s});
 return {score,passed,perfect,feedback,personality:fan_profile.title,personality_copy:fan_profile.copy,portrait:fan_profile.side,fan_profile,person_stats:stats,topic_stats:topics};
}
const TYPE_TITLES=Object.freeze({
 DMHS:['蛋牛双屏结晶考子','名场面双线稳定输出，梗库像两个直播间同时开着。'],
 DMHV:['蛋牛切片爆梗王','大部分名场面都接住了，少数题材忽冷忽热，节目效果拉满。'],
 DMRS:['双栖补档小牛蛋','两条线都在慢慢解锁，复盘就是你的成长路线。'],
 DMRV:['蛋牛弹幕考古新星','有些梗一眼就认得，有些还需要回放，下次再冲。'],
 DGHS:['蛋牛双解说席','赛事和游戏线索稳定接收，双线都能跟上。'],
 DGHV:['双频道残局研究员','竞技线表现抢眼，再补一两个梗类就更完整。'],
 DGRS:['赛场见习观察员','两条竞技线都在积累，先从经典赛事切片补起。'],
 DGRV:['赛场梗点探索牛','有记忆高光，也有未解锁的片段，适合专门复盘。'],
 PMHS:['专线名场面典藏家','一条直播间的梗更熟，另一条还有新地图。'],
 PMHV:['节目效果专线考子','擅长接本线的梗，跨题材表现还有提升空间。'],
 PMRS:['频道巡游补档员','专线记忆正在形成，另一条线等你来解锁。'],
 PMRV:['专线半熟梗雷达','抓到几个经典画面，梗与梗之间还需要串联。'],
 PGHS:['赛场专线解说考子','更熟悉一位主播的竞技片段，稳定完成本场。'],
 PGHV:['残局回放收藏家','竞技记忆突出，一些类别还需要补齐。'],
 PGRS:['专线赛事见习生','有偏爱的答题强项，循着竞技切片继续补档。'],
 PGRV:['残局频道实习考子','先记住最熟悉的一条线，错题是你的训练场。']
});
// Cosmetic inspiration only: classify explicit game mentions, not guesses from distractors.
const OUTFITS=Object.freeze([
 {id:'valorant',name:'绯光训练服',inspiration:'无畏契约',pattern:/无畏契约|valorant|瓦罗兰特|打瓦|瓦区|瓦选手|瓦的|玩瓦/i},
 {id:'delta',name:'苔绿行动服',inspiration:'三角洲行动',pattern:/三角洲|delta\s*force|烽火地带/i},
 {id:'cs',name:'深蓝解说服',inspiration:'CS',pattern:/反恐精英|counter[-\s]?strike|(?:^|[^a-z\d])cs(?:2|:go|go)?(?![a-z\d])/i}
]);
export function chooseOutfit(review){
 const buckets=OUTFITS.map(x=>({...x,total:0,correct:0}));
 for(const q of review){
  const text=[q.topic,q.question,q.correct_text].filter(Boolean).join(' ');
  const matches=buckets.filter(x=>x.pattern.test(text));
  if(matches.length!==1)continue; // cross-game clips are not a clear signal
  matches[0].total++;if(q.is_correct)matches[0].correct++;
 }
 const picked=buckets.filter(x=>x.total>0).sort((a,b)=>b.correct-a.correct||b.total-a.total||a.id.localeCompare(b.id))[0];
 if(!picked)return{id:'original',name:'星图居民服',inspiration:'蛋牛原创',evidence:'本场无明确单一游戏线索，使用原创日常装扮。'};
 return {id:picked.id,name:picked.name,inspiration:picked.inspiration,evidence:'本场关联题 '+picked.correct+'/'+picked.total+' 答对，装扮仅供娱乐。'};
}
export function buildFanProfile({stats,topics,review,passed,perfect,score,d,s}){
 const gap=Math.abs(d-s),side=gap>=25?(d>s?'egg':'bull'):'dual',dual=side==='dual';
 const isGame=q=>/赛场|赛事|竞技|职业|操作|战术|比赛|游戏知识/i.test(String(q.topic||''));
 const rate=qs=>qs.length?Math.round(100*qs.filter(q=>q.is_correct).length/qs.length):null;
 const game=review.filter(isGame),meme=review.filter(q=>!isGame(q)),gRate=rate(game),mRate=rate(meme);
 const gaming=gRate!==null&&((mRate===null)||(gRate>mRate));
 const samples=topics.filter(t=>t.total>=2),spread=samples.length>=2?Math.max(...samples.map(t=>t.accuracy))-Math.min(...samples.map(t=>t.accuracy)):null;
 const steady=spread===null||spread<=35;
 const code=(dual?'D':'P')+(gaming?'G':'M')+(passed?'H':'R')+(steady?'S':'V');
 const variant=TYPE_TITLES[code];
 const sideName=side==='egg'?'铁蛋':side==='bull'?'牛人':'蛋牛';
 const motif=side==='egg'?(gaming?'赛场耳机':'紫色舞步 · 榔子梗印章'):side==='bull'?(gaming?'解说耳机':'牛角 · 冷静牛'):gaming?'双线解说耳机':'蛋壳 · 牛角';
 const title=perfect?'蛋牛宇宙满分结晶':(dual?variant[0]:sideName+'·'+variant[0].replace('专线',''));
 return {code,title,outfit:chooseOutfit(review),copy:perfect?'所有题目全部答对，蛋牛双线全收集。':variant[1],side,motif,collection:perfect?'满分限定':'居民图鉴',
 axes:[
  {key:'focus',label:'频道分布',value:dual?'D · 双栖':'P · 专线',evidence:'铁蛋 '+d+'%，牛人 '+s+'%，相差 '+gap+' 个百分点'},
  {key:'theme',label:'记忆偏向',value:gaming?'G · 赛场':'M · 名场面',evidence:'赛场 '+(gRate===null?'本场未覆盖':gRate+'%')+' / 名场面 '+(mRate===null?'本场未覆盖':mRate+'%')+(gRate===mRate?'（同分按名场面）':'')},
  {key:'level',label:'认证状态',value:passed?'H · 高能通关':'R · 补档成长',evidence:'本场得分 '+score+' / 100（80 起通过）'},
  {key:'range',label:'题材覆盖',value:spread===null?'S · 待更多样本':steady?'S · 较均衡':'V · 强弱分明',evidence:spread===null?'题材样本不足，暂按 S 展示':'至少两题的类别间正确率差 '+spread+' 个百分点'}
 ]};
}
