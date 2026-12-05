// Game API (SPEC §2.6). All JSON; identity from Devvit server context.
// Errors: {error, message} — NOT_LOGGED_IN 401, BAD_LOG 400, ALREADY_DONE 409,
// CONFLICT 409, NOT_LIVE 403, QUOTA 429.
import { Hono } from 'hono';
import type { Context } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import { replayLog } from '../../shared/engine/log.ts';
import {
  GIVEUP_MIN_MOVES,
  MAX_HINTS,
} from '../../shared/engine/constants.ts';
import { computeDist, solutionFromState, UNREACHABLE } from '../../shared/engine/solver.ts';
import { encodeState } from '../../shared/engine/rules.ts';
import { PIECE_IDS } from '../../shared/engine/rules.ts';
import type { Puzzle, Token } from '../../shared/engine/rules.ts';
import { shareText } from '../../shared/share.ts';
import { nextResetAtMs, puzzleNoFor } from '../../shared/date.ts';
import type {
  ApiError,
  CommentResponse,
  FlairResponse,
  ForgeResponse,
  GiveupResponse,
  InitResponse,
  LeaderboardPublic,
  PlayState,
  ProgressResponse,
  SolveResponse,
  SplashResponse,
  TutorialResponse,
} from '../../shared/types/api.ts';
import { applyFlair, clearFlair } from '../core/flair.ts';
import {
  acquireDoneLock,
  clampElapsed,
  leaderboardScore,
  loadOrCreatePlay,
  loadPlay,
  savePlay,
  starsForScore,
} from '../core/play.ts';
import {
  isForgePid,
  isLivePuzzle,
  isPieceId,
  isPostId,
  pidForDate,
  publicPuzzle,
  resolvePostPuzzle,
  storePuzzle,
  todayKey,
  todayPostUrl,
} from '../core/puzzle.ts';
import {
  applyGiveupStreak,
  applySolveStreak,
  emptyUser,
  loadUser,
  saveUser,
  toUserPublic,
} from '../core/user.ts';
import { loadFirst, loadLeaderboard, loadStats } from '../core/stats.ts';
import { firstKey, forgeQuotaKey, leaderboardKey, postKey, statsKey } from '../core/keys.ts';

export const api = new Hono();

type Identity = {
  userId: string | undefined;
  postId: string | undefined;
  subredditName: string;
  username: string | undefined;
};

function identity(): Identity {
  return {
    userId: context.userId,
    postId: context.postId,
    subredditName: context.subredditName,
    username: context.username,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errBody(code: string, message: string): ApiError {
  return { error: code, message };
}

async function parseJsonBody(c: Context): Promise<unknown> {
  try {
    const data: unknown = await c.req.json();
    return data;
  } catch {
    return null;
  }
}

function bodyString(body: unknown, field: string): string | null {
  if (!isRecord(body)) return null;
  const value = body[field];
  return typeof value === 'string' ? value : null;
}

function bodyNumber(body: unknown, field: string): number | null {
  if (!isRecord(body)) return null;
  const value = body[field];
  return typeof value === 'number' ? value : null;
}

function bodyBool(body: unknown, field: string): boolean | null {
  if (!isRecord(body)) return null;
  const value = body[field];
  return typeof value === 'boolean' ? value : null;
}

async function currentUsername(id: Identity): Promise<string | undefined> {
  if (id.username) return id.username;
  return await reddit.getCurrentUsername();
}

/** Shared init payload pieces, used by /api/init and /api/splash. */
type Resolved = {
  pid: string;
  puzzle: Puzzle;
  mode: 'live' | 'archive' | 'forge';
};

async function resolveForPost(
  postId: string,
  nowMs: number,
): Promise<Resolved | null> {
  const resolved = await resolvePostPuzzle(postId, nowMs);
  if (!resolved) return null;
  const todayNo = puzzleNoFor(todayKey(nowMs));
  const mode = isForgePid(resolved.pid)
    ? 'forge'
    : isLivePuzzle(resolved.puzzle.puzzleNo, todayNo)
      ? 'live'
      : 'archive';
  return { pid: resolved.pid, puzzle: resolved.puzzle, mode };
}

api.get('/splash', async (c) => {
  const id = identity();
  const nowMs = Date.now();
  if (!id.postId) {
    return c.json<ApiError>(errBody('BAD_REQUEST', 'postId is required'), 400);
  }
  const resolved = await resolveForPost(id.postId, nowMs);
  if (!resolved) {
    return c.json<ApiError>(errBody('NOT_FOUND', 'puzzle not found'), 404);
  }
  const { pid, puzzle } = resolved;
  const todayNo = puzzleNoFor(todayKey(nowMs));
  const [stats, first, url] = await Promise.all([
    loadStats(pid),
    loadFirst(pid),
    todayPostUrl(id.subredditName, todayKey(nowMs)),
  ]);
  let me: SplashResponse['me'] = null;
  if (id.userId) {
    const username = await currentUsername(id);
    const [userRec, play] = await Promise.all([
      loadUser(id.userId, username ?? ''),
      loadPlay(pid, id.userId, nowMs),
    ]);
    const userPub = toUserPublic(userRec, todayNo);
    me = {
      streak: userPub.streak,
      atRisk: userPub.atRisk,
      status: play?.status ?? 'new',
      stars: play?.stars ?? null,
      score: play?.score ?? null,
      moves: play?.moves ?? null,
    };
  }
  return c.json<SplashResponse>({
    puzzleNo: puzzle.puzzleNo,
    label: puzzle.label,
    par: puzzle.par,
    dow: puzzle.dow,
    mode: resolved.mode === 'forge' ? 'live' : resolved.mode,
    blocks: puzzle.blocks,
    tokens: puzzle.tokens,
    stats: { started: stats.started, solvedPct: stats.solvedPct },
    first,
    me,
    todayPostUrl: url,
    now: nowMs,
    nextResetAt: nextResetAtMs(nowMs),
  });
});

api.get('/init', async (c) => {
  const id = identity();
  const nowMs = Date.now();
  if (!id.postId) {
    return c.json<ApiError>(errBody('BAD_REQUEST', 'postId is required'), 400);
  }
  const resolved = await resolveForPost(id.postId, nowMs);
  if (!resolved) {
    return c.json<ApiError>(errBody('NOT_FOUND', 'puzzle not found'), 404);
  }
  const { pid, puzzle, mode } = resolved;
  const todayNo = puzzleNoFor(todayKey(nowMs));
  const [stats, url] = await Promise.all([
    loadStats(pid),
    todayPostUrl(id.subredditName, todayKey(nowMs)),
  ]);
  let play: PlayState | null = null;
  let userPub;
  if (id.userId) {
    const username = await currentUsername(id);
    const [userRec, playState] = await Promise.all([
      loadUser(id.userId, username ?? ''),
      loadOrCreatePlay(pid, id.userId, nowMs),
    ]);
    userPub = toUserPublic(userRec, todayNo);
    play = playState;
  } else {
    userPub = toUserPublic(emptyUser(''), todayNo);
  }
  const done = play !== null && (play.status === 'solved' || play.status === 'gaveup');
  let leaderboard: LeaderboardPublic | null = null;
  if (done && id.userId) {
    const username = await currentUsername(id);
    leaderboard = await loadLeaderboard(pid, username ?? null);
  }
  return c.json<InitResponse>({
    mode,
    puzzle: publicPuzzle(puzzle),
    play,
    user: userPub,
    stats,
    leaderboard,
    solution: done ? puzzle.solution : null,
    todayPostUrl: url,
    now: nowMs,
    nextResetAt: nextResetAtMs(nowMs),
  });
});

api.post('/progress', async (c) => {
  const id = identity();
  const nowMs = Date.now();
  if (!id.userId) {
    return c.json<ApiError>(errBody('NOT_LOGGED_IN', 'log in to play'), 401);
  }
  if (!id.postId) {
    return c.json<ApiError>(errBody('BAD_REQUEST', 'postId is required'), 400);
  }
  const body: unknown = await parseJsonBody(c);
  const log = bodyString(body, 'log');
  if (log === null) {
    return c.json<ApiError>(errBody('BAD_LOG', 'log is required'), 400);
  }
  const resolved = await resolveForPost(id.postId, nowMs);
  if (!resolved) {
    return c.json<ApiError>(errBody('NOT_FOUND', 'puzzle not found'), 404);
  }
  if (resolved.mode === 'archive') {
    return c.json<ApiError>(errBody('NOT_LIVE', 'this puzzle is archived'), 403);
  }
  const { pid, puzzle } = resolved;
  const play = await loadOrCreatePlay(pid, id.userId, nowMs);
  if (play.status === 'solved' || play.status === 'gaveup') {
    return c.json<ApiError>(errBody('ALREADY_DONE', 'puzzle already completed'), 409);
  }
  if (!log.startsWith(play.log)) {
    return c.json(
      { ...errBody('CONFLICT', 'log does not start with stored log'), play },
      409,
    );
  }
  const result = replayLog(puzzle, log);
  if (!result.valid) {
    return c.json<ApiError>(errBody('BAD_LOG', result.error ?? 'invalid log'), 400);
  }
  const firstMove = play.moves === 0 && result.moves > 0;
  const next: PlayState = {
    ...play,
    log,
    moves: result.moves,
    hints: result.hints,
    grid: result.grid,
    status: result.moves > 0 ? 'playing' : play.status,
  };
  await savePlay(pid, id.userId, next);
  if (firstMove) {
    await redis.hIncrBy(statsKey(pid), 'started', 1);
  }
  return c.json<ProgressResponse>({ moves: result.moves, play: next });
});

async function buildSolveResponse(
  pid: string,
  puzzle: Puzzle,
  userId: string,
  todayNo: number,
  nowMs: number,
): Promise<SolveResponse | null> {
  const play = await loadPlay(pid, userId, nowMs);
  if (!play || play.status !== 'solved' || play.score === null || play.stars === null) {
    return null;
  }
  const username = await currentUsername(identity());
  const [userRec, stats, leaderboard] = await Promise.all([
    loadUser(userId, username ?? ''),
    loadStats(pid),
    loadLeaderboard(pid, username ?? null),
  ]);
  return {
    play,
    user: toUserPublic(userRec, todayNo),
    stats,
    leaderboard,
    solution: puzzle.solution,
  };
}

api.post('/solve', async (c) => {
  const id = identity();
  const nowMs = Date.now();
  if (!id.userId) {
    return c.json<ApiError>(errBody('NOT_LOGGED_IN', 'log in to play'), 401);
  }
  if (!id.postId) {
    return c.json<ApiError>(errBody('BAD_REQUEST', 'postId is required'), 400);
  }
  const body: unknown = await parseJsonBody(c);
  const log = bodyString(body, 'log');
  const clientElapsedMs = bodyNumber(body, 'clientElapsedMs');
  if (log === null) {
    return c.json<ApiError>(errBody('BAD_LOG', 'log is required'), 400);
  }
  const resolved = await resolveForPost(id.postId, nowMs);
  if (!resolved) {
    return c.json<ApiError>(errBody('NOT_FOUND', 'puzzle not found'), 404);
  }
  if (resolved.mode === 'archive') {
    return c.json<ApiError>(errBody('NOT_LIVE', 'this puzzle is archived'), 403);
  }
  const { pid, puzzle, mode } = resolved;
  const todayNo = puzzleNoFor(todayKey(nowMs));
  const result = replayLog(puzzle, log);
  const lastChar = log.length > 0 ? log[log.length - 1] : '';
  const isDirection = lastChar === 'U' || lastChar === 'R' || lastChar === 'D' || lastChar === 'L';
  if (!result.valid || !result.solved || !isDirection) {
    return c.json<ApiError>(
      errBody('BAD_LOG', result.error ?? 'log does not solve the puzzle'),
      400,
    );
  }
  const play = await loadOrCreatePlay(pid, id.userId, nowMs);
  if (play.status === 'solved') {
    const existing = await buildSolveResponse(pid, puzzle, id.userId, todayNo, nowMs);
    if (existing) return c.json<SolveResponse>(existing);
    return c.json<ApiError>(errBody('ALREADY_DONE', 'puzzle already solved'), 409);
  }
  if (play.status === 'gaveup') {
    return c.json<ApiError>(errBody('ALREADY_DONE', 'puzzle already completed'), 409);
  }
  if (!(await acquireDoneLock(pid, id.userId))) {
    const existing = await buildSolveResponse(pid, puzzle, id.userId, todayNo, nowMs);
    if (existing) return c.json<SolveResponse>(existing);
    return c.json<ApiError>(errBody('ALREADY_DONE', 'puzzle already completed'), 409);
  }
  const username = (await currentUsername(id)) ?? '';
  const userRec = await loadUser(id.userId, username);
  const timeMs = clampElapsed(clientElapsedMs ?? 0, play.openedAt, nowMs);
  const score = result.moves + 2 * result.hints;
  const stars = starsForScore(score, puzzle.par);
  const solvedPlay: PlayState = {
    ...play,
    status: 'solved',
    log,
    moves: result.moves,
    hints: result.hints,
    grid: result.grid,
    score,
    stars,
    timeMs,
    solvedAt: nowMs,
  };
  await savePlay(pid, id.userId, solvedPlay);
  let leaderboard: LeaderboardPublic | null = null;
  if (mode === 'live') {
    await redis.hIncrBy(statsKey(pid), 'solved', 1);
    if (stars === 3) {
      await redis.hIncrBy(statsKey(pid), 'par3', 1);
      await redis.set(
        firstKey(pid),
        JSON.stringify({ username, at: nowMs }),
        { nx: true },
      );
    }
    await redis.hIncrBy(statsKey(pid), 'sumScore', score);
    const offset = Math.min(Math.max(score - puzzle.par, 0), 10);
    await redis.hIncrBy(statsKey(pid), `h${offset}`, 1);
    await redis.zAdd(leaderboardKey(pid), {
      member: username,
      score: leaderboardScore(score, timeMs),
    });
    applySolveStreak(userRec, puzzle.puzzleNo, stars);
    await saveUser(id.userId, userRec);
    if (userRec.flair && username !== '') {
      await applyFlair(id.subredditName, username, userRec.streak);
    }
  }
  const stats = await loadStats(pid);
  if (mode === 'live') {
    leaderboard = await loadLeaderboard(pid, username === '' ? null : username);
  }
  return c.json<SolveResponse>({
    play: solvedPlay,
    user: toUserPublic(userRec, todayNo),
    stats,
    leaderboard,
    solution: puzzle.solution,
  });
});

api.post('/giveup', async (c) => {
  const id = identity();
  const nowMs = Date.now();
  if (!id.userId) {
    return c.json<ApiError>(errBody('NOT_LOGGED_IN', 'log in to play'), 401);
  }
  if (!id.postId) {
    return c.json<ApiError>(errBody('BAD_REQUEST', 'postId is required'), 400);
  }
  const body: unknown = await parseJsonBody(c);
  const log = bodyString(body, 'log');
  if (log === null) {
    return c.json<ApiError>(errBody('BAD_LOG', 'log is required'), 400);
  }
  const resolved = await resolveForPost(id.postId, nowMs);
  if (!resolved) {
    return c.json<ApiError>(errBody('NOT_FOUND', 'puzzle not found'), 404);
  }
  if (resolved.mode === 'archive') {
    return c.json<ApiError>(errBody('NOT_LIVE', 'this puzzle is archived'), 403);
  }
  const { pid, puzzle, mode } = resolved;
  const todayNo = puzzleNoFor(todayKey(nowMs));
  const result = replayLog(puzzle, log);
  if (!result.valid) {
    return c.json<ApiError>(errBody('BAD_LOG', result.error ?? 'invalid log'), 400);
  }
  if (result.moves < GIVEUP_MIN_MOVES && result.hints < MAX_HINTS) {
    return c.json<ApiError>(
      errBody('FORBIDDEN', 'give up unlocks after 20 moves or 3 hints'),
      403,
    );
  }
  const play = await loadOrCreatePlay(pid, id.userId, nowMs);
  if (play.status === 'gaveup') {
    const username = await currentUsername(id);
    const [userRec, stats] = await Promise.all([
      loadUser(id.userId, username ?? ''),
      loadStats(pid),
    ]);
    return c.json<GiveupResponse>({
      play,
      user: toUserPublic(userRec, todayNo),
      stats,
      solution: puzzle.solution,
    });
  }
  if (play.status === 'solved') {
    return c.json<ApiError>(errBody('ALREADY_DONE', 'puzzle already completed'), 409);
  }
  if (!(await acquireDoneLock(pid, id.userId))) {
    return c.json<ApiError>(errBody('ALREADY_DONE', 'puzzle already completed'), 409);
  }
  const username = (await currentUsername(id)) ?? '';
  const userRec = await loadUser(id.userId, username);
  const gaveUpPlay: PlayState = {
    ...play,
    status: 'gaveup',
    log,
    moves: result.moves,
    hints: result.hints,
    grid: result.grid,
    score: null,
    stars: 0,
    timeMs: null,
    solvedAt: nowMs,
  };
  await savePlay(pid, id.userId, gaveUpPlay);
  if (mode === 'live') {
    await redis.hIncrBy(statsKey(pid), 'gaveup', 1);
    applyGiveupStreak(userRec, puzzle.puzzleNo);
    await saveUser(id.userId, userRec);
  }
  const stats = await loadStats(pid);
  return c.json<GiveupResponse>({
    play: gaveUpPlay,
    user: toUserPublic(userRec, todayNo),
    stats,
    solution: puzzle.solution,
  });
});

api.post('/comment', async (c) => {
  const id = identity();
  const nowMs = Date.now();
  if (!id.userId) {
    return c.json<ApiError>(errBody('NOT_LOGGED_IN', 'log in to play'), 401);
  }
  if (!id.postId) {
    return c.json<ApiError>(errBody('BAD_REQUEST', 'postId is required'), 400);
  }
  const resolved = await resolveForPost(id.postId, nowMs);
  if (!resolved) {
    return c.json<ApiError>(errBody('NOT_FOUND', 'puzzle not found'), 404);
  }
  const { pid, puzzle } = resolved;
  const play = await loadPlay(pid, id.userId, nowMs);
  if (!play || (play.status !== 'solved' && play.status !== 'gaveup')) {
    return c.json<ApiError>(errBody('NOT_DONE', 'finish the puzzle first'), 403);
  }
  if (play.commentId) {
    return c.json<CommentResponse>({ commentId: play.commentId });
  }
  const username = (await currentUsername(id)) ?? '';
  const userRec = await loadUser(id.userId, username);
  const text = shareText(puzzle, {
    stars: play.stars ?? 0,
    moves: play.moves,
    timeMs: play.timeMs ?? 0,
    streak: userRec.streak,
    grid: play.grid,
    gaveUp: play.status === 'gaveup',
  });
  const postId = id.postId;
  if (!isPostId(postId)) {
    return c.json<ApiError>(errBody('BAD_REQUEST', 'invalid post id'), 400);
  }
  try {
    const comment = await reddit.submitComment({
      id: postId,
      text,
      runAs: 'USER',
    });
    const commentId = comment.id;
    await savePlay(pid, id.userId, { ...play, commentId });
    return c.json<CommentResponse>({ commentId });
  } catch (error) {
    console.error(`submitComment failed for ${id.postId}:`, error);
    return c.json<ApiError>(errBody('COMMENT_FAILED', 'could not post comment'), 500);
  }
});

api.post('/flair', async (c) => {
  const id = identity();
  if (!id.userId) {
    return c.json<ApiError>(errBody('NOT_LOGGED_IN', 'log in to play'), 401);
  }
  const body: unknown = await parseJsonBody(c);
  const on = bodyBool(body, 'on');
  if (on === null) {
    return c.json<ApiError>(errBody('BAD_REQUEST', 'on is required'), 400);
  }
  const username = await currentUsername(id);
  if (!username) {
    return c.json<ApiError>(errBody('NOT_LOGGED_IN', 'log in to play'), 401);
  }
  const userRec = await loadUser(id.userId, username);
  if (on) {
    const ok = await applyFlair(id.subredditName, username, userRec.streak);
    if (ok) {
      userRec.flair = true;
      await saveUser(id.userId, userRec);
      return c.json<FlairResponse>({ flairOn: true });
    }
    return c.json<FlairResponse>({ flairOn: userRec.flair });
  }
  const ok = await clearFlair(id.subredditName, username);
  if (ok) {
    userRec.flair = false;
    await saveUser(id.userId, userRec);
    return c.json<FlairResponse>({ flairOn: false });
  }
  return c.json<FlairResponse>({ flairOn: userRec.flair });
});

api.post('/tutorial', async (c) => {
  const id = identity();
  if (!id.userId) {
    return c.json<ApiError>(errBody('NOT_LOGGED_IN', 'log in to play'), 401);
  }
  const username = await currentUsername(id);
  const userRec = await loadUser(id.userId, username ?? '');
  userRec.tutorial = true;
  await saveUser(id.userId, userRec);
  return c.json<TutorialResponse>({ tutorial: true });
});

function isValidBoard(blocks: string, tokens: Token[]): string | null {
  if (blocks.length !== 49 || /[^.#]/.test(blocks)) {
    return 'blocks must be 49 chars of . and #';
  }
  if (tokens.length < 2 || tokens.length > 3) {
    return 'need 2 or 3 tokens';
  }
  const seenIds = new Set<string>();
  const seenStarts = new Set<number>();
  const seenPads = new Set<number>();
  for (const t of tokens) {
    if (!PIECE_IDS.includes(t.id)) return 'bad token id';
    if (seenIds.has(t.id)) return 'duplicate token id';
    seenIds.add(t.id);
    if (!Number.isInteger(t.start) || t.start < 0 || t.start > 48) return 'bad token start';
    if (!Number.isInteger(t.pad) || t.pad < 0 || t.pad > 48) return 'bad token pad';
    if (blocks[t.start] === '#') return 'token starts on a block';
    if (blocks[t.pad] === '#') return 'token pad is on a block';
    if (seenStarts.has(t.start)) return 'duplicate token start';
    if (seenPads.has(t.pad)) return 'duplicate token pad';
    seenStarts.add(t.start);
    seenPads.add(t.pad);
  }
  for (const t of tokens) {
    if (seenPads.has(t.start)) return 'token starts on a pad';
  }
  return null;
}

api.post('/forge', async (c) => {
  const id = identity();
  const nowMs = Date.now();
  if (!id.userId) {
    return c.json<ApiError>(errBody('NOT_LOGGED_IN', 'log in to play'), 401);
  }
  const key = todayKey(nowMs);
  const todayPid = pidForDate(key);
  const todayPlay = await loadPlay(todayPid, id.userId, nowMs);
  if (!todayPlay || todayPlay.status !== 'solved') {
    return c.json<ApiError>(errBody('NOT_SOLVED', "solve today's puzzle first"), 403);
  }
  const body: unknown = await parseJsonBody(c);
  if (!isRecord(body)) {
    return c.json<ApiError>(errBody('BAD_REQUEST', 'invalid body'), 400);
  }
  const blocks = body['blocks'];
  const tokensRaw = body['tokens'];
  if (typeof blocks !== 'string' || !Array.isArray(tokensRaw)) {
    return c.json<ApiError>(errBody('BAD_REQUEST', 'blocks and tokens are required'), 400);
  }
  const tokens: Token[] = [];
  for (const raw of tokensRaw) {
    if (!isRecord(raw)) {
      return c.json<ApiError>(errBody('BAD_REQUEST', 'bad token'), 400);
    }
    const tokenId = raw['id'];
    const start = raw['start'];
    const pad = raw['pad'];
    if (
      typeof tokenId !== 'string' ||
      !isPieceId(tokenId) ||
      typeof start !== 'number' ||
      typeof pad !== 'number'
    ) {
      return c.json<ApiError>(errBody('BAD_REQUEST', 'bad token'), 400);
    }
    tokens.push({ id: tokenId, start, pad });
  }
  const boardError = isValidBoard(blocks, tokens);
  if (boardError) {
    return c.json<ApiError>(errBody('BAD_BOARD', boardError), 400);
  }
  const pads = tokens.map((t) => t.pad);
  const starts = tokens.map((t) => t.start);
  const table = computeDist(blocks, pads, tokens.length);
  const par = table.dist[encodeState(starts)]!;
  if (par === UNREACHABLE || par < 6 || par > 30) {
    return c.json<ApiError>(errBody('BAD_BOARD', 'board is unsolvable or par outside 6-30'), 400);
  }
  const solution = solutionFromState(table, starts);
  if (!solution) {
    return c.json<ApiError>(errBody('BAD_BOARD', 'board has no solution'), 400);
  }
  const quota = await redis.set(forgeQuotaKey(key, id.userId), '1', { nx: true });
  if (quota === null || quota === undefined || quota === '') {
    return c.json<ApiError>(errBody('QUOTA', 'one Forge post per day'), 429);
  }
  const username = (await currentUsername(id)) ?? 'player';
  const forgePuzzle: Puzzle = {
    v: 1,
    dateKey: key,
    puzzleNo: 0,
    dow: new Date(nowMs).getUTCDay(),
    label: 'Forge',
    size: 7,
    blocks,
    tokens,
    par,
    solution,
  };
  const post = await reddit.submitCustomPost({
    subredditName: id.subredditName,
    title: `Forge by u/${username} · Par ${par} · ${tokens.length} pieces`,
    postData: {
      mode: 'forge',
      label: 'Forge',
      par,
      blocks,
      tokens: tokens.map((t) => ({ id: t.id, start: t.start, pad: t.pad })),
    },
    textFallback: {
      text: `A player-made Lockstep board. Par ${par}, ${tokens.length} pieces. Open the post to play.`,
    },
  });
  const forgePid = `f:${post.id}`;
  await storePuzzle(forgePuzzle, forgePid);
  await redis.set(postKey(post.id), forgePid, { nx: true });
  return c.json<ForgeResponse>({
    postUrl: `https://reddit.com/r/${id.subredditName}/comments/${post.id}`,
  });
});
