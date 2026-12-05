// Inline-feed splash (SPEC §2.7): wordmark + puzzle chip + streak chip, 120px
// mini board with day/par/stats/first-to-par, state-aware Play button, and a
// countdown footer. Keeps the splash bundle light: no engine/solver imports.
import './index.css';

import { navigateTo, requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DAY_NAMES } from '../shared/date.ts';
import type { SplashResponse } from '../shared/types/api.ts';
import { apiGet } from './lib/api.ts';
import { MiniBoard } from './components/MiniBoard.tsx';

function formatCountdown(nextResetAt: number, now: number): string {
  const ms = Math.max(0, nextResetAt - now);
  const totalMin = Math.floor(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function stars(n: number): string {
  return '★'.repeat(n) + '☆'.repeat(3 - n);
}

export const Splash = () => {
  const [data, setData] = useState<SplashResponse | null>(null);
  const [error, setError] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    apiGet<SplashResponse>('/api/splash')
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Countdown footer ticks every 30s; cheap, no re-fetch.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const me = data?.me ?? null;
  let buttonLabel = 'Play';
  if (data) {
    if (data.mode === 'archive') {
      buttonLabel = `Practice #${data.puzzleNo}`;
    } else if (me?.status === 'playing') {
      buttonLabel = `Continue · ${me.moves ?? 0} moves`;
    } else if (me?.status === 'solved') {
      buttonLabel = `${stars(me.stars ?? 0)} Solved in ${me.moves ?? me.score ?? 0} · See results`;
    } else if (me?.status === 'gaveup') {
      buttonLabel = 'See results';
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-paper p-4 text-ink dark:bg-night dark:text-cream">
      <div className="flex w-full items-center justify-between">
        <h1 className="text-[22px] leading-none font-bold tracking-tight">
          LOCKSTEP{' '}
          {data && (
            <span className="rounded-full bg-ink/10 px-2 py-0.5 align-middle text-sm font-bold dark:bg-white/10">
              #{data.puzzleNo}
            </span>
          )}
        </h1>
        {me && me.streak > 0 && (
          <span
            className={`rounded-full px-2 py-0.5 text-sm font-bold ${
              me.atRisk
                ? 'border-2 border-sun text-sun'
                : 'bg-ink/10 dark:bg-white/10'
            }`}
            title={me.atRisk ? 'Solve today or the streak ends' : 'Day streak'}
          >
            🔥 {me.streak}
          </span>
        )}
      </div>

      {!data && !error && (
        <p className="text-sm text-ink/60 dark:text-cream/60">Loading today’s puzzle…</p>
      )}
      {error && (
        <p className="text-center text-sm text-ink/70 dark:text-cream/70">
          Couldn’t load today’s puzzle — tap Play and try again in the game view.
        </p>
      )}
      {data && (
        <>
          <div className="flex w-full items-center gap-3">
            <MiniBoard blocks={data.blocks} tokens={data.tokens} size={120} />
            <div className="flex min-w-0 flex-col gap-1 text-left">
              <p className="text-sm font-bold">
                {DAY_NAMES[data.dow] ?? ''} · {data.label}
              </p>
              <p className="text-sm">Par {data.par}</p>
              <p className="text-sm text-ink/70 dark:text-cream/70">
                {data.stats.started} played · {data.stats.solvedPct}% solved
              </p>
              <p className="text-sm text-ink/70 dark:text-cream/70">
                {data.first
                  ? `First to par: u/${data.first.username}`
                  : 'No one at par yet'}
              </p>
            </div>
          </div>

          {me && me.status === 'new' && me.streak > 0 && (
            <p className="w-full text-center text-sm">
              🔥 {me.streak} day streak
              {me.atRisk ? ' — solve today or it ends' : ''}
            </p>
          )}
          {me && me.status === 'solved' && (
            <p className="w-full text-center text-sm">
              You solved it in {me.moves ?? me.score ?? 0} · {stars(me.stars ?? 0)}
            </p>
          )}
          {me && me.status === 'gaveup' && (
            <p className="w-full text-center text-sm">
              You gave up on this one — try today&apos;s puzzle instead
            </p>
          )}

          {data.mode === 'archive' && data.todayPostUrl && (
            <button
              className="cursor-pointer text-sm font-bold text-royal underline dark:text-sun"
              onClick={() => navigateTo(data.todayPostUrl ?? '')}
            >
              Play today&apos;s puzzle →
            </button>
          )}
        </>
      )}

      <button
        className="h-12 w-full cursor-pointer rounded-full bg-brand px-8 text-base font-bold text-white shadow-md"
        onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
      >
        {buttonLabel}
      </button>

      {data && (
        <p className="text-center text-xs text-ink/50 dark:text-cream/50">
          New puzzle in {formatCountdown(data.nextResetAt, now)}
        </p>
      )}
      <p className="text-center text-xs text-ink/50 dark:text-cream/50">
        One swipe moves every piece. Park each piece on its pad.
      </p>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>,
);
