import type { Localized } from '../i18n';
import { createRng, weightedIndex, type Rng } from '../model/rng';
import { maxInversion, rootsFor, type Chord, type ChordQuality, type Inversion } from './chord';

export type ChordLevel = {
  level: number;
  title: Localized;
  concept: Localized;
  mnemonic?: Localized;
  qualities: ChordQuality[];
  inversions: Inversion[];
  /** Ear training: notes stay hidden until the answer, enharmonic roots count. */
  hidden?: boolean;
  /** Render on the grand staff: bass note left hand, the rest right hand. */
  grandStaff?: boolean;
};

export const CHORD_LEVELS: readonly ChordLevel[] = [
  {
    level: 1,
    title: { de: 'Dur und Moll', en: 'Major and minor' },
    concept: {
      de: 'Grundstellung: Terz über Terz, der unterste Ton ist der Grundton. Grosse Terz unten heisst Dur, kleine Terz unten Moll.',
      en: 'Root position: third stacked on third, the lowest note is the root. A major third at the bottom means major, a minor third means minor.',
    },
    mnemonic: {
      de: 'Dur: gross + klein. Moll: klein + gross.',
      en: 'Major: major + minor third. Minor: minor + major third.',
    },
    qualities: ['major', 'minor'],
    inversions: [0],
  },
  {
    level: 2,
    title: { de: 'Umkehrungen', en: 'Inversions' },
    concept: {
      de: 'Sextakkord: die Terz liegt im Bass. Quartsextakkord: die Quinte liegt im Bass. Stell die Töne gedanklich zu Terzen um, dann zeigt sich der Grundton.',
      en: 'First inversion (6): the third is in the bass. Second inversion (6/4): the fifth is in the bass. Restack the notes in thirds in your head to find the root.',
    },
    mnemonic: {
      de: 'Bei einer Quarte im Akkord ist der obere Ton der Grundton.',
      en: 'If the chord contains a fourth, its upper note is the root.',
    },
    qualities: ['major', 'minor'],
    inversions: [0, 1, 2],
  },
  {
    level: 3,
    title: { de: 'Vermindert und übermässig', en: 'Diminished and augmented' },
    concept: {
      de: 'Vermindert: zwei kleine Terzen übereinander. Übermässig: zwei grosse Terzen.',
      en: 'Diminished: two minor thirds stacked. Augmented: two major thirds.',
    },
    qualities: ['major', 'minor', 'dim', 'aug'],
    inversions: [0, 1, 2],
  },
  {
    level: 4,
    title: { de: 'Septakkord und add9', en: 'Seventh chord and add9' },
    concept: {
      de: 'Dominantsept: Dur-Dreiklang plus kleine Septime. add9: Dur-Dreiklang plus None, also die Sekunde eine Oktave höher.',
      en: 'Dominant 7th: major triad plus a minor seventh. add9: major triad plus a ninth, the second an octave higher.',
    },
    qualities: ['major', 'minor', 'dim', 'aug', 'dom7', 'add9'],
    inversions: [0, 1, 2],
  },
  {
    level: 5,
    title: { de: 'Gehörtraining', en: 'Ear training' },
    concept: {
      de: 'Die Noten bleiben verdeckt. Hör auf den Charakter: Dur hell, Moll dunkel, vermindert eng, übermässig schwebend.',
      en: 'The notes stay hidden. Listen for the character: major bright, minor dark, diminished tight, augmented floating.',
    },
    qualities: ['major', 'minor', 'dim', 'aug', 'dom7', 'add9'],
    inversions: [0, 1, 2],
    hidden: true,
  },
  {
    level: 6,
    title: { de: 'Weitere Septakkorde', en: 'More seventh chords' },
    concept: {
      de: 'Fünf Septakkorde, unterschieden nach ihren Intervallen: Dominantsept (Dur-Dreiklang + kleine Septime), Maj7 (Dur-Dreiklang + grosse Septime), Moll7 (Moll-Dreiklang + kleine Septime), halbvermindert (verminderter Dreiklang + kleine Septime) und vermindert7 (verminderter Dreiklang + verminderte Septime). Dritte Umkehrung: die Septime liegt im Bass (Sekundakkord).',
      en: 'Five seventh chords, told apart by their intervals: dominant 7th (major triad + minor seventh), maj7 (major triad + major seventh), minor 7th (minor triad + minor seventh), half-diminished (diminished triad + minor seventh) and diminished 7th (diminished triad + diminished seventh). Third inversion (4/2): the seventh is in the bass.',
    },
    qualities: ['dom7', 'maj7', 'min7', 'halfdim7', 'dim7'],
    inversions: [0, 1, 2, 3],
  },
  {
    level: 7,
    title: { de: 'Grosses System', en: 'Grand staff' },
    concept: {
      de: 'Die linke Hand spielt den Basston im Bassschlüssel, die rechte Hand den Rest im Violinschlüssel. Lies beide Systeme zusammen: der tiefste Ton verrät die Umkehrung, alle Töne zusammen den Akkord.',
      en: 'The left hand plays the bass note in the bass clef, the right hand the rest in the treble clef. Read both staves together: the lowest note gives the inversion, all notes together the chord.',
    },
    qualities: ['major', 'minor', 'dim', 'aug', 'dom7', 'add9', 'maj7', 'min7', 'halfdim7', 'dim7'],
    inversions: [0, 1, 2, 3],
    grandStaff: true,
  },
];

export const chordSrsKey = (q: ChordQuality) => `chord:${q}`;

/**
 * Random chord for a level: quality weighted by SRS (default weight 2), root and inversion
 * uniform. Avoids repeating the previous chord exactly.
 */
export function pickChord(
  level: ChordLevel,
  weights: Record<string, number> = {},
  prev?: Chord,
  rng: Rng = createRng(),
): Chord {
  for (let attempt = 0; attempt < 20; attempt++) {
    const quality = level.qualities[
      weightedIndex(
        rng,
        level.qualities.map((q) => weights[chordSrsKey(q)] ?? 2),
      )
    ] as ChordQuality;
    const chord: Chord = {
      root: rng.pick(rootsFor(quality)),
      quality,
      inversion: rng.pick(level.inversions.filter((i) => i <= maxInversion(quality))),
    };
    const same =
      prev &&
      prev.quality === chord.quality &&
      prev.inversion === chord.inversion &&
      prev.root.step === chord.root.step &&
      prev.root.alter === chord.root.alter;
    if (!same) return chord;
  }
  throw new Error('no new chord found');
}
