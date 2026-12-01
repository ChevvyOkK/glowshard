import './style.css';
import { AudioEngine } from './audio/audio';
import { InputController } from './input';
import { Fx } from './render/fx';
import { render } from './render/render';
import { ARENA_H, ARENA_W, DT } from './sim/constants';
import { dailyKey, dailySeed } from './sim/rng';
import { findUpgrade } from './sim/upgrades';
import { chooseUpgrade, createWorld, drainEvents, step, type World } from './sim/world';
import {
  bestFor,
  loadScores,
  recordRun,
  saveScores,
  type KeyValueStore,
  type Mode,
  type Scores,
} from './storage';

type State = 'menu' | 'playing' | 'paused' | 'upgrade' | 'over';

function safeStorage(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const store = safeStorage();
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
const screens = {
  menu: $('menu'),
  upgrade: $('upgrade'),
  over: $('over'),
  pause: $('pause'),
};

const input = new InputController(canvas);
const fx = new Fx();
const audio = new AudioEngine(store?.getItem('glowshard.muted') === '1');
let scores: Scores = loadScores(store);

let state: State = 'menu';
let mode: Mode = 'daily';
let world: World | null = null;
let accumulator = 0;
let last = performance.now();
let clock = 0;
let scale = 1;
let lastShare = '';

const today = (): string => dailyKey(new Date());

function show(which: keyof typeof screens | null): void {
  for (const [name, el] of Object.entries(screens)) el.classList.toggle('hidden', name !== which);
}

function resize(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const fit = Math.min(window.innerWidth / ARENA_W, window.innerHeight / ARENA_H);
  canvas.style.width = `${ARENA_W * fit}px`;
  canvas.style.height = `${ARENA_H * fit}px`;
  canvas.width = Math.round(ARENA_W * fit * dpr);
  canvas.height = Math.round(ARENA_H * fit * dpr);
  scale = canvas.width / ARENA_W;
}

function updateMenuInfo(): void {
  const daily = bestFor(scores, 'daily', today());
  const free = bestFor(scores, 'free', today());
  $('daily-info').textContent = `Сегодня ${today()}: у всех игроков один и тот же забег.`;
  $('best-info').textContent =
    `Рекорд дня: ${daily ? `${daily.score} (волна ${daily.wave})` : '—'}  |  ` +
    `Лучший свободный: ${free ? `${free.score} (волна ${free.wave})` : '—'}`;
}

function startRun(newMode: Mode): void {
  mode = newMode;
  const seed = mode === 'daily' ? dailySeed(new Date()) : (Math.random() * 2 ** 32) >>> 0;
  world = createWorld(seed);
  fx.reset();
  accumulator = 0;
  input.reset();
  state = 'playing';
  show(null);
  audio.unlock();
  consume();
}

function toMenu(): void {
  state = 'menu';
  world = null;
  fx.reset();
  updateMenuInfo();
  show('menu');
}

function consume(): void {
  if (!world) return;
  const events = drainEvents(world);
  fx.handle(events);
  audio.handle(events);
}

function showUpgrades(w: World): void {
  state = 'upgrade';
  const cards = $('cards');
  cards.replaceChildren();
  w.choices.forEach((id, index) => {
    const upgrade = findUpgrade(id);
    const card = document.createElement('button');
    card.className = 'card';
    const parts: [string, string][] = [
      ['key', `[${index + 1}]`],
      ['name', upgrade.name],
      ['desc', upgrade.description],
      ['stack', `Уровень: ${w.player.stacks[id] ?? 0} → ${(w.player.stacks[id] ?? 0) + 1}`],
    ];
    for (const [cls, content] of parts) {
      const line = document.createElement('span');
      line.className = cls;
      line.textContent = content;
      card.append(line);
    }
    card.addEventListener('click', () => pickUpgrade(index));
    cards.append(card);
  });
  show('upgrade');
  (cards.firstElementChild as HTMLElement | null)?.focus();
}

function pickUpgrade(index: number): void {
  if (!world || state !== 'upgrade' || !chooseUpgrade(world, index)) return;
  consume();
  accumulator = 0;
  state = 'playing';
  show(null);
}

function finishRun(w: World): void {
  state = 'over';
  const result = recordRun(scores, mode, today(), { score: w.score, wave: w.wave });
  scores = result.scores;
  saveScores(store, scores);
  $('over-stats').textContent = `Счёт ${w.score} · волна ${w.wave} · убито ${w.kills}`;
  $('over-record').textContent = result.isRecord ? 'Новый рекорд!' : '';
  lastShare = `Glowshard ${mode === 'daily' ? today() : '(свободный забег)'}: ${w.score} очков, волна ${w.wave}`;
  show('over');
  ($('retry') as HTMLElement).focus();
}

function togglePause(): void {
  if (state === 'playing') {
    state = 'paused';
    input.reset();
    show('pause');
  } else if (state === 'paused') {
    state = 'playing';
    last = performance.now();
    show(null);
  }
}

function setMuted(muted: boolean): void {
  audio.setMuted(muted);
  $('mute').classList.toggle('off', muted);
  try {
    store?.setItem('glowshard.muted', muted ? '1' : '0');
  } catch {
    // Not persisting the mute flag is harmless.
  }
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  clock += dt;

  if (state === 'playing' && world) {
    accumulator += dt;
    let steps = 0;
    while (accumulator >= DT && steps < 6) {
      step(world, input.sample(world.player));
      consume();
      accumulator -= DT;
      steps++;
      if (world.phase !== 'playing') break;
    }
    // After a long stall, drop the backlog instead of fast-forwarding through the game.
    if (steps === 6) accumulator = 0;
    if (world.phase === 'upgrade') showUpgrades(world);
    else if (world.phase === 'over') finishRun(world);
  }

  if (state !== 'paused') fx.update(dt);
  audio.music(state === 'playing', world?.wave ?? 1);
  const best = bestFor(scores, mode, today())?.score ?? 0;
  render(ctx, scale, world, fx, input, clock, best);
}

$('play-daily').addEventListener('click', () => startRun('daily'));
$('play-free').addEventListener('click', () => startRun('free'));
$('retry').addEventListener('click', () => startRun(mode));
$('to-menu').addEventListener('click', toMenu);
$('pause-menu').addEventListener('click', toMenu);
$('resume').addEventListener('click', togglePause);
$('mute').addEventListener('click', () => setMuted(!audio.muted));
$('share').addEventListener('click', () => {
  void navigator.clipboard?.writeText(lastShare).then(() => {
    $('share').textContent = 'Скопировано';
  });
});

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  audio.unlock();
  if (e.code === 'KeyM') setMuted(!audio.muted);
  if ((e.code === 'KeyP' || e.code === 'Escape') && (state === 'playing' || state === 'paused')) {
    togglePause();
  }
  if (state === 'upgrade' && /^(Digit|Numpad)[1-3]$/.test(e.code)) {
    pickUpgrade(Number(e.code.slice(-1)) - 1);
  }
});
window.addEventListener('pointerdown', () => audio.unlock());
window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'playing') togglePause();
});

$('mute').classList.toggle('off', audio.muted);
resize();
updateMenuInfo();
requestAnimationFrame(frame);
