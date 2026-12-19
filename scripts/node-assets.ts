import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { EvalQuery, Product } from '../src/data/types';
import { buildStores, type EmbeddingsMeta } from '../src/search/assets';
import { SearchEngine } from '../src/search/engine';
import { EMBEDDING_MODEL } from '../src/search/model';
import { decodeVectors } from '../src/search/vector';

export const ROOT = resolve(import.meta.dirname, '..');
export const PATHS = {
  catalog: resolve(ROOT, 'data/catalog.json'),
  queries: resolve(ROOT, 'data/eval-queries.json'),
  productsBin: resolve(ROOT, 'public/data/products.bin'),
  sentencesBin: resolve(ROOT, 'public/data/sentences.bin'),
  meta: resolve(ROOT, 'public/data/embeddings.meta.json'),
  queryBin: resolve(ROOT, 'tests/fixtures/queries.bin'),
  queryMeta: resolve(ROOT, 'tests/fixtures/queries.meta.json'),
};

export const readJson = <T>(p: string): T => JSON.parse(readFileSync(p, 'utf8')) as T;

export const loadCatalog = () => readJson<Product[]>(PATHS.catalog);
export const loadQueries = () => readJson<EvalQuery[]>(PATHS.queries);

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);

export function loadEngine(): SearchEngine {
  const products = loadCatalog();
  if (!existsSync(PATHS.meta)) throw new Error('No embeddings found. Run `npm run embed` first.');
  const meta = readJson<EmbeddingsMeta>(PATHS.meta);
  const { vectors, sentences } = buildStores(products, meta, readFileSync(PATHS.productsBin), readFileSync(PATHS.sentencesBin));
  return new SearchEngine(products, vectors, sentences);
}

export type QueryFixtureMeta = { model: string; queries: string[] };

/** Precomputed query vectors, so tests never download the model. */
export function loadQueryVectors(queries: EvalQuery[]): Float32Array[] | null {
  if (!existsSync(PATHS.queryMeta)) return null;
  const meta = readJson<QueryFixtureMeta>(PATHS.queryMeta);
  if (meta.queries.length !== queries.length || meta.queries.some((q, i) => q !== queries[i].q)) return null;
  if (meta.model !== EMBEDDING_MODEL.id) return null;
  const store = decodeVectors(readFileSync(PATHS.queryBin), EMBEDDING_MODEL.dim);
  return queries.map((_, i) => store.data.slice(i * store.dim, (i + 1) * store.dim));
}
