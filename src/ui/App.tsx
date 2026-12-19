import { useId, useState } from 'react';
import { EXAMPLES, useT } from '../i18n';
import { EMPTY_FILTERS, type Filters } from '../search/filters';
import { DEFAULT_OPTIONS } from '../search/engine';
import { CompareView } from './CompareView';
import { FiltersPanel } from './FiltersPanel';
import { ModelStatus } from './ModelStatus';
import { ResultCard } from './ResultCard';
import { useTheme } from './theme';
import { UnderTheHood } from './UnderTheHood';
import { useSearch, type ViewMode } from './useSearch';

const VIEWS: ViewMode[] = ['hybrid', 'semantic', 'lexical', 'compare'];

export function App() {
  const { t, lang, setLang } = useT();
  const { theme, toggle } = useTheme();
  const [query, setQuery] = useState('');
  const [view, setView] = useState<ViewMode>('hybrid');
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [vectorWeight, setVectorWeight] = useState(DEFAULT_OPTIONS.vectorWeight);
  const [showHood, setShowHood] = useState(true);
  const state = useSearch(query, view, vectorWeight, filters);
  const inputId = useId();

  const main = state.main;
  const hasQuery = query.trim().length > 0;
  const semanticPending = hasQuery && main && !state.semantic && view !== 'lexical' && state.model.status !== 'error';

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>{t('app.title')}</h1>
          <p className="muted">{t('app.subtitle', { count: state.catalogSize ?? '…' })}</p>
        </div>
        <div className="topbar-actions">
          <div className="segmented" role="group" aria-label={t('lang.toggle')}>
            {(['pl', 'en'] as const).map((l) => (
              <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <button type="button" className="icon-btn" onClick={toggle} aria-label={t('theme.toggle')} title={t(theme === 'dark' ? 'theme.light' : 'theme.dark')}>
            {theme === 'dark' ? '☀' : '☾'}
          </button>
        </div>
      </header>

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
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="examples">
          <span className="muted">{t('search.examples')}</span>
          {EXAMPLES[lang].map((ex) => (
            <button key={ex} type="button" className="chip" onClick={() => setQuery(ex)}>
              {ex}
            </button>
          ))}
        </div>
        <ModelStatus model={state.model} />
      </section>

      <div className="layout">
        <FiltersPanel filters={filters} onChange={setFilters} />

        <main className="results">
          <div className="results-bar">
            <div className="segmented" role="group" aria-label={t('mode.label')}>
              {VIEWS.map((v) => (
                <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
                  {t(`mode.${v}`)}
                </button>
              ))}
            </div>
            {main && view !== 'compare' && hasQuery && (
              <span className="muted">{t('results.count', { shown: main.results.length, total: main.total })}</span>
            )}
            <label className="check hood-toggle">
              <input type="checkbox" checked={showHood} onChange={(e) => setShowHood(e.target.checked)} />
              {t('hood.toggle')}
            </label>
          </div>

          {semanticPending && <p className="notice">{t('model.lexicalOnly')}</p>}
          {state.error && (
            <p className="notice error" role="alert">
              {state.error}
            </p>
          )}

          {!hasQuery ? (
            <p className="empty">{t('results.start')}</p>
          ) : view === 'compare' && state.compare ? (
            <CompareView compare={state.compare} />
          ) : main && main.results.length === 0 ? (
            <p className="empty">{t('results.empty')}</p>
          ) : (
            <div className="list" aria-live="polite">
              {main?.results.map((r) => (
                <ResultCard key={r.product.id} result={r} showHood={showHood} semantic={state.semantic && view !== 'lexical'} />
              ))}
            </div>
          )}
        </main>

        {showHood && (
          <UnderTheHood timings={hasQuery ? (main?.timings ?? null) : null} model={state.model} vectorWeight={vectorWeight} onWeightChange={setVectorWeight} />
        )}
      </div>

      <footer className="footer muted">{t('footer.about')}</footer>
    </div>
  );
}
