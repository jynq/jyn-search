import type { Product } from '../data/types';
import { type MatchStatus, type OrderUnit, type SaleQuantity, splitOrder, toSaleQuantity } from '../search/order';
import type { OrderResult } from '../worker/protocol';

export type RowStatus = MatchStatus | 'chosen' | 'skipped';
export type Row = {
  line: string;
  product: Product | null;
  ordered: { quantity: number; unit: OrderUnit | null };
  missing: string[];
  status: RowStatus;
} & SaleQuantity;

/** Product id picked by the user for a line, '' to skip the line. Keyed by the line's text, so edits elsewhere keep it. */
export type Choices = Record<string, string>;

export function toRow({ line, match, substitutes }: OrderResult, choice: string | undefined): Row {
  const { quantity, unit, status, candidates, missing } = match;
  const base = { line: line.raw, ordered: { quantity, unit } };
  const unsold = { ...base, product: null, quantity, packSize: null, fits: true, missing: [] };
  if (choice === '') return { ...unsold, status: 'skipped' };

  const chosen = [...candidates, ...substitutes.map((s) => s.product)].find((p) => p.id === choice);
  if (chosen) return { ...base, ...toSaleQuantity(chosen, quantity, unit), product: chosen, missing: [], status: 'chosen' };

  const [top] = candidates;
  if (!top || status === 'none') return { ...unsold, status: 'none' };
  const sale = toSaleQuantity(top, quantity, unit);
  return { ...base, ...sale, product: top, missing, status: sale.fits ? status : 'check' };
}

export const orderTotal = (rows: Row[]) => rows.reduce((sum, r) => sum + (r.product?.priceNet ?? 0) * r.quantity, 0);

const isLineFor = (sku: string) => (line: string) => /^\d+x /.test(line) && line.slice(line.indexOf(' ') + 1) === sku;

export const isOnList = (text: string, sku: string) => text.split('\n').some(isLineFor(sku));

/** The pasted text is the only source of the order, so adding a product edits the text. */
export function addToOrder(text: string, sku: string): string {
  const trimmed = text.trim();
  // A second line would stop a comma-separated list from being split, so it becomes one item per line first.
  const lines = trimmed.includes('\n') ? trimmed.split('\n') : splitOrder(trimmed);
  const at = lines.findIndex(isLineFor(sku));
  if (at < 0) return [...lines, `1x ${sku}`].join('\n');
  lines[at] = `${Number.parseInt(lines[at], 10) + 1}x ${sku}`;
  return lines.join('\n');
}
