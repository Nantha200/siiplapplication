import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { AppText } from '../components/AppText';
import { Icon } from '../components/Icon';
import { RoleGuard } from '../components/RoleGuard';
import {
  acknowledgeCustomerActivity,
  getCustomerActivityEvents,
  getCustomerActivityPage,
  getCustomerActivityUnacknowledgedCount,
  type CustomerActivity,
  type CustomerActivityEvent,
  type CustomerActivityTab,
} from '../api/customerActivity';
import { toApiError } from '../api/errors';
import { pmsAdminColors } from '../theme/pmsAdminColors';
import type { Id } from '../types/api';

const ACTIVITY_TABS: { id: CustomerActivityTab; label: string }[] = [
  { id: 'PROPERTY_VIEWING', label: 'Property Viewing' },
  { id: 'SEARCH', label: 'Search Activity' },
  { id: 'VISIT_MODAL', label: 'Visit Modal' },
];

function text(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join(', ');
  return JSON.stringify(value);
}

function isTrue(value: unknown): boolean {
  return value === true || String(value).trim().toLowerCase() === 'true';
}

function isAcknowledged(activity: CustomerActivity): boolean {
  return isTrue(activity.acknowledged) || Boolean(activity.acknowledgedAt);
}

function formatDate(value: unknown): string {
  const date = new Date(String(value ?? ''));
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

function getActivityLocation(activity: CustomerActivity): string {
  const direct = [
    activity.area,
    activity.city,
    activity.location,
    activity.searchLocation,
  ]
    .map(text)
    .filter(Boolean);
  if (direct.length) return [...new Set(direct)].join(', ');
  const filters = parseSearchFilters(activity.filtersJson).values;
  const locationKeys = new Set(['location', 'city', 'area', 'keyword']);
  return Object.entries(filters)
    .filter(([key]) => locationKeys.has(key.toLowerCase()))
    .map(([, value]) => text(value))
    .filter(Boolean)
    .join(', ');
}

function parseSearchFilters(raw: unknown): {
  values: Record<string, unknown>;
  error?: string;
} {
  if (typeof raw !== 'string' || !raw.trim()) return { values: {} };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { values: {}, error: 'Search criteria are not a JSON object.' };
    }
    return { values: parsed as Record<string, unknown> };
  } catch {
    return { values: {}, error: 'Search criteria could not be read.' };
  }
}

function activityTitle(
  activity: CustomerActivity,
  tab: CustomerActivityTab,
): string {
  if (tab === 'PROPERTY_VIEWING')
    return activity.propertyTitle || 'Property viewed';
  if (tab === 'VISIT_MODAL')
    return activity.propertyTitle || 'Visit request opened';
  return getActivityLocation(activity) || 'Customer search';
}

function activitySubtitle(
  activity: CustomerActivity,
  tab: CustomerActivityTab,
): string {
  if (tab === 'PROPERTY_VIEWING') {
    return [
      activity.propertyType,
      activity.propertyId ? `Property #${activity.propertyId}` : undefined,
      getActivityLocation(activity),
    ]
      .filter(Boolean)
      .join(' · ');
  }
  if (tab === 'VISIT_MODAL') {
    const booking = activity.bookingId
      ? `Booking #${activity.bookingId}`
      : 'Not booked';
    return [
      booking,
      activity.selectedVisitDate,
      activity.selectedTimeSlot,
      getActivityLocation(activity),
    ]
      .filter(Boolean)
      .join(' · ');
  }
  return getActivityLocation(activity) || 'Search criteria recorded';
}

function getLastActivityTime(
  activity: CustomerActivity,
  tab: CustomerActivityTab,
): unknown {
  if (tab === 'SEARCH') {
    return activity.lastHeartbeatAt ?? activity.lastActivityAt;
  }
  return (
    activity.lastActivityAt ?? activity.lastViewedAt ?? activity.lastHeartbeatAt
  );
}

function StatCard({
  label,
  value,
  width,
}: {
  label: string;
  value: number;
  width: number | `${number}%`;
}) {
  return (
    <View style={[styles.statCard, { width }]}>
      <AppText style={styles.statValue}>{value}</AppText>
      <AppText style={styles.statLabel} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

export function AdminCustomerViewingTrackerScreen() {
  return (
    <RoleGuard screenName="AdminCustomerViewingTracker">
      <AdminCustomerViewingTrackerContent />
    </RoleGuard>
  );
}

function AdminCustomerViewingTrackerContent() {
  const { width: screenWidth } = useWindowDimensions();
  const isMobile = screenWidth < 600;
  const [activeTab, setActiveTab] =
    useState<CustomerActivityTab>('PROPERTY_VIEWING');
  const [activities, setActivities] = useState<CustomerActivity[]>([]);
  const [totalActivities, setTotalActivities] = useState(0);
  const [unacknowledgedCount, setUnacknowledgedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [detailActionError, setDetailActionError] = useState<string | null>(
    null,
  );
  const [selectedActivity, setSelectedActivity] =
    useState<CustomerActivity | null>(null);
  const [events, setEvents] = useState<CustomerActivityEvent[]>([]);
  const [eventLoading, setEventLoading] = useState(false);
  const [eventError, setEventError] = useState<string | null>(null);
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);
  const requestId = useRef(0);

  const loadActivity = useCallback(
    async (tab: CustomerActivityTab, quiet = false) => {
      const currentRequest = ++requestId.current;
      if (!quiet) {
        setLoading(true);
        setRefreshing(true);
        setLoadError(null);
      }
      try {
        const [page, count] = await Promise.all([
          getCustomerActivityPage(tab, 0, 20),
          getCustomerActivityUnacknowledgedCount(tab),
        ]);
        if (currentRequest !== requestId.current) return;
        setActivities(page.records);
        setTotalActivities(page.totalElements);
        setUnacknowledgedCount(count);
        setLoadError(null);
      } catch (error) {
        if (currentRequest === requestId.current) {
          setLoadError(toApiError(error).message);
        }
      } finally {
        if (currentRequest === requestId.current && !quiet) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      void loadActivity(activeTab);
      const interval = setInterval(() => {
        void loadActivity(activeTab, true);
      }, 10_000);
      return () => {
        clearInterval(interval);
        requestId.current += 1;
      };
    }, [activeTab, loadActivity]),
  );

  const stats = useMemo(() => {
    const uniqueCustomers = new Set(
      activities
        .map(activity => activity.customerId)
        .filter(
          (id): id is Id =>
            id !== undefined && id !== null && String(id).trim() !== '',
        )
        .map(String),
    ).size;
    const liveCount = activities.filter(activity =>
      isTrue(activity.live),
    ).length;
    return {
      uniqueCustomers,
      liveCount,
      inactiveCount: Math.max(0, activities.length - liveCount),
    };
  }, [activities]);

  const selectTab = (tab: CustomerActivityTab) => {
    setActiveTab(tab);
    setSelectedActivity(null);
    setEvents([]);
    setActionError(null);
  };

  const openActivity = async (activity: CustomerActivity) => {
    setSelectedActivity(activity);
    setEvents([]);
    setEventError(null);
    setDetailActionError(null);
    if (activeTab === 'PROPERTY_VIEWING') return;
    setEventLoading(true);
    try {
      setEvents(await getCustomerActivityEvents(activity.id));
    } catch (error) {
      setEventError(toApiError(error).message);
    } finally {
      setEventLoading(false);
    }
  };

  const acknowledge = async (activity: CustomerActivity) => {
    const key = String(activity.id);
    setAcknowledgingId(key);
    setActionError(null);
    setDetailActionError(null);
    try {
      await acknowledgeCustomerActivity(activeTab, activity.id);
      setSelectedActivity(null);
      await loadActivity(activeTab);
    } catch (error) {
      const message = toApiError(error).message;
      setActionError(message);
      setDetailActionError(message);
    } finally {
      setAcknowledgingId(null);
    }
  };

  const closeDetails = () => {
    setSelectedActivity(null);
    setEventError(null);
    setDetailActionError(null);
  };

  const propertyStatsOnFirstPageNote =
    'Unique, live and inactive customer counts are based on the first 20 records.';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        isMobile && styles.contentMobile,
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void loadActivity(activeTab)}
          colors={[pmsAdminColors.primary]}
          tintColor={pmsAdminColors.primary}
        />
      }
    >
      <View style={[styles.header, isMobile && styles.headerMobile]}>
        <View style={styles.headerIcon}>
          <Icon name="eye" size={21} color={pmsAdminColors.primary} />
        </View>
        <View style={styles.headerText}>
          <AppText variant="h2" color="#0F172A" style={styles.title}>
            Customer Viewing Tracker
          </AppText>
          <AppText variant="caption" color="#64748B">
            Review customer sessions and acknowledge activity.
          </AppText>
        </View>
        <Pressable
          style={({ pressed }) => [
            styles.refreshButton,
            pressed && styles.pressed,
          ]}
          onPress={() => void loadActivity(activeTab)}
          accessibilityRole="button"
          accessibilityLabel="Refresh customer activity"
        >
          <Icon name="refresh" size={16} color="#475569" />
        </Pressable>
      </View>

      <View style={[styles.filterSection, isMobile && styles.filterSectionMobile]}>
        {isMobile ? (
          <View style={styles.filterHeaderMobile}>
            <AppText style={styles.filterTitle}>Activity filter</AppText>
            <View style={styles.filterSummary}>
              <View style={styles.newBadge}>
                <Icon name="bell" size={12} color="#DC2626" />
                <AppText style={styles.newBadgeText}>
                  {unacknowledgedCount} New
                </AppText>
              </View>
              <AppText style={styles.recordCount}>
                {activities.length} records loaded
              </AppText>
            </View>
          </View>
        ) : null}
        <View
          style={[
            styles.tabs,
            isMobile && styles.tabsMobile,
            !isMobile && styles.tabsDesktop,
          ]}
        >
          {ACTIVITY_TABS.map(tab => (
            <Pressable
              key={tab.id}
              onPress={() => selectTab(tab.id)}
              style={[
                styles.tab,
                isMobile && styles.tabMobile,
                activeTab === tab.id && styles.tabActive,
              ]}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === tab.id }}
            >
              <Icon
                name={
                  tab.id === 'PROPERTY_VIEWING'
                    ? 'eye'
                    : tab.id === 'SEARCH'
                    ? 'search'
                    : 'calendar'
                }
                size={15}
                color={activeTab === tab.id ? '#FFFFFF' : pmsAdminColors.primary}
              />
              <AppText
                style={[
                  styles.tabText,
                  activeTab === tab.id && styles.tabTextActive,
                ]}
                numberOfLines={1}
              >
                {tab.label}
              </AppText>
            </Pressable>
          ))}
        </View>
        {!isMobile ? (
          <View style={styles.filterSummary}>
            <View style={styles.newBadge}>
              <Icon name="bell" size={12} color="#DC2626" />
              <AppText style={styles.newBadgeText}>
                {unacknowledgedCount} New
              </AppText>
            </View>
            <AppText style={styles.recordCount}>
              {activities.length} records loaded
            </AppText>
          </View>
        ) : null}
      </View>

      <View
        style={[
          styles.statGrid,
          isMobile && styles.statGridMobile,
        ]}
      >
        <StatCard label="Total activities" value={totalActivities} width={isMobile ? '48.5%' : '24%'} />
        <StatCard label="Unique customers" value={stats.uniqueCustomers} width={isMobile ? '48.5%' : '24%'} />
        <StatCard label="Live sessions" value={stats.liveCount} width={isMobile ? '48.5%' : '24%'} />
        <StatCard label="Inactive sessions" value={stats.inactiveCount} width={isMobile ? '48.5%' : '24%'} />
      </View>
      <AppText style={styles.note}>{propertyStatsOnFirstPageNote}</AppText>

      {actionError ? (
        <AppText style={styles.errorText} accessibilityRole="alert">
          {actionError}
        </AppText>
      ) : null}
      {loadError ? (
        <View style={styles.errorCard}>
          <AppText style={styles.errorText} accessibilityRole="alert">
            {loadError}
          </AppText>
          <Pressable
            onPress={() => void loadActivity(activeTab)}
            style={styles.retryButton}
          >
            <AppText style={styles.retryText}>Try again</AppText>
          </Pressable>
        </View>
      ) : loading ? (
        <View style={styles.statePanel}>
          <ActivityIndicator size="small" color={pmsAdminColors.primary} />
          <AppText style={styles.muted}>Loading customer activity…</AppText>
        </View>
      ) : activities.length === 0 ? (
        <View style={styles.statePanel}>
          <Icon name="eye" size={30} color="#94A3B8" />
          <AppText style={styles.emptyTitle}>No activity found</AppText>
          <AppText style={styles.muted}>
            Activity will appear here when customers use the app.
          </AppText>
        </View>
      ) : (
        <View style={styles.activityList}>
          {activities.map(activity => {
            const acknowledged = isAcknowledged(activity);
            const rowId = String(activity.id);
            return (
              <View key={rowId} style={styles.activityCard}>
                <View style={styles.activityTop}>
                  <View style={styles.activityHeading}>
                    <AppText style={styles.customerName} numberOfLines={1}>
                      {activity.customerName || 'Unknown customer'}
                    </AppText>
                    <AppText style={styles.activityTitle} numberOfLines={2}>
                      {activityTitle(activity, activeTab)}
                    </AppText>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      isTrue(activity.live)
                        ? styles.liveBadge
                        : styles.inactiveBadge,
                    ]}
                  >
                    <AppText
                      style={[
                        styles.statusText,
                        isTrue(activity.live)
                          ? styles.liveText
                          : styles.inactiveText,
                      ]}
                    >
                      {isTrue(activity.live) ? 'LIVE' : 'INACTIVE'}
                    </AppText>
                  </View>
                </View>
                <AppText style={styles.activitySubtitle}>
                  {activitySubtitle(activity, activeTab) || '—'}
                </AppText>
                <AppText style={styles.timestamp}>
                  Last active:{' '}
                  {formatDate(getLastActivityTime(activity, activeTab))}
                </AppText>
                <View
                  style={[
                    styles.activityFooter,
                    isMobile && styles.activityFooterMobile,
                  ]}
                >
                  <AppText
                    style={[
                      styles.ackStatus,
                      acknowledged ? styles.acknowledged : styles.newActivity,
                    ]}
                  >
                    {acknowledged ? 'Acknowledged' : 'New activity'}
                  </AppText>
                  <View
                    style={[
                      styles.actions,
                      isMobile && styles.actionsMobile,
                    ]}
                  >
                    <Pressable
                      onPress={() => void openActivity(activity)}
                      style={styles.detailsButton}
                      accessibilityRole="button"
                      accessibilityLabel={`View details for ${
                        activity.customerName || 'customer activity'
                      }`}
                    >
                      <AppText style={styles.detailsButtonText}>
                        Details
                      </AppText>
                    </Pressable>
                    {!acknowledged ? (
                      <Pressable
                        onPress={() => void acknowledge(activity)}
                        disabled={acknowledgingId === rowId}
                        style={[
                          styles.ackButton,
                          acknowledgingId === rowId && styles.disabled,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel="Acknowledge activity"
                      >
                        {acknowledgingId === rowId ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <AppText style={styles.ackButtonText}>
                            Acknowledge
                          </AppText>
                        )}
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      )}

      <Modal
        visible={selectedActivity !== null}
        transparent
        animationType="fade"
        onRequestClose={closeDetails}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closeDetails}
            accessibilityRole="button"
            accessibilityLabel="Close activity details"
          />
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <AppText variant="h3" color="#0F172A" style={styles.modalTitle}>
                Activity details
              </AppText>
              <Pressable
                onPress={closeDetails}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Icon name="x" size={20} color="#64748B" />
              </Pressable>
            </View>
            {selectedActivity ? (
              <ScrollView
                style={styles.modalScroll}
                keyboardShouldPersistTaps="handled"
              >
                <DetailField
                  label="Customer"
                  value={selectedActivity.customerName}
                />
                <DetailField
                  label="Email"
                  value={selectedActivity.customerEmail}
                />
                <DetailField
                  label="Mobile"
                  value={selectedActivity.customerMobile}
                />
                <DetailField
                  label="Account status"
                  value={selectedActivity.accountStatus || 'CUSTOMER'}
                />
                <DetailField
                  label="Activity"
                  value={activityTitle(selectedActivity, activeTab)}
                />
                <DetailField
                  label="Property type"
                  value={selectedActivity.propertyType}
                />
                <DetailField
                  label="Property ID"
                  value={selectedActivity.propertyId}
                />
                <DetailField
                  label="Location"
                  value={getActivityLocation(selectedActivity)}
                />
                <DetailField
                  label="Started at"
                  value={formatDate(
                    selectedActivity.startedAt ??
                      selectedActivity.firstViewedAt,
                  )}
                />
                <DetailField
                  label="Last activity"
                  value={formatDate(
                    getLastActivityTime(selectedActivity, activeTab),
                  )}
                />
                <DetailField
                  label="Session status"
                  value={isTrue(selectedActivity.live) ? 'Live' : 'Inactive'}
                />
                <DetailField
                  label="Acknowledgement"
                  value={
                    isAcknowledged(selectedActivity)
                      ? `Acknowledged ${formatDate(
                          selectedActivity.acknowledgedAt,
                        )}`
                      : 'Not acknowledged'
                  }
                />

                {activeTab === 'SEARCH' ? (
                  <SearchFilters rawFilters={selectedActivity.filtersJson} />
                ) : null}
                {activeTab === 'VISIT_MODAL' ? (
                  <>
                    <DetailField
                      label="Booking"
                      value={
                        selectedActivity.bookingId
                          ? `#${selectedActivity.bookingId}`
                          : 'Not booked'
                      }
                    />
                    <DetailField
                      label="Selected visit date"
                      value={selectedActivity.selectedVisitDate}
                    />
                    <DetailField
                      label="Selected time slot"
                      value={selectedActivity.selectedTimeSlot}
                    />
                  </>
                ) : null}

                {activeTab !== 'PROPERTY_VIEWING' ? (
                  <View style={styles.eventsSection}>
                    <AppText style={styles.eventsTitle}>Event history</AppText>
                    {eventLoading ? (
                      <ActivityIndicator
                        size="small"
                        color={pmsAdminColors.primary}
                      />
                    ) : eventError ? (
                      <AppText
                        style={styles.errorText}
                        accessibilityRole="alert"
                      >
                        {eventError}
                      </AppText>
                    ) : events.length ? (
                      events.map((event, index) => (
                        <View
                          key={String(
                            event.id ?? `${event.eventType}-${index}`,
                          )}
                          style={styles.eventRow}
                        >
                          <View style={styles.eventDot} />
                          <View style={styles.eventContent}>
                            <AppText style={styles.eventTitle}>
                              {event.eventType || 'Activity event'}
                            </AppText>
                            <AppText style={styles.muted}>
                              {formatDate(event.createdAt)}
                            </AppText>
                            {event.fieldName ? (
                              <AppText style={styles.eventDetail}>
                                {event.fieldName}: {text(event.oldValue) || '—'}{' '}
                                → {text(event.newValue) || '—'}
                              </AppText>
                            ) : null}
                            {event.eventDetails ? (
                              <AppText style={styles.eventDetail}>
                                {event.eventDetails}
                              </AppText>
                            ) : null}
                          </View>
                        </View>
                      ))
                    ) : (
                      <AppText style={styles.muted}>
                        No events recorded for this activity.
                      </AppText>
                    )}
                  </View>
                ) : null}
                {!isAcknowledged(selectedActivity) ? (
                  <>
                    {detailActionError ? (
                      <AppText
                        style={styles.errorText}
                        accessibilityRole="alert"
                      >
                        {detailActionError}
                      </AppText>
                    ) : null}
                    <Pressable
                      onPress={() => void acknowledge(selectedActivity)}
                      disabled={acknowledgingId === String(selectedActivity.id)}
                      style={[
                        styles.modalAckButton,
                        acknowledgingId === String(selectedActivity.id) &&
                          styles.disabled,
                      ]}
                      accessibilityRole="button"
                    >
                      {acknowledgingId === String(selectedActivity.id) ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <AppText style={styles.ackButtonText}>
                          Acknowledge activity
                        </AppText>
                      )}
                    </Pressable>
                  </>
                ) : null}
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function DetailField({ label, value }: { label: string; value: unknown }) {
  const display = text(value);
  if (!display) return null;
  return (
    <View style={styles.detailField}>
      <AppText style={styles.detailLabel}>{label}</AppText>
      <AppText style={styles.detailValue}>{display}</AppText>
    </View>
  );
}

function SearchFilters({ rawFilters }: { rawFilters: unknown }) {
  const parsed = parseSearchFilters(rawFilters);
  const entries = Object.entries(parsed.values);
  const locations = new Set(['location', 'city', 'area', 'keyword']);
  return (
    <View style={styles.filtersSection}>
      <AppText style={styles.eventsTitle}>Applied search filters</AppText>
      {parsed.error ? (
        <AppText style={styles.errorText}>{parsed.error}</AppText>
      ) : entries.length ? (
        entries
          .filter(([key]) => !locations.has(key.toLowerCase()))
          .map(([key, value]) => (
            <DetailField key={key} label={key} value={value} />
          ))
      ) : (
        <AppText style={styles.muted}>No search filters recorded.</AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 14, paddingBottom: 32, gap: 12 },
  contentMobile: { paddingHorizontal: 10, paddingTop: 10, paddingBottom: 24, gap: 9 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  headerMobile: { padding: 10, gap: 8 },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FCE7F3',
  },
  headerText: { flex: 1, gap: 3 },
  title: { fontSize: 17, fontWeight: '700' },
  refreshButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
  },
  pressed: { opacity: 0.75 },
  filterSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  filterSectionMobile: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 8,
  },
  filterHeaderMobile: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterTitle: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '800',
  },
  filterSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  newBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 28,
    paddingHorizontal: 9,
    borderRadius: 20,
    backgroundColor: '#FFE4E6',
  },
  newBadgeText: {
    color: '#DC2626',
    fontSize: 11,
    fontWeight: '800',
  },
  recordCount: {
    color: '#64748B',
    fontSize: 11,
  },
  tabs: { flexDirection: 'row', gap: 8 },
  tabsMobile: {
    width: '100%',
    gap: 6,
  },
  tabsDesktop: {
    flex: 1,
  },
  tab: {
    minHeight: 38,
    paddingHorizontal: 13,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
  },
  tabMobile: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    borderRadius: 10,
    paddingHorizontal: 6,
  },
  tabActive: {
    backgroundColor: pmsAdminColors.primary,
    borderColor: pmsAdminColors.primary,
  },
  tabText: { color: '#475569', fontSize: 12, fontWeight: '600' },
  tabTextActive: { color: '#FFFFFF' },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statGridMobile: { rowGap: 8 },
  statCard: {
    minHeight: 72,
    justifyContent: 'center',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  statValue: { color: '#0F172A', fontSize: 20, fontWeight: '800' },
  statLabel: {
    marginTop: 2,
    color: '#64748B',
    fontSize: 10,
    fontWeight: '600',
  },
  note: { color: '#64748B', fontSize: 10 },
  activityList: { gap: 10 },
  activityCard: {
    padding: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    gap: 7,
  },
  activityTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  activityHeading: { flex: 1, gap: 3 },
  customerName: { color: '#0F172A', fontSize: 14, fontWeight: '700' },
  activityTitle: {
    color: pmsAdminColors.primary,
    fontSize: 13,
    fontWeight: '600',
  },
  activitySubtitle: { color: '#475569', fontSize: 12, lineHeight: 17 },
  timestamp: { color: '#64748B', fontSize: 11 },
  statusBadge: { borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  liveBadge: { backgroundColor: '#FDF2F2' },
  inactiveBadge: { backgroundColor: '#F1F5F9' },
  statusText: { fontSize: 9, fontWeight: '800' },
  liveText: { color: '#940106' },
  inactiveText: { color: '#64748B' },
  activityFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  activityFooterMobile: {
    alignItems: 'stretch',
  },
  ackStatus: { fontSize: 11, fontWeight: '700' },
  acknowledged: { color: '#940106' },
  newActivity: { color: '#B45309' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  actionsMobile: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  detailsButton: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 7,
  },
  detailsButtonText: { color: '#334155', fontSize: 11, fontWeight: '700' },
  ackButton: {
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 11,
    borderRadius: 7,
    backgroundColor: pmsAdminColors.primary,
  },
  ackButtonText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  disabled: { opacity: 0.55 },
  statePanel: {
    minHeight: 150,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  emptyTitle: { color: '#334155', fontSize: 14, fontWeight: '700' },
  muted: { color: '#64748B', fontSize: 11 },
  errorCard: {
    padding: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    gap: 8,
  },
  errorText: { color: '#B91C1C', fontSize: 12 },
  retryButton: {
    alignSelf: 'flex-start',
    paddingVertical: 5,
    paddingHorizontal: 9,
  },
  retryText: { color: pmsAdminColors.primary, fontSize: 12, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 16,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  modalCard: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '88%',
    alignSelf: 'center',
    padding: 16,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  modalScroll: { flexGrow: 0 },
  detailField: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 3,
  },
  detailLabel: { color: '#64748B', fontSize: 10, fontWeight: '700' },
  detailValue: { color: '#0F172A', fontSize: 13 },
  filtersSection: { marginTop: 13, gap: 3 },
  eventsSection: { marginTop: 14, gap: 10 },
  eventsTitle: { color: '#0F172A', fontSize: 13, fontWeight: '700' },
  eventRow: { flexDirection: 'row', gap: 9 },
  eventDot: {
    width: 8,
    height: 8,
    marginTop: 5,
    borderRadius: 4,
    backgroundColor: pmsAdminColors.primary,
  },
  eventContent: { flex: 1, paddingBottom: 8, gap: 3 },
  eventTitle: { color: '#0F172A', fontSize: 12, fontWeight: '700' },
  eventDetail: { color: '#475569', fontSize: 11, lineHeight: 16 },
  modalAckButton: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    borderRadius: 8,
    backgroundColor: pmsAdminColors.primary,
  },
});
