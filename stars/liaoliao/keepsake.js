(()=>{
const $=s=>document.querySelector(s),root=document.documentElement,view=$('#bbView'),home=$('#home'),less=matchMedia('(prefers-reduced-motion: reduce)');
// 仅收录单独挑选的原片时刻，和桌宠动作采样分开。
const marks={BV1hPmXzTERa:[[603,'白裙进门']]};
window.clipMarks=id=>{
 if(!Object.hasOwn(marks,id))return '';
 return '<div class="cueRow">'+marks[id].map(([t,name])=>'<a href="https://www.bilibili.com/video/'+id+'/?t='+t+'" target="_blank" rel="noopener noreferrer"><time>'+String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')+'</time> '+name+'</a>').join('')+'</div>';
};
const heart=$('#keepPhoto'),box=$('#lightboxDialog'),key='ll-kept-photos';
let kept=new Set(),shot='',filter=false;
try{kept=new Set(JSON.parse(localStorage.getItem(key)||'[]'))}catch{}
function updateHeart(){
 const yes=kept.has(shot);heart.hidden=!shot;heart.textContent=yes?'♥':'♡';
 heart.setAttribute('aria-pressed',yes);heart.setAttribute('aria-label',yes?'取消收藏':'收藏写真')
}
window.showKeepsake=item=>{shot=item.shot||Object.keys(BangbangPhotos.photos).find(k=>BangbangPhotos.full(k)===item.image_url)||'';updateHeart()};
function gallery(){
 const tab=$('#keptOnly');if(!tab)return;
 const shots=[...view.querySelectorAll('[data-shot]')],n=shots.filter(b=>kept.has(b.dataset.shot)).length;
 if(!n)filter=false;
 tab.hidden=!n;tab.textContent=filter?'全部写真':'♥　'+n;tab.setAttribute('aria-pressed',filter);
 shots.forEach(b=>{const yes=kept.has(b.dataset.shot);b.classList.toggle('kept',yes);b.hidden=filter&&!yes});
 view.querySelectorAll('.g-set').forEach(el=>el.hidden=!el.querySelector('[data-shot]:not([hidden])'));
 view.querySelector('.g-groups')?.classList.toggle('filtered',filter);
}
heart.onclick=()=>{
 if(!shot)return;
 if(kept.has(shot))kept.delete(shot);else kept.add(shot);
 try{localStorage.setItem(key,JSON.stringify([...kept]))}catch{}
 updateHeart();
};
box.addEventListener('close',gallery);
view.addEventListener('click',e=>{if(e.target.closest('#keptOnly')){filter=!filter;gallery()}});
new MutationObserver(ms=>{if(ms.some(m=>[...m.addedNodes].some(n=>n.nodeType===1&&(n.matches('.g-page,.g-groups,[data-shot]')||n.querySelector('[data-shot]')))))gallery()}).observe(view,{subtree:true,childList:true});
gallery();
addEventListener('hashchange',()=>{filter=false;gallery()});
let target,frame,point;
function clear(){target?.classList.remove('mouseOn');target=null;cancelAnimationFrame(frame);frame=0}
function follow(){
 frame=0;if(!target)return;
 const rect=target.getBoundingClientRect(),x=point.clientX-rect.left,y=point.clientY-rect.top;
 target.style.setProperty('--mx',x+'px');target.style.setProperty('--my',y+'px');
 if(target===home)home.style.setProperty('--inkshift',((x/rect.width-.5)*8)+'px');
 target.classList.add('mouseOn');
}
document.addEventListener('pointermove',e=>{
 if(e.pointerType!=='mouse'||e.buttons)return clear();
 const el=e.target.closest('.g-shot,.m-shot,.c-cover,.w-note,#home');
 if(el!==target){clear();target=el}
 if(!el)return;point=e;frame||=requestAnimationFrame(follow)
},{passive:true});
document.addEventListener('pointerleave',clear);addEventListener('scroll',clear,{passive:true});
const computer=document.createElement('div');computer.className='memoryPC';computer.setAttribute('aria-hidden','true');
computer.innerHTML='<i></i><b>••••</b><span>✓</span>';$('#companion').append(computer);
})();
