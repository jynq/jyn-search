import { useT } from '../i18n';
import type { Mode } from '../search/fusion';
import type { ModeResults } from '../worker/protocol';
import { formatMs } from './format';
import { Highlight } from './Highlight';

const MODES: Mode[] = ['lexical', 'semantic', 'hybrid'];

export function CompareView({ compare }: { compare: Record<Mode, ModeResults> }) {
  const { t } = useT();
  return (
    <div className="compare">
      {MODES.map((mode) => {
        const r = compare[mode];
        return (
          <section key={mode} className="compare-col" aria-label={t(`mode.${mode}`)}>
            <h3>
              {t('compare.title', { mode: t(`mode.${mode}`), count: r.total })}
              <small>{formatMs(r.timings.totalMs)}</small>
            </h3>
            {r.results.length === 0 ? (
              <p className="muted">{t('results.empty')}</p>
            ) : (
              <ol>
                {r.results.slice(0, 10).map((res) => (
                  <li key={res.product.id}>
                    <span className="compare-name">
                      <Highlight text={res.product.name} terms={res.lexicalTerms} />
                    </span>
                    <code className="sku">{res.product.sku}</code>
                  </li>
                ))}
              </ol>
            )}
          </section>
        );
      })}
    </div>
  );
}
