import { Fragment } from 'react';
import { CATEGORY_LABELS } from '../data/categories';
import { useT } from '../i18n';
import type { SearchResult } from '../search/engine';
import { splitSentences } from '../search/text';
import { formatPrice } from './format';
import { Highlight } from './Highlight';

/** Below this similarity the "closest sentence" is not shown: it would be a guess, not a match. */
const SENTENCE_HIGHLIGHT_MIN = 0.35;

export function ResultCard({ result, showHood, semantic }: { result: SearchResult; showHood: boolean; semantic: boolean }) {
  const { t, lang } = useT();
  const { product: p, fused } = result;
  const sentences = splitSentences(p.description);
  const markSentence =
    semantic && result.bestSentence != null && (result.bestSentenceSimilarity ?? 0) >= SENTENCE_HIGHLIGHT_MIN ? result.bestSentence : null;
  const pct = Math.round(result.relevance * 100);

  return (
    <article className="card">
      <div className="card-main">
        <header className="card-head">
          <h3 className="card-title">
            <Highlight text={p.name} terms={result.lexicalTerms} />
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
        {showHood && (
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
        <div className="relevance" aria-label={`${t('result.relevance')}: ${pct}%`}>
          <div className="relevance-bar">
            <div style={{ width: `${pct}%` }} />
          </div>
          <span>
            {t('result.relevance')} {pct}%
          </span>
        </div>
      </aside>
    </article>
  );
}
