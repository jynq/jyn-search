import { useId, useState } from 'react';
import type { Product } from '../data/types';
import { EXAMPLES, useT } from '../i18n';
import { CompareView } from './CompareView';
import { FilterChips } from './FilterChips';
import { FiltersPanel } from './FiltersPanel';
import { ModelStatus } from './ModelStatus';
import { ResultCard } from './ResultCard';
import { UnderTheHood } from './UnderTheHood';
import type { UrlState } from './urlState';
import type { useSearch, ViewMode } from './useSearch';

const VIEWS: ViewMode[] = ['hybrid', 'semantic', 'lexical', 'compare'];

type Props = {
  url: UrlState;
  onUrlChange: (patch: Partial<UrlState>) => void;
  search: ReturnType<typeof useSearch>;
  /** The query without the filters found in it. Empty means browsing by filters alone. */
  textQuery: string;
  vectorWeight: number;
  onWeightChange: (w: number) => void;
  compared: Product[];
  onCompare: (p: Product) => void;
  onAdd: (sku: string) => void;
  isOnList: (sku: string) => boolean;
};

export function SearchView({ url, onUrlChange, search, textQuery, vectorWeight, onWeightChange, compared, onCompare, onAdd, isOnList }: Props) {
  const { t, lang } = useT();
  const [showHood, setShowHood] = useState(true);
  const [shownAnyway, setShownAnyway] = useState<string | null>(null);
  const inputId = useId();

  const { query, view, filters } = url;
  const { main, model } = search;
  const hasText = textQuery.trim().length > 0;
  const comparing = hasText && view === 'compare' && search.compare;
  const loading = model.status === 'vectors' || model.status === 'downloading';
  const needsModel = hasText && view === 'semantic' && !search.semantic;
  const semanticPending = hasText && main && !search.semantic && view !== 'lexical' && !needsModel && loading;
  const hideWeak = main?.weakMatch && view !== 'compare' && shownAnyway !== textQuery;

  return (
    <>
      <section className="search">
        <label htmlFor={inputId} className="visually-hidden">
          {t('search.label')}
        </label>
        <div className="search-row">
          <input
            id={inputId}
            type="search"
            autoFocus
            autoComplete="off"
            spellCheck={false}
            placeholder={t('search.placeholder')}
            value={query}
            onChange={(e) => onUrlChange({ query: e.target.value })}
          />
        </div>
        <FilterChips
          query={query}
          onQueryChange={(q) => onUrlChange({ query: q })}
          filters={filters}
          onFiltersChange={(f) => onUrlChange({ filters: f })}
        />
        <div className="examples">
          <span className="muted">{t('search.examples')}</span>
          {EXAMPLES[lang].map((ex) => (
            <button key={ex} type="button" className="chip" onClick={() => onUrlChange({ query: ex })}>
              {ex}
            </button>
          ))}
        </div>
        <ModelStatus model={model} onLoad={search.loadModel} />
      </section>

      <div className="layout">
        <FiltersPanel filters={filters} onChange={(f) => onUrlChange({ filters: f })} />

        <main className="results">
          <div className="results-bar">
            <div className="segmented" role="group" aria-label={t('mode.label')}>
              {VIEWS.map((v) => (
                <button key={v} type="button" aria-pressed={view === v} onClick={() => onUrlChange({ view: v })}>
                  {t(`mode.${v}`)}
                </button>
              ))}
            </div>
            {main && !comparing && !hideWeak && (
              <span className="muted" role="status">
                {hasText ? t('results.count', { shown: main.results.length, total: main.total }) : t('results.browse', { total: main.total })}
              </span>
            )}
            <label className="check hood-toggle">
              <input type="checkbox" checked={showHood} onChange={(e) => setShowHood(e.target.checked)} />
              {t('hood.toggle')}
            </label>
          </div>

          {semanticPending && <p className="notice">{t('model.lexicalOnly')}</p>}

          {!main ? (
            <p className="empty">{t('results.start')}</p>
          ) : comparing ? (
            <CompareView compare={comparing} semantic={search.semantic} />
          ) : hideWeak ? (
            <div className="empty" role="status">
              <strong>{t('results.weak')}</strong>
              <p>{t('results.weakHint')}</p>
              <button type="button" className="btn" onClick={() => setShownAnyway(textQuery)}>
                {t('results.showAnyway')}
              </button>
            </div>
          ) : needsModel ? (
            <p className="empty">{t('results.needsModel')}</p>
          ) : main.results.length === 0 ? (
            <p className="empty">{t('results.empty')}</p>
          ) : (
            <div className="list">
              {main.results.map((r) => (
                <ResultCard
                  key={r.product.id}
                  result={r}
                  showHood={showHood}
                  semantic={search.semantic && view !== 'lexical'}
                  actions={{
                    onOpen: (product) => onUrlChange({ product }),
                    onAdd,
                    onCompare,
                    compared: compared.some((p) => p.id === r.product.id),
                    onList: isOnList(r.product.sku),
                  }}
                />
              ))}
            </div>
          )}
        </main>

        {showHood && (
          <UnderTheHood timings={hasText ? (main?.timings ?? null) : null} model={model} vectorWeight={vectorWeight} onWeightChange={onWeightChange} />
        )}
      </div>
    </>
  );
}
