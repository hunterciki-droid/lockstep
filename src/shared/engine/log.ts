// Move-log replay — the single source of truth for game state, used by both
// client and server. Log alphabet: U R D L (moves), Z undo, X reset, H hint.
// No-op moves are accepted but not counted and add no grid cell.
// Grid cells: 🟩 closer to goal, 🟨 same distance, 🟥 further / dead end, 💡 hint.
import { MAX_LOG_LENGTH } from './constants.ts';
import { buildCellMove, encodeState, isGoal, positionsEqual, stepPositions } from './rules.ts';
import type { Puzzle } from './rules.ts';
import { UNREACHABLE, computeDist } from './solver.ts';

export type LogResult = {
  valid: boolean;
  error: string | null;
  positions: number[];
  moves: number;
  hints: number;
  grid: string;
  solved: boolean;
};

function invalid(error: string, puzzle: Puzzle): LogResult {
  return {
    valid: false,
    error,
    positions: puzzle.tokens.map((t) => t.start),
    moves: 0,
    hints: 0,
    grid: '',
    solved: false,
  };
}

export function replayLog(puzzle: Puzzle, log: string): LogResult {
  if (log.length > MAX_LOG_LENGTH) return invalid('log too long', puzzle);
  if (/[^URDLZXH]/.test(log)) return invalid('bad characters in log', puzzle);

  const pads = puzzle.tokens.map((t) => t.pad);
  const table = computeDist(puzzle.blocks, pads, puzzle.tokens.length);
  const cellMove = buildCellMove(puzzle.blocks);

  let positions = puzzle.tokens.map((t) => t.start);
  const undoStack: number[][] = [];
  let moves = 0;
  let hints = 0;
  let grid = '';

  for (const ch of log) {
    if (ch === 'U' || ch === 'R' || ch === 'D' || ch === 'L') {
      const before = table.dist[encodeState(positions)]!;
      const next = stepPositions(positions, cellMove, ch);
      if (positionsEqual(next, positions)) continue;
      undoStack.push([...positions]);
      if (undoStack.length > 150) undoStack.shift();
      positions = next;
      moves++;
      const after = table.dist[encodeState(positions)]!;
      if (after === UNREACHABLE) grid += '🟥';
      else if (after < before) grid += '🟩';
      else if (after === before) grid += '🟨';
      else grid += '🟥';
    } else if (ch === 'Z') {
      const prev = undoStack.pop();
      if (prev) positions = prev;
    } else if (ch === 'X') {
      positions = puzzle.tokens.map((t) => t.start);
      undoStack.length = 0;
    } else if (ch === 'H') {
      if (hints < 3) {
        hints++;
        grid += '💡';
      }
    }
  }

  return {
    valid: true,
    error: null,
    positions,
    moves,
    hints,
    grid,
    solved: isGoal(positions, puzzle.tokens),
  };
}
