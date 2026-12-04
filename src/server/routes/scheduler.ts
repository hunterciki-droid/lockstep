// Scheduler endpoints (SPEC §2.6). All idempotent via the daypost NX mapping.
import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import { createDailyPost } from '../core/post.ts';
import { recapText } from '../core/recap.ts';
import {
  dayPostExists,
  isPostId,
  loadPuzzleForDate,
  pidForDate,
  todayKey,
  yesterdayKey,
} from '../core/puzzle.ts';
import { dayPostKey } from '../core/keys.ts';
import { loadFirst, loadLeaderboard, loadStats } from '../core/stats.ts';

export const scheduler = new Hono();

type DailyPostBody = {
  ok: boolean;
  skipped?: string;
  postId?: string;
  puzzleNo?: number;
};

async function runDailyPost(subredditName: string, nowMs: number): Promise<DailyPostBody> {
  const key = todayKey(nowMs);
  if (await dayPostExists(key)) {
    return { ok: true, skipped: 'exists' };
  }
  const created = await createDailyPost(subredditName, key, nowMs);
  if (!created) {
    return { ok: true, skipped: 'exists' };
  }
  // Recap comment on yesterday's post, as the app account.
  try {
    const yKey = yesterdayKey(nowMs);
    const yPostId = await redis.get(dayPostKey(yKey));
    if (yPostId && isPostId(yPostId)) {
      const yPuzzle = await loadPuzzleForDate(yKey);
      if (yPuzzle) {
        const yPid = pidForDate(yKey);
        const [yStats, yFirst, yTop] = await Promise.all([
          loadStats(yPid),
          loadFirst(yPid),
          loadLeaderboard(yPid, null, 3),
        ]);
        const todayUrl = `https://reddit.com/r/${subredditName}/comments/${created.postId}`;
        const comment = await reddit.submitComment({
          id: yPostId,
          text: recapText(yPuzzle, yStats, yFirst, yTop.entries, todayUrl),
          runAs: 'APP',
        });
        try {
          await comment.distinguish(true);
        } catch {
          // Distinguish needs mod rights; the recap still stands without it.
        }
      }
    }
  } catch (error) {
    console.error('Daily recap failed:', error);
  }
  return { ok: true, postId: created.postId, puzzleNo: created.puzzle.puzzleNo };
}

scheduler.post('/daily-post', async (c) => {
  try {
    const result = await runDailyPost(context.subredditName, Date.now());
    return c.json<DailyPostBody>(result);
  } catch (error) {
    console.error('daily-post failed:', error);
    return c.json<DailyPostBody>({ ok: false }, 500);
  }
});
