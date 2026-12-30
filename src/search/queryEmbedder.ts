export type EmbeddedQuery = { vector: Float32Array; ms: number };

const CACHE_SIZE = 200;

/** A new task lets newer queries in between blocking WASM inferences. */
const readMessages = () => new Promise<void>((resolve) => setTimeout(resolve));

/** The ONNX session runs one inference at a time; stale queries are skipped. */
export function createQueryEmbedder(embed: (query: string) => Promise<Float32Array>) {
  const cache = new Map<string, Float32Array>();
  let queue: Promise<unknown> = Promise.resolve();

  return async (query: string, isStale: () => boolean): Promise<EmbeddedQuery | null> => {
    const key = query.trim().toLowerCase();
    const fromCache = (): EmbeddedQuery | null => {
      const vector = cache.get(key);
      return vector ? { vector, ms: 0 } : null;
    };
    const run = async (): Promise<EmbeddedQuery | null> => {
      await readMessages();
      const cached = fromCache();
      if (cached || isStale()) return cached;
      const t0 = performance.now();
      const vector = await embed(query);
      cache.set(key, vector);
      if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
      return { vector, ms: performance.now() - t0 };
    };

    const cached = fromCache();
    if (cached) return cached;
    const result = queue.then(run);
    queue = result.catch(() => null);
    return result;
  };
}
