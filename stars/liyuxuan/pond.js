(function () {
  'use strict';
  var canvas = document.getElementById('lyPondCanvas');
  if (!canvas) return;
  var ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;
  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var W = 0, H = 0, dpr = 1, raf = 0, mode = 'home', last = 0;
  var pointer = { x: -9999, y: -9999, active: false };
  var fish = [], food = [], waves = [];
  var TAU = Math.PI * 2;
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
    this.size = rand(12, 26) * (W * H > 1000000 ? 1.05 : .86); this.depth = rand(.48, 1.04); this.school = index % 5;
    this.x = rand(-40, W + 40); this.y = rand(50, H - 20); this.vx = rand(-.52, .52); this.vy = rand(-.32, .32);
    this.heading = Math.atan2(this.vy, this.vx); this.phase = rand(0, TAU); this.visualSpeed = .4; this.bodyWidth = rand(.82, 1.08); this.tailLength = rand(.84, 1.2); this.finSize = rand(.86, 1.15); this.spineAngles = Array(KOI_SPINE_U.length).fill(this.heading); this.foodCooldown = 0;
  }
  Koi.prototype.update = function (dt, now) {
    var self = this, sepX = 0, sepY = 0, aliX = 0, aliY = 0, cohX = 0, cohY = 0, neighbors = 0;
    fish.forEach(function (other) { if (other === self || other.school !== self.school) return; var dx = other.x - self.x, dy = other.y - self.y, dist = Math.hypot(dx, dy); if (dist > 0 && dist < 150) { neighbors++; aliX += other.vx; aliY += other.vy; cohX += other.x; cohY += other.y; if (dist < 48) { sepX -= dx / dist; sepY -= dy / dist; } } });
    if (neighbors) { aliX = aliX / neighbors - this.vx; aliY = aliY / neighbors - this.vy; cohX = cohX / neighbors - this.x; cohY = cohY / neighbors - this.y; }
    this.vx += sepX * .013 + aliX * .0025 + cohX * .00002; this.vy += sepY * .013 + aliY * .0025 + cohY * .00002; this.vx += Math.sin(now * .00035 + this.phase) * .0009; this.vy += Math.cos(now * .00027 + this.phase) * .0007;
    if (pointer.active) { var px = this.x - pointer.x, py = this.y - pointer.y, pd = Math.hypot(px, py); if (pd < 190 && pd > 0) { var force = (190 - pd) / 190; this.vx += (px / pd) * force * .035; this.vy += (py / pd) * force * .028; } }
    var targetFood = null, targetDist = 9999;
    food.forEach(function (m) { var fx = m.x - self.x, fy = m.y - self.y, fd = Math.hypot(fx, fy); if (fd < 240 && fd < targetDist) { targetFood = m; targetDist = fd; } });
    if (targetFood) { this.vx += (targetFood.x - this.x) / Math.max(1, targetDist) * .016; this.vy += (targetFood.y - this.y) / Math.max(1, targetDist) * .013; if (targetDist < Math.max(8, this.size * .45) && this.foodCooldown <= 0) { targetFood.life = 0; this.foodCooldown = 22; waves.push({ x: targetFood.x, y: targetFood.y, age: 0, strength: .72 }); } }
    this.foodCooldown = Math.max(0, this.foodCooldown - 1); var speed = Math.hypot(this.vx, this.vy), maxSpeed = .92 + this.depth * .18; if (speed > maxSpeed) { this.vx *= .96; this.vy *= .96; } if (speed < .16) { this.vx += Math.cos(this.heading) * .012; this.vy += Math.sin(this.heading) * .012; }
    this.heading = Math.atan2(this.vy, this.vx); this.spineAngles[0] = this.heading;
    for (var i = this.spineAngles.length - 1; i >= 1; i--) { var delta = Math.atan2(Math.sin(this.spineAngles[i - 1] - this.spineAngles[i]), Math.cos(this.spineAngles[i - 1] - this.spineAngles[i])); this.spineAngles[i] += delta * KOI_SPINE_FOLLOW[i] * .16; var parent = this.spineAngles[i - 1], bend = Math.atan2(Math.sin(this.spineAngles[i] - parent), Math.cos(this.spineAngles[i] - parent)); this.spineAngles[i] = parent + clamp(bend, -1.4 * (KOI_SPINE_U[i] - KOI_SPINE_U[i - 1]), 1.4 * (KOI_SPINE_U[i] - KOI_SPINE_U[i - 1])); }
    this.x += this.vx * (dt * 60); this.y += this.vy * (dt * 60); var pad = 60; if (this.x < -pad) this.x = W + pad; if (this.x > W + pad) this.x = -pad; if (this.y < -pad) this.y = H + pad; if (this.y > H + pad) this.y = -pad;
  };
  Koi.prototype.draw = function (g, now) {
    var speed = Math.hypot(this.vx, this.vy), s = this.size * this.depth, l = s * 1.7, w = s * .6 * this.bodyWidth; this.visualSpeed += (speed - this.visualSpeed) * .08; var swim = (now * .0023 + this.phase) % TAU, spine = [{ x: l * .86, y: 0, angle: 0, width: w * KOI_SPINE_WIDTHS[0], u: 0 }];
    for (var i = 1; i < KOI_SPINE_U.length; i++) { var u = KOI_SPINE_U[i], segment = l * 1.82 * (u - KOI_SPINE_U[i - 1]), bend = Math.atan2(Math.sin(this.spineAngles[i] - this.heading), Math.cos(this.spineAngles[i] - this.heading)), sway = Math.sin(swim - u * 4.32) * u * u * (.12 + Math.min(this.visualSpeed, 2) * .1), angle = clamp(bend + sway, -1.75 * u, 1.75 * u), prev = spine[i - 1]; spine.push({ x: prev.x - Math.cos(angle) * segment, y: prev.y - Math.sin(angle) * segment, angle: angle, width: w * KOI_SPINE_WIDTHS[i], u: u }); }
    var bodyPath = new Path2D(); koiBodyPath(spine, bodyPath); g.save(); g.translate(this.x, this.y); g.rotate(this.heading); g.globalAlpha = clamp(.48 + this.depth * .45, .4, .96); g.save(); g.translate(2.5, 5 + this.depth * 2); g.fillStyle = 'rgba(0, 14, 23, .24)'; g.fill(bodyPath); g.restore();
    var tail = l * (.22 + .32 * this.tailLength), tailJoint = spine[spine.length - 1], beat = Math.sin(swim - 4.9), lag = Math.sin(swim - 5.45) * w * .16; g.save(); g.translate(tailJoint.x, tailJoint.y); g.rotate(tailJoint.angle + beat * .2); g.fillStyle = this.style.base; g.globalAlpha *= .58;
    function caudal(spread, tip) { g.beginPath(); g.moveTo(0, -w * .1); g.bezierCurveTo(-tail * .26, -w * .12, -tail * .6, -spread, -tail * .99, -tip + lag * .5); g.quadraticCurveTo(-tail * .72, lag * .5, -tail * .99, tip + lag * .5); g.bezierCurveTo(-tail * .6, spread, -tail * .26, w * .12, 0, w * .1); g.closePath(); g.fill(); }
    caudal(w * .42, w * .36); g.globalAlpha *= .6; caudal(w * .25, w * .21); g.restore();
    var shoulder = sampleSpine(spine, .22); g.save(); g.translate(shoulder.x, shoulder.y); g.rotate(shoulder.angle); g.fillStyle = this.style.base; g.globalAlpha *= .55; g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = Math.max(.5, s * .02); g.beginPath(); g.moveTo(0, -w * .43); g.bezierCurveTo(-l * .02, -w * .7, -l * .1, -w * .99, -l * .25, -w * .92); g.bezierCurveTo(-l * .18, -w * .6, -l * .08, -w * .35, 0, -w * .27); g.fill(); g.stroke(); g.beginPath(); g.moveTo(0, w * .43); g.bezierCurveTo(-l * .02, w * .7, -l * .1, w * .99, -l * .25, w * .92); g.bezierCurveTo(-l * .18, w * .6, -l * .08, w * .35, 0, w * .27); g.fill(); g.stroke(); g.restore();
    g.fillStyle = this.style.base; g.fill(bodyPath); g.strokeStyle = 'rgba(42, 52, 53, .54)'; g.lineWidth = Math.max(.6, s * .042); g.stroke(bodyPath); g.save(); g.clip(bodyPath); this.marks.forEach(function (m) { var u = clamp((.86 - m.x) / 1.82, 0, 1), spot = sampleSpine(spine, u), nx = -Math.sin(spot.angle), ny = Math.cos(spot.angle); g.save(); g.translate(spot.x + nx * m.y * w, spot.y + ny * m.y * w); g.rotate(spot.angle + m.rot); g.fillStyle = m.color; g.beginPath(); g.ellipse(0, 0, m.rx * l, m.ry * w, 0, 0, TAU); g.fill(); g.restore(); });
    var sheen = g.createLinearGradient(0, -w, 0, w); sheen.addColorStop(0, 'rgba(255,255,255,.24)'); sheen.addColorStop(.45, 'rgba(255,255,255,.03)'); sheen.addColorStop(1, 'rgba(24,55,58,.18)'); g.fillStyle = sheen; g.fillRect(-l * 1.1, -w, l * 2.2, w * 2); g.restore();
    g.strokeStyle = 'rgba(255,255,245,.3)'; g.lineWidth = Math.max(.55, s * .035); g.beginPath(); var back = sampleSpine(spine, .82); g.moveTo(back.x, back.y); for (var k = spine.length - 1; k >= 1; k--) if (spine[k].u < .82) g.lineTo(spine[k].x, spine[k].y); g.stroke();
    var eye = sampleSpine(spine, .19), ex = -Math.sin(eye.angle), ey = Math.cos(eye.angle), er = Math.max(.8, s * .065); [-1, 1].forEach(function (side) { var x = eye.x + ex * side * eye.width * .86, y = eye.y + ey * side * eye.width * .86; g.fillStyle = 'rgba(19,23,24,.95)'; g.beginPath(); g.arc(x, y, er, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,250,.9)'; g.beginPath(); g.arc(x + Math.cos(eye.angle) * er * .24, y + Math.sin(eye.angle) * er * .24, er * .3, 0, TAU); g.fill(); }); g.restore();
  };
  function resize() { W = canvas.clientWidth || window.innerWidth; H = canvas.clientHeight || window.innerHeight; dpr = Math.min(window.devicePixelRatio || 1, 1.6); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); if (!fish.length) makeFish(); }
  function makeFish() { var count = clamp(Math.round(W * H / 42000), 24, 56); fish = []; for (var i = 0; i < count; i++) fish.push(new Koi(i)); }
  function drawWater(g, now) { g.clearRect(0, 0, W, H); var base = g.createRadialGradient(W * .5, H * .4, 10, W * .5, H * .45, Math.max(W, H) * .8); base.addColorStop(0, 'rgba(48, 143, 163, .22)'); base.addColorStop(.45, 'rgba(14, 81, 108, .1)'); base.addColorStop(1, 'rgba(1, 13, 27, .18)'); g.fillStyle = base; g.fillRect(0, 0, W, H); g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = mode === 'ambient' ? .12 : .23; g.strokeStyle = 'rgba(168, 239, 245, .48)'; g.lineWidth = 1; for (var i = 0; i < 11; i++) { var y = H * (.08 + i * .095) + Math.sin(now * .00022 + i * 1.7) * 12, amp = 2 + (i % 3) * 1.5; g.beginPath(); g.moveTo(-30, y); for (var x = -20; x <= W + 30; x += 46) { var yy = y + Math.sin(x * .009 + now * .00062 + i) * amp + Math.sin(x * .022 - now * .00031) * 1.2; g.quadraticCurveTo(x + 22, yy - amp, x + 46, yy); } g.stroke(); } g.restore(); }
  function drawFood(g, dt) { food = food.filter(function (m) { m.life -= dt * 60; var p = clamp(m.life / 110, 0, 1); g.save(); g.globalAlpha = Math.min(1, p * 1.5); g.fillStyle = '#f6d48b'; g.shadowColor = '#f6d48b'; g.shadowBlur = 10; g.beginPath(); g.arc(m.x, m.y + (1 - p) * 6, 2.2 + (1 - p) * 1.4, 0, TAU); g.fill(); g.restore(); return m.life > 0; }); }
  function drawWaves(g, dt) { waves = waves.filter(function (wave) { wave.age += dt * 1000; var p = clamp(wave.age / 1800, 0, 1), fade = Math.pow(1 - p, 1.35), max = 26 + p * 260; g.save(); g.translate(wave.x, wave.y); g.globalCompositeOperation = 'screen'; var glow = g.createRadialGradient(0, 0, 0, 0, 0, max * .7); glow.addColorStop(0, 'rgba(200, 248, 246,' + (fade * .11) + ')'); glow.addColorStop(.4, 'rgba(134, 227, 235,' + (fade * .04) + ')'); glow.addColorStop(1, 'rgba(134, 227, 235,0)'); g.fillStyle = glow; g.beginPath(); g.ellipse(0, 0, max * 1.05, max * .42, -.12, 0, TAU); g.fill(); for (var ring = 0; ring < 4; ring++) { var radius = 24 + p * (ring + 1) * 38, alpha = fade * (.32 - ring * .045); g.strokeStyle = 'rgba(186, 246, 240,' + alpha + ')'; g.lineWidth = 1.1 + (1 - p) * .8; g.beginPath(); for (var a = -.18; a <= TAU + .18; a += TAU / 26) { var wobble = 1 + Math.sin(a * 3.1 + wave.age * .004 + ring) * .065 + Math.sin(a * 7.4 - wave.age * .002) * .025, rx = radius * wobble, ry = radius * .42 * (1 + Math.sin(a * 2.2 + ring) * .08), xx = Math.cos(a) * rx, yy = Math.sin(a) * ry; if (a < -.12) g.moveTo(xx, yy); else g.lineTo(xx, yy); } g.stroke(); } g.strokeStyle = 'rgba(244, 255, 239,' + (fade * .16) + ')'; g.lineWidth = 2.2; for (var streak = 0; streak < 5; streak++) { var offset = -max * .46 + streak * max * .22; g.beginPath(); g.moveTo(-max * .5, offset + Math.sin(wave.age * .003 + streak) * 4); g.bezierCurveTo(-max * .1, offset - 7, max * .2, offset + 8, max * .58, offset - 2); g.stroke(); } g.restore(); return p < 1; }); }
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
    opening.timeout = setTimeout(finishOpening, openingDuration + 1000);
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

  function tick(now) {
    var dt = Math.min(.035, (now - (last || now)) / 1000 || .016);
    last = now;
    drawWater(ctx, now);
    if (!reduced) fish.forEach(function (f) { f.update(dt, now); });
    fish.slice().sort(function (a, b) { return a.depth - b.depth; }).forEach(function (f) { f.draw(ctx, now); });
    drawFood(ctx, dt);
    drawWaves(ctx, dt);
    if (opening) drawOpening(now);
    if (!reduced) raf = requestAnimationFrame(tick);
  }
  function pointFromEvent(e) { var rect = canvas.getBoundingClientRect(); return { x: e.clientX - rect.left, y: e.clientY - rect.top }; }
  function isInteractiveTarget(target) { return !!(target && target.closest && target.closest('a,button,input,textarea,select,option,audio,dialog,[role="button"],[contenteditable="true"],label')); }
  function onMove(e) { var p = pointFromEvent(e); pointer.x = p.x; pointer.y = p.y; pointer.active = true; }
  function onLeave() { pointer.active = false; pointer.x = -9999; pointer.y = -9999; }
  function onDown(e) { if (opening) return finishOpening(); if (isInteractiveTarget(e.target)) return; var p = pointFromEvent(e); food.push({ x: p.x, y: p.y, life: 110 }); waves.push({ x: p.x, y: p.y, age: 0, strength: 1 }); }
  function setMode(next) { mode = next || 'home'; }
  window.addEventListener('resize', resize); document.addEventListener('pointermove', onMove, { passive: true }); document.addEventListener('pointerleave', onLeave, { passive: true }); document.addEventListener('pointerdown', onDown, { passive: true });
  resize();
  startOpening();
  tick(performance.now());
  window.LyPondScene = { setMode: setMode, destroy: function () { finishOpening(); cancelAnimationFrame(raf); window.removeEventListener('resize', resize); document.removeEventListener('pointermove', onMove); document.removeEventListener('pointerleave', onLeave); document.removeEventListener('pointerdown', onDown); } };
})();




