import { averageQuality, recommendedLevel } from '../core/progress/progress';
import { RHYTHM_LEVELS } from '../core/rhythm/cells';
import { PITCH_LEVELS } from '../core/pitch/pools';
import { INTERVAL_LEVELS } from '../core/interval/levels';
import { useStore } from './store';
import type { Route } from './router';

const MODULES: {
  key: string;
  route: Route;
  title: string;
  text: string;
  levels: readonly { level: number; title: string }[];
}[] = [
  {
    key: 'rhythm',
    route: 'rhythmus',
    title: 'Rhythmus',
    text: 'Lies den Rhythmus und klopfe ihn mit. Die App misst, wie genau du triffst.',
    levels: RHYTHM_LEVELS,
  },
  {
    key: 'pitch',
    route: 'tonhoehe',
    title: 'Tonhöhe',
    text: 'Erkenne Noten im Violin- und Bassschlüssel – Schwächen kommen öfter dran.',
    levels: PITCH_LEVELS,
  },
  {
    key: 'intervals',
    route: 'intervalle',
    title: 'Intervalle',
    text: 'Bestimme den Abstand zweier Noten, gelesen und gehört.',
    levels: INTERVAL_LEVELS,
  },
];

export function Home() {
  const { data } = useStore();
  return (
    <div className="page">
      <section className="hero">
        <h1>Noten lesen lernen&nbsp;– Schritt für Schritt</h1>
        <p className="lead">
          Rhythmus und Tonhöhe zuerst getrennt üben, dann zusammenführen. Jede Stufe bringt genau
          ein neues Konzept.
        </p>
        {data.settings.calibrationOffsetMs === null && (
          <p className="notice">
            Tipp: Vor dem ersten Rhythmus-Training einmal{' '}
            <a href="#/kalibrierung">die Latenz kalibrieren</a> – besonders mit
            Bluetooth-Kopfhörern.
          </p>
        )}
      </section>

      <div className="module-grid">
        {MODULES.map((m) => {
          const prog = data.progress[m.key];
          const rec = recommendedLevel(prog, m.levels.length);
          const started = m.levels.some((l) => (prog?.[l.level]?.attempts ?? 0) > 0);
          return (
            <article className="module-card" key={m.key}>
              <h2>
                <a href={`#/${m.route}`}>{m.title}</a>
              </h2>
              <p>{m.text}</p>
              {!started ? (
                <p className="module-empty">
                  {m.levels.length} Stufen, beginnt mit <strong>{m.levels[0]?.title}</strong>
                </p>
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
              <p className="module-foot">
                <span>{started ? `Empfohlen: Stufe ${rec}` : 'Noch nicht geübt'}</span>
                <a className="btn btn-primary" href={`#/${m.route}`}>
                  {started ? 'Weiterüben' : 'Beginnen'}
                </a>
              </p>
            </article>
          );
        })}
      </div>
      <section className="pieces-strip">
        <div>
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
