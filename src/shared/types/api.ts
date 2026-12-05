// API shapes shared by client and server (SPEC §2.6, §2.10).
import type { Puzzle, Token } from '../engine/rules.ts';

export type PuzzlePublic = Omit<Puzzle, 'solution'>;

export type ApiError = {
  error: string;
  message: string;
};

export type PlayStatus = 'new' | 'playing' | 'solved' | 'gaveup';

export type PlayState = {
  status: PlayStatus;
  log: string;
  moves: number;
  hints: number;
  score: number | null;
  stars: number | null;
  timeMs: number | null;
  grid: string;
  openedAt: number;
  solvedAt: number | null;
  commentId: string | null;
};

export type UserPublic = {
  username: string | null;
  streak: number;
  best: number;
  lastNo: number;
  solved: number;
  threeStar: number;
  tutorial: boolean;
  flair: boolean;
  atRisk: boolean;
};

export type DayStatsPublic = {
  started: number;
  solved: number;
  solvedPct: number;
  par3: number;
  gaveup: number;
  histogram: number[];
};

export type LeaderboardEntry = {
  username: string;
  score: number;
  timeMs: number;
  rank: number;
};

export type LeaderboardPublic = {
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
};

export type SplashResponse = {
  puzzleNo: number;
  label: string;
  par: number;
  dow: number;
  mode: 'live' | 'archive';
  blocks: string;
  tokens: Token[];
  stats: { started: number; solvedPct: number };
  first: { username: string; at: number } | null;
  me: {
    streak: number;
    atRisk: boolean;
    status: PlayStatus;
    stars: number | null;
    score: number | null;
    moves: number | null;
  } | null;
  todayPostUrl: string | null;
  now: number;
  nextResetAt: number;
};

export type InitResponse = {
  mode: 'live' | 'archive' | 'forge';
  puzzle: PuzzlePublic;
  play: PlayState | null;
  user: UserPublic;
  stats: DayStatsPublic;
  leaderboard: LeaderboardPublic | null;
  solution: string | null;
  todayPostUrl: string | null;
  now: number;
  nextResetAt: number;
};

export type ProgressResponse = {
  moves: number;
  play: PlayState;
};

export type SolveResponse = {
  play: PlayState;
  user: UserPublic;
  stats: DayStatsPublic;
  leaderboard: LeaderboardPublic | null;
  solution: string;
};

export type GiveupResponse = {
  play: PlayState;
  user: UserPublic;
  stats: DayStatsPublic;
  solution: string;
};

export type CommentResponse = {
  commentId: string;
};

export type FlairResponse = {
  flairOn: boolean;
};

export type TutorialResponse = {
  tutorial: boolean;
};

export type ForgeResponse = {
  postUrl: string;
};

export type ProgressRequest = {
  log: string;
};

export type SolveRequest = {
  log: string;
  clientElapsedMs: number;
};

export type GiveupRequest = {
  log: string;
};

export type FlairRequest = {
  on: boolean;
};

export type ForgeRequest = {
  blocks: string;
  tokens: { id: string; start: number; pad: number }[];
};
