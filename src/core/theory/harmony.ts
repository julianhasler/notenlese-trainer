import type { Localized } from '../i18n';
import { spellChord, type ChordQuality, type NoteName } from '../chord/chord';
import { midiNumber } from '../model/pitch';
import { STEPS, type Pitch } from '../model/types';
import type { Key } from './keys';
import { spellScale } from './scales';

export type DiatonicChord = {
  numeral: string;
  degree: number;
  root: NoteName;
  quality: ChordQuality;
};
export type IdentifiedChord = { root: NoteName; quality: ChordQuality; inversion: number };

export type Cadence = 'authentic' | 'plagal' | 'half' | 'deceptive';
export const CADENCE_LABELS: Record<Cadence, Localized> = {
  authentic: { de: 'Ganzschluss', en: 'Authentic cadence' },
  plagal: { de: 'Plagalschluss', en: 'Plagal cadence' },
  half: { de: 'Halbschluss', en: 'Half cadence' },
  deceptive: { de: 'Trugschluss', en: 'Deceptive cadence' },
};

export type NonChordTone = 'passing' | 'neighbor' | 'suspension';
export const NCT_LABELS: Record<NonChordTone, Localized> = {
  passing: { de: 'Durchgangston', en: 'Passing tone' },
  neighbor: { de: 'Wechselnote', en: 'Neighbour tone' },
  suspension: { de: 'Vorhalt', en: 'Suspension' },
};

export type Figures = '' | '6' | '6/4' | '7' | '6/5' | '4/3' | '4/2';

/** Semitones of third, fifth (and seventh) above the root → quality. */
const QUALITY_BY_INTERVALS: Record<string, ChordQuality> = {
  '4,7': 'major',
  '3,7': 'minor',
  '3,6': 'dim',
  '4,8': 'aug',
  '4,7,10': 'dom7',
  '4,7,11': 'maj7',
  '3,7,10': 'min7',
  '3,6,10': 'halfdim7',
  '3,6,9': 'dim7',
};

const name = (p: NoteName): NoteName => ({ step: p.step, alter: p.alter });
const sameName = (a: NoteName, b: NoteName) => a.step === b.step && a.alter === b.alter;
const pc = (p: NoteName) => midiNumber({ ...p, octave: 4 });

/** Quality of tones stacked in thirds (root first); undefined if not one we know. */
function qualityOf(stack: NoteName[]): ChordQuality | undefined {
  const r = pc(stack[0]!);
  const key = stack
    .slice(1)
    .map((t) => (((pc(t) - r) % 12) + 12) % 12)
    .join(',');
  return QUALITY_BY_INTERVALS[key];
}

function scale(key: Key, harmonic: boolean): NoteName[] {
  const type = key.mode === 'major' ? 'major' : harmonic ? 'harmonicMinor' : 'naturalMinor';
  const s = spellScale({ ...key.tonic, octave: 4 }, type);
  if (!s)
    throw new Error(`Scale needs a double accidental: ${key.tonic.step}${key.tonic.alter} ${type}`);
  return s.slice(0, 7).map(name);
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const SUFFIX: Record<ChordQuality, [upper: boolean, suffix: string]> = {
  major: [true, ''],
  minor: [false, ''],
  dim: [false, '°'],
  aug: [true, '+'],
  dom7: [true, '7'],
  maj7: [true, 'maj7'],
  min7: [false, '7'],
  halfdim7: [false, 'ø7'],
  dim7: [false, '°7'],
  add9: [true, 'add9'],
};

/** Minor keys use natural minor, except V and vii° which take the harmonic-minor leading tone. */
function diatonic(key: Key, size: 3 | 4): DiatonicChord[] {
  const natural = scale(key, false);
  const harmonic = scale(key, true);
  return ROMAN.map((roman, degree) => {
    const s = degree === 4 || degree === 6 ? harmonic : natural;
    const stack = Array.from({ length: size }, (_, i) => s[(degree + 2 * i) % 7]!);
    const quality = qualityOf(stack)!;
    const [upper, suffix] = SUFFIX[quality];
    return {
      numeral: (upper ? roman : roman.toLowerCase()) + suffix,
      degree,
      root: stack[0]!,
      quality,
    };
  });
}

/**
 * Major: I ii iii IV V vi vii°; minor: i ii° III iv V VI vii°.
 * @throws for G#, D# and A# minor (the leading tone would need a double sharp).
 */
export const diatonicTriads = (key: Key): DiatonicChord[] => diatonic(key, 3);

/** Major: Imaj7 ii7 iii7 IVmaj7 V7 vi7 viiø7. Minor follows the same rule as the triads (V7, vii°7). */
export const diatonicSevenths = (key: Key): DiatonicChord[] => diatonic(key, 4);

/**
 * Root, quality and inversion of a tertian triad or seventh chord, by letter spelling.
 * Any octaves and doublings; null for anything else.
 */
export function identifyChord(pitches: Pitch[]): IdentifiedChord | null {
  const names: NoteName[] = [];
  for (const p of pitches) if (!names.some((q) => sameName(q, p))) names.push(name(p));
  if (names.length < 3 || names.length > 4) return null;
  for (const root of names) {
    const r = STEPS.indexOf(root.step);
    const stack = names.map((_, i) => names.find((q) => q.step === STEPS[(r + 2 * i) % 7]));
    if (stack.some((q) => !q)) continue;
    const quality = qualityOf(stack as NoteName[]);
    if (!quality) return null;
    const bass = pitches.reduce((a, b) => (midiNumber(b) < midiNumber(a) ? b : a));
    return { root, quality, inversion: stack.findIndex((q) => sameName(q!, bass)) };
  }
  return null;
}

/** True if `p` is spelled as one of the chord's tones (octave ignored). */
export function isChordTone(
  p: Pitch | NoteName,
  chord: { root: NoteName; quality: ChordQuality },
): boolean {
  const tones = spellChord({ ...chord.root, octave: 4 }, chord.quality) ?? [];
  return tones.some((t) => sameName(t, p));
}

const C4 = 60;
const G5 = 79;

/** Close-position placements of the names within C4–G5, lowest note first. */
export function closeVoicings(names: NoteName[]): Pitch[][] {
  const out: Pitch[][] = [];
  for (let start = 0; start < names.length; start++) {
    for (const octave of [3, 4, 5]) {
      const v: Pitch[] = [];
      for (let i = 0; i < names.length; i++) {
        let p: Pitch = { ...names[(start + i) % names.length]!, octave };
        while (v.length && midiNumber(p) <= midiNumber(v[v.length - 1]!))
          p = { ...p, octave: p.octave + 1 };
        v.push(p);
      }
      if (v.every((p) => midiNumber(p) >= C4 && midiNumber(p) <= G5)) out.push(v);
    }
  }
  return out;
}

const movement = (a: Pitch[], b: Pitch[]) =>
  a.reduce((sum, p, i) => sum + Math.abs(midiNumber(p) - midiNumber(b[i]!)), 0);

/**
 * Four-part voicing of diatonic triads (degrees 0-based: 0 = I, 4 = V): root in the bass (octave 3),
 * three upper voices in close position within C4–G5 moving to the nearest chord tones.
 * Each chord is [bass, tenor/alto..., soprano].
 * Upper voices usually move at most 7 semitones; that follows from least total movement and is not enforced.
 * @throws for G#, D# and A# minor (see diatonicTriads) and for degrees outside 0–6.
 */
export function voiceProgression(key: Key, degrees: number[]): Pitch[][] {
  const triads = diatonicTriads(key);
  let prev: Pitch[] | null = null;
  return degrees.map((d) => {
    const chord = triads[d];
    if (!chord) throw new Error(`No diatonic triad on degree ${d}`);
    const tones = spellChord({ ...chord.root, octave: 4 }, chord.quality)!.map(name);
    const options = closeVoicings(tones);
    const upper: Pitch[] = prev
      ? options.reduce((a, b) => (movement(b, prev!) < movement(a, prev!) ? b : a))
      : // first chord: root on top, lowest such placement; else (e.g. G# needs G#5) the lowest voicing
        (options.find((v) => sameName(v[v.length - 1]!, chord.root)) ??
        options.reduce((a, b) => (midiNumber(b[0]!) < midiNumber(a[0]!) ? b : a)));
    prev = upper;
    return [{ ...chord.root, octave: 3 }, ...upper];
  });
}

const FIGURE_INVERSION: Record<Figures, number> = {
  '': 0,
  '6': 1,
  '6/4': 2,
  '7': 0,
  '6/5': 1,
  '4/3': 2,
  '4/2': 3,
};

/** Diatonic chord above a figured bass note (minor keys: harmonic-minor V and vii°). */
export function realizeFigures(key: Key, bass: NoteName, figures: Figures): IdentifiedChord {
  const inversion = FIGURE_INVERSION[figures];
  const seventh = figures === '7' || (figures.includes('/') && figures !== '6/4');
  const rootStep = STEPS[(STEPS.indexOf(bass.step) - 2 * inversion + 14) % 7]!;
  const chords = seventh ? diatonicSevenths(key) : diatonicTriads(key);
  const chord = chords.find((c) => c.root.step === rootStep)!;
  if (!isChordTone(bass, chord)) {
    throw new Error(`Bass ${bass.step}${bass.alter} is not diatonic for figures "${figures}"`);
  }
  return { root: chord.root, quality: chord.quality, inversion };
}
