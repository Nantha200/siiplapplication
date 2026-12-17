import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ImageBackground,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sessionStore } from '../api/auth';
import { getUnreadNotificationCount } from '../api/notifications';
import {
  countByStatus,
  createEmptyDashboardData,
  getAdminDashboardData,
  getStatus,
  getStaffDashboardData,
  readSummaryCount,
  type DashboardData,
} from '../api/pmsDashboard';
import {
  AppText,
  Button,
  Card,
  EmptyView,
  ErrorView,
  Icon,
  InfoNestBrand,
  NetworkBanner,
  Screen,
} from '../components';
import { useAsync } from '../hooks/useAsync';
import type { RootStackParamList } from '../types/navigation';
import type { IconName } from '../components/Icon';
import { canAccessAdminScreen, hasPmsRole, normalizeUserRole } from '../utils/pmsAccess';
import { pmsAdminColors } from '../theme/pmsAdminColors';
import { getOnboardingStage, isPaymentCleared } from './AdminScreens';
import { pmsVisitNotificationBus } from '../utils/pmsVisitNotificationBus';

type RootNav = NativeStackNavigationProp<RootStackParamList>;

const palette = {
  navy: pmsAdminColors.primary,
  blue: pmsAdminColors.primary,
  background: '#F5F7FB',
  text: '#172B4D',
  muted: '#718096',
  success: '#940106',
  warning: '#E6A23C',
  danger: '#DC4C4C',
  border: '#E7ECF3',
};

function recordLabel(record: Record<string, unknown>, fallback: string): string {
  const customerObj = record.customer && typeof record.customer === 'object' ? (record.customer as Record<string, unknown>) : null;
  const value = record.customerName ?? customerObj?.name ?? customerObj?.fullName ??
    record.name ?? record.fullName ?? record.title ?? record.propertyTitle ?? record.subject ?? record.email;
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function recordDetail(record: Record<string, unknown>): string {
  const date = record.confirmedVisitDate ?? record.preferredVisitDate ?? record.visitDate;
  const time = record.confirmedTime ?? record.preferredTime ?? record.visitTime;
  const dateStr = typeof date === 'string' ? `${date.slice(0, 10)}${typeof time === 'string' ? ` · ${time}` : ''}` : null;
  const propertyTitle = record.propertyTitle ??
    (record.property && typeof record.property === 'object' ? (record.property as Record<string, unknown>).title : null);

  return [
    record.status ?? record.enquiryStatus ?? record.leadStatus ?? record.visitStatus,
    dateStr,
    propertyTitle ?? record.city ?? record.location,
  ]
    .filter((value): value is string | number => typeof value === 'string' || typeof value === 'number')
    .map(String)
    .join(' · ');
}

function visitDateValue(record: Record<string, unknown>): string | undefined {
  const value = record.preferredVisitDate ?? record.confirmedVisitDate ?? record.visitDate;
  return typeof value === 'string' ? value : undefined;
}

function followupDateValue(record: Record<string, unknown>): string | undefined {
  const value = record.nextFollowupDate ?? record.followUpDate ?? record.nextFollowUp;
  return typeof value === 'string' ? value : undefined;
}

function localDateKey(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function upcoming(records: DashboardData['visits']): Record<string, unknown>[] | null {
  if (!records) return null;
  const today = localDateKey();
  const dated = records.filter(record => Boolean(visitDateValue(record)));
  if (!dated.length) return records.length ? null : [];
  return dated
    .filter(record => {
      const status = String(record.status ?? record.visitStatus ?? '').toUpperCase();
      const date = visitDateValue(record);
      return date && date.slice(0, 10) >= today && !['CANCELLED', 'COMPLETED'].includes(status);
    })
    .sort((a, b) => String(visitDateValue(a)).localeCompare(String(visitDateValue(b))))
    .slice(0, 4);
}

function recent(records: Record<string, unknown>[] | null): Record<string, unknown>[] | null {
  if (!records) return null;
  return [...records]
    .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))
    .slice(0, 4);
}

function getMediaGalleryCount(
  ...propertyLists: (DashboardData['properties'])[]
): number | null {
  if (propertyLists.some(properties => properties === null)) return null;
  const allProperties = propertyLists.flatMap(properties => properties ?? []);
  if (allProperties.length === 0) return 0;
  let hasMediaData = false;
  const count = allProperties.reduce((propertyCount, record) => {
    const media = record.media ?? record.propertyMedia ?? record.images;
    if (!Array.isArray(media)) return propertyCount;
    hasMediaData = true;
    return propertyCount + media.length;
  }, 0);
  return hasMediaData ? count : null;
}

function getActiveRecordCount(records: DashboardData['invitations']): number | null {
  if (!records) return null;
  if (records.length === 0) return 0;
  if (records.some(record => !getStatus(record))) return null;
  const inactive = new Set([
    'EXPIRED',
    'REVOKED',
    'CANCELLED',
    'COMPLETED',
    'USED',
    'REJECTED',
    'DECLINED',
    'APPROVED',
  ]);
  return records.filter(record => !inactive.has(getStatus(record))).length;
}

function getPipelineRecordCount(
  summary: unknown,
  records: DashboardData['invitations'],
  summaryKeys: string[],
): number | null {
  return readSummaryCount(summary, summaryKeys) ?? getActiveRecordCount(records);
}

function getStageCount(
  summary: unknown,
  records: DashboardData['onboardingRecords'],
  summaryKeys: string[],
  statusKeys: string[],
): number | null {
  const summaryCount = readSummaryCount(summary, summaryKeys);
  if (summaryCount !== null) return summaryCount;
  if (!records) return null;
  let matches = 0;
  let foundStatus = false;
  records.forEach(record => {
    const value = statusKeys
      .map(key => record[key])
      .find(candidate => typeof candidate === 'string' && candidate.trim());
    if (typeof value === 'string') {
      foundStatus = true;
      if (![
        'COMPLETED',
        'APPROVED',
        'VERIFIED',
        'PAID',
        'SETTLED',
        'DONE',
        'SIGNED',
        'REJECTED',
        'DECLINED',
        'CANCELLED',
        'EXPIRED',
      ].includes(value.toUpperCase())) {
        matches += 1;
      }
    }
  });
  return foundStatus ? matches : records.length === 0 ? 0 : null;
}

function getOnboardingStageCount(
  summary: unknown,
  records: DashboardData['onboardingRecords'],
  stage: string,
  summaryKeys: string[],
  statusKeys: string[],
): number | null {
  const nestedSummary = summary && typeof summary === 'object'
    ? (summary as Record<string, unknown>).byStage
    : undefined;
  const nestedCount = nestedSummary && typeof nestedSummary === 'object'
    ? (nestedSummary as Record<string, unknown>)[stage]
    : undefined;
  if (typeof nestedCount === 'number' && Number.isFinite(nestedCount)) return nestedCount;
  const summaryCount = readSummaryCount(summary, summaryKeys);
  if (summaryCount !== null) return summaryCount;
  if (!records) return null;
  const stageValues = records.map(record => record.currentStage ?? record.stage)
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0);
  if (stageValues.length) {
    return stageValues.filter(value => value.trim().toUpperCase() === stage).length;
  }
  return getStageCount(summary, records, summaryKeys, statusKeys);
}

function StatTile({
  title,
  value,
  icon,
  tint,
  onPress,
}: {
  title: string;
  value: number | null;
  icon: IconName;
  tint: string;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${title}: ${value === null ? 'unavailable' : value}`}
      disabled={!onPress}
      onPress={onPress}
      style={styles.statTile}>
      <View style={[styles.statIcon, { backgroundColor: tint }]}>
        <Icon name={icon} size={18} color={palette.navy} />
      </View>
      <AppText variant="h2" color={palette.text} style={styles.statValue}>
        {value === null ? '—' : String(value)}
      </AppText>
      <AppText variant="caption" color={palette.muted} numberOfLines={2}>
        {title}
      </AppText>
      {onPress ? (
        <View style={styles.statArrow}>
          <Icon name="chevronRight" size={16} color={palette.muted} />
        </View>
      ) : null}
    </Pressable>
  );
}

function DashboardHeader({
  title,
  unreadCount,
  onNotifications,
  onProfile,
}: {
  title: string;
  unreadCount: number | null;
  onNotifications: () => void;
  onProfile: () => void;
}) {
  const user = sessionStore.getUser();
  const { width } = useWindowDimensions();
  const compact = width < 390;
  const extraCompact = width < 340;
  const insets = useSafeAreaInsets();
  return (
    <View style={[
      styles.header,
      compact && styles.headerCompact,
      extraCompact && styles.headerExtraCompact,
      { paddingTop: insets.top + (compact ? 8 : 14) },
    ]}>
      <View style={[
        styles.brandRow,
        compact && styles.brandRowCompact,
        extraCompact && styles.brandRowExtraCompact,
      ]}>
        <View style={styles.headerCopy}>
          {/* {!extraCompact ? (
            <AppText variant="caption" color={palette.muted} numberOfLines={1}>
              INFONEST PROPERTY MANAGEMENT
            </AppText>
          ) : null} */}
          <InfoNestBrand size={compact ? 30 : 36} />
          {title !== 'Admin' ? (
            <>
              <AppText variant={compact ? 'h3' : 'h2'} color={palette.text} numberOfLines={1}>
                {title} Dashboard
              </AppText>
              <AppText variant="body" color={palette.muted} numberOfLines={1}>
                {user?.name || 'Staff member'}
              </AppText>
            </>
          ) : null}
        </View>
        <Card
          onPress={onNotifications}
          accessibilityLabel={unreadCount === null ? 'Notifications' : `${unreadCount} unread notifications`}
          style={[
            styles.notificationButton,
            compact && styles.notificationButtonCompact,
            extraCompact && styles.notificationButtonExtraCompact,
          ]}>
          <Icon name="bell" size={20} color={palette.navy} />
          {unreadCount !== null && unreadCount > 0 ? (
            <View style={styles.notificationBadge}>
              <AppText variant="caption" color="#FFFFFF" style={styles.notificationBadgeText}>
                {unreadCount > 9 ? '9+' : String(unreadCount)}
              </AppText>
            </View>
          ) : null}
        </Card>
        <Pressable
          onPress={onProfile}
          accessibilityRole="button"
          accessibilityLabel="Open profile"
          style={[
            styles.profileAvatar,
            compact && styles.profileAvatarCompact,
            extraCompact && styles.profileAvatarExtraCompact,
          ]}>
          <AppText variant="label" color="#FFFFFF">
            {(user?.name?.trim().charAt(0) || 'A').toUpperCase()}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

function SectionTitle({ title, action }: { title: string; action?: string }) {
  return (
    <View style={styles.sectionTitleRow}>
      <AppText variant="h3" color={palette.text}>{title}</AppText>
      {action ? <AppText variant="caption" color={palette.blue}>{action}</AppText> : null}
    </View>
  );
}

function RecordsCard({
  title,
  records,
  error,
  loading,
  emptyTitle,
  onPress,
  onPressRecord,
  viewAllLabel,
}: {
  title: string;
  records: Record<string, unknown>[] | null;
  error?: string;
  loading?: boolean;
  emptyTitle: string;
  onPress?: () => void;
  onPressRecord?: (record: Record<string, unknown>) => void;
  viewAllLabel?: string;
}) {
  return (
    <View style={styles.section}>
      <SectionTitle title={title} />
      <Card style={styles.recordsCard}>
        {error ? (
          <AppText variant="caption" color={palette.danger}>{error}</AppText>
        ) : !records && loading ? (
          <AppText variant="caption" color={palette.muted}>Loading…</AppText>
        ) : !records ? (
          <EmptyView title={emptyTitle} />
        ) : records.length === 0 ? (
          <EmptyView title={emptyTitle} />
        ) : records.slice(0, 4).map((record, index) => {
          const detail = recordDetail(record);
          const handlePress = onPressRecord ? () => onPressRecord(record) : onPress;
          return (
            <Pressable
              key={String(record.id ?? record.referenceId ?? index)}
              accessibilityRole={handlePress ? 'button' : undefined}
              accessibilityLabel={handlePress ? `Open: ${recordLabel(record, 'PMS record')}` : undefined}
              disabled={!handlePress}
              onPress={handlePress}
              style={styles.recordRow}>
              <View style={styles.recordMarker} />
              <View style={styles.recordCopy}>
                <AppText variant="label" color={palette.text} numberOfLines={1}>
                  {recordLabel(record, 'PMS record')}
                </AppText>
                {detail ? (
                  <AppText variant="caption" color={palette.muted} numberOfLines={1}>{detail}</AppText>
                ) : null}
              </View>
              <Icon name="chevronRight" size={16} color={palette.muted} />
            </Pressable>
          );
        })}
        {onPress && records?.length ? (
          <Button
            label={viewAllLabel ?? "View all enquiries"}
            variant="outline"
            style={styles.sectionButton}
            onPress={onPress}
          />
        ) : null}
      </Card>
    </View>
  );
}

function QuickAction({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: IconName;
  onPress: () => void;
}) {
  return (
    <Card onPress={onPress} accessibilityLabel={label} style={styles.quickAction}>
      <Icon name={icon} size={20} color={palette.blue} />
      <AppText variant="caption" color={palette.text} style={styles.quickLabel}>{label}</AppText>
    </Card>
  );
}

function PipelineStep({
  stage,
  title,
  value,
  icon,
  tint,
  onPress,
}: {
  stage: number;
  title: string;
  value: number | null;
  icon: IconName;
  tint: string;
  onPress: () => void;
}) {
  const activeCount = value ?? 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Stage ${stage}: ${title}, ${activeCount} active`}
      onPress={onPress}
      style={styles.pipelineStep}>
      <View style={styles.pipelineStepHeading}>
        <AppText variant="caption" color={palette.muted} style={{ fontWeight: '700', fontSize: 10 }}>STAGE {stage}</AppText>
        <View style={[
          styles.pipelineCountBadge,
          activeCount > 0 ? styles.pipelineCountBadgeActive : null,
        ]}>
          <AppText
            variant="caption"
            color={activeCount > 0 ? '#940106' : palette.navy}
            style={styles.pipelineCount}>
            {value === null ? '…' : `${activeCount} Active`}
          </AppText>
        </View>
      </View>
      <View style={[styles.pipelineIcon, { backgroundColor: tint }]}>
        <Icon name={icon} size={19} color={palette.navy} />
      </View>
      <AppText variant="label" color={palette.text} numberOfLines={1}>{title}</AppText>
      <View style={styles.pipelineLink}>
        <AppText variant="caption" color={palette.navy} style={{ fontWeight: '600' }}>Manage</AppText>
        <Icon name="arrowRight" size={13} color={palette.navy} />
      </View>
    </Pressable>
  );
}

function HubLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.hubLink}>
      <AppText variant="caption" color={palette.text} numberOfLines={1}>{label}</AppText>
      <Icon name="arrowRight" size={13} color={palette.blue} />
    </Pressable>
  );
}

function RoleDashboard({ staff = false }: { staff?: boolean }) {
  const navigation = useNavigation<RootNav>();
  const user = sessionStore.getUser();
  const role = normalizeUserRole(user);
  const isAgent = role === 'COMPANY_REAL_ESTATE_AGENT';
  const isCompliance = role === 'COMPANY_COMPLIANCE_OFFICER';
  const canViewFollowups = !isAgent && !isCompliance;
  const canViewVisitsWidget =
    role === 'ADMIN' ||
    role === 'PMS_ADMIN' ||
    role === 'STAFF' ||
    isCompliance;
  const allowed = staff
    ? hasPmsRole(user?.role, 'STAFF')
    : role === 'ADMIN' || role === 'PMS_ADMIN';
  const [unreadNotificationCount, setUnreadNotificationCount] = useState<number | null>(null);
  const [partialDashboard, setPartialDashboard] = useState(createEmptyDashboardData);
  const dashboardRequestId = useRef(0);
  const loadDashboard = useCallback(() => {
    const requestId = ++dashboardRequestId.current;
    setPartialDashboard(createEmptyDashboardData());
    if (!allowed) return Promise.resolve(createEmptyDashboardData());
    const updatePartialDashboard = (snapshot: DashboardData) => {
      if (dashboardRequestId.current === requestId) setPartialDashboard(snapshot);
    };
    return staff
      ? getStaffDashboardData(updatePartialDashboard)
      : getAdminDashboardData(updatePartialDashboard);
  }, [allowed, staff]);
  useEffect(() => () => {
    dashboardRequestId.current += 1;
  }, []);
  const { data, error, loading, reload } = useAsync<DashboardData>(loadDashboard, [staff, allowed], {
    cacheKey: staff ? 'staff_dashboard_data' : 'admin_dashboard_data',
  });
  useEffect(() => {
    if (!allowed) return undefined;
    let active = true;
    const refreshNotificationCount = () => {
      getUnreadNotificationCount()
        .then(count => {
          if (!active) return;
          setUnreadNotificationCount(count);
        })
        .catch(() => {
          if (active) setUnreadNotificationCount(0);
        });
    };
    refreshNotificationCount();
    const unsubscribeBus = pmsVisitNotificationBus.subscribe(() => {
      if (active) {
        refreshNotificationCount();
        reload();
      }
    });
    const interval = setInterval(refreshNotificationCount, 60000);
    return () => {
      active = false;
      unsubscribeBus();
      clearInterval(interval);
    };
  }, [allowed, reload]);

  if (!allowed) {
    return (
      <Screen>
        <Card style={styles.accessCard}>
          <Icon name="shield" size={30} color={palette.danger} />
          <AppText variant="h2" color={palette.text} style={styles.accessTitle}>
            {staff ? 'Staff access required' : 'Admin access required'}
          </AppText>
          <AppText color={palette.muted}>
            Sign in with an authorized {staff ? 'staff' : 'administrator'} account to view this dashboard.
          </AppText>
        </Card>
      </Screen>
    );
  }
  if (error) return <Screen><ErrorView error={error} onRetry={reload} /></Screen>;

  const dashboard = loading ? partialDashboard : data ?? partialDashboard;
  const properties = dashboard?.properties ?? null;
  const leads = staff ? dashboard?.followups ?? null : dashboard?.leads ?? null;
  const enquiries = staff ? null : dashboard?.enquiries ?? null;
  const visits = dashboard?.visits ?? null;
  const mediaGalleryCount = getMediaGalleryCount(
    properties,
    dashboard?.rentalProperties ?? null,
    dashboard?.leaseProperties ?? null,
  );
  const stageCounts = [
    // Stage 0: Invitations
    (() => {
      const summaryCount = readSummaryCount(dashboard?.tenants, [
        'activeInvitations',
        'activeInvitationCount',
        'invitationsCount',
        'invitationCount',
        'stage0Count',
      ]);
      if (summaryCount !== null) return summaryCount;
      if (!dashboard?.invitations) return 0;
      const inactive = new Set(['EXPIRED', 'REVOKED', 'CANCELLED', 'DECLINED']);
      return dashboard.invitations.filter(item => {
        const status = String(item.status ?? item.invitationStatus ?? 'SENT').toUpperCase();
        return !inactive.has(status);
      }).length;
    })(),

    // Stage 1: Applications
    (() => {
      const summaryCount = readSummaryCount(dashboard?.tenants, [
        'activeApplications',
        'activeApplicationCount',
        'applicationsCount',
        'applicationCount',
        'stage1Count',
      ]);
      if (summaryCount !== null) return summaryCount;
      if (dashboard?.applications && dashboard.applications.length > 0) {
        const inactive = new Set(['REJECTED', 'DECLINED', 'CANCELLED', 'WITHDRAWN', 'EXPIRED']);
        return dashboard.applications.filter(item => {
          const status = String(item.status ?? item.applicationStatus ?? 'SUBMITTED').toUpperCase();
          return !inactive.has(status);
        }).length;
      }
      if (dashboard?.onboardingRecords && dashboard.onboardingRecords.length > 0) {
        return dashboard.onboardingRecords.filter(r => getOnboardingStage(r as any) === 'TENANT_APPLICATION').length;
      }
      return 0;
    })(),

    // Stage 2: KYC Documents
    (() => {
      const byStage = dashboard?.tenants && typeof dashboard.tenants === 'object'
        ? (dashboard.tenants as Record<string, unknown>).byStage as Record<string, unknown> | undefined
        : undefined;
      if (byStage && typeof byStage.KYC === 'number') return Number(byStage.KYC);
      const summaryCount = readSummaryCount(dashboard?.tenants, [
        'pendingKyc',
        'pendingKycCount',
        'kycPending',
        'kycPendingCount',
        'kycReview',
        'kycReviewCount',
        'stage2Count',
      ]);
      if (summaryCount !== null) return summaryCount;
      if (!dashboard?.onboardingRecords) return 0;
      return dashboard.onboardingRecords.filter(r => getOnboardingStage(r as any) === 'KYC').length;
    })(),

    // Stage 3: Digital Agreements
    (() => {
      const byStage = dashboard?.tenants && typeof dashboard.tenants === 'object'
        ? (dashboard.tenants as Record<string, unknown>).byStage as Record<string, unknown> | undefined
        : undefined;
      if (byStage && typeof byStage.AGREEMENT === 'number') return Number(byStage.AGREEMENT);
      const summaryCount = readSummaryCount(dashboard?.tenants, [
        'pendingAgreements',
        'pendingAgreementCount',
        'agreementPending',
        'agreementPendingCount',
        'agreementsPending',
        'stage3Count',
      ]);
      if (summaryCount !== null) return summaryCount;
      if (!dashboard?.onboardingRecords) return 0;
      return dashboard.onboardingRecords.filter(r => getOnboardingStage(r as any) === 'AGREEMENT').length;
    })(),

    // Stage 4: Deposit & Rent Payment
    (() => {
      const byStage = dashboard?.tenants && typeof dashboard.tenants === 'object'
        ? (dashboard.tenants as Record<string, unknown>).byStage as Record<string, unknown> | undefined
        : undefined;
      if (byStage && typeof byStage.PAYMENT === 'number') return Number(byStage.PAYMENT);
      const summaryCount = readSummaryCount(dashboard?.tenants, [
        'pendingPayments',
        'pendingPaymentCount',
        'paymentPending',
        'paymentPendingCount',
        'stage4Count',
      ]);
      if (summaryCount !== null) return summaryCount;
      if (!dashboard?.onboardingRecords) return 0;
      return dashboard.onboardingRecords.filter(r => {
        const stage = getOnboardingStage(r as any);
        return stage === 'PAYMENT' || (!isPaymentCleared(r as any) && ['AGREEMENT', 'PAYMENT'].includes(stage));
      }).length;
    })(),

    // Stage 5: Move-In & Key Handover
    (() => {
      const byStage = dashboard?.tenants && typeof dashboard.tenants === 'object'
        ? (dashboard.tenants as Record<string, unknown>).byStage as Record<string, unknown> | undefined
        : undefined;
      if (byStage && typeof byStage.MOVE_IN === 'number') return Number(byStage.MOVE_IN);
      const summaryCount = readSummaryCount(dashboard?.tenants, [
        'pendingMoveIns',
        'pendingMoveInCount',
        'moveInPending',
        'moveInPendingCount',
        'readyForMoveIn',
        'stage5Count',
      ]);
      if (summaryCount !== null) return summaryCount;
      if (!dashboard?.onboardingRecords) return 0;
      return dashboard.onboardingRecords.filter(r => getOnboardingStage(r as any) === 'MOVE_IN').length;
    })(),
  ];
  const completedVisits = countByStatus(visits, ['COMPLETED']);
  const rentalPropertiesCount = dashboard?.rentalProperties?.length ?? 0;
  const leasePropertiesCount = dashboard?.leaseProperties?.length ?? 0;
  const masterPropertiesCount = properties?.length ?? 0;
  const totalPropertiesCount = masterPropertiesCount > 0
    ? masterPropertiesCount
    : (rentalPropertiesCount + leasePropertiesCount);

  const totalActivePipelineCases = stageCounts.reduce((acc, curr) => acc + (typeof curr === 'number' ? curr : 0), 0);
  const enquiriesCount = dashboard?.enquiries?.length ?? 0;
  const leadsCount = dashboard?.leads?.length ?? 0;
  const recentEnquiries = recent(enquiries);
  const todaysFollowups = (() => {
    if (!dashboard?.followups) return null;
    const today = localDateKey();
    return dashboard.followups.filter(item => {
      const date = followupDateValue(item);
      return typeof date === 'string' && date.slice(0, 10) === today;
    }).length;
  })();
  const recentLeads = recent(leads);
  const upcomingVisits = upcoming(visits);
  const requestedVisits = (visits ?? []).filter(item => {
    const status = String(item.status ?? item.visitStatus ?? '')
      .toUpperCase()
      .replace(/[\s-]+/g, '_');
    return ['REQUESTED', 'PENDING'].includes(status);
  });
  const upcomingVisitCount = upcomingVisits === null
    ? null
    : visits?.filter(item => {
      const status = String(item.status ?? item.visitStatus ?? '').toUpperCase();
      const date = visitDateValue(item);
      return date && date.slice(0, 10) >= localDateKey() &&
        !['CANCELLED', 'COMPLETED'].includes(status);
    }).length ?? null;
  const staffQuickActions: Array<{
    label: string;
    icon: IconName;
    screen: string;
    navigateRoot?: boolean;
  }> = [
    ...(canViewFollowups && canAccessAdminScreen(role, 'AdminInterests')
      ? [{ label: 'My Follow-ups', icon: 'clock' as const, screen: 'StaffFollowupsTab' }]
      : []),
    ...(canViewVisitsWidget && canAccessAdminScreen(role, 'AdminVisits')
      ? [{ label: 'Visits', icon: 'calendar' as const, screen: 'StaffVisitsTab' }]
      : []),
    { label: 'Properties', icon: 'building' as const, screen: 'StaffPropertiesTab' },
    ...(canAccessAdminScreen(role, 'AdminEnquiries')
      ? [{ label: 'Enquiries', icon: 'mail' as const, screen: 'StaffEnquiriesTab' }]
      : []),
    ...(canAccessAdminScreen(role, 'AdminStaff')
      ? [{ label: 'Staff', icon: 'users' as const, screen: 'AdminStaff', navigateRoot: true }]
      : []),
    ...(canAccessAdminScreen(role, 'AdminAgreements')
      ? [{ label: 'Agreements', icon: 'fileText' as const, screen: 'AdminAgreements', navigateRoot: true }]
      : []),
    { label: 'Settings', icon: 'settings' as const, screen: 'StaffProfileTab' },
  ];

  const quickActions: Array<{
    label: string;
    icon: IconName;
    screen: string;
    navigateRoot?: boolean;
  }> = staff
    ? staffQuickActions
    : role === 'PMS_ADMIN'
      ? [
        { label: 'Properties', icon: 'building' as const, screen: 'AdminProperties' },
        { label: 'My Follow-ups', icon: 'clock' as const, screen: 'AdminInterests' },
        { label: 'Visits', icon: 'calendar' as const, screen: 'AdminVisits' },
        { label: 'Invitations', icon: 'handshake' as const, screen: 'AdminInvitations' },
        { label: 'Applications', icon: 'layers' as const, screen: 'AdminApplications' },
      ]
      : [
        { label: 'Properties', icon: 'building' as const, screen: 'AdminProperties' },
        { label: 'Leads', icon: 'users' as const, screen: 'AdminInterests' },
        { label: 'Visits', icon: 'calendar' as const, screen: 'AdminVisits' },
        { label: 'Add Staff', icon: 'user' as const, screen: 'AdminStaff' },
        { label: 'Applications', icon: 'layers' as const, screen: 'AdminApplications' },
      ];

  const handleVisitPress = (record: Record<string, unknown>) => {
    const customerObj = record.customer && typeof record.customer === 'object' ? (record.customer as Record<string, unknown>) : null;
    const customer = typeof record.customerName === 'string' && record.customerName.trim()
      ? record.customerName.trim()
      : typeof customerObj?.name === 'string' && customerObj.name.trim()
        ? customerObj.name.trim()
        : typeof customerObj?.fullName === 'string' && customerObj.fullName.trim()
          ? customerObj.fullName.trim()
          : typeof record.name === 'string' && record.name.trim()
            ? record.name.trim()
            : typeof record.fullName === 'string' && record.fullName.trim()
              ? record.fullName.trim()
              : '';
    const bookingId = record.bookingId ?? record.bookingReference ?? record.referenceId ?? record.referenceCode ?? record.id;
    const visitId = record.id ?? record.bookingId;

    const navParams = {
      search: customer || (bookingId ? String(bookingId) : undefined),
      bookingId: bookingId ? String(bookingId) : undefined,
      visitId: visitId ? String(visitId) : undefined,
      customerName: customer || undefined,
    };

    if (staff) {
      (navigation as any).navigate('PmsStaffTabs', {
        screen: 'StaffVisitsTab',
        params: navParams,
      });
    } else {
      (navigation as any).navigate('PmsAdminTabs', {
        screen: 'AdminVisitsTab',
        params: navParams,
      });
    }
  };

  return (
    <Screen
      padded={false}
      contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={palette.blue} />}>
      <View style={styles.page}>
        <DashboardHeader
          title={staff ? 'Staff' : 'Admin'}
          unreadCount={unreadNotificationCount}
          onNotifications={() => navigation.navigate('Notifications')}
          onProfile={() => navigation.navigate(
            staff ? 'PmsStaffTabs' : 'PmsAdminTabs',
            { screen: staff ? 'StaffProfileTab' : 'AdminMoreTab' } as never,
          )}
        />
        <NetworkBanner />
        {loading ? (
          <AppText
            accessibilityLiveRegion="polite"
            variant="caption"
            color={palette.muted}
            style={styles.loadingStatus}>
            Loading dashboard data…
          </AppText>
        ) : null}
        <View style={styles.content}>
          {staff ? (
            <View style={styles.welcome}>
              <AppText variant="h2" color={palette.navy}>
                Welcome back, {user?.name || 'Staff Member'}
              </AppText>
              <AppText variant="body" color={palette.muted}>
                Here&apos;s what&apos;s happening across your properties today.
              </AppText>
            </View>
          ) : (
            <View style={styles.adminHero}>
              <ImageBackground
                source={require('../assets/hero.png')}
                resizeMode="cover"
                imageStyle={styles.adminHeroImage}
                style={styles.adminHeroBackground}>
                <View style={styles.adminHeroOverlay}>
                  <View style={{
                    alignSelf: 'flex-start',
                    backgroundColor: 'rgba(255, 255, 255, 0.18)',
                    borderWidth: 1,
                    borderColor: 'rgba(255, 255, 255, 0.3)',
                    borderRadius: 999,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    marginBottom: 8,
                  }}>
                    <AppText variant="caption" color="#FFFFFF" style={{ fontSize: 11, fontWeight: '700' }}>
                      {totalPropertiesCount} Properties · {stageCounts[5] ?? 0} Move-In Ready
                    </AppText>
                  </View>
                  <AppText variant="caption" color="#FFFFFF" style={styles.adminHeroDate}>
                    {new Intl.DateTimeFormat(undefined, {
                      weekday: 'long',
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    }).format(new Date())}
                  </AppText>
                  <AppText variant="h2" color="#FFFFFF" style={styles.adminHeroTitle}>
                    {user?.name ? `Welcome back, ${user.name}` : 'Welcome to InfoNest'}
                  </AppText>
                  <AppText variant="caption" color="#FFFFFF" style={styles.adminHeroSubtitle}>
                    Enterprise Property &amp; Tenant Management Dashboard. Monitor your portfolio and onboarding pipeline.
                  </AppText>
                  <View style={styles.heroActions}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => navigation.navigate('AdminInvitations')}
                      style={styles.heroPrimaryAction}>
                      <Icon name="share" size={15} color={palette.navy} />
                      <AppText variant="caption" color={palette.navy} style={{ fontWeight: '700' }}>Invite New Tenant</AppText>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => navigation.navigate('AdminProperties', { openCreate: true })}
                      style={styles.heroSecondaryAction}>
                      <Icon name="plus" size={15} color="#FFFFFF" />
                      <AppText variant="caption" color="#FFFFFF" style={{ fontWeight: '700' }}>Create Property</AppText>
                    </Pressable>
                  </View>
                </View>
              </ImageBackground>
            </View>
          )}
          {staff && requestedVisits.length > 0 ? (
            <Card style={styles.visitAlertCard}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="New property visit request"
                onPress={() => (navigation as any).navigate(
                  staff ? 'PmsStaffTabs' : 'PmsAdminTabs',
                  {
                    screen: staff ? 'StaffVisitsTab' : 'AdminVisitsTab',
                    params: requestedVisits[0]
                      ? {
                          bookingId: requestedVisits[0].id ?? requestedVisits[0].bookingId,
                          visitId: requestedVisits[0].id ?? requestedVisits[0].bookingId,
                        }
                      : undefined,
                  },
                )}
                style={styles.visitAlertPressable}>
                <View style={styles.visitAlertIconWrap}>
                  <Icon name="calendar" size={20} color="#FFFFFF" />
                </View>
                <View style={styles.visitAlertBody}>
                  <View style={styles.visitAlertHeaderRow}>
                    <AppText variant="label" color="#991B1B" style={styles.visitAlertTitle}>
                      New Visit Request{requestedVisits.length > 1 ? `s (${requestedVisits.length})` : ''}
                    </AppText>
                    <View style={styles.visitAlertBadge}>
                      <AppText variant="caption" style={styles.visitAlertBadgeText}>ACTION REQUIRED</AppText>
                    </View>
                  </View>
                  <AppText variant="caption" color={palette.text} style={styles.visitAlertSubtitle} numberOfLines={2}>
                    {requestedVisits[0]
                      ? `${recordLabel(requestedVisits[0], 'Customer')} requested a visit for ${recordDetail(requestedVisits[0])}. Tap to review and confirm.`
                      : `${requestedVisits.length} customer visit request${requestedVisits.length > 1 ? 's' : ''} awaiting confirmation.`}
                  </AppText>
                </View>
                <Icon name="chevronRight" size={18} color="#991B1B" />
              </Pressable>
            </Card>
          ) : null}
          {staff ? (
            <View style={styles.statsGrid}>
              <StatTile title="Assigned Follow-ups" value={leads?.length ?? null} icon="users" tint="#EAF2FC" />
              <StatTile title="Today's Follow-ups" value={todaysFollowups} icon="clock" tint="#FFF5E7" />
              <StatTile title="Upcoming Visits" value={upcomingVisitCount} icon="calendar" tint="#EAF7F1" />
              <StatTile title="Completed Visits" value={completedVisits} icon="check" tint="#EEF2FF" />
            </View>
          ) : null}

          {!staff ? (
            <>
              {/* 1. Exclusive KPI Overview */}
              <View style={styles.kpiSection}>
                <View style={styles.kpiSectionHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                    <Icon name="grid" size={16} color={pmsAdminColors.primary} />
                    <AppText variant="h3" color={palette.text} style={{ fontWeight: '800', fontSize: 15 }}>
                      Exclusive Overview
                    </AppText>
                  </View>
                </View>

                <View style={styles.kpiGrid}>
                  {/* KPI 1: Properties */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Properties"
                    onPress={() => navigation.navigate('AdminProperties')}
                    style={styles.kpiCard}>
                    <View style={styles.kpiTopRow}>
                      <View style={[styles.kpiIconWrap, { backgroundColor: '#FDF2F4' }]}>
                        <Icon name="building" size={18} color="#7F1D1D" />
                      </View>
                      <Icon name="chevronRight" size={14} color="#94A3B8" />
                    </View>
                    <AppText variant="h2" color="#0F172A" style={styles.kpiValue}>
                      {totalPropertiesCount}
                    </AppText>
                    <AppText variant="label" color="#0F172A" style={styles.kpiTitle}>
                      Properties
                    </AppText>
                    <AppText variant="caption" color="#64748B" style={styles.kpiSubtitle} numberOfLines={1}>
                      All property listings
                    </AppText>
                  </Pressable>

                  {/* KPI 2: Customer Enquiries */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Customer Enquiries"
                    onPress={() => navigation.navigate('AdminEnquiries')}
                    style={styles.kpiCard}>
                    <View style={styles.kpiTopRow}>
                      <View style={[styles.kpiIconWrap, { backgroundColor: '#F0F9FF' }]}>
                        <Icon name="users" size={18} color="#0284C7" />
                      </View>
                      <Icon name="chevronRight" size={14} color="#94A3B8" />
                    </View>
                    <AppText variant="h2" color="#0F172A" style={styles.kpiValue}>
                      {enquiriesCount}
                    </AppText>
                    <AppText variant="label" color="#0F172A" style={styles.kpiTitle}>
                      Customer Enquiries
                    </AppText>
                    <AppText variant="caption" color="#64748B" style={styles.kpiSubtitle} numberOfLines={1}>
                      Review customer requests
                    </AppText>
                  </Pressable>

                  {/* KPI 3: Move-In Ready */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Move-In Ready"
                    onPress={() => navigation.navigate('AdminMoveIn')}
                    style={styles.kpiCard}>
                    <View style={styles.kpiTopRow}>
                      <View style={[styles.kpiIconWrap, { backgroundColor: '#FDF2F2' }]}>
                        <Icon name="key" size={18} color="#940106" />
                      </View>
                      <Icon name="chevronRight" size={14} color="#94A3B8" />
                    </View>
                    <AppText variant="h2" color="#0F172A" style={styles.kpiValue}>
                      {stageCounts[5] ?? 0}
                    </AppText>
                    <AppText variant="label" color="#0F172A" style={styles.kpiTitle}>
                      Move-In Ready
                    </AppText>
                    <AppText variant="caption" color="#64748B" style={styles.kpiSubtitle} numberOfLines={1}>
                      Key Handover Stage
                    </AppText>
                  </Pressable>

                  {/* KPI 4: Property Interest History */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Property Interested History and Follow-ups"
                    onPress={() => navigation.navigate('AdminInterests')}
                    style={styles.kpiCard}>
                    <View style={styles.kpiTopRow}>
                      <View style={[styles.kpiIconWrap, { backgroundColor: '#FFF1F2' }]}>
                        <Icon name="heart" size={18} color="#BE123C" />
                      </View>
                      <Icon name="chevronRight" size={14} color="#94A3B8" />
                    </View>
                    <AppText variant="h2" color="#0F172A" style={styles.kpiValue}>
                      {leadsCount}
                    </AppText>
                    <AppText variant="label" color="#0F172A" style={styles.kpiTitle} numberOfLines={1}>
                      Lead Follow-ups
                    </AppText>
                    <AppText variant="caption" color="#64748B" style={styles.kpiSubtitle} numberOfLines={1}>
                      Customer interest &amp; leads
                    </AppText>
                  </Pressable>
                </View>
              </View>

              {/* 2. Tenant Onboarding Pipeline */}
              <View style={styles.pipelineCard}>
                <View style={styles.pipelineTitleRow}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                      <Icon name="layers" size={18} color={pmsAdminColors.primary} />
                      <AppText variant="h3" color={palette.text} style={{ fontWeight: '800', fontSize: 16 }}>
                        Tenant Onboarding Pipeline
                      </AppText>
                    </View>
                    <AppText variant="caption" color={palette.muted} style={{ marginTop: 2 }}>
                      End-to-end lifecycle tracking from invitation to handover
                    </AppText>
                  </View>
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.pipelineSteps}>
                  <PipelineStep stage={0} title="Invitations" value={stageCounts[0]} icon="share" tint="#EEF2FF"
                    onPress={() => navigation.navigate('AdminInvitations')} />
                  <PipelineStep stage={1} title="Applications" value={stageCounts[1]} icon="fileText" tint="#FAF5FF"
                    onPress={() => navigation.navigate('AdminApplications')} />
                  <PipelineStep stage={2} title="KYC Docs" value={stageCounts[2]} icon="shield" tint="#FFFBEB"
                    onPress={() => navigation.navigate('AdminKyc')} />
                  <PipelineStep stage={3} title="Agreements" value={stageCounts[3]} icon="edit" tint="#FEF2F2"
                    onPress={() => navigation.navigate('AdminAgreements')} />
                  <PipelineStep stage={4} title="Payments" value={stageCounts[4]} icon="creditCard" tint="#FDF2F2"
                    onPress={() => navigation.navigate('AdminPayments')} />
                  <PipelineStep stage={5} title="Move-In & Keys" value={stageCounts[5]} icon="key" tint="#FDF2F2"
                    onPress={() => navigation.navigate('AdminMoveIn')} />
                </ScrollView>
              </View>

              {/* 3. Operational Command Hubs (3 Structured Cards) */}
              <View style={styles.hubsGrid}>
                {/* Hub 1: Property Portfolio */}
                <View style={styles.hubCard}>
                  <View style={styles.hubHeading}>
                    <View style={[styles.featureIcon, { backgroundColor: '#FDF2F4' }]}>
                      <Icon name="building" size={20} color="#7F1D1D" />
                    </View>
                    <View style={styles.hubHeadingCopy}>
                      <AppText variant="label" color={palette.text} style={{ fontWeight: '700', fontSize: 14 }}>
                        Portfolio &amp; Listings
                      </AppText>
                      <AppText variant="caption" color={palette.muted}>
                        Manage the property portfolio.
                      </AppText>
                    </View>
                  </View>
                  <View style={styles.hubLinks}>
                    <HubLink label={`Master Portfolio (${masterPropertiesCount})`} onPress={() => navigation.navigate('AdminProperties')} />
                    <HubLink label="+ Add Property" onPress={() => navigation.navigate('AdminProperties', { openCreate: true })} />
                  </View>
                </View>

                {/* Hub 2: Tenancy & Agreements */}
                <View style={styles.hubCard}>
                  <View style={styles.hubHeading}>
                    <View style={[styles.featureIcon, { backgroundColor: '#F5F3FF' }]}>
                      <Icon name="fileText" size={20} color="#6D28D9" />
                    </View>
                    <View style={styles.hubHeadingCopy}>
                      <AppText variant="label" color={palette.text} style={{ fontWeight: '700', fontSize: 14 }}>
                        Tenancy &amp; Agreements
                      </AppText>
                      <AppText variant="caption" color={palette.muted}>
                        Contracts, payment verifications &amp; move-in.
                      </AppText>
                    </View>
                  </View>
                  <View style={styles.hubLinks}>
                    <HubLink label="Digital Agreements" onPress={() => navigation.navigate('AdminAgreements')} />
                    <HubLink label="Payment Verifications" onPress={() => navigation.navigate('AdminPayments')} />
                    <HubLink label="Move-In &amp; Keys" onPress={() => navigation.navigate('AdminMoveIn')} />
                    <HubLink label="Tenants Registry" onPress={() => navigation.navigate('AdminTenants')} />
                  </View>
                </View>

                {/* Hub 3: Operations & System Access */}
                <View style={styles.hubCard}>
                  <View style={styles.hubHeading}>
                    <View style={[styles.featureIcon, { backgroundColor: '#F0F9FF' }]}>
                      <Icon name="users" size={20} color="#0284C7" />
                    </View>
                    <View style={styles.hubHeadingCopy}>
                      <AppText variant="label" color={palette.text} style={{ fontWeight: '700', fontSize: 14 }}>
                        Operations &amp; Access
                      </AppText>
                      <AppText variant="caption" color={palette.muted}>
                        Customer enquiries, visits &amp; staff accounts.
                      </AppText>
                    </View>
                  </View>
                  <View style={styles.hubLinks}>
                    <HubLink label={`Customer Enquiries (${enquiriesCount})`} onPress={() => navigation.navigate('AdminEnquiries')} />
                    <HubLink label="Site Visits Schedule" onPress={() => navigation.navigate('AdminVisits')} />
                    <HubLink label="Staff &amp; Roles" onPress={() => navigation.navigate('AdminStaff')} />
                    <HubLink label="Registered Users" onPress={() => navigation.navigate('AdminUsers')} />
                  </View>
                </View>
              </View>

              {/* 4. Recent Customer Enquiries Feed for Admin */}
              <RecordsCard
                title="Recent customer enquiries"
                records={recentEnquiries}
                error={dashboard?.errors.find(item => item.startsWith('Enquiries:'))}
                loading={loading}
                emptyTitle="No recent customer enquiries"
                onPress={() => navigation.navigate('AdminEnquiries')}
                onPressRecord={() => navigation.navigate('AdminEnquiries')}
                viewAllLabel="View all enquiries"
              />
            </>
          ) : null}

          {staff ? <View style={styles.section}>
            <SectionTitle title="Quick actions" />
            <View style={styles.quickGrid}>
              {quickActions.map(action => (
                <QuickAction
                  key={action.label}
                  label={action.label}
                  icon={action.icon}
                  onPress={() => staff && !action.navigateRoot
                    ? navigation.navigate('PmsStaffTabs', { screen: action.screen } as never)
                    : navigation.navigate(action.screen as never)}
                />
              ))}
            </View>
          </View> : null}

          {staff && isAgent ? (
            <>
              <View style={styles.section}>
                <SectionTitle title="Portfolio & Enquiries" />
                <View style={styles.kpiGrid}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => navigation.navigate('AdminRent')}
                    style={styles.kpiCard}>
                    <View style={styles.kpiTopRow}>
                      <View style={[styles.kpiIconWrap, { backgroundColor: '#FDF2F2' }]}>
                        <Icon name="building" size={18} color="#940106" />
                      </View>
                      <Icon name="chevronRight" size={14} color="#94A3B8" />
                    </View>
                    <AppText variant="h2" color="#0F172A" style={styles.kpiValue}>
                      {rentalPropertiesCount}
                    </AppText>
                    <AppText variant="label" color="#0F172A" style={styles.kpiTitle}>
                      Rent Properties
                    </AppText>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    onPress={() => navigation.navigate('AdminLease')}
                    style={styles.kpiCard}>
                    <View style={styles.kpiTopRow}>
                      <View style={[styles.kpiIconWrap, { backgroundColor: '#FDF2F2' }]}>
                        <Icon name="fileText" size={18} color="#940106" />
                      </View>
                      <Icon name="chevronRight" size={14} color="#94A3B8" />
                    </View>
                    <AppText variant="h2" color="#0F172A" style={styles.kpiValue}>
                      {leasePropertiesCount}
                    </AppText>
                    <AppText variant="label" color="#0F172A" style={styles.kpiTitle}>
                      Lease Properties
                    </AppText>
                  </Pressable>
                </View>
              </View>

              <RecordsCard
                title="Recent customer enquiries"
                records={recentEnquiries}
                loading={loading}
                emptyTitle="No recent customer enquiries"
                onPress={() => navigation.navigate('AdminEnquiries')}
                onPressRecord={() => navigation.navigate('AdminEnquiries')}
                viewAllLabel="View all enquiries"
              />
            </>
          ) : null}

          {staff && canViewFollowups ? (
            <>
              <RecordsCard
                title="Today's tasks & pending follow-ups"
                records={recentLeads}
                error={dashboard?.errors.find(item => item.startsWith('Assigned follow-ups:'))}
                loading={loading}
                emptyTitle="No assigned follow-ups"
              />
              <RecordsCard
                title="Recently assigned follow-ups"
                records={recentLeads}
                loading={loading}
                emptyTitle="No assigned leads"
              />
              <RecordsCard
                title="Recent follow-up activity"
                records={dashboard?.followups ?? null}
                loading={loading}
                emptyTitle="No recent follow-up activity"
              />
            </>
          ) : null}

          {canViewVisitsWidget ? (
            <RecordsCard
              title="Upcoming property visits"
              records={upcomingVisits}
              error={dashboard?.errors.find(item => item.startsWith('Visits:') || item.startsWith('Property visits:'))}
              loading={loading}
              emptyTitle="No upcoming visits"
              onPress={() => (navigation as any).navigate(
                staff ? 'PmsStaffTabs' : 'PmsAdminTabs',
                { screen: staff ? 'StaffVisitsTab' : 'AdminVisitsTab' },
              )}
              onPressRecord={handleVisitPress}
              viewAllLabel="View all property visits"
            />
          ) : null}
        </View>
      </View>
    </Screen>
  );
}

export function AdminDashboardScreen() {
  return <RoleDashboard />;
}

export function StaffDashboardScreen() {
  return <RoleDashboard staff />;
}

const styles = StyleSheet.create({
  loadingStatus: {
    paddingHorizontal: 18,
    paddingTop: 8,
  },
  page: {
    flex: 1,
    backgroundColor: palette.background,
  },
  header: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 18,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  headerCompact: {
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  headerExtraCompact: {
    paddingHorizontal: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandRowCompact: {
    gap: 8,
  },
  brandRowExtraCompact: {
    gap: 6,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  notificationButtonCompact: {
    padding: 9,
  },
  notificationButtonExtraCompact: {
    padding: 7,
  },
  profileAvatarCompact: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginLeft: 0,
  },
  profileAvatarExtraCompact: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  notificationButton: {
    padding: 12,
    borderRadius: 24,
    position: 'relative',
  },
  notificationBadge: {
    position: 'absolute',
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 9,
    top: 3,
    right: 3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#7A1B2E',
  },
  notificationBadgeText: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '800',
  },
  profileAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
    backgroundColor: palette.navy,
  },
  content: {
    width: '100%',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
  },
  welcome: {
    gap: 4,
    marginBottom: 18,
  },
  adminHero: {
    overflow: 'hidden',
    marginBottom: 20,
    borderRadius: 20,
    backgroundColor: pmsAdminColors.primary,
    shadowColor: '#0F2440',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 5,
  },
  adminHeroBackground: {
    minHeight: 184,
  },
  adminHeroImage: {
    borderRadius: 20,
  },
  adminHeroOverlay: {
    flex: 1,
    minHeight: 184,
    justifyContent: 'center',
    padding: 18,
    backgroundColor: 'rgba(95, 18, 39, 0.78)',
  },
  adminHeroDate: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginBottom: 10,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  adminHeroTitle: {
    marginBottom: 4,
    fontWeight: '800',
  },
  adminHeroSubtitle: {
    maxWidth: 430,
    lineHeight: 18,
    opacity: 0.9,
  },
  heroActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  heroPrimaryAction: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
    borderRadius: 99,
    backgroundColor: '#FFFFFF',
  },
  heroSecondaryAction: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.7)',
    borderRadius: 99,
    backgroundColor: 'rgba(95, 18, 39, 0.4)',
  },
  kpiSection: {
    marginTop: 4,
    marginBottom: 6,
  },
  kpiSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    flexBasis: '48%',
    flexGrow: 1,
    minHeight: 112,
    padding: 13,
    backgroundColor: '#FFFFFF',
    borderColor: '#DCE5F0',
    borderWidth: 1,
    borderRadius: 16,
    shadowColor: palette.navy,
    shadowOpacity: 0.045,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  kpiTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  kpiIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiActivePill: {
    backgroundColor: '#FDF2F2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  kpiValue: {
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 26,
    color: '#0F172A',
    letterSpacing: -0.5,
  },
  kpiTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginTop: 3,
  },
  kpiSubtitle: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  pipelineTotalBadge: {
    backgroundColor: '#FDF2F2',
    borderColor: '#F5C2C4',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  metricsHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  syncAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    padding: 5,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statTile: {
    position: 'relative',
    flexBasis: '48%',
    flexGrow: 1,
    minHeight: 96,
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 16,
    shadowColor: palette.navy,
    shadowOpacity: 0.045,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  statArrow: {
    position: 'absolute',
    top: 14,
    right: 12,
  },
  featureIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: pmsAdminColors.primaryLight,
  },
  statIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    marginTop: 7,
    marginBottom: 2,
  },
  pipelineCard: {
    marginTop: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
  },
  pipelineTitleRow: {
    marginBottom: 12,
  },
  pipelineSteps: {
    gap: 8,
    paddingBottom: 2,
  },
  pipelineStep: {
    width: 128,
    minHeight: 142,
    padding: 10,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 14,
    backgroundColor: '#FCFDFF',
  },
  pipelineStepHeading: {
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  pipelineCountBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  pipelineCountBadgeActive: {
    backgroundColor: '#FDF2F2',
  },
  pipelineCount: {
    fontSize: 9,
    fontWeight: '800',
  },
  pipelineIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 9,
    marginBottom: 8,
    borderRadius: 9,
  },
  pipelineLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 'auto',
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.border,
  },
  hubsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 14,
  },
  hubCard: {
    flexGrow: 1,
    flexBasis: '100%',
    padding: 14,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    shadowColor: palette.navy,
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  hubHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  hubHeadingCopy: {
    flex: 1,
    gap: 3,
  },
  rentalHubIcon: {
    backgroundColor: '#EAF2FC',
  },
  visitsHubIcon: {
    backgroundColor: '#FFF4E5',
  },
  hubLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  hubLink: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 135,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 12,
    backgroundColor: '#F9FAFD',
  },
  section: {
    marginTop: 22,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  quickGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  quickAction: {
    width: '48%',
    minHeight: 86,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 14,
  },
  quickLabel: {
    marginTop: 7,
    textAlign: 'center',
    fontSize: 12,
    flexShrink: 1,
  },
  recordsCard: {
    width: '100%',
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  recordRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomColor: palette.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  recordMarker: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.blue,
    marginRight: 10,
  },
  recordCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  sectionButton: {
    marginTop: 6,
  },
  accessCard: {
    gap: 10,
  },
  accessTitle: {
    marginTop: 4,
  },
  visitAlertCard: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 0,
    marginBottom: 14,
    overflow: 'hidden',
  },
  visitAlertPressable: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 12,
  },
  visitAlertIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  visitAlertBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  visitAlertHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  visitAlertTitle: {
    fontWeight: '800',
    fontSize: 13,
  },
  visitAlertBadge: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  visitAlertBadgeText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 9,
    letterSpacing: 0.5,
  },
  visitAlertSubtitle: {
    fontSize: 11,
    lineHeight: 15,
  },
});
