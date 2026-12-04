// Share text built on the server (SPEC §2.9). Never includes directions.
import { DAY_NAMES, formatTimeMs } from './date.ts';
import type { Puzzle } from './engine/rules.ts';

export type ShareInput = {
  stars: number;
  moves: number;
  timeMs: number;
  streak: number;
  grid: string;
  gaveUp: boolean;
};

export function shareText(puzzle: Puzzle, input: ShareInput): string {
  const dayName = DAY_NAMES[puzzle.dow] ?? '';
  if (input.gaveUp) {
    return `Lockstep #${puzzle.puzzleNo} · ${dayName} · gave up after ${input.moves} moves`;
  }
  const stars = '★'.repeat(input.stars) + '☆'.repeat(Math.max(0, 3 - input.stars));
  return (
    `Lockstep #${puzzle.puzzleNo} · ${dayName} · ${stars}\n` +
    `${input.moves} moves (par ${puzzle.par}) · ${formatTimeMs(input.timeMs)} · 🔥${input.streak}\n` +
    input.grid
  );
}
