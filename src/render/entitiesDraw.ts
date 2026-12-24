import { OVERCHARGE_MIN_SECONDS, SUPERSONIC_THRESHOLD } from '@/domain/combatRules';
import type {
  BlackHole,
  Boss,
  Bumper,
  CoverRail,
  Enemy,
  ExplosiveCore,
  Player,
  PlayerBuild,
  PortalPair,
  UpgradePod,
} from '@/domain/types';

export function drawTitleTarget(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  time: number
): void {
  const pulse = 1 + Math.sin(time * 3.4) * 0.025;
  c.save();
  c.translate(cx, cy);
  c.scale(pulse, pulse);

  // Subtle dark glass chamfered backdrop plate
  c.fillStyle = 'rgba(11, 15, 26, 0.72)';
  c.beginPath();
  c.moveTo(-248, -74);
  c.lineTo(-228, -94);
  c.lineTo(248, -94);
  c.lineTo(248, 74);
  c.lineTo(228, 94);
  c.lineTo(-248, 94);
  c.closePath();
  c.fill();

  c.strokeStyle = 'rgba(255, 196, 86, 0.42)';
  c.lineWidth = 1.8;
  c.stroke();

  // Glowing golden corner brackets
  c.strokeStyle = '#ffd36e';
  c.lineWidth = 3.5;
  c.shadowColor = '#ffae34';
  c.shadowBlur = 16;
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    c.beginPath();
    c.moveTo(sx * 260, sy * 62);
    c.lineTo(sx * 260, sy * 102);
    c.lineTo(sx * 222, sy * 102);
    c.stroke();
  }

  // Top telemetry tag
  c.shadowBlur = 0;
  c.textAlign = 'center';
  c.fillStyle = 'rgba(56, 232, 255, 0.75)';
  c.font = '800 11px "Segoe UI", sans-serif';
  c.fillText('ZERO-G KINETIC ARENA  //  ENDLESS MODE', 0, -56);

  // Main kinetic title
  c.fillStyle = '#ffd36e';
  c.shadowColor = '#ffae34';
  c.shadowBlur = 32;
  c.font = '900 60px "Segoe UI", "Microsoft YaHei", sans-serif';
  c.fillText('反 冲 · RECOIL', 0, 12);

  // Pulsing call-to-action pill
  const ctaAlpha = 0.72 + Math.sin(time * 5.2) * 0.25;
  c.shadowBlur = 14;
  c.shadowColor = '#38e8ff';
  c.fillStyle = `rgba(56, 232, 255, ${ctaAlpha})`;
  c.font = '800 15px "Segoe UI", "Microsoft YaHei", sans-serif';
  c.fillText('[ 瞄准轰碎此标牌 · 立即开战 ]', 0, 62);

  c.restore();
}

export function drawArenaProps(
  c: CanvasRenderingContext2D,
  bumpers: readonly Bumper[],
  rails: readonly CoverRail[],
  cores: readonly ExplosiveCore[],
  portals: PortalPair | null,
  blackHoles: readonly BlackHole[],
  time: number
): void {
  // Paired Portal Gates
  if (portals) {
    drawPortal(c, portals.ax, portals.ay, portals.radius, '#38e8ff', portals.flashA, time);
    drawPortal(c, portals.bx, portals.by, portals.radius, '#ff9642', portals.flashB, -time);
  }

  // Cover Rails
  for (const r of rails) {
    c.save();
    c.fillStyle = r.flash > 0.05 ? '#ffffff' : '#1b2436';
    c.strokeStyle = r.flash > 0.05 ? '#ffd36e' : '#5e7aa8';
    c.lineWidth = 2.5;
    c.shadowColor = r.flash > 0.05 ? '#ffd36e' : '#38e8ff';
    c.shadowBlur = 8 + r.flash * 16;
    c.fillRect(r.x, r.y, r.w, r.h);
    c.strokeRect(r.x, r.y, r.w, r.h);
    c.restore();
  }

  // Pinball Charge Bumpers
  for (const b of bumpers) {
    c.save();
    c.translate(b.x, b.y);
    c.rotate(time * 0.6);
    const scale = 1 + b.flash * 0.25;
    c.scale(scale, scale);

    c.fillStyle = b.flash > 0.05 ? '#ffffff' : 'rgba(22, 46, 68, 0.85)';
    c.strokeStyle = b.flash > 0.05 ? '#ffd36e' : '#38e8ff';
    c.lineWidth = 3.5;
    c.shadowColor = '#38e8ff';
    c.shadowBlur = 14 + b.flash * 22;

    drawPolygon(c, 6, b.radius);
    c.fill();
    c.stroke();

    c.strokeStyle = '#ffd36e';
    c.lineWidth = 2;
    drawPolygon(c, 6, b.radius * 0.52);
    c.stroke();
    c.restore();
  }

  // Explosive Red Cores (with subtle recharge ring while respawning)
  for (const core of cores) {
    if (!core.alive) {
      if (core.respawnTimer > 0) {
        const pct = Math.max(0, 1 - core.respawnTimer / 9);
        c.save();
        c.strokeStyle = 'rgba(255, 77, 109, 0.38)';
        c.lineWidth = 2.5;
        c.beginPath();
        c.arc(core.x, core.y, core.radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
        c.stroke();
        c.restore();
      }
      continue;
    }
    const pulse = 1 + Math.sin(time * 6 + core.pulse) * 0.09;
    c.save();
    c.translate(core.x, core.y);
    c.scale(pulse, pulse);
    c.fillStyle = '#ff3858';
    c.shadowColor = '#ff3858';
    c.shadowBlur = 20;
    drawPolygon(c, 8, core.radius);
    c.fill();
    c.strokeStyle = '#ffd36e';
    c.lineWidth = 2.5;
    c.stroke();

    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(0, 0, core.radius * 0.35, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  // Singularity Black Holes
  for (const bh of blackHoles) {
    const ratio = bh.life / bh.maxLife;
    const pulse = 1 + Math.sin(time * 18) * 0.1;
    c.save();
    c.translate(bh.x, bh.y);

    c.strokeStyle = bh.synergySlash ? '#ffe27a' : '#c86bff';
    c.lineWidth = 2.5;
    c.globalAlpha = Math.max(0.2, 1 - ratio * 0.6);
    c.beginPath();
    c.arc(0, 0, bh.radius * (0.85 + Math.sin(time * 10) * 0.08), 0, Math.PI * 2);
    c.stroke();

    c.fillStyle = '#07030d';
    c.shadowColor = '#c86bff';
    c.shadowBlur = 32;
    c.beginPath();
    c.arc(0, 0, 22 * pulse, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#f0c8ff';
    c.lineWidth = 3;
    c.stroke();
    c.restore();
  }
}

function drawPortal(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  flash: number,
  time: number
): void {
  c.save();
  c.translate(x, y);
  c.strokeStyle = color;
  c.shadowColor = color;
  c.shadowBlur = 18 + flash * 24;
  c.lineWidth = 3.5 + flash * 3;
  c.beginPath();
  c.arc(0, 0, radius, 0, Math.PI * 2);
  c.stroke();

  c.rotate(time * 3);
  c.setLineDash([12, 10]);
  c.lineWidth = 2;
  c.beginPath();
  c.arc(0, 0, radius * 0.68, 0, Math.PI * 2);
  c.stroke();

  c.fillStyle = color;
  c.globalAlpha = 0.14 + flash * 0.35;
  c.beginPath();
  c.arc(0, 0, radius * 0.9, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

export function drawUpgradePods(
  c: CanvasRenderingContext2D,
  pods: readonly UpgradePod[],
  aimX: number,
  aimY: number,
  time: number
): void {
  for (const pod of pods) {
    const hoverY = pod.y + Math.sin(time * 3.2 + pod.bobPhase) * 7;
    const arming = pod.armTimer > 0;
    const isAimed = !arming && Math.hypot(aimX - pod.x, aimY - hoverY) < pod.radius + 42;
    const accent = pod.mod?.color ?? pod.bonus?.color ?? '#ffd36e';
    const title = pod.mod?.name ?? pod.bonus?.name ?? '超频';
    const code = pod.mod?.code ?? pod.bonus?.code ?? 'OVERDRIVE';
    const isCursed = Boolean(pod.mod?.cursed);

    const shakeX = pod.shakeTimer > 0 ? (Math.random() - 0.5) * 9 : 0;
    const shakeY = pod.shakeTimer > 0 ? (Math.random() - 0.5) * 9 : 0;
    const scale = isAimed ? 1.1 : 1;

    c.save();
    c.translate(pod.x + shakeX, hoverY + shakeY);
    c.globalAlpha = arming ? 0.52 + (1 - pod.armTimer / pod.armDuration) * 0.35 : 1;

    // Soft downward energy drop beam from top edge
    const beamGrad = c.createLinearGradient(0, -hoverY, 0, 0);
    beamGrad.addColorStop(0, 'rgba(0,0,0,0)');
    beamGrad.addColorStop(1, `${accent}24`);
    c.fillStyle = beamGrad;
    c.fillRect(-18, -hoverY, 36, hoverY);

    c.scale(scale, scale);

    if (arming) {
      // Clockwise arming protection ring (prevents stray-shot accidental pick)
      const pct = 1 - pod.armTimer / pod.armDuration;
      c.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(0, 0, pod.radius + 11, 0, Math.PI * 2);
      c.stroke();

      c.strokeStyle = '#38e8ff';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(0, 0, pod.radius + 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
      c.stroke();
    } else {
      // Outer rotating lock-on bracket
      c.save();
      c.rotate(time * (isAimed ? 2.1 : 0.55));
      c.strokeStyle = accent;
      c.lineWidth = isAimed ? 3.5 : 2;
      c.shadowColor = accent;
      c.shadowBlur = isAimed ? 28 : 14;
      c.setLineDash([16, 12]);
      c.beginPath();
      c.arc(0, 0, pod.radius + (isAimed ? 14 : 9), 0, Math.PI * 2);
      c.stroke();
      c.restore();

      // Stray-shot armor ring visible whenever chipped
      if (pod.hp < pod.maxHp) {
        c.strokeStyle = '#ffffff';
        c.lineWidth = 4;
        c.beginPath();
        c.arc(0, 0, pod.radius + 6, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * pod.hp) / pod.maxHp);
        c.stroke();
      }
    }

    // Hexagonal pod core
    c.fillStyle =
      pod.hitFlash > 0
        ? '#ffffff'
        : isCursed
          ? 'rgba(54, 10, 22, 0.94)'
          : 'rgba(12, 18, 32, 0.94)';
    c.strokeStyle = accent;
    c.lineWidth = 3.5;
    c.shadowColor = accent;
    c.shadowBlur = arming ? 8 : 20;
    drawPolygon(c, 6, pod.radius);
    c.fill();
    c.stroke();

    // Inner filigree hex
    c.shadowBlur = 0;
    c.strokeStyle = `${accent}44`;
    c.lineWidth = 1.5;
    drawPolygon(c, 6, pod.radius * 0.76);
    c.stroke();

    // Pod label text inside
    c.textAlign = 'center';
    c.fillStyle = accent;
    c.font = '800 10.5px "Segoe UI", sans-serif';
    const levelBadge = pod.mod
      ? pod.currentLevel === 0
        ? `NEW · ${code}`
        : `LV.${pod.currentLevel} → LV.${pod.nextLevel}`
      : code;
    c.fillText(levelBadge, 0, -14);

    c.fillStyle = pod.hitFlash > 0 ? '#111622' : '#ffffff';
    c.font = '900 19px "Segoe UI", "Microsoft YaHei", sans-serif';
    c.fillText(title, 0, 11);

    // High-legibility dark glass summary pill below pod
    c.font = '700 12px "Segoe UI", "Microsoft YaHei", sans-serif';
    const textW = c.measureText(pod.levelSummary).width + 22;
    c.fillStyle = 'rgba(8, 12, 22, 0.88)';
    c.strokeStyle = `${accent}66`;
    c.lineWidth = 1.2;
    c.fillRect(-textW / 2, pod.radius + 14, textW, 24);
    c.strokeRect(-textW / 2, pod.radius + 14, textW, 24);
    c.fillStyle = '#e8f0ff';
    c.fillText(pod.levelSummary, 0, pod.radius + 30);

    if (arming) {
      c.fillStyle = '#7df2ff';
      c.font = '800 11.5px "Segoe UI", "Microsoft YaHei", sans-serif';
      c.fillText('防护展开中...', 0, -pod.radius - 20);
    } else if (pod.synergyPartner) {
      c.fillStyle = '#ffe27a';
      c.font = '900 12px "Segoe UI", "Microsoft YaHei", sans-serif';
      c.fillText(`★ 协同进化：${pod.synergyPartner.name}`, 0, -pod.radius - 20);
    } else if (isCursed) {
      c.fillStyle = '#ff5978';
      c.font = '800 11.5px "Segoe UI", "Microsoft YaHei", sans-serif';
      c.fillText('▲ 高危诅咒红舱', 0, -pod.radius - 20);
    } else if (pod.mod && pod.currentLevel > 0) {
      c.fillStyle = '#5effb8';
      c.font = '800 11.5px "Segoe UI", "Microsoft YaHei", sans-serif';
      c.fillText(`▲ 升级强化 (LV.${pod.nextLevel}/6)`, 0, -pod.radius - 20);
    }

    c.restore();
  }
}

export function drawPlayerEntity(
  c: CanvasRenderingContext2D,
  p: Player,
  build: PlayerBuild,
  slowMoActive: boolean,
  isFever: boolean
): void {
  const blink = p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0;
  if (blink) return;

  const speed = Math.hypot(p.vx, p.vy);
  const supersonic = speed >= SUPERSONIC_THRESHOLD || isFever;

  c.save();
  c.translate(p.x, p.y);

  // Overdrive golden invuln dome (Aegis Overdrive Synergy)
  if (p.overdriveInvulnTimer > 0) {
    c.strokeStyle = '#7dffcf';
    c.lineWidth = 4;
    c.shadowColor = '#7dffcf';
    c.shadowBlur = 20;
    c.beginPath();
    c.arc(0, 0, p.radius + 23, 0, Math.PI * 2);
    c.stroke();
  }

  // Diegetic slow-mo energy outer ring
  c.strokeStyle = 'rgba(56, 232, 255, 0.2)';
  c.lineWidth = 3;
  c.beginPath();
  c.arc(0, 0, p.radius + 16, 0, Math.PI * 2);
  c.stroke();

  c.strokeStyle = slowMoActive ? '#8ef5ff' : '#38e8ff';
  c.lineWidth = 3.2;
  c.beginPath();
  c.arc(0, 0, p.radius + 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.slowMoEnergy);
  c.stroke();

  // Diegetic orbiting shotgun shell pips
  for (let i = 0; i < p.maxAmmo; i++) {
    const start = -Math.PI / 2 + (i * Math.PI * 2) / p.maxAmmo + 0.16;
    const end = start + (Math.PI * 2) / p.maxAmmo - 0.32;
    const loaded = i < p.ammo;
    c.strokeStyle = loaded ? (isFever ? '#fff282' : '#ffd36e') : 'rgba(255, 255, 255, 0.12)';
    c.lineWidth = loaded ? 4.8 : 2.2;
    c.shadowColor = '#ffae34';
    c.shadowBlur = loaded ? 12 : 0;
    c.beginPath();
    c.arc(0, 0, p.radius + 9, start, end);
    c.stroke();
  }

  // Overcharge holding ring
  if (p.charging && p.ammo >= 2) {
    const ratio = Math.min(1, (p.chargeTime * build.chargeSpeedMultiplier) / OVERCHARGE_MIN_SECONDS);
    c.strokeStyle = ratio >= 1 ? '#ffffff' : '#ff9642';
    c.lineWidth = 4;
    c.shadowColor = '#ff9642';
    c.shadowBlur = 18;
    c.beginPath();
    c.arc(0, 0, p.radius + 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    c.stroke();
  }

  // Rotate & apply squash-and-stretch elastic deformation
  c.rotate(p.aimAngle);
  c.scale(p.scaleX, p.scaleY);

  const coreColor =
    p.cometTimer > 0 || isFever ? '#ffd36e' : supersonic ? '#ffae34' : '#38e8ff';
  c.shadowColor = coreColor;
  c.shadowBlur = p.cometTimer > 0 || supersonic ? 26 : 14;

  // Twin-bore or standard heavy shotgun barrel
  c.fillStyle = '#eef3fc';
  if (build.pelletCount > 7) {
    c.fillRect(6, -9, 24, 7);
    c.fillRect(6, 2, 24, 7);
    c.fillStyle = '#ff6e52';
    c.fillRect(23, -10, 7, 20);
  } else {
    c.fillRect(6, -6, 23, 12);
    c.fillStyle = '#ffae34';
    c.fillRect(23, -7, 6, 14);
  }

  // Player body core
  c.fillStyle = coreColor;
  c.beginPath();
  c.arc(0, 0, p.radius, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = '#0d121d';
  c.beginPath();
  c.arc(3, 0, p.radius * 0.44, 0, Math.PI * 2);
  c.fill();

  // Muzzle blast cone
  if (p.muzzleFlashTimer > 0) {
    c.fillStyle = '#fffce0';
    c.shadowColor = '#ffae34';
    c.shadowBlur = 32;
    c.beginPath();
    c.moveTo(28, -5);
    c.lineTo(86, -28);
    c.lineTo(72, 0);
    c.lineTo(86, 28);
    c.lineTo(28, 5);
    c.closePath();
    c.fill();
  }

  c.restore();
}

export function drawEnemyEntity(c: CanvasRenderingContext2D, e: Enemy, time: number): void {
  // Sniper warning laser
  if (e.kind === 'sniper' && e.chargeTimer > 0) {
    const pulse = 0.45 + Math.sin(e.chargeTimer * 40) * 0.35;
    c.save();
    c.strokeStyle = `rgba(255, 77, 109, ${pulse})`;
    c.lineWidth = e.chargeTimer < 0.22 ? 3.8 : 1.8;
    c.beginPath();
    c.moveTo(e.x, e.y);
    c.lineTo(e.x + Math.cos(e.aimAngle) * 1800, e.y + Math.sin(e.aimAngle) * 1800);
    c.stroke();
    c.restore();
  }

  c.save();
  c.translate(e.x, e.y);

  // Bounty golden target reticle
  if (e.isBounty) {
    c.save();
    c.rotate(time * 2.5);
    c.strokeStyle = '#ffd36e';
    c.lineWidth = 2;
    c.setLineDash([7, 7]);
    c.beginPath();
    c.arc(0, 0, e.radius + 11, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  // Phantom slow-mo slash mark
  if (e.phantomMarked) {
    c.strokeStyle = '#73b8ff';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(-e.radius, -e.radius);
    c.lineTo(e.radius, e.radius);
    c.moveTo(e.radius, -e.radius);
    c.lineTo(-e.radius, e.radius);
    c.stroke();
  }

  c.rotate(e.angle);
  const flash = e.hitFlash > 0;
  const palette: Record<Enemy['kind'], string> = {
    swarmer: '#ff4d6d',
    sniper: '#ffb84d',
    splitter: '#a66bff',
    charger: '#ff7d45',
    brute: '#c86bff',
  };
  const baseColor = palette[e.kind];
  c.fillStyle = flash ? '#ffffff' : baseColor;
  c.shadowColor = baseColor;
  c.shadowBlur = flash ? 24 : 14;

  if (e.kind === 'swarmer') {
    c.beginPath();
    c.moveTo(e.radius * 1.25, 0);
    c.lineTo(-e.radius * 0.9, e.radius * 0.85);
    c.lineTo(-e.radius * 0.45, 0);
    c.lineTo(-e.radius * 0.9, -e.radius * 0.85);
    c.closePath();
    c.fill();
  } else if (e.kind === 'sniper') {
    c.beginPath();
    c.moveTo(e.radius * 1.2, 0);
    c.lineTo(0, e.radius * 0.85);
    c.lineTo(-e.radius * 1.15, 0);
    c.lineTo(0, -e.radius * 0.85);
    c.closePath();
    c.fill();
  } else if (e.kind === 'splitter') {
    drawPolygon(c, 5, e.radius);
    c.fill();
    c.strokeStyle = '#38e8ff';
    c.lineWidth = 2.5;
    c.stroke();
  } else if (e.kind === 'charger') {
    drawPolygon(c, 4, e.radius);
    c.fill();
    // Bright golden 110° frontal energy shield
    c.strokeStyle = '#ffe27a';
    c.lineWidth = 5;
    c.shadowColor = '#ffd36e';
    c.shadowBlur = 14;
    c.beginPath();
    c.arc(0, 0, e.radius + 6, -0.96, 0.96);
    c.stroke();
  } else {
    drawPolygon(c, 6, e.radius);
    c.fill();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2.5;
    c.stroke();
  }

  if (!flash) {
    c.fillStyle = '#0d0e16';
    c.beginPath();
    c.arc(e.radius * 0.2, 0, e.radius * 0.3, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();

  if (e.hp < e.maxHp) {
    c.save();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(e.x, e.y, e.radius + 6, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * e.hp) / e.maxHp);
    c.stroke();
    c.restore();
  }
}

export function drawBossEntity(c: CanvasRenderingContext2D, boss: Boss): void {
  // Cross laser telegraph or active beams
  if (boss.attackState === 'laser_charge' || boss.attackState === 'laser_fire') {
    const firing = boss.attackState === 'laser_fire';
    c.save();
    for (let i = 0; i < 4; i++) {
      const a = boss.laserAngle + (Math.PI / 2) * i;
      c.strokeStyle = firing ? '#ff4f87' : 'rgba(255, 79, 135, 0.45)';
      c.lineWidth = firing ? 22 : 3;
      c.shadowColor = '#ff3858';
      c.shadowBlur = firing ? 26 : 8;
      c.beginPath();
      c.moveTo(boss.x, boss.y);
      c.lineTo(boss.x + Math.cos(a) * 1800, boss.y + Math.sin(a) * 1800);
      c.stroke();
      if (firing) {
        c.strokeStyle = '#ffffff';
        c.lineWidth = 7;
        c.stroke();
      }
    }
    c.restore();
  }

  // Boss core chassis
  c.save();
  c.translate(boss.x, boss.y);
  c.rotate(boss.spinAngle);

  const nodesAlive = boss.nodes.some((n) => n.alive);
  c.fillStyle = boss.hitFlash > 0 ? '#ffffff' : nodesAlive ? '#3b1f4d' : '#ff3b5c';
  c.strokeStyle = nodesAlive ? '#c86bff' : '#ffd36e';
  c.lineWidth = 4;
  c.shadowColor = nodesAlive ? '#c86bff' : '#ff3b5c';
  c.shadowBlur = 26;
  drawPolygon(c, 8, boss.radius);
  c.fill();
  c.stroke();

  c.fillStyle = '#0d0914';
  drawPolygon(c, 4, boss.radius * 0.45);
  c.fill();
  c.restore();

  // 3 Orbiting Weakpoint Nodes
  for (const node of boss.nodes) {
    if (!node.alive) continue;
    const angle = boss.spinAngle * 1.4 + node.angleOffset;
    const nx = boss.x + Math.cos(angle) * (boss.radius + 36);
    const ny = boss.y + Math.sin(angle) * (boss.radius + 36);

    c.save();
    c.strokeStyle = 'rgba(255, 196, 86, 0.45)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(boss.x, boss.y);
    c.lineTo(nx, ny);
    c.stroke();

    c.translate(nx, ny);
    c.fillStyle = node.hitFlash > 0 ? '#ffffff' : '#ffae34';
    c.strokeStyle = '#fff5cc';
    c.lineWidth = 2.5;
    c.shadowColor = '#ffae34';
    c.shadowBlur = 18;
    drawPolygon(c, 6, 18);
    c.fill();
    c.stroke();

    if (node.hp < node.maxHp) {
      c.strokeStyle = '#ffffff';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, 0, 23, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * node.hp) / node.maxHp);
      c.stroke();
    }
    c.restore();
  }
}

function drawPolygon(c: CanvasRenderingContext2D, sides: number, radius: number): void {
  c.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = (Math.PI * 2 * i) / sides;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
}
