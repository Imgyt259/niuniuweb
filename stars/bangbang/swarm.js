// 静态绘制鳞粉与翅脉。每帧只改变翼面、身体和微光的 transform / opacity。
Luna.createSwarm = (sky,dust) => {
  const {sin,cos,PI,hypot}=Math;
  // 以可飞行区域为坐标系，两侧各保留不同景深的蝶群。
  const wide=[[0,0,1],[.19,.39,.63],[.81,.58,.56],[.67,.22,.42],
    [.32,.77,.45],[.09,.69,.31],[.92,.31,.34],[.28,.24,.23],
    [.71,.79,.29],[.86,.48,.19],[.13,.48,.18],[.43,.16,.16],[.59,.87,.21]];
  const narrow=[[0,0,1],[.16,.26,.58],[.84,.74,.55],[.77,.19,.38],
    [.28,.84,.42],[.09,.6,.27],[.92,.38,.29],[.37,.16,.21]];
  let light;
  let flock=[],w,h,unit;
  const cursor={x:0,y:0,on:false};
  const mix=(a,b,k)=>a+(b-a)*k;
  function create([x,y,size],index){
    const el=document.createElement('div'),plume=document.createElement('div');
    el.className='morpho'+(size<.3?' far':'');
    if(size>=.3){plume.className='plume';el.append(plume)}
    const span=unit*size,side=span*1.38;
    el.style.width=el.style.height=side+'px';
    const layers=[];
    function paint(sideSign,part){
      const canvas=document.createElement('canvas');
      // 只分配翼面实际占用的矩形，变换原点仍在蝶身。
      const body=part===undefined;
      const width=body?44:116,height=body?80:166;
      const pivot=body?22:sideSign<0?112:4;
      const scale=span/204*Math.min(2,devicePixelRatio+.35);
      canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);
      const pct=v=>v/(204*1.38)*100+'%';
      Object.assign(canvas.style,{width:pct(width),height:pct(height),
        left:pct(102*1.38-pivot),top:pct(102*1.38-height/2),
        transformOrigin:pivot/width*100+'% 50%'});
      const c=canvas.getContext('2d');
      c.scale(canvas.width/width,canvas.height/height);
      c.translate(pivot,height/2);c.scale(sideSign,1);
      if(part===undefined)Luna.body(c);
      else{
        canvas.className='wing';
        c.drawImage(Luna.wings[(sideSign+1)/2][part],-1.6,-82,112,160);
        if(size<.45&&!part)c.drawImage(Luna.wings[(sideSign+1)/2][1],-1.6,-82,112,160);
        layers.push({canvas,sideSign,part});
      }
      el.append(canvas);
    }
    // 远景共用一张预烘焙的完整蝶纹，省去独立翅层和透明画布。
    if(size<.3){
      el.style.background='url(assets/arrival.webp) center / 72.46% auto no-repeat';
    }else{
      for(const sign of [-1,1]){paint(sign,0);if(size>=.45)paint(sign,1)}
      paint(1);
    }
    sky.append(el);
    if(!index)el.classList.add('lit');
    return {el,plume,layers,side,span,size,index,cx:w*x,cy:h*y,
      t:index*2.39,phase:index*1.7,angle:0,attractX:0,attractY:0};
  }
  function resize(width,height,area){
    light=Luna.corner(area);
    if(w===width&&h===height&&flock[0].el.parentNode===sky)return;
    w=width;h=height;
    unit=Math.min(235,w<768?w*.28:w*.139,h*.31);
    sky.replaceChildren();
    flock=(w<768?narrow:wide).map(create);
    const ratio=Math.min(devicePixelRatio,1.25,Math.sqrt(1800000/(w*h)));
    dust.width=w*ratio;dust.height=h*ratio;
    dust.style.height=h+'px';
    const c=dust.getContext('2d');
    c.scale(ratio,ratio);
    for(let i=0;i<Math.min(2200,w*h/1200);i++){
      c.fillStyle='rgba(240,244,255,'+(.032+Math.random()**3*.25)+')';
      c.beginPath();c.arc(Math.random()*w,Math.random()*h,Math.random()**4*1.25+.3,0,2*PI);c.fill();
    }
  }
  function nearest(p,exclude){
    let best,dist=Infinity;
    for(const b of flock){
      if(b===exclude||b.size<.4)continue;
      const d=(b.x-p.x)**2+(b.y-p.y)**2;
      if(d<dist){best=b;dist=d}
    }
    return best;
  }
  function roam(b,dt,near,flight){
    b.t+=dt;
    const t=b.t,dir=b.cx<w/2?1:-1;
    const drift=t*(.41+.018*b.index);
    let x=b.cx+dir*w*(.042*sin(drift)+.012*sin(t*1.53));
    let y=b.cy+h*(.068*sin(drift*1.6)+.014*cos(t*1.76));
    b.alpha=.28+b.size*.86+.09*cos(drift);
    b.z=.9+.14*sin(t*.87);
    if(!b.index){
      x=light.x+unit*.047*sin(b.t*1.1);y=light.y+unit*.04*cos(b.t*1.6);
      b.z=.91;b.alpha=1;
    }
    const gain=near===b&&!flight?Math.min(.07,11/(hypot(cursor.x-x,cursor.y-y)+1)):0;
    const damp=dt?1-Math.exp(-dt*5):1;
    b.attractX=mix(b.attractX,(cursor.x-x)*gain,damp);
    b.attractY=mix(b.attractY,(cursor.y-y)*gain,damp);
    b.x=x+b.attractX;b.y=y+b.attractY;
    b.alpha*=Math.min(1,Math.max(0,(h-b.y)/Math.max(28,b.span)));

    if(flight&&b.index){
      const k=Math.max(0,(flight.pull-b.index%4*.07)/(1-b.index%4*.07));
      b.x+=dir*w*.034*sin(PI*k);
      b.y-=h*(.055+.025*(b.index%3))*k;
    }
    const angle=!b.index ? .22+.14*sin(t):dir*(.52+.35*cos(drift))+.21*sin(t*1.36);
    b.angle+=Math.atan2(sin(angle-b.angle),cos(angle-b.angle))*damp;
  }
  function draw(b,dt,seeking){
    b.phase+=dt*((seeking?7.1:b.index?7.4-b.size:4.5)+1.95*sin(b.t*1.44));
    const beat=(.5+.5*sin(b.phase))**2.35;
    const spread=b.size<.3 ? .96-.56*beat : 1;
    b.el.style.transform='translate3d('+(b.x-b.side/2)+'px,'+(b.y-b.side/2)+'px,0) rotate('+b.angle+'rad) scale('+(b.z*spread)+','+b.z+')';
    b.el.style.opacity=seeking?1:Math.min(1,b.alpha);
    if(b.size>=.3){
      b.plume.style.transform='translateY('+(-5-6*beat)+'%) scale('+(1+beat*.15)+')';
      b.plume.style.opacity=.94-.42*beat;
    }
    for(const {canvas,part,sideSign} of b.layers){
      const fold=.19+beat*(part?1.04:.84)+sideSign*.225*sin(b.t*.8)+(part?0:.1*cos(b.phase));
      canvas.style.transform='skewY('+(sideSign*sin(fold)*(.27*sin(b.t)-.14))+'rad) scaleX('+cos(fold)+')';
      canvas.style.opacity=Math.min(1,1.01-.38*sin(fold)**2+sideSign*.055);
    }
  }
  function tick(dt,flight){
    const near=cursor.on&&!flight?nearest(cursor):null;
    for(const b of flock){
      const selected=flight?.up.b===b||flight?.down?.b===b;

      // 小蝶合并前后翅，隔帧更新，仍按真实时间推进。
      b.elapsed=(b.elapsed||0)+dt;
      if(dt&&!selected&&b.size<.45&&b.elapsed<(b.size<.25 ? .048:.031))continue;
      if(!selected)roam(b,b.elapsed,near,flight);
      else b.t+=dt;
      draw(b,b.elapsed,selected);b.elapsed=0;
    }
  }
  function depart(){
    for(const b of flock){
      if(b.el.dataset.motion)continue;
      const dx=(b.cx<w/2?-1:1)*w*.08;
      b.el.animate([{transform:b.el.style.transform,opacity:b.alpha},
        {transform:'translate('+dx+'px,'+(-h*.17)+'px) '+b.el.style.transform,opacity:0}],
        {duration:970+b.index%4*120,easing:'ease-out',fill:'forwards'});
    }
  }
  return {depart,resize,tick,nearest,cursor};
};
