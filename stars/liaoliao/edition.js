(()=>{
const root=document.documentElement,d=new Date();
if(d.getMonth()===11&&[24,25].includes(d.getDate()))root.classList.add('holiday');
document.querySelector('nav [data-route=home]').addEventListener('click',()=>window.scrollTo({top:0,behavior:'instant'}));
const home=document.querySelector('#home');
home.addEventListener('pointerleave',()=>home.style.setProperty('--inkshift','0px'));
const view=document.querySelector('#bbView');
function update(){
 const cards=view.querySelectorAll('.c-clip');
 for(const card of cards){
 const time=card.querySelector('.c-time');
 if(time&&parseInt(time.textContent,10)>=10)card.classList.add('longform');
 }
}
new MutationObserver(update).observe(view,{childList:true,subtree:true});update();
})();
