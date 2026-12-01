import { describe, expect, it } from 'vitest';
import { ENEMY_DEFS } from './enemies';
import { generateWave, isBossWave, waveBudget } from './waves';

const cost = (seed: number, wave: number): number =>
  generateWave(seed, wave)
    .filter((e) => e.kind !== 'boss')
    .reduce((sum, e) => sum + ENEMY_DEFS[e.kind].cost, 0);

describe('generateWave', () => {
  it('is deterministic for a seed and wave', () => {
    expect(generateWave(123, 4)).toEqual(generateWave(123, 4));
  });

  it('differs between seeds', () => {
    expect(generateWave(1, 6)).not.toEqual(generateWave(2, 6));
  });

  it('spends the whole budget it is allowed to', () => {
    for (const wave of [1, 2, 3, 7, 12]) {
      expect(cost(5, wave)).toBeLessThanOrEqual(waveBudget(wave));
      expect(cost(5, wave)).toBeGreaterThan(waveBudget(wave) - 4);
    }
  });

  it('grows with the wave number', () => {
    expect(generateWave(9, 10).length).toBeGreaterThan(generateWave(9, 1).length);
  });

  it('only spawns unlocked enemy kinds', () => {
    for (const entry of generateWave(77, 1)) expect(entry.kind).toBe('drifter');
    const wave3 = new Set(generateWave(77, 3).map((e) => e.kind));
    expect(wave3.has('splitter')).toBe(false);
  });

  it('adds exactly one boss every fifth wave', () => {
    expect(isBossWave(4)).toBe(false);
    expect(isBossWave(5)).toBe(true);
    expect(isBossWave(10)).toBe(true);
    expect(generateWave(3, 5).filter((e) => e.kind === 'boss')).toHaveLength(1);
    expect(generateWave(3, 6).filter((e) => e.kind === 'boss')).toHaveLength(0);
  });

  it('schedules spawns in non-decreasing time and inside the arena', () => {
    const entries = generateWave(11, 8);
    for (let i = 1; i < entries.length; i++) {
      expect(entries[i].at).toBeGreaterThanOrEqual(entries[i - 1].at);
    }
    for (const e of entries) {
      expect(e.x).toBeGreaterThan(0);
      expect(e.y).toBeGreaterThan(0);
    }
  });
});
