(function(){
'use strict';
var $=function(id){return document.getElementById(id)};
var content=$('walletContent'),gate=$('walletAuthGate'),toast=$('walletToast'),checkBtn=$('checkinBtn'),checkHint=$('checkinHint');
var toastTimer=0, walletData=null, authEpoch=0;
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
function loadLeaderboard(){
return fetch('/api/member/coin-leaderboard?limit=20',{credentials:'same-origin',cache:'no-store'}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||'排行榜暂不可用');return d})}).then(function(d){
var rows=Array.isArray(d.items)?d.items:[];
$('coinLeaderboard').innerHTML=rows.length?rows.map(function(x){return '<div class="coin-rank-row"><span class="coin-rank-number">'+(x.rank<=3?['🥇','🥈','🥉'][x.rank-1]:'#'+escapeHtml(x.rank))+'</span>'+rankAuthor(x)+'<span class="coin-rank-balance">'+fmt(x.balance)+' 牛币</span></div>'}).join(''):'<div class="ledger-empty">暂无公开上榜居民。你可以在会员资料隐私设置中选择是否公开。</div>';
}).catch(function(e){$('coinLeaderboard').innerHTML='<div class="ledger-empty">'+escapeHtml(e.message)+'</div>'});
}
function load(){
var epoch=authEpoch;return fetch('/api/member/wallet',{credentials:'same-origin',cache:'no-store'}).then(function(r){return r.json().then(function(d){return {ok:r.ok,data:d}})}).then(function(x){
if(epoch!==authEpoch)return null;
if(!x.ok){if(x.data&&x.data.error==='请先登录水友账号'){setAuth(false);return null}throw new Error(x.data.error||'加载牛币账户失败')}
setAuth(true);render(x.data);loadShop();loadLeaderboard();return x.data;
}).catch(function(e){showToast(e.message||'网络开小差了');return null});
}
function claim(){
if(!checkBtn||checkBtn.disabled)return;checkBtn.disabled=true;checkBtn.textContent='正在记账…';
fetch('/api/member/wallet/checkin',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'}).then(function(r){return r.json().then(function(d){return {ok:r.ok,data:d}})}).then(function(x){if(!x.ok)throw new Error(x.data.error||'签到失败');showToast(x.data.message||'签到成功');checkHint.textContent=x.data.claimed?'今日奖励已到账，明天再来':'今天已经领取过啦';return load()}).catch(function(e){showToast(e.message||'签到失败')}).finally(function(){checkBtn.disabled=!!walletData?.checked_in_today;checkBtn.textContent=checkBtn.disabled?'今日已签到':'领取今日牛币'});
}
var shopItems=[],shopInventory=[],shopBalance=0,shopFilter='all',tryOn={},selectedBuy=null,shopBusy=false;
function shopPost(url,itemId,equipped){return fetch(url,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({item_id:itemId,equipped:equipped})}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||'操作失败');return d})})}
function renderShop(data){
if(Array.isArray(data.catalog))shopItems=data.catalog;
if(Array.isArray(data.inventory))shopInventory=data.inventory;
if(typeof data.balance==='number'&&Number.isFinite(data.balance))shopBalance=data.balance;
$('coinBalance').textContent=fmt(shopBalance);
var tabs=document.querySelectorAll('[data-shop-filter]');tabs.forEach(function(t){
  var active=t.getAttribute('data-shop-filter')===shopFilter;
  t.classList.toggle('active',active);
  t.setAttribute('aria-pressed',String(active));
});
var visible=shopItems.filter(function(x){return shopFilter==='all'||x.category===shopFilter});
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
function category(x){return ({title:'称号',frame:'高级头像框',nickname:'彩色昵称',badge:'纪念勋章'})[x.category]||'装扮'}
function art(x){if(x.category==='frame')return '<span class="shop-avatar cos-'+escapeHtml(x.id)+'">'+escapeHtml(name.slice(0,1))+'</span>';if(x.category==='nickname')return '<strong class="nickname-preview cos-'+escapeHtml(x.id)+'">'+escapeHtml(name)+'</strong>';return '<span>'+escapeHtml(x.icon)+'</span>'}
$('shopGrid').innerHTML=visible.map(function(x){var owned=x.owned,poor=shopBalance<x.price;return '<article class="shop-item '+(owned?'is-owned':'')+'"><div class="shop-item-art cat-'+escapeHtml(x.category)+'">'+art(x)+'<small>'+escapeHtml(x.rarity)+'</small></div><div class="shop-item-body"><span class="shop-category">'+category(x)+'</span><h3>'+escapeHtml(x.name)+'</h3><p class="shop-subtitle">'+escapeHtml(x.subtitle)+'</p><p class="shop-description">'+escapeHtml(x.description)+'</p><div class="shop-item-foot"><strong>✦ '+fmt(x.price)+' 牛币</strong><button class="shop-buy" data-buy="'+escapeHtml(x.id)+'" '+(owned||poor?'disabled':'')+'>'+(owned?'已拥有':poor?'差 '+fmt(x.price-shopBalance)+' 牛币':'立即兑换')+'</button></div>'+(['frame','nickname'].includes(x.category)?'<button class="shop-try" data-try="'+escapeHtml(x.id)+'">免费试穿</button>':'')+'</div></article>'}).join('')||'<div class="ledger-empty">这个分类暂时没有奖励。</div>';
$('inventoryCount').textContent=shopInventory.length+' 件已拥有';
$('inventoryList').innerHTML=shopInventory.length?shopInventory.map(function(row){var x=row.item;if(!x)return '';return '<div class="inventory-item"><span class="inventory-icon">'+escapeHtml(x.icon)+'</span><div><b>'+escapeHtml(x.name)+'</b><small>'+category(x)+' · '+(row.equipped?'已佩戴':'未佩戴')+'</small></div><button data-equip="'+escapeHtml(x.id)+'" data-active="'+Number(!!row.equipped)+'">'+(row.equipped?'卸下':'佩戴')+'</button></div>'}).join(''):'<div class="ledger-empty">还没有收藏，去商城挑选第一件专属奖励吧。</div>';
}
function loadShop(){var epoch=authEpoch;return fetch('/api/member/shop',{credentials:'same-origin',cache:'no-store'}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||'商城加载失败');return d})}).then(function(d){if(epoch===authEpoch)renderShop(d)}).catch(function(e){if(epoch!==authEpoch)return;$('shopGrid').innerHTML='<div class="ledger-empty">'+escapeHtml(e.message)+'</div>'})}
document.querySelectorAll('[data-shop-filter]').forEach(function(t){t.addEventListener('click',function(){shopFilter=t.getAttribute('data-shop-filter');if(shopItems.length)renderShop({});else loadShop()})});
$('shopReset').onclick=function(){tryOn={};renderShop({})};
$('shopGrid').addEventListener('click',function(e){var t=e.target.closest('[data-try]');if(t){var x=shopItems.find(x=>x.id===t.dataset.try);if(x){tryOn[x.category]=x;renderShop({});$('shopPreview').scrollIntoView({block:'nearest',behavior:'smooth'})}return}var b=e.target.closest('[data-buy]');if(!b||b.disabled||shopBusy)return;var item=shopItems.find(x=>x.id===b.dataset.buy);if(!item)return;selectedBuy=item;$('shopDialogItem').textContent=item.name+' · '+fmt(item.price)+' 牛币';$('shopDialogBalance').textContent='兑换后余额：'+fmt(shopBalance-item.price)+' 牛币（兑换后不退回）';$('shopDialog').showModal()});
$('shopCancel').onclick=function(){if(!shopBusy)$('shopDialog').close()};$('shopDialog').oncancel=function(e){if(shopBusy)e.preventDefault()};
$('shopConfirm').onclick=async function(){if(shopBusy||!selectedBuy)return;shopBusy=true;$('shopConfirm').disabled=true;$('shopCancel').disabled=true;try{var d=await shopPost('/api/member/shop/redeem',selectedBuy.id);window.__nnmCosmeticsCache=null;showToast('兑换成功：'+d.item.name);$('shopDialog').close();await load()}catch(e){showToast(e.message)}finally{shopBusy=false;$('shopConfirm').disabled=false;$('shopCancel').disabled=false}};
$('inventoryList').addEventListener('click',function(e){var b=e.target.closest('[data-equip]');if(!b||shopBusy)return;var epoch=authEpoch;shopBusy=true;b.disabled=true;shopPost('/api/member/shop/equip',b.getAttribute('data-equip'),b.dataset.active!=='1').then(function(){if(epoch!==authEpoch)return;tryOn={};window.__nnmCosmeticsCache=null;showToast('装扮已更新');window.NNMemberUI?.refresh();return loadShop()}).catch(function(err){if(epoch===authEpoch){showToast(err.message);b.disabled=false}}).finally(function(){if(epoch===authEpoch)shopBusy=false})});
if(checkBtn)checkBtn.addEventListener('click',claim);
$('walletLoginBtn').addEventListener('click',function(){if(window.NNMemberUI)window.NNMemberUI.openModal('login')});
if(window.NNMemberUI){var lastId;function auth(state){var id=state.logged_in?state.member?.id:null;if(id===lastId){if(id&&shopItems.length)renderShop({});return}lastId=id;++authEpoch;tryOn={};shopInventory=[];shopItems=[];shopBusy=false;selectedBuy=null;walletData=null;if($('shopDialog').open)$('shopDialog').close();setAuth(false);$('shopGrid').innerHTML='<div class="ledger-empty">正在加载商城…</div>';$('inventoryList').textContent='';if(id)load()}window.NNMemberUI.init({mount:'#memberNavSlot',onAuthChange:auth}).then(auth)}else{load()}
})();
