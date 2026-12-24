import { useEffect, useState } from 'react';

/** State kept in localStorage. Storage can be blocked or hold old data, and neither should break the app. */
export function usePersistentState<T>(key: string, initial: T, isValid: (value: unknown) => value is T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
      return isValid(saved) ? saved : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Private mode or a full quota: the list still works for this visit.
    }
  }, [key, value]);
  return [value, setValue] as const;
}
