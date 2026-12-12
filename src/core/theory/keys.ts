import { transpose, type NoteName } from '../chord/chord';
import type { Alter, Step } from '../model/types';
import type { Lang } from '../i18n';
import { formatNote } from '../pitch/format';

export type Mode = 'major' | 'minor';
export type Key = { tonic: NoteName; mode: Mode };

/** Steps along the line of fifths, F = -1 … B = 5 (C = 0). */
const LINE: readonly Step[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];

/** Signature size: positive = sharps, negative = flats. */
export function keyFifths(key: Key): number {
  const major = LINE.indexOf(key.tonic.step) - 1 + 7 * key.tonic.alter;
  return key.mode === 'major' ? major : major - 3;
}

/** Altered notes in signature order (F C G D A E B for sharps, B E A D G C F for flats). */
export function keyAccidentals(key: Key): NoteName[] {
  const n = keyFifths(key);
  const order = n >= 0 ? LINE : [...LINE].reverse();
  const alter: Alter = n >= 0 ? 1 : -1;
  return order.slice(0, Math.abs(n)).map((step) => ({ step, alter }));
}

export function alterInKey(step: Step, key: Key): Alter {
  return keyAccidentals(key).find((a) => a.step === step)?.alter ?? 0;
}

export function relativeKey(key: Key): Key {
  const up = key.mode === 'minor';
  const t = transpose({ ...key.tonic, octave: 4 }, up ? 2 : -2, up ? 3 : -3);
  if (!t) throw new Error(`No relative key without double accidental: ${keyName(key)}`);
  return { tonic: { step: t.step, alter: t.alter }, mode: up ? 'major' : 'minor' };
}

/** "G-Dur", "e-Moll", "Ces-Dur", "es-Moll" / "G major", "E minor", "C♭ major", "E♭ minor". */
export function keyName(key: Key, lang: Lang = 'de'): string {
  const t = formatNote({ ...key.tonic, octave: 4 }, lang);
  if (lang === 'en') return `${t} ${key.mode}`;
  return key.mode === 'major' ? `${t}-Dur` : `${t.toLowerCase()}-Moll`;
}

/** Ces Ges Des As Es B F C G D A E H Fis Cis (fifths -7..7). */
export const MAJOR_KEYS: readonly Key[] = Array.from({ length: 15 }, (_, i) => {
  const f = i - 7;
  const tonic: NoteName = {
    step: LINE[(((f + 1) % 7) + 7) % 7]!,
    alter: Math.floor((f + 1) / 7) as Alter,
  };
  return { tonic, mode: 'major' as const };
});

export const MINOR_KEYS: readonly Key[] = MAJOR_KEYS.map(relativeKey);
