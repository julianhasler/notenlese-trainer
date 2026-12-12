import { describe, expect, it } from 'vitest';
import { createRng } from '../model/rng';
import { DUR } from '../model/types';
import { keyFifths, relativeKey, keyName } from './keys';
import { KEY_LEVELS } from './keyQuestions';
import {
  isCorrect,
  scoreToAudio,
  validateQuestion,
  withDistractors,
  type Question,
  type ScoreSpec,
} from './quiz';

const opts = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' },
  { id: 'c', label: 'C' },
];
const base: Question = {
  srsKey: 'x',
  prompt: 'p',
  display: 'show',
  answer: { kind: 'choice', options: opts, correct: 'a' },
  solution: 's',
};
const note = (index: number) => ({ measure: 0, staff: 'treble' as const, index });
const noteScore: ScoreSpec = {
  staves: 'treble',
  measures: [{ treble: [{ kind: 'note', pitches: [{ step: 'C', alter: 0, octave: 4 }], duration: DUR.quarter }] }],
};

describe('isCorrect', () => {
  it('choice', () => {
    expect(isCorrect(base, { kind: 'choice', id: 'a' })).toBe(true);
    expect(isCorrect(base, { kind: 'choice', id: 'b' })).toBe(false);
  });
  it('multi is an exact, order-insensitive set', () => {
    const q: Question = { ...base, answer: { kind: 'multi', options: opts, correct: ['a', 'b'] } };
    expect(isCorrect(q, { kind: 'multi', ids: ['b', 'a'] })).toBe(true);
    expect(isCorrect(q, { kind: 'multi', ids: ['a'] })).toBe(false);
    expect(isCorrect(q, { kind: 'multi', ids: ['a', 'b', 'c'] })).toBe(false);
  });
  it('note needs the follow-up when present', () => {
    const plain: Question = { ...base, answer: { kind: 'note', correct: note(0) } };
    expect(isCorrect(plain, { kind: 'note', ref: note(0) })).toBe(true);
    expect(isCorrect(plain, { kind: 'note', ref: note(1) })).toBe(false);
    const fu: Question = {
      ...base,
      answer: { kind: 'note', correct: note(0), followUp: { options: opts, correct: 'b' } },
    };
    expect(isCorrect(fu, { kind: 'note', ref: note(0), followUp: 'b' })).toBe(true);
    expect(isCorrect(fu, { kind: 'note', ref: note(0), followUp: 'a' })).toBe(false);
    expect(isCorrect(fu, { kind: 'note', ref: note(0) })).toBe(false);
  });
});

describe('validateQuestion', () => {
  it('accepts a good question', () => expect(validateQuestion(base)).toEqual([]));
  it('rejects duplicate labels', () => {
    const q: Question = {
      ...base,
      answer: { kind: 'choice', options: [opts[0]!, { id: 'z', label: 'A' }], correct: 'a' },
    };
    expect(validateQuestion(q)).not.toEqual([]);
  });
  it('rejects a missing note ref, accepts an existing one', () => {
    const q: Question = { ...base, score: noteScore, answer: { kind: 'note', correct: note(3) } };
    expect(validateQuestion(q)).not.toEqual([]);
    expect(validateQuestion({ ...q, answer: { kind: 'note', correct: note(0) } })).toEqual([]);
  });
  it('rejects flash without flashMs and hidden without audio', () => {
    expect(validateQuestion({ ...base, display: 'flash' })).not.toEqual([]);
    expect(validateQuestion({ ...base, display: 'flash', flashMs: 500 })).toEqual([]);
    expect(validateQuestion({ ...base, display: 'hidden' })).not.toEqual([]);
    const audio = { bpm: 100, notes: [] };
    expect(validateQuestion({ ...base, display: 'hidden', audio })).not.toEqual([]);
    expect(validateQuestion({ ...base, display: 'hidden', audio, score: noteScore })).toEqual([]);
  });
  it('rejects double accidentals', () => {
    const q = { ...base, audio: { bpm: 100, notes: [{ tick: 0, pitches: [{ step: 'C', alter: 2, octave: 4 }], durationTicks: 480 }] } };
    expect(validateQuestion(q as unknown as Question)).not.toEqual([]);
  });
});

describe('helpers', () => {
  it('scoreToAudio places quarters at 0 and 480', () => {
    const p = { step: 'C' as const, alter: 0 as const, octave: 4 };
    const ev = { kind: 'note' as const, pitches: [p], duration: DUR.quarter };
    const a = scoreToAudio({ staves: 'treble', measures: [{ treble: [ev, ev] }] }, 90);
    expect(a.notes.map((n) => n.tick)).toEqual([0, 480]);
    expect(a.bpm).toBe(90);
  });
  it('withDistractors is unique and includes the correct option', () => {
    const r = withDistractors(createRng(1), opts[0]!, [...opts, { id: 'd', label: 'A' }], 5);
    expect(r.map((o) => o.id).sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('KEY_LEVELS', () => {
  it('has seven levels numbered 1-7', () => expect(KEY_LEVELS.map((l) => l.level)).toEqual([1, 2, 3, 4, 5, 6, 7]));
  for (const lv of KEY_LEVELS) {
    it(`level ${lv.level} generates valid questions`, () => {
      const rng = createRng(1);
      for (let i = 0; i < 500; i++) {
        const q = lv.generate(rng, {}, 'de');
        expect(validateQuestion(q), q.prompt).toEqual([]);
        expect(q.answer.kind).toBe(lv.level === 4 ? 'multi' : 'choice');
      }
    });
  }
  it('level 1 only uses keys with at most 3 accidentals', () => {
    const rng = createRng(1);
    for (let i = 0; i < 500; i++) {
      const q = KEY_LEVELS[0]!.generate(rng, {}, 'de');
      expect(Math.abs(keyFifths(q.score!.key!))).toBeLessThanOrEqual(3);
      expect(q.score!.measures[0]!.treble).toEqual([]);
    }
  });
  it('level 3 offers the minor key and its relative major', () => {
    const rng = createRng(1);
    for (let i = 0; i < 500; i++) {
      const q = KEY_LEVELS[2]!.generate(rng, {}, 'de');
      if (q.answer.kind !== 'choice') throw new Error('choice expected');
      const labels = q.answer.options.map((o) => o.label);
      const minor = q.score!.key!;
      const correct = q.answer.options.find((o) => o.id === (q.answer as { correct: string }).correct)!;
      expect(correct.label).toBe(keyName(minor));
      expect(labels).toContain(keyName(relativeKey(minor)));
      expect(q.answer.options).toHaveLength(4);
    }
  });
  it('level 4 handles keys without accidentals', () => {
    const rng = createRng(2);
    let seenNone = false;
    for (let i = 0; i < 500; i++) {
      const q = KEY_LEVELS[3]!.generate(rng, {}, 'de');
      if (q.answer.kind !== 'multi') throw new Error('multi expected');
      expect(q.answer.options).toHaveLength(8);
      if (q.answer.correct.includes('none')) {
        seenNone = true;
        expect(q.answer.correct).toEqual(['none']);
      }
    }
    expect(seenNone).toBe(true);
    const q = KEY_LEVELS[3]!.generate(createRng(5), { 'keyacc:0:major': 1e9 }, 'de');
    expect(q.solution).toBe('In C-Dur hat kein Ton ein Vorzeichen.');
    const a = KEY_LEVELS[3]!.generate(createRng(5), { 'keyacc:3:major': 1e9 }, 'de');
    expect(a.solution).toBe('In A-Dur sind Fis, Cis und Gis erhöht.');
    const es = KEY_LEVELS[3]!.generate(createRng(5), { 'keyacc:-3:major': 1e9 }, 'de');
    expect(es.solution).toBe('In Es-Dur sind B, Es und As erniedrigt.');
  });
  it('level 7 is hidden with 8 audio notes', () => {
    const rng = createRng(1);
    for (let i = 0; i < 100; i++) {
      const q = KEY_LEVELS[6]!.generate(rng, {}, 'de');
      expect(q.display).toBe('hidden');
      expect(q.audio!.notes).toHaveLength(8);
      expect(q.score).toBeDefined();
    }
  });
});
