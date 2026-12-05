// Moderator menu: post today's Lockstep (SPEC §2.6, §2.12 Day 3).
import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createDailyPost } from '../core/post.ts';
import { todayKey } from '../core/puzzle.ts';

export const menu = new Hono();

menu.post('/post-today', async (c) => {
  try {
    const result = await createDailyPost(
      context.subredditName,
      todayKey(Date.now()),
      Date.now(),
    );
    if (!result) {
      return c.json<UiResponse>({ showToast: 'Could not create today’s post' }, 400);
    }
    return c.json<UiResponse>(
      {
        showToast: result.created
          ? `Lockstep #${result.puzzle.puzzleNo} is live`
          : `Lockstep #${result.puzzle.puzzleNo} was already posted`,
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${result.postId}`,
      },
      200,
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>({ showToast: 'Failed to create post' }, 400);
  }
});
