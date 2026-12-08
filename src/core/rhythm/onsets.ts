import { measureTicks } from '../model/measure';
import { PPQ, type Exercise } from '../model/types';

export type TargetOnset = {
  /** Seconds on the audio clock. */
  time: number;
  /** Absolute tick position from the start of the exercise. */
  tick: number;
  measure: number;
  eventIndex: number;
};

/** Duration of one beat in seconds. bpm counts quarter notes (4/4, 3/4). */
export function beatSeconds(bpm: number): number {
  return 60 / bpm;
}

export function ticksToSeconds(ticks: number, bpm: number): number {
  return (ticks / PPQ) * beatSeconds(bpm);
}

/** Target onsets: start of every note that is neither a rest nor tied from the previous note. */
export function targetOnsets(ex: Exercise, bpm: number, startTime = 0): TargetOnset[] {
  const out: TargetOnset[] = [];
  const perMeasure = measureTicks(ex.timeSignature);
  ex.measures.forEach((m, mi) => {
    let tick = mi * perMeasure;
    m.events.forEach((e, ei) => {
      if (e.kind === 'note' && !e.tiedFromPrevious) {
        out.push({
          time: startTime + ticksToSeconds(tick, bpm),
          tick,
          measure: mi,
          eventIndex: ei,
        });
      }
      tick += e.duration;
    });
  });
  return out;
}

export function exerciseDurationSeconds(ex: Exercise, bpm: number): number {
  return ticksToSeconds(measureTicks(ex.timeSignature) * ex.measures.length, bpm);
}

/** Onsets from a flat list of tick positions (e.g. extracted from MusicXML). */
export function onsetsFromTicks(ticks: readonly number[], bpm: number, startTime = 0): number[] {
  return ticks.map((t) => startTime + ticksToSeconds(t, bpm));
}
