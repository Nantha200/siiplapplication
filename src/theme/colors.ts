/**
 * InfoNest Design System Colors
 * Derived directly from src/assets/logo.png:
 *  - Primary Deep Navy: #17365D
 *  - Brand Teal-Mint Accent: #940106 / #940106
 */
export const colors = {
  // Primary Brand Tokens (InfoNest Navy #17365D)
  primary: '#17365D',
  primaryDark: '#0F2440',
  primaryLight: '#EEF4FA',
  primaryDeep: '#0A192F',

  // Secondary Brand Accent (InfoNest Teal #940106 / #940106)
  accent: '#940106',
  accentDark: '#940106',
  accentLight: '#FDF2F2',

  // Architectural Neutral Palette
  cream: '#F4F7FB',
  creamDark: '#DCE5F0',
  creamLight: '#F8FAFC',
  darkCard: '#17365D',
  darkCardText: '#FFFFFF',
  sageTint: '#FDF2F2',
  sageTintDark: '#940106',

  // Surfaces & Backgrounds
  white: '#FFFFFF',
  pageBg: '#F8FAFC',
  softBg: '#EEF4FA',
  cardBg: '#FFFFFF',
  border: '#E2E8F0',
  line: '#CBD5E1',

  // Typography & Text
  ink: '#0F172A',
  body: '#334155',
  muted: '#64748B',

  // Semantic & Feedback Tokens
  success: '#940106',
  successBg: '#FDF2F2',
  warning: '#D97706',
  warningBg: '#FFFBEB',
  error: '#DC2626',
  errorBg: '#FEF2F2',
  info: '#1D4ED8',
  infoBg: '#EFF6FF',

  // Overlays & Docks
  overlay: 'rgba(15, 23, 42, 0.5)',
  dockShadow: 'rgba(23, 54, 93, 0.12)',

  // Backward-compatibility aliases
  gold: '#940106',
  goldLight: '#940106',
  goldSoft: '#FDF2F2',
  beige: '#F8FAFC',
  beigeDeep: '#DCE5F0',
  sage: '#940106',
  sageDeep: '#940106',
};

export function applyThemeTokens(theme: {
  primary: string;
  primaryDark: string;
  primaryLight: string;
  primaryDeep: string;
  cream: string;
  creamDark: string;
  pageBg: string;
  border: string;
}) {
  colors.primary = theme.primary;
  colors.primaryDark = theme.primaryDark;
  colors.primaryLight = theme.primaryLight;
  colors.primaryDeep = theme.primaryDeep;
  colors.cream = theme.cream;
  colors.creamDark = theme.creamDark;
  colors.pageBg = theme.pageBg;
  colors.softBg = theme.primaryLight;
  colors.border = theme.border;
}

export type ColorKey = keyof typeof colors;

