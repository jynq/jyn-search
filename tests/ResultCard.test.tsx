// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  substitutes: [],
};

const actions = { onOpen: vi.fn(), onAdd: vi.fn(), onCompare: vi.fn(), compared: false, onList: false };
const renderCard = (lang: 'pl' | 'en', semantic = true, r = result) =>
  render(
    <I18nProvider initial={lang}>
      <ResultCard result={r} showHood semantic={semantic} actions={actions} />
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

  it('shows in-stock substitutes with the parameters that differ', () => {
    const other = (catalog as Product[]).find((p) => p.id === 'szlifierka-betonu-180')!;
    const substitutes = [{ product: other, similarity: 0.95, differences: [{ name: 'Średnica tarczy', from: '125 mm', to: '180 mm' }] }];
    renderCard('pl', true, { ...result, substitutes });
    expect(screen.getByText('Zamienniki dostępne od ręki')).toBeTruthy();
    expect(screen.getByText('Średnica tarczy: 125 mm → 180 mm')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: other.name }));
    expect(actions.onOpen).toHaveBeenCalledWith(other.id);
  });

  it('hides relevance when browsing without a query', () => {
    renderCard('en', false, { ...result, relevance: null });
    expect(screen.queryByText(/Relevance/)).toBeNull();
  });
});
