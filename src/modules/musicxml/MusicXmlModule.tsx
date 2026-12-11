import { PlayIcon, ScoreIcon } from '../../app/icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import { correctedTapTime, ensureAudio, tapSound, waitForPiano } from '../../audio';
import { scoreOnsets, wholeNotesToTicks } from '../../core/rhythm/musicxml';
import { scoreTaps, tendencyText, type RhythmScore } from '../../core/rhythm/scoring';
import { useSpaceTap } from '../../input/tapInput';
import { useStore } from '../../app/store';
import { PageHeader, Segmented, Stat, Toggle } from '../../app/ui';
import { startPlayback, type Playback } from '../shared/playback';
import {
  createOsmd,
  extract,
  fileTempo,
  loadFile,
  voiceOptions,
  type ExtractedScore,
  type VoiceOption,
} from './osmdScore';

const EXAMPLES = [
  {
    file: 'alle-meine-entchen.musicxml',
    title: 'Alle meine Entchen',
    hint: 'Viertel, Halbe, Ganze',
  },
  {
    file: 'ode-an-die-freude.musicxml',
    title: 'Ode an die Freude',
    hint: 'mit punktierter Viertel',
  },
  {
    file: 'menuett-rhythmus.musicxml',
    title: 'Rhythmusübung im 3/4-Takt',
    hint: 'Pausen, Haltebogen, Sechzehntel',
  },
];

type Mode = 'listen' | 'tap';
type Phase = 'idle' | 'countin' | 'running';

export default function MusicXmlModule() {
  const { data, setSettings } = useStore();
  const hostRef = useRef<HTMLDivElement>(null);
  const osmdRef = useRef<OpenSheetMusicDisplay | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [voiceId, setVoiceId] = useState<string>('');
  const [score, setScore] = useState<ExtractedScore | null>(null);
  const [range, setRange] = useState<[number, number]>([1, 1]);
  const [loop, setLoop] = useState(false);
  const [mode, setMode] = useState<Mode>('listen');
  const [phase, setPhase] = useState<Phase>('idle');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [result, setResult] = useState<{ score: RhythmScore; missedMeasures: number[] } | null>(
    null,
  );
  const pb = useRef<Playback | null>(null);
  const taps = useRef<number[]>([]);
  const loopRef = useRef(loop);
  loopRef.current = loop;
  const bpm = data.settings.bpm.musicxml;

  useEffect(() => () => pb.current?.stop(), []);

  function osmd(): OpenSheetMusicDisplay {
    if (!osmdRef.current && hostRef.current) osmdRef.current = createOsmd(hostRef.current);
    return osmdRef.current!;
  }

  async function open(load: (o: OpenSheetMusicDisplay) => Promise<void>, name: string) {
    stop();
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const o = osmd();
      await load(o);
      o.render();
      if (!o.cursor) o.enableOrDisableCursors(true);
      if (!o.cursor) throw new Error('Der Noten-Cursor konnte nicht erstellt werden.');
      const vs = voiceOptions(o);
      if (vs.length === 0) throw new Error('Die Datei enthält keine Stimmen.');
      setVoices(vs);
      setTitle(o.Sheet.TitleString || name);
      const t = fileTempo(o);
      if (t)
        setSettings({ bpm: { ...data.settings.bpm, musicxml: Math.min(200, Math.max(30, t)) } });
      selectVoice(vs[0]!, o);
    } catch (e) {
      setScore(null);
      setVoices([]);
      setTitle(null);
      const msg = e instanceof Error ? e.message : String(e);
      setError(`Die Datei konnte nicht geladen werden: ${msg}`);
    } finally {
      setLoading(false);
    }
  }

  function selectVoice(v: VoiceOption, o = osmd()) {
    setVoiceId(v.id);
    const ex = extract(o, v);
    if (!ex.entries.some((e) => !e.isRest)) {
      setError('Diese Stimme enthält keine Noten. Wähle eine andere Stimme.');
    } else setError(null);
    setScore(ex);
    setRange([1, ex.measureCount]);
    o.cursor.reset();
    o.cursor.hide();
  }

  const plan = useMemo(() => {
    if (!score) return null;
    const from = range[0] - 1;
    const to = range[1] - 1;
    const onsets = scoreOnsets(score.entries, from, to);
    const startW = score.measureStarts[from] ?? 0;
    const endW = score.measureStarts[to + 1] ?? score.totalWholeNotes;
    const totalTicks = wholeNotesToTicks(endW - startW);
    const firstStep = score.steps.findIndex((s) => s.measure >= from);
    const steps = score.steps
      .map((s, i) => ({ ...s, i, tick: wholeNotesToTicks(s.wholeNotes - startW) }))
      .filter((s) => s.measure >= from && s.measure <= to);
    return { from, to, onsets, totalTicks, firstStep: Math.max(0, firstStep), steps };
  }, [score, range]);

  function stop() {
    pb.current?.stop();
    pb.current = null;
    setPhase('idle');
    osmdRef.current?.cursor?.hide();
  }

  async function start() {
    if (!plan || !score || plan.onsets.length === 0) return;
    await ensureAudio();
    await waitForPiano();
    pb.current?.stop();
    setResult(null);
    taps.current = [];
    const o = osmd();
    const cursor = o.cursor;
    cursor.reset();
    for (let k = 0; k < plan.firstStep; k++) cursor.next();
    cursor.show();
    setPhase('countin');
    const listen = mode === 'listen';
    pb.current = startPlayback({
      bpm,
      beatsPerMeasure: score.beatsPerMeasure,
      countInBeats: score.beatsPerMeasure,
      totalTicks: plan.totalTicks,
      onsetTicks: plan.onsets.map((x) => x.tick),
      metronome: !listen,
      notes: listen ? plan.onsets : undefined,
      drawAt: plan.steps.slice(1).map((s) => ({ tick: s.tick, draw: () => cursor.next() })),
      onCountdown: (n) => {
        setCountdown(n);
        if (n === null) setPhase((p) => (p === 'countin' ? 'running' : p));
      },
      onEnd: () => {
        const p = pb.current;
        if (!listen && p) evaluate(p);
        pb.current = null;
        setPhase('idle');
        if (listen && loopRef.current) void start();
        else cursor.hide();
      },
    });
  }

  function evaluate(p: Playback) {
    if (!plan) return;
    const abs = plan.onsets.map((x) => p.exerciseStart + x.tick * p.secPerTick);
    const s = scoreTaps(abs, taps.current, 60 / bpm);
    const missed = [
      ...new Set(
        s.grades.flatMap((g, i) => (g === 'missed' ? [(plan.onsets[i]?.measure ?? 0) + 1] : [])),
      ),
    ];
    setResult({ score: s, missedMeasures: missed });
  }

  const tapping = mode === 'tap' && phase !== 'idle';
  const onTap = (ts: number) => {
    if (!tapping) return;
    taps.current.push(correctedTapTime(ts, data.settings.calibrationOffsetMs));
    if (data.settings.tapSound) tapSound();
  };
  useSpaceTap(onTap, tapping);

  async function openExample(file: string, name: string) {
    await open(async (o) => {
      const res = await fetch(`${import.meta.env.BASE_URL}examples/${file}`);
      if (!res.ok) throw new Error('Beispiel nicht gefunden.');
      await o.load(await res.text(), name);
    }, name);
  }

  return (
    <div className="page">
      <PageHeader title="Stücke" tint="pieces" icon={ScoreIcon} />
      <p className="lead">
        Lade eine MusicXML-Datei (aus MuseScore, Sibelius, Finale …), hör sie an oder klopfe den
        Rhythmus einer Stimme mit.
      </p>

      {!score ? (
        <>
          <div className="loader">
            <label className="btn btn-primary file-btn">
              Datei öffnen
              <input
                type="file"
                accept=".musicxml,.xml,.mxl,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void open((o) => loadFile(o, f), f.name);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          <section className="list-section" aria-labelledby="mx-examples">
            <h2 className="list-header" id="mx-examples">
              Beispiele
            </h2>
            <div className="list">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex.file}
                  type="button"
                  className="list-row list-button"
                  disabled={loading}
                  onClick={() => void openExample(ex.file, ex.title)}
                >
                  <span className="row-text">
                    {ex.title}
                    <small>{ex.hint}</small>
                  </span>
                  <span className="chevron" aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>
        </>
      ) : (
        <div className="loader">
          <label className="btn btn-primary file-btn">
            Datei öffnen
            <input
              type="file"
              accept=".musicxml,.xml,.mxl,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void open((o) => loadFile(o, f), f.name);
                e.target.value = '';
              }}
            />
          </label>
          <span className="muted">oder ein Beispiel:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex.file}
              type="button"
              className="btn"
              onClick={() => void openExample(ex.file, ex.title)}
              title={ex.hint}
            >
              {ex.title}
            </button>
          ))}
        </div>
      )}

      {loading && <p className="muted">Lade …</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {score && plan && (
        <div className="mx-controls">
          <label className="field">
            <span>Stimme</span>
            <select
              value={voiceId}
              disabled={phase !== 'idle'}
              onChange={(e) => {
                const v = voices.find((x) => x.id === e.target.value);
                if (v) selectVoice(v);
              }}
            >
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
          <div className="field">
            <span>Takte</span>
            <div className="row tight">
              <input
                type="number"
                min={1}
                max={range[1]}
                value={range[0]}
                aria-label="Von Takt"
                disabled={phase !== 'idle'}
                onChange={(e) =>
                  setRange([Math.min(Math.max(1, Number(e.target.value) || 1), range[1]), range[1]])
                }
              />
              <span>bis</span>
              <input
                type="number"
                min={range[0]}
                max={score.measureCount}
                value={range[1]}
                aria-label="Bis Takt"
                disabled={phase !== 'idle'}
                onChange={(e) =>
                  setRange([
                    range[0],
                    Math.max(
                      range[0],
                      Math.min(score.measureCount, Number(e.target.value) || range[0]),
                    ),
                  ])
                }
              />
            </div>
          </div>
          <label className="field">
            <span>
              Tempo <strong>{bpm} BPM</strong>
            </span>
            <input
              type="range"
              min={30}
              max={200}
              step={2}
              value={bpm}
              disabled={phase !== 'idle'}
              onChange={(e) =>
                setSettings({ bpm: { ...data.settings.bpm, musicxml: Number(e.target.value) } })
              }
            />
          </label>
          <Segmented
            label="Modus"
            value={mode}
            options={[
              { value: 'listen', label: 'Anhören' },
              { value: 'tap', label: 'Mitklopfen' },
            ]}
            onChange={(m) => {
              stop();
              setMode(m);
            }}
          />
          {mode === 'listen' && <Toggle label="Schleife" checked={loop} onChange={setLoop} />}
          <div className="row">
            {phase === 'idle' ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void start()}
                disabled={plan.onsets.length === 0}
              >
                {mode === 'listen' ? (
                  <>
                    <PlayIcon /> Abspielen
                  </>
                ) : (
                  'Start'
                )}
              </button>
            ) : (
              <button type="button" className="btn" onClick={stop}>
                Stopp
              </button>
            )}
            <span className="countdown" aria-live="assertive">
              {countdown ?? ''}
            </span>
          </div>
        </div>
      )}

      {mode === 'tap' && score && (
        <button
          type="button"
          className={`tap-pad ${tapping ? 'is-live' : ''}`}
          disabled={!tapping}
          onPointerDown={(e) => {
            e.preventDefault();
            onTap(e.timeStamp);
          }}
        >
          {tapping ? 'Hier tippen · Leertaste' : 'Tap-Fläche, aktiv nach dem Start'}
        </button>
      )}

      {result && (
        <div className="result" aria-live="polite">
          <p className="tendency">{tendencyText(result.score.meanSignedMs)}</p>
          <div className="stats">
            <Stat
              tone="good"
              label="Treffer"
              value={`${result.score.hits}/${result.score.total}`}
            />
            <Stat
              tone="accent"
              label="Genauigkeit"
              value={`${Math.round(result.score.accuracy * 100)} %`}
            />
            <Stat tone="bad" label="Falsche Taps" value={result.score.wrongTaps} />
            <Stat
              label="Ø Abweichung"
              value={
                result.score.meanAbsMs === null ? '–' : `${Math.round(result.score.meanAbsMs)} ms`
              }
            />
          </div>
          {result.missedMeasures.length > 0 && (
            <p className="muted">
              Verpasste Noten in Takt {result.missedMeasures.join(', ')}. Diese Takte gezielt
              loopen.
            </p>
          )}
        </div>
      )}

      {title && <h2 className="sr-only">{title}</h2>}
      <div className={`osmd-host ${score ? '' : 'is-empty'}`} ref={hostRef} />
    </div>
  );
}
