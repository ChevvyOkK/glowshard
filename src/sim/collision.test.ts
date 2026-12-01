import { describe, expect, it } from 'vitest';
import { circlesOverlap, clampToArena, outsideArena } from './collision';
import { ARENA_H, ARENA_W } from './constants';

describe('collision', () => {
  it('detects overlapping circles', () => {
    expect(circlesOverlap({ x: 0, y: 0, radius: 5 }, { x: 8, y: 0, radius: 5 })).toBe(true);
  });

  it('treats merely touching circles as not overlapping', () => {
    expect(circlesOverlap({ x: 0, y: 0, radius: 5 }, { x: 10, y: 0, radius: 5 })).toBe(false);
  });

  it('works on diagonals', () => {
    expect(circlesOverlap({ x: 0, y: 0, radius: 5 }, { x: 6, y: 6, radius: 5 })).toBe(true);
    expect(circlesOverlap({ x: 0, y: 0, radius: 5 }, { x: 8, y: 8, radius: 5 })).toBe(false);
  });

  it('clamps circles inside the arena by their radius', () => {
    const c = { x: -50, y: ARENA_H + 50, radius: 10 };
    clampToArena(c);
    expect(c).toEqual({ x: 10, y: ARENA_H - 10, radius: 10 });
  });

  it('knows when a point left the arena with a margin', () => {
    expect(outsideArena(ARENA_W + 10, 10, 20)).toBe(false);
    expect(outsideArena(ARENA_W + 30, 10, 20)).toBe(true);
  });
});
