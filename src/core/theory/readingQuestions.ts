import type { Rng } from '../model/rng';
import { DUR, STEPS, type Pitch, type TimeSignature } from '../model/types';
import { cellFits, cellsForLevel } from '../rhythm/cells';
import { tr, type Lang, type Localized } from '../i18n';
import { formatNote } from '../pitch/format';
import { alterInKey, keyFifths, MAJOR_KEYS, type Key } from './keys';
import {
  pickWeighted,
  scoreToAudio,
  type NoteRef,
  type QuizLevel,
  type QuizOption,
  type ScoreEvent,
  type ScoreSpec,
  type Staff,
} from './quiz';

const FOUR_FOUR: TimeSignature = { beats: 4, beatUnit: 4 };
const READ_KEYS = MAJOR_KEYS.filter((k) => Math.abs(keyFifths(k)) <= 1);

/** Diatonic position: C0 = 0, one per letter. */
const dia = (p: Pitch): number => p.octave * 7 + STEPS.indexOf(p.step);
const fromDia = (d: number, key: Key): Pitch => {
  const step = STEPS[((d % 7) + 7) % 7]!;
  return { step, alter: alterInKey(step, key), octave: Math.floor(d / 7) };
};
const noteEvent = (p: Pitch, duration: number): ScoreEvent => ({ kind: 'note', pitches: [p], duration });

type Opts = { clef: Staff; key: Key; rhythmLevel: number; low: Pitch; high: Pitch };

/** One 4/4 bar of cells from the rhythm levels up to `level`, no triplets. */
function rhythmBar(rng: Rng, level: number): { rest: boolean; duration: number }[] {
  const cells = cellsForLevel(level).filter((c) => !c.triplet);
  const out: { rest: boolean; duration: number }[] = [];
  for (let pos = 0; pos < 4; ) {
    const cell = rng.pick(cells.filter((c) => cellFits(c, pos, FOUR_FOUR)));
    for (const e of cell.events) out.push({ rest: e.kind === 'rest', duration: e.duration });
    pos += cell.beats;
  }
  return out;
}

/** One 4/4 bar: mostly steps and thirds (never more), diatonic to the key, 3 to 8 notes. */
export function melodyBar(rng: Rng, { key, rhythmLevel, low, high }: Opts): ScoreEvent[] {
  const lo = dia(low);
  const hi = dia(high);
  for (let attempt = 0; attempt < 2000; attempt++) {
    const rhythm = rhythmBar(rng, rhythmLevel);
    const count = rhythm.filter((r) => !r.rest).length;
    if (count < 3 || count > 8) continue;
    let cur = lo + rng.int(hi - lo + 1);
    let first = true;
    return rhythm.map((r) => {
      if (r.rest) return { kind: 'rest', duration: r.duration };
      if (!first) cur = rng.pick([-2, -1, -1, 0, 1, 1, 2].map((d) => cur + d).filter((d) => d >= lo && d <= hi));
      first = false;
      return noteEvent(fromDia(cur, key), r.duration);
    });
  }
  throw new Error('melodyBar: no bar with 3 to 8 notes found');
}

const LETTERS = (key: Key, lang: Lang): QuizOption[] =>
  STEPS.map((step) => ({ id: step, label: formatNote({ step, alter: alterInKey(step, key), octave: 4 }, lang) }));
const COUNTS: QuizOption[] = [3, 4, 5, 6, 7, 8].map((n) => ({ id: String(n), label: String(n) }));
const notesOf = (ev: ScoreEvent[]): Pitch[] => ev.flatMap((e) => (e.kind === 'note' ? [e.pitches[0]!] : []));
const onsetCount = (ev: ScoreEvent[]): number => ev.filter((e) => e.kind === 'note' && !e.tiedFromPrevious).length;
const TREBLE = { low: { step: 'C', alter: 0, octave: 4 }, high: { step: 'G', alter: 0, octave: 5 } } as const;
const BASS = { low: { step: 'E', alter: 0, octave: 2 }, high: { step: 'C', alter: 0, octave: 4 } } as const;
const RANGES = { treble: TREBLE, bass: BASS } as const;

type LetterType = 'highest' | 'lowest' | 'first' | 'last';
const TYPE_PROMPT: Record<LetterType | 'count', Localized> = {
  highest: { de: 'Welcher Ton war der höchste?', en: 'Which note was the highest?' },
  lowest: { de: 'Welcher Ton war der tiefste?', en: 'Which note was the lowest?' },
  first: { de: 'Welcher Ton war der erste?', en: 'Which note was the first?' },
  last: { de: 'Welcher Ton war der letzte?', en: 'Which note was the last?' },
  count: { de: 'Wie viele Noten waren es?', en: 'How many notes were there?' },
};
const TYPE_WORD: Record<LetterType, Localized> = {
  highest: { de: 'höchste', en: 'highest' },
  lowest: { de: 'tiefste', en: 'lowest' },
  first: { de: 'erste', en: 'first' },
  last: { de: 'letzte', en: 'last' },
};

function pickNote(type: LetterType, notes: Pitch[]): Pitch {
  if (type === 'first') return notes[0]!;
  if (type === 'last') return notes[notes.length - 1]!;
  const sign = type === 'highest' ? 1 : -1;
  return notes.reduce((a, b) => (sign * (dia(b) - dia(a)) > 0 ? b : a));
}

function flashLevel(level: number, title: Localized, concept: Localized, clef: Staff): QuizLevel {
  const types = ['highest', 'lowest', 'first', 'last', 'count'] as const;
  return {
    level,
    title,
    concept,
    mnemonic: {
      de: 'Zuerst Anfang und Ende merken, dann die Spitzen.',
      en: 'Remember the start and the end first, then the peaks.',
    },
    generate(rng, weights, lang) {
      const type = pickWeighted(rng, types, (t) => `read:${level}:${t}`, weights);
      const key = rng.pick(READ_KEYS);
      const events = melodyBar(rng, { clef, key, rhythmLevel: 5, ...RANGES[clef] });
      const score: ScoreSpec = { staves: clef, key, time: FOUR_FOUR, measures: [{ [clef]: events }] };
      const base = { srsKey: `read:${level}:${type}`, prompt: TYPE_PROMPT[type][lang], score, display: 'flash' as const, flashMs: 3000 };
      if (type === 'count') {
        const n = String(onsetCount(events));
        return { ...base, answer: { kind: 'choice', options: COUNTS, correct: n }, solution: tr(lang, `Es waren ${n} Noten.`, `There were ${n} notes.`) };
      }
      const p = pickNote(type, notesOf(events));
      return {
        ...base,
        answer: { kind: 'choice', options: LETTERS(key, lang), correct: p.step },
        solution: tr(
          lang,
          `Der ${TYPE_WORD[type].de} Ton war ${formatNote(p, lang)}.`,
          `The ${TYPE_WORD[type].en} note was ${formatNote(p, lang)}.`,
        ),
      };
    },
  };
}

// ---- Level 3: patterns ----

export type PatternId = 'scale' | 'arpeggio' | 'alberti' | 'block' | 'repeat';
const PATTERNS: { id: PatternId; label: Localized; hint: Localized }[] = [
  {
    id: 'scale',
    label: { de: 'Tonleiterlauf', en: 'Scale run' },
    hint: { de: 'Töne in Schritten nacheinander auf- oder abwärts.', en: 'notes moving step by step, up or down.' },
  },
  {
    id: 'arpeggio',
    label: { de: 'Gebrochener Dreiklang', en: 'Broken chord' },
    hint: { de: 'Terzen übereinander, nacheinander gespielt.', en: 'stacked thirds played one after another.' },
  },
  {
    id: 'alberti',
    label: { de: 'Alberti-Bass', en: 'Alberti bass' },
    hint: { de: 'tief - hoch - Mitte - hoch.', en: 'low - high - middle - high.' },
  },
  {
    id: 'block',
    label: { de: 'Akkord', en: 'Chord' },
    hint: { de: 'Mehrere Töne gleichzeitig.', en: 'several notes at once.' },
  },
  {
    id: 'repeat',
    label: { de: 'Tonrepetition', en: 'Repeated note' },
    hint: { de: 'Derselbe Ton mehrmals hintereinander.', en: 'the same note several times in a row.' },
  },
];

/** Which recognisable patterns a bar contains (canonical order, each at most once). */
export function detectPatterns(events: ScoreEvent[]): PatternId[] {
  const found = new Set<PatternId>();
  let run: { d: number; dur: number }[] = [];
  const flush = (): void => {
    const d = run.map((r) => r.d);
    for (let i = 0; i < d.length; i++) {
      if (d[i] === d[i + 1] && d[i] === d[i + 2]) found.add('repeat');
      const s = d[i + 1]! - d[i]!;
      if (i + 3 < d.length && Math.abs(s) === 1 && d[i + 2]! - d[i + 1]! === s && d[i + 3]! - d[i + 2]! === s) found.add('scale');
      if (i + 2 < d.length && Math.abs(s) === 2 && d[i + 2]! - d[i + 1]! === s) found.add('arpeggio');
      if (
        i + 3 < d.length && d[i + 1] === d[i + 3] && d[i + 2]! - d[i]! === 2 && d[i + 1]! - d[i + 2]! === 2 &&
        [0, 1, 2, 3].every((k) => run[i + k]!.dur === DUR.eighth)
      ) found.add('alberti');
    }
    run = [];
  };
  for (const e of events) {
    if (e.kind === 'note' && e.pitches.length === 1) run.push({ d: dia(e.pitches[0]!), dur: e.duration });
    else {
      flush();
      if (e.kind === 'note' && e.pitches.length >= 3) found.add('block');
    }
  }
  flush();
  return PATTERNS.map((p) => p.id).filter((id) => found.has(id));
}

function patternBar(rng: Rng, id: PatternId, key: Key, staff: Staff): ScoreEvent[] {
  const lo = dia(RANGES[staff].low);
  const hi = dia(RANGES[staff].high);
  const between = (a: number, b: number): number => a + rng.int(b - a + 1);
  for (let attempt = 0; attempt < 2000; attempt++) {
    let events: ScoreEvent[];
    if (id === 'block') {
      const durs = rng.pick([[DUR.whole], [DUR.half, DUR.half], [DUR.quarter, DUR.quarter, DUR.quarter, DUR.quarter]]);
      events = durs.map((duration) => {
        const r = between(lo, hi - 4);
        return { kind: 'note', pitches: [0, 2, 4].map((o) => fromDia(r + o, key)), duration };
      });
    } else {
      const d = Array.from({ length: 8 }, () => between(lo, hi));
      const put = (at: number, vals: number[]): void => vals.forEach((v, i) => (d[at + i] = v));
      if (id === 'scale') {
        const k = between(4, 8);
        const dir = rng.pick([-1, 1]);
        const start = between(lo + (dir < 0 ? k - 1 : 0), hi - (dir > 0 ? k - 1 : 0));
        put(rng.int(9 - k), Array.from({ length: k }, (_, i) => start + dir * i));
      } else if (id === 'arpeggio') {
        const k = between(3, 4);
        const dir = rng.pick([-1, 1]);
        const at = rng.int(9 - k);
        const start = dir > 0 ? between(lo, hi - 2 * k) : between(lo + 2 * k, hi);
        put(at, Array.from({ length: k }, (_, i) => start + 2 * dir * i));
      } else if (id === 'alberti') {
        const r = between(lo, hi - 4);
        const grp = [r, r + 4, r + 2, r + 4];
        put(rng.pick([0, 4]), grp);
        if (rng.next() < 0.5) {
          put(0, grp);
          put(4, grp);
        }
      } else {
        const k = between(3, 4);
        put(rng.int(9 - k), Array(k).fill(between(lo, hi)));
      }
      events = d.map((v) => noteEvent(fromDia(v, key), DUR.eighth));
    }
    const found = detectPatterns(events);
    if (found.length === 1 && found[0] === id && events.every((e) => e.kind !== 'note' || e.pitches.every((p) => dia(p) >= lo && dia(p) <= hi))) return events;
  }
  throw new Error(`could not generate pattern ${id}`);
}

const level3: QuizLevel = {
  level: 3,
  title: { de: 'Muster erkennen', en: 'Spot patterns' },
  concept: {
    de: 'Viele Takte bestehen aus wiederkehrenden Bausteinen: Läufe, Dreiklänge, Alberti-Bässe, Akkorde und Tonwiederholungen.',
    en: 'Many bars are built from familiar blocks: runs, broken chords, Alberti basses, chords and repeated notes.',
  },
  mnemonic: {
    de: 'Schritte = Lauf, Terzen = Dreiklang, tief-hoch-Mitte-hoch = Alberti',
    en: 'Steps = run, thirds = broken chord, low-high-middle-high = Alberti',
  },
  generate(rng, weights, lang) {
    const pattern = pickWeighted(rng, PATTERNS, (p) => `read:3:${p.id}`, weights);
    const staff = rng.pick<Staff>(['treble', 'bass']);
    const key = rng.pick(READ_KEYS);
    const events = patternBar(rng, pattern.id, key, staff);
    return {
      srsKey: `read:3:${pattern.id}`,
      prompt: tr(lang, 'Welches Muster steckt in diesem Takt?', 'Which pattern is in this bar?'),
      score: { staves: staff, key, time: FOUR_FOUR, measures: [{ [staff]: events }] },
      display: 'show',
      answer: { kind: 'choice', options: PATTERNS.map((p) => ({ id: p.id, label: p.label[lang] })), correct: pattern.id },
      solution: `${pattern.label[lang]}: ${pattern.hint[lang]}`,
    };
  },
};

// ---- Level 4: spot the difference ----

const level4: QuizLevel = {
  level: 4,
  title: { de: 'Fehler finden', en: 'Spot the mistake' },
  concept: {
    de: 'Beim Hören hilft die Notenzeile als Landkarte: Wo weicht der Klang vom Notierten ab?',
    en: 'While listening, use the staff as a map: where does the sound differ from the written notes?',
  },
  mnemonic: {
    de: 'Beim Mitlesen den Finger mitführen und beim Abweichen anhalten.',
    en: 'Follow along with your finger and stop where it sounds different.',
  },
  generate(rng, weights, lang) {
    const key = rng.pick(READ_KEYS);
    const opts = { clef: 'treble' as const, key, rhythmLevel: 3, ...TREBLE };
    const measures = [melodyBar(rng, opts), melodyBar(rng, opts)];
    const spots = measures.flatMap((ev, m) => ev.flatMap((e, i) => (e.kind === 'note' ? [{ m, i }] : [])));
    const lo = dia(TREBLE.low);
    const hi = dia(TREBLE.high);
    const flat = spots.map(({ m, i }) => ({ m, i, p: (measures[m]![i] as { pitches: Pitch[] }).pitches[0]! }));
    const type = pickWeighted(rng, ['step', 'third'] as const, (t) => `read:4:${t}`, weights);
    for (let attempt = 0; attempt < 2000; attempt++) {
      const at = rng.int(flat.length);
      const { m, i, p } = flat[at]!;
      const size = type === 'step' ? 1 : 2;
      const near = [flat[at - 1]?.p, flat[at + 1]?.p].filter((x): x is Pitch => !!x).map(dia);
      const d = dia(p) + rng.pick([-size, size]);
      if (d < lo || d > hi || near.includes(d)) continue;
      const newP = fromDia(d, key);
      const played = measures.map((ev, mi) =>
        mi === m ? ev.map((e, ei) => (ei === i ? noteEvent(newP, e.duration) : e)) : ev,
      );
      const ref: NoteRef = { measure: m, staff: 'treble', index: i };
      return {
        srsKey: `read:4:${type}`,
        prompt: tr(lang, 'Eine Note klingt anders, als sie notiert ist. Welche?', 'One note sounds different from what is written. Which one?'),
        score: { staves: 'treble', key, time: FOUR_FOUR, measures: measures.map((ev) => ({ treble: ev })) },
        display: 'show',
        audio: scoreToAudio({ staves: 'treble', key, time: FOUR_FOUR, measures: played.map((ev) => ({ treble: ev })) }, 90),
        answer: { kind: 'note', correct: ref },
        solution: tr(
          lang,
          `Notiert ${formatNote(p, lang)}, gespielt ${formatNote(newP, lang)}.`,
          `Written ${formatNote(p, lang)}, played ${formatNote(newP, lang)}.`,
        ),
      };
    }
    throw new Error('level 4: no changeable note found');
  },
};

// ---- Level 5: grand staff ----

const level5: QuizLevel = {
  level: 5,
  title: { de: 'Blitz-Takt beide Hände', en: 'Flash bar, both hands' },
  concept: {
    de: 'Im Klaviersystem liest du zwei Zeilen gleichzeitig: oben die Melodie, unten die Begleitung.',
    en: 'On the grand staff you read two lines at once: the melody on top, the accompaniment below.',
  },
  mnemonic: {
    de: 'Rechte Hand: Melodie. Linke Hand: Akkordtöne von Tonika oder Dominante.',
    en: 'Right hand: melody. Left hand: chord tones of the tonic or dominant.',
  },
  generate(rng, weights, lang) {
    const type = pickWeighted(rng, ['right', 'left'] as const, (t) => `read:5:${t}`, weights);
    const key = rng.pick(READ_KEYS);
    const right = melodyBar(rng, { clef: 'treble', key, rhythmLevel: 3, ...TREBLE });
    const root = STEPS.indexOf(key.tonic.step) + rng.pick([0, 4]);
    const pool = Array.from({ length: dia(BASS.high) - dia(BASS.low) + 1 }, (_, i) => dia(BASS.low) + i).filter((d) =>
      [0, 2, 4].some((o) => (d - root - o) % 7 === 0),
    );
    const left = rng.pick([[DUR.whole], [DUR.half, DUR.half]]).map((dur) => noteEvent(fromDia(rng.pick(pool), key), dur));
    const p = type === 'right' ? pickNote('highest', notesOf(right)) : pickNote('lowest', notesOf(left));
    return {
      srsKey: `read:5:${type}`,
      prompt:
        type === 'right'
          ? tr(lang, 'Welcher Ton war der höchste der rechten Hand?', 'Which was the highest note in the right hand?')
          : tr(lang, 'Welcher Ton war der tiefste der linken Hand?', 'Which was the lowest note in the left hand?'),
      score: { staves: 'grand', key, time: FOUR_FOUR, measures: [{ treble: right, bass: left }] },
      display: 'flash',
      flashMs: 4000,
      answer: { kind: 'choice', options: LETTERS(key, lang), correct: p.step },
      solution: tr(
        lang,
        `Der ${type === 'right' ? 'höchste Ton der rechten' : 'tiefste Ton der linken'} Hand war ${formatNote(p, lang)}.`,
        `The ${type === 'right' ? 'highest note in the right' : 'lowest note in the left'} hand was ${formatNote(p, lang)}.`,
      ),
    };
  },
};

export const READING_LEVELS: readonly QuizLevel[] = [
  flashLevel(
    1,
    { de: 'Blitz-Takt', en: 'Flash bar' },
    {
      de: 'Ein Takt blitzt kurz auf. Erfasse die Form der Melodie, nicht jede einzelne Note.',
      en: 'A bar flashes up briefly. Take in the shape of the melody, not every single note.',
    },
    'treble',
  ),
  flashLevel(
    2,
    { de: 'Blitz-Takt Bass', en: 'Flash bar, bass clef' },
    {
      de: 'Dasselbe im Bassschlüssel: die Linien und Zwischenräume haben andere Namen.',
      en: 'The same in the bass clef: the lines and spaces have different names.',
    },
    'bass',
  ),
  level3,
  level4,
  level5,
];
