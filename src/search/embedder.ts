import type { ProgressCallback } from '@huggingface/transformers';
import { EMBEDDING_MODEL } from './model';

export type EmbedKind = 'query' | 'passage';
export type Device = 'wasm' | 'webgpu' | 'cpu';

export type Embedder = {
  device: Device;
  embed(texts: string[], kind: EmbedKind): Promise<Float32Array[]>;
};

/** Works in Node (build scripts) and in a Web Worker: Transformers.js picks the runtime itself. */
export async function loadEmbedder(device: Device, onProgress?: ProgressCallback): Promise<Embedder> {
  const { pipeline } = await import('@huggingface/transformers');
  const extractor = await pipeline('feature-extraction', EMBEDDING_MODEL.id, {
    dtype: EMBEDDING_MODEL.dtype,
    device,
    progress_callback: onProgress,
    ...('modelFileName' in EMBEDDING_MODEL ? { model_file_name: EMBEDDING_MODEL.modelFileName } : {}),
  });
  const { dim } = EMBEDDING_MODEL;

  return {
    device,
    async embed(texts, kind) {
      const prefix = kind === 'query' ? EMBEDDING_MODEL.queryPrefix : EMBEDDING_MODEL.passagePrefix;
      const out = await extractor(
        texts.map((t) => prefix + t),
        { pooling: 'mean', normalize: true },
      );
      const data = out.data as Float32Array;
      return texts.map((_, i) => data.slice(i * dim, (i + 1) * dim));
    },
  };
}
