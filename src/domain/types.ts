export type ModId =
  | 'ricochet'
  | 'comet'
  | 'shockwall'
  | 'twin_bore'
  | 'singularity'
  | 'airflow'
  | 'phantom'
  | 'aegis'
  | 'parry_core'
  | 'glass_cannon'
  | 'overclock';

export type SynergyId =
  | 'metal_storm'
  | 'meteor_quake'
  | 'event_horizon'
  | 'aegis_overdrive';

export type StyleRank = 'D' | 'C' | 'B' | 'A' | 'S' | 'SS' | 'SSS';

export type EnemyKind = 'swarmer' | 'sniper' | 'brute' | 'splitter' | 'charger';

export type ArenaAnomaly = 'none' | 'low_drag' | 'super_bounce';

export type GamePhase = 'title' | 'wave' | 'pods' | 'gameover';

export type BonusPodId = 'bonus_power' | 'bonus_shield' | 'bonus_tempo';

export type OwnedMods = Partial<Record<ModId, number>>;

export interface ModDefinition {
  id: ModId;
  name: string;
  code: string;
  summary: string;
  color: string;
  cursed?: boolean;
}

export interface SynergyDefinition {
  id: SynergyId;
  pair: [ModId, ModId];
  name: string;
  summary: string;
  color: string;
}

export interface PlayerBuild {
  pelletCount: number;
  pelletBounces: number;
  ricochetBounceDamageBonus: number;
  damageMultiplier: number;
  driftDamageBonus: number;
  recoilMultiplier: number;
  dragRetention: number;
  maxSpeed: number;
  cometDuration: number;
  cometMomentumKeep: boolean;
  cometMomentumBoost: number;
  cometSlamRadiusBonus: number;
  shockwallOnBounce: boolean;
  shockwallRadius: number;
  shockwallDamage: number;
  singularityOnLastShell: boolean;
  singularityDuration: number;
  singularityRadius: number;
  singularityEndBurstDamage: number;
  airKillAmmoRefund: number;
  airKillSlowMoRefund: number;
  phantomSlowMoMark: boolean;
  phantomMarkRadius: number;
  phantomSlashDamage: number;
  aegisShieldEveryCombo: number;
  maxHp: number;
  parryRadius: number;
  parryAoE: boolean;
  parryDamageMult: number;
  chargeSpeedMultiplier: number;
  fireRateMultiplier: number;
  synergies: SynergyId[];
}

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  aimAngle: number;
  ammo: number;
  maxAmmo: number;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  cometTimer: number;
  shootCooldown: number;
  slowMoEnergy: number;
  muzzleFlashTimer: number;
  grounded: boolean;
  scaleX: number;
  scaleY: number;
  chargeTime: number;
  charging: boolean;
  portalCooldown: number;
  airKillStreak: number;
  overdriveInvulnTimer: number;
}

export interface Pellet {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  life: number;
  damage: number;
  bouncesLeft: number;
  bounceCount: number;
  pierceLeft: number;
  golden: boolean;
  isSingularitySeed: boolean;
  portalCooldown: number;
  hitEnemyIds: number[];
}

export interface RailBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
  life: number;
  maxLife: number;
  prismatic?: boolean;
}

export interface EnemyBullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  grazed: boolean;
  portalCooldown: number;
}

export interface ParriedOrb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  aoe: boolean;
  life: number;
}

export interface BlackHole {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  synergySlash: boolean;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  angle: number;
  chargeTimer: number;
  shootTimer: number;
  aimAngle: number;
  isBounty: boolean;
  phantomMarked: boolean;
  grazedCooldown: number;
  miniSplit?: boolean;
}

export interface BossNode {
  index: number;
  angleOffset: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  alive: boolean;
}

export interface Boss {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  coreHp: number;
  coreMaxHp: number;
  displayHp: number;
  hitFlash: number;
  spinAngle: number;
  nodes: BossNode[];
  attackState: 'idle' | 'laser_charge' | 'laser_fire' | 'spiral' | 'dash_charge' | 'dash';
  attackTimer: number;
  attackIndex: number;
  laserAngle: number;
  dashDirX: number;
  dashDirY: number;
  fireSubTimer: number;
}

export interface Bumper {
  x: number;
  y: number;
  radius: number;
  flash: number;
}

export interface CoverRail {
  x: number;
  y: number;
  w: number;
  h: number;
  flash: number;
}

export interface ExplosiveCore {
  id: number;
  x: number;
  y: number;
  radius: number;
  pulse: number;
  alive: boolean;
  respawnTimer: number;
}

export interface PortalPair {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  radius: number;
  flashA: number;
  flashB: number;
}

export interface UpgradePod {
  mod?: ModDefinition;
  bonus?: {
    id: BonusPodId;
    name: string;
    code: string;
    summary: string;
    color: string;
  };
  currentLevel: number;
  nextLevel: number;
  levelSummary: string;
  x: number;
  y: number;
  targetY: number;
  radius: number;
  bobPhase: number;
  armTimer: number;
  armDuration: number;
  hp: number;
  maxHp: number;
  regenTimer: number;
  hitFlash: number;
  shakeTimer: number;
  synergyPartner?: SynergyDefinition;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
  bounce: boolean;
  rotation: number;
  spin: number;
  shape: 'circle' | 'shard' | 'shell';
  clinked?: boolean;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  lineWidth: number;
  prismatic?: boolean;
}

export interface RibbonPoint {
  x: number;
  y: number;
  nx: number;
  ny: number;
  life: number;
  maxLife: number;
  intensity: number;
  breakBefore?: boolean;
}

export interface Afterimage {
  x: number;
  y: number;
  radius: number;
  angle: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingCallout {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface MuzzleLight {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}
