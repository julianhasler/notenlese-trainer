import type { Localized } from '../i18n';
import { ROOTS, transpose, type NoteName } from '../chord/chord';
import type { Pitch } from '../model/types';

export type ScaleType =
  | 'major'
  | 'naturalMinor'
  | 'harmonicMinor'
  | 'melodicMinor'
  | 'ionian'
  | 'dorian'
  | 'phrygian'
  | 'lydian'
  | 'mixolydian'
  | 'aeolian'
  | 'locrian';

export const SCALE_LABELS: Record<ScaleType, Localized> = {
  major: { de: 'Dur', en: 'Major' },
  naturalMinor: { de: 'natürliches Moll', en: 'Natural minor' },
  harmonicMinor: { de: 'harmonisches Moll', en: 'Harmonic minor' },
  melodicMinor: { de: 'melodisches Moll', en: 'Melodic minor' },
  ionian: { de: 'Ionisch', en: 'Ionian' },
  dorian: { de: 'Dorisch', en: 'Dorian' },
  phrygian: { de: 'Phrygisch', en: 'Phrygian' },
  lydian: { de: 'Lydisch', en: 'Lydian' },
  mixolydian: { de: 'Mixolydisch', en: 'Mixolydian' },
  aeolian: { de: 'Äolisch', en: 'Aeolian' },
  locrian: { de: 'Lokrisch', en: 'Locrian' },
};

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];

/** Semitones above the root for degrees 1-7. */
const PATTERNS: Record<ScaleType, readonly number[]> = {
  major: MAJOR,
  ionian: MAJOR,
  naturalMinor: MINOR,
  aeolian: MINOR,
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  melodicMinor: [0, 2, 3, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
};

/** Eight ascending notes including the octave (melodic minor: ascending form); null if a double accidental is needed. */
export function spellScale(root: Pitch, type: ScaleType): Pitch[] | null {
  const notes = [...PATTERNS[type], 12].map((semis, i) => transpose(root, i, semis));
  return notes.every((n) => n !== null) ? (notes as Pitch[]) : null;
}

/** Roots from `ROOTS` on which this scale spells without double accidentals. */
export function scaleRoots(type: ScaleType): NoteName[] {
  return ROOTS.filter((r) => spellScale({ ...r, octave: 4 }, type) !== null);
}
