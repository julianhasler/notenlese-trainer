import { diatonicIndex, fromDiatonicIndex, parsePitch } from '../model/pitch';
import { createRng, weightedIndex, type Rng } from '../model/rng';
import type { Pitch } from '../model/types';
import { computeInterval, intervalCode, type Interval } from './interval';

export type AnswerMode = 'number' | 'quality';
export type IntervalAnswer = { id: string; label: string; group: number };

export type IntervalLevel = {
  level: number;
  title: string;
  concept: string;
  mode: AnswerMode;
  /** Allowed simple numbers. */
  numbers: number[];
  /** For quality mode: allowed quality codes; undefined = all occurring. */
  codes?: string[];
  hidden?: boolean;
  answers: IntervalAnswer[];
};

const NUM_LABEL: Record<number, string> = {
  2: 'Sekunde',
  3: 'Terz',
  4: 'Quarte',
  5: 'Quinte',
  6: 'Sexte',
  7: 'Septime',
  8: 'Oktave',
};

const numberAnswers = (nums: number[]): IntervalAnswer[] =>
  nums.map((n) => ({ id: `${n}`, label: NUM_LABEL[n] as string, group: n }));

const LEVEL3_CODES = ['M2', 'M3', 'P4', 'P5', 'M6', 'M7', 'P8'];
/** All qualities occurring between natural notes from 2nd to octave: 13 answers. */
const LEVEL4_CODES = ['m2', 'M2', 'm3', 'M3', 'P4', 'A4', 'd5', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8'];

const QLABEL: Record<string, string> = {
  P: 'rein',
  M: 'gross',
  m: 'klein',
  d: 'vermindert',
  A: 'übermässig',
};
const SHORT_NUM: Record<number, string> = {
  2: 'Sekunde',
  3: 'Terz',
  4: 'Quarte',
  5: 'Quinte',
  6: 'Sexte',
  7: 'Septime',
  8: 'Oktave',
};
const codeAnswers = (codes: string[]): IntervalAnswer[] =>
  codes.map((c) => {
    const num = Number(c.slice(1));
    return { id: c, label: `${QLABEL[c[0] as string]}e ${SHORT_NUM[num]}`, group: num };
  });

export const INTERVAL_LEVELS: readonly IntervalLevel[] = [
  {
    level: 1,
    title: 'Sekunde bis Quinte',
    concept: 'Abstand zählen: beide Töne mitzählen.',
    mode: 'number',
    numbers: [2, 3, 4, 5],
    answers: numberAnswers([2, 3, 4, 5]),
  },
  {
    level: 2,
    title: 'Sekunde bis Oktave',
    concept: 'Alle Intervalle bis zur Oktave, nur die Zahl.',
    mode: 'number',
    numbers: [2, 3, 4, 5, 6, 7, 8],
    answers: numberAnswers([2, 3, 4, 5, 6, 7, 8]),
  },
  {
    level: 3,
    title: 'Rein und gross',
    concept: 'Jetzt mit Qualität – zunächst nur reine und grosse Intervalle.',
    mode: 'quality',
    numbers: [2, 3, 4, 5, 6, 7, 8],
    codes: LEVEL3_CODES,
    answers: codeAnswers(LEVEL3_CODES),
  },
  {
    level: 4,
    title: 'Alle Qualitäten',
    concept: 'Klein, gross, rein, vermindert, übermässig. Halbtöne E–F und H–C beachten.',
    mode: 'quality',
    numbers: [2, 3, 4, 5, 6, 7, 8],
    codes: LEVEL4_CODES,
    answers: codeAnswers(LEVEL4_CODES),
  },
  {
    level: 5,
    title: 'Gehörtraining',
    concept: 'Nur hören, Noten bleiben verdeckt. Danach aufdecken.',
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
