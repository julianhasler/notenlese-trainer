import { describe, expect, it } from 'vitest';
import {
  createRng,
  diatonicIndex,
  frequency,
  midiNumber,
  parsePitch,
  pitch,
  weightedIndex,
} from './index';
import { formatGerman } from '../pitch/format';

describe('pitch helpers', () => {
  it('midiNumber', () => {
    expect(midiNumber(pitch('C', 4))).toBe(60);
    expect(midiNumber(pitch('A', 4))).toBe(69);
    expect(midiNumber(parsePitch('F#4'))).toBe(66);
    expect(midiNumber(parsePitch('Bb3'))).toBe(58);
    expect(midiNumber(pitch('B', 3, 1))).toBe(60);
  });
  it('frequency', () => {
    expect(frequency(pitch('A', 4))).toBeCloseTo(440, 6);
    expect(frequency(pitch('A', 5))).toBeCloseTo(880, 6);
    expect(frequency(pitch('C', 4))).toBeCloseTo(261.6256, 3);
  });
  it('diatonicIndex', () => {
    expect(diatonicIndex(pitch('C', 4))).toBe(28);
    expect(diatonicIndex(pitch('B', 3))).toBe(27);
    expect(diatonicIndex(parsePitch('C#4'))).toBe(28);
  });
});

describe('formatGerman', () => {
  it.each([
    ['B4', 'H'],
    ['Bb4', 'B'],
    ['Eb4', 'Es'],
    ['Ab4', 'As'],
    ['F#4', 'Fis'],
    ['C#4', 'Cis'],
    ['Db4', 'Des'],
    ['Gb4', 'Ges'],
    ['G#4', 'Gis'],
    ['C4', 'C'],
  ])('%s → %s', (p, name) => {
    expect(formatGerman(parsePitch(p))).toBe(name);
  });
  it('octave formats', () => {
    expect(formatGerman(parsePitch('C4'), 'helmholtz')).toBe('c¹');
    expect(formatGerman(parsePitch('C3'), 'helmholtz')).toBe('c');
    expect(formatGerman(parsePitch('G2'), 'helmholtz')).toBe('G');
    expect(formatGerman(parsePitch('B5'), 'helmholtz')).toBe('h²');
    expect(formatGerman(parsePitch('F#4'), 'scientific')).toBe('Fis4');
  });
});

describe('rng', () => {
  it('is deterministic per seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    const xs = Array.from({ length: 10 }, () => a.next());
    expect(Array.from({ length: 10 }, () => b.next())).toEqual(xs);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
  });
  it('weightedIndex respects weights', () => {
    const rng = createRng(1);
    const counts = [0, 0];
    for (let i = 0; i < 5000; i++) counts[weightedIndex(rng, [1, 3])]!++;
    expect(counts[1]! / 5000).toBeGreaterThan(0.7);
    expect(counts[1]! / 5000).toBeLessThan(0.8);
  });
});
