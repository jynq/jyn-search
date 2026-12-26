import { useCallback, useEffect, useReducer, useRef } from 'react';
import { DEFAULT_OPTIONS, type SearchOptions } from '../search/engine';
import { type Filters, isEmptyFilters } from '../search/filters';
import type { Mode } from '../search/fusion';
import type { FromWorker, ModeResults, OrderResult, ProductDetails, ToWorker } from '../worker/protocol';

export type ViewMode = Mode | 'compare';

export type ModelState =
  | { status: 'vectors' }
  | { status: 'idle' }
  | { status: 'downloading'; loadedBytes: number; totalBytes: number }
  | { status: 'ready'; device: string; loadMs: number }
  | { status: 'error'; message: string };

type State = {
  catalogSize: number | null;
  model: ModelState;
  semantic: boolean;
  main: ModeResults | null;
  compare: Record<Mode, ModeResults> | null;
  error: string | null;
  order: { results: OrderResult[]; pending: boolean };
  /** `data` is null for a product that does not exist, e.g. from an old link. */
  details: { id: string; data: ProductDetails | null } | null;
};

const initial: State = {
  catalogSize: null,
  model: { status: 'vectors' },
  semantic: false,
  main: null,
  compare: null,
  error: null,
  order: { results: [], pending: false },
  details: null,
};

type Action = FromWorker | { type: 'clear' };

function reducer(state: State, msg: Action): State {
  switch (msg.type) {
    case 'lexical-ready':
      return { ...state, catalogSize: msg.products };
    case 'vectors-loading':
      return { ...state, model: { status: 'vectors' } };
    case 'model-idle':
      return { ...state, model: { status: 'idle' } };
    case 'model-progress':
      return { ...state, model: { status: 'downloading', loadedBytes: msg.loadedBytes, totalBytes: msg.totalBytes } };
    case 'model-ready':
      return { ...state, model: { status: 'ready', device: msg.device, loadMs: msg.loadMs } };
    case 'model-error':
      return { ...state, model: { status: 'error', message: msg.message } };
    case 'error':
      return { ...state, error: msg.message, order: { ...state.order, pending: false } };
    case 'results':
      return { ...state, semantic: msg.semantic, main: msg.main, compare: msg.compare, error: null };
    case 'order':
      return { ...state, order: { results: msg.results, pending: msg.pending } };
    case 'details':
      return { ...state, details: { id: msg.id, data: msg.details } };
    case 'clear':
      return { ...state, main: null, compare: null };
  }
}

const DEBOUNCE_MS = 150;

/** Requests carry an increasing id: the worker drops stale ones and late answers are ignored here. */
export function useSearch(query: string, view: ViewMode, vectorWeight: number, filters: Filters, orderText: string, productId: string | null) {
  const [state, dispatch] = useReducer(reducer, initial);
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);
  const orderRef = useRef(0);

  useEffect(() => {
    const worker = new Worker(new URL('../worker/search.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    worker.onmessage = (ev: MessageEvent<FromWorker>) => {
      const msg = ev.data;
      if (msg.type === 'results' && msg.requestId !== requestRef.current) return;
      if (msg.type === 'order' && msg.requestId !== orderRef.current) return;
      dispatch(msg);
    };
    worker.onerror = (ev) => dispatch({ type: 'error', message: ev.message || 'The search worker could not start.' });
    worker.postMessage({ type: 'init', baseUrl: import.meta.env.BASE_URL } satisfies ToWorker);
    return () => worker.terminate();
  }, []);

  const modelReady = state.model.status === 'ready';
  // Substitutes need only the product vectors, which arrive long before the model.
  const vectorsReady = state.model.status !== 'vectors';
  const catalogReady = state.catalogSize != null;

  useEffect(() => {
    const worker = workerRef.current;
    if (!worker || !catalogReady) return;
    if (!query.trim() && isEmptyFilters(filters)) {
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
    // vectorsReady and modelReady re-run the current query once more of the engine is available.
  }, [query, view, vectorWeight, filters, catalogReady, vectorsReady, modelReady]);

  useEffect(() => {
    if (!catalogReady) return;
    const handle = setTimeout(() => {
      const requestId = ++orderRef.current;
      workerRef.current?.postMessage({ type: 'match-order', requestId, text: orderText } satisfies ToWorker);
    }, DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [orderText, catalogReady, vectorsReady, modelReady]);

  useEffect(() => {
    if (productId && vectorsReady) workerRef.current?.postMessage({ type: 'details', id: productId } satisfies ToWorker);
  }, [productId, vectorsReady]);

  const loadModel = useCallback(() => workerRef.current?.postMessage({ type: 'load-model' } satisfies ToWorker), []);

  return { ...state, loadModel };
}
