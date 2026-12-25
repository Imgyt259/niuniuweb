// 极光底图由 build_christmas.py 生成。
(() => {
  const intro = document.querySelector('#noel');
  const canvas = intro.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const home = () => /^(#\/?(home)?)?$/.test(location.hash);
  const clamp = x => Math.max(0, Math.min(1, x));
  const {dust, warmChristmas} = dayCycle;
  const trigger = document.querySelector('[data-choice=christmas]');
  const warm = () => {
    dayCycle.loadPhoto('christmas', true);
    if (!reduce.matches) warmChristmas();
  };
  for (const type of ['pointerenter', 'focus', 'pointerdown']) trigger.addEventListener(type, warm);

  const glow = document.createElement('canvas');
  glow.width = glow.height = 80;
  const brush = glow.getContext('2d');
  const palettes = {
    silver: {
      skyY:0, needles:[.64,.78,1], halo:'#cce7ff90', edge:'#95cdff00',
      chain:'#ffda90', ornament:'#cae5ff', ribbon:'#e3f0ff',
      fireworks:['#ffda96','#c1ddff','#ffbe95','#ffe2a2','#ffdd99','#addbff']
    },
    rose: {
      skyY:900, needles:[1.08,.42,.63], halo:'#ff99b690', edge:'#ff426300',
      chain:'#ffcf93', ornament:'#ff475b', ribbon:'#ffd4e0',
      fireworks:['#ffc68e','#ff8fa8','#ff5365','#ffafbd','#ffda99','#ff7387']
    }
  };
  let palette;
  function choosePalette(preview) {
    const name = preview === 'rose' || preview === 'silver'
      ? preview : Math.random() < .5 ? 'rose' : 'silver';
    intro.dataset.palette = name;
    palette = palettes[name];
    const light = brush.createRadialGradient(40,40,0,40,40,40);
    light.addColorStop(0,'white');
    light.addColorStop(.11,'#fffdf6');
    light.addColorStop(.34,palette.halo);
    light.addColorStop(1,palette.edge);
    brush.clearRect(0,0,80,80);
    brush.fillStyle = light;
    brush.fillRect(0,0,80,80);
  }
  function gleam(x,y,r) { ctx.drawImage(glow,x-r,y-r,2*r,2*r); }

  const lake = document.createElement("canvas");
  const water = lake.getContext("2d");
  let frame = 0, deadline, start, pausedAt = 0, width, height, particles;
  function resize() {
    width = innerWidth;
    height = innerHeight;
    const density = Math.min(devicePixelRatio, 1.6, 2000/Math.max(width,height));
    lake.width = Math.min(width,900);
    lake.height = Math.ceil(height*.6);
    canvas.width = width*density;
    canvas.height = height*density;
    ctx.setTransform(density,0,0,density,0,0);
    ctx.globalCompositeOperation = 'lighter';
  }
  function finish() {
    cancelAnimationFrame(frame);
    frame = 0;
    pausedAt = 0;
    clearTimeout(deadline);
    removeEventListener('resize',resize);
    if (intro.open) intro.close();
    canvas.width = canvas.height = 1;
    lake.width = lake.height = 1;
    particles = needles = pixels = lamps = null;
    tree.width = tree.height = 1;
  }
  const menu = document.querySelector('#tree-menu');
  const replay = document.querySelector('#tree-play');
  const pin = document.querySelector('#tree-pin');
  const exit = document.querySelector('#tree-exit');
  const duration = 6.8;
  let pinned, lastFrame;
  function setPinned(value) {
    pinned = value;
    intro.classList.toggle('pinned', value);
    pin.hidden = value;
    pin.textContent = '持续播放';
    exit.textContent = value ? '退出 ×' : '跳过 ›';
    clearTimeout(deadline);
    if (!value && !document.hidden) deadline=setTimeout(finish,duration*1000+200);
  }
  const bursts = [
    [1.28,.19,.32,.135], [2.05,.82,.26,.16],
    [3.04,.73,.44,.095], [3.68,.24,.23,.17],
    [4.58,.84,.30,.135], [4.99,.12,.46,.085]
  ];
  function fireworks(t) {
    const scale = Math.min(height, width*.87);
    for (const [index,[when,x,y,size]] of bursts.entries()) {
      const color = palette.fireworks[index];
      // Only loop the burst clock. Keep the tree rotation and snowfall continuous.
      const age = pinned && t >= when+1.85 ? (t-when+.62)%4.5-.62 : t-when;
      if (age < -.62 || age > 1.85) continue;
      const cx = width*x, cy = height*y, radius = size*scale;
      ctx.strokeStyle = ctx.fillStyle = color;
      if (age < 0) {
        const top = cy+age**2*height;
        ctx.globalAlpha = .86;
        gleam(cx,top,7);
        for(let i=0;i<22;i++){
          ctx.globalAlpha=.7-i*.03;
          ctx.fillRect(cx+Math.sin(i*7),top+i*i*.15,1,2);
        }
        continue;
      }
      ctx.globalAlpha = Math.exp(-age*12);
      gleam(cx,cy,radius*.55);
      const count = width<600?180:400;
      const spread = radius*(1-Math.exp(-age*2.65));
      const lag = Math.max(0,age-.08-.3*Math.exp(-age*2));
      const tail = radius*(1-Math.exp(-lag*2.65));
      ctx.lineWidth = .85;
      for(let i=0;i<count;i++){
        const [a,b,c] = particles[i];
        const angle = a*6.283+when;
        const dx = Math.cos(angle)*(.98*Math.sqrt(1-b*b));
        const dy = Math.sin(angle)*(.98*Math.sqrt(1-b*b));
        const px = cx+dx*spread, py = cy+dy*spread+radius*.16*age**2;
        ctx.globalAlpha = clamp(1.65-age*(.8+c))*(.68+.31*Math.sin(i+age*17));
        if (!ctx.globalAlpha) continue;
        ctx.beginPath();
        ctx.moveTo(px,py);
        ctx.lineTo(cx+dx*tail,cy+dy*tail+radius*.16*lag**2);
        ctx.stroke();
        ctx.fillRect(px,py,1.45,1.45);
        if(i%5===0) gleam(px,py,4);
      }
    }
  }

  // Project the fir into a small additive light buffer. One upload per frame
  // keeps thousands of needles off the Canvas drawing-command queue.
  const tree = document.createElement('canvas');
  const surface = tree.getContext('2d', {alpha:false});
  const haze = document.createElement("canvas");
  haze.width=haze.height=64;
  const blur=haze.getContext("2d");
  let needles, lamps, pixels;
  function plant() {
    const rand=Math.random, points=[];
    const compact=width<650;
    lamps=[];
    for(let level=0;level<27;level++){
      const d=(level+1)/27;
      const spokes=12+Math.floor(d*17);
      for(let j=0;j<spokes;j++){
        const a=level*2.4+6.283*(j+rand()*.4)/spokes;
        const r=(.026+.41*d**.87)*(.72+.34*rand());
        const slope=.32+.09*rand();
        const base=.005+.81*d+(rand()-.5)*.022;
        const count=(compact?32:52)*(1+3*d);
        for(let k=0;k<count;k++){
          const u=rand()**.78;
          const twig=(rand()-.5)*(.12+.12*u);
          const phi=a+.15*u+twig;
          const length=r*u;
          const y=base+length*(slope+.55*Math.abs(twig)-.08*u*u)+.012*(rand()-.5);
          points.push(length*Math.cos(phi),y,length*Math.sin(phi),rand()**3+.14,rand()*6.28);
        }
        if(rand()<.36) lamps.push([a+.15,base+r*(slope-.08),r,rand()]);
      }
    }
    needles=new Float32Array(points);
    tree.width=tree.height=compact?560:880;
    pixels=surface.createImageData(tree.width,tree.height);

  }

  function branches(t,rise) {
    const size=tree.width, buf=pixels.data;
    const turn=t*.51+.94*(1-Math.exp(-t*2));
    const sn=Math.sin(turn), cs=Math.cos(turn);
    buf.fill(0);
    const [red,green,blue]=palette.needles;
    const gain=size===560?720:1180;
    for(let i=0;i<needles.length;i+=5){
      const y=needles[i+1], phase=needles[i+4];
      const life=clamp((rise+y-1+.065)*5.5);
      if(life<=0) continue;
      const x=needles[i]*cs-needles[i+2]*sn;
      const z=needles[i]*sn+needles[i+2]*cs;
      const drift=(1-life)**2;
      const wind=Math.sin(phase+t*2);
      const px=(.5+x*(1+drift)+drift*.095*wind)*size;
      const py=(y+z*.105+drift*(.12+.09*wind))*size;
      if(px<0||py<0||px>=size-1||py>=size-1)continue;
      const col=px|0, row=py|0;
      const fx=px-col, fy=py-row;
      const strength=gain*life*needles[i+3]*(.65+z)*(.74+.26*Math.sin(t*4+phase));
      // Subpixel coverage prevents shimmer as distant needles move.
      const offset=(row*size+col)*4;
      for(let j=0;j<4;j++){
        const p=offset+(j&1)*4+(j>>1)*size*4;
        const v=strength*(j&1?fx:1-fx)*(j>1?fy:1-fy);
        buf[p]+=v*red;
        buf[p+1]+=v*green;
        buf[p+2]+=v*blue;
        buf[p+3]=255;
      }
    }
    surface.putImageData(pixels,0,0);
    ctx.globalAlpha=1;
    ctx.drawImage(tree,0,120,1200,1200);
    blur.drawImage(tree,0,0,64,64);
    ctx.globalAlpha=.66;
    ctx.drawImage(haze,0,120,1200,1200);
    // Scalloped chains of tiny champagne lights, attached to the rotating tree.
    ctx.fillStyle=palette.chain;
    for(let i=0;i<1100;i++){
      const u=i/1100, phi=u*54+turn, depth=Math.sin(phi);
      const r=(.025+.425*u)*1200;
      const x=600+r*Math.cos(phi);
      const y=129+1100*u+r*(.105*depth+.046*Math.sin(7*phi-7*turn));
      ctx.globalAlpha=clamp((rise+u-1)*8)*(.52+.46*depth);
      const size=i%12?2.4:6;
      ctx.fillRect(x,y,size,size);
      if(i%12===0)gleam(x,y,10);
    }
    for(const [a,y,r,seed] of lamps){
      const depth=Math.sin(a+turn);
      const x=600+1200*r*Math.cos(a+turn);
      const py=120+1200*(y+.105*r*depth);
      ctx.globalAlpha=clamp((rise+y-1)*6)*(.62+.36*depth)*(.74+.26*Math.sin(t*4+seed*54));
      const radius=1.6+seed**3*5;
      gleam(x,py,radius*3.1);
      ctx.fillStyle=seed<.7?'#ffce79':palette.ornament;
      ctx.beginPath();
      ctx.arc(x,py,radius,0,Math.PI*2);
      ctx.fill();
    }
  }

  function fir(t,h) {
    ctx.save();
    ctx.translate(width/2,height*.8);
    ctx.scale(h/1200,h/1200);
    ctx.translate(-600,-1320);
    const rise=1-(1-clamp(t/3.15))**1.38;
    branches(t,rise);
    // Two slightly offset filaments wind around the moving crown.
    for(let k=0;k<2;k++){
      ctx.lineWidth=k?.95:2.35;
      ctx.strokeStyle=k?'#ffe7ad':palette.ribbon;
      const end=Math.floor(720*rise);
      for(let i=0;i<=end;i++){
        const u=i/720, a=u*Math.PI*12+t*.71+k*.31;
        const r=(1-u)**.9*(559+27*Math.sin(t+u*21))+8;
        const x=600+r*Math.cos(a), y=1260-1150*u+.115*r*Math.sin(a);
        if(i%8===0){
          if(i)ctx.stroke();
          ctx.globalAlpha=(.54+.43*Math.sin(a))*(k?.62:.95);
          ctx.beginPath();
          ctx.moveTo(x,y);
        }else ctx.lineTo(x,y);
        if(i%4===0) gleam(x,y,4+3*Math.sin(i+t*4));
        if(i===end && rise<1){ctx.globalAlpha=1;gleam(x,y,39)}
      }
      ctx.stroke();
    }
    ctx.translate(600,106);
    ctx.globalAlpha=clamp((t-2.79)*3.5);
    ctx.rotate(.18*Math.sin(t*1.7));
    gleam(0,0,97+20*Math.sin(t*4));
    ctx.fillStyle='#fff';
    for(let i=0;i<8;i++){
      ctx.rotate(Math.PI/4);
      ctx.beginPath();
      ctx.moveTo(-4,0);
      ctx.lineTo(0,i%2?100:31);
      ctx.lineTo(4,0);
      ctx.fill();
    }
    ctx.restore();
  }

  // The strokes are sampled once. No glyph lookup or pixel reads per frame.
  const strokes=[];
  function prepareName(){
    if(strokes.length)return;
    for(const offset of [-100,-2]){
      const line=document.createElementNS('http://www.w3.org/2000/svg','path');
      line.setAttribute('d','M10 22 Q44 20 84 10 Q73 24 47 42 M41 36 C59 48 61 91 43 90 Q36 87 23 74');
      const len=line.getTotalLength();
      for(let i=0;i<172;i++){
        const pt=line.getPointAtLength(i*len/171);
        strokes.push([pt.x+offset,pt.y-50,Math.random()*6.28]);
      }
    }
  }
  let wishAt=-100, aim=0, tilt=0;
  function inTree(e){
    if(!intro.open||(performance.now()-start)<3150)return false;
    const h=Math.min(height*.68,width*1.01),v=(height*.8-e.clientY)/h;
    return v>=0&&v<=1.03&&Math.abs(e.clientX-width/2)<h*(.065+.36*(1-v));
  }
  canvas.onpointermove=e=>{
    aim=reduce.matches?0:e.clientX/width-.5;
    canvas.style.cursor=inTree(e)?'pointer':'default';
  };
  canvas.onpointerleave=()=>{aim=0};
  canvas.onclick=e=>{
    if(!inTree(e))return;
    if(!pinned)setPinned(true);
    prepareName();
    wishAt=(performance.now()-start)/1000;
  };
  function nameInLights(age,h){
    if(age<0||age>4.4)return;
    const u=reduce.matches?1:clamp(age/.95),fade=clamp((4.4-age)/.75);
    const scale=Math.min(width*.85,h*.98)/200;
    ctx.save();ctx.translate(width/2,height*.8-h*.54);
    ctx.globalCompositeOperation='source-over';
    ctx.fillStyle='rgba(4,12,29,'+(.73*fade*u)+')';
    ctx.fillRect(-width,-height,width*2,height*2);
    ctx.globalCompositeOperation='lighter';
    for(let i=0;i<strokes.length;i++){
      const [x,y,phase]=strokes[i];
      const q=reduce.matches?1:1-Math.pow(1-clamp((u-i/strokes.length*.38)/.62),3);
      const xx=scale*(x*q+Math.sin(phase)*52*(1-q));
      const yy=scale*(y*q+(i%95-42)*(1-q));
      ctx.globalAlpha=fade*(.62+.25*Math.cos(age*4+phase));
      gleam(xx,yy,scale*(2.9+1.4*Math.sin(phase)));
      ctx.fillStyle='#fffaee';ctx.fillRect(xx-1,yy-1,1.9,1.9);
    }
    ctx.restore();
  }
  function draw(now) {
    frame = 0;
    if (!intro.open || document.hidden) return;
    const t = (now-start)/1000;
    if (!pinned && t >= duration) return finish();
    if (pinned && now-lastFrame<1000/45) {
      frame=requestAnimationFrame(draw);
      return;
    }
    lastFrame=now;
    const h=Math.min(height*.68,width*1.01);
    const shore=height*.8;
    ctx.clearRect(0,0,width,height);
    if(dust.naturalHeight===1800){
      ctx.globalAlpha=.93+.07*Math.sin(t*2);
      const crop = Math.min(1600,Math.max(640,1600*width/height));
      ctx.drawImage(dust,(1600-crop)/2,palette.skyY,crop,900,-width*.04+width*.02*Math.sin(t*.5),0,width*1.08,shore);
    }
    fireworks(t);
    tilt+=(aim-tilt)*.085;
    ctx.save();
    ctx.translate(width/2,height*.8);ctx.rotate(tilt*.045);ctx.translate(-width/2,-height*.8);
    fir(t,h*(1+.12*Math.exp(-t*.65)));
    ctx.restore();
    nameInLights(t-wishAt,h);
    // Reflect thin strips of the rendered sky with independent ripple offsets.
    water.clearRect(0,0,lake.width,lake.height);
    water.drawImage(canvas,0,canvas.height*.2,canvas.width,canvas.height*.6,0,0,lake.width,lake.height);
    for(let i=0;i<height-shore;i+=3){
      const dx=Math.sin(i*1.74+t*3)*(.8+i*.09)+Math.sin(i*.41-t*2)*5;
      ctx.globalAlpha=.24+.34*Math.sin(i+t)**2;
      ctx.drawImage(lake,0,lake.height-i*2.8-8,lake.width,8,dx,shore+i,width,3);
    }
    for(let i=0;i<(width<600?100:245);i++){
      const [a,b,c]=particles[i];
      ctx.globalAlpha=.25+c*.55;
      const x=a*width+15*Math.sin(t+b*30), y=(b*height+t*(8+40*c))%height;
      gleam(x,y,1.5+5*c**5);
    }
    ctx.globalAlpha=1;
    frame=requestAnimationFrame(draw);
  }
  let lastTheme;
  function sync() {
    if (lastTheme === root.dataset.theme) return;
    lastTheme = root.dataset.theme;
    if (intro.open && pinned) return;
    if (!home() || root.dataset.theme !== 'christmas' || reduce.matches || !ctx) {
      if (intro.open) finish();
      return;
    }
    play(new URLSearchParams(location.search).get('intro'), false);
  }
  function play(color, keep) {
    if (!ctx || document.querySelector('dialog[open]')) return;
    menu.open=false;
    warmChristmas();
    particles = Array.from({length:640},()=>[Math.random(),Math.random(),Math.random()]);
    resize();
    addEventListener('resize',resize);
    choosePalette(color);
    plant();
    setPinned(keep);
    lastFrame=-Infinity;
    intro.showModal();
    wishAt=-100;aim=tilt=0;canvas.style.cursor='default';
    start=performance.now();
    pausedAt=document.hidden?start:0;
    if (!document.hidden) frame=requestAnimationFrame(draw);
  }
  document.addEventListener('visibilitychange', () => {
    if (!intro.open) return;
    if (document.hidden) {
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      if (!pausedAt) pausedAt = performance.now();
      clearTimeout(deadline);
    } else {
      if (pausedAt) { start += performance.now() - pausedAt; pausedAt = 0; }
      if (!pinned) {
        clearTimeout(deadline);
        deadline = setTimeout(finish, Math.max(0, duration * 1000 + 200 - (performance.now() - start)));
      }
      lastFrame = -Infinity;
      if (!frame) frame = requestAnimationFrame(draw);
    }
  });
  replay.onclick = () => play('random', true);
  menu.addEventListener('click', event => {
    const option = event.target.closest('[data-tree]');
    if (!option) return;
    menu.querySelector('summary').focus();
    play(option.dataset.tree, true);
  });
  document.addEventListener('pointerdown', event => {
    if (menu.open && !menu.contains(event.target)) menu.open=false;
  });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      menu.open=false;
      menu.querySelector('summary').focus();
    }
  });
  exit.onclick = finish;
  pin.onclick = () => { setPinned(true); exit.focus(); };
  intro.oncancel = finish;
  addEventListener('hashchange', () => { if (!home()) finish(); });
  reduce.addEventListener('change', () => { if (reduce.matches) finish(); });
  new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-theme']});
  sync();
})();
