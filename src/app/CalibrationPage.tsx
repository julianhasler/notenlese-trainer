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
import { useT } from './i18n';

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
  const t = useT();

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
      setMessage(t.calibration.tooFew);
    } else {
      setMessage(t.calibration.outOfRange(r.offsetMs ?? 0, CALIBRATION_LIMIT_MS));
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
        title={t.calibration.title}
        subtitle={t.calibration.subtitle}
        tint="rhythm"
        icon={MetronomeIcon}
      />
      <p className="lead">{t.calibration.lead(BPM)}</p>
      <p className="muted">{t.calibration.bluetooth}</p>
      {fallback && <p className="notice">{t.calibration.fallback}</p>}
      <p>
        {t.calibration.current}{' '}
        <strong>
          {data.settings.calibrationOffsetMs === null
            ? t.calibration.notCalibrated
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
        aria-label={phase === 'running' ? t.calibration.tap : t.calibration.startAria}
      >
        {phase === 'running' ? (
          <span className="beats" aria-live="off">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`beat-dot ${beat >= 0 && beat % 4 === i ? 'on' : ''}`} />
            ))}
            <span className="tap-hint">
              {t.calibration.barOf(beat < 0 ? 1 : Math.floor(beat / 4) + 1)}
            </span>
          </span>
        ) : (
          <span>{phase === 'done' ? t.calibration.again : t.common.start}</span>
        )}
      </button>

      <div aria-live="polite">
        {message && <p className="error">{message}</p>}
        {result !== null && (
          <div className="result-box">
            <p>
              {t.calibration.measured} <strong>{result} ms</strong>{' '}
              {result > 0 ? t.calibration.late : result < 0 ? t.calibration.early : ''}
            </p>
            <div className="row">
              <button type="button" className="btn btn-primary" onClick={accept}>
                {t.calibration.accept}
              </button>
              <button type="button" className="btn" onClick={() => void start()}>
                {t.calibration.repeat}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
