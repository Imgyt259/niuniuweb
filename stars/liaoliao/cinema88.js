(()=>{
 const reels=window.collection98.reels;
 function build(items,topics,esc,safe,clip){
  const picks=[],rest=items.slice();
  for(const [key,name,start,duration] of reels){
   const i=rest.findIndex(c=>c.bvid===key && c.platform==='bilibili');
   if(i<0)continue;
   const [c]=rest.splice(i,1),title=topics[key]?.[1]||c.title,src='/stars/liaoliao/media/'+name+'-88';
   picks.push(`<button class="take88" data-type="${esc(topics[key]?.[0]||"精选")}" data-src="${src}" data-link="https://www.bilibili.com/video/${key}/?t=${start}" aria-pressed="${!picks.length}" aria-label="${esc(title)}"><span class="still88"><img loading="lazy" decoding="async" src="${src}.jpg" alt=""><i>${String(picks.length+1).padStart(2,'0')}</i></span><span><b>${esc(title)}</b><small>${esc(c.author_nick||"")}<time>${String(Math.floor(duration/60)).padStart(2,'0')}:${String(duration%60).padStart(2,'0')}</time></small></span></button>`);
  }
  const marks={
   户外:'M4 32L17 14l7 10 5-7 11 15ZM11 22l6-1 4 2M26 10a4 4 0 1 0 8 0 4 4 0 1 0-8 0M9 37h25',
   清唱:'M16 32V12l18-5v21M16 17l18-5M16 32a5 4 -20 1 1-10 3 5 4 -20 1 1 10-3M34 28a5 4 -20 1 1-10 3 5 4 -20 1 1 10-3',
   日常:'M6 16h25v9q0 10-12 10T6 25ZM31 19q13-2 5 6l-5 2M13 12q-4-3 0-7M21 12q-4-3 0-7M5 38h30',
   初见:'M22 4Q24 20 39 22 24 24 22 40 20 24 5 22 20 20 22 4ZM33 6v8m-4-4h8M5 33h8m-4-4v8',
   其他:'M6 10h32v24H6ZM18 16l10 6-10 6Z'
  };
  const category=c=>topics[c.bvid]?.[0]||(Array.isArray(c.tags)&&c.tags.find(t=>Object.hasOwn(marks,t)))||'其他';
  const rows=rest.map(c=>{
   const topic=category(c),title=topics[c.bvid]?.[1]||c.title||'未命名片段';
   if(/\.(mp4|webm)(\?|$)/i.test(c.url||''))return clip(c,0).replace('<article ',`<article data-topic="${topic}" `).replace('preload="metadata"','preload="none"');
   return `<article data-topic="${topic}" class="film84 row84"><a class="filmLink" href="${esc(safe(c.url))}" target="_blank" rel="noopener noreferrer"><span class="frame983"><svg viewBox="0 0 44 44" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${marks[topic]}"/></svg>${topic}</span><span class="filmText"><b>${esc(title)}</b>${c.author_nick?'<span class="byFilm">'+esc(c.author_nick)+'</span>':''}</span><time>${esc(c.duration||'')} ↗</time></a>${c.bvid?window.clipMarks?.(c.bvid)||'':''}</article>`;
  });
  const filters=['全部',...Object.keys(marks).filter(x=>rest.some(c=>category(c)===x))];
  return `<div class="cinema88"><div class="counts981"><span>精选　${picks.length}</span><i>✦</i>${rows.length?`<button class="jump983">切片合集　${rows.length} <span>↓</span></button>`:""}</div>${picks.length?`<div class="theatre88"><div class="screen98"><div class="stage88"><video muted playsinline preload="metadata"></video><button class="start88" aria-label="播放片段"><div class="intro981"><em></em><strong></strong><small class="credit985"></small></div><span></span></button></div><div class="film98"><i></i><span aria-hidden="true"></span><time></time><a target="_blank" rel="noopener noreferrer">原片 ↗</a></div></div><div class="rail88">${picks.join('')}</div></div>`:''}
  ${rows.length?`<div class="shelf981" tabindex="-1"><h3>切片合集</h3><small>${rows.length} 段</small><input type="search" aria-label="搜索切片" placeholder="搜索切片"></div><div class="filter84">${filters.map((x,i)=>'<button type="button" aria-pressed="'+(!i)+'">'+x+'</button>').join('')}</div><div class="rows84"><template>${rows.join('')}</template></div><button class="more90" hidden>再看一些</button><p class="empty983" hidden>没有找到相关切片</p>`:''}</div>`;
 }
 let dispose;
 function mount(view){
  const root=view.querySelector('.cinema88');
  if(!root||root.dataset.ready)return;
  dispose?.();root.dataset.ready='1';
  const all=s=>[...root.querySelectorAll(s)];
  const shelf=root.querySelector('.shelf981');
  if(shelf){
   const search=shelf.querySelector('input'), list=root.querySelector('.rows84'), more=root.querySelector('.more90');
   const rows=[...list.querySelector('template').content.children];
   let limit=12;
   const apply=(animate=false)=>{
    const topic=root.querySelector('.filter84 [aria-pressed=true]').textContent;
    const q=search.value.trim().toLowerCase();
    const matches=rows.filter(x=>(topic==='全部'||x.dataset.topic===topic)&&x.textContent.toLowerCase().includes(q));
    const count=matches.length;
    for(const v of list.querySelectorAll('video'))if(!matches.slice(0,limit).includes(v.closest('article')))v.pause();
    const groups=new Map();
    for(const entry of matches.slice(0,limit)){
     const key=entry.dataset.topic;
     if(!groups.has(key)){
      const sheet=document.createElement('section');
      sheet.className='chapter985';if(!animate)sheet.style.animation='none';
      if(topic==='全部'){
       const head=document.createElement('h4');
       const icon=entry.querySelector('.frame983 svg')?.cloneNode(true);
       if(icon)head.append(icon);
       head.append(key);sheet.append(head);
      }
      groups.set(key,sheet);
     }
     groups.get(key).append(entry);
    }
    list.replaceChildren(...all('.filter84 button').map(b=>groups.get(b.textContent)).filter(Boolean));
    list.classList.toggle('one985',groups.size===1);
    more.hidden=count<=limit;
    shelf.querySelector('small').textContent=count+' 段';
    root.querySelector('.empty983').hidden=!!count;
   };
   apply();more.onclick=()=>{limit+=12;apply()};
   search.oninput=()=>{limit=12;apply()};
   root.querySelector('.jump983').onclick=()=>{
    root.querySelector(".stage88.view88 video")?.pause();
    shelf.focus({preventScroll:true});
    shelf.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
   };
   for(const b of all('.filter84 button'))b.onclick=()=>{
    if(b.getAttribute('aria-pressed')==='true')return;
    all('.filter84 button').forEach(x=>x.setAttribute('aria-pressed',x===b));
    limit=12;apply(true);
   };
  }
  const stage=root.querySelector('.stage88');if(!stage)return;
  const film=stage.querySelector('video'),play=stage.querySelector('button'),takes=all('.take88');
  let current,active=false,thumb=null,serial=0;
  const motion=()=>document.documentElement.hasAttribute('data-preview-motion')||!matchMedia('(prefers-reduced-motion:reduce)').matches;
  function sound(on){
   if(active===on)return;
   active=on;document.dispatchEvent(new CustomEvent('voice87',{detail:on}));
   root.classList.toggle('running88',on);
  }
  function stop(){
   root.querySelector('.film98').style.setProperty('--played','0%');
   ++serial;film.pause();sound(false);film.controls=false;film.muted=true;film.loop=false;
   stage.classList.remove('view88');film.removeAttribute('src');film.load();
  }
  function select(t){
   if(current&&current!==t&&motion())stage.animate([{opacity:.5,translate:"0 4px"},{opacity:1,translate:"0 0"}],{duration:350});
   current=t;takes.forEach(x=>x.setAttribute('aria-pressed',x===t));
   const caption=root.querySelector('.film98');
   caption.querySelector('i').textContent=String(takes.indexOf(t)+1).padStart(2,'0');
   caption.style.setProperty('--played','0%');
   caption.querySelector('time').textContent=t.querySelector('time').textContent;
   if(motion())caption.animate([{opacity:.25,translate:'0 4px'},{opacity:1,translate:'0 0'}],{duration:330});
   play.querySelector('strong').textContent=t.querySelector('b').textContent;
   play.querySelector('em').textContent=caption.querySelector('i').textContent+'　/　'+t.dataset.type;
   play.querySelector('.credit985').textContent=t.querySelector('small').firstChild?.nodeValue||'';
   film.poster=t.dataset.src+'.jpg';caption.querySelector('a').href=t.dataset.link;
  }
  function run(t,quiet){
   clearThumb();
   const id=++serial;
   if(t!==current)select(t);
   film.loop=quiet;film.muted=quiet;film.controls=!quiet;
   if(!quiet){stage.classList.add('view88');sound(true)}
   if(film.getAttribute('src')!==t.dataset.src+'.mp4')film.src=t.dataset.src+'.mp4';
   else film.currentTime=0;
   film.play().catch(()=>{if(id===serial)stop()});
  }
  film.ontimeupdate=()=>{if(film.duration>0)root.querySelector('.film98').style.setProperty('--played',100*film.currentTime/film.duration+'%')};
  film.onplay=()=>{if(!film.muted)sound(true)};
  film.onpause=()=>{if(film.paused)sound(false)};
  film.onended=stop;
  function clearThumb(){
   if(!thumb)return;
   thumb.pause();thumb.removeAttribute('src');thumb.load();thumb.remove();thumb=null;
  }
  for(const t of takes){
   t.onclick=()=>{if(t===current&&film.controls){if(film.paused)film.play().catch(stop);else film.pause()}else run(t,false)};
   t.onpointerenter=e=>{
    if(e.pointerType!=='mouse'||!motion()||active||t===current)return;
    clearThumb();const v=document.createElement('video');thumb=v;
    v.preload='metadata';v.muted=v.loop=v.playsInline=true;v.src=t.dataset.src+'.mp4';
    t.firstElementChild.append(v);v.play().catch(()=>{if(v===thumb)clearThumb()});
   };
   t.onpointerleave=clearThumb;
  }
  let start,swiped=false;
  play.addEventListener('pointerdown',e=>{
   swiped=false;
   start=e.isPrimary&&e.pointerType==='touch'?[e.clientX,e.clientY]:null;
  });
  play.addEventListener('pointercancel',()=>{start=null});
  play.addEventListener('pointerup',e=>{
   if(!start||takes.length<2)return;
   const dx=e.clientX-start[0],dy=e.clientY-start[1];start=null;
   if(Math.abs(dx)<40||Math.abs(dx)<1.5*Math.abs(dy))return;
   swiped=true;
   stop();select(takes[(takes.indexOf(current)+(dx<0?1:-1)+takes.length)%takes.length]);
  });
  play.onclick=e=>{if(!swiped||!e.detail)run(current,false);swiped=false};
  let hover;
  stage.onpointerenter=e=>{
   clearTimeout(hover);
   if(e.pointerType==='mouse'&&motion()&&!film.controls)hover=setTimeout(()=>{
    if(root.isConnected&&stage.matches(':hover')&&!film.controls&&!document.hidden)run(current,true);
   },95)
  };
  stage.onpointerdown=()=>clearTimeout(hover);
  stage.onpointerleave=()=>{clearTimeout(hover);if(!film.controls&&film.hasAttribute('src'))stop()};
  const hide=()=>{if(document.hidden){clearThumb();if(film.controls)film.pause();else stop()}};
  const watch=new MutationObserver(()=>{if(!root.isConnected)dispose()});
  watch.observe(view,{childList:true,subtree:true});
  document.addEventListener('closevoice87',stop);
  document.addEventListener('visibilitychange',hide);
  dispose=()=>{clearTimeout(hover);watch.disconnect();document.removeEventListener('closevoice87',stop);document.removeEventListener('visibilitychange',hide);clearThumb();stop()};
  if(takes.length)select(takes[0]);
 }
 window.Cinema88={build,mount};
})();
