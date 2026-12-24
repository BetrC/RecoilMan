import { SynthBgm } from './synthBgm';

const COMBO_SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98];

export class PunchAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private readonly bgm: SynthBgm;

  constructor() {
    this.bgm = new SynthBgm(
      () => this.ctx,
      () => this.filter,
      () => this.noiseBuffer
    );
  }

  unlock(): void {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 18000;
      this.filter.Q.value = 0.85;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;

      this.filter.connect(this.master);
      this.master.connect(this.ctx.destination);

      const len = Math.floor(this.ctx.sampleRate * 0.6);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  startBgm(): void {
    this.bgm.start();
  }

  stopBgm(): void {
    this.bgm.stop();
  }

  setBgmState(intensity: 0 | 1 | 2 | 3, isBoss: boolean): void {
    this.bgm.setState(intensity, isBoss);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  setSlowMo(active: boolean): void {
    if (!this.ctx || !this.filter) return;
    const targetHz = active ? 580 : 18000;
    this.filter.frequency.setTargetAtTime(targetHz, this.ctx.currentTime, 0.04);
  }

  playShotgun(overcharge: boolean, twinBore: boolean, ricochet: boolean): void {
    if (!this.ctx || !this.filter || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const weight = (overcharge ? 1.35 : 1) * (twinBore ? 1.15 : 1);

    // 1. Heavy sub-bass cannon drop
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(overcharge ? 175 : 145, now);
    sub.frequency.exponentialRampToValueAtTime(overcharge ? 26 : 34, now + (overcharge ? 0.3 : 0.19));
    subGain.gain.setValueAtTime(Math.min(0.85, 0.62 * weight), now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + (overcharge ? 0.32 : 0.22));
    sub.connect(subGain);
    subGain.connect(this.filter);
    sub.start(now);
    sub.stop(now + 0.35);

    // 2. Crisp mechanical crack
    const crack = this.ctx.createOscillator();
    const crackGain = this.ctx.createGain();
    crack.type = 'sawtooth';
    crack.frequency.setValueAtTime(overcharge ? 480 : 360, now);
    crack.frequency.exponentialRampToValueAtTime(62, now + 0.09);
    crackGain.gain.setValueAtTime(0.24 * weight, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    crack.connect(crackGain);
    crackGain.connect(this.filter);
    crack.start(now);
    crack.stop(now + 0.12);

    // 3. Filtered blast noise
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(overcharge ? 1850 : 1400, now);
    bp.frequency.exponentialRampToValueAtTime(240, now + 0.28);
    bp.Q.value = 0.65;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(Math.min(0.7, 0.5 * weight), now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + (overcharge ? 0.34 : 0.24));
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.filter);
    noise.start(now);
    noise.stop(now + 0.36);

    if (ricochet) {
      this.ping(1760, 0.06, 0.09, 'sine');
    }
  }

  playDryClick(): void {
    this.ping(1420, 0.03, 0.13, 'square');
  }

  playReloadClack(): void {
    this.ping(920, 0.04, 0.15, 'triangle');
    setTimeout(() => this.ping(1280, 0.055, 0.17, 'triangle'), 45);
  }

  playShellClink(): void {
    this.ping(2900 + Math.random() * 550, 0.035, 0.045, 'sine');
  }

  playWallBounce(speedRatio: number): void {
    this.ping(130 + Math.min(1, speedRatio) * 140, 0.085, 0.2, 'triangle');
  }

  playBumperBounce(): void {
    if (!this.ctx || !this.filter) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.12);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.filter);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playPortalWarp(): void {
    if (!this.ctx || !this.filter) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.11);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.22);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.filter);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  playGraze(): void {
    if (!this.ctx || !this.filter) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1650, now);
    osc.frequency.exponentialRampToValueAtTime(2600, now + 0.065);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(g);
    g.connect(this.filter);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  playParry(): void {
    // Iconic Ultrakill-inspired crisp metallic ring + bright chord
    this.ping(1046.5, 0.24, 0.3, 'triangle');
    this.ping(1567.98, 0.28, 0.24, 'sine');
    setTimeout(() => this.ping(2093, 0.32, 0.2, 'sine'), 35);
  }

  playBlackHole(): void {
    if (!this.ctx || !this.filter) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.42);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(g);
    g.connect(this.filter);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  playModPick(isSynergy: boolean): void {
    this.ping(587.33, 0.22, 0.24, 'triangle');
    setTimeout(() => this.ping(880, 0.26, 0.24, 'triangle'), 65);
    setTimeout(() => this.ping(1174.66, 0.38, 0.25, 'sine'), 130);
    if (isSynergy) {
      setTimeout(() => this.ping(1760, 0.55, 0.28, 'sine'), 210);
    }
  }

  playKill(combo: number, isSlam: boolean): void {
    if (!this.ctx || !this.filter || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const note = COMBO_SCALE[Math.min(COMBO_SCALE.length - 1, Math.max(0, combo - 1))];

    this.ping(note, 0.17, 0.2, 'triangle');
    this.ping(note * 1.5, 0.12, 0.11, 'sine');

    if (isSlam) {
      const slam = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      slam.type = 'sawtooth';
      slam.frequency.setValueAtTime(210, now);
      slam.frequency.exponentialRampToValueAtTime(28, now + 0.24);
      g.gain.setValueAtTime(0.42, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      slam.connect(g);
      g.connect(this.filter);
      slam.start(now);
      slam.stop(now + 0.28);
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(isSlam ? 0.32 : 0.18, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    noise.connect(nGain);
    nGain.connect(this.filter);
    noise.start(now);
    noise.stop(now + 0.16);
  }

  playExplosion(): void {
    if (!this.ctx || !this.filter || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 0.42);
    sg.gain.setValueAtTime(0.68, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    sub.connect(sg);
    sg.connect(this.filter);
    sub.start(now);
    sub.stop(now + 0.48);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.48, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    src.connect(ng);
    ng.connect(this.filter);
    src.start(now);
    src.stop(now + 0.38);
  }

  playHurt(): void {
    if (!this.ctx || !this.filter) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.linearRampToValueAtTime(55, now + 0.32);
    g.gain.setValueAtTime(0.38, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(g);
    g.connect(this.filter);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  playSlowMoToggle(entering: boolean): void {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(entering ? 320 : 120, now);
    osc.frequency.exponentialRampToValueAtTime(entering ? 88 : 300, now + 0.16);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  private ping(freq: number, dur: number, vol: number, type: OscillatorType): void {
    if (!this.ctx || !this.filter) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.filter);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }
}
