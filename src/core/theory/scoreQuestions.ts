import {
  chordName,
  inversionName,
  QUALITIES,
  ROOTS,
  chordTones,
  type Inversion,
  type NoteName,
} from '../chord/chord';
import type { Rng } from '../model/rng';
import type { Pitch, TimeSignature } from '../model/types';
import { formatGerman } from '../pitch/format';
import { identifyChord } from './harmony';
import { keyName, MAJOR_KEYS, relativeKey, type Key, type Mode } from './keys';
import { shuffle, withDistractors, type Question, type QuizOption } from './quiz';

/** All notes sounding at one cursor step across all parts, held notes included. */
export type ScoreSlice = { step: number; measure: number; pitches: Pitch[] };
export type PieceFacts = {
  /** Key signature of the first measure; null if the file has none. */
  fifths: number | null;
  mode: Mode | null;
  /** Lowest note of the last sounding slice. */
  finalBass: NoteName | null;
  time: TimeSignature | null;
  slices: ScoreSlice[];
};
export type PieceQuestion = Question & { cursorStep?: number };

const TIMES: readonly TimeSignature[] = [
  { beats: 2, beatUnit: 4 },
  { beats: 3, beatUnit: 4 },
  { beats: 4, beatUnit: 4 },
  { beats: 5, beatUnit: 4 },
  { beats: 3, beatUnit: 8 },
  { beats: 6, beatUnit: 8 },
  { beats: 9, beatUnit: 8 },
  { beats: 12, beatUnit: 8 },
];
const timeLabel = (t: TimeSignature): string => `${t.beats}/${t.beatUnit}`;
const timeOption = (t: TimeSignature): QuizOption => ({ id: timeLabel(t), label: timeLabel(t) });
const keyOption = (k: Key): QuizOption => ({ id: keyName(k), label: keyName(k) });
const noteName = (n: NoteName): string => formatGerman({ ...n, octave: 4 });
const sameName = (a: NoteName, b: NoteName): boolean => a.step === b.step && a.alter === b.alter;

function choice(
  srsKey: string,
  prompt: string,
  options: QuizOption[],
  correct: string,
  solution: string,
): Question {
  return {
    srsKey,
    prompt,
    display: 'show',
    answer: { kind: 'choice', options, correct },
    solution,
  };
}

function keyQuestion(facts: PieceFacts, rng: Rng): Question | null {
  const major = facts.fifths === null ? undefined : MAJOR_KEYS[facts.fifths + 7];
  if (!major) return null;
  const minor = relativeKey(major);
  const fb = facts.finalBass;
  // without a mode, a final bass on neither tonic leaves the key open: better no question than a guess
  if (!facts.mode && fb && !sameName(fb, major.tonic) && !sameName(fb, minor.tonic)) return null;
  const isMinor = facts.mode ? facts.mode === 'minor' : !!fb && sameName(fb, minor.tonic);
  const key = isMinor ? minor : major;
  const other = isMinor ? major : minor;
  const pool = MAJOR_KEYS.map((k) => (isMinor ? relativeKey(k) : k)).map(keyOption);
  const options = shuffle(rng, [
    ...withDistractors(rng, keyOption(key), pool, 2),
    keyOption(other),
  ]);
  const n = Math.abs(facts.fifths!);
  const sig =
    n === 0
      ? 'Keine Vorzeichen'
      : `${n} ${facts.fifths! > 0 ? (n === 1 ? 'Kreuz' : 'Kreuze') : 'b'}`;
  const bass =
    facts.finalBass && !facts.mode ? `, Schlusston im Bass ${noteName(facts.finalBass)}` : '';
  return choice(
    'piece:key',
    'Welche Tonart hat das Stück?',
    options,
    keyName(key),
    `${sig}${bass}: ${keyName(key)}.`,
  );
}

function timeQuestion(t: TimeSignature, rng: Rng): Question {
  const options = withDistractors(rng, timeOption(t), TIMES.map(timeOption), 3);
  const unit = t.beatUnit === 4 ? 'Viertel' : 'Achtel';
  return choice(
    'piece:time',
    'Welche Taktart hat das Stück?',
    options,
    timeLabel(t),
    `${timeLabel(t)}: ${t.beats} ${unit} pro Takt.`,
  );
}

type Found = {
  slice: ScoreSlice;
  chord: NonNullable<ReturnType<typeof identifyChord>>;
  label: string;
};

function chordQuestion(f: Found, rng: Rng): PieceQuestion {
  const { root, quality, inversion } = f.chord;
  const size = chordTones(quality);
  const pool = [
    ...QUALITIES.filter((q) => q !== 'add9' && chordTones(q) === size).map((q) => ({
      root,
      quality: q,
    })),
    ...ROOTS.map((r) => ({ root: r, quality })),
  ].map((c) => ({ id: chordName(c), label: chordName(c) }));
  const options = withDistractors(rng, { id: f.label, label: f.label }, pool, 3);
  return {
    ...choice(
      `piece:chord:${f.slice.step}`,
      'Welcher Akkord erklingt hier?',
      options,
      f.label,
      `${f.label}, ${inversionName(quality, inversion as Inversion)} (Takt ${f.slice.measure + 1}).`,
    ),
    cursorStep: f.slice.step,
  };
}

/**
 * Up to `max` questions about a loaded piece: key and time once each (if known),
 * the rest chords at evenly spread cursor steps, never the same chord twice in a row.
 */
export function buildPieceQuestions(facts: PieceFacts, rng: Rng, max = 10): PieceQuestion[] {
  const out: PieceQuestion[] = [];
  const key = keyQuestion(facts, rng);
  if (key) out.push(key);
  if (facts.time) out.push(timeQuestion(facts.time, rng));
  const found: Found[] = [];
  for (const slice of facts.slices) {
    const chord = identifyChord(slice.pitches);
    if (chord) found.push({ slice, chord, label: chordName(chord) });
  }
  const want = Math.min(max - out.length, found.length);
  let last = '';
  let from = 0;
  for (let i = 0; i < want; i++) {
    // Even spacing, but skip forward past a repeat of the previous answer.
    let j = Math.max(from, Math.floor((i * found.length) / want));
    while (j < found.length && found[j]!.label === last) j++;
    const f = found[j];
    if (!f) break;
    out.push(chordQuestion(f, rng));
    last = f.label;
    from = j + 1;
  }
  return out.slice(0, max);
}
