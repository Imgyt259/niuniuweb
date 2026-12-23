// Shoreline sprites are painted once per season/scale, in local coordinates.
// Wildlife and precipitation share the pond's clock, without extra animation loops.
(function () {
  'use strict';
  const tau = 2 * Math.PI;
  const rand = (lo, hi) => lo + Math.random() * (hi - lo);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const colours = {
    spring: ['#256552', '#97c778', '#ffe4ea'],
    summer: ['#126051', '#6cba80', '#ffaeb8'],
    autumn: ['#63462d', '#d8a859', '#feaf55'],
    winter: ['#24475a', '#75a0a0', '#eaffff']
  };

  const seasonColours = season => Object.hasOwn(colours, season) ? colours[season] : colours.summer;

  function oval(g, x, y, a, b, fill, angle = 0) {
    g.beginPath();
    g.ellipse(x, y, a, b, angle, 0, tau);
    g.fillStyle = fill;
    g.fill();
  }

  function gradient(g, y, top, base) {
    const paint = g.createLinearGradient(0, -y, 0, y);
    paint.addColorStop(0, top);
    paint.addColorStop(1, base);
    return paint;
  }

  function stone(g, x, y, size, snow, index) {
    g.save();
    g.translate(x, y);
    g.scale(size, size * (.64 + .12 * Math.sin(index)));
    g.rotate(Math.sin(index * 8) * .38);
    oval(g, 0, .37, 1.18, .95, '#02162656');
    g.beginPath();
    g.moveTo(-.96, .1);
    g.quadraticCurveTo(-.91, -.78, -.43, -.89);
    g.quadraticCurveTo(.23, -1.05, .73, -.53);
    g.quadraticCurveTo(1.25, .01, .86, .6);
    g.quadraticCurveTo(.42, 1.19, -.42, .94);
    g.quadraticCurveTo(-1.09, .78, -.96, .1);
    g.fillStyle = gradient(g, 1, ['#81918a', '#727f7e', '#879498'][index % 3], '#1c303e');
    g.fill();
    g.clip();
    oval(g, -.27, -.43, .82, .79, '#dffde319');
    for (let i = 0; i < 36; i++) {
      oval(g, Math.sin(i * 33.3 + index), Math.cos(i * 7), .015 + i * .001, .018, i % 3 ? '#052f3940' : '#fffbd445');
    }
    if (snow) {
      g.beginPath();
      g.moveTo(-1, -.1);
      g.quadraticCurveTo(-.68, .4, -.43, .15);
      g.quadraticCurveTo(-.11, .58, .25, .21);
      g.quadraticCurveTo(.72, .36, .92, -.17);
      g.lineTo(1, -1.2);
      g.lineTo(-1, -1.2);
      g.fillStyle = gradient(g, .7, '#f6ffff', '#99c2d9');
      g.fill();
    }
    g.restore();
  }

  function reeds(g, x, y, length, palette) {
    g.save();
    g.translate(x, y);
    for (let i = 0; i < 17; i++) {
      const dx = Math.sin(i * 7.8) * length * .74;
      const h = length * (.66 + .35 * Math.cos(i * 4.1));
      const tip = Math.cos(i * 5) * 18;
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(dx * .4, -h * .24, dx * .47 + tip, -h, dx, -h);
      g.bezierCurveTo(dx * .6 + tip, -.9 * h, dx * .45, -.21 * h, 6, 0);
      g.fillStyle = gradient(g, h, i % 2 ? palette[1] : palette[0], '#06353c');
      g.fill();
    }
    g.restore();
  }

  function lily(g, x, y, r, turn, palette) {
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.scale(1, .75);
    oval(g, -1, 5, r + 2, r, '#001e2744');
    g.beginPath();
    g.arc(0, 0, r, .25, tau - .14);
    g.lineTo(-r * .1, 0);
    g.closePath();
    g.fillStyle = gradient(g, r, palette[1], palette[0]);
    g.fill();
    g.strokeStyle = '#c9f4ca5e';
    g.lineWidth = .9;
    g.stroke();
    for (let i = 1; i < 13; i++) {
      const a = i * tau / 13;
      g.beginPath();
      g.moveTo(-r * .08, 0);
      g.quadraticCurveTo(r * .5 * Math.cos(a), r * .58 * Math.sin(a), r * .91 * Math.cos(a), r * .91 * Math.sin(a));
      g.stroke();
    }
    oval(g, r * .1, -r * .46, 2.5, 2.3, '#efffe588');
    oval(g, r * .25, -r * .36, 1.2, 1, '#efffe5af');
    g.restore();
  }

  function lotus(g, x, y, palette) {
    g.save();
    g.translate(x, y);
    oval(g, 0, 4, 24, 8, '#082f3f66');
    g.scale(1, .68);
    for (let i = 0; i < 15; i++) {
      g.rotate(tau / 7.6);
      const h = i < 8 ? 23 : 16;
      g.beginPath();
      g.moveTo(0, 3);
      g.quadraticCurveTo(-12, -9, 0, -h);
      g.quadraticCurveTo(12, -9, 0, 3);
      g.fillStyle = gradient(g, 13, '#fffff5', palette[2]);
      g.fill();
      g.strokeStyle = '#cc617757';
      g.stroke();
    }
    oval(g, 0, 0, 6, 6, '#edb752');
    oval(g, 0, -1, 4, 4, '#ffe68e');
    g.restore();
  }

  // Local origin at the lower waterside corner. Mirror tiles for the opposite bank.
  const pads = [[167, 77, 32], [211, 42, 23], [235, 92, 30], [271, 64, 18], [122, 114, 22]];
  function shore(season, snow, scale, night) {
    const tile = document.createElement('canvas');
    const resolution = Math.min(2, scale * (window.devicePixelRatio || 1) * 1.2);
    tile.width = Math.ceil(314 * resolution);
    tile.height = Math.ceil(288 * resolution);
    const g = tile.getContext('2d');
    g.translate(0, 218 * resolution);
    g.scale(resolution, resolution);
    const palette = seasonColours(season);
    reeds(g, 61, -17, 164, palette);
    reeds(g, 119, 0, 88, palette);
    reeds(g, 8, -72, 135, palette);
    [[2,-104,37],[48,-49,42],[75,-10,43],[120,-16,22],[149,-6,14],
      [3,-31,53],[28,0,29],[97,-28,16],[44,-93,14],[78,-77,9]].forEach(([x,y,r], i) => stone(g,x,y,r,snow,i));
    pads.forEach(([x,y,r], i) => lily(g, x, -y, r, i * 1.86 - .52, palette));
    if (season === 'summer' || season === 'spring') {
      lotus(g, 197, -81, palette);
      if (season === 'summer') lotus(g, 138, -50, palette);
    }
    if (night) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = '#04193450';
      g.fillRect(0, -218, 314, 288);
    }
    return tile;
  }

  function turtle(g, t) {
    oval(g, -2, 6, 19, 13, '#052c3759');
    for (const side of [-1, 1]) {
      const paddle = Math.sin(t) * side;
      oval(g, 6 + 3 * paddle, side * 12, 9, 3.7, '#8eaa75', side * (.79 - paddle * .58));
      oval(g, -10 - 2 * paddle, side * 10, 7, 3.3, '#6f9266', side * (-.48 + paddle * .32));
    }
    oval(g, 16, 0, 8.5, 5.3, '#a2bc7c');
    for (const side of [-1, 1]) oval(g, 20, 3 * side, 1.1, 1.1, '#06252c');
    oval(g, 0, 0, 17, 13, '#c0bb78');
    oval(g, 0, 0, 15.6, 12, gradient(g, 12, '#729969', '#264e40'));
    g.strokeStyle = '#dcd58e99';
    for (let j = -1; j <= 1; j++) {
      g.beginPath();
      for (let i = 0; i <= 6; i++) {
        const a = tau * (i + .5) / 6;
        g.lineTo(j * 8.4 + 4.85 * Math.cos(a), 6 * Math.sin(a));
      }
      g.stroke();
    }
  }

  function shrimp(g, t) {
    g.strokeStyle = '#ffdeb2b0';
    g.lineWidth = .9;
    g.beginPath();
    for (const side of [-1,1]) {
      g.moveTo(4, 0);
      g.quadraticCurveTo(12, side * 6, 21, side * (6 + 2 * Math.sin(t)));
    }
    g.stroke();
    oval(g, 4, 0, 6, 3.6, '#e3a077');
    oval(g, 7, -2, 1, 1, '#15313d');
    oval(g, 7, 2, 1, 1, '#15313d');
    for (let j = 0; j < 5; j++) {
      g.rotate(.11 * Math.sin(t - j * .5));
      g.translate(-2.4, 0);
      oval(g, 0, 0, 1.95, 3 - j * .36, j % 2 ? '#fac69a' : '#d88966');
    }
    oval(g, -1, 0, 2, 3, '#e8b492');
  }

  function frog(g, leap, time) {
    for (const side of [-1, 1]) {
      oval(g, -6 - 6 * leap, 6 * side, 7 + 4 * leap, 3, '#588837', side * .65 * (1 - leap));
      oval(g, 4 + 4 * leap, 7 * side, 5, 1.7, '#afcb61', side * .48);
    }
    oval(g, 0, 0, 10, 6, '#74a73c');
    oval(g, -2, -1, 6, 3.4, '#568533');
    oval(g, 7, 0, 5 + Math.sin(time * 3) * .55, 7, '#aecf65');
    for (const side of [-1,1]) {
      oval(g, 9, side * 5.3, 2.9, 2.9, '#efda76');
      oval(g, 10, side * 5.3, 1.7, 1.9, '#113b34');
    }
  }

  function create(scene) {
    let w, h, scale, banks, tile, time = 0;
    const sky = scene.dataset;
    const animals = Array.from({ length: 11 }, (_, i) => ({
      turtle: i < 2, x: i === 0 ? .35 : i === 1 ? .65 : rand(.1,.9),
      y: i === 0 ? .82 : i === 1 ? .15 : rand(.16,.93),
      angle: rand(0, tau), phase: rand(0, tau), pace: rand(.78, 1.26), wait: rand(1, 5), rest: false
    }));
    const frogs = [0, 2].map(from => ({ from, to: from, wait: rand(1, 5), leap: 0 }));
    const particles = Array.from({ length: 230 }, () => ({
      x: Math.random(), y: Math.random(), offset: Math.random(), pace: rand(.75, 1.35), phase: rand(0, tau)
    }));

    function resize(width, height) {
      w = width; h = height;
      scale = clamp(Math.min(w / 880, h / 750), .46, 1.48);
      const bottom = w < 700 ? h * .615 : h;
      banks = [[0, bottom, scale, 1], [w, h, scale * .91, -1]];
      // A small bed of reeds also frames the open mobile water above the cards.
      if (w < 700) banks.push([w, h * .23, scale * .93, -1]);
      else banks.push([w, Math.min(h * .48, 400), scale * .76, -1]);
      tile = shore(sky.season, sky.season === 'winter' || sky.weather === 'snow', scale, sky.period === 'night');
    }

    function wildlife(g, dt, pointer) {
      const count = w < 700 ? 7 : animals.length;
      for (let i = 0; i < count; i++) {
        const a = animals[i], x = a.x * w, y = a.y * h;
        const scared = pointer.active && Math.hypot(x - pointer.x, y - pointer.y) < 68 * scale;
        a.wait -= dt;
        if (a.wait <= 0) {
          a.rest = !a.rest;
          a.wait = a.rest ? rand(.8, 3) : rand(2, 6);
          a.turn = a.angle + rand(-1.6, 1.6);
        }
        if (scared) {
          a.turn = Math.atan2(y - pointer.y, x - pointer.x);
          a.rest = false;
          a.wait = 1;
        }
        if (a.x < .09 || a.y < .12 || a.x > .91 || a.y > .92) {
          a.turn = Math.atan2(h * .5 - y, w * .5 - x);
        }
        const delta = (a.turn ?? a.angle) - a.angle;
        const rate = dt * (a.turtle ? 1.05 : 6);
        a.angle += clamp(Math.atan2(Math.sin(delta), Math.cos(delta)), -rate, rate);
        const pulse = a.rest ? .14 : scared ? 2.6 : 1;
        a.phase += (a.turtle ? 3.1 : 6.8) * a.pace * dt * pulse;
        const speed = a.turtle ? 14 + 6 * Math.cos(2 * a.phase) : 6 + 37 * Math.pow(Math.max(0, Math.sin(a.phase)), 4);
        const step = speed * scale * dt * pulse;
        a.x = clamp(a.x + Math.cos(a.angle) * step / w, .025, .975);
        a.y = clamp(a.y + Math.sin(a.angle) * step / h, .045, .975);
        g.save();
        g.translate(x, y);
        g.rotate(a.angle);
        const size = (a.turtle ? Math.max(.72, scale) : Math.max(.64, scale)) * a.pace;
        g.scale(size, size);
        g.globalAlpha = a.turtle ? .95 : .8;
        if (a.turtle) turtle(g, a.phase);
        else shrimp(g, a.phase);
        g.restore();
      }
    }

    function drawBank(g, bank, i, dt) {
      const [x, y, s, side] = bank;
      g.save();
      g.translate(x, y);
      g.scale(s * side, s);
      g.drawImage(tile, 0, -218, 314, 288);
      const f = frogs[i];
      if (f && sky.season !== 'winter') {
        f.wait -= dt;
        if (f.wait <= 0) {
          if (f.from === f.to) f.to = (f.from + (Math.random() > .5 ? 1 : 2)) % pads.length;
          f.leap = Math.min(1, f.leap + dt / .56);
          if (f.leap === 1) {
            f.from = f.to; f.wait = rand(3.2, 8); f.leap = 0;
          }
        }
        const [u,v] = pads[f.from], [a,b] = pads[f.to], jump = Math.sin(f.leap * Math.PI);
        g.translate(u + (a - u) * f.leap, -v + (v - b) * f.leap);
        oval(g, 0, 4, 12, 6, '#03293966');
        g.translate(0, -jump * 28);
        if (a !== u) f.angle = Math.atan2(v - b, a - u);
        g.rotate(f.angle ?? -.76);
        frog(g, jump, time + i);
      }
      g.restore();
    }

    function precipitation(g, p) {
      if (sky.weather === 'rain') {
        const t = (time * p.pace + p.offset) % 1;
        const x = w * p.x, y = h * p.y;
        if (t < .31) {
          const drop = (.31 - t) * 490;
          g.strokeStyle = '#dcf8ff6e';
          g.beginPath();
          g.moveTo(x + drop * .2, y - drop);
          g.lineTo(x + drop * .2 + 4, y - drop - 20);
          g.stroke();
        } else {
          const u = (t - .31) / .69;
          const radius = (1 + u * 20) * p.pace;
          g.globalAlpha = .78 * (1 - u);
          g.strokeStyle = '#d2f7ff';
          g.beginPath();
          g.ellipse(x, y, radius, radius * .43, 0, 0, tau);
          if (u > .25) {
            g.moveTo(x + radius * .54, y);
            g.ellipse(x, y, radius * .54, radius * .24, 0, 0, 4.8);
          }
          g.stroke();
          if (u < .18) oval(g, x, y - Math.sin(u * 17) * 5, 1.25, 2, '#fff');
          g.globalAlpha = 1;
        }
      } else if (sky.weather === 'snow') {
        const x = p.x * w + Math.sin(p.phase + time * p.pace) * 19;
        const y = (p.y * h + time * p.pace * 33) % h;
        oval(g, x, y, 2 * p.pace, 2 * p.pace, '#f4fcffda');
      }
    }

    function surface(g, dt) {
      banks.forEach((bank, i) => drawBank(g, bank, i, dt));
      const wet = sky.weather === 'rain' || sky.weather === 'snow';
      const night = sky.period === 'night';
      const count = wet ? clamp(w * h / 7900, 62, particles.length) : clamp(w * h / 41500, 12, 54);
      g.save();
      for (let i = 0; i < count; i++) {
        const p = particles[i];
        if (wet) {
          precipitation(g, p);
          continue;
        }
        const angle = time * p.pace + p.phase;
        const x = (p.x * w + time * 8 * p.pace) % w;
        const y = p.y * h + 10 * Math.sin(angle * .56);
        if (night && sky.season !== 'winter') {
          g.globalAlpha = .55 + .4 * Math.sin(angle * 2);
          const u = x + 23 * Math.cos(angle * .4);
          oval(g, u, y, 7, 7, '#e9fa7f28');
          oval(g, u, y, 2, 2, '#fff8a8');
        } else if (sky.season === 'spring' || sky.season === 'autumn') {
          const size = sky.season === 'spring' ? 4 : 7;
          g.globalAlpha = .76;
          oval(g, x, y, size, size * .44, seasonColours(sky.season)[2], angle * .35);
          oval(g, x, y, size * .72, .55, '#fff8d9', angle * .35);
        } else {
          g.globalAlpha = .3 + .25 * Math.sin(angle);
          oval(g, x, y, 5 * p.pace, .86, '#edffff');
        }
      }
      g.restore();
    }

    return {
      resize,
      underwater(g, dt, pointer) {
        time += dt;
        wildlife(g, dt, pointer);
      },
      surface
    };
  }
  window.LyHabitat = { create };
})();
