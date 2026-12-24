import { PunchAudio } from '@/audio/punchAudio';
import { buildRandomArena, pickWaveAnomaly } from '@/domain/arenaLayouts';
import {
  computeShotParameters,
  isBlockedByFrontShield,
  isWithinParryCone,
  SUPERSONIC_THRESHOLD,
} from '@/domain/combatRules';
import {
  computePlayerBuild,
  drawUpgradeOffers,
  MAX_MOD_LEVEL,
  SYNERGY_CATALOG,
  type BonusStacks,
} from '@/domain/mods';
import { StyleMeter, type StyleActionKind } from '@/domain/styleMeter';
import type {
  Afterimage,
  ArenaAnomaly,
  BlackHole,
  Boss,
  Bumper,
  CoverRail,
  Enemy,
  EnemyBullet,
  EnemyKind,
  ExplosiveCore,
  FloatingCallout,
  GamePhase,
  OwnedMods,
  ParriedOrb,
  Particle,
  Pellet,
  Player,
  PlayerBuild,
  PortalPair,
  RailBeam,
  RibbonPoint,
  Shockwave,
  UpgradePod,
} from '@/domain/types';
import { getEnemyBaseStats, getWavePlan, pickEnemyKindForWave } from '@/domain/waveDirector';
import { VisualEffectsLayer } from '@/render/effects';
import { renderFrame } from '@/render/renderer';
import { triggerHaptic } from '@/ui/haptics';
import { HudView } from '@/ui/hud';

const PELLET_SPEED = 1520;
const PELLET_SPREAD = 0.24;
const ARENA_MARGIN = 22;
const DRIFT_KILL_SPEED = 240;
const MIN_VIRTUAL_WIDTH = 1120;
const MIN_VIRTUAL_HEIGHT = 720;

export class RecoilEngine {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly audio = new PunchAudio();
  private readonly style = new StyleMeter();
  private readonly hud: HudView;
  private readonly effects: VisualEffectsLayer;

  private width = 1280;
  private height = MIN_VIRTUAL_HEIGHT;
  private viewScale = 1;
  private dpr = Math.min(window.devicePixelRatio || 1, 2);

  private phase: GamePhase = 'title';
  private anomaly: ArenaAnomaly = 'none';
  private ownedMods: OwnedMods = {};
  private bonusStacks: BonusStacks = { power: 0, tempo: 0 };
  private build: PlayerBuild = computePlayerBuild({});

  private player!: Player;
  private pellets: Pellet[] = [];
  private railBeams: RailBeam[] = [];
  private enemyBullets: EnemyBullet[] = [];
  private parriedOrbs: ParriedOrb[] = [];
  private enemies: Enemy[] = [];
  private boss: Boss | null = null;
  private bumpers: Bumper[] = [];
  private rails: CoverRail[] = [];
  private cores: ExplosiveCore[] = [];
  private portals: PortalPair | null = null;
  private blackHoles: BlackHole[] = [];
  private pods: UpgradePod[] = [];
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private afterimages: Afterimage[] = [];
  private ribbonTrail: RibbonPoint[] = [];
  private callouts: FloatingCallout[] = [];

  private mouseX = 640;
  private mouseY = 360;
  private slowMoHeld = false;
  private slowMoActive = false;
  private slowMoBlend = 0;

  private score = 0;
  private combo = 0;
  private maxCombo = 1;
  private comboTimer = 0;
  private aegisComboProgress = 0;
  private wave = 0;
  private enemiesRemainingToSpawn = 0;
  private spawnTimer = 0;
  private currentHpScale = 1;
  private nextWaveDelay = 0;
  private shotsFiredTotal = 0;
  private nextEntityId = 1;

  private hitStopTimer = 0;
  private shakeTrauma = 0;
  private camKickX = 0;
  private camKickY = 0;
  private wallFlash = { top: 0, bottom: 0, left: 0, right: 0 };
  private afterimageTimer = 0;
  private elapsed = 0;
  private lastTimestamp = 0;
  private portalBurstTimer = 0;
  private bumperBurstTimer = 0;
  private reticleBloom = 0;
  private ribbonBreakNext = false;
  private touchMode = false;
  private lastTouchTime = 0;
  private aimTouchId: number | null = null;
  private slowMoTouchId: number | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.effects = new VisualEffectsLayer(this.width, this.height);
    this.hud = new HudView({
      onRestart: () => {
        this.audio.unlock();
        this.resetToWaveOne();
      },
      onToggleMute: () => {
        this.audio.unlock();
        return this.audio.toggleMute();
      },
    });

    this.resize();
    this.setupTitleArena();
    this.bindInputs();
  }

  start(): void {
    this.lastTimestamp = performance.now();
    requestAnimationFrame(this.loop);
  }

  private setupTitleArena(): void {
    this.clearEntities();
    this.ownedMods = {};
    this.bonusStacks = { power: 0, tempo: 0 };
    this.build = computePlayerBuild({});
    this.style.reset();
    this.phase = 'title';
    this.wave = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 1;
    this.aegisComboProgress = 0;
    this.shotsFiredTotal = 0;
    this.anomaly = 'none';
    this.boss = null;
    this.bumpers = [];
    this.rails = [];
    this.cores = [];
    this.portals = null;
    this.effects.clearDecals();
    this.hud.hideGameOver();
    this.hud.fadeControlsHint(false);

    this.player = this.createPlayer();
    this.syncHud();
  }

  private resetToWaveOne(): void {
    this.setupTitleArena();
    this.audio.startBgm();
    this.beginWave(1);
  }

  private createPlayer(): Player {
    return {
      x: this.width * 0.5,
      y: this.height * 0.68,
      vx: 0,
      vy: 0,
      radius: 17,
      aimAngle: -Math.PI / 2,
      ammo: 3,
      maxAmmo: 3,
      hp: this.build.maxHp,
      maxHp: this.build.maxHp,
      invulnTimer: this.phase === 'title' ? 0 : 1.0,
      cometTimer: 0,
      shootCooldown: 0,
      slowMoEnergy: 1,
      muzzleFlashTimer: 0,
      grounded: false,
      scaleX: 1,
      scaleY: 1,
      chargeTime: 0,
      charging: false,
      portalCooldown: 0,
      airKillStreak: 0,
      overdriveInvulnTimer: 0,
    };
  }

  private clearEntities(): void {
    this.pellets = [];
    this.railBeams = [];
    this.enemyBullets = [];
    this.parriedOrbs = [];
    this.enemies = [];
    this.blackHoles = [];
    this.pods = [];
    this.particles = [];
    this.shockwaves = [];
    this.afterimages = [];
    this.ribbonTrail = [];
    this.callouts = [];
  }

  private resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const screenW = Math.max(1, window.visualViewport?.width ?? window.innerWidth);
    const screenH = Math.max(1, window.visualViewport?.height ?? window.innerHeight);

    const prevW = this.width;
    const prevH = this.height;

    // Dual-constraint virtual viewport guarantees >= 1120 width AND >= 720 height
    // on every screen ratio (tiny 568x320, 22:9 ultra-wide, 4:3 tablet, 1:1 foldable, 4K desktop)
    // with zero black bars and consistent physical speed & obstacle clearances.
    this.viewScale = Math.min(screenW / MIN_VIRTUAL_WIDTH, screenH / MIN_VIRTUAL_HEIGHT);
    this.width = screenW / this.viewScale;
    this.height = screenH / this.viewScale;

    this.canvas.width = Math.floor(screenW * this.dpr);
    this.canvas.height = Math.floor(screenH * this.dpr);
    this.effects.resize(Math.ceil(this.width), Math.ceil(this.height));

    if (this.player && prevW > 0 && prevH > 0 && (Math.abs(prevW - this.width) > 2 || Math.abs(prevH - this.height) > 2)) {
      this.remapEntitiesAfterResize(prevW, prevH, this.width, this.height);
    }
  }

  private remapEntitiesAfterResize(prevW: number, prevH: number, nextW: number, nextH: number): void {
    const sx = nextW / prevW;
    const sy = nextH / prevH;
    const clampX = (x: number, pad: number) => Math.max(ARENA_MARGIN + pad, Math.min(nextW - ARENA_MARGIN - pad, x));
    const clampY = (y: number, pad: number) => Math.max(ARENA_MARGIN + pad, Math.min(nextH - ARENA_MARGIN - pad, y));

    this.player.x = clampX(this.player.x * sx, this.player.radius);
    this.player.y = clampY(this.player.y * sy, this.player.radius);

    for (const b of this.bumpers) {
      b.x = clampX(b.x * sx, b.radius + 20);
      b.y = clampY(b.y * sy, b.radius + 20);
    }
    for (const r of this.rails) {
      const cx = (r.x + r.w / 2) * sx;
      const cy = (r.y + r.h / 2) * sy;
      r.x = clampX(cx, r.w / 2 + 12) - r.w / 2;
      r.y = clampY(cy, r.h / 2 + 12) - r.h / 2;
    }
    for (const core of this.cores) {
      core.x = clampX(core.x * sx, core.radius + 24);
      core.y = clampY(core.y * sy, core.radius + 24);
    }
    if (this.portals) {
      this.portals.ax = clampX(this.portals.ax * sx, this.portals.radius + 24);
      this.portals.ay = clampY(this.portals.ay * sy, this.portals.radius + 24);
      this.portals.bx = clampX(this.portals.bx * sx, this.portals.radius + 24);
      this.portals.by = clampY(this.portals.by * sy, this.portals.radius + 24);
    }
    for (const e of this.enemies) {
      e.x = clampX(e.x * sx, e.radius);
      e.y = clampY(e.y * sy, e.radius);
    }
    for (const pod of this.pods) {
      pod.x = clampX(pod.x * sx, pod.radius + 20);
      pod.y = clampY(pod.y * sy, pod.radius + 20);
      pod.targetY = clampY(pod.targetY * sy, pod.radius + 20);
    }
    if (this.boss) {
      this.boss.x = clampX(this.boss.x * sx, this.boss.radius + 40);
      this.boss.y = clampY(this.boss.y * sy, this.boss.radius + 40);
    }
  }

  private toWorldX(clientX: number): number {
    return clientX / this.viewScale;
  }

  private toWorldY(clientY: number): number {
    return clientY / this.viewScale;
  }

  private enableTouchMode(): void {
    this.lastTouchTime = performance.now();
    if (!this.touchMode) {
      this.touchMode = true;
      document.body.classList.add('touch-mode');
    }
  }

  private beginPrimaryFirePress(): void {
    if (this.phase === 'gameover') return;
    if (this.player.ammo <= 0 && this.player.overdriveInvulnTimer <= 0) {
      this.audio.playDryClick();
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.14);
      this.spawnCallout(this.player.x, this.player.y - 32, '空仓！碰墙装弹', '#ff6b7b', 0.9);
      return;
    }
    if (this.player.ammo >= 2 || this.player.overdriveInvulnTimer > 0) {
      this.player.charging = true;
      this.player.chargeTime = 0;
    } else {
      this.fireShot(0);
    }
  }

  private releasePrimaryFirePress(): void {
    if (!this.player.charging) return;
    const held = this.player.chargeTime;
    this.player.charging = false;
    this.player.chargeTime = 0;
    if (this.phase !== 'gameover') {
      this.fireShot(held);
    }
  }

  private bindInputs(): void {
    const handleViewportResize = () => this.resize();
    window.addEventListener('resize', handleViewportResize);
    window.addEventListener('orientationchange', () => {
      window.setTimeout(handleViewportResize, 120);
    });
    window.visualViewport?.addEventListener('resize', handleViewportResize);
    window.addEventListener('mousemove', (e) => {
      if (this.touchMode && performance.now() - this.lastTouchTime < 600) return;
      this.mouseX = this.toWorldX(e.clientX);
      this.mouseY = this.toWorldY(e.clientY);
    });

    window.addEventListener('mousedown', (e) => {
      if (this.touchMode && performance.now() - this.lastTouchTime < 600) return;
      this.audio.unlock();
      if (this.phase === 'gameover') return;
      if (e.button === 0) {
        this.beginPrimaryFirePress();
      } else if (e.button === 2) {
        this.slowMoHeld = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (this.touchMode && performance.now() - this.lastTouchTime < 600) return;
      if (e.button === 0) {
        this.releasePrimaryFirePress();
      } else if (e.button === 2) {
        this.slowMoHeld = false;
      }
    });

    // Dedicated left-thumb Slow-Mo button for mobile touchscreen play
    const slowMoBtn = document.getElementById('btn-touch-slowmo')!;
    slowMoBtn.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.enableTouchMode();
        this.audio.unlock();
        if (this.slowMoTouchId === null && e.changedTouches.length > 0) {
          this.slowMoTouchId = e.changedTouches[0].identifier;
          this.slowMoHeld = true;
          slowMoBtn.classList.add('active');
          triggerHaptic(10);
        }
      },
      { passive: false }
    );

    const endSlowMoTouch = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.slowMoTouchId) {
          this.slowMoTouchId = null;
          this.slowMoHeld = false;
          slowMoBtn.classList.remove('active');
        }
      }
    };
    slowMoBtn.addEventListener('touchend', endSlowMoTouch, { passive: false });
    slowMoBtn.addEventListener('touchcancel', endSlowMoTouch, { passive: false });

    // Multi-touch canvas aiming, tap-to-blast, and hold-drag-to-overcharge
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        this.enableTouchMode();
        this.audio.unlock();
        if (this.phase === 'gameover') return;
        for (const t of Array.from(e.changedTouches)) {
          if (this.aimTouchId === null) {
            this.aimTouchId = t.identifier;
            this.mouseX = this.toWorldX(t.clientX);
            this.mouseY = this.toWorldY(t.clientY);
            this.beginPrimaryFirePress();
            break;
          }
        }
      },
      { passive: false }
    );

    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        this.lastTouchTime = performance.now();
        for (const t of Array.from(e.changedTouches)) {
          if (t.identifier === this.aimTouchId) {
            this.mouseX = this.toWorldX(t.clientX);
            this.mouseY = this.toWorldY(t.clientY);
            break;
          }
        }
      },
      { passive: false }
    );

    const endAimTouch = (e: TouchEvent) => {
      e.preventDefault();
      this.lastTouchTime = performance.now();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.aimTouchId) {
          this.mouseX = this.toWorldX(t.clientX);
          this.mouseY = this.toWorldY(t.clientY);
          this.aimTouchId = null;
          this.releasePrimaryFirePress();
          break;
        }
      }
    };
    this.canvas.addEventListener('touchend', endAimTouch, { passive: false });
    this.canvas.addEventListener('touchcancel', endAimTouch, { passive: false });

    window.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        this.audio.unlock();
        this.slowMoHeld = true;
      } else if (e.code === 'KeyR') {
        this.audio.unlock();
        this.resetToWaveOne();
      } else if (e.code === 'KeyM') {
        this.audio.unlock();
        const muted = this.audio.toggleMute();
        this.hud.setMutedVisual(muted);
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        this.slowMoHeld = false;
      }
    });
  }

  private beginWave(waveNum: number): void {
    this.phase = 'wave';
    this.wave = waveNum;
    this.pods = [];
    this.enemyBullets = [];
    this.effects.fadeDecalsSlightly();

    // Generate a fresh random arena layout once per run and keep it continuous across waves
    if (this.bumpers.length === 0 && this.portals === null) {
      const layout = buildRandomArena(this.width, this.height);
      this.bumpers = layout.bumpers;
      this.rails = layout.rails;
      this.cores = layout.cores;
      this.portals = layout.portals;
    }
    this.anomaly = pickWaveAnomaly(waveNum);

    const plan = getWavePlan(waveNum);
    this.currentHpScale = plan.hpScale;

    if (plan.isBossWave) {
      this.enemiesRemainingToSpawn = 0;
      this.spawnBoss(plan.hpScale);
      this.spawnCallout(this.width / 2, this.height * 0.22, 'BOSS: 星核裁决者', '#ff4f87', 1.5);
    } else {
      this.boss = null;
      this.enemiesRemainingToSpawn = plan.totalEnemies;
      this.spawnTimer = 0.15;
      const anomalyText =
        this.anomaly === 'low_drag'
          ? ' · 零阻冰面'
          : this.anomaly === 'super_bounce'
            ? ' · 超弹壁垒'
            : '';
      this.spawnCallout(
        this.width / 2,
        this.height * 0.24,
        `WAVE ${waveNum}${anomalyText}`,
        '#38e8ff',
        1.3
      );
    }
    this.syncHud();
  }

  private spawnBoss(hpScale: number): void {
    const nodeHp = Math.round(12 * hpScale);
    const coreHp = Math.round(22 * hpScale);
    this.boss = {
      x: this.width * 0.5,
      y: this.height * 0.3,
      vx: 0,
      vy: 0,
      radius: 56,
      coreHp,
      coreMaxHp: coreHp,
      displayHp: coreHp + nodeHp * 3,
      hitFlash: 0,
      spinAngle: 0,
      nodes: [0, 1, 2].map((i) => ({
        index: i,
        angleOffset: (Math.PI * 2 * i) / 3,
        hp: nodeHp,
        maxHp: nodeHp,
        hitFlash: 0,
        alive: true,
      })),
      attackState: 'idle',
      attackTimer: 1.5,
      attackIndex: 0,
      laserAngle: 0,
      dashDirX: 0,
      dashDirY: 0,
      fireSubTimer: 0,
    };
  }

  private spawnUpgradePods(): void {
    this.phase = 'pods';
    this.enemyBullets = [];
    this.boss = null;

    const offers = drawUpgradeOffers(this.ownedMods, this.wave, 3);
    if (offers.length === 0) {
      this.nextWaveDelay = 0.25;
      return;
    }

    const spacing = Math.min(265, (this.width - 200) / Math.max(1, offers.length));
    const startX = this.width * 0.5 - ((offers.length - 1) * spacing) / 2;
    this.pods = offers.map((offer, idx) => {
      const px = startX + idx * spacing;
      let targetY = this.height * 0.34 + (idx === 1 ? -28 : 16);
      const isBadPodSpot = (x: number, y: number): boolean => {
        if (Math.hypot(this.player.x - x, this.player.y - y) < 135) return true;
        for (const b of this.bumpers) {
          if (Math.hypot(b.x - x, b.y - y) < b.radius + 64) return true;
        }
        for (const r of this.rails) {
          const cx = Math.max(r.x, Math.min(x, r.x + r.w));
          const cy = Math.max(r.y, Math.min(y, r.y + r.h));
          if (Math.hypot(cx - x, cy - y) < 62) return true;
        }
        if (this.portals) {
          if (Math.hypot(this.portals.ax - x, this.portals.ay - y) < 88) return true;
          if (Math.hypot(this.portals.bx - x, this.portals.by - y) < 88) return true;
        }
        return false;
      };
      if (isBadPodSpot(px, targetY)) {
        const candidates = [this.height * 0.24, this.height * 0.5, this.height * 0.72, this.height * 0.36];
        for (const cy of candidates) {
          if (!isBadPodSpot(px, cy)) {
            targetY = cy;
            break;
          }
        }
      }
      return {
        mod: offer.mod,
        bonus: offer.bonus,
        currentLevel: offer.currentLevel,
        nextLevel: offer.nextLevel,
        levelSummary: offer.levelSummary,
        x: px,
        y: targetY - 120,
        targetY,
        radius: 46,
        bobPhase: idx * 2.1,
        armTimer: 0.85,
        armDuration: 0.85,
        hp: 4,
        maxHp: 4,
        regenTimer: 0,
        hitFlash: 0,
        shakeTimer: 0,
        synergyPartner: offer.synergyPartner,
      };
    });

    this.spawnCallout(
      this.width / 2,
      this.height * 0.15,
      '芯片舱展开中 · 瞄准轰碎或疾冲撞碎吸收',
      '#ffd36e',
      1.12
    );
    this.syncHud();
  }

  private damageUpgradePod(pod: UpgradePod, amount: number): boolean {
    if (this.phase !== 'pods' || pod.armTimer > 0) return false;
    pod.hp -= amount;
    pod.hitFlash = 0.09;
    pod.shakeTimer = 0.14;
    pod.regenTimer = 0.65;

    if (pod.hp <= 0) {
      this.claimUpgradePod(pod);
      return true;
    }

    const accent = pod.mod?.color ?? pod.bonus?.color ?? '#ffd36e';
    this.audio.playShellClink();
    this.spawnBurstShards(pod.x, pod.y, 4, accent, 180);
    return false;
  }

  private claimUpgradePod(pod: UpgradePod): void {
    if (this.phase !== 'pods') return;

    const prevSynergies = new Set(this.build.synergies);
    let accent = '#ffd36e';
    let calloutTitle = '';

    if (pod.mod) {
      const nextLv = Math.min(MAX_MOD_LEVEL, (this.ownedMods[pod.mod.id] ?? 0) + 1);
      this.ownedMods[pod.mod.id] = nextLv;
      accent = pod.mod.color;
      calloutTitle =
        nextLv === 1
          ? `已装配 · ${pod.mod.name} LV.1`
          : nextLv >= MAX_MOD_LEVEL
            ? `★ 满级进化 · ${pod.mod.name} MAX!`
            : `芯片升级 · ${pod.mod.name} LV.${nextLv}`;
    } else if (pod.bonus) {
      accent = pod.bonus.color;
      if (pod.bonus.id === 'bonus_power') {
        this.bonusStacks.power += 1;
        calloutTitle = `火力超频 ×${this.bonusStacks.power} (+12% 全伤)`;
      } else if (pod.bonus.id === 'bonus_tempo') {
        this.bonusStacks.tempo += 1;
        calloutTitle = `极速装填 ×${this.bonusStacks.tempo} (+10% 射速)`;
      } else {
        this.player.hp = this.player.maxHp;
        this.style.record('parry');
        this.style.record('parry');
        calloutTitle = '护盾全满 · 狂热注能!';
      }
    }

    const prevMaxHp = this.player.maxHp;
    this.build = computePlayerBuild(this.ownedMods, this.bonusStacks);
    this.player.maxHp = this.build.maxHp;
    if (this.player.maxHp > prevMaxHp) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + (this.player.maxHp - prevMaxHp));
    } else {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp);
    }

    this.player.ammo = this.player.maxAmmo;
    this.player.slowMoEnergy = 1;

    // Check newly unlocked Synergy Evolution
    const newSynergyId = this.build.synergies.find((s) => !prevSynergies.has(s));
    const newSynergy = newSynergyId
      ? SYNERGY_CATALOG.find((s) => s.id === newSynergyId)
      : undefined;

    this.hitStopTimer = newSynergy ? 0.075 : 0.045;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + (newSynergy ? 0.85 : 0.52));
    this.effects.punchChromatic(newSynergy ? 0.95 : 0.55);
    this.audio.playModPick(Boolean(newSynergy));
    triggerHaptic(newSynergy ? [25, 18, 45] : 22);

    this.shockwaves.push({
      x: pod.x,
      y: pod.y,
      radius: pod.radius,
      maxRadius: newSynergy ? 320 : 210,
      color: newSynergy ? '#ffe27a' : accent,
      life: 0,
      maxLife: 0.36,
      lineWidth: 6,
      prismatic: Boolean(newSynergy),
    });
    this.spawnBurstShards(pod.x, pod.y, 24, accent, 440);

    for (const other of this.pods) {
      if (other !== pod) {
        this.spawnBurstShards(other.x, other.y, 8, '#667799', 180);
      }
    }
    this.pods = [];

    if (newSynergy) {
      this.spawnCallout(
        this.width / 2,
        this.height * 0.42,
        `★ 协同进化：${newSynergy.name}！`,
        '#ffe27a',
        1.55
      );
    } else {
      this.spawnCallout(pod.x, pod.y - 20, calloutTitle, accent, 1.22);
    }

    // Start spawning the next wave immediately in-place without switching arenas
    this.nextWaveDelay = 0.18;
    this.syncHud();
  }

  private fireShot(chargeTime: number): void {
    if (this.player.shootCooldown > 0) return;

    const freeAmmo = this.player.overdriveInvulnTimer > 0;
    if (this.player.ammo <= 0 && !freeAmmo) {
      this.audio.playDryClick();
      return;
    }

    const angle = Math.atan2(this.mouseY - this.player.y, this.mouseX - this.player.x);
    this.player.aimAngle = angle;

    const speed = Math.hypot(this.player.vx, this.player.vy);
    const shot = computeShotParameters({
      build: this.build,
      ammoAvailable: freeAmmo ? this.player.maxAmmo : this.player.ammo,
      chargeTime,
      playerSpeed: speed,
      isFever: this.style.isFever(),
    });

    if (!freeAmmo) {
      this.player.ammo = Math.max(0, this.player.ammo - shot.shellsConsumed);
    }
    const isLastShell = !freeAmmo && this.player.ammo === 0;

    this.player.shootCooldown = (shot.isOvercharge ? 0.16 : 0.11) / this.build.fireRateMultiplier;
    this.player.cometTimer = shot.cometDuration;
    this.player.muzzleFlashTimer = shot.isOvercharge ? 0.13 : 0.085;
    this.player.grounded = false;
    this.player.scaleX = shot.isOvercharge ? 1.48 : 1.32;
    this.player.scaleY = shot.isOvercharge ? 0.65 : 0.74;

    this.shotsFiredTotal += 1;
    if (this.shotsFiredTotal >= 3) {
      this.hud.fadeControlsHint(true);
    }

    // Recoil propulsion opposite aim
    const rx = -Math.cos(angle) * shot.recoilImpulse;
    const ry = -Math.sin(angle) * shot.recoilImpulse;
    this.player.vx = this.player.vx * 0.35 + rx;
    this.player.vy = this.player.vy * 0.35 + ry;
    const nextSpd = Math.hypot(this.player.vx, this.player.vy);
    if (nextSpd > this.build.maxSpeed) {
      this.player.vx = (this.player.vx / nextSpd) * this.build.maxSpeed;
      this.player.vy = (this.player.vy / nextSpd) * this.build.maxSpeed;
    }

    // Directional camera kick, shake, muzzle illumination
    const kickMag = shot.isOvercharge ? 24 : 15;
    this.camKickX = -Math.cos(angle) * kickMag;
    this.camKickY = -Math.sin(angle) * kickMag;
    this.reticleBloom = Math.min(1.4, this.reticleBloom + (shot.isOvercharge ? 1.2 : 0.72));
    this.shakeTrauma = Math.min(1, this.shakeTrauma + (shot.isOvercharge ? 0.68 : 0.38));
    if (shot.isOvercharge) {
      this.effects.punchChromatic(0.65);
    }

    this.audio.playShotgun(
      shot.isOvercharge,
      this.build.pelletCount > 7,
      this.build.pelletBounces > 0
    );
    triggerHaptic(shot.isOvercharge ? [26, 18, 42] : 14);

    const muzzleX = this.player.x + Math.cos(angle) * 28;
    const muzzleY = this.player.y + Math.sin(angle) * 28;
    this.effects.addMuzzleLight(
      muzzleX,
      muzzleY,
      shot.isOvercharge ? 420 : 300,
      shot.isSupersonic ? '#ffd36e' : '#ffae34'
    );

    // Check close-range Shotgun Parry against incoming enemy bullets!
    this.checkShotgunParry(angle);

    // Spawn buckshot pellets (apply Airflow drift damage bonus when moving fast)
    const driftDmgMult = speed >= DRIFT_KILL_SPEED ? this.build.driftDamageBonus : 1;
    const spread = shot.isOvercharge ? PELLET_SPREAD * 1.35 : PELLET_SPREAD;
    for (let i = 0; i < shot.pelletCount; i++) {
      const frac = shot.pelletCount > 1 ? i / (shot.pelletCount - 1) - 0.5 : 0;
      const a = angle + frac * spread + (Math.random() - 0.5) * 0.04;
      const spd = PELLET_SPEED * (0.92 + Math.random() * 0.16);
      this.pellets.push({
        x: muzzleX,
        y: muzzleY,
        prevX: muzzleX,
        prevY: muzzleY,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.42 + Math.min(0.65, this.build.pelletBounces * 0.16),
        damage: shot.pelletDamage * driftDmgMult,
        bouncesLeft: this.build.pelletBounces,
        bounceCount: 0,
        pierceLeft: shot.pelletPierce,
        golden: shot.isSupersonic || shot.isOvercharge,
        isSingularitySeed: this.build.singularityOnLastShell && isLastShell && i === Math.floor(shot.pelletCount / 2),
        portalCooldown: 0,
        hitEnemyIds: [],
      });
    }

    // Overcharge or SSS Fever full-pierce central Rail Beam!
    if (shot.railDamage > 0) {
      this.fireRailBeam(muzzleX, muzzleY, angle, shot.railDamage, shot.isOvercharge);
    }

    this.shockwaves.push({
      x: muzzleX,
      y: muzzleY,
      radius: 10,
      maxRadius: shot.isOvercharge ? 155 : 94,
      color: shot.isOvercharge ? '#ff9642' : '#ffd36e',
      life: 0,
      maxLife: 0.2,
      lineWidth: shot.isOvercharge ? 6 : 4,
    });

    // Eject brass shell casings (zero-G top-down scatter & settle on floor!)
    for (let c = 0; c < shot.shellsConsumed; c++) {
      const ejectAngle = angle - Math.PI * 0.55 + (Math.random() - 0.5) * 0.5;
      this.particles.push({
        x: this.player.x,
        y: this.player.y,
        vx: Math.cos(ejectAngle) * (170 + Math.random() * 140) + this.player.vx * 0.18,
        vy: Math.sin(ejectAngle) * (170 + Math.random() * 140) + this.player.vy * 0.18,
        size: 6,
        color: '#ffca57',
        life: 0,
        maxLife: 0.72,
        gravity: 0,
        drag: 0.92,
        bounce: true,
        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 24,
        shape: 'shell',
        clinked: false,
      });
    }

    // Muzzle spark burst
    for (let i = 0; i < (shot.isOvercharge ? 24 : 13); i++) {
      const a = angle + (Math.random() - 0.5) * 0.7;
      const spd = 180 + Math.random() * 480;
      this.particles.push({
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.5 + Math.random() * 3.5,
        color: i % 3 === 0 ? '#ffffff' : '#ffae34',
        life: 0,
        maxLife: 0.22 + Math.random() * 0.2,
        gravity: 0,
        drag: 0.92,
        bounce: false,
        rotation: 0,
        spin: 0,
        shape: 'circle',
      });
    }

    // In title phase, firing toward or anywhere across the title shatters it into Wave 1!
    if (this.phase === 'title') {
      const tx = this.width * 0.5;
      const ty = this.height * 0.34;
      const distToTitle = pointToRayDistance(tx, ty, muzzleX, muzzleY, Math.cos(angle), Math.sin(angle));
      if (distToTitle < 240) {
        this.shatterTitleAndStart();
      }
    }
  }

  private shatterTitleAndStart(): void {
    const tx = this.width * 0.5;
    const ty = this.height * 0.34;
    this.hitStopTimer = 0.055;
    this.shakeTrauma = 0.75;
    this.effects.punchChromatic(0.8);
    this.audio.playExplosion();
    this.audio.startBgm();
    this.spawnBurstShards(tx, ty, 38, '#ffd36e', 560);
    this.spawnBurstShards(tx, ty, 18, '#38e8ff', 440);
    this.shockwaves.push({
      x: tx,
      y: ty,
      radius: 24,
      maxRadius: 340,
      color: '#ffd36e',
      life: 0,
      maxLife: 0.38,
      lineWidth: 6,
    });
    this.player.ammo = this.player.maxAmmo;
    this.beginWave(1);
  }

  private checkShotgunParry(aimAngle: number): void {
    let parriedAny = false;
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      if (
        !isWithinParryCone({
          playerX: this.player.x,
          playerY: this.player.y,
          aimAngle,
          bulletX: b.x,
          bulletY: b.y,
          parryRadius: this.build.parryRadius,
        })
      ) {
        continue;
      }

      this.enemyBullets.splice(i, 1);
      parriedAny = true;

      // Auto-home parried golden cannonball toward nearest enemy or Boss!
      const target = this.findNearestHostile(b.x, b.y);
      const launchAngle = target
        ? Math.atan2(target.y - b.y, target.x - b.x)
        : aimAngle;
      const orbSpeed = 1280;

      this.parriedOrbs.push({
        x: b.x,
        y: b.y,
        vx: Math.cos(launchAngle) * orbSpeed,
        vy: Math.sin(launchAngle) * orbSpeed,
        radius: 13,
        damage: 8 * this.build.damageMultiplier * this.build.parryDamageMult,
        aoe: this.build.parryAoE,
        life: 2.0,
      });

      this.shockwaves.push({
        x: b.x,
        y: b.y,
        radius: 10,
        maxRadius: 135,
        color: '#fff078',
        life: 0,
        maxLife: 0.28,
        lineWidth: 5,
        prismatic: true,
      });
    }

    if (parriedAny) {
      this.player.ammo = this.player.maxAmmo;
      this.player.slowMoEnergy = Math.min(1, this.player.slowMoEnergy + 0.35);
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.065);
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.65);
      this.effects.punchChromatic(0.85);
      this.audio.playParry();
      triggerHaptic([24, 16, 48]);
      this.recordStyle('parry');
      this.spawnCallout(this.player.x, this.player.y - 38, '完美弹反! FULL RELOAD', '#fff078', 1.35);
    }
  }

  private fireRailBeam(
    startX: number,
    startY: number,
    angle: number,
    damage: number,
    isOvercharge: boolean
  ): void {
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    const len = 1800;
    const endX = startX + dirX * len;
    const endY = startY + dirY * len;

    this.railBeams.push({
      x1: startX,
      y1: startY,
      x2: endX,
      y2: endY,
      color: isOvercharge ? '#ff9642' : '#ffe27a',
      width: isOvercharge ? 20 : 11,
      life: 0,
      maxLife: 0.26,
      prismatic: isOvercharge || this.style.isFever(),
    });

    // Hit armed pods if in pod phase (Overcharge railbeam shatters armed pod cleanly)
    if (this.phase === 'pods') {
      for (const pod of [...this.pods]) {
        if (
          pod.armTimer <= 0 &&
          pointToRayDistance(pod.x, pod.y, startX, startY, dirX, dirY) < pod.radius + 14
        ) {
          if (this.damageUpgradePod(pod, 4)) return;
        }
      }
    }

    // Hit explosive cores
    for (const core of this.cores) {
      if (
        core.alive &&
        pointToRayDistance(core.x, core.y, startX, startY, dirX, dirY) < core.radius + 16
      ) {
        this.detonateCore(core);
      }
    }

    // Pierce ALL enemies along the beam (bypasses front shields!)
    let kills = 0;
    for (const e of [...this.enemies]) {
      if (!this.enemies.includes(e)) continue;
      if (pointToRayDistance(e.x, e.y, startX, startY, dirX, dirY) < e.radius + 16) {
        e.hp -= damage;
        e.hitFlash = 0.1;
        if (e.hp <= 0 && this.removeEnemy(e)) {
          kills += 1;
          this.killEnemy(e, {
            isSlam: false,
            isOvercharge,
            isParry: false,
            brokeShield: e.kind === 'charger',
          });
        }
      }
    }
    if (kills >= 2) {
      this.recordStyle('multi_kill');
    }

    // Pierce Boss & weakpoints
    if (this.boss) {
      this.damageBossAlongRay(startX, startY, dirX, dirY, damage);
    }
  }

  private findNearestHostile(x: number, y: number): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestDist = Infinity;

    for (const e of this.enemies) {
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    if (this.boss) {
      for (const node of this.boss.nodes) {
        if (!node.alive) continue;
        const a = this.boss.spinAngle * 1.4 + node.angleOffset;
        const nx = this.boss.x + Math.cos(a) * (this.boss.radius + 36);
        const ny = this.boss.y + Math.sin(a) * (this.boss.radius + 36);
        const d = Math.hypot(nx - x, ny - y);
        if (d < bestDist) {
          bestDist = d;
          best = { x: nx, y: ny };
        }
      }
      if (!best) {
        best = { x: this.boss.x, y: this.boss.y };
      }
    }
    return best;
  }

  private spawnEnemy(kindOverride?: EnemyKind, posOverride?: { x: number; y: number }, miniSplit = false): void {
    const kind = kindOverride ?? pickEnemyKindForWave(this.wave);
    let x = posOverride?.x ?? 0;
    let y = posOverride?.y ?? 0;

    if (!posOverride) {
      for (let attempt = 0; attempt < 10; attempt++) {
        const side = Math.floor(Math.random() * 4);
        if (side === 0) {
          x = 65 + Math.random() * (this.width - 130);
          y = 55;
        } else if (side === 1) {
          x = this.width - 55;
          y = 65 + Math.random() * (this.height - 140);
        } else if (side === 2) {
          x = 55;
          y = 65 + Math.random() * (this.height - 140);
        } else {
          x = 65 + Math.random() * (this.width - 130);
          y = this.height - 70;
        }
        if (Math.hypot(x - this.player.x, y - this.player.y) > 290) break;
      }
    }

    const base = getEnemyBaseStats(kind, this.currentHpScale);
    const hasBountyAlready = this.enemies.some((e) => e.isBounty);
    const isBounty = !miniSplit && !hasBountyAlready && this.wave >= 2 && Math.random() < 0.22;

    this.enemies.push({
      id: this.nextEntityId++,
      kind,
      x,
      y,
      vx: miniSplit ? (Math.random() - 0.5) * 320 : 0,
      vy: miniSplit ? (Math.random() - 0.5) * 320 : 0,
      radius: miniSplit ? 13 : base.radius,
      hp: miniSplit ? 1 : base.hp,
      maxHp: miniSplit ? 1 : base.hp,
      hitFlash: 0,
      angle: 0,
      chargeTimer: 0,
      shootTimer: 1.3 + Math.random() * 1.1,
      aimAngle: 0,
      isBounty,
      phantomMarked: false,
      grazedCooldown: 0,
      miniSplit,
    });

    this.shockwaves.push({
      x,
      y,
      radius: 4,
      maxRadius: miniSplit ? 34 : 52,
      color: isBounty ? '#ffd36e' : '#ff4d6d',
      life: 0,
      maxLife: 0.28,
      lineWidth: 2.5,
    });
  }

  private removeEnemy(enemy: Enemy): boolean {
    const idx = this.enemies.indexOf(enemy);
    if (idx === -1) return false;
    this.enemies.splice(idx, 1);
    return true;
  }

  private killEnemy(
    enemy: Enemy,
    meta: { isSlam: boolean; isOvercharge: boolean; isParry: boolean; brokeShield: boolean }
  ): void {
    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboTimer = 3.5;

    // Aegis shield generation every 12 combo
    if (this.build.aegisShieldEveryCombo > 0) {
      this.aegisComboProgress += 1;
      if (this.aegisComboProgress >= this.build.aegisShieldEveryCombo) {
        this.aegisComboProgress = 0;
        if (this.player.hp < this.player.maxHp) {
          this.player.hp += 1;
          this.spawnCallout(this.player.x, this.player.y - 42, '共振护盾 +1!', '#46f0ff', 1.2);
        }
      }
    }

    // Style action recording
    const isDrifting = Math.hypot(this.player.vx, this.player.vy) >= DRIFT_KILL_SPEED;
    if (meta.isParry) this.recordStyle('parry');
    else if (meta.isSlam) this.recordStyle('slam');
    else if (meta.brokeShield) this.recordStyle('shield_break');
    else if (meta.isOvercharge) this.recordStyle('overcharge_kill');
    else if (this.portalBurstTimer > 0) this.recordStyle('portal_kill');
    else if (this.bumperBurstTimer > 0) this.recordStyle('bumper_kill');
    else if (isDrifting) this.recordStyle('air_kill');
    else this.recordStyle('kill');

    const basePts =
      enemy.kind === 'brute'
        ? 300
        : enemy.kind === 'charger'
          ? 240
          : enemy.kind === 'sniper' || enemy.kind === 'splitter'
            ? 180
            : 100;
    const gained = Math.round(basePts * this.style.getScoreMultiplier() * (meta.isSlam ? 1.4 : 1));
    this.score += gained;

    // High-speed drift kill or slam refunds shells & slow-mo energy
    const fastKill = isDrifting || meta.isSlam;
    let refunded = false;
    if (fastKill) {
      const before = this.player.ammo;
      this.player.ammo = Math.min(this.player.maxAmmo, this.player.ammo + this.build.airKillAmmoRefund);
      refunded = this.player.ammo > before;
      this.player.airKillStreak += 1;

      // Synergy: Aegis Overdrive — 3 consecutive fast drift kills grants 3.5s golden invuln & infinite ammo!
      if (
        this.build.synergies.includes('aegis_overdrive') &&
        this.player.airKillStreak >= 3
      ) {
        this.player.airKillStreak = 0;
        this.player.overdriveInvulnTimer = 3.5;
        this.spawnCallout(this.player.x, this.player.y - 48, '★ 永动穹顶激活!', '#7dffcf', 1.35);
      }
    } else {
      this.player.airKillStreak = 0;
    }
    this.player.slowMoEnergy = Math.min(1, this.player.slowMoEnergy + this.build.airKillSlowMoRefund);

    // Bounty reward on Slam or Parry!
    if (enemy.isBounty && (meta.isSlam || meta.isParry)) {
      this.player.slowMoEnergy = 1;
      if (this.player.hp < this.player.maxHp) this.player.hp += 1;
      this.spawnCallout(enemy.x, enemy.y - 40, '悬赏处决! 护盾+1', '#ffd36e', 1.35);
    }

    // Splitter spawns 2 fast mini-swarmers UNLESS vaporized by Body Slam!
    if (enemy.kind === 'splitter' && !meta.isSlam && !enemy.miniSplit) {
      this.spawnEnemy('swarmer', { x: enemy.x - 16, y: enemy.y }, true);
      this.spawnEnemy('swarmer', { x: enemy.x + 16, y: enemy.y }, true);
    }

    // Synergy: Meteor Quake — body slam triggers massive shockwave!
    if (meta.isSlam && this.build.synergies.includes('meteor_quake')) {
      this.triggerShockblast(
        enemy.x,
        enemy.y,
        Math.max(210, this.build.shockwallRadius + 40),
        Math.max(4, this.build.shockwallDamage * 1.4) * this.build.damageMultiplier,
        '#5cf2ff'
      );
    }

    // Comet MOD: keep & boost momentum through body slam!
    if (meta.isSlam && this.build.cometMomentumKeep) {
      this.player.cometTimer = Math.max(this.player.cometTimer, this.build.cometDuration * 0.78);
      const spd = Math.hypot(this.player.vx, this.player.vy) || 1;
      const boost = Math.min(this.build.maxSpeed, spd * this.build.cometMomentumBoost);
      this.player.vx = (this.player.vx / spd) * boost;
      this.player.vy = (this.player.vy / spd) * boost;
    }

    this.hitStopTimer = Math.max(
      this.hitStopTimer,
      meta.isSlam || enemy.kind === 'brute' ? 0.055 : 0.028
    );
    this.shakeTrauma = Math.min(1, this.shakeTrauma + (meta.isSlam ? 0.72 : 0.42));
    if (meta.isSlam) {
      this.effects.punchChromatic(0.7);
      triggerHaptic([20, 14, 38]);
    }
    this.audio.playKill(this.combo, meta.isSlam);

    const color =
      enemy.kind === 'brute'
        ? '#c86bff'
        : enemy.kind === 'charger'
          ? '#ff7d45'
          : enemy.kind === 'sniper'
            ? '#ffb84d'
            : '#ff4d6d';

    this.effects.bakeScorch(enemy.x, enemy.y, enemy.radius * 1.8, color);
    this.shockwaves.push({
      x: enemy.x,
      y: enemy.y,
      radius: enemy.radius * 0.5,
      maxRadius: enemy.radius * (meta.isSlam ? 5.2 : 3.4),
      color: meta.isSlam ? '#38e8ff' : color,
      life: 0,
      maxLife: 0.28,
      lineWidth: meta.isSlam ? 5 : 3.2,
    });
    this.spawnBurstShards(enemy.x, enemy.y, enemy.kind === 'brute' ? 22 : 13, color, meta.isSlam ? 520 : 350);

    const label = meta.isSlam
      ? `流星撞杀! +${gained}`
      : refunded
        ? `漂移装弹 +${gained}`
        : `+${gained}`;
    this.spawnCallout(enemy.x, enemy.y - 18, label, meta.isSlam ? '#38e8ff' : '#ffd36e', meta.isSlam ? 1.25 : 1);
    this.syncHud();
  }

  private detonateCore(core: ExplosiveCore): void {
    if (!core.alive) return;
    core.alive = false;
    core.respawnTimer = 9.0;
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.05);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.85);
    this.effects.punchChromatic(0.85);
    this.audio.playExplosion();
    this.triggerShockblast(core.x, core.y, 240, 6 * this.build.damageMultiplier, '#ff4d6d');
    this.spawnCallout(core.x, core.y - 24, '爆裂核心!', '#ff6e52', 1.3);
  }

  private triggerShockblast(
    x: number,
    y: number,
    radius: number,
    damage: number,
    color: string
  ): void {
    this.effects.bakeScorch(x, y, radius * 0.55, color);
    this.effects.addMuzzleLight(x, y, radius * 1.4, color);
    this.shockwaves.push({
      x,
      y,
      radius: 16,
      maxRadius: radius,
      color,
      life: 0,
      maxLife: 0.32,
      lineWidth: 6,
    });
    this.spawnBurstShards(x, y, 22, color, 460);

    // Clear nearby enemy bullets
    for (let b = this.enemyBullets.length - 1; b >= 0; b--) {
      if (Math.hypot(this.enemyBullets[b].x - x, this.enemyBullets[b].y - y) < radius) {
        this.enemyBullets.splice(b, 1);
      }
    }

    // Chain-detonate neighboring explosive cores
    for (const other of this.cores) {
      if (other.alive && Math.hypot(other.x - x, other.y - y) < radius) {
        this.detonateCore(other);
      }
    }

    // Damage enemies (iterate snapshot so chain explosions / splitters cannot corrupt indices)
    for (const e of [...this.enemies]) {
      if (!this.enemies.includes(e)) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < radius + e.radius) {
        e.hp -= damage;
        e.hitFlash = 0.1;
        const push = (radius - d) * 2.5 + 240;
        const nx = (e.x - x) / (d || 1);
        const ny = (e.y - y) / (d || 1);
        e.vx += nx * push;
        e.vy += ny * push;
        if (e.hp <= 0 && this.removeEnemy(e)) {
          this.killEnemy(e, { isSlam: false, isOvercharge: false, isParry: false, brokeShield: true });
        }
      }
    }

    // Damage Boss & nodes
    if (this.boss && Math.hypot(this.boss.x - x, this.boss.y - y) < radius + this.boss.radius + 40) {
      this.damageBossPoint(x, y, damage, radius);
    }
  }

  private damageBossPoint(hitX: number, hitY: number, damage: number, extraRadius = 0): boolean {
    const boss = this.boss;
    if (!boss) return false;

    for (const node of boss.nodes) {
      if (!node.alive) continue;
      const a = boss.spinAngle * 1.4 + node.angleOffset;
      const nx = boss.x + Math.cos(a) * (boss.radius + 36);
      const ny = boss.y + Math.sin(a) * (boss.radius + 36);
      if (Math.hypot(hitX - nx, hitY - ny) < 24 + extraRadius) {
        node.hp -= damage;
        node.hitFlash = 0.09;
        if (node.hp <= 0) {
          node.alive = false;
          this.hitStopTimer = 0.075;
          this.shakeTrauma = 0.95;
          this.effects.punchChromatic(0.95);
          this.audio.playExplosion();
          this.recordStyle('boss_node');
          this.spawnBurstShards(nx, ny, 28, '#ffae34', 520);
          this.shockwaves.push({
            x: nx,
            y: ny,
            radius: 18,
            maxRadius: 210,
            color: '#ffd36e',
            life: 0,
            maxLife: 0.34,
            lineWidth: 6,
          });
          this.spawnCallout(nx, ny - 24, '弱点核芯击碎!', '#ff4f87', 1.4);
        }
        return true;
      }
    }

    if (Math.hypot(hitX - boss.x, hitY - boss.y) < boss.radius + 10 + extraRadius) {
      const nodesAlive = boss.nodes.some((n) => n.alive);
      boss.coreHp -= nodesAlive ? damage * 0.35 : damage;
      boss.hitFlash = 0.08;
      if (boss.coreHp <= 0) {
        this.defeatBoss();
      }
      return true;
    }

    return false;
  }

  private damageBossAlongRay(
    sx: number,
    sy: number,
    dx: number,
    dy: number,
    damage: number
  ): void {
    const boss = this.boss;
    if (!boss) return;
    for (const node of boss.nodes) {
      if (!node.alive) continue;
      const a = boss.spinAngle * 1.4 + node.angleOffset;
      const nx = boss.x + Math.cos(a) * (boss.radius + 36);
      const ny = boss.y + Math.sin(a) * (boss.radius + 36);
      if (pointToRayDistance(nx, ny, sx, sy, dx, dy) < 28) {
        this.damageBossPoint(nx, ny, damage);
      }
    }
    if (pointToRayDistance(boss.x, boss.y, sx, sy, dx, dy) < boss.radius + 12) {
      this.damageBossPoint(boss.x, boss.y, damage);
    }
  }

  private defeatBoss(): void {
    if (!this.boss) return;
    const { x, y } = this.boss;
    this.boss = null;
    this.enemyBullets = [];
    this.score += Math.round(2500 * this.style.getScoreMultiplier());
    this.player.hp = this.player.maxHp;
    this.hitStopTimer = 0.11;
    this.shakeTrauma = 1;
    this.effects.punchChromatic(1);
    this.audio.playExplosion();
    this.audio.playModPick(true);
    this.spawnBurstShards(x, y, 52, '#ff4f87', 650);
    this.spawnBurstShards(x, y, 36, '#ffd36e', 520);
    this.shockwaves.push({
      x,
      y,
      radius: 30,
      maxRadius: 460,
      color: '#ffd36e',
      life: 0,
      maxLife: 0.5,
      lineWidth: 8,
    });
    this.spawnCallout(x, y, '星核裁决者已击破! 护盾全满', '#ffd36e', 1.6);
    this.spawnUpgradePods();
  }

  private damagePlayer(knockX: number, knockY: number): void {
    if (this.player.invulnTimer > 0 || this.player.overdriveInvulnTimer > 0 || this.phase === 'gameover') {
      return;
    }

    this.player.hp -= 1;
    this.player.invulnTimer = 1.25;
    this.combo = 0;
    this.comboTimer = 0;
    this.aegisComboProgress = 0;
    this.style.onPlayerDamaged();
    this.hitStopTimer = 0.065;
    this.shakeTrauma = 0.95;
    this.effects.punchChromatic(0.95);
    this.audio.playHurt();
    triggerHaptic([40, 24, 65]);

    // Defensive shockwave clears nearby bullets on hit (and entire screen if Aegis mod!)
    const clearRadius = this.build.aegisShieldEveryCombo > 0 ? 2000 : 190;
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      if (Math.hypot(this.enemyBullets[i].x - this.player.x, this.enemyBullets[i].y - this.player.y) < clearRadius) {
        this.enemyBullets.splice(i, 1);
      }
    }

    const len = Math.hypot(knockX, knockY) || 1;
    this.player.vx = (knockX / len) * 560;
    this.player.vy = (knockY / len) * 560 - 170;

    this.shockwaves.push({
      x: this.player.x,
      y: this.player.y,
      radius: 16,
      maxRadius: clearRadius > 500 ? 480 : 190,
      color: '#ff4d6d',
      life: 0,
      maxLife: 0.34,
      lineWidth: 5,
    });

    if (this.player.hp <= 0) {
      this.phase = 'gameover';
      this.slowMoHeld = false;
      this.player.charging = false;
      this.audio.setSlowMo(false);
      this.audio.stopBgm();
      this.hud.showGameOver({
        score: this.score,
        highestRank: this.style.getHighestRank(),
        maxCombo: this.maxCombo,
        wave: this.wave,
        ownedMods: this.ownedMods,
        synergies: this.build.synergies,
      });
    }
    this.syncHud();
  }

  private onSurfaceReload(wall: 'top' | 'bottom' | 'left' | 'right' | null, speed: number): void {
    if (wall) {
      this.wallFlash[wall] = 1;
    }
    if (speed > 240) {
      this.audio.playWallBounce(speed / 900);
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.14);
      this.player.scaleX = 0.72;
      this.player.scaleY = 1.32;
    }
    if (this.player.ammo < this.player.maxAmmo) {
      this.player.ammo = this.player.maxAmmo;
      this.audio.playReloadClack();
      this.shockwaves.push({
        x: this.player.x,
        y: this.player.y,
        radius: 14,
        maxRadius: 56,
        color: '#38e8ff',
        life: 0,
        maxLife: 0.18,
        lineWidth: 2.5,
      });
      if (this.build.shockwallOnBounce) {
        this.triggerShockblast(
          this.player.x,
          this.player.y,
          this.build.shockwallRadius,
          this.build.shockwallDamage * this.build.damageMultiplier,
          '#38e8ff'
        );
      }
    }
  }

  private recordStyle(action: StyleActionKind): void {
    const res = this.style.record(action);
    if (res.rankChanged && res.rank === 'SSS') {
      this.spawnCallout(this.width / 2, this.height * 0.18, 'SSS · 虹彩狂热无双!', '#fff278', 1.5);
      this.effects.punchChromatic(0.8);
      this.shockwaves.push({
        x: this.player.x,
        y: this.player.y,
        radius: 20,
        maxRadius: 340,
        color: '#fff278',
        life: 0,
        maxLife: 0.42,
        lineWidth: 6,
        prismatic: true,
      });
    }
  }

  private spawnBurstShards(x: number, y: number, count: number, color: string, maxSpeed: number): void {
    const budget = Math.max(0, 320 - this.particles.length);
    const n = Math.min(count, budget);
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.45;
      const spd = 120 + Math.random() * maxSpeed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 4.5 + Math.random() * 6.5,
        color: i % 4 === 0 ? '#ffffff' : color,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.45,
        gravity: 0,
        drag: 0.93,
        bounce: true,
        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 18,
        shape: 'shard',
      });
    }
  }

  private spawnCallout(x: number, y: number, text: string, color: string, scale: number): void {
    // Nudge upward if another callout already sits nearby so labels never pile into an unreadable blob
    let targetY = y;
    for (let pass = 0; pass < 4; pass++) {
      const overlaps = this.callouts.some(
        (existing) => Math.abs(existing.x - x) < 150 && Math.abs(existing.y - targetY) < 28
      );
      if (!overlaps) break;
      targetY -= 28;
    }

    if (this.callouts.length >= 4) {
      this.callouts.shift();
    }

    this.callouts.push({
      x: Math.max(120, Math.min(this.width - 120, x)),
      y: Math.max(115, targetY),
      vy: -56,
      text,
      color,
      life: 0,
      maxLife: 0.62,
      scale: scale * 0.86,
    });
  }

  private syncHud(): void {
    this.hud.syncCombat({
      score: this.score,
      combo: this.combo,
      comboRatio: this.comboTimer / 3.5,
      wave: this.wave,
      remainingEnemies: this.enemies.length + this.enemiesRemainingToSpawn,
      anomaly: this.anomaly,
      phase: this.phase,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      ownedMods: this.ownedMods,
      bonusPower: this.bonusStacks.power,
      bonusTempo: this.bonusStacks.tempo,
      synergies: this.build.synergies,
      style: this.style,
      boss: this.boss,
    });
  }

  private loop = (timestamp: number): void => {
    const realDt = Math.min((timestamp - this.lastTimestamp) / 1000, 0.05);
    this.lastTimestamp = timestamp;

    this.update(realDt);
    this.render();
    requestAnimationFrame(this.loop);
  };

  private update(realDt: number): void {
    this.elapsed += realDt;
    this.player.aimAngle = Math.atan2(this.mouseY - this.player.y, this.mouseX - this.player.x);

    this.shakeTrauma = Math.max(0, this.shakeTrauma - realDt * 2.5);
    this.reticleBloom = Math.max(0, this.reticleBloom - realDt * 5.2);
    this.camKickX *= Math.pow(0.001, realDt);
    this.camKickY *= Math.pow(0.001, realDt);
    this.wallFlash.top = Math.max(0, this.wallFlash.top - realDt * 3.5);
    this.wallFlash.bottom = Math.max(0, this.wallFlash.bottom - realDt * 3.5);
    this.wallFlash.left = Math.max(0, this.wallFlash.left - realDt * 3.5);
    this.wallFlash.right = Math.max(0, this.wallFlash.right - realDt * 3.5);
    this.effects.step(realDt);

    // Spring squash & stretch back to (1, 1)
    this.player.scaleX += (1 - this.player.scaleX) * Math.min(1, realDt * 16);
    this.player.scaleY += (1 - this.player.scaleY) * Math.min(1, realDt * 16);

    if (this.phase === 'gameover') return;

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= realDt;
      return;
    }

    // Bullet-Time state & Phantom Slow-Mo detonation on release
    const wantSlow = this.slowMoHeld && this.player.slowMoEnergy > 0.05;
    if (wantSlow !== this.slowMoActive) {
      const wasActive = this.slowMoActive;
      this.slowMoActive = wantSlow;
      this.audio.setSlowMo(wantSlow);
      this.audio.playSlowMoToggle(wantSlow);
      if (wasActive && !wantSlow && this.build.phantomSlowMoMark) {
        this.detonatePhantomMarks();
      }
    }

    if (this.slowMoActive) {
      this.player.slowMoEnergy = Math.max(0, this.player.slowMoEnergy - realDt * 0.42);
    } else {
      this.player.slowMoEnergy = Math.min(1, this.player.slowMoEnergy + realDt * 0.24);
    }
    this.slowMoBlend += ((this.slowMoActive ? 1 : 0) - this.slowMoBlend) * Math.min(1, realDt * 14);

    const timeScale = 1 - this.slowMoBlend * 0.84;
    const dt = realDt * timeScale;

    if (this.player.charging) {
      // Charges 2x faster during Bullet-Time!
      this.player.chargeTime += realDt * (this.slowMoActive ? 1.8 : 1);
    }

    this.player.shootCooldown = Math.max(0, this.player.shootCooldown - realDt);
    this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    this.player.cometTimer = Math.max(0, this.player.cometTimer - dt);
    this.player.muzzleFlashTimer = Math.max(0, this.player.muzzleFlashTimer - realDt);
    this.player.portalCooldown = Math.max(0, this.player.portalCooldown - dt);
    this.player.overdriveInvulnTimer = Math.max(0, this.player.overdriveInvulnTimer - dt);
    this.portalBurstTimer = Math.max(0, this.portalBurstTimer - dt);
    this.bumperBurstTimer = Math.max(0, this.bumperBurstTimer - dt);

    // Style meter decay & adaptive BGM intensity
    this.style.step(dt, this.phase !== 'wave');
    this.audio.setBgmState(this.style.getMusicIntensity(), this.boss !== null);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.aegisComboProgress = 0;
      }
    }

    // Pure Zero-G recoil glide with gentle symmetric damping (no downward gravity pull!)
    const dragRetention = this.getEffectiveDragRetention();
    if (this.phase === 'title') {
      const hoverY = this.height * 0.68 + Math.sin(this.elapsed * 3) * 8;
      this.player.y += (hoverY - this.player.y) * Math.min(1, dt * 8);
      this.player.x += (this.width * 0.5 - this.player.x) * Math.min(1, dt * 8);
      this.player.vx *= 0.85;
      this.player.vy = 0;
    } else {
      const decay = Math.pow(dragRetention, dt);
      this.player.vx *= decay;
      this.player.vy *= decay;
      this.player.x += this.player.vx * dt;
      this.player.y += this.player.vy * dt;
    }
    const bounceRestitution = this.anomaly === 'super_bounce' ? 1.04 : 0.86;

    // Equal 4-wall elastic ricochet + instant shell reload
    const minX = ARENA_MARGIN + this.player.radius;
    const maxX = this.width - ARENA_MARGIN - this.player.radius;
    const minY = ARENA_MARGIN + this.player.radius;
    const maxY = this.height - ARENA_MARGIN - this.player.radius;
    this.player.grounded = false;

    if (this.player.x < minX) {
      this.player.x = minX;
      const spd = Math.abs(this.player.vx);
      this.player.vx = Math.max(160, spd * bounceRestitution);
      this.onSurfaceReload('left', spd);
    } else if (this.player.x > maxX) {
      this.player.x = maxX;
      const spd = Math.abs(this.player.vx);
      this.player.vx = -Math.max(160, spd * bounceRestitution);
      this.onSurfaceReload('right', spd);
    }

    if (this.player.y < minY) {
      this.player.y = minY;
      const spd = Math.abs(this.player.vy);
      this.player.vy = Math.max(160, spd * bounceRestitution);
      this.onSurfaceReload('top', spd);
    } else if (this.player.y > maxY) {
      this.player.y = maxY;
      const spd = Math.abs(this.player.vy);
      this.player.vy = -Math.max(160, spd * bounceRestitution);
      this.onSurfaceReload('bottom', spd);
    }

    // Auto-recharge explosive red cores in-place during continuous endless waves
    for (const core of this.cores) {
      if (!core.alive && core.respawnTimer > 0) {
        core.respawnTimer -= dt;
        if (core.respawnTimer <= 0) {
          core.alive = true;
          core.respawnTimer = 0;
          this.shockwaves.push({
            x: core.x,
            y: core.y,
            radius: 4,
            maxRadius: 48,
            color: '#ff4d6d',
            life: 0,
            maxLife: 0.25,
            lineWidth: 2.5,
          });
        }
      }
    }

    // Terrain interactions (bumpers, cover rails, paired portals)
    this.updateTerrainInteractions(dt);

    // Player high-speed afterimages & silky prismatic rainbow ribbon trail
    const speed = Math.hypot(this.player.vx, this.player.vy);
    const rainbowActive =
      this.player.cometTimer > 0 ||
      this.player.overdriveInvulnTimer > 0 ||
      this.style.isFever() ||
      speed >= SUPERSONIC_THRESHOLD * 0.72;

    if (this.phase !== 'title' && rainbowActive && speed > 140) {
      const last = this.ribbonTrail[this.ribbonTrail.length - 1];
      const moved = !last || Math.hypot(this.player.x - last.x, this.player.y - last.y) >= 8;
      if (moved) {
        const inv = 1 / (speed || 1);
        const intensity =
          this.style.isFever() || this.player.overdriveInvulnTimer > 0
            ? 1.0
            : this.player.cometTimer > 0
              ? 0.92
              : 0.65;
        this.ribbonTrail.push({
          x: this.player.x,
          y: this.player.y,
          nx: -this.player.vy * inv,
          ny: this.player.vx * inv,
          life: 0,
          maxLife: this.style.isFever() ? 0.42 : 0.3,
          intensity,
          breakBefore: this.ribbonBreakNext,
        });
        this.ribbonBreakNext = false;
        if (this.ribbonTrail.length > 34) {
          this.ribbonTrail.shift();
        }
      }
    } else {
      this.ribbonBreakNext = true;
    }

    this.afterimageTimer += dt;
    if ((speed > 340 || this.player.cometTimer > 0) && this.afterimageTimer >= 0.02) {
      this.afterimageTimer = 0;
      const color =
        this.player.cometTimer > 0
          ? '#ff9642'
          : speed >= SUPERSONIC_THRESHOLD
            ? '#ffd36e'
            : '#38e8ff';
      this.afterimages.push({
        x: this.player.x,
        y: this.player.y,
        radius: this.player.radius,
        angle: this.player.aimAngle,
        color,
        life: 0,
        maxLife: 0.22,
      });
    }

    // Delayed next wave transition after claiming a pod
    if (this.nextWaveDelay > 0) {
      this.nextWaveDelay -= realDt;
      if (this.nextWaveDelay <= 0) {
        this.beginWave(this.wave + 1);
      }
    }

    // Wave spawning & clear detection -> seamlessly drop Upgrade Pods!
    if (this.phase === 'wave') {
      if (this.enemiesRemainingToSpawn > 0) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawnEnemy();
          this.enemiesRemainingToSpawn -= 1;
          this.spawnTimer = getWavePlan(this.wave).spawnInterval;
        }
      } else if (this.enemies.length === 0 && this.boss === null) {
        this.spawnUpgradePods();
      }
    }

    // Smooth descent, arming countdown, stray-shot armor regen & intentional Comet Slam claim
    if (this.phase === 'pods') {
      for (const pod of [...this.pods]) {
        pod.y += (pod.targetY - pod.y) * Math.min(1, realDt * 7.5);
        pod.armTimer = Math.max(0, pod.armTimer - realDt);
        pod.hitFlash = Math.max(0, pod.hitFlash - realDt);
        pod.shakeTimer = Math.max(0, pod.shakeTimer - realDt);
        if (pod.regenTimer > 0) {
          pod.regenTimer -= realDt;
          if (pod.regenTimer <= 0) {
            pod.hp = pod.maxHp;
          }
        }

        // Only allow intentional high-speed Comet Slam AFTER arming lock expires
        if (
          pod.armTimer <= 0 &&
          this.player.cometTimer > 0 &&
          speed > 320 &&
          Math.hypot(this.player.x - pod.x, this.player.y - pod.y) < this.player.radius + pod.radius
        ) {
          this.claimUpgradePod(pod);
          break;
        }
      }
    }

    this.updateBlackHoles(dt);
    this.updatePellets(dt);
    this.updateParriedOrbs(dt);
    this.updateEnemies(dt, realDt, speed);
    this.updateBoss(dt, realDt, speed);
    this.updateEnemyBullets(dt);
    this.updateParticlesAndFx(dt, realDt);

    this.syncHud();
  }

  private updateTerrainInteractions(dt: number): void {
    // Bumpers: super pinball bounce + instant reload + Comet slam!
    for (const b of this.bumpers) {
      b.flash = Math.max(0, b.flash - dt * 5);
      const dx = this.player.x - b.x;
      const dy = this.player.y - b.y;
      const dist = Math.hypot(dx, dy);
      const minDist = this.player.radius + b.radius;
      if (dist < minDist && dist > 0.01) {
        const nx = dx / dist;
        const ny = dy / dist;
        this.player.x = b.x + nx * minDist;
        this.player.y = b.y + ny * minDist;
        const nextSpeed = Math.min(
          this.build.maxSpeed,
          Math.max(760, Math.hypot(this.player.vx, this.player.vy) * 1.35)
        );
        this.player.vx = nx * nextSpeed;
        this.player.vy = ny * nextSpeed;
        this.player.cometTimer = Math.max(this.player.cometTimer, this.build.cometDuration);
        this.bumperBurstTimer = 1.4;
        b.flash = 1;
        this.audio.playBumperBounce();
        this.onSurfaceReload(null, nextSpeed);
      }
    }

    // Cover Rails: bounce + reload
    for (const r of this.rails) {
      r.flash = Math.max(0, r.flash - dt * 5);
      const closestX = Math.max(r.x, Math.min(this.player.x, r.x + r.w));
      const closestY = Math.max(r.y, Math.min(this.player.y, r.y + r.h));
      const dx = this.player.x - closestX;
      const dy = this.player.y - closestY;
      const dist = Math.hypot(dx, dy);
      if (dist < this.player.radius) {
        const nx = dist > 0.01 ? dx / dist : 0;
        const ny = dist > 0.01 ? dy / dist : -1;
        this.player.x = closestX + nx * this.player.radius;
        this.player.y = closestY + ny * this.player.radius;
        const dot = this.player.vx * nx + this.player.vy * ny;
        if (dot < 0) {
          this.player.vx -= 1.75 * dot * nx;
          this.player.vy -= 1.75 * dot * ny;
          r.flash = 1;
          this.onSurfaceReload(null, Math.abs(dot));
        }
      }
    }

    // Paired Portal Gates: preserve full velocity across the map!
    if (this.portals) {
      this.portals.flashA = Math.max(0, this.portals.flashA - dt * 4);
      this.portals.flashB = Math.max(0, this.portals.flashB - dt * 4);
      if (this.player.portalCooldown <= 0) {
        const dA = Math.hypot(this.player.x - this.portals.ax, this.player.y - this.portals.ay);
        const dB = Math.hypot(this.player.x - this.portals.bx, this.player.y - this.portals.by);
        if (dA < this.portals.radius + this.player.radius * 0.5) {
          this.player.x = this.portals.bx;
          this.player.y = this.portals.by;
          this.player.portalCooldown = 0.45;
          this.ribbonBreakNext = true;
          this.portalBurstTimer = 1.6;
          this.portals.flashA = 1;
          this.portals.flashB = 1;
          this.audio.playPortalWarp();
          this.shockwaves.push({
            x: this.portals.bx,
            y: this.portals.by,
            radius: 10,
            maxRadius: 95,
            color: '#ff9642',
            life: 0,
            maxLife: 0.24,
            lineWidth: 4,
          });
        } else if (dB < this.portals.radius + this.player.radius * 0.5) {
          this.player.x = this.portals.ax;
          this.player.y = this.portals.ay;
          this.player.portalCooldown = 0.45;
          this.ribbonBreakNext = true;
          this.portalBurstTimer = 1.6;
          this.portals.flashA = 1;
          this.portals.flashB = 1;
          this.audio.playPortalWarp();
          this.shockwaves.push({
            x: this.portals.ax,
            y: this.portals.ay,
            radius: 10,
            maxRadius: 95,
            color: '#38e8ff',
            life: 0,
            maxLife: 0.24,
            lineWidth: 4,
          });
        }
      }
    }
  }

  private updateBlackHoles(dt: number): void {
    for (const bh of [...this.blackHoles]) {
      const idx = this.blackHoles.indexOf(bh);
      if (idx === -1) continue;
      bh.life += dt;

      for (const e of this.enemies) {
        const dx = bh.x - e.x;
        const dy = bh.y - e.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist < bh.radius) {
          const pull = (1 - dist / bh.radius) * 920;
          e.vx += (dx / dist) * pull * dt;
          e.vy += (dy / dist) * pull * dt;
        }
      }

      if (bh.life >= bh.maxLife) {
        const curIdx = this.blackHoles.indexOf(bh);
        if (curIdx !== -1) this.blackHoles.splice(curIdx, 1);
        if (bh.synergySlash) {
          // Synergy: Event Horizon collapses into massive cross-slash explosion!
          this.triggerShockblast(bh.x, bh.y, bh.radius * 1.15, (7 + this.build.singularityEndBurstDamage) * this.build.damageMultiplier, '#e08cff');
          this.audio.playParry();
          this.spawnCallout(bh.x, bh.y, '★ 视界坍缩!', '#e08cff', 1.35);
        } else if (this.build.singularityEndBurstDamage > 0) {
          this.triggerShockblast(bh.x, bh.y, bh.radius * 0.9, this.build.singularityEndBurstDamage * this.build.damageMultiplier, '#c86bff');
        }
      }
    }
  }

  private detonatePhantomMarks(): void {
    let triggered = 0;
    for (const e of [...this.enemies]) {
      if (!this.enemies.includes(e) || !e.phantomMarked) continue;
      e.phantomMarked = false;
      triggered += 1;
      e.hp -= this.build.phantomSlashDamage * this.build.damageMultiplier;
      e.hitFlash = 0.12;
      this.railBeams.push({
        x1: e.x - 42,
        y1: e.y - 42,
        x2: e.x + 42,
        y2: e.y + 42,
        color: '#73b8ff',
        width: 8,
        life: 0,
        maxLife: 0.2,
      });
      if (e.hp <= 0 && this.removeEnemy(e)) {
        this.killEnemy(e, { isSlam: false, isOvercharge: false, isParry: false, brokeShield: true });
      }
    }
    if (triggered > 0) {
      this.audio.playParry();
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.5);
    }
  }

  private updatePellets(dt: number): void {
    const hasMetalStorm = this.build.synergies.includes('metal_storm');
    const styleHoming = this.style.getMusicIntensity() >= 2;

    for (let i = this.pellets.length - 1; i >= 0; i--) {
      const p = this.pellets[i];
      p.prevX = p.x;
      p.prevY = p.y;
      p.portalCooldown = Math.max(0, p.portalCooldown - dt);

      // Subtle homing assist at S / SS / SSS style rank
      if (styleHoming && this.phase === 'wave') {
        const nearest = this.findNearestHostile(p.x, p.y);
        if (nearest && Math.hypot(nearest.x - p.x, nearest.y - p.y) < 280) {
          const desired = Math.atan2(nearest.y - p.y, nearest.x - p.x);
          const spd = Math.hypot(p.vx, p.vy);
          const cur = Math.atan2(p.vy, p.vx);
          const diff = Math.atan2(Math.sin(desired - cur), Math.cos(desired - cur));
          const next = cur + diff * Math.min(1, dt * 4.5);
          p.vx = Math.cos(next) * spd;
          p.vy = Math.sin(next) * spd;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;

      // Portal teleport for pellets (bank shots through portals!)
      if (this.portals && p.portalCooldown <= 0) {
        if (Math.hypot(p.x - this.portals.ax, p.y - this.portals.ay) < this.portals.radius) {
          p.x = this.portals.bx;
          p.y = this.portals.by;
          p.prevX = p.x;
          p.prevY = p.y;
          p.portalCooldown = 0.25;
          this.portals.flashA = 0.8;
          this.portals.flashB = 0.8;
        } else if (Math.hypot(p.x - this.portals.bx, p.y - this.portals.by) < this.portals.radius) {
          p.x = this.portals.ax;
          p.y = this.portals.ay;
          p.prevX = p.x;
          p.prevY = p.y;
          p.portalCooldown = 0.25;
          this.portals.flashA = 0.8;
          this.portals.flashB = 0.8;
        }
      }

      // Check Upgrade Pod hit (protected by armTimer + stray-shot armor!)
      if (this.phase === 'pods') {
        let hitPod = false;
        for (const pod of [...this.pods]) {
          if (Math.hypot(p.x - pod.x, p.y - pod.y) < pod.radius + 8) {
            if (pod.armTimer > 0) {
              // Stray bullets during arming harmlessly deflect off the protective shield
              hitPod = true;
              break;
            }
            this.damageUpgradePod(pod, 1);
            hitPod = true;
            break;
          }
        }
        if (hitPod) {
          this.pellets.splice(i, 1);
          continue;
        }
      }

      // Wall bounce or expire
      let bounced = false;
      if (p.x < ARENA_MARGIN || p.x > this.width - ARENA_MARGIN) {
        if (p.bouncesLeft > 0) {
          p.vx *= -1.06;
          p.x = Math.max(ARENA_MARGIN, Math.min(this.width - ARENA_MARGIN, p.x));
          p.bouncesLeft -= 1;
          bounced = true;
        } else {
          this.onPelletExpired(p);
          this.pellets.splice(i, 1);
          continue;
        }
      }
      if (p.y < ARENA_MARGIN || p.y > this.height - ARENA_MARGIN) {
        if (p.bouncesLeft > 0) {
          p.vy *= -1.06;
          p.y = Math.max(ARENA_MARGIN, Math.min(this.height - ARENA_MARGIN, p.y));
          p.bouncesLeft -= 1;
          bounced = true;
        } else {
          this.onPelletExpired(p);
          this.pellets.splice(i, 1);
          continue;
        }
      }

      // Rail bounce for pellets
      for (const r of this.rails) {
        if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
          if (p.bouncesLeft > 0) {
            if (r.w > r.h) p.vy *= -1;
            else p.vx *= -1;
            p.bouncesLeft -= 1;
            r.flash = 0.8;
            bounced = true;
          } else {
            p.life = 0;
          }
        }
      }

      if (bounced) {
        p.bounceCount += 1;
        p.damage *= this.build.ricochetBounceDamageBonus;
      }

      // Synergy: Metal Storm splits bouncing pellets into homing sparks!
      if (bounced && hasMetalStorm && this.pellets.length < 70) {
        const target = this.findNearestHostile(p.x, p.y);
        const baseA = target ? Math.atan2(target.y - p.y, target.x - p.x) : Math.atan2(p.vy, p.vx);
        for (const off of [-0.22, 0.22]) {
          this.pellets.push({
            x: p.x,
            y: p.y,
            prevX: p.x,
            prevY: p.y,
            vx: Math.cos(baseA + off) * 1180,
            vy: Math.sin(baseA + off) * 1180,
            life: 0.35,
            damage: p.damage * 0.65,
            bouncesLeft: 0,
            bounceCount: p.bounceCount,
            pierceLeft: 0,
            golden: true,
            isSingularitySeed: false,
            portalCooldown: 0.2,
            hitEnemyIds: [],
          });
        }
      }

      if (p.life <= 0) {
        this.onPelletExpired(p);
        this.pellets.splice(i, 1);
        continue;
      }

      // Hit Explosive Cores
      let consumed = false;
      for (const core of this.cores) {
        if (core.alive && Math.hypot(p.x - core.x, p.y - core.y) < core.radius + 8) {
          this.detonateCore(core);
          consumed = true;
          break;
        }
      }
      if (consumed) {
        this.pellets.splice(i, 1);
        continue;
      }

      // Hit enemy bullets (standard intercept outside close parry range)
      for (let b = this.enemyBullets.length - 1; b >= 0; b--) {
        const eb = this.enemyBullets[b];
        if (Math.hypot(p.x - eb.x, p.y - eb.y) < eb.radius + 9) {
          this.enemyBullets.splice(b, 1);
          this.shockwaves.push({
            x: eb.x,
            y: eb.y,
            radius: 4,
            maxRadius: 34,
            color: '#ffd36e',
            life: 0,
            maxLife: 0.15,
            lineWidth: 2,
          });
          consumed = true;
          break;
        }
      }
      if (consumed) {
        this.pellets.splice(i, 1);
        continue;
      }

      // Hit Boss
      if (this.boss && this.damageBossPoint(p.x, p.y, p.damage)) {
        this.onPelletExpired(p);
        this.pellets.splice(i, 1);
        continue;
      }

      // Hit Enemies
      for (const e of [...this.enemies]) {
        if (!this.enemies.includes(e)) continue;
        if (p.hitEnemyIds.includes(e.id)) continue;
        if (Math.hypot(p.x - e.x, p.y - e.y) < e.radius + 8) {
          // Charger frontal energy shield deflects standard non-golden pellets from the front
          if (
            e.kind === 'charger' &&
            !p.golden &&
            isBlockedByFrontShield({
              enemyFacingAngle: e.angle,
              enemyX: e.x,
              enemyY: e.y,
              hitFromX: p.prevX,
              hitFromY: p.prevY,
            })
          ) {
            this.audio.playShellClink();
            this.spawnBurstShards(p.x, p.y, 4, '#ffe27a', 180);
            this.pellets.splice(i, 1);
            break;
          }

          e.hp -= p.damage;
          e.hitFlash = 0.08;
          e.vx += p.vx * 0.1;
          e.vy += p.vy * 0.1;
          p.hitEnemyIds.push(e.id);

          if (p.isSingularitySeed) {
            this.spawnBlackHole(e.x, e.y);
            p.isSingularitySeed = false;
          }

          if (e.hp <= 0 && this.removeEnemy(e)) {
            this.killEnemy(e, {
              isSlam: false,
              isOvercharge: false,
              isParry: false,
              brokeShield: e.kind === 'charger' && p.golden,
            });
          }

          if (p.pierceLeft > 0) {
            p.pierceLeft -= 1;
          } else {
            this.pellets.splice(i, 1);
            break;
          }
        }
      }
    }
  }

  private onPelletExpired(p: Pellet): void {
    if (p.isSingularitySeed) {
      this.spawnBlackHole(
        Math.max(ARENA_MARGIN + 30, Math.min(this.width - ARENA_MARGIN - 30, p.x)),
        Math.max(ARENA_MARGIN + 30, Math.min(this.height - ARENA_MARGIN - 30, p.y))
      );
    }
  }

  private spawnBlackHole(x: number, y: number): void {
    this.audio.playBlackHole();
    this.blackHoles.push({
      x,
      y,
      radius: this.build.singularityRadius || 210,
      life: 0,
      maxLife: this.build.singularityDuration || 1.5,
      synergySlash: this.build.synergies.includes('event_horizon'),
    });
  }

  private updateParriedOrbs(dt: number): void {
    for (let i = this.parriedOrbs.length - 1; i >= 0; i--) {
      const orb = this.parriedOrbs[i];
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;
      orb.life -= dt;

      if (
        orb.life <= 0 ||
        orb.x < ARENA_MARGIN ||
        orb.x > this.width - ARENA_MARGIN ||
        orb.y < ARENA_MARGIN ||
        orb.y > this.height - ARENA_MARGIN
      ) {
        this.parriedOrbs.splice(i, 1);
        continue;
      }

      if (this.boss && this.damageBossPoint(orb.x, orb.y, orb.damage, orb.aoe ? 35 : 8)) {
        if (orb.aoe) {
          this.triggerShockblast(orb.x, orb.y, 170, orb.damage * 0.8, '#fff078');
        }
        this.parriedOrbs.splice(i, 1);
        continue;
      }

      for (const e of [...this.enemies]) {
        if (!this.enemies.includes(e)) continue;
        if (Math.hypot(orb.x - e.x, orb.y - e.y) < e.radius + orb.radius) {
          if (orb.aoe) {
            this.triggerShockblast(orb.x, orb.y, 180, orb.damage, '#fff078');
          } else {
            e.hp -= orb.damage;
            e.hitFlash = 0.1;
            if (e.hp <= 0 && this.removeEnemy(e)) {
              this.killEnemy(e, { isSlam: false, isOvercharge: false, isParry: true, brokeShield: true });
            }
          }
          this.parriedOrbs.splice(i, 1);
          break;
        }
      }
    }
  }

  private updateEnemies(dt: number, realDt: number, playerSpeed: number): void {
    for (const e of [...this.enemies]) {
      if (!this.enemies.includes(e)) continue;
      e.hitFlash = Math.max(0, e.hitFlash - realDt);
      e.grazedCooldown = Math.max(0, e.grazedCooldown - dt);

      const dx = this.player.x - e.x;
      const dy = this.player.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const targetAngle = Math.atan2(dy, dx);
      e.angle = targetAngle;

      if (e.kind === 'swarmer' || e.kind === 'splitter') {
        const spd = (e.miniSplit ? 290 : 210) + this.wave * 9;
        e.vx += ((dx / dist) * spd - e.vx) * Math.min(1, dt * 3.8);
        e.vy += ((dy / dist) * spd - e.vy) * Math.min(1, dt * 3.8);
      } else if (e.kind === 'charger') {
        const spd = 250 + this.wave * 10;
        e.vx += ((dx / dist) * spd - e.vx) * Math.min(1, dt * 2.1);
        e.vy += ((dy / dist) * spd - e.vy) * Math.min(1, dt * 2.1);
      } else if (e.kind === 'brute') {
        const spd = 132 + this.wave * 6;
        e.vx += ((dx / dist) * spd - e.vx) * Math.min(1, dt * 2.4);
        e.vy += ((dy / dist) * spd - e.vy) * Math.min(1, dt * 2.4);
      } else {
        // Sniper
        const desiredDist = 350;
        const radial = dist < desiredDist - 40 ? -130 : dist > desiredDist + 40 ? 150 : 0;
        e.vx += ((dx / dist) * radial + (-dy / dist) * 75 - e.vx) * Math.min(1, dt * 2.6);
        e.vy += ((dy / dist) * radial + (dx / dist) * 75 - e.vy) * Math.min(1, dt * 2.6);

        if (e.chargeTimer > 0) {
          e.chargeTimer -= dt;
          if (e.chargeTimer <= 0) {
            this.enemyBullets.push({
              id: this.nextEntityId++,
              x: e.x + Math.cos(e.aimAngle) * 20,
              y: e.y + Math.sin(e.aimAngle) * 20,
              vx: Math.cos(e.aimAngle) * 530,
              vy: Math.sin(e.aimAngle) * 530,
              radius: 7.5,
              life: 3.5,
              grazed: false,
              portalCooldown: 0,
            });
            e.shootTimer = 2.0 + Math.random() * 0.8;
          }
        } else {
          e.shootTimer -= dt;
          if (e.shootTimer <= 0) {
            e.aimAngle = targetAngle;
            e.chargeTimer = 0.9;
          }
        }
      }

      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.x = Math.max(ARENA_MARGIN + e.radius, Math.min(this.width - ARENA_MARGIN - e.radius, e.x));
      e.y = Math.max(ARENA_MARGIN + e.radius, Math.min(this.height - ARENA_MARGIN - e.radius, e.y));

      const collideDist = this.player.radius + e.radius;
      const curDist = Math.hypot(this.player.x - e.x, this.player.y - e.y);

      // Phantom Slow-Mo close-pass marking
      if (
        this.slowMoActive &&
        this.build.phantomSlowMoMark &&
        curDist < collideDist + this.build.phantomMarkRadius
      ) {
        e.phantomMarked = true;
      }

      // Graze enemy body if flying fast closely past
      if (curDist >= collideDist && curDist < collideDist + 30 && e.grazedCooldown <= 0 && playerSpeed > 320) {
        e.grazedCooldown = 0.8;
        this.triggerGraze(this.player.x, this.player.y);
      }

      // Direct collision: Comet Slam obliterates enemy (with enlarged radius at higher Comet levels!)
      const slamDist = collideDist + (this.player.cometTimer > 0 ? this.build.cometSlamRadiusBonus : 0);
      if (curDist < slamDist) {
        if ((this.player.cometTimer > 0 && playerSpeed > 420) || this.player.overdriveInvulnTimer > 0) {
          if (this.removeEnemy(e)) {
            this.killEnemy(e, {
              isSlam: true,
              isOvercharge: false,
              isParry: false,
              brokeShield: e.kind === 'charger',
            });
          }
        } else if (curDist < collideDist) {
          this.damagePlayer(this.player.x - e.x, this.player.y - e.y);
        }
      }
    }
  }

  private updateBoss(dt: number, realDt: number, playerSpeed: number): void {
    const boss = this.boss;
    if (!boss) return;

    boss.hitFlash = Math.max(0, boss.hitFlash - realDt);
    boss.spinAngle += dt * 0.85;
    for (const n of boss.nodes) {
      n.hitFlash = Math.max(0, n.hitFlash - realDt);
    }

    const totalCurrent =
      boss.coreHp + boss.nodes.reduce((acc, n) => acc + (n.alive ? n.hp : 0), 0);
    boss.displayHp += (totalCurrent - boss.displayHp) * Math.min(1, realDt * 4.5);

    // Gentle hover drift when not dashing
    if (boss.attackState !== 'dash') {
      const targetX = this.width * 0.5 + Math.sin(this.elapsed * 0.7) * (this.width * 0.16);
      const targetY = this.height * 0.34 + Math.cos(this.elapsed * 0.9) * (this.height * 0.1);
      boss.vx += (targetX - boss.x) * 1.4 * dt;
      boss.vy += (targetY - boss.y) * 1.4 * dt;
      boss.vx *= Math.pow(0.25, dt);
      boss.vy *= Math.pow(0.25, dt);
    }

    boss.x += boss.vx * dt;
    boss.y += boss.vy * dt;
    boss.x = Math.max(120, Math.min(this.width - 120, boss.x));
    boss.y = Math.max(110, Math.min(this.height - 130, boss.y));

    boss.attackTimer -= dt;
    if (boss.attackState === 'idle' && boss.attackTimer <= 0) {
      const pattern = boss.attackIndex % 3;
      boss.attackIndex += 1;
      if (pattern === 0) {
        boss.attackState = 'spiral';
        boss.attackTimer = 2.6;
        boss.fireSubTimer = 0;
      } else if (pattern === 1) {
        boss.attackState = 'laser_charge';
        boss.attackTimer = 1.05;
        boss.laserAngle = Math.atan2(this.player.y - boss.y, this.player.x - boss.x) + 0.35;
      } else {
        boss.attackState = 'dash_charge';
        boss.attackTimer = 0.75;
        const dx = this.player.x - boss.x;
        const dy = this.player.y - boss.y;
        const d = Math.hypot(dx, dy) || 1;
        boss.dashDirX = dx / d;
        boss.dashDirY = dy / d;
      }
    } else if (boss.attackState === 'spiral') {
      boss.fireSubTimer -= dt;
      if (boss.fireSubTimer <= 0) {
        boss.fireSubTimer = 0.34;
        for (let k = 0; k < 6; k++) {
          const a = boss.spinAngle * 2 + (Math.PI * 2 * k) / 6;
          this.enemyBullets.push({
            id: this.nextEntityId++,
            x: boss.x + Math.cos(a) * (boss.radius + 10),
            y: boss.y + Math.sin(a) * (boss.radius + 10),
            vx: Math.cos(a) * 340,
            vy: Math.sin(a) * 340,
            radius: 9,
            life: 4.2,
            grazed: false,
            portalCooldown: 0,
          });
        }
      }
      if (boss.attackTimer <= 0) {
        boss.attackState = 'idle';
        boss.attackTimer = 1.2;
      }
    } else if (boss.attackState === 'laser_charge' && boss.attackTimer <= 0) {
      boss.attackState = 'laser_fire';
      boss.attackTimer = 2.1;
      this.audio.playExplosion();
    } else if (boss.attackState === 'laser_fire') {
      boss.laserAngle += dt * 0.58;
      // Check laser hit vs player
      for (let i = 0; i < 4; i++) {
        const a = boss.laserAngle + (Math.PI / 2) * i;
        if (
          pointToRayDistance(this.player.x, this.player.y, boss.x, boss.y, Math.cos(a), Math.sin(a)) <
          this.player.radius + 10
        ) {
          this.damagePlayer(-Math.sin(a), Math.cos(a));
        }
      }
      if (boss.attackTimer <= 0) {
        boss.attackState = 'idle';
        boss.attackTimer = 1.2;
      }
    } else if (boss.attackState === 'dash_charge' && boss.attackTimer <= 0) {
      boss.attackState = 'dash';
      boss.attackTimer = 0.65;
      boss.vx = boss.dashDirX * 820;
      boss.vy = boss.dashDirY * 820;
    } else if (boss.attackState === 'dash' && boss.attackTimer <= 0) {
      boss.attackState = 'idle';
      boss.attackTimer = 1.1;
    }

    // Player collision with Boss (Comet Slam damages Boss & bounces player away safely!)
    const dist = Math.hypot(this.player.x - boss.x, this.player.y - boss.y);
    if (dist < this.player.radius + boss.radius) {
      const nx = (this.player.x - boss.x) / (dist || 1);
      const ny = (this.player.y - boss.y) / (dist || 1);
      if (this.player.cometTimer > 0 && playerSpeed > 440) {
        this.damageBossPoint(this.player.x, this.player.y, 7 * this.build.damageMultiplier, 28);
        this.player.vx = nx * 760;
        this.player.vy = ny * 760;
        this.player.ammo = this.player.maxAmmo;
        this.hitStopTimer = 0.06;
        this.shakeTrauma = 0.8;
        this.audio.playKill(this.combo + 1, true);
      } else {
        this.damagePlayer(nx, ny);
      }
    }
  }

  private removeEnemyBullet(bullet: EnemyBullet): void {
    const idx = this.enemyBullets.indexOf(bullet);
    if (idx !== -1) {
      this.enemyBullets.splice(idx, 1);
    }
  }

  private updateEnemyBullets(dt: number): void {
    for (const b of [...this.enemyBullets]) {
      if (!this.enemyBullets.includes(b)) continue;
      b.portalCooldown = Math.max(0, b.portalCooldown - dt);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (
        b.life <= 0 ||
        b.x < ARENA_MARGIN ||
        b.x > this.width - ARENA_MARGIN ||
        b.y < ARENA_MARGIN ||
        b.y > this.height - ARENA_MARGIN
      ) {
        this.removeEnemyBullet(b);
        continue;
      }

      // Cover rails block enemy bullets
      let blocked = false;
      for (const r of this.rails) {
        if (b.x >= r.x && b.x <= r.x + r.w && b.y >= r.y && b.y <= r.y + r.h) {
          r.flash = 0.6;
          blocked = true;
          break;
        }
      }
      if (blocked) {
        this.removeEnemyBullet(b);
        continue;
      }

      const d = Math.hypot(b.x - this.player.x, b.y - this.player.y);
      const hitDist = b.radius + this.player.radius - 3;
      if (d < hitDist) {
        this.removeEnemyBullet(b);
        this.damagePlayer(b.vx, b.vy);
      } else if (!b.grazed && d < hitDist + 34) {
        b.grazed = true;
        this.triggerGraze(b.x, b.y);
      }
    }
  }

  private triggerGraze(x: number, y: number): void {
    this.player.slowMoEnergy = Math.min(1, this.player.slowMoEnergy + 0.18);
    this.audio.playGraze();
    this.recordStyle('graze');
    this.shockwaves.push({
      x,
      y,
      radius: 4,
      maxRadius: 32,
      color: '#7df2ff',
      life: 0,
      maxLife: 0.16,
      lineWidth: 2,
    });
    this.spawnCallout(this.player.x, this.player.y - 28, 'GRAZE!', '#7df2ff', 0.85);
  }

  private updateParticlesAndFx(dt: number, realDt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        if (p.shape === 'shell') {
          this.effects.bakeShell(p.x, p.y, p.rotation);
        }
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.spin * dt;

      if (p.bounce) {
        if (p.shape === 'shell' && !p.clinked && p.life > 0.22) {
          p.clinked = true;
          this.audio.playShellClink();
        }
        if (p.y < ARENA_MARGIN + p.size || p.y > this.height - ARENA_MARGIN - p.size) {
          p.y = Math.max(ARENA_MARGIN + p.size, Math.min(this.height - ARENA_MARGIN - p.size, p.y));
          p.vy *= -0.65;
        }
        if (p.x < ARENA_MARGIN + p.size || p.x > this.width - ARENA_MARGIN - p.size) {
          p.x = Math.max(ARENA_MARGIN + p.size, Math.min(this.width - ARENA_MARGIN - p.size, p.x));
          p.vx *= -0.65;
        }
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = 1 - Math.pow(1 - s.life / s.maxLife, 3);
      s.radius = s.maxRadius * t;
    }

    for (let i = this.railBeams.length - 1; i >= 0; i--) {
      const r = this.railBeams[i];
      r.life += realDt;
      if (r.life >= r.maxLife) this.railBeams.splice(i, 1);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const a = this.afterimages[i];
      a.life += dt;
      if (a.life >= a.maxLife) this.afterimages.splice(i, 1);
    }

    for (let i = this.ribbonTrail.length - 1; i >= 0; i--) {
      const pt = this.ribbonTrail[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) this.ribbonTrail.splice(i, 1);
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life += realDt;
      c.y += c.vy * realDt;
      c.vy *= Math.pow(0.18, realDt);
      if (c.life >= c.maxLife) this.callouts.splice(i, 1);
    }
  }

  private getEffectiveDragRetention(): number {
    return this.anomaly === 'low_drag'
      ? Math.min(0.86, this.build.dragRetention + 0.34)
      : this.build.dragRetention;
  }

  private isMouseLockedOnTarget(): boolean {
    if (this.phase === 'title') {
      return Math.abs(this.mouseX - this.width * 0.5) < 250 && Math.abs(this.mouseY - this.height * 0.34) < 95;
    }
    for (const pod of this.pods) {
      if (Math.hypot(this.mouseX - pod.x, this.mouseY - pod.y) < pod.radius + 36) return true;
    }
    for (const core of this.cores) {
      if (core.alive && Math.hypot(this.mouseX - core.x, this.mouseY - core.y) < core.radius + 26) return true;
    }
    for (const e of this.enemies) {
      if (Math.hypot(this.mouseX - e.x, this.mouseY - e.y) < e.radius + 28) return true;
    }
    if (this.boss && Math.hypot(this.mouseX - this.boss.x, this.mouseY - this.boss.y) < this.boss.radius + 60) {
      return true;
    }
    return false;
  }

  private render(): void {
    renderFrame(this.ctx, {
      width: this.width,
      height: this.height,
      renderScale: this.dpr * this.viewScale,
      arenaMargin: ARENA_MARGIN,
      time: this.elapsed,
      phase: this.phase,
      anomaly: this.anomaly,
      isFever: this.style.isFever(),
      slowMoActive: this.slowMoActive,
      slowMoBlend: this.slowMoBlend,
      shakeTrauma: this.shakeTrauma,
      camKickX: this.camKickX,
      camKickY: this.camKickY,
      wallFlash: this.wallFlash,
      dragRetention: this.getEffectiveDragRetention(),
      recoilImpulse: 860 * this.build.recoilMultiplier,
      mouseX: this.mouseX,
      mouseY: this.mouseY,
      showReticle: !this.touchMode || this.aimTouchId !== null,
      reticleBloom: this.reticleBloom,
      targetLocked: this.isMouseLockedOnTarget(),
      player: this.player,
      build: this.build,
      pellets: this.pellets,
      railBeams: this.railBeams,
      enemyBullets: this.enemyBullets,
      parriedOrbs: this.parriedOrbs,
      enemies: this.enemies,
      boss: this.boss,
      bumpers: this.bumpers,
      rails: this.rails,
      cores: this.cores,
      portals: this.portals,
      blackHoles: this.blackHoles,
      pods: this.pods,
      particles: this.particles,
      shockwaves: this.shockwaves,
      afterimages: this.afterimages,
      ribbonTrail: this.ribbonTrail,
      callouts: this.callouts,
      effects: this.effects,
    });
  }
}

function pointToRayDistance(
  px: number,
  py: number,
  rx: number,
  ry: number,
  dx: number,
  dy: number
): number {
  const vx = px - rx;
  const vy = py - ry;
  const proj = vx * dx + vy * dy;
  if (proj < 0) return Infinity;
  return Math.abs(vx * dy - vy * dx);
}
