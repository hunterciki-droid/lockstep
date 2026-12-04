// Per-play state: the append-only move log + derived results (SPEC §2.5, §2.6).
import { redis } from '@devvit/web/server';
import type { PlayState } from '../../shared/types/api.ts';
import { doneKey, playKey } from './keys.ts';

export function emptyPlay(nowMs: number): PlayState {
  return {
    status: 'new',
    log: '',
    moves: 0,
    hints: 0,
    score: null,
    stars: null,
    timeMs: null,
    grid: '',
    openedAt: nowMs,
    solvedAt: null,
    commentId: null,
  };
}

function toNum(value: string | undefined): number | null {
  if (value === undefined || value === '') return null;
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? null : n;
}

export function parsePlay(hash: Record<string, string>, nowMs: number): PlayState {
  const status = hash['status'];
  return {
    status: status === 'playing' || status === 'solved' || status === 'gaveup' ? status : 'new',
    log: hash['log'] ?? '',
    moves: toNum(hash['moves']) ?? 0,
    hints: toNum(hash['hints']) ?? 0,
    score: toNum(hash['score']),
    stars: toNum(hash['stars']),
    timeMs: toNum(hash['timeMs']),
    grid: hash['grid'] ?? '',
    openedAt: toNum(hash['openedAt']) ?? nowMs,
    solvedAt: toNum(hash['solvedAt']),
    commentId: hash['commentId'] ?? null,
  };
}

export async function loadPlay(
  pid: string,
  userId: string,
  nowMs: number,
): Promise<PlayState | null> {
  const hash = await redis.hGetAll(playKey(pid, userId));
  if (Object.keys(hash).length === 0) return null;
  return parsePlay(hash, nowMs);
}

export async function loadOrCreatePlay(
  pid: string,
  userId: string,
  nowMs: number,
): Promise<PlayState> {
  const existing = await loadPlay(pid, userId, nowMs);
  if (existing) return existing;
  const play = emptyPlay(nowMs);
  await savePlay(pid, userId, play);
  return play;
}

export async function savePlay(pid: string, userId: string, play: PlayState): Promise<void> {
  await redis.hSet(playKey(pid, userId), {
    status: play.status,
    log: play.log,
    moves: String(play.moves),
    hints: String(play.hints),
    score: play.score === null ? '' : String(play.score),
    stars: play.stars === null ? '' : String(play.stars),
    timeMs: play.timeMs === null ? '' : String(play.timeMs),
    grid: play.grid,
    openedAt: String(play.openedAt),
    solvedAt: play.solvedAt === null ? '' : String(play.solvedAt),
    commentId: play.commentId ?? '',
  });
}

/**
 * Completion idempotency lock (SPEC §2.5). Returns true when this caller won
 * the lock; false when the puzzle was already completed by this user.
 */
export async function acquireDoneLock(pid: string, userId: string): Promise<boolean> {
  const res = await redis.set(doneKey(pid, userId), '1', { nx: true });
  return res !== null && res !== undefined && res !== '';
}

/** Stars from score vs par (SPEC §2.2). Give up is 0 stars, handled by caller. */
export function starsForScore(score: number, par: number): number {
  if (score <= par) return 3;
  if (score <= par + 4) return 2;
  return 1;
}

/** Leaderboard member score: lower is better, time breaks ties (SPEC §2.5). */
export function leaderboardScore(score: number, timeMs: number): number {
  return score * 1e6 + Math.min(Math.floor(timeMs / 100), 999999);
}

/** Clamp client elapsed time to [1s, serverNow - openedAt] (SPEC §2.2). */
export function clampElapsed(clientElapsedMs: number, openedAt: number, nowMs: number): number {
  const max = Math.max(1000, nowMs - openedAt);
  if (!Number.isFinite(clientElapsedMs) || clientElapsedMs < 1000) return Math.min(1000, max);
  return Math.min(clientElapsedMs, max);
}
