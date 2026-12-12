import type { Lang } from '../i18n';
import { STEPS, type Step } from '../model/types';

/** Note-name buttons in order, mapped to internal English steps (German: H for B). */
export const answerButtons = (lang: Lang): { label: string; step: Step }[] =>
  STEPS.map((step) => ({ label: lang === 'de' && step === 'B' ? 'H' : step, step }));

/**
 * Maps a pressed key to a step. German: key H = B natural, key B is inactive by default
 * (German B = B flat); with englishNoteNames it means B natural. English: B = B, H is inactive.
 */
export function keyToStep(key: string, englishNoteNames: boolean, lang: Lang = 'de'): Step | null {
  const k = key.toUpperCase();
  if (k.length !== 1) return null;
  if (k === 'H') return lang === 'en' ? null : 'B';
  if (k === 'B') return lang === 'en' || englishNoteNames ? 'B' : null;
  if ('CDEFGA'.includes(k)) return k as Step;
  return null;
}
