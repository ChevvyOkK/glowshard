import { ARENA_H, ARENA_W } from './constants';

export interface Circle {
  x: number;
  y: number;
  radius: number;
}

export function circlesOverlap(a: Circle, b: Circle): boolean {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const r = a.radius + b.radius;
  return dx * dx + dy * dy < r * r;
}

export function clampToArena(c: Circle): void {
  c.x = Math.min(ARENA_W - c.radius, Math.max(c.radius, c.x));
  c.y = Math.min(ARENA_H - c.radius, Math.max(c.radius, c.y));
}

export function outsideArena(x: number, y: number, margin: number): boolean {
  return x < -margin || y < -margin || x > ARENA_W + margin || y > ARENA_H + margin;
}
