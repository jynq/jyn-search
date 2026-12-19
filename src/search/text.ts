import { CATEGORY_LABELS } from '../data/categories';
import type { Product } from '../data/types';

/** Lowercase and strip Polish diacritics, so "Łączniki" and "laczniki" match. */
export function fold(s: string): string {
  return s
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** SKU comparison ignores case and separators: "td pcd 125" == "TD-PCD-125". */
export function normalizeSku(s: string): string {
  return fold(s).replace(/[^a-z0-9]/g, '');
}

/** Splits a description into sentences. Used identically at build time and at query time. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ0-9])/u)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** The text that represents a product in vector space. */
export function productEmbeddingText(p: Product): string {
  return `${p.name}. ${CATEGORY_LABELS[p.category].pl}. ${p.description}`;
}

export function specsText(p: Product): string {
  return Object.entries(p.specs)
    .map(([k, v]) => `${k} ${v}`)
    .join(' ');
}
