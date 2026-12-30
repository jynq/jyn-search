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
  mustBeTop?: number;
  forbidden?: string[];
};

export type EvalOrderLine = { line: string; quantity: number; relevant: string[] };

export type EvalNoMatch = { q: string; inCatalog: boolean; holdout: boolean };
