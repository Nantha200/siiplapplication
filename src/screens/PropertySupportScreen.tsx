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
        'Hello InfoNest, I need assistance with a property or construction inquiry.',
      ),
    );
  };

  const handleEmail = () => {
    Linking.openURL(`mailto:${VERIFIED_EMAIL}?subject=${encodeURIComponent('InfoNest Property & Support Enquiry')}`).catch(() => { });
  };

  return (
    <View style={styles.screenRoot}>
      {/* InfoNest Navy Concierge Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + spacing.xs, 22) }]}>
        <View style={styles.brandRow}>
          <View style={styles.brandDot} />
          <AppText variant="caption" color="#940106" style={styles.brandSubtitle}>
            INFONEST CONCIERGE DESK
          </AppText>
        </View>
        <AppText variant="h2" color="#0F172A" style={styles.headerTitle}>
          Support & Assistance
        </AppText>
        <AppText variant="caption" color="#64748B" style={styles.headerSubtitle}>
          Mon–Sat · 9:00 AM – 7:00 PM IST · Advisors & field engineers ready to help
        </AppText>
      </View>

      <Screen
        keyboardAware={false}
        padded={false}
        contentContainerStyle={{ paddingHorizontal: spacing.md, paddingTop: spacing.md, backgroundColor: '#F4F7FB' }}>
        {/* 1. Direct Contact Channels Dock */}
        <Card style={styles.contactCard}>
          <View style={styles.contactCardHeader}>
            <View style={styles.headerIconWrap}>
              <Icon name="headphones" size={18} color="#17365D" />
            </View>
            <View style={styles.headerTitleWrap}>
              <AppText variant="subheading" color="#0F172A" style={styles.cardTitle}>
                Talk to Us Directly
              </AppText>
              <AppText variant="caption" color="#64748B">
                Instant phone, WhatsApp, or official email support
              </AppText>
            </View>
          </View>

          <View style={styles.contactButtonsRow}>
            <Pressable
              style={styles.contactChannelBtn}
              onPress={handleCall}
              accessibilityRole="button"
              accessibilityLabel={`Call ${VERIFIED_SUPPORT_PHONE}`}>
              <View style={[styles.channelIconWrap, { backgroundColor: '#EEF4FA' }]}>
                <Icon name="phone" size={18} color="#17365D" />
              </View>
              <AppText variant="label" color="#0F172A" style={styles.channelLabel}>
                Call Desk
              </AppText>
              <AppText variant="caption" color="#64748B" style={styles.channelSub} numberOfLines={1}>
                Voice Support
              </AppText>
            </Pressable>

            <Pressable
              style={[styles.contactChannelBtn, styles.whatsappChannelBtn]}
              onPress={handleWhatsApp}
              accessibilityRole="button"
              accessibilityLabel="Chat on WhatsApp">
              <View style={[styles.channelIconWrap, styles.whatsappIconWrap]}>
                <Icon name="whatsapp" size={18} color="#940106" />
              </View>
              <AppText variant="label" color="#0F172A" style={styles.channelLabel}>
                WhatsApp
              </AppText>
              <AppText variant="caption" color="#940106" style={styles.channelSub} numberOfLines={1}>
                Live Chat
              </AppText>
            </Pressable>

            <Pressable
              style={styles.contactChannelBtn}
              onPress={handleEmail}
              accessibilityRole="button"
              accessibilityLabel={`Send email to ${VERIFIED_EMAIL}`}>
              <View style={[styles.channelIconWrap, { backgroundColor: '#EEF4FA' }]}>
                <Icon name="mail" size={18} color="#17365D" />
              </View>
              <AppText variant="label" color="#0F172A" style={styles.channelLabel}>
                Email
              </AppText>
              <AppText variant="caption" color="#64748B" style={styles.channelSub} numberOfLines={1}>
                24h Reply
              </AppText>
            </Pressable>
          </View>
        </Card>

        {/* 2. Self-Service 2-Column Tiles */}
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionBar} />
          <AppText variant="h3" color="#0F172A" style={styles.sectionTitle}>
            Self-Service & Bookings
          </AppText>
        </View>

        <View style={styles.actionGrid}>
          {QUICK_ACTIONS.map((action, idx) => {
            const isFullWidth = idx === QUICK_ACTIONS.length - 1 && QUICK_ACTIONS.length % 2 === 1;
            const isTeal = idx % 2 === 1;
            return (
              <Card
                key={action.id}
                style={[styles.actionCard, isFullWidth && styles.actionCardFull]}
                onPress={() => nav.navigate(action.route)}
                accessibilityRole="button"
                accessibilityLabel={`${action.title}: ${action.desc}`}>
                <View style={styles.actionCardTop}>
                  <View style={[styles.actionIconCircle, { backgroundColor: isTeal ? '#FDF2F2' : '#EEF4FA' }]}>
                    <Icon name={action.icon} size={19} color={isTeal ? '#940106' : '#17365D'} />
                  </View>
                  <View style={[styles.actionBadgePill, { backgroundColor: isTeal ? '#FDF2F2' : '#EEF4FA' }]}>
                    <AppText
                      variant="caption"
                      color={isTeal ? '#940106' : '#17365D'}
                      style={styles.actionBadgeText}
                      numberOfLines={1}>
                      {action.badge}
                    </AppText>
                  </View>
                </View>
                <AppText variant="label" color="#0F172A" style={styles.actionTitle} numberOfLines={2}>
                  {action.title}
                </AppText>
                <AppText variant="caption" color="#64748B" style={styles.actionDesc} numberOfLines={2}>
                  {action.desc}
                </AppText>
                <View style={styles.actionArrowRow}>
                  <AppText variant="caption" color={isTeal ? '#940106' : '#17365D'} style={styles.actionLinkText}>
                    Open
                  </AppText>
                  <Icon name="arrowRight" size={13} color={isTeal ? '#940106' : '#17365D'} />
                </View>
              </Card>
            );
          })}
        </View>

        {/* 3. Regional Office Hubs */}
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionBar} />
          <AppText variant="h3" color="#0F172A" style={styles.sectionTitle}>
            Regional Offices
          </AppText>
        </View>

        <Card
          style={styles.officeCard}
          onPress={() => nav.navigate('Contact')}
          accessibilityRole="button"
          accessibilityLabel="View Bengaluru and Coimbatore Regional Offices">
          <View style={styles.officeRow}>
            <View style={styles.officeIconCircle}>
              <Icon name="mapPin" size={21} color="#17365D" />
            </View>
            <View style={styles.officeTextCol}>
              <AppText variant="label" color="#0F172A" style={styles.officeHeading}>
                Bengaluru & Coimbatore Offices
              </AppText>
              <AppText variant="caption" color="#64748B" style={styles.officeSub}>
                Hennur Main Road, Bengaluru & Mettupalayam Road, Coimbatore
              </AppText>
            </View>
            <Icon name="chevronRight" size={18} color="#64748B" />
          </View>
        </Card>

        {/* 4. Trust, Legal & Compliance */}
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionBar} />
          <AppText variant="h3" color="#0F172A" style={styles.sectionTitle}>
            Legal & Policies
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
              <View style={styles.complianceIconWrap}>
                <Icon name="shield" size={15} color="#17365D" />
              </View>
              <View style={styles.complianceTextCol}>
                <AppText variant="label" color="#0F172A" style={{ fontWeight: '700' }}>
                  {doc.title}
                </AppText>
                <AppText variant="caption" color="#64748B" style={styles.complianceDesc}>
                  {doc.desc}
                </AppText>
              </View>
              <Icon name="chevronRight" size={16} color="#64748B" />
            </Pressable>
          ))}
        </Card>

        <View style={{ height: Math.max(insets.bottom, 12) + 88 }} />
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: '#F4F7FB',
  },
  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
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
    marginBottom: 2,
  },
  headerSubtitle: {
    lineHeight: 17,
    fontSize: 12,
  },
  cardTitle: {
    fontWeight: '800',
    fontSize: 15,
  },
  contactCard: {
    marginBottom: spacing.lg,
    padding: spacing.md,
    backgroundColor: colors.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#DCE5F0',
    ...shadow.card,
  },
  contactCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  headerIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: '#EEF4FA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitleWrap: {
    flex: 1,
  },
  contactButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  contactChannelBtn: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: '#F4F7FB',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: '#DCE5F0',
  },
  whatsappChannelBtn: {
    backgroundColor: '#F2FBF8',
    borderColor: '#CBEAE3',
  },
  channelIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  whatsappIconWrap: {
    backgroundColor: '#FDF2F2',
  },
  channelLabel: {
    fontWeight: '800',
    fontSize: 12,
  },
  channelSub: {
    fontSize: 10,
    marginTop: 2,
    textAlign: 'center',
    fontWeight: '600',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  sectionBar: {
    width: 4,
    height: 18,
    borderRadius: 2,
    backgroundColor: '#940106',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
    marginBottom: spacing.lg,
  },
  actionCard: {
    width: '48.2%',
    padding: 14,
    backgroundColor: colors.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#DCE5F0',
    ...shadow.card,
  },
  actionCardFull: {
    width: '100%',
  },
  actionCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 6,
  },
  actionIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionBadgePill: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.pill,
    maxWidth: '58%',
  },
  actionBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  actionTitle: {
    fontWeight: '800',
    fontSize: 13.5,
    marginBottom: 3,
  },
  actionDesc: {
    lineHeight: 16,
    fontSize: 11.5,
    marginBottom: 10,
  },
  actionArrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionLinkText: {
    fontWeight: '800',
    fontSize: 11.5,
  },
  officeCard: {
    marginBottom: spacing.lg,
    padding: 14,
    backgroundColor: colors.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#DCE5F0',
    ...shadow.card,
  },
  officeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  officeIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#EEF4FA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  officeTextCol: {
    flex: 1,
  },
  officeHeading: {
    fontWeight: '800',
    marginBottom: 2,
  },
  officeSub: {
    lineHeight: 17,
    fontSize: 11.5,
  },
  complianceCard: {
    marginBottom: spacing.lg,
    paddingHorizontal: 14,
    paddingVertical: 4,
    backgroundColor: colors.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#DCE5F0',
    ...shadow.card,
  },
  complianceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    gap: 10,
  },
  complianceBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#EDF2F7',
  },
  complianceIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#EEF4FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  complianceTextCol: {
    flex: 1,
  },
  complianceDesc: {
    fontSize: 11,
    marginTop: 2,
  },
});
