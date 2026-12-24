
 const aTypes={clip:['切片','视频外链与封面','水下切片'],gallery:['图像','壁纸、写真与二创','倒影图库'],sticker:['表情包','静态图或 GIF','倒影图库 · 表情包'],meme:['直播间梗','释义、出处与例句','鱼塘档案 · 梗百科']}
 function aSaveForm(){
    const f=qA('#smSubmitForm')
    if(!f)return
    const vals=Object.fromEntries(new FormData(f))
    if(f.elements.file)vals.file=f.elements.file.files[0]||null
    if(f.dataset.smKind==='meme')vals.custom=qA('.ly-new-category').value
    a.drafts[f.dataset.smKind]=vals
 }
 function aSubmit(d,M){
    const tmp=document.createElement('div')
    tmp.innerHTML=M.renderSubmitPage(d,ui)
    const f=qA('form',tmp)
    f.firstElementChild.remove();f.lastElementChild.remove()
    f.className='a-form'
    f.insertAdjacentHTML('beforeend','<div class="a-row"><button id="smSubmitBtn" type="submit" class="a-btn a-gold">校验并预览 ↓</button><span id="check" role="status"></span></div>')
    const kind=ui.submitKind
    const examples=aExamples(kind,d)
    return `<section class="a-choice">${aHeading('选一份礼物','','01 / 选择投稿类型')}
    <div class="a-types">${Object.entries(aTypes).map(([key,[title,desc]],i)=>`<a href="${esc(submitUrl(key,key==='gallery'?a.drafts[key]?.aspect||a.drafts[key]?.kind:null))}" aria-current="${key===kind?'page':'false'}">
    <svg viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${['<rect x="3" y="6" width="26" height="20" rx="4"/><path d="M13 11v10l8-5z"/>','<rect x="3" y="4" width="26" height="24" rx="4"/><circle cx="11" cy="11" r="2.5"/><path d="m4 23 7-5 4 3 7-8 7 8"/>','<path d="M28 17V8q0-4-4-4H8Q4 4 4 8v16q0 4 4 4h9zM17 28v-7q0-4 4-4h7M10 11v1m8-1v1m-8 4q2 3 5 1"/>','<path d="M4 8q0-4 4-4h16q4 0 4 4v12q0 4-4 4H14l-7 5v-5q-3 0-3-4zM10 12h12m-12 5h7"/>'][i]}</svg>
    <h3>${title}</h3><small>${desc}</small></a>`).join('')}</div></section>
    <section class="a-section a-making" id="details">
    <div class="a-glass a-manuscript"><div class="a-over">02 / 填写内容</div><h2>${aTypes[kind][0]}投稿</h2>${f.outerHTML}</div>
    <div class="a-review" id="review"><div class="a-over">03 / 核对预览</div><h2 id="destination"></h2>
    <article id="mock"></article><div class="a-row">${aJump('返回修改 ↑','details','a-plain')}<span id="toPage"></span></div>
    <p>正式发布后内容和署名会公开显示在鲤鱼炫个人站。本次只在本地校验，切换类型可保留草稿，刷新后清空。</p></div></section>
    <section class="a-section a-infoBox">${aHeading('投递前再看一眼')}<div class="a-row"><span>只投稿有权分享的内容。</span><span>检查署名和出处，避免留下私人信息。</span><span>外链需能直接打开对应原片。</span></div></section>${examples}`
 }
 function aBindSubmit(d){
    const kind=ui.submitKind,draft=a.drafts[kind],form=qA('#smSubmitForm')
    if(kind==='meme'&&ui.submitCategory==null&&draft)ui.submitCategory=draft.custom?'':draft.category
    bindSubmission(d)
    const el=form.elements
    if(kind==='clip'){
       el.title.placeholder='例如：鲤鱼炫在满月直播里写给粉丝的信'
       qA('label[for="'+el.url.id+'"]').textContent='视频外链 *（B 站、抖音、虎牙等，正式站可自动补全 BV 封面）'
    }
    if(draft){
       for(const key of ['author_nick','title','url','duration','term','meaning','example'])if(el[key]&&draft[key])el[key].value=draft[key]
       if(kind==='meme'&&draft.custom&&!qA('.ly-new-category').hidden)qA('.ly-new-category').value=draft.custom
       if(draft.file&&el.file){const dt=new DataTransfer();dt.items.add(draft.file);el.file.files=dt.files}
       if(el.url)el.url.dispatchEvent(new Event('input'))
    }
    let last=null,preview=''
    a.timers.push(()=>{if(preview)URL.revokeObjectURL(preview)})
    function update(){
       if(!form.isConnected)return
       qA('#check').textContent=''
       const values=Object.fromEntries(new FormData(form)),file=el.file?.files[0],isImage=kind==='gallery'
       if(file!==last){
         if(preview)URL.revokeObjectURL(preview)
         last=file;preview=''
         if(file&&['image/webp','image/jpeg','image/png','image/gif'].includes(file.type)&&file.size<=(file.type==='image/gif'?3:8)*1024**2)preview=URL.createObjectURL(file)
       }
       if(el.file&&el.file.validationMessage!=='正在识别图片方向，请稍候')el.file.setCustomValidity(file&&!preview?'请选择 PNG、JPG 或 WebP（最多 8 MB），也可选 GIF（最多 3 MB）。':'')
       if(el.url)el.url.setCustomValidity(el.url.value&&!/^https?:\/\//i.test(el.url.value)?'请填写 http 或 https 视频链接':'')
       const title=values.title||values.term||'等待填写'+(kind==='meme'?'梗名':'标题'),tab=el.kind?.value
       if(isImage && form.dataset.ex!==tab){form.dataset.ex=tab;qA("#examples").outerHTML=aExamples(kind,d)}
       const dest=isImage?`倒影图库 · ${galleryLabels[tab]}`:aTypes[kind][2]
       qA('#destination').textContent=dest
       qA('#mock').innerHTML=(kind==='meme'?`<small>${esc(values.category||'待填写分类')}</small>`:preview?`<img src="${preview}" alt="所选投稿图片预览">`:`<div class="a-holder">${kind==='clip'?'切片封面 · 可选':'选图后在此预览'}</div>`)+`<h3>${esc(title)}</h3>
          ${[values.url,values.duration,values.meaning,values.example].filter(Boolean).map(s=>`<p>${esc(s)}</p>`).join('')}<small>@${esc(values.author_nick||'匿名水友')}</small>`
       qA('#toPage').innerHTML=aLink('去看展示位置 →',kind==='clip'?'#/clips':kind==='meme'?'#/memes':'#/gallery?tab='+(isImage?tab:'stickers'),'a-plain')
    }
    form.oninput=update;form.onchange=update
    const obs=new MutationObserver(update)
    if(kind==='gallery')obs.observe(qA('.ly-submit-hint'),{childList:true})
    a.timers.push(()=>obs.disconnect())
    form.onsubmit=e=>{
       e.preventDefault();e.stopPropagation()
       for(const input of form.querySelectorAll('input[required]:not([type="file"]),textarea[required]'))if(!input.value.trim()){input.focus();toast('必填项不能只填空格');return}
       update();if(!form.reportValidity())return
       aSaveForm()
       qA('#check').textContent='本地校验通过，未发布'
       aGo('review')
    }
    update()
 }


 function aExamples(kind,d){
   let end='',href='#/clips'
   if(kind==='clip'){
     const c=d.clips.filter(x=>x.title.includes('满月')).slice(0,3)
     end=`<div class="a-catalog">${c.map(aClipCard).join('')}</div>`
   }else if(kind==='meme'){
     href='#/memes'
     end=`<div class="a-catalog">${d.memes.slice(0,3).map(n=>`<article class="a-note"><small>${esc(n.category)}</small><h3>${esc(n.term)}</h3><p>${esc(n.meaning)}</p><small>${aAuthor(n.author_nick,n.member_verified)}</small></article>`).join('')}</div>`
   }else{
     const tab=kind==='sticker'?'stickers':ui.submitTab
     href='#/gallery?tab='+tab
     end=`<div class="a-album a-${tab}">${aAlbums(d)[tab].slice(0,tab==='desktop'||tab==='fanart'?3:4).map(x=>`<article class="a-tile"><button type="button" data-sm-lb="${x.id}"><img loading="lazy" src="${esc(x.thumb_url)}" alt="${esc(x.title)}"></button><div><h3>${esc(x.title)}</h3><small>${aAuthor(x.author_nick,x.member_verified)}</small></div></article>`).join('')}</div>`
   }
   return `<section id="examples" class="a-section">${aHeading('看看水友的投稿',aLink('查看更多 →',href))}${end}</section>`
 }
