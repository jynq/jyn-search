import { describe, expect, it } from 'vitest';
import { loadEngine } from '../scripts/node-assets';
import { matchOrderLine, orderCsv, parseOrder, toSaleQuantity } from '../src/search/order';

const engine = loadEngine();
const parse = (line: string) => parseOrder(line)[0];
const match = (line: string) => matchOrderLine(engine, parse(line), null);

describe('parseOrder', () => {
  it.each([
    ['10x tarcza do betonu 125', 10, null, 'tarcza do betonu 125'],
    ['10 x tarcza', 10, null, 'tarcza'],
    ['5 par rękawic', 5, 'szt', 'rękawic'],
    ['TD-PCD-125', 1, null, 'TD-PCD-125'],
    ['TD-PCD-125 4', 4, null, 'TD-PCD-125'],
    ['SZK-125-900; 3', 3, null, 'SZK-125-900'],
    ['YDY-3x2.5\t100', 100, null, 'YDY-3x2.5'],
    ['100 m przewód YDYp 3x2,5', 100, 'm', 'przewód YDYp 3x2,5'],
    ['przewód YDYp 5x2,5 - 50 m', 50, 'm', 'przewód YDYp 5x2,5'],
    ['złączka pex 16 mm x 20', 20, null, 'złączka pex 16 mm'],
    ['wkręty do drewna 5x60 2 opak', 2, 'opak', 'wkręty do drewna 5x60'],
    ['4x40 wkręty', 1, null, '4x40 wkręty'],
    ['fuga szara 5 kg, 2 szt', 2, 'szt', 'fuga szara 5 kg'],
    ['gładź gipsowa 20 kg', 1, null, 'gładź gipsowa 20 kg'],
    ['1. poziomica 120 cm - 2 szt.', 2, 'szt', 'poziomica 120 cm'],
    ['- 2x miara zwijana 5 m', 2, null, 'miara zwijana 5 m'],
    ['zawór kulowy 3/4 szt. 4', 4, 'szt', 'zawór kulowy 3/4'],
    ['wałek 25 cm 3x', 3, null, 'wałek 25 cm'],
    ['8 zaworów kulowych 1/2"', 8, null, 'zaworów kulowych 1/2"'],
  ])('%s', (line, quantity, unit, query) => {
    expect(parse(line)).toMatchObject({ quantity, unit, query });
  });

  it('skips empty lines and splits a one-line list on commas between items', () => {
    expect(parseOrder('2x kask\n\n  \n3x gogle').map((l) => l.quantity)).toEqual([2, 3]);
    expect(parseOrder('10x tarcza do betonu 125, 5 par rękawic, TD-PCD-125').map((l) => l.query)).toEqual([
      'tarcza do betonu 125',
      'rękawic',
      'TD-PCD-125',
    ]);
    expect(parseOrder('przewód 3x2,5')).toHaveLength(1);
  });
});

describe('matchOrderLine', () => {
  it('recognises a product code inside a longer line', () => {
    const m = match('KSK-BI kask biały 4 szt');
    expect(m.status).toBe('exact');
    expect(m.candidates[0].id).toBe('kask-bialy');
  });

  it('accepts a full name with the right size', () => {
    const m = match('2 szt poziomica 120 cm');
    expect(m.status).toBe('good');
    expect(m.candidates[0].id).toMatch(/^poziomica-120/);
  });

  it('prefers the in-stock variant when two products have the same name', () => {
    expect(match('kask ochronny z regulacją biały').candidates[0].id).toBe('kask-bialy');
    expect(match('2 opak wkręty do płyt gk na taśmie').candidates[0].id).toBe('wkrety-gk-eco');
  });

  it('asks to check when several different products fit', () => {
    expect(match('5 par rękawic').status).toBe('check');
    expect(match('2x wkrętarka 18V').status).toBe('check');
  });

  it('asks to check when the size does not exist', () => {
    expect(match('szlifierka kątowa 150 mm').status).toBe('check');
  });

  it('reports no match for a product outside the catalog', () => {
    expect(match('kawa ziarnista').status).toBe('none');
  });

  it('reads trailing metres as a quantity only when the product is sold by the metre', () => {
    expect(match('przewód YDYp 3x2,5 100 m')).toMatchObject({ quantity: 100, status: 'good' });
    expect(match('przedłużacz bębnowy 50 m')).toMatchObject({ quantity: 1 });
  });

  it('says which size the closest product does not have', () => {
    expect(match('szlifierka kątowa 150 mm').missing).toEqual(['150']);
    expect(match('2 szt poziomica 120 cm').missing).toEqual([]);
  });
});

describe('toSaleQuantity', () => {
  const byId = (id: string) => engine.findById(id)!;

  it('converts pieces to packs when the pack size is known', () => {
    expect(toSaleQuantity(byId('wkrety-drewno-5x60'), 200, 'szt')).toEqual({ quantity: 1, packSize: 200, fits: true });
    expect(toSaleQuantity(byId('wkrety-drewno-5x60'), 450, 'szt')).toEqual({ quantity: 3, packSize: 200, fits: false });
    expect(toSaleQuantity(byId('rekawice-robocze'), 24, 'szt')).toEqual({ quantity: 2, packSize: 12, fits: true });
    expect(toSaleQuantity(byId('wkrety-gk'), 2000, 'szt')).toEqual({ quantity: 2, packSize: 1000, fits: true });
  });

  it('treats a bag, a bucket or a set as one piece', () => {
    expect(toSaleQuantity(byId('fuga-szara'), 2, 'szt')).toEqual({ quantity: 2, packSize: null, fits: true });
    expect(toSaleQuantity(byId('wiertla-hss-zestaw-19'), 2, 'szt')).toEqual({ quantity: 2, packSize: null, fits: true });
  });

  it('does not guess between units that cannot be converted', () => {
    expect(toSaleQuantity(byId('peszel-16'), 100, 'm')).toEqual({ quantity: 100, packSize: null, fits: false });
    expect(toSaleQuantity(byId('kask-bialy'), 3, null)).toEqual({ quantity: 3, packSize: null, fits: true });
  });
});

describe('orderCsv', () => {
  const headers = { line: 'Pozycja', sku: 'Kod', name: 'Nazwa', quantity: 'Ilość', unit: 'Jm', price: 'Cena netto', total: 'Wartość netto', stock: 'Dostępność', status: 'Uwagi' };
  const product = engine.products.find((p) => p.id === 'zawor-kulowy-1-2')!;

  it('writes an Excel-friendly file with decimal commas', () => {
    const csv = orderCsv([{ line: '8 zaworów 1/2"', product: { ...product, priceNet: 12.5 }, quantity: 8, stock: 'Dostępny', status: '' }], headers, ',');
    const [head, row] = csv.replace('\ufeff', '').split('\r\n');
    expect(csv.startsWith('\ufeff')).toBe(true);
    expect(head).toBe('Pozycja;Kod;Nazwa;Ilość;Jm;Cena netto;Wartość netto;Dostępność;Uwagi');
    expect(row).toContain('"8 zaworów 1/2"""');
    expect(row).toContain(';8;szt;12,50;100,00;');
  });

  it('keeps unmatched lines and defuses formulas', () => {
    const csv = orderCsv([{ line: '=HYPERLINK("x")', product: null, quantity: 1, stock: '', status: 'Brak' }], headers, '.');
    expect(csv).toContain(`"'=HYPERLINK(""x"")";;;1;;;;;Brak`);
  });
});
