import React from 'react';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Button, Card, Icon, Screen } from '../components';
import { CONTACT } from '../content/contact';
import { colors, radius, shadow, spacing } from '../theme';
import { isHttpsUrl, mapsUrl, openUrl, telUrl, whatsappUrl } from '../utils/links';
import type { RootStackParamList } from '../types/navigation';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const VERIFIED_SUPPORT_PHONE = '+918660743112';
const VERIFIED_WHATSAPP_PHONE = '+918660743112';
const VERIFIED_EMAIL = 'support@santhoshinfinityinfra.com';

export function ContactScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();

  const socials = CONTACT.socials.filter(s => isHttpsUrl(s.href));

  const handleCall = (phone: string = VERIFIED_SUPPORT_PHONE) => {
    openUrl(telUrl(phone));
  };

  const handleWhatsApp = (phone: string = VERIFIED_WHATSAPP_PHONE) => {
    openUrl(
      whatsappUrl(
        phone,
        'Hello Santhosh Infinity Infra team, I would like to enquire about your properties and services.',
      ),
    );
  };

  const handleEmail = (email: string = VERIFIED_EMAIL) => {
    Linking.openURL(`mailto:${email}?subject=${encodeURIComponent('SIIPL Property & Client Assistance')}`).catch(() => { });
  };

  return (
    <Screen padded={false} scroll={false}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.container,
          { paddingBottom: Math.max(insets.bottom, spacing.xl) + 60 },
        ]}>
        {/* 1. Ultra-Modern Real Estate Hero Header with Image */}
        <View style={styles.heroContainer}>
          <Image
            source={require('../assets/contact_hero_office.jpg')}
            style={styles.heroImage}
            resizeMode="cover"
          />
          {/* Subtle gradient dark overlay for text legibility */}
          <View style={styles.heroOverlay}>
            <View style={styles.heroTopRow}>
              <View style={styles.badgePill}>
                <View style={styles.badgeDot} />
                <AppText variant="caption" color={colors.white} style={styles.badgeText}>
                  CLIENT CONCIERGE & SUPPORT
                </AppText>
              </View>
            </View>

            <View style={styles.heroContent}>
              <AppText variant="h2" color={colors.white} style={styles.heroTitle}>
                Get in Touch with Us
              </AppText>
              <AppText variant="body" color="rgba(255, 255, 255, 0.88)" style={styles.heroSub}>
                Visit our regional experience centers or reach our property advisors directly.
              </AppText>
            </View>
          </View>
        </View>

        <View style={styles.body}>
          {/* 2. Instant Contact Channels (Call, WhatsApp, Email) */}
          <Card style={styles.quickChannelsCard}>
            <View style={styles.channelsHeader}>
              <Icon name="phone" size={18} color={colors.primary} />
              <View style={styles.channelsHeaderTextWrap}>
                <AppText variant="subheading" color={colors.ink} style={styles.cardHeading}>
                  Direct Assistance Desk
                </AppText>
                <AppText variant="caption" color={colors.muted}>
                  Mon – Sat • 9:00 AM – 7:00 PM IST
                </AppText>
              </View>
            </View>

            <View style={styles.channelsRow}>
              {/* Call */}
              <Pressable
                style={styles.channelBtn}
                onPress={() => handleCall()}
                accessibilityRole="button"
                accessibilityLabel="Call Us">
                <View style={[styles.channelIconWrap, { backgroundColor: colors.primaryLight }]}>
                  <Icon name="phone" size={18} color={colors.primary} />
                </View>
                <AppText variant="label" color={colors.ink} style={styles.channelLabel}>
                  Call Us
                </AppText>
                <AppText variant="caption" color={colors.muted} style={styles.channelDetail}>
                  +91 86607 43112
                </AppText>
              </Pressable>

              {/* WhatsApp */}
              <Pressable
                style={styles.channelBtn}
                onPress={() => handleWhatsApp()}
                accessibilityRole="button"
                accessibilityLabel="WhatsApp Chat">
                <View style={[styles.channelIconWrap, { backgroundColor: '#DCFCE7' }]}>
                  <Icon name="whatsapp" size={18} color={colors.success} />
                </View>
                <AppText variant="label" color={colors.ink} style={styles.channelLabel}>
                  WhatsApp
                </AppText>
                <AppText variant="caption" color={colors.muted} style={styles.channelDetail}>
                  Instant Chat
                </AppText>
              </Pressable>

              {/* Email */}
              <Pressable
                style={styles.channelBtn}
                onPress={() => handleEmail()}
                accessibilityRole="button"
                accessibilityLabel="Email Us">
                <View style={[styles.channelIconWrap, { backgroundColor: '#F1F5F9' }]}>
                  <Icon name="mail" size={18} color={colors.ink} />
                </View>
                <AppText variant="label" color={colors.ink} style={styles.channelLabel}>
                  Email
                </AppText>
                <AppText variant="caption" color={colors.muted} style={styles.channelDetail}>
                  Official Desk
                </AppText>
              </Pressable>
            </View>
          </Card>

          {/* 3. Fast Actions: Site Visit & General Inquiry */}
          <View style={styles.sectionHeaderRow}>
            <AppText variant="label" color={colors.primary} style={styles.sectionTag}>
              TWO WAYS TO CONNECT
            </AppText>
          </View>

          <View style={styles.actionGrid}>
            <Card style={styles.actionCard}>
              <View style={styles.actionIconCircle}>
                <Icon name="mapPin" size={20} color={colors.primary} />
              </View>
              <AppText variant="subheading" color={colors.ink} style={styles.actionTitle}>
                Book a Site Visit
              </AppText>
              <AppText variant="caption" color={colors.body} style={styles.actionDesc}>
                Walk verified residential plots, apartments, and villas with our executive team.
              </AppText>
              <Button
                label="Schedule Site Visit"
                onPress={() => nav.navigate('SiteVisit')}
                style={styles.actionBtn}
              />
            </Card>

            <Card style={styles.actionCard}>
              <View style={styles.actionIconCircle}>
                <Icon name="fileText" size={20} color={colors.primary} />
              </View>
              <AppText variant="subheading" color={colors.ink} style={styles.actionTitle}>
                Send an Enquiry
              </AppText>
              <AppText variant="caption" color={colors.body} style={styles.actionDesc}>
                Submit requirements for customized real estate solutions or architectural consultations.
              </AppText>
              <Button
                label="Submit Enquiry"
                variant="outline"
                onPress={() => nav.navigate('Enquiry')}
                style={styles.actionBtn}
              />
            </Card>
          </View>

          {/* 4. Experience Center Regional Offices */}
          <View style={styles.sectionHeaderRow}>
            <AppText variant="label" color={colors.primary} style={styles.sectionTag}>
              REGIONAL EXPERIENCE HUBS
            </AppText>
          </View>

          {/* Head Office - Bengaluru */}
          <Card style={styles.officeCard}>
            <View style={styles.officeHeader}>
              <View style={styles.officeCityBadge}>
                <Icon name="building" size={14} color={colors.primary} />
                <AppText variant="caption" color={colors.primary} style={styles.officeCityText}>
                  HEAD OFFICE
                </AppText>
              </View>
              <AppText variant="caption" color={colors.muted}>
                Karnataka
              </AppText>
            </View>

            <AppText variant="subheading" color={colors.ink} style={styles.officeTitle}>
              Bengaluru Office
            </AppText>

            <View style={styles.officeAddressRow}>
              <Icon name="mapPin" size={16} color={colors.primary} />
              <AppText variant="body" color={colors.body} style={styles.officeAddressText}>
                {CONTACT.headOffice.address}
              </AppText>
            </View>

            <View style={styles.officeActionsRow}>
              <Button
                label="Get Directions"
                variant="outline"
                onPress={() =>
                  openUrl(
                    mapsUrl(
                      'Santhosh Infinity Infra Pvt Ltd, 2JJP+W2, NO. 320, 3rd floor, 9th main, Hennur Bagalur Main Rd, next to Indian, HRBR Layout, Bengaluru, Karnataka 560043',
                    ),
                  )
                }
                style={styles.officeDirectionBtn}
              />
              <Pressable
                style={styles.officeCallIconBtn}
                onPress={() => handleCall(VERIFIED_SUPPORT_PHONE)}
                accessibilityRole="button"
                accessibilityLabel="Call Bengaluru Office">
                <Icon name="phone" size={16} color={colors.primary} />
              </Pressable>
            </View>
          </Card>

          {/* Branch Office - Coimbatore */}
          <Card style={styles.officeCard}>
            <View style={styles.officeHeader}>
              <View style={styles.officeCityBadge}>
                <Icon name="building" size={14} color={colors.primary} />
                <AppText variant="caption" color={colors.primary} style={styles.officeCityText}>
                  REGIONAL BRANCH
                </AppText>
              </View>
              <AppText variant="caption" color={colors.muted}>
                Tamil Nadu
              </AppText>
            </View>

            <AppText variant="subheading" color={colors.ink} style={styles.officeTitle}>
              Coimbatore Office
            </AppText>

            <View style={styles.officeAddressRow}>
              <Icon name="mapPin" size={16} color={colors.primary} />
              <AppText variant="body" color={colors.body} style={styles.officeAddressText}>
                {CONTACT.branchOffice.address}
              </AppText>
            </View>

            <View style={styles.officeActionsRow}>
              <Button
                label="Get Directions"
                variant="outline"
                onPress={() => openUrl(mapsUrl(CONTACT.branchOffice.mapQuery))}
                style={styles.officeDirectionBtn}
              />
              <Pressable
                style={styles.officeCallIconBtn}
                onPress={() => handleCall(CONTACT.salesHead.phone)}
                accessibilityRole="button"
                accessibilityLabel="Call Coimbatore Office">
                <Icon name="phone" size={16} color={colors.primary} />
              </Pressable>
            </View>
          </Card>

          {/* 5. Senior Real Estate Executive Contact Card */}
          <Card style={styles.executiveCard}>
            <View style={styles.executiveLeftCol}>
              <View style={styles.executiveAvatar}>
                <Icon name="user" size={24} color={colors.primary} />
              </View>
              <View style={styles.executiveInfo}>
                <AppText variant="caption" color={colors.primary} style={styles.executiveTag}>
                  HEAD OF SALES & RELATIONS
                </AppText>
                <AppText variant="h3" color={colors.ink}>
                  {CONTACT.salesHead.name}
                </AppText>
                <AppText variant="caption" color={colors.muted}>
                  Senior Real Estate Portfolio Advisor
                </AppText>
              </View>
            </View>

            <View style={styles.executiveActionsRow}>
              <Pressable
                style={styles.executiveActionBtn}
                onPress={() => handleCall(CONTACT.salesHead.phone)}
                accessibilityRole="button"
                accessibilityLabel={`Call ${CONTACT.salesHead.name}`}>
                <Icon name="phone" size={16} color={colors.white} />
                <AppText variant="caption" color={colors.white} style={styles.executiveActionBtnText}>
                  Call
                </AppText>
              </Pressable>

              <Pressable
                style={[styles.executiveActionBtn, styles.executiveEmailBtn]}
                onPress={() => handleEmail(CONTACT.salesHead.email)}
                accessibilityRole="button"
                accessibilityLabel={`Email ${CONTACT.salesHead.name}`}>
                <Icon name="mail" size={16} color={colors.ink} />
                <AppText variant="caption" color={colors.ink} style={styles.executiveActionBtnText}>
                  Email
                </AppText>
              </Pressable>
            </View>
          </Card>

          {/* 6. Social Channels */}
          {socials.length > 0 ? (
            <View style={styles.socialsSection}>
              <AppText variant="caption" color={colors.muted} align="center" style={styles.socialsHeader}>
                CONNECT ON SOCIAL CHANNELS
              </AppText>
              <View style={styles.socialsRow}>
                {socials.map(s => {
                  const key = s.label.toLowerCase();
                  const iconName =
                    key.includes('instagram')
                      ? 'instagram'
                      : key.includes('linkedin')
                        ? 'linkedin'
                        : 'globe';
                  return (
                    <Pressable
                      key={s.label}
                      style={styles.socialPill}
                      onPress={() => openUrl(s.href)}
                      accessibilityRole="button"
                      accessibilityLabel={`Visit SIIPL on ${s.label}`}>
                      <Icon name={iconName} size={15} color={s.color || colors.ink} />
                      <AppText variant="caption" color={colors.ink} style={styles.socialPillText}>
                        {s.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#F8FAFC',
  },
  heroContainer: {
    width: '100%',
    height: 270,
    position: 'relative',
    backgroundColor: colors.ink,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    justifyContent: 'space-between',
  },
  heroTopRow: {
    flexDirection: 'row',
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#4ADE80',
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  heroContent: {
    gap: 4,
  },
  heroTitle: {
    marginBottom: 2,
  },
  heroSub: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  cardHeading: {
    fontWeight: '700',
  },
  body: {
    paddingHorizontal: spacing.md,
    marginTop: spacing.md,
  },
  quickChannelsCard: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadow.card,
    marginBottom: spacing.lg,
  },
  channelsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
    paddingBottom: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  channelsHeaderTextWrap: {
    flex: 1,
  },
  channelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  channelBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: 2,
    backgroundColor: '#F8FAFC',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  channelIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  channelLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 2,
  },
  channelDetail: {
    fontSize: 10,
    fontWeight: '500',
  },
  sectionHeaderRow: {
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  sectionTag: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  actionGrid: {
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  actionCard: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadow.card,
  },
  actionIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  actionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  actionDesc: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: spacing.md,
  },
  actionBtn: {
    marginTop: spacing.xs,
  },
  officeCard: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadow.card,
    marginBottom: spacing.md,
  },
  officeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  officeCityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  officeCityText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  officeTitle: {
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  officeAddressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  officeAddressText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },
  officeActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  officeDirectionBtn: {
    flex: 1,
  },
  officeCallIconBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  executiveCard: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadow.card,
    marginBottom: spacing.lg,
  },
  executiveLeftCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  executiveAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  executiveInfo: {
    flex: 1,
  },
  executiveTag: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  executiveActionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  executiveActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
  },
  executiveEmailBtn: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  executiveActionBtnText: {
    fontWeight: '700',
    fontSize: 12,
  },
  socialsSection: {
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  socialsHeader: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: spacing.sm,
  },
  socialsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  socialPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    backgroundColor: colors.white,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  socialPillText: {
    fontWeight: '600',
    fontSize: 12,
  },
});
