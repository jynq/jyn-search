# Smart search B2B

**English** | [Polski](README.pl.md)

Searches a construction-supply catalog by meaning, entirely in the browser: "something to remove old glue from the floor" finds a concrete grinder. Hybrid ranking merges keyword search (MiniSearch) with embeddings (EmbeddingGemma in a Web Worker), with no backend or API key.

![Searching by problem, filters read from the query and order list matching](docs/demo.gif)

## Features

- Product codes, names and problem descriptions in Polish or English
- Explained results, filters read from the query, substitutes and product comparison
- Matching a pasted order list, with CSV export
- The model (~200 MB) downloads only after the visitor agrees

## Search quality

91 labelled queries over 436 generated products, checked in CI:

| Mode | MRR | Recall@5 | nDCG@10 |
| --- | --- | --- | --- |
| Lexical | 0.39 | 40% | 0.37 |
| Semantic | 0.66 | 80% | 0.61 |
| Hybrid | 0.73 | 87% | 0.69 |

## Installation

Requires Node.js 22 or newer.

```bash
git clone https://github.com/jynq/jyn-search.git
cd jyn-search
npm install
npm run dev   # http://localhost:5173
```

## Checks and build

```bash
npm test
npm run typecheck
npm run eval
npm run ablation
npm run build
```

After changing the catalog or model run `npm run catalog`, `npm run embed`, `npm run embed:queries` and `npm run eval -- --write`. Try another model with `EMBEDDING_MODEL=e5-small` (see `src/search/model.ts`).

## Structure

`src/search` (pure search logic), `src/worker` (Web Worker), `src/ui` (React), `scripts` (catalog, embeddings, eval), `data` and `public/data` (catalog and vectors).

Pushes to `main` deploy to GitHub Pages; the site must be served from the root of a domain.
