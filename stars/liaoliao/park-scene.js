/* 知了游乐园 · 湖畔风景与大厅互动 */
(() => {
  'use strict';
  const repeat = (n, draw) => Array.from({length:n}, (_, i) => draw(i)).join('');
  const sky = () => `
    <svg class="fair-stars" aria-hidden="true" viewBox="0 0 1400 620" preserveAspectRatio="xMidYMid slice">
      <defs>
        <path id="fair-star" d="M0-10Q1-1 7 0Q1 1 0 10Q-1 1-7 0Q-1-1 0-10" fill="#ffeebc"/>
        <radialGradient id="fair-aura"><stop stop-color="#fff4b2" stop-opacity=".85"/><stop offset="1" stop-color="#ffe9b0" stop-opacity="0"/></radialGradient>
      </defs>
      ${repeat(184, i => `<circle cx="${i*377%1399}" cy="${(i*i*103+13)%573}" r="${i%4*.4+.45}" fill="#fff8dd" opacity="${.34+i%6*.11}"/>`)}
      ${repeat(17,i=>`<g transform="translate(${(i*511+174)%1400} ${(i*i*191+112)%454}) scale(${.5+i%4*.22})"><circle r="19" fill="url(#fair-aura)" opacity=".35"/><use href="#fair-star"/></g>`)}
    </svg>
    <div class="fair-comet"></div>
    <svg class="fair-orb" viewBox="0 0 110 110" aria-hidden="true">
      <path class="fair-moon" fill="#ffe7a7" d="M61 14a43 43 0 1 0 36 56A38 38 0 0 1 61 14Z"/>
      <path class="fair-moon" fill="#fff4ce" d="M76 17q1 14 11 15-10 1-11 15-1-14-11-15 10-1 11-15m18 28 2 6 5 2-5 1-2 6-2-6-5-1 5-2Z"/>
      <circle class="fair-sun" cx="55" cy="55" r="44" fill="#ffecad"/>
    </svg>
    <svg class="fair-clouds" aria-hidden="true" viewBox="0 0 1400 520" preserveAspectRatio="none">
      <defs>
        <linearGradient id="fair-cloud" x2="0" y2="1"><stop stop-color="var(--cloud)"/><stop offset="1" stop-color="var(--cloud)" stop-opacity=".06"/></linearGradient>
        <path id="fair-puff" d="M0 71q12-14 42-12 15-26 51-18C111-14 179-9 191 29q31-12 50 15 29-6 43 15 37 1 56 12Z" fill="url(#fair-cloud)"/>
      </defs>
      <use href="#fair-puff" transform="translate(-120 135) scale(1.55)"/>
      <use href="#fair-puff" transform="translate(410 57) scale(.57)"/>
      <use href="#fair-puff" transform="translate(1050 106) scale(1.6)"/>
      <use href="#fair-puff" transform="translate(192 309) scale(1.75)"/>
      <use href="#fair-puff" transform="translate(745 273) scale(2.5)"/>
    </svg>
    <svg class="fair-balloon" viewBox="0 0 90 124" aria-hidden="true">
      <g stroke="#6c454a" fill="none"><path d="m30 82 8 26h14l8-26m-20 2 3 21m7-21-3 21"/></g>
      <path fill="#cf604a" d="M45 2a42 42 0 0 1 42 42q0 21-31 50H34Q3 65 3 44A42 42 0 0 1 45 2"/>
      <path fill="#ffddb0" d="M45 2C10 3 17 72 36 94h6C32 41 34 18 45 2c11 16 13 39 3 92h6C73 72 80 3 45 2"/>
      <path fill="#865042" d="M35 104h20l-3 15H38Z"/><path d="M35 107h20" stroke="#f2b854" stroke-width="3"/>
    </svg>
    <svg class="fair-birds" viewBox="0 0 160 85" aria-hidden="true" fill="none" stroke="#78394a" stroke-width="2.2" stroke-linecap="round">
      <path d="M2 27q17-4 23 6 3-12 20-15M57 53q10-2 16 5 2-9 14-11M85 14q13-1 18 7 4-9 15-12M124 38q8-2 12 4 4-7 11-7"/>
    </svg>`;

  function garland(side, prizes) {
    const slots = 21;
    const lamps = new Map(prizes.map((id, i) => [Math.floor((i + 0.5) * slots / prizes.length), id]));
    const flags = ['#ee9869','#f6ce79','#77b8b0','#efa3a2'];
    return `<svg class="fair-strand fair-${side}" viewBox="0 0 560 142" aria-hidden="true">
      <path d="M-10 5Q265 179 560-10" stroke="#502e3a" stroke-width="3" fill="none"/>
      <path d="M-10 5Q265 179 560-10" stroke="#ffd593" stroke-width="1" fill="none"/>
      ${repeat(slots,i=>{
        const t=(i+1)/(slots+1), x=-10+550*t+20*t*t, y=5+348*t-363*t*t;
        const angle=Math.atan2(348-726*t,550+40*t)*180/Math.PI;
        return `<g transform="translate(${x} ${y})">
          ${lamps.has(i) ? `<g class="fair-prize" data-lamp="${lamps.get(i)}">
            <path d="M0 0V20" stroke="#facc87" stroke-width="2"/>
            <path d="m0 15 5 11 13 2-10 9 3 13-11-6-11 6 3-13-10-9 13-2Z" stroke="#ffd18a" stroke-width="2"/>
          </g>` : i%2 ? `<g transform="rotate(${angle})"><path class="fair-flag" style="animation-delay:-${i*.29}s" fill="${flags[(i>>1)%4]}" d="M-14 0H14L4 31Z"/></g>`:
            `<path d="M0 0v10" stroke="#7e5140" stroke-width="3"/><circle class="fair-bulb" cy="14" r="5" fill="#ffe498"/>`}
        </g>`;
      })}
    </svg>`;
  }

  function skyline() {
    return `<svg class="fair-distance" viewBox="0 0 1440 300" preserveAspectRatio="none" aria-hidden="true">
      <path fill="var(--far)" d="M0 92Q110 59 254 177T661 151Q859 10 1163 168Q1336 147 1440 74V300H0"/>
      <path fill="var(--hill)" d="M0 110Q149 220 324 176T681 237Q912 110 1108 152T1440 177V300H0"/>
      <path fill="var(--bank)" d="M0 211Q231 191 407 240T774 233Q1105 185 1333 224L1440 180V300H0"/>
      <g fill="var(--bank)">
        ${repeat(85,i=>`<path transform="translate(${17*i} 255) scale(${.65+i*41%11*.095})" d="M0 0h-17l10-21h-6l10-17h-5L0-65l10 27H5l10 17H8L20 0Z"/>`)}
      </g>
      <g fill="none" stroke="var(--rail)">
        ${repeat(19,i=>`<path d="M${i*26} 273v-${42+Math.round(93*Math.pow(Math.cos((i-3)*.28),2))}" stroke-width="3"/>`)}
        <path d="M-50 218 C-3 217 3 129 78 129 S160 226 224 226 S313 128 365 128 S450 230 518 230" stroke-width="11"/>
        <path d="M-50 218 C-3 217 3 129 78 129 S160 226 224 226 S313 128 365 128 S450 230 518 230" stroke-width="3" stroke-dasharray="2 7" stroke="#ffd08e"/>
      </g>
      <g fill="var(--roof)" stroke="var(--rail)" stroke-width="2">
        ${repeat(32,i=>`<g transform="translate(${i*46-15} ${237-(i*17%33)})">
          <path d="M0 0h48v72H0Z"/><path d="M-4 0l28-24L52 0Z" fill="var(--rail)"/>
          <path d="M8 12h32m-32 14h32" stroke="#ffc978" stroke-width="7" stroke-dasharray="5 6" opacity="${.4+(i%4)*.19}"/>
        </g>`)}
      </g>
      <path d="M0 270H1440V300H0Z" fill="var(--bank)"/>
      <path d="M0 271H1440" stroke="#ffe291" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 14"/>
    </svg>
    <svg class="fair-castle" viewBox="0 0 242 240" aria-hidden="true">
      <defs>
        <g id="fair-tower">
          <path fill="var(--tower)" d="M-21 0v-113h42V0"/>
          <path fill="var(--roof)" d="M5 0v-113h16V0M-27-109Q-8-143 0-192q9 52 27 83Z"/>
          <path stroke="#f8b37e" stroke-width="2" d="M0-184v-31M-25-110h50M-22-96h44"/>
          <path class="fair-flag" d="M0-214l24 6-24 6Z" fill="#e7855d"/>
          <path fill="#ffcf81" d="M-12-68v-12q4-12 8 0v12zm14 0v-12q4-12 8 0v12z"/>
        </g>
      </defs>
      <use href="#fair-tower" transform="translate(117 219)"/><use href="#fair-tower" transform="translate(78 222) scale(.66)"/>
      <use href="#fair-tower" transform="translate(158 220) scale(.77)"/>
      <path d="M33 226v-80h165v80" fill="var(--tower)"/>
      <path d="M27 146l86-37 98 37Z" fill="var(--roof)" stroke="#ebaf70"/>
      <use href="#fair-tower" transform="translate(30 226) scale(.56)"/><use href="#fair-tower" transform="translate(200 226) scale(.49)"/>
      <path d="M94 226v-34q21-47 42 0v34Z" fill="#ffc777"/>
      <circle cx="115" cy="147" r="12" fill="#fff3b6" stroke="var(--roof)" stroke-width="3"/>
      <path d="M115 139v8l5 4" fill="none" stroke="#996452" stroke-width="2"/>
    </svg>`;
  }

  function carousel() {
    return `<button class="fair-carousel" type="button" aria-label="转动旋转木马" title="转动旋转木马">
      <svg viewBox="0 0 260 214" aria-hidden="true">
        <defs>
          <g id="fair-pony" stroke-linejoin="round">
            <path d="M0-89V16" stroke="#fec980" stroke-width="3"/>
            <path fill="#ffeed4" stroke="#643346" stroke-width="1.5" d="M-22-31q-14-5-13 14l9-8-10 17 18-9-7 19 5 1 12-15 17 1L24 1l4-3-8-15 8 2 7-7-3-3-6 4-9-4 5-13 9 4 4-4-11-12-1-6-5 5Q7-51 3-33Z"/>
            <path d="M20-51Q3-52-2-30l9-5 6-12Z" fill="#ed985b"/>
            <path fill="#bc5146" stroke="#f4ac56" d="M-12-31h17l-3 10h-11Z"/>
            <circle cx="24" cy="-43" r="1.5" fill="#322338"/>
          </g>
        </defs>
        <ellipse cx="130" cy="184" rx="119" ry="21" fill="#542d42"/>
        <path d="M19 179h222v14q-111 33-222 0Z" fill="#b74e46" stroke="#ffcc70" stroke-width="4"/>
        <ellipse cx="130" cy="179" rx="111" ry="14" fill="#f8ad66"/>
        <path d="M106 71h48v103h-48Z" fill="#8f3f44"/>
        <path stroke="#ffdb98" stroke-width="5" stroke-dasharray="4 12" d="M112 124h35" transform="translate(0 -123) scale(1 2)"/>
        ${repeat(5,i=>`<g transform="translate(130 166)"><g class="fair-runner" style="--phase:-${i*1.2}s"><use href="#fair-pony"/></g></g>`)}
        <path d="M130 33V2l38 8-38 9" fill="#e66655" stroke="#ffda95" stroke-width="2"/>
        <path fill="#cd5847" d="M7 76Q82 58 130 23q47 36 123 53v15H7Z"/>
        <path fill="#ffdfa1" d="M130 23Q65 70 47 76h40ZM130 23l-13 53h30ZM130 23l43 53h40Q195 70 130 23Z"/>
        <path fill="#713449" stroke="#ffcb73" stroke-width="3" d="M7 76h246v15Q232 112 212 91Q191 112 171 91Q150 112 130 91Q109 112 89 91Q68 112 48 91Q28 112 7 91Z"/>
        <path class="fair-bulb" d="M14 84h236" stroke="#fff2b8" stroke-width="6" stroke-linecap="round" stroke-dasharray="1 14"/>
      </svg>
    </button>`;
  }

  function shore() {
    return `<div class="fair-water">
      <svg viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true">
        ${repeat(104,i=>`<path d="M${i*157%1439} ${3+i*i*53%117}h${9+i*31%54}" stroke="${i%2?'#ffd28c':'#ffece2'}" stroke-width="${1+i%3}" opacity="${.09+i%6*.05}"/>`)}
      </svg>
    </div>
    <svg class="fair-shore" viewBox="0 0 1440 122" preserveAspectRatio="none" aria-hidden="true">
      <path fill="var(--bank)" d="M0 21Q160 20 310 76Q400 75 530 122H0ZM1440 36q-172 10-370 86h370Z"/>
      ${repeat(120,i=>`<path transform="translate(${i%2?1440-i*3:i*3} ${45+i*.63}) scale(${(.4+(i*i*7+i*5)%19*.067)*Math.min(1,(121-i)/25)})" fill="var(--grass)" d="M0 0q-2-30-11-41L4-18Q8-36 19-42Q9-27 7 0Z"/>`)}
    </svg>
    <svg class="fair-bunnies" viewBox="0 0 184 114" aria-hidden="true">
      <defs>
        <g id="fair-bun" stroke="#6d414b" stroke-width="2">
          <path d="M-23 0q-7-16 8-32h30Q32-11 21 0Z" fill="#f9dfc6"/>
          <path d="M-18-61C-40-101-18-112-8-65h11c-1-53 25-47 15 4 26 20 3 43-19 40s-39-22-17-40Z" fill="#fff2da"/>
          <path d="M-16-68l-7-18m33 18 3-22" stroke="#f2aaa4" stroke-linecap="round" stroke-width="4"/>
          <path stroke="#513135" stroke-linecap="round" stroke-width="4" d="M-10-46v2m26-2v2"/>
          <path d="M1-40q3 5 6 0" fill="none"/>
          <path d="M-16-23q14 6 31 2l-1 7q-18 4-32-2Z" fill="#d65e53"/>
          <circle cx="-22" cy="-7" r="8" fill="#fff0db"/>
        </g>
      </defs>
      <use href="#fair-bun" transform="translate(38 101) scale(.74)"/>
      <use href="#fair-bun" transform="translate(91 104)"/>
      <use href="#fair-bun" transform="translate(147 107) scale(-.61 .61)"/>
      <g stroke="#443143" stroke-width="2.5" fill="none">
        <circle cx="81" cy="59" r="11"/><circle cx="107" cy="59" r="10"/>
        <path d="M92 59q2-3 5 0M70 57h-6"/>
      </g>
    </svg>
    ${repeat(25,i=>`<i class="fair-fly" style="left:${i*41%100}%;bottom:${2+i*7%19}%;animation-delay:-${i*.47}s"></i>`)}`;
  }

  function render(medalIds) {
    const split = Math.ceil(medalIds.length / 2);
    return `<div class="fair-land">
      <div class="fair-heavens" aria-hidden="true">${sky()}</div>
      <div class="fair-town" aria-hidden="true">${skyline()}</div>
      ${shore()}${carousel()}
      ${garland('left', medalIds.slice(0, split))}${garland('right', medalIds.slice(split))}
      <canvas class="fair-fireworks" aria-hidden="true"></canvas>
    </div>`;
  }

  function setup(lobby) {
    const land = lobby.querySelector('.fair-land');
    const merry = land.querySelector('.fair-carousel');
    const canvas = land.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const replay = lobby.querySelector('.fair-replay');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const particles = [];
    const timers = new Set();
    const colors = ['#fff6ae','#ffc197','#91edff','#ff98b0','#bdfbc5','#dec1ff'];
    let frame = 0, last = 0, turn, finale = false;

    function draw(now) {
      const dt = Math.min((now-last)/1000, .05);
      last = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = particles.length-1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        ctx.globalAlpha = Math.min(1,p.life*1.8);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        if (!reduced.matches) {
          p.x += p.dx*dt;
          p.y += p.dy*dt;
          p.dx *= Math.exp(-1.25*dt);
          p.dy = p.dy*Math.exp(-1.25*dt) + 92*dt;
        }
        ctx.lineTo(p.x + p.dx*.039, p.y + p.dy*.039);
        ctx.stroke();
      }
      ctx.restore();
      frame = particles.length ? requestAnimationFrame(draw) : 0;
    }

    function burst(x, y) {
      if (!ctx || lobby.hidden || document.hidden) return;
      const w = land.clientWidth, h = land.clientHeight;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        particles.length = 0;
      }
      const hue = colors[Math.floor(Math.random()*colors.length)];
      const scale = Math.min(1, w/640);
      const count = reduced.matches ? 18 : 66;
      for (let i=0; i<count; i++) {
        const angle = i*2*Math.PI/count;
        const speed = (i%3 ? 210 : 105)*scale*(1+Math.random()*.5);
        const dx = Math.cos(angle)*speed, dy = Math.sin(angle)*speed;
        const offset = reduced.matches ? .26 : .01;
        particles.push({x:x+dx*offset,y:y+dy*offset,dx,dy,size:1.5+Math.random()*1.6,
          color:i%3 ? hue : '#fff9ce',life:reduced.matches ? .6 : .85+Math.random()*.7});
      }
      if (particles.length>800) particles.splice(0, particles.length-800);
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    }

    function stop() {
      clearTimeout(turn);
      merry.classList.remove('turning');
      timers.forEach(clearTimeout);
      timers.clear();
      cancelAnimationFrame(frame);
      frame = 0;
      particles.length = 0;
      ctx?.clearRect(0,0,canvas.width,canvas.height);
    }

    function show() {
      if (timers.size || lobby.hidden || document.hidden) return;
      const points = [[.42,.24],[.13,.3],[.84,.17],[.54,.34],[.25,.19],[.75,.35],[.36,.14],[.87,.31],[.1,.15]];
      points.slice(0,reduced.matches ? 3 : points.length).forEach(([x,y], i) => {
        const id = setTimeout(() => {
          timers.delete(id);
          burst(land.clientWidth*x,land.clientHeight*y);
        },reduced.matches ? 0 : 425*i);
        timers.add(id);
      });
    }

    function activate() {
      if (lobby.hidden || document.hidden) { stop(); return; }
      if (finale) { finale = false; show(); }
    }

    function light(unlocked) {
      const lamps = [...land.querySelectorAll('[data-lamp]')];
      const full = lamps.every(el => unlocked.has(el.dataset.lamp));
      lamps.forEach(el => el.classList.toggle('lit',unlocked.has(el.dataset.lamp)));
      if (full && replay.hidden) finale = true;
      replay.hidden = !full;
      activate();
    }

    function drift(e) {
      if (reduced.matches || e.pointerType !== 'mouse') return;
      const box = land.getBoundingClientRect();
      land.style.setProperty('--fair-x', ((e.clientX-box.left)/box.width-.5)*16+'px');
      land.style.setProperty('--fair-y', ((e.clientY-box.top)/box.height-.5)*8+'px');
    }
    lobby.addEventListener('pointermove', drift);
    lobby.addEventListener('pointerleave', () => {
      land.style.removeProperty('--fair-x');
      land.style.removeProperty('--fair-y');
    });
    lobby.addEventListener('click', e => {
      if (e.target.closest('a,button,.lg-badges-bar,.lg-tabs')) return;
      const box = land.getBoundingClientRect();
      if (e.clientY <= box.bottom) burst(e.clientX-box.left,e.clientY-box.top);
    });
    merry.addEventListener('click', () => {
      clearTimeout(turn);
      merry.classList.add('turning');
      turn = setTimeout(() => merry.classList.remove('turning'), 6000);
    });
    replay.addEventListener('click', show);
    document.addEventListener('visibilitychange', activate);
    return { light, activate, destroy() {
      document.removeEventListener('visibilitychange', activate);
      stop();
    }};
  }
  window.LiaoliaoPark = { render, setup };
})();
