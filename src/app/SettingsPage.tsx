import { useRef, useState } from 'react';
import { migrate } from '../storage/storage';
import { PageHeader, Segmented, Toggle } from './ui';
import { GearIcon } from './icons';
import { useStore } from './store';

export function SettingsPage() {
  const { data, setSettings, resetAll, replaceAll } = useStore();
  const s = data.settings;
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);

  function exportData() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `notenlese-trainer-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importData(f: File) {
    try {
      const parsed: unknown = JSON.parse(await f.text());
      replaceAll(migrate(parsed));
      setMsg('Daten importiert.');
    } catch {
      setMsg('Die Datei konnte nicht gelesen werden.');
    }
  }

  return (
    <div className="page narrow">
      <PageHeader title="Einstellungen" tint="gray" icon={GearIcon} />

      <section className="list-section" aria-labelledby="set-timing">
        <h2 className="list-header" id="set-timing">
          Timing
        </h2>
        <div className="list">
          <div className="list-row">
            <span>Latenz-Kalibrierung</span>
            <span className="list-value">
              {s.calibrationOffsetMs === null ? 'Nicht kalibriert' : `${s.calibrationOffsetMs} ms`}
            </span>
          </div>
          <a className="list-row list-link" href="#/kalibrierung">
            <span>{s.calibrationOffsetMs === null ? 'Jetzt kalibrieren' : 'Neu kalibrieren'}</span>
            <span className="chevron" aria-hidden="true" />
          </a>
          {s.calibrationOffsetMs !== null && (
            <button
              type="button"
              className="list-row list-button"
              onClick={() => setSettings({ calibrationOffsetMs: null })}
            >
              Kalibrierung zurücksetzen
            </button>
          )}
          <div className="list-row">
            <Toggle
              label="Tap-Geräusch"
              hint="Kurzer Klick bei jedem Tippen"
              checked={s.tapSound}
              onChange={(v) => setSettings({ tapSound: v })}
            />
          </div>
        </div>
      </section>

      <section className="list-section" aria-labelledby="set-notes">
        <h2 className="list-header" id="set-notes">
          Noten und Ton
        </h2>
        <div className="list">
          <div className="list-row">
            <Toggle
              label="Englische Benennung (Taste B = H)"
              hint="Standard ist deutsch: H ist die Taste für h, die Taste B bleibt inaktiv (B = b)."
              checked={s.englishNoteNames}
              onChange={(v) => setSettings({ englishNoteNames: v })}
            />
          </div>
          <div className="list-row">
            <Toggle
              label="Ton mitspielen"
              checked={s.playSound}
              onChange={(v) => setSettings({ playSound: v })}
            />
          </div>
          <div className="list-row list-row-stack">
            <span>Oktavangabe im Feedback</span>
            <Segmented
              label="Oktavangabe"
              value={s.octaveFormat}
              options={[
                { value: 'helmholtz', label: 'c¹ (Helmholtz)' },
                { value: 'scientific', label: 'C4 (wissenschaftlich)' },
              ]}
              onChange={(v) => setSettings({ octaveFormat: v })}
            />
          </div>
        </div>
      </section>

      <section className="list-section" aria-labelledby="set-look">
        <h2 className="list-header" id="set-look">
          Darstellung
        </h2>
        <div className="list">
          <div className="list-row list-row-stack">
            <span>Erscheinungsbild</span>
            <Segmented
              label="Farbschema"
              value={s.theme}
              options={[
                { value: 'system', label: 'Automatisch' },
                { value: 'light', label: 'Hell' },
                { value: 'dark', label: 'Dunkel' },
              ]}
              onChange={(v) => setSettings({ theme: v })}
            />
          </div>
        </div>
      </section>

      <section className="list-section" aria-labelledby="set-data">
        <h2 className="list-header" id="set-data">
          Daten
        </h2>
        <div className="list">
          <button type="button" className="list-row list-button" onClick={exportData}>
            Exportieren
          </button>
          <button
            type="button"
            className="list-row list-button"
            onClick={() => fileRef.current?.click()}
          >
            Importieren
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => e.target.files?.[0] && void importData(e.target.files[0])}
          />
          <button
            type="button"
            className="list-row list-button is-destructive"
            onClick={() => {
              if (
                window.confirm(
                  'Alle Fortschritte und Einstellungen löschen? Das kann nicht rückgängig gemacht werden.',
                )
              ) {
                resetAll();
                setMsg('Alle Daten wurden zurückgesetzt.');
              }
            }}
          >
            Alles zurücksetzen
          </button>
        </div>
        <p className="list-footer">
          Fortschritt und Einstellungen werden nur in diesem Browser gespeichert.
        </p>
        {msg && (
          <p role="status" className="list-footer">
            {msg}
          </p>
        )}
      </section>

      <p className="list-footer">
        Klavierklang: Salamander Grand Piano von Alexander Holm,{' '}
        <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">
          CC BY 3.0
        </a>
        .
      </p>
      {import.meta.env.DEV && (
        <p className="list-footer">
          <a href="#/demo">Notations-Demo</a> (alle Rhythmus-Stufen zur Sichtkontrolle)
        </p>
      )}
    </div>
  );
}
