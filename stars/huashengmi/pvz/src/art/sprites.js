// 花生米大战僵尸 · 原创厚描边手绘 SVG 素材（花生米梗化角色 + 经典原创僵尸）

const PALETTES = {
  leaf: ['#c5ec5a', '#4d9831'],
  peanut: ['#fde2a6', '#dfa159'],
  hat: ['#fff096', '#f2b830'],
  pink: ['#ffc2d9', '#ec6ea3'],
  flame: ['#ffb25e', '#df3d2e'],
  wave: ['#c4ffff', '#2ca4bc'],
  cream: ['#fff8e6', '#e9d3ad'],
  dew: ['#ffffa8', '#fcae12'],
  zombieSkin: ['#a9c28a', '#7c9665'],
  suit: ['#76695e', '#4c423c'],
  cone: ['#ff9c3b', '#df5a18'],
  bucket: ['#c9d7df', '#728596'],
  shell: ['#a4cbd1', '#3b5984'],
  sky: ['#54bfd5', '#f4f2b6'],
};

const INK = '#472d1c';
const GREEN_INK = '#2f5428';
const Z_INK = '#332924';

function createRng(seedInit = 181) {
  let s = seedInit;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const path = (d, fill, stroke = 'none', sw = 3) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
const ellipse = (cx, cy, rx, ry, fill, stroke = 'none', sw = 3) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const rect = (x, y, w, h, fill, r = 0, stroke = 'none', sw = 1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" rx="${r}" stroke="${stroke}" stroke-width="${sw}"/>`;
const group = (transform, body) => `<g transform="${transform}">${body}</g>`;
const symbol = (id, body, vb = '0 0 100 100') =>
  `<symbol id="${id}" viewBox="${vb}">${body}</symbol>`;
const grad = (name) => `url(#g-${name})`;

export function renderIcon(symbolId, className = '') {
  const isTall = symbolId.startsWith('z-');
  const vb = isTall ? '0 0 100 128' : '0 0 100 100';
  const w = 100;
  const h = isTall ? 128 : 100;
  return `<svg class="${className}" viewBox="${vb}"><use href="#${symbolId}" x="0" y="0" width="${w}" height="${h}"/></svg>`;
}

export function buildSpriteDefs() {
  const gradients = Object.entries(PALETTES)
    .map(
      ([id, [c0, c1]]) =>
        `<linearGradient id="g-${id}" x1="0" y1="0" x2="0.2" y2="1"><stop stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient>`
    )
    .join('');

  // 草坪叶片底座 + 脚底投影（让花生米角色自然“长”在草坪上）
  const leafBase =
    ellipse(50, 90, 35, 8, 'rgba(34, 68, 28, 0.34)') +
    path(
      'M50 86Q20 94 10 68Q36 62 50 84Q64 60 90 66Q84 92 50 86',
      grad('leaf'),
      GREEN_INK,
      3
    ) +
    path('M28 74L49 85L73 72', 'none', '#538221', 2.2);

  // 经典毛绒花生米圆润身体
  const peanutBody = (fill = grad('peanut')) =>
    path(
      'M30 56Q24 38 35 28Q50 22 65 28Q76 38 70 56Q77 70 67 80Q50 86 33 80Q23 70 30 56Z',
      fill,
      INK,
      3.2
    ) +
    // 淡淡花生壳华夫纹理
    path('M37 64q13 3 26 0M39 72q11 2 22 0', 'none', 'rgba(154,94,40,0.34)', 2);

  const cuteFace = (y = 49, smile = true) =>
    ellipse(41, y, 3.6, 5.2, INK) +
    ellipse(59, y, 3.6, 5.2, INK) +
    ellipse(40, y - 1.5, 1.4, 1.8, '#ffffff') +
    ellipse(58, y - 1.5, 1.4, 1.8, '#ffffff') +
    ellipse(34, y + 5, 4.2, 2.4, 'rgba(244, 122, 148, 0.65)') +
    ellipse(66, y + 5, 4.2, 2.4, 'rgba(244, 122, 148, 0.65)') +
    (smile
      ? path(`M46 ${y + 5}q4 4.5 8 0`, 'none', INK, 2.3)
      : path(`M46 ${y + 6}q4 -2.5 8 0`, 'none', INK, 2.3));

  // 鹅黄渔夫帽
  const bucketHat = (dy = 0) =>
    group(
      `translate(0 ${dy})`,
      path(
        'M24 32Q50 18 76 32Q84 37 74 40Q50 32 26 40Q16 37 24 32Z',
        grad('hat'),
        INK,
        3
      ) +
        path('M31 30Q33 11 50 11Q67 11 69 30Q50 25 31 30Z', grad('hat'), INK, 3) +
        path('M38 18q12 -4 24 0', 'none', 'rgba(255,255,255,0.65)', 3)
    );

  // 蓝白小花斜挎包点缀
  const flowerBag =
    path('M36 58L66 76', 'none', '#5ba6d6', 3.5) +
    rect(53, 66, 17, 14, '#79bce8', 4, INK, 2.4) +
    ellipse(61.5, 73, 3.8, 3.8, '#ffe066', INK, 1.5);

  // p0: 露珠米（戴鹅黄渔夫帽 + 小花包 + 幸福露珠发光）
  const p0 = symbol(
    'p0',
    leafBase +
      peanutBody() +
      bucketHat(-2) +
      cuteFace(49) +
      flowerBag +
      // 嘴角闪亮幸福露珠（水友名梗）
      path('M61 55Q65 60 64 65Q61 68 58 65Q57 60 61 55Z', '#9beeff', '#2e7c9e', 2) +
      // 头顶发光金色小露珠
      path('M50 2Q54 9 58 14Q50 20 42 14Q46 9 50 2Z', grad('dew'), '#9c5610', 2.2)
  );

  // p1: 应援米（戴粉色针织耳机 + 星星应援棒连射）
  const p1 = symbol(
    'p1',
    leafBase +
      // 耳机头梁
      path('M24 46Q26 14 50 14Q74 14 76 46', 'none', '#f58ab7', 6) +
      path('M24 46Q26 14 50 14Q74 14 76 46', 'none', INK, 2.2) +
      peanutBody() +
      // 两侧大粉耳罩
      ellipse(24, 48, 8, 12, grad('pink'), INK, 2.8) +
      ellipse(76, 48, 8, 12, grad('pink'), INK, 2.8) +
      cuteFace(49) +
      // 右手星星应援棒
      path('M74 68L85 45', 'none', '#ffffff', 4.5) +
      path('M74 68L85 45', 'none', INK, 2) +
      path(
        'M86 30l3.5 7 7.5 1-5.5 5.2 1.3 7.4-6.8-3.6-6.8 3.6 1.3-7.4-5.5-5.2 7.5-1Z',
        '#ffe45e',
        INK,
        2.3
      )
  );

  // p2: 最强3500（火焰头冠 + 3500 热血徽章）
  const p2 = symbol(
    'p2',
    leafBase +
      // 背后火焰光环
      path(
        'M24 52Q12 30 32 18L36 30Q50 10 54 3Q68 15 66 30L78 20Q90 48 72 60Z',
        grad('flame'),
        INK,
        3
      ) +
      peanutBody('#ffe0a3') +
      // 热血眉眼
      path('M36 42L45 45M64 42L55 45', 'none', INK, 2.8) +
      cuteFace(49) +
      // 胸前 3500 金牌
      rect(34, 62, 32, 16, '#ffe56b', 6, INK, 2.5) +
      `<text x="50" y="74" text-anchor="middle" font-size="11" font-weight="900" fill="#a82818" font-family="Arial, sans-serif">3500</text>`
  );

  // p3: 奶茶米（顶着波霸冰奶茶 + 吸管减速）
  const p3 = symbol(
    'p3',
    leafBase +
      peanutBody('#e8f7f8') +
      // 头顶波霸奶茶杯
      path('M34 32L37 12H63L66 32Z', grad('wave'), '#22596b', 2.8) +
      rect(31, 9, 38, 6, '#ffffff', 3, '#22596b', 2.4) +
      path('M56 10L62 1', 'none', '#ff7ba9', 4.5) +
      // 珍珠波霸颗粒
      ellipse(43, 26, 2.8, 2.8, '#4a2d1d') +
      ellipse(50, 27, 2.8, 2.8, '#4a2d1d') +
      ellipse(57, 26, 2.8, 2.8, '#4a2d1d') +
      cuteFace(50) +
      // 冰晶围巾
      path('M32 62Q50 69 68 62Q65 71 50 72Q35 71 32 62Z', '#9beeff', '#266880', 2.4)
  );

  // p4: 睡衣盾（垂耳睡衣帽 + 大纸巾盒高韧盾）
  const p4 = symbol(
    'p4',
    leafBase +
      // 垂耳软萌睡衣外形（更宽厚像坚果墙）
      path(
        'M21 52Q17 24 38 18Q50 15 62 18Q83 24 79 52Q82 80 50 84Q18 80 21 52Z',
        '#ffe5c4',
        INK,
        3.2
      ) +
      // 两侧垂下的毛绒长耳
      ellipse(21, 56, 8, 17, '#f7cda0', INK, 2.8) +
      ellipse(79, 56, 8, 17, '#f7cda0', INK, 2.8) +
      cuteFace(45) +
      // 怀抱“擦口水纸巾盒”盾牌
      rect(31, 58, 38, 22, '#92d2f2', 5, INK, 2.6) +
      path('M42 58Q48 47 55 53Q59 48 61 58Z', '#ffffff', INK, 2.2) +
      path('M39 69H61', 'none', '#ffffff', 3)
  );

  // p5: 墨镜米（黑墨镜一戴谁都不爱 · 抽象爆裂）
  const p5 = symbol(
    'p5',
    leafBase +
      // 爆裂光芒背景
      path(
        'M50 6L58 20L74 14L72 30L88 36L76 50L86 64L70 68L50 82L30 68L14 64L24 50L12 36L28 30L26 14L42 20Z',
        '#c299f5',
        '#5a3494',
        2.8
      ) +
      peanutBody() +
      bucketHat(-1) +
      // 炫酷黑墨镜
      rect(31, 43, 17, 11, '#231f24', 3, INK, 2.4) +
      rect(52, 43, 17, 11, '#231f24', 3, INK, 2.4) +
      path('M48 47H52', 'none', INK, 3) +
      path('M35 46L41 51M56 46L62 51', 'none', '#ffffff', 2) +
      // 酷盖歪嘴笑
      path('M45 60Q51 64 58 58', 'none', INK, 2.6)
  );

  // p6: 米崽（蓝格纹围巾白色毛绒小狗）
  const p6 = symbol(
    'p6',
    leafBase +
      ellipse(26, 46, 10, 16, '#f6efe4', INK, 2.8) +
      ellipse(74, 46, 10, 16, '#f6efe4', INK, 2.8) +
      ellipse(50, 50, 26, 26, grad('cream'), INK, 3.2) +
      cuteFace(48) +
      ellipse(50, 53, 3.2, 2.4, INK) +
      // 蓝白格纹三角围巾
      path('M30 67L50 82L70 67Z', '#6eb4e8', INK, 2.6) +
      path('M42 70L54 78M58 70L46 78', 'none', '#ffffff', 2.4)
  );

  // p7: 黑胶米（复古奶油黑胶唱片 + 音符）
  const p7 = symbol(
    'p7',
    leafBase +
      ellipse(50, 28, 27, 22, '#2d2b38', INK, 3) +
      ellipse(50, 28, 10, 8, '#f7b2c8', INK, 2) +
      peanutBody() +
      cuteFace(52) +
      path('M76 22V8L88 5V17', 'none', '#ffe266', 3.5) +
      ellipse(73, 22, 4, 3, '#ffe266', INK, 1.8)
  );

  // p8: 节拍米（实验复合守卫：头顶节拍器摆针 + 暖金耳机，输出并累计 6 命中产露）
  const p8 = symbol(
    'p8',
    leafBase +
      // 背后暖金节拍器顶架
      path('M34 32L44 7H56L66 32Z', '#ffd666', INK, 3) +
      path('M50 28L62 10', 'none', '#c93c28', 3.2) +
      ellipse(61, 12, 4, 4, '#fff7c4', INK, 2) +
      peanutBody('#ffe39e') +
      cuteFace(50) +
      // 胸前音符露珠双色徽章
      ellipse(50, 69, 9, 9, '#fff5a6', INK, 2.2) +
      path('M48 73V64L55 62V70', 'none', '#5c3416', 2.4)
  );

  // 幸福露珠（金色高辨识度露珠）
  const dropSymbol = symbol(
    'drop',
    ellipse(51, 56, 44, 43, 'rgba(255, 246, 159, 0.36)') +
      path(
        'M51 3Q53 17 79 43C103 78 64 102 36 91C7 80 8 52 27 32Z',
        grad('dew'),
        '#98520f',
        4
      ) +
      path('M30 53Q32 43 43 33', 'none', '#fffee1', 8) +
      path('M61 57l4 8 9 2-9 3-4 9-3-9-9-3 9-2Z', '#ffffff')
  );

  // 园艺铲子（手柄加入鹅黄与小花点缀）
  const spadeSymbol = symbol(
    'spade',
    group(
      'rotate(38 50 50)',
      path('M45 26h10v51H45Z', '#f6c358', INK, 4) +
        path('M35 8H65Q67 32 50 32Q33 31 35 8Z', '#e46a3f', INK, 4) +
        path('M43 15H57Q54 30 43 15', INK) +
        path('M27 58H73Q77 84 50 97Q24 84 27 58', grad('shell'), INK, 4) +
        path('M49 63L50 86M33 65L36 74', 'none', '#def6ed', 4) +
        ellipse(50, 44, 4.5, 4.5, '#fff3a0', INK, 2)
    )
  );

  // ===== 原创经典手绘僵尸（0 搬运，100% 矢量原创，致敬经典塔防剪影） =====
  const zombieBase = (headgear = '') => `
    <!-- 脚底阴影 -->
    ${ellipse(52, 118, 30, 8, 'rgba(30, 52, 26, 0.38)')}
    <!-- 后腿与前腿（左行蹒跚步态） -->
    ${path('M44 92L38 114L27 115', 'none', '#443c38', 11)}
    ${path('M44 92L38 114L27 115', 'none', Z_INK, 3)}
    ${path('M58 92L66 114L55 116', 'none', '#564c47', 11)}
    ${path('M58 92L66 114L55 116', 'none', Z_INK, 3)}
    <!-- 伸出的后手臂 -->
    ${path('M42 64L16 68', 'none', '#5b514a', 9.5)}
    ${path('M42 64L16 68', 'none', Z_INK, 2.8)}
    ${ellipse(13, 68, 5.5, 4.5, grad('zombieSkin'), Z_INK, 2.4)}
    <!-- 西装躯干 -->
    ${path('M38 56Q52 52 67 58L71 95Q54 99 37 94Z', grad('suit'), Z_INK, 3.2)}
    <!-- 白衬衫领口 + 歪斜红领带 -->
    ${path('M42 56L48 68L55 56Z', '#f2eedf', Z_INK, 2.2)}
    ${path('M46 61L42 81L47 86L51 80L49 61Z', '#d43c34', Z_INK, 2.2)}
    <!-- 伸出的前手臂 -->
    ${path('M58 66L24 76', 'none', '#73665d', 10)}
    ${path('M58 66L24 76', 'none', Z_INK, 2.8)}
    ${ellipse(20, 77, 6, 4.8, grad('zombieSkin'), Z_INK, 2.4)}
    <!-- 经典呆萌僵尸头 -->
    ${path('M32 38Q31 18 52 17Q72 18 71 39Q70 57 50 58Q33 57 32 38Z', grad('zombieSkin'), Z_INK, 3.2)}
    <!-- 稀疏呆毛 -->
    ${path('M54 17Q58 9 64 13M48 17Q45 10 40 14', 'none', Z_INK, 2.5)}
    <!-- 经典一大一小呆萌白眼 -->
    ${ellipse(41, 37, 6.2, 7.2, '#fffef0', Z_INK, 2.4)}
    ${ellipse(55, 38, 4.8, 5.4, '#fffef0', Z_INK, 2.4)}
    ${ellipse(39.5, 37, 2.3, 2.8, Z_INK)}
    ${ellipse(53.5, 38, 2.0, 2.4, Z_INK)}
    <!-- 呆呆微张的嘴 + 两颗小牙 -->
    ${path('M37 49Q45 46 53 49Q51 55 43 55Q38 54 37 49Z', '#612e2e', Z_INK, 2.2)}
    ${rect(41, 48.5, 3.5, 3.2, '#fff9de', 0.8)}
    ${rect(46.5, 48.5, 3.2, 3.0, '#fff9de', 0.8)}
    ${headgear}
  `;

  // 普通领带僵尸
  const zBasic = symbol('z-basic', zombieBase(), '0 0 100 128');

  // 路障僵尸（鲜橙带反光白条的经典路障帽）
  const coneHat =
    path('M28 28L76 26L72 21L32 22Z', grad('cone'), Z_INK, 2.8) +
    path('M35 22L48 1L58 1L69 21Z', grad('cone'), Z_INK, 2.8) +
    path('M40 15H64L61 10H43Z', '#fff3d6');
  const zCone = symbol('z-cone', zombieBase(coneHat), '0 0 100 128');

  // 铁桶僵尸（反光灰蓝铁桶 + 提手 + 铆钉）
  const metalBucketHat =
    path('M31 28L35 4H69L73 28Q52 33 31 28Z', grad('bucket'), Z_INK, 3) +
    ellipse(52, 5, 17, 4.5, '#dde8ee', Z_INK, 2.5) +
    path('M39 10L41 25', 'none', 'rgba(255,255,255,0.65)', 3.5) +
    path('M31 21Q52 36 73 21', 'none', '#445464', 2.6) +
    ellipse(34, 21, 2.4, 2.4, '#445464') +
    ellipse(70, 21, 2.4, 2.4, '#445464');
  const zBucket = symbol('z-bucket', zombieBase(metalBucketHat), '0 0 100 128');

  // 经典庭院小推车符号（用于动态实体层，触发时可沿行道冲锋清怪）
  const mowerSymbol = symbol(
    'mower',
    group(
      'translate(52 62)',
      ellipse(2, 22, 34, 9, 'rgba(34, 72, 36, 0.48)') +
        path('M-16 2L-34 -26L-25 -30', 'none', '#444d56', 6) +
        path('M-16 2L-34 -26L-25 -30', 'none', INK, 2.2) +
        path('M-34 -26L-24 -30', 'none', '#2e2420', 6.5) +
        path('M-24 14L-21 0H22L28 14Z', '#de4b39', INK, 3) +
        path('M-17 4H19', 'none', '#ff9b87', 3) +
        rect(-10, -11, 24, 12, '#d8dfe6', 4, INK, 2.8) +
        rect(-4, -15, 11, 5, '#ffe066', 2, INK, 2.2) +
        path('M14 -7H23', 'none', '#5c6670', 3.5) +
        ellipse(-15, 16, 10, 10, '#3a3532', INK, 2.8) +
        ellipse(-15, 16, 4.2, 4.2, '#e3e8ec', INK, 1.8) +
        ellipse(17, 17, 9, 9, '#3a3532', INK, 2.8) +
        ellipse(17, 17, 3.8, 3.8, '#e3e8ec', INK, 1.8)
    )
  );

  // 赶拍客（实验来敌：戴发带、举“快进”牌，蓄力 2 秒后短暂冲刺）
  const rusherExtras =
    path('M31 27Q52 20 72 27', 'none', '#ff5a36', 6) +
    path('M71 26L82 22M71 28L80 33', 'none', '#ff5a36', 3.5) +
    // 手举亮黄节拍牌
    path('M22 72L22 30', 'none', '#7d4a26', 4) +
    rect(4, 14, 36, 22, '#ffe45e', 5, Z_INK, 2.6) +
    `<text x="22" y="29" text-anchor="middle" font-size="11" font-weight="1000" fill="#7a2114" font-family="Microsoft YaHei, sans-serif">快进!</text>`;
  const zRusher = symbol('z-rusher', zombieBase(rusherExtras), '0 0 100 128');

  return (
    gradients +
    p0 +
    p1 +
    p2 +
    p3 +
    p4 +
    p5 +
    p6 +
    p7 +
    p8 +
    dropSymbol +
    spadeSymbol +
    mowerSymbol +
    zBasic +
    zCone +
    zBucket +
    zRusher
  );
}

export function buildBattleBackdropSvg() {
  const rand = createRng(181);

  const bush = (x, y, k = 1) =>
    group(
      `translate(${x} ${y}) scale(${k})`,
      path(
        'M-83 0Q-94 -49 -44 -43Q-28 -103 18 -60Q56 -78 64 -35Q101 -31 91 1Z',
        '#478440',
        '#265536',
        4
      ) +
        path(
          'M-79 -23Q-69 -48 -41 -39Q-25 -95 17 -54Q54 -75 60 -27Q42 -39 22 -25Q-2 -47 -32 -23Q-57 -35 -79 -23',
          '#87bd42'
        ) +
        repeat(16, () =>
          ellipse(
            rand() * 132 - 61,
            -rand() * 32 - 4,
            5,
            3,
            rand() < 0.64 ? '#9acb52' : '#31683e'
          )
        )
    );

  const fence = (x, y, k) =>
    group(
      `translate(${x} ${y}) scale(${k})`,
      rect(0, 35, 1500, 19, '#bd9465', 2, 'rgba(92, 58, 34, 0.55)', 2.2) +
        rect(0, 78, 1500, 18, '#bd9465', 2, 'rgba(92, 58, 34, 0.55)', 2.2) +
        repeat(35, (i) =>
          group(
            `translate(${i * 46} ${rand() * 5}) rotate(${rand() * 5 - 2.5})`,
            path('M0 109V19L18 2L37 19V110Z', '#f2dbb0', 'rgba(138, 98, 64, 0.62)', 2.2) +
              path('M5 97V23L17 10M4 28L6 58', 'none', '#fff5d1', 4) +
              ellipse(18, 44, 2.6, 2.6, '#9c7c56') +
              ellipse(18, 85, 2.6, 2.6, '#9c7c56')
          )
        )
    );

  // 远景练舞室小屋（门牌 + 暖光排练窗 + 音符）
  const danceHall = group(
    'translate(508 262)',
    // 屋身与屋顶
    rect(12, 58, 154, 118, '#f6e7c8', 8, '#7a5235', 3) +
      path('M0 66L89 10L178 66Z', '#c96f43', '#683620', 3.5) +
      path('M18 58L89 18L160 58', 'none', '#e89968', 4) +
      // 练舞室拱形暖阳大窗
      rect(32, 92, 48, 54, '#fff4b8', 6, '#7a5235', 2.8) +
      path('M56 92V146M32 119H80', 'none', '#8e6241', 2.4) +
      // 木门与门牌
      rect(98, 96, 48, 78, '#b87643', 6, '#5c361e', 2.8) +
      ellipse(137, 136, 3.2, 3.2, '#ffe066', '#5c361e', 1.5) +
      // 屋檐下「练舞室」木门牌
      rect(44, 62, 90, 24, '#8f522b', 6, '#4c2b18', 2.6) +
      `<text x="89" y="79" text-anchor="middle" font-size="13" font-weight="900" fill="#fff5cc" font-family="Microsoft YaHei, sans-serif">花生米练舞室</text>` +
      // 窗口飘出的小音符
      path('M48 76V60L60 57V69', 'none', '#ffdf66', 2.8) +
      ellipse(45, 76, 3.2, 2.4, '#ffdf66', '#663c1b', 1.4)
  );

  // 右侧招牌支撑木柱（带底座投影，让三块实体木/石招牌稳稳钉在木柱上）
  const signPost = group(
    'translate(838 148)',
    ellipse(18, 412, 48, 13, 'rgba(38, 72, 34, 0.42)') +
      rect(2, 0, 32, 412, '#9a5d32', 8, INK, 4) +
      path('M9 12V400', 'none', '#c98852', 5) +
      path('M24 18V394', 'none', '#734020', 3) +
      // 木柱顶盖
      rect(-4, -8, 44, 14, '#bd7b46', 5, INK, 3.5)
  );

  // 鹅黄小花（呼应花生米小花挎包元素）
  const flower = (x, y, k = 1, yellow = false) =>
    group(
      `translate(${x} ${y}) scale(${k})`,
      repeat(5, (j) =>
        group(`rotate(${j * 72})`, ellipse(0, 6, 4, 6, yellow ? '#fff08a' : '#fffbd8'))
      ) + ellipse(0, 0, 5, 5, yellow ? '#ec8d24' : '#e89923')
    );

  // 右侧来敌石板小径
  const pathTiles =
    rect(988, 0, 160, 760, '#bf9363') +
    repeat(10, (i) =>
      group(
        `translate(996 ${i * 81})`,
        path('M0 11L28 2L78 5L88 62L28 76L1 53Z', '#dcb681', '#a68059', 2.5) +
          path('M94 19L151 4V83L97 77Z', '#eed19a', '#a68059', 2.5)
      )
    );

  // 9x5 棋盘格草坪 (132, 152)
  const lawnCells =
    rect(119, 143, 889, 547, '#457b24', 24) +
    repeat(45, (i) => {
      const x = 132 + (i % 9) * 96;
      const y = 152 + Math.floor(i / 9) * 106;
      const isAlt = i % 2 === 1;
      return (
        rect(x, y, 96.6, 106.4, isAlt ? '#8ac646' : '#9ed450') +
        repeat(14, () =>
          ellipse(
            x + rand() * 89,
            y + rand() * 104,
            3 + rand() * 9,
            1 + rand() * 4,
            rand() < 0.5 ? 'rgba(195,234,106,0.28)' : 'rgba(83,130,39,0.14)'
          )
        ) +
        repeat(3, () =>
          group(
            `translate(${x + rand() * 84} ${y + 12 + rand() * 91})`,
            path('M2 0L-2 -6L4 -2L7 -10L8 -3L13 -7L10 0', 'rgba(102,158,48,0.65)')
          )
        )
      );
    });

  // 左侧 5 台经典庭院小推车（割草机，对应 5 条行道起点）
  const mowers = repeat(5, (i) =>
    group(
      `translate(86 ${210 + i * 106})`,
      // 车底阴影
      ellipse(2, 22, 34, 9, 'rgba(34, 72, 36, 0.48)') +
        // 推车斜向把手（向左上方伸出）
        path('M-16 2L-34 -26L-25 -30', 'none', '#444d56', 6) +
        path('M-16 2L-34 -26L-25 -30', 'none', INK, 2.2) +
        path('M-34 -26L-24 -30', 'none', '#2e2420', 6.5) +
        // 机身红色铁壳底座
        path('M-24 14L-21 0H22L28 14Z', '#de4b39', INK, 3) +
        path('M-17 4H19', 'none', '#ff9b87', 3) +
        // 顶部发动机与鹅黄油箱盖点缀
        rect(-10, -11, 24, 12, '#d8dfe6', 4, INK, 2.8) +
        rect(-4, -15, 11, 5, '#ffe066', 2, INK, 2.2) +
        path('M14 -7H23', 'none', '#5c6670', 3.5) +
        // 后轮与前轮
        ellipse(-15, 16, 10, 10, '#3a3532', INK, 2.8) +
        ellipse(-15, 16, 4.2, 4.2, '#e3e8ec', INK, 1.8) +
        ellipse(17, 17, 9, 9, '#3a3532', INK, 2.8) +
        ellipse(17, 17, 3.8, 3.8, '#e3e8ec', INK, 1.8)
    )
  );

  // 底部木质状态条背景
  const bottomBar =
    rect(0, 706, 1120, 58, '#80522f', 0, '#522f1d', 5) +
    path('M0 712H1120', 'none', '#c48f54', 5) +
    repeat(46, () =>
      ellipse(
        rand() * 1120,
        714 + rand() * 46,
        rand() * 72 + 8,
        rand() * 2 + 0.5,
        'rgba(88, 43, 31, 0.34)'
      )
    );

  // 左侧灌木（适当降低靠近小推车处的白花密度，让 5 台红色小推车更醒目）
  const svgBody =
    rect(0, 0, 1120, 760, '#569336') +
    pathTiles +
    lawnCells +
    repeat(52, (i) => bush(i * 23, 138, 0.6 + rand() * 0.8)) +
    fence(-34, 33, 0.88) +
    repeat(18, (i) => bush(i * 72, 151, 0.38 + rand() * 0.36)) +
    repeat(12, (i) => bush(36, 225 + i * 51, 0.9)) +
    repeat(14, () =>
      flower(rand() * 54 + 6, 165 + rand() * 520, 0.38 + rand() * 0.34, rand() < 0.45)
    ) +
    repeat(23, (i) => bush(i * 57, 730, 0.39 + rand() * 0.34)) +
    bottomBar +
    repeat(18, () =>
      flower(rand() * 1100, 139 + rand() * 16, 0.4 + rand() * 0.42, rand() < 0.45)
    );

  return `<svg viewBox="0 0 1120 760" aria-hidden="true">${svgBody}</svg>`;
}

export function buildHomeBackdropSvg() {
  const rand = createRng(350);

  const bush = (x, y, k = 1) =>
    group(
      `translate(${x} ${y}) scale(${k})`,
      path(
        'M-83 0Q-94 -49 -44 -43Q-28 -103 18 -60Q56 -78 64 -35Q101 -31 91 1Z',
        '#478440',
        '#265536',
        4
      ) +
        path(
          'M-79 -23Q-69 -48 -41 -39Q-25 -95 17 -54Q54 -75 60 -27Q42 -39 22 -25Q-2 -47 -32 -23Q-57 -35 -79 -23',
          '#87bd42'
        ) +
        repeat(14, () =>
          ellipse(
            rand() * 132 - 61,
            -rand() * 32 - 4,
            5,
            3,
            rand() < 0.64 ? '#9acb52' : '#31683e'
          )
        )
    );

  const fence = (x, y, k) =>
    group(
      `translate(${x} ${y}) scale(${k})`,
      rect(0, 35, 1500, 19, '#bd9465', 2, 'rgba(92, 58, 34, 0.55)', 2.2) +
        rect(0, 78, 1500, 18, '#bd9465', 2, 'rgba(92, 58, 34, 0.55)', 2.2) +
        repeat(35, (i) =>
          group(
            `translate(${i * 46} ${rand() * 5}) rotate(${rand() * 5 - 2.5})`,
            path('M0 109V19L18 2L37 19V110Z', '#f2dbb0', 'rgba(138, 98, 64, 0.62)', 2.2) +
              path('M5 97V23L17 10M4 28L6 58', 'none', '#fff5d1', 4) +
              ellipse(18, 44, 2.6, 2.6, '#9c7c56') +
              ellipse(18, 85, 2.6, 2.6, '#9c7c56')
          )
        )
    );

  // 远景练舞室小屋（门牌 + 暖光排练窗 + 音符）
  const danceHall = group(
    'translate(508 262)',
    // 屋身与屋顶
    rect(12, 58, 154, 118, '#f6e7c8', 8, '#7a5235', 3) +
      path('M0 66L89 10L178 66Z', '#c96f43', '#683620', 3.5) +
      path('M18 58L89 18L160 58', 'none', '#e89968', 4) +
      // 练舞室拱形暖阳大窗
      rect(32, 92, 48, 54, '#fff4b8', 6, '#7a5235', 2.8) +
      path('M56 92V146M32 119H80', 'none', '#8e6241', 2.4) +
      // 木门与门牌
      rect(98, 96, 48, 78, '#b87643', 6, '#5c361e', 2.8) +
      ellipse(137, 136, 3.2, 3.2, '#ffe066', '#5c361e', 1.5) +
      // 屋檐下「练舞室」木门牌
      rect(44, 62, 90, 24, '#8f522b', 6, '#4c2b18', 2.6) +
      `<text x="89" y="79" text-anchor="middle" font-size="13" font-weight="900" fill="#fff5cc" font-family="Microsoft YaHei, sans-serif">花生米练舞室</text>` +
      // 窗口飘出的小音符
      path('M48 76V60L60 57V69', 'none', '#ffdf66', 2.8) +
      ellipse(45, 76, 3.2, 2.4, '#ffdf66', '#663c1b', 1.4)
  );

  // 右侧招牌支撑木柱（带底座投影，让三块实体木/石招牌稳稳钉在木柱上）
  const signPost = group(
    'translate(838 148)',
    ellipse(18, 412, 48, 13, 'rgba(38, 72, 34, 0.42)') +
      rect(2, 0, 32, 412, '#9a5d32', 8, INK, 4) +
      path('M9 12V400', 'none', '#c98852', 5) +
      path('M24 18V394', 'none', '#734020', 3) +
      // 木柱顶盖
      rect(-4, -8, 44, 14, '#bd7b46', 5, INK, 3.5)
  );

  const flower = (x, y, k = 1, yellow = false) =>
    group(
      `translate(${x} ${y}) scale(${k})`,
      repeat(5, (j) =>
        group(`rotate(${j * 72})`, ellipse(0, 6, 4, 6, yellow ? '#fff08a' : '#fffbd8'))
      ) + ellipse(0, 0, 5, 5, yellow ? '#ec8d24' : '#e89923')
    );

  const useUnit = (id, x, y, w, h = w) =>
    `<use href="#${id}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;

  const svgBody =
    // 晴朗暖阳天空
    rect(0, 0, 1120, 760, grad('sky')) +
    // 暖阳与柔光晕
    ellipse(878, 108, 112, 112, 'rgba(255, 245, 178, 0.28)') +
    ellipse(878, 108, 72, 72, '#fff1ab') +
    // 蓬松白云
    repeat(8, () =>
      group(
        `translate(${rand() * 1080} ${30 + rand() * 200})`,
        ellipse(0, 0, 108, 23, 'rgba(255,255,255,0.62)') +
          ellipse(8, -19, 60, 29, 'rgba(255,255,255,0.62)')
      )
    ) +
    // 远山与中景丘陵（柔和低对比，突出前景角色与招牌）
    path('M0 470V271Q242 176 536 338Q929 110 1120 237V492Z', '#7eb886') +
    path('M0 462Q231 192 582 406Q848 234 1120 337V575H0Z', '#68a46c') +
    danceHall +
    // 庭院前景大草坪
    rect(0, 425, 1120, 355, '#91c945') +
    repeat(17, (i) => bush(i * 80, 450, 0.95 + rand() * 0.72)) +
    fence(-20, 378, 1.13) +
    repeat(15, (i) => bush(i * 83, 538, 0.72 + rand() * 0.42)) +
    // 蜿蜒暖色庭院小径
    path('M457 760Q847 556 502 513Q984 486 816 760Z', '#ecbf71') +
    repeat(80, () =>
      ellipse(rand() * 1120, 534 + rand() * 197, 8 + rand() * 22, 3, 'rgba(90,132,55,0.14)')
    ) +
    signPost +
    repeat(16, (i) => bush(i * 82, 800, 1.3 + rand() * 0.68)) +
    // 左侧前景：花生米守卫群像（露珠米 C 位、应援米、最强3500、米崽）
    useUnit('p6', -22, 422, 235, 235) +
    useUnit('p1', 274, 412, 230, 230) +
    useUnit('p0', 84, 344, 326, 326) +
    useUnit('p2', 390, 500, 188, 188) +
    // 右下小径：探头张望的经典路障僵尸
    useUnit('z-cone', 820, 496, 186, 236) +
    // 前景野花
    repeat(20, () =>
      flower(rand() * 1120, 704 + rand() * 54, 0.78 + rand() * 1.25, rand() < 0.5)
    );

  return `<svg viewBox="0 0 1120 760" aria-hidden="true">${svgBody}</svg>`;
}
