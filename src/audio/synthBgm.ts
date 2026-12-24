const STEP_DURATION = 60 / 128 / 4; // 128 BPM 16th-note step (~0.117s)

// D minor dark cyberwave progression (16-step pattern x 4 bars = 64 steps)
const BASS_PATTERN = [
  73.42, 73.42, 146.83, 73.42, 73.42, 73.42, 110.0, 73.42,
  73.42, 73.42, 146.83, 73.42, 87.31, 87.31, 82.41, 73.42,
  58.27, 58.27, 116.54, 58.27, 58.27, 58.27, 87.31, 58.27,
  65.41, 65.41, 130.81, 65.41, 55.0, 55.0, 110.0, 65.41,
];

const ARP_NOTES = [
  293.66, 349.23, 440.0, 523.25, 587.33, 523.25, 440.0, 349.23,
  293.66, 440.0, 587.33, 659.25, 587.33, 523.25, 440.0, 349.23,
];

const FEVER_LEAD = [
  587.33, 0, 659.25, 0, 698.46, 0, 880.0, 783.99,
  698.46, 0, 659.25, 587.33, 523.25, 0, 587.33, 0,
];

export class SynthBgm {
  private running = false;
  private intensity: 0 | 1 | 2 | 3 = 0;
  private isBoss = false;
  private stepIndex = 0;
  private nextNoteTime = 0;
  private timerId: number | null = null;
  private bgmGain: GainNode | null = null;

  constructor(
    private readonly getCtx: () => AudioContext | null,
    private readonly getOutput: () => AudioNode | null,
    private readonly getNoise: () => AudioBuffer | null
  ) {}

  start(): void {
    const ctx = this.getCtx();
    const out = this.getOutput();
    if (!ctx || !out || this.running) return;

    if (!this.bgmGain) {
      this.bgmGain = ctx.createGain();
      this.bgmGain.gain.value = 0.28;
      this.bgmGain.connect(out);
    }

    this.running = true;
    this.stepIndex = 0;
    this.nextNoteTime = ctx.currentTime + 0.05;
    this.timerId = window.setInterval(() => this.scheduler(), 28);
  }

  stop(): void {
    this.running = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  setState(intensity: 0 | 1 | 2 | 3, isBoss: boolean): void {
    this.intensity = intensity;
    this.isBoss = isBoss;
  }

  private scheduler(): void {
    const ctx = this.getCtx();
    if (!ctx || !this.running || !this.bgmGain) return;

    while (this.nextNoteTime < ctx.currentTime + 0.12) {
      this.scheduleStep(ctx, this.bgmGain, this.stepIndex, this.nextNoteTime);
      this.nextNoteTime += STEP_DURATION;
      this.stepIndex = (this.stepIndex + 1) % 32;
    }
  }

  private scheduleStep(ctx: AudioContext, dest: GainNode, step: number, time: number): void {
    const effective = this.isBoss ? Math.max(2, this.intensity) : this.intensity;

    // Layer 0 (always): driving 16th dark synthwave bass
    const bassFreq = BASS_PATTERN[step % BASS_PATTERN.length];
    this.triggerBass(ctx, dest, bassFreq, time, step % 4 === 0 ? 0.34 : 0.2);

    // Layer 1 (B rank+): 4-on-the-floor kick & crisp snare on 2 and 4
    if (effective >= 1) {
      if (step % 4 === 0) {
        this.triggerKick(ctx, dest, time);
      }
      if (step % 8 === 4) {
        this.triggerSnare(ctx, dest, time);
      }
    }

    // Layer 2 (S rank+ or Boss): hi-hats + dark soaring arpeggio
    if (effective >= 2) {
      if (step % 2 === 1) {
        this.triggerHat(ctx, dest, time);
      }
      const arpFreq = ARP_NOTES[step % ARP_NOTES.length];
      this.triggerArp(ctx, dest, arpFreq, time, 0.11);
    }

    // Layer 3 (SSS Fever): blazing high synth lead
    if (this.intensity >= 3) {
      const lead = FEVER_LEAD[step % FEVER_LEAD.length];
      if (lead > 0) {
        this.triggerArp(ctx, dest, lead, time, 0.15, 'sawtooth');
      }
    }
  }

  private triggerBass(
    ctx: AudioContext,
    dest: GainNode,
    freq: number,
    time: number,
    vol: number
  ): void {
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(480 + this.intensity * 180, time);
    filt.frequency.exponentialRampToValueAtTime(140, time + STEP_DURATION * 0.9);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + STEP_DURATION * 0.95);
    osc.connect(filt);
    filt.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + STEP_DURATION);
  }

  private triggerKick(ctx: AudioContext, dest: GainNode, time: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(132, time);
    osc.frequency.exponentialRampToValueAtTime(38, time + 0.11);
    gain.gain.setValueAtTime(0.62, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + 0.14);
  }

  private triggerSnare(ctx: AudioContext, dest: GainNode, time: number): void {
    const noise = this.getNoise();
    if (!noise) return;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1100;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(dest);
    src.start(time);
    src.stop(time + 0.13);
  }

  private triggerHat(ctx: AudioContext, dest: GainNode, time: number): void {
    const noise = this.getNoise();
    if (!noise) return;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6200;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(dest);
    src.start(time);
    src.stop(time + 0.05);
  }

  private triggerArp(
    ctx: AudioContext,
    dest: GainNode,
    freq: number,
    time: number,
    vol: number,
    type: OscillatorType = 'triangle'
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, time + STEP_DURATION * 1.4);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + STEP_DURATION * 1.5);
  }
}
