import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { storage } from '../lib/storage';
import {
  darkColors,
  darkGradients,
  lightColors,
  lightGradients,
  type Gradients,
  type Palette,
} from './tokens';

export type ThemeMode = 'light' | 'dark';

type ThemeContextValue = {
  mode: ThemeMode;
  colors: Palette;
  gradients: Gradients;
  setMode: (mode: ThemeMode) => Promise<void>;
  toggle: () => Promise<void>;
};

const THEME_KEY = 'kickoff.theme.v1';

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('light');

  useEffect(() => {
    let active = true;
    storage.getItemAsync(THEME_KEY).then((stored) => {
      if (active && (stored === 'dark' || stored === 'light')) setModeState(stored);
    });
    return () => {
      active = false;
    };
  }, []);

  const setMode = useCallback(async (next: ThemeMode) => {
    setModeState(next);
    await storage.setItemAsync(THEME_KEY, next);
  }, []);

  const toggle = useCallback(async () => {
    await setMode(mode === 'light' ? 'dark' : 'light');
  }, [mode, setMode]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      colors: mode === 'dark' ? darkColors : lightColors,
      gradients: mode === 'dark' ? darkGradients : lightGradients,
      setMode,
      toggle,
    }),
    [mode, setMode, toggle],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}

/**
 * Build styles from the active palette once per theme change.
 * `makeStyles` should be declared at module level with `(colors: Palette) => ...`.
 */
export function useThemedStyles<T>(makeStyles: (colors: Palette) => T): T {
  const { colors } = useTheme();
  // Recomputes only when the palette changes (mode switch), not every render.
  return useMemo(() => makeStyles(colors), [colors, makeStyles]);
}
