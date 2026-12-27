(function(){
'use strict';
var $=function(id){return document.getElementById(id)};
var content=$('walletContent'),gate=$('walletAuthGate'),toast=$('walletToast'),checkBtn=$('checkinBtn'),checkHint=$('checkinHint');
var toastTimer=0, walletData=null, residentProfile=null, exportingId=false, authEpoch=0;
function showToast(msg){toast.textContent=msg;toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(function(){toast.classList.remove('show')},2600)}
function fmt(n){return new Intl.NumberFormat('zh-CN').format(Number(n)||0)}
function dateTime(v){if(!v)return '—';var d=new Date(Number(v));if(!Number.isFinite(d.getTime()))return '—';return new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(d)}
function escapeHtml(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function setAuth(logged){gate.hidden=logged;content.hidden=!logged}
function render(data){
walletData=data;var w=data.wallet||{};
$('coinBalance').textContent=fmt(w.balance);$('coinEarned').textContent=fmt(w.total_earned);$('coinSpent').textContent=fmt(w.total_spent);
$('coinUpdated').textContent=dateTime(w.updated_at);var state=window.NNMemberUI?window.NNMemberUI.getState():{};
$('walletUser').textContent=state.member?(state.member.display_name||state.member.username):'水友账户';
var list=Array.isArray(data.transactions)?data.transactions:[];
$('ledgerCount').textContent='最近 '+list.length+' 笔';
$('ledgerList').innerHTML=list.length?list.map(function(t){var plus=Number(t.delta)>=0;return '<div class="ledger-row"><span class="ledger-symbol '+(plus?'':'minus')+'">'+(plus?'＋':'－')+'</span><div class="ledger-main"><span class="ledger-title">'+escapeHtml(t.title||'积分变动')+'</span><span class="ledger-time">'+dateTime(t.created_at)+'</span></div><strong class="ledger-delta '+(plus?'':'minus')+'">'+(plus?'+':'')+fmt(t.delta)+' 牛币</strong></div>'}).join(''):'<div class="ledger-empty">还没有牛币收支记录，完成每日签到开启你的积分旅程。</div>';
checkBtn.disabled=!!data.checked_in_today;checkBtn.textContent=data.checked_in_today?'今日已签到':'领取今日牛币';checkHint.textContent=data.checked_in_today?'明天再来领取牛币':'每日 00:00（北京时间）刷新';
if(data.daily_checkin_reward)document.querySelector('.checkin-reward strong').textContent='+'+fmt(data.daily_checkin_reward);
}
function rankAuthor(x){
var items=x.visibility==='public'&&Array.isArray(x.cosmetics)?x.cosmetics:[];
var frame=items.find(v=>v?.category==='frame'&&/^frame-(golden-orbit|nebula|supernova|egg|bull|dual|egg-crown|bull-crown)$/.test(v.item_id));
var nick=items.find(v=>v?.category==='nickname'&&/^nick-(egg|bull|rose|dual|gold|aurora)$/.test(v.item_id));
return '<span class="coin-rank-author">'+(frame?'<span class="shop-avatar cos-'+frame.item_id+'">'+escapeHtml(Array.from(x.name||'牛')[0])+'</span>':'')+'<b class="'+(nick?'cos-'+nick.item_id:'')+'">'+escapeHtml(x.name)+'</b></span>';
}
var WALLET_ICO_COIN='<svg class="w-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 4.8v6.4M6 6.7h4M6 9.3h4" stroke-linecap="round"/></svg>';
var WALLET_ICO_SPARK='<svg class="w-ico" viewBox="0 0 16 16" fill="currentColor" width="13" height="13" aria-hidden="true"><path d="M8 1.5l1.7 4.8L14.5 8l-4.8 1.7L8 14.5l-1.7-4.8L1.5 8l4.8-1.7L8 1.5z"/></svg>';
function rankMedalSvg(rank){
var tone=rank===1?['#f59e0b','#fef3c7','#92400e']:rank===2?['#94a3b8','#f1f5f9','#334155']:['#d97706','#ffedd5','#9a3412'];
return '<span class="coin-rank-medal is-r'+rank+'" aria-label="第 '+rank+' 名"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M7.5 2.5h9l-1.5 5h-6l-1.5-5z" fill="'+tone[0]+'" opacity=".85"/><circle cx="12" cy="14.5" r="7" fill="'+tone[1]+'" stroke="'+tone[0]+'" stroke-width="2"/><text x="12" y="18" text-anchor="middle" font-size="9.5" font-weight="800" fill="'+tone[2]+'" font-family="system-ui,sans-serif">'+rank+'</text></svg></span>';
}
function shopItemSvg(x,size){
var id=String((x&&(x.id||x.item_id))||''),cat=String((x&&x.category)||''),sz=size||22;
if(/crown|legend|graduate/.test(id))return '<svg class="w-ico-art" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" width="'+sz+'" height="'+sz+'" aria-hidden="true"><path d="M3 18l1.6-10.5L9 11.5 12 5l3 6.5 4.4-4L21 18H3z"/></svg>';
if(/orbit|planet|satellite|nebula/.test(id))return '<svg class="w-ico-art" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="'+sz+'" height="'+sz+'" aria-hidden="true"><circle cx="12" cy="12" r="4.6"/><ellipse cx="12" cy="12" rx="9.8" ry="3.9" transform="rotate(-24 12 12)"/></svg>';
if(/supernova|star|light/.test(id))return '<svg class="w-ico-art" viewBox="0 0 24 24" fill="currentColor" width="'+sz+'" height="'+sz+'" aria-hidden="true"><path d="M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2z"/></svg>';
if(/egg/.test(id))return '<svg class="w-ico-art" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="'+sz+'" height="'+sz+'" aria-hidden="true"><ellipse cx="12" cy="12.8" rx="6.8" ry="8.4"/><path d="M8.2 9.8l2-1.8 1.8 1.5 2-1.8 1.8 1.6"/></svg>';
if(/bull/.test(id))return '<svg class="w-ico-art" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="'+sz+'" height="'+sz+'" aria-hidden="true"><path d="M6.4 8.6C4.2 6.2 4.5 4 7 4.9c1.2.4 2 1.5 2.7 2.8M17.6 8.6c2.2-2.4 1.9-4.6-.6-3.7-1.2.4-2 1.5-2.7 2.8"/><ellipse cx="12" cy="14" rx="7.2" ry="6.2"/></svg>';
if(/exam|double-core|scholar/.test(id)||cat==='badge')return '<svg class="w-ico-art" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" width="'+sz+'" height="'+sz+'" aria-hidden="true"><path d="M12 2.8l7.5 3.3v6c0 4.5-3.2 7.7-7.5 9.3-4.3-1.6-7.5-4.8-7.5-9.3v-6L12 2.8z"/><path d="M9 12l2.1 2.1L15.4 9.8" stroke-linecap="round"/></svg>';
if(cat==='frame')return '<svg class="w-ico-art" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="'+sz+'" height="'+sz+'" aria-hidden="true"><circle cx="12" cy="12" r="8.4"/><circle cx="12" cy="12" r="4.6" stroke-dasharray="3 3"/></svg>';
if(cat==='nickname')return '<svg class="w-ico-art" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="'+sz+'" height="'+sz+'" aria-hidden="true"><path d="M4.5 18.8L11.1 4.5h1.8l6.6 14.3M7.4 13.8h9.2"/></svg>';
return '<svg class="w-ico-art" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" width="'+sz+'" height="'+sz+'" aria-hidden="true"><path d="M12 2.8l2.4 6.8 6.8 2.4-6.8 2.4L12 21.2l-2.4-6.8-6.8-2.4 6.8-2.4L12 2.8z"/></svg>';
}
function loadLeaderboard(){
return fetch('/api/member/coin-leaderboard?limit=20',{credentials:'same-origin',cache:'no-store'}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||'排行榜暂不可用');return d})}).then(function(d){
var rows=Array.isArray(d.items)?d.items:[];
$('coinLeaderboard').innerHTML=rows.length?rows.map(function(x){return '<div class="coin-rank-row"><span class="coin-rank-number">'+(x.rank<=3?rankMedalSvg(x.rank):'#'+escapeHtml(x.rank))+'</span>'+rankAuthor(x)+'<span class="coin-rank-balance">'+fmt(x.balance)+' 牛币</span></div>'}).join(''):'<div class="ledger-empty">暂无公开上榜居民。你可以在会员资料隐私设置中选择是否公开。</div>';
}).catch(function(e){$('coinLeaderboard').innerHTML='<div class="ledger-empty">'+escapeHtml(e.message)+'</div>'});
}
function load(){
var epoch=authEpoch;return fetch('/api/member/wallet',{credentials:'same-origin',cache:'no-store'}).then(function(r){return r.json().then(function(d){return {ok:r.ok,data:d}})}).then(function(x){
if(epoch!==authEpoch)return null;
if(!x.ok){if(x.data&&x.data.error==='请先登录水友账号'){setAuth(false);return null}throw new Error(x.data.error||'加载牛币账户失败')}
setAuth(true);render(x.data);loadResidentProfile();loadShop();loadLeaderboard();return x.data;
}).catch(function(e){showToast(e.message||'网络开小差了');return null});
}
function residentNoFallback(m){
if(!m)return 'NN-000000';
if(m.resident_no)return String(m.resident_no);
var n=Math.trunc(Number(m.id));
return Number.isFinite(n)&&n>0?'NN-'+String(n).padStart(6,'0'):'NN-000000';
}
function safeHexAccent(c){return /^#[0-9a-fA-F]{6}$/.test(String(c||''))?String(c):'#ed6816'}
function safeCanvasAvatarUrl(raw){
try{var u=new URL(String(raw||''));if(['http:','https:'].includes(u.protocol)&&['huyaimg.msstatic.com','diy-assets.msstatic.com','livewebbs2.msstatic.com','downhdlogo.yy.com','thirdwx.qlogo.cn','thirdqq.qlogo.cn'].includes(u.hostname))return '/api/avatar?u='+encodeURIComponent(u.href)}catch{}
return '';
}
function renderResidentBanner(){
var state=window.NNMemberUI?window.NNMemberUI.getState():{},member=state.member||{};
var p=residentProfile;
var no=(p&&p.resident_no)||residentNoFallback(member);
var star=p&&p.home_star?p.home_star:null;
var badges=p&&Array.isArray(p.badges)?p.badges:[];
var examCount=badges.filter(function(b){return b&&b.obtain_type==='exam'}).length;
var cert=(p&&p.highest_certificate)||'';
var banner=$('residentBanner');
if(banner)banner.style.setProperty('--res-accent',safeHexAccent(star&&star.accent_color));
if($('residentNoPill'))$('residentNoPill').textContent=no;
if($('residentStarLabel'))$('residentStarLabel').textContent=star?('主星：'+star.name+(star.badge_name?' · '+star.badge_name:'')):'主星：未设置（可前往档案选择）';
if($('residentBadgeSummary'))$('residentBadgeSummary').textContent='已解锁 '+examCount+' 枚考试纪念勋章';
if($('residentCertLabel'))$('residentCertLabel').textContent=cert?('认证：'+cert):'认证等级：待认证';
}
function loadResidentProfile(){
var epoch=authEpoch;
renderResidentBanner();
return fetch('/api/member/resident-profile',{credentials:'same-origin',cache:'no-store'}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||'加载居民档案失败');return d})}).then(function(d){
if(epoch!==authEpoch)return;
if(d&&d.profile){residentProfile=d.profile;renderResidentBanner()}
}).catch(function(){if(epoch===authEpoch)renderResidentBanner()});
}
function canvasRoundRect(ctx,x,y,w,h,r){
r=Math.min(r,w/2,h/2);ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
}
function truncCanvasText(ctx,text,maxW){
var s=String(text||'');if(ctx.measureText(s).width<=maxW)return s;
var arr=Array.from(s);while(arr.length>1&&ctx.measureText(arr.join('')+'…').width>maxW)arr.pop();return arr.join('')+'…';
}
function exportWalletResidentCardPng(){
if(exportingId)return;
var state=window.NNMemberUI?window.NNMemberUI.getState():{},member=state.member;
if(!member){showToast('请先登录水友账号');return}
exportingId=true;
var btn=$('walletExportIdBtn');if(btn){btn.disabled=true;btn.textContent='正在绘制…'}
var p=residentProfile||{resident_no:residentNoFallback(member),display_name:member.huya_nick||member.display_name||member.username||'牛牛居民',huya_bound:Boolean(member.huya_uid),huya_nick:member.huya_nick||'',home_star:null,passed_levels:[],highest_certificate:'',badges:[]};
var epoch=authEpoch;
function finish(msg){
exportingId=false;
if(btn){btn.disabled=false;btn.textContent='导出居民身份证'}
if(msg)showToast(msg);
}
function draw(avatarImg){
if(epoch!==authEpoch){finish();return}
try{
var W=900,H=540,dpr=2,canvas=document.createElement('canvas');
canvas.width=W*dpr;canvas.height=H*dpr;
var ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);
var sans=getComputedStyle(document.body).fontFamily||'system-ui,-apple-system,sans-serif';
var accent=safeHexAccent(p.home_star&&p.home_star.accent_color);
var residentNo=String(p.resident_no||residentNoFallback(member));
var displayName=String(p.display_name||member.display_name||member.username||'牛牛居民');
var badges=Array.isArray(p.badges)?p.badges:[];
ctx.fillStyle='#f5f5f7';ctx.fillRect(0,0,W,H);
var pad=22,cardW=W-pad*2,cardH=H-pad*2,headH=112;
canvasRoundRect(ctx,pad,pad,cardW,cardH,24);ctx.fillStyle='#ffffff';ctx.fill();ctx.strokeStyle='#e5e5ea';ctx.lineWidth=1.5;ctx.stroke();
ctx.save();canvasRoundRect(ctx,pad,pad,cardW,cardH,24);ctx.clip();
var grad=ctx.createLinearGradient(pad,pad,pad+cardW,pad+headH);
grad.addColorStop(0,'#1d1d1f');grad.addColorStop(0.62,'#2c2c31');grad.addColorStop(1,accent);
ctx.fillStyle=grad;ctx.fillRect(pad,pad,cardW,headH);
ctx.fillStyle=accent;ctx.fillRect(pad,pad+headH-4,cardW,4);
ctx.strokeStyle='rgba(255,255,255,0.16)';ctx.lineWidth=1.5;
ctx.beginPath();ctx.arc(W-pad-54,pad+34,72,0,Math.PI*2);ctx.stroke();
ctx.beginPath();ctx.arc(W-pad-54,pad+34,46,0,Math.PI*2);ctx.stroke();
ctx.restore();
ctx.fillStyle='rgba(255,255,255,0.78)';ctx.font='700 13px '+sans;ctx.fillText('NIUNIU COSMOS RESIDENT ID',pad+34,pad+44);
ctx.fillStyle='#ffffff';ctx.font='700 22px '+sans;ctx.fillText('牛牛宇宙居民身份证',pad+34,pad+80);
ctx.textAlign='right';ctx.fillStyle='rgba(255,255,255,0.76)';ctx.font='600 12px '+sans;ctx.fillText('RESIDENT NO.',W-pad-34,pad+42);
ctx.fillStyle='#ffffff';ctx.font='800 26px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';ctx.fillText(residentNo,W-pad-34,pad+80);ctx.textAlign='left';
var avCx=pad+88,avCy=pad+headH+86,avR=52;
ctx.save();ctx.beginPath();ctx.arc(avCx,avCy,avR+4,0,Math.PI*2);ctx.fillStyle=accent;ctx.fill();
ctx.beginPath();ctx.arc(avCx,avCy,avR,0,Math.PI*2);ctx.closePath();ctx.clip();
if(avatarImg&&avatarImg.naturalWidth>0&&avatarImg.naturalHeight>0){
var side=Math.min(avatarImg.naturalWidth,avatarImg.naturalHeight);
ctx.drawImage(avatarImg,(avatarImg.naturalWidth-side)/2,(avatarImg.naturalHeight-side)/2,side,side,avCx-avR,avCy-avR,avR*2,avR*2);
}else{
ctx.fillStyle='#f5f5f7';ctx.fillRect(avCx-avR,avCy-avR,avR*2,avR*2);
ctx.fillStyle='#1d1d1f';ctx.font='800 40px '+sans;ctx.textAlign='center';ctx.textBaseline='middle';
ctx.fillText(Array.from(displayName)[0]||'牛',avCx,avCy+2);ctx.textAlign='left';ctx.textBaseline='alphabetic';
}
ctx.restore();
var infoX=pad+168,nameY=pad+headH+66;
ctx.fillStyle='#1d1d1f';ctx.font='800 30px '+sans;ctx.fillText(truncCanvasText(ctx,displayName,410),infoX,nameY);
var verifyTxt=p.huya_bound?('已认证虎牙 · '+(p.huya_nick||displayName)):'水友账号居民 · 未绑定虎牙';
ctx.fillStyle=p.huya_bound?'#08734a':'#64646c';ctx.font='600 14px '+sans;ctx.fillText(truncCanvasText(ctx,verifyTxt,410),infoX,nameY+28);
var starTxt=p.home_star?('主星星球 · '+p.home_star.name+(p.home_star.badge_name?' ('+p.home_star.badge_name+')':'')):'主星星球 · 宇宙漫游中';
ctx.font='700 14px '+sans;var starW=Math.min(410,ctx.measureText(starTxt).width+30);
canvasRoundRect(ctx,infoX,nameY+44,starW,32,16);ctx.fillStyle='#f5f5f7';ctx.fill();ctx.strokeStyle=accent;ctx.lineWidth=1.5;ctx.stroke();
ctx.fillStyle='#1d1d1f';ctx.fillText(truncCanvasText(ctx,starTxt,starW-24),infoX+15,nameY+65);
var stampW=216,stampH=112,stampX=W-pad-34-stampW,stampY=pad+headH+34;
canvasRoundRect(ctx,stampX,stampY,stampW,stampH,16);ctx.fillStyle=p.highest_certificate?'#fff1e6':'#f5f5f7';ctx.fill();ctx.strokeStyle=p.highest_certificate?accent:'#d2d2d7';ctx.lineWidth=1.5;ctx.stroke();
ctx.fillStyle=p.highest_certificate?'#b94708':'#64646c';ctx.font='700 11px '+sans;ctx.fillText('CERTIFICATION STAMP',stampX+16,stampY+26);
ctx.fillStyle='#1d1d1f';ctx.font='800 17px '+sans;ctx.fillText(truncCanvasText(ctx,p.highest_certificate||'待认证居民',stampW-32),stampX+16,stampY+58);
var passedCnt=Array.isArray(p.passed_levels)?p.passed_levels.length:0;
ctx.fillStyle='#64646c';ctx.font='600 12px '+sans;ctx.fillText(passedCnt>0?('已通过 '+passedCnt+' 阶认证考试'):'前往 /exam 参与居民认证',stampX+16,stampY+86);
var badgeY=pad+headH+178;ctx.strokeStyle='#e5e5ea';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(pad+34,badgeY);ctx.lineTo(W-pad-34,badgeY);ctx.stroke();
ctx.fillStyle='#64646c';ctx.font='700 12px '+sans;ctx.fillText('UNLOCKED BADGES · 已解锁纪念勋章 ('+badges.length+')',pad+34,badgeY+28);
var bx=pad+34,by=badgeY+44,maxBx=W-pad-34;
if(!badges.length){ctx.fillStyle='#64646c';ctx.font='500 14px '+sans;ctx.fillText('暂未解锁纪念勋章 · 通过居民认证考试或商城兑换即可收集',bx,by+24)}
else{
ctx.font='700 13px '+sans;
for(var i=0;i<badges.length&&i<6;i++){
var bg=badges[i],lbl=String(bg.name||bg.id),tw=Math.min(180,ctx.measureText(lbl).width+26);
if(bx+tw>maxBx){var more='+'+(badges.length-i),mw=ctx.measureText(more).width+20;if(bx+mw<=maxBx){canvasRoundRect(ctx,bx,by,mw,34,17);ctx.fillStyle='#f5f5f7';ctx.fill();ctx.fillStyle='#64646c';ctx.fillText(more,bx+10,by+22)}break}
canvasRoundRect(ctx,bx,by,tw,34,17);ctx.fillStyle=bg.obtain_type==='exam'?'#fff1e6':'#f5f5f7';ctx.fill();ctx.strokeStyle=bg.obtain_type==='exam'?accent:'#d2d2d7';ctx.lineWidth=1.2;ctx.stroke();
ctx.fillStyle='#1d1d1f';ctx.fillText(truncCanvasText(ctx,lbl,tw-18),bx+13,by+22);bx+=tw+10;
}
}
var footY=H-pad-34;ctx.strokeStyle='#f0f0f3';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(pad+34,footY-26);ctx.lineTo(W-pad-34,footY-26);ctx.stroke();
ctx.fillStyle='#64646c';ctx.font='700 13px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';ctx.fillText('nncm.top  ·  NIUNIU COSMOS',pad+34,footY);
ctx.textAlign='right';ctx.font='600 12px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';
var dNow=new Date(Date.now()+8*3600000),ymd=dNow.getUTCFullYear()+'-'+String(dNow.getUTCMonth()+1).padStart(2,'0')+'-'+String(dNow.getUTCDate()).padStart(2,'0');
ctx.fillText('ISSUED '+ymd+'  ·  '+residentNo,W-pad-34,footY);ctx.textAlign='left';
function dl(href,revoke){var a=document.createElement('a');a.href=href;a.download='nncm-resident-'+residentNo+'.png';document.body.appendChild(a);a.click();setTimeout(function(){if(a.parentNode)a.parentNode.removeChild(a);if(revoke)URL.revokeObjectURL(href)},1500);finish('已导出居民身份证：'+residentNo)}
if(canvas.toBlob){canvas.toBlob(function(blob){if(blob)dl(URL.createObjectURL(blob),true);else dl(canvas.toDataURL('image/png'),false)},'image/png')}else{dl(canvas.toDataURL('image/png'),false)}
}catch(err){finish('导出失败：'+(err&&err.message||'Canvas 异常'))}
}
var src=p.huya_bound?safeCanvasAvatarUrl(member.huya_avatar):'';
if(!src){draw(null);return}
var settled=false,img=new Image();img.crossOrigin='anonymous';
var tm=setTimeout(function(){if(!settled){settled=true;draw(null)}},3500);
img.onload=function(){if(!settled){settled=true;clearTimeout(tm);draw(img)}};
img.onerror=function(){if(!settled){settled=true;clearTimeout(tm);draw(null)}};
img.src=src;
}
function claim(){
if(!checkBtn||checkBtn.disabled)return;checkBtn.disabled=true;checkBtn.textContent='正在记账…';
fetch('/api/member/wallet/checkin',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'}).then(function(r){return r.json().then(function(d){return {ok:r.ok,data:d}})}).then(function(x){if(!x.ok)throw new Error(x.data.error||'签到失败');showToast(x.data.message||'签到成功');checkHint.textContent=x.data.claimed?'今日奖励已到账，明天再来':'今天已经领取过啦';return load()}).catch(function(e){showToast(e.message||'签到失败')}).finally(function(){checkBtn.disabled=!!walletData?.checked_in_today;checkBtn.textContent=checkBtn.disabled?'今日已签到':'领取今日牛币'});
}
var shopItems=[],examBadges=[],shopInventory=[],shopBalance=0,shopFilter='all',tryOn={},selectedBuy=null,shopBusy=false;
function shopPost(url,itemId,equipped){return fetch(url,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({item_id:itemId,equipped:equipped})}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||'操作失败');return d})})}
function renderShop(data){
if(Array.isArray(data.catalog))shopItems=data.catalog;
if(Array.isArray(data.exam_badges))examBadges=data.exam_badges;
if(Array.isArray(data.inventory))shopInventory=data.inventory;
if(typeof data.balance==='number'&&Number.isFinite(data.balance))shopBalance=data.balance;
$('coinBalance').textContent=fmt(shopBalance);
var tabs=document.querySelectorAll('[data-shop-filter]');tabs.forEach(function(t){
  var active=t.getAttribute('data-shop-filter')===shopFilter;
  t.classList.toggle('active',active);
  t.setAttribute('aria-pressed',String(active));
});
var allGridItems=shopItems.concat(examBadges);
var visible=allGridItems.filter(function(x){return shopFilter==='all'||x.category===shopFilter});
var state=window.NNMemberUI?.getState(),member=state?.member||{},name=member.huya_nick||member.display_name||member.username||'牛牛居民';
var active=shopInventory.filter(x=>x.equipped&&x.item),frame=tryOn.frame?{item:tryOn.frame}:active.find(x=>x.category==='frame'),nick=tryOn.nickname?{item:tryOn.nickname}:active.find(x=>x.category==='nickname');
$('shopPreviewStatus').textContent=Object.keys(tryOn).length?'搭配试穿 · 不扣牛币':'当前佩戴效果';
$('shopPreviewName').textContent=name;$('shopPreviewName').className=nick?'cos-'+nick.item.id:'';
$('shopPreviewAvatar').className='shop-avatar '+(frame?'cos-'+frame.item.id:'');$('shopPreviewAvatar').textContent=Array.from(name)[0]||'牛';
var avatarUrl=String(member.huya_avatar||'');
try{var u=new URL(avatarUrl);if(['http:','https:'].includes(u.protocol)&&['huyaimg.msstatic.com','diy-assets.msstatic.com','livewebbs2.msstatic.com','downhdlogo.yy.com','thirdwx.qlogo.cn','thirdqq.qlogo.cn'].includes(u.hostname)){var img=document.createElement('img');img.alt='';img.decoding='async';img.referrerPolicy='no-referrer';img.addEventListener('error',function(){img.remove()},{once:true});img.src='/api/avatar?u='+encodeURIComponent(u.href);$('shopPreviewAvatar').append(img)}}catch{}
var isPublic=Boolean(member.huya_uid&&member.profile_public&&member.leaderboard_visibility==='public');
$('shopVisibility').textContent=!member.huya_uid?'绑定虎牙后可开启公开展示':isPublic?'已开启公开展示 · 数据查询与已认证应援留言可见':'当前仅本人可见 · 可在隐私设置中主动公开';
$('shopVisibility').dataset.public=String(isPublic);
function category(x){return ({title:'称号',frame:'高级头像框',nickname:'彩色昵称',badge:x.obtain_type==='exam'?'考试解锁 · 纪念勋章':'纪念勋章'})[x.category]||'装扮'}
function art(x){if(x.category==='frame')return '<span class="shop-avatar cos-'+escapeHtml(x.id)+'">'+escapeHtml(name.slice(0,1))+'</span>';if(x.category==='nickname')return '<strong class="nickname-preview cos-'+escapeHtml(x.id)+'">'+escapeHtml(name)+'</strong>';return '<span class="shop-item-svg">'+shopItemSvg(x,34)+'</span>'}
$('shopGrid').innerHTML=visible.map(function(x){
  var owned=Boolean(x.owned);
  if(x.obtain_type==='exam'){
    var examAction=owned
      ?'<button class="shop-buy" data-equip-card="'+escapeHtml(x.id)+'" data-active="'+Number(!!x.equipped)+'">'+(x.equipped?'已佩戴 · 卸下':'已解锁 · 佩戴')+'</button>'
      :'<a class="shop-buy shop-exam-link" href="/exam">考试解锁 ↗</a>';
    return '<article class="shop-item is-exam '+(owned?'is-owned':'')+'"><div class="shop-item-art cat-badge">'+art(x)+'<small>'+escapeHtml(x.rarity)+'</small></div><div class="shop-item-body"><span class="shop-category">'+category(x)+'</span><h3>'+escapeHtml(x.name)+'</h3><p class="shop-subtitle">'+escapeHtml(x.subtitle)+'</p><p class="shop-description">'+escapeHtml(x.description)+'</p><div class="shop-item-foot"><strong class="shop-exam-tag">'+WALLET_ICO_SPARK+'<span>考试解锁</span></strong>'+examAction+'</div></div></article>';
  }
  var poor=shopBalance<x.price;
  return '<article class="shop-item '+(owned?'is-owned':'')+'"><div class="shop-item-art cat-'+escapeHtml(x.category)+'">'+art(x)+'<small>'+escapeHtml(x.rarity)+'</small></div><div class="shop-item-body"><span class="shop-category">'+category(x)+'</span><h3>'+escapeHtml(x.name)+'</h3><p class="shop-subtitle">'+escapeHtml(x.subtitle)+'</p><p class="shop-description">'+escapeHtml(x.description)+'</p><div class="shop-item-foot"><strong class="shop-price-tag">'+WALLET_ICO_COIN+'<span>'+fmt(x.price)+' 牛币</span></strong><button class="shop-buy" data-buy="'+escapeHtml(x.id)+'" '+(owned||poor?'disabled':'')+'>'+(owned?'已拥有':poor?'差 '+fmt(x.price-shopBalance)+' 牛币':'立即兑换')+'</button></div>'+(['frame','nickname'].includes(x.category)?'<button class="shop-try" data-try="'+escapeHtml(x.id)+'">免费试穿</button>':'')+'</div></article>';
}).join('')||'<div class="ledger-empty">这个分类暂时没有奖励。</div>';
$('inventoryCount').textContent=shopInventory.length+' 件已拥有';
$('inventoryList').innerHTML=shopInventory.length?shopInventory.map(function(row){var x=row.item;if(!x)return '';return '<div class="inventory-item"><span class="inventory-icon">'+shopItemSvg(x,18)+'</span><div><b>'+escapeHtml(x.name)+'</b><small>'+category(x)+' · '+(row.equipped?'已佩戴':'未佩戴')+'</small></div><button data-equip="'+escapeHtml(x.id)+'" data-active="'+Number(!!row.equipped)+'">'+(row.equipped?'卸下':'佩戴')+'</button></div>'}).join(''):'<div class="ledger-empty">还没有收藏，去商城挑选第一件专属奖励吧。</div>';
}
function loadShop(){var epoch=authEpoch;return fetch('/api/member/shop',{credentials:'same-origin',cache:'no-store'}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||'商城加载失败');return d})}).then(function(d){if(epoch===authEpoch)renderShop(d)}).catch(function(e){if(epoch!==authEpoch)return;$('shopGrid').innerHTML='<div class="ledger-empty">'+escapeHtml(e.message)+'</div>'})}
document.querySelectorAll('[data-shop-filter]').forEach(function(t){t.addEventListener('click',function(){shopFilter=t.getAttribute('data-shop-filter');if(shopItems.length)renderShop({});else loadShop()})});
$('shopReset').onclick=function(){tryOn={};renderShop({})};
$('shopGrid').addEventListener('click',function(e){var eq=e.target.closest('[data-equip-card]');if(eq&&!shopBusy){var epoch=authEpoch;shopBusy=true;eq.disabled=true;shopPost('/api/member/shop/equip',eq.getAttribute('data-equip-card'),eq.dataset.active!=='1').then(function(){if(epoch!==authEpoch)return;tryOn={};window.__nnmCosmeticsCache=null;showToast('装扮已更新');window.NNMemberUI?.refresh();return Promise.all([loadShop(),loadResidentProfile()])}).catch(function(err){if(epoch===authEpoch){showToast(err.message);eq.disabled=false}}).finally(function(){if(epoch===authEpoch)shopBusy=false});return}var t=e.target.closest('[data-try]');if(t){var x=shopItems.find(x=>x.id===t.dataset.try);if(x){tryOn[x.category]=x;renderShop({});$('shopPreview').scrollIntoView({block:'nearest',behavior:'smooth'})}return}var b=e.target.closest('[data-buy]');if(!b||b.disabled||shopBusy)return;var item=shopItems.find(x=>x.id===b.dataset.buy);if(!item||item.obtain_type==='exam')return;selectedBuy=item;$('shopDialogItem').textContent=item.name+' · '+fmt(item.price)+' 牛币';$('shopDialogBalance').textContent='兑换后余额：'+fmt(shopBalance-item.price)+' 牛币（兑换后不退回）';$('shopDialog').showModal()});
$('shopCancel').onclick=function(){if(!shopBusy)$('shopDialog').close()};$('shopDialog').oncancel=function(e){if(shopBusy)e.preventDefault()};
$('shopConfirm').onclick=async function(){if(shopBusy||!selectedBuy)return;shopBusy=true;$('shopConfirm').disabled=true;$('shopCancel').disabled=true;try{var d=await shopPost('/api/member/shop/redeem',selectedBuy.id);window.__nnmCosmeticsCache=null;showToast('兑换成功：'+d.item.name);$('shopDialog').close();await load()}catch(e){showToast(e.message)}finally{shopBusy=false;$('shopConfirm').disabled=false;$('shopCancel').disabled=false}};
$('inventoryList').addEventListener('click',function(e){var b=e.target.closest('[data-equip]');if(!b||shopBusy)return;var epoch=authEpoch;shopBusy=true;b.disabled=true;shopPost('/api/member/shop/equip',b.getAttribute('data-equip'),b.dataset.active!=='1').then(function(){if(epoch!==authEpoch)return;tryOn={};window.__nnmCosmeticsCache=null;showToast('装扮已更新');window.NNMemberUI?.refresh();return Promise.all([loadShop(),loadResidentProfile()])}).catch(function(err){if(epoch===authEpoch){showToast(err.message);b.disabled=false}}).finally(function(){if(epoch===authEpoch)shopBusy=false})});
if(checkBtn)checkBtn.addEventListener('click',claim);
if($('walletExportIdBtn'))$('walletExportIdBtn').addEventListener('click',exportWalletResidentCardPng);
$('walletLoginBtn').addEventListener('click',function(){if(window.NNMemberUI)window.NNMemberUI.openModal('login')});
(function(){
  var modes=['auto','light','dark','system'],labels={auto:'按时段光照',light:'云端白天',dark:'深空夜晚',system:'跟随系统'};
  function applyTheme(m){
    var mode=modes.indexOf(m)>=0?m:'auto';
    if(m===undefined){try{var raw=localStorage.getItem('nn-home-theme');if(modes.indexOf(raw)>=0)mode=raw}catch(e){}}
    var sd=!!(typeof window.matchMedia==='function'&&window.matchMedia('(prefers-color-scheme:dark)').matches);
    var h=new Date().getHours(),night=mode==='dark'?true:mode==='light'?false:mode==='system'?sd:(h<5||h>=20);
    if(document.documentElement.dataset)document.documentElement.dataset.homeTheme=mode;
    document.documentElement.classList.toggle('night',night);
    var tc=document.querySelector('meta[name="theme-color"]');if(tc)tc.content=night?'#101b31':'#f5f5f7';
    var btn=$('walletThemeBtn');if(btn){var next=modes[(modes.indexOf(mode)+1)%modes.length];var t='当前'+labels[mode]+'，切换到'+labels[next];btn.title=t;btn.setAttribute('aria-label',t)}
  }
  applyTheme();
  if($('walletThemeBtn'))$('walletThemeBtn').addEventListener('click',function(){
    var cur=(document.documentElement.dataset&&document.documentElement.dataset.homeTheme)||'auto';
    var next=modes[(modes.indexOf(cur)+1)%modes.length];
    try{localStorage.setItem('nn-home-theme',next)}catch(e){}
    applyTheme(next);
  });
  window.addEventListener('storage',function(ev){if(ev&&ev.key==='nn-home-theme')applyTheme()});
})();
if(window.NNMemberUI){var lastId;function auth(state){var id=state.logged_in?state.member?.id:null;if(id===lastId){if(id&&shopItems.length)renderShop({});if(id)renderResidentBanner();return}lastId=id;++authEpoch;tryOn={};shopInventory=[];shopItems=[];examBadges=[];residentProfile=null;exportingId=false;shopBusy=false;selectedBuy=null;walletData=null;if($('shopDialog').open)$('shopDialog').close();setAuth(false);if($('residentNoPill'))$('residentNoPill').textContent='NN-000000';if($('residentStarLabel'))$('residentStarLabel').textContent='主星：加载中…';if($('residentBadgeSummary'))$('residentBadgeSummary').textContent='考试纪念勋章：0 枚';if($('residentCertLabel'))$('residentCertLabel').textContent='认证等级：待认证';$('shopGrid').innerHTML='<div class="ledger-empty">正在加载商城…</div>';$('inventoryList').textContent='';if(id)load()}window.NNMemberUI.init({mount:'#memberNavSlot',onAuthChange:auth}).then(auth)}else{load()}
})();
