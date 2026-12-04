// Daily post creation (SPEC §2.6). Idempotent: the daypost NX mapping and a
// short lock stop duplicate daily posts from concurrent schedulers.
import { reddit, redis } from '@devvit/web/server';
import type { Puzzle } from '../../shared/engine/rules.ts';
import { dayPostKey, postKey } from './keys.ts';
import {
  acquireDayLock,
  dayPostExists,
  formatPostTitle,
  loadPuzzleForDate,
  pidForDate,
  storePuzzle,
} from './puzzle.ts';

export type DailyPostResult = {
  postId: string;
  pid: string;
  puzzle: Puzzle;
  created: boolean;
};

export async function createDailyPost(
  subredditName: string,
  dateKey: string,
  nowMs: number,
): Promise<DailyPostResult | null> {
  if (await dayPostExists(dateKey)) {
    const postId = await redis.get(dayPostKey(dateKey));
    if (!postId) return null;
    const puzzle = await loadPuzzleForDate(dateKey);
    if (!puzzle) return null;
    return { postId, pid: pidForDate(dateKey), puzzle, created: false };
  }
  if (!(await acquireDayLock(dateKey, nowMs))) {
    return null;
  }
  // Re-check after winning the lock: another worker may have posted already.
  if (await dayPostExists(dateKey)) {
    const postId = await redis.get(dayPostKey(dateKey));
    if (!postId) return null;
    const puzzle = await loadPuzzleForDate(dateKey);
    if (!puzzle) return null;
    return { postId, pid: pidForDate(dateKey), puzzle, created: false };
  }
  const puzzle = await loadPuzzleForDate(dateKey);
  if (!puzzle) return null;
  const pid = pidForDate(dateKey);
  const post = await reddit.submitCustomPost({
    subredditName,
    title: formatPostTitle(puzzle),
    postData: {
      pid,
      puzzleNo: puzzle.puzzleNo,
      label: puzzle.label,
      par: puzzle.par,
      blocks: puzzle.blocks,
      tokens: puzzle.tokens.map((t) => ({ id: t.id, start: t.start, pad: t.pad })),
    },
    textFallback: {
      text:
        `Lockstep #${puzzle.puzzleNo} — a daily puzzle. One swipe moves every piece. ` +
        `Park each piece on its own pad in as few moves as possible. Par ${puzzle.par}. ` +
        `Open the post to play.`,
    },
  });
  const postId = post.id;
  await redis.set(postKey(postId), pid, { nx: true });
  await redis.set(dayPostKey(dateKey), postId, { nx: true });
  await storePuzzle(puzzle, pid);
  return { postId, pid, puzzle, created: true };
}
