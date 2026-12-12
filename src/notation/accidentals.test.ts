import { describe, expect, it } from 'vitest';
import { parsePitch } from '../core/model/pitch';
import type { ScoreEvent } from '../core/theory/quiz';
import { accidentalsFor } from './accidentals';

const n = (...names: string[]): ScoreEvent => ({ kind: 'note', pitches: names.map(parsePitch), duration: 240 });
const D_MAJOR = { tonic: { step: 'D', alter: 0 }, mode: 'major' } as const;

describe('accidentalsFor', () => {
  it('in D major: F# needs none, F needs a natural, F# again needs a sharp', () => {
    expect(accidentalsFor([n('F#4'), n('F4'), n('F#4')], D_MAJOR)).toEqual([[null], ['n'], ['#']]);
  });

  it('without key: accidental shown once per bar, cancelled with natural', () => {
    expect(accidentalsFor([n('Bb4'), n('Bb4'), n('B4')])).toEqual([['b'], [null], ['n']]);
  });

  it('tracks octaves separately and handles chords and rests', () => {
    const rest: ScoreEvent = { kind: 'rest', duration: 240 };
    expect(accidentalsFor([n('C#4', 'C#5'), rest, n('C#4', 'C5')])).toEqual([['#', '#'], [], [null, 'n']]);
  });

  it('prints no sign on a note tied over the barline', () => {
    const tied: ScoreEvent = { kind: 'note', pitches: [parsePitch('F#4')], duration: 240, tiedFromPrevious: true };
    expect(accidentalsFor([tied, n('F#4'), n('F4')])).toEqual([[null], [null], ['n']]);
  });
});
