'use strict'

const assert = require('node:assert/strict')
const test = require('node:test')
const { allClips, publicSnapshot, validate } = require('./snapshot.cjs')
const { build } = require('./build.cjs')

const clip = id => ({ id, star_slug: 'liyuxuan', url: 'https://example.org/' + id })
const batch = (items, page = 1, total = items.length, has_more = false) =>
  ({ items, page, total, has_more })

test('the listing continues past the 200-item detail limit', async () => {
  const rows = Array.from({ length: 216 }, (_, i) => clip(i + 1))
  const data = await publicSnapshot(async route => {
    if (route === '/api/cosmos/star/liyuxuan') return {
      star: { slug: 'liyuxuan' }, notes: [{ id: 1 }], clips: rows.slice(0, 200),
      wallpapers: [], stickers: [], fanart: [], memes: []
    }
    const url = new URL(route, 'https://example.org')
    assert.equal(url.searchParams.get('star'), 'liyuxuan')
    const page = Number(url.searchParams.get('page'))
    return batch(rows.slice((page - 1) * 48, page * 48), page, rows.length, page < 5)
  })
  assert.deepEqual(data.clips.map(x => x.id), rows.map(x => x.id))
})

test('reject duplicate, incomplete or unrelated results', async () => {
  await assert.rejects(allClips(async () => batch([clip(1), clip(1)])))
  await assert.rejects(allClips(async () => batch([clip(1)], 1, 2)))
  await assert.rejects(allClips(async () => batch([{ ...clip(1), star_slug: 'other' }])))
  assert.throws(() => validate({ star: { slug: 'other' } }))
})

test('build a guest preview with the shared pond and six subpages', () => {
  const html = build({
    star: { slug: 'liyuxuan' }, notes: [{ id: 1, content: '</script><p>Sample</p>' }],
    wallpapers: [], stickers: [], fanart: [], memes: [], clips: [clip(2)]
  })
  assert.equal(html.split('id="lyPondCanvas"').length, 2)
  assert(!html.includes('</script><p>Sample</p>'))
  assert(!html.includes('<script defer src='))
  for (const name of ['aProfile', 'aClips', 'aGallery', 'aWall', 'aMusic', 'aSubmit']) {
    assert(html.includes('function ' + name + '('))
  }
})
