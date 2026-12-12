import { describe, expect, it } from 'vitest';
import type { Lang, Localized } from './i18n';
import { createRng } from './model/rng';
import { PITCH_LEVELS } from './pitch/pools';
import { INTERVAL_LEVELS } from './interval/levels';
import { formatInterval } from './interval/interval';
import { CHORD_LEVELS } from './chord/levels';
import {
  chordName,
  inversionName,
  QUALITIES,
  QUALITY_LABELS,
  rootsFor,
  maxInversion,
  type Inversion,
} from './chord/chord';
import { RHYTHM_LEVELS } from './rhythm/cells';
import { tendencyText } from './rhythm/scoring';
import {
  buildPieceQuestions,
  CADENCE_LABELS,
  HARMONY_LEVELS,
  KEY_LEVELS,
  keyName,
  MAJOR_KEYS,
  MINOR_KEYS,
  NCT_LABELS,
  READING_LEVELS,
  SCALE_LABELS,
  validateQuestion,
  type Question,
} from './theory';

const GERMAN_WORD =
  /\b(Dur|Moll|Stufe|Takt|Takte|Tonart|und|oder|der|die|das|ist|nicht|Ton|Töne|Kreuz|Kreuze|Vorzeichen|Grundton|Umkehrung|Fis|Cis|Gis|Dis|Ais|Eis|Es|As|Des|Ges|Ces|Fes|H)\b|[äöüÄÖÜß]/;
const ENGLISH_SS = new Set([
  'bass',
  'passing',
  'less',
  'unless',
  'across',
  'class',
  'pass',
  'guess',
  'missed',
  'miss',
  'grass',
  'basses',
]);

/** German-only markers in a supposedly English text; empty means clean. */
function germanMarkers(text: string): string[] {
  const out: string[] = [];
  const m = GERMAN_WORD.exec(text);
  if (m) out.push(m[0]);
  for (const w of text.match(/[A-Za-z]*ss[A-Za-z]*/g) ?? [])
    if (!ENGLISH_SS.has(w.toLowerCase())) out.push(w);
  return out;
}

function expectEnglish(text: string | undefined, where: string) {
  if (text === undefined) return;
  expect(germanMarkers(text), `${where}: "${text}"`).toEqual([]);
}

function questionTexts(q: Question): string[] {
  const a = q.answer;
  const opts = a.kind === 'note' ? (a.followUp?.options ?? []) : a.options;
  return [q.prompt, q.solution, ...opts.map((o) => o.label)];
}

describe('marker check itself', () => {
  it('finds German text', () => {
    expect(germanMarkers('G-Dur')).not.toEqual([]);
    expect(germanMarkers('übermässig')).not.toEqual([]);
    expect(germanMarkers('Welcher Ton?')).not.toEqual([]);
    expect(germanMarkers('The bass note is F♯.')).toEqual([]);
  });
});

describe('English content has no German', () => {
  const lang: Lang = 'en';
  it('level texts', () => {
    const levels: { level: number; title: Localized; concept: Localized; mnemonic?: Localized }[] =
      [
        ...PITCH_LEVELS,
        ...INTERVAL_LEVELS,
        ...CHORD_LEVELS,
        ...RHYTHM_LEVELS,
        ...READING_LEVELS,
        ...KEY_LEVELS,
        ...HARMONY_LEVELS,
      ];
    for (const l of levels) {
      expectEnglish(l.title.en, `title ${l.level}`);
      expectEnglish(l.concept.en, `concept ${l.level}`);
      expectEnglish(l.mnemonic?.en, `mnemonic ${l.level}`);
    }
    for (const l of INTERVAL_LEVELS)
      for (const a of l.answers) expectEnglish(a.label.en, 'interval answer');
  });

  it('names and labels', () => {
    for (const q of QUALITIES) {
      expectEnglish(QUALITY_LABELS[q].en, 'quality');
      for (const root of rootsFor(q)) expectEnglish(chordName({ root, quality: q }, lang), 'chord');
      for (let i = 0; i <= maxInversion(q); i++)
        expectEnglish(inversionName(q, i as Inversion, lang), 'inversion');
    }
    for (const k of [...MAJOR_KEYS, ...MINOR_KEYS]) expectEnglish(keyName(k, lang), 'key');
    for (const t of Object.values(SCALE_LABELS)) expectEnglish(t.en, 'scale');
    for (const t of [...Object.values(CADENCE_LABELS), ...Object.values(NCT_LABELS)])
      expectEnglish(t.en, 'label');
    for (const ms of [null, 3, -40, 50]) expectEnglish(tendencyText(ms, lang), 'tendency');
    for (const quality of ['P', 'M', 'm', 'd', 'A'] as const)
      for (let simple = 1; simple <= 8; simple++)
        expectEnglish(formatInterval({ simple, quality }, true, lang), 'interval');
    expect(keyName(MAJOR_KEYS[8]!, lang)).toBe('G major');
    expect(keyName(MINOR_KEYS[8]!, lang)).toBe('E minor');
    expect(chordName({ root: { step: 'F', alter: 1 }, quality: 'minor' }, lang)).toBe('F♯ minor');
    expect(formatInterval({ simple: 3, quality: 'M' }, true, lang)).toBe('major third');
  });

  it.each([
    ['reading', READING_LEVELS],
    ['keys', KEY_LEVELS],
    ['harmony', HARMONY_LEVELS],
  ] as const)('%s questions', (_, levels) => {
    for (const level of levels) {
      const rng = createRng(level.level * 31);
      for (let i = 0; i < 60; i++) {
        const q = level.generate(rng, {}, lang);
        expect(validateQuestion(q)).toEqual([]);
        for (const t of questionTexts(q)) expectEnglish(t, `level ${level.level}`);
      }
    }
  });

  it('piece questions', () => {
    const c = (step: 'C' | 'E' | 'G' | 'A' | 'F', octave: number) => ({
      step,
      alter: 0 as const,
      octave,
    });
    const qs = buildPieceQuestions(
      {
        fifths: 0,
        mode: null,
        finalBass: { step: 'A', alter: 0 },
        time: { beats: 3, beatUnit: 4 },
        slices: [
          { step: 0, measure: 0, pitches: [c('C', 3), c('E', 4), c('G', 4)] },
          { step: 1, measure: 1, pitches: [c('E', 3), c('A', 4), c('C', 5)] },
        ],
      },
      createRng(1),
      lang,
    );
    expect(qs.length).toBe(4);
    for (const q of qs) for (const t of questionTexts(q)) expectEnglish(t, 'piece');
  });
});
