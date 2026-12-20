(function(){
'use strict';
var $=function(id){return document.getElementById(id)};
var gate=$('examAuthGate'),main=$('examMain'),lobby=$('examLobby'),play=$('examPlay'),resultView=$('examResult'),toast=$('examToast');
var attempt=null,answers={},index=0,history=[],passedLevels=[];
var levelNames={calf:'初级牛犊认证',satellite:'卫星通行证',planet:'行星通行证',star:'恒星通行证'};
var toastTimer;
function notify(s){toast.textContent=s;toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(function(){toast.classList.remove('show')},2600)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function api(url,method,data){return fetch(url,{method:method||'GET',credentials:'same-origin',cache:'no-store',headers:method?{'Content-Type':'application/json'}:undefined,body:method?JSON.stringify(data||{}):undefined}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||'请求失败');return d})})}
function show(which){lobby.hidden=which!=='lobby';play.hidden=which!=='play';resultView.hidden=which!=='result'}
function storageKey(){return attempt?'nn_exam_answers_'+attempt.id:''}
function saveAnswers(){if(!attempt)return;try{sessionStorage.setItem(storageKey(),JSON.stringify(answers))}catch(e){}}
function restoreAnswers(){if(!attempt)return;try{answers=JSON.parse(sessionStorage.getItem(storageKey())||'{}')||{}}catch(e){answers={}}}
function refreshAccount(){return api('/api/member/wallet').then(function(d){$('examCoin').textContent=new Intl.NumberFormat('zh-CN').format(d.wallet.balance||0);var st=window.NNMemberUI.getState();$('examUser').textContent=st.member?(st.member.display_name||st.member.username):'牛牛宇宙居民'}).catch(function(){})}
function loadHistory(){return api('/api/member/exam/history').then(function(d){history=d.history||[];passedLevels=d.passed_levels||[];renderHistory();renderLevelLocks()}).catch(function(){})}
function renderLevelLocks(){
var order=['calf','satellite','planet','star'],labels=['牛犊','卫星','行星'];
var passed={calf:false,satellite:false,planet:false,star:false};
history.forEach(function(h){if(Number(h.score)>=80)passed[h.level]=true});passedLevels.forEach(function(level){passed[level]=true});
order.forEach(function(level,i){var btn=document.querySelector('[data-level="'+level+'"]');if(!btn)return;var locked=i>0&&!passed[order[i-1]];btn.disabled=locked;btn.classList.toggle('is-locked',locked);btn.innerHTML=locked?'先通过'+labels[i-1]+'认证 <span>🔒</span>':'开始考试 <span>→</span>'});
}
function renderHistory(){ $('historyCount').textContent=history.length+' 场考试';$('examHistory').innerHTML=history.length?history.map(function(h){return '<div class="history-row"><span class="history-level">'+esc(levelNames[h.level]||h.level)+'</span><span class="history-score">'+Number(h.score||0)+' 分</span><span class="history-reward">+'+Number(h.reward||0)+' 牛币</span><span class="history-date">'+new Date(h.completed_at).toLocaleDateString('zh-CN')+'</span></div>'}).join(''):'<div class="history-empty">完成第一场考试后，你的认证档案会显示在这里。</div>'}
function cleanAttempt(a){attempt=a;index=0;restoreAnswers();$('playLevelLabel').textContent=levelNames[a.level]||'牛牛宇宙居民认证考试';renderQuestion();show('play')}
function resume(){return api('/api/member/exam/current').then(function(d){if(d.attempt){cleanAttempt(d.attempt);notify('已恢复上次未完成的考试')}else show('lobby')}).catch(function(){show('lobby')})}
function start(level){var btn=document.querySelector('[data-level="'+level+'"]');if(btn)btn.disabled=true;api('/api/member/exam/start','POST',{level:level}).then(function(d){if(d.attempt){cleanAttempt(d.attempt);if(d.resumed)notify('已恢复未完成考试')}}).catch(function(e){notify(e.message)}).finally(function(){if(btn)btn.disabled=false})}
function renderQuestion(){
if(!attempt||!attempt.questions||!attempt.questions.length)return;
var q=attempt.questions[index],total=attempt.questions.length,selected=answers[q.id]||'';
$('progressText').textContent='第 '+(index+1)+' / '+total+' 题';$('progressPercent').textContent=Math.round((index+1)/total*100)+'%';$('progressBar').style.width=((index+1)/total*100)+'%';
$('questionPerson').textContent=q.person||'牛牛名场面';$('questionIndex').textContent='QUESTION '+String(index+1).padStart(2,'0');$('questionText').textContent=q.question;
$('questionOptions').innerHTML=['A','B','C','D'].map(function(k){return '<button type="button" class="question-option '+(selected===k?'selected':'')+'" data-answer="'+k+'" aria-pressed="'+(selected===k)+'"><span class="option-key">'+k+'</span><span>'+esc(q.options[k])+'</span></button>'}).join('');
$('questionOptions').querySelectorAll('[data-answer]').forEach(function(b){b.addEventListener('click',function(e){
  answers[q.id]=b.dataset.answer;saveAnswers();renderQuestion();
  // 选项重绘后保持键盘焦点，便于继续切换答案。
  if(e.detail===0)$('questionOptions').querySelector('[aria-pressed="true"]').focus({preventScroll:true});
})});
$('prevQuestion').disabled=index===0;
$('nextQuestion').hidden=index===total-1;$('submitExam').hidden=index!==total-1;
$('answeredCount').textContent='已答 '+Object.keys(answers).filter(function(id){return attempt.questions.some(function(q){return q.id===id})}).length+' / '+total+' 题';
var nav=$('questionNavigator');
if(nav){nav.innerHTML=attempt.questions.map(function(item,i){return '<button type="button" class="question-jump '+(answers[item.id]?'done ':'')+(i===index?'current':'')+'" data-jump="'+i+'">'+(i+1)+'</button>'}).join('');nav.querySelectorAll('[data-jump]').forEach(function(b){b.addEventListener('click',function(){index=Number(b.dataset.jump);renderQuestion()})})}
}
function submit(){var total=attempt.questions.length,answered=attempt.questions.filter(function(q){return !!answers[q.id]}).length;if(answered<total&&!window.confirm('还有 '+(total-answered)+' 题未作答，未答题目将按答错计分。确认交卷吗？'))return;
$('submitExam').disabled=true;$('submitExam').textContent='正在判卷…';
api('/api/member/exam/submit','POST',{attempt_id:attempt.id,answers:answers}).then(function(d){if(d.result){try{sessionStorage.removeItem(storageKey())}catch(e){}renderResult(d.result);refreshAccount();loadHistory()}}).catch(function(e){notify(e.message)}).finally(function(){$('submitExam').disabled=false;$('submitExam').textContent='提交试卷'})}
function renderResult(r){
show('result');
$('resultScore').style.setProperty('--score',Number(r.score)+'%');
$('resultScore').innerHTML=Number(r.score)+'<span>%</span>';$('resultFeedback').textContent=r.feedback;$('resultSub').textContent='答对 '+Number(r.correct_count)+' / '+Number(r.total_count)+' 题 · 准确率 '+Number(r.score)+'% · '+(r.passed?'认证通过 · '+r.level_label:'本次未通过认证，再接再厉')+(r.reward_note?' · '+r.reward_note:'');$('resultPersonality').textContent=r.personality;
$('personalityCopy').textContent=r.personality_copy||'本画像根据本场答题总分及不同人物题目的正确率生成，仅代表本次考试表现。';
$('personalityBasis').textContent=r.personality_basis||'本场画像根据答题表现生成';
$('resultCertificate').textContent=r.certificate||'暂未获得证件';$('resultCorrect').textContent=r.correct_count;$('resultWrong').textContent=r.wrong_count;$('resultReward').textContent='+'+r.reward;
$('resultMedal').textContent=r.passed?'证':'牛';$('resultHero').classList.toggle('perfect',!!r.perfect);
var modal=$('personalityModal');$('personalityModalTitle').textContent=r.personality||'牛牛宇宙新居民';$('personalityModalCopy').textContent=r.personality_copy||'本场专属梗系画像已生成。';$('personalityModalBasis').textContent=(r.personality_rarity?'✦ '+r.personality_rarity+' · ':'')+(r.personality_basis||'根据本场答题表现生成');$('personalityModalScore').textContent='本场准确率 '+Number(r.score)+'% · '+Number(r.correct_count)+' / '+Number(r.total_count)+' 题';modal.hidden=false;document.body.classList.add('persona-open');

$('personStats').innerHTML=(r.person_stats||[]).map(function(p){return '<div class="person-stat"><strong>'+esc(p.person)+'</strong><small>答对 '+esc(p.correct)+'/'+esc(p.total)+' · 正确率 '+esc(p.accuracy)+'%</small><i style="--stat-value:'+Number(p.accuracy)+'%"></i></div>'}).join('');
var topics=$('topicStats');
if(topics){topics.innerHTML='<div class="topic-stats-title">本场考古能力分布</div>'+(r.topic_stats||[]).map(function(t){return '<div class="topic-row"><span>'+esc(t.topic)+'</span><div><i style="width:'+Math.max(0,Math.min(100,Number(t.accuracy)))+'%"></i></div><b>'+Number(t.accuracy)+'%</b></div>'}).join('')}
var copyBtn=$('copyPersona');
if(copyBtn){copyBtn.onclick=function(){var content='【牛牛宇宙粉丝人格】'+r.personality+'（'+(r.personality_rarity||'')+'）\n'+(r.personality_copy||'')+'\n考试成绩：'+r.score+'%（'+r.correct_count+'/'+r.total_count+'）\n'+(r.personality_basis||'');if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(content).then(function(){notify('粉丝画像已复制')}).catch(function(){notify('复制失败，请手动复制')})}else{notify('当前浏览器不支持一键复制')}}}
$('reviewCount').textContent=(r.review||[]).length+' 题';
$('reviewList').innerHTML=(r.review||[]).map(function(q,i){var ok=q.is_correct;return '<details class="review-item"><summary><span class="review-status '+(ok?'':'wrong')+'">'+(ok?'答对':'答错')+'</span><span class="review-q">'+(i+1)+'. '+esc(q.question)+'</span></summary><div class="review-detail"><div>你的选择：<b>'+esc(q.user_answer?(q.user_answer+' · '+q.options[q.user_answer]):'未作答')+'</b></div><div class="correct-line">正确答案：<b>'+esc(q.correct_answer+' · '+q.correct_text)+'</b></div></div></details>'}).join('');
}
document.querySelectorAll('[data-level]').forEach(function(b){b.addEventListener('click',function(){start(b.dataset.level)})});
$('prevQuestion').addEventListener('click',function(){if(index>0){index--;renderQuestion()}});
$('nextQuestion').addEventListener('click',function(){if(index<attempt.questions.length-1){index++;renderQuestion()}});
$('submitExam').addEventListener('click',submit);
$('backLobby').addEventListener('click',function(){if(window.confirm('退出答题界面？当前答案会保存，下次可继续。')){show('lobby');loadHistory()}});
$('resultBack').addEventListener('click',function(){closePersonality();show('lobby');loadHistory()});
function closePersonality(){var modal=$('personalityModal');if(modal){modal.hidden=true;document.body.classList.remove('persona-open')}}
document.querySelectorAll('[data-close-personality]').forEach(function(el){el.addEventListener('click',closePersonality)});
document.addEventListener('keydown',function(e){if(e.key==='Escape')closePersonality()});
$('examLoginBtn').addEventListener('click',function(){window.NNMemberUI.openModal('login')});
if(window.NNMemberUI){window.NNMemberUI.init({mount:'#memberNavSlot',onAuthChange:function(s){if(s&&s.logged_in){gate.hidden=true;main.hidden=false;refreshAccount();loadHistory().then(resume)}else{gate.hidden=false;main.hidden=true}}}).then(function(s){if(s.logged_in){gate.hidden=true;main.hidden=false;refreshAccount();loadHistory().then(resume)}else{gate.hidden=false;main.hidden=true}})}else{gate.hidden=false;main.hidden=true}
})();
