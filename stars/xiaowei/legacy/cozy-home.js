(() => {
  if(new URLSearchParams(location.search).get('mode')!=='club')return;
  const root=document.querySelector('#wonderland');if(!root)return;
  const key='xiaowei.cozy.home.v1';
  const day=()=>new Date().toLocaleDateString('sv-SE');
  const initial=()=>({day:day(),coins:0,done:[],decor:[],visits:0});
  let state;try{state=JSON.parse(localStorage.getItem(key))||initial()}catch{state=initial()}
  if(state.day!==day()){state.day=day();state.done=[]}
  state.coins=Math.max(0,Number(state.coins)||0);state.done=Array.isArray(state.done)?state.done:[];state.decor=Array.isArray(state.decor)?state.decor:[];
  const save=()=>{try{localStorage.setItem(key,JSON.stringify(state))}catch{}};
  const assets='/stars/xiaowei/legacy/cozy-assets/';
  const room=document.createElement('section');room.id='cozy-home';
  room.innerHTML=`
    <div class="cozy-hero">
      <div class="cozy-intro"><span class="cozy-eyebrow">软软的窗边小屋</span><h1>豆奶小家</h1><p>来陪陪软软，把每天的快乐收藏在小家里。</p><div class="cozy-date"><span>今日陪伴</span><b id="cozy-progress">0/3</b><progress id="cozy-meter" max="3" value="0"></progress></div><div class="cozy-balance">小鱼干 <strong id="cozy-coins">0</strong> 条</div></div>
      <div class="cozy-room" id="cozy-room"><div class="cozy-window"><div class="cozy-pane"></div></div><div class="cozy-curtain left"></div><div class="cozy-curtain right"></div><div class="cozy-glow"></div><div class="cozy-floor"></div>
        <div class="cozy-photo"><img id="cozy-cat" src="${assets}nap.webp" alt="窗边休息的软软" decoding="async"><span class="cozy-caption">软软 · 今日陪伴</span></div>
        <span class="cozy-plant" aria-hidden="true">🌿</span><span class="cozy-milk" aria-hidden="true">🥛</span><span class="cozy-paws" aria-hidden="true">🐾</span><div id="cozy-decor" aria-hidden="true"></div>
      </div>
    </div>
    <div class="cozy-play">
      <div class="cozy-care"><h2>今天和软软做什么？</h2><div class="cozy-actions">
        <button data-care="pat"><span>♡</span><b>摸摸软软</b><small>+1 小鱼干</small></button>
        <button data-care="feed"><span>🐟</span><b>喂小零食</b><small>+1 小鱼干</small></button>
        <button data-care="play"><span>🧶</span><b>陪它玩耍</b><small>+1 小鱼干</small></button>
      </div><p id="cozy-message" aria-live="polite">软软正在等你。</p></div>
      <div class="cozy-shop"><h2>小家装饰</h2><div class="cozy-decor-grid">
        <button data-decor="lamp" data-cost="1"><span>✦</span><b>星星小灯</b><small>1 小鱼干</small></button>
        <button data-decor="rug" data-cost="2"><span>🌸</span><b>花朵软垫</b><small>2 小鱼干</small></button>
        <button data-decor="ribbon" data-cost="3"><span>🎀</span><b>粉色蝴蝶结</b><small>3 小鱼干</small></button>
        <button data-decor="moon" data-cost="4"><span>☾</span><b>月光挂饰</b><small>4 小鱼干</small></button>
      </div><p class="cozy-local">装饰和陪伴记录保存在本机。</p></div>
    </div>
    <div class="cozy-legacy-title"><h2>豆奶日常</h2><p>便利店、四格相机、签到护照与原来的软软互动。</p></div>`;
  root.prepend(room);
  const $=s=>room.querySelector(s);
  const cat=$('#cozy-cat');
  cat.addEventListener('error',()=>{if(!cat.src.endsWith('/fallback.webp'))cat.src=assets+'fallback.webp';else{cat.hidden=true;cat.parentElement.classList.add('cozy-photo-unavailable')}});
  if(cat.complete&&!cat.naturalWidth)cat.src=assets+'fallback.webp';
  const decorIcons={lamp:'✦',rug:'🌸',ribbon:'🎀',moon:'☾'};
  const render=()=>{
    $('#cozy-coins').textContent=state.coins;$('#cozy-progress').textContent=state.done.length+'/3';$('#cozy-meter').value=state.done.length;
    room.querySelectorAll('[data-care]').forEach(b=>{const yes=state.done.includes(b.dataset.care);b.classList.toggle('done',yes);b.querySelector('small').textContent=yes?'今日已完成':'＋1 小鱼干'});
    room.querySelectorAll('[data-decor]').forEach(b=>{let yes=state.decor.includes(b.dataset.decor);b.classList.toggle('done',yes);b.querySelector('small').textContent=yes?'已装饰':b.dataset.cost+' 小鱼干'});
    $('#cozy-decor').replaceChildren(...state.decor.filter(k=>decorIcons[k]).map(k=>{const el=document.createElement('span');el.className='cozy-ornament '+k;el.textContent=decorIcons[k];return el}));
  };
  room.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.care){
      const care=b.dataset.care,pictures={pat:'hug.webp',feed:'idle.webp',play:'yawn.webp'};
      const messages={pat:'软软收到你的摸摸啦！',feed:'软软吃饱啦，开心地眯起眼睛。',play:'软软跟着毛线球转了一圈。'};
      $('#cozy-cat').src=assets+pictures[care];
      if(!state.done.includes(care)){state.done.push(care);state.coins++;$('#cozy-message').textContent=messages[care]+' 获得 1 条小鱼干。'}else $('#cozy-message').textContent=messages[care]+' 今日奖励已领取。';
      const photo=$('.cozy-photo');photo.classList.remove('cozy-bounce');void photo.offsetWidth;photo.classList.add('cozy-bounce');
    }else if(b.dataset.decor){
      const type=b.dataset.decor,cost=+b.dataset.cost;
      if(state.decor.includes(type)){$('#cozy-message').textContent='这件装饰已放进小家。';return}
      if(state.coins<cost){$('#cozy-message').textContent='小鱼干还不够，先陪软软玩一玩吧。';return}
      state.coins-=cost;state.decor.push(type);$('#cozy-message').textContent='新装饰已放进房间！';
    }else return;
    save();render()
  });
  render();
})();
