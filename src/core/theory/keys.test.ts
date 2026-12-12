import { describe, expect, it } from 'vitest';
import { midiNumber, parsePitch, pitchKey } from '../model/pitch';
import { ROOTS } from '../chord/chord';
import {
  MAJOR_KEYS,
  MINOR_KEYS,
  alterInKey,
  keyAccidentals,
  keyFifths,
  keyName,
  relativeKey,
  type Key,
} from './keys';
import { SCALE_LABELS, scaleRoots, spellScale, type ScaleType } from './scales';

const major = (step: Key['tonic']['step'], alter: Key['tonic']['alter'] = 0): Key => ({
  tonic: { step, alter },
  mode: 'major',
});
const minor = (step: Key['tonic']['step'], alter: Key['tonic']['alter'] = 0): Key => ({
  tonic: { step, alter },
  mode: 'minor',
});
const spelled = (root: string, type: ScaleType) =>
  spellScale(parsePitch(root), type)?.map(pitchKey) ?? null;

describe('keys', () => {
  it('lists accidentals in signature order', () => {
    expect(keyAccidentals(major('D'))).toEqual([
      { step: 'F', alter: 1 },
      { step: 'C', alter: 1 },
    ]);
    expect(keyAccidentals(major('E', -1))).toEqual([
      { step: 'B', alter: -1 },
      { step: 'E', alter: -1 },
      { step: 'A', alter: -1 },
    ]);
    expect(keyAccidentals(major('C', 1))).toHaveLength(7);
    expect(keyFifths(major('C', -1))).toBe(-7);
    expect(keyFifths(minor('A'))).toBe(0);
  });

  it('alters steps per key', () => {
    expect(alterInKey('F', major('G'))).toBe(1);
    expect(alterInKey('B', major('F'))).toBe(-1);
    expect(alterInKey('C', major('C'))).toBe(0);
  });

  it('names keys in German', () => {
    expect(keyName(major('G'))).toBe('G-Dur');
    expect(keyName(minor('E'))).toBe('e-Moll');
    expect(keyName(major('C', -1))).toBe('Ces-Dur');
    expect(keyName(minor('E', -1))).toBe('es-Moll');
    expect(keyName(major('B'))).toBe('H-Dur');
    expect(keyName(major('B', -1))).toBe('B-Dur');
    expect(keyName(minor('F', 1))).toBe('fis-Moll');
    expect(keyName(minor('B'))).toBe('h-Moll');
  });

  it('pairs relative keys and keeps the signature size', () => {
    expect(relativeKey(major('G'))).toEqual(minor('E'));
    expect(relativeKey(minor('E'))).toEqual(major('G'));
    expect(MAJOR_KEYS.map((k) => keyName(k)).slice(0, 3)).toEqual(['Ces-Dur', 'Ges-Dur', 'Des-Dur']);
    expect(MAJOR_KEYS).toHaveLength(15);
    expect(MINOR_KEYS).toHaveLength(15);
    for (const k of [...MAJOR_KEYS, ...MINOR_KEYS]) {
      expect(keyAccidentals(k).length).toBe(Math.abs(keyFifths(k)));
    }
    MAJOR_KEYS.forEach((k, i) => {
      expect(keyFifths(k)).toBe(i - 7);
      expect(keyFifths(MINOR_KEYS[i]!)).toBe(i - 7);
    });
  });
});

describe('scales', () => {
  it('spells scales', () => {
    expect(spelled('C4', 'harmonicMinor')).toEqual(['C4', 'D4', 'Eb4', 'F4', 'G4', 'Ab4', 'B4', 'C5']);
    expect(spelled('D4', 'dorian')).toEqual(['D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5']);
    expect(spelled('F4', 'lydian')).toEqual(['F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5']);
    expect(spelled('A4', 'melodicMinor')).toEqual(['A4', 'B4', 'C5', 'D5', 'E5', 'F#5', 'G#5', 'A5']);
  });

  it('returns null when a double accidental is needed', () => {
    expect(spelled('Gb4', 'harmonicMinor')).toBeNull();
  });

  it('every offered root spells an ascending 8-note scale', () => {
    for (const type of Object.keys(SCALE_LABELS) as ScaleType[]) {
      const roots = scaleRoots(type);
      expect(roots.length).toBeGreaterThan(0);
      expect(roots.every((r) => ROOTS.includes(r))).toBe(true);
      for (const r of roots) {
        const s = spellScale({ ...r, octave: 4 }, type)!;
        expect(s).toHaveLength(8);
        s.forEach((p, i) => {
          expect(Math.abs(p.alter)).toBeLessThanOrEqual(1);
          if (i > 0) expect(midiNumber(p)).toBeGreaterThan(midiNumber(s[i - 1]!));
        });
      }
    }
  });
});
