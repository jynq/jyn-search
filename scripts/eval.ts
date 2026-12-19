/**
 * Search quality eval: MRR, Recall@5 and nDCG@10 for lexical, semantic and hybrid
 * modes, overall and per query type. Prints Markdown, ready to paste into the README.
 *
 * Usage: npm run eval                  (uses precomputed query vectors from tests/fixtures)
 *        npm run eval -- --live        (embeds queries with the model now)
 *        npm run eval -- --sweep       (tries several hybrid weights and similarity thresholds)
 */
import type { QueryType } from '../src/data/types';
import { loadEmbedder } from '../src/search/embedder';
import { TUNING } from '../src/search/engine';
import { type EvalReport, runEval } from '../src/search/evaluate';
import type { Mode } from '../src/search/fusion';
import { loadEngine, loadQueries, loadQueryVectors } from './node-assets';

const args = process.argv.slice(2);
const weightArg = args.find((a) => a.startsWith('--weight='));
const vectorWeight = weightArg ? Number(weightArg.split('=')[1]) : 0.6;

const engine = loadEngine();
const queries = loadQueries();

let vectors = args.includes('--live') ? null : loadQueryVectors(queries);
if (!vectors) {
  console.error('Embedding queries with the model (fixtures missing, stale or --live)…');
  const embedder = await loadEmbedder({ device: 'cpu' });
  vectors = await embedder.embed(
    queries.map((q) => q.q),
    'query',
  );
}

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
const num = (x: number) => x.toFixed(2);
const MODES: Mode[] = ['lexical', 'semantic', 'hybrid'];
const TYPES: QueryType[] = ['sku', 'name', 'problem', 'english'];

function printReport(report: EvalReport) {
  console.log(`\n### Overall (${queries.length} queries, hybrid vector weight ${vectorWeight})\n`);
  console.log('| Mode | MRR | Recall@5 | nDCG@10 |');
  console.log('| --- | --- | --- | --- |');
  for (const m of MODES) {
    const a = report[m].all;
    console.log(`| ${m} | ${num(a.mrr)} | ${pct(a.recall5)} | ${num(a.ndcg10)} |`);
  }

  console.log('\n### MRR by query type\n');
  console.log(`| Query type | n | ${MODES.join(' | ')} |`);
  console.log(`| --- | --- | ${MODES.map(() => '---').join(' | ')} |`);
  for (const t of TYPES) {
    const n = report.hybrid.byType[t]?.n ?? 0;
    if (!n) continue;
    console.log(`| ${t} | ${n} | ${MODES.map((m) => num(report[m].byType[t]!.mrr)).join(' | ')} |`);
  }

  const misses = report.hybrid.outcomes.filter(
    (o) => o.query.mustBeTop && (o.firstRelevantRank == null || o.firstRelevantRank > o.query.mustBeTop),
  );
  console.log(`\n### Hybrid misses (${misses.length})\n`);
  for (const o of misses) {
    console.log(`- "${o.query.q}" (${o.query.type}): first relevant at ${o.firstRelevantRank ?? '>10'}, expected ≤ ${o.query.mustBeTop}. Top 3: ${o.top.slice(0, 3).join(', ')}`);
  }
}

if (args.includes('--sweep')) {
  console.log('| minSimilarity | vector weight | hybrid MRR | hybrid Recall@5 | problem MRR | sku MRR |');
  console.log('| --- | --- | --- | --- | --- | --- |');
  for (const minSim of [0.2, 0.25, 0.3, 0.35, 0.4]) {
    TUNING.minSimilarity = minSim;
    for (const w of [0.4, 0.5, 0.6, 0.7, 0.8]) {
      const r = runEval(engine, queries, vectors, { vectorWeight: w }).hybrid;
      console.log(`| ${minSim} | ${w} | ${num(r.all.mrr)} | ${pct(r.all.recall5)} | ${num(r.byType.problem!.mrr)} | ${num(r.byType.sku!.mrr)} |`);
    }
  }
} else {
  printReport(runEval(engine, queries, vectors, { vectorWeight }));
}
