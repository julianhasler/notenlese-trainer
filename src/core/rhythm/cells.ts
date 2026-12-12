import type { Localized } from '../i18n';
import { measureTicks } from '../model/measure';
import { DUR, PPQ, type RhythmEvent, type TimeSignature } from '../model/types';

/**
 * A cell is a short, notation-correct building block that fills one or two beats
 * (or a whole measure). Cells never cross a barline.
 */
export type Cell = {
  id: string;
  /** Length in quarter-note beats. */
  beats: number;
  events: RhythmEvent[];
  /** Level that introduces this cell. */
  level: number;
  /** Allowed start positions (in beats from the measure start). Undefined = any. */
  starts?: number[];
  /** Only valid in these meters (beats per measure). Undefined = any. */
  meters?: number[];
  /** All events form one eighth-note triplet. */
  triplet?: boolean;
};

const n = (duration: number): RhythmEvent => ({ kind: 'note', duration });
const tie = (duration: number): RhythmEvent => ({ kind: 'note', duration, tiedFromPrevious: true });
const r = (duration: number): RhythmEvent => ({ kind: 'rest', duration });
const {
  whole,
  half,
  dottedHalf,
  dottedQuarter,
  quarter,
  dottedEighth,
  eighth,
  sixteenth,
  tripletEighth,
} = DUR;

export const CELLS: readonly Cell[] = [
  // Level 1 – quarter
  { id: 'q', beats: 1, events: [n(quarter)], level: 1 },
  // Level 2 – half, whole
  { id: 'h', beats: 2, events: [n(half)], level: 2, starts: [0, 2], meters: [4] },
  { id: 'w', beats: 4, events: [n(whole)], level: 2, starts: [0], meters: [4] },
  // Level 3 – eighths
  { id: '8-8', beats: 1, events: [n(eighth), n(eighth)], level: 3 },
  // Level 4 – rests
  { id: 'qr', beats: 1, events: [r(quarter)], level: 4 },
  { id: 'hr', beats: 2, events: [r(half)], level: 4, starts: [0, 2], meters: [4] },
  { id: '8-8r', beats: 1, events: [n(eighth), r(eighth)], level: 4 },
  { id: '8r-8', beats: 1, events: [r(eighth), n(eighth)], level: 4 },
  // Level 5 – dotted quarter
  {
    id: 'q.-8',
    beats: 2,
    events: [n(dottedQuarter), n(eighth)],
    level: 5,
    starts: [0, 2],
    meters: [4],
  },
  { id: 'h.-q', beats: 4, events: [n(dottedHalf), n(quarter)], level: 5, starts: [0], meters: [4] },
  // Level 6 – syncopation
  {
    id: '8-q-8',
    beats: 2,
    events: [n(eighth), n(quarter), n(eighth)],
    level: 6,
    starts: [0, 2],
    meters: [4],
  },
  {
    id: '8r-8-q',
    beats: 2,
    events: [r(eighth), n(eighth), n(quarter)],
    level: 6,
    starts: [0, 2],
    meters: [4],
  },
  {
    id: '8-q.',
    beats: 2,
    events: [n(eighth), n(dottedQuarter)],
    level: 6,
    starts: [0, 2],
    meters: [4],
  },
  // Level 7 – sixteenths
  {
    id: '16-16-16-16',
    beats: 1,
    events: [n(sixteenth), n(sixteenth), n(sixteenth), n(sixteenth)],
    level: 7,
  },
  { id: '8-16-16', beats: 1, events: [n(eighth), n(sixteenth), n(sixteenth)], level: 7 },
  { id: '16-16-8', beats: 1, events: [n(sixteenth), n(sixteenth), n(eighth)], level: 7 },
  { id: '8.-16', beats: 1, events: [n(dottedEighth), n(sixteenth)], level: 7 },
  // Level 8 – triplets (3/4 is introduced alongside)
  {
    id: '3:8-8-8',
    beats: 1,
    events: [n(tripletEighth), n(tripletEighth), n(tripletEighth)],
    level: 8,
    triplet: true,
  },
  // Level 9 – 6/8 (positions in quarter beats: 0 and 1.5)
  {
    id: '6:8-8-8',
    beats: 1.5,
    events: [n(eighth), n(eighth), n(eighth)],
    level: 9,
    starts: [0, 1.5],
    meters: [6],
  },
  { id: '6:q.', beats: 1.5, events: [n(dottedQuarter)], level: 9, starts: [0, 1.5], meters: [6] },
  {
    id: '6:q-8',
    beats: 1.5,
    events: [n(quarter), n(eighth)],
    level: 9,
    starts: [0, 1.5],
    meters: [6],
  },
  {
    id: '6:8-q',
    beats: 1.5,
    events: [n(eighth), n(quarter)],
    level: 9,
    starts: [0, 1.5],
    meters: [6],
  },
  { id: '6:h.', beats: 3, events: [n(dottedHalf)], level: 9, starts: [0], meters: [6] },
  // Level 10 – ties across a beat
  { id: 'q~q', beats: 2, events: [n(quarter), tie(quarter)], level: 10, meters: [3, 4] },
  {
    id: 'q~8-8',
    beats: 2,
    events: [n(quarter), tie(eighth), n(eighth)],
    level: 10,
    meters: [3, 4],
  },
  // Level 11 – syncopation tied over the beat, 6/8 with rests
  {
    id: '8-q~8',
    beats: 2,
    events: [n(eighth), n(quarter), tie(eighth)],
    level: 11,
    meters: [3, 4],
  },
  {
    id: '6:8r-8-8',
    beats: 1.5,
    events: [r(eighth), n(eighth), n(eighth)],
    level: 11,
    starts: [0, 1.5],
    meters: [6],
  },
  {
    id: '6:8-8-8r',
    beats: 1.5,
    events: [n(eighth), n(eighth), r(eighth)],
    level: 11,
    starts: [0, 1.5],
    meters: [6],
  },
];

export type RhythmLevel = {
  level: number;
  title: Localized;
  concept: Localized;
  mnemonic: Localized;
  meters: TimeSignature[];
};

const FOUR: TimeSignature = { beats: 4, beatUnit: 4 };
const THREE: TimeSignature = { beats: 3, beatUnit: 4 };
const SIX: TimeSignature = { beats: 6, beatUnit: 8 };

export const RHYTHM_LEVELS: readonly RhythmLevel[] = [
  {
    level: 1,
    title: { de: 'Viertel', en: 'Quarter notes' },
    concept: { de: 'Die Viertelnote dauert genau einen Schlag.', en: 'A quarter note lasts exactly one beat.' },
    mnemonic: { de: 'Ein Schlag, ein Ton: „ta“', en: 'One beat, one note: “ta”' },
    meters: [FOUR],
  },
  {
    level: 2,
    title: { de: 'Halbe und Ganze', en: 'Half and whole notes' },
    concept: { de: 'Halbe dauern zwei, Ganze vier Schläge.', en: 'Half notes last two beats, whole notes four.' },
    mnemonic: { de: 'Halbe: „ta-a“, Ganze: „ta-a-a-a“. Mitzählen!', en: 'Half: “ta-a”, whole: “ta-a-a-a”. Count along!' },
    meters: [FOUR],
  },
  {
    level: 3,
    title: { de: 'Achtel', en: 'Eighth notes' },
    concept: { de: 'Zwei Achtel teilen einen Schlag; sie sind mit einem Balken verbunden.', en: 'Two eighth notes split one beat; a beam joins them.' },
    mnemonic: { de: '„1 und 2 und“: auf jedes Wort ein Achtel', en: '“1 and 2 and”: one eighth note per word' },
    meters: [FOUR],
  },
  {
    level: 4,
    title: { de: 'Pausen', en: 'Rests' },
    concept: { de: 'Pausen sind Stille, die genau so lange zählt wie Noten.', en: 'Rests are silence that counts exactly as long as notes.' },
    mnemonic: { de: 'Pausen weiterzählen, nicht anhalten', en: 'Keep counting through rests, don’t stop' },
    meters: [FOUR],
  },
  {
    level: 5,
    title: { de: 'Punktierte Viertel', en: 'Dotted quarter notes' },
    concept: { de: 'Der Punkt verlängert die Note um die Hälfte: punktierte Viertel = drei Achtel.', en: 'The dot adds half the note’s value: a dotted quarter = three eighths.' },
    mnemonic: { de: '„ta-a-ti“: lang, kurz', en: '“ta-a-ti”: long, short' },
    meters: [FOUR],
  },
  {
    level: 6,
    title: { de: 'Synkopen', en: 'Syncopation' },
    concept: { de: 'Betonung zwischen den Schlägen: der Ton beginnt auf „und“.', en: 'Accents between the beats: the note starts on “and”.' },
    mnemonic: { de: '„1 und-(2)-und“: auf der 2 nicht neu anschlagen', en: '“1 and-(2)-and”: don’t tap again on 2' },
    meters: [FOUR],
  },
  {
    level: 7,
    title: { de: 'Sechzehntel', en: 'Sixteenth notes' },
    concept: { de: 'Vier Sechzehntel teilen einen Schlag.', en: 'Four sixteenth notes split one beat.' },
    mnemonic: { de: '„1 e und e“: vier gleiche Silben pro Schlag', en: '“1 e and a”: four even syllables per beat' },
    meters: [FOUR],
  },
  {
    level: 8,
    title: { de: 'Triolen und 3/4', en: 'Triplets and 3/4' },
    concept: { de: 'Drei Triolen-Achtel teilen einen Schlag in drei gleiche Teile; dazu der 3/4-Takt.', en: 'Three triplet eighths split one beat into three equal parts; plus 3/4 time.' },
    mnemonic: { de: '„Ana-nas“: drei gleiche Silben pro Schlag; 3/4: „1 2 3“', en: '“Pine-ap-ple”: three even syllables per beat; 3/4: “1 2 3”' },
    meters: [FOUR, THREE],
  },
  {
    level: 9,
    title: { de: '6/8-Takt', en: '6/8 time' },
    concept: { de: 'Sechs Achtel pro Takt, in zwei Gruppen zu drei. Gezählt wird in zwei Schlägen.', en: 'Six eighth notes per bar in two groups of three, counted in two beats.' },
    mnemonic: { de: '„1 la li, 2 la li“: zwei Schläge, je drei Achtel', en: '“1-and-a, 2-and-a”: two beats, three eighths each' },
    meters: [SIX],
  },
  {
    level: 10,
    title: { de: 'Überbindungen', en: 'Ties' },
    concept: { de: 'Ein Haltebogen verbindet zwei Noten zu einem Ton; nur die erste wird angeschlagen.', en: 'A tie joins two notes into one sound; only the first is played.' },
    mnemonic: { de: 'Ton halten über den Schlag hinweg, nicht neu anschlagen', en: 'Hold the note across the beat, don’t tap again' },
    meters: [FOUR],
  },
  {
    level: 11,
    title: { de: 'Alles gemischt', en: 'Everything mixed' },
    concept: { de: 'Alle Rhythmen aus 4/4, 3/4 und 6/8 durcheinander.', en: 'All rhythms in 4/4, 3/4 and 6/8, mixed.' },
    mnemonic: { de: 'Erst den Takt erkennen, dann zählen', en: 'Spot the time signature first, then count' },
    meters: [FOUR, THREE, SIX],
  },
];

export function cellById(id: string): Cell {
  const c = CELLS.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown cell ${id}`);
  return c;
}

export function cellsForLevel(level: number): Cell[] {
  return CELLS.filter((c) => c.level <= level);
}

export function newCellsForLevel(level: number): Cell[] {
  return CELLS.filter((c) => c.level === level);
}

export function cellFits(cell: Cell, position: number, ts: TimeSignature): boolean {
  const total = measureTicks(ts) / PPQ; // quarter beats; 6/8 = 3
  if (position + cell.beats > total) return false;
  // Unrestricted cells are quarter-based and never used in 6/8.
  if (
    ts.beatUnit === 8
      ? !cell.meters?.includes(ts.beats)
      : cell.meters && !cell.meters.includes(ts.beats)
  )
    return false;
  if (cell.starts && !cell.starts.includes(position)) return false;
  return true;
}
