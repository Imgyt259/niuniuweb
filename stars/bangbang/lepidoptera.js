// 银白粉蝶。分别烘焙前、后翅，扑翼时两者的折角和受光相互独立。
window.Luna = (() => {
  let seed = 8517;
  const random = () => (seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296;
  function wing(front, side) {
    const map = document.createElement('canvas');
    map.width = 336;
    map.height = 480;
    const c = map.getContext('2d');
    c.scale(3,3);
    c.translate(3,82);
    const outline = new Path2D(front ?
      'M1 -4 C17 -32 56 -62 90 -68 Q105 -71 102 -59 Q100 -48 96 -43 Q96 -38 91 -32 Q91 -27 85 -22 Q85 -16 79 -13 Q76 -6 71 -6 Q66 2 52 2 Q15 3 1 -1Z':
      'M2 0 Q34 -14 67 -5 Q85 2 80 15 Q82 21 76 26 Q77 32 69 36 Q68 43 60 46 Q57 53 50 54 Q46 61 38 60 Q31 66 24 62 C8 61 7 20 2 0Z');
    c.clip(outline);
    const light=c.createRadialGradient(2,0,0,2,0,front?121:84);
    for(const [p,v] of [[0,'#111017'],[.09,'#85858c'],[.25,'#eeeef2'],[.53,'#fff'],[.8,'#f8f8fc'],[1,'#9a9ba0']])light.addColorStop(p,v);
    c.fillStyle=light;c.fillRect(-3,-82,112,160);
    function vein(path,width,opacity){
      c.strokeStyle='rgba(9,10,14,'+opacity+')';
      c.lineWidth=width;c.stroke(new Path2D(path));
    }
    const cells=front ? ['M0 -2 Q28 -29 52 -32 L97 -64','M2 -3 Q31 -23 54 -24 L96 -44','M3 -1 Q28 -13 51 -16 L93 -32','M6 -2 Q35 -5 89 -17','M52 -32 Q48 -26 54 -24 L51 -16 L56 -10','M51 -32 L69 -47 L99 -56','M53 -23 Q67 -23 90 -24','M55 -10 L79 -6']:
      ['M1 1 Q36 6 85 6','M3 1 L39 12 L81 22','M3 1 Q20 13 34 21 L73 36','M3 2 Q19 19 26 26 L58 50','M3 4 Q17 27 43 62','M5 4 L26 66','M41 5 Q37 12 39 12 L34 21 Q26 20 26 26'];
    cells.forEach((d,i)=>{vein(d,1.8,.055);vein(d,.35+random()*.36,.22+i*.017)});
    c.strokeStyle='#08090e';c.lineWidth=front?2.6:2;c.stroke(outline);
    // 翼缘的黑鳞由外向内变稀，保留不连续的透光斑。
    for(let i=0;i<2600;i++){
      const a=random(), x=front?101-32*a:80*Math.cos(a*1.3);
      const y=front?-64+65*a:61*Math.sin(a*1.3)+6;
      const r=random()**3*(front?17:12)*(1+.44*Math.sin(a*38+side));
      c.fillStyle=random()>.18?'#080910':'#ffffff';
      c.globalAlpha=random()*.93;
      c.fillRect(x-r+random()*6,y+(random()-.5)*7-(front?0:r*.7),.2+random()*1.35,.2+random()*1.1);
    }
    for(let i=0;i<4800;i++){
      const x=random()*103, y=random()*80*(front?-1:1);
      c.globalAlpha=random()*(.12+.38*Math.pow(Math.abs(y)/77,3));
      c.fillStyle=random()<.53?'#181921':'#fff';
      c.fillRect(x,y,.15+random()*.68,.2+random()*.46);
    }
    return map;
  }
  const wings=[-1,1].map(side=>[wing(false,side),wing(true,side)]);
  function body(c){
    c.save();
    c.lineCap='round';
    for(const side of [-1,1]){
      c.save();c.scale(side,1);
      c.beginPath();c.moveTo(1,-9);c.quadraticCurveTo(4,-22,17,-32);
      c.strokeStyle='#a3a2a8';c.lineWidth=.48;c.stroke();
      c.lineTo(19,-34);c.lineWidth=.88;c.stroke();
      c.restore();
    }
    const g=c.createLinearGradient(-5,0,5,0);
    g.addColorStop(0,'#777780');g.addColorStop(.28,'#101015');g.addColorStop(.7,'#030305');g.addColorStop(1,'#868992');
    c.fillStyle=g;
    for(const [y,w,h] of [[16,2.65,20],[-1,4.8,10],[-11,3.46,3.2]]){
      c.beginPath();c.ellipse(0,y,w,h,0,0,Math.PI*2);c.fill();
    }
    c.restore();
  }
  return {wings,body,random};
})();
