import { dateKey, get, save, toast } from './ui.js'
import { record } from './member.js'
import { clipKey } from './sources.js'

// Optional fields of /api/cosmos/star/kevin. Never send writes unless the
// server explicitly advertises this contract. No inferred counts from devices.
export function count(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null
}

// 需接口给数据：打卡人数、切片和留言赞数、梗墙与许愿的赞踩数。缺值和 0 分开显示。
export function countLabel(value, unit = '') {
  const n = count(value)
  return n == null ? '[?]' : n + unit
}

const pending = new Set()
const sides = ['love','devil']
export function checkinState(d) {
  const date = dateKey()
  const local = !d.account && get('checkin')
  const stats = d.interactions?.checkin
  const today = stats?.date === date ? stats : null
  const enabled = today?.writable === true
  const side = today?.side ?? (!enabled && local?.date === date ? local.side : '')
  return {
    date, enabled, picked:sides.includes(side) ? side : '', busy:pending.has(date) || !d.notesStatus || d.switching,
    love:count(today?.love), devil:count(today?.devil)
  }
}

export async function post(action, payload) {
  const response = await fetch('/api/cosmos/star/kevin/'+action, {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify(payload), signal:AbortSignal.timeout?.(12000)
  })
  if (!response.ok) throw new Error()
  const data = await response.json()
  if (data.ok !== true) throw new Error()
  return data
}

export async function checkIn(d,side,paint) {
  const {date,picked,busy,enabled} = checkinState(d)
  if (!sides.includes(side) || busy || picked) return
  if (!enabled) {
    if (d.account || d.notesStatus === 'error') return toast('打卡没连上，再试一下')
    if (save('checkin',{date,side})) {
      paint(true)
      toast('今天的选择只记在这台设备上')
    }
    return
  }
  const epoch = d.epoch
  pending.add(date)
  paint(false)
  try {
    const result = await post('checkin',{date,side})
    if (epoch !== d.epoch) return
    if (result.date !== date || dateKey() !== date || !sides.includes(result.side) ||
      count(result.love) == null || count(result.devil) == null) throw new Error()
    d.writeVersion++
    if (d.interactions?.checkin?.date === date) {
      d.interactions.checkin = {date,love:result.love,devil:result.devil,side:result.side,writable:true}
    }
    record(d,epoch,result.side,date)
  } catch { toast('打卡没确认成功，请稍后再试') }
  finally {
    pending.delete(date)
    paint(!!checkinState(d).picked)
  }
}

export function clipStats(c, interactions) {
  const ref = clipKey(c)
  const stat = interactions?.clips?.[ref]
  return {
    ref, likes:count(stat?.likes ?? c.likes), liked:(stat?.liked ?? c.liked) === true,
    writable:!!ref && interactions?.clipLikesWritable === true
  }
}

export function likeButton(clip) {
  const {ref,liked,likes} = clip
  const label = liked ? '已点赞' : '点赞'
  const total = countLabel(likes,' 赞')
  return `<button data-fav="${clip.index}" aria-pressed="${liked}" aria-label="${label}，${total}"
    ${liked || pending.has(ref) ? 'disabled' : ''}><b aria-hidden="true">${liked ? '♥' : '♡'}</b> ${total}</button>`
}

export async function likeClip(d, button, render) {
  const clip = d.clips[button.dataset.fav]
  if (!clip || clip.liked || pending.has(clip.ref)) return
  if (!clip.writable) return toast('暂时还不能点赞')
  const epoch = d.epoch
  const key = clip.ref
  pending.add(key)
  button.disabled = true
  try {
    const result = await post('clip-like',{clip:key})
    if (epoch !== d.epoch) return
    if (result.clip !== key || count(result.likes) == null || result.liked !== true) throw new Error()
    d.writeVersion++
    const stat = {likes:result.likes,liked:true}
    if (d.interactions) {
      d.interactions.clips ??= {}
      d.interactions.clips[key] = stat
    }
    for (const c of d.clips) if (c.ref === key) Object.assign(c,stat)
  } catch {
    button.disabled = false
    toast('点赞没确认成功，请稍后再试')
  } finally {
    pending.delete(key)
    // A filter change may have replaced the original button while the POST ran.
    if (document.querySelector('[data-page=clips]') && (clip.liked || !button.isConnected)) render()
  }
}
