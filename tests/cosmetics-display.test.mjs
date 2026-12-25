import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('public cosmetics are opt-in and masked or hidden accounts are not exposed to others',()=>{
 const server=read('server.mjs');
 const code=server.slice(server.indexOf('function visibleCosmetics('),server.indexOf('function projectLeaderboardAuthor('));
 const show=vm.runInNewContext(code+'\nvisibleCosmetics',{});
 const cosmetics=[{category:'frame',item_id:'frame-bull-crown'}];
 const map=new Map([['22',{profile_public:true,leaderboard_visibility:'public',cosmetics}]]);
 const ctx={selfHuyaUid:'33',memberPrivacyMap:map,hiddenUids:new Set()};
 assert.equal(show('22',ctx).length,1);
 for(const visibility of ['masked','anonymous']){map.get('22').leaderboard_visibility=visibility;assert.equal(show('22',ctx).length,0)}
 map.get('22').leaderboard_visibility='public';map.get('22').profile_public=false;assert.equal(show('22',ctx).length,0);
 map.get('22').profile_public=true;ctx.hiddenUids.add('22');assert.equal(show('22',ctx).length,0);
 assert.equal(show('22',{...ctx,selfHuyaUid:'22'}).length,1);
 assert.equal(show('missing',ctx).length,0);
});
test('public wall requires current binding, visible UID, verified note and explicit public preferences',()=>{
 const s=read('cosmos.mjs');
 const fnStart=s.indexOf('async function attachWallNoteCosmetics(');
 assert.ok(fnStart>0,'attachWallNoteCosmetics helper must exist');
 const fnBody=s.slice(fnStart,fnStart+2400);
 for(const boundary of ['member_verified','getMemberPrivacyMap()','getHiddenUidSet()','!pref.huya_uid','!pref.profile_public',"pref.leaderboard_visibility !== 'public'",'hiddenUids.has(pref.huya_uid)','equipped = 1']){
  assert.ok(fnBody.includes(boundary),boundary);
 }
 const calls=[...s.matchAll(/attachWallNoteCosmetics\(/g)];
 assert.ok(calls.length>=3,'attachWallNoteCosmetics must be wired into both home and star wall projections');
 const privStart=s.indexOf('async function getMemberPrivacyMap(');
 assert.ok(privStart>0);
 assert.ok(s.slice(privStart,privStart+900).includes('disabled = 0'));
 const start=s.indexOf("pathname === '/api/member/shop/equip'");assert.match(s.slice(start,start+2200),/cosmeticsOnly: true, clearHome: true/);
});
test('all four public styles retain finite animations and reduced-motion support; wallet shows visibility settings',()=>{
 for(const file of ['app.css','cosmos.css','star.css','star-modules.css']){
 const s=read('public/assets/'+file);
 assert.match(s,/nnc-jewel-pulse 3\.4s ease-in-out 2/);
 assert.match(s,/prefers-reduced-motion:reduce/);
 }
 const html=read('public/wallet.html'),wallet=read('public/assets/wallet.js');
 assert.match(html,/href="\/data#\/me">绑定虎牙/);
 assert.match(wallet,/member\.huya_uid&&member\.profile_public&&member\.leaderboard_visibility==='public'/);
 assert.match(wallet,/if\(epoch!==authEpoch\)return/);
});
test('pulse decoration reuses privacy snapshot and both chat/gift authors; global search renders both accessories',()=>{
 const src=read('server.mjs');const pulse=src.slice(src.indexOf('getLivePulse: async'),src.indexOf('getUserChatCountInRoom: async'));
 assert.match(pulse,/visibleCosmetics\(u,\{memberPrivacyMap:privacyMap,hiddenUids\}\)/);
 assert.match(pulse,/\.\.\.pulseDecoration\(uid\)/);assert.match(pulse,/\.\.\.pulseDecoration\(r.uid\)/);
 const ui=read('public/assets/cosmos.js');assert.match(ui,/pulseAuthor\(d\)/);assert.match(ui,/pulseAuthor\(ch\)/);
 const app=read('public/assets/app.js');
 const chat=app.slice(app.indexOf('  function renderChatModal('),app.indexOf('  function trapModalTab('));
 const replay=app.slice(app.indexOf('  function renderReplayModal('),app.indexOf('  function attLevelCls('));
 assert.match(chat,/cm-author-name'\+cosmeticClass\(cosmetics,'nickname'\)/);
 assert.match(chat,/avatarHTML\(c.avatar,c.nick,'av-20',!!c.anonymous,cosmetics\)/);
 assert.match(chat,/data-room="" data-range="/);
 assert.match(chat,/esc\(C.range\)/);
 assert.doesNotMatch(replay,/C\.range/);
 assert.match(replay,/esc\(R.room\)/);
 const wallet=read('public/assets/wallet.js');assert.match(wallet,/rankAuthor\(x\)/);
});

test('render replay and global search with clickable and anonymous rows without cross-scope state',()=>{
 const app=read('public/assets/app.js');
 const replay=app.slice(app.indexOf('  function renderReplayModal('),app.indexOf('  function attLevelCls('));
 const chat=app.slice(app.indexOf('  function renderChatModal('),app.indexOf('  function trapModalTab('));
 const rows=[{uid:'22',nick:'<test>',content:'hello',clickable:true,cosmetics:[{category:'nickname',item_id:'nick-aurora'}]}, {nick:'匿名',content:'hello',anonymous:true,clickable:false,cosmetics:[{category:'nickname',item_id:'nick-aurora'}]}];
 const modalRoot={innerHTML:'',querySelector(){return null}};
 const deps={modalRoot,document:{getElementById(){return null}},IC:{x:'',search:''},esc:v=>String(v??'').replaceAll('<','&lt;').replaceAll('>','&gt;'),safeAvatar:()=>'',avatarHTML:()=>'<i class="av"></i>',verifiedDotHTML:()=>'',cosmeticClass:c=>c?.length?' nick-test':'',fmtClock:()=>'',fmtInt:String,fmtMDHM:()=>'',highlightHTML:String,historyWindowHint:()=>'',MODAL_RANGES:[['7','近7天']]};
 vm.runInNewContext(replay+'\nrenderReplayModal(false)',{...deps,state:{replayModal:{open:true,room:'31461014',windowSec:30,data:{chats:rows}}}});
 assert.match(modalRoot.innerHTML,/data-room="31461014"/);
 assert.doesNotMatch(modalRoot.innerHTML,/data-range=/);
 vm.runInNewContext(chat+'\nrenderChatModal(false)',{...deps,state:{chatModal:{open:true,q:'hello',range:'7',items:rows}}});
 assert.match(modalRoot.innerHTML,/data-room="" data-range="7"/);
 assert.match(modalRoot.innerHTML,/cm-author-name nick-test/);
 assert.equal((modalRoot.innerHTML.match(/nick-test/g)||[]).length,1);
 assert.match(modalRoot.innerHTML,/&lt;test&gt;/);
});
