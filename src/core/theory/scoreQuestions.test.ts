import { describe, expect, it } from 'vitest';
import { createRng } from '../model/rng';
import type { Alter, Pitch, Step } from '../model/types';
import { validateQuestion, type Question } from './quiz';
import { buildPieceQuestions, type PieceFacts, type ScoreSlice } from './scoreQuestions';

const p = (s: string): Pitch => ({
  step: s[0] as Step,
  alter: (s.includes('#') ? 1 : s.includes('b') ? -1 : 0) as Alter,
  octave: Number(s[s.length - 1]),
});
const slice = (step: number, ...notes: string[]): ScoreSlice => ({
  step,
  measure: Math.floor(step / 2),
  pitches: notes.map(p),
});
const facts = (f: Partial<PieceFacts>): PieceFacts => ({
  fifths: null,
  mode: null,
  finalBass: null,
  time: null,
  slices: [],
  ...f,
});
const correctLabel = (q: Question): string => {
  const a = q.answer;
  if (a.kind !== 'choice') throw new Error('choice expected');
  return a.options.find((o) => o.id === a.correct)!.label;
};
const prompts = {
  key: 'Welche Tonart hat das Stück?',
  time: 'Welche Taktart hat das Stück?',
  chord: 'Welcher Akkord erklingt hier?',
};
const of = (qs: Question[], prompt: string) => qs.filter((q) => q.prompt === prompt);

describe('buildPieceQuestions', () => {
  it('key: major by default, minor when the final bass is the relative minor tonic', () => {
    const d = buildPieceQuestions(
      facts({ fifths: 2, finalBass: { step: 'D', alter: 0 } }),
      createRng(1), 'de',
    );
    expect(of(d, prompts.key).map(correctLabel)).toEqual(['D-Dur']);
    const h = buildPieceQuestions(
      facts({ fifths: 2, finalBass: { step: 'B', alter: 0 } }),
      createRng(1), 'de',
    );
    expect(of(h, prompts.key).map(correctLabel)).toEqual(['h-Moll']);
  });

  it('key: no question when the final bass fits neither tonic and the file gives no mode', () => {
    const qs = buildPieceQuestions(
      facts({ fifths: 2, finalBass: { step: 'A', alter: 0 } }),
      createRng(1), 'de',
    );
    expect(of(qs, prompts.key)).toEqual([]);
  });

  it('key: mode from the file wins', () => {
    const qs = buildPieceQuestions(
      facts({ fifths: 0, mode: 'minor', finalBass: { step: 'C', alter: 0 } }),
      createRng(1), 'de',
    );
    expect(of(qs, prompts.key).map(correctLabel)).toEqual(['a-Moll']);
  });

  it('no key question without a key signature', () => {
    const qs = buildPieceQuestions(facts({ time: { beats: 3, beatUnit: 4 } }), createRng(1), 'de');
    expect(of(qs, prompts.key)).toEqual([]);
    expect(of(qs, prompts.time).map(correctLabel)).toEqual(['3/4']);
  });

  it('chord questions only where identifyChord recognises a chord', () => {
    const qs = buildPieceQuestions(
      facts({ slices: [slice(0, 'C4', 'E4', 'G4'), slice(1, 'C4', 'D4')] }),
      createRng(1), 'de',
    );
    expect(qs.map(correctLabel)).toEqual(['C-Dur']);
    expect(qs[0]!.cursorStep).toBe(0);
  });

  it('caps at max, spreads chords, never repeats an answer back to back', () => {
    const chords = [
      ['C4', 'E4', 'G4'],
      ['C4', 'E4', 'G4'],
      ['F3', 'A3', 'C4'],
      ['G3', 'B3', 'D4', 'F4'],
      ['A3', 'C4', 'E4'],
    ];
    const slices = Array.from({ length: 40 }, (_, i) => slice(i, ...chords[i % chords.length]!));
    for (let seed = 0; seed < 20; seed++) {
      const qs = buildPieceQuestions(
        facts({
          fifths: 0,
          finalBass: { step: 'C', alter: 0 },
          time: { beats: 4, beatUnit: 4 },
          slices,
        }),
        createRng(seed),
        'de',
      );
      expect(qs.length).toBe(10);
      expect(of(qs, prompts.key)).toHaveLength(1);
      expect(of(qs, prompts.time)).toHaveLength(1);
      const ch = of(qs, prompts.chord);
      const steps = ch.map((q) => (q as { cursorStep?: number }).cursorStep!);
      expect(steps[steps.length - 1]! - steps[0]!).toBeGreaterThan(20);
      ch.map(correctLabel).forEach((l, i, a) => i > 0 && expect(l).not.toBe(a[i - 1]));
      for (const q of qs) {
        expect(validateQuestion(q)).toEqual([]);
        expect(q.answer.kind === 'choice' && q.answer.options).toHaveLength(4);
      }
    }
  });

  it('nothing to ask gives an empty list', () => {
    expect(buildPieceQuestions(facts({}), createRng(1), 'de')).toEqual([]);
  });
});
