// API shapes shared by client and server (SPEC §2.6, §2.10).
import type { Puzzle } from '../engine/rules.ts';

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
  stats: { started: number; solvedPct: number };
  first: { username: string; at: number } | null;
  me: {
    streak: number;
    atRisk: boolean;
    status: PlayStatus;
    stars: number | null;
    score: number | null;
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
