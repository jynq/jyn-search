/// <reference lib="webworker" />
import type { ProgressInfo } from '@huggingface/transformers';
// Bundled instead of fetched from a CDN at run time: the demo keeps working when a CDN
// is slow or blocked, and the runtime version always matches the bundle.
import ortMjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import catalog from '../../data/catalog.json';
import type { Product } from '../data/types';
import { buildStores, type EmbeddingsMeta } from '../search/assets';
import { type Device, type Embedder, loadEmbedder } from '../search/embedder';
import { SearchEngine, type SearchOptions } from '../search/engine';
import { MODES, type Mode } from '../search/fusion';
import { EMBEDDING_MODEL } from '../search/model';
import { matchOrderLine, parseOrder, type OrderLine } from '../search/order';
import type { FromWorker, ModeResults, OrderResult, ToWorker } from './protocol';

declare const self: DedicatedWorkerGlobalScope;

const QUERY_CACHE_SIZE = 200;

const products = catalog as Product[];
let engine = new SearchEngine(products, null);
let embedder: Embedder | null = null;
let latestRequest = 0;
let latestOrder = 0;
let modelRequested = false;
/** The ONNX session runs one inference at a time, and a search can arrive while an order is being matched. */
let embedding: Promise<unknown> = Promise.resolve();
const queryCache = new Map<string, Float32Array>();

const post = (msg: FromWorker) => self.postMessage(msg);

async function loadVectors(baseUrl: string): Promise<SearchEngine> {
  const [meta, productBytes, sentenceBytes] = await Promise.all([
    fetch(`${baseUrl}data/embeddings.meta.json`).then((r) => r.json() as Promise<EmbeddingsMeta>),
    fetch(`${baseUrl}data/products.bin`).then((r) => r.arrayBuffer()),
    fetch(`${baseUrl}data/sentences.bin`).then((r) => r.arrayBuffer()),
  ]);
  if (meta.model !== EMBEDDING_MODEL.id || meta.dtype !== EMBEDDING_MODEL.dtype) {
    throw new Error(`Vectors were built with ${meta.model} (${meta.dtype}), the app uses ${EMBEDDING_MODEL.id}. Run npm run embed.`);
  }
  const { vectors, sentences } = buildStores(products, meta, productBytes, sentenceBytes);
  return new SearchEngine(products, vectors, sentences);
}

async function hasWebGpu(): Promise<boolean> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  return !!(await gpu?.requestAdapter().catch(() => null));
}

async function loadModel(): Promise<Embedder> {
  const { env } = await import('@huggingface/transformers');
  if (env.backends.onnx.wasm) {
    env.backends.onnx.wasm.wasmPaths = {
      mjs: new URL(ortMjsUrl, self.location.href).href,
      wasm: new URL(ortWasmUrl, self.location.href).href,
    };
  }
  const onProgress = (p: ProgressInfo) => {
    if (p.status === 'progress_total') post({ type: 'model-progress', loadedBytes: p.loaded, totalBytes: p.total });
  };

  // Some GPUs advertise WebGPU but fail on real models, so WASM is always the fallback.
  const devices: Device[] = (await hasWebGpu()) ? ['webgpu', 'wasm'] : ['wasm'];
  let lastError: unknown;
  for (const device of devices) {
    try {
      const loaded = await loadEmbedder(device, onProgress);
      // The first inference compiles kernels and is much slower than the rest.
      await loaded.embed(['rozgrzewka'], 'query');
      return loaded;
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

/** Transformers.js keeps downloaded files in the Cache API, so later visits need no question. */
async function isModelCached(): Promise<boolean> {
  try {
    const { env } = await import('@huggingface/transformers');
    if (!(await caches.has(env.cacheKey))) return false;
    const files = await (await caches.open(env.cacheKey)).keys();
    return files.some(({ url }) => url.includes(EMBEDDING_MODEL.id) && url.includes('.onnx_data'));
  } catch {
    return false;
  }
}

async function init(baseUrl: string) {
  post({ type: 'lexical-ready', products: products.length });
  try {
    engine = await loadVectors(baseUrl);
  } catch (e) {
    post({ type: 'model-error', message: `Could not load product vectors: ${(e as Error).message}` });
    return;
  }
  post({ type: 'model-idle' });
  if (await isModelCached()) await startModel();
}

async function startModel() {
  if (modelRequested || !engine.hasVectors) return;
  modelRequested = true;
  post({ type: 'model-progress', loadedBytes: 0, totalBytes: 0 });
  const t0 = performance.now();
  try {
    embedder = await loadModel();
    post({ type: 'model-ready', device: embedder.device, loadMs: performance.now() - t0 });
  } catch (e) {
    modelRequested = false;
    post({ type: 'model-error', message: (e as Error).message });
  }
}

async function embedQuery(query: string): Promise<{ vector: Float32Array | null; ms: number | null }> {
  const key = query.trim().toLowerCase();
  if (!embedder || !engine.hasVectors || !key) return { vector: null, ms: null };
  const cached = queryCache.get(key);
  if (cached) return { vector: cached, ms: 0 };
  const { embed } = embedder;
  await embedding;
  const t0 = performance.now();
  const run = embed([query], 'query');
  embedding = run.catch(() => null);
  const [vector] = await run;
  queryCache.set(key, vector);
  if (queryCache.size > QUERY_CACHE_SIZE) queryCache.delete(queryCache.keys().next().value!);
  return { vector, ms: performance.now() - t0 };
}

function run(query: string, vector: Float32Array | null, embedMs: number | null, options: SearchOptions): ModeResults {
  const res = engine.search(query, vector, options);
  const { lexicalMs, vectorMs, fusionMs } = res.timings;
  return {
    results: res.results,
    total: res.total,
    weakMatch: res.weakMatch,
    timings: { ...res.timings, embedMs, totalMs: (embedMs ?? 0) + lexicalMs + vectorMs + fusionMs },
  };
}

async function search(msg: Extract<ToWorker, { type: 'search' }>) {
  latestRequest = msg.requestId;
  const { vector, ms } = await embedQuery(msg.query);
  if (msg.requestId !== latestRequest) return;

  const main = run(msg.query, vector, ms, msg.options);
  const compare = msg.compare
    ? (Object.fromEntries(MODES.map((mode) => [mode, run(msg.query, vector, ms, { ...msg.options, mode })])) as Record<Mode, ModeResults>)
    : null;
  post({ type: 'results', requestId: msg.requestId, query: msg.query, semantic: vector != null, main, compare });
}

function matchLine(line: OrderLine, vector: Float32Array | null): OrderResult {
  const match = matchOrderLine(engine, line, vector);
  const [top] = match.candidates;
  const substitutes = top && top.stock !== 'available' ? engine.similar(top.id, { availableOnly: true }) : [];
  return { line, match, substitutes };
}

/** Answers at once with keyword matches, then refines them line by line with the model. */
async function matchOrder({ requestId, text }: Extract<ToWorker, { type: 'match-order' }>) {
  latestOrder = requestId;
  const lines = parseOrder(text);
  const results = lines.map((line) => matchLine(line, null));
  post({ type: 'order', requestId, pending: embedder != null, results });
  if (!embedder) return;
  for (const [i, line] of lines.entries()) {
    if (results[i].match.status === 'exact') continue;
    const { vector } = await embedQuery(line.query);
    if (requestId !== latestOrder) return;
    results[i] = matchLine(line, vector);
    post({ type: 'order', requestId, pending: true, results });
  }
  post({ type: 'order', requestId, pending: false, results });
}

function details(id: string) {
  const product = engine.findById(id);
  post({ type: 'details', id, details: product && { product, similar: engine.similar(id) } });
}

self.onmessage = async ({ data: msg }: MessageEvent<ToWorker>) => {
  try {
    if (msg.type === 'init') await init(msg.baseUrl);
    else if (msg.type === 'load-model') await startModel();
    else if (msg.type === 'match-order') await matchOrder(msg);
    else if (msg.type === 'details') details(msg.id);
    else await search(msg);
  } catch (e) {
    post({ type: 'error', message: (e as Error).message });
  }
};
