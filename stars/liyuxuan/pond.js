(function () {
  'use strict';
  var canvas = document.getElementById('lyPondCanvas');
  if (!canvas) return;
  var ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;
  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var W = 0, H = 0, dpr = 1, raf = null, mode = 'home', last = 0;
  var orderedFish = [], waterGradient = null, activeUntil = 0;
  var hiddenAt = null, pausedTime = 0;
  var pointer = { x: -9999, y: -9999, active: false };
  var fish = [], food = [], waves = [], ducks = [], dragonflies = [];
  var tow = null, stillFeedbackTimer = 0;
  var TAU = Math.PI * 2;
  var scene = canvas.parentElement;
  var habitat = window.LyHabitat.create(scene);
  var KOI_SPINE_U = [0, 1 / 6, 1 / 3, .48, .60, .70, .78, .845, .90, .94, .973, 1];
  var KOI_WIDTH_PROFILE = [.48, .78, .94, .82, .58, .28, .10];
  var KOI_SPINE_FOLLOW = KOI_SPINE_U.map(function (u, i) { return i ? 1 - Math.pow(1 - (.34 - u * 6 * .018), 1 / ((u - KOI_SPINE_U[i - 1]) * 6)) : 0; });
  var KOI_SPINE_WIDTHS = KOI_SPINE_U.map(function (u) { var p = u * 6, i = Math.min(5, Math.floor(p)); return KOI_WIDTH_PROFILE[i] + (KOI_WIDTH_PROFILE[i + 1] - KOI_WIDTH_PROFILE[i]) * (p - i); });
  var styles = [
    { base: '#f1eee3', marks: ['#dc4938'], pattern: 'kohaku' },
    { base: '#f4f1e7', marks: ['#d84b39', '#241f20'], pattern: 'utsuri' },
    { base: '#252b2b', marks: ['#eee9de', '#d95643'], pattern: 'utsuri' },
    { base: '#e4b954', marks: ['#b37a28', '#f7e1a4'], pattern: 'gold' },
    { base: '#f8fbfd', marks: ['#c9d8e2'], pattern: 'tancho' },
    { base: '#6f8584', marks: ['#eef2ed', '#314a51'], pattern: 'asagi' },
    { base: '#e6e1d7', marks: ['#273239'], pattern: 'karasu' },
    { base: '#bd765a', marks: ['#f2d8aa', '#6f4439'], pattern: 'cloud' }
  ];
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function makeMarks(style) {
    function mark(x, y, rx, ry, color, rot) { return { sample: spineSample((.86 - x) / 1.82), y: y, rx: rx, ry: ry, color: color, rot: rot || 0 }; }
    var m = style.marks;
    if (style.pattern === 'tancho') return [mark(.47, 0, .18, .39, m[0], rand(-.12, .12))];
    if (style.pattern === 'kohaku') return [mark(.36, -.12, .25, .38, m[0], -.38), mark(-.08, .16, .28, .34, m[0], .4), mark(-.48, -.11, .17, .3, m[0], -.12)];
    if (style.pattern === 'utsuri') return [mark(.38, -.14, .2, .4, m[0], -.42), mark(-.02, .19, .25, .42, m[1] || m[0], .4), mark(-.48, -.1, .17, .34, m[0], -.2)];
    if (style.pattern === 'gold') return [mark(.18, -.08, .34, .48, m[0], -.2), mark(-.35, .12, .2, .34, m[1] || m[0], .4)];
    if (style.pattern === 'asagi') return [0, 1, 2, 3, 4].map(function (i) { return mark(-.42 + i * .19, rand(-.06, .06), .06, .2, m[0], rand(-.22, .22)); }).concat([mark(.24, -.38, .2, .18, m[1], -.3), mark(.24, .38, .2, .18, m[1], .3)]);
    if (style.pattern === 'karasu') return [mark(.46, 0, .14, .32, m[0], 0)];
    var result = [];
    for (var i = 0; i < 4; i++) result.push(mark(rand(-.45, .45), rand(-.32, .32), rand(.12, .25), rand(.25, .5), m[i % m.length], rand(-.8, .8)));
    return result;
  }
  // All fish share the same segment positions. Only the live coordinates change.
  function spineSample(u) {
    const distance = clamp(u, 0, 1);
    let index = 0;
    while (index < KOI_SPINE_U.length - 2 && KOI_SPINE_U[index + 1] < distance) index++;
    const start = KOI_SPINE_U[index];
    return { index, mix: (distance - start) / (KOI_SPINE_U[index + 1] - start) };
  }
  const shoulderSample = spineSample(.22), backSample = spineSample(.82), eyeSample = spineSample(.19);
  // Drawing is synchronous. No point escapes draw(), including when switching canvases.
  const drawSpine = KOI_SPINE_U.map(u => ({ u, x: 0, y: 0, angle: 0, width: 0 }));
  const topEdge = KOI_SPINE_U.map(() => ({ x: 0, y: 0 }));
  const bottomEdge = KOI_SPINE_U.map(() => ({ x: 0, y: 0 }));
  function sampleSpine(spine, sample) {
    const { index, mix } = sample;
    const a = spine[index], b = spine[index + 1];
    const delta = Math.atan2(Math.sin(b.angle - a.angle), Math.cos(b.angle - a.angle));
    sample.x = a.x + (b.x - a.x) * mix;
    sample.y = a.y + (b.y - a.y) * mix;
    sample.angle = a.angle + delta * mix;
    sample.width = a.width + (b.width - a.width) * mix;
    return sample;
  }
  function koiBodyPath(spine, path) {
    for (let i = 0; i < spine.length; i++) {
      const p = spine[i], nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
      topEdge[i].x = p.x - nx * p.width;
      topEdge[i].y = p.y - ny * p.width;
      bottomEdge[i].x = p.x + nx * p.width;
      bottomEdge[i].y = p.y + ny * p.width;
    }
    const head = spine[0], segment = Math.hypot(spine[1].x - head.x, spine[1].y - head.y);
    const noseX = head.x + segment * .27, last = spine.length - 1;
    path.moveTo(topEdge[0].x, topEdge[0].y);
    for (let i = 1; i < last; i++) {
      const a = topEdge[i], b = topEdge[i + 1];
      path.quadraticCurveTo(a.x, a.y, (a.x + b.x) * .5, (a.y + b.y) * .5);
    }
    path.lineTo(topEdge[last].x, topEdge[last].y);
    path.lineTo(bottomEdge[last].x, bottomEdge[last].y);
    for (let i = last - 1; i > 0; i--) {
      const a = bottomEdge[i], b = bottomEdge[i - 1];
      path.quadraticCurveTo(a.x, a.y, (a.x + b.x) * .5, (a.y + b.y) * .5);
    }
    path.lineTo(bottomEdge[0].x, bottomEdge[0].y);
    // The head is always horizontal in fish-local coordinates.
    path.quadraticCurveTo(noseX, head.width * .72, noseX, 0);
    path.quadraticCurveTo(noseX, -head.width * .72, topEdge[0].x, topEdge[0].y);
    path.closePath();
  }
  function Koi(index) {
    this.index = index; this.style = styles[index % styles.length]; this.marks = makeMarks(this.style);
    this.size = rand(12, 26) * clamp(Math.min(W, H) / 860, .58, 1.05); this.depth = rand(.48, 1.04); this.school = index % 5;
    this.x = rand(-40, W + 40); this.y = rand(50, H - 20); this.vx = rand(-.52, .52); this.vy = rand(-.32, .32);
    this.heading = Math.atan2(this.vy, this.vx); this.phase = rand(0, TAU); this.visualSpeed = .4; this.bodyWidth = rand(.82, 1.08); this.tailLength = rand(.84, 1.2); this.finSize = rand(.86, 1.15); this.spineAngles = Array(KOI_SPINE_U.length).fill(this.heading); this.foodCooldown = 0;
  }
  // A short lived invitation to a few of the existing pond fish.
  let play = null;
  function shore(x, y) {
    const r = canvas.getBoundingClientRect();
    return { x: x - r.left, y: y - r.top };
  }
  function waveAt(x, y, size = 0.7) {
    const pt = shore(x, y);
    activeUntil = performance.now() + 1500;
    const ring = addWave(pt.x, pt.y, size);
    if (reduced) {
      ring.age = 190;
      tick(performance.now());
      clearTimeout(stillFeedbackTimer);
      stillFeedbackTimer = setTimeout(clearStillFeedback, 680);
    }
  }
  function gather(action, x, y) {
    const t = performance.now(),
      pt = shore(x, y);
    const sorted = fish.map((k) => ({ k, d: Math.hypot(k.x - pt.x, k.y - pt.y) })).sort((a, b) => a.d - b.d);
    const group = new Map();
    if (action === 'fish' && sorted.length > 1) {
      const limit = sorted.filter((o) => o.d < Math.max(125, sorted[0].d + 85)).length;
      const pick = Math.floor(Math.random() * Math.min(4, limit));
      if (pick) sorted.unshift(sorted.splice(pick, 1)[0]);
    }
    sorted.slice(0, action === 'feed' ? 6 : 3).forEach(({ k, d }, i) => {
      group.set(k, {
        n: i,
        start: t + i * rand(65, 175),
        pace: clamp(d / rand(92, 133), 1.12, 3.8),
        theta: rand(0, TAU),
        spin: i % 2 ? 1 : -1,
      });
    });
    play = { ...pt, action, t, group, bite: null };
    activeUntil = t + 8700;
    return play;
  }
  function swimTo(k, angle, speed, limit) {
    const dif = angle - k.heading,
      turn = clamp(Math.atan2(Math.sin(dif), Math.cos(dif)), -limit, limit);
    const v = Math.hypot(k.vx, k.vy),
      s = v + (speed * (0.59 + 0.41 * Math.max(0, Math.cos(dif))) - v) * 0.116;
    k.vx = s * Math.cos(k.heading + turn);
    k.vy = s * Math.sin(k.heading + turn);
  }
  function guide(k) {
    if (!play && !k.dart) return;
    const t = performance.now();
    if (k.dart) {
      const age = (t - k.dart.t) / 840;
      if (age >= 1) k.dart = null;
      else if (age >= 0) {
        swimTo(k, k.dart.angle, k.dart.v * (1 - age * 0.77), 0.122);
        return;
      }
    }
    if (!play) return;
    const slot = play.group.get(k);
    if (!slot || t < slot.start || t - play.t > 9000) return;
    const casting = play.action === 'fish',
      lead = casting && slot.n === 0;
    let tx = play.x,
      ty = play.y;
    if (!casting) {
      let best = 1e9;
      for (const m of food)
        if (m.gift && m.life > 0) {
          const gap = Math.hypot(k.x - m.x, k.y - m.y);
          if (gap < best) {
            best = gap;
            tx = m.x;
            ty = m.y;
          }
        }
      if (best === 1e9 && t - play.t > 900) return;
    }
    const dx = tx - k.x,
      dy = ty - k.y,
      d = Math.hypot(dx, dy);
    let angle = Math.atan2(dy, dx),
      speed = clamp(d * 0.027, 0.54, slot.pace);
    if (casting && !lead) {
      const r = 24 + k.size + slot.n * 7;
      angle += slot.spin * clamp(1.57 + (r - d) * 0.024, 0, 2.42);
      speed = Math.max(0.72, speed * 0.86);
    } else if (lead) {
      if (d < Math.max(15, k.size * k.depth * 1.54) && !play.bite) {
        play.bite = k;
        play.time = t;
        addWave(tx, ty, 0.87);
      }
      if (play.bite) {
        const fight = t - play.time,
          nose = k.size * k.depth * 1.38;
        const wave = Math.sin(fight * 0.018),
          swish = Math.sin(fight * 0.027 + 0.42);

        const arc = angle + 0.53 * wave;
        const wantX = tx - nose * Math.cos(arc) + 5 * swish;
        const wantY = ty - nose * Math.sin(arc) + 3 * wave;
        k.x += (wantX - k.x) * 0.115;
        k.y += (wantY - k.y) * 0.115;
        angle += wave * 0.66;
        speed = 0.115;
      }
    } else if (d < Math.max(8, k.size * k.depth * 0.93)) {
      const m = food.find((m) => m.gift && m.life > 0 && m.x === tx && m.y === ty);
      if (m) {
        m.life = 0;
        addWave(tx, ty, 0.42);
        k.dart = { t, angle: k.heading + slot.spin * 1.1, v: 1.2 };
      }
    }
    swimTo(k, angle + Math.sin(t * 0.003 + slot.theta) * 0.087, speed, lead ? 0.101 : 0.082);
  }
  function reel(sign, layer, anchorX, anchorY, scale) {
    if (!play?.bite) return;
    const k = play.bite,
      pt = shore(anchorX, anchorY);
    const ox = anchorX - pt.x,
      oy = anchorY - pt.y;
    const startX = k.x + ox,
      startY = k.y + oy,
      theta = k.heading;
    const real = k.size * k.depth,
      rise = clamp(86 * scale, 55, 114);
    const surface = clamp((W < 600 ? 13.6 : 21) / real, 1.1, 2.65);
    const bend = rand(0, TAU),
      swimPhase = rand(0.91, 1.14);
    const caught = (k.leaping = { overlay: true });
    const close = clamp(anchorX - sign * rise * 0.35, 28, W - 28);
    const landingX = clamp(close + sign * rise * rand(0.74, 1.11), 26, W - 26);
    const landingY = clamp(anchorY + rand(-6, 12) * scale, 32, H - 20);
    const others = [...play.group.keys()].filter((v) => v !== k);
    play = null;
    activeUntil = performance.now() + 2900;
    const mix = (a, b, t) => a + (b - a) * t;
    function ease(t) {
      t = clamp(t, 0, 1);
      return t * t * (3 - 2 * t);
    }
    function flee() {
      if (k.leaping !== caught) return;
      k.leaping = null;
      k.x = sign > 0 ? -38 : W + 38;
      k.y = rand(54, Math.max(60, H - 32));
      k.heading = sign > 0 ? 0 : Math.PI;
      k.spineAngles.fill(k.heading);
      k.vx = sign * 0.62;
      k.vy = rand(-0.2, 0.2);
      for (const other of others)
        if (Math.hypot(other.x - pt.x, other.y - pt.y) < 100) {
          other.dart = {
            t: performance.now(),
            angle: Math.atan2(other.y - pt.y, other.x - pt.x),
            v: rand(1.5, 2.35),
          };
        }
    }
    function frame(t) {
      if (k.leaping !== caught) return;
      const up = ease(t / 462),
        fall = 0,
        turn = ease(fall);
      const suspended = up * (1 - turn),
        osc = t * 0.026 * swimPhase + bend;
      const height = Math.min(rise, Math.max(22, anchorY - 33));
      const zoom = mix(1, surface, up) * Math.max(0.001, 1 - ease((t - 540) / 334));
      const head = -Math.PI * 0.5 + sign * (0.15 + 0.22 * Math.sin(osc)) * up;
      const away = -Math.PI * 0.5 + sign * (Math.PI * 0.86);
      const delta = Math.atan2(Math.sin(head - theta), Math.cos(head - theta));
      const angle = mix(theta + delta * ease(t / 225), theta + delta + (away - head), turn);
      const ax = mix(startX, close, up) + sign * (5 * Math.sin(osc * 0.52) * suspended * scale);
      const centerX = mix(ax, landingX, fall * (1.58 - 0.58 * fall));
      const centerY = mix(startY, anchorY, up) + fall * (landingY - anchorY);
      const z = height * up * (1 - fall * fall) + 4 * scale * Math.sin(osc * 0.92) * suspended;
      k.x = centerX - ox;
      k.y = centerY - oy;
      k.heading = angle;
      for (let i = 0; i < k.spineAngles.length; i++) {
        const u = i / (k.spineAngles.length - 1);
        k.spineAngles[i] =
          angle + u * (0.9 * Math.sin(osc - u * 4.45) * up + 0.48 * sign * Math.sin(fall * Math.PI));
      }
      const x = centerX,
        y = centerY - z;
      layer.save();
      layer.fillStyle = 'rgba(0,24,36,.3)';
      layer.beginPath();
      layer.ellipse(centerX, centerY + 2, real * 1.28, real * 0.33, 0, 0, TAU);
      layer.fill();
      layer.translate(x, y);
      layer.scale(zoom, zoom);
      layer.translate(-k.x, -k.y);
      k.draw(layer, performance.now());
      layer.restore();
      const nose = real * zoom * 1.43;
      if (t >= 874) flee();
      return { x: x + Math.cos(angle) * nose, y: y + Math.sin(angle) * nose, bodyX: x, bodyY: y, fall };
    }
    return { frame, release: flee, x: landingX, y: landingY };
  }

  const models = [];
  function specimen(el, index, time, hero) {
    const k = models[index] || (models[index] = new Koi(index));
    const g = el.getContext('2d'),
      w = el.width,
      h = el.height,
      t = time * 0.001;
    g.clearRect(0, 0, w, h);
    k.size = w * (hero ? 0.188 : 0.187);
    k.depth = 1;
    k.finSize = 1.08;
    k.tailLength = 1.08;
    k.bodyWidth = 0.95;
    k.x = w * (hero ? 0.575 + 0.035 * Math.sin(t * 1.14) : 0.56);
    k.y = h * (hero ? 0.485 + Math.cos(t * 1.7) * 0.078 : 0.47);
    k.vx = 1.5;
    k.vy = 0.3;
    k.heading = hero ? -0.21 + 0.17 * Math.sin(t * 1.31) : -0.61 + 0.09 * Math.cos(t);
    for (let j = 0; j < k.spineAngles.length; j++) {
      const u = j / (k.spineAngles.length - 1);
      k.spineAngles[j] = k.heading + Math.sin(3 * t + index * 0.9 - u * 4.78) * u * 0.94 + 0.29 * u;
    }
    if (hero) {
      g.save();
      g.strokeStyle = '#c9eeef69';
      g.lineWidth = 1.8;
      for (let j = 0; j < 14; j++) {
        const x = (0.09 + 0.82 * ((j * 0.637) % 1)) * w,
          y = (1 - ((j * 0.338 + t * 0.075) % 1)) * h;
        g.beginPath();
        g.arc(x, y, 2 + (j % 3) * 2, 0, TAU);
        g.stroke();
      }
      g.restore();
    }
    k.draw(g, time);
  }

  const companion = {
    specimen,
    waveAt,
    gather,
    reel,
    pellet(x, y) {
      const m = shore(x, y);
      food.push({ ...m, gift: true, life: 240 });
      if (food.length > 15) food.shift();
      waveAt(x, y, 0.36);
    },
    stop() {
      play = null;
    },
  };

  Koi.prototype.update = function (dt, now) {
    if (this.leaping) return;
    var self = this, sepX = 0, sepY = 0, aliX = 0, aliY = 0, cohX = 0, cohY = 0, neighbors = 0;
    fish.forEach(function (other) { if (other === self || other.school !== self.school) return; var dx = other.x - self.x, dy = other.y - self.y, dist = Math.hypot(dx, dy); if (dist > 0 && dist < 150) { neighbors++; aliX += other.vx; aliY += other.vy; cohX += other.x; cohY += other.y; if (dist < 48) { sepX -= dx / dist; sepY -= dy / dist; } } });
    if (neighbors) { aliX = aliX / neighbors - this.vx; aliY = aliY / neighbors - this.vy; cohX = cohX / neighbors - this.x; cohY = cohY / neighbors - this.y; }
    this.vx += sepX * .013 + aliX * .0025 + cohX * .00002; this.vy += sepY * .013 + aliY * .0025 + cohY * .00002; this.vx += Math.sin(now * .00035 + this.phase) * .0009; this.vy += Math.cos(now * .00027 + this.phase) * .0007;
    if (pointer.active) { var px = this.x - pointer.x, py = this.y - pointer.y, pd = Math.hypot(px, py); if (pd < 190 && pd > 0) { var force = (190 - pd) / 190; this.vx += (px / pd) * force * .035; this.vy += (py / pd) * force * .028; } }
    if (bow) turnAway(this);
    var targetFood = null, targetDist = 9999;
    food.forEach(function (m) { var fx = m.x - self.x, fy = m.y - self.y, fd = Math.hypot(fx, fy); if (fd < 240 && fd < targetDist) { targetFood = m; targetDist = fd; } });
    if (targetFood) { this.vx += (targetFood.x - this.x) / Math.max(1, targetDist) * .016; this.vy += (targetFood.y - this.y) / Math.max(1, targetDist) * .013; if (targetDist < Math.max(8, this.size * .45) && this.foodCooldown <= 0) { targetFood.life = 0; this.foodCooldown = 22; addWave(targetFood.x, targetFood.y, .72); } }
    this.foodCooldown = Math.max(0, this.foodCooldown - 1); var speed = Math.hypot(this.vx, this.vy), maxSpeed = .92 + this.depth * .18; if (speed > maxSpeed) { this.vx *= .96; this.vy *= .96; } if (speed < .16) { this.vx += Math.cos(this.heading) * .012; this.vy += Math.sin(this.heading) * .012; }
    if (play || this.dart) guide(this);
    this.heading = Math.atan2(this.vy, this.vx); this.spineAngles[0] = this.heading;
    for (var i = this.spineAngles.length - 1; i >= 1; i--) { var delta = Math.atan2(Math.sin(this.spineAngles[i - 1] - this.spineAngles[i]), Math.cos(this.spineAngles[i - 1] - this.spineAngles[i])); this.spineAngles[i] += delta * KOI_SPINE_FOLLOW[i] * .16; var parent = this.spineAngles[i - 1], bend = Math.atan2(Math.sin(this.spineAngles[i] - parent), Math.cos(this.spineAngles[i] - parent)); this.spineAngles[i] = parent + clamp(bend, -1.4 * (KOI_SPINE_U[i] - KOI_SPINE_U[i - 1]), 1.4 * (KOI_SPINE_U[i] - KOI_SPINE_U[i - 1])); }
    this.x += this.vx * (dt * 60); this.y += this.vy * (dt * 60); var pad = 60; if (this.x < -pad) this.x = W + pad; if (this.x > W + pad) this.x = -pad; if (this.y < -pad) this.y = H + pad; if (this.y > H + pad) this.y = -pad;
  };
  Koi.prototype.draw = function (g, now, escort, leader) {
    var s = leader ? leader.radius : this.size * this.depth, l = s * 1.7, w = s * .6 * this.bodyWidth;
    if (leader) w *= leader.girth;
    var swim, amplitude, tailBeat = 1;
    if (leader) {
      swim = leader.beat;
      amplitude = .12 + leader.thrust * .46 + .08 * smooth(leader.out);
      tailBeat = .56 + leader.thrust * .86 + .44 * smooth(leader.out);
    } else if (escort) {
      swim = this.phase;
      amplitude = .19 + this.speed * .36;
      tailBeat = .66 + this.speed * .72;
    } else {
      this.visualSpeed += (Math.hypot(this.vx, this.vy) - this.visualSpeed) * .08;
      swim = (now * .0023 + this.phase) % TAU;
      amplitude = .12 + Math.min(this.visualSpeed, 2) * .1;
    }
    var spine = drawSpine;
    spine[0].x = l * .86;
    spine[0].width = w * KOI_SPINE_WIDTHS[0];
    for (var i = 1; i < KOI_SPINE_U.length; i++) {
      var u = KOI_SPINE_U[i], segment = l * 1.82 * (u - KOI_SPINE_U[i - 1]);
      var bend = Math.atan2(Math.sin(this.spineAngles[i] - this.heading), Math.cos(this.spineAngles[i] - this.heading));
      var sway = Math.sin(swim - u * 4.32) * u * (escort ? .5 + .5 * u : u) * amplitude;
      var angle = clamp(bend + sway, -1.75 * u, 1.75 * u), prev = spine[i - 1];
      spine[i].x = prev.x - Math.cos(angle) * segment;
      spine[i].y = prev.y - Math.sin(angle) * segment;
      spine[i].angle = angle;
      spine[i].width = w * KOI_SPINE_WIDTHS[i];
    }
    var tailJoint = spine[spine.length - 1];
    if (leader) drawWake(g, this, leader.thrust * .8, s);
    if (escort) drawWake(g, this, this.speed);
    var bodyPath = new Path2D(); koiBodyPath(spine, bodyPath); g.save(); g.translate(this.x, this.y); g.rotate(this.heading); g.globalAlpha = leader ? leader.opacity : clamp(.48 + this.depth * .45, .4, .96); g.save(); g.translate(escort ? s * .13 : 2.5, escort ? s * .27 : 5 + this.depth * 2); g.fillStyle = 'rgba(0, 14, 23, .24)'; g.fill(bodyPath); g.restore();
    var tail = l * (.22 + .32 * this.tailLength), beat = Math.sin(swim - 4.9) * tailBeat, lag = Math.sin(swim - 5.45) * w * .16 * tailBeat; g.save(); g.translate(tailJoint.x, tailJoint.y); g.rotate(tailJoint.angle + beat * .2); g.fillStyle = this.style.base; g.globalAlpha *= .58;
    function caudal(spread, tip) { g.beginPath(); g.moveTo(0, -w * .1); g.bezierCurveTo(-tail * .26, -w * .12, -tail * .6, -spread, -tail * .99, -tip + lag * .5); g.quadraticCurveTo(-tail * .72, lag * .5, -tail * .99, tip + lag * .5); g.bezierCurveTo(-tail * .6, spread, -tail * .26, w * .12, 0, w * .1); g.closePath(); g.fill(); }
    caudal(w * .42, w * .36); g.globalAlpha *= .6; caudal(w * .25, w * .21); g.restore();
    var shoulder = sampleSpine(spine, shoulderSample); g.save(); g.translate(shoulder.x, shoulder.y); g.rotate(shoulder.angle);
    if (leader) g.scale(1, 1 + .16 * Math.sin(swim * 1.4) * (1 - leader.out));
    g.fillStyle = this.style.base; g.globalAlpha *= .55; g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = Math.max(.5, s * .02); g.beginPath(); g.moveTo(0, -w * .43); g.bezierCurveTo(-l * .02, -w * .7, -l * .1, -w * .99, -l * .25, -w * .92); g.bezierCurveTo(-l * .18, -w * .6, -l * .08, -w * .35, 0, -w * .27); g.fill(); g.stroke(); g.beginPath(); g.moveTo(0, w * .43); g.bezierCurveTo(-l * .02, w * .7, -l * .1, w * .99, -l * .25, w * .92); g.bezierCurveTo(-l * .18, w * .6, -l * .08, w * .35, 0, w * .27); g.fill(); g.stroke(); g.restore();
    g.fillStyle = this.style.base; g.fill(bodyPath); g.strokeStyle = 'rgba(42, 52, 53, .54)'; g.lineWidth = Math.max(.6, s * .042); g.stroke(bodyPath); g.save(); g.clip(bodyPath); this.marks.forEach(function (m) { var spot = sampleSpine(spine, m.sample), nx = -Math.sin(spot.angle), ny = Math.cos(spot.angle); g.save(); g.translate(spot.x + nx * m.y * w, spot.y + ny * m.y * w); g.rotate(spot.angle + m.rot); g.fillStyle = m.color; g.beginPath(); g.ellipse(0, 0, m.rx * l, m.ry * w, 0, 0, TAU); g.fill(); g.restore(); });
    // Gradients use local coordinates. Rebuild only if the fish changes width.
    if (this.sheenWidth !== w) {
      const sheen = g.createLinearGradient(0, -w, 0, w);
      sheen.addColorStop(0, 'rgba(255,255,255,.24)');
      sheen.addColorStop(.45, 'rgba(255,255,255,.03)');
      sheen.addColorStop(1, 'rgba(24,55,58,.18)');
      this.sheen = sheen;
      this.sheenWidth = w;
    }
    g.fillStyle = this.sheen;
    g.fillRect(-l * 1.1, -w, l * 2.2, w * 2); g.restore();
    g.strokeStyle = 'rgba(255,255,245,.3)'; g.lineWidth = Math.max(.55, s * .035); g.beginPath(); var back = sampleSpine(spine, backSample); g.moveTo(back.x, back.y); for (var k = spine.length - 1; k >= 1; k--) if (spine[k].u < .82) g.lineTo(spine[k].x, spine[k].y); g.stroke();
    var eye = sampleSpine(spine, eyeSample), ex = -Math.sin(eye.angle), ey = Math.cos(eye.angle), er = Math.max(.8, s * .065); [-1, 1].forEach(function (side) { var x = eye.x + ex * side * eye.width * .86, y = eye.y + ey * side * eye.width * .86; g.fillStyle = 'rgba(19,23,24,.95)'; g.beginPath(); g.arc(x, y, er, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,250,.9)'; g.beginPath(); g.arc(x + Math.cos(eye.angle) * er * .24, y + Math.sin(eye.angle) * er * .24, er * .3, 0, TAU); g.fill(); }); g.restore();
  };
  function resize() {
    var oldW = W, oldH = H;
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    waterGradient = null;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    habitat.resize(W, H);
    if (!fish.length) makeFish();
    if (!ducks.length) makeAnimals();
    else if (oldW && oldH) {
      var sx = W / oldW, sy = H / oldH;
      var oldScale = clamp(Math.min(oldW, oldH) / 760, .58, 1.05), scale = clamp(Math.min(W, H) / 760, .58, 1.05);
      ducks.forEach(function (duck) {
        duck.x *= sx; duck.y *= sy;
        if (typeof duck.targetX === 'number') duck.targetX *= sx;
        if (typeof duck.targetY === 'number') duck.targetY *= sy;
        duck.scale = scale;
      });
      dragonflies.forEach(function (d) {
        d.x *= sx; d.y *= sy; d.targetX *= sx; d.targetY *= sy;
        d.size *= scale / oldScale;
      });
      var ratio = clamp(Math.min(W, H) / 860, .58, 1.05) / clamp(Math.min(oldW, oldH) / 860, .58, 1.05);
      fish.forEach(function (f) { f.x *= sx; f.y *= sy; f.size *= ratio; });
    }
  }

  function drawWake(g, koi, speed, s = koi.size) {
    var weight = clamp(s * .056, .8, 1.3);
    g.save();
    g.lineCap = 'round';
    if (speed > .04) {
      g.translate(koi.x, koi.y);
      g.rotate(koi.heading);
      g.lineWidth = weight * .82;
      g.strokeStyle = 'rgba(198, 247, 246, ' + (.36 * speed) + ')';
      for (var side = -1; side <= 1; side += 2) {
        var spread = .84 + speed * .24 + .06 * Math.sin(koi.phase + side);
        g.beginPath();
        g.moveTo(1.44 * s, side * s * .33);
        g.quadraticCurveTo(.84 * s, side * s * .79, -s * (.3 + speed), side * s * spread);
        g.stroke();
      }
    }
    g.restore();
  }

  // Arc length along the straight edges and quarter-circles keeps cornering smooth.
  function orbitPoint(travel) {
    const radius = tow.corner + tow.pad * .65;
    var a = tow.straightX, b = tow.straightY, arc = radius * Math.PI / 2;
    var d = (travel - Math.floor(travel)) * (2 * (a + b) + 4 * arc);
    var sign = 1;
    var cx = tow.width / 2, cy = tow.height / 2;
    if (d >= a + b + 2 * arc) {
      d -= a + b + 2 * arc;
      sign = -1;
    }
    var x, y, turn, nx, ny;
    if (d < a) {
      nx = 0; ny = -1;
      x = d - a / 2; y = -b / 2 - radius;
    } else if (d < a + arc) {
      turn = (d - a) / radius;
      nx = Math.sin(turn); ny = -Math.cos(turn);
      x = a / 2 + nx * radius; y = -b / 2 + ny * radius;
    } else if (d < a + arc + b) {
      nx = 1; ny = 0;
      x = a / 2 + radius; y = d - a - arc - b / 2;
    } else {
      turn = (d - a - arc - b) / radius;
      nx = Math.cos(turn); ny = Math.sin(turn);
      x = a / 2 + nx * radius; y = b / 2 + ny * radius;
    }
    return { x: cx + x * sign, y: cy + y * sign, nx: nx * sign, ny: ny * sign };
  }

  // Surface highlights part at the two leading corners. As the print slows,
  // the last crest moves away from the rim and dissolves among the fish.
  function drawFrameWake(g, dt, pad, velocity) {
    if (reduced) return;
    if (Math.abs(velocity) > 1) tow.leading = Math.sign(velocity);
    const drive = tow.speed;
    const lag = drive > tow.wash ? .12 : .42;
    tow.wash += (drive - tow.wash) * (1 - Math.exp(-dt / lag));
    const wash = tow.wash;
    const halfW = tow.width / 2 - tow.margin, halfH = tow.height / 2 - tow.margin;
    const radius = Math.min(pad * .39, halfH * .45, halfW * .45);
    g.save();
    g.translate(tow.width / 2, tow.height / 2);
    g.scale(tow.leading, 1);
    g.lineCap = 'round';
    for (let side = -1; side <= 1; side += 2) {
      g.save();
      g.scale(1, side);
      g.translate(halfW, halfH);
      const phase = tow.time * 1.7 + side * 2;
      const span = Math.min(halfW * 1.35, pad * (2.6 + 3.1 * wash));
      const depth = Math.min(halfH * .9, pad * 2.1);
      for (let band = 0; band < 3; band++) {
        if (band && wash < .025) break;
        const pulse = Math.sin(phase - band * 1.4);
        const gap = pad * (.055 + .018 * pulse + band * (.12 + .18 * (1 - wash)));
        const reach = span * (1 + .13 * pulse - band * .16);
        const bend = radius + gap;
        g.globalAlpha = (band ? wash * .64 / band : .26 + wash * .38) * (.86 + .14 * pulse);
        g.strokeStyle = '#e1fff9';
        g.lineWidth = band ? .85 : 1.3;
        g.beginPath();
        g.moveTo(gap + pad * .045 * pulse, -depth);
        g.bezierCurveTo(gap * .55, -depth * .72, gap * 1.3, -depth * .41, gap, -radius);
        g.bezierCurveTo(gap, -radius + .65 * bend, -radius + .54 * bend, gap, -radius, gap);
        g.bezierCurveTo(-reach * .35, gap, -reach * .62, gap + pad * (.07 + .04 * pulse), -reach, gap * .45);
        g.stroke();
      }
      // A broken glint trails the opposite edge, even in calm water.
      g.globalAlpha = .25 + .12 * Math.sin(phase) + wash * .2;
      g.lineWidth = .9;
      g.beginPath();
      const x = -2 * halfW + radius + pad * (.6 + .27 * Math.sin(phase * .53));
      g.moveTo(x, pad * .12);
      g.quadraticCurveTo(x + pad * .7, pad * .02, x + pad * 1.6, pad * .14);
      g.stroke();
      g.restore();
    }
    g.restore();
  }

  // Leave ripples on the pond itself, not on the moving canvas. Sample
  // only at emission time and leave space in the wave budget for taps.
  function leaveFrameRipple() {
    if (!tow.motion.moving || tow.speed < .2 || tow.time < tow.nextRipple || waves.length >= 4) return;
    tow.nextRipple = tow.time + rand(.45, .78);
    const frame = tow.canvas.parentElement.getBoundingClientRect();
    const pond = canvas.getBoundingClientRect();
    const x = (tow.leading > 0 ? frame.left : frame.right) - pond.left;
    if (x < 0 || x > W) return;
    const y = (tow.rippleSide > 0 ? frame.bottom : frame.top) - pond.top;
    const wave = addWave(x, y, tow.speed * .65);
    wave.scaleX *= .8;
    wave.scaleY *= .66;
    tow.rippleSide *= -1;
  }

  // Integrate travel along the rim and distance from it independently.
  // The school can overtake, lean into a push, then carry on past a corner.
  function swimAlongFrame(koi, dt) {
    const pad = tow.pad;
    const p = orbitPoint(koi.travel);
    const current = tow.current / pad;
    const push = clamp(-p.nx * current / 2.5, 0, 1);
    const cycle = tow.time * koi.pace + koi.offset;
    const beat = Math.sin(cycle * 2.7 + .6 * Math.sin(cycle));
    const stroke = clamp(.5 + .5 * beat + .22 * push * tow.thrust, 0, 1);
    const effort = clamp(.14 + .38 * stroke + tow.speed * (.18 + .34 * stroke + .24 * push), 0, 1);
    koi.speed += (effort - koi.speed) * (1 - Math.exp(-dt * 7));
    koi.phase = (koi.phase + dt * koi.pace * (2.6 + 7.2 * koi.speed)) % TAU;

    // Slip backwards relative to the print in the side currents. Behind it,
    // alternate short thrusts and glides instead of locking onto the edge.
    const cruise = koi.sense * koi.pace * (.38 + .57 * stroke);
    const sweep = .64 * Math.sin(cycle * 1.8) + .38 * Math.cos(3 * cycle);
    let along = cruise * (1 - .3 * push) + push * sweep + p.ny * current * koi.slip;
    const roam = .81 + .38 * Math.sin(cycle) + .17 * Math.sin(1.83 * cycle + koi.offset);
    const reach = koi.size * 1.46 / pad + .7 * (1 - stroke) ** 2;
    let gap = roam + (reach - roam) * push;
    // Deflect close neighbours along the tangent and into different depths.
    for (const other of tow.school) {
      if (other === koi || !other.placed) continue;
      const dx = (koi.x - other.x) / pad, dy = (koi.y - other.y) / pad;
      const d2 = dx * dx + dy * dy;
      if (d2 >= .86 || !d2) continue;
      const repel = (1 - d2 / .86) / Math.sqrt(d2);
      along += (dy * p.nx - dx * p.ny) * repel * 1.25;
      gap += (dx * p.nx + dy * p.ny) * repel * .54;
    }
    const follow = 1 - Math.exp(-dt * (3.5 + push * 3));
    if (!dt) {
      koi.gap = gap;
      koi.along = along;
    }
    koi.along += (along - koi.along) * follow;
    const normal = (clamp(gap, .25, 1.4) - koi.gap) * (2.4 + push * 2.8);
    koi.gap += normal * dt;
    koi.travel += koi.along * dt * pad / tow.perimeter;
    const offset = (koi.gap - .65) * pad;
    koi.x = p.x + p.nx * offset;
    koi.y = p.y + p.ny * offset;
    koi.placed = true;

    // Face the actual flow in pond coordinates. Let the head lead the
    // spine and let the tail finish its beat after the print comes to rest.
    const vx = current * (1 - .36 * push) - p.ny * koi.along + p.nx * normal;
    const vy = p.nx * koi.along + p.ny * normal;
    const desired = Math.atan2(vy, vx) + Math.sin(koi.phase) * (.04 + .06 * koi.speed);
    if (!dt) {
      koi.heading = desired;
      koi.spineAngles.fill(desired);
    } else {
      turnSpine(koi, desired, dt, koi.speed);
    }
  }

  function turnSpine(koi, desired, dt, speed) {
    const turn = angleDelta(desired, koi.heading) * (1 - Math.exp(-dt * 7));
    koi.heading += clamp(turn, -dt * 4.2, dt * 4.2);
    koi.spineAngles[0] = koi.heading;
    for (let j = 1; j < KOI_SPINE_U.length; j++) {
      const du = KOI_SPINE_U[j] - KOI_SPINE_U[j - 1];
      const parent = koi.spineAngles[j - 1];
      const lag = angleDelta(koi.spineAngles[j], parent) / (1 + dt * (1.7 + 2.7 * speed) / du);
      koi.spineAngles[j] = parent + clamp(lag, -1.65 * du, 1.65 * du);
    }
  }

  // The reflected strip is prepared only once per photograph or resize.
  function cacheReflection(t) {
    const board = t.canvas.parentElement.querySelector('.ly-tow-board');
    const w = t.width - 2 * t.margin;
    const strip = document.createElement('canvas');
    strip.width = Math.max(1, Math.round(Math.min(900, w)));
    strip.height = 76;
    const c = strip.getContext('2d');
    if (!c || w <= 0) {
      t.mirror = null;
      return;
    }
    c.translate(0, 76);
    c.scale(strip.width / w, -1);
    for (const button of board.querySelectorAll('.ly-tow-photo')) {
      const img = button.querySelector('img');
      const h = Math.round(img.naturalHeight * 0.38);
      if (!h) continue;
      c.drawImage(
        img,
        0,
        img.naturalHeight - h,
        img.naturalWidth,
        h,
        button.offsetLeft,
        0,
        button.offsetWidth,
        76
      );
    }
    const soft = document.createElement('canvas');
    soft.width = strip.width;
    soft.height = strip.height;
    const ctx = soft.getContext('2d');
    if (!ctx) {
      t.mirror = strip;
      return;
    }
    ctx.filter = 'blur(2px)';
    ctx.drawImage(strip, 0, 0);
    ctx.filter = 'none';
    ctx.globalCompositeOperation = 'destination-in';
    const fade = ctx.createLinearGradient(0, 0, soft.width, 0);
    for (const [f, a] of [
      [0, 0],
      [0.035, 0.75],
      [0.1, 1],
      [0.86, 1],
      [0.975, 0.78],
      [1, 0],
    ])
      fade.addColorStop(f, 'rgba(255,255,255,' + a + ')');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, soft.width, soft.height);
    t.mirror = soft;
  }
  // 同一份天气状态驱动相框和倒影，日间 17 点后使用暖色。
  function updateFrameLight() {
    const dusk = scene.dataset.period === 'day' && new Date().getHours() >= 17;
    scene.classList.toggle('ly-dusk', dusk);
  }
  updateFrameLight();

  function paintMirror(g) {
    const { pad, margin, width, height, time, speed, leading, mirror } = tow;
    if (!mirror) return;
    const widthInWater = width - margin * 2,
      y = height - margin;
    const reach = Math.min(72, pad * 1.3);
    const night = scene.dataset.period === 'night';
    const sunset = !night && scene.classList.contains('ly-dusk');
    const warm = sunset ? '#ffce96' : night ? '#b1eaff' : '#ffefc5';
    const t = time * 1.6;
    g.save();
    g.translate(margin, y);
    const n = Math.max(14, Math.floor(reach / 2));
    for (let j = 0; j < n; j++) {
      const f = j / n,
        h = 2;
      const phase = f * 21 - t * 1.22;
      const wobble = Math.sin(phase) + 0.58 * Math.sin(f * 52 + t * 1.8) + 0.27 * Math.sin(f * 134 - t);
      const x = (2 + f * pad * 0.34) * wobble - leading * speed * pad * f * 0.92;
      const a = 0.9 + 0.1 * Math.sin(phase * 1.3 + 0.65 * Math.cos(t));
      const inY = Math.max(0, Math.min(72, Math.round(69 * f + 2 * wobble)));
      g.globalAlpha = (night ? 0.27 : 0.355) * Math.pow(1 - f, 1.95) * a;
      g.drawImage(mirror, 0, inY, mirror.width, 3, x, 1 + j * h, widthInWater, h);
    }
    // Tiny crescents travel away from the points where the rim meets water.
    for (const side of [0, 1]) {
      g.save();
      g.translate(side ? widthInWater : 0, 0);
      g.scale(side ? -1 : 1, 1);
      for (let j = 0; j < 2; j++) {
        const p = (time * 0.34 + side * 0.31 + j * 0.5) % 1,
          d = pad * (0.24 + 0.49 * p);
        g.globalAlpha = (0.3 + 0.19 * Math.min(1, speed)) * Math.sin(Math.PI * p);
        g.strokeStyle = j ? warm : '#e6ffff';
        g.lineWidth = 0.95;
        g.beginPath();
        g.moveTo(-0.44 * d, -0.24 * d);
        g.bezierCurveTo(-0.6 * d, 0.14 * d, 0.17 * d, 0.3 * d, 1.82 * d, 0.27 * d);
        g.stroke();
      }
      g.restore();
    }
    // Fine interlocking ripples over the reflected tones.
    for (let j = 0; j < 8; j++) {
      const p = j * 13.24;
      const y = pad * (0.11 + 0.067 * j) + Math.sin(t * 0.68 + p) * 1.7;
      const sx = (0.16 + 0.69 * ((0.3819 * j) % 1)) * widthInWater + pad * 0.32 * Math.sin(0.72 * t + p);
      const r = pad * (0.65 + 0.62 * (1 + Math.sin(p + t * 0.36)));
      const tint = g.createLinearGradient(sx - r, 0, sx + r, 0);
      tint.addColorStop(0, '#cdfbf900');
      tint.addColorStop(0.36, '#bee2e799');
      tint.addColorStop(0.61, j % 2 ? warm : '#ecffff');
      tint.addColorStop(1, '#bbf4ff00');
      g.strokeStyle = tint;
      g.globalAlpha = (0.18 + 0.21 * Math.sin(t * 0.57 + p) ** 2) * (1 - j / 10);
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(sx - r, y + 2);
      g.bezierCurveTo(
        sx - r * 0.23,
        y + Math.cos(t + p) * 4,
        sx + r * 0.64,
        y + Math.sin(t + p) * 4,
        sx + r,
        y - 2
      );
      g.stroke();
    }
    // Small broken light reflections at the waterline. Keep all strokes outside the photo.
    g.lineCap = 'round';
    for (let side = 0; side < 2; side++) {
      g.save();
      if (side) {
        g.translate(widthInWater, -y + margin);
        g.scale(-1, -1);
      }
      for (let k = 0; k < 22; k++) {
        const p = k * 21.73,
          age = t * 0.63 + p;
        const xx = (0.05 + 0.88 * ((k * 0.618033) % 1)) * widthInWater + Math.sin(age) * 8;
        const yy = 2 + pad * (0.045 + (k % 6) * 0.049 + 0.036 * Math.sin(t + p));
        const span = (0.12 + 0.58 * (0.5 + 0.5 * Math.cos(p + time * 0.94))) * pad;
        g.globalAlpha = (0.5 + 0.5 * Math.sin(age)) ** 2 * (0.53 + 0.22 * speed);
        g.strokeStyle = k % 4 === 0 ? warm : '#d9ffff';
        g.lineWidth = k % 4 === 0 ? 1.5 : 0.85;
        g.beginPath();
        g.moveTo(xx - span * 0.5, yy);
        g.quadraticCurveTo(xx, yy + Math.cos(t + p) * 2.4, xx + span * 0.5, yy + Math.sin(age) * 1.1);
        g.stroke();
      }
      g.restore();
    }
    g.restore();
  }
  // The free fish turn gently away from the bow, independent of the escort school.
  let bow = null;
  function senseBow() {
    if (!tow || !tow.motion.moving || mode !== 'home' || Math.abs(tow.motion.velocity) < 24) {
      bow = null;
      return;
    }
    const r = tow.canvas.parentElement.getBoundingClientRect();
    const pond = canvas.getBoundingClientRect(),
      d = Math.sign(tow.motion.velocity);
    bow = {
      d,
      x: (d > 0 ? r.right : r.left) - pond.left,
      y: (r.top + r.bottom) / 2 - pond.top,
      h: r.height / 2,
      reach: Math.min(168, 64 + Math.abs(tow.motion.velocity) * 0.2),
    };
  }
  function turnAway(k) {
    const dx = (k.x - bow.x) * bow.d,
      dy = k.y - bow.y;
    if (dx < -12 || dx > bow.reach || Math.abs(dy) > bow.h + 38) return;
    const push =
      (1 - Math.max(0, dx) / bow.reach) *
      (0.55 + k.depth * 0.4) *
      clamp((bow.h + 38 - Math.abs(dy)) / 40, 0, 1);
    k.vx += bow.d * 0.029 * push;
    k.vy += (dy >= 0 ? 1 : -1) * 0.069 * push;
  }

  function drawTow(dt) {
    const g = tow.context, pad = tow.pad;
    const velocity = reduced ? 0 : tow.motion.velocity;
    tow.thrust = tow.motion.thrust;
    const target = pad * 3.4 * Math.tanh(velocity / (pad * 3.4));
    tow.current += (target - tow.current) * (1 - Math.exp(-dt / .17));
    tow.speed = Math.abs(tow.current) / (pad * 3.4);
    tow.time += dt;
    g.clearRect(0, 0, tow.width, tow.height);
    paintMirror(g);
    drawFrameWake(g, dt, pad, tow.current);
    leaveFrameRipple();
    for (const koi of tow.school) {
      swimAlongFrame(koi, dt);
      koi.draw(g, 0, true);
    }
  }

  function setTow(layer, motion) {
    if (tow && tow.canvas !== layer) {
      tow.canvas.width = tow.canvas.height = 0;
      tow = null;
    }
    if (!layer) return;
    if (!tow) {
      var context = layer.getContext('2d');
      if (!context) return;
      tow = {
        canvas: layer, context: context, school: [], speed: 0, time: 0, current: 0,
        wash: 0, leading: 1, rippleSide: Math.random() < .5 ? -1 : 1, nextRipple: 0,
      };
    }
    // Rotation changes the bounding box, but not the backing canvas size.
    var width = layer.offsetWidth, height = layer.offsetHeight;
    var scale = Math.min(window.devicePixelRatio || 1, 2);
    if (tow.motion === motion && tow.width === width && tow.height === height && tow.scale === scale && layer.width) return;
    tow.scale = scale;
    tow.motion = motion;
    tow.width = Math.max(1, width);
    tow.height = Math.max(1, height);
    layer.width = Math.round(tow.width * scale);
    layer.height = Math.round(tow.height * scale);
    tow.context.setTransform(layer.width / tow.width, 0, 0, layer.height / tow.height, 0, 0);
    tow.margin = Math.max(2, (tow.width - layer.parentElement.offsetWidth) / 2);
    tow.pad = tow.margin / 2;
    updateFrameLight();
    cacheReflection(tow);
    tow.corner = Math.min(tow.pad * .36, (tow.height - 2 * tow.margin) / 3);
    tow.straightX = Math.max(1, tow.width - 2 * (tow.margin + tow.corner));
    tow.straightY = Math.max(1, tow.height - 2 * (tow.margin + tow.corner));
    tow.perimeter = 2 * (tow.straightX + tow.straightY) + TAU * (tow.corner + tow.pad * .65);
    const count = clamp(Math.round(tow.perimeter / (tow.pad * 2.25)), 8, 23);
    const patterns = [0, 3, 1, 5, 7, 4, 2, 6];
    const start = Math.random();
    const resizeSchool = tow.school.length !== count;
    tow.school.length = Math.min(tow.school.length, count);
    while (tow.school.length < count) {
      const koi = new Koi(patterns[tow.school.length % patterns.length]);
      koi.depth = 1;
      koi.lengthFactor = rand(.17, .265);
      koi.pace = rand(.8, 1.24);
      koi.sense = Math.random() < .5 ? -1 : 1;
      koi.slip = rand(.25, .52);
      koi.offset = rand(0, TAU);
      koi.speed = .3;
      tow.school.push(koi);
    }
    tow.school.forEach((koi, i) => {
      koi.placed = false;
      koi.size = tow.pad * koi.lengthFactor;
      if (resizeSchool) koi.travel = start + (i + rand(-.32, .32)) / count;
    });
    drawTow(0);
  }

  // The Pages headers have a separate wooden board and escort path.
  function boardOrbit(travel, radius) {
    var a = tow.straightX, b = tow.straightY, arc = radius * Math.PI / 2;
    var d = (travel - Math.floor(travel)) * (2 * (a + b) + 4 * arc);
    var sign = 1;
    var cx = tow.width / 2, cy = tow.height / 2;
    if (d >= a + b + 2 * arc) {
      d -= a + b + 2 * arc;
      sign = -1;
    }
    var x, y, turn;
    if (d < a) {
      x = d - a / 2; y = -b / 2 - radius;
    } else if (d < a + arc) {
      turn = (d - a) / radius;
      x = a / 2 + Math.sin(turn) * radius; y = -b / 2 - Math.cos(turn) * radius;
    } else if (d < a + arc + b) {
      x = a / 2 + radius; y = d - a - arc - b / 2;
    } else {
      turn = (d - a - arc - b) / radius;
      x = a / 2 + Math.cos(turn) * radius; y = b / 2 + Math.sin(turn) * radius;
    }
    return { x: cx + x * sign, y: cy + y * sign };
  }

  function drawBoard(dt) {
    var g = tow.context, pad = tow.pad;
    var velocity = reduced ? 0 : tow.motion.velocity;
    tow.speed = clamp(velocity / (pad * 3.2), 0, 1);
    tow.time += dt;
    var period = (2 * (tow.straightX + tow.straightY) + TAU * (tow.corner + pad * .5)) / pad;
    g.clearRect(0, 0, tow.width, tow.height);
    for (var i = 0; i < tow.count; i++) {
      var koi = tow.school[i], outer = i >= tow.inner;
      var count = outer ? tow.count - tow.inner : tow.inner;
      var slot = outer ? i - tow.inner : i;
      var sway = tow.time * koi.pace + koi.offset;
      var radius = tow.corner + pad * ((outer ? .68 : .32) + .085 * Math.sin(sway));
      // Two loose shoals pass one another. Individual surges never accumulate into a pile-up.
      var rate = (outer ? -.63 : .53) / period;
      var progress = (slot + .38 + .19 * Math.sin(sway * .58)) / count + tow.time * rate;
      var p = boardOrbit(progress, radius);
      var ahead = boardOrbit(progress + rate * .12, radius + pad * .01 * Math.cos(sway));
      var desired = Math.atan2(ahead.y - p.y, ahead.x - p.x + velocity * .12);
      koi.size = pad * koi.lengthFactor * (outer ? .17 : .21);
      koi.x = p.x; koi.y = p.y;
      koi.phase = (koi.phase + dt * koi.pace * (3.3 + tow.speed * 3.5)) % TAU;
      desired += Math.sin(koi.phase) * .052;
      if (!dt) {
        koi.heading = desired;
        koi.spineAngles.fill(desired);
      } else {
        koi.heading += clamp(angleDelta(desired, koi.heading), -dt * 4.8, dt * 4.8);
        koi.spineAngles[0] = koi.heading;
        // Follow the head with a delay proportional to the length of each segment.
        for (var j = 1; j < KOI_SPINE_U.length; j++) {
          var du = KOI_SPINE_U[j] - KOI_SPINE_U[j - 1];
          var parent = koi.spineAngles[j - 1];
          var lag = angleDelta(koi.spineAngles[j], parent) / (1 + dt * (2.6 + 3 * tow.speed) / du);
          koi.spineAngles[j] = parent + clamp(lag, -1.65 * du, 1.65 * du);
        }
      }
      koi.speed = tow.speed;
      koi.draw(g, 0, true);
    }
  }

  function setBoard(layer, motion) {
    if (tow && tow.canvas !== layer) {
      tow.context.clearRect(0, 0, tow.width, tow.height);
      tow = null;
    }
    if (!layer) return;
    if (!tow) {
      var context = layer.getContext('2d');
      if (!context) return;
      tow = { canvas: layer, context: context, school: [], speed: 0, time: 0 };
    }
    var rect = layer.getBoundingClientRect();
    var scale = Math.min(window.devicePixelRatio || 1, 2);
    tow.motion = motion;
    tow.width = Math.max(1, rect.width);
    tow.height = Math.max(1, rect.height);
    layer.width = Math.round(tow.width * scale);
    layer.height = Math.round(tow.height * scale);
    tow.context.setTransform(layer.width / tow.width, 0, 0, layer.height / tow.height, 0, 0);
    tow.pad = Math.max(1, (tow.width - layer.parentElement.getBoundingClientRect().width) / 2);
    tow.corner = Math.min(tow.pad * .36, (tow.height - 2 * tow.pad) / 3);
    tow.straightX = Math.max(1, tow.width - 2 * (tow.pad + tow.corner));
    tow.straightY = Math.max(1, tow.height - 2 * (tow.pad + tow.corner));
    var perimeter = 2 * (tow.straightX + tow.straightY) + TAU * (tow.corner + tow.pad * .32);
    tow.inner = clamp(Math.round(perimeter / (tow.pad * 1.8)), 6, 19);
    tow.count = tow.inner + Math.ceil(tow.inner * .42);
    // Keep the same markings, proportions and phases across resizes.
    var patterns = [0, 3, 1, 5, 7, 4, 2, 6];
    while (tow.school.length < tow.count) {
      var koi = new Koi(patterns[tow.school.length % patterns.length]);
      koi.depth = 1;
      koi.lengthFactor = rand(.82, 1.1);
      koi.pace = rand(.9, 1.1);
      koi.offset = rand(0, TAU);
      tow.school.push(koi);
    }
    drawBoard(0);
  }
  function makeFish() {
    var count = clamp(Math.round(W * H / 42000), 24, 56);
    fish = [];
    for (var i = 0; i < count; i++) fish.push(new Koi(i));
    // Depth is fixed for the lifetime of each fish. Keep simulation order intact.
    orderedFish = fish.slice().sort(function (a, b) { return a.depth - b.depth; });
  }
  function addWave(x, y, strength) { var wave = { x: x, y: y, age: 0, strength: strength || 1, phase: rand(0, TAU), scaleX: rand(.92, 1.1), scaleY: rand(.46, .62), tilt: rand(-.16, .16) }; waves.push(wave); if (waves.length > 8) waves.shift(); return wave; }
  function drawWater(g, now) {
    g.clearRect(0, 0, W, H);
    if (!waterGradient) {
      waterGradient = g.createRadialGradient(W * .5, H * .4, 10, W * .5, H * .45, Math.max(W, H) * .8);
      waterGradient.addColorStop(0, 'rgba(48, 143, 163, .22)');
      waterGradient.addColorStop(.45, 'rgba(14, 81, 108, .1)');
      waterGradient.addColorStop(1, 'rgba(1, 13, 27, .18)');
    }
    g.fillStyle = waterGradient; g.fillRect(0, 0, W, H); g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = mode === 'ambient' ? .12 : .23; g.strokeStyle = 'rgba(168, 239, 245, .48)'; g.lineWidth = 1; for (var i = 0; i < 11; i++) { var y = H * (.08 + i * .095) + Math.sin(now * .00022 + i * 1.7) * 12, amp = 2 + (i % 3) * 1.5; g.beginPath(); g.moveTo(-30, y); for (var x = -20; x <= W + 30; x += 46) { var yy = y + Math.sin(x * .009 + now * .00062 + i) * amp + Math.sin(x * .022 - now * .00031) * 1.2; for (var wi = 0; wi < waves.length; wi++) { var ripple = waves[wi], age = ripple.age / 1000; if (age > 2.35) continue; var dx = x - ripple.x, dy = (yy - ripple.y) * 1.65, distance = Math.sqrt(dx * dx + dy * dy), front = age * 96, band = Math.exp(-Math.abs(distance - front) / 23) * Math.pow(1 - age / 2.35, 1.7); yy += Math.sin((distance - front) * .16 + ripple.phase) * band * ripple.strength * 2.2; } g.quadraticCurveTo(x + 22, yy - amp, x + 46, yy); } g.stroke(); } g.restore(); }
  function drawFood(g, dt) { food = food.filter(function (m) { m.life -= dt * 60; var p = clamp(m.life / 110, 0, 1); g.save(); g.globalAlpha = Math.min(1, p * 1.5); g.fillStyle = '#f6d48b'; g.shadowColor = '#f6d48b'; g.shadowBlur = 10; g.beginPath(); g.arc(m.x, m.y + (1 - p) * 6, 2.2 + (1 - p) * 1.4, 0, TAU); g.fill(); g.restore(); return m.life > 0; }); }
  function drawWaves(g, dt) { waves = waves.filter(function (wave) { wave.age += dt * 1000; var p = clamp(wave.age / 2200, 0, 1), fade = Math.pow(1 - p, 1.55), max = Math.min(Math.max(W, H) * .42, 12 + wave.age * .12); g.save(); g.translate(wave.x, wave.y); g.rotate(wave.tilt); g.globalCompositeOperation = 'screen'; var glow = g.createRadialGradient(0, 0, max * .12, 0, 0, Math.max(8, max)); glow.addColorStop(0, 'rgba(192, 246, 243,' + (fade * .13 * wave.strength) + ')'); glow.addColorStop(.52, 'rgba(126, 220, 231,' + (fade * .055 * wave.strength) + ')'); glow.addColorStop(1, 'rgba(126, 220, 231,0)'); g.fillStyle = glow; g.beginPath(); g.ellipse(0, 0, max * wave.scaleX, max * wave.scaleY, 0, 0, TAU); g.fill(); for (var ring = 0; ring < 3; ring++) { var radius = 5 + wave.age * (.092 - ring * .006) - ring * 12; if (radius <= 2) continue; var alpha = fade * wave.strength * (.27 - ring * .055), lengths = [.72, .86, .64]; for (var segment = 0; segment < 3; segment++) { var start = wave.phase + ring * .83 + segment * (TAU / 3) + Math.sin(wave.age * .002 + segment) * .06, end = start + lengths[segment], steps = 12; g.beginPath(); for (var point = 0; point <= steps; point++) { var a = start + (end - start) * point / steps, wobble = 1 + Math.sin(a * 3 + wave.phase + ring) * .026 + Math.sin(a * 7 - wave.phase) * .012, rx = radius * wave.scaleX * wobble, ry = radius * wave.scaleY * (1 + Math.sin(a * 2 + wave.phase) * .04), xx = Math.cos(a) * rx, yy = Math.sin(a) * ry; if (point === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy); } g.strokeStyle = 'rgba(181, 241, 239,' + alpha + ')'; g.lineWidth = Math.max(.7, 1.35 - p * .45); g.stroke(); } } g.restore(); return p < 1; }); }

  function makeAnimals() {
    var scale = clamp(Math.min(W, H) / 760, .58, 1.05);
    var x = W * (W < 620 ? .95 : .7), y = H * .68, startTargetX = W * (W < 620 ? .91 : .81);
    ducks = [
      { adult: true, x: x, y: y, heading: -.08, speed: 12, targetX: startTargetX, targetY: H * .62, phase: rand(0, TAU), scale: scale },
      { adult: false, x: x - 30 * scale, y: y + 14 * scale, heading: -.08, phase: rand(0, TAU), scale: scale, side: -1 },
      { adult: false, x: x - 45 * scale, y: y - 12 * scale, heading: -.08, phase: rand(0, TAU), scale: scale, side: 1 }
    ];
    dragonflies = [];
    for (var i = 0; i < 2; i++) { var dx = W * rand(.2, .8), dy = H * rand(.22, .47); dragonflies.push({ x: dx, y: dy, targetX: W * rand(.14, .86), targetY: H * rand(.16, .5), heading: rand(0, TAU), speed: rand(20, 30) * scale, size: rand(.8, 1.05) * scale, phase: rand(0, TAU), hover: 0 }); }
  }
  function angleDelta(a, b) { return Math.atan2(Math.sin(a - b), Math.cos(a - b)); }
  function updateAnimals(dt, now) {
    if (!ducks.length) return;
    var leader = ducks[0], narrow = W < 620, minX = narrow ? W * .62 : W * .56, maxX = W - (narrow ? 18 : Math.min(100, W * .11)), minY = H * .5, maxY = H * .78;
    if (Math.hypot(leader.targetX - leader.x, leader.targetY - leader.y) < 55) { leader.targetX = rand(minX, Math.max(minX + 1, maxX)); leader.targetY = rand(minY, Math.max(minY + 1, maxY)); }
    var desired = Math.atan2(leader.targetY - leader.y, leader.targetX - leader.x), delta = angleDelta(desired, leader.heading);
    leader.heading += clamp(delta, -dt * .32, dt * .32);
    var targetSpeed = 10 + Math.sin(now * .00031 + leader.phase) * 2.5;
    leader.speed += (targetSpeed - leader.speed) * Math.min(1, dt * .38);
    leader.x += Math.cos(leader.heading) * leader.speed * dt; leader.y += Math.sin(leader.heading) * leader.speed * dt;
    leader.x = clamp(leader.x, minX, maxX); leader.y = clamp(leader.y, minY, maxY);
    for (var i = 1; i < ducks.length; i++) { var chick = ducks[i], side = chick.side, back = (i === 1 ? 39 : 57) * chick.scale, spread = side * 18 * chick.scale, tx = leader.x - Math.cos(leader.heading) * back + Math.sin(leader.heading) * spread, ty = leader.y - Math.sin(leader.heading) * back - Math.cos(leader.heading) * spread, dx = tx - chick.x, dy = ty - chick.y, dist = Math.hypot(dx, dy), step = Math.min(dist, (18 + Math.sin(now * .001 + chick.phase) * 2) * dt); if (dist > 1) { chick.x += dx / dist * step; chick.y += dy / dist * step; var want = Math.atan2(dy, dx); chick.heading += clamp(angleDelta(want, chick.heading), -dt * .8, dt * .8); } }
    dragonflies.forEach(function (d) { var dx = d.targetX - d.x, dy = d.targetY - d.y, distance = Math.hypot(dx, dy); if (distance < 20 || d.hover > 0) { d.hover = Math.max(0, d.hover - dt); if (distance < 20 && d.hover <= 0) { d.hover = rand(.35, 1.1); d.targetX = rand(W * .12, W * .88); d.targetY = rand(H * .14, H * .52); } } if (pointer.active) { var px = d.x - pointer.x, py = d.y - pointer.y, pd = Math.hypot(px, py); if (pd < 90 && pd > 0) { d.targetX = clamp(d.x + px / pd * 130, 24, W - 24); d.targetY = clamp(d.y + py / pd * 100, 24, H * .55); d.hover = 0; } } dx = d.targetX - d.x; dy = d.targetY - d.y; distance = Math.hypot(dx, dy); if (distance > 1 && d.hover <= 0) { var want = Math.atan2(dy, dx); d.heading += clamp(angleDelta(want, d.heading), -dt * 1.2, dt * 1.2); var move = Math.min(distance, d.speed * (distance < 55 ? .55 : 1) * dt); d.x += Math.cos(d.heading) * move; d.y += Math.sin(d.heading) * move; } });
  }
  function drawDuck(g, duck, now) {
    var s = duck.scale * (duck.adult ? 1 : .63), bob = Math.sin(now * .0022 + duck.phase) * .65 * s;
    g.save(); g.translate(duck.x, duck.y + bob); g.rotate(duck.heading); g.globalAlpha = duck.adult ? .83 : .74;
    g.fillStyle = 'rgba(5, 24, 34, .2)'; g.beginPath(); g.ellipse(-1 * s, 7 * s, 15 * s, 3.2 * s, 0, 0, TAU); g.fill();
    g.fillStyle = duck.adult ? 'rgba(224, 231, 220, .9)' : 'rgba(239, 207, 130, .88)'; g.strokeStyle = 'rgba(14, 39, 46, .52)'; g.lineWidth = 1 * s;
    g.beginPath(); g.ellipse(-1 * s, 0, 13 * s, 6.5 * s, -.08, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = duck.adult ? 'rgba(43, 68, 72, .94)' : 'rgba(238, 221, 173, .95)'; g.beginPath(); g.ellipse(7 * s, -4 * s, 4.6 * s, 5.4 * s, -.28, 0, TAU); g.fill();
    g.fillStyle = duck.adult ? 'rgba(211, 149, 77, .95)' : 'rgba(207, 139, 73, .9)'; g.beginPath(); g.moveTo(10 * s, -3.4 * s); g.lineTo(16 * s, -2.1 * s); g.lineTo(10.5 * s, -.8 * s); g.closePath(); g.fill();
    g.fillStyle = 'rgba(4, 20, 27, .9)'; g.beginPath(); g.arc(8.1 * s, -5.1 * s, .8 * s, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(202, 243, 240, .22)'; g.lineWidth = .8 * s; g.beginPath(); g.ellipse(-8 * s, 6.5 * s, 9 * s, 1.8 * s, 0, .08, Math.PI - .08); g.stroke(); g.restore();
  }
  function drawDragonfly(g, d, now) {
    var flutter = Math.sin(now * .025 + d.phase) * .28, s = d.size;
    g.save(); g.translate(d.x, d.y + Math.sin(now * .004 + d.phase) * 1.4 * s); g.rotate(d.heading); g.globalAlpha = .7;
    g.fillStyle = 'rgba(188, 235, 238, .25)'; g.strokeStyle = 'rgba(206, 247, 244, .38)'; g.lineWidth = .7 * s;
    [-1, 1].forEach(function (side) { g.save(); g.rotate(side * flutter); g.beginPath(); g.ellipse(-1 * s, side * 3.1 * s, 7.4 * s, 1.5 * s, side * .13, 0, TAU); g.fill(); g.stroke(); g.restore(); });
    g.strokeStyle = 'rgba(221, 207, 135, .8)'; g.lineWidth = 1.6 * s; g.beginPath(); g.moveTo(-7 * s, 0); g.lineTo(7 * s, 0); g.stroke(); g.fillStyle = 'rgba(215, 237, 208, .92)'; g.beginPath(); g.arc(8 * s, 0, 2 * s, 0, TAU); g.fill();
    g.restore();
  }
  function drawAnimals(g, now, dt) { if (!reduced) updateAnimals(dt, now); ducks.slice().sort(function (a, b) { return a.y - b.y; }).forEach(function (duck) { drawDuck(g, duck, now); }); dragonflies.forEach(function (d) { drawDragonfly(g, d, now); }); }
  // Each polyline is a pen stroke on a 100 × 100 grid. Its direction also
  // gives the final heading of the koi, independent of the installed fonts.
  var nameStrokes = [
    [ // 鲤
      [22,5,14,20,3,33], [15,16,36,14,24,34], [9,33,9,73],
      [9,35,38,32,37,70], [23,34,23,69], [10,53,37,51], [9,71,38,69], [3,92,40,82],
      [47,14,48,59], [47,15,90,11,89,56], [48,36,89,33], [48,57,89,54],
      [68,14,68,89], [46,74,91,70], [40,92,96,88]
    ],
    [ // 鱼
      [35,5,27,17,11,32], [29,16,67,13,51,33], [20,31,21,74],
      [20,33,79,30,78,73], [50,33,50,69], [22,52,78,50], [21,71,79,69], [6,91,94,87]
    ],
    [ // 炫
      [6,32,10,52], [24,6,23,47,19,66,12,81,3,93], [41,26,26,46], [21,59,38,80],
      [62,5,71,18], [42,26,96,22], [67,26,56,44,45,56,73,52],
      [86,38,70,61,44,87,85,81], [76,65,94,93]
    ]
  ];
  var opening = null;
  var frames = 16, varieties = [4, 0, 3];

  // Fish behind the light texture use half-size frames in their own colours.
  var deepFrames = 6;
  function makeSheet(rows, count, scale) {
    var sheet = document.createElement('canvas');
    sheet.width = 128 * count * scale;
    sheet.height = 64 * rows.length * scale;
    var g = sheet.getContext('2d');
    g.scale(scale, scale);
    rows.forEach(function (style, row) {
      var koi = new Koi(style);
      koi.size = 25;
      koi.depth = 1;
      koi.bodyWidth = 1.16;
      koi.tailLength = 1;
      koi.heading = koi.phase = koi.vy = 0;
      koi.visualSpeed = koi.vx = .95;
      koi.spineAngles.fill(0);
      koi.y = row * 64 + 31;
      for (var frame = 0; frame < count; frame++) {
        koi.x = frame * 128 + 76;
        koi.draw(g, frame / count * TAU / .0023);
      }
    });
    return sheet;
  }

  function drawDeepFish(now) {
    ctx.save();
    for (var i = 0; i < opening.background.length; i++) {
      var koi = opening.background[i];
      var frame = Math.floor((now * .0023 + koi.phase) * deepFrames / TAU) % deepFrames;
      var a = Math.cos(koi.heading) * dpr, b = Math.sin(koi.heading) * dpr;
      var scale = koi.depth * koi.size / 25;
      ctx.setTransform(a, b, -b, a, koi.x * dpr, koi.y * dpr);
      ctx.globalAlpha = Math.min(1, (.48 + koi.depth * .45) / .93);
      ctx.drawImage(opening.deepSheet, frame * 64, koi.index % styles.length * 32, 64, 32,
        -76 * scale, -31 * scale, 128 * scale, 64 * scale);
    }
    ctx.restore();
  }

  var gatherTime = 4200, holdTime = 2500, scatterTime = 1050, scatterDelay = 310;
  var openingDuration = gatherTime + holdTime + scatterDelay + scatterTime;

  // Each stroke has one approach curve followed by the actual pen path.
  // Measure it once, so a turn or a short segment cannot change swim speed.
  function strokePath(line, glyph, stroke, lead) {
    var points = [];
    for (var i = 0; i < line.length; i += 2) {
      points.push({ x: line[i] - 50, y: line[i + 1] - 50 });
    }
    if (lead && glyph !== 0) points.reverse();
    var first = points[0], second = points[1];
    var angle = Math.atan2(second.y - first.y, second.x - first.x);
    // Fan out across the water, approaching each stroke from upstream so
    // short strokes don't fold back on themselves as the school turns.
    var dx = Math.cos(angle), dy = Math.sin(angle);
    var reach = rand(58, 104), side = (stroke % 2 ? 1 : -1) * rand(48, 106);
    var sx = first.x - reach * dx - side * dy;
    var sy = first.y - reach * dy + side * dx;
    var mx = first.x - reach * .87 * dx - side * .27 * dy;
    var my = first.y - reach * .87 * dy + side * .27 * dx;
    if (lead) {
      sx = [-42, 42, 51][glyph];
      sy = [-78, -73, 76][glyph];
      mx = sx + (glyph === 0 ? -34 : 28);
      my = sy + (glyph === 2 ? -62 : 61);
    }
    var nx = first.x - 39 * dx, ny = first.y - 39 * dy;
    var path = [], distance = 0;
    function add(x, y) {
      var prev = path[path.length - 1];
      if (prev) {
        var length = Math.hypot(x - prev.x, y - prev.y);
        if (length < .01) return;
        prev.angle = Math.atan2(y - prev.y, x - prev.x);
        distance += length;
      }
      path.push({ x: x, y: y, at: distance, angle: 0 });
    }
    for (var j = 0; j <= 24; j++) {
      var t = j / 24, v = 1 - t;
      add(v ** 3 * sx + 3 * v * v * t * mx + 3 * v * t * t * nx + t ** 3 * first.x,
        v ** 3 * sy + 3 * v * v * t * my + 3 * v * t * t * ny + t ** 3 * first.y);
    }
    var entry = distance;
    for (var p = 1; p < points.length; p++) {
      var start = path[path.length - 1];
      add(points[p].x, points[p].y);
      // Keep the endpoints at the original junctions. Only the middle of a
      // brush stroke bows, most noticeably on 鱼's baseline and 炫's diagonals.
      var span = distance - start.at;
      var bow = span * (glyph === 2 ? .043 : glyph === 1 && lead ? .032 : .017);
      start.bow = bow * (Math.cos(start.angle) < 0 ? 1 : -1);
    }
    return { path: path, entry: entry, length: distance - entry };
  }

  function sampleStroke(f, distance) {
    var path = f.route.path, i = f.segment;
    while (i < path.length - 2 && path[i + 1].at < distance) i++;
    f.segment = i;
    var a = path[i], b = path[i + 1];
    var t = (distance - a.at) / (b.at - a.at);
    f.x = a.x + (b.x - a.x) * t;
    f.y = a.y + (b.y - a.y) * t;
    f.angle = a.angle;
    if (a.bow) {
      var lift = 4 * a.bow * t * (1 - t);
      f.x -= Math.sin(a.angle) * lift;
      f.y += Math.cos(a.angle) * lift;
      f.angle += Math.atan(4 * a.bow * (1 - 2 * t) / (b.at - a.at));
    }
    if (i < path.length - 2) {
      f.angle += angleDelta(b.angle, a.angle) * smooth(1 - (b.at - distance) / Math.min(6, b.at - a.at));
    }
  }

  function makeShoal(guides) {
    var shoal = [];
    var leadStrokes = [14, 7, 5];
    nameStrokes.forEach(function (glyph, index) {
      glyph.forEach(function (line, stroke) {
        var lead = stroke === leadStrokes[index];
        var route = strokePath(line, index, stroke, lead);
        var count = Math.max(1, Math.round(route.length / 10.4));
        var order = stroke / (glyph.length - 1);
        var delay = 780 + index * 155 + order * 380 + rand(0, 140);
        var arrive = gatherTime - (2 - index) * 250 - (1 - order) * 610 - 225;
        var bend = rand(.48, 1.06) * (stroke % 2 ? 1 : -1);
        // Open the spacing at the ends and pack the middle a little tighter.
        // Work in pen order, even for a leader swimming back along the stroke.
        var step = route.length / count;
        for (var n = 0; n < count; n++) {
          var guide = lead && !n ? guides[index] : null;
          var rank = n / Math.max(1, count - 1), colour = Math.random();
          var u = 1 - (n + .5) / count;
          var pen = lead && index !== 0 ? 1 - u : u;
          var stop = route.entry + route.length * (u + .18 * u * (1 - u) * (1 - 2 * u));
          var pressure = 1 - .33 * smooth((pen - .65) / .35) - .14 * smooth((.25 - pen) / .25);
          var branch = count >= 4 ? (n % 4 < 2 ? 1 : -1) * (stroke % 2 ? 1 : -1) : 0;
          var f = {
            glyph: index - 1, guide: guide, route: route, stop: stop, segment: 0,
            size: clamp(step * rand(1.19, 1.32), 10.4, 15.4) * (.72 + .28 * pressure),
            width: pressure * [1.1, 1, .96][index], branch: branch,
            row: colour < .65 ? 0 : colour < .9 ? 1 : 2,
            depth: guide ? 0 : rand(.1, .84), pace: rand(.87, 1.13),
            lane: guide ? 0 : rand(-4, 4),
            beat: rand(0, TAU), lag: index * 2 + stroke * .8 - n * .48,
            reach: rand(80, 122), bend: guide ? [-.72, -.62, .68][index] : bend + rand(-.18, .18),
            delay: guide ? index * 160 : delay + n * 69,
            arrive: guide ? arrive - 210 : arrive + rank * 215,
            leave: gatherTime + holdTime + (guide ? index * 44 : scatterDelay * (.12 + .32 * index / 2 + .56 * rank)),
            offsetX: 0, offsetY: 0, yaw: 0
          };
          sampleStroke(f, stop);
          var corner = route.path[f.segment + 1];
          if (f.segment + 2 < route.path.length && corner.at - stop < 8) f.width *= 1.18;
          f.tx = f.x; f.ty = f.y; f.tangent = f.angle;
          f.segment = 0;
          shoal.push(f);
        }
      });
    });
    // At crossings, give the long strokes priority and slim the other fish.
    for (var i = 0; i < shoal.length; i++) {
      var a = shoal[i];
      for (var j = i + 1; j < shoal.length; j++) {
        var b = shoal[j];
        if (a.glyph !== b.glyph) break;
        if (a.route === b.route) continue;
        var dx = a.tx - b.tx, dy = a.ty - b.ty;
        if (dx * dx + dy * dy < 44) {
          var smaller = a.route.length < b.route.length ? a : b;
          smaller.size = Math.min(smaller.size, 10.6);
          smaller.width = Math.min(smaller.width, .88);
        }
      }
    }
    return shoal;
  }

  function finishOpening() {
    document.body.classList.remove('ly-opening');
    if (!opening) return;
    clearTimeout(opening.timeout);
    if (opening.last - opening.start >= gatherTime + holdTime) {
      opening.guides.forEach(function (koi) { addWave(koi.x, koi.y, .58); });
    }
    last = 0;
    opening.g.canvas.remove();
    opening = null;
    document.removeEventListener('keydown', skipKey);
    window.removeEventListener('wheel', finishOpening);
    window.removeEventListener('hashchange', finishOpening);
    document.body.classList.add('ly-arrived');
    document.dispatchEvent(new Event('ly-pond-ready'));
    setTimeout(function () { document.body.classList.remove('ly-arrived'); }, 1000);
  }
  function skipKey(e) {
    if (['Escape', 'Enter', ' ', 'Tab'].includes(e.key)) finishOpening();
  }
  // Keep the full pond behind a transparent, short-lived shoal layer. Its
  // backing store is capped independently of the main scene on large screens.
  function sizeOpening() {
    var layer = opening.g.canvas;
    var ratio = Math.min(dpr, Math.sqrt(3200000 / (W * H)));
    layer.width = Math.round(W * ratio);
    layer.height = Math.round(H * ratio);
    opening.vertical = H > W;
    opening.unit = Math.min(Math.max(layer.width, layer.height) / 444,
      Math.min(layer.width, layer.height) / 176);
    opening.last = null;
  }

  function startOpening() {
    if (reduced || !/^(?:#\/?(?:home)?(?:\?.*)?)?$/i.test(location.hash)) return finishOpening();
    var layer = document.createElement('canvas');
    var g = layer.getContext('2d');
    if (!g) return finishOpening();
    layer.className = 'ly-shoal';
    layer.setAttribute('aria-hidden', 'true');
    var guides = fish.filter(function (koi) { return koi.style.pattern === 'gold'; }).slice(0, 3);
    var shoal = makeShoal(guides), sheet = makeSheet(varieties, frames, 1);
    var deepSheet = makeSheet(styles.map(function (_, i) { return i; }), deepFrames, .5);
    // A tiny copy of two rows gives the close pass soft edges when enlarged.
    var near = document.createElement('canvas');
    near.width = deepFrames * 40;
    near.height = 40;
    var soft = near.getContext('2d');
    soft.drawImage(deepSheet, 0, 0, deepSheet.width, 32, 0, 0, near.width, 20);
    soft.drawImage(deepSheet, 0, 5 * 32, deepSheet.width, 32, 0, 20, near.width, 20);
    opening = {
      g: g, guides: guides, grid: new Int16Array(32 * 32), shoal: shoal, sheet: sheet,
      deepSheet: deepSheet, near: near, caustic: makeCaustic(),
      swimmers: fish.filter(function (koi) { return !guides.includes(koi); }),
      background: orderedFish.filter(function (koi) { return !guides.includes(koi); }),
      light: makeDepthLight(), glint: makeGlint(), start: performance.now()
    };
    sizeOpening();
    scene.appendChild(layer);
    document.addEventListener('keydown', skipKey);
    window.addEventListener('wheel', finishOpening, { passive: true });
    window.addEventListener('hashchange', finishOpening);
  }

  function smooth(t) {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  }

  // Build the light shafts and the broken reflections at water resolution,
  // independent of viewport size. Only the pond's slow pass moves this texture.
  function makeDepthLight() {
    var tile = document.createElement('canvas');
    tile.width = 480;
    tile.height = 320;
    var g = tile.getContext('2d');
    var depth = g.createRadialGradient(182, -22, 4, 218, 50, 316);
    depth.addColorStop(0, 'rgba(47, 144, 153, .8)');
    depth.addColorStop(.4, 'rgba(8, 67, 85, .88)');
    depth.addColorStop(.75, 'rgba(3, 36, 54, .86)');
    depth.addColorStop(1, 'rgba(1, 15, 33, .94)');
    g.fillStyle = depth;
    g.fillRect(0, 0, 480, 320);
    g.save();
    g.transform(1, 0, -.32, 1, 0, 0);
    for (var i = 0; i < 18; i++) {
      var x = 65 + i * 20 + rand(-9, 9), span = rand(6, 42);
      var ray = g.createLinearGradient(x - span, 0, x + span, 0);
      ray.addColorStop(0, 'rgba(150, 247, 226, 0)');
      ray.addColorStop(.5, 'rgba(150, 247, 226, .07)');
      ray.addColorStop(1, 'rgba(150, 247, 226, 0)');
      g.fillStyle = ray;
      g.fillRect(x - span, 0, 2 * span, 320);
    }
    g.restore();
    // Intersecting caustics close to the surface taper into the deeper water.
    for (var row = 0; row < 9; row++) {
      var y = 4 + row * (4 + row * .68);
      g.globalAlpha = .22 * (1 - row / 9);
      g.strokeStyle = '#a9ffef';
      g.lineWidth = rand(.45, 1.3);
      g.beginPath();
      for (var u = 0; u < 480; u += 3) {
        var wave = Math.sin(u * .051 + row * 1.3) * 4 + Math.sin(u * .12 - row) * 2;
        g.lineTo(u, y + wave + 5 * Math.sin(u * .021 + row * 2));
      }
      g.stroke();
    }
    for (var n = 0; n < 95; n++) {
      g.globalAlpha = rand(.12, .58);
      g.fillStyle = n % 4 ? '#b2f7ef' : '#ffdc93';
      g.beginPath();
      g.arc(rand(0, 480), rand(0, 285), rand(.21, .74), 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
    var shadow = g.createLinearGradient(0, 0, 0, 320);
    shadow.addColorStop(0, 'rgba(2, 34, 51, 0)');
    shadow.addColorStop(.54, 'rgba(2, 30, 47, .46)');
    shadow.addColorStop(1, 'rgba(0, 16, 31, .64)');
    g.fillStyle = shadow;
    g.fillRect(0, 0, 480, 320);
    return tile;
  }

  function drawDepthLight(elapsed) {
    var fade = smooth((openingDuration - elapsed) / (scatterTime + scatterDelay));
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.drawImage(opening.light, W * (-.045 + .026 * Math.sin(elapsed * .00072)),
      H * (-.034 + .016 * Math.cos(elapsed * .0011)), W * 1.09, H * 1.07);
    var scale = opening.unit * W / opening.g.canvas.width;
    ctx.translate(W / 2, H / 2);
    ctx.scale(scale, scale);
    ctx.transform(1, 0, -.32, 1, 0, 0);
    ctx.globalAlpha = fade * .085;
    ctx.drawImage(opening.caustic, lightAxis(elapsed) - 44, -220, 88, 440);
    ctx.restore();
  }

  // The same slant and centre drive the moving pool of light and the glints
  // on the fish. Only the small, pre-painted strip moves on the pond layer.
  function lightAxis(elapsed) {
    return 92 * Math.sin(elapsed * .00087 - 1.72);
  }

  function makeCaustic() {
    var tile = document.createElement('canvas');
    tile.width = 88;
    tile.height = 440;
    var g = tile.getContext('2d');
    g.strokeStyle = '#a2f4e7';
    for (var i = 0; i < 72; i++) {
      var x = 14 + 60 * (.5 + .5 * Math.sin(i * 2.4));
      var y = 12 + i * 5.7;
      var span = 9 + i % 7 * 2;
      g.lineWidth = .55 + i % 3 * .45;
      g.beginPath();
      g.moveTo(x - span, y - 6);
      g.quadraticCurveTo(x, y + 9 * Math.cos(i), x + span, y - 4);
      if (i % 3 === 0) g.quadraticCurveTo(x, y, x - 6, y + 12);
      g.stroke();
    }
    g.globalCompositeOperation = 'destination-in';
    var mask = g.createRadialGradient(44, 200, 0, 44, 200, 44);
    mask.addColorStop(0, '#fff');
    mask.addColorStop(1, '#fff0');
    g.translate(0, 200);
    g.scale(1, 4.5);
    g.translate(0, -200);
    g.fillStyle = mask;
    g.fillRect(0, 155, 88, 100);
    return tile;
  }

  function drawNearFish(g, elapsed, vertical, edge) {
    for (var i = 0; i < 2; i++) {
      var progress = (elapsed - i * 580) / 3100;
      if (progress <= 0 || progress >= 1) continue;
      var side = i ? 1 : -1;
      var along = side * (128 - 210 * progress);
      var across = side * (edge - 5 - 14 * Math.sin(progress * Math.PI));
      var frame = Math.floor(elapsed * .003 + i) % deepFrames;
      g.save();
      g.translate(vertical ? across : along, vertical ? along : across);
      g.rotate((vertical ? Math.PI / 2 : 0) + (i ? Math.PI : 0) +
        (vertical ? -1 : 1) * .21 * Math.cos(progress * Math.PI));
      g.globalAlpha = .16 * Math.sin(Math.PI * progress);
      g.drawImage(opening.near, frame * 40, i * 20, 40, 20, -38, -19, 76, 38);
      g.restore();
    }
  }

  // One pool of light sweeps the lettering in reading order. Cache the soft
  // falloff rather than blurring individual fish or the full-size canvas.
  function makeGlint() {
    var tile = document.createElement('canvas');
    tile.width = tile.height = 128;
    var g = tile.getContext('2d');
    var glow = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    glow.addColorStop(0, 'rgba(243, 236, 172, .52)');
    glow.addColorStop(.3, 'rgba(129, 233, 206, .25)');
    glow.addColorStop(1, 'rgba(84, 217, 212, 0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 128, 128);
    return tile;
  }

  // A short acceleration alternates with a glide. The ripple in progress
  // vanishes at both ends so the tip and the last fish keep their cues.
  function placeSwimmer(f, elapsed, dt, vertical) {
    var t = clamp((elapsed - f.delay) / (f.arrive - f.delay), 0, 1);
    var out = Math.max(0, (elapsed - f.leave) / (f.guide ? openingDuration - f.leave : scatterTime));
    f.alpha = smooth((elapsed - f.delay) / (f.guide ? 460 : 640));
    if (!f.alpha || out >= 1) { f.alpha = 0; return; }
    var cycle = (elapsed - f.delay) * .007 * f.pace + f.lag;
    var pulse = .5 + .5 * Math.cos(cycle);
    var envelope = t * (1 - t);
    var travel = t * (.76 + t * (1.48 - 1.24 * t)) + .29 * envelope * envelope * Math.sin(cycle);
    var remaining = 1 - travel;
    var effort = clamp((1 - t) * 1.55 + 4 * out * (1 - out), 0, 1);
    f.thrust = effort * (.26 + .74 * pulse);
    f.beat += dt * (.0022 + .0076 * f.thrust) * f.pace;
    f.length = f.size;
    f.out = out;
    var loose = Math.min(1, remaining * 3.8 + out * 2);
    f.freedom = f.guide ? 0 : loose;
    f.girth = 1 + (f.width - 1) * (1 - loose);
    if (t < 1) {
      var distanceIn = travel * f.stop;
      sampleStroke(f, distanceIn);
      // Pairs take opposite sides of the current. The offset and its slope
      // both reach zero before the school turns onto the pen path.
      if (distanceIn < f.route.entry) {
        var u = distanceIn / f.route.entry;
        var arc = 4 * u * (1 - u);
        var wave = Math.sin(elapsed * .0044 + f.lag);
        var fork = (f.branch * 7 + wave * 3) * arc;
        f.x -= Math.sin(f.angle) * fork * arc;
        f.y += Math.cos(f.angle) * fork * arc;
        f.angle += Math.atan(8 * fork * (1 - 2 * u) / f.route.entry);
      }
      var depth = f.depth * (1 - smooth((travel - f.depth * .32) / .7));
      f.length *= 1 + remaining * (f.guide ? 1.45 : .08) - depth * .62;
      f.alpha *= 1 - depth * .92;
    } else {
      f.x = f.tx; f.y = f.ty; f.angle = f.tangent;
    }
    // Ease a little past the mark and drift back without turning around.
    var settle = (elapsed - f.arrive + 190) / 760;
    if (settle > 0 && settle < 1) {
      var coast = 1.35 * Math.sin(Math.PI * settle) * (1 - settle);
      f.x += Math.cos(f.tangent) * coast;
      f.y += Math.sin(f.tangent) * coast;
    }
    var bend = vertical && f.guide && f.glyph === 1 ? -.42 : f.bend;
    if (f.guide && elapsed > f.leave - 450) {
      // Turn into the current just before peeling off, without moving the mark.
      f.angle += bend * .38 * smooth((elapsed - f.leave + 450) / 450) * (1 - smooth(out * 2.5));
    }
    if (out > 0) {
      var q = f.guide ? out * out * (2.68 - 1.68 * out) : out * out;
      var distance = f.guide ? (vertical ? 26 : 39) : f.reach;
      var cos = Math.cos(f.tangent), sin = Math.sin(f.tangent);
      f.x += distance * q * (cos - sin * bend * q);
      f.y += distance * q * (sin + cos * bend * q);
      f.angle += Math.atan(2 * bend * q);
      if (f.guide) {
        var liveLength = f.guide.size * f.guide.depth * 4 * opening.g.canvas.width / (W * opening.unit);
        f.length += (liveLength - f.length) * smooth(out);
      } else {
        f.length *= 1 - smooth(out) * (.44 + f.depth * .3);
        f.alpha *= 1 - smooth((out - .17) / .83);
      }
    }
    // A single swell passes through the lettering. Neighbours move together
    // and the small motion dies out before the leaders turn away.
    if (elapsed > gatherTime - 200 && elapsed < gatherTime + holdTime - 300) {
      var breath = (elapsed - gatherTime + 200) / (holdTime - 100);
      var swell = 4 * breath * (1 - breath);
      f.y += swell * Math.sin(breath * TAU - f.glyph * .65 - f.tx * .016) * .86;
    }
    if (vertical) f.y += f.glyph * 118;
    else f.x += f.glyph * 118;
    var sway = Math.sin(elapsed * .0024 + f.lag);
    var drift = Math.sin(f.beat) * .14 + sway * (.19 + remaining * 1.5) + f.lane * remaining;
    f.x -= Math.sin(f.angle) * drift;
    f.y += Math.cos(f.angle) * drift;
    f.angle += Math.cos(f.beat) * .054 + sway * .04;
  }

  // One linked list per 20-unit cell, reused throughout the opening.
  // Search only the surrounding nine cells and stop steering at the mark.
  function steerSchool(shoal, dt) {
    var grid = opening.grid;
    grid.fill(-1);
    for (var i = 0; i < shoal.length; i++) {
      var f = shoal[i];
      if (!f.alpha) continue;
      // Reserve a perimeter so a diving fish near an edge cannot wrap a row.
      f.cell = clamp(16 + Math.floor(f.y / 20), 1, 30) * 32 + clamp(16 + Math.floor(f.x / 20), 1, 30);
      f.next = grid[f.cell];
      grid[f.cell] = i;
    }
    var follow = 1 - Math.exp(-dt * .014);
    for (var k = 0; k < shoal.length; k++) {
      var a = shoal[k];
      if (!a.alpha || !a.freedom) continue;
      var x = 0, y = 0, align = 0;
      for (var row = a.cell - 32; row <= a.cell + 32; row += 32) {
        for (var cell = row - 1; cell <= row + 1; cell++) {
          for (var j = grid[cell]; j >= 0; j = shoal[j].next) {
            var b = shoal[j];
            if (b === a) continue;
            var dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
            if (d2 >= 400) continue;
            var weight = 1 - d2 / 400;
            var force = d2 < 100 ? (10 / Math.sqrt(d2 + .1) - 1) * .62 : 0;
            if (a.route === b.route) {
              align += Math.sin(b.angle - a.angle) * weight;
              if (d2 > 144) force -= weight * .14;
            }
            x += dx * force;
            y += dy * force;
          }
        }
      }
      a.offsetX += (clamp(x, -5, 5) - a.offsetX) * follow;
      a.offsetY += (clamp(y, -5, 5) - a.offsetY) * follow;
      a.yaw += (clamp(align * .34, -.38, .38) - a.yaw) * follow;
    }
  }

  function drawLeader(g, f, now, dt, opacity) {
    var koi = f.guide, unit = opening.unit, layer = g.canvas;
    var scale = unit * W / layer.width;
    var angle = f.angle;
    if (!f.placed || !dt) {
      koi.heading = angle;
      koi.spineAngles.fill(angle);
      f.placed = true;
    } else {
      turnSpine(koi, angle, dt / 1000, f.thrust);
    }
    // Keep position and phase in pond coordinates for a continuous handoff.
    koi.x = W / 2 + (f.x + .12 * f.length * Math.cos(koi.heading)) * scale;
    koi.y = H / 2 + (f.y + .12 * f.length * Math.sin(koi.heading)) * scale;
    koi.phase = f.beat - now * .0023;
    koi.vx = Math.cos(koi.heading) * .78;
    koi.vy = Math.sin(koi.heading) * .78;
    koi.visualSpeed = .78;
    f.radius = f.length * scale / 4;
    f.opacity = opacity + (clamp(.48 + koi.depth * .45, .4, .96) - opacity) * smooth(f.out);
    g.setTransform(layer.width / W, 0, 0, layer.height / H, 0, 0);
    koi.draw(g, now, false, f);
  }

  function drawOpening(now) {
    var elapsed = Math.max(0, now - opening.start);
    if (elapsed >= openingDuration) return finishOpening();
    var holding = elapsed >= gatherTime && elapsed < gatherTime + holdTime;
    if (opening.last !== null && now - opening.last < 1000 / (holding ? 30 : 60) - 1) return;
    var dt = opening.last === null ? 0 : Math.min(90, now - opening.last);
    opening.last = now;
    var g = opening.g, layer = g.canvas, unit = opening.unit, vertical = opening.vertical;
    var cx = layer.width / 2, cy = layer.height / 2;
    g.resetTransform();
    g.clearRect(0, 0, layer.width, layer.height);
    g.setTransform(unit, 0, 0, unit, cx, cy);
    var sweep = (elapsed - gatherTime - 500) / 900;
    var sweeping = sweep > 0 && sweep < 1;
    var crest = -215 + 430 * sweep;
    var light = lightAxis(elapsed);
    if (sweeping) {
      g.globalAlpha = .56 * Math.sin(Math.PI * sweep);
      var width = vertical ? 220 : 122, height = vertical ? 122 : 220;
      g.drawImage(opening.glint, (vertical ? 0 : crest) - width / 2,
        (vertical ? crest : 0) - height / 2, width, height);
    }

    var shoal = opening.shoal;
    for (var index = 0; index < shoal.length; index++) placeSwimmer(shoal[index], elapsed, dt, vertical);
    if (!holding && (!opening.steeredAt || now - opening.steeredAt >= 32)) {
      steerSchool(shoal, opening.steeredAt ? Math.min(80, now - opening.steeredAt) : dt);
      opening.steeredAt = now;
    }
    var turnWeight = 1 - Math.exp(-dt * .025);
    for (var i = 0; i < shoal.length; i++) {
      var f = shoal[i];
      if (!f.alpha) continue;
      var x = f.x + f.offsetX * f.freedom, y = f.y + f.offsetY * f.freedom;
      var length = f.length, heading = f.angle + f.yaw * f.freedom;
      if (Math.abs(x) > cx / unit + length || Math.abs(y) > cy / unit + length) continue;
      // Ease through pen corners even when several path samples fall in one frame.
      if (!f.guide) {
        if (f.bearing === undefined || !dt) f.bearing = heading;
        var delta = heading - f.bearing;
        if (Math.abs(delta) > Math.PI) delta = angleDelta(heading, f.bearing);
        f.bearing += clamp(delta * turnWeight, -dt * .012, dt * .012);
        heading = f.bearing;
      }
      var a = Math.cos(heading) * unit, b = Math.sin(heading) * unit;
      g.setTransform(a, b, -b, a, cx + x * unit, cy + y * unit);
      var shine = sweeping ? Math.max(0, 1 - Math.abs((vertical ? y : x) - crest) / 52) : 0;
      var lit = Math.max(0, 1 - Math.abs(x + y * .32 - light) / 44);
      var opacity = f.alpha * (.84 + .1 * shine + .06 * lit);
      if (f.guide || shine > 0) {
        var halo = f.guide ? length * 2.6 : length * 1.8;
        g.globalAlpha = opacity * (f.guide ? .58 * (1 - smooth(f.out)) : shine * .42);
        g.drawImage(opening.glint, -halo / 2, -halo / 2, halo, halo);
      }
      g.globalAlpha = opacity;
      var height = length * f.girth;
      if (f.guide) {
        drawLeader(g, f, now, dt, opacity);
        if (!lit && !shine) continue;
        a = Math.cos(f.guide.heading) * unit;
        b = Math.sin(f.guide.heading) * unit;
        g.setTransform(a, b, -b, a, cx + x * unit, cy + y * unit);
      } else {
        var frame = Math.floor(f.beat / TAU * frames) % frames;
        g.drawImage(opening.sheet, frame * 128, f.row * 64, 128, 64,
          -.64 * length, -.31 * height, 1.28 * length, .64 * height);
      }
      if (lit > 0 || shine > 0) {
        var glimmer = Math.max(shine, lit) * Math.abs(.95 * a + .3 * b) / unit;
        if (glimmer > .25) {
          var roll = Math.sin(f.beat);
          g.globalAlpha = opacity * glimmer * (.7 + .3 * roll) * (1 - f.out);
          g.drawImage(opening.glint, -.12 * length, (-.13 + .05 * roll) * height, .54 * length, .23 * height);
        }
      }
    }
    if (elapsed < 3680) {
      g.setTransform(unit, 0, 0, unit, cx, cy);
      drawNearFish(g, elapsed, vertical, (vertical ? cx : cy) / unit);
    }
  }

  function syncVisibility() {
    var time = performance.now();
    if (document.hidden) {
      if (hiddenAt === null) hiddenAt = time;
      if (raf !== null) cancelAnimationFrame(raf);
      raf = null;
      if (opening) clearTimeout(opening.timeout);
      return;
    }
    if (raf !== null) return;
    // Freeze the opening and all time-based swimming phases while hidden.
    if (hiddenAt !== null) pausedTime += time - hiddenAt;
    hiddenAt = null;
    last = 0;
    if (opening) {
      var elapsed = time - pausedTime - opening.start;
      opening.timeout = setTimeout(finishOpening, openingDuration + 1000 - elapsed);
    }
    tick(time);
  }
  function tick(time) {
    raf = null;
    if (document.hidden) return;
    var now = time - pausedTime;
    if (opening) drawOpening(now);
    var submerged = opening && now - opening.start < gatherTime + holdTime;
    var elapsed = now - last;
    // The shoal runs independently. Only slow the underlying pond during the opening.
    if (opening && last && elapsed < 1000 / (submerged ? 10 : 30) - 1) {
      raf = requestAnimationFrame(tick);
      return;
    }
    var dt = last && elapsed > 0 ? Math.min(opening ? .1 : .035, elapsed / 1000) : .016;
    last = now;
    drawWater(ctx, now);
    habitat.underwater(ctx, reduced ? 0 : dt, pointer);
    senseBow();
    if (!reduced) {
      var swimmers = opening ? opening.swimmers : fish;
      var steps = opening && !submerged ? Math.max(1, Math.round(dt * 60)) : 1;
      for (var step = 0; step < steps; step++) {
        var at = now - (steps - step - 1) * dt * 1000 / steps;
        for (var i = 0; i < swimmers.length; i++) swimmers[i].update(dt / steps, at);
      }
    }
    if (submerged) drawDeepFish(now);
    else {
      var visibleFish = opening ? opening.background : orderedFish;
      for (var j = 0; j < visibleFish.length; j++) {
        if (!visibleFish[j].leaping) visibleFish[j].draw(ctx, now);
      }
    }
    habitat.surface(ctx, reduced ? 0 : dt);
    drawAnimals(ctx, now, dt);
    drawFood(ctx, dt);
    drawWaves(ctx, dt);
    if (opening) drawDepthLight(now - opening.start);
    if (tow && !reduced && !tow.motion.paused && !tow.motion.moored) {
      if (mode === 'home') drawTow(dt);
      else drawBoard(dt);
    }
    if (!reduced) raf = requestAnimationFrame(tick);
  }
  function pointFromEvent(e) { var rect = canvas.getBoundingClientRect(); return { x: e.clientX - rect.left, y: e.clientY - rect.top }; }
  function isInteractiveTarget(target) { return !!(target && target.closest && target.closest('a,button,input,textarea,select,option,audio,dialog,[role="button"],[contenteditable="true"],label')); }
  function onMove(e) { var p = pointFromEvent(e); pointer.x = p.x; pointer.y = p.y; pointer.active = true; }
  function onLeave() { pointer.active = false; pointer.x = -9999; pointer.y = -9999; }
  function clearStillFeedback() {
    clearTimeout(stillFeedbackTimer);
    food.length = waves.length = 0;
    tick(performance.now());
  }
  function onDown(e) {
    if (opening) return finishOpening();
    if (isInteractiveTarget(e.target)) return;
    if (!reduced && mode === 'home' && window.LyCompanion?.shoreTap(e)) return;
    var p = pointFromEvent(e);
    food.push({ x: p.x, y: p.y, life: 110 });
    if (food.length > 12) food.shift();
    var wave = addWave(p.x, p.y, 1);
    if (reduced) {
      wave.age = 180;
      tick(performance.now());
      clearTimeout(stillFeedbackTimer);
      stillFeedbackTimer = setTimeout(clearStillFeedback, 650);
    }
  }
  function onResize() {
    resize();
    if (opening) { last = 0; sizeOpening(); }
    if (reduced) clearStillFeedback();
  }
  function setMode(next) { mode = next || 'home'; }
  function updateSky() {
    updateFrameLight();
    habitat.resize(W, H);
    if (reduced) tick(performance.now());
  }
  scene.addEventListener('ly-sky-change', updateSky);
  document.addEventListener('visibilitychange', syncVisibility);
  window.addEventListener('resize', onResize); document.addEventListener('pointermove', onMove, { passive: true }); document.addEventListener('pointerleave', onLeave, { passive: true }); document.addEventListener('pointerdown', onDown, { passive: true });
  resize();
  startOpening();
  syncVisibility();
  window.LyPondScene = {
    setMode: setMode,
    companion,
    setTow: (layer, motion) => mode === 'home' ? setTow(layer, motion) : setBoard(layer, motion),
    destroy: function () {
      finishOpening();
      document.removeEventListener('visibilitychange', syncVisibility);
      if (raf !== null) cancelAnimationFrame(raf);
      clearTimeout(stillFeedbackTimer);
      setTow(null);
      scene.removeEventListener('ly-sky-change', updateSky);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('pointerdown', onDown);
    }
  };
})();
