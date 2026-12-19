# Smart search B2B

Search a B2B construction-supply catalog **by meaning**, entirely in the browser.

Type *„coś do usuwania starego kleju z posadzki”* ("something to remove old glue from the floor") and the top hit is a concrete grinder with a PCD cup wheel, although the word "glue" appears nowhere in its description. Type `TD-PCD-125` and you get that exact product first. Both work because the app runs a **hybrid search**: classic keyword search plus vector similarity, merged with Reciprocal Rank Fusion.

No backend, no API key, no per-query cost: the embedding model runs in a Web Worker with [Transformers.js](https://github.com/huggingface/transformers.js).

<!-- Add a GIF here: problem query → SKU query → "Compare" view. -->

## What it shows

- **Semantic search in the browser.** [EmbeddingGemma 300M](https://huggingface.co/onnx-community/embeddinggemma-300m-ONNX) (4-bit) embeds the query in a Web Worker, so the UI never freezes, even while the ~200 MB model downloads.
- **Hybrid ranking.** [MiniSearch](https://github.com/lucaong/minisearch) (BM25, prefix and fuzzy matching) handles product codes and exact names; vectors handle problem descriptions; RRF merges both lists.
- **A real eval.** 91 labelled queries, MRR / Recall@5 / nDCG@10 per mode, enforced in CI.
- **Explainability.** Every result shows its lexical and vector score and rank, the matched words, and the sentence of the description closest in meaning to the query. An "Under the hood" panel shows timings per stage and lets you move the lexical/vector weight.
- **Filters** (category, net price, availability) applied after ranking, so they never change the order.
- **Polish and English UI, light and dark theme.** The catalog is Polish; English queries still work because the model is multilingual.

## Search quality

`npm run eval` on 91 queries (15 product codes, 20 product names, 40 Polish problem descriptions, 16 English queries) over 436 products in 14 categories:

| Mode | MRR | Recall@5 | nDCG@10 |
| --- | --- | --- | --- |
| Lexical | 0.39 | 40% | 0.37 |
| Semantic | 0.66 | 80% | 0.61 |
| **Hybrid** | **0.73** | **87%** | **0.69** |

| Query type | n | Lexical | Semantic | Hybrid |
| --- | --- | --- | --- | --- |
| Product code | 15 | 1.00 | 0.53 | 1.00 |
| Product name | 20 | 0.97 | 0.92 | 0.96 |
| Problem (Polish) | 40 | 0.03 | 0.54 | 0.51 |
| English | 16 | 0.01 | 0.77 | 0.74 |

(MRR per query type.) Lexical search is perfect on codes and useless on problems; semantic search is the opposite; hybrid keeps the best of both. Problem queries are hard on purpose: a test checks that the expected products **do not contain** the key words of the query (see `tests/catalog.test.ts`), so the data cannot cheat. The eval also lists the queries that still miss, for example *„gdzie ucieka ciepło z domu”* ("where is my house losing heat") does not yet find the thermal camera.

### Choosing the model

The eval decided the model. Same ranking code, same queries; measured on the first version of the catalog and ranking (339 products, 69 queries):

| Model (quantization) | Download | Semantic MRR | Hybrid MRR |
| --- | --- | --- | --- |
| paraphrase-multilingual-MiniLM-L12-v2 (q8) | ~118 MB | 0.24 | 0.47 |
| multilingual-e5-small (q8) | ~118 MB | 0.31 | 0.45 |
| multilingual-e5-base (q8) | ~280 MB | 0.33 | 0.49 |
| **embeddinggemma-300m (q4)** | **~195 MB** | **0.65** | **0.71** |

To try another model: `EMBEDDING_MODEL=e5-small npm run embed && EMBEDDING_MODEL=e5-small npm run embed:queries && EMBEDDING_MODEL=e5-small npm run eval` (keys in `src/search/model.ts`).

### What each ranking feature adds

`npm run ablation` switches the features on one by one (hybrid mode, EmbeddingGemma):

| Hybrid ranking | MRR | Recall@5 | Problem MRR | Demo query rank |
| --- | --- | --- | --- | --- |
| Plain RRF (stop words only) | 0.67 | 80% | 0.39 | 9 |
| + drop lexical hits covering < 50% of a 3+ word query | 0.68 | 82% | 0.43 | 8 |
| + lexical confidence = coverage² in RRF | 0.70 | 82% | 0.47 | 8 |
| + sentence-level max similarity (sentences of 8+ words) | 0.73 | 87% | 0.51 | 1 |

- **Stop words and query coverage.** Without them, a long problem query matches every product that shares one word such as "starego" with it, and that noise pushes the semantic hits down.
- **Sentence-level max similarity** scores a product by its whole text *or* its closest single sentence, whichever is higher, so one precise sentence in a long description is not averaged away. The first version used every sentence and was neutral on average: short generic sentences such as „Wymaga chłodzenia wodą lub woskiem.” looked similar to almost any short query (a ball valve came first for "cut skirting boards at an angle"). Ignoring sentences under 8 words fixed that; thresholds from 6 to 12 words all score between 0.71 and 0.73 MRR, so 8 is not a lucky pick.

## Architecture

```
Build time (Node)                          Browser
─────────────────                          ───────────────────────────────────────────────
data/catalog.json                          UI (React)  ──query──▶  Web Worker
      │                                        ▲                     ├─ MiniSearch (keywords, SKU)
scripts/embed.ts ── same model ──┐             │                     ├─ Transformers.js: query vector
      │                          │             └──results + ms──     ├─ cosine vs. product vectors
public/data/products.bin ────────┴──── fetched on start ───────────▶ └─ RRF fusion + filters
public/data/sentences.bin
```

- **Product vectors are computed once, at build time** (`npm run embed`), with the same model, file and quantization the browser uses (`src/search/model.ts` is the single source of truth). The worker refuses vectors built by a different model.
- **Int8 storage with a per-vector scale**: 436 products × 768 dims = 335 KB instead of 1.3 MB of Float32 (the round trip is unit-tested).
- **Brute-force cosine similarity** over all products takes 1–3 ms. An approximate index (HNSW) would be slower to build and less exact at this size.
- **Lexical search works from the first second**; semantic results join as soon as the model is ready, and the current query re-runs automatically.
- **WebGPU when available, WASM otherwise.** The ONNX Runtime WebAssembly files are bundled with the app instead of loaded from a CDN, so the demo does not depend on a third-party host at run time.
- **Stale responses are dropped**: every query has a request id; the worker skips outdated queries and the UI ignores late answers.

### Project layout

```
data/                catalog.json (generated), eval-queries.json (hand-labelled)
public/data/         product and sentence vectors + metadata (generated)
scripts/             generate-catalog, embed, embed-queries, eval
src/search/          pure search logic: lexical, vector, fusion, filters, highlight, eval
src/worker/          the Web Worker and its typed message protocol
src/ui/              React components, theme, search hook
src/i18n/            Polish and English messages
tests/               unit, ranking (eval as a test) and component tests
```

`src/search` has no React and no browser APIs, so the same code runs in the worker, in the eval script and in Vitest.

## Running it

Requires Node 22 or newer.

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # unit + ranking tests (no model download, uses tests/fixtures)
npm run eval         # full quality report
npm run ablation     # what each ranking feature adds
npm run build        # type check + production build into dist/
```

After changing the catalog or the model:

```bash
npm run catalog        # regenerate data/catalog.json from scripts/catalog-templates.ts
npm run embed          # product + sentence vectors (downloads the model once, ~1–4 min on CPU)
npm run embed:queries  # query vectors for tests
npm run eval
```

The repository includes the generated vectors, so `npm run dev` works without running the scripts.

## Deployment

`.github/workflows/ci.yml` type-checks, tests and builds every push and pull request, and deploys `main` to GitHub Pages. To enable it, set **Settings → Pages → Source** to **GitHub Actions**.

## Limitations and next steps

- First visit downloads ~200 MB (model) and ~26 MB (ONNX Runtime, 6.7 MB gzipped). Later visits load from the browser cache.
- Query embedding is the slow step: about 1.5 s per query in headless Chrome on a small cloud CPU with WASM. The "Under the hood" panel shows the real number on your machine; WebGPU is much faster where available. GitHub Pages cannot send the COOP/COEP headers that multi-threaded WASM needs, so the WASM path runs single-threaded. A smaller model (e5-small) would be faster at a clear quality cost (see the table above).
- Next: natural-language filters ("do 500 zł, dostępne od ręki" sets the filters), an optional "why this result" explanation from a small LLM, and a reranker on the top 10 if the eval shows it pays off.

Product data is generated and brands are fictional.
