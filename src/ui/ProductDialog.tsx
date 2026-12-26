import { CATEGORY_LABELS } from '../data/categories';
import { useT } from '../i18n';
import type { ProductDetails } from '../worker/protocol';
import { formatPrice } from './format';
import { Modal } from './Modal';
import { SimilarList } from './SimilarList';

type Props = { details: ProductDetails | null; onList: boolean; onClose: () => void; onOpen: (id: string) => void; onAdd: (sku: string) => void };

export function ProductDialog({ details, onList, onClose, onOpen, onAdd }: Props) {
  const { t, lang } = useT();
  if (!details) {
    return (
      <Modal title={t('product.missing')} onClose={onClose}>
        {null}
      </Modal>
    );
  }
  const { product: p, similar } = details;
  const specs = Object.entries(p.specs);
  return (
    <Modal title={p.name} onClose={onClose}>
      <div className="card-meta">
        <code className="sku">{p.sku}</code>
        <span>{p.brand}</span>
        <span>{CATEGORY_LABELS[p.category][lang]}</span>
      </div>
      <p>{p.description}</p>
      <div className="modal-buy">
        <span className="price">
          {formatPrice(lang, p.priceNet)} <small>{`${t('result.net')} / ${t(`unit.${p.unit}`)}`}</small>
        </span>
        <span className={`stock stock-${p.stock}`}>{t(`stock.${p.stock}`)}</span>
        <button type="button" className="btn" onClick={() => onAdd(p.sku)}>
          {t(onList ? 'product.added' : 'product.add')}
        </button>
      </div>
      <h2>{t('product.specs')}</h2>
      {specs.length === 0 ? (
        <p className="muted">{t('product.noSpecs')}</p>
      ) : (
        <dl className="specs">
          {specs.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <h2>{t('product.similar')}</h2>
      {similar.length === 0 ? <p className="muted">{t('product.noSimilar')}</p> : <SimilarList items={similar} onOpen={onOpen} />}
    </Modal>
  );
}
