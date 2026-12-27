// 知了的平安夜。节日开屏与铃铛重播共用同一段动画。
(() => {
  const bell = document.getElementById('noel-bell');
  const cover = document.getElementById('glow85');
  const signature = cover.querySelector('.sig85 svg');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = n => Math.min(1, Math.max(0, n));
  function ease(n) {
    const t = clamp(n);
    return t * t * (3 - 2 * t);
  }

  // 复用桌宠的金蝉，复制件的渐变单独命名，以兼容桌宠展开时隐藏的原图。
  function makeCicada() {
    const bug = document.querySelector('#companion .jewel93').cloneNode(true);
    for (const def of bug.querySelectorAll('defs [id]')) {
      const old = 'url(#' + def.id + ')';
      def.id = 'noel-' + def.id;
      for (const node of [bug, ...bug.querySelectorAll('[fill],[stroke]')]) {
        for (const key of ['fill', 'stroke']) {
          if (node.getAttribute(key) === old) node.setAttribute(key, 'url(#' + def.id + ')');
        }
      }
    }
    bug.querySelector('g').insertAdjacentHTML('beforeend', `
      <g stroke="#853224" stroke-width="1">
        <path fill="#c92036" d="M32 20Q40-10 60-5Q76-2 78 12Q65 4 65 21Z"/>
        <path fill="#f74745" stroke="none" d="M36 16Q45-6 60-3Q46 0 44 14Z"/>
        <path fill="#fff8e7" d="M31 17Q47 10 66 17Q72 19 67 26Q48 20 32 26Q26 23 31 17Z"/>
        <circle cx="78" cy="12" r="6" fill="#fff8e7"/>
      </g>`);
    return bug;
  }

  function dot(ctx, x, y, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function glow(ctx, x, y, size) {
    const halo = ctx.createRadialGradient(x, y, 0, x, y, size);
    halo.addColorStop(0, '#fffad9');
    halo.addColorStop(.12, '#ffdd83cc');
    halo.addColorStop(.4, '#ff9e393e');
    halo.addColorStop(1, '#ff8c2000');
    dot(ctx, x, y, size, halo);
  }

  // 与 noel-lights.svg 共用弧线和灯泡位置。窄屏仅在播放时悬挂灯串。
  function garland(width, height) {
    const dust = cover.querySelector('.dust85');
    const style = getComputedStyle(dust, '::after');
    const box = dust.getBoundingClientRect();
    const desktop = width > 860;
    const span = desktop ? parseFloat(style.width) : Math.min(width - 188, height * .58);
    const left = desktop ? box.left + parseFloat(style.left) : 42;
    const top = desktop ? box.top + parseFloat(style.top) : width > height ? 40 : 82;
    const point = t => ({
      x: left + span * (380 * t + 20 * t * t) / 400,
      y: top + span * (10 + 240 * t - 260 * t * t) / 400
    });
    const bulbs = [.058,.157,.265,.376,.487,.602,.710,.812,.911];
    return {
      point,
      draw(ctx, progress, time) {
        ctx.beginPath();
        ctx.moveTo(left, point(0).y);
        ctx.quadraticCurveTo(left + span * .475, top + span * .325, left + span, point(1).y);
        ctx.strokeStyle = '#ffda9166';
        ctx.stroke();
        for (const t of bulbs) {
          const age = progress - (1 - t);
          const {x, y} = point(t);
          if (age > 0) glow(ctx, x, y, 18 + 14 * (1 - ease(age * 6)) + 3 * Math.sin(time * 4 + t * 20));
          dot(ctx, x, y, age > 0 ? 3.1 : 2, age > 0 ? '#fff9cd' : '#ac844a');
        }
      }
    };
  }

  // 两段三次曲线在转弯处共用切线，最后顺着灯串的方向切入。
  function approach(start, end, w, h, portrait) {
    const turn = portrait ? {x:w*.84, y:h*.46} : {x:w*.43, y:h*.63};
    const bend = portrait ? {x:w*.06, y:-h*.19} : {x:-w*.14, y:-h*.22};
    const takeoff = portrait ? {x:w*.63, y:h*.71} : {x:w*.85, y:h*.68};
    const before = {x:turn.x - bend.x, y:turn.y - bend.y};
    const after = {x:turn.x + bend.x, y:turn.y + bend.y};
    const reach = portrait ? 18 : Math.min(w - end.x - 20, h*.085);
    const approachLamp = {x:end.x + reach, y:end.y - reach*.64};
    function curve(a, b, c, d, t) {
      const u = 1 - t;
      return {
        x:u**3*a.x + 3*u*u*t*b.x + 3*u*t*t*c.x + t**3*d.x,
        y:u**3*a.y + 3*u*u*t*b.y + 3*u*t*t*c.y + t**3*d.y
      };
    }
    return time => {
      const progress = clamp((time - .12) / 2.23);
      const t = progress + .55 * (ease(progress) - progress);
      const p = t < .5 ? curve(start, takeoff, before, turn, t * 2)
                       : curve(turn, after, approachLamp, end, t * 2 - 1);
      const flutter = Math.sin(Math.PI * t) * Math.sin(5 * Math.PI * t);
      p.x += flutter * (portrait ? 10 : 4);
      p.y += flutter * (portrait ? 4 : 12);
      return p;
    };
  }

  // 以秒为单位采样，金色光带渐细，余下的碎光随时间散开。
  function drawTrail(ctx, tail, tip, time) {
    const life = .86;
    while (tail.length && time - tail[0].born >= life) tail.shift();
    const last = tail.at(-1);
    if (time < 8.56 && (!last || time - last.born >= .012)) {
      tail.push({x:tip.x, y:tip.y, born:time, drift:Math.random() * 2 - 1});
    }
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 1; i < tail.length; i++) {
      const p = tail[i], age = (time - p.born) / life;
      const alpha = (1 - age) ** 1.4;
      ctx.beginPath();
      ctx.moveTo(tail[i-1].x, tail[i-1].y);
      ctx.lineTo(p.x, p.y);
      ctx.globalAlpha = .3 * alpha;
      ctx.strokeStyle = '#ffaf29';
      ctx.lineWidth = 10 * alpha;
      ctx.stroke();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ffe38e';
      ctx.lineWidth = 3.4 * alpha;
      ctx.stroke();
      const x = p.x + p.drift * (8 + age * 24);
      const y = p.y + age * age * 46 + Math.sin(p.born * 29) * 10;
      ctx.globalAlpha = (1 - age) * (.7 + .3 * Math.sin(22 * time + p.born * 43));
      if (Math.abs(p.drift) > .72) glow(ctx, x, y, 12 * (1 - age));
      dot(ctx, x, y, (1.3 + Math.abs(p.drift) * 1.7) * (1 - age), '#fff1b3');
    }
    ctx.restore();
  }

  // 从当前页面的三条笔迹取样。重绘与飞行都使用同一个屏幕变换矩阵。
  function pen() {
    const times = [[4.15,5.5], [5.77,7.12], [7.64,8.55]];
    const lines = [...signature.querySelectorAll('.ink85')].map((path, i) => {
      const length = path.getTotalLength();
      const count = Math.ceil(length / 2);
      const points = Array.from({length:count + 1}, (_, k) => path.getPointAtLength(k * length / count));
      return {points, count, width:parseFloat(getComputedStyle(path).strokeWidth), start:times[i][0], end:times[i][1]};
    });
    return (ctx, time, from, matrix) => {
      let previous = from, lift = 3.65;
      ctx.save();
      ctx.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#fff0b2';
      ctx.shadowColor = '#ffad3f';
      ctx.shadowBlur = 9;
      for (const line of lines) {
        const t = clamp((time - line.start) / (line.end - line.start));
        const progress = .58 * t + .42 * ease(t);
        const index = Math.round(progress * line.count);
        const tip = line.points[index].matrixTransform(matrix);
        if (time < line.start) {
          const travel = ease((time - lift) / (line.start - lift));
          const arc = Math.sin(Math.PI * travel);
          const drop = tip.y - previous.y;
          previous = {
            x: previous.x + (tip.x - previous.x) * travel + arc * Math.min(20, Math.abs(drop) * .1),
            y: previous.y + drop * travel - arc * Math.min(64, 16 + Math.abs(tip.x - previous.x) * .16)
          };
          break;
        }
        ctx.lineWidth = line.width;
        ctx.beginPath();
        for (let j = 0; j <= index; j++) ctx.lineTo(line.points[j].x, line.points[j].y);
        ctx.stroke();
        previous = tip;
        lift = line.end;
        if (progress < 1) break;
      }
      ctx.restore();
      return previous;
    };
  }

  let stage, frame, timeout;
  function stop() {
    if (!stage) return;
    cancelAnimationFrame(frame);
    clearTimeout(timeout);
    stage.remove();
    stage = null;
    signature.style.removeProperty('--night-ink');
    document.body.classList.remove('noel-playing');
    bell.setAttribute('aria-pressed', 'false');
    bell.title = '知了的平安夜';
  }

  function play(opening = false) {
    if (document.hidden || stage || !document.querySelector('#companion .jewel93')) return false;
    if (document.querySelector('dialog[open]') || !cover.offsetWidth) return;
    const still = reduced.matches && !document.documentElement.hasAttribute('data-preview-motion');
    if (scrollY) window.scrollTo({top:0, behavior:'instant'});
    const w = innerWidth, h = innerHeight;
    const portrait = w <= 860 && h >= w;
    const narrow = w <= 860 && !portrait;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const scale = Math.min(devicePixelRatio, 2, 2100 / Math.max(w,h));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.scale(scale, scale);
    const pet = document.getElementById('companion').getBoundingClientRect();
    const origin = {x:pet.left + pet.width / 2, y:pet.top + pet.height / 2};
    const bug = makeCicada();
    const greeting = document.createElement('p');
    greeting.textContent = '了了，圣诞快乐';
    const write = pen();
    const lights = garland(w, h);
    const fly = approach(origin, lights.point(1), w, h, portrait);
    const snow = Array.from({length:Math.min(130, Math.ceil(w * h / 7000))}, () =>
      ({x:Math.random() * w, y:Math.random() * h, r:.55 + Math.random() ** 2 * 2.2}));
    const tail = [];
    let tilt = 0, previous = origin, lastTime = 0;
    stage = document.createElement('div');
    stage.className = 'noel-flight';
    stage.setAttribute('role', 'status');
    stage.append(canvas, bug, greeting);
    if (opening) {
      const skip = document.createElement('button');
      skip.type = 'button';
      skip.textContent = '跳过 ›';
      skip.setAttribute('aria-label', '跳过开屏动画');
      skip.addEventListener('click', stop);
      stage.append(skip);
    }
    document.body.append(stage);
    document.body.classList.add('noel-playing');
    bell.setAttribute('aria-pressed', 'true');
    bell.title = '结束播放';
    const started = performance.now();

    function draw(now) {
      if (document.hidden) return;
      const time = still ? 9 : (now - started) / 1000;
      const duration = 13;
      if (time >= duration || !signature.getClientRects().length || document.querySelector('dialog[open]')) return stop();
      const fade = ease(time / .6) * ease((duration - time) / .7);
      const along = clamp((time - 2.35) / 1.3);
      const lightProgress = along * .52 + ease(along) * .48;
      const landed = ease((time - 8.55) / .45);
      const sig = signature.getBoundingClientRect();
      const matrix = signature.getScreenCTM();
      // 第二笔最高处在右侧转折点，旋转后的包围框顶边会明显高于实际墨迹。
      const inkTop = new DOMPoint(422, 51).matrixTransform(matrix).y;
      const wireBottom = lights.point(.46).y;
      const tight = narrow || inkTop - wireBottom < 55;
      signature.style.setProperty('--night-ink', 1 - fade * .86);
      stage.style.opacity = fade;
      ctx.clearRect(0, 0, w, h);
      for (const flake of snow) {
        const y = (flake.y + time * (28 + 20 * flake.r)) % h;
        dot(ctx, flake.x + 17 * Math.sin(time + y / 72), y, flake.r, '#fff9ea99');
      }
      // 短屏在落笔后让灯串淡出，留出祝福的位置。
      if (tight) ctx.globalAlpha = 1 - ease((time - 7.65) / .9);
      lights.draw(ctx, lightProgress, time);
      ctx.globalAlpha = 1;
      let tip = time < 2.35 ? fly(time) : lights.point(1 - lightProgress);
      if (time >= 3.65) tip = write(ctx, time, tip, matrix);
      if (!still) drawTrail(ctx, tail, tip, time);
      glow(ctx, tip.x, tip.y, 34 + 8 * landed);
      const dt = Math.max(.001, time - lastTime);
      const speed = (tip.x - previous.x) / dt;
      const bank = Math.max(-48, Math.min(26, speed * .065));
      tilt += (bank - tilt) * (1 - Math.exp(-dt * 10));
      previous = tip;
      lastTime = time;
      const size = 1 - .36 * ease((time - 3.5) / .7) + landed * .22;
      stage.classList.toggle('landed', time > 8.55);
      bug.style.transform = 'translate(' + tip.x + 'px,' + (tip.y - 17 * landed) + 'px) rotate(' + tilt + 'deg) scale(' + size + ')';
      greeting.style.opacity = landed;
      greeting.style.left = Math.max(110, sig.left + sig.width * .5) + 'px';
      const baseline = portrait ? inkTop - 26 : tight ? inkTop - 21 : (wireBottom + inkTop) / 2;
      greeting.style.top = Math.max(narrow ? 64 : 92, baseline + 8 * (1 - landed)) + 'px';
      if (!still) frame = requestAnimationFrame(draw);
    }
    draw(started);
    if (still) timeout = setTimeout(stop, 5200);
    return true;
  }
  dayCycle.onOpening('christmas', () => play(true));
  bell.addEventListener('click', () => stage ? stop() : play());
  document.addEventListener('keydown', event => { if (event.key === 'Escape') stop(); });
  document.addEventListener('portraitchange', stop);
  document.addEventListener('visibilitychange', stop);
  reduced.addEventListener('change', stop);
  for (const type of ['resize', 'hashchange', 'pagehide']) addEventListener(type, stop);
  addEventListener('scroll', () => { if (scrollY > 4) stop(); }, {passive:true});
})();
