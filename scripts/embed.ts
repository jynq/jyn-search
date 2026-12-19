/**
 * Computes product and sentence embeddings once, at build time.
 * Output: public/data/products.bin, sentences.bin, embeddings.meta.json
 *
 * Usage: npm run embed            (skips work if the catalog and model did not change)
 *        npm run embed -- --force
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { EmbeddingsMeta } from '../src/search/assets';
import { loadEmbedder } from '../src/search/embedder';
import { EMBEDDING_MODEL } from '../src/search/model';
import { productEmbeddingText, splitSentences } from '../src/search/text';
import { encodeVectors } from '../src/search/vector';
import { PATHS, loadCatalog, readJson, sha256 } from './node-assets';

const BATCH = 32;

async function embedAll(embed: (t: string[]) => Promise<Float32Array[]>, texts: string[], label: string) {
  const out: Float32Array[] = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    out.push(...(await embed(texts.slice(i, i + BATCH))));
    process.stdout.write(`\r  ${label}: ${Math.min(i + BATCH, texts.length)}/${texts.length}`);
  }
  process.stdout.write('\n');
  return out;
}

const products = loadCatalog();
const catalogHash = sha256(JSON.stringify(products) + JSON.stringify(EMBEDDING_MODEL));

if (!process.argv.includes('--force') && existsSync(PATHS.meta)) {
  const prev = readJson<EmbeddingsMeta>(PATHS.meta);
  if (prev.catalogHash === catalogHash) {
    console.log('Embeddings are up to date (catalog and model unchanged). Use --force to rebuild.');
    process.exit(0);
  }
}

console.log(`Loading ${EMBEDDING_MODEL.id} (${EMBEDDING_MODEL.dtype})…`);
const t0 = performance.now();
const embedder = await loadEmbedder({ device: 'cpu' });
console.log(`Model ready in ${((performance.now() - t0) / 1000).toFixed(1)} s`);

const productVectors = await embedAll((t) => embedder.embed(t, 'passage'), products.map(productEmbeddingText), 'products');

const sentenceTexts: string[] = [];
const productIndex: number[] = [];
const sentenceIndex: number[] = [];
products.forEach((p, pi) =>
  splitSentences(p.description).forEach((s, si) => {
    sentenceTexts.push(s);
    productIndex.push(pi);
    sentenceIndex.push(si);
  }),
);
const sentenceVectors = await embedAll((t) => embedder.embed(t, 'passage'), sentenceTexts, 'sentences');

mkdirSync(dirname(PATHS.meta), { recursive: true });
writeFileSync(PATHS.productsBin, encodeVectors(productVectors, EMBEDDING_MODEL.dim));
writeFileSync(PATHS.sentencesBin, encodeVectors(sentenceVectors, EMBEDDING_MODEL.dim));
const meta: EmbeddingsMeta = {
  model: EMBEDDING_MODEL.id,
  dtype: EMBEDDING_MODEL.dtype,
  dim: EMBEDDING_MODEL.dim,
  createdAt: new Date().toISOString(),
  catalogHash,
  productIds: products.map((p) => p.id),
  sentences: { productIndex, sentenceIndex },
};
writeFileSync(PATHS.meta, JSON.stringify(meta) + '\n');
console.log(`Wrote ${products.length} product and ${sentenceTexts.length} sentence vectors in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
