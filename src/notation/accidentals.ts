import type { Alter } from '../core/model/types';
import { alterInKey, type Key } from '../core/theory/keys';
import type { ScoreEvent } from '../core/theory/quiz';

export type AccidentalSign = '#' | 'b' | 'n';
const SIGN: Record<Alter, AccidentalSign> = { 1: '#', [-1]: 'b', 0: 'n' };

/**
 * Accidentals to print for one bar of one staff: only where a note differs from the key
 * signature or from an earlier note on the same step+octave in this bar. Rests get [].
 * Tied continuations print no sign but still set the state for the rest of the bar.
 */
export function accidentalsFor(events: ScoreEvent[], key?: Key): (AccidentalSign | null)[][] {
  const current = new Map<string, Alter>();
  return events.map((e) =>
    e.kind === 'rest'
      ? []
      : e.pitches.map((p) => {
          const id = `${p.step}${p.octave}`;
          const prev = current.get(id) ?? (key ? alterInKey(p.step, key) : 0);
          current.set(id, p.alter);
          // a note tied over the barline keeps its pitch without repeating the sign
          return prev === p.alter || e.tiedFromPrevious ? null : SIGN[p.alter];
        }),
  );
}
