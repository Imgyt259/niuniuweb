import { ink, manga, base, displayAsset, esc, icon, external, bili, dateKey, get, save, toast, shareCard, title, random, safeUrl } from './ui.js'
import { checkinState, checkIn, countLabel } from './interactions.js'
import { clipGrid, dice, newestFirst } from './clips.js'

const portraitLabel = '爱上我了吗❤️'

export function live(star) {
  const stats = star.live
  if (!['ON','OFF'].includes(stats?.live_status)) return '<span class="status">虎牙 · 30279668</span>'
  const on = stats.live_status === 'ON'
  const mins = Math.floor(Number(stats.live_seconds) / 60)
  const duration = mins > 0 ? (mins >= 60 ? Math.floor(mins/60) + '小时' : '') + mins % 60 + '分' : ''
  return `<span class="status ${on ? 'on' : ''}"><i></i>${on ? '直播中' : '未开播'}</span>
    ${Number.isFinite(stats.live_seconds) ? '<span>今日直播 ' + (duration || (on ? '刚开播' : '0 分钟')) + '</span>' : ''}
    ${Number.isFinite(stats.chats) ? '<span>弹幕 ' + stats.chats.toLocaleString('zh-CN') + '</span>' : ''}`
}

export function checkin(d) {
  const stats = checkinState(d)
  const {date:today, picked, busy} = stats
  const button = (side, label, line) => `<button data-side="${side}" aria-pressed="${side === picked}" ${picked || busy ? 'disabled' : ''}>
    <i class="face ${side}"></i><span>${label}${side === picked ? '<b aria-hidden="true"> ✓</b>' : ''}<small>${line}</small><em class="tally" aria-live="polite">${countLabel(stats[side],' 人')}</em></span></button>`
  return `<div class="row"><h2>${icon('calendar')}今日打卡</h2>
    <time datetime="${today}">${today.slice(5).replace('-', ' / ')}　${new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',weekday:'long'}).format(new Date())}</time></div>
    <div class="choices">${button('love','暖一下','守护凯文')}${button('devil','捅一下','凯文天天开心')}</div>
    <a class="check-tally" href="#/me">${d.account ? '我的打卡记录' : '游客也能打卡 · 登录后攒次数'} →</a>`
}

let batch = [], day
function sayings(quotes, change = false) {
  if (change || day !== dateKey()) {
    day = dateKey()
    const daily = get('daily')
    const target = Math.min(3, quotes.length)
    const saved = !change && daily?.day === day && Array.isArray(daily.ids) ? daily.ids : []
    const next = [...new Set(saved)].map(id => quotes.find(q => q.bvid === id)).filter(Boolean).slice(0,target)
    while (next.length < target) {
      const remaining = quotes.filter(q => !next.includes(q))
      // Prefer unseen lines when the next batch overlaps the previous one.
      next.push(random(remaining.filter(q => !batch.includes(q))) || random(remaining))
    }
    batch = next
    save('daily', {day, ids:batch.map(q => q.bvid)})
  }
  return `<div class="row"><h2><b aria-hidden="true">“</b>帮主语录</h2>
    <button data-action="swap">${icon('refresh')}换一组</button></div>
    <div class="lines">${batch.map((q,i) => `
      <div class="saying" data-quote="${i}">
        <a href="${bili(q.bvid)}" ${external} title="${esc(q.source + ' · ' + q.scene)}">
          <blockquote>${esc(q.text)}</blockquote><small>${esc(q.scene)} ↗</small>
        </a>
        <button data-action="copy" title="复制语录" aria-label="复制第${i+1}句">${icon('copy')}</button>
        <button data-action="share" title="下载分享图" aria-label="下载第${i+1}句分享图">${icon('share')}</button>
      </div>`).join('')}</div>
    <small class="credit">摘自 B 站切片标题 · 点语录看原片</small>`
}

export function homeAction(el, d) {
  const {action, side} = el.dataset
  const quote = batch[el.closest('[data-quote]')?.dataset.quote]
  if (side) checkIn(d,side,chosen => {
    const panel = document.querySelector('#checkin')
    if (!panel) return
    panel.innerHTML = checkin(d)
    if (chosen && manga) panel.querySelector('[aria-pressed=true]')?.classList.add('just-picked')
  })
  if (action === 'portrait-swap') {
    const photo = el.getAttribute('aria-pressed') !== 'true'
    el.setAttribute('aria-pressed',photo)
    el.querySelector('.flip-label').textContent = photo ? '爱你❤️' : portraitLabel
  }
  if (action === 'swap') document.querySelector('#quotes').innerHTML = sayings(d.quotes,true)
  if (action === 'copy') {
    if (!navigator.clipboard) return toast('请选中语录复制')
    navigator.clipboard.writeText(quote.text).then(() => toast('复制好了！'), () => toast('请选中语录复制'))
  }
  if (action === 'share') shareCard(quote.text, quote.source + ' · ' + bili(quote.bvid)).catch(() => toast('暂时无法生成图片'))
}

export function refreshDay(d) {
  if (document.querySelector('#checkin') && day !== dateKey()) {
    document.querySelector('#checkin').innerHTML = checkin(d)
    document.querySelector('#quotes').innerHTML = sayings(d.quotes)
  }
}

function ticker() {
  const phrases = ['扎啤帮集中！！！','KEVIN KING','凯文天天开心','切片老师上班！','牛牛传媒一哥','扎啤帮报到','帮主又整活了']
  return `<div class="ticker" aria-hidden="true">${Array.from({length:2}, () => '<div>'+phrases.map(p => '<span>'+p+'</span>').join('')+'</div>').join('')}</div>`
}

export function notices(star) {
  const items = (star.notices || []).map(n => `<li>
    <div><b>${esc(n.date)}</b><span>${esc(n.kind)}</span></div>
    <p>${esc(n.text)}</p>
    ${safeUrl(n.link) ? `<a class="link" href="${esc(safeUrl(n.link))}">${esc(n.link_text || '查看')} →</a>` : ''}</li>`)
  return items.length ? `<section class="notices"><h2>直播公告与请假记录</h2><ul>${items.join('')}</ul></section>` : ''
}

export function warm(d) {
  const stories = d.profile.stories.map(item => {
    const clip = d.clips.find(c => c.bvid === item.bvid)
    const cover = safeUrl(clip?.cover_url)
    return `<a class="story" href="${bili(item.bvid)}" ${external}>
      <span class="story-cover">${cover ? `<img loading="lazy" decoding="async" data-src="${esc(cover)}" alt="">` : ''}<i aria-hidden="true">▶</i></span>
      <span><b>${esc(item.speaker)}</b><small>${esc(clip?.duration)}</small>
        <span>${esc(item.title)}</span></span></a>`
  }).join('')
  return title('镜头之外', '<a href="#/wall">给凯文留句话 →</a>') + '<div class="stories">'+ stories + '</div>'
}

export function recommendations(d) {
  const newest = d.clips.filter(c => !c.curated && /扎啤哥|扎啤帮|凯文KING/i.test(c.title)).sort(newestFirst)[0]
  const picks = d.clips.filter(c => c.curated).sort(newestFirst).slice(0,newest ? 3 : 4)
  if (newest) picks.push({...newest,category:'近期更新'})
  return clipGrid(picks.sort(newestFirst),true) + notices(d.star)
}

function shout() {
  if (manga) return `<a class="shout" href="#/community" aria-label="扎啤帮集中！！！">
    <span>扎啤帮<br>集中<em>!!!</em></span></a>`
  if (ink) return '<a class="seal" href="#/community">扎啤帮集中<span>!!!</span></a>'
  return `<a class="bubble" href="#/community">
      <svg viewBox="0 0 200 141" aria-hidden="true"><path d="M178 97Q217 40 154 15C101-6 14 7 6 60S73 135 142 116L181 135 165 105Z" fill="white" stroke="#10131b" stroke-width="4"/></svg>
      <span>扎啤帮<br>集中<em>!!!</em></span>
    </a>`
}

function cameo(d) {
  return `<section class="cameo" data-defer>
    <button type="button" class="flip" data-action="portrait-swap" aria-pressed="false" aria-label="切换自拍原照和漫画分镜">
      <span class="inked"><img data-src="${displayAsset('mint-hand.webp')}" loading="lazy" decoding="async" width="820" height="820" alt="凯文的绿发漫画肖像"></span>
      <img class="photo" data-src="${base}mint-original.jpg" loading="lazy" decoding="async" alt="黑色羽绒服自拍原图">
      <span class="flip-label">${portraitLabel}</span>
    </button>
    <div><h2>${esc(d.profile.cameo)}</h2>
      <a href="#/profile">翻开帮主档案 ${icon('arrow')}</a>
    </div>
  </section>`
}

export function home(d) {
  const masthead = ink ? '<span>凯文</span> <strong>KING</strong>' :
    `<img alt="凯文 KING" src="${manga ? displayAsset('lettering.webp') : base+'title.webp'}" fetchpriority="high">`
  return `<section class="hero">
    <div class="hero-art"></div>
    ${shout()}
    <div class="hero-copy">
      ${ink ? '<div class="serial">HUYA　/　30279668</div>' : ''}
      <h1>${masthead}</h1>
      <p>牛牛传媒一哥 <i>✦</i> 扎啤帮帮主</p>
      <div class="hero-actions">
        <a class="btn yellow" data-huya href="${esc(safeUrl(d.star.huya_url) || 'https://www.huya.com/30279668')}" ${external}>${icon('live')}虎牙直播间${icon('up')}</a>
        ${dice}
      </div>
      <div class="live">${live(d.star)}</div>
    </div>
  </section>${ink || manga ? "" : ticker()}
  <div class="wrap home">
    <div class="daily">
      <section class="panel" id="checkin">${checkin(d)}</section>
      <section class="panel" id="quotes">${sayings(d.quotes)}</section>
    </div>
    ${manga ? cameo(d) : ''}
    ${title('帮主名场面', `<a href="#/clips">全部实录 ${icon('arrow')}</a>`)}
    <div id="recommend">${recommendations(d)}</div>
    <div class="portals" data-defer><a href="#/fun">扎啤制造厂 <span>斗图、考试、查梗</span>${icon('arrow')}</a>
      <a href="#/community">直播许愿池 <span>给帮主找点事</span>${icon('arrow')}</a>
      <a href="#/gallery">水友相册 <span>看看大家的投稿</span>${icon('arrow')}</a></div>
    <section id="stories">${warm(d)}</section>
  </div>`
}
