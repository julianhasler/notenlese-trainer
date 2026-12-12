import { useRef, useState } from 'react';
import { migrate } from '../storage/storage';
import { PageHeader, Segmented, Toggle } from './ui';
import { GearIcon } from './icons';
import { useStore } from './store';
import { useLang, useT } from './i18n';

export function SettingsPage() {
  const { data, setSettings, resetAll, replaceAll } = useStore();
  const s = data.settings;
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const t = useT();
  const lang = useLang();

  function exportData() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `music-coach-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importData(f: File) {
    try {
      const parsed: unknown = JSON.parse(await f.text());
      replaceAll(migrate(parsed));
      setMsg(t.settings.imported);
    } catch {
      setMsg(t.settings.importFailed);
    }
  }

  return (
    <div className="page narrow">
      <PageHeader title={t.nav.settings} tint="gray" icon={GearIcon} />

      <section className="list-section" aria-labelledby="set-lang">
        <h2 className="list-header" id="set-lang">
          {t.settings.language}
        </h2>
        <div className="list">
          <div className="list-row list-row-stack">
            <Segmented
              label={t.settings.language}
              value={lang}
              options={[
                { value: 'de', label: 'Deutsch' },
                { value: 'en', label: 'English' },
              ]}
              onChange={(v) => setSettings({ language: v })}
            />
          </div>
        </div>
      </section>

      <section className="list-section" aria-labelledby="set-timing">
        <h2 className="list-header" id="set-timing">
          {t.settings.timing}
        </h2>
        <div className="list">
          <div className="list-row">
            <span>{t.settings.calibration}</span>
            <span className="list-value">
              {s.calibrationOffsetMs === null ? t.settings.notCalibrated : `${s.calibrationOffsetMs} ms`}
            </span>
          </div>
          <a className="list-row list-link" href="#/kalibrierung">
            <span>
              {s.calibrationOffsetMs === null ? t.settings.calibrateNow : t.settings.recalibrate}
            </span>
            <span className="chevron" aria-hidden="true" />
          </a>
          {s.calibrationOffsetMs !== null && (
            <button
              type="button"
              className="list-row list-button"
              onClick={() => setSettings({ calibrationOffsetMs: null })}
            >
              {t.settings.resetCalibration}
            </button>
          )}
          <div className="list-row">
            <Toggle
              label={t.settings.tapSound}
              hint={t.settings.tapSoundHint}
              checked={s.tapSound}
              onChange={(v) => setSettings({ tapSound: v })}
            />
          </div>
        </div>
      </section>

      <section className="list-section" aria-labelledby="set-notes">
        <h2 className="list-header" id="set-notes">
          {t.settings.notesAndSound}
        </h2>
        <div className="list">
          {lang === 'de' && (
            <div className="list-row">
              <Toggle
                label={t.settings.englishNames}
                hint={t.settings.englishNamesHint}
                checked={s.englishNoteNames}
                onChange={(v) => setSettings({ englishNoteNames: v })}
              />
            </div>
          )}
          <div className="list-row">
            <Toggle
              label={t.settings.playSound}
              checked={s.playSound}
              onChange={(v) => setSettings({ playSound: v })}
            />
          </div>
          <div className="list-row list-row-stack">
            <span>{t.settings.octaveFormat}</span>
            <Segmented
              label={t.settings.octaveFormatAria}
              value={s.octaveFormat}
              options={[
                { value: 'helmholtz', label: t.settings.helmholtz },
                { value: 'scientific', label: t.settings.scientific },
              ]}
              onChange={(v) => setSettings({ octaveFormat: v })}
            />
          </div>
        </div>
      </section>

      <section className="list-section" aria-labelledby="set-look">
        <h2 className="list-header" id="set-look">
          {t.settings.look}
        </h2>
        <div className="list">
          <div className="list-row list-row-stack">
            <span>{t.settings.appearance}</span>
            <Segmented
              label={t.settings.colorScheme}
              value={s.theme}
              options={[
                { value: 'system', label: t.settings.themeSystem },
                { value: 'light', label: t.settings.themeLight },
                { value: 'dark', label: t.settings.themeDark },
              ]}
              onChange={(v) => setSettings({ theme: v })}
            />
          </div>
        </div>
      </section>

      <section className="list-section" aria-labelledby="set-data">
        <h2 className="list-header" id="set-data">
          {t.settings.data}
        </h2>
        <div className="list">
          <button type="button" className="list-row list-button" onClick={exportData}>
            {t.settings.export}
          </button>
          <button
            type="button"
            className="list-row list-button"
            onClick={() => fileRef.current?.click()}
          >
            {t.settings.import}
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
                window.confirm(t.settings.resetConfirm)
              ) {
                resetAll();
                setMsg(t.settings.resetDone);
              }
            }}
          >
            {t.settings.resetAll}
          </button>
        </div>
        <p className="list-footer">
          {t.settings.localOnly}
        </p>
        {msg && (
          <p role="status" className="list-footer">
            {msg}
          </p>
        )}
      </section>

      <p className="list-footer">
        {t.settings.pianoCredit}
        <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">
          CC BY 3.0
        </a>
        .
      </p>
      {import.meta.env.DEV && (
        <p className="list-footer">
          <a href="#/demo">{t.settings.demo}</a>
          {t.settings.demoHint}
        </p>
      )}
    </div>
  );
}
