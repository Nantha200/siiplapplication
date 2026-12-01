import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { networkManager, NetworkStatus } from '../utils/network';
import { colors, radius, spacing } from '../theme';

interface NetworkBannerProps {
  isStaleData?: boolean;
  staleMessage?: string;
}

export function NetworkBanner({ isStaleData, staleMessage }: NetworkBannerProps) {
  const [status, setStatus] = useState<NetworkStatus>(networkManager.getStatus());
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    return networkManager.subscribe(setStatus);
  }, []);

  if (status === 'ONLINE' && !isStaleData) {
    return null;
  }

  const isOffline = status === 'OFFLINE' || status === 'SERVER_UNREACHABLE';
  const isReconnecting = status === 'RECONNECTING' || retrying;

  const handleRetry = async () => {
    try {
      setRetrying(true);
      networkManager.setReconnecting();
      await networkManager.checkConnectivity();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <View style={[styles.banner, isOffline ? styles.offlineBanner : styles.staleBanner]}>
      {isReconnecting ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : (
        <Icon
          name="alert"
          size={14}
          color={isOffline ? colors.error : colors.primary}
        />
      )}
      <AppText
        variant="caption"
        color={isOffline ? colors.error : colors.ink}
        style={styles.text}>
        {isReconnecting
          ? 'Reconnecting to network and fetching latest data...'
          : isOffline
          ? 'No Internet Connection — Showing offline cached properties'
          : staleMessage || 'Showing offline cached data (may not reflect recent updates)'}
      </AppText>
      {isOffline && !isReconnecting && (
        <Pressable
          style={styles.retryBtn}
          onPress={handleRetry}
          accessibilityRole="button"
          accessibilityLabel="Retry network connection">
          <Icon name="refresh" size={11} color={colors.error} />
          <AppText variant="caption" color={colors.error} style={styles.retryBtnText}>
            Retry
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
  },
  offlineBanner: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  staleBanner: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  text: {
    fontSize: 11,
    fontWeight: '600',
    flex: 1,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  retryBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
