/**
 * Embeds the eval queries into tests/fixtures, so `npm test` runs without
 * downloading the model and gives the same numbers every time.
 *
 * Usage: npm run embed:queries
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadEmbedder } from '../src/search/embedder';
import { EMBEDDING_MODEL } from '../src/search/model';
import { encodeVectors } from '../src/search/vector';
import { PATHS, type QueryFixtureMeta, loadQueries } from './node-assets';

const queries = loadQueries();
const embedder = await loadEmbedder({ device: 'cpu' });
const vectors = await embedder.embed(
  queries.map((q) => q.q),
  'query',
);
mkdirSync(dirname(PATHS.queryBin), { recursive: true });
writeFileSync(PATHS.queryBin, encodeVectors(vectors, EMBEDDING_MODEL.dim));
const meta: QueryFixtureMeta = { model: EMBEDDING_MODEL.id, queries: queries.map((q) => q.q) };
writeFileSync(PATHS.queryMeta, JSON.stringify(meta, null, 2) + '\n');
console.log(`Wrote ${queries.length} query vectors to ${PATHS.queryBin}`);
