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
  for(const rel of ['stars/xiaowei/theme.js','stars/xiaowei/theme.css','stars/xiaowei/source-content.js','stars/xiaowei/photo-quality.js','stars/xiaowei/legacy/cloud-save.js','stars/xiaowei/legacy/app.js','stars/xiaowei/legacy/universe.js','stars/xiaowei/legacy/universe.css','stars/xiaowei/legacy/embed.css','stars/xiaowei/legacy/embed.js','stars/xiaowei/legacy/cozy-home.css','stars/xiaowei/legacy/cozy-home.js']){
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
test('cloud-save integration: reuses member-ui, rejects cross-origin member messages, degrades on 404, and isolates switched accounts',async()=>{
 const html=read('stars/xiaowei/index.html');
 const cloudCode=read('stars/xiaowei/legacy/cloud-save.js');
 assert.match(html,/\/assets\/member-ui\.js\?v=__V_MEMBER_UI_JS__/);
 assert.match(html,/id="memberBtn"/);
 assert.match(html,/id="memberLogout"/);
 assert.match(app,/window\.NNMemberUI\.openModal\('login'\)/);
 assert.match(app,/e\.origin!==location\.origin/);
 assert.match(read('stars/xiaowei/legacy/cozy-home.css'),/:not\(#xwCloudBar\)/);
 assert.ok(app.indexOf('let navigationId=0, activeFrame=null')>0 && app.indexOf('let navigationId=0, activeFrame=null')<app.indexOf('function broadcastMember'));

 const listeners={};
 const events=[];
 const store=new Map([['gemini.dates',JSON.stringify([20445])]]);
 let fetchHandler=async()=>({ok:false,status:404,json:async()=>({error:'not found'})});
 const mkEl=()=>({isConnected:true,dataset:{},innerHTML:'',textContent:'',hidden:true,className:'',firstElementChild:null,classList:{add(){},remove(){}},setAttribute(){},addEventListener(){},prepend(child){this.firstElementChild=child;},scrollIntoView(){}});
 const wonderland=mkEl(), notice=mkEl();
 const win={
   location:{origin:'https://preview.example',search:'?mode=cards',protocol:'https:'},
   parent:{postMessage(){}},
   XW:{get:(k,d)=>store.has(k)?JSON.parse(store.get(k)):d,signal:()=>undefined},
   addEventListener:(t,fn)=>{(listeners[t] ||= []).push(fn)},
 };
 const doc={
   readyState:'complete',
   getElementById:id=>id==='wonderland'?wonderland:id==='notice10'?notice:null,
   createElement:()=>mkEl(),
   dispatchEvent:e=>events.push(e),
   addEventListener(){},
 };
 const sandbox={
   window:win,parent:win.parent,document:doc,location:win.location,URLSearchParams,CustomEvent:class{constructor(type,init){this.type=type;this.detail=init?.detail;}},
   fetch:(...args)=>fetchHandler(...args),setTimeout:()=>0,clearTimeout(){},
 };
 vm.runInNewContext(cloudCode,sandbox);
 const api=win.XiaoweiCloud;
 assert.equal(api.status(),'guest');

 // Cross-origin message must be ignored
 for(const fn of listeners.message||[]) fn({origin:'https://evil.example',data:{type:'xiaowei:member',logged_in:true,member:{id:1,name:'evil'}}});
 assert.equal(api.status(),'guest');

 // Same-origin login against old backend (404) degrades gracefully to local mode
 for(const fn of listeners.message||[]) fn({origin:'https://preview.example',data:{type:'xiaowei:member',logged_in:true,member:{id:1,name:'alpha'}}});
 await new Promise(r=>setTimeout(r,10));
 assert.equal(api.status(),'unavailable');
 assert.equal(api.isActive(),false);

 // Old cosmos.mjs falls through unmatched /api/member/* to admin auth 401 -> must degrade to unavailable without refresh loop
 const posted=[];
 win.parent.postMessage=msg=>posted.push(msg);
 let saveCalls=0;
 fetchHandler=async(url)=>{
   if(String(url).includes('/api/member/xiaowei-save')){
     saveCalls++;
     return {ok:false,status:401,json:async()=>({error:'请先登录管理员账号'})};
   }
   return {ok:true,status:200,json:async()=>({logged_in:true,member:{id:99}})};
 };
 for(const fn of listeners.message||[]) fn({origin:'https://preview.example',data:{type:'xiaowei:member',logged_in:true,member:{id:99,name:'oldapi'}}});
 await new Promise(r=>setTimeout(r,10));
 assert.equal(api.status(),'unavailable');
 assert.equal(saveCalls,1);
 assert.equal(posted.some(m=>m?.type==='xiaowei:member-refresh'),false);
 // Repeated member broadcast for same account in unavailable state must not re-fetch
 for(const fn of listeners.message||[]) fn({origin:'https://preview.example',data:{type:'xiaowei:member',logged_in:true,member:{id:99,name:'oldapi'}}});
 await new Promise(r=>setTimeout(r,10));
 assert.equal(saveCalls,1);

 // Empty cloud save (revision 0) + existing local dates enters needs_choice
 fetchHandler=async()=>({ok:true,status:200,json:async()=>({memberId:2,revision:0,today:20446,todayKey:'2026-12-25',signed:false,streak:0,limit:0,left:0,totalCards:0,milkUsed:false,state:{dates:[],counts:Array(69).fill(0),used:{},pending:null,binder:{order:Array.from({length:69},(_,i)=>i+1),skin:0,pin:0,locks:[]},fridge:[],milkDay:-1,found:[],pats:0}})});
 for(const fn of listeners.message||[]) fn({origin:'https://preview.example',data:{type:'xiaowei:member',logged_in:true,member:{id:2,name:'beta'}}});
 await new Promise(r=>setTimeout(r,10));
 assert.equal(api.status(),'needs_choice');
 assert.equal(api.needsChoice(),true);

 // Switching to guest clears cloud snapshot immediately and marks accountChanged
 for(const fn of listeners.message||[]) fn({origin:'https://preview.example',data:{type:'xiaowei:member',logged_in:false,member:null}});
 assert.equal(api.status(),'guest');
 assert.equal(api.snapshot(),null);
 assert.equal(events.at(-1).detail.accountChanged,true);
});
