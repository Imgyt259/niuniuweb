import { base, displayAsset, esc, icon, title, standalone } from './ui.js'
import { count, countLabel } from './interactions.js'
import { albumPhotos } from './portraits.js'

function newest(a,b) {
  return Number(b.created_at) - Number(a.created_at) || b.id - a.id
}

export function photoStrip(d) {
  const shots = [...d.wallpapers, ...d.fanart].sort(newest).slice(0,4)
  const prompt = d.notesStatus === 'error' ? '<button data-action="retry">没收到照片，再试一次</button>'
    : d.notesStatus === 'ready' ? '<a href="#/submit?kind=gallery">还缺一张开场照，谁来？</a>' : '正在洗照片…'
  return `<div class="photo-call">
      <h2><a href="#/gallery">水友相册</a></h2>
      <div><a class="open-album" href="#/gallery">翻开相册 ${icon('arrow')}</a>
        <a href="#/submit?kind=gallery">+ 投图</a></div>
    </div>
    <div class="photo-strip" data-total="${shots.length}">
      ${shots.map(g=>`<button type="button" data-sm-lb="${g.id}" aria-label="查看${esc(g.title)}">
        <img loading="lazy" decoding="async" src="${esc(g.image_url)}" alt="${esc(g.title)}">
        <span><strong>${esc(g.title)}</strong><small>@${esc(g.author_nick || '匿名水友')}</small></span>
      </button>`).join('') || prompt}
    </div>`
}

// Archive photos have no server ID. Keep them out of submission counts and
// use the profile viewer (including the cutout switch) for these originals.
function archiveCards() {
  const template = document.createElement('template')
  template.innerHTML = albumPhotos.map((p,i)=>`<article class="sm-gal-card">
    <button data-portrait="${i}"><img loading="lazy" decoding="async" src="${displayAsset(p.file)}" alt="${esc(p.alt)}"></button>
    <div class="sm-gal-cap"><div><div class="sm-gal-t">${esc(p.alt)}</div><div class="sm-gal-sub">帮主档案</div></div>
      <a class="sm-gal-dl" href="${base+p.file}" download>原图 ↓</a></div></article>`).join('')
  return Array.from(template.content.children)
}

const spreadSize = 6
function spread(cards,start) {
  return cards.slice(start,start+spreadSize).map(card=>{
    const img = card.querySelector('img')
    if (!img) return '<span class="missing-img">图片暂时打不开</span>'
    const archive = card.querySelector('[data-portrait]')
    const attr = archive ? 'data-portrait="'+archive.dataset.portrait+'"' : 'data-sm-lb="'+img.dataset.smLb+'"'
    const source = archive ? '帮主档案' : card.querySelector('.sm-gal-sub').textContent
    return `<button type="button" ${attr} aria-label="查看${esc(img.alt)} · ${esc(source)}">
      <img src="${esc(img.getAttribute('src'))}" alt="${esc(img.alt)}">
      <span>${esc(source)}</span></button>`
  }).join('')
}

export function turnSpread(button) {
  const section = button.closest('.sm-sec')
  const cloud = section.querySelector('.photo-cloud')
  const grid = section.querySelector('.sm-gal-masonry')
  const rest = grid.nextElementSibling?.content
  const cards = [...grid.children,...(rest?.children || [])]
  const pages = Math.ceil(cards.length / spreadSize)
  const page = (Number(cloud.dataset.page)+Number(button.dataset.turn)+pages)%pages
  cloud.dataset.page = page
  cloud.innerHTML = spread(cards,page*spreadSize)
  section.querySelector('.cloud-pages span').textContent = (page+1)+' / '+pages
}

// Keep the shared gallery filters, lightbox and download tracking.
export function gallery(d,ui) {
  const failed = d.notesStatus === 'error'
  const warning = failed ? '<p role="status">相册没刷新成功，<button class="link" data-action="retry">再试一次</button></p>' : ''
  if (!failed && !d.wallpapers.length && !d.fanart.length && d.notesStatus !== 'ready') {
    return '<p role="status">正在洗照片…</p>'
  }
  const markup = document.createElement('template')
  markup.innerHTML = window.NiuniuStarModules.renderGalleryPage(d, ui)
  const root = markup.content
  if (standalone) for (const link of root.querySelectorAll('[data-sm-dl]')) link.removeAttribute('data-sm-dl')
  for (const link of root.querySelectorAll('a[href="#/submit"]')) link.href = '#/submit?kind=gallery'
  const all = ui.galFilter === 'all'
  const archive = ui.galFilter === 'archive'
  const bar = root.querySelector('.sm-lex-bar')
  const names = {all:'全部',desktop:'横屏壁纸',mobile:'竖屏写真',fanart:'粉丝二创',archive:'档案照'}
  bar.insertAdjacentHTML('beforeend','<button type="button" class="sm-fpill" data-sm-gfilt="archive"></button>')
  for (const tab of bar.children) {
    const on = tab.dataset.smGfilt === ui.galFilter
    tab.classList.toggle('is-on',on)
    tab.setAttribute('aria-pressed',String(on))
    tab.textContent = names[tab.dataset.smGfilt]
  }
  root.querySelector('.sm-sec-h2').textContent = '照片墙'
  const section = root.querySelector('.sm-sec')
  let grid = root.querySelector('.sm-gal-masonry')
  if (!grid && (all || archive)) {
    grid = document.createElement('div')
    grid.className = 'sm-gal-masonry'
    root.querySelector('.sm-empty').replaceWith(grid)
  }
  if (grid) {
    const lookup = new Map([...d.wallpapers,...d.fanart].map(g=>[g.id,g]))
    const item = node => lookup.get(Number(node.querySelector('[data-sm-lb]').dataset.smLb))
    const cards = archive ? [] : Array.from(grid.children).sort((a,b)=>newest(item(a),item(b)))
    for (const card of cards) {
      const image = card.querySelector('img')
      image.loading = 'lazy'
      image.decoding = 'async'
      image.tabIndex = 0
      image.setAttribute('role','button')
      card.dataset.aspect = item(card).aspect || 'desktop'
    }
    if (all || archive) cards.push(...archiveCards())
    grid.replaceChildren(...cards)
    const pages = Math.ceil(cards.length / spreadSize)
    const detail = document.createElement('details')
    detail.className = 'album-index'
    detail.innerHTML = `<summary>相册 · ${cards.length} 张</summary>`
    grid.before(detail)
    detail.insertAdjacentHTML('beforebegin',`<div class="photo-cloud" data-page="0">${spread(cards,0)}</div>
      ${pages > 1 ? `<div class="cloud-pages"><button data-turn="-1" aria-label="上一组">←</button>
        <span aria-live="polite">1 / ${pages}</span><button data-turn="1" aria-label="下一组">→</button></div>` : ''}`)
    detail.append(grid)
    paginate(grid)
  } else if (failed) {
    section.querySelector('.sm-empty').remove()
  }
  return warning + markup.innerHTML
}

// Later batches stay inert: a long collection doesn't fetch all its images.
function paginate(grid) {
  const rest = Array.from(grid.children).slice(12)
  if (!rest.length) return
  const batch = document.createElement('template')
  batch.content.append(...rest)
  const next = document.createElement('button')
  next.type = 'button'
  next.className = 'btn more'
  next.dataset.morePictures = ''
  next.textContent = '再翻一页'
  grid.after(batch,next)
}

export function morePictures(button) {
  const batch = button.previousElementSibling
  const grid = batch.previousElementSibling
  const cards = Array.from(batch.content.children).slice(0,12)
  grid.append(...cards)
  if (!batch.content.childElementCount) {
    batch.remove()
    button.remove()
  }
  cards[0]?.querySelector('[data-sm-lb],[data-portrait]')?.focus({preventScroll:true})
}

function collection(items,heading,sticker,extra) {
  if (!items.length) return ''
  const frame = document.createElement('template')
  frame.innerHTML = title(heading,extra) + `<div class="album ${sticker ? 'sticker-bank' : ''}">${items.map(g => {
    const preview = `<button data-sm-lb="${g.id}" aria-label="查看${esc(g.title)}"><img loading="lazy" decoding="async" src="${esc(sticker ? (g.thumb_url || g.preview_url || g.image_url) : (g.preview_url || g.thumb_url || g.image_url))}" alt="${esc(g.title)}">
      ${sticker ? '' : '<span>'+esc(g.title)+'</span>'}</button>`
    return !sticker ? preview : `<div>${preview}${stickerCredit(g)}<div class="row">
      <button data-sm-copy="${esc(g.image_url)}">复制</button>
      <a href="${esc(g.image_url)}" download data-save-sticker="${g.id}">保存</a></div></div>`
  }).join('')}</div>`
  paginate(frame.content.querySelector('.album'))
  return frame.innerHTML
}

export function stickerCredit(item) {
  return `<small class="sticker-credit"><bdi>@${esc(item.author_nick || '水友投稿')}</bdi>
    <b data-saves="${item.id}">${countLabel(item.downloads)} 次下载</b></small>`
}

// Only handle submitted stickers. Other galleries keep the shared data-sm-dl handler.
// A save is a request for the file, not proof of a completed transfer.
export async function saveSticker(link,d,refresh) {
  const id = Number(link.dataset.saveSticker)
  if (standalone || !d.stickers.some(item => item.id === id)) return
  try {
    const res = await fetch('/api/cosmos/gallery/'+id+'/download',{
      method:'POST',keepalive:true,signal:AbortSignal.timeout?.(12000)
    })
    if (!res.ok) return
    const result = await res.json()
    const item = d.stickers.find(g => g.id === id)
    if (!item || !result.ok || count(result.value) == null) return
    d.writeVersion++
    item.downloads = Math.max(count(item.downloads) ?? 0,result.value)
    for (const label of document.querySelectorAll('[data-saves="'+id+'"]')) {
      label.textContent = item.downloads + ' 次下载'
    }
    refresh()
  } catch { /* 计数失败不阻塞浏览器下载，也不猜测次数。 */ }
}

export const stickers = (d,top) => collection(top ?? [...d.stickers].sort(newest),'水友表情包',true,
  top ? '<a href="#/fun?tab=rank&board=sticker">下载榜 →</a>' : '')
export const fanart = d => collection([...d.fanart].sort(newest),'水友二创',false)

// Decode the selected file locally so that portrait uploads reach the
// existing mobile filter. A second selection may overlap the previous POST.
export function classifyPhoto(form) {
  const file = form.elements.file
  const submit = form.querySelector('button[type=submit]')
  const aspect = document.createElement('input')
  aspect.type = 'hidden'
  aspect.name = 'aspect'
  form.append(aspect)
  const note = document.createElement('small')
  file.after(note)
  let token = 0
  function clear() {
    token++
    file.setCustomValidity('')
    aspect.value = ''
    note.textContent = ''
    form.removeAttribute('data-decoding')
    submit.disabled = form.hasAttribute('aria-busy')
  }
  form.addEventListener('reset',clear)
  file.addEventListener('change',async () => {
    clear()
    const current = token
    const chosen = file.files[0]
    if (!chosen || chosen.size > 8*1024*1024) return
    form.setAttribute('data-decoding','')
    submit.disabled = true
    const objectUrl = URL.createObjectURL(chosen)
    try {
      const image = new Image()
      image.src = objectUrl
      await image.decode()
      if (token !== current) return
      const {naturalWidth:w,naturalHeight:h} = image
      aspect.value = w === h ? 'square' : w < h ? 'mobile' : 'desktop'
      note.textContent = (w === h ? '方图' : w < h ? '竖图' : '横图')+' · '+w+' × '+h
    } catch {
      if (token === current) {
        note.textContent = '图片读不出来，请换一张。'
        file.setCustomValidity(note.textContent)
      }
    } finally {
      URL.revokeObjectURL(objectUrl)
      if (token === current) {
        form.removeAttribute('data-decoding')
        submit.disabled = form.hasAttribute('aria-busy')
      }
    }
  })
}
