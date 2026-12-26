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
  /**
   * A query about something the shop does not sell is about equally far from every product: the best
   * one is neither close (maxTop) nor clearly closer than the average (maxGap). Cosine similarity
   * alone cannot tell, because English queries score lower than Polish ones even when they are right.
   */
  noMatch: { maxTop: 0.6, maxGap: 0.09 },
  similar: { minSimilarity: 0.84, differencePenalty: 0.08, limit: 4 },
};

export type SpecDifference = { name: string; from: string; to: string };
export type SimilarProduct = { product: Product; similarity: number; differences: SpecDifference[] };

export type SearchResult = {
  product: Product;
  /** Null when browsing without a query. */
  relevance: number | null;
  fused: FusedItem;
  lexicalTerms: string[];
  exactSku: boolean;
  bestSentence: number | null;
  bestSentenceSimilarity: number | null;
  /** In-stock products close to this one. Empty if the product itself is in stock. */
  substitutes: SimilarProduct[];
};

export type SearchResponse = {
  /** True when the catalog most likely has nothing for this query. */
  weakMatch: boolean;
  results: SearchResult[];
  total: number;
  timings: { lexicalMs: number; vectorMs: number; fusionMs: number };
};

export type SentenceIndex = {
  store: VectorStore;
  productIndex: number[];
  sentenceIndex: number[];
};

type VectorScores = { products: Float32Array; sentences: Float32Array | null; top: number; mean: number };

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

const isWeak = ({ top, mean }: VectorScores) => top < TUNING.noMatch.maxTop && top - mean < TUNING.noMatch.maxGap;

/** Compares whole values: "M14 / 22,23 mm" covers "22,23 mm", but "125 mm" does not cover "25 mm". */
const covers = (a: string, b: string) => ` ${a} `.includes(` ${b} `);

function specDifferences(from: Product, to: Product): SpecDifference[] {
  return Object.keys(from.specs)
    .filter((name) => name in to.specs && !covers(to.specs[name], from.specs[name]) && !covers(from.specs[name], to.specs[name]))
    .map((name) => ({ name, from: from.specs[name], to: to.specs[name] }));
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
    if (!query.trim()) return this.browse(opts);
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
        substitutes: this.substitutes(this.products[idx]),
      };
    });
    const t3 = performance.now();

    return {
      results,
      total: filtered.length,
      weakMatch: scores != null && !lexHits.some((h) => h.exactSku || h.coverage === 1) && isWeak(scores),
      timings: { lexicalMs: t1 - t0, vectorMs: t2 - t1, fusionMs: t3 - t2 },
    };
  }

  findBySku(text: string): Product | null {
    const id = this.lexical.findSku(text);
    return id ? this.product(id) : null;
  }

  findById(id: string): Product | null {
    const i = this.byId.get(id);
    return i == null ? null : this.products[i];
  }

  /**
   * Nearest products by description, within the same category. Product vectors are precomputed, so this
   * needs no model. A different size costs similarity: a 180 mm disc reads like a 125 mm one but does not fit.
   */
  similar(id: string, { availableOnly = false, limit = TUNING.similar.limit } = {}): SimilarProduct[] {
    const idx = this.byId.get(id);
    if (idx == null || !this.vectors) return [];
    const { dim, data } = this.vectors;
    const source = this.products[idx];
    const sims = similarities(this.vectors, data.subarray(idx * dim, (idx + 1) * dim));
    const rank = (s: SimilarProduct) => s.similarity - TUNING.similar.differencePenalty * s.differences.length;
    return this.products
      .map((product, i) => ({ product, similarity: sims[i] }))
      .filter(
        ({ product: p, similarity }) =>
          p.id !== id && p.category === source.category && similarity >= TUNING.similar.minSimilarity && (!availableOnly || p.stock === 'available'),
      )
      .map((s): SimilarProduct => ({ ...s, differences: specDifferences(source, s.product) }))
      .sort((a, b) => rank(b) - rank(a))
      .slice(0, limit);
  }

  private substitutes(p: Product): SimilarProduct[] {
    return p.stock === 'available' ? [] : this.similar(p.id, { availableOnly: true, limit: 2 });
  }

  private browse(opts: SearchOptions): SearchResponse {
    const t0 = performance.now();
    const matching = this.products.filter((p) => matchesFilters(p, opts.filters));
    const results = matching.slice(0, opts.limit).map(
      (product): SearchResult => ({
        product,
        relevance: null,
        fused: { id: product.id, score: 0, lexical: null, vector: null },
        lexicalTerms: [],
        exactSku: false,
        bestSentence: null,
        bestSentenceSimilarity: null,
        substitutes: this.substitutes(product),
      }),
    );
    return { results, total: matching.length, weakMatch: false, timings: { lexicalMs: 0, vectorMs: 0, fusionMs: performance.now() - t0 } };
  }

  private product(id: string): Product {
    return this.products[this.byId.get(id)!];
  }

  private vectorScores(query: Float32Array): VectorScores | null {
    if (!this.vectors) return null;
    const products = similarities(this.vectors, query);
    const sentences = this.sentences ? similarities(this.sentences.store, query) : null;
    let top = -1;
    let sum = 0;
    for (const s of products) {
      top = Math.max(top, s);
      sum += s;
    }
    if (TUNING.sentenceMaxSim && this.sentences && sentences) {
      this.sentences.productIndex.forEach((p, s) => {
        if (this.sentenceWords[s] >= TUNING.sentenceMinWords && sentences[s] > products[p]) products[p] = sentences[s];
      });
    }
    return { products, sentences, top, mean: sum / products.length };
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
