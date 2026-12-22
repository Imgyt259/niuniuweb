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
 const projections=[...s.matchAll(/WHERE c.member_id=wall_notes.member_id[\s\S]*?AS cosmetics/g)];
 assert.equal(projections.length,2);
 for(const [q] of projections)for(const boundary of ['c.equipped=1','u.disabled=0','wall_notes.member_verified=1','u.profile_public=1',"u.leaderboard_visibility='public'",'u.huya_uid IS NOT NULL','NOT EXISTS (SELECT 1 FROM hidden_uids h WHERE h.uid=u.huya_uid)'])assert.ok(q.includes(boundary),boundary);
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
 const app=read('public/assets/app.js');assert.match(app,/cm-author-name'\+cosmeticClass\(cosmetics,'nickname'\)/);
 const wallet=read('public/assets/wallet.js');assert.match(wallet,/rankAuthor\(x\)/);
});
