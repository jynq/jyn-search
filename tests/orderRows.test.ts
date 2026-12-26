import { describe, expect, it } from 'vitest';
import { loadEngine } from '../scripts/node-assets';
import { matchOrderLine, parseOrder } from '../src/search/order';
import { addToOrder, isOnList, orderTotal, toRow } from '../src/ui/orderRows';
import type { OrderResult } from '../src/worker/protocol';

const engine = loadEngine();
const result = (text: string): OrderResult => {
  const line = parseOrder(text)[0];
  const match = matchOrderLine(engine, line, null);
  return { line, match, substitutes: match.candidates[0] ? engine.similar(match.candidates[0].id, { availableOnly: true }) : [] };
};

describe('order rows', () => {
  it('uses the best match until the user chooses', () => {
    const row = toRow(result('2x TD-PCD-125'), undefined);
    expect(row).toMatchObject({ quantity: 2, status: 'exact' });
    expect(row.product?.id).toBe('tarcza-pcd-125');
  });

  it('a choice can be a substitute and counts as confirmed', () => {
    const r = result('2x TD-PCD-125');
    const sub = r.substitutes[0].product;
    expect(toRow(r, sub.id)).toMatchObject({ product: sub, status: 'chosen' });
  });

  it('counts packs for the chosen product and asks to check a pack that is not full', () => {
    const r = result('5 par rękawic');
    const pack = r.match.candidates.find((p) => p.unit === 'opak')!;
    expect(toRow(r, pack.id)).toMatchObject({ quantity: 1, packSize: 12, fits: false });
    expect(toRow(result('200 szt wkręty do drewna 5x60'), undefined)).toMatchObject({ quantity: 1, status: 'good' });
    expect(toRow(result('150 szt wkręty do drewna 5x60'), undefined)).toMatchObject({ quantity: 1, status: 'check' });
  });

  it('offers suggestions for an unmatched line without picking one', () => {
    const row = toRow(result('kawa ziarnista 1 kg'), undefined);
    expect(row).toMatchObject({ product: null, status: 'none' });
  });

  it('a skipped line has no product and adds nothing to the total', () => {
    const row = toRow(result('2x TD-PCD-125'), '');
    expect(row).toMatchObject({ product: null, status: 'skipped' });
    expect(orderTotal([row, toRow(result('2x KSK-BI'), undefined)])).toBeCloseTo(95.98);
  });

  it('ignores a stored choice that is no longer among the suggestions', () => {
    expect(toRow(result('2x TD-PCD-125'), 'something-else').status).toBe('exact');
  });
});

describe('addToOrder', () => {
  it('appends a product and then raises its quantity', () => {
    const once = addToOrder('5 par rękawic', 'YDY-3x2.5');
    expect(once).toBe('5 par rękawic\n1x YDY-3x2.5');
    expect(addToOrder(once, 'YDY-3x2.5')).toBe('5 par rękawic\n2x YDY-3x2.5');
    expect(parseOrder(once)[1]).toMatchObject({ quantity: 1, query: 'YDY-3x2.5' });
    expect(addToOrder('', 'KAM')).toBe('1x KAM');
  });
});

describe('adding to a one-line list', () => {
  it('keeps the items that were separated by commas', () => {
    const text = addToOrder('2x KSK-BI, silikon sanitarny biały, 4 szt.', 'TD-PCD-125');
    expect(text.split('\n')).toEqual(['2x KSK-BI', 'silikon sanitarny biały, 4 szt.', '1x TD-PCD-125']);
    expect(parseOrder(text)).toHaveLength(3);
  });

  it('knows which products are on the list', () => {
    expect(isOnList('kask\n3x TD-PCD-125', 'TD-PCD-125')).toBe(true);
    expect(isOnList('3x TD-PCD-125', 'PCD-125')).toBe(false);
  });
});
