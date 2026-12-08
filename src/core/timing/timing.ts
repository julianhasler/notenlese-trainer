/**
 * Pure timing math. Everything musical lives on the AudioContext clock (seconds).
 */

export type OutputTimestamp = { contextTime: number; performanceTime: number };

/**
 * Converts a DOM event timestamp (performance clock, ms) to AudioContext time (s)
 * via AudioContext.getOutputTimestamp(), SPEC §3.
 */
export function domToContextTime(eventTimeStamp: number, ts: OutputTimestamp): number {
  return ts.contextTime + (eventTimeStamp - ts.performanceTime) / 1000;
}

/** Fallback without getOutputTimestamp: what is audible now ≈ currentTime − outputLatency. */
export function fallbackContextTime(currentTime: number, outputLatency: number): number {
  return currentTime - outputLatency;
}

export function applyCalibration(
  tapContextTime: number,
  calibrationOffsetMs: number | null,
): number {
  return tapContextTime - (calibrationOffsetMs ?? 0) / 1000;
}

export type CalibrationResult =
  | { ok: true; offsetMs: number; used: number }
  | { ok: false; reason: 'too-few-taps' | 'implausible'; offsetMs?: number };

export const CALIBRATION_LIMIT_MS = 300;

/**
 * Calibration: each tap is paired with the nearest click; the first `discard` taps
 * are dropped (settling in); offset = median of the remaining deviations.
 */
export function computeCalibration(
  clicks: readonly number[],
  taps: readonly number[],
  discard = 4,
): CalibrationResult {
  const sorted = [...taps].sort((a, b) => a - b);
  const devs: number[] = [];
  sorted.slice(discard).forEach((t) => {
    let best = Infinity;
    for (const c of clicks) if (Math.abs(t - c) < Math.abs(best)) best = t - c;
    if (Number.isFinite(best)) devs.push(best);
  });
  if (devs.length < 4) return { ok: false, reason: 'too-few-taps' };
  devs.sort((a, b) => a - b);
  const mid = Math.floor(devs.length / 2);
  const med =
    devs.length % 2
      ? (devs[mid] as number)
      : ((devs[mid - 1] as number) + (devs[mid] as number)) / 2;
  const offsetMs = Math.round(med * 1000);
  if (Math.abs(offsetMs) > CALIBRATION_LIMIT_MS)
    return { ok: false, reason: 'implausible', offsetMs };
  return { ok: true, offsetMs, used: devs.length };
}
