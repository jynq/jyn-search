import type { EvalNoMatch, EvalOrderLine, EvalQuery, QueryType } from '../data/types';
import { EMPTY_FILTERS } from './filters';
import { DEFAULT_OPTIONS, type SearchEngine } from './engine';
import { MODES, type Mode } from './fusion';
import { type MatchStatus, matchOrderLine, parseOrder } from './order';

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

function evaluateQuery(ids: string[], query: EvalQuery): QueryOutcome {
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

function aggregate(outcomes: QueryOutcome[]): Metrics {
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
  opts: { vectorWeight: number } = { vectorWeight: DEFAULT_OPTIONS.vectorWeight },
): EvalReport {
  const report = {} as EvalReport;
  for (const mode of MODES) {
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

export type OrderEval = {
  lines: number;
  quantityCorrect: number;
  /** Lines for products the catalog has, and how many of them get the right product first. */
  inCatalog: number;
  topCorrect: number;
  /** Lines the app accepts without asking, and how many of those are right. */
  accepted: number;
  acceptedCorrect: number;
  failures: { line: string; status: MatchStatus; top: string | null }[];
};

export function evaluateOrders(engine: SearchEngine, orders: EvalOrderLine[], vectors: Map<string, Float32Array>): OrderEval {
  const outcomes = orders.map((o) => {
    const line = parseOrder(o.line)[0];
    const match = matchOrderLine(engine, line, vectors.get(line.query) ?? null);
    const top = match.status === 'none' ? null : match.candidates[0];
    return {
      ...o,
      status: match.status,
      top,
      quantityOk: match.quantity === o.quantity,
      accepted: match.status === 'exact' || match.status === 'good',
      correct: top != null && isRelevant(top.id, o.relevant),
    };
  });
  const inCatalog = outcomes.filter((o) => o.relevant.length > 0);
  const accepted = outcomes.filter((o) => o.accepted);
  return {
    lines: outcomes.length,
    quantityCorrect: outcomes.filter((o) => o.quantityOk).length,
    inCatalog: inCatalog.length,
    topCorrect: inCatalog.filter((o) => o.correct).length,
    accepted: accepted.length,
    acceptedCorrect: accepted.filter((o) => o.correct).length,
    failures: outcomes
      .filter((o) => (o.relevant.length > 0 ? !o.correct : o.accepted))
      .map(({ line, status, top }) => ({ line, status, top: top?.name ?? null })),
  };
}

export type NoMatchEval = { holdoutOffTopic: number; holdoutDetected: number; onTopic: number; falseAlarms: number };

/** False alarms are counted on every on-topic query there is, because hiding good results is the worse mistake. */
export function evaluateNoMatch(engine: SearchEngine, onTopic: EvalQuery[], extra: EvalNoMatch[], vectors: Map<string, Float32Array>): NoMatchEval {
  const isWeak = (q: string) =>
    engine.search(q, vectors.get(q) ?? null, { ...DEFAULT_OPTIONS, filters: EMPTY_FILTERS }).weakMatch;
  const off = extra.filter((x) => x.holdout && !x.inCatalog);
  const on = [...onTopic.map((x) => x.q), ...extra.filter((x) => x.inCatalog).map((x) => x.q)];
  return {
    holdoutOffTopic: off.length,
    holdoutDetected: off.filter((x) => isWeak(x.q)).length,
    onTopic: on.length,
    falseAlarms: on.filter(isWeak).length,
  };
}

export type QualityReport = {
  products: number;
  queries: number;
  modes: Record<Mode, Omit<Metrics, 'n'>>;
  types: ({ type: QueryType; n: number } & Record<Mode, number>)[];
  misses: { q: string; type: QueryType; rank: number | null; top: string }[];
  orders: OrderEval;
  noMatch: NoMatchEval;
};

const round = (x: number) => Math.round(x * 1000) / 1000;

/** Everything the quality page shows. `npm run eval -- --write` saves it to data/eval-report.json. */
export function buildReport(
  engine: SearchEngine,
  vectors: Map<string, Float32Array>,
  data: { queries: EvalQuery[]; orders: EvalOrderLine[]; noMatch: EvalNoMatch[] },
): QualityReport {
  const { queries } = data;
  const report = runEval(
    engine,
    queries,
    queries.map((q) => vectors.get(q.q)!),
  );
  const perMode = <T>(f: (m: Mode) => T) => Object.fromEntries(MODES.map((m) => [m, f(m)])) as Record<Mode, T>;
  return {
    products: engine.products.length,
    queries: queries.length,
    modes: perMode((m) => {
      const { mrr, recall5, ndcg10 } = report[m].all;
      return { mrr: round(mrr), recall5: round(recall5), ndcg10: round(ndcg10) };
    }),
    types: [...new Set(queries.map((q) => q.type))].map((type) => ({
      type,
      n: queries.filter((q) => q.type === type).length,
      ...perMode((m) => round(report[m].byType[type]!.mrr)),
    })),
    misses: report.hybrid.outcomes
      .filter((o) => !o.recall5)
      .map((o) => ({ q: o.query.q, type: o.query.type, rank: o.firstRelevantRank, top: engine.findById(o.top[0])?.name ?? '' })),
    orders: evaluateOrders(engine, data.orders, vectors),
    noMatch: evaluateNoMatch(engine, queries, data.noMatch, vectors),
  };
}
