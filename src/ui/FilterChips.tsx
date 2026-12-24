import { CATEGORY_LABELS } from '../data/categories';
import { useT } from '../i18n';
import { type Filters, isEmptyFilters } from '../search/filters';
import { parseQueryFilters, removePhrase, type TextFilters } from '../search/queryFilters';
import { formatNumber } from './format';

type Props = { query: string; onQueryChange: (q: string) => void; filters: Filters; onFiltersChange: (f: Filters) => void };
type Chip = { key: string; label: string; remove: () => void };

/** Filters found in the query and filters set in the panel, each removable on its own. */
export function FilterChips({ query, onQueryChange, filters, onFiltersChange }: Props) {
  const { t, lang } = useT();
  const { phrases } = parseQueryFilters(query);
  if (phrases.length === 0 && isEmptyFilters(filters)) return null;

  const money = (value: number) => `${formatNumber(lang, value)} ${lang === 'pl' ? 'zł' : 'PLN'}`;
  const priceLabel = ({ priceMin, priceMax }: Partial<TextFilters>) => {
    if (priceMin != null && priceMax != null) return t('chips.range', { from: money(priceMin), to: money(priceMax) });
    return priceMin != null ? t('chips.from', { value: money(priceMin) }) : t('chips.to', { value: money(priceMax!) });
  };
  const stockLabel = (stock: Filters['stock']) => t(stock === 'available' ? 'filters.stock.available' : 'filters.stock.withinWeek');

  const chips: Chip[] = phrases.map((p) => ({
    key: `text-${p.kind}`,
    label: p.kind === 'price' ? priceLabel(p) : stockLabel(p.stock!),
    remove: () => onQueryChange(removePhrase(query, p)),
  }));
  for (const c of filters.categories) {
    chips.push({
      key: c,
      label: CATEGORY_LABELS[c][lang],
      remove: () => onFiltersChange({ ...filters, categories: filters.categories.filter((x) => x !== c) }),
    });
  }
  if (filters.priceMin != null || filters.priceMax != null) {
    chips.push({ key: 'price', label: priceLabel(filters), remove: () => onFiltersChange({ ...filters, priceMin: null, priceMax: null }) });
  }
  if (filters.stock !== 'any') {
    chips.push({ key: 'stock', label: stockLabel(filters.stock), remove: () => onFiltersChange({ ...filters, stock: 'any' }) });
  }

  return (
    <ul className="filter-chips" aria-label={t('chips.label')}>
      {chips.map((c) => (
        <li key={c.key}>
          <button type="button" className="chip chip-active" onClick={c.remove} aria-label={t('chips.remove', { label: c.label })}>
            {c.label} <span aria-hidden="true">×</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
