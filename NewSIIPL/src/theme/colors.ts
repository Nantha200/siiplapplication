/**
 * SIIPL Design System Colors
 * Modern Real Estate Palette featuring vibrant primary, clean neutrals, and accessible semantic accents.
 */
export const colors = {
  // Primary Brand Tokens (Maroon Red #730000)
  primary: '#730000',
  primaryDark: '#560000',
  primaryLight: '#FDF2F2',
  primaryDeep: '#3F0000',

  // Luxury Architectural Neutral Palette
  cream: '#FAF4F4',
  creamDark: '#F3DCDC',
  creamLight: '#FCF8F8',
  darkCard: '#1A1D20',
  darkCardText: '#FFFFFF',
  sageTint: '#E8F3EE',
  sageTintDark: '#2E614D',

  // Surfaces & Backgrounds
  white: '#FFFFFF',
  pageBg: '#FFFDFB',
  softBg: '#FDF2F2',
  cardBg: '#FFFFFF',
  border: '#F0DADA',
  line: '#EAD1D1',

  // Typography & Text
  ink: '#1A1D20',
  body: '#4A4E54',
  muted: '#868E96',

  // Semantic & Feedback Tokens
  success: '#2B8A3E',
  successBg: '#EBFBEE',
  warning: '#F59F00',
  warningBg: '#FFF9DB',
  error: '#E03131',
  errorBg: '#FFF5F5',
  info: '#1C7ED6',
  infoBg: '#E7F5FF',

  // Overlays & Docks
  overlay: 'rgba(26, 29, 32, 0.45)',
  dockShadow: 'rgba(26, 29, 32, 0.08)',

  // Backward-compatibility aliases
  gold: '#730000',
  goldLight: '#A83232',
  goldSoft: '#E6B8B8',
  beige: '#FFFDFB',
  beigeDeep: '#F0DADA',
  sage: '#2B8A3E',
  sageDeep: '#237032',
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
  colors.gold = theme.primary;
}

export type ColorKey = keyof typeof colors;

