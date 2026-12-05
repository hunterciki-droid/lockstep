import './index.css';

import { navigateTo, showToast } from '@devvit/web/client';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type {
  CommentResponse,
  FlairResponse,
  InitResponse,
} from '../shared/types/api.ts';
import { apiPost } from './lib/api.ts';
import { useGame } from './hooks/useGame.ts';
import { useInit } from './hooks/useInit.ts';
import { useKeyboard } from './hooks/useKeyboard.ts';
import { useSwipe } from './hooks/useSwipe.ts';
import { Board } from './components/Board.tsx';
import { ForgeEditor } from './components/ForgeEditor.tsx';
import { ResultCard } from './components/ResultCard.tsx';
import { TutorialOverlay } from './components/TutorialOverlay.tsx';

export const App = () => {
  const { init, error, reload } = useInit();

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-paper p-4 text-ink dark:bg-night dark:text-cream">
        <h1 className="text-xl font-bold">Lockstep</h1>
        <p className="text-center text-sm">{error}</p>
        <button
          className="cursor-pointer rounded-full bg-brand px-5 py-2 font-bold text-white"
          onClick={reload}
        >
          Try again
        </button>
      </div>
    );
  }
  if (!init) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-paper p-4 text-ink dark:bg-night dark:text-cream">
        <h1 className="text-xl font-bold">Lockstep</h1>
        <p className="text-sm text-ink/60 dark:text-cream/60">Loading the board…</p>
      </div>
    );
  }
  return <GameScreen init={init} reload={reload} />;
};

function GameScreen({ init, reload }: { init: InitResponse; reload: () => void }) {
  const game = useGame(init, reload);
  const loggedIn = init.play !== null;
  const puzzle = init.puzzle;
  const done = game.done !== null;

  const guardedMove = loggedIn
    ? game.move
    : () => showToast('Log in to Reddit to play');
  const swipe = useSwipe(guardedMove);
  useKeyboard({
    onMove: guardedMove,
    onUndo: game.undo,
    onReset: game.reset,
    onHint: game.hint,
  });

  const [showHelp, setShowHelp] = useState(!init.user.tutorial);
  const [tutorialDone, setTutorialDone] = useState(init.user.tutorial);
  const [flairOn, setFlairOn] = useState(init.user.flair);
  const [flairBusy, setFlairBusy] = useState(false);
  const [commentId, setCommentId] = useState(init.play?.commentId ?? null);
  const [commentBusy, setCommentBusy] = useState(false);
  const [giveUpArmed, setGiveUpArmed] = useState(false);
  const [showForge, setShowForge] = useState(false);

  const closeHelp = () => {
    setShowHelp(false);
    if (!tutorialDone) {
      setTutorialDone(true);
      void apiPost('/api/tutorial', {}).catch(() => undefined);
    }
  };

  const postComment = async () => {
    if (commentBusy) return;
    setCommentBusy(true);
    try {
      const res = await apiPost<CommentResponse>('/api/comment', {});
      setCommentId(res.commentId);
      showToast('Result posted as a comment');
    } catch {
      showToast('Could not post the comment');
    } finally {
      setCommentBusy(false);
    }
  };

  const toggleFlair = async () => {
    if (flairBusy) return;
    setFlairBusy(true);
    try {
      const res = await apiPost<FlairResponse>('/api/flair', { on: !flairOn });
      setFlairOn(res.flairOn);
      if (!flairOn && !res.flairOn) showToast('Flair is unavailable right now');
    } catch {
      showToast('Could not update flair');
    } finally {
      setFlairBusy(false);
    }
  };

  const onGiveUp = () => {
    if (!giveUpArmed) {
      setGiveUpArmed(true);
      window.setTimeout(() => setGiveUpArmed(false), 4000);
      return;
    }
    setGiveUpArmed(false);
    void game.giveUp();
  };

  const score = game.moves + 2 * game.hints;

  return (
    <div className="min-h-screen bg-paper text-ink dark:bg-night dark:text-cream">
      <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-3 p-4">
        <header className="flex w-full items-center justify-between">
          <h1 className="text-lg font-bold">
            Lockstep #{puzzle.puzzleNo} · {puzzle.label}
          </h1>
          <button
            className="cursor-pointer rounded-full border border-ink/20 px-3 py-1 text-sm font-bold dark:border-white/20"
            onClick={() => setShowHelp(true)}
          >
            ?
          </button>
        </header>

        <p className="text-sm text-ink/70 dark:text-cream/70">
          Par {puzzle.par} · {init.mode === 'live' ? 'Today' : init.mode === 'archive' ? 'Archive' : 'Forge'}
          {init.user.streak > 0 ? ` · 🔥 ${init.user.streak} day streak` : ''}
        </p>

        {!loggedIn && (
          <p className="w-full rounded-lg bg-sun/20 p-2 text-center text-sm">
            Log in to Reddit to play — progress only saves for logged-in players.
          </p>
        )}
        {init.mode === 'archive' && (
          <p className="w-full rounded-lg bg-ink/5 p-2 text-center text-sm dark:bg-white/5">
            Archive puzzle — just for fun, no leaderboard or streak.
            {init.todayPostUrl && (
              <>
                {' '}
                <button
                  className="cursor-pointer font-bold text-royal underline dark:text-sun"
                  onClick={() => navigateTo(init.todayPostUrl ?? '')}
                >
                  Play today’s →
                </button>
              </>
            )}
          </p>
        )}
        {init.mode === 'forge' && (
          <p className="w-full rounded-lg bg-ink/5 p-2 text-center text-sm dark:bg-white/5">
            Player-made Forge board — no stats or streak.
          </p>
        )}
        {init.user.atRisk && !done && init.user.streak > 0 && (
          <p className="w-full rounded-lg bg-brand/10 p-2 text-center text-sm">
            ⚠️ Solve today or your {init.user.streak}-day streak ends.
          </p>
        )}

        <div className="w-full max-w-[420px]">
          <Board
            puzzle={puzzle}
            positions={game.positions}
            hintDir={game.hintDir}
            shake={game.shake}
            interactive={loggedIn && !done}
            swipeHandlers={swipe}
          />
        </div>

        <div className="flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
          <span>
            Moves <b>{game.moves}</b>
          </span>
          <span>
            Score <b>{score}</b>
          </span>
          <span>
            Hints <b>{game.hints}/3</b>
          </span>
          <span>
            {game.moves <= puzzle.par
              ? 'On par pace'
              : `+${game.moves - puzzle.par} over par`}
          </span>
        </div>

        {game.hintDir && (
          <p className="text-sm font-bold text-sun">
            Hint: move{' '}
            {game.hintDir === 'U'
              ? 'up ↑'
              : game.hintDir === 'R'
                ? 'right →'
                : game.hintDir === 'D'
                  ? 'down ↓'
                  : 'left ←'}
          </p>
        )}

        {!done && (
          <>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                className="cursor-pointer rounded-full border border-ink/20 px-4 py-2 text-sm font-bold disabled:opacity-40 dark:border-white/20"
                onClick={game.undo}
                disabled={!game.canUndo || game.busy}
              >
                Undo (Z)
              </button>
              <button
                className="cursor-pointer rounded-full border border-ink/20 px-4 py-2 text-sm font-bold disabled:opacity-40 dark:border-white/20"
                onClick={game.reset}
                disabled={game.busy}
              >
                Reset (X)
              </button>
              <button
                className="cursor-pointer rounded-full border border-ink/20 px-4 py-2 text-sm font-bold disabled:opacity-40 dark:border-white/20"
                onClick={game.hint}
                disabled={game.hints >= 3 || game.busy}
              >
                Hint (H) · {3 - game.hints} left
              </button>
              <button
                className={`cursor-pointer rounded-full px-4 py-2 text-sm font-bold disabled:opacity-40 ${
                  giveUpArmed ? 'bg-brand text-white' : 'border border-ink/20 dark:border-white/20'
                }`}
                onClick={onGiveUp}
                disabled={!game.canGiveUp || game.busy}
              >
                {giveUpArmed ? 'Tap again to give up' : 'Give up'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <span />
              <button
                className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl bg-ink/10 text-xl font-bold dark:bg-white/10"
                onClick={() => guardedMove('U')}
                aria-label="Move up"
              >
                ↑
              </button>
              <span />
              <button
                className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl bg-ink/10 text-xl font-bold dark:bg-white/10"
                onClick={() => guardedMove('L')}
                aria-label="Move left"
              >
                ←
              </button>
              <button
                className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl bg-ink/10 text-xl font-bold dark:bg-white/10"
                onClick={() => guardedMove('D')}
                aria-label="Move down"
              >
                ↓
              </button>
              <button
                className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl bg-ink/10 text-xl font-bold dark:bg-white/10"
                onClick={() => guardedMove('R')}
                aria-label="Move right"
              >
                →
              </button>
            </div>
            <p className="text-center text-xs text-ink/50 dark:text-cream/50">
              Swipe the board, use arrow keys / WASD, or tap the pad.
            </p>
          </>
        )}

        {done && game.result && (
          <ResultCard
            result={game.result}
            puzzle={puzzle}
            onPostComment={postComment}
            commentBusy={commentBusy}
            commentPosted={commentId !== null}
          />
        )}

        {loggedIn && init.mode === 'live' && game.done?.status === 'solved' && (
          <>
            <button
              className="cursor-pointer rounded-full border border-ink/20 px-4 py-2 text-sm font-bold dark:border-white/20"
              onClick={() => setShowForge((v) => !v)}
            >
              {showForge ? 'Hide Forge builder' : 'Forge a board'}
            </button>
            {showForge && <ForgeEditor />}
          </>
        )}

        {loggedIn && init.mode === 'live' && (
          <button
            className="cursor-pointer rounded-full border border-ink/20 px-4 py-2 text-sm disabled:opacity-40 dark:border-white/20"
            onClick={toggleFlair}
            disabled={flairBusy}
          >
            {flairOn ? '🔥 Streak flair on — tap to turn off' : 'Show my streak as flair'}
          </button>
        )}

        <p className="text-center text-xs text-ink/50 dark:text-cream/50">
          {init.stats.started} playing today · {init.stats.solved} solved (
          {init.stats.solvedPct}%) · {init.stats.par3} at par
        </p>
      </div>
      <TutorialOverlay open={showHelp} onClose={closeHelp} />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
