// 应援墙 · 信纸和邮戳
window.BangbangWall = (() => {
  const {esc, arrow, heading, enter, monthDay} = BangbangPages;
  const LIMIT = 120, LIKED = 'liaoliao.likedNotes';

  // 只记在这台设备上，防止手滑连点；存不了（隐私模式）也不影响使用
  const liked = new Set((() => {
    try { const ids = JSON.parse(localStorage.getItem(LIKED)); return Array.isArray(ids) ? ids : []; } catch { return []; }
  })());
  const remember = () => { try { localStorage.setItem(LIKED, JSON.stringify([...liked].slice(-500))); } catch {} };

  const count = n => (Number(n) || 0).toLocaleString('zh-CN');
  function day(time) {
    const at = new Date(Number(time) || NaN), now = new Date();
    if (isNaN(at)) return '';
    const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5);
    return days <= 0 ? '今天' : days === 1 ? '昨天'
      : monthDay(time);
  }

  const heart = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3C6.4 16 3 12.9 3 9.1 3 6.3 5.1 4.4 7.6 4.4c1.8 0 3.4 1 4.4 2.7 1-1.7 2.6-2.7 4.4-2.7C18.9 4.4 21 6.3 21 9.1c0 3.8-3.4 6.9-9 11.2z"/></svg>';

  const cicada=`<svg class="fly984" aria-hidden="true" viewBox="0 0 64 56" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" fill="none">
    <path d="M29 19C9 17 1 31 3 49Q19 50 29 19ZM35 19C55 17 63 31 61 49Q45 50 35 19ZM4 48L28 20M14 36L10 27M15 36L21 37M60 48L36 20M50 36L54 27M49 36L43 37"/>
    <path fill="currentColor" d="M27 17Q32 7 37 17L32 40Z"/><path d="M32 14Q31 7 25 5M32 14Q33 7 39 5"/></svg>`;
  const trail=`<div class="trail984" aria-hidden="true"><svg viewBox="0 0 520 70" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M3 52C123 64 245 4 192 7S192 102 387 25Q466 -4 516 26" stroke-dasharray="2 7"/><path d="M83 35q0 9 7 9-7 0-7 9 0-9-7-9 7 0 7-9M437 4q0 10 8 10-8 0-8 10 0-10-8-10 8 0 8-10" fill="currentColor"/></svg>${cicada}</div>`;
  const measure=new ResizeObserver(entries=>{
    for(const {target} of entries){
      const span=Math.ceil((target.offsetHeight+28)/4);
      if(span)target.style.gridRowEnd='span '+span;
    }
  });
  function flutter(button){
    if(!button.isConnected||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
    const flash=document.createElement('i');
    flash.className='flash984';flash.innerHTML=cicada+'<i>✦</i><i>✦</i>';
    button.append(flash);
    setTimeout(()=>flash.remove(),1400);
  }
  const trims987=new Map();
  function card(n,index) {
    const on = liked.has(n.id);
    return `<article class="w-note kind${[0,1,2,3,5,4,1,2,0,5,3,4][(trims987.get(n.id)??index)%12]} ${n.content.length>30||n.content.includes("\n")?"long984":""}" data-note="${Number(n.id)}" data-tone="${Number(n.id) % 4}">
      <i class="trim984" aria-hidden="true"></i>
      ${n.pinned ? '<span class="w-pin">置顶</span>' : ''}
      <p class="w-text">${esc(n.content)}</p>
      <div class="w-foot"><span class="w-who"><b>${esc(n.nick)}</b>${Number(n.member_verified) === 1 ? `<span class="w-fan" tabindex="0" aria-label="虎牙认证" aria-describedby="fan${Number(n.id)}">✓</span>
        <span class="w-tip" role="tooltip" id="fan${Number(n.id)}">已通过牛牛宇宙虎牙弹幕认证的真实水友</span>` : ''}<small>${day(n.created_at)}</small></span>
        <button type="button" class="w-like" data-like="${Number(n.id)}" aria-pressed="${on}" aria-label="喜欢 ${esc(n.nick)} 的留言">${heart}<span>${count(n.likes)}</span></button></div>

    </article>`;
  }

  function wall(){
   return `<section class="w-wall letters90">
    <div class="head90">${heading('知了成林','')}
    ${trail}<button type="button" class="write90" aria-haspopup="dialog">
     <svg viewBox="0 0 68 50" width="60" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" aria-hidden="true">
      <path fill="var(--paper984)" d="M4 9H64V45H4Z"/><path d="M4 44L28 23H40L64 44"/>
      <path class="flap90" fill="var(--bg)" d="M4 9H64L36 30H32Z"/>
      <circle cx="34" cy="27" r="8" fill="var(--accent-strong)"/><path stroke="var(--bg)" d="M34 22Q34 27 39 27Q34 27 34 32Q34 27 29 27Q34 27 34 22"/>
     </svg>写给了了</button></div>
    <dialog class="paper90 w-blank" aria-labelledby="letterTitle90">
      <form id="smWallForm">
       <label id="letterTitle90" for="wText">给了了</label><span class="seal984" aria-hidden="true">${cicada}</span>
       <textarea id="wText" name="content" required maxlength="${LIMIT}" rows="4" autofocus></textarea>
       <p class="w-hint"><span id="wHint" role="status"></span><small>0/${LIMIT}</small></p>
       <label for="wNick">署名</label><input id="wNick" name="nick" required maxlength="24" autocomplete="nickname">
       <div class="w-do"><button type="button" class="w-close">收起</button><button type="submit" class="send90">寄出</button></div>
      </form>
    </dialog>
    <div class="tools90">
      <button data-order="time" aria-pressed="true">最新</button><button data-order="likes" aria-pressed="false">最多喜欢</button>
      <label><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg><input type="search" placeholder="找留言" aria-label="找留言" maxlength="120"></label>
    </div>
    <div class="board984"></div><button class="more90" hidden>再看一些</button>
   </section>`;
  }

  let notes=[],order='time',limit=12,query='';
  const draft='ll.letter90';
  function render(root,reorder=false){
   const grid=root.querySelector('.board984'),more=root.querySelector('.more90');
   const filtered=notes.filter(n=>!query||[n.nick,n.content].some(v=>String(v).toLowerCase().includes(query)))
    .sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||(order==='likes'?b.likes-a.likes:0)||b.created_at-a.created_at||b.id-a.id);
   const changed=reorder&&!document.hidden&&(document.documentElement.hasAttribute('data-preview-motion')||!matchMedia('(prefers-reduced-motion:reduce)').matches);
   const before=changed?new Map([...grid.querySelectorAll('.w-note')].map(el=>[el.dataset.note,el.getBoundingClientRect()])):null;
   measure.disconnect();
   grid.innerHTML=filtered.slice(0,limit).map(card).join('')||'<p class="empty90">'+(query?'没有找到这条留言':'还没有留言')+'</p>';
   const cards=[...grid.querySelectorAll(".w-note")];
   const spans=cards.map(el=>Math.ceil((el.offsetHeight+28)/4));
   cards.forEach((el,i)=>{el.style.gridRowEnd="span "+spans[i];measure.observe(el)});
   if(changed){
    const positions=cards.map(el=>el.getBoundingClientRect());
    cards.forEach((el,i)=>{
     const now=positions[i],prev=before.get(el.dataset.note);
     if(now.top>innerHeight||now.bottom<0)return;
     const near=prev&&Math.abs(prev.top-now.top)<Math.min(innerHeight*.6,360)&&Math.abs(prev.left-now.left)<now.width*1.25;
     const x=near?Math.sign(prev.left-now.left)*7:0,y=near?Math.sign(prev.top-now.top)*7:7;
     if(Math.abs(x)+Math.abs(y)<1)return;
     el.animate([{transform:'translate('+x+'px,'+y+'px)',opacity:near ? .82 : .6},{transform:'translate(0,0)',opacity:1}],{duration:near?395:305,easing:'cubic-bezier(.2,.75,.22,1)'});
    });
   }
   more.hidden=filtered.length<=limit;
   root.querySelectorAll('[data-order]').forEach(b=>b.setAttribute('aria-pressed',order===b.dataset.order));
  }
  function setup(root){
   const dialog=root.querySelector('dialog'),form=dialog.querySelector('form'),text=form.elements.content,nick=form.elements.nick,hint=form.querySelector('#wHint'),counter=form.querySelector('small');
   const sync=()=>{
    counter.textContent=text.value.length+'/'+LIMIT;
    hint.textContent=/(\S)(?:\s*\1){10,}/u.test(text.value)?'换点别的话吧':'';
    try{sessionStorage.setItem(draft,JSON.stringify([text.value,nick.value]))}catch{}
   };
   try{const saved=JSON.parse(sessionStorage.getItem(draft));if(saved){[text.value,nick.value]=saved;sync()}}catch{}
   form.oninput=sync;
   root.querySelector('.write90').onclick=()=>dialog.showModal();
   form.querySelector('.w-close').onclick=()=>dialog.close();
   dialog.oncancel=e=>{if(form.busy)e.preventDefault()};
   dialog.onclick=e=>{if(e.target===dialog&&!form.busy)dialog.close()};
   form.onsubmit=e=>{
    sync();
    const missing=nick.value.trim()==='';
    if(form.busy||hint.textContent||text.value.trim().length<2||missing){
      e.preventDefault();e.stopPropagation();
      if(!form.busy){hint.textContent=missing?'写个署名吧':hint.textContent||'至少写两个字吧';(missing?nick:text).focus()}
      return;
    }
    settle(form,true);
   };
   form.onreset=()=>{
    try{sessionStorage.removeItem(draft)}catch{}
    dialog.close();counter.textContent='0/'+LIMIT;hint.textContent='';
    order='time';limit=12;query='';root.querySelector('input[type=search]').value='';
   };
   const input=root.querySelector('input[type=search]');
   input.oninput=()=>{query=input.value.trim().toLowerCase();limit=12;render(root)};
   for(const b of root.querySelectorAll('[data-order]'))b.onclick=()=>{if(order===b.dataset.order)return;order=b.dataset.order;limit=12;render(root,true)};
   root.querySelector('.more90').onclick=()=>{limit+=12;render(root)};
  }
  function settle(form=document.getElementById('smWallForm'),busy=false){
    if(!form)return;
    form.busy=busy;
    form.elements.content.readOnly=form.elements.nick.readOnly=busy;
    form.querySelector('.w-close').disabled=busy;
    const send=form.querySelector('.send90');send.disabled=busy;send.textContent=busy?'…':'寄出';
  }
  // ---- 点赞 ----
  async function like(button, toast) {
    const id = Number(button.dataset.like), note = notes.find(n => n.id === id);
    if (!note) return;
    if (liked.has(id)) return;
    const show = on => {
      button=document.querySelector('[data-like="'+id+'"]')||button;
      button.setAttribute('aria-pressed', on);
      button.querySelector('span').textContent = count(note.likes);
    };
    liked.add(id);
    note.likes = (Number(note.likes) || 0) + 1;
    show(true);
    button.classList.add('is-pop');
    try {
      const r = await fetch(`/api/cosmos/wall/${id}/like`, {method: 'POST'});
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(r.status);
      note.likes = j.likes;
      show(true);
      remember();flutter(button);
    } catch {
      liked.delete(id);
      note.likes--;
      show(false);
      toast('没点上，过一会儿再试试');
    }
  }


  function paint(view,html,data,toast){
    let root=view.querySelector('.letters90');
    const incoming=Array.isArray(data.notes)?data.notes:[];
    const fresh=root&&incoming.find(n=>!notes.some(prev=>prev.id===n.id));
    notes=incoming;
    for(const n of incoming)if(!trims987.has(n.id))trims987.set(n.id,trims987.size);
    if(!root){
      order='time';limit=12;query='';view.innerHTML=html;root=view.querySelector('.letters90');
      setup(root);enter(view);
      root.addEventListener('click',e=>{const b=e.target.closest('[data-like]');if(b)like(b,toast)});
      root.onanimationend=e=>e.target.closest('.w-like')?.classList.remove('is-pop');
      if(location.hash==='#/wall?write=1'){root.querySelector('.write90').click();history.replaceState(null,'','#/wall')}
    }
    render(root);
    if(fresh){
      const n=root.querySelector('[data-note="'+Number(fresh.id)+'"]');
      if(n)requestAnimationFrame(()=>{n.classList.add('new90');n.scrollIntoView({block:'nearest'})})
    }
  }
  return {wall,paint,settle:()=>settle()};
})();
