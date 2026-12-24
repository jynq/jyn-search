import { useCallback, useEffect, useState } from 'react';
import { parseUrl, toUrl, type UrlState } from './urlState';

/** Keeps the view in the address bar, so a refresh or a shared link restores it. */
export function useUrlState() {
  const [state, setState] = useState<UrlState>(() => parseUrl(location.search));

  useEffect(() => {
    const url = toUrl(state);
    if (url === location.search) return;
    // Opening a tab or a product is a step the Back button should undo; typing is not.
    const shown = parseUrl(location.search);
    const isStep = shown.tab !== state.tab || shown.product !== state.product;
    history[isStep ? 'pushState' : 'replaceState'](null, '', url || location.pathname);
  }, [state]);

  useEffect(() => {
    const onPop = () => setState(parseUrl(location.search));
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);

  const update = useCallback((patch: Partial<UrlState>) => setState((s) => ({ ...s, ...patch })), []);
  return [state, update] as const;
}
