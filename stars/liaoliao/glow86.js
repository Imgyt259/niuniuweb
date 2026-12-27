(()=>{
const m=document.querySelector('#glow85'),shot=m.querySelector('.shot85'),less=document.documentElement.hasAttribute('data-preview-motion')?{matches:false}:matchMedia('(prefers-reduced-motion:reduce)'),root=document.documentElement
const photos=dayCycle.portraits
const src=i=>dayCycle.portraitSrc(photos[i])
let shown=photos.indexOf(dayCycle.currentPortrait()),target=shown,request=0,down=null,dragged=false
m.dataset.id=shot.firstElementChild.dataset.id=shown
shot.firstElementChild.alt=photos[shown][2]
shot.firstElementChild.src=src(shown)
const animate=(el,a,d,delay=0)=>el.animate(a,{duration:d,delay,easing:'cubic-bezier(.22,.74,.22,1)',fill:'backwards'})
const controls=m.querySelector('.switch85'),arrows=[...controls.querySelectorAll('button')],ticket=m.querySelector('.room84')
const preview=document.createElement('span')
preview.className='peek86'
preview.setAttribute('aria-hidden','true')
controls.append(preview)
const pics=photos.map((photo,i)=>{const img=new Image();img.alt='';img.draggable=false;img.dataset.pic=i;preview.append(img);return img})
const mark=controls.querySelector('b')
function indicate(){
 arrows.forEach((b,i)=>b.setAttribute('aria-pressed',i===shown))
 mark.style.setProperty('--selected',shown)
 mark.style.setProperty('--lift',shown===1||shown===2?'-8px':'0px')
}
indicate()
function peek(i){
 if(i===shown||i<0){controls.removeAttribute('data-peek');return}
 if(!pics[i].src)pics[i].src=src(i)
 controls.dataset.peek=i<shown?-1:1
 pics.forEach((img,k)=>img.classList.toggle('chosen',k===i))
}
arrows.forEach((b,k)=>{
 b.onpointerenter=e=>{if(e.pointerType==='mouse')peek(k)}
 b.onpointerleave=()=>peek(-1)
 b.onfocus=()=>{if(b.matches(':focus-visible'))peek(k)}
 b.onblur=()=>peek(-1)
 b.onclick=()=>change(k-target)
})
ticket.onpointermove=e=>{
 const box=ticket.getBoundingClientRect()
 ticket.style.setProperty('--foil',100*(e.clientX-box.left)/box.width+'%')
}
let active=[]
function clearMotion(){
 for(const a of active)a.cancel()
 active=[]
}
function motion(el,frames,ms,delay=0){const a=animate(el,frames,ms,delay);active.push(a);return a}
async function change(dir){
 peek(-1)
 // Return the face to view when the switch is used partway down the cover.
 if(innerWidth<=860&&scrollY>1&&scrollY<m.offsetHeight*.6){
   window.scrollTo({top:0,behavior:'instant'})
   m.style.setProperty('--sy','0')
 }
 const i=target=(target+dir+photos.length)%photos.length,n=++request
 if(i===shown)return
 const img=new Image();img.src=src(i);img.alt=photos[i][2];img.dataset.id=i;img.draggable=false
 try{await img.decode()}catch{if(n===request)target=shown;return}
 if(n!==request)return
 shown=i;indicate()
 const previous=shot.lastElementChild.matches('img')?shot.lastElementChild:shot.lastElementChild.querySelector('img')
 clearMotion()
 const wrap=document.createElement('span')
 wrap.className='reveal86'
 wrap.append(img)
 shot.replaceChildren(previous,wrap)
 m.dataset.id=i
 dayCycle.select(photos[i][1]);dayCycle.apply(photos[i][1])
 document.dispatchEvent(new Event('portraitchange'))
 if(less.matches){shot.replaceChildren(img);return}
 const side=dir>0?1:-1
 const time=[960,1040,990,980][i]
 // Let the outgoing portrait recede before the new face comes into focus.
 const outgoing=motion(previous,[{opacity:1,filter:'blur(0)'},{opacity:.23,filter:'blur(4px)',offset:.68},{opacity:0,filter:'blur(5px)'}],time*.8)
 outgoing.effect.updateTiming({fill:'both'})
 const incoming=[
   [{opacity:0,filter:'brightness(.42)'},{opacity:.84,filter:'brightness(.78)',offset:.64},{opacity:1,filter:'brightness(1)'}],
   [{opacity:0,filter:'brightness(1.16)'},{opacity:1,filter:'brightness(1)'}],
   [{opacity:0,filter:'sepia(.46) brightness(1.35)'},{opacity:1,filter:'sepia(0) brightness(1)'}],
   [{opacity:0,filter:'brightness(1.18)'},{opacity:1,filter:'brightness(1)'}]
 ][i]
 if(i===1){
   wrap.style.maskImage='linear-gradient('+(side>0?112:248)+'deg,black 38%,transparent 65%)'
   motion(wrap,side>0?[{maskPosition:'100% 50%'},{maskPosition:'0% 50%'}]:[{maskPosition:'0% 50%'},{maskPosition:'100% 50%'}],time*.92)
   if(side<0){wrap.style.maskImage='linear-gradient(68deg,transparent 35%,black 62%)';wrap.style.maskPosition='100% 50%'}
 }
 const wipe=motion(img,incoming,time*.86,time*.14)
 wipe.onfinish=()=>{if(wrap.parentElement===shot){shot.replaceChildren(img);outgoing.cancel()}}
 motion(m.querySelector('.wash85'),[{transform:'translateX('+(-side*56)+'%)',opacity:0},{opacity:[.085,.19,.16,.12][i],offset:.44},{transform:'translateX('+side*61+'%)',opacity:0}],time)
 motion(m.querySelector('.dust85'),[{transform:'translateX(0)',opacity:.7},{transform:'translateX('+side*20+'px)',opacity:.08},{transform:'translateX(0)',opacity:1}],time)
 motion(m.querySelector('.sig85'),[{opacity:1},{opacity:.63,offset:.28},{opacity:1}],time)
 for(const [k,path] of [...m.querySelectorAll('.ink85')].entries()){
   motion(path,[{strokeDashoffset:0,opacity:1},{strokeDashoffset:k===2?1:.18,opacity:.45,offset:.25},{strokeDashoffset:0,opacity:1}],880,k*100)
 }
 motion(m.querySelector('.seal85'),[{scale:1},{scale:.82,opacity:.35},{scale:1,opacity:1}],550,300)
 motion(mark.querySelector('svg'),[{rotate:'0deg'},{rotate:'360deg'}],700)
 const memory=document.querySelector(".memory")
 if(memory)motion(memory,[{opacity:1},{opacity:.42,translate:(-side*5)+"px 0",offset:.32},{opacity:1,translate:"0 0"}],760)
 motion(ticket,[{backgroundPosition:'0% 0%'},{backgroundPosition:'100% 0%'}],1100)
}
m.onpointerdown=e=>{if(!e.isPrimary||e.button!==0){down=null;return}dragged=false;down=e.target.closest('.switch85,a')?null:[e.clientX,e.clientY]}
m.onpointercancel=()=>{down=null;dragged=true}
m.onpointerup=e=>{if(!down||!e.isPrimary)return;const dx=e.clientX-down[0],dy=e.clientY-down[1];down=null;dragged=Math.hypot(dx,dy)>7;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.3)change(dx<0?1:-1)}
shot.onclick=e=>{if(!dragged||!e.detail)BangbangLightbox.open({title:photos[shown][2],image_url:src(shown)})}
document.addEventListener('keydown',e=>{if(e.repeat||!m.offsetWidth||scrollY>m.offsetHeight*.5||document.querySelector('dialog[open]')||e.target.closest('input,textarea,select,[contenteditable],#radio94')||e.altKey||e.ctrlKey)return
if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();change(e.key==='ArrowRight'?1:-1)}})
let x=0,y=0,tx=0,ty=0,frame=0
function move(){x+=(tx-x)*.105;y+=(ty-y)*.105;m.style.setProperty('--x',x);m.style.setProperty('--y',y);frame=Math.abs(tx-x)+Math.abs(ty-y)>.002?requestAnimationFrame(move):0}
m.onpointermove=e=>{if(less.matches||e.pointerType!=='mouse')return;tx=2*e.clientX/innerWidth-1;ty=2*e.clientY/innerHeight-1;if(!frame)frame=requestAnimationFrame(move)}
m.onpointerleave=()=>{tx=ty=0;if(!frame)frame=requestAnimationFrame(move)}
addEventListener('scroll',()=>{if(!less.matches&&m.offsetHeight)m.style.setProperty('--sy',Math.min(1,scrollY/m.offsetHeight))},{passive:true})
if(less.matches)m.querySelector('animateMotion')?.remove()
document.addEventListener('visibilitychange',()=>{if(document.hidden)peek(-1)})
if(!less.matches){
 const observed=new WeakSet()
 const observer=new IntersectionObserver(entries=>{
 for(const entry of entries)if(entry.isIntersecting){
   observer.unobserve(entry.target)
   const el=entry.target
   animate(el,[{opacity:0,transform:'translateY(25px)'},{opacity:1,transform:'translateY(0)'}],650,Number(el.style.getPropertyValue('--i')||0)*95)
 }
 },{threshold:.12})
 const watch=()=>document.querySelectorAll('#bbView .m-photos .m-h2,#bbView .m-row .m-shot').forEach(el=>{if(!observed.has(el)){observed.add(el);observer.observe(el)}})
 new MutationObserver(watch).observe(document.getElementById('bbView'),{childList:true,subtree:true})
 watch()
}
if(!navigator.connection?.saveData)addEventListener('load',()=>{for(let i=0;i<photos.length;i++){if(i===shown)continue;pics[i].fetchPriority='low';pics[i].src=src(i)}})
})()
