import {
  audioNow,
  click,
  playNotes,
  rawContext,
  rhythmHit,
  runSchedule,
  type ScheduledEvent,
} from '../../audio';
import { PPQ } from '../../core/model/types';

export type PlaybackOptions = {
  bpm: number;
  /** Clicks per measure. */
  beatsPerMeasure: number;
  /** Ticks between clicks (default PPQ; 6/8 = dotted quarter, 720). */
  clickTicks?: number;
  countInBeats: number;
  totalTicks: number;
  /** Target onsets (ticks from the exercise start). */
  onsetTicks: number[];
  metronome: boolean;
  /** Play a percussive hit on each onset ("Vorspielen"). */
  demo?: boolean;
  /** Pitched notes to play (MusicXML "Anhören"). */
  notes?: { tick: number; freqs: number[]; durationTicks: number }[];
  /** Visual callbacks at ticks, run through Tone.Draw (e.g. OSMD cursor steps). */
  drawAt?: { tick: number; draw: () => void }[];
  onCountdown?: (n: number | null) => void;
  onCursorTick?: (tick: number | null) => void;
  onEnd?: () => void;
  /** Extra time after the last tick before onEnd (s). */
  tail?: number;
};

export type Playback = {
  /** Absolute AudioContext time of tick 0 of the exercise (after count-in). */
  exerciseStart: number;
  secPerTick: number;
  stop(): void;
};

/**
 * Schedules count-in, metronome, optional demo hits / notes on the Tone.js transport.
 * Countdown runs through Tone.Draw; the cursor is a rAF loop compared against the audio clock.
 */
export function startPlayback(o: PlaybackOptions): Playback {
  const secPerTick = 60 / o.bpm / PPQ;
  const beatSec = (o.clickTicks ?? PPQ) * secPerTick;
  const countInSec = o.countInBeats * beatSec;
  const events: ScheduledEvent[] = [];

  for (let i = 0; i < o.countInBeats; i++) {
    const n = o.countInBeats - i;
    events.push({
      at: i * beatSec,
      run: (t) => click(t, i % o.beatsPerMeasure === 0),
      draw: () => o.onCountdown?.(n),
    });
  }
  events.push({ at: countInSec, run: () => {}, draw: () => o.onCountdown?.(null) });

  const totalBeats = Math.round(o.totalTicks / (o.clickTicks ?? PPQ));
  if (o.metronome) {
    for (let b = 0; b < totalBeats; b++) {
      events.push({
        at: countInSec + b * beatSec,
        run: (t) => click(t, b % o.beatsPerMeasure === 0),
      });
    }
  }
  if (o.demo) {
    for (const tick of o.onsetTicks)
      events.push({ at: countInSec + tick * secPerTick, run: (t) => rhythmHit(t) });
  }
  for (const n of o.notes ?? []) {
    events.push({
      at: countInSec + n.tick * secPerTick,
      run: (t) => playNotes(n.freqs, t, Math.max(0.08, n.durationTicks * secPerTick * 0.95)),
    });
  }

  for (const d of o.drawAt ?? []) {
    events.push({ at: countInSec + d.tick * secPerTick, run: () => {}, draw: d.draw });
  }

  const endAt = countInSec + o.totalTicks * secPerTick + (o.tail ?? 0.4);
  const sched = runSchedule(events, 0.2, { at: endAt, run: () => finish() });
  const exerciseStart = sched.startTime + countInSec;

  let raf = 0;
  let stopped = false;
  const ctx = rawContext() as AudioContext;
  const latency = ctx.outputLatency ?? 0;
  const loop = () => {
    if (stopped) return;
    const audible = audioNow() - latency;
    const tick = (audible - exerciseStart) / secPerTick;
    o.onCursorTick?.(tick >= 0 && tick <= o.totalTicks ? tick : null);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  function finish() {
    if (stopped) return;
    stop();
    o.onEnd?.();
  }
  function stop() {
    stopped = true;
    cancelAnimationFrame(raf);
    sched.stop();
    o.onCursorTick?.(null);
    o.onCountdown?.(null);
  }

  return { exerciseStart, secPerTick, stop };
}
