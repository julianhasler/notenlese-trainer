import type { Localized } from '../i18n';
import { diatonicIndex, fromDiatonicIndex, parsePitch } from '../model/pitch';
import type { Clef, Pitch } from '../model/types';

export type PitchItem = { pitch: Pitch; clef: Clef };

export type PitchLevel = {
  level: number;
  title: Localized;
  concept: Localized;
  mnemonic?: Localized;
  items: PitchItem[];
};

function range(from: string, to: string, clef: Clef): PitchItem[] {
  const a = diatonicIndex(parsePitch(from));
  const b = diatonicIndex(parsePitch(to));
  const out: PitchItem[] = [];
  for (let i = a; i <= b; i++) out.push({ pitch: fromDiatonicIndex(i), clef });
  return out;
}

function list(names: string[], clef: Clef): PitchItem[] {
  return names.map((n) => ({ pitch: parsePitch(n), clef }));
}

export const PITCH_LEVELS: readonly PitchLevel[] = [
  {
    level: 1,
    title: { de: 'Linien im Violinschlüssel', en: 'Treble clef lines' },
    concept: {
      de: 'Die fünf Linien im Violinschlüssel, von unten: E G H D F.',
      en: 'The five lines of the treble clef, from the bottom: E G B D F.',
    },
    mnemonic: { de: 'Es Geht Hurtig Durch Felder (E‑G‑H‑D‑F)', en: 'Every Good Boy Does Fine (E‑G‑B‑D‑F)' },
    items: list(['E4', 'G4', 'B4', 'D5', 'F5'], 'treble'),
  },
  {
    level: 2,
    title: { de: 'Zwischenräume im Violinschlüssel', en: 'Treble clef spaces' },
    concept: {
      de: 'Die vier Zwischenräume, von unten: F A C E.',
      en: 'The four spaces, from the bottom: F A C E.',
    },
    mnemonic: { de: 'F‑A‑C‑E, wie das englische Wort „face“', en: 'The spaces spell FACE.' },
    items: list(['F4', 'A4', 'C5', 'E5'], 'treble'),
  },
  {
    level: 3,
    title: { de: 'Linien und Zwischenräume', en: 'Lines and spaces' },
    concept: {
      de: 'Alle Töne von E bis F im System gemischt.',
      en: 'All notes from E to F on the staff, mixed.',
    },
    items: range('E4', 'F5', 'treble'),
  },
  {
    level: 4,
    title: { de: 'Hilfslinien und Randnoten', en: 'Ledger lines' },
    concept: {
      de: 'Töne unter und über dem System, teils mit Hilfslinien (c¹, a², c³).',
      en: 'Notes below and above the staff, some on ledger lines (middle C, A5, C6).',
    },
    items: range('C4', 'C6', 'treble'),
  },
  {
    level: 5,
    title: { de: 'Bassschlüssel', en: 'Bass clef' },
    concept: {
      de: 'Im Bassschlüssel liegt das F zwischen den beiden Punkten. Linien von unten: G H D F A.',
      en: 'In the bass clef, F sits between the two dots. Lines from the bottom: G B D F A.',
    },
    mnemonic: {
      de: 'Linien: Grosse Hunde Dürfen Fast Alles (G‑H‑D‑F‑A); Zwischenräume: A‑C‑E‑G',
      en: 'Lines: Good Boys Do Fine Always (G‑B‑D‑F‑A); spaces: All Cows Eat Grass (A‑C‑E‑G)',
    },
    items: range('G2', 'A3', 'bass'),
  },
  {
    level: 6,
    title: { de: 'Beide Schlüssel gemischt', en: 'Both clefs mixed' },
    concept: {
      de: 'Violin- und Bassschlüssel abwechselnd. Erst auf den Schlüssel schauen!',
      en: 'Treble and bass clef take turns. Check the clef first!',
    },
    items: [
      ...range('E4', 'F5', 'treble'),
      ...range('G2', 'A3', 'bass'),
      { pitch: parsePitch('C4'), clef: 'bass' },
    ],
  },
];

export function pitchItemKey(item: PitchItem): string {
  return `pitch:${item.clef}:${item.pitch.step}${item.pitch.octave}`;
}
