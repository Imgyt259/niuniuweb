
 const aPlatforms={all:'全部',bilibili:'B 站',douyin:'抖音',huya:'虎牙',local:'站内直放'}
 const directA=c=>/\.(mp4|webm)(?:\?|$)/i.test(c.url)
 const platformA=c=>directA(c)?'local':c.platform
 const sourceA=c=>aPlatforms[platformA(c)]||'外部视频'
 const playsA=c=>c.play_count>0?Number(c.play_count).toLocaleString('zh-CN')+' 次播放':'播放量暂缺'
 function aPicture(c,hero=false){
   return `<div class="a-cover${c.pic?'':' a-missing'}">${c.pic?`<img loading="${hero?'eager':'lazy'}" src="${esc(c.pic)}" alt="${esc(c.title)}">`:'<span>鲤鱼炫<br><small>暂缺封面</small></span>'}
    ${hero?'<span class="a-play" aria-hidden="true"></span>':`<span class="a-platform">${sourceA(c)}</span>`}
    ${c.duration?`<span class="a-duration">${esc(c.duration)}</span>`:''}</div>`
 }
 function aClipCard(c,i){
   const front=directA(c),tag=front?'article':'a'
   return `<${tag} class="a-clip" id="clip-${+c.id}" data-clip="${+c.id}" ${front?'':`href="${aURL(c.url)}" ${outside}`}>
     ${front?`<video controls playsinline preload="none" poster="${esc(c.pic||'')}" src="${aURL(c.url)}"></video>`:aPicture(c)}
     <div class="a-clipText"><div class="a-info"><small>${String(i+1).padStart(3,'0')}　${aDate(c.pub_ts||c.created_at)}</small><b>${playsA(c)}</b></div>
     <h3>${esc(c.title)}</h3><p>${esc(c.description?.trim()||'原片未提供简介')}</p>
     <div class="a-info"><span>${aAuthor(c.author_nick,c.member_verified)}</span>${front?`<a href="${aURL(c.url)}" download>下载视频</a>`:`<span>看原片 ↗</span>`}</div></div></${tag}>`
 }
 function aClips(d){
   return `<section class="a-theater a-glass" aria-label="高播放量推荐">
   <div id="feature" aria-live="off"></div>
   <div class="a-controls">${aBtn('‹','data-shift="-1" aria-label="上一条推荐"','a-round')}<span id="featureNo"></span>${aBtn('›','data-shift="1" aria-label="下一条推荐"','a-round')}${aBtn(a.paused?'自动轮播':'暂停轮播','id="pauseReel"','a-plain')}</div></section>
   <section class="a-section" id="library">
    ${aHeading('全部切片',aLink('＋ 分享切片','#/submit?kind=clip'),'<span id="result" role="status"></span>')}
    <div class="a-tools"><div id="platforms" class="a-row"></div>
    <div class="a-row"><select id="sortClips" aria-label="切片排序"><option value="default">默认顺序</option><option value="new">最近发布</option><option value="views">播放量从高到低</option><option value="old">最早发布</option></select>
    ${aBtn('清空筛选','data-reset','a-plain')}</div></div>
    <div class="a-row a-index" id="skipList"></div><div id="catalog" class="a-catalog"></div>
    <div id="clipEnd" class="a-end"></div></section>`
 }
 function aBindClips(d){
   const search=qA('#findClip'),sort=qA('#sortClips'),theater=qA('.a-theater'),list=qA('#catalog')
   let current=[],shown=[],hover=false,visible=true
   const popularity=(x,y)=>(y.play_count||0)-(x.play_count||0),age=c=>c.pub_ts||c.created_at
   function feature(delta=0){
     theater.hidden=!shown.length
     if(!shown.length)return
     a.rank=(a.rank+delta+shown.length)%shown.length
     let c=shown[a.rank],source=sourceA(c)
     qA('#feature').innerHTML=`<a href="${aURL(c.url)}" ${outside} class="a-feature">${aPicture(c,true)}
       <div class="a-featureText"><div class="a-over"><i></i>${c.play_count?'高播放推荐':'切片推荐'}　/　${source}</div>
       <h2>${esc(c.title)}</h2><div class="a-row a-feet"><strong>${playsA(c)}</strong><span>${aAuthor(c.author_nick,c.member_verified)}</span><b>去${source}看 ↗</b></div></div></a>`
     qA('#featureNo').textContent=String(a.rank+1).padStart(2,'0')+' / '+String(shown.length).padStart(2,'0')
     qA('.a-controls').hidden=shown.length<2
   }
   function filter(reset=false){
     a.query=search.value;a.order=sort.value
     const terms=a.query.toLowerCase().trim().split(/\s+/)
     const hits=d.clips.filter(c=>{const text=[c.title,c.description,c.author_nick,c.bvid,c.tags].join(' ').toLowerCase();return terms.every(t=>text.includes(t))})
     const matches=k=>hits.filter(c=>k==='all'||platformA(c)===k)
     current=matches(a.platform)
     if(a.order!=='default')current.sort(a.order==='views'?popularity:a.order==='new'?(x,y)=>age(y)-age(x):(x,y)=>age(x)-age(y))
     if(reset)a.rank=0
     shown=current.filter(c=>!directA(c)).sort(popularity).slice(0,5)
     feature()
     qA('#platforms').innerHTML=Object.entries(aPlatforms).map(([k,label])=>aBtn(`${label} <small>${matches(k).length}</small>`,`data-plat="${k}" aria-pressed="${a.platform===k}"`,'a-tab')).join('')
     qA('#result').textContent=`${a.query.trim()?`「${a.query.trim()}」 · `:''}${current.length} / ${d.clips.length} 条`
     qA('[data-jump="library"]').textContent=(a.platform==='all'&&!a.query?'全部':'找到')+` ${current.length} 条 ↓`
     qA('#skipList').innerHTML=current.length>40?'<span>快速定位</span>'+current.map((c,i)=>i%40===0?aJump(`${i+1} – ${Math.min(i+40,current.length)}`,'clip-'+c.id,'a-plain'):'').join('')+aJump('最后一条 ↓','clip-'+current.at(-1).id,'a-plain'):''
     list.innerHTML=current.map((c,i)=>aBreak(i,current.length,'library','平台与排序')+aClipCard(c,i)).join('')
     qA('#clipEnd').innerHTML=current.length?`已列出 ${current.length} 条${current.length===d.clips.length?' · 已到片单末尾':''}　${aJump('回到片单 ↑','library')}`:`没有找到匹配的切片。　${aBtn('查看全部','data-reset','a-gold')}`
     qA('[data-lucky]').disabled=!current.length
   }
   const pause=qA('#pauseReel')
   sort.value=a.order;filter()
   search.oninput=()=>filter(true)
   search.onkeydown=e=>{if(e.key==='Enter')aGo('library')}
   sort.onchange=()=>filter(true)
   qA('.a-page').addEventListener('click',e=>{
      const t=e.target.closest('button');if(!t)return
      const v=t.dataset
      if(v.shift)feature(+v.shift)
      if(t===pause){a.paused=!a.paused;t.textContent=a.paused?'自动轮播':'暂停轮播'}
      if(v.plat){a.platform=v.plat;filter(true);qA(`[data-plat="${v.plat}"]`).focus({preventScroll:true});aGo('library',true)}
      if('reset' in v){search.value='';sort.value='default';a.platform='all';filter(true);aGo('library',true)}
      if('lucky' in v && current.length){
        const id='clip-'+current[Math.floor(Math.random()*current.length)].id
        aGo(id,true);qA('#'+id).classList.add('a-caught');setTimeout(()=>document.getElementById(id)?.classList.remove('a-caught'),2600)
      }
   })
   theater.onpointerenter=e=>hover=e.pointerType==='mouse'
   theater.onpointerleave=()=>hover=false
   const io=new IntersectionObserver(([r])=>visible=r.isIntersecting);io.observe(theater)
   const timer=setInterval(()=>{if(!a.paused&&visible&&!hover&&!document.hidden&&!qA("#feature").matches(":focus-within")&&shown.length>1)feature(1)},7000)
   a.timers.push(()=>{clearInterval(timer);io.disconnect()})
 }
