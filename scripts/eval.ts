/** Search quality eval (MRR, Recall@5, nDCG@10) per mode and query type, printed as Markdown. Flags: --live, --sweep, --weight=0.6, --write (updates data/eval-report.json) */
import { writeFileSync } from 'node:fs';
import type { QueryType } from '../src/data/types';
import { loadEmbedder } from '../src/search/embedder';
import { DEFAULT_OPTIONS, TUNING } from '../src/search/engine';
import { buildReport, type EvalReport, runEval } from '../src/search/evaluate';
import { MODES } from '../src/search/fusion';
import { PATHS, evalTexts, loadEngine, loadEvalVectors, loadNoMatch, loadOrders, loadQueries } from './node-assets';

const args = process.argv.slice(2);
const weightArg = args.find((a) => a.startsWith('--weight='));
const vectorWeight = weightArg ? Number(weightArg.split('=')[1]) : DEFAULT_OPTIONS.vectorWeight;

const engine = loadEngine();
const queries = loadQueries();

let byText = args.includes('--live') ? null : loadEvalVectors();
if (!byText) {
  console.error('Embedding queries with the model (fixtures missing, stale or --live)…');
  const embedder = await loadEmbedder('cpu');
  const texts = evalTexts();
  const embedded = await embedder.embed(texts, 'query');
  byText = new Map(texts.map((t, i) => [t, embedded[i]]));
}
const vectors = queries.map((q) => byText.get(q.q)!);

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
const num = (x: number) => x.toFixed(2);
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

  const report = buildReport(engine, byText, { queries, orders: loadOrders(), noMatch: loadNoMatch() });
  const { orders: o, noMatch: w } = report;
  console.log(`\n### Order lines (${o.lines})\n`);
  console.log(`- quantity read correctly: ${o.quantityCorrect}/${o.lines}`);
  console.log(`- right product first: ${o.topCorrect}/${o.inCatalog}`);
  console.log(`- accepted without a check: ${o.accepted}, of those correct: ${o.acceptedCorrect}`);
  for (const f of o.failures) console.log(`- miss: "${f.line}" (${f.status}) → ${f.top ?? 'nothing'}`);
  console.log('\n### "No good match" message\n');
  console.log(`- off-topic queries detected (holdout): ${w.holdoutDetected}/${w.holdoutOffTopic}`);
  console.log(`- false alarms: ${w.falseAlarms}/${w.onTopic}`);
  if (args.includes('--write')) writeFileSync(PATHS.report, JSON.stringify(report, null, 2) + '\n');
}
