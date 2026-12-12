import { tr, type Lang } from '../i18n';
import { hitWindow, matchTaps, type MatchResult } from './matching';

export type NoteGrade = 'exact' | 'ok' | 'missed';

export type RhythmScore = {
  hits: number;
  total: number;
  /** 0–1 */
  accuracy: number;
  wrongTaps: number;
  /** Mean |deviation| in ms over hits, null if no hits. */
  meanAbsMs: number | null;
  /** Mean signed deviation in ms (negative = early), null if no hits. */
  meanSignedMs: number | null;
  grades: NoteGrade[];
  /** Deviation in seconds per onset (null if missed). */
  deviations: (number | null)[];
  window: number;
  match: MatchResult;
};

export function scoreTaps(
  onsets: readonly number[],
  taps: readonly number[],
  beatSec: number,
): RhythmScore {
  const sortedTaps = [...taps].sort((a, b) => a - b);
  const window = hitWindow(onsets, beatSec);
  const match = matchTaps(onsets, sortedTaps, window);
  const deviations: (number | null)[] = onsets.map(() => null);
  for (const mt of match.matches) deviations[mt.onsetIndex] = mt.deviation;
  const grades: NoteGrade[] = deviations.map((d) =>
    d === null ? 'missed' : Math.abs(d) <= 0.35 * window ? 'exact' : 'ok',
  );
  const hits = match.matches.length;
  const devs = match.matches.map((m) => m.deviation);
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
  return {
    hits,
    total: onsets.length,
    accuracy: onsets.length ? hits / onsets.length : 0,
    wrongTaps: match.unmatchedTaps.length,
    meanAbsMs: hits ? mean(devs.map(Math.abs)) * 1000 : null,
    meanSignedMs: hits ? mean(devs) * 1000 : null,
    grades,
    deviations,
    window,
    match,
  };
}

/** Plain-language tendency, e.g. "Du bist im Schnitt 28 ms zu früh." / "On average you are 28 ms early." */
export function tendencyText(meanSignedMs: number | null, lang: Lang = 'de'): string {
  if (meanSignedMs === null)
    return tr(lang, 'Keine Treffer. Versuch es nochmal etwas langsamer.', 'No hits. Try again a bit slower.');
  const ms = Math.round(Math.abs(meanSignedMs));
  if (ms < 10)
    return tr(lang, 'Sehr gut im Takt, im Schnitt fast genau auf dem Schlag.', 'Great timing, almost exactly on the beat on average.');
  const early = meanSignedMs < 0;
  return tr(
    lang,
    `Du bist im Schnitt ${ms} ms zu ${early ? 'früh' : 'spät'}.`,
    `On average you are ${ms} ms ${early ? 'early' : 'late'}.`,
  );
}

/**
 * Overall quality 0–1 for progress tracking: hits weighted (exact 1, ok 0.7),
 * minus a penalty for wrong taps.
 */
export function overallQuality(score: RhythmScore): number {
  if (score.total === 0) return 0;
  const pts = score.grades.reduce((s, g) => s + (g === 'exact' ? 1 : g === 'ok' ? 0.7 : 0), 0);
  return Math.max(0, Math.min(1, (pts - 0.5 * score.wrongTaps) / score.total));
}
