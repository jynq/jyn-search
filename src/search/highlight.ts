import { fold } from './text';

export type Segment = { text: string; hit: boolean };

/**
 * Splits text into segments, marking words whose folded form is one of the
 * matched index terms. Whitespace and punctuation are kept as-is.
 */
export function highlightTerms(text: string, terms: string[]): Segment[] {
  if (terms.length === 0) return [{ text, hit: false }];
  const set = new Set(terms);
  const parts = text.split(/([\p{L}\p{N}]+(?:[.,/][\p{N}]+)*)/u);
  const out: Segment[] = [];
  for (const part of parts) {
    if (!part) continue;
    const hit = set.has(fold(part));
    const last = out.at(-1);
    if (last && last.hit === hit) last.text += part;
    else out.push({ text: part, hit });
  }
  return out;
}
