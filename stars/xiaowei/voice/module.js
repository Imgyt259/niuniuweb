// Voice workshop: same-origin shadow-root view, lazy mounted by the main router.
export function mountVoice(host, version){
 if(window.XiaoweiTheme)host.dataset.theme=window.XiaoweiTheme.getResolved();
 const root=host.attachShadow({mode:'open'});
 const link=document.createElement('link');link.rel='stylesheet';link.href='/stars/xiaowei/voice/style.css?v='+encodeURIComponent(version);root.append(link);
 const main=document.createElement('div');main.className='voice-main';root.append(main);
 main.innerHTML="\n<header><a href=\"#/home\">‹ 小唯支站</a><span>小唯原声专用 / 玩法预览</span></header>\n<section class=\"hero\"><div class=\"portrait\"><img src=\"/stars/xiaowei/voice/xiaowei.webp\" alt=\"小唯支站写真\"></div><div class=\"intro\"><h1>唯唯声音工坊<span>♫</span></h1><p>听原声，玩节拍，编自己的小剧场。</p><div class=\"deck\"><div class=\"disc\">♫</div><div class=\"now\"><small>当前声音</small><strong id=\"now\">选择一个声音</strong><progress max=\"1\" value=\"0\" id=\"progress\" aria-label=\"播放进度\"></progress></div><button id=\"stop\" aria-label=\"停止\">■</button></div><div class=\"controls\"><button id=\"random\">⤨ 随机试听</button><button id=\"loop\" aria-pressed=\"false\">↻ 循环</button><label>音量 <input id=\"volume\" type=\"range\" min=\"0\" max=\"1\" step=\".05\" value=\".7\"></label></div></div></section>\n<section class=\"source\"><div class=\"heading\"><div><h2>小唯原声</h2><p>所有玩法只使用小唯本人独立音频；已有十段短音频，原视频保留出处。</p></div><span class=\"flag\">原声来源</span></div><div class=\"source-grid\"><article class=\"confirmed\"><b>小唯本人原声库</b><small>本人原声 · 10段 · 已增强</small><a href=\"https://www.bilibili.com/video/BV1mYUxzxE4d/\" target=\"_blank\" rel=\"noopener noreferrer\">原链接 ↗</a></article></div></section>\n<nav aria-label=\"玩法切换\"><button data-tab=\"pads\" aria-pressed=\"true\">原声</button><button data-tab=\"changer\">变声器</button><button data-tab=\"beat\">汪汪鼓机</button><button data-tab=\"memory\">记忆挑战</button><button data-tab=\"fun\">搞怪实验室</button></nav>\n<section id=\"pads\" class=\"tab body-grid\"><div class=\"panel\"><div class=\"heading\"><h2>声音按键</h2><small>快捷键 1–9 / 0</small></div><div class=\"filters\"><button data-filter=\"all\" aria-pressed=\"true\">全部</button><button data-filter=\"fav\">收藏</button></div><div id=\"padGrid\" class=\"padgrid\"></div><button id=\"approveAll\" hidden>确认全部已试听的本人原声</button><p class=\"muted\">已移除猫叫、合成音效和其他人的声音。导入确认过的小唯原声后，按键、调音、连播、节奏和挑战共用这套音频。</p>\n<details><summary>＋ 小唯原声剪辑 / 批量切段</summary><p class=\"muted\">导入有权使用的本人视频或音频。自动寻找停顿，生成候选短句；再点按逐一核验，拒绝其他说话者和不清晰的片段。文件在本机处理，不上传。</p><div class=\"form\"><label>文件<input id=\"file\" type=\"file\" accept=\"audio/*,video/*\"></label><label>名字<input id=\"name\" maxlength=\"30\" placeholder=\"例如：小唯的笑声\"></label><label>开始秒数<input id=\"start\" type=\"number\" min=\"0\" step=\".1\" value=\"0\"></label><label>结束秒数<input id=\"end\" type=\"number\" min=\".1\" step=\".1\" value=\"3\"></label><label class=\"confirm\"><input id=\"confirmed\" type=\"checkbox\">这是小唯本人、且我有权使用的音视频</label><label class=\"confirm\"><input id=\"denoise\" type=\"checkbox\" checked> 自动降噪、清晰度增强（保留原声）</label><button id=\"import\">按起止时间剪辑</button><button id=\"autoSlice\">一键降噪并按停顿切段</button></div><p id=\"importStatus\" role=\"status\"></p></details></div>\n<div class=\"panel\"><h2>调音与小剧场</h2><label class=\"range\">速度 <output id=\"rateOut\">1.00×</output><input id=\"rate\" type=\"range\" min=\".65\" max=\"1.65\" step=\".05\" value=\"1\"></label><label class=\"range\">声道 <output id=\"panOut\">居中</output><input id=\"pan\" type=\"range\" min=\"-1\" max=\"1\" step=\".1\" value=\"0\"></label><div class=\"controls effects\"><button id=\"reverse\" aria-pressed=\"false\">倒放</button><button id=\"echo\" aria-pressed=\"false\">回声</button><button id=\"clean\" aria-pressed=\"false\">人声清晰</button><button id=\"reset\">恢复原音</button></div><hr><div class=\"heading\"><h3>小剧场编排</h3><button id=\"addMode\" aria-pressed=\"false\">＋ 添加模式</button></div><p class=\"muted\">开启后，点击声音按键添加；最多8段，可连播或导出 WAV。</p><div id=\"queue\" class=\"queue\"></div><div class=\"controls\"><button class=\"primary\" id=\"playQueue\">▶ 连播</button><button id=\"undo\">撤回</button><button id=\"clear\">清空</button><button id=\"shuffle\">随机编排</button></div><div class=\"controls\"><button id=\"save\">保存组合</button><button id=\"export\">导出 WAV</button></div><div id=\"saved\"></div></div></section>\n<section id=\"beat\" class=\"tab panel\" hidden><div class=\"heading\"><div><h2>汪汪节奏鼓机</h2><p>四种真实犬吠，点狗名试音，点格子组合成汪汪乐队。</p></div><label>速度 <output id=\"bpmOut\">112</output> BPM <input id=\"bpm\" type=\"range\" min=\"70\" max=\"160\" value=\"112\"></label></div><div id=\"beatGrid\"></div><p id=\"barkSource\" class=\"muted\">首次播放时加载狗叫音色。</p><p class=\"muted\"><a href=\"/stars/xiaowei/voice/bark-credits.txt\" target=\"_blank\" rel=\"noopener noreferrer\">真实犬吠录音来源与授权 ↗</a></p><div class=\"bark-presets\"><button data-bark-pattern=\"call\">汪汪三连</button><button data-bark-pattern=\"answer\">你汪我汪</button><button data-bark-pattern=\"march\">小狗巡逻</button><button id=\"tripleBark\">试听真实三连汪</button></div><div class=\"controls\"><button id=\"beatStart\" class=\"primary\">▶ 播放节奏</button><button id=\"beatPreset\">随机节奏</button><button id=\"beatClear\">清空</button><button id=\"beatExport\">导出 WAV</button></div></section>\n<section id=\"memory\" class=\"tab panel\" hidden><div class=\"heading\"><div><h2>声音记忆挑战</h2><p>先试听匿名声音，再记住播放顺序。每轮增加一个声音。</p></div><strong id=\"best\">最佳 0</strong></div><div class=\"game-top\"><strong id=\"round\">第 1 轮</strong><button id=\"gameStart\" class=\"primary\">开始挑战</button><button id=\"gameReplay\" disabled>再听一次</button></div><div id=\"gamePads\" class=\"gamepads\"></div><p id=\"gameStatus\" role=\"status\">准备好了吗？</p></section>\n<section id=\"changer\" class=\"tab panel\" hidden>\n <div class=\"heading\"><div><h2>唯唯变声器</h2><p>选一段小唯原声，给它加上搞怪声音特效。</p></div><span class=\"flag\">10 段真实素材</span></div>\n <div class=\"changer-grid\">\n  <div class=\"changer-picker\">\n   <label class=\"fun-label\">原声片段<select id=\"fxVoice\"></select></label>\n   <div class=\"fx-list\" id=\"fxPresets\">\n    <button data-fx=\"normal\" aria-pressed=\"true\"><i>♪</i><b>原声</b><small>降噪版原音</small></button>\n    <button data-fx=\"squirrel\"><i>↗</i><b>松鼠音</b><small>尖细加速</small></button>\n    <button data-fx=\"monster\"><i>↘</i><b>怪兽音</b><small>低沉慢速</small></button>\n    <button data-fx=\"robot\"><i>▦</i><b>机器人</b><small>机械电音</small></button>\n    <button data-fx=\"phone\"><i>☎</i><b>老式电话</b><small>窄带通话</small></button>\n    <button data-fx=\"radio\"><i>◉</i><b>复古电台</b><small>磁带质感</small></button>\n    <button data-fx=\"space\"><i>✧</i><b>宇宙回响</b><small>空间混响</small></button>\n    <button data-fx=\"water\"><i>≈</i><b>水底咕噜</b><small>水下摆动</small></button>\n    <button data-fx=\"glitch\"><i>⫶</i><b>卡带故障</b><small>跳针连击</small></button>\n    <button data-fx=\"reverse\"><i>↶</i><b>倒带小唯</b><small>声音反转</small></button>\n   </div>\n  </div>\n  <div class=\"fx-deck\">\n   <div class=\"fx-vinyl\"><span id=\"fxSymbol\">♪</span></div>\n   <h3 id=\"fxTitle\">原声</h3><div class=\"fx-wave\"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>\n   <label class=\"range\">特效强度 <output id=\"fxAmountOut\">75%</output><input id=\"fxAmount\" type=\"range\" min=\"0\" max=\"100\" value=\"75\"></label>\n   <label class=\"range\">速度 <output id=\"fxSpeedOut\">1.00×</output><input id=\"fxSpeed\" type=\"range\" min=\".6\" max=\"1.7\" step=\".05\" value=\"1\"></label>\n   <div class=\"controls\"><button class=\"primary\" id=\"fxPlay\">▶ 试听</button><button id=\"fxRandom\">随机变声</button><button id=\"fxExport\">导出 WAV</button></div>\n   <p id=\"fxStatus\" class=\"muted\" role=\"status\">效果基于真实录音进行处理，不合成新台词。</p>\n  </div>\n </div>\n</section>\n<section id=\"fun\" class=\"tab fun-grid\" hidden>\n<article class=\"panel dog-stage\">\n <div class=\"heading\"><div><h2>训狗8连挑战</h2><p>听一段小唯原声，从四个匿名声音中辨认相同的片段，答对小狗就会回应。</p></div><strong id=\"dogScore\">0 分</strong></div>\n <div class=\"dog-screen\"><div class=\"dog-avatar\" id=\"dogAvatar\" aria-hidden=\"true\">🐶</div><div><small id=\"dogRound\">8 轮听力反应赛</small><b id=\"dogPrompt\">准备接受小唯的指令了吗？</b></div></div>\n <div id=\"dogChoices\" class=\"dog-choices\"></div>\n <div class=\"controls\"><button class=\"primary\" id=\"dogStart\">开始挑战</button><button id=\"dogReplay\" disabled>再听一次</button><button id=\"dogNext\" hidden>下一轮</button></div>\n <p class=\"muted\" id=\"dogFeedback\" role=\"status\">每轮答对得分，可逐个试听匿名选项。</p>\n </article>\n <article class=\"panel dog-reply\">\n <div class=\"heading\"><div><h2>小唯 × 汪汪接话</h2><p>一句小唯原声，接上三声真实狗叫，组成迷你对话。</p></div><span class=\"dog-chip\">汪汪汪</span></div>\n <label class=\"fun-label\">挑一句台词<select id=\"replyVoice\"></select></label>\n <div class=\"reply-strip\"><span>小唯原声</span><i>→</i><span>汪！汪！汪！</span></div>\n <div class=\"controls\"><button class=\"primary\" id=\"replyPlay\">播放对话</button><button id=\"replyRandom\">随机接话</button><button id=\"replyExport\">导出 WAV</button></div>\n <p class=\"muted\" id=\"replyStatus\" role=\"status\">点击播放，原声与真实犬吠依次响起。</p>\n </article>\n\n  <article class=\"panel luck-panel\">\n    <div class=\"heading\"><div><h2>今日唯唯盲盒</h2><p>抽中一段随机原声，再看看今天是什么称号。</p></div><span class=\"fun-counter\" id=\"luckCount\">0 次</span></div>\n    <div class=\"luck-card\" id=\"luckCard\"><div class=\"luck-icon\">✧</div><strong id=\"luckTitle\">准备开盒</strong><small id=\"luckClip\">点击下方抽取</small></div>\n    <div class=\"controls\"><button class=\"primary\" id=\"luckDraw\">开一盒</button><button id=\"luckReplay\" disabled>再听一次</button></div>\n  </article>\n  <article class=\"panel\">\n    <h2>唯唯复读机</h2><p class=\"muted\">同一句原声，用不同节奏和声道演出花样。</p>\n    <label class=\"fun-label\">选择原声<select id=\"repeatVoice\"></select></label>\n    <div class=\"repeat-presets\"><button data-repeat=\"bounce\"><b>左右横跳</b><small>原声 · 交替声道</small></button><button data-repeat=\"fast\"><b>急急急</b><small>逐次加快</small></button><button data-repeat=\"stutter\"><b>卡带了</b><small>首段连击</small></button><button data-repeat=\"echo\"><b>山谷回声</b><small>重复及回响</small></button></div>\n    <div id=\"repeatStatus\" class=\"muted\" role=\"status\">选一个模式开玩。</div>\n  </article>\n  <article class=\"panel\">\n    <div class=\"heading\"><div><h2>随机小剧场</h2><p>把四段真实原声随机拼成一场即兴表演。</p></div><button id=\"sceneDraw\">🎲 换一组</button></div>\n    <div class=\"scene-strip\" id=\"funScene\"></div>\n    <div class=\"controls\"><button id=\"scenePlay\" class=\"primary\">播放小剧场</button><button id=\"sceneMix\">送入混音台</button><button id=\"sceneExport\">导出 WAV</button></div>\n  </article>\n  <article class=\"panel\">\n    <div class=\"heading\"><div><h2>听声消消乐</h2><p>六张卡背后藏着三组相同的原声，听出来就消除。</p></div><button id=\"matchReset\">新一局</button></div>\n    <div class=\"match-grid\" id=\"matchGrid\"></div><div class=\"heading match-meta\"><span id=\"matchStatus\" role=\"status\">点卡片试听，再找到另一张相同的。</span><strong id=\"matchCount\">0 / 3</strong></div>\n  </article>\n</section>\n<div class=\"status\" id=\"status\" role=\"status\">选择一个声音开始。</div>\n<footer>小唯粉丝共建 · 独立试玩版 · 平台原视频保留出处</footer>";
 const mediaUrl=p=>'/stars/xiaowei/voice/'+p+'?v=3018bb728d7b';

// Conservative, non-generative spectral noise reduction for actual source audio.
function fft(re,im,inverse=false){
 const n=re.length;
 for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
 for(let m=2;m<=n;m*=2){const a=(inverse?2:-2)*Math.PI/m,wr=Math.cos(a),wi=Math.sin(a);for(let i=0;i<n;i+=m){let r=1,q=0;for(let j=0;j<m/2;j++){const u=i+j,v=u+m/2,x=re[v]*r-im[v]*q,y=re[v]*q+im[v]*r;re[v]=re[u]-x;im[v]=im[u]-y;re[u]+=x;im[u]+=y;const z=r*wr-q*wi;q=r*wi+q*wr;r=z}}}
 if(inverse)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n}
}
function reduceNoise(input,sr){
 const N=1024,H=256,half=N/2+1,L=input.length,w=Float64Array.from({length:N},(_,i)=>Math.sin(Math.PI*(i+.5)/N)),frames=Math.ceil((L+N)/H),energy=[],re=new Float64Array(N),im=new Float64Array(N);
 function frame(k){let start=k*H-N/2;im.fill(0);for(let i=0;i<N;i++)re[i]=(input[start+i]||0)*w[i];fft(re,im)}
 for(let k=0;k<frames;k++){let a=k*H-N/2,v=0;for(let i=0;i<N;i++){let x=input[a+i]||0;v+=x*x}energy.push({k,v:v/N})}
 const quiet=energy.filter(x=>x.k*H>=N&&x.k*H<L-N).sort((a,b)=>a.v-b.v).slice(0,Math.max(3,Math.round(frames*.12))),noise=new Float64Array(half);
 for(const {k} of quiet){frame(k);for(let i=0;i<half;i++)noise[i]+=re[i]**2+im[i]**2}
 for(let i=0;i<half;i++)noise[i]/=Math.max(1,quiet.length);
 const out=new Float32Array(L),norm=new Float32Array(L),prev=new Float64Array(half).fill(1),gain=new Float64Array(half);
 for(let k=0;k<frames;k++){
  frame(k);
  for(let i=0;i<half;i++){let p=re[i]**2+im[i]**2;let g=Math.sqrt(Math.max(.20,1-1.25*noise[i]/(p+1e-12)));if(i*sr/N<75)g*=.3;gain[i]=g}
  for(let i=0;i<half;i++){const g=(gain[Math.max(0,i-1)]+2*gain[i]+gain[Math.min(half-1,i+1)])/4;prev[i]=.32*prev[i]+.68*g;re[i]*=prev[i];im[i]*=prev[i];if(i>0&&i<N/2){re[N-i]*=prev[i];im[N-i]*=prev[i]}}
  fft(re,im,true);let start=k*H-N/2;
  for(let i=0;i<N;i++){const j=start+i;if(j>=0&&j<L){out[j]+=re[i]*w[i];norm[j]+=w[i]*w[i]}}
 }
 for(let i=0;i<L;i++)out[i]/=Math.max(1e-7,norm[i]);return out
}
async function enhanceVoice(buffer,onProgress=()=>{}){
 const sr=buffer.sampleRate,L=buffer.length,mono=new Float32Array(L);
 for(let c=0;c<buffer.numberOfChannels;c++){const d=buffer.getChannelData(c);for(let i=0;i<L;i++)mono[i]+=d[i]/buffer.numberOfChannels}
 onProgress('正在分析背景噪声…');await new Promise(r=>setTimeout(r,30));
 const denoised=reduceNoise(mono,sr);
 onProgress('正在增强人声清晰度…');await new Promise(r=>setTimeout(r,20));
 const ctx=new OfflineAudioContext(1,L,sr),b=ctx.createBuffer(1,L,sr);b.copyToChannel(denoised,0);
 const src=ctx.createBufferSource();src.buffer=b;
 const hp=ctx.createBiquadFilter();hp.type='highpass';hp.frequency.value=85;hp.Q.value=.707;
 const eq=ctx.createBiquadFilter();eq.type='peaking';eq.frequency.value=2500;eq.Q.value=.9;eq.gain.value=2;
 const lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=Math.min(10500,sr*.44);lp.Q.value=.707;
 const comp=ctx.createDynamicsCompressor();comp.threshold.value=-20;comp.knee.value=15;comp.ratio.value=2;comp.attack.value=.009;comp.release.value=.17;
 src.connect(hp).connect(eq).connect(lp).connect(comp).connect(ctx.destination);src.start();
 return await ctx.startRendering()
}
if(typeof module!=='undefined')module.exports={fft,reduceNoise};


// Real recordings: ESC-10 dog subset (CC BY 3.0); individual credit in bark-credits.txt.
const barkFiles=['bark-low.wav','bark-mid.wav','bark-high.wav','bark-short.wav','bark-triple.wav'];
let barkBuffer,barkPending;
const barkTracks=[{name:'大狗 · 汪',pan:-.16},{name:'中狗 · 汪',pan:.12},{name:'小狗 · 汪',pan:.24},{name:'短汪',pan:-.24}];
async function getBark(){
 if(barkBuffer)return barkBuffer;
 if(!barkPending)barkPending=(async()=>{await unlock();const buffers=await Promise.all(barkFiles.map(async name=>{const r=await fetch(mediaUrl('audio/'+name));if(!r.ok)throw Error('犬吠素材缺失');return ctx.decodeAudioData(await r.arrayBuffer())}));barkBuffer=buffers;$('#barkSource').textContent='真实犬吠录音 · 已本地载入';return buffers})().catch(e=>{barkPending=null;$('#barkSource').textContent='犬吠素材加载失败，请重试';throw e});
 return barkPending;
}
function barkHit(c,b,dest,trackNo,when){const cfg=barkTracks[trackNo]||{pan:0},node=c.createBufferSource();node.buffer=b[trackNo];const g=c.createGain();g.gain.value=.53;node.connect(g);if(c.createStereoPanner){const pan=c.createStereoPanner();pan.pan.value=cfg.pan;g.connect(pan).connect(dest)}else g.connect(dest);node.start(when);return node}
async function barkPreview(i){
 try{haltGame();stop('准备真实犬吠…');const g=++token;const b=await getBark();if(g!==token)return;track(barkHit(ctx,b,master,i,ctx.currentTime));$('#now').textContent=i===4?'汪！汪！汪！':barkTracks[i].name;status('正在播放真实犬吠')}catch(e){status('犬吠加载失败')}
}


const $=s=>root.querySelector(s),$$=s=>[...root.querySelectorAll(s)];
const items=[{"id":"xw02","name":"可以了","type":"voice","icon":"♫","src":"audio/02.wav","duration":1.3,"reviewed":true,"original":2},{"id":"xw03","name":"训狗8连来一下","type":"voice","icon":"♫","src":"audio/03.wav","duration":1.7,"reviewed":true,"original":3},{"id":"xw04","name":"坐下","type":"voice","icon":"♫","src":"audio/04.wav","duration":1.0,"reviewed":true,"original":4},{"id":"xw05","name":"听话","type":"voice","icon":"♫","src":"audio/05.wav","duration":1.0,"reviewed":true,"original":5},{"id":"xw06","name":"又不听话啦","type":"voice","icon":"♫","src":"audio/06.wav","duration":1.6,"reviewed":true,"original":6},{"id":"xw07","name":"我不知道你要干嘛","type":"voice","icon":"♫","src":"audio/07.wav","duration":1.7,"reviewed":true,"original":7},{"id":"xw08","name":"有没有搞错啊","type":"voice","icon":"♫","src":"audio/08.wav","duration":1.7,"reviewed":true,"original":8},{"id":"xw09","name":"又开始骗我了","type":"voice","icon":"♫","src":"audio/09.wav","duration":1.1,"reviewed":true,"original":9},{"id":"xw10","name":"受不了","type":"voice","icon":"♫","src":"audio/10.wav","duration":1.3,"reviewed":true,"original":10},{"id":"xw11","name":"给我滚出去","type":"voice","icon":"♫","src":"audio/11.wav","duration":1.5,"reviewed":true,"original":11}];
const by=id=>items.find(x=>x.id===id),approved=()=>items.filter(x=>x.reviewed),esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),status=t=>$('#status').textContent=t;
function read(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}function save(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
let fav=new Set(read('xw.voice3.fav',[])),saved=[],best=Number(read('xw.voice3.best',0))||0;let filter='all',adding=false,queue=[],loop=false,rev=false,echo=false,clean=false,rate=1,pan=0,current=null,token=0,ctx,master,liveNodes=new Set(),timer=0,animation=0,beatTimer=0,gameSerial=0,gamePhase='off',gameSeq=[],gameInput=0,activeTab='pads';

async function unlock(){if(document.hidden||!host.isConnected)throw Error("页面不在前台");if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();master=ctx.createGain();master.gain.value=+$('#volume').value;const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-9;limiter.knee.value=10;limiter.ratio.value=7;limiter.attack.value=.004;limiter.release.value=.13;master.connect(limiter);limiter.connect(ctx.destination)}await ctx.resume();return ctx}
function slice(c,b,a,e,reverse=false){const s=Math.max(0,Math.floor(a*b.sampleRate)),end=Math.min(b.length,Math.ceil(e*b.sampleRate));if(s>=end)throw Error('片段时间不正确');let out=c.createBuffer(b.numberOfChannels,end-s,b.sampleRate);for(let i=0;i<b.numberOfChannels;i++){let d=b.getChannelData(i).slice(s,end);if(reverse)d.reverse();out.copyToChannel(d,i)}return out}
async function getBuffer(x){if(x?.buffer)return x.buffer;if(!x?.src)throw Error('没有可用的本人原声');if(!x.loading)x.loading=fetch(mediaUrl(x.src)).then(r=>{if(!r.ok)throw Error('片段加载失败');return r.arrayBuffer()}).then(b=>ctx.decodeAudioData(b)).then(b=>x.buffer=b).catch(e=>{x.loading=null;throw e});return x.loading}
function settings(){return {rate,pan,rev,echo,clean,vol:+$('#volume').value}}
function connect(c,node,dest,s){let last=node;if(s.clean){let f=c.createBiquadFilter();f.type='highpass';f.frequency.value=100;last.connect(f);last=f;let h=c.createBiquadFilter();h.type='peaking';h.frequency.value=2600;h.gain.value=3;last.connect(h);last=h}if(c.createStereoPanner){let p=c.createStereoPanner();p.pan.value=s.pan;last.connect(p);last=p}last.connect(dest);if(s.echo){let d=c.createDelay(.5),g=c.createGain();d.delayTime.value=.19;g.gain.value=.24;last.connect(d);d.connect(g);g.connect(dest)}}
function sound(c,b,dest,s,start=0){let n=c.createBufferSource();n.buffer=s.rev?slice(c,b,0,b.duration,true):b;n.playbackRate.value=s.rate;connect(c,n,dest,s);n.start(start);return n}
function stop(msg='已停止'){token++;clearTimeout(timer);cancelAnimationFrame(animation);clearInterval(beatTimer);beatTimer=0;$('#beatStart').textContent='▶ 播放节奏';$$('.current').forEach(x=>x.classList.remove('current'));for(const n of liveNodes){try{n.stop()}catch{}}liveNodes.clear();current=null;$('#now').textContent='选择一个声音';$('#progress').value=0;main.classList.remove('playing');renderPads();renderQueue();status(msg)}
function haltGame(){gameSerial++;gamePhase='off';$('#gameReplay').disabled=true;$$('.lit').forEach(x=>x.classList.remove('lit'))}
function track(n){liveNodes.add(n);n.onended=()=>liveNodes.delete(n)}
function renderPads(){const visible=items.filter(x=>filter==='all'||filter==='fav'&&fav.has(x.id)||filter===x.type);$('#padGrid').innerHTML=visible.map(x=>'<article class="pad '+x.type+(x.original?' builtin':'')+(current===x.id?' active':'')+'"><button class="pad-main" data-pad="'+x.id+'" aria-label="播放 '+esc(x.name)+'"><i>'+esc(x.icon||'♫')+'</i><span><b>'+esc(x.name)+'</b><small>'+((x.buffer?.duration??x.duration??0).toFixed(1)+'s'+(x.original?'':(x.reviewed?' · 已确认':' · 待试听')))+'</small></span></button><button class="fav" aria-label="收藏 '+esc(x.name)+'" data-fav="'+x.id+'" aria-pressed="'+fav.has(x.id)+'">'+(fav.has(x.id)?'♥':'♡')+'</button>'+(!x.reviewed?'<button class="approve" data-approve="'+x.id+'">通过</button>':'')+'<button class="remove" data-download="'+x.id+'" aria-label="导出片段">↓</button>'+(!x.original?'<button class="remove" data-remove="'+x.id+'" aria-label="移除片段">×</button>':'')+'</article>').join('')||'<div class="empty">'+(filter==='fav'?'还没有收藏的片段，点声音右侧 ♡ 即可加入收藏。':'尚未导入本人原声，先添加音视频文件。')+'</div>'}
function renderQueue(active=-1){$('#queue').innerHTML=Array.from({length:8},(_,i)=>'<div class="slot '+(queue[i]?'filled ':'')+(i===active?'active':'')+'">'+(queue[i]?esc(by(queue[i])?.name||'片段'):i+1)+'</div>').join('');['playQueue','undo','clear','save','export'].forEach(id=>$('#'+id).disabled=!queue.length)}
function renderSaved(){$('#saved').innerHTML=saved.map((a,i)=>'<div class="saved"><button data-load="'+i+'">组合 '+(i+1)+' · '+a.length+' 段</button><button data-del="'+i+'">删除</button></div>').join('')}
function tick(start,d,id){if(id!==token)return;$('#progress').value=Math.min(1,(ctx.currentTime-start)/d);animation=requestAnimationFrame(()=>tick(start,d,id))}
async function run(ids,isMix=false){haltGame();stop('正在准备…');const id=++token;try{await unlock();if(id!==token)return;const s=settings();do{for(let i=0;i<ids.length;i++){const x=by(ids[i]);if(!x)continue;const b=await getBuffer(x);if(id!==token)return;current=x.id;$('#now').textContent=x.name;main.classList.add('playing');renderPads();if(isMix)renderQueue(i);status(isMix?'正在连播 '+(i+1)+' / '+ids.length:'正在播放 '+x.name);const n=sound(ctx,b,master,s,ctx.currentTime);track(n);let d=b.duration/s.rate;cancelAnimationFrame(animation);tick(ctx.currentTime,d,id);await new Promise(r=>setTimeout(r,d*1000+70));if(id!==token)return}}while(loop&&id===token);if(id===token)stop('播放完成')}catch(e){if(id===token)stop(e.message||'播放失败')}}
function select(id){if(!by(id)){status('请先导入小唯原声');return}if(adding){if(!by(id).reviewed){status('请先试听并点击通过复核');return}if(queue.length>=8){status('音序最多八段');return}queue.push(id);renderQueue();status('已添加 '+by(id).name);return}if(current===id){stop();return}run([id])}
$('#approveAll').onclick=()=>{const pending=items.filter(x=>!x.reviewed);if(!pending.length){status('没有待确认片段');return}if(!window.confirm('确认已试听所有候选片段，且都是小唯本人原声？'))return;pending.forEach(x=>x.reviewed=true);refreshSources();status('已将确认的原声加入全部玩法')};
$('#padGrid').onclick=e=>{let b=e.target.closest('button');if(!b)return;if(b.dataset.download){const x=by(b.dataset.download);if(x)unlock().then(()=>getBuffer(x)).then(buffer=>download(buffer,x.name.replace(/[^\p{L}\p{N}_-]+/gu,'_')+'.wav')).catch(()=>status('导出失败'));return;}if(b.dataset.approve){by(b.dataset.approve).reviewed=true;refreshSources();status('已通过试听复核，加入全部玩法');return}if(b.dataset.remove){haltGame();stop();const i=items.findIndex(x=>x.id===b.dataset.remove);if(i>=0){items.splice(i,1);queue=queue.filter(x=>x!==b.dataset.remove);fav.delete(b.dataset.remove);refreshSources();status('已移除片段')}return;}if(b.dataset.pad)select(b.dataset.pad);if(b.dataset.fav){let id=b.dataset.fav;fav.has(id)?fav.delete(id):fav.add(id);save('xw.voice3.fav',[...fav].filter(x=>!x.startsWith('local')));renderPads()}};
$$('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;$$('[data-filter]').forEach(x=>x.setAttribute('aria-pressed',x===b));renderPads()});
$('#random').onclick=()=>{let a=approved().filter(x=>x.id!==current&&(filter==='all'||filter==='fav'&&fav.has(x.id)||x.type===filter));if(a.length)select(a[Math.floor(Math.random()*a.length)].id);else status('没有可试听声音')};
const toggle=(el,v)=>{el.setAttribute('aria-pressed',String(v));return v};
$('#loop').onclick=e=>loop=toggle(e.currentTarget,!loop);$('#reverse').onclick=e=>rev=toggle(e.currentTarget,!rev);$('#echo').onclick=e=>echo=toggle(e.currentTarget,!echo);$('#clean').onclick=e=>clean=toggle(e.currentTarget,!clean);$('#volume').oninput=e=>{if(master)master.gain.setTargetAtTime(+e.target.value,ctx.currentTime,.03)};
$('#rate').oninput=e=>{rate=+e.target.value;$('#rateOut').textContent=rate.toFixed(2)+'×'};$('#pan').oninput=e=>{pan=+e.target.value;$('#panOut').textContent=pan===0?'居中':(pan<0?'左 ':'右 ')+Math.round(Math.abs(pan)*100)+'%'};
$('#reset').onclick=()=>{rate=1;pan=0;rev=echo=clean=false;$('#rate').value=1;$('#rateOut').textContent='1.00×';$('#pan').value=0;$('#panOut').textContent='居中';['reverse','echo','clean'].forEach(x=>toggle($('#'+x),false));status('已恢复原音，下次播放生效')};
$('#stop').onclick=()=>{haltGame();stop()};$('#addMode').onclick=e=>{adding=toggle(e.currentTarget,!adding);status(adding?'点按声音加入音序':'已退出添加模式')};
$('#playQueue').onclick=()=>{adding=false;toggle($('#addMode'),false);run([...queue],true)};$('#undo').onclick=()=>{stop();queue.pop();renderQueue()};$('#clear').onclick=()=>{stop();queue=[];renderQueue()};$('#shuffle').onclick=()=>{stop();const a=approved();if(!a.length){status('先导入并复核小唯原声');return}queue=Array.from({length:6},()=>a[Math.floor(Math.random()*a.length)].id);renderQueue();status('已随机编排六段')};$('#save').onclick=()=>{if(saved.length>=8){status('最多保存八组，请先删除一组');return}saved.push([...queue]);renderSaved();status('组合已保存至本次会话')};
$('#saved').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.load!==undefined){stop();queue=saved[+b.dataset.load].filter(by);renderQueue()}if(b.dataset.del!==undefined){saved.splice(+b.dataset.del,1);save('xw.voice3.mix',saved);renderSaved()}};
function wav(b){const channels=b.numberOfChannels,n=b.length,ab=new ArrayBuffer(44+n*channels*2),v=new DataView(ab),str=(p,s)=>{for(let i=0;i<s.length;i++)v.setUint8(p+i,s.charCodeAt(i))};str(0,'RIFF');v.setUint32(4,ab.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,channels,true);v.setUint32(24,b.sampleRate,true);v.setUint32(28,b.sampleRate*channels*2,true);v.setUint16(32,channels*2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n*channels*2,true);let d=Array.from({length:channels},(_,i)=>b.getChannelData(i));for(let i=0;i<n;i++)for(let c=0;c<channels;c++){let x=Math.max(-1,Math.min(1,d[c][i]));v.setInt16(44+(i*channels+c)*2,x<0?x*32768:x*32767,true)}return new Blob([ab],{type:'audio/wav'})}
function download(b,name){let u=URL.createObjectURL(wav(b)),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),3000)}
async function exportMix(){const ids=[...queue];if(!ids.length)return;try{await unlock();const s=settings(),b=await Promise.all(ids.map(id=>getBuffer(by(id)))),total=b.reduce((a,x)=>a+x.duration/s.rate+.07,0)+.3;const c=new OfflineAudioContext(2,Math.ceil(total*44100),44100),g=c.createGain();g.gain.value=Math.min(.8,s.vol);g.connect(c.destination);let t=0;for(const x of b){sound(c,x,g,s,t);t+=x.duration/s.rate+.07}download(await c.startRendering(),'xiaowei-mix.wav');status('WAV 已导出')}catch(e){status('导出失败：'+e.message)}}
$('#export').onclick=exportMix;
let loadedFile=null,loadedAudio=null,enhancedAudio=null,importBusy=false;
async function sourceFile(){
 const f=$('#file').files[0];
 if(!$('#confirmed').checked)throw Error('请先确认是小唯本人且素材有权使用');
 if(!f||f.size>80*1024*1024)throw Error('请选择80MB以内的音频或视频');
 await unlock();
 if(f!==loadedFile){loadedAudio=await ctx.decodeAudioData(await f.arrayBuffer());loadedFile=f;enhancedAudio=null}
 if(!$('#denoise').checked)return loadedAudio;
 if(loadedAudio.duration>180)throw Error('自动降噪支持最长3分钟原片，请分段导入') ;
 if(!enhancedAudio)enhancedAudio=await enhanceVoice(loadedAudio,t=>$('#importStatus').textContent=t);
 return enhancedAudio
}
function addVoice(buffer,name,reviewed){
 let clip=slice(ctx,buffer,0,buffer.duration);let peak=0;
 for(let c=0;c<clip.numberOfChannels;c++){const d=clip.getChannelData(c);for(let i=0;i<d.length;i++)peak=Math.max(peak,Math.abs(d[i]));}
 if(peak<.003)throw Error('片段过于安静，未加入');
 const gain=Math.min(4,.89/peak);
 for(let c=0;c<clip.numberOfChannels;c++){const d=clip.getChannelData(c),fade=Math.min(Math.floor(d.length/3),Math.floor(clip.sampleRate*.008));for(let i=0;i<d.length;i++)d[i]*=gain*Math.min(1,i/Math.max(1,fade),(d.length-1-i)/Math.max(1,fade));}
 items.push({id:'voice'+Date.now()+'_'+items.length,name,type:'voice',icon:'♫',buffer:clip,reviewed});
}
function refreshSources(){
 $('#approveAll').hidden=!items.some(x=>!x.reviewed);

 filter='all';$$('[data-filter]').forEach(x=>toggle(x,x.dataset.filter==='all'));
 renderPads();renderQueue();renderBeat();renderGame();
}
function findSegments(buffer){
 const d=buffer.getChannelData(0),sr=buffer.sampleRate,frame=Math.max(1,Math.round(sr*.025)),rms=[];
 for(let i=0;i<d.length;i+=frame){let q=0,n=0;for(let j=i;j<Math.min(d.length,i+frame);j++){q+=d[j]*d[j];n++}rms.push(Math.sqrt(q/n))}
 let values=[...rms].sort((a,b)=>a-b),floor=values[Math.floor(values.length*.15)]||0,upper=values[Math.floor(values.length*.9)]||0;
 let threshold=Math.max(.008,Math.min(upper*.24,Math.max(floor*2.6,upper*.07)));
 let out=[],start=-1,last=-1;for(let i=0;i<rms.length;i++){if(rms[i]>threshold){if(start<0)start=i;last=i}else if(start>=0&&i-last>=10){if(last-start>=9)out.push([Math.max(0,(start-3)*.025),Math.min(buffer.duration,(last+4)*.025)]);start=last=-1}}
 if(start>=0&&last-start>=9)out.push([Math.max(0,(start-3)*.025),Math.min(buffer.duration,(last+4)*.025)]);
 let result=[];for(const [a,b] of out){if(b-a<.25)continue;if(b-a<=8){result.push([a,b]);continue}let cursor=a;while(b-cursor>8){let lo=Math.round((cursor+3)/.025),hi=Math.round(Math.min(b-.8,cursor+7.5)/.025),best=lo;for(let k=lo;k<=hi;k++)if((rms[k]??Infinity)<(rms[best]??Infinity))best=k;let cut=best*.025;result.push([cursor,cut]);cursor=cut}if(b-cursor>=.25)result.push([cursor,b])}return result.slice(0,16);
}
$('#import').onclick=async()=>{if(importBusy)return;importBusy=true;$('#autoSlice').disabled=$('#import').disabled=true;const msg=$('#importStatus');try{msg.textContent='正在提取…';let buffer=await sourceFile(),a=+$('#start').value,b=+$('#end').value;if(!Number.isFinite(a+b)||a<0||b<=a||b-a>30||b>buffer.duration+.02)throw Error('请填写有效起止时间（最多30秒，文件 '+buffer.duration.toFixed(1)+' 秒）');addVoice(slice(ctx,buffer,a,Math.min(b,buffer.duration)),$('#name').value.trim()||'小唯原声 '+(items.length+1),true);refreshSources();msg.textContent='片段已加入全部玩法，刷新后会丢失。'}catch(e){msg.textContent=e.message||'文件格式无法解码'}finally{importBusy=false;$('#autoSlice').disabled=$('#import').disabled=false}};
$('#autoSlice').onclick=async()=>{if(importBusy)return;importBusy=true;$('#autoSlice').disabled=$('#import').disabled=true;const msg=$('#importStatus');try{msg.textContent='正在寻找语音停顿…';const buffer=await sourceFile();let cuts=findSegments(buffer);if(!cuts.length)throw Error('未找到清晰停顿，请使用起止时间手动切段');let n=0;for(const [a,b] of cuts){try{addVoice(slice(ctx,buffer,a,b),($('#name').value.trim()||'小唯候选')+' '+(++n)+' · '+a.toFixed(1)+'–'+b.toFixed(1)+'s',false)}catch{}}refreshSources();msg.textContent='已按停顿生成 '+n+' 段候选。先试听，移除有杂音、重叠讲话或截断的片段。自动切段不负责身份识别。'}catch(e){msg.textContent=e.message||'文件格式无法解码'}finally{importBusy=false;$('#autoSlice').disabled=$('#import').disabled=false}};
let beatIds=[null,null,null,null],beatNames=['大狗汪','中狗汪','小狗汪','短汪'];let pattern=[[1,0,0,0,1,0,0,0],[0,0,1,0,0,0,1,0],[0,1,0,0,0,1,0,0],[0,0,0,1,0,0,0,1]],bpm=112,beatStep=0;
function renderBeat(){ $('#beatGrid').innerHTML=pattern.map((row,r)=>'<div class="beat-row"><button class="bark-track bark-test" data-bark-preview="'+r+'">'+beatNames[r]+' ▶</button>'+row.map((v,c)=>'<button class="beat-step" data-r="'+r+'" data-c="'+c+'" aria-label="'+beatNames[r]+' 第'+(c+1)+'拍" aria-pressed="'+!!v+'">'+(c+1)+'</button>').join('')+'</div>').join('')}
$('#beatGrid').onclick=e=>{let b=e.target.closest('button');if(!b)return;if(b.dataset.barkPreview!==undefined){barkPreview(+b.dataset.barkPreview);return}let r=+b.dataset.r,c=+b.dataset.c;pattern[r][c]=1-pattern[r][c];toggle(b,!!pattern[r][c])};
$('#beatGrid').onchange=e=>{if(e.target.matches('select')){if(beatTimer)stop();beatIds[+e.target.dataset.track]=e.target.value||null}};
function beatPaint(){if(document.hidden||!host.isConnected){haltGame();stop();return} $$('.beat-step').forEach(b=>b.classList.toggle('current',+b.dataset.c===beatStep));pattern.forEach((row,i)=>{if(row[beatStep]&&barkBuffer)track(barkHit(ctx,barkBuffer,master,i,ctx.currentTime))});beatStep=(beatStep+1)%8}
async function beatStart(){if(beatTimer){stop();return}haltGame();stop('准备狗叫音色…');let id=++token;try{await unlock();await getBark();if(id!==token)return;beatStep=0;beatPaint();beatTimer=setInterval(beatPaint,30000/bpm);$('#beatStart').textContent='■ 停止节拍';status('汪汪鼓机正在循环')}catch(e){stop('鼓机无法播放')}}
$('#beatStart').onclick=beatStart;$('#bpm').oninput=e=>{bpm=+e.target.value;$('#bpmOut').textContent=bpm;if(beatTimer){clearInterval(beatTimer);beatTimer=setInterval(beatPaint,30000/bpm)}};$('#beatPreset').onclick=()=>{pattern=pattern.map((row,r)=>row.map((_,i)=>Math.random()<(r===2?.72:.32)?1:0));renderBeat()};$('#beatClear').onclick=()=>{pattern=pattern.map(x=>x.map(()=>0));renderBeat()};
$('#beatExport').onclick=async()=>{try{await unlock();const b=await getBark(),dt=30/bpm,c=new OfflineAudioContext(2,Math.ceil((8*dt+Math.max(...b.slice(0,4).map(x=>x.duration))+.1)*24000),24000),g=c.createGain();g.gain.value=.65;g.connect(c.destination);pattern.forEach((row,r)=>row.forEach((v,i)=>{if(v)barkHit(c,b,g,r,i*dt)}));download(await c.startRendering(),'汪汪鼓机.wav');status('汪汪鼓机 WAV 已导出')}catch(e){status('鼓机导出失败')}};
let gameIds=[];function renderGame(){gameIds=approved().slice(0,4).map(x=>x.id);$('#gamePads').innerHTML=gameIds.map((id,i)=>'<button data-game="'+id+'" aria-label="声音 '+String.fromCharCode(65+i)+'">声音 '+String.fromCharCode(65+i)+'</button>').join('')||'<p class="empty">至少导入两段本人原声才能挑战。</p>';$('#gameStart').disabled=gameIds.length<2}$('#best').textContent='最佳 '+best;
const wait=ms=>new Promise(r=>setTimeout(r,ms));async function gameTone(id){const g=gameSerial;const b=await getBuffer(by(id));if(g!==gameSerial)return;track(sound(ctx,b,master,{rate:1,pan:0,rev:false,echo:false,clean:false},ctx.currentTime));let el=$('[data-game="'+id+'"]');if(!el)return;el.classList.add('lit');await wait(Math.max(420,b.duration*1000));el.classList.remove('lit')}
async function playGame(){let g=++gameSerial;gamePhase='listen';gameInput=0;$('#gameReplay').disabled=true;$('#gameStatus').textContent='先听音序…';for(const id of gameSeq){if(g!==gameSerial)return;await gameTone(id);await wait(150)}if(g!==gameSerial)return;gamePhase='input';$('#gameReplay').disabled=false;$('#gameStatus').textContent='请按顺序复现声音（0/'+gameSeq.length+'）'}
$('#gameStart').onclick=async()=>{if(gameIds.length<2)return;haltGame();stop();try{await unlock();gameSeq=Array.from({length:2},()=>gameIds[Math.floor(Math.random()*gameIds.length)]);$('#round').textContent='第 1 轮';await playGame()}catch(e){$('#gameStatus').textContent='声音无法加载'}};$('#gameReplay').onclick=()=>{if(gamePhase==='input')playGame()};
$('#gamePads').onclick=async e=>{let b=e.target.closest('button');if(!b)return;if(gamePhase==='off'){try{haltGame();stop('试听匿名声音');await unlock();await gameTone(b.dataset.game)}catch{status('声音加载失败')}return}if(gamePhase!=='input')return;let id=b.dataset.game,g=gameSerial;gamePhase='check';await gameTone(id);if(g!==gameSerial)return;if(id!==gameSeq[gameInput]){gamePhase='off';$('#gameReplay').disabled=true;$('#gameStatus').textContent='顺序不对，再挑战一次吧！';return}gameInput++;if(gameInput===gameSeq.length){best=Math.max(best,gameSeq.length-1);save('xw.voice3.best',best);$('#best').textContent='最佳 '+best;$('#gameStatus').textContent='正确！下一轮';await wait(650);if(g!==gameSerial)return;if(gameSeq.length>=15){gamePhase='off';$('#gameStatus').textContent='挑战成功！完成14轮';return}gameSeq.push(gameIds[Math.floor(Math.random()*gameIds.length)]);$('#round').textContent='第 '+(gameSeq.length-1)+' 轮';playGame()}else{gamePhase='input';$('#gameStatus').textContent='正确（'+gameInput+'/'+gameSeq.length+'）'}};
$$('[data-tab]').forEach(b=>b.onclick=()=>{haltGame();stop();activeTab=b.dataset.tab;$$('[data-tab]').forEach(x=>toggle(x,x===b));$$('.tab').forEach(x=>x.hidden=x.id!==activeTab)});
root.addEventListener('keydown',e=>{if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target.matches('input,textarea,button,a,[contenteditable]'))return;if(activeTab==='pads'&&/^[0-9]$/.test(e.key)){e.preventDefault();const i=e.key==='0'?9:+e.key-1;items[i]&&select(items[i].id)}if(e.key==='Escape'){haltGame();stop()}});
refreshSources();renderSaved();



const funTitles=['唯唯快乐超标','原声收藏家','今日好运小兔','直播间气氛组','循环播放专业户','快乐加倍选手','幸运彩字','唯唯小剧场导演','耳朵认证粉丝','今日抽卡欧皇'];
const shuffleList=a=>[...a].map(x=>({x,r:Math.random()})).sort((a,b)=>a.r-b.r).map(o=>o.x);
const pickVoice=()=>{const a=approved();return a[Math.floor(Math.random()*a.length)]};
let luckId=null,luckCount=0,sceneIds=[],match=[],matchFirst=-1,matchBusy=false,matchRound=0,moves=0;
function funRefresh(){
 const a=approved();const old=$('#repeatVoice').value;
 $('#repeatVoice').innerHTML=a.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('');
 if(a.some(x=>x.id===old))$('#repeatVoice').value=old;
 if(sceneIds.length!==4||sceneIds.some(id=>!by(id)))drawScene();
 if(match.length!==6||match.some(x=>!by(x.id)))resetMatch();
}
$('#luckDraw').onclick=()=>{
 const x=pickVoice();if(!x)return;
 luckId=x.id;luckCount++;$('#luckCount').textContent=luckCount+' 次';$('#luckTitle').textContent=funTitles[Math.floor(Math.random()*funTitles.length)];
 $('#luckClip').textContent=x.name;$('#luckReplay').disabled=false;
 const el=$('#luckCard');el.classList.remove('revealed');void el.offsetWidth;el.classList.add('revealed');run([x.id]);
};
$('#luckReplay').onclick=()=>{if(luckId&&by(luckId))run([luckId])};
async function repeatMode(mode){
 const x=by($('#repeatVoice').value);if(!x)return;haltGame();stop('准备搞怪复读…');const g=++token;
 const configs={bounce:{n:4},fast:{n:5},stutter:{n:6},echo:{n:3}};const cfg=configs[mode];if(!cfg)return;
 try{
  await unlock();const b=await getBuffer(x);if(g!==token)return;let at=ctx.currentTime+.035,end=at;
  for(let i=0;i<cfg.n;i++){
   const speed=mode==='fast'?.85+i*.19:1,pan=mode==='bounce'?(i%2?.85:-.85):0;
   const input=mode==='stutter'&&i<cfg.n-1?slice(ctx,b,0,Math.min(.25,b.duration)):b;
   const s={rate:speed,pan,rev:false,echo:mode==='echo',clean:false};
   track(sound(ctx,input,master,s,at));end=at+input.duration/speed+(mode==='echo'?.22:0);at=end+(mode==='stutter'?.035:.11)
  }
  $('#repeatStatus').textContent='正在播放 '+x.name+' · '+cfg.n+' 连击';$('#now').textContent=x.name+' · 搞怪复读';main.classList.add('playing');
  timer=setTimeout(()=>{if(g===token){stop('复读结束');$('#repeatStatus').textContent='再换一个模式试试！'}},Math.max(40,(end-ctx.currentTime)*1000+100));
 }catch(e){if(g===token)stop('原声加载失败')}
}
$$('[data-repeat]').forEach(b=>b.onclick=()=>repeatMode(b.dataset.repeat));
function drawScene(){const a=shuffleList(approved());sceneIds=a.slice(0,4).map(x=>x.id);$('#funScene').innerHTML=sceneIds.map((id,i)=>'<button data-scene="'+id+'"><small>'+['开场','转折','加码','收尾'][i]+'</small><b>'+esc(by(id).name)+'</b></button>').join('')}
$('#sceneDraw').onclick=()=>{stop();drawScene()};
$('#funScene').onclick=e=>{const b=e.target.closest('[data-scene]');if(b)run([b.dataset.scene])};
$('#scenePlay').onclick=()=>{if(sceneIds.length)run(sceneIds)};
$('#sceneMix').onclick=()=>{queue=sceneIds.slice();renderQueue();$('[data-tab="pads"]').click();status('小剧场已送入混音台')};
$('#sceneExport').onclick=async()=>{try{await unlock();const buffers=await Promise.all(sceneIds.map(id=>getBuffer(by(id))));const total=buffers.reduce((a,b)=>a+b.duration+.12,0);const c=new OfflineAudioContext(1,Math.ceil(total*24000),24000),g=c.createGain();g.gain.value=.85;g.connect(c.destination);let t=0;for(const b of buffers){sound(c,b,g,{rate:1,pan:0,rev:false,echo:false,clean:false},t);t+=b.duration+.12}download(await c.startRendering(),'小唯随机小剧场.wav');status('小剧场已导出')}catch(e){status('导出失败')}};
function renderMatch(){
 $('#matchGrid').innerHTML=match.map((x,i)=>'<button data-match="'+i+'" '+(x.done?'disabled':'')+' class="'+(x.done?'matched':i===matchFirst?'selected':'')+'" aria-label="卡片 '+(i+1)+'">'+(x.done?'✓':i===matchFirst?'♫':'?')+'<small>'+(x.done?'已配对':'卡 '+(i+1))+'</small></button>').join('');
 $('#matchCount').textContent=match.filter(x=>x.done).length/2+' / 3'
}
function resetMatch(){matchRound++;matchBusy=false;matchFirst=-1;moves=0;let ids=shuffleList(approved()).slice(0,3).map(x=>x.id);match=shuffleList([...ids,...ids]).map(id=>({id,done:false}));renderMatch();$('#matchStatus').textContent='点两张卡，找出一样的声音。'}
$('#matchReset').onclick=()=>{stop();resetMatch()};
$('#matchGrid').onclick=async e=>{
 const b=e.target.closest('[data-match]');if(!b||matchBusy)return;const i=+b.dataset.match,item=match[i];if(!item||item.done||i===matchFirst)return;
 const round=matchRound;matchBusy=true;haltGame();stop();const g=++token;
 try{
  await unlock();const audio=await getBuffer(by(item.id));if(round!==matchRound||g!==token)return;
  track(sound(ctx,audio,master,{rate:1,pan:0,rev:false,echo:false,clean:false},ctx.currentTime));$('#matchStatus').textContent='正在试听卡 '+(i+1);await wait(audio.duration*1000+80);
  if(round!==matchRound||g!==token)return;
  if(matchFirst<0){matchFirst=i;$('#matchStatus').textContent='再找一张声音一样的卡。'}
  else{moves++;if(match[matchFirst].id===item.id){match[matchFirst].done=item.done=true;$('#matchStatus').textContent='配对成功！'}else{$('#matchStatus').textContent='不一样，再试一次。'}matchFirst=-1}
  renderMatch();if(match.length&&match.every(x=>x.done))$('#matchStatus').textContent='通关！用了 '+moves+' 次配对，唯唯听力王！'
 }catch(e){$('#matchStatus').textContent='原声加载失败，请重试'}finally{if(round===matchRound)matchBusy=false}
};
$('[data-tab="fun"]').addEventListener('click',funRefresh);
funRefresh();


let fxKind='normal',fxRunning=false,fxRun=0;
const fxNames={normal:'原声',squirrel:'松鼠音',monster:'怪兽音',robot:'机器人',phone:'老式电话',radio:'复古电台',space:'宇宙回响',water:'水底咕噜',glitch:'卡带故障',reverse:'倒带小唯'};
function refreshFx(){const old=$('#fxVoice').value;$('#fxVoice').innerHTML=approved().map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('');if(by(old))$('#fxVoice').value=old}
function chooseFx(kind){if(!fxNames[kind])return;fxKind=kind;$$('[data-fx]').forEach(x=>{toggle(x,x.dataset.fx===kind);if(x.dataset.fx===kind)$('#fxSymbol').textContent=x.querySelector('i').textContent});$('#fxTitle').textContent=fxNames[kind]}
$('#fxPresets').onclick=e=>{const b=e.target.closest('[data-fx]');if(b){stop();chooseFx(b.dataset.fx)}};
$('#fxAmount').oninput=e=>{$('#fxAmountOut').textContent=e.target.value+'%'};
$('#fxSpeed').oninput=e=>{$('#fxSpeedOut').textContent=(+e.target.value).toFixed(2)+'×'};
function fxFilter(c,n,type,f,q=.707,gain=0){const a=c.createBiquadFilter();a.type=type;a.frequency.value=f;a.Q.value=q;a.gain.value=gain;n.connect(a);return a}
async function renderFx(){
 await unlock();const x=by($('#fxVoice').value);if(!x)throw Error('没有原声');const b=await getBuffer(x),p=+$('#fxAmount').value/100,k=fxKind,base=+$('#fxSpeed').value;
 let r=base*(k==='squirrel'?1+.66*p:k==='monster'?1-.43*p:1),extra=k==='space'?.11+1.3*p:k==='glitch'?.70*p:0;
 const sampleRate=24000,c=new OfflineAudioContext(1,Math.ceil((b.duration/r+extra+.12)*sampleRate),sampleRate),masterFx=c.createGain();masterFx.gain.value=.82;masterFx.connect(c.destination);
 const source=c.createBufferSource();source.buffer=k==='reverse'&&p>0?slice(c,b,0,b.duration,true):b;source.playbackRate.value=r;
 let n=source;
 if(k==='squirrel')n=fxFilter(c,n,'highshelf',2100,.707,7*p);
 if(k==='monster')n=fxFilter(c,n,'lowshelf',260,.707,8*p);
 if(k==='phone'){n=fxFilter(c,n,'highpass',90+480*p);n=fxFilter(c,n,'lowpass',10000-7500*p);n=fxFilter(c,n,'peaking',1500,.9,4*p)}
 if(k==='robot'||k==='water'){
  if(k==='water'){n=fxFilter(c,n,'lowpass',9000-7400*p,2.8*p+.707)}
  const am=c.createGain();am.gain.value=1-.54*p;const lfo=c.createOscillator(),depth=c.createGain();
  lfo.frequency.value=k==='robot'?65+80*p:3+4*p;lfo.type=k==='robot'?'triangle':'sine';depth.gain.value=.43*p;lfo.connect(depth).connect(am.gain);n.connect(am);n=am;lfo.start();lfo.stop(c.length/sampleRate);
 }
 if(k==='radio'){
  n=fxFilter(c,n,'highpass',100+240*p);n=fxFilter(c,n,'lowpass',10000-5700*p);
  const sh=c.createWaveShaper(),curve=new Float32Array(2048),drive=1+8*p;
  for(let i=0;i<curve.length;i++){const u=2*i/(curve.length-1)-1;curve[i]=Math.tanh(u*drive)/Math.tanh(drive)}sh.curve=curve;sh.oversample='2x';n.connect(sh);n=sh;
 }
 if(k==='space'){
  const dry=c.createGain();dry.gain.value=1-.26*p;n.connect(dry).connect(masterFx);
  for(let j=1;j<=4;j++){const d=c.createDelay(1.5),g=c.createGain();d.delayTime.value=j*(.12+.13*p);g.gain.value=.48*p*Math.pow(.61,j-1);n.connect(d).connect(g).connect(masterFx)}
 }else n.connect(masterFx);
 if(k==='glitch'&&p>.05){
  const part=slice(c,b,0,Math.min(.16+.06*p,b.duration));let at=0,nrep=Math.max(1,Math.round(4*p));
  for(let j=0;j<nrep;j++){const s=c.createBufferSource();s.buffer=part;s.playbackRate.value=1+.15*j;s.connect(masterFx);s.start(at);at+=part.duration/s.playbackRate.value+.035}
  source.start(Math.min(extra,at));
 }else source.start();
 const out=await c.startRendering(),a=out.getChannelData(0);let peak=0;for(const v of a)peak=Math.max(peak,Math.abs(v));if(peak>.9)for(let i=0;i<a.length;i++)a[i]*=.9/peak;
 return out
}
async function fxPlay(){
 if(fxRunning)return;fxRunning=true;haltGame();stop('正在处理变声效果…');const g=++token,q=++fxRun;$('#fxStatus').textContent='正在处理…';$('#fxPlay').disabled=true;
 try{const b=await renderFx();if(g!==token||q!==fxRun)return;$('#now').textContent=fxNames[fxKind]+' · '+by($('#fxVoice').value)?.name;main.classList.add('playing');$('#fxStatus').textContent='正在试听 '+fxNames[fxKind];track(sound(ctx,b,master,{rate:1,pan:0,rev:false,echo:false,clean:false},ctx.currentTime));timer=setTimeout(()=>{if(g===token){stop('试听结束');$('#fxStatus').textContent='试听结束，试试其他效果。'}},b.duration*1000+80)}catch(e){if(g===token)status('变声处理失败：'+e.message)}finally{$('#fxPlay').disabled=false;fxRunning=false}
}
$('#fxPlay').onclick=fxPlay;
$('#fxRandom').onclick=()=>{const keys=Object.keys(fxNames).filter(k=>k!=='normal'&&k!==fxKind);chooseFx(keys[Math.floor(Math.random()*keys.length)]);$('#fxAmount').value=55+Math.round(Math.random()*40);$('#fxAmount').oninput({target:$('#fxAmount')});fxPlay()};
$('#fxExport').onclick=async()=>{const b=$('#fxExport');b.disabled=true;try{const buf=await renderFx();download(buf,'小唯-'+fxNames[fxKind]+'.wav');$('#fxStatus').textContent='变声 WAV 已导出'}catch(e){$('#fxStatus').textContent='导出失败：'+e.message}finally{b.disabled=false}};
$('[data-tab="changer"]').addEventListener('click',refreshFx);refreshFx();


const dogPatterns={
 call:[[1,0,0,0,0,0,0,0],[0,1,1,0,0,0,0,0],[0,0,0,0,1,1,1,0],[0,0,0,0,0,0,0,0]],
 answer:[[1,0,0,0,1,0,0,0],[0,0,1,0,0,0,1,0],[0,1,0,0,0,1,0,0],[0,0,0,1,0,0,0,1]],
 march:[[1,0,1,0,1,0,1,0],[0,1,0,0,0,1,0,0],[0,0,0,1,0,0,0,1],[0,0,0,0,0,0,0,0]]
};
root.querySelectorAll('[data-bark-pattern]').forEach(button=>button.onclick=()=>{pattern=dogPatterns[button.dataset.barkPattern].map(row=>row.slice());renderBeat();status('已换上预设节奏')});
$('#tripleBark').onclick=()=>barkPreview(4);
let dogRun=0,dogRound=0,dogPoints=0,dogTargets=[],dogTarget=null,dogOptions=[],dogReady=false,dogListening=false,dogStarted=0;
const dogEligible=()=>approved().filter(x=>x.original&&x.original>=2);
function dogJump(){const el=$('#dogAvatar');el.classList.remove('bounce');void el.offsetWidth;el.classList.add('bounce')}
function dogCancel(){dogRun++;dogReady=false;dogListening=false;dogTarget=null;$('#dogReplay').disabled=true;$('#dogNext').hidden=true;$('#dogChoices').replaceChildren();$('#dogStart').disabled=false;$('#dogStart').textContent='开始挑战';$('#dogRound').textContent='8 轮听力反应赛';$('#dogPrompt').textContent='准备接受小唯的指令了吗？';$('#dogFeedback').textContent='每轮答对得分，可逐个试听匿名选项。'}
function dogReadyButtons(ready){dogReady=ready;$$('#dogChoices button').forEach(b=>b.disabled=!ready);$('#dogReplay').disabled=dogListening||!dogTarget}
function dogBegin(){
 const list=shuffleList(dogEligible());if(list.length<4){$('#dogFeedback').textContent='至少需要四段原声';return}
 haltGame();stop();dogCancel();dogTargets=list.slice(0,8);dogPoints=0;dogRound=0;
 $('#dogScore').textContent='0 分';$('#dogStart').textContent='重新挑战';dogNewRound();
}
function dogNewRound(){
 const q=++dogRun;dogReady=false;dogListening=false;$('#dogNext').hidden=true;
 dogTarget=dogTargets[dogRound];if(!dogTarget){dogFinish();return}
 $('#dogRound').textContent='第 '+(dogRound+1)+' / '+dogTargets.length+' 轮';
 $('#dogPrompt').textContent='仔细听，在四个匿名声音中找到它！';$('#dogFeedback').textContent='原声播放结束后开始计时。';
 const distractors=shuffleList(dogEligible().filter(x=>x.id!==dogTarget.id)).slice(0,3);
 dogOptions=shuffleList([dogTarget,...distractors]);$('#dogChoices').innerHTML=dogOptions.map((x,i)=>'<div class="dog-option"><button class="dog-audition" data-dog-audition="'+x.id+'" disabled aria-label="试听声音 '+String.fromCharCode(65+i)+'">▶ 声音 '+String.fromCharCode(65+i)+'</button><button data-dog-answer="'+x.id+'" disabled>选择 '+String.fromCharCode(65+i)+'</button></div>').join('');
 dogListen(q);
}
async function dogListen(q=dogRun){
 if(dogListening||!dogTarget)return;dogListening=true;dogReadyButtons(false);haltGame();stop('听指令…');const g=++token;
 try{await unlock();const b=await getBuffer(dogTarget);if(q!==dogRun||g!==token)return;
 track(sound(ctx,b,master,{rate:1,pan:0,rev:false,echo:false,clean:false},ctx.currentTime));
 $('#now').textContent='听声猜台词';$('#dogPrompt').textContent='正在播放…';await wait(b.duration*1000+60);
 if(q!==dogRun||g!==token)return;dogListening=false;dogStarted=performance.now();dogReadyButtons(true);$('#dogPrompt').textContent='刚刚播放的是哪个声音？';$('#dogFeedback').textContent='逐个试听，选出相同的声音！';
 }catch(e){if(q===dogRun){dogListening=false;$('#dogReplay').disabled=false;$('#dogFeedback').textContent='原声加载失败，点击重听'}}
 finally{if(q===dogRun&&g!==token){dogListening=false;$('#dogReplay').disabled=false}}
}
function dogFinish(){
 dogReady=false;dogListening=false;dogTarget=null;$('#dogChoices').replaceChildren();$('#dogReplay').disabled=true;$('#dogNext').hidden=true;
 let title=dogPoints>=85?'汪汪满级驯犬师':dogPoints>=60?'小唯认证乖狗狗':'反应慢半拍的小狗';
 let best=0;try{best=Math.max(dogPoints,Number(localStorage.getItem('xw:dogBest')||0));localStorage.setItem('xw:dogBest',String(best))}catch{}
 $('#dogRound').textContent='挑战结束 · 最高 '+best+' 分';$('#dogPrompt').textContent=title;$('#dogFeedback').textContent='得分 '+dogPoints+' / 100，来再挑战一局吧。';dogJump();
}
$('#dogStart').onclick=dogBegin;
$('#dogReplay').onclick=()=>dogListen();
$('#dogNext').onclick=()=>{dogRound++;dogNewRound()};
$('#dogChoices').onclick=async e=>{
 const audition=e.target.closest('[data-dog-audition]');if(audition){if(!dogReady||dogListening)return;const q=dogRun;dogListening=true;dogReadyButtons(false);stop('试听匿名声音');const g=++token;try{await unlock();const clip=await getBuffer(by(audition.dataset.dogAudition));if(q!==dogRun||g!==token)return;track(sound(ctx,clip,master,{rate:1,pan:0,rev:false,echo:false,clean:false},ctx.currentTime));await wait(clip.duration*1000+40)}catch{}finally{if(q===dogRun){dogListening=false;dogReadyButtons(true)}}return}const b=e.target.closest('[data-dog-answer]');if(!b||!dogReady||!dogTarget)return;
 const q=dogRun,correct=b.dataset.dogAnswer===dogTarget.id,elapsed=performance.now()-dogStarted;
 dogReadyButtons(false);$('#dogReplay').disabled=true;
 const right=$('#dogChoices [data-dog-answer="'+dogTarget.id+'"]');right?.classList.add('right');if(!correct)b.classList.add('wrong');
 const base=Math.floor(100/dogTargets.length),bonus=dogRound===dogTargets.length-1?100-base*dogTargets.length:0;
 if(correct)dogPoints+=Math.max(1,base+bonus-(elapsed>2500?Math.min(4,Math.floor(elapsed/1800)):0));
 $('#dogScore').textContent=dogPoints+' 分';$('#dogPrompt').textContent=correct?'答对啦！汪汪！':'呜！正确答案：声音 '+String.fromCharCode(65+dogOptions.findIndex(x=>x.id===dogTarget.id));
 $('#dogFeedback').textContent=correct?'反应时间 '+(elapsed/1000).toFixed(1)+' 秒':'听清楚下一句再试！';
 $('#dogNext').hidden=false;$('#dogNext').textContent=dogRound+1===dogTargets.length?'查看成绩':'下一轮';dogJump();
 try{const audio=await getBark();if(q===dogRun&&activeTab==='fun'){track(barkHit(ctx,audio,master,correct?4:3,ctx.currentTime))}}catch{}
};
function refreshReply(){
 const s=$('#replyVoice'),old=s.value;s.innerHTML=approved().map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('');if(by(old))s.value=old;
}
async function replyMix(exportFile=false){
 const x=by($('#replyVoice').value);if(!x)return;
 haltGame();dogCancel();stop('准备汪汪对话…');const g=++token;$('#replyStatus').textContent='正在准备…';
 try{await unlock();const [v,b]=await Promise.all([getBuffer(x),getBark()]);if(g!==token)return;
 const dt=v.duration+.22,tail=b[4].duration;
 if(exportFile){const c=new OfflineAudioContext(1,Math.ceil((dt+tail+.12)*24000),24000);const gain=c.createGain();gain.gain.value=.83;gain.connect(c.destination);sound(c,v,gain,{rate:1,pan:0,rev:false,echo:false,clean:false},0);barkHit(c,b,gain,4,dt);download(await c.startRendering(),'小唯-汪汪接话.wav');$('#replyStatus').textContent='对话 WAV 已导出';return}
 let at=ctx.currentTime+.03;track(sound(ctx,v,master,{rate:1,pan:0,rev:false,echo:false,clean:false},at));track(barkHit(ctx,b,master,4,at+dt));$('#now').textContent=x.name+' → 汪汪汪！';main.classList.add('playing');$('#replyStatus').textContent='正在播放原声与真实犬吠';timer=setTimeout(()=>{if(g===token){stop('对话结束');$('#replyStatus').textContent='再换一句试试！'}},(dt+tail+.1)*1000);
 }catch(e){if(g===token)$('#replyStatus').textContent='音频加载失败，请重试'}
}
$('#replyPlay').onclick=()=>replyMix();
$('#replyRandom').onclick=()=>{const x=pickVoice();if(x){$('#replyVoice').value=x.id;replyMix()}};
$('#replyExport').onclick=()=>replyMix(true);
$$('[data-tab]').forEach(b=>b.addEventListener('click',()=>{dogCancel();if(b.dataset.tab==='fun')refreshReply()}));
refreshReply();

 const pause=()=>{haltGame();dogCancel();matchRound++;matchBusy=false;stop();if(ctx?.state==='running')ctx.suspend().catch(()=>{});};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
 window.addEventListener('pagehide',pause);
 return {pause};
}
