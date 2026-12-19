/**
 * Turns ranking features off one at a time and reports hybrid MRR, to show what each one adds.
 * Usage: npm run ablation
 */
import { TUNING } from '../src/search/engine';
import { runEval } from '../src/search/evaluate';
import { LEXICAL_TUNING } from '../src/search/lexical';
import { loadEngine, loadQueries, loadQueryVectors } from './node-assets';

const engine = loadEngine();
const queries = loadQueries();
const vectors = loadQueryVectors(queries);
if (!vectors) throw new Error('Run `npm run embed:queries` first.');

const DEMO = 'coś do usuwania starego kleju z posadzki';

const measure = (label: string) => {
  const r = runEval(engine, queries, vectors).hybrid;
  const demo = r.outcomes.find((o) => o.query.q === DEMO)?.firstRelevantRank ?? '>10';
  console.log(`| ${label} | ${r.all.mrr.toFixed(2)} | ${(r.all.recall5 * 100).toFixed(0)}% | ${r.byType.problem!.mrr.toFixed(2)} | ${demo} |`);
};

console.log('| Hybrid ranking | MRR | Recall@5 | Problem MRR | Demo query rank |');
console.log('| --- | --- | --- | --- | --- |');
TUNING.sentenceMaxSim = false;
TUNING.lexicalConfidence = false;
LEXICAL_TUNING.minCoverage = 0;
measure('Plain RRF (stop words only)');
LEXICAL_TUNING.minCoverage = 0.5;
measure('+ drop lexical hits covering < 50% of a 3+ word query');
TUNING.lexicalConfidence = true;
measure('+ lexical confidence = coverage²');
TUNING.sentenceMaxSim = true;
measure('+ sentence-level max similarity');
