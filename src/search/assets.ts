import type { Product } from '../data/types';
import type { SentenceIndex } from './engine';
import { decodeVectors, type VectorStore } from './vector';

/** Written next to the .bin files; lets the app refuse vectors made by a different model. */
export type EmbeddingsMeta = {
  model: string;
  dtype: string;
  dim: number;
  createdAt: string;
  catalogHash: string;
  productIds: string[];
  sentences: { productIndex: number[]; sentenceIndex: number[] };
};

export function buildStores(
  products: Product[],
  meta: EmbeddingsMeta,
  productBytes: ArrayBuffer | Uint8Array,
  sentenceBytes: ArrayBuffer | Uint8Array | null,
): { vectors: VectorStore; sentences: SentenceIndex | null } {
  if (meta.productIds.length !== products.length || meta.productIds.some((id, i) => id !== products[i].id)) {
    throw new Error('Embeddings were built for a different catalog. Run `npm run embed`.');
  }
  const vectors = decodeVectors(productBytes, meta.dim);
  const sentences = sentenceBytes
    ? {
        store: decodeVectors(sentenceBytes, meta.dim),
        productIndex: meta.sentences.productIndex,
        sentenceIndex: meta.sentences.sentenceIndex,
      }
    : null;
  return { vectors, sentences };
}
