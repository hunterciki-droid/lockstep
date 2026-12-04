// Game state: incremental positions + debounced progress sync + solve/giveup.
// The server is the authority — on 409 (CONFLICT / ALREADY_DONE) the client
// reloads init and takes the server's play state.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GIVEUP_MIN_MOVES,
  MAX_HINTS,
  MAX_MOVES,
} from '../../shared/engine/constants.ts';
import { isGoal, stepPositions, buildCellMove } from '../../shared/engine/rules.ts';
import type { Dir } from '../../shared/engine/rules.ts';
import { computeDist, firstHintDirection } from '../../shared/engine/solver.ts';
import type { DistTable } from '../../shared/engine/solver.ts';
import type {
  GiveupResponse,
  InitResponse,
  PlayState,
  SolveResponse,
} from '../../shared/types/api.ts';
import { ApiRequestError, apiPost } from '../lib/api.ts';
import { positionsFromLog } from '../lib/replay.ts';

export type GameHandle = {
  positions: number[];
  moves: number;
  hints: number;
  hintDir: Dir | null;
  log: string;
  done: PlayState | null;
  result: SolveResponse | GiveupResponse | null;
  busy: boolean;
  canUndo: boolean;
  canGiveUp: boolean;
  shake: boolean;
  move: (dir: Dir) => void;
  undo: () => void;
  reset: () => void;
  hint: () => void;
  giveUp: () => Promise<void>;
  reloadInit: () => void;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** True when the error carries a stored play (server state won the race). */
function hasConflictPlay(error: unknown): boolean {
  if (!(error instanceof ApiRequestError)) return false;
  if (error.code !== 'CONFLICT' && error.code !== 'ALREADY_DONE') return false;
  if (!isRecord(error.body)) return false;
  const play = error.body['play'];
  return isRecord(play) && typeof play['status'] === 'string';
}

export function useGame(init: InitResponse, reloadInit: () => void): GameHandle {
  const puzzle = init.puzzle;
  const cellMove = useRef(buildCellMove(puzzle.blocks));
  const distRef = useRef<DistTable | null>(null);
  const serverLogRef = useRef(init.play?.log ?? '');
  const solvedRef = useRef(false);

  const initial = positionsFromLog(puzzle, init.play?.log ?? '');
  const [positions, setPositions] = useState<number[]>(initial.positions);
  const [log, setLog] = useState(init.play?.log ?? '');
  const [moves, setMoves] = useState(initial.moves);
  const [hints, setHints] = useState(initial.hints);
  const [hintDir, setHintDir] = useState<Dir | null>(null);
  const [undoStack, setUndoStack] = useState<number[][]>([]);
  const [done, setDone] = useState<PlayState | null>(
    init.play && (init.play.status === 'solved' || init.play.status === 'gaveup')
      ? init.play
      : null,
  );
  const [result, setResult] = useState<SolveResponse | GiveupResponse | null>(() => {
    if (!init.play) return null;
    if (init.play.status !== 'solved' && init.play.status !== 'gaveup') return null;
    if (init.solution === null) return null;
    return {
      play: init.play,
      user: init.user,
      stats: init.stats,
      leaderboard: init.leaderboard,
      solution: init.solution,
    };
  });
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const shakeTimer = useRef<number | null>(null);
  const hintTimer = useRef<number | null>(null);

  const isDone = done !== null;
  const canGiveUp =
    !isDone && init.mode !== 'archive' && (moves >= GIVEUP_MIN_MOVES || hints >= MAX_HINTS);

  const triggerShake = useCallback(() => {
    setShake(true);
    if (shakeTimer.current !== null) window.clearTimeout(shakeTimer.current);
    shakeTimer.current = window.setTimeout(() => setShake(false), 300);
  }, []);

  const syncLog = useCallback(
    async (nextLog: string) => {
      if (solvedRef.current) return;
      try {
        await apiPost<{ moves: number; play: PlayState }>('/api/progress', { log: nextLog });
        serverLogRef.current = nextLog;
      } catch (error) {
        if (hasConflictPlay(error)) {
          reloadInit();
        }
      }
    },
    [reloadInit],
  );

  // Debounced progress sync (500ms) whenever the log grows.
  useEffect(() => {
    if (isDone) return;
    if (log === serverLogRef.current) return;
    if (log.length === 0) return;
    const timer = window.setTimeout(() => void syncLog(log), 500);
    return () => window.clearTimeout(timer);
  }, [log, isDone, syncLog]);

  useEffect(
    () => () => {
      if (shakeTimer.current !== null) window.clearTimeout(shakeTimer.current);
      if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    },
    [],
  );

  const openedAt = init.play?.openedAt;

  const solve = useCallback(
    async (finalLog: string) => {
      solvedRef.current = true;
      setBusy(true);
      try {
        const elapsed = Date.now() - (openedAt ?? Date.now());
        const res = await apiPost<SolveResponse>('/api/solve', {
          log: finalLog,
          clientElapsedMs: elapsed,
        });
        setDone(res.play);
        setResult(res);
        serverLogRef.current = finalLog;
      } catch (error) {
        if (hasConflictPlay(error)) {
          reloadInit();
        } else {
          solvedRef.current = false;
        }
      } finally {
        setBusy(false);
      }
    },
    [openedAt, reloadInit],
  );

  const move = useCallback(
    (dir: Dir) => {
      if (isDone || busy) return;
      if (moves >= MAX_MOVES) {
        triggerShake();
        return;
      }
      const next = stepPositions(positions, cellMove.current, dir);
      if (next.every((v, i) => v === positions[i])) {
        triggerShake();
        return;
      }
      const nextLog = log + dir;
      setUndoStack((stack) => {
        const grown = [...stack, [...positions]];
        return grown.length > 150 ? grown.slice(grown.length - 150) : grown;
      });
      setPositions(next);
      setLog(nextLog);
      setMoves((m) => m + 1);
      setHintDir(null);
      if (isGoal(next, puzzle.tokens)) {
        void solve(nextLog);
      }
    },
    [isDone, busy, moves, positions, log, puzzle.tokens, solve, triggerShake],
  );

  const undo = useCallback(() => {
    if (isDone || busy) return;
    const prev = undoStack[undoStack.length - 1];
    if (!prev) {
      triggerShake();
      return;
    }
    setPositions(prev);
    setUndoStack((stack) => stack.slice(0, -1));
    setLog((l) => l + 'Z');
    setHintDir(null);
  }, [isDone, busy, undoStack, triggerShake]);

  const reset = useCallback(() => {
    if (isDone || busy) return;
    setPositions(puzzle.tokens.map((t) => t.start));
    setUndoStack([]);
    setLog((l) => l + 'X');
    setHintDir(null);
  }, [isDone, busy, puzzle.tokens]);

  const hint = useCallback(() => {
    if (isDone || busy) return;
    if (hints >= MAX_HINTS) {
      triggerShake();
      return;
    }
    if (distRef.current === null) {
      distRef.current = computeDist(
        puzzle.blocks,
        puzzle.tokens.map((t) => t.pad),
        puzzle.tokens.length,
      );
    }
    const dir = firstHintDirection(distRef.current, positions);
    if (dir === null) {
      triggerShake();
      return;
    }
    setHintDir(dir);
    setLog((l) => l + 'H');
    setHints((h) => h + 1);
    if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHintDir(null), 2000);
  }, [isDone, busy, hints, positions, puzzle, triggerShake]);

  const giveUp = useCallback(async () => {
    if (isDone || busy || !canGiveUp) return;
    setBusy(true);
    try {
      const res = await apiPost<GiveupResponse>('/api/giveup', { log });
      setDone(res.play);
      setResult(res);
      serverLogRef.current = log;
    } catch (error) {
      if (hasConflictPlay(error)) reloadInit();
    } finally {
      setBusy(false);
    }
  }, [isDone, busy, canGiveUp, log, reloadInit]);

  return {
    positions,
    moves,
    hints,
    hintDir,
    log,
    done,
    result,
    busy,
    canUndo: undoStack.length > 0,
    canGiveUp,
    shake,
    move,
    undo,
    reset,
    hint,
    giveUp,
    reloadInit,
  };
}
