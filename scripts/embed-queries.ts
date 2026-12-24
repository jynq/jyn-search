/** Embeds all eval texts into tests/fixtures, so `npm test` needs no model download. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadEmbedder } from '../src/search/embedder';
import { EMBEDDING_MODEL } from '../src/search/model';
import { encodeVectors } from '../src/search/vector';
import { PATHS, type QueryFixtureMeta, evalTexts } from './node-assets';

const texts = evalTexts();
const embedder = await loadEmbedder('cpu');
const vectors = await embedder.embed(texts, 'query');
mkdirSync(dirname(PATHS.queryBin), { recursive: true });
writeFileSync(PATHS.queryBin, encodeVectors(vectors, EMBEDDING_MODEL.dim));
const meta: QueryFixtureMeta = { model: EMBEDDING_MODEL.id, queries: texts };
writeFileSync(PATHS.queryMeta, JSON.stringify(meta, null, 2) + '\n');
console.log(`Wrote ${texts.length} query vectors to ${PATHS.queryBin}`);
