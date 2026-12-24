import type { Product } from '../data/types';
import { useT } from '../i18n';
import { formatPrice } from './format';
import { Modal } from './Modal';

export function CompareDialog({ products, onClose }: { products: Product[]; onClose: () => void }) {
  const { t, lang } = useT();
  const specNames = [...new Set(products.flatMap((p) => Object.keys(p.specs)))];
  const rows: [string, string[]][] = [
    [t('order.sku'), products.map((p) => p.sku)],
    [t('compare.brand'), products.map((p) => p.brand)],
    [t('compare.price'), products.map((p) => `${formatPrice(lang, p.priceNet)} / ${t(`unit.${p.unit}`)}`)],
    [t('order.stock'), products.map((p) => t(`stock.${p.stock}`))],
    ...specNames.map((name): [string, string[]] => [name, products.map((p) => p.specs[name] ?? '–')]),
  ];
  return (
    <Modal title={t('compare.products')} onClose={onClose}>
      <p className="muted">{t('compare.differs')}</p>
      <div className="table-scroll" tabIndex={0} role="region" aria-label={t('compare.products')}>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">{t('compare.parameter')}</th>
              {products.map((p) => (
                <th key={p.id} scope="col">
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, values]) => (
              <tr key={name} className={new Set(values).size > 1 ? 'differs' : undefined}>
                <th scope="row">{name}</th>
                {values.map((v, i) => (
                  <td key={products[i].id}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
