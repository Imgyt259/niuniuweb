// 光学效果预绘在小画布上，接触时只缩放与淡出。
let prismTexture;
Luna.prism=()=>{
  const map=document.createElement('canvas'),c=map.getContext('2d');
  map.width=map.height=900;map.className='flare';map.setAttribute('aria-hidden','true');
  if(prismTexture){c.drawImage(prismTexture,0,0);return map}
  prismTexture=map;
  c.translate(450,450);c.globalCompositeOperation='lighter';
  const rand=Luna.random;
  function streak(x,y,w,h,a,color,opacity){
    c.save();c.translate(x,y);c.rotate(a);c.scale(w,h);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color);g.addColorStop(.32,color+'65');g.addColorStop(1,color+'00');
    c.globalAlpha=opacity;c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
  }
  streak(-132,-103,318,170,.61,'#369ff0',.56);
  streak(48,11,268,128,.28,'#ffc384',.44);
  for(let i=0;i<74;i++){
    const a=rand()*6.28,r=42+rand()*139;
    streak(r*Math.cos(a),r*Math.sin(a),r*.85,2+rand()*18,a,rand()>.46?'#ffc477':'#77d4ff',.035+rand()*.15);
  }
  for(const [x,y,s] of [[-130,-100,1],[113,107,.69],[205,101,.52],[-162,2,.44]]){
    ['#ff8245','#fff76c','#33e7ff','#5593ff','#935ee7'].forEach((color,i)=>{
      streak(x+i*8*s,y+i*5*s,(26+Math.abs(y)*.21)*s,12*s,x<0?.71:.43,color,.35);
    });
  }
  // 斜入射光在镜片边缘形成不连续的青蓝与琥珀弧光。
  for(const [x,y,r,start,end] of [[-104,-88,58,3.45,5.9],[76,55,74,.2,1.45],[2,3,154,2.82,3.95]]){
    for(let i=0;i<54;i++){
      const t=i/53,a=start+(end-start)*t;
      const rr=r*(.92+.08*Math.sin(t*6));
      const px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr;
      streak(px,py,21,9,a+1.57,i<24?'#57daff':'#ffbe6b',.027*Math.sin(t*Math.PI));
      if(rand()>.73)streak(px,py,4,1.3,a+1.57,'#ffe6b4',rand()*.66);
    }
  }
  streak(-88,-59,236,33,.63,'#68cfff',.34);
  streak(92,29,234,23,.23,'#ffbb73',.25);
  for(let i=0;i<270;i++){
    const a=rand()*6.28,r=25+rand()**2*216;
    streak(r*Math.cos(a),r*Math.sin(a),1+rand()**3*10,1+rand()*1.5,a,'#ffdf9d',rand());
  }
  streak(0,0,180,4,-.17,'#fff5dc',.64);
  streak(0,0,105,94,0,'#ffc374',.89);
  streak(0,0,49,49,0,'#fff8d9',1);
  return map;
};

Luna.trace=(from,to)=>{
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.classList.add('arc');svg.setAttribute('aria-hidden','true');
  const cx=from.x+(to.x-from.x)*.18,cy=from.y+(to.y-from.y)*.86;
  svg.innerHTML='<defs><linearGradient id="tail" x2="0" y2="1"><stop stop-color="#fff5da"/><stop offset="1" stop-color="#edcd94" stop-opacity="0"/></linearGradient></defs>'+
    '<path fill="none" stroke="url(#tail)" d="M'+from.x+' '+from.y+' Q'+cx+' '+cy+' '+to.x+' '+to.y+'"/>';
  return svg;
};

// 对齐旋转后照片左下角。
Luna.corner=({x,y,width,height,scale=1,tilt=-.18})=>{
  const dx=-.49*width*scale,dy=.47*height*scale;
  return {x:x+dx*Math.cos(tilt)-dy*Math.sin(tilt),y:y+dy*Math.cos(tilt)+dx*Math.sin(tilt)};
};
