import { stickers } from './contributions.js'
import { desk } from './desk.js'
import { termDetails } from './sources.js'
import { esc, external, toast, page, title, random, source, shareCard } from './ui.js'
import { rating, voteButtons } from './votes.js'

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

function maker(d) {
  return desk() + `<section id="stickers">${stickers(d)}</section>
    <a class="upload-more" href="#/community?tab=jokes">去看水友整活 →</a>`
}

function entry(m,clips) {
  const {source,meaning} = termDetails(m,clips)
  const name = esc(m.term)
  const long = String(m.term).length > 16 || meaning.length + String(m.example || '').length > 58
  const heading = `<h3>${name}</h3>`
  const info = `${heading}<p>${esc(meaning)}</p>${m.example ? '<p>「'+esc(m.example)+'」</p>' : ''}`
  return `<article class="term${long ? ' extended' : ''}" data-cat="${esc(m.category)}" data-ref="${esc(source?.key)}" data-scene="${esc(source?.title)}">
    ${source ? `<a class="word-link" href="${esc(source.url)}" ${external}>${info}
      <span>看原片 ↗</span></a>` : `<div class="word-link">${info}</div>`}
    ${voteButtons(m.votes)}
  </article>`
}

export function dict(d) {
  const list = [
    ...d.memes.map(m => ({...m,votes:rating(d,'meme:'+m.id,m)})),
    ...d.terms.map(m => ({...m,votes:rating(d,'term:'+(m.voteId || m.bvid || m.term),m)}))
  ]
  const known = new Set(list.map(m=>m.term))
  for (const q of d.quotes) {
    if (!known.has(q.text)) list.push({term:q.text,category:'切片标题',meaning:q.scene+' · '+q.source,bvid:q.bvid,
      votes:rating(d,'quote:'+(q.voteId || q.bvid || q.text),q)})
  }
  const categories = [...new Set(list.map(m=>m.category).filter(Boolean))]
  const metric = d.termOrder === 'hot' ? 'likes' : d.termOrder === 'down' ? 'dislikes' : null
  list.sort((a,b) => {
    const gap = metric ? (b.votes[metric] ?? -1) - (a.votes[metric] ?? -1) : 0
    return gap || (Number(b.created_at) || 0) - (Number(a.created_at) || 0)
  })
  return `<div class="controls"><input type="search" id="query" placeholder="搜梗、黑话或出处" aria-label="搜梗">
    <select id="termCat" aria-label="黑话分类"><option value="">全部分类</option>${categories.map(c=>`<option>${esc(c)}</option>`).join('')}</select>
    <select id="termOrder" aria-label="梗墙排序"><option value="new">最新</option>
      <option value="hot" ${d.termOrder === 'hot' ? 'selected' : ''}>赞最多</option>
      <option value="down" ${d.termOrder === 'down' ? 'selected' : ''}>踩最多</option></select>
    <button aria-pressed="false" data-action="voted">我赞过的</button></div>
    <div class="term-cloud" role="group" aria-label="点梗名看详情"></div>
    <div class="cloud-nav">
      <div class="cloud-pages" hidden>
        <button data-action="prev-terms" aria-label="上一页">←</button>
        <span aria-live="polite"></span>
        <button data-action="more-terms" aria-label="下一页">→</button>
      </div>
      <button data-action="term-list" aria-expanded="false" aria-controls="term-details"></button>
    </div>
    <div class="word-wall" id="term-details">${list.map(m => entry(m,d.clips)).join('')}</div>
    <p id="noTerms" hidden>没翻到，换个词试试。</p>`
}

const pageSize = 12
const words = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh',{granularity:'word'}) : null
// Cloud and list share the same entries and vote controls. Only the cloud pages.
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

function updateCloud(wall, matches, page) {
  const cloud = document.querySelector('.term-cloud')
  const pages = Math.ceil(matches.length / pageSize)
  const current = Math.max(0,Math.min(page,pages-1))
  wall.dataset.page = current
  wall.dataset.total = matches.length
  const nav = document.querySelector('.cloud-nav')
  nav.hidden = !matches.length
  nav.querySelector('.cloud-pages').hidden = pages <= 1
  nav.querySelector('span').textContent = (current+1)+' / '+pages
  nav.querySelector('[data-action=prev-terms]').disabled = !current
  nav.querySelector('[data-action=more-terms]').disabled = current+1 >= pages
  toggleList(wall,wall.classList.contains('expanded'))
  let active
  const start = current*pageSize
  const buttons = matches.slice(start,start+pageSize).map(([index,entry])=>{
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

export function search(page=0) {
  const wall = document.querySelector('.word-wall')
  const matches = []
  const query = document.querySelector('#query').value.trim().toLowerCase()
  const category = document.querySelector('#termCat').value
  const only = document.querySelector('[data-action=voted]').getAttribute('aria-pressed') === 'true'
  for (const [index,el] of wall.querySelectorAll('.term').entries()) {
    const text = [el.querySelector('.word-link').textContent,el.dataset.ref,el.dataset.scene,el.dataset.cat].join(' ')
    const match = (!only || el.querySelector('.vote-up[aria-pressed=true]')) &&
      (!category || category === el.dataset.cat) && text.toLowerCase().includes(query)
    el.hidden = !match
    if (match) matches.push([index,el])
  }
  updateCloud(wall,matches,page)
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
  if (action === 'more-terms' || action === 'prev-terms') {
    search(Number(wall.dataset.page) + (action === 'more-terms' ? 1 : -1))
  }
  if (action === 'voted') {
    el.setAttribute('aria-pressed', el.getAttribute('aria-pressed') !== 'true')
    search()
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
  const tabs = {maker:'表情包工厂', memes:'梗墙', quiz:'入帮考试'}
  const nav = Object.entries(tabs).map(([key,label]) => `<a href="#/fun?tab=${key}" ${tab === key ? 'aria-current="page"' : ''}>${label}</a>`).join('')
  let body = tab === 'memes' ? title('扎啤梗墙','<a href="#/submit?kind=meme">+ 补个梗</a>') + '<div id="dict">'+dict(d)+'</div>'
    : tab === 'quiz' ? quiz(d) : maker(d)
  return page('扎啤制造厂', `<div class="tabs">${nav}</div>${body}`)
}
