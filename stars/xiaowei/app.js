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
  const safe = url => /^(https:\/\/|\/(?![\/\\]))/.test(url) ? esc(url) : '';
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
  let revision=0,returnPhoto=null;
  let lastTailLayer=null, lastTailSize='';
  // Sample the visible bottom edge of each actual photograph. Extend only its
  // colors, not mirrored faces or objects, and leave the hero itself untouched.
  function paintCreditTail(layer){
    const echo=$('.credit-echo');
    if(!echo||!layer?.isConnected)return;
    const box=layer.getBoundingClientRect();
    if(!box.width||!box.height)return;
    const key=Math.round(box.width)+'x'+Math.round(box.height);
    if(layer===lastTailLayer&&lastTailSize===key)return;
    lastTailLayer=layer;lastTailSize=key;
    const width=Math.max(1,Math.round(Math.min(400,box.width)));
    const strip=document.createElement('canvas');
    strip.width=width;strip.height=1;
    const sample=strip.getContext('2d',{willReadFrequently:true});
    sample.fillStyle='#393332';sample.fillRect(0,0,width,1);
    const fraction=(value)=>value==='center'?.5:value==='right'||value==='bottom'?1:value==='left'||value==='top'?0:(parseFloat(value)||0)/100;
    try{
      for(const img of layer.querySelectorAll('img')){
        if(!img.naturalWidth||!img.naturalHeight)continue;
        const rect=img.getBoundingClientRect(),style=getComputedStyle(img);
        if(!rect.width||!rect.height)continue;
        const zoom=Math.max(rect.width/img.naturalWidth,rect.height/img.naturalHeight);
        const iw=img.naturalWidth*zoom,ih=img.naturalHeight*zoom;
        const [px='50%',py='50%']=style.objectPosition.split(/\s+/);
        const x=Math.max(0,(iw-rect.width)*fraction(px)/zoom);
        const bottom=Math.min(img.naturalHeight,(rect.height+(ih-rect.height)*fraction(py))/zoom);
        const sh=Math.max(1,Math.min(1/zoom,bottom));
        const sw=Math.min(img.naturalWidth-x,rect.width/zoom);
        const dx=Math.round((rect.left-box.left)/box.width*width);
        const end=Math.round((rect.right-box.left)/box.width*width);
        sample.filter=style.filter==='none'?'none':style.filter;
        sample.drawImage(img,x,Math.max(0,bottom-sh),sw,sh,dx,0,Math.max(1,end-dx),1);
      }
      sample.filter='none';
      const pixels=sample.getImageData(0,0,width,1).data;
      // Composite the exact final bottom-edge overlays from .scene:after.
      // The first footer pixel now matches the rendered photo, not its unshaded source.
      const narrow=matchMedia('(max-width:800px)').matches;
      const tint=(i,r,g,b,a)=>{
        pixels[i]=Math.round(pixels[i]*(1-a)+r*a);
        pixels[i+1]=Math.round(pixels[i+1]*(1-a)+g*a);
        pixels[i+2]=Math.round(pixels[i+2]*(1-a)+b*a);
      };
      for(let x=0;x<width;x++){
        const i=x*4,p=x/Math.max(1,width-1);
        if(narrow)tint(i,22,14,19,166/255);
        else{
          tint(i,16,10,19,64/255);
          if(p<.25)tint(i,18,10,18,43/255*(1-p/.25));
          if(p>.55)tint(i,10,7,11,87/255*((p-.55)/.45));
        }
      }
      const mean=[0,0,0];
      for(let i=0;i<pixels.length;i+=4){mean[0]+=pixels[i];mean[1]+=pixels[i+1];mean[2]+=pixels[i+2]}
      for(let i=0;i<3;i++)mean[i]/=width;
      const luminance=.2126*mean[0]+.7152*mean[1]+.0722*mean[2];
      // Darken only when necessary for pale credit text, without applying a tint.
      const factor=Math.min(1,112/Math.max(1,luminance));
      const color=mean.map(v=>Math.round(v*factor));
      const canvas=document.createElement('canvas');
      canvas.className='credit-tail';canvas.width=width;canvas.height=48;
      canvas.setAttribute('aria-hidden','true');canvas.dataset.palette=color.join(',');
      const ctx=canvas.getContext('2d');
      // Progressively defocus horizontally as the sampled colors descend.
      // At the seam pixels remain the original edge; farther down colors merge
      // smoothly instead of reflecting objects or stretching visible stripes.
      const sums=[new Float64Array(width+1),new Float64Array(width+1),new Float64Array(width+1)];
      for(let x=0;x<width;x++)for(let c=0;c<3;c++)sums[c][x+1]=sums[c][x]+pixels[x*4+c];
      const output=ctx.createImageData(width,canvas.height);
      const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
      for(let y=0;y<canvas.height;y++){
        const t=y/(canvas.height-1);
        const blur=Math.round(width*.22*smooth(t/.30));
        const mix=smooth(t/.78);
        for(let x=0;x<width;x++){
          const l=Math.max(0,x-blur),r=Math.min(width,x+blur+1),i=(y*width+x)*4;
          for(let c=0;c<3;c++){
            const local=(sums[c][r]-sums[c][l])/(r-l);
            output.data[i+c]=Math.round(local*(1-mix)+color[c]*mix);
          }
          output.data[i+3]=255;
        }
      }
      ctx.putImageData(output,0,0);
      if(!echo.children.length)echo.style.backgroundColor='rgb('+color.join(',')+')';
      echo.append(canvas);
      while(echo.children.length>2)echo.firstChild.remove();
    }catch(err){console.warn('Photo edge unavailable',err)}
  }
  let tailResize;
  window.addEventListener('resize',()=>{
    cancelAnimationFrame(tailResize);
    tailResize=requestAnimationFrame(()=>{if(route==='home'){const run=()=>paintCreditTail($('#photos .frame:last-child'));if(window.requestIdleCallback)requestIdleCallback(run,{timeout:1600});else setTimeout(run,100)}});
  },{passive:true});
  let painting=false;
  function paintSpread(){
    const desktop=landscape.matches;
    const holder=$('#photos');
    if(!holder)return;
    const boot=holder.querySelector('.boot-frame');
    if(boot&&slide===0){boot.classList.remove('boot-frame');painting=false;
      const ready=()=>{if(!boot.isConnected)return;schedule();const task=()=>paintCreditTail(boot);if(window.requestIdleCallback)requestIdleCallback(task,{timeout:1800});else setTimeout(task,350)};
      const visible=[...boot.querySelectorAll('img')].filter(img=>img.getBoundingClientRect().width>0);
      Promise.allSettled(visible.map(img=>img.decode())).then(ready);return}
    painting=true;clearTimeout(timer);
    const id=++revision;
    const layer=document.createElement('div');
    layer.className='frame f'+slide;
    const images=spreads[slide].slice(0,desktop?3:1).map((file,i)=>{
      const img=new Image();
      img.alt=i===0?'小唯写真':'';
      if(window.XiaoweiPhotoQuality)window.XiaoweiPhotoQuality.hero(img,asset(file),
        '(min-aspect-ratio: 6/5) max('+(spreads[slide].length===2?(i?46:55):(i?29:44))+'vw, '+(slide===3?56:74)+'vh), max(100vw, 74vh)');
      else img.src=asset(file);
      return img;
    });
    Promise.allSettled(images.map(async(img,i)=>{
      try{await img.decode()}catch{
        if(id!==revision||img.naturalWidth)return;
        img.removeAttribute('srcset');img.removeAttribute('sizes');
        img.src=asset(spreads[slide][i]);await img.decode();
      }
    })).then(()=>{
      if(id!==revision || !holder.isConnected)return;
      painting=false;schedule();
      const ready=images.filter(img=>img.naturalWidth);
      if(!ready.length)return;
      layer.append(...ready);
      if(!holder.children.length)layer.style.animation='none';
      holder.append(layer);
      while(holder.children.length>2)holder.firstChild.remove();
      const old=layer.previousElementSibling;
      if(old)setTimeout(()=>{if(layer.isConnected)old.remove()},850);
      const paint=()=>{if(id===revision&&layer.isConnected)paintCreditTail(layer)};
      if(window.requestIdleCallback)requestIdleCallback(paint,{timeout:1800});else requestAnimationFrame(paint);
    });
  }
  landscape.addEventListener('change',paintSpread);
  const series = (key,n) => Array.from({length:n},(_,i)=>asset(key+'-'+pad(i+1)+'.webp'));
  const looks = series('look',49), cats = series('cat',10);
  const classic = [8,2,1,3,5,9,13,10,4,6].map(id=>asset('wei-'+pad(id)+'.webp'));
  let liveConnection='pending';
  let route, timer, toastTimer, slide=0, paused=false, album=0, sheet=0, track=0, featured=0;
  let pictures=[], photo=0, loaded=false, readingCredit=false;
  function toast(text){
    const out=$('output');
    out.textContent=text;
    out.hidden=false;
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>out.hidden=true,3200);
  }
  const items=$('#items'), sound=$('#sound'), themeToggle=$('#themeToggle');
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
  const themeShort={auto:'自动',light:'浅色',dark:'深色'};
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
  function openMenu(on){
    menu.hidden=!on;
    document.body.classList.toggle('opened',on);
    page.inert=on||page.hasAttribute('aria-busy');
    if(activeFrame)activeFrame.inert=page.inert;
    $('.site-credit').inert=on;
    $('aside').inert=on;
    toggle.setAttribute('aria-expanded',on);
    toggle.setAttribute('aria-label',on?'关闭菜单':'打开菜单');
    if(on){
      unlockSound();
      const i=Math.max(0,Object.keys(pages).indexOf(route));
      moveTo(i,'instant');
      links[i].focus({preventScroll:true});
      menu.scrollTop=0;
    }
    else toggle.focus({preventScroll:true});
    schedule();
  }
  toggle.onclick=()=>openMenu(menu.hidden);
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
  document.querySelector('header a').onclick=()=>{
    if(!menu.hidden)openMenu(false);
    if(route==='home')window.scrollTo({top:0,behavior:reduce.matches?'instant':'smooth'});
  };
  menu.onclick=e=>{if(e.target===menu || e.target.closest('a'))openMenu(false)};
  function schedule(){
    clearTimeout(timer);
    if(route==='home' && !painting && !pendingFrame && menu.hidden && !paused && !readingCredit && !document.hidden)
      timer=setTimeout(()=>change(1),5500);
  }
  document.addEventListener('visibilitychange',schedule);
  function home(){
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
    return `<div class="profile"><div class="profile-index">XIAO WEI<br>06.09</div>
      <figure><img alt="小唯" src="${asset('profile.webp')}"></figure>
      <article><h1>XIAO WEI</h1><h2>小唯</h2>
        <p>2004. 06. 09　/　${age} 岁</p>
      </article></div>`;
  }
  function pager(count,per){
    const last=Math.ceil(count/per);
    if(last<=1)return '';
    return `<div class="pager"><button data-sheet="${sheet-1}" ${sheet===0?'disabled':''}>←</button>${pad(sheet+1)}　/　${pad(last)}<button data-sheet="${sheet+1}" ${sheet===last-1?'disabled':''}>→</button></div>`;
  }
  function gallery(){
    const groups = [
      ['写真',[...frames,asset('profile.webp'),...library.photos.map(x=>x.image_url),...classic,asset('wei-07.jpg'),asset('cover.jpg')]],
      ['造型',looks],['软软',[...cats,...['birthday','cake','curl','hug','idle','letter','mirror','nap','sleep','yawn'].map(n=>asset('ruanruan-'+n+'.webp'))]],
      ['粉丝投稿',[...(data.wallpapers||[]),...(data.fanart||[]),...(data.stickers||[])].map(i=>i.image_url)]
    ];
    pictures=[...new Set(groups[album][1].filter(safe))];
    return `<div class="tabs">${groups.map(([name],i)=>`<button data-album="${i}" aria-pressed="${album===i}">${name}</button>`).join('')}</div>
      <div class="gallery">${pictures.slice(sheet*12,sheet*12+12).map((url,i)=>`<button data-photo="${sheet*12+i}"><img loading="lazy" decoding="async" alt="查看照片 ${sheet*12+i+1}" src="${safe(window.XiaoweiPhotoQuality.thumb(url))}" data-original="${safe(url)}"></button>`).join('')}</div>
      ${pictures.length?pager(pictures.length,12):'<p>暂无图片</p>'}`;
  }
  function lightbox(i){
    photo=(i+pictures.length)%pictures.length;
    const full=$('#viewer img');
    window.XiaoweiPhotoQuality.detail(full,pictures[photo],viewer.open?85:0);
    $('#viewer img').alt='照片 '+(photo+1);
    $('#viewer a').href=pictures[photo];
    if(!viewer.open)viewer.showModal();
  }
  viewer.addEventListener('close',()=>window.XiaoweiPhotoQuality.cancel($('#viewer img')));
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
  function coverPaths(v){
    const id=videoKey(v);
    const original=id?[...(library.original_clips||[]),...(library.clips||[]),...(library.dances||[]),...(library.spotlights||[]),...(library.replays||[])].find(c=>videoKey(c)===id&&c.cover_url):null;
    return [...new Set([v.cover_url,library.bili_covers?.[id],original?.cover_url].map(coverPath).filter(Boolean))];
  }
  function cover(v){
    const options=coverPaths(v),first=options.shift();
    const title=esc(v.title||'视频');
    const img=first?'<img loading="lazy" decoding="async" alt="" referrerpolicy="no-referrer" data-cover-paths="'+esc(JSON.stringify(options))+'" src="'+safe(first)+'">':'';
    return img+'<span class="original-cover-missing" '+(first?'hidden':'')+'><span>'+title+'</span><small>原封面暂不可用</small></span><span class="triangle">▶</span>';
  }
  page.addEventListener('error',e=>{
    const img=e.target;
    if(img.matches?.('img[data-original]')){
      const original=img.dataset.original;delete img.dataset.original;
      if(original&&original!==img.getAttribute('src'))img.src=original;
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
      <h2>${esc(v.title)}</h2><small>${esc(v.author_nick)}　 /　 ${esc(v.duration)}　 ·　 ${Number(v.play_count||0).toLocaleString()} 次播放</small>
      <div class="strip">${clips.slice(sheet*4,sheet*4+4).map((c,i)=>`<button data-clip="${sheet*4+i}" aria-pressed="${sheet*4+i===featured}"><div class="media">${cover(c)}</div>${esc(c.title)}</button>`).join('')}</div>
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
  function submit(){return modules.renderSubmitPage(data,ui)}
  const legacyRoutes=new Set(['cards','cheer','club','wall']);
  let navigationId=0, activeFrame=null, pendingFrame=null, transition=null;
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
    const repaging=route==='gallery'&&page.querySelector('section.gallery');
    const index=Object.keys(pages).indexOf(route);
    if(!(route==='home'&&page.querySelector('.boot-frame')))page.innerHTML=route==='home'?home():`
      <div class="rail">${pad(index)}<i></i>${title.toUpperCase()}</div>
      <section class="${route}">${route==='archive'?'':`<h1>${title.toUpperCase()}</h1>`}${build()}</section>`;
    if(route==='home'){
      readingCredit=false;lastTailLayer=null;$('.credit-echo').replaceChildren();
      if(returnPhoto){
        returnPhoto.style.animation='none';
        $('#photos').append(returnPhoto);
        returnPhoto=null;
      }
      change(0);
    }
    if(repaging)page.querySelector('section.gallery').style.animation='none';
    if(route==='gallery'){
      window.XiaoweiPhotoQuality.warmTiles(pictures.slice((sheet+1)*12,(sheet+1)*12+4).filter(src=>window.XiaoweiPhotoQuality.thumb(src)!==src));
    }else window.XiaoweiPhotoQuality.warmTiles([]);
    if(route==='dance')paintDance();
    if(route==='voice')mountVoiceView();
  }
  async function navigate(){
    const hash=location.hash.replace(/^#\/?/,'').split('?')[0];
    const key=({book:'gallery',stage:'clips',collector:'cards',encore:'dance',profile:'archive',video:'clips',memes:'archive',stickers:'gallery',ruan:'club',diary:'club'})[hash]||hash;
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
      busy(false);
    };
    commit();
    if(!first&&!reduce.matches)(incoming||page).animate([{opacity:.78},{opacity:1}],{duration:150,easing:'ease-out'});
  }
  page.addEventListener('click',e=>{
    const btn=e.target.closest('button');
    if(!btn)return;
    const d=btn.dataset;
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
      if(route==='home')showLive();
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
      pendingFrame.finish(true);window.XiaoweiTheme?.broadcast();return;
    }
    if(activeFrame&&e.source===activeFrame.contentWindow&&e.data?.type==='xiaowei:navigate'&&Object.hasOwn(pages,e.data.route))location.hash='#/'+e.data.route;
  });
  window.addEventListener('hashchange',navigate);
  navigate();
  requestAnimationFrame(()=>setTimeout(refresh,500));
  // Warm only small content after the visible home screen settles; no submission bundle on first entry.
  setTimeout(()=>{if(route==='home'&&!navigator.connection?.saveData&&!/2g/.test(navigator.connection?.effectiveType||'')){const warm=()=>{if(route==='home'&&!document.hidden)ensureContent().catch(()=>{})};if(window.requestIdleCallback)requestIdleCallback(warm,{timeout:2000});else warm()}},3500);
  setInterval(refresh,60000);
})();

