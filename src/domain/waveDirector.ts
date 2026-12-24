import type { EnemyKind } from './types';

export interface WavePlan {
  wave: number;
  isBossWave: boolean;
  totalEnemies: number;
  spawnInterval: number;
  hpScale: number;
}

export function getWavePlan(wave: number): WavePlan {
  const isBossWave = wave % 5 === 0;
  const loopTier = Math.floor((wave - 1) / 5);
  const hpScale = 1 + loopTier * 0.35;

  if (isBossWave) {
    return {
      wave,
      isBossWave: true,
      totalEnemies: 0,
      spawnInterval: 99,
      hpScale,
    };
  }

  return {
    wave,
    isBossWave: false,
    totalEnemies: 5 + wave * 2,
    spawnInterval: Math.max(0.38, 1.05 - wave * 0.065),
    hpScale,
  };
}

export function pickEnemyKindForWave(wave: number, rng: () => number = Math.random): EnemyKind {
  const r = rng();
  if (wave === 1) {
    return r < 0.78 ? 'swarmer' : 'sniper';
  }
  if (wave === 2) {
    if (r < 0.48) return 'swarmer';
    if (r < 0.76) return 'sniper';
    return 'splitter';
  }
  if (wave === 3) {
    if (r < 0.32) return 'swarmer';
    if (r < 0.56) return 'sniper';
    if (r < 0.76) return 'splitter';
    return 'charger';
  }
  // Wave 4+ full roster
  if (r < 0.25) return 'swarmer';
  if (r < 0.45) return 'sniper';
  if (r < 0.64) return 'splitter';
  if (r < 0.82) return 'charger';
  return 'brute';
}

export function getEnemyBaseStats(kind: EnemyKind, hpScale: number): { radius: number; hp: number } {
  const table: Record<EnemyKind, { radius: number; hp: number }> = {
    swarmer: { radius: 18, hp: 2 },
    sniper: { radius: 21, hp: 3 },
    splitter: { radius: 22, hp: 3 },
    charger: { radius: 23, hp: 5 },
    brute: { radius: 29, hp: 7 },
  };
  const base = table[kind];
  return {
    radius: base.radius,
    hp: Math.max(2, Math.round(base.hp * hpScale)),
  };
}
