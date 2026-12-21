(() => {
  'use strict';
  const manifest=window.XiaoweiPhotoManifest||{};
  const dir='/stars/xiaowei/assets/';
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
    const rows=(view||isHero)?[entry[2]]:[entry[0],entry[2]];
    const candidates=[...new Map(rows.map(row=>[row[0],row])).values()].map(row=>dir+row[0]+' '+row[1]+'w').join(', ');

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
  function hero(img,src,sizes){
    const entry=photo(src);
    img.fetchPriority='high';img.decoding='async';
    if(entry){
      const base=dir+'quality/fast/'+entry[0][0];
      img.sizes=sizes;
      img.srcset=base+'-960.webp 960w, '+base+'-1440.webp 1440w';
      known.set(img,src);
    }
    img.src=src;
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
  function queue(img){queued.add(img);if(!raf)raf=requestAnimationFrame(flush);}
  function flush(){
    raf=0;
    // Batch layout reads before changing any responsive image attributes.
    const visible=[...queued].filter(img=>img.isConnected&&img.closest('#photos')===null);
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
    addEventListener('resize',()=>document.querySelectorAll('img').forEach(queue),{passive:true});
    document.addEventListener('error',e=>{
      const img=e.target;
      if(img instanceof HTMLImageElement&&known.has(img)&&img.hasAttribute('srcset')){
        img.removeAttribute('srcset');img.removeAttribute('sizes');known.delete(img);
      }
    },true);
  }
  window.XiaoweiPhotoQuality={hero,apply,hd,thumb};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();