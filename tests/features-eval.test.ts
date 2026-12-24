/** Quality of order matching and of the "no good match" message, on precomputed vectors. */
import { describe, expect, it } from 'vitest';
import report from '../data/eval-report.json';
import { buildReport } from '../src/search/evaluate';
import { loadEngine, loadEvalVectors, loadNoMatch, loadOrders, loadQueries } from '../scripts/node-assets';

const vectors = loadEvalVectors();
const current = vectors && buildReport(loadEngine(), vectors, { queries: loadQueries(), orders: loadOrders(), noMatch: loadNoMatch() });

describe('feature quality', () => {
  it('has vectors for every eval text', () => {
    expect(vectors, 'Run `npm run embed:queries`').not.toBeNull();
  });

  it('order lines accepted without a check are right', () => {
    const { accepted, acceptedCorrect } = current!.orders;
    expect(accepted).toBeGreaterThanOrEqual(25);
    expect(acceptedCorrect).toBe(accepted);
  });

  it('reads quantities and proposes the right product first', () => {
    const { lines, quantityCorrect, inCatalog, topCorrect } = current!.orders;
    expect(quantityCorrect / lines).toBeGreaterThanOrEqual(0.95);
    expect(topCorrect / inCatalog).toBeGreaterThanOrEqual(0.9);
  });

  it('"no good match" never hides results for products the catalog has', () => {
    expect(current!.noMatch.falseAlarms).toBe(0);
    expect(current!.noMatch.holdoutDetected / current!.noMatch.holdoutOffTopic).toBeGreaterThanOrEqual(0.6);
  });

  it('the published report is up to date', () => {
    expect(report, 'Run `npm run eval -- --write`').toEqual(JSON.parse(JSON.stringify(current)));
  });
});
