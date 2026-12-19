import { describe, expect, it } from 'vitest';
import catalog from '../data/catalog.json';
import queries from '../data/eval-queries.json';
import { CATEGORIES, type EvalQuery, type Product } from '../src/data/types';
import { isRelevant } from '../src/search/evaluate';
import { fold } from '../src/search/text';

const products = catalog as Product[];
const evalQueries = queries as EvalQuery[];

describe('catalog', () => {
  it('has 300–500 products', () => {
    expect(products.length).toBeGreaterThanOrEqual(300);
    expect(products.length).toBeLessThanOrEqual(500);
  });

  it('has unique ids and SKUs and valid fields', () => {
    expect(new Set(products.map((p) => p.id)).size).toBe(products.length);
    expect(new Set(products.map((p) => p.sku)).size).toBe(products.length);
    for (const p of products) {
      expect(CATEGORIES).toContain(p.category);
      expect(p.priceNet).toBeGreaterThan(0);
      expect(p.description.length).toBeGreaterThan(20);
    }
  });
});

describe('eval queries', () => {
  it('every query points at products that exist', () => {
    for (const q of evalQueries) {
      const hits = products.filter((p) => isRelevant(p.id, q.relevant));
      expect(hits.length, `"${q.q}" has no relevant product in the catalog`).toBeGreaterThan(0);
    }
  });

  // The demo is only honest if problem queries are NOT answerable by shared keywords.
  it('relevant products never contain the forbidden words of a problem query', () => {
    for (const q of evalQueries.filter((x) => x.forbidden)) {
      for (const p of products.filter((x) => isRelevant(x.id, q.relevant))) {
        const text = fold(`${p.name} ${p.description}`);
        for (const word of q.forbidden!) {
          expect(text.includes(fold(word)), `"${p.id}" contains "${word}" from "${q.q}"`).toBe(false);
        }
      }
    }
  });
});
