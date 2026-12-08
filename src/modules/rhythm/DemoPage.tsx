import { useMemo, useState } from 'react';
import { createRng } from '../../core/model/rng';
import { RHYTHM_LEVELS } from '../../core/rhythm/cells';
import { generateExercise } from '../../core/rhythm/generator';
import { parsePitch } from '../../core/model/pitch';
import { ExerciseView, NotesView } from '../../notation/NotationView';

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
            Stufe {level.level}: {level.title}
          </h2>
          {exercises.map((ex, i) => (
            <div key={i} className="demo-item">
              <p className="muted small">{ex.cellIds?.map((r) => r.join(' · ')).join('  |  ')}</p>
              <ExerciseView exercise={ex} />
            </div>
          ))}
        </section>
      ))}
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
