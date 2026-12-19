import { CATEGORY_LABELS } from '../data/categories';
import { CATEGORIES, type Category } from '../data/types';
import { useT } from '../i18n';
import { type Filters, EMPTY_FILTERS, isEmptyFilters, type StockFilter } from '../search/filters';

export function FiltersPanel({ filters, onChange }: { filters: Filters; onChange: (f: Filters) => void }) {
  const { t, lang } = useT();
  const toggleCategory = (c: Category) =>
    onChange({
      ...filters,
      categories: filters.categories.includes(c) ? filters.categories.filter((x) => x !== c) : [...filters.categories, c],
    });
  const price = (v: string) => (v.trim() === '' || Number.isNaN(Number(v)) ? null : Number(v));

  return (
    <aside className="filters" aria-label={t('filters.title')}>
      <h2>{t('filters.title')}</h2>
      <fieldset>
        <legend>{t('filters.category')}</legend>
        {CATEGORIES.map((c) => (
          <label key={c} className="check">
            <input type="checkbox" checked={filters.categories.includes(c)} onChange={() => toggleCategory(c)} />
            {CATEGORY_LABELS[c][lang]}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>{t('filters.price')}</legend>
        <div className="price-range">
          <label>
            <span>{t('filters.priceMin')}</span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              value={filters.priceMin ?? ''}
              onChange={(e) => onChange({ ...filters, priceMin: price(e.target.value) })}
            />
          </label>
          <label>
            <span>{t('filters.priceMax')}</span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              value={filters.priceMax ?? ''}
              onChange={(e) => onChange({ ...filters, priceMax: price(e.target.value) })}
            />
          </label>
        </div>
      </fieldset>
      <fieldset>
        <legend>{t('filters.stock')}</legend>
        {(
          [
            ['any', 'filters.stock.any'],
            ['available', 'filters.stock.available'],
            ['within-week', 'filters.stock.withinWeek'],
          ] as const
        ).map(([value, key]) => (
          <label key={value} className="check">
            <input
              type="radio"
              name="stock"
              checked={filters.stock === value}
              onChange={() => onChange({ ...filters, stock: value as StockFilter })}
            />
            {t(key)}
          </label>
        ))}
      </fieldset>
      <button type="button" className="link" disabled={isEmptyFilters(filters)} onClick={() => onChange(EMPTY_FILTERS)}>
        {t('filters.reset')}
      </button>
    </aside>
  );
}
