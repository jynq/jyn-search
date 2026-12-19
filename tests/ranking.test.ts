/**
 * The search quality eval as a test. It uses precomputed query vectors
 * (tests/fixtures, made by `npm run embed:queries`), so it needs no model download.
 * Thresholds sit a little under the current numbers; a change that makes search
 * worse fails CI. `npm run eval` prints the full report.
 */
import { describe, expect, it } from 'vitest';
import { runEval } from '../src/search/evaluate';
import { loadEngine, loadQueries, loadQueryVectors } from '../scripts/node-assets';

const engine = loadEngine();
const queries = loadQueries();
const vectors = loadQueryVectors(queries);

describe('search quality', () => {
  it('has query fixtures for the current queries and model', () => {
    expect(vectors, 'Run `npm run embed:queries` after changing queries or the model').not.toBeNull();
  });

  const report = runEval(engine, queries, vectors ?? []);
  const { hybrid, lexical, semantic } = report;

  it('hybrid beats both single modes overall', () => {
    expect(hybrid.all.mrr).toBeGreaterThan(lexical.all.mrr);
    expect(hybrid.all.mrr).toBeGreaterThan(semantic.all.mrr);
  });

  it('hybrid meets the quality bar', () => {
    expect(hybrid.all.mrr).toBeGreaterThanOrEqual(0.65);
    expect(hybrid.all.recall5).toBeGreaterThanOrEqual(0.75);
    expect(hybrid.byType.problem!.mrr).toBeGreaterThanOrEqual(0.45);
    expect(hybrid.byType.english!.mrr).toBeGreaterThanOrEqual(0.55);
  });

  it('every product code lands at position 1', () => {
    expect(hybrid.byType.sku!.mrr).toBe(1);
  });

  it.each(queries.filter((q) => q.type === 'sku' || q.type === 'name').map((q) => [q.q, q] as const))(
    '"%s" finds its product within the expected position',
    (_, q) => {
      const o = hybrid.outcomes.find((x) => x.query === q)!;
      expect(o.firstRelevantRank, `top: ${o.top.slice(0, 5).join(', ')}`).not.toBeNull();
      expect(o.firstRelevantRank!).toBeLessThanOrEqual(q.mustBeTop ?? 10);
    },
  );

  it('the demo query finds the PCD grinder in the top 3', () => {
    const o = hybrid.outcomes.find((x) => x.query.q === 'coś do usuwania starego kleju z posadzki')!;
    expect(o.firstRelevantRank).not.toBeNull();
    expect(o.firstRelevantRank!).toBeLessThanOrEqual(3);
  });
});
