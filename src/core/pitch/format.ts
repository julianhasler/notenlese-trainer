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

/**
 * German note name for display. The only place where German names are produced.
 * - scientific: "C4", "Fis4", "H3"
 * - helmholtz: C4 → "c¹", C3 → "c", C2 → "C", C1 → "C₁"
 */
export function formatGerman(p: Pitch, octaveFormat: OctaveFormat = 'none'): string {
  const name = germanName(p);
  if (octaveFormat === 'none') return name;
  if (octaveFormat === 'scientific') return `${name}${p.octave}`;
  if (p.octave >= 3) {
    const lower = name.toLowerCase();
    const n = p.octave - 3;
    return n === 0
      ? lower
      : lower +
          String(n)
            .split('')
            .map((d) => SUPERSCRIPT[Number(d)])
            .join('');
  }
  if (p.octave === 2) return name;
  const sub = ['₀', '₁', '₂', '₃'];
  return name + (sub[2 - p.octave] ?? '');
}
