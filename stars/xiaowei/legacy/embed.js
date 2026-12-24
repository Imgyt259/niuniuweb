(() => {
  const mode = new URLSearchParams(location.search).get('mode');
  if (!['cards','club','wall','cheer'].includes(mode)) return;
  document.documentElement.dataset.embed = mode;
  window.XiaoweiTheme?.syncMeta();
  const send = route => parent.postMessage({type:'xiaowei:navigate',route}, location.origin);
  document.addEventListener('DOMContentLoaded', () => {
    const launch = document.createElement('div');
    launch.id = 'cheer-launch';
    launch.innerHTML = '<h2>小唯应援现场</h2><button type="button">进入应援现场 ♡</button>';
    document.querySelector('#main').append(launch);
    launch.querySelector('button').onclick=()=>document.querySelector('#cheer').click();
    if(mode==='cheer') document.querySelector('#cheer').click();
    // Wait only for the visible feature artwork. A slow photo must not block controls.
    const artwork=mode==='cheer'?'#portrait':mode==='cards'?'.stack img':'';
    const ready=()=>parent.postMessage({type:'xiaowei:ready'},location.origin);
    requestAnimationFrame(()=>{
      const images=artwork?[...document.querySelectorAll(artwork)]:[];
      const decoded=Promise.allSettled(images.map(img=>{
        img.loading='eager';img.fetchPriority='high';
        return img.decode();
      }));
      Promise.race([decoded,new Promise(resolve=>setTimeout(resolve,550))]).then(()=>requestAnimationFrame(ready));
    });
    document.addEventListener('click',e=>{
      const link=e.target.closest('a[href]'); if(!link)return;
      const href=link.getAttribute('href');
      const routes={'#/home':'home','#/archive':'archive','#/clips':'clips','#/gallery':'gallery','#/wall':'wall','#/submit':'submit','#book':'gallery','#stage':'clips','#encore':'dance','#collector':'cards','#club':'club'};
      if(routes[href] && !(mode==='wall'&&href==='#/wall') && !(mode==='cards'&&['#club','#collector'].includes(href)) && !(mode==='club'&&href==='#club')){
        e.preventDefault(); e.stopImmediatePropagation();send(routes[href]);
      }
    },true);
  });
})();
