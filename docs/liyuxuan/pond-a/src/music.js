
 function aMusic(d){
   const songs=d.clips.filter(c=>c.title.includes('唱歌'))
   return `<section class="a-studio">
     <div class="a-record"><div class="a-vinyl"><i></i></div></div>
     <div class="a-listen"><div class="a-over">今日选曲</div><h2 id="nowSong"></h2><p id="artist"></p>
     <div id="listening"><input type="range" min="0" max="1000" value="0" id="progress" aria-label="播放进度"><small id="duration"></small>
     <div class="a-row">${aBtn('上一首','data-song-prev')}${aBtn('播放','data-song-toggle id="listen"','a-gold')}${aBtn('下一首','data-song-next')}</div></div>
     <div class="a-row" id="noAudio">${aJump('选一首本地 MP3','demo','a-gold')}${aLink('去看切片 →','#/clips')}</div>
     </div>
    </section>
    <section class="a-section" id="songs">${aHeading('鱼塘曲单','','<span id="songCount"></span>')}<div id="tracks"></div></section>
    <section class="a-section a-glass a-write" id="demo"><div><div class="a-over">每日一曲管理</div><h2>加入试听曲单</h2>
      <p>选择你有权使用的 MP3，就能试听、切歌和预演设置今日曲目。文件只留在本页，关闭或刷新后清空。</p>
      <p>正式站仅总站长可上传、设为今日或删除歌曲。请使用原创、无版权或已获授权的音频。</p>
      ${aLink('管理员登录 ↗','https://nncm.top/admin','a-plain',outside)}
    </div><form class="a-form" id="songForm">
    <label>本地 MP3 · 最大 8 MB<input type="file" name="file" accept="audio/mpeg,.mp3" required></label>
    <label>歌曲标题<input type="text" name="title" required maxlength="80" placeholder="填写歌名"></label>
    <label>演唱者 / 来源<input type="text" name="artist" maxlength="60" placeholder="选填"></label>
    <label>展示日期<input type="date" name="date"></label>
    <button type="submit" class="a-btn a-gold">加入本地曲单</button></form></section>
    ${songs.length?`<section class="a-section">${aHeading('聊到唱歌的片段',aLink('全部切片 →','#/clips'))}<div class="a-catalog">${songs.map(aClipCard).join('')}</div></section>`:''}`
 }
 function aBindMusic(){
   const form=qA('#songForm'),seek=qA('#progress')
   function status(){
     const s=activeSong()
     qA('#nowSong').textContent=s?s.title:'今天还没有选曲'
     qA('#artist').textContent=s?[s.artist,s.date,'本地试听'].filter(Boolean).join('　·　'):'鱼塘曲库暂时为空。你可以先听本机的歌，或下滑看看唱歌相关切片。'
     qA('#listening').hidden=!s;qA('#noAudio').hidden=!!s
     qA('#listen').textContent=audioEl.paused?'播放':'暂停'
     allA('[data-song-select]').forEach(t=>t.setAttribute('aria-pressed',String(+t.dataset.songSelect===s?.id)))
     time()
   }
   function time(){
      const fmt=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'),end=audioEl.duration||0
      seek.disabled=!end
      seek.value=end?audioEl.currentTime/end*1000:0
      qA('#duration').textContent=fmt(audioEl.currentTime)+' / '+fmt(end)
   }
   function tracks(){
     qA('#songCount').textContent=songState.songs.length?`本地试听 ${songState.songs.length} 首`:'公开曲库 0 首'
     qA('#tracks').innerHTML=songState.songs.map(s=>`<div class="a-track a-info"><div><h3>${esc(s.title)}</h3><small>${esc(s.artist||'本地曲目')}　${esc(s.date)}</small></div><div class="a-row">${aBtn('播放',`data-song-select="${s.id}"`)}${aBtn(songState.serverActiveId===s.id?'今日曲目':'设为今日',`data-today="${s.id}"`)}${aBtn('删除',`data-remove="${s.id}"`,'a-plain')}</div></div>`).join('')||`<div class="a-track a-info"><span>曲单还空着，添加一首本地歌曲试试。</span>${aJump('加入试听 ↓','demo','a-plain')}</div>`
     status()
   }
   tracks()
   function on(node,ev,fn){node.addEventListener(ev,fn);a.timers.push(()=>node.removeEventListener(ev,fn))}
   for(const ev of ['play','playing','pause','loadedmetadata','emptied'])on(audioEl,ev,status)
   on(audioEl,'timeupdate',time)
   on(audioEl,'error',()=>toast('此文件未能播放，请检查 MP3 格式。'))
   on(document,'click',e=>{if(e.target.closest('[data-song-select],[data-song-prev],[data-song-next],[data-song-toggle]'))status()})
   seek.oninput=()=>{if(audioEl.duration)audioEl.currentTime=audioEl.duration*seek.value/1000}
   form.elements.file.onchange=()=>{
     const f=form.elements.file.files[0]
     if(f)form.elements.title.value=f.name.replace(/\.mp3$/i,'').slice(0,80)
   }
   form.onsubmit=e=>{
     e.preventDefault()
     const vals=new FormData(form),f=vals.get('file')
     if(!f?.size||f.size>8*1024*1024||!/\.mp3$/i.test(f.name))return toast('需要非空且不超过 8 MB 的 MP3 文件。')
     if(!vals.get('title').trim())return toast('请填写歌曲标题')
     const s={title:vals.get('title'),artist:vals.get('artist'),date:vals.get('date'),audio_url:URL.createObjectURL(f),id:++a.songNo}
     songState.songs.push(s)
     if(songState.songs.length===1)songState.activeId=s.id
     syncPlayer(false);tracks();form.reset();aGo('songs')
   }
   qA('#tracks').onclick=e=>{
      const t=e.target.closest('button');if(!t)return
      if(t.dataset.today){songState.serverActiveId=+t.dataset.today;audioEl.pause();audioEl.removeAttribute('src');audioEl.load();setPlayerSong(songState.serverActiveId,false);tracks();toast('已在本地预览设为今日曲目')}
      if(t.dataset.remove){
         const id=+t.dataset.remove,s=songState.songs.find(s=>s.id===id)
         if(id===songState.activeId){audioEl.pause();audioEl.removeAttribute('src');audioEl.load();songState.activeId=null}
         URL.revokeObjectURL(s.audio_url);songState.songs=songState.songs.filter(s=>s.id!==id)
         if(!songState.activeId)songState.activeId=activeSong()?.id||null
         syncPlayer(false);tracks()
      }
   }
 }
