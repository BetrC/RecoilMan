import type { StyleRank } from './types';

export type StyleActionKind =
  | 'kill'
  | 'air_kill'
  | 'slam'
  | 'parry'
  | 'graze'
  | 'multi_kill'
  | 'overcharge_kill'
  | 'shield_break'
  | 'portal_kill'
  | 'bumper_kill'
  | 'boss_node';

export interface StyleEntry {
  label: string;
  color: string;
  id: number;
}

const ACTION_POINTS: Record<StyleActionKind, { pts: number; label: string; color: string }> = {
  kill: { pts: 7, label: '击杀', color: '#ffd36e' },
  air_kill: { pts: 12, label: '漂移击杀', color: '#5effb8' },
  slam: { pts: 18, label: '流星撞杀', color: '#38e8ff' },
  parry: { pts: 26, label: '完美弹反!', color: '#fff078' },
  graze: { pts: 9, label: '极限擦弹', color: '#7df2ff' },
  multi_kill: { pts: 16, label: '一炮多杀', color: '#ff9642' },
  overcharge_kill: { pts: 15, label: '压膛穿杀', color: '#ff6e52' },
  shield_break: { pts: 16, label: '破盾处决', color: '#ffd36e' },
  portal_kill: { pts: 18, label: '穿门奇袭', color: '#a68cff' },
  bumper_kill: { pts: 15, label: '弹柱反杀', color: '#38e8ff' },
  boss_node: { pts: 28, label: '核芯破环!', color: '#ff4f87' },
};

const RANK_THRESHOLDS: { rank: StyleRank; min: number; decayPerSec: number; mult: number }[] = [
  { rank: 'D', min: 0, decayPerSec: 3.0, mult: 1.0 },
  { rank: 'C', min: 16, decayPerSec: 4.2, mult: 1.25 },
  { rank: 'B', min: 34, decayPerSec: 5.5, mult: 1.5 },
  { rank: 'A', min: 54, decayPerSec: 7.0, mult: 2.0 },
  { rank: 'S', min: 74, decayPerSec: 8.6, mult: 2.5 },
  { rank: 'SS', min: 92, decayPerSec: 10.2, mult: 3.2 },
  { rank: 'SSS', min: 112, decayPerSec: 12.2, mult: 4.5 },
];

const MAX_POINTS = 132;

export class StyleMeter {
  private points = 0;
  private lastAction: StyleActionKind | null = null;
  private repeatCount = 0;
  private highestRankIndex = 0;
  private nextEntryId = 1;
  private entries: StyleEntry[] = [];

  reset(): void {
    this.points = 0;
    this.lastAction = null;
    this.repeatCount = 0;
    this.highestRankIndex = 0;
    this.entries = [];
  }

  record(action: StyleActionKind): { rankChanged: boolean; rank: StyleRank } {
    const prevRank = this.getRank();
    const spec = ACTION_POINTS[action];

    if (this.lastAction === action) {
      this.repeatCount += 1;
    } else {
      this.lastAction = action;
      this.repeatCount = 0;
    }

    // Gentle diminishing return for spamming identical action; variety keeps meter soaring
    const staleFactor = Math.max(0.45, 1 - this.repeatCount * 0.16);
    this.points = Math.min(MAX_POINTS, this.points + spec.pts * staleFactor);

    this.entries.unshift({
      label: spec.label,
      color: spec.color,
      id: this.nextEntryId++,
    });
    if (this.entries.length > 4) {
      this.entries.pop();
    }

    const nextIdx = this.getRankIndex();
    if (nextIdx > this.highestRankIndex) {
      this.highestRankIndex = nextIdx;
    }

    const nextRank = RANK_THRESHOLDS[nextIdx].rank;
    return { rankChanged: nextRank !== prevRank, rank: nextRank };
  }

  onPlayerDamaged(): void {
    const currentIdx = this.getRankIndex();
    const targetIdx = Math.max(0, currentIdx - 2);
    this.points = RANK_THRESHOLDS[targetIdx].min;
    this.lastAction = null;
    this.repeatCount = 0;
  }

  step(dt: number, paused: boolean): void {
    if (paused || this.points <= 0) return;
    const info = RANK_THRESHOLDS[this.getRankIndex()];
    this.points = Math.max(0, this.points - info.decayPerSec * dt);
  }

  getRank(): StyleRank {
    return RANK_THRESHOLDS[this.getRankIndex()].rank;
  }

  getHighestRank(): StyleRank {
    return RANK_THRESHOLDS[this.highestRankIndex].rank;
  }

  getScoreMultiplier(): number {
    return RANK_THRESHOLDS[this.getRankIndex()].mult;
  }

  isFever(): boolean {
    return this.getRank() === 'SSS';
  }

  getMusicIntensity(): 0 | 1 | 2 | 3 {
    const idx = this.getRankIndex();
    if (idx >= 6) return 3; // SSS Fever
    if (idx >= 4) return 2; // S / SS
    if (idx >= 2) return 1; // B / A
    return 0; // D / C
  }

  getProgressNormalized(): number {
    const idx = this.getRankIndex();
    const current = RANK_THRESHOLDS[idx];
    const next = RANK_THRESHOLDS[idx + 1];
    if (!next) {
      return Math.min(1, (this.points - current.min) / (MAX_POINTS - current.min));
    }
    return Math.min(1, (this.points - current.min) / (next.min - current.min));
  }

  getRecentEntries(): readonly StyleEntry[] {
    return this.entries;
  }

  private getRankIndex(): number {
    for (let i = RANK_THRESHOLDS.length - 1; i >= 0; i--) {
      if (this.points >= RANK_THRESHOLDS[i].min) return i;
    }
    return 0;
  }
}
