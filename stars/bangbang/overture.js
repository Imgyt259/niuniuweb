// 大厅的四个状态共用一个时钟。跨页、重排和取消时统一清理动画与指针捕获。
(() => {
  const box=document.querySelector('#overture'),sky=box.querySelector('.sky');
  const tray=box.querySelector('.slides'),panel=box.querySelector('.darkroom');
  const initial=Luna.first;
  const swarm=initial?.swarm||Luna.createSwarm(sky,box.querySelector('.dust'));

  const bloom=box.querySelector('.bloom');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const live=document.querySelector('#flight-live'),stats=document.querySelector('.live-text');
  const ease='cubic-bezier(.22,1,.36,1)';
  const slides=Array.from(box.querySelectorAll('.slide'));
  // 圣诞两天中央换成圣诞照片，展开后正好接上圣诞景。
  if(dayCycle.festive(new Date())){
    slides[0].dataset.file='hero-christmas-640.webp';
    slides[0].dataset.color='#efcdbc';
    slides[0].querySelector('img').style.objectPosition='50% 34%';
  }
  Luna.routes=slides.map(el=>[el.getAttribute('aria-label'),el.dataset.page,el.dataset.file,
    el.querySelector('img').style.objectPosition,el.dataset.color]);
  const beacon=initial?.beacon||Luna.prism();
  beacon.classList.add('beacon');
  if(!initial)box.append(beacon);
  let w,h,skyBottom,frameId=0,last=0,photo,flight,press,animation;
  const state=()=>box.dataset.state;
  const setState=name=>box.dataset.state=name;
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const pointer=e=>({x:e.clientX,y:e.clientY});

  // Idle：只在大厅可见时申请下一帧。减少动态效果模式只绘制静帧。
  function stop(){cancelAnimationFrame(frameId);frameId=0}
  function run(){
    if(frameId||!box.open||document.hidden||reduced.matches||state()==='bloom')return;
    last=performance.now();frameId=requestAnimationFrame(frame);
  }
  function frame(now){
    frameId=0;
    if(!box.open||document.hidden)return;
    // 高频屏不重复更新翼层。远景与近景共用同一时间基准。
    if(now-last<14){frameId=requestAnimationFrame(frame);return}
    const dt=Math.min(.055,(now-last)/1000);
    last=now;
    if(state()==='seeking')seek(dt);
    if(!box.open||state()==='bloom')return;
    swarm.tick(dt,flight);
    frameId=requestAnimationFrame(frame);
  }
  function reset(){
    stop();animation?.cancel();animation=null;
    if(press?.el.hasPointerCapture(press.id))press.el.releasePointerCapture(press.id);
    if(guide){
      guide.getAnimations({subtree:true}).forEach(a=>a.cancel());
      sky.append(guide);guide=null;
    }
    sky.getAnimations({subtree:true}).forEach(a=>a.cancel());
    restore();
    photo?.el.classList.remove('empty');photo?.img.remove();
    box.querySelector('.contact-ring')?.remove();
    box.querySelector('.arc')?.remove();


    delete box.dataset.prepare;
    box.classList.remove('developing');delete box.dataset.destination;
    bloom.getAnimations().forEach(a=>a.cancel());bloom.replaceChildren();
    bloom.style.opacity=0;swarm.cursor.on=false;
    press=photo=flight=flightImage=null;setState('idle');
  }
  function restoreOrder(){
    center.replaceChildren(slides[0]);
    tray.replaceChildren(...slides.slice(1));
  }
  function layout(){
    if(!box.open)return;
    if(landing){leave();return}
    reset();restoreOrder();w=box.clientWidth;h=box.clientHeight;
    skyBottom=panel.getBoundingClientRect().top-8;
    stage=measure(center.firstElementChild);const point=Luna.corner(stage);
    beacon.style.left=point.x+'px';beacon.style.top=point.y+'px';
    swarm.resize(w,skyBottom,stage);swarm.tick(0);run();
  }
  function enter(){
    if(box.open||document.querySelector('dialog[open]'))return;
    // 交换只属于本次镜头，返回时按原始顺序复位，复用已加载的图。
    panel.querySelector('p').textContent='轻点中央照片进入主页，或选择下方一幕';
    box.showModal();box.focus();layout();sharpen();dayCycle.hall.meet();

    if(!reduced.matches){
      const initial=document.documentElement.hasAttribute('data-arriving');
      if(!initial)box.animate([{opacity:0},{opacity:1}],{duration:440,easing:ease});
    }
    document.documentElement.removeAttribute('data-arriving');
  }
  Luna.enter=enter;
  box.addEventListener('pointermove',e=>{
    if(e.pointerType==='mouse')Object.assign(swarm.cursor,pointer(e),{on:e.clientY<skyBottom});
  },{passive:true});
  box.onpointerleave=()=>swarm.cursor.on=false;

  // 一张在中央，另五张在托盘。交换仅在当前转场中生效。
  const center=box.querySelector('.featured');
  let stage,old;
  function measure(el){
    const slot=el.querySelector('.slot');
    const r=slot.getBoundingClientRect();
    return {x:r.left+r.width/2,y:r.top+r.height/2,width:slot.offsetWidth,height:slot.offsetHeight};
  }
  function transform(p,angle,scale){
    return 'translate3d('+(p.x-p.width/2)+'px,'+(p.y-p.height/2)+'px,0) rotate('+angle+'rad) scale('+scale+')';
  }
  function place(p,x,y,scale,tilt){
    Object.assign(p,{x,y,scale,tilt});
    p.img.style.transform=transform(p,tilt,scale);
  }
  function lift(el,start=measure(el)){
    const img=el.querySelector('img').cloneNode();
    img.className='tossed';
    img.style.width=stage.width+'px';img.style.height=stage.height+'px';
    box.insertBefore(img,bloom);el.classList.add('empty');
    const item={el,img,start,width:stage.width,height:stage.height};
    place(item,start.x,start.y,start.width/stage.width,el.parentNode===center?-.18:0);
    return item;
  }
  function restore(){
    old?.el.classList.remove('empty');old?.img.remove();old=null;
    for(const b of sky.querySelectorAll('[data-motion]'))delete b.dataset.motion;
  }
  function commit(){
    if(!old||old.returned)return;
    tray.insertBefore(old.el,photo.el);center.append(photo.el);
    old.returned=true;
    old.el.classList.remove('empty');old.img.remove();
  }
  // 选中照片后，分别找离它和中央旧照最近的两只蝶。
  function grip(item,side){
    const a=item.tilt,x=side*item.width*.37*item.scale,y=-item.height*.48*item.scale;
    return {x:item.x+x*Math.cos(a)-y*Math.sin(a),y:item.y+x*Math.sin(a)+y*Math.cos(a)};
  }
  function carrier(item,side,exclude){
    const target=item.el.parentNode===center&&!old?Luna.corner(item):grip(item,side);
    const b=swarm.nearest(target,exclude);
    b.el.dataset.motion='seeking';
    return {b,item,side,target,x:b.x,y:b.y,z:b.z,angle:b.angle,from:{...item}};
  }
  function exchange(el){
    const direct=el.parentNode===center;
    const previous=direct?null:measure(center.firstElementChild);
    if(state()==='idle'){photo=lift(el);setState('drop')}
    if(!direct)old=lift(center.firstElementChild,previous);
    if(reduced.matches){transition();return}
    const up=carrier(photo,-1),down=old?carrier(old,1,up.b):null;
    const full=new Image();flightImage=full;
    full.src=dayCycle.large(el.dataset.file.replace('-640.webp',''));
    full.decode().catch(()=>{});
    if(old){
      const trace=Luna.trace(photo.start,stage);
      box.append(trace);
      trace.animate([{opacity:0},{opacity:.42,offset:.55},{opacity:0}],{duration:1550}).onfinish=()=>trace.remove();
    }
    // 近蝶只做小幅试探，远蝶有足够时间转身滑行。第二只略晚起飞。
    const reach=Math.max(distance(up,up.target),down?distance(down,down.target):0);
    const duration=direct?720:clamp(740+reach*.62,870,1430);
    flight={photo,up,down,pull:0,elapsed:0,duration};
    if(direct)box.dataset.prepare='1';
    setState('seeking');
    document.dispatchEvent(new Event('hall-enter'));
  }
  function bind(el){
    el.onpointerdown=e=>{
      if(state()!=='idle'||press||!e.isPrimary||e.button!==0)return;
      press={el,id:e.pointerId,...pointer(e)};
      el.setPointerCapture(e.pointerId);
    };
    el.onpointermove=e=>{
      if(press?.id!==e.pointerId||el.parentNode===center)return;
      const p=pointer(e);
      if(!photo&&distance(p,press)>7){photo=lift(el);setState('drop')}
      if(photo)place(photo,p.x,p.y,photo.start.width/stage.width*1.08,-.06);
    };
    el.onpointerup=e=>{
      if(press?.id!==e.pointerId)return;
      press=null;
      if(reduced.matches&&!photo)return; // 等本次 click 派发后再关大厅，防止触屏穿透。
      if(photo&&(e.clientY>=skyBottom||e.clientX<0||e.clientX>w||e.clientY<0)){layout();return}
      if(photo){
        const half=photo.scale*photo.width*.55;
        place(photo,clamp(photo.x,half,w-half),clamp(photo.y,half,skyBottom-half),photo.scale,photo.tilt);
      }
      exchange(el);
    };
    el.onpointercancel=el.onlostpointercapture=e=>{
      if(press?.id===e.pointerId){layout()}
    };
    el.onclick=e=>{if((e.detail===0||reduced.matches)&&state()==='idle')exchange(el)};
  }
  // 先保留 HTML 中的原照预览，网络慢或请求失败也不显示空相纸。
  // 打开大厅时才取清晰图；省流时只取中央那张。
  let sharpened=false;
  function sharpen(){
    if(sharpened)return;
    sharpened=true;
    for(const el of slides){
      const main=el.dataset.page==='home';
      if(dayCycle.thrifty&&!main)continue;
      const img=el.querySelector('img'),sharp=new Image();
      sharp.fetchPriority=main?'high':'auto';
      sharp.src='/stars/bangbang/assets/'+el.dataset.file;
      sharp.decode().then(()=>{img.src=sharp.src}).catch(()=>{});
    }
  }
  slides.forEach(bind);
  if(box.open)sharpen();

  // 先靠近照片，再夹住上缘。两条弧线朝相反方向错开，倾角滞后于位移。
  const smooth=t=>t*t*(3-2*t);
  const blend=(a,b,t)=>a+(b-a)*t;
  function move(c,t,carry,up){
    const {b,target,item,from,side}=c;
    const approach=smooth(t);
    const lift=Math.sin(Math.PI*approach);
    const arcSize=clamp(distance(c,target)*.18,12,72);
    b.x=blend(c.x,target.x,approach)+lift*side*Math.min(w*.07,arcSize);
    b.y=blend(c.y,target.y,approach)-lift*Math.min(h*.055,arcSize*.78);
    b.angle=blend(c.angle,side*.23,approach)+side*.25*lift;
    b.z=blend(c.z,clamp(92/b.span,.74,1.32),approach);
    if(carry<=0||!old)return;
    const p=smooth(carry),arc=Math.sin(Math.PI*p);
    const end=up?stage:photo.start;
    const x=blend(from.x,end.x,p)+side*Math.min(stage.width*.7,w*.17)*arc;
    const y=blend(from.y,end.y,p)-arc*h*.061;
    const tilt=blend(from.tilt,up?-.18:0,p)+side*.095*arc*Math.sin(4*carry);
    place(item,x,y,blend(from.scale,end.width/stage.width,p),tilt);
    const anchor=grip(item,side);
    b.x=anchor.x;b.y=anchor.y;b.angle+=side*.24*arc*Math.cos(carry*Math.PI);
  }
  function seek(dt){
    const {up,down,duration}=flight;
    // 只累计可见帧时间，资源加载或切回标签页时不会瞬移。
    const elapsed=flight.elapsed+=dt*1000;
    const t=clamp(elapsed/duration,0,1);
    if(!down){
      const step=t<.32?'1':t<.66?'2':'3';
      if(box.dataset.prepare!==step)box.dataset.prepare=step;
    }
    const liftAt=duration+145,travel=1240,settle=650;
    const carry=clamp((elapsed-liftAt)/travel,0,1);
    move(up,t,carry,true);
    if(down){
      const follow=clamp((elapsed-155)/(duration-90),0,1);
      const returnAt=liftAt-65,returnTime=1180;
      const back=clamp((elapsed-returnAt)/returnTime,0,1);
      move(down,follow,back,false);
      if(back===1)commit();
      const release=smooth(clamp((elapsed-returnAt-returnTime)/620,0,1));
      down.b.y-=release*Math.min(108,h*.15);
      down.b.x+=release*32;
    }
    // 放好照片后，引路蝶沿左缘滑向光源，群蝶再依次汇入。
    const arrive=elapsed-(down?liftAt+travel:duration);
    flight.focus=Luna.corner(photo);
    flight.pull=smooth(clamp(down?(arrive+520)/(settle+520):t,0,1));
    if(down&&arrive>0){
      const k=smooth(clamp(arrive/settle,0,1));
      up.b.x=blend(up.b.x,flight.focus.x,k)-Math.sin(k*Math.PI)*stage.width*.18;
      up.b.y=blend(up.b.y,flight.focus.y,k);
    }
    if(arrive>=(down?settle:0)){
      flight.target=flight.focus;
      swarm.tick(0,flight);transition();
    }
  }
  // 在大厅下面先布置真实页面，显影结束后直接交还交互。
  let landing=null,guide=null,flightImage;
  function leave(){
    const route=landing;
    landing=null;
    if(live.open)live.close();
    reset();box.close();
    if(route==='live'){live.showModal();syncLive()}

  }
  function transition(){
    stop();setState('bloom');
    landing=photo.el.dataset.page;
    box.dataset.destination=landing;
    if(landing==='home'){
      window.scrollTo(0,0);
      document.dispatchEvent(new Event('cover-selected'));
    }else if(landing!=='live')location.hash='/'+landing;
    if(reduced.matches){leave();return}
    const {x,y}=flight.target;
    const started=performance.now();
    function ready(){
      if(!box.open||!landing)return;
      const dest=landing==='home'?document.querySelector('#scene-print img:last-child'):
        landing==='live'?live.querySelector('img'):document.querySelector('.chapter-art img');
      if(dest?.getBoundingClientRect().width||landing==='live'){
        unfold(dest,x,y);
      }else if(performance.now()-started<1800)frameId=requestAnimationFrame(ready);
      else leave();
    }
    frameId=requestAnimationFrame(ready);
  }

  // 在同一张原图的坐标系里求两次 object-fit:cover 的取景框。
  // 中间帧只做等比缩放和旋转，人物不会被不同宽高比拉扁。
  function unfold(dest,x,y){
    const home=landing==='home',room=landing==='live';
    if(room){live.show();syncLive()}
    const end=dest.getBoundingClientRect();
    const image=flightImage.naturalWidth?flightImage:photo.img.cloneNode();
    image.removeAttribute('class');
    image.alt='';
    const iw=image.naturalWidth||photo.img.naturalWidth,ih=image.naturalHeight||photo.img.naturalHeight;
    image.style.cssText='width:'+iw+'px;height:'+ih+'px;transform-origin:0 0;max-width:none';

    const border=parseFloat(getComputedStyle(photo.img).borderLeftWidth);
    const start={width:photo.width-border*2,height:photo.height-border*2};
    function crop(rect,position){
      const scale=Math.max(rect.width/iw,rect.height/ih);
      const [u,v]=position.split(' ').map(s=>parseFloat(s)/100);
      const width=rect.width/scale,height=rect.height/scale;
      return {scale,width,height,left:(iw-width)*u,top:(ih-height)*v};
    }
    const a=crop(start,photo.img.style.objectPosition);
    const b=crop(end,room?'50% 43%':getComputedStyle(dest).objectPosition);
    // 固定水墨纹理，仅缩放蒙版外框。图像做反向补偿，取景中心与人物比例独立于扩散速度。
    const width=end.width*1.24,height=end.height*1.24;
    const tx=end.left+end.width/2,ty=end.top+end.height/2;
    bloom.replaceChildren(image);
    bloom.style.cssText='opacity:1;width:'+width+'px;height:'+height+'px;transform-origin:0 0';
    const wash=[],frames=[];
    for(let i=0;i<=36;i++){
      const t=i/36,angle=photo.tilt*(1-t),scale=blend(a.scale,b.scale,t);
      const cx=blend(photo.x,tx,t),cy=blend(photo.y,ty,t);
      const ox=blend(a.left+a.width/2,b.left+b.width/2,t);
      const oy=blend(a.top+a.height/2,b.top+b.height/2,t);
      const flow=1-(1-t)**3;
      const k=blend(.12,1,flow);
      const mx=blend(x,tx,flow)-width*k/2,my=blend(y,ty,flow)-height*k/2;
      wash.push({transform:'translate3d('+mx+'px,'+my+'px,0) scale('+k+')'});
      frames.push({transform:'translate3d('+((cx-mx)/k)+'px,'+((cy-my)/k)+'px,0) rotate('+angle+'rad) scale('+(scale/k)+') translate('+(-ox)+'px,'+(-oy)+'px)'});
    }
    const duration=1740;
    const timing={duration,easing:'cubic-bezier(.32,.08,.22,1)',fill:'both'};
    swarm.depart();
    box.classList.add('developing');
    bloom.animate(wash,timing);
    image.animate(frames,timing);
    const bfly=flight.up.b;
    guide=bfly.el;box.append(guide);
    const dx=end.left+end.width*(w<1024 ? .11 : .06),dy=end.top+end.height*(w<=860&&!home ? .43 : .57);
    const targetSize=Math.min(w*(home ? .11 : .1),h*.17);
    const pose=(px,py,angle,scale)=>'translate3d('+(px-bfly.side/2)+'px,'+(py-bfly.side/2)+'px,0) rotate('+angle+'rad) scale('+scale+')';
    guide.animate([
      {transform:guide.style.transform,opacity:1},
      {transform:pose((x+dx)/2-w*.031,(y+dy)/2-h*.05,.1,bfly.z),opacity:.95,offset:.46},
      {transform:pose(dx,dy,.40,targetSize/bfly.span),opacity:.86,offset:.88},
      {transform:pose(dx,dy,.40,targetSize/bfly.span),opacity:0}
    ],timing);
    for(const {layer,sideSign,part} of bfly.layers){
      const open='skewY('+(-sideSign*.06)+'rad) scaleX(.98)';
      layer.animate([{transform:layer.style.transform},{transform:open,offset:.24},
        {transform:'skewY('+(-sideSign*.22)+'rad) scaleX('+(part ? .29 : .46)+')',offset:.56},{transform:open}],
        {duration:780,iterations:2,easing:'ease-in-out',fill:'both'});
    }
    photo.img.animate([{opacity:1},{opacity:0}],{duration:440,delay:155,fill:'both'});
    animation=bloom.animate([{opacity:1},{opacity:0}],{duration:570,delay:duration-490,fill:'both'});
    animation.onfinish=leave;
  }
  function syncLive(){
    if(live.open)live.querySelector('div').textContent=Array.from(stats.childNodes,n=>n.textContent).join('　');
  }
  new MutationObserver(syncLive).observe(stats,{childList:true});
  live.onclose=()=>{if(!live.open&&!document.querySelector('#home').hidden)enter()};
  const audio=box.querySelector('#hall-audio'),source=document.querySelector('#ambience');
  const clock=box.querySelector('time'),sourceTime=document.querySelector('.chapter time');
  function syncStatus(){
    for(const attr of ['aria-pressed','aria-label'])audio.setAttribute(attr,source.getAttribute(attr));
    audio.disabled=source.disabled;if(sourceTime.textContent)clock.textContent=sourceTime.textContent;
  }
  const observer=new MutationObserver(syncStatus);
  observer.observe(source,{attributes:true});observer.observe(sourceTime,{childList:true});
  audio.onclick=()=>source.click();syncStatus();
  function controls(){
    if(state()!=='idle'){layout();return}
    reset();box.close();document.dispatchEvent(new Event('ink-ready'));
  }
  box.querySelector('.wordmark').onclick=controls;
  box.oncancel=e=>{e.preventDefault();controls()};
  let resizeFrame;
  addEventListener('resize',()=>{
    if(!box.open||resizeFrame)return;
    resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;layout()});
  });
  reduced.addEventListener('change',layout);
  document.addEventListener('visibilitychange',()=>{if(landing){if(document.hidden)leave();return}document.hidden?stop():run()});
  addEventListener('hashchange',()=>{
    if(landing&&location.hash==='#/'+landing)return;
    landing=null;
    if(box.open&&state()==='bloom'){reset();box.close()}
    if(!/^#\/?(home)?$/.test(location.hash)){
      if(box.open){reset();box.close()}
      if(live.open)live.close();
    }
  });
  if(initial){
    const pending=initial.finish();
    delete Luna.first;
    if(box.open){
      layout();
      if(pending)document.addEventListener('DOMContentLoaded',()=>{
        if(box.open&&state()==='idle')pending.click();
      },{once:true});
    }
  }
})();
