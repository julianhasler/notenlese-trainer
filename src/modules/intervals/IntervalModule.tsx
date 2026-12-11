import { useEffect, useRef, useState } from 'react';
import { ensureAudio, playNotes, waitForPiano } from '../../audio';
import { frequency } from '../../core/model/pitch';
import { formatGerman } from '../../core/pitch/format';
import { formatInterval } from '../../core/interval/interval';
import { INTERVAL_LEVELS, pickTask, type IntervalTask } from '../../core/interval/levels';
import { applyOutcome } from '../../core/srs';
import { recommendedLevel, recordAttempt } from '../../core/progress/progress';
import {
  ROUND_LENGTH,
  addAnswer,
  emptyRound,
  roundStats,
  roundVerdict,
} from '../../core/progress/round';
import { NotesView } from '../../notation/NotationView';
import { useStore } from '../../app/store';
import {
  ConceptCard,
  LevelPicker,
  PageHeader,
  RoundDots,
  RoundSummary,
  Segmented,
  Stat,
  Toggle,
} from '../../app/ui';
import { CheckIcon, CrossIcon, IntervalIcon, SpeakerIcon } from '../../app/icons';
import { useGuardedKeydown } from '../../input/tapInput';

type Mode = 'harmonic' | 'melodic';
type Direction = 'up' | 'down';

const MNEMONIC =
  'Prime: gleicher Ton · Sekunde: Nachbarton · Terz: überspringt einen Ton (Linie–Linie oder Zwischenraum–Zwischenraum) · Quarte: zwei · Quinte: drei (wieder Linie–Linie) · Oktave: gleicher Name, eine Etage höher';

export function IntervalModule() {
  const { data, update } = useStore();
  const progress = data.progress.intervals;
  const rec = recommendedLevel(progress, INTERVAL_LEVELS.length);
  const [level, setLevel] = useState(rec);
  const [mode, setMode] = useState<Mode>('melodic');
  const [direction, setDirection] = useState<Direction>('up');
  const [task, setTask] = useState<IntervalTask | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  const [round, setRound] = useState(emptyRound);
  const [summary, setSummary] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const timers = useRef<number[]>([]);
  const lvl = INTERVAL_LEVELS.find((l) => l.level === level)!;
  const s = data.settings;

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const ordered = (t: IntervalTask) => (direction === 'up' ? [t.low, t.high] : [t.high, t.low]);

  function play(t: IntervalTask) {
    const [a, b] = ordered(t);
    if (mode === 'harmonic') playNotes([frequency(a!), frequency(b!)], undefined, 1.4);
    else {
      playNotes([frequency(a!)], undefined, 0.7);
      timers.current.push(window.setTimeout(() => playNotes([frequency(b!)], undefined, 0.9), 650));
    }
  }

  function nextTask(levelNum = level, prev?: IntervalTask | null) {
    const l = INTERVAL_LEVELS.find((x) => x.level === levelNum)!;
    const weights: Record<string, number> = {};
    for (const [k, v] of Object.entries(data.srs)) if (k.startsWith('interval:')) weights[k] = v.w;
    const t = pickTask(l, weights, prev?.srsKey);
    setTask(t);
    setPicked(null);
    if (s.playSound || l.hidden) timers.current.push(window.setTimeout(() => play(t), 200));
  }

  async function start() {
    await ensureAudio();
    await waitForPiano();
    nextTask();
  }

  function changeLevel(n: number) {
    timers.current.forEach(clearTimeout);
    setLevel(n);
    setStreak(0);
    setRound(emptyRound());
    setSummary(false);
    if (task) nextTask(n);
  }

  function newRound() {
    setRound(emptyRound());
    setSummary(false);
    nextTask(level, task);
  }

  /** "Weiter": the next task, or the summary once the round is full. */
  function advance() {
    if (!task || !picked) return;
    if (roundStats(round).done) setSummary(true);
    else nextTask(level, task);
  }

  function answer(id: string) {
    if (!task || picked || summary) return;
    const correct = id === task.answerId;
    setPicked(id);
    const nextRound = addAnswer(round, correct);
    setRound(nextRound);
    setStreak((x) => {
      const n = correct ? x + 1 : 0;
      setBest((b) => Math.max(b, n));
      return n;
    });
    const { done, quality } = roundStats(nextRound);
    update((d) => {
      const next = {
        ...d,
        srs: applyOutcome(d.srs, task.srsKey, correct ? 'correct' : 'wrong', Date.now()),
      };
      if (done) {
        const mod = { ...(d.progress.intervals ?? {}) };
        mod[level] = recordAttempt(mod[level], quality);
        next.progress = { ...d.progress, intervals: mod };
      }
      return next;
    });
  }

  useGuardedKeydown((e) => {
    if (!task || summary) return;
    if ((e.key === 'Enter' || e.key === 'ArrowRight') && picked) {
      advance();
      return true;
    }
    if (e.key.toLowerCase() === 'r') {
      play(task);
      return true;
    }
    if (lvl.mode === 'number' && /^[2-8]$/.test(e.key) && lvl.answers.some((a) => a.id === e.key)) {
      answer(e.key);
      return true;
    }
  }, !!task);

  const revealed = !lvl.hidden || picked !== null;
  const stats = roundStats(round);
  const total = stats.answered;
  const groups = [...new Set(lvl.answers.map((a) => a.group))];

  return (
    <div className="page">
      <PageHeader
        title="Intervalle"
        subtitle="Den Abstand zweier Noten bestimmen, gelesen und gehört."
        tint="intervals"
        icon={IntervalIcon}
      />
      <LevelPicker
        levels={INTERVAL_LEVELS}
        value={level}
        onChange={changeLevel}
        recommended={rec}
      />
      <div className="exercise-layout">
        <ConceptCard level={level} title={lvl.title} concept={lvl.concept} />
        <section className="stage" aria-label="Übung">
          {!task ? (
            <div className="start-box">
              <p>
                Zwei Noten erscheinen. Bestimme das Intervall, die Notennamen siehst du erst im
                Feedback. Eine Runde hat 10 Aufgaben.
              </p>
              <button type="button" className="btn btn-primary" onClick={() => void start()}>
                Start
              </button>
            </div>
          ) : summary ? (
            <RoundSummary
              right={stats.right}
              length={ROUND_LENGTH}
              verdict={roundVerdict(round)}
              detail={best > 1 ? `Beste Serie: ${best} in Folge` : undefined}
              onAgain={newRound}
              onNextLevel={
                level < INTERVAL_LEVELS.length ? () => changeLevel(level + 1) : undefined
              }
            />
          ) : (
            <>
              <RoundDots results={round.results} length={ROUND_LENGTH} />
              <div className="note-stage">
                {revealed ? (
                  <NotesView
                    clef="treble"
                    columns={mode === 'harmonic' ? [ordered(task)] : ordered(task).map((p) => [p])}
                    ariaLabel="Intervall im Violinschlüssel"
                    maxWidth={300}
                  />
                ) : (
                  <div className="hidden-notes">
                    <span aria-hidden="true">?</span>
                    <p className="muted">Noten verdeckt, hör genau hin.</p>
                  </div>
                )}
              </div>
              <div className="feedback-line" aria-live="assertive">
                {picked &&
                  (picked === task.answerId ? (
                    <span className="ok-text">
                      <CheckIcon /> {formatInterval(task.interval, lvl.mode === 'quality')} (
                      {formatGerman(task.low, s.octaveFormat)}–
                      {formatGerman(task.high, s.octaveFormat)})
                    </span>
                  ) : (
                    <span className="bad-text">
                      <CrossIcon /> Richtig: {formatInterval(task.interval, lvl.mode === 'quality')}{' '}
                      ({formatGerman(task.low, s.octaveFormat)}–
                      {formatGerman(task.high, s.octaveFormat)})
                    </span>
                  ))}
              </div>
              <div
                className={`answer-groups ${lvl.answers.length > 7 ? 'is-grouped' : ''}`}
                role="group"
                aria-label="Antworten"
              >
                {groups.map((g) => (
                  <div className="answer-group" key={g}>
                    {lvl.answers
                      .filter((a) => a.group === g)
                      .map((a) => {
                        const isCorrect = picked && a.id === task.answerId;
                        const isWrong = picked && picked !== task.answerId && a.id === picked;
                        return (
                          <button
                            key={a.id}
                            type="button"
                            className={`answer ${isCorrect ? 'is-correct' : ''} ${isWrong ? 'is-wrong' : ''}`}
                            onClick={() => answer(a.id)}
                          >
                            {a.label}
                          </button>
                        );
                      })}
                  </div>
                ))}
              </div>
              <div className="row">
                <button type="button" className="btn" onClick={() => play(task)}>
                  <SpeakerIcon /> Nochmal hören
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!picked}
                  onClick={advance}
                >
                  Weiter
                </button>
              </div>
            </>
          )}
          <div className="stats">
            <Stat tone={streak ? 'accent' : undefined} label="Serie" value={streak} />
            <Stat label="Beste Serie" value={best} />
            <Stat
              label="Quote"
              value={total ? `${Math.round((stats.right / total) * 100)} %` : '–'}
            />
          </div>
        </section>
        <aside className="options" aria-label="Optionen">
          <Segmented
            label="Darstellung"
            value={mode}
            options={[
              { value: 'melodic', label: 'Melodisch' },
              { value: 'harmonic', label: 'Harmonisch' },
            ]}
            onChange={setMode}
          />
          {mode === 'melodic' && (
            <Segmented
              label="Richtung"
              value={direction}
              options={[
                { value: 'up', label: 'Aufsteigend' },
                { value: 'down', label: 'Absteigend' },
              ]}
              onChange={setDirection}
            />
          )}
          <Toggle label="Eselsbrücke zeigen" checked={showHelp} onChange={setShowHelp} />
          {showHelp && <p className="mnemonic small">{MNEMONIC}</p>}
          <p className="muted small">
            Tasten: 2–8 antworten (nur Zahl), R nochmal hören, Enter weiter.
          </p>
        </aside>
      </div>
    </div>
  );
}
