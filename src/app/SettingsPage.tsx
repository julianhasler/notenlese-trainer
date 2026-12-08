import { useRef, useState } from 'react';
import { migrate } from '../storage/storage';
import { Segmented, Toggle } from './ui';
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
      <h1>Einstellungen</h1>

      <section className="settings-group">
        <h2>Timing</h2>
        <p>
          Latenz-Kalibrierung:{' '}
          <strong>
            {s.calibrationOffsetMs === null ? 'nicht kalibriert' : `${s.calibrationOffsetMs} ms`}
          </strong>
        </p>
        <div className="row">
          <a className="btn" href="#/kalibrierung">
            {s.calibrationOffsetMs === null ? 'Jetzt kalibrieren' : 'Neu kalibrieren'}
          </a>
          {s.calibrationOffsetMs !== null && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setSettings({ calibrationOffsetMs: null })}
            >
              Zurücksetzen
            </button>
          )}
        </div>
        <Toggle
          label="Tap-Geräusch"
          hint="Kurzer Klick bei jedem Tippen"
          checked={s.tapSound}
          onChange={(v) => setSettings({ tapSound: v })}
        />
      </section>

      <section className="settings-group">
        <h2>Noten und Ton</h2>
        <Toggle
          label="Englische Benennung (Taste B = H)"
          hint="Standard ist deutsch: H ist die Taste für h, die Taste B bleibt inaktiv (B = b)."
          checked={s.englishNoteNames}
          onChange={(v) => setSettings({ englishNoteNames: v })}
        />
        <Toggle
          label="Ton mitspielen"
          checked={s.playSound}
          onChange={(v) => setSettings({ playSound: v })}
        />
        <div className="field">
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
      </section>

      <section className="settings-group">
        <h2>Darstellung</h2>
        <Segmented
          label="Farbschema"
          value={s.theme}
          options={[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Hell' },
            { value: 'dark', label: 'Dunkel' },
          ]}
          onChange={(v) => setSettings({ theme: v })}
        />
      </section>

      <section className="settings-group">
        <h2>Daten</h2>
        <p className="muted">
          Fortschritt und Einstellungen werden nur in diesem Browser gespeichert.
        </p>
        <div className="row">
          <button type="button" className="btn" onClick={exportData}>
            Exportieren
          </button>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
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
            className="btn btn-danger"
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
        {msg && (
          <p role="status" className="muted">
            {msg}
          </p>
        )}
      </section>

      <p className="muted small">
        <a href="#/demo">Notations-Demo</a> (alle Rhythmus-Stufen zur Sichtkontrolle)
      </p>
    </div>
  );
}
