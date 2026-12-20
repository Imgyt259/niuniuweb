export const base = '/stars/kevin/assets/'
export const compact = matchMedia('(max-width:720px)')
// Only local artwork with a matching small WebP. Downloads still use the original file.
export const displayAsset = file => base + (compact.matches ? 'small/' + file.replace(/\.\w+$/,'.webp') : file)
// 独立的 HTTP 展示页没有主站会话，也不提供写入。登录只在同源安全页面打开。
export const standalone = !window.isSecureContext
export const siteLink = path => standalone ? 'https://nncm.top' + path : path
const style = new URLSearchParams(location.search).get('style')
export const ink = style === 'ink'
export const manga = !ink && style !== 'pop'
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c])

export function safeUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return ''
  try {
    const url = new URL(value, location.href)
    return ['https:', 'http:'].includes(url.protocol) ? url.href : ''
  } catch { return '' }
}

export const external = 'target="_blank" rel="noopener noreferrer"'
export const bili = id => 'https://www.bilibili.com/video/' + encodeURIComponent(id)
export const source = (id, label = '看原片') => `<a class="link" href="${bili(id)}" ${external}>${esc(label)} ↗</a>`
export const random = items => items[Math.floor(Math.random() * items.length)]
export const dateKey = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date())
export function get(key) {
  try { return JSON.parse(localStorage.getItem('kevin:' + key)) } catch { return null }
}
export function save(key, value) {
  try { localStorage.setItem('kevin:' + key, JSON.stringify(value)); return true }
  catch { toast('浏览器没有保存成功，请检查本地存储权限'); return false }
}

let timer
export function toast(message) {
  const el = document.querySelector('#toast')
  el.textContent = /^本地预览模式/.test(message) ? '这次操作没有提交成功。' : message
  if (String(message).includes('已立刻收录到梗百科')) {
    el.textContent = '新梗已发布！'
    const link = document.createElement('a')
    link.href = '#/memes'
    link.textContent = '去梗墙看看 →'
    el.append(link)
  }
  el.hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => el.hidden = true, 3200)
}

export function modal(title, body) {
  document.querySelector('#dialogTitle').textContent = title
  document.querySelector('#dialogBody').innerHTML = body
  document.querySelector('#viewer').showModal()
}

const icons = {
  thumb: '<path d="M2 10h4v11H2zM6 11l4-5 1-4c3 0 4 2 3 5l-.5 2H20q3 0 2 3l-2 7q-.6 2-3 2h-6l-5-1"/>',
  live: '<rect x="2" y="6" width="20" height="15" rx="3"/><path d="m8 2 4 4 4-4"/><path d="m10 11 5 2.5-5 2.5z" fill="currentColor"/>',
  dice: '<g transform="rotate(-15 12 12)"><rect x="3" y="3" width="18" height="18" rx="3"/><path stroke-width="3" d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"/></g>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  up: '<path d="M5 19 19 5M6 5h13v13"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18M9 15l2 2 4-4"/>',
  refresh: '<path d="M20 4v6h-6M4 20v-6h6M5 9a8 8 0 0 1 15 1M4 14a8 8 0 0 0 15 1"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 16H3V3h13v2"/>',
  share: '<path d="M12 15V2m-5 5 5-5 5 5M5 11H3v10h18V11h-2"/>',
  play: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m10 9 5 3-5 3Z" fill="currentColor"/>',
  talk: '<path d="M21 11c0 5-4 8-9 8H9l-6 3 1-6q-2-2-2-5C2 6 6 3 12 3s9 3 9 8Z"/><path d="M8 9v3m7-3v3"/>',
  cup: '<path d="M6 3h12v6a6 6 0 1 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v5m-5 1h10"/>'
}
export const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24">${icons[key]}</svg>`
export const title = (text, extra = '') => `<div class="row section-head"><h2>${esc(text)}</h2>${extra}</div>`
export const page = (name, body, action = '') => `<div class="wrap sub"><div class="row page-head"><h1>${esc(name)}</h1>${action}</div>${body}</div>`

export function download(canvas, name) {
  const a = document.createElement('a')
  a.download = name + '.png'
  a.href = canvas.toDataURL('image/png')
  a.click()
}

export async function shareCard(text, credit) {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1080
  const ctx = canvas.getContext('2d')
  const art = new Image()
  art.src = base + (manga ? 'avatar.jpg' : ink ? 'ink.webp' : 'toast.webp')
  await art.decode()
  ctx.fillStyle = manga ? '#1e3045' : ink ? '#101012' : '#ffda3f'
  ctx.fillRect(0, 0, 1080, 1080)
  if (manga) ctx.drawImage(art, 0, 165, 1080, 520, 0, 0, 1080, 520)
  else if (ink) ctx.drawImage(art, 0, 110, 1320, 636, 0, 0, 1080, 520)
  else ctx.drawImage(art, -480, 0, 1560, 520)
  ctx.fillStyle = manga ? '#d17142' : ink ? '#ce182d' : '#101420'
  ctx.fillRect(0, 512, 1080, 12)
  if (ink || manga) ctx.fillStyle = manga ? '#f6ead3' : '#faf9f6'
  ctx.font = 'italic 900 64px sans-serif'
  ctx.fillText('KEVIN KING', 50, 625)
  ctx.font = '900 78px sans-serif'
  ctx.fillText(text, 50, 805, 980)
  ctx.font = 'bold 32px sans-serif'
  ctx.fillText(credit, 50, 980, 980)
  download(canvas, '扎啤帮')
}
