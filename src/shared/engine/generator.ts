// Deterministic daily puzzle generation (SPEC §2.3).
// Seed: fnv1a32("lockstep:v1:{dateKey}:{attempt}") -> mulberry32.
// RNG call order is part of the spec: block count, then shuffle, then picks.
import {
  CELL_COUNT,
  MONDAY_CONFIG,
  dayConfigForDow,
} from './constants.ts';
import type { DayConfig } from './constants.ts';
import { fnv1a32 } from './hash.ts';
import { mulberry32, shuffle } from './rng.ts';
import { dowFor, puzzleNoFor } from '../date.ts';
import { UNREACHABLE, computeDist, solutionFromState } from './solver.ts';
import { decodeState, manhattan } from './rules.ts';
import type { PieceId, Puzzle, Token } from './rules.ts';
import { PIECE_IDS } from './rules.ts';

export type GeneratedPuzzle = {
  puzzle: Puzzle;
  attempts: number;
  /** True when the day config failed 400 attempts and Monday's config was used. */
  fallback: boolean;
};

function freeCellsConnected(blocks: ReadonlySet<number>): boolean {
  const total = CELL_COUNT - blocks.size;
  let start = -1;
  for (let i = 0; i < CELL_COUNT; i++) {
    if (!blocks.has(i)) {
      start = i;
      break;
    }
  }
  if (start < 0) return false;
  const seen = new Set<number>([start]);
  const stack = [start];
  while (stack.length > 0) {
    const cell = stack.pop()!;
    const r = Math.floor(cell / 7);
    const c = cell % 7;
    const neighbors = [
      r > 0 ? cell - 7 : -1,
      r < 6 ? cell + 7 : -1,
      c > 0 ? cell - 1 : -1,
      c < 6 ? cell + 1 : -1,
    ];
    for (const n of neighbors) {
      if (n >= 0 && !blocks.has(n) && !seen.has(n)) {
        seen.add(n);
        stack.push(n);
      }
    }
  }
  return seen.size === total;
}

/** Pairwise relative offsets must differ between pieces and pads. */
function offsetsDiffer(pos: readonly number[], pads: readonly number[]): boolean {
  const offsets = (arr: readonly number[]): string => {
    const parts: string[] = [];
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        const a = arr[i]!;
        const b = arr[j]!;
        parts.push(`${Math.floor(b / 7) - Math.floor(a / 7)},${(b % 7) - (a % 7)}`);
      }
    }
    return parts.join(';');
  };
  return offsets(pos) !== offsets(pads);
}

function tryGenerate(
  dateKey: string,
  cfg: DayConfig,
): { puzzle: Puzzle; attempts: number } | null {
  const puzzleNo = puzzleNoFor(dateKey);
  const dow = dowFor(dateKey);
  const allCells = Array.from({ length: CELL_COUNT }, (_, i) => i);

  for (let attempt = 0; attempt < 400; attempt++) {
    const rng = mulberry32(fnv1a32(`lockstep:v1:${dateKey}:${attempt}`));
    const widen = attempt >= 200;
    const parMin = widen ? Math.max(5, cfg.parMin - 2) : cfg.parMin;
    const parMax = widen ? cfg.parMax + 2 : cfg.parMax;
    const kBlocks = cfg.blocksMin + Math.floor(rng() * (cfg.blocksMax - cfg.blocksMin + 1));
    const cells = shuffle(allCells, rng);
    const blockSet = new Set(cells.slice(0, kBlocks));
    if (!freeCellsConnected(blockSet)) continue;

    const blocksChars: string[] = [];
    for (let i = 0; i < CELL_COUNT; i++) blocksChars.push(blockSet.has(i) ? '#' : '.');
    const blocks = blocksChars.join('');
    const pads = cells.slice(kBlocks, kBlocks + cfg.k);

    const table = computeDist(blocks, pads, cfg.k);
    const candidates: number[] = [];
    for (let code = 0; code < table.states; code++) {
      const d = table.dist[code]!;
      if (d === UNREACHABLE || d < parMin || d > parMax) continue;
      const pos = decodeState(code, cfg.k);
      let ok = true;
      for (const p of pos) {
        if (pads.includes(p)) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      for (let i = 0; i < cfg.k; i++) {
        if (manhattan(pos[i]!, pads[i]!) < 2) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      if (!offsetsDiffer(pos, pads)) continue;
      candidates.push(code);
    }
    if (candidates.length === 0) continue;

    for (let pick = 0; pick < 20; pick++) {
      const s = candidates[Math.floor(rng() * candidates.length)]!;
      const start = decodeState(s, cfg.k);
      const solution = solutionFromState(table, start);
      if (!solution) continue;
      if (new Set(solution.split('')).size < 3) continue;
      const tokens: Token[] = pads.map((pad, i) => ({
        id: PIECE_IDS[i] as PieceId,
        start: start[i]!,
        pad,
      }));
      return {
        puzzle: {
          v: 1,
          dateKey,
          puzzleNo,
          dow,
          label: cfg.label,
          size: 7,
          blocks,
          tokens,
          par: table.dist[s]!,
          solution,
        },
        attempts: attempt + 1,
      };
    }
  }
  return null;
}

export function generatePuzzle(dateKey: string): GeneratedPuzzle | null {
  const cfg = dayConfigForDow(dowFor(dateKey));
  const direct = tryGenerate(dateKey, cfg);
  if (direct) return { puzzle: direct.puzzle, attempts: direct.attempts, fallback: false };
  const fallback = tryGenerate(dateKey, MONDAY_CONFIG);
  if (fallback) {
    return { puzzle: fallback.puzzle, attempts: fallback.attempts, fallback: true };
  }
  return null;
}
