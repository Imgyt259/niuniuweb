import { ranks, workBoard, visibleRows } from './ranks.js'
import { stickers } from './contributions.js'
import { desk } from './desk.js'
import { termDetails } from './sources.js'
import { esc, external, toast, page, title, random, source, shareCard } from './ui.js'
import { memeEntries, voteButtons } from './votes.js'

let round
function start(d) {
  const q = random(d.quotes)
  const tail = item => item.text.slice(item.cut)
  const prompts = d.quiz.filter(item => item.bvid !== q.bvid)
  const first = random(prompts)
  const second = random(prompts.filter(item=>item !== first))
  const alternatives = d.quotes.filter(item=>item !== q)
  const other = random(alternatives)
  const missing = {
    question: `「${q.text.slice(0,q.cut)}……」`,
    answers: [tail(q), tail(other), tail(random(alternatives.filter(item=>item !== other)))],
    bvid: q.bvid, quote: true
  }
  const items = [first, missing, second].map(item => {
    const answers = [...item.answers]
    const correct = Math.floor(Math.random()*answers.length)
    ;[answers[correct],answers[0]] = [answers[0],answers[correct]]
    return {...item,answers,correct}
  })
  round = {items,score:0,index:0,answer:null}
}

function quiz(d) {
  if (!round) start(d)
  const {items,index,answer,score} = round
  const q = items[index]
  if (!q) {
    const rank = ['大杰帮跪下！','站扎啤帮门口去','扎啤帮集中！','凯文的亲亲'][score]
    round.result = score + ' / ' + items.length + '　' + rank
    return `<section class="panel quiz"><h2>${round.result}</h2>
      <button class="btn yellow" data-action="score">下载成绩卡</button> <button class="btn" data-action="restart">再来一轮</button></section>`
  }
  return `<section class="panel quiz"><b>入帮考试${q.quote ? ' · 接上切片标题' : ''}　${index+1} / ${items.length}</b>
    <h2>${esc(q.question)}</h2>
    ${q.answers.map((a,i) => `<button data-answer="${i}" ${answer != null ? 'disabled' : ''} class="${answer == null ? '' : i === q.correct ? 'correct' : i === answer ? 'wrong' : ''}">${esc(a)}</button>`).join('')}
    ${answer == null ? '' : `<div class="row">${answer === q.correct ? '答对了！' : '再看看原片？'} ${source(q.bvid)}<button class="btn yellow" data-action="next">${index+1 === items.length ? '看成绩' : '下一题'}</button></div>`}
  </section>`
}

export function topStickers(d) {
  return stickers(d,workBoard(d,'sticker').slice(0,visibleRows).map(w=>w.item))
}

function maker(d) {
  return desk() + `<section id="stickers">${topStickers(d)}</section>
    <a class="upload-more" href="#/community?tab=jokes">去看水友整活 →</a>`
}

function entry(m,clips) {
  const {source,meaning} = termDetails(m,clips)
  const name = esc(m.term)
  const long = String(m.term).length > 16 || meaning.length + String(m.example || '').length > 58
  const heading = m.id && m.author_nick
    ? `<div class="term-byline"><h3>${name}</h3><small><bdi>@${esc(m.author_nick)}</bdi></small></div>`
    : `<h3>${name}</h3>`
  const info = `${heading}<p>${esc(meaning)}</p>${m.example ? '<p>「'+esc(m.example)+'」</p>' : ''}`
  return `<article class="term${long ? ' extended' : ''}">
    ${source ? `<a class="word-link" href="${esc(source.url)}" ${external}>${info}
      <span>看原片 ↗</span></a>` : `<div class="word-link">${info}</div>`}
    ${voteButtons(m.votes)}
  </article>`
}

export function dict(d) {
  const categories = [...new Set(memeEntries(d).map(m=>m.category).filter(Boolean))]
  return `<div class="controls"><input type="search" id="query" placeholder="搜梗、黑话或出处" aria-label="搜梗">
    <select id="termCat" aria-label="黑话分类"><option value="">全部分类</option>${categories.map(c=>`<option>${esc(c)}</option>`).join('')}</select>
    <select id="termOrder" aria-label="梗墙排序"><option value="hot">赞最多</option>
      <option value="new">最新</option><option value="down">踩最多</option></select>
    <button aria-pressed="false" data-action="voted">我赞过的</button></div>
    <div class="term-cloud" role="group" aria-label="点梗名看详情"></div>
    <div class="cloud-nav">
      <button data-action="term-list" aria-expanded="false" aria-controls="term-details"></button>
      <a class="link" href="#/fun?tab=rank&board=meme">全部排行 →</a>
    </div>
    <div class="word-wall" id="term-details"></div>
    <p id="noTerms" hidden>没翻到，换个词试试。</p>`
}

const words = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh',{granularity:'word'}) : null
// Cloud and list share the same entries and vote controls.
function toggleList(wall, open) {
  const toggle = document.querySelector('[data-action=term-list]')
  toggle.setAttribute('aria-expanded',String(open))
  toggle.textContent = open ? '收起梗单' : '展开梗单 · ' + wall.dataset.total
  wall.classList.toggle('expanded',open)
}

function selectTerm(wall,button) {
  document.querySelector('.term-cloud [aria-pressed=true]')?.setAttribute('aria-pressed','false')
  wall.querySelector('.current-term')?.classList.remove('current-term')
  delete wall.dataset.selected
  if (!button) return
  button.setAttribute('aria-pressed','true')
  const entry = wall.children[button.dataset.entry]
  entry.classList.add('current-term')
  wall.dataset.selected = entry.querySelector('.votes').dataset.voteKey
  return entry
}

function updateCloud(wall) {
  const cloud = document.querySelector('.term-cloud')
  wall.dataset.total = wall.childElementCount
  document.querySelector('.cloud-nav').hidden = !wall.childElementCount
  toggleList(wall,wall.classList.contains('expanded'))
  let active
  const buttons = Array.from(wall.children,(entry,index)=>{
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.entry = index
    button.setAttribute('aria-controls','term-details')
    const name = entry.querySelector('h3').textContent
    const length = Array.from(name).length
    const label = document.createElement('span')
    // Keep short phrases together when wrapping Chinese headlines.
    if (words && length > 5 && length <= 14) {
      for (const {segment} of words.segment(name)) {
        const part = document.createElement('span')
        part.textContent = segment
        label.append(part)
      }
    } else label.textContent = name
    button.append(label)
    button.className = length <= 5 ? 'short' : length > 14 ? 'long' : ''
    button.setAttribute('aria-pressed','false')
    if (entry.querySelector('.votes').dataset.voteKey === wall.dataset.selected) active = button
    return button
  })
  cloud.replaceChildren(...buttons)
  selectTerm(wall,active)
}

export function search(d) {
  const wall = document.querySelector('.word-wall')
  const query = document.querySelector('#query').value.trim().toLowerCase()
  const category = document.querySelector('#termCat').value
  const order = document.querySelector('#termOrder').value
  const only = document.querySelector('[data-action=voted]').getAttribute('aria-pressed') === 'true'
  // 先筛选完整梗库，再取前十，让榜外的梗仍可按名字、作者或出处找到。
  const matches = workBoard(d,'meme').filter(({item:m})=>{
    if ((only && m.votes.choice !== 'up') || (category && category !== m.category)) return false
    if (!query) return true
    const {source,meaning} = termDetails(m,d.clips)
    return [m.term,m.author_nick && '@'+m.author_nick,meaning,m.example,source?.key,source?.title,m.category]
      .some(value=>String(value || '').toLowerCase().includes(query))
  })
  if (order === 'new') matches.sort((a,b)=>b.time-a.time || (b.id || 0)-(a.id || 0))
  if (order === 'down') matches.sort((a,b)=>(b.item.votes.dislikes ?? -1)-(a.item.votes.dislikes ?? -1))
  if (query) {
    const exact = w=>String(w.name).toLowerCase() === query
    matches.sort((a,b)=>Number(exact(b))-Number(exact(a)))
  }
  wall.innerHTML = matches.slice(0,visibleRows).map(w=>entry(w.item,d.clips)).join('')
  updateCloud(wall)
  document.querySelector('#noTerms').hidden = matches.length > 0
}

export function funAction(el,d,render) {
  const {action, answer} = el.dataset
  const wall = document.querySelector('.word-wall')
  if (el.dataset.entry != null) {
    const active = el.getAttribute('aria-pressed') === 'true'
    const detail = selectTerm(wall,active && !wall.classList.contains('expanded') ? null : el)
    if (detail && detail.getBoundingClientRect().bottom > innerHeight) {
      detail.scrollIntoView({block:detail.offsetHeight > innerHeight/2 ? 'start' : 'nearest'})
    }
    return
  }
  if (action === 'term-list') {
    selectTerm(wall,null)
    toggleList(wall,!wall.classList.contains('expanded'))
  }
  if (action === 'voted') {
    el.setAttribute('aria-pressed', el.getAttribute('aria-pressed') !== 'true')
    search(d)
  }
  if (answer != null && round.answer == null) {
    round.answer = Number(answer)
    if (round.answer === round.items[round.index].correct) round.score++
    render()
  }
  if (action === 'next') { round.index++; round.answer = null; render() }
  if (action === 'restart') { round = null; render() }
  if (action === 'score') shareCard(round.result,'扎啤帮 · 入帮考试').catch(()=>toast('图片生成失败'))
}

export function fun(d, tab) {
  const tabs = {maker:'表情包工厂', memes:'梗墙', rank:'风云榜', quiz:'入帮考试'}
  const nav = Object.entries(tabs).map(([key,label]) => `<a href="#/fun?tab=${key}" ${tab === key ? 'aria-current="page"' : ''}>${label}</a>`).join('')
  let body = tab === 'memes' ? title('扎啤梗墙','<a href="#/submit?kind=meme">+ 补个梗</a>') + '<div id="dict">'+dict(d)+'</div>'
    : tab === 'rank' ? '<div id="leaderboard">'+ranks(d)+'</div>'
    : tab === 'quiz' ? quiz(d) : maker(d)
  return page('扎啤制造厂', `<div class="tabs">${nav}</div>${body}`)
}
