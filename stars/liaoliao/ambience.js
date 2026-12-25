// 主题环境音由浏览器实时合成。
(() => {
  const button = document.querySelector('#ambience');
  const root = document.documentElement;
  const scenes = {
    summer: {name:'晨风与鸟鸣', low:420, high:2300, period:6, gain:.085},
    sea: {name:'青叶微风', low:550, high:3350, period:5, gain:.048},
    sunset: {name:'暖灯晚风', low:320, high:1550, period:9, gain:.065},
    christmas: {name:'冬夜松林', low:180, high:1250, period:10, gain:.055},
    night: {name:'窗边细雨', low:480, high:6500, period:4, gain:.075}
  };
  let context, noise, current, enabled = false;

  // Eight-bar instrumental miniatures. Schedule by audio clock, not frame rate.
  const scores={
    night:{bpm:62,attack:.055,decay:3.9,timbre:[1,.16,.035],chords:[
      [45,52,59,60,64],[41,48,57,60,64],[48,55,59,62,64],[43,50,57,59,62],
      [45,52,55,60,64],[41,48,55,57,60],[38,45,53,57,60],[43,50,53,59,62]],
      melody:[[76,0,72,71],[69,0,67,0],[64,67,71,0],[69,67,0,0],[72,76,79,76],[72,0,69,67],[65,69,72,0],[71,0,67,0]]},
    sea:{bpm:82,attack:.018,decay:2,timbre:[1,.31,.11],chords:[
      [50,57,61,64,66],[47,54,57,62,66],[43,50,57,59,62],[45,52,57,61,64],
      [42,49,57,61,64],[47,54,57,62,66],[43,50,54,59,62],[45,52,55,59,64]],
      melody:[[69,73,76,0],[74,71,0,69],[67,69,71,74],[73,0,69,0],[66,69,73,76],[78,0,74,71],[69,67,0,71],[69,0,64,0]]},
    sunset:{bpm:71,attack:.12,decay:4.2,timbre:[1,.09,.095],chords:[
      [41,48,52,57,60],[40,47,55,59,62],[38,45,53,57,60],[48,55,59,62,64],
      [41,48,52,57,60],[43,50,53,57,62],[45,52,55,60,64],[48,55,58,60,64]],
      melody:[[69,0,72,76],[74,71,67,0],[65,0,69,72],[67,64,0,0],[69,72,76,79],[77,74,0,69],[72,71,69,0],[67,0,64,0]]}
  };
  function score(key,bus){
    const ctx=context, s=scores[key]||scores.sea, beat=60/s.bpm;
    const echo=ctx.createDelay(),wet=ctx.createGain();
    echo.delayTime.value=beat*.75;wet.gain.value=.16;echo.connect(wet).connect(bus);
    let bar=0,at=ctx.currentTime+.08;
    function note(n,t,level,length){
      if(!n)return;
      const env=ctx.createGain(),pan=ctx.createStereoPanner();
      pan.pan.value=n>65?.18:-.15;
      env.connect(pan);pan.connect(bus);pan.connect(echo);
      env.gain.setValueAtTime(0,t);
      env.gain.linearRampToValueAtTime(level,t+s.attack);
      env.gain.exponentialRampToValueAtTime(.00005,t+length);
      s.timbre.forEach((v,h)=>{
        const osc=ctx.createOscillator(),gain=ctx.createGain();
        osc.frequency.value=440*2**((n-69)/12)*(h+1);
        gain.gain.value=v;osc.connect(gain).connect(env);
        osc.start(t);osc.stop(t+length+.02);
      });
    }
    function phrase(){
      if(at<ctx.currentTime)at=ctx.currentTime+.03;
      while(at<ctx.currentTime+1.2){
        const i=bar%8,c=s.chords[i],m=s.melody[i];
        note(c[0],at,.084,beat*4.8);
        const order=key==='sea'?[1,2,4,3,2,1,3]:key==='night'?[1,2,4,3]:[1,3,2,4];
        order.forEach((j,k)=>note(c[j],at+beat*(key==='sea'?(k+1)/2:k*.84+.15),.039,s.decay));
        m.forEach((n,k)=>{if(bar%16<8||k!==1)note(n,at+beat*[0,1.5,2,3][k],.061,s.decay)});
        at+=beat*4;bar++;
      }
    }
    phrase();const interval=setInterval(()=>{if(document.hidden)return;phrase()},500);
    return ()=>clearInterval(interval);
  }
  function createScene(key) {
    const cfg = scenes[key];
    const ctx = context;
    const start = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.value = 0;
    bus.gain.linearRampToValueAtTime(1, start + 1.4);
    bus.connect(master);
    const sources = [];
    const endScore=score(key,bus);
    // Two overlapping filtered noise layers, moving at different speeds.
    for (let i = 0; i < 2; i++) {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = i ? 'bandpass' : 'lowpass';
      filter.frequency.value = i ? cfg.high : cfg.low;
      filter.Q.value = .85;
      const volume = ctx.createGain();
      const strength = cfg.gain * .32 * (i ? .38 : 1);
      volume.gain.value = strength;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = (i ? 1 : .78)/cfg.period;
      const depth = ctx.createGain();
      depth.gain.value = strength * (key === 'night' ? .12 : .73);
      lfo.connect(depth).connect(volume.gain);
      source.connect(filter).connect(volume).connect(bus);
      source.start(start, i*3);
      lfo.start(start);
      sources.push(source,lfo);
    }
    return () => {
      endScore();
      const t = ctx.currentTime;
      bus.gain.cancelScheduledValues(t);
      bus.gain.setValueAtTime(Math.min(1, (t-start)/1.4), t);
      bus.gain.linearRampToValueAtTime(0, t+.75);
      sources.forEach(source => source.stop(t+.8));
      sources[0].onended = () => bus.disconnect();
    };
  }

  function refresh() {
    current?.();
    current = enabled ? createScene(root.dataset.theme) : null;
    syncMusic();
  }
  function initScene(){
    if(context)return;
    context=new AudioContext();
    master=context.createGain();master.gain.value=volume;master.connect(context.destination);
    noise=context.createBuffer(1,context.sampleRate*8,context.sampleRate);
    const data=noise.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  }
  let auto=true;
  try{auto=localStorage.getItem('ll-score')!=='off'}catch{}
  function startScene(){
    try{
      initScene();
      if(context.state!=='running')context.resume().catch(()=>{});
      if(!enabled){enabled=true;refresh()}
    }catch{enabled=false;syncMusic()}
  }
  function toggleScene(){
    auto=!enabled;
    try{localStorage.setItem('ll-score',auto?'on':'off')}catch{}
    if(auto)startScene();
    else{enabled=false;refresh()}
  }
  function unlock(){
    if(enabled&&context?.state==='suspended')context.resume().catch(()=>{});
  }
  for(const event of ['pointerdown','touchend','keydown','click'])document.addEventListener(event,unlock,true);
  new MutationObserver(refresh).observe(root, {attributes:true,attributeFilter:['data-theme']});
  const menu=document.createElement('section');
  let master, volume=.55, resumeScene=false;
  try{
    const saved=Number(localStorage.getItem('ll-volume')??.55);
    if(saved>=0&&saved<=1)volume=saved;
  }catch{}
  const paths={
    close:'M6 6l12 12M18 6L6 18',
    sound:'M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q6 6 0 12',
    rain:'M7 14a4 4 0 0 1 0-8 5 5 0 0 1 10 1 3.5 3.5 0 0 1 0 7M10 13l-2 5m6-5-3 8m6-5-1 3',
    wind:'M3 8h11a3 3 0 1 0-3-3M2 12h17a2 2 0 1 0-2-2M4 16h9a3 3 0 1 1-3 3'
  };
  const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[k]}"/></svg>`;
  const ctrl=(k,name)=>`<button data-key="${k}" aria-label="${name}" title="${name}">${icon(k)}</button>`;
  menu.id='radio94';menu.hidden=true;menu.setAttribute('aria-label','环境音');
  menu.innerHTML=`<div class="rHead"><b>环境音</b><i></i>✦ ${ctrl('close','关闭')}</div>
  <div class="rScore"><img loading="lazy" decoding="async" alt=""><div><small>浮 光</small><b></b><div class="rBars">${Array.from({length:32},(_,i)=>`<i style="height:${6+Math.round(16*Math.sin(i*.23)**2)}px;animation-delay:-${i*.09}s"></i>`).join("")}</div></div></div>
  <div class="rTools">${icon('sound')}<label for="sceneVolume">音量</label><input id="sceneVolume" type="range" min="0" max="100" value="${Math.round(volume*100)}"></div>
  <button class="rScene" data-key="scene"></button>`;
  document.body.append(menu);
  const $=s=>menu.querySelector(s), scene=$('.rScene'), vol=$('#sceneVolume');
  button.insertAdjacentHTML('beforeend','<label>环境音</label>');
  button.setAttribute('aria-controls',menu.id);button.setAttribute('aria-label','环境音');
  function show(open){
    menu.hidden=!open;button.setAttribute('aria-expanded',open);
    if(open)position();
  }
  function position(){
    const rect=button.getBoundingClientRect();
    menu.style.setProperty('--right',Math.max(16,innerWidth-rect.right-115)+'px');
    menu.style.setProperty('--top',(rect.bottom+12)+'px');
  }
  show(false);
  button.onclick=()=>show(menu.hidden);
  window.addEventListener('resize',position);
  document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!button.contains(e.target))show(false)});
  document.addEventListener('keydown',e=>{if(!menu.hidden&&e.key==='Escape'){show(false);button.focus()}});
  window.addEventListener('hashchange',()=>show(false));
  function syncMusic(){
    const theme=root.dataset.theme;
    button.setAttribute('aria-pressed',enabled);
    scene.setAttribute('aria-pressed',enabled);
    menu.classList.toggle('scoring',enabled);
    $('.rScore img').src='/stars/liaoliao/assets/'+({night:'photo-night-1',sea:'photo-noon-1',sunset:'hero-night'}[theme]||'photo-night-1')+'-640.webp';
    $('.rScore b').textContent=scenes[theme].name;
    scene.innerHTML=icon(theme==='night'?'rain':'wind')+'氛围音乐<i></i>';
  }
  vol.oninput=()=>{
    volume=vol.value/100;
    if(master)master.gain.value=volume;
    vol.style.setProperty('--vol',vol.value+'%');
    try{localStorage.setItem('ll-volume',volume)}catch{}
  };
  $('[data-key="close"]').onclick=()=>{show(false);button.focus()};
  scene.onclick=()=>{
    resumeScene=false;
    document.dispatchEvent(new Event('closevoice87'));
    toggleScene();
  };
  document.addEventListener('voice87',e=>{
    if(e.detail&&enabled){
      resumeScene=true;
      enabled=false;
      refresh();
    }else if(!e.detail&&resumeScene){
      resumeScene=false;
      startScene();
    }
  });
  vol.style.setProperty('--vol',vol.value+'%');
  syncMusic();
  if(auto)startScene();
})();
