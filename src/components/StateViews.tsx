import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ApiError } from '../api/errors';
import { colors, spacing } from '../theme';
import { AppText } from './AppText';
import { Button } from './Button';
import { Icon, IconName } from './Icon';

export function LoadingView({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.center} accessibilityLiveRegion="polite" accessible accessibilityLabel={label}>
      <ActivityIndicator size="large" color={colors.primary} />
      <AppText variant="caption" color={colors.muted} style={styles.gap}>
        {label}
      </AppText>
    </View>
  );
}

export function ErrorView({ error, onRetry }: { error: ApiError | Error | string; onRetry?: () => void }) {
  const message = typeof error === 'string' ? error : error.message;
  const offline = error instanceof ApiError && error.kind === 'network';
  return (
    <View style={styles.center} accessibilityLiveRegion="polite">
      <Icon name="alert" size={40} color={colors.error} />
      <AppText variant="h3" align="center" style={styles.gap}>
        {offline ? 'You appear to be offline' : 'Something went wrong'}
      </AppText>
      <AppText color={colors.body} align="center" style={styles.gap}>
        {message}
      </AppText>
      {onRetry ? (
        <View style={styles.action}>
          <Button label="Try again" onPress={onRetry} fullWidth={false} />
        </View>
      ) : null}
    </View>
  );
}

export function EmptyView({
  title,
  message,
  icon = 'inbox',
}: {
  title: string;
  message?: string;
  icon?: IconName;
}) {
  return (
    <View style={styles.center}>
      <Icon name={icon} size={40} color={colors.muted} />
      <AppText variant="h3" align="center" style={styles.gap}>
        {title}
      </AppText>
      {message ? (
        <AppText color={colors.body} align="center" style={styles.gap}>
          {message}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', padding: spacing.xxl },
  gap: { marginTop: spacing.md },
  action: { marginTop: spacing.xl },
});
