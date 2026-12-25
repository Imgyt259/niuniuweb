window.BangbangHome=(()=>{
 const status=document.getElementById('broadcast');
 function today(live){
  const on=live?.live_status==='ON',sec=Math.max(0,+live?.live_seconds||0);
  status.classList.toggle('on',on);
  status.textContent=on?'直播中 · '+(sec<60?'刚刚开播':'已开播 '+Math.floor(sec/60)+' 分钟'):live?.live_status==='OFF'?'休息中 · 31460383':'HUYA　31460383';
 }
 const startKey='ll-first',timeKey='ll-visible',now=new Date();
 const day=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
 let first=day(now),seconds=0,last=performance.now();
 try{
   first=Number(localStorage.getItem(startKey)??first);
   localStorage.setItem(startKey,first);
   seconds=Number(localStorage.getItem(timeKey))||0;
 }catch{}
 let counting=!document.hidden&&document.hasFocus();
 function update(){
   const focused=!document.hidden&&document.hasFocus();
   const delta=counting?Math.min(12,(performance.now()-last)/1000):0;
   counting=focused;
   try{seconds=Math.max(seconds,Number(localStorage.getItem(timeKey))||0)}catch{}
   seconds+=delta;
   const stamp=performance.now();

   last=stamp;
   const days=Math.max(1,day(new Date())-first+1);
   document.getElementById('met').textContent='相遇第 '+days+' 天';
   document.getElementById('stay').textContent=seconds<60?'在站不到 1 分钟':seconds<3600?'在站 '+Math.floor(seconds/60)+' 分钟':'在站 '+Math.floor(seconds/3600)+' 时 '+Math.floor(seconds/60)%60+' 分';
   if(delta)try{localStorage.setItem(timeKey,seconds)}catch{}
 }
 update();setInterval(()=>{if(document.hidden)return;update()},10000);
 for(const type of ['focus','blur','pageshow'])addEventListener(type,update);
 document.addEventListener('visibilitychange',update);
 addEventListener('pagehide',()=>{update();counting=false});
 return {home:()=>'',paint:view=>view.replaceChildren(),today};
})();
