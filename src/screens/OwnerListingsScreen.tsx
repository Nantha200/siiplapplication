import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AppText, Button, Card, Icon, Screen } from '../components';
import { sessionStore } from '../api/auth';
import { colors, radius, shadow, spacing } from '../theme';
import type { RootStackParamList } from '../types/navigation';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export function OwnerListingsScreen() {
  const nav = useNavigation<Nav>();
  const [session, setSession] = useState(sessionStore.getSession());

  useEffect(() => {
    return sessionStore.subscribe(setSession);
  }, []);

  const isOwner = session?.user?.role === 'OWNER' || session?.user?.role === 'ADMIN';

  return (
    <Screen keyboardAware={false}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.badgeRow}>
          <View style={styles.brandDot} />
          <AppText variant="caption" color={colors.primary} style={styles.brandSubtitle}>
            PROPERTY PORTFOLIO
          </AppText>
        </View>
        <AppText variant="h1" color={colors.ink} style={styles.headerTitle}>
          My Listed Properties
        </AppText>
        <AppText variant="body" color={colors.muted} style={styles.headerSubtitle}>
          Real-time status tracking for properties submitted for rental, lease, or direct sale.
        </AppText>
      </View>

      {!isOwner ? (
        <Card style={styles.authRequiredCard}>
          <View style={styles.authIconCircle}>
            <Icon name="shield" size={28} color={colors.primary} />
          </View>
          <AppText variant="h2" color={colors.ink} style={styles.cardTitle}>
            Owner Authentication Required
          </AppText>
          <AppText variant="body" color={colors.body} style={styles.cardMessage}>
            You must be logged in as an authorized property owner to inspect your submitted properties and track review statuses.
          </AppText>
          <Button
            label="Sign In as Property Owner"
            variant="primary"
            style={styles.actionBtn}
            onPress={() => nav.replace('OwnerLogin', { returnScreen: 'OwnerListings' })}
          />
        </Card>
      ) : (
        <>
          {/* Active Owner Profile Card */}
          <Card style={styles.ownerProfileCard}>
            <View style={styles.profileRow}>
              <View style={styles.profileAvatar}>
                <Icon name="check" size={18} color={colors.success} />
              </View>
              <View style={styles.profileInfoCol}>
                <AppText variant="label" color={colors.ink}>
                  {session?.user.email}
                </AppText>
                <AppText variant="caption" color={colors.muted}>
                  Role: {session?.user.role} • Status: {session?.user.isOwnerVerified ? 'Verified Owner' : 'Pending Verification'}
                </AppText>
              </View>
            </View>
          </Card>

          {/* Transparent API Notice Card */}
          <Card style={styles.apiNoticeCard}>
            <View style={styles.apiNoticeHeader}>
              <Icon name="alert" size={20} color={colors.primary} />
              <AppText variant="label" color={colors.ink} style={styles.apiNoticeTitle}>
                Direct Listing Retrieval In Review
              </AppText>
            </View>
            <AppText variant="body" color={colors.body} style={styles.apiNoticeBody}>
              The production backend does not currently expose an authenticated owner-scoped query endpoint (`GET /api/owner/properties`). In accordance with InfoNest production safety standards, we do not show simulated mock listings.
            </AppText>
            <View style={styles.verificationNoteBox}>
              <Icon name="phone" size={16} color={colors.primary} />
              <AppText variant="caption" color={colors.body} style={styles.verificationNoteText}>
                Need to check the status of a pending deed verification or recent submission? Contact our management desk at +91 86607 43112.
              </AppText>
            </View>
          </Card>

          <Button
            label="Submit Another Property"
            variant="primary"
            style={styles.submitNewBtn}
            onPress={() => nav.navigate('Tabs', { screen: 'PostTab' })}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginBottom: spacing.lg,
    paddingTop: spacing.xs,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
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
    fontWeight: '800',
    marginBottom: 4,
  },
  headerSubtitle: {
    lineHeight: 20,
    fontSize: 13,
  },
  authRequiredCard: {
    padding: spacing.xl,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    marginTop: spacing.md,
    ...shadow.card,
  },
  authIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  cardTitle: {
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  cardMessage: {
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: spacing.lg,
  },
  actionBtn: {
    width: '100%',
  },
  ownerProfileCard: {
    padding: spacing.md,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    marginBottom: spacing.md,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  profileAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FDF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfoCol: {
    flex: 1,
  },
  apiNoticeCard: {
    padding: spacing.lg,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.primary,
    marginBottom: spacing.lg,
    ...shadow.card,
  },
  apiNoticeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  apiNoticeTitle: {
    fontWeight: '800',
  },
  apiNoticeBody: {
    lineHeight: 20,
    fontSize: 13,
    marginBottom: spacing.md,
  },
  verificationNoteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.softBg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  verificationNoteText: {
    flex: 1,
    lineHeight: 18,
  },
  submitNewBtn: {
    marginTop: spacing.xs,
    marginBottom: spacing.xxl,
  },
});
