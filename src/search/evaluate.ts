import type { EvalQuery, QueryType } from '../data/types';
import { EMPTY_FILTERS } from './filters';
import type { Mode } from './fusion';
import type { SearchEngine } from './engine';

/** "kask*" matches every product whose id starts with "kask"; otherwise ids must match exactly. */
export function isRelevant(id: string, relevant: string[]): boolean {
  return relevant.some((r) => (r.endsWith('*') ? id === r.slice(0, -1) || id.startsWith(r.slice(0, -1) + '-') : id === r));
}

export type QueryOutcome = {
  query: EvalQuery;
  /** 1-based rank of the first relevant result, or null if none in the top 10. */
  firstRelevantRank: number | null;
  rr: number;
  recall5: boolean;
  ndcg10: number;
  top: string[];
};

export type Metrics = { mrr: number; recall5: number; ndcg10: number; n: number };

export function evaluateQuery(ids: string[], query: EvalQuery): QueryOutcome {
  const top = ids.slice(0, 10);
  const idx = top.findIndex((id) => isRelevant(id, query.relevant));
  const firstRelevantRank = idx >= 0 ? idx + 1 : null;
  let dcg = 0;
  top.forEach((id, i) => {
    if (isRelevant(id, query.relevant)) dcg += 1 / Math.log2(i + 2);
  });
  // Ideal DCG: as many relevant hits as the query names (families count as up to 3), capped at 10.
  const idealCount = Math.min(10, query.relevant.reduce((n, r) => n + (r.endsWith('*') ? 3 : 1), 0));
  let idcg = 0;
  for (let i = 0; i < idealCount; i++) idcg += 1 / Math.log2(i + 2);
  return {
    query,
    firstRelevantRank,
    rr: firstRelevantRank ? 1 / firstRelevantRank : 0,
    recall5: firstRelevantRank != null && firstRelevantRank <= 5,
    ndcg10: idcg ? Math.min(1, dcg / idcg) : 0,
    top,
  };
}

export function aggregate(outcomes: QueryOutcome[]): Metrics {
  const n = outcomes.length || 1;
  return {
    mrr: outcomes.reduce((s, o) => s + o.rr, 0) / n,
    recall5: outcomes.filter((o) => o.recall5).length / n,
    ndcg10: outcomes.reduce((s, o) => s + o.ndcg10, 0) / n,
    n: outcomes.length,
  };
}

export type EvalReport = Record<Mode, { all: Metrics; byType: Partial<Record<QueryType, Metrics>>; outcomes: QueryOutcome[] }>;

export function runEval(
  engine: SearchEngine,
  queries: EvalQuery[],
  queryVectors: Float32Array[],
  opts: { vectorWeight: number } = { vectorWeight: 0.6 },
): EvalReport {
  const modes: Mode[] = ['lexical', 'semantic', 'hybrid'];
  const report = {} as EvalReport;
  for (const mode of modes) {
    const outcomes = queries.map((q, i) => {
      const res = engine.search(q.q, queryVectors[i], { mode, vectorWeight: opts.vectorWeight, filters: EMPTY_FILTERS, limit: 10 });
      return evaluateQuery(
        res.results.map((r) => r.product.id),
        q,
      );
    });
    const types = [...new Set(queries.map((q) => q.type))];
    report[mode] = {
      all: aggregate(outcomes),
      byType: Object.fromEntries(types.map((t) => [t, aggregate(outcomes.filter((o) => o.query.type === t))])),
      outcomes,
    };
  }
  return report;
}
