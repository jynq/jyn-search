import type { Product } from '../data/types';
import type { SearchOptions, SearchResult, SimilarProduct } from '../search/engine';
import type { Mode } from '../search/fusion';
import type { OrderLine, OrderMatch } from '../search/order';

export type Timings = {
  embedMs: number | null;
  lexicalMs: number;
  vectorMs: number;
  fusionMs: number;
  totalMs: number;
};

export type ModeResults = { results: SearchResult[]; total: number; weakMatch: boolean; timings: Timings };

/** `substitutes` belong to the first candidate and are empty when it is in stock. */
export type OrderResult = { line: OrderLine; match: OrderMatch; substitutes: SimilarProduct[] };

export type ProductDetails = { product: Product; similar: SimilarProduct[] };

export type ToWorker =
  | { type: 'init'; baseUrl: string }
  | { type: 'search'; requestId: number; query: string; options: SearchOptions; compare: boolean }
  | { type: 'load-model' }
  | { type: 'match-order'; requestId: number; text: string }
  | { type: 'details'; id: string };

export type FromWorker =
  | { type: 'lexical-ready'; products: number }
  | { type: 'vectors-loading' }
  /** Vectors are ready, but the model needs the user's consent to a large download. */
  | { type: 'model-idle' }
  | { type: 'model-progress'; loadedBytes: number; totalBytes: number }
  | { type: 'model-ready'; device: string; loadMs: number }
  | { type: 'model-error'; message: string }
  | { type: 'error'; message: string }
  | { type: 'order'; requestId: number; pending: boolean; results: OrderResult[] }
  | { type: 'details'; id: string; details: ProductDetails | null }
  | {
      type: 'results';
      requestId: number;
      query: string;
      semantic: boolean;
      main: ModeResults;
      compare: Record<Mode, ModeResults> | null;
    };
