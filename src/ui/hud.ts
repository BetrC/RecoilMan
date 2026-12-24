import {
  describeModLevelEffect,
  getOwnedModIds,
  MAX_MOD_LEVEL,
  MAX_MOD_SLOTS,
  MOD_CATALOG,
  SYNERGY_CATALOG,
} from '@/domain/mods';
import type { StyleMeter } from '@/domain/styleMeter';
import type { ArenaAnomaly, Boss, GamePhase, OwnedMods, SynergyId } from '@/domain/types';

const BEST_SCORE_KEY = 'recoil_man_best_score_v1';

export class HudView {
  private readonly scoreEl = document.getElementById('score')!;
  private readonly comboWrap = document.getElementById('combo-wrap')!;
  private readonly comboEl = document.getElementById('combo')!;
  private readonly comboFuseFill = document.getElementById('combo-fuse-fill')!;
  private readonly modBarEl = document.getElementById('mod-bar')!;
  private readonly waveEl = document.getElementById('wave-pill')!;
  private readonly waveSubEl = document.getElementById('wave-sub')!;
  private readonly bossWrap = document.getElementById('boss-bar-wrap')!;
  private readonly bossNodesEl = document.getElementById('boss-nodes')!;
  private readonly bossFill = document.getElementById('boss-hp-fill')!;
  private readonly bossTrail = document.getElementById('boss-hp-trail')!;
  private readonly hpEl = document.getElementById('hp-pips')!;
  private readonly iconSoundOn = document.getElementById('icon-sound-on')!;
  private readonly iconSoundOff = document.getElementById('icon-sound-off')!;
  private readonly stylePanel = document.getElementById('style-panel')!;
  private readonly styleRankEl = document.getElementById('style-rank')!;
  private readonly styleMultEl = document.getElementById('style-mult')!;
  private readonly styleBarFill = document.getElementById('style-bar-fill')!;
  private readonly styleEntriesEl = document.getElementById('style-entries')!;
  private readonly controlsBar = document.getElementById('controls-bar')!;
  private readonly overOverlay = document.getElementById('gameover-overlay')!;
  private readonly newRecordBadge = document.getElementById('new-record-badge')!;
  private readonly finalScoreEl = document.getElementById('final-score')!;
  private readonly bestScoreLine = document.getElementById('best-score-line')!;
  private readonly statRankEl = document.getElementById('stat-rank')!;
  private readonly statComboEl = document.getElementById('stat-combo')!;
  private readonly statWaveEl = document.getElementById('stat-wave')!;
  private readonly finalModsEl = document.getElementById('final-mods')!;

  private lastRank = 'D';
  private lastScore = 0;
  private lastEntrySignature = '';
  private lastModSignature = '';
  private popTimer: number | null = null;
  private scoreBumpTimer: number | null = null;

  constructor(callbacks: { onRestart: () => void; onToggleMute: () => boolean }) {
    document.getElementById('btn-restart')!.addEventListener('click', () => callbacks.onRestart());
    document.getElementById('btn-quick-restart')!.addEventListener('click', () => callbacks.onRestart());
    document.getElementById('btn-mute')!.addEventListener('click', () => {
      const muted = callbacks.onToggleMute();
      this.setMutedVisual(muted);
    });
  }

  setMutedVisual(muted: boolean): void {
    this.iconSoundOn.classList.toggle('hidden', muted);
    this.iconSoundOff.classList.toggle('hidden', !muted);
  }

  fadeControlsHint(faded: boolean): void {
    this.controlsBar.classList.toggle('faded', faded);
  }

  syncCombat(params: {
    score: number;
    combo: number;
    comboRatio: number;
    wave: number;
    remainingEnemies: number;
    anomaly: ArenaAnomaly;
    phase: GamePhase;
    hp: number;
    maxHp: number;
    ownedMods: OwnedMods;
    bonusPower: number;
    bonusTempo: number;
    synergies: readonly SynergyId[];
    style: StyleMeter;
    boss: Boss | null;
  }): void {
    if (params.score !== this.lastScore) {
      this.lastScore = params.score;
      this.scoreEl.textContent = params.score.toLocaleString();
      this.scoreEl.classList.add('bump');
      if (this.scoreBumpTimer !== null) window.clearTimeout(this.scoreBumpTimer);
      this.scoreBumpTimer = window.setTimeout(() => this.scoreEl.classList.remove('bump'), 110);
    }

    if (params.combo >= 2) {
      this.comboWrap.classList.remove('hidden');
      this.comboEl.textContent = `×${params.combo}`;
      this.comboFuseFill.style.width = `${Math.round(Math.max(0, Math.min(1, params.comboRatio)) * 100)}%`;
    } else {
      this.comboWrap.classList.add('hidden');
    }

    // Center telemetry
    if (params.phase === 'title') {
      this.waveEl.textContent = 'READY · 开炮破题';
      this.waveSubEl.classList.add('hidden');
    } else if (params.phase === 'pods') {
      this.waveEl.textContent = `WAVE ${String(params.wave).padStart(2, '0')} · CLEAR`;
      this.waveSubEl.textContent = '轰碎或撞碎 1 座芯片舱吸收强化';
      this.waveSubEl.classList.remove('hidden');
    } else if (params.boss) {
      this.waveEl.textContent = `WAVE ${String(params.wave).padStart(2, '0')} · BOSS`;
      this.waveSubEl.textContent = '先摧毁 3 枚黄铜弱点核芯';
      this.waveSubEl.classList.remove('hidden');
    } else {
      this.waveEl.textContent = `WAVE ${String(params.wave).padStart(2, '0')}`;
      const anomalyLabel =
        params.anomaly === 'low_drag'
          ? ' · 零阻冰面'
          : params.anomaly === 'super_bounce'
            ? ' · 超弹壁垒'
            : '';
      this.waveSubEl.textContent = `剩余目标 ${params.remainingEnemies}${anomalyLabel}`;
      this.waveSubEl.classList.remove('hidden');
    }

    // Shield energy pips (pulse red when down to last 1 HP)
    const isCritical = params.hp === 1 && params.phase === 'wave';
    this.hpEl.innerHTML = Array.from({ length: params.maxHp })
      .map((_, i) => {
        const cls = i < params.hp ? (isCritical ? 'hp-pip critical' : 'hp-pip') : 'hp-pip lost';
        return `<div class="${cls}"></div>`;
      })
      .join('');

    // Only rebuild 4-slot MOD rack DOM when levels/synergies/bonuses change
    const ownedIds = getOwnedModIds(params.ownedMods);
    const modSig = `${params.phase === 'title'}|${params.synergies.join(',')}|${ownedIds
      .map((id) => `${id}:${params.ownedMods[id]}`)
      .join(',')}|${params.bonusPower}|${params.bonusTempo}`;
    if (modSig !== this.lastModSignature) {
      this.lastModSignature = modSig;
      if (params.phase === 'title') {
        this.modBarEl.innerHTML = '';
      } else {
        const synHtml = params.synergies
          .map((sid) => {
            const s = SYNERGY_CATALOG.find((item) => item.id === sid)!;
            return `<span class="mod-chip synergy" style="color:${s.color}" title="${s.summary}">★ ${s.name}</span>`;
          })
          .join('');

        const slotHtml = Array.from({ length: MAX_MOD_SLOTS })
          .map((_, idx) => {
            const id = ownedIds[idx];
            if (!id) {
              return `<span class="mod-slot empty">空槽 ${idx + 1}/${MAX_MOD_SLOTS}</span>`;
            }
            const m = MOD_CATALOG[id];
            const lv = params.ownedMods[id] ?? 1;
            const lvLabel = lv >= MAX_MOD_LEVEL ? 'MAX' : `LV.${lv}`;
            const pips = Array.from({ length: MAX_MOD_LEVEL })
              .map((__, pIdx) => `<i class="${pIdx < lv ? 'on' : ''}"></i>`)
              .join('');
            return `
              <span class="mod-slot filled" style="color:${m.color}" title="${describeModLevelEffect(id, lv)}">
                <span class="mod-slot-top"><span>${m.name}</span><span class="mod-lv">${lvLabel}</span></span>
                <span class="mod-pips">${pips}</span>
              </span>
            `;
          })
          .join('');

        const bonusHtml = [
          params.bonusPower > 0
            ? `<span class="mod-chip synergy" style="color:#ffd36e">火力超频 ×${params.bonusPower}</span>`
            : '',
          params.bonusTempo > 0
            ? `<span class="mod-chip synergy" style="color:#5effb8">极速装填 ×${params.bonusTempo}</span>`
            : '',
        ].join('');

        this.modBarEl.innerHTML = `${synHtml ? `<div class="mod-row">${synHtml}</div>` : ''}<div class="mod-row">${slotHtml}</div>${bonusHtml ? `<div class="mod-row">${bonusHtml}</div>` : ''}`;
      }
    }

    // Boss HP bar with 3 weakpoint gem indicators
    if (params.boss) {
      this.bossWrap.classList.remove('hidden');
      this.bossNodesEl.innerHTML = params.boss.nodes
        .map((n) => `<span class="boss-node-gem ${n.alive ? '' : 'broken'}"></span>`)
        .join('');
      const totalMax =
        params.boss.coreMaxHp + params.boss.nodes.reduce((acc, n) => acc + n.maxHp, 0);
      const current =
        params.boss.coreHp +
        params.boss.nodes.reduce((acc, n) => acc + (n.alive ? n.hp : 0), 0);
      const pct = Math.max(0, Math.min(100, (current / totalMax) * 100));
      const trailPct = Math.max(pct, Math.min(100, (params.boss.displayHp / totalMax) * 100));
      this.bossFill.style.width = `${pct}%`;
      this.bossTrail.style.width = `${trailPct}%`;
    } else {
      this.bossWrap.classList.add('hidden');
    }

    // Dynamic Style Meter
    if (params.phase === 'title') {
      this.stylePanel.classList.add('hidden');
    } else {
      this.stylePanel.classList.remove('hidden');
      this.stylePanel.classList.toggle('fever', params.style.isFever());
      const rank = params.style.getRank();
      if (rank !== this.lastRank) {
        this.lastRank = rank;
        this.styleRankEl.classList.add('pop');
        if (this.popTimer !== null) window.clearTimeout(this.popTimer);
        this.popTimer = window.setTimeout(() => this.styleRankEl.classList.remove('pop'), 180);
      }
      this.styleRankEl.textContent = rank;
      this.styleRankEl.className = `style-rank rank-${rank}`;
      this.styleMultEl.textContent = params.style.isFever()
        ? 'FEVER ×4.5'
        : `×${params.style.getScoreMultiplier().toFixed(2)}`;
      this.styleBarFill.style.width = `${Math.round(params.style.getProgressNormalized() * 100)}%`;

      // Show only the latest 1 action on compact screens (2 on desktop) so Style HUD never blocks battlefield
      const maxEntries = window.innerHeight <= 540 ? 1 : 2;
      const entries = params.style.getRecentEntries().slice(0, maxEntries);
      const entrySig = entries.map((e) => e.id).join(',');
      if (entrySig !== this.lastEntrySignature) {
        this.lastEntrySignature = entrySig;
        this.styleEntriesEl.innerHTML = entries
          .map((e) => `<div class="style-entry" style="color:${e.color}">+ ${e.label}</div>`)
          .join('');
      }
    }
  }

  showGameOver(params: {
    score: number;
    highestRank: string;
    maxCombo: number;
    wave: number;
    ownedMods: OwnedMods;
    synergies: readonly SynergyId[];
  }): void {
    const prevBest = this.loadBestScore();
    const isNewRecord = params.score > prevBest && params.score > 0;
    const best = Math.max(prevBest, params.score);
    if (isNewRecord) {
      this.saveBestScore(best);
    }

    this.newRecordBadge.classList.toggle('hidden', !isNewRecord);
    this.finalScoreEl.textContent = params.score.toLocaleString();
    this.bestScoreLine.textContent = `PERSONAL BEST · ${best.toLocaleString()}`;
    this.statRankEl.textContent = params.highestRank;
    this.statComboEl.textContent = `×${params.maxCombo}`;
    this.statWaveEl.textContent = `WAVE ${params.wave}`;

    const ownedIds = getOwnedModIds(params.ownedMods);
    this.finalModsEl.innerHTML = [
      ...params.synergies.map((sid) => {
        const s = SYNERGY_CATALOG.find((item) => item.id === sid)!;
        return `<span class="mod-chip synergy" style="color:${s.color}">★ ${s.name}</span>`;
      }),
      ...ownedIds.map((mid) => {
        const m = MOD_CATALOG[mid];
        const lv = params.ownedMods[mid] ?? 1;
        return `<span class="mod-chip" style="color:${m.color}">${m.name} ${lv >= MAX_MOD_LEVEL ? 'MAX' : `LV.${lv}`}</span>`;
      }),
    ].join('');
    this.overOverlay.classList.remove('hidden');
  }

  hideGameOver(): void {
    this.overOverlay.classList.add('hidden');
  }

  private loadBestScore(): number {
    try {
      const raw = window.localStorage.getItem(BEST_SCORE_KEY);
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) ? parsed : 0;
    } catch {
      return 0;
    }
  }

  private saveBestScore(score: number): void {
    try {
      window.localStorage.setItem(BEST_SCORE_KEY, String(score));
    } catch {
      // Ignore restricted storage
    }
  }
}
