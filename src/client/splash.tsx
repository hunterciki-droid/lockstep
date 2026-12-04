import './index.css';

import { navigateTo, requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { SplashResponse } from '../shared/types/api.ts';
import { apiGet } from './lib/api.ts';
import { MiniBoard } from './components/MiniBoard.tsx';

export const Splash = () => {
  const [data, setData] = useState<SplashResponse | null>(null);
  const [error, setError] = useState(false);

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

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-paper p-4 text-ink dark:bg-night dark:text-cream">
      <h1 className="text-2xl font-bold tracking-tight">
        Lockstep <span className="text-brand">#Daily</span>
      </h1>
      {!data && !error && <p className="text-sm text-ink/60 dark:text-cream/60">Loading today’s puzzle…</p>}
      {error && (
        <p className="text-center text-sm text-ink/70 dark:text-cream/70">
          Couldn’t load today’s puzzle — tap Play and try again in the game view.
        </p>
      )}
      {data && (
        <>
          <MiniBoard blocks={data.blocks} tokens={data.tokens} />
          <p className="text-center text-base font-bold">
            Lockstep #{data.puzzleNo} · {data.label} · Par {data.par}
          </p>
          <p className="text-center text-sm text-ink/70 dark:text-cream/70">
            {data.stats.started} playing · {data.stats.solvedPct}% solved
            {data.first ? ` · first to par: u/${data.first.username}` : ''}
          </p>
          {data.me && data.me.status !== 'new' && (
            <p className="text-center text-sm">
              {data.me.status === 'solved'
                ? `You solved it in ${data.me.score} ★${data.me.stars ?? 0}`
                : 'You gave up on this one'}{' '}
              · 🔥 {data.me.streak} day streak
            </p>
          )}
          {data.me && data.me.status === 'new' && data.me.streak > 0 && (
            <p className="text-center text-sm">
              🔥 {data.me.streak} day streak{data.me.atRisk ? ' — solve today or it ends' : ''}
            </p>
          )}
          {data.mode === 'archive' && data.todayPostUrl && (
            <button
              className="cursor-pointer text-sm font-bold text-royal underline dark:text-sun"
              onClick={() => navigateTo(data.todayPostUrl ?? '')}
            >
              This is an older puzzle — play today’s →
            </button>
          )}
        </>
      )}
      <button
        className="mt-1 cursor-pointer rounded-full bg-brand px-8 py-3 text-base font-bold text-white shadow-md"
        onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
      >
        Play
      </button>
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
