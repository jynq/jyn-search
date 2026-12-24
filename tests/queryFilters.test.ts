import { describe, expect, it } from 'vitest';
import { loadQueries } from '../scripts/node-assets';
import { EMPTY_FILTERS } from '../src/search/filters';
import { mergeFilters, parseQueryFilters, removePhrase } from '../src/search/queryFilters';

describe('parseQueryFilters', () => {
  it('takes price and availability out of the query', () => {
    const r = parseQueryFilters('szlifierka do 500 zł, dostępna od ręki');
    expect(r.rest).toBe('szlifierka');
    expect(r.filters).toEqual({ priceMin: null, priceMax: 500, stock: 'available' });
    expect(r.phrases.map((p) => p.text)).toEqual(['do 500 zł', 'dostępna od ręki']);
  });

  it.each([
    ['wkrętarka poniżej 1 500 zł', null, 1500],
    ['wkrętarka max 99,50 zł', null, 99.5],
    ['wkrętarka tańsza niż 300', null, 300],
    ['wkrętarka powyżej 200 zł', 200, null],
    ['wkrętarka od 200 zł', 200, null],
    ['wkrętarka od 100 do 300 zł', 100, 300],
    ['wkrętarka 100-300 zł', 100, 300],
    ['wkrętarka do 2 tys. zł', null, 2000],
    ['drill under 500 PLN', null, 500],
    ['drill between 100 and 300 PLN', 100, 300],
    ['drill over 1,500 PLN', 1500, null],
  ])('%s', (q, priceMin, priceMax) => {
    const r = parseQueryFilters(q);
    expect(r.filters).toMatchObject({ priceMin, priceMax });
    expect(r.rest).toMatch(/^(wkrętarka|drill)$/);
  });

  it.each([
    ['kask na stanie', 'available'],
    ['kask od ręki', 'available'],
    ['helmet in stock', 'available'],
    ['kask do 5 dni', 'within-week'],
    ['helmet within a week', 'within-week'],
  ])('%s sets availability', (q, stock) => {
    const r = parseQueryFilters(q);
    expect(r.filters.stock).toBe(stock);
    expect(r.rest).toMatch(/^(kask|helmet)$/);
  });

  it.each(['klucz do 46 mm', 'szczypce do 6 mm²', 'kask niedostępny', 'opalarka do 600 °C', 'drabina do 3 m', 'zabezpieczenie od 5 do 10 m'])(
    'leaves "%s" alone',
    (q) => {
      expect(parseQueryFilters(q)).toEqual({ rest: q, filters: { priceMin: null, priceMax: null, stock: 'any' }, phrases: [] });
    },
  );

  it('never changes an eval query', () => {
    for (const { q } of loadQueries()) expect(parseQueryFilters(q).rest).toBe(q);
  });

  it('removes one phrase and keeps the rest of the query', () => {
    const q = 'szlifierka do 500 zł, dostępna od ręki';
    const [price, stock] = parseQueryFilters(q).phrases;
    expect(removePhrase(q, price)).toBe('szlifierka, dostępna od ręki');
    expect(removePhrase(q, stock)).toBe('szlifierka do 500 zł');
  });

  it('the stricter of panel and text wins', () => {
    const panel = { ...EMPTY_FILTERS, categories: ['bhp' as const], priceMin: 50, priceMax: 300, stock: 'within-week' as const };
    expect(mergeFilters(panel, { priceMin: 20, priceMax: 100, stock: 'available' })).toEqual({
      categories: ['bhp'],
      priceMin: 50,
      priceMax: 100,
      stock: 'available',
    });
    expect(mergeFilters(panel, { priceMin: null, priceMax: null, stock: 'any' })).toEqual(panel);
  });
});
