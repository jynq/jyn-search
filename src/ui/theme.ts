import { useCallback, useEffect, useState } from 'react';
import { readStorage, writeStorage } from '../storage';
import { revealTheme } from './revealTheme';

export type Theme = 'light' | 'dark';
const STORAGE_KEY = 'jyn-search.theme';

function current(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(current);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      if (!readStorage(STORAGE_KEY)) setTheme(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const toggle = useCallback((origin: Element) => {
    const next = theme === 'dark' ? 'light' : 'dark';
    writeStorage(STORAGE_KEY, next);
    revealTheme(origin, () => {
      document.documentElement.dataset.theme = next;
      setTheme(next);
    });
  }, [theme]);

  return { theme, toggle };
}
