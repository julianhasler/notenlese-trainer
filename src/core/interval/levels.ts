import { diatonicIndex, fromDiatonicIndex, parsePitch } from '../model/pitch';
import { createRng, weightedIndex, type Rng } from '../model/rng';
import type { Pitch } from '../model/types';
import type { Localized } from '../i18n';
import {
  computeInterval,
  formatInterval,
  intervalCode,
  INTERVAL_NAMES,
  type Interval,
  type Quality,
} from './interval';

export type AnswerMode = 'number' | 'quality';
export type IntervalAnswer = { id: string; label: Localized; group: number };

export type IntervalLevel = {
  level: number;
  title: Localized;
  concept: Localized;
  mode: AnswerMode;
  /** Allowed simple numbers. */
  numbers: number[];
  /** For quality mode: allowed quality codes; undefined = all occurring. */
  codes?: string[];
  hidden?: boolean;
  answers: IntervalAnswer[];
};

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

const numberAnswers = (nums: number[]): IntervalAnswer[] =>
  nums.map((n) => {
    const name = INTERVAL_NAMES[n]!;
    return { id: `${n}`, label: { de: name.de, en: cap(name.en) }, group: n };
  });

const LEVEL3_CODES = ['M2', 'M3', 'P4', 'P5', 'M6', 'M7', 'P8'];
/** All qualities occurring between natural notes from 2nd to octave: 13 answers. */
const LEVEL4_CODES = ['m2', 'M2', 'm3', 'M3', 'P4', 'A4', 'd5', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8'];

const codeAnswers = (codes: string[]): IntervalAnswer[] =>
  codes.map((c) => {
    const iv = { quality: c[0] as Quality, simple: Number(c.slice(1)) };
    return {
      id: c,
      label: { de: formatInterval(iv, true, 'de'), en: cap(formatInterval(iv, true, 'en')) },
      group: iv.simple,
    };
  });

export const INTERVAL_LEVELS: readonly IntervalLevel[] = [
  {
    level: 1,
    title: { de: 'Sekunde bis Quinte', en: 'Second to fifth' },
    concept: {
      de: 'Abstand zählen: beide Töne mitzählen.',
      en: 'Count the distance, including both notes.',
    },
    mode: 'number',
    numbers: [2, 3, 4, 5],
    answers: numberAnswers([2, 3, 4, 5]),
  },
  {
    level: 2,
    title: { de: 'Sekunde bis Oktave', en: 'Second to octave' },
    concept: {
      de: 'Alle Intervalle bis zur Oktave, nur die Zahl.',
      en: 'All intervals up to the octave, number only.',
    },
    mode: 'number',
    numbers: [2, 3, 4, 5, 6, 7, 8],
    answers: numberAnswers([2, 3, 4, 5, 6, 7, 8]),
  },
  {
    level: 3,
    title: { de: 'Rein und gross', en: 'Perfect and major' },
    concept: {
      de: 'Jetzt mit Qualität, zunächst nur reine und grosse Intervalle.',
      en: 'Now with quality, starting with perfect and major intervals only.',
    },
    mode: 'quality',
    numbers: [2, 3, 4, 5, 6, 7, 8],
    codes: LEVEL3_CODES,
    answers: codeAnswers(LEVEL3_CODES),
  },
  {
    level: 4,
    title: { de: 'Alle Qualitäten', en: 'All qualities' },
    concept: {
      de: 'Klein, gross, rein, vermindert, übermässig. Halbtöne E–F und H–C beachten.',
      en: 'Minor, major, perfect, diminished, augmented. Watch the half steps E–F and B–C.',
    },
    mode: 'quality',
    numbers: [2, 3, 4, 5, 6, 7, 8],
    codes: LEVEL4_CODES,
    answers: codeAnswers(LEVEL4_CODES),
  },
  {
    level: 5,
    title: { de: 'Gehörtraining', en: 'Ear training' },
    concept: {
      de: 'Nur hören, Noten bleiben verdeckt. Danach aufdecken.',
      en: 'Listen only, the notes stay hidden until you answer.',
    },
    mode: 'number',
    numbers: [2, 3, 4, 5, 6, 7, 8],
    hidden: true,
    answers: numberAnswers([2, 3, 4, 5, 6, 7, 8]),
  },
];

export const POOL_LOW = parsePitch('C4');
export const POOL_HIGH = parsePitch('A5');

export type IntervalTask = {
  low: Pitch;
  high: Pitch;
  interval: Interval;
  answerId: string;
  srsKey: string;
};

export function answerIdFor(level: IntervalLevel, iv: Interval): string {
  return level.mode === 'number' ? `${iv.simple}` : intervalCode(iv);
}

/** All natural-note pairs in the pool that are valid tasks for the level. */
export function allTasks(level: IntervalLevel): IntervalTask[] {
  const lo = diatonicIndex(POOL_LOW);
  const hi = diatonicIndex(POOL_HIGH);
  const out: IntervalTask[] = [];
  for (let a = lo; a <= hi; a++) {
    for (let b = a + 1; b <= hi; b++) {
      const low = fromDiatonicIndex(a);
      const high = fromDiatonicIndex(b);
      const iv = computeInterval(low, high);
      if (iv.number > 8 || !level.numbers.includes(iv.simple)) continue;
      const code = intervalCode(iv);
      if (level.codes && !level.codes.includes(code)) continue;
      out.push({
        low,
        high,
        interval: iv,
        answerId: answerIdFor(level, iv),
        srsKey: `interval:${code}`,
      });
    }
  }
  return out;
}

/** Weighted pick by SRS weight of the interval type; avoids repeating the previous answer type when possible. */
export function pickTask(
  level: IntervalLevel,
  weights: Readonly<Record<string, number>>,
  previousKey?: string,
  rng: Rng = createRng(),
): IntervalTask {
  const tasks = allTasks(level);
  const keys = [...new Set(tasks.map((t) => t.srsKey))];
  const candidates = keys.length > 1 && previousKey ? keys.filter((k) => k !== previousKey) : keys;
  const key = candidates[
    weightedIndex(
      rng,
      candidates.map((k) => weights[k] ?? 2),
    )
  ] as string;
  return rng.pick(tasks.filter((t) => t.srsKey === key));
}
