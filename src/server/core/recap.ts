// Stickied daily recap comment for yesterday's post (SPEC §2.6).
import type { Puzzle } from '../../shared/engine/rules.ts';
import type { DayStatsPublic, LeaderboardEntry } from '../../shared/types/api.ts';
import { formatPostDate } from './puzzle.ts';

export function recapText(
  puzzle: Puzzle,
  stats: DayStatsPublic,
  first: { username: string; at: number } | null,
  top: LeaderboardEntry[],
  todayPostUrl: string | null,
): string {
  const pct = stats.solvedPct;
  const firstLine = first
    ? `First to par: u/${first.username} (${new Date(first.at).toISOString().slice(11, 16)} UTC)`
    : 'First to par: —';
  const topLine =
    top.length > 0
      ? `Top 3: ${top
          .slice(0, 3)
          .map((e, i) => `${i + 1}. u/${e.username} (${e.score})`)
          .join(' · ')}`
      : 'Top 3: —';
  const nextLine = todayPostUrl ? `Today's puzzle → ${todayPostUrl}` : `Today's puzzle is live now.`;
  return (
    `Lockstep #${puzzle.puzzleNo} final (${formatPostDate(puzzle)}): ` +
    `${stats.started} players · ${stats.solved} solved (${pct}%) · ` +
    `${stats.par3} at par · ${firstLine} · ${topLine} · ${nextLine}`
  );
}
