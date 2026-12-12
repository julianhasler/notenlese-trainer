import { createRng, weightedIndex, type Rng } from '../model/rng';
import { maxInversion, rootsFor, type Chord, type ChordQuality, type Inversion } from './chord';

export type ChordLevel = {
  level: number;
  title: string;
  concept: string;
  mnemonic?: string;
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
    title: 'Dur und Moll',
    concept:
      'Grundstellung: Terz über Terz, der unterste Ton ist der Grundton. Grosse Terz unten heisst Dur, kleine Terz unten Moll.',
    mnemonic: 'Dur: gross + klein. Moll: klein + gross.',
    qualities: ['major', 'minor'],
    inversions: [0],
  },
  {
    level: 2,
    title: 'Umkehrungen',
    concept:
      'Sextakkord: die Terz liegt im Bass. Quartsextakkord: die Quinte liegt im Bass. Stell die Töne gedanklich zu Terzen um, dann zeigt sich der Grundton.',
    mnemonic: 'Bei einer Quarte im Akkord ist der obere Ton der Grundton.',
    qualities: ['major', 'minor'],
    inversions: [0, 1, 2],
  },
  {
    level: 3,
    title: 'Vermindert und übermässig',
    concept: 'Vermindert: zwei kleine Terzen übereinander. Übermässig: zwei grosse Terzen.',
    qualities: ['major', 'minor', 'dim', 'aug'],
    inversions: [0, 1, 2],
  },
  {
    level: 4,
    title: 'Septakkord und add9',
    concept:
      'Dominantsept: Dur-Dreiklang plus kleine Septime. add9: Dur-Dreiklang plus None, also die Sekunde eine Oktave höher.',
    qualities: ['major', 'minor', 'dim', 'aug', 'dom7', 'add9'],
    inversions: [0, 1, 2],
  },
  {
    level: 5,
    title: 'Gehörtraining',
    concept:
      'Die Noten bleiben verdeckt. Hör auf den Charakter: Dur hell, Moll dunkel, vermindert eng, übermässig schwebend.',
    qualities: ['major', 'minor', 'dim', 'aug', 'dom7', 'add9'],
    inversions: [0, 1, 2],
    hidden: true,
  },
  {
    level: 6,
    title: 'Weitere Septakkorde',
    concept:
      'Fünf Septakkorde, unterschieden nach ihren Intervallen: Dominantsept (Dur-Dreiklang + kleine Septime), Maj7 (Dur-Dreiklang + grosse Septime), Moll7 (Moll-Dreiklang + kleine Septime), halbvermindert (verminderter Dreiklang + kleine Septime) und vermindert7 (verminderter Dreiklang + verminderte Septime). Dritte Umkehrung: die Septime liegt im Bass (Sekundakkord).',
    qualities: ['dom7', 'maj7', 'min7', 'halfdim7', 'dim7'],
    inversions: [0, 1, 2, 3],
  },
  {
    level: 7,
    title: 'Grosses System',
    concept:
      'Die linke Hand spielt den Basston im Bassschlüssel, die rechte Hand den Rest im Violinschlüssel. Lies beide Systeme zusammen: der tiefste Ton verrät die Umkehrung, alle Töne zusammen den Akkord.',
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
