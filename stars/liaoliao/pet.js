// 造型和每一格动作均对应直播切片，见选款册。
  window.BangbangPet = (() => {
  // ================= 配置：改这里就行 =================
  // 节日按访客本地日期算，from/to 是「月-日」，两头都算，可以跨年
  const SETTLE = 720;                   // 连点停下多久才结算次数
  const RUSH = 30;                      // 一口气点超过这么多下就跑掉
  const QUIET = 20000;                  // 两句自动台词至少隔这么久
  const AGAIN = {page: 30 * 60e3, live: 3 * 3600e3, late: 6 * 3600e3, fest: 12 * 3600e3}; // 同一句多久后才再说
  // ===================================================

  const $ = s => document.querySelector(s);
  const pet = $('#companion'), actor = pet.querySelector('.pet-actor'), art = actor.firstElementChild;
  const menu = pet.querySelector('.pet-menu'), bubble = pet.querySelector('.pet-line');
  const panel = $('#petPanel');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const docked = matchMedia('(max-width:860px)');
  const names = Object.fromEntries(window.liaoLooks.map(s=>[s.k,s.title]));
  Object.assign(names,{G:"白裙长靴",H:"迟到的那天",C:"练舞日",E:"圆框眼镜",A:"白羽绒服",B:"暖白针织",D:"小立领",F:"灰卫衣"});
  const approved = Object.fromEntries(window.liaoLooks.map(s=>[s.k,s.labels.map((_,i)=>i).filter(i=>!s.hold[i])]));
  const validSeen = x => typeof x==='string' && /^[A-H][0-5]$/.test(x) && approved[x[0]].includes(+x[1]);
  const scenes=dayCycle.pets;
  const poses = Object.fromEntries(window.liaoLooks.map(s=>[s.k,s.labels]));
  // 手机、菜单和图鉴里都显示得小，用小图就够清楚
  const source = dayCycle.petSource;
  const thumb = who => "url("+source(who,true)+")";
  const spot = (i,k)=>petFrame(k,i);

  // ---- 存档：只在这台设备上 ----
  const KEY = dayCycle.petKey;
  const store = {mode: 'G', mini: true, seen: [], full: false, said: {}};
  try {
    const old = dayCycle.petState;

    if (Object.hasOwn(names, old.mode) || old.mode==='auto') store.mode = old.mode;
    if(approved[store.mode]?.includes(old.rest))store.rest=old.rest;

    store.full = old.full === true;
    if (Array.isArray(old.seen)) store.seen = [...new Set(old.seen)].filter(validSeen);
    if (old.said && typeof old.said === 'object') store.said = old.said;
  } catch {}
  const route986=()=>location.hash.split('?')[0]||'#/home';
  let currentPage986=route986();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };


  // ================= 显示 =================
  let timer, drag, running = false;
  const selected = () => (store.mode === 'auto' ? scenes[document.documentElement.dataset.theme] : store.mode);
  let now = {who: '', pose: 0};
  // 当前形态只显示目标分辨率，解码完成前保留上一帧。
  let currentSrc, previous, fading;
  const sheets = new Map();
  function prepare(src, priority = 'auto') {
    if (!sheets.has(src)) {
      const image = src === dayCycle.firstPet.getAttribute('src') ? dayCycle.firstPet : new Image();
      if (!image.src) {
        image.fetchPriority = priority;
        image.src = src;
      }
      const ready = image.decode().then(() => image, () => {
        sheets.delete(src);
        return null;
      });
      sheets.set(src, {ready, image});
    }
    const sheet = sheets.get(src);
    if (priority === 'high') sheet.image.fetchPriority = 'high';
    return sheet.ready;
  }
  async function display(who, pose) {
    const request = now;
    const src = source(who);
    if (currentSrc !== src) {
      const image = await prepare(src, 'high');
      if (request !== now || store.mini || !image) return;
    } else if (pet.dataset.role === who && pet.dataset.pose === String(pose)) return;
    previous?.remove();
    fading?.cancel();
    if (pet.dataset.role && !reduced.matches && !drag) {
      const old = art.cloneNode(true);
      previous = old;
      old.style.animation = 'none';
      old.setAttribute('aria-hidden', 'true');
      actor.insertBefore(old, art);
      const timing = {duration: pet.dataset.role === who ? 95 : 180, easing:'ease-in-out'};
      old.animate([{opacity:1},{opacity:0}], timing).onfinish = () => old.remove();
      fading = art.animate([{opacity:0},{opacity:1}], timing);
    }
    pet.dataset.pose = pose;
    pet.dataset.role = who;
    currentSrc = src;
    art.style.cssText=fitLiaoPet(who,pose);
    art.style.backgroundImage = 'url("' + src + '")';
    art.style.backgroundPosition = spot(pose,who);
    }
  function warmChoices() {
    if (navigator.connection?.saveData) return;
    for (const key of Object.keys(names)) prepare(source(key), 'low');
  }
  function warmHolidayPet() {
    if (!store.mini && store.mode === 'auto') prepare(source(scenes.christmas), 'high');
  }
  const holiday = document.querySelector('[data-choice=christmas]');
  for (const type of ['pointerenter','pointerdown','focus']) holiday.addEventListener(type, warmHolidayPet);
  menu.addEventListener('pointerenter', warmChoices, {once:true});


  // say 不传就用这个动作自带的台词；hold 是台词停留多久；href 让气泡可以点
  const resting=()=>store.mode==='auto'?(selected()==='H'?1:0):store.rest||0;
  function show(pose = resting(), {who = selected(), say, hold = 3300, href} = {}) {
    clearTimeout(timer);
    if (!approved[who].includes(pose)) pose=0;
    now = {who, pose};
    pet.classList.toggle('mini', store.mini);
    if (!store.mini) display(who, pose);
    menu.setAttribute('aria-label','唤醒了了');
    actor.setAttribute('aria-label','打开了了的衣橱');
    const words = say || '';
    if(words)spoke=performance.now();
    bubble.textContent = words;
    if (href) { bubble.href = href; bubble.target = '_blank'; bubble.rel = 'noopener noreferrer'; }
    else bubble.removeAttribute('href');
    fitBubble();
    if (store.mini) return;
    meet(who, pose);
    if (drag || (pose===resting() && !say)) return;
    // 单次动作结束后恢复这套衣服的首个姿势。
    timer = setTimeout(() => show(), hold);
  }
  function fitBubble() {
    if (!bubble.textContent || store.mini) return;
    bubble.style.bottom='';
    const half = bubble.offsetWidth / 2 + 6;
    if(docked.matches&&!drag&&!pet.style.left){
      let up=4;
      for(const el of document.querySelectorAll('#home .reel,#home .actions')){
        const r=el.getBoundingClientRect(),top=pet.getBoundingClientRect().top;
        if(r.width&&r.bottom>top-up-bubble.offsetHeight&&r.top<top)up=Math.max(up,top-r.top+6);
      }
      bubble.style.bottom='calc(100% + '+Math.min(up,Math.max(4,pet.getBoundingClientRect().top-bubble.offsetHeight-52))+'px)';
    }
    bubble.style.left = Math.max(half - pet.offsetLeft, Math.min(pet.offsetWidth / 2, innerWidth - half - pet.offsetLeft)) + 'px';
  }

  let refitting=0;
  addEventListener('scroll',()=>{
    if(!docked.matches||drag||!bubble.textContent||refitting)return;
    refitting=requestAnimationFrame(()=>{refitting=0;fitBubble()});
  },{passive:true});

  // ================= 自动台词：有冷却，排着说 =================
  let spoke = -Infinity, isLive = false;
  const due = (key, gap) => Date.now() - (Number(store.said[key]) || 0) > gap;
  function auto(key, gap, pose, options) {
    if (Cicada93.busy || store.mini || drag || running || count || document.hidden || document.querySelector('dialog[open]') || bubble.textContent || panel.open || !due(key, gap)) return false;
    // 开播和深夜提醒更要紧，不用等上一句的冷却
    if (key !== 'live' && key !== 'late' && performance.now() - spoke < QUIET) return false;
    if (performance.now() - spoke < 3500) return false;
    spoke = performance.now();
    store.said[key] = Date.now();
    save();
    show(pose, {hold: 5200, ...options});
    return true;
  }
  function chat() {
    if (isLive && auto('live', AGAIN.live, 1, {say: '了了开播了', hold: 4500, href: 'https://www.huya.com/31460383'})) return;
    const d=new Date(), hr=d.getHours();
    if(hr>=1&&hr<5&&auto('late',AGAIN.late,0,{say:'晚安，知了。'}))return;
    if(d.getMonth()===11&&[24,25].includes(d.getDate())&&auto('fest',AGAIN.fest,1,{say:'知了，圣诞快乐！'}))return;
    const page=location.hash.split('/')[1]?.split('?')[0];
    const lines={archive:'还记得佛山那次见面吗？',gallery:'最喜欢哪一张？',wall:'知了，见字如面。'};
    if(lines[page])auto('page.'+page,AGAIN.page,0,{say:lines[page],hold:3400});
  }
  addEventListener('hashchange', () => setTimeout(chat, 900));
  setTimeout(chat, 2600);
  setInterval(() => { if (document.hidden) return; chat(); }, 30000);

  function live(on) {
    if (on && !isLive && live.known) delete store.said.live; // 亲眼看到开播，马上说
    live.known = true;
    isLive = on;
    pet.classList.toggle('is-live', on);
    if (on) chat();
  }

  // ================= 图鉴 =================
  const ALL = Object.values(approved).flat().length;
  function meet(who, pose) {
    const id = who + pose;
    if (store.seen.includes(id)) return;
    store.seen.push(id);
    const done = store.seen.length === ALL && !store.full;
    if (done) store.full = true;
    save();
    if (panel.open) drawBook();
    if (done) setTimeout(() => show(1, {say: '都被你找到啦！', hold: 7000}), 2200);
  }
  const book = panel.querySelector('.pet-book');
  function drawBook() {
    panel.querySelector('.pet-count').textContent = `${store.seen.length} / ${ALL}`;
    panel.querySelector('.pet-medal').hidden = !store.full;
    const cells = [];
    for (const who of Object.keys(names)) for (const i of approved[who]) {
      const got = store.seen.includes(who + i);
      cells.push(`<li class="${got ? '' : 'is-new'}"><span role="img" aria-label="${got ? `${names[who]} · ${poses[who][i]}` : '还没见过'}" style="background-image:${thumb(who)};background-position:${spot(i,who)};${fitLiaoPet(who,i)}"></span></li>`);
    }

  book.innerHTML = cells.join('');
  }

  // ================= 菜单 =================
  addEventListener('storage',e=>{
    if(e.key!==KEY||!e.newValue)return;
    try{
      const next=JSON.parse(e.newValue);
      if(!Object.hasOwn(names,next.mode)&&next.mode!=='auto')return;
      Object.assign(store,{mode:next.mode,rest:approved[next.mode]?.includes(next.rest)?next.rest:0});
      if(Array.isArray(next.seen))store.seen=[...new Set([...store.seen,...next.seen])].filter(validSeen);
      show();if(panel.open){fitting=selected();drawPanel();preview(resting())}
    }catch{}
  });
  const list = panel.querySelector('.choices');
  const glyphs=['M3 7h4c6 0 4 10 10 10h4m-4-4 4 4-4 4M3 17h4q2 0 3-2m4-6q1-2 3-2h4m-4-4 4 4-4 4','M3 11l9-8 9 8M6 9v11h12V9M10 20v-6h4v6','M4 6l8 8 8-8M5 19h14'];
  list.querySelectorAll('.pet-options button').forEach((b,i)=>b.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"><path d="'+glyphs[i]+'"/></svg>'));
  function drawPanel() {
    for(const group of list.querySelectorAll(".pet-list"))group.innerHTML = Object.keys(names).filter(k=>!!window.liaoLooks.find(x=>x.k===k).full===group.classList.contains("looks986")).map(k =>
      `<button type="button" data-mode="${k}"><span style="background-image:${thumb(k)};${fitLiaoPet(k,0)}"></span>${names[k]}</button>`).join('');
    choices();drawPoses();
    drawBook();
  }
  const choices = () => panel.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === store.mode));
  let fitting,action;
  let fav=[];try{fav=JSON.parse(localStorage.getItem('ll-favs')||'[]')}catch{}
  const film=$('#moment'),replay=$('#replay'),original=$('#source'),outfit=$('#outfit');
  let serial=0;
  function stopFilm(){
    serial++;
    film.pause();film.hidden=true;film.removeAttribute('src');film.load();
    outfit.hidden=false;replay.textContent='回看动作';replay.disabled=false;
  }
  panel.addEventListener('close',stopFilm);
  replay.onclick=async()=>{
    if(!film.hidden)return stopFilm();
    const ticket=++serial;
    replay.disabled=true;replay.textContent='加载中…';
    try{
      film.src='/stars/liaoliao/picks/'+fitting+action+'.mp4';film.muted=true;
      await film.play();
      if(ticket!==serial)return;
      film.hidden=false;outfit.hidden=true;
      replay.textContent='看立绘';
    }catch{
      if(ticket===serial){stopFilm();replay.textContent='重新播放'}
    }finally{if(ticket===serial)replay.disabled=false}
  };
  function preview(i){
    action=i;
    const k=fitting;
    stopFilm();
    const look=window.liaoLooks.find(x=>x.k===k),t=Math.floor(look.ts[i]);
    panel.dataset.body=look.full?'full':'bust';
    $('#poseTitle').textContent=look.full?'动作':'神态';
    original.href='https://www.bilibili.com/video/'+look.id+'/?t='+t;
    original.textContent='原片 '+String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')+' ↗';
    outfit.style.cssText="background-image:url('"+("AGH".includes(k)?source(k):"/stars/liaoliao/assets/pet-"+k+".webp")+"');background-position:"+spot(i,k)+";"+fitLiaoPet(k,i);
    $('#outfitName').textContent=names[k];$('#expression').textContent=poses[k][i];
    liked986();reveal986();
    list.querySelectorAll('.pet-list button').forEach(b=>{b.setAttribute('aria-label',names[b.dataset.mode]);b.setAttribute('aria-pressed',b.dataset.mode===k)});
    poseBox.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.act===i));
  }
  const motion986=()=>!document.hidden&&(document.documentElement.hasAttribute('data-preview-motion')||!matchMedia('(prefers-reduced-motion: reduce)').matches);
  function liked986(){
    const liked=fav.includes(fitting);
    $('#heart').textContent=liked?'♥ 已收藏':'♡ 收藏';
    $('#heart').setAttribute('aria-pressed',liked);
    list.querySelectorAll('.pet-list button').forEach(b=>b.classList.toggle('liked',fav.includes(b.dataset.mode)));
  }
  function reveal986(){
    if(!panel.open||!motion986())return;
    for(const el of [outfit,panel.querySelector('.look-caption')]){
      el.getAnimations().filter(a=>a.id==='preview986').forEach(a=>a.cancel());
      el.animate([{opacity:.35,translate:'0 5px'},{opacity:1,translate:'0 0'}],{id:'preview986',duration:320,easing:'cubic-bezier(.21,.74,.22,1)'});
    }
  }
  $('#heart').onclick=()=>{
    fav=fav.includes(fitting)?fav.filter(k=>k!==fitting):[...fav,fitting];
    try{localStorage.setItem('ll-favs',JSON.stringify(fav))}catch{}
    liked986();
  };
  $('#wear').onclick=()=>{clearStory();resetTaps();store.mode=fitting;store.rest=action;save();panel.close();show(action)};
  panel.addEventListener('click', event => {
    if (event.target === panel) return panel.close();
    const b = event.target.closest('[data-mode]');
    if (!b) return;
    if(b.dataset.mode!=="auto"){if(fitting===b.dataset.mode)return;fitting=b.dataset.mode;drawPoses();preview(fitting===selected()?resting():fitting==="H"?1:0);return}
    clearStory();resetTaps();store.mode = b.dataset.mode;fitting=selected();panel.close();
    drawPoses();
    choices();
    save();
    show();
  });
  const poseBox = panel.querySelector('.pet-poses');
  function drawPoses(){
    const who=fitting||selected();
    poseBox.style.gridTemplateColumns='repeat('+Math.min(3,approved[who].length)+',minmax(0,1fr))';
    poseBox.innerHTML=poses[who].map((p,i)=>!approved[who].includes(i)?'':'<button type="button" data-act="'+i+'"><span style="background-image:'+thumb(who)+';background-position:'+spot(i,who)+';'+fitLiaoPet(who,i)+'"></span>'+p+'</button>').join('');
  }
  poseBox.onclick = event => {
    const b = event.target.closest('[data-act]');
    if (b && (action!==Number(b.dataset.act)||!film.hidden)) preview(Number(b.dataset.act));
  };
  let drowsy,sleep,anchor=null;
  function pauseIdle(){
    clearTimeout(drowsy);clearTimeout(sleep);pet.classList.remove('drowsy931');
  }
  function resetIdle(){
    pauseIdle();
    if(store.mini||panel.open||drag)return;
    drowsy=setTimeout(()=>{if(!panel.open&&!drag)pet.classList.add('drowsy931')},10000);
    sleep=setTimeout(()=>{
      if(store.mini||drag||panel.open)return;
      if(Cicada93.busy||running||count||waiting>performance.now())return resetIdle();
      hide(true);
    },15000);
  }
  function align(){
    if(!anchor||docked.matches)return;
    const size=parseFloat(getComputedStyle(pet).getPropertyValue('--size'))||138;
    const height=Math.max(80,actor.offsetHeight||parseFloat(getComputedStyle(actor).height)||size);
    const w=Math.max(80,height*.68)/2,h=height/2;
    const x=Math.max(w,Math.min(document.documentElement.clientWidth-w,anchor.x));
    const y=Math.max(40+h,Math.min(innerHeight-h-6,anchor.y));
    place(x-pet.offsetWidth/2,y-pet.offsetHeight/2);
  }
  function rememberPosition(){
    if(docked.matches)return;
    const r=pet.getBoundingClientRect();anchor={x:r.x+r.width/2,y:r.y+r.height/2};align();
  }
  function restorePosition(){
    if(docked.matches)home();else align();
  }
  panel.addEventListener('close',resetIdle);
  panel.addEventListener('pointerdown',pauseIdle);
  actor.addEventListener('pointerenter',resetIdle);
  actor.addEventListener('pointerdown',pauseIdle);
  actor.addEventListener('pointerup',resetIdle);
  actor.addEventListener('pointercancel',resetIdle);
  actor.addEventListener('keydown',resetIdle);
  let bugDrag,skipWake=false;
  menu.addEventListener('pointerdown',e=>{
    if(e.button!==0||!store.mini||bugDrag)return;
    if(Cicada93.busy)Cicada93.cancel();
    clearTimeout(back);skipWake=false;
    bugDrag={id:e.pointerId,x:e.clientX,y:e.clientY,left:pet.offsetLeft,top:pet.offsetTop};
    menu.setPointerCapture(e.pointerId);
  });
  menu.addEventListener('pointermove',e=>{
    if(!bugDrag||bugDrag.id!==e.pointerId)return;
    const dx=e.clientX-bugDrag.x,dy=e.clientY-bugDrag.y;
    if(!skipWake&&Math.hypot(dx,dy)<(docked.matches?12:6))return;
    skipWake=true;pet.classList.add('carried');
    place(bugDrag.left+dx,bugDrag.top+dy);
  });
  function dropBug(e){
    if(!bugDrag||bugDrag.id!==e.pointerId)return;
    bugDrag=null;pet.classList.remove('carried');
    if(skipWake){rememberPosition();headHome(1200)}
    Cicada93.measure();
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])menu.addEventListener(type,dropBug);
  menu.onclick = e => {
    if(skipWake&&e.detail){skipWake=false;return}
    clearTimeout(back);
    if(Cicada93.busy)Cicada93.cancel();
    if(store.mini){
      Cicada93.shift(true,prepare(source(selected()),'high'),()=>{
       store.mini=false;show();restorePosition();resetIdle();actor.focus({preventScroll:true});
      });return;
    }
    resetTaps();
    show();
    warmChoices();
    fitting=selected();drawPanel();preview(resting());
    pauseIdle();panel.showModal();panel.scrollTop=0;reveal986();
  };
  function hide(auto=false){
    pauseIdle();clearTimeout(back);
    clearStory();resetTaps();panel.close();
    Cicada93.shift(false,prepare(currentSrc||source(selected())),()=>{
     store.mini=true;show();restorePosition();pauseIdle();Cicada93.measure();if(!auto)menu.focus({preventScroll:true});
    });
  }
  panel.querySelector('#petMin').onclick = ()=>hide();
  panel.querySelector('#petReset').onclick = () => { home(); panel.close(); show(); };

  // ================= 位置 =================
  function home() { anchor=null;pet.style.removeProperty('left'); pet.style.removeProperty('top'); fitBubble(); }
  function place(x, y) {
    pet.style.left = Math.max(0, Math.min(innerWidth - pet.offsetWidth, x)) + 'px';
    pet.style.top = Math.max(40, Math.min(innerHeight - pet.offsetHeight - 6, y)) + 'px';
    fitBubble();
  }
  function clamp() { if(anchor&&!docked.matches){align();Cicada93.measure();return}if (pet.style.left) place(pet.offsetLeft, pet.offsetTop); else fitBubble(); }
  addEventListener('resize', clamp);
  // 跨标签同步造型和图鉴，唤醒状态只在当前页面生效。
  function sleepOnEntry(){
    Cicada93.cancel();pauseIdle();clearTimeout(back);resetTaps();
    if(panel.open)panel.close();
    store.mini=true;show();restorePosition();Cicada93.measure();
  }
  docked.addEventListener('change',()=>{home();if(!panel.open)sleepOnEntry()});
  addEventListener('hashchange',()=>{
    const next=route986();
    if(next!==currentPage986){currentPage986=next;sleepOnEntry()}
  });
  // 先挪到位，再从原来的地方跑过去
  function glide(move, ms = 700) {
    const a = pet.getBoundingClientRect();
    move();
    const b = pet.getBoundingClientRect();
    if (!reduced.matches) pet.animate([{transform: `translate(${a.left - b.left}px,${a.top - b.top}px)`}, {transform: 'none'}], {duration: ms, easing: 'cubic-bezier(.4,.1,.3,1)'});
  }
  // 手机和平板上没有空白处可待，放下后说完话就自己走回底栏
  let back;
  function headHome(wait) {
    clearTimeout(back);
    if (docked.matches) back = setTimeout(() => { if (!drag) glide(home); }, wait);
  }

  // ================= 拖动 =================
  // 拖动只合成位移，放下时才写回布局坐标。
  let dragFrame = 0;
  function movePet() {
    dragFrame = 0;
    const {left, top, xNext, yNext, width, half} = drag;
    pet.style.translate = (xNext - left) + 'px ' + (yNext - top) + 'px';
    const center = xNext + width / 2;
    const offset = Math.max(half - center, Math.min(0, innerWidth - half - center));
    bubble.style.translate = offset + 'px';
  }
  function finishDrag() {
    cancelAnimationFrame(dragFrame);
    dragFrame = 0;
    if (drag.moved) {
      pet.classList.remove('carried');
      pet.style.translate = bubble.style.translate = '';
      place(drag.xNext, drag.yNext);rememberPosition();
    }
    drag = null;resetIdle();
  }
  // Per-look stills: tap on head, picked up, released, photo, double tap.
  const reactions={H:[1,0,1,1,0],G:[1,0,1,1,0],C:[3,4,1,2,5],A:[0,2,1,1,2],B:[1,1,0,0,1],D:[0,1,0,0,1],E:[1,0,1,1,0],F:[1,1,0,0,1]};
  const react=(slot,options)=>show(reactions[selected()][slot],options);
  let waiting=0,sequence=0;
  function clearStory(){waiting=0;clearTimeout(sequence);delete pet.dataset.laptop}
  function unlock(){
    clearStory();
    pet.dataset.laptop='open';sequence=setTimeout(clearStory,3900);
    show(now.pose===0?1:0,{say:'想起来了！终于登进去了。',hold:3900});
  }
  function forget(complete){
    clearStory();
    waiting=performance.now()+8500;pet.dataset.laptop='locked';sequence=setTimeout(clearStory,8500);
    react(0,{say:'等等……电脑密码是多少来着？',hold:8500});
    if(complete){clearTimeout(sequence);sequence=setTimeout(unlock,1550)}
  }
  panel.addEventListener('close',clearStory);
  addEventListener('hashchange',clearStory);
  let pendingCloset;
  const cancelCloset=()=>{clearTimeout(pendingCloset);pendingCloset=null};
  addEventListener('hashchange',cancelCloset);
  actor.onpointerdown = e => {
    if (e.button !== 0 || drag || running) return;
    if(Cicada93.busy)Cicada93.cancel();
    actor.setPointerCapture(e.pointerId);
    if (!count) clearTimeout(timer);
    clearTimeout(back);
    clearTimeout(settle);
    drag = {id: e.pointerId, x: e.clientX, y: e.clientY, left: pet.offsetLeft, top: pet.offsetTop};
  };
  actor.onpointermove = e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 14 : 8)) return;
    if (!drag.moved) { drag.moved=true; cancelCloset();resetTaps();clearStory();pet.classList.add('carried');react(1); }
    if (!drag.width) {
      drag.width = pet.offsetWidth;
      drag.height = pet.offsetHeight;
      drag.half = bubble.offsetWidth / 2 + 6;
      bubble.style.left = '50%';
    }
    drag.xNext = Math.max(0, Math.min(innerWidth - drag.width, drag.left + dx));
    drag.yNext = Math.max(40, Math.min(innerHeight - drag.height - 6, drag.top + dy));
    dragFrame ||= requestAnimationFrame(movePet);
  };
  actor.onpointerup = e => {
    if (drag?.id !== e.pointerId) return;
    const moved = drag.moved;
    finishDrag();
    if (!moved) {
      const head=e.clientY < actor.getBoundingClientRect().top + actor.offsetHeight * .35;
      if(pendingCloset){cancelCloset();tap(head);tap(head)}
      else if(count||waiting>performance.now())tap(head);
      else pendingCloset=setTimeout(()=>{pendingCloset=null;if(!drag&&!document.querySelector('dialog[open]'))menu.click()},230);
      return;
    }
    const text = photoUnder(e.clientX, e.clientY);
    if(text){
      const lines={
        '草地上的晨光':'这一片草地，好想躺一会儿。','清晨的风':'风一吹，头发又乱啦。',
        '青花与绿叶':'青花配绿叶，刚刚好。','院子里的光':'院子里有一小块晴天。','夏日花影':'花影也来合照了。',
        '逆光的傍晚':'追上最后一点夕阳啦。','暮色渐浓':'天快黑了，再走一会儿？','窗边的侧影':'窗边的光刚好。',
        '冬夜的星光':'挑颗星星，许个愿吧。','暖灯':'给晚来的知了留盏灯。','夜色中回头':'回头看看，原来你还在。','灯下的眼神':'晚安，明天见。',
        '回眸':'一回头，就看见你了。','树影落在发梢':'这张，连头发都晒到了太阳。','青白旗袍':'这件旗袍和院子里的绿叶好配。','圣诞鹿角':'鹿角戴歪了没有？','了了的小档案':'从佛山那天说起吧。'};
      react(3,{say:lines[text]||'「'+text+'」，你也喜欢这张吗？',hold:4400});
    }
    else react(2,{hold:2050});
    headHome(text ? 4600 : 2400);
  };
  actor.onlostpointercapture = e => {
    if (drag?.id !== e.pointerId) return;
    finishDrag();
    if (count) settleTaps();
    else { show(); headHome(600); }
  };
  function photoUnder(x, y) {
    for (const el of document.elementsFromPoint(x, y)) {
      const shot = el.closest('.m-shot,.g-shot,.m-first,.a-card');
      if (!shot || pet.contains(el)) continue;
      const text = (shot.querySelector('.m-cap,:scope>span,.g-by b')?.textContent || shot.querySelector('img')?.alt || '').trim();
      const name = shot.matches('.m-first,.a-card') ? '了了的小档案' : text;
      return name.length > 14 ? name.slice(0, 13) + '…' : name;
    }
    return '';
  }

  // 连点时即时显示次数，长连击留出更长的换手时间。
  let count = 0, startedAs, settle;
  const combo = document.createElement('span');
  combo.className = 'pet-combo';
  combo.setAttribute('aria-hidden', 'true');
  actor.append(combo);
  function resetTaps() {
    count = 0;
    clearTimeout(settle);
    combo.textContent = '';
  }
  function settleTaps() {
    clearTimeout(settle);
    settle = setTimeout(() => {
      const n = count;
      resetTaps();
      if (n > 3) play(n);
    }, count >= 7 ? 1000 : SETTLE);
  }
  function tap(onHead) {
    if (running) return;
    if(waiting>performance.now()){resetTaps();unlock();return}
    count++;
    combo.textContent = '×' + count;
    if (count === 1) startedAs = now.who;
    clearTimeout(settle);
    clearTimeout(timer);
    // 前三次松手立即回应。需要区分最终次数的彩蛋等连击结束，只触发一次。
    if (count <= 3) play(count, onHead);
    if(count>RUSH){resetTaps();react(0,{say:'歇一会儿嘛。'});return}
    settleTaps();
  }
  actor.onclick = e => { if (!e.detail && !running && !Cicada93.busy) { cancelCloset();menu.click(); } };

  function play(n,head){
    if(n===1&&head)return react(0,{say:({A:'头发又乱啦。',B:'等我理一下头发。',C:'看这边！',D:'嗯？',E:'眼镜要掉啦。',F:'嗯？',H:'不好意思，来晚啦！',G:'嗨，知了。'})[selected()]});
    if(n===1)return show(approved[selected()][(now.pose+1)%approved[selected()].length],{hold:2700});
    if(n===2)return react(4,{say:'在呢！'});
    if(n===3)return react(2,{say:'知了知了，听见啦。'});
    if(n===5||n===6)return forget(n===6);
    if(n>=10)return react(0,{say:'口水巾都要用完了……'});
    react(1,{say:'慢一点，慢一点。'});
  }
  new MutationObserver(() => {
    clearStory();if(store.mode==='auto'){show();if(panel.open)drawPoses()}
  }).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
  show();

  // 别的页面做成了什么事，来这里说一声；这是访客自己触发的，不受冷却限制
  const cheer = text => { if (!store.mini) { spoke = performance.now(); show(1, {say: text, hold: 4600}); } };
  return {cheer, live};
})();
