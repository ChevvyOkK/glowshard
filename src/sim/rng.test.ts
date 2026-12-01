import { describe, expect, it } from 'vitest';
import { Rng, dailyKey, dailySeed, mixSeed } from './rng';

describe('Rng', () => {
  it('produces the same sequence for the same seed', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    expect(Array.from({ length: 20 }, () => a.next())).toEqual(
      Array.from({ length: 20 }, () => b.next()),
    );
  });

  it('produces different sequences for different seeds', () => {
    expect(new Rng(1).next()).not.toBe(new Rng(2).next());
  });

  it('keeps values in range', () => {
    const rng = new Rng(7);
    for (let i = 0; i < 1000; i++) {
      const v = rng.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      const n = rng.int(3, 9);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThan(9);
    }
  });

  it('can resume from a saved state', () => {
    const a = new Rng(99);
    a.next();
    a.next();
    const b = new Rng(a.state);
    expect(b.next()).toBe(a.next());
  });

  it('mixSeed is order sensitive and stable', () => {
    expect(mixSeed(1, 2)).toBe(mixSeed(1, 2));
    expect(mixSeed(1, 2)).not.toBe(mixSeed(2, 1));
  });
});

describe('daily seed', () => {
  it('is identical for any time within the same UTC day', () => {
    const morning = new Date('2026-03-05T00:00:01Z');
    const night = new Date('2026-03-05T23:59:59Z');
    expect(dailySeed(morning)).toBe(dailySeed(night));
  });

  it('changes on the next day', () => {
    expect(dailySeed(new Date('2026-03-05T12:00:00Z'))).not.toBe(
      dailySeed(new Date('2026-03-06T12:00:00Z')),
    );
  });

  it('formats the key as an ISO date', () => {
    expect(dailyKey(new Date('2026-03-05T12:00:00Z'))).toBe('2026-03-05');
  });
});
