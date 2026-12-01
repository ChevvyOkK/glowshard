import type { EnemyKind } from './types';

export interface EnemyDef {
  radius: number;
  hp: number;
  speed: number;
  contactDamage: number;
  score: number;
  /** Wave budget cost. */
  cost: number;
  minWave: number;
  weight: number;
  dropChance: number;
}

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  drifter: {
    radius: 12,
    hp: 20,
    speed: 72,
    contactDamage: 10,
    score: 10,
    cost: 1,
    minWave: 1,
    weight: 5,
    dropChance: 0.05,
  },
  dasher: {
    radius: 11,
    hp: 16,
    speed: 58,
    contactDamage: 14,
    score: 20,
    cost: 2,
    minWave: 2,
    weight: 3,
    dropChance: 0.07,
  },
  spitter: {
    radius: 13,
    hp: 28,
    speed: 52,
    contactDamage: 8,
    score: 25,
    cost: 3,
    minWave: 3,
    weight: 2,
    dropChance: 0.12,
  },
  splitter: {
    radius: 19,
    hp: 52,
    speed: 44,
    contactDamage: 12,
    score: 30,
    cost: 4,
    minWave: 4,
    weight: 2,
    dropChance: 0.1,
  },
  shard: {
    radius: 8,
    hp: 8,
    speed: 120,
    contactDamage: 6,
    score: 5,
    cost: 0,
    minWave: 999,
    weight: 0,
    dropChance: 0,
  },
  boss: {
    radius: 38,
    hp: 600,
    speed: 34,
    contactDamage: 25,
    score: 500,
    cost: 0,
    minWave: 999,
    weight: 0,
    dropChance: 1,
  },
};

export const SPAWNABLE: readonly EnemyKind[] = ['drifter', 'dasher', 'spitter', 'splitter'];
