/* HTML 解析到大厅即开始飞行。交互脚本就绪后沿用同一组节点、时间和位置。 */
(()=>{
  const root=document.documentElement;
  if(!root.hasAttribute('data-arriving'))return;
  const hall=document.querySelector('#overture');
  const swarm=Luna.createSwarm(hall.querySelector('.sky'),hall.querySelector('.dust'));
  const beacon=Luna.prism();
  beacon.classList.add('beacon');
  hall.append(beacon);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const events=new AbortController();
  const options={signal:events.signal};
  let previous=0,frame=0,pending,waiting;
  function layout(){
    if(!hall.open)return;
    const slot=hall.querySelector('.featured .slot');
    const r=slot.getBoundingClientRect();
    const stage={x:r.left+r.width/2,y:r.top+r.height/2,width:slot.offsetWidth,height:slot.offsetHeight};
    const light=Luna.corner(stage);
    const bottom=hall.querySelector('.darkroom').getBoundingClientRect().top-8;
    swarm.resize(hall.clientWidth,bottom,stage);
    beacon.style.left=light.x+'px';
    beacon.style.top=light.y+'px';
    swarm.tick(0);
  }
  function fly(now){
    if(!hall.open||reduced.matches)return;
    if(now-previous>=14){
      swarm.tick(previous?Math.min(.055,(now-previous)/1000):0);
      previous=now;
    }
    frame=requestAnimationFrame(fly);
  }
  function restart(){
    cancelAnimationFrame(frame);
    if(!reduced.matches)frame=requestAnimationFrame(fly);
  }
  hall.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button)return;
    pending?.removeAttribute('aria-busy');
    pending=button;
    pending.setAttribute('aria-busy','true');
  },options);
  hall.addEventListener('cancel',e=>{e.preventDefault();pending?.removeAttribute('aria-busy');pending=hall.querySelector('.wordmark')},options);
  addEventListener('resize',layout,options);
  addEventListener('hashchange',()=>{
    if(!/^(#\/?(home)?)?$/.test(location.hash))hall.close();
  },options);
  reduced.addEventListener('change',restart,options);
  hall.querySelector('time').textContent=new Date().toTimeString().slice(0,5);
  hall.showModal();
  hall.focus();
  layout();
  restart();
  root.removeAttribute('data-arriving');
  // 大厅脚本没下下来或太久没接手时，直接放行，不把访客关在大厅里。
  function bail(){
    if(!Luna.first)return;
    const page=Luna.first.finish()?.dataset.page;
    delete Luna.first;
    hall.close();
    if(page&&!/home|live/.test(page))location.hash='/'+page;
  }
  addEventListener('error',e=>{if(/\/overture\.js/.test(e.target.src))bail()},{capture:true,signal:events.signal});
  waiting=setTimeout(bail,12000);
  Luna.first={swarm,beacon,finish(){
    clearTimeout(waiting);
    cancelAnimationFrame(frame);
    events.abort();
    pending?.removeAttribute('aria-busy');
    return pending;
  }};
  // 高清纹理逐张解码，不阻塞首帧，也不重建蝶群。
  if(!navigator.connection?.saveData)for(const file of ['wings.webp','prism.webp','thorax.webp','stardust.webp','halo.png','plume.png','darkroom.png']){
    const img=new Image();
    img.src='/stars/bangbang/assets/'+file;
    img.decode().then(()=>{
      hall.style.setProperty('--'+file.split('.')[0],'url("'+img.src+'")');
    }).catch(()=>{});
  }
})();
