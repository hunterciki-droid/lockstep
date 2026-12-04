// LOCKSTEP core rules — shared by client and server.
// Board 7x7, index i = row*7 + col, row 0 at top. Edge acts as a wall.
// One move: every piece tries to move one cell in the chosen direction.
// Pieces resolve front-to-back; a piece stays if its target is off-board,
// a block, or the final cell of an already-resolved piece.
import { BOARD_SIZE, CELL_COUNT } from './constants.ts';

export type Dir = 'U' | 'R' | 'D' | 'L';
export const DIRS: readonly Dir[] = ['U', 'R', 'D', 'L'];

export type PieceId = 'A' | 'B' | 'C';
export const PIECE_IDS: readonly PieceId[] = ['A', 'B', 'C'];

export type Token = {
  id: PieceId;
  start: number;
  pad: number;
};

export type Puzzle = {
  v: 1;
  dateKey: string;
  puzzleNo: number;
  dow: number;
  label: string;
  size: 7;
  /** 49 chars, '.' floor or '#' block. */
  blocks: string;
  tokens: Token[];
  par: number;
  solution: string;
};

export type PuzzlePublic = Omit<Puzzle, 'solution'>;

export function cellRow(i: number): number {
  return Math.floor(i / BOARD_SIZE);
}

export function cellCol(i: number): number {
  return i % BOARD_SIZE;
}

export function manhattan(a: number, b: number): number {
  return Math.abs(cellRow(a) - cellRow(b)) + Math.abs(cellCol(a) - cellCol(b));
}

export function encodeState(positions: readonly number[]): number {
  let code = 0;
  let mult = 1;
  for (const p of positions) {
    code += p * mult;
    mult *= CELL_COUNT;
  }
  return code;
}

export function decodeState(code: number, k: number): number[] {
  const out: number[] = [];
  let rest = code;
  for (let i = 0; i < k; i++) {
    out.push(rest % CELL_COUNT);
    rest = Math.floor(rest / CELL_COUNT);
  }
  return out;
}

export function positionsEqual(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function isGoal(positions: readonly number[], tokens: readonly Token[]): boolean {
  for (let i = 0; i < tokens.length; i++) {
    if (positions[i] !== tokens[i]?.pad) return false;
  }
  return true;
}

/**
 * Per-cell, per-direction move target ignoring other pieces.
 * cellMove[cell*4 + dirIdx] = target cell, or -1 if off-board / block.
 */
export function buildCellMove(blocks: string): Int8Array {
  const cellMove = new Int8Array(CELL_COUNT * 4);
  const deltas: ReadonlyArray<readonly [number, number]> = [
    [-1, 0],
    [0, 1],
    [1, 0],
    [0, -1],
  ];
  for (let cell = 0; cell < CELL_COUNT; cell++) {
    const r = cellRow(cell);
    const c = cellCol(cell);
    for (let d = 0; d < 4; d++) {
      const delta = deltas[d]!;
      const nr = r + delta[0];
      const nc = c + delta[1];
      let t = -1;
      if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE) {
        const cand = nr * BOARD_SIZE + nc;
        if (blocks[cand] !== '#') t = cand;
      }
      cellMove[cell * 4 + d] = t;
    }
  }
  return cellMove;
}

function dirIndex(dir: Dir): number {
  return dir === 'U' ? 0 : dir === 'R' ? 1 : dir === 'D' ? 2 : 3;
}

/** Sort key for front-to-back resolution along a direction. */
function resolutionKey(pos: number, dir: Dir): number {
  if (dir === 'U') return cellRow(pos);
  if (dir === 'D') return -cellRow(pos);
  if (dir === 'L') return cellCol(pos);
  return -cellCol(pos);
}

export function stepPositions(
  positions: readonly number[],
  cellMove: Int8Array,
  dir: Dir,
): number[] {
  const d = dirIndex(dir);
  const order = positions.map((_, i) => i);
  order.sort((a, b) => resolutionKey(positions[a]!, dir) - resolutionKey(positions[b]!, dir));
  const next = [...positions];
  const taken = new Set<number>();
  for (const idx of order) {
    const pos = positions[idx]!;
    const target = cellMove[pos * 4 + d]!;
    const dest = target >= 0 && !taken.has(target) ? target : pos;
    next[idx] = dest;
    taken.add(dest);
  }
  return next;
}
