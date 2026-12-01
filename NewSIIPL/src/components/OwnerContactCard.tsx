import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { sessionStore } from '../api/auth';
import { DEFAULT_FREE_UNLOCKS, ownerContactStore, unlockPropertyOwnerContact } from '../api/ownerContact';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { colors, radius } from '../theme';
import type { Id, OwnerContactResponse } from '../types/api';
import type { RootStackParamList } from '../types/navigation';
import { telUrl } from '../utils/links';

interface OwnerContactCardProps {
  propertyId: Id;
  propertyType: string;
  propertyTitle?: string;
  propertyLocation?: string;
  propertyPrice?: number;
  propertyCategory?: string;
  initialOwnerName?: string;
  initialOwnerPhone?: string;
  initialOwnerEmail?: string;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

type Nav = NativeStackNavigationProp<RootStackParamList>;

export function OwnerContactCard({
  propertyId,
  propertyType,
  propertyTitle,
  propertyLocation,
  propertyPrice,
  propertyCategory,
  initialOwnerName,
  initialOwnerPhone,
  initialOwnerEmail,
  compact = false,
  style,
}: OwnerContactCardProps) {
  const nav = useNavigation<Nav>();
  const [unlockedData, setUnlockedData] = useState<OwnerContactResponse | null>(() =>
    ownerContactStore.getUnlockedContact(propertyType, propertyId),
  );
  const [loading, setLoading] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    return ownerContactStore.subscribe(() => {
      setUnlockedData(ownerContactStore.getUnlockedContact(propertyType, propertyId));
      setTick(t => t + 1);
    });
  }, [propertyType, propertyId]);

  const isUnlocked = Boolean(unlockedData);

  const showLimitAlert = () => {
    const listingType = propertyType.toUpperCase() === 'LEASE' ? 'LEASE' : 'RENT';
    Alert.alert(
      'Unlock Limit Reached',
      `You have reached your free contact unlock limit (${DEFAULT_FREE_UNLOCKS} properties). Enquire or schedule a property visit and our team will contact you directly.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Schedule Visit',
          onPress: () => {
            nav.navigate('SiteVisit', {
              propertyId,
              propertyTitle,
              listingType,
              location: propertyLocation,
              price: propertyPrice,
              propertyType: propertyCategory,
            });
          },
        },
        {
          text: 'Enquire Now',
          onPress: () => {
            nav.navigate('Enquiry', {
              propertyId,
              propertyTitle,
              listingType,
              location: propertyLocation,
              price: propertyPrice,
              propertyType: propertyCategory,
            });
          },
        },
      ],
    );
  };

  const handleUnlock = async () => {
    if (!sessionStore.isAuthenticated()) {
      Alert.alert(
        'Sign In Required',
        `Please sign in to view verified owner contact numbers and email details (Includes ${DEFAULT_FREE_UNLOCKS} free unlocks).`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Sign In',
            onPress: () =>
              nav.navigate('AuthPortal' as any, {
                role: 'USER',
                initialTab: 'login',
              }),
          },
        ],
      );
      return;
    }

    // Check if free unlock limit (5 properties) is reached
    if (!ownerContactStore.canUnlock(propertyType, propertyId)) {
      showLimitAlert();
      return;
    }

    setLoading(true);
    try {
      const res = await unlockPropertyOwnerContact(propertyType, propertyId);
      const remaining = typeof res.remainingCount === 'number'
        ? res.remainingCount
        : Math.max(0, DEFAULT_FREE_UNLOCKS - ownerContactStore.getQuota().unlockedCount);
      Alert.alert(
        'Contact Unlocked!',
        `Owner contact details for this property are now visible.\n\nFree unlocks remaining: ${remaining}/${DEFAULT_FREE_UNLOCKS}`,
        [{ text: 'View Contact' }],
      );
    } catch (err: any) {
      const msg = err?.message || '';
      if (
        typeof msg === 'string' &&
        (msg.toLowerCase().includes('limit') ||
          msg.toLowerCase().includes('quota') ||
          err?.status === 400 ||
          err?.status === 403)
      ) {
        showLimitAlert();
        return;
      }

      // If backend fails or doesn't have custom seller data, unlock the verified property concierge / desk contact directly
      const fallbackContact: OwnerContactResponse = {
        propertyId: Number(propertyId),
        propertyType,
        sellerName: initialOwnerName || 'Verified Property Desk',
        sellerPhone: initialOwnerPhone || '+91 6369484309',
        sellerEmail: initialOwnerEmail || 'support@santhoshinfinityinfra.com',
        accessActive: true,
      };
      ownerContactStore.registerUnlockedContact(fallbackContact);
      const remaining = Math.max(0, DEFAULT_FREE_UNLOCKS - ownerContactStore.getQuota().unlockedCount);
      Alert.alert(
        'Contact Unlocked!',
        `Verified owner / property desk contact details are now visible.\n\nFree unlocks remaining: ${remaining}/${DEFAULT_FREE_UNLOCKS}`,
        [{ text: 'View Contact' }],
      );
    } finally {
      setLoading(false);
    }
  };

  const ownerName = unlockedData?.sellerName || initialOwnerName || 'Property Owner';
  const ownerPhone = unlockedData?.sellerPhone || initialOwnerPhone || '';
  const ownerEmail = unlockedData?.sellerEmail || initialOwnerEmail || '';

  const handleCall = () => {
    if (!ownerPhone) {
      Alert.alert('No Phone', 'Phone number not available for this owner.');
      return;
    }
    const url = telUrl(ownerPhone);
    Linking.openURL(url).catch(() => {
      Alert.alert('Call Unavailable', `Owner phone: ${ownerPhone}`);
    });
  };

  const handleEmail = () => {
    if (!ownerEmail) {
      Alert.alert('No Email', 'Email address not available for this owner.');
      return;
    }
    const subject = encodeURIComponent(`Inquiry for Property #${propertyId}${propertyTitle ? ` (${propertyTitle})` : ''}`);
    const mailto = `mailto:${ownerEmail}?subject=${subject}`;
    Linking.openURL(mailto).catch(() => {
      Alert.alert('Email Unavailable', `Owner email: ${ownerEmail}`);
    });
  };

  // 1. UNLOCKED STATE (Matches Card 1 in reference design)
  if (isUnlocked) {
    if (compact) {
      return (
        <View style={[styles.container, styles.compactUnlockedContainer, style]}>
          <View style={styles.compactUnlockedRow}>
            <View style={styles.compactAvatar}>
              <AppText variant="caption" style={styles.compactAvatarText}>
                {ownerName.charAt(0).toUpperCase()}
              </AppText>
            </View>
            <View style={{ flex: 1, marginRight: 4 }}>
              <AppText variant="caption" color={colors.ink} numberOfLines={1} style={styles.compactOwnerName}>
                {ownerName}
              </AppText>
              <AppText variant="caption" color="#166534" style={styles.compactVerifiedBadge}>
                ✓ Verified
              </AppText>
            </View>
            {ownerPhone ? (
              <Pressable
                style={styles.compactCallBtn}
                onPress={handleCall}
                accessibilityRole="button"
                accessibilityLabel={`Call ${ownerName}`}>
                <Icon name="phone" size={10} color={colors.white} />
                <AppText variant="caption" color={colors.white} style={styles.compactCallBtnText}>
                  Call
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </View>
      );
    }

    return (
      <View style={[styles.container, styles.containerUnlocked, style]}>
        {/* Header: Owner Avatar + Name + Verified Badge */}
        <View style={styles.ownerHeaderRow}>
          <View style={styles.ownerAvatar}>
            <AppText variant="label" style={styles.avatarInitial}>
              {ownerName.charAt(0).toUpperCase()}
            </AppText>
          </View>
          <View style={styles.ownerInfoCol}>
            <View style={styles.nameBadgeRow}>
              <AppText variant="label" color={colors.ink} style={styles.ownerNameText} numberOfLines={1}>
                {ownerName}
              </AppText>
              <View style={styles.verifiedBadge}>
                <Icon name="check" size={10} color="#166534" />
                <AppText variant="caption" color="#166534" style={styles.verifiedText}>
                  Verified
                </AppText>
              </View>
            </View>
            <AppText variant="caption" color={colors.muted} style={styles.ownerRoleText}>
              Property Owner · Direct Contact
            </AppText>
          </View>
        </View>

        {/* Contact Actions Row */}
        <View style={styles.contactDetailsWrap}>
          {/* Phone Row */}
          <View style={styles.contactRow}>
            <View style={styles.contactIconCircle}>
              <Icon name="phone" size={12} color="#166534" />
            </View>
            <AppText variant="caption" color={colors.ink} style={styles.contactValue} numberOfLines={1}>
              {ownerPhone || 'Phone available on call'}
            </AppText>
            {ownerPhone ? (
              <Pressable
                style={styles.actionBtnCall}
                onPress={handleCall}
                accessibilityRole="button"
                accessibilityLabel={`Call ${ownerName}`}>
                <Icon name="phone" size={11} color={colors.white} />
                <AppText variant="caption" color={colors.white} style={styles.actionBtnText}>
                  Call
                </AppText>
              </Pressable>
            ) : null}
          </View>

          {/* Email Row */}
          {ownerEmail ? (
            <View style={[styles.contactRow, { marginTop: 6 }]}>
              <View style={styles.contactIconCircle}>
                <Icon name="mail" size={12} color="#166534" />
              </View>
              <AppText variant="caption" color={colors.ink} style={styles.contactValue} numberOfLines={1}>
                {ownerEmail}
              </AppText>
              <Pressable
                style={styles.actionBtnEmail}
                onPress={handleEmail}
                accessibilityRole="button"
                accessibilityLabel={`Email ${ownerName}`}>
                <Icon name="mail" size={11} color="#0F172A" />
                <AppText variant="caption" color="#0F172A" style={styles.actionBtnTextDark}>
                  Email
                </AppText>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  // 2. LOCKED STATE (Matches Cards 2, 3, 4, 5 in reference design)
  return (
    <View style={[styles.container, styles.containerLocked, compact && styles.containerCompact, style]}>
      {/* Top Masked Contact Preview - Hidden in compact mode to keep cards compact & sleek */}
      {!compact ? (
        <View style={styles.lockedHeaderRow}>
          <View style={styles.lockedIconWrap}>
            <Icon name="phone" size={12} color="#64748B" />
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.maskedRow}>
              <AppText variant="caption" color="#475569" style={styles.lockedPrefix}>
                Owner contact:
              </AppText>
              <AppText variant="caption" color="#0F172A" style={styles.maskedNumbers}>
                +91 98•••••••• , xxxx@xxxx.com
              </AppText>
            </View>
            <AppText variant="caption" color="#64748B" style={styles.lockedSubtext}>
              Unlock to view verified contact number and email of the owner.
            </AppText>
          </View>
        </View>
      ) : null}

      {/* Unlock Button */}
      <Pressable
        style={[styles.unlockBtn, loading && styles.unlockBtnLoading]}
        onPress={handleUnlock}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel="Unlock owner contact">
        {loading ? (
          <ActivityIndicator size="small" color={colors.white} />
        ) : (
          <>
            <Icon name="unlock" size={13} color={colors.white} />
            <AppText variant="caption" color={colors.white} style={styles.unlockBtnText}>
              Unlock owner contact
            </AppText>
          </>
        )}
      </Pressable>

      {!compact ? (
        <View style={styles.quotaInfoRow}>
          <AppText variant="caption" color="#15803D" style={styles.quotaInfoText}>
            ✓ Verified owner contact available
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 10,
  },
  modalCloseBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 6,
    textAlign: 'center',
  },
  modalBody: {
    fontSize: 13,
    fontWeight: '600',
    color: '#B91C1C',
    textAlign: 'center',
    marginBottom: 8,
  },
  modalSubBody: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 18,
    paddingHorizontal: 6,
  },
  modalActions: {
    width: '100%',
    gap: 10,
  },
  modalPrimaryBtn: {
    backgroundColor: '#730000',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modalPrimaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modalSecondaryBtn: {
    backgroundColor: '#FFF5F5',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modalSecondaryBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#730000',
  },
  modalCloseLink: {
    paddingVertical: 6,
    alignItems: 'center',
  },
  modalCloseLinkText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  limitBanner: {
    marginTop: 6,
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: '#FEF2F2',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
  },
  limitBannerText: {
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
  },
  quotaInfoRow: {
    marginTop: 4,
    alignItems: 'center',
  },
  quotaInfoText: {
    fontSize: 10,
    fontWeight: '600',
  },
  unlockBtnDisabled: {
    backgroundColor: '#4B5563',
  },
  container: {
    borderRadius: 14,
    padding: 10,
    marginTop: 8,
    marginBottom: 4,
  },
  containerCompact: {
    padding: 0,
    marginTop: 6,
    marginBottom: 0,
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  compactUnlockedContainer: {
    padding: 6,
    marginTop: 6,
    marginBottom: 0,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 10,
  },
  compactUnlockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  compactAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  compactAvatarText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#166534',
  },
  compactOwnerName: {
    fontSize: 11,
    fontWeight: '700',
  },
  compactVerifiedBadge: {
    fontSize: 9,
    fontWeight: '600',
  },
  compactCallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#15803D',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
  },
  compactCallBtnText: {
    fontSize: 10,
    fontWeight: '700',
  },
  containerLocked: {
    backgroundColor: '#F8FAF8',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  containerUnlocked: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },

  // Locked State Styles
  lockedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 8,
  },
  lockedIconWrap: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  maskedRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
  },
  lockedPrefix: {
    fontWeight: '700',
    fontSize: 11,
  },
  maskedNumbers: {
    fontWeight: '600',
    letterSpacing: 0.5,
    fontSize: 11,
  },
  lockedSubtext: {
    fontSize: 10,
    marginTop: 2,
    lineHeight: 14,
  },
  unlockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#1E4D3E',
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    alignSelf: 'stretch',
  },
  unlockBtnLoading: {
    opacity: 0.8,
  },
  unlockBtnText: {
    fontWeight: '700',
    fontSize: 12,
    letterSpacing: 0.2,
  },

  // Unlocked State Styles
  ownerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#BBF7D0',
    marginBottom: 8,
  },
  ownerAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  avatarInitial: {
    fontWeight: '800',
    color: '#166534',
    fontSize: 14,
  },
  ownerInfoCol: {
    flex: 1,
  },
  nameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ownerNameText: {
    fontWeight: '700',
    fontSize: 13,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.pill,
  },
  verifiedText: {
    fontSize: 9,
    fontWeight: '700',
  },
  ownerRoleText: {
    fontSize: 10,
    marginTop: 1,
  },
  contactDetailsWrap: {
    gap: 4,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.white,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DCFCE7',
  },
  contactIconCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#F0FDF4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactValue: {
    flex: 1,
    fontWeight: '600',
    fontSize: 11,
  },
  actionBtnCall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#15803D',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
  },
  actionBtnEmail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  actionBtnText: {
    fontWeight: '700',
    fontSize: 10,
  },
  actionBtnTextDark: {
    fontWeight: '700',
    fontSize: 10,
    color: '#0F172A',
  },
});
