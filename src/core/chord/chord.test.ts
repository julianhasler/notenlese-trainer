import { describe, expect, it } from 'vitest';
import { createRng } from '../model/rng';
import { midiNumber, parsePitch, pitchKey } from '../model/pitch';
import { formatGerman } from '../pitch/format';
import {
  QUALITIES,
  ROOTS,
  chordName,
  chordTones,
  inversionName,
  isCorrect,
  rootsFor,
  spellChord,
  voiceChord,
  voiceGrandStaff,
  maxInversion,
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

  it('spells the new seventh chords', () => {
    const spell = (r: string, q: (typeof QUALITIES)[number]) =>
      spellChord(parsePitch(r), q)!.map(pitchKey);
    expect(spell('G4', 'maj7')).toEqual(['G4', 'B4', 'D5', 'F#5']);
    expect(spell('G4', 'min7')).toEqual(['G4', 'Bb4', 'D5', 'F5']);
    expect(spell('G4', 'halfdim7')).toEqual(['G4', 'Bb4', 'Db5', 'F5']);
    expect(spell('B4', 'dim7')).toEqual(['B4', 'D5', 'F5', 'Ab5']);
  });

  it('counts chord tones', () => {
    expect(chordTones('major')).toBe(3);
    expect(chordTones('aug')).toBe(3);
    expect(chordTones('add9')).toBe(4);
    expect(chordTones('dim7')).toBe(4);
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
    for (const q of QUALITIES)
      expect(rootsFor(q).length).toBeGreaterThanOrEqual(q === 'dim7' ? 6 : 8);
  });
});

const hasSeventh = (q: (typeof QUALITIES)[number]) => q !== 'add9' && chordTones(q) === 4;

describe('inversions', () => {
  it('puts the seventh in the bass in third inversion', () => {
    expect(names({ root: G, quality: 'dom7', inversion: 3 })[0]).toBe('F');
  });

  it('voices G major as G–H–D, H–D–G and D–G–H', () => {
    expect(names({ root: G, quality: 'major', inversion: 0 })).toEqual(['G', 'H', 'D']);
    expect(names({ root: G, quality: 'major', inversion: 1 })).toEqual(['H', 'D', 'G']);
    expect(names({ root: G, quality: 'major', inversion: 2 })).toEqual(['D', 'G', 'H']);
  });

  it('puts the third or fifth in the bass and keeps the voicing close', () => {
    for (const root of ROOTS)
      for (const quality of QUALITIES) {
        if (!spellChord({ ...root, octave: 4 }, quality)) continue;
        for (const inversion of [0, 1, 2, 3] as const) {
          if (inversion === 3 && !hasSeventh(quality)) continue;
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
    expect(inversionName('maj7', 3)).toBe('3. Umkehrung (Sekundakkord)');
    expect(inversionName('dim7', 2)).toBe('2. Umkehrung (Terzquartakkord)');
    expect(chordName({ root: G, quality: 'maj7' })).toBe('Gmaj7');
    expect(chordName({ root: G, quality: 'min7' })).toBe('Gm7');
    expect(chordName({ root: G, quality: 'halfdim7' })).toBe('Gø7');
    expect(chordName({ root: G, quality: 'dim7' })).toBe('G°7');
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

  it('level 6 covers all seventh types and inversions 0-3, inversion 3 only with a seventh', () => {
    const level = CHORD_LEVELS[5]!;
    const q = new Set<string>(),
      inv = new Set<number>();
    for (let seed = 0; seed < 400; seed++) {
      const c = pickChord(level, {}, undefined, createRng(seed));
      q.add(c.quality);
      inv.add(c.inversion);
    }
    expect([...q].sort()).toEqual(['dim7', 'dom7', 'halfdim7', 'maj7', 'min7']);
    expect([...inv].sort()).toEqual([0, 1, 2, 3]);
  });

  it('never picks inversion 3 for add9', () => {
    const level = {
      ...CHORD_LEVELS[3]!,
      inversions: [0 as const, 1 as const, 2 as const, 3 as const],
    };
    for (let seed = 0; seed < 200; seed++) {
      const c = pickChord(level, {}, undefined, createRng(seed));
      if (c.quality === 'add9') expect(c.inversion).not.toBe(3);
    }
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

describe('voiceGrandStaff', () => {
  it('puts the bass of G major inversion 1 in the left hand', () => {
    const v = voiceGrandStaff({ root: G, quality: 'major', inversion: 1 });
    expect(v.bass.map((p) => p.step)).toEqual(['B']);
    expect(v.treble.map((p) => p.step).sort()).toEqual(['D', 'G']);
  });

  it('holds the ranges for every root, quality and inversion', () => {
    for (const quality of QUALITIES)
      for (const root of rootsFor(quality))
        for (let inversion = 0; inversion <= maxInversion(quality); inversion++) {
          const chord = { root, quality, inversion: inversion as 0 | 1 | 2 | 3 };
          const { bass, treble } = voiceGrandStaff(chord);
          const tag = `${chordName(chord)} ${inversion}`;
          expect(bass, tag).toHaveLength(1);
          expect(treble, tag).toHaveLength(chordTones(quality) - 1);
          const b = midiNumber(bass[0]!);
          expect(b, tag).toBeGreaterThanOrEqual(40);
          expect(b, tag).toBeLessThanOrEqual(60);
          const t = treble.map(midiNumber);
          expect(Math.min(...t), tag).toBeGreaterThanOrEqual(60);
          expect(Math.max(...t), tag).toBeLessThanOrEqual(79);
          expect(
            [...t].sort((x, y) => x - y),
            tag,
          ).toEqual(t);
        }
  });
});

describe('level 7', () => {
  it('is the grand-staff level with all qualities and inversions', () => {
    const l = CHORD_LEVELS[6]!;
    expect(l.level).toBe(7);
    expect(l.grandStaff).toBe(true);
    expect(l.qualities).toHaveLength(10);
    expect(l.inversions).toEqual([0, 1, 2, 3]);
  });
});
