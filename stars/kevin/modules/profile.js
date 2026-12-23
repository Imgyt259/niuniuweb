import { albumPhotos as portraits, photoFrame, drawFrame } from './portraits.js'
import { base, esc, safeUrl, page, title, icon, modal, download, toast } from './ui.js'
import { photoStrip, stickerCredit } from './contributions.js'
import { warm } from './home.js'

export function lightbox(item,sticker=false) {
  const url = esc(safeUrl(item.image_url))
  if (!url) return
  const attr = sticker ? 'data-save-sticker="'+item.id+'"' : ''
  modal(item.title || '帮主相册', `<img class="full" src="${url}" alt="${esc(item.title)}">
    ${sticker ? stickerCredit(item) : ''}<a class="btn" download ${attr} href="${url}">下载原图</a>`)
}

export function openPortrait(index) {
  const p = portraits[index]
  if (!p) return
  modal('帮主相册', `<div class="portrait-view">
    <button aria-label="上一张" data-prev>‹</button>
    <div class="portrait-stage"><img src="${base+p.file}" alt="${p.alt}"><canvas hidden></canvas></div>
    <button aria-label="下一张" data-next>›</button>
    </div><div class="row photo-actions"><small>${index+1} / ${portraits.length}</small>
      ${p.outline ? '<button data-version aria-pressed="false">看抠图</button>' : ''}
      <a class="btn" href="${base+p.file}" download="${p.outline ? '' : '凯文-'+(index+1)+p.file.slice(p.file.lastIndexOf('.'))}">${p.outline ? '下载原照' : '下载透明图'} ↓</a>
    </div>`)
  const box = document.querySelector('.portrait-view')
  const swap = document.querySelector('[data-version]')
  const save = document.querySelector('.photo-actions a')
  const img = box.querySelector('img')
  const canvas = box.querySelector('canvas')
  const body = p.body ? new Image() : null
  if (body) body.src = base+p.body
  if (swap) swap.onclick = () => {
    if (!img.naturalWidth || (body && !body.naturalWidth)) return toast('原照还在加载，稍等一下')
    const cut = canvas.hidden
    if (cut) {
      canvas.width = p.width
      canvas.height = p.height - (p.trim || 0)
      drawFrame(canvas.getContext('2d'),img,p,canvas.width,canvas.height,body)
    }
    canvas.hidden = !cut
    img.hidden = cut
    swap.setAttribute('aria-pressed',cut)
    swap.textContent = cut ? '看原照' : '看抠图'
    save.textContent = cut ? '下载透明图 ↓' : '下载原照 ↓'
  }
  save.onclick = e => {
    if (canvas.hidden) return
    e.preventDefault()
    download(canvas,'凯文-' + (index+1))
  }
  function step(delta) {
    const i = (index + delta + portraits.length) % portraits.length
    openPortrait(i)
    document.querySelector(delta < 0 ? '[data-prev]' : '[data-next]').focus()
  }
  box.querySelector('[data-prev]').onclick = () => step(-1)
  box.querySelector('[data-next]').onclick = () => step(1)
  box.onkeydown = e => {
    if (e.key === 'ArrowLeft') step(-1)
    if (e.key === 'ArrowRight') step(1)
  }
  box.querySelector('[data-next]').focus()
}

function album() {
  return `<section id="album" aria-label="帮主相册">
    <div class="cast">
      ${portraits.map((p,i) => `<button data-portrait="${i}" aria-label="放大查看${p.alt}">
        <span class="portrait-edge">${photoFrame(p,'cast-'+i)}</span></button>`).join('')}
      <span class="cast-aside" aria-hidden="true">都是<br>凯文？！</span>
    </div>
    <div class="album-links"><small>点照片看大图</small></div></section>`
}

export function archive(d) {
  const rows = [d.star.persona,d.star.milestones].filter(Array.isArray).flat()
  return `<section class="archive"><h3>牛牛宇宙 · 站内档案</h3>
    <div class="archive-copy">
      ${d.star.bio ? `<p><s>${esc(d.star.bio)}</s></p>` : ''}
      ${rows.filter(Boolean).map(m => `<p><s><b>${esc(m.title)}</b>　${esc(m.desc)}</s></p>`).join('')}
    </div>
    <strong class="archive-verdict">扎啤一个</strong>
    <div class="archive-links"><a class="link" href="#/memes">查直播间黑话 →</a>　<a class="link" href="#/clips">看帮主实录 →</a></div></section>`
}

export function profile(d) {
  const {career} = d
  const honors = career.honors.filter(record => safeUrl(record?.source))
  const trophies = Array.from({length:7}, (_,i) => {
    const record = honors[i]
    return `<div class="${record ? 'verified' : ''}">${icon('cup')}<b>0${i+1}</b>
      ${record ? `<a href="${esc(safeUrl(record.source))}">${esc(record.name)} · ${esc(record.date)} · ${esc(record.team)}</a>` : ''}</div>`
  }).join('')
  return page('帮主档案', `${album()}
    <section id="fan-album" aria-label="水友相册">${photoStrip(d)}</section>
    <div id="archive">${archive(d)}</div>
    ${title('七冠荣誉墙')}
    <div class="panel career"><div class="games">${career.games.map(g=>'<b>'+esc(g)+'</b>').join('')}</div></div>
    <div class="trophies">${trophies}</div>
    <section id="stories">${warm(d)}</section>`, '<a class="btn" href="#/submit?kind=gallery">+ 投照片</a>')
}
