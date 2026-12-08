import { STEPS, type Pitch, type Step } from './types';

const STEP_SEMITONES: Record<Step, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function stepIndex(step: Step): number {
  return STEPS.indexOf(step);
}

/** MIDI note number, C4 = 60. */
export function midiNumber(p: Pitch): number {
  return (p.octave + 1) * 12 + STEP_SEMITONES[p.step] + p.alter;
}

/** Equal temperament, A4 = 440 Hz. */
export function frequency(p: Pitch): number {
  return 440 * Math.pow(2, (midiNumber(p) - 69) / 12);
}

export function diatonicIndex(p: Pitch): number {
  return p.octave * 7 + stepIndex(p.step);
}

export function pitch(step: Step, octave: number, alter: Pitch['alter'] = 0): Pitch {
  return { step, alter, octave };
}

/** Parses scientific notation like "C4", "F#4", "Bb3". */
export function parsePitch(s: string): Pitch {
  const m = /^([A-G])(#|b)?(-?\d+)$/.exec(s);
  if (!m) throw new Error(`Invalid pitch: ${s}`);
  const alter = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return { step: m[1] as Step, alter, octave: Number(m[3]) };
}

/** Scientific notation, e.g. "F#4". Used for keys and logs, never for German display. */
export function pitchKey(p: Pitch): string {
  return `${p.step}${p.alter === 1 ? '#' : p.alter === -1 ? 'b' : ''}${p.octave}`;
}

export function samePitch(a: Pitch, b: Pitch): boolean {
  return a.step === b.step && a.alter === b.alter && a.octave === b.octave;
}

/** Builds the diatonic (natural) pitch for a diatonic index. */
export function fromDiatonicIndex(index: number): Pitch {
  const octave = Math.floor(index / 7);
  const step = STEPS[((index % 7) + 7) % 7] as Step;
  return { step, alter: 0, octave };
}
