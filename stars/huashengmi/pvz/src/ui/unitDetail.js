// 花生米大战僵尸 · 跨页面共享单位详情组件（图鉴 / 选卡 / 战斗详情共用单一数据源）
import { PLANTS, ZOMBIES, LEVEL_CONFIG, getPlantDescription, buildLevelDerivedMeta } from '../model/catalog.js';
import { renderIcon } from '../art/sprites.js';

const PLANT_TACTICS = {
  0: { scene: '开局发育、后排补经济', weak: '怕漏怪近身', combo: '前置睡衣盾保发育' },
  1: { scene: '前期单路防守与补刀', weak: '难独挡高血重甲', combo: '配睡衣盾或奶茶米' },
  2: { scene: '中后期路障与扎堆清场', weak: '费用高、攻速偏慢', combo: '配露珠米经济 + 奶茶米聚怪' },
  3: { scene: '拖延铁桶与高压路线', weak: '单体输出偏低', combo: '配最强3500或双应援米' },
  4: { scene: '前排卡位争取输出时间', weak: '无攻击能力、冷却长', combo: '后接应援米/奶茶米' },
  5: { scene: '危机救场、3×3 瞬清', weak: '一次性、冷却 20 秒', combo: '留给铁桶扎堆或大波' },
  6: { scene: '多怪纵队路线穿透输出', weak: '单怪性价比略低', combo: '配睡衣盾把僵尸聚成一排' },
  7: { scene: '后期防线稳控与击退', weak: '费用最高（225）', combo: '配奶茶米持续压退铁桶' },
  8: { scene: '繁忙路线边打边产露珠（实验）', weak: '无目标时不产露、单发伤害偏低', combo: '放主压路线配睡衣盾持续命中' },
};

const ZOMBIE_TACTICS = {
  basic: { weak: '总生命 140，无特殊抗性', counters: [1, 6], counterText: '单株应援米或米崽即可稳定击杀' },
  cone: { weak: '总生命 320，单射手消耗较慢', counters: [4, 2, 1], counterText: '前置睡衣盾或双射手 / 最强3500 集火' },
  bucket: { weak: '总生命 620、啃食 34/秒，怕减速与爆裂', counters: [4, 3, 5], counterText: '睡衣盾阻挡 + 奶茶米减速，危机时墨镜米爆裂' },
  rusher: { weak: '举牌蓄力 2 秒后高速冲刺，但怕阻挡与减速', counters: [4, 3], counterText: '前置睡衣盾可直接打断冲刺，或用奶茶米减速化解' },
};

export function getZombieCounterIds(zombieKey) {
  return ZOMBIE_TACTICS[zombieKey]?.counters || [];
}

export function renderPlantSummaryStrip(plant, liveUnit = null) {
  const hpText = liveUnit
    ? `生命 ${Math.max(0, Math.ceil(liveUnit.hp))}/${liveUnit.maxHp}`
    : `生命 ${plant.hp}`;
  const t = PLANT_TACTICS[plant.id] || { scene: '通用防守', combo: '灵活搭配' };
  return `
    <div class="info-icon">${renderIcon(plant.key)}</div>
    <div class="info-body">
      <div class="info-head">
        <strong>${plant.name}</strong>
        <span class="info-tag">${plant.role}</span>
        <span class="info-meta">消耗 ${plant.cost} · 冷却 ${plant.cooldown}s · ${hpText}</span>
      </div>
      <p class="info-desc">${getPlantDescription(plant)}</p>
      <div class="info-tactic">适用：${t.scene} ｜ 搭配：${t.combo}</div>
    </div>
  `;
}

export function renderZombieDetailBlock(zombieKey, levelMeta = buildLevelDerivedMeta(LEVEL_CONFIG)) {
  const z = ZOMBIES[zombieKey] || ZOMBIES.basic;
  const firstWave = levelMeta.enemyFirstWave.get(zombieKey);
  const t = ZOMBIE_TACTICS[zombieKey] || { weak: '常规来敌', counterText: '合理搭配火力与前排' };
  return `
    <div class="zd-head">
      <strong>${z.name}</strong>
      <span class="zd-badge">${z.trait}${firstWave ? ` · 第 ${firstWave} 波首现` : ''}</span>
    </div>
    <p class="zd-desc">${t.weak}。对策：${t.counterText}。</p>
  `;
}

export function renderAlmanacGridHtml(plantIds = PLANTS.map((p) => p.id), levelMeta = buildLevelDerivedMeta(LEVEL_CONFIG)) {
  const plantCards = plantIds
    .map((id) => PLANTS[id])
    .filter(Boolean)
    .map((p) => {
      const t = PLANT_TACTICS[p.id] || { scene: p.role, combo: '' };
      return `
        <div class="dex-item">
          <div class="dex-art">${renderIcon(p.key)}</div>
          <div class="dex-name">${p.name} · ${p.cost}</div>
          <div class="dex-role">${p.role}（冷却 ${p.cooldown}s / 血 ${p.hp}）</div>
          <div class="dex-desc">${getPlantDescription(p)}</div>
          <div class="dex-tip">搭配：${t.combo}</div>
        </div>
      `;
    })
    .join('');

  const zombieCards = levelMeta.enemyTypes
    .map((key) => ZOMBIES[key])
    .filter(Boolean)
    .map((z) => {
      const fw = levelMeta.enemyFirstWave.get(z.key);
      const t = ZOMBIE_TACTICS[z.key] || { weak: z.trait, counterText: z.desc };
      return `
        <div class="dex-item dex-zombie">
          <div class="dex-art dex-art-tall">${renderIcon(z.id)}</div>
          <div class="dex-name">${z.name}</div>
          <div class="dex-role">${z.trait}${fw ? ` · 第 ${fw} 波首现` : ''}</div>
          <div class="dex-desc">${t.counterText}</div>
        </div>
      `;
    })
    .join('');

  return { plantCards, zombieCards };
}
