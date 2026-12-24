// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadEngine } from '../scripts/node-assets';
import { I18nProvider } from '../src/i18n';
import { EMPTY_FILTERS } from '../src/search/filters';
import { matchOrderLine, parseOrder } from '../src/search/order';
import { FilterChips } from '../src/ui/FilterChips';
import { ModelStatus } from '../src/ui/ModelStatus';
import { OrderView } from '../src/ui/OrderView';
import { QualityView } from '../src/ui/QualityView';

afterEach(cleanup);
const engine = loadEngine();
const show = (ui: React.ReactNode) => render(<I18nProvider initial="pl">{ui}</I18nProvider>);

describe('FilterChips', () => {
  it('removing a chip deletes its words from the query', () => {
    const onQuery = vi.fn();
    show(<FilterChips query="szlifierka do 500 zł, od ręki" onQueryChange={onQuery} filters={EMPTY_FILTERS} onFiltersChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Usuń filtr: do 500/ }));
    expect(onQuery).toHaveBeenCalledWith('szlifierka, od ręki');
  });

  it('removing a panel chip changes only that filter', () => {
    const onFilters = vi.fn();
    const filters = { ...EMPTY_FILTERS, categories: ['bhp' as const], priceMax: 50 };
    show(<FilterChips query="kask" onQueryChange={vi.fn()} filters={filters} onFiltersChange={onFilters} />);
    fireEvent.click(screen.getByRole('button', { name: 'Usuń filtr: BHP' }));
    expect(onFilters).toHaveBeenCalledWith({ ...EMPTY_FILTERS, priceMax: 50 });
  });
});

describe('ModelStatus', () => {
  it('asks before the download', () => {
    const onLoad = vi.fn();
    show(<ModelStatus model={{ status: 'idle' }} onLoad={onLoad} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pobierz model' }));
    expect(onLoad).toHaveBeenCalledOnce();
  });
});

describe('OrderView', () => {
  const text = '2x TD-PCD-125\n5 par rękawic\nkrzesło biurowe';
  const results = parseOrder(text).map((line) => {
    const match = matchOrderLine(engine, line, null);
    return { line, match, substitutes: match.candidates[0] ? engine.similar(match.candidates[0].id, { availableOnly: true }) : [] };
  });
  const view = (onChoose = vi.fn()) =>
    show(
      <OrderView text={text} onTextChange={vi.fn()} order={{ results, pending: false }} choices={{}} onChoose={onChoose} model={{ status: 'idle' }} onLoadModel={vi.fn()} onOpen={vi.fn()} />,
    );

  it('shows a status for every line and a summary', () => {
    view();
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(3);
    expect(rows[1].textContent).toContain('Do sprawdzenia');
    expect(rows[2].textContent).toContain('Brak');
    expect(screen.getByText(/Pozycje: 3\. Dopasowane: 1\. Do sprawdzenia: 1\. Bez dopasowania: 1\./)).toBeTruthy();
  });

  it('lets the user pick a substitute or confirm a guess', () => {
    const onChoose = vi.fn();
    view(onChoose);
    const sub = results[0].substitutes[0].product;
    fireEvent.change(screen.getByRole('combobox', { name: /2x TD-PCD-125/ }), { target: { value: sub.id } });
    expect(onChoose).toHaveBeenCalledWith('2x TD-PCD-125', sub.id);
    fireEvent.click(screen.getByRole('button', { name: /Potwierdź dopasowanie: 5 par rękawic/ }));
    expect(onChoose).toHaveBeenLastCalledWith('5 par rękawic', results[1].match.candidates[0].id);
  });
});

describe('OrderView substitutes', () => {
  it('offers the closest in-stock product next to an unavailable one, with what differs', () => {
    const line = parseOrder('4x silikon sanitarny biały')[0];
    const match = matchOrderLine(engine, line, null);
    const substitutes = engine.similar(match.candidates[0].id, { availableOnly: true });
    const onChoose = vi.fn();
    show(
      <OrderView text={line.raw} onTextChange={vi.fn()} order={{ results: [{ line, match, substitutes }], pending: false }} choices={{}} onChoose={onChoose} model={{ status: 'idle' }} onLoadModel={vi.fn()} onOpen={vi.fn()} />,
    );
    expect(screen.getByText(/Kolor: biały → bezbarwny/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Użyj zamiennika: SIL-BB' }));
    expect(onChoose).toHaveBeenCalledWith(line.raw, 'silikon-sanitarny-bezbarwny');
  });
});

describe('QualityView', () => {
  it('opens a failing query in the search', () => {
    const onTry = vi.fn();
    show(<QualityView onTry={onTry} />);
    fireEvent.click(screen.getByRole('button', { name: 'cieknie kran pod zlewem' }));
    expect(onTry).toHaveBeenCalledWith('cieknie kran pod zlewem');
  });
});
