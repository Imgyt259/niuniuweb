// Coordinates measured on the 1536 × 1024 four-pose illustration.
window.arrivalFrames={G:[[212,20,380],[579,382,763]],H:[[964,764,1103],[1335,1104,1525]]};
window.petFrame=(k,i)=>{
 const f=arrivalFrames[k]?.[i];
 return f?((f[0]-512)/512*100)+'% 0%':(i%3*50)+'% '+(Math.floor(i/3)*100)+'%';
};
window.fitLiaoPet=(k,i,z=1)=>{
 if(k==='A')return 'background-size:300% 100%!important;transform-origin:50% 34%;transform:translate('+[-3,-5,-3][i]+'%,8%) scale('+(z===1?.78:1.02)+');mask-image:linear-gradient(black 78%,transparent 98%)';
 if(arrivalFrames[k]){
   const [center,left,right]=arrivalFrames[k][i];
   const l=(512+left-center)/10.24,r=(512-right+center)/10.24;
   return 'background-size:150% 100%!important;background-repeat:no-repeat;background-position:'+petFrame(k,i)+';clip-path:inset(0 '+r+'% 0 '+l+'%);transform-origin:50% 3%;transform:scale('+(z===1?1.018:z)+')'
 }
 if(k==='C')return 'transform-origin:50% 0;transform:translateX('+([0,0,7,0,2,2][i]*z)+'%) scale('+z+')';
 const scale=z>1?1.16:1;
 return 'transform-origin:50% 52%;transform:translateX('+({A:[-5,-6,0],B:[-5,-1],D:[-4,0],E:[0,-5],F:[0,0]}[k][i]*scale)+'%) scale('+scale+');mask-image:linear-gradient(black 77%,transparent 88%)'
};
window.liaoLooks=[{"id":"BV1hPmXzTERa","ts":[603.5,605.65],"title":"白裙长靴","labels":["进门","侧头笑"],"k":"G","hold":{},"full":true},{"id":"BV1hPmXzTERa","ts":[1.02,3.02],"title":"牛仔裤","labels":["挎包","敬礼"],"k":"H","hold":{},"full":true},{"id":"BV1xhUvzUEYL","ts":[993,921,963,912,915,954],"title":"阔腿裤","labels":["举拳","叉腰","伸手","遮眉","抬手","屈臂"],"k":"C","hold":{},"full":true},{"id":"BV1xqUqzpEXv","ts":[35,59,61],"title":"白羽绒服","labels":["拨发","眨眼比耶","点下巴"],"k":"A","hold":{},"full":false},{"id":"BV1QommzxEud","ts":[44,48.55],"title":"针织衫","labels":["浅笑","拢发"],"k":"B","hold":{},"full":false},{"id":"BV1PrUjzFE2L","ts":[26,3],"title":"小立领","labels":["微笑","握拳"],"k":"D","hold":{},"full":false},{"id":"BV1EuU5z5EV7","ts":[13,20.85],"title":"圆框眼镜","labels":["浅笑","捂嘴笑"],"k":"E","hold":{},"full":false},{"id":"BV14rUTzMEaY","ts":[8,11],"title":"灰卫衣","labels":["大笑","抿嘴"],"k":"F","hold":{},"full":false}];
