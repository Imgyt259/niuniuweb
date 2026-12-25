import { esc, get, save, toast, page, safeUrl, external, icon } from './ui.js'
import { stickers, fanart, classifyPhoto } from './contributions.js'
import { record } from './member.js'
import { sourceField } from './sources.js'
import { count, countLabel } from './interactions.js'
import { rating, voteButtons } from './votes.js'

const channels = { wishes:'直播许愿', jokes:'水友整活', wall:'暖一下帮主', submit:'素材投稿' }
// Public wishes share the site's existing wall, moderation and likes.
// Private wishes saved by the previous prototype are never sent automatically.
export const marker = '【直播许愿】'
const isWish = n => typeof n.content === 'string' && n.content.startsWith(marker)
export const wallNotes = d => d.notes.filter(n=>!isWish(n))
let likeKey = 'liked-notes'
const liked = new Set()
export function reloadLikes(account) {
  const key = account ? 'liked-notes:'+account.id : 'liked-notes'
  if (key !== likeKey) {
    likeKey = key
    liked.clear()
  }
  // Merge other tabs' votes without losing this tab's if storage is unavailable.
  const ids = get(likeKey)
  if (Array.isArray(ids)) ids.filter(Number.isSafeInteger).forEach(id => liked.add(id))
}
reloadLikes()
const pending = new Set()
let order = 'new'
let noteOrder = 'new'

function heart(n) {
  const done = liked.has(n.id) || n.liked === true
  const total = count(n.likes)
  const label = done ? '已点赞' : '点赞'
  return `<button type="button" data-note="${n.id}" ${done || pending.has(n.id) ? 'disabled' : ''}
    aria-label="${label}，${countLabel(total,' 人次')}" aria-pressed="${done}">${done ? '♥' : '♡'} ${countLabel(total)}</button>`
}

function author(n) {
  const date = new Date(Number(n.created_at))
  const time = Number.isFinite(+date) ? date.toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'}) : ''
  return `<small>@${esc(n.nick)} ${n.member_verified ? '✓ 虎牙认证' : ''}　${esc(time)}</small>`
}

export function wishes(d) {
  const feed = d.notes.filter(isWish).map(n => ({...n, votes:rating(d,'wish:'+n.id,n,{
    id:n.id, liked:liked.has(n.id) || n.liked === true, busy:pending.has(n.id)
  })}))
  feed.sort((a,b) => (order === 'hot' && (b.votes.likes ?? -1) - (a.votes.likes ?? -1)) || b.created_at - a.created_at || b.id - a.id)
  const sort = (key,name) => `<button data-order="${key}" aria-pressed="${order === key}">${name}</button>`
  return `<div class="row chart-head"><h3>水友想看</h3><div>
    ${sort('new','最新')}${sort('hot','赞最多')}
    <button data-action="retry" aria-label="刷新许愿" title="刷新许愿">${icon('refresh')}</button>
  </div></div>
  ${d.notesStatus === 'error' ? '<p role="status">暂时没取到新留言，<button data-action="retry">再试一下</button></p>' : ''}
  ${feed.length ? `<ol class="ranking">${feed.map((n,i) => `<li>
    <b>${String(i+1).padStart(2,'0')}</b>
    <div><p>${esc(n.content.slice(marker.length).trim())}</p>${author(n)}</div>${voteButtons(n.votes)}
  </li>`).join('')}</ol>` : d.notesStatus === 'error' ? '' : `<p class="blank-wishes">${d.notesStatus === 'ready' ? '这页还没人许愿，你先来？' : '正在翻留言墙…'}</p>`}`
}

function letter(name, intro, form) {
  return `<section class="wish-layout">
    <div class="letter-intro"><h2>${name}</h2><p class="invitation">${intro}</p></div>
    ${form}
  </section>`
}

function pool(d) {
  const intro = '支配⭕️集中！想看的点个赞，顶上去。'
  return letter('直播许愿池', intro, `<form id="wishForm" class="panel">
      <input name="nick" aria-label="昵称" required maxlength="24" placeholder="怎么称呼你？">
      <textarea id="wish" name="content" aria-label="直播愿望" required minlength="2" maxlength="${240-marker.length}" placeholder="比如，让帮主再做一次排骨，这回谁先尝？"></textarea>
      <div class="row"><small>水友都能看到你的愿望</small><button class="btn yellow">许个愿</button></div>
    </form>`) + `<section id="wishes" aria-label="公开许愿榜">${wishes(d)}</section>`
}

export function sortWishes(key,d) {
  order = key
  document.querySelector('#wishes').innerHTML = wishes(d)
  document.querySelector('[data-order="'+key+'"]')?.focus({preventScroll:true})
}

// 这里要拿到投稿回执，表单走自己的提交逻辑。上传限制和主站保持一致。
async function readPicture(file, cover) {
  const mb = 1024*1024
  if (file.type === 'image/gif') {
    if (file.size > 3*mb) throw new Error('动图 GIF 不能超过 3MB')
  } else {
    const img = new Image()
    img.src = URL.createObjectURL(file)
    try {
      await img.decode()
      const scale = Math.min(1,(cover ? 960 : 1600)/Math.max(img.naturalWidth,img.naturalHeight))
      if (scale < 1 || file.size > 150*1024) {
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1,Math.round(img.naturalWidth*scale))
        canvas.height = Math.max(1,Math.round(img.naturalHeight*scale))
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img,0,0,canvas.width,canvas.height)
        const encode = type => new Promise(resolve=>canvas.toBlob(resolve,type,cover ? .8 : .82))
        let smaller = await encode('image/webp')
        if (smaller?.type !== 'image/webp') {
          ctx.globalCompositeOperation = 'destination-over'
          ctx.fillStyle = '#fff'
          ctx.fillRect(0,0,canvas.width,canvas.height)
          smaller = await encode('image/jpeg')
        }
        if (smaller && (scale < 1 || smaller.size < file.size)) file = smaller
      }
    } catch { throw new Error('图片读不出来，请换一张。') }
    finally { URL.revokeObjectURL(img.src) }
    if (file.size > 2*mb) throw new Error('压缩后图片仍超过 2MB，请换一张小一点的图片')
  }
  return new Promise((resolve,reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reader.onabort = () => reject(new Error('图片读不出来，请换一张。'))
    reader.readAsDataURL(file)
  })
}

// Keep the public forms and their JSON field names. Snapshot the fields before
// awaiting the upload, and only clear the submitted draft, never a newer one.
export async function submitPost(form,sync,d) {
  const epoch = d.epoch
  const button = form.querySelector('button[type=submit],button:not([type])')
  if (button.disabled || form.hasAttribute('aria-busy')) return
  const wish = form.id === 'wishForm'
  const kind = form.dataset.smKind || 'wall'
  const endpoint = kind === 'sticker' ? 'gallery' : kind
  const fields = new FormData(form)
  const file = fields.get('file')
  fields.delete('file')
  const body = {...Object.fromEntries(fields),star_slug:'kevin'}
  if (endpoint === 'wall') {
    body.nick = body.nick.trim()
    body.content = body.content.trim()
    if (!body.nick || body.content.length < 2) return toast('写上昵称和至少两个字的' + (wish ? '愿望吧' : '留言吧'))
    if (wish) body.content = marker + body.content
  }
  if (file?.size > 8*1024*1024) return toast('图片超过 8MB 上限')
  let edited = false
  const markEdited = () => { edited = true }
  form.addEventListener('input',markEdited)
  form.setAttribute('aria-busy','true')
  button.disabled = true
  const label = button.textContent
  button.textContent = '发布中…'
  try {
    if (file?.size) {
      const cover = endpoint === 'clip'
      try { body[cover ? 'cover_data' : 'image_data'] = await readPicture(file,cover) }
      catch (err) { return toast(err.message) }
    }
    if (epoch !== d.epoch) return toast('账号变了，请确认署名后再发')
    const r = await fetch('/api/cosmos/submit/'+endpoint, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify(body), signal:AbortSignal.timeout?.(30000)
    })
    const result = await r.json()
    if (!r.ok || !result.ok) return toast(result.error || '没有发出去，请稍后再试')
    if (epoch !== d.epoch) return
    const type = wish ? 'wish' : endpoint === 'gallery' ? (body.kind === 'sticker' ? 'sticker' : 'gallery') : kind
    record(d,epoch,type,result.id)
    if (!edited) {
      if (wish) form.elements.content.value = ''
      else form.reset()
    }
    if (wish) order = 'new'
    toast(wish && result.status === 'approved' ? '许愿已公开，去喊水友来点赞吧！' : result.message || '已提交')
    sync()
  } catch { toast('没收到发布结果，请先刷新确认') }
  finally {
    form.removeEventListener('input',markEdited)
    form.removeAttribute('aria-busy')
    button.disabled = form.hasAttribute('data-decoding')
    button.textContent = label
  }
}

export function notes(d) {
  const feed = wallNotes(d).sort((a,b) =>
    (noteOrder === 'hot' ? (count(b.likes) ?? -1) - (count(a.likes) ?? -1) : 0) ||
    (Number(b.created_at) || 0) - (Number(a.created_at) || 0) || b.id - a.id)
  const sort = (key,name) => `<button type="button" data-note-order="${key}" aria-pressed="${noteOrder === key}">${name}</button>`
  const heading = `<div class="row chart-head"><h3>水友留言</h3><div>
    ${sort('new','最新发布')}${sort('hot','点赞最多')}
    <button type="button" data-action="retry" aria-label="刷新留言" title="刷新留言">${icon('refresh')}</button>
  </div></div>`
  const error = d.notesStatus === 'error' ? '<p role="status">暂时没刷到最新留言</p>' : ''
  if (!feed.length) {
    if (error) return heading + error
    return heading + '<p class="blank-wishes">' + (d.notesStatus === 'ready' ? '还没人贴纸条，第一张留给你。' : '正在翻留言墙…') + '</p>'
  }
  return heading + error + '<div class="wish-list">' + feed.map(n => `<article class="panel note">
    ${n.pinned ? '<b>置顶</b>' : ''}<p>${esc(n.content)}</p>
    <div class="row">${author(n)}${heart(n)}</div></article>`).join('') + '</div>'
}

export function sortNotes(key,d) {
  const section = document.getElementById('notes')
  if (!section || !['new','hot'].includes(key)) return
  noteOrder = key
  section.innerHTML = notes(d)
  section.querySelector('[aria-pressed=true][data-note-order]')?.focus({preventScroll:true})
}

export async function like(button,d) {
  const id = Number(button.dataset.note)
  const epoch = d.epoch
  const target = d.notes.find(n=>n.id === id)
  if (d.switching || pending.has(id) || liked.has(id) || !target || target.liked === true) return
  pending.add(id)
  button.disabled = true
  const down = button.closest('.votes')?.querySelector('[data-vote="down"]')
  if (down) down.disabled = true
  try {
    const r = await fetch('/api/cosmos/wall/' + id + '/like', {method:'POST'})
    const result = await r.json()
    if (epoch !== d.epoch) return
    if (!r.ok || !result.ok || count(result.likes) == null) return toast(result.error || '没有点赞成功')
    d.writeVersion++
    const n = d.notes.find(n=>n.id === id)
    if (n) {
      n.likes = result.likes
      n.liked = true
    }
    reloadLikes(d.account)
    liked.add(id)
    save(likeKey,[...liked].slice(-200))
  } catch { toast('没有点赞成功，请稍后再试') }
  finally {
    pending.delete(id)
    const list = document.querySelector('#wishes, #notes')
    if (list) list.innerHTML = list.id === 'wishes' ? wishes(d) : notes(d)
  }
}

function wall(d) {
  const intro = `期待凯文给我们带来更多有料节目，大家可以去<a data-huya href="${esc(safeUrl(d.star.huya_url) || 'https://www.huya.com/30279668')}" ${external}>直播间</a>守护一下我们的扎啤，也可以在这里<a href="#/wall" data-write>留下对凯文想说的话</a>暖一暖凯文。`
  return letter('暖一下帮主',intro,`<form class="panel" id="smWallForm">
      <input name="nick" aria-label="昵称" required maxlength="24" placeholder="怎么称呼你？">
      <textarea name="content" aria-label="留言" required maxlength="240" placeholder="留句话给凯文……"></textarea>
      <button class="btn yellow">贴上留言墙</button>
    </form>`) + `<section id="notes" aria-label="水友留言">${notes(d)}</section>`
}

// Keep the shared form's field name and submission format, but offer Kevin's
// own set of choices, including categories already in the curated collection.
function memeCategory(form, terms, quote) {
  const input = form.elements.category
  const select = document.createElement('select')
  select.className = 'sm-sel'
  select.name = input.name
  select.id = 'memeCategory'
  input.previousElementSibling.htmlFor = select.id
  const categories = new Set(['弹幕黑话','帮主语录','经典名场面','游戏梗','牛牛联动','水友整活',
    ...terms.map(m => m.category).filter(Boolean),'其他'])
  const initial = quote ? '帮主语录' : '弹幕黑话'
  for (const name of categories) {
    select.add(new Option(name, name, name === initial, name === initial))
  }
  input.replaceWith(select)
  const { term, meaning } = form.elements
  const termHint = term.placeholder
  const meaningHint = meaning.placeholder
  function updateHints() {
    const isQuote = select.value === '帮主语录'
    term.placeholder = isQuote ? '帮主原话' : termHint
    meaning.placeholder = isQuote ? '切片时间点和上下文' : meaningHint
  }
  select.addEventListener('change',updateHints)
  form.addEventListener('reset',() => queueMicrotask(updateHints))
  updateHints()
}

export function prepareSubmission(params,d) {
  document.querySelector('[data-write]')?.addEventListener('click',e => {
    e.preventDefault()
    document.querySelector('#smWallForm textarea').focus()
  })
  const upload = document.querySelector('#smSubmitForm:is([data-sm-kind="gallery"],[data-sm-kind="sticker"])')
  if (upload) classifyPhoto(upload)
  const form = document.querySelector('#smSubmitForm[data-sm-kind="meme"]')
  if (!form) return
  memeCategory(form,d.terms,params.get('topic') === 'quote')
  return sourceField(form,params.get('clip'),d)
}

export function community(d, ui, channel) {
  const tabs = Object.entries(channels).map(([key,name]) =>
    `<a href="#/community?tab=${key}" ${channel === key ? 'aria-current="page"' : ''}>${name}</a>`).join('')
  let body
  if (channel === 'wall') body = wall(d)
  else if (channel === 'submit') body = `<div class="channel-copy">
    <p class="invitation">造梗靠大家，好活共分享。</p>
    <div class="links"><a href="#/submit?kind=meme&topic=quote">+ 补语录</a><a href="#/memes">逛梗墙 →</a></div></div>` +
    window.NiuniuStarModules.renderSubmitPage(d,ui)
  else if (channel === 'jokes') body = `<p class="invitation">帮主负责出镜，俺们负责搬运。</p>
    <div class="portals"><a href="#/fun">做张梗图 →</a><a href="#/memes">逛梗墙 →</a><a href="#/gallery">水友二创 →</a></div>
    <div id="stickers">${stickers(d)}</div><div id="fanart">${fanart(d)}</div>`
  else body = pool(d)
  return page('扎啤帮集中！！！', `<div class="tabs">${tabs}</div>${body}`)
}
