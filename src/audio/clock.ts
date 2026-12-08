import { applyCalibration, domToContextTime } from '../core/timing';
import { rawContext } from './engine';

export type ClockMode = 'outputTimestamp' | 'fallback';

/** Whether the precise conversion via getOutputTimestamp() is available. */
export function clockMode(): ClockMode {
  const ctx = rawContext() as AudioContext;
  if (typeof ctx.getOutputTimestamp === 'function') {
    const ts = ctx.getOutputTimestamp();
    if (ts.contextTime !== undefined && ts.performanceTime !== undefined && ts.performanceTime > 0)
      return 'outputTimestamp';
  }
  return 'fallback';
}

/**
 * Converts a DOM event timestamp (performance clock, ms) to the AudioContext clock (s),
 * i.e. "which audio moment was audible when the user tapped" (SPEC §3).
 */
export function eventToContextTime(eventTimeStamp: number): number {
  const ctx = rawContext() as AudioContext;
  if (typeof ctx.getOutputTimestamp === 'function') {
    const ts = ctx.getOutputTimestamp();
    if (
      ts.contextTime !== undefined &&
      ts.performanceTime !== undefined &&
      ts.performanceTime > 0
    ) {
      return domToContextTime(eventTimeStamp, {
        contextTime: ts.contextTime,
        performanceTime: ts.performanceTime,
      });
    }
  }
  // Fallback: audible now ≈ currentTime − outputLatency; shift by the event's age.
  const latency = (ctx as AudioContext).outputLatency ?? (ctx as AudioContext).baseLatency ?? 0;
  const audibleNow = ctx.currentTime - latency;
  return audibleNow + (eventTimeStamp - performance.now()) / 1000;
}

export function correctedTapTime(
  eventTimeStamp: number,
  calibrationOffsetMs: number | null,
): number {
  return applyCalibration(eventToContextTime(eventTimeStamp), calibrationOffsetMs);
}
