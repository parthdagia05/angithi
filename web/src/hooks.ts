import { useCallback, useEffect, useRef, useState } from 'react';

/** Poll an async fn every `ms`. Keeps the last good data if a poll fails. */
export function usePoll<T>(fn: () => Promise<T>, ms: number, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState(false);
  const ref = useRef(fn);
  ref.current = fn;
  const run = useCallback(async () => {
    try { setData(await ref.current()); setError(false); } catch { setError(true); }
  }, []);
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
