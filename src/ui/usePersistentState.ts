import { useEffect, useState } from 'react';
import { readStorage, writeStorage } from '../storage';

export function usePersistentState<T>(key: string, initial: T, isValid: (value: unknown) => value is T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved: unknown = JSON.parse(readStorage(key) ?? 'null');
      return isValid(saved) ? saved : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    writeStorage(key, JSON.stringify(value));
  }, [key, value]);
  return [value, setValue] as const;
}
