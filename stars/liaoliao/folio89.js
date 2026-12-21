(()=>{
 // 与首页和档案共用相同的原图，避免重复收录。
 const originals = {
   12:'photo-dusk-2', 15:'photo-dawn-1', 17:'hero-sunset', 20:'hero-summer',
   27:'photo-dusk-1', 60:'hero-sea', 64:'photo-noon-3', 95:'photo-night-1', 97:'hero-night'
 };
 const catalog=window.collection98.catalog.map(([id,title,key,live=key!==false,shape])=>{
  const path='/stars/liaoliao/media/folio/'+id;
  const full=originals[id]?'/stars/liaoliao/assets/'+originals[id]:path;
  return {id,shape,shot: key||'portrait-'+id,title,image_url:full+'.webp',cover:path+'-s.webp',live:live?path+'.mp4':''};
 });
  // Each spread has a lead photograph and any number of supporting frames.
  // Keep the original shot keys stable for saved favourites.
  const spreads=window.collection98.spreads;
  const byId=new Map(catalog.map(p=>[p.id,p]));
  const photos=spreads.flatMap(s=>s[2].map(id=>byId.get(id)));
 const covers=[];
 function warm(){
  if(covers.length)return;
  for(const p of photos.slice(0,3)){
   const image=new Image();image.fetchPriority='low';image.alt=p.title;image.width=720;image.height=960;
   image.src=p.cover;image.decode().catch(()=>{});covers.push(image);
  }
 }
 if(location.hash.startsWith('#/gallery'))warm();
 else if (!navigator.connection?.saveData) {
   document.querySelector('[data-route=gallery]')?.addEventListener('pointerenter',warm,{once:true});
 }
 const icon='<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="10" stroke-dasharray="1 2.14"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3.8"/></svg>';
 function album(){
  const leaf='<svg aria-hidden="true" viewBox="0 0 100 35" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M2 30Q38 26 80 4M33 22Q20 23 13 9Q29 12 33 22ZM44 20Q54 14 68 22Q56 28 44 20ZM53 15Q49 5 65 2Q61 10 53 15Z"/><path fill="currentColor" stroke="none" d="M85 11Q86 20 94 20Q86 21 85 29Q84 21 76 20Q84 19 85 11Z"/></svg>';
  return '<div class="g-groups album89">'+spreads.map(([title,line,ids],n)=>{
   const wide=byId.get(ids[0]).shape==='wide';
   const shots=ids.map((id,k)=>{
    const p=byId.get(id);
    return `<button type="button" class="portrait89 ${!k?'lead98':''}" data-shot="${p.shot}" aria-label="${p.title}"><img src="${p.cover}" alt="${p.title}" width="720" height="${p.shape==='wide'?480:960}" ${n===0?'fetchpriority="high"':'loading="lazy"'} decoding="async">${p.live?icon:''}</button>`;
   });
   return `<section class="g-set leaf89 spread98${wide?' wide98':''}" aria-label="${title}">
    <div class="legend98"><span>${String(n+1).padStart(2,'0')}</span>${leaf}<h3>${title}</h3><p>${line}</p></div>
    ${shots[0]}<div class="pair98">${shots.slice(1).join('')}</div></section>`;
  }).join('')+'</div>';
 }
 const allow=()=>document.documentElement.hasAttribute('data-preview-motion')||!matchMedia('(prefers-reduced-motion:reduce)').matches;
 let active;
 function stop(){
  if(!active)return;
  const v=active;active=null;v.pause();v.removeAttribute('src');v.load();v.remove();
 }
 function play(p,host){
  stop();if(!p?.live)return;
  const v=active=document.createElement('video');
  v.preload='metadata';v.playsInline=v.muted=true;v.className='motion89';v.src=p.live;
  v.onplaying=()=>v.classList.add('lit');
  v.onended=()=>{v.classList.remove('lit');setTimeout(()=>{if(active===v)stop()},260)};
  host.append(v);v.play().catch(()=>{if(active===v)stop()});
 }
 function mount(view,open){
  const group=view.querySelector('.album89');if(!group||group.dataset.bound)return;
  group.dataset.bound='1';
  const buttons=[...group.querySelectorAll('[data-shot]')];
  buttons.forEach((b,i)=>{
   if(covers[i]?.naturalWidth&&covers[i].naturalHeight>=covers[i].naturalWidth)b.querySelector("img").replaceWith(covers[i]);
   b.onpointerenter=e=>{if(e.pointerType==='mouse'&&allow()&&!document.querySelector('dialog[open]'))play(photos[i],b)};
   b.onpointerleave=()=>{if(active?.parentNode===b)stop()};
   b.onclick=()=>{stop();open(photos[i],photos.filter((_,j)=>!buttons[j].hidden))};
  });
 }
 function show(item,body){
  stop();
  let replay=body.querySelector('.replay89');
  if(!replay){
   replay=document.createElement('button');replay.className='replay89';replay.type='button';
   replay.setAttribute('aria-label','重播实况');replay.innerHTML=icon;body.append(replay);
  }
  replay.hidden=!item.live;replay.onclick=()=>play(item,body);
  if(item.live&&allow())play(item,body);
 }
 addEventListener('hashchange',stop);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 window.Folio89={album,mount,show,stop};
})();
