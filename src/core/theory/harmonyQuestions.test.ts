import { describe, expect, it } from 'vitest';
import { createRng } from '../model/rng';
import { midiNumber } from '../model/pitch';
import { STEPS, type Pitch } from '../model/types';
import { chordName } from '../chord/chord';
import { diatonicSevenths, diatonicTriads, identifyChord, isChordTone, realizeFigures, type Figures } from './harmony';
import { HARMONY_LEVELS } from './harmonyQuestions';
import { alterInKey, keyFifths } from './keys';
import { spellChord } from '../chord/chord';
import { validateQuestion, type Question, type ScoreEvent } from './quiz';

const dia = (p: Pitch): number => p.octave * 7 + STEPS.indexOf(p.step);
const sum = (ev: ScoreEvent[] = []): number => ev.reduce((s, e) => s + e.duration, 0);
const pitchesOf = (ev: ScoreEvent[] = []): Pitch[] => ev.flatMap((e) => (e.kind === 'note' ? e.pitches : []));
const notes = (ev: ScoreEvent[] = []) => ev.filter((e) => e.kind === 'note');
const questions = (level: number, n = 500): Question[] => {
  const rng = createRng(level * 1000 + 11);
  const l = HARMONY_LEVELS.find((x) => x.level === level)!;
  return Array.from({ length: n }, () => l.generate(rng, {}, 'de'));
};
const inBass = (p: Pitch) => midiNumber(p) >= 40 && midiNumber(p) <= 60;
const inTreble = (p: Pitch) => midiNumber(p) >= 60 && midiNumber(p) <= 79;

describe('HARMONY_LEVELS', () => {
  it('has the seven levels', () => {
    expect(HARMONY_LEVELS.map((l) => l.title.de)).toEqual([
      'Stufen in Dur', 'Stufen in Moll', 'Septakkorde als Stufen', 'Kadenzen', 'Kadenzen hören', 'Generalbass', 'Harmoniefremde Töne',
    ]);
    expect(HARMONY_LEVELS.map((l) => l.level)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  for (const level of [1, 2, 3, 4, 5, 6, 7]) {
    it(`level ${level}: 500 valid questions, full bars, keys and ranges`, () => {
      for (const q of questions(level)) {
        expect(validateQuestion(q)).toEqual([]);
        const key = q.score!.key!;
        expect(Math.abs(keyFifths(key))).toBeLessThanOrEqual(key.mode === 'major' ? 4 : 3);
        for (const m of q.score!.measures) {
          for (const s of ['treble', 'bass'] as const) if (m[s]) expect(sum(m[s])).toBe(1920);
          for (const p of pitchesOf(m.bass)) expect(inBass(p)).toBe(true);
          for (const p of pitchesOf(m.treble)) expect(inTreble(p)).toBe(true);
        }
      }
    });
  }

  for (const level of [1, 2, 3]) {
    it(`level ${level}: correct numeral matches the written chord`, () => {
      for (const q of questions(level)) {
        const key = q.score!.key!;
        expect(key.mode).toBe(level === 2 ? 'minor' : 'major');
        const m = q.score!.measures[0]!;
        const bass = pitchesOf(m.bass);
        expect(bass).toHaveLength(1);
        const id = identifyChord([...bass, ...pitchesOf(m.treble)])!;
        const chords = level === 3 ? diatonicSevenths(key) : diatonicTriads(key);
        const chord = chords.find((c) => c.root.step === id.root.step && c.root.alter === id.root.alter)!;
        expect(id.quality).toBe(chord.quality);
        expect(q.answer).toMatchObject({ kind: 'choice', correct: chord.numeral });
        if (q.answer.kind === 'choice') expect(q.answer.options.map((o) => o.label)).toEqual(chords.map((c) => c.numeral));
        expect(q.srsKey).toBe(`numeral:${key.mode}:${chord.numeral}`);
        expect(q.prompt).toMatch(/^Welche Stufe in .+\?$/);
      }
    });
  }

  for (const level of [4, 5]) {
    it(`level ${level}: last two chords form the cadence`, () => {
      const seen = new Set<string>();
      for (const q of questions(level)) {
        const key = q.score!.key!;
        const triads = diatonicTriads(key);
        const chords: Pitch[][] = [];
        for (const m of q.score!.measures) {
          const b = notes(m.bass);
          const t = notes(m.treble);
          expect(b.length).toBe(t.length);
          b.forEach((e, i) => chords.push([...e.pitches, ...t[i]!.pitches]));
        }
        expect(chords.length).toBeGreaterThanOrEqual(3);
        expect(chords.length).toBeLessThanOrEqual(4);
        const degrees = chords.map((c) => {
          const id = identifyChord(c)!;
          return triads.findIndex((t) => t.root.step === id.root.step && t.root.alter === id.root.alter);
        });
        const [a, b] = degrees.slice(-2);
        if (q.answer.kind !== 'choice') throw new Error('choice expected');
        const type = q.answer.correct;
        seen.add(type);
        expect(q.srsKey).toBe(`cadence:${type}`);
        if (type === 'authentic') expect([a, b]).toEqual([4, 0]);
        if (type === 'plagal') expect([a, b]).toEqual([3, 0]);
        if (type === 'half') expect(b).toBe(4);
        if (type === 'deceptive') expect([a, b]).toEqual([4, 5]);
        for (const d of degrees.slice(0, -2)) expect([0, 3, 1, 5]).toContain(d);
        expect(q.answer.options.map((o) => o.label).sort()).toEqual(['Ganzschluss', 'Halbschluss', 'Plagalschluss', 'Trugschluss']);
        expect(q.display).toBe(level === 5 ? 'hidden' : 'show');
        if (level === 5) {
          expect(q.audio!.notes.length).toBeGreaterThan(0);
          expect(degrees[0]).toBe(0); // hidden progressions start on the tonic
        }
      }
      expect(seen.size).toBe(4);
    });
  }

  it('level 6: bass with figures, correct chord name among 4', () => {
    for (const q of questions(6)) {
      expect(q.score!.staves).toBe('bass');
      const e = q.score!.measures[0]!.bass![0]!;
      expect(e).toMatchObject({ kind: 'note', duration: 1920 });
      if (q.answer.kind !== 'choice' || e.kind !== 'note') throw new Error('choice expected');
      expect(q.answer.options).toHaveLength(4);
      const fig = q.srsKey.replace('figures:', '');
      expect(e.annotation ?? '').toBe(fig);
      expect(q.answer.correct).toBe(chordName(realizeFigures(q.score!.key!, e.pitches[0]!, fig as Figures)));
    }
  });

  it('level 6: in minor a bare bass or figure means the diatonic chord, raised tone only in the bass', () => {
    let minor = 0;
    for (const q of questions(6)) {
      const key = q.score!.key!;
      if (key.mode !== 'minor' || q.answer.kind !== 'choice') continue;
      minor++;
      const bass = (q.score!.measures[0]!.bass![0] as { pitches: Pitch[] }).pitches[0]!;
      const chord = [...diatonicTriads(key), ...diatonicSevenths(key)].find((c) => chordName(c) === q.answer.correct)!;
      expect(chord).toBeDefined();
      for (const t of spellChord({ ...chord.root, octave: 4 }, chord.quality)!) {
        if (t.step === bass.step) continue;
        expect(t.alter).toBe(alterInKey(t.step, key));
      }
    }
    expect(minor).toBeGreaterThan(50);
  });

  it('level 7: passing and neighbour notes never fall on beat 1 or 3', () => {
    for (const q of questions(7, 2000)) {
      if (q.answer.kind !== 'note' || q.answer.followUp!.correct === 'suspension') continue;
      const tre = q.score!.measures[0]!.treble!;
      const onset = sum(tre.slice(0, q.answer.correct.index));
      expect(onset % 960).not.toBe(0);
    }
  });

  it('level 7: exactly one non-chord tone of the asked type', () => {
    const seen = new Set<string>();
    for (const q of questions(7)) {
      const m = q.score!.measures[0]!;
      const id = identifyChord(pitchesOf(m.bass))!;
      expect(id.inversion).toBe(0);
      const tre = notes(m.treble);
      expect(tre.length).toBe(m.treble!.length);
      expect(tre.length).toBeGreaterThanOrEqual(4);
      expect(tre.length).toBeLessThanOrEqual(6);
      for (const e of tre) expect([480, 240]).toContain(e.duration);
      const mel = tre.map((e) => e.pitches[0]!);
      const ncts = mel.flatMap((p, i) => (isChordTone(p, id) ? [] : [i]));
      expect(ncts).toHaveLength(1);
      if (q.answer.kind !== 'note' || !q.answer.followUp) throw new Error('note answer expected');
      const k = ncts[0]!;
      expect(q.answer.correct).toEqual({ measure: 0, staff: 'treble', index: k });
      const type = q.answer.followUp.correct;
      seen.add(type);
      expect(q.srsKey).toBe(`nct:${type}`);
      expect(q.answer.followUp.options.map((o) => o.label).sort()).toEqual(['Durchgangston', 'Vorhalt', 'Wechselnote']);
      const d = mel.map(dia);
      if (type === 'passing') {
        expect(Math.abs(d[k]! - d[k - 1]!)).toBe(1);
        expect(d[k + 1]! - d[k]!).toBe(d[k]! - d[k - 1]!);
      }
      if (type === 'neighbor') {
        expect(Math.abs(d[k]! - d[k - 1]!)).toBe(1);
        expect(d[k + 1]).toBe(d[k - 1]);
      }
      if (type === 'suspension') {
        expect(k).toBe(0);
        expect(tre[0]!.duration).toBe(480);
        expect(d[1]).toBe(d[0]! - 1);
      }
    }
    expect(seen.size).toBe(3);
  });
});
