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
  /** Stable, readable id, e.g. "tarcza-pcd-125". */
  id: string;
  /** Catalog code, e.g. "TD-PCD-125". */
  sku: string;
  name: string;
  brand: string;
  category: Category;
  /** 2–4 technical sentences. Never written in "problem" language. */
  description: string;
  specs: Record<string, string>;
  /** Net price in PLN, as usual in B2B. */
  priceNet: number;
  stock: Stock;
  unit: 'szt' | 'opak' | 'kg' | 'm' | 'l';
};

export type QueryType = 'sku' | 'name' | 'problem' | 'english';

export type EvalQuery = {
  q: string;
  type: QueryType;
  /** Product ids considered relevant. */
  relevant: string[];
  /** If set, at least one relevant product must be within the top N in hybrid mode. */
  mustBeTop?: number;
  /** Word stems that must NOT occur in the relevant products' text (keeps the data honest). */
  forbidden?: string[];
};
