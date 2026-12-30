import { useMemo, useState } from 'react';
import { version } from '../../package.json';
import type { Product } from '../data/types';
import { useT } from '../i18n';
import { DEFAULT_OPTIONS } from '../search/engine';
import { mergeFilters, parseQueryFilters } from '../search/queryFilters';
import { CompareDialog } from './CompareDialog';
import { addToOrder, type Choices, isOnList } from './orderRows';
import { OrderView } from './OrderView';
import { ProductDialog } from './ProductDialog';
import { QualityView } from './QualityView';
import { SearchView } from './SearchView';
import { SiteLogo } from './SiteLogo';
import { useTheme } from './theme';
import { TABS } from './urlState';
import { usePersistentState } from './usePersistentState';
import { useSearch } from './useSearch';
import { useUrlState } from './useUrlState';

const YEAR = new Date().getFullYear();
const MAX_COMPARED = 3;

const isText = (v: unknown): v is string => typeof v === 'string';
const isChoices = (v: unknown): v is Choices => typeof v === 'object' && v != null && Object.values(v).every(isText);

export function App() {
  const { t, lang, setLang } = useT();
  const { theme, toggle } = useTheme();
  const [url, update] = useUrlState();
  const [vectorWeight, setVectorWeight] = useState(DEFAULT_OPTIONS.vectorWeight);
  const [orderText, setOrderText] = usePersistentState('jyn-search.order', '', isText);
  const [choices, setChoices] = usePersistentState<Choices>('jyn-search.order-choices', {}, isChoices);
  const [compared, setCompared] = useState<Product[]>([]);
  const [comparing, setComparing] = useState(false);

  const parsed = useMemo(() => parseQueryFilters(url.query), [url.query]);
  const filters = useMemo(() => mergeFilters(url.filters, parsed.filters), [url.filters, parsed]);
  const state = useSearch(parsed.rest, url.view, vectorWeight, filters, orderText, url.product);

  const toggleCompared = (p: Product) =>
    setCompared((list) => (list.some((x) => x.id === p.id) ? list.filter((x) => x.id !== p.id) : [...list, p].slice(-MAX_COMPARED)));
  const addProduct = (sku: string) => setOrderText((text) => addToOrder(text, sku));
  const openProduct = (product: string) => update({ product });

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <SiteLogo />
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
          <button type="button" className="icon-btn" onClick={(e) => toggle(e.currentTarget)} aria-label={t('theme.toggle')} title={t(theme === 'dark' ? 'theme.light' : 'theme.dark')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              {theme === 'dark' ? (
                <>
                  <circle cx="12" cy="12" r="4.5" />
                  <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                </>
              ) : (
                <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />
              )}
            </svg>
          </button>
        </div>
      </header>

      <nav className="tabs" aria-label={t('nav.label')}>
        {TABS.map((tab) => (
          <button key={tab} type="button" aria-current={url.tab === tab ? 'page' : undefined} onClick={() => update({ tab })}>
            {t(`nav.${tab}`)}
            {tab === 'order' && state.order.results.length > 0 && <span className="count">{state.order.results.length}</span>}
          </button>
        ))}
      </nav>

      {state.error && (
        <p className="notice error" role="alert">
          {state.error}
        </p>
      )}

      {url.tab === 'search' && (
        <SearchView
          url={url}
          onUrlChange={update}
          search={state}
          textQuery={parsed.rest}
          vectorWeight={vectorWeight}
          onWeightChange={setVectorWeight}
          compared={compared}
          onCompare={toggleCompared}
          onAdd={addProduct}
          isOnList={(sku) => isOnList(orderText, sku)}
        />
      )}
      {url.tab === 'order' && (
        <OrderView
          text={orderText}
          onTextChange={setOrderText}
          order={state.order}
          choices={choices}
          onChoose={(line, id) => setChoices((c) => ({ ...c, [line]: id }))}
          model={state.model}
          onLoadModel={state.loadModel}
          onOpen={openProduct}
        />
      )}
      {url.tab === 'quality' && <QualityView onTry={(query) => update({ tab: 'search', view: 'hybrid', query })} />}

      {url.tab === 'search' && compared.length > 0 && (
        <div className="compare-bar">
          <button type="button" className="btn btn-primary" disabled={compared.length < 2} onClick={() => setComparing(true)}>
            {t('compare.open', { count: compared.length })}
          </button>
          <span className="muted">{compared.length < 2 ? t('compare.hint') : compared.map((p) => p.sku).join(', ')}</span>
          <button type="button" className="link" onClick={() => setCompared([])}>
            {t('compare.clear')}
          </button>
        </div>
      )}

      {comparing && <CompareDialog products={compared} onClose={() => setComparing(false)} />}
      {url.product && state.details?.id === url.product && (
        <ProductDialog
          key={url.product}
          details={state.details.data}
          onList={state.details.data != null && isOnList(orderText, state.details.data.product.sku)}
          onClose={() => update({ product: null })}
          onOpen={openProduct}
          onAdd={addProduct}
        />
      )}

      <footer className="footer muted">
        <p>{t('footer.about')}</p>
        <p>
          © {YEAR} Łukasz Filip Jyn. {t('footer.rights')} v{version}
        </p>
      </footer>
    </div>
  );
}
