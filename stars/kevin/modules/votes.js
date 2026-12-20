import { count, countLabel, post } from './interactions.js'
import { esc, get, save, icon, toast } from './ui.js'

const pending = new Set()
const sides = ['up','down']

function canWrite(d,key) {
  const flag = key.startsWith('wish:') ? 'wishVotesWritable' : 'memeVotesWritable'
  return d.interactions?.[flag] === true
}

// Store choices separately from public totals. A local vote is never replayed
// against the server when a write endpoint becomes available.
let choices
export function reloadVotes() {
  const votes = get('votes')
  choices = votes && typeof votes === 'object' && !Array.isArray(votes) ? votes : {}
}
reloadVotes()

function storeChoice(key,side) {
  reloadVotes()
  const votes = {...choices}
  if (side) votes[key] = side
  else delete votes[key]
  if (!save('votes',votes)) return false
  choices = votes
  return true
}

export function rating(d,key,item,legacy) {
  const stat = d.interactions?.votes?.[key] || item
  const writable = canWrite(d,key)
  const note = !writable && legacy
  const choice = note?.liked ? 'up' : (!writable && !d.account && choices[key]) || stat.vote
  return {
    key, likes:count(note ? item.likes : stat.likes), dislikes:count(stat.dislikes),
    choice, note, busy:pending.has(key) || note?.busy
  }
}

// 梗墙和作品榜使用同一份条目、出处和投票键。
export function memeEntries(d) {
  const list = [
    ...d.memes.map(m => ({...m,votes:rating(d,'meme:'+m.id,m)})),
    ...d.terms.map(m => ({...m,votes:rating(d,'term:'+(m.voteId || m.bvid || m.term),m)}))
  ]
  const known = new Set(list.map(m=>m.term))
  for (const q of d.quotes) {
    if (known.has(q.text)) continue
    known.add(q.text)
    list.push({term:q.text,category:'切片标题',meaning:q.scene+' · '+q.source,bvid:q.bvid,
      votes:rating(d,'quote:'+(q.voteId || q.bvid || q.text),q)})
  }
  return list
}

export function voteButtons({key,likes,dislikes,choice,note,busy}) {
  const button = (side,label,total) => {
    const oldLike = side === 'up' && note
    const pressed = choice === side
    const attr = oldLike ? 'data-note="'+note.id+'"' : 'data-vote="'+side+'"'
    const locked = note && choice === 'up'
    return `<button type="button" class="vote-${side}" ${attr} ${busy || locked ? 'disabled' : ''}
      aria-pressed="${pressed}" aria-label="${label}，${countLabel(total,' 人次')}">
      ${icon('thumb')}${label} <b>${countLabel(total)}</b></button>`
  }
  return `<div class="votes" data-vote-key="${esc(key)}">
    ${button('up','赞',likes)}${button('down','踩',dislikes)}
  </div>`
}

export async function castVote(button,d,refresh) {
  const group = button.closest('[data-vote-key]')
  const key = group?.dataset.voteKey
  const side = button.dataset.vote
  if (!key || !sides.includes(side) || button.disabled || pending.has(key)) return
  const vote = button.getAttribute('aria-pressed') === 'true' ? null : side
  if (!d.notesStatus || d.switching) return toast('正在更新票数，稍等一下')
  if (!canWrite(d,key)) {
    if (d.account) return toast('暂时还不能投票')
    if (storeChoice(key,vote)) {
      toast(vote ? '已记在本机，不计入全站票数' : '已取消本机选择')
      refresh()
    }
    return
  }
  const epoch = d.epoch
  pending.add(key)
  for (const btn of group.querySelectorAll('button')) btn.disabled = true
  try {
    const result = await post('vote',{key,vote})
    if (epoch !== d.epoch) return
    if (result.key !== key || result.vote !== vote || count(result.likes) == null ||
      count(result.dislikes) == null) throw new Error()
    d.writeVersion++
    if (d.interactions) {
      d.interactions.votes ??= {}
      d.interactions.votes[key] = {likes:result.likes,dislikes:result.dislikes,vote}
    }
  } catch { toast('投票没成功，请稍后再试') }
  finally {
    pending.delete(key)
    refresh()
  }
}
