
 function aAlbums(d){
    const groups={desktop:[],mobile:[],fanart:[...d.fanart],stickers:d.stickers}
    for(const photo of d.wallpapers){
       const kind=fanartFiles.has(photo.image_url.split('/').pop())?'fanart':photo.direction||photo.aspect
       groups[kind].push(photo)
    }
    return groups
 }
 function aGalSubmit(){return ui.galFilter==='stickers'?submitUrl('sticker'):submitUrl('gallery',ui.galFilter||'desktop')}
 function aPicActions(x){
   return aBtn('看原图',`data-sm-lb="${x.id}"`,'a-plain')+
     (x.kind==='sticker'?aBtn('复制',`data-copy-sticker="${x.id}"`,'a-plain'):'')+
     aLink(x.kind==='sticker'?'保存 ↓':'下载 ↓',x.image_url,'a-plain',`${outside} download="${esc(x.title)}"`)+
     (/^https?:/.test(x.source_url)?aLink('来源 ↗',x.source_url,'a-plain',outside):'')
 }
 function aGallery(d){
   const groups=aAlbums(d),tab=ui.galFilter||'desktop',album=groups[tab]
   return `<div class="a-row a-tabs">${Object.entries(groups).map(([k,arr])=>aLink(`${galleryLabels[k]} <small>${arr.length}</small>`,'#/gallery?tab='+k,'a-tab',`aria-current="${k===tab?'page':'false'}"`)).join('')}</div>
   <section class="a-stage" id="stage" aria-label="组图预览">
     <div id="aPrint"></div>
     <div class="a-caption"><div class="a-row">${aBtn('‹','data-slide="-1" aria-label="上一张"','a-round')}<span id="aIndex"></span>${aBtn('›','data-slide="1" aria-label="下一张"','a-round')}</div>
       <div id="aLabel"></div><div class="a-strip" aria-label="同组缩略图"></div>
     </div>
   </section>
   <section class="a-section" id="photos">${aHeading(galleryLabels[tab],aLink('＋ 投递'+galleryLabels[tab],aGalSubmit()),`${album.length} 张`)}
   <div class="a-album a-${tab}">${album.map((x,i)=>aBreak(i,album.length,"stage","回到大图",12)+`<article class="a-tile">
    <button type="button" data-sm-lb="${x.id}" aria-label="查看原图 ${esc(x.title)}"><img src="${esc(x.thumb_url)}" loading="lazy" alt="${esc(x.title)}"></button>
    <div><h3>${esc(x.title)}</h3><small>${aAuthor(x.author_nick,x.member_verified)} · ${x.downloads} 次下载</small>
    <div class="a-row">${aPicActions(x)}${aBtn('投到水面 ↑',`data-project="${i}"`,'a-plain')}</div></div></article>`).join('')}</div></section>`
 }
 function aBindGallery(d){
   const tab=ui.galFilter||'desktop',album=aAlbums(d)[tab],stage=qA('#stage')
   let i=a.gal[tab]||0
   function show(index){
     i=(index+album.length)%album.length;a.gal[tab]=i
     const x=album[i],src=x.kind==='sticker'?x.image_url:x.preview_url
     qA('#aPrint').innerHTML=`<button type="button" class="a-print" data-sm-lb="${x.id}" aria-label="查看原图 ${esc(x.title)}"><img alt="${esc(x.title)}" src="${esc(src)}"></button>
       <button type="button" class="a-mirror" id="mirror" aria-label="轻触倒影，让水面泛起涟漪"><img src="${esc(src)}" alt=""></button>`
     qA('#aLabel').innerHTML=`<h2>${esc(x.title)}</h2><p>${aAuthor(x.author_nick,x.member_verified)}　${aDate(x.created_at)}</p><div class="a-row">${aPicActions(x)}</div>`
     qA('#aIndex').textContent=(i+1)+' / '+album.length
     const offset=Math.min(Math.max(0,i-2),Math.max(0,album.length-5))
     qA('.a-strip').innerHTML=album.slice(offset,offset+5).map((p,j)=>`<button type="button" data-thumb="${offset+j}" aria-label="${esc(p.title)}" aria-pressed="${offset+j===i}"><img src="${esc(p.thumb_url)}" alt=""></button>`).join('')
     qA('#mirror').onclick=e=>{if(!still.matches)e.currentTarget.animate([{filter:'blur(1px)'},{filter:'blur(5px)',transform:'scaleX(1.08)'},{filter:'blur(1px)'}],950)}
   }
   show(i)
   qA('.a-page').addEventListener('click',async e=>{
     const t=e.target.closest('button');if(!t)return
     const v=t.dataset
     if(v.slide)show(i+Number(v.slide))
     if('thumb' in v){show(+v.thumb);qA(`[data-thumb="${v.thumb}"]`).focus({preventScroll:true})}
     if('project' in v){show(+v.project);aGo('stage')}
     if(v.copySticker){
       try{
         const img=new Image();img.src=d.stickers.find(x=>x.id===+v.copySticker).image_url;await img.decode()
         const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight
         canvas.getContext('2d').drawImage(img,0,0)
         const png=await new Promise(res=>canvas.toBlob(res))
         await navigator.clipboard.write([new ClipboardItem({'image/png':png})])
         toast('已复制静态图片，动图请使用「保存」')
       }catch{toast('浏览器未允许复制，请使用「保存」')}
     }
   })
   stage.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();show(i+(e.key==='ArrowLeft'?-1:1))}}
 }
