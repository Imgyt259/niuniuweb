'use strict'

const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { Script } = require('node:vm')
const { publicSnapshot, readSnapshot, validate } = require('./snapshot.cjs')

const repo = path.resolve(__dirname, '../../..')
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const site = file => read(path.join(repo, 'stars/liyuxuan', file))
const shared = file => read(path.join(repo, 'public/assets', 'star-modules.' + file))
const source = file => read(path.join(__dirname, 'src', file))
const types = {
  '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.woff2': 'font/woff2'
}

function inlineAsset(_, file) {
  const type = types[path.extname(file)]
  if (!type) throw Error('未识别的本地素材 ' + file)
  const bytes = fs.readFileSync(path.join(repo, 'stars/liyuxuan/assets', file))
  return 'data:' + type + ';base64,' + bytes.toString('base64')
}

function inlineScript(js) {
  new Script(js) // Syntax check only.
  return '<script>\n' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>'
}

// The fork contains a local design prototype. Adapt the existing controller in
// memory so the live page, shared scripts and production endpoints stay untouched.
function controller() {
  let app = site('app.js')
  function replace(before, after) {
    if (!app.includes(before)) throw Error('需要重新核对 app.js 的接入点 ' + before)
    app = app.replace(before, () => after)
  }
  function section(from, to, change) {
    const start = app.indexOf(from)
    const end = app.indexOf(to, start + from.length)
    if (start < 0 || end < 0) throw Error('找不到 app.js 段落 ' + from)
    app = app.slice(0, start) + change(app.slice(start, end)) + app.slice(end)
  }

  section('function startReflectionCarousel', 'function bindRotationControls', s => s
    .replace("if (state.route !== 'home') return;", '')
    .replaceAll(" && state.route === 'home'", '')
    .replaceAll(" || state.route !== 'home'", '')
    .replace("state.route === 'home' && state.data", 'state.data'))
  replace('    stopReflectionCarousel();\n    syncNav();',
    '    const carried=photoTowHost?.isConnected ? photoTowHost : null;\n    syncNav();')
  section("    if (state.route === 'home') html = renderHome(d);", '    syncPlayer(false);',
    () => source('render.js'))
  section('  state.route = parseRoute(); state.data = normalizeData(fallbackData());',
    '  document.fonts &&', () => [
      '  state.route = parseRoute(); state.data=normalizeData(window.__STAR); state.realLoaded=true; render();',
      '  checkMemeAccess();', ''
    ].join('\n'))
  const pages = ['base', 'clips', 'gallery', 'wall', 'music', 'submit']
  replace('  function render() {', pages.map(n => source(n + '.js')).join('\n') + '\n  function render() {')
  replace('    lightboxDialog.showModal();', source('original.js') + '\n    lightboxDialog.showModal();')
  replace("var avatarUrl = '/stars/liyuxuan/assets/liyuxuan-avatar.jpg';",
    "var avatarUrl = document.querySelector('.ly-brand-mark img').src;")
  replace("window.scrollTo({ top: 0, behavior: 'instant' });",
    "window.scrollTo({ top: 0, behavior: 'instant' }); aResume();")
  replace('state.route = parseRoute(); checkMemeAccess(); render();',
    'aRemember(); state.route = parseRoute(); checkMemeAccess(); render();')
  replace('    playerEl.hidden = false;', '    playerEl.hidden = !activeSong() && state.route !== "home";')
  return app
}

function build(data) {
  const css = [shared('css'), site('style.css'), ...['surface', 'extra', 'mobile'].map(n => source(n + '.css'))]
  const template = site('index.html')
    .replace(/<link rel="stylesheet".*?>\n/g, '')
    .replace(/<script defer src=.*?<\/script>\n/g, '')
    .replace('鲤鱼炫 · 蓝色鱼塘', '鲤鱼炫 · 夜游鱼塘 A · 本地交互预览')
    .replace('href="/"', 'href="https://nncm.top/" target="_blank" rel="noopener"')
    .replace('href="/data#', 'target="_blank" rel="noopener" href="https://nncm.top/data#')
    .replace('LIYUXUAN / POND LETTERS', '鲤鱼炫 · 方案 A · 本地预览')
    .replace('</head>', () => '<style>' + css.join('\n') + '</style>\n</head>')
    .replace(/\/stars\/liyuxuan\/assets\/([\w.-]+)(?:\?v=__V_CSS__)?/g, inlineAsset)
    .replace('</head>', () => '<!--\n' + site('assets/zcool-xiaowei-OFL.txt') + '\n-->\n</head>')
  const prelude = 'window.__STAR=' + JSON.stringify(validate(data)).replaceAll('<', '\\u003c') +
    ';\n' + source('offline.js')
  const scripts = [prelude, shared('js'), ...['weather.js', 'habitat.js', 'pond.js'].map(site), controller()]
  return template.replace('</body>', () => scripts.map(inlineScript).join('\n') + '\n</body>')
}

async function main() {
  const [input, extra] = process.argv.slice(2)
  if (extra) throw Error('用法：node docs/liyuxuan/pond-a/build.cjs [pond-A.html]')
  const data = input ? validate(readSnapshot(input)) : await publicSnapshot()
  const html = build(data)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'liyuxuan-pond-a-'))
  const file = path.join(dir, 'pond-A.html')
  fs.writeFileSync(file, html, { flag: 'wx' })
  console.log('鲤鱼炫 · A 版预览 · ' + data.clips.length + ' 条切片')
  console.log(file)
}

module.exports = { build }
if (require.main === module) main().catch(err => {
  console.error('生成失败', err.message)
  process.exitCode = 1
})
