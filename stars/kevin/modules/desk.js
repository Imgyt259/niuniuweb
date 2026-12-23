import { portraits, photoFrame, drawFrame } from './portraits.js'
import { base, compact, displayAsset, download, toast } from './ui.js'

// Names describe the images for screen readers only. The desk shows the images themselves.
const sheets = [
  { file:'victory.png', width:532, height:445, alt:'凯文对着镜头比耶', kind:'photo' },
  { file:'moves.png', width:246, height:300, alt:'凯文跳舞的动图', kind:'photo', gif:'moves.gif', preview:'moves-preview.webp' },
  portraits[4],
  { ...portraits[1], kind:'photo' },
  portraits[3], portraits[2], portraits[0]
]

const still = sheet => sheet.gif && compact.matches ? base+'small/still.webp' : displayAsset(sheet.file)

function tile(t,i) {
  return `<button type="button" class="scrap ${t.kind || 'cutout'}" data-face="${i}" aria-label="${t.alt}" aria-pressed="${!i}">
    <span class="print">${t.outline ? photoFrame(t,'sticker-'+i) : `<img decoding="async" src="${still(t)}" width="${t.width}" height="${t.height}" draggable="false" alt="">`}</span>
    ${t.gif ? '<span class="gif-tag">GIF</span>' : ''}
    <canvas hidden></canvas>
  </button>`
}

export function desk() {
  return `<section class="desk" aria-label="表情包工厂">
    <div class="desk-head">
      <strong>拖进爱心，拿下凯文～</strong>
      <a class="post-sticker" href="#/submit?kind=sticker">+ 投表情包</a>
      <button data-play aria-label="播放或暂停动图">播放动图</button>
      <button data-undo disabled aria-label="撤回上次移走"><svg viewBox="0 0 24 24"><path d="M8 4 2 10l6 6M3 10h12q7 0 7 6 0 5-7 5h-2"/></svg>撤回</button>
      <button data-reset><svg viewBox="0 0 24 24"><path d="m3 5 1 6 6-2M4 11a9 9 0 1 1 .8 6"/></svg>重新摆好</button>
    </div>
    <div class="spread">
      <div class="pile">${sheets.map(tile).join('')}
        <button data-return hidden>全扔啦？点我捡回来</button>
      </div>
      <div class="pockets">
        <button data-drop="save" data-action="download" aria-label="下载选中的表情">
          <img src="${base}heart-pocket.svg" alt="" draggable="false"><span>下载</span>
        </button>
        <button data-drop="bin" aria-label="从桌面移走选中的表情">
          <img src="${base}bin.svg" alt="" draggable="false"><span>滚</span>
        </button>
      </div>
    </div>
    <div class="letter-strip">
      <label for="caption"><svg viewBox="0 0 24 24"><path d="M3 16 16 3Q19-1 22 4L9 18 2 21Z M15 5l5 4M4 16l4 3M12 22l10-1"/></svg>配上文字</label>
      <input id="caption" autocomplete="off" maxlength="20" placeholder="点一张图，写点什么…" aria-label="给选中的表情配字">
      <button data-drop="save">下载表情 ↓</button>
    </div>
    <div class="gif-tools" hidden>
      <span hidden>配字后保存为静态 PNG</span>
      <a download href="${base}moves.png">存首帧 ↓</a>
      <a download href="${base}moves.gif">存原 GIF ↓</a>
    </div>
  </section>`
}

// Outlines use original image coordinates. Only load these pixels when editing or exporting.
const originals = new WeakMap()
async function original(tile) {
  if (!originals.has(tile)) {
    const img = new Image()
    img.src = base + sheets[tile.dataset.face].file
    originals.set(tile,img)
  }
  const img = originals.get(tile)
  if (!img.naturalWidth) {
    try { await img.decode() }
    catch (err) {
      originals.delete(tile)
      throw err
    }
  }
  return img
}

function paint(tile, caption, img, canvas) {
  const {trim = 0} = sheets[tile.dataset.face]
  const sourceWidth = img.naturalWidth
  const sourceHeight = img.naturalHeight - trim
  const scale = caption ? 640 / Math.max(sourceWidth,sourceHeight) : 1
  const h = Math.round(sourceHeight * scale)
  canvas.width = Math.round(sourceWidth * scale)
  const chars = Array.from(caption || '')
  const count = chars.length > 11 ? Math.ceil(chars.length/2) : chars.length
  const lines = chars.length ? [chars.slice(0,count).join('')] : []
  if (chars.length > count) lines.push(chars.slice(count).join(''))
  canvas.height = h + (lines.length ? lines.length * 68 + 32 : 0)
  const ctx = canvas.getContext('2d')
  if (caption) {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
  }
  drawFrame(ctx,img,sheets[tile.dataset.face],canvas.width,h)
  if (caption) {
    ctx.fillStyle = '#141d26'
    ctx.font = '900 60px sans-serif'
    ctx.textAlign = 'center'
    lines.forEach((line,i)=>ctx.fillText(line,canvas.width/2,h+70+i*68,canvas.width-28))
  }
}

async function saveTile(tile) {
  const {file, gif, outline} = sheets[tile.dataset.face]
  const caption = tile.dataset.caption?.trim()
  if (caption || outline) {
    try {
      const canvas = document.createElement('canvas')
      paint(tile,caption,await original(tile),canvas)
      download(canvas,'扎啤帮表情')
    } catch { toast('原图还没加载好，请重试') }
  } else {
    const a = document.createElement('a')
    a.download = gif || file
    a.href = base + a.download
    a.click()
  }
}

export function mountDesk() {
  const board = document.querySelector('.desk')
  if (!board) return
  const pile = board.querySelector('.pile')
  const tiles = [...pile.querySelectorAll('[data-face]')]
  const input = board.querySelector('#caption')
  const undo = board.querySelector('[data-undo]')
  const restore = board.querySelector('[data-return]')
  const gifTools = board.querySelector('.gif-tools')
  const play = board.querySelector('[data-play]')
  const gif = tiles.find(t=>sheets[t.dataset.face].gif)
  const removed = []
  let active = tiles[0]

  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches
  function updateMovie() {
    const img = gif.querySelector('img')
    const sheet = sheets[gif.dataset.face]
    const lettered = !!gif.dataset.caption?.trim()
    const on = playing && !lettered && !gif.hidden
    const src = on ? displayAsset(sheet.preview) : still(sheet)
    if (img.getAttribute('src') !== src) img.src = src
    play.hidden = gif.hidden || lettered
    play.textContent = on ? '暂停动图' : '播放动图'
    play.setAttribute('aria-pressed',on)
    gifTools.querySelector('span').hidden = !lettered
  }
  function preview() {
    if (!active) return
    const caption = input.value.trim()
    active.dataset.caption = input.value
    if (active === gif) updateMovie()
    const tile = active
    const canvas = tile.querySelector('canvas')
    const show = ready => {
      canvas.hidden = !ready
      tile.querySelector('.print').hidden = ready
      tile.classList.toggle('lettered',ready)
    }
    if (!caption) return show(false)
    original(tile).then(img => {
      if (!tile.isConnected || tile.dataset.caption.trim() !== caption) return
      paint(tile,caption,img,canvas)
      show(true)
    }).catch(() => {
      if (tile.isConnected && tile.dataset.caption.trim() === caption) toast('原图加载失败，请重试')
    })
  }
  function select(tile) {
    active?.setAttribute('aria-pressed','false')
    active = tile
    active?.setAttribute('aria-pressed','true')
    restore.hidden = !!active
    undo.disabled = !removed.length
    input.disabled = !active
    input.value = active?.dataset.caption || ''
    for (const btn of board.querySelectorAll('[data-drop]')) btn.disabled = !active
    gifTools.hidden = active !== gif
    updateMovie()
    preview()
  }
  function drop(action) {
    if (!active) return
    const target = board.querySelector('.pockets [data-drop="'+action+'"]')
    target.classList.remove('caught')
    void target.offsetWidth
    target.classList.add('caught')
    if (action === 'save') return saveTile(active)
    removed.push(active)
    active.hidden = true
    select(tiles.find(t=>!t.hidden))
    toast('已从桌面移走，可以撤回')
  }

  input.oninput = preview
  for (const tile of tiles) {
    const img = tile.querySelector('img')
    img.onload = () => { if (active === tile) preview() }
    img.onerror = () => toast('表情加载失败，请刷新再试')
  }
  play.onclick = () => {
    playing = !playing
    updateMovie()
  }
  updateMovie()
  undo.onclick = () => {
    const tile = removed.pop()
    tile.hidden = false
    select(tile)
    toast('捡回来了')
  }
  restore.onclick = board.querySelector('[data-reset]').onclick = () => {
    for (const tile of tiles) {
      tile.hidden = false
      tile.style.removeProperty('--x')
      tile.style.removeProperty('--y')
    }
    removed.length = 0
    select(active || tiles[0])
  }
  for (const btn of board.querySelectorAll('[data-drop]')) btn.onclick = () => drop(btn.dataset.drop)
  bindDrag(pile,board.querySelectorAll('.pockets [data-drop]'),select,drop)
}

// Pointer capture keeps mouse, pen and touch drags alive across the two drop zones.
function bindDrag(pile, targets, select, drop) {
  let drag
  const hit = (x,y) => [...targets].find(btn=>{
    const r = btn.getBoundingClientRect()
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
  })
  function clear() {
    if (!drag) return
    const {tile} = drag
    tile.classList.remove('dragging')
    tile.style.removeProperty('--dx')
    tile.style.removeProperty('--dy')
    pile.classList.remove('holding')
    for (const btn of targets) btn.classList.remove('reached')
    drag = null
  }
  pile.onpointerdown = e => {
    const tile = e.target.closest('[data-face]')
    if (!tile || e.button !== 0 || drag) return
    select(tile)
    tile.setPointerCapture(e.pointerId)
    const left = tile.offsetLeft - tile.offsetWidth * parseFloat(tile.style.getPropertyValue('--x') || 0) / 100
    const top = tile.offsetTop - tile.offsetHeight * parseFloat(tile.style.getPropertyValue('--y') || 0) / 100
    drag = {tile, id:e.pointerId, x:e.clientX, y:e.clientY, left, top}
  }
  pile.onpointermove = e => {
    if (e.pointerId !== drag?.id) return
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y
    if (!drag.moved && Math.hypot(dx,dy) < 5) return
    const target = hit(e.clientX,e.clientY)
    drag.moved = true
    drag.tile.classList.add('dragging')
    pile.classList.add('holding')
    drag.tile.style.setProperty('--dx',dx+'px')
    drag.tile.style.setProperty('--dy',dy+'px')
    for (const btn of targets) btn.classList.toggle('reached',btn === target)
  }
  pile.onpointerup = e => {
    if (e.pointerId !== drag?.id) return
    const {tile,x,y,left,top,moved} = drag
    const target = hit(e.clientX,e.clientY)
    clear()
    if (!moved) return
    if (target) return drop(target.dataset.drop)
    const r = pile.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return
    // Store a fraction of the space left after the sticker, including across rotations.
    const pos = (v,size,edge) => 100 * Math.max(0,Math.min(1,v/Math.max(1,edge-size))) + '%'
    tile.style.setProperty('--x',pos(left+e.clientX-x,tile.offsetWidth,r.width))
    tile.style.setProperty('--y',pos(top+e.clientY-y,tile.offsetHeight,r.height))
  }
  pile.onlostpointercapture = pile.onpointercancel = e => { if (e.pointerId === drag?.id) clear() }
  pile.onkeydown = e => { if (e.key === 'Escape') clear() }
  pile.onclick = e => {
    const tile = e.target.closest('[data-face]')
    if (tile && !tile.hidden && !e.detail) select(tile)
  }
}
