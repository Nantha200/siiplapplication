import React from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { colors, radius, shadow, spacing } from '../theme';
import type { RootStackParamList } from '../types/navigation';
import { telUrl } from '../utils/links';

interface FloatingContactDockProps {
  /** Optional override for phone number */
  phone?: string;
  /** Optional override for whatsapp number */
  whatsappPhone?: string;
  showSiteVisit?: boolean;
}

export function FloatingContactDock({
  phone = '+918660743112',
  whatsappPhone = '918660743112',
  showSiteVisit = true,
}: FloatingContactDockProps) {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const handleCall = () => {
    Linking.openURL(telUrl(phone)).catch(() => {});
  };

  const handleWhatsApp = () => {
    const cleanNum = whatsappPhone.replace(/[^0-9]/g, '');
    const url = `https://wa.me/${cleanNum}?text=${encodeURIComponent(
      'Hello Santhosh Infinity Infra, I would like to inquire about your construction and property services.',
    )}`;
    Linking.openURL(url).catch(() => {});
  };

  return (
    <View style={[styles.container, { bottom: insets.bottom + spacing.md }]} pointerEvents="box-none">
      <View style={styles.dock}>
        <Pressable
          style={styles.actionBtn}
          onPress={handleCall}
          accessibilityRole="button"
          accessibilityLabel="Call Us Directly">
          <View style={[styles.iconWrap, { backgroundColor: colors.primary }]}>
            <Icon name="phone" size={16} color={colors.white} />
          </View>
          <AppText variant="caption" color={colors.primary} style={styles.label}>
            Call Us
          </AppText>
        </Pressable>

        <View style={styles.divider} />

        <Pressable
          style={styles.actionBtn}
          onPress={handleWhatsApp}
          accessibilityRole="button"
          accessibilityLabel="Chat on WhatsApp">
          <View style={[styles.iconWrap, styles.waIconWrap]}>
            <Icon name="whatsapp" size={16} color={colors.white} />
          </View>
          <AppText variant="caption" color={colors.primary} style={styles.label}>
            WhatsApp
          </AppText>
        </Pressable>

        {showSiteVisit ? (
          <>
            <View style={styles.divider} />
            <Pressable
              style={styles.actionBtn}
              onPress={() => nav.navigate('SiteVisit')}
              accessibilityRole="button"
              accessibilityLabel="Book a Free Site Visit">
              <View style={[styles.iconWrap, { backgroundColor: colors.gold }]}>
                <Icon name="calendar" size={16} color={colors.white} />
              </View>
              <AppText variant="caption" color={colors.primary} style={styles.label}>
                Site Visit
              </AppText>
            </Pressable>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    alignItems: 'center',
    zIndex: 999,
  },
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadow.card,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  iconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.xs,
  },
  waIconWrap: {
    backgroundColor: '#25D366',
  },
  label: {
    fontWeight: '600',
  },
  divider: {
    width: 1,
    height: 18,
    backgroundColor: colors.line,
    marginHorizontal: spacing.xs,
  },
});
