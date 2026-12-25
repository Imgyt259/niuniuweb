import { get, save, safeUrl, standalone, siteLink, toast } from './ui.js'

const validId = id => Number.isSafeInteger(id) && id > 0

// 主站负责凭据、注册和退出。这里只保留显示档案所需的信息。
export function members(d,changed) {
  const link = document.getElementById('myPage')
  const fallback = link.querySelector('svg')
  const avatar = new Image()
  avatar.alt = ''
  avatar.referrerPolicy = 'no-referrer'
  avatar.onerror = () => avatar.replaceWith(fallback)
  function update(state) {
    const m = state.logged_in && state.member
    const account = validId(m?.id) ? {
      id:m.id, name:String(m.huya_nick || m.display_name || m.username || '水友'),
      avatar:safeUrl(m.huya_avatar), bound:!!m.bound, visibility:m.leaderboard_visibility
    } : null
    const switched = account?.id !== d.account?.id
    d.account = account
    if (account?.avatar.startsWith('https:')) {
      avatar.src = account.avatar
      fallback.replaceWith(avatar)
    } else avatar.replaceWith(fallback)
    link.classList.toggle('signed', !!account)
    updateSignature(account,switched)
    changed(switched)
  }
  if (standalone) {
    for (const a of document.querySelectorAll('a[href="/"],a[href="/admin"],a[data-room]')) {
      a.href = siteLink(a.getAttribute('href'))
    }
    return
  }
  import('/assets/member-ui.js').then(() => {
    window.NNMemberUI.init({ mount:'#memberNavSlot', onAuthChange:update })
    document.addEventListener('visibilitychange',() => {
      if (!document.hidden) (window.NNMemberUI.ready ? window.NNMemberUI.ready() : window.NNMemberUI.refresh())
    })
  }).catch(() => { /* 公共登录组件不可用时保留到主页的入口。 */ })
}

export function login(event) {
  if (!event.target.closest('[data-login]') || !window.NNMemberUI) return
  event.preventDefault()
  window.NNMemberUI.openModal('login')
}

// 只有虎牙已绑定的署名由服务端固定。普通账号保留匿名投稿的选择。
export function updateSignature(account,switched=false) {
  const input = document.querySelector('#view input:is([name=nick],[name=author_nick])')
  if (!input) return
  if (switched && input.dataset.owner) input.value = input.defaultValue = ''
  input.readOnly = !!account?.bound
  if (account) {
    const suggest = account.bound || account.visibility === 'public'
    if (account.bound || (!input.value && suggest)) input.value = input.defaultValue = account.name.slice(0,24)
    input.dataset.owner = 'member'
  } else delete input.dataset.owner
}

// 只保存已登录用户在本机收到的投稿编号和打卡日期，不保存昵称、正文、图片或凭据。
// 游客不建档，登录后也不根据昵称、署名或先前的浏览器记录认领旧稿。
const receiptKey = id => 'receipts:' + id
export function receipts(account) {
  const book = account && get(receiptKey(account.id))
  return {
    posts:Array.isArray(book?.posts) ? book.posts.filter(k => typeof k === 'string') : [],
    days:book?.days && typeof book.days === 'object' ? book.days : {}
  }
}

export async function record(d,epoch,kind,id) {
  const account = d.account
  if (!account || d.epoch !== epoch) return
  // POST 不返回账号 ID。会话过期或在别的标签切换时不要错误归档。
  try {
    let state = null
    const memberUI = window.NNMemberUI
    if (memberUI && typeof memberUI.ready === 'function') {
      state = await memberUI.ready()
      if (!state || state.ok === false || d.epoch !== epoch) return
    } else if (memberUI && typeof memberUI.getState === 'function' && memberUI.getState().loaded) {
      state = memberUI.getState()
      if (!state || state.ok === false || d.epoch !== epoch) return
    } else {
      const res = await fetch('/api/member/me',{cache:'no-store',signal:AbortSignal.timeout?.(8000)})
      if (!res.ok || d.epoch !== epoch) return
      state = await res.json()
    }
    if (d.epoch !== epoch) return
    if (!state.logged_in || state.member?.id !== account.id) {
      window.NNMemberUI?.refresh()
      return
    }
    const book = receipts(account)
    if (kind === 'love' || kind === 'devil') book.days[id] = kind
    else if (validId(id)) {
      const key = kind + ':' + id
      book.posts = [key,...book.posts.filter(k => k !== key)].slice(0,500)
    } else return
    if (save(receiptKey(account.id),book)) d.onReceipt()
  } catch { /* 发布结果不依赖浏览器回执。 */ }
}

export function allowWrite() {
  if (!standalone) return true
  toast('去牛牛宇宙的凯文主页参与吧')
  const link = document.createElement('a')
  link.href = siteLink('/star/kevin') + location.hash
  link.textContent = '前往 →'
  document.querySelector('#toast').append(link)
  return false
}
