import { base, displayAsset, esc, safeUrl, manga, bili, external, icon, page, random, modal, toast } from './ui.js'
import { clipStats, likeButton, likeClip } from './interactions.js'

const categories = ['经典名场面','抽象整活','职业与游戏','牛牛联动','户外日常','偶尔正经']
const categoryLabel = name => name === '职业与游戏' ? '游戏高光' : name
const platforms = { bilibili:'哔哩哔哩', douyin:'抖音', huya:'虎牙', local:'站内视频' }
const video = url => /\.(mp4|webm)(?:[?#]|$)/i.test(url)
const filters = { category:'全部', platform:'', order:'new', limit:12 }

const published = clip => Number(clip.pub_ts) || Date.parse(clip.date) || Number(clip.created_at) || 0
export const newestFirst = (a,b) => published(b) - published(a)

export function mergeClips(highlights, raw, interactions) {
  const synced = (Array.isArray(raw) ? raw : []).filter(Boolean).map(c => ({ ...c, url:safeUrl(c.url), bvid:c.bvid || c.url?.match?.(/BV[\da-zA-Z]{10}/)?.[0] }))
    .filter(c => c.url)
  const byId = new Map(synced.map(c => [c.bvid, c]))
  const picks = highlights.map(h => ({
    platform:'bilibili', url:bili(h.bvid), pub_ts:Date.parse(h.date) || 0,
    ...byId.get(h.bvid), ...h, curated:true
  }))
  const ids = new Set(picks.map(c => c.bvid))
  return [...picks, ...synced.filter(c => !ids.has(c.bvid))].map((c, index) => ({...c, index, ...clipStats(c,interactions)}))
}

function card(c, compact = false) {
  const poster = esc(safeUrl(c.cover_url) || (manga ? displayAsset('replay.webp') : base+'avatar.jpg'))
  const url = esc(c.url)
  const local = video(c.url)
  const cover = local
    ? `<video src="${url}" controls playsinline preload="none" poster="${poster}"></video>`
    : `<img loading="lazy" decoding="async" data-src="${poster}" alt=""><span class="play">▶</span>`
  const info = `<div class="thumb">${cover}${c.duration ? '<time>'+esc(c.duration)+'</time>' : ''}</div>
    <h3>${esc(c.title)}</h3>`
  return `<article class="clip panel">
    ${local ? info : `<a href="${url}" ${external}>${info}</a>`}
    <div class="meta"><b>${esc(categoryLabel(c.category) || platforms[c.platform] || '切片')}</b>
    <span>${esc(c.author_nick)}${c.member_verified ? ' ✓' : ''}</span>
    ${Number(c.play_count) > 0 ? '<span>▷ '+Number(c.play_count).toLocaleString()+'</span>' : ''}</div>
    ${compact ? '' : `<div class="row clip-tools">${likeButton(c)}
    ${local ? `<a href="${url}" download>下载视频</a>` : ''}
    <button data-story="${c.index}">补个梗 +</button></div>
    ${c.description ? `<p class="clip-desc">${esc(c.description)}</p>` : ''}`}
  </article>`
}

export const clipGrid = (items, compact) => `<div class="clips">${items.map(c => card(c, compact)).join('')}</div>`
export const dice = `<button class="btn" data-action="random">${icon('dice')}随机名场面</button>`

// Reuse the already decoded cover. Never fetch or autoplay the videos in the TV.
const monitor = `<div class="receiver"><div class="tube">
  <button type="button" data-action="random" aria-label="点电视随机看一个名场面" class="screen">
    <span aria-hidden="true">▶ PLAY</span>
  </button>
</div></div>`

export function tune(target) {
  const screen = document.querySelector('.screen')
  if (!screen) return
  const img = target?.closest('.clip')?.querySelector('.thumb img')
  const current = screen.querySelector('img')
  if (!img?.naturalWidth) {
    current?.remove()
  } else if (img.currentSrc !== current?.src) {
    const still = new Image()
    still.src = img.currentSrc
    still.alt = ''
    current?.remove()
    screen.prepend(still)
  }
}

function filtered(d) {
  const list = d.clips.filter(c =>
    (!filters.platform || c.platform === filters.platform) &&
    (filters.category === '全部' || (filters.category === '精选' ? c.curated || c.featured : c.category === filters.category)))
  if (filters.order === 'likes') list.sort((a,b) => (b.likes ?? -1) - (a.likes ?? -1))
  if (filters.order === 'hot') list.sort((a,b) => (b.play_count || 0) - (a.play_count || 0))
  if (filters.order === 'new') list.sort(newestFirst)
  return list
}

export function clips(d) {
  const list = filtered(d)
  const tabs = ['全部', '精选', ...categories].map(name =>
    `<button data-category="${name}" aria-pressed="${filters.category === name}">${categoryLabel(name)}</button>`).join('')
  const select = (key, options) => `<select aria-label="${key === 'order' ? '排序' : '平台'}" data-filter="${key}">${Object.entries(options)
    .map(([value,name]) => `<option value="${value}" ${filters[key] === value ? 'selected' : ''}>${name}</option>`).join('')}</select>`
  return page('帮主实录', `<div class="tabs">${tabs}</div>
    <div class="row controls"><div>${select('platform', {'':'全部平台', ...platforms})}
    ${select('order', {new:'最新发布',likes:'点赞最多',hot:'播放最多'})}</div>
    <div class="clip-links"><a class="link" href="#/memes">逛梗墙 ↗</a>
      <a class="link" href="#/submit?kind=clip">+ 推荐切片</a></div></div>
    ${list.length ? clipGrid(list.slice(0,filters.limit)) : '<p>这栏还缺一条，换个分类试试。</p>'}
    ${filters.limit < list.length ? '<button class="btn more" data-action="more">再来一页</button>' : ''}`, dice + (manga ? monitor : ''))
}

let previous
export function clipAction(el, d, render) {
  const {action, category, filter, fav, story} = el.dataset
  if (action === 'random') {
    const pool = d.clips.filter(c => c.curated && categories.slice(0,2).includes(c.category))
    const pick = random(pool.filter(c => c !== previous)) || pool[0] || random(d.clips)
    if (!pick) return toast('暂时没有可播放的切片')
    previous = pick
    if (video(pick.url)) modal(pick.title, `<video controls autoplay playsinline src="${esc(pick.url)}"></video>`)
    else window.open(pick.url, '_blank', 'noopener,noreferrer')
  } else if (story != null) {
    location.hash = '/submit?kind=meme&clip=' + encodeURIComponent(d.clips[story].ref)
  } else if (fav != null) {
    likeClip(d,el,render)
  } else if (category || filter || action === 'more') {
    if (category) filters.category = category
    if (filter) filters[filter] = el.value
    filters.limit = action === 'more' ? filters.limit + 12 : 12
    render()
  }
}
