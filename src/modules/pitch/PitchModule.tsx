import { useEffect, useRef, useState } from 'react';
import { ensureAudio, playNotes, waitForPiano } from '../../audio';
import { frequency } from '../../core/model/pitch';
import type { Step } from '../../core/model/types';
import { ANSWER_BUTTONS, keyToStep } from '../../core/pitch/answer';
import { formatGerman } from '../../core/pitch/format';
import { PITCH_LEVELS, pitchItemKey, type PitchItem } from '../../core/pitch/pools';
import { applyOutcome, classifyCorrect, pickWeighted } from '../../core/srs';
import { recommendedLevel, recordAttempt } from '../../core/progress/progress';
import {
  ROUND_LENGTH,
  addAnswer,
  emptyRound,
  roundStats,
  roundVerdict,
} from '../../core/progress/round';
import { useGuardedKeydown } from '../../input/tapInput';
import { NotesView } from '../../notation/NotationView';
import { useStore } from '../../app/store';
import {
  ConceptCard,
  LevelPicker,
  PageHeader,
  RoundDots,
  RoundSummary,
  Stat,
  Toggle,
} from '../../app/ui';
import { CheckIcon, CrossIcon, NoteIcon, SpeakerIcon } from '../../app/icons';

type Feedback = { answer: Step; correct: boolean } | null;

export function PitchModule() {
  const { data, update } = useStore();
  const progress = data.progress.pitch;
  const rec = recommendedLevel(progress, PITCH_LEVELS.length);
  const [level, setLevel] = useState(rec);
  const [started, setStarted] = useState(false);
  const [item, setItem] = useState<PitchItem | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [help, setHelp] = useState(false);
  const [round, setRound] = useState(emptyRound);
  const [summary, setSummary] = useState(false);
  const shownAt = useRef(0);
  const timers = useRef<number[]>([]);
  const info = PITCH_LEVELS.find((l) => l.level === level)!;
  const s = data.settings;

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  function later(fn: () => void, ms: number) {
    timers.current.push(window.setTimeout(fn, ms));
  }

  function nextItem(lvl = level, prev?: PitchItem | null) {
    const pool = PITCH_LEVELS.find((l) => l.level === lvl)!.items;
    const keys = pool.map(pitchItemKey);
    const key = pickWeighted(keys, data.srs, prev ? pitchItemKey(prev) : undefined);
    const it = pool[keys.indexOf(key)]!;
    setItem(it);
    setFeedback(null);
    shownAt.current = performance.now();
    if (s.playSound) later(() => playNotes([frequency(it.pitch)], undefined, 0.9), 200);
  }

  async function start() {
    await ensureAudio();
    await waitForPiano();
    setStarted(true);
    nextItem();
  }

  function changeLevel(l: number) {
    timers.current.forEach(clearTimeout);
    setLevel(l);
    setRound(emptyRound());
    setSummary(false);
    if (started) nextItem(l);
  }

  function newRound() {
    setRound(emptyRound());
    setSummary(false);
    nextItem();
  }

  function answer(step: Step) {
    if (!item || feedback || summary) return;
    const ms = performance.now() - shownAt.current;
    const correct = step === item.pitch.step;
    setFeedback({ answer: step, correct });
    const nextRound = addAnswer(round, correct, ms);
    setRound(nextRound);
    const { done: roundDone, quality } = roundStats(nextRound);
    const key = pitchItemKey(item);
    const rtKey = `pitch:${level}`;
    update((d) => {
      const history = d.responseTimes?.[rtKey] ?? [];
      const outcome = help ? 'helped' : correct ? classifyCorrect(ms, history) : 'wrong';
      const next = { ...d, srs: applyOutcome(d.srs, key, outcome, Date.now()) };
      if (correct && !help)
        next.responseTimes = { ...(d.responseTimes ?? {}), [rtKey]: [...history, ms].slice(-50) };
      if (roundDone) {
        const mod = { ...(d.progress.pitch ?? {}) };
        mod[level] = recordAttempt(mod[level], quality);
        next.progress = { ...d.progress, pitch: mod };
      }
      return next;
    });
    const current = item;
    later(() => (roundDone ? setSummary(true) : nextItem(level, current)), correct ? 700 : 1500);
  }

  useGuardedKeydown((e) => {
    if (!started) return;
    const step = keyToStep(e.key, s.englishNoteNames);
    if (step) {
      answer(step);
      return true;
    }
  }, started);

  const stats = roundStats(round);
  const { avgMs } = stats;
  const total = stats.answered;
  const colors = feedback ? [feedback.correct ? 'var-exact' : 'var-missed'] : undefined;

  return (
    <div className="page">
      <PageHeader
        title="Tonhöhe"
        subtitle="Noten im Violin- und Bassschlüssel erkennen."
        tint="pitch"
        icon={NoteIcon}
      />
      <LevelPicker levels={PITCH_LEVELS} value={level} onChange={changeLevel} recommended={rec} />
      <div className="exercise-layout">
        <ConceptCard
          level={level}
          title={info.title}
          concept={info.concept}
          mnemonic={info.mnemonic}
        />
        <section className="stage" aria-label="Übung">
          {!started || !item ? (
            <div className="start-box">
              <p>
                Eine Note erscheint. Nenne sie mit den Buttons oder der Tastatur (C D E F G A H).
                Eine Runde hat 10 Noten.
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
              detail={
                avgMs === null
                  ? undefined
                  : `Durchschnittlich ${(avgMs / 1000).toFixed(1)} s pro Note`
              }
              onAgain={newRound}
              onNextLevel={level < PITCH_LEVELS.length ? () => changeLevel(level + 1) : undefined}
            />
          ) : (
            <>
              <RoundDots results={round.results} length={ROUND_LENGTH} />
              <div
                className={`note-stage ${feedback ? (feedback.correct ? 'is-right' : 'is-wrong') : ''}`}
              >
                <NotesView
                  clef={item.clef}
                  columns={[[item.pitch]]}
                  colors={
                    colors &&
                    colors.map((c) =>
                      c === 'var-exact' ? cssVar('--grade-exact') : cssVar('--grade-missed'),
                    )
                  }
                  ariaLabel={`Note im ${item.clef === 'treble' ? 'Violin' : 'Bass'}schlüssel`}
                  maxWidth={260}
                />
                {help && !feedback && <p className="help-letter">{formatGerman(item.pitch)}</p>}
              </div>
              <div className="feedback-line" aria-live="assertive">
                {feedback &&
                  (feedback.correct ? (
                    <span className="ok-text">
                      <CheckIcon /> Richtig: {formatGerman(item.pitch, s.octaveFormat)}
                    </span>
                  ) : (
                    <span className="bad-text">
                      <CrossIcon /> Das war {formatGerman(item.pitch, s.octaveFormat)}
                    </span>
                  ))}
              </div>
              <div className="answer-grid seven" role="group" aria-label="Antworten">
                {ANSWER_BUTTONS.map((b) => {
                  const isCorrect = feedback && b.step === item.pitch.step;
                  const isWrongPick = feedback && !feedback.correct && b.step === feedback.answer;
                  return (
                    <button
                      key={b.label}
                      type="button"
                      className={`answer ${isCorrect ? 'is-correct' : ''} ${isWrongPick ? 'is-wrong' : ''}`}
                      onClick={() => answer(b.step)}
                      aria-keyshortcuts={b.label}
                    >
                      {b.label}
                      {isCorrect && <span className="sr-only"> (richtig)</span>}
                    </button>
                  );
                })}
              </div>
              <div className="row">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => playNotes([frequency(item.pitch)], undefined, 0.9)}
                >
                  <SpeakerIcon /> Ton abspielen
                </button>
              </div>
            </>
          )}
          <div className="stats">
            <Stat tone={stats.right ? 'good' : undefined} label="Richtig" value={stats.right} />
            <Stat tone={stats.wrong ? 'bad' : undefined} label="Falsch" value={stats.wrong} />
            <Stat
              label="Quote"
              value={total ? `${Math.round((stats.right / total) * 100)} %` : '–'}
            />
            <Stat label="Ø Zeit" value={avgMs === null ? '–' : `${(avgMs / 1000).toFixed(1)} s`} />
          </div>
        </section>
        <aside className="options" aria-label="Optionen">
          <Toggle
            label="Hilfe: Buchstaben zeigen"
            hint="Antworten mit Hilfe zählen nicht für die Wiederholung."
            checked={help}
            onChange={setHelp}
          />
          <p className="muted small">
            Taste B:{' '}
            {s.englishNoteNames ? 'gilt als H (englisch)' : 'inaktiv (im Deutschen ist B = b)'} ·{' '}
            <a href="#/einstellungen">ändern</a>
          </p>
        </aside>
      </div>
    </div>
  );
}

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
