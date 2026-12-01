import { Platform } from 'react-native';
import { colors } from '../theme';

/**
 * Modern shared header used by tab and stack navigators.
 * Clean white background with crisp dark slate title and subtle bottom border.
 */
export const headerOptions = {
  headerStyle: {
    backgroundColor: colors.white,
  },
  headerTintColor: colors.ink,
  headerTitleStyle: {
    fontWeight: '700' as const,
    color: colors.ink,
    fontSize: Platform.select({ ios: 17, default: 18 }),
  },
  headerShadowVisible: false,
};

