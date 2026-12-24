import type { ArenaAnomaly, Bumper, CoverRail, ExplosiveCore, PortalPair } from './types';

export interface ArenaLayout {
  bumpers: Bumper[];
  rails: CoverRail[];
  cores: ExplosiveCore[];
  portals: PortalPair;
}

interface ObstacleFootprint {
  x: number;
  y: number;
  r: number;
}

/**
 * Generates a fresh, fair, non-overlapping arena layout at the start of every run
 * (staying continuous throughout that run). Mixes mirrored arcade symmetry and
 * asymmetric pinball scatter while keeping player spawn and walls safely clear.
 */
export function buildRandomArena(
  width: number,
  height: number,
  rng: () => number = Math.random
): ArenaLayout {
  const marginX = Math.max(105, width * 0.085);
  const topMarginY = Math.max(165, height * 0.22);
  const bottomMarginY = Math.max(105, height * 0.14);
  const spawnX = width * 0.5;
  const spawnY = height * 0.68;

  const occupied: ObstacleFootprint[] = [{ x: spawnX, y: spawnY, r: 120 }];

  const isClear = (x: number, y: number, r: number): boolean => {
    if (x - r < marginX * 0.72 || x + r > width - marginX * 0.72) return false;
    if (y - r < topMarginY * 0.85 || y + r > height - bottomMarginY * 0.78) return false;
    for (const o of occupied) {
      if (Math.hypot(x - o.x, y - o.y) < r + o.r + 34) return false;
    }
    return true;
  };

  const randRange = (min: number, max: number) => min + rng() * (max - min);

  // 1. Paired Spatial Portals (guaranteed far apart across the arena)
  let ax = width * 0.12;
  let ay = height * 0.5;
  let bx = width * 0.88;
  let by = height * 0.5;
  const portalRadius = 30;
  const minPortalDist = Math.min(width * 0.44, 520);

  for (let attempt = 0; attempt < 40; attempt++) {
    const candAx = randRange(marginX, width - marginX);
    const candAy = randRange(topMarginY, height - bottomMarginY);
    const candBx = randRange(marginX, width - marginX);
    const candBy = randRange(topMarginY, height - bottomMarginY);
    if (
      Math.hypot(candAx - candBx, candAy - candBy) >= minPortalDist &&
      isClear(candAx, candAy, portalRadius + 24) &&
      isClear(candBx, candBy, portalRadius + 24)
    ) {
      ax = candAx;
      ay = candAy;
      bx = candBx;
      by = candBy;
      break;
    }
  }
  occupied.push({ x: ax, y: ay, r: portalRadius + 30 });
  occupied.push({ x: bx, y: by, r: portalRadius + 30 });
  const portals: PortalPair = { ax, ay, bx, by, radius: portalRadius, flashA: 0, flashB: 0 };

  // 2. Cover Rails (2 to 3 horizontal or vertical cyber barriers)
  const rails: CoverRail[] = [];
  const railTarget = rng() < 0.55 ? 2 : 3;
  const mirroredRails = railTarget === 2 && rng() < 0.55;

  if (mirroredRails) {
    for (let attempt = 0; attempt < 35; attempt++) {
      const vertical = rng() < 0.6;
      const w = vertical ? 16 : 136;
      const h = vertical ? 124 : 16;
      const halfSpan = Math.max(w, h) * 0.5 + 14;
      const cx = randRange(marginX + 80, width * 0.41);
      const cy = randRange(topMarginY + 40, height - bottomMarginY - 45);
      const mirrorX = width - cx;
      if (isClear(cx, cy, halfSpan) && isClear(mirrorX, cy, halfSpan)) {
        rails.push({ x: cx - w / 2, y: cy - h / 2, w, h, flash: 0 });
        rails.push({ x: mirrorX - w / 2, y: cy - h / 2, w, h, flash: 0 });
        occupied.push({ x: cx, y: cy, r: halfSpan });
        occupied.push({ x: mirrorX, y: cy, r: halfSpan });
        break;
      }
    }
  } else {
    for (let i = 0; i < railTarget; i++) {
      for (let attempt = 0; attempt < 35; attempt++) {
        const vertical = rng() < 0.5;
        const w = vertical ? 16 : 132;
        const h = vertical ? 122 : 16;
        const halfSpan = Math.max(w, h) * 0.5 + 14;
        const cx = randRange(marginX + 60, width - marginX - 60);
        const cy = randRange(topMarginY + 35, height - bottomMarginY - 45);
        if (isClear(cx, cy, halfSpan)) {
          rails.push({ x: cx - w / 2, y: cy - h / 2, w, h, flash: 0 });
          occupied.push({ x: cx, y: cy, r: halfSpan });
          break;
        }
      }
    }
  }

  // 3. Pinball Charge Bumpers (3 to 5 bumpers, mirrored or free scatter)
  const bumpers: Bumper[] = [];
  const bumperCount = 3 + Math.floor(rng() * 3); // 3, 4, or 5
  const mirroredBumpers = bumperCount % 2 === 0 && rng() < 0.5;

  if (mirroredBumpers) {
    const pairs = bumperCount / 2;
    for (let p = 0; p < pairs; p++) {
      for (let attempt = 0; attempt < 35; attempt++) {
        const bxPos = randRange(marginX + 30, width * 0.43);
        const byPos = randRange(topMarginY + 15, height - bottomMarginY - 20);
        const mx = width - bxPos;
        if (isClear(bxPos, byPos, 32) && isClear(mx, byPos, 32)) {
          bumpers.push({ x: bxPos, y: byPos, radius: 26, flash: 0 });
          bumpers.push({ x: mx, y: byPos, radius: 26, flash: 0 });
          occupied.push({ x: bxPos, y: byPos, r: 32 });
          occupied.push({ x: mx, y: byPos, r: 32 });
          break;
        }
      }
    }
  } else {
    for (let i = 0; i < bumperCount; i++) {
      for (let attempt = 0; attempt < 40; attempt++) {
        const bxPos = randRange(marginX + 25, width - marginX - 25);
        const byPos = randRange(topMarginY + 15, height - bottomMarginY - 20);
        if (isClear(bxPos, byPos, 32)) {
          bumpers.push({ x: bxPos, y: byPos, radius: 26, flash: 0 });
          occupied.push({ x: bxPos, y: byPos, r: 32 });
          break;
        }
      }
    }
  }

  // 4. Auto-Recharging Explosive Red Cores (2 placed in clear sightlines)
  const cores: ExplosiveCore[] = [];
  for (let i = 0; i < 2; i++) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const cx = randRange(marginX + 50, width - marginX - 50);
      const cy = randRange(topMarginY + 20, height - bottomMarginY - 25);
      if (isClear(cx, cy, 34)) {
        cores.push({
          id: i + 1,
          x: cx,
          y: cy,
          radius: 20,
          pulse: i * 2.2,
          alive: true,
          respawnTimer: 0,
        });
        occupied.push({ x: cx, y: cy, r: 44 });
        break;
      }
    }
  }

  return { bumpers, rails, cores, portals };
}

export function pickWaveAnomaly(wave: number): ArenaAnomaly {
  if (wave % 5 === 0 || wave < 4) return 'none';
  if (wave % 3 === 1) return 'low_drag';
  if (wave % 3 === 2) return 'super_bounce';
  return 'none';
}
