import { lazy, Suspense } from 'react';
import { StoreProvider } from './store';
import { useRoute, type Route } from './router';
import { Home } from './Home';
import { SettingsPage } from './SettingsPage';
import { CalibrationPage } from './CalibrationPage';
import { RhythmModule } from '../modules/rhythm/RhythmModule';
import { PitchModule } from '../modules/pitch/PitchModule';
import { IntervalModule } from '../modules/intervals/IntervalModule';
import { DemoPage } from '../modules/rhythm/DemoPage';

// OSMD is large: load the MusicXML module only when needed.
const MusicXmlModule = lazy(() => import('../modules/musicxml/MusicXmlModule'));

const NAV: { route: Route; label: string }[] = [
  { route: 'home', label: 'Übersicht' },
  { route: 'rhythmus', label: 'Rhythmus' },
  { route: 'tonhoehe', label: 'Tonhöhe' },
  { route: 'intervalle', label: 'Intervalle' },
  { route: 'musicxml', label: 'Stücke' },
  { route: 'einstellungen', label: 'Einstellungen' },
];

function Shell() {
  const { route, query } = useRoute();
  return (
    <div className="app">
      <a className="skip" href="#main">
        Zum Inhalt
      </a>
      <header className="topbar">
        <a className="brand" href="#/">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path
              d="M9 18.5a2.5 2.5 0 1 1-2.5-2.5c.5 0 1 .1 1.5.4V5l11-2v12.5a2.5 2.5 0 1 1-2.5-2.5c.5 0 1 .1 1.5.4V7.2l-9 1.7z"
              fill="currentColor"
            />
          </svg>
          Notenlese-Trainer
        </a>
        <nav aria-label="Hauptnavigation">
          {NAV.map((n) => (
            <a
              key={n.route}
              href={`#/${n.route === 'home' ? '' : n.route}`}
              aria-current={route === n.route ? 'page' : undefined}
            >
              {n.label}
            </a>
          ))}
        </nav>
      </header>
      <main id="main" tabIndex={-1}>
        {route === 'home' && <Home />}
        {route === 'rhythmus' && <RhythmModule />}
        {route === 'tonhoehe' && <PitchModule />}
        {route === 'intervalle' && <IntervalModule />}
        {route === 'musicxml' && (
          <Suspense fallback={<p className="muted">Lade Notenleser …</p>}>
            <MusicXmlModule />
          </Suspense>
        )}
        {route === 'einstellungen' && <SettingsPage />}
        {route === 'kalibrierung' && <CalibrationPage returnTo={query.get('zurueck')} />}
        {route === 'demo' && <DemoPage />}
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
