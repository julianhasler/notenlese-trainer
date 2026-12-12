import { describe, expect, it } from 'vitest';
import type { Question } from '../../core/theory/quiz';
import { initialQuizState, quizReducer, type QuizState } from './quizState';

const choice = (display: Question['display'] = 'show'): Question => ({
  srsKey: 'test',
  prompt: '?',
  display,
  flashMs: display === 'flash' ? 3000 : undefined,
  answer: {
    kind: 'choice',
    options: [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
    ],
    correct: 'a',
  },
  solution: 'A.',
});

describe('quizReducer', () => {
  it('ignores answers on a flash question until it is hidden', () => {
    let s = quizReducer(initialQuizState, { type: 'start', question: choice('flash') });
    expect(s.phase).toBe('showing');
    s = quizReducer(s, { type: 'answer', given: { kind: 'choice', id: 'a' } });
    expect(s.phase).toBe('showing');
    expect(s.round.results).toEqual([]);
    s = quizReducer(s, { type: 'flashElapsed' });
    expect(s.phase).toBe('hidden-for-answer');
    s = quizReducer(s, { type: 'answer', given: { kind: 'choice', id: 'a' } });
    expect(s.phase).toBe('answered');
    expect(s.correct).toBe(true);
  });

  it('flashElapsed does nothing for a shown question', () => {
    const s = quizReducer(initialQuizState, { type: 'start', question: choice() });
    expect(quizReducer(s, { type: 'flashElapsed' })).toBe(s);
  });

  it('answer then next advances to a new question', () => {
    const q2 = choice();
    let s = quizReducer(initialQuizState, { type: 'start', question: choice() });
    s = quizReducer(s, { type: 'answer', given: { kind: 'choice', id: 'b' } });
    expect(s).toMatchObject({ phase: 'answered', correct: false });
    expect(quizReducer(s, { type: 'answer', given: { kind: 'choice', id: 'a' } })).toBe(s);
    s = quizReducer(s, { type: 'next', question: q2 });
    expect(s).toMatchObject({ phase: 'showing', question: q2, given: null, correct: null });
    expect(s.round.results).toEqual([false]);
  });

  it('becomes summary after 10 answers', () => {
    let s: QuizState = quizReducer(initialQuizState, { type: 'start', question: choice() });
    for (let i = 0; i < 10; i++) {
      s = quizReducer(s, { type: 'answer', given: { kind: 'choice', id: 'a' } });
      s = quizReducer(s, { type: 'next', question: choice() });
    }
    expect(s.phase).toBe('summary');
    expect(s.round.results).toHaveLength(10);
    // the question passed with the final `next` is discarded, so the caller may pass the current one
    expect(s.question).not.toBeNull();
  });

  it('newRound resets counts', () => {
    let s = quizReducer(initialQuizState, { type: 'start', question: choice() });
    s = quizReducer(s, { type: 'answer', given: { kind: 'choice', id: 'a' } });
    s = quizReducer(s, { type: 'newRound' });
    expect(s).toEqual(initialQuizState);
  });
});
