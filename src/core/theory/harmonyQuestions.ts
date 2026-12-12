import { chordName, spellChord, type NoteName } from '../chord/chord';
import { midiNumber } from '../model/pitch';
import { DUR, STEPS, type Pitch, type TimeSignature } from '../model/types';
import { tr, type Lang, type Localized } from '../i18n';
import { formatNote } from '../pitch/format';
import {
  CADENCE_LABELS,
  closeVoicings,
  diatonicSevenths,
  diatonicTriads,
  isChordTone,
  NCT_LABELS,
  realizeFigures,
  voiceProgression,
  type Cadence,
  type DiatonicChord,
  type Figures,
  type NonChordTone,
} from './harmony';
import { alterInKey, keyFifths, keyName, MAJOR_KEYS, MINOR_KEYS, type Key } from './keys';
import {
  pickWeighted,
  scoreToAudio,
  shuffle,
  withDistractors,
  type Question,
  type QuizLevel,
  type QuizOption,
  type ScoreEvent,
  type ScoreMeasure,
  type ScoreSpec,
} from './quiz';

const FOUR_FOUR: TimeSignature = { beats: 4, beatUnit: 4 };
const MAJOR = MAJOR_KEYS.filter((k) => Math.abs(keyFifths(k)) <= 4);
// ≤ 3 accidentals also keeps out G#, D#, A# minor, which diatonicTriads cannot spell
const MINOR = MINOR_KEYS.filter((k) => Math.abs(keyFifths(k)) <= 3);
const ALL = [...MAJOR, ...MINOR];

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const noteName = (n: NoteName, lang: Lang): string => formatNote({ ...n, octave: 4 }, lang);
const note = (pitches: Pitch[], duration: number): ScoreEvent => ({ kind: 'note', pitches, duration });
const tonesOf = (c: Pick<DiatonicChord, 'root' | 'quality'>): NoteName[] =>
  spellChord({ ...c.root, octave: 4 }, c.quality)!.map(({ step, alter }) => ({ step, alter }));
/** Bass pitch in octave 3 (Cb3–B#3 = B2–C4), inside the bass staff range. */
const bassPitch = (n: NoteName): Pitch => ({ ...n, octave: 3 });

function numeralLevel(level: number, title: Localized, concept: Localized, sevenths: boolean, keys: readonly Key[]): QuizLevel {
  return {
    level,
    title,
    concept,
    generate(rng, weights, lang) {
      const key = rng.pick(keys);
      const chords = sevenths ? diatonicSevenths(key) : diatonicTriads(key);
      const chord = pickWeighted(rng, chords, (c) => `numeral:${key.mode}:${c.numeral}`, weights);
      const tones = tonesOf(chord);
      const inversion = rng.int(tones.length);
      const upper = rng.pick(closeVoicings(tones.filter((_, i) => i !== inversion)));
      const options: QuizOption[] = chords.map((c) => ({ id: c.numeral, label: c.numeral }));
      return {
        srsKey: `numeral:${key.mode}:${chord.numeral}`,
        prompt: tr(lang, `Welche Stufe in ${keyName(key, lang)}?`, `Which degree in ${keyName(key, lang)}?`),
        score: {
          staves: 'grand',
          key,
          time: FOUR_FOUR,
          measures: [{ treble: [note(upper, DUR.whole)], bass: [note([bassPitch(tones[inversion]!)], DUR.whole)] }],
        },
        display: 'show',
        answer: { kind: 'choice', options, correct: chord.numeral },
        solution: tr(
          lang,
          `Das ist die ${ROMAN[chord.degree]}. Stufe in ${keyName(key, lang)}: ${chordName(chord, lang)} (${chord.numeral}).`,
          `This is degree ${ROMAN[chord.degree]} in ${keyName(key, lang)}: ${chordName(chord, lang)} (${chord.numeral}).`,
        ),
      };
    },
  };
}

const CADENCES: readonly Cadence[] = ['authentic', 'plagal', 'half', 'deceptive'];
const cadenceOptions = (lang: Lang): QuizOption[] => CADENCES.map((c) => ({ id: c, label: CADENCE_LABELS[c][lang] }));
const PRE = [0, 3, 1, 5]; // I, IV, ii, vi

function cadenceLevel(level: number, title: Localized, concept: Localized, hidden: boolean): QuizLevel {
  return {
    level,
    title,
    concept,
    generate(rng, weights, lang) {
      const type = pickWeighted(rng, CADENCES, (c) => `cadence:${c}`, weights);
      const key = rng.pick(ALL);
      // hidden progressions start on I as a tonal anchor, so I is kept out of the rest
      const pre = hidden ? PRE.filter((d) => d !== 0) : PRE;
      const degrees =
        type === 'authentic' ? [4, 0] : type === 'plagal' ? [3, 0] : type === 'deceptive' ? [4, 5] : [rng.pick(pre), 4];
      const count = 3 + rng.int(2);
      while (degrees.length < count - (hidden ? 1 : 0)) degrees.unshift(rng.pick(pre.filter((d) => d !== degrees[0])));
      if (hidden) degrees.unshift(0);
      const chords = voiceProgression(key, degrees);
      // half notes, two per bar; an odd last chord fills its bar as a whole note
      const measures: ScoreMeasure[] = [];
      for (let i = 0; i < chords.length; i += 2) {
        const bar = chords.slice(i, i + 2);
        const dur = bar.length === 2 ? DUR.half : DUR.whole;
        measures.push({
          treble: bar.map((c) => note(c.slice(1), dur)),
          bass: bar.map((c) => note([c[0]!], dur)),
        });
      }
      const score: ScoreSpec = { staves: 'grand', key, time: FOUR_FOUR, measures };
      const numerals = diatonicTriads(key).map((c) => c.numeral);
      const [a, b] = degrees.slice(-2) as [number, number];
      const q: Question = {
        srsKey: `cadence:${type}`,
        prompt: hidden
          ? tr(lang, 'Welchen Schluss hörst du?', 'Which cadence do you hear?')
          : tr(lang, `Welcher Schluss steht hier in ${keyName(key, lang)}?`, `Which cadence is this, in ${keyName(key, lang)}?`),
        score,
        display: hidden ? 'hidden' : 'show',
        answer: { kind: 'choice', options: cadenceOptions(lang), correct: type },
        solution: `${numerals[a]}–${numerals[b]}: ${CADENCE_LABELS[type][lang]}.`,
      };
      return hidden ? { ...q, audio: scoreToAudio(score, 72) } : q;
    },
  };
}

const TRIAD_FIGURES: Figures[] = ['', '6', '6/4'];
const SEVENTH_FIGURES: Figures[] = ['7', '6/5', '4/3', '4/2'];
const INVERSION_NAMES: Localized[] = [
  { de: 'Grundstellung', en: 'root position' },
  { de: '1. Umkehrung', en: 'first inversion' },
  { de: '2. Umkehrung', en: 'second inversion' },
  { de: '3. Umkehrung', en: 'third inversion' },
];

const figuredBass: QuizLevel = {
  level: 6,
  title: { de: 'Generalbass', en: 'Figured bass' },
  concept: {
    de: 'Ziffern über dem Bass zeigen die Intervalle des Akkords: ohne Ziffer Grundstellung, 6 Sextakkord, 6/4 Quartsextakkord; 7, 6/5, 4/3 und 4/2 sind Septakkorde.',
    en: 'Figures above the bass show the intervals of the chord: no figure means root position, 6 first inversion, 6/4 second inversion; 7, 6/5, 4/3 and 4/2 are seventh chords.',
  },
  mnemonic: { de: '6 = Terz im Bass, 6/4 = Quinte im Bass', en: '6 = third in the bass, 6/4 = fifth in the bass' },
  generate(rng, weights, lang) {
    const figures = pickWeighted(rng, [...TRIAD_FIGURES, ...SEVENTH_FIGURES], (f) => `figures:${f}`, weights);
    const key = rng.pick(ALL);
    const seventh = SEVENTH_FIGURES.includes(figures);
    const inversion = (seventh ? SEVENTH_FIGURES : TRIAD_FIGURES).indexOf(figures);
    // A bare bass means the chord of the key signature; a raised minor leading tone would need an
    // accidental figure, so it may only appear in the bass itself.
    const source = rng.pick(
      (seventh ? diatonicSevenths(key) : diatonicTriads(key)).filter((c) =>
        tonesOf(c).every((t, i) => i === inversion || t.alter === alterInKey(t.step, key)),
      ),
    );
    const bass = tonesOf(source)[inversion]!;
    const chord = realizeFigures(key, bass, figures);
    const option = (c: Pick<DiatonicChord, 'root' | 'quality'>): QuizOption => ({ id: chordName(c, lang), label: chordName(c, lang) });
    const all = [...diatonicTriads(key), ...diatonicSevenths(key)];
    const correct = option(chord);
    // distractors: first the other diatonic chords that contain the bass note, then any diatonic chord
    const near = withDistractors(rng, correct, all.filter((c) => isChordTone(bass, c)).map(option), 3).filter((o) => o !== correct);
    const rest = all.map(option).filter((o) => !near.some((n) => n.id === o.id));
    const far = withDistractors(rng, correct, rest, 3 - near.length).filter((o) => o !== correct);
    const options = shuffle(rng, [correct, ...near, ...far]);
    return {
      srsKey: `figures:${figures}`,
      prompt: tr(
        lang,
        `Welcher Akkord steht über diesem Bass in ${keyName(key, lang)}?`,
        `Which chord sits on this bass in ${keyName(key, lang)}?`,
      ),
      score: {
        staves: 'bass',
        key,
        time: FOUR_FOUR,
        measures: [{ bass: [{ ...note([bassPitch(bass)], DUR.whole), ...(figures ? { annotation: figures } : {}) }] }],
      },
      display: 'show',
      answer: { kind: 'choice', options, correct: correct.id },
      solution: tr(
        lang,
        `Bass ${noteName(bass, lang)} ${figures ? `mit ${figures}` : 'ohne Ziffern'}: ${chordName(chord, lang)}, ${INVERSION_NAMES[inversion]!.de}.`,
        `Bass ${noteName(bass, lang)} ${figures ? `with ${figures}` : 'without figures'}: ${chordName(chord, lang)}, ${INVERSION_NAMES[inversion]!.en}.`,
      ),
    };
  },
};

const NCTS: readonly NonChordTone[] = ['passing', 'neighbor', 'suspension'];
const nctOptions = (lang: Lang): QuizOption[] => NCTS.map((t) => ({ id: t, label: NCT_LABELS[t][lang] }));
const NCT_HINTS: Record<NonChordTone, Localized> = {
  passing: { de: 'verbindet zwei Akkordtöne stufenweise.', en: 'connects two chord tones by step.' },
  neighbor: {
    de: 'verlässt einen Akkordton stufenweise und kehrt zu ihm zurück.',
    en: 'steps away from a chord tone and returns to it.',
  },
  suspension: {
    de: 'steht auf der betonten Zählzeit anstelle eines Akkordtons und löst sich stufenweise abwärts auf.',
    en: 'takes the place of a chord tone on the strong beat and resolves down by step.',
  },
};
const Q = DUR.quarter;
const E = DUR.eighth;
const RHYTHMS = [
  [Q, Q, Q, Q],
  [Q, E, E, Q, Q],
  [Q, Q, E, E, Q],
  [E, E, Q, Q, Q],
  [Q, E, E, E, E, Q],
  [E, E, E, E, Q, Q],
];

const nctLevel: QuizLevel = {
  level: 7,
  title: { de: 'Harmoniefremde Töne', en: 'Non-chord tones' },
  concept: {
    de: 'Töne, die nicht zum Akkord gehören: der Durchgangston verbindet zwei Akkordtöne, die Wechselnote pendelt um einen Akkordton, der Vorhalt verzögert einen Akkordton auf der betonten Zeit.',
    en: 'Notes that are not part of the chord: a passing tone connects two chord tones, a neighbour tone swings around a chord tone, a suspension delays a chord tone on the strong beat.',
  },
  generate(rng, weights, lang) {
    const type = pickWeighted(rng, NCTS, (t) => `nct:${t}`, weights);
    const key = rng.pick(ALL);
    // only major/minor triads made of key-signature notes, so every step uses the signature
    const chord = rng.pick(
      diatonicTriads(key).filter(
        (c) => (c.quality === 'major' || c.quality === 'minor') && tonesOf(c).every((t) => t.alter === alterInKey(t.step, key)),
      ),
    );
    const at = (d: number): Pitch => {
      const step = STEPS[((d % 7) + 7) % 7]!;
      return { step, alter: alterInKey(step, key), octave: Math.floor(d / 7) };
    };
    const inRange = (d: number) => midiNumber(at(d)) >= 60 && midiNumber(at(d)) <= 79;
    const cts = Array.from({ length: 14 }, (_, i) => 28 + i).filter((d) => inRange(d) && isChordTone(at(d), chord));
    const ct = new Set(cts);

    const rhythm = rng.pick(type === 'suspension' ? RHYTHMS.filter((r) => r[0] === Q) : RHYTHMS);
    // passing and neighbour notes stay off beats 1 and 3, where the level defines a suspension
    const onset = (i: number) => rhythm.slice(0, i).reduce((a, b) => a + b, 0);
    const k = type === 'suspension' ? 0 : rng.pick(rhythm.slice(1, -1).map((_, i) => i + 1).filter((i) => onset(i) % 960 !== 0));
    // fixed notes around the non-chord tone: [first index, diatonic positions]
    let fixed: number[];
    if (type === 'suspension') {
      fixed = rng.pick(cts.filter((d) => inRange(d + 1)).map((d) => [d + 1, d]));
    } else if (type === 'neighbor') {
      fixed = rng.pick(cts.flatMap((d) => [d - 1, d + 1].filter(inRange).map((n) => [d, n, d])));
    } else {
      const pairs = cts.filter((d) => ct.has(d + 2)).map((d) => [d, d + 1, d + 2]);
      fixed = rng.pick(pairs.flatMap((p) => [p, [...p].reverse()]));
    }
    const start = type === 'suspension' ? 0 : k - 1;
    const line: number[] = [];
    fixed.forEach((d, i) => (line[start + i] = d));
    const near = (d: number) => rng.pick(cts.filter((c) => c !== d && Math.abs(c - d) <= 4));
    for (let i = start - 1; i >= 0; i--) line[i] = near(line[i + 1]!);
    for (let i = start + fixed.length; i < rhythm.length; i++) line[i] = near(line[i - 1]!);

    const mel = line.map(at);
    const high = spellChord({ ...chord.root, octave: 3 }, chord.quality)!;
    const bassChord = midiNumber(high[2]!) <= 60 ? high : spellChord({ ...chord.root, octave: 2 }, chord.quality)!;
    return {
      srsKey: `nct:${type}`,
      prompt: tr(lang, 'Klicke den harmoniefremden Ton an und bestimme ihn.', 'Click the non-chord tone and name its type.'),
      score: {
        staves: 'grand',
        key,
        time: FOUR_FOUR,
        measures: [
          {
            treble: mel.map((p, i) => note([p], rhythm[i]!)),
            bass: [note(bassChord, DUR.whole)],
          },
        ],
      },
      display: 'show',
      answer: {
        kind: 'note',
        correct: { measure: 0, staff: 'treble', index: k },
        followUp: { options: nctOptions(lang), correct: type },
      },
      solution: tr(
        lang,
        `Akkord ${chordName(chord, lang)}. ${NCT_LABELS[type].de} ${noteName(mel[k]!, lang)}: ${NCT_HINTS[type].de}`,
        `Chord: ${chordName(chord, lang)}. ${NCT_LABELS[type].en} ${noteName(mel[k]!, lang)}: ${NCT_HINTS[type].en}`,
      ),
    };
  },
};

export const HARMONY_LEVELS: readonly QuizLevel[] = [
  numeralLevel(
    1,
    { de: 'Stufen in Dur', en: 'Degrees in major' },
    {
      de: 'Jede Tonleiterstufe trägt einen Dreiklang. In Dur sind I, IV und V Dur, ii, iii und vi Moll, vii° vermindert.',
      en: 'Every scale degree carries a triad. In major, I, IV and V are major, ii, iii and vi minor, vii° diminished.',
    },
    false,
    MAJOR,
  ),
  numeralLevel(
    2,
    { de: 'Stufen in Moll', en: 'Degrees in minor' },
    {
      de: 'In Moll sind i und iv Moll, III und VI Dur. V und vii° nehmen den Leitton aus harmonisch Moll.',
      en: 'In minor, i and iv are minor, III and VI major. V and vii° take the leading tone from harmonic minor.',
    },
    false,
    MINOR,
  ),
  numeralLevel(
    3,
    { de: 'Septakkorde als Stufen', en: 'Seventh chords on each degree' },
    {
      de: 'Mit einer Terz mehr wird jede Stufe zum Septakkord: Imaj7, ii7, iii7, IVmaj7, V7, vi7, viiø7.',
      en: 'Add one more third and every degree becomes a seventh chord: Imaj7, ii7, iii7, IVmaj7, V7, vi7, viiø7.',
    },
    true,
    MAJOR,
  ),
  cadenceLevel(
    4,
    { de: 'Kadenzen', en: 'Cadences' },
    {
      de: 'Ganzschluss V–I, Plagalschluss IV–I, Halbschluss endet auf V, Trugschluss V–vi.',
      en: 'Authentic cadence V–I, plagal cadence IV–I, a half cadence ends on V, deceptive cadence V–vi.',
    },
    false,
  ),
  cadenceLevel(
    5,
    { de: 'Kadenzen hören', en: 'Cadences by ear' },
    {
      de: 'Die Schlüsse am Klang erkennen: der Trugschluss überrascht, der Halbschluss bleibt offen.',
      en: 'Recognize cadences by sound: the deceptive cadence surprises, the half cadence stays open.',
    },
    true,
  ),
  figuredBass,
  nctLevel,
];
