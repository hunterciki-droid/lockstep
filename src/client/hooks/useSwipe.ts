// Touch swipe → move direction. Attach the returned handlers to the board.
import { useEffect, useRef } from 'react';
import type { TouchEvent } from 'react';
import type { Dir } from '../../shared/engine/rules.ts';

const MIN_SWIPE_PX = 24;

export type SwipeHandlers = {
  onTouchStart: (e: TouchEvent<HTMLDivElement>) => void;
  onTouchEnd: (e: TouchEvent<HTMLDivElement>) => void;
};

export function useSwipe(onSwipe: (dir: Dir) => void): SwipeHandlers {
  const start = useRef<{ x: number; y: number } | null>(null);
  const callbackRef = useRef(onSwipe);

  useEffect(() => {
    callbackRef.current = onSwipe;
  });

  return {
    onTouchStart: (e: TouchEvent<HTMLDivElement>) => {
      const touch = e.touches[0];
      if (touch) start.current = { x: touch.clientX, y: touch.clientY };
    },
    onTouchEnd: (e: TouchEvent<HTMLDivElement>) => {
      const touch = e.changedTouches[0];
      const s = start.current;
      start.current = null;
      if (!touch || !s) return;
      const dx = touch.clientX - s.x;
      const dy = touch.clientY - s.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < MIN_SWIPE_PX) return;
      callbackRef.current(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : dy > 0 ? 'D' : 'U');
    },
  };
}
