import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { DEFAULT_THAI_TEXT_SIZE, type ThaiTextSize } from '../core/script';
import { useApp } from './AppContext';

/** Settings, Thai text size, read again each time the screen comes back to the front. */
export function useThaiTextSize(): ThaiTextSize {
  const { repo } = useApp();
  const [size, setSize] = useState<ThaiTextSize>(DEFAULT_THAI_TEXT_SIZE);
  useFocusEffect(useCallback(() => { repo.thaiTextSize().then(setSize, () => undefined); }, [repo]));
  return size;
}
