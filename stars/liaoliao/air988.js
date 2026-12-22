(()=>{
 const root=document.documentElement, hero=document.getElementById('glow85');
 const air=hero.querySelector('.dust85');
 const tree=`<path d="M-3 11Q83 8 157 55T294 70M62 22Q100 42 117 78M167 60Q210 34 241 33M28 14Q49 50 56 72" fill="none" stroke="currentColor" stroke-width="1.4"/>
 <path d="M45 17Q75 -8 117 7 96 22 45 17M80 33Q121 21 145 45 114 50 80 33M115 73Q149 75 163 111 131 104 115 73M174 56Q209 56 222 86 192 82 174 56M209 41Q216 10 254 8 233 35 209 41M239 33Q269 16 304 34 272 46 239 33M238 77Q269 76 290 105 254 97 238 77M54 65Q81 83 74 120 48 95 54 65M96 50Q77 83 95 100 111 81 96 50M282 73Q304 44 341 53 322 72 282 73"/> `;
 const orbit=`<g stroke="currentColor" fill="none"><path d="M-15 124Q86 17 346 22" opacity=".45"/><path d="M-10 101Q159 40 244 79T373 53" opacity=".22"/></g>
 <path d="M89 42q0 12 9 12-9 0-9 12 0-12-9-12 9 0 9-12M222 60q0 7 6 7-6 0-6 7 0-7-6-7 6 0 6-7"/>
 <circle cx="176" cy="39" r="2"/><circle cx="58" cy="91" r="1.6"/>`;
 const lamp=`<g stroke="currentColor" fill="none" stroke-width="1.2"><path d="M56 -4v54m-7 7q7-14 14 0M26 91q6-37 30-37t30 37Q56 96 26 91Zm12 1q1-30 18-38 17 8 18 38M56 55v37m-7 2a7 7 0 0 0 14 0"/><path d="M19 65l-8-4m86 4 8-4M28 50l-5-7m62 7 5-7"/></g><circle cx="56" cy="90" r="4"/>`;
 const motifs=[orbit,tree,lamp];
 for(const [k,art] of motifs.entries()){
   const layer=document.createElement('div');layer.className='air988 sky'+k;
   layer.innerHTML='<svg class="detail988" viewBox="0 0 360 138" fill="currentColor">'+art+'</svg>';
   if(k===0)layer.insertAdjacentHTML('beforeend','<b class="shoot988"></b>');
   if(k===2)layer.insertAdjacentHTML('beforeend','<b class="lamp988"></b>');
   for(let i=0;i<[13,7,11][k];i++){
     const mote=document.createElement('span');
     const x=[4,27,12,40,31,7,22,3,39,19,32,37,10][i];
     const y=[43,17,78,25,76,56,23,70,62,81,22,16,31][i];
     mote.style.cssText='left:'+x+'%;top:'+y+'%;--life:'+(6+(i*7)%9)+'s;--size:'+(k===0?(i%4===0?8:2):k===1?7+i%4:4+(i*7)%14)+'px;--lag:-'+(i*2.71)+'s';
     layer.append(mote);
   }
   air.append(layer);
 }
 const rim=document.createElement('div');rim.className='rim988';rim.setAttribute('aria-hidden','true');document.body.prepend(rim);
 const pause=()=>root.classList.toggle('rest988',document.hidden||!!document.querySelector('dialog[open]'));
 document.addEventListener('visibilitychange',pause);
 new MutationObserver(pause).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
 pause();
})();
