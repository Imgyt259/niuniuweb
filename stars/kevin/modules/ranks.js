import { base, displayAsset, esc, safeUrl, external, icon, title, page, dateKey, standalone } from './ui.js'
import { marker, wallNotes } from './community.js'
import { receipts } from './member.js'
import { count, countLabel, checkinState } from './interactions.js'
import { termDetails } from './sources.js'
import { memeEntries } from './votes.js'

const kinds = {
  wish:   {name:'首席编剧', label:'许愿获赞', unit:'赞', action:'去许愿', href:'#/community', empty:'众望所归'},
  sticker:{name:'斗图之王', label:'表情包下载', unit:'次下载', action:'投张表情包', href:'#/submit?kind=sticker', empty:'群里那张图，交出来！'},
  meme:   {name:'造梗大王', label:'梗获赞', unit:'赞', action:'补个梗', href:'#/submit?kind=meme', empty:''},
  love:   {name:'头号护卫', label:'暖一下', unit:'天'},
  devil:  {name:'头号刺客', label:'捅一下', unit:'天'}
}
const boardKinds = {...kinds, wall:{name:'留言点赞榜',action:'去留言',href:'#/wall?to=write',empty:'还没有留言上榜'}}
const boardOrder = ['wish','sticker','wall','love','devil','meme']
const postKinds = {all:'全部',sticker:'表情包',meme:'梗',wish:'许愿',wall:'留言',clip:'切片',gallery:'图片'}
const periods = {week:'本周', month:'本月', all:'全部'}
const byTime = (a,b) => b.time - a.time || (b.id || 0) - (a.id || 0)
export const visibleRows = 10

// The public feed identifies works, not people. A nickname is never an account key.
function works(d,kind,includeCurated=false) {
  function work(item,name,score,author=item.author_nick) {
    return {kind,id:item.id,name,score:count(score),author,time:Number(item.created_at) || 0,item}
  }
  const likes = row => d.interactions?.votes?.[kind+':'+row.id]?.likes ?? row.likes
  switch (kind) {
    case 'meme': return (includeCurated ? memeEntries(d) : d.memes)
      .map(m=>work(m,m.term,includeCurated ? m.votes.likes : likes(m)))
    case 'sticker': return d.stickers.map(g=>work(g,g.title,g.downloads))
    case 'wish': return d.notes.filter(n=>String(n.content).startsWith(marker))
      .map(n=>work(n,n.content.slice(marker.length).trim(),likes(n),n.nick))
    case 'wall': return wallNotes(d).map(n=>work(n,n.content,n.likes,n.nick))
    case 'clip': return d.clips.filter(c=>Number.isSafeInteger(c.id)).map(c=>work(c,c.title,c.likes))
    case 'gallery': return [...d.wallpapers,...d.fanart].map(g=>work(g,g.title,g.downloads))
    default: return []
  }
}

// 制造厂和作品榜共用累计分数，同分时先展示较新的作品。
export function workBoard(d,kind,includeCurated=true) {
  return works(d,kind,includeCurated).sort((a,b)=>(b.score ?? -1)-(a.score ?? -1) || byTime(a,b))
}

function workLine(d,w) {
  const {kind,id,item,author,score} = w
  const name = esc(w.name)
  let label = '<strong>'+name+'</strong>'
  if (kind === 'meme') {
    const {meaning,source} = termDetails(item,d.clips)
    const key = id ? 'meme:'+id : 'curated:'+(item.voteId || w.name)
    label = `<details data-rank-detail="${esc(key)}"><summary>${name}</summary><p>${esc(meaning)}
      ${source ? `<a class="link" href="${esc(source.url)}" ${external}>看原片 ↗</a>` : ''}
      <a class="link" href="#/memes?q=${encodeURIComponent(w.name)}">去梗墙 →</a></p></details>`
  } else if (kind === 'clip') label = `<a href="${esc(safeUrl(item.url))}" ${external}>${name} ↗</a>`
  const image = kind === 'sticker' || kind === 'gallery'
  const unit = image ? ' 次下载' : ' 赞'
  const save = kind === 'sticker' ? `<a class="rank-save" href="${esc(item.image_url)}" download data-save-sticker="${id}">保存 ↓</a>` : ''
  const thumb = image ? `<button class="work-thumb" data-sm-lb="${id}" aria-label="看大图">
    <img loading="lazy" decoding="async" src="${esc(item.thumb_url || item.preview_url || item.image_url)}" alt="${name}"></button>` : ''
  const credit = kind === 'meme' && !id ? '' : `<small>@${esc(author || '水友投稿')}</small>`
  return `<div class="work-line">${thumb}<div>${label}${credit}</div>
    <div class="work-count"><b>${countLabel(score,unit)}</b>${save}</div></div>`
}

function since(period) {
  if (period === 'all') return 0
  const today = dateKey()
  if (period === 'month') return Date.parse(today.slice(0,8)+'01T00:00:00+08:00')
  const monday = (new Date(today).getUTCDay()+6)%7
  return Date.parse(today+'T00:00:00+08:00') - monday*86400000
}

function listing(lines) {
  if (!lines.length) return ''
  const list = (rows,start) => `<ol class="score-lines" start="${start}">${rows.join('')}</ol>`
  const first = list(lines.slice(0,visibleRows),1)
  if (lines.length <= visibleRows) return first
  return first + `<details class="rank-more" data-rank-detail="more">
    <summary><span>展开剩余 ${lines.length-visibleRows} 条</span><span>收起</span></summary>
    ${list(lines.slice(visibleRows),visibleRows+1)}</details>`
}

function ranked(rows,render) {
  let place = 0
  return listing(rows.map((row,i)=>{
    if (row.score == null) return `<li><i class="place">—</i>${render(row)}</li>`
    const tied = i > 0 && row.score === rows[i-1].score
    if (!tied) place = i + 1
    const badge = tied ? `<i class="place tie" title="并列第 ${place} 名">并列</i>`
      : `<i class="place ${place<=3?'podium':''}">${String(place).padStart(2,'0')}</i>`
    return `<li>${badge}${render(row)}</li>`
  }))
}

// 需接口给数据：只使用站长按账号和隐私设置汇总的结果。脱敏行不关联作品。
function byMember(d,board,kind,items) {
  const rows = board.filter(r=>['public','masked'].includes(r?.visibility) &&
    count(r.score) != null && typeof r.name === 'string' && r.name.trim()).sort((a,b)=>b.score-a.score)
  return ranked(rows,r=>{
    const allowed = r.visibility === 'public' && r.profile_public === true && Array.isArray(r.work_ids)
    const posts = allowed ? items.filter(w=>r.work_ids.includes(w.id)).sort(byTime) : []
    const name = r.visibility === 'masked' ? '匿名水友' : esc(r.name)
    const key = posts.map(w=>w.id).sort().join(',')
    return `<div class="work-line"><div>${posts.length ? `<details data-rank-detail="member:${esc(key)}"><summary>${name} · 看作品</summary>
      ${posts.map(w=>workLine(d,w)).join('')}</details>` : '<strong>'+name+'</strong>'}</div>
      <b class="work-count">${countLabel(r.score,' '+kinds[kind].unit)}</b></div>`
  })
}

const selector = (options,current,attr) => Object.entries(options).map(([value,name]) =>
  `<button type="button" data-${attr}="${value}" aria-pressed="${value === current}">${name}</button>`).join('')

export function ranks(d) {
  const {boards} = d.contributors || {}
  const filter = d.rank
  const available = key => Object.keys(periods).some(p=>Array.isArray(boards?.[p]?.[key]))
  const categories = Object.fromEntries(boardOrder.filter(key=>boardKinds[key].href || available(key)).map(key=>[key,boardKinds[key].name]))
  const kind = Object.hasOwn(categories,filter.kind) ? filter.kind : 'wish'
  const config = boardKinds[kind]
  const isWall = kind === 'wall'
  const hasBoard = !isWall && available(kind)
  const people = hasBoard && (filter.people || !config.href)
  const windows = Object.fromEntries(Object.entries(periods).filter(([p])=>!people || Array.isArray(boards[p]?.[kind])))
  const period = windows[filter.period] ? filter.period : Object.keys(windows).at(-1)
  // 无账号的梗也进作品榜，但不参与个人成绩汇总。
  const worksOnly = workBoard(d,kind,!people)
  const items = isWall ? worksOnly.filter(w=>w.score != null).slice(0,visibleRows)
    : worksOnly.filter(w=>w.time >= since(period))
  const label = isWall ? '按留言累计获赞排名 · 前十' : people ? '按水友统计'
    : (period === 'all' ? '全部作品' : periods[period]+'发布')+' · 按单件作品累计'+(kind === 'sticker' ? '下载量' : '获赞')+'排名'
  const body = people ? byMember(d,boards[period][kind],kind,worksOnly) : ranked(items,w=>workLine(d,w))
  const wait = !d.notesStatus ? '正在翻榜单…' : d.notesStatus === 'error' ? '榜单没刷新成功' : ''
  const line = people ? '还没有水友上榜' : config.empty
  const action = config.href ? `<a class="btn yellow" href="${config.href}">+ ${config.action}</a>` : '<a class="btn yellow" href="#/home">去打卡</a>'
  const enter = !body && line
    ? `<div class="empty-board"><strong>${line}</strong>${action}</div>`
    : `<div class="rank-enter">${action}</div>`
  return `<div class="rank-sheet">
    <aside class="league">
      <div><h2>扎啤帮风云榜</h2><a href="#/me">我的扎啤档案 ${icon('arrow')}</a></div>
      <img src="${displayAsset('trophy.webp')}" width="370" height="365" alt="">
    </aside>
    <section class="scorebook" aria-label="风云榜">
      <div class="rank-controls">${selector(categories,kind,'board')}</div>
      <div class="rank-options">
        ${hasBoard && config.href ? '<div>'+selector({people:'水友榜',works:'作品榜'},people?'people':'works','scope')+'</div>' : ''}
        ${isWall ? '' : '<div>'+selector(windows,period,'period')+'</div>'}
        <button data-action="retry" title="刷新榜单" aria-label="刷新榜单">${icon('refresh')}</button>
      </div>
      <small>${label}</small>
      ${wait ? '<p role="status">'+wait+'</p>' : ''}
      ${body}
      ${wait && !body ? '' : enter}
    </section>
  </div>`
}

export function switchRank(button,d) {
  const {board,period,scope} = button.dataset
  if (board && Object.hasOwn(boardKinds,board)) {
    d.rank.kind = board
    history.replaceState(history.state,'','#/fun?tab=rank&board='+board)
  } else if (period && Object.hasOwn(periods,period)) d.rank.period = period
  else if (scope) d.rank.people = scope === 'people'
  else return false
  const el = document.getElementById('leaderboard')
  el.innerHTML = ranks(d)
  el.querySelector('[data-'+(board ? 'board' : period ? 'period' : 'scope')+'][aria-pressed=true]')?.focus({preventScroll:true})
  return true
}

function myWorks(d,me) {
  // 主站可以先返回打卡累计，再接入账号投稿列表。
  const hasAccountPosts = Array.isArray(me?.posts)
  const selected = d.myPostKind || 'all'
  const types = selected === 'all' ? Object.keys(postKinds).filter(kind=>kind !== 'all') : [selected]
  const ids = new Set(hasAccountPosts ? me.posts : receipts(d.account).posts)
  const posts = types.flatMap(kind=>works(d,kind))
    .filter(w=>ids.has(w.kind+':'+w.id)).sort(byTime)
  const stats = Object.entries(kinds).map(([key,k])=>{
    const visits = key === 'love' || key === 'devil'
    // 本机投稿回执只用于找作品，不能代表账号的完整贡献。
    const score = count(me?.stats?.[key])
    if (visits) return `<div><dt>${k.label}</dt><dd>${countLabel(score)}</dd><small>天</small></div>`

    const amount = count(me?.counts?.[key])
    return `<div><dt>${k.label}</dt><dd>${countLabel(score)}</dd>
      <small>${countLabel(amount,' 条投稿')}</small></div>`
  }).join('')
  const badges = Object.entries(kinds).filter(([key])=>Array.isArray(me?.titles) && me.titles.includes(key))
  const labels = badges.map(([,k])=>`<b>${icon('cup')}${k.name}</b>`).join('')
  let missing = '暂时查不到投稿'
  if (d.notesStatus === 'error') missing = '投稿没刷新出来'
  else if (!d.notesStatus) missing = '正在翻稿子…'
  else if (hasAccountPosts && !ids.size) missing = '还没有收录的投稿，先去补个梗？'
  else if (selected !== 'all') missing = '这类暂时没有可显示的投稿'
  return `<div class="my-totals"><dl>${stats}</dl></div>
    ${labels ? '<div class="rank-titles">'+labels+'</div>' : ''}
    ${title('我的投稿','<button data-action="retry" aria-label="刷新投稿">'+icon('refresh')+'</button>')}
    <div class="my-post-filters" role="group" aria-label="投稿分类">${selector(postKinds,selected,'post-kind')}</div>
    ${posts.length ? listing(posts.map(w=>'<li>'+workLine(d,w)+'</li>')) : '<p>'+missing+'</p>'}`
}

export function switchMyPosts(kind,d,render) {
  if (!d.account || !Object.hasOwn(postKinds,kind)) return
  d.myPostKind = kind
  render()
  document.querySelector('.my-post-filters [aria-pressed=true]')?.focus({preventScroll:true})
}

export function passport(d) {
  const member = d.account
  const stats = checkinState(d)
  const today = stats.picked === 'love' ? '今天暖过了！' : stats.picked === 'devil' ? '今天捅过了！' : '去打卡'
  const login = `<a class="btn yellow" data-login href="https://nncm.top/" ${external}>${standalone ? '去牛牛宇宙登录 ↗' : '水友登录'}</a>`
  const photo = member?.avatar.startsWith('https:') ? member.avatar : base+'mug.svg'
  const status = member ? `<a href="/data#/me">榜单隐私 · ${member.visibility === 'public' ? '公开' : member.visibility === 'masked' ? '脱敏' : '匿名'} ↗</a>`
    : '游客随手打卡，登录才攒次数。'
  // 需接口给数据：仅接受由当前登录会话返回、且账号一致的个人汇总。
  const profile = d.contributors?.me
  const me = member && profile?.member_id === member.id ? profile : null
  const intro = `<section class="pass-strip"><img alt="" referrerpolicy="no-referrer" src="${esc(photo)}">
    <div><h2>${member ? esc(member.name) : '扎啤帮，报到！'}</h2><p>${status}</p></div>
    ${member ? '' : login}</section>`
  const todayCard = `<div class="today-strip"><strong>今日打卡</strong>
    <span>暖一下 <b>${countLabel(stats.love,' 人')}</b></span>
    <span>捅一下 <b>${countLabel(stats.devil,' 人')}</b></span>
    <a href="#/home?to=checkin">${today} →</a></div>`
  return page('我的扎啤档案',intro+todayCard+
    `<div class="pass-links"><a href="#/fun?tab=rank">${icon('cup')} 扎啤帮风云榜</a>
      <a href="#/community">+ 许个愿</a><a href="#/submit?kind=sticker">+ 投表情包</a>
      <a href="#/submit?kind=meme">+ 补个梗</a></div>`+
    (member ? myWorks(d,me) : ''))
}
