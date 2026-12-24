import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { en } from './en';
import { pl, type MessageKey } from './pl';

export type Lang = 'pl' | 'en';
const DICTS: Record<Lang, Record<MessageKey, string>> = { pl, en };
const STORAGE_KEY = 'jyn-search.lang';

function detectLang(): Lang {
  const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
  if (saved === 'pl' || saved === 'en') return saved;
  return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('pl') ? 'pl' : 'en';
}

export function translate(lang: Lang, key: MessageKey, vars?: Record<string, string | number>): string {
  const template = DICTS[lang][key] ?? key;
  return vars ? template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`)) : template;
}

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (key: MessageKey, vars?: Record<string, string | number>) => string };
const I18nContext = createContext<Ctx | null>(null);

export function I18nProvider({ children, initial }: { children: ReactNode; initial?: Lang }) {
  const [lang, setLangState] = useState<Lang>(initial ?? detectLang);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    localStorage.setItem(STORAGE_KEY, l);
  }, []);
  const t = useCallback((key: MessageKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useT(): Ctx {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useT must be used inside <I18nProvider>');
  return ctx;
}

/** Example queries shown under the search box, per UI language. The catalog itself stays Polish. */
export const EXAMPLES: Record<Lang, string[]> = {
  pl: ['coś do usuwania starego kleju z posadzki', 'szlifierka do 500 zł od ręki', 'sprawdzić czy wylewka wyschła przed układaniem parkietu', 'TD-PCD-125', 'kołki rozporowe 8 mm'],
  en: ['something to remove old glue from a concrete floor', 'angle grinder under 500 PLN in stock', 'protect my lungs from dust', 'TD-PCD-125', 'drill a hole in porcelain tiles'],
};

export const ORDER_EXAMPLE = `10x tarcza do betonu 125
5 par rękawic
TD-PCD-125
100 m przewód YDYp 3x2,5
200 szt wkręty do drewna 5x60
silikon sanitarny biały, 4 szt.
3x poziomica 120 cm
szlifierka kątowa 150 mm - 1 szt.
kawa ziarnista 1 kg`;
