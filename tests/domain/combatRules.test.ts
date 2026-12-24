import { describe, expect, it } from 'vitest';
import { computeShotParameters, isBlockedByFrontShield, isWithinParryCone } from '@/domain/combatRules';
import { computePlayerBuild } from '@/domain/mods';

describe('Combat numerical balance rules', () => {
  it('boosts damage and pierce at supersonic velocity', () => {
    const build = computePlayerBuild({});
    const slowShot = computeShotParameters({
      build,
      ammoAvailable: 3,
      chargeTime: 0,
      playerSpeed: 200,
      isFever: false,
    });
    const fastShot = computeShotParameters({
      build,
      ammoAvailable: 3,
      chargeTime: 0,
      playerSpeed: 760,
      isFever: false,
    });

    expect(slowShot.isSupersonic).toBe(false);
    expect(fastShot.isSupersonic).toBe(true);
    expect(fastShot.pelletDamage).toBeCloseTo(slowShot.pelletDamage * 1.5);
    expect(fastShot.pelletPierce).toBe(1);
  });

  it('consumes remaining shells on Overcharge Blast with railbeam', () => {
    const build = computePlayerBuild({});
    const mega = computeShotParameters({
      build,
      ammoAvailable: 3,
      chargeTime: 0.4,
      playerSpeed: 100,
      isFever: false,
    });

    expect(mega.isOvercharge).toBe(true);
    expect(mega.shellsConsumed).toBe(3);
    expect(mega.railDamage).toBeGreaterThan(8);
    expect(mega.recoilImpulse).toBeGreaterThan(1200);
  });

  it('validates close-range shotgun parry cone accurately', () => {
    expect(
      isWithinParryCone({
        playerX: 100,
        playerY: 100,
        aimAngle: 0,
        bulletX: 200,
        bulletY: 110,
        parryRadius: 145,
      })
    ).toBe(true);

    expect(
      isWithinParryCone({
        playerX: 100,
        playerY: 100,
        aimAngle: 0,
        bulletX: 40,
        bulletY: 100,
        parryRadius: 145,
      })
    ).toBe(false);
  });

  it('blocks front attacks on Charger shield while allowing rear flanks', () => {
    // Enemy facing right (0 rad): shot from right (front) blocked, shot from left (back) passes
    expect(
      isBlockedByFrontShield({
        enemyFacingAngle: 0,
        enemyX: 200,
        enemyY: 200,
        hitFromX: 280,
        hitFromY: 205,
      })
    ).toBe(true);

    expect(
      isBlockedByFrontShield({
        enemyFacingAngle: 0,
        enemyX: 200,
        enemyY: 200,
        hitFromX: 120,
        hitFromY: 200,
      })
    ).toBe(false);
  });
});
