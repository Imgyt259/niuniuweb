'use strict'

const fs = require('node:fs')
const { setTimeout: delay } = require('node:timers/promises')
const site = 'https://nncm.top'
const slug = 'liyuxuan'
const photoLists = ['wallpapers', 'fanart', 'stickers']

// The archive contains JSON followed by a script. Read only the JSON, never the script.
function readSnapshot(filename) {
  const text = fs.readFileSync(filename, 'utf8').replace(/\r\n/g, '\n')
  const marker = '<script>\nwindow.__STAR='
  const start = text.indexOf(marker)
  const end = text.indexOf(';\n', start + marker.length)
  if (start === -1 || end === -1) throw Error('未找到 pond-A.html 数据快照')
  return JSON.parse(text.slice(start + marker.length, end))
}

function validate(data) {
  if (data.star?.slug !== slug) throw Error('只支持鲤鱼炫的数据')
  for (const key of [...photoLists, 'clips', 'notes', 'memes']) {
    const rows = data[key]
    if (!Array.isArray(rows) || rows.some(x => !Number.isSafeInteger(x.id)) ||
        new Set(rows.map(x => x.id)).size !== rows.length) {
      throw Error('记录缺失或编号重复 ' + key)
    }
  }
  if (data.clips.some(x => x.star_slug !== slug)) throw Error('切片归属错误')
  if (!data.clips.length || !data.notes.length) throw Error('当前原型需要公开片单和来信数据')
  return data
}

async function request(route) {
  const response = await fetch(site + route, {
    method: 'GET', redirect: 'error', signal: AbortSignal.timeout(20000)
  })
  if (!response.ok) throw Error(route + ' HTTP ' + response.status)
  return response.json()
}

async function allClips(get) {
  let total
  const items = []
  for (let page = 1; page <= 200; page++) {
    const batch = await get('/api/cosmos/clips?star=liyuxuan&sort=latest&limit=48&page=' + page)
    if (page === 1) total = batch.total
    if (!Number.isSafeInteger(total) || batch.total !== total || batch.page !== page ||
        !Array.isArray(batch.items) || batch.items.some(c => c.star_slug !== slug)) {
      throw Error('切片分页已变化，请稍后重新生成')
    }
    items.push(...batch.items)
    if (!batch.has_more) {
      if (items.length !== total || new Set(items.map(c => c.id)).size !== total) {
        throw Error('切片数量或编号不匹配，请稍后重新生成')
      }
      return items
    }
    if (!batch.items.length) break
    await delay(150)
  }
  throw Error('切片接口没有完整返回所有页')
}

// Fresh builds retain site-hosted image URLs. Only the browser loads visible images.
function upload(value) {
  if (!value) return ''
  const url = new URL(value, site)
  if (url.origin !== site || !url.pathname.startsWith('/uploads/') || url.username || url.password) {
    throw Error('出现非本站上传路径')
  }
  return url.href
}

async function publicSnapshot(get = request) {
  const { star, notes, memes, clips, wallpapers, fanart, stickers } =
    await get('/api/cosmos/star/liyuxuan')
  if (star?.slug !== slug) throw Error('站点详情不匹配')
  const detail = new Map(clips.map(x => [x.id, x]))
  const all = await allClips(get)
  const data = { star, memes, wallpapers, stickers, fanart, notes, clips: [] }
  for (const item of all) {
    const { star: owner, ...clip } = item
    const existing = detail.get(clip.id)
    clip.pic = upload(existing?.cover_thumb_url || clip.cover_url)
    clip.url = new URL(clip.url, site).href
    data.clips.push(clip)
    detail.delete(clip.id)
  }
  if (detail.size) throw Error('片单与详情数据已变化，请稍后重试')
  for (const list of photoLists) {
    for (const p of data[list]) {
      p.image_url = upload(p.image_url)
      p.thumb_url = upload(p.thumb_url || p.preview_url || p.image_url)
      p.preview_url = upload(p.preview_url || p.thumb_url)
      // Two legacy wallpapers have no direction tags. Their aspect was measured on the originals.
      if (!p.tags && p.id === 89) p.direction = 'mobile'
      if (!p.tags && p.id === 90) p.direction = 'desktop'
    }
  }
  for (const n of notes) delete n.cosmetics
  return validate(data)
}

module.exports = { publicSnapshot, readSnapshot, validate, allClips }
