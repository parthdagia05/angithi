import { useCallback, useEffect, useRef, useState } from 'react';

// Last good result per key, so the next screen can draw straight away instead of flashing "Loading…".
const cache = new Map<string, unknown>();

/** Poll an async fn every `ms`. Keeps the last good data if a poll fails. Pass `key` to share the last result across screens. */
export function usePoll<T>(fn: () => Promise<T>, ms: number, deps: unknown[] = [], key?: string) {
  const [data, setData] = useState<T | null>(() => (key ? ((cache.get(key) as T | undefined) ?? null) : null));
  const [error, setError] = useState(false);
  const ref = useRef(fn);
  ref.current = fn;
  const run = useCallback(async () => {
    try { const v = await ref.current(); if (key) cache.set(key, v); setData(v); setError(false); } catch { setError(true); }
  }, [key]);
  // A different key means different data (another room or range): never show the previous one's result.
  useEffect(() => { if (key) setData((cache.get(key) as T | undefined) ?? null); }, [key]);
  useEffect(() => {
    run();
    const id = setInterval(run, ms);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms, run, ...deps]);
  return { data, error, reload: run };
}

export function useNow(ms = 1000) {
  const [n, setN] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setN(Date.now()), ms); return () => clearInterval(id); }, [ms]);
  return n;
}
