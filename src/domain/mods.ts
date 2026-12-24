import type {
  BonusPodId,
  ModDefinition,
  ModId,
  OwnedMods,
  PlayerBuild,
  SynergyDefinition,
  SynergyId,
} from './types';

export const MAX_MOD_SLOTS = 4;
export const MAX_MOD_LEVEL = 6;

export const MOD_CATALOG: Record<ModId, ModDefinition> = {
  ricochet: {
    id: 'ricochet',
    name: '反弹霰弹',
    code: 'RICOCHET',
    summary: '弹丸撞墙弹跳并逐级增伤',
    color: '#ffd36e',
  },
  comet: {
    id: 'comet',
    name: '流星重锤',
    code: 'COMET',
    summary: '延长撞杀窗口 · 撞杀后持续加速',
    color: '#ff9642',
  },
  shockwall: {
    id: 'shockwall',
    name: '磁暴弹跳',
    code: 'SHOCKWALL',
    summary: '碰墙装弹释放震荡波清弹击飞',
    color: '#38e8ff',
  },
  twin_bore: {
    id: 'twin_bore',
    name: '双联重炮',
    code: 'TWIN BORE',
    summary: '大幅增加霰弹弹丸数与后坐力',
    color: '#ff6e52',
  },
  singularity: {
    id: 'singularity',
    name: '奇点末弹',
    code: 'SINGULARITY',
    summary: '末发弹着点生成吸附黑洞',
    color: '#c86bff',
  },
  airflow: {
    id: 'airflow',
    name: '超载漂移',
    code: 'AIRFLOW',
    summary: '高速击杀返弹回能并强化漂移伤害',
    color: '#5effb8',
  },
  phantom: {
    id: 'phantom',
    name: '时停斩影',
    code: 'PHANTOM',
    summary: '子弹时间擦身标记 · 退出瞬间齐爆',
    color: '#73b8ff',
  },
  aegis: {
    id: 'aegis',
    name: '共振护盾',
    code: 'AEGIS',
    summary: '高连击自动充能护盾并提升上限',
    color: '#46f0ff',
  },
  parry_core: {
    id: 'parry_core',
    name: '充能弹反',
    code: 'PARRY CORE',
    summary: '扩大弹反范围 · 反击弹自带连锁爆破',
    color: '#fff078',
  },
  glass_cannon: {
    id: 'glass_cannon',
    name: '玻璃大炮',
    code: 'CURSED',
    summary: '巨额全伤与蓄力加速 · 护盾上限 -1',
    color: '#ff3b5c',
    cursed: true,
  },
  overclock: {
    id: 'overclock',
    name: '失控超频',
    code: 'CURSED',
    summary: '极低阻力冰面漂移 · 后坐力与极速解禁',
    color: '#ff4f87',
    cursed: true,
  },
};

export const BONUS_POD_CATALOG: Record<
  BonusPodId,
  { id: BonusPodId; name: string; code: string; summary: string; color: string }
> = {
  bonus_power: {
    id: 'bonus_power',
    name: '火力超频',
    code: 'OVERDRIVE',
    summary: '永久全局伤害 +12%（无限叠加）',
    color: '#ffd36e',
  },
  bonus_shield: {
    id: 'bonus_shield',
    name: '护盾满充',
    code: 'OVERDRIVE',
    summary: '护盾全满 + 瞬间注满狂热能量',
    color: '#38e8ff',
  },
  bonus_tempo: {
    id: 'bonus_tempo',
    name: '极速装填',
    code: 'OVERDRIVE',
    summary: '永久射速与蓄力提速 +10%（无限叠加）',
    color: '#5effb8',
  },
};

export const SYNERGY_CATALOG: SynergyDefinition[] = [
  {
    id: 'metal_storm',
    pair: ['ricochet', 'twin_bore'],
    name: '金属风暴',
    summary: '反弹弹丸分裂 2 枚追踪电弧',
    color: '#ffe27a',
  },
  {
    id: 'meteor_quake',
    pair: ['comet', 'shockwall'],
    name: '陨星震荡',
    summary: '撞杀原地引爆超大磁暴清场',
    color: '#5cf2ff',
  },
  {
    id: 'event_horizon',
    pair: ['singularity', 'phantom'],
    name: '视界坍缩',
    summary: '黑洞结束触发范围十字瞬斩',
    color: '#e08cff',
  },
  {
    id: 'aegis_overdrive',
    pair: ['airflow', 'aegis'],
    name: '永动穹顶',
    summary: '高速漂移 3 连杀激活 3.5s 无限金身',
    color: '#7dffcf',
  },
];

export function getOwnedModIds(owned: OwnedMods): ModId[] {
  return (Object.keys(owned) as ModId[]).filter((id) => (owned[id] ?? 0) > 0);
}

export function getModLevel(owned: OwnedMods, id: ModId): number {
  return owned[id] ?? 0;
}

export function detectSynergies(owned: OwnedMods): SynergyId[] {
  const active: SynergyId[] = [];
  for (const syn of SYNERGY_CATALOG) {
    if (getModLevel(owned, syn.pair[0]) > 0 && getModLevel(owned, syn.pair[1]) > 0) {
      active.push(syn.id);
    }
  }
  return active;
}

export function findIncomingSynergy(
  owned: OwnedMods,
  candidate: ModId
): SynergyDefinition | undefined {
  if (getModLevel(owned, candidate) > 0) return undefined;
  return SYNERGY_CATALOG.find(
    (s) =>
      (s.pair[0] === candidate && getModLevel(owned, s.pair[1]) > 0) ||
      (s.pair[1] === candidate && getModLevel(owned, s.pair[0]) > 0)
  );
}

export function describeModLevelEffect(id: ModId, nextLevel: number): string {
  switch (id) {
    case 'ricochet':
      return `弹跳 ${1 + nextLevel} 次 · 弹跳增伤 +${(nextLevel - 1) * 12}%`;
    case 'comet':
      return `撞杀窗 ${(0.36 + nextLevel * 0.08).toFixed(2)}s · 撞杀加速`;
    case 'shockwall':
      return `震荡半径 ${125 + nextLevel * 28} · 伤害 ${(1.5 + nextLevel * 0.9).toFixed(1)}`;
    case 'twin_bore':
      return `霰弹 ${7 + nextLevel * 2} 发 · 后坐力 +${nextLevel * 6}%`;
    case 'singularity':
      return nextLevel >= 3
        ? `持续 ${(1.1 + nextLevel * 0.35).toFixed(1)}s · 坍缩爆破`
        : `黑洞持续 ${(1.1 + nextLevel * 0.35).toFixed(1)}s · 范围扩大`;
    case 'airflow':
      return `漂移返 ${nextLevel >= 4 ? 3 : 2} 弹 · 漂移伤害 +${(nextLevel - 1) * 8}%`;
    case 'phantom':
      return `标记范围 ${46 + nextLevel * 14} · 斩伤 ${(3.5 + nextLevel * 1.6).toFixed(1)}`;
    case 'aegis':
      return `每 ${Math.max(6, Math.round(15 - nextLevel * 1.5))} 连击回盾 · 上限 +${nextLevel >= 4 ? 2 : 1}`;
    case 'parry_core':
      return `弹反范围 ${170 + nextLevel * 24} · 爆破 ×${(1 + nextLevel * 0.25).toFixed(2)}`;
    case 'glass_cannon':
      return `全伤 ×${(1.35 + nextLevel * 0.28).toFixed(2)} · 护盾上限 -1`;
    case 'overclock':
      return `极速 ${1280 + nextLevel * 100} · 阻力骤降`;
  }
}

export interface BonusStacks {
  power: number;
  tempo: number;
}

export function computePlayerBuild(
  owned: OwnedMods,
  bonuses: BonusStacks = { power: 0, tempo: 0 }
): PlayerBuild {
  const lv = (id: ModId) => Math.min(MAX_MOD_LEVEL, Math.max(0, owned[id] ?? 0));

  const ric = lv('ricochet');
  const com = lv('comet');
  const shk = lv('shockwall');
  const twin = lv('twin_bore');
  const sing = lv('singularity');
  const air = lv('airflow');
  const phan = lv('phantom');
  const aeg = lv('aegis');
  const par = lv('parry_core');
  const glass = lv('glass_cannon');
  const ovc = lv('overclock');

  const aegisHpBonus = aeg >= 4 ? 2 : aeg >= 1 ? 1 : 0;
  const baseMaxHp = 3 + aegisHpBonus - (glass > 0 ? 1 : 0);

  const bonusPowerMult = 1 + bonuses.power * 0.12;
  const bonusTempoMult = 1 + bonuses.tempo * 0.1;

  return {
    pelletCount: 7 + twin * 2,
    pelletBounces: ric > 0 ? 1 + ric : 0,
    ricochetBounceDamageBonus: ric > 1 ? 1 + (ric - 1) * 0.12 : 1,
    damageMultiplier: (glass > 0 ? 1.35 + glass * 0.28 : 1.0) * bonusPowerMult,
    driftDamageBonus: air > 1 ? 1 + (air - 1) * 0.08 : 1,
    recoilMultiplier:
      (twin > 0 ? 1 + twin * 0.06 : 1) * (ovc > 0 ? 1.14 + ovc * 0.08 : 1),
    dragRetention: ovc > 0 ? Math.min(0.88, 0.56 + ovc * 0.05) : 0.34,
    maxSpeed: ovc > 0 ? 1280 + ovc * 100 : 1160,
    cometDuration: com > 0 ? 0.36 + com * 0.08 : 0.28,
    cometMomentumKeep: com > 0,
    cometMomentumBoost: com > 0 ? 1.08 + com * 0.03 : 1,
    cometSlamRadiusBonus: com > 1 ? (com - 1) * 6 : 0,
    shockwallOnBounce: shk > 0,
    shockwallRadius: shk > 0 ? 125 + shk * 28 : 0,
    shockwallDamage: shk > 0 ? 1.5 + shk * 0.9 : 0,
    singularityOnLastShell: sing > 0,
    singularityDuration: sing > 0 ? 1.1 + sing * 0.35 : 0,
    singularityRadius: sing > 0 ? 175 + sing * 26 : 0,
    singularityEndBurstDamage: sing >= 3 ? (sing - 2) * 2.2 : 0,
    airKillAmmoRefund: air >= 4 ? 3 : air >= 1 ? 2 : 1,
    airKillSlowMoRefund: air > 0 ? 0.24 + air * 0.06 : 0.2,
    phantomSlowMoMark: phan > 0,
    phantomMarkRadius: phan > 0 ? 46 + phan * 14 : 0,
    phantomSlashDamage: phan > 0 ? 3.5 + phan * 1.6 : 0,
    aegisShieldEveryCombo: aeg > 0 ? Math.max(6, Math.round(15 - aeg * 1.5)) : 0,
    maxHp: Math.max(1, baseMaxHp),
    parryRadius: par > 0 ? 170 + par * 24 : 145,
    parryAoE: par > 0,
    parryDamageMult: par > 0 ? 1 + par * 0.25 : 1,
    chargeSpeedMultiplier: (glass > 0 ? 1.15 + glass * 0.14 : 1.0) * bonusTempoMult,
    fireRateMultiplier: bonusTempoMult,
    synergies: detectSynergies(owned),
  };
}

export interface PodOffer {
  kind: 'mod' | 'bonus';
  mod?: ModDefinition;
  bonus?: (typeof BONUS_POD_CATALOG)[BonusPodId];
  currentLevel: number;
  nextLevel: number;
  levelSummary: string;
  synergyPartner?: SynergyDefinition;
}

export function drawUpgradeOffers(
  owned: OwnedMods,
  waveCompleted: number,
  count = 3,
  rng: () => number = Math.random
): PodOffer[] {
  const ownedIds = getOwnedModIds(owned);
  const slotsFull = ownedIds.length >= MAX_MOD_SLOTS;

  // Upgradeable owned mods (LV.1..LV.5 -> LV.2..LV.6)
  const upgradeableOwned = ownedIds
    .filter((id) => getModLevel(owned, id) < MAX_MOD_LEVEL)
    .map((id) => MOD_CATALOG[id]);

  // If all 4 slots are full AND all 4 are LV.6 MAX -> offer endless Overdrive Bonus Pods!
  if (slotsFull && upgradeableOwned.length === 0) {
    return Object.values(BONUS_POD_CATALOG).map((bonus) => ({
      kind: 'bonus',
      bonus,
      currentLevel: 0,
      nextLevel: 0,
      levelSummary: bonus.summary,
    }));
  }

  const pickedMods: ModDefinition[] = [];

  if (slotsFull) {
    // Slots capped at 4: strictly offer upgrades for currently owned mods
    const pool = [...upgradeableOwned];
    while (pickedMods.length < count && pool.length > 0) {
      const idx = Math.floor(rng() * pool.length);
      pickedMods.push(pool.splice(idx, 1)[0]);
    }
  } else {
    const allMods = Object.values(MOD_CATALOG);
    const unownedNormal = allMods.filter((m) => !m.cursed && getModLevel(owned, m.id) === 0);
    const unownedCursed = allMods.filter((m) => m.cursed && getModLevel(owned, m.id) === 0);

    // 1. Mix in an upgrade to an already-owned mod (~55% chance when at least 1 owned)
    if (upgradeableOwned.length > 0 && rng() < 0.6) {
      const idx = Math.floor(rng() * upgradeableOwned.length);
      pickedMods.push(upgradeableOwned[idx]);
    }

    // 2. Prioritize a synergy-completing new mod so player can build exciting pairs within 4 slots
    const synergyCandidate = unownedNormal.find(
      (m) => !pickedMods.some((p) => p.id === m.id) && findIncomingSynergy(owned, m.id) !== undefined
    );
    if (synergyCandidate && pickedMods.length < count && rng() < 0.72) {
      pickedMods.push(synergyCandidate);
    }

    // 3. Wave 2+ occasional cursed red pod
    if (waveCompleted >= 2 && unownedCursed.length > 0 && pickedMods.length < count && rng() < 0.42) {
      const idx = Math.floor(rng() * unownedCursed.length);
      pickedMods.push(unownedCursed[idx]);
    }

    // Fill remaining slots from unowned normal + remaining owned upgrades
    const filler = [...unownedNormal, ...upgradeableOwned].filter(
      (m) => !pickedMods.some((p) => p.id === m.id)
    );
    while (pickedMods.length < count && filler.length > 0) {
      const idx = Math.floor(rng() * filler.length);
      pickedMods.push(filler.splice(idx, 1)[0]);
    }
  }

  const offers: PodOffer[] = pickedMods.map((mod) => {
    const cur = getModLevel(owned, mod.id);
    const next = cur + 1;
    return {
      kind: 'mod',
      mod,
      currentLevel: cur,
      nextLevel: next,
      levelSummary: describeModLevelEffect(mod.id, next),
      synergyPartner: cur === 0 ? findIncomingSynergy(owned, mod.id) : undefined,
    };
  });

  // If fewer than 3 upgradeable mods remain (e.g. 2 slots already LV.6 MAX), pad with Overdrive Bonus Pods
  const bonuses = Object.values(BONUS_POD_CATALOG);
  let bonusIdx = 0;
  while (offers.length < count && bonusIdx < bonuses.length) {
    const bonus = bonuses[bonusIdx++];
    offers.push({
      kind: 'bonus',
      bonus,
      currentLevel: 0,
      nextLevel: 0,
      levelSummary: bonus.summary,
    });
  }

  return offers;
}
