import { chordName, spellChord, type NoteName } from '../chord/chord';
import { midiNumber } from '../model/pitch';
import { DUR, STEPS, type Pitch, type TimeSignature } from '../model/types';
import { formatGerman } from '../pitch/format';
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
const German = (n: NoteName): string => formatGerman({ ...n, octave: 4 });
const note = (pitches: Pitch[], duration: number): ScoreEvent => ({ kind: 'note', pitches, duration });
const tonesOf = (c: Pick<DiatonicChord, 'root' | 'quality'>): NoteName[] =>
  spellChord({ ...c.root, octave: 4 }, c.quality)!.map(({ step, alter }) => ({ step, alter }));
/** Bass pitch in octave 3 (Cb3–B#3 = B2–C4), inside the bass staff range. */
const bassPitch = (n: NoteName): Pitch => ({ ...n, octave: 3 });

function numeralLevel(level: number, title: string, concept: string, sevenths: boolean, keys: readonly Key[]): QuizLevel {
  return {
    level,
    title,
    concept,
    generate(rng, weights) {
      const key = rng.pick(keys);
      const chords = sevenths ? diatonicSevenths(key) : diatonicTriads(key);
      const chord = pickWeighted(rng, chords, (c) => `numeral:${key.mode}:${c.numeral}`, weights);
      const tones = tonesOf(chord);
      const inversion = rng.int(tones.length);
      const upper = rng.pick(closeVoicings(tones.filter((_, i) => i !== inversion)));
      const options: QuizOption[] = chords.map((c) => ({ id: c.numeral, label: c.numeral }));
      return {
        srsKey: `numeral:${key.mode}:${chord.numeral}`,
        prompt: `Welche Stufe in ${keyName(key)}?`,
        score: {
          staves: 'grand',
          key,
          time: FOUR_FOUR,
          measures: [{ treble: [note(upper, DUR.whole)], bass: [note([bassPitch(tones[inversion]!)], DUR.whole)] }],
        },
        display: 'show',
        answer: { kind: 'choice', options, correct: chord.numeral },
        solution: `Das ist die ${ROMAN[chord.degree]}. Stufe in ${keyName(key)}: ${chordName(chord)} (${chord.numeral}).`,
      };
    },
  };
}

const CADENCES: readonly Cadence[] = ['authentic', 'plagal', 'half', 'deceptive'];
const CADENCE_OPTIONS: QuizOption[] = CADENCES.map((c) => ({ id: c, label: CADENCE_LABELS[c] }));
const PRE = [0, 3, 1, 5]; // I, IV, ii, vi

function cadenceLevel(level: number, title: string, concept: string, hidden: boolean): QuizLevel {
  return {
    level,
    title,
    concept,
    generate(rng, weights) {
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
        prompt: hidden ? 'Welchen Schluss hörst du?' : `Welcher Schluss steht hier in ${keyName(key)}?`,
        score,
        display: hidden ? 'hidden' : 'show',
        answer: { kind: 'choice', options: CADENCE_OPTIONS, correct: type },
        solution: `${numerals[a]}–${numerals[b]}: ${CADENCE_LABELS[type]}.`,
      };
      return hidden ? { ...q, audio: scoreToAudio(score, 72) } : q;
    },
  };
}

const TRIAD_FIGURES: Figures[] = ['', '6', '6/4'];
const SEVENTH_FIGURES: Figures[] = ['7', '6/5', '4/3', '4/2'];
const INVERSION_NAMES = ['Grundstellung', '1. Umkehrung', '2. Umkehrung', '3. Umkehrung'];

const figuredBass: QuizLevel = {
  level: 6,
  title: 'Generalbass',
  concept:
    'Ziffern über dem Bass zeigen die Intervalle des Akkords: ohne Ziffer Grundstellung, 6 Sextakkord, 6/4 Quartsextakkord; 7, 6/5, 4/3 und 4/2 sind Septakkorde.',
  mnemonic: '6 = Terz im Bass, 6/4 = Quinte im Bass',
  generate(rng, weights) {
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
    const option = (c: Pick<DiatonicChord, 'root' | 'quality'>): QuizOption => ({ id: chordName(c), label: chordName(c) });
    const all = [...diatonicTriads(key), ...diatonicSevenths(key)];
    const correct = option(chord);
    // distractors: first the other diatonic chords that contain the bass note, then any diatonic chord
    const near = withDistractors(rng, correct, all.filter((c) => isChordTone(bass, c)).map(option), 3).filter((o) => o !== correct);
    const rest = all.map(option).filter((o) => !near.some((n) => n.id === o.id));
    const far = withDistractors(rng, correct, rest, 3 - near.length).filter((o) => o !== correct);
    const options = shuffle(rng, [correct, ...near, ...far]);
    return {
      srsKey: `figures:${figures}`,
      prompt: `Welcher Akkord steht über diesem Bass in ${keyName(key)}?`,
      score: {
        staves: 'bass',
        key,
        time: FOUR_FOUR,
        measures: [{ bass: [{ ...note([bassPitch(bass)], DUR.whole), ...(figures ? { annotation: figures } : {}) }] }],
      },
      display: 'show',
      answer: { kind: 'choice', options, correct: correct.id },
      solution: `Bass ${German(bass)} ${figures ? `mit ${figures}` : 'ohne Ziffern'}: ${chordName(chord)}, ${INVERSION_NAMES[inversion]}.`,
    };
  },
};

const NCTS: readonly NonChordTone[] = ['passing', 'neighbor', 'suspension'];
const NCT_OPTIONS: QuizOption[] = NCTS.map((t) => ({ id: t, label: NCT_LABELS[t] }));
const NCT_HINTS: Record<NonChordTone, string> = {
  passing: 'verbindet zwei Akkordtöne stufenweise.',
  neighbor: 'verlässt einen Akkordton stufenweise und kehrt zu ihm zurück.',
  suspension: 'steht auf der betonten Zählzeit anstelle eines Akkordtons und löst sich stufenweise abwärts auf.',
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
  title: 'Harmoniefremde Töne',
  concept:
    'Töne, die nicht zum Akkord gehören: der Durchgangston verbindet zwei Akkordtöne, die Wechselnote pendelt um einen Akkordton, der Vorhalt verzögert einen Akkordton auf der betonten Zeit.',
  generate(rng, weights) {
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
      prompt: 'Klicke den harmoniefremden Ton an und bestimme ihn.',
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
        followUp: { options: NCT_OPTIONS, correct: type },
      },
      solution: `Akkord ${chordName(chord)}. ${NCT_LABELS[type]} ${German(mel[k]!)}: ${NCT_HINTS[type]}`,
    };
  },
};

export const HARMONY_LEVELS: readonly QuizLevel[] = [
  numeralLevel(1, 'Stufen in Dur', 'Jede Tonleiterstufe trägt einen Dreiklang. In Dur sind I, IV und V Dur, ii, iii und vi Moll, vii° vermindert.', false, MAJOR),
  numeralLevel(2, 'Stufen in Moll', 'In Moll sind i und iv Moll, III und VI Dur. V und vii° nehmen den Leitton aus harmonisch Moll.', false, MINOR),
  numeralLevel(3, 'Septakkorde als Stufen', 'Mit einer Terz mehr wird jede Stufe zum Septakkord: Imaj7, ii7, iii7, IVmaj7, V7, vi7, viiø7.', true, MAJOR),
  cadenceLevel(4, 'Kadenzen', 'Ganzschluss V–I, Plagalschluss IV–I, Halbschluss endet auf V, Trugschluss V–vi.', false),
  cadenceLevel(5, 'Kadenzen hören', 'Die Schlüsse am Klang erkennen: der Trugschluss überrascht, der Halbschluss bleibt offen.', true),
  figuredBass,
  nctLevel,
];
