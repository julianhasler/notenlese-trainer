import { averageQuality, recommendedLevel } from '../core/progress/progress';
import { RHYTHM_LEVELS } from '../core/rhythm/cells';
import { PITCH_LEVELS } from '../core/pitch/pools';
import { INTERVAL_LEVELS } from '../core/interval/levels';
import { CHORD_LEVELS } from '../core/chord/levels';
import { HARMONY_LEVELS, KEY_LEVELS, READING_LEVELS } from '../core/theory';
import { useStore } from './store';
import type { Route } from './router';
import {
  ChordIcon,
  HarmonyIcon,
  IntervalIcon,
  KeysIcon,
  MetronomeIcon,
  NoteIcon,
  ReadingIcon,
  ScoreIcon,
} from './icons';

const MODULES: {
  key: string;
  route: Route;
  title: string;
  text: string;
  levels: readonly { level: number; title: string }[];
  icon: () => React.JSX.Element;
  tint: string;
}[] = [
  {
    key: 'rhythm',
    route: 'rhythmus',
    title: 'Rhythmus',
    text: 'Lies den Rhythmus und klopfe ihn mit. Die App misst, wie genau du triffst.',
    levels: RHYTHM_LEVELS,
    icon: MetronomeIcon,
    tint: 'rhythm',
  },
  {
    key: 'pitch',
    route: 'tonhoehe',
    title: 'Tonhöhe',
    text: 'Erkenne Noten im Violin- und Bassschlüssel. Schwächen kommen öfter dran.',
    levels: PITCH_LEVELS,
    icon: NoteIcon,
    tint: 'pitch',
  },
  {
    key: 'reading',
    route: 'lesen',
    title: 'Lesen',
    text: 'Erfasse einen Takt in wenigen Sekunden, finde Muster und falsch gespielte Noten.',
    levels: READING_LEVELS,
    icon: ReadingIcon,
    tint: 'reading',
  },
  {
    key: 'intervals',
    route: 'intervalle',
    title: 'Intervalle',
    text: 'Bestimme den Abstand zweier Noten, gelesen und gehört.',
    levels: INTERVAL_LEVELS,
    icon: IntervalIcon,
    tint: 'intervals',
  },
  {
    key: 'chords',
    route: 'akkorde',
    title: 'Akkorde',
    text: 'Benenne Dur, Moll und mehr, auch in Umkehrungen, gelesen und gehört.',
    levels: CHORD_LEVELS,
    icon: ChordIcon,
    tint: 'chords',
  },
  {
    key: 'keys',
    route: 'tonarten',
    title: 'Tonarten',
    text: 'Erkenne Tonarten an den Vorzeichen, Tonleitern und Kirchentonarten, auch nach Gehör.',
    levels: KEY_LEVELS,
    icon: KeysIcon,
    tint: 'keys',
  },
  {
    key: 'harmony',
    route: 'harmonik',
    title: 'Harmonik',
    text: 'Bestimme Stufen und Schlüsse, lies Generalbass und finde harmoniefremde Töne.',
    levels: HARMONY_LEVELS,
    icon: HarmonyIcon,
    tint: 'harmony',
  },
];

export function Home() {
  const { data } = useStore();
  return (
    <div className="page">
      <section className="hero">
        <h1>Schritt für Schritt Noten lesen lernen</h1>
        <p className="lead">
          Rhythmus und Tonhöhe zuerst getrennt üben, dann zusammenführen. Jede Stufe bringt genau
          ein neues Konzept.
        </p>
        {data.settings.calibrationOffsetMs === null && (
          <p className="notice">
            Tipp: Vor dem ersten Rhythmus-Training einmal{' '}
            <a href="#/kalibrierung">die Latenz kalibrieren</a>, besonders mit Bluetooth-Kopfhörern.
          </p>
        )}
      </section>

      <div className="home-modules">
        <div className="module-grid">
          {MODULES.map((m) => {
            const prog = data.progress[m.key];
            const rec = recommendedLevel(prog, m.levels.length);
            const started = m.levels.some((l) => (prog?.[l.level]?.attempts ?? 0) > 0);
            return (
              <article className="module-card" key={m.key} data-mod={m.key}>
                <header className="module-head">
                  <span className={`app-tile tint-${m.tint}`} aria-hidden="true">
                    <m.icon />
                  </span>
                  <h2>
                    <a href={`#/${m.route}`}>{m.title}</a>
                  </h2>
                </header>
                <p className="module-text">{m.text}</p>
                <div className="module-meta">
                  {!started ? (
                    <dl className="facts">
                      <div>
                        <dt>Stufen</dt>
                        <dd>{m.levels.length}</dd>
                      </div>
                      <div>
                        <dt>Beginnt mit</dt>
                        <dd>{m.levels[0]?.title}</dd>
                      </div>
                    </dl>
                  ) : (
                    <ol className="progress-list" aria-label={`Fortschritt ${m.title}`}>
                      {m.levels.map((l) => {
                        const p = prog?.[l.level];
                        const avg = averageQuality(p);
                        return (
                          <li key={l.level} title={`${l.title}: ${p?.attempts ?? 0} Versuche`}>
                            <span className="pl-level">{l.level}</span>
                            <span className="pl-bar" aria-hidden="true">
                              <span style={{ width: `${Math.round((avg ?? 0) * 100)}%` }} />
                            </span>
                            <span className="pl-text">
                              {avg === null ? '–' : `${Math.round(avg * 100)} %`}
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
                <footer className="module-foot">
                  <span>{started ? `Empfohlen: Stufe ${rec}` : 'Noch nicht geübt'}</span>
                  <a className="btn btn-primary" href={`#/${m.route}`}>
                    {started ? 'Weiterüben' : 'Beginnen'}
                  </a>
                </footer>
              </article>
            );
          })}
        </div>
      </div>
      <section className="pieces-strip" data-mod="pieces">
        <span className="app-tile tint-pieces" aria-hidden="true">
          <ScoreIcon />
        </span>
        <div className="pieces-text">
          <h2>
            <a href="#/musicxml">Stücke (MusicXML)</a>
          </h2>
          <p>Eigene Noten laden, anhören und den Rhythmus mitklopfen. Beispielstücke sind dabei.</p>
        </div>
        <a className="btn" href="#/musicxml">
          Stück öffnen
        </a>
      </section>
    </div>
  );
}
