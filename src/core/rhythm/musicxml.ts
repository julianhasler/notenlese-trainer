import { PPQ } from '../model/types';

/** One cursor position of the chosen voice, as collected from the score. */
export type ScoreEntry = {
  /** Timestamp in whole notes from the start of the piece (OSMD Fraction.RealValue). */
  wholeNotes: number;
  /** Measure index (0-based). */
  measure: number;
  isRest: boolean;
  /** Note is the continuation of a tie (no new attack). */
  tiedFromPrevious: boolean;
  /** Frequencies in Hz for playback (empty for rests). */
  freqs: number[];
  /** Length in whole notes. */
  lengthWholeNotes: number;
};

export type ScoreOnset = { tick: number; measure: number; freqs: number[]; durationTicks: number };

/** Whole-note timestamps → integer ticks (rounded; tuplets map to integers with PPQ 480). */
export function wholeNotesToTicks(w: number): number {
  return Math.round(w * 4 * PPQ);
}

/**
 * Target onsets of a voice: skip rests and tie continuations. Durations of tied notes
 * are merged into the attack for playback.
 */
export function scoreOnsets(
  entries: readonly ScoreEntry[],
  fromMeasure = 0,
  toMeasure = Infinity,
): ScoreOnset[] {
  const out: ScoreOnset[] = [];
  const sorted = [...entries].sort((a, b) => a.wholeNotes - b.wholeNotes);
  for (const e of sorted) {
    const dur = wholeNotesToTicks(e.lengthWholeNotes);
    if (e.isRest) continue;
    if (e.tiedFromPrevious) {
      const last = out[out.length - 1];
      if (last) last.durationTicks += dur;
      continue;
    }
    if (e.measure < fromMeasure || e.measure > toMeasure) continue;
    const tick = wholeNotesToTicks(e.wholeNotes);
    // chords: merge entries at the same tick
    const prev = out[out.length - 1];
    if (prev && prev.tick === tick) {
      prev.freqs = [...new Set([...prev.freqs, ...e.freqs])];
      continue;
    }
    out.push({ tick, measure: e.measure, freqs: e.freqs, durationTicks: dur });
  }
  if (out.length === 0) return out;
  // shift so the selected range starts at 0 (rests at the start of the range count)
  const inRange = sorted.filter((e) => e.measure >= fromMeasure && e.measure <= toMeasure);
  const base = wholeNotesToTicks(Math.min(...inRange.map((e) => e.wholeNotes)));
  return out.map((o) => ({ ...o, tick: o.tick - base }));
}
