import { useT } from '../i18n';
import type { SimilarProduct } from '../search/engine';
import { formatDifferences, formatPrice } from './format';

export function SimilarList({ items, onOpen }: { items: SimilarProduct[]; onOpen: (id: string) => void }) {
  const { t, lang } = useT();
  return (
    <ul className="similar">
      {items.map(({ product: p, differences }) => (
        <li key={p.id}>
          <button type="button" className="link" onClick={() => onOpen(p.id)}>
            {p.name}
          </button>
          <span className="similar-meta">
            <code className="sku">{p.sku}</code> {p.brand} · {formatPrice(lang, p.priceNet)} ·{' '}
            <span className={`stock-${p.stock}`}>{t(`stock.${p.stock}`)}</span>
          </span>
          <span className={differences.length ? 'similar-diff' : 'similar-meta'}>
            {formatDifferences(differences) || t('product.sameSpecs')}
          </span>
        </li>
      ))}
    </ul>
  );
}
