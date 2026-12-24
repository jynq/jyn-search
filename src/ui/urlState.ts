import { CATEGORIES } from '../data/types';
import { EMPTY_FILTERS, type Filters, type StockFilter } from '../search/filters';
import type { ViewMode } from './useSearch';

export const TABS = ['search', 'order', 'quality'] as const;
export type Tab = (typeof TABS)[number];

export type UrlState = { tab: Tab; query: string; view: ViewMode; filters: Filters; product: string | null };

export const DEFAULT_URL_STATE: UrlState = { tab: 'search', query: '', view: 'hybrid', filters: EMPTY_FILTERS, product: null };

const VIEWS: ViewMode[] = ['hybrid', 'semantic', 'lexical', 'compare'];
const STOCKS: StockFilter[] = ['any', 'available', 'within-week'];

const oneOf = <T extends string>(values: readonly T[], value: string | null, fallback: T): T => values.find((v) => v === value) ?? fallback;

function price(value: string | null): number | null {
  const n = value ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function parseUrl(search: string): UrlState {
  const p = new URLSearchParams(search);
  const categories = (p.get('cat') ?? '').split(',').flatMap((c) => CATEGORIES.find((x) => x === c) ?? []);
  return {
    tab: oneOf(TABS, p.get('tab'), 'search'),
    query: p.get('q') ?? '',
    view: oneOf(VIEWS, p.get('mode'), 'hybrid'),
    filters: {
      categories,
      priceMin: price(p.get('min')),
      priceMax: price(p.get('max')),
      stock: oneOf(STOCKS, p.get('stock'), 'any'),
    },
    product: p.get('product'),
  };
}

/** Only values that differ from the defaults, so a plain visit keeps a plain URL. */
export function toUrl({ tab, query, view, filters, product }: UrlState): string {
  const p = new URLSearchParams();
  if (tab !== 'search') p.set('tab', tab);
  if (query.trim()) p.set('q', query);
  if (view !== 'hybrid') p.set('mode', view);
  if (filters.categories.length) p.set('cat', filters.categories.join(','));
  if (filters.priceMin != null) p.set('min', String(filters.priceMin));
  if (filters.priceMax != null) p.set('max', String(filters.priceMax));
  if (filters.stock !== 'any') p.set('stock', filters.stock);
  if (product) p.set('product', product);
  const s = p.toString();
  return s ? `?${s}` : '';
}
