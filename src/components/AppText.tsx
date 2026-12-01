import React from 'react';
import { Text, TextProps, TextStyle, useWindowDimensions } from 'react-native';
import { colors, getResponsiveTypography, type TypographyVariant } from '../theme';

interface Props extends TextProps {
  variant?: TypographyVariant;
  color?: string;
  align?: TextStyle['textAlign'];
}

/** Single text primitive so every screen shares responsive typography, font family, and colour tokens. */
export function AppText({
  variant = 'body',
  color = colors.ink,
  align,
  style,
  maxFontSizeMultiplier = 1.35,
  ...rest
}: Props) {
  const { width } = useWindowDimensions();
  const baseStyle = getResponsiveTypography(variant, width);

  return (
    <Text
      {...rest}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[baseStyle, { color }, align ? { textAlign: align } : null, style]}
    />
  );
}
