import { describe, expect, it } from 'vitest';
import { loadEngine } from '../scripts/node-assets';
import { SearchEngine } from '../src/search/engine';
import { EMPTY_FILTERS } from '../src/search/filters';

const engine = loadEngine();
const ids = (id: string, opts?: Parameters<typeof engine.similar>[1]) => engine.similar(id, opts).map((s) => s.product.id);

describe('similar products', () => {
  it('never returns the product itself and sorts the closest first', () => {
    expect(ids('kask-zolty')).not.toContain('kask-zolty');
    expect(ids('kask-zolty')[0]).toBe('kask-bialy');
  });

  it('stays in the same category', () => {
    for (const s of engine.similar('peszel-16')) expect(s.product.category).toBe('elektryka');
  });

  it('substitutes are in stock', () => {
    const subs = engine.similar('tarcza-pcd-125', { availableOnly: true });
    expect(subs.length).toBeGreaterThan(0);
    for (const s of subs) expect(s.product.stock).toBe('available');
  });

  it('prefers the same size over a closer text with a different size', () => {
    expect(ids('tarcza-do-ciecia-stali-230', { availableOnly: true })[0]).toBe('tarcza-do-ciecia-stali-230-eco');
    const pcd = ids('tarcza-pcd-125');
    expect(pcd.indexOf('tarcza-garnkowa-diament-125')).toBeLessThan(pcd.indexOf('tarcza-pcd-180'));
  });

  it('lists the parameters that differ', () => {
    const other = engine.similar('tarcza-pcd-125').find((s) => s.product.id === 'tarcza-pcd-180')!;
    expect(other.differences).toContainEqual({ name: 'Średnica', from: '125 mm', to: '180 mm' });
  });

  it('compares whole values, so 5 kg is not the same as 25 kg', () => {
    const [a, b, c] = engine.products.slice(0, 3).map((p) => ({ ...p, category: 'bhp' as const, stock: 'available' as const }));
    const vectors = { dim: 1, count: 3, data: new Float32Array([1, 1, 1]) };
    const small = new SearchEngine(
      [
        { ...a, specs: { Opakowanie: '5 kg', Mocowanie: '22,23 mm' } },
        { ...b, specs: { Opakowanie: '25 kg', Mocowanie: 'M14 / 22,23 mm' } },
        { ...c, specs: { Opakowanie: '5 kg', Mocowanie: '22,23 mm' } },
      ],
      vectors,
    );
    const similar = small.similar(a.id);
    expect(similar[0]).toMatchObject({ product: { id: c.id }, differences: [] });
    expect(similar[1].differences).toEqual([{ name: 'Opakowanie', from: '5 kg', to: '25 kg' }]);
  });

  it('returns nothing when no product is close enough', () => {
    expect(ids('apteczka')).toEqual([]);
  });

  it('returns nothing without vectors or for an unknown id', () => {
    expect(new SearchEngine(engine.products, null).similar('kask-zolty')).toEqual([]);
    expect(engine.similar('nope')).toEqual([]);
  });

  it('search attaches in-stock substitutes only to products that are not in stock', () => {
    const { results } = engine.search('tarcza', null, { mode: 'lexical', vectorWeight: 0.6, limit: 30, filters: EMPTY_FILTERS });
    const unavailable = results.find((r) => r.product.id === 'tarcza-pcd-125')!;
    expect(unavailable.substitutes.length).toBeGreaterThan(0);
    for (const r of results.filter((x) => x.product.stock === 'available')) expect(r.substitutes).toEqual([]);
  });
});

describe('browsing without a query', () => {
  it('lists everything that matches the filters', () => {
    const filters = { ...EMPTY_FILTERS, categories: ['spawalnictwo' as const] };
    const res = engine.search('', null, { mode: 'hybrid', vectorWeight: 0.6, limit: 1000, filters });
    expect(res.total).toBe(engine.products.filter((p) => p.category === 'spawalnictwo').length);
    expect(res.results.every((r) => r.relevance == null)).toBe(true);
  });
});
