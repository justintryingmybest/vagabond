/**
 * TripFork's design tokens: colors for light and dark mode, the brand
 * gradient, type, spacing, corner radii and shadows.
 */

import '@/global.css';

import { Platform, type ViewStyle } from 'react-native';

export const Brand = {
  coral: '#FF5A36',
  pink: '#F0386B',
  ink: '#14142B',
  golden: '#FFC15E',
  lagoon: '#2BB8A3',
  /** The logo's sunset gradient, top-left to bottom-right. */
  gradient: ['#FF7A45', '#F0386B'] as const,
} as const;

export const Colors = {
  light: {
    text: '#14142B',
    background: '#F6F5F9',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#FFEDE7',
    textSecondary: '#676784',
    tint: '#F04E2A',
    tintSoft: '#FFEDE7',
    border: '#E9E7F0',
    success: '#0E8F7B',
    successSoft: '#DDF5F0',
    warning: '#B86A00',
    warningSoft: '#FFF1D9',
    shadow: '#24204A',
  },
  dark: {
    text: '#F4F4FA',
    background: '#0E0E1C',
    backgroundElement: '#1A1A30',
    backgroundSelected: '#3A2230',
    textSecondary: '#A3A3BF',
    tint: '#FF7A52',
    tintSoft: '#3A2230',
    border: '#2A2A48',
    success: '#3DD1B8',
    successSoft: '#123631',
    warning: '#F5B04A',
    warningSoft: '#3A2C12',
    shadow: '#000000',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/** Plus Jakarta Sans, loaded in the root layout, one family name per weight. */
export const FontFamily = {
  400: 'PlusJakartaSans_400Regular',
  500: 'PlusJakartaSans_500Medium',
  600: 'PlusJakartaSans_600SemiBold',
  700: 'PlusJakartaSans_700Bold',
  800: 'PlusJakartaSans_800ExtraBold',
} as const;

export function fontFor(weight: unknown): string {
  const w = Number(weight === 'bold' ? 700 : weight === 'normal' || weight == null ? 500 : weight);
  if (w >= 800) return FontFamily[800];
  if (w >= 700) return FontFamily[700];
  if (w >= 600) return FontFamily[600];
  if (w >= 500) return FontFamily[500];
  return FontFamily[400];
}

export const Fonts = Platform.select({
  ios: {
    sans: FontFamily[500],
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: FontFamily[500],
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: FontFamily[500],
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

/** Soft card shadow. Pass the theme's shadow color. */
export function shadow(color: string, level: 1 | 2 = 1): ViewStyle {
  const y = level === 1 ? 4 : 12;
  const blur = level === 1 ? 14 : 28;
  const opacity = level === 1 ? 0.07 : 0.14;
  return Platform.select<ViewStyle>({
    web: { boxShadow: `0 ${y}px ${blur}px rgba(36,32,74,${opacity})` } as ViewStyle,
    default: {
      shadowColor: color,
      shadowOpacity: opacity,
      shadowRadius: blur / 2,
      shadowOffset: { width: 0, height: y },
      elevation: level * 2,
    },
  })!;
}

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
