import type { Exercise } from '../model/types';
import { cellById } from './cells';
import type { TargetOnset } from './onsets';
import type { NoteGrade } from './scoring';

/** Cell id for every event of every measure (needs exercise.cellIds). */
export function eventCellIds(ex: Exercise): string[][] {
  if (!ex.cellIds) return ex.measures.map((m) => m.events.map(() => ''));
  return ex.cellIds.map((row) => row.flatMap((id) => cellById(id).events.map(() => id)));
}

/**
 * Per cell occurrence: was it played well? A cell counts as wrong if any of its notes
 * was missed or only "ok" (SPEC §7). Returns cell id -> list of outcomes.
 */
export function cellOutcomes(
  ex: Exercise,
  onsets: readonly TargetOnset[],
  grades: readonly NoteGrade[],
): Map<string, boolean[]> {
  const ids = eventCellIds(ex);
  // group onsets by (measure, cell occurrence)
  const occ = new Map<string, { id: string; ok: boolean }>();
  onsets.forEach((o, i) => {
    const row = ex.cellIds?.[o.measure];
    if (!row) return;
    // find occurrence index of the cell containing this event
    let ev = 0;
    let occIndex = -1;
    for (let c = 0; c < row.length; c++) {
      const len = cellById(row[c] as string).events.length;
      if (o.eventIndex < ev + len) {
        occIndex = c;
        break;
      }
      ev += len;
    }
    const id = ids[o.measure]?.[o.eventIndex];
    if (!id || occIndex < 0) return;
    const key = `${o.measure}:${occIndex}`;
    const prev = occ.get(key) ?? { id, ok: true };
    prev.ok = prev.ok && grades[i] === 'exact';
    occ.set(key, prev);
  });
  const out = new Map<string, boolean[]>();
  for (const { id, ok } of occ.values()) {
    out.set(id, [...(out.get(id) ?? []), ok]);
  }
  return out;
}
