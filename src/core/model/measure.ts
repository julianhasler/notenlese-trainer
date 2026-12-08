import { PPQ, type Exercise, type Measure, type TimeSignature } from './types';

export function measureTicks(ts: TimeSignature): number {
  return ts.beats * (4 / ts.beatUnit) * PPQ;
}

export function sumTicks(m: Measure): number {
  return m.events.reduce((s, e) => s + e.duration, 0);
}

/** Invariant: every measure fills exactly its time signature. */
export function checkMeasureInvariant(ex: Exercise): boolean {
  const target = measureTicks(ex.timeSignature);
  return ex.measures.every(
    (m) => sumTicks(m) === target && m.events.every((e) => Number.isInteger(e.duration)),
  );
}
