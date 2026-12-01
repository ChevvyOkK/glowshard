import { describe, expect, it } from 'vitest';
import {
  bestFor,
  emptyScores,
  loadScores,
  recordRun,
  saveScores,
  type KeyValueStore,
} from './storage';

function memoryStore(initial?: string): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set('glowshard.scores.v1', initial);
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
}

describe('scores storage', () => {
  it('round-trips through the store', () => {
    const store = memoryStore();
    const { scores } = recordRun(emptyScores(), 'free', '2026-01-01', { score: 120, wave: 3 });
    saveScores(store, scores);
    expect(loadScores(store)).toEqual(scores);
  });

  it('survives corrupted data and missing storage', () => {
    expect(loadScores(memoryStore('{not json'))).toEqual(emptyScores());
    expect(loadScores(memoryStore('{"free":{"score":"x"}}'))).toEqual(emptyScores());
    expect(loadScores(null)).toEqual(emptyScores());
  });

  it('does not throw when writing fails', () => {
    const broken: KeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(() => saveScores(broken, emptyScores())).not.toThrow();
  });

  it('keeps the better result only', () => {
    const first = recordRun(emptyScores(), 'free', 'd', { score: 100, wave: 2 });
    expect(first.isRecord).toBe(true);
    const worse = recordRun(first.scores, 'free', 'd', { score: 90, wave: 5 });
    expect(worse.isRecord).toBe(false);
    expect(worse.scores.free?.score).toBe(100);
    const better = recordRun(first.scores, 'free', 'd', { score: 150, wave: 3 });
    expect(better.isRecord).toBe(true);
    expect(better.scores.free).toEqual({ score: 150, wave: 3 });
  });

  it('does not call a zero score a record', () => {
    expect(recordRun(emptyScores(), 'free', 'd', { score: 0, wave: 1 }).isRecord).toBe(false);
  });

  it('scopes the daily record to its date', () => {
    const { scores } = recordRun(emptyScores(), 'daily', '2026-01-01', { score: 500, wave: 6 });
    expect(bestFor(scores, 'daily', '2026-01-01')?.score).toBe(500);
    expect(bestFor(scores, 'daily', '2026-01-02')).toBeNull();
    const next = recordRun(scores, 'daily', '2026-01-02', { score: 40, wave: 1 });
    expect(next.isRecord).toBe(true);
    expect(next.scores.daily?.date).toBe('2026-01-02');
  });
});
