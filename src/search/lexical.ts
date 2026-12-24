import MiniSearch from 'minisearch';
import { CATEGORY_LABELS } from '../data/categories';
import type { Product } from '../data/types';
import { STOPWORDS } from './stopwords';
import { fold, normalizeSku, specsText } from './text';

export type LexicalHit = {
  id: string;
  score: number;
  terms: string[];
  /** Share of the query's content words this product matched (0..1). */
  coverage: number;
  exactSku: boolean;
};

type Doc = {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  description: string;
  specs: string;
};

/** Query words matching less than this share are noise for longer queries (3+ content words). */
export const LEXICAL_TUNING = { minCoverage: 0.5 };

const processTerm = (term: string): string | null => {
  const t = fold(term);
  return t.length > 0 && !STOPWORDS.has(t) ? t : null;
};

/** Splits on whitespace and punctuation, but keeps decimals like "2,5" and fractions like "3/4" whole. */
const tokenize = (text: string): string[] =>
  text.split(/[\s"'()[\]{};:!?×–—-]+|\.(?!\d)|,(?!\d)/u).filter(Boolean);

export function createLexicalIndex(products: Product[]) {
  const index = new MiniSearch<Doc>({
    fields: ['sku', 'name', 'brand', 'category', 'description', 'specs'],
    tokenize,
    processTerm,
    searchOptions: {
      boost: { sku: 4, name: 3, brand: 1.5, category: 1.5, description: 1, specs: 0.7 },
      // Polish has rich inflection and MiniSearch has no Polish stemmer: prefix + fuzzy cover most of it.
      prefix: (term) => term.length >= 3,
      fuzzy: (term) => (term.length >= 6 ? 0.2 : false),
      combineWith: 'OR',
    },
  });

  index.addAll(
    products.map((p) => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      brand: p.brand,
      category: `${CATEGORY_LABELS[p.category].pl} ${CATEGORY_LABELS[p.category].en}`,
      description: p.description,
      specs: specsText(p),
    })),
  );

  const bySku = new Map(products.map((p) => [normalizeSku(p.sku), p.id]));

  return {
    /** Finds a product code anywhere in the text. Short codes count only in capitals: "KAM" is a code, "kam" is a word. */
    findSku(text: string): string | null {
      const whole = bySku.get(normalizeSku(text));
      if (whole) return whole;
      for (const token of text.split(/[\s,;:()]+/)) {
        const looksLikeCode = /\p{L}/u.test(token) && (/\d/.test(token) || (token.length >= 3 && token === token.toUpperCase()));
        const id = looksLikeCode ? bySku.get(normalizeSku(token)) : undefined;
        if (id) return id;
      }
      return null;
    },
    search(query: string): LexicalHit[] {
      const q = query.trim();
      if (!q) return [];
      const exactId = bySku.get(normalizeSku(q));
      const contentTerms = new Set(tokenize(q).map(processTerm).filter((t): t is string => t != null));
      const hits: LexicalHit[] = index
        .search(q)
        .map((r) => ({
          id: String(r.id),
          score: r.score,
          terms: Object.keys(r.match),
          coverage: contentTerms.size ? new Set(r.queryTerms).size / contentTerms.size : 0,
          exactSku: String(r.id) === exactId,
        }))
        // A long query that a product matches by one stray word is not a lexical match.
        .filter((h) => h.exactSku || contentTerms.size < 3 || h.coverage >= LEXICAL_TUNING.minCoverage);
      if (exactId && !hits.some((h) => h.exactSku)) {
        hits.unshift({ id: exactId, score: hits[0]?.score ?? 1, terms: [], coverage: 1, exactSku: true });
      }
      return hits;
    },
  };
}

export type LexicalIndex = ReturnType<typeof createLexicalIndex>;
