// 从中央相片打开五景，在此保留原有写真和主题功能。
(() => {
  const {photos}=BangbangPhotos;
  const print=document.querySelector('#scene-print');
  const selected=()=>({dawn:'dawn-hero',noon:'noon-1',dusk:'dusk-hero',night:'night-1',christmas:'xmas-dress'})[document.documentElement.dataset.scene];
  let shown;
  function update(){
    const key=selected();
    if(key===shown)return;
    shown=key;
    const img=new Image();
    img.alt=photos[key].text;
    img.src=dayCycle.large(dayCycle.covers[document.documentElement.dataset.theme]);
    img.style.objectPosition=photos[key].at;
    const old=print.firstElementChild;
    print.append(img);
    if(!old)return;
    img.decode().catch(()=>{}).then(()=>{
      if(img!==print.lastElementChild)return;
      if(!matchMedia('(prefers-reduced-motion:reduce)').matches){
        img.animate([{opacity:0,transform:'scale(1.03)'},{opacity:1,transform:'none'}],
          {duration:950,easing:'cubic-bezier(.22,1,.36,1)'});
      }
      setTimeout(()=>{while(img.previousElementSibling)img.previousElementSibling.remove()},960);
    });
  }
  new MutationObserver(()=>{if(shown)update()}).observe(document.documentElement,{attributeFilter:['data-scene']});
  // 大厅还开着就先不取，选好去哪再取，免得换景后白下一张
  const hall=document.querySelector('#overture');
  if(hall.open){
    document.addEventListener('cover-selected',update,{once:true});
    hall.addEventListener('close',update,{once:true});
  }else update();
  print.onclick=()=>{
    const key=selected();
    BangbangLightbox.open({title:photos[key].text,image_url:BangbangPhotos.full(key)});
  };
  document.querySelector('#return-flight').onclick=()=>Luna.enter();
  addEventListener('hashchange',()=>{
    // 从内页进来、还没见过大厅的访客，第一次回首页时看一次
    if(!document.querySelector('#home').hidden&&!dayCycle.hall.met)Luna.enter();
  });
})();

// 子页保留所选照片和触点处的一只蝶。静态合成，不重启大厅的动画循环。
(() => {
  const view=document.getElementById('bbView');
  const plate=document.createElement('div');
  plate.className='exposed';
  plate.setAttribute('aria-hidden','true');
  const picture=new Image(),spark=Luna.prism(),wing=document.createElement('i');
  wing.className='resting';
  // 从同一组点生成遮罩和两条色散边，避免窗口变化后亮边脱离相片。
  const edge=Array.from({length:201},(_,i)=>{
    const t=i/200;
    return [4+32*(2*t-1)**2+2.6*Math.sin(17*t)+1.3*Math.sin(38*t)+.54*Math.sin(86*t)+.27*Math.sin(205*t),t*100];
  });
  Luna.edge=edge;
  picture.style.clipPath='polygon('+edge.map(([x,y])=>x+'% '+y+'%').join(',')+',100% 100%,100% 0)';
  document.querySelector('#scene-print').style.setProperty('--edge',picture.style.clipPath);
  plate.innerHTML='<svg viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="spectrum" x2="0" y2="1"><stop stop-color="#78bade"/><stop offset=".29" stop-color="#ffe5ba"/><stop offset=".48" stop-color="#cbefff"/><stop offset=".62" stop-color="#fff9d9"/><stop offset=".79" stop-color="#ffbb7a"/><stop offset="1" stop-color="#bbcddd"/></linearGradient></defs><polyline fill="none" stroke="url(#spectrum)" stroke-width=".26" points="'+edge.join(' ')+'"/></svg>';
  plate.prepend(picture);plate.append(spark,wing);
  const glint=document.createElement('div');
  glint.className='coast-glint';
  const rim=plate.querySelector('svg').cloneNode(true);
  rim.querySelector('linearGradient').id='home-spectrum';
  rim.querySelector('polyline').setAttribute('stroke','url(#home-spectrum)');
  const landed=wing.cloneNode();

  glint.append(rim,Luna.prism(),landed);
  document.querySelector('.flight-space').append(glint);
  const lines={archive:'我是邦邦，睡醒就播。',gallery:'从清晨的海风，到深夜的灯火。',clips:'那一秒，你也在吗？',wall:'留一句话，等她看见。',submit:'把你记得的那一刻，留给大家。'};
  function develop(){
    if(!Luna.routes)return;
    const head=view.querySelector(':scope > :first-child > .m-head');
    if(!head||!document.body.classList.contains('inside')||head.contains(plate))return;
    const key=document.querySelector('nav [data-route].is-on')?.dataset.route||location.hash.split('/')[1]?.split('?')[0];
    const route=Luna.routes.find(r=>r[1]===key)||Luna.routes[1];
    picture.src=dayCycle.large(route[2].replace('-640.webp',''));
    picture.style.objectPosition=route[3];
    document.body.style.setProperty('--tint',route[4]);
    head.classList.add('chapter-art');
    const subtitle=head.querySelector('p');
    if(subtitle&&lines[key])subtitle.textContent=lines[key];
    plate.classList.toggle('enter-art',!document.querySelector('#overture').open);
    head.prepend(plate);
  }
  new MutationObserver(develop).observe(view,{childList:true,subtree:true});
  develop();
})();
