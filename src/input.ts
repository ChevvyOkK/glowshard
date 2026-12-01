import { ARENA_H, ARENA_W } from './sim/constants';
import type { InputState, Player } from './sim/types';

export const STICK_RADIUS = 70;
export const DASH_BUTTON = { x: ARENA_W - 72, y: ARENA_H - 72, radius: 44 };

interface Stick {
  id: number;
  ox: number;
  oy: number;
  x: number;
  y: number;
}

const MOVE_KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

const DASH_KEYS = new Set(['Space', 'ShiftLeft', 'ShiftRight']);

/** Merges keyboard, mouse and touch into the single InputState the simulation understands. */
export class InputController {
  readonly keys = new Set<string>();
  moveStick: Stick | null = null;
  aimStick: Stick | null = null;
  touchActive = false;
  private mouse = { x: ARENA_W / 2, y: ARENA_H / 2, active: false };
  private mouseDash = false;
  private dashPointer: number | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.reset());

    canvas.style.touchAction = 'none';
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    canvas.addEventListener('pointerup', (e) => this.onUp(e));
    canvas.addEventListener('pointercancel', (e) => this.onUp(e));
  }

  reset(): void {
    this.keys.clear();
    this.moveStick = null;
    this.aimStick = null;
    this.dashPointer = null;
    this.mouseDash = false;
  }

  private toWorld(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * ARENA_W,
      y: ((e.clientY - rect.top) / rect.height) * ARENA_H,
    };
  }

  private onDown(e: PointerEvent): void {
    const p = this.toWorld(e);
    if (e.pointerType !== 'touch') {
      this.mouse = { ...p, active: true };
      if (e.button === 2) this.mouseDash = true;
      return;
    }
    this.touchActive = true;
    this.mouse.active = false;
    this.canvas.setPointerCapture(e.pointerId);
    if (Math.hypot(p.x - DASH_BUTTON.x, p.y - DASH_BUTTON.y) < DASH_BUTTON.radius * 1.3) {
      this.dashPointer = e.pointerId;
    } else if (p.x < ARENA_W / 2) {
      this.moveStick ??= { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y };
    } else {
      this.aimStick ??= { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y };
    }
  }

  private onMove(e: PointerEvent): void {
    const p = this.toWorld(e);
    if (e.pointerType !== 'touch') {
      this.mouse = { ...p, active: true };
      return;
    }
    for (const stick of [this.moveStick, this.aimStick]) {
      if (stick && stick.id === e.pointerId) {
        stick.x = p.x;
        stick.y = p.y;
      }
    }
  }

  private onUp(e: PointerEvent): void {
    if (e.pointerType !== 'touch') {
      if (e.button === 2) this.mouseDash = false;
      return;
    }
    if (this.moveStick?.id === e.pointerId) this.moveStick = null;
    if (this.aimStick?.id === e.pointerId) this.aimStick = null;
    if (this.dashPointer === e.pointerId) this.dashPointer = null;
  }

  private static vector(stick: Stick | null): { x: number; y: number } {
    if (!stick) return { x: 0, y: 0 };
    const dx = (stick.x - stick.ox) / STICK_RADIUS;
    const dy = (stick.y - stick.oy) / STICK_RADIUS;
    const len = Math.hypot(dx, dy);
    if (len < 0.15) return { x: 0, y: 0 };
    return len > 1 ? { x: dx / len, y: dy / len } : { x: dx, y: dy };
  }

  sample(player: Player): InputState {
    let moveX = 0;
    let moveY = 0;
    for (const key of this.keys) {
      const dir = MOVE_KEYS[key];
      if (dir) {
        moveX += dir[0];
        moveY += dir[1];
      }
    }
    const touchMove = InputController.vector(this.moveStick);
    moveX += touchMove.x;
    moveY += touchMove.y;

    const aim = InputController.vector(this.aimStick);
    const stickAim = aim.x !== 0 || aim.y !== 0;
    const hasAim = stickAim || (this.mouse.active && !this.touchActive);
    const dash =
      this.mouseDash || this.dashPointer !== null || [...this.keys].some((k) => DASH_KEYS.has(k));

    return {
      moveX,
      moveY,
      hasAim,
      aimX: stickAim ? player.x + aim.x * 200 : this.mouse.x,
      aimY: stickAim ? player.y + aim.y * 200 : this.mouse.y,
      dash,
    };
  }
}
