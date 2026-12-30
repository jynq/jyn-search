# Smart search B2B

[English](README.md) | **Polski**

Wyszukuje w katalogu budowlanym po znaczeniu, w całości w przeglądarce: „coś do usuwania starego kleju z posadzki” znajduje szlifierkę do betonu. Ranking hybrydowy łączy wyszukiwanie po słowach (MiniSearch) z embeddingami (EmbeddingGemma w Web Workerze), bez backendu i klucza API.

![Wyszukiwanie po problemie, filtry z zapytania i dopasowanie listy zamówienia](docs/demo.gif)

## Funkcje

- kody, nazwy i opisy problemów po polsku lub angielsku
- wyjaśnienie wyników, filtry czytane z zapytania, zamienniki i porównanie produktów
- dopasowanie wklejonej listy zamówienia z eksportem CSV
- model (~200 MB) pobiera się dopiero po zgodzie użytkownika

## Jakość wyszukiwania

91 opisanych zapytań na 436 wygenerowanych produktach, sprawdzane w CI:

| Tryb | MRR | Recall@5 | nDCG@10 |
| --- | --- | --- | --- |
| Słowa kluczowe | 0,39 | 40% | 0,37 |
| Semantyczny | 0,66 | 80% | 0,61 |
| Hybrydowy | 0,73 | 87% | 0,69 |

## Instalacja

Wymaga Node.js 22 lub nowszego.

```bash
git clone https://github.com/jynq/jyn-search.git
cd jyn-search
npm install
npm run dev   # http://localhost:5173
```

## Testy i build

```bash
npm test
npm run typecheck
npm run eval
npm run ablation
npm run build
```

Po zmianie katalogu lub modelu uruchom `npm run catalog`, `npm run embed`, `npm run embed:queries` i `npm run eval -- --write`. Inny model sprawdzisz przez `EMBEDDING_MODEL=e5-small` (zob. `src/search/model.ts`).

## Struktura

`src/search` (czysta logika wyszukiwania), `src/worker` (Web Worker), `src/ui` (React), `scripts` (katalog, embeddingi, ewaluacja), `data` i `public/data` (katalog i wektory).

Push na `main` wdraża stronę na GitHub Pages; musi ona być serwowana z katalogu głównego domeny.
