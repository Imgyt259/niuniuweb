(() => {
  'use strict';
  const manifest=window.XiaoweiPhotoManifest||{};
  const dir='/stars/xiaowei/assets/';
  const fast960=new Set(['frame-1.webp','frame-5.webp','frame-6.webp','look-35.webp','look-36.webp','look-37.webp','silk.jpg']);
  const known=new WeakMap();
  function photo(src){
    if(!src)return null;
    try{
      const url=new URL(src,location.href);
      if(url.origin!==location.origin||!url.pathname.startsWith(dir))return null;
      const name=decodeURIComponent(url.pathname.slice(dir.length));
      return Object.hasOwn(manifest,name)?manifest[name]:null;
    }catch{return null}
  }
  const srcFor=(entry,index=2)=>dir+entry[index][0];
  function hd(src){const entry=photo(src);return entry?srcFor(entry):src;}
  function sizesFor(img,entry,options){
    if(options.width)return Math.ceil(options.width)+'px';

    if(img.closest('dialog,#galleryViewer,#lightbox,#concert'))return '100vw';
    if(img.closest('.gallery,#slots,.strip,.clip-card'))return '(max-width: 800px) 44vw, 20vw';
    return '(max-width: 800px) 82vw, 35vw';
  }
  function apply(img,source,options={}){
    const src=source||img.getAttribute('src'),entry=photo(src);
    if(!entry){
      if(known.has(img)){img.removeAttribute('srcset');img.removeAttribute('sizes');known.delete(img);}
      return;
    }
    const view=options.hd || Boolean(img.closest('#viewer,#galleryViewer,#lightbox')) || ['full','lightboxImage','portrait','picked'].includes(img.id);
    const isHero=options.hero||Boolean(img.closest('#photos'));
    const origName=entry[0][0], origW=entry[0][1];
    const origUrl=srcFor(entry);
    const list=[];
    if(!(view||isHero)&&origW>480)list.push(dir+'quality/fast/'+origName+'-480.webp 480w');
    list.push(origUrl+' '+entry[2][1]+'w');
    const candidates=list.join(', ');

    const sz=view?'100vw':sizesFor(img,entry,options);
    if(img.getAttribute('sizes')!==sz)img.setAttribute('sizes',sz);
    if(img.getAttribute('srcset')!==candidates)img.setAttribute('srcset',candidates);
    known.set(img,src);
    if(isHero)img.fetchPriority='high';
    else if(!img.hasAttribute('decoding'))img.decoding='async';
    // Keep the canonical source intact for the old card album and original-photo links.
    // If an optimized rendition fails to decode, the image can still load the source.
  }
  function thumb(src){
    const entry=photo(src);
    return entry?dir+'quality/fast/'+entry[0][0]+'-480.webp':src;
  }
  function hero(img,src,sizes,priority='high'){
    const entry=photo(src);
    img.fetchPriority=priority;img.decoding='async';
    if(entry){
      const name=entry[0][0], origW=entry[0][1];
      const base=dir+'quality/fast/'+name;
      const origUrl=srcFor(entry);
      const list=[];
      if(origW>480)list.push(base+'-480.webp 480w');
      if(origW>960&&fast960.has(name))list.push(base+'-960.webp 960w');
      list.push(origUrl+' '+origW+'w');
      img.sizes=sizes;
      img.srcset=list.join(', ');
      known.set(img,src);
    }
    img.src=src;
  }
  // Keep only a few decoded images. Rapid swipes cancel obsolete full-size requests.
  const decoded=new Map(), jobs=new WeakMap(), controlled=new WeakSet();
  const constrained=()=>navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType||'');
  function cancel(img){
    const job=jobs.get(img);
    if(job){clearTimeout(job.timer);job.loader?.removeAttribute('src');jobs.delete(img)}
  }
  function tile(img,src,previewSrc=''){
    cancel(img);controlled.add(img);
    img.decoding='async';img.removeAttribute('srcset');img.removeAttribute('sizes');
    const small=previewSrc||thumb(src);
    img.onerror=()=>{img.onerror=null;if(small!==src)img.src=src};
    if(img.getAttribute('src')!==small)img.src=small;
  }
  function detail(img,src,delay=0,previewSrc=''){
    const target=hd(src);
    if(jobs.get(img)?.target===target||img.getAttribute('src')===target)return;
    if(decoded.has(target)){
      cancel(img);controlled.add(img);
      img.decoding='async';img.removeAttribute('srcset');img.removeAttribute('sizes');
      img.onerror=null;img.src=target;
      return;
    }
    const initial=previewSrc||thumb(src);
    tile(img,src,initial);
    if(target===initial)return;
    const job={target};jobs.set(img,job);
    const show=()=>{
      if(jobs.get(img)!==job)return;
      img.onerror=null;img.src=target;jobs.delete(img);
    };
    job.timer=setTimeout(async()=>{
      const loader=job.loader=new Image();
      loader.decoding='async';loader.fetchPriority='high';loader.src=target;
      try{
        await loader.decode();
        if(jobs.get(img)!==job)return;
        decoded.set(target,loader);
        while(decoded.size>3)decoded.delete(decoded.keys().next().value);
        show();
      }catch{
        if(jobs.get(img)!==job)return;
        jobs.delete(img);
        if(src!==target)img.src=src;
      }
    },delay);
  }
  let warmTimer, warmImages=[];
  function warmTiles(sources){
    clearTimeout(warmTimer);
    warmImages.forEach(img=>{if(!img.complete)img.removeAttribute('src')});
    warmImages=[];
    if(constrained()||document.hidden||!sources.length)return;
    warmTimer=setTimeout(()=>{
      if(document.hidden)return;
      warmImages=sources.slice(0,4).map(src=>{
        const image=new Image();image.fetchPriority='low';image.decoding='async';
        image.src=thumb(src);return image;
      });
    },400);
  }
  function refreshDownload(link){
    const href=link.getAttribute('href'),entry=photo(href);
    if(!entry||!link.hasAttribute('download'))return;
    if(srcFor(entry)===dir+entry[0][0])return;
    link.href=srcFor(entry);
    const filename=href.split('/').pop().split('?')[0].replace(/\.[^.]+$/,'');
    link.download=filename+'-HD.webp';
    if(link.textContent.includes('原图'))link.textContent=link.textContent.replace('原图','高清图');
    link.title='下载高清增强版';
  }
  function prepareVideo(video){
    // Preserve the video's own recorded poster, rather than substituting a photograph.
  }
  let raf=0;
  const queued=new Set();
  function queue(img){if(controlled.has(img)||(!known.has(img)&&!photo(img.getAttribute('src'))))return;queued.add(img);if(!raf)raf=requestAnimationFrame(flush);}
  function flush(){
    raf=0;
    // Batch layout reads before changing any responsive image attributes.
    const visible=[...queued].filter(img=>img.isConnected&&!controlled.has(img)&&img.closest('#photos')===null);
    const widths=visible.map(img=>img.clientWidth);
    visible.forEach((img,i)=>apply(img,null,{width:widths[i]||undefined}));
    queued.clear();
  }
  function scan(node){
    if(node.nodeType!==1)return;
    if(node.matches('img'))queue(node);
    if(node.matches('a[download]'))refreshDownload(node);
    if(node.matches('video[poster]'))prepareVideo(node);
    node.querySelectorAll('img').forEach(queue);
    node.querySelectorAll('a[download]').forEach(refreshDownload);
    node.querySelectorAll('video[poster]').forEach(prepareVideo);
  }
  function init(){
    if(!document.body)return;
    scan(document.body);
    const observer=new MutationObserver(records=>{
      for(const r of records){
        if(r.type==='childList'){r.addedNodes.forEach(scan);}
        else if(r.target.matches('img'))queue(r.target);
        else if(r.target.matches('a[download]'))refreshDownload(r.target);
        else if(r.target.matches('video[poster]'))prepareVideo(r.target);
      }
    });
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['src','href','poster']});
    let resizeTimer;
    addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(!document.hidden)document.querySelectorAll('img').forEach(queue)},150)},{passive:true});
    document.addEventListener('error',e=>{
      const img=e.target;
      if(img instanceof HTMLImageElement&&known.has(img)&&img.hasAttribute('srcset')){
        img.removeAttribute('srcset');img.removeAttribute('sizes');known.delete(img);
      }
    },true);
  }
  window.XiaoweiPhotoQuality={hero,apply,hd,thumb,tile,detail,cancel,warmTiles};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();