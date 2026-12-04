// Reverse-BFS distance table over the full joint state space.
// State code = sum(pos[k] * 49^k). Distances use Uint16 with 0xFFFF as
// "unreachable" (the spec's Uint8/255 would overflow on long paths).
import { CELL_COUNT } from './constants.ts';
import { DIRS, buildCellMove, decodeState, encodeState, stepPositions } from './rules.ts';
import type { Dir } from './rules.ts';

export const UNREACHABLE = 0xffff;

export type DistTable = {
  dist: Uint16Array;
  succ: Int32Array;
  states: number;
  k: number;
  goalCode: number;
};

export function computeDist(blocks: string, pads: readonly number[], k: number): DistTable {
  const states = CELL_COUNT ** k;
  const cellMove = buildCellMove(blocks);
  const goalCode = encodeState(pads);
  const succ = new Int32Array(states * 4).fill(-1);

  for (let code = 0; code < states; code++) {
    const pos = decodeState(code, k);
    // Invalid (overlapping) states keep succ -1.
    let valid = true;
    const seen = new Set<number>();
    for (const p of pos) {
      if (seen.has(p)) {
        valid = false;
        break;
      }
      seen.add(p);
    }
    if (!valid) continue;
    for (let d = 0; d < 4; d++) {
      const next = stepPositions(pos, cellMove, DIRS[d]!);
      succ[code * 4 + d] = encodeState(next);
    }
  }

  // Predecessor lists in CSR form (counting sort).
  const count = new Int32Array(states);
  for (let s = 0; s < states; s++) {
    for (let d = 0; d < 4; d++) {
      const t = succ[s * 4 + d]!;
      if (t >= 0 && t !== s) count[t]!++;
    }
  }
  const start = new Int32Array(states + 1);
  for (let i = 0; i < states; i++) start[i + 1] = start[i]! + count[i]!;
  const pred = new Int32Array(start[states]!);
  const cursor = start.slice(0, states);
  for (let s = 0; s < states; s++) {
    for (let d = 0; d < 4; d++) {
      const t = succ[s * 4 + d]!;
      if (t >= 0 && t !== s) {
        pred[cursor[t]!] = s;
        cursor[t] = cursor[t]! + 1;
      }
    }
  }

  // Reverse BFS from the goal.
  const dist = new Uint16Array(states).fill(UNREACHABLE);
  dist[goalCode] = 0;
  const queue = new Int32Array(states);
  let qh = 0;
  let qt = 0;
  queue[qt++] = goalCode;
  while (qh < qt) {
    const s = queue[qh++]!;
    const nd = dist[s]! + 1;
    for (let i = start[s]!; i < start[s + 1]!; i++) {
      const p = pred[i]!;
      if (dist[p] === UNREACHABLE) {
        dist[p] = nd;
        queue[qt++] = p;
      }
    }
  }

  return { dist, succ, states, k, goalCode };
}

export function distOf(table: DistTable, positions: readonly number[]): number {
  return table.dist[encodeState(positions)]!;
}

/**
 * Rebuild a shortest solution by walking from `start`, each step taking the
 * first direction in U,R,D,L order whose successor is one closer to the goal.
 * Returns null when the start cannot reach the goal.
 */
export function solutionFromState(
  table: DistTable,
  start: readonly number[],
): string | null {
  let code = encodeState(start);
  if (table.dist[code] === UNREACHABLE) return null;
  let out = '';
  let guard = 0;
  while (code !== table.goalCode && guard++ < 1000) {
    let moved = false;
    for (let d = 0; d < 4; d++) {
      const t = table.succ[code * 4 + d]!;
      if (t >= 0 && t !== code && table.dist[t] === table.dist[code]! - 1) {
        out += DIRS[d]!;
        code = t;
        moved = true;
        break;
      }
    }
    if (!moved) return null;
  }
  return code === table.goalCode ? out : null;
}

export function firstHintDirection(table: DistTable, positions: readonly number[]): Dir | null {
  const code = encodeState(positions);
  if (table.dist[code] === UNREACHABLE || code === table.goalCode) return null;
  for (let d = 0; d < 4; d++) {
    const t = table.succ[code * 4 + d]!;
    if (t >= 0 && t !== code && table.dist[t] === table.dist[code]! - 1) {
      return DIRS[d]!;
    }
  }
  return null;
}
