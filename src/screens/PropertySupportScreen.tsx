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
const VERIFIED_EMAIL =
  CONTACT.cards.find(c => c.title === 'Mail Us')?.detail ||
  'support@santhoshinfinityinfra.com';

const QUICK_ACTIONS = [
  {
    id: 'enquiry',
    title: 'Property Enquiry',
    desc: 'Ask questions about properties.',
    route: 'Enquiry' as const,
    icon: 'mail' as const,
    badge: 'ENQUIRY',
    accent: 'navy' as const,
  },
  {
    id: 'my-visits',
    title: 'My Site Visits',
    desc: 'Manage your visits and share feedback.',
    route: 'MyVisits' as const,
    icon: 'star' as const,
    badge: 'MY BOOKINGS',
    accent: 'gold' as const,
  },
  {
    id: 'my-tenancy',
    title: 'My Tenancy & KYC',
    desc: 'Track your tenancy and KYC status.',
    route: 'MyTenancy' as const,
    icon: 'fileText' as const,
    badge: 'TENANCY',
    accent: 'navy' as const,
  },
  {
    id: 'site-visit',
    title: 'Book a Site Visit',
    desc: 'Schedule a free property visit.',
    route: 'SiteVisit' as const,
    icon: 'calendar' as const,
    badge: 'FREE VISIT',
    accent: 'gold' as const,
  },
];

const BRANCHES = [
  {
    id: 'bengaluru',
    tag: 'HEAD OFFICE',
    state: 'Karnataka',
    title: 'Bengaluru Office',
    address: CONTACT.headOffice.address,
    mapQuery: CONTACT.headOffice.mapQuery,
    phone: VERIFIED_SUPPORT_PHONE,
  },
  {
    id: 'coimbatore',
    tag: 'REGIONAL BRANCH',
    state: 'Tamil Nadu',
    title: 'Coimbatore Office',
    address: CONTACT.branchOffice.address,
    mapQuery: CONTACT.branchOffice.mapQuery,
    phone: VERIFIED_SUPPORT_PHONE,
  },
];

const COMPLIANCE_DOCS = [
  {
    id: 'privacy',
    title: 'Privacy Policy',
    desc: 'Learn how we protect your information.',
    doc: 'privacy-policy' as const,
  },
  {
    id: 'terms',
    title: 'Terms & Conditions',
    desc: 'Understand our service terms and guidelines.',
    doc: 'terms-and-conditions' as const,
  },
  {
    id: 'refund',
    title: 'Refund Policy',
    desc: 'Learn about deposit and fee refunds.',
    doc: 'refund' as const,
  },
];

export function PropertySupportScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();

  const handleCall = (phone = VERIFIED_SUPPORT_PHONE) => {
    openUrl(telUrl(phone));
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
    Linking.openURL(
      `mailto:${VERIFIED_EMAIL}?subject=${encodeURIComponent('InfoNest Property & Support Enquiry')}`,
    ).catch(() => {});
  };

  const handleDirections = (mapQuery: string) => {
    openUrl(`https://www.google.com/maps/search/?api=1&query=${mapQuery}`);
  };

  return (
    <View style={styles.screenRoot}>
      {/* Deep Navy Concierge Header */}
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top + spacing.xs, 20) },
        ]}>
        <View style={styles.brandRow}>
          <View style={styles.brandDot} />
          <AppText variant="caption" color="#8CE0CF" style={styles.brandSubtitle}>
            SUPPORT DESK
          </AppText>
        </View>
        <AppText variant="h2" color="#FFFFFF" style={styles.headerTitle}>
          Support &amp; Assistance
        </AppText>
        <AppText variant="caption" color="#DCE5F0" style={styles.headerSubtitle}>
          We&apos;re here to help, Monday to Saturday , 9 AM to 7 PM
        </AppText>
      </View>

      <Screen
        keyboardAware={false}
        padded={false}
        contentContainerStyle={{
          paddingHorizontal: spacing.md,
          paddingTop: spacing.md,
          backgroundColor: '#F4F7FB',
        }}>
        {/* 1. Talk to Us Directly */}
        <Card style={styles.contactCard}>
          <View style={styles.contactCardHeader}>
            <View style={styles.headerIconWrap}>
              <Icon name="headphones" size={18} color="#17365D" />
            </View>
            <View style={styles.headerTitleWrap}>
              <AppText variant="subheading" color="#0F172A" style={styles.cardTitle}>
                Talk to Us Directly
              </AppText>
              <AppText variant="caption" color="#64748B" style={styles.cardSub}>
                Instant phone, WhatsApp, or official email support
              </AppText>
            </View>
          </View>

          <View style={styles.contactButtonsRow}>
            <Pressable
              style={styles.contactChannelBtn}
              onPress={() => handleCall()}
              accessibilityRole="button"
              accessibilityLabel={`Call ${VERIFIED_SUPPORT_PHONE}`}>
              <View style={[styles.channelIconWrap, { backgroundColor: '#EEF4FA' }]}>
                <Icon name="phone" size={17} color="#17365D" />
              </View>
              <AppText variant="label" color="#0F172A" style={styles.channelLabel}>
                Call Us
              </AppText>
              <AppText
                variant="caption"
                color="#64748B"
                style={styles.channelSub}
                numberOfLines={1}>
                Phone Support
              </AppText>
            </Pressable>

            <Pressable
              style={[styles.contactChannelBtn, styles.whatsappChannelBtn]}
              onPress={handleWhatsApp}
              accessibilityRole="button"
              accessibilityLabel="Chat on WhatsApp">
              <View style={[styles.channelIconWrap, styles.whatsappIconWrap]}>
                <Icon name="whatsapp" size={17} color="#B78322" />
              </View>
              <AppText variant="label" color="#0F172A" style={styles.channelLabel}>
                WhatsApp
              </AppText>
              <AppText
                variant="caption"
                color="#0F766E"
                style={styles.channelSub}
                numberOfLines={1}>
                Chat with Us
              </AppText>
            </Pressable>

            <Pressable
              style={styles.contactChannelBtn}
              onPress={handleEmail}
              accessibilityRole="button"
              accessibilityLabel={`Send email to ${VERIFIED_EMAIL}`}>
              <View style={[styles.channelIconWrap, { backgroundColor: '#EEF4FA' }]}>
                <Icon name="mail" size={17} color="#17365D" />
              </View>
              <AppText variant="label" color="#0F172A" style={styles.channelLabel}>
                Email
              </AppText>
              <AppText
                variant="caption"
                color="#64748B"
                style={styles.channelSub}
                numberOfLines={1}>
                Send an Email
              </AppText>
            </Pressable>
          </View>
        </Card>

        {/* 2. Self-Service & Bookings */}
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionBar} />
          <AppText variant="h3" color="#0F172A" style={styles.sectionTitle}>
            Self-Service &amp; Bookings
          </AppText>
        </View>

        <View style={styles.actionGrid}>
          {QUICK_ACTIONS.map(action => {
            const isGold = action.accent === 'gold';
            const iconBg = isGold ? '#FEF7E6' : '#EEF4FA';
            const accentColor = isGold ? '#B78322' : '#17365D';
            const badgeTextColor = isGold ? '#92620A' : '#17365D';
            return (
              <Card
                key={action.id}
                style={styles.actionCard}
                onPress={() => nav.navigate(action.route)}
                accessibilityRole="button"
                accessibilityLabel={`${action.title}: ${action.desc}`}>
                <View style={styles.actionCardTop}>
                  <View style={[styles.actionIconCircle, { backgroundColor: iconBg }]}>
                    <Icon name={action.icon} size={18} color={accentColor} />
                  </View>
                  <View style={[styles.actionBadgePill, { backgroundColor: iconBg }]}>
                    <AppText
                      variant="caption"
                      color={badgeTextColor}
                      style={styles.actionBadgeText}
                      numberOfLines={1}>
                      {action.badge}
                    </AppText>
                  </View>
                </View>
                <AppText
                  variant="label"
                  color="#0F172A"
                  style={styles.actionTitle}
                  numberOfLines={2}>
                  {action.title}
                </AppText>
                <AppText
                  variant="caption"
                  color="#64748B"
                  style={styles.actionDesc}
                  numberOfLines={2}>
                  {action.desc}
                </AppText>
                <View style={styles.actionArrowRow}>
                  <AppText
                    variant="caption"
                    color={accentColor}
                    style={styles.actionLinkText}>
                    Open
                  </AppText>
                  <Icon name="arrowRight" size={13} color={accentColor} />
                </View>
              </Card>
            );
          })}
        </View>

        {/* 3. Our Branches */}
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionBar} />
          <AppText variant="h3" color="#0F172A" style={styles.sectionTitle}>
            Our Branches
          </AppText>
        </View>

        {BRANCHES.map(branch => (
          <Card key={branch.id} style={styles.branchCard}>
            <View style={styles.branchTopRow}>
              <View style={styles.branchTagPill}>
                <Icon name="building" size={12} color="#17365D" />
                <AppText variant="caption" color="#17365D" style={styles.branchTagText}>
                  {branch.tag}
                </AppText>
              </View>
              <AppText variant="caption" color="#64748B" style={styles.branchStateText}>
                {branch.state}
              </AppText>
            </View>

            <AppText variant="h3" color="#0F172A" style={styles.branchTitle}>
              {branch.title}
            </AppText>

            <View style={styles.branchAddressRow}>
              <View style={styles.branchPinWrap}>
                <Icon name="mapPin" size={15} color="#475569" />
              </View>
              <AppText variant="body" color="#334155" style={styles.branchAddress}>
                {branch.address}
              </AppText>
            </View>

            <View style={styles.branchActionsRow}>
              <Pressable
                style={styles.directionsBtn}
                onPress={() => handleDirections(branch.mapQuery)}
                accessibilityRole="button"
                accessibilityLabel={`Get directions to ${branch.title}`}>
                <AppText variant="label" color="#0F172A" style={styles.directionsBtnText}>
                  Get Directions
                </AppText>
              </Pressable>
              <Pressable
                style={styles.branchCallBtn}
                onPress={() => handleCall(branch.phone)}
                accessibilityRole="button"
                accessibilityLabel={`Call ${branch.title}`}>
                <Icon name="phone" size={17} color="#17365D" />
              </Pressable>
            </View>
          </Card>
        ))}

        {/* 4. Legal & Policies */}
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionBar} />
          <AppText variant="h3" color="#0F172A" style={styles.sectionTitle}>
            Legal &amp; Policies
          </AppText>
        </View>

        <Card style={styles.complianceCard}>
          {COMPLIANCE_DOCS.map((doc, idx) => (
            <Pressable
              key={doc.id}
              style={[
                styles.complianceRow,
                idx < COMPLIANCE_DOCS.length - 1 && styles.complianceBorder,
              ]}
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

        {/* 5. Connect on Social Channels */}
        <View style={styles.socialSection}>
          <AppText variant="caption" color="#475569" style={styles.socialHeading}>
            CONNECT ON SOCIAL CHANNELS
          </AppText>
          <View style={styles.socialRow}>
            {CONTACT.socials.map(social => {
              const isInsta = social.label.toLowerCase().includes('instagram');
              return (
                <Pressable
                  key={social.label}
                  style={styles.socialPill}
                  onPress={() => openUrl(social.href)}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${social.label}`}>
                  <Icon
                    name={isInsta ? 'instagram' : 'linkedin'}
                    size={16}
                    color={social.color}
                  />
                  <AppText variant="label" color="#0F172A" style={styles.socialLabel}>
                    {social.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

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
    backgroundColor: '#17365D',
    paddingHorizontal: spacing.md + 2,
    paddingBottom: spacing.md + 4,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  brandDot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
    backgroundColor: '#D4A33A',
  },
  brandSubtitle: {
    fontWeight: '800',
    letterSpacing: 1.1,
    fontSize: 10.5,
  },
  headerTitle: {
    fontWeight: '900',
    fontSize: 23,
    marginBottom: 3,
  },
  headerSubtitle: {
    lineHeight: 18,
    fontSize: 12.5,
  },
  cardTitle: {
    fontWeight: '800',
    fontSize: 15.5,
  },
  cardSub: {
    lineHeight: 17,
    marginTop: 1,
  },
  contactCard: {
    marginBottom: spacing.lg,
    padding: spacing.md,
    backgroundColor: colors.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadow.card,
  },
  contactCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    marginBottom: spacing.md,
  },
  headerIconWrap: {
    width: 40,
    height: 40,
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
    gap: 9,
  },
  contactChannelBtn: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  whatsappChannelBtn: {
    backgroundColor: '#F2FBF7',
    borderColor: '#CBEFE0',
  },
  channelIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 7,
  },
  whatsappIconWrap: {
    backgroundColor: '#FEF7E6',
  },
  channelLabel: {
    fontWeight: '800',
    fontSize: 12.5,
  },
  channelSub: {
    fontSize: 10.5,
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
    backgroundColor: '#D4A33A',
  },
  sectionTitle: {
    fontSize: 16.5,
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
    borderColor: '#E2E8F0',
    ...shadow.card,
  },
  actionCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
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
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
    flexShrink: 1,
    maxWidth: '62%',
  },
  actionBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  actionTitle: {
    fontWeight: '800',
    fontSize: 14,
    marginBottom: 4,
  },
  actionDesc: {
    lineHeight: 16,
    fontSize: 11.5,
    marginBottom: 12,
  },
  actionArrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionLinkText: {
    fontWeight: '800',
    fontSize: 12,
  },
  branchCard: {
    marginBottom: 14,
    padding: spacing.md,
    backgroundColor: colors.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadow.card,
  },
  branchTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  branchTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EEF4FA',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  branchTagText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  branchStateText: {
    fontSize: 12,
    fontWeight: '600',
  },
  branchTitle: {
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 6,
  },
  branchAddressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 14,
  },
  branchPinWrap: {
    marginTop: 2,
  },
  branchAddress: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },
  branchActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  directionsBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: colors.white,
    justifyContent: 'center',
    alignItems: 'center',
  },
  directionsBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  branchCallBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#EEF4FA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  complianceCard: {
    marginBottom: spacing.lg,
    paddingHorizontal: 14,
    paddingVertical: 4,
    backgroundColor: colors.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadow.card,
  },
  complianceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    gap: 10,
  },
  complianceBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#EDF2F7',
  },
  complianceIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EEF4FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  complianceTextCol: {
    flex: 1,
  },
  complianceDesc: {
    fontSize: 11.5,
    marginTop: 2,
  },
  socialSection: {
    alignItems: 'center',
    marginTop: 4,
    marginBottom: spacing.sm,
  },
  socialHeading: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 12,
  },
  socialRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  socialPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: radius.pill,
    paddingHorizontal: 18,
    paddingVertical: 10,
    ...shadow.card,
  },
  socialLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
});
