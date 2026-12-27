(function(){
'use strict';
const $=id=>document.getElementById(id),gate=$('examAuthGate'),main=$('examMain'),lobby=$('examLobby'),play=$('examPlay'),resultView=$('examResult');
const names={calf:'初级牛犊认证',satellite:'卫星通行证',planet:'行星通行证',star:'恒星通行证',graduate:'牛牛传媒研究生准入考试'},levels=Object.keys(names),keys=['A','B','C','D'];
let graduateAvailable=false,residentPasswordRequired=false,ignitionTimer=null,attempt=null,answers={},index=0,history=[],passed=[],busy=false,authId=null,authEpoch=0,loaded=false,result=null,wrongOnly=false,reportedIds=new Set(),timer,marked=new Set(),companion=true,rapid=false,advanceTimer=null,helloCount={egg:0,bull:0},arenaMessage="蛋牛双线已就位，准备开播！";
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ICO_LOCK='<svg class="exam-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.2" y="7.2" width="9.6" height="6.8" rx="1.6"/><path d="M5.4 7.2V5.3a2.6 2.6 0 0 1 5.2 0v1.9"/></svg>';
const ICO_STAR_ON='<svg class="exam-ico" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1.8l1.85 3.75 4.15.6-3 2.93.71 4.12L8 11.25 4.29 13.2 5 9.08 2 6.15l4.15-.6L8 1.8z"/></svg>';
const ICO_STAR_OFF='<svg class="exam-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.8l1.85 3.75 4.15.6-3 2.93.71 4.12L8 11.25 4.29 13.2 5 9.08 2 6.15l4.15-.6L8 1.8z"/></svg>';
const ICO_PLAY='<svg class="exam-ico" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4.5 3.1a.9.9 0 0 1 1.36-.77l7.3 4.4a.9.9 0 0 1 0 1.54l-7.3 4.4A.9.9 0 0 1 4.5 11.9V3.1z"/></svg>';
const ICO_EGG='<svg class="exam-ico exam-ico-side" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="8" cy="8.5" rx="4.6" ry="5.7"/><path d="M5.4 6.5l1.4-1.2 1.2 1 1.4-1.2 1.2 1.1"/></svg>';
const ICO_BULL='<svg class="exam-ico exam-ico-side" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.3 5.8C2.8 4.1 3 2.6 4.7 3.2c.8.3 1.3 1 1.8 1.9M11.7 5.8c1.5-1.7 1.3-3.2-.4-2.6-.8.3-1.3 1-1.8 1.9"/><ellipse cx="8" cy="9.4" rx="4.8" ry="4.2"/></svg>';
const ICO_CHECK='<svg class="exam-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.2 8.4l3 3 6.6-6.8"/></svg>';
function notify(s){const t=$('examToast');t.textContent=s;t.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>t.classList.remove('show'),3200)}
async function api(url,method='GET',data){const r=await fetch(url,{method,credentials:'same-origin',cache:'no-store',...(method==='GET'?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(data||{})})});const d=await r.json();if(!r.ok){const e=new Error(d.error||'请求失败');e.status=r.status;throw e}return d}
function show(which){cancelAdvance();lobby.hidden=which!=='lobby';play.hidden=which!=='play';resultView.hidden=which!=='result';document.body.classList.toggle('exam-in-play',which==='play');document.body.classList.toggle('exam-in-result',which==='result');window.scrollTo({top:0,behavior:'instant'})}
const storageKey=()=>attempt?'nn_exam_v3_'+authId+'_'+attempt.id:'';
function save(){if(attempt)try{localStorage.setItem(storageKey(),JSON.stringify({answers,index,marked:[...marked],companion,rapid,candidate}))}catch(e){}}
function restore(){cancelAdvance();answers={};index=0;candidate={name:'',room:''};marked=new Set();companion=true;rapid=false;arenaMessage="蛋牛双线已就位，准备开播！";try{const a=JSON.parse(localStorage.getItem(storageKey())||'{}');candidate={name:String(a.candidate?.name||'').slice(0,30),room:String(a.candidate?.room||'').slice(0,20)};for(const q of attempt.questions){if(validAnswer(q,a.answers?.[q.id]))answers[q.id]=a.answers[q.id]}index=Math.min(attempt.questions.length-1,Math.max(0,Math.trunc(Number(a.index)||0)));marked=new Set(attempt.questions.filter(q=>Array.isArray(a.marked)&&a.marked.includes(q.id)).map(q=>q.id));companion=a.companion!==false;rapid=a.rapid===true}catch(e){}}
function unlocked(level){let i=levels.indexOf(level);return loaded&&i>=0&&(level==='graduate'?graduateAvailable:levels.slice(0,i).every(l=>passed.includes(l)))}
function needsPassword(level){return level==='graduate'||residentPasswordRequired}
function renderLocks(){const heroBadge=$('examHeroBadge');if(heroBadge)heroBadge.textContent=residentPasswordRequired?'内测版 · 测试中':'前四级已开放 · 研究生内测';$('journeyProgress').textContent=loaded?'已认证 '+levels.filter(l=>passed.includes(l)).length+' / '+levels.length:'认证进度加载中';document.querySelectorAll('[data-level]').forEach(b=>{const l=b.dataset.level,ok=unlocked(l),done=passed.includes(l);b.disabled=busy||!ok;if(!loaded){b.textContent='正在读取认证…'}else if(l==='graduate'&&!graduateAvailable){b.textContent='题库待开放'}else if(!ok){b.innerHTML=ICO_LOCK+'<span>先通过前级</span>'}else{b.textContent=done?'再次挑战 ↗':l==='graduate'?'内测开考 →':'开始考试 →'}b.closest('.level-card').classList.toggle('locked',!ok);b.closest('.level-card').querySelector('.level-stamp').textContent=done?'已认证':l==='graduate'&&!graduateAvailable?'筹备中':l==='graduate'?'内测中':ok?'可挑战':'待解锁'});$('resumeBanner').hidden=!attempt}
async function refreshAccount(){const epoch=authEpoch;try{const d=await api('/api/member/wallet');if(epoch!==authEpoch)return;$('examCoin').textContent=Number(d.wallet.balance||0).toLocaleString('zh-CN')}catch(e){$('examCoin').textContent='—'}}
async function loadHistory(){const epoch=authEpoch;try{const d=await api('/api/member/exam/history');if(epoch!==authEpoch)return;history=d.history||[];passed=d.passed_levels||[];graduateAvailable=d.graduate_available===true;residentPasswordRequired=d.resident_password_required===true;loaded=true;$('historyCount').textContent='最近 '+history.length+' 场';$('examHistory').innerHTML=history.length?history.map(h=>'<button class="history-row history-link" data-history="'+esc(h.id)+'"><span class="history-level">'+esc(names[h.level]||h.level)+'</span><span class="history-score">'+Number(h.score)+(h.level==='graduate'?' 分 ':'% ')+(h.score>=80?'通过':'未通过')+'</span><span class="history-reward">+'+Number(h.reward)+' 牛币</span><span class="history-date">'+new Date(h.completed_at).toLocaleDateString('zh-CN')+' ↗</span></button>').join(''):'<div class="history-empty">完成第一场考试后，你的认证档案会显示在这里。</div>'}catch(e){loaded=false;$('examHistory').textContent=e.message+'，请刷新重试。'}renderLocks()}
function openAttempt(a){attempt=a;restore();setupLivePaper();$('playLevelLabel').textContent=(names[a.level]||'认证考试')+(a.paper?' · '+a.paper+' 卷':'');renderQuestion();show('play');renderLocks();if(!attempt.questions.some(answered))ignite();}
async function resume(){const epoch=authEpoch;try{const d=await api('/api/member/exam/current');if(epoch!==authEpoch||busy||!play.hidden)return;if(typeof d.resident_password_required==='boolean')residentPasswordRequired=d.resident_password_required;attempt=d.attempt||null;renderLocks()}catch(e){notify(e.message)}}
let betaAction=null,betaPassword='';
function clearQuestion(){clearTimeout(ignitionTimer);$('fuseProgress').dataset.ignition='false';if(attempt)attempt={id:attempt.id,level:attempt.level,started_at:attempt.started_at,expires_at:attempt.expires_at};betaPassword='';$('questionText').textContent='';$('questionOptions').innerHTML='';$('answerMap').innerHTML='';$('gradPaperLive').innerHTML='';$('gradPaperLive').hidden=true;play.classList.remove('is-graduate-paper')}
function clearResult(){result=null;reportedIds=new Set();$('reviewList').innerHTML='';$('clipRecapList').innerHTML='';$('gradPaperMarked').innerHTML='';$('gradedPaperSection').hidden=true;}
function requestBeta(action){if(busy||!authId)return;betaAction=action;$('graduatePaperField').hidden=action.kind!=='start'||action.level!=='graduate'||!!attempt;$('graduatePaper').value='A';$('betaPassword').value='';$('betaPassword').type='password';$('betaToggle').textContent='显示';$('betaError').textContent='';$('betaTitle').textContent=action.level==='graduate'?'研究生内测通行证':'双核内测通行证';$('betaDescription').textContent=action.kind==='review'?(action.level==='graduate'?'请输入研究生专用内测密码，查看批改卷，请勿外传。':'请输入该场考试所属级别的内测密码，查看批改卷，请勿外传。'):action.level==='graduate'?'选择试卷并输入研究生专用内测密码。请勿外传试题。':'请输入前四级居民考试内测密码。请勿外传试题。';$('betaDialog').showModal();$('betaPassword').focus()}
async function runExamAction(action,pwd='',fromDialog=false){if(busy||!authId||!action)return;const epoch=authEpoch;busy=true;if(fromDialog){$('betaConfirm').disabled=true;$('betaCancel').disabled=true;$('betaError').textContent='';$('betaConfirm').textContent='验证中…'}renderLocks();
 try{const d=await api('/api/member/exam/'+(action.kind==='review'?'review':'start'),'POST',action.kind==='review'?{attempt_id:action.id,password:pwd}:{level:action.level,password:pwd,...(action.level==='graduate'?{paper:$('graduatePaper').value||'A'}:{})});if(epoch!==authEpoch)return;if(fromDialog){$('betaPassword').value='';$('betaDialog').close();betaAction=null}if(action.kind==='review')renderResult(d.result,false);else if(d.attempt?.questions?.length){betaPassword=pwd;openAttempt(d.attempt)}}catch(err){if(epoch===authEpoch){if(fromDialog){$('betaError').textContent=err.message;$('betaPassword').value='';$('betaPassword').focus()}else if(err.status===403&&/密码/.test(err.message||'')){residentPasswordRequired=true;busy=false;renderLocks();requestBeta(action);return}else{notify(err.message)}}}finally{if(epoch===authEpoch){busy=false;if(fromDialog){$('betaConfirm').disabled=false;$('betaCancel').disabled=false;$('betaConfirm').textContent='验证并进入'}renderLocks()}}}
function dispatchExamAction(action){if(busy||!authId||!action)return;if(needsPassword(action.level))return requestBeta(action);return runExamAction(action,'',false)}
function start(level){if(busy||!unlocked(level))return;return dispatchExamAction({kind:'start',level:attempt?.level||level})}
async function verifyBeta(e){e.preventDefault();if(busy||!betaAction)return;const pwd=$('betaPassword').value;if(!pwd)return;await runExamAction(betaAction,pwd,true)}
$('betaForm').onsubmit=verifyBeta;$('betaCancel').onclick=()=>{if(!busy){$('betaPassword').value='';betaAction=null;$('betaDialog').close()}};$('betaDialog').oncancel=e=>{if(busy)e.preventDefault();else{$('betaPassword').value='';betaAction=null}};$('betaToggle').onclick=()=>{const i=$('betaPassword');i.type=i.type==='password'?'text':'password';$('betaToggle').textContent=i.type==='password'?'显示':'隐藏';$('betaToggle').setAttribute('aria-label',i.type==='password'?'显示密码':'隐藏密码')};
function cancelAdvance(){if(advanceTimer!==null){clearTimeout(advanceTimer);advanceTimer=null}}
function motion(el,frames,options){if(!el||!el.animate||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;el.animate(frames,options)}
function greet(side){const responses=side==='egg'?['铁蛋集合了，镜头就位，切片开考！','户外频道营业中，紫色舞步先热热身。','蛋壳雷达启动，今天接几个梗？']:['冷静得像牛，路上慢慢答。','牛人已到集合点，双线一起营业。','牛角收到信号，下一站认证大厅。'];$('lobbyReaction').textContent=responses[helloCount[side]++%responses.length];motion($(side==='egg'?'greetEgg':'greetBull'),[{transform:'translateY(0)'},{transform:'translateY(-7px) rotate('+ (side==='egg'?'-3':'3')+'deg)'},{transform:'translateY(0)'}],{duration:420,easing:'ease-out'})}
const typeOf=q=>q.type||'single';
function validAnswer(q,v){const type=typeOf(q);return type==='fill'&&q.blank_count?Array.isArray(v)&&v.length===q.blank_count&&v.every(x=>typeof x==='string'&&x.length<=120)&&v.some(x=>/[\p{L}\p{N}\p{S}]/u.test(x)):type==='fill'?typeof v==='string'&&v.trim().length>0&&/[\p{L}\p{N}\p{S}]/u.test(v):type==='multi'?Array.isArray(v)&&v.length>0&&v.every(k=>keys.includes(k)):(type==='judge'?['A','B']:keys).includes(v)}
function answered(q){return validAnswer(q,answers[q.id])}
function ignite(){clearTimeout(ignitionTimer);const stage=$('fuseProgress');stage.dataset.ignition='true';ignitionTimer=setTimeout(()=>{stage.dataset.ignition='false';},1050)}

function arenaProgress(q){
 const n=attempt.questions.filter(answered).length,total=attempt.questions.length,p=n/total;
 const stages=[{at:0,label:'集合点 · 开场热身'},{at:.25,label:'第一站 · 节目效果'},{at:.5,label:'中途补给 · 双线中场'},{at:.75,label:'终点冲刺 · 最后回合'},{at:1,label:'双线收麦'}];
 $('arenaStage').textContent=stages.filter(x=>p>=x.at).at(-1).label;
 for(const [person,side] of [['DANK1NG','egg'],['Karsamzing苏弟','bull']]){
  const items=attempt.questions.filter(x=>x.person===person),done=items.filter(answered).length,percent=items.length?Math.round(done/items.length*100):0;
  $(side+'Count').textContent=done+' / '+items.length+' 已答';
  const meter=$(side+'Meter');meter.style.width=percent+'%';meter.parentElement.setAttribute('aria-valuenow',String(percent));
  $(side+'Team').classList.toggle('on-air',q.person===person);$(side+'Team').classList.toggle('line-complete',items.length>0&&done===items.length);
 }
 $('companionSwitch').setAttribute('aria-pressed',String(companion));$('companionSwitch').textContent='陪考弹幕：'+(companion?'开':'关');$('rapidSwitch').setAttribute('aria-pressed',String(rapid));$('rapidSwitch').textContent='连答：'+(rapid?'开':'关');
 $('arenaComment').hidden=!companion;$('arenaMessage').textContent=arenaMessage;
 $('activeQuestion').dataset.team=q.person==='DANK1NG'?'egg':'bull';
 $('markQuestion').setAttribute('aria-pressed',String(marked.has(q.id)));$('markQuestion').innerHTML=marked.has(q.id)?(ICO_STAR_ON+'<span>已标存疑</span>'):(ICO_STAR_OFF+'<span>标记存疑</span>');
 $('markedCount').textContent=marked.size;$('jumpMarked').disabled=marked.size===0;$('skipQuestion').disabled=n===total;
}
function jumpWhere(predicate){if(!attempt||busy)return;const qs=attempt.questions;for(let step=1;step<=qs.length;step++){const next=(index+step)%qs.length;if(predicate(qs[next])){move(next);if(!formalPaper(attempt))$('questionText').focus({preventScroll:true});return}}notify('没有符合条件的题目了')}
function toggleMark(){cancelAdvance();if(!attempt||busy)return;const id=attempt.questions[index].id;if(marked.has(id)){marked.delete(id);notify('已取消存疑标记')}else{marked.add(id);notify('已暂存，交卷前可以再检查')}save();renderQuestion();$('markQuestion').focus({preventScroll:true})}
function renderFuse(n,total){
 const fraction=Math.max(0,Math.min(1,n/total)),pct=100*fraction,angle=180*fraction;
 const ring=$('fuseRing');ring.setAttribute('aria-valuenow',String(Math.round(pct)));
 $('ringCount').textContent=n+' / '+total;
 $('progressBar').style.setProperty('--burn-angle',angle+'deg');
 $('fuseSpark').style.transform='rotate('+(180+angle)+'deg) translateX(var(--ring-radius)) rotate('+(-180-angle)+'deg)';
 $('fuseRunner').style.transform='rotate('+(180-angle)+'deg) translateX(var(--runner-radius)) rotate('+(-180+angle)+'deg)';
 $('fuseProgress').dataset.phase=n===total?'ready':n?'burning':'waiting';
 $('fuseStatus').textContent=n===total?'苏弟与火星抵达牛粪 · 交卷触发节目效果':n?'火星与苏弟反向绕圈中 · '+n+'/'+total+' 题':'苏弟点火 · 答题推动火星';
}
async function revealFuse(epoch){
 $('fuseProgress').scrollIntoView?.({block:'center',behavior:'instant'});
 $('fuseProgress').dataset.phase='burst';$('examArena').dataset.reveal='true';
 $('fuseStatus').textContent='牛粪炸开！正在揭晓认证报告';
 if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)await new Promise(resolve=>setTimeout(resolve,1850));
 $('examArena').dataset.reveal='false';return epoch===authEpoch
}
// Only a newly graded, unsuccessful attempt gets the playful flash cutscene.
let finishBetel=null;
function cancelBetel(){if(finishBetel)finishBetel()}
function playBetelFlash(epoch){
 if(epoch!==authEpoch)return Promise.resolve(false);
 const dialog=$('betelDialog'),reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 return new Promise(resolve=>{
  let timeout;const finish=()=>{clearTimeout(timeout);finishBetel=null;if(dialog.open)dialog.close();dialog.dataset.active='false';resolve(epoch===authEpoch)};
  finishBetel=finish;dialog.dataset.active='true';dialog.dataset.reduced=reduced?'true':'false';
  try{dialog.showModal();$('betelSkip').focus({preventScroll:true});timeout=setTimeout(finish,reduced?850:3500)}catch{finish()}
 })
}
$('betelSkip').onclick=cancelBetel;
$('betelDialog').oncancel=e=>{e.preventDefault();cancelBetel()};
$('betelDialog').onclose=()=>{if(finishBetel)cancelBetel()};
// Success cutscene: keep reward and grade entirely server-authoritative.
let finishKiss=null;
function cancelKiss(){if(finishKiss)finishKiss()}
function playKiss(epoch){
 if(epoch!==authEpoch)return Promise.resolve(false);
 const dialog=$('kissDialog'),reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 return new Promise(resolve=>{
  let timeout,done=false;
  const finish=()=>{if(done)return;done=true;clearTimeout(timeout);finishKiss=null;dialog.dataset.active='false';if(dialog.open)dialog.close();resolve(epoch===authEpoch)};
  finishKiss=finish;dialog.dataset.active='true';dialog.dataset.reduced=reduced?'true':'false';
  try{dialog.showModal();$('kissSkip').focus({preventScroll:true});timeout=setTimeout(finish,reduced?900:3350)}catch{finish()}
 });
}
$('kissSkip').onclick=cancelKiss;
$('kissDialog').oncancel=e=>{e.preventDefault();cancelKiss()};
$('kissDialog').onclose=()=>{if(finishKiss)cancelKiss()};
function formalPaper(a){return a?.level==='graduate'&&a.questions?.length===28&&a.questions.every(q=>Number.isFinite(q.points))}
let candidate={name:'',room:''};
function candidateValid(){return !!candidate.name.trim()&&candidate.name.trim().length<=30&&/^\d{1,20}$/.test(candidate.room.trim())}
const paperParts=[{type:'single',title:'一、单项选择题',rule:'本大题共12小题，每小题3分，共36分。',max:36},{type:'multi',title:'二、多项选择题',rule:'本大题共6小题，每小题5分；少选得2分，错选不得分，共30分。',max:30},{type:'fill',title:'三、填空题',rule:'本大题共10小题、17空，每空2分，共34分。',max:34}];
function paperMarkup(qs,paper,name,room,r=null){
 const graded=!!r,score=graded?Number(r.score):'';
 const parts=paperParts.map(p=>'<div class="paper-part"><span>'+p.title.slice(0,2)+'</span><b>'+ (graded?qs.filter(q=>typeOf(q)===p.type).reduce((sum,q)=>sum+(Number(q.earned_points)||0),0):'—')+'</b><small>/ '+p.max+'</small></div>').join('');
 const identity=graded?'<span class="paper-written">'+esc(name||'未填写')+'</span>':'<input id="paperCandidateName" type="text" maxlength="30" autocomplete="off" value="'+esc(name)+'" placeholder="填写姓名或昵称" aria-label="姓名或昵称">';
 const roomField=graded?'<span class="paper-written">'+esc(room||'未填写')+'</span>':'<input id="paperCandidateRoom" type="text" inputmode="numeric" maxlength="20" autocomplete="off" value="'+esc(room)+'" placeholder="填写直播间号" aria-label="直播间号">';
 let rows='';
 for(const p of paperParts){
  const list=qs.map((q,i)=>({q,i})).filter(({q})=>typeOf(q)===p.type);
  rows+='<section class="paper-section"><h3>'+p.title+'</h3><p class="paper-section-instruction">'+p.rule+'</p>';
  for(const {q,i} of list){
   const v=graded?q.user_answer:answers[q.id],type=typeOf(q);
   const mark=graded?'<span class="paper-ink paper-question-mark" aria-label="本题 '+Number(q.earned_points)+' 分">'+(q.is_correct?ICO_CHECK:Number(q.earned_points)>0?'△':'×')+' <b>'+Number(q.earned_points)+'/'+Number(q.points)+'</b></span>':'';
   rows+='<article class="paper-question" id="'+(graded?'marked-paper-q-':'paper-q-')+i+'"><div class="paper-stem"><span class="paper-q-number">'+(i+1)+'.</span><span>'+esc(q.question)+'</span>'+mark+'</div>';
   if(type==='fill'){
    const count=graded?(q.blank_marks?.length|| (Array.isArray(v)?v.length:1)):q.blank_count||1, vals=Array.isArray(v)?v:[v||''];
    rows+='<div class="paper-blanks">';
    for(let j=0;j<count;j++){
     const b=graded?q.blank_marks?.[j]:null;
     rows+='<label class="paper-blank"><span>（'+(j+1)+'）</span>'+(graded?'<span class="paper-written">'+esc(vals[j]||'未填')+'</span>'+(b?'<span class="paper-ink paper-blank-mark">'+(b.correct?ICO_CHECK:'× '+esc(b.answer))+'</span>':''):'<input type="text" maxlength="120" autocomplete="off" aria-label="第 '+(i+1)+' 题第 '+(j+1)+' 空" data-paper-fill="'+i+'" data-blank="'+j+'" value="'+esc(vals[j]||'')+'">')+'</label>';
    }
    rows+='</div>';
   }else{
    rows+='<div class="paper-options">'+keys.filter(k=>Object.hasOwn(q.options||{},k)).map(k=>{
     const selected=Array.isArray(v)?v.includes(k):v===k;
     const correct=graded&&(Array.isArray(q.correct_answer)?q.correct_answer.includes(k):q.correct_answer===k);
     return graded?'<div class="paper-option '+(selected?'is-selected':'')+' '+(correct?'is-correct':'')+'"><span class="paper-letter">'+k+'.</span><span>'+esc(q.options[k])+'</span>'+(correct?'<span class="paper-ink paper-option-ink">'+ICO_CHECK+'</span>':selected?'<span class="paper-ink paper-option-ink">×</span>':'')+'</div>':'<button type="button" class="paper-option '+(selected?'is-selected':'')+'" data-paper-i="'+i+'" data-paper-k="'+k+'" aria-pressed="'+selected+'"><span class="paper-letter">'+k+'.</span><span>'+esc(q.options[k])+'</span></button>';
    }).join('')+'</div>';
   }
   if(graded&&!q.is_correct)rows+='<p class="paper-ink paper-correction">参考答案：'+esc(q.correct_text||'')+'</p>';
   rows+='</article>';
  }
  rows+='</section>';
 }
 const comment=graded?'<section class="paper-comment"><h3>阅卷评语</h3><p class="paper-ink">'+esc(r.feedback)+'！'+(r.perfect?' 全卷满分，蛋牛双线名场面全部拿下。':r.passed?' 本场已通关，继续保持你的直播间记忆。':' 这场还有补档空间，下次再冲。')+'</p><h3>本场娱乐人格分析</h3><p class="paper-ink paper-profile-title">'+esc(r.fan_profile?.title||r.personality||'')+'</p><p class="paper-profile-copy">'+esc(r.personality_copy||'')+'</p><div class="paper-profile-axes">'+(r.fan_profile?.axes||[]).map(a=>'<div><b>'+esc(a.label)+'</b><span>'+esc(a.value)+'</span></div>').join('')+'</div><p class="paper-note">人格分析仅供粉丝娱乐，不代表真实身份。</p></section>':'<div class="paper-submit-bar"><span id="paperAnswered">已答 0 / 28 题</span><button type="button" class="exam-primary" id="paperSubmit">确认交卷</button></div>';
 return '<header class="paper-title"><div class="paper-edition">牛牛传媒 · 粉丝娱乐考试</div><h2>牛牛传媒研究生准入考试</h2><div class="paper-subtitle">'+esc(paper||'A')+' 卷　　满分100分　　考试有效期4小时</div><div class="paper-header-bottom"><div class="paper-identity"><label>姓名：'+identity+'</label><label>直播间号：'+roomField+'</label></div><div class="paper-score"><span>总分</span><div class="'+(graded?'paper-ink paper-score-number':'paper-score-empty')+'">'+(graded?score:'　')+'</div><small>/ 100</small></div></div><div class="paper-parts">'+parts+'<div class="paper-part paper-part-total"><span>总计</span><b>'+ (graded?score:'—')+'</b><small>/ 100</small></div></div>'+(graded?'':'<p class="paper-note">请填写姓名（可用昵称）和直播间号。选中答案即可作答；作答过程中自动保存。</p>')+'</header>'+rows+comment+'<footer class="paper-footer">牛牛传媒粉丝娱乐项目　｜　设计与开发：整个长沙我是老大</footer>';
}
function setupLivePaper(){
 const on=formalPaper(attempt),el=$('gradPaperLive');
 play.classList.toggle('is-graduate-paper',on);el.hidden=!on;
 if(!on){el.innerHTML='';return}
 el.innerHTML=paperMarkup(attempt.questions,attempt.paper,candidate.name,candidate.room);
 $('paperCandidateName').oninput=e=>{candidate.name=e.target.value;save()};
 $('paperCandidateRoom').oninput=e=>{candidate.room=e.target.value;save()};
 $('paperSubmit').onclick=()=>submit(false);
 el.onclick=e=>{
  const b=e.target.closest('[data-paper-i]');if(!b||!attempt||busy)return;
  index=Number(b.dataset.paperI);const q=attempt.questions[index],k=b.dataset.paperK;
  if(typeOf(q)==='multi'){const set=new Set(answers[q.id]||[]);if(set.has(k))set.delete(k);else set.add(k);answers[q.id]=[...set].sort()}else answers[q.id]=k;
  const v=answers[q.id];e.target.closest('.paper-question').querySelectorAll('[data-paper-k]').forEach(x=>{const active=Array.isArray(v)?v.includes(x.dataset.paperK):v===x.dataset.paperK;x.classList.toggle('is-selected',active);x.setAttribute('aria-pressed',String(active))});
  arenaMessage='答题已记录，火星继续前进。';save();refreshQuestionProgress(q);
 };
 el.oninput=e=>{
  const t=e.target;if(!t.matches('[data-paper-fill]')||busy||!attempt)return;
  index=Number(t.dataset.paperFill);const q=attempt.questions[index],list=Array.isArray(answers[q.id])?[...answers[q.id]]:Array(q.blank_count||1).fill('');
  list[Number(t.dataset.blank)]=t.value;answers[q.id]=list;arenaMessage='填空已记录，继续答题。';save();refreshQuestionProgress(q);
 };
}
function renderGradedPaper(r){
 const ok=r.level==='graduate'&&r.review?.length===28&&r.review.every(q=>Number.isFinite(q.points));
 $('gradedPaperSection').hidden=!ok;$('classicReviewPanel').hidden=ok;
 $('gradPaperMarked').innerHTML=ok?paperMarkup(r.review,r.paper,r.candidate?.name,r.candidate?.room,r):'';
}
$('printGraduatePaper').onclick=()=>{document.body.classList.add('print-graduate-paper');window.print()};
window.addEventListener?.('afterprint',()=>document.body.classList.remove('print-graduate-paper'));

function refreshQuestionProgress(q){const total=attempt.questions.length,n=attempt.questions.filter(answered).length,pc=Math.round(n/total*100);
 $('progressText').textContent='第 '+(index+1)+' / '+total+' 题';$('progressPercent').textContent=pc+'% 已完成';renderFuse(n,total);
 $('prevQuestion').disabled=index===0;$('nextQuestion').hidden=index===total-1;$('submitExam').hidden=index!==total-1&&n!==total;$('answeredCount').textContent='已答 '+n+' / '+total+' 题';
 arenaProgress(q);
 if(formalPaper(attempt))$('paperAnswered').textContent='已答 '+n+' / '+total+' 题';
 $('answerMap').innerHTML=attempt.questions.map((x,i)=>'<button data-jump="'+i+'" class="'+(answered(x)?'done ':'')+(marked.has(x.id)?'marked ':'')+(index===i?'current':'')+'" aria-label="第 '+(i+1)+' 题'+(answered(x)?' 已答':' 未答')+(marked.has(x.id)?' 存疑':'')+'">'+(i+1)+(marked.has(x.id)?'<sup aria-hidden="true">'+ICO_STAR_ON+'</sup>':'')+'</button>').join('');
}
function renderQuestion(){if(!attempt)return;const q=attempt.questions[index],selected=answers[q.id],type=typeOf(q);if(formalPaper(attempt)){refreshQuestionProgress(q);return;}
 $('questionPerson').innerHTML=(q.person==='DANK1NG'?ICO_EGG+'<span>铁蛋</span>':ICO_BULL+'<span>牛人</span>')+'<span> · '+esc(q.topic||'名场面')+'</span>';$('questionPerson').className=q.person==='DANK1NG'?'egg-label':'bull-label';$('questionIndex').textContent='第 '+(index+1)+' 题';$('questionText').textContent=q.question;
 $('questionTypeLabel').textContent=({single:'单选题',multi:'多选题 · 少选2分，错选0分',judge:'判断题',fill:'填空题'})[type]+(q.points?' · '+q.points+' 分':'');
 const opts=$('questionOptions');opts.dataset.type=type;
 if(type==='fill'&&q.blank_count){
  const values=Array.isArray(selected)?[...selected]:Array(q.blank_count).fill('');
  opts.innerHTML=values.map((v,i)=>'<label class="field-fill-label" for="fillAnswer'+i+'">第 '+(i+1)+' 空 · 2 分</label><input id="fillAnswer'+i+'" class="field-fill" autocomplete="off" maxlength="120" value="'+esc(v)+'" placeholder="填入梗词（不会可留空）">').join('');
  values.forEach((_,i)=>{const input=$('fillAnswer'+i);input.oninput=()=>{if(!attempt||busy)return;values[i]=input.value;answers[q.id]=[...values];save();refreshQuestionProgress(q)}});
 }else if(type==='fill'){
  opts.innerHTML='<label class="field-fill-label" for="fillAnswer">输入你的答案</label><input id="fillAnswer" class="field-fill" autocomplete="off" maxlength="120" value="'+esc(selected||'')+'" placeholder="请输入答案…">';
  const input=$('fillAnswer');input.oninput=()=>{if(!attempt||busy)return;answers[q.id]=input.value;save();refreshQuestionProgress(q)};
 }else{
  opts.innerHTML=(type==='judge'?['A','B']:keys).map(k=>{const active=type==='multi'?Array.isArray(selected)&&selected.includes(k):selected===k;return '<button type="button" class="question-option '+(active?'selected':'')+'" data-answer="'+k+'" aria-pressed="'+active+'"><span class="option-key">'+k+'</span><span>'+esc(q.options[k])+'</span></button>'}).join('');
 }
 refreshQuestionProgress(q);
}
function move(i){cancelAdvance();if(!attempt||busy||i<0||i>=attempt.questions.length)return;index=i;save();renderQuestion();if(formalPaper(attempt))$('paper-q-'+i)?.scrollIntoView?.({block:'center',behavior:'smooth'})}
function choose(k){cancelAdvance();if(!attempt||busy||!keys.includes(k)||formalPaper(attempt))return;
 const q=attempt.questions[index],type=typeOf(q);if(type==='fill'||(type==='judge'&&!['A','B'].includes(k)))return;
 const first=!answered(q),before=attempt.questions.filter(answered).length;
 if(type==='multi'){const set=new Set(Array.isArray(answers[q.id])?answers[q.id]:[]);if(set.has(k))set.delete(k);else set.add(k);answers[q.id]=[...set].sort();}else answers[q.id]=k;
 if(first){const n=before+1,total=attempt.questions.length;
  const egg=['铁蛋线记录＋1，继续接梗！','切片雷达已启动，下一题见真章。','这一帧已存档，稳住别急。'];
  const bull=['冷静得像牛，答题卡已记好。','牛人线继续营业，下一回合见。','这题先收下，回头还能再看。'];
  const msgs=q.person==='DANK1NG'?egg:bull;
  const crossed=[.25,.5,.75].find(x=>before/total<x&&n/total>=x);
  arenaMessage=n===total?'引线已经到牛粪啦！交卷后揭晓成绩。':crossed?'已完成 '+Math.round(crossed*100)+'% 里程，蛋牛双线继续！':msgs[(n-1)%msgs.length];
 }else{arenaMessage='已更新这题选择，最终答案以交卷为准。'}
 save();renderQuestion();
 const chosen=$('questionOptions').querySelector('[data-answer="'+k+'"]');chosen?.focus({preventScroll:true});
 if(first){
  motion($('fuseRunner').querySelector('.runner-token'),[{translate:'0 0'},{translate:'0 -6px'},{translate:'0 0'}],{duration:350,easing:'ease-out'});
  motion($(q.person==='DANK1NG'?'eggTeam':'bullTeam'),[{transform:'scale(1)'},{transform:'scale(1.018)'},{transform:'scale(1)'}],{duration:360,easing:'ease-out'});
  if(attempt.questions.every(answered))motion($('examArena'),[{filter:'brightness(1)'},{filter:'brightness(1.15)'},{filter:'brightness(1)'}],{duration:550,easing:'ease-out'});
 }
 if(first&&type!=='multi'&&rapid&&!marked.has(q.id)&&attempt.questions.some(x=>!answered(x))){
  const id=attempt.id,questionId=q.id;
  advanceTimer=setTimeout(()=>{advanceTimer=null;if(!attempt||attempt.id!==id||play.hidden||busy||document.hidden||$('reviewSubmitDialog').open||attempt.questions[index]?.id!==questionId||!rapid||marked.has(questionId))return;jumpWhere(x=>!answered(x));},650)
 }
}
async function submit(confirmed=false){cancelAdvance();if(!attempt||busy)return;if(formalPaper(attempt)&&!candidateValid()){notify('请填写姓名（可用昵称）和数字直播间号');$(candidate.name.trim()?'paperCandidateRoom':'paperCandidateName')?.focus();return}const missing=attempt.questions.findIndex(q=>!answered(q));if(missing>=0){move(missing);notify('还有未作答题目，完成后再交卷');return}
 if(confirmed!==true){$('submitDialogSummary').textContent='已答 '+attempt.questions.length+' / '+attempt.questions.length+' 道。'+(marked.size?'还有 '+marked.size+' 道存疑题，可返回检查。':'没有存疑标记。')+' 确认后无法修改答案。';$('reviewSubmitDialog').showModal();return}
 $('reviewSubmitDialog').close();busy=true;const epoch=authEpoch;$('submitExam').disabled=true;$('submitExam').textContent='正在判卷…';const paperSubmit=$('paperSubmit');if(paperSubmit){paperSubmit.disabled=true;paperSubmit.textContent='正在判卷…'}try{const d=await api('/api/member/exam/submit','POST',{attempt_id:attempt.id,password:betaPassword,answers,...(formalPaper(attempt)?{candidate:{name:candidate.name.trim(),room:candidate.room.trim()}}:{})});if(epoch!==authEpoch)return;try{localStorage.removeItem(storageKey())}catch(e){}attempt=null;betaPassword='';if(!await revealFuse(epoch))return;if(!d.already_completed){if(d.result?.passed===true&&!await playKiss(epoch))return;if(d.result?.passed===false&&!await playBetelFlash(epoch))return;}if(epoch!==authEpoch)return;renderResult(d.result,true);window.__nnmCosmeticsCache=null;if(window.NNMemberUI&&typeof window.NNMemberUI.refresh==='function')window.NNMemberUI.refresh({force:true});await Promise.all([refreshAccount(),loadHistory()])}catch(e){notify(e.message);if(e.status===403){clearQuestion();show('lobby')}else if(e.status===410){try{localStorage.removeItem(storageKey())}catch{}attempt=null;clearQuestion();show('lobby');renderLocks()}}finally{if(epoch===authEpoch){busy=false;$('submitExam').disabled=false;$('submitExam').textContent='确认交卷';if(paperSubmit){paperSubmit.disabled=false;paperSubmit.textContent='确认交卷'}renderLocks()}}}
function bar(p,label,iconHtml=''){return '<div class="person-stat"><strong>'+(iconHtml||'')+esc(label)+'</strong><small>'+p.correct+'/'+p.total+' · '+p.accuracy+'%</small><div class="stat-track"><i style="width:'+Math.max(0,Math.min(100,Number(p.accuracy)||0))+'%"></i></div></div>'}
function renderReview(){const rows=(result.review||[]).filter(q=>!wrongOnly||!q.is_correct);$('reviewCount').textContent=rows.length+' 题';$('wrongOnly').textContent=wrongOnly?'查看全部':'只看错题';$('reviewList').innerHTML=rows.map(q=>{const href=[...new Set([q.source_url,...(Array.isArray(q.source_urls)?q.source_urls:[])])].filter(u=>/^https:\/\/www\.bilibili\.com\/video\/BV[\w]+\/$/.test(u||'')).map((u,i)=>'<a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">补档切片 '+(i+1)+' ↗</a>').join('　');const canReport=Boolean(result.attempt_id&&q.id&&/^v4-/.test(String(q.id)));const reported=reportedIds.has(String(q.id));const reportBtn=canReport?' <button type="button" class="review-report-btn" data-report-q="'+esc(q.id)+'"'+(reported?' disabled':'')+'>'+(reported?'已反馈纠错':'题目纠错')+'</button>':'';return '<details class="review-item"><summary><span class="review-status '+(q.is_correct?'':'wrong')+'">'+(q.points!=null?q.earned_points+'/'+q.points+' 分':q.is_correct?'答对':'答错')+'</span><span class="review-q">'+esc(q.question)+'</span></summary><div class="review-detail">你的选择：'+esc(q.user_text??q.options?.[q.user_answer]??'未答')+'<br><b>正确答案：'+esc(q.correct_text)+'</b><div class="review-links">'+href+reportBtn+'</div><div class="review-report-box" data-report-box="'+esc(q.id)+'" hidden></div></div></details>'}).join('')||'<p>这一场没有错题！</p>'}
const validOutfit=id=>['valorant','delta','cs','original'].includes(id)?id:'original';
function renderFanType(r){
 const p=r.fan_profile,card=$('fanTypeCard');card.hidden=!p;
 if(!p){card.innerHTML='';return}
 const side=['egg','bull','dual'].includes(p.side)?p.side:'dual';
 card.dataset.side=side;card.dataset.outfit=validOutfit(p.outfit?.id);card.dataset.theme=p.code?.[1]==='G'?'game':'meme';
 const code=/^[DP][MG][HR][SV]$/.test(p.code)?p.code:'—';
 card.innerHTML='<div class="fan-type-head"><div class="type-mini '+side+'" aria-hidden="true"><div class="mascot egg"><i></i><b></b><em></em><span class="avatar-accessory"><span></span></span></div><div class="mascot bull"><i></i><b></b><em></em><span class="avatar-accessory"><span></span></span></div></div><div><span class="fan-type-code">'+esc(code)+' · '+esc(p.collection)+'</span><h3>'+esc(p.title)+'</h3><p>'+esc(p.motif)+'</p>'+(p.outfit?'<p class="fan-outfit-label">'+esc(p.outfit.name)+' · '+esc(p.outfit.inspiration)+'</p>':'')+'</div></div><div class="fan-axis-grid">'+(Array.isArray(p.axes)?p.axes:[]).map(a=>'<article><span>'+esc(a.label)+'</span><strong>'+esc(a.value)+'</strong><small>'+esc(a.evidence)+'</small></article>').join('')+'</div>'+(p.outfit?'<p class="fan-type-note">'+esc(p.outfit.evidence)+'</p>':'')+'<p class="fan-type-note">根据本场答题数据生成的娱乐图鉴，并非真实人格测试、粉丝牌或身份认证。</p>';
}
function fanDebrief(r){renderFanType(r);
 const stats=(r.person_stats||[]).filter(p=>Number(p.total)>0);
 const egg=stats.find(p=>p.person==='DANK1NG'),bull=stats.find(p=>p.person==='Karsamzing苏弟');
 const pct=x=>Math.max(0,Math.min(100,Number(x?.accuracy)||0));
 const topics=(r.topic_stats||[]).filter(t=>Number(t.total)>0).sort((a,b)=>pct(b)-pct(a)||b.total-a.total||String(a.topic).localeCompare(String(b.topic),'zh-CN'));
 const strong=topics[0],weak=topics.filter(t=>pct(t)<100).sort((a,b)=>pct(a)-pct(b)||b.total-a.total)[0];
 const balanced=egg&&bull&&Math.abs(pct(egg)-pct(bull))<20;
 let title,summary;
 if(r.perfect){title='蛋牛全收集';summary='双线全部命中，这场题库没有考住你。'}
 else if(Number(r.score)<30){title='刚进直播间';summary='先看最熟悉的一条线，补完经典切片再来。'}
 else if(egg&&bull&&!balanced&&Math.abs(pct(egg)-pct(bull))>=25){title=pct(egg)>pct(bull)?'铁蛋频道优先':'牛人频道优先';summary=(pct(egg)>pct(bull)?'铁蛋':'牛人')+'线更熟，另一条线还有补档空间。'}
 else if(r.passed){title='蛋牛双开观众';summary='双线都能接梗，保持状态继续挑战。'}
 else{title='补档进行时';summary='这场已经记住不少梗，错题就是下一站。'}
 const short=(name,text)=>'<article><span>'+esc(name)+'</span><strong>'+esc(text)+'</strong></article>';
 $('fanDebrief').innerHTML='<div class="debrief-lead"><span>本场直播间状态</span><strong>'+esc(title)+'</strong><p>'+esc(summary)+'</p></div><div class="debrief-details">'+short('拿手梗类',strong?strong.topic+' '+pct(strong)+'%':'暂无分类数据')+short('补档方向',weak?weak.topic+' · '+pct(weak)+'%':r.perfect?'名场面已全答对':'继续挑战')+'</div>';
 $('portraitEvidence').textContent=egg&&bull?'铁蛋 '+pct(egg)+'% · 牛人 '+pct(bull)+'%':title;
 const clips=[],seen=new Set();
 for(const q of (r.review||[])){if(q.is_correct||seen.has(q.source_url)||!/^https:\/\/www\.bilibili\.com\/video\/BV[\w]+\/$/.test(q.source_url||''))continue;seen.add(q.source_url);clips.push(q);if(clips.length===3)break}
 $('clipRecap').hidden=clips.length===0;
 $('clipRecapList').innerHTML=clips.map(q=>'<a class="clip-recap-item" href="'+esc(q.source_url)+'" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">'+ICO_PLAY+'</span><div><strong>'+esc(q.question)+'</strong><small>'+esc(q.person==='DANK1NG'?'铁蛋频道':'牛人频道')+' · '+esc(q.topic||'经典切片')+'</small></div><b>补档 ↗</b></a>').join('');
}
function renderResult(r,auto){if(!r)return;result=r;wrongOnly=false;show('result');$('resultScore').innerHTML=Number(r.score)+'<span>'+(r.level==='graduate'?'分':'%')+'</span>';$('resultFeedback').textContent=r.feedback;$('resultSub').textContent=(r.passed?'认证通过 · '+r.level_label:'本次未通过认证')+(r.paper?' · '+r.paper+' 卷':'')+(r.reward_note?' · '+r.reward_note:'');$('resultPersonality').textContent=r.personality;$('personalityCopy').textContent=r.personality_copy;$('resultCertificate').textContent=r.certificate||'暂未获得证件';$('resultCorrect').textContent=r.correct_count;$('resultWrong').textContent=r.wrong_count;$('resultReward').textContent='+'+r.reward;$('resultMedal').innerHTML=r.perfect?ICO_STAR_ON:(r.passed?'证':'牛');$('resultHero').classList.toggle('perfect',!!r.perfect);$('personStats').innerHTML=(r.person_stats||[]).map(p=>bar(p,p.person==='DANK1NG'?'铁蛋熟悉度':'牛人熟悉度',p.person==='DANK1NG'?ICO_EGG:ICO_BULL)).join('');$('topicStats').innerHTML=(r.topic_stats||[]).map(p=>bar(p,p.topic)).join('');const next=levels[levels.indexOf(r.level)+1];$('nextLevel').hidden=!r.passed||!next||(next==='graduate'&&!graduateAvailable);$('nextLevel').dataset.next=next||'';fanDebrief(r);renderReview();renderGradedPaper(r);updatePortraitImage(r);$('resultFeedback').focus({preventScroll:true});if(auto)openPortrait()}
function openPortrait(){if(!result)return;$('portraitTitle').textContent=result.fan_profile?.title||result.personality;$('portraitCopy').textContent=result.personality_copy;$('portraitScore').textContent=result.score+(result.level==='graduate'?' 分':'%')+' · '+result.feedback;$('portraitArt').className='portrait-art '+(result.portrait||'dual');const p=result.fan_profile;$('portraitArt').dataset.outfit=validOutfit(p?.outfit?.id);$('portraitArt').dataset.theme=p?.code?.[1]==='G'?'game':'meme';$('portraitArt').dataset.rank=p?.code?.[2]==='H'?'high':'practice';$('portraitType').textContent=p?p.code+' · '+p.collection:'本场娱乐画像';$('portraitMotif').hidden=!p;$('portraitMotif').textContent=p?p.motif:'';$('portraitOutfit').hidden=!p?.outfit;$('portraitOutfit').textContent=p?.outfit?p.outfit.name+' · '+p.outfit.inspiration:'';const d=$('portraitDialog');if(!d.open)d.showModal()}
function shareText(){return '我的牛牛宇宙娱乐画像：'+(result.fan_profile?result.fan_profile.code+' · ':'')+result.personality+'｜'+result.score+(result.level==='graduate'?' 分':'%')+'｜'+result.feedback+'\n'+result.personality_copy+'\n'+location.origin+'/exam'}
/* The result artwork is generated from the actual grade, and identical on-page and downloaded. */
const ART_STYLES={
 DMHS:['#305a4c','#e8c783','双屏','双频道耳机'],DMHV:['#634c76','#f4b69b','爆梗','节目麦克风'],
 DMRS:['#4e7667','#bfdcc3','补档','回放手册'],DMRV:['#665b79','#ddbef6','考古','探梗镜'],
 DGHS:['#364f6a','#acdfe4','解说','双解说耳机'],DGHV:['#394b70','#e8c278','残局','战术记录板'],
 DGRS:['#375d59','#a7d9b8','见习','记录手册'],DGRV:['#625d48','#ead59d','探索','赛场罗盘'],
 PMHS:['#634865','#f1d9a3','典藏','名场面场记'],PMHV:['#785150','#ffd1a5','整活','户外麦克风'],
 PMRS:['#4b6e59','#c8d9a4','巡游','补档地图'],PMRV:['#63516e','#d6b7ee','梗雷达','探梗镜'],
 PGHS:['#355c66','#c5e5ed','解说','赛场耳机'],PGHV:['#4e5c78','#e5caa4','回放','回放场记'],
 PGRS:['#4e684f','#c7dba3','见习','赛场记录板'],PGRV:['#5f5b76','#c7b9e8','实习','训练罗盘']
};
let portraitData='',portraitCanvas=null;
function buildPortraitArtwork(r){
 const p=r.fan_profile;if(!p||!ART_STYLES[p.code]||!document.createElement)return null;
 const c=document.createElement('canvas');c.width=760;c.height=900;const x=c.getContext?.('2d');if(!x)return null;
 const [base,gold,tag,prop]=ART_STYLES[p.code],egg=p.side==='egg',bull=p.side==='bull',game=p.code[1]==='G',passed=p.code[2]==='H',steady=p.code[3]==='S',outfit=validOutfit(p.outfit?.id);
 const oval=(cx,cy,rx,ry,fill)=>{x.fillStyle=fill;x.beginPath();x.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);x.fill()};
 const poly=(pts,col)=>{x.fillStyle=col;x.beginPath();pts.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.closePath();x.fill()};
 const rect=(a,b,w,h,radius,col)=>{x.fillStyle=col;x.beginPath();x.roundRect(a,b,w,h,radius);x.fill()};
 const line=(pts,col,width=5)=>{x.strokeStyle=col;x.lineWidth=width;x.lineCap='round';x.lineJoin='round';x.beginPath();pts.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.stroke()};
 const text=(str,a,b,size,col,weight=600,max=680)=>{x.fillStyle=col;const font=px=>(weight>=600?'700':'400')+' '+px+'px "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif';x.font=font(size);const width=x.measureText(str)?.width||0;if(width>max)x.font=font(Math.floor(size*max/width));x.textAlign='center';x.fillText(str,a,b)};
 const grad=x.createLinearGradient(0,0,760,900);grad.addColorStop(0,base);grad.addColorStop(1,'#182b29');x.fillStyle=grad;x.fillRect(0,0,760,900);
 // Distinct poster framing and orbit style mark the fan archetype.
 x.strokeStyle=gold+'90';x.lineWidth=2;x.strokeRect(26,26,708,848);
 x.strokeStyle=gold+'50';x.lineWidth=2;for(let i=0;i<3;i++){x.beginPath();x.ellipse(380,330,180+i*30,175+i*24,(steady?0:Math.PI/7),0,Math.PI*2);x.stroke()}
 if(!steady){for(let i=0;i<8;i++)oval(380+Math.cos(i*Math.PI/4)*249,330+Math.sin(i*Math.PI/4)*207,4,4,gold)}
 text('牛牛宇宙 · 蛋牛联考',380,70,24,'#edf0e5',600);text(p.code+'  '+tag+'型',380,123,36,gold,800);
 oval(380,537,181,21,'#0f252580');
 // Full body mascot, fan direction controls horns/egg silhouette; game and rank control costume.
 const uniform=outfit==='valorant'?'#693d51':outfit==='delta'?'#4e6651':outfit==='cs'?'#38546b':game?'#415774':'#536f5b';
 const trim=outfit==='valorant'?'#f38383':outfit==='delta'?'#b3c39b':outfit==='cs'?'#99bdd1':gold;
 rect(288,474,65,62,25,'#273c3b');rect(408,474,65,62,25,'#273c3b');rect(277,509,90,31,14,'#b6beab');rect(395,509,90,31,14,'#b6beab');
 // Arms, jacket, collar, pockets.
 line([[286,391],[239,430],[252,469]],uniform,49);line([[475,391],[522,426],[517,467]],uniform,49);
 oval(251,470,24,24,egg?'#eccc84':'#9cc6a1');oval(517,467,24,24,egg?'#eccc84':'#9cc6a1');
 rect(277,356,206,154,43,uniform);
 poly([[283,376],[380,416],[477,376],[463,415],[380,459],[297,415]],trim);
 rect(369,421,20,84,6,'#263b3c');rect(304,454,43,28,5,trim);rect(414,454,43,28,5,trim);
 if(outfit==='delta'){line([[300,376],[451,490]],'#354a38',18);rect(432,444,24,34,5,'#c0ceb0')}
 if(outfit==='valorant')poly([[400,420],[451,395],[438,426],[400,445]],'#f38383');
 if(passed){oval(444,383,20,20,gold);poly([[444,371],[447.5,378.5],[455.5,379.5],[449.5,385],[451,393],[444,389],[437,393],[438.5,385],[432.5,379.5],[440.5,378.5]],'#4d442d')}
 else{rect(420,370,44,25,6,'#e4e8da');text('练习',442,388,13,'#3a5249',700)}
 // Head and expression, original egg/cow/hybrid shapes.
 if(!egg){for(const sign of [-1,1]){x.fillStyle='#e5c58e';x.beginPath();x.moveTo(380+sign*80,237);x.quadraticCurveTo(380+sign*143,145,380+sign*145,207);x.quadraticCurveTo(380+sign*120,266,380+sign*78,252);x.fill();oval(380+sign*105,285,33,21,'#82ad90')}}
 const head=x.createLinearGradient(280,213,480,391);head.addColorStop(0,egg?'#fff2d1':bull?'#c5e4bb':'#eee5bb');head.addColorStop(1,egg?'#d6a362':bull?'#80b298':'#b1c5a0');
 oval(380,284,egg?97:105,egg?111:92,head);
 if(egg){line([[343,212],[362,197],[375,209]],'#fff1cc',6)}
 if(!bull&&!egg){poly([[347,203],[362,220],[374,206],[389,226],[404,207],[420,216],[432,204],[416,183],[360,181]],'#f5dfae')}
 oval(342,275,11,15,'#293332');oval(418,275,11,15,'#293332');oval(339,270,3,4,'#fff9ef');oval(415,270,3,4,'#fff9ef');
 if(!egg){oval(380,324,57,31,'#d7e3ca');oval(359,320,6,7,'#637c68');oval(401,320,6,7,'#637c68')}
 else{line([[359,320],[369,331],[390,331],[401,320]],'#785a50',5)}
 if(game){x.strokeStyle=outfit==='cs'?'#8faebf':'#3a4b59';x.lineWidth=13;x.beginPath();x.arc(380,283,109,Math.PI,Math.PI*2);x.stroke();rect(263,257,28,65,11,'#304854');rect(469,257,28,65,11,'#304854');line([[484,310],[461,333],[431,338]],'#2c414e',7);oval(429,338,8,6,trim)}
 else if(steady){rect(312,257,60,37,11,'#53685f');rect(388,257,60,37,11,'#53685f');rect(316,261,52,29,8,'#dfe7d2ad');rect(392,261,52,29,8,'#dfe7d2ad');line([[372,270],[388,270]],'#53685f',4)}
 else{poly([[461,196],[465.5,208.5],[478,213],[465.5,217.5],[461,230],[456.5,217.5],[444,213],[456.5,208.5]],gold);}
 // Prop is tied to the specific type, not a random decorative image.
 if(/耳机/.test(prop)){rect(191,429,36,66,9,'#354a50');line([[210,434],[211,401]],gold,7);oval(211,399,12,12,gold)}
 else if(/麦克风/.test(prop)){line([[232,461],[200,405]],'#283d3b',13);oval(196,397,19,24,gold);line([[185,393],[207,393]],'#42524b',3)}
 else if(/镜|罗盘/.test(prop)){line([[225,462],[191,420]],gold,12);oval(181,408,32,32,gold);oval(181,408,25,25,'#cfebe1');line([[181,390],[194,417],[181,408],[168,426]],'#4c6961',3)}
 else{rect(176,408,87,66,7,'#e1dfc9');rect(181,415,77,12,3,gold);line([[189,441],[246,441]],'#547067',4);line([[189,453],[232,453]],'#547067',4);if(/场记/.test(prop)){poly([[177,409],[258,392],[261,404],[180,421]],'#293d38');for(let k=0;k<4;k++)line([[185+k*18,408-k*3],[195+k*18,402-k*3]],'#f3ead7',3)}}
 text(prop,380,571,21,gold,700);text(p.title,380,626,42,'#fffaf0',800);
 x.font='700 32px Arial, sans-serif';x.textAlign='right';x.fillStyle=gold;x.fillText(String(r.score)+(r.level==='graduate'?'分':'%'),350,681);text(r.feedback,478,681,29,gold,700,240);
 text(p.outfit?.name||'星图居民服',380,724,23,'#d9e5d8',600);
 text(p.motif||'蛋壳 · 牛角',380,761,20,'#d1ded1',500);
 text('本场答题娱乐画像，不代表真实人格或粉丝牌',380,831,17,'#c6d1c6',500);
 return c
}
function updatePortraitImage(r){
 portraitCanvas=null;portraitData='';
 try{portraitCanvas=buildPortraitArtwork(r);if(portraitCanvas)portraitData=portraitCanvas.toDataURL('image/png')}catch(e){console.warn('画像渲染降级',e)}
 const panel=$('resultPortraitPanel'),img=$('resultPortraitImage'),modal=$('portraitImage');
 const alt=(r.fan_profile?.title||r.personality||'蛋牛居民')+'专属画像';
 panel.hidden=!portraitData;modal.hidden=!portraitData;img.alt=alt;modal.alt=alt;
 if(portraitData){img.src=portraitData;modal.src=portraitData}
 $('portraitArt').hidden=!!portraitData;
}
function saveCard(){
 if(!result)return;
 if(!portraitCanvas){notify('本场历史记录没有可生成的新版画像');return}
 portraitCanvas.toBlob(blob=>{if(!blob)return;const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=(result.fan_profile?.title||'蛋牛居民')+'-画像.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)})
}
document.querySelectorAll('[data-level]').forEach(b=>b.onclick=()=>start(b.dataset.level));
$('resumeBtn').onclick=()=>attempt&&dispatchExamAction({kind:'start',level:attempt.level});$('questionOptions').onclick=e=>{const b=e.target.closest('[data-answer]');if(b)choose(b.dataset.answer)};$('answerMap').onclick=e=>{const b=e.target.closest('[data-jump]');if(b)move(Number(b.dataset.jump))};$('prevQuestion').onclick=()=>move(index-1);$('nextQuestion').onclick=()=>move(index+1);$('submitExam').onclick=()=>submit(false);$('confirmSubmit').onclick=()=>submit(true);$('cancelSubmit').onclick=()=>{ $('reviewSubmitDialog').close();if(marked.size)jumpWhere(q=>marked.has(q.id));};$('markQuestion').onclick=toggleMark;$('skipQuestion').onclick=()=>jumpWhere(q=>!answered(q));$('jumpMarked').onclick=()=>jumpWhere(q=>marked.has(q.id));$('companionSwitch').onclick=()=>{companion=!companion;save();renderQuestion();};$('rapidSwitch').onclick=()=>{cancelAdvance();rapid=!rapid;save();renderQuestion();notify(rapid?'已开启连答：首次选择后自动跳题':'已关闭连答')};$('greetEgg').onclick=()=>greet('egg');$('greetBull').onclick=()=>greet('bull');$('backLobby').onclick=()=>{if(busy)return;save();clearQuestion();show('lobby');renderLocks()};$('resultBack').onclick=()=>{clearResult();show('lobby');loadHistory()};$('nextLevel').onclick=()=>start($('nextLevel').dataset.next);$('openPortrait').onclick=openPortrait;$('viewPortraitArt').onclick=openPortrait;$('closePortrait').onclick=()=>$('portraitDialog').close();$('wrongOnly').onclick=()=>{wrongOnly=!wrongOnly;renderReview()};$('reviewList').onclick=async e=>{const openBtn=e.target.closest('[data-report-q]');if(openBtn&&result?.attempt_id){const qid=openBtn.dataset.reportQ;const box=$('reviewList').querySelector('[data-report-box="'+qid+'"]');if(!box)return;if(!box.hidden){box.hidden=true;box.innerHTML='';return}box.hidden=false;box.innerHTML='<form class="review-report-form" data-report-form="'+esc(qid)+'"><textarea class="field-fill review-report-ta" name="reason" rows="2" maxlength="240" required placeholder="说明哪项有误或正确出处（至少 4 字）"></textarea><div class="review-report-acts"><button type="submit" class="exam-primary review-report-submit">提交纠错</button><button type="button" class="exam-secondary review-report-cancel" data-report-cancel="'+esc(qid)+'">取消</button></div></form>';box.querySelector('textarea')?.focus();return}const cancelBtn=e.target.closest('[data-report-cancel]');if(cancelBtn){const box=$('reviewList').querySelector('[data-report-box="'+cancelBtn.dataset.reportCancel+'"]');if(box){box.hidden=true;box.innerHTML=''}return}};$('reviewList').onsubmit=async e=>{const form=e.target.closest('[data-report-form]');if(!form||!result?.attempt_id)return;e.preventDefault();const qid=form.dataset.reportForm,ta=form.querySelector('textarea'),btn=form.querySelector('button[type="submit"]');const reason=String(ta?.value||'').trim();if(reason.length<4){notify('请填写至少 4 个字的纠错说明');ta?.focus();return}if(btn){btn.disabled=true;btn.textContent='提交中…'}try{const d=await api('/api/member/exam/report','POST',{question_id:qid,attempt_id:result.attempt_id,reason});reportedIds.add(qid);notify(d.message||'已收到纠错反馈');renderReview()}catch(err){notify(err.message);if(err.status===409){reportedIds.add(qid);renderReview()}else if(btn){btn.disabled=false;btn.textContent='提交纠错'}}};$('sharePortrait').onclick=async()=>{try{await navigator.clipboard.writeText(shareText());notify('已复制画像')}catch(e){notify('复制失败，请使用保存分享图')}};$('savePortrait').onclick=saveCard;$('examHistory').onclick=e=>{const b=e.target.closest('[data-history]');if(b){const h=history.find(x=>x.id===b.dataset.history);if(h)dispatchExamAction({kind:'review',id:h.id,level:h.level})}};document.addEventListener('keydown',e=>{if(play.hidden||busy||formalPaper(attempt)||e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target.matches('input,textarea,select,[contenteditable]')||$('reviewSubmitDialog').open)return;const k=e.key.toUpperCase();if(keys.includes(k)){e.preventDefault();choose(k)}if(k==='M'){e.preventDefault();toggleMark()}if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();move(index+(e.key==='ArrowRight'?1:-1));$('questionText').focus({preventScroll:true})}});
$('examLoginBtn').onclick=()=>window.NNMemberUI?.openModal('login');
(function(){
  const modes=['auto','light','dark','system'],labels={auto:'按时段光照',light:'云端白天',dark:'深空夜晚',system:'跟随系统'};
  function applyTheme(m){
    let mode=modes.includes(m)?m:'auto';
    if(m===undefined){try{const raw=localStorage.getItem('nn-home-theme');if(modes.includes(raw))mode=raw}catch(e){}}
    const sd=!!(typeof window.matchMedia==='function'&&window.matchMedia('(prefers-color-scheme:dark)').matches);
    const h=new Date().getHours(),night=mode==='dark'?true:mode==='light'?false:mode==='system'?sd:(h<5||h>=20);
    if(document.documentElement&&document.documentElement.dataset)document.documentElement.dataset.homeTheme=mode;
    document.documentElement?.classList?.toggle('night',night);
    const tc=document.querySelector?.('meta[name="theme-color"]');if(tc)tc.content=night?'#101b31':'#f5f5f7';
    const btn=$('examThemeBtn');if(btn){const next=modes[(modes.indexOf(mode)+1)%modes.length];const t='当前'+labels[mode]+'，切换到'+labels[next];btn.title=t;btn.setAttribute('aria-label',t)}
  }
  applyTheme();
  if($('examThemeBtn'))$('examThemeBtn').onclick=()=>{
    const cur=(document.documentElement?.dataset?.homeTheme)||'auto';
    const next=modes[(modes.indexOf(cur)+1)%modes.length];
    try{localStorage.setItem('nn-home-theme',next)}catch(e){}
    applyTheme(next);
  };
  window.addEventListener?.('storage',ev=>{if(ev&&ev.key==='nn-home-theme')applyTheme()});
})();
function auth(s){const id=s?.logged_in?String(s.member?.id||s.member?.username):null;gate.hidden=!!id;main.hidden=!id;if(id===authId)return;authId=id;authEpoch++;cancelBetel();cancelKiss();cancelAdvance();clearQuestion();clearResult();betaAction=null;busy=false;$('betaPassword').value='';$('betaConfirm').disabled=false;$('betaCancel').disabled=false;if($('betaDialog').open)$('betaDialog').close();attempt=null;answers={};candidate={name:'',room:''};marked=new Set();companion=true;rapid=false;history=[];passed=[];graduateAvailable=false;residentPasswordRequired=false;loaded=false;result=null;if($('portraitDialog').open)$('portraitDialog').close();if($('reviewSubmitDialog').open)$('reviewSubmitDialog').close();show('lobby');renderLocks();if(id){$('examUser').textContent=s.member.display_name||s.member.username;refreshAccount();loadHistory();resume()}}
if(window.NNMemberUI)window.NNMemberUI.init({mount:'#memberNavSlot',onAuthChange:auth}).then(auth);else{gate.hidden=false;main.hidden=true}
})();
