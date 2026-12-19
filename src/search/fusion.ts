export type Mode = 'lexical' | 'semantic' | 'hybrid';

/** RRF constant. 60 is the value from the original paper and works well in practice. */
export const RRF_K = 60;

export type RankedId = {
  id: string;
  score: number;
  /** Optional 0..1 confidence that scales this item's contribution in hybrid mode (e.g. lexical query coverage). */
  confidence?: number;
};

export type FusedItem = {
  id: string;
  /** Final fused score (RRF, or the raw score in single-mode). */
  score: number;
  lexical: { rank: number; score: number; confidence: number } | null;
  vector: { rank: number; score: number; confidence: number } | null;
};

export type FusionOptions = {
  mode: Mode;
  /** Weight of the vector list in hybrid mode, 0..1. Lexical gets 1 - vectorWeight. */
  vectorWeight: number;
  /** RRF constant, defaults to RRF_K. */
  k?: number;
  /** Ids that must go first regardless of score (exact SKU hits). */
  pinned?: string[];
};

/**
 * Reciprocal Rank Fusion. Uses only ranks, so BM25 scores (unbounded) and cosine
 * similarities (-1..1) never need to be put on the same scale.
 *   score(d) = wLex / (k + rankLex(d)) + wVec / (k + rankVec(d))
 */
export function fuse(lexical: RankedId[], vector: RankedId[], opts: FusionOptions): FusedItem[] {
  const k = opts.k ?? RRF_K;
  const items = new Map<string, FusedItem>();
  const get = (id: string) => {
    let item = items.get(id);
    if (!item) {
      item = { id, score: 0, lexical: null, vector: null };
      items.set(id, item);
    }
    return item;
  };

  lexical.forEach((h, i) => (get(h.id).lexical = { rank: i + 1, score: h.score, confidence: h.confidence ?? 1 }));
  vector.forEach((h, i) => (get(h.id).vector = { rank: i + 1, score: h.score, confidence: h.confidence ?? 1 }));

  const wVec = opts.mode === 'lexical' ? 0 : opts.mode === 'semantic' ? 1 : clamp01(opts.vectorWeight);
  const wLex = 1 - wVec;

  const out: FusedItem[] = [];
  for (const item of items.values()) {
    if (opts.mode === 'lexical' && !item.lexical) continue;
    if (opts.mode === 'semantic' && !item.vector) continue;
    item.score =
      opts.mode === 'lexical'
        ? item.lexical!.score
        : opts.mode === 'semantic'
          ? item.vector!.score
          : (item.lexical ? (wLex * item.lexical.confidence) / (k + item.lexical.rank) : 0) +
            (item.vector ? (wVec * item.vector.confidence) / (k + item.vector.rank) : 0);
    if (opts.mode === 'hybrid' && item.score === 0) continue;
    out.push(item);
  }

  const pinned = new Set(opts.pinned ?? []);
  out.sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)) || b.score - a.score || a.id.localeCompare(b.id));
  return out;
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}
