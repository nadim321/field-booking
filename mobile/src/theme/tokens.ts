/**
 * Kickoff Arena design tokens.
 *
 * Two full palettes drive the light ("Fresh Green") and dark ("Night Stadium")
 * themes. Screens read them through `useTheme()` so the in-app switch updates
 * every screen instantly; shared spacing/radius/shadow/typography stay common.
 */

const baseColors = {
  primary: '#15803d',
  primaryDark: '#166534',
  primaryLight: '#dcfce7',
  primarySoft: '#f0fdf4',
  accent: '#a3e635',
  accentDark: '#65a30d',
  background: '#f4f7f5',
  surface: '#ffffff',
  surfaceAlt: '#f8faf9',
  border: '#e2e8f0',
  text: '#0f172a',
  muted: '#64748b',
  danger: '#b91c1c',
  warning: '#b45309',
  success: '#15803d',
  dark: '#0b1220',
  white: '#ffffff',
};

export type Palette = typeof baseColors;

export const lightColors: Palette = baseColors;

export const darkColors: Palette = {
  primary: '#a3e635',
  primaryDark: '#bef264',
  primaryLight: '#1a2e1f',
  primarySoft: '#14221a',
  accent: '#a3e635',
  accentDark: '#84cc16',
  background: '#0b1220',
  surface: '#131e2d',
  surfaceAlt: '#172336',
  border: '#223044',
  text: '#f1f5f9',
  muted: '#94a3b8',
  danger: '#f87171',
  warning: '#fbbf24',
  success: '#4ade80',
  dark: '#050a12',
  white: '#ffffff',
};

export type Gradients = {
  primary: readonly [string, string, string];
  hero: readonly [string, string, string];
  card: readonly [string, string];
  surface: readonly [string, string];
};

export const lightGradients: Gradients = {
  primary: ['#16a34a', '#15803d', '#14532d'],
  hero: ['#14532d', '#166534', '#15803d'],
  card: ['#ffffff', '#f8faf9'],
  surface: ['#ffffff', '#f8faf9'],
};

export const darkGradients: Gradients = {
  primary: ['#65a30d', '#4d7c0f', '#3f6212'],
  hero: ['#1d4d2e', '#0b1220', '#071019'],
  card: ['#172336', '#131e2d'],
  surface: ['#131e2d', '#0f1826'],
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = { sm: 6, md: 10, lg: 14, xl: 20, pill: 999 } as const;

/** Elevation tokens (Android shadow + iOS shadow offsets). */
export const shadow = {
  sm: {
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  md: {
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.09,
    shadowRadius: 10,
    elevation: 5,
  },
  lg: {
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 18,
    elevation: 10,
  },
} as const;

export const typography = {
  caption: 12,
  body: 14,
  bodyLarge: 16,
  subtitle: 18,
  title: 22,
  hero: 28,
} as const;
