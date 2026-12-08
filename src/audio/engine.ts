import * as Tone from 'tone';

/**
 * Thin Tone.js wrapper. All times are seconds on the AudioContext clock.
 * Call ensureAudio() only from a click/key handler (user gesture).
 */

let clickHi: Tone.MembraneSynth | null = null;
let clickLo: Tone.MembraneSynth | null = null;
let poly: Tone.PolySynth | null = null;
let woodblock: Tone.MetalSynth | null = null;

let nativeCtx: AudioContext | null = null;

export async function ensureAudio(): Promise<void> {
  if (!nativeCtx) {
    // Use a native AudioContext so getOutputTimestamp()/outputLatency are available (SPEC §3).
    nativeCtx = new AudioContext({ latencyHint: 'interactive' });
    Tone.setContext(new Tone.Context({ context: nativeCtx, lookAhead: 0.05 }));
  }
  await Tone.start();
  if (nativeCtx.state !== 'running') await nativeCtx.resume();
  if (!clickHi) {
    clickHi = new Tone.MembraneSynth({
      pitchDecay: 0.008,
      octaves: 2,
      envelope: { attack: 0.001, decay: 0.08, sustain: 0 },
    }).toDestination();
    clickHi.volume.value = -4;
    clickLo = new Tone.MembraneSynth({
      pitchDecay: 0.008,
      octaves: 2,
      envelope: { attack: 0.001, decay: 0.06, sustain: 0 },
    }).toDestination();
    clickLo.volume.value = -10;
    poly = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle8' },
      envelope: { attack: 0.01, decay: 0.3, sustain: 0.4, release: 0.6 },
    }).toDestination();
    poly.volume.value = -8;
    woodblock = new Tone.MetalSynth({
      envelope: { attack: 0.001, decay: 0.05, release: 0.01 },
      harmonicity: 3.1,
      modulationIndex: 16,
      resonance: 3000,
      octaves: 0.5,
    }).toDestination();
    woodblock.frequency.value = 600;
    woodblock.volume.value = -14;
  }
}

/** The native AudioContext (the one clock for all musical times). */
export function rawContext(): AudioContext {
  return (nativeCtx ?? (Tone.getContext().rawContext as unknown)) as AudioContext;
}

export function audioNow(): number {
  return rawContext().currentTime;
}

export function click(time: number, accent: boolean): void {
  if (accent) clickHi?.triggerAttackRelease('C6', 0.03, time);
  else clickLo?.triggerAttackRelease('G5', 0.03, time);
}

/** Short acoustic tap feedback: a native one-shot oscillator (no monophonic start-time limits). */
export function tapSound(): void {
  const ctx = nativeCtx;
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = 2093;
  gain.gain.setValueAtTime(0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.05);
}

/** Percussive sound for "Vorspielen" (demonstration of the rhythm). */
export function rhythmHit(time: number): void {
  woodblock?.triggerAttackRelease(0.03, time);
}

export function playNotes(freqs: number[], time: number | undefined, duration = 0.8): void {
  if (!poly) return;
  poly.triggerAttackRelease(freqs, duration, time);
}

export function stopAllNotes(): void {
  poly?.releaseAll();
}

/** Transport helpers. The Transport callback's `time` is absolute AudioContext time. */
export type Scheduler = {
  /** Absolute context time of transport position 0. */
  startTime: number;
  stop(): void;
};

export type ScheduledEvent = { at: number; run: (time: number) => void; draw?: () => void };

/**
 * Schedules events at transport-relative seconds and starts the transport
 * `lead` seconds from now. Visual callbacks go through Tone.Draw.
 */
export function runSchedule(
  events: ScheduledEvent[],
  lead = 0.15,
  onEnd?: { at: number; run: () => void },
): Scheduler {
  const transport = Tone.getTransport();
  const draw = Tone.getDraw();
  transport.stop();
  transport.cancel(0);
  transport.position = 0;
  for (const ev of events) {
    transport.schedule((time) => {
      try {
        ev.run(time);
      } catch (e) {
        console.error('audio event failed', e);
      }
      if (ev.draw) draw.schedule(ev.draw, time);
    }, ev.at);
  }
  let endTimer = 0;
  if (onEnd) {
    // Logic (evaluation), not a visual: run via a timer aligned to the audio time, so it
    // does not depend on requestAnimationFrame (throttled in background tabs).
    transport.schedule((time) => {
      endTimer = window.setTimeout(onEnd.run, Math.max(0, (time - audioNow()) * 1000));
    }, onEnd.at);
  }
  const startTime = audioNow() + lead;
  transport.start(startTime);
  return {
    startTime,
    stop() {
      window.clearTimeout(endTimer);
      transport.stop();
      transport.cancel(0);
      draw.cancel(0);
    },
  };
}
