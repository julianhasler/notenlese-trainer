import type { NoteName } from '../chord/chord';
import type { Rng } from '../model/rng';
import { DUR, STEPS, type Pitch, type TimeSignature } from '../model/types';
import { tr, type Lang, type Localized } from '../i18n';
import { formatNote } from '../pitch/format';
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
const name = (n: NoteName, lang: Lang): string => formatNote({ ...n, octave: 4 }, lang);
const keyId = (k: Key): string => `${keyFifths(k)}:${k.mode}`;
const keyOption = (k: Key, lang: Lang): QuizOption => ({ id: keyId(k), label: keyName(k, lang) });

const COUNT: Localized[] = [
  { de: 'Ein', en: 'One' },
  { de: 'Zwei', en: 'Two' },
  { de: 'Drei', en: 'Three' },
  { de: 'Vier', en: 'Four' },
  { de: 'Fünf', en: 'Five' },
  { de: 'Sechs', en: 'Six' },
  { de: 'Sieben', en: 'Seven' },
];
/** "Drei Kreuze (Fis, Cis, Gis)" / "Zwei b (B, Es)" / "Keine Vorzeichen"; English "Three sharps (F♯, C♯, G♯)". */
function signatureText(key: Key, lang: Lang): string {
  const acc = keyAccidentals(key);
  if (acc.length === 0) return tr(lang, 'Keine Vorzeichen', 'No sharps or flats');
  const sharps = acc[0]!.alter === 1;
  const one = acc.length === 1;
  const word =
    lang === 'en'
      ? `${sharps ? 'sharp' : 'flat'}${one ? '' : 's'}`
      : sharps
        ? one
          ? 'Kreuz'
          : 'Kreuze'
        : 'b';
  return `${COUNT[acc.length - 1]![lang]} ${word} (${acc.map((a) => name(a, lang)).join(', ')})`;
}

/** "Fis", "Fis und Cis", "Fis, Cis und Gis" / "F♯, C♯, and G♯". */
function listNames(n: string[], lang: Lang): string {
  if (n.length < 2) return n.join('');
  const and = tr(lang, ' und ', lang === 'en' && n.length > 2 ? ', and ' : ' and ');
  return `${n.slice(0, -1).join(', ')}${and}${n[n.length - 1]}`;
}

function keyLevel(
  level: number,
  title: Localized,
  concept: Localized,
  keys: readonly Key[],
  mnemonic?: Localized,
): QuizLevel {
  return {
    level,
    title,
    concept,
    mnemonic,
    generate(rng, weights, lang) {
      const key = pickWeighted(rng, keys, (k) => `key:${keyId(k)}`, weights);
      const correct = keyOption(key, lang);
      const options = withDistractors(rng, correct, keys.map((k) => keyOption(k, lang)), 3);
      return {
        srsKey: `key:${keyId(key)}`,
        prompt: tr(lang, 'Welche Dur-Tonart gehört zu diesen Vorzeichen?', 'Which major key has this key signature?'),
        score: { staves: 'treble', key, measures: [{ treble: [] }] },
        display: 'show',
        answer: { kind: 'choice', options, correct: correct.id },
        solution: `${signatureText(key, lang)}: ${keyName(key, lang)}.`,
      };
    },
  };
}

const level3: QuizLevel = {
  level: 3,
  title: { de: 'Moll-Tonarten', en: 'Minor keys' },
  concept: {
    de: 'Jede Dur-Tonart hat eine parallele Moll-Tonart mit denselben Vorzeichen. Der Grundton liegt eine kleine Terz tiefer.',
    en: 'Every major key has a relative minor with the same key signature. Its tonic is a minor third lower.',
  },
  mnemonic: {
    de: 'Moll-Grundton = Dur-Grundton eine kleine Terz abwärts',
    en: 'Minor tonic = major tonic down a minor third',
  },
  generate(rng, weights, lang) {
    const key = pickWeighted(rng, MINOR_KEYS, (k) => `key:${keyId(k)}`, weights);
    const rel = relativeKey(key);
    const correct = keyOption(key, lang);
    const others = withDistractors(rng, correct, MINOR_KEYS.map((k) => keyOption(k, lang)), 2);
    const options = shuffle(rng, [...others, keyOption(rel, lang)]);
    const chord = spellChord({ ...key.tonic, octave: 4 }, 'minor') as Pitch[];
    return {
      srsKey: `key:${keyId(key)}`,
      prompt: tr(
        lang,
        'Zu diesen Vorzeichen erklingt der Tonika-Dreiklang. Welche Tonart ist es?',
        'Here is a key signature with its tonic triad. Which key is it?',
      ),
      score: {
        staves: 'treble',
        key,
        time: FOUR_FOUR,
        measures: [{ treble: [{ kind: 'note', pitches: chord, duration: DUR.whole }] }],
      },
      display: 'show',
      answer: { kind: 'choice', options, correct: correct.id },
      solution: tr(
        lang,
        `${signatureText(key, lang)} passen zu ${keyName(rel, lang)} und ${keyName(key, lang)}. Der Dreiklang hat eine kleine Terz: ${keyName(key, lang)}.`,
        `${signatureText(key, lang)}: ${keyName(rel, lang)} or ${keyName(key, lang)}. The triad has a minor third, so it is ${keyName(key, lang)}.`,
      ),
    };
  },
};

const LETTERS = (lang: Lang): QuizOption[] =>
  STEPS.map((step) => ({ id: step, label: formatNote({ step, alter: 0, octave: 4 }, lang) }));
const ALL_KEYS: readonly Key[] = [...MAJOR_KEYS, ...MINOR_KEYS];

const level4: QuizLevel = {
  level: 4,
  title: { de: 'Vorzeichen einer Tonart', en: 'Sharps and flats of a key' },
  concept: {
    de: 'Kreuze kommen in der Reihenfolge Fis Cis Gis Dis Ais Eis His, b in der Reihenfolge B Es As Des Ges Ces Fes.',
    en: 'Sharps come in the order F♯ C♯ G♯ D♯ A♯ E♯ B♯, flats in the order B♭ E♭ A♭ D♭ G♭ C♭ F♭.',
  },
  mnemonic: {
    de: 'Fis Cis Gis Dis Ais Eis His / B Es As Des Ges Ces Fes',
    en: 'Sharps: Father Charles Goes Down And Ends Battle. Flats: the same backwards, Battle Ends And Down Goes Charles’ Father.',
  },
  generate(rng, weights, lang) {
    const key = pickWeighted(rng, ALL_KEYS, (k) => `keyacc:${keyId(k)}`, weights);
    const acc = keyAccidentals(key);
    const up = acc[0]?.alter === 1;
    const kind = acc.length === 0 ? null : lang === 'en' ? (up ? 'sharp' : 'flat') : up ? 'erhöht' : 'erniedrigt';
    const k = keyName(key, lang);
    const prompt = kind
      ? tr(lang, `Welche Töne sind in ${k} ${kind}?`, `Which notes are ${kind} in ${k}?`)
      : tr(lang, `Welche Töne haben in ${k} ein Vorzeichen?`, `Which notes have a sharp or flat in ${k}?`);
    return {
      srsKey: `keyacc:${keyId(key)}`,
      prompt,
      display: 'show',
      answer: {
        kind: 'multi',
        options: [...LETTERS(lang), { id: 'none', label: tr(lang, 'Keine', 'None') }],
        correct: acc.length === 0 ? ['none'] : acc.map((a) => a.step),
      },
      solution:
        acc.length === 0
          ? tr(lang, `In ${k} hat kein Ton ein Vorzeichen.`, `In ${k}, no note has a sharp or flat.`)
          : tr(
              lang,
              `In ${k} ${acc.length === 1 ? 'ist' : 'sind'} ${listNames(acc.map((a) => name(a, lang)), lang)} ${kind}.`,
              `In ${k}, ${listNames(acc.map((a) => name(a, lang)), lang)} ${acc.length === 1 ? 'is' : 'are'} ${kind}.`,
            ),
    };
  },
};

const HINTS: Record<ScaleType, Localized> = {
  major: { de: 'Halbtonschritte zwischen 3-4 und 7-8.', en: 'half steps between 3–4 and 7–8.' },
  naturalMinor: { de: 'kleine Terz, kleine Sexte und kleine Septime.', en: 'minor third, minor sixth and minor seventh.' },
  harmonicMinor: { de: 'kleine Sexte und grosse Septime.', en: 'minor sixth and major seventh.' },
  melodicMinor: { de: 'aufwärts grosse Sexte und grosse Septime.', en: 'major sixth and major seventh going up.' },
  ionian: { de: 'wie Dur.', en: 'same as major.' },
  dorian: { de: 'Moll mit grosser Sexte.', en: 'minor with a major sixth.' },
  phrygian: { de: 'Moll mit kleiner Sekunde.', en: 'minor with a minor second.' },
  lydian: { de: 'Dur mit übermässiger Quarte.', en: 'major with an augmented fourth.' },
  mixolydian: { de: 'Dur mit kleiner Septime.', en: 'major with a minor seventh.' },
  aeolian: { de: 'wie natürliches Moll.', en: 'same as natural minor.' },
  locrian: { de: 'kleine Sekunde und verminderte Quinte.', en: 'minor second and diminished fifth.' },
};

function scaleLevel(
  level: number,
  title: Localized,
  concept: Localized,
  types: readonly ScaleType[],
  hidden = false,
): QuizLevel {
  return {
    level,
    title,
    concept,
    generate(rng: Rng, weights, lang) {
      const options = types.map((t) => ({ id: t, label: SCALE_LABELS[t][lang] }));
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
        prompt: hidden
          ? tr(lang, 'Welche Tonleiter hörst du?', 'Which scale do you hear?')
          : tr(lang, `Welche Tonleiter ist das? (Grundton ${name(root, lang)})`, `Which scale is this? (Root ${name(root, lang)})`),
        display: hidden ? 'hidden' : 'show',
        answer: { kind: 'choice', options, correct: type },
        solution: tr(
          lang,
          `${SCALE_LABELS[type].de} auf ${name(root, lang)}: ${HINTS[type].de}`,
          `${SCALE_LABELS[type].en} on ${name(root, lang)}: ${HINTS[type].en}`,
        ),
      };
      return hidden ? { ...q, score, audio: scoreToAudio(score, 100) } : { ...q, score };
    },
  };
}

export const KEY_LEVELS: readonly QuizLevel[] = [
  keyLevel(
    1,
    { de: 'Dur bis 3 Vorzeichen', en: 'Major keys up to 3 sharps or flats' },
    {
      de: 'Die Vorzeichen am Zeilenanfang verraten die Dur-Tonart: das letzte Kreuz ist die Leitton-Stufe, bei b ist das zweitletzte b der Grundton.',
      en: 'The key signature at the start of the line tells you the major key: the last sharp is the leading tone, and with flats the second-to-last flat is the tonic.',
    },
    MAJOR_KEYS.filter((k) => Math.abs(keyFifths(k)) <= 3),
    {
      de: 'Kreuz: letztes Kreuz einen Halbton höher = Grundton. b: vorletztes b = Grundton (F-Dur: ein b).',
      en: 'Sharps: a half step above the last sharp is the tonic. Flats: the second-to-last flat is the tonic (F major: one flat).',
    },
  ),
  keyLevel(
    2,
    { de: 'Alle Dur-Tonarten', en: 'All major keys' },
    {
      de: 'Alle 15 Dur-Tonarten am Quintenzirkel, bis zu 7 Vorzeichen.',
      en: 'All 15 major keys around the circle of fifths, up to 7 sharps or flats.',
    },
    MAJOR_KEYS,
  ),
  level3,
  level4,
  scaleLevel(
    5,
    { de: 'Tonleitern', en: 'Scales' },
    {
      de: 'Dur und die drei Moll-Formen unterscheiden sich in Terz, Sexte und Septime.',
      en: 'Major and the three forms of minor differ in the third, sixth and seventh.',
    },
    ['major', 'naturalMinor', 'harmonicMinor', 'melodicMinor'],
  ),
  scaleLevel(
    6,
    { de: 'Kirchentonarten', en: 'Modes' },
    {
      de: 'Die sieben Kirchentonarten sind Dur-Tonleitern, die auf einer anderen Stufe beginnen.',
      en: 'The seven modes are major scales that start on a different degree.',
    },
    ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian'],
  ),
  scaleLevel(
    7,
    { de: 'Tonleitern nach Gehör', en: 'Scales by ear' },
    {
      de: 'Tonleitern am Klang erkennen: Charakter von Terz, Sexte und Septime hören.',
      en: 'Recognize scales by sound: listen for the character of the third, sixth and seventh.',
    },
    ['major', 'harmonicMinor', 'melodicMinor', 'dorian', 'phrygian', 'lydian', 'mixolydian'],
    true,
  ),
];
