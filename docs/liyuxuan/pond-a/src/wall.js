
 function aWall(d){
    return `<section class="a-bay"><div><div class="a-bottles" aria-label="选择漂流瓶"></div>
     <div class="a-row a-pages">${aBtn('上一批','data-batch="-1"')}<span id="poolNo"></span>${aBtn('下一批','data-batch="1"')}${aBtn('换一批','data-batch="random"','a-plain')}</div></div>
     <div class="a-post" id="reading"><div id="envelope" aria-live="polite"></div>
     <div class="a-row">${aBtn('再捞一封','id="fishLetter"','a-gold')}${aJump('写一封 ↓','writing')}</div></div></section>
     <section class="a-section a-glass a-write" id="writing">
       <div><div class="a-over">寄给鲤鱼炫</div><h2>留一封信</h2><p>今天想把哪句话留在鱼塘？</p><small>本地预览不会公开留言或同步点赞。</small></div>
       <form id="letterForm" class="a-form">
        <label>昵称<input required maxlength="24" name="nick" value="${esc(a.nick)}" placeholder="如何称呼你？"></label>
        <label>信的内容<textarea required maxlength="240" name="content" rows="4" placeholder="写下想说的话…">${esc(a.letter)}</textarea></label>
        <div class="a-row"><small id="chars"></small><button class="a-btn a-gold" type="submit">预览装瓶</button></div>
        <div id="draftLetter" hidden></div>
       </form></section>
     <section class="a-section" id="letters">${aHeading('水友来信',aSearch('findNote','搜索昵称或正文',a.words),'<span id="noteCount" role="status"></span>')}
      <div id="letterGrid"></div><div class="a-end" id="noteEnd"></div></section>`
 }
 function aBindWall(d){
    const arr=d.notes,total=Math.ceil(arr.length/12),form=qA('#letterForm'),find=qA('#findNote')
    const byId=id=>arr.find(x=>x.id===id)
    const like=n=>aBtn('♥ '+(+n.likes+Number(a.likes.has(n.id))),`data-heart="${n.id}" aria-pressed="${a.likes.has(n.id)}" aria-label="喜欢这封信，仅本地"`, 'a-heart')
    const name=n=>aAuthor(n.nick,n.member_verified)
    function pool(){
      const start=a.wall*12
      qA('.a-bottles').innerHTML=arr.slice(start,start+12).map((n,i)=>{
        const [x,y]=bottlePosition(i),picked=ui.selectedNoteId===n.id
        return `<button type="button" aria-pressed="${picked}" data-letter="${n.id}" class="ly-drift-bottle${picked?' is-selected':''}" style="--x:${x}%;--y:${y+2}%;--phase:-${i*1370}ms" aria-label="读 ${esc(n.nick)} 的信">${bottleArt}<span class="ly-bottle-nick">${a.opened.has(n.id)?'✓ ':''}${esc(n.nick)}</span></button>`
      }).join('')
      qA('#poolNo').textContent=(a.wall+1)+' / '+total
      qA('[data-batch="-1"]').disabled=a.wall===0;qA('[data-batch="1"]').disabled=a.wall===total-1
    }
    function read(n,go=false){
      ui.selectedNoteId=n?.id||0
      if(n){
        a.opened.add(n.id);a.wall=Math.floor(arr.indexOf(n)/12)
        qA('#envelope').innerHTML=`<div class="a-info"><span>漂流瓶 #${n.id}　·　${aDate(n.created_at)}</span>${aBtn('×','id="shutLetter" aria-label="收起信件"','a-round')}</div>
        <h3>${name(n)}</h3><p>${esc(n.content)}</p><div class="a-row">${like(n)}<small>仅本地</small></div>`
        if(go)aGo('reading')
      }else qA('#envelope').innerHTML='<div class="a-over">水面来信</div><h2>点一只漂流瓶</h2><p>看看谁在这里留了言。读过的瓶子会留下一个小勾。</p>'
      pool()
    }
    function letters(){
      a.words=find.value
      const hits=arr.filter(n=>(n.nick+' '+n.content).toLowerCase().includes(a.words.toLowerCase().trim()))
      qA('#noteCount').textContent=hits.length+' / '+arr.length+' 封'
      qA('#letterGrid').innerHTML=hits.map((n,i)=>aBreak(i,hits.length,"letters","搜索来信")+`<article class="a-note"><div class="a-info"><b>${name(n)}</b>${n.pinned?'<strong>置顶</strong>':''}</div><p>${esc(n.content)}</p>
      <div class="a-row"><small>${aDate(n.created_at)}</small>${aBtn('找这只瓶 ↑',`data-locate="${n.id}"`,'a-plain')}${like(n)}</div></article>`).join('')
      qA('#noteEnd').innerHTML=hits.length?`共 ${hits.length} 封信　${aJump('回到水面 ↑','reading')}`:`没有匹配的信　${aBtn('清空搜索','id="resetLetters"')}`
    }
    read(byId(ui.selectedNoteId)||arr[a.wall*12]);letters();find.oninput=letters
    qA('.a-page').addEventListener('click',e=>{
      const t=e.target.closest('button');if(!t)return
      const v=t.dataset
      if(v.batch){a.wall=v.batch==='random'?(a.wall+1+Math.floor(Math.random()*(total-1)))%total:a.wall+(+v.batch);read(null)}
      if(v.letter||v.locate)read(byId(+(v.letter||v.locate)),!!v.locate||innerWidth<=910)
      if(t.id==='shutLetter')read(null)
      if(t.id==='fishLetter')read(arr[(arr.findIndex(n=>n.id===ui.selectedNoteId)+1+Math.floor(Math.random()*(arr.length-1)))%arr.length])
      if(t.id==='resetLetters'){find.value='';letters();find.focus()}
      if(v.heart){
        const id=Number(v.heart)
        if(a.likes.has(id))a.likes.delete(id);else a.likes.add(id)
        allA(`[data-heart="${id}"]`).forEach(b=>{b.setAttribute('aria-pressed',String(a.likes.has(id)));b.textContent='♥ '+(byId(id).likes+Number(a.likes.has(id)))})
      }
    })
    function save(){
      a.nick=form.elements.nick.value;a.letter=form.elements.content.value
      qA('#chars').textContent=a.letter.length+' / 240'
      qA('#draftLetter').hidden=true
    }
    form.oninput=save;save()
    form.onsubmit=e=>{
      e.preventDefault()
      if(!a.letter.trim()||!a.nick.trim())return toast('请填写昵称和正文')
      const draft=qA('#draftLetter')
      draft.hidden=false
      draft.innerHTML=`<small>瓶中草稿 · 仅自己可见</small><h3>@${esc(a.nick)}</h3><p>${esc(a.letter)}</p>`
      aGo('draftLetter')
    }
 }
