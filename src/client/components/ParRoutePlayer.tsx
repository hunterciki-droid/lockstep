// Replays the par route step by step on a small board.
import { useEffect, useMemo, useState } from 'react';
import type { PuzzlePublic } from '../../shared/engine/rules.ts';
import { positionsFromLog } from '../lib/replay.ts';
import { Board } from './Board.tsx';

export type ParRoutePlayerProps = {
  puzzle: PuzzlePublic;
  solution: string;
};

const STEP_MS = 450;

export function ParRoutePlayer({ puzzle, solution }: ParRoutePlayerProps) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

  const positions = useMemo(
    () => positionsFromLog(puzzle, solution.slice(0, step)).positions,
    [puzzle, solution, step],
  );

  useEffect(() => {
    if (!playing || step >= solution.length) return;
    const timer = window.setTimeout(() => {
      const next = step + 1;
      setStep(next);
      if (next >= solution.length) setPlaying(false);
    }, STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, step, solution.length]);

  const dirChar = step > 0 ? solution[step - 1] : '';
  const dirName =
    dirChar === 'U' ? 'up' : dirChar === 'R' ? 'right' : dirChar === 'D' ? 'down' : dirChar === 'L' ? 'left' : '';

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="w-full max-w-[260px]">
        <Board puzzle={puzzle} positions={positions} hintDir={null} shake={false} interactive={false} />
      </div>
      <div className="flex items-center gap-3">
        <button
          className="cursor-pointer rounded-full bg-brand px-4 py-1.5 text-sm font-bold text-white"
          onClick={() => {
            if (step >= solution.length) setStep(0);
            setPlaying((p) => !p);
          }}
        >
          {playing ? 'Pause' : step >= solution.length ? 'Replay route' : step === 0 ? 'Play route' : 'Resume'}
        </button>
        <button
          className="cursor-pointer rounded-full border border-ink/20 px-3 py-1.5 text-sm dark:border-white/20"
          onClick={() => {
            setPlaying(false);
            setStep(0);
          }}
        >
          Restart
        </button>
        <span className="text-sm text-ink/60 dark:text-cream/60">
          Step {step}/{solution.length}
          {dirName ? ` · ${dirName}` : ''}
        </span>
      </div>
    </div>
  );
}
