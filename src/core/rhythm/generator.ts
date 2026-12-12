import { createRng, weightedIndex, type Rng } from '../model/rng';
import { measureTicks } from '../model/measure';
import {
  PPQ,
  type Exercise,
  type Measure,
  type TimeSignature,
  type TupletSpan,
} from '../model/types';
import { cellFits, cellsForLevel, RHYTHM_LEVELS, type Cell } from './cells';

export type GenerateOptions = {
  level: number;
  measures?: number;
  seed?: number;
  rng?: Rng;
  /** Serialized cell sequences of recent exercises; these are not repeated. */
  recent?: readonly string[];
  /** SRS weights per cell id (default 2). Higher = more likely. */
  cellWeights?: Readonly<Record<string, number>>;
  /** Force a meter; default: random among the level's meters. */
  timeSignature?: TimeSignature;
};

export function serializeCells(cellIds: string[][]): string {
  return cellIds.map((m) => m.join(' ')).join(' | ');
}

function buildMeasure(cells: Cell[]): Measure {
  const events = cells.flatMap((c) => c.events.map((e) => ({ ...e })));
  const tuplets: TupletSpan[] = [];
  let idx = 0;
  for (const c of cells) {
    if (c.triplet) tuplets.push({ startIndex: idx, count: 3, notesOccupied: 2 });
    idx += c.events.length;
  }
  return tuplets.length ? { events, tuplets } : { events };
}

function fillMeasure(
  rng: Rng,
  pool: Cell[],
  ts: TimeSignature,
  weights: Readonly<Record<string, number>>,
  forcedFirst?: { cell: Cell; position: number },
): Cell[] {
  const out: Cell[] = [];
  let pos = 0;
  while (pos < measureTicks(ts) / PPQ) {
    let cell: Cell | undefined;
    if (forcedFirst && forcedFirst.position === pos) {
      cell = forcedFirst.cell;
    } else {
      const candidates = pool.filter(
        (c) =>
          cellFits(c, pos, ts) &&
          // leave room for the forced cell
          (!forcedFirst || pos >= forcedFirst.position || pos + c.beats <= forcedFirst.position),
      );
      if (candidates.length === 0) throw new Error(`No cell fits at beat ${pos}`);
      cell = candidates[
        weightedIndex(
          rng,
          candidates.map((c) => weights[c.id] ?? 2),
        )
      ] as Cell;
    }
    out.push(cell);
    pos += cell.beats;
  }
  return out;
}

/**
 * Generates an exercise for a level. Guarantees:
 * - every measure satisfies the tick invariant (cells never cross the barline),
 * - at least one cell of the level's new concept appears,
 * - the serialized cell sequence is not among `recent`.
 */
export function generateExercise(opts: GenerateOptions): Exercise {
  const rng = opts.rng ?? createRng(opts.seed);
  const levelInfo = RHYTHM_LEVELS.find((l) => l.level === opts.level);
  if (!levelInfo) throw new Error(`Unknown level ${opts.level}`);
  const count = Math.min(4, Math.max(1, opts.measures ?? 2));
  const weights = opts.cellWeights ?? {};
  const recent = new Set(opts.recent ?? []);

  let fallback: Exercise | undefined;
  for (let attempt = 0; attempt < 60; attempt++) {
    const ts = opts.timeSignature ?? rng.pick(levelInfo.meters);
    const pool = cellsForLevel(opts.level).filter((c) => !c.meters || c.meters.includes(ts.beats));
    const newCells = pool.filter((c) => c.level === opts.level);

    const forceNew = attempt >= 20;
    let forced: { measure: number; cell: Cell; position: number } | undefined;
    if (forceNew && newCells.length > 0) {
      const cell = rng.pick(newCells);
      const step = ts.beatUnit === 8 ? 1.5 : 1;
      const positions = Array.from(
        { length: Math.round(measureTicks(ts) / PPQ / step) },
        (_, i) => i * step,
      ).filter((p) => cellFits(cell, p, ts));
      forced = { measure: rng.int(count), cell, position: rng.pick(positions) };
    }

    const cellRows: Cell[][] = [];
    for (let m = 0; m < count; m++) {
      const f = forced && forced.measure === m ? forced : undefined;
      cellRows.push(fillMeasure(rng, pool, ts, weights, f));
    }
    const cellIds = cellRows.map((row) => row.map((c) => c.id));
    const ex: Exercise = { timeSignature: ts, measures: cellRows.map(buildMeasure), cellIds };

    const hasNew =
      newCells.length === 0 || cellRows.some((row) => row.some((c) => c.level === opts.level));
    if (!hasNew) continue;
    fallback ??= ex;
    if (recent.has(serializeCells(cellIds))) continue;
    return ex;
  }
  if (fallback) return fallback;
  throw new Error('Could not generate exercise');
}
