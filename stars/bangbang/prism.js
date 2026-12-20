// 光晕与色散纹理由原有绘制程序预渲染，三处共用同一张透明底图。
Luna.prism=()=>{
  const flare=document.createElement('i');
  flare.className='flare';
  flare.setAttribute('aria-hidden','true');
  return flare;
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
