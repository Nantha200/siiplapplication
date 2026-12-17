import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AppText,
  Button,
  Card,
  CustomTabBar,
  EmptyView,
  ErrorView,
  Icon,
  LoadingView,
  NetworkBanner,
  Screen,
  SectionHeader,
  TextField,
} from '../components';
import {
  changeAdminPassword,
  getAdminProfile,
  logoutUser,
  sessionStore,
  updateAdminProfile,
} from '../api/auth';
import { toApiError } from '../api/errors';
import { getStaffFollowups, getStaffVisits } from '../api/pmsDashboard';
import { addPmsPropertyInterestFollowup } from '../api/pmsAdmin';
import { getPropertyVisitCounts } from '../api/pmsVisits';
import { pmsVisitNotificationBus } from '../utils/pmsVisitNotificationBus';
import { AdminModuleScreen } from '../screens/AdminScreens';
import {
  AdminDashboardScreen,
  StaffDashboardScreen,
} from '../screens/PmsDashboardScreen';
import { VisitManagementScreen } from '../screens/VisitManagementScreen';
import { UnifiedPropertiesScreen } from '../screens/UnifiedPropertiesScreen';
import { AdminPropertyReviewTrackerScreen } from '../screens/AdminPropertyReviewTrackerScreen';
import { useAsync } from '../hooks/useAsync';
import { colors, spacing } from '../theme';
import type {
  PmsAdminTabParamList,
  PmsStaffTabParamList,
  RootStackParamList,
  VisitNavParams,
} from '../types/navigation';
import type { DashboardRecords } from '../api/pmsDashboard';
import {
  canAccessAdminScreen,
  formatPmsRoleLabel,
  hasPmsRole,
  isAdminOrPmsAdminRole,
  isComplianceOfficerRole,
  isStrictAdminRole,
  normalizeUserRole,
} from '../utils/pmsAccess';
import type { VisitInvitationPrefill } from '../utils/propertyVisitWorkflow';
import { pmsAdminColors } from '../theme/pmsAdminColors';

const AdminTab = createBottomTabNavigator<PmsAdminTabParamList>();
const StaffTab = createBottomTabNavigator<PmsStaffTabParamList>();
type RootNav = NativeStackNavigationProp<RootStackParamList>;

function useResponsiveTabOptions() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const bottomPadding = Math.max(insets.bottom, 8);
  return {
    headerShown: false,
    tabBarActiveTintColor: pmsAdminColors.primary,
    tabBarInactiveTintColor: '#718096',
    tabBarLabelStyle: {
      fontSize: width < 360 ? 8 : width < 400 ? 9 : 10,
      fontWeight: '700' as const,
    },
    tabBarItemStyle: { paddingHorizontal: 1 },
    tabBarStyle: {
      height: 54 + bottomPadding,
      paddingTop: 4,
      paddingBottom: bottomPadding,
      borderTopColor: '#E7ECF3',
      backgroundColor: '#FFFFFF',
      elevation: 10,
      shadowColor: pmsAdminColors.primary,
      shadowOpacity: 0.08,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: -3 },
    },
  };
}

function tabIcon(name: React.ComponentProps<typeof Icon>['name']) {
  return ({ color }: { color: string }) => (
    <Icon name={name} size={20} color={color} />
  );
}

function AdminPropertiesTab() {
  return <UnifiedPropertiesScreen />;
}

function AdminTenantsTab() {
  return <AdminModuleScreen moduleName="AdminTenants" />;
}

function AdminVisitsTab({
  route,
}: {
  route?: {
    params?: VisitNavParams;
  };
}) {
  const navigation = useNavigation<RootNav>();
  return (
    <VisitManagementScreen
      role="ADMIN"
      initialSearch={
        route?.params?.search ??
        route?.params?.customerName ??
        route?.params?.customerPhone ??
        route?.params?.customerEmail ??
        (route?.params?.propertyId !== undefined
          ? String(route.params.propertyId)
          : undefined) ??
        (route?.params?.bookingId
          ? String(route?.params?.bookingId)
          : undefined)
      }
      initialVisitId={route?.params?.visitId ?? route?.params?.bookingId}
      onInviteTenant={(prefill?: VisitInvitationPrefill) =>
        navigation.navigate('AdminInvitations', prefill)
      }
    />
  );
}

function AdminMoreTab() {
  const navigation = useNavigation<RootNav>();
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState(sessionStore.getUser());
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileName, setProfileName] = useState(profile?.name ?? '');
  const [profileEmail, setProfileEmail] = useState(profile?.email ?? '');
  const [profilePhone, setProfilePhone] = useState(profile?.phone ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);

  useEffect(() => {
    getAdminProfile()
      .then(user => {
        setProfile(user);
        setProfileName(user.name ?? '');
        setProfileEmail(user.email);
        setProfilePhone(user.phone ?? '');
      })
      .catch(error => setProfileError(toApiError(error).message));
  }, []);

  const saveProfile = async () => {
    setSavingProfile(true);
    setProfileError(null);
    try {
      const updated = await updateAdminProfile({
        fullName: profileName.trim(),
        email: profileEmail.trim(),
        mobileNumber: profilePhone.trim(),
      });
      setProfile(updated);
      setShowEditProfile(false);
      Alert.alert('Profile updated', 'Your account details were saved.');
    } catch (error) {
      setProfileError(toApiError(error).message);
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async () => {
    setSavingPassword(true);
    setPasswordError(null);
    try {
      await changeAdminPassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowChangePassword(false);
      Alert.alert('Password updated', 'Your password was changed.');
    } catch (error) {
      setPasswordError(toApiError(error).message);
    } finally {
      setSavingPassword(false);
    }
  };

  const confirmSignOut = () => {
    Alert.alert(
      'Sign out',
      'Are you sure you want to end your Admin session?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign Out', style: 'destructive', onPress: signOut },
      ],
    );
  };

  const signOut = async () => {
    try {
      await logoutUser();
    } catch (error) {
      Alert.alert('Server sign out failed', toApiError(error).message);
    } finally {
      navigation.reset({
        index: 0,
        routes: [
          {
            name: 'AuthPortal',
            params: { role: 'USER', initialTab: 'login' },
          },
        ],
      });
    }
  };

  const lifecycleLinks: {
    title: string;
    subtitle: string;
    screen: keyof RootStackParamList;
    icon: React.ComponentProps<typeof Icon>['name'];
  }[] = [
    {
      title: 'Tenant Applications',
      subtitle: 'Review, approve, or reject applications',
      screen: 'AdminApplications',
      icon: 'fileText',
    },
    {
      title: 'Tenant Onboarding',
      subtitle: 'Active tenant lifecycle & moves',
      screen: 'AdminTenants',
      icon: 'layers',
    },
    {
      title: 'KYC Verifications',
      subtitle: 'Document & identity checks',
      screen: 'AdminKyc',
      icon: 'shield',
    },
    {
      title: 'Lease Agreements',
      subtitle: 'Digital lease contracts',
      screen: 'AdminAgreements',
      icon: 'fileText',
    },
    {
      title: 'Rent & Payments',
      subtitle: 'Invoices, dues & collections',
      screen: 'AdminPayments',
      icon: 'creditCard',
    },
    {
      title: 'Move-In Verification',
      subtitle: 'Handover & move-in checklists',
      screen: 'AdminMoveIn',
      icon: 'key',
    },
  ];

  const managementLinks: {
    title: string;
    subtitle: string;
    screen: keyof RootStackParamList;
    icon: React.ComponentProps<typeof Icon>['name'];
  }[] = [
    {
      title: 'Staff Management',
      subtitle: 'Staff accounts and access permissions',
      screen: 'AdminStaff',
      icon: 'users',
    },
    {
      title: 'Visits',
      subtitle: 'Upcoming and recent property visits',
      screen: 'AdminVisits',
      icon: 'calendar',
    },
    {
      title: 'Customer Viewing Tracker',
      subtitle: 'Review customer viewing, search, and visit activity',
      screen: 'AdminCustomerViewingTracker',
      icon: 'eye',
    },
    {
      title: 'Property Review Tracker',
      subtitle: 'Verify RENT/LEASE details, media, and publication',
      screen: 'AdminPropertyReviewTracker',
      icon: 'shield',
    },
  ];

  const currentRole = normalizeUserRole(profile ?? sessionStore.getUser());
  const visibleLifecycleLinks = lifecycleLinks.filter(link =>
    canAccessAdminScreen(currentRole, link.screen),
  );
  const visibleManagementLinks = managementLinks.filter(link =>
    canAccessAdminScreen(currentRole, link.screen),
  );

  const initial = (profileName || profile?.name || 'A')
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <Screen
      keyboardAware
      padded={false}
      contentContainerStyle={{
        paddingBottom: Math.max(insets.bottom + 96, 150),
        backgroundColor: '#F5F7FB',
      }}
    >
      <View style={[styles.moreHeaderBanner, { paddingTop: Math.max(insets.top + 8, 22) }]}>
        <View style={styles.moreHeaderWrap}>
          <View style={styles.moreHeaderIcon}>
            <Icon name="menu" size={19} color="#FFFFFF" />
          </View>
          <View style={styles.moreHeaderCopy}>
            <AppText variant="caption" color="#F3DCDC" style={styles.moreHeaderEyebrow}>
              ADMIN CONSOLE
            </AppText>
            <AppText
              variant="h2"
              color="#FFFFFF"
              style={styles.moreHeaderTitle}
            >
              More &amp; Settings
            </AppText>
          </View>
        </View>
      </View>

      <View style={styles.moreBodyWrap}>
      {/* Admin Profile Overview Card */}
      <Card style={styles.profileHeaderCard}>
        <View style={styles.profileHeaderRow}>
          <View style={styles.profileAvatarCircle}>
            <AppText variant="h2" color="#FFFFFF">
              {initial}
            </AppText>
          </View>
          <View style={styles.profileHeaderInfo}>
            <AppText variant="h3" color={colors.ink} numberOfLines={1}>
              {profileName || profile?.name || 'Administrator'}
            </AppText>
            <AppText
              variant="caption"
              color={colors.muted}
              numberOfLines={1}
              ellipsizeMode="middle"
            >
              {profileEmail || profile?.email || 'Admin account'}
            </AppText>
            <View style={styles.roleBadge}>
              <AppText
                variant="caption"
                color={pmsAdminColors.primary}
                style={styles.roleBadgeText}
              >
                {profile?.role ?? 'ADMINISTRATOR'}
              </AppText>
            </View>
          </View>
        </View>

        <View style={styles.profileActionsRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              showEditProfile ? 'Close edit profile' : 'Edit profile'
            }
            onPress={() => setShowEditProfile(prev => !prev)}
            style={[
              styles.profileActionButton,
              showEditProfile && styles.profileActionButtonActive,
            ]}
          >
            <Icon
              name="edit"
              size={14}
              color={showEditProfile ? '#FFFFFF' : pmsAdminColors.primary}
            />
            <AppText
              variant="caption"
              color={showEditProfile ? '#FFFFFF' : pmsAdminColors.primary}
              numberOfLines={1}
              style={styles.actionBtnText}
            >
              {showEditProfile ? 'Close Edit' : 'Edit Profile'}
            </AppText>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              showChangePassword ? 'Close security' : 'Change password'
            }
            onPress={() => setShowChangePassword(prev => !prev)}
            style={[
              styles.profileActionButton,
              showChangePassword && styles.profileActionButtonActive,
            ]}
          >
            <Icon
              name="lock"
              size={14}
              color={showChangePassword ? '#FFFFFF' : pmsAdminColors.primary}
            />
            <AppText
              variant="caption"
              color={showChangePassword ? '#FFFFFF' : pmsAdminColors.primary}
              numberOfLines={1}
              style={styles.actionBtnText}
            >
              {showChangePassword ? 'Close Security' : 'Change Password'}
            </AppText>
          </Pressable>
        </View>
      </Card>

      {/* Collapsible Edit Profile Form */}
      {showEditProfile && (
        <Card style={styles.accountCard}>
          <SectionHeader
            title="Edit Profile"
            subtitle="Update your admin contact information"
          />
          {profileError ? (
            <AppText color={colors.error}>{profileError}</AppText>
          ) : null}
          <TextField
            label="Full name"
            value={profileName}
            onChangeText={setProfileName}
          />
          <TextField
            label="Email"
            value={profileEmail}
            onChangeText={setProfileEmail}
            keyboardType="email-address"
          />
          <TextField
            label="Mobile number"
            value={profilePhone}
            onChangeText={setProfilePhone}
            keyboardType="phone-pad"
          />
          <View style={styles.formButtonRow}>
            <Button
              label={savingProfile ? 'Saving…' : 'Save Changes'}
              onPress={saveProfile}
              loading={savingProfile}
              disabled={savingProfile}
              fullWidth={false}
              style={{ flex: 1 }}
            />
            <Button
              label="Cancel"
              variant="outline"
              onPress={() => setShowEditProfile(false)}
              disabled={savingProfile}
              fullWidth={false}
              style={{ flex: 1 }}
            />
          </View>
        </Card>
      )}

      {/* Collapsible Change Password Form */}
      {showChangePassword && (
        <Card style={styles.accountCard}>
          <SectionHeader
            title="Security"
            subtitle="Update your account password"
          />
          <TextField
            label="Current password"
            value={currentPassword}
            onChangeText={setCurrentPassword}
            secureTextEntry
          />
          <TextField
            label="New password"
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
          />
          <TextField
            label="Confirm new password"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry
          />
          {passwordError ? (
            <AppText color={colors.error}>{passwordError}</AppText>
          ) : null}
          <View style={styles.formButtonRow}>
            <Button
              label={savingPassword ? 'Updating…' : 'Update Password'}
              onPress={savePassword}
              loading={savingPassword}
              disabled={savingPassword}
              fullWidth={false}
              style={{ flex: 1 }}
            />
            <Button
              label="Cancel"
              variant="outline"
              onPress={() => setShowChangePassword(false)}
              disabled={savingPassword}
              fullWidth={false}
              style={{ flex: 1 }}
            />
          </View>
        </Card>
      )}

      {/* Tenancy Lifecycle Section */}
      {visibleLifecycleLinks.length > 0 ? (
        <>
          <View style={styles.sectionHeaderWrap}>
            <AppText
              variant="label"
              color={pmsAdminColors.primary}
              style={styles.sectionCategoryTitle}
            >
              TENANCY LIFECYCLE
            </AppText>
          </View>
          <View style={styles.menuGroupCard}>
            {visibleLifecycleLinks.map((link, idx) => (
              <Pressable
                key={link.title}
                style={({ pressed }) => [
                  styles.menuGroupRow,
                  idx < visibleLifecycleLinks.length - 1 && styles.menuGroupRowBorder,
                  pressed && { backgroundColor: '#F8FAFC' },
                ]}
                onPress={() => navigation.navigate(link.screen as never)}
                accessibilityRole="button"
                accessibilityLabel={`Open ${link.title}`}
              >
                <View style={styles.linkIconCircle}>
                  <Icon name={link.icon} size={18} color={pmsAdminColors.primary} />
                </View>
                <ViewCopy title={link.title} subtitle={link.subtitle} />
                <Icon name="chevronRight" size={16} color="#94A3B8" />
              </Pressable>
            ))}
          </View>
        </>
      ) : null}

      {/* Management & Portfolio Section */}
      {visibleManagementLinks.length > 0 ? (
        <>
          <View style={styles.sectionHeaderWrap}>
            <AppText
              variant="label"
              color={pmsAdminColors.primary}
              style={styles.sectionCategoryTitle}
            >
              MANAGEMENT &amp; PORTFOLIO
            </AppText>
          </View>
          <View style={styles.menuGroupCard}>
            {visibleManagementLinks.map((link, idx) => (
              <Pressable
                key={link.title}
                style={({ pressed }) => [
                  styles.menuGroupRow,
                  idx < visibleManagementLinks.length - 1 && styles.menuGroupRowBorder,
                  pressed && { backgroundColor: '#F8FAFC' },
                ]}
                onPress={() => navigation.navigate(link.screen as never)}
                accessibilityRole="button"
                accessibilityLabel={`Open ${link.title}`}
              >
                <View style={styles.linkIconCircle}>
                  <Icon name={link.icon} size={18} color={pmsAdminColors.primary} />
                </View>
                <ViewCopy title={link.title} subtitle={link.subtitle} />
                <Icon name="chevronRight" size={16} color="#94A3B8" />
              </Pressable>
            ))}
          </View>
        </>
      ) : null}

      {/* Sign Out Card */}
      <Card
        style={styles.logoutCard}
        onPress={confirmSignOut}
        accessibilityLabel="Sign out"
      >
        <View style={styles.logoutIconCircle}>
          <Icon name="logOut" size={18} color="#DC2626" />
        </View>
        <ViewCopy
          title="Sign out"
          subtitle="End this Admin session safely"
          titleColor="#DC2626"
        />
        <Icon name="chevronRight" size={16} color="#F87171" />
      </Card>
      </View>
    </Screen>
  );
}

function ViewCopy({
  title,
  subtitle,
  titleColor,
}: {
  title: string;
  subtitle: string;
  titleColor?: string;
}) {
  return (
    <View style={styles.linkCopy}>
      <AppText variant="label" color={titleColor} numberOfLines={1}>
        {title}
      </AppText>
      <AppText
        variant="caption"
        color={colors.muted}
        numberOfLines={1}
        ellipsizeMode="tail"
      >
        {subtitle}
      </AppText>
    </View>
  );
}

function StaffRecordsTab({
  kind,
}: {
  kind: 'followups' | 'visits' | 'properties';
}) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<RootNav>();
  const allowed = hasPmsRole(sessionStore.getUser()?.role, 'STAFF');
  const loader = () => {
    if (!allowed) return Promise.resolve([] as DashboardRecords);
    if (kind === 'followups') return getStaffFollowups();
    if (kind === 'visits') return getStaffVisits();
    return Promise.resolve([] as DashboardRecords);
  };
  const { data, error, loading, reload } = useAsync(loader, [allowed, kind]);
  const [selectedLead, setSelectedLead] = React.useState<
    DashboardRecords[number] | null
  >(null);
  const [followupStatus, setFollowupStatus] = React.useState('');
  const [followupNote, setFollowupNote] = React.useState('');
  const [nextFollowupAt, setNextFollowupAt] = React.useState('');
  const [followupError, setFollowupError] = React.useState<string | null>(null);
  const [savingFollowup, setSavingFollowup] = React.useState(false);

  const openFollowup = (record: DashboardRecords[number]) => {
    setSelectedLead(record);
    setFollowupStatus('');
    setFollowupNote('');
    setNextFollowupAt('');
    setFollowupError(null);
  };

  const saveFollowup = async () => {
    if (!hasPmsRole(sessionStore.getUser()?.role, 'STAFF')) {
      setFollowupError(
        'Staff access is required to update assigned follow-ups.',
      );
      return;
    }
    if (!selectedLead) return;
    const interestId =
      selectedLead.interestId ??
      selectedLead.propertyInterestId ??
      selectedLead.id;
    if (typeof interestId !== 'string' && typeof interestId !== 'number') {
      setFollowupError('This assigned lead does not include an interest ID.');
      return;
    }
    setSavingFollowup(true);
    setFollowupError(null);
    try {
      await addPmsPropertyInterestFollowup(interestId, {
        status: followupStatus,
        note: followupNote,
        nextFollowupAt: nextFollowupAt.trim() || undefined,
      });
      setSelectedLead(null);
      await reload();
    } catch (requestError) {
      setFollowupError(toApiError(requestError).message);
    } finally {
      setSavingFollowup(false);
    }
  };

  if (!allowed) {
    return (
      <Screen>
        <SectionHeader
          title="Staff access required"
          subtitle="Sign in with an authorized staff account."
        />
      </Screen>
    );
  }
  if (kind === 'properties') {
    return (
      <Screen
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, 12),
          paddingBottom: Math.max(insets.bottom + 90, 140),
        }}
      >
        <NetworkBanner />
        <SectionHeader title="Property reviews" subtitle="Review RENT/LEASE submissions and property media." />
        <Card style={{ gap: 12, padding: 18 }}>
          <Icon name="shield" size={24} color={pmsAdminColors.primary} />
          <AppText variant="h3" color={colors.ink}>Verification queue</AppText>
          <AppText variant="caption" color={colors.muted}>
            Inspect submitted RENT and LEASE listings, request photo replacements, and record verification history.
          </AppText>
          <Button
            label="Open Property Review Tracker"
            onPress={() => navigation.navigate('AdminPropertyReviewTracker')}
          />
        </Card>
      </Screen>
    );
  }
  if (loading)
    return (
      <Screen>
        <LoadingView label={`Loading ${kind}…`} />
      </Screen>
    );
  if (error)
    return (
      <Screen>
        <ErrorView error={error} onRetry={reload} />
      </Screen>
    );

  const title =
    kind === 'followups'
      ? 'My follow-ups'
      : kind === 'visits'
      ? 'My visits'
      : 'Authorized properties';
  return (
    <Screen
      contentContainerStyle={{
        paddingTop: Math.max(insets.top, 12),
        paddingBottom: Math.max(insets.bottom + 90, 140),
      }}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={reload}
          tintColor={pmsAdminColors.primary}
        />
      }
    >
      <NetworkBanner />
      <SectionHeader
        title={title}
        subtitle="Records available to your staff account"
      />
      {!data?.length ? (
        <EmptyView
          title={`No ${kind} found`}
          message="When authorized records are available, they will appear here."
        />
      ) : (
        data.map((record, index) => (
          <Card key={String(record.id ?? index)} style={styles.recordCard}>
            <AppText variant="label">
              {String(
                record.customerName ??
                  record.title ??
                  record.propertyTitle ??
                  record.name ??
                  'PMS record',
              )}
            </AppText>
            <AppText variant="caption" color={colors.muted}>
              {String(
                record.status ??
                  record.visitStatus ??
                  record.leadStatus ??
                  'Status unavailable',
              )}
            </AppText>
            {typeof (record.city ?? record.location) === 'string' ? (
              <AppText variant="caption" color={colors.muted}>
                {String(record.city ?? record.location)}
              </AppText>
            ) : null}
            {kind === 'followups' ? (
              <Button
                label="Add follow-up"
                variant="outline"
                fullWidth={false}
                style={styles.actionButton}
                onPress={() => openFollowup(record)}
              />
            ) : null}
          </Card>
        ))
      )}
      <Modal
        visible={selectedLead !== null}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!savingFollowup) setSelectedLead(null);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <AppText variant="h2">Add follow-up</AppText>
            <AppText
              variant="caption"
              color={colors.muted}
              style={styles.modalHint}
            >
              Update an assigned lead with the outcome and optional next
              follow-up time.
            </AppText>
            <TextField
              label="Status"
              value={followupStatus}
              onChangeText={setFollowupStatus}
              placeholder="For example: CONTACTED"
              autoCapitalize="characters"
              required
            />
            <TextField
              label="Notes"
              value={followupNote}
              onChangeText={setFollowupNote}
              placeholder="Record the follow-up outcome"
              multiline
              required
            />
            <TextField
              label="Next follow-up (optional)"
              value={nextFollowupAt}
              onChangeText={setNextFollowupAt}
              placeholder="ISO date/time"
            />
            {followupError ? (
              <AppText color={colors.error} style={styles.operationError}>
                {followupError}
              </AppText>
            ) : null}
            <View style={styles.modalActions}>
              <Button
                label="Cancel"
                variant="outline"
                fullWidth={false}
                disabled={savingFollowup}
                onPress={() => setSelectedLead(null)}
              />
              <Button
                label={savingFollowup ? 'Saving…' : 'Save follow-up'}
                fullWidth={false}
                loading={savingFollowup}
                disabled={savingFollowup}
                onPress={saveFollowup}
              />
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function StaffFollowupsTab() {
  return <AdminModuleScreen moduleName="AdminInterests" />;
}

function StaffVisitsTab({
  route,
}: {
  route?: {
    params?: VisitNavParams;
  };
}) {
  return (
    <VisitManagementScreen
      role="STAFF"
      initialSearch={
        route?.params?.search ??
        route?.params?.customerName ??
        route?.params?.customerPhone ??
        route?.params?.customerEmail ??
        (route?.params?.propertyId !== undefined
          ? String(route.params.propertyId)
          : undefined) ??
        (route?.params?.bookingId
          ? String(route?.params?.bookingId)
          : undefined)
      }
      initialVisitId={route?.params?.visitId ?? route?.params?.bookingId}
    />
  );
}

function StaffPropertiesTab() {
  return <UnifiedPropertiesScreen />;
}

function StaffApplicationsTab() {
  return <AdminModuleScreen moduleName="AdminApplications" />;
}

function StaffTenantsTab() {
  return <AdminModuleScreen moduleName="AdminTenants" />;
}

function StaffEnquiriesTab() {
  return <AdminModuleScreen moduleName="AdminEnquiries" />;
}

function StaffAgreementsTab() {
  return <AdminModuleScreen moduleName="AdminAgreements" />;
}

function StaffProfileTab() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<RootNav>();
  const staff = sessionStore.getUser();
  const role = normalizeUserRole(staff);
  const logout = async () => {
    try {
      await logoutUser();
    } catch (error) {
      Alert.alert('Server sign out failed', toApiError(error).message);
    } finally {
      navigation.reset({
        index: 0,
        routes: [
          {
            name: 'AuthPortal',
            params: { role: 'USER', initialTab: 'login' },
          },
        ],
      });
    }
  };
  if (!staff || !hasPmsRole(staff.role, 'STAFF')) {
    return (
      <Screen>
        <SectionHeader title="Staff access required" />
      </Screen>
    );
  }
  const staffLinkCandidates: {
    label: string;
    screen: keyof RootStackParamList;
  }[] = [
    { label: 'Tenant applications', screen: 'AdminApplications' },
    { label: 'Tenant onboarding', screen: 'AdminTenants' },
    { label: 'Tenant invitations', screen: 'AdminInvitations' },
    { label: 'Tenant KYC', screen: 'AdminKyc' },
    {
      label: isComplianceOfficerRole(role) ? 'Compliance agreements (Read-only)' : 'Tenant agreements',
      screen: 'AdminAgreements',
    },
    { label: 'Tenant payments', screen: 'AdminPayments' },
    { label: 'Tenant move-in', screen: 'AdminMoveIn' },
    { label: 'Property review tracker', screen: 'AdminPropertyReviewTracker' },
    { label: 'Rent & Lease enquiries', screen: 'AdminEnquiries' },
    { label: 'Staff management', screen: 'AdminStaff' },
  ];
  const staffLinks = staffLinkCandidates.filter(item => canAccessAdminScreen(role, item.screen));

  return (
    <Screen
      contentContainerStyle={{
        paddingTop: Math.max(insets.top, 12),
        paddingBottom: Math.max(insets.bottom + 90, 140),
      }}
    >
      <SectionHeader title="Profile & Workspace" subtitle="Your account and authorized tools" />
      <Card style={styles.profileCard}>
        <Icon name="user" size={28} color={pmsAdminColors.primary} />
        <AppText variant="h3">{staff.name || 'Staff member'}</AppText>
        <AppText color={colors.muted}>
          {staff.email || 'Email unavailable'}
        </AppText>
        <AppText variant="caption" color={pmsAdminColors.primary}>
          {formatPmsRoleLabel(role)}
        </AppText>
      </Card>
      {staffLinks.map(item => (
        <Button
          key={item.screen}
          label={item.label}
          variant="outline"
          onPress={() => navigation.navigate(item.screen as never)}
        />
      ))}
      <Card
        style={styles.logoutCard}
        onPress={logout}
        accessibilityLabel="Sign out"
      >
        <Icon name="logOut" size={18} color="#DC4C4C" />
        <AppText variant="label" color="#DC4C4C">
          Sign out
        </AppText>
      </Card>
    </Screen>
  );
}

const renderCustomTabBar = (props: any) => <CustomTabBar {...props} />;

function usePendingVisitsCount() {
  const [count, setCount] = useState(0);
  const role = normalizeUserRole(sessionStore.getUser());
  const canViewVisits = canAccessAdminScreen(role, 'AdminVisits');

  useEffect(() => {
    if (!canViewVisits) return;
    let active = true;
    const fetchCounts = async () => {
      try {
        const counts = await getPropertyVisitCounts();
        if (active && typeof counts.requested === 'number') {
          setCount(counts.requested);
        }
      } catch {
        // ignore error
      }
    };

    fetchCounts();
    const unsubscribe = pmsVisitNotificationBus.subscribe(() => {
      fetchCounts();
    });
    const interval = setInterval(fetchCounts, 30000);

    return () => {
      active = false;
      unsubscribe();
      clearInterval(interval);
    };
  }, [canViewVisits]);

  return count;
}

function AdminTabs() {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(
    insets.bottom,
    Platform.select({ ios: 4, default: 8 }),
  );
  const pendingVisitsCount = usePendingVisitsCount();

  return (
    <AdminTab.Navigator
      tabBar={renderCustomTabBar}
      detachInactiveScreens={false}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: pmsAdminColors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.white,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: Platform.select({
            ios: 58 + bottomInset,
            default: 62 + bottomInset,
          }),
          paddingBottom: bottomInset,
          paddingTop: 6,
          elevation: 8,
          shadowColor: '#000000',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.05,
          shadowRadius: 8,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '700',
          marginTop: 2,
          paddingBottom: 2,
        },
        tabBarItemStyle: {
          paddingVertical: 2,
          paddingHorizontal: 0,
        },
      }}
    >
      <AdminTab.Screen
        name="AdminHomeTab"
        component={AdminDashboardScreen}
        options={{ title: 'Dashboard', tabBarIcon: tabIcon('home') }}
      />
      <AdminTab.Screen
        name="AdminPropertiesTab"
        component={AdminPropertiesTab}
        options={{ title: 'Properties', tabBarIcon: tabIcon('building') }}
      />
      <AdminTab.Screen
        name="AdminTenantsTab"
        component={AdminTenantsTab}
        options={{ title: 'Tenants', tabBarIcon: tabIcon('layers') }}
      />
      <AdminTab.Screen
        name="AdminVisitsTab"
        component={AdminVisitsTab}
        options={{
          title: 'Pro Visit',
          tabBarIcon: tabIcon('calendar'),
          tabBarBadge: pendingVisitsCount > 0 ? pendingVisitsCount : undefined,
        }}
      />
      <AdminTab.Screen
        name="AdminMoreTab"
        component={AdminMoreTab}
        options={{ title: 'More', tabBarIcon: tabIcon('menu') }}
      />
    </AdminTab.Navigator>
  );
}

function StaffTabs() {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(
    insets.bottom,
    Platform.select({ ios: 4, default: 8 }),
  );
  const pendingVisitsCount = usePendingVisitsCount();
  const role = normalizeUserRole(sessionStore.getUser());
  const isCompliance = role === 'COMPANY_COMPLIANCE_OFFICER';
  const isFieldOfficer = role === 'COMPANY_FIELD_OFFICER';
  const isAgent = role === 'COMPANY_REAL_ESTATE_AGENT';

  const initialRouteName: keyof PmsStaffTabParamList = isCompliance
    ? 'StaffReviewTrackerTab'
    : isFieldOfficer
      ? 'StaffApplicationsTab'
      : 'StaffHomeTab';

  return (
    <StaffTab.Navigator
      initialRouteName={initialRouteName}
      tabBar={renderCustomTabBar}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: pmsAdminColors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.white,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: Platform.select({
            ios: 58 + bottomInset,
            default: 62 + bottomInset,
          }),
          paddingBottom: bottomInset,
          paddingTop: 6,
          elevation: 8,
          shadowColor: '#000000',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.05,
          shadowRadius: 8,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '700',
          marginTop: 2,
          paddingBottom: 2,
        },
        tabBarItemStyle: {
          paddingVertical: 2,
          paddingHorizontal: 0,
        },
      }}
    >
      {isCompliance ? (
        <>
          <StaffTab.Screen
            name="StaffReviewTrackerTab"
            component={AdminPropertyReviewTrackerScreen}
            options={{ title: 'Reviews', tabBarIcon: tabIcon('shield') }}
          />
          <StaffTab.Screen
            name="StaffAgreementsTab"
            component={StaffAgreementsTab}
            options={{ title: 'Agreements', tabBarIcon: tabIcon('fileText') }}
          />
          <StaffTab.Screen
            name="StaffProfileTab"
            component={StaffProfileTab}
            options={{ title: 'Profile', tabBarIcon: tabIcon('user') }}
          />
        </>
      ) : isFieldOfficer ? (
        <>
          <StaffTab.Screen
            name="StaffApplicationsTab"
            component={StaffApplicationsTab}
            options={{ title: 'Applications', tabBarIcon: tabIcon('fileText') }}
          />
          <StaffTab.Screen
            name="StaffTenantsTab"
            component={StaffTenantsTab}
            options={{ title: 'Onboarding', tabBarIcon: tabIcon('layers') }}
          />
          <StaffTab.Screen
            name="StaffVisitsTab"
            component={StaffVisitsTab}
            options={{
              title: 'Visits',
              tabBarIcon: tabIcon('calendar'),
              tabBarBadge: pendingVisitsCount > 0 ? pendingVisitsCount : undefined,
            }}
          />
          <StaffTab.Screen
            name="StaffPropertiesTab"
            component={StaffPropertiesTab}
            options={{ title: 'Properties', tabBarIcon: tabIcon('building') }}
          />
          <StaffTab.Screen
            name="StaffProfileTab"
            component={StaffProfileTab}
            options={{ title: 'More', tabBarIcon: tabIcon('menu') }}
          />
        </>
      ) : isAgent ? (
        <>
          <StaffTab.Screen
            name="StaffHomeTab"
            component={StaffDashboardScreen}
            options={{ title: 'Dashboard', tabBarIcon: tabIcon('home') }}
          />
          <StaffTab.Screen
            name="StaffPropertiesTab"
            component={StaffPropertiesTab}
            options={{ title: 'Properties', tabBarIcon: tabIcon('building') }}
          />
          <StaffTab.Screen
            name="StaffVisitsTab"
            component={StaffVisitsTab}
            options={{
              title: 'Visits',
              tabBarIcon: tabIcon('calendar'),
              tabBarBadge: pendingVisitsCount > 0 ? pendingVisitsCount : undefined,
            }}
          />
          <StaffTab.Screen
            name="StaffEnquiriesTab"
            component={StaffEnquiriesTab}
            options={{ title: 'Enquiries', tabBarIcon: tabIcon('mail') }}
          />
          <StaffTab.Screen
            name="StaffProfileTab"
            component={StaffProfileTab}
            options={{ title: 'More', tabBarIcon: tabIcon('menu') }}
          />
        </>
      ) : (
        <>
          <StaffTab.Screen
            name="StaffHomeTab"
            component={StaffDashboardScreen}
            options={{ title: 'Dashboard', tabBarIcon: tabIcon('home') }}
          />
          <StaffTab.Screen
            name="StaffFollowupsTab"
            component={StaffFollowupsTab}
            options={{ title: 'Follow-ups', tabBarIcon: tabIcon('clock') }}
          />
          <StaffTab.Screen
            name="StaffVisitsTab"
            component={StaffVisitsTab}
            options={{
              title: 'Visits',
              tabBarIcon: tabIcon('calendar'),
              tabBarBadge: pendingVisitsCount > 0 ? pendingVisitsCount : undefined,
            }}
          />
          <StaffTab.Screen
            name="StaffPropertiesTab"
            component={StaffPropertiesTab}
            options={{ title: 'Properties', tabBarIcon: tabIcon('building') }}
          />
          <StaffTab.Screen
            name="StaffProfileTab"
            component={StaffProfileTab}
            options={{ title: 'Profile', tabBarIcon: tabIcon('user') }}
          />
        </>
      )}
    </StaffTab.Navigator>
  );
}

export function PmsTabNavigator({ route }: { route: { name?: string } }) {
  const role = normalizeUserRole(sessionStore.getUser());
  if (route.name === 'PmsAdminTabs' && isAdminOrPmsAdminRole(role))
    return <AdminTabs />;
  if (
    route.name === 'PmsStaffTabs' &&
    (hasPmsRole(role, 'STAFF') || isStrictAdminRole(role))
  )
    return <StaffTabs />;
  return (
    <Screen>
      <SectionHeader
        title="Access restricted"
        subtitle="This workspace is not available for your account role."
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  moreHeaderBanner: {
    backgroundColor: pmsAdminColors.primary,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    shadowColor: '#0F2440',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 6,
  },
  moreBodyWrap: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  moreHeaderWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  moreHeaderIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreHeaderCopy: {
    flex: 1,
    gap: 1,
  },
  moreHeaderEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  moreHeaderTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  menuGroupCard: {
    backgroundColor: colors.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E9DCE2',
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  menuGroupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 13,
    paddingHorizontal: spacing.md,
  },
  menuGroupRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F1F5F9',
  },
  linkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.xs + 2,
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E9DCE2',
    backgroundColor: colors.white,
  },
  accountCard: {
    marginBottom: spacing.md,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E9DCE2',
    backgroundColor: colors.white,
    padding: spacing.md,
  },
  linkCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  recordCard: {
    marginBottom: spacing.sm,
    gap: spacing.xs,
  },
  profileCard: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  profileHeaderCard: {
    marginBottom: spacing.md,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#E9DCE2',
    shadowColor: '#1D2D55',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  profileHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  profileAvatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: pmsAdminColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileHeaderInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  roleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 2,
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  profileActionsRow: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  profileActionButton: {
    flex: 1,
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  profileActionButtonActive: {
    backgroundColor: pmsAdminColors.primary,
    borderColor: pmsAdminColors.primary,
  },
  actionBtnText: {
    fontWeight: '700',
    fontSize: 12,
  },
  formButtonRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  sectionHeaderWrap: {
    marginTop: spacing.md,
    marginBottom: spacing.xs,
    paddingHorizontal: 2,
  },
  sectionCategoryTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  linkIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutCard: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FECDD3',
    backgroundColor: '#FFF5F5',
  },
  actionButton: {
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: colors.overlay,
    padding: spacing.lg,
  },
  modalCard: {
    maxHeight: '90%',
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.lg,
  },
  modalHint: {
    marginVertical: spacing.sm,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  operationError: {
    marginTop: spacing.sm,
  },
});
