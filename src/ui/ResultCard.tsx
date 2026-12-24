import { Fragment } from 'react';
import { CATEGORY_LABELS } from '../data/categories';
import type { Product } from '../data/types';
import { useT } from '../i18n';
import type { SearchResult } from '../search/engine';
import { splitSentences } from '../search/text';
import { formatPrice } from './format';
import { Highlight } from './Highlight';
import { SimilarList } from './SimilarList';

/** Below this similarity the "closest sentence" is not shown: it would be a guess, not a match. */
const SENTENCE_HIGHLIGHT_MIN = 0.35;

export type CardActions = {
  onOpen: (id: string) => void;
  onAdd: (sku: string) => void;
  onCompare: (product: Product) => void;
  compared: boolean;
  onList: boolean;
};

type Props = { result: SearchResult; showHood: boolean; semantic: boolean; actions: CardActions };

export function ResultCard({ result, showHood, semantic, actions }: Props) {
  const { t, lang } = useT();
  const { product: p, fused } = result;
  const sentences = splitSentences(p.description);
  const markSentence =
    semantic && result.bestSentence != null && (result.bestSentenceSimilarity ?? 0) >= SENTENCE_HIGHLIGHT_MIN ? result.bestSentence : null;
  const pct = result.relevance == null ? null : Math.round(result.relevance * 100);

  return (
    <article className="card">
      <div className="card-main">
        <header className="card-head">
          <h3 className="card-title">
            <button type="button" className="card-open" onClick={() => actions.onOpen(p.id)}>
              <Highlight text={p.name} terms={result.lexicalTerms} />
            </button>
          </h3>
          <div className="card-meta">
            <code className="sku">
              <Highlight text={p.sku} terms={result.lexicalTerms} />
            </code>
            <span>{p.brand}</span>
            <span>{CATEGORY_LABELS[p.category][lang]}</span>
            {result.exactSku && <span className="badge badge-accent">{t('result.exactSku')}</span>}
          </div>
        </header>
        <p className="card-desc">
          {sentences.map((s, i) => (
            <Fragment key={i}>
              <span className={i === markSentence ? 'semantic-hit' : undefined} title={i === markSentence ? t('result.semanticMatch') : undefined}>
                <Highlight text={s} terms={result.lexicalTerms} />
              </span>{' '}
            </Fragment>
          ))}
        </p>
        {result.substitutes.length > 0 && (
          <section className="substitutes">
            <h4>{t('product.substitutes')}</h4>
            <SimilarList items={result.substitutes} onOpen={actions.onOpen} />
          </section>
        )}
        {showHood && pct != null && (
          <dl className="hood-row">
            <div>
              <dt>{t('result.lexical')}</dt>
              <dd>
                {fused.lexical
                  ? `${fused.lexical.score.toFixed(2)} · ${t('result.rank', { rank: fused.lexical.rank })}`
                  : t('result.none')}
              </dd>
            </div>
            <div>
              <dt>{t('result.vector')}</dt>
              <dd>
                {fused.vector ? `${fused.vector.score.toFixed(3)} · ${t('result.rank', { rank: fused.vector.rank })}` : t('result.none')}
              </dd>
            </div>
            <div>
              <dt>{t('result.fused')}</dt>
              <dd>{fused.score.toFixed(4)}</dd>
            </div>
          </dl>
        )}
      </div>
      <aside className="card-side">
        <div className="price">
          {formatPrice(lang, p.priceNet)} <small>{t('result.net')}</small>
        </div>
        <span className={`stock stock-${p.stock}`}>{t(`stock.${p.stock}`)}</span>
        {pct != null && (
          <div className="relevance" aria-label={`${t('result.relevance')}: ${pct}%`}>
            <div className="relevance-bar">
              <div style={{ width: `${pct}%` }} />
            </div>
            <span>
              {t('result.relevance')} {pct}%
            </span>
          </div>
        )}
        <button type="button" className="btn" onClick={() => actions.onAdd(p.sku)} aria-label={t('product.addNamed', { name: p.name })}>
          {t(actions.onList ? 'product.added' : 'product.add')}
        </button>
        <label className="check">
          <input
            type="checkbox"
            checked={actions.compared}
            onChange={() => actions.onCompare(p)}
            aria-label={t('product.compareNamed', { name: p.name })}
          />
          {t('product.compare')}
        </label>
      </aside>
    </article>
  );
}
