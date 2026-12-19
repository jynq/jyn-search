// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import catalog from '../data/catalog.json';
import type { Product } from '../src/data/types';
import { I18nProvider } from '../src/i18n';
import type { SearchResult } from '../src/search/engine';
import { ResultCard } from '../src/ui/ResultCard';

afterEach(cleanup);

const product = (catalog as Product[]).find((p) => p.id === 'szlifierka-betonu-125')!;
const result: SearchResult = {
  product,
  relevance: 0.62,
  fused: { id: product.id, score: 0.0098, lexical: null, vector: { rank: 1, score: 0.728, confidence: 1 } },
  lexicalTerms: ['szlifierka'],
  exactSku: false,
  bestSentence: 2,
  bestSentenceSimilarity: 0.7,
};

const renderCard = (lang: 'pl' | 'en', semantic = true) =>
  render(
    <I18nProvider initial={lang}>
      <ResultCard result={result} showHood semantic={semantic} />
    </I18nProvider>,
  );

describe('ResultCard', () => {
  it('highlights lexical matches and the closest sentence', () => {
    const { container } = renderCard('pl');
    expect(container.querySelector('mark')?.textContent).toBe('Szlifierka');
    expect(container.querySelector('.semantic-hit')?.textContent).toMatch(/^Pozwala zdzierać resztki zapraw/);
  });

  it('shows relevance, both partial scores and the stock label in the chosen language', () => {
    renderCard('en');
    expect(screen.getByText('Relevance 62%')).toBeTruthy();
    expect(screen.getByText('none')).toBeTruthy();
    expect(screen.getByText('0.728 · rank 1')).toBeTruthy();
  });

  it('does not mark a sentence in lexical mode', () => {
    const { container } = renderCard('pl', false);
    expect(container.querySelector('.semantic-hit')).toBeNull();
  });
});
