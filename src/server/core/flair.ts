// Opt-in streak flair (SPEC §2.6). Failures are swallowed — the toggle just
// reports the actual state back, and the client hides it on failure (§2.11).
import { reddit } from '@devvit/web/server';

export const FLAIR_BG = '#FF3D7F';

export function flairText(streak: number): string {
  return `Lockstep 🔥${streak}`;
}

export async function applyFlair(
  subredditName: string,
  username: string,
  streak: number,
): Promise<boolean> {
  try {
    await reddit.setUserFlair({
      subredditName,
      username,
      text: flairText(streak),
      backgroundColor: FLAIR_BG,
      textColor: 'dark',
    });
    return true;
  } catch (error) {
    console.error(`setUserFlair failed for ${username}:`, error);
    return false;
  }
}

export async function clearFlair(subredditName: string, username: string): Promise<boolean> {
  try {
    await reddit.removeUserFlair(subredditName, username);
    return true;
  } catch (error) {
    console.error(`removeUserFlair failed for ${username}:`, error);
    return false;
  }
}
