import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AppText, Card, ErrorView, Icon, Screen, PropertyVisitFeedbackModal, TextField } from '../components';
import { sessionStore } from '../api/auth';
import { toApiError } from '../api/errors';
import {
  cancelPropertyVisit,
  getMyFeedbackRequests,
  getMyPropertyVisits,
  reschedulePropertyVisit,
  type FeedbackRequestItem,
  type PropertyVisitBooking,
} from '../api/propertyVisits';
import { isValidVisitDate, isValidVisitTimeRange } from '../api/pmsVisits';
import { pmsVisitNotificationBus } from '../utils/pmsVisitNotificationBus';
import { colors, radius, shadow, spacing } from '../theme';
import type { RootStackParamList } from '../types/navigation';

type Nav = NativeStackNavigationProp<RootStackParamList>;

function decodeFeedbackToken(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function MyVisitsScreen() {
  const nav = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootStackParamList, 'MyVisits'>>();
  const [activeTab, setActiveTab] = useState<'VISITS' | 'FEEDBACK'>(route.params?.section ?? 'VISITS');
  const [bookings, setBookings] = useState<PropertyVisitBooking[]>([]);
  const [feedbackRequests, setFeedbackRequests] = useState<FeedbackRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [visitsError, setVisitsError] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  // Reschedule Modal State
  const [rescheduleItem, setRescheduleItem] = useState<PropertyVisitBooking | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('10:00-11:00');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [rescheduleLoading, setRescheduleLoading] = useState(false);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [cancellingVisitId, setCancellingVisitId] = useState<number | null>(null);

  // Feedback Modal State
  const [locallyCompletedIds, setLocallyCompletedIds] = useState<Set<number>>(new Set());
  const [feedbackModalTarget, setFeedbackModalTarget] = useState<{
    bookingId?: number;
    token?: string;
    propertyTitle?: string;
  } | null>(null);

  const completedFeedbackItems = useMemo(() => {
    const uncompletedBookingIds = new Set(
      bookings
        .filter(b =>
          ['REQUESTED', 'PENDING', 'CONFIRMED', 'RESCHEDULED', 'CANCELLED', 'REJECTED'].includes(
            String(b.status ?? '').toUpperCase().replace(/[\s-]+/g, '_'),
          ),
        )
        .map(b => b.id),
    );

    const items = feedbackRequests.filter(
      r => !r.visitBookingId || !uncompletedBookingIds.has(r.visitBookingId),
    );

    const existingBookingIds = new Set(items.map(r => r.visitBookingId).filter(Boolean));
    for (const b of bookings) {
      const bStatus = String(b.status ?? '').toUpperCase().replace(/[\s-]+/g, '_');
      if (bStatus === 'COMPLETED' && !existingBookingIds.has(b.id)) {
        const hasFeedback =
          b.hasFeedback === true ||
          (b as any).feedbackSubmitted === true ||
          locallyCompletedIds.has(b.id);
        items.push({
          id: b.id,
          visitBookingId: b.id,
          propertyId: b.propertyId,
          propertyTitle: b.propertyTitle || `Property #${b.propertyId}`,
          isSubmitted: hasFeedback,
          status: hasFeedback ? 'SUBMITTED' : 'COMPLETED',
        });
      }
    }

    return items;
  }, [bookings, feedbackRequests, locallyCompletedIds]);

  const isAuthenticated = sessionStore.isAuthenticated();

  const loadData = useCallback(async () => {
    if (!sessionStore.isAuthenticated()) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    setVisitsError(null);
    setFeedbackError(null);
    const [visitsResult, feedbackResult] = await Promise.allSettled([
      getMyPropertyVisits(),
      getMyFeedbackRequests(),
    ]);

    if (visitsResult.status === 'fulfilled') {
      setBookings(visitsResult.value);
      pmsVisitNotificationBus.syncCustomerBookings(visitsResult.value);
    } else {
      setVisitsError(toApiError(visitsResult.reason).message);
    }

    if (feedbackResult.status === 'fulfilled') {
      setFeedbackRequests(feedbackResult.value);
    } else {
      setFeedbackError(toApiError(feedbackResult.reason).message);
    }

    setLoading(false);
    setRefreshing(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData().catch(error => {
        setVisitsError(toApiError(error).message);
        setLoading(false);
        setRefreshing(false);
      });
      return undefined;
    }, [loadData]),
  );

  useEffect(() => {
    if (!route.params?.section) return;
    setActiveTab(route.params.section);
    nav.setParams({ section: undefined });
  }, [nav, route.params]);

  useEffect(() => {
    const { bookingId, feedbackToken } = route.params ?? {};
    if (!bookingId && !feedbackToken) return;

    if (bookingId && bookings.length > 0) {
      const linked = bookings.find(b => b.id === bookingId);
      if (linked) {
        const raw = String(linked.status ?? '').toUpperCase().replace(/[\s-]+/g, '_');
        if (['REQUESTED', 'PENDING', 'CONFIRMED', 'RESCHEDULED', 'CANCELLED', 'REJECTED'].includes(raw)) {
          nav.setParams({ bookingId: undefined, feedbackToken: undefined });
          return;
        }
      }
    }

    const decodedToken = feedbackToken ? decodeFeedbackToken(feedbackToken) : undefined;
    const request = feedbackRequests.find(item =>
      (decodedToken && item.feedbackToken === decodedToken)
      || (bookingId && item.visitBookingId === bookingId),
    );
    if (request) {
      setFeedbackModalTarget({
        token: decodedToken ?? request.feedbackToken,
        bookingId: request.visitBookingId ?? bookingId,
        propertyTitle: request.propertyTitle,
      });
    } else if (bookingId || feedbackToken) {
      setFeedbackModalTarget({
        bookingId,
        token: decodedToken,
      });
    }
    nav.setParams({ bookingId: undefined, feedbackToken: undefined });
  }, [bookings, feedbackRequests, nav, route.params]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleCancelVisit = (booking: PropertyVisitBooking) => {
    Alert.alert(
      'Cancel Visit',
      `Are you sure you want to cancel the inspection scheduled for ${booking.preferredVisitDate}?`,
      [
        { text: 'Keep Visit', style: 'cancel' },
        {
          text: 'Yes, Cancel',
          style: 'destructive',
          onPress: async () => {
            setCancellingVisitId(booking.id);
            try {
              await cancelPropertyVisit(booking.id);
              Alert.alert('Visit Cancelled', 'Your visit booking has been cancelled.');
              await loadData();
            } catch (err: any) {
              Alert.alert('Unable to cancel visit', toApiError(err).message);
            } finally {
              setCancellingVisitId(null);
            }
          },
        },
      ],
    );
  };

  const handleOpenReschedule = (booking: PropertyVisitBooking) => {
    setRescheduleItem(booking);
    const existingDate = booking.confirmedVisitDate || booking.preferredVisitDate;
    setRescheduleDate(isValidVisitDate(existingDate) && existingDate >= todayKey() ? existingDate : todayKey());
    setRescheduleTime(booking.confirmedTime || booking.preferredTime || '10:00-11:00');
    setRescheduleReason('');
    setRescheduleError(null);
  };

  const handleConfirmReschedule = async () => {
    if (!rescheduleItem) return;
    if (!isValidVisitDate(rescheduleDate) || rescheduleDate < todayKey()) {
      setRescheduleError('Enter a valid date today or later using YYYY-MM-DD.');
      return;
    }
    if (!isValidVisitTimeRange(rescheduleTime)) {
      setRescheduleError('Choose a valid 24-hour time range.');
      return;
    }
    if (!rescheduleReason.trim()) {
      setRescheduleError('A reason is required to reschedule this visit.');
      return;
    }

    setRescheduleLoading(true);
    setRescheduleError(null);
    try {
      await reschedulePropertyVisit(rescheduleItem.id, {
        proposedVisitDate: rescheduleDate.trim(),
        proposedTime: rescheduleTime.trim(),
        reason: rescheduleReason.trim(),
      });
      setRescheduleItem(null);
      Alert.alert('Visit Rescheduled', 'Your site visit appointment has been updated successfully.');
      await loadData();
    } catch (err: any) {
      setRescheduleError(toApiError(err).message);
    } finally {
      setRescheduleLoading(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <Screen>
        <Card style={styles.authPromptCard}>
          <View style={styles.lockIconCircle}>
            <Icon name="shield" size={28} color={colors.primary} />
          </View>
          <AppText variant="h2" color={colors.ink} align="center">
            Sign In to View Visits
          </AppText>
          <AppText variant="body" color={colors.muted} align="center" style={styles.authPromptSub}>
            Track your site visit bookings, reschedule inspections, and submit feedback directly from your customer account.
          </AppText>
          <Pressable
            style={styles.signInBtn}
            onPress={() => nav.navigate('UserLogin', { returnScreen: 'MyVisits' })}>
            <AppText variant="label" color={colors.white}>
              Log In as Customer
            </AppText>
          </Pressable>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen keyboardAware>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandDot} />
          <AppText variant="caption" color={colors.primary} style={styles.eyebrow}>
            CUSTOMER PORTAL
          </AppText>
        </View>
        <AppText variant="h2" color={colors.ink} style={styles.headerTitle}>
          My Site Visits & Feedback
        </AppText>
        <AppText variant="body" color={colors.muted} style={styles.headerSubtitle}>
          Manage scheduled property walkthroughs, adjust dates, and share your inspection experience.
        </AppText>
      </View>

      {/* Tabs Switcher */}
      <View style={styles.tabBar}>
        <Pressable
          style={[styles.tabBtn, activeTab === 'VISITS' && styles.tabBtnActive]}
          onPress={() => setActiveTab('VISITS')}>
          <AppText
            variant="label"
            color={activeTab === 'VISITS' ? colors.white : colors.body}
            style={styles.tabText}>
            Scheduled Visits ({bookings.length})
          </AppText>
        </Pressable>
        <Pressable
          style={[styles.tabBtn, activeTab === 'FEEDBACK' && styles.tabBtnActive]}
          onPress={() => setActiveTab('FEEDBACK')}>
          <AppText
            variant="label"
            color={activeTab === 'FEEDBACK' ? colors.white : colors.body}
            style={styles.tabText}>
            Feedback Requests ({completedFeedbackItems.length})
          </AppText>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
          <AppText variant="caption" color={colors.muted} style={{ marginTop: 8 }}>
            Loading visit bookings...
          </AppText>
        </View>
      ) : activeTab === 'VISITS' ? visitsError ? (
        <ErrorView error={visitsError} onRetry={handleRefresh} />
      ) : (
        /* Visits List */
        bookings.length === 0 ? (
          <Card style={styles.emptyCard}>
            <View style={styles.emptyIconCircle}>
              <Icon name="calendar" size={26} color={colors.muted} />
            </View>
            <AppText variant="h3" color={colors.ink} align="center">
              No Site Visits Scheduled
            </AppText>
            <AppText variant="caption" color={colors.muted} align="center" style={styles.emptySub}>
              Browse our verified rental and lease properties to book a free accompanied engineering walkthrough.
            </AppText>
            <Pressable
              style={styles.browseBtn}
              onPress={() => nav.navigate('RentListings')}>
              <AppText variant="label" color={colors.white}>
                Browse Properties
              </AppText>
            </Pressable>
          </Card>
        ) : (
          <FlatList
            data={bookings}
            keyExtractor={item => String(item.id)}
            scrollEnabled={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
            renderItem={({ item }) => {
              const rawStatus = (
                item.status ??
                (item as any).visitStatus ??
                (item as any).bookingStatus ??
                (item as any).propertyVisitStatus ??
                (item as any).actionStatus ??
                (item as any).state ??
                ''
              )
                .toString()
                .trim()
                .toUpperCase()
                .replace(/[\s-]+/g, '_');

              const visitDate = (item.confirmedVisitDate || item.preferredVisitDate || '').slice(0, 10);

              const hasSubmittedFeedback =
                item.hasFeedback === true ||
                (item as any).feedbackSubmitted === true ||
                locallyCompletedIds.has(item.id) ||
                feedbackRequests.some(
                  r =>
                    (r.visitBookingId === item.id ||
                      String(r.bookingReference) === String(item.id) ||
                      String(r.id) === String(item.id)) &&
                    (r.isSubmitted ||
                      (r.status?.toUpperCase().includes('SUBMITTED') ?? false) ||
                      r.status?.toUpperCase() === 'COMPLETED'),
                );

              // A visit is completed ONLY if:
              // 1. Status explicitly indicates completion (COMPLETED, VISITED, DONE, ATTENDED, CLOSED, FINISHED)
              // 2. Explicit completion flags from backend (completed === true, isCompleted === true, visitCompletedAt)
              // 3. Feedback has already been submitted
              // NOTE: If status is REQUESTED, PENDING, CONFIRMED, or RESCHEDULED, the visit has not taken place yet,
              // so customer review must NOT be displayed!
              const isInProgressOrUpcoming =
                ['REQUESTED', 'PENDING', 'CONFIRMED', 'RESCHEDULED'].includes(rawStatus);

              const statusIndicatesComplete =
                !isInProgressOrUpcoming &&
                (rawStatus === 'COMPLETED' ||
                  rawStatus.includes('COMPLETE') ||
                  rawStatus === 'VISITED' ||
                  rawStatus === 'DONE' ||
                  rawStatus === 'ATTENDED' ||
                  rawStatus === 'CLOSED' ||
                  rawStatus === 'FINISHED');

              const flagsIndicateComplete =
                !isInProgressOrUpcoming &&
                (Boolean((item as any).completed) ||
                  Boolean((item as any).isCompleted) ||
                  Boolean((item as any).visitCompletedAt) ||
                  Boolean((item as any).visitedAt));

              const isCompleted =
                statusIndicatesComplete ||
                flagsIndicateComplete ||
                hasSubmittedFeedback;

              const isCancelled = !isCompleted && (rawStatus === 'CANCELLED' || rawStatus === 'REJECTED');
              const displayStatus = isCompleted ? 'COMPLETED' : isCancelled ? 'CANCELLED' : (rawStatus || 'SCHEDULED');

              // Reschedule and Cancel Visit buttons should ONLY be displayed when the visit is NOT completed and NOT cancelled
              const canManageVisit =
                !isCompleted &&
                !isCancelled &&
                ['PENDING', 'REQUESTED', 'CONFIRMED', 'RESCHEDULED'].includes(displayStatus);

              return (
                <Card style={styles.bookingCard}>
                  <View style={styles.bookingCardTop}>
                    <View style={styles.typeBadge}>
                      <AppText variant="caption" color={colors.primary} style={styles.typeBadgeText}>
                        {item.propertyType || 'VISIT'}
                      </AppText>
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        isCancelled && styles.statusCancelled,
                        isCompleted && styles.statusCompleted,
                      ]}>
                      <AppText
                        variant="caption"
                        color={isCancelled ? colors.error : isCompleted ? colors.success : colors.ink}
                        style={styles.statusText}>
                        {displayStatus}
                      </AppText>
                    </View>
                  </View>

                  <AppText variant="h3" color={colors.ink} style={styles.bookingPropertyTitle}>
                    {item.propertyTitle || `Property #${item.propertyId}`}
                  </AppText>
                  {item.propertyLocation ? (
                    <AppText variant="caption" color={colors.muted} style={styles.bookingLocation}>
                      {item.propertyLocation}
                    </AppText>
                  ) : null}

                  <View style={styles.dateTimeRow}>
                    <View style={styles.dateTimeItem}>
                      <Icon name="calendar" size={14} color={colors.primary} />
                      <AppText variant="caption" color={colors.body}>
                        Preferred: {item.preferredVisitDate} · {item.preferredTime}
                      </AppText>
                    </View>
                  </View>
                  {item.confirmedVisitDate || item.confirmedTime ? (
                    <View style={styles.dateTimeRow}>
                      <View style={styles.dateTimeItem}>
                        <Icon name="calendar" size={14} color={colors.primary} />
                        <AppText variant="caption" color={colors.body}>
                          Confirmed: {item.confirmedVisitDate || item.preferredVisitDate} · {item.confirmedTime || item.preferredTime}
                        </AppText>
                      </View>
                    </View>
                  ) : null}

                  {item.visitNotes ? (
                    <AppText variant="caption" color={colors.muted} style={styles.visitNotes}>
                      "{item.visitNotes}"
                    </AppText>
                  ) : null}

                  {/* Actions Row */}
                  {canManageVisit || hasSubmittedFeedback || isCompleted ? (
                    <View style={styles.actionsRow}>
                      {canManageVisit ? (
                        <>
                          <Pressable
                            style={[styles.actionBtnSecondary, cancellingVisitId !== null && styles.btnDisabled]}
                            accessibilityRole="button"
                            accessibilityLabel={`Reschedule visit for ${item.propertyTitle || `property ${item.propertyId}`}`}
                            disabled={cancellingVisitId !== null}
                            onPress={() => handleOpenReschedule(item)}>
                            <AppText variant="caption" color={colors.primary} style={styles.btnBold}>
                              Reschedule
                            </AppText>
                          </Pressable>
                          <Pressable
                            style={[styles.actionBtnDanger, cancellingVisitId !== null && styles.btnDisabled]}
                            accessibilityRole="button"
                            accessibilityLabel={`Cancel visit for ${item.propertyTitle || `property ${item.propertyId}`}`}
                            disabled={cancellingVisitId !== null}
                            onPress={() => handleCancelVisit(item)}>
                            {cancellingVisitId === item.id ? (
                              <ActivityIndicator size="small" color={colors.error} />
                            ) : (
                              <AppText variant="caption" color={colors.error} style={styles.btnBold}>
                                Cancel
                              </AppText>
                            )}
                          </Pressable>
                        </>
                      ) : null}

                      {hasSubmittedFeedback ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Icon name="check" size={14} color={colors.success} />
                          <AppText variant="caption" color={colors.success} style={styles.btnBold}>
                            Feedback submitted
                          </AppText>
                        </View>
                      ) : isCompleted ? (
                        <Pressable
                          style={styles.actionBtnFeedback}
                          onPress={() =>
                            setFeedbackModalTarget({
                              bookingId: item.id,
                              propertyTitle: item.propertyTitle || `Property #${item.propertyId}`,
                            })
                          }>
                          <Icon name="star" size={14} color="#F59E0B" fill="#F59E0B" />
                          <AppText variant="caption" color="#B45309" style={styles.btnBold}>
                            Rate Visit
                          </AppText>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </Card>
              );
            }}
          />
        )
      ) : feedbackError ? (
        <ErrorView error={feedbackError} onRetry={handleRefresh} />
      ) : (
        /* Feedback Requests List */
        completedFeedbackItems.length === 0 ? (
          <Card style={styles.emptyCard}>
            <View style={styles.emptyIconCircle}>
              <Icon name="star" size={26} color="#F59E0B" fill="#F59E0B" />
            </View>
            <AppText variant="h3" color={colors.ink} align="center">
              No Pending Feedback
            </AppText>
            <AppText variant="caption" color={colors.muted} align="center" style={styles.emptySub}>
              Once you complete an accompanied walkthrough, inspection feedback requests will appear here.
            </AppText>
          </Card>
        ) : (
          <FlatList
            data={completedFeedbackItems}
            keyExtractor={(item, index) =>
              item.feedbackToken || item.bookingReference || `${item.id}-${index}`
            }
            scrollEnabled={false}
            renderItem={({ item }) => (
              <Card style={styles.feedbackCard}>
                <View style={styles.feedbackCardHeader}>
                  <View style={styles.feedbackIconWrap}>
                    <Icon name="star" size={18} color="#F59E0B" fill="#F59E0B" />
                  </View>
                  <View style={styles.feedbackTextCol}>
                    <AppText variant="label" color={colors.ink}>
                      {item.propertyTitle || `Visit Request #${item.id}`}
                    </AppText>
                    <AppText variant="caption" color={colors.muted}>
                      {`Feedback request ${item.bookingReference || `#${item.visitBookingId ?? item.id}`}`}
                    </AppText>
                  </View>
                  {item.isSubmitted || item.status?.toUpperCase().includes('SUBMITTED') || (item.visitBookingId && locallyCompletedIds.has(item.visitBookingId)) ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Icon name="check" size={14} color={colors.success} />
                      <AppText variant="caption" color={colors.success} style={styles.btnBold}>
                        Submitted
                      </AppText>
                    </View>
                  ) : item.feedbackToken || item.visitBookingId ? (
                    <Pressable
                      style={styles.giveFeedbackBtn}
                      onPress={() =>
                        setFeedbackModalTarget({
                          token: item.feedbackToken || undefined,
                          bookingId: item.visitBookingId,
                          propertyTitle: item.propertyTitle,
                        })
                      }>
                      <AppText variant="caption" color={colors.white} style={styles.btnBold}>
                        Rate Visit
                      </AppText>
                    </Pressable>
                  ) : (
                    <AppText variant="caption" color={colors.muted} style={styles.btnBold}>
                      Feedback unavailable
                    </AppText>
                  )}
                </View>
              </Card>
            )}
          />
        )
      )}

      {/* Reschedule Modal */}
      {rescheduleItem ? (
        <Modal
          visible={!!rescheduleItem}
          transparent
          animationType="fade"
          onRequestClose={() => {
            Keyboard.dismiss();
            if (!rescheduleLoading) setRescheduleItem(null);
          }}>
          <Pressable
            style={styles.modalOverlay}
            onPress={() => {
              Keyboard.dismiss();
              if (!rescheduleLoading) setRescheduleItem(null);
            }}>
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={styles.keyboardAvoidingWrap}>
              <Pressable style={styles.modalSheet} onPress={e => e.stopPropagation()}>
                <View style={styles.modalHeader}>
                  <AppText variant="h2" color={colors.ink}>
                    Reschedule Site Visit
                  </AppText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close reschedule form"
                    disabled={rescheduleLoading}
                    hitSlop={8}
                    onPress={() => {
                      Keyboard.dismiss();
                      setRescheduleItem(null);
                    }}>
                    <Icon name="x" size={18} color={colors.muted} />
                  </Pressable>
                </View>

                <ScrollView
                  style={styles.modalScroll}
                  contentContainerStyle={styles.modalScrollContent}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                  bounces={false}>
                  <AppText variant="caption" color={colors.muted} style={{ marginBottom: spacing.sm }}>
                    Propose a new convenient date and time slot for{' '}
                    <AppText variant="label" color={colors.ink}>
                      {rescheduleItem.propertyTitle || `Property #${rescheduleItem.propertyId}`}
                    </AppText>
                  </AppText>

                  <TextField
                    label="Proposed Date (YYYY-MM-DD)"
                    pickerMode="date"
                    value={rescheduleDate}
                    onChangeText={value => { setRescheduleDate(value); setRescheduleError(null); }}
                    placeholder="YYYY-MM-DD"
                    required
                  />

                  <TextField
                    label="Proposed Time Slot"
                    pickerMode="time"
                    value={rescheduleTime}
                    onChangeText={value => { setRescheduleTime(value); setRescheduleError(null); }}
                    placeholder="10:00-11:00"
                    required
                  />

                  <AppText variant="caption" color={colors.muted} style={{ marginBottom: 6, marginTop: -8 }}>
                    Or select a quick slot:
                  </AppText>
                  <View style={styles.timeSlotRow}>
                    {['10:00-11:00', '11:00-12:00', '14:00-15:00', '16:00-17:00'].map(slot => (
                      <Pressable
                        key={slot}
                        accessibilityRole="button"
                        accessibilityLabel={`Select visit time ${slot}`}
                        accessibilityState={{ selected: rescheduleTime === slot }}
                        disabled={rescheduleLoading}
                        style={[
                          styles.slotPill,
                          rescheduleTime === slot && styles.slotPillActive,
                        ]}
                        onPress={() => {
                          Keyboard.dismiss();
                          setRescheduleTime(slot);
                        }}>
                        <Text
                          style={[
                            styles.slotPillText,
                            rescheduleTime === slot && styles.slotPillTextActive,
                          ]}>
                          {slot}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <AppText variant="caption" color={colors.body} style={styles.fieldLabel}>
                    Reason (Required)
                  </AppText>
                  <TextInput
                    style={styles.modalInputMultiline}
                    multiline
                    numberOfLines={2}
                    value={rescheduleReason}
                    onChangeText={value => { setRescheduleReason(value); setRescheduleError(null); }}
                    placeholder="e.g. Unavailable at the original scheduled time..."
                    accessibilityLabel="Required reason for rescheduling"
                    editable={!rescheduleLoading}
                  />
                  {rescheduleError ? (
                    <AppText variant="caption" color={colors.error} style={styles.rescheduleError}>
                      {rescheduleError}
                    </AppText>
                  ) : null}

                  <Pressable
                    style={[styles.confirmBtn, rescheduleLoading && styles.btnDisabled]}
                    disabled={rescheduleLoading}
                    onPress={handleConfirmReschedule}>
                    {rescheduleLoading ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.confirmBtnText}>Confirm Reschedule</Text>
                    )}
                  </Pressable>
                </ScrollView>
              </Pressable>
            </KeyboardAvoidingView>
          </Pressable>
        </Modal>
      ) : null}

      {/* Star Rating & Comments Feedback Modal */}
      {feedbackModalTarget ? (
        <PropertyVisitFeedbackModal
          visible={!!feedbackModalTarget}
          bookingId={feedbackModalTarget.bookingId}
          token={feedbackModalTarget.token}
          propertyTitle={feedbackModalTarget.propertyTitle}
          onClose={() => setFeedbackModalTarget(null)}
          onSuccess={() => {
            if (feedbackModalTarget.bookingId) {
              setLocallyCompletedIds(prev => new Set(prev).add(feedbackModalTarget.bookingId!));
            }
            loadData();
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginBottom: spacing.md,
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
  eyebrow: {
    fontWeight: '800',
    letterSpacing: 0.8,
    fontSize: 10,
  },
  headerTitle: {
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: radius.md,
    padding: 4,
    marginBottom: spacing.md,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    borderRadius: radius.sm,
  },
  tabBtnActive: {
    backgroundColor: colors.primary,
  },
  tabText: {
    fontSize: 12,
  },
  loaderWrap: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
  emptyCard: {
    padding: spacing.xl,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  emptySub: {
    marginTop: 4,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  browseBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  authPromptCard: {
    padding: spacing.xl,
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  lockIconCircle: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  authPromptSub: {
    marginTop: 6,
    marginBottom: spacing.lg,
    lineHeight: 20,
    paddingHorizontal: spacing.md,
  },
  signInBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
  },
  bookingCard: {
    marginBottom: spacing.sm,
    padding: spacing.md,
  },
  bookingCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  typeBadge: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.xs,
  },
  typeBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  statusPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  statusCancelled: {
    backgroundColor: '#FEE2E2',
  },
  statusCompleted: {
    backgroundColor: '#DCFCE7',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  bookingPropertyTitle: {
    marginBottom: 2,
  },
  bookingLocation: {
    marginBottom: 6,
  },
  dateTimeRow: {
    flexDirection: 'row',
    gap: 16,
    marginVertical: 4,
  },
  dateTimeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  visitNotes: {
    backgroundColor: '#F8FAFC',
    padding: spacing.xs,
    borderRadius: radius.xs,
    marginTop: 6,
    fontStyle: 'italic',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    paddingTop: spacing.sm,
    justifyContent: 'flex-end',
  },
  actionBtnSecondary: {
    minHeight: 44,
    minWidth: 72,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.xs,
    backgroundColor: colors.primaryLight,
  },
  actionBtnDanger: {
    minHeight: 44,
    minWidth: 72,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.xs,
    backgroundColor: '#FEE2E2',
  },
  actionBtnFeedback: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.xs,
    backgroundColor: '#FEF3C7',
  },
  btnBold: {
    fontWeight: '700',
    fontSize: 11,
  },
  feedbackCard: {
    marginBottom: spacing.xs,
    padding: spacing.sm,
  },
  feedbackCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  feedbackIconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedbackTextCol: {
    flex: 1,
  },
  giveFeedbackBtn: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.xs,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  keyboardAvoidingWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    maxHeight: '88%',
  },
  modalSheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: radius.xl,
    padding: spacing.lg,
    paddingBottom: spacing.sm,
    overflow: 'hidden',
    ...shadow.modal,
  },
  modalScroll: {
    width: '100%',
  },
  modalScrollContent: {
    paddingBottom: spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  fieldLabel: {
    fontWeight: '700',
    marginTop: spacing.sm,
    marginBottom: 4,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.sm,
    padding: spacing.sm,
    fontSize: 14,
    color: colors.ink,
  },
  modalInputMultiline: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.sm,
    padding: spacing.sm,
    fontSize: 14,
    color: colors.ink,
    minHeight: 72,
    textAlignVertical: 'top',
  },
  rescheduleError: {
    marginTop: spacing.sm,
  },
  timeSlotRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  slotPill: {
    width: '48.5%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotPillActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  slotPillText: {
    fontSize: 11,
    color: colors.body,
    fontWeight: '600',
  },
  slotPillTextActive: {
    color: colors.primary,
  },
  confirmBtn: {
    backgroundColor: colors.primary,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  btnDisabled: {
    opacity: 0.6,
  },
});
