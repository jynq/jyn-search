import type { Product } from '../data/types';
import { type Filters, matchesFilters } from './filters';
import { type FusedItem, type Mode, RRF_K, fuse } from './fusion';
import { createLexicalIndex, type LexicalIndex } from './lexical';
import { splitSentences } from './text';
import { similarities, type VectorStore } from './vector';

export type SearchOptions = {
  mode: Mode;
  /** 0..1, share of the vector list in hybrid mode. */
  vectorWeight: number;
  filters: Filters;
  limit: number;
};

export const DEFAULT_OPTIONS: Omit<SearchOptions, 'filters'> = {
  mode: 'hybrid',
  vectorWeight: 0.6,
  limit: 30,
};

/** Tuning knobs, set from the eval (see scripts/eval.ts). */
export const TUNING = {
  /** Cosine similarity below which a product is not considered a semantic match at all. */
  minSimilarity: 0.3,
  /** At most this many semantic candidates enter fusion. */
  maxVectorCandidates: 40,
  /**
   * Score a product by max(whole-product similarity, best single-sentence similarity).
   * A long description averages its meaning out; one precise sentence often matches a problem better.
   */
  sentenceMaxSim: true,
  /**
   * Sentences shorter than this (in words) are ignored by sentenceMaxSim: short generic
   * sentences ("Wymaga chłodzenia wodą.") look similar to almost any short query.
   */
  sentenceMinWords: 8,
  /** Scale each lexical hit's RRF contribution by coverage², see search(). */
  lexicalConfidence: true,
};

export type SearchResult = {
  product: Product;
  /** 0..1 relative to the best result of this query. */
  relevance: number;
  fused: FusedItem;
  lexicalTerms: string[];
  exactSku: boolean;
  /** Index into splitSentences(product.description) of the closest sentence, if computed. */
  bestSentence: number | null;
  bestSentenceSimilarity: number | null;
};

export type SearchResponse = {
  results: SearchResult[];
  /** Matches before the limit was applied (after filters). */
  total: number;
  timings: { lexicalMs: number; vectorMs: number; fusionMs: number };
};

export type SentenceIndex = {
  store: VectorStore;
  /** For each sentence vector, the product index it belongs to. */
  productIndex: number[];
  /** For each sentence vector, its position within the product description. */
  sentenceIndex: number[];
};

const now = () => performance.now();

/**
 * Hybrid: share of the best possible RRF score (rank 1 in both lists), so a product found by
 * both methods reads ~100% and one found only by meaning reads ~60%. Single modes: relative to the top hit.
 */
function relevance(f: FusedItem, best: number, mode: Mode): number {
  const raw = mode === 'hybrid' ? f.score * (RRF_K + 1) : f.score / best;
  return Math.max(0, Math.min(1, raw));
}

export class SearchEngine {
  readonly products: Product[];
  private readonly lexical: LexicalIndex;
  private readonly byId: Map<string, number>;
  private readonly sentencesByProduct: Map<number, number[]>;
  /** Word count of each sentence vector, for TUNING.sentenceMinWords. */
  private readonly sentenceWords: number[];

  constructor(
    products: Product[],
    private readonly vectors: VectorStore | null,
    private readonly sentences: SentenceIndex | null = null,
  ) {
    if (vectors && vectors.count !== products.length) {
      throw new Error(`Vector count ${vectors.count} does not match catalog size ${products.length}. Run npm run embed.`);
    }
    this.products = products;
    this.lexical = createLexicalIndex(products);
    this.byId = new Map(products.map((p, i) => [p.id, i]));
    this.sentencesByProduct = new Map();
    this.sentenceWords =
      sentences?.productIndex.map(
        (p, s) => splitSentences(products[p].description)[sentences.sentenceIndex[s]]?.split(/\s+/).length ?? 0,
      ) ?? [];
    sentences?.productIndex.forEach((p, s) => {
      const list = this.sentencesByProduct.get(p) ?? [];
      list.push(s);
      this.sentencesByProduct.set(p, list);
    });
  }

  get hasVectors(): boolean {
    return this.vectors != null;
  }

  /**
   * @param queryVector normalized query embedding, or null when the model is not ready yet
   *   (the engine then falls back to lexical results only).
   */
  search(query: string, queryVector: Float32Array | null, opts: SearchOptions): SearchResponse {
    const t0 = now();
    const lexHits = opts.mode === 'semantic' ? [] : this.lexical.search(query);
    const t1 = now();

    let vecHits: { id: string; score: number }[] = [];
    if (opts.mode !== 'lexical' && queryVector && this.vectors) {
      const sims = similarities(this.vectors, queryVector);
      if (TUNING.sentenceMaxSim && this.sentences) {
        const sentSims = similarities(this.sentences.store, queryVector);
        this.sentences.productIndex.forEach((p, s) => {
          if (this.sentenceWords[s] >= TUNING.sentenceMinWords && sentSims[s] > sims[p]) sims[p] = sentSims[s];
        });
      }
      const order = Array.from(sims.keys()).sort((a, b) => sims[b] - sims[a]);
      vecHits = order
        .filter((i) => sims[i] >= TUNING.minSimilarity)
        .slice(0, TUNING.maxVectorCandidates)
        .map((i) => ({ id: this.products[i].id, score: sims[i] }));
    }
    const t2 = now();

    const effectiveMode = opts.mode === 'hybrid' && !queryVector ? 'lexical' : opts.mode;
    // Lexical hits that cover only part of the query count for less: "kołki 8 mm" matched fully beats
    // a product that happens to share one word with a long problem description.
    const lexRanked = lexHits.map((h) => ({ id: h.id, score: h.score, confidence: h.exactSku || !TUNING.lexicalConfidence ? 1 : h.coverage ** 2 }));
    const fused = fuse(lexRanked, vecHits, {
      mode: effectiveMode,
      vectorWeight: opts.vectorWeight,
      pinned: lexHits.filter((h) => h.exactSku).map((h) => h.id),
    });
    const termsById = new Map(lexHits.map((h) => [h.id, h]));

    const filtered = fused.filter((f) => matchesFilters(this.products[this.byId.get(f.id)!], opts.filters));
    const top = filtered.slice(0, opts.limit);
    const best = top[0]?.score || 1;

    const results = top.map((f): SearchResult => {
      const idx = this.byId.get(f.id)!;
      const lex = termsById.get(f.id);
      const sentence = queryVector ? this.bestSentence(idx, queryVector) : null;
      return {
        product: this.products[idx],
        relevance: lex?.exactSku ? 1 : relevance(f, best, effectiveMode),
        fused: f,
        lexicalTerms: lex?.terms ?? [],
        exactSku: lex?.exactSku ?? false,
        bestSentence: sentence?.index ?? null,
        bestSentenceSimilarity: sentence?.similarity ?? null,
      };
    });
    const t3 = now();

    return {
      results,
      total: filtered.length,
      timings: { lexicalMs: t1 - t0, vectorMs: t2 - t1, fusionMs: t3 - t2 },
    };
  }

  private bestSentence(productIdx: number, q: Float32Array): { index: number; similarity: number } | null {
    if (!this.sentences) return null;
    const list = this.sentencesByProduct.get(productIdx);
    if (!list) return null;
    const { store, sentenceIndex } = this.sentences;
    let best = -Infinity;
    let bestS = -1;
    for (const s of list) {
      let dot = 0;
      const off = s * store.dim;
      for (let d = 0; d < store.dim; d++) dot += store.data[off + d] * q[d];
      if (dot > best) {
        best = dot;
        bestS = s;
      }
    }
    return bestS < 0 ? null : { index: sentenceIndex[bestS], similarity: best };
  }
}
