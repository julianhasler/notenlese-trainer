import { describe, expect, it } from 'vitest';
import { ROUND_LENGTH, addAnswer, emptyRound, roundStats, roundVerdict } from './round';

function play(pattern: boolean[]) {
  return pattern.reduce((r, c, i) => addAnswer(r, c, 1000 + i * 100), emptyRound());
}

describe('quiz rounds', () => {
  it('ends after ROUND_LENGTH answers', () => {
    const r = play(Array(ROUND_LENGTH - 1).fill(true));
    expect(roundStats(r).done).toBe(false);
    expect(roundStats(addAnswer(r, false)).done).toBe(true);
  });

  it('counts right, wrong and average time', () => {
    const s = roundStats(play([true, false, true]));
    expect(s).toMatchObject({ right: 2, wrong: 1, answered: 3 });
    expect(s.avgMs).toBe(1100);
    expect(roundStats(emptyRound()).avgMs).toBeNull();
  });

  it('answers without a time keep the average of timed ones', () => {
    const r = addAnswer(addAnswer(emptyRound(), true, 2000), true);
    expect(roundStats(r).avgMs).toBe(2000);
  });

  it('grades the round at 80 % and 50 %', () => {
    const of = (n: number) => play([...Array(n).fill(true), ...Array(10 - n).fill(false)]);
    expect(roundVerdict(of(8))).toBe('mastered');
    expect(roundVerdict(of(7))).toBe('good');
    expect(roundVerdict(of(5))).toBe('good');
    expect(roundVerdict(of(4))).toBe('practice');
  });
});
