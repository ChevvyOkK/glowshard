export type Mode = 'daily' | 'free';

export interface BestRecord {
  score: number;
  wave: number;
}

export interface Scores {
  free: BestRecord | null;
  /** Only the current day matters; yesterday's daily record is not comparable. */
  daily: (BestRecord & { date: string }) | null;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const KEY = 'glowshard.scores.v1';

const isRecord = (v: unknown): v is BestRecord =>
  typeof v === 'object' &&
  v !== null &&
  Number.isFinite((v as BestRecord).score) &&
  Number.isFinite((v as BestRecord).wave);

export function emptyScores(): Scores {
  return { free: null, daily: null };
}

/** Tolerates missing storage, corrupted JSON and hand-edited values. */
export function loadScores(store: KeyValueStore | null): Scores {
  try {
    const raw = store?.getItem(KEY);
    if (!raw) return emptyScores();
    const parsed = JSON.parse(raw) as Partial<Scores>;
    const daily = parsed.daily;
    return {
      free: isRecord(parsed.free) ? parsed.free : null,
      daily: isRecord(daily) && typeof daily.date === 'string' ? daily : null,
    };
  } catch {
    return emptyScores();
  }
}

export function saveScores(store: KeyValueStore | null, scores: Scores): void {
  try {
    store?.setItem(KEY, JSON.stringify(scores));
  } catch {
    // Private mode or a full quota: losing a high score must never break the game.
  }
}

export function bestFor(scores: Scores, mode: Mode, date: string): BestRecord | null {
  if (mode === 'free') return scores.free;
  return scores.daily && scores.daily.date === date ? scores.daily : null;
}

export function recordRun(
  scores: Scores,
  mode: Mode,
  date: string,
  result: BestRecord,
): { scores: Scores; isRecord: boolean } {
  const current = bestFor(scores, mode, date);
  if (current && current.score >= result.score) return { scores, isRecord: false };
  const next: Scores =
    mode === 'free' ? { ...scores, free: result } : { ...scores, daily: { ...result, date } };
  return { scores: next, isRecord: result.score > 0 };
}
