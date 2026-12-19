import type { Product } from '../data/types';
import { type Filters, matchesFilters } from './filters';
import { type FusedItem, type Mode, RRF_K, fuse } from './fusion';
import { createLexicalIndex, type LexicalHit, type LexicalIndex } from './lexical';
import { splitSentences } from './text';
import { similarities, type VectorStore } from './vector';

export type SearchOptions = {
  mode: Mode;
  /** Share of the vector list in hybrid mode, 0..1. */
  vectorWeight: number;
  filters: Filters;
  limit: number;
};

export const DEFAULT_OPTIONS: Omit<SearchOptions, 'filters'> = {
  mode: 'hybrid',
  vectorWeight: 0.6,
  limit: 30,
};

/** Ranking knobs. Each one was measured with `npm run eval` and `npm run ablation`. */
export const TUNING = {
  minSimilarity: 0.3,
  maxVectorCandidates: 40,
  /**
   * Score a product by max(whole-product similarity, best sentence similarity): a long
   * description averages its meaning out, one precise sentence often matches a problem better.
   */
  sentenceMaxSim: true,
  /** Short generic sentences ("Wymaga chłodzenia wodą.") look similar to almost any short query. */
  sentenceMinWords: 8,
  /** Weigh lexical hits by coverage², so sharing one word with a long query barely counts. */
  lexicalConfidence: true,
};

export type SearchResult = {
  product: Product;
  relevance: number;
  fused: FusedItem;
  lexicalTerms: string[];
  exactSku: boolean;
  bestSentence: number | null;
  bestSentenceSimilarity: number | null;
};

export type SearchResponse = {
  results: SearchResult[];
  total: number;
  timings: { lexicalMs: number; vectorMs: number; fusionMs: number };
};

export type SentenceIndex = {
  store: VectorStore;
  productIndex: number[];
  sentenceIndex: number[];
};

type VectorScores = { products: Float32Array; sentences: Float32Array | null };

/**
 * Hybrid: share of the best possible RRF score (rank 1 in both lists), so a product found by
 * both methods reads ~100% and one found only by meaning ~60%. Single modes: relative to the top hit.
 */
function relevance(f: FusedItem, best: number, mode: Mode): number {
  const raw = mode === 'hybrid' ? f.score * (RRF_K + 1) : f.score / best;
  return Math.max(0, Math.min(1, raw));
}

function toRanked(h: LexicalHit) {
  const confidence = h.exactSku || !TUNING.lexicalConfidence ? 1 : h.coverage ** 2;
  return { id: h.id, score: h.score, confidence };
}

export class SearchEngine {
  readonly products: Product[];
  private readonly lexical: LexicalIndex;
  private readonly byId: Map<string, number>;
  private readonly sentencesByProduct: number[][];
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

    const wordCounts = products.map((p) => splitSentences(p.description).map((s) => s.split(/\s+/).length));
    this.sentencesByProduct = products.map(() => []);
    this.sentenceWords = [];
    sentences?.productIndex.forEach((p, s) => {
      this.sentencesByProduct[p].push(s);
      this.sentenceWords.push(wordCounts[p][sentences.sentenceIndex[s]] ?? 0);
    });
  }

  get hasVectors(): boolean {
    return this.vectors != null;
  }

  /** Without a query vector (model still loading) hybrid search falls back to lexical. */
  search(query: string, queryVector: Float32Array | null, opts: SearchOptions): SearchResponse {
    const mode: Mode = opts.mode === 'hybrid' && !queryVector ? 'lexical' : opts.mode;

    const t0 = performance.now();
    const lexHits = mode === 'semantic' ? [] : this.lexical.search(query);
    const t1 = performance.now();
    const scores = mode !== 'lexical' && queryVector ? this.vectorScores(queryVector) : null;
    const vecHits = scores ? this.vectorCandidates(scores) : [];
    const t2 = performance.now();

    const fused = fuse(lexHits.map(toRanked), vecHits, {
      mode,
      vectorWeight: opts.vectorWeight,
      pinned: lexHits.filter((h) => h.exactSku).map((h) => h.id),
    });
    const lexById = new Map(lexHits.map((h) => [h.id, h]));
    const filtered = fused.filter((f) => matchesFilters(this.product(f.id), opts.filters));
    const top = filtered.slice(0, opts.limit);
    const best = top[0]?.score || 1;

    const results = top.map((f): SearchResult => {
      const idx = this.byId.get(f.id)!;
      const lex = lexById.get(f.id);
      const sentence = scores ? this.bestSentence(idx, scores) : null;
      return {
        product: this.products[idx],
        relevance: lex?.exactSku ? 1 : relevance(f, best, mode),
        fused: f,
        lexicalTerms: lex?.terms ?? [],
        exactSku: lex?.exactSku ?? false,
        bestSentence: sentence?.index ?? null,
        bestSentenceSimilarity: sentence?.similarity ?? null,
      };
    });
    const t3 = performance.now();

    return {
      results,
      total: filtered.length,
      timings: { lexicalMs: t1 - t0, vectorMs: t2 - t1, fusionMs: t3 - t2 },
    };
  }

  private product(id: string): Product {
    return this.products[this.byId.get(id)!];
  }

  private vectorScores(query: Float32Array): VectorScores | null {
    if (!this.vectors) return null;
    const products = similarities(this.vectors, query);
    const sentences = this.sentences ? similarities(this.sentences.store, query) : null;
    if (TUNING.sentenceMaxSim && this.sentences && sentences) {
      this.sentences.productIndex.forEach((p, s) => {
        if (this.sentenceWords[s] >= TUNING.sentenceMinWords && sentences[s] > products[p]) products[p] = sentences[s];
      });
    }
    return { products, sentences };
  }

  private vectorCandidates({ products: sims }: VectorScores) {
    return Array.from(sims.keys())
      .filter((i) => sims[i] >= TUNING.minSimilarity)
      .sort((a, b) => sims[b] - sims[a])
      .slice(0, TUNING.maxVectorCandidates)
      .map((i) => ({ id: this.products[i].id, score: sims[i] }));
  }

  private bestSentence(productIdx: number, { sentences }: VectorScores): { index: number; similarity: number } | null {
    if (!sentences || !this.sentences) return null;
    let bestS = -1;
    for (const s of this.sentencesByProduct[productIdx]) {
      if (bestS < 0 || sentences[s] > sentences[bestS]) bestS = s;
    }
    return bestS < 0 ? null : { index: this.sentences.sentenceIndex[bestS], similarity: sentences[bestS] };
  }
}
