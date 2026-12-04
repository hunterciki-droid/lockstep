// Puzzle loading + post-to-puzzle resolution (SPEC §2.3, §2.4).
// Bank lives ONLY in the server bundle — never import it from the client.
import { redis } from '@devvit/web/server';
import { generatePuzzle } from '../../shared/engine/generator.ts';
import { dayConfigForDow } from '../../shared/engine/constants.ts';
import type { PieceId, Puzzle, Token } from '../../shared/engine/rules.ts';
import { PIECE_IDS } from '../../shared/engine/rules.ts';
import type { PuzzlePublic } from '../../shared/types/api.ts';
import {
  DAY_NAMES,
  MONTH_NAMES,
  addDays,
  dowFor,
  parseDateKey,
  puzzleNoFor,
  utcDateKey,
} from '../../shared/date.ts';
import bankJson from '../data/puzzles.bank.json';
import {
  dayLockKey,
  dayPostKey,
  postKey,
  puzzleKey,
} from './keys.ts';

/** Bank as a plain record so date lookups type-check without casts. */
const bank: Record<string, unknown> = bankJson;

export function pidForDate(dateKey: string): string {
  return `d:${dateKey}`;
}

export function todayKey(nowMs: number): string {
  return utcDateKey(new Date(nowMs));
}

export function isForgePid(pid: string): boolean {
  return pid.startsWith('f:');
}

/** Runtime check that a Reddit id string is a post id (t3_...). */
export function isPostId(value: string): value is `t3_${string}` {
  return value.startsWith('t3_');
}

export function isLivePuzzle(puzzleNo: number, todayNo: number): boolean {
  return puzzleNo === todayNo || puzzleNo === todayNo - 1;
}

export function publicPuzzle(puzzle: Puzzle): PuzzlePublic {
  const { solution: _solution, ...rest } = puzzle;
  return rest;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isPieceId(value: unknown): value is PieceId {
  return typeof value === 'string' && PIECE_IDS.some((id) => id === value);
}

/** Runtime-validate a bank/Redis JSON blob into a Puzzle. Never trust raw JSON. */
export function parsePuzzle(value: unknown): Puzzle | null {
  if (!isRecord(value)) return null;
  const dateKey = value['dateKey'];
  const puzzleNo = value['puzzleNo'];
  const dow = value['dow'];
  const label = value['label'];
  const blocks = value['blocks'];
  const tokensRaw = value['tokens'];
  const par = value['par'];
  const solution = value['solution'];
  if (
    typeof dateKey !== 'string' ||
    typeof puzzleNo !== 'number' ||
    typeof dow !== 'number' ||
    typeof label !== 'string' ||
    typeof blocks !== 'string' ||
    !Array.isArray(tokensRaw) ||
    typeof par !== 'number' ||
    typeof solution !== 'string'
  ) {
    return null;
  }
  if (blocks.length !== 49 || /[^.#]/.test(blocks)) return null;
  const tokens: Token[] = [];
  for (const raw of tokensRaw) {
    if (!isRecord(raw)) return null;
    const id = raw['id'];
    const start = raw['start'];
    const pad = raw['pad'];
    if (!isPieceId(id) || typeof start !== 'number' || typeof pad !== 'number') return null;
    tokens.push({ id, start, pad });
  }
  if (tokens.length < 2 || tokens.length > 3) return null;
  return {
    v: 1,
    dateKey,
    puzzleNo,
    dow,
    label,
    size: 7,
    blocks,
    tokens,
    par,
    solution,
  };
}

/** Puzzle for a date: bank first, deterministic runtime generation after that. */
export async function loadPuzzleForDate(dateKey: string): Promise<Puzzle | null> {
  const pid = pidForDate(dateKey);
  const cached = await redis.get(puzzleKey(pid));
  if (cached) {
    const parsed = parsePuzzle(JSON.parse(cached));
    if (parsed) return parsed;
  }
  const bankEntry: unknown = bank[dateKey];
  let puzzle = parsePuzzle(bankEntry);
  if (!puzzle) {
    const generated = generatePuzzle(dateKey);
    if (!generated) return null;
    puzzle = generated.puzzle;
    if (generated.fallback) {
      console.error(`Puzzle ${dateKey}: day config failed, Monday fallback used`);
    }
  }
  await redis.set(puzzleKey(pid), JSON.stringify(puzzle), { nx: true });
  return puzzle;
}

export async function loadPuzzle(pid: string): Promise<Puzzle | null> {
  const cached = await redis.get(puzzleKey(pid));
  if (cached) {
    return parsePuzzle(JSON.parse(cached));
  }
  if (pid.startsWith('d:')) {
    return loadPuzzleForDate(pid.slice(2));
  }
  return null;
}

export async function storePuzzle(puzzle: Puzzle, pid: string): Promise<void> {
  await redis.set(puzzleKey(pid), JSON.stringify(puzzle), { nx: true });
}

export type ResolvedPuzzle = {
  pid: string;
  puzzle: Puzzle;
};

/**
 * Resolve the puzzle for a post. Posts without a mapping get today's daily
 * puzzle on first init (set-NX so concurrent inits agree on one pid).
 */
export async function resolvePostPuzzle(
  postId: string,
  nowMs: number,
): Promise<ResolvedPuzzle | null> {
  const mapped = await redis.get(postKey(postId));
  if (mapped) {
    const puzzle = await loadPuzzle(mapped);
    if (puzzle) return { pid: mapped, puzzle };
  }
  const key = todayKey(nowMs);
  const pid = pidForDate(key);
  const puzzle = await loadPuzzleForDate(key);
  if (!puzzle) return null;
  await redis.set(postKey(postId), pid, { nx: true });
  return { pid, puzzle };
}

export async function todayPostUrl(
  subredditName: string,
  dateKey: string,
): Promise<string | null> {
  const postId = await redis.get(dayPostKey(dateKey));
  if (!postId) return null;
  return `https://reddit.com/r/${subredditName}/comments/${postId}`;
}

export async function dayPostExists(dateKey: string): Promise<boolean> {
  return (await redis.get(dayPostKey(dateKey))) !== undefined;
}

/** Best-effort 60s lock so concurrent schedulers don't double-post a day. */
export async function acquireDayLock(dateKey: string, nowMs: number): Promise<boolean> {
  const res = await redis.set(dayLockKey(dateKey), '1', {
    nx: true,
    expiration: new Date(nowMs + 60000),
  });
  return res !== null && res !== undefined && res !== '';
}

export function formatPostTitle(puzzle: Puzzle): string {
  const dayName = DAY_NAMES[puzzle.dow] ?? '';
  const date = parseDateKey(puzzle.dateKey);
  const month = MONTH_NAMES[date.getUTCMonth()] ?? '';
  const day = date.getUTCDate();
  return `Lockstep #${puzzle.puzzleNo} · ${dayName} ${month} ${day} · ${puzzle.label} · Par ${puzzle.par}`;
}

export function formatPostDate(puzzle: Puzzle): string {
  const dayName = DAY_NAMES[puzzle.dow] ?? '';
  const date = parseDateKey(puzzle.dateKey);
  const month = MONTH_NAMES[date.getUTCMonth()] ?? '';
  return `${dayName} ${month} ${date.getUTCDate()}`;
}

/** Yesterday's dateKey relative to nowMs. */
export function yesterdayKey(nowMs: number): string {
  return addDays(todayKey(nowMs), -1);
}

export function dayConfigLabel(dateKey: string): string {
  return dayConfigForDow(dowFor(dateKey)).label;
}

export function puzzleNoForToday(nowMs: number): number {
  return puzzleNoFor(todayKey(nowMs));
}
