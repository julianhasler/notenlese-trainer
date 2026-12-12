# Reading and Theory Expansion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add reading drills and music theory for intermediate pianists: three new quiz modules (Lesen, Tonarten, Harmonik), new levels in Akkorde and Rhythmus, and a question mode for imported scores.

**Architecture:** Pure generators in `src/core/theory/` produce `Question` objects; a VexFlow score renderer (`src/notation/score.ts`) draws any `ScoreSpec`; one generic React component (`src/modules/quiz/QuizModule.tsx`) runs rounds for every new module. Existing modules get appended levels only.

**Tech Stack:** Vite, React 19, TypeScript strict, Vitest, VexFlow 5, OSMD, Tone.js.

**Spec:** `docs/superpowers/specs/2026-12-11-reading-theory-design.md`

## Global Constraints

- No new npm dependencies.
- `src/core/` imports nothing from `audio/`, `notation/` or `react` (an ESLint rule enforces it).
- Internal pitch names English: `{ step: 'C'|'D'|'E'|'F'|'G'|'A'|'B', alter: -1|0|1, octave }`, C4 = middle C. German display only via `formatGerman()` from `src/core/pitch/format.ts`. Generated notes never need double accidentals.
- Durations are integer ticks, quarter = 480 (`DUR` in `src/core/model/types.ts`).
- Randomness only via `createRng(seed)` / the `Rng` type from `src/core/model/rng.ts`; `weightedIndex(rng, weights)` for weighted picks; default SRS weight 2.
- Saved progress is keyed by level number: existing levels keep their numbers, new levels are appended.
- Every quiz question has exactly one correct answer; option ids and labels are unique within a question.
- UI text Swiss German (ss, never ß); code, identifiers, commits English. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Audio only after a user gesture: `await ensureAudio(); await waitForPiano();` in a click handler. Keyboard via `useGuardedKeydown` from `src/input/tapInput`.
- Notation only through VexFlow (`vexflow/bravura`) or OSMD, never hand-drawn SVG.
- Done means `npm test`, `npm run typecheck`, `npm run lint` all green.

## Review Focus

1. A generator emits an ambiguous question (e.g. "highest note" when the highest pitch class appears in two octaves is fine, but two different correct options is not; a relative major offered where the signature alone is shown) → each generator task runs 500 seeded questions per level through `validateQuestion` and a uniqueness check.
2. A key, scale or voicing needs a double accidental (Cb major, Gb harmonic minor, dim7 on F) → generators filter with the spelling functions; tests assert every generated pitch has `alter` in −1..1.
3. A flash question can be answered while the bar is still visible, or by key press during the flash → `QuizModule` ignores answers until the score is hidden (Task 8 test).
4. Generated notes drift far off the staff → reading generators assert pitch ranges (treble C4–G5, bass E2–C4).
5. An imported score with no key signature, no recognisable chords or a single part → "Fragen" mode offers only the question types it can build and shows a German message when it can build none (Task 11 test).

---

### Task 1: Keys and scales (core)

**Files:**
- Create: `src/core/theory/keys.ts`, `src/core/theory/scales.ts`, `src/core/theory/index.ts`
- Test: `src/core/theory/keys.test.ts`

**Interfaces:**
- Consumes: `NoteName` from `src/core/chord/chord.ts`; `transpose`, `midiNumber` helpers from `src/core/chord/chord.ts` / `src/core/model/pitch.ts`; `formatGerman`.
- Produces:
  - `type Mode = 'major' | 'minor'`; `type Key = { tonic: NoteName; mode: Mode }`
  - `MAJOR_KEYS: readonly Key[]` (15, ordered by fifths −7..7: Ces Ges Des As Es B F C G D A E H Fis Cis) and `MINOR_KEYS: readonly Key[]` (their relative minors, same order)
  - `keyFifths(key: Key): number` (−7..7)
  - `keyAccidentals(key: Key): NoteName[]` (altered notes in signature order)
  - `alterInKey(step: Step, key: Key): Alter`
  - `relativeKey(key: Key): Key`
  - `keyName(key: Key): string` ("G-Dur", "e-Moll", "Ces-Dur", "es-Moll"; minor tonic lower case)
  - `type ScaleType = 'major' | 'naturalMinor' | 'harmonicMinor' | 'melodicMinor' | 'ionian' | 'dorian' | 'phrygian' | 'lydian' | 'mixolydian' | 'aeolian' | 'locrian'`
  - `SCALE_LABELS: Record<ScaleType, string>`: Dur, natürliches Moll, harmonisches Moll, melodisches Moll, Ionisch, Dorisch, Phrygisch, Lydisch, Mixolydisch, Äolisch, Lokrisch
  - `spellScale(root: Pitch, type: ScaleType): Pitch[] | null` (8 ascending notes incl. octave; null if a double accidental is needed; melodic minor = ascending form)
  - `scaleRoots(type: ScaleType): NoteName[]` (members of `ROOTS` that spell)

- [ ] **Step 1: Write failing tests** in `keys.test.ts`:
  - `keyAccidentals({tonic:D,major})` → `[F#, C#]`; Es-Dur → `[Bb, Eb, Ab]`; Cis-Dur has 7 sharps; `keyFifths` of Ces-Dur is −7.
  - `keyName` for G major "G-Dur", e minor "e-Moll", Cb major "Ces-Dur", eb minor "es-Moll", B major "H-Dur", Bb major "B-Dur".
  - `relativeKey(G-Dur)` is e-Moll; every key in MAJOR_KEYS/MINOR_KEYS has `keyAccidentals(k).length === Math.abs(keyFifths(k))`.
  - `spellScale(C4,'harmonicMinor')` → C D Eb F G Ab B C5; `spellScale(D4,'dorian')` → D E F G A B C D5; `spellScale(F4,'lydian')` → F G A B C D E F5; melodic minor on A → A B C D E F# G# A.
  - `spellScale(Gb4,'harmonicMinor')` is null (it would need Bbb); every scale from `scaleRoots(t)` has 8 notes, ascending midi, alters within −1..1.
- [ ] **Step 2:** Run `npx vitest run src/core/theory` → FAIL (modules missing).
- [ ] **Step 3:** Implement. Scale semitone patterns from the root: major/ionian 0 2 4 5 7 9 11; natural minor/aeolian 0 2 3 5 7 8 10; harmonic 0 2 3 5 7 8 11; melodic 0 2 3 5 7 9 11; dorian 0 2 3 5 7 9 10; phrygian 0 1 3 5 7 8 10; lydian 0 2 4 6 7 9 11; mixolydian 0 2 4 5 7 9 10; locrian 0 1 3 5 6 8 10; diatonic step i for degree i (use `transpose(root, i, semis)`).
- [ ] **Step 4:** Run `npx vitest run src/core/theory` → PASS; `npm run typecheck && npm run lint` clean.
- [ ] **Step 5:** Commit `Add key and scale theory to core`.

### Task 2: Seventh-chord qualities and Akkorde level 6

**Files:**
- Modify: `src/core/chord/chord.ts`, `src/core/chord/levels.ts`, `src/core/chord/chord.test.ts`, `src/modules/chords/ChordModule.tsx` (only if the inversion type or labels need it)

**Interfaces:**
- Produces: `ChordQuality` gains `'maj7' | 'min7' | 'halfdim7' | 'dim7'`; `Inversion = 0 | 1 | 2 | 3`; `chordTones(quality): number` (3 or 4); `QUALITY_LABELS` additions: maj7 "Maj7", min7 "Moll7", halfdim7 "halbvermindert", dim7 "vermindert7"; `chordName` additions "Gmaj7", "Gm7", "Gø7", "G°7"; `inversionName(quality, inv)` for every four-note quality: Grundstellung, "1. Umkehrung (Quintsextakkord)", "2. Umkehrung (Terzquartakkord)", "3. Umkehrung (Sekundakkord)". add9 keeps its current naming and never gets inversion 3.
- Tone table (diatonic steps, semitones): maj7 adds [6,11] to major; min7 adds [6,10] to minor; halfdim7 adds [6,10] to dim; dim7 adds [6,9] to dim.

- [ ] **Step 1: Failing tests** in `chord.test.ts`: spellings on G: maj7 G B D F#, min7 G Bb D F, halfdim7 G Bb Db F, dim7 on B: B D F Ab; `voiceChord` of G7 inversion 3 has F in the bass; names `chordName({root:G,quality:'halfdim7'})` = "Gø7"; `inversionName('maj7',3)` = "3. Umkehrung (Sekundakkord)". Change the "at least eight roots" test to require ≥ 6 for `dim7` and ≥ 8 for the rest. Level 6 test: `pickChord(CHORD_LEVELS[5])` over 400 seeds yields all of dom7, maj7, min7, halfdim7, dim7 and inversions 0–3.
- [ ] **Step 2:** `npx vitest run src/core/chord` → FAIL.
- [ ] **Step 3:** Implement; in `voiceChord` inversion 3 raises the first three core tones. Append level 6 to `CHORD_LEVELS`: title "Weitere Septakkorde", qualities `['dom7','maj7','min7','halfdim7','dim7']`, inversions `[0,1,2,3]`, concept text explaining the four seventh types by their intervals. `pickChord` must only choose inversion 3 for four-note qualities. Levels 1–5 unchanged. The quality buttons in `ChordModule` already follow the level; check keys 1–5 still map.
- [ ] **Step 4:** Tests, typecheck, lint green; open `#/akkorde` level 6 in the dev server and answer one question.
- [ ] **Step 5:** Commit `Add seventh-chord qualities and inversions to chord module`.

### Task 3: Harmony core

**Files:**
- Create: `src/core/theory/harmony.ts`, `src/core/theory/harmony.test.ts`

**Interfaces:**
- Consumes: Task 1 `Key`, `alterInKey`, `spellScale`; Task 2 `ChordQuality`, `spellChord`, `samePitchClass`.
- Produces:
  - `type DiatonicChord = { numeral: string; degree: number; root: NoteName; quality: ChordQuality }`
  - `diatonicTriads(key: Key): DiatonicChord[]` (major: I ii iii IV V vi vii°; minor: i ii° III iv V VI vii°, harmonic minor leading tone for V and vii°, III major)
  - `diatonicSevenths(key: Key): DiatonicChord[]` (major only: Imaj7 ii7 iii7 IVmaj7 V7 vi7 viiø7)
  - `identifyChord(pitches: Pitch[]): { root: NoteName; quality: ChordQuality; inversion: number } | null` (any octave, doublings allowed; triads, dom7, maj7, min7, halfdim7, dim7; dim7 root = lowest-sounding member's chord root by stacking thirds from the bass when symmetric; null otherwise)
  - `type Cadence = 'authentic' | 'plagal' | 'half' | 'deceptive'`; `CADENCE_LABELS` = Ganzschluss, Plagalschluss, Halbschluss, Trugschluss
  - `voiceProgression(key: Key, degrees: number[]): Pitch[][]` (each chord `[bass, alto/tenor..., soprano]`: bass octave 2–3 in E2–C4, three upper voices close position within C4–G5, upper voices move to the nearest chord tones, no crossing)
  - `type Figures = '' | '6' | '6/4' | '7' | '6/5' | '4/3' | '4/2'`
  - `realizeFigures(key: Key, bass: NoteName, figures: Figures): { root: NoteName; quality: ChordQuality; inversion: number }` (diatonic: '' and '7' root position on the bass; 6 and 6/5 → bass is the third; 6/4 and 4/3 → bass is the fifth; 4/2 → bass is the seventh; minor uses harmonic minor)
  - `type NonChordTone = 'passing' | 'neighbor' | 'suspension'`; `NCT_LABELS` = Durchgangston, Wechselnote, Vorhalt

- [ ] **Step 1: Failing tests:** G major triads numerals and roots (vii° = F# dim); A minor: V = E major, vii° = G# dim, III = C major; C major sevenths V7 = G dom7, viiø7 = B halfdim7; `identifyChord([E3,G4,C5])` = C major inversion 1; `[G2,B3,D4,F4]` = G dom7 root; `[B3,D4,F4,Ab4]` = B dim7; `[C4,D4,E4]` = null; `voiceProgression(C major,[0,3,4,0])` returns 4 chords of 4 pitches, bass in E2–C4, uppers in C4–G5, each upper voice moves ≤ 7 semitones, no voice crossing; `realizeFigures(C major, E, '6')` = C major inv 1, `(C, F, '4/2')` = G dom7 inv 3, `(A minor, G#, '6/5')` = E dom7 inv 1.
- [ ] **Step 2:** `npx vitest run src/core/theory/harmony.test.ts` → FAIL.
- [ ] **Step 3:** Implement. For `voiceProgression`, voice the first chord in close position with the root on top-ish, then for each next chord choose the close-position inversion of the upper triad (or the 3 upper notes of a seventh chord, omitting the fifth) minimizing total semitone movement.
- [ ] **Step 4:** PASS, typecheck, lint.
- [ ] **Step 5:** Commit `Add diatonic harmony, chord identification and figured bass to core`.

### Task 4: Quiz model and Tonarten questions

**Files:**
- Create: `src/core/theory/quiz.ts`, `src/core/theory/keyQuestions.ts`, `src/core/theory/keyQuestions.test.ts`

**Interfaces:**
- Produces (in `quiz.ts`):
  ```ts
  export type Staff = 'treble' | 'bass';
  export type ScoreEvent =
    | { kind: 'note'; pitches: Pitch[]; duration: Ticks; tiedFromPrevious?: boolean; annotation?: string }
    | { kind: 'rest'; duration: Ticks };
  export type ScoreMeasure = { treble?: ScoreEvent[]; bass?: ScoreEvent[] };
  export type ScoreSpec = { staves: Staff | 'grand'; key?: Key; time?: TimeSignature; measures: ScoreMeasure[] };
  export type NoteRef = { measure: number; staff: Staff; index: number };
  export type AudioSpec = { bpm: number; notes: { tick: number; pitches: Pitch[]; durationTicks: Ticks }[] };
  export type QuizOption = { id: string; label: string };
  export type QuizAnswer =
    | { kind: 'choice'; options: QuizOption[]; correct: string }
    | { kind: 'multi'; options: QuizOption[]; correct: string[] }
    | { kind: 'note'; correct: NoteRef; followUp?: { options: QuizOption[]; correct: string } };
  export type GivenAnswer =
    | { kind: 'choice'; id: string }
    | { kind: 'multi'; ids: string[] }
    | { kind: 'note'; ref: NoteRef; followUp?: string };
  export type Question = {
    srsKey: string; prompt: string; score?: ScoreSpec;
    display: 'show' | 'flash' | 'hidden'; flashMs?: number;
    audio?: AudioSpec; answer: QuizAnswer; solution: string;
  };
  export type QuizLevel = {
    level: number; title: string; concept: string; mnemonic?: string;
    generate(rng: Rng, weights: Record<string, number>): Question;
  };
  export function isCorrect(q: Question, given: GivenAnswer): boolean;
  export function scoreToAudio(spec: ScoreSpec, bpm: number): AudioSpec;
  export function validateQuestion(q: Question): string[]; // empty = valid
  export function withDistractors(rng: Rng, correct: QuizOption, pool: QuizOption[], count: number): QuizOption[]; // shuffled, unique by id and label
  export function pickWeighted<T>(rng: Rng, items: readonly T[], keyOf: (t: T) => string, weights: Record<string, number>): T;
  ```
  `validateQuestion` checks: option ids and labels unique, correct ids present, `flash` has `flashMs > 0`, a `note` answer's ref exists in `score`, `hidden` has `audio`, every pitch in score/audio has alter −1..1.
- Produces (in `keyQuestions.ts`): `KEY_LEVELS: readonly QuizLevel[]` with the seven Tonarten levels from the spec (titles: Dur bis 3 Vorzeichen, Alle Dur-Tonarten, Moll-Tonarten, Vorzeichen einer Tonart, Tonleitern, Kirchentonarten, Tonleitern nach Gehör). Level 1–2: score = treble staff with key signature and no notes (`measures: [{ treble: [] }]`), 4 options. Level 3: key signature + minor tonic triad as one whole-note chord; options include `relativeKey`. Level 4: prompt "Welche Töne sind in {keyName} erhöht?" or "…erniedrigt?" (C major / a minor: "Welche Töne haben in C-Dur ein Vorzeichen?" with an extra option id `none` labelled "Keine"); `multi` with 7 letter options (labels via `formatGerman` with alter 0, i.e. C D E F G A H) — correct = steps altered. Level 5–6: one-octave scale as quarter notes in 4/4 (two bars), treble, no key signature. Level 7: same, `display: 'hidden'`, options as spec. srsKeys `key:{fifths}:{mode}`, `keyacc:{fifths}:{mode}`, `scale:{type}`.

- [ ] **Step 1: Failing tests:** `isCorrect` for each answer kind (multi exact set, order-insensitive; note requires matching followUp when present); `validateQuestion` rejects duplicate labels and a missing ref; for each KEY_LEVEL, 500 questions from `createRng(1)` all validate, level 1 only uses keys with ≤ 3 accidentals, level 3 options always contain both the minor key and its relative major, level 7 is `hidden` with audio of 8 notes; `scoreToAudio` of two quarter notes gives ticks 0 and 480.
- [ ] **Step 2:** `npx vitest run src/core/theory/keyQuestions.test.ts` → FAIL.
- [ ] **Step 3:** Implement. Solutions are full German sentences, e.g. "Drei Kreuze (Fis, Cis, Gis): A-Dur." / "Harmonisches Moll: kleine Sexte und grosse Septime."
- [ ] **Step 4:** PASS, typecheck, lint.
- [ ] **Step 5:** Commit `Add quiz model and key questions`.

### Task 5: Harmonik questions

**Files:**
- Create: `src/core/theory/harmonyQuestions.ts`, `src/core/theory/harmonyQuestions.test.ts`

**Interfaces:**
- Consumes: Task 3 harmony functions, Task 4 quiz model.
- Produces: `HARMONY_LEVELS: readonly QuizLevel[]` — the seven levels from the spec (titles: Stufen in Dur, Stufen in Moll, Septakkorde als Stufen, Kadenzen, Kadenzen hören, Generalbass, Harmoniefremde Töne). Keys: major keys up to 4 accidentals, minor keys up to 3. Levels 1–3: grand staff, key signature, one whole-note chord in root position or an inversion (bass in left hand), prompt "Welche Stufe in {keyName}?", options = all 7 numerals of that level. Levels 4–5: `voiceProgression` of 3–4 chords as half notes on the grand staff in 4/4 (cadence = last two chords; earlier chords from I, IV, ii, vi), options the 4 cadence labels; level 5 `hidden`. Level 6: bass staff, key signature, one whole note with `annotation` = figures (rendered stacked, '6/4' means 6 over 4), options 4 chord names via `chordName`. Level 7: grand staff, one 4/4 bar; bass = whole-note chord; treble = 4–6 notes of quarters/eighths that are all chord tones except exactly one non-chord tone of the chosen type (passing: stepwise between two chord tones in the same direction; neighbor: step away and back to the same chord tone; suspension: tied over from a chord tone of the previous beat and resolving down by step), `answer.kind = 'note'` with followUp = the 3 NCT labels. srsKeys `numeral:{mode}:{numeral}`, `cadence:{type}`, `figures:{figures}`, `nct:{type}`.

- [ ] **Step 1: Failing tests:** 500 seeded questions per level validate; level 1 correct numeral matches the chord's degree via `identifyChord` on the score pitches; level 4 last two chords match the cadence type (authentic V→I, plagal IV→I, half ends on V, deceptive V→vi); level 7: exactly one treble note is not a chord tone and it is the `correct` ref, and its type equals `followUp.correct`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS, typecheck, lint.
- [ ] **Step 5:** Commit `Add harmony questions`.

### Task 6: Lesen questions

**Files:**
- Create: `src/core/theory/readingQuestions.ts`, `src/core/theory/readingQuestions.test.ts`

**Interfaces:**
- Consumes: Task 4 quiz model; `cellsForLevel`, `cellFits` from `src/core/rhythm/cells.ts`; Task 1 keys.
- Produces: `READING_LEVELS: readonly QuizLevel[]` — the five levels from the spec (titles: Blitz-Takt, Blitz-Takt Bass, Muster erkennen, Fehler finden, Blitz-Takt beide Hände) and `melodyBar(rng, opts: { clef: Staff; key: Key; rhythmLevel: number; low: Pitch; high: Pitch }): ScoreEvent[]` (one 4/4 bar, mostly steps and thirds, max leap a fifth, pitches diatonic to the key). Flash levels: `display: 'flash'`, `flashMs` 3000 (levels 1–2) and 4000 (level 5). Pitch questions (höchster/tiefster/erster/letzter Ton) use options of the 7 note letters; the label shows the note as written including its accidental (e.g. "Fis"), and if the asked note has an accidental the option for its letter carries it, so exactly one option is correct; "Wie viele Noten?" counts note onsets (tied continuations do not count), options "3"…"8". Level 3: patterns `scale` (Tonleiterlauf), `arpeggio` (gebrochener Dreiklang), `alberti` (Alberti-Bass: low–high–middle–high in eighths), `block` (Akkord), `repeat` (Tonrepetition); each bar contains exactly one recognisable pattern and fill notes that cannot form another. Level 4: two-bar melody shown, `audio` = the same melody with one note moved by a step or a third (still diatonic, not equal to a neighbour so the change is audible), answer `note` = that note. srsKeys `read:{level}:{questionType}`.

- [ ] **Step 1: Failing tests:** 500 seeded questions per level validate; ranges: treble C4–G5, bass E2–C4; every bar sums to 1920 ticks; level 4 audio differs from `scoreToAudio(score)` in exactly one note and that note is the correct ref; level 1 "Wie viele Noten?" correct id equals onset count; level 3 pattern detector (exported for the test as `detectPatterns(events)`) finds exactly the intended pattern.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS, typecheck, lint.
- [ ] **Step 5:** Commit `Add reading questions`.

### Task 7: Score renderer

**Files:**
- Create: `src/notation/score.ts`, `src/notation/ScoreView.tsx`
- Modify: `src/notation/index.ts` (export), `src/modules/rhythm/DemoPage.tsx` (DEV-only section rendering one question per level of KEY/HARMONY/READING levels with seed 1)

**Interfaces:**
- Consumes: Task 4 `ScoreSpec`, `NoteRef`; `vexKey`, palette approach from `src/notation/render.ts`.
- Produces:
  - `renderScore(container: HTMLElement, spec: ScoreSpec, opts: { width: number; colors?: Map<string, string>; ariaLabel: string }): { hits: (NoteRef & { x: number; y: number; width: number; height: number })[] }` — key `${measure}:${staff}:${index}` for `colors`.
  - `ScoreView` props: `{ spec: ScoreSpec; colors?: Map<string,string>; ariaLabel: string; maxWidth?: number; onNoteClick?: (ref: NoteRef) => void; selected?: NoteRef | null }`. When `onNoteClick` is set, each note gets a transparent focusable button overlay (`aria-label` "Note {n}"), Enter/Space activates, hover/focus outline in `--accent`.
- Rendering rules: grand staff with `StaveConnector` brace and single-left line, connected barlines; key signature via `addKeySignature` on every stave of the first measure; time signature on the first measure if present; accidentals only where the note differs from the key signature or an earlier note in the same bar on the same staff (add natural signs when cancelling); beams via `Beam.generateBeams` by beat; ties via `StaveTie`; empty staff measures (key-signature-only questions) render the stave without notes; `annotation` rendered with VexFlow `Annotation` below the note, '6/4'-style figures stacked as two lines.

- [ ] **Step 1:** Write `src/notation/score.test.ts`? Not possible without DOM fonts — instead write a pure helper `accidentalsFor(events: ScoreEvent[], key?: Key): (('#'|'b'|'n')|null)[][]` in `score.ts` with tests in `src/notation/accidentals.test.ts`: in D major, F# needs none, F needs 'n', a second F# after F in the same bar needs '#'.
- [ ] **Step 2:** `npx vitest run src/notation` → FAIL.
- [ ] **Step 3:** Implement `accidentalsFor`, `renderScore`, `ScoreView`, demo section.
- [ ] **Step 4:** Tests, typecheck, lint green; open `#/demo` in the dev server and check visually: grand staff brace, key signatures (Cis-Dur, Ces-Dur), figures under a bass note, beams in a flash bar, a cadence of four chords. No console errors.
- [ ] **Step 5:** Commit `Add VexFlow score renderer for quiz questions`.

### Task 8: QuizModule and the three new modules

**Files:**
- Create: `src/modules/quiz/QuizModule.tsx`, `src/modules/quiz/quizState.ts`, `src/modules/quiz/quizState.test.ts`
- Modify: `src/app/router.ts`, `src/app/App.tsx`, `src/app/Home.tsx`, `src/app/icons.tsx`, `src/styles.css`, `docs/SPEC.md`, `docs/ROADMAP.md`

**Interfaces:**
- Consumes: Task 4–6 levels, Task 7 `ScoreView`, existing `ui.tsx` components (PageHeader, LevelPicker, ConceptCard, RoundDots, RoundSummary, Stat), `round.ts`, `progress.ts`, `applyOutcome`, `playNotes`, `frequency`, `useGuardedKeydown`.
- Produces:
  - `quizState.ts`: pure reducer `quizReducer(state: QuizState, action: QuizAction): QuizState` with states `idle | showing | hidden-for-answer | answered | summary`; actions `start(question)`, `flashElapsed`, `answer(given)`, `next(question)`, `newRound`. Answers are ignored in `showing` when `display === 'flash'`.
  - `QuizModule` props `{ moduleKey: string; title: string; subtitle: string; tint: string; icon: () => JSX.Element; levels: readonly QuizLevel[] }`.
  - Routes `lesen`, `tonarten`, `harmonik`; NAV entries with labels Lesen, Tonarten, Harmonik and tints `reading`, `keys`, `harmony`; icons `ReadingIcon`, `KeysIcon`, `HarmonyIcon`; Home cards; colour tokens from the spec table.
- Behaviour per spec "UI": multi answers have a "Prüfen" button; note answers use `ScoreView.onNoteClick` and then show followUp buttons; after answering, the correct note is coloured `--grade-exact`, a wrong pick `--grade-missed`; "Anhören" plays `audio` (or `scoreToAudio(score, 80)`) by scheduling `playNotes` at `tick` offsets; hidden questions auto-play on start and on next; keys 1–9 choose options, R replays, Enter/ArrowRight next.
- Layout: mobile tab bar becomes scrollable (`overflow-x: auto`, `scroll-snap-type: x mandatory`, tabs `min-width: 64px`, `scroll-snap-align: start`, active tab `scrollIntoView({ inline: 'nearest', block: 'nearest' })` on route change); Home: `.module-grid > :last-child:nth-child(odd)` spans both columns at the two-column breakpoint.
- Docs: SPEC.md new sections "12. Lesen", "13. Tonarten", "14. Harmonik" (levels and rules, German, short); ROADMAP.md new "Phase 9 – Lesen und Theorie" with checkboxes for every spec goal, ticked when done.

- [ ] **Step 1: Failing tests** in `quizState.test.ts`: flash question ignores `answer` before `flashElapsed`; `answer` then `next` advances; after 10 answers state becomes `summary`; `newRound` resets counts.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implement reducer, component, integration, CSS, docs.
- [ ] **Step 4:** Tests, typecheck, lint green. In the dev server: play one question in every level of all three modules (desktop), check a flash level hides after 3 s and only then accepts answers, a note-click level on a 375×812 viewport, light and dark mode; the tab bar scrolls and the active tab is visible. No console errors.
- [ ] **Step 5:** Commit `Add Lesen, Tonarten and Harmonik quiz modules`.

### Task 9: Akkorde level 7 "Grosses System"

**Files:**
- Modify: `src/core/chord/chord.ts` (add `voiceGrandStaff(chord: Chord): { bass: Pitch[]; treble: Pitch[] }`), `src/core/chord/levels.ts`, `src/core/chord/chord.test.ts`, `src/modules/chords/ChordModule.tsx`

**Interfaces:**
- Consumes: Task 2 qualities, Task 7 `ScoreView`.
- Produces: `ChordLevel` gains optional `grandStaff?: boolean`; level 7 "Grosses System" with all ten qualities and inversions 0–3 (inversion 3 only for four-note chords), `grandStaff: true`. `voiceGrandStaff`: bass = the inversion's bass note in octave 2–3 (within E2–C4), treble = the remaining chord tones in close position within C4–G5.

- [ ] **Step 1: Failing tests:** `voiceGrandStaff` of G major inversion 1 → bass [B2 or B3] and treble pitch classes {D, G}; ranges hold for all roots/qualities/inversions that spell.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implement; `ChordModule` renders `ScoreView` with `staves: 'grand'` for grand-staff levels and `NotesView` otherwise; playback uses both staves.
- [ ] **Step 4:** Tests, typecheck, lint; answer two questions at `#/akkorde` level 7 in the dev server.
- [ ] **Step 5:** Commit `Add grand-staff chord level`.

### Task 10: Rhythmus levels 9–11

**Files:**
- Modify: `src/core/rhythm/cells.ts`, `src/core/rhythm/generator.ts`, `src/core/rhythm/rhythm.test.ts`, `src/modules/rhythm/RhythmModule.tsx` (count-in and metronome for 6/8), `src/modules/shared/playback.ts` if click spacing is computed there

**Interfaces:**
- Produces: `TimeSignature { beats: 6, beatUnit: 8 }` supported end to end; cells for 6/8 with `meters: [6]` measured in eighths-as-thirds of a dotted-quarter beat (an implementer choice, but `cellFits` and the generator must fill exactly `measureTicks` = 1440 ticks); level 9 "6/8-Takt" (cells: three eighths, dotted quarter, quarter+eighth, eighth+quarter, dotted half), level 10 "Überbindungen" (4/4 cells with `tiedFromPrevious` across a beat, e.g. quarter tied to eighth + eighth), level 11 "Alles gemischt" (all cells, meters 4/4, 3/4, 6/8). Metronome and count-in click every dotted quarter (720 ticks) in 6/8, accent on the first.

- [ ] **Step 1: Failing tests:** extend the existing property test to levels 9–11 (1000 exercises each fill every measure exactly); level 9 exercises are 6/8 only; level 10 contains at least one tie across a beat in 200 seeded exercises; onsets of a tied note are not targets (existing `targetOnsets` behaviour).
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implement; check `renderExercise` beams 6/8 in groups of three eighths (it already uses `Fraction(3, 8)`).
- [ ] **Step 4:** Tests, typecheck, lint; play level 9 once in the dev server: count-in two clicks per bar, notation beamed in threes.
- [ ] **Step 5:** Commit `Add 6/8, ties and mixed rhythm levels`.

### Task 11: Stücke mode "Fragen"

**Files:**
- Create: `src/core/theory/scoreQuestions.ts`, `src/core/theory/scoreQuestions.test.ts`
- Modify: `src/modules/musicxml/osmdScore.ts` (add `extractSlices`), `src/modules/musicxml/MusicXmlModule.tsx`

**Interfaces:**
- Consumes: Task 3 `identifyChord`, Task 1 `keyName`, `MAJOR_KEYS`, Task 4 quiz model.
- Produces:
  - `type ScoreSlice = { step: number; measure: number; pitches: Pitch[] }` (all notes sounding at a cursor step across all parts, including held notes)
  - `type PieceFacts = { fifths: number | null; mode: 'major' | 'minor' | null; finalBass: NoteName | null; time: TimeSignature | null; slices: ScoreSlice[] }`
  - `buildPieceQuestions(facts: PieceFacts, rng: Rng, max = 10): (Question & { cursorStep?: number })[]` — key question only if `fifths !== null` (mode from MusicXML if given, else major unless the final bass is the relative minor tonic); time question only if `time !== null`; chord questions only for slices where `identifyChord` returns non-null, spread across the piece, no two identical consecutive answers. Returns `[]` if nothing can be asked.
  - `extractSlices(osmd): PieceFacts` in `osmdScore.ts` (verify OSMD API names in `node_modules/opensheetmusicdisplay` typings: cursor iterator, `CurrentVoiceEntries`, key and rhythm instructions).
  - MusicXmlModule: third mode button "Fragen" next to "Anhören" / "Mitklopfen"; chord questions move the OSMD cursor to `cursorStep` and colour it; reuse RoundDots/RoundSummary and the choice buttons; German message "Zu diesem Stück kann ich keine Fragen stellen." when the list is empty.

- [ ] **Step 1: Failing tests:** facts with `fifths: 2, mode: null, finalBass: D` → key question correct "D-Dur"; with `finalBass: B` → "h-Moll"; `fifths: null` → no key question; slices `[C4,E4,G4]` and `[C4,D4]` → one chord question; all questions validate; empty facts → `[]`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Tests, typecheck, lint; load each bundled example piece in the dev server, answer three questions, and confirm the cursor marks the asked chord.
- [ ] **Step 5:** Commit `Add question mode for imported scores`.
