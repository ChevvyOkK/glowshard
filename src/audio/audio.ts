import type { GameEvent } from '../sim/types';

type Wave = OscillatorType;

/** Bass line in A minor pentatonic (semitones above A1), one note per step. */
const BASS = [0, 0, 7, 0, 5, 0, 7, 3];

/** Everything is synthesized at runtime, so the game ships without audio files. */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastPlayed = new Map<string, number>();
  private nextStep = 0;
  private step = 0;
  muted: boolean;

  constructor(muted: boolean) {
    this.muted = muted;
  }

  /** Browsers only allow audio after a user gesture, so the context is created lazily. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      const length = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx)
      this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.02);
  }

  private throttled(name: string, minGap: number): boolean {
    if (!this.ctx) return true;
    const now = this.ctx.currentTime;
    if (now - (this.lastPlayed.get(name) ?? -1) < minGap) return true;
    this.lastPlayed.set(name, now);
    return false;
  }

  private tone(from: number, to: number, dur: number, type: Wave, vol: number, delay = 0): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, freq: number): void {
    if (!this.ctx || !this.master || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    src.buffer = this.noiseBuffer;
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  handle(events: GameEvent[]): void {
    if (!this.ctx || this.muted) return;
    for (const e of events) {
      switch (e.type) {
        case 'shoot':
          if (!this.throttled('shoot', 0.07)) this.tone(780, 260, 0.07, 'square', 0.05);
          break;
        case 'hit':
          if (!this.throttled('hit', 0.04)) this.noise(0.05, 0.12, 2400);
          break;
        case 'kill':
          if (!this.throttled('kill', 0.03)) {
            this.tone(420, 70, 0.18, 'sawtooth', 0.1);
            this.noise(0.12, 0.1, 900);
          }
          break;
        case 'hurt':
          this.tone(150, 40, 0.3, 'sawtooth', 0.22);
          this.noise(0.2, 0.2, 400);
          break;
        case 'dash':
          this.noise(0.18, 0.18, 1400);
          break;
        case 'blast':
          this.tone(200, 50, 0.3, 'triangle', 0.25);
          break;
        case 'pickup':
          this.tone(660, 990, 0.12, 'sine', 0.14);
          break;
        case 'wave':
          [0, 4, 7, 12].forEach((n, i) =>
            this.tone(330 * 2 ** (n / 12), 330 * 2 ** (n / 12), 0.16, 'triangle', 0.1, i * 0.07),
          );
          if (e.boss) this.tone(70, 35, 1.2, 'sawtooth', 0.25);
          break;
        case 'clear':
          [0, 7, 12, 16].forEach((n, i) =>
            this.tone(440 * 2 ** (n / 12), 440 * 2 ** (n / 12), 0.2, 'sine', 0.13, i * 0.09),
          );
          break;
        case 'upgrade':
          this.tone(500, 1000, 0.15, 'square', 0.08);
          break;
        case 'over':
          this.tone(300, 40, 1.1, 'sawtooth', 0.25);
          break;
      }
    }
  }

  /** Schedules the looping bass slightly ahead of time; tempo rises with the wave. */
  music(active: boolean, wave: number): void {
    if (!this.ctx || this.muted || !active) return;
    const stepLen = Math.max(0.16, 0.26 - wave * 0.008);
    while (this.nextStep < this.ctx.currentTime + 0.25) {
      if (this.nextStep < this.ctx.currentTime) this.nextStep = this.ctx.currentTime;
      const semitone = BASS[this.step % BASS.length];
      this.tone(
        55 * 2 ** (semitone / 12),
        55 * 2 ** (semitone / 12) * 0.98,
        stepLen * 0.9,
        'triangle',
        0.09,
        this.nextStep - this.ctx.currentTime,
      );
      this.nextStep += stepLen;
      this.step++;
    }
  }
}
