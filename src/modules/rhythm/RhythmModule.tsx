import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ensureAudio, correctedTapTime, tapSound } from '../../audio';
import { measureTicks } from '../../core/model/measure';
import type { Exercise } from '../../core/model/types';
import { RHYTHM_LEVELS } from '../../core/rhythm/cells';
import { generateExercise, serializeCells } from '../../core/rhythm/generator';
import { targetOnsets } from '../../core/rhythm/onsets';
import {
  overallQuality,
  scoreTaps,
  tendencyText,
  type RhythmScore,
} from '../../core/rhythm/scoring';
import { cellOutcomes } from '../../core/rhythm/cellResults';
import { applyOutcome } from '../../core/srs';
import { recommendedLevel, recordAttempt, shouldRecommendNext } from '../../core/progress/progress';
import { useSpaceTap } from '../../input/tapInput';
import { ExerciseView, type ExerciseViewHandle } from '../../notation/NotationView';
import { useStore } from '../../app/store';
import { ConceptCard, LevelPicker, PageHeader, Stat, Toggle } from '../../app/ui';
import { ApproxIcon, CheckIcon, CrossIcon, MetronomeIcon, TriangleIcon } from '../../app/icons';
import { startPlayback, type Playback } from '../shared/playback';

type Phase = 'ready' | 'countin' | 'playing' | 'demo' | 'result';

export function RhythmModule() {
  const { data, update, setSettings } = useStore();
  const progress = data.progress.rhythm;
  const rec = recommendedLevel(progress, RHYTHM_LEVELS.length);
  const [level, setLevel] = useState(rec);
  const bpm = data.settings.bpm.rhythm;
  const measures = data.settings.measures;
  const [metronome, setMetronome] = useState(true);
  const [exercise, setExercise] = useState<Exercise>(() => newExercise(level, measures));
  const [phase, setPhase] = useState<Phase>('ready');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [score, setScore] = useState<RhythmScore | null>(null);
  const [wrongTicks, setWrongTicks] = useState<number[] | undefined>(undefined);
  const [tapFlash, setTapFlash] = useState(0);
  const [dismissedCalib, setDismissedCalib] = useState(false);

  const viewRef = useRef<ExerciseViewHandle>(null);
  const pb = useRef<Playback | null>(null);
  const taps = useRef<number[]>([]);
  const info = RHYTHM_LEVELS.find((l) => l.level === level)!;

  function newExercise(lvl: number, m: number): Exercise {
    const weights: Record<string, number> = {};
    for (const [k, v] of Object.entries(data.srs))
      if (k.startsWith('rhythm:cell:')) weights[k.slice(12)] = v.w;
    return generateExercise({
      level: lvl,
      measures: m,
      recent: data.recentRhythm ?? [],
      cellWeights: weights,
    });
  }

  const onsets = useMemo(() => targetOnsets(exercise, bpm), [exercise, bpm]);
  const totalTicks = measureTicks(exercise.timeSignature) * exercise.measures.length;

  useEffect(() => () => pb.current?.stop(), []);

  const stop = useCallback(() => {
    pb.current?.stop();
    pb.current = null;
    setPhase('ready');
  }, []);

  function changeLevel(l: number) {
    stop();
    setLevel(l);
    setScore(null);
    setWrongTicks(undefined);
    setExercise(newExercise(l, measures));
  }

  function next() {
    stop();
    setScore(null);
    setWrongTicks(undefined);
    setExercise(newExercise(level, measures));
  }

  function evaluate() {
    const p = pb.current;
    if (!p) return;
    const absOnsets = onsets.map((o) => p.exerciseStart + o.tick * p.secPerTick);
    const beatSec = 60 / bpm;
    const s = scoreTaps(absOnsets, taps.current, beatSec);
    const sortedTaps = [...taps.current].sort((a, b) => a - b);
    setWrongTicks(
      s.match.unmatchedTaps.map(
        (i) => ((sortedTaps[i] as number) - p.exerciseStart) / p.secPerTick,
      ),
    );
    setScore(s);
    setPhase('result');
    pb.current = null;

    const quality = overallQuality(s);
    const outcomes = cellOutcomes(exercise, onsets, s.grades);
    const now = Date.now();
    update((d) => {
      let srs = d.srs;
      for (const [id, results] of outcomes)
        for (const ok of results)
          srs = applyOutcome(srs, `rhythm:cell:${id}`, ok ? 'correct' : 'wrong', now);
      const mod = { ...(d.progress.rhythm ?? {}) };
      mod[level] = recordAttempt(mod[level], quality);
      const recent = [...(d.recentRhythm ?? []), serializeCells(exercise.cellIds ?? [])].slice(-5);
      return { ...d, srs, progress: { ...d.progress, rhythm: mod }, recentRhythm: recent };
    });
  }

  async function start(demo: boolean) {
    const compound = exercise.timeSignature.beatUnit === 8;
    await ensureAudio();
    pb.current?.stop();
    taps.current = [];
    setScore(null);
    setWrongTicks(undefined);
    setPhase(demo ? 'demo' : 'countin');
    const window = 0.3;
    pb.current = startPlayback({
      bpm,
      // 6/8: two clicks per bar (dotted quarters)
      beatsPerMeasure: compound ? 2 : exercise.timeSignature.beats,
      countInBeats: compound ? 2 : exercise.timeSignature.beats,
      clickTicks: compound ? 720 : undefined,
      totalTicks,
      onsetTicks: onsets.map((o) => o.tick),
      metronome: demo ? true : metronome,
      demo,
      tail: window,
      onCountdown: (n) => {
        setCountdown(n);
        if (n === null && !demo) setPhase((ph) => (ph === 'countin' ? 'playing' : ph));
      },
      onCursorTick: (t) => viewRef.current?.setCursorTick(t),
      onEnd: () => {
        if (demo) {
          pb.current = null;
          setPhase('ready');
        } else evaluate();
      },
    });
  }

  const tapping = phase === 'countin' || phase === 'playing';
  const onTap = (ts: number) => {
    if (!tapping) return;
    taps.current.push(correctedTapTime(ts, data.settings.calibrationOffsetMs));
    if (data.settings.tapSound) tapSound();
    setTapFlash((f) => f + 1);
  };
  useSpaceTap(onTap, tapping);

  const showCalibPrompt = data.settings.calibrationOffsetMs === null && !dismissedCalib;
  const recommendNext = shouldRecommendNext(progress?.[level]) && level < RHYTHM_LEVELS.length;

  return (
    <div className="page">
      <PageHeader
        title="Rhythmus"
        subtitle="Noten lesen und im Takt mitklopfen."
        tint="rhythm"
        icon={MetronomeIcon}
      />
      <LevelPicker levels={RHYTHM_LEVELS} value={level} onChange={changeLevel} recommended={rec} />

      {showCalibPrompt && (
        <div className="notice calib-prompt">
          <p>
            <strong>Erstes Mal hier?</strong> Kalibriere zuerst die Latenz deines Geräts, sonst
            wirkt jeder Tap gleichmässig zu spät, besonders mit Bluetooth-Kopfhörern.
          </p>
          <div className="row">
            <a className="btn btn-primary" href="#/kalibrierung?zurueck=rhythmus">
              Jetzt kalibrieren
            </a>
            <button type="button" className="btn btn-ghost" onClick={() => setDismissedCalib(true)}>
              Später
            </button>
          </div>
        </div>
      )}

      <div className="exercise-layout">
        <ConceptCard
          level={level}
          title={info.title}
          concept={info.concept}
          mnemonic={info.mnemonic}
        />

        <section className="stage" aria-label="Übung">
          <div className="stage-head">
            <span className="muted">
              {exercise.timeSignature.beats}/{exercise.timeSignature.beatUnit} ·{' '}
              {exercise.measures.length} {exercise.measures.length === 1 ? 'Takt' : 'Takte'} ·{' '}
              {exercise.timeSignature.beatUnit === 8 ? `♩. = ${Math.round(bpm / 1.5)}` : `${bpm} BPM`}
            </span>
            <span className="countdown" aria-live="assertive">
              {countdown !== null
                ? countdown
                : phase === 'playing'
                  ? 'Los!'
                  : phase === 'demo'
                    ? 'Hör zu …'
                    : ''}
            </span>
          </div>
          <ExerciseView
            ref={viewRef}
            exercise={exercise}
            grades={score?.grades}
            wrongTapTicks={wrongTicks}
          />

          <div className="controls">
            {tapping || phase === 'demo' ? (
              <button type="button" className="btn" onClick={stop}>
                Stopp
              </button>
            ) : (
              <>
                <button type="button" className="btn btn-primary" onClick={() => void start(false)}>
                  {phase === 'result' ? 'Nochmal' : 'Start'}
                </button>
                <button type="button" className="btn" onClick={() => void start(true)}>
                  Vorspielen
                </button>
                <button type="button" className="btn" onClick={next}>
                  Neue Übung
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            className={`tap-pad ${tapping ? 'is-live' : ''}`}
            data-flash={tapFlash % 2}
            disabled={!tapping}
            onPointerDown={(e) => {
              e.preventDefault();
              onTap(e.timeStamp);
            }}
            aria-label="Tap-Fläche: hier oder mit der Leertaste klopfen"
          >
            {tapping ? 'Hier tippen · Leertaste' : 'Tap-Fläche, aktiv nach dem Start'}
          </button>

          {score && (
            <div className="result" aria-live="polite">
              <p className="tendency">{tendencyText(score.meanSignedMs)}</p>
              <div className="stats">
                <Stat tone="good" label="Treffer" value={`${score.hits}/${score.total}`} />
                <Stat
                  tone="accent"
                  label="Genauigkeit"
                  value={`${Math.round(score.accuracy * 100)} %`}
                />
                <Stat tone="bad" label="Falsche Taps" value={score.wrongTaps} />
                <Stat
                  label="Ø Abweichung"
                  value={score.meanAbsMs === null ? '–' : `${Math.round(score.meanAbsMs)} ms`}
                />
              </div>
              <p className="legend">
                <span className="lg exact">
                  <CheckIcon /> genau
                </span>
                <span className="lg ok">
                  <ApproxIcon /> ok
                </span>
                <span className="lg missed">
                  <CrossIcon /> verpasst
                </span>
                <span className="lg wrong">
                  <TriangleIcon /> falscher Tap
                </span>
              </p>
              {recommendNext && (
                <p className="notice">
                  Stark! Die letzten 10 Versuche lagen über 80 %.{' '}
                  <button type="button" className="link" onClick={() => changeLevel(level + 1)}>
                    Weiter zu Stufe {level + 1}
                  </button>
                </p>
              )}
            </div>
          )}
        </section>

        <aside className="options" aria-label="Optionen">
          <label className="field">
            <span>
              Tempo{' '}
              <strong>
                {exercise.timeSignature.beatUnit === 8 ? `♩. = ${Math.round(bpm / 1.5)}` : `${bpm} BPM`}
              </strong>
            </span>
            <input
              type="range"
              min={40}
              max={160}
              step={2}
              value={bpm}
              disabled={tapping}
              onChange={(e) =>
                setSettings({ bpm: { ...data.settings.bpm, rhythm: Number(e.target.value) } })
              }
            />
          </label>
          <label className="field">
            <span>Taktanzahl</span>
            <select
              value={measures}
              disabled={tapping}
              onChange={(e) => {
                const m = Number(e.target.value);
                setSettings({ measures: m });
                stop();
                setScore(null);
                setWrongTicks(undefined);
                setExercise(newExercise(level, m));
              }}
            >
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <Toggle label="Metronom während der Übung" checked={metronome} onChange={setMetronome} />
          <p className="muted small">
            Kalibrierung:{' '}
            {data.settings.calibrationOffsetMs === null
              ? 'keine'
              : `${data.settings.calibrationOffsetMs} ms`}{' '}
            · <a href="#/kalibrierung?zurueck=rhythmus">ändern</a>
          </p>
        </aside>
      </div>
    </div>
  );
}
