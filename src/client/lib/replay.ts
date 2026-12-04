// Lightweight client-side log replay: positions/moves/hints only, no distance
// table (unlike replayLog, which builds one per call). Mirrors the server's
// move counting exactly: no-ops are skipped, Z does not refund moves, X
// resets positions but keeps the move count.
import { buildCellMove, isGoal, positionsEqual, stepPositions } from '../../shared/engine/rules.ts';
import type { Dir, PuzzlePublic } from '../../shared/engine/rules.ts';

export type ReplayState = {
  positions: number[];
  moves: number;
  hints: number;
  solved: boolean;
};

function charToDir(ch: string): Dir | null {
  if (ch === 'U') return 'U';
  if (ch === 'R') return 'R';
  if (ch === 'D') return 'D';
  if (ch === 'L') return 'L';
  return null;
}

export function positionsFromLog(puzzle: PuzzlePublic, log: string): ReplayState {
  const cellMove = buildCellMove(puzzle.blocks);
  let positions = puzzle.tokens.map((t) => t.start);
  const undoStack: number[][] = [];
  let moves = 0;
  let hints = 0;
  for (const ch of log) {
    const dir = charToDir(ch);
    if (dir !== null) {
      const next = stepPositions(positions, cellMove, dir);
      if (positionsEqual(next, positions)) continue;
      undoStack.push([...positions]);
      if (undoStack.length > 150) undoStack.shift();
      positions = next;
      moves++;
    } else if (ch === 'Z') {
      const prev = undoStack.pop();
      if (prev) positions = prev;
    } else if (ch === 'X') {
      positions = puzzle.tokens.map((t) => t.start);
      undoStack.length = 0;
    } else if (ch === 'H') {
      if (hints < 3) hints++;
    }
  }
  return { positions, moves, hints, solved: isGoal(positions, puzzle.tokens) };
}
