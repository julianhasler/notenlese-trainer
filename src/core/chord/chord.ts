import { diatonicIndex, fromDiatonicIndex, midiNumber } from '../model/pitch';
import type { Alter, Pitch, Step } from '../model/types';
import type { Lang, Localized } from '../i18n';
import { formatNote } from '../pitch/format';

export type ChordQuality =
  'major' | 'minor' | 'dom7' | 'add9' | 'dim' | 'aug' | 'maj7' | 'min7' | 'halfdim7' | 'dim7';
/** 0 = root position, 1 = third in the bass, 2 = fifth in the bass, 3 = seventh in the bass (seventh chords only). */
export type Inversion = 0 | 1 | 2 | 3;
/** A note name without octave (pitch class with spelling). */
export type NoteName = { step: Step; alter: Alter };
export type Chord = { root: NoteName; quality: ChordQuality; inversion: Inversion };

/** Chord tones above the root as [diatonic steps, semitones]. */
const TONES: Record<ChordQuality, readonly (readonly [number, number])[]> = {
  major: [
    [0, 0],
    [2, 4],
    [4, 7],
  ],
  minor: [
    [0, 0],
    [2, 3],
    [4, 7],
  ],
  dim: [
    [0, 0],
    [2, 3],
    [4, 6],
  ],
  aug: [
    [0, 0],
    [2, 4],
    [4, 8],
  ],
  dom7: [
    [0, 0],
    [2, 4],
    [4, 7],
    [6, 10],
  ],
  add9: [
    [0, 0],
    [2, 4],
    [4, 7],
    [8, 14],
  ],
  maj7: [
    [0, 0],
    [2, 4],
    [4, 7],
    [6, 11],
  ],
  min7: [
    [0, 0],
    [2, 3],
    [4, 7],
    [6, 10],
  ],
  halfdim7: [
    [0, 0],
    [2, 3],
    [4, 6],
    [6, 10],
  ],
  dim7: [
    [0, 0],
    [2, 3],
    [4, 6],
    [6, 9],
  ],
};

/** Number of tones: 3 for triads, 4 for seventh chords and add9. */
export const chordTones = (q: ChordQuality): number => TONES[q].length;

/** Inversion 3 (seventh in the bass) exists only for real seventh chords, not add9. */
export const maxInversion = (q: ChordQuality): Inversion =>
  q === 'add9' ? 2 : chordTones(q) === 4 ? 3 : 2;

export const QUALITIES: readonly ChordQuality[] = [
  'major',
  'minor',
  'dom7',
  'add9',
  'dim',
  'aug',
  'maj7',
  'min7',
  'halfdim7',
  'dim7',
];

/** Roots offered as answers and used by the generator: every key a learner meets. */
export const ROOTS: readonly NoteName[] = [
  { step: 'C', alter: 0 },
  { step: 'C', alter: 1 },
  { step: 'D', alter: -1 },
  { step: 'D', alter: 0 },
  { step: 'E', alter: -1 },
  { step: 'E', alter: 0 },
  { step: 'F', alter: 0 },
  { step: 'F', alter: 1 },
  { step: 'G', alter: -1 },
  { step: 'G', alter: 0 },
  { step: 'A', alter: -1 },
  { step: 'A', alter: 0 },
  { step: 'B', alter: -1 },
  { step: 'B', alter: 0 },
];

/** Moves a pitch by a spelled interval; null if that needs a double accidental. */
export function transpose(p: Pitch, steps: number, semitones: number): Pitch | null {
  const target = fromDiatonicIndex(diatonicIndex(p) + steps);
  const alter = midiNumber(p) + semitones - midiNumber(target);
  if (alter < -1 || alter > 1) return null;
  return { ...target, alter: alter as Alter };
}

/** Root-position chord tones from `root` upward; null if any tone needs a double accidental. */
export function spellChord(root: Pitch, quality: ChordQuality): Pitch[] | null {
  const tones = TONES[quality].map(([s, st]) => transpose(root, s, st));
  return tones.every((t) => t !== null) ? (tones as Pitch[]) : null;
}

const raise = (p: Pitch, octaves: number): Pitch => ({ ...p, octave: p.octave + octaves });

/**
 * Close voicing of the chord in the given inversion, lowest note first, bass between C4 and H4.
 * The first `inversion` tones move up an octave; an added ninth always stays on top.
 */
export function voiceChord(chord: Chord): Pitch[] {
  const tones = spellChord({ ...chord.root, octave: 4 }, chord.quality);
  if (!tones) throw new Error(`Chord needs a double accidental: ${chordName(chord)}`);
  const core = tones.filter((_, i) => TONES[chord.quality][i]![0] < 7);
  const extra = tones.slice(core.length);
  const inv = core.map((p, i) => (i < chord.inversion ? raise(p, 1) : p));
  inv.sort((a, b) => midiNumber(a) - midiNumber(b));
  const top = midiNumber(inv[inv.length - 1]!);
  const added = extra.map((p) => {
    let q = p;
    while (midiNumber(q) <= top) q = raise(q, 1);
    while (midiNumber(q) - 12 > top) q = raise(q, -1);
    return q;
  });
  const voiced = [...inv, ...added];
  const shift = midiNumber(voiced[0]!) >= 72 ? -1 : 0;
  return voiced.map((p) => raise(p, shift));
}

/** Pitch classes equal (enharmonics count as the same note). */
export function samePitchClass(a: NoteName, b: NoteName): boolean {
  return (
    (((midiNumber({ ...a, octave: 4 }) - midiNumber({ ...b, octave: 4 })) % 12) + 12) % 12 === 0
  );
}

export type ChordAnswer = { root: NoteName; quality: ChordQuality };

/**
 * Correct when the quality matches and the root is spelled as written.
 * With `enharmonic` (ear training: there is nothing to read) Fis counts for Ges.
 */
export function isCorrect(chord: Chord, answer: ChordAnswer, enharmonic = false): boolean {
  if (answer.quality !== chord.quality) return false;
  if (enharmonic) return samePitchClass(answer.root, chord.root);
  return answer.root.step === chord.root.step && answer.root.alter === chord.root.alter;
}

export const QUALITY_LABELS: Record<ChordQuality, Localized> = {
  major: { de: 'Dur', en: 'Major' },
  minor: { de: 'Moll', en: 'Minor' },
  dom7: { de: 'Dominantsept', en: 'Dominant 7th' },
  add9: { de: 'add9', en: 'add9' },
  dim: { de: 'vermindert', en: 'Diminished' },
  aug: { de: 'übermässig', en: 'Augmented' },
  maj7: { de: 'Maj7', en: 'Maj7' },
  min7: { de: 'Moll7', en: 'Minor 7th' },
  halfdim7: { de: 'halbvermindert', en: 'Half-diminished' },
  dim7: { de: 'vermindert7', en: 'Diminished 7th' },
};

/**
 * Chord name. German: "G-Dur", "g-Moll", "h vermindert", "C übermässig";
 * English: "G major", "G minor", "B diminished", "C augmented". Symbols (G7, Gadd9, Gmaj7, Gm7, Gø7, G°7) in both.
 */
export function chordName(c: { root: NoteName; quality: ChordQuality }, lang: Lang = 'de'): string {
  const r = formatNote({ ...c.root, octave: 4 }, lang);
  const en = lang === 'en';
  switch (c.quality) {
    case 'major':
      return en ? `${r} major` : `${r}-Dur`;
    case 'minor':
      return en ? `${r} minor` : `${r.toLowerCase()}-Moll`;
    case 'dom7':
      return `${r}7`;
    case 'add9':
      return `${r}add9`;
    case 'dim':
      return en ? `${r} diminished` : `${r.toLowerCase()} vermindert`;
    case 'aug':
      return en ? `${r} augmented` : `${r} übermässig`;
    case 'maj7':
      return `${r}maj7`;
    case 'min7':
      return `${r}m7`;
    case 'halfdim7':
      return `${r}ø7`;
    case 'dim7':
      return `${r}°7`;
  }
}

/** "Grundstellung", "1. Umkehrung (Sextakkord)" … / "root position", "first inversion (6)" … */
export function inversionName(quality: ChordQuality, inversion: Inversion, lang: Lang = 'de'): string {
  const seventh = quality !== 'add9' && chordTones(quality) === 4;
  if (lang === 'en') {
    if (inversion === 0) return 'root position';
    const figures = seventh ? ['6/5', '4/3', '4/2'] : ['6', '6/4'];
    return `${['first', 'second', 'third'][inversion - 1]} inversion (${figures[inversion - 1]})`;
  }
  if (inversion === 0) return 'Grundstellung';
  const names = seventh
    ? ['Quintsextakkord', 'Terzquartakkord', 'Sekundakkord']
    : ['Sextakkord', 'Quartsextakkord'];
  return `${inversion}. Umkehrung (${names[inversion - 1]})`;
}

/** Root positions this quality can be spelled on without double accidentals. */
export function rootsFor(quality: ChordQuality): NoteName[] {
  return ROOTS.filter((r) => spellChord({ ...r, octave: 4 }, quality) !== null);
}

/**
 * Grand-staff voicing: the inversion's bass tone alone in the left hand (E2–C4), the remaining
 * tones (an added ninth last) in close position ascending in the right hand (C4–G5).
 */
export function voiceGrandStaff(chord: Chord): { bass: Pitch[]; treble: Pitch[] } {
  const tones = spellChord({ ...chord.root, octave: 4 }, chord.quality);
  if (!tones) throw new Error(`Chord needs a double accidental: ${chordName(chord)}`);
  const core = tones.filter((_, i) => TONES[chord.quality][i]![0] < 7);
  const stack = [
    ...core.slice(chord.inversion),
    ...core.slice(0, chord.inversion),
    ...tones.slice(core.length),
  ];
  const place = (p: Pitch, min: number): Pitch => {
    let q = raise(p, -4);
    while (midiNumber(q) < min) q = raise(q, 1);
    return q;
  };
  const bass = place(stack[0]!, 40);
  let prev = 59;
  let treble = stack.slice(1).map((p) => {
    const q = place(p, prev + 1);
    prev = midiNumber(q);
    return q;
  });
  if (prev > 79) {
    // whole voicing an octave down if it fits, else only the top tone (a high ninth) goes below
    const low = midiNumber(treble[0]!) - 12 >= 60;
    treble = treble.map((p, i) => (low || i === treble.length - 1 ? raise(p, -1) : p));
    treble.sort((a, b) => midiNumber(a) - midiNumber(b));
  }
  return { bass: [bass], treble };
}
