const waveform87={"foshan87":[14,20,18,19,19,16,13,10,12,11,10,9,14,13,12,14,11,12,12,12,10,13,18,17,18,21,16,18,13,18,19,20,19,17,14,10,13,15,17,18,17,19,16,20,21,15,18,15,14,17,18,7],"voice87":[10,9,11,12,15,12,10,12,9,8,21,11,9,11,15,8,6,7,9,10,9,6,6,6,6,10,10,10,11,10,12,9,11,12,10,10,12,12,11,13,15,9,6,7,9,10,11,7,6,6,6,6]};
Object.assign(waveform87,{"hello87":[15,16,15,15,13,13,15,14,14,14,13,13,14,18,20,21,19,19,17,15,15,19,18,14,17,18,16,16,15,14,13,15,19,19,20,18,17,19,16,14,12,12,11,13,16,16,15,17,18,18,14,9],"nature87":[7,7,9,12,15,17,17,15,13,14,14,12,13,15,13,12,12,12,16,15,10,8,9,18,13,12,19,15,16,17,18,17,18,21,20,15,16,18,17,16,16,14,17,17,17,18,15,13,14,8,14,13],"dance87":[10,13,16,17,19,19,15,18,14,18,16,13,18,20,17,19,13,18,18,12,18,15,15,15,16,18,18,17,15,18,16,18,16,21,18,15,13,10,9,16,19,14,18,15,17,12,13,14,12,11,11,15],"hike87":[19,21,17,19,18,17,17,14,18,16,15,16,17,15,16,17,18,19,16,18,15,11,19,15,18,15,10,12,14,20,19,16,20,14,16,16,13,15,17,20,16,16,17,17,19,18,13,14,11,9,10,8]});
window.BangbangArchive=(()=>{
  const {esc}=BangbangPages
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches)document.documentElement.classList.add('natural87')
  const dir='/stars/liaoliao/assets/'
  const mark=document.querySelector('#glow85 .sig85 svg').cloneNode(true)
  mark.querySelector('g')?.remove()
  const drawings=[
   'M8 32Q16 17 29 32T54 32Q46 49 31 43T8 32M18 18l-3-7m15 5V5m12 14 5-9',
   'M10 16h40v29H10zM16 23h24m-24 6h15M6 49h49M43 35v-4a4 4 0 0 0-8 0v4m-2 0h12v7H33z',
   'M12 49q4-12 14-13c-8-3-8-14-3-18q10-7 16 4l10-5-9-8-7-3m12 10 7-3 6 7-14 11q-2 4-9 6 10 2 13 12M18 19l17-4',
   'M21 41V16l27-7v25M21 22l27-7M21 41c0 9-17 11-16 3 1-6 13-9 16-3M48 34c0 8-16 12-16 4 0-6 12-9 16-4'
  ]
  function voice(file,label){
    const bars=waveform87[file].map((h,i)=>'<i style="height:'+h+'px"></i>').join('')
    return '<button type="button" class="v87" data-voice="'+file+'" aria-label="播放'+label+'" aria-pressed="false"><span class="play87"></span><span>'+label+'</span><span class="wave87" aria-hidden="true">'+bars+'</span></button>'
  }
  function source(bv,sec){
    return /^BV\w{10}$/.test(bv)?'<a class="ref87" target="_blank" rel="noopener noreferrer" href="https://www.bilibili.com/video/'+bv+'/?t='+sec+'">原片 ↗</a>':''
  }
  function introduction(){
    const lines=[
      ['性格','nature87','“我是 I 人，但是我熟了之后是很 E 的。”',275],
      ['初见','hello87','“各位老师好。”',99],
      ['唱跳','dance87','“我自己也是会唱歌的，然后也是会跳舞的，会跳中国舞。”',210],
      ['爬山','hike87','“上次有爬了也有四个小时，应该可以。”',311]
    ]
    return '<section class="stories87"><div class="subjects87">'+lines.map(([label],i)=>'<button type="button" aria-controls="story87-'+i+'" aria-pressed="'+(i===0)+'" data-chapter="'+i+'">'+label+'</button>').join('')+'</div>'+
      lines.map(([label,file,quote,sec],i)=>'<article id="story87-'+i+'" '+(i?'hidden':'')+'><h3>'+quote+'</h3><div class="row87">'+voice(file,'听原声')+'<a class="ref87" target="_blank" rel="noopener noreferrer" href="https://www.bilibili.com/video/BV1BzCXzBEiG/?p=22&amp;t='+sec+'">佛山一面 ↗</a></div></article>').join('')+'</section>'
  }
  function note(item){
    const key=['知了','开机密码','迟到敬礼','书包佬'].indexOf(item.term)
    const meaning=item.meaning
    return '<details class="note87"><summary><svg viewBox="0 0 64 56" aria-hidden="true"><path d="'+drawings[Math.max(0,key)]+'"/></svg>'+esc(item.term)+'<i></i></summary><div><p>'+esc(meaning)+'</p>'+
    (item.example?'<q>'+esc(item.example)+'</q>':'')+(item.bvid?'<div class="row87">'+(item.bvid==='BV14rUTzMEaY'?voice('foshan87','面试原声'):'')+source(item.bvid,Number(item.at)||0)+'</div>':key===2?source('BV1hPmXzTERa',1):key===3?'<div class="row87">'+voice('voice87','清唱')+source('BV1MvUjzPEsK',0)+'</div>':'')+'</div></details>'
  }
  // 主站的梗百科可能为空。分站保留七条故事，新投稿按词条合并。
  const stories = [
    {term: "开机密码", category: "直播趣事", meaning: "了了忘了笔记本的开机密码，急了好一阵，最后终于登录成功。", featureRank: 1},
    {term: "知了", category: "粉丝称呼", meaning: "喜欢了了的水友们共同的名字。", featureRank: 2},
    {term: "迟到敬礼", category: "直播趣事", meaning: "来晚了的了了，先向大家敬了个礼。", featureRank: 3},
    {term: "书包佬", category: "直播趣事", meaning: "了了的粤语清唱，水友把这段切片取名为「温柔版书包佬」。", featureRank: 4},
    {category: "初见与日常", term: "十分打十一分", meaning: "佛山面试时，蛋神请了了给他的颜值打分。听到十一分，他又追问了一遍。", bvid: "BV14rUTzMEaY", at: 15},
    {category: "初见与日常", term: "第一次开播", meaning: "第一次开播，了了拿纸巾擦了擦眼泪，又笑了。", bvid: "BV1jfUTzdEW5", at: 218},
    {category: "初见与日常", term: "和花生米一起练舞", meaning: "两个人站在镜子前，一起跟着节拍练动作。", bvid: "BV1xhUvzUEYL", at: 912}
  ]
  const pageSize=6
  function index87(list){
    const clean=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/\s/g,'')
    const merged = new Map(stories.map(item => [clean(item.term), item]))
    const seen = new Set()
    for (const item of list) {
      const key = clean(item.term)
      if (!key || seen.has(key)) continue
      seen.add(key)
      merged.set(key, { ...merged.get(key), ...item })
    }
    const all = [...merged.values()]
    const rank=m=>Number.isFinite(m.featureRank)?m.featureRank:Infinity
    const featured=[...all].sort((a,b)=>rank(a)-rank(b)).slice(0,4)
    const categories=[...new Set(all.map(m=>m.category).filter(Boolean))]
    return {all,featured,categories,clean}
  }
  function shelves(list){
    const {all,featured,categories}=index87(list)
    const menu=all.length<=4?'':`
      <button type="button" class="all87" aria-expanded="false" aria-controls="shelf87">全部故事 · ${all.length} ↗</button>
      <div id="shelf87" hidden>
        <input type="search" aria-label="搜索故事" placeholder="搜索故事" autocomplete="off">
        ${categories.length>1?'<select aria-label="故事分类"><option value="">全部分类</option>'+categories.map(t=>'<option value="'+esc(t)+'">'+esc(t)+'</option>').join('')+'</select>':''}
      </div>`
    return `<section class="collection87" id="bbMemes"><div><h2>直播间里的故事</h2>${menu}</div>
      <div><div class="notes87">${featured.map(note).join('')}</div><div class="pages87" hidden><button type="button" aria-label="上一页">←</button><span aria-live="polite"></span><button type="button" aria-label="下一页">→</button></div></div>
    </section>`
  }
  function bindShelves(book,list){
    const panel=book.querySelector('.collection87'),toggle=panel.querySelector('.all87')
    panel.addEventListener('toggle',e=>{
      const d=e.target
      if(!d.matches('details'))return
      if(!d.open&&current&&d.contains(current.el))stop()
      if(d.open)for(const other of panel.querySelectorAll('details[open]'))if(other!==d)other.open=false
    },true)
    if(!toggle)return
    const {all,featured,clean}=index87(list)
    const shelf=panel.querySelector('#shelf87'),input=shelf.querySelector('input'),filter=shelf.querySelector('select')
    const notes=panel.querySelector('.notes87'),pager=panel.querySelector('.pages87')
    const [prev,next]=pager.querySelectorAll('button')
    let page=0
    function render(reset=true){
      if(current&&panel.contains(current.el))stop()
      if(reset)page=0
      const q=clean(input.value),cat=filter?.value
      const result=shelf.hidden?featured:all.filter(m=>(!cat||m.category===cat)&&clean([m.term,m.meaning,m.example,m.category].join(' ')).includes(q))
      const pages=Math.ceil(result.length/pageSize)
      page=Math.max(0,Math.min(page,pages-1))
      notes.innerHTML=result.slice(page*pageSize,(page+1)*pageSize).map(note).join('')||'<p role="status">没有找到相关故事</p>'
      pager.hidden=pages<2
      prev.disabled=page===0;next.disabled=page>=pages-1
      pager.querySelector('span').textContent=(page+1)+' / '+pages
    }
    toggle.onclick=()=>{
      shelf.hidden=!shelf.hidden
      toggle.setAttribute('aria-expanded',String(!shelf.hidden))
      toggle.textContent=shelf.hidden?'全部故事 · '+all.length+' ↗':'← 返回精选'
      render()
    }
    input.oninput=e=>{if(!e.isComposing)render()}
    input.oncompositionend=()=>render()
    if(filter)filter.onchange=()=>render()
    for(const b of [prev,next])b.onclick=()=>{
      page+=b===next?1:-1;render(false)
      notes.scrollIntoView({block:'start',behavior:'instant'})
      notes.querySelector('summary')?.focus({preventScroll:true})
    }
  }
  function archive(data){
    const s=data.star,room=encodeURIComponent(s.room_id||'31460383')
    return `<div class="folio87">
    <section class="spread87">
      <button class="photo87" type="button" aria-label="树下的了了"><img loading="lazy" decoding="async" src="${dir}portrait87.webp" alt="树下的了了" fetchpriority="high" width="1440" height="1920"></button>
      <div class="identity87">
        <h2 aria-label="了如指掌"><span>了如指掌</span>${mark.outerHTML}<b>知了</b></h2>
        <div class="by87">虎牙户外主播 <i>✦</i> <a href="/data#/room/${room}" target="_blank" rel="noopener noreferrer">${esc(s.room_id)} ↗</a></div>
        <p>了了会唱歌，也会跳中国舞。来佛山面试时，她还在读大四。聊起户外徒步，她记得自己上次一爬就是四个小时。</p>
      </div>
      ${introduction()}
    </section>
    ${shelves(data.memes||[])}</div>`
  }
  let current=null
  function stop(continuing=false){
    if(!current)return
    const {el,a}=current;current=null
    a.pause();el.setAttribute('aria-pressed','false');el.setAttribute('aria-label','播放'+el.children[1].textContent)
    el.querySelectorAll('i').forEach(b=>b.classList.remove('heard'))
    if(continuing!==true)document.dispatchEvent(new CustomEvent('voice87',{detail:false}))
  }
  addEventListener('hashchange',stop)
  addEventListener('pagehide',stop)
  document.addEventListener('closevoice87',stop)
  function listen(el){
    const same=current?.el===el
    stop(!same)
    if(same)return
    const a=new Audio('/stars/liaoliao/media/'+el.dataset.voice+'.mp3')
    current={a,el}
    document.dispatchEvent(new CustomEvent('voice87',{detail:true}))
    el.setAttribute('aria-pressed','true')
    el.setAttribute('aria-label','停止'+el.children[1].textContent)
    const bars=el.querySelectorAll('i')
    a.ontimeupdate=()=>{if(a===current?.a)bars.forEach((b,i)=>b.classList.toggle('heard',i<bars.length*a.currentTime/a.duration))}
    a.onended=()=>{if(a===current?.a)stop()}
    a.play().catch(()=>{if(a===current?.a)stop()})
  }
  function paint(view,html,list=[]){
    if(view.querySelector('.folio87'))return
    view.innerHTML=html
    const book=view.querySelector('.folio87')
    book.querySelector('.photo87').onclick=()=>BangbangLightbox.open({image_url:dir+'portrait87.webp',title:'树下的了了'})
    book.querySelectorAll('[data-chapter]').forEach(btn=>btn.onclick=()=>{
      if(btn.getAttribute('aria-pressed')==='true')return
      stop()
      for(const b of book.querySelectorAll('[data-chapter]')){
        b.setAttribute('aria-pressed',b===btn)
        book.querySelector('#'+b.getAttribute('aria-controls')).hidden=b!==btn
      }
    })
    book.addEventListener('click',e=>{const v=e.target.closest('[data-voice]');if(v)listen(v)})
    bindShelves(book,list)
  }
  return {archive,paint}
})()
