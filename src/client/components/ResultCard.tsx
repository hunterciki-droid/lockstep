// Post-solve / post-giveup card: stars, score, stats, leaderboard, par route,
// and the "post my result" comment button.
import { formatTimeMs } from '../../shared/date.ts';
import type { PuzzlePublic } from '../../shared/engine/rules.ts';
import type { GiveupResponse, SolveResponse } from '../../shared/types/api.ts';
import { ParRoutePlayer } from './ParRoutePlayer.tsx';

export type ResultCardProps = {
  result: SolveResponse | GiveupResponse;
  puzzle: PuzzlePublic;
  onPostComment: () => void;
  commentBusy: boolean;
  commentPosted: boolean;
};

function Stars({ n }: { n: number }) {
  return (
    <div className="text-3xl tracking-wide text-sun" aria-label={`${n} of 3 stars`}>
      {'★'.repeat(n)}
      {'☆'.repeat(3 - n)}
    </div>
  );
}

export function ResultCard({
  result,
  puzzle,
  onPostComment,
  commentBusy,
  commentPosted,
}: ResultCardProps) {
  const play = result.play;
  const solved = play.status === 'solved';
  const leaderboard = 'leaderboard' in result ? result.leaderboard : null;

  return (
    <div className="flex w-full flex-col items-center gap-3 rounded-xl border border-ink/10 bg-paper p-4 dark:border-white/10 dark:bg-night">
      <h2 className="text-xl font-bold">
        {solved ? 'Solved!' : 'Out of moves — here is the route'}
      </h2>
      {solved && <Stars n={play.stars ?? 0} />}
      <p className="text-center text-sm text-ink/70 dark:text-cream/70">
        {solved
          ? `${play.moves} moves · score ${play.score} (par ${puzzle.par}) · ${formatTimeMs(play.timeMs ?? 0)} · 🔥 ${result.user.streak} day streak`
          : `${play.moves} moves · the par route is ${puzzle.par} moves`}
      </p>
      <p className="text-center text-sm text-ink/70 dark:text-cream/70">
        {result.stats.solved} solved today ({result.stats.solvedPct}%) · {result.stats.par3} at par
      </p>

      {leaderboard && leaderboard.entries.length > 0 && (
        <div className="w-full">
          <h3 className="mb-1 text-sm font-bold">Leaderboard</h3>
          <ol className="w-full text-sm">
            {leaderboard.entries.map((e) => (
              <li
                key={e.username}
                className={`flex justify-between rounded px-2 py-1 ${
                  leaderboard.me?.username === e.username ? 'bg-brand/10 font-bold' : ''
                }`}
              >
                <span>
                  {e.rank}. u/{e.username}
                </span>
                <span>
                  {e.score} · {formatTimeMs(e.timeMs)}
                </span>
              </li>
            ))}
          </ol>
          {leaderboard.me && leaderboard.me.rank > 5 && (
            <p className="mt-1 text-center text-sm">
              You: #{leaderboard.me.rank} · {leaderboard.me.score} ·{' '}
              {formatTimeMs(leaderboard.me.timeMs)}
            </p>
          )}
        </div>
      )}

      {result.solution && <ParRoutePlayer puzzle={puzzle} solution={result.solution} />}

      {!commentPosted ? (
        <button
          className="cursor-pointer rounded-full bg-brand px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
          onClick={onPostComment}
          disabled={commentBusy}
        >
          {commentBusy ? 'Posting…' : 'Post my result as a comment'}
        </button>
      ) : (
        <p className="text-sm font-bold text-royal dark:text-sun">Result posted ✓</p>
      )}
    </div>
  );
}
