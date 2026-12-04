// Per-user state (SPEC §2.5): streak, best, totals, tutorial + flair flags.
import { redis } from '@devvit/web/server';
import type { UserPublic } from '../../shared/types/api.ts';
import { userKey } from './keys.ts';

export type UserRecord = {
  username: string;
  streak: number;
  best: number;
  lastNo: number;
  solved: number;
  threeStar: number;
  tutorial: boolean;
  flair: boolean;
};

export function emptyUser(username: string): UserRecord {
  return {
    username,
    streak: 0,
    best: 0,
    lastNo: 0,
    solved: 0,
    threeStar: 0,
    tutorial: false,
    flair: false,
  };
}

function toNum(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? fallback : n;
}

export async function loadUser(userId: string, username: string): Promise<UserRecord> {
  const hash = await redis.hGetAll(userKey(userId));
  return {
    username: hash['username'] ?? username,
    streak: toNum(hash['streak'], 0),
    best: toNum(hash['best'], 0),
    lastNo: toNum(hash['lastNo'], 0),
    solved: toNum(hash['solved'], 0),
    threeStar: toNum(hash['threeStar'], 0),
    tutorial: hash['tutorial'] === '1',
    flair: hash['flair'] === '1',
  };
}

export async function saveUser(userId: string, rec: UserRecord): Promise<void> {
  await redis.hSet(userKey(userId), {
    username: rec.username,
    streak: String(rec.streak),
    best: String(rec.best),
    lastNo: String(rec.lastNo),
    solved: String(rec.solved),
    threeStar: String(rec.threeStar),
    tutorial: rec.tutorial ? '1' : '0',
    flair: rec.flair ? '1' : '0',
  });
}

/** Displayed streak: 0 when the streak is broken (lastNo older than yesterday). */
export function displayedStreak(rec: UserRecord, todayNo: number): number {
  return rec.lastNo >= todayNo - 1 ? rec.streak : 0;
}

/** At risk: streak alive but today's puzzle not done yet. */
export function streakAtRisk(rec: UserRecord, todayNo: number): boolean {
  return rec.lastNo >= todayNo - 1 && rec.lastNo < todayNo;
}

export function toUserPublic(rec: UserRecord, todayNo: number): UserPublic {
  return {
    username: rec.username === '' ? null : rec.username,
    streak: displayedStreak(rec, todayNo),
    best: rec.best,
    lastNo: rec.lastNo,
    solved: rec.solved,
    threeStar: rec.threeStar,
    tutorial: rec.tutorial,
    flair: rec.flair,
    atRisk: streakAtRisk(rec, todayNo),
  };
}

/** Streak update on a ranked solve, inside the done-lock (SPEC §2.5). */
export function applySolveStreak(rec: UserRecord, puzzleNo: number, stars: number): void {
  if (puzzleNo === rec.lastNo + 1) {
    rec.streak += 1;
  } else if (puzzleNo > rec.lastNo + 1) {
    rec.streak = 1;
  }
  rec.lastNo = Math.max(rec.lastNo, puzzleNo);
  rec.best = Math.max(rec.best, rec.streak);
  rec.solved += 1;
  if (stars === 3) rec.threeStar += 1;
}

/** Streak reset on give up (SPEC §2.5). */
export function applyGiveupStreak(rec: UserRecord, puzzleNo: number): void {
  rec.streak = 0;
  rec.lastNo = Math.max(rec.lastNo, puzzleNo);
}
