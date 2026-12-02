import React from 'react';
import {
  Linking,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Card, Icon, Screen } from '../components';
import { CONTACT } from '../content/contact';
import { colors, radius, shadow, spacing } from '../theme';
import type { RootStackParamList } from '../types/navigation';
import { openUrl, telUrl, whatsappUrl } from '../utils/links';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const VERIFIED_SUPPORT_PHONE = '+918660743112';
const VERIFIED_WHATSAPP_PHONE = '+919629166669';
const VERIFIED_EMAIL = CONTACT.cards.find(c => c.title === 'Mail Us')?.detail || 'support@santhoshinfinityinfra.com';

const QUICK_ACTIONS = [
  {
    id: 'enquiry',
    title: 'General Property Enquiry',
    desc: 'Submit detailed questions about buying, renting, or leasing.',
    route: 'Enquiry' as const,
    icon: 'mail' as const,
    badge: '24H RESPONSE',
  },
  {
    id: 'my-visits',
    title: 'My Site Visits & Feedback',
    desc: 'View scheduled walkthroughs, reschedule dates, and rate visits.',
    route: 'MyVisits' as const,
    icon: 'star' as const,
    badge: 'MY BOOKINGS',
  },
  {
    id: 'my-tenancy',
    title: 'My Tenancy & KYC',
    desc: 'Track tenant onboarding progress and view requested KYC documents.',
    route: 'MyTenancy' as const,
    icon: 'fileText' as const,
    badge: 'TENANT PORTAL',
  },
  {
    id: 'site-visit',
    title: 'Book a Free Site Visit',
    desc: 'Schedule an on-site property walkthrough with a field engineer.',
    route: 'SiteVisit' as const,
    icon: 'calendar' as const,
    badge: 'FREE INSPECTION',
  },
  {
    id: 'rent-listings',
    title: 'Rental Properties',
    desc: 'Find verified apartments, villas, and residential homes.',
    route: 'RentListings' as const,
    icon: 'key' as const,
    badge: 'MONTHLY RENT',
  },
  {
    id: 'lease-listings',
    title: 'Lease Properties',
    desc: 'Explore residential apartments, villas, and long-term leases.',
    route: 'LeaseListings' as const,
    icon: 'building' as const,
    badge: 'LONG-TERM',
  },
];

const COMPLIANCE_DOCS = [
  {
    id: 'privacy',
    title: 'Privacy Policy',
    desc: 'How we safeguard customer and property information.',
    doc: 'privacy-policy' as const,
  },
  {
    id: 'terms',
    title: 'Terms & Conditions',
    desc: 'Brokerage, listing guidelines, and advisory terms.',
    doc: 'terms-and-conditions' as const,
  },
  {
    id: 'refund',
    title: 'Refund Policy',
    desc: 'Transparent guidelines regarding deposits and fees.',
    doc: 'refund' as const,
  },
];

export function PropertySupportScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();

  const handleCall = () => {
    openUrl(telUrl(VERIFIED_SUPPORT_PHONE));
  };

  const handleWhatsApp = () => {
    openUrl(
      whatsappUrl(
        VERIFIED_WHATSAPP_PHONE,
        'Hello Santhosh Infinity Infra, I need assistance with a property or construction inquiry.',
      ),
    );
  };

  const handleEmail = () => {
    Linking.openURL(`mailto:${VERIFIED_EMAIL}?subject=${encodeURIComponent('SIIPL Property & Support Enquiry')}`).catch(() => { });
  };

  return (
    <Screen keyboardAware={false}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + spacing.xs, spacing.sm) }]}>
        <View style={styles.brandRow}>
          <View style={styles.brandDot} />
          <AppText variant="caption" color={colors.primary} style={styles.brandSubtitle}>
            CUSTOMER CONCIERGE & SUPPORT
          </AppText>
        </View>
        <AppText variant="h2" color={colors.ink} style={styles.headerTitle}>
          Support & Assistance
        </AppText>
        <AppText variant="body" color={colors.muted} style={styles.headerSubtitle}>
          Direct connection to Santhosh Infinity Infra real estate advisors, engineering desks, and property managers.
        </AppText>
      </View>

      {/* 1. Direct Contact Channels Card */}
      <Card style={styles.contactCard}>
        <View style={styles.contactCardHeader}>
          <View style={styles.headerIconWrap}>
            <Icon name="phone" size={18} color={colors.primary} />
          </View>
          <View style={styles.headerTitleWrap}>
            <AppText variant="subheading" color={colors.ink} style={styles.cardTitle}>
              Direct Assistance Channels
            </AppText>
            <AppText variant="caption" color={colors.muted}>
              Mon–Sat • 9:00 AM – 7:00 PM IST
            </AppText>
          </View>
        </View>

        <View style={styles.contactButtonsRow}>
          {/* Call Button */}
          <Pressable
            style={styles.contactChannelBtn}
            onPress={handleCall}
            accessibilityRole="button"
            accessibilityLabel={`Call ${VERIFIED_SUPPORT_PHONE}`}>
            <View style={[styles.channelIconWrap, { backgroundColor: colors.primaryLight }]}>
              <Icon name="phone" size={18} color={colors.primary} />
            </View>
            <AppText variant="label" color={colors.ink} style={styles.channelLabel}>
              Call Us
            </AppText>
            <AppText variant="caption" color={colors.muted} style={styles.channelSub}>
              {VERIFIED_SUPPORT_PHONE}
            </AppText>
          </Pressable>

          {/* WhatsApp Button */}
          <Pressable
            style={styles.contactChannelBtn}
            onPress={handleWhatsApp}
            accessibilityRole="button"
            accessibilityLabel="Chat on WhatsApp">
            <View style={[styles.channelIconWrap, styles.whatsappIconWrap]}>
              <Icon name="whatsapp" size={18} color={colors.success} />
            </View>
            <AppText variant="label" color={colors.ink} style={styles.channelLabel}>
              WhatsApp
            </AppText>
            <AppText variant="caption" color={colors.muted} style={styles.channelSub}>
              Instant Chat
            </AppText>
          </Pressable>

          {/* Email Button */}
          <Pressable
            style={styles.contactChannelBtn}
            onPress={handleEmail}
            accessibilityRole="button"
            accessibilityLabel={`Send email to ${VERIFIED_EMAIL}`}>
            <View style={[styles.channelIconWrap, { backgroundColor: colors.softBg }]}>
              <Icon name="mail" size={18} color={colors.ink} />
            </View>
            <AppText variant="label" color={colors.ink} style={styles.channelLabel}>
              Email Us
            </AppText>
            <AppText variant="caption" color={colors.muted} style={styles.channelSub}>
              Official Desk
            </AppText>
          </Pressable>
        </View>
      </Card>

      {/* 2. Self-Service & Intake Actions */}
      <View style={styles.sectionHeaderRow}>
        <AppText variant="label" color={colors.primary} style={styles.sectionEyebrow}>
          SELF-SERVICE & BOOKINGS
        </AppText>
      </View>

      <View style={styles.actionGrid}>
        {QUICK_ACTIONS.map(action => (
          <Card
            key={action.id}
            style={styles.actionCard}
            onPress={() => nav.navigate(action.route)}
            accessibilityRole="button"
            accessibilityLabel={`${action.title}: ${action.desc}`}>
            <View style={styles.actionCardTop}>
              <View style={styles.actionIconCircle}>
                <Icon name={action.icon} size={20} color={colors.primary} />
              </View>
              <View style={styles.actionBadgePill}>
                <AppText variant="caption" color={colors.primary} style={styles.actionBadgeText}>
                  {action.badge}
                </AppText>
              </View>
            </View>
            <AppText variant="subheading" color={colors.ink} style={styles.actionTitle}>
              {action.title}
            </AppText>
            <AppText variant="caption" color={colors.body} style={styles.actionDesc}>
              {action.desc}
            </AppText>
            <View style={styles.actionArrowRow}>
              <AppText variant="label" color={colors.primary} style={styles.actionLinkText}>
                Open
              </AppText>
              <Icon name="chevronRight" size={14} color={colors.primary} />
            </View>
          </Card>
        ))}
      </View>

      {/* 3. Regional Office Hubs */}
      <View style={styles.sectionHeaderRow}>
        <AppText variant="label" color={colors.primary} style={styles.sectionEyebrow}>
          PHYSICAL REGIONAL OFFICES
        </AppText>
      </View>

      <Card
        style={styles.officeCard}
        onPress={() => nav.navigate('Contact')}
        accessibilityRole="button"
        accessibilityLabel="View Bengaluru and Coimbatore Regional Offices">
        <View style={styles.officeRow}>
          <View style={styles.officeIconCircle}>
            <Icon name="mapPin" size={22} color={colors.primary} />
          </View>
          <View style={styles.officeTextCol}>
            <AppText variant="label" color={colors.ink} style={styles.officeHeading}>
              Bengaluru & Coimbatore Offices
            </AppText>
            <AppText variant="caption" color={colors.body} style={styles.officeSub}>
              Head office at Hennur Main Road, Bengaluru and regional branch at Mettupalayam Road, Coimbatore.
            </AppText>
          </View>
          <Icon name="chevronRight" size={18} color={colors.muted} />
        </View>
      </Card>

      {/* 4. Trust, Legal & Compliance */}
      <View style={styles.sectionHeaderRow}>
        <AppText variant="label" color={colors.primary} style={styles.sectionEyebrow}>
          LEGAL POLICIES & COMPLIANCE
        </AppText>
      </View>

      <Card style={styles.complianceCard}>
        {COMPLIANCE_DOCS.map((doc, idx) => (
          <Pressable
            key={doc.id}
            style={[styles.complianceRow, idx < COMPLIANCE_DOCS.length - 1 && styles.complianceBorder]}
            onPress={() => nav.navigate('Legal', { doc: doc.doc })}
            accessibilityRole="button"
            accessibilityLabel={doc.title}>
            <View style={styles.complianceTextCol}>
              <AppText variant="label" color={colors.ink}>
                {doc.title}
              </AppText>
              <AppText variant="caption" color={colors.muted} style={styles.complianceDesc}>
                {doc.desc}
              </AppText>
            </View>
            <Icon name="chevronRight" size={16} color={colors.muted} />
          </Pressable>
        ))}
      </Card>

      <View style={[styles.bottomSpacing, { height: Math.max(insets.bottom, 12) + 85 }]} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginBottom: spacing.lg,
    paddingTop: spacing.xs,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  brandDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  brandSubtitle: {
    fontWeight: '800',
    letterSpacing: 0.8,
    fontSize: 10,
  },
  headerTitle: {
    marginBottom: 4,
  },
  headerSubtitle: {
    lineHeight: 18,
    fontSize: 12.5,
  },
  cardTitle: {
    fontWeight: '700',
  },
  contactCard: {
    marginBottom: spacing.xl,
    padding: spacing.lg,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  contactCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  headerIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitleWrap: {
    flex: 1,
  },
  contactButtonsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  contactChannelBtn: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: colors.softBg,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
  },
  channelIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  whatsappIconWrap: {
    backgroundColor: '#DCFCE7',
  },
  channelLabel: {
    fontWeight: '700',
    fontSize: 12,
  },
  channelSub: {
    fontSize: 10,
    marginTop: 2,
    textAlign: 'center',
  },
  sectionHeaderRow: {
    marginBottom: spacing.sm,
  },
  sectionEyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  actionGrid: {
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  actionCard: {
    padding: spacing.lg,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  actionCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  actionIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionBadgePill: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  actionBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  actionTitle: {
    fontWeight: '700',
    marginTop: spacing.xs,
    marginBottom: 4,
  },
  actionDesc: {
    lineHeight: 18,
    fontSize: 12,
    marginBottom: spacing.sm,
  },
  actionArrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  actionLinkText: {
    fontWeight: '700',
    fontSize: 12,
  },
  officeCard: {
    marginBottom: spacing.xl,
    padding: spacing.md,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  officeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  officeIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  officeTextCol: {
    flex: 1,
  },
  officeHeading: {
    fontWeight: '700',
    marginBottom: 2,
  },
  officeSub: {
    lineHeight: 18,
    fontSize: 11,
  },
  complianceCard: {
    marginBottom: spacing.xxl,
    padding: spacing.md,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  complianceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
  },
  complianceBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  complianceTextCol: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  complianceDesc: {
    fontSize: 11,
    marginTop: 2,
  },
  bottomSpacing: {
    height: spacing.xxl,
  },
});
