import type {
  Afterimage,
  ArenaAnomaly,
  BlackHole,
  Boss,
  Bumper,
  CoverRail,
  Enemy,
  EnemyBullet,
  ExplosiveCore,
  FloatingCallout,
  GamePhase,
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
import type { VisualEffectsLayer } from './effects';
import {
  drawArenaProps,
  drawBossEntity,
  drawEnemyEntity,
  drawPlayerEntity,
  drawTitleTarget,
  drawUpgradePods,
} from './entitiesDraw';

export interface RenderSnapshot {
  width: number;
  height: number;
  renderScale: number;
  arenaMargin: number;
  time: number;
  phase: GamePhase;
  anomaly: ArenaAnomaly;
  isFever: boolean;
  slowMoActive: boolean;
  slowMoBlend: number;
  shakeTrauma: number;
  camKickX: number;
  camKickY: number;
  wallFlash: { top: number; bottom: number; left: number; right: number };
  dragRetention: number;
  recoilImpulse: number;
  mouseX: number;
  mouseY: number;
  showReticle: boolean;
  reticleBloom: number;
  targetLocked: boolean;
  player: Player;
  build: PlayerBuild;
  pellets: readonly Pellet[];
  railBeams: readonly RailBeam[];
  enemyBullets: readonly EnemyBullet[];
  parriedOrbs: readonly ParriedOrb[];
  enemies: readonly Enemy[];
  boss: Boss | null;
  bumpers: readonly Bumper[];
  rails: readonly CoverRail[];
  cores: readonly ExplosiveCore[];
  portals: PortalPair | null;
  blackHoles: readonly BlackHole[];
  pods: readonly UpgradePod[];
  particles: readonly Particle[];
  shockwaves: readonly Shockwave[];
  afterimages: readonly Afterimage[];
  ribbonTrail: readonly RibbonPoint[];
  callouts: readonly FloatingCallout[];
  effects: VisualEffectsLayer;
}

const RAINBOW_STRIPES = ['#ff3b8d', '#ff9642', '#ffe26a', '#5effb8', '#38e8ff', '#b86bff'];

export function renderFrame(c: CanvasRenderingContext2D, s: RenderSnapshot): void {
  c.save();
  c.scale(s.renderScale, s.renderScale);

  // Dynamic background color responding to Fever / Slow-Mo
  c.fillStyle = s.isFever ? '#120d07' : s.slowMoBlend > 0.08 ? '#060c16' : '#090b11';
  c.fillRect(0, 0, s.width, s.height);

  // Camera zoom, directional kick, trauma shake
  const shakeMag = s.shakeTrauma * s.shakeTrauma * 19;
  const sx = (Math.random() - 0.5) * 2 * shakeMag + s.camKickX;
  const sy = (Math.random() - 0.5) * 2 * shakeMag + s.camKickY;
  const zoom = 1 + s.slowMoBlend * 0.04 + (s.isFever ? 0.012 : 0);

  c.translate(s.width / 2 + sx, s.height / 2 + sy);
  c.scale(zoom, zoom);
  c.translate(-s.width / 2, -s.height / 2);

  drawCyberGrid(c, s);
  s.effects.drawDecals(c);
  s.effects.drawMuzzleLights(c);
  drawArenaWalls(c, s);

  if (s.phase === 'title') {
    drawTitleTarget(c, s.width * 0.5, s.height * 0.34, s.time);
  }

  drawArenaProps(c, s.bumpers, s.rails, s.cores, s.portals, s.blackHoles, s.time);
  drawAimAndRecoilArc(c, s);

  // Shockwaves (with multi-ring prismatic rainbow dispersion on Parry / Synergy / SSS!)
  for (const sw of s.shockwaves) {
    const alpha = Math.max(0, 1 - sw.life / sw.maxLife);
    c.save();
    if (sw.prismatic) {
      c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < RAINBOW_STRIPES.length; k++) {
        const ringR = Math.max(2, sw.radius - k * 5.5);
        c.strokeStyle = RAINBOW_STRIPES[k];
        c.globalAlpha = alpha * 0.72;
        c.lineWidth = Math.max(1.5, sw.lineWidth * alpha * 0.72);
        c.beginPath();
        c.arc(sw.x, sw.y, ringR, 0, Math.PI * 2);
        c.stroke();
      }
    } else {
      c.strokeStyle = sw.color;
      c.globalAlpha = alpha * 0.88;
      c.lineWidth = sw.lineWidth * alpha;
      c.beginPath();
      c.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  }

  // Piercing Overcharge / Fever Rail Beams (layered prismatic rainbow ribbons!)
  for (const beam of s.railBeams) {
    const alpha = Math.max(0, 1 - beam.life / beam.maxLife);
    c.save();
    c.lineCap = 'round';
    if (beam.prismatic) {
      const dx = beam.x2 - beam.x1;
      const dy = beam.y2 - beam.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      c.globalCompositeOperation = 'lighter';
      const bandGap = beam.width * 0.22 * alpha;
      for (let k = 0; k < RAINBOW_STRIPES.length; k++) {
        const offset = (k - (RAINBOW_STRIPES.length - 1) / 2) * bandGap;
        c.strokeStyle = RAINBOW_STRIPES[k];
        c.lineWidth = Math.max(2, beam.width * 0.34 * alpha);
        c.globalAlpha = alpha * 0.82;
        c.beginPath();
        c.moveTo(beam.x1 + nx * offset, beam.y1 + ny * offset);
        c.lineTo(beam.x2 + nx * offset, beam.y2 + ny * offset);
        c.stroke();
      }
      c.strokeStyle = '#ffffff';
      c.lineWidth = beam.width * alpha * 0.36;
      c.globalAlpha = alpha;
      c.beginPath();
      c.moveTo(beam.x1, beam.y1);
      c.lineTo(beam.x2, beam.y2);
      c.stroke();
    } else {
      c.strokeStyle = beam.color;
      c.lineWidth = beam.width * alpha;
      c.shadowColor = beam.color;
      c.shadowBlur = 24;
      c.globalAlpha = alpha;
      c.beginPath();
      c.moveTo(beam.x1, beam.y1);
      c.lineTo(beam.x2, beam.y2);
      c.stroke();

      c.strokeStyle = '#ffffff';
      c.lineWidth = beam.width * alpha * 0.38;
      c.stroke();
    }
    c.restore();
  }

  // Silky 6-Stripe Prismatic Rainbow Ribbon Trail behind player during high-speed recoil & Fever
  if (s.ribbonTrail.length >= 2) {
    drawRainbowRibbon(c, s.ribbonTrail, s.time);
  }

  // Player afterimages
  for (const a of s.afterimages) {
    const alpha = (1 - a.life / a.maxLife) * 0.45;
    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = a.color;
    c.beginPath();
    c.arc(a.x, a.y, a.radius * (0.62 + (1 - a.life / a.maxLife) * 0.38), 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  // Particles
  for (const p of s.particles) {
    const alpha = Math.max(0, 1 - p.life / p.maxLife);
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.rotation);
    c.globalAlpha = p.shape === 'shell' ? Math.min(1, alpha * 2) : alpha;
    c.fillStyle = p.color;
    if (p.shape === 'shell') {
      c.fillRect(-p.size * 0.72, -p.size * 0.35, p.size * 1.44, p.size * 0.7);
    } else if (p.shape === 'shard') {
      c.beginPath();
      c.moveTo(p.size, 0);
      c.lineTo(-p.size * 0.7, p.size * 0.65);
      c.lineTo(-p.size * 0.5, -p.size * 0.65);
      c.closePath();
      c.fill();
    } else {
      c.beginPath();
      c.arc(0, 0, p.size, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  // Buckshot pellet tracers (ricocheting pellets refract through rainbow prism colors!)
  c.save();
  c.lineCap = 'round';
  for (const p of s.pellets) {
    const prismColor =
      p.bounceCount > 0
        ? RAINBOW_STRIPES[(p.bounceCount + 2) % RAINBOW_STRIPES.length]
        : p.golden
          ? '#ff9642'
          : '#ffae34';
    c.strokeStyle = p.bounceCount > 0 ? '#ffffff' : p.golden ? '#fff7b0' : '#fff5d6';
    c.lineWidth = p.golden || p.bounceCount > 0 ? 5 : 3.8;
    c.shadowColor = prismColor;
    c.shadowBlur = p.golden || p.bounceCount > 0 ? 18 : 11;
    c.beginPath();
    c.moveTo(p.prevX, p.prevY);
    c.lineTo(p.x, p.y);
    c.stroke();
  }
  c.restore();

  // Parried super golden counter-orbs
  for (const orb of s.parriedOrbs) {
    c.save();
    c.fillStyle = '#fff59d';
    c.shadowColor = '#ffd36e';
    c.shadowBlur = 24;
    c.beginPath();
    c.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2.5;
    c.stroke();
    c.restore();
  }

  // Enemy bullets
  for (const b of s.enemyBullets) {
    c.save();
    c.fillStyle = '#ff4d6d';
    c.shadowColor = '#ff3858';
    c.shadowBlur = 16;
    c.beginPath();
    c.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(b.x, b.y, b.radius * 0.45, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  // In-world Upgrade Pods (zero-interruption!)
  if (s.pods.length > 0) {
    drawUpgradePods(c, s.pods, s.mouseX, s.mouseY, s.time);
  }

  // Enemies & Boss
  for (const e of s.enemies) {
    drawEnemyEntity(c, e, s.time);
  }
  if (s.boss) {
    drawBossEntity(c, s.boss);
  }

  // Player
  drawPlayerEntity(c, s.player, s.build, s.slowMoActive, s.isFever);

  // Floating combat callouts
  for (const cal of s.callouts) {
    const alpha = Math.max(0, 1 - cal.life / cal.maxLife);
    c.save();
    c.globalAlpha = alpha;
    c.font = `900 ${Math.round(16 * cal.scale)}px "Segoe UI", "Microsoft YaHei", sans-serif`;
    c.textAlign = 'center';
    c.fillStyle = cal.color;
    c.shadowColor = cal.color;
    c.shadowBlur = 12;
    c.fillText(cal.text, cal.x, cal.y);
    c.restore();
  }

  c.restore();

  // Screen-space Overlays: Bullet-time cyan vignette, Fever gold glow, Chromatic Aberration edge bars
  c.save();
  c.scale(s.renderScale, s.renderScale);

  if (s.slowMoBlend > 0.02) {
    const grad = c.createRadialGradient(
      s.width / 2,
      s.height / 2,
      s.height * 0.3,
      s.width / 2,
      s.height / 2,
      s.width * 0.65
    );
    grad.addColorStop(0, 'rgba(56, 232, 255, 0)');
    grad.addColorStop(1, `rgba(18, 175, 224, ${0.3 * s.slowMoBlend})`);
    c.fillStyle = grad;
    c.fillRect(0, 0, s.width, s.height);
  }

  if (s.isFever) {
    const pulse = 0.14 + Math.sin(s.time * 8) * 0.05;
    const grad = c.createRadialGradient(
      s.width / 2,
      s.height / 2,
      s.height * 0.36,
      s.width / 2,
      s.height / 2,
      s.width * 0.68
    );
    grad.addColorStop(0, 'rgba(255, 196, 72, 0)');
    grad.addColorStop(1, `rgba(255, 168, 42, ${pulse})`);
    c.fillStyle = grad;
    c.fillRect(0, 0, s.width, s.height);
  }

  // Critical 1-HP crimson heartbeat edge vignette
  if (s.phase === 'wave' && s.player.hp === 1) {
    const danger = 0.16 + Math.sin(s.time * 7.5) * 0.08;
    const grad = c.createRadialGradient(
      s.width / 2,
      s.height / 2,
      s.height * 0.34,
      s.width / 2,
      s.height / 2,
      s.width * 0.66
    );
    grad.addColorStop(0, 'rgba(255, 35, 70, 0)');
    grad.addColorStop(1, `rgba(255, 35, 70, ${danger})`);
    c.fillStyle = grad;
    c.fillRect(0, 0, s.width, s.height);
  }

  if (s.effects.chromaticFlash > 0.04) {
    const a = s.effects.chromaticFlash * 0.24;
    c.strokeStyle = `rgba(255, 56, 98, ${a})`;
    c.lineWidth = 10;
    c.strokeRect(6, 6, s.width - 12, s.height - 12);
    c.strokeStyle = `rgba(56, 232, 255, ${a})`;
    c.lineWidth = 6;
    c.strokeRect(14, 14, s.width - 28, s.height - 28);
  }

  // Diegetic Tactical Crosshair (always shown on desktop; shown while aiming on touch devices)
  if (s.phase !== 'gameover' && s.showReticle) {
    drawTacticalReticle(c, s);
  }

  c.restore();
}

function drawTacticalReticle(c: CanvasRenderingContext2D, s: RenderSnapshot): void {
  const x = s.mouseX;
  const y = s.mouseY;
  const radius = 14 + s.reticleBloom * 14 - (s.targetLocked ? 3 : 0);
  const color = s.targetLocked
    ? '#ffd36e'
    : s.slowMoActive
      ? '#7df2ff'
      : s.player.ammo === 0
        ? '#ff4d6d'
        : '#e6f0ff';

  c.save();
  c.translate(x, y);

  // Subtle ammo indicator dots hugging the reticle so eyes stay on target
  for (let i = 0; i < s.player.maxAmmo; i++) {
    const a = Math.PI * 0.65 + (i - 1) * 0.38;
    const loaded = i < s.player.ammo;
    c.fillStyle = loaded ? '#ffd36e' : 'rgba(255, 255, 255, 0.16)';
    c.beginPath();
    c.arc(Math.cos(a) * (radius + 9), Math.sin(a) * (radius + 9), 2.3, 0, Math.PI * 2);
    c.fill();
  }

  c.strokeStyle = color;
  c.lineWidth = s.targetLocked ? 2.4 : 1.8;
  c.shadowColor = color;
  c.shadowBlur = s.targetLocked || s.slowMoActive ? 12 : 4;

  // 4 dynamic tactical brackets
  const inner = radius * 0.55;
  const outer = radius;
  c.beginPath();
  c.moveTo(-outer, 0);
  c.lineTo(-inner, 0);
  c.moveTo(inner, 0);
  c.lineTo(outer, 0);
  c.moveTo(0, -outer);
  c.lineTo(0, -inner);
  c.moveTo(0, inner);
  c.lineTo(0, outer);
  c.stroke();

  if (s.slowMoActive || s.targetLocked) {
    c.rotate(s.time * (s.slowMoActive ? 2.6 : 1.2));
    c.setLineDash([7, 7]);
    c.lineWidth = 1.4;
    c.beginPath();
    c.arc(0, 0, radius + 3, 0, Math.PI * 2);
    c.stroke();
  }

  // Center pinpoint dot
  c.fillStyle = color;
  c.beginPath();
  c.arc(0, 0, 2, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function drawRainbowRibbon(
  c: CanvasRenderingContext2D,
  trail: readonly RibbonPoint[],
  time: number
): void {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  c.lineJoin = 'round';

  const count = RAINBOW_STRIPES.length;
  const phaseShift = Math.floor(time * 8);

  for (let sIdx = 0; sIdx < count; sIdx++) {
    const stripeColor = RAINBOW_STRIPES[(sIdx + phaseShift) % count];
    const normalizedBand = sIdx - (count - 1) / 2;
    c.strokeStyle = stripeColor;

    for (let i = 1; i < trail.length; i++) {
      const prev = trail[i - 1];
      const curr = trail[i];
      if (curr.breakBefore) continue;

      const lifeRatio = Math.max(0, 1 - curr.life / curr.maxLife);
      if (lifeRatio <= 0.02) continue;

      const spreadPrev = Math.max(0, 1 - prev.life / prev.maxLife) * 4.4 * prev.intensity;
      const spreadCurr = lifeRatio * 4.4 * curr.intensity;

      c.globalAlpha = lifeRatio * 0.62 * curr.intensity;
      c.lineWidth = Math.max(1.2, lifeRatio * 4.2 * curr.intensity);
      c.beginPath();
      c.moveTo(prev.x + prev.nx * normalizedBand * spreadPrev, prev.y + prev.ny * normalizedBand * spreadPrev);
      c.lineTo(curr.x + curr.nx * normalizedBand * spreadCurr, curr.y + curr.ny * normalizedBand * spreadCurr);
      c.stroke();
    }
  }

  c.restore();
}

function drawCyberGrid(c: CanvasRenderingContext2D, s: RenderSnapshot): void {
  const step = 64;
  const m = s.arenaMargin;
  const beatPulse = 0.035 + Math.sin(s.time * 6.7) * 0.01;
  c.save();
  c.strokeStyle = s.isFever
    ? `rgba(255, 186, 68, ${beatPulse * 2.4})`
    : s.slowMoBlend > 0.2
      ? `rgba(56, 232, 255, ${beatPulse * 2.1})`
      : `rgba(180, 205, 245, ${beatPulse})`;
  c.lineWidth = 1;
  c.beginPath();
  for (let x = m; x <= s.width - m; x += step) {
    c.moveTo(x, m);
    c.lineTo(x, s.height - m);
  }
  for (let y = m; y <= s.height - m; y += step) {
    c.moveTo(m, y);
    c.lineTo(s.width - m, y);
  }
  c.stroke();

  // Subtle 128 BPM pulsing center arena emblem rings for visual anchor & depth
  const ringPulse = 1 + Math.sin(s.time * (128 / 60) * Math.PI) * 0.025;
  c.strokeStyle = s.isFever ? 'rgba(255, 196, 86, 0.12)' : 'rgba(56, 232, 255, 0.07)';
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(s.width / 2, s.height / 2, 130 * ringPulse, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  c.arc(s.width / 2, s.height / 2, 260, 0, Math.PI * 2);
  c.stroke();

  if (s.anomaly !== 'none') {
    c.fillStyle = s.anomaly === 'low_drag' ? 'rgba(115, 184, 255, 0.09)' : 'rgba(94, 255, 184, 0.09)';
    c.font = '900 44px "Segoe UI", "Microsoft YaHei", sans-serif';
    c.textAlign = 'center';
    c.fillText(
      s.anomaly === 'low_drag' ? '零阻冰面 · ZERO DRAG' : '超弹力壁垒 · SUPER BOUNCE',
      s.width / 2,
      s.height * 0.88
    );
  }
  c.restore();
}

function drawArenaWalls(c: CanvasRenderingContext2D, s: RenderSnapshot): void {
  const m = s.arenaMargin;
  const drawEdge = (x1: number, y1: number, x2: number, y2: number, flash: number) => {
    c.save();
    const baseColor = s.isFever
      ? 'rgba(255, 196, 86, 0.42)'
      : s.anomaly === 'super_bounce'
        ? 'rgba(94, 255, 184, 0.45)'
        : 'rgba(255, 255, 255, 0.18)';
    c.strokeStyle = flash > 0.05 ? `rgba(56, 232, 255, ${0.4 + flash * 0.6})` : baseColor;
    c.lineWidth = 2.5 + flash * 4.5;
    if (flash > 0.05) {
      c.shadowColor = '#38e8ff';
      c.shadowBlur = 20 * flash;
    }
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
    c.restore();
  };
  drawEdge(m, m, s.width - m, m, s.wallFlash.top);
  drawEdge(m, s.height - m, s.width - m, s.height - m, s.wallFlash.bottom);
  drawEdge(m, m, m, s.height - m, s.wallFlash.left);
  drawEdge(s.width - m, m, s.width - m, s.height - m, s.wallFlash.right);
}

function drawAimAndRecoilArc(c: CanvasRenderingContext2D, s: RenderSnapshot): void {
  const a = s.player.aimAngle;
  const baseAlpha = 0.14 + s.slowMoBlend * 0.56;
  const spread = 0.24;

  c.save();
  c.strokeStyle = s.player.charging ? `rgba(255, 140, 56, ${0.45 + s.slowMoBlend * 0.4})` : `rgba(255, 196, 86, ${baseAlpha})`;
  c.lineWidth = s.player.charging ? 2.2 : 1.5;
  c.setLineDash([6, 6]);
  const coneLen = 190 + s.slowMoBlend * 180;
  for (const offset of [-spread * 0.5, spread * 0.5]) {
    c.beginPath();
    c.moveTo(s.player.x, s.player.y);
    c.lineTo(s.player.x + Math.cos(a + offset) * coneLen, s.player.y + Math.sin(a + offset) * coneLen);
    c.stroke();
  }

  // Backward zero-G recoil trajectory prediction (includes 1-bounce wall bank preview!)
  if (s.player.ammo > 0) {
    let px = s.player.x;
    let py = s.player.y;
    let vx = s.player.vx * 0.35 - Math.cos(a) * s.recoilImpulse;
    let vy = s.player.vy * 0.35 - Math.sin(a) * s.recoilImpulse;
    const minX = s.arenaMargin + s.player.radius;
    const maxX = s.width - s.arenaMargin - s.player.radius;
    const minY = s.arenaMargin + s.player.radius;
    const maxY = s.height - s.arenaMargin - s.player.radius;
    const stepDt = 0.038;

    c.setLineDash([]);
    c.fillStyle = `rgba(56, 232, 255, ${0.24 + s.slowMoBlend * 0.66})`;
    for (let step = 1; step <= 9; step++) {
      vx *= Math.pow(s.dragRetention, stepDt);
      vy *= Math.pow(s.dragRetention, stepDt);
      px += vx * stepDt;
      py += vy * stepDt;
      if (px < minX) {
        px = minX + (minX - px);
        vx = Math.abs(vx) * 0.86;
      } else if (px > maxX) {
        px = maxX - (px - maxX);
        vx = -Math.abs(vx) * 0.86;
      }
      if (py < minY) {
        py = minY + (minY - py);
        vy = Math.abs(vy) * 0.86;
      } else if (py > maxY) {
        py = maxY - (py - maxY);
        vy = -Math.abs(vy) * 0.86;
      }
      c.beginPath();
      c.arc(px, py, Math.max(2, 5.2 - step * 0.35), 0, Math.PI * 2);
      c.fill();
    }
  }
  c.restore();
}
