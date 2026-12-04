// Redis key builder — the ONLY place key strings are built (SPEC §2.5, §2.10).
export function puzzleKey(pid: string): string {
  return `ls:v1:puzzle:${pid}`;
}

export function postKey(postId: string): string {
  return `ls:v1:post:${postId}`;
}

export function dayPostKey(dateKey: string): string {
  return `ls:v1:daypost:${dateKey}`;
}

export function playKey(pid: string, userId: string): string {
  return `ls:v1:play:${pid}:${userId}`;
}

export function doneKey(pid: string, userId: string): string {
  return `ls:v1:done:${pid}:${userId}`;
}

export function statsKey(pid: string): string {
  return `ls:v1:stats:${pid}`;
}

export function leaderboardKey(pid: string): string {
  return `ls:v1:lb:${pid}`;
}

export function firstKey(pid: string): string {
  return `ls:v1:first:${pid}`;
}

export function userKey(userId: string): string {
  return `ls:v1:user:${userId}`;
}

export function forgeQuotaKey(dateKey: string, userId: string): string {
  return `ls:v1:forgequota:${dateKey}:${userId}`;
}

/** Short-lived lock so concurrent schedulers don't double-post a day. */
export function dayLockKey(dateKey: string): string {
  return `ls:v1:daylock:${dateKey}`;
}
