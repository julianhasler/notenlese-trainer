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
import { useLang, useT } from '../../app/i18n';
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
  const t = useT();
  const lang = useLang();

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
        title={t.nav.rhythm}
        subtitle={t.modules.rhythm.subtitle}
        tint="rhythm"
        icon={MetronomeIcon}
      />
      <LevelPicker levels={RHYTHM_LEVELS} value={level} onChange={changeLevel} recommended={rec} />

      {showCalibPrompt && (
        <div className="notice calib-prompt">
          <p>
            <strong>{t.rhythm.firstTime}</strong>
            {t.rhythm.calibPrompt}
          </p>
          <div className="row">
            <a className="btn btn-primary" href="#/kalibrierung?zurueck=rhythmus">
              {t.rhythm.calibrateNow}
            </a>
            <button type="button" className="btn btn-ghost" onClick={() => setDismissedCalib(true)}>
              {t.rhythm.later}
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

        <section className="stage" aria-label={t.common.exercise}>
          <div className="stage-head">
            <span className="muted">
              {exercise.timeSignature.beats}/{exercise.timeSignature.beatUnit} ·{' '}
              {exercise.measures.length} {t.rhythm.bars(exercise.measures.length)} ·{' '}
              {exercise.timeSignature.beatUnit === 8 ? `♩. = ${Math.round(bpm / 1.5)}` : `${bpm} BPM`}
            </span>
            <span className="countdown" aria-live="assertive">
              {countdown !== null
                ? countdown
                : phase === 'playing'
                  ? t.rhythm.go
                  : phase === 'demo'
                    ? t.rhythm.listening
                    : ''}
            </span>
          </div>
          <ExerciseView
            ref={viewRef}
            exercise={exercise}
            grades={score?.grades}
            wrongTapTicks={wrongTicks}
            ariaLabel={t.rhythm.scoreAria(
              exercise.measures.length,
              `${exercise.timeSignature.beats}/${exercise.timeSignature.beatUnit}`,
            )}
          />

          <div className="controls">
            {tapping || phase === 'demo' ? (
              <button type="button" className="btn" onClick={stop}>
                {t.common.stop}
              </button>
            ) : (
              <>
                <button type="button" className="btn btn-primary" onClick={() => void start(false)}>
                  {phase === 'result' ? t.rhythm.again : t.common.start}
                </button>
                <button type="button" className="btn" onClick={() => void start(true)}>
                  {t.rhythm.demo}
                </button>
                <button type="button" className="btn" onClick={next}>
                  {t.rhythm.newExercise}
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
            aria-label={t.rhythm.tapAria}
          >
            {tapping ? t.common.tapHere : t.common.tapIdle}
          </button>

          {score && (
            <div className="result" aria-live="polite">
              <p className="tendency">{tendencyText(score.meanSignedMs, lang)}</p>
              <div className="stats">
                <Stat tone="good" label={t.common.hits} value={`${score.hits}/${score.total}`} />
                <Stat
                  tone="accent"
                  label={t.common.accuracy}
                  value={`${Math.round(score.accuracy * 100)} %`}
                />
                <Stat tone="bad" label={t.common.wrongTaps} value={score.wrongTaps} />
                <Stat
                  label={t.common.meanDeviation}
                  value={score.meanAbsMs === null ? '–' : `${Math.round(score.meanAbsMs)} ms`}
                />
              </div>
              <p className="legend">
                <span className="lg exact">
                  <CheckIcon /> {t.rhythm.exact}
                </span>
                <span className="lg ok">
                  <ApproxIcon /> {t.rhythm.ok}
                </span>
                <span className="lg missed">
                  <CrossIcon /> {t.rhythm.missed}
                </span>
                <span className="lg wrong">
                  <TriangleIcon /> {t.rhythm.wrongTap}
                </span>
              </p>
              {recommendNext && (
                <p className="notice">
                  {t.rhythm.strong}
                  <button type="button" className="link" onClick={() => changeLevel(level + 1)}>
                    {t.rhythm.goToLevel(level + 1)}
                  </button>
                </p>
              )}
            </div>
          )}
        </section>

        <aside className="options" aria-label={t.common.options}>
          <label className="field">
            <span>
              {t.common.tempo}{' '}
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
            <span>{t.rhythm.barCount}</span>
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
          <Toggle label={t.rhythm.metronome} checked={metronome} onChange={setMetronome} />
          <p className="muted small">
            {t.rhythm.calibration}{' '}
            {data.settings.calibrationOffsetMs === null
              ? t.rhythm.none
              : `${data.settings.calibrationOffsetMs} ms`}{' '}
            · <a href="#/kalibrierung?zurueck=rhythmus">{t.common.change}</a>
          </p>
        </aside>
      </div>
    </div>
  );
}
