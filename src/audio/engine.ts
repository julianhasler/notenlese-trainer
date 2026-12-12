import * as Tone from 'tone';

/**
 * Thin Tone.js wrapper. All times are seconds on the AudioContext clock.
 * Call ensureAudio() only from a click/key handler (user gesture).
 */

let clickHi: Tone.MembraneSynth | null = null;
let clickLo: Tone.MembraneSynth | null = null;
let poly: Tone.PolySynth | null = null;
let piano: Tone.Sampler | null = null;
let pianoReady = false;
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
    piano = createPiano();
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

// Salamander Grand Piano (Alexander Holm, CC BY 3.0), bundled in public/piano (see LICENSE.txt there).
const PIANO_BASE = `${import.meta.env.BASE_URL}piano/`;

/** Samples every minor third from A1 to C7; the sampler repitches the notes in between. */
function createPiano(): Tone.Sampler {
  const urls: Record<string, string> = {};
  for (let octave = 1; octave <= 7; octave++) {
    for (const [note, file] of [
      ['C', 'C'],
      ['D#', 'Ds'],
      ['F#', 'Fs'],
      ['A', 'A'],
    ] as const) {
      if ((octave === 1 && note !== 'A') || (octave === 7 && note !== 'C')) continue;
      urls[`${note}${octave}`] = `${file}${octave}.mp3`;
    }
  }
  const sampler = new Tone.Sampler({
    urls,
    baseUrl: PIANO_BASE,
    release: 1.2,
    onload: () => {
      pianoReady = true;
    },
    // Files missing or undecodable: keep the synth fallback.
    onerror: (e) => console.warn('piano samples unavailable, using synth', e),
  }).toDestination();
  sampler.volume.value = -4;
  return sampler;
}

/** Waits for the piano samples (call after ensureAudio), at most `timeoutMs`. */
export async function waitForPiano(timeoutMs = 3000): Promise<void> {
  if (pianoReady || !piano) return;
  await Promise.race([Tone.loaded(), new Promise((r) => setTimeout(r, timeoutMs))]);
}

function trigger(freqs: number[], duration: number, time: number | undefined): void {
  if (piano && pianoReady) piano.triggerAttackRelease(freqs, duration, time);
  else poly?.triggerAttackRelease(freqs, duration, time);
}

// Notes more than this far ahead wait on the audio clock instead of being handed to the
// instrument, so stopAllNotes() can still cancel them (an instrument can't unschedule a note).
const HANDOFF = 0.1;
const pending = new Set<number>();

/** Piano once its samples are loaded; until then (or offline) the soft synth. */
export function playNotes(freqs: number[], time: number | undefined, duration = 0.8): void {
  const wait = time === undefined ? 0 : time - audioNow() - HANDOFF;
  if (wait <= 0) return trigger(freqs, duration, time);
  const ctx = Tone.getContext();
  const id = ctx.setTimeout(() => {
    pending.delete(id);
    trigger(freqs, duration, time);
  }, wait);
  pending.add(id);
}

/** Cancels every scheduled note and lets sounding notes fade out. */
export function stopAllNotes(): void {
  const ctx = Tone.getContext();
  for (const id of pending) ctx.clearTimeout(id);
  pending.clear();
  poly?.releaseAll();
  piano?.releaseAll();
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
