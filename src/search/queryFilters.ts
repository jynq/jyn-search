import type { Filters, StockFilter } from './filters';

/** The part of the filters that can be written in the query itself. */
export type TextFilters = Pick<Filters, 'priceMin' | 'priceMax' | 'stock'>;

export type FilterPhrase = { kind: 'price' | 'stock'; text: string; start: number; end: number } & Partial<TextFilters>;

export type ParsedQuery = { rest: string; filters: TextFilters; phrases: FilterPhrase[] };

const NUM = String.raw`(\d{1,3}(?:[ \u00a0.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?!\d)(\s*tys\.?)?`;
const CURRENCY = String.raw`\s*(?:zł|zl|pln|złotych|zlotych)(?![\p{L}\d])`;
const START = String.raw`(?<![\p{L}\d])(?:w\s+cenie\s+)?`;
const END = String.raw`(?![\p{L}\d])`;
const re = (source: string) => new RegExp(source, 'iu');

/** A price needs a currency, otherwise "klucz do 46 mm" would become a filter. */
const PRICE_PATTERNS: { pattern: RegExp; kind: 'range' | 'max' | 'min' }[] = [
  { kind: 'range', pattern: re(`${START}(?:od|from|between)\\s+${NUM}(?:${CURRENCY})?\\s+(?:do|to|and)\\s+${NUM}${CURRENCY}`) },
  { kind: 'range', pattern: re(`${START}${NUM}\\s*[-–]\\s*${NUM}${CURRENCY}`) },
  {
    kind: 'max',
    pattern: re(
      `${START}(?:do|max\\.?|maks\\.?|maksymalnie|poni[żz]ej|mniej\\s+ni[żz]|ta[ńn]sz\\p{L}*\\s+ni[żz]|under|below|up\\s+to|less\\s+than|cheaper\\s+than)\\s+${NUM}${CURRENCY}`,
    ),
  },
  { kind: 'max', pattern: re(`${START}(?:ta[ńn]sz\\p{L}*\\s+ni[żz]|cheaper\\s+than)\\s+${NUM}${END}`) },
  {
    kind: 'min',
    pattern: re(
      `${START}(?:od|min\\.?|minimum|powy[żz]ej|ponad|wi[ęe]cej\\s+ni[żz]|dro[żz]sz\\p{L}*\\s+ni[żz]|over|above|from|more\\s+than)\\s+${NUM}${CURRENCY}`,
    ),
  },
];

const AVAILABLE = String.raw`(?:dost[ęe]pn\p{L}*\s+)`;
const STOCK_PATTERNS: { pattern: RegExp; stock: StockFilter }[] = [
  {
    stock: 'within-week',
    pattern: re(
      `${START}(?:${AVAILABLE}|wysy[łl]ka\\s+|dostawa\\s+)?(?:(?:do|w\\s+ci[ąa]gu|within|in)\\s+5\\s+(?:dni|days)(?:\\s+roboczych)?|w\\s+(?:ci[ąa]gu\\s+tygodnia|tydzie[ńn])|within\\s+a\\s+week)${END}`,
    ),
  },
  {
    stock: 'available',
    pattern: re(`${START}(?:${AVAILABLE}?(?:od\\s+r[ęe]ki|od\\s+zaraz|na\\s+stanie|w\\s+magazynie)|(?:available\\s+)?in\\s+stock|available\\s+now|dost[ęe]pn[aey])${END}`),
  },
];

function toNumber(digits: string, thousands: string | undefined): number {
  const plain = /^\d{1,3}(?:[ \u00a0.,]\d{3})+/.test(digits)
    ? digits.replace(/[ \u00a0.,](?=\d{3}(?!\d))/g, '').replace(',', '.')
    : digits.replace(',', '.');
  return Number(plain) * (thousands ? 1000 : 1);
}

const tidy = (s: string) =>
  s
    .replace(/\s+/g, ' ')
    .replace(/\s+,/g, ',')
    .replace(/,(?:\s*,)+/g, ',')
    .replace(/^[\s,]+|[\s,]+$/g, '');

function priceFilters(kind: 'range' | 'max' | 'min', m: RegExpExecArray): Partial<TextFilters> {
  const first = toNumber(m[1], m[2]);
  if (kind === 'max') return { priceMax: first };
  if (kind === 'min') return { priceMin: first };
  const second = toNumber(m[3], m[4]);
  return { priceMin: Math.min(first, second), priceMax: Math.max(first, second) };
}

export function parseQueryFilters(query: string): ParsedQuery {
  const filters: TextFilters = { priceMin: null, priceMax: null, stock: 'any' };
  const phrases: FilterPhrase[] = [];

  const add = (kind: FilterPhrase['kind'], m: RegExpExecArray, values: Partial<TextFilters>) => {
    phrases.push({ kind, text: m[0], start: m.index, end: m.index + m[0].length, ...values });
    Object.assign(filters, values);
  };
  for (const { pattern, kind } of PRICE_PATTERNS) {
    const m = pattern.exec(query);
    if (!m) continue;
    add('price', m, priceFilters(kind, m));
    break;
  }
  for (const { pattern, stock } of STOCK_PATTERNS) {
    const m = pattern.exec(query);
    if (!m) continue;
    add('stock', m, { stock });
    break;
  }
  if (phrases.length === 0) return { rest: query, filters, phrases };

  phrases.sort((a, b) => a.start - b.start);
  let rest = '';
  let pos = 0;
  for (const p of phrases) {
    rest += query.slice(pos, p.start) + ' ';
    pos = Math.max(pos, p.end);
  }
  return { rest: tidy(rest + query.slice(pos)), filters, phrases };
}

export function removePhrase(query: string, phrase: FilterPhrase): string {
  return tidy(`${query.slice(0, phrase.start)} ${query.slice(phrase.end)}`);
}

const STRICTNESS: StockFilter[] = ['any', 'within-week', 'available'];

/** Filters from the panel and from the text apply together, so the stricter value wins. */
export function mergeFilters(panel: Filters, text: TextFilters): Filters {
  const pick = (a: number | null, b: number | null, choose: (...n: number[]) => number) => (a == null ? b : b == null ? a : choose(a, b));
  return {
    categories: panel.categories,
    priceMin: pick(panel.priceMin, text.priceMin, Math.max),
    priceMax: pick(panel.priceMax, text.priceMax, Math.min),
    stock: STRICTNESS[Math.max(STRICTNESS.indexOf(panel.stock), STRICTNESS.indexOf(text.stock))],
  };
}
