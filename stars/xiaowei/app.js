(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const page = $('#page'), menu = $('#menu'), toggle = $('#toggle'), viewer = $('#viewer');
  const version = new URL(document.currentScript.src).searchParams.get('v') || 'dev';
  const cssVersion=new URL(document.querySelector('link[href*="/stars/xiaowei/style.css"]').href).searchParams.get('v')||'dev';
  let voiceHost, voiceController, voiceLoading;
  function mountVoiceView(){
    const target=page.querySelector('[data-voice-host]');
    if(!target)return;
    if(!voiceHost)voiceHost=document.createElement('div');
    target.append(voiceHost);
    if(!voiceLoading && !voiceController){
      const label=document.createElement('p');label.textContent='声音工坊加载中…';target.prepend(label);
      voiceHost.dataset.theme=window.XiaoweiTheme?.getResolved()||'light';
      voiceLoading=import('/stars/xiaowei/voice/module.js?v='+encodeURIComponent(version)).then(m=>{voiceController=m.mountVoice(voiceHost,cssVersion);label.remove();}).catch(()=>{label.textContent='声音工坊加载失败，请重新打开。';voiceHost=null;}).finally(()=>{voiceLoading=null;});
    } else if (voiceHost) {
      voiceHost.dataset.theme=window.XiaoweiTheme?.getResolved()||'light';
    }
  }
  let library = window.XiaoweiContent||{original_notes:[],original_clips:[],photos:[],dances:[]}, modules = window.NiuniuStarModules;
  const asset = name => '/stars/xiaowei/assets/' + name;
  const pad = n => String(n).padStart(2,'0');
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const rawSafe = url => typeof url==='string' && /^(https:\/\/|\/(?![\/\\]))/.test(url) ? url : '';
  const safe = url => rawSafe(url) ? esc(url) : '';
  const ext = 'target="_blank" rel="noopener noreferrer"';
  const pages = {
    home:['首页','Home',home], archive:['简介','Profile',profile], clips:['切片','Video',video],
    gallery:['图集','Gallery',gallery], dance:['舞蹈','Dance',dance], cards:['抽小卡','Photo Cards',()=>'' ],
    cheer:['应援现场','Cheer',()=>'' ], club:['豆奶小屋','Club',()=>'' ],
    wall:['应援墙','Fan Letters',()=>'' ], voice:['声音工坊','Voice Workshop',()=>'<div data-voice-host></div>'], submit:['投稿','Submit',submit]
  };
  const data = {star:{name:'小唯'},notes:library.original_notes,clips:library.original_clips};
  const ui = {submitKind:'clip'};
  let contentJob, moduleJob, moduleBound=false;
  function lazyScript(meta){
    return new Promise((resolve,reject)=>{
      const url=document.querySelector('meta[name="'+meta+'"]')?.content;
      if(!url){reject(Error('缺少功能资源'));return}
      const script=document.createElement('script');script.src=url;script.async=true;
      let timeout=setTimeout(()=>{script.remove();reject(Error('功能资源加载超时'))},10000);
      script.onload=()=>{clearTimeout(timeout);resolve()};script.onerror=()=>{clearTimeout(timeout);script.remove();reject(Error('功能资源无法加载'))};document.head.append(script);
    });
  }
  function ensureContent(){
    if(window.XiaoweiContent){library=window.XiaoweiContent;return Promise.resolve()}
    if(!contentJob)contentJob=lazyScript('xw-content-src').then(()=>{
      library=window.XiaoweiContent;
      if(!library)throw Error('本地内容加载失败');
      if(!data.clips?.length)data.clips=library.original_clips||[];
      if(!data.notes?.length)data.notes=library.original_notes||[];
      if(route==='home')window.XiaoweiRabbitStage?.updateDynamic(rabbitCtx());
    }).catch(e=>{contentJob=null;throw e});
    return contentJob;
  }
  function ensureModules(){
    if(moduleBound)return Promise.resolve();
    if(!moduleJob)moduleJob=(window.NiuniuStarModules?Promise.resolve():lazyScript('xw-module-src')).then(()=>{
      modules=window.NiuniuStarModules;if(!modules)throw Error('投稿模块加载失败');
      modules.bindInteractions({root:page,slug:'xiaowei',getData:()=>data,ui,rerender:render,toast,openLightbox:()=>{}});moduleBound=true;
    }).catch(e=>{moduleJob=null;throw e});
    return moduleJob;
  }
  // First image is the portrait crop. Extra panels load only on landscape screens.
  const spreads = [
    ['frame-5.webp','frame-1.webp'],
    ['look-35.webp','look-37.webp','look-36.webp'],
    ['frame-6.webp','silk.jpg'],
    ['look-12.webp','look-15.webp','look-13.webp']
  ];
  const landscape = matchMedia('(min-aspect-ratio: 6/5)');
  const frames = [5,1,3,6,8].map(id=>asset('frame-'+id+'.webp'));
  // Pre-sampled bottom-edge gradients for the 4 fixed hero spreads (desktop / mobile),
  // avoiding per-slide canvas drawImage + getImageData GPU-to-CPU readback stalls.
  const creditTails = [
    ['#42362c','#9a837a 0%, #8c6f50 12%, #2a2423 25%, #3d2c1b 38%, #644d30 50%, #191312 62%, #130e0f 75%, #372a20 88%, #323c4b 100%','#201819','#221c1f 0%, #231b1e 12%, #1c1618 25%, #1e181a 38%, #1e191b 50%, #1f181b 62%, #120c0e 75%, #1b1213 88%, #4a3522 100%'],
    ['#0b070c','#0e070d 0%, #0c080d 12%, #0b080c 25%, #09060d 38%, #0a070c 50%, #0d080d 62%, #09060a 75%, #0a070a 88%, #0b070b 100%','#110b10','#100b11 0%, #100b10 12%, #110b10 25%, #110b10 38%, #110b10 50%, #120c10 62%, #110b10 75%, #130c11 88%, #110b10 100%'],
    ['#3b4347','#3a3f42 0%, #3a4547 12%, #6a7f81 25%, #4d4c4a 38%, #303233 50%, #303d44 62%, #30383d 75%, #282b32 88%, #2e343d 100%','#39383b','#2d2f33 0%, #202126 12%, #303234 25%, #535658 38%, #464a4e 50%, #4d4e4f 62%, #363336 75%, #282122 88%, #282326 100%'],
    ['#494544','#5e5654 0%, #322f30 12%, #322f30 25%, #908981 38%, #5f5b58 50%, #64605f 62%, #373434 75%, #292729 88%, #1e1b1c 100%','#413a3a','#4b4443 0%, #4a4140 12%, #493e3b 25%, #373031 38%, #352f30 50%, #3b3536 62%, #474142 75%, #474142 88%, #3b3436 100%']
  ];
  const heroSizes = (s, i) => {
    const two = spreads[s].length === 2;
    const vw = two ? (i ? 48 : 52) : (i ? 32 : 35);
    const vh = s === 3 ? 56 : 74;
    return '(min-aspect-ratio: 6/5) max(' + vw + 'vw, ' + vh + 'vh), max(100vw, 74vh)';
  };
  let revision=0,returnPhoto=null,lastTailKey='',warmSpreadHandle=0,warmSpreadIdle=false;
  const warmedSpreads=new Map();
  function cancelWarmSpread(){
    if(!warmSpreadHandle)return;
    if(warmSpreadIdle&&window.cancelIdleCallback)cancelIdleCallback(warmSpreadHandle);
    else clearTimeout(warmSpreadHandle);
    warmSpreadHandle=0;warmSpreadIdle=false;
  }
  function warmNextSpread(fromSlide){
    cancelWarmSpread();
    if(route!=='home'||paused||readingCredit||document.hidden)return;
    if(navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType||''))return;
    const next=(fromSlide+1)%spreads.length, desktop=landscape.matches;
    const key=next+(desktop?':d':':m');
    if(warmedSpreads.has(key))return;
    const run=()=>{
      warmSpreadHandle=0;warmSpreadIdle=false;
      if(route!=='home'||document.hidden||warmedSpreads.has(key))return;
      const preloads=spreads[next].slice(0,desktop?3:1).map((file,i)=>{
        const img=new Image();
        if(window.XiaoweiPhotoQuality)window.XiaoweiPhotoQuality.hero(img,asset(file),heroSizes(next,i),'low');
        else{img.fetchPriority='low';img.decoding='async';img.src=asset(file);}
        return img;
      });
      warmedSpreads.set(key,preloads);
    };
    if(window.requestIdleCallback){warmSpreadIdle=true;warmSpreadHandle=requestIdleCallback(run,{timeout:1800});}
    else{warmSpreadIdle=false;warmSpreadHandle=setTimeout(run,900);}
  }
  function paintCreditTail(index=slide){
    const echo=$('.credit-echo');
    if(!echo)return;
    const desktop=landscape.matches;
    const key=index+(desktop?':d':':m');
    if(key===lastTailKey&&echo.children.length)return;
    lastTailKey=key;
    const entry=creditTails[index]||creditTails[0];
    const base=desktop?entry[0]:entry[2], stops=desktop?entry[1]:entry[3];
    const tail=document.createElement('div');
    tail.className='credit-tail';
    tail.setAttribute('aria-hidden','true');
    tail.style.background='linear-gradient(to bottom, transparent 0%, '+base+' 78%, '+base+' 100%), linear-gradient(to right, '+stops+')';
    echo.style.backgroundColor=base;
    echo.append(tail);
    while(echo.children.length>2)echo.firstChild.remove();
  }
  let painting=false;
  function paintSpread(){
    const desktop=landscape.matches;
    const holder=$('#photos');
    if(!holder)return;
    const boot=holder.querySelector('.boot-frame');
    if(boot&&slide===0){boot.classList.remove('boot-frame');painting=false;
      paintCreditTail(0);
      const ready=()=>{if(!boot.isConnected)return;schedule();warmNextSpread(0);};
      const visible=[...boot.querySelectorAll('img')].filter(img=>img.getBoundingClientRect().width>0);
      Promise.allSettled(visible.map(img=>img.decode())).then(ready);return}
    painting=true;clearTimeout(timer);cancelWarmSpread();
    const id=++revision;
    const current=slide;
    const layer=document.createElement('div');
    layer.className='frame f'+current;
    const images=spreads[current].slice(0,desktop?3:1).map((file,i)=>{
      const img=new Image();
      img.alt=i===0?'小唯写真':'';
      if(window.XiaoweiPhotoQuality)window.XiaoweiPhotoQuality.hero(img,asset(file),heroSizes(current,i));
      else img.src=asset(file);
      return img;
    });
    const cold=!holder.children.length;
    if(cold){
      layer.style.animation='none';
      layer.append(...images);
      holder.append(layer);
      paintCreditTail(current);
    }
    const decodeOne=async(img,i)=>{
      try{await img.decode()}catch{
        if(id!==revision||img.naturalWidth)return;
        img.removeAttribute('srcset');img.removeAttribute('sizes');
        img.src=asset(spreads[current][i]);
        try{await img.decode()}catch{}
      }
    };
    (async()=>{
      for(let i=0;i<images.length;i++){
        if(id!==revision||!holder.isConnected)return;
        await decodeOne(images[i],i);
        if(i+1<images.length&&id===revision)await new Promise(r=>requestAnimationFrame(r));
      }
      if(id!==revision||!holder.isConnected)return;
      painting=false;schedule();
      if(cold){
        warmNextSpread(current);
        return;
      }
      const ready=images.filter(img=>img.naturalWidth);
      if(!ready.length)return;
      layer.append(...ready);
      holder.append(layer);
      while(holder.children.length>2)holder.firstChild.remove();
      const old=layer.previousElementSibling;
      if(old)setTimeout(()=>{if(layer.isConnected)old.remove()},850);
      paintCreditTail(current);
      warmNextSpread(current);
    })();
  }
  landscape.addEventListener('change',()=>{if(route==='home')paintSpread()});
  const series = (key,n) => Array.from({length:n},(_,i)=>asset(key+'-'+pad(i+1)+'.webp'));
  const looks = series('look',49), cats = series('cat',10);
  const classic = [8,2,1,3,5,9,13,10,4,6].map(id=>asset('wei-'+pad(id)+'.webp'));
  let liveConnection='pending';
  let route, timer, toastTimer, slide=0, paused=false, album=0, sheet=0, track=0, featured=0;
  let pictures=[], photo=0, loaded=false, readingCredit=false;
  const pictureVariants=new Map();
  function toast(text){
    const out=$('output');
    out.textContent=text;
    out.hidden=false;
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>out.hidden=true,3200);
  }
  const items=$('#items'), sound=$('#sound'), themeToggle=$('#themeToggle'), memberBtn=$('#memberBtn'), memberLogout=$('#memberLogout'), headerMemberBtn=$('#headerMemberBtn');
  const icons={
    home:'M3 10 12 3l9 7v10H15v-7H9v7H3Z',
    archive:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0',
    clips:'M3 5h18v14H3ZM10 9l5 3-5 3Z',
    gallery:'M3 4h18v16H3ZM3 17l6-6 5 5 3-3 4 4M16 8a1 1 0 1 0 0 .1',
    dance:'M9 17V5l11-2v12M9 9l11-2M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    cards:'M8 5h13v16H8ZM5 17 2 4l12-2M12 12h5m-2.5-2.5v5',
    cheer:'M12 3 14 8 20 9 16 13 17 19 12 16 7 19 8 13 4 9 10 8Z M12 16V22',
    club:'M3 11 12 3l9 8v10H3Z M9 21v-7h6v7',
    wall:'M12 21 4 13C-3 5 7 0 12 7 17 0 27 5 20 13Z',
    voice:'M9 18V5l11-2v12M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    submit:'M2 10 22 2l-8 20-3-9ZM11 13 22 2'
  };
  const icon=path=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
  items.innerHTML=Object.entries(pages).map(([id,[label]])=>
    `<a href="#/${id}">${icon(icons[id])}<span>${label}</span></a>`).join('');
  const links=[...items.children];
  let audio, enabled=true, selected=-1, lastPop=-Infinity;
  try{enabled=localStorage.getItem('xw.menuSound')!=='off'}catch{}
  function updateSound(){
    sound.setAttribute('aria-pressed',enabled);
    sound.title=enabled?'关闭气泡音':'打开气泡音';
    sound.innerHTML=icon('M3 9h4l5-5v16l-5-5H3Z'+(enabled?'M16 8q4 4 0 8M19 5q7 7 0 14':'M16 9l6 6m0-6-6 6'));
  }
  function unlockSound(){
    if(!enabled || !window.AudioContext)return;
    try{
      audio??=new AudioContext();
      if(audio.state==='suspended')audio.resume().catch(()=>{});
    }catch{sound.hidden=true}
  }
  function bubble(){
    if(!enabled || audio?.state!=='running'||audio.currentTime-lastPop<.085)return;
    const t=lastPop=audio.currentTime;
    const wave=audio.createOscillator(), gain=audio.createGain();
    wave.frequency.setValueAtTime(435+selected*15,t);
    wave.frequency.exponentialRampToValueAtTime(870+selected*25,t+.075);
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(.035,t+.008);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.115);
    wave.connect(gain).connect(audio.destination);
    wave.start(t);wave.stop(t+.12);
  }
  updateSound();
  sound.onclick=()=>{
    enabled=!enabled;
    try{localStorage.setItem('xw.menuSound',enabled?'on':'off')}catch{}
    updateSound();unlockSound();bubble();
  };
  const themeIcons={
    auto:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 2.5v13a6.5 6.5 0 0 1 0-13Z',
    light:'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM12 2v2.2M12 19.8V22M4.93 4.93l1.56 1.56M17.51 17.51l1.56 1.56M2 12h2.2M19.8 12H22M4.93 19.07l1.56-1.56M17.51 6.49l1.56-1.56',
    dark:'M20 14.5A8.2 8.2 0 1 1 9.5 4a6.6 6.6 0 0 0 10.5 10.5Z'
  };
  const themeShort={auto:'主题·自动',light:'主题·白兔',dark:'主题·黑兔'};
  function updateThemeToggle(){
    const api=window.XiaoweiTheme;
    const pref=api?.getPref()||'auto';
    const resolved=api?.getResolved()||'light';
    if(voiceHost)voiceHost.dataset.theme=resolved;
    if(!themeToggle)return;
    const desc=api?api.labelFor(pref,resolved):themeShort[pref];
    themeToggle.dataset.pref=pref;
    themeToggle.dataset.resolved=resolved;
    themeToggle.title='外观：'+desc+'（点击切换）';
    themeToggle.setAttribute('aria-label','切换外观，当前：'+desc);
    themeToggle.innerHTML=`${icon(themeIcons[pref]||themeIcons.auto)}<span>${themeShort[pref]||'自动'}</span>`;
  }
  updateThemeToggle();
  if(themeToggle){
    themeToggle.onclick=()=>{
      const api=window.XiaoweiTheme;
      if(!api)return;
      const state=api.cycle();
      unlockSound();bubble();
      toast('外观：'+api.labelFor(state.pref,state.resolved));
    };
  }
  window.addEventListener('xw:themechange',updateThemeToggle);
  let navigationId=0, activeFrame=null, pendingFrame=null, transition=null;
  let memberSnapshot={logged_in:false,member:null};
  function memberDisplayName(m){return String(m?.display_name||m?.huya_nick||m?.username||'水友').trim()||'水友';}
  function memberPayload(){
    return {
      type:'xiaowei:member',
      logged_in:Boolean(memberSnapshot.logged_in&&memberSnapshot.member?.id),
      member:memberSnapshot.logged_in&&memberSnapshot.member?.id?{id:Number(memberSnapshot.member.id),name:memberDisplayName(memberSnapshot.member)}:null
    };
  }
  function broadcastMember(target){
    const msg=memberPayload();
    if(target){try{target.postMessage(msg,location.origin)}catch{}return;}
    for(const win of [activeFrame?.contentWindow,pendingFrame?.frame?.contentWindow]){
      if(win)try{win.postMessage(msg,location.origin)}catch{}
    }
  }
  function openMemberLogin(){
    if(!menu.hidden)openMenu(false);
    if(window.NNMemberUI)window.NNMemberUI.openModal('login');
    else toast('登录组件暂不可用，请刷新重试');
  }
  function renderSubmitMemberTipHtml(){
    const logged=Boolean(memberSnapshot.logged_in&&memberSnapshot.member?.id);
    if(logged){
      const name=memberDisplayName(memberSnapshot.member);
      return `<div class="xwr-member-copy"><strong>☁ 已登录：${esc(name)}</strong><span>投稿将自动关联当前会员身份，绑定虎牙后展示认证署名并享更高切片额度。</span></div>`;
    }
    return `<div class="xwr-member-copy"><strong>游客投稿模式</strong><span>未登录也可直接投稿；登录并绑定虎牙后，可展示认证署名并获得更高切片投稿额度。</span></div><button type="button" class="xwr-member-btn" data-open-login>登录账号</button>`;
  }
  function updateSubmitMemberTip(){
    const el=$('#submitMemberTip');
    if(!el)return;
    const logged=Boolean(memberSnapshot.logged_in&&memberSnapshot.member?.id);
    el.dataset.state=logged?'logged':'guest';
    el.innerHTML=renderSubmitMemberTipHtml();
  }
  function updateMemberUi(detail){
    memberSnapshot={logged_in:Boolean(detail?.logged_in),member:detail?.member||null};
    const logged=Boolean(memberSnapshot.logged_in&&memberSnapshot.member?.id);
    const label=logged?memberDisplayName(memberSnapshot.member):'水友登录 · 云存档';
    if(memberBtn){
      memberBtn.classList.toggle('is-logged',logged);
      memberBtn.title=logged?'当前账号：'+label+'（云存档已开启）':'登录牛牛宇宙水友账号，跨设备同步小卡与签到';
      memberBtn.innerHTML=`${icon('M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0')}<span>${esc(label)}</span>`;
      if(memberLogout)memberLogout.hidden=!logged;
    }
    if(headerMemberBtn){
      headerMemberBtn.classList.toggle('is-logged',logged);
      headerMemberBtn.title=logged?'已登录：'+label+'（云存档已开启，可在菜单退出）':'登录水友账号，云端同步小卡、签到与认证徽章';
      headerMemberBtn.setAttribute('aria-label',logged?'已登录：'+label+'，云存档已开启':'登录水友账号，开启云端同步');
      headerMemberBtn.innerHTML=logged
        ?`${icon('M17.5 19H9a5 5 0 0 1-.8-9.94A6 6 0 0 1 19.6 10.5 4.2 4.2 0 0 1 17.5 19Z')}<span class="xwr-hm-name">${esc(label)}</span>`
        :`${icon('M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0')}<span class="xwr-hm-full">登录 · 云存档</span><span class="xwr-hm-short">登录</span>`;
    }
    if(route==='home')window.XiaoweiRabbitStage?.updateMember?.(rabbitCtx());
    if(route==='submit')updateSubmitMemberTip();
    broadcastMember();
  }
  updateMemberUi(memberSnapshot);
  const handleMemberTrigger=()=>{
    if(memberSnapshot.logged_in&&memberSnapshot.member?.id){
      if(!menu.hidden)openMenu(false);
      toast('已登录：'+memberDisplayName(memberSnapshot.member)+'（云存档同步中 · 菜单可退出）');
    }else{
      openMemberLogin();
    }
  };
  if(memberBtn)memberBtn.onclick=handleMemberTrigger;
  if(headerMemberBtn)headerMemberBtn.onclick=handleMemberTrigger;
  if(memberLogout){
    memberLogout.onclick=async()=>{
      if(!menu.hidden)openMenu(false);
      memberLogout.disabled=true;
      let ok=false;
      try{
        const r=await fetch('/api/member/logout',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'});
        ok=r.ok;
      }catch{}
      finally{
        memberLogout.disabled=false;
        if(window.NNMemberUI)await window.NNMemberUI.refresh();
        else if(ok)updateMemberUi({logged_in:false,member:null});
        toast(ok?'已退出登录，切回本机存档':'退出登录失败，请稍后重试');
      }
    };
  }
  window.addEventListener('nn-member-change',e=>updateMemberUi(e.detail));
  if(window.NNMemberUI)window.NNMemberUI.init();
  const liquid=menu.querySelector('.liquid-bubble');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let settle,lastScroll=0,lastTick=performance.now(),lastWheel=-Infinity,programmed=false;
  const total=links.length;
  const limit=i=>Math.max(0,Math.min(total-1,i));
  function rowHeight(){return links[0].offsetHeight;}
  function maxScroll(){return Math.max(0,items.scrollHeight-items.clientHeight);}
  function positionBubble(){
    const link=links[selected];
    if(!link)return;
    liquid.style.setProperty('--bubble-y',(link.offsetTop+rowHeight()/2-items.scrollTop)+'px');
  }
  function select(i,play=true){
    i=limit(i);
    if(selected===i){positionBubble();return;}
    const dir=i>selected?1:-1;
    selected=i;
    links.forEach((link,n)=>link.classList.toggle('selected',n===i));
    const shapes=['24px 30px 22px 23px / 23px 24px 22px 24px','18px 29px 25px 25px / 21px 25px 19px 24px','25px 20px 27px 21px / 25px 21px 24px 20px','22px 28px 21px 29px / 20px 25px 21px 24px'];
    liquid.style.setProperty('--blob-radius',shapes[i%shapes.length]);
    liquid.style.setProperty('--lean',dir*.9+'deg');
    positionBubble();
    if(play)bubble();
  }
  function moveTo(i,behavior='smooth'){
    i=limit(i);
    programmed=true;
    select(i,behavior!=='instant');
    items.scrollTo({top:total>1?maxScroll()*i/(total-1):0,behavior:reduce.matches?'instant':behavior});
    if(behavior==='instant'){programmed=false;positionBubble();}
    else {clearTimeout(settle);settle=setTimeout(()=>{programmed=false;positionBubble();},240);}
  }
  items.addEventListener('scroll',()=>{
    const now=performance.now(),delta=items.scrollTop-lastScroll;
    const speed=Math.min(1,Math.abs(delta)/Math.max(1,now-lastTick));
    if(!reduce.matches){
      liquid.style.setProperty('--stretch',1+speed*.20);
      liquid.style.setProperty('--squeeze',1-speed*.05);
      liquid.style.setProperty('--lean',Math.sign(delta)*speed*2+'deg');
    }
    if(!programmed&&maxScroll()>0)select(Math.round(items.scrollTop/maxScroll()*(total-1)));
    else positionBubble();
    lastScroll=items.scrollTop;lastTick=now;
    clearTimeout(settle);
    settle=setTimeout(()=>{
      programmed=false;
      liquid.style.setProperty('--stretch',1);
      liquid.style.setProperty('--squeeze',1);
      liquid.style.setProperty('--lean','0deg');
      positionBubble();
    },140);
  },{passive:true});
  let wheelRest=0;
  items.addEventListener('wheel',e=>{
    if(e.ctrlKey||!e.deltaY)return;
    e.preventDefault();
    const now=performance.now();
    const delta=e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?items.clientHeight:1);
    if(now-lastWheel>170 || wheelRest*delta<0)wheelRest=0;
    lastWheel=now;
    const amount=Math.abs(delta);
    let steps;
    if(amount>=80){
      steps=Math.sign(delta)*(amount>=190?2:1);
      wheelRest=0;
    }else{
      wheelRest+=delta;
      steps=Math.trunc(wheelRest/100);
      if(!steps)return;
      wheelRest-=steps*100;
    }
    const next=limit(selected+steps);
    if(next===selected)return;
    programmed=true;
    select(next);
    items.scrollTo({top:maxScroll()*next/(total-1),behavior:reduce.matches?'instant':'smooth'});
    positionBubble();
    clearTimeout(settle);
    settle=setTimeout(()=>{programmed=false;positionBubble()},90);
  },{passive:false});
  items.addEventListener('touchstart',()=>{programmed=false},{passive:true});
  menu.addEventListener('wheel',e=>{if(menuMode==='pinned'&&!items.contains(e.target))e.preventDefault();},{passive:false});
  window.addEventListener('wheel',e=>{if(!menu.hidden&&menuMode==='pinned'&&!items.contains(e.target))e.preventDefault();},{passive:false});
  links.forEach((link,i)=>{
    link.addEventListener('focus',()=>{if(i!==selected)moveTo(i,'smooth')});
    link.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&i!==selected)select(i,false)});
  });
  function move(dir){
    const i=limit(selected+dir);
    if(i===selected)return;
    links[i].focus({preventScroll:true});
    moveTo(i);
  }
  menu.onkeydown=e=>{
    if(e.key==='Enter'&&items.contains(e.target)){e.preventDefault();links[selected].click();return;}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();move(e.key==='ArrowDown'?1:-1);
    }
  };
  let menuMode='closed', hoverCloseTimer=0, hoverOpenedAt=0, suppressHoverToggle=false;
  const canHover=matchMedia('(hover: hover) and (pointer: fine)');
  const clearHoverTimer=()=>{clearTimeout(hoverCloseTimer);hoverCloseTimer=0;};
  function openMenu(on,mode='pinned'){
    clearHoverTimer();
    if(!on){
      const wasPinned=menuMode==='pinned';
      menuMode='closed';
      menu.hidden=true;
      document.body.classList.remove('opened','menu-hover');
      document.documentElement.classList.remove('xw-scroll-locked');
      page.inert=page.hasAttribute('aria-busy');
      if(activeFrame)activeFrame.inert=page.inert;
      $('.site-credit').inert=false;
      $('aside').inert=false;
      toggle.setAttribute('aria-expanded','false');
      toggle.setAttribute('aria-label','打开菜单');
      if(wasPinned&&menu.contains(document.activeElement))toggle.focus({preventScroll:true});
      schedule();
      return;
    }
    const pinned=mode!=='hover';
    menuMode=pinned?'pinned':'hover';
    menu.hidden=false;
    document.body.classList.toggle('opened',pinned);
    document.body.classList.toggle('menu-hover',!pinned);
    document.documentElement.classList.toggle('xw-scroll-locked',pinned);
    page.inert=pinned||page.hasAttribute('aria-busy');
    if(activeFrame)activeFrame.inert=page.inert;
    $('.site-credit').inert=pinned;
    $('aside').inert=pinned;
    toggle.setAttribute('aria-expanded','true');
    toggle.setAttribute('aria-label','关闭菜单');
    if(pinned)unlockSound();
    const i=Math.max(0,Object.keys(pages).indexOf(route));
    moveTo(i,'instant');
    if(pinned)links[i].focus({preventScroll:true});
    menu.scrollTop=0;
    schedule();
  }
  function scheduleHoverClose(delay=220){
    clearHoverTimer();
    if(menuMode!=='hover')return;
    hoverCloseTimer=setTimeout(()=>{if(menuMode==='hover')openMenu(false);},delay);
  }
  toggle.addEventListener('pointerenter',e=>{
    if(e.pointerType!=='mouse'||!canHover.matches)return;
    clearHoverTimer();
    if(suppressHoverToggle)return;
    if(menuMode==='closed'){
      hoverOpenedAt=performance.now();
      openMenu(true,'hover');
    }
  });
  toggle.addEventListener('pointerleave',e=>{
    if(e.pointerType!=='mouse')return;
    suppressHoverToggle=false;
    if(menuMode==='hover')scheduleHoverClose();
  });
  menu.addEventListener('pointerenter',e=>{
    if(e.pointerType!=='mouse')return;
    clearHoverTimer();
  });
  menu.addEventListener('pointerleave',e=>{
    if(e.pointerType!=='mouse')return;
    if(menuMode==='hover')scheduleHoverClose();
  });
  document.addEventListener('pointerdown',e=>{
    if(menuMode==='hover'&&!menu.contains(e.target)&&!toggle.contains(e.target))openMenu(false);
  },{passive:true});
  window.addEventListener('blur',()=>{if(menuMode==='hover')openMenu(false);});
  toggle.onclick=e=>{
    clearHoverTimer();
    if(menuMode==='closed'){
      openMenu(true,'pinned');
    }else if(menuMode==='hover'){
      if(e.detail>0&&performance.now()-hoverOpenedAt<380)openMenu(true,'pinned');
      else{suppressHoverToggle=true;openMenu(false);}
    }else{
      suppressHoverToggle=e.detail>0;
      openMenu(false);
    }
  };
  function syncCreditView(){
    // A normal document scroll: never resize or reposition the transition.
    // Freeze the current photograph while the reader is below the first screen.
    const distance=route==='home'?Math.max(0,window.scrollY):0;
    const reveal=Math.min(1,distance/28);
    const eased=reveal*reveal*(3-2*reveal);
    document.body.style.setProperty('--credit-reveal',eased.toFixed(3));
    const away=route==='home'&&distance>4;
    if(away!==readingCredit){
      readingCredit=away;
      schedule();
    }
  }
  window.addEventListener('scroll',syncCreditView,{passive:true});
  window.addEventListener('resize',syncCreditView,{passive:true});
  document.querySelector('.credit-top').onclick=()=>window.scrollTo({top:0,behavior:reduce.matches?'instant':'smooth'});
  document.querySelector('header a.brand').onclick=()=>{
    if(!menu.hidden)openMenu(false);
    if(route==='home')window.scrollTo({top:0,behavior:reduce.matches?'instant':'smooth'});
  };
  const navHomeLink=document.querySelector('.xwr-header-nav .xwr-nav-home');
  if(navHomeLink){
    navHomeLink.onclick=()=>{
      if(!menu.hidden)openMenu(false);
      if(route==='home')window.scrollTo({top:0,behavior:reduce.matches?'instant':'smooth'});
    };
  }
  menu.onclick=e=>{if(e.target===menu || e.target.closest('a'))openMenu(false)};
  function schedule(){
    clearTimeout(timer);
    if(window.XiaoweiRabbitStage)return;
    if(route==='home' && !painting && !pendingFrame && menu.hidden && !paused && !readingCredit && !document.hidden)
      timer=setTimeout(()=>change(1),5500);
  }
  document.addEventListener('visibilitychange',schedule);
  function openHomeLightbox(urls,idx){
    const valid=(Array.isArray(urls)?urls:[]).filter(rawSafe);
    if(!valid.length)return;
    pictureVariants.clear();
    pictures=valid;
    lightbox(idx||0);
  }
  function rabbitCtx(){
    return {data,library,esc,safe,renderCover,toast,openLightbox:openHomeLightbox,member:memberSnapshot,memberName:memberDisplayName(memberSnapshot.member),openLogin:openMemberLogin};
  }
  function home(){
    if(window.XiaoweiRabbitStage)return window.XiaoweiRabbitStage.renderHome(rabbitCtx());
    return `<div class="scene">
      <div id="photos"></div>
      <div class="identity"><h1>Xiao Wei</h1><a href="#/archive">小唯</a>
        <a class="live" href="https://www.huya.com/31461014" ${ext}><strong aria-live="polite">正在查询直播状态</strong><span></span></a>
      </div>
      <div class="switch"><button data-step="-1" aria-label="上一张">←</button><b></b><span></span>04<button data-step="1" aria-label="下一张">→</button><button id="pause"></button></div>
    </div>`;
  }
  function showLive(){
    if(!$('.live span'))return;
    const status=data.star.live?.live_status;
    const link=$('.live');
    const state=liveConnection==='pending'?'pending':liveConnection==='unavailable'?'unknown':status==='ON'?'on':status==='OFF'?'off':'unknown';
    const label={on:'小唯正在直播',off:'小唯未开播',pending:'正在查询直播状态',unknown:'直播状态暂未同步'}[state];
    link.dataset.liveState=state;
    link.classList.toggle('on',state==='on');
    $('.live strong').textContent=label;
    $('.live span').textContent='虎牙直播间 31461014 ↗';
  }
  function change(step){
    if(route==='dance'){
      track=(track+step+library.dances.length)%library.dances.length;
      paintDance(step);
      return;
    }
    if(route!=='home')return;
    if(window.XiaoweiRabbitStage){
      if(step)window.XiaoweiRabbitStage.step(step);
      showLive();
      return;
    }
    slide=(slide+step+spreads.length)%spreads.length;
    paintSpread();
    $('.switch b').textContent=pad(slide+1);
    $('.switch span').style.setProperty('--at',slide*25+'%');
    const pause=$('#pause');
    pause.textContent=paused?'▶':'Ⅱ';
    pause.setAttribute('aria-label',paused?'继续轮播':'暂停轮播');
    pause.onclick=()=>{paused=!paused;pause.textContent=paused?'▶':'Ⅱ';pause.setAttribute('aria-label',paused?'继续轮播':'暂停轮播');schedule()};
    showLive();
    schedule();
  }
  function profile(){
    const now=new Date(), age=now.getFullYear()-2004-Number(now.getMonth()*100+now.getDate()<509);
    const bio=String(data.star?.bio||data.star?.tagline||'双子座 0609，白昼糖霜小白兔与午夜红玫瑰黑兔并存的双面舞台。').trim();
    return `<div class="profile"><div class="xwr-archive-card">
      <div class="xwr-archive-portrait"><img alt="小唯档案写真" src="${asset('profile.webp')}" decoding="async"></div>
      <div class="xwr-archive-info">
        <small>GEMINI 0609 · ARCHIVE</small>
        <h1>Xiao Wei</h1>
        <h2>小唯 · 双子兔档案</h2>
        <p>${esc(bio)}</p>
        <div class="xwr-archive-meta">
          <div class="xwr-archive-stat"><span>生日 / 星座</span><strong>2004.06.09（${age} 岁 · 双子座）</strong></div>
          <div class="xwr-archive-stat"><span>虎牙房间号</span><strong>31461014</strong></div>
          <div class="xwr-archive-stat"><span>形象与粉丝</span><strong>双子兔 · 唯唯豆奶</strong></div>
          <div class="xwr-archive-stat"><span>窗边伙伴</span><strong>小猫软软</strong></div>
        </div>
        <div class="xwr-archive-links">
          <a href="#/gallery">翻看图集</a>
          <a href="#/dance">舞蹈舞台</a>
          <a href="#/cards">69 款小卡</a>
          <a href="#/club">软软与豆奶小屋</a>
          <a href="#/wall">豆奶应援墙</a>
        </div>
      </div>
    </div></div>`;
  }
  function pager(count,per){
    const last=Math.ceil(count/per);
    if(last<=1)return '';
    return `<div class="pager"><button data-sheet="${sheet-1}" ${sheet===0?'disabled':''}>←</button>${pad(sheet+1)}　/　${pad(last)}<button data-sheet="${sheet+1}" ${sheet===last-1?'disabled':''}>→</button></div>`;
  }
  function gallery(){
    pictureVariants.clear();
    const fanItems=[...(data.wallpapers||[]),...(data.fanart||[]),...(data.stickers||[])];
    for(const item of fanItems){
      const full=rawSafe(item?.image_url);
      if(!full)continue;
      const thumb=rawSafe(item?.thumb_url), preview=rawSafe(item?.preview_url);
      if(thumb||preview)pictureVariants.set(full,{thumb:thumb||preview||full,preview:preview||thumb||full});
    }
    const groups = [
      ['写真',[...frames,asset('profile.webp'),...library.photos.map(x=>x.image_url),...classic,asset('wei-07.jpg'),asset('cover.jpg')]],
      ['造型',looks],['软软',[...cats,...['birthday','cake','curl','hug','idle','letter','mirror','nap','sleep','yawn'].map(n=>asset('ruanruan-'+n+'.webp'))]],
      ['粉丝投稿',fanItems.map(i=>i?.image_url)]
    ];
    pictures=[...new Set(groups[album][1].filter(rawSafe))];
    const renderTile=(url,i)=>{
      const v=pictureVariants.get(url);
      const thumbSrc=v?v.thumb:window.XiaoweiPhotoQuality.thumb(url);
      const srcset=v&&v.thumb!==v.preview?` srcset="${esc(v.thumb)} 480w, ${esc(v.preview)} 1280w" sizes="(max-width: 800px) 44vw, 20vw"`:'';
      return `<button data-photo="${sheet*12+i}"><img loading="lazy" decoding="async" alt="查看照片 ${sheet*12+i+1}" src="${esc(thumbSrc)}"${srcset} data-original="${esc(url)}"></button>`;
    };
    return `<div class="tabs">${groups.map(([name],i)=>`<button data-album="${i}" aria-pressed="${album===i}">${name}</button>`).join('')}</div>
      <div class="gallery">${pictures.slice(sheet*12,sheet*12+12).map(renderTile).join('')}</div>
      ${pictures.length?pager(pictures.length,12):'<p>暂无图片</p>'}`;
  }
  function lightbox(i){
    photo=(i+pictures.length)%pictures.length;
    const full=$('#viewer img'), url=pictures[photo], v=pictureVariants.get(url);
    const tileImg=page.querySelector(`button[data-photo="${photo}"] img`);
    const cached=tileImg?.complete&&tileImg.naturalWidth?(tileImg.currentSrc||tileImg.getAttribute('src')):'';
    window.XiaoweiPhotoQuality.detail(full,url,viewer.open?85:0,cached||(v?v.thumb:undefined));
    $('#viewer img').alt='照片 '+(photo+1);
    $('#viewer a').href=url;
    if(!viewer.open){document.body.classList.add('viewer-open');viewer.showModal();}
  }
  viewer.addEventListener('close',()=>{document.body.classList.remove('viewer-open');window.XiaoweiPhotoQuality.cancel($('#viewer img'));});
  $('.dismiss').onclick=()=>viewer.close();
  $('.back').onclick=()=>lightbox(photo-1);
  $('.next').onclick=()=>lightbox(photo+1);
  viewer.onclick=e=>{if(e.target===viewer)viewer.close()};
  // Keep live clip retrieval untouched. Resolve only the cover belonging to each video.
  const coverHosts=new Set(['i0.hdslb.com','i1.hdslb.com','i2.hdslb.com','archive.biliimg.com','s1.hdslb.com','s2.hdslb.com']);
  const videoKey=v=>String(v?.bvid||v?.url||v?.normal_bvid||v?.normal_url||'').match(/BV[0-9a-zA-Z]{10}/)?.[0]||'';
  // All cover requests use the same-origin cache, including local preview.
  function coverPath(raw){
    if(typeof raw!=='string'||!raw.trim())return '';
    try{
      const original=new URL(raw,location.origin);
      if(original.origin===location.origin&&original.pathname==='/api/bili-cover'){
        const remote=new URL(original.searchParams.get('url')||'');
        if(!['http:','https:'].includes(remote.protocol)||!coverHosts.has(remote.hostname)||remote.username||remote.password||remote.port)return '';
        remote.protocol='https:';
        return '/api/bili-cover?url='+encodeURIComponent(remote.href);
      }
      if(original.origin===location.origin&&/^\/(uploads|stars\/xiaowei\/assets)\//.test(original.pathname))return original.pathname+original.search;
      if(['http:','https:'].includes(original.protocol)&&coverHosts.has(original.hostname)&&!original.username&&!original.password&&!original.port){
        original.protocol='https:';
        return '/api/bili-cover?url='+encodeURIComponent(original.href);
      }
    }catch{}
    return '';
  }
  function coverPaths(v,preferThumb=false){
    const id=videoKey(v);
    const original=id?[...(library.original_clips||[]),...(library.clips||[]),...(library.dances||[]),...(library.spotlights||[]),...(library.replays||[])].find(c=>videoKey(c)===id&&c.cover_url):null;
    const preferred=preferThumb?[v.cover_thumb_url,v.cover_preview_url,v.cover_url]:[v.cover_preview_url,v.cover_url];
    return [...new Set([...preferred,library.bili_covers?.[id],original?.cover_url].map(coverPath).filter(Boolean))];
  }
  function cover(v){
    return renderCover(v,false);
  }
  function renderCover(v,preferThumb){
    const options=coverPaths(v,preferThumb),first=options.shift();
    const title=esc(v.title||'视频');
    const img=first?'<img loading="lazy" decoding="async" alt="" referrerpolicy="no-referrer" data-cover-paths="'+esc(JSON.stringify(options))+'" src="'+safe(first)+'">':'';
    return img+'<span class="original-cover-missing" '+(first?'hidden':'')+'><span>'+title+'</span><small>原封面暂不可用</small></span><span class="triangle">▶</span>';
  }
  page.addEventListener('error',e=>{
    const img=e.target;
    if(img.matches?.('img[data-original]')){
      const original=img.dataset.original;delete img.dataset.original;
      if(original&&original!==img.getAttribute('src')){img.removeAttribute('srcset');img.removeAttribute('sizes');img.src=original;}
      return;
    }
    if(!img.matches?.('.media img[data-cover-paths]'))return;
    let options=[];
    try{options=JSON.parse(img.dataset.coverPaths||'[]')}catch{}
    const next=options.shift();
    img.dataset.coverPaths=JSON.stringify(options);
    if(next){img.removeAttribute('srcset');img.src=next;return}
    img.hidden=true;
    const unavailable=img.parentElement?.querySelector('.original-cover-missing');
    if(unavailable)unavailable.hidden=false;
  },true);
  function video(){
    const clips=data.clips.filter(v=>safe(v.url));
    if(!clips.length)return '<p>暂无切片</p>';
    const v=clips[featured]||clips[0];
    return `<div class="video">
      <a class="media screen" href="${safe(v.url)}" ${ext}>${cover(v)}</a>
      <div class="video-title"><h2 title="${esc(v.title)}">${esc(v.title)}</h2></div>
      <small class="video-meta">${esc(v.author_nick)}　 /　 ${esc(v.duration)}　 ·　 ${Number(v.play_count||0).toLocaleString()} 次播放</small>
      <div class="strip">${clips.slice(sheet*4,sheet*4+4).map((c,i)=>`<button data-clip="${sheet*4+i}" aria-pressed="${sheet*4+i===featured}"><div class="media">${renderCover(c,true)}</div>${esc(c.title)}</button>`).join('')}</div>
      ${pager(clips.length,4)}</div>`;
  }
  function dance(){
    return '<div class="dance"><button data-step="-1" aria-label="上一支">←</button><div id="record"></div><button data-step="1" aria-label="下一支">→</button></div><div class="tracklist"></div>';
  }
  function paintDance(direction=1){
    $('#record').style.setProperty('--shift',direction*50+'px');
    const v=library.dances[track],match=data.clips.find(c=>c.bvid===v.bvid);
    $('#record').innerHTML=`<a class="media" href="${safe(v.url)}" ${ext}>${cover(match?.cover_url ? match : v)}</a><h2>${esc(v.title)}</h2><small>${pad(track+1)}　/　${pad(library.dances.length)}　　 ${esc(v.duration)}　·　 BILIBILI ↗</small>`;
    $('.tracklist').innerHTML=library.dances.map((item,i)=>`<button data-track="${i}" aria-pressed="${track===i}">${esc(item.title)}</button>`).join('');
  }
  function submit(){
    const logged=Boolean(memberSnapshot.logged_in&&memberSnapshot.member?.id);
    return `<div id="submitMemberTip" class="xwr-member-banner" data-state="${logged?'logged':'guest'}" aria-label="投稿账号提示">${renderSubmitMemberTipHtml()}</div>${modules.renderSubmitPage(data,ui)}`;
  }
  const legacyRoutes=new Set(['cards','cheer','club','wall']);
  // Stage in the final DOM position. Reparenting an iframe would reload it.
  function stageFeature(mode){
    const frame=document.createElement('iframe');
    frame.title=pages[mode][0];frame.className='legacy-feature staging';frame.dataset.mode=mode;
    frame.inert=true;frame.setAttribute('allow','fullscreen');
    frame.src='/stars/xiaowei/legacy/index.html?mode='+mode+'&v=20261221-xw5'+(mode==='wall'?'#/wall':'#/home');
    return new Promise(resolve=>{
      const finish=ok=>{
        if(pendingFrame?.frame!==frame)return;
        clearTimeout(timeout);pendingFrame=null;
        if(!ok)frame.remove();
        resolve(ok?frame:null);
      };
      const timeout=setTimeout(()=>finish(false),12000);
      pendingFrame={frame,finish};
      frame.onerror=()=>finish(false);
      document.body.append(frame);
    });
  }
  function render(){
    clearTimeout(timer);
    const [label,title,build]=pages[route];
    document.title=label+' · Xiao Wei 小唯';
    document.body.classList.toggle('home',route==='home');
    const legacy=legacyRoutes.has(route);
    document.body.classList.toggle('fusion-page',legacy);
    document.body.classList.toggle('fusion-cheer',route==='cheer');
    window.XiaoweiTheme?.syncMeta();
    if(legacy){page.replaceChildren();return}
    const sameSection=Boolean(page.querySelector('section.'+route));
    const index=Object.keys(pages).indexOf(route);
    if(!(route==='home'&&page.querySelector('.boot-frame')))page.innerHTML=route==='home'?home():`
      <div class="rail">${pad(index)}<i></i>${title.toUpperCase()}</div>
      <section class="${route}">${route==='archive'?'':`<h1>${title.toUpperCase()}</h1>`}${build()}</section>`;
    if(route==='home'){
      readingCredit=false;lastTailKey='';$('.credit-echo').replaceChildren();
      if(window.XiaoweiRabbitStage){
        window.XiaoweiRabbitStage.mount(page,rabbitCtx());
        showLive();
      }else{
        if(returnPhoto){
          returnPhoto.style.animation='none';
          $('#photos').append(returnPhoto);
          returnPhoto=null;
        }
        change(0);
      }
    }else{
      window.XiaoweiRabbitStage?.unmount();
      cancelWarmSpread();
    }
    if(sameSection){const s=page.querySelector('section.'+route);if(s)s.style.animation='none';}
    if(route==='gallery'){
      window.XiaoweiPhotoQuality.warmTiles(pictures.slice((sheet+1)*12,(sheet+1)*12+4).map(src=>{
        const v=pictureVariants.get(src);
        if(v)return v.thumb!==src?v.thumb:'';
        return window.XiaoweiPhotoQuality.thumb(src)!==src?src:'';
      }).filter(Boolean));
    }else window.XiaoweiPhotoQuality.warmTiles([]);
    if(route==='dance')paintDance();
    if(route==='voice')mountVoiceView();
  }
  async function navigate(){
    const hash=location.hash.replace(/^#\/?/,'').split('?')[0];
    if(hash==='xwrBurrow'){
      if(route==='home'){
        document.getElementById('xwrBurrow')?.scrollIntoView({behavior:reduce.matches?'instant':'smooth'});
        return;
      }
    }
    const key=({book:'gallery',stage:'clips',collector:'cards',encore:'dance',profile:'archive',video:'clips',memes:'archive',stickers:'gallery',ruan:'club',diary:'club',xwrBurrow:'home'})[hash]||hash;
    const next=Object.hasOwn(pages,key)?key:'home';
    if(hash==='ruan'||hash==='diary')history.replaceState(null,'','#/club');
    const first=route===undefined,id=++navigationId;
    pendingFrame?.finish(false);
    transition?.skipTransition();
    if(viewer.open)viewer.close();
    if(!menu.hidden)openMenu(false);
    const busy=on=>{
      page.inert=on||!menu.hidden;
      if(activeFrame)activeFrame.inert=page.inert;
      document.body.classList.toggle('route-loading',on);
      if(on)page.setAttribute('aria-busy','true');else page.removeAttribute('aria-busy');
    };
    if(next===route){busy(false);schedule();return}
    clearTimeout(timer);
    busy(true);
    try{
      if(['clips','gallery','dance'].includes(next))await ensureContent();
      if(next==='submit')await ensureModules();
    }catch{
      if(id===navigationId){busy(false);history.replaceState(null,'','#/'+(route||'home'));if(!route)navigate();else schedule();toast('功能加载失败，请重新打开');}
      return;
    }
    if(id!==navigationId)return;
    const incoming=legacyRoutes.has(next)?await stageFeature(next):null;
    if(id!==navigationId){incoming?.remove();return}
    if(legacyRoutes.has(next)&&!incoming){
      busy(false);
      history.replaceState(null,'','#/'+(route||'home'));
      if(!route)navigate();else schedule();
      toast('页面加载超时，请重新打开');return;
    }
    const commit=()=>{
      if(id!==navigationId){incoming?.remove();return}
      if(route==='home'){
        painting=false;
        window.XiaoweiRabbitStage?.unmount();
        const last=$('#photos .frame:last-child');
        if(last)returnPhoto=last;
        ++revision;
      }
      if(route==='voice')voiceController?.pause();
      activeFrame?.remove();activeFrame=incoming;
      route=next;sheet=featured=album=track=0;
      delete page.dataset.dirty;
      render();
      incoming?.classList.remove('staging');
      window.scrollTo({top:0,behavior:'instant'});
      syncCreditView();
      for(const a of links){
        if(a.hash==='#/'+route)a.setAttribute('aria-current','page');
        else a.removeAttribute('aria-current');
      }
      document.querySelectorAll('.xwr-header-nav a[href^="#/"]').forEach(a=>{
        if(a.getAttribute('href')==='#/'+route)a.setAttribute('aria-current','page');
        else a.removeAttribute('aria-current');
      });
      const mobileRoute=$('#xwrMobileRoute');
      if(mobileRoute)mobileRoute.textContent=route==='home'?'':(pages[route]?.[0]||'');
      busy(false);
    };
    commit();
    if(!first&&!reduce.matches)(incoming||page).animate([{opacity:.92},{opacity:1}],{duration:110,easing:'ease-out'});
  }
  page.addEventListener('click',e=>{
    const btn=e.target.closest('button');
    if(!btn)return;
    const d=btn.dataset;
    if('openLogin' in d){openMemberLogin();return;}
    if('step' in d)change(+d.step);
    if('photo' in d)lightbox(+d.photo);
    if('track' in d){change(+d.track-track)}
    if('album' in d){album=+d.album;sheet=0;render()}
    if('clip' in d){featured=+d.clip;render();window.scrollTo(0,0)}
    if('sheet' in d){sheet=+d.sheet;featured=sheet*4;render();window.scrollTo(0,0)}
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!menu.hidden)openMenu(false);
    if(!menu.hidden || !['ArrowLeft','ArrowRight'].includes(e.key))return;
    const dir=e.key==='ArrowRight'?1:-1;
    if(viewer.open)lightbox(photo+dir);
    else change(dir);
  });
  let touch;
  document.addEventListener('touchstart',e=>{touch=e.touches[0]},{passive:true});
  document.addEventListener('touchend',e=>{
    if(!touch||!menu.hidden)return;
    const end=e.changedTouches[0], dx=end.clientX-touch.clientX;
    if(Math.abs(dx)>Math.max(50,Math.abs(end.clientY-touch.clientY))){
      const dir=dx<0?1:-1;
      if(viewer.open)lightbox(photo+dir);
      else change(dir);
    }
    touch=null;
  });
  async function refresh(){
    if(document.hidden)return;
    try{
      const r=await fetch('/api/cosmos/star/xiaowei',{cache:'no-store',signal:AbortSignal.timeout(8000)});
      if(!r.ok)throw Error();
      const fresh=await r.json();
      if(!fresh.star)throw Error();
      Object.assign(data,fresh);
      liveConnection='ready';
      if(route==='home'){
        showLive();
        window.XiaoweiRabbitStage?.updateDynamic(rabbitCtx());
      }
      else if(!loaded && (route==='clips'||route==='dance'||(route==='gallery'&&album===3)) && !page.dataset.dirty && !viewer.open)render();
      loaded=true;
    }catch{
      liveConnection='unavailable';
      showLive();
      if(!loaded)toast('暂时无法同步，正在显示本地内容');
    }
  }
  window.addEventListener('message',e=>{
    if(e.origin!==location.origin)return;
    if(pendingFrame&&e.source===pendingFrame.frame.contentWindow&&e.data?.type==='xiaowei:ready'){
      pendingFrame.finish(true);window.XiaoweiTheme?.broadcast();broadcastMember(e.source);return;
    }
    if(activeFrame&&e.source===activeFrame.contentWindow&&e.data?.type==='xiaowei:navigate'&&Object.hasOwn(pages,e.data.route)){location.hash='#/'+e.data.route;return;}
    if((activeFrame&&e.source===activeFrame.contentWindow)||(pendingFrame&&e.source===pendingFrame.frame.contentWindow)){
      if(e.data?.type==='xiaowei:open-login'){
        if(!menu.hidden)openMenu(false);
        if(window.NNMemberUI)window.NNMemberUI.openModal('login');
        else toast('登录组件暂不可用，请刷新重试');
        return;
      }
      if(e.data?.type==='xiaowei:member-refresh'){
        window.NNMemberUI?.refresh();
        return;
      }
    }
  });
  window.addEventListener('hashchange',navigate);
  navigate();
  requestAnimationFrame(()=>setTimeout(refresh,500));
  // Warm only small content after the visible home screen settles; no submission bundle on first entry.
  setTimeout(()=>{if(route==='home'&&!navigator.connection?.saveData&&!/2g/.test(navigator.connection?.effectiveType||'')){const warm=()=>{if(route==='home'&&!document.hidden)ensureContent().catch(()=>{})};if(window.requestIdleCallback)requestIdleCallback(warm,{timeout:2000});else warm()}},3500);
  setInterval(refresh,60000);
})();

