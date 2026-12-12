import type { NoteName } from '../chord/chord';
import type { Rng } from '../model/rng';
import { DUR, STEPS, type Pitch, type TimeSignature } from '../model/types';
import { formatGerman } from '../pitch/format';
import { spellChord } from '../chord/chord';
import { keyAccidentals, keyFifths, keyName, MAJOR_KEYS, MINOR_KEYS, relativeKey, type Key } from './keys';
import { SCALE_LABELS, scaleRoots, spellScale, type ScaleType } from './scales';
import {
  pickWeighted,
  scoreToAudio,
  shuffle,
  withDistractors,
  type Question,
  type QuizLevel,
  type QuizOption,
  type ScoreSpec,
} from './quiz';

const FOUR_FOUR: TimeSignature = { beats: 4, beatUnit: 4 };
const name = (n: NoteName): string => formatGerman({ ...n, octave: 4 });
const keyId = (k: Key): string => `${keyFifths(k)}:${k.mode}`;
const keyOption = (k: Key): QuizOption => ({ id: keyId(k), label: keyName(k) });

const COUNT = ['Ein', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben'];
/** "Drei Kreuze (Fis, Cis, Gis)" / "Zwei b (B, Es)" / "Keine Vorzeichen". */
function signatureText(key: Key): string {
  const acc = keyAccidentals(key);
  if (acc.length === 0) return 'Keine Vorzeichen';
  const sharps = acc[0]!.alter === 1;
  const word = sharps ? (acc.length === 1 ? 'Kreuz' : 'Kreuze') : 'b';
  return `${COUNT[acc.length - 1]} ${word} (${acc.map(name).join(', ')})`;
}

/** "Fis", "Fis und Cis", "Fis, Cis und Gis". */
const listNames = (n: string[]): string => (n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} und ${n[n.length - 1]}`);

function keyLevel(
  level: number,
  title: string,
  concept: string,
  keys: readonly Key[],
  mnemonic?: string,
): QuizLevel {
  return {
    level,
    title,
    concept,
    mnemonic,
    generate(rng, weights) {
      const key = pickWeighted(rng, keys, (k) => `key:${keyId(k)}`, weights);
      const correct = keyOption(key);
      const options = withDistractors(rng, correct, keys.map(keyOption), 3);
      return {
        srsKey: `key:${keyId(key)}`,
        prompt: 'Welche Dur-Tonart gehört zu diesen Vorzeichen?',
        score: { staves: 'treble', key, measures: [{ treble: [] }] },
        display: 'show',
        answer: { kind: 'choice', options, correct: correct.id },
        solution: `${signatureText(key)}: ${keyName(key)}.`,
      };
    },
  };
}

const level3: QuizLevel = {
  level: 3,
  title: 'Moll-Tonarten',
  concept: 'Jede Dur-Tonart hat eine parallele Moll-Tonart mit denselben Vorzeichen. Der Grundton liegt eine kleine Terz tiefer.',
  mnemonic: 'Moll-Grundton = Dur-Grundton eine kleine Terz abwärts',
  generate(rng, weights) {
    const key = pickWeighted(rng, MINOR_KEYS, (k) => `key:${keyId(k)}`, weights);
    const rel = relativeKey(key);
    const correct = keyOption(key);
    const others = withDistractors(rng, correct, MINOR_KEYS.map(keyOption), 2);
    const options = shuffle(rng, [...others, keyOption(rel)]);
    const chord = spellChord({ ...key.tonic, octave: 4 }, 'minor') as Pitch[];
    return {
      srsKey: `key:${keyId(key)}`,
      prompt: 'Zu diesen Vorzeichen erklingt der Tonika-Dreiklang. Welche Tonart ist es?',
      score: {
        staves: 'treble',
        key,
        time: FOUR_FOUR,
        measures: [{ treble: [{ kind: 'note', pitches: chord, duration: DUR.whole }] }],
      },
      display: 'show',
      answer: { kind: 'choice', options, correct: correct.id },
      solution: `${signatureText(key)} passen zu ${keyName(rel)} und ${keyName(key)}. Der Dreiklang hat eine kleine Terz: ${keyName(key)}.`,
    };
  },
};

const LETTERS: QuizOption[] = STEPS.map((step) => ({ id: step, label: formatGerman({ step, alter: 0, octave: 4 }) }));
const ALL_KEYS: readonly Key[] = [...MAJOR_KEYS, ...MINOR_KEYS];

const level4: QuizLevel = {
  level: 4,
  title: 'Vorzeichen einer Tonart',
  concept: 'Kreuze kommen in der Reihenfolge Fis Cis Gis Dis Ais Eis His, b in der Reihenfolge B Es As Des Ges Ces Fes.',
  mnemonic: 'Fis Cis Gis Dis Ais Eis His / B Es As Des Ges Ces Fes',
  generate(rng, weights) {
    const key = pickWeighted(rng, ALL_KEYS, (k) => `keyacc:${keyId(k)}`, weights);
    const acc = keyAccidentals(key);
    const kind = acc.length === 0 ? null : acc[0]!.alter === 1 ? 'erhöht' : 'erniedrigt';
    const prompt = kind
      ? `Welche Töne sind in ${keyName(key)} ${kind}?`
      : `Welche Töne haben in ${keyName(key)} ein Vorzeichen?`;
    return {
      srsKey: `keyacc:${keyId(key)}`,
      prompt,
      display: 'show',
      answer: {
        kind: 'multi',
        options: [...LETTERS, { id: 'none', label: 'Keine' }],
        correct: acc.length === 0 ? ['none'] : acc.map((a) => a.step),
      },
      solution:
        acc.length === 0
          ? `In ${keyName(key)} hat kein Ton ein Vorzeichen.`
          : `In ${keyName(key)} ${acc.length === 1 ? 'ist' : 'sind'} ${listNames(acc.map(name))} ${kind}.`,
    };
  },
};

const HINTS: Record<ScaleType, string> = {
  major: 'Halbtonschritte zwischen 3-4 und 7-8.',
  naturalMinor: 'kleine Terz, kleine Sexte und kleine Septime.',
  harmonicMinor: 'kleine Sexte und grosse Septime.',
  melodicMinor: 'aufwärts grosse Sexte und grosse Septime.',
  ionian: 'wie Dur.',
  dorian: 'Moll mit grosser Sexte.',
  phrygian: 'Moll mit kleiner Sekunde.',
  lydian: 'Dur mit übermässiger Quarte.',
  mixolydian: 'Dur mit kleiner Septime.',
  aeolian: 'wie natürliches Moll.',
  locrian: 'kleine Sekunde und verminderte Quinte.',
};

function scaleLevel(
  level: number,
  title: string,
  concept: string,
  types: readonly ScaleType[],
  hidden = false,
): QuizLevel {
  const options = types.map((t) => ({ id: t, label: SCALE_LABELS[t] }));
  return {
    level,
    title,
    concept,
    generate(rng: Rng, weights) {
      const type = pickWeighted(rng, types, (t) => `scale:${t}`, weights);
      const root = rng.pick(scaleRoots(type));
      const notes = spellScale({ ...root, octave: 4 }, type) as Pitch[];
      const score: ScoreSpec = {
        staves: 'treble',
        time: FOUR_FOUR,
        measures: [0, 4].map((i) => ({
          treble: notes.slice(i, i + 4).map((p) => ({ kind: 'note' as const, pitches: [p], duration: DUR.quarter })),
        })),
      };
      const q: Question = {
        srsKey: `scale:${type}`,
        prompt: hidden ? 'Welche Tonleiter hörst du?' : `Welche Tonleiter ist das? (Grundton ${name(root)})`,
        display: hidden ? 'hidden' : 'show',
        answer: { kind: 'choice', options, correct: type },
        solution: `${SCALE_LABELS[type]} auf ${name(root)}: ${HINTS[type]}`,
      };
      return hidden ? { ...q, score, audio: scoreToAudio(score, 100) } : { ...q, score };
    },
  };
}

export const KEY_LEVELS: readonly QuizLevel[] = [
  keyLevel(
    1,
    'Dur bis 3 Vorzeichen',
    'Die Vorzeichen am Zeilenanfang verraten die Dur-Tonart: das letzte Kreuz ist die Leitton-Stufe, bei b ist das zweitletzte b der Grundton.',
    MAJOR_KEYS.filter((k) => Math.abs(keyFifths(k)) <= 3),
    'Kreuz: letztes Kreuz einen Halbton höher = Grundton. b: vorletztes b = Grundton (F-Dur: ein b).',
  ),
  keyLevel(2, 'Alle Dur-Tonarten', 'Alle 15 Dur-Tonarten am Quintenzirkel, bis zu 7 Vorzeichen.', MAJOR_KEYS),
  level3,
  level4,
  scaleLevel(5, 'Tonleitern', 'Dur und die drei Moll-Formen unterscheiden sich in Terz, Sexte und Septime.', [
    'major',
    'naturalMinor',
    'harmonicMinor',
    'melodicMinor',
  ]),
  scaleLevel(6, 'Kirchentonarten', 'Die sieben Kirchentonarten sind Dur-Tonleitern, die auf einer anderen Stufe beginnen.', [
    'ionian',
    'dorian',
    'phrygian',
    'lydian',
    'mixolydian',
    'aeolian',
    'locrian',
  ]),
  scaleLevel(
    7,
    'Tonleitern nach Gehör',
    'Tonleitern am Klang erkennen: Charakter von Terz, Sexte und Septime hören.',
    ['major', 'harmonicMinor', 'melodicMinor', 'dorian', 'phrygian', 'lydian', 'mixolydian'],
    true,
  ),
];
