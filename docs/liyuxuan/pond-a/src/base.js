
 const qA=(s,p=view)=>p.querySelector(s), allA=(s,p=view)=>[...p.querySelectorAll(s)]
 const still=matchMedia('(prefers-reduced-motion: reduce)')
 const a={top:{},query:'',platform:'all',order:'default',rank:0,paused:still.matches,gal:{},wall:0,opened:new Set(),likes:new Set(),words:'',nick:'',letter:'',drafts:{},timers:[],songNo:0}
 const aDate=t=>t?new Date(t).toLocaleDateString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit'}).replaceAll('/','.'):''
 const aAuthor=(s,v)=>`@${esc(s||'水友')}${+v===1?'<span class="a-verified" title="已认证虎牙"> ✓ 已认证</span>':''}`
 const aURL=s=>/^https?:\/\//i.test(s)?esc(s):'#'
 const outside='target="_blank" rel="noopener noreferrer"'
 const aBtn=(label,attrs='',type='')=>`<button type="button" class="a-btn ${type}" ${attrs}>${label}</button>`
 const aLink=(label,href,type='',attrs='')=>`<a class="a-btn ${type}" href="${esc(href)}" ${attrs}>${label}</a>`
 const aJump=(text,id,type='')=>aBtn(text,`data-jump="${id}"`,type)
 const aHeading=(title,right='',info='')=>`<div class="a-heading"><h2>${title}</h2>${info?`<small>${info}</small>`:''}<div class="a-row">${right}</div></div>`
 const aSearch=(id,hint,val)=>`<label class="a-search"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input id="${id}" type="search" value="${esc(val)}" placeholder="${hint}" aria-label="${hint}"></label>`
 function aGo(id,instant=false){
    const el=document.getElementById(id)
    if(!el)return
    const h=document.getElementById('lyTopbar').offsetHeight
    if(!el.matches('button,a,input'))el.tabIndex=-1
    el.focus({preventScroll:true})
    scrollBy({top:el.getBoundingClientRect().top-h-18,behavior:still.matches||instant?'instant':'smooth'})
 }
 function aBreak(i,len,id,what,step=24){
   if(!i||i%step||i>=len)return ''
   return '<div class="a-break"><span>'+i+' / '+len+'</span>'+aJump(what+' ↑',id,'a-plain')+aBtn('回到顶部 ↑','data-top','a-plain')+'</div>'
 }
 function aCleanup(){a.timers.splice(0).forEach(fn=>fn()); if(lightboxDialog.open)lightboxDialog.close()}
 function aRemember(){
    if(!state.route)return
    a.top[state.route]=window.scrollY
    if(state.route==='clips'){
       const y=document.getElementById('lyTopbar').offsetHeight
       const match=allA('#catalog .a-clip').find(el=>{const r=el.getBoundingClientRect();return r.bottom>y&&r.top<=y+110})
       a.readingClip=match?.id||null
    }
    if(state.route==='submit')aSaveForm()
 }
 function aResume(){
    if(location.hash.startsWith('#/memes'))return aGo('dict',true)
    if(state.route==='clips' && a.top.clips){
      const match=document.getElementById(a.readingClip)
      if(match && Math.abs((match.getBoundingClientRect().top+scrollY)-a.top.clips)>innerHeight)return aGo(match.id,true)
      scrollTo(0,a.top.clips)
    }
 }
 function aPage(d,M){
    const defs={
      archive:['鱼塘档案','01','PROFILE','直播间梗百科','dict','高光里程碑','milestones',aProfile],
      clips:['水下切片','02','CLIPS',`全部 ${d.clips.length} 条`,'library','捞一段','lucky',aClips],
      gallery:['倒影图库','03','GALLERY','浏览整组','photos','投递作品','give',aGallery],
      wall:['漂流瓶','04','LETTERS',`读 ${d.notes.length} 封信`,'letters','写一封','writing',aWall],
      'song-admin':['每日一曲','05','MUSIC','查看曲单','songs','本地试听','demo',aMusic],
      submit:['投放投稿','06','SUBMIT','填写内容','details','核对预览','review',aSubmit]
    }
    const [title,num,en,jump,id,action,anchor,make]=defs[state.route]
    document.title=`${title} · 鲤鱼炫的蓝色鱼塘 · A 版预览`
    const head=state.route==='clips'?aSearch('findClip','搜片名、简介、作者或标签',a.query):''
    return `<div class="a-page" data-route-page="${state.route}">
       <header class="a-mast">
        <div class="a-ink"><div class="a-over"><i></i>${num}　/　${en}</div><h1>${title}</h1>
        <button type="button" class="ly-sky-trigger a-sky" aria-haspopup="dialog" aria-controls="lyWeather" aria-label="鱼塘天气"><b>鱼塘天气</b>　⌄</button></div>
        <div class="ly-photo-tow" data-photo-tow-layer aria-live="off"></div>
        <div class="a-nav">${head}<div class="a-row">${aJump(jump+' ↓',id,'a-gold')}${anchor==='lucky'?aBtn(action,'data-lucky'):anchor==='give'?aLink(action+' ↗',aGalSubmit()):aJump(action,anchor)}</div></div>
       </header>
       ${make(d,M)}
       <div class="a-tail">${aLink('返回池面','#/home','a-plain')}${aBtn('回到顶部 ↑','data-top')}</div>
       <button class="a-back" type="button" aria-label="回到顶部" data-top hidden>↑</button>
    </div>`
 }
 function aMount(d,M){
    const page=qA('.a-page'),back=qA('.a-back')
    view.setAttribute('aria-live','off')
    let scroll=()=>back.hidden=scrollY<innerHeight*.8
    addEventListener('scroll',scroll,{passive:true});scroll()
    a.timers.push(()=>{removeEventListener('scroll',scroll);view.setAttribute('aria-live','polite')})
    page.addEventListener('click',e=>{
       const t=e.target.closest('button,a')
       if(!t)return
       if(t.hasAttribute('data-top')){window.scrollTo({top:0,behavior:still.matches?'instant':'smooth'});qA('h1').tabIndex=-1;qA('h1').focus({preventScroll:true})}
       if(t.dataset.jump)aGo(t.dataset.jump)
       if(!still.matches&&e.detail&& !t.closest('.ly-photo-tow')){
         const ripple=document.createElement('span')
         ripple.className='a-wave'
         ripple.style.left=e.clientX+'px';ripple.style.top=e.clientY+'px'
         document.body.appendChild(ripple);setTimeout(()=>ripple.remove(),900)
       }
    })
    const nav=document.querySelector('.ly-nav-link.is-on')
    if(nav){
       const topAgain=e=>{ e.preventDefault();window.scrollTo({top:0,behavior:still.matches?'instant':'smooth'}) }
       nav.addEventListener('click',topAgain);a.timers.push(()=>nav.removeEventListener('click',topAgain))
    }
    if(nav)nav.parentElement.scrollLeft=nav.offsetLeft-nav.parentElement.offsetLeft-nav.parentElement.clientWidth*.35
    const act={archive:aBindProfile,clips:aBindClips,gallery:aBindGallery,wall:aBindWall,'song-admin':aBindMusic,submit:aBindSubmit}
    act[state.route](d,M)
 }
 function aProfile(d,M){
    const root=document.createElement('div')
    root.innerHTML=renderArchive(d,M)
    const bio=qA('.sm-pass-body p',root).textContent, role=qA('.sm-pass-sub',root).textContent
    const letter=d.clips.find(c=>c.title.includes('满月直播写给粉丝们的信'))
    const dictionary=qA('.sm-lex-bar',root).parentElement
    dictionary.id='dict'
    return `<section class="a-profile a-glass">
       <div><div class="a-over">虎牙　${esc(d.star.room_id)}　 / 　${esc(d.star.schedule_text)}</div>
       <h2>鲤鱼炫</h2><b>${esc(role)}</b><p>${esc(bio)}</p>
       <div class="a-row">${aBtn('认识电饭煲','id="badge" aria-expanded="false"','a-gold')}${letter?aLink('满月来信 ↗',letter.url,'',outside):''}${aLink('去直播间 ↗',d.star.huya_url,'',outside)}${aLink('留一句话','#/wall','a-plain')}</div>
       <p id="badgeNote" hidden>「电饭煲」是鲤鱼炫的粉丝牌。在鱼塘里看到这个名字，就知道遇见同好啦。</p></div>
       <div class="a-portrait" role="img" aria-label="鲤鱼炫侧影"></div></section>
       <div class="a-section ly-inner-content a-archive">${aHeading('直播间日常')}${qA('.sm-persona-grid',root).outerHTML}
       <div id="milestones" class="a-section">${aHeading('高光里程碑')}${qA('.sm-mile-track',root).outerHTML}</div>
       ${dictionary.outerHTML}</div>`
 }
 function aBindProfile(){
    syncMemeActions()
    qA('#badge').onclick=e=>{const p=qA('#badgeNote');p.hidden=!p.hidden;e.currentTarget.setAttribute('aria-expanded',String(!p.hidden))}
    qA('#smMemeSearch').setAttribute('aria-label','搜索直播间梗百科')
    if(location.hash.startsWith('#/memes')) requestAnimationFrame(()=>aGo('dict',true))
 }
