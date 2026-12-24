import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { EvalNoMatch, EvalOrderLine, EvalQuery, Product } from '../src/data/types';
import { buildStores, type EmbeddingsMeta } from '../src/search/assets';
import { SearchEngine } from '../src/search/engine';
import { EMBEDDING_MODEL } from '../src/search/model';
import { parseOrder } from '../src/search/order';
import { decodeVectors } from '../src/search/vector';

export const ROOT = resolve(import.meta.dirname, '..');
export const PATHS = {
  catalog: resolve(ROOT, 'data/catalog.json'),
  queries: resolve(ROOT, 'data/eval-queries.json'),
  orders: resolve(ROOT, 'data/eval-orders.json'),
  noMatch: resolve(ROOT, 'data/eval-no-match.json'),
  report: resolve(ROOT, 'data/eval-report.json'),
  productsBin: resolve(ROOT, 'public/data/products.bin'),
  sentencesBin: resolve(ROOT, 'public/data/sentences.bin'),
  meta: resolve(ROOT, 'public/data/embeddings.meta.json'),
  queryBin: resolve(ROOT, 'tests/fixtures/queries.bin'),
  queryMeta: resolve(ROOT, 'tests/fixtures/queries.meta.json'),
};

export const readJson = <T>(p: string): T => JSON.parse(readFileSync(p, 'utf8')) as T;

export const loadCatalog = () => readJson<Product[]>(PATHS.catalog);
export const loadQueries = () => readJson<EvalQuery[]>(PATHS.queries);
export const loadOrders = () => readJson<EvalOrderLine[]>(PATHS.orders);
export const loadNoMatch = () => readJson<EvalNoMatch[]>(PATHS.noMatch);

/** Every text the evals embed. Order lines are embedded without their quantity, as in the app. */
export function evalTexts(): string[] {
  const orders = loadOrders().map((o) => parseOrder(o.line)[0].query);
  return [...new Set([...loadQueries().map((q) => q.q), ...orders, ...loadNoMatch().map((q) => q.q)])];
}

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);

export function loadEngine(): SearchEngine {
  const products = loadCatalog();
  if (!existsSync(PATHS.meta)) throw new Error('No embeddings found. Run `npm run embed` first.');
  const meta = readJson<EmbeddingsMeta>(PATHS.meta);
  const { vectors, sentences } = buildStores(products, meta, readFileSync(PATHS.productsBin), readFileSync(PATHS.sentencesBin));
  return new SearchEngine(products, vectors, sentences);
}

export type QueryFixtureMeta = { model: string; queries: string[] };

/** Precomputed query vectors by text, so tests never download the model. Null if the fixtures are stale. */
export function loadEvalVectors(): Map<string, Float32Array> | null {
  if (!existsSync(PATHS.queryMeta)) return null;
  const meta = readJson<QueryFixtureMeta>(PATHS.queryMeta);
  if (meta.model !== EMBEDDING_MODEL.id) return null;
  const store = decodeVectors(readFileSync(PATHS.queryBin), EMBEDDING_MODEL.dim);
  const vectors = new Map(meta.queries.map((q, i) => [q, store.data.slice(i * store.dim, (i + 1) * store.dim)]));
  return evalTexts().every((t) => vectors.has(t)) ? vectors : null;
}

export function loadQueryVectors(queries: EvalQuery[]): Float32Array[] | null {
  const vectors = loadEvalVectors();
  return vectors && queries.map((q) => vectors.get(q.q)!);
}
