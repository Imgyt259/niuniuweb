(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const page = $('#page'), menu = $('#menu'), toggle = $('#toggle'), viewer = $('#viewer');
  const library = window.XiaoweiContent, modules = window.NiuniuStarModules;
  const asset = name => '/stars/xiaowei/assets/' + name;
  const pad = n => String(n).padStart(2,'0');
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safe = url => /^(https:\/\/|\/(?![\/\\]))/.test(url) ? esc(url) : '';
  const ext = 'target="_blank" rel="noopener noreferrer"';
  const pages = {
    home:['首页','Home',home], archive:['简介','Profile',profile], clips:['切片','Video',video],
    gallery:['图集','Gallery',gallery], dance:['舞蹈','Dance',dance], cards:['抽小卡','Photo Cards',cards],
    cheer:['应援现场','Cheer',()=>'' ], club:['豆奶小屋','Club',()=>'' ],
    wall:['应援墙','Fan Letters',wall], submit:['投稿','Submit',submit]
  };
  const data = {star:{name:'小唯'},notes:library.original_notes,clips:library.original_clips};
  const ui = {submitKind:'clip'};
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
    const width=Math.max(1,Math.round(Math.min(800,box.width)));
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
      canvas.className='credit-tail';canvas.width=width;canvas.height=96;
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
    tailResize=requestAnimationFrame(()=>paintCreditTail($('#photos .frame:last-child')));
  },{passive:true});
  let painting=false;
  function paintSpread(){
    const desktop=landscape.matches;
    const holder=$('#photos');
    if(!holder)return;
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
      if(window.requestIdleCallback)requestIdleCallback(paint,{timeout:250});else requestAnimationFrame(paint);
    });
  }
  landscape.addEventListener('change',paintSpread);
  const series = (key,n) => Array.from({length:n},(_,i)=>asset(key+'-'+pad(i+1)+'.webp'));
  const looks = series('look',49), cats = series('cat',10);
  const classic = [8,2,1,3,5,9,13,10,4,6].map(id=>asset('wei-'+pad(id)+'.webp'));
  const deck = [...classic,...looks,...cats];
  let liveConnection='pending';
  let route, timer, toastTimer, slide=0, paused=false, album=0, sheet=0, track=0, featured=0, order='newest';
  let pictures=[], photo=0, loaded=false, readingCredit=false;
  function toast(text){
    const out=$('output');
    out.textContent=text;
    out.hidden=false;
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>out.hidden=true,3200);
  }
  const items=$('#items'), sound=$('#sound');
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
  links.forEach((link,i)=>link.addEventListener('focus',()=>{if(i!==selected)moveTo(i,'smooth')}));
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
    if(on)warmFeatures();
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
      timer=setTimeout(()=>change(1),3000);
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
  const previewHost=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  const videoKey=v=>String(v?.bvid||v?.url||v?.normal_bvid||v?.normal_url||'').match(/BV[0-9a-zA-Z]{10}/)?.[0]||'';
  function coverPaths(v){
    const id=videoKey(v);
    const original=id?[...(library.original_clips||[]),...(library.clips||[]),...(library.dances||[]),...(library.spotlights||[]),...(library.replays||[])].find(c=>videoKey(c)===id&&c.cover_url):null;
    const raw=[v.cover_url,library.bili_covers?.[id],original?.cover_url].filter(Boolean);
    const options=[];
    for(let path of raw){
      if(path.startsWith('http://'))path='https://'+path.slice(7);
      if(path.startsWith('/api/bili-cover?')){
        const source=new URL(path,location.origin).searchParams.get('url')?.replace(/^http:/,'https:');
        if(previewHost){
          if(source&&safe(source))options.push(source);
          options.push('https://nncm.top'+path,path);
        }else{
          options.push(path);
          if(source&&safe(source))options.push(source);
        }
      }else if(previewHost&&path.startsWith('/uploads/')){
        options.push('https://nncm.top'+path,path);
      }else if(safe(path))options.push(path);
    }
    return [...new Set(options)];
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
  const tiers = [
    ['SP', 1, [1, 30, 53, 12, 11, 60], '#962454'],
    ['UR', 4, [9, 8, 29, 27, 33, 45, 39, 50, 67], '#89500c'],
    ['SSR', 15, [2, 5, 13, 15, 21, 26, 36, 44, 46, 51, 59, 62, 63, 69], '#58399a'],
    [
      'SR',
      30,
      [3, 4, 7, 10, 14, 17, 18, 19, 23, 24, 28, 32, 34, 35, 40, 42, 47, 52, 54, 61, 68],
      '#126576',
    ],
    ['R', 50, [], '#525568'],
  ];
  deck.forEach((_,i)=>{
    if(!tiers.some(t=>t[2].includes(i+1)))tiers[4][2].push(i+1);
  });
  function read(key,fallback){
    try{return JSON.parse(localStorage.getItem('gemini.'+key))??fallback}catch{return fallback}
  }
  function cardState(){
    const now=new Date(), today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000;
    const dates=new Set(read('dates',[]));
    const collection=read('secret13',read('collection69',{}));
    collection.counts=deck.map((_,i)=>Number(collection.counts?.[i])||0);
    collection.used??={};
    const left=dates.has(today)?Math.max(0,dates.size*7-(collection.used[today]||0)):0;
    return {today,dates,collection,left};
  }
  let result;
  function cards(){
    const {today,dates,collection,left}=cardState();
    const signed=dates.has(today);
    pictures=deck.filter((_,i)=>collection.counts[i]>0);
    return `<div class="pack"><div class="cardface">${result?'<img alt="抽到的小卡" src="'+result.src+'">':'<img alt="小卡背面" src="'+asset('signature.png')+'">'}</div>
      <article><small>${result?result.rank+'　/　NO. '+pad(result.id):'XIAO WEI　 /　 06.09'}</small>
      <h2>已收藏 ${pictures.length} / 69</h2>
      <p>累计签到 ${dates.size} 天 · ${signed?'今日剩余 '+left+' 抽':'今日未签到'}</p>
      <button class="solid" id="draw" ${signed&&!left?'disabled':''}>${!signed?'签到解锁抽卡':left?'抽一张':'今日已抽完'}</button>
      <p>每天可抽累计签到天数 × 7 次，收藏保存在本机。</p>
      <small>${tiers.map(t=>t[0]+' '+t[1]+'%').join('　')}</small></article></div>
      <div class="gallery">${pictures.map((src,i)=>`<button data-photo="${i}"><img loading="lazy" src="${src}" alt="收藏 ${i+1}"></button>`).join('')}</div>`;
  }
  function draw(){
    const {today,dates,collection,left}=cardState();
    try{
      if(!dates.has(today)){
        dates.add(today);
        localStorage.setItem('gemini.dates',JSON.stringify([...dates]));
      } else if(left){
        let r=Math.random()*100;
        const [rank,,ids]=tiers.find(t=>(r-=t[1])<0);
        const id=ids[Math.floor(Math.random()*ids.length)];
        collection.counts[id-1]++;
        collection.used[today]=(collection.used[today]||0)+1;
        localStorage.setItem('gemini.secret13',JSON.stringify(collection));
        result={rank,id,src:deck[id-1]};
      }
      render();
    }catch{toast('请允许浏览器本地存储以保存小卡')}
  }
  function wall(){
    const notes=[...data.notes].sort((a,b)=>order==='popular'?b.likes-a.likes:b.created_at-a.created_at);
    return `<form id="smWallForm"><input required name="nick" maxlength="24" placeholder="昵称" aria-label="昵称">
      <textarea required name="content" maxlength="240" placeholder="写给小唯的话…" aria-label="留言"></textarea>
      <button class="solid">发布留言</button></form>
      <div class="tabs"><button data-order="newest" aria-pressed="${order==='newest'}">最新</button><button data-order="popular" aria-pressed="${order==='popular'}">高赞</button></div>
      <div id="letters">${notes.map(n=>`<article><b>${esc(n.nick)}</b><button data-sm-like="${esc(n.id)}">♥ ${Number(n.likes)||0}</button><p>${esc(n.content)}</p></article>`).join('')}</div>`;
  }
  function submit(){return modules.renderSubmitPage(data,ui)}
  const legacyRoutes=new Set(['cards','cheer','club','wall']);
  let navigationId=0, activeFrame=null, pendingFrame=null, transition=null;
  let warmed=false;
  function warmFeatures(){
    if(warmed||navigator.connection?.saveData)return;
    warmed=true;
    for(const file of ['style.css','universe.css','embed.css','session.js','app.js','universe.js','embed.js','source-content.js']){
      const link=document.createElement('link');
      link.rel='prefetch';link.as=file.endsWith('.js')?'script':'style';
      link.href='/stars/xiaowei/legacy/'+file+'?v=20261221-xw5';
      document.head.append(link);
    }
  }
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
    if(legacy){page.replaceChildren();return}
    const repaging=route==='gallery'&&page.querySelector('section.gallery');
    const index=Object.keys(pages).indexOf(route);
    page.innerHTML=route==='home'?home():`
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
    if(route==='wall'&&$('#smWallForm'))$('#smWallForm').oninput=()=>{page.dataset.dirty='1'};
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
    if(!first&&!reduce.matches&&document.startViewTransition){
      const current=document.startViewTransition(commit);
      transition=current;
      current.finished.finally(()=>{if(transition===current)transition=null}).catch(()=>{});
    }else{
      commit();
      if(!first&&!reduce.matches)(incoming||page).animate([{opacity:.65},{opacity:1}],{duration:180,easing:'ease-out'});
    }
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
    if('order' in d){order=d.order;const form=$('#smWallForm');render();$('#smWallForm').replaceWith(form)}
    if(btn.id==='draw')draw();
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
  modules.bindInteractions({root:page,slug:'xiaowei',getData:()=>data,ui,rerender:render,toast,openLightbox:()=>{}});
  async function refresh(){
    if(document.hidden)return;
    try{
      const r=await fetch('/api/cosmos/star/xiaowei',{cache:'no-store'});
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
      pendingFrame.finish(true);return;
    }
    if(activeFrame&&e.source===activeFrame.contentWindow&&e.data?.type==='xiaowei:navigate'&&Object.hasOwn(pages,e.data.route))location.hash='#/'+e.data.route;
  });
  window.addEventListener('hashchange',navigate);
  navigate();
  refresh();
  setInterval(refresh,60000);
})();

