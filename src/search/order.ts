import type { Product } from '../data/types';
import { DEFAULT_OPTIONS, type SearchEngine } from './engine';
import { EMPTY_FILTERS } from './filters';
import { STOPWORDS } from './stopwords';
import { fold, specsText } from './text';

export type OrderUnit = Product['unit'];

export type OrderLine = {
  raw: string;
  quantity: number;
  unit: OrderUnit | null;
  query: string;
  /** "… 100 m" at the end: a quantity if the product is sold by the metre, otherwise its size. */
  measure: { quantity: number; unit: OrderUnit; query: string } | null;
};

/** exact: product code; good: one product fits; check: a guess or several products fit; none: nothing close. */
export type MatchStatus = 'exact' | 'good' | 'check' | 'none';

export type OrderMatch = {
  status: MatchStatus;
  quantity: number;
  /** The unit written in the line, if any. */
  unit: OrderUnit | null;
  /** Sizes from the line that the first candidate does not have. */
  missing: string[];
  candidates: Product[];
};

/** Bags and rolls count as pieces: `toSaleQuantity` turns pieces into packs where the catalog sells packs. */
const COUNT_UNITS: [OrderUnit, string][] = [
  ['szt', String.raw`szt(?:uk\p{L}*)?|pcs?|pieces?|par(?:a|y)?|pairs?|work\p{L}*|worek|bags?|rol(?:ka|ki|ek)|rolls?|ryz\p{L}*`],
  ['opak', String.raw`op(?:ak(?:owa\p{L}+)?)?|packs?|paczk?\p{L}*|kartony?|karton[óo]w|kpl|komplet\p{L}*|zgrzew\p{L}*`],
];
const MEASURE_UNITS: [OrderUnit, string][] = [
  ['m', String.raw`mb|m|metr\p{L}*`],
  ['kg', 'kg'],
  ['l', String.raw`l|litr\p{L}*`],
];
const any = (units: [OrderUnit, string][]) => units.map(([, s]) => s).join('|');
const COUNT = `(${any(COUNT_UNITS)})(?![\\p{L}\\d])\\.?`;
const MEASURE = `(${any(MEASURE_UNITS)})(?![\\p{L}\\d²³/])\\.?`;
const ANY_UNIT = `(${any([...COUNT_UNITS, ...MEASURE_UNITS])})(?![\\p{L}\\d²³/])\\.?`;
const N = String.raw`(?<![\d.,/x×-])(\d+(?:[.,]\d+)?)`;
const re = (source: string) => new RegExp(source, 'iu');

/** Order matters: the most explicit way of writing a quantity wins. */
const QUANTITY_PATTERNS: { pattern: RegExp; quantity: number; unit?: number }[] = [
  { pattern: re(`(?:^|\\s)${COUNT}\\s*:?\\s*(\\d+)$`), quantity: 2, unit: 1 },
  { pattern: re(`^(\\d+)\\s*[x×]\\s*(?=[^\\d\\s])`), quantity: 1 },
  { pattern: re(`${N}\\s*${COUNT}`), quantity: 1, unit: 2 },
  { pattern: re(`\\s[x×]\\s*(\\d+)$`), quantity: 1 },
  { pattern: re(`\\s(\\d+)\\s*[x×]$`), quantity: 1 },
  { pattern: re(`^${N}\\s*${MEASURE}\\s+(?=\\p{L})`), quantity: 1, unit: 2 },
  { pattern: re(`(?:\\t|;|,\\s|\\s[-–]\\s)\\s*(\\d+(?:[.,]\\d+)?)\\s*(?:${ANY_UNIT})?$`), quantity: 1, unit: 2 },
  { pattern: re(String.raw`(?<=^\S*\p{L}\S*-\S*)\s+(\d+)$`), quantity: 1 },
  { pattern: re(String.raw`^(\d+)\s+(?=\p{L}{4,})`), quantity: 1 },
];
const TRAILING_MEASURE = re(`\\s${N}\\s*${MEASURE}$`);

const toNumber = (s: string) => Number(s.replace(',', '.'));
const trimPunctuation = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, '');

function toUnit(text: string | undefined): OrderUnit | null {
  if (!text) return null;
  return [...COUNT_UNITS, ...MEASURE_UNITS].find(([, s]) => re(`^(?:${s})$`).test(text))?.[0] ?? null;
}

const cut = (s: string, m: RegExpExecArray) => trimPunctuation(`${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`);

function parseLine(raw: string): OrderLine {
  const text = raw.replace(/^\s*(?:[-–•*]\s+|\d{1,3}[.)]\s+)/, '').trim();
  for (const p of QUANTITY_PATTERNS) {
    const m = p.pattern.exec(text);
    const quantity = m ? toNumber(m[p.quantity]) : 0;
    const query = m ? cut(text, m) : '';
    if (m && quantity > 0 && query) {
      return { raw, quantity, unit: p.unit ? toUnit(m[p.unit]) : null, query, measure: null };
    }
  }
  const m = TRAILING_MEASURE.exec(text);
  const measure = m && { quantity: toNumber(m[1]), unit: toUnit(m[2])!, query: cut(text, m) };
  return { raw, quantity: 1, unit: null, query: trimPunctuation(text), measure };
}

const ONLY_QUANTITY = re(`^\\s*\\d+(?:[.,]\\d+)?\\s*(?:${ANY_UNIT})?\\s*$`);

/** One item per line. A list written as a single sentence is split on commas instead. */
export function splitOrder(text: string): string[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length !== 1) return lines;
  return lines[0].split(/,\s+/).reduce<string[]>((out, part) => {
    if (out.length && ONLY_QUANTITY.test(part)) out[out.length - 1] += `, ${part}`;
    else if (part.trim()) out.push(part.trim());
    return out;
  }, []);
}

export const parseOrder = (text: string): OrderLine[] => splitOrder(text).map(parseLine).filter((l) => l.query);

/** Sizes such as 125, 3x2,5, 1/2" or 18V. A wrong size is a wrong product, whatever the text says. */
function numbersIn(text: string): Set<string> {
  const found = text.match(/\d+(?:[.,/]\d+)?/g) ?? [];
  return new Set(found.map((n) => (n.includes('/') ? n : String(toNumber(n)))));
}

const UNIT_WORDS = new Set(['mm', 'cm', 'm', 'mb', 'kg', 'g', 'l', 'ml', 'v', 'w', 'kw', 'a', 'ma', 'szt', 'opak', 'op', 'rozmiar', 'rozm', 'fi', 'x']);

function words(text: string): string[] {
  return fold(text)
    .split(/[^\p{L}\d]+/u)
    .filter((w) => w && !/\d/.test(w) && !UNIT_WORDS.has(w) && !STOPWORDS.has(w));
}

/** Type codes such as B16, M10 or FFP3. */
const typeCodes = (text: string): string[] => fold(text).match(/(?<![a-z\d])[a-z]+\d+(?![a-z\d])/g) ?? [];

/** Tolerates Polish endings ("kleju" and "klej"), but not a different word. */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const shorter = Math.min(a.length, b.length);
  let common = 0;
  while (common < shorter && a[common] === b[common]) common++;
  return common >= 3 && common >= shorter - 2 && Math.max(a.length, b.length) - common <= 4;
}

type Fit = { product: Product; missing: string[]; words: boolean; related: boolean };

function fit(query: string, product: Product): Fit {
  const sizes = numbersIn(`${product.name} ${product.sku} ${specsText(product)}`);
  const names = words(product.name);
  const wanted = words(query);
  return {
    product,
    missing: [...numbersIn(query)].filter((n) => !sizes.has(n)),
    words: wanted.every((w) => names.some((n) => sameWord(w, n))),
    related: wanted.some((w) => names.some((n) => sameWord(w, n))) || typeCodes(query).some((c) => typeCodes(product.name).includes(c)),
  };
}

const CANDIDATES = 5;
const SEARCH_DEPTH = 20;

type Found = Pick<OrderMatch, 'status' | 'candidates' | 'missing'>;

function findProducts(engine: SearchEngine, query: string, vector: Float32Array | null): Found {
  const response = engine.search(query, vector, { ...DEFAULT_OPTIONS, filters: EMPTY_FILTERS, limit: SEARCH_DEPTH });
  const found = response.results.map((r) => r.product);
  const code = engine.findBySku(query);
  if (code) return { status: 'exact', candidates: [code, ...found.filter((p) => p !== code)].slice(0, CANDIDATES), missing: [] };

  const fits = found.map((p) => fit(query, p));
  // Sharing no word, or only a number such as "1 kg", is a suggestion at best.
  if (response.weakMatch || !fits.some((f) => f.related)) return { status: 'none', candidates: found.slice(0, CANDIDATES), missing: [] };

  const hasSizes = (f: Fit) => f.missing.length === 0;
  const score = (f: Fit) => Number(hasSizes(f)) + Number(f.words) * 2;
  fits.sort((a, b) => score(b) - score(a));
  const [top] = fits;
  // Brand variants share a name: any of them is right, so the one in stock goes first.
  const inStockFirst = (a: Fit, b: Fit) => Number(b.product.stock === 'available') - Number(a.product.stock === 'available');
  const isVariant = (f: Fit) => f.product.name === top.product.name;
  const ordered = [...fits.filter(isVariant).sort(inStockFirst), ...fits.filter((f) => !isVariant(f))].map((f) => f.product);
  const fullNames = new Set(fits.filter((f) => hasSizes(f) && f.words).map((f) => f.product.name));
  return { status: fullNames.size === 1 ? 'good' : 'check', candidates: ordered.slice(0, CANDIDATES), missing: top.missing };
}

export function matchOrderLine(engine: SearchEngine, line: OrderLine, vector: Float32Array | null): OrderMatch {
  if (line.measure) {
    const { query, ...measure } = line.measure;
    const match = findProducts(engine, query, vector);
    if (match.status !== 'none' && match.candidates[0]?.unit === measure.unit) return { ...match, ...measure };
  }
  return { ...findProducts(engine, line.query, vector), quantity: line.quantity, unit: line.unit };
}

/** Pieces in one pack, e.g. from "…, 200 szt." or "Opakowanie 12 par". A set is one item however many pieces it has. */
function packSize(p: Product): number | null {
  if (p.unit !== 'opak' || /zestaw/i.test(p.name)) return null;
  const pieces = String.raw`(\d+) (?:szt|par|rolek|kompl)`;
  const m = re(pieces).exec(p.name) ?? re(pieces).exec(p.specs['Ilość'] ?? '') ?? re(`opakowanie ${pieces}`).exec(p.description);
  return m && Number(m[1]);
}

export type SaleQuantity = {
  /** In the product's own unit. */
  quantity: number;
  /** Set when pieces were converted to packs. */
  packSize: number | null;
  /** False when the last pack is not full or the units cannot be converted. */
  fits: boolean;
};

export function toSaleQuantity(product: Product, quantity: number, unit: OrderUnit | null): SaleQuantity {
  if (unit == null || unit === product.unit) return { quantity, packSize: null, fits: true };
  if (unit === 'szt' && product.unit === 'opak') {
    const size = packSize(product);
    if (!size) return { quantity, packSize: null, fits: true };
    return { quantity: Math.ceil(quantity / size), packSize: size, fits: quantity % size === 0 };
  }
  return { quantity, packSize: null, fits: false };
}

export type OrderRow = { line: string; product: Product | null; quantity: number; stock: string; status: string };
export type OrderHeaders = Record<'line' | 'sku' | 'name' | 'quantity' | 'unit' | 'price' | 'total' | 'stock' | 'status', string>;

function cell(value: string): string {
  // A pasted line may start with "=" or "+", which a spreadsheet would run as a formula.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Semicolons and a BOM, so Excel opens the file with columns and Polish letters intact. */
export function orderCsv(rows: OrderRow[], headers: OrderHeaders, decimal: ',' | '.'): string {
  const number = (n: number) => String(n).replace('.', decimal);
  const money = (n: number) => n.toFixed(2).replace('.', decimal);
  const body = rows.map(({ line, product: p, quantity, stock, status }) => [
    cell(line),
    cell(p?.sku ?? ''),
    cell(p?.name ?? ''),
    number(quantity),
    p?.unit ?? '',
    p ? money(p.priceNet) : '',
    p ? money(p.priceNet * quantity) : '',
    cell(stock),
    cell(status),
  ]);
  const { line, sku, name, quantity, unit, price, total, stock, status } = headers;
  return '\ufeff' + [[line, sku, name, quantity, unit, price, total, stock, status].map(cell), ...body].map((r) => r.join(';')).join('\r\n');
}
