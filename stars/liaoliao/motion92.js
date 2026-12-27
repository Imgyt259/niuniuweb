(()=>{
 const doc=document.documentElement,media=matchMedia('(prefers-reduced-motion:reduce)');
 const enabled=()=>!document.hidden&&(doc.hasAttribute('data-preview-motion')||!media.matches);
 const nav=document.querySelector('header nav'), links=[...nav.querySelectorAll('[data-route]')];
 let turns=[];
 const wash=document.createElement('div');
 wash.className='cross92';wash.setAttribute('aria-hidden','true');document.body.append(wash);
 const stopTurn=()=>{turns.forEach(a=>a.cancel());turns=[]};
 media.addEventListener('change',stopTurn);
 window.addEventListener('pagehide',stopTurn);
 const intro={
  home:[['.shot85','focus'],['.copy85','ink'],['.switch85','lift']],
  archive:[['.photo87','focus'],['.identity87 h2','ink'],['.stories87','lift']],
  clips:[['.m-h2','ink'],['.stage88','focus'],['.rail88','lift']],
  gallery:[['.m-h2','ink'],['.leaf89:first-child .portrait89','print',3]],
  submit:[['.m-h2','ink'],['.s-kind','lift',4]],
  wall:[['.m-h2','ink'],['.tools90','lift'],['.w-note','print',3]]
 };
 const order=new Map(links.map((a,i)=>[a.dataset.route,i]));
 function atTop(){
   window.scrollTo({top:0,left:0,behavior:'instant'});
   document.getElementById('glow85').style.setProperty('--sy','0');
 }
 if('scrollRestoration' in history)history.scrollRestoration='manual';
 if(!document.querySelector('#home').hidden)atTop();
 window.turn92=(from,to,draw)=>{
   stopTurn();
   const dir=(order.get(to)??5)>(order.get(from)??5)?1:-1;
   draw();atTop();
   if(!enabled()||from===to||document.querySelector('dialog[open]'))return;
   const host=document.querySelector(to==='home'?'#home':'#bbView');
   const narrow=innerWidth<=860;
   const dx=(narrow?7:13)*dir;
   const ease='cubic-bezier(.19,.75,.21,1)';
   const frames={
     focus:[{opacity:.45,scale:'1.012'},{opacity:1,scale:'1'}],
     ink:[{opacity:.26,transform:'translate3d('+dx+'px,4px,0)'},{opacity:1,transform:'translate3d(0,0,0)'}],
     lift:[{opacity:.3,transform:'translate3d('+dx*.45+'px,7px,0)'},{opacity:1,transform:'translateY(0)'}],
     print:[{opacity:.36,translate:dx+'px 10px'},{opacity:1,translate:'0 0'}]
   };
   // Animate content only. Navigation, player and companion stay mounted.
   for(const [row,[selector,kind,count=1]] of (intro[to]||[['h2','ink']]).entries()){
     const elements=host.querySelectorAll(selector);
     for(let i=0;i<Math.min(count,elements.length);i++){
       const el=elements[i],box=el.getBoundingClientRect();
       if(!box.width||box.top>=innerHeight)continue;
       turns.push(el.animate(frames[kind],{duration:kind==='focus'?460:360,delay:row*32+i*42,easing:ease,fill:'backwards'}));
     }
   }
   turns.push(wash.animate([{opacity:0,transform:'translateX('+(-dir*35)+'%)'},{opacity:.14,offset:.4},{opacity:0,transform:'translateX('+dir*42+'%)'}],{duration:445,easing:'ease-in-out'}));
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopTurn()});
 const dust=document.createElement('div');dust.id='dust92';dust.setAttribute('aria-hidden','true');document.body.append(dust);
 let previous=null,frame=0,cursor=null,carry=0,index=0;
 const clear=()=>{previous=null;carry=0;cancelAnimationFrame(frame);frame=0;dust.replaceChildren()};
 function spark(x,y,dx,dy,burst=false,direction=0){
  if(dust.childElementCount>=14)return;
  const i=document.createElement('i'),theme=doc.dataset.theme,home=document.body.dataset.page==='home';
  const feature=++index%4===0;
  let size=2.4,angle=0,spin=25,alpha=home ? .84 : .55,life=430;
  if(burst){i.className='star92';size=7}
  else if(theme==='sea'){
   if(feature){i.className='leaf988';size=9;angle=-30;spin=86;dx+=5;dy+=16;life=650}
   else{size=3;dy-=4}
  }else if(theme==='sunset'){
   i.className='glow988';size=feature?13:7;dy-=13;life=570;
  }else if(theme==='christmas'){
   const flake=index%2===0;
   i.className=flake?'snowflake92':'snowdust92';
   size=flake?(feature?16:12):3;
   angle=index*23%60;spin=feature?72:-54;
   dx+=feature?8:-5;dy+=flake?36:24;life=flake?760:520;
  }else if(feature){
   i.className='star92';size=9;spin=64;life=595;
  }else if(index%2===0){
   i.className='ray988';size=12;angle=direction;spin=0;
  }
  i.style.cssText='left:'+x+'px;top:'+y+'px;width:'+size+'px;height:'+size+'px';
  dust.append(i);
  const anim=i.animate([{opacity:0,transform:'rotate('+angle+'deg) scale(.42)'},{opacity:alpha,transform:'rotate('+angle+'deg) scale(1)',offset:.17},{opacity:0,transform:'translate('+dx+'px,'+dy+'px) rotate('+(angle+spin)+'deg) scale(.18)'}],{duration:life,easing:'ease-out'});
  anim.onfinish=()=>i.remove();
 }
 function trace(){
  frame=0;
  const {x,y,time}=cursor,old=previous;previous=cursor;
  if(!old||time-old.time>360){carry=0;return;}
  const dx=x-old.x,dy=y-old.y,len=Math.hypot(dx,dy);
  if(len<1||len>240){carry=0;return;}
  const step=Math.max(21,len/2);
  for(let j=step-carry;j<=len;j+=step){
   const offset=(Math.random()-.5)*3;
   spark(old.x+dx*j/len+offset,old.y+dy*j/len-offset,offset*1.5-dx*.045,-5-Math.random()*6-dy*.045,false,Math.atan2(dy,dx)*180/Math.PI);
  }
  carry=(carry+len)%step;
 }
 document.addEventListener('portraitchange',clear);
 const skip='article,.identity87,.stories87,.legend98,.filmLink,.s-form,.room84,.switch85,.memory,.sig85,.shot85,#radio94,header,#companion,.photo87,.letters90,article p,summary,input,textarea,select,dialog,video,.stage88,.portrait89,.m-shot,.w-note,.rail88,.pet-actor,.pet-menu,header nav,.m-today';
 document.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse'||!enabled()||e.buttons||innerWidth<=860||e.target.closest(skip)||(!document.body.classList.contains('inside')&&e.clientX>innerWidth*.48&&scrollY<innerHeight*.8)){
   previous=null;carry=0;cancelAnimationFrame(frame);frame=0;return;
  }
  cursor={x:e.clientX,y:e.clientY,time:e.timeStamp};
  if(!frame)frame=requestAnimationFrame(trace);
 },{passive:true});
 for(const type of ['visibilitychange','pointerleave'])document.addEventListener(type,clear);
 for(const type of ['scroll','hashchange','blur'])addEventListener(type,clear,{passive:true});
 media.addEventListener('change',clear);
 document.addEventListener('click',e=>{
  if(!enabled())return;
  const action=e.target.closest('header nav a,.subjects87 button,.filter84 button,.tools90 button,.note87 summary,.primary,.reel button');
  if(action&&e.detail&&innerWidth>860){
   const rect=action.getBoundingClientRect();
   const x=Math.min(e.clientX,rect.right-4),y=Math.min(rect.bottom-3,e.clientY+4);
   spark(x,y,-9,7,true);spark(x+2,y,8,6);spark(x,y+2,3,12);
  }
  const like=e.target.closest('.w-like');
  if(like&&like.getAttribute('aria-pressed')==='false'){
   const r=like.getBoundingClientRect();
   for(let n=0;n<2;n++)spark(r.x+16,r.y+19,(n-.5)*16,-22-Math.random()*20,true);
  }
 },true);
 // Press feedback follows contact, without holding up navigation or native scrolling.
 const controls='header nav a,.take88,.filter84 button,.tools90 button,.write90,.v87,.s-kind,#petPanel button,.jump983,.more90,.room84,.switch85 button,.s-form .a-btn,.subjects87 button,.note87 summary,.portrait89,.rList button,.send90,.w-close,.start88 span,.filmLink,.w-like';
 const down=new Map(), rebounds=new WeakMap();
 function press(el,id){
   if(!enabled()||!el||el.disabled)return;
   release(id,true);
   rebounds.get(el)?.cancel();
   const scale=el.matches('.portrait89,.filmLink,summary') ? .987 : .962;
   const anim=el.animate([{scale:'1'},{scale:String(scale)}],{duration:94,easing:'ease-out',fill:'forwards'});
   down.set(id,{el,anim,scale});
 }
 function release(id,cancel=false){
   const item=down.get(id);if(!item)return;
   const {el,anim,scale}=item;down.delete(id);
   const start=1-(1-scale)*Math.max(.58,anim.effect.getComputedTiming().progress||0);
   anim.cancel();
   if(cancel||!el.isConnected||!enabled())return;
   rebounds.set(el,el.animate([{scale:String(start)},{scale:'1.004',offset:.72},{scale:'1'}],{duration:225,easing:'cubic-bezier(.2,.7,.25,1)'}));
 }
 document.addEventListener('pointerdown',e=>{if(e.isPrimary&&e.button===0)press(e.target.closest(controls),e.pointerId)},true);
 document.addEventListener('pointerup',e=>release(e.pointerId),true);
 document.addEventListener('pointercancel',e=>release(e.pointerId,true),true);
 document.addEventListener('keydown',e=>{if(!e.repeat&&(e.key==='Enter'||e.key===' '))press(e.target.closest(controls),'key')},true);
 document.addEventListener('keyup',e=>{if(e.key==='Enter'||e.key===' ')release('key')},true);
 function resetPress(){for(const key of down.keys())release(key,true)}
 addEventListener('blur',resetPress);document.addEventListener('visibilitychange',resetPress);
 media.addEventListener('change',resetPress);
 const groupSelector='.subjects87,.filter84,.tools90';
 const view=document.getElementById('bbView');
 const easer='cubic-bezier(.19,.76,.23,1)';
 function travel(group){
   const target=group.querySelector('button[aria-pressed=true]');
   if(!target)return;
   let ink=group.querySelector('.ink987');
   if(ink?.parentElement===target)return;
   const before=ink?.getBoundingClientRect();
   if(!ink){
     ink=document.createElement('i');ink.className='ink987';ink.setAttribute('aria-hidden','true');
     group.classList.add('tracked987');
   }
   ink.getAnimations().forEach(a=>a.cancel());
   target.append(ink);
   if(!before?.width||!enabled())return;
   const after=ink.getBoundingClientRect();
   if(!after.width)return;
   const dx=before.left-after.left,dy=before.top-after.top;
   ink.animate([{transform:'translate('+dx+'px,'+dy+'px) scaleX('+before.width/after.width+')'},{transform:'translate(0,0) scaleX(1)'}],{duration:370,easing:easer});
   const chapter=target.hasAttribute('aria-controls')&&document.getElementById(target.getAttribute('aria-controls'));
   if(chapter&&!chapter.hidden)chapter.animate([{opacity:.52,translate:(dx<0?8:-8)+'px 0'},{opacity:1,translate:'0 0'}],{duration:310,easing:easer});
 }
 // Only animate the first approach to a spread, leaving the photos and Live playback untouched.
 const observed=new WeakSet();
 const reveal=new IntersectionObserver(entries=>{
   for(const {target,isIntersecting} of entries){
     if(!isIntersecting)continue;
     reveal.unobserve(target);
     if(!enabled()||target.closest('.filtered'))continue;
     const pieces=target.matches('.spread98')?target.querySelectorAll('.legend98,.lead98,.pair98'):[target];
     pieces.forEach((el,i)=>el.animate([{translate:'0 11px',opacity:.55},{translate:'0 0',opacity:1}],{duration:465,delay:48*i,easing:easer,fill:'backwards'}));
   }
 },{rootMargin:'0px 0px -4% 0px'});
 const targets='.spread98:not(:first-child),.collection87,.shelf981';
 function bind(root){
   if(!(root instanceof Element))return;
   if(root.matches(groupSelector))travel(root);
   root.querySelectorAll(groupSelector).forEach(travel);
   const watch=el=>{if(!observed.has(el)){observed.add(el);reveal.observe(el)}};
   if(root.matches(targets))watch(root);
   root.querySelectorAll(targets).forEach(watch);
 }
 const changes=new MutationObserver(records=>{
   for(const record of records){
     if(record.type==='attributes'){
       const group=record.target.closest(groupSelector);
       if(group)travel(group);
     }else{
       record.removedNodes.forEach(n=>{if(n instanceof Element){if(n.matches(targets))reveal.unobserve(n);n.querySelectorAll(targets).forEach(el=>reveal.unobserve(el))}});
       record.addedNodes.forEach(bind);
     }
   }
 });
 changes.observe(view,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-pressed']});
 bind(view);
 const arc=nav.querySelector('.arc91 svg path');
 if(arc)arc.setAttribute('pathLength','1');
 new MutationObserver(()=>{
  if(!arc||!enabled())return;
  arc.getAnimations().forEach(a=>a.cancel());
  arc.animate([{strokeDasharray:'1 1',strokeDashoffset:'.44',opacity:.56},{strokeDasharray:'1 1',strokeDashoffset:'0',opacity:1}],{duration:490,easing:'cubic-bezier(.15,.65,.25,1)'});
 }).observe(nav,{attributes:true,subtree:true,attributeFilter:['aria-current']});
})();
