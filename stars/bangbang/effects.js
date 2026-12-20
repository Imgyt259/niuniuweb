(() => {
  const sky = document.querySelector('.weather');
  const random = (min, max) => min + Math.random() * (max - min);
  function layer(name, count, style) {
    const group = document.createElement('div');
    group.className = name;
    for (let i = 0; i < count; i++) {
      const part = document.createElement('i');
      part.style.cssText = style(i);
      group.append(part);
    }
    sky.append(group);
    return group;
  }

  const flock = layer('flock', 5, i =>
    'left:' + [0,16,29,43,57][i] + '%;top:' + [0,27,7,39,19][i] +
    '%;animation-delay:-' + i * .37 + 's;scale:' + random(.65,1.15));
  for (const bird of flock.children) {
    bird.innerHTML = '<svg viewBox="0 0 40 16"><path d="M0 2Q13 1 20 12Q26 2 40 2Q28 5 20 16Q11 5 0 2"/></svg>';
  }

  layer('glints', 22, () =>
    'left:' + random(2,98) + '%;top:' + random(19,50) +
    '%;animation-delay:-' + random(0,5) + 's;animation-duration:' + random(2,5) + 's');
  layer('dusk', 1, () => '');
  layer('rain', matchMedia('(max-width: 860px)').matches ? 22 : 35, () =>
    'left:' + random(0,120) + '%;animation-delay:-' + random(0,2) +
    's;animation-duration:' + random(.85,1.7) + 's;opacity:' + random(.15,.65));

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  document.addEventListener('click', event => {
    if (!event.detail || reduce.matches || !event.isTrusted || event.target.closest('#overture, #flight-live, .brand')) return;
    const burst = document.createElement('div');
    burst.className = 'burst';
    burst.setAttribute('aria-hidden','true');
    burst.style.left = event.clientX + 'px';
    burst.style.top = event.clientY + 'px';
    document.body.append(burst);
    burst.textContent = '🐼';
    const drift = random(-24,24);
    burst.animate([
      {transform:'translate(-50%,-50%) scale(.35)',opacity:0},
      {transform:'translate(-50%,-120%) scale(1.18) rotate(-12deg)',opacity:1,offset:.22},
      {transform:'translate('+drift+'px,-320%) scale(.8) rotate(15deg)',opacity:0}
    ], {duration:850,easing:'ease-out',fill:'forwards'}).finished.then(() => burst.remove());
  });
})();

(() => {
  const stage = document.querySelector('#home');
  const layer = stage.querySelector('.atmosphere');
  const tide = layer.querySelector('g');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  for (let i = 0; i < 12; i++) {
    const line = document.createElementNS('http://www.w3.org/2000/svg','path');
    line.setAttribute('d', 'M0 ' + (36 + i*10) + ' C240 ' + (250 - i*7) +
      ' 390 ' + (15 + i*12) + ' 620 ' + (90 - i*6) + ' T930 60');
    tide.append(line);
  }
  for (let i = 0; i < 20; i++) {
    const dot = document.createElement('i');
    dot.style.left = Math.random()*62 + '%';
    dot.style.top = Math.random()*100 + '%';
    dot.style.animationDelay = -Math.random()*16 + 's';
    dot.style.animationDuration = 8 + Math.random()*9 + 's';
    layer.append(dot);
  }
  // One frame callback for light, portrait and weather. Keep the gradient static.
  const glow = document.createElement('div');
  glow.className = 'pointer-glow';
  layer.append(glow);
  const weather = stage.querySelector('.weather');
  const light = stage.querySelector('.film-light');
  const greeting = stage.querySelector('.colophon');
  const figure = stage.querySelector('figure');
  const mist = stage.querySelector('.ink-air');
  const title = stage.querySelector('.masthead');
  let frame = 0, pointer = null, visible = true;
  // 只在入场和切景期间短时采样。迟滞区间避免临界帧率下频繁开关。
  let sampling = false;
  function sampleMotion() {
    if (sampling || !visible || reduced.matches || document.hidden || stage.hidden) return;
    sampling = true;
    let start, last, slow = 0, frames = 0;
    function tick(now) {
      if (document.hidden || stage.hidden || !visible || reduced.matches) {
        sampling = false;
        return;
      }
      if (last !== undefined) {
        frames++;
        if (now - last > 28) slow++;
      }
      start ??= now;
      last = now;
      if (now - start < 1250) return requestAnimationFrame(tick);
      sampling = false;
      if (slow > frames * .28) { stage.classList.add('light-motion'); reset(); }
      else if (frames >= 65 && slow < frames * .05) stage.classList.remove('light-motion');
    }
    requestAnimationFrame(tick);
  }
  function draw() {
    frame = 0;
    const active = pointer && visible && !reduced.matches;
    const box = active && stage.getBoundingClientRect();
    const x = active ? pointer.clientX - box.left : 0;
    const y = active ? pointer.clientY - box.top : 0;
    glow.style.transform = active ? 'translate3d(' + x + 'px,' + y + 'px,0)' : '';
    weather.style.transform = active ? 'translateX(' + (x/box.width-.5)*18 + 'px)' : '';
    const dx = active ? x / box.width * 2 - 1 : 0;
    const dy = active ? y / box.height * 2 - 1 : 0;
    figure.style.transform = 'translate3d(' + (-7 * dx) + 'px,' + (-7 * dy) + 'px,0)';
    mist.style.transform = 'translate3d(' + (-14 * dx) + 'px,' + (-12 * dy) + 'px,0)';
    title.style.transform = 'translate3d(' + (3 * dx) + 'px,' + (3 * dy) + 'px,0)';
  }
  function reset() {
    pointer = null;
    cancelAnimationFrame(frame);
    draw();
  }
  stage.addEventListener('pointermove', event => {
    if (!visible || event.buttons || stage.classList.contains('light-motion') || reduced.matches || event.pointerType !== 'mouse') return;
    pointer = event;
    frame ||= requestAnimationFrame(draw);
  }, {passive:true});
  stage.addEventListener('pointerleave',reset);
  reduced.addEventListener('change',reset);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    stage.classList.toggle('offscreen', !visible);
    if (!visible) reset();
    else sampleMotion();
  });
  observer.observe(figure);

  // 等开场退去再展开封面，避免动画在全屏圣诞树后面播完。
  const opening = document.getElementById('noel');
  const ease = 'cubic-bezier(.22,1,.36,1)';
  function enterCover() {
    if (reduced.matches || stage.hidden || opening.open) return;
    const enter = (element, transform, delay) => {
      element.animate([{opacity:0,transform},{opacity:1,transform:'none'}],
        {duration:1050,delay,easing:ease,fill:'backwards'});
    };
    enter(title, 'translateY(18px)', 0);
    enter(stage.querySelector('.cover-copy p'), 'translateY(12px)', 90);
    enter(stage.querySelector('.cover-actions'), 'translateY(14px)', 140);
    enter(stage.querySelector('.cinema-bar'), 'translateY(14px)', 180);
    stage.querySelectorAll('.timeline button').forEach((button, i) => {
      button.animate([{transform:'translateY(20px)',opacity:0},{transform:'none'}],
        {duration:740,delay:100+i*65,easing:ease,fill:'backwards'});
    });
  }
  opening.addEventListener('close', enterCover);
  if(document.querySelector('#overture').open) document.addEventListener('ink-ready',enterCover,{once:true});
  else enterCover();

  new MutationObserver(() => {
    if (reduced.matches || !visible || stage.hidden) return;
    sampleMotion();
    draw();
    mist.animate([
      {opacity:1,transform:'scale(1)'},
      {opacity:.45,transform:'scale(1.08)',offset:.42},
      {opacity:1,transform:'scale(1)'}
    ],{duration:1050,easing:ease});
    greeting.getAnimations().forEach(a => a.cancel());
    greeting.animate([{opacity:.15,transform:'translateY(6px)'},{opacity:1,transform:'none'}], {duration:850,easing:'cubic-bezier(.22,1,.36,1)'});
    light.getAnimations().forEach(animation => animation.cancel());
    light.animate([
      {opacity:0, transform:'translateX(-55%)'},
      {opacity:.29, offset:.38},
      {opacity:0, transform:'translateX(75%)'}
    ], {duration:1100,easing:'cubic-bezier(.22,1,.36,1)'});
  }).observe(document.documentElement, {attributes:true,attributeFilter:['data-theme']});

  // 只平滑鼠标滚轮的离散步进。触控板、触屏、弹窗和横向滚动交给浏览器。
  let targetY = 0, lastWheel = -Infinity;
  window.addEventListener('wheel', event => {
    if (reduced.matches || event.defaultPrevented || event.ctrlKey || event.shiftKey ||
        event.deltaX || !event.cancelable || document.querySelector('dialog[open]') ||
        event.target.closest('textarea,select,[contenteditable],.tree-options')) return;
    const distance = event.deltaY * (event.deltaMode === 1 ? 32 : 1);
    if (event.deltaMode === 2 || Math.abs(distance) < 80 || !Number.isInteger(distance)) return;
    const max = document.documentElement.scrollHeight - innerHeight;
    if (max <= 0) return;
    event.preventDefault();
    const now = performance.now();
    if (now - lastWheel > 220 || (targetY - scrollY) * distance < 0) targetY = scrollY;
    targetY = Math.max(0, Math.min(max, targetY + distance));
    lastWheel = now;
    window.scrollTo({top:targetY, behavior:'smooth'});
  }, {passive:false});

  const letters = {
    summer: ['清晨', '风刚好，天也很蓝。今天的第一句早安，留给你。'],
    sea: ['正午', '白鸥飞过去了。忙了半天，记得给自己留一顿好吃的午饭。'],
    sunset: ['黄昏', '这一分钟的海是橘子味的。谢谢你停下来，陪我看完这场日落。'],
    christmas: ['圣诞', '树顶的星星亮了。愿你许下的心愿，都有人悄悄记得。'],
    night: ['深夜', '雨落在窗外，烦恼也先放在窗外吧。晚安，明天见。']
  };
  const card = document.getElementById('pandaCard');
  let taps = 0, last = 0;
  document.querySelector('.brand').addEventListener('click', e => {
    if (stage.hidden || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const now = performance.now();
    taps = now-last < 1200 ? taps+1 : 1;
    last = now;
    if (!reduced.matches) e.currentTarget.animate([
      {transform:'rotate(0)'},{transform:'rotate(-15deg) scale(1.16)'},{transform:'rotate(0)'}
    ], {duration:340});
    if (taps < 3) {
      if (window.scrollY) window.scrollTo(0,0);
      return;
    }
    taps = 0;
    window.openBangbangLetter();
  });
  window.openBangbangLetter = () => {
    const [period, message] = letters[document.documentElement.dataset.theme];
    card.querySelector('small span').textContent = period;
    card.querySelector('p').textContent = message;
    card.showModal();
  };
  card.addEventListener('click', e => {
    if (e.target === card && !card.matches(':hover')) card.close();
  });
})();

// 圣诞主题的常驻飘雪。
(() => {
  const winter = document.querySelector('.winter');
  const root = document.documentElement;
  function decorate() {
    if (root.dataset.theme !== 'christmas' || winter.dataset.ready) return;
    winter.dataset.ready = 'true';
    const rand = Math.random;
    for(let i=0;i<56;i++){
      const flake=document.createElement('b');
      const near=i%4===0;
      flake.style.cssText='left:'+rand()*100+'%;width:'+(near?4+rand()*4:1.5+rand()*2.5)+'px;animation-duration:'+(near?7+rand()*4:12+rand()*10)+'s;animation-delay:-'+rand()*22+'s;--wind:'+(rand()*115-55)+'px';
      winter.append(flake);
    }
  }
  new MutationObserver(decorate).observe(root,{attributes:true,attributeFilter:['data-theme']});
  decorate();
})();
