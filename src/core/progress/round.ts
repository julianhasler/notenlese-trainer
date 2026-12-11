/** A quiz round: a fixed number of questions, then a summary. */
export const ROUND_LENGTH = 10;

export type Round = { results: boolean[]; times: number[] };
export type Verdict = 'mastered' | 'good' | 'practice';

export const emptyRound = (): Round => ({ results: [], times: [] });

export function addAnswer(r: Round, correct: boolean, ms?: number): Round {
  return {
    results: [...r.results, correct],
    times: ms === undefined ? r.times : [...r.times, ms],
  };
}

export function roundStats(r: Round, length = ROUND_LENGTH) {
  const right = r.results.filter(Boolean).length;
  const answered = r.results.length;
  const avgMs = r.times.length ? r.times.reduce((a, b) => a + b, 0) / r.times.length : null;
  return {
    right,
    wrong: answered - right,
    answered,
    done: answered >= length,
    /** Share of the whole round answered correctly (progress quality). */
    quality: right / length,
    avgMs,
  };
}

/** 80 % matches the threshold of shouldRecommendNext. */
export function roundVerdict(r: Round, length = ROUND_LENGTH): Verdict {
  const q = roundStats(r, length).quality;
  return q >= 0.8 ? 'mastered' : q >= 0.5 ? 'good' : 'practice';
}
