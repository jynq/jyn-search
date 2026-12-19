/**
 * Expands hand-written templates into data/catalog.json.
 * Deterministic: the same templates always give the same catalog (seeded by product id),
 * so eval queries can reference product ids safely.
 *
 * Usage: npm run catalog
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Product, Stock } from '../src/data/types';
import { TEMPLATES, type Template } from './catalog-templates';

/** Small string hash → [0, 1). Keeps stock and price jitter stable per product. */
function rand(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10_000) / 10_000;
}

function stockFor(id: string): Stock {
  const r = rand(`stock:${id}`);
  if (r < 0.68) return 'available';
  if (r < 0.9) return 'order-3-5-days';
  return 'unavailable';
}

function roundPrice(p: number): number {
  if (p < 20) return Math.round(p * 100) / 100;
  return Math.round(p) - 0.01;
}

/** A cheaper "economy" line for selected categories, as many B2B wholesalers carry two brands. */
const ECONOMY_CATEGORIES = new Set(['elektronarzedzia', 'narzedzia-reczne', 'bhp', 'pomiarowe', 'tarcze-i-koncowki', 'mocowania', 'elektryka', 'hydraulika', 'spawalnictwo', 'pneumatyka', 'transport-i-dostep']);
const ECONOMY_BRAND = 'Budmax';

function expand(t: Template): Product[] {
  const variants = t.variants ?? [{ key: '', sku: '', name: '', price: t.price, specs: {} }];
  const products: Product[] = [];
  for (const variant of variants) {
    const id = variant.key ? `${t.key}-${variant.key}` : t.key;
    const sku = variant.sku ? `${t.sku}-${variant.sku}` : t.sku;
    const name = variant.name ? `${t.name} ${variant.name}` : t.name;
    const jitter = 0.97 + rand(`price:${id}`) * 0.06;
    products.push({
      id,
      sku,
      name,
      brand: t.brand,
      category: t.category,
      description: t.description,
      specs: { ...t.specs, ...variant.specs },
      priceNet: roundPrice(variant.price * jitter),
      stock: stockFor(id),
      unit: t.unit ?? 'szt',
    });
  }
  return products;
}

function economy(p: Product): Product {
  const id = `${p.id}-eco`;
  return {
    ...p,
    id,
    sku: `BM-${p.sku}`,
    brand: ECONOMY_BRAND,
    description: `${p.description} Linia ekonomiczna do prac okresowych.`,
    priceNet: roundPrice(p.priceNet * 0.68),
    stock: stockFor(id),
  };
}

const base = TEMPLATES.flatMap(expand);
const eco = base.filter((p) => ECONOMY_CATEGORIES.has(p.category) && rand(`eco:${p.id}`) < 0.6).map(economy);
const catalog = [...base, ...eco].sort((a, b) => a.category.localeCompare(b.category) || a.id.localeCompare(b.id));

const ids = new Set<string>();
const skus = new Set<string>();
for (const p of catalog) {
  if (ids.has(p.id)) throw new Error(`Duplicate id ${p.id}`);
  if (skus.has(p.sku)) throw new Error(`Duplicate sku ${p.sku}`);
  ids.add(p.id);
  skus.add(p.sku);
}

const out = resolve(import.meta.dirname, '../data/catalog.json');
writeFileSync(out, JSON.stringify(catalog, null, 2) + '\n');
console.log(`Wrote ${catalog.length} products (${base.length} base + ${eco.length} economy) to ${out}`);
