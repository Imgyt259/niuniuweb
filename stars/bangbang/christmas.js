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
    if (!reduce.matches) warmChristmas();
  };
  for (const type of ['pointerenter', 'focus', 'pointerdown']) trigger.addEventListener(type, warm);

  const glow = document.createElement('canvas');
  glow.width = glow.height = 80;
  const brush = glow.getContext('2d');
  const palettes = {
    ice: {
      skyY:3600, needles:[.69,.86,.96], halo:'#d6f5ff88', edge:'#b0dbe600',
      chain:'#e9fcff', ornament:'#92c6d8', ribbon:'#ebf8ff',
      fireworks:['#a8d9dc','#ecfaff','#c9c1e3','#cffaf3','#f4eaff','#bed5e8']
    },
    violet: {
      skyY:1800, needles:[.81,.54,1.17], halo:'#c6aaff99', edge:'#aa68ff00',
      chain:'#f8eccf', ornament:'#ab83ff', ribbon:'#e5e1ff',
      fireworks:['#c5aeff','#a4dbff','#ffe0b1','#f9cdff','#d7cdff','#b3c6ff']
    },
    ruby: {
      skyY:2700, needles:[1.22,.27,.31], halo:'#ffa06485', edge:'#ff391300',
      chain:'#ffe399', ornament:'#ff3553', ribbon:'#ffdfa3',
      fireworks:['#ffd08b','#ff7871','#ffc996','#ff4d65','#ffdb98','#ff8476']
    },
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
    const names=Object.keys(palettes);
    const name=names.includes(preview)?preview:names[Math.floor(Math.random()*names.length)];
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
    const density = Math.min(devicePixelRatio,1.6,2000/Math.max(width,height));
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
    particles = wings = needles = pixels = lamps = null;
    tree.width = tree.height = glass.width = glass.height = 1;
  }
  const menu = document.querySelector('#tree-menu');
  const replay = document.querySelector('#tree-play');
  const pin = document.querySelector('#tree-pin');
  const exit = document.querySelector('#tree-exit');
  const duration = 8.4;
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

  // Each particle keeps a second destination on a veined butterfly wing.
  // Cubic silhouette in tree coordinates. The light texture and drifting
  // particles share the same outline, so the seams stay aligned in flight.
  const curves=[
    [0,0,.08,-.19,.395,-.458,.425,-.364],
    [.425,-.364,.43,-.316,.377,-.25,.361,-.175],
    [.361,-.175,.34,-.13,.38,-.048,.203,-.006],
    [.203,-.006,.359,.006,.286,.08,.30,.121],
    [.30,.121,.265,.14,.30,.211,.24,.214],
    [.24,.214,.205,.279,.163,.235,.134,.276],
    [.134,.276,.032,.29,.009,.094,0,.01]
  ];
  const glass=document.createElement('canvas');

  function paintWing(){
    glass.width=552;
    glass.height=960;
    const g=glass.getContext('2d');
    g.translate(0,504);
    g.scale(1200,1200);
    g.beginPath();
    g.moveTo(0,0);
    for(const curve of curves) g.bezierCurveTo(...curve.slice(2));
    g.closePath();
    const tint=palette.ornament;
    const gradient=g.createRadialGradient(0,0,0,0,0,.54);
    gradient.addColorStop(0,'#ffffff');
    gradient.addColorStop(.14,'#f3f8ffed');
    gradient.addColorStop(.34,tint+'50');
    gradient.addColorStop(.68,tint+'19');
    gradient.addColorStop(1,tint+'04');
    g.fillStyle=gradient;
    g.fill();
    g.strokeStyle='#f7fbff50';
    g.lineWidth=.002;
    g.stroke();
    g.clip();
    // Tapered wing cells split the light into translucent panes. Bake once.
    const veins=[[.42,-.38],[.404,-.32],[.365,-.24],[.354,-.17],
      [.334,-.099],[.285,-.04],[.214,-.008],[.293,.045],[.298,.121],
      [.271,.17],[.238,.215],[.174,.255],[.127,.274],[.074,.237],[.04,.165]];
    for(let i=1;i<veins.length;i++){
      const [x,y]=veins[i-1], [u,v]=veins[i];
      const bend=i<7?-.045:.036;
      const pane=g.createLinearGradient(0,0,x,y);
      pane.addColorStop(0,'#fff9');
      pane.addColorStop(.35,i%3?'#effaff65':'#abb9e62d');
      pane.addColorStop(.64,i%2?tint+'69':'#13295377');
      pane.addColorStop(.94,'#04081899');
      pane.addColorStop(1,'#e2f3ff90');
      g.beginPath();
      g.moveTo(.009,0);
      g.quadraticCurveTo(x*.52+bend,y*.42,x*.96,y*.96);
      g.quadraticCurveTo((u+x)*.53,(v+y)*.53,u*.94,v*.94);
      g.quadraticCurveTo(u*.52+bend,v*.42,.009,0);
      g.fillStyle=pane;
      g.fill();
      g.strokeStyle='#effaffac';
      g.lineWidth=.0011;
      g.stroke();
      for(let j=0;j<64;j++){
        const p=Math.random(), d=.32+.68*Math.random();
        const ex=x+(u-x)*p,ey=y+(v-y)*p;
        g.beginPath();
        g.moveTo(.008,0);
        g.quadraticCurveTo(ex*.52+bend,ey*.42,ex*d,ey*d);
        g.lineWidth=.0002+Math.random()**6*.0014;
        g.strokeStyle=j%3?'#edfcff21':'#02082241';
        g.stroke();
      }
    }
    // Etched scales and chipped sections around the outer margins.
    for(let i=0;i<4200;i++){
      const curve=curves[i%curves.length], u=Math.random(), v=1-u;
      const d=1-.18*Math.random()**2;
      const edge=k=>d*(v**3*curve[k]+3*v*v*u*curve[k+2]+3*v*u*u*curve[k+4]+u**3*curve[k+6]);
      const x=edge(0), y=edge(1);
      g.beginPath();
      g.ellipse(x,y,.0006+.008*Math.random()**5,.0004+.002*Math.random(),Math.atan2(y,x),0,6.283);
      g.fillStyle=i%3?'#effaff9c':'#000318c9';
      g.fill();
      if(i%7===0){
        g.globalCompositeOperation='destination-out';
        g.beginPath();
        g.arc(x,y,.002+.013*Math.random()**4,0,6.283);
        g.fill();
        g.globalCompositeOperation='source-over';
      }
    }
    // Broken glints and dark inclusions along the cut edges.
    for(let j=0;j<1250;j++){
      const x=Math.random()*.425,y=Math.random()*.72-.40;
      const radius=.004+.031*Math.random()**3;
      g.fillStyle=j%3===0?'#03071bd9':'#dcedff46';
      g.beginPath();
      g.moveTo(x,y);
      g.lineTo(x+radius,y-radius*.5);
      g.lineTo(x+.004,y+.006);
      g.fill();
    }
    for(let i=0;i<3100;i++){
      const x=Math.random()*.435, y=Math.random()*.76-.42;
      const r=.00045+.0037*Math.random()**7;
      g.fillStyle=i%4?'#ffffff8a':tint;
      g.beginPath();
      g.arc(x,y,r,0,Math.PI*2);
      g.fill();
    }

  }
  // Downsample the original wing once per palette for the smaller butterflies.
  const smallWing=document.createElement('canvas');
  smallWing.width=64;
  smallWing.height=112;
  function flock(t,h,front){
    const count=width<650?8:14;
    for(let i=0;i<count;i++){
      const level=(i+.5)/count;
      const birth=impact+.15+level*1.9;
      const age=t-birth;
      if(age<=0)continue;
      const angle=i*2.4+age*(.49+.19*Math.sin(i));
      const z=Math.sin(angle);
      if((z>0)!==front)continue;
      const depth=.5+.5*z;
      const emerge=smooth(age/.86);
      const radius=.41*(1-level)+.05+emerge*(.12+.05*Math.sin(age*1.6+i));
      const x=width*.5+h*radius*Math.cos(angle);
      const y=height*.8-h*(.11+.8*level+.045*Math.sin(age*2+i)+.06*emerge-.05*z);
      const size=h*(.039+.039*depth)*(.9+.15*Math.cos(i*3));
      const flap=.26+.74*Math.abs(Math.sin(t*5.2+i));
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(.46*Math.sin(angle*2)+.27*Math.cos(age*2));
      ctx.globalAlpha=emerge*(.5+.48*depth);
      gleam(0,0,size*.35);
      for(const side of [-1,1]){
        ctx.save();
        ctx.scale(side*flap,1);
        ctx.drawImage(smallWing,0,-size*.53,size*.58,size);
        ctx.restore();
      }
      ctx.restore();
    }
  }
  function wingMap(count) {
    const map=new Float32Array(count*2);
    for(let j=0;j<count;j++){
      const side=j%2?1:-1;
      const curve=curves[Math.floor(Math.random()*curves.length)];
      let u=Math.random();
      if(j%5===0)u=Math.round(u*5)/5;
      const v=1-u;
      const r=j%3===0?.98+.02*Math.random():Math.sqrt(Math.random());
      for(let axis=0;axis<2;axis++){
        const edge=v**3*curve[axis]+3*v*v*u*curve[axis+2]+3*v*u*u*curve[axis+4]+u**3*curve[axis+6];
        map[j*2+axis]=(axis?1:side)*r*edge;
      }
    }
    return map;
  }

  // Light travels down several independent ribbons. Dust follows the same
  // curves with a little lag instead of sitting at fixed points on a line.
  function stardust(t,fade){
    const span=width<650?980:2150;
    const wave=(u,j)=>u*265+Math.sin(u*13-t*1.65+j*.43)*105*Math.min(1,u*3);
    for(let j=0;j<7;j++){
      const head=(1+t*.38+j*.29)%1;
      const band=ctx.createLinearGradient(0,0,-span,0);
      band.addColorStop(0,palette.ribbon);
      band.addColorStop(Math.max(0,head-.16),palette.ornament+'44');
      band.addColorStop(head,'#f1fbff');
      band.addColorStop(Math.min(1,head+.045),palette.ornament+'80');
      band.addColorStop(1,palette.edge);
      ctx.strokeStyle=band;
      ctx.beginPath();
      for(let i=0;i<=110;i++)ctx.lineTo(-span*i/110,wave(i/110,j));
      ctx.globalAlpha=fade*.075;
      ctx.lineWidth=16;
      ctx.stroke();
      ctx.globalAlpha=fade*.4;
      ctx.lineWidth=j%2?.7:1.25;
      ctx.stroke();
      gleam(-span*head,wave(head,j),25);
    }
    for(let i=0;i<440;i++){
      const [a,b,c]=particles[i];
      const u=(1+a+t*(.12+b*.12))%1;
      const x=-u*span, y=wave(u,i%7)+(b-.5)*(35+u*128);
      ctx.globalAlpha=fade*(1-u)*(.35+c*.65);
      gleam(x,y,3+c**6*20);
      if(i%13===0)shard(x,y,6+c*18,a*9+t*2,palette.ornament);
    }
  }

  function shard(x,y,r,a,tint){
    const dx=r*Math.cos(a),dy=r*Math.sin(a);
    ctx.fillStyle=tint;
    ctx.beginPath();
    ctx.moveTo(x-dx,y-dy);
    ctx.lineTo(x+dy*.56,y-dx*.56);
    ctx.lineTo(x+dx,y+dy);
    ctx.fill();
    ctx.fillStyle='#ebfaff';
    ctx.beginPath();
    ctx.moveTo(x-dx,y-dy);
    ctx.lineTo(x-dy*.22,y+dx*.22);
    ctx.lineTo(x+dx,y+dy);
    ctx.fill();
  }

  function wingLight(t,side,fade){
    // Refraction moves from thorax to outer edge through the glass mask.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0,0);
    for(const curve of curves)ctx.bezierCurveTo(...curve.slice(2).map(v=>1200*v));
    ctx.clip();
    const x=((t*.5+side*.07)%1)*940-190;
    const light=ctx.createLinearGradient(x-115,0,x+115,55);
    light.addColorStop(0,palette.edge);
    light.addColorStop(.36,palette.ornament+'42');
    light.addColorStop(.5,'#ddecff99');
    light.addColorStop(.54,'#bce7ff55');
    light.addColorStop(1,palette.edge);
    ctx.globalAlpha=fade*.33;
    ctx.fillStyle=light;
    ctx.fillRect(0,-504,552,960);
    for(let i=0;i<95;i++){
      const [a,b,c]=particles[i];
      const u=(1+t*.45+a)%1;
      const angle=b*2.19-1.03;
      ctx.globalAlpha=fade*Math.sin(Math.PI*u)*.66;
      gleam(Math.cos(angle)*u*620,Math.sin(angle)*u*620,3+9*c*c);
    }
    ctx.restore();
    for(let i=0;i<225;i++){
      const [a,b,c]=particles[i+(side===1?140:280)];
      const u=(1+a+t*.26)%1;
      const theta=b*1.9-1;
      const radius=180+u*445;
      ctx.globalAlpha=fade*Math.sin(u*Math.PI)*(.38+.5*Math.sin(6*t+i)**2);
      shard(radius*Math.cos(theta),radius*Math.sin(theta),2+c**4*23,t*2+a*9,palette.ornament);
    }
  }
  function spirit(t,morph,flap) {
    const fade=smooth((morph-.32)/.68);
    ctx.save();
    ctx.translate(600,744);
    stardust(t,fade);
    ctx.strokeStyle=palette.ribbon;
    ctx.globalAlpha=fade;
    for(const side of [-1,1]){
      ctx.save();
      ctx.scale(side*flap,1);
      ctx.drawImage(glass,0,-504);
      wingLight(t,side,fade);
      ctx.restore();
      // Fine tapered feelers, with a small glint at each tip.
      const tip=83+5*Math.sin(t*2+side);
      ctx.globalAlpha=fade*.82;
      ctx.fillStyle=palette.ribbon;
      ctx.beginPath();
      ctx.moveTo(side*2,-36);
      ctx.bezierCurveTo(side*26,-94,side*23,-152,side*tip,-178);
      ctx.bezierCurveTo(side*25,-150,side*29,-92,side*5,-36);
      ctx.fill();
      gleam(side*tip,-178,8);
      ctx.globalAlpha=fade;
    }
    // The wing roots show through the cut crystal. Match the facets to the
    // current lights, so each colourway gets its own reflected highlights.
    ctx.globalAlpha=fade*.32;
    gleam(0,0,89);
    ctx.globalCompositeOperation='source-over';
    for(const side of [-1,1]){
      ctx.save();
      ctx.scale(side,1);
      ctx.globalAlpha=fade*.88;
      const facet=ctx.createLinearGradient(0,-45,11,69);
      facet.addColorStop(0,palette.ribbon);
      facet.addColorStop(.26,side>0?palette.ornament:palette.chain);
      facet.addColorStop(.53,side>0?palette.chain:palette.ornament);
      facet.addColorStop(1,palette.ribbon);
      ctx.fillStyle=facet;
      ctx.beginPath();
      ctx.moveTo(0,-44);
      ctx.lineTo(7,-34);
      ctx.lineTo(5,-26);
      ctx.lineTo(12,-10);
      ctx.lineTo(6,9);
      ctx.quadraticCurveTo(9,39,0,79);
      ctx.lineTo(0,8);
      ctx.lineTo(0,-9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha=fade;
    ctx.fillStyle='#fffdf7';
    ctx.beginPath();
    ctx.moveTo(0,-29);
    ctx.lineTo(5,-10);
    ctx.lineTo(0,8);
    ctx.lineTo(-5,-10);
    ctx.fill();
    ctx.globalCompositeOperation='lighter';
    gleam(0,-36,12);
    gleam(0,8,10);
    ctx.restore();
  }

  const smooth = x => clamp(x)**2*(3-2*clamp(x));
  // Both the opening and a deliberate tree tap finish on the lit fir.
  const release=1.48, impact=2.85, formed=5.1;
  let wings, replayAt, pointerX=0, tilt=0;
  function flight(t) {
    const enter=replayAt===0?1:smooth((t+.95)/.95);
    return enter*(1-smooth((t-release)/(impact-release)));
  }
  // The final sparks light the crescent at the tip.
  function moon(t,rise,morph) {
    morph=1-rise*(1-morph);
    ctx.save();
    ctx.translate(600,60+65*(1-rise));
    ctx.rotate(-.35+.12*Math.sin(t));
    const radius=48+10*Math.cos(t*1.5);
    ctx.globalAlpha=.42*(1-morph);
    gleam(0,0,185+190*Math.exp(-Math.abs(t-formed)*6));
    ctx.globalAlpha=.98*(1-morph);
    ctx.fillStyle=palette.ribbon;
    ctx.beginPath();
    ctx.arc(0,0,radius,.29*Math.PI,1.71*Math.PI);
    ctx.quadraticCurveTo(-radius*1.35,0,.613*radius,.79*radius);
    ctx.fill();
    ctx.translate(18,0);
    gleam(0,0,45);
    for(let j=0;j<4;j++){
      ctx.rotate(Math.PI/2);
      ctx.beginPath();
      ctx.moveTo(-4,0);
      ctx.lineTo(0,j%2?31:18);
      ctx.lineTo(4,0);
      ctx.fill();
    }
    ctx.restore();
  }

  // Shared path for the two wing tips, their afterglow and the moving needles.
  // Coordinates are fractions of the tree buffer. The streams meet at its foot.
  const base=.91;
  function stream(t,side,offset,out){
    if(t<impact){
      const u=clamp((t-release)/(impact-release));
      const v=1-u;
      out.x=side*(.37*v*v+.97*u*v+.72*u*u*v);
      out.y=.21+.70*smooth(u)+offset*.04;
      out.mirror=out.y;
    }else{
      const u=clamp((t-impact)/(formed-impact-.24));
      const angle=10*Math.PI*u+offset;
      const radius=.44*(1-u)**.87*(1-Math.exp(-u*35));
      out.x=side*radius*Math.cos(angle);
      const center=base-.935*u;
      out.y=center+.12*side*radius*Math.sin(angle);
      out.mirror=2*center-out.y;
    }
  }
  function trails(t){
    const head={};
    ctx.save();
    for(const side of [-1,1]){
      for(let j=0;j<5;j++){
        const offset=(j-2)*.085;
        ctx.strokeStyle=j===2?palette.ribbon:palette.ornament;
        for(let k=0;k<52;k++){
          const time=t-k*.009;
          if(time<release)break;
          stream(time,side,offset,head);
          const x=600+1200*head.x,y=120+1200*head.y;
          const weight=(1-k/52)*smooth((time-release)/.32)*smooth((formed-time)/.31);
          if(k){
            ctx.globalAlpha=weight*(j===2?.95:.46);
            ctx.lineWidth=(j===2?6:2)*weight+.1;
            ctx.lineTo(x,y);
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.moveTo(x,y);
          if(j===2){
            ctx.globalAlpha=weight*(k?.13:.86);
            gleam(x,y,k?36:83);
          }
        }
      }
    }
    ctx.restore();
  }

  // Sample by phase once per frame instead of evaluating the helix per needle.
  const paths=Array.from({length:1024},()=>({}));
  function branches(t,rise,morph) {
    const size=tree.width, buf=pixels.data;
    const turn=tilt*.45+(t+replayAt)*.51;
    const sn=Math.sin(turn), cs=Math.cos(turn);
    buf.fill(0);
    const [red,green,blue]=palette.needles;
    const life=(.55+.45*rise)*(1-.64*Math.exp(-((t-impact)**2)/.095));
    const gain=(size===560?720:1180)*(1-.975*morph);
    const flap=.98-.29*Math.sin(3.45*t)**4;
    if(t>=release && rise<1){
      for(let k=0;k<paths.length;k++){
        const phase=k*6.283/paths.length;
        stream(t-phase*.058,1,(phase-3.14)*.13,paths[k]);
      }
    }
    const scatter=t<0?4*morph*(1-morph):0;
    const count=morph<1?needles.length:0;
    for(let i=0;i<count;i+=5){
      const y=needles[i+1], phase=needles[i+4];

      const x=needles[i]*cs-needles[i+2]*sn;
      const z=needles[i]*sn+needles[i+2]*cs;

      let px=.5+x, py=y+z*.105;
      if(t<0 && morph>0){
        const j=i/5*2;
        px+=morph*(.5+wings[j]*flap-px)+scatter*.3*Math.sin(phase+t*2);
        py+=morph*(.52+wings[j+1]+.004*Math.sin(phase+t*2)-py)+scatter*.26*Math.cos(phase);
      }else if(t>=release && rise<1){
        const j=i/5*2, wx=wings[j], wy=wings[j+1];
        const lag=phase*.058;
        const time=t-lag;
        const side=wx<0?-1:1;
        const head=paths[Math.floor(phase*paths.length/6.283)];
        // Detach the outer scales first. Keep each particle on its own side
        // through the collision, then deposit it at the height of its branch.
        const detach=smooth((time-release+Math.abs(wx)*.85-.34)/.78);
        const settle=smooth((time-impact-.04-1.43*(1-y))/.42);
        const spread=(.014+.064*needles[i+3])*(.3+.7*clamp(Math.abs(time-impact)*4));
        const dx=side*head.x+spread*Math.sin(phase*23+t*4);
        const dy=(side<0?head.mirror:head.y)+spread*Math.cos(phase*17+t*3);
        const sx=wx*flap*(1-detach)+dx*detach;
        const sy=(.52+wy)*(1-detach)+dy*detach;
        px=.5+sx+(x-sx)*settle;
        py=sy+(py-sy)*settle;
      }
      px*=size;
      py*=size;
      if(px<0||py<0||px>=size-1||py>=size-1)continue;
      const col=px|0, row=py|0;
      const fx=px-col, fy=py-row;
      const strength=gain*life*needles[i+3]*(.65+z*(1-morph))*(.74+.26*Math.sin(t*4+phase));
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
    if(morph<1)surface.putImageData(pixels,0,0);
    if(morph>0){
      ctx.save();
      const sweep=smooth(t/1.55);
      const pose=morph*(1-smooth((t-1.35)/.85));
      ctx.translate(600+pose*(width>height?150:32)*(sweep*2-1),744+65*pose*Math.cos(t*2.5));
      ctx.rotate(pose*(-.18+.045*Math.sin(t)));
      const zoom=1+pose*((width>height?.23:-.12)-.24*(1-sweep));
      ctx.scale(zoom,zoom);
      ctx.translate(-600,-744);
    }
    if(morph<1){
      ctx.globalAlpha=1;
      ctx.drawImage(tree,0,120,1200,1200);
      blur.drawImage(tree,0,0,64,64);
      ctx.globalAlpha=.66;
      ctx.drawImage(haze,0,120,1200,1200);
    }
    if(morph>0){
      if(morph>.32)spirit(t,morph,flap);
      ctx.restore();
    }
    if(morph>.98 || rise<=0)return;
    const lit=rise;
    // Scalloped chains of tiny champagne lights, attached to the rotating tree.
    ctx.fillStyle=palette.chain;
    for(let i=0;i<1100;i++){
      const u=i/1100, phi=u*54+turn, depth=Math.sin(phi);
      const r=(.025+.425*u)*1200;
      const x=600+r*Math.cos(phi);
      const y=129+1100*u+r*(.105*depth+.046*Math.sin(7*phi-7*turn));
      ctx.globalAlpha=(1-morph)*clamp((lit+u-1)*8)*(.52+.46*depth);
      const size=i%12?2.4:6;
      ctx.fillRect(x,y,size,size);
      if(i%12===0)gleam(x,y,10);
    }
    for(const [a,y,r,seed] of lamps){
      const depth=Math.sin(a+turn);
      const x=600+1200*r*Math.cos(a+turn);
      const py=120+1200*(y+.105*r*depth);
      ctx.globalAlpha=(1-morph)*clamp((lit+y-1)*6)*(.62+.36*depth)*(.74+.26*Math.sin(t*4+seed*54));
      const radius=1.6+seed**3*5;
      gleam(x,py,radius*4);
      shard(x,py,radius*2.7,Math.cos(a+turn)*.65-.22,palette.ornament);
      ctx.fillStyle=seed<.7?palette.chain:palette.ornament;
      ctx.beginPath();
      ctx.arc(x,py,radius,0,Math.PI*2);
      ctx.fill();
    }
  }


  function collision(t){
    const age=t-impact;
    const flash=Math.exp(-Math.abs(age)*7);
    ctx.save();
    ctx.translate(600,120+base*1200);
    ctx.strokeStyle=palette.chain;
    if(age>=0){
      for(const [a,b,c] of particles){
        const angle=6.283*a+age*.28;
        const r=(1-Math.exp(-age*3))*(150+b*b*1550);
        const x=r*Math.cos(angle),y=-r*Math.abs(Math.sin(angle))*.84+age*age*240;
        ctx.globalAlpha=(1-smooth(age/1.65))*(.32+.63*c);
        ctx.lineWidth=1+c;
        ctx.beginPath();
        ctx.moveTo(x,y);
        ctx.lineTo(x*(1-.5*flash),y*(1-.5*flash));
        ctx.stroke();
        if(c>.74)shard(x,y,4+32*b**3,angle+t*3,palette.ornament);
        else gleam(x,y,4+c*11);
      }
    }
    ctx.globalAlpha=smooth((age+.44)/.44)*(1-smooth(age/1.5));
    gleam(0,0,85+flash*680);
    if(age>0 && age<.84){
      const r=910*(1-Math.exp(-age*4));
      ctx.globalAlpha=.84*(1-age/.84)**2;
      ctx.lineWidth=2+flash*12;
      ctx.beginPath();
      ctx.ellipse(0,0,r,r*.14,0,0,Math.PI*2);
      ctx.stroke();
    }
    ctx.scale(1,.038);
    gleam(0,0,230+flash*1050);
    ctx.restore();
  }

  function fir(t,h,morph) {
    ctx.save();
    ctx.translate(width/2,height*.8);
    ctx.scale(h/1200,h/1200);
    ctx.translate(-600,-1320);
    const rise=t<0?1:clamp((t-impact)/(formed-impact));
    branches(t,rise,morph);
    if(t>release && t<formed+.47)trails(t);
    if(t>impact-.44 && t<impact+1.65)collision(t);
    if(rise<=0){ctx.restore();return;}
    ctx.globalAlpha=rise;
    // Two slightly offset filaments wind around the moving crown.
    for(let k=0;k<2;k++){
      ctx.lineWidth=k?.95:2.35;
      ctx.strokeStyle=k?palette.chain:palette.ribbon;
      const end=Math.floor(720*rise);
      if(!end)continue;
      for(let i=0;i<=end;i++){
        const u=i/720, a=u*Math.PI*12+t*.71+k*.31;
        const r=(1-u)**.9*(559+27*Math.sin(t+u*21))+8;
        const x=600+r*Math.cos(a), y=1260-1150*u+.115*r*Math.sin(a);
        if(i%8===0){
          if(i)ctx.stroke();
          ctx.globalAlpha=(1-morph)*(.54+.43*Math.sin(a))*(k?.62:.95);
          ctx.beginPath();
          ctx.moveTo(x,y);
        }else ctx.lineTo(x,y);
        if(i%4===0) gleam(x,y,4+3*Math.sin(i+t*4));
        if(i===end && rise<1){ctx.globalAlpha=1;gleam(x,y,39)}
      }
      ctx.stroke();
    }
    if(rise>.84)moon(t,smooth((rise-.84)/.16),morph);
    ctx.restore();
  }

  function draw(now) {
    frame = 0;
    if (!intro.open || document.hidden) return;
    // A queued frame timestamp can predate showModal() on a busy page.
    const t = Math.max(0, now-start)/1000;
    if (!pinned && t >= duration) return finish();
    if (pinned && now-lastFrame<1000/45) {
      frame=requestAnimationFrame(draw);
      return;
    }
    lastFrame=now;
    const h=Math.min(height*.68,width*1.01);
    const shore=height*.8;
    ctx.clearRect(0,0,width,height);
    if(dust.naturalHeight===4500){
      ctx.globalAlpha=(palette===palettes.ice?.27:.93)*(.35+.65*smooth((t-1.6)/2));
      const crop = Math.min(1600,Math.max(640,1600*width/height));
      ctx.drawImage(dust,(1600-crop)/2,palette.skyY,crop,900,-width*.04+width*.02*Math.sin(t*.5),0,width*1.08,shore);
    }
    tilt+=(pointerX-tilt)*.08;
    const age=t-replayAt;
    const morph=flight(age);
    canvas.classList.toggle('ready',age>=formed);
    // Expanding rings mark the point where the moon leaves the water.
    ctx.strokeStyle=palette.ribbon;
    for(let i=0;i<4;i++){
      const u=(t*.42+i*.25)%1;
      ctx.globalAlpha=(1-u)*.42*smooth((t-2)/2);
      ctx.beginPath();
      ctx.ellipse(width/2,shore-3,u*h*.6,u*h*.046,0,0,Math.PI*2);
      ctx.stroke();
    }
    if(age>formed-.55)fireworks(age-formed+.55);
    if(morph>.25){
      ctx.save();
      ctx.globalCompositeOperation="source-over";
      ctx.globalAlpha=.88*smooth((morph-.25)/.75);
      ctx.fillStyle="#010211";
      ctx.fillRect(0,0,width,height);
      ctx.restore();
    }
    flock(age,h,false);
    fir(age,h,morph);
    flock(age,h,true);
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
  const hall = document.getElementById('overture');
  let lastTheme, waiting = false;
  function sync() {
    if (lastTheme === root.dataset.theme) return;
    lastTheme = root.dataset.theme;
    if (intro.open && pinned) return;
    if (root.dataset.theme !== 'christmas' || reduce.matches || !ctx) {
      waiting=false;
      if (intro.open) finish();
      return;
    }
    // 圣诞两天从内页进来的，也留到回首页时播
    if (!home() && !dayCycle.festive(new Date())) return;
    waiting=true;
    raise();
  }
  // 大厅开着就先等着，回到首页再补播这一次
  function raise() {
    if (!waiting || hall.open || !home() || root.dataset.theme !== 'christmas' || reduce.matches || document.querySelector('dialog[open]')) return;
    waiting=false;
    const query=new URLSearchParams(location.search);
    play(query.get('intro'),query.get('watch')==='1');
  }
  hall.addEventListener('close', raise);
  function play(color, keep) {
    if (!ctx || document.querySelector('dialog[open]')) return;
    menu.open=false;
    warmChristmas();
    particles = Array.from({length:640},()=>[Math.random(),Math.random(),Math.random()]);
    resize();
    addEventListener('resize',resize);
    choosePalette(color);
    plant();
    paintWing();
    const mini=smallWing.getContext('2d');
    mini.clearRect(0,0,64,112);
    mini.imageSmoothingQuality='high';
    mini.drawImage(glass,0,0,64,112);
    wings=wingMap(needles.length/5);
    replayAt=0;
    pointerX=tilt=0;
    setPinned(keep);
    lastFrame=-Infinity;
    intro.showModal();
    start=performance.now();
    pausedAt=document.hidden?start:0;
    if (!document.hidden) draw(start);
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
  intro.addEventListener('pointermove',e=>{pointerX=e.clientX/width*2-1;});
  function onTree(e){
    const h=Math.min(height*.68,width*1.01);
    const depth=(e.clientY-height*.8)/h+1;
    return depth>=-.11 && depth<=1.02 && Math.abs(e.clientX-width/2)<h*(.065+.42*depth);
  }
  canvas.onpointermove=e=>{canvas.style.cursor=onTree(e)?'pointer':'default';};
  canvas.onclick=e=>{
    const t=(performance.now()-start)/1000;
    if(t-replayAt<formed || !onTree(e))return;
    if(!pinned)setPinned(true);
    replayAt=t+.95;
  };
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
  addEventListener('hashchange', () => { if (!home()) finish(); else if (dayCycle.hall.met) raise(); });
  reduce.addEventListener('change', () => { if (reduce.matches) finish(); });
  new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-theme']});
  sync();

})();
