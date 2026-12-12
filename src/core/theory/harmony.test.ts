import { describe, expect, it } from 'vitest';
import { midiNumber, parsePitch, pitchKey } from '../model/pitch';
import type { NoteName } from '../chord/chord';
import type { Key } from './keys';
import {
  CADENCE_LABELS,
  NCT_LABELS,
  diatonicSevenths,
  diatonicTriads,
  identifyChord,
  isChordTone,
  realizeFigures,
  voiceProgression,
} from './harmony';

const n = (s: string): NoteName => {
  const { step, alter } = parsePitch(`${s}4`);
  return { step, alter };
};
const P = (...s: string[]) => s.map(parsePitch);
const C_MAJOR: Key = { tonic: n('C'), mode: 'major' };
const G_MAJOR: Key = { tonic: n('G'), mode: 'major' };
const A_MINOR: Key = { tonic: n('A'), mode: 'minor' };

describe('diatonicTriads', () => {
  it('G major: numerals, roots, vii° = F# dim', () => {
    const t = diatonicTriads(G_MAJOR);
    expect(t.map((c) => c.numeral)).toEqual(['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']);
    expect(t.map((c) => c.root)).toEqual(['G', 'A', 'B', 'C', 'D', 'E', 'F#'].map(n));
    expect(t.map((c) => c.degree)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(t[6]).toMatchObject({ root: n('F#'), quality: 'dim' });
  });

  it('A minor: V = E major, vii° = G# dim, III = C major', () => {
    const t = diatonicTriads(A_MINOR);
    expect(t.map((c) => c.numeral)).toEqual(['i', 'ii°', 'III', 'iv', 'V', 'VI', 'vii°']);
    expect(t[4]).toMatchObject({ root: n('E'), quality: 'major' });
    expect(t[6]).toMatchObject({ root: n('G#'), quality: 'dim' });
    expect(t[2]).toMatchObject({ root: n('C'), quality: 'major' });
  });
});

describe('diatonicSevenths', () => {
  it('C major: V7 = G dom7, viiø7 = B halfdim7', () => {
    const s = diatonicSevenths(C_MAJOR);
    expect(s.map((c) => c.numeral)).toEqual([
      'Imaj7',
      'ii7',
      'iii7',
      'IVmaj7',
      'V7',
      'vi7',
      'viiø7',
    ]);
    expect(s[4]).toMatchObject({ root: n('G'), quality: 'dom7' });
    expect(s[6]).toMatchObject({ root: n('B'), quality: 'halfdim7' });
  });
});

describe('identifyChord', () => {
  it('C major in first inversion, any octave', () => {
    expect(identifyChord(P('E3', 'G4', 'C5'))).toEqual({
      root: n('C'),
      quality: 'major',
      inversion: 1,
    });
  });
  it('G dom7 root position with doubling', () => {
    expect(identifyChord(P('G2', 'B3', 'D4', 'F4', 'G4'))).toEqual({
      root: n('G'),
      quality: 'dom7',
      inversion: 0,
    });
  });
  it('B dim7 by spelling', () => {
    expect(identifyChord(P('B3', 'D4', 'F4', 'Ab4'))).toEqual({
      root: n('B'),
      quality: 'dim7',
      inversion: 0,
    });
    expect(identifyChord(P('Ab3', 'B3', 'D4', 'F4'))?.inversion).toBe(3);
  });
  it('null for non-tertian sets and single notes', () => {
    expect(identifyChord(P('C4', 'D4', 'E4'))).toBeNull();
    expect(identifyChord(P('C4', 'C5'))).toBeNull();
    expect(identifyChord(P('C4', 'E4', 'G4', 'D5'))).toBeNull();
  });
});

describe('isChordTone', () => {
  it('membership by spelling', () => {
    const c = { root: n('G'), quality: 'dom7' as const };
    expect(isChordTone(parsePitch('F5'), c)).toBe(true);
    expect(isChordTone(n('B'), c)).toBe(true);
    expect(isChordTone(n('A'), c)).toBe(false);
    expect(isChordTone(n('Cb'), { root: n('G'), quality: 'major' })).toBe(false);
  });
});

describe('voiceProgression', () => {
  it('C major I IV V I: 4 voices, ranges, smooth, no crossing', () => {
    const chords = voiceProgression(C_MAJOR, [0, 3, 4, 0]);
    expect(chords).toHaveLength(4);
    chords.forEach((ch, i) => {
      expect(ch).toHaveLength(4);
      const [bass, ...upper] = ch.map(midiNumber);
      expect(bass).toBeGreaterThanOrEqual(midiNumber(parsePitch('E2')));
      expect(bass).toBeLessThanOrEqual(midiNumber(parsePitch('C4')));
      upper.forEach((m) => {
        expect(m).toBeGreaterThanOrEqual(60);
        expect(m).toBeLessThanOrEqual(79);
      });
      const all = ch.map(midiNumber);
      expect([...all].sort((a, b) => a - b)).toEqual(all);
      expect(identifyChord(ch)).toMatchObject({ inversion: 0 });
      if (i > 0) {
        const prev = chords[i - 1]!.map(midiNumber);
        upper.forEach((m, v) => expect(Math.abs(m - prev[v + 1]!)).toBeLessThanOrEqual(7));
      }
    });
    expect(chords[0]!.map(pitchKey)).toEqual(['C3', 'E4', 'G4', 'C5']);
  });
  it('F# minor ii° V i: first chord whose root cannot sit on top', () => {
    const chords = voiceProgression({ tonic: n('F#'), mode: 'minor' }, [1, 4, 0]);
    expect(chords).toHaveLength(3);
    chords.forEach((ch, i) => {
      const all = ch.map(midiNumber);
      expect(all[0]).toBeGreaterThanOrEqual(midiNumber(parsePitch('E2')));
      expect(all[0]).toBeLessThanOrEqual(60);
      all.slice(1).forEach((m) => expect(m).toBeGreaterThanOrEqual(60));
      all.slice(1).forEach((m) => expect(m).toBeLessThanOrEqual(79));
      expect([...all].sort((a, b) => a - b)).toEqual(all);
      if (i > 0) {
        const prev = chords[i - 1]!.map(midiNumber);
        all.slice(1).forEach((m, v) => expect(Math.abs(m - prev[v + 1]!)).toBeLessThanOrEqual(7));
      }
    });
    expect(identifyChord(chords[0]!)).toMatchObject({ root: n('G#'), quality: 'dim' });
  });
  it('A minor uses G# in V', () => {
    const chords = voiceProgression(A_MINOR, [0, 4, 0]);
    expect(chords[1]!.some((p) => p.step === 'G' && p.alter === 1)).toBe(true);
  });
});

describe('realizeFigures', () => {
  it('C major E 6 = C major inv 1', () => {
    expect(realizeFigures(C_MAJOR, n('E'), '6')).toEqual({
      root: n('C'),
      quality: 'major',
      inversion: 1,
    });
  });
  it('C major F 4/2 = G dom7 inv 3', () => {
    expect(realizeFigures(C_MAJOR, n('F'), '4/2')).toEqual({
      root: n('G'),
      quality: 'dom7',
      inversion: 3,
    });
  });
  it('A minor G# 6/5 = E dom7 inv 1', () => {
    expect(realizeFigures(A_MINOR, n('G#'), '6/5')).toEqual({
      root: n('E'),
      quality: 'dom7',
      inversion: 1,
    });
  });
  it('root position and 6/4', () => {
    expect(realizeFigures(C_MAJOR, n('D'), '')).toMatchObject({ root: n('D'), quality: 'minor' });
    expect(realizeFigures(C_MAJOR, n('G'), '6/4')).toMatchObject({ root: n('C'), inversion: 2 });
  });
});

describe('labels', () => {
  it('German labels', () => {
    expect(Object.fromEntries(Object.entries(CADENCE_LABELS).map(([k, v]) => [k, v.de]))).toEqual({
      authentic: 'Ganzschluss',
      plagal: 'Plagalschluss',
      half: 'Halbschluss',
      deceptive: 'Trugschluss',
    });
    expect(Object.fromEntries(Object.entries(NCT_LABELS).map(([k, v]) => [k, v.de]))).toEqual({
      passing: 'Durchgangston',
      neighbor: 'Wechselnote',
      suspension: 'Vorhalt',
    });
  });
});
