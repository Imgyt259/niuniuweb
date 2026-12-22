// 花生米大战僵尸 · 逻辑坐标系、冻结 1-3 基线 + 1-1/1-2 三关配置 + 独立实验守卫/来敌

export const CANVAS = {
  width: 1120,
  height: 760,
  gridX: 132,
  gridY: 152,
  cols: 9,
  rows: 5,
  cellW: 96,
  cellH: 106,
};

export const PLANTS = [
  {
    id: 0,
    key: 'p0',
    name: '露珠米',
    cost: 50,
    cooldown: 6,
    hp: 150,
    role: '产出幸福露珠',
    pal: 'gold',
    mechanics: {
      kind: 'producer',
      firstProduceSec: 7.5,
      produceIntervalSec: 14,
      produceAmount: 25,
    },
  },
  {
    id: 1,
    key: 'p1',
    name: '应援米',
    cost: 100,
    cooldown: 6,
    hp: 150,
    role: '星星应援连射',
    pal: 'rose',
    mechanics: {
      kind: 'shooter',
      projectileKind: 'star',
      color: '#ff8ec4',
      trail: '#ffd9ec',
      damage: 20,
      fireIntervalSec: 1.5,
      initialFireDelaySec: 0.65,
      projectileSpeed: 360,
      pierce: 1,
    },
  },
  {
    id: 2,
    key: 'p2',
    name: '最强3500',
    cost: 200,
    cooldown: 8.5,
    hp: 180,
    role: '高能爆裂重击',
    pal: 'flame',
    mechanics: {
      kind: 'shooter',
      projectileKind: 'orb',
      color: '#ff8a3d',
      trail: '#ffe09b',
      damage: 46,
      splashDamage: 20,
      splashRadiusPx: 62,
      fireIntervalSec: 2.0,
      initialFireDelaySec: 0.65,
      projectileSpeed: 340,
      pierce: 1,
    },
  },
  {
    id: 3,
    key: 'p3',
    name: '奶茶米',
    cost: 175,
    cooldown: 7.5,
    hp: 150,
    role: '波霸冰爽减速',
    pal: 'wave',
    mechanics: {
      kind: 'shooter',
      projectileKind: 'orb',
      color: '#7ee6f5',
      trail: '#d9ffff',
      damage: 20,
      chillDurationSec: 4.0,
      moveSlowMultiplier: 0.55,
      biteSlowMultiplier: 0.6,
      fireIntervalSec: 1.65,
      initialFireDelaySec: 0.65,
      projectileSpeed: 340,
      pierce: 1,
    },
  },
  {
    id: 4,
    key: 'p4',
    name: '睡衣盾',
    cost: 50,
    cooldown: 14,
    hp: 900,
    role: '纸巾盒高韧盾',
    pal: 'nuts',
    mechanics: {
      kind: 'wall',
    },
  },
  {
    id: 5,
    key: 'p5',
    name: '墨镜米',
    cost: 150,
    cooldown: 20,
    hp: 200,
    role: '抽象范围清场',
    pal: 'berry',
    mechanics: {
      kind: 'instant_burst',
      fuseSec: 0.45,
      explosionDamage: 500,
      radiusCols: 1.65,
      radiusRows: 1,
      burstLabel: '抽象爆裂！',
    },
  },
  {
    id: 6,
    key: 'p6',
    name: '米崽',
    cost: 125,
    cooldown: 7,
    hp: 160,
    role: '蓝格纹穿透波',
    pal: 'jade',
    mechanics: {
      kind: 'shooter',
      projectileKind: 'paw',
      color: '#7cc4f5',
      trail: '#d8f1ff',
      damage: 22,
      fireIntervalSec: 1.7,
      initialFireDelaySec: 0.65,
      projectileSpeed: 380,
      pierce: 3,
    },
  },
  {
    id: 7,
    key: 'p7',
    name: '黑胶米',
    cost: 225,
    cooldown: 9.5,
    hp: 180,
    role: '200%音浪击退',
    pal: 'shell',
    mechanics: {
      kind: 'shooter',
      projectileKind: 'note',
      color: '#ffe266',
      trail: '#fff7c2',
      damage: 34,
      knockbackPx: 32,
      fireIntervalSec: 1.75,
      initialFireDelaySec: 0.65,
      projectileSpeed: 350,
      pierce: 1,
    },
  },
  {
    id: 8,
    key: 'p8',
    name: '节拍米',
    cost: 125,
    cooldown: 7.5,
    hp: 150,
    role: '复合产露输出',
    pal: 'gold',
    experimental: true,
    mechanics: {
      kind: 'shooter',
      projectileKind: 'beat',
      color: '#ffd147',
      trail: '#fff6b8',
      damage: 14,
      fireIntervalSec: 2.0,
      initialFireDelaySec: 0.65,
      projectileSpeed: 350,
      pierce: 1,
      hitsPerDrop: 6,
      dropAmount: 25,
    },
  },
];

export function getAvailablePlants(experiments = {}) {
  return PLANTS.filter((p) => !p.experimental || Boolean(experiments.expBeatPlant));
}

export function getPlantById(id) {
  return PLANTS.find((p) => p.id === id) || null;
}

export function getPlantDescription(plant) {
  const m = plant.mechanics;
  if (!m) return '';
  if (m.kind === 'producer') {
    return `种下后约 ${m.firstProduceSec} 秒首次产露，之后每 ${m.produceIntervalSec} 秒产出 ${m.produceAmount} 滴幸福露珠。`;
  }
  if (m.kind === 'wall') {
    return `拥有 ${plant.hp} 高生命纸巾盒前排护盾，可稳稳卡住路障与铁桶为后排争取输出时间。`;
  }
  if (m.kind === 'instant_burst') {
    return `蓄力 ${m.fuseSec} 秒后爆裂，对上下相邻行且横向 ${m.radiusCols} 格内敌人造成 ${m.explosionDamage} 点伤害。`;
  }
  if (m.kind === 'shooter') {
    if (m.hitsPerDrop) {
      return `每 ${m.fireIntervalSec} 秒发射节拍弹（${m.damage} 伤），每累计 ${m.hitsPerDrop} 次有效命中产出 ${m.dropAmount} 露珠（无目标不产出）。`;
    }
    if (m.splashDamage) {
      return `每 ${m.fireIntervalSec} 秒发射火焰弹（${m.damage} 主伤），并对同行 ${m.splashRadiusPx} 像素内近邻溅射 ${m.splashDamage} 伤。`;
    }
    if (m.chillDurationSec) {
      const moveDrop = Math.round((1 - m.moveSlowMultiplier) * 100);
      const biteDrop = Math.round((1 - m.biteSlowMultiplier) * 100);
      return `每 ${m.fireIntervalSec} 秒发射冰波霸弹（${m.damage} 伤），${m.chillDurationSec} 秒内使目标移速降 ${moveDrop}%、啃食降 ${biteDrop}%。`;
    }
    if (m.pierce > 1) {
      return `每 ${m.fireIntervalSec} 秒发射蓝色爪印波（${m.damage} 伤），可穿透本行最多 ${m.pierce} 只僵尸。`;
    }
    if (m.knockbackPx) {
      return `每 ${m.fireIntervalSec} 秒发射金色音符弹（${m.damage} 伤），命中时将目标向后击退 ${m.knockbackPx} 像素。`;
    }
    return `每 ${m.fireIntervalSec} 秒直线发射粉色星星弹（${m.damage} 伤），攻守均衡的基础输出。`;
  }
  return '';
}

export const ZOMBIES = {
  basic: {
    id: 'z-basic',
    key: 'basic',
    name: '领带僵尸',
    hp: 140,
    speed: 20,
    biteDps: 30,
    trait: '普通 · 140 血',
    desc: '常规步速的基础来敌，无额外护甲，单株应援米可稳步消耗击杀。',
  },
  cone: {
    id: 'z-cone',
    key: 'cone',
    name: '路障僵尸',
    hp: 320,
    speed: 19,
    biteDps: 30,
    trait: '路障 · 320 血',
    desc: '总生命 320 的耐打来敌，单株基础射手较难独挡，建议双火力或睡衣盾拦截。',
  },
  bucket: {
    id: 'z-bucket',
    key: 'bucket',
    name: '铁桶僵尸',
    hp: 620,
    speed: 17.5,
    biteDps: 34,
    trait: '重甲 · 620 血',
    desc: '总生命 620 且啃食更猛（34/秒），建议睡衣盾阻挡 + 奶茶米减速或墨镜米清场。',
  },
  rusher: {
    id: 'z-rusher',
    key: 'rusher',
    name: '赶拍客',
    hp: 260,
    speed: 19,
    biteDps: 28,
    experimental: true,
    chargeIntervalSec: 7.5,
    chargeDurationSec: 2.0,
    sprintDurationSec: 2.2,
    sprintMultiplier: 2.3,
    trait: '蓄力冲刺 · 260 血',
    desc: '行进时举牌蓄力 2 秒后短暂高速冲刺；可用睡衣盾阻挡打断，或用奶茶米冰冻减速化解。',
  },
};

// ===== 三关演进配置（冻结原始 1-3，新增 1-1 与 1-2）=====
export const LEVELS = [
  {
    id: '1-1',
    index: 0,
    stageTitle: '开场排练',
    stageCode: '1 - 1',
    levelName: '开场排练　1 - 1',
    goalHint: '仅开放中间三路：练习露珠收入与首株补防',
    activeRows: [1, 2, 3],
    initialCash: 50,
    dewdropValue: 25,
    skyDropInterval: 10.5,
    firstSkyDropSec: 4.5,
    waves: [
      {
        wave: 1,
        spawns: [
          { time: 8.0, type: 'basic', row: 2 },
          { time: 18.0, type: 'basic', row: 1 },
          { time: 27.5, type: 'basic', row: 3 },
          { time: 36.0, type: 'basic', row: 2 },
        ],
      },
      {
        wave: 2,
        banner: '最后一波来袭！',
        spawns: [
          { time: 45.0, type: 'basic', row: 1 },
          { time: 46.8, type: 'basic', row: 3 },
          { time: 49.0, type: 'basic', row: 2 },
          { time: 52.0, type: 'basic', row: 2 },
        ],
      },
    ],
  },
  {
    id: '1-2',
    index: 1,
    stageTitle: '合拍练习',
    stageCode: '1 - 2',
    levelName: '合拍练习　1 - 2',
    goalHint: '开放五路：练习用睡衣盾前排争取输出时间',
    activeRows: [0, 1, 2, 3, 4],
    initialCash: 50,
    dewdropValue: 25,
    skyDropInterval: 10.5,
    firstSkyDropSec: 4.5,
    waves: [
      {
        wave: 1,
        spawns: [
          { time: 7.0, type: 'basic', row: 2 },
          { time: 15.0, type: 'basic', row: 0 },
          { time: 23.0, type: 'basic', row: 4 },
          { time: 30.0, type: 'cone', row: 2 },
        ],
      },
      {
        wave: 2,
        banner: '一大波僵尸正在靠近！',
        spawns: [
          { time: 39.0, type: 'basic', row: 1 },
          { time: 40.5, type: 'cone', row: 3 },
          { time: 43.0, type: 'basic', row: 0 },
          { time: 46.0, type: 'basic', row: 4 },
          { time: 49.0, type: 'cone', row: 2 },
        ],
      },
      {
        wave: 3,
        banner: '最后一波来袭！',
        spawns: [
          { time: 58.0, type: 'cone', row: 1 },
          { time: 59.5, type: 'basic', row: 3 },
          { time: 61.0, type: 'cone', row: 0 },
          { time: 62.8, type: 'basic', row: 4 },
          { time: 64.5, type: 'cone', row: 2 },
          { time: 66.5, type: 'basic', row: 1 },
          { time: 68.5, type: 'basic', row: 3 },
        ],
      },
    ],
  },
  {
    // 冻结的原始 1-3 基准配置（一字不改）
    id: '1-3',
    index: 2,
    stageTitle: '花生米练舞院',
    stageCode: '1 - 3',
    levelName: '花生米练舞院　1 - 3',
    goalHint: '正式演出：识别混合波次与铁桶重甲压力',
    activeRows: [0, 1, 2, 3, 4],
    initialCash: 50,
    dewdropValue: 25,
    skyDropInterval: 10.5,
    firstSkyDropSec: 4.5,
    waves: [
      {
        wave: 1,
        spawns: [
          { time: 6.5, type: 'basic', row: 2 },
          { time: 14.5, type: 'basic', row: 0 },
          { time: 21.5, type: 'basic', row: 4 },
          { time: 27.5, type: 'cone', row: 1 },
          { time: 32.0, type: 'basic', row: 3 },
          { time: 36.0, type: 'basic', row: 2 },
        ],
      },
      {
        wave: 2,
        banner: '一大波僵尸正在靠近！',
        spawns: [
          { time: 42.0, type: 'cone', row: 2 },
          { time: 43.2, type: 'basic', row: 0 },
          { time: 44.8, type: 'basic', row: 4 },
          { time: 47.0, type: 'cone', row: 3 },
          { time: 49.5, type: 'basic', row: 1 },
          { time: 52.0, type: 'cone', row: 0 },
          { time: 54.5, type: 'basic', row: 2 },
        ],
      },
      {
        wave: 3,
        spawns: [
          { time: 60.5, type: 'bucket', row: 2 },
          { time: 62.5, type: 'basic', row: 4 },
          { time: 65.0, type: 'cone', row: 1 },
          { time: 67.5, type: 'basic', row: 0 },
          { time: 70.0, type: 'cone', row: 3 },
          { time: 72.5, type: 'bucket', row: 4 },
          { time: 75.0, type: 'basic', row: 1 },
        ],
      },
      {
        wave: 4,
        banner: '最后一波来袭！',
        spawns: [
          { time: 81.0, type: 'bucket', row: 1 },
          { time: 82.0, type: 'cone', row: 3 },
          { time: 83.2, type: 'basic', row: 0 },
          { time: 84.5, type: 'bucket', row: 2 },
          { time: 85.8, type: 'cone', row: 4 },
          { time: 87.2, type: 'basic', row: 2 },
          { time: 88.8, type: 'cone', row: 0 },
          { time: 90.2, type: 'bucket', row: 3 },
          { time: 92.0, type: 'cone', row: 1 },
        ],
      },
    ],
  },
];

export const LEVEL_CONFIG = LEVELS[2]; // 兼容旧引用：默认指向冻结的 1-3

export function getLevelById(levelId) {
  return LEVELS.find((l) => l.id === levelId) || LEVELS[2];
}

// 按实验开关生成关卡出怪表（默认开关全关，严格保留冻结基线）
export function buildLevelDerivedMeta(levelConfig = LEVEL_CONFIG, experiments = {}) {
  const activeRowSet = new Set(levelConfig.activeRows || [0, 1, 2, 3, 4]);
  const useRusher = Boolean(experiments.expRusherEnemy);
  const schedule = [];

  for (const w of levelConfig.waves) {
    w.spawns.forEach((sp, spIdx) => {
      if (!activeRowSet.has(sp.row)) return;
      let enemyType = sp.type;
      // 仅当显式开启赶拍客实验时，在非首波中替换指定普通僵尸为赶拍客进行对照测试
      if (useRusher && w.wave >= 2 && sp.type === 'basic' && spIdx === 1) {
        enemyType = 'rusher';
      }
      schedule.push({
        time: sp.time,
        type: enemyType,
        row: sp.row,
        wave: w.wave,
        waveBanner: w.banner || '',
      });
    });
  }
  schedule.sort((a, b) => a.time - b.time);

  const totalSpawns = schedule.length;
  const seenBannerWave = new Set();
  const flags = [];
  const enemyFirstWave = new Map();

  schedule.forEach((item, idx) => {
    if (item.waveBanner && !seenBannerWave.has(item.wave)) {
      seenBannerWave.add(item.wave);
      item.banner = item.waveBanner;
      const ordinal = idx + 1;
      flags.push({
        wave: item.wave,
        ordinal,
        totalSpawns,
        pct: (ordinal / totalSpawns) * 100,
      });
    } else {
      item.banner = '';
    }

    if (!enemyFirstWave.has(item.type)) {
      enemyFirstWave.set(item.type, item.wave);
    }
  });

  return {
    schedule,
    totalSpawns,
    waveCount: levelConfig.waves.length,
    flags,
    enemyTypes: [...enemyFirstWave.keys()],
    enemyFirstWave,
    activeRows: [...activeRowSet].sort((a, b) => a - b),
  };
}

export const INITIAL_BATTLE_SNAPSHOT = {
  levelName: LEVEL_CONFIG.levelName,
  initialCash: LEVEL_CONFIG.initialCash,
  deck: [0, 1, 4, 3, 2, 5],
};
