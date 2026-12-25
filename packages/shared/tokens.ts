/**
 * Shared design tokens — single source of truth for Web (Tailwind / CSS vars)
 * and Cross-Platform Mobile (React Native / Expo).
 */
export const colors = {
  bg: '#F7F8FA',
  surface: '#FFFFFF',
  surfaceMuted: '#EFF1F4',
  surfaceSubtle: '#F3F4F6',
  border: '#E4E7EC',
  borderStrong: '#CFD5DF',

  textPrimary: '#111318',
  textSecondary: '#475060',
  textMuted: '#687385',
  textInverse: '#FFFFFF',

  accent: '#0F5C52',
  accentHover: '#0B4941',
  accentSoft: '#E7F2F0',
  accentText: '#0B4941',

  success: '#176B45',
  successSoft: '#E8F5EE',
  warning: '#9A5B13',
  warningSoft: '#FDF3E7',
  danger: '#B42318',
  dangerSoft: '#FDECEB',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  '2xl': 32,
  '3xl': 48,
  '4xl': 64,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 9999,
} as const;

export const typography = {
  fonts: {
    display: 'Bricolage Grotesque',
    body: 'Plus Jakarta Sans',
    mono: 'IBM Plex Mono',
  },
  sizes: {
    xs: 12,
    sm: 13,
    base: 15,
    md: 16,
    lg: 20,
    xl: 24,
    '2xl': 32,
    hero: 44,
  },
  weights: {
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
  },
} as const;

export const shadows = {
  card: '0 1px 2px rgba(17, 19, 24, 0.04), 0 4px 16px rgba(17, 19, 24, 0.03)',
  elevated: '0 12px 32px rgba(17, 19, 24, 0.10)',
} as const;

export const tokens = {
  colors,
  spacing,
  radii,
  typography,
  shadows,
} as const;

export type DesignTokens = typeof tokens;
