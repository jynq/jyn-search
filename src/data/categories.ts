import type { Category } from './types';

export const CATEGORY_LABELS: Record<Category, { pl: string; en: string }> = {
  elektronarzedzia: { pl: 'Elektronarzędzia', en: 'Power tools' },
  'tarcze-i-koncowki': { pl: 'Tarcze i końcówki', en: 'Discs and bits' },
  'narzedzia-reczne': { pl: 'Narzędzia ręczne', en: 'Hand tools' },
  'chemia-budowlana': { pl: 'Chemia budowlana', en: 'Construction chemicals' },
  mocowania: { pl: 'Elementy złączne', en: 'Fasteners' },
  bhp: { pl: 'BHP', en: 'Safety equipment' },
  pomiarowe: { pl: 'Narzędzia pomiarowe', en: 'Measuring tools' },
  hydraulika: { pl: 'Hydraulika', en: 'Plumbing' },
  elektryka: { pl: 'Elektryka', en: 'Electrical' },
  wykonczenia: { pl: 'Malowanie i wykończenia', en: 'Painting and finishing' },
};
