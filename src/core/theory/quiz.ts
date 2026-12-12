import type { Lang, Localized } from '../i18n';
import type { Pitch, TimeSignature, Ticks } from '../model/types';
import { weightedIndex, type Rng } from '../model/rng';
import type { Key } from './keys';

export type Staff = 'treble' | 'bass';
export type ScoreEvent =
  | { kind: 'note'; pitches: Pitch[]; duration: Ticks; tiedFromPrevious?: boolean; annotation?: string }
  | { kind: 'rest'; duration: Ticks };
export type ScoreMeasure = { treble?: ScoreEvent[]; bass?: ScoreEvent[] };
export type ScoreSpec = {
  staves: Staff | 'grand';
  key?: Key;
  time?: TimeSignature;
  measures: ScoreMeasure[];
};
export type NoteRef = { measure: number; staff: Staff; index: number };
export type AudioSpec = {
  bpm: number;
  notes: { tick: number; pitches: Pitch[]; durationTicks: Ticks }[];
};
export type QuizOption = { id: string; label: string };
export type QuizAnswer =
  | { kind: 'choice'; options: QuizOption[]; correct: string }
  | { kind: 'multi'; options: QuizOption[]; correct: string[] }
  | { kind: 'note'; correct: NoteRef; followUp?: { options: QuizOption[]; correct: string } };
export type GivenAnswer =
  | { kind: 'choice'; id: string }
  | { kind: 'multi'; ids: string[] }
  | { kind: 'note'; ref: NoteRef; followUp?: string };
export type Question = {
  srsKey: string;
  prompt: string;
  score?: ScoreSpec;
  display: 'show' | 'flash' | 'hidden';
  flashMs?: number;
  audio?: AudioSpec;
  answer: QuizAnswer;
  solution: string;
};
export type QuizLevel = {
  level: number;
  title: Localized;
  concept: Localized;
  mnemonic?: Localized;
  /** Prompt, solution and option labels come in `lang`. */
  generate(rng: Rng, weights: Record<string, number>, lang: Lang): Question;
};

const sameRef = (a: NoteRef, b: NoteRef): boolean =>
  a.measure === b.measure && a.staff === b.staff && a.index === b.index;

export function isCorrect(q: Question, given: GivenAnswer): boolean {
  const a = q.answer;
  if (a.kind === 'choice') return given.kind === 'choice' && given.id === a.correct;
  if (a.kind === 'multi') {
    if (given.kind !== 'multi') return false;
    const ids = new Set(given.ids);
    return ids.size === a.correct.length && a.correct.every((c) => ids.has(c));
  }
  if (given.kind !== 'note' || !sameRef(a.correct, given.ref)) return false;
  return !a.followUp || given.followUp === a.followUp.correct;
}

/** Flattens a score to timed notes; ties extend the previous note on the same staff. */
export function scoreToAudio(spec: ScoreSpec, bpm: number): AudioSpec {
  const notes: AudioSpec['notes'] = [];
  for (const staff of ['treble', 'bass'] as const) {
    let tick = 0;
    let last: AudioSpec['notes'][number] | undefined;
    for (const m of spec.measures) {
      for (const e of m[staff] ?? []) {
        if (e.kind === 'note') {
          if (e.tiedFromPrevious && last) last.durationTicks += e.duration;
          else notes.push((last = { tick, pitches: e.pitches, durationTicks: e.duration }));
        }
        tick += e.duration;
      }
    }
  }
  return { bpm, notes: notes.sort((a, b) => a.tick - b.tick) };
}

function checkOptions(options: QuizOption[], correct: string[], what: string): string[] {
  const errors: string[] = [];
  if (new Set(options.map((o) => o.id)).size !== options.length) errors.push(`${what}: duplicate option ids`);
  if (new Set(options.map((o) => o.label)).size !== options.length) errors.push(`${what}: duplicate option labels`);
  for (const c of correct) if (!options.some((o) => o.id === c)) errors.push(`${what}: correct id "${c}" missing`);
  return errors;
}

/** Returns a list of problems; empty means the question is valid. */
export function validateQuestion(q: Question): string[] {
  const a = q.answer;
  const errors: string[] = [];
  if (a.kind === 'choice') errors.push(...checkOptions(a.options, [a.correct], 'options'));
  else if (a.kind === 'multi') errors.push(...checkOptions(a.options, a.correct, 'options'));
  else {
    const e = q.score?.measures[a.correct.measure]?.[a.correct.staff]?.[a.correct.index];
    if (e?.kind !== 'note') errors.push('note answer: ref not in score');
    if (a.followUp) errors.push(...checkOptions(a.followUp.options, [a.followUp.correct], 'followUp'));
  }
  if (q.display === 'flash' && !((q.flashMs ?? 0) > 0)) errors.push('flash needs flashMs > 0');
  if (q.display === 'hidden' && !q.audio) errors.push('hidden needs audio');
  if (q.display === 'hidden' && !q.score) errors.push('hidden needs score');
  const pitches: Pitch[] = [
    ...(q.score?.measures.flatMap((m) =>
      [...(m.treble ?? []), ...(m.bass ?? [])].flatMap((e) => (e.kind === 'note' ? e.pitches : [])),
    ) ?? []),
    ...(q.audio?.notes.flatMap((n) => n.pitches) ?? []),
  ];
  if (pitches.some((p) => p.alter < -1 || p.alter > 1)) errors.push('pitch with double accidental');
  return errors;
}

export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** `correct` plus up to `count` distractors from `pool`, shuffled, unique by id and label. */
export function withDistractors(
  rng: Rng,
  correct: QuizOption,
  pool: QuizOption[],
  count: number,
): QuizOption[] {
  const ids = new Set([correct.id]);
  const labels = new Set([correct.label]);
  const picked: QuizOption[] = [];
  for (const o of shuffle(rng, pool)) {
    if (picked.length >= count) break;
    if (ids.has(o.id) || labels.has(o.label)) continue;
    ids.add(o.id);
    labels.add(o.label);
    picked.push(o);
  }
  return shuffle(rng, [correct, ...picked]);
}

/** SRS-weighted pick; a missing weight counts as 2. */
export function pickWeighted<T>(
  rng: Rng,
  items: readonly T[],
  keyOf: (t: T) => string,
  weights: Record<string, number>,
): T {
  return items[weightedIndex(rng, items.map((t) => weights[keyOf(t)] ?? 2))] as T;
}
