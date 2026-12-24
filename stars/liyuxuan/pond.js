(function () {
  'use strict';
  var canvas = document.getElementById('lyPondCanvas');
  if (!canvas) return;
  var ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;
  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var W = 0, H = 0, dpr = 1, raf = null, mode = 'home', last = 0;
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
    this.size = rand(12, 26) * clamp(Math.min(W, H) / 860, .58, 1.05); this.depth = rand(.48, 1.04); this.school = index % 5;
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
    if (targetFood) { this.vx += (targetFood.x - this.x) / Math.max(1, targetDist) * .016; this.vy += (targetFood.y - this.y) / Math.max(1, targetDist) * .013; if (targetDist < Math.max(8, this.size * .45) && this.foodCooldown <= 0) { targetFood.life = 0; this.foodCooldown = 22; addWave(targetFood.x, targetFood.y, .72); } }
    this.foodCooldown = Math.max(0, this.foodCooldown - 1); var speed = Math.hypot(this.vx, this.vy), maxSpeed = .92 + this.depth * .18; if (speed > maxSpeed) { this.vx *= .96; this.vy *= .96; } if (speed < .16) { this.vx += Math.cos(this.heading) * .012; this.vy += Math.sin(this.heading) * .012; }
    this.heading = Math.atan2(this.vy, this.vx); this.spineAngles[0] = this.heading;
    for (var i = this.spineAngles.length - 1; i >= 1; i--) { var delta = Math.atan2(Math.sin(this.spineAngles[i - 1] - this.spineAngles[i]), Math.cos(this.spineAngles[i - 1] - this.spineAngles[i])); this.spineAngles[i] += delta * KOI_SPINE_FOLLOW[i] * .16; var parent = this.spineAngles[i - 1], bend = Math.atan2(Math.sin(this.spineAngles[i] - parent), Math.cos(this.spineAngles[i] - parent)); this.spineAngles[i] = parent + clamp(bend, -1.4 * (KOI_SPINE_U[i] - KOI_SPINE_U[i - 1]), 1.4 * (KOI_SPINE_U[i] - KOI_SPINE_U[i - 1])); }
    this.x += this.vx * (dt * 60); this.y += this.vy * (dt * 60); var pad = 60; if (this.x < -pad) this.x = W + pad; if (this.x > W + pad) this.x = -pad; if (this.y < -pad) this.y = H + pad; if (this.y > H + pad) this.y = -pad;
  };
  Koi.prototype.draw = function (g, now, escort) {
    var s = this.size * this.depth, l = s * 1.7, w = s * .6 * this.bodyWidth;
    var swim, amplitude, tailBeat = 1;
    if (escort) {
      swim = this.phase;
      amplitude = .18 + escort.speed * .19;
      tailBeat = .72 + escort.speed * .46;
    } else {
      this.visualSpeed += (Math.hypot(this.vx, this.vy) - this.visualSpeed) * .08;
      swim = (now * .0023 + this.phase) % TAU;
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

  function drawWake(g, koi, speed) {
    var s = koi.size, weight = clamp(s * .056, .8, 1.3);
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

  function makeFish() { var count = clamp(Math.round(W * H / 42000), 24, 56); fish = []; for (var i = 0; i < count; i++) fish.push(new Koi(i)); }
  function addWave(x, y, strength) { var wave = { x: x, y: y, age: 0, strength: strength || 1, phase: rand(0, TAU), scaleX: rand(.92, 1.1), scaleY: rand(.46, .62), tilt: rand(-.16, .16) }; waves.push(wave); if (waves.length > 8) waves.shift(); return wave; }
  function drawWater(g, now) { g.clearRect(0, 0, W, H); var base = g.createRadialGradient(W * .5, H * .4, 10, W * .5, H * .45, Math.max(W, H) * .8); base.addColorStop(0, 'rgba(48, 143, 163, .22)'); base.addColorStop(.45, 'rgba(14, 81, 108, .1)'); base.addColorStop(1, 'rgba(1, 13, 27, .18)'); g.fillStyle = base; g.fillRect(0, 0, W, H); g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = mode === 'ambient' ? .12 : .23; g.strokeStyle = 'rgba(168, 239, 245, .48)'; g.lineWidth = 1; for (var i = 0; i < 11; i++) { var y = H * (.08 + i * .095) + Math.sin(now * .00022 + i * 1.7) * 12, amp = 2 + (i % 3) * 1.5; g.beginPath(); g.moveTo(-30, y); for (var x = -20; x <= W + 30; x += 46) { var yy = y + Math.sin(x * .009 + now * .00062 + i) * amp + Math.sin(x * .022 - now * .00031) * 1.2; for (var wi = 0; wi < waves.length; wi++) { var ripple = waves[wi], age = ripple.age / 1000; if (age > 2.35) continue; var dx = x - ripple.x, dy = (yy - ripple.y) * 1.65, distance = Math.sqrt(dx * dx + dy * dy), front = age * 96, band = Math.exp(-Math.abs(distance - front) / 23) * Math.pow(1 - age / 2.35, 1.7); yy += Math.sin((distance - front) * .16 + ripple.phase) * band * ripple.strength * 2.2; } g.quadraticCurveTo(x + 22, yy - amp, x + 46, yy); } g.stroke(); } g.restore(); }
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
    var dt = last && now > last ? Math.min(.035, (now - last) / 1000) : .016;
    last = now;
    drawWater(ctx, now);
    habitat.underwater(ctx, reduced ? 0 : dt, pointer);
    if (!reduced) fish.forEach(function (f) { f.update(dt, now); });
    fish.slice().sort(function (a, b) { return a.depth - b.depth; }).forEach(function (f) { f.draw(ctx, now); });
    habitat.surface(ctx, reduced ? 0 : dt);
    drawAnimals(ctx, now, dt);
    drawFood(ctx, dt);
    drawWaves(ctx, dt);
    if (opening) drawOpening(now);
    if (tow && !reduced && !tow.motion.paused) drawTow(dt);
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
  resize();
  startOpening();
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
    }
  };
})();




