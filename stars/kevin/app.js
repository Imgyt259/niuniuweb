import { base, safeUrl, toast, page, ink, manga } from './modules/ui.js'
import { home, homeAction, checkin, refreshDay, recommendations, live, warm } from './modules/home.js'
import { clips, mergeClips, clipAction, tune } from './modules/clips.js'
import { profile, archive, lightbox, openPortrait } from './modules/profile.js'
import { photoStrip, gallery, stickers, fanart, morePictures, turnSpread } from './modules/contributions.js'
import { mountDesk } from './modules/desk.js'
import { fun, funAction, search, dict } from './modules/fun.js'
import { castVote, reloadVotes } from './modules/votes.js'
import { community, submitPost, wishes, sortWishes, like, notes, prepareSubmission, reloadLikes } from './modules/community.js'

// B1 / B2 / A3 / A4. Each edition includes the matching television mask.
const chapterArt = {clips:'cinema', fun:'cinema', community:'wild', profile:'wild', gallery:'wild'}
const edition = new URLSearchParams(location.search).get('art')
const artOverride = ['classic','cinema','wild'].includes(edition) ? edition : null
if (!manga) {
  const mark = base + (ink ? 'mark.svg' : 'mug.svg')
  document.documentElement.classList.remove('manga')
  if (ink) document.documentElement.classList.add('ink')
  document.querySelector('.brand img').src = mark
  document.querySelector('link[rel=icon]').href = mark
}

const view = document.querySelector('#view')
const viewer = document.querySelector('#viewer')
const api = '/api/cosmos/star/kevin'
const ui = {galFilter:'all', submitKind:'clip'}
const d = {
  star:{name:'凯文KING', room_id:'30279668', huya_url:'https://www.huya.com/30279668'},
  wallpapers:[], stickers:[], fanart:[], notes:[], memes:[], writeVersion:0
}
const aliases = {
  archive:['profile'], wall:['community','wall'], submit:['community','submit'],
  memes:['fun','memes'], stickers:['fun','maker']
}
let route, tab, params, refreshSource
function navigate() {
  const [path, query] = location.hash.replace(/^#\/?/,'').split('?')
  const key = path.toLowerCase()
  params = new URLSearchParams(query)
  const alias = Object.hasOwn(aliases,key) && aliases[key]
  route = alias[0] || (['profile','clips','fun','community','gallery'].includes(key) ? key : 'home')
  if (manga) document.documentElement.dataset.art = artOverride || chapterArt[route] || 'wild'
  tab = alias[1] || params.get('tab') || (route === 'fun' ? 'maker' : 'wishes')
  if (route === 'fun' && tab === 'guess') tab = 'quiz'
  if (route === 'fun' && !['maker','quiz','memes'].includes(tab)) tab = 'maker'
  if (route === 'community' && !['wishes','wall','jokes','submit'].includes(tab)) tab = 'wishes'
  ui.submitKind = ['gallery','sticker','meme'].includes(params.get('kind')) ? params.get('kind') : 'clip'
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === '#/' + (route === 'gallery' ? 'profile' : route)) a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
  }
  viewer.close()
  render()
  window.scrollTo(0,0)
  const publicFeed = route === 'community' && ['wall','wishes'].includes(tab)
  const dated = ['home','clips','profile','gallery','fun'].includes(route) || tab === 'jokes'
  if (d.notesStatus && (publicFeed || (dated && Date.now()-lastRead > 60000))) sync()
}

function render() {
  refreshSource = null
  view.dataset.page = route
  switch (route) {
    case 'profile': view.innerHTML = profile(d); break
    case 'gallery': view.innerHTML = page('水友相册',gallery(d,ui)); break
    case 'clips': view.innerHTML = clips(d); break
    case 'community': view.innerHTML = community(d,ui,tab); refreshSource = prepareSubmission(params,d); break
    case 'fun':
      view.innerHTML = fun(d,tab)
      if (tab === 'memes') search()
      else mountDesk()
      break
    default: view.innerHTML = home(d)
  }
}

// Shared gallery and submission modules expect numeric IDs and escaped HTTP(S) URLs.
function normalize(data) {
  for (const key of ['wallpapers','stickers','fanart','notes','memes']) {
    data[key] = (Array.isArray(data[key]) ? data[key] : []).filter(row => Number.isSafeInteger(row?.id))
    if (['notes','memes'].includes(key)) continue
    data[key] = data[key].filter(row => safeUrl(row.image_url)).map(row => ({...row,image_url:safeUrl(row.image_url)}))
  }
}

function replace(id, markup) {
  const el = document.getElementById(id)
  if (el) el.innerHTML = markup(d)
}

// Keep unsent messages, drawings, and quiz answers intact while the preview proxy loads.
function hydrate() {
  const stats = view.querySelector('.live')
  if (stats) stats.innerHTML = live(d.star)
  const huya = view.querySelector('[data-huya]')
  if (huya) huya.href = safeUrl(d.star.huya_url) || 'https://www.huya.com/30279668'
  for (const a of document.querySelectorAll('[data-room]')) a.href = '/data#/room/' + encodeURIComponent(d.star.room_id)
  replace('checkin',checkin)
  replace('recommend',recommendations)
  replace('stories',warm)
  replace('wishes',wishes)
  replace('archive',archive)
  replace('fan-album',photoStrip)
  replace('notes',notes)
  replace('stickers',stickers)
  replace('fanart',fanart)
  refreshSource?.()
  refreshDict()
  if (route === 'gallery' || route === 'clips') render()
}

function refreshDict(resetOrder=false) {
  const wall = document.querySelector('#dict .word-wall')
  if (!wall) return
  const page = resetOrder ? 0 : Number(wall.dataset.page || 0)
  const selected = !resetOrder && wall.dataset.selected
  const category = document.querySelector('#termCat').value
  const voted = document.querySelector('[data-action=voted]').getAttribute('aria-pressed')
  const text = document.querySelector('#query').value
  const focus = document.activeElement
  replace('dict',dict)
  const next = document.querySelector('#dict .word-wall')
  if (selected) next.dataset.selected = selected
  if (wall.classList.contains('expanded')) next.classList.add('expanded')
  document.querySelector('#query').value = text
  const select = document.querySelector('#termCat')
  if ([...select.options].some(option=>option.value === category)) select.value = category
  document.querySelector('[data-action=voted]').setAttribute('aria-pressed',voted)
  search(page)
  if (['termCat','termOrder','query'].includes(focus.id)) document.getElementById(focus.id).focus({preventScroll:true})
}

function refreshVotes() {
  replace('wishes',wishes)
  refreshDict()
}

async function json(url) {
  const r = await fetch(url, {cache:'no-store', signal:AbortSignal.timeout?.(18000)})
  if (!r.ok) throw new Error('读取失败')
  return r.json()
}

let lastRequest = 0, lastRead = 0
async function sync() {
  const request = ++lastRequest
  const version = d.writeVersion
  try {
    const data = await json(api)
    if (request !== lastRequest) return
    // A vote was confirmed while this older snapshot was in flight.
    if (version !== d.writeVersion) return sync()
    if (!data.star) throw new Error()
    normalize(data)
    lastRead = Date.now()
    Object.assign(d, {notesStatus:'ready', star:data.star, notes:data.notes, wallpapers:data.wallpapers, fanart:data.fanart,
      stickers:data.stickers, memes:data.memes, interactions:data.interactions,
      clips:mergeClips(d.highlights, data.clips, data.interactions)})
    hydrate()
  } catch {
    if (request !== lastRequest) return
    d.notesStatus = 'error'
    replace('wishes',wishes)
    replace('notes',notes)
    replace('fan-album',photoStrip)
    if (route === 'gallery') {
      render()
      return
    }
    const stats = view.querySelector('.live')
    if (stats) stats.innerHTML = '<button data-action="retry">直播状态暂时没取到 · 重试</button>'
    else if (!document.querySelector('#wishes, #notes')) toast('暂时没取到最新内容，稍后再试')
  }
}

document.querySelector('#close').onclick = () => viewer.close()
viewer.onclose = () => document.querySelector('#dialogBody').replaceChildren()
view.addEventListener('error', event => {
  const img = event.target
  const fallback = base + (manga ? 'replay.webp' : 'avatar.jpg')
  if (img.matches('.photo-strip img,.photo-cloud img,.sm-gal-card img,.album img')) {
    const missing = document.createElement('span')
    missing.className = 'missing-img'
    missing.textContent = '图片暂时打不开'
    img.replaceWith(missing)
    return
  }
  if (img.matches('.thumb img,.story-cover img') && !img.src.endsWith(fallback)) {
    // Let the shared Bilibili proxy handler retry before showing local artwork.
    if (img.src.includes('/api/bili-cover')) img.dataset.fallback = fallback
    else img.src = fallback
  }
}, true)
view.addEventListener('click', event => {
  const el = event.target.closest('button')
  if (!el) return
  // The shared tabs rerender the entire form. Skip a re-selection and keep the
  // address aligned with the new type, without carrying over an old clip ID.
  if (el.dataset.smSkind) {
    if (el.dataset.smSkind === ui.submitKind) {
      event.stopImmediatePropagation()
      return
    }
    params = new URLSearchParams({kind:el.dataset.smSkind})
    history.replaceState(history.state,'','#/submit?'+params)
  }
  const {action, portrait, order, note} = el.dataset
  if (el.hasAttribute('data-more-pictures')) morePictures(el)
  if (el.hasAttribute('data-turn')) turnSpread(el)
  if (action === 'retry') sync()
  if (portrait != null) openPortrait(Number(portrait))
  if (el.dataset.vote) return castVote(el,d,refreshVotes)
  if (note != null) like(el,d)
  if (order != null) sortWishes(order,d)
  if (route === 'home') homeAction(el,d)
  if (route === 'fun') funAction(el,d,render)
  if (route === 'clips' || action === 'random') clipAction(el,d,render)
})
view.addEventListener('keydown',event => {
  if (event.target.matches('img[data-sm-lb]') && ['Enter',' '].includes(event.key)) {
    event.preventDefault()
    event.target.click()
  }
})
function previewClip(event) {
  if (route !== 'clips' || !manga || event.pointerType === 'touch') return
  tune(event.target)
}
// A pointer can reach a lazy thumbnail before its first frame is decoded.
view.addEventListener('load', e => {
  if (route === 'clips' && manga && e.target.matches('.clip:is(:hover,:focus-within) .thumb img')) tune(e.target)
}, true)
view.addEventListener('pointerover',previewClip)
view.addEventListener('focusin',previewClip)
view.addEventListener('pointerleave',() => { if (route === 'clips') tune(null) })
view.addEventListener('input', e => {
  if (e.target.id === 'query') search()
})
view.addEventListener('change', e => {
  if (e.target.id === 'termCat') search()
  if (e.target.id === 'termOrder') {
    d.termOrder = e.target.value
    refreshDict(true)
  }
  if (e.target.matches('[data-filter]')) clipAction(e.target,d,render)
})
view.addEventListener('submit', e => {
  if (!e.target.matches('#wishForm,#smWallForm,#smSubmitForm')) return
  e.preventDefault()
  // One writer for these forms. The shared listener would reset and rerender the
  // current page even if the visitor had already begun another post or left.
  e.stopImmediatePropagation()
  submitPost(e.target,sync)
})

async function init() {
  await Promise.all(['profile','career','highlights','quotes','quiz','memes'].map(async key => {
    d[key === 'memes' ? 'terms' : key] = await json('/stars/kevin/data/'+key+'.json')
  }))
  d.clips = mergeClips(d.highlights,[])
  window.NiuniuStarModules.bindInteractions({
    root:view, slug:'kevin', ui, getData:()=>d, toast, openLightbox:lightbox,
    rerender:render
  })
  window.addEventListener('hashchange',navigate)
  window.addEventListener('storage', ({key}) => {
    if (key === 'kevin:votes') {
      reloadVotes()
      refreshVotes()
    }
    if (key === 'kevin:checkin' && route === 'home') {
      replace('checkin',checkin)
      if (d.interactions?.checkin?.writable) sync()
    }
    if (key === 'kevin:liked-notes') {
      reloadLikes()
      if (route === 'community' && ['wall','wishes'].includes(tab)) sync()
    }
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || route !== 'home') return
    refreshDay(d)
    if (lastRead && Date.now()-lastRead > 60000) sync()
  })
  navigate()
  sync()
  setInterval(() => {
    refreshDay(d)
    if (!document.hidden && (route === 'home' || (route === 'community' && ['wall','wishes'].includes(tab)))) sync()
  }, 60000)
}
init().catch(err => {
  console.error(err)
  view.innerHTML = '<p class="wrap">页面加载失败，<a href="">刷新再试</a></p>'
})
