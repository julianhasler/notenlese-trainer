import { describe, expect, it } from 'vitest';
import { checkMeasureInvariant, measureTicks } from '../model/measure';
import { createRng } from '../model/rng';
import { CELLS, RHYTHM_LEVELS, cellById, newCellsForLevel } from './cells';
import { generateExercise, serializeCells } from './generator';
import { hitWindow, matchTaps } from './matching';
import { targetOnsets } from './onsets';
import { overallQuality, scoreTaps, tendencyText } from './scoring';
import { cellOutcomes } from './cellResults';
import { scoreOnsets } from './musicxml';

describe('cells', () => {
  it('each cell sums to its beats in ticks', () => {
    for (const c of CELLS) {
      expect(c.events.reduce((s, e) => s + e.duration, 0)).toBe(c.beats * 480);
    }
  });
  it('every level introduces at least one cell', () => {
    for (const l of RHYTHM_LEVELS) expect(newCellsForLevel(l.level).length).toBeGreaterThan(0);
  });
  it('level 5 contains no sixteenths (didactic order, SPEC §10.5)', () => {
    const pool = CELLS.filter((c) => c.level <= 5);
    expect(pool.some((c) => c.events.some((e) => e.duration < 240))).toBe(false);
  });
});

describe('generator', () => {
  it('is deterministic for a seed', () => {
    const a = generateExercise({ level: 6, seed: 7 });
    const b = generateExercise({ level: 6, seed: 7 });
    expect(a).toEqual(b);
  });

  it('respects measure count', () => {
    expect(generateExercise({ level: 3, measures: 4, seed: 1 }).measures).toHaveLength(4);
    expect(generateExercise({ level: 3, measures: 1, seed: 1 }).measures).toHaveLength(1);
  });

  it('avoids recent exercises', () => {
    const recent: string[] = [];
    for (let i = 0; i < 5; i++) {
      const ex = generateExercise({ level: 3, seed: 100 + i, recent });
      const key = serializeCells(ex.cellIds!);
      expect(recent).not.toContain(key);
      recent.push(key);
    }
  });

  for (const lvl of RHYTHM_LEVELS) {
    it(`property: 1000 exercises of level ${lvl.level} keep the invariant and contain the new concept`, () => {
      const rng = createRng(lvl.level * 1000);
      for (let i = 0; i < 1000; i++) {
        const ex = generateExercise({ level: lvl.level, measures: 1 + (i % 4), rng });
        expect(checkMeasureInvariant(ex)).toBe(true);
        const ids = ex.cellIds!.flat();
        expect(ids.some((id) => cellById(id).level === lvl.level)).toBe(true);
        expect(ids.every((id) => cellById(id).level <= lvl.level)).toBe(true);
        // tuplets point to triplet eighths
        for (const m of ex.measures) {
          for (const t of m.tuplets ?? []) {
            expect(
              m.events.slice(t.startIndex, t.startIndex + 3).every((e) => e.duration === 160),
            ).toBe(true);
          }
        }
      }
    });
  }

  it('level 8 produces 3/4 and 4/4', () => {
    const rng = createRng(3);
    const meters = new Set<number>();
    for (let i = 0; i < 50; i++)
      meters.add(generateExercise({ level: 8, rng }).timeSignature.beats);
    expect(meters).toEqual(new Set([3, 4]));
    const ex = generateExercise({ level: 8, rng, timeSignature: { beats: 3, beatUnit: 4 } });
    expect(
      ex.measures.every(
        (m) => m.events.reduce((s, e) => s + e.duration, 0) === measureTicks(ex.timeSignature),
      ),
    ).toBe(true);
  });
});

describe('levels 9-11', () => {
  it('level 9 is 6/8 only and fills 1440 ticks', () => {
    const rng = createRng(9);
    for (let i = 0; i < 100; i++) {
      const ex = generateExercise({ level: 9, rng });
      expect(ex.timeSignature).toEqual({ beats: 6, beatUnit: 8 });
      expect(measureTicks(ex.timeSignature)).toBe(1440);
    }
  });
  it('level 10 contains ties across a beat', () => {
    const rng = createRng(10);
    let tied = 0;
    for (let i = 0; i < 200; i++) {
      const ex = generateExercise({ level: 10, rng });
      tied += ex.measures
        .flatMap((m) => m.events)
        .filter((e) => e.kind === 'note' && e.tiedFromPrevious).length;
    }
    expect(tied).toBeGreaterThan(0);
  });
  it('level 11 mixes 4/4, 3/4 and 6/8', () => {
    const rng = createRng(11);
    const meters = new Set<number>();
    for (let i = 0; i < 100; i++)
      meters.add(generateExercise({ level: 11, rng }).timeSignature.beats);
    expect(meters).toEqual(new Set([3, 4, 6]));
  });
  it('titles', () => {
    expect(RHYTHM_LEVELS.slice(8).map((l) => l.title.de)).toEqual([
      '6/8-Takt',
      'Überbindungen',
      'Alles gemischt',
    ]);
  });
});

describe('target onsets', () => {
  it('skips rests and tied notes', () => {
    const ex = {
      timeSignature: { beats: 4, beatUnit: 4 as const },
      measures: [
        {
          events: [
            { kind: 'note' as const, duration: 480 },
            { kind: 'rest' as const, duration: 480 },
            { kind: 'note' as const, duration: 480 },
            { kind: 'note' as const, duration: 480, tiedFromPrevious: true },
          ],
        },
      ],
    };
    const on = targetOnsets(ex, 120, 10);
    expect(on.map((o) => o.time)).toEqual([10, 11]);
  });
});

describe('hit window', () => {
  it('uses the formula', () => {
    expect(hitWindow([0, 0.5, 1], 0.5)).toBeCloseTo(0.125);
    expect(hitWindow([0, 0.1], 0.5)).toBeCloseTo(0.05);
    expect(hitWindow([0, 0.05], 0.5)).toBeCloseTo(0.04);
  });
});

describe('matching (monotone DP)', () => {
  const onsets = [0, 0.5, 1, 1.5];
  const w = 0.125;

  it('perfect taps', () => {
    const r = matchTaps(onsets, onsets, w);
    expect(r.matches).toHaveLength(4);
    expect(r.unmatchedTaps).toEqual([]);
  });

  it('all slightly early', () => {
    const r = matchTaps(
      onsets,
      onsets.map((t) => t - 0.03),
      w,
    );
    expect(r.matches).toHaveLength(4);
    expect(r.matches.every((m) => Math.abs(m.deviation + 0.03) < 1e-9)).toBe(true);
  });

  it('extra taps become wrong taps', () => {
    const r = matchTaps(onsets, [0, 0.25, 0.5, 1, 1.2, 1.5], w);
    expect(r.matches).toHaveLength(4);
    expect(r.unmatchedTaps).toEqual([1, 4]);
  });

  it('missing taps become missed onsets', () => {
    const r = matchTaps(onsets, [0, 1.02], w);
    expect(r.missedOnsets).toEqual([1, 3]);
  });

  it('prefers the smaller total deviation on equal hits', () => {
    const r = matchTaps([0, 0.25], [0.15, 0.2], 0.2);
    // greedy-nearest would match tap 0.15 → 0.25 and then tap 0.2 → 0 (crossed)
    expect(r.matches.map((m) => [m.onsetIndex, m.tapIndex])).toEqual([
      [0, 0],
      [1, 1],
    ]);
  });

  it('solves the crossing case that greedy gets wrong (more hits)', () => {
    // greedy: tap 0.16 → nearest onset 0.3, then tap 0.42 has no free onset → 1 hit.
    const r = matchTaps([0, 0.3], [0.16, 0.42], 0.2);
    expect(r.matches).toHaveLength(2);
    expect(r.matches.map((m) => m.onsetIndex)).toEqual([0, 1]);
  });

  it('assignment is always monotone', () => {
    const rng = createRng(9);
    for (let k = 0; k < 200; k++) {
      const on = Array.from({ length: 8 }, (_, i) => i * 0.25);
      const taps = Array.from({ length: 1 + rng.int(12) }, () => rng.next() * 2).sort(
        (a, b) => a - b,
      );
      const r = matchTaps(on, taps, 0.1);
      for (let i = 1; i < r.matches.length; i++) {
        expect(r.matches[i]!.onsetIndex).toBeGreaterThan(r.matches[i - 1]!.onsetIndex);
        expect(r.matches[i]!.tapIndex).toBeGreaterThan(r.matches[i - 1]!.tapIndex);
      }
      for (const m of r.matches) expect(Math.abs(m.deviation)).toBeLessThanOrEqual(0.1 + 1e-9);
    }
  });
});

describe('scoring', () => {
  it('computes stats and grades', () => {
    const onsets = [0, 0.5, 1, 1.5];
    const s = scoreTaps(onsets, [-0.02, 0.46, 1.09, 1.25], 0.5);
    expect(s.window).toBeCloseTo(0.125);
    expect(s.hits).toBe(3);
    expect(s.wrongTaps).toBe(1);
    expect(s.grades).toEqual(['exact', 'exact', 'ok', 'missed']);
    expect(s.meanAbsMs).toBeCloseTo((20 + 40 + 90) / 3, 6);
    expect(s.meanSignedMs).toBeCloseTo((-20 - 40 + 90) / 3, 6);
    expect(s.accuracy).toBeCloseTo(0.75);
    expect(overallQuality(s)).toBeGreaterThan(0);
  });
  it('tendency text', () => {
    expect(tendencyText(-28.4)).toBe('Du bist im Schnitt 28 ms zu früh.');
    expect(tendencyText(31)).toBe('Du bist im Schnitt 31 ms zu spät.');
    expect(tendencyText(null)).toMatch(/Keine Treffer/);
  });
});

describe('cell outcomes', () => {
  it('marks a cell wrong when one of its notes is only ok', () => {
    const ex = generateExercise({
      level: 3,
      measures: 1,
      seed: 5,
      timeSignature: { beats: 4, beatUnit: 4 },
    });
    const on = targetOnsets(ex, 60);
    const grades = on.map((_, i): 'ok' | 'exact' => (i === 0 ? 'ok' : 'exact'));
    const out = cellOutcomes(ex, on, grades);
    const firstId = ex.cellIds![0]![0]!;
    expect(out.get(firstId)![0]).toBe(false);
  });
});

describe('musicxml onsets', () => {
  it('skips rests and tie continuations, merges chords, shifts range', () => {
    const e = (
      w: number,
      m: number,
      extra: Partial<{ isRest: boolean; tied: boolean; freqs: number[] }> = {},
    ) => ({
      wholeNotes: w,
      measure: m,
      isRest: extra.isRest ?? false,
      tiedFromPrevious: extra.tied ?? false,
      freqs: extra.freqs ?? [262],
      lengthWholeNotes: 0.25,
    });
    const entries = [
      e(0, 0),
      e(0.25, 0, { isRest: true }),
      e(0.5, 0),
      e(0.5, 0, { freqs: [330] }),
      e(0.75, 0, { tied: true }),
      e(1, 1, { isRest: true }),
      e(1.25, 1),
    ];
    const all = scoreOnsets(entries);
    expect(all.map((o) => o.tick)).toEqual([0, 960, 2400]);
    expect(all[1]!.freqs).toEqual([262, 330]);
    expect(all[1]!.durationTicks).toBe(960);
    const m2 = scoreOnsets(entries, 1, 1);
    expect(m2.map((o) => o.tick)).toEqual([480]);
  });
});
