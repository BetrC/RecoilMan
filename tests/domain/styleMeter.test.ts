import { describe, expect, it } from 'vitest';
import { StyleMeter } from '@/domain/styleMeter';

describe('StyleMeter D -> SSS progression', () => {
  it('climbs through ranks up to SSS Fever on varied stylish actions', () => {
    const meter = new StyleMeter();
    expect(meter.getRank()).toBe('D');
    expect(meter.isFever()).toBe(false);

    const actions = [
      'parry',
      'slam',
      'air_kill',
      'graze',
      'parry',
      'multi_kill',
      'portal_kill',
      'overcharge_kill',
    ] as const;

    for (const a of actions) {
      meter.record(a);
    }

    expect(meter.getRank()).toBe('SSS');
    expect(meter.isFever()).toBe(true);
    expect(meter.getMusicIntensity()).toBe(3);
  });

  it('drops two ranks on player damage and decays over time', () => {
    const meter = new StyleMeter();
    for (let i = 0; i < 6; i++) {
      meter.record(i % 2 === 0 ? 'parry' : 'slam');
    }
    expect(meter.getRank()).toBe('SSS');

    meter.onPlayerDamaged();
    expect(meter.getRank()).toBe('S');
    expect(meter.isFever()).toBe(false);

    meter.step(5, false);
    expect(meter.getRank()).not.toBe('S');
  });
});
