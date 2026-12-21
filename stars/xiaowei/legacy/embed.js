(() => {
  const mode = new URLSearchParams(location.search).get('mode');
  if (!['cards','club','wall','cheer'].includes(mode)) return;
  document.documentElement.dataset.embed = mode;
  const send = route => parent.postMessage({type:'xiaowei:navigate',route}, location.origin);
  document.addEventListener('DOMContentLoaded', () => {
    const launch = document.createElement('div');
    launch.id = 'cheer-launch';
    launch.innerHTML = '<h2>小唯应援现场</h2><button type="button">进入应援现场 ♡</button>';
    document.querySelector('#main').append(launch);
    launch.querySelector('button').onclick=()=>document.querySelector('#cheer').click();
    if(mode==='cheer') document.querySelector('#cheer').click();
    document.addEventListener('click',e=>{
      const link=e.target.closest('a[href]'); if(!link)return;
      const href=link.getAttribute('href');
      const routes={'#/home':'home','#/archive':'archive','#/clips':'clips','#/gallery':'gallery','#/wall':'wall','#/submit':'submit','#book':'gallery','#stage':'clips','#encore':'dance','#ruan':'ruan','#collector':'cards','#club':'club'};
      if(routes[href] && !(mode==='wall'&&href==='#/wall') && !(mode==='cards'&&['#club','#collector'].includes(href)) && !(mode==='club'&&['#club','#ruan'].includes(href))){
        e.preventDefault(); e.stopImmediatePropagation();send(routes[href]);
      }
    },true);
  });
})();
