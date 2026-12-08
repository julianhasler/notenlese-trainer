import { diatonicIndex, midiNumber } from '../model/pitch';
import type { Pitch } from '../model/types';

export type Quality = 'P' | 'M' | 'm' | 'd' | 'A';
export type Interval = {
  /** Diatonic number, 1 = unison, 8 = octave, >8 compound. */
  number: number;
  /** 1–8 (octave stays 8). */
  simple: number;
  quality: Quality;
};

const REF: Record<number, number> = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11, 8: 12 };
const PERFECT = new Set([1, 4, 5, 8]);

/** General interval computation (works with accidentals), SPEC §6. */
export function computeInterval(a: Pitch, b: Pitch): Interval {
  const number = Math.abs(diatonicIndex(b) - diatonicIndex(a)) + 1;
  const simpleRaw = ((number - 1) % 7) + 1;
  const simple = number > 1 && simpleRaw === 1 ? 8 : simpleRaw;
  const rawSemis = Math.abs(midiNumber(b) - midiNumber(a));
  let semis = rawSemis % 12;
  if (simple === 8 && semis === 0 && rawSemis > 0) semis = 12;
  const diff = semis - (REF[simple] as number);
  let quality: Quality;
  if (PERFECT.has(simple)) {
    quality = diff === 0 ? 'P' : diff < 0 ? 'd' : 'A';
  } else {
    quality = diff === 0 ? 'M' : diff === -1 ? 'm' : diff <= -2 ? 'd' : 'A';
  }
  return { number, simple, quality };
}

export const INTERVAL_NAMES: Record<number, string> = {
  1: 'Prime',
  2: 'Sekunde',
  3: 'Terz',
  4: 'Quarte',
  5: 'Quinte',
  6: 'Sexte',
  7: 'Septime',
  8: 'Oktave',
};

const QUALITY_NAMES: Record<Quality, string> = {
  P: 'reine',
  M: 'grosse',
  m: 'kleine',
  d: 'verminderte',
  A: 'übermässige',
};

export function formatInterval(
  iv: Pick<Interval, 'simple' | 'quality'>,
  withQuality = true,
): string {
  const name = INTERVAL_NAMES[iv.simple] ?? `${iv.simple}`;
  return withQuality ? `${QUALITY_NAMES[iv.quality]} ${name}` : name;
}

/** Short code like "m3", "P5", "A4" – used as SRS key and answer id. */
export function intervalCode(iv: Pick<Interval, 'simple' | 'quality'>): string {
  return `${iv.quality}${iv.simple}`;
}
