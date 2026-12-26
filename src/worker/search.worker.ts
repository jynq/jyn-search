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
import { createQueryEmbedder } from '../search/queryEmbedder';
import type { FromWorker, ModeResults, OrderResult, ToWorker } from './protocol';

declare const self: DedicatedWorkerGlobalScope;

const products = catalog as Product[];
let engine = new SearchEngine(products, null);
let embedQuery: ReturnType<typeof createQueryEmbedder> | null = null;
let baseUrl = '/';
let latestRequest = 0;
let latestOrder = 0;
let modelRequested = false;

const post = (msg: FromWorker) => self.postMessage(msg);

async function fetchData(file: string): Promise<Response> {
  const response = await fetch(`${baseUrl}data/${file}`);
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  return response;
}

async function loadVectors(): Promise<SearchEngine> {
  const [meta, productBytes, sentenceBytes] = await Promise.all([
    fetchData('embeddings.meta.json').then((r) => r.json() as Promise<EmbeddingsMeta>),
    fetchData('products.bin').then((r) => r.arrayBuffer()),
    fetchData('sentences.bin').then((r) => r.arrayBuffer()),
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
      await loaded.embed(['warm-up'], 'query');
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

async function prepareSemantic() {
  post({ type: 'vectors-loading' });
  try {
    engine = await loadVectors();
  } catch (e) {
    post({ type: 'model-error', message: `Could not load product vectors: ${(e as Error).message}` });
    return;
  }
  post({ type: 'model-idle' });
  if (await isModelCached()) await startModel();
}

async function startModel() {
  if (modelRequested) return;
  modelRequested = true;
  post({ type: 'model-progress', loadedBytes: 0, totalBytes: 0 });
  const t0 = performance.now();
  try {
    const { device, embed } = await loadModel();
    embedQuery = createQueryEmbedder(async (query) => (await embed([query], 'query'))[0]);
    post({ type: 'model-ready', device, loadMs: performance.now() - t0 });
  } catch (e) {
    modelRequested = false;
    post({ type: 'model-error', message: (e as Error).message });
  }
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
  const isStale = () => msg.requestId !== latestRequest;
  const embedded = msg.query.trim() && embedQuery ? await embedQuery(msg.query, isStale) : null;
  if (isStale()) return;

  const vector = embedded?.vector ?? null;
  const ms = embedded?.ms ?? null;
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
  post({ type: 'order', requestId, pending: embedQuery != null, results });
  if (!embedQuery) return;
  const isStale = () => requestId !== latestOrder;
  for (const [i, line] of lines.entries()) {
    if (results[i].match.status === 'exact') continue;
    const embedded = await embedQuery(line.query, isStale);
    if (isStale()) return;
    results[i] = matchLine(line, embedded?.vector ?? null);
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
    if (msg.type === 'init') {
      baseUrl = msg.baseUrl;
      post({ type: 'lexical-ready', products: products.length });
      await prepareSemantic();
    } else if (msg.type === 'load-model') await (engine.hasVectors ? startModel() : prepareSemantic());
    else if (msg.type === 'match-order') await matchOrder(msg);
    else if (msg.type === 'details') details(msg.id);
    else await search(msg);
  } catch (e) {
    post({ type: 'error', message: (e as Error).message });
  }
};
