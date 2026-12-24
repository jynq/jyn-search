export const CATEGORIES = [
  'elektronarzedzia',
  'tarcze-i-koncowki',
  'narzedzia-reczne',
  'chemia-budowlana',
  'mocowania',
  'bhp',
  'pomiarowe',
  'hydraulika',
  'elektryka',
  'wykonczenia',
  'izolacje',
  'spawalnictwo',
  'pneumatyka',
  'transport-i-dostep',
] as const;

export type Category = (typeof CATEGORIES)[number];

export type Stock = 'available' | 'order-3-5-days' | 'unavailable';

export type Product = {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: Category;
  /** 2–4 technical sentences. Never written in "problem" language. */
  description: string;
  specs: Record<string, string>;
  priceNet: number;
  stock: Stock;
  unit: 'szt' | 'opak' | 'kg' | 'm' | 'l';
};

export type QueryType = 'sku' | 'name' | 'problem' | 'english';

export type EvalQuery = {
  q: string;
  type: QueryType;
  relevant: string[];
  /** If set, at least one relevant product must be within the top N in hybrid mode. */
  mustBeTop?: number;
  /** Word stems that must NOT occur in the relevant products' text (keeps the data honest). */
  forbidden?: string[];
};

/** One pasted order line with its expected reading. An empty `relevant` means the catalog has no such product. */
export type EvalOrderLine = { line: string; quantity: number; relevant: string[] };

/** Queries for the "no good match" message. The holdout part was never used to choose its thresholds. */
export type EvalNoMatch = { q: string; inCatalog: boolean; holdout: boolean };
