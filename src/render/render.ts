import { DASH_BUTTON, STICK_RADIUS, type InputController } from '../input';
import { ARENA_H, ARENA_W } from '../sim/constants';
import type { Enemy } from '../sim/types';
import type { World } from '../sim/world';
import { KIND_COLOR, type Fx } from './fx';

const FONT = 'ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace';
const glowCache = new Map<string, HTMLCanvasElement>();

/** Soft radial sprite, drawn additively; far cheaper than shadowBlur per entity. */
function glow(color: string): HTMLCanvasElement {
  let sprite = glowCache.get(color);
  if (!sprite) {
    sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const g = sprite.getContext('2d') as CanvasRenderingContext2D;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, color);
    grad.addColorStop(0.35, color + '55');
    grad.addColorStop(1, color + '00');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    glowCache.set(color, sprite);
  }
  return sprite;
}

function drawGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha = 1,
): void {
  ctx.globalAlpha = alpha;
  ctx.drawImage(glow(color), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

function poly(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  sides: number,
  rot: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * Math.PI * 2;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function shape(ctx: CanvasRenderingContext2D, e: Enemy, t: number, color: string): void {
  const spin = t * 0.8 + e.id;
  switch (e.kind) {
    case 'drifter':
      poly(ctx, e.x, e.y, e.radius, 6, spin);
      break;
    case 'dasher': {
      const a = e.state === 'chase' || e.state === 'rest' ? spin : Math.atan2(e.dirY, e.dirX);
      ctx.beginPath();
      ctx.moveTo(e.x + Math.cos(a) * e.radius * 1.5, e.y + Math.sin(a) * e.radius * 1.5);
      ctx.lineTo(e.x + Math.cos(a + 2.5) * e.radius, e.y + Math.sin(a + 2.5) * e.radius);
      ctx.lineTo(e.x + Math.cos(a - 2.5) * e.radius, e.y + Math.sin(a - 2.5) * e.radius);
      ctx.closePath();
      break;
    }
    case 'spitter':
      poly(ctx, e.x, e.y, e.radius * 1.1, 4, Math.PI / 4 + Math.sin(t * 2 + e.id) * 0.2);
      break;
    case 'splitter':
      poly(ctx, e.x, e.y, e.radius, 8, spin * 0.5);
      break;
    case 'shard':
      poly(ctx, e.x, e.y, e.radius, 3, spin * 2);
      break;
    case 'boss':
      poly(ctx, e.x, e.y, e.radius, 8, spin * 0.4);
      break;
  }
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : color + '33';
  ctx.fill();
  ctx.strokeStyle = e.flash > 0 ? '#ffffff' : color;
  ctx.lineWidth = e.kind === 'boss' ? 4 : 2.5;
  ctx.stroke();
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, t: number): void {
  const color = KIND_COLOR[e.kind];
  if (e.spawnT > 0) {
    const k = e.spawnT / 0.75;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.8 - k * 0.5;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius * (1 + k * 2.5), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(ctx, e.x, e.y, e.radius * 3.2, color, 0.55);
  ctx.globalCompositeOperation = 'source-over';

  if (e.kind === 'dasher' && e.state === 'windup') {
    const flicker = 0.35 + Math.sin(t * 40) * 0.2;
    ctx.strokeStyle = color;
    ctx.globalAlpha = flicker;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(e.x + e.dirX * 240, e.y + e.dirY * 240);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  shape(ctx, e, t, color);
  if (e.kind === 'boss') {
    poly(ctx, e.x, e.y, e.radius * 0.6, 4, -t * 1.4);
    ctx.stroke();
    poly(ctx, e.x, e.y, e.radius * 0.28, 6, t * 2);
    ctx.fillStyle = e.hp < e.maxHp * 0.5 ? '#ffffff' : color;
    ctx.fill();
  } else if (e.kind === 'splitter') {
    poly(ctx, e.x, e.y, e.radius * 0.5, 8, -t);
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBackground(ctx: CanvasRenderingContext2D, t: number): void {
  ctx.fillStyle = '#070614';
  ctx.fillRect(-40, -40, ARENA_W + 80, ARENA_H + 80);
  const bg = ctx.createRadialGradient(
    ARENA_W / 2,
    ARENA_H / 2,
    40,
    ARENA_W / 2,
    ARENA_H / 2,
    ARENA_W * 0.65,
  );
  bg.addColorStop(0, '#17143f');
  bg.addColorStop(1, '#090820');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, ARENA_W, ARENA_H);

  ctx.strokeStyle = '#6a63ff';
  ctx.globalAlpha = 0.07 + Math.sin(t * 1.2) * 0.02;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= ARENA_W; x += 40) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, ARENA_H);
  }
  for (let y = 0; y <= ARENA_H; y += 40) {
    ctx.moveTo(0, y);
    ctx.lineTo(ARENA_W, y);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.strokeStyle = '#8f88ff';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, ARENA_W - 3, ARENA_H - 3);
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 9;
  ctx.strokeRect(4, 4, ARENA_W - 8, ARENA_H - 8);
  ctx.globalAlpha = 1;
}

function drawPlayer(ctx: CanvasRenderingContext2D, w: World, t: number): void {
  const p = w.player;
  if (p.invuln > 0 && p.dashT <= 0 && Math.floor(t * 20) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(ctx, p.x, p.y, 46, '#5ff5ff', 0.6);
  ctx.globalCompositeOperation = 'source-over';
  const r = p.radius;
  const c = Math.cos(p.aim);
  const s = Math.sin(p.aim);
  const pt = (fx: number, fy: number): [number, number] => [
    p.x + c * fx - s * fy,
    p.y + s * fx + c * fy,
  ];
  ctx.beginPath();
  ctx.moveTo(...pt(r * 1.8, 0));
  ctx.lineTo(...pt(-r, r * 1.05));
  ctx.lineTo(...pt(-r * 0.4, 0));
  ctx.lineTo(...pt(-r, -r * 1.05));
  ctx.closePath();
  ctx.fillStyle = '#5ff5ff33';
  ctx.fill();
  ctx.strokeStyle = '#5ff5ff';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function bar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  k: number,
  color: string,
): void {
  ctx.fillStyle = '#ffffff1a';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, k)), h);
  ctx.strokeStyle = '#ffffff55';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function text(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  align: CanvasTextAlign,
  color = '#e9e7ff',
): void {
  ctx.font = `600 ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function drawHud(ctx: CanvasRenderingContext2D, w: World, fx: Fx, best: number): void {
  const p = w.player;
  bar(ctx, 20, 20, 220, 14, p.hp / p.maxHp, p.hp / p.maxHp < 0.3 ? '#ff4f6a' : '#5ff5ff');
  text(ctx, `${Math.ceil(p.hp)} / ${p.maxHp}`, 24, 47, 12, 'left', '#b9b5ff');
  bar(ctx, 20, 54, 220, 5, 1 - p.dashCd / p.dashCdMax, '#a98bff');
  text(ctx, `ВОЛНА ${w.wave}`, ARENA_W / 2, 30, 16, 'center');
  text(ctx, String(w.score), ARENA_W / 2, 54, 24, 'center', '#ffffff');
  text(ctx, `РЕКОРД ${Math.max(best, w.score)}`, ARENA_W - 20, 32, 13, 'right', '#b9b5ff');

  const boss = w.enemies.find((e) => e.kind === 'boss');
  if (boss) {
    bar(ctx, ARENA_W / 2 - 220, ARENA_H - 34, 440, 10, boss.hp / boss.maxHp, '#ff3b4f');
    text(ctx, 'ХРАНИТЕЛЬ ОСКОЛКОВ', ARENA_W / 2, ARENA_H - 42, 12, 'center', '#ffb3bd');
  }
  if (w.waveTick < 0 && !fx.banner)
    text(ctx, 'ПРИГОТОВЬТЕСЬ', ARENA_W / 2, ARENA_H / 2 - 80, 18, 'center', '#b9b5ff');

  if (fx.banner) {
    const b = fx.banner;
    ctx.globalAlpha = Math.min(1, b.life * 1.5);
    text(ctx, b.text, ARENA_W / 2, ARENA_H / 2 - 90, 52, 'center', b.sub ? '#ff6a7a' : '#ffffff');
    if (b.sub) text(ctx, b.sub, ARENA_W / 2, ARENA_H / 2 - 56, 18, 'center', '#ffb3bd');
    ctx.globalAlpha = 1;
  }
}

function drawTouch(ctx: CanvasRenderingContext2D, input: InputController): void {
  ctx.lineWidth = 2;
  for (const stick of [input.moveStick, input.aimStick]) {
    if (!stick) continue;
    ctx.strokeStyle = '#ffffff55';
    ctx.beginPath();
    ctx.arc(stick.ox, stick.oy, STICK_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    const dx = stick.x - stick.ox;
    const dy = stick.y - stick.oy;
    const k = Math.min(1, STICK_RADIUS / Math.max(1, Math.hypot(dx, dy)));
    ctx.fillStyle = '#ffffff44';
    ctx.beginPath();
    ctx.arc(stick.ox + dx * k, stick.oy + dy * k, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#a98bff99';
  ctx.beginPath();
  ctx.arc(DASH_BUTTON.x, DASH_BUTTON.y, DASH_BUTTON.radius, 0, Math.PI * 2);
  ctx.stroke();
  text(ctx, 'РЫВОК', DASH_BUTTON.x, DASH_BUTTON.y + 4, 12, 'center', '#c9b8ff');
}

export function render(
  ctx: CanvasRenderingContext2D,
  scale: number,
  w: World | null,
  fx: Fx,
  input: InputController,
  t: number,
  best: number,
): void {
  const sx = fx.shake > 0 ? (Math.random() - 0.5) * fx.shake : 0;
  const sy = fx.shake > 0 ? (Math.random() - 0.5) * fx.shake : 0;
  ctx.setTransform(scale, 0, 0, scale, sx * scale, sy * scale);
  drawBackground(ctx, t);

  ctx.globalCompositeOperation = 'lighter';
  for (const r of fx.rings) {
    const k = 1 - r.life / r.max;
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = 1 - k;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.maxR * k, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  if (w) {
    for (const pk of w.pickups) {
      const pulse = 1 + Math.sin(t * 6) * 0.15;
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, pk.x, pk.y, 28, '#6dffb0', 0.7);
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#6dffb0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pk.x - 6 * pulse, pk.y);
      ctx.lineTo(pk.x + 6 * pulse, pk.y);
      ctx.moveTo(pk.x, pk.y - 6 * pulse);
      ctx.lineTo(pk.x, pk.y + 6 * pulse);
      ctx.stroke();
    }
    for (const e of w.enemies) drawEnemy(ctx, e, t);

    for (const b of w.enemyBullets) {
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, b.x, b.y, 18, '#ff4f4f', 0.9);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#ffd0d0';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const b of w.bullets) {
      drawGlow(ctx, b.x, b.y, 16, '#fff3a0', 0.9);
      ctx.strokeStyle = '#fff3a0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - b.vx * 0.022, b.y - b.vy * 0.022);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    drawPlayer(ctx, w, t);
  }

  ctx.globalCompositeOperation = 'lighter';
  for (const p of fx.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  if (fx.hurtFlash > 0) {
    ctx.fillStyle = `rgba(255, 60, 80, ${fx.hurtFlash * 0.45})`;
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);
  }
  const vignette = ctx.createRadialGradient(
    ARENA_W / 2,
    ARENA_H / 2,
    ARENA_H * 0.45,
    ARENA_W / 2,
    ARENA_H / 2,
    ARENA_W * 0.62,
  );
  vignette.addColorStop(0, '#00000000');
  vignette.addColorStop(1, '#000000aa');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, ARENA_W, ARENA_H);

  if (w) drawHud(ctx, w, fx, best);
  if (input.touchActive) drawTouch(ctx, input);
}
