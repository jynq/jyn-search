/// <reference lib="webworker" />
import catalog from '../../data/catalog.json';
import type { Product } from '../data/types';
import { buildStores, type EmbeddingsMeta } from '../search/assets';
import { loadEmbedder, type Embedder } from '../search/embedder';
import { SearchEngine, type SearchOptions } from '../search/engine';
import type { Mode } from '../search/fusion';
import { EMBEDDING_MODEL } from '../search/model';
import type { FromWorker, ModeResults, ToWorker } from './protocol';
// Self-host the ONNX Runtime WebAssembly files instead of loading them from a CDN at run time:
// the demo keeps working when a CDN is slow or blocked, and the version always matches the bundle.
import ortMjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';

declare const self: DedicatedWorkerGlobalScope;

const products = catalog as Product[];
let engine: SearchEngine = new SearchEngine(products, null);
let embedder: Embedder | null = null;
const queryCache = new Map<string, Float32Array>();

const post = (msg: FromWorker) => self.postMessage(msg);

async function init(baseUrl: string) {
  // 1. Lexical search works immediately, before any download.
  post({ type: 'lexical-ready', products: products.length });

  // 2. Precomputed product vectors (~0.5 MB).
  try {
    const [meta, productBytes, sentenceBytes] = await Promise.all([
      fetch(`${baseUrl}data/embeddings.meta.json`).then((r) => r.json() as Promise<EmbeddingsMeta>),
      fetch(`${baseUrl}data/products.bin`).then((r) => r.arrayBuffer()),
      fetch(`${baseUrl}data/sentences.bin`).then((r) => r.arrayBuffer()),
    ]);
    if (meta.model !== EMBEDDING_MODEL.id || meta.dtype !== EMBEDDING_MODEL.dtype) {
      throw new Error(`Vectors were built with ${meta.model} (${meta.dtype}), the app uses ${EMBEDDING_MODEL.id}. Run npm run embed.`);
    }
    const { vectors, sentences } = buildStores(products, meta, productBytes, sentenceBytes);
    engine = new SearchEngine(products, vectors, sentences);
  } catch (e) {
    post({ type: 'model-error', message: `Could not load product vectors: ${(e as Error).message}` });
    return;
  }

  // 3. The model itself (~200 MB on first visit, then from the browser cache).
  const t0 = performance.now();
  const { env } = await import('@huggingface/transformers');
  const wasm = env.backends.onnx.wasm;
  if (wasm) wasm.wasmPaths = { mjs: new URL(ortMjsUrl, self.location.href).href, wasm: new URL(ortWasmUrl, self.location.href).href };
  const files = new Map<string, { loaded: number; total: number }>();
  const hasWebGpu = 'gpu' in navigator && !!(await (navigator as Navigator & { gpu: { requestAdapter(): Promise<unknown> } }).gpu.requestAdapter().catch(() => null));
  const onProgress = (p: { file?: string; status: string; loaded?: number; total?: number }) => {
    if (p.status !== 'progress' || !p.file) return;
    files.set(p.file, { loaded: p.loaded ?? 0, total: p.total ?? 0 });
    let loaded = 0;
    let total = 0;
    for (const f of files.values()) {
      loaded += f.loaded;
      total += f.total;
    }
    post({ type: 'model-progress', loadedBytes: loaded, totalBytes: total, file: p.file });
  };
  try {
    embedder = await loadEmbedder({ device: hasWebGpu ? 'webgpu' : 'wasm', onProgress: onProgress as never });
  } catch (e) {
    if (hasWebGpu) {
      // Some GPUs advertise WebGPU but fail on real models: fall back to WASM.
      try {
        embedder = await loadEmbedder({ device: 'wasm', onProgress: onProgress as never });
      } catch (e2) {
        post({ type: 'model-error', message: (e2 as Error).message });
        return;
      }
    } else {
      post({ type: 'model-error', message: (e as Error).message });
      return;
    }
  }
  // Warm-up: the first inference compiles kernels and is much slower than the rest.
  await embedder.embed(['rozgrzewka'], 'query');
  post({ type: 'model-ready', device: embedder.device, loadMs: performance.now() - t0 });
}

async function embedQuery(query: string): Promise<{ vector: Float32Array | null; ms: number | null }> {
  const key = query.trim().toLowerCase();
  if (!embedder || !engine.hasVectors || !key) return { vector: null, ms: null };
  const cached = queryCache.get(key);
  if (cached) return { vector: cached, ms: 0 };
  const t0 = performance.now();
  const [vector] = await embedder.embed([query], 'query');
  const ms = performance.now() - t0;
  queryCache.set(key, vector);
  if (queryCache.size > 200) queryCache.delete(queryCache.keys().next().value!);
  return { vector, ms };
}

function run(query: string, vector: Float32Array | null, embedMs: number | null, options: SearchOptions): ModeResults {
  const t0 = performance.now();
  const res = engine.search(query, vector, options);
  return {
    results: res.results,
    total: res.total,
    timings: { embedMs, ...res.timings, totalMs: (embedMs ?? 0) + performance.now() - t0 },
  };
}

let latestRequest = 0;

self.onmessage = async (ev: MessageEvent<ToWorker>) => {
  const msg = ev.data;
  try {
    if (msg.type === 'init') {
      await init(msg.baseUrl);
      return;
    }
    if (msg.type === 'search') {
      latestRequest = msg.requestId;
      const { vector, ms } = await embedQuery(msg.query);
      // A newer query arrived while we were embedding: skip the stale one.
      if (msg.requestId !== latestRequest) return;
      const main = run(msg.query, vector, ms, msg.options);
      const compare = msg.compare
        ? (Object.fromEntries(
            (['lexical', 'semantic', 'hybrid'] as Mode[]).map((mode) => [mode, run(msg.query, vector, ms, { ...msg.options, mode })]),
          ) as Record<Mode, ModeResults>)
        : null;
      post({ type: 'results', requestId: msg.requestId, query: msg.query, semantic: vector != null, main, compare });
    }
  } catch (e) {
    post({ type: 'error', message: (e as Error).message });
  }
};
