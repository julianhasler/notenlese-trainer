import { diatonicIndex, midiNumber } from '../model/pitch';
import type { Lang, Localized } from '../i18n';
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

export const INTERVAL_NAMES: Record<number, Localized> = {
  1: { de: 'Prime', en: 'unison' },
  2: { de: 'Sekunde', en: 'second' },
  3: { de: 'Terz', en: 'third' },
  4: { de: 'Quarte', en: 'fourth' },
  5: { de: 'Quinte', en: 'fifth' },
  6: { de: 'Sexte', en: 'sixth' },
  7: { de: 'Septime', en: 'seventh' },
  8: { de: 'Oktave', en: 'octave' },
};

/** Adjective forms: German inflected ("grosse Terz"), English plain ("major third"). */
const QUALITY_NAMES: Record<Quality, Localized> = {
  P: { de: 'reine', en: 'perfect' },
  M: { de: 'grosse', en: 'major' },
  m: { de: 'kleine', en: 'minor' },
  d: { de: 'verminderte', en: 'diminished' },
  A: { de: 'übermässige', en: 'augmented' },
};

/** "grosse Terz" / "major third"; English unison and octave keep "perfect". */
export function formatInterval(
  iv: Pick<Interval, 'simple' | 'quality'>,
  withQuality = true,
  lang: Lang = 'de',
): string {
  const name = INTERVAL_NAMES[iv.simple]?.[lang] ?? `${iv.simple}`;
  return withQuality ? `${QUALITY_NAMES[iv.quality][lang]} ${name}` : name;
}

/** Short code like "m3", "P5", "A4" – used as SRS key and answer id. */
export function intervalCode(iv: Pick<Interval, 'simple' | 'quality'>): string {
  return `${iv.quality}${iv.simple}`;
}
