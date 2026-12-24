import type { Lang } from '../i18n';
import type { SpecDifference } from '../search/engine';

const money = {
  pl: new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' }),
  en: new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'PLN' }),
};

export const formatPrice = (lang: Lang, value: number) => money[lang].format(value);

export const formatNumber = (lang: Lang, value: number) => value.toLocaleString(lang === 'pl' ? 'pl-PL' : 'en-GB');

export const formatMs = (ms: number | null) => (ms == null ? '–' : ms < 1 ? `${ms.toFixed(2)} ms` : `${ms.toFixed(1)} ms`);

export const formatDifferences = (list: SpecDifference[]) => list.map((d) => `${d.name}: ${d.from} → ${d.to}`).join('; ');
