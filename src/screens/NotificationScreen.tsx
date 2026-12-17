import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getMyNotifications,
  getUnreadNotificationCount,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  NOTIFICATION_PAGE_SIZE,
  type CustomerNotification,
} from '../api/notifications';
import { sessionStore } from '../api/auth';
import {
  AppText,
  Card,
  EmptyView,
  ErrorView,
  Icon,
  LoadingView,
  Screen,
} from '../components';
import { colors, radius, spacing } from '../theme';
import type { RootStackParamList } from '../types/navigation';

type Nav = NativeStackNavigationProp<RootStackParamList>;
const BRAND_NAVY = '#17365D';
const BRAND_TEAL = '#940106';
const BRAND_TEAL_DARK = '#940106';

export type NotificationFilterTab = 'ALL' | 'UNREAD' | 'VISITS' | 'TENANCY';

function formatNotificationRelativeTime(value: string): string {
  const normalized = value.replace(/(\.\d{3})\d+/, '$1');
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;

  const now = Date.now();
  const diffMs = now - date.getTime();
  if (diffMs < 0) return 'Just now';

  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return 'Just now';

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function getCategoryMeta(item: CustomerNotification) {
  const type = (item.notificationType || '').toUpperCase();
  const ref = (item.referenceType || '').toUpperCase();
  const action = (item.actionUrl || '').toLowerCase();

  if (type.includes('VISIT') || ref.includes('VISIT') || action.includes('visit')) {
    return {
      label: 'Site Visit',
      icon: 'calendar' as const,
      color: '#2563EB',
      bg: '#EFF6FF',
      borderColor: '#DBEAFE',
      actionPrompt: action.includes('feedback') ? 'Submit Feedback' : 'View Visit',
    };
  }

  if (type.includes('INVITATION') || ref.includes('INVITATION') || action.includes('invitation')) {
    return {
      label: 'Invitation',
      icon: 'star' as const,
      color: '#D97706',
      bg: '#FEF3C7',
      borderColor: '#FDE68A',
      actionPrompt: 'Review Invitation',
    };
  }

  if (type.includes('KYC') || action.includes('kyc')) {
    return {
      label: 'Tenant KYC',
      icon: 'shield' as const,
      color: '#7C3AED',
      bg: '#F5F3FF',
      borderColor: '#DDD6FE',
      actionPrompt: 'Complete KYC',
    };
  }

  if (type.includes('AGREEMENT') || ref.includes('AGREEMENT') || action.includes('agreement')) {
    return {
      label: 'Agreement',
      icon: 'fileText' as const,
      color: '#940106',
      bg: '#FDF2F2',
      borderColor: '#F5C2C4',
      actionPrompt: 'View Agreement',
    };
  }

  if (type.includes('PAYMENT') || ref.includes('PAYMENT') || action.includes('payment')) {
    return {
      label: 'Payment',
      icon: 'receipt' as const,
      color: '#940106',
      bg: '#F0FDFA',
      borderColor: '#F5C2C4',
      actionPrompt: 'View Payment',
    };
  }

  if (type.includes('PROPERTY') || type.includes('RENT') || type.includes('LEASE')) {
    return {
      label: 'Property',
      icon: 'pentagonHome' as const,
      color: '#EA580C',
      bg: '#FFF7ED',
      borderColor: '#FFEDD5',
      actionPrompt: 'Explore Property',
    };
  }

  return {
    label: 'Alert',
    icon: 'bell' as const,
    color: '#475569',
    bg: '#F1F5F9',
    borderColor: '#E2E8F0',
    actionPrompt: 'View Details',
  };
}

export function NotificationScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const [notifications, setNotifications] = useState<CustomerNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasNext, setHasNext] = useState(false);
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [activeTab, setActiveTab] = useState<NotificationFilterTab>('ALL');
  const markingReadIdsRef = useRef(new Set<string>());

  const loadFirstPage = useCallback(async (isRefresh = false) => {
    if (!sessionStore.isAuthenticated()) {
      setError('Please sign in to view your notifications.');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    setActionError(null);

    try {
      const [pageResult, countResult] = await Promise.allSettled([
        getMyNotifications(0, NOTIFICATION_PAGE_SIZE),
        getUnreadNotificationCount(),
      ]);

      if (pageResult.status === 'rejected') throw pageResult.reason;

      setNotifications(pageResult.value.items);
      setHasNext(pageResult.value.hasNext);
      setPage(0);
      if (countResult.status === 'fulfilled') {
        setUnreadCount(countResult.value);
      } else if (!pageResult.value.hasNext) {
        setUnreadCount(pageResult.value.items.filter(item => !item.read).length);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Failed to load notifications.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadFirstPage().catch(() => undefined);
      const interval = setInterval(() => {
        getUnreadNotificationCount()
          .then(setUnreadCount)
          .catch(() => setUnreadCount(0));
      }, 60000);
      return () => clearInterval(interval);
    }, [loadFirstPage]),
  );

  const handleLoadMore = async () => {
    if (loadingMore || !hasNext) return;
    setLoadingMore(true);
    setActionError(null);
    try {
      const nextPage = page + 1;
      const result = await getMyNotifications(nextPage, NOTIFICATION_PAGE_SIZE);
      setNotifications(current => {
        const existingIds = new Set(current.map(item => String(item.id)));
        return [...current, ...result.items.filter(item => !existingIds.has(String(item.id)))];
      });
      setHasNext(result.hasNext);
      setPage(nextPage);
    } catch (loadError) {
      setActionError(loadError instanceof Error ? loadError.message : 'Could not load more notifications.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAllRead || unreadCount === 0) return;
    setMarkingAllRead(true);
    setActionError(null);
    try {
      await markAllNotificationsAsRead();
      setNotifications(current => current.map(item => ({ ...item, read: true })));
      setUnreadCount(0);
    } catch (markError) {
      setActionError(markError instanceof Error ? markError.message : 'Could not mark notifications as read.');
    } finally {
      setMarkingAllRead(false);
    }
  };

  const navigateToAction = (notification: CustomerNotification) => {
    const userRole = sessionStore.getUser()?.role?.toUpperCase();
    const isPmsUser = userRole === 'ADMIN' || userRole === 'PMS_ADMIN' || userRole === 'STAFF';
    const action = notification.actionUrl
      ?.replace(/^https?:\/\/[^/]+/i, '')
      .split('?')[0]
      .replace(/\/+$/, '')
      .toLowerCase();
    const type = notification.notificationType?.toUpperCase() || '';
    const referenceType = notification.referenceType?.toUpperCase() || '';
    const invitationIdFromUrl = notification.actionUrl?.match(
      /(?:tenant-application-invitations\/|[?&](?:invitationId|invitation_id)=)(\d+)/i,
    )?.[1];
    const invitationToken = notification.actionUrl?.match(/[?&](?:token|invitationToken)=([^&]+)/i)?.[1]
      ?? notification.actionUrl?.match(/tenant-application-invitations\/accept\/([^/?]+)/i)?.[1];
    const invitationReference = type.includes('INVITATION') || referenceType.includes('INVITATION')
      ? notification.referenceId
      : undefined;
    const invitationId = invitationReference != null && /^\d+$/.test(String(invitationReference))
      ? Number(invitationReference)
      : invitationIdFromUrl
        ? Number(invitationIdFromUrl)
        : undefined;
    const feedbackToken = notification.actionUrl?.match(/[?&]token=([^&]+)/i)?.[1]
      ?? notification.actionUrl?.match(/property-visit-feedback\/([^/?]+)/i)?.[1];
    const bookingIdValue = referenceType.includes('VISIT') ? notification.referenceId : undefined;
    const bookingId = bookingIdValue != null && /^\d+$/.test(String(bookingIdValue))
      ? Number(bookingIdValue)
      : undefined;

    if (!isPmsUser && (
      type.includes('INVITATION') ||
      referenceType.includes('INVITATION') ||
      invitationIdFromUrl ||
      invitationToken
    )) {
      nav.navigate('MyTenancy', { invitationId, invitationToken, section: 'APPLICATION' });
      return;
    }

    if (type.includes('FEEDBACK') || action?.includes('feedback')) {
      if (isPmsUser) nav.navigate('AdminVisits');
      else nav.navigate('MyVisits', { section: 'FEEDBACK', bookingId, feedbackToken });
      return;
    }

    if (isPmsUser) {
      if (action === '/property-visits' || action === '/my-bookings' || type.includes('VISIT')) {
        nav.navigate('AdminVisits');
      } else if (action === '/rent/enquiries' || (type.includes('ENQUIRY') && type.includes('RENT'))) {
        nav.navigate('AdminRentEnquiries');
      } else if (action === '/lease/enquiries' || (type.includes('ENQUIRY') && type.includes('LEASE'))) {
        nav.navigate('AdminLeaseEnquiries');
      } else if (action === '/tenant/kyc') {
        nav.navigate('AdminKyc');
      } else if (action === '/tenant/agreements' || type.includes('AGREEMENT')) {
        nav.navigate('AdminAgreements');
      } else if (
        action === '/tenant/applications' ||
        action === '/applications' ||
        type.includes('APPLICATION')
      ) {
        nav.navigate('AdminApplications');
      } else if (action === '/tenant-applications' && type.includes('INVITATION')) {
        if (userRole === 'ADMIN' || userRole === 'PMS_ADMIN') {
          nav.navigate('AdminInvitations');
        } else {
          nav.navigate('AdminApplications');
        }
      } else if (action === '/tenant-applications' && !invitationId && !invitationToken) {
        nav.navigate('AdminApplications');
      } else if (action === '/rent' || action === '/rent/properties') {
        nav.navigate('AdminRent');
      } else if (action === '/lease' || action === '/lease/properties') {
        nav.navigate('AdminLease');
      } else {
        nav.navigate('AdminDashboard');
      }
      return;
    }

    const appIdFromUrl = notification.actionUrl?.match(/[?&](?:applicationId|tenantApplicationId)=([^&]+)/i)?.[1]
      ?? notification.actionUrl?.match(/applications?\/(\d+)/i)?.[1];
    const appIdFromRef =
      referenceType.includes('APPLICATION') &&
      notification.referenceId != null &&
      /^\d+$/.test(String(notification.referenceId))
        ? String(notification.referenceId)
        : undefined;
    const targetApplicationId = appIdFromUrl || appIdFromRef;

    if (action === '/tenant/kyc' || type.includes('KYC')) {
      nav.navigate('MyTenancy', { section: 'KYC', applicationId: targetApplicationId, preferLatest: true });
    } else if (
      action === '/tenant/agreements' ||
      action === '/agreements' ||
      type.includes('AGREEMENT')
    ) {
      nav.navigate('MyTenancy', { section: 'AGREEMENTS', applicationId: targetApplicationId, preferLatest: true });
    } else if (action === '/tenant/payments' || type.includes('PAYMENT')) {
      nav.navigate('MyTenancy', { section: 'PAYMENTS', applicationId: targetApplicationId, preferLatest: true });
    } else if (
      action === '/tenant/move-in' ||
      type.includes('MOVE_IN') ||
      type.includes('MOVEIN')
    ) {
      nav.navigate('MyTenancy', { section: 'PROGRESS', applicationId: targetApplicationId, preferLatest: true });
    } else if (
      action === '/tenant-applications' ||
      action === '/tenant/applications' ||
      action === '/applications' ||
      type.includes('APPLICATION')
    ) {
      nav.navigate('MyTenancy', { section: 'APPLICATION', applicationId: targetApplicationId, preferLatest: true });
    } else if (action === '/rent' || action === '/rent/properties') {
      nav.navigate('Tabs', { screen: 'LeaseTab' });
    } else if (action === '/lease' || action === '/lease/properties') {
      nav.navigate('Tabs', { screen: 'LeaseTab' });
    } else if (action === '/my-visits' || type.includes('VISIT')) {
      nav.navigate('MyVisits');
    } else if (action === '/owner/properties' || action === '/my-listings') {
      nav.navigate('OwnerListings');
    } else {
      if (sessionStore.getUser()?.role === 'CUSTOMER') {
        nav.navigate('MyTenancy');
      } else {
        nav.navigate('Tabs', { screen: 'DashboardTab' });
      }
    }
  };

  const markItemRead = async (item: CustomerNotification): Promise<boolean> => {
    if (item.read) return true;
    const itemKey = String(item.id);
    if (markingReadIdsRef.current.has(itemKey) || markingAllRead) return false;
    markingReadIdsRef.current.add(itemKey);
    setNotifications(current => current.map(notification =>
      String(notification.id) === String(item.id) ? { ...notification, read: true } : notification,
    ));
    setUnreadCount(count => Math.max(0, count - 1));
    setActionError(null);
    try {
      await markNotificationAsRead(item.id);
      return true;
    } catch (markError) {
      setNotifications(current => current.map(notification =>
        String(notification.id) === itemKey ? { ...notification, read: false } : notification,
      ));
      setUnreadCount(count => count + 1);
      setActionError(markError instanceof Error
        ? markError.message
        : 'Could not mark this notification as read.');
      return false;
    } finally {
      markingReadIdsRef.current.delete(itemKey);
    }
  };

  const handlePressItem = async (item: CustomerNotification) => {
    setActionError(null);
    if (!item.read) {
      if (!await markItemRead(item)) return;
    }
    navigateToAction(item);
  };

  // Filter calculations
  const filteredNotifications = useMemo(() => {
    if (activeTab === 'ALL') return notifications;
    if (activeTab === 'UNREAD') return notifications.filter(item => !item.read);
    if (activeTab === 'VISITS') {
      return notifications.filter(item => {
        const type = (item.notificationType || '').toUpperCase();
        const ref = (item.referenceType || '').toUpperCase();
        const action = (item.actionUrl || '').toLowerCase();
        return type.includes('VISIT') || ref.includes('VISIT') || action.includes('visit');
      });
    }
    if (activeTab === 'TENANCY') {
      return notifications.filter(item => {
        const type = (item.notificationType || '').toUpperCase();
        const ref = (item.referenceType || '').toUpperCase();
        const action = (item.actionUrl || '').toLowerCase();
        return (
          type.includes('INVITATION') ||
          type.includes('TENAN') ||
          type.includes('AGREEMENT') ||
          type.includes('KYC') ||
          type.includes('PAYMENT') ||
          ref.includes('INVITATION') ||
          action.includes('tenant') ||
          action.includes('invitation')
        );
      });
    }
    return notifications;
  }, [activeTab, notifications]);

  // Tab counts
  const tabCounts = useMemo(() => {
    const unread = notifications.filter(item => !item.read).length;
    const visits = notifications.filter(item => {
      const type = (item.notificationType || '').toUpperCase();
      const ref = (item.referenceType || '').toUpperCase();
      const action = (item.actionUrl || '').toLowerCase();
      return type.includes('VISIT') || ref.includes('VISIT') || action.includes('visit');
    }).length;
    const tenancy = notifications.filter(item => {
      const type = (item.notificationType || '').toUpperCase();
      const ref = (item.referenceType || '').toUpperCase();
      const action = (item.actionUrl || '').toLowerCase();
      return (
        type.includes('INVITATION') ||
        type.includes('TENAN') ||
        type.includes('AGREEMENT') ||
        type.includes('KYC') ||
        type.includes('PAYMENT') ||
        ref.includes('INVITATION') ||
        action.includes('tenant') ||
        action.includes('invitation')
      );
    }).length;

    return {
      ALL: notifications.length,
      UNREAD: unreadCount > 0 ? unreadCount : unread,
      VISITS: visits,
      TENANCY: tenancy,
    };
  }, [notifications, unreadCount]);

  if (loading) {
    return (
      <Screen>
        <LoadingView label="Loading notifications..." />
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen>
        <ErrorView error={error} onRetry={() => loadFirstPage()} />
      </Screen>
    );
  }

  return (
    <View style={styles.screenRoot}>
      <Screen scroll={false} padded={false}>
        {/* InfoNest Navy Activity Bar & Filters */}
        <View style={styles.topHeader}>
          <View style={styles.topHeaderRow}>
            <View style={styles.topTitleGroup}>
              <View style={styles.headerIconCircle}>
                <Icon name="bell" size={18} color="#940106" />
              </View>
              <View style={styles.titleTextWrap}>
                <View style={styles.titleWithBadge}>
                  <AppText variant="label" color="#FFFFFF" style={styles.headerTitle}>
                    Activity Center
                  </AppText>
                  {unreadCount > 0 ? (
                    <View style={styles.unreadChip}>
                      <View style={styles.unreadChipDot} />
                      <AppText style={styles.unreadChipText}>
                        {unreadCount} unread
                      </AppText>
                    </View>
                  ) : (
                    <View style={styles.caughtUpChip}>
                      <AppText style={styles.caughtUpText}>Caught up</AppText>
                    </View>
                  )}
                </View>
                <AppText variant="caption" color="#CBD5E1" numberOfLines={1} style={styles.headerSubtitle}>
                  Visits, invitations, KYC & payment updates
                </AppText>
              </View>
            </View>

            {/* Mark All Read Button */}
            <Pressable
              onPress={handleMarkAllRead}
              disabled={markingAllRead || unreadCount === 0}
              hitSlop={8}
              style={({ pressed }) => [
                styles.markAllButton,
                (unreadCount === 0 || markingAllRead) && styles.markAllButtonDisabled,
                pressed && styles.markAllButtonPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Mark all notifications as read">
              <Icon
                name="check"
                size={13}
                color={unreadCount > 0 && !markingAllRead ? '#17365D' : '#94A3B8'}
              />
              <AppText
                style={[
                  styles.markAllText,
                  (unreadCount === 0 || markingAllRead) && styles.markAllTextDisabled,
                ]}>
                {markingAllRead ? 'Marking…' : 'Mark all read'}
              </AppText>
            </Pressable>
          </View>

          {/* Filter Pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterBar}
            style={styles.filterScrollView}>
            <Pressable
              onPress={() => setActiveTab('ALL')}
              style={[styles.filterChip, activeTab === 'ALL' && styles.filterChipActive]}
              accessibilityRole="button"
              accessibilityLabel={`All notifications, count ${tabCounts.ALL}`}>
              <AppText style={[styles.filterText, activeTab === 'ALL' && styles.filterTextActive]}>
                All
              </AppText>
              <View style={[styles.filterCountBadge, activeTab === 'ALL' && styles.filterCountBadgeActive]}>
                <AppText style={[styles.filterCountText, activeTab === 'ALL' && styles.filterCountTextActive]}>
                  {tabCounts.ALL}
                </AppText>
              </View>
            </Pressable>

            <Pressable
              onPress={() => setActiveTab('UNREAD')}
              style={[styles.filterChip, activeTab === 'UNREAD' && styles.filterChipActive]}
              accessibilityRole="button"
              accessibilityLabel={`Unread notifications, count ${tabCounts.UNREAD}`}>
              <AppText style={[styles.filterText, activeTab === 'UNREAD' && styles.filterTextActive]}>
                Unread
              </AppText>
              {tabCounts.UNREAD > 0 ? (
                <View style={[styles.filterCountBadge, styles.filterUnreadBadge, activeTab === 'UNREAD' && styles.filterCountBadgeActive]}>
                  <AppText style={[styles.filterCountText, styles.filterUnreadBadgeText, activeTab === 'UNREAD' && styles.filterCountTextActive]}>
                    {tabCounts.UNREAD}
                  </AppText>
                </View>
              ) : null}
            </Pressable>

            <Pressable
              onPress={() => setActiveTab('VISITS')}
              style={[styles.filterChip, activeTab === 'VISITS' && styles.filterChipActive]}
              accessibilityRole="button"
              accessibilityLabel={`Visits notifications, count ${tabCounts.VISITS}`}>
              <AppText style={[styles.filterText, activeTab === 'VISITS' && styles.filterTextActive]}>
                Visits
              </AppText>
              {tabCounts.VISITS > 0 ? (
                <View style={[styles.filterCountBadge, activeTab === 'VISITS' && styles.filterCountBadgeActive]}>
                  <AppText style={[styles.filterCountText, activeTab === 'VISITS' && styles.filterCountTextActive]}>
                    {tabCounts.VISITS}
                  </AppText>
                </View>
              ) : null}
            </Pressable>

            <Pressable
              onPress={() => setActiveTab('TENANCY')}
              style={[styles.filterChip, activeTab === 'TENANCY' && styles.filterChipActive]}
              accessibilityRole="button"
              accessibilityLabel={`Tenancy notifications, count ${tabCounts.TENANCY}`}>
              <AppText style={[styles.filterText, activeTab === 'TENANCY' && styles.filterTextActive]}>
                Tenancy & Offers
              </AppText>
              {tabCounts.TENANCY > 0 ? (
                <View style={[styles.filterCountBadge, activeTab === 'TENANCY' && styles.filterCountBadgeActive]}>
                  <AppText style={[styles.filterCountText, activeTab === 'TENANCY' && styles.filterCountTextActive]}>
                    {tabCounts.TENANCY}
                  </AppText>
                </View>
              ) : null}
            </Pressable>
          </ScrollView>
        </View>

        {actionError ? (
          <View style={styles.errorBanner}>
            <Icon name="alert" size={14} color={colors.error} />
            <AppText variant="caption" color={colors.error} style={styles.actionErrorText}>
              {actionError}
            </AppText>
          </View>
        ) : null}

        <FlatList
          data={filteredNotifications}
          keyExtractor={item => String(item.id)}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom + 24, spacing.xxl) },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadFirstPage(true)}
              tintColor={BRAND_NAVY}
              colors={[BRAND_NAVY]}
            />
          }
          onEndReached={() => {
            if (hasNext) handleLoadMore().catch(() => undefined);
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <EmptyView
              title={
                activeTab === 'UNREAD'
                  ? 'No Unread Notifications'
                  : activeTab === 'VISITS'
                    ? 'No Visit Notifications'
                    : activeTab === 'TENANCY'
                      ? 'No Tenancy Updates'
                      : 'No Notifications'
              }
              message={
                activeTab === 'UNREAD'
                  ? "You're all caught up! There are no unread notifications."
                  : activeTab === 'VISITS'
                    ? 'Notifications regarding your property visits and feedback will appear here.'
                    : activeTab === 'TENANCY'
                      ? 'Tenant invitations, KYC updates, and lease agreements will appear here.'
                      : 'Account updates, site visits, and application alerts will appear here.'
              }
              icon="bell"
            />
          }
          ListFooterComponent={
            loadingMore ? <LoadingView label="Loading more notifications..." /> : undefined
          }
          renderItem={({ item }) => {
            const meta = getCategoryMeta(item);
            const relativeTime = formatNotificationRelativeTime(item.createdAt);

            return (
              <View style={styles.itemWrapper}>
                <Pressable
                  onPress={() => handlePressItem(item)}
                  style={({ pressed }) => [
                    styles.itemPressable,
                    pressed && styles.itemPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.title}, ${relativeTime}, ${item.read ? 'read' : 'unread'}`}>
                  <Card
                    style={[
                      styles.notifCard,
                      !item.read ? styles.unreadCard : styles.readCard,
                    ]}>
                    <View style={styles.cardHeaderRow}>
                      {/* Left Squircle Icon with tinted background */}
                      <View style={[styles.iconWrap, { backgroundColor: meta.bg, borderColor: meta.borderColor }]}>
                        <Icon name={meta.icon} size={18} color={meta.color} />
                      </View>

                      {/* Category tag & time */}
                      <View style={styles.headerMetaCol}>
                        <View style={styles.badgeAndTimeRow}>
                          <View style={[styles.categoryTag, { backgroundColor: meta.bg, borderColor: meta.borderColor }]}>
                            <AppText style={[styles.categoryTagText, { color: meta.color }]}>
                              {meta.label.toUpperCase()}
                            </AppText>
                          </View>
                          <AppText variant="caption" color="#94A3B8" style={styles.notifTime}>
                            {relativeTime}
                          </AppText>
                        </View>

                        {/* Title */}
                        <AppText
                          variant="label"
                          style={[styles.notifTitle, !item.read && styles.unreadTitle]}
                          numberOfLines={2}>
                          {item.title}
                        </AppText>
                      </View>

                      {/* Unread "NEW" badge or quick mark read */}
                      {!item.read ? (
                        <Pressable
                          onPress={e => {
                            e.stopPropagation();
                            markItemRead(item).catch(() => undefined);
                          }}
                          hitSlop={8}
                          style={styles.newBadgeButton}
                          accessibilityLabel="Mark as read">
                          <View style={styles.unreadDot} />
                          <AppText variant="caption" style={styles.newBadgeText}>
                            NEW
                          </AppText>
                        </Pressable>
                      ) : null}
                    </View>

                    {/* Message body */}
                    <AppText variant="body" color="#475569" style={styles.notifMessage}>
                      {item.message}
                    </AppText>

                    {/* Action prompt footer bar */}
                    <View style={styles.cardFooter}>
                      <View style={[styles.actionPromptPill, { backgroundColor: meta.bg }]}>
                        <AppText style={[styles.actionPromptText, { color: meta.color }]}>
                          {meta.actionPrompt}
                        </AppText>
                        <Icon name="arrowRight" size={12} color={meta.color} />
                      </View>
                      <AppText style={styles.tapToReadHint}>
                        {!item.read ? 'Tap card to open' : 'Opened'}
                      </AppText>
                    </View>
                  </Card>
                </Pressable>
              </View>
            );
          }}
        />
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: '#F4F7FB',
  },
  topHeader: {
    backgroundColor: BRAND_NAVY,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    shadowColor: '#0F2440',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 6,
  },
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  topTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  titleTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  headerIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWithBadge: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  headerTitle: {
    fontWeight: '800',
    fontSize: 16,
  },
  headerSubtitle: {
    fontSize: 11.5,
    marginTop: 2,
  },
  unreadChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FDF2F2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  unreadChipDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: BRAND_TEAL,
  },
  unreadChipText: {
    fontSize: 10,
    fontWeight: '800',
    color: BRAND_TEAL_DARK,
  },
  caughtUpChip: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  caughtUpText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#CBD5E1',
  },
  markAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: '#FFFFFF',
  },
  markAllButtonDisabled: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    opacity: 0.7,
  },
  markAllButtonPressed: {
    opacity: 0.85,
  },
  markAllText: {
    fontSize: 11,
    fontWeight: '800',
    color: BRAND_NAVY,
  },
  markAllTextDisabled: {
    color: '#CBD5E1',
  },
  filterScrollView: {
    marginTop: 4,
  },
  filterBar: {
    flexDirection: 'row',
    paddingHorizontal: spacing.md,
    gap: 8,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  filterChipActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  filterText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#E2E8F0',
  },
  filterTextActive: {
    color: BRAND_NAVY,
    fontWeight: '800',
  },
  filterCountBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  filterCountBadgeActive: {
    backgroundColor: '#EEF4FA',
  },
  filterCountText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  filterCountTextActive: {
    color: BRAND_NAVY,
  },
  filterUnreadBadge: {
    backgroundColor: BRAND_TEAL,
  },
  filterUnreadBadgeText: {
    color: '#FFFFFF',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: '#FEF2F2',
    borderBottomWidth: 1,
    borderBottomColor: '#FEE2E2',
  },
  actionErrorText: {
    fontSize: 12,
    flex: 1,
  },
  listContent: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    flexGrow: 1,
    backgroundColor: '#F4F7FB',
  },
  itemWrapper: {
    width: '100%',
    marginBottom: 12,
  },
  itemPressable: {
    width: '100%',
  },
  itemPressed: {
    opacity: 0.94,
    transform: [{ scale: 0.995 }],
  },
  notifCard: {
    padding: 14,
    borderRadius: 18,
  },
  readCard: {
    borderWidth: 1,
    borderColor: '#DCE5F0',
    backgroundColor: '#FFFFFF',
  },
  unreadCard: {
    borderWidth: 1,
    borderColor: '#CBEAE3',
    backgroundColor: '#FFFFFF',
    borderLeftWidth: 4,
    borderLeftColor: BRAND_TEAL,
    shadowColor: BRAND_NAVY,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  headerMetaCol: {
    flex: 1,
  },
  badgeAndTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  categoryTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  categoryTagText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  notifTime: {
    fontSize: 11,
    fontWeight: '600',
  },
  notifTitle: {
    fontWeight: '700',
    fontSize: 14.5,
    lineHeight: 20,
    color: '#0F172A',
  },
  unreadTitle: {
    fontWeight: '800',
    color: '#0F172A',
  },
  newBadgeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FDF2F2',
    borderWidth: 1,
    borderColor: '#CBEAE3',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  unreadDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: BRAND_TEAL,
  },
  newBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: BRAND_TEAL_DARK,
    letterSpacing: 0.5,
  },
  notifMessage: {
    marginTop: 8,
    lineHeight: 20,
    fontSize: 13,
    color: '#475569',
  },
  cardFooter: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#EDF2F7',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actionPromptPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  actionPromptText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  tapToReadHint: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
  },
});
