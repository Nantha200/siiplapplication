import React from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';

const LOGO_ASSET = require('../assets/logo.png');

interface Props {
  size?: number;
  inverse?: boolean;
  markOnly?: boolean;
  style?: ViewStyle;
}

export function InfoNestBrand({
  size = 38,
  inverse = false,
  markOnly = false,
  style,
}: Props) {
  // src/assets/logo.png is 926x513 (~1.805:1) with transparent outer background.
  const frameHeight = size * 1.15;
  const frameWidth = markOnly ? size * 1.45 : frameHeight * 1.805;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="InfoNest"
      style={[
        styles.wrapper,
        inverse && styles.inversePill,
        style,
      ]}>
      <View
        style={[
          styles.clipBox,
          {
            width: frameWidth,
            height: frameHeight,
          },
        ]}>
        <Image
          source={LOGO_ASSET}
          style={{
            width: frameWidth,
            height: frameHeight,
          }}
          resizeMode="contain"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inversePill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 7,
    shadowColor: '#0A192F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 6,
  },
  clipBox: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markOnlyCrop: {
    alignItems: 'flex-start',
  },
});
