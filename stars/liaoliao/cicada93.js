window.Cicada93=(()=>{
 const root=document.documentElement;
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const motion=()=>!document.hidden&&(root.hasAttribute('data-preview-motion')||!reduced.matches);
 const menu=document.querySelector('#companion .pet-menu');
 const wing=`<g class="fans93"><g class="wing93">
 <path fill="url(#film93)" d="M47 36Q21 39 13 57Q9 73 25 69Q41 62 48 40Z"/>
 <path d="M46 38Q32 54 15 66M31 53L24 68M37 47L22 48" opacity=".8"/>
 <path fill="url(#film93)" stroke-width="1.9" d="M46 32C32 32 11 41 6 65Q2 87 18 80C32 74 41 50 46 35Z"/>
 <path d="M44 35Q22 49 9 79M41 36Q17 47 7 68M44 36L29 61L17 80M29 61L21 61L14 57M29 61L33 65M21 61L17 69L11 68M17 69L21 73M26 47L30 46L35 50M16 51L22 53M9 75L13 75L15 81"/>
 <path d="M11 60Q18 43 38 36" stroke="#fffde2" stroke-width="1.3"/>
 </g></g>`;
 menu.innerHTML=`<svg class="jewel93" aria-hidden="true" viewBox="0 0 100 100" fill="none" stroke="url(#gold93)" stroke-width="1.06" stroke-linecap="round" stroke-linejoin="round">
 <defs>
 <linearGradient id="gold93" x1="0" y1="0" x2=".6" y2="1"><stop stop-color="#ffeda3"/><stop offset=".34" stop-color="#fff9d0"/><stop offset=".65" stop-color="#e7a145"/><stop offset=".87" stop-color="#ffeb90"/><stop offset="1" stop-color="#bf7028"/></linearGradient>
 <linearGradient id="film93" x1="0" y1="0" x2=".85" y2=".8"><stop stop-color="#ffc248" stop-opacity=".22"/><stop offset=".42" stop-color="#ffdf8a" stop-opacity=".52"/><stop offset=".55" stop-color="#fffdd2" stop-opacity=".15"/><stop offset="1" stop-color="#f7c247" stop-opacity=".4"/></linearGradient>
 <radialGradient id="opal93" cx=".35" cy=".21" r=".8"><stop stop-color="#fffde1"/><stop offset=".46" stop-color="#fbd574"/><stop offset="1" stop-color="#ae5710"/></radialGradient>
 </defs>
 <g transform="rotate(18 50 48)">
 <path d="M43 32L31 24L26 28M57 32L69 24L74 28M45 41L33 37L26 42M55 41L67 37L74 42M45 25L41 17L38 16M55 25L59 17L62 16" stroke-width="1.55"/>
 <path d="M41 37Q39 58 50 73Q61 58 59 37Z" fill="#ab5a1c" stroke-width="2"/>
 <path d="M42 44Q50 51 58 44M42 49Q50 56 58 49M43 54Q50 61 57 54M45 60Q50 65 55 60M47 65Q50 68 53 65" stroke-width="2"/>
 ${wing}<g transform="translate(100 0) scale(-1 1)">${wing}</g>
 <path d="M39 30Q50 18 61 30L57 44Q50 50 43 44Z" fill="url(#opal93)" stroke-width="1.8"/>
 <path d="M40 30Q50 33 60 30M43 35L50 43L57 35" stroke="#9c561f" stroke-width="1.4"/>
 <circle cx="40" cy="26" r="3.8" fill="url(#opal93)"/><circle cx="60" cy="26" r="3.8" fill="url(#opal93)"/>
 <path d="M50 29L52 35L50 39L48 35Z" fill="#fffee5" stroke="none"/>
 </g></svg>`;
 Array.from({length:7},(_,i)=>{
  const dot=document.createElement('i'),angle=i*2.4;
  dot.style.cssText='--x:'+Math.cos(angle)*(39+i%3*9)+'%;--y:'+Math.sin(angle)*(40+i%2*11)+'%;--t:'+(-i*.68)+'s';
  menu.append(dot);return dot;
 });
 let near=false,rect;
 function measure(){rect=menu.getBoundingClientRect();if(!rect.width)approach(false)}
 new ResizeObserver(measure).observe(menu);
 function approach(on){
  if(near===on)return;near=on;menu.classList.toggle('near93',on)
 }
 document.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse'||!rect?.width||!motion())return;
  approach(Math.hypot(e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2)<rect.width*1.48);
 },{passive:true});
 document.addEventListener('pointerleave',()=>approach(false));
 addEventListener('resize',measure);
 addEventListener('blur',()=>approach(false));
 menu.addEventListener('focus',()=>{if(menu.matches(':focus-visible'))approach(true)});
 menu.addEventListener('blur',()=>approach(false));
 const actor=document.querySelector('.pet-actor'),art=actor.querySelector('.pet-art');
 let active,seq=0;
 function cancel(){
  ++seq;
  if(active){cancelAnimationFrame(active.frame);active.canvas.remove();active.ghost.remove();active=null}
  actor.style.removeProperty('opacity');actor.style.removeProperty('clip-path');actor.style.removeProperty('filter');
  menu.style.removeProperty('opacity');menu.style.removeProperty('transform');approach(false);
 }
 function silhouette(image){
  const b=art.getBoundingClientRect(),style=getComputedStyle(art);
  const sample=document.createElement('canvas');sample.width=sample.height=100;
  const ctx=sample.getContext('2d',{willReadFrequently:true});
  const [w,h]=style.backgroundSize.split(' ').map(parseFloat);
  const pos=(s,n)=>s.includes('%')?(100-n)*parseFloat(s)/100:0;
  ctx.drawImage(image,pos(style.backgroundPositionX,w),pos(style.backgroundPositionY,h),w,h);
  const pixels=ctx.getImageData(0,0,100,100).data,inside=[];
  const limits=arrivalFrames[actor.parentElement.dataset.role]?.[Number(actor.parentElement.dataset.pose)];
  for(let y=0;y<100;y++)for(let x=0;x<100;x++){
   if(limits&&(x<50+(limits[1]-limits[0])/10.24||x>50+(limits[2]-limits[0])/10.24))continue;
   if(!limits&&style.maskImage!=='none'&&y>87)continue;
   if(pixels[(y*100+x)*4+3]>110)inside.push([b.x+b.width*x/100,b.y+b.height*y/100]);
  }
  return inside.length?inside:[[b.x+b.width*.5,b.y+b.height*.5]];
 }
 const clamp=x=>Math.min(1,Math.max(0,x));
 const smooth=x=>clamp(x)**2*(3-2*clamp(x));
 async function shift(wake,ready,apply){
  cancel();
  const token=seq;
  if(!motion()){apply();return}
  const img=await ready;
  if(token!==seq)return;
  if(!img){apply();return}
  const original=wake?menu.querySelector('svg'):art;
  const area=original.getBoundingClientRect();
  const ghost=original.cloneNode(true);
  ghost.setAttribute('aria-hidden','true');
  if(wake){
   for(const d of ghost.querySelectorAll('[id]'))d.removeAttribute('id');
  }else{
   const old=getComputedStyle(art);
   for(const k of ['backgroundSize','backgroundPosition','backgroundImage','clipPath','maskImage','backgroundRepeat'])ghost.style[k]=old[k];
  }
  Object.assign(ghost.style,{position:'fixed',width:area.width+'px',height:area.height+'px',left:area.x+'px',top:area.y+'px',zIndex:41,transform:'none',margin:'0',pointerEvents:'none'});
  document.body.append(ghost);
  let origin=menu.getBoundingClientRect(),points;
  if(!wake)points=silhouette(img);
  apply();
  if(wake)actor.style.opacity='0';else menu.style.opacity='0';
  await Promise.resolve();
  if(token!==seq){ghost.remove();return}
  if(wake)points=silhouette(img);else origin=menu.getBoundingClientRect();
  const x=origin.x+origin.width/2,y=origin.y+origin.height/2,unit=origin.width;
  const left=Math.max(0,Math.min(x,...points.map(p=>p[0]))-85),top=Math.max(0,Math.min(y,...points.map(p=>p[1]))-85);
  const w=Math.max(x,...points.map(p=>p[0]))-left+85,h=Math.max(y,...points.map(p=>p[1]))-top+85;
  const canvas=document.createElement('canvas'),ratio=Math.min(devicePixelRatio,2);
  canvas.width=w*ratio;canvas.height=h*ratio;canvas.setAttribute('aria-hidden','true');
  canvas.style.cssText='position:fixed;pointer-events:none;z-index:42;left:'+left+'px;top:'+top+'px;width:'+w+'px;height:'+h+'px';
  document.body.append(canvas);
  const ctx=canvas.getContext('2d');ctx.scale(ratio,ratio);ctx.translate(-left,-top);
  const state=active={canvas,ghost},rand=Math.random;
  const particles=Array.from({length:innerWidth<861?82:168},(_,i)=>{
    const [tx,ty]=points[Math.floor(rand()*points.length)],side=i%2?1:-1,t=rand();
    return {tx,ty,sx:x+side*(t*unit*.33),sy:y+(t-.36)*unit*.48,
      drift:(rand()-.5)*unit*1.32,r:.55+rand()*1.45,delay:rand()*.21,star:i%12===0};
  });
  const start=performance.now(),duration=innerWidth<861?700:940;
  function draw(now){
   if(state!==active)return;
   const t=clamp((now-start)/duration),v=wake?t:1-t;
   const fade=smooth(t/(wake ? .34 : .48));
   ghost.style.opacity=1-fade;
   ghost.style.filter='brightness('+(1+fade*1.45)+') drop-shadow(0 0 '+(2+5*fade)+'px #ffc25b77)';
   if(wake)ghost.style.scale=1-fade*.41;
   ctx.clearRect(left,top,w,h);
   const glow=ctx.createRadialGradient(x,y,0,x,y,unit*.7);
   glow.addColorStop(0,'#fff6bf');glow.addColorStop(.38,'#fbb83c8a');glow.addColorStop(1,'#ffb81000');
   ctx.globalAlpha=Math.sin(Math.PI*clamp(v*1.42))*.78;ctx.fillStyle=glow;ctx.fillRect(x-unit,y-unit,unit*2,unit*2);
   for(const p of particles){
    const f=smooth((v-p.delay)/.74),a=Math.sin(Math.PI*f);
    if(a<.01)continue;
    const px=p.sx+(p.tx-p.sx)*f+p.drift*a,py=p.sy+(p.ty-p.sy)*f-a*unit*.37;
    ctx.fillStyle=p.star?'#fff9c8':'#ffbf51';ctx.globalAlpha=a*.83;
    const r=p.r*(.6+.55*a);
    ctx.beginPath();ctx.arc(px,py,r,0,Math.PI*2);ctx.fill();
    if(p.star){ctx.fillRect(px-.48,py-r*3,1,r*6);ctx.fillRect(px-r*2.3,py-.48,r*4.6,1)}
   }
   if(wake){
    const f=smooth((v-.26)/.68);
    actor.style.opacity=String(smooth((v-.24)/.34));
    actor.style.clipPath='inset('+((1-f)*50)+'% -70%)';
    actor.style.filter='brightness('+(1+1.3*(1-f))+') drop-shadow(0 0 7px #ffcd7955)';
   }else{
    const f=smooth((t-.52)/.45);menu.style.opacity=f;menu.style.transform='scale('+(.56+.44*f)+')';
   }
   if(t<1)state.frame=requestAnimationFrame(draw);else cancel();
  }
  state.frame=requestAnimationFrame(draw);
 }
 for(const event of ['resize','hashchange','pagehide'])addEventListener(event,cancel);
 document.addEventListener('visibilitychange',cancel);reduced.addEventListener('change',cancel);
 return {shift,cancel,measure,get busy(){return !!active}};
})();
