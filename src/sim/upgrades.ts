import { Rng, mixSeed } from './rng';
import type { Player } from './types';

export interface Upgrade {
  id: string;
  name: string;
  description: string;
  max: number;
  apply(p: Player): void;
}

export const UPGRADES: readonly Upgrade[] = [
  {
    id: 'damage',
    name: 'Заряд',
    description: '+25% урона снарядов',
    max: 5,
    apply: (p) => (p.damage *= 1.25),
  },
  {
    id: 'rate',
    name: 'Скорострельность',
    description: '+20% скорости стрельбы',
    max: 5,
    apply: (p) => (p.fireInterval /= 1.2),
  },
  {
    id: 'speed',
    name: 'Лёгкий шаг',
    description: '+12% скорости движения',
    max: 4,
    apply: (p) => (p.speed *= 1.12),
  },
  {
    id: 'hull',
    name: 'Прочный корпус',
    description: '+25 к максимуму здоровья и лечение на 25',
    max: 99,
    apply: (p) => {
      p.maxHp += 25;
      p.hp = Math.min(p.maxHp, p.hp + 25);
    },
  },
  {
    id: 'multi',
    name: 'Веер',
    description: '+1 снаряд в залпе',
    max: 3,
    apply: (p) => (p.projectiles += 1),
  },
  {
    id: 'pierce',
    name: 'Пробой',
    description: 'Снаряды пробивают ещё одного врага',
    max: 3,
    apply: (p) => (p.pierce += 1),
  },
  {
    id: 'blast',
    name: 'Ударная волна',
    description: 'Рывок ранит врагов вокруг',
    max: 3,
    apply: (p) => (p.blast += 1),
  },
  {
    id: 'leech',
    name: 'Вампиризм',
    description: 'Каждое убийство лечит на 1',
    max: 3,
    apply: (p) => (p.leech += 1),
  },
  {
    id: 'cooldown',
    name: 'Рекуперация',
    description: 'Рывок перезаряжается на 25% быстрее',
    max: 3,
    apply: (p) => (p.dashCdMax *= 0.75),
  },
];

export function findUpgrade(id: string): Upgrade {
  const upgrade = UPGRADES.find((u) => u.id === id);
  if (!upgrade) throw new Error(`Unknown upgrade: ${id}`);
  return upgrade;
}

export function applyUpgrade(p: Player, id: string): void {
  findUpgrade(id).apply(p);
  p.stacks[id] = (p.stacks[id] ?? 0) + 1;
}

/** Three distinct offers, seeded by (seed, wave) so a daily run offers the same cards. */
export function rollUpgrades(seed: number, wave: number, p: Player): string[] {
  const rng = new Rng(mixSeed(seed, wave, 0x5eed));
  const pool = UPGRADES.filter((u) => (p.stacks[u.id] ?? 0) < u.max).map((u) => u.id);
  const picks: string[] = [];
  while (picks.length < 3 && pool.length > 0) {
    picks.push(...pool.splice(rng.int(0, pool.length), 1));
  }
  return picks;
}
