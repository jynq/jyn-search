import type { SearchOptions, SearchResult } from '../search/engine';
import type { Mode } from '../search/fusion';

export type Timings = {
  embedMs: number | null;
  lexicalMs: number;
  vectorMs: number;
  fusionMs: number;
  totalMs: number;
};

export type ModeResults = { results: SearchResult[]; total: number; timings: Timings };

export type ToWorker =
  | { type: 'init'; baseUrl: string }
  | { type: 'search'; requestId: number; query: string; options: SearchOptions; compare: boolean };

export type FromWorker =
  | { type: 'lexical-ready'; products: number }
  | { type: 'model-progress'; loadedBytes: number; totalBytes: number; file: string | null }
  | { type: 'model-ready'; device: string; loadMs: number }
  | { type: 'model-error'; message: string }
  | { type: 'error'; message: string }
  | {
      type: 'results';
      requestId: number;
      query: string;
      /** Whether the query vector was available (false while the model is still loading). */
      semantic: boolean;
      main: ModeResults;
      /** Present when compare mode was requested. */
      compare: Record<Mode, ModeResults> | null;
    };
