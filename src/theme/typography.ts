import { Platform, TextStyle } from 'react-native';

/**
 * System fonts for now. The website uses Space Grotesk / Poppins / Inter /
 * Cinzel from Google Fonts; bundling those TTFs is scheduled for Stage 6 so
 * that the app never depends on a runtime font download.
 */
const family = Platform.select({ ios: 'System', default: 'sans-serif' }) as string;
const familyMedium = Platform.select({ ios: 'System', default: 'sans-serif-medium' }) as string;

export const fontFamily = { regular: family, medium: familyMedium, bold: family };

export type TypographyVariant =
  | 'display'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'subheading'
  | 'description'
  | 'body'
  | 'bodyStrong'
  | 'caption'
  | 'label'
  | 'button';

export const typography: Record<TypographyVariant, TextStyle> = {
  display: { fontFamily: fontFamily.bold, fontSize: 32, lineHeight: 40, fontWeight: '800' },
  h1: { fontFamily: fontFamily.bold, fontSize: 26, lineHeight: 34, fontWeight: '800' },
  h2: { fontFamily: fontFamily.bold, fontSize: 21, lineHeight: 28, fontWeight: '700' },
  h3: { fontFamily: fontFamily.bold, fontSize: 17, lineHeight: 24, fontWeight: '700' },
  subheading: { fontFamily: fontFamily.medium, fontSize: 16, lineHeight: 23, fontWeight: '600' },
  description: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, fontWeight: '400' },
  body: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 22, fontWeight: '400' },
  bodyStrong: { fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 22, fontWeight: '600' },
  caption: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 17, fontWeight: '400' },
  label: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  button: { fontFamily: fontFamily.bold, fontSize: 16, lineHeight: 22, fontWeight: '700' },
};

export function getResponsiveFontScale(screenWidth: number): number {
  if (screenWidth < 360) return 0.94;
  if (screenWidth >= 768) return 1.1;
  if (screenWidth >= 600) return 1.05;
  return 1;
}

export function responsiveFontSize(size: number, screenWidth: number): number {
  return Math.round(size * getResponsiveFontScale(screenWidth));
}

export function getResponsiveTypography(variant: TypographyVariant, screenWidth: number): TextStyle {
  const base = typography[variant];
  const scale = getResponsiveFontScale(screenWidth);
  if (scale === 1) return base;
  return {
    ...base,
    fontSize: base.fontSize ? Math.round(base.fontSize * scale) : undefined,
    lineHeight: base.lineHeight ? Math.round(base.lineHeight * scale) : undefined,
  };
}
