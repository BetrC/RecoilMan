import { describe, expect, it } from 'vitest';
import {
  computePlayerBuild,
  detectSynergies,
  drawUpgradeOffers,
  MAX_MOD_LEVEL,
  MAX_MOD_SLOTS,
} from '@/domain/mods';
import type { OwnedMods } from '@/domain/types';

describe('4-slot 6-level MOD buildcraft and synergies', () => {
  it('computes clean balanced baseline build with no mods', () => {
    const build = computePlayerBuild({});
    expect(build.pelletCount).toBe(7);
    expect(build.pelletBounces).toBe(0);
    expect(build.maxHp).toBe(3);
    expect(build.synergies).toEqual([]);
  });

  it('scales mod stats cleanly from LV.1 through LV.6', () => {
    const lv1 = computePlayerBuild({ twin_bore: 1, ricochet: 1, shockwall: 1 });
    const lv6 = computePlayerBuild({ twin_bore: 6, ricochet: 6, shockwall: 6 });

    expect(lv1.pelletCount).toBe(9);
    expect(lv6.pelletCount).toBe(19);
    expect(lv1.pelletBounces).toBe(2);
    expect(lv6.pelletBounces).toBe(7);
    expect(lv6.shockwallRadius).toBeGreaterThan(lv1.shockwallRadius);
    expect(lv6.ricochetBounceDamageBonus).toBeGreaterThan(lv1.ricochetBounceDamageBonus);
  });

  it('activates synergy evolutions when matching pairs are collected', () => {
    expect(detectSynergies({ ricochet: 1, twin_bore: 2 })).toContain('metal_storm');
    expect(detectSynergies({ comet: 1, shockwall: 1 })).toContain('meteor_quake');
    expect(detectSynergies({ singularity: 3, phantom: 1 })).toContain('event_horizon');
    expect(detectSynergies({ airflow: 1, aegis: 1 })).toContain('aegis_overdrive');
  });

  it('never allows Glass Cannon cursed mod to drop maxHp below 1', () => {
    const build = computePlayerBuild({ glass_cannon: 6 });
    expect(build.maxHp).toBe(2);
    expect(build.damageMultiplier).toBeGreaterThan(2.5);
  });

  it('enforces the 4-slot cap and only offers upgrades once 4 mods are owned', () => {
    const fullSlots: OwnedMods = {
      ricochet: 2,
      twin_bore: 3,
      comet: 1,
      shockwall: 5,
    };
    const offers = drawUpgradeOffers(fullSlots, 8, 3, () => 0.4);
    expect(offers.length).toBe(3);
    for (const offer of offers) {
      expect(offer.kind).toBe('mod');
      expect(Object.keys(fullSlots)).toContain(offer.mod!.id);
      expect(offer.nextLevel).toBe(offer.currentLevel + 1);
      expect(offer.nextLevel).toBeLessThanOrEqual(MAX_MOD_LEVEL);
    }
    expect(MAX_MOD_SLOTS).toBe(4);
  });

  it('switches to endless Overdrive Bonus Pods once all 4 slots reach LV.6 MAX', () => {
    const maxed: OwnedMods = {
      ricochet: MAX_MOD_LEVEL,
      twin_bore: MAX_MOD_LEVEL,
      comet: MAX_MOD_LEVEL,
      shockwall: MAX_MOD_LEVEL,
    };
    const offers = drawUpgradeOffers(maxed, 25, 3);
    expect(offers.length).toBe(3);
    expect(offers.every((o) => o.kind === 'bonus')).toBe(true);
  });

  it('lowers zero-G drag and raises maxSpeed when Overclock cursed mod is equipped', () => {
    const base = computePlayerBuild({});
    const overclocked = computePlayerBuild({ overclock: 3 });
    expect(overclocked.dragRetention).toBeGreaterThan(base.dragRetention);
    expect(overclocked.maxSpeed).toBeGreaterThan(base.maxSpeed);
  });
});
