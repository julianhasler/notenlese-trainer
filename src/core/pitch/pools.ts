import { diatonicIndex, fromDiatonicIndex, parsePitch } from '../model/pitch';
import type { Clef, Pitch } from '../model/types';

export type PitchItem = { pitch: Pitch; clef: Clef };

export type PitchLevel = {
  level: number;
  title: string;
  concept: string;
  mnemonic?: string;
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
    title: 'Linien im Violinschlüssel',
    concept: 'Die fünf Linien im Violinschlüssel, von unten: E G H D F.',
    mnemonic: 'Es Geht Hurtig Durch Felder (E-G-H-D-F)',
    items: list(['E4', 'G4', 'B4', 'D5', 'F5'], 'treble'),
  },
  {
    level: 2,
    title: 'Zwischenräume im Violinschlüssel',
    concept: 'Die vier Zwischenräume, von unten: F A C E.',
    mnemonic: 'F-A-C-E – wie das englische Wort „face“',
    items: list(['F4', 'A4', 'C5', 'E5'], 'treble'),
  },
  {
    level: 3,
    title: 'Linien und Zwischenräume',
    concept: 'Alle Töne von E bis F im System gemischt.',
    items: range('E4', 'F5', 'treble'),
  },
  {
    level: 4,
    title: 'Hilfslinien und Randnoten',
    concept: 'Töne unter und über dem System, teils mit Hilfslinien (c¹, a², c³).',
    items: range('C4', 'C6', 'treble'),
  },
  {
    level: 5,
    title: 'Bassschlüssel',
    concept:
      'Im Bassschlüssel liegt das F zwischen den beiden Punkten. Linien von unten: G H D F A.',
    mnemonic: 'Linien: Grosse Hunde Dürfen Fast Alles (G-H-D-F-A); Zwischenräume: A-C-E-G',
    items: range('G2', 'A3', 'bass'),
  },
  {
    level: 6,
    title: 'Beide Schlüssel gemischt',
    concept: 'Violin- und Bassschlüssel abwechselnd – erst auf den Schlüssel schauen!',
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
