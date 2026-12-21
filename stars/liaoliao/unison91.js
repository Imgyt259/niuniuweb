(()=>{
 const nav=document.querySelector('header nav'),links=[...nav.querySelectorAll('[data-route]')];
 const motion=()=>document.documentElement.hasAttribute('data-preview-motion')||!matchMedia('(prefers-reduced-motion:reduce)').matches;
 nav.classList.add('orbit91');
 const mark=document.createElement('span'),glint=document.createElement('span');
 mark.className='arc91';glint.className='glint91';
 mark.setAttribute('aria-hidden','true');glint.setAttribute('aria-hidden','true');
 mark.innerHTML='<svg viewBox="0 0 124 51" preserveAspectRatio="none" fill="none"><path d="M101 5C86 1 45 2 22 12C-11 26 7 49 49 47C84 46 119 35 119 20C119 15 115 11 111 10" stroke="currentColor" stroke-width="1.25"/><path d="M15 33Q20 48 65 44" stroke="currentColor" stroke-width=".8" opacity=".78"/></svg><i></i>';
 nav.prepend(mark,glint);
 let current=null;
 const center=a=>a.offsetLeft+a.offsetWidth/2;
 function move(a){
  if(!a){mark.hidden=true;return}
  const compact=innerWidth<=860,w=compact?44:a.offsetWidth+4;
  mark.hidden=false;mark.style.width=w+'px';
  mark.style.transform='translate3d('+(center(a)-w/2)+'px,0,0)';
 }
 function update(){
  const a=nav.querySelector('[aria-current=page]'),prev=current;
  move(a);current=a;
  if(!a||prev===a||!motion())return;
  const icon=a.querySelector('.tab-ico');
  if(icon&&innerWidth<=860)icon.animate([{transform:'translateY(0)'},{transform:'translateY(-4px) rotate(-10deg)'},{transform:'translateY(0) rotate(3deg)'},{transform:'none'}],{duration:470,easing:'ease-out'});
  mark.querySelector('i').animate([{scale:'.65',rotate:'0deg'},{scale:'1.45',rotate:'95deg'},{scale:'1',rotate:'180deg'}],{duration:550});
 }
 const resize=new ResizeObserver(()=>move(current));resize.observe(nav);links.forEach(a=>resize.observe(a));
 new MutationObserver(update).observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-current']});
 update();
 const preview=(a,dx=0)=>{
  if(!motion())return;
  glint.style.transform='translate3d('+(center(a)+dx)+'px,0,0)';
  glint.style.opacity=a===current?'.36':'1';
 };
 nav.addEventListener('pointerenter',()=>{if(current)glint.style.transform='translate3d('+center(current)+'px,0,0)'});
 nav.addEventListener('pointermove',e=>{
  const a=e.target.closest('a');if(!a||e.pointerType!=='mouse')return;
  const rect=a.getBoundingClientRect();
  preview(a,(e.clientX-rect.left-rect.width/2)*.45);
 });
 nav.addEventListener('focusin',e=>{const a=e.target.closest('a');if(a?.matches(':focus-visible'))preview(a)});
 for(const type of ['pointerleave','focusout','click'])nav.addEventListener(type,()=>glint.style.opacity='0');
})();
