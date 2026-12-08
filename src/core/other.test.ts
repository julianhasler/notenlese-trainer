import { describe, expect, it } from 'vitest';
import { parsePitch } from './model/pitch';
import { createRng } from './model/rng';
import { computeInterval, formatInterval, intervalCode } from './interval/interval';
import { INTERVAL_LEVELS, allTasks, pickTask } from './interval/levels';
import { PITCH_LEVELS, pitchItemKey } from './pitch/pools';
import { keyToStep } from './pitch/answer';
import { applyOutcome, classifyCorrect, nextWeight, pickWeighted } from './srs/srs';
import { applyCalibration, computeCalibration, domToContextTime } from './timing/timing';
import { recordAttempt, recommendedLevel, shouldRecommendNext } from './progress/progress';

describe('intervals (SPEC §6 mandatory cases)', () => {
  it.each([
    ['C4', 'E4', 'grosse Terz'],
    ['E4', 'G4', 'kleine Terz'],
    ['F4', 'B4', 'übermässige Quarte'],
    ['B4', 'F5', 'verminderte Quinte'],
    ['E4', 'F4', 'kleine Sekunde'],
    ['C4', 'C5', 'reine Oktave'],
    ['D4', 'C5', 'kleine Septime'],
  ])('%s–%s = %s', (a, b, name) => {
    expect(formatInterval(computeInterval(parsePitch(a), parsePitch(b)))).toBe(name);
  });
  it('works with accidentals, direction and compounds', () => {
    expect(intervalCode(computeInterval(parsePitch('C4'), parsePitch('Eb4')))).toBe('m3');
    expect(intervalCode(computeInterval(parsePitch('E4'), parsePitch('C4')))).toBe('M3');
    expect(intervalCode(computeInterval(parsePitch('C4'), parsePitch('G#4')))).toBe('A5');
    expect(intervalCode(computeInterval(parsePitch('C4'), parsePitch('C4')))).toBe('P1');
    expect(computeInterval(parsePitch('C4'), parsePitch('D5'))).toEqual({
      number: 9,
      simple: 2,
      quality: 'M',
    });
  });
});

describe('interval levels', () => {
  it('level 4 has 13 answers and every task has a matching answer', () => {
    expect(INTERVAL_LEVELS[3]!.answers).toHaveLength(13);
    for (const lvl of INTERVAL_LEVELS) {
      const ids = new Set(lvl.answers.map((a) => a.id));
      const tasks = allTasks(lvl);
      expect(tasks.length).toBeGreaterThan(0);
      for (const t of tasks) expect(ids.has(t.answerId)).toBe(true);
    }
  });
  it('level 3 only uses perfect/major intervals', () => {
    for (const t of allTasks(INTERVAL_LEVELS[2]!)) expect(['P', 'M']).toContain(t.interval.quality);
  });
  it('pickTask avoids repeating the previous type', () => {
    const rng = createRng(1);
    let prev: string | undefined;
    for (let i = 0; i < 50; i++) {
      const t = pickTask(INTERVAL_LEVELS[1]!, {}, prev, rng);
      expect(t.srsKey).not.toBe(prev);
      prev = t.srsKey;
    }
  });
});

describe('pitch pools', () => {
  it('pool sizes', () => {
    expect(PITCH_LEVELS[0]!.items.map((i) => pitchItemKey(i))).toEqual([
      'pitch:treble:E4',
      'pitch:treble:G4',
      'pitch:treble:B4',
      'pitch:treble:D5',
      'pitch:treble:F5',
    ]);
    expect(PITCH_LEVELS[2]!.items).toHaveLength(9);
    expect(PITCH_LEVELS[3]!.items).toHaveLength(15);
    expect(PITCH_LEVELS[4]!.items).toHaveLength(9);
    expect(PITCH_LEVELS[5]!.items).toHaveLength(19);
    expect(PITCH_LEVELS[5]!.items.some((i) => pitchItemKey(i) === 'pitch:bass:C4')).toBe(true);
  });
  it('keyboard mapping: B inactive by default', () => {
    expect(keyToStep('h', false)).toBe('B');
    expect(keyToStep('b', false)).toBeNull();
    expect(keyToStep('b', true)).toBe('B');
    expect(keyToStep('c', false)).toBe('C');
    expect(keyToStep('x', false)).toBeNull();
    expect(keyToStep('Enter', false)).toBeNull();
  });
});

describe('srs', () => {
  it('weight rules', () => {
    expect(nextWeight(2, 'correct')).toBeCloseTo(1.2);
    expect(nextWeight(0.6, 'correct')).toBe(0.5);
    expect(nextWeight(2, 'correctSlow')).toBeCloseTo(1.8);
    expect(nextWeight(2, 'wrong')).toBeCloseTo(3.6);
    expect(nextWeight(6, 'wrong')).toBe(8);
    expect(nextWeight(2, 'helped')).toBe(2);
  });
  it('applyOutcome is pure and starts at 2', () => {
    const s0 = {};
    const s1 = applyOutcome(s0, 'a', 'wrong', 5);
    expect(s0).toEqual({});
    expect(s1.a).toEqual({ w: 3.6, lastSeen: 5 });
  });
  it('slow classification', () => {
    expect(classifyCorrect(3000, [1000, 1000, 1200])).toBe('correctSlow');
    expect(classifyCorrect(1500, [1000, 1000, 1200])).toBe('correct');
    expect(classifyCorrect(9000, [1000])).toBe('correct');
  });
  it('pickWeighted never repeats', () => {
    const rng = createRng(2);
    let prev: string | undefined;
    for (let i = 0; i < 100; i++) {
      const k = pickWeighted(['a', 'b', 'c'], { a: { w: 8, lastSeen: 0 } }, prev, rng);
      expect(k).not.toBe(prev);
      prev = k;
    }
  });
});

describe('timing', () => {
  it('converts DOM timestamps to context time', () => {
    expect(domToContextTime(1500, { contextTime: 10, performanceTime: 1000 })).toBeCloseTo(10.5);
    expect(applyCalibration(10.5, 120)).toBeCloseTo(10.38);
    expect(applyCalibration(10.5, null)).toBe(10.5);
  });
  it('calibration: median after discarding first 4 taps', () => {
    const clicks = Array.from({ length: 16 }, (_, i) => i * (60 / 90));
    const taps = clicks.map((c, i) => c + (i < 4 ? 0.2 : 0.08 + (i % 3) * 0.01));
    const r = computeCalibration(clicks, taps);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.offsetMs).toBe(90);
      expect(r.used).toBe(12);
    }
  });
  it('calibration rejects implausible offsets and too few taps', () => {
    const clicks = Array.from({ length: 16 }, (_, i) => i * 2);
    expect(
      computeCalibration(
        clicks,
        clicks.map((c) => c + 0.35),
      ).ok,
    ).toBe(false);
    expect(computeCalibration(clicks, clicks.slice(0, 6))).toEqual({
      ok: false,
      reason: 'too-few-taps',
    });
  });
});

describe('progress', () => {
  it('recommends next level after 10 attempts ≥ 80 %', () => {
    let p = undefined;
    for (let i = 0; i < 9; i++) p = recordAttempt(p, 0.9);
    expect(shouldRecommendNext(p)).toBe(false);
    p = recordAttempt(p, 0.85);
    expect(shouldRecommendNext(p)).toBe(true);
    p = recordAttempt(p, 0.5);
    expect(shouldRecommendNext(p)).toBe(false);
    expect(recordAttempt(undefined, 2).last20).toEqual([1]);
  });
  it('recommendedLevel', () => {
    const good = { attempts: 10, last20: Array(10).fill(1) };
    expect(recommendedLevel({ 1: good, 2: good }, 8)).toBe(3);
    expect(recommendedLevel(undefined, 8)).toBe(1);
  });
});
