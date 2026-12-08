import { MetronomeIcon } from './icons';
import { PageHeader } from './ui';
import { useEffect, useRef, useState } from 'react';
import {
  click,
  clockMode,
  ensureAudio,
  eventToContextTime,
  runSchedule,
  tapSound,
  type Scheduler,
} from '../audio';
import { computeCalibration, CALIBRATION_LIMIT_MS } from '../core/timing';
import { useSpaceTap } from '../input/tapInput';
import { navigate, type Route } from './router';
import { useStore } from './store';

const BPM = 90;
const CLICKS = 16; // 4 measures of quarters

type Phase = 'idle' | 'running' | 'done';

export function CalibrationPage({ returnTo }: { returnTo: string | null }) {
  const { data, setSettings } = useStore();
  const [phase, setPhase] = useState<Phase>('idle');
  const [beat, setBeat] = useState(-1);
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<number | null>(null);
  const [fallback, setFallback] = useState(false);
  const taps = useRef<number[]>([]);
  const clicks = useRef<number[]>([]);
  const sched = useRef<Scheduler | null>(null);

  useEffect(() => () => sched.current?.stop(), []);

  const onTap = (ts: number) => {
    if (phase !== 'running') return;
    taps.current.push(eventToContextTime(ts));
    if (data.settings.tapSound) tapSound();
  };
  useSpaceTap(onTap, phase === 'running');

  async function start() {
    await ensureAudio();
    setFallback(clockMode() === 'fallback');
    taps.current = [];
    setMessage(null);
    setResult(null);
    const beatSec = 60 / BPM;
    const events = Array.from({ length: CLICKS }, (_, i) => ({
      at: i * beatSec,
      run: (time: number) => click(time, i % 4 === 0),
      draw: () => setBeat(i),
    }));
    const s = runSchedule(events, 0.3, {
      at: CLICKS * beatSec + 0.3,
      run: () => finish(),
    });
    sched.current = s;
    clicks.current = events.map((e) => s.startTime + e.at);
    setPhase('running');
  }

  function finish() {
    sched.current?.stop();
    setBeat(-1);
    const r = computeCalibration(clicks.current, taps.current);
    setPhase('done');
    if (r.ok) {
      setResult(r.offsetMs);
    } else if (r.reason === 'too-few-taps') {
      setMessage('Zu wenige Taps erkannt. Tippe bei jedem Klick mit – insgesamt 16 Mal.');
    } else {
      setMessage(
        `Gemessen wurden ${r.offsetMs} ms – das ist mehr als ±${CALIBRATION_LIMIT_MS} ms und vermutlich ein Fehler. Bitte wiederholen.`,
      );
    }
  }

  function accept() {
    if (result === null) return;
    setSettings({ calibrationOffsetMs: result });
    navigate((returnTo as Route) || 'einstellungen');
  }

  return (
    <div className="page narrow">
      <PageHeader
        title="Latenz kalibrieren"
        subtitle="Damit deine Taps genau gemessen werden."
        tint="rhythm"
        icon={MetronomeIcon}
      />
      <p className="lead">
        Du hörst 4 Takte Klicks bei {BPM} BPM. Tippe bei jedem Klick mit – auf die Fläche unten oder
        mit der Leertaste. Die ersten vier Taps zählen nicht (Einschwingen).
      </p>
      <p className="muted">
        Bluetooth-Kopfhörer haben meist deutlich mehr Verzögerung (oft 150–250 ms). Wenn du das
        Gerät wechselst, kalibriere neu.
      </p>
      {fallback && (
        <p className="notice">
          Dein Browser unterstützt die genaue Zeitmessung (getOutputTimestamp) nicht. Die
          Kalibrierung ist hier besonders wichtig.
        </p>
      )}
      <p>
        Aktueller Wert:{' '}
        <strong>
          {data.settings.calibrationOffsetMs === null
            ? 'nicht kalibriert'
            : `${data.settings.calibrationOffsetMs} ms`}
        </strong>
      </p>

      <button
        type="button"
        className={`tap-pad ${phase === 'running' ? 'is-live' : 'is-ready'}`}
        onPointerDown={(e) => {
          if (phase === 'running') {
            e.preventDefault();
            onTap(e.timeStamp);
          }
        }}
        onClick={() => phase !== 'running' && void start()}
        aria-label={phase === 'running' ? 'Tippen' : 'Kalibrierung starten'}
      >
        {phase === 'running' ? (
          <span className="beats" aria-live="off">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`beat-dot ${beat >= 0 && beat % 4 === i ? 'on' : ''}`} />
            ))}
            <span className="tap-hint">
              Takt {beat < 0 ? 1 : Math.floor(beat / 4) + 1} von 4 · tippen
            </span>
          </span>
        ) : (
          <span>{phase === 'done' ? 'Nochmal messen' : 'Start'}</span>
        )}
      </button>

      <div aria-live="polite">
        {message && <p className="error">{message}</p>}
        {result !== null && (
          <div className="result-box">
            <p>
              Gemessene Verzögerung: <strong>{result} ms</strong>{' '}
              {result > 0
                ? '(deine Taps kommen später an als der Klick)'
                : result < 0
                  ? '(du tippst früher)'
                  : ''}
            </p>
            <div className="row">
              <button type="button" className="btn btn-primary" onClick={accept}>
                Übernehmen
              </button>
              <button type="button" className="btn" onClick={() => void start()}>
                Wiederholen
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
