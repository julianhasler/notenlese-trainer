import { addAnswer, emptyRound, roundStats, type Round } from '../../core/progress/round';
import { isCorrect, type GivenAnswer, type Question } from '../../core/theory/quiz';

export type QuizPhase = 'idle' | 'showing' | 'hidden-for-answer' | 'answered' | 'summary';
export type QuizState = {
  phase: QuizPhase;
  question: Question | null;
  given: GivenAnswer | null;
  correct: boolean | null;
  round: Round;
};
export type QuizAction =
  | { type: 'start'; question: Question }
  | { type: 'flashElapsed' }
  | { type: 'answer'; given: GivenAnswer }
  | { type: 'next'; question: Question }
  | { type: 'newRound' };

export const initialQuizState: QuizState = {
  phase: 'idle',
  question: null,
  given: null,
  correct: null,
  round: emptyRound(),
};

const ask = (round: Round, question: Question): QuizState => ({
  phase: 'showing',
  question,
  given: null,
  correct: null,
  round,
});

/** Answers count only on a shown question or after a flash has been hidden. */
export const canAnswer = (s: QuizState): boolean =>
  s.phase === 'hidden-for-answer' || (s.phase === 'showing' && s.question?.display !== 'flash');

/** `start` begins a fresh round; `next` moves on, or to the summary once the round is full. */
export function quizReducer(s: QuizState, a: QuizAction): QuizState {
  switch (a.type) {
    case 'start':
      return ask(emptyRound(), a.question);
    case 'flashElapsed':
      return s.phase === 'showing' && s.question?.display === 'flash'
        ? { ...s, phase: 'hidden-for-answer' }
        : s;
    case 'answer': {
      const q = s.question;
      if (!q || !canAnswer(s)) return s;
      const correct = isCorrect(q, a.given);
      return {
        ...s,
        phase: 'answered',
        given: a.given,
        correct,
        round: addAnswer(s.round, correct),
      };
    }
    case 'next':
      if (s.phase !== 'answered') return s;
      return roundStats(s.round).done ? { ...s, phase: 'summary' } : ask(s.round, a.question);
    case 'newRound':
      return initialQuizState;
  }
}
