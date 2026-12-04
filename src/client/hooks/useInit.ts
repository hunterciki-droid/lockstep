// Loads /api/init once (and on demand via reload).
import { useCallback, useEffect, useState } from 'react';
import { apiGet } from '../lib/api.ts';
import type { InitResponse } from '../../shared/types/api.ts';

export type InitState = {
  init: InitResponse | null;
  error: string | null;
  reload: () => void;
};

export function useInit(): InitState {
  const [init, setInit] = useState<InitResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    apiGet<InitResponse>('/api/init')
      .then((data) => {
        if (!cancelled) {
          setInit(data);
          setError(null);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Failed to load the puzzle');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  return { init, error, reload };
}
