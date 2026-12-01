export type EnemyKind = 'drifter' | 'dasher' | 'spitter' | 'splitter' | 'shard' | 'boss';

export interface Player {
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  /** Seconds between shots. */
  fireInterval: number;
  bulletSpeed: number;
  projectiles: number;
  pierce: number;
  fireCd: number;
  dashCd: number;
  dashCdMax: number;
  dashT: number;
  dashX: number;
  dashY: number;
  invuln: number;
  aim: number;
  blast: number;
  leech: number;
  stacks: Record<string, number>;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  /** Seconds left of the spawn telegraph; enemies are harmless and immune meanwhile. */
  spawnT: number;
  state: 'chase' | 'windup' | 'dash' | 'rest';
  stateT: number;
  dirX: number;
  dirY: number;
  shootCd: number;
  phase: number;
  strafe: number;
  flash: number;
  dead: boolean;
}

export interface Bullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  pierce: number;
  hit: number[];
}

export interface EnemyBullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
}

export interface Pickup {
  id: number;
  x: number;
  y: number;
  radius: number;
  life: number;
}

export interface SpawnEntry {
  kind: EnemyKind;
  /** Ticks after the wave started. */
  at: number;
  x: number;
  y: number;
}

export type GameEvent =
  | { type: 'shoot' }
  | { type: 'hit'; x: number; y: number }
  | { type: 'kill'; x: number; y: number; kind: EnemyKind }
  | { type: 'hurt'; x: number; y: number }
  | { type: 'dash'; x: number; y: number }
  | { type: 'blast'; x: number; y: number }
  | { type: 'wave'; wave: number; boss: boolean }
  | { type: 'clear'; wave: number }
  | { type: 'pickup'; x: number; y: number }
  | { type: 'upgrade' }
  | { type: 'over' };

export type Phase = 'playing' | 'upgrade' | 'over';

export interface InputState {
  moveX: number;
  moveY: number;
  /** False means "aim at the nearest enemy" (touch without aim stick, keyboard only). */
  hasAim: boolean;
  aimX: number;
  aimY: number;
  dash: boolean;
}

export const NO_INPUT: InputState = {
  moveX: 0,
  moveY: 0,
  hasAim: false,
  aimX: 0,
  aimY: 0,
  dash: false,
};
