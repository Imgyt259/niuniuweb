(function () {
  'use strict';
  var canvas = document.getElementById('lyPondCanvas');
  if (!canvas) return;
  var ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;
  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var W = 0, H = 0, dpr = 1, raf = null, mode = 'home', last = 0;
  var hiddenAt = null, pausedTime = 0, nextDraw = 0, activeUntil = 0;
  var drawOrder = [], waterGradient;
  var pointer = { x: -9999, y: -9999, active: false, until: 0 };
  var fish = [], food = [], waves = [], ducks = [], dragonflies = [];
  var tow = null, stillFeedbackTimer = 0;
  var TAU = Math.PI * 2;
  var scene = canvas.parentElement;
  var habitat = window.LyHabitat.create(scene);
  var KOI_SPINE_U = [0, 1 / 6, 1 / 3, .48, .60, .70, .78, .845, .90, .94, .973, 1];
  var KOI_WIDTH_PROFILE = [.48, .78, .94, .82, .58, .28, .10];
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
    function mark(x, y, rx, ry, color, rot) { return { x: x, y: y, rx: rx, ry: ry, color: color, rot: rot || 0 }; }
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
  function sampleSpine(spine, u) {
    var distance = clamp(u, 0, 1), index = 0;
    while (index < spine.length - 2 && spine[index + 1].u < distance) index++;
    var a = spine[index], b = spine[index + 1], mix = (distance - a.u) / (b.u - a.u);
    var delta = Math.atan2(Math.sin(b.angle - a.angle), Math.cos(b.angle - a.angle));
    return { x: a.x + (b.x - a.x) * mix, y: a.y + (b.y - a.y) * mix, angle: a.angle + delta * mix, width: a.width + (b.width - a.width) * mix };
  }
  function koiBodyPath(spine, path) {
    var top = [], bottom = [];
    spine.forEach(function (p) { var nx = -Math.sin(p.angle), ny = Math.cos(p.angle); top.push({ x: p.x - nx * p.width, y: p.y - ny * p.width }); bottom.push({ x: p.x + nx * p.width, y: p.y + ny * p.width }); });
    var head = spine[0], segment = Math.hypot(spine[1].x - head.x, spine[1].y - head.y), tx = Math.cos(head.angle), ty = Math.sin(head.angle), nx = -ty, ny = tx;
    var nose = { x: head.x + tx * segment * .27, y: head.y + ty * segment * .27 };
    var lower = { x: nose.x + nx * head.width * .72, y: nose.y + ny * head.width * .72 }, upper = { x: nose.x - nx * head.width * .72, y: nose.y - ny * head.width * .72 };
    path.moveTo(top[0].x, top[0].y);
    for (var i = 1; i < top.length; i++) { if (i < top.length - 1) { var mid = { x: (top[i].x + top[i + 1].x) * .5, y: (top[i].y + top[i + 1].y) * .5 }; path.quadraticCurveTo(top[i].x, top[i].y, mid.x, mid.y); } else path.lineTo(top[i].x, top[i].y); }
    path.lineTo(bottom[bottom.length - 1].x, bottom[bottom.length - 1].y);
    for (var j = bottom.length - 2; j >= 0; j--) { if (j > 0) { var mid2 = { x: (bottom[j].x + bottom[j - 1].x) * .5, y: (bottom[j].y + bottom[j - 1].y) * .5 }; path.quadraticCurveTo(bottom[j].x, bottom[j].y, mid2.x, mid2.y); } else path.lineTo(bottom[j].x, bottom[j].y); }
    path.quadraticCurveTo(lower.x, lower.y, nose.x, nose.y); path.quadraticCurveTo(upper.x, upper.y, top[0].x, top[0].y); path.closePath();
  }
  function Koi(index) {
    this.index = index; this.style = styles[index % styles.length]; this.marks = makeMarks(this.style);
    this.size = rand(12, 26) * clamp(Math.min(W, H) / 860, .58, 1.05); this.depth = rand(.48, 1.04);
    this.x = rand(-40, W + 40); this.y = rand(50, H - 20); this.vx = rand(-.52, .52); this.vy = rand(-.32, .32);
    this.heading = Math.atan2(this.vy, this.vx); this.phase = rand(0, TAU); this.visualSpeed = .4; this.bodyWidth = rand(.82, 1.08); this.tailLength = rand(.84, 1.2); this.finSize = rand(.86, 1.15); this.spineAngles = Array(KOI_SPINE_U.length).fill(this.heading); this.foodCooldown = 0;
  }
  // 自由游动的鱼与木板护航、开场聚字分别计算。小鱼沿用开场的摆尾帧。
  var shoal = { extra: .60, limit: 84, group: 3, pace: 1, bond: .72, grains: 3 };
  var frySheet = null, frySince = null, nextSchool = 0, waterScale = 1, pendingTap = null;

  function populate() {
    var adults = clamp(Math.round(W * H / 42000), 24, 56);
    var count = Math.min(shoal.limit, adults + Math.round((2 + adults * shoal.extra) * clamp(Math.min(W, H) / 720, .53, 1)));
    waterScale = clamp(Math.min(W, H) / 780, .62, 1.08);
    // 缩小窗口移除小鱼时，也回收它正在追逐的食物。
    while (fish.length > count) {
      var leaving = fish.pop();
      if (leaving.bait) leaving.bait.life = 0;
    }
    while (fish.length < count) {
      var i = fish.length, koi = new Koi(i), mate = i % shoal.group && fish[i - 1];
      koi.cruise = rand(.43, .84);
      koi.glide = rand(.62, 1.14);
      koi.beat = koi.phase;
      koi.turn = koi.steerX = koi.steerY = 0;
      koi.speed = koi.cruise * waterScale;
      if (mate) {
        var scatter = rand(35, 104) * waterScale;
        koi.x = mate.x + Math.cos(koi.phase) * scatter;
        koi.y = mate.y + Math.sin(koi.phase) * scatter;
        koi.heading = mate.heading + rand(-.55, .55);
      } else if (i) {
        // 只在入池时找一处较空的水面，避免几群鱼恰好都聚在同一角。
        var best = -1;
        for (var sample = 0; sample < 5; sample++) {
          var x = rand(W * .06, W * .94), y = rand(H * .12, H * .94), nearest = Infinity;
          for (var j = 0; j < i; j++) {
            var dx = x - fish[j].x, dy = y - fish[j].y;
            nearest = Math.min(nearest, dx * dx + dy * dy);
          }
          if (nearest > best) { best = nearest; koi.x = x; koi.y = y; }
        }
      }
      koi.x = clamp(koi.x, 10, W - 10);
      koi.y = clamp(koi.y, 10, H - 10);
      koi.spineAngles.fill(koi.heading);
      koi.vx = Math.cos(koi.heading) * koi.speed;
      koi.vy = Math.sin(koi.heading) * koi.speed;
      fish.push(koi);
    }
    fish.forEach(function (koi, i) {
      koi.school = Math.floor(i / shoal.group);
      koi.fry = i >= adults;
    });
    drawOrder = fish.slice().sort(function (a, b) { return a.depth - b.depth; });
    nextSchool = 0;
  }

  // 每隔一小段时间采样邻鱼。近处彼此让开，同伴隔得远时才靠拢。
  function readSchool(now) {
    if (now < nextSchool) return;
    nextSchool = now + 100;
    var reach = 192 * waterScale, reach2 = reach * reach;
    for (var i = 0; i < fish.length; i++) {
      var a = fish[i], sx = 0, sy = 0;
      for (var j = 0; j < fish.length; j++) {
        if (i === j) continue;
        var b = fish[j], dx = b.x - a.x, dy = b.y - a.y;
        var d2 = dx * dx + dy * dy;
        if (!d2 || d2 > reach2) continue;
        var space = (a.size * a.depth + b.size * b.depth) * .94 + 13 * waterScale;
        if (d2 < space * space) {
          var distance = Math.sqrt(d2), repel = (1 - distance / space) * 1.65 / distance;
          sx -= dx * repel;
          sy -= dy * repel;
        } else if (a.school === b.school && !b.bait) {
          var follow = shoal.bond * (i % shoal.group ? .85 : .24) / (shoal.group - 1);
          sx += (b.vx + dx / reach) * follow;
          sy += (b.vy + dy / reach) * follow;
        }
      }
      a.steerX = sx;
      a.steerY = sy;
    }
  }

  Koi.prototype.update = function (dt, now) {
    var t = now * .001, phase = this.phase;
    var swim = t * this.glide;
    var pulse = Math.max(0, Math.sin(swim * 1.65 + phase));
    var pace = this.cruise * shoal.pace * waterScale * (this.fry ? 1.23 : 1);
    var speed = pace * (.73 + .61 * pulse + .12 * Math.cos(swim * 3 + phase));
    var edge = 86 * waterScale;
    var nx = clamp((edge - this.x) / edge, 0, 1) - clamp((this.x - W + edge) / edge, 0, 1);
    var ny = clamp((edge - this.y) / edge, 0, 1) - clamp((this.y - H + edge) / edge, 0, 1);
    var wander = .28 * Math.sin(swim * .72 + phase) + .13 * Math.sin(swim * 1.84 - phase);
    var vx = Math.cos(this.heading + wander) + this.steerX + nx * 1.9;
    var vy = Math.sin(this.heading + wander) + this.steerY + ny * 1.9;
    this.foodCooldown = Math.max(0, this.foodCooldown - dt);
    if (this.bait && this.bait.age >= this.bait.life) this.bait = null;

    var m = this.bait, chasing = m && m.age >= m.delay;
    if (chasing) {
      // 鱼头而非身体中心触到食物才起小波。转弯时慢一点，靠近后收速。
      var dx = m.x - this.x, dy = m.y - this.y, dist = Math.hypot(dx, dy);
      var nose = this.size * this.depth * (this.fry ? 1.04 : 1.54);
      var facing = Math.cos(angleDelta(Math.atan2(dy, dx), this.heading));
      if (dist < nose + 5 && (facing > .76 || dist < 5)) {
        m.life = 0;
        this.bait = null;
        this.foodCooldown = .82;
        this.peel = Math.sin(phase) < 0 ? -1 : 1;
        addWave(m.x, m.y, .54);
        speed = pace * .34;
      } else {
        vx = dx / Math.max(1, dist) + this.steerX * .09;
        vy = dy / Math.max(1, dist) + this.steerY * .09;
        var approach = clamp((dist - nose) / (72 * waterScale), .16, 1);
        speed = (1.86 + this.cruise * .48) * waterScale * approach * clamp(.32 + facing * .78, .18, 1);
      }
    } else if (this.foodCooldown) {
      var exit = this.heading + this.peel * this.foodCooldown * .94;
      vx = Math.cos(exit);
      vy = Math.sin(exit);
      speed = pace * (1.25 - this.foodCooldown);
    } else if (!m && pointer.active && now < pointer.until) {
      // 仅在鼠标移动时轻轻让开。投喂后停留在水面的指针不再赶鱼。
      var px = this.x - pointer.x, py = this.y - pointer.y, pd = Math.hypot(px, py);
      var force = Math.max(0, 1 - pd / (126 * waterScale)) * (pointer.until - now) / 420;
      vx += px / Math.max(1, pd) * force;
      vy += py / Math.max(1, pd) * force;
    }

    var turnLimit = chasing ? 3.6 : 1.68;
    var aim = angleDelta(Math.atan2(vy, vx), this.heading);
    var turn = clamp(aim * (chasing ? 5.8 : 2.15), -turnLimit, turnLimit);
    this.turn += (turn - this.turn) * (1 - Math.exp(-dt * (chasing ? 9 : 4.2)));
    this.speed += (speed - this.speed) * (1 - Math.exp(-dt * (chasing ? 5.6 : 2.7)));
    this.heading += this.turn * dt;
    this.vx = Math.cos(this.heading) * this.speed;
    this.vy = Math.sin(this.heading) * this.speed;
    this.x += this.vx * dt * 60;
    this.y += this.vy * dt * 60;
    this.beat += dt * (2.2 + this.speed * 4.5 + Math.abs(this.turn) * .66);
    this.spineAngles[0] = this.heading;
    // 沿鱼脊逐节传递转向，长短不一的关节采用对应的延迟。
    for (var i = 1; i < KOI_SPINE_U.length; i++) {
      var du = KOI_SPINE_U[i] - KOI_SPINE_U[i - 1];
      var parent = this.spineAngles[i - 1];
      var lag = (this.spineAngles[i] - parent) / (1 + dt * (1.7 + this.speed) / du);
      this.spineAngles[i] = parent + clamp(lag, -1.55 * du, 1.55 * du);
    }
  };

  function drawSwimmer(koi, now) {
    if (koi.fry) {
      if (opening) return;
      if (frySheet) {
        if (frySince == null) frySince = now;
        var scale = koi.size * koi.depth * .68 / 25;
        var frame = Math.floor(koi.beat / TAU * frames) % frames;
        ctx.save();
        ctx.translate(koi.x, koi.y);
        ctx.rotate(koi.heading);
        ctx.globalAlpha = (.49 + koi.depth * .36) * Math.min(1, (now - frySince) / 700);
        ctx.drawImage(frySheet, frame * 128, koi.index % varieties.length * 64, 128, 64,
          -76 * scale, -31 * scale, 128 * scale, 64 * scale);
        ctx.restore();
        return;
      }
    }
    if (koi.bait && koi.speed > waterScale) drawWake(ctx, koi, Math.min(.82, koi.speed / waterScale - 1));
    koi.draw(ctx, now);
  }

  Koi.prototype.draw = function (g, now, escort) {
    var s = this.size * this.depth * (this.fry ? .68 : 1), l = s * 1.7, w = s * .6 * this.bodyWidth;
    var swim, amplitude, tailBeat = 1;
    if (escort) {
      swim = this.phase;
      amplitude = .18 + escort.speed * .19;
      tailBeat = .72 + escort.speed * .46;
    } else {
      this.visualSpeed += (Math.hypot(this.vx, this.vy) - this.visualSpeed) * .08;
      swim = this.beat == null ? (now * .0023 + this.phase) % TAU : this.beat;
      amplitude = .12 + Math.min(this.visualSpeed, 2) * .1;
    }
    var spine = [{ x: l * .86, y: 0, angle: 0, width: w * KOI_SPINE_WIDTHS[0], u: 0 }];
    for (var i = 1; i < KOI_SPINE_U.length; i++) {
      var u = KOI_SPINE_U[i], segment = l * 1.82 * (u - KOI_SPINE_U[i - 1]);
      var bend = Math.atan2(Math.sin(this.spineAngles[i] - this.heading), Math.cos(this.spineAngles[i] - this.heading));
      var sway = Math.sin(swim - u * 4.32) * u * (escort ? .5 + .5 * u : u) * amplitude;
      var angle = clamp(bend + sway, -1.75 * u, 1.75 * u), prev = spine[i - 1];
      spine.push({ x: prev.x - Math.cos(angle) * segment, y: prev.y - Math.sin(angle) * segment, angle: angle, width: w * KOI_SPINE_WIDTHS[i], u: u });
    }
    var tailJoint = spine[spine.length - 1];
    if (escort) drawWake(g, this, escort.speed);
    var bodyPath = new Path2D(); koiBodyPath(spine, bodyPath); g.save(); g.translate(this.x, this.y); g.rotate(this.heading); g.globalAlpha = clamp(.48 + this.depth * .45, .4, .96); g.save(); g.translate(escort ? s * .13 : 2.5, escort ? s * .27 : 5 + this.depth * 2); g.fillStyle = 'rgba(0, 14, 23, .24)'; g.fill(bodyPath); g.restore();
    var tail = l * (.22 + .32 * this.tailLength), beat = Math.sin(swim - 4.9) * tailBeat, lag = Math.sin(swim - 5.45) * w * .16 * tailBeat; g.save(); g.translate(tailJoint.x, tailJoint.y); g.rotate(tailJoint.angle + beat * .2); g.fillStyle = this.style.base; g.globalAlpha *= .58;
    function caudal(spread, tip) { g.beginPath(); g.moveTo(0, -w * .1); g.bezierCurveTo(-tail * .26, -w * .12, -tail * .6, -spread, -tail * .99, -tip + lag * .5); g.quadraticCurveTo(-tail * .72, lag * .5, -tail * .99, tip + lag * .5); g.bezierCurveTo(-tail * .6, spread, -tail * .26, w * .12, 0, w * .1); g.closePath(); g.fill(); }
    caudal(w * .42, w * .36); g.globalAlpha *= .6; caudal(w * .25, w * .21); g.restore();
    var shoulder = sampleSpine(spine, .22); g.save(); g.translate(shoulder.x, shoulder.y); g.rotate(shoulder.angle); g.fillStyle = this.style.base; g.globalAlpha *= .55; g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = Math.max(.5, s * .02); g.beginPath(); g.moveTo(0, -w * .43); g.bezierCurveTo(-l * .02, -w * .7, -l * .1, -w * .99, -l * .25, -w * .92); g.bezierCurveTo(-l * .18, -w * .6, -l * .08, -w * .35, 0, -w * .27); g.fill(); g.stroke(); g.beginPath(); g.moveTo(0, w * .43); g.bezierCurveTo(-l * .02, w * .7, -l * .1, w * .99, -l * .25, w * .92); g.bezierCurveTo(-l * .18, w * .6, -l * .08, w * .35, 0, w * .27); g.fill(); g.stroke(); g.restore();
    g.fillStyle = this.style.base; g.fill(bodyPath); g.strokeStyle = 'rgba(42, 52, 53, .54)'; g.lineWidth = Math.max(.6, s * .042); g.stroke(bodyPath); g.save(); g.clip(bodyPath); this.marks.forEach(function (m) { var u = clamp((.86 - m.x) / 1.82, 0, 1), spot = sampleSpine(spine, u), nx = -Math.sin(spot.angle), ny = Math.cos(spot.angle); g.save(); g.translate(spot.x + nx * m.y * w, spot.y + ny * m.y * w); g.rotate(spot.angle + m.rot); g.fillStyle = m.color; g.beginPath(); g.ellipse(0, 0, m.rx * l, m.ry * w, 0, 0, TAU); g.fill(); g.restore(); });
    var sheen = g.createLinearGradient(0, -w, 0, w); sheen.addColorStop(0, 'rgba(255,255,255,.24)'); sheen.addColorStop(.45, 'rgba(255,255,255,.03)'); sheen.addColorStop(1, 'rgba(24,55,58,.18)'); g.fillStyle = sheen; g.fillRect(-l * 1.1, -w, l * 2.2, w * 2); g.restore();
    g.strokeStyle = 'rgba(255,255,245,.3)'; g.lineWidth = Math.max(.55, s * .035); g.beginPath(); var back = sampleSpine(spine, .82); g.moveTo(back.x, back.y); for (var k = spine.length - 1; k >= 1; k--) if (spine[k].u < .82) g.lineTo(spine[k].x, spine[k].y); g.stroke();
    var eye = sampleSpine(spine, .19), ex = -Math.sin(eye.angle), ey = Math.cos(eye.angle), er = Math.max(.8, s * .065); [-1, 1].forEach(function (side) { var x = eye.x + ex * side * eye.width * .86, y = eye.y + ey * side * eye.width * .86; g.fillStyle = 'rgba(19,23,24,.95)'; g.beginPath(); g.arc(x, y, er, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,250,.9)'; g.beginPath(); g.arc(x + Math.cos(eye.angle) * er * .24, y + Math.sin(eye.angle) * er * .24, er * .3, 0, TAU); g.fill(); }); g.restore();
  };
  function resize() {
    var oldW = W, oldH = H;
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    habitat.resize(W, H);
    waterGradient = ctx.createRadialGradient(W * .5, H * .4, 10, W * .5, H * .45, Math.max(W, H) * .8);
    waterGradient.addColorStop(0, 'rgba(48, 143, 163, .22)');
    waterGradient.addColorStop(.45, 'rgba(14, 81, 108, .1)');
    waterGradient.addColorStop(1, 'rgba(1, 13, 27, .18)');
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
      food.forEach(function (m) { m.x *= sx; m.originX *= sx; m.y *= sy; m.originY *= sy; });
      waves.forEach(function (wave) { wave.x *= sx; wave.y *= sy; });
    }
    populate();
  }

  function drawWake(g, koi, speed) {
    var s = koi.bait ? koi.size * koi.depth : koi.size, weight = clamp(s * .056, .8, 1.3);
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
  function orbitPoint(travel, radius) {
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

  function drawTow(dt) {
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
      var p = orbitPoint(progress, radius);
      var ahead = orbitPoint(progress + rate * .12, radius + pad * .01 * Math.cos(sway));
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
      koi.draw(g, 0, tow);
    }
  }

  function setTow(layer, motion) {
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
    drawTow(0);
  }

  function addWave(x, y, strength) { var wave = { x: x, y: y, age: 0, strength: strength || 1, phase: rand(0, TAU), scaleX: rand(.92, 1.1), scaleY: rand(.46, .62), tilt: rand(-.16, .16) }; waves.push(wave); if (waves.length > 8) waves.shift(); return wave; }
  function drawWater(g, now) { g.clearRect(0, 0, W, H); g.fillStyle = waterGradient; g.fillRect(0, 0, W, H); g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = mode === 'ambient' ? .12 : .23; g.strokeStyle = 'rgba(168, 239, 245, .48)'; g.lineWidth = 1; for (var i = 0; i < 11; i++) { var y = H * (.08 + i * .095) + Math.sin(now * .00022 + i * 1.7) * 12, amp = 2 + (i % 3) * 1.5; g.beginPath(); g.moveTo(-30, y); for (var x = -20; x <= W + 30; x += 46) { var yy = y + Math.sin(x * .009 + now * .00062 + i) * amp + Math.sin(x * .022 - now * .00031) * 1.2; for (var wi = 0; wi < waves.length; wi++) { var ripple = waves[wi], age = ripple.age / 1000; if (age > 2.35) continue; var dx = x - ripple.x, dy = (yy - ripple.y) * 1.65, distance = Math.sqrt(dx * dx + dy * dy), front = age * 96, band = Math.exp(-Math.abs(distance - front) / 23) * Math.pow(1 - age / 2.35, 1.7); yy += Math.sin((distance - front) * .16 + ripple.phase) * band * ripple.strength * 2.2; } g.quadraticCurveTo(x + 22, yy - amp, x + 46, yy); } g.stroke(); } g.restore(); }
  function scatterFood(p) {
    var candidates = [];
    fish.forEach(function (koi) {
      if (koi.bait || koi.foodCooldown) return;
      var dx = p.x - koi.x, dy = p.y - koi.y, dist = Math.hypot(dx, dy);
      var facing = Math.cos(koi.heading - Math.atan2(dy, dx));
      candidates.push({ koi: koi, distance: dist, cost: dist + (1 - facing) * 29 * waterScale });
    });
    candidates.sort(function (a, b) { return a.cost - b.cost; });
    var start = rand(0, TAU);
    for (var i = 0; i < shoal.grains; i++) {
      var angle = start + TAU * i / shoal.grains + rand(-.17, .17);
      var radius = (i ? rand(17, 31) : 4) * waterScale;
      // 宽屏点在空水域时允许一条远鱼游来，不让整群鱼横穿池塘。
      var target = candidates[i];
      if (i && target && target.distance > 362 * waterScale) target = null;
      var distance = target ? target.distance : 0;
      var m = {
        x: p.x, y: p.y, originX: p.x, originY: p.y,
        dx: Math.cos(angle) * radius, dy: Math.sin(angle) * radius * .75,
        age: 0, life: clamp(1.4 + distance / (112 * waterScale), 4.8, 8), phase: angle,
        delay: .085 + i * .074 + Math.min(.24, distance * .00048)
      };
      if (target && !reduced) target.koi.bait = m;
      food.push(m);
      if (food.length > 12) food.shift().life = 0;
    }
  }

  function drawFood(g, dt) {
    food = food.filter(function (m) {
      m.age += dt;
      if (m.age >= m.life) return false;
      var spread = 1 - Math.exp(-m.age * 10);
      m.x = clamp(m.originX + spread * m.dx + Math.sin(m.age * 2 + m.phase) * 1.7, 3, W - 3);
      m.y = clamp(m.originY + spread * m.dy + Math.sin(m.age * 3.5) + m.age, 3, H - 3);
      var size = (2.6 - m.age * .15) * (.67 + waterScale * .33) * (.66 + spread * .34);
      g.save();
      g.translate(m.x, m.y);
      g.globalAlpha = clamp((m.life - m.age) * 1.6, 0, 1);
      g.beginPath(); g.ellipse(0, 2, size * 1.16, size * .9, 0, 0, TAU);
      g.fillStyle = 'rgba(20,36,42,.36)'; g.fill();
      g.beginPath(); g.arc(0, 0, size, 0, TAU);
      g.fillStyle = '#efb963'; g.fill();
      g.lineWidth = .7; g.strokeStyle = '#ac713c'; g.stroke();
      g.beginPath(); g.arc(-.6, -.8, size * .52, Math.PI, TAU);
      g.strokeStyle = '#fff6c9'; g.stroke();
      g.restore();
      return true;
    });
  }

  // 落水的几颗小水珠先向外弹起，再落回波面。啄食时只出现小圈水纹。
  function drawWaves(g, dt) {
    waves = waves.filter(function (wave) {
      wave.age += dt * 1000;
      var bite = wave.strength < 1;
      var t = wave.age / (bite ? 930 : 2200);
      if (t >= 1) return false;
      var fade = (1 - t) * (1 - t) * wave.strength;
      g.save();
      g.translate(wave.x, wave.y);
      g.rotate(wave.tilt);
      g.lineCap = 'round';
      if (!bite && wave.age < 480) {
        for (var i = 0; i < 7; i++) {
          var flight = wave.age / (300 + i * 28);
          if (flight >= 1) continue;
          var heading = wave.phase + i * 2.4;
          var travel = (8 + 3.5 * i) * flight * waterScale;
          var x = Math.cos(heading) * travel;
          var y = Math.sin(heading) * travel * .7 - Math.sin(Math.PI * flight) * (6 + i);
          g.beginPath();
          g.ellipse(x, y, 1.15 - flight * .4, 1.75 - flight * .9, heading * .17, 0, TAU);
          g.fillStyle = 'rgba(226, 251, 248, ' + (1 - flight) * .92 + ')';
          g.fill();
        }
      }
      for (var ring = 0; ring < (bite ? 2 : 3); ring++) {
        var age = t - ring * (bite ? .16 : .085);
        if (age < 0) continue;
        var radius = 4 + (bite ? 44 : 201) * age * (1.27 - .27 * age) * waterScale;
        var rx = radius * wave.scaleX, ry = radius * wave.scaleY;
        // 后一圈略错开，亮边随水纹漂移。
        g.save();
        g.translate(ring * Math.sin(wave.phase + t) * 1.6, ring * Math.cos(wave.phase) * .95);
        g.rotate(Math.sin(wave.phase + ring + t * 2) * .04);
        g.globalAlpha = fade * (1 - ring * .18);
        g.lineWidth = 1.35 - .6 * t;
        g.beginPath(); g.ellipse(0, 1.2, rx, ry, 0, 0, TAU);
        g.strokeStyle = 'rgba(5,50,68,.27)'; g.stroke();
        g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU);
        g.strokeStyle = 'rgba(183,237,243,.38)'; g.stroke();
        g.beginPath();
        for (var arc = 0; arc < 3; arc++) {
          var a = wave.phase + ring * .63 + arc * TAU / 3 + t * .37;
          g.moveTo(Math.cos(a) * rx, Math.sin(a) * ry);
          g.ellipse(0, 0, rx, ry, 0, a, a + .42 + .22 * Math.sin(arc + ring));
        }
        g.strokeStyle = 'rgba(240,255,248,.67)'; g.stroke();
        g.restore();
      }
      g.restore();
      return true;
    });
  }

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
  var frames = 16, varieties = [0, 4, 3, 0, 1, 4];

  // Cache one tail-beat cycle of the pond's koi for the larger opening shoal.
  function makeSheet() {
    var sheet = document.createElement('canvas');
    sheet.width = 128 * frames;
    sheet.height = 64 * varieties.length;
    var g = sheet.getContext('2d');
    varieties.forEach(function (style, row) {
      var koi = new Koi(style);
      koi.size = 25;
      koi.depth = 1;
      koi.bodyWidth = 1.16;
      koi.tailLength = 1;
      koi.heading = koi.phase = koi.vy = 0;
      koi.visualSpeed = koi.vx = .95;
      koi.spineAngles.fill(0);
      koi.y = row * 64 + 31;
      for (var frame = 0; frame < frames; frame++) {
        koi.x = frame * 128 + 76;
        koi.draw(g, frame / frames * TAU / .0023);
      }
    });
    return sheet;
  }

  var gatherTime = 4200, holdTime = 2500, scatterTime = 1050, scatterDelay = 310;
  var openingDuration = gatherTime + holdTime + scatterDelay + scatterTime;

  function makeShoal() {
    var shoal = [];
    nameStrokes.forEach(function (glyph, index) {
      glyph.forEach(function (line, stroke) {
        var direction = Math.random() < .5 ? -1 : 1;
        var delay = index * 120 + rand(0, 240);
        for (var i = 2; i < line.length; i += 2) {
          var x = line[i - 2], y = line[i - 1], dx = line[i] - x, dy = line[i + 1] - y;
          var length = Math.hypot(dx, dy), count = Math.max(1, Math.round(length / 10));
          var heading = Math.atan2(dy, dx) + (stroke % 2 ? Math.PI : 0);
          for (var n = 0; n < count; n++) {
            var t = (n + .5) / count;
            shoal.push({
              glyph: index - 1, x: x + dx * t - 50, y: y + dy * t - 50,
              angle: heading, size: clamp(length / count * 1.48, 12, 17),
              row: Math.floor(rand(0, varieties.length)), phase: rand(0, TAU),
              reach: rand(105, 165), bend: direction * rand(.55, 1.4),
              turn: direction * (Math.random() < .22 ? -1 : 1) * rand(1.12, 2.05),
              delay: delay, arrive: gatherTime - rand(0, 640),
              leave: gatherTime + holdTime + rand(0, scatterDelay)
            });
          }
        }
      });
    });
    return shoal;
  }

  function finishOpening() {
    document.body.classList.remove('ly-opening');
    if (!opening) return;
    clearTimeout(opening.timeout);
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
  function startOpening() {
    if (reduced || !/^(?:#\/?(?:home)?(?:\?.*)?)?$/i.test(location.hash)) return finishOpening();
    opening = { shoal: makeShoal(), sheet: makeSheet(), start: performance.now() };
    document.addEventListener('keydown', skipKey);
    window.addEventListener('wheel', finishOpening, { passive: true });
    window.addEventListener('hashchange', finishOpening);
  }

  function drawOpening(now) {
    var elapsed = Math.max(0, now - opening.start);
    if (elapsed >= openingDuration) return finishOpening();
    var vertical = H > W;
    var unit = vertical ? Math.min(H / 408, W / 164) : Math.min(W / 408, H / 164);
    ctx.save();
    ctx.fillStyle = 'rgba(1, 28, 49, .58)';
    ctx.globalAlpha = clamp(elapsed / 1300, 0, 1) * clamp((openingDuration - elapsed) / scatterTime, 0, 1);
    ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2, H / 2);
    ctx.scale(unit, unit);
    opening.shoal.forEach(function (f) {
      var incoming = clamp((f.arrive - elapsed) / (f.arrive - f.delay), 0, 1);
      var outgoing = Math.max(0, (elapsed - f.leave) / scatterTime);
      var alpha = clamp((elapsed - f.delay) / 850, 0, 1) * clamp((1 - outgoing) * 1.8, 0, 1);
      if (!alpha) return;
      var radius = incoming * incoming * (3 - 2 * incoming);
      var q = outgoing * outgoing - radius;
      var beat = elapsed * .004 + f.phase;
      var x = f.x + (vertical ? 0 : f.glyph * 114);
      var y = f.y + (vertical ? f.glyph * 114 : 0);
      var length = f.size * (1 + Math.abs(q) * .56);
      var frame = Math.floor(beat / TAU * frames) % frames;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.rotate(f.angle);
      if (incoming > 0) {
        // Spiral in around the target. Follow the path tangent so each nose
        // turns with the curve and aligns with the stroke as the radius shrinks.
        var turn = f.turn * radius * (2 - radius);
        ctx.rotate(turn);
        ctx.translate(-f.reach * radius, 0);
        ctx.rotate(Math.atan(2 * f.turn * radius * (1 - radius)));
      } else {
        ctx.translate(f.reach * q, f.reach * f.bend * q * q);
        ctx.rotate(Math.atan(2 * f.bend * q));
      }
      ctx.translate(0, Math.sin(beat) * .32);
      ctx.rotate(Math.cos(beat) * .06);
      ctx.drawImage(opening.sheet, frame * 128, f.row * 64, 128, 64,
        -.64 * length, -.31 * length, 1.28 * length, .64 * length);
      ctx.restore();
    });
    ctx.restore();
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
    // 锦鲤开场跟随屏幕刷新。结束后再按互动、静置和内页背景调节绘制频率。
    if (!reduced && !opening) {
      var interval = 1000 / (time < activeUntil ? 60 : mode === 'ambient' ? 20 : 30);
      if (last && now + 1 < nextDraw && nextDraw - now <= interval) {
        raf = requestAnimationFrame(tick);
        return;
      }
      nextDraw = (last && Math.abs(nextDraw - now) < interval ? nextDraw : now) + interval;
    }
    var dt = last && now > last ? Math.min(.08, (now - last) / 1000) : .016;
    last = now;
    drawWater(ctx, now);
    habitat.underwater(ctx, reduced ? 0 : dt, pointer);
    if (!reduced) {
      readSchool(now);
      fish.forEach(function (f) { f.update(dt, now); });
    }
    drawOrder.forEach(function (f) { drawSwimmer(f, now); });
    habitat.surface(ctx, reduced ? 0 : dt);
    drawAnimals(ctx, now, dt);
    drawFood(ctx, dt);
    drawWaves(ctx, dt);
    if (opening) drawOpening(now);
    if (tow && !reduced && !tow.motion.paused) drawTow(dt);
    if (!reduced) raf = requestAnimationFrame(tick);
  }
  function pointFromEvent(e) { var rect = canvas.getBoundingClientRect(); return { x: e.clientX - rect.left, y: e.clientY - rect.top }; }
  function isInteractiveTarget(target) {
    return !!(target && target.closest && target.closest('a,button,input,textarea,select,option,audio,dialog,[role="button"],[contenteditable="true"],label,header,.ly-pool-card,.ly-home-copy,.ly-global-player'));
  }
  function onMove(e) {
    if (pendingTap && Math.hypot(e.clientX - pendingTap.x, e.clientY - pendingTap.y) > 10) pendingTap = null;
    if (e.pointerType === 'touch' || isInteractiveTarget(e.target)) return;
    var time = performance.now(), p = pointFromEvent(e);
    activeUntil = Math.max(activeUntil, time + 420);
    pointer.x = p.x; pointer.y = p.y; pointer.active = true;
    pointer.until = time - pausedTime + 420;
  }
  function onLeave() { pendingTap = null; pointer.active = false; pointer.x = -9999; pointer.y = -9999; }
  function clearStillFeedback() {
    clearTimeout(stillFeedbackTimer);
    food.length = waves.length = 0;
    tick(performance.now());
  }
  function onDown(e) {
    if (opening) return finishOpening();
    if (e.button !== 0 || !e.isPrimary || isInteractiveTarget(e.target)) return;
    if (e.pointerType === 'touch') {
      pendingTap = { id: e.pointerId, x: e.clientX, y: e.clientY };
    } else feedAt(pointFromEvent(e));
  }
  function onUp(e) {
    if (!pendingTap || pendingTap.id !== e.pointerId) return;
    pendingTap = null;
    if (!isInteractiveTarget(e.target)) feedAt(pointFromEvent(e));
  }
  function feedAt(p) {
    pointer.until = 0;
    activeUntil = performance.now() + 3000;
    scatterFood(p);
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
    if (reduced) clearStillFeedback();
  }
  function setMode(next) { mode = next || 'home'; }
  function updateSky() {
    habitat.resize(W, H);
    if (reduced) tick(performance.now());
  }
  scene.addEventListener('ly-sky-change', updateSky);
  document.addEventListener('visibilitychange', syncVisibility);
  window.addEventListener('resize', onResize); document.addEventListener('pointermove', onMove, { passive: true }); document.addEventListener('pointerleave', onLeave, { passive: true }); document.addEventListener('pointerdown', onDown, { passive: true });
  document.addEventListener('pointerup', onUp, { passive: true });
  document.addEventListener('pointercancel', onLeave, { passive: true });
  resize();
  startOpening();
  if (!reduced) frySheet = opening ? opening.sheet : makeSheet();
  syncVisibility();
  window.LyPondScene = {
    setMode: setMode,
    setTow: setTow,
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
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onLeave);
    }
  };
})();




