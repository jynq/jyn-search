import { describe, expect, it } from 'vitest';
import { EMPTY_FILTERS } from '../src/search/filters';
import { DEFAULT_URL_STATE, parseUrl, toUrl } from '../src/ui/urlState';

describe('url state', () => {
  it('is empty by default', () => {
    expect(toUrl(DEFAULT_URL_STATE)).toBe('');
    expect(parseUrl('')).toEqual(DEFAULT_URL_STATE);
  });

  it('survives a round trip', () => {
    const state = {
      tab: 'search' as const,
      query: 'klej do płytek & fuga',
      view: 'compare' as const,
      filters: { categories: ['bhp' as const, 'chemia-budowlana' as const], priceMin: 10, priceMax: 99.5, stock: 'available' as const },
      product: 'kask-bialy',
    };
    expect(parseUrl(toUrl(state))).toEqual(state);
  });

  it('ignores values it does not know', () => {
    expect(parseUrl('?tab=x&mode=y&cat=bhp,zzz&min=abc&max=-5&stock=q')).toEqual({
      ...DEFAULT_URL_STATE,
      filters: { ...EMPTY_FILTERS, categories: ['bhp'] },
    });
  });
});
