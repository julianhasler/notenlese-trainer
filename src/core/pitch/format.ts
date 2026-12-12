import type { Lang } from '../i18n';
import type { Pitch } from '../model/types';

export type OctaveFormat = 'none' | 'scientific' | 'helmholtz';

const SUPERSCRIPT = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];

/** German base name without octave: H, B, Fis, Es, As, Des … */
function germanName(p: Pitch): string {
  const { step, alter } = p;
  if (step === 'B') {
    if (alter === 0) return 'H';
    if (alter === -1) return 'B';
    return 'His';
  }
  if (alter === 0) return step;
  if (alter === 1) return `${step}is`;
  // flats
  if (step === 'E') return 'Es';
  if (step === 'A') return 'As';
  return `${step}es`;
}

/** Adds the octave to a base name: scientific "Fis4"; helmholtz C4 → "c¹", C3 → "c", C2 → "C", C1 → "C₁". */
function withOctave(name: string, octave: number, octaveFormat: OctaveFormat): string {
  if (octaveFormat === 'none') return name;
  if (octaveFormat === 'scientific') return `${name}${octave}`;
  if (octave >= 3) {
    const lower = name.toLowerCase();
    const n = octave - 3;
    return n === 0
      ? lower
      : lower +
          String(n)
            .split('')
            .map((d) => SUPERSCRIPT[Number(d)])
            .join('');
  }
  if (octave === 2) return name;
  const sub = ['₀', '₁', '₂', '₃'];
  return name + (sub[2 - octave] ?? '');
}

/**
 * German note name for display. The only place where German names are produced.
 * - scientific: "C4", "Fis4", "H3"
 * - helmholtz: C4 → "c¹", C3 → "c", C2 → "C", C1 → "C₁"
 */
export function formatGerman(p: Pitch, octaveFormat: OctaveFormat = 'none'): string {
  return withOctave(germanName(p), p.octave, octaveFormat);
}

/** English note name: C D E F G A B with ♯/♭, e.g. "F♯4", "B♭". */
export function formatEnglish(p: Pitch, octaveFormat: OctaveFormat = 'none'): string {
  const name = p.step + (p.alter === 1 ? '♯' : p.alter === -1 ? '♭' : '');
  return withOctave(name, p.octave, octaveFormat);
}

/** Note name in the display language. */
export function formatNote(p: Pitch, lang: Lang, octaveFormat: OctaveFormat = 'none'): string {
  return lang === 'en' ? formatEnglish(p, octaveFormat) : formatGerman(p, octaveFormat);
}
