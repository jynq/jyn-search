import { EMBEDDING_MODEL } from './model';

export type EmbedKind = 'query' | 'passage';

export type Embedder = {
  device: string;
  embed(texts: string[], kind: EmbedKind): Promise<Float32Array[]>;
};

export type LoadOptions = {
  device?: 'wasm' | 'webgpu' | 'cpu';
  onProgress?: (p: { file?: string; progress?: number; status: string }) => void;
};

/**
 * Loads the sentence-embedding pipeline. Works in Node (build scripts) and in a
 * browser Web Worker: @huggingface/transformers picks the right runtime by itself.
 */
export async function loadEmbedder(opts: LoadOptions = {}): Promise<Embedder> {
  const { pipeline } = await import('@huggingface/transformers');
  const device = opts.device ?? 'wasm';
  const extractor = await pipeline('feature-extraction', EMBEDDING_MODEL.id, {
    dtype: EMBEDDING_MODEL.dtype,
    device,
    ...('modelFileName' in EMBEDDING_MODEL ? { model_file_name: EMBEDDING_MODEL.modelFileName } : {}),
    progress_callback: opts.onProgress as never,
  });

  return {
    device,
    async embed(texts, kind) {
      const prefix = kind === 'query' ? EMBEDDING_MODEL.queryPrefix : EMBEDDING_MODEL.passagePrefix;
      const out = await extractor(
        texts.map((t) => prefix + t),
        { pooling: 'mean', normalize: true },
      );
      const data = out.data as Float32Array;
      const dim = EMBEDDING_MODEL.dim;
      return texts.map((_, i) => data.slice(i * dim, (i + 1) * dim));
    },
  };
}
