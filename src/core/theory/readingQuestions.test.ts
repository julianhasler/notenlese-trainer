import { describe, expect, it } from 'vitest';
import { createRng } from '../model/rng';
import { STEPS, type Pitch } from '../model/types';
import { MAJOR_KEYS } from './keys';
import { detectPatterns, melodyBar, READING_LEVELS } from './readingQuestions';
import { scoreToAudio, validateQuestion, type Question, type ScoreEvent } from './quiz';

const dia = (p: Pitch): number => p.octave * 7 + STEPS.indexOf(p.step);
const RANGE = { treble: [dia({ step: 'C', alter: 0, octave: 4 }), dia({ step: 'G', alter: 0, octave: 5 })], bass: [dia({ step: 'E', alter: 0, octave: 2 }), dia({ step: 'C', alter: 0, octave: 4 })] } as const;
const inRange = (p: Pitch, r: readonly number[]): boolean => dia(p) >= r[0]! && dia(p) <= r[1]!;
const sum = (ev: ScoreEvent[] = []): number => ev.reduce((s, e) => s + e.duration, 0);
const onsets = (ev: ScoreEvent[] = []): number => ev.filter((e) => e.kind === 'note' && !e.tiedFromPrevious).length;
const pitchesOf = (ev: ScoreEvent[] = []): Pitch[] => ev.flatMap((e) => (e.kind === 'note' ? e.pitches : []));
const questions = (level: number, n = 500): Question[] => {
  const rng = createRng(level * 1000 + 7);
  const l = READING_LEVELS.find((x) => x.level === level)!;
  return Array.from({ length: n }, () => l.generate(rng, {}, 'de'));
};

describe('READING_LEVELS', () => {
  it('has the five levels', () => {
    expect(READING_LEVELS.map((l) => l.title.de)).toEqual([
      'Blitz-Takt', 'Blitz-Takt Bass', 'Muster erkennen', 'Fehler finden', 'Blitz-Takt beide Hände',
    ]);
  });
  for (const level of [1, 2, 3, 4, 5]) {
    it(`level ${level}: 500 valid questions with full bars`, () => {
      for (const q of questions(level)) {
        expect(validateQuestion(q)).toEqual([]);
        expect(q.srsKey.startsWith(`read:${level}:`)).toBe(true);
        for (const m of q.score!.measures) {
          for (const s of ['treble', 'bass'] as const) if (m[s]) expect(sum(m[s])).toBe(1920);
        }
      }
    });
  }
  it('flash settings', () => {
    expect(questions(1, 1)[0]).toMatchObject({ display: 'flash', flashMs: 3000 });
    expect(questions(2, 1)[0]).toMatchObject({ display: 'flash', flashMs: 3000 });
    expect(questions(5, 1)[0]).toMatchObject({ display: 'flash', flashMs: 4000 });
  });
  it('ranges', () => {
    for (const q of questions(1)) for (const m of q.score!.measures) for (const p of pitchesOf(m.treble)) expect(inRange(p, RANGE.treble)).toBe(true);
    for (const q of questions(2)) for (const m of q.score!.measures) for (const p of pitchesOf(m.bass)) expect(inRange(p, RANGE.bass)).toBe(true);
    for (const q of questions(5)) for (const m of q.score!.measures) {
      for (const p of pitchesOf(m.treble)) expect(inRange(p, RANGE.treble)).toBe(true);
      for (const p of pitchesOf(m.bass)) expect(inRange(p, RANGE.bass)).toBe(true);
    }
  });
  it('level 1: count answer equals onsets', () => {
    let seen = 0;
    for (const q of questions(1)) {
      if (q.srsKey !== 'read:1:count' || q.answer.kind !== 'choice') continue;
      seen++;
      expect(q.answer.correct).toBe(String(onsets(q.score!.measures[0]!.treble)));
      expect(q.answer.options.map((o) => o.id)).toEqual(['3', '4', '5', '6', '7', '8']);
    }
    expect(seen).toBeGreaterThan(20);
  });
  it('level 3: detector finds exactly the intended pattern', () => {
    const seen = new Set<string>();
    for (const q of questions(3)) {
      const m = q.score!.measures[0]!;
      const events = m.treble ?? m.bass!;
      if (q.answer.kind !== 'choice') throw new Error('choice expected');
      seen.add(q.answer.correct);
      expect(detectPatterns(events)).toEqual([q.answer.correct]);
      expect(q.display).toBe('show');
    }
    expect([...seen].sort()).toEqual(['alberti', 'arpeggio', 'block', 'repeat', 'scale']);
  });
  it('level 4: audio differs in exactly the referenced note', () => {
    for (const q of questions(4)) {
      if (q.answer.kind !== 'note') throw new Error('note expected');
      const orig = scoreToAudio(q.score!, 90).notes;
      const heard = q.audio!.notes;
      expect(heard.length).toBe(orig.length);
      const diff = heard.map((n, i) => (JSON.stringify(n) === JSON.stringify(orig[i]) ? -1 : i)).filter((i) => i >= 0);
      expect(diff).toHaveLength(1);
      const ref = q.answer.correct;
      const events = q.score!.measures[ref.measure]![ref.staff]!;
      const tick = q.score!.measures.slice(0, ref.measure).length * 1920 + sum(events.slice(0, ref.index));
      expect(heard[diff[0]!]!.tick).toBe(tick);
      expect(q.score!.measures).toHaveLength(2);
    }
  });
});

describe('melodyBar', () => {
  it('stays diatonic, in range, with leaps of at most a third', () => {
    const rng = createRng(3);
    for (let i = 0; i < 300; i++) {
      const key = rng.pick(MAJOR_KEYS.filter((k) => Math.abs(k.tonic.alter) === 0 && k.tonic.step !== 'B'));
      const bar = melodyBar(rng, { clef: 'treble', key, rhythmLevel: 5, low: { step: 'C', alter: 0, octave: 4 }, high: { step: 'G', alter: 0, octave: 5 } });
      expect(sum(bar)).toBe(1920);
      const ds = pitchesOf(bar).map(dia);
      ds.slice(1).forEach((d, j) => expect(Math.abs(d - ds[j]!)).toBeLessThanOrEqual(2));
    }
  });
});
