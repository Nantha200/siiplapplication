import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, spacing } from '../theme';
import { AppText } from './AppText';

export function SectionHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.wrap} accessibilityRole="header">
      <AppText variant="h2" color={colors.primary}>
        {title}
      </AppText>
      {subtitle ? (
        <AppText color={colors.body} style={styles.sub}>
          {subtitle}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: spacing.lg },
  sub: { marginTop: spacing.xs },
});
