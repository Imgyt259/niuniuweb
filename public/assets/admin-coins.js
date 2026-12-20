(function(){
'use strict';
var $=function(id){return document.getElementById(id)};
var fmt=function(n){return new Intl.NumberFormat('zh-CN').format(Number(n)||0)};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var date=function(v){return v?new Date(Number(v)).toLocaleString('zh-CN',{hour12:false}):'—'};
async function api(url,opts){var r=await fetch(url,Object.assign({credentials:'same-origin',cache:'no-store'},opts||{}));var d=await r.json();if(!r.ok)throw new Error(d.error||'请求失败');return d}
function render(d){
var s=d.summary||{};$('walletCount').textContent=fmt(s.wallet_count);$('totalBalance').textContent=fmt(s.total_balance);$('totalEarned').textContent=fmt(s.total_earned);$('totalSpent').textContent=fmt(s.total_spent);
$('topRows').innerHTML=(d.top||[]).map(function(x,i){return '<tr><td>#'+(i+1)+'</td><td>'+esc(x.display_name||x.username)+' <small>#'+esc(x.member_id)+'</small></td><td><b>'+fmt(x.balance)+'</b></td><td>'+fmt(x.total_earned)+'</td><td>'+fmt(x.total_spent)+'</td></tr>'}).join('')||'<tr><td colspan="5" class="empty">暂无数据</td></tr>';
$('recentRows').innerHTML=(d.recent||[]).map(function(x){var n=Number(x.delta)||0;return '<tr><td>'+date(x.created_at)+'</td><td>'+esc(x.display_name||x.username)+' #'+esc(x.member_id)+'</td><td>'+esc(x.kind)+'</td><td>'+esc(x.title)+'</td><td class="'+(n>=0?'positive':'negative')+'">'+(n>0?'+':'')+fmt(n)+'</td><td>'+fmt(x.balance_after)+'</td></tr>'}).join('')||'<tr><td colspan="6" class="empty">暂无流水</td></tr>';
}
$('searchMemberBtn').addEventListener('click',async function(){
var q=$('memberSearch').value.trim();if(!q){$('memberSearchResults').textContent='请输入会员用户名、昵称或虎牙 UID。';return}
$('memberSearchResults').textContent='搜索中…';
try{var d=await api('/api/admin/members?q='+encodeURIComponent(q)+'&page=1');var rows=d.items||[];
$('memberSearchResults').innerHTML=rows.length?rows.map(function(x){return '<button type="button" data-member-choice="'+esc(x.id)+'">'+esc(x.display_name||x.username)+'（@'+esc(x.username)+'） · ID '+esc(x.id)+'</button>'}).join(''):'没有找到匹配会员。';
}catch(e){$('memberSearchResults').textContent=e.message}
});
$('memberSearchResults').addEventListener('click',function(e){var b=e.target.closest('[data-member-choice]');if(!b)return;$('memberId').value=b.getAttribute('data-member-choice');$('memberSearchResults').textContent='已选择会员 ID '+b.getAttribute('data-member-choice')+'。';});
async function refresh(){
  try{
    render(await api('/api/admin/coins/overview'));
    $('overviewNotice').textContent='';
  }catch(e){
    $('overviewNotice').textContent=e.message+(/登录|权限/.test(e.message)?'；请先在总管理后台登录总站长账号。':'');
    // 请求失败时保留上方权限说明，避免两张表一直显示加载中。
    var topState=$('topRows').querySelector('.empty');
    var recentState=$('recentRows').querySelector('.empty');
    if(topState)topState.textContent='排行榜暂不可用';
    if(recentState)recentState.textContent='流水暂不可用';
  }
}
$('adjustBtn').addEventListener('click',async function(){
var member=Number($('memberId').value),delta=Number($('delta').value),reason=$('reason').value.trim();
if(!Number.isSafeInteger(member)||member<1||!Number.isSafeInteger(delta)||delta===0||Math.abs(delta)>100000||!reason){$('notice').textContent='请检查会员 ID、调整数量和原因。';return}
if(!confirm('确认对会员 #'+member+(delta>0?'发放 ':'扣除 ')+Math.abs(delta)+' 牛币？\n原因：'+reason))return;
var b=$('adjustBtn');b.disabled=true;b.textContent='记账中…';$('notice').textContent='';
try{var d=await api('/api/admin/coins/adjust',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({member_id:member,delta:delta,reason:reason,request_id:crypto.randomUUID()})});$('notice').textContent=d.message+'；当前余额 '+fmt(d.balance)+' 牛币。';$('delta').value='';await refresh()}
catch(e){$('notice').textContent=e.message}finally{b.disabled=false;b.textContent='确认记账'}
});
refresh();
})();
