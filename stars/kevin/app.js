import { members, login, updateSignature, allowWrite } from './modules/member.js'
import { passport, ranks, switchRank, switchMyPosts } from './modules/ranks.js'
import { base, compact, displayAsset, standalone, siteLink, safeUrl, toast, page, ink, manga } from './modules/ui.js'
import { home, homeAction, checkin, refreshDay, recommendations, live, warm } from './modules/home.js'
import { clips, mergeClips, clipAction, tune } from './modules/clips.js'
import { profile, archive, lightbox, openPortrait } from './modules/profile.js'
import { photoStrip, gallery, stickers, fanart, morePictures, turnSpread, saveSticker } from './modules/contributions.js'
import { mountDesk } from './modules/desk.js'
import { fun, funAction, search, dict, topStickers } from './modules/fun.js'
import { castVote, reloadVotes } from './modules/votes.js'
import { community, submitPost, wishes, sortWishes, sortNotes, like, notes, prepareSubmission, reloadLikes } from './modules/community.js'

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
  wallpapers:[], stickers:[], fanart:[], notes:[], memes:[], writeVersion:0,
  epoch:0, rank:{kind:'wish',period:'all',people:false}, onReceipt:refreshScores
}
const aliases = {
  archive:['profile'], wall:['community','wall'], submit:['community','submit'],
  memes:['fun','memes'], stickers:['fun','maker']
}
let route, tab, params, refreshSource
const showsCheckinOrRank = () => route === 'home' || route === 'me' || (route === 'fun' && tab === 'rank')

function navigate() {
  const [path, query] = location.hash.replace(/^#\/?/,'').split('?')
  const key = path.toLowerCase()
  params = new URLSearchParams(query)
  const alias = Object.hasOwn(aliases,key) && aliases[key]
  route = alias[0] || (['profile','clips','fun','community','gallery','me'].includes(key) ? key : 'home')
  if (manga) document.documentElement.dataset.art = artOverride || chapterArt[route] || 'wild'
  tab = alias[1] || params.get('tab') || (route === 'fun' ? 'maker' : 'wishes')
  if (route === 'fun' && tab === 'guess') tab = 'quiz'
  if (route === 'fun' && tab === 'rank') d.rank = {kind:params.get('board') || 'wish',period:'all',people:false}
  if (route === 'fun' && !['maker','rank','quiz','memes'].includes(tab)) tab = 'maker'
  if (route === 'community' && !['wishes','wall','jokes','submit'].includes(tab)) tab = 'wishes'
  ui.submitKind = ['gallery','sticker','meme'].includes(params.get('kind')) ? params.get('kind') : 'clip'
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === '#/' + (route === 'gallery' ? 'profile' : route)) a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
  }
  const myPage = document.querySelector('#myPage')
  if (route === 'me') myPage.setAttribute('aria-current','page')
  else myPage.removeAttribute('aria-current')
  viewer.close()
  render()
  if (route === 'home' && params.get('to') === 'checkin') document.getElementById('checkin').scrollIntoView({block:'center'})
  else if (route === 'community' && tab === 'wall' && params.get('to') === 'write') {
    document.getElementById('smWallForm')?.scrollIntoView({block:'center'})
  } else window.scrollTo(0,0)
  const publicFeed = route === 'community' && ['wall','wishes'].includes(tab)
  const dated = ['clips','profile','gallery','fun'].includes(route) || tab === 'jokes'
  if (d.notesStatus && (showsCheckinOrRank() || publicFeed || (dated && Date.now()-lastRead > 60000))) sync()
}

// On phones, native lazy loading can pull several screens of posters into the first request burst.
function reveal(el) {
  if (el.dataset.src) {
    el.src = el.dataset.src
    delete el.dataset.src
  }
  el.removeAttribute('data-defer')
}

const nearby = 'IntersectionObserver' in window && new IntersectionObserver(entries => {
  for (const {target,isIntersecting} of entries) {
    if (!isIntersecting || !target.isConnected) continue
    nearby.unobserve(target)
    reveal(target)
  }
}, {rootMargin:'240px 0px'})

function watchMedia() {
  if (nearby) nearby.disconnect()
  for (const el of view.querySelectorAll('[data-defer],img[data-src]')) {
    if (compact.matches && nearby) nearby.observe(el)
    else reveal(el)
  }
}

function render() {
  refreshSource = null
  view.dataset.page = route
  switch (route) {
    case 'me': view.innerHTML = passport(d); break
    case 'profile': view.innerHTML = profile(d); break
    case 'gallery': view.innerHTML = page('水友相册',gallery(d,ui)); break
    case 'clips': view.innerHTML = clips(d); break
    case 'community':
      view.innerHTML = community(d,ui,tab)
      refreshSource = prepareSubmission(params,d)
      updateSignature(d.account)
      break
    case 'fun':
      view.innerHTML = fun(d,tab)
      if (tab === 'memes') {
        const q = params.get('q')
        if (q) document.getElementById('query').value = q
        search(d)
        if (q) view.querySelector('.term-cloud button')?.click()
      } else if (tab === 'maker') mountDesk()
      break
    default: view.innerHTML = home(d)
  }
  watchMedia()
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

// Keep unsent messages, drawings, and quiz answers intact while the public feed loads.
function hydrate() {
  const stats = view.querySelector('.live')
  if (stats) stats.innerHTML = live(d.star)
  const huya = view.querySelector('[data-huya]')
  if (huya) huya.href = safeUrl(d.star.huya_url) || 'https://www.huya.com/30279668'
  for (const a of document.querySelectorAll('[data-room]')) a.href = siteLink('/data#/room/') + encodeURIComponent(d.star.room_id)
  replace('checkin',checkin)
  replace('recommend',recommendations)
  replace('stories',warm)
  replace('wishes',wishes)
  replace('archive',archive)
  replace('fan-album',photoStrip)
  replace('notes',notes)
  if (route === 'community') replace('stickers',stickers)
  replace('fanart',fanart)
  refreshSource?.()
  refreshDict()
  if (route === 'gallery' || route === 'clips') render()
  else if (route === 'home') watchMedia()
  refreshScores()
}

function refreshScores() {
  // 自动刷新时按作品还原展开状态，避免阅读或点击出处时被收起。
  const expanded = new Set([...view.querySelectorAll('[data-rank-detail][open]')].map(el=>el.dataset.rankDetail))
  const postFilterFocused = route === 'me' && document.activeElement?.matches('.my-post-filters button')
  if (route === 'me') render()
  else if (route === 'fun' && tab === 'maker') replace('stickers',topStickers)
  else replace('leaderboard',ranks)
  for (const detail of view.querySelectorAll('[data-rank-detail]')) {
    if (expanded.has(detail.dataset.rankDetail)) detail.open = true
  }
  if (postFilterFocused) view.querySelector('.my-post-filters [aria-pressed=true]')?.focus({preventScroll:true})
}

function refreshDict() {
  const wall = document.querySelector('#dict .word-wall')
  if (!wall) return
  const selected = wall.dataset.selected
  const order = document.querySelector('#termOrder').value
  const awaitingTerm = !wall.childElementCount
  const category = document.querySelector('#termCat').value
  const voted = document.querySelector('[data-action=voted]').getAttribute('aria-pressed')
  const text = document.querySelector('#query').value
  const focus = document.activeElement
  replace('dict',dict)
  const next = document.querySelector('#dict .word-wall')
  if (selected) next.dataset.selected = selected
  if (wall.classList.contains('expanded')) next.classList.add('expanded')
  document.querySelector('#query').value = text
  document.querySelector('#termOrder').value = order
  const select = document.querySelector('#termCat')
  if ([...select.options].some(option=>option.value === category)) select.value = category
  document.querySelector('[data-action=voted]').setAttribute('aria-pressed',voted)
  search(d)
  if (awaitingTerm && text && text === params.get('q')) view.querySelector('.term-cloud button')?.click()
  if (['termCat','termOrder','query'].includes(focus.id)) document.getElementById(focus.id).focus({preventScroll:true})
}

function refreshVotes() {
  refreshScores()
  replace('wishes',wishes)
  refreshDict()
}

async function json(url) {
  const r = await fetch(url, {cache:url === api ? 'no-store' : 'default', signal:AbortSignal.timeout?.(18000)})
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
    if (standalone && data.interactions?.checkin) data.interactions.checkin.writable = false
    d.switching = false
    lastRead = Date.now()
    Object.assign(d, {notesStatus:'ready', star:data.star, notes:data.notes, wallpapers:data.wallpapers, fanart:data.fanart,
      stickers:data.stickers, memes:data.memes, interactions:data.interactions,
      contributors:data.contributors,
      clips:mergeClips(d.highlights, data.clips, data.interactions)})
    hydrate()
  } catch {
    if (request !== lastRequest) return
    d.notesStatus = 'error'
    d.switching = false
    replace('checkin',checkin)
    refreshScores()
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

function accountChanged(switched) {
  if (!switched) {
    if (route === 'me') render()
    return
  }
  // Do not carry votes, daily choices or a personal response across an account change.
  d.epoch++
  d.myPostKind = 'all'
  for (const note of d.notes) delete note.liked
  reloadLikes(d.account)
  replace('notes',notes)
  d.switching = true
  // 切换账号只清除个人选择。重新读取期间保留当天的公开人数，禁止写入。
  const totals = d.interactions?.checkin
  d.contributors = null
  d.interactions = totals ? {checkin:{date:totals.date,love:totals.love,devil:totals.devil}} : null
  for (const clip of d.clips) Object.assign(clip,{liked:false,writable:false})
  replace('checkin',checkin)
  refreshVotes()
  if (route === 'clips') render()
  sync()
}

document.addEventListener('click',event=>{
  login(event)
  const link = event.target.closest('a[data-save-sticker]')
  if (link) saveSticker(link,d,refreshScores)
})
document.querySelector('#close').onclick = () => viewer.close()
viewer.onclose = () => document.querySelector('#dialogBody').replaceChildren()
view.addEventListener('error', event => {
  const img = event.target
  const fallback = manga ? displayAsset('replay.webp') : base+'avatar.jpg'
  if (img.matches('.pass-strip img')) {
    if (img.src.endsWith(base + 'mug.svg')) img.remove()
    else img.src = base + 'mug.svg'
    return
  }
  if (img.matches('.work-thumb img,.photo-strip img,.photo-cloud img,.sm-gal-card img,.album img')) {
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
  if (switchRank(el,d)) return
  if (el.matches('[data-vote],[data-note],[data-fav]') && !allowWrite()) return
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
  if (el.dataset.noteOrder) sortNotes(el.dataset.noteOrder,d)
  if (route === 'me' && el.dataset.postKind) switchMyPosts(el.dataset.postKind,d,render)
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
  if (e.target.matches('.hero h1 img')) e.target.parentElement.classList.add('printed')
  if (route === 'clips' && manga && e.target.matches('.clip:is(:hover,:focus-within) .thumb img')) tune(e.target)
}, true)
view.addEventListener('pointerover',previewClip)
view.addEventListener('focusin',previewClip)
view.addEventListener('pointerleave',() => { if (route === 'clips') tune(null) })
view.addEventListener('input', e => {
  if (e.target.id === 'query') search(d)
})
view.addEventListener('change', e => {
  if (e.target.id === 'termCat' || e.target.id === 'termOrder') search(d)
  if (e.target.matches('[data-filter]')) clipAction(e.target,d,render)
})
view.addEventListener('submit', e => {
  if (!e.target.matches('#wishForm,#smWallForm,#smSubmitForm')) return
  e.preventDefault()
  // One writer for these forms. The shared listener would reset and rerender the
  // current page even if the visitor had already begun another post or left.
  e.stopImmediatePropagation()
  if (allowWrite()) submitPost(e.target,sync,d)
})

async function init() {
  await Promise.all(['profile','career','highlights','quotes','quiz','memes'].map(async key => {
    d[key === 'memes' ? 'terms' : key] = await json('/stars/kevin/data/'+key+'.json')
  }))
  d.clips = mergeClips(d.highlights,[])
  window.NiuniuStarModules.bindInteractions({
    root:view, slug:'kevin', ui, getData:()=>d, toast, openLightbox:item=>lightbox(item,d.stickers.includes(item)),
    rerender:render
  })
  window.addEventListener('hashchange',navigate)
  window.addEventListener('storage', ({key}) => {
    if (d.account && key === 'kevin:receipts:'+d.account.id) refreshScores()
    if (key === 'kevin:votes') {
      reloadVotes()
      refreshVotes()
    }
    if (key === 'kevin:checkin' && (route === 'home' || route === 'me')) {
      if (route === 'me') refreshScores()
      else replace('checkin',checkin)
      if (d.interactions?.checkin?.writable) sync()
    }
    if (key === (d.account ? 'kevin:liked-notes:'+d.account.id : 'kevin:liked-notes')) {
      reloadLikes(d.account)
      if (route === 'community' && ['wall','wishes'].includes(tab)) sync()
    }
  })
  let resumeTimer
  function refreshAfterReturn() {
    if (document.hidden || !showsCheckinOrRank()) return
    refreshDay(d)
    // 浏览器切回时可能连续触发多个事件，合并成一次读取。
    clearTimeout(resumeTimer)
    resumeTimer = setTimeout(() => {
      if (!document.hidden && showsCheckinOrRank()) sync()
    },100)
  }
  document.addEventListener('visibilitychange',refreshAfterReturn)
  window.addEventListener('focus',refreshAfterReturn)
  window.addEventListener('pageshow',event => {
    if (event.persisted) refreshAfterReturn()
  })
  navigate()
  members(d,accountChanged)
  sync()
  setInterval(() => {
    if (document.hidden) return
    refreshDay(d)
    if (showsCheckinOrRank() || (route === 'community' && ['wall','wishes'].includes(tab))) sync()
  }, 60000)
}
init().catch(err => {
  console.error(err)
  view.innerHTML = '<p class="wrap">页面加载失败，<a href="">刷新再试</a></p>'
})
