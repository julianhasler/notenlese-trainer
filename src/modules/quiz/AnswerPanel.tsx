import type { GivenAnswer, NoteRef, Question, QuizOption } from '../../core/theory/quiz';
import { useT } from '../../app/i18n';

type Props = {
  question: Question;
  given: GivenAnswer | null;
  /** Answers are accepted (not during a flash, not after answering). */
  open: boolean;
  picked: string[];
  selected: NoteRef | null;
  onChoose: (id: string) => void;
  onToggle: (id: string) => void;
  onCheck: () => void;
};

const short = (options: QuizOption[]) =>
  options.length === 7 && options.every((o) => o.label.length <= 3);

function Buttons({
  options,
  isRight,
  isWrong,
  isPressed,
  disabled,
  onClick,
  label,
}: {
  options: QuizOption[];
  isRight: (id: string) => boolean;
  isWrong: (id: string) => boolean;
  isPressed?: (id: string) => boolean;
  disabled?: boolean;
  onClick: (id: string) => void;
  label: string;
}) {
  return (
    <div
      className={`answer-grid ${short(options) ? 'seven' : 'quality'}`}
      role="group"
      aria-label={label}
    >
      {options.map((o, i) => {
        const pressed = isPressed?.(o.id);
        return (
          <button
            key={o.id}
            type="button"
            className={`answer${pressed ? ' is-selected' : ''}${isRight(o.id) ? ' is-correct' : ''}${isWrong(o.id) ? ' is-wrong' : ''}`}
            aria-pressed={isPressed ? pressed : undefined}
            aria-keyshortcuts={i < 9 ? `${i + 1}` : undefined}
            disabled={disabled}
            onClick={() => onClick(o.id)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function AnswerPanel({
  question,
  given,
  open,
  picked,
  selected,
  onChoose,
  onToggle,
  onCheck,
}: Props) {
  const t = useT();
  const a = question.answer;
  const done = given !== null;
  if (a.kind === 'choice') {
    const id = given?.kind === 'choice' ? given.id : null;
    return (
      <Buttons
        label={t.common.answers}
        options={a.options}
        isRight={(o) => done && o === a.correct}
        isWrong={(o) => done && o === id && o !== a.correct}
        onClick={onChoose}
      />
    );
  }
  if (a.kind === 'multi') {
    const ids = given?.kind === 'multi' ? given.ids : picked;
    return (
      <div className="quiz-multi">
        <Buttons
          label={t.quiz.multi}
          options={a.options}
          isRight={(o) => done && a.correct.includes(o)}
          isWrong={(o) => done && ids.includes(o) && !a.correct.includes(o)}
          isPressed={(o) => !done && ids.includes(o)}
          onClick={onToggle}
        />
        <button
          type="button"
          className="btn btn-primary"
          disabled={!open || !picked.length}
          onClick={onCheck}
        >
          {t.quiz.check}
        </button>
      </div>
    );
  }
  if (!a.followUp) return null;
  const f = a.followUp;
  const id = given?.kind === 'note' ? given.followUp : undefined;
  return (
    <>
      <p className="answer-label">
        {selected || done ? t.quiz.whichType : t.quiz.clickNoteFirst}
      </p>
      <Buttons
        label={t.quiz.toneType}
        options={f.options}
        isRight={(o) => done && o === f.correct}
        isWrong={(o) => done && o === id && o !== f.correct}
        disabled={!done && !selected}
        onClick={onChoose}
      />
    </>
  );
}
