// Day stats, leaderboard, and first-to-par reads (SPEC §2.5, §2.6).
import { redis } from '@devvit/web/server';
import type {
  DayStatsPublic,
  LeaderboardEntry,
  LeaderboardPublic,
} from '../../shared/types/api.ts';
import { firstKey, leaderboardKey, statsKey } from './keys.ts';

export const HISTOGRAM_BUCKETS = 11;

function toNum(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? fallback : n;
}

export async function loadStats(pid: string): Promise<DayStatsPublic> {
  const hash = await redis.hGetAll(statsKey(pid));
  const started = toNum(hash['started'], 0);
  const solved = toNum(hash['solved'], 0);
  const histogram: number[] = [];
  for (let i = 0; i < HISTOGRAM_BUCKETS; i++) {
    histogram.push(toNum(hash[`h${i}`], 0));
  }
  return {
    started,
    solved,
    solvedPct: started > 0 ? Math.round((solved / started) * 100) : 0,
    par3: toNum(hash['par3'], 0),
    gaveup: toNum(hash['gaveup'], 0),
    histogram,
  };
}

export async function loadFirst(pid: string): Promise<{ username: string; at: number } | null> {
  const raw = await redis.get(firstKey(pid));
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'username' in parsed &&
      'at' in parsed &&
      typeof parsed.username === 'string' &&
      typeof parsed.at === 'number'
    ) {
      return { username: parsed.username, at: parsed.at };
    }
    return null;
  } catch {
    return null;
  }
}

/** Top-5 leaderboard (lowest score first) + the caller's own rank, if any. */
export async function loadLeaderboard(
  pid: string,
  username: string | null,
  limit = 5,
): Promise<LeaderboardPublic> {
  const rows = await redis.zRange(leaderboardKey(pid), 0, limit - 1, { by: 'score' });
  const entries: LeaderboardEntry[] = rows.map((row, i) => ({
    username: row.member,
    score: Math.floor(row.score / 1e6),
    timeMs: Math.floor(row.score % 1e6) * 100,
    rank: i + 1,
  }));
  let me: LeaderboardEntry | null = null;
  if (username) {
    const [rank, stored] = await Promise.all([
      redis.zRank(leaderboardKey(pid), username),
      redis.zScore(leaderboardKey(pid), username),
    ]);
    if (rank !== undefined && stored !== undefined) {
      me = {
        username,
        score: Math.floor(stored / 1e6),
        timeMs: Math.floor(stored % 1e6) * 100,
        rank: rank + 1,
      };
    }
  }
  return { entries, me };
}
