import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { logoutUser, sessionStore } from '../api/auth';
import { toApiError } from '../api/errors';
import { AppText, Button, Card, Icon, Screen } from '../components';
import { colors, radius, shadow, spacing } from '../theme';
import type { RootStackParamList } from '../types/navigation';
import { openUrl, telUrl, whatsappUrl } from '../utils/links';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export function OwnerDashboardScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const [session, setSession] = useState(sessionStore.getSession());
  const [refreshing, setRefreshing] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);

  useEffect(() => {
    return sessionStore.subscribe(setSession);
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    setTimeout(() => {
      setSession(sessionStore.getSession());
      setRefreshing(false);
    }, 600);
  };

  const handleLogout = async () => {
    setShowProfileModal(false);
    try {
      await logoutUser();
    } catch (error) {
      Alert.alert('Server sign out failed', toApiError(error).message);
    } finally {
      nav.reset({
        index: 0,
        routes: [{ name: 'AuthPortal', params: { role: 'OWNER', initialTab: 'login' } }],
      });
    }
  };

  const handleCallSupport = () => {
    openUrl(telUrl('+918660743112'));
  };

  const handleWhatsAppSupport = () => {
    openUrl(
      whatsappUrl(
        '+918660743112',
        'Hello Santhosh Infinity Infra, I am a property owner and need assistance with my listing.'
      )
    );
  };

  return (
    <Screen
      keyboardAware={false}
      scroll={true}
      padded={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handleRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }>
      {/* 1. Header Bar with Brand, Owner Portal Badge & Profile Action */}
      <View
        style={[
          styles.headerContainer,
          { paddingTop: Math.max(insets.top + spacing.xs, spacing.md) },
        ]}>
        <View style={styles.headerTopRow}>
          <View>
            <View style={styles.badgeRow}>
              <View style={styles.ownerBadgeDot} />
              <AppText variant="caption" color={colors.primary} style={styles.ownerBadgeText}>
                OWNER DASHBOARD
              </AppText>
            </View>
            <AppText variant="h1" color={colors.ink} style={styles.greetingTitle}>
              {session?.user?.name || 'Property Owner'}
            </AppText>
            <AppText variant="caption" color={colors.muted} style={styles.greetingSub}>
              {session?.user?.email || 'Manage your listings and property portfolio'}
            </AppText>
          </View>

          <Pressable
            style={styles.profileBtn}
            onPress={() => setShowProfileModal(true)}
            accessibilityRole="button"
            accessibilityLabel="Owner profile menu">
            <View style={styles.profileAvatar}>
              <Icon name="user" size={18} color={colors.white} />
            </View>
          </Pressable>
        </View>

        {/* Verification Status Pill */}
        <View style={styles.statusPillRow}>
          <View style={styles.statusPill}>
            <Icon name="check" size={14} color={colors.success} />
            <AppText variant="caption" color="#166534" style={styles.statusPillText}>
              {session?.user?.isOwnerVerified !== false ? 'Verified Property Owner' : 'Verification In Review'}
            </AppText>
          </View>
          <Pressable
            style={styles.browseCustomerLink}
            onPress={() => nav.navigate('RentListings')}
            accessibilityRole="button">
            <AppText variant="caption" color={colors.primary} style={styles.browseCustomerText}>
              Market View →
            </AppText>
          </Pressable>
        </View>
      </View>

      <View style={styles.bodyContent}>
        {/* 2. Key Portfolio Metrics */}
        <View style={styles.statsGrid}>
          <Pressable
            style={[styles.statCard, { borderLeftColor: colors.primary }]}
            onPress={() => nav.navigate('OwnerListings')}>
            <View style={styles.statIconWrap}>
              <Icon name="building" size={20} color={colors.primary} />
            </View>
            <AppText variant="h2" color={colors.ink} style={styles.statNumber}>
              Active
            </AppText>
            <AppText variant="caption" color={colors.muted} style={styles.statLabel}>
              My Listings
            </AppText>
          </Pressable>

          <Pressable
            style={[styles.statCard, { borderLeftColor: '#059669' }]}
            onPress={() => nav.navigate('RentalSubmit')}>
            <View style={[styles.statIconWrap, { backgroundColor: '#ECFDF5' }]}>
              <Icon name="plusCircle" size={20} color="#059669" />
            </View>
            <AppText variant="h2" color={colors.ink} style={styles.statNumber}>
              Post
            </AppText>
            <AppText variant="caption" color={colors.muted} style={styles.statLabel}>
              Rent / Lease
            </AppText>
          </Pressable>

          <Pressable
            style={[styles.statCard, { borderLeftColor: '#7C3AED' }]}
            onPress={() => nav.navigate('SellProperty')}>
            <View style={[styles.statIconWrap, { backgroundColor: '#F5F3FF' }]}>
              <Icon name="key" size={20} color="#7C3AED" />
            </View>
            <AppText variant="h2" color={colors.ink} style={styles.statNumber}>
              Sell
            </AppText>
            <AppText variant="caption" color={colors.muted} style={styles.statLabel}>
              Direct Sale
            </AppText>
          </Pressable>
        </View>

        {/* 3. Primary Owner Actions */}
        <AppText variant="label" color={colors.ink} style={styles.sectionHeader}>
          Property Actions
        </AppText>

        {/* Action 1: Rent / Lease Out */}
        <Card
          style={styles.actionCard}
          onPress={() => nav.navigate('RentalSubmit')}>
          <View style={styles.cardHeaderRow}>
            <View style={[styles.actionIconCircle, { backgroundColor: '#EFF6FF' }]}>
              <Icon name="key" size={24} color="#1D4ED8" />
            </View>
            <View style={styles.actionBadge}>
              <AppText variant="caption" color={colors.white} style={styles.actionBadgeText}>
                RENT & LEASE
              </AppText>
            </View>
          </View>
          <AppText variant="h2" color={colors.ink} style={styles.actionTitle}>
            List Property for Rent or Lease
          </AppText>
          <AppText variant="body" color={colors.body} style={styles.actionDesc}>
            Submit your residential apartment, independent house, or villa. Get matched with pre-screened tenants and certified lease agreements.
          </AppText>
          <Button
            label="Post Rental Property →"
            variant="primary"
            style={styles.cardButton}
            onPress={() => nav.navigate('RentalSubmit')}
          />
        </Card>

        {/* Action 2: Sell Property */}
        <Card
          style={styles.actionCard}
          onPress={() => nav.navigate('SellProperty')}>
          <View style={styles.cardHeaderRow}>
            <View style={[styles.actionIconCircle, { backgroundColor: '#F0FDF4' }]}>
              <Icon name="building" size={24} color="#15803D" />
            </View>
            <View style={[styles.actionBadge, { backgroundColor: '#15803D' }]}>
              <AppText variant="caption" color={colors.white} style={styles.actionBadgeText}>
                OUTRIGHT SALE
              </AppText>
            </View>
          </View>
          <AppText variant="h2" color={colors.ink} style={styles.actionTitle}>
            Sell Your Land Parcel or House
          </AppText>
          <AppText variant="body" color={colors.body} style={styles.actionDesc}>
            Put your vacant plot, layout land, or completed villa directly in front of vetted property investors across Bengaluru and Coimbatore.
          </AppText>
          <Button
            label="Post Property for Sale →"
            variant="secondary"
            style={styles.cardButton}
            onPress={() => nav.navigate('SellProperty')}
          />
        </Card>

        {/* Action 3: My Listed Properties */}
        <Card
          style={styles.listingsBannerCard}
          onPress={() => nav.navigate('OwnerListings')}>
          <View style={styles.listingsBannerRow}>
            <View style={styles.listingsIconCircle}>
              <Icon name="fileText" size={22} color={colors.primary} />
            </View>
            <View style={styles.listingsBannerTextCol}>
              <AppText variant="label" color={colors.ink}>
                My Listed Properties
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                Track submission statuses, deed verifications, and approvals.
              </AppText>
            </View>
            <Icon name="chevronRight" size={18} color={colors.muted} />
          </View>
        </Card>

        {/* 5. Dedicated Owner Support Desk */}
        <Card style={styles.supportCard}>
          <View style={styles.supportHeader}>
            <View style={styles.supportIconCircle}>
              <Icon name="headphones" size={20} color={colors.white} />
            </View>
            <View style={styles.supportHeaderText}>
              <AppText variant="label" color={colors.ink}>
                SIIPL Owner Relationship Desk
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                Dedicated property manager for valuation & tenant coordination
              </AppText>
            </View>
          </View>

          <View style={styles.supportButtonsRow}>
            <Pressable
              style={styles.supportDirectBtn}
              onPress={handleCallSupport}
              accessibilityRole="button">
              <Icon name="phone" size={16} color={colors.primary} />
              <AppText variant="caption" color={colors.primary} style={styles.supportBtnLabel}>
                +91 86607 43112
              </AppText>
            </Pressable>

            <Pressable
              style={[styles.supportDirectBtn, styles.supportWhatsAppBtn]}
              onPress={handleWhatsAppSupport}
              accessibilityRole="button">
              <Icon name="whatsapp" size={16} color="#059669" />
              <AppText variant="caption" color="#059669" style={styles.supportBtnLabel}>
                WhatsApp Desk
              </AppText>
            </Pressable>
          </View>
        </Card>
      </View>

      {/* Profile & Account Modal */}
      <Modal
        visible={showProfileModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowProfileModal(false)}>
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowProfileModal(false)}>
          <Pressable style={styles.modalCard} onPress={e => e.stopPropagation()}>
            <View style={styles.modalTopRow}>
              <View style={styles.modalAvatar}>
                <Icon name="user" size={24} color={colors.white} />
              </View>
              <View style={styles.modalUserCol}>
                <AppText variant="h2" color={colors.ink}>
                  {session?.user?.name || 'Property Owner'}
                </AppText>
                <AppText variant="caption" color={colors.muted}>
                  {session?.user?.email}
                </AppText>
                <View style={styles.modalRoleBadge}>
                  <AppText variant="caption" color={colors.primary} style={styles.modalRoleText}>
                    ROLE: {session?.user?.role || 'OWNER'}
                  </AppText>
                </View>
              </View>
            </View>

            <View style={styles.modalDivider} />

            <Pressable
              style={styles.modalActionItem}
              onPress={() => {
                setShowProfileModal(false);
                nav.navigate('OwnerListings');
              }}>
              <Icon name="fileText" size={18} color={colors.ink} />
              <AppText variant="body" color={colors.ink} style={styles.modalActionText}>
                My Listed Properties
              </AppText>
            </Pressable>

            <Pressable
              style={styles.modalActionItem}
              onPress={() => {
                setShowProfileModal(false);
                nav.navigate('RentListings');
              }}>
              <Icon name="home" size={18} color={colors.ink} />
              <AppText variant="body" color={colors.ink} style={styles.modalActionText}>
                Switch to Customer Market View
              </AppText>
            </Pressable>

            {session?.user?.role === 'ADMIN' ? (
              <Pressable
                style={styles.modalActionItem}
                onPress={() => {
                  setShowProfileModal(false);
                  nav.navigate('AdminDashboard');
                }}>
                <Icon name="grid" size={18} color={colors.ink} />
                <AppText variant="body" color={colors.ink} style={styles.modalActionText}>
                  Admin Console
                </AppText>
              </Pressable>
            ) : null}

            <View style={styles.modalDivider} />

            <Button
              label="Log Out of Owner Account"
              variant="outline"
              style={styles.logoutBtn}
              onPress={handleLogout}
            />
          </Pressable>
        </Pressable>
      </Modal>

      <View style={{ height: Math.max(insets.bottom, 12) + 90 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerContainer: {
    backgroundColor: colors.white,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  ownerBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  ownerBadgeText: {
    fontWeight: '800',
    letterSpacing: 0.8,
    fontSize: 10,
  },
  greetingTitle: {
    fontWeight: '800',
    fontSize: 22,
    lineHeight: 26,
    marginBottom: 2,
  },
  greetingSub: {
    fontSize: 12,
  },
  profileBtn: {
    padding: 4,
  },
  profileAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  statusPillRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  statusPillText: {
    fontWeight: '700',
    fontSize: 11,
  },
  browseCustomerLink: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  browseCustomerText: {
    fontWeight: '700',
    fontSize: 12,
  },
  bodyContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    ...shadow.card,
  },
  statIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  statNumber: {
    fontSize: 16,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 10,
  },
  sectionHeader: {
    fontWeight: '800',
    fontSize: 14,
    letterSpacing: 0.5,
    marginBottom: spacing.md,
  },
  actionCard: {
    padding: spacing.lg,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
    ...shadow.card,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  actionIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBadge: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  actionBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  actionTitle: {
    fontWeight: '800',
    marginBottom: 4,
  },
  actionDesc: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: spacing.md,
  },
  cardButton: {
    marginTop: spacing.xs,
  },
  listingsBannerCard: {
    padding: spacing.md,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.xl,
    ...shadow.card,
  },
  listingsBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  listingsIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listingsBannerTextCol: {
    flex: 1,
  },
  toolsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  toolChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.white,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  toolChipText: {
    fontWeight: '700',
    fontSize: 11,
  },
  supportCard: {
    padding: spacing.lg,
    backgroundColor: '#0F2038',
    borderRadius: radius.xl,
    marginBottom: spacing.xl,
    ...shadow.card,
  },
  supportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  supportIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportHeaderText: {
    flex: 1,
  },
  supportButtonsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  supportDirectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.white,
    paddingVertical: 10,
    borderRadius: radius.md,
  },
  supportWhatsAppBtn: {
    backgroundColor: '#ECFDF5',
  },
  supportBtnLabel: {
    fontWeight: '700',
    fontSize: 11,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    width: '100%',
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing.xl,
    ...shadow.card,
  },
  modalTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  modalAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalUserCol: {
    flex: 1,
  },
  modalRoleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  modalRoleText: {
    fontWeight: '800',
    fontSize: 9,
  },
  modalDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  modalActionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  modalActionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  logoutBtn: {
    marginTop: spacing.sm,
  },
});
