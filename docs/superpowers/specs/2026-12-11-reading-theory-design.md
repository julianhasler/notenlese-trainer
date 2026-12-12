# Reading and theory expansion: design

Status: approved by the owner on 2026-12-11 ("I want you to add all of them").

## Intent

The owner is an intermediate pianist who wants to sight-read better. The app was built for
beginners; this expansion adds reading drills and music theory for intermediate and advanced
players. All answers are given on screen (buttons, clicking a note). No instrument input: the
owner ruled out connecting the piano.

## Goals

Add all 13 ideas from the brainstorm:

| Id | Idea | Where it lands |
|---|---|---|
| R1 | Grand-staff reading | Akkorde level 7 "Grosses System"; also Lesen level 5 |
| R2 | Flash bar | Lesen levels 1, 2, 5 |
| R3 | Spot the difference | Lesen level 4 |
| R4 | Key fluency | Tonarten levels 1–4 |
| R5 | Pattern spotting | Lesen level 3 |
| R6 | Harder rhythm | Rhythmus levels 9–11 |
| R7 | Questions on real scores | Stücke: new mode "Fragen" |
| T1 | Scales and modes | Tonarten levels 5–7 |
| T2 | All seventh chords | Akkorde level 6 |
| T3 | Roman numerals | Harmonik levels 1–3 |
| T4 | Cadences | Harmonik levels 4–5 |
| T5 | Non-chord tones | Harmonik level 7 |
| T6 | Figured bass | Harmonik level 6 |

## Non-goals and anti-goals

- No MIDI or microphone input.
- No new npm dependencies (project rule).
- Do not renumber existing levels: saved progress is keyed by level number. New levels are
  appended.
- Do not refactor the existing Rhythmus, Tonhöhe, Intervalle or Akkorde modules beyond what a
  feature needs.
- Never draw notation by hand: VexFlow (generated) or OSMD (MusicXML) only.
- A quiz that can produce an ambiguous question (two correct options) is a bug. Generators must
  guarantee exactly one correct answer, and tests check it.

## Constraints (from CLAUDE.md, binding)

- `core/` is pure logic, fully tested, imports nothing from audio, notation or React.
- Internal pitch names English (`step` + `alter`), German display only via `formatGerman()`.
- Integer ticks, quarter = 480.
- Randomness only through `createRng(seed)`; every generator takes an `Rng`.
- Audio starts only from a user gesture (`ensureAudio()` in a click/key handler).
- Keyboard handlers through `useGuardedKeydown`.
- UI in Swiss German (ss, never ß); code, identifiers and commits in English.
- `npm test`, `npm run typecheck`, `npm run lint` green before any task is done.

## Approaches considered

1. **One generic quiz engine (chosen).** Core generators produce `Question` objects (score to
   show, audio to play, answer kind, correct answer, German solution text). One React
   component, `QuizModule`, renders any question, handles rounds, progress, spaced repetition,
   flash timing, ear-training levels and keyboard. New modules are mostly data plus
   generators. Trade-off: one more abstraction, but three new modules and fourteen question
   types would otherwise mean copying the Akkorde module three times.
2. **A hand-written module per feature,** like the current Akkorde module. Most control, but
   about 3× the UI code and inconsistent behaviour across modules.
3. **Fold everything into existing modules as levels.** Fewest nav entries, but theory topics
   like cadences do not fit any existing module and level pickers would become very long.

Chosen: 1, with features that naturally extend an existing module (Akkorde, Rhythmus, Stücke)
added there instead.

## Design

### New core: `src/core/theory/`

- `keys.ts`: the 15 major keys (0–7 sharps or flats) and their relative minors;
  `keyAccidentals(key)` (which steps are altered, in signature order); German key names
  ("G-Dur", "e-Moll", "Ces-Dur", "es-Moll") via `formatGerman`.
- `scales.ts`: spelling of major, natural / harmonic / melodic (ascending) minor and the seven
  church modes from a root; `null` when a double accidental would be needed.
- `harmony.ts`: diatonic triads and seventh chords of a key, roman numerals (major: I ii iii IV
  V vi vii°; harmonic minor: i ii° III iv V VI vii°; sevenths in major: Imaj7 ii7 iii7 IVmaj7 V7
  vi7 viiø7), `identifyChord(pitches)` (root and quality from any voicing; `null` if not a
  known chord), cadence types, figured-bass interpretation, non-chord-tone classification.
- `quiz.ts`: the `Question` model shared by all quiz generators:
  - `ScoreSpec`: `staves: 'treble' | 'bass' | 'grand'`, optional key signature, optional time
    signature, measures of events per staff (notes, chords, rests, integer ticks), optional
    text annotation per event (figures, labels).
  - `audio`: list of `{ tick, pitches, durationTicks }` plus bpm; may differ from the score
    (spot the difference).
  - `display`: `'show' | 'flash'` (hide after `flashMs`) `| 'hidden'` (ear training, revealed
    after the answer).
  - `answer`: `choice` (one of N labelled options), `multi` (a set of options, exact match),
    `note` (click one note in the score; optional follow-up `choice`, both must be right).
  - `srsKey`, `prompt` (German), `solution` (German text shown after answering).
- Level generators per topic: `keyQuestions.ts`, `harmonyQuestions.ts`,
  `readingQuestions.ts`, each exporting `*_LEVELS` with `{ level, title, concept, mnemonic?,
  generate(rng, weights) }`.

### Notation: `renderScore` and `ScoreView`

`src/notation/score.ts` renders a `ScoreSpec` with VexFlow: single staff or grand staff with
brace and connected barlines, key and time signature, real durations, beams, chords,
accidentals (respecting the key signature within a bar), ties, annotations under notes. It
returns note hit boxes `{ index, staff, x, y, width, height }` so the UI can make notes
clickable and colour them. `ScoreView` is the React wrapper (resize-aware like `NotesView`).

### UI: `src/modules/quiz/QuizModule.tsx`

Props: module key (progress and colour), title, subtitle, tint, icon, levels. Behaviour copies
the Akkorde module: PageHeader, LevelPicker with recommendation, ConceptCard, Start button
(ensureAudio + waitForPiano), rounds of 10 with RoundDots and RoundSummary, progress recorded
at round end, SRS outcome per `srsKey`, feedback line with the solution, "Anhören" button when
the question has audio, keys 1–9 for options, R replay, Enter / ArrowRight next. Flash: the
score is visible for `flashMs`, then replaced by a placeholder, and the answer buttons appear
only after it is hidden. Note-click questions: notes highlight on hover/focus, are keyboard
reachable, and the correct note is coloured after answering.

### New modules and integration

| Route | Label | Module key / tint | Colour (base / hi / dk / dk-hi / dk-ink) |
|---|---|---|---|
| `lesen` | Lesen | `reading` | `#2f7550` / `#3f9468` / `#7cc59f` / `#a0d7ba` / `#0a2417` |
| `tonarten` | Tonarten | `keys` | `#8a6510` / `#ad8220` / `#ddb75a` / `#e9cd88` / `#261a02` |
| `harmonik` | Harmonik | `harmony` | `#45607a` / `#5e7c99` / `#9ab6d2` / `#b9cde2` / `#0e1a26` |

Each gets a NAV entry, icon in `icons.tsx` (existing SVG style), `MODULE_OF` entry, Home card,
and colour tokens wired exactly like `chords` (light, both dark selectors, `.tint-*`).
With nine nav entries the mobile tab bar becomes a horizontally scrollable row (scroll-snap,
each tab at least 64px wide, the active tab scrolled into view on route change). On Home, an
odd last module card spans both columns.

### Levels

**Tonarten**
1. Dur bis 3 Vorzeichen: key signature → major key (4 options).
2. Alle Dur-Tonarten: up to 7 accidentals.
3. Moll-Tonarten: key signature plus the minor tonic triad → minor key; options include the
   relative major.
4. Vorzeichen einer Tonart: "Welche Töne sind in D-Dur erhöht?" → multi-select among 7 letter
   buttons (major and minor keys).
5. Tonleitern: written scale → Dur / natürliches Moll / harmonisches Moll / melodisches Moll.
6. Kirchentonarten: written scale → one of the seven modes.
7. Tonleitern nach Gehör: hidden, played; options Dur, harmonisches Moll, melodisches Moll,
   Dorisch, Phrygisch, Lydisch, Mixolydisch.

**Harmonik**
1. Stufen in Dur: key signature + one diatonic triad → roman numeral (7 options).
2. Stufen in Moll: harmonic minor (III natural/major).
3. Septakkorde als Stufen: major-key seventh chords → 7 options.
4. Kadenzen: 2–4 chords on the grand staff (bass in left hand, three voices in the right, no
   voice crossing) ending in Ganzschluss (V–I), Plagalschluss (IV–I), Halbschluss (…–V) or
   Trugschluss (V–vi) → 4 options.
5. Kadenzen hören: as 4, hidden and played.
6. Generalbass: bass note with figures (none, 6, 6/4, 7, 6/5, 4/3, 4/2) in a key → chord name
   (4 options, diatonic interpretation).
7. Harmoniefremde Töne: one-bar melody over a held chord (grand staff) containing exactly one
   non-chord tone → click it, then choose Durchgangston / Wechselnote / Vorhalt.

**Lesen**
1. Blitz-Takt: one 4/4 bar, treble, melody in C, G or F major, range C4–G5, rhythms from
   Rhythmus levels ≤ 5, shown 3 s → question: highest note, lowest note, first note, last note
   (7 letter buttons; accidentals answered as written note name with its accidental shown on
   the buttons) or "Wie viele Noten?" (buttons 3–8).
2. Blitz-Takt Bass: the same in bass clef, range E2–C4.
3. Muster erkennen: one bar containing exactly one of Tonleiterlauf, gebrochener Dreiklang,
   Alberti-Bass, Akkord, Tonrepetition → 5 options; shown, not flashed.
4. Fehler finden: two-bar melody is shown; the played version has exactly one note changed (a
   step or a third) → click the note that differs. "Anhören" replays.
5. Blitz-Takt beide Hände: grand staff bar (right-hand melody, left-hand chord tones), shown
   4 s → highest right-hand note or lowest left-hand note.

**Akkorde (append, existing levels unchanged)**
- New qualities `maj7`, `min7`, `halfdim7`, `dim7`; seventh chords get the 3rd inversion
  (Sekundakkord). Names: "Gmaj7", "Gm7", "Gø7", "G°7". Inversion names for four-note chords:
  Grundstellung, 1. Umkehrung (Quintsextakkord), 2. Umkehrung (Terzquartakkord),
  3. Umkehrung (Sekundakkord).
- Level 6 "Weitere Septakkorde": all seven-chord qualities, inversions 0–3.
- Level 7 "Grosses System": all qualities, bass note in the left hand (bass clef), the rest in
  the right hand.

**Rhythmus (append)**
- Level 9 "6/8-Takt": compound meter felt in two dotted quarters; count-in and metronome on
  the dotted quarter; beams in groups of three eighths.
- Level 10 "Überbindungen": ties across beats inside a bar.
- Level 11 "Alles gemischt": all cells, 4/4, 3/4 and 6/8.

**Stücke: mode "Fragen"**
Questions generated from the loaded score: key (from the key signature and the final bass
note), time signature, and "Welcher Akkord erklingt hier?" at cursor positions where all
sounding notes form a chord `identifyChord` recognises. Four options each, rounds of up to
10.

## Left to the builder

- Exact concept and mnemonic texts (Swiss German, short, in the style of existing levels).
- Distractor selection, as long as options are distinct and exactly one is correct.
- Voicing details for cadences and the grand staff, within the rules above.
- How to obtain sounding notes per cursor step from OSMD (verify against the OSMD API in
  `node_modules`).
- Docs: add sections to `docs/SPEC.md` and a phase to `docs/ROADMAP.md` at the end.
