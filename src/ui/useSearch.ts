import { useEffect, useReducer, useRef } from 'react';
import { DEFAULT_OPTIONS, type SearchOptions } from '../search/engine';
import type { Filters } from '../search/filters';
import type { Mode } from '../search/fusion';
import type { FromWorker, ModeResults, ToWorker } from '../worker/protocol';

export type ViewMode = Mode | 'compare';

export type ModelState =
  | { status: 'vectors' }
  | { status: 'downloading'; loadedBytes: number; totalBytes: number }
  | { status: 'ready'; device: string; loadMs: number }
  | { status: 'error'; message: string };

type State = {
  catalogSize: number | null;
  model: ModelState;
  lastQuery: string;
  semantic: boolean;
  main: ModeResults | null;
  compare: Record<Mode, ModeResults> | null;
  error: string | null;
};

const initial: State = {
  catalogSize: null,
  model: { status: 'vectors' },
  lastQuery: '',
  semantic: false,
  main: null,
  compare: null,
  error: null,
};

type Action = FromWorker | { type: 'clear' };

function reducer(state: State, msg: Action): State {
  switch (msg.type) {
    case 'lexical-ready':
      return { ...state, catalogSize: msg.products };
    case 'model-progress':
      return { ...state, model: { status: 'downloading', loadedBytes: msg.loadedBytes, totalBytes: msg.totalBytes } };
    case 'model-ready':
      return { ...state, model: { status: 'ready', device: msg.device, loadMs: msg.loadMs } };
    case 'model-error':
      return { ...state, model: { status: 'error', message: msg.message } };
    case 'error':
      return { ...state, error: msg.message };
    case 'results':
      return { ...state, lastQuery: msg.query, semantic: msg.semantic, main: msg.main, compare: msg.compare, error: null };
    case 'clear':
      return { ...state, lastQuery: '', main: null, compare: null };
  }
}

const DEBOUNCE_MS = 150;

/**
 * Owns the search Web Worker. Every query gets an increasing request id; the worker
 * drops stale ones and the UI ignores late answers, so fast typing never shows old results.
 */
export function useSearch(query: string, view: ViewMode, vectorWeight: number, filters: Filters) {
  const [state, dispatch] = useReducer(reducer, initial);
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    const worker = new Worker(new URL('../worker/search.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    worker.onmessage = (ev: MessageEvent<FromWorker>) => {
      const msg = ev.data;
      if (msg.type === 'results' && msg.requestId !== requestRef.current) return;
      dispatch(msg);
    };
    worker.postMessage({ type: 'init', baseUrl: import.meta.env.BASE_URL } satisfies ToWorker);
    return () => worker.terminate();
  }, []);

  const modelReady = state.model.status === 'ready';
  const catalogReady = state.catalogSize != null;

  useEffect(() => {
    const worker = workerRef.current;
    if (!worker || !catalogReady) return;
    if (!query.trim()) {
      requestRef.current++;
      dispatch({ type: 'clear' });
      return;
    }
    const handle = setTimeout(() => {
      const requestId = ++requestRef.current;
      const options: SearchOptions = {
        ...DEFAULT_OPTIONS,
        mode: view === 'compare' ? 'hybrid' : view,
        vectorWeight,
        filters,
      };
      worker.postMessage({ type: 'search', requestId, query, options, compare: view === 'compare' } satisfies ToWorker);
    }, DEBOUNCE_MS);
    return () => clearTimeout(handle);
    // modelReady re-runs the current query once semantic search becomes available.
  }, [query, view, vectorWeight, filters, catalogReady, modelReady]);

  return state;
}
