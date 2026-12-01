import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, MIN_TOUCH, spacing } from '../theme';
import { AppText } from './AppText';
import { Icon } from './Icon';

interface Props {
  title: string;
  subtitle?: string;
  onPress: () => void;
  /** Shown as a small badge, e.g. "Stage 3". */
  badge?: string;
}

export function ListRow({ title, subtitle, onPress, badge }: Props) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.text}>
        <AppText variant="bodyStrong">{title}</AppText>
        {subtitle ? (
          <AppText variant="caption" color={colors.muted}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {badge ? (
        <AppText variant="caption" color={colors.gold} style={styles.badge}>
          {badge}
        </AppText>
      ) : null}
      <Icon name="chevronRight" size={20} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: MIN_TOUCH + 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  pressed: { backgroundColor: colors.beige },
  text: { flex: 1, paddingRight: spacing.md },
  badge: { marginRight: spacing.sm },
});
