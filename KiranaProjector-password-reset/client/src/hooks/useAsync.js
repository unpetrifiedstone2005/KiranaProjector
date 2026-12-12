import { useCallback, useEffect, useState } from 'react';

/**
 * Runs an async function whenever `deps` change and tracks { data, loading, error }.
 *
 * - Stale-response guard: if deps change while a request is in flight, the old
 *   response is ignored (`cancelled` flag), so fast filter changes can't show
 *   results for an outdated query.
 * - Previous data is kept during a reload, so tables don't flash empty.
 * - `reload()` re-runs on demand, e.g. after a mutation.
 */
export function useAsync(asyncFn, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));

    asyncFn()
      .then((data) => !cancelled && setState({ data, loading: false, error: null }))
      .catch((error) => !cancelled && setState((s) => ({ ...s, loading: false, error })));

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  return { ...state, reload };
}
