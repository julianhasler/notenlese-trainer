import { createRng, weightedIndex, type Rng } from '../model/rng';

export type SrsEntry = { w: number; lastSeen: number };
export type SrsState = Record<string, SrsEntry>;
export type Outcome = 'correct' | 'correctSlow' | 'wrong' | 'helped';

export const INITIAL_WEIGHT = 2;

export function nextWeight(w: number, outcome: Outcome): number {
  switch (outcome) {
    case 'correct':
      return Math.max(0.5, w * 0.6);
    case 'correctSlow':
      return w * 0.9;
    case 'wrong':
      return Math.min(8, w * 1.8);
    case 'helped':
      return w;
  }
}

export function weightOf(state: SrsState, key: string): number {
  return state[key]?.w ?? INITIAL_WEIGHT;
}

/** Returns a new state with the outcome applied (pure). */
export function applyOutcome(
  state: SrsState,
  key: string,
  outcome: Outcome,
  now: number,
): SrsState {
  return { ...state, [key]: { w: nextWeight(weightOf(state, key), outcome), lastSeen: now } };
}

export function median(xs: readonly number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

/** "Slow" = more than 2 × the median of own response times at this level. */
export function classifyCorrect(responseMs: number, history: readonly number[]): Outcome {
  const med = median(history);
  return med !== null && history.length >= 3 && responseMs > 2 * med ? 'correctSlow' : 'correct';
}

/** Weighted random choice over keys; never the same key twice in a row (if alternatives exist). */
export function pickWeighted(
  keys: readonly string[],
  state: SrsState,
  previous?: string,
  rng: Rng = createRng(),
): string {
  const pool =
    keys.length > 1 && previous !== undefined ? keys.filter((k) => k !== previous) : keys;
  return pool[
    weightedIndex(
      rng,
      pool.map((k) => weightOf(state, k)),
    )
  ] as string;
}
