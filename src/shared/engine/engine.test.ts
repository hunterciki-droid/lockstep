// Engine unit tests. Run: npm run test:unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCellMove, stepPositions } from './rules.ts';
import { computeDist, solutionFromState } from './solver.ts';
import { generatePuzzle } from './generator.ts';
import { replayLog } from './log.ts';
import { dowFor, puzzleNoFor } from '../date.ts';

const EMPTY_BLOCKS = '.'.repeat(49);

void test('step: wall desyncs pieces moving together', () => {
  // A at (0,0)=0, B at (0,1)=1. Move R: A->1 blocked by B's final? Order R:
  // descending col: B first (col 1) -> 2, then A (col 0) -> 1. Both move.
  const cellMove = buildCellMove(EMPTY_BLOCKS);
  const next = stepPositions([0, 1], cellMove, 'R');
  assert.deepEqual(next, [1, 2]);
  // Move U from top row: both stay (off-board).
  assert.deepEqual(stepPositions([0, 1], cellMove, 'U'), [0, 1]);
});

void test('step: block stops only the piece that hits it', () => {
  // Block at cell 2 (row 0, col 2). A at 0, B at 1, move R:
  // B first -> target 2 is a block, stays at 1. A -> target 1 is B's final cell, stays at 0.
  const blocks = '..#' + '.'.repeat(46);
  const cellMove = buildCellMove(blocks);
  assert.deepEqual(stepPositions([0, 1], cellMove, 'R'), [0, 1]);
  // A at 0, B at 8 (row 1, col 1). Move R: A -> 1, B -> 9. Both move.
  assert.deepEqual(stepPositions([0, 8], cellMove, 'R'), [1, 9]);
});

void test('solver: goal has dist 0, solution reaches goal', () => {
  const table = computeDist(EMPTY_BLOCKS, [48, 40], 2);
  assert.equal(table.dist[table.goalCode], 0);
  // [0,1] cannot reach [48,40] on an empty board (only 441/2401 states can:
  // without blocks, pieces desync only at edges). [10,2] has dist 8.
  const start = [10, 2];
  const sol = solutionFromState(table, start);
  assert.ok(sol !== null && sol.length > 0);
  if (sol === null) throw new Error('no solution');
  const replay = replayLog(
    {
      v: 1,
      dateKey: '2026-12-01',
      puzzleNo: 1,
      dow: 2,
      label: 'Easy',
      size: 7,
      blocks: EMPTY_BLOCKS,
      tokens: [
        { id: 'A', start: 10, pad: 48 },
        { id: 'B', start: 2, pad: 40 },
      ],
      par: sol.length,
      solution: sol,
    },
    sol,
  );
  assert.equal(replay.valid, true);
  assert.equal(replay.solved, true);
  assert.equal(replay.moves, sol.length);
});

void test('generator: deterministic, par in range, solution solves at par', () => {
  const a = generatePuzzle('2026-12-08');
  const b = generatePuzzle('2026-12-08');
  if (a === null || b === null) throw new Error('generate failed');
  assert.equal(a.fallback, false);
  assert.deepEqual(a.puzzle, b.puzzle);
  assert.equal(a.puzzle.dateKey, '2026-12-08');
  assert.equal(a.puzzle.puzzleNo, puzzleNoFor('2026-12-08'));
  assert.equal(a.puzzle.dow, dowFor('2026-12-08'));
  assert.ok(a.puzzle.par >= 8 && a.puzzle.par <= 10, `par ${a.puzzle.par}`);
  const replay = replayLog(a.puzzle, a.puzzle.solution);
  assert.equal(replay.valid, true);
  assert.equal(replay.solved, true);
  assert.equal(replay.moves, a.puzzle.par);
  // Grid cells are emoji (2 UTF-16 units each) — count code points.
  assert.equal([...replay.grid].length, a.puzzle.par);
});

void test('log: undo, reset, hint, no-op', () => {
  const puzzle = generatePuzzle('2026-12-07')!.puzzle;
  const sol = puzzle.solution;
  // Undo after first move: positions back to start, moves still counted.
  const first = sol[0]!;
  const r1 = replayLog(puzzle, first + 'Z');
  assert.equal(r1.moves, 1);
  assert.deepEqual(r1.positions, puzzle.tokens.map((t) => t.start));
  // Reset after moves.
  const r2 = replayLog(puzzle, sol.slice(0, 2) + 'X');
  assert.equal(r2.moves, 2);
  assert.deepEqual(r2.positions, puzzle.tokens.map((t) => t.start));
  // Hint counts +2 score-wise (hints=1) and appends a lightbulb.
  const r3 = replayLog(puzzle, 'H' + sol);
  assert.equal(r3.hints, 1);
  assert.equal(r3.solved, true);
  assert.ok(r3.grid.includes('💡'));
  // Bad characters rejected.
  assert.equal(replayLog(puzzle, 'Q').valid, false);
  // Full solution solves.
  assert.equal(replayLog(puzzle, sol).solved, true);
});

void test('generator: whole first week generates in range', () => {
  for (let day = 1; day <= 7; day++) {
    const key = `2026-12-0${day}`;
    const res = generatePuzzle(key);
    if (res === null) throw new Error(`generate failed: ${key}`);
    assert.equal(res.fallback, false, key);
  }
});
