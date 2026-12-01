import { describe, expect, it } from 'vitest';
import { ARENA_H, ARENA_W, DT } from './constants';
import { NO_INPUT, type Bullet, type EnemyKind, type InputState } from './types';
import {
  chooseUpgrade,
  createWorld,
  drainEvents,
  hashWorld,
  hurtPlayer,
  spawnEnemy,
  startWave,
  step,
  type World,
} from './world';

const input = (patch: Partial<InputState> = {}): InputState => ({ ...NO_INPUT, ...patch });

/** A world with the scripted wave removed so tests control every entity. */
function arena(seed = 1): World {
  const w = createWorld(seed);
  w.spawnQueue = [];
  w.waveTick = 0;
  drainEvents(w);
  return w;
}

function live(w: World, kind: EnemyKind, x: number, y: number) {
  const e = spawnEnemy(w, kind, x, y);
  e.spawnT = 0;
  return e;
}

/** Keeps the wave alive without shooting, moving or hurting anything. */
function decoy(w: World): void {
  spawnEnemy(w, 'drifter', 5, 5).spawnT = 999;
}

function bulletAt(w: World, x: number, y: number, vx = 0, pierce = 0): Bullet {
  return { id: w.nextId++, x, y, vx, vy: 0, radius: 4, damage: 10, life: 1, pierce, hit: [] };
}

function run(w: World, ticks: number, i: InputState = NO_INPUT): void {
  for (let n = 0; n < ticks; n++) step(w, i);
}

describe('player movement', () => {
  it('moves at base speed along one axis', () => {
    const w = arena();
    const x0 = w.player.x;
    decoy(w);
    run(w, 60, input({ moveX: 1 }));
    expect(w.player.x - x0).toBeCloseTo(w.player.speed, 0);
  });

  it('does not move faster on diagonals', () => {
    const w = arena();
    decoy(w);
    const { x, y } = w.player;
    run(w, 30, input({ moveX: 1, moveY: 1 }));
    expect(Math.hypot(w.player.x - x, w.player.y - y)).toBeCloseTo(w.player.speed * 0.5, 0);
  });

  it('stays inside the arena', () => {
    const w = arena();
    decoy(w);
    run(w, 600, input({ moveX: -1, moveY: -1 }));
    expect(w.player.x).toBe(w.player.radius);
    expect(w.player.y).toBe(w.player.radius);
  });
});

describe('shooting and damage', () => {
  it('only shoots while an active enemy exists', () => {
    const w = arena();
    decoy(w);
    run(w, 30);
    expect(w.bullets).toHaveLength(0);
    live(w, 'drifter', 800, 300);
    step(w, input());
    expect(w.bullets.length).toBeGreaterThan(0);
  });

  it('respects the fire interval', () => {
    const w = arena();
    const e = live(w, 'drifter', 900, 580);
    e.hp = 1e9;
    e.maxHp = 1e9;
    run(w, 60, input({ hasAim: true, aimX: 900, aimY: 580, dash: false }));
    const shots = drainEvents(w).filter((ev) => ev.type === 'shoot').length;
    expect(shots).toBe(Math.ceil(1 / w.player.fireInterval));
  });

  it('kills an enemy with enough hits and awards score', () => {
    const w = arena();
    const e = live(w, 'drifter', w.player.x + 150, w.player.y);
    e.hp = 15;
    live(w, 'drifter', 20, 20); // keeps the wave alive
    run(w, 40, input({ hasAim: true, aimX: e.x, aimY: e.y }));
    expect(e.dead).toBe(true);
    expect(w.kills).toBe(1);
    expect(w.score).toBe(10);
  });

  it('piercing bullets hit several enemies, plain ones stop at the first', () => {
    const damaged = (pierce: number): number => {
      const w = arena();
      w.player.fireCd = 99;
      const a = live(w, 'drifter', 500, 300);
      const b = live(w, 'drifter', 540, 300);
      for (const e of [a, b]) {
        e.hp = e.maxHp = 1000;
        e.state = 'rest';
        e.stateT = 99;
      }
      w.bullets.push(bulletAt(w, 470, 300, 600, pierce));
      run(w, 8);
      return w.enemies.filter((e) => e.hp < 1000).length;
    };
    expect(damaged(0)).toBe(1);
    expect(damaged(1)).toBe(2);
  });

  it('does not damage enemies that are still spawning', () => {
    const w = arena();
    const e = spawnEnemy(w, 'drifter', w.player.x + 50, w.player.y);
    w.bullets.push(bulletAt(w, e.x, e.y));
    step(w, input());
    expect(e.hp).toBe(e.maxHp);
  });

  it('splitters leave two shards behind', () => {
    const w = arena();
    const s = live(w, 'splitter', 400, 100);
    s.hp = 1;
    w.bullets.push(bulletAt(w, s.x, s.y));
    step(w, input());
    expect(w.enemies.filter((e) => e.kind === 'shard')).toHaveLength(2);
  });
});

describe('player damage', () => {
  it('grants invulnerability frames after a hit', () => {
    const w = arena();
    decoy(w);
    hurtPlayer(w, 10);
    hurtPlayer(w, 10);
    expect(w.player.hp).toBe(90);
  });

  it('takes contact damage from an adjacent enemy', () => {
    const w = arena();
    live(w, 'drifter', w.player.x + 5, w.player.y);
    step(w, input());
    expect(w.player.hp).toBe(90);
  });

  it('ignores enemies that are still telegraphing their spawn', () => {
    const w = arena();
    spawnEnemy(w, 'drifter', w.player.x + 5, w.player.y);
    step(w, input());
    expect(w.player.hp).toBe(100);
  });

  it('takes damage from enemy bullets and removes them', () => {
    const w = arena();
    decoy(w);
    w.enemyBullets.push({
      id: 500,
      x: w.player.x,
      y: w.player.y,
      vx: 0,
      vy: 0,
      radius: 5,
      damage: 8,
      life: 5,
    });
    step(w, input());
    expect(w.player.hp).toBe(92);
    expect(w.enemyBullets).toHaveLength(0);
  });

  it('ends the run when health reaches zero', () => {
    const w = arena();
    decoy(w);
    hurtPlayer(w, 500);
    expect(w.phase).toBe('over');
    expect(w.player.hp).toBe(0);
    const tick = w.tick;
    step(w, input());
    expect(w.tick).toBe(tick);
  });
});

describe('dash', () => {
  it('moves the player quickly and grants invulnerability', () => {
    const w = arena();
    decoy(w);
    const x0 = w.player.x;
    step(w, input({ moveX: 1, dash: true }));
    expect(w.player.x - x0).toBeGreaterThan(w.player.speed * DT * 2);
    hurtPlayer(w, 30);
    expect(w.player.hp).toBe(100);
  });

  it('goes on cooldown and cannot be repeated immediately', () => {
    const w = arena();
    decoy(w);
    run(w, 10, input({ moveX: 1, dash: true }));
    expect(w.player.dashCd).toBeGreaterThan(1);
    expect(drainEvents(w).filter((e) => e.type === 'dash')).toHaveLength(1);
  });

  it('the blast upgrade hurts nearby enemies', () => {
    const w = arena();
    w.player.blast = 1;
    const e = live(w, 'drifter', w.player.x + 50, w.player.y);
    const hp = e.hp;
    step(w, input({ dash: true }));
    expect(e.hp).toBeLessThan(hp);
  });
});

describe('enemy behaviour', () => {
  it('drifters close the distance to the player', () => {
    const w = arena();
    const e = live(w, 'drifter', 100, 100);
    const d0 = Math.hypot(e.x - w.player.x, e.y - w.player.y);
    run(w, 30);
    expect(Math.hypot(e.x - w.player.x, e.y - w.player.y)).toBeLessThan(d0);
  });

  it('dashers telegraph before charging', () => {
    const w = arena();
    const e = live(w, 'dasher', w.player.x + 200, w.player.y);
    e.hp = e.maxHp = 1e6;
    step(w, input());
    expect(e.state).toBe('windup');
    run(w, 40);
    expect(e.state).toBe('dash');
  });

  it('spitters shoot bullets at range', () => {
    const w = arena();
    const e = live(w, 'spitter', w.player.x + 220, w.player.y);
    e.shootCd = 0;
    step(w, input());
    expect(w.enemyBullets).toHaveLength(1);
  });

  it('a boss fires a ring of bullets', () => {
    const w = arena();
    w.wave = 5;
    const boss = live(w, 'boss', ARENA_W / 2, 100);
    boss.shootCd = 0;
    step(w, input());
    expect(w.enemyBullets).toHaveLength(14);
  });

  it('boss health scales with each boss wave', () => {
    const w = arena();
    w.wave = 5;
    const first = spawnEnemy(w, 'boss', 100, 100).maxHp;
    w.wave = 10;
    expect(spawnEnemy(w, 'boss', 100, 100).maxHp).toBeGreaterThan(first);
  });

  it('enemy health scales with the wave', () => {
    const w = arena();
    const early = spawnEnemy(w, 'drifter', 1, 1).maxHp;
    w.wave = 11;
    expect(spawnEnemy(w, 'drifter', 1, 1).maxHp).toBeGreaterThan(early);
  });
});

describe('wave flow', () => {
  it('spawns the scripted wave after the intermission', () => {
    const w = createWorld(3);
    expect(w.enemies).toHaveLength(0);
    run(w, 200);
    expect(w.enemies.length).toBeGreaterThan(0);
  });

  it('offers three distinct upgrades when a wave is cleared', () => {
    const w = arena();
    step(w, input());
    expect(w.phase).toBe('upgrade');
    expect(new Set(w.choices).size).toBe(3);
    expect(w.score).toBe(50);
  });

  it('applies the chosen upgrade and starts the next wave', () => {
    const w = arena();
    step(w, input());
    const id = w.choices[1];
    expect(chooseUpgrade(w, 1)).toBe(true);
    expect(w.player.stacks[id]).toBe(1);
    expect(w.phase).toBe('playing');
    expect(w.wave).toBe(2);
    expect(w.spawnQueue.length).toBeGreaterThan(0);
  });

  it('rejects upgrade choices outside the upgrade phase', () => {
    const w = arena();
    expect(chooseUpgrade(w, 0)).toBe(false);
  });

  it('daily seeds offer the same cards', () => {
    const a = arena(2026);
    const b = arena(2026);
    step(a, input());
    step(b, input());
    expect(a.choices).toEqual(b.choices);
  });

  it('puts the boss in the wave queue on wave 5', () => {
    const w = arena();
    startWave(w, 5);
    expect(w.spawnQueue.some((e) => e.kind === 'boss')).toBe(true);
    expect(drainEvents(w)).toContainEqual({ type: 'wave', wave: 5, boss: true });
  });
});

describe('determinism', () => {
  function replay(seed: number): number[] {
    const w = createWorld(seed);
    const hashes: number[] = [];
    for (let t = 0; t < 900; t++) {
      step(
        w,
        input({
          moveX: Math.sin(t / 40),
          moveY: Math.cos(t / 55),
          hasAim: t % 2 === 0,
          aimX: ARENA_W / 2 + Math.cos(t / 20) * 300,
          aimY: ARENA_H / 2 + Math.sin(t / 20) * 200,
          dash: t % 150 === 0,
        }),
      );
      if (w.phase === 'upgrade') chooseUpgrade(w, 0);
      if (t % 100 === 0) hashes.push(hashWorld(w));
    }
    return hashes;
  }

  it('the same seed and inputs reproduce the same run', () => {
    expect(replay(2026)).toEqual(replay(2026));
  });

  it('a different seed produces a different run', () => {
    expect(replay(2026)).not.toEqual(replay(2027));
  });
});
