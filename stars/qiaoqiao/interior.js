(() => {
  'use strict';

  // 背景和摆件共用 900 × 500 的坐标系。每次只在主场景定义一份渐变，缩略图复用。
  const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
  const star = (x, y, s, color = '#ffe2a3') =>
    `<path transform="translate(${x} ${y}) scale(${s})" fill="${color}" stroke="none" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10"/>`;
  const glow = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#denLight)" stroke="none"/>`;
  const grad = (name, a, b) =>
    `<linearGradient id="den${name}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const legs = (x, y, w) => `<path fill="#78443e" d="M${x} ${y}l3 18h12l3-18m${w - 18} 0 3 18h12l3-18"/>`;
  function landscape() {
    const city = repeat(16, (i) => {
      const h = 28 + ((i * 73) % 53);
      return `<g transform="translate(${308 + i * 18} ${277 - h})"><path fill="var(--city)" d="M0 0h19v${h}H0Z"/><path d="M7 0v-7h4v7" fill="var(--city)"/>${repeat(6, (k) => `<rect x="${4 + (k % 2) * 7}" y="${4 + Math.floor(k / 2) * 10}" width="3" height="5" fill="${(i + k) % 3 ? '#ffd980' : '#a9d5ff'}" opacity="${(k * i + 1) % 4 ? '.8' : '.17'}"/>`)}</g>`;
    });
    const lights = repeat(
      2,
      (i) =>
        `<g transform="${i ? 'translate(900 0) scale(-1 1)' : ''}"><path d="M-4 35Q135 128 311 9" stroke="#563551" stroke-width="3" fill="none"/>${repeat(
          10,
          (k) => {
            const t = (k + 0.15) / 10,
              x = -4 + 278 * t + 37 * t * t,
              y = 35 + 186 * t - 212 * t * t;
            return `<g transform="translate(${x} ${y})"><path d="M0 0v9" stroke="#704253" stroke-width="3"/>${glow(0, 11, 27)}<circle cy="11" r="5" fill="#fff5bd"/>${k % 3 === 1 ? `<path d="M0 14v17" stroke="#ffcc80"/>${star(0, 34, 1.2, '#ffec99')}` : ''}</g>`;
          },
        )}</g>`,
    );
    return `<svg class="den-back" viewBox="0 0 900 500" aria-hidden="true">
      <defs>
        ${grad('Wall', 'var(--wall)', 'var(--base)')}${grad('Wood', '#a16355', '#713946')}${grad('Floor', '#945153', '#e7a164')}${grad('Sky', 'var(--sky)', 'var(--horizon)')}${grad('Sofa', 'var(--seat)', 'var(--fabric)')}${grad('Gold', '#ffefb0', '#ed9443')}${grad('Rug', '#344573', '#595990')}${grad('Drape', 'var(--fabric)', 'var(--seat)')}
        <radialGradient id="denLight"><stop stop-color="#fff7bc" stop-opacity=".88"/><stop offset=".34" stop-color="#ffcf71" stop-opacity=".4"/><stop offset="1" stop-color="#ffb362" stop-opacity="0"/></radialGradient>
        <radialGradient id="denShade"><stop offset=".48" stop-color="#351d44" stop-opacity="0"/><stop offset="1" stop-color="#251934" stop-opacity=".3"/></radialGradient>
        <pattern id="denPrint" width="60" height="76" patternUnits="userSpaceOnUse"><path stroke="#fff3d9" opacity=".06" d="M0 0V76M3 0V76"/><circle cx="16" cy="18" r="1.75" fill="#ffe9b9" opacity=".28"/>${star(44, 56, 0.55, '#ffe7b257')}</pattern>
        <clipPath id="denArch"><path d="M309 269V148A141 126 0 0 1 591 148V269Z"/></clipPath>
      </defs>
      <path fill="url(#denWall)" d="M0 0H900V350H0Z"/><path fill="url(#denPrint)" d="M0 0H900V300H0Z"/>
      <path fill="url(#denWood)" d="M0 263H900V350H0Z"/>
      ${repeat(15, (i) => `<rect x="${5 + i * 60}" y="277" width="51" height="53" rx="4" fill="#653740" stroke="#c7835e" stroke-width="2"/><path d="M${11 + i * 60} 324v-40h38" stroke="#482835" stroke-width="3" fill="none"/>`)}
      <path d="M0 266H900M0 338H900" stroke="#612e38" stroke-width="16"/><path d="M0 262H900M0 334H900M0 342H900" stroke="#df985f" stroke-width="5"/>
      <rect y="345" width="900" height="155" fill="url(#denFloor)"/>
      ${[346, 368, 398, 440, 499].map((y, i) => `<path d="M0 ${y}H900" stroke="#703241" stroke-width="3"/><path d="M0 ${y + 2}H900" stroke="#ffc485" opacity=".6" stroke-width="2"/>${repeat(5, (j) => `<path d="M${j * 210 + (i % 2 ? 14 : 108)} ${y}l${(j - 2) * (5 + i * 3)} ${[22, 30, 42, 59, 0][i]}" stroke="#8a4442" stroke-width="2"/>`)}`).join('')}
      ${repeat(84, (i) => `<path d="M${(i * 113) % 900} ${350 + ((i * 43) % 150)} q24 -2 ${30 + (i % 8) * 8} 0" stroke="${i % 2 ? '#642d3a' : '#ffe4a2'}" opacity=".18" stroke-linecap="round" stroke-width="${1 + (i % 3)}" fill="none"/>`)}
      <rect width="900" height="500" fill="url(#denShade)"/>
      <path d="M300 273V148A150 135 0 0 1 600 148V273Z" fill="#ffcb83" stroke="#69364a" stroke-width="9"/>
      <g clip-path="url(#denArch)">
        <rect x="306" y="16" width="290" height="258" fill="url(#denSky)"/>
        <g class="den-stars">${repeat(37, (i) => star(312 + ((i * 43) % 281), 40 + ((i * 61) % 147), i % 4 ? 0.29 : 0.73, '#fff9d8'))}</g>
        ${glow(499, 94, 77)}<circle cx="499" cy="94" r="28" fill="#fff4c3"/>
        <path class="den-moon" fill="#48508e" d="M501 63a27 27 0 0 0 25 42A32 32 0 0 0 501 63"/>
        <g fill="#ffdfd9" opacity=".59"><path d="M313 148q5-19 32-17 9-22 35-16 13 3 18 17 19-1 21 10 14-1 22 6Z"/><path d="M478 181q9-12 25-11 19-23 46-10 7 3 10 9 33-5 45 12Z"/></g>
        <path fill="#606198" opacity=".54" d="M303 170q51-30 94 19 41 39 106 2 41-25 102-5v87H310Z"/>
        ${city}
        <path d="M309 154H591M450 16V270" stroke="#754254" stroke-width="9"/><path d="M310 151H590M447 15V270" stroke="#ffc67d" stroke-width="3"/>
        <path d="M385 29l-90 159v42L428 23M474 45l-134 235h17L490 45" fill="#fff" opacity=".07"/>
      </g>
      ${repeat(
        2,
        (
          i,
        ) => `<g transform="${i ? 'translate(900 0) scale(-1 1)' : ''}" stroke="#60334b" stroke-width="3" stroke-linejoin="round">
        <path fill="url(#denDrape)" d="M263 0H382Q359 111 307 157Q334 190 327 281Q304 298 289 285Q273 299 254 286Z"/>
        <path d="M283 4Q273 92 296 157Q274 220 277 280M332 4Q328 105 302 155Q313 216 308 277" fill="none" stroke="#592a4d" opacity=".38" stroke-width="9"/>
        <path d="M375 0Q350 108 304 154Q330 220 320 275" stroke="#ffe098" fill="none" stroke-width="4"/>
        <path d="M265 142q20 10 47 5l-5 13q-23 6-42-4Z" fill="#ffce76"/>
        <path d="M275 155l-6 25" stroke="#ffd380"/>${star(268, 181, 1.5)}</g>`,
      )}
      <rect x="261" y="265" width="378" height="15" rx="6" fill="#b96846" stroke="#572938" stroke-width="4"/><path d="M268 269H632" stroke="#ffca78" stroke-width="5"/>
      ${lights}
      <path d="M375 280L220 500H670L555 280Z" fill="#ffdfaf" opacity=".07"/>
    </svg>`;
  }

  const paw = `<path fill="#ffdf9d" stroke="none" d="M-18 4Q-2-25 16 1Q32 22 8 17Q0 12-9 17Q-30 21-18 4"/><g fill="#ffdf9d" stroke="none"><ellipse cx="-22" cy="-10" rx="6" ry="8"/><ellipse cx="-9" cy="-21" rx="6" ry="8"/><ellipse cx="9" cy="-21" rx="6" ry="8"/><ellipse cx="22" cy="-10" rx="6" ry="8"/></g>`;
  // 名称、尺寸、初始位置、纵向活动范围、虎粮、插画
  const catalog = {
    sofa: [
      '云朵沙发',
      270,
      145,
      [207, 386],
      350,
      490,
      0,
      `
      ${legs(29, 124, 212)}
      <rect x="13" y="7" width="244" height="116" rx="34" fill="url(#denSofa)"/>
      <path d="M27 43Q26 21 53 19H216Q243 20 243 44M135 22V80" stroke="#ffdead" stroke-width="3" opacity=".57" fill="none"/>
      ${repeat(3, (i) => `<circle cx="${70 + 65 * i}" cy="51" r="4" fill="#b97468"/>`)}
      <rect x="14" y="90" width="242" height="42" rx="13" fill="var(--fabric)"/>
      <rect x="28" y="78" width="214" height="30" rx="13" fill="var(--seat)"/>
      <path d="M135 81v25" fill="none"/>
      <g transform="translate(66 64) rotate(-14)"><rect x="-28" y="-28" width="56" height="56" rx="10" fill="#ffdb98"/><path fill="#f48b68" stroke="none" d="M0-8C-11-26-35-5 0 15C35-5 11-26 0-8"/></g>
      <g transform="translate(202 61) rotate(12)"><rect x="-26" y="-26" width="52" height="52" rx="9" fill="#626796"/><g transform="scale(.65)">${paw}</g></g>
      ${repeat(2, (i) => `<rect x="${3 + 222 * i}" y="61" width="42" height="69" rx="20" fill="url(#denSofa)"/><path d="M${12 + 222 * i} 80q2-12 15-11" fill="none" stroke="#fff2cd"/>`)}
      <path stroke="#ffcd91" stroke-width="3" d="M45 120h180"/>`,
    ],
    rug: [
      '星河地毯',
      420,
      112,
      [445, 461],
      413,
      493,
      0,
      `
      <ellipse cx="210" cy="56" rx="207" ry="53" fill="url(#denRug)" stroke="#743f46" stroke-width="5"/>
      <ellipse cx="210" cy="55" rx="198" ry="47" fill="none" stroke="#ffcf92" stroke-width="3"/>
      <ellipse cx="210" cy="55" rx="183" ry="41" fill="none" stroke="#ddac85" stroke-dasharray="5 6" stroke-width="1.5"/>
      <g transform="translate(210 58) scale(1.8 .9)" opacity=".6">${paw}</g>
      ${repeat(12, (i) => star(210 + (i < 6 ? -1 : 1) * (69 + (i % 6) * 16), 54 + Math.sin(i * 4) * 16, i % 3 ? 0.57 : 1.2))}`,
    ],
    lamp: [
      '晚安灯',
      94,
      215,
      [59, 363],
      346,
      490,
      0,
      `
      <ellipse cx="47" cy="204" rx="41" ry="8" fill="#a65542"/>
      <path fill="url(#denGold)" d="M42 60h10v123l19 17H23l19-17Z"/>
      <path d="M70 62v43" stroke="#ffcc75"/><circle cx="70" cy="105" r="5" fill="#ffc761"/>
      <circle cx="47" cy="10" r="7" fill="#ffcf75"/>
      <path d="M20 13h54l17 61Q47 86 3 74Z" fill="url(#denGold)"/>
      <path d="M31 15l-9 61M45 15v64M60 15l10 61" stroke="#fff5bf" opacity=".8"/>
      ${glow(47, 47, 128)}${star(46, 49, 1.4, '#fffef1')}`,
    ],
    frame: [
      '惜乔相框',
      114,
      145,
      [184, 230],
      164,
      289,
      0,
      `
      <rect x="2" y="2" width="110" height="141" rx="6" fill="#af6047"/>
      <rect x="7" y="7" width="100" height="131" rx="3" fill="#fff0ca" stroke="#ffcb76" stroke-width="4"/>
      <path d="M35 133h44" stroke="#c57947"/>`,
    ],
    tower: [
      '猫爬架',
      176,
      226,
      [792, 375],
      351,
      490,
      0,
      `
      <rect x="5" y="200" width="166" height="23" rx="10" fill="#d88e59"/>
      ${[43, 124].map((x) => `<rect x="${x}" y="${x === 43 ? 31 : 70}" width="24" height="${x === 43 ? 169 : 130}" rx="6" fill="#ffda90"/>${repeat(15, (i) => (i < 4 && x !== 43 ? '' : `<path d="M${x + 1} ${45 + i * 10}l22-6" stroke="#c08951" stroke-width="2"/>`))}`).join('')}
      <path d="M12 6Q42 24 99 7L95 33Q48 48 16 32Z" fill="var(--seat)"/>
      <rect x="90" y="68" width="82" height="17" rx="8" fill="#f1a468"/>
      <path d="M155 83v35" stroke="#ffca75"/><circle cx="155" cy="120" r="11" fill="#ff9485"/>
      <rect x="3" y="119" width="115" height="16" rx="6" fill="#f0a763"/>
      <path fill="var(--seat)" d="M14 112V70L37 81Q60 70 80 81L104 70V119H14Z"/>
      <path fill="#513653" d="M39 118V104a20 20 0 0 1 40 0v14Z"/>
      <path d="M26 99h-6m6 8h-6m70-8h7m-7 8h7" stroke="#fff0c7"/>
      <rect x="19" y="175" width="70" height="12" rx="6" fill="#ffb677"/>`,
    ],
    plant: [
      '小龟背竹',
      98,
      146,
      [641, 362],
      345,
      490,
      0,
      `
      ${[-52, 44, -21, 22, 0].map((angle, i) => `<g transform="rotate(${angle} 49 100)"><path d="M49 107V${i === 4 ? 14 : 52}" stroke="#37555a"/><path transform="translate(49 ${i === 4 ? 5 : 41})" d="M0 0C-24 7-27 40 0 52C26 40 21 11 0 0Z" fill="${['#4e957e', '#4a8d76', '#70b592', '#5aad85', '#a3ce86'][i]}" stroke="#39515b"/><path d="M49 93V${i === 4 ? 20 : 56}" stroke="#416c62" stroke-width="2"/></g>`).join('')}
      <path d="M16 91h66l-10 44q-20 13-46 0Z" fill="#fcce9b"/>
      <rect x="12" y="87" width="74" height="15" rx="6" fill="#fff3d6"/>
      <path d="M23 114l9 8 9-8 9 8 9-8 9 8 8-8" fill="none" stroke="#e28c67"/>`,
    ],
    clock: [
      '挂钟',
      78,
      79,
      [677, 189],
      96,
      277,
      0,
      `
      <circle cx="39" cy="39" r="36" fill="#d9855d"/>
      <circle cx="39" cy="39" r="30" fill="#ffecbc"/>
      ${repeat(12, (i) => `<path d="M39 14v3" transform="rotate(${i * 30} 39 39)"/>`)}
      <path class="den-hour" d="M39 39V23"/><path class="den-minute" d="M39 39V19" stroke="#b34847"/><circle cx="39" cy="39" r="3" fill="#573744"/>`,
    ],
    books: [
      '睡前读物',
      96,
      59,
      [113, 448],
      350,
      490,
      0,
      `
      ${repeat(3, (i) => `<g transform="translate(${i === 1 ? 13 : 4} ${4 + i * 17})"><rect width="${79 - i * 3}" height="17" rx="4" fill="${['#97cebb', '#fcbd75', '#f19085'][i]}"/><path d="M${i * 7 + 13} 4v9m5-9v9" stroke="#fff0bf"/></g>`)}`,
    ],
    yarn: [
      '毛线球',
      70,
      54,
      [324, 471],
      350,
      490,
      1,
      `<path d="M14 43Q35 55 46 45t21 4" stroke="#ff8e88" fill="none"/><circle cx="26" cy="26" r="23" fill="#ff998c"/><path d="M5 28Q17 8 39 9M7 38Q19 16 46 16M15 46Q20 34 29 29L44 40M36 24l10 8" stroke="#c85a68" fill="none"/>`,
    ],
    bed: [
      '猫耳窝',
      166,
      110,
      [716, 455],
      350,
      490,
      2,
      `<path fill="var(--seat)" d="M10 86Q9 55 23 36L22 4L57 19Q81 10 108 19L143 4L142 38Q159 57 156 85Z"/><ellipse cx="83" cy="70" rx="60" ry="38" fill="#593449"/><rect x="4" y="74" width="158" height="32" rx="16" fill="#ffdfaf"/><g transform="translate(83 91) scale(.5)">${paw}</g>`,
    ],
    stars: [
      '星星夜灯',
      86,
      94,
      [205, 454],
      350,
      490,
      4,
      `<rect x="11" y="72" width="64" height="19" rx="8" fill="#a65a48"/>${glow(43, 39, 94)}<path d="M43 3 55 27 82 31 62 50 67 77 43 65 18 77 23 50 4 31 31 27Z" fill="#fff198" stroke="#cb7544"/><path d="M33 41v6m20-6v6"/>`,
    ],
    player: [
      '黑胶唱机',
      138,
      114,
      [540, 473],
      350,
      490,
      5,
      `<rect x="7" y="3" width="124" height="75" rx="7" fill="#aa6149"/><g transform="translate(64 60)"><circle r="47" fill="#2c2845"/><circle r="37" fill="none" stroke="#555579"/><circle r="18" fill="#fa9a7e"/><circle r="5" fill="#ffe591"/><path d="M18-21l9-10M22-16l14-12" stroke="#aba0ba"/></g><rect x="3" y="76" width="132" height="35" rx="8" fill="#bb7448"/><rect x="17" y="85" width="61" height="13" rx="6" fill="#55364b"/><circle cx="114" cy="94" r="8" fill="#ffc772"/><path d="M112 75 102 35 85 30" stroke="#ffdfae" stroke-width="6" fill="none"/>`,
    ],
  };
  const furniture = Object.fromEntries(
    Object.entries(catalog).map(([id, [name, w, h, point, top, bottom, price, svg]]) => [
      id,
      {
        name,
        w,
        h,
        point,
        top,
        bottom,
        price,
        art: `<svg viewBox="0 0 ${w} ${h}" fill="none" stroke="#512e40" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${svg}</svg>`,
      },
    ]),
  );
  window.QiaoInterior = { landscape, furniture };
})();
