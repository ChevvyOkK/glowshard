import type { EnemyKind, GameEvent } from '../sim/types';

export const KIND_COLOR: Record<EnemyKind, string> = {
  drifter: '#ff4fa3',
  dasher: '#ff9a3c',
  spitter: '#9dff5a',
  splitter: '#b78bff',
  shard: '#d8b8ff',
  boss: '#ff3b4f',
};

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
}

interface Ring {
  x: number;
  y: number;
  maxR: number;
  life: number;
  max: number;
  color: string;
}

/**
 * Purely visual effects. Math.random is fine here: nothing in this file can
 * influence the simulation, so determinism of a run is unaffected.
 */
export class Fx {
  particles: Particle[] = [];
  rings: Ring[] = [];
  shake = 0;
  hurtFlash = 0;
  banner: { text: string; sub: string; life: number } | null = null;

  reset(): void {
    this.particles = [];
    this.rings = [];
    this.shake = 0;
    this.hurtFlash = 0;
    this.banner = null;
  }

  private burst(
    x: number,
    y: number,
    count: number,
    color: string,
    speed: number,
    size = 2.5,
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      const life = 0.3 + Math.random() * 0.5;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life,
        max: life,
        size,
        color,
      });
    }
  }

  handle(events: GameEvent[]): void {
    for (const e of events) {
      switch (e.type) {
        case 'hit':
          this.burst(e.x, e.y, 3, '#fff3a0', 140, 1.8);
          break;
        case 'kill':
          this.burst(
            e.x,
            e.y,
            e.kind === 'boss' ? 90 : 16,
            KIND_COLOR[e.kind],
            e.kind === 'boss' ? 420 : 220,
          );
          this.rings.push({
            x: e.x,
            y: e.y,
            maxR: e.kind === 'boss' ? 160 : 36,
            life: 0.35,
            max: 0.35,
            color: KIND_COLOR[e.kind],
          });
          this.shake = Math.max(this.shake, e.kind === 'boss' ? 14 : 2.5);
          break;
        case 'hurt':
          this.burst(e.x, e.y, 18, '#ff5d5d', 260);
          this.shake = Math.max(this.shake, 9);
          this.hurtFlash = 0.35;
          break;
        case 'dash':
          this.burst(e.x, e.y, 10, '#5ff5ff', 120, 3);
          break;
        case 'blast':
          this.rings.push({ x: e.x, y: e.y, maxR: 105, life: 0.4, max: 0.4, color: '#5ff5ff' });
          break;
        case 'pickup':
          this.burst(e.x, e.y, 10, '#6dffb0', 140);
          break;
        case 'wave':
          this.banner = e.boss
            ? { text: 'БОСС', sub: `волна ${e.wave}`, life: 2.2 }
            : { text: `ВОЛНА ${e.wave}`, sub: '', life: 1.8 };
          if (e.boss) this.shake = Math.max(this.shake, 8);
          break;
        default:
          break;
      }
    }
  }

  update(dt: number): void {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);
    this.shake = Math.max(0, this.shake - dt * 30);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    if (this.banner) {
      this.banner.life -= dt;
      if (this.banner.life <= 0) this.banner = null;
    }
    if (this.particles.length > 900) this.particles.splice(0, this.particles.length - 900);
  }
}
