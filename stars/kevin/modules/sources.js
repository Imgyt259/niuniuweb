import { bili, esc, external, safeUrl } from './ui.js'

const bv = /^BV[a-zA-Z0-9]{10}$/
const siteId = /^#[1-9]\d{0,15}$/

function videoId(value) {
  if (bv.test(value)) return value
  if (!/^https?:\/\//i.test(value)) return ''
  try {
    const url = new URL(value)
    if (/^(?:[\w-]+\.)*bilibili\.com$/.test(url.hostname))
      return url.pathname.match(/^\/video\/(BV[a-zA-Z0-9]{10})(?:\/|$)/)?.[1] || ''
  } catch { /* Unrecognised text is never turned into a link. */ }
  return ''
}

export function clipKey(c) {
  if (bv.test(c.bvid)) return c.bvid
  return videoId(c.url) || (Number.isSafeInteger(c.id) && c.id > 0 ? '#' + c.id : '')
}

// Only direct Bilibili references and clips in the site's public feed are linked.
export function resolveSource(input, clips) {
  const text = String(input || '').trim()
  if (!text) return null
  const id = videoId(text)
  const url = /^https?:\/\//i.test(text) ? safeUrl(text) : ''
  const clip = id ? clips.find(c => c.bvid === id) :
    clips.find(c => (siteId.test(text) && '#'+c.id === text) || (url && c.url === url))
  if (id) return {key:id, url:bili(id), title:clip?.title}
  if (clip && clipKey(clip)) return {key:clipKey(clip), url:clip.url, title:clip.title}
  return null
}

// The existing, moderated meme API has no separate source field and disallows
// external URLs. Keep the public identifier in the human-readable explanation.
const marker = /\s*【出处：(BV[a-zA-Z0-9]{10}|#[1-9]\d{0,15})】\s*$/
export function termDetails(m, clips) {
  const text = String(m.meaning || '')
  const ref = text.match(marker)?.[1]
  const legacy = text.match(/^出处\s+(https?:\/\/\S+)\s*/)?.[1]
  const id = m.bvid || ref || legacy || text.match(/\bBV[a-zA-Z0-9]{10}\b/)?.[0]
  const source = resolveSource(id, clips)
  const meaning = !source ? text : ref ? text.replace(marker,'') : legacy ? text.slice(text.indexOf(legacy)+legacy.length).trim() : text
  return {source,meaning}
}

export function sourceField(form, origin, d) {
  const meaning = form.elements.meaning
  const field = document.createElement('div')
  field.className = 'sm-field'
  field.innerHTML = `<label for="clipSource">原片出处（选填）</label>
    <input class="sm-inp" id="clipSource" maxlength="800" placeholder="贴 B 站视频链接、BV 号或站内已收录的切片链接">
    <small aria-live="polite"></small>`
  meaning.parentElement.before(field)
  const input = field.querySelector('input')
  const caption = field.querySelector('small')
  const limit = meaning.maxLength
  input.value = resolveSource(origin,d.clips)?.key || (siteId.test(origin) ? origin : '')
  let tag = ''
  function update() {
    const ref = resolveSource(input.value,d.clips)
    tag = ref ? '【出处：' + ref.key + '】' : ''
    input.setCustomValidity(!ref && input.value.trim() ? '请填 BV 号、B 站视频链接或已收录的切片链接' : '')
    caption.innerHTML = ref ? `<a class="link" href="${esc(ref.url)}" ${external}>${esc(ref.title || ref.key)} ↗</a>` : ''
    meaning.maxLength = limit - tag.length
    meaning.setCustomValidity(meaning.value.length > meaning.maxLength ? '关联原片后，解释最多写 ' + meaning.maxLength + ' 个字' :
      meaning.value && !meaning.value.trim() ? '说说这个梗是怎么来的吧' : '')
  }
  input.addEventListener('input',update)
  meaning.addEventListener('input',update)
  form.addEventListener('submit',e => {
    update()
    if (!form.reportValidity()) {
      e.preventDefault()
      e.stopPropagation()
    }
  })
  form.addEventListener('formdata',e => {
    if (tag) e.formData.set('meaning',meaning.value.trim() + tag)
  })
  form.addEventListener('reset',() => queueMicrotask(update))
  update()
  return update
}
