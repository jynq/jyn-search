import { describe, expect, it } from 'vitest';
import catalog from '../data/catalog.json';
import type { Product } from '../src/data/types';
import { SearchEngine } from '../src/search/engine';
import { EMPTY_FILTERS, matchesFilters } from '../src/search/filters';

const products = catalog as Product[];
const engine = new SearchEngine(products, null);
const opts = { mode: 'lexical' as const, vectorWeight: 0.6, limit: 1000 };

describe('filters', () => {
  it('narrow results without reordering them', () => {
    const all = engine.search('tarcza', null, { ...opts, filters: EMPTY_FILTERS }).results.map((r) => r.product);
    const cheap = engine.search('tarcza', null, { ...opts, filters: { ...EMPTY_FILTERS, priceMax: 100 } }).results.map((r) => r.product);
    expect(cheap.length).toBeGreaterThan(0);
    expect(cheap.length).toBeLessThan(all.length);
    expect(cheap.every((p) => p.priceNet <= 100)).toBe(true);
    // Same relative order as the unfiltered list.
    expect(cheap.map((p) => p.id)).toEqual(all.filter((p) => p.priceNet <= 100).map((p) => p.id));
  });

  it('combine category, price and stock', () => {
    const f = { categories: ['bhp' as const], priceMin: 20, priceMax: 100, stock: 'available' as const };
    const res = engine.search('rękawice', null, { ...opts, filters: f }).results;
    for (const r of res) expect(matchesFilters(r.product, f)).toBe(true);
  });

  it('"within a week" excludes only unavailable products', () => {
    const p = products[0];
    const f = { ...EMPTY_FILTERS, stock: 'within-week' as const };
    expect(matchesFilters({ ...p, stock: 'order-3-5-days' }, f)).toBe(true);
    expect(matchesFilters({ ...p, stock: 'unavailable' }, f)).toBe(false);
  });

  it('report an empty result list instead of failing', () => {
    const res = engine.search('szlifierka', null, { ...opts, filters: { ...EMPTY_FILTERS, priceMax: 1 } });
    expect(res.results).toEqual([]);
    expect(res.total).toBe(0);
  });
});
