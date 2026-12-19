import type { Category, Product } from '../data/types';

export type StockFilter = 'any' | 'available' | 'within-week';

export type Filters = {
  categories: Category[];
  priceMin: number | null;
  priceMax: number | null;
  stock: StockFilter;
};

export const EMPTY_FILTERS: Filters = { categories: [], priceMin: null, priceMax: null, stock: 'any' };

export function matchesFilters(p: Product, f: Filters): boolean {
  if (f.categories.length > 0 && !f.categories.includes(p.category)) return false;
  if (f.priceMin != null && p.priceNet < f.priceMin) return false;
  if (f.priceMax != null && p.priceNet > f.priceMax) return false;
  if (f.stock === 'available' && p.stock !== 'available') return false;
  if (f.stock === 'within-week' && p.stock === 'unavailable') return false;
  return true;
}

export function isEmptyFilters(f: Filters): boolean {
  return f.categories.length === 0 && f.priceMin == null && f.priceMax == null && f.stock === 'any';
}
