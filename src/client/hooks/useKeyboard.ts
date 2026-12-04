// Keyboard controls: arrows / WASD to move, Z undo, X reset, H hint.
import { useEffect, useRef } from 'react';
import type { Dir } from '../../shared/engine/rules.ts';

export type KeyboardHandlers = {
  onMove: (dir: Dir) => void;
  onUndo: () => void;
  onReset: () => void;
  onHint: () => void;
};

export function useKeyboard(handlers: KeyboardHandlers): void {
  const handlersRef = useRef(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') {
        e.preventDefault();
        handlersRef.current.onMove('U');
      } else if (k === 'arrowright' || k === 'd') {
        e.preventDefault();
        handlersRef.current.onMove('R');
      } else if (k === 'arrowdown' || k === 's') {
        e.preventDefault();
        handlersRef.current.onMove('D');
      } else if (k === 'arrowleft' || k === 'a') {
        e.preventDefault();
        handlersRef.current.onMove('L');
      } else if (k === 'z') {
        handlersRef.current.onUndo();
      } else if (k === 'x') {
        handlersRef.current.onReset();
      } else if (k === 'h') {
        handlersRef.current.onHint();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
