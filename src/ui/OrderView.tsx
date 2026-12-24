import { useId } from 'react';
import { ORDER_EXAMPLE, useT } from '../i18n';
import type { MessageKey } from '../i18n/pl';
import { orderCsv, type OrderHeaders } from '../search/order';
import type { OrderResult } from '../worker/protocol';
import { formatDifferences, formatNumber, formatPrice } from './format';
import { ModelStatus } from './ModelStatus';
import { type Choices, orderTotal, type Row, type RowStatus, toRow } from './orderRows';
import type { ModelState } from './useSearch';

type Props = {
  text: string;
  onTextChange: (text: string) => void;
  order: { results: OrderResult[]; pending: boolean };
  choices: Choices;
  onChoose: (line: string, productId: string) => void;
  model: ModelState;
  onLoadModel: () => void;
  onOpen: (productId: string) => void;
};

const CSV_COLUMNS = ['line', 'sku', 'name', 'quantity', 'unit', 'price', 'total', 'stock', 'status'] as const;
const HEADER_KEYS: Record<(typeof CSV_COLUMNS)[number], MessageKey> = {
  line: 'order.line',
  sku: 'order.sku',
  name: 'order.product',
  quantity: 'order.quantity',
  unit: 'order.unit',
  price: 'order.price',
  total: 'order.total',
  stock: 'order.stock',
  status: 'order.status',
};

const isMatched = (s: RowStatus) => s === 'exact' || s === 'good' || s === 'chosen';

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** What a buyer should know before accepting the row. */
function rowNotes({ product, ordered, quantity, packSize, fits, missing }: Row, t: ReturnType<typeof useT>['t']): string[] {
  if (!product) return [];
  const notes: string[] = [];
  if (missing.length) notes.push(t('order.missing', { values: missing.join(', ') }));
  if (packSize) notes.push(t('order.packs', { pieces: ordered.quantity, packs: quantity, size: packSize }));
  else if (!fits) notes.push(t('order.unitMismatch', { unit: t(`unit.${product.unit}`) }));
  return notes;
}

export function OrderView({ text, onTextChange, order, choices, onChoose, model, onLoadModel, onOpen }: Props) {
  const { t, lang } = useT();
  const inputId = useId();
  const rows = order.results.map((r) => toRow(r, choices[r.line.raw]));
  const count = (test: (r: Row) => boolean) => rows.filter(test).length;

  const exportCsv = () => {
    const headers = Object.fromEntries(CSV_COLUMNS.map((c) => [c, t(HEADER_KEYS[c])])) as OrderHeaders;
    const csvRows = rows.map((r) => ({
      ...r,
      stock: r.product ? t(`stock.${r.product.stock}`) : '',
      status: [t(`status.${r.status}`), ...rowNotes(r, t)].join('; '),
    }));
    download(lang === 'pl' ? 'zamowienie.csv' : 'order.csv', orderCsv(csvRows, headers, lang === 'pl' ? ',' : '.'));
  };

  return (
    <main className="order">
      <section className="panel">
        <label htmlFor={inputId}>{t('order.intro')}</label>
        <textarea
          id={inputId}
          rows={Math.min(14, Math.max(6, text.split('\n').length + 1))}
          spellCheck={false}
          placeholder={t('order.placeholder')}
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
        />
        <div className="order-actions">
          <button type="button" className="btn" onClick={() => onTextChange(ORDER_EXAMPLE)}>
            {t('order.sample')}
          </button>
          <button type="button" className="btn" disabled={!text} onClick={() => onTextChange('')}>
            {t('order.clear')}
          </button>
        </div>
        <ModelStatus model={model} onLoad={onLoadModel} />
      </section>

      {rows.length > 0 && (
        <section className="panel">
          <div className="order-summary">
            <p role="status">
              {t('order.summary', {
                total: rows.length,
                ok: count((r) => isMatched(r.status)),
                check: count((r) => r.status === 'check'),
                none: count((r) => r.status === 'none'),
              })}{' '}
              {order.pending && <span className="muted">{t('order.pending')}</span>}
            </p>
            <strong>{t(count((r) => r.status === 'check') ? 'order.sumUnchecked' : 'order.sum', { value: formatPrice(lang, orderTotal(rows)) })}</strong>
            <button type="button" className="btn btn-primary" onClick={exportCsv}>
              {t('order.download')}
            </button>
          </div>
          <div className="table-scroll" tabIndex={0} role="region" aria-label={t('order.table')}>
            <table className="data-table order-table">
              <thead>
                <tr>
                  {(['line', 'status', 'name', 'quantity', 'price', 'total', 'stock'] as const).map((c) => (
                    <th key={c} scope="col" className={c === 'price' || c === 'total' || c === 'quantity' ? 'num' : undefined}>
                      {t(HEADER_KEYS[c])}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <OrderRow key={`${i}-${row.line}`} row={row} result={order.results[i]} onChoose={onChoose} onOpen={onOpen} />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}

function OrderRow({ row, result, onChoose, onOpen }: { row: Row; result: OrderResult } & Pick<Props, 'onChoose' | 'onOpen'>) {
  const { t, lang } = useT();
  const { product: p, line, status } = row;
  const { candidates } = result.match;
  const substitutes = result.substitutes.map((s) => s.product).filter((s) => !candidates.some((c) => c.id === s.id));
  const [closest] = p && p.id === candidates[0]?.id ? result.substitutes : [];
  const label = (key: MessageKey) => ({ 'data-label': t(key) });
  return (
    <tr>
      <th scope="row">{line}</th>
      <td {...label('order.status')}>
        <span className={`match match-${status}`}>{t(`status.${status}`)}</span>
        {status === 'check' && p && (
          <button type="button" className="link" onClick={() => onChoose(line, p.id)} aria-label={t('order.confirmNamed', { line })}>
            {t('order.confirm')}
          </button>
        )}
      </td>
      <td {...label('order.product')} className="order-product">
        {candidates.length > 0 && (
          <select value={p?.id ?? ''} onChange={(e) => onChoose(line, e.target.value)} aria-label={t('order.choose', { line })}>
            <optgroup label={t('order.candidates')}>
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>{`${c.name} (${c.sku})`}</option>
              ))}
            </optgroup>
            {substitutes.length > 0 && (
              <optgroup label={t('product.substitutes')}>
                {substitutes.map((c) => (
                  <option key={c.id} value={c.id}>{`${c.name} (${c.sku})`}</option>
                ))}
              </optgroup>
            )}
            <option value="">{t('order.noProduct')}</option>
          </select>
        )}
        {rowNotes(row, t).map((note) => (
          <small key={note} className={status === 'check' || !row.fits ? 'warn' : 'muted'}>
            {note}
          </small>
        ))}
        {p && (
          <button type="button" className="link" onClick={() => onOpen(p.id)} aria-label={t('product.details', { name: p.name })}>
            {p.sku}
          </button>
        )}
        {closest && (
          <small>
            <button type="button" className="link" onClick={() => onChoose(line, closest.product.id)}>
              {t('order.useSubstitute', { sku: closest.product.sku })}
            </button>{' '}
            <span className="muted">{formatDifferences(closest.differences) || t('product.sameSpecs')}</span>
          </small>
        )}
      </td>
      <td {...label('order.quantity')} className="num">
        {formatNumber(lang, row.quantity)} {p && t(`unit.${p.unit}`)}
      </td>
      <td {...label('order.price')} className="num">
        {p ? formatPrice(lang, p.priceNet) : '–'}
      </td>
      <td {...label('order.total')} className="num">
        {p ? formatPrice(lang, p.priceNet * row.quantity) : '–'}
      </td>
      <td {...label('order.stock')}>{p ? <span className={`stock stock-${p.stock}`}>{t(`stock.${p.stock}`)}</span> : '–'}</td>
    </tr>
  );
}
