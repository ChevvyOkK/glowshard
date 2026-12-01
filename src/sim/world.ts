import { circlesOverlap, clampToArena, outsideArena } from './collision';
import { ARENA_H, ARENA_W, DT } from './constants';
import { ENEMY_DEFS } from './enemies';
import { Rng, mixSeed } from './rng';
import type {
  Enemy,
  EnemyKind,
  GameEvent,
  InputState,
  Phase,
  Pickup,
  Player,
  SpawnEntry,
  Bullet,
  EnemyBullet,
} from './types';
import { applyUpgrade, rollUpgrades } from './upgrades';
import { generateWave, isBossWave } from './waves';

const DASH_TIME = 0.14;
const DASH_SPEED = 720;
const BLAST_RADIUS = 105;
const SPAWN_TELEGRAPH = 0.75;
const HIT_INVULN = 0.6;
const INTERMISSION_TICKS = 75;
const HEAL_ORB = 14;

export interface World {
  seed: number;
  tick: number;
  rng: Rng;
  phase: Phase;
  wave: number;
  player: Player;
  enemies: Enemy[];
  bullets: Bullet[];
  enemyBullets: EnemyBullet[];
  pickups: Pickup[];
  spawnQueue: SpawnEntry[];
  /** Ticks since the wave began; negative during the intermission. */
  waveTick: number;
  score: number;
  kills: number;
  choices: string[];
  nextId: number;
  events: GameEvent[];
}

export function createPlayer(): Player {
  return {
    x: ARENA_W / 2,
    y: ARENA_H / 2,
    radius: 10,
    hp: 100,
    maxHp: 100,
    speed: 215,
    damage: 10,
    fireInterval: 0.28,
    bulletSpeed: 560,
    projectiles: 1,
    pierce: 0,
    fireCd: 0,
    dashCd: 0,
    dashCdMax: 1.6,
    dashT: 0,
    dashX: 0,
    dashY: 0,
    invuln: 0,
    aim: -Math.PI / 2,
    blast: 0,
    leech: 0,
    stacks: {},
  };
}

export function createWorld(seed: number): World {
  const world: World = {
    seed,
    tick: 0,
    rng: new Rng(mixSeed(seed, 0xc0ffee)),
    phase: 'playing',
    wave: 0,
    player: createPlayer(),
    enemies: [],
    bullets: [],
    enemyBullets: [],
    pickups: [],
    spawnQueue: [],
    waveTick: 0,
    score: 0,
    kills: 0,
    choices: [],
    nextId: 1,
    events: [],
  };
  startWave(world, 1);
  return world;
}

export function startWave(w: World, wave: number): void {
  w.wave = wave;
  w.spawnQueue = generateWave(w.seed, wave);
  w.waveTick = -INTERMISSION_TICKS;
  w.events.push({ type: 'wave', wave, boss: isBossWave(wave) });
}

export function drainEvents(w: World): GameEvent[] {
  const events = w.events;
  w.events = [];
  return events;
}

export function spawnEnemy(w: World, kind: EnemyKind, x: number, y: number): Enemy {
  const def = ENEMY_DEFS[kind];
  let hp = def.hp * (1 + 0.1 * (w.wave - 1));
  if (kind === 'boss') hp = def.hp * (1 + 0.35 * (Math.floor(w.wave / 5) - 1));
  if (kind === 'shard') hp = def.hp;
  const enemy: Enemy = {
    id: w.nextId++,
    kind,
    x,
    y,
    radius: def.radius,
    hp,
    maxHp: hp,
    spawnT: SPAWN_TELEGRAPH,
    state: 'chase',
    stateT: 0,
    dirX: 0,
    dirY: 0,
    shootCd: 1 + w.rng.next(),
    phase: 0,
    strafe: w.rng.chance(0.5) ? 1 : -1,
    flash: 0,
    dead: false,
  };
  w.enemies.push(enemy);
  return enemy;
}

function nearestEnemy(w: World): Enemy | null {
  const p = w.player;
  let best: Enemy | null = null;
  let bestD = Infinity;
  for (const e of w.enemies) {
    if (e.dead || e.spawnT > 0) continue;
    const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

export function hurtPlayer(w: World, amount: number): void {
  const p = w.player;
  if (p.invuln > 0 || w.phase !== 'playing') return;
  p.hp -= amount;
  p.invuln = HIT_INVULN;
  w.events.push({ type: 'hurt', x: p.x, y: p.y });
  if (p.hp <= 0) {
    p.hp = 0;
    w.phase = 'over';
    w.events.push({ type: 'over' });
  }
}

function damageEnemy(w: World, e: Enemy, amount: number): void {
  if (e.dead) return;
  e.hp -= amount;
  e.flash = 0.08;
  if (e.hp > 0) return;
  e.dead = true;
  w.kills++;
  w.score += ENEMY_DEFS[e.kind].score;
  w.events.push({ type: 'kill', x: e.x, y: e.y, kind: e.kind });
  if (w.player.leech > 0) {
    w.player.hp = Math.min(w.player.maxHp, w.player.hp + w.player.leech);
  }
  if (e.kind === 'splitter') {
    for (let i = 0; i < 2; i++) {
      const angle = w.rng.angle();
      const shard = spawnEnemy(w, 'shard', e.x + Math.cos(angle) * 10, e.y + Math.sin(angle) * 10);
      shard.spawnT = 0;
    }
  }
  if (w.rng.chance(ENEMY_DEFS[e.kind].dropChance)) {
    w.pickups.push({ id: w.nextId++, x: e.x, y: e.y, radius: 9, life: 9 });
  }
}

function fireBullets(w: World): void {
  const p = w.player;
  const spread = 0.13;
  const n = p.projectiles;
  for (let i = 0; i < n; i++) {
    const angle = p.aim + (i - (n - 1) / 2) * spread;
    w.bullets.push({
      id: w.nextId++,
      x: p.x + Math.cos(angle) * 14,
      y: p.y + Math.sin(angle) * 14,
      vx: Math.cos(angle) * p.bulletSpeed,
      vy: Math.sin(angle) * p.bulletSpeed,
      radius: 4,
      damage: p.damage,
      life: 1.1,
      pierce: p.pierce,
      hit: [],
    });
  }
  w.events.push({ type: 'shoot' });
}

function updatePlayer(w: World, input: InputState): void {
  const p = w.player;
  p.fireCd = Math.max(0, p.fireCd - DT);
  p.dashCd = Math.max(0, p.dashCd - DT);
  p.invuln = Math.max(0, p.invuln - DT);

  let mx = input.moveX;
  let my = input.moveY;
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }

  if (input.hasAim) {
    p.aim = Math.atan2(input.aimY - p.y, input.aimX - p.x);
  } else {
    const target = nearestEnemy(w);
    if (target) p.aim = Math.atan2(target.y - p.y, target.x - p.x);
  }

  if (input.dash && p.dashCd <= 0 && p.dashT <= 0) {
    const ml = Math.hypot(mx, my);
    p.dashX = ml > 0.01 ? mx / ml : Math.cos(p.aim);
    p.dashY = ml > 0.01 ? my / ml : Math.sin(p.aim);
    p.dashT = DASH_TIME;
    p.dashCd = p.dashCdMax;
    p.invuln = Math.max(p.invuln, DASH_TIME + 0.08);
    w.events.push({ type: 'dash', x: p.x, y: p.y });
    if (p.blast > 0) {
      w.events.push({ type: 'blast', x: p.x, y: p.y });
      for (const e of w.enemies) {
        if (e.dead || e.spawnT > 0) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) < BLAST_RADIUS + e.radius) {
          damageEnemy(w, e, 22 * p.blast);
        }
      }
    }
  }

  if (p.dashT > 0) {
    p.x += p.dashX * DASH_SPEED * DT;
    p.y += p.dashY * DASH_SPEED * DT;
    p.dashT = Math.max(0, p.dashT - DT);
  } else {
    p.x += mx * p.speed * DT;
    p.y += my * p.speed * DT;
  }
  clampToArena(p);

  if (p.fireCd <= 0 && w.enemies.some((e) => !e.dead && e.spawnT <= 0)) {
    fireBullets(w);
    p.fireCd = p.fireInterval;
  }
}

function spawnDue(w: World): void {
  while (w.spawnQueue.length > 0 && w.spawnQueue[0].at <= w.waveTick) {
    const entry = w.spawnQueue.shift() as SpawnEntry;
    spawnEnemy(w, entry.kind, entry.x, entry.y);
  }
}

function enemyShoot(w: World, e: Enemy, angle: number, speed: number, damage: number): void {
  w.enemyBullets.push({
    id: w.nextId++,
    x: e.x,
    y: e.y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: 5,
    damage,
    life: 6,
  });
}

function updateBoss(w: World, e: Enemy, toX: number, toY: number, dist: number): void {
  const enraged = e.hp < e.maxHp * 0.5;
  const def = ENEMY_DEFS.boss;
  // Keeps a hovering distance instead of ramming, so the fight is about dodging patterns.
  const dir = dist > 280 ? 1 : dist < 200 ? -1 : 0;
  const speed = def.speed * (enraged ? 1.5 : 1);
  e.x += (toX / dist) * dir * speed * DT;
  e.y += (toY / dist) * dir * speed * DT;

  e.shootCd -= DT;
  if (e.shootCd > 0) return;
  e.shootCd = enraged ? 1.3 : 2;
  const step = e.phase % 3;
  const base = Math.atan2(toY, toX);
  if (step === 0) {
    const offset = w.rng.angle();
    for (let i = 0; i < 14; i++) enemyShoot(w, e, offset + (i / 14) * Math.PI * 2, 165, 10);
  } else if (step === 1) {
    for (let i = -2; i <= 2; i++) enemyShoot(w, e, base + i * 0.2, 230, 10);
  } else if (enraged) {
    for (let i = 0; i < 2; i++) {
      const add = spawnEnemy(w, 'drifter', e.x + (i ? 40 : -40), e.y + 30);
      add.spawnT = 0.4;
    }
  } else {
    for (let i = 0; i < 8; i++) enemyShoot(w, e, base + (i / 8) * Math.PI * 2, 140, 10);
  }
  e.phase++;
}

function updateEnemies(w: World): void {
  const p = w.player;
  const count = w.enemies.length;
  for (let i = 0; i < count; i++) {
    const e = w.enemies[i];
    if (e.dead) continue;
    e.flash = Math.max(0, e.flash - DT);
    if (e.spawnT > 0) {
      e.spawnT -= DT;
      continue;
    }
    const toX = p.x - e.x;
    const toY = p.y - e.y;
    const dist = Math.max(0.001, Math.hypot(toX, toY));
    const def = ENEMY_DEFS[e.kind];

    switch (e.kind) {
      case 'drifter':
      case 'splitter':
      case 'shard':
        e.x += (toX / dist) * def.speed * DT;
        e.y += (toY / dist) * def.speed * DT;
        break;
      case 'dasher':
        updateDasher(e, toX, toY, dist);
        break;
      case 'spitter': {
        const radial = dist > 260 ? 1 : dist < 190 ? -1 : 0;
        e.x += ((toX / dist) * radial - (toY / dist) * e.strafe * 0.6) * def.speed * DT;
        e.y += ((toY / dist) * radial + (toX / dist) * e.strafe * 0.6) * def.speed * DT;
        e.shootCd -= DT;
        if (e.shootCd <= 0) {
          e.shootCd = 1.9;
          enemyShoot(w, e, Math.atan2(toY, toX), 190, 8);
        }
        break;
      }
      case 'boss':
        updateBoss(w, e, toX, toY, dist);
        break;
    }
    clampToArena(e);
  }

  // Soft separation keeps crowds readable without a physics engine.
  for (let i = 0; i < w.enemies.length; i++) {
    const a = w.enemies[i];
    if (a.dead || a.spawnT > 0 || a.kind === 'boss') continue;
    for (let j = i + 1; j < w.enemies.length; j++) {
      const b = w.enemies[j];
      if (b.dead || b.spawnT > 0 || b.kind === 'boss') continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.radius + b.radius;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (min - d) * 0.25;
      a.x -= (dx / d) * push;
      a.y -= (dy / d) * push;
      b.x += (dx / d) * push;
      b.y += (dy / d) * push;
    }
  }
}

function updateDasher(e: Enemy, toX: number, toY: number, dist: number): void {
  const def = ENEMY_DEFS.dasher;
  e.stateT -= DT;
  if (e.state === 'chase') {
    e.x += (toX / dist) * def.speed * DT;
    e.y += (toY / dist) * def.speed * DT;
    if (dist < 230 && e.stateT <= 0) {
      e.state = 'windup';
      e.stateT = 0.6;
      e.dirX = toX / dist;
      e.dirY = toY / dist;
    }
  } else if (e.state === 'windup') {
    // Direction is locked at the end of the telegraph so a dodge is always possible.
    if (e.stateT > 0.15) {
      e.dirX = toX / dist;
      e.dirY = toY / dist;
    }
    if (e.stateT <= 0) {
      e.state = 'dash';
      e.stateT = 0.4;
    }
  } else if (e.state === 'dash') {
    e.x += e.dirX * 400 * DT;
    e.y += e.dirY * 400 * DT;
    if (e.stateT <= 0) {
      e.state = 'rest';
      e.stateT = 0.8;
    }
  } else if (e.stateT <= 0) {
    e.state = 'chase';
    e.stateT = 0.5;
  }
}

function updateBullets(w: World): void {
  for (const b of w.bullets) {
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    b.life -= DT;
    if (b.life <= 0 || outsideArena(b.x, b.y, 20)) {
      b.life = 0;
      continue;
    }
    for (const e of w.enemies) {
      if (e.dead || e.spawnT > 0 || b.hit.includes(e.id)) continue;
      if (!circlesOverlap(b, e)) continue;
      damageEnemy(w, e, b.damage);
      w.events.push({ type: 'hit', x: b.x, y: b.y });
      if (b.pierce > 0) {
        b.pierce--;
        b.hit.push(e.id);
      } else {
        b.life = 0;
        break;
      }
    }
  }
  w.bullets = w.bullets.filter((b) => b.life > 0);
}

function updateEnemyBullets(w: World): void {
  for (const b of w.enemyBullets) {
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    b.life -= DT;
    if (b.life <= 0 || outsideArena(b.x, b.y, 20)) {
      b.life = 0;
      continue;
    }
    if (circlesOverlap(b, w.player) && w.player.invuln <= 0) {
      hurtPlayer(w, b.damage);
      b.life = 0;
    }
  }
  w.enemyBullets = w.enemyBullets.filter((b) => b.life > 0);
}

function updatePickups(w: World): void {
  const p = w.player;
  for (const pickup of w.pickups) {
    pickup.life -= DT;
    if (pickup.life > 0 && circlesOverlap(pickup, p)) {
      pickup.life = 0;
      p.hp = Math.min(p.maxHp, p.hp + HEAL_ORB);
      w.events.push({ type: 'pickup', x: pickup.x, y: pickup.y });
    }
  }
  w.pickups = w.pickups.filter((pickup) => pickup.life > 0);
}

function resolveContacts(w: World): void {
  const p = w.player;
  for (const e of w.enemies) {
    if (e.dead || e.spawnT > 0 || !circlesOverlap(e, p)) continue;
    const bonus = e.kind === 'dasher' && e.state === 'dash' ? 8 : 0;
    hurtPlayer(w, ENEMY_DEFS[e.kind].contactDamage + bonus);
  }
}

function checkWaveClear(w: World): void {
  if (w.phase !== 'playing' || w.waveTick < 0) return;
  if (w.spawnQueue.length > 0 || w.enemies.length > 0) return;
  w.score += 50 * w.wave;
  w.phase = 'upgrade';
  w.player.hp = Math.min(w.player.maxHp, w.player.hp + Math.round(w.player.maxHp * 0.1));
  w.choices = rollUpgrades(w.seed, w.wave, w.player);
  w.enemyBullets = [];
  w.pickups = [];
  w.events.push({ type: 'clear', wave: w.wave });
}

/** Advances the world by exactly one fixed tick. */
export function step(w: World, input: InputState): void {
  if (w.phase !== 'playing') return;
  w.tick++;
  w.waveTick++;
  updatePlayer(w, input);
  spawnDue(w);
  updateEnemies(w);
  updateBullets(w);
  updateEnemyBullets(w);
  updatePickups(w);
  resolveContacts(w);
  w.enemies = w.enemies.filter((e) => !e.dead);
  checkWaveClear(w);
}

export function chooseUpgrade(w: World, index: number): boolean {
  if (w.phase !== 'upgrade') return false;
  const id = w.choices[index];
  if (id === undefined) return false;
  applyUpgrade(w.player, id);
  w.choices = [];
  w.phase = 'playing';
  w.events.push({ type: 'upgrade' });
  startWave(w, w.wave + 1);
  return true;
}

/** Cheap digest of the observable state, used by the replay determinism tests. */
export function hashWorld(w: World): number {
  let h = 2166136261;
  const mix = (n: number): void => {
    h = Math.imul(h ^ (Math.round(n * 1000) | 0), 16777619);
  };
  mix(w.tick);
  mix(w.score);
  mix(w.player.x);
  mix(w.player.y);
  mix(w.player.hp);
  mix(w.rng.state);
  for (const e of w.enemies) {
    mix(e.x);
    mix(e.y);
    mix(e.hp);
  }
  for (const b of w.bullets) {
    mix(b.x);
    mix(b.y);
  }
  return h >>> 0;
}
