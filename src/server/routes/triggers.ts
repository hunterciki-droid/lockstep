// App-install trigger: create today's daily post (no recap) (SPEC §2.6).
import { Hono } from 'hono';
import type { OnAppInstallRequest, TriggerResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createDailyPost } from '../core/post.ts';
import { todayKey } from '../core/puzzle.ts';

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  const input = await c.req.json<OnAppInstallRequest>().catch(() => null);
  try {
    const result = await createDailyPost(
      context.subredditName,
      todayKey(Date.now()),
      Date.now(),
    );
    if (!result) {
      return c.json<TriggerResponse>(
        { status: 'error', message: 'Failed to create post' },
        400,
      );
    }
    const triggerType = input === null ? 'unknown' : input.type;
    const message = result.created
      ? `Post created in subreddit ${context.subredditName} with id ${result.postId} (trigger: ${triggerType})`
      : `Today's post already exists in subreddit ${context.subredditName} with id ${result.postId} (trigger: ${triggerType})`;
    return c.json<TriggerResponse>(
      {
        status: 'success',
        message,
      },
      200,
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<TriggerResponse>(
      { status: 'error', message: 'Failed to create post' },
      400,
    );
  }
});
