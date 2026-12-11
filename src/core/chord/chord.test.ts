import { describe, expect, it } from 'vitest';
import { createRng } from '../model/rng';
import { midiNumber, parsePitch, pitchKey } from '../model/pitch';
import { formatGerman } from '../pitch/format';
import {
  QUALITIES,
  ROOTS,
  chordName,
  inversionName,
  isCorrect,
  rootsFor,
  spellChord,
  voiceChord,
  type Chord,
} from './chord';
import { CHORD_LEVELS, pickChord } from './levels';

const G = { step: 'G', alter: 0 } as const;
const keys = (c: Chord) => voiceChord(c).map(pitchKey);
const names = (c: Chord) => voiceChord(c).map((p) => formatGerman(p));

describe('chord spelling', () => {
  it('spells the six qualities on G', () => {
    const spell = (q: (typeof QUALITIES)[number]) => spellChord(parsePitch('G4'), q)!.map(pitchKey);
    expect(spell('major')).toEqual(['G4', 'B4', 'D5']);
    expect(spell('minor')).toEqual(['G4', 'Bb4', 'D5']);
    expect(spell('dim')).toEqual(['G4', 'Bb4', 'Db5']);
    expect(spell('aug')).toEqual(['G4', 'B4', 'D#5']);
    expect(spell('dom7')).toEqual(['G4', 'B4', 'D5', 'F5']);
    expect(spell('add9')).toEqual(['G4', 'B4', 'D5', 'A5']);
  });

  it('keeps flat and sharp spellings apart', () => {
    expect(spellChord(parsePitch('Eb4'), 'major')!.map(pitchKey)).toEqual(['Eb4', 'G4', 'Bb4']);
    expect(spellChord(parsePitch('F#4'), 'minor')!.map(pitchKey)).toEqual(['F#4', 'A4', 'C#5']);
  });

  it('rejects chords that would need a double accidental', () => {
    expect(spellChord(parsePitch('Db4'), 'dim')).toBeNull(); // Fb, Abb
    expect(spellChord(parsePitch('F#4'), 'aug')).toBeNull(); // C##
    expect(rootsFor('aug').some((r) => r.step === 'F' && r.alter === 1)).toBe(false);
  });

  it('every quality has at least eight roots to choose from', () => {
    for (const q of QUALITIES) expect(rootsFor(q).length).toBeGreaterThanOrEqual(8);
  });
});

describe('inversions', () => {
  it('voices G major as G–H–D, H–D–G and D–G–H', () => {
    expect(names({ root: G, quality: 'major', inversion: 0 })).toEqual(['G', 'H', 'D']);
    expect(names({ root: G, quality: 'major', inversion: 1 })).toEqual(['H', 'D', 'G']);
    expect(names({ root: G, quality: 'major', inversion: 2 })).toEqual(['D', 'G', 'H']);
  });

  it('puts the third or fifth in the bass and keeps the voicing close', () => {
    for (const root of ROOTS)
      for (const quality of QUALITIES) {
        if (!spellChord({ ...root, octave: 4 }, quality)) continue;
        for (const inversion of [0, 1, 2] as const) {
          const v = voiceChord({ root, quality, inversion });
          const midis = v.map(midiNumber);
          expect(midis).toEqual([...midis].sort((a, b) => a - b));
          expect(midis[0]).toBeGreaterThanOrEqual(60 - 12);
          expect(midis[0]).toBeLessThan(72);
          expect(midis[midis.length - 1]! - midis[0]!).toBeLessThanOrEqual(26);
          const bass = v[0]!;
          const root4 = spellChord({ ...root, octave: 4 }, quality)!;
          expect(bass.step).toBe(root4[inversion]!.step);
        }
      }
  });

  it('keeps the added ninth on top', () => {
    expect(keys({ root: { step: 'C', alter: 0 }, quality: 'add9', inversion: 1 })).toEqual([
      'E4',
      'G4',
      'C5',
      'D5',
    ]);
  });

  it('names inversions, seventh chords with their own names', () => {
    expect(inversionName('major', 0)).toBe('Grundstellung');
    expect(inversionName('minor', 1)).toBe('1. Umkehrung (Sextakkord)');
    expect(inversionName('major', 2)).toBe('2. Umkehrung (Quartsextakkord)');
    expect(inversionName('dom7', 1)).toBe('1. Umkehrung (Quintsextakkord)');
  });
});

describe('answers and names', () => {
  const ges: Chord = { root: { step: 'G', alter: -1 }, quality: 'major', inversion: 0 };
  const fis = { step: 'F', alter: 1 } as const;

  it('needs the written spelling when the notes are shown', () => {
    expect(isCorrect(ges, { root: { step: 'G', alter: -1 }, quality: 'major' })).toBe(true);
    expect(isCorrect(ges, { root: fis, quality: 'major' })).toBe(false);
    expect(isCorrect(ges, { root: { step: 'G', alter: -1 }, quality: 'minor' })).toBe(false);
  });

  it('accepts enharmonic roots in ear training', () => {
    expect(isCorrect(ges, { root: fis, quality: 'major' }, true)).toBe(true);
    expect(isCorrect(ges, { root: G, quality: 'major' }, true)).toBe(false);
  });

  it('formats German chord names', () => {
    expect(chordName({ root: G, quality: 'major' })).toBe('G-Dur');
    expect(chordName({ root: { step: 'B', alter: 0 }, quality: 'minor' })).toBe('h-Moll');
    expect(chordName({ root: { step: 'B', alter: -1 }, quality: 'dom7' })).toBe('B7');
    expect(chordName({ root: { step: 'E', alter: -1 }, quality: 'add9' })).toBe('Esadd9');
    expect(chordName({ root: { step: 'B', alter: 0 }, quality: 'dim' })).toBe('h vermindert');
    expect(chordName({ root: { step: 'C', alter: 0 }, quality: 'aug' })).toBe('C übermässig');
  });
});

describe('chord generator', () => {
  it('stays inside the level and never needs double accidentals', () => {
    const rng = createRng(7);
    for (const level of CHORD_LEVELS) {
      let prev: Chord | undefined;
      for (let i = 0; i < 200; i++) {
        const c = pickChord(level, {}, prev, rng);
        expect(level.qualities).toContain(c.quality);
        expect(level.inversions).toContain(c.inversion);
        expect(() => voiceChord(c)).not.toThrow();
        expect(c).not.toEqual(prev);
        prev = c;
      }
    }
  });

  it('uses all qualities and inversions of a level', () => {
    const rng = createRng(3);
    const level = CHORD_LEVELS[3]!;
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const c = pickChord(level, {}, undefined, rng);
      seen.add(`${c.quality}${c.inversion}`);
    }
    expect(seen.size).toBe(level.qualities.length * level.inversions.length);
  });

  it('asks weak qualities more often', () => {
    const rng = createRng(11);
    let minor = 0;
    for (let i = 0; i < 1000; i++)
      if (
        pickChord(CHORD_LEVELS[0]!, { 'chord:minor': 8, 'chord:major': 0.5 }, undefined, rng)
          .quality === 'minor'
      )
        minor++;
    expect(minor).toBeGreaterThan(850);
  });
});
