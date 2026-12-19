import { describe, expect, it } from 'vitest';
import { translate } from '../src/i18n';
import { en } from '../src/i18n/en';
import { pl } from '../src/i18n/pl';

describe('i18n', () => {
  it('Polish and English have the same keys and the same placeholders', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(pl).sort());
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const key of Object.keys(pl) as (keyof typeof pl)[]) {
      expect(vars(en[key]), key).toEqual(vars(pl[key]));
    }
  });

  it('fills placeholders', () => {
    expect(translate('en', 'results.count', { shown: 3, total: 10 })).toBe('3 of 10 results');
    expect(translate('pl', 'results.count', { shown: 3, total: 10 })).toBe('3 z 10 wyników');
  });
});
