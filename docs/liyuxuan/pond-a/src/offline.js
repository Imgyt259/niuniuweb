if (!location.hash) history.replaceState(null, '', '#/clips')

// Local guest preview only. Deny site writes and account or location lookups.
window.fetch = async (input, opts = {}) => {
  const guest = (!opts.method || opts.method === 'GET') &&
    String(input) === '/api/member/liyuxuan-weather-consent'
  return Response.json(guest ? { enabled: false, memberId: null } :
    { logged_in: false, error: '本地预览不会向站点写入内容。' }, { status: guest ? 200 : 401 })
}

for (const key of ['cover_url', 'cover_preview_url', 'cover_thumb_url', 'default_cover_url']) {
  window.__STAR.star[key] = document.querySelector('.ly-brand-mark img').src
}

function pictureURL(value) {
  if (!value) return ''
  if (value.startsWith('https://nncm.top/uploads/')) return value
  if (!/^data:image\/(?:webp|jpeg|png|gif);base64,/.test(value)) return ''
  const [type, bytes] = value.split(',')
  return URL.createObjectURL(new Blob([Uint8Array.from(atob(bytes), c => c.charCodeAt(0))],
    { type: type.slice(5, -7) }))
}
for (const c of window.__STAR.clips) c.pic = pictureURL(c.pic)
for (const p of [...window.__STAR.wallpapers, ...window.__STAR.stickers, ...window.__STAR.fanart]) {
  if (p.originalSticker) p.image_url = pictureURL(p.originalSticker)
  p.preview_url = pictureURL(p.preview_url)
  p.thumb_url = p.preview_url.startsWith('blob:') ? p.preview_url : pictureURL(p.thumb_url)
}
