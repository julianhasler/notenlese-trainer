import { useMemo, useState } from 'react';
import { createRng } from '../../core/model/rng';
import { RHYTHM_LEVELS } from '../../core/rhythm/cells';
import { generateExercise } from '../../core/rhythm/generator';
import { parsePitch } from '../../core/model/pitch';
import { ExerciseView, NotesView } from '../../notation/NotationView';
import { ScoreView } from '../../notation/ScoreView';
import { DUR } from '../../core/model/types';
import { KEY_LEVELS } from '../../core/theory/keyQuestions';
import type { NoteRef, ScoreEvent, ScoreSpec } from '../../core/theory/quiz';

const note = (names: string[], duration: number, extra: Partial<Extract<ScoreEvent, { kind: 'note' }>> = {}): ScoreEvent => ({
  kind: 'note',
  pitches: names.map(parsePitch),
  duration,
  ...extra,
});

/** Hand-written scores covering grand staff, figures, naturals, extreme key signatures and ties. */
const SCORE_SAMPLES: { title: string; spec: ScoreSpec; colors?: Map<string, string> }[] = [
  {
    title: 'Kadenz I–IV–V–I, Klaviersystem',
    spec: {
      staves: 'grand',
      key: { tonic: { step: 'C', alter: 0 }, mode: 'major' },
      time: { beats: 4, beatUnit: 4 },
      measures: [
        {
          treble: [note(['E4', 'G4', 'C5'], DUR.half), note(['F4', 'A4', 'C5'], DUR.half)],
          bass: [note(['C3'], DUR.half), note(['F3'], DUR.half)],
        },
        {
          treble: [note(['D4', 'G4', 'B4'], DUR.half), note(['E4', 'G4', 'C5'], DUR.half)],
          bass: [note(['G2'], DUR.half), note(['C3'], DUR.half)],
        },
      ],
    },
  },
  {
    title: 'Bassnote mit Bezifferung 6/4',
    spec: {
      staves: 'bass',
      key: { tonic: { step: 'G', alter: 0 }, mode: 'major' },
      measures: [{ bass: [note(['D3'], DUR.whole, { annotation: '6/4' })] }],
    },
  },
  {
    title: 'Achtel in D-Dur mit F (Auflösungszeichen) und Haltebogen, eingefärbt',
    colors: new Map([
      ['0:treble:4', 'var(--grade-exact)'],
      ['0:treble:5', 'var(--grade-wrong)'],
      ['0:treble:6', 'var(--grade-wrong)'],
      ['0:treble:7', 'var(--grade-wrong)'],
    ]),
    spec: {
      staves: 'treble',
      key: { tonic: { step: 'D', alter: 0 }, mode: 'major' },
      time: { beats: 4, beatUnit: 4 },
      measures: [
        {
          treble: ['D4', 'E4', 'F#4', 'G4', 'A4', 'F4', 'E4', 'F#4'].map((p) => note([p], DUR.eighth)),
        },
        { treble: [note(['D5'], DUR.half), note(['D5'], DUR.half, { tiedFromPrevious: true })] },
      ],
    },
  },
  {
    title: 'Ces-Dur (nur Vorzeichen)',
    spec: { staves: 'grand', key: { tonic: { step: 'C', alter: -1 }, mode: 'major' }, measures: [{}] },
  },
  {
    title: 'Cis-Dur (nur Vorzeichen)',
    spec: { staves: 'treble', key: { tonic: { step: 'C', alter: 1 }, mode: 'major' }, measures: [{}] },
  },
];

function ScoreDemo() {
  const [selected, setSelected] = useState<NoteRef | null>(null);
  const questions = useMemo(() => {
    const rng = createRng(1);
    return KEY_LEVELS.map((l) => ({ level: l, q: l.generate(rng, {}, 'de') }));
  }, []);
  return (
    <section className="demo-level" data-level="scores">
      <h2>Partituren für Quizfragen</h2>
      {SCORE_SAMPLES.map(({ title, spec, colors }) => (
        <div key={title} className="demo-item">
          <p className="muted small">{title}</p>
          <ScoreView spec={spec} colors={colors} ariaLabel={title} onNoteClick={setSelected} selected={selected} />
        </div>
      ))}
      {questions.map(({ level, q }) => (
        <div key={level.level} className="demo-item">
          <p className="muted small">
            Tonarten {level.level}: {q.prompt}
          </p>
          {q.score ? (
            <ScoreView spec={q.score} ariaLabel={q.prompt} maxWidth={480} />
          ) : (
            <p className="muted small">(nur Audio)</p>
          )}
        </div>
      ))}
    </section>
  );
}


/** Visual check page: 5 generated exercises per level, plus single notes and intervals. */
export function DemoPage() {
  const [seed, setSeed] = useState(1);
  const all = useMemo(() => {
    const rng = createRng(seed);
    return RHYTHM_LEVELS.map((l) => ({
      level: l,
      exercises: Array.from({ length: 5 }, () =>
        generateExercise({ level: l.level, measures: 2, rng }),
      ),
    }));
  }, [seed]);

  return (
    <div className="page">
      <h1>Notations-Demo</h1>
      <p className="lead">Sichtkontrolle: je Stufe 5 generierte Übungen (Seed {seed}).</p>
      <button type="button" className="btn" onClick={() => setSeed((s) => s + 1)}>
        Neue Beispiele
      </button>
      {all.map(({ level, exercises }) => (
        <section key={level.level} className="demo-level" data-level={level.level}>
          <h2>
            Stufe {level.level}: {level.title.de}
          </h2>
          {exercises.map((ex, i) => (
            <div key={i} className="demo-item">
              <p className="muted small">{ex.cellIds?.map((r) => r.join(' · ')).join('  |  ')}</p>
              <ExerciseView exercise={ex} />
            </div>
          ))}
        </section>
      ))}
      {import.meta.env.DEV && <ScoreDemo />}
      <section className="demo-level" data-level="notes">
        <h2>Einzelnoten und Intervalle</h2>
        <div className="demo-notes">
          <NotesView
            clef="treble"
            columns={[[parsePitch('C4')], [parsePitch('A5')], [parsePitch('C6')]]}
          />
          <NotesView
            clef="bass"
            columns={[[parsePitch('G2')], [parsePitch('C4')], [parsePitch('A3')]]}
          />
          <NotesView
            clef="treble"
            columns={[
              [parsePitch('E4'), parsePitch('F4')],
              [parsePitch('C4'), parsePitch('G4')],
            ]}
          />
          <NotesView clef="treble" columns={[[parsePitch('F#4')], [parsePitch('Bb4')]]} />
        </div>
      </section>
    </div>
  );
}
