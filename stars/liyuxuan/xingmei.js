// 每次进入创建一个会话。场景切换由站点的 hashchange 统一分派。
window.LyXingmei = function mountXingmei(host) {
'use strict';
const {hostSign,plumNotes,questions,visibleChars,questionFor,bonds,bondFor,signs,editions,
  hexNames,trigrams,trigramText,linesFor,splitQuestion,newCards,endings,faces,story,verses}=window.LyXingmeiContent;
const routes=['',
  'xingmei',
  'xingmei/wenmei',
  'xingmei/xingyu',
  'xingmei/wenmei/daily-sign',
  'xingmei/xingyu/tarot',
  'xingmei/wenmei/divination',
  'xingmei/wenmei/wuxing',
  'xingmei/xingyu/zodiac',
  'xingmei/xingyu/monthly'
];
const root=host.shadowRoot||host.attachShadow({mode:'open'});
const lifetime=new AbortController();
const options={signal:lifetime.signal};
let sceneLife=new AbortController();
const pending=new Set();
const bar=document.getElementById('lyTopbar');
function size(){ host.style.setProperty('--bar',bar.offsetHeight+'px') }
const barSize=new ResizeObserver(size);
barSize.observe(bar);
size();
root.replaceChildren(document.getElementById('xingmeiTemplate').content.cloneNode(true));
const $=s=>root.querySelector(s), stage=$('#stage'),act=$('#act'), back=$('#back'), reduce=matchMedia('(prefers-reduced-motion:reduce)');
const names=['','水上双阁','问梅阁','星谕室','每日梅签','三牌启示','梅花问卜','五行合缘','星座共鸣','月度星势'],parents=[0,0,1,1,2,3,2,2,3,3];
const atlas={tube:['props',173,9,268,534],bowl:['props',625,54,620,464],scope:['props',119,556,460,694],wheel:['props',700,545,452,700],paper:['paper',65,0,786,941],slip:['paper',969,70,104,780],coin:['paper',1203,87,292,298],fish:['paper',1180,427,336,477]};
let scene=0,rev=0,labels=true,played=0,phase='idle',memory={},timer=0,order=[],picks=[],opened=[],locked=false;
// 本地日期和存档。兼容早期 V3 的 {date,index} 和五张牌的编号。
const prefix='liyuxuan:xm:v1:';
let volatile=false;
const day=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
let today=day();
function sessionOnly(){
  volatile=true;
  $('#storage').textContent='浏览器无法保存，本次结果只在当前页面有效。';
}
function read(key){
  if (volatile) return memory[key];
  let raw;
  try {raw=localStorage.getItem(prefix+key)} catch {sessionOnly();return memory[key]}
  try {
    const value=JSON.parse(raw);
    memory[key]=value;
    return value;
  } catch {return null}
}
function save(key,value){
  memory[key]=value;
  if (!volatile) try {localStorage.setItem(prefix+key,JSON.stringify(value))} catch {sessionOnly()}
}
function dated(value){return value?.date===today && (value.version==null || value.version===1)}
function validSign(value){
  return dated(value) && Number.isInteger(value.index) && !!verses[value.index];
}
function validCards(value){
  const ids=value?.list;
  return dated(value) && Array.isArray(ids) && ids.length===3 && new Set(ids).size===3 &&
    ids.every(i=>Number.isInteger(i)&&i>=0&&i<faces.length);
}
// 每日首摇生成本机种子。牌序、签文与每个卦位分别取数。
function dailyNumber(label,range){
  let salt=read('seed');
  if(!Number.isInteger(salt) || salt<0 || salt>4294967295){
    salt=crypto.getRandomValues(new Uint32Array(1))[0];
    save('seed',salt);
  }
  let n=salt;
  for(const c of today+label) n=Math.imul(n^c.charCodeAt(0),16777619)>>>0;
  n=Math.imul(n^(n>>>16),2246822507)>>>0;
  return ((n^(n>>>13))>>>0)%range;
}
function checkDate(){
  if(today===day())return false;
  today=day();
  dailyReplay=false;
  if(scene) {
    render();
    if(scene===4||scene===5)say('北京时间已换日，可以重新'+(scene===4?'摇签。':'选牌。'));
    return true;
  }
  return false;
}
function syncReading(){
  if(checkDate())return;
  if(scene===5){
    const other=read('cards');
    if(validCards(other)&&(!locked||other.list.join()!==picks.join()))render();
  }
  if(scene===4 && validSign(read('sign')) && phase!=='open')render();
}
function wake(){
  clearTimeout(timer);
  host.classList.toggle('rest',document.hidden);
  if(document.hidden)return;
  syncReading();
  timer=setTimeout(wake,86400000-((Date.now()+28800000)%86400000)+50);
}

function node(tag,cls,host,txt){let n=document.createElement(tag);n.className=cls;if(txt!=null)n.textContent=txt;host.append(n);return n}
function btn(cls,label,fn,host=stage){let b=node('button',cls,host);b.setAttribute('aria-label',label);b.onclick=fn;return b}
function art(el,key){let [a,x,y,w,h]=atlas[key],W=a==='props'?1254:1672,H=a==='props'?1254:941;el.style.backgroundImage='var(--'+a+')';el.style.backgroundSize=(100*W/w)+'% '+(100*H/h)+'%';el.style.backgroundPosition=(100*x/(W-w))+'% '+(H===h?0:100*y/(H-h))+'%';return el}
function sprite(host,key){return art(node('span','sprite',host),key)}
function card(el,i){let x=[7,423,838][i%3],y=i<3?7:621;el.style.backgroundImage='var(--cards)';el.style.backgroundSize='307.35% 207.62%';el.style.backgroundPosition=x/846*100+'% '+y/650*100+'%';return el}
function label(b,t){node('span','label',b,t)}
function say(t){$('#talk').textContent=t}
function action(t,fn){act.hidden=!t;act.textContent=t;act.onclick=fn}
function move(el,k,d,extra={}){if(!reduce.matches)return el.animate(k,{duration:d,easing:'ease-in-out',...extra})}
function later(fn,ms,animated=true){
  const id=rev;
  const from=location.hash;
  const run=()=>{if(id===rev && location.hash===from)fn()};
  const task=setTimeout(()=>{
    pending.delete(task);
    if(id!==rev)return;
    if(document.hidden)document.addEventListener('visibilitychange',run,{once:true,signal:sceneLife.signal});
    else run();
  },reduce.matches&&animated?0:ms);
  pending.add(task);
}
function go(n){if(n!==scene)location.hash='/'+routes[n];else render()}
function lamp(x,y){let l=node('span','glow',stage);l.style.left=x+'%';l.style.top=y+'%'}
function home(){
  lamp(6,18);lamp(25,19);lamp(71,24);
  let entering=false;
  for(const i of [2,3]){
    const b=btn('door '+(i===2?'left':'right'),names[i],()=>{
      if(entering)return;
      entering=true;
      enterGate(i,b);
    });
    label(b,i===2?'入阁摇签':'进屋观星');
    const doors=node('div','gates',b);
    for(const side of ['west','east'])node('i',side,doors);
  }
for(let i=0;i<2;i++)node('span','ripple',stage).style.animationDelay=i*-1.55+'s';
let f=btn('fish p','逗金鲤',()=>{played++;respond(['它认得你啦！','看它的尾巴。','再靠近一点。'][(played-1)%3],'fish');say(['这条金鲤也藏在签筒上，进问梅阁找找看。','翻过星谕室的牌背，还能见到它。','嘘，它在听木桥上的脚步声。'][(played-1)%3]);move(f,[{translate:'0 0'},{translate:'40% -30%',rotate:'30deg'},{translate:'0 0'}],700)});sprite(f,'fish');
say('左边问梅，右边观星。也可以先逗逗锦鲤。');action('逗逗锦鲤',()=>f.click())
}
function visitProp(id,delay){
  if(stage.dataset.leaving)return;
  stage.dataset.leaving=String(id);
  actor?.play(({6:'bow',7:'love',8:'left',9:'right'})[id]);
  for(const b of stage.querySelectorAll('button.p'))b.disabled=true;
  later(()=>go(id),delay);
}
function shaker(fn){
let b=btn('tube p','每日梅签',fn);sprite(b,'tube');
const bundle=node('span','bundle',b);
for(let i=0;i<8;i++){let s=art(node('span','slip',bundle),'slip');s.style.left=(12+i*8.7)+'%';s.style.top=(8+[11,2,6,0,9,3,10,2][i])+'%';s.style.rotate=((i-3.5)*4)+'deg'}
label(b,(scene===2||scene===6||scene===7)?'每日梅签':'摇一摇');return b
}
function plum(){
lamp(1,-1);shaker(()=>go(4));
let c=btn('coins p','梅花问卜',()=>{visitProp(6,720);let n=Math.floor(Math.random()*3);[...c.querySelectorAll('.coin')].forEach((e,i)=>move(e,[{translate:'0 0',rotate:'x 0deg'},{translate:'0 -90%',rotate:'x 360deg'},{translate:'0 0',rotate:'x 720deg'}],620,{delay:i*90}));say('梅花问卜 · 试抛铜钱。'+['想聊开场，还是散场时的那句话？','听见了吗？有一枚铜钱比另外两枚慢半拍。','今天想给哪段回放起名字？'][n])});for(let i=0;i<3;i++)art(node('span','coin',c),'coin');label(c,'梅花问卜');
let bowl=btn('bowl p','五行合缘',()=>{visitProp(7,630);let ripple=node('span','ripple',bowl);ripple.style.cssText='left:21%;top:21%;width:58%;height:21%;animation-duration:1.2s';later(()=>ripple.remove(),1200);say('五行合缘 · 试试点水。五尾鱼里，你第一眼看到了哪一尾？')});sprite(bowl,'bowl');label(bowl,'五行合缘');
say('签筒里藏着今日梅签。也试试铜钱和鱼盆吧。');action('去摇签',()=>go(4))
}
function stars(){
lamp(84,10);let s=btn('scope p','星座共鸣',()=>{visitProp(8,650);say('星座共鸣 · 小炫是'+hostSign+'。看，穹顶上连起了一串星！');let l=node('span','glow',stage);l.style.cssText='left:51%;top:0;background:radial-gradient(ellipse,#fff2a576,transparent 60%)';later(()=>l.remove(),1500)});sprite(s,'scope');label(s,'星座共鸣');
let d=btn('deck p','三牌启示',()=>go(5));for(let i=0;i<3;i++){let e=card(node('span','card',d),5);e.style.left=(9+i*20)+'%';e.style.rotate=(i-1)*14+'deg'}label(d,'三牌启示');
let w=btn('wheel p','月度星势',()=>{move(w,[{filter:'brightness(1)'},{filter:'brightness(1.65)'},{filter:'brightness(1)'}],800);visitProp(9,680);say('月轮转过一圈，来读读这个月的小笺。')});sprite(w,'wheel');label(w,'月度星势');
say('牌背朝上，金鲤衔月。点桌上的牌，给今晚挑三个片段。');action('去选牌',()=>go(5))
}
function daily(){
lamp(-4,-9);phase='idle';
let b=shaker(launch),drag=null,slips=[...b.querySelectorAll('.slip')],saved=read('sign');
function launch(){
if(phase!=='idle')return;phase='casting';drag=null;b.style.rotate='';b.disabled=true;
respond('接住这一签！','wish');say('听，竹签碰在一起了。');action('',null);
move(b,[0,-13,14,-12,16,-9,12,0].map(a=>({rotate:a+'deg'})),860);
slips.forEach((s,i)=>move(s,[0,-9,5,-13,3,-12,0].map(v=>({translate:'0 '+v*(.65+(i%3)*.25)+'%'})),800,{delay:i*9}));
later(()=>{
slips[5].hidden=true;
let f=btn('p','拾起梅签',pick);f.id='fallen';sprite(f,'slip');
let rect=f.getBoundingClientRect(),from=b.getBoundingClientRect(),dx=(from.left+from.width*.5)-(rect.left+rect.width*.5),dy=from.top-(rect.top+rect.height*.5);
let track=[];for(let j=0;j<=36;j++){let u=j/36;track.push({translate:dx*(1-u)+'px '+(dy*(1-u)-from.height*1.06*u*(1-u))+'px',rotate:(-47*(1-u))+'deg',opacity:Math.min(1,u*8)})}
move(f,track,625,{easing:'linear'});f.disabled=true;
later(()=>{phase='landed';f.disabled=false;say('有朵梅花落在了签尾。拾起竹签，展开卷轴。');action('拾起梅签',pick)},630)
},650)
}
function pick(){
  if(checkDate()||phase!=='landed')return;
  const old=read('sign');
  const index=validSign(old)?old.index:dailyNumber('verse',verses.length);
  save('sign',{index,date:today,version:1});
  reveal(index);
  actor?.play('cheer');
}
function reveal(index){
phase='open';stage.classList.add('done');$('#fallen')?.remove();b.disabled=true;let [title,body,yes,no]=verses[index];
let paper=node('div','parch',stage);sprite(paper,'paper');let ink=node('div','ink',paper);
node('small','',ink,'问梅阁　·　今日梅签');node('strong','',ink,title);node('span','',ink,body).style.whiteSpace='pre-line';node('span','',ink,'宜　'+yes+'\n忌　'+no).style.whiteSpace='pre-line';node('i','',ink,'仅供娱乐');
const detail=btn('detail','签文细读',()=>expandedSign(index),paper);detail.textContent='签文细读 ›';
say('今日梅签「'+title+'」。今天再来，仍是这一签。仅供娱乐。');action('再看摇签',()=>{dailyReplay=true;render()})
}
b.onpointerdown=e=>{if(phase!=='idle'||e.button!==0||!e.isPrimary)return;drag=e.clientX;b.setPointerCapture(e.pointerId)};
b.onpointermove=e=>{if(drag==null)return;let dx=e.clientX-drag;b.style.rotate=Math.max(-16,Math.min(16,dx*.4))+'deg';if(Math.abs(dx)>34)launch()};
b.onpointerup=b.onpointercancel=()=>{drag=null;b.style.rotate=''};
say('按住签筒左右摇一摇，或直接点一下。');action('摇一摇',launch);
if(!dailyReplay&&validSign(saved))reveal(saved.index);
dailyReplay=false
}
let dailyReplay=false;
function addFace(host,id){
  if(id<5)return card(host,id);
  host.classList.add('engraved');
  host.style.setProperty('--hue',String((id*47)%360));
  card(node('i','filigree',host),5);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 100 100');
  svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',newCards[id-5][4]);
  svg.append(path);
  host.append(svg);
  node('span','face-title',host,faces[id]);
}
function cardReading(){
  const {book}=makeSheet('三牌启示',true);
  const row=node('div','triptych',book);
  picks.forEach((id,i)=>{
    addFace(node('div','card',row),id);
    entry(book,['开场','亮点','收尾'][i]+' · '+faces[id],story[id][i]);
  });
  node('p','verse',book,endings[dailyNumber('ending',endings.length)]);
}
function cards(){
  lamp(85,32);
  const saved=read('cards');
  locked=validCards(saved);
  picks=locked?saved.list.slice():[];
  opened=[];
  order=faces.map((_,i)=>i);
  for(let i=order.length-1;i>0;i--){
    const j=dailyNumber('deck'+i,i+1);
    [order[i],order[j]]=[order[j],order[i]];
  }
  let offset=0;
  const slots=node('div','',stage);
  slots.id='slots';
  const fan=node('div','',stage);
  fan.id='fan';
  const controls=node('div','fan-tools',stage);
  const places=[],title=['开场','亮点','收尾'];
  const note=node('div','',stage);
  note.id='story';
  const prev=btn('','上一扇',()=>turn(-1),controls);
  prev.textContent='‹';
  const position=node('span','',controls);
  const next=btn('','下一扇',()=>turn(1),controls);
  next.textContent='›';
  const readAll=btn('read-all','读整组牌',cardReading);
  readAll.textContent='读整组牌';
  readAll.hidden=true;
  function turn(delta){
    offset=(offset+delta*5+order.length)%order.length;
    deal();
    respond(delta>0?'还有这些。':'回头看看。');
  }
  function deal(){
    fan.replaceChildren();
    position.textContent='第 '+(offset+1)+' 张起 · 共 '+order.length+' 张';
    for(let i=0;i<5;i++){
      const at=(offset+i)%order.length;
      const id=order[at];
      const b=btn('card','选择第'+(at+1)+'张',()=>choose(id),fan);
      b.dataset.id=id;
      card(b,5);
      b.style.setProperty('--tilt',(i-2)*7+'deg');
      b.style.left='calc(50% + '+(i-2)+' * var(--pitch))';
      b.style.marginTop=(i-2)**2*.68+'%';
      move(b,[{translate:(2-i)*65+'% 14%',rotate:(2-i)*7+'deg',opacity:0},{translate:'0 0',rotate:'0deg',opacity:1}],360,{delay:i*35,fill:'backwards'});
    }
    mark();
  }
  function mark(){
    for(const b of fan.children){
      const on=picks.includes(+b.dataset.id);
      b.classList.toggle('chosen',on);
      b.setAttribute('aria-pressed',on);
    }
  }
  let swipe=null;
  fan.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0){swipe=null;return}
    swipe={x:e.clientX,y:e.clientY};
    e.target.setPointerCapture(e.pointerId);
  };
  fan.onpointercancel=()=>{swipe=null};
  fan.onpointerup=e=>{
    if(!swipe)return;
    const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
    swipe=null;
    if(Math.abs(dx)>36&&Math.abs(dx)>Math.abs(dy))turn(dx>0?-1:1);
  };
  function confirm(){
    if(checkDate()||locked||picks.length!==3)return;
    const other=read('cards');
    if(validCards(other))picks=other.list.slice();
    else save('cards',{version:1,date:today,list:picks.slice()});
    locked=true;
    actor?.play('bow');
    $('.bubble')?.remove();
    draw();
    places[0].focus({preventScroll:true});
  }
  function hint(){
    if(!locked){
      say(picks.length===3?'确认前，点上方任意一张就能放回。':'左右翻牌，选三张。已选 '+picks.length+' / 3。');
      if(picks.length===3)action('确认三牌',confirm);
      else action('切牌',()=>{offset=(offset+7)%order.length;deal();respond('换个起点看看？')});
    }else{
      const done=opened.length===3;
      readAll.hidden=!done;
      say(done?endings[dailyNumber('ending',endings.length)]+' 仅供娱乐。':'点一张牌翻开，读读它的故事。');
      action(done?'再读一遍':'翻下一张',()=>done?render():flip([0,1,2].find(i=>!opened.includes(i))));
    }
  }
  function flip(i){
    if(checkDate())return;
    if(!locked){
      if(i<picks.length){picks.splice(i,1);draw();respond('已放回，可以补选。')}
      return;
    }
    const p=places[i],id=picks[i];
    if(!opened.includes(i))opened.push(i);
    places.forEach(b=>b.classList.remove('active'));
    p.classList.add('up','active');
    actor?.play(opened.length===3?'cheer':'right');
    p.setAttribute('aria-label',title[i]+' · '+faces[id]);
    note.replaceChildren();
    node('b','',note,title[i]+'　·　'+faces[id]);
    node('span','',note,story[id][i]);
    hint();
  }
  function choose(id){
    if(checkDate()||locked)return;
    if(picks.includes(id))picks.splice(picks.indexOf(id),1);
    else if(picks.length<3)picks.push(id);
    else {say('三个位置已经放满，先点一张放回去吧。');return}
    draw();
    respond(['从头挑也可以。','第一幕，开场。','这张放在中间。','三张齐了！'][picks.length],picks.length===3?'love':'deal');
  }
  function draw(){
    fan.hidden=controls.hidden=locked;
    mark();
    places.forEach((p,i)=>{
      p.replaceChildren();
      const id=picks[i];
      p.disabled=id==null;
      p.setAttribute('aria-label',title[i]+(p.disabled?'空位':locked?'翻牌':'放回'));
      if(p.disabled)p.textContent=title[i];
      else{
        card(node('span','card back',p),5);
        if(locked){addFace(node('span','card front',p),id);label(p,title[i])}
      }
    });
    hint();
  }
  for(let i=0;i<3;i++)places.push(btn('slot',title[i],()=>flip(i),slots));
  if(!locked)deal();
  draw();
}

// 底图只承担静态构图。门、光、水、花瓣、引导和小炫回应各有独立的图层。
// 采用主题周，不据此推算节气的具体交节时刻。
const pond=document.getElementById('lyPondScene');
function light(){
  stage.dataset.period=pond?.dataset.period==='night'?'night':'day';
}
pond?.addEventListener('ly-sky-change',light,options);
function occasion(){
  const md=Number(today.slice(5).replace('-',''));
  if(md===101)return ['元旦','新年第一尾金鲤，送给电饭煲！'];
  if(md===1001)return ['国庆','今天给池塘挂一盏红灯笼。'];
  if(md>=202&&md<=208)return ['立春','看，枝头第一朵梅开了。'];
  if(md>=618&&md<=624)return ['夏至','白昼好长，陪我多看一会儿水光吧。'];
  if(md>=920&&md<=926)return ['秋分','白天和黑夜，也坐上天秤啦。'];
  if(md>=1219&&md<=1225)return ['冬至','夜长，给池边的朋友留一盏暖灯。'];
  return null;
}
function decorate(n){
  light();
  const event=occasion();
  stage.dataset.theme=event?.[0]||'';
  const layer=node('div','atmos',stage);
  layer.setAttribute('aria-hidden','true');
  const points=n===1?[[4,12],[12,6],[25,1],[16,9],[28,3],[9,7]]:
    n===2?[[48,6],[54,2],[44,9]]:n===3?[[11,5],[15,1],[8,4]]:[];
  points.forEach(([x,y],i)=>{
    const petal=node('i','petal',layer);
    petal.style.cssText='left:'+x+'%;top:'+y+'%;animation-delay:'+(-i*2.1)+'s;animation-duration:'+(8+i*.72)+'s';
  });
  if(n===1||n===3){
    [[42,12],[48,6],[55,19],[62,11],[67,6],[51,23],[58,4],[46,16]].forEach(([x,y],i)=>{
      const star=node('i','twinkle',layer);
      star.style.cssText='left:'+x+'%;top:'+y+'%;animation-delay:'+(-i*.8)+'s';
    });
  }
  if(n===1){
    for(const x of [14,24,78,87]){
      const line=node('i','reflection',layer);
      line.style.left=x+'%';
      line.style.animationDelay=(-x*.17)+'s';
    }
  }
  let taps=0;
  const guide=btn('guide','和小炫说话',()=>{
    taps++;
    if(taps===1&&event){say(event[1]);respond(event[0]+'快乐！','love');return}
    if(taps===4){
      say('嘘，金鲤把电饭煲的保温键当成了小月亮。');
      respond('找到我啦！','cheer');
      const fish=node('span','secret',layer);
      art(fish,'fish');
      move(fish,[{translate:'-50% 30%',opacity:0},{translate:'0 -30%',opacity:1},{translate:'70% 25%',opacity:0}],1700);
      later(()=>fish.remove(),1750);
      return;
    }
    guideTalk(n);
  });
  if(event)node('span','season-mark',layer,event[0]);
  node('i','cue',guide,'✦');
}
const prompts=[
  [],
  [['.left','木阁里的签筒上，有条和我身边一模一样的金鲤。'],['.right','想看星星？跟着右边那道月光走。']],
  [['.tube','摇签后记得拾起那根竹签。'],['.coins','选一个观播问题，听听三枚铜钱的声音。'],['.bowl','哪尾鱼和你合拍？在鱼盆里找找。']],
  [['.scope','我是'+hostSign+'，你呢？去望远镜旁点亮一颗星。'],['.deck','换一扇牌看看，确认前都可以放回。'],['.wheel','转动月轮，就能展开当月的小笺。']]
];
function guideTalk(n){
  const help=prompts[n]||[];
  const [target,line]=help.length ? help[played++%help.length] :
    n===4 ? [phase==='landed'?'#fallen':phase==='open'?'.detail':'.tube',phase==='open'?'点「签文细读」，看看藏在签里的小彩蛋。':'轻轻左右摇，签落稳了再拾起来。'] :
    ['#slots',locked?'翻哪张，由你决定。':'有二十二张牌。左右滑动牌扇，挑好再确认。'];
  say(line);
  const [reply,gesture]={
    '.left':['跟我过桥。','left'], '.right':['去看星星！','right'],
    '.tube':['和我一起许愿。','wish'], '.coins':['听，叮当响！','bow'],
    '.bowl':['鱼尾露出来啦！','love'], '.scope':['天秤座在这！','left'],
    '.deck':['挑三张吧。','deal'], '.wheel':['月笺到了。','right'],
    '#fallen':['接住啦。','cheer'], '.detail':['一起读签吧。','love'],
    '#slots':['我陪你翻。','deal']
  }[target];
  respond(reply,gesture);
  const obj=$(target);
  if(obj)move(obj,[{filter:'brightness(1)'},{filter:'brightness(1.6) drop-shadow(0 0 9px #ffd174)'},{filter:'brightness(1)'}],950);
}
// 小炫与背景分层绘制。每景只合成一次局部布景，动作只重绘人物小画布。
// 坐标使用横竖原画等比缩至 75% 后，以人物为中心的 350 × 300 局部舞台。
const anchors=[
  [[856,664],[800,360],[840,412],[460,177],[115,170]],
  [[500,1080],[450,580],[472,572],[474,192],[115,176]]
];
const poses={
  stand:[130,9,162,335],smile:[471,9,163,335],wave:[807,8,169,336],
  greet:[1129,9,199,335],skirt:[103,370,205,335],bow:[466,375,162,330],
  heart:[808,371,164,334],jump:[1118,364,226,310]
};
const gestures={
  wave:['smile','wave','greet','wave','greet','wave','smile'],
  left:['wave','greet','greet','wave'],right:['wave','greet','greet','wave'],
  fish:['sit','reach','reach','sit','reach','reach','sit'],
  wish:['smile','bow','bow','bow','heart','heart','smile'],
  cheer:['skirt','jump','jump','skirt','heart','smile'],
  love:['smile','heart','heart','heart','smile'],
  bow:['smile','bow','bow','smile'],
  deal:['wave','greet','wave']
};
let actor,actorLoad;
function deskEdge(n,portrait){
  if(n===2)return portrait?'M43 255H316':'M43 266H316';
  if(n===4)return portrait?'M25 281L324 269':'M25 245L324 183';
  if(n===5)return portrait?'M92 300Q159 152 350 64':'M102 300Q175 158 350 33';
}
function scenicLayer(ctx,room,n,portrait,ox,oy){
  // 从同一场景取相邻的水、桌面和窗景纹理，接到人物背后。
  function tile(x,y,w,h,left,top,width,height){
    ctx.drawImage(room,(ox+x)/.75,(oy+y)/.75,w/.75,h/.75,left,top,width,height);
  }
  function inside(path,paint){
    ctx.save();
    ctx.clip(new Path2D(path));
    paint();
    ctx.restore();
  }
  function line(path,color,width=1){
    ctx.lineWidth=width;
    ctx.strokeStyle=color;
    ctx.stroke(new Path2D(path));
  }
  function shading(x,y,w,h,colors){
    const fill=ctx.createLinearGradient(x,y,x+w,y+h);
    colors.forEach((color,i)=>fill.addColorStop(i/(colors.length-1),color));
    return fill;
  }
  function border(path){
    line(path,'#281511',10);
    line(path,'#794523',7);
    line(path,'#d59a50',4);
    line(path,'#5c311e',2);
    line(path,'#ffe2a0',.7);
  }
  function fade(x,y,w,h,side,depth){
    ctx.save();
    ctx.globalCompositeOperation='destination-out';
    const colors=['black','transparent'];
    if(side==='sides'){
      ctx.fillStyle=shading(x,0,depth,0,colors);
      ctx.fillRect(x,y,depth,h);
      ctx.fillStyle=shading(x+w,0,-depth,0,colors);
      ctx.fillRect(x+w-depth,y,depth,h);
    }else{
      const top=side==='top';
      ctx.fillStyle=shading(0,top?y:y+h,0,top?depth:-depth,colors);
      ctx.fillRect(x,top?y:y+h-depth,w,depth);
    }
    ctx.restore();
  }
  function medallion(x,y,r,night){
    ctx.save();
    ctx.translate(x,y);
    const light=ctx.createRadialGradient(0,0,0,0,0,r);
    light.addColorStop(0,night?'#296692':'#b3602d');
    light.addColorStop(1,night?'#071c36':'#421c15');
    ctx.fillStyle=light;
    ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI);ctx.fill();
    for(const radius of [r,r-6,r-24,r*.68]){
      ctx.strokeStyle=radius===r?'#e5b067':'#d99c567a';
      ctx.lineWidth=radius===r?3:1;
      ctx.beginPath();ctx.arc(0,0,radius,0,2*Math.PI);ctx.stroke();
    }
    for(let i=0;i<48;i++){
      ctx.rotate(Math.PI/24);
      const diamond='M0 '+(8-r)+' l6 7 -6 7 -6 -7Z';
      line(diamond,'#ebb768a1',1);
      ctx.fillStyle='#ffdc8c';
      ctx.fillRect(-1,14-r,2,2);
      if(i%4===0)line('M0 '+(24-r)+' v23','#fcc3777a');
    }
    ctx.restore();
  }
  if(n===1){
    // 水面取桥边的涟漪，桥头用同一木纹铺设，保留两侧栏杆。
    const left=portrait?102:132,right=portrait?240:260;
    const water=portrait?45:103;
    tile(water,66,42,64,left,58,right-left,101);
    // 渐隐外沿，避免水纹与岸边出现硬边。
    fade(left,58,right-left,101,'top',14);
    fade(left,58,right-left,101,'sides',7);
    const rim=portrait?'M101 147Q165 168 242 147':'M131 155Q193 165 261 146';
    inside(rim+'V195L'+(portrait?179:204)+' 226H'+left+'Z',()=>{
      for(let y=146;y<231;y+=13){
        tile(99,231+(y%3)*14,67,12,left,y,right-left,13);
        ctx.fillStyle='#532718';ctx.fillRect(left,y,right-left,1);
        ctx.fillStyle='#c59175';ctx.fillRect(left,y+1,right-left,.8);
      }
    });
    line(rim,'#5c382b',4);
    line(rim,'#ebbb87',1.5);
    const side=portrait?'M176 226L241 192':'M202 225L261 193';
    inside(side+'V231H'+(portrait?176:202)+'Z',()=>{
      tile(273,213,48,42,172,188,95,46);
    });
    line(side,'#45241e',9);
    line(side,'#936249',4);
    fade(left,149,right-left,81,'sides',6);
    ctx.fillStyle='#2e181c80';
    ctx.beginPath();ctx.ellipse(portrait?165:190,218,43,7,0,0,7);ctx.fill();
  }else if(n===2||n===4){
    // 金边木屏接在窗台和桌案之间，桌案挡住人物下半身。
    const edge=n===2?(portrait?255:266):(portrait?280:241);
    const panel=n===2?'M48 275V115Q48 6 177 6Q310 6 310 115V275':'M31 286V-6H317V286';
    inside(panel,()=>{
      ctx.fillStyle=shading(30,0,285,0,['#281311','#5d2619','#33130f','#63291b','#1e100f']);
      ctx.fillRect(30,0,290,290);
      for(let x=30;x<320;x+=9){
        ctx.fillStyle='#0c0a0955';ctx.fillRect(x,0,2,290);
        ctx.fillStyle='#ec935d29';ctx.fillRect(x+2,0,1,290);
      }
      medallion(176,n===2?134:131,n===2?121:132,false);
    });
    border(panel);
    const desk=deskEdge(n,portrait);
    inside(desk+'V301H25Z',()=>{
      ctx.clearRect(24,175,302,125);
      if(n===2)tile(315,edge,46,37,46,edge,268,37);
      else if(portrait)tile(77,304,291,36,29,269,291,36);
      else tile(51,297,284,118,29,182,292,121);
    });
    fade(28,180,294,120,'bottom',n===4&&!portrait?28:8);
    if(n===4)fade(28,248,295,52,'sides',21);
    if(n===4)line(desk,'#532719',3);
    else line(desk,'#bc8054',2);
  }else if(n===3){
    const seat=portrait?196:221;
    const panel='M74 '+seat+'V114A100 100 0 0 1 274 114V'+seat+'Z';
    inside(panel,()=>{ctx.fillStyle='#091b31';ctx.fillRect(73,10,205,221);medallion(174,115,113,true)});
    border(panel);

    const step='M74 '+seat+' h200 v65 h-200Z';
    inside(step,()=>{
      ctx.fillStyle=shading(0,seat,0,65,['#29556c','#14202c','#56291a','#30170e']);
      ctx.fillRect(72,seat,206,65);
      line('M74 '+(seat+24)+' h200','#dc984f',2);
      for(const x of [90,146,202])line('M'+x+' '+(seat+33)+' h44 v22 h-44Z','#ad693b');
    });
    border(step);
    ctx.fillStyle='#100f1eaa';
    ctx.beginPath();ctx.ellipse(174,seat+13,46,9,0,0,7);ctx.fill();
  }else{
    const edge=deskEdge(n,portrait);
    // 桌沿前方仍是蓝绒桌面，保留牌面和桌边交叠关系。
    tile(310,162,196,227,88,0,260,300);
    fade(88,0,260,300,'sides',22);
    fade(88,0,260,300,'bottom',12);
    inside(edge+'V0H0V300Z',()=>{
      ctx.fillStyle='#10182d';ctx.fillRect(0,0,350,300);
      medallion(140,87,149,true);
    });
    border(edge);
    fade(0,0,350,300,'bottom',14);
  }
}
function mountActor(){
  const n=scene>5?parents[scene]:scene;
  const portrait=vertical.matches;
  const src=getComputedStyle(stage).backgroundImage;
  if(!src.startsWith('url(')||actorLoad?.src===src)return;
  const load={src};
  actorLoad=load;
  actor?.stop();
  actor=null;
  stage.querySelectorAll('.cast').forEach(el=>el.remove());
  const signal=sceneLife.signal;
  const room=new Image(),body=new Image(),bend=new Image();
  room.src=src.slice(5,-2);
  const base=new URL('../companion/',room.src);
  body.src=new URL('m-step2.webp',base);
  if(n===1)bend.src=new URL('m-bend.webp',base);
  Promise.all([room.decode(),body.decode(),n===1&&bend.decode()]).then(()=>{
    if(signal.aborted||actorLoad!==load)return;
    const [x,y]=anchors[+portrait][n-1];
    const ox=x*.75-175,oy=y*.75-150;
    function layer(){
      const el=node('canvas','cast',stage);
      el.setAttribute('aria-hidden','true');
      el.width=700;el.height=600;
      el.style.cssText='left:'+ox/.75/room.naturalWidth*100+'%;top:'+oy/.75/room.naturalHeight*100+'%;width:'+350/.75/room.naturalWidth*100+'%';
      const ctx=el.getContext('2d');
      ctx.scale(2,2);
      return ctx;
    }
    const set=layer();
    scenicLayer(set,room,n,portrait,ox,oy);
    const ctx=layer();
    const [cx,top,height]=[null,[portrait?165:190,43,176],[177,19,342],[174,25,portrait?185:209],
      [173,portrait?19:25,portrait?360:296],[174,26,216]][n];
    const outline=deskEdge(n,portrait);
    if(outline)ctx.clip(new Path2D(outline+'V0H0Z'));
    function paint(pose,mirror=false){
      ctx.clearRect(0,0,350,300);
      ctx.save();
      ctx.translate(cx,top);
      if(mirror)ctx.scale(-1,1);
      if(pose==='sit'||pose==='reach'){
        const k=bend.naturalWidth/4;
        ctx.drawImage(bend,(pose==='sit'?2:3)*k,k*2,k,k,-94,height-184,184,184);
      }else{
        const [sx,sy,w,h]=poses[pose],k=height/335;
        const sw=body.naturalWidth/1448,sh=body.naturalHeight/1086;
        const lift=pose==='jump' ? -Math.min(height*.055,top-4) : pose==='bow' ? .025*height : 0;
        ctx.drawImage(body,(sx-3)*sw,(sy-3)*sh,(w+6)*sw,(h+6)*sh,
          -(w/2+3+(pose==='greet'?10:0))*k,lift-3*k,(w+6)*k,(h+6)*k);
      }
      ctx.restore();
    }
    let beat,motion;
    function stop(){clearTimeout(beat);motion?.cancel()}
    function play(kind){
      stop();
      const sequence=gestures[kind];
      const mirror=kind==='right'||n===5;
      let i=0;
      function frame(){
        if(signal.aborted)return;
        if(document.hidden||sheet.open||i===sequence.length){paint('stand');return}
        paint(sequence[i++],mirror);
        beat=setTimeout(frame,135);
      }
      if(reduce.matches){
        paint(sequence[1],mirror);
        beat=setTimeout(()=>paint('stand'),900);
      }else{
        if(n===1||n===3){
          const dip=kind==='fish'?'5% 1%':kind==='cheer'?'0 -5%':kind==='left'?'-2% 0':'2% 0';
          motion=move(ctx.canvas,[{translate:'0 0'},{translate:dip},{translate:'0 0'}],sequence.length*135);
        }
        frame();
      }
    }
    actor={play,stop};
    paint('stand');
    if(!sheet.open&&!document.hidden&&!reduce.matches)play(n===4?'wish':n===5?'deal':'wave');
  }).catch(()=>{
    if(!signal.aborted&&actorLoad===load){
      stage.querySelectorAll('.cast').forEach(el=>el.remove());
      $('.art-error').hidden=false;
    }
  });
}
function respond(text,gesture='wave'){
  const guide=$('.guide');
  if(!guide)return;
  guide.querySelector('.bubble')?.remove();
  actor?.play(gesture);
  const reply=node('span','bubble',guide,text);
  const shine=node('i','flourish',guide,'✧');
  later(()=>shine.remove(),740);
  later(()=>reply.remove(),2600,false);
}
function enterGate(i,b){
  actor?.play(i===2?'left':'right');
  stage.classList.add(i===2?'enter-plum':'enter-star');
  const zoom=node('span','threshold',b);
  zoom.setAttribute('aria-hidden','true');
  later(()=>go(i),660);
}

// 四件道具及六种结果共用一个原生对话框。题目和年份不离开本次表单。
const sheet=$('#sheet');
function closeSheet(){
  host.classList.remove('reading');
  if(sheet.open) sheet.close();
  sheet.replaceChildren();
}
// 从结果正文生成本机图片，不读取表单、账号或远程图片。
function exportCard(book){
  const canvas=document.createElement('canvas');
  canvas.width=900;
  const ctx=canvas.getContext('2d');
  const font='32px "Microsoft YaHei",sans-serif';
  ctx.font=font;
  const rows=[];
  for(const item of book.querySelectorAll('h2,.verse,.entry,.reading,.trait,.cap,.element')){
    let row='';
    for(const ch of item.innerText.trim().replace(/\s+/g,' ')){
      if(ctx.measureText(row+ch).width>740){rows.push(row);row=''}
      row+=ch;
    }
    rows.push(row);
  }
  canvas.height=Math.max(700,330+rows.length*56);
  const sky=sheet.classList.contains('sky');
  const wash=ctx.createLinearGradient(0,0,900,canvas.height);
  wash.addColorStop(0,sky?'#132441':'#411e32');
  wash.addColorStop(1,sky?'#146071':'#864348');
  ctx.fillStyle=wash;
  ctx.fillRect(0,0,900,canvas.height);
  ctx.strokeStyle=ctx.fillStyle='#ffdfac';
  ctx.strokeRect(34,34,832,canvas.height-68);
  ctx.font=font;
  ctx.fillText('鲤鱼炫  ·  '+names[scene],80,116);
  ctx.fillText('星梅互动馆   ✦   仅供娱乐',80,canvas.height-80);
  ctx.fillStyle='#fff9ea';
  rows.forEach((line,i)=>ctx.fillText(line,80,216+i*56));
  canvas.toBlob(blob=>{
    if(!blob){node('p','notice',book,'保存失败，请截屏留存。');return}
    const a=document.createElement('a');
    a.download='星梅互动馆.png';
    a.href=URL.createObjectURL(blob);
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  });
}

function makeSheet(title,result=false){
  sheet.replaceChildren();
  sheet.className=([3,5,8,9].includes(scene)?'sky':'plum')+(result?' result':'');
  const book=node('article','leaf',sheet);
  const top=node('div','mast',book);
  node('small','',top,'鲤鱼炫 · 星梅互动馆');
  if(result)node('span','seal',top,'仅供娱乐');
  const heading=node('h2','',book,title);
  heading.id='sheetTitle';
  heading.tabIndex=-1;
  const tools=node('div','tools',sheet);
  if(result)tool(tools,'保存图片',()=>exportCard(book));
  const close=btn('close','关闭',leaveSheet,tools);
  close.textContent='返回'+(scene===4?'梅签':scene===5?'牌桌':names[parents[scene]]);
  node('small','notice',sheet,'仅供娱乐 · 问题、年份和星座选择不写入本地存档。');
  host.classList.add('reading');
  if(!sheet.open)sheet.showModal();
  sheet.scrollTop=0;
  heading.focus({preventScroll:true});
  return {book,tools};
}
function leaveSheet(){
  if(scene>5)go(parents[scene]);else closeSheet();
}
function tool(host,label,fn){
  const b=btn('ink-btn',label,fn,host);
  b.textContent=label;
  host.prepend(b);
  return b;
}
function entry(host,label,text){
  const p=node('p','entry',host);
  node('b','',p,label);
  node('span','',p,text);
}
function hexagram(host,{upper,lower,moving}){
  const glyph=node('div','hex',host);
  const figure=node('div','lines',glyph);
  [...linesFor(upper,lower)].forEach((v,i)=>{
    const bar=node('div',(v==='1'?'yang':'yin')+(i+1===moving?' moving':''),figure);
    bar.style.animationDelay=i*65+'ms';
  });
  const cap=node('div','cap',glyph);
  node('strong','',cap,hexNames[upper][lower]+'卦');
  node('small','',cap,'上'+trigrams[upper]+' · 下'+trigrams[lower]+' · 第'+moving+'爻动');
}
function shelfKey(){
  const state=window.NNMemberUI?.getState?.();
  if(!state?.loaded||!state.ok)return null;
  if(state.logged_in===false)return 'shelf:guest';
  return state.logged_in && state.member?.id ? 'shelf:'+state.member.id : null;
}
let temporaryShelf=[];
function favorites(){
  const key=shelfKey();
  const saved=key?read(key):temporaryShelf;
  return Array.isArray(saved)?verses.map((_,i)=>i).filter(i=>saved.includes(i)):[];
}
function shelf(){
  const {book}=makeSheet('签文收藏册');
  const ids=favorites();
  node('p','verse',book,ids.length?'点签名重读，或在细读页取消收藏。':'在「签文细读」里点收藏，喜欢的签就会留在这里。');
  if(!shelfKey()||volatile)node('p','notice',book,'当前收藏仅在本次进馆期间有效。');
  for(const id of ids)tool(book,verses[id][0],()=>expandedSign(id,true));
}
function expandedSign(index,fromShelf=false){
  const [title,body,yes,no]=verses[index],more=plumNotes[index];
  const {book,tools}=makeSheet(title,true);
  const saved=favorites().includes(index);
  const key=shelfKey();
  tool(tools,saved?'取消收藏':'收藏签文',()=>{
    if(key!==shelfKey())return shelf();
    const ids=favorites().filter(id=>id!==index);
    if(!saved)ids.push(index);
    if(key)save(key,ids);else temporaryShelf=ids;
    expandedSign(index,fromShelf);
  });
  tool(tools,'收藏册',shelf);
  if(fromShelf)node('p','verse',book,'馆藏签文 · 仅重读原文');
  node('p','verse',book,body);
  if(!fromShelf)hexagram(book,{upper:dailyNumber('upper',8),lower:dailyNumber('lower',8),moving:dailyNumber('line',6)+1});
  ['开场','弹幕','氛围','片段','彩蛋'].forEach((key,i)=>entry(book,key,more[i]));
  entry(book,'宜',yes);
  entry(book,'忌',no);
}
function promptForm(kind){
  const isAsk=kind===6;
  const {book}=makeSheet(names[kind]);
  const emblem=node('div','emblem',book);
  if(isAsk){
    for(let i=0;i<3;i++)art(node('i','token',emblem),'coin');
  } else sprite(emblem,'bowl');
  const form=node('form','',book);
  form.autocomplete='off';
  const title=isAsk?'想问哪件观播小事？':'哪尾锦鲤和你合拍？';
  const label=node('label','ask',form,title);
  const input=node('input','',label);
  input.autocomplete='off';
  input.spellcheck=false;
  input.maxLength=isAsk?512:16;
  input.placeholder=isAsk?'写下 1 至 20 个可见字符':'请输入 1940 至 2020 的四位年份';
  if(!isAsk)input.inputMode='numeric';
  const hint=node('p','helper',form,isAsk?'只聊直播。问题仅在这里使用，不会保存。':'按年份尾数匹配鱼塘里的五行设定。年份不会保存。');
  const error=node('p','error',form);
  error.setAttribute('role','alert');
  let composing=false;
  const update=()=>{
    error.textContent='';
    if(isAsk)hint.textContent='只聊直播 · '+visibleChars(input.value).length+' / 20 字 · 不保存问题';
  };
  input.addEventListener('compositionstart',()=>{composing=true});
  input.addEventListener('compositionend',()=>{composing=false;update()});
  input.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&(e.isComposing||composing||e.keyCode===229))e.preventDefault();
  });
  input.oninput=()=>{if(!composing)update()};
  if(isAsk){
    const examples=node('div','examples',form);
    for(const [tag,text] of questions){
      const option=btn('',text,()=>{input.value=text;update();input.focus()},examples);
      option.type='button';
      option.textContent=tag;
    }
  }
  const submit=node('button','ink-btn',form,isAsk?'抛铜钱':'点亮鱼盆');
  submit.type='submit';
  form.onsubmit=e=>{
    e.preventDefault();
    if(composing||submit.disabled)return;
    let show;
    if(isAsk){
      const chars=visibleChars(input.value);
      if(!chars.length||chars.length>20){
        error.textContent='请写 1 至 20 个可见字符，空白不计。';return;
      }
      const topic=questionFor(chars);
      if(!topic){error.textContent='只答一件观播小事。试试下方的话题吧。';return}
      const hex=splitQuestion(chars.length);
      const variant=chars.reduce((n,c)=>n+c.codePointAt(0),0)%2;
      show=()=>{
        const {book,tools}=makeSheet(topic[0]+' · 梅花问卜',true);
        hexagram(book,hex);
        node('p','verse',book,trigramText[hex.upper]);
        const [a,b,c]=topic[3][variant];
        node('p','reading',book,a+b);
        entry(book,'小炫说',c);
        tool(tools,'再问一件',()=>promptForm(6));
      };
    }else{
      const bond=bondFor(input.value);
      if(!bond){error.textContent='请填 1940 至 2020 的四位数字。';return}
      show=()=>{
        const [element,title,a,b,c,where,tip]=bond;
        const {book,tools}=makeSheet(title,true);
        node('div','element',book,element);
        node('p','verse',book,'五行合缘 · 鱼塘自定义玩法');
        [a,b,c].forEach(t=>node('p','trait',book,t));
        entry(book,'场次',where);
        entry(book,'小炫说',tip);
        tool(tools,'重新匹配',()=>promptForm(7));
      };
    }
    input.value='';
    form.inert=true;
    submit.disabled=true;
    emblem.classList.add('cast');
    later(()=>{if(sheet.contains(form))show()},760);
  };
}
function zodiac(){
  const {book}=makeSheet('星座共鸣');
  node('p','verse',book,'小炫是'+hostSign+'。点亮你的星座，连起两颗星。');
  const ring=node('div','ring',book);
  node('span','center-star',ring,'♎︎');
  const line=node('i','starlight',ring);
  let busy=false;
  signs.forEach(([name,style,song,when,together,tip,tags],i)=>{
    const angle=i*Math.PI/6;
    const choice=btn('zodiac',name+'座',()=>{
      if(busy)return;
      busy=true;
      choice.classList.add('lit');
      line.style.rotate=(i*30-90)+'deg';
      line.classList.add('lit');
      later(()=>{
        if(!sheet.contains(ring))return;
        const {book,tools}=makeSheet(name+'座 × 鲤鱼炫·'+hostSign,true);
        node('div','pair',book,String.fromCodePoint(9800+i)+'  ✧  ♎');
        node('p','verse',book,tags);
        node('p','reading',book,style);
        entry(book,'点歌话题',song);
        entry(book,'观播时段',when);
        entry(book,'共鸣',together);
        entry(book,'小炫说',tip);
        tool(tools,'重新选星',zodiac);
      },520);
    },ring);
    choice.style.left=(50+Math.sin(angle)*41)+'%';
    choice.style.top=(50-Math.cos(angle)*41)+'%';
    node('span','',choice,String.fromCodePoint(9800+i));
    node('small','',choice,name);
  });
  const select=node('select','',book);
  select.setAttribute('aria-label','按名称选择星座');
  node('option','',select,'也可按名称选择');
  signs.forEach(([name])=>node('option','',select,name+'座'));
  select.onchange=()=>{if(select.selectedIndex)ring.querySelectorAll('button')[select.selectedIndex-1].click()};
}
function monthly(month=today.slice(0,7)){
  const issue=editions[month];
  const previous=Object.keys(editions).filter(m=>m<month).sort().at(-1);
  const current=month===today.slice(0,7);
  const {book,tools}=makeSheet(issue?issue[0]:'本月笺正在准备',!!issue);
  node('p','verse',book,month.replace('-',' 年 ')+' 月 · '+(current?'月度星势':'往期月笺'));
  node('div','moon-disc',book);
  if(issue){
    ['月初','月中','月末'].forEach((k,i)=>entry(book,k,issue[1][i]));
    node('h3','',book,'观播小记');
    issue[2].forEach(t=>node('p','trait',book,t));
    node('p','reading',book,issue[3]);
  }else node('p','reading',book,'小炫还在整理这个月的观播片段。先去星盘边坐坐吧。');
  if(previous)tool(tools,'读 '+previous+' 月笺',()=>monthly(previous));
  if(!current)tool(tools,'回到本月',()=>monthly());
}

function clearScene(){
  actor?.stop();actor=null;actorLoad=null;
  rev++;
  sceneLife.abort();
  pending.forEach(clearTimeout);
  pending.clear();
  closeSheet();
}
function render(){
  clearScene();
  sceneLife=new AbortController();
  today=day();
  const page=location.hash.replace(/^#\/?/,'').split('?')[0].replace(/\/+$/,'').toLowerCase();
  scene=Math.max(1,routes.indexOf(page));
  const n=scene>5?parents[scene]:scene;
  $('#shelf')?.remove();
  stage.replaceChildren();
  delete stage.dataset.leaving;
  stage.className='s'+n+(labels?'':' quiet');
  const p=parents[scene];
  back.textContent=p?'‹ '+names[p]:'‹ 池面';
  back.onclick=()=>p?go(p):location.hash='/home';
  $('#name').textContent=scene===1?'星梅互动馆':names[scene];
  document.title=$('#name').textContent+' · 鲤鱼炫';
  $('#notice').textContent=scene===1?'粉丝娱乐互动，内容由本地规则和主题文案生成，与实际直播安排无关。':'本内容纯属粉丝娱乐，不构成任何确定性预判。';
  [null,home,plum,stars,daily,cards][n]();
  decorate(n);
  checkArt();
  if(scene===4)tool($('#tips').parentElement,'收藏册',shelf).id='shelf';
  if(scene===6||scene===7)promptForm(scene);
  else if(scene===8)zodiac();
  else if(scene===9)monthly();
  else $('#name').focus({preventScroll:true});
}
$('#tips').onclick=()=>{
  labels=!labels;
  stage.classList.toggle('quiet',!labels);
  $('#tips').setAttribute('aria-pressed',labels);
};
sheet.addEventListener('cancel',e=>{e.preventDefault();leaveSheet()});
sheet.addEventListener('click',e=>{
  if(e.target!==sheet)return;
  const r=sheet.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)leaveSheet();
});
// 再次渲染时忽略上一景尚未返回的图片事件。
function checkArt(){
  const warning=$('.art-error');
  warning.hidden=true;
  mountActor();
  const artwork=new Set();
  for(const layer of [stage,...stage.querySelectorAll('.sprite,.coin,.gates i,.card')]){
    const image=getComputedStyle(layer).backgroundImage;
    if(image.startsWith('url('))artwork.add(image.slice(5,-2));
  }
  for(const url of artwork){
    const probe=new Image();
    probe.addEventListener('error',()=>{warning.hidden=false},{signal:sceneLife.signal});
    probe.src=url;
  }
}
$('#retry').onclick=()=>{
  render();
};
$('#xingmeiStyle').addEventListener('load',checkArt,options);
$('#xingmeiStyle').onerror=()=>{
  if(lifetime.signal.aborted)return;
  $('.hall').hidden=true;
  closeSheet();
  const message=node('p','',root,'星梅互动馆加载失败。');
  const retry=btn('','重新加载',()=>location.reload(),message);
  retry.textContent='重新加载';
  node('a','',message,'返回池面').href='#/home';
};
const vertical=matchMedia('(max-aspect-ratio:4/5)');
vertical.addEventListener('change',checkArt,options);
window.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||e.isComposing||sheet.open||document.querySelector('dialog[open]'))return;
  if(parents[scene])go(parents[scene]);
},options);
window.addEventListener('focus',syncReading,options);
window.addEventListener('storage',e=>{
  if(e.key===prefix+'sign'||e.key===prefix+'cards')syncReading();
},options);
document.addEventListener('visibilitychange',wake,options);
window.addEventListener('pagehide',()=>clearTimeout(timer),options);
window.addEventListener('pageshow',wake,options);
window.addEventListener('nn-member-change',()=>{ memory={};temporaryShelf=[];render() },options);
root.addEventListener('click',e=>{
  if(checkDate()){e.preventDefault();e.stopImmediatePropagation()}
},{...options,capture:true});
render();
wake();
return {
  render,
  destroy(){
    lifetime.abort();
    clearScene();
    clearTimeout(timer);
    barSize.disconnect();
    host.classList.remove('rest');
    root.replaceChildren();
  }
};
};
