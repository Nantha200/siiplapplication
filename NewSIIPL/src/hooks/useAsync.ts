import { DependencyList, useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, toApiError } from '../api/errors';
import { networkManager } from '../utils/network';
import { publicCache } from '../utils/cache';

export interface AsyncState<T> {
  data: T | undefined;
  error: ApiError | undefined;
  loading: boolean;
  /** Re-runs the request (used by "Retry" buttons and pull-to-refresh). */
  reload: () => void;
}

export interface UseAsyncOptions<T> {
  /** Optional cache key for Stale-While-Revalidate (SWR) instant rendering. */
  cacheKey?: string;
  /** Optional initial data to render before the loader runs. */
  initialData?: T;
  /** Time to live in ms for cached results. */
  ttlMs?: number;
}

/**
 * Runs an async loader on mount / when `deps` change and exposes
 * loading / error / data / reload. Ignores results from stale runs and from
 * unmounted screens. Automatically recovers and reloads when network reconnects.
 *
 * Supports Stale-While-Revalidate (SWR):
 * When `cacheKey` or `initialData` is provided, cached data is displayed
 * immediately (0ms render time, no spinner), and revalidated silently in the background.
 */
export function useAsync<T>(
  loader: () => Promise<T>,
  deps: DependencyList = [],
  options?: UseAsyncOptions<T>,
): AsyncState<T> {
  const cacheKey = options?.cacheKey;
  const initialData = options?.initialData;

  const getCachedValue = (): T | undefined => {
    if (initialData !== undefined) return initialData;
    if (cacheKey) {
      const cached = publicCache.get<T>(cacheKey, { allowStale: true });
      if (cached?.data !== undefined) return cached.data;
    }
    return undefined;
  };

  const cachedStart = getCachedValue();
  const [data, setData] = useState<T | undefined>(cachedStart);
  const [error, setError] = useState<ApiError | undefined>(undefined);
  const [loading, setLoading] = useState(cachedStart === undefined);
  const [tick, setTick] = useState(0);
  const runId = useRef(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    const id = ++runId.current;
    const existing = cacheKey ? publicCache.get<T>(cacheKey, { allowStale: true })?.data : undefined;

    // Only trigger full loading spinner if we have NO data to show
    if (existing === undefined && data === undefined) {
      setLoading(true);
    }
    setError(undefined);

    loaderRef
      .current()
      .then(result => {
        if (runId.current === id) {
          setData(result);
          if (cacheKey && result !== undefined && result !== null) {
            publicCache.set(cacheKey, result, options?.ttlMs);
          }
        }
      })
      .catch(err => {
        if (runId.current === id) {
          setError(toApiError(err));
        }
      })
      .finally(() => {
        if (runId.current === id) setLoading(false);
      });
    return () => {
      runId.current += 1; // invalidates the in-flight run
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, cacheKey]);

  const reload = useCallback(() => setTick(t => t + 1), []);

  // Automatically recover and re-fetch fresh data when network connection is restored
  useEffect(() => {
    return networkManager.onReconnect(() => {
      reload();
    });
  }, [reload]);

  return { data, error, loading, reload };
}
