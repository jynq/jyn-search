import report from '../../data/eval-report.json';
import { useT } from '../i18n';
import type { MessageKey } from '../i18n/pl';
import type { QualityReport } from '../search/evaluate';
import { MODES } from '../search/fusion';

const data = report as QualityReport;

export function QualityView({ onTry }: { onTry: (query: string) => void }) {
  const { t, lang } = useT();
  const num = (x: number) => x.toLocaleString(lang === 'pl' ? 'pl-PL' : 'en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const { orders, noMatch } = data;
  const facts: [MessageKey, MessageKey, number, number][] = [
    ['quality.orders', 'quality.ordersAccepted', orders.acceptedCorrect, orders.accepted],
    ['quality.orders', 'quality.ordersTop', orders.topCorrect, orders.inCatalog],
    ['quality.orders', 'quality.ordersQuantity', orders.quantityCorrect, orders.lines],
    ['quality.noMatch', 'quality.noMatchDetected', noMatch.holdoutDetected, noMatch.holdoutOffTopic],
    ['quality.noMatch', 'quality.noMatchFalse', noMatch.falseAlarms, noMatch.onTopic],
  ];

  return (
    <main className="quality">
      <p>{t('quality.intro', { queries: data.queries, products: data.products })}</p>
      <div className="quality-grid">
        <section className="panel">
          <h2>{t('quality.modes')}</h2>
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{t('quality.mode')}</th>
                <th scope="col" className="num">MRR</th>
                <th scope="col" className="num">Recall@5</th>
                <th scope="col" className="num">nDCG@10</th>
              </tr>
            </thead>
            <tbody>
              {MODES.map((m) => (
                <tr key={m} className={m === 'hybrid' ? 'best' : undefined}>
                  <th scope="row">{t(`mode.${m}`)}</th>
                  <td className="num">{num(data.modes[m].mrr)}</td>
                  <td className="num">{pct(data.modes[m].recall5)}</td>
                  <td className="num">{num(data.modes[m].ndcg10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted">{t('quality.mrrHelp')}</p>
        </section>

        <section className="panel">
          <h2>{t('quality.types')}</h2>
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{t('quality.type')}</th>
                <th scope="col" className="num">{t('quality.count')}</th>
                {MODES.map((m) => (
                  <th key={m} scope="col" className="num">{t(`mode.${m}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.types.map((row) => (
                <tr key={row.type}>
                  <th scope="row">{t(`quality.type.${row.type}`)}</th>
                  <td className="num">{row.n}</td>
                  {MODES.map((m) => (
                    <td key={m} className="num">{num(row[m])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {(['quality.orders', 'quality.noMatch'] as const).map((group) => (
          <section key={group} className="panel">
            <h2>{t(group)}</h2>
            <dl className="specs">
              {facts
                .filter(([g]) => g === group)
                .map(([, label, value, total]) => (
                  <div key={label}>
                    <dt>{t(label)}</dt>
                    <dd>{`${value} / ${total}`}</dd>
                  </div>
                ))}
            </dl>
          </section>
        ))}
      </div>

      <section className="panel">
        <h2>{t('quality.misses', { count: data.misses.length })}</h2>
        <p className="muted">{t('quality.missesHint')}</p>
        <div className="table-scroll" tabIndex={0} role="region" aria-label={t('quality.query')}>
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{t('quality.query')}</th>
                <th scope="col">{t('quality.rank')}</th>
                <th scope="col">{t('quality.top')}</th>
              </tr>
            </thead>
            <tbody>
              {data.misses.map((m) => (
                <tr key={m.q}>
                  <th scope="row">
                    <button type="button" className="link" onClick={() => onTry(m.q)}>
                      {m.q}
                    </button>
                  </th>
                  <td>{m.rank ?? t('quality.notInTop')}</td>
                  <td>{m.top}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
