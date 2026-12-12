import { useEffect, useRef, useState } from 'react';
import { ensureAudio, playNotes, waitForPiano } from '../../audio';
import { frequency } from '../../core/model/pitch';
import type { Alter, Step } from '../../core/model/types';
import { STEPS } from '../../core/model/types';
import { formatGerman } from '../../core/pitch/format';
import { keyToStep } from '../../core/pitch/answer';
import {
  QUALITY_LABELS,
  chordName,
  inversionName,
  isCorrect,
  voiceChord,
  voiceGrandStaff,
  type Chord,
  type ChordQuality,
} from '../../core/chord/chord';
import { CHORD_LEVELS, chordSrsKey, pickChord } from '../../core/chord/levels';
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
import { ScoreView } from '../../notation/ScoreView';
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
import { CheckIcon, ChordIcon, CrossIcon, SpeakerIcon } from '../../app/icons';
import { useGuardedKeydown } from '../../input/tapInput';

type AlterKey = '0' | '1' | '-1';
type Given = { step: Step; alter: Alter; quality: ChordQuality; correct: boolean };

const ALTER_OPTIONS: { value: AlterKey; label: string }[] = [
  { value: '0', label: '♮' },
  { value: '1', label: '♯ -is' },
  { value: '-1', label: '♭ -es' },
];

export function ChordModule() {
  const { data, update } = useStore();
  const progress = data.progress.chords;
  const rec = recommendedLevel(progress, CHORD_LEVELS.length);
  const [level, setLevel] = useState(rec);
  const [chord, setChord] = useState<Chord | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  const [alter, setAlter] = useState<AlterKey>('0');
  const [given, setGiven] = useState<Given | null>(null);
  const [round, setRound] = useState(emptyRound);
  const [summary, setSummary] = useState(false);
  const [names, setNames] = useState(false);
  const timers = useRef<number[]>([]);
  const lvl = CHORD_LEVELS.find((l) => l.level === level)!;
  const s = data.settings;

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /** All sounding pitches, lowest first (bass + treble on the grand staff). */
  function sounding(c: Chord) {
    if (!lvl.grandStaff) return voiceChord(c);
    const g = voiceGrandStaff(c);
    return [...g.bass, ...g.treble];
  }

  function play(c: Chord, broken = false) {
    const freqs = sounding(c).map(frequency);
    if (!broken) {
      playNotes(freqs, undefined, 1.6);
      return;
    }
    freqs.forEach((f, i) =>
      timers.current.push(window.setTimeout(() => playNotes([f], undefined, 0.9), i * 380)),
    );
  }

  function nextChord(levelNum = level, prev?: Chord | null) {
    const l = CHORD_LEVELS.find((x) => x.level === levelNum)!;
    const weights: Record<string, number> = {};
    for (const [k, v] of Object.entries(data.srs)) if (k.startsWith('chord:')) weights[k] = v.w;
    const c = pickChord(l, weights, prev ?? undefined);
    setChord(c);
    setGiven(null);
    setStep(null);
    setAlter('0');
    if (s.playSound || l.hidden) timers.current.push(window.setTimeout(() => play(c), 200));
  }

  async function start() {
    await ensureAudio();
    await waitForPiano();
    nextChord();
  }

  function changeLevel(n: number) {
    timers.current.forEach(clearTimeout);
    setLevel(n);
    setRound(emptyRound());
    setSummary(false);
    if (chord) nextChord(n);
  }

  function newRound() {
    setRound(emptyRound());
    setSummary(false);
    nextChord(level, chord);
  }

  function advance() {
    if (!chord || !given) return;
    if (roundStats(round).done) setSummary(true);
    else nextChord(level, chord);
  }

  /** Choosing the quality completes the answer (the root must be picked first). */
  function answer(quality: ChordQuality) {
    if (!chord || given || summary || !step) return;
    const root = { step, alter: Number(alter) as Alter };
    const correct = isCorrect(chord, { root, quality }, lvl.hidden);
    setGiven({ ...root, quality, correct });
    const nextRound = addAnswer(round, correct);
    setRound(nextRound);
    const { done, quality: q } = roundStats(nextRound);
    update((d) => {
      const outcome = names ? 'helped' : correct ? 'correct' : 'wrong';
      const next = {
        ...d,
        srs: applyOutcome(d.srs, chordSrsKey(chord.quality), outcome, Date.now()),
      };
      if (done) {
        const mod = { ...(d.progress.chords ?? {}) };
        mod[level] = recordAttempt(mod[level], q);
        next.progress = { ...d.progress, chords: mod };
      }
      return next;
    });
    if (lvl.hidden) play(chord);
  }

  useGuardedKeydown((e) => {
    if (!chord || summary) return;
    if (given) {
      if (e.key === 'Enter' || e.key === 'ArrowRight') {
        advance();
        return true;
      }
      return;
    }
    if (e.key.toLowerCase() === 'r') {
      play(chord);
      return true;
    }
    const st = keyToStep(e.key, s.englishNoteNames);
    if (st) {
      setStep(st);
      return true;
    }
    if (e.key === '#' || e.key === '+') {
      setAlter('1');
      return true;
    }
    if (e.key === '-') {
      setAlter('-1');
      return true;
    }
    if (e.key === '=' || e.key === '0') {
      setAlter('0');
      return true;
    }
    const n = Number(e.key);
    if (n >= 1 && n <= lvl.qualities.length) {
      answer(lvl.qualities[n - 1]!);
      return true;
    }
  }, !!chord);

  const stats = roundStats(round);
  const voicing = chord ? sounding(chord) : [];
  const grand = chord && lvl.grandStaff ? voiceGrandStaff(chord) : null;
  const revealed = !lvl.hidden || given !== null;
  const toneList = voicing.map((p) => formatGerman(p)).join('–');
  const picked = step ? formatGerman({ step, alter: Number(alter) as Alter, octave: 4 }) : null;
  const letter = (st: Step) => formatGerman({ step: st, alter: 0, octave: 4 });

  return (
    <div className="page">
      <PageHeader
        title="Akkorde"
        subtitle="Dreiklänge und Septakkorde erkennen, auch in Umkehrungen."
        tint="chords"
        icon={ChordIcon}
      />
      <LevelPicker levels={CHORD_LEVELS} value={level} onChange={changeLevel} recommended={rec} />
      <div className="exercise-layout">
        <ConceptCard
          level={level}
          title={lvl.title}
          concept={lvl.concept}
          mnemonic={lvl.mnemonic}
        />
        <section className="stage" aria-label="Übung">
          {!chord ? (
            <div className="start-box">
              <p>
                Ein Akkord erscheint. Wähle zuerst den Grundton, dann die Akkordart. Eine Runde hat
                10 Aufgaben.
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
              onAgain={newRound}
              onNextLevel={level < CHORD_LEVELS.length ? () => changeLevel(level + 1) : undefined}
            />
          ) : (
            <>
              <RoundDots results={round.results} length={ROUND_LENGTH} />
              <div className="note-stage">
                {revealed ? (
                  grand ? (
                    <ScoreView
                      spec={{
                        staves: 'grand',
                        measures: [
                          {
                            treble: [{ kind: 'note', pitches: grand.treble, duration: 1920 }],
                            bass: [{ kind: 'note', pitches: grand.bass, duration: 1920 }],
                          },
                        ],
                      }}
                      ariaLabel="Akkord im grossen System"
                      maxWidth={240}
                    />
                  ) : (
                    <NotesView
                      clef="treble"
                      columns={[voicing]}
                      ariaLabel="Akkord im Violinschlüssel"
                      maxWidth={240}
                    />
                  )
                ) : (
                  <div className="hidden-notes">
                    <span aria-hidden="true">?</span>
                    <p className="muted">Noten verdeckt, hör genau hin.</p>
                  </div>
                )}
                {names && revealed && !given && <p className="help-letter">{toneList}</p>}
              </div>
              <div className="feedback-line" aria-live="assertive">
                {given &&
                  (given.correct ? (
                    <span className="ok-text">
                      <CheckIcon /> {chordName(chord)},{' '}
                      {inversionName(chord.quality, chord.inversion)}: {toneList}
                    </span>
                  ) : (
                    <span className="bad-text">
                      <CrossIcon /> Richtig: {chordName(chord)},{' '}
                      {inversionName(chord.quality, chord.inversion)}: {toneList}. Deine Antwort:{' '}
                      {chordName({ root: given, quality: given.quality })}
                    </span>
                  ))}
              </div>

              <div className="chord-answer">
                <p className="answer-label" id="root-label">
                  1. Grundton{picked && <strong> {picked}</strong>}
                </p>
                <div className="answer-grid seven" role="group" aria-labelledby="root-label">
                  {STEPS.map((st) => {
                    const isRight = given && st === chord.root.step;
                    const isWrong = given && !given.correct && st === given.step && !isRight;
                    return (
                      <button
                        key={st}
                        type="button"
                        aria-pressed={step === st}
                        className={`answer${step === st && !given ? ' is-selected' : ''}${isRight ? ' is-correct' : ''}${isWrong ? ' is-wrong' : ''}`}
                        onClick={() => !given && setStep(st)}
                      >
                        {letter(st)}
                      </button>
                    );
                  })}
                </div>
                <Segmented
                  label="Vorzeichen des Grundtons"
                  value={alter}
                  options={ALTER_OPTIONS}
                  onChange={(v) => !given && setAlter(v)}
                />
                <p className="answer-label" id="quality-label">
                  2. Akkordart
                </p>
                <div className="answer-grid quality" role="group" aria-labelledby="quality-label">
                  {lvl.qualities.map((q, i) => {
                    const isRight = given && q === chord.quality;
                    const isWrong = given && !given.correct && q === given.quality && !isRight;
                    return (
                      <button
                        key={q}
                        type="button"
                        className={`answer${isRight ? ' is-correct' : ''}${isWrong ? ' is-wrong' : ''}`}
                        onClick={() => answer(q)}
                        disabled={!step && !given}
                        aria-keyshortcuts={`${i + 1}`}
                      >
                        {QUALITY_LABELS[q]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="row">
                <button type="button" className="btn" onClick={() => play(chord)}>
                  <SpeakerIcon /> Anhören
                </button>
                <button type="button" className="btn" onClick={() => play(chord, true)}>
                  Gebrochen
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!given}
                  onClick={advance}
                >
                  Weiter
                </button>
              </div>
            </>
          )}
          <div className="stats">
            <Stat tone={stats.right ? 'good' : undefined} label="Richtig" value={stats.right} />
            <Stat tone={stats.wrong ? 'bad' : undefined} label="Falsch" value={stats.wrong} />
            <Stat
              label="Quote"
              value={stats.answered ? `${Math.round((stats.right / stats.answered) * 100)} %` : '–'}
            />
          </div>
        </section>
        <aside className="options" aria-label="Optionen">
          <Toggle
            label="Hilfe: Tonnamen zeigen"
            hint="Antworten mit Hilfe zählen nicht für die Wiederholung."
            checked={names}
            onChange={setNames}
          />
          <p className="muted small">
            Tasten: Buchstabe für den Grundton, # oder - für das Vorzeichen, 1–
            {lvl.qualities.length} für die Akkordart, R anhören, Enter weiter.
          </p>
        </aside>
      </div>
    </div>
  );
}
