import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import {
  approveAndPublishProperty,
  getAwaitingPropertyVerification,
  getPropertyReviewHistory,
  reviewPropertyMedia,
  submitPropertyReview,
  type MediaReviewAction,
  type PropertyMediaReviewInput,
  type PropertyReviewHistoryEntry,
  type PropertyReviewMedia,
  type PropertyReviewRecord,
  type ReviewPropertyType,
} from '../api/propertyReview';
import { getPmsAdminRecords } from '../api/pmsAdmin';
import { sessionStore } from '../api/auth';
import { toApiError } from '../api/errors';
import {
  AppText,
  Button,
  Card,
  EmptyView,
  Icon,
  Screen,
} from '../components';
import { PropertyMediaSlide } from '../components/PropertyMediaSlide';
import { RoleGuard } from '../components/RoleGuard';
import { canAccessAdminScreen, normalizeUserRole } from '../utils/pmsAccess';
import { pmsAdminColors } from '../theme/pmsAdminColors';
import type { RootStackParamList } from '../types/navigation';
import { getCoverImageMedia, isVideoMedia, resolveMediaUrl } from '../utils/media';

type ReviewTab = 'QUEUE' | 'PUBLISH';
type PropertyRoute = RouteProp<RootStackParamList, 'AdminPropertyReviewTracker'>;

const colors = {
  text: '#172B4D',
  muted: '#718096',
  border: '#E5EAF1',
  background: '#F5F7FB',
  green: '#940106',
  greenBg: '#FDF2F2',
  amber: '#A86505',
  amberBg: '#FFF5E3',
  red: '#C92A36',
  redBg: '#FFF0F0',
  blueBg: '#EDF4FF',
};

function recordType(record: PropertyReviewRecord): ReviewPropertyType | undefined {
  const values = [record.propertyType, record.listingType, record.type, record.purpose]
    .map(value => String(value ?? '').trim().toUpperCase());
  return values.find((value): value is ReviewPropertyType =>
    value === 'RENT' || value === 'LEASE',
  );
}

function recordId(record: PropertyReviewRecord): string {
  const value = record.propertyId ?? record.id;
  return value === null || value === undefined ? '' : String(value);
}

function recordTitle(record: PropertyReviewRecord): string {
  const value = record.title ?? record.propertyTitle ?? record.name ?? record.aboutProperty;
  return typeof value === 'string' && value.trim() ? value.trim() : 'Property listing';
}

function recordLocation(record: PropertyReviewRecord): string {
  return [
    record.area,
    record.city,
    record.location,
    record.pincode ? `PIN ${String(record.pincode)}` : undefined,
  ]
    .filter((value): value is string | number => typeof value === 'string' || typeof value === 'number')
    .map(String)
    .filter(Boolean)
    .join(', ');
}

function recordMedia(record: PropertyReviewRecord): PropertyReviewMedia[] {
  const items = record.media ?? record.propertyMedia ?? record.images;
  return Array.isArray(items)
    ? items.filter((item): item is PropertyReviewMedia => Boolean(item && typeof item === 'object'))
    : [];
}

function mediaId(media: PropertyReviewMedia): string {
  const value = media.mediaId ?? media.id;
  return value === null || value === undefined ? '' : String(value);
}

function mediaUri(media: PropertyReviewMedia): string {
  return resolveMediaUrl(
    media.fileUrl ?? media.mediaUrl ?? media.url ?? media.path ?? media.filePath,
  );
}

function isVerified(record: PropertyReviewRecord): boolean {
  return [record.verified, record.verificationStatus].some(
    value => value === true || ['true', 'verified'].includes(String(value ?? '').trim().toLowerCase()),
  );
}

function isPublished(record: PropertyReviewRecord): boolean {
  const status = String(record.publicationStatus ?? record.status ?? '').toUpperCase();
  return record.published === true || status === 'PUBLISHED';
}

function statusOf(record: PropertyReviewRecord): string {
  return String(record.approvalStatus ?? record.status ?? 'PENDING').toUpperCase();
}

function historyText(entry: PropertyReviewHistoryEntry): string {
  const date = entry.createdAt ? new Date(entry.createdAt) : null;
  const dateText =
    date && !Number.isNaN(date.getTime()) ? date.toLocaleString() : 'Date unavailable';
  return [
    String(entry.actionType ?? 'Review updated').replace(/_/g, ' '),
    entry.actionBy,
    dateText,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function AdminPropertyReviewTrackerScreen() {
  return (
    <RoleGuard screenName="AdminPropertyReviewTracker">
      <AdminPropertyReviewTrackerContent />
    </RoleGuard>
  );
}

function AdminPropertyReviewTrackerContent() {
  const route = useRoute<PropertyRoute>();
  const role = normalizeUserRole(sessionStore.getUser());
  const isAdmin = role === 'ADMIN';
  const hasReviewAccess = canAccessAdminScreen(role, 'AdminPropertyReviewTracker');
  const [activeTab, setActiveTab] = useState<ReviewTab>('QUEUE');
  const [typeFilter, setTypeFilter] = useState<'ALL' | ReviewPropertyType>('ALL');
  const [queue, setQueue] = useState<PropertyReviewRecord[]>([]);
  const [publishQueue, setPublishQueue] = useState<PropertyReviewRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeIsWarning, setNoticeIsWarning] = useState(false);
  const [selected, setSelected] = useState<PropertyReviewRecord | null>(null);
  const [overallNote, setOverallNote] = useState('');
  const [mediaDecisions, setMediaDecisions] = useState<Record<string, MediaReviewAction>>({});
  const [mediaNotes, setMediaNotes] = useState<Record<string, string>>({});
  const [history, setHistory] = useState<PropertyReviewHistoryEntry[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [reviewSaving, setReviewSaving] = useState(false);
  const [mediaSavingId, setMediaSavingId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const handledRouteTarget = useRef<string | null>(null);

  const openRecord = useCallback((record: PropertyReviewRecord) => {
    setSelected(record);
    setOverallNote('');
    setMediaDecisions({});
    setMediaNotes({});
    setHistory([]);
    setHistoryError(null);
    setReviewError(null);
  }, []);

  const loadRecords = useCallback(async (quiet = false) => {
    if (!quiet) {
      setLoading(true);
      setRefreshing(true);
    }
    setLoadError(null);
    setPublishError(null);

    try {
      const records = await getAwaitingPropertyVerification();
      setQueue(records);

      const targetId = route.params?.propertyId;
      const targetType = route.params?.propertyType;
      if (targetId !== undefined) {
        const targetKey = `${targetType ?? 'ALL'}:${String(targetId)}`;
        const target = records.find(record =>
          recordId(record) === String(targetId) &&
          (!targetType || recordType(record) === targetType),
        );
        if (target) {
          openRecord(target);
          handledRouteTarget.current = targetKey;
        } else if (handledRouteTarget.current !== targetKey) {
          setNotice('This property is no longer awaiting verification. Check its current publication status in the tracker.');
          setNoticeIsWarning(true);
          handledRouteTarget.current = targetKey;
        }
      }
    } catch (error) {
      setLoadError(toApiError(error).message);
    }

    if (isAdmin) {
      try {
        const [rent, lease] = await Promise.all([
          getPmsAdminRecords<PropertyReviewRecord>('rent'),
          getPmsAdminRecords<PropertyReviewRecord>('lease'),
        ]);
        setPublishQueue([
          ...rent.map(record => ({ ...record, propertyType: recordType(record) ?? 'RENT' as const })),
          ...lease.map(record => ({ ...record, propertyType: recordType(record) ?? 'LEASE' as const })),
        ].filter(record =>
          isVerified(record) && !isPublished(record) && statusOf(record) !== 'REJECTED',
        ));
      } catch (error) {
        setPublishError(toApiError(error).message);
      }
    } else {
      setPublishQueue([]);
    }

    if (!quiet) {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAdmin, openRecord, route.params?.propertyId, route.params?.propertyType]);

  useFocusEffect(
    useCallback(() => {
      void loadRecords();
      return () => {
        handledRouteTarget.current = null;
      };
    }, [loadRecords]),
  );

  const filteredQueue = useMemo(
    () => typeFilter === 'ALL'
      ? queue
      : queue.filter(record => recordType(record) === typeFilter),
    [queue, typeFilter],
  );
  const filteredPublishQueue = useMemo(
    () => typeFilter === 'ALL'
      ? publishQueue
      : publishQueue.filter(record => recordType(record) === typeFilter),
    [publishQueue, typeFilter],
  );

  const loadHistory = async (
    record: PropertyReviewRecord,
    itemId?: string,
  ) => {
    const type = recordType(record);
    const id = recordId(record);
    if (!type || !id) {
      setHistoryError('Property type or ID is missing; history cannot be loaded.');
      return;
    }
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const entries = await getPropertyReviewHistory(
        type,
        id,
        itemId || undefined,
      );
      setHistory(entries);
    } catch (error) {
      setHistoryError(toApiError(error).message);
      setHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const saveMediaReview = async (media: PropertyReviewMedia) => {
    if (!selected) return;
    const type = recordType(selected);
    const id = recordId(selected);
    const itemId = mediaId(media);
    const action = mediaDecisions[itemId];
    if (!type || !id || !itemId || !action) {
      setReviewError('Select a media decision and confirm the property and media IDs.');
      return;
    }

    setMediaSavingId(itemId);
    setReviewError(null);
    try {
      await reviewPropertyMedia(type, id, itemId, {
        action,
        note: mediaNotes[itemId],
      });
      setSelected(current => {
        if (!current) return current;
        const updatedMedia = recordMedia(current).map(item =>
          mediaId(item) === itemId
            ? {
              ...item,
              reviewStatus: action,
              reviewNote: mediaNotes[itemId]?.trim() || '',
            }
            : item,
        );
        return { ...current, media: updatedMedia };
      });
      setMediaDecisions(current => {
        const next = { ...current };
        delete next[itemId];
        return next;
      });
      setMediaNotes(current => {
        const next = { ...current };
        delete next[itemId];
        return next;
      });
    } catch (error) {
      setReviewError(toApiError(error).message);
    } finally {
      setMediaSavingId(null);
    }
  };

  const submitReview = async (action: 'VERIFIED' | 'CHANGE_REQUESTED') => {
    if (!selected) return;
    const type = recordType(selected);
    const id = recordId(selected);
    if (!type || !id) {
      setReviewError('This queue item is missing its RENT/LEASE type or property ID.');
      return;
    }

    const mediaReviews: PropertyMediaReviewInput[] = recordMedia(selected)
      .filter(media => mediaDecisions[mediaId(media)] && mediaId(media))
      .map(media => ({
        mediaId: mediaId(media),
        action: mediaDecisions[mediaId(media)],
        note: mediaNotes[mediaId(media)]?.trim() || undefined,
      }));

    setReviewSaving(true);
    setReviewError(null);
    setNotice(null);
    try {
      const result = await submitPropertyReview(type, id, {
        action,
        note: overallNote,
        mediaReviews,
      });
      const warning = typeof result.warning === 'string' ? result.warning : null;
      setSelected(null);
      setNotice(warning || String(result.message ?? (
        action === 'VERIFIED'
          ? 'Property verified. An administrator can now approve and publish it.'
          : 'Change request sent to the property provider.'
      )));
      setNoticeIsWarning(Boolean(warning));
      await loadRecords(true);
    } catch (error) {
      setReviewError(toApiError(error).message);
    } finally {
      setReviewSaving(false);
    }
  };

  const publishProperty = async (record: PropertyReviewRecord) => {
    const id = recordId(record);
    if (!id) {
      setPublishError('This property does not include an ID required for publication.');
      return;
    }
    setPublishingId(id);
    setPublishError(null);
    setNotice(null);
    setNoticeIsWarning(false);
    try {
      const result = await approveAndPublishProperty(id);
      setNotice(String(result.message ?? 'Property approved and published.'));
      setNoticeIsWarning(false);
      await loadRecords(true);
    } catch (error) {
      setPublishError(toApiError(error).message);
    } finally {
      setPublishingId(null);
    }
  };

  if (!hasReviewAccess) {
    return (
      <Screen>
        <Card style={styles.accessCard}>
          <Icon name="shield" size={28} color={pmsAdminColors.primary} />
          <AppText variant="h3" color={colors.text}>Reviewer access required</AppText>
          <AppText color={colors.muted}>
            Sign in with an administrator or field-officer account to access property reviews.
          </AppText>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void loadRecords()}
          tintColor={pmsAdminColors.primary}
        />
      }
    >
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <Icon name="shield" size={22} color="#FFFFFF" />
        </View>
        <View style={styles.heroCopy}>
          <AppText variant="h2" color={colors.text}>Property Review Tracker</AppText>
          <AppText variant="caption" color={colors.muted}>
            Review RENT and LEASE listings, photos, and publication status.
          </AppText>
        </View>
      </View>

      <View style={styles.summaryRow}>
        <SummaryCard label="Awaiting review" value={queue.length} />
        {isAdmin ? <SummaryCard label="Ready to publish" value={publishQueue.length} /> : null}
      </View>

      <View style={styles.tabRow}>
        <FilterTab label="Verification queue" active={activeTab === 'QUEUE'} onPress={() => setActiveTab('QUEUE')} />
        {isAdmin ? (
          <FilterTab label="Ready to publish" active={activeTab === 'PUBLISH'} onPress={() => setActiveTab('PUBLISH')} />
        ) : null}
      </View>

      <View style={styles.filterRow}>
        {(['ALL', 'RENT', 'LEASE'] as const).map(type => (
          <FilterTab
            key={type}
            label={type === 'ALL' ? 'All listings' : type}
            active={typeFilter === type}
            onPress={() => setTypeFilter(type)}
            compact
          />
        ))}
      </View>

      {notice ? (
        <View style={[styles.notice, noticeIsWarning && styles.warningNotice]}>
          <Icon name={noticeIsWarning ? 'alert' : 'check'} size={16} color={noticeIsWarning ? colors.amber : colors.green} />
          <AppText variant="caption" color={noticeIsWarning ? colors.amber : colors.green} style={styles.noticeText}>
            {notice}
          </AppText>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={pmsAdminColors.primary} />
          <AppText variant="caption" color={colors.muted}>Loading property reviews…</AppText>
        </View>
      ) : activeTab === 'QUEUE' ? (
        loadError ? (
          <ErrorMessage message={loadError} onRetry={() => void loadRecords()} />
        ) : filteredQueue.length ? (
          filteredQueue.map((record, index) => (
            <PropertyCard
              key={`${recordType(record) ?? 'unknown'}-${recordId(record) || index}`}
              record={record}
              actionLabel="Review listing"
              onPress={() => openRecord(record)}
            />
          ))
        ) : (
          <EmptyView
            title="No listings awaiting verification"
            message="New agent submissions and resubmissions will appear here."
          />
        )
      ) : publishError ? (
        <ErrorMessage message={publishError} onRetry={() => void loadRecords()} />
      ) : filteredPublishQueue.length ? (
        filteredPublishQueue.map((record, index) => (
          <PropertyCard
            key={`${recordType(record) ?? 'unknown'}-${recordId(record) || index}`}
            record={record}
            actionLabel={publishingId === recordId(record) ? 'Publishing…' : 'Approve & publish'}
            loading={publishingId === recordId(record)}
            onPress={() => void publishProperty(record)}
          />
        ))
      ) : (
        <EmptyView
          title="No verified listings to publish"
          message="Verified, unpublished RENT and LEASE properties will appear here for administrators."
        />
      )}

      <Modal
        visible={selected !== null}
        animationType="slide"
        onRequestClose={() => setSelected(null)}
      >
        {selected ? (
          <ScrollView
            style={styles.modal}
            contentContainerStyle={styles.modalContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleWrap}>
                <AppText variant="h2" color={colors.text}>{recordTitle(selected)}</AppText>
                <AppText variant="caption" color={colors.muted}>
                  {recordType(selected) ?? 'Unknown type'} · Property #{recordId(selected) || '—'}
                </AppText>
              </View>
              <Pressable accessibilityRole="button" onPress={() => setSelected(null)} style={styles.closeButton}>
                <Icon name="x" size={20} color={colors.text} />
              </Pressable>
            </View>

            <Card style={styles.detailCard}>
              <InfoLine label="Location" value={recordLocation(selected) || 'Not provided'} />
              <InfoLine label="Provider" value={String(selected.providerName ?? selected.ownerName ?? selected.agentName ?? 'Not provided')} />
              <InfoLine label="Contact" value={String(selected.providerPhone ?? selected.ownerPhone ?? selected.contactNumber ?? 'Not provided')} />
              <InfoLine label="Description" value={String(selected.description ?? selected.aboutProperty ?? 'Not provided')} />
            </Card>

            <View style={styles.sectionHeader}>
              <AppText variant="h3" color={colors.text}>Property media</AppText>
              <AppText variant="caption" color={colors.muted}>{recordMedia(selected).length} item(s)</AppText>
            </View>
            {recordMedia(selected).length ? recordMedia(selected).map((media, index) => {
              const id = mediaId(media);
              const uri = mediaUri(media);
              const cover = getCoverImageMedia([media]);
              return (
                <Card key={id || `media-${index}`} style={styles.mediaCard}>
                  {uri ? (
                    <PropertyMediaSlide
                      uri={uri}
                      fallbackUri={cover ? mediaUri(cover) : undefined}
                      isVideo={isVideoMedia(media)}
                      aspectRatio={16 / 9}
                      isActive={false}
                      style={styles.mediaPreview}
                    />
                  ) : (
                    <View style={styles.missingMedia}>
                      <Icon name="image" size={22} color={colors.muted} />
                      <AppText variant="caption" color={colors.muted}>Media preview unavailable</AppText>
                    </View>
                  )}
                  <View style={styles.mediaInfo}>
                    <View style={styles.mediaHeading}>
                      <AppText variant="label" color={colors.text} numberOfLines={1} style={styles.mediaName}>
                        {String(media.fileName ?? media.name ?? `Media ${index + 1}`)}
                      </AppText>
                      <StatusPill label={String(media.reviewStatus ?? 'NOT REVIEWED').replace(/_/g, ' ')} />
                    </View>
                    {id ? (
                      <>
                        <View style={styles.decisionRow}>
                          <DecisionButton
                            label="Approve photo"
                            selected={mediaDecisions[id] === 'APPROVED'}
                            onPress={() => setMediaDecisions(current => ({ ...current, [id]: 'APPROVED' }))}
                          />
                          <DecisionButton
                            label="Request replacement"
                            selected={mediaDecisions[id] === 'REPLACE_REQUESTED'}
                            danger
                            onPress={() => setMediaDecisions(current => ({ ...current, [id]: 'REPLACE_REQUESTED' }))}
                          />
                        </View>
                        {mediaDecisions[id] ? (
                          <>
                            <TextInput
                              value={mediaNotes[id] ?? ''}
                              onChangeText={value => setMediaNotes(current => ({ ...current, [id]: value }))}
                              placeholder="Optional feedback for this media"
                              placeholderTextColor="#8A96A8"
                              style={styles.input}
                              multiline
                            />
                            <Button
                              label={mediaSavingId === id ? 'Saving media review…' : 'Save media review'}
                              variant="outline"
                              onPress={() => void saveMediaReview(media)}
                              loading={mediaSavingId === id}
                              disabled={mediaSavingId !== null || reviewSaving}
                              fullWidth
                            />
                          </>
                        ) : null}
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => void loadHistory(selected, id)}
                          style={styles.historyLink}
                        >
                          <Icon name="clock" size={14} color={pmsAdminColors.primary} />
                          <AppText variant="caption" color={pmsAdminColors.primary}>Media review history</AppText>
                        </Pressable>
                      </>
                    ) : (
                      <AppText variant="caption" color={colors.red}>Media ID is missing; this item cannot be reviewed.</AppText>
                    )}
                  </View>
                </Card>
              );
            }) : (
              <Card style={styles.noMediaCard}>
                <Icon name="image" size={22} color={colors.muted} />
                <AppText variant="caption" color={colors.muted}>No media attached to this listing.</AppText>
              </Card>
            )}

            <View style={styles.sectionHeader}>
              <AppText variant="h3" color={colors.text}>Overall review</AppText>
              <Pressable onPress={() => void loadHistory(selected)} style={styles.historyLink}>
                <Icon name="clock" size={14} color={pmsAdminColors.primary} />
                <AppText variant="caption" color={pmsAdminColors.primary}>Property history</AppText>
              </Pressable>
            </View>
            <TextInput
              value={overallNote}
              onChangeText={setOverallNote}
              placeholder="Add review feedback for the owner or agent"
              placeholderTextColor="#8A96A8"
              style={[styles.input, styles.overallNote]}
              multiline
            />
            <View style={styles.reviewActions}>
              <Button
                label={reviewSaving ? 'Submitting…' : 'Verify property'}
                onPress={() => void submitReview('VERIFIED')}
                loading={reviewSaving}
                disabled={reviewSaving}
                fullWidth={false}
                style={styles.reviewActionButton}
              />
              <Button
                label={reviewSaving ? 'Submitting…' : 'Request changes'}
                variant="outline"
                textColor={colors.red}
                onPress={() => void submitReview('CHANGE_REQUESTED')}
                loading={reviewSaving}
                disabled={reviewSaving}
                fullWidth={false}
                style={styles.reviewActionButton}
              />
            </View>
            {reviewError ? (
              <AppText variant="caption" color={colors.red} style={styles.reviewError}>
                {reviewError}
              </AppText>
            ) : null}
            <AppText variant="caption" color={colors.muted} style={styles.workflowHint}>
              Verification does not publish a listing. An administrator must approve and publish it separately.
            </AppText>

            {historyLoading ? (
              <ActivityIndicator color={pmsAdminColors.primary} style={styles.historyLoading} />
            ) : historyError ? (
              <AppText variant="caption" color={colors.red}>{historyError}</AppText>
            ) : history.length ? (
              <Card style={styles.historyCard}>
                <AppText variant="label" color={colors.text}>Review history</AppText>
                {history.map((entry, index) => (
                  <View key={String(entry.id ?? index)} style={styles.historyEntry}>
                    <View style={styles.historyDot} />
                    <View style={styles.historyCopy}>
                      <AppText variant="caption" color={colors.text}>{historyText(entry)}</AppText>
                      {entry.note ? <AppText variant="caption" color={colors.muted}>{entry.note}</AppText> : null}
                    </View>
                  </View>
                ))}
              </Card>
            ) : null}
          </ScrollView>
        ) : null}
      </Modal>
    </Screen>
  );
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.summaryCard}>
      <AppText variant="h2" color={pmsAdminColors.primary}>{value}</AppText>
      <AppText variant="caption" color={colors.muted}>{label}</AppText>
    </View>
  );
}

function FilterTab({
  label,
  active,
  onPress,
  compact = false,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  compact?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[
        styles.filterTab,
        compact && styles.compactFilterTab,
        active && styles.filterTabActive,
      ]}
    >
      <AppText
        variant="caption"
        color={active ? '#FFFFFF' : colors.muted}
        style={styles.filterTabLabel}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

function PropertyCard({
  record,
  actionLabel,
  onPress,
  loading = false,
}: {
  record: PropertyReviewRecord;
  actionLabel: string;
  onPress: () => void;
  loading?: boolean;
}) {
  const cover = getCoverImageMedia(recordMedia(record));
  const uri = cover ? mediaUri(cover) : '';
  return (
    <Card style={styles.propertyCard}>
      <View style={styles.propertyTop}>
        {uri ? (
          <PropertyMediaSlide
            uri={uri}
            isVideo={isVideoMedia(cover)}
            aspectRatio={1}
            isActive={false}
            style={styles.coverImage}
          />
        ) : (
          <View style={styles.coverPlaceholder}>
            <Icon name="home" size={23} color={pmsAdminColors.primary} />
          </View>
        )}
        <View style={styles.propertyCopy}>
          <View style={styles.propertyTitleLine}>
            <AppText variant="h3" color={colors.text} numberOfLines={2} style={styles.propertyTitle}>
              {recordTitle(record)}
            </AppText>
            <StatusPill label={recordType(record) ?? 'TYPE UNKNOWN'} />
          </View>
          <AppText variant="caption" color={colors.muted}>
            {recordLocation(record) || 'Location not provided'}
          </AppText>
          <AppText variant="caption" color={colors.muted}>
            Property #{recordId(record) || '—'} · {recordMedia(record).length} media item(s)
          </AppText>
          <AppText variant="caption" color={colors.muted} numberOfLines={1}>
            {String(record.providerName ?? record.ownerName ?? record.agentName ?? 'Provider not specified')}
          </AppText>
        </View>
      </View>
      <View style={styles.propertyStatusRow}>
        <StatusPill label={`Approval: ${statusOf(record)}`} />
        <StatusPill label={isVerified(record) ? 'Verified' : 'Awaiting verification'} />
      </View>
      <Button
        label={actionLabel}
        onPress={onPress}
        loading={loading}
        disabled={loading}
        fullWidth
        style={styles.cardAction}
      />
    </Card>
  );
}

function StatusPill({ label }: { label: string }) {
  const normalized = label.toUpperCase();
  const success = normalized.includes('APPROVED') || normalized.includes('VERIFIED') || normalized.includes('PUBLISHED');
  const danger = normalized.includes('REPLACE') || normalized.includes('REJECTED') || normalized.includes('CHANGE');
  return (
    <View style={[
      styles.statusPill,
      success ? styles.statusSuccess : danger ? styles.statusDanger : styles.statusPending,
    ]}>
      <AppText variant="caption" color={success ? colors.green : danger ? colors.red : colors.amber} style={styles.statusLabel}>
        {label}
      </AppText>
    </View>
  );
}

function InfoLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoLine}>
      <AppText variant="caption" color={colors.muted} style={styles.infoLabel}>{label}</AppText>
      <AppText variant="caption" color={colors.text} style={styles.infoValue}>{value}</AppText>
    </View>
  );
}

function DecisionButton({
  label,
  selected,
  onPress,
  danger = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.decisionButton,
        danger ? styles.decisionDanger : styles.decisionApprove,
        selected && (danger ? styles.decisionDangerSelected : styles.decisionApproveSelected),
      ]}
    >
      <AppText
        variant="caption"
        color={selected ? '#FFFFFF' : danger ? colors.red : colors.green}
        style={styles.decisionLabel}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

function ErrorMessage({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Card style={styles.errorCard}>
      <Icon name="alert" size={20} color={colors.red} />
      <AppText variant="caption" color={colors.red} style={styles.errorText}>{message}</AppText>
      <Button label="Retry" variant="outline" onPress={onRetry} fullWidth={false} />
    </Card>
  );
}

const styles = StyleSheet.create({
  accessCard: { alignItems: 'center', gap: 12, marginTop: 24, padding: 22 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 18 },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: pmsAdminColors.primary,
  },
  heroCopy: { flex: 1, gap: 4 },
  summaryRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  summaryCard: {
    flex: 1,
    padding: 14,
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
  },
  tabRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  filterTab: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#FFFFFF',
  },
  compactFilterTab: { flex: 0, minHeight: 34, paddingHorizontal: 14 },
  filterTabActive: { backgroundColor: pmsAdminColors.primary, borderColor: pmsAdminColors.primary },
  filterTabLabel: { fontWeight: '700' },
  notice: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    padding: 12,
    marginBottom: 12,
    borderRadius: 11,
    backgroundColor: colors.greenBg,
  },
  warningNotice: { backgroundColor: colors.amberBg },
  noticeText: { flex: 1 },
  loading: { alignItems: 'center', gap: 10, paddingVertical: 28 },
  propertyCard: { gap: 13, marginBottom: 12, padding: 14 },
  propertyTop: { flexDirection: 'row', gap: 12 },
  coverImage: { width: 86, height: 86, borderRadius: 12, overflow: 'hidden' },
  coverPlaceholder: {
    width: 86,
    height: 86,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.blueBg,
  },
  propertyCopy: { flex: 1, gap: 5, justifyContent: 'center' },
  propertyTitleLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  propertyTitle: { flex: 1 },
  propertyStatusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statusPill: { alignSelf: 'flex-start', borderRadius: 20, paddingHorizontal: 9, paddingVertical: 5 },
  statusSuccess: { backgroundColor: colors.greenBg },
  statusPending: { backgroundColor: colors.amberBg },
  statusDanger: { backgroundColor: colors.redBg },
  statusLabel: { fontWeight: '700', fontSize: 10 },
  cardAction: { minHeight: 42 },
  errorCard: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 14 },
  errorText: { flex: 1 },
  modal: { flex: 1, backgroundColor: colors.background },
  modalContent: { padding: 18, paddingTop: 24, paddingBottom: 36 },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 16 },
  modalTitleWrap: { flex: 1, gap: 4 },
  closeButton: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  detailCard: { gap: 10, padding: 14, marginBottom: 18 },
  infoLine: { flexDirection: 'row', gap: 10 },
  infoLabel: { width: 76 },
  infoValue: { flex: 1 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 },
  mediaCard: { padding: 10, marginBottom: 10 },
  mediaPreview: { width: '100%', borderRadius: 10, overflow: 'hidden', backgroundColor: '#101828' },
  missingMedia: { height: 130, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#EEF2F7', borderRadius: 10 },
  mediaInfo: { gap: 10, paddingTop: 10 },
  mediaHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mediaName: { flex: 1 },
  decisionRow: { flexDirection: 'row', gap: 8 },
  decisionButton: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, borderRadius: 9, borderWidth: 1 },
  decisionApprove: { borderColor: '#B8E5CA', backgroundColor: colors.greenBg },
  decisionApproveSelected: { borderColor: colors.green, backgroundColor: colors.green },
  decisionDanger: { borderColor: '#F3C1C1', backgroundColor: colors.redBg },
  decisionDangerSelected: { borderColor: colors.red, backgroundColor: colors.red },
  decisionLabel: { fontWeight: '700', textAlign: 'center' },
  input: { minHeight: 42, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: '#FFFFFF', color: colors.text, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  historyLink: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' },
  noMediaCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, marginBottom: 16 },
  overallNote: { minHeight: 84, textAlignVertical: 'top', marginBottom: 12 },
  reviewActions: { flexDirection: 'row', gap: 8 },
  reviewActionButton: { flex: 1 },
  reviewError: { marginTop: 10 },
  workflowHint: { marginTop: 10, marginBottom: 14 },
  historyCard: { gap: 10, padding: 14, marginTop: 10 },
  historyEntry: { flexDirection: 'row', gap: 9, paddingTop: 9, borderTopWidth: 1, borderTopColor: colors.border },
  historyDot: { width: 8, height: 8, borderRadius: 4, marginTop: 4, backgroundColor: pmsAdminColors.primary },
  historyCopy: { flex: 1, gap: 3 },
  historyLoading: { marginVertical: 14 },
});
