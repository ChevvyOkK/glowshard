import { ARENA_H, ARENA_W } from './constants';
import { ENEMY_DEFS, SPAWNABLE } from './enemies';
import { Rng, mixSeed } from './rng';
import type { EnemyKind, SpawnEntry } from './types';

export function waveBudget(wave: number): number {
  return 5 + wave * 3 + Math.floor(wave * wave * 0.15);
}

export function isBossWave(wave: number): boolean {
  return wave >= 5 && wave % 5 === 0;
}

function edgePoint(rng: Rng): { x: number; y: number } {
  const margin = 28;
  switch (rng.int(0, 4)) {
    case 0:
      return { x: rng.range(margin, ARENA_W - margin), y: margin };
    case 1:
      return { x: rng.range(margin, ARENA_W - margin), y: ARENA_H - margin };
    case 2:
      return { x: margin, y: rng.range(margin, ARENA_H - margin) };
    default:
      return { x: ARENA_W - margin, y: rng.range(margin, ARENA_H - margin) };
  }
}

function weightedPick(rng: Rng, kinds: readonly EnemyKind[]): EnemyKind {
  const total = kinds.reduce((sum, k) => sum + ENEMY_DEFS[k].weight, 0);
  let roll = rng.next() * total;
  for (const k of kinds) {
    roll -= ENEMY_DEFS[k].weight;
    if (roll < 0) return k;
  }
  return kinds[kinds.length - 1];
}

/**
 * Pure function of (seed, wave). It owns its own RNG stream, so the layout of
 * a wave never depends on how the player fought the previous ones.
 */
export function generateWave(seed: number, wave: number): SpawnEntry[] {
  const rng = new Rng(mixSeed(seed, wave, 0x77a7e));
  const entries: SpawnEntry[] = [];
  let budget = waveBudget(wave);
  let at = 0;

  if (isBossWave(wave)) {
    entries.push({ kind: 'boss', at: 0, x: ARENA_W / 2, y: 110 });
    budget = Math.floor(budget * 0.5);
    at = 90;
  }

  const unlocked = SPAWNABLE.filter((k) => ENEMY_DEFS[k].minWave <= wave);
  for (;;) {
    const affordable = unlocked.filter((k) => ENEMY_DEFS[k].cost <= budget);
    if (affordable.length === 0) break;
    const kind = weightedPick(rng, affordable);
    budget -= ENEMY_DEFS[kind].cost;
    at += rng.int(10, 40);
    const pos = edgePoint(rng);
    entries.push({ kind, at, x: pos.x, y: pos.y });
  }
  return entries;
}
