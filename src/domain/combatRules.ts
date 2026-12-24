import type { PlayerBuild } from './types';

export const SUPERSONIC_THRESHOLD = 650;
export const OVERCHARGE_MIN_SECONDS = 0.3;

export interface ShotParameters {
  shellsConsumed: number;
  pelletCount: number;
  pelletDamage: number;
  pelletPierce: number;
  recoilImpulse: number;
  cometDuration: number;
  isOvercharge: boolean;
  isSupersonic: boolean;
  railDamage: number;
}

export function computeShotParameters(params: {
  build: PlayerBuild;
  ammoAvailable: number;
  chargeTime: number;
  playerSpeed: number;
  isFever: boolean;
}): ShotParameters {
  const { build, ammoAvailable, chargeTime, playerSpeed, isFever } = params;
  const effectiveCharge = chargeTime * build.chargeSpeedMultiplier;
  const isOvercharge = effectiveCharge >= OVERCHARGE_MIN_SECONDS && ammoAvailable >= 2;
  const shellsConsumed = isOvercharge ? ammoAvailable : 1;
  const isSupersonic = playerSpeed >= SUPERSONIC_THRESHOLD || isFever;

  const momentumDamageMult = isSupersonic ? 1.5 : 1.0;
  const feverDamageMult = isFever ? 1.15 : 1.0;
  const pelletDamage = build.damageMultiplier * momentumDamageMult * feverDamageMult;
  const pelletPierce = (isSupersonic ? 1 : 0) + (isOvercharge ? 1 : 0);
  const pelletCount = isOvercharge
    ? build.pelletCount + shellsConsumed * 3
    : build.pelletCount;

  const baseRecoil = 860 * build.recoilMultiplier;
  const recoilImpulse = isOvercharge ? baseRecoil * 1.48 : baseRecoil;
  const cometDuration = isOvercharge ? build.cometDuration * 1.45 : build.cometDuration;
  const railDamage = isOvercharge
    ? shellsConsumed * 3.2 * build.damageMultiplier * momentumDamageMult
    : isFever
      ? 2.2 * build.damageMultiplier
      : 0;

  return {
    shellsConsumed,
    pelletCount,
    pelletDamage,
    pelletPierce,
    recoilImpulse,
    cometDuration,
    isOvercharge,
    isSupersonic,
    railDamage,
  };
}

export function isWithinParryCone(params: {
  playerX: number;
  playerY: number;
  aimAngle: number;
  bulletX: number;
  bulletY: number;
  parryRadius: number;
}): boolean {
  const dx = params.bulletX - params.playerX;
  const dy = params.bulletY - params.playerY;
  const dist = Math.hypot(dx, dy);
  if (dist > params.parryRadius || dist < 4) return false;

  const bulletAngle = Math.atan2(dy, dx);
  const diff = Math.abs(normalizeAngle(bulletAngle - params.aimAngle));
  return diff <= 0.72;
}

export function isBlockedByFrontShield(params: {
  enemyFacingAngle: number;
  hitFromX: number;
  hitFromY: number;
  enemyX: number;
  enemyY: number;
}): boolean {
  const incomingAngle = Math.atan2(params.hitFromY - params.enemyY, params.hitFromX - params.enemyX);
  const diff = Math.abs(normalizeAngle(incomingAngle - params.enemyFacingAngle));
  // 110 degree frontal shield arc (±55 deg ≈ 0.96 rad)
  return diff <= 0.96;
}

export function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
