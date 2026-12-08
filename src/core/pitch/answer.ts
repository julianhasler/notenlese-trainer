import type { Step } from '../model/types';

/** German button labels in order, mapped to internal English steps. */
export const ANSWER_BUTTONS: readonly { label: string; step: Step }[] = [
  { label: 'C', step: 'C' },
  { label: 'D', step: 'D' },
  { label: 'E', step: 'E' },
  { label: 'F', step: 'F' },
  { label: 'G', step: 'G' },
  { label: 'A', step: 'A' },
  { label: 'H', step: 'B' },
];

/**
 * Maps a pressed key to a step. Key H = B natural. Key B is inactive by default
 * (German B = B flat); with englishNoteNames it means B natural.
 */
export function keyToStep(key: string, englishNoteNames: boolean): Step | null {
  const k = key.toUpperCase();
  if (k.length !== 1) return null;
  if (k === 'H') return 'B';
  if (k === 'B') return englishNoteNames ? 'B' : null;
  if ('CDEFGA'.includes(k)) return k as Step;
  return null;
}
