import { describe, expect, it } from 'vitest';
import catalog from '../data/catalog.json';
import type { Product } from '../src/data/types';
import { highlightTerms } from '../src/search/highlight';
import { createLexicalIndex } from '../src/search/lexical';
import { fold, normalizeSku, splitSentences } from '../src/search/text';

const index = createLexicalIndex(catalog as Product[]);

describe('text helpers', () => {
  it('fold strips Polish diacritics, including ł', () => {
    expect(fold('Łączniki ŻÓŁTE')).toBe('laczniki zolte');
  });
  it('normalizeSku ignores case and separators', () => {
    expect(normalizeSku('td pcd 125')).toBe(normalizeSku('TD-PCD-125'));
  });
  it('splitSentences keeps decimals together', () => {
    expect(splitSentences('Moc 1,5 kW. Tarcza 125 mm. Gwint M14.')).toEqual(['Moc 1,5 kW.', 'Tarcza 125 mm.', 'Gwint M14.']);
  });
});

describe('lexical index', () => {
  it('finds a product by exact SKU, any case, and marks it', () => {
    const [hit] = index.search('td-pcd-125');
    expect(hit.id).toBe('tarcza-pcd-125');
    expect(hit.exactSku).toBe(true);
  });

  it('matches without Polish diacritics', () => {
    expect(index.search('poziomica aluminiowa').at(0)?.id).toMatch(/^poziomica/);
    expect(index.search('wkretarka')[0].id).toMatch(/^wkretarka/);
  });

  it('ignores stop words, so a long problem query does not match on "do"', () => {
    const hits = index.search('coś do usuwania starego kleju z posadzki');
    expect(hits.every((h) => h.coverage >= 0.5)).toBe(true);
  });

  it('returns matched terms for highlighting', () => {
    const hit = index.search('silikon sanitarny')[0];
    expect(hit.terms).toEqual(expect.arrayContaining(['silikon', 'sanitarny']));
  });
});

describe('highlightTerms', () => {
  it('marks words whose folded form matched', () => {
    expect(highlightTerms('Kołki rozporowe 8 mm', ['kolki'])).toEqual([
      { text: 'Kołki', hit: true },
      { text: ' rozporowe 8 mm', hit: false },
    ]);
  });
  it('returns the text unchanged when nothing matched', () => {
    expect(highlightTerms('abc', [])).toEqual([{ text: 'abc', hit: false }]);
  });
});
