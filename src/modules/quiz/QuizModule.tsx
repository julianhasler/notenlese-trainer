import { useEffect, useReducer, useRef, useState } from 'react';
import { audioNow, ensureAudio, playNotes, stopAllNotes, waitForPiano } from '../../audio';
import { frequency } from '../../core/model/pitch';
import { createRng } from '../../core/model/rng';
import { applyOutcome } from '../../core/srs';
import { recommendedLevel, recordAttempt } from '../../core/progress/progress';
import { ROUND_LENGTH, addAnswer, roundStats, roundVerdict } from '../../core/progress/round';
import {
  isCorrect,
  scoreToAudio,
  type GivenAnswer,
  type NoteRef,
  type Question,
  type QuizLevel,
} from '../../core/theory/quiz';
import { ScoreView } from '../../notation/ScoreView';
import { useStore } from '../../app/store';
import { useLang, useT } from '../../app/i18n';
import { ConceptCard, LevelPicker, PageHeader, RoundDots, RoundSummary, Stat } from '../../app/ui';
import { CheckIcon, CrossIcon, SpeakerIcon } from '../../app/icons';
import { useGuardedKeydown } from '../../input/tapInput';
import { AnswerPanel } from './AnswerPanel';
import { canAnswer, initialQuizState, quizReducer } from './quizState';

type Props = {
  moduleKey: string;
  title: string;
  subtitle: string;
  tint: string;
  icon: () => React.JSX.Element;
  levels: readonly QuizLevel[];
};

const refKey = (r: NoteRef) => `${r.measure}:${r.staff}:${r.index}`;

function audioOf(q: Question) {
  const a = q.audio ?? (q.score ? scoreToAudio(q.score, 80) : null);
  return a?.notes.length ? a : null;
}

// end of the last scheduled playback on the audio clock
let soundingUntil = 0;

/** Plays a question; a replay (`force` false) is ignored while earlier playback still sounds. */
function play(q: Question, force = false) {
  const a = audioOf(q);
  if (!a || (!force && audioNow() < soundingUntil)) return;
  if (force) stopAllNotes(); // a new question cuts off the previous one
  const secPerTick = 60 / a.bpm / 480;
  const t0 = audioNow() + 0.05;
  for (const n of a.notes)
    playNotes(n.pitches.map(frequency), t0 + n.tick * secPerTick, n.durationTicks * secPerTick);
  soundingUntil = Math.max(...a.notes.map((n) => t0 + (n.tick + n.durationTicks) * secPerTick));
}

/** Wrong answers name the correct option before the explanation. */
function correctLabel(q: Question): string | null {
  const a = q.answer;
  if (a.kind === 'choice') return a.options.find((o) => o.id === a.correct)?.label ?? null;
  if (a.kind === 'multi')
    return a.options
      .filter((o) => a.correct.includes(o.id))
      .map((o) => o.label)
      .join(', ');
  return null; // note solutions already name the note and its type
}

export function QuizModule({ moduleKey, title, subtitle, tint, icon, levels }: Props) {
  const { data, update } = useStore();
  const rec = recommendedLevel(data.progress[moduleKey], levels.length);
  const [level, setLevel] = useState(rec);
  const [state, dispatch] = useReducer(quizReducer, initialQuizState);
  const [picked, setPicked] = useState<string[]>([]);
  const [selected, setSelected] = useState<NoteRef | null>(null);
  const rng = useRef(createRng());
  const answeredRef = useRef<Question | null>(null);
  const [starting, setStarting] = useState(false);
  const lvl = levels.find((l) => l.level === level)!;
  const q = state.question;
  const open = canAnswer(state);
  const answered = state.phase === 'answered';
  const t = useT();
  const lang = useLang();

  useEffect(() => {
    if (state.phase !== 'showing' || q?.display !== 'flash') return;
    const t = window.setTimeout(() => dispatch({ type: 'flashElapsed' }), q.flashMs);
    return () => clearTimeout(t);
  }, [state.phase, q]);

  function generate(levelNum: number): Question {
    const weights = Object.fromEntries(Object.entries(data.srs).map(([k, v]) => [k, v.w]));
    const question = levels.find((l) => l.level === levelNum)!.generate(rng.current, weights, lang);
    setPicked([]);
    setSelected(null);
    if (question.audio || (data.settings.playSound && question.display === 'show')) play(question, true);
    return question;
  }

  async function start() {
    if (starting) return;
    setStarting(true);
    await ensureAudio();
    await waitForPiano();
    dispatch({ type: 'start', question: generate(level) });
    setStarting(false);
  }

  function changeLevel(n: number) {
    setLevel(n);
    if (state.phase !== 'idle') dispatch({ type: 'start', question: generate(n) });
  }

  function advance() {
    if (!answered || !q) return;
    // a full round goes to the summary: no new question, so nothing starts playing over it
    dispatch({ type: 'next', question: roundStats(state.round).done ? q : generate(level) });
  }

  function answer(given: GivenAnswer) {
    // the ref blocks a second answer before React re-renders with the answered state
    if (!q || !open || answeredRef.current === q) return;
    answeredRef.current = q;
    const correct = isCorrect(q, given);
    const { done, quality } = roundStats(addAnswer(state.round, correct));
    dispatch({ type: 'answer', given });
    update((d) => {
      const next = {
        ...d,
        srs: applyOutcome(d.srs, q.srsKey, correct ? 'correct' : 'wrong', Date.now()),
      };
      if (done) {
        const mod = { ...(d.progress[moduleKey] ?? {}) };
        mod[level] = recordAttempt(mod[level], quality);
        next.progress = { ...d.progress, [moduleKey]: mod };
      }
      return next;
    });
  }

  function choose(id: string) {
    if (!q) return;
    if (q.answer.kind === 'choice') answer({ kind: 'choice', id });
    else if (q.answer.kind === 'multi') toggle(id);
    else if (selected) answer({ kind: 'note', ref: selected, followUp: id });
  }

  function toggle(id: string) {
    if (!open) return;
    setPicked((p) =>
      id === 'none'
        ? p.includes('none')
          ? []
          : ['none']
        : p.includes(id)
          ? p.filter((x) => x !== id)
          : [...p.filter((x) => x !== 'none'), id],
    );
  }

  const check = () => picked.length > 0 && answer({ kind: 'multi', ids: picked });

  function clickNote(ref: NoteRef) {
    if (!q || q.answer.kind !== 'note' || !open) return;
    if (q.answer.followUp) setSelected(ref);
    else answer({ kind: 'note', ref });
  }

  const canListen = !!q && !!audioOf(q) && (q.display !== 'flash' || answered);

  useGuardedKeydown((e) => {
    if (!q || state.phase === 'summary') return;
    if (e.key === 'Enter' || e.key === 'ArrowRight') {
      if (answered) advance();
      else if (q.answer.kind === 'multi' && open && picked.length) check();
      else return; // leave Enter to focused buttons and links
      return true;
    }
    if (e.key.toLowerCase() === 'r' && canListen) {
      play(q);
      return true;
    }
    const n = Number(e.key);
    const a = q.answer;
    const options = a.kind === 'note' ? a.followUp?.options : a.options;
    if (open && options && n >= 1 && n <= Math.min(9, options.length)) {
      choose(options[n - 1]!.id);
      return true;
    }
  }, !!q);

  const stats = roundStats(state.round);
  const colors = new Map<string, string>();
  if (answered && q?.answer.kind === 'note' && state.given?.kind === 'note') {
    colors.set(refKey(state.given.ref), 'var(--grade-missed)');
    colors.set(refKey(q.answer.correct), 'var(--grade-exact)');
  }
  const flashing = q?.display === 'flash' && state.phase === 'showing';
  const label = q && correctLabel(q);

  function stage(question: Question) {
    if (state.phase === 'hidden-for-answer')
      return <Placeholder text={t.quiz.barHidden} />;
    if (question.display === 'hidden' && !answered)
      return <Placeholder text={t.common.notesHidden} />;
    if (!question.score) return null;
    return (
      <ScoreView
        spec={question.score}
        colors={colors}
        ariaLabel={t.quiz.scoreAria}
        maxWidth={560}
        onNoteClick={question.answer.kind === 'note' && open ? clickNote : undefined}
        selected={selected}
      />
    );
  }

  return (
    <div className="page">
      <PageHeader title={title} subtitle={subtitle} tint={tint} icon={icon} />
      <LevelPicker levels={levels} value={level} onChange={changeLevel} recommended={rec} />
      <div className="exercise-layout">
        <ConceptCard
          level={level}
          title={lvl.title}
          concept={lvl.concept}
          mnemonic={lvl.mnemonic}
        />
        <section className="stage" aria-label={t.common.exercise}>
          {!q ? (
            <div className="start-box">
              <p>{t.quiz.intro}</p>
              <button
                type="button"
                className="btn btn-primary"
                disabled={starting}
                onClick={() => void start()}
              >
                {t.common.start}
              </button>
            </div>
          ) : state.phase === 'summary' ? (
            <RoundSummary
              right={stats.right}
              length={ROUND_LENGTH}
              verdict={roundVerdict(state.round)}
              onAgain={() => dispatch({ type: 'start', question: generate(level) })}
              onNextLevel={level < levels.length ? () => changeLevel(level + 1) : undefined}
            />
          ) : (
            <>
              <RoundDots results={state.round.results} length={ROUND_LENGTH} />
              <p className="quiz-prompt">{flashing ? t.quiz.memorize : q.prompt}</p>
              {(q.score || state.phase === 'hidden-for-answer') && (
                <div className="note-stage">{stage(q)}</div>
              )}
              <div className="feedback-line" aria-live="assertive">
                {answered &&
                  (state.correct ? (
                    <span className="ok-text">
                      <CheckIcon /> {q.solution}
                    </span>
                  ) : (
                    <span className="bad-text">
                      <CrossIcon /> {t.common.correctIs} {label ? `${label}. ` : ''}
                      {q.solution}
                    </span>
                  ))}
              </div>
              {!flashing && (
                <AnswerPanel
                  question={q}
                  given={state.given}
                  open={open}
                  picked={picked}
                  selected={selected}
                  onChoose={choose}
                  onToggle={toggle}
                  onCheck={check}
                />
              )}
              <div className="row">
                {audioOf(q) && (
                  <button
                    type="button"
                    className="btn"
                    disabled={!canListen}
                    onClick={() => play(q)}
                  >
                    <SpeakerIcon /> {t.common.listen}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!answered}
                  onClick={advance}
                >
                  {t.common.next}
                </button>
              </div>
            </>
          )}
          <div className="stats">
            <Stat tone={stats.right ? 'good' : undefined} label={t.common.right} value={stats.right} />
            <Stat tone={stats.wrong ? 'bad' : undefined} label={t.common.wrong} value={stats.wrong} />
            <Stat
              label={t.common.rate}
              value={stats.answered ? `${Math.round((stats.right / stats.answered) * 100)} %` : '–'}
            />
          </div>
        </section>
        <aside className="options" aria-label={t.common.options}>
          <p className="muted small">{t.quiz.keys}</p>
        </aside>
      </div>
    </div>
  );
}

function Placeholder({ text }: { text: string }) {
  return (
    <div className="hidden-notes">
      <span aria-hidden="true">?</span>
      <p className="muted">{text}</p>
    </div>
  );
}
