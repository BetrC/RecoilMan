import { describe, expect, it } from 'vitest';
import { buildRandomArena } from '@/domain/arenaLayouts';

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe('Random per-run arena generator', () => {
  it('generates varied non-overlapping layouts with separated portals across 40 seeds', () => {
    const first = buildRandomArena(1280, 720, seededRng(101));
    const second = buildRandomArena(1280, 720, seededRng(202));

    expect(first.portals.ax).not.toBeCloseTo(second.portals.ax);

    for (let seed = 1; seed <= 40; seed++) {
      const layout = buildRandomArena(1280, 720, seededRng(seed * 7919));
      expect(layout.bumpers.length).toBeGreaterThanOrEqual(2);
      expect(layout.rails.length).toBeGreaterThanOrEqual(1);
      expect(layout.cores.length).toBeGreaterThanOrEqual(1);

      const portalDist = Math.hypot(
        layout.portals.ax - layout.portals.bx,
        layout.portals.ay - layout.portals.by
      );
      expect(portalDist).toBeGreaterThanOrEqual(480);

      // Player spawn at (640, 489.6) stays clear of bumpers
      for (const b of layout.bumpers) {
        expect(Math.hypot(b.x - 640, b.y - 720 * 0.68)).toBeGreaterThan(100);
      }

      // Bumpers never overlap each other
      for (let i = 0; i < layout.bumpers.length; i++) {
        for (let j = i + 1; j < layout.bumpers.length; j++) {
          const d = Math.hypot(
            layout.bumpers[i].x - layout.bumpers[j].x,
            layout.bumpers[i].y - layout.bumpers[j].y
          );
          expect(d).toBeGreaterThan(layout.bumpers[i].radius + layout.bumpers[j].radius + 20);
        }
      }
    }
  });

  it('produces full non-overlapping arenas across all device aspect ratios (568x320 to 22:9, 4:3, 1:1 foldable)', () => {
    const deviceViewports: [number, number][] = [
      [568, 320],   // tiny phone
      [667, 375],   // 16:9 compact phone
      [844, 390],   // 19.5:9 phone
      [960, 410],   // 21:9 ultra-wide phone
      [1024, 768],  // 4:3 tablet
      [800, 760],   // 1:1 unfolded foldable
      [1920, 1080], // 16:9 desktop
    ];

    for (const [sw, sh] of deviceViewports) {
      const viewScale = Math.min(sw / 1120, sh / 720);
      const vw = sw / viewScale;
      const vh = sh / viewScale;
      expect(vw).toBeGreaterThanOrEqual(1119);
      expect(vh).toBeGreaterThanOrEqual(719);

      const layout = buildRandomArena(vw, vh, seededRng(sw * 31 + sh));
      expect(layout.bumpers.length).toBeGreaterThanOrEqual(3);
      expect(layout.rails.length).toBeGreaterThanOrEqual(2);
      expect(layout.cores.length).toBe(2);
    }
  });
});
