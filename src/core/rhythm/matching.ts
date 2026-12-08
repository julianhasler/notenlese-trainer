/**
 * Hit window in seconds: max(0.04, min(0.25 * beat, 0.5 * shortest inter-onset interval)).
 */
export function hitWindow(onsets: readonly number[], beatSec: number): number {
  let shortest = Infinity;
  for (let i = 1; i < onsets.length; i++) {
    shortest = Math.min(shortest, (onsets[i] as number) - (onsets[i - 1] as number));
  }
  return Math.max(0.04, Math.min(0.25 * beatSec, 0.5 * shortest));
}

export type Match = { onsetIndex: number; tapIndex: number; deviation: number };
export type MatchResult = {
  matches: Match[];
  /** For each onset, the tap index or -1. */
  onsetToTap: number[];
  unmatchedTaps: number[];
  missedOnsets: number[];
};

/**
 * Monotone alignment of sorted taps to sorted onsets via DP, O(n·m).
 * 1. maximize hits within the window, 2. on ties minimize the sum of |deviation|.
 * A tap is never assigned to an earlier onset than the previous tap's onset.
 */
export function matchTaps(
  onsets: readonly number[],
  taps: readonly number[],
  window: number,
): MatchResult {
  const n = onsets.length;
  const m = taps.length;
  const W = m + 1;
  const hits = new Int32Array((n + 1) * W);
  const cost = new Float64Array((n + 1) * W);
  // 0 = from (i-1, j) skip onset, 1 = from (i, j-1) skip tap, 2 = match
  const move = new Uint8Array((n + 1) * W);
  const eps = 1e-12;

  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      const k = i * W + j;
      if (i === 0 && j === 0) continue;
      let bh = -1;
      let bc = Infinity;
      let bm = 0;
      const consider = (h: number, c: number, mv: number) => {
        if (h > bh || (h === bh && c < bc - eps)) {
          bh = h;
          bc = c;
          bm = mv;
        }
      };
      if (i > 0 && j > 0) {
        const d = Math.abs((taps[j - 1] as number) - (onsets[i - 1] as number));
        if (d <= window + eps) {
          const p = (i - 1) * W + (j - 1);
          consider((hits[p] as number) + 1, (cost[p] as number) + d, 2);
        }
      }
      if (i > 0) {
        const p = (i - 1) * W + j;
        consider(hits[p] as number, cost[p] as number, 0);
      }
      if (j > 0) {
        const p = i * W + (j - 1);
        consider(hits[p] as number, cost[p] as number, 1);
      }
      hits[k] = bh;
      cost[k] = bc;
      move[k] = bm;
    }
  }

  const onsetToTap = new Array<number>(n).fill(-1);
  const tapUsed = new Array<boolean>(m).fill(false);
  const matches: Match[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const mv = move[i * W + j];
    if (i > 0 && j > 0 && mv === 2) {
      onsetToTap[i - 1] = j - 1;
      tapUsed[j - 1] = true;
      matches.push({
        onsetIndex: i - 1,
        tapIndex: j - 1,
        deviation: (taps[j - 1] as number) - (onsets[i - 1] as number),
      });
      i--;
      j--;
    } else if (i > 0 && (mv === 0 || j === 0)) {
      i--;
    } else {
      j--;
    }
  }
  matches.reverse();
  return {
    matches,
    onsetToTap,
    unmatchedTaps: tapUsed.flatMap((u, idx) => (u ? [] : [idx])),
    missedOnsets: onsetToTap.flatMap((t, idx) => (t === -1 ? [idx] : [])),
  };
}
