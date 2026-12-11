import { lazy, Suspense } from 'react';
import { StoreProvider } from './store';
import { useRoute, type Route } from './router';
import { Home } from './Home';
import { SettingsPage } from './SettingsPage';
import { CalibrationPage } from './CalibrationPage';
import { RhythmModule } from '../modules/rhythm/RhythmModule';
import { PitchModule } from '../modules/pitch/PitchModule';
import { IntervalModule } from '../modules/intervals/IntervalModule';
import { ChordModule } from '../modules/chords/ChordModule';
import { DemoPage } from '../modules/rhythm/DemoPage';
import {
  ChordIcon,
  GearIcon,
  HomeIcon,
  IntervalIcon,
  MetronomeIcon,
  NoteIcon,
  ScoreIcon,
} from './icons';

// OSMD is large: load the MusicXML module only when needed.
const MusicXmlModule = lazy(() => import('../modules/musicxml/MusicXmlModule'));

const NAV: {
  route: Route;
  label: string;
  short: string;
  icon: () => React.JSX.Element;
  tint: string;
}[] = [
  { route: 'home', label: 'Übersicht', short: 'Übersicht', icon: HomeIcon, tint: 'brand' },
  { route: 'rhythmus', label: 'Rhythmus', short: 'Rhythmus', icon: MetronomeIcon, tint: 'rhythm' },
  { route: 'tonhoehe', label: 'Tonhöhe', short: 'Tonhöhe', icon: NoteIcon, tint: 'pitch' },
  {
    route: 'intervalle',
    label: 'Intervalle',
    short: 'Intervalle',
    icon: IntervalIcon,
    tint: 'intervals',
  },
  { route: 'akkorde', label: 'Akkorde', short: 'Akkorde', icon: ChordIcon, tint: 'chords' },
  { route: 'musicxml', label: 'Stücke', short: 'Stücke', icon: ScoreIcon, tint: 'pieces' },
];

const MODULE_OF: Partial<Record<Route, string>> = {
  rhythmus: 'rhythm',
  kalibrierung: 'rhythm',
  tonhoehe: 'pitch',
  intervalle: 'intervals',
  akkorde: 'chords',
  musicxml: 'pieces',
};

const href = (r: Route) => `#/${r === 'home' ? '' : r}`;

function Shell() {
  const { route, query } = useRoute();
  return (
    <div className="app" data-mod={MODULE_OF[route]}>
      <a className="skip" href="#main">
        Zum Inhalt
      </a>
      <aside className="sidebar">
        <a className="brand" href="#/">
          Notenlese-Trainer
        </a>
        <nav aria-label="Hauptnavigation" className="side-nav">
          {NAV.map((n) => (
            <a
              key={n.route}
              href={href(n.route)}
              aria-current={route === n.route ? 'page' : undefined}
            >
              <span className={`side-tile tint-${n.tint}`} aria-hidden="true">
                <n.icon />
              </span>
              {n.label}
            </a>
          ))}
        </nav>
        <nav aria-label="Weitere" className="side-nav side-foot">
          <a href="#/einstellungen" aria-current={route === 'einstellungen' ? 'page' : undefined}>
            <span className="side-tile tint-gray" aria-hidden="true">
              <GearIcon />
            </span>
            Einstellungen
          </a>
        </nav>
      </aside>
      {route !== 'einstellungen' && (
        <a className="settings-fab" href="#/einstellungen" aria-label="Einstellungen">
          <GearIcon />
        </a>
      )}
      <nav aria-label="Tab-Leiste" className="tabbar">
        {NAV.map((n) => (
          <a
            key={n.route}
            href={href(n.route)}
            aria-current={route === n.route ? 'page' : undefined}
          >
            <n.icon />
            <span>{n.short}</span>
          </a>
        ))}
      </nav>
      <main id="main" tabIndex={-1}>
        {route === 'home' && <Home />}
        {route === 'rhythmus' && <RhythmModule />}
        {route === 'tonhoehe' && <PitchModule />}
        {route === 'intervalle' && <IntervalModule />}
        {route === 'akkorde' && <ChordModule />}
        {route === 'musicxml' && (
          <Suspense fallback={<p className="muted">Lade Notenleser …</p>}>
            <MusicXmlModule />
          </Suspense>
        )}
        {route === 'einstellungen' && <SettingsPage />}
        {route === 'kalibrierung' && <CalibrationPage returnTo={query.get('zurueck')} />}
        {import.meta.env.DEV && route === 'demo' && <DemoPage />}
      </main>
    </div>
  );
}

export function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
