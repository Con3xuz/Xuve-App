// Xuve SuperApp — Design System
// Warm Venezuelan tech palette · Light + Dark

export const lightColors = {
  // Brand
  primary:          '#EE921A', // xo-amber
  primaryDim:       '#C35600', // xo-amber-d
  primaryDark:      '#A04800',
  primaryLight:     '#F5B060',
  secondary:        '#2EA2E5', // xo-blue
  secondaryDark:    '#1A7EB8',
  accent:           '#F36356', // xo-coral (SOS / error accent)

  // Service category colors
  categoryRides:    '#EE921A', // amber — Movilidad
  categoryDelivery: '#F36356', // coral — Delivery
  categoryMarket:   '#4AB074', // green — Marketplace
  categoryHealth:   '#2EA2E5', // blue  — Salud
  categoryRent:     '#8E71D6', // purple — Rent
  categoryCarga:    '#C56A3E', // terra — Carga/Fletes

  // Backgrounds
  background:       '#FAF4EC', // warm cream
  surface:          '#F3E9DF', // warm bg
  surfaceHighlight: '#EDE0D4',
  surfaceVariant:   '#E8DAC8',

  // Text
  text:             '#180F0D', // ink
  textSecondary:    '#403936', // ink-2
  textLight:        '#77706D', // ink-3
  textOnPrimary:    '#FFFFFF',
  textMuted:        '#9A928F',

  // Status
  success:          '#4AB074',
  warning:          '#EE921A',
  error:            '#F36356',
  info:             '#2EA2E5',

  // Borders & lines
  border:           '#DED6CD',
  borderDark:       '#C8BCAF',
  borderNeon:       '#EE921A',

  // Glass / Overlay
  glass:            'rgba(243, 233, 223, 0.80)',
  glassLight:       'rgba(255, 255, 255, 0.60)',
  overlay:          'rgba(24, 15, 13, 0.55)',

  // Role colors (aligned to service categories)
  roleUser:         '#EE921A',
  roleDriver:       '#EE921A',
  roleDelivery:     '#F36356',
  roleCommerce:     '#4AB074',
  roleDoctor:       '#2EA2E5',
  roleRent:         '#8E71D6',
  roleAdmin:        '#F36356',
  roleCarga:        '#C56A3E',

  // StatusBar
  statusBarStyle:   'dark' as const,
};

export const darkColors = {
  // Brand
  primary:          '#EE921A',
  primaryDim:       '#F5A840',
  primaryDark:      '#C35600',
  primaryLight:     '#F5B060',
  secondary:        '#2EA2E5',
  secondaryDark:    '#1A7EB8',
  accent:           '#F36356',

  // Service category colors (same — they work on dark too)
  categoryRides:    '#EE921A',
  categoryDelivery: '#F36356',
  categoryMarket:   '#4AB074',
  categoryHealth:   '#2EA2E5',
  categoryRent:     '#8E71D6',
  categoryCarga:    '#C56A3E',

  // Backgrounds
  background:       '#180F0D', // bg-dark
  surface:          '#221812',
  surfaceHighlight: '#2E201A',
  surfaceVariant:   '#302723',

  // Text
  text:             '#FAF4EC',
  textSecondary:    '#C8BCB4',
  textLight:        '#8A8480',
  textOnPrimary:    '#180F0D',
  textMuted:        '#5C5450',

  // Status
  success:          '#4AB074',
  warning:          '#EE921A',
  error:            '#F36356',
  info:             '#2EA2E5',

  // Borders & lines
  border:           '#302723',
  borderDark:       '#221812',
  borderNeon:       '#EE921A',

  // Glass / Overlay
  glass:            'rgba(34, 24, 18, 0.82)',
  glassLight:       'rgba(255, 255, 255, 0.06)',
  overlay:          'rgba(0, 0, 0, 0.70)',

  // Role colors
  roleUser:         '#EE921A',
  roleDriver:       '#EE921A',
  roleDelivery:     '#F36356',
  roleCommerce:     '#4AB074',
  roleDoctor:       '#2EA2E5',
  roleRent:         '#8E71D6',
  roleAdmin:        '#F36356',
  roleCarga:        '#C56A3E',

  // StatusBar
  statusBarStyle:   'light' as const,
};

export type XuveColors = typeof lightColors | typeof darkColors;
export type ThemeMode = 'light' | 'dark' | 'system';

// Backward-compatible export — existing code importing COLORS keeps working.
// Components import useTheme() for dynamic dark/light support.
export const COLORS = lightColors;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const FONT_SIZE = {
  xs: 10,
  sm: 12,
  md: 14,
  lg: 16,
  xl: 18,
  xxl: 24,
  xxxl: 32,
};

export const BORDER_RADIUS = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 18,
  xxl: 26,
  full: 9999,
};

export const SHADOWS = {
  sm: {
    shadowColor: '#180F0D',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },
  md: {
    shadowColor: '#180F0D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.10,
    shadowRadius: 8,
    elevation: 3,
  },
  lg: {
    shadowColor: '#180F0D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 5,
  },
  amber: {
    shadowColor: '#EE921A',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.30,
    shadowRadius: 12,
    elevation: 6,
  },
};

// Asset references
export const XUVE_LOGO = require('../../assets/images/xuve-logo.png');
export const XUVE_X    = require('../../assets/images/xuve-x.png');
