import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
const read = p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const app=read('stars/xiaowei/app.js'), frame=read('public/xiaowei-frame.html');
test('cover paths only use same-origin cache; reject untrusted hosts and credentials',()=>{
  const code=app.slice(app.indexOf('  const coverHosts='),app.indexOf('  function cover(v)'));
  const {coverPath}=vm.runInNewContext(code+'\n({coverPath})',{URL,location:{origin:'https://preview.example'}});
  assert.equal(coverPath('https://i1.hdslb.com/a.jpg'),'/api/bili-cover?url=https%3A%2F%2Fi1.hdslb.com%2Fa.jpg');
  assert.equal(coverPath('/uploads/wall.jpg'),'/uploads/wall.jpg');
  assert.equal(coverPath('https://i1.hdslb.com.evil.test/a.jpg'),'');
  assert.equal(coverPath('/api/bili-cover?url=https://evil.test/x'),'');
  assert.equal(coverPath('https://user:password@i1.hdslb.com/a.jpg'),'');
});
test('all four modes preserve the allowlisted frame URL; changed resources carry content hashes',()=>{
  assert.match(app,/legacy\/index\.html\?mode='\+mode\+'&v=20261221-xw5/);
  assert.match(read('server.mjs'),/xwFramePath \+ '\?mode=' \+ mode \+ '&v=20261221-xw5'/);
  assert.match(read('dev-preview.mjs'),/mode=\(cards\|cheer\|club\|wall\)&v=20261221-xw5/);
  for(const rel of ['stars/xiaowei/theme.js','stars/xiaowei/theme.css','stars/xiaowei/source-content.js','stars/xiaowei/photo-quality.js','stars/xiaowei/legacy/app.js','stars/xiaowei/legacy/universe.js','stars/xiaowei/legacy/universe.css','stars/xiaowei/legacy/embed.css','stars/xiaowei/legacy/embed.js','stars/xiaowei/legacy/cozy-home.css','stars/xiaowei/legacy/cozy-home.js']){
    const hash=crypto.createHash('sha256').update(read(rel).replace(/\r\n/g, '\n')).digest('hex').slice(0,12);
    assert.ok(frame.includes('/'+rel+'?v='+hash),rel);
  }
  assert.doesNotMatch(frame,/legacy\/source-content\.js/);
  assert.doesNotMatch(app,/rel='prefetch'/);
});
test('clock/scene intervals are visibility protected; only actual clock modes use 1s timer',()=>{
 const a=read('stars/xiaowei/legacy/app.js');
 assert.match(a,/\['cards', 'club'\]\.includes\(clockMode\)/);
 assert.match(a,/setInterval\(\(\) => \{ if \(!document.hidden\) clock\(\); \}, 1000\)/);
 assert.match(a,/const syncScene = \(\) => \{\s*if \(document.hidden\) return/);
 assert.match(a,/visibilitychange', syncScene/);
});
test('note decorations escape authors and reject unverified or invalid cosmetics',()=>{
 const src=read('stars/xiaowei/legacy/universe.js');
 const code=src.slice(src.indexOf('  function noteAuthor('),src.indexOf('  function notes(items)'));
 const esc=v=>String(v).replaceAll('<','&lt;').replaceAll('>','&gt;');
 const render=vm.runInNewContext(code+'\nnoteAuthor',{esc});
 const n={nick:'<牛>',member_verified:1,cosmetics:[{category:'frame',item_id:'frame-bull-crown'},{category:'nickname',item_id:'nick-aurora'}]};
 assert.match(render(n),/xw-frame-bull-crown/);assert.match(render(n),/xw-nick-aurora/);assert.doesNotMatch(render(n),/<牛>/);
 assert.doesNotMatch(render({...n,member_verified:0}),/xw-frame|xw-nick/);
 assert.doesNotMatch(render({...n,cosmetics:[{category:'frame',item_id:'evil"'}]}),/evil/);
});
test('unified theme supports auto/light/dark cycle, frame sync, and avoids --xw-ink collision',()=>{
 const html=read('stars/xiaowei/index.html');
 const css=read('stars/xiaowei/theme.css');
 assert.match(html,/theme\.js\?v=__V_JS__/);
 assert.match(html,/theme\.css\?v=__V_CSS__/);
 assert.match(html,/id="themeToggle"/);
 assert.match(css,/prefers-color-scheme:\s*dark/);
 assert.match(css,/:root\[data-theme="dark"\]/);
 assert.doesNotMatch(css,/--xw-ink\s*:/);

 const store=new Map();
 const listeners={};
 const docEl={dataset:{},style:{}};
 const meta={name:'theme-color',content:''};
 const win={
   location:{origin:'https://preview.example'},
   parent:null,
   matchMedia:()=>({matches:false,addEventListener(){}}),
   localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
   addEventListener:(t,fn)=>{(listeners[t] ||= []).push(fn)},
   dispatchEvent:()=>{},
   CustomEvent:class{constructor(type,init){this.type=type;this.detail=init?.detail;}},
 };
 win.parent=win;
 const sandbox={
   window:win,
   localStorage:win.localStorage,
   location:win.location,
   CustomEvent:win.CustomEvent,
   document:{documentElement:docEl,body:{classList:{contains:()=>false}},head:{append(){}},querySelector:s=>s.includes('theme-color')?meta:null,querySelectorAll:()=>[]},
 };
 vm.runInNewContext(read('stars/xiaowei/theme.js'),sandbox);
 const api=win.XiaoweiTheme;
 assert.equal(api.getPref(),'auto');
 assert.equal(api.getResolved(),'light');
 assert.equal(docEl.dataset.theme,'light');

 // First cycle from auto (light system) switches immediately to dark, then light, then auto.
 assert.deepEqual({...api.cycle()},{pref:'dark',resolved:'dark'});
 assert.equal(store.get('xw.theme'),'dark');
 assert.equal(meta.content,'#120f13');
 assert.deepEqual({...api.cycle()},{pref:'light',resolved:'light'});
 assert.equal(store.get('xw.theme'),'light');
 assert.deepEqual({...api.cycle()},{pref:'auto',resolved:'light'});
 assert.equal(store.has('xw.theme'),false);

 // Reject cross-origin theme messages; accept same-origin messages.
 for(const fn of listeners.message||[]){
   fn({origin:'https://evil.example',data:{type:'xiaowei:theme',pref:'dark'}});
 }
 assert.equal(docEl.dataset.theme,'light');
 for(const fn of listeners.message||[]){
   fn({origin:'https://preview.example',data:{type:'xiaowei:theme',pref:'dark'}});
 }
 assert.equal(docEl.dataset.theme,'dark');
 assert.equal(store.has('xw.theme'),false);
});
test('lossless image loading avoids upscaled 1440w hero copies, GPU readback, and per-frame shadowBlur',()=>{
 const html=read('stars/xiaowei/index.html');
 const pq=read('stars/xiaowei/photo-quality.js');
 const css=read('stars/xiaowei/style.css');
 const legacyApp=read('stars/xiaowei/legacy/app.js');
 const legacyUni=read('stars/xiaowei/legacy/universe.js');
 assert.doesNotMatch(html,/-1440\.webp/);
 assert.doesNotMatch(pq,/-1440\.webp/);
 assert.match(pq,/\(!known\.has\(img\)&&!photo\(img\.getAttribute\('src'\)\)\)/);
 assert.match(pq,/clearTimeout\(resizeTimer\)/);
 assert.doesNotMatch(app,/getImageData\(/);
 assert.match(app,/thumb_url/);
 assert.match(app,/preview_url/);
 assert.match(app,/cover_thumb_url/);
 assert.doesNotMatch(css,/filter:brightness\(\.78\)/);
 assert.doesNotMatch(legacyApp,/pen\.shadowBlur/);
 assert.match(legacyUni,/thumb_url/);

 // Execute photo-quality hero/apply against real manifest to verify zero upscaling and full original availability.
 const win={location:{href:'https://preview.example/star/xiaowei',origin:'https://preview.example'},navigator:{},addEventListener(){}};
 const doc={readyState:'loading',addEventListener(){}};
 const sandbox={window:win,document:doc,location:win.location,navigator:win.navigator,URL,addEventListener(){},requestAnimationFrame:()=>{}};
 vm.runInNewContext(read('stars/xiaowei/photo-manifest.js'),sandbox);
 vm.runInNewContext(pq,sandbox);
 const api=win.XiaoweiPhotoQuality;
 const mkImg=(src='')=>{
   const attrs=new Map(src?[['src',src]]:[]);
   return {
     attrs,
     getAttribute:k=>attrs.get(k)??null,
     setAttribute:(k,v)=>attrs.set(k,String(v)),
     removeAttribute:k=>attrs.delete(k),
     hasAttribute:k=>attrs.has(k),
     closest:()=>null,
     get src(){return attrs.get('src')||'';},
     set src(v){attrs.set('src',String(v));},
     get srcset(){return attrs.get('srcset')||'';},
     set srcset(v){attrs.set('srcset',String(v));},
     get sizes(){return attrs.get('sizes')||'';},
     set sizes(v){attrs.set('sizes',String(v));},
   };
 };
 const heroWide=mkImg();
 api.hero(heroWide,'/stars/xiaowei/assets/frame-5.webp','52vw');
 assert.match(heroWide.srcset,/frame-5\.webp-960\.webp 960w/);
 assert.match(heroWide.srcset,/\/stars\/xiaowei\/assets\/frame-5\.webp 1156w/);
 assert.doesNotMatch(heroWide.srcset,/-1440\.webp/);
 const heroNarrowOrig=mkImg();
 api.hero(heroNarrowOrig,'/stars/xiaowei/assets/look-12.webp','35vw');
 assert.doesNotMatch(heroNarrowOrig.srcset,/-960\.webp|-1440\.webp/);
 assert.match(heroNarrowOrig.srcset,/\/stars\/xiaowei\/assets\/look-12\.webp 924w/);
 const cardImg=mkImg('/stars/xiaowei/assets/profile.webp');
 api.apply(cardImg);
 assert.match(cardImg.srcset,/profile\.webp-480\.webp 480w/);
 assert.match(cardImg.srcset,/\/stars\/xiaowei\/assets\/profile\.webp 1156w/);
 const hdImg=mkImg('/stars/xiaowei/assets/profile.webp');
 api.apply(hdImg,null,{hd:true});
 assert.equal(hdImg.srcset,'/stars/xiaowei/assets/profile.webp 1156w');
});
test('black-box QA fixes: XHS SVG icon, unified header/mobile layout, menu scroll lock, cheer contrast, and voice landmark',()=>{
 const html=read('stars/xiaowei/index.html');
 const css=read('stars/xiaowei/style.css');
 const menuCss=read('stars/xiaowei/fusion-menu.css');
 const embedCss=read('stars/xiaowei/legacy/embed.css');
 const voiceJs=read('stars/xiaowei/voice/module.js');
 assert.match(html,/aria-label="小红书">\s*<svg viewBox="0 0 24 24"/);
 assert.match(css,/html:has\(body\.opened\),html:has\(dialog\[open\]\)/);
 assert.match(css,/body:not\(\.home\):not\(\.fusion-cheer\)\.opened header/);
 assert.match(menuCss,/body\.fusion-cheer\.opened header\{color:#fff/);
 assert.match(menuCss,/body:not\(\.home\) header\{height:64px/);
 assert.match(menuCss,/#viewer img\{width:auto;height:auto;max-width:82vw;max-height:82dvh/);
 assert.match(embedCss,/html\[data-embed="cards"\] #collector \.stack \.backside strong/);
 assert.doesNotMatch(voiceJs,/createElement\('main'\)/);
});
test('club checkin "去抽小卡" navigates parent shell to #/cards in non-cards embed modes',()=>{
 const legacyApp=read('stars/xiaowei/legacy/app.js');
 assert.match(legacyApp,/embedMode\s*&&\s*embedMode\s*!==\s*'cards'\s*&&\s*parent\s*!==\s*window/);
 assert.match(legacyApp,/parent\.postMessage\(\s*\{\s*type:\s*'xiaowei:navigate',\s*route:\s*'cards'\s*\}\s*,\s*location\.origin\s*\)/);
});
test('dynamic wrapping containers reserve fixed heights to prevent layout bounce',()=>{
 const styleCss=read('stars/xiaowei/style.css');
 const menuCss=read('stars/xiaowei/fusion-menu.css');
 const cozyCss=read('stars/xiaowei/legacy/cozy-home.css');
 const embedCss=read('stars/xiaowei/legacy/embed.css');
 const voiceCss=read('stars/xiaowei/voice/style.css');
 // Clips title & meta fixed height + media 16/9 lock
 assert.match(menuCss,/\.video-title\{[^}]*height:/);
 assert.match(menuCss,/\.video-title h2\{[^}]*-webkit-line-clamp:\s*2/);
 assert.match(styleCss,/\.media\{[^}]*aspect-ratio:\s*16\s*\/\s*9/);
 // Cozy milk room message 2-line min-height
 assert.match(cozyCss,/#cozy-message[^{]*\{[^}]*min-height:\s*3em/);
 // Embedded milk modal, passport clock, card binder/forge fixed heights
 assert.match(embedCss,/#content10\s+#take10\[hidden\]\{[^}]*visibility:\s*hidden/);
 assert.match(embedCss,/#rule10\{[^}]*min-height:/);
 assert.match(embedCss,/#club\s+#clock[^{]*\{[^}]*white-space:\s*nowrap/);
 assert.match(embedCss,/#recipe13[^{]*\{[^}]*min-height:/);
 // Voice workshop dynamic status & dog-screen anti-bounce locks
 assert.match(voiceCss,/\.dog-screen\{[^}]*min-height:\s*112px/);
 assert.match(voiceCss,/#fxStatus[^{]*\{[^}]*min-height:/);
 assert.match(voiceCss,/\.match-meta\{[^}]*flex-wrap:\s*nowrap/);
});
test('rabbit-hole theater & moonlit meadow keep power guards, lossless loading, and full route coverage',()=>{
 const html=read('stars/xiaowei/index.html');
 const rsJs=read('stars/xiaowei/rabbit-stage.js');
 const rsCss=read('stars/xiaowei/rabbit-stage.css');
 assert.match(html,/rabbit-stage\.css\?v=__V_CSS__/);
 assert.match(html,/rabbit-stage\.js\?v=__V_JS__/);
 assert.doesNotMatch(html,/https?:\/\/[^"']+\.(js|css)/);
 // Power & visibility guards on both canvases
 assert.match(rsJs,/IntersectionObserver/);
 assert.match(rsJs,/document\.hidden/);
 assert.match(rsJs,/visibilitychange/);
 assert.match(rsJs,/cancelAnimationFrame/);
 // Twin white/black rabbit theme integration without --xw-ink collision
 assert.match(rsJs,/XiaoweiTheme\?\.setPref/);
 assert.match(rsJs,/xw:themechange/);
 assert.doesNotMatch(rsCss,/--xw-ink\s*:/);
 // All key sub-routes reachable from underground burrow
 for(const route of ['#/gallery','#/cards','#/dance','#/clips','#/club','#/voice','#/wall','#/cheer','#/archive','#/submit']){
   assert.ok(rsJs.includes(route),'missing route in burrow: '+route);
 }
 // Stacking pyramid, unified fixed navbar, hover menu & mobile WebView hardening regression locks
 assert.match(rsCss,/body\.home\s+#menu\s*\{[^}]*z-index:\s*55/);
 assert.match(rsCss,/body\.home\s+output[^{]*\{[^}]*z-index:\s*75/);
 assert.match(rsCss,/body\.home\s+aside\s*\{[^}]*position:\s*static/);
 assert.match(html,/<\/main>\s*<aside aria-label="社交平台">/);
 assert.match(rsCss,/body:not\(\.home\)\s+header[^{]*\{[^}]*transform:\s*none/);
 assert.match(rsCss,/--xwr-header-mobile:\s*#fcf7f9/);
 assert.match(rsCss,/--xwr-header-mobile:\s*#120d1c/);
 assert.match(rsCss,/--xwr-burrow-soil:\s*#f7ecf2/);
 assert.match(rsCss,/background:\s*var\(--xwr-header-mobile\)\s*!important/);
 assert.match(rsJs,/xwrBurrowCta/);
 assert.match(rsJs,/xwrScrollCue/);
 // First-screen integrated meadow & full-theater blank-area carrot drop hit zone
 assert.doesNotMatch(rsJs,/class="xwr-meadow-band"/);
 assert.match(rsJs,/class="xwr-meadow-canvas"[\s\S]*?<\/section>\s*<section class="xwr-burrow"/);
 assert.match(rsJs,/theater\.addEventListener\('click',\s*onTheaterClick\)/);
 assert.match(rsJs,/INTERACTIVE_SEL/);
 assert.match(rsCss,/\.xwr-meadow-canvas\s*\{[^}]*pointer-events:\s*none/);
 // Physics regression: dropping 20 carrots across the screen must be eaten cleanly without overshoot deadlock
 {
   const listeners = new Map();
   const mkEl = (id = '', extra = {}) => {
     const map = new Map();
     const el = {
       id,
       clientWidth: 1440,
       clientHeight: 900,
       textContent: '',
       dataset: {},
       style: {},
       classList: { toggle(){}, add(){}, remove(){} },
       getBoundingClientRect: () => ({ left: 0, top: 0, width: 1440, height: 900, bottom: 900 }),
       addEventListener: (t, fn) => { const arr = map.get(t) || []; arr.push(fn); map.set(t, arr); },
       removeEventListener: (t, fn) => { const arr = map.get(t) || []; map.set(t, arr.filter((f) => f !== fn)); },
       dispatch: (t, evt) => { for (const fn of map.get(t) || []) fn(evt); },
       setAttribute(){},
       querySelector: () => null,
       querySelectorAll: () => [],
       ...extra,
     };
     listeners.set(id, el);
     return el;
   };
   const noop = () => {};
   const ctx2d = {
     setTransform: noop, clearRect: noop, save: noop, restore: noop, translate: noop,
     scale: noop, rotate: noop, beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
     arc: noop, ellipse: noop, fill: noop, stroke: noop, rect: noop, roundRect: noop,
     fillText: noop, measureText: (s) => ({ width: String(s).length * 10 }),
     createLinearGradient: () => ({ addColorStop: noop }),
   };
   const statusSpan = { textContent: '' };
   const theaterEl = mkEl('xwrTheater');
   const meadowCanvas = mkEl('xwrMeadowCanvas', { getContext: () => ctx2d });
   const starsCanvas = mkEl('xwrStars', { getContext: () => ctx2d });
   const statusBtn = mkEl('xwrMeadowStatus');
   const dropBtn = mkEl('xwrDropCarrot');
   const hostRoot = {
     querySelector: (sel) => ({
       '#xwrTheater': theaterEl,
       '#xwrMeadowCanvas': meadowCanvas,
       '#xwrStars': starsCanvas,
       '#xwrMeadowStatus': statusBtn,
       '#xwrMeadowStatus span': statusSpan,
       '#xwrDropCarrot': dropBtn,
     }[sel] || null),
     querySelectorAll: () => [],
   };
   let rafId = 0;
   const rafQueue = new Map();
   const win = {
     innerWidth: 1440,
     innerHeight: 900,
     devicePixelRatio: 1,
     matchMedia: () => ({ matches: false }),
     XiaoweiTheme: { getResolved: () => 'light', setPref: noop },
     addEventListener: noop,
     removeEventListener: noop,
     getSelection: () => '',
   };
   const sandbox = {
     window: win,
     document: { hidden: false, addEventListener: noop, removeEventListener: noop },
     localStorage: { getItem: () => null },
     performance: { now: () => 0 },
     requestAnimationFrame: (fn) => { const id = ++rafId; rafQueue.set(id, fn); return id; },
     cancelAnimationFrame: (id) => { rafQueue.delete(id); },
     setTimeout: () => 1,
     clearTimeout: noop,
     Image: class { decode() { return Promise.resolve(); } },
   };
   vm.runInNewContext(rsJs, sandbox);
   win.XiaoweiRabbitStage.mount(hostRoot, { library: {}, data: {}, esc: (s) => s, safe: (s) => s, renderCover: () => '', toast: noop, openLightbox: noop });
   // Click 20 blank spots spaced across the hero (including 35px-40px spacing that triggered overshoot ping-pong)
   for (let i = 0; i < 20; i++) {
     const cx = 140 + i * 60;
     theaterEl.dispatch('click', { clientX: cx, clientY: 220, target: { closest: () => null } });
   }
   // Step 600 animation frames (~10s at 60fps); all 20 carrots should be smoothly eaten
   for (let f = 1; f <= 600 && rafQueue.size; f++) {
     const batch = [...rafQueue.entries()];
     rafQueue.clear();
     for (const [, fn] of batch) fn(f * 16.6);
   }
   assert.equal(statusSpan.textContent, '已投喂 20 根胡萝卜 · 草坡小兔超开心');
   win.XiaoweiRabbitStage.unmount();
 }
 assert.match(read('stars/xiaowei/theme.js'),/isCheer\s*\?\s*'#1c1322'\s*:\s*resolved\s*===\s*'dark'\s*\?\s*'#120f13'\s*:\s*'#fcf7f9'/);
 assert.match(read('stars/xiaowei/voice/style.css'),/:host\(\[data-theme="dark"\]\)\{color-scheme:dark\}/);
 assert.match(rsCss,/body:not\(\.home\)\s+section\s*>\s*h1\s*\{[^}]*display:\s*block;[^}]*width:\s*fit-content;[^}]*margin-inline:\s*auto/);
 assert.match(rsCss,/body\.menu-hover\s+#menu\s*\{/);
 assert.match(app,/menuMode\s*=\s*pinned\s*\?\s*'pinned'\s*:\s*'hover'/);
 assert.match(app,/toggle\.addEventListener\('pointerenter'/);
});
test('fan wall supports fixed-height scrollable box, manual expand toggle, and windowed pagination',()=>{
 const uni=read('stars/xiaowei/legacy/universe.js');
 const embedCss=read('stars/xiaowei/legacy/embed.css');
 assert.match(uni,/const WALL_PAGE_SIZE\s*=\s*10/);
 assert.match(uni,/data-wall-expand/);
 assert.match(uni,/data-wall-page/);
 assert.match(embedCss,/\.wall-stage\{[^}]*overflow-y:\s*auto/);
 assert.match(embedCss,/\.wall-stage\.is-expanded\{[^}]*height:\s*auto/);
 assert.match(embedCss,/\.wall-pager\{/);
 // Execute wallPageWindow in sandbox across small & large page counts
 const fnSrc=uni.slice(uni.indexOf('  function wallPageWindow('),uni.indexOf('  function wallPager('));
 const wallPageWindow=vm.runInNewContext(fnSrc+'\nwallPageWindow');
 assert.deepEqual([...wallPageWindow(1,5)],[1,2,3,4,5]);
 assert.deepEqual([...wallPageWindow(1,12)],[1,2,'…',12]);
 assert.deepEqual([...wallPageWindow(6,12)],[1,'…',5,6,7,'…',12]);
 assert.deepEqual([...wallPageWindow(12,12)],[1,'…',11,12]);
});
