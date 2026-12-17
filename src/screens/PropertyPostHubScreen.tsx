import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Button, Card, Icon, Screen } from '../components';
import { sessionStore } from '../api/auth';
import { colors, radius, shadow, spacing } from '../theme';
import type { RootStackParamList } from '../types/navigation';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export function PropertyPostHubScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const [session, setSession] = useState(sessionStore.getSession());

  useEffect(() => {
    return sessionStore.subscribe(setSession);
  }, []);

  const handleNavigateSubmit = (target: 'RentalSubmit' | 'SellProperty') => {
    // Customers may submit sale listings; rent and lease listings remain owner-only.
    if (
      !sessionStore.isAuthenticated() ||
      (target === 'RentalSubmit' && !sessionStore.isOwnerAuthenticated())
    ) {
      nav.navigate('OwnerLogin', { returnScreen: target });
      return;
    }
    nav.navigate(target);
  };

  return (
    <View style={styles.screenRoot}>
      {/* Branded Navy Hero Header with Subtle Home Backdrop */}
      <View style={[styles.heroHeader, { paddingTop: Math.max(insets.top + spacing.xs, 20) }]}>
        <Image
          source={require('../assets/onboard_villa.jpg')}
          style={styles.heroBgImage}
          resizeMode="cover"
        />
        <View style={styles.badgeRow}>
          <View style={styles.brandDot} />
          <AppText variant="caption" color="#F5C2C4" style={styles.brandSubtitle}>
            PROPERTY MANAGEMENT DESK
          </AppText>
        </View>
        <AppText variant="h2" color="#FFFFFF" style={styles.headerTitle}>
          List Your Property
        </AppText>
        <AppText variant="body" color="#E2E8F0" style={styles.headerSubtitle}>
          Reach thousands of verified buyers and corporate tenants with zero hassle.
        </AppText>
      </View>

      <Screen keyboardAware={false} padded={false} contentContainerStyle={styles.scrollBody}>

      {/* Account Status Banner */}
      {session?.user?.role === 'OWNER' || session?.user?.role === 'ADMIN' ? (
        <Card
          style={styles.authStatusCard}
          onPress={() => nav.navigate('OwnerListings')}>
          <View style={styles.authStatusAvatar}>
            <Icon name="check" size={16} color={colors.success} />
          </View>
          <View style={styles.authStatusCol}>
            <AppText variant="caption" color={colors.muted}>
              VERIFIED OWNER SESSION
            </AppText>
            <AppText variant="label" color={colors.ink}>
              {session.user.email} (Owner Account)
            </AppText>
          </View>
          <View style={styles.viewPortfolioTag}>
            <AppText variant="caption" color={colors.primary} style={styles.viewPortfolioText}>
              My Properties
            </AppText>
            <Icon name="chevronRight" size={14} color={colors.primary} />
          </View>
        </Card>
      ) : session?.user?.role === 'CUSTOMER' ? (
        <Card style={styles.authPromptCard}>
          <View style={styles.authPromptRow}>
            <View style={styles.authPromptIconCircle}>
              <Icon name="check" size={18} color={colors.primary} />
            </View>
            <View style={styles.authPromptCol}>
              <AppText variant="label" color={colors.ink}>
                Listing as a Customer
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                You can submit a property for sale. Our team will verify ownership before publishing.
              </AppText>
            </View>
          </View>
        </Card>
      ) : (
        <Card
          style={styles.authPromptCard}
          onPress={() => nav.navigate('OwnerLogin', { returnScreen: 'Tabs' })}>
          <View style={styles.authPromptRow}>
            <View style={styles.authPromptIconCircle}>
              <Icon name="shield" size={18} color={colors.primary} />
            </View>
            <View style={styles.authPromptCol}>
              <AppText variant="label" color={colors.ink}>
                Owner Login Required
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                Sign in to your owner account to list and manage your properties.
              </AppText>
            </View>
            <Icon name="chevronRight" size={16} color={colors.muted} />
          </View>
          <View style={styles.authPromptBtnRow}>
            <Button
              label="Sign In as Owner"
              variant="primary"
              style={styles.authPromptDirectBtn}
              onPress={() => nav.navigate('OwnerLogin', { returnScreen: 'Tabs' })}
            />
            <Button
              label="All Roles / Register"
              variant="outline"
              style={styles.authPromptPortalBtn}
              onPress={() => nav.navigate('AuthPortal', { role: 'USER', initialTab: 'login' })}
            />
          </View>
        </Card>
      )}

      {/* Option 1: Rent / Lease Out Property */}
      <Card style={styles.card} onPress={() => handleNavigateSubmit('RentalSubmit')}>

        <View style={styles.cardTopRow}>
          <View style={[styles.iconCircle, { backgroundColor: colors.primaryLight }]}>
            <Icon name="key" size={24} color={colors.primary} />
          </View>
          <View style={styles.tagWrap}>
            <View style={styles.featuredTag}>
              <AppText variant="caption" color={colors.white} style={styles.featuredTagText}>
                MOST POPULAR
              </AppText>
            </View>
          </View>
        </View>

        <View style={styles.titleArea}>
          <AppText variant="subheading" color={colors.ink} style={styles.cardTitle}>
            Rent or Lease Out
          </AppText>
          <AppText variant="caption" color={colors.primary} style={styles.categorySub}>
            HOMES • APARTMENTS • VILLAS
          </AppText>
        </View>

        <AppText variant="body" color={colors.body} style={styles.desc}>
          List your residential flat or independent villa for monthly rent or long-term lease. Enjoy verified tenant matching and rent agreement assistance.
        </AppText>

        <View style={styles.benefitList}>
          <View style={styles.benefitItem}>
            <View style={styles.benefitCheckCircle}>
              <Icon name="check" size={11} color="#940106" strokeWidth={2.5} />
            </View>
            <AppText variant="caption" color={colors.body} style={styles.benefitText}>
              Verified background checks on prospective tenants
            </AppText>
          </View>
          <View style={styles.benefitItem}>
            <View style={styles.benefitCheckCircle}>
              <Icon name="check" size={11} color="#940106" strokeWidth={2.5} />
            </View>
            <AppText variant="caption" color={colors.body} style={styles.benefitText}>
              Assistance with digital rental/lease agreements
            </AppText>
          </View>
        </View>

        <Button
          label="List for Rent or Lease"
          variant="primary"
          style={styles.actionBtn}
          onPress={() => handleNavigateSubmit('RentalSubmit')}
        />
      </Card>

      {/* Option 2: Sell Property */}
      <Card style={styles.card} onPress={() => handleNavigateSubmit('SellProperty')}>
        <View style={styles.cardTopRow}>
          <View style={[styles.iconCircle, { backgroundColor: colors.softBg }]}>
            <Icon name="building" size={24} color={colors.ink} />
          </View>
          <View style={styles.tagWrap}>
            <View style={styles.sellTag}>
              <AppText variant="caption" color={colors.ink} style={styles.sellTagText}>
                DIRECT BUYERS
              </AppText>
            </View>
          </View>
        </View>

        <View style={styles.titleArea}>
          <AppText variant="subheading" color={colors.ink} style={styles.cardTitle}>
            Sell Your Property
          </AppText>
          <AppText variant="caption" color={colors.muted} style={styles.categorySub}>
            RESIDENTIAL PLOTS • HOUSES • VILLAS
          </AppText>
        </View>

        <AppText variant="body" color={colors.body} style={styles.desc}>
          Sell your land parcel, residential layout plot, or completed house directly to verified buyers across Bengaluru and Coimbatore with complete transaction transparency.
        </AppText>

        <View style={styles.benefitList}>
          <View style={styles.benefitItem}>
            <View style={styles.benefitCheckCircle}>
              <Icon name="check" size={11} color="#940106" strokeWidth={2.5} />
            </View>
            <AppText variant="caption" color={colors.body} style={styles.benefitText}>
              Direct marketing to active property investors
            </AppText>
          </View>
          <View style={styles.benefitItem}>
            <View style={styles.benefitCheckCircle}>
              <Icon name="check" size={11} color="#940106" strokeWidth={2.5} />
            </View>
            <AppText variant="caption" color={colors.body} style={styles.benefitText}>
              Legal documentation &amp; mutation guidance
            </AppText>
          </View>
        </View>

        <Button
          label="Post Property for Sale"
          variant="secondary"
          style={styles.actionBtn}
          onPress={() => handleNavigateSubmit('SellProperty')}
        />
      </Card>


      {/* Trust & Verification Guarantee Banner */}
      <View style={styles.noticeBox}>
        <View style={styles.noticeIconCircle}>
          <Icon name="shield" size={18} color={colors.primary} />
        </View>
        <View style={styles.noticeTextCol}>
          <AppText variant="label" color={colors.ink} style={styles.noticeTitle}>
            InfoNest Verification Standard
          </AppText>
          <AppText variant="caption" color={colors.body} style={styles.noticeText}>
            Every listing undergoes legal document vetting and pricing review by our real estate advisors before being published live to protect owners and seekers.
          </AppText>
        </View>
      </View>

      <View style={{ height: Math.max(insets.bottom, 12) + 85 }} />
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: '#F4F7FB',
  },
  heroHeader: {
    backgroundColor: '#17365D',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#0F2440',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 6,
  },
  heroBgImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0.22,
  },
  scrollBody: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    backgroundColor: '#F4F7FB',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  brandDot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
    backgroundColor: '#940106',
  },
  brandSubtitle: {
    fontWeight: '800',
    letterSpacing: 0.9,
    fontSize: 10,
  },
  headerTitle: {
    fontWeight: '900',
    marginBottom: 4,
  },
  headerSubtitle: {
    lineHeight: 18,
    fontSize: 12.5,
  },
  cardTitle: {
    fontWeight: '800',
    fontSize: 17,
  },
  card: {
    marginBottom: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#DCE5F0',
    ...shadow.card,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  iconCircle: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagWrap: {
    flexDirection: 'row',
  },
  featuredTag: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  featuredTagText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  sellTag: {
    backgroundColor: colors.softBg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  sellTagText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  titleArea: {
    marginBottom: spacing.xs,
  },
  categorySub: {
    fontWeight: '700',
    fontSize: 10,
    letterSpacing: 0.5,
    marginTop: 2,
  },
  desc: {
    marginTop: spacing.xs,
    marginBottom: spacing.md,
    lineHeight: 18,
    fontSize: 12.5,
  },
  benefitList: {
    gap: 6,
    marginBottom: spacing.lg,
    paddingTop: spacing.xs,
  },
  benefitItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  benefitCheckCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FDF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitText: {
    flex: 1,
    fontSize: 12.5,
  },
  actionBtn: {
    marginTop: 2,
    minHeight: 42,
    borderRadius: 12,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE5F0',
    borderRadius: 16,
    marginBottom: spacing.lg,
  },
  noticeIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EEF4FA',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 2,
  },
  noticeTextCol: {
    flex: 1,
  },
  noticeTitle: {
    fontWeight: '700',
    marginBottom: 2,
  },
  noticeText: {
    lineHeight: 18,
    fontSize: 11,
  },
  authStatusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: '#FDF2F2',
    borderWidth: 1,
    borderColor: '#F5C2C4',
    borderRadius: radius.lg,
    marginBottom: spacing.lg,
  },
  authStatusAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authStatusCol: {
    flex: 1,
  },
  authPromptCard: {
    padding: spacing.md,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.lg,
    marginBottom: spacing.lg,
  },
  authPromptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  authPromptIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authPromptCol: {
    flex: 1,
  },
  authPromptBtnRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  authPromptDirectBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
  },
  authPromptPortalBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
  },
  viewPortfolioTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#F5C2C4',
  },
  viewPortfolioText: {
    fontWeight: '700',
    fontSize: 11,
  },
});
