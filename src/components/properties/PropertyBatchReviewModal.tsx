import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AppText,
  Button,
  Icon,
  TextField,
} from '../index';
import { PropertyMediaSlide } from '../PropertyMediaSlide';
import {
  approveAndPublishUnifiedProperty,
  listUnifiedPropertyMedia,
  rejectUnifiedProperty,
  resolveUnifiedListingType,
  submitUnifiedBatchReview,
  verifyUnifiedProperty,
  type UnifiedMediaItem,
  type UnifiedPropertyRecord,
} from '../../api/unifiedProperties';
import { toApiError } from '../../api/errors';
import type { MediaReviewAction, PropertyMediaReviewInput } from '../../api/propertyReview';
import { colors, radius, spacing } from '../../theme';
import { pmsAdminColors } from '../../theme/pmsAdminColors';
import type { Id } from '../../types/api';
import type { UserRole } from '../../types/auth';
import { isVideoMedia, resolveMediaUrl } from '../../utils/media';

interface Props {
  visible: boolean;
  property: UnifiedPropertyRecord | null;
  role?: UserRole | null;
  initialMode?: 'VERIFY' | 'REQUEST_CHANGES' | 'REJECT';
  onClose: () => void;
  onCompleted: () => void;
}

export function PropertyBatchReviewModal({
  visible,
  property,
  role,
  initialMode = 'VERIFY',
  onClose,
  onCompleted,
}: Props) {
  const insets = useSafeAreaInsets();
  const [mediaItems, setMediaItems] = useState<UnifiedMediaItem[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [decisions, setDecisions] = useState<
    Record<string, { action: MediaReviewAction; note: string }>
  >({});
  const [overallChecklist, setOverallChecklist] = useState({
    detailsAccurate: true,
    pricingClear: true,
    mediaVerified: true,
  });
  const [overallNote, setOverallNote] = useState('');
  const [reviewMode, setReviewMode] = useState<
    'VERIFY_AND_PUBLISH' | 'JUST_VERIFY' | 'REQUEST_CHANGES' | 'REJECT'
  >('VERIFY_AND_PUBLISH');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const propertyId = (property?.id ?? property?.propertyId) as Id | undefined;

  useEffect(() => {
    if (!visible || propertyId === undefined) return;
    setError(null);
    setOverallNote('');
    setReviewMode(
      initialMode === 'REQUEST_CHANGES'
        ? 'REQUEST_CHANGES'
        : initialMode === 'REJECT'
        ? 'REJECT'
        : 'VERIFY_AND_PUBLISH',
    );
    setOverallChecklist({
      detailsAccurate: false,
      pricingClear: false,
      mediaVerified: false,
    });

    const embedded = Array.isArray(property?.media)
      ? (property.media as UnifiedMediaItem[])
      : Array.isArray(property?.propertyMedia)
      ? (property.propertyMedia as UnifiedMediaItem[])
      : null;

    if (embedded && embedded.length > 0) {
      setMediaItems(embedded);
      const map: Record<string, { action: MediaReviewAction; note: string }> = {};
      for (const m of embedded) {
        const mid = String(m.id ?? m.mediaId ?? '');
        if (mid) map[mid] = { action: 'APPROVED', note: '' };
      }
      setDecisions(map);
      return;
    }

    setLoadingMedia(true);
    listUnifiedPropertyMedia(propertyId, role)
      .then(items => {
        setMediaItems(items);
        const map: Record<string, { action: MediaReviewAction; note: string }> = {};
        for (const m of items) {
          const mid = String(m.id ?? m.mediaId ?? '');
          if (mid) map[mid] = { action: 'APPROVED', note: '' };
        }
        setDecisions(map);
      })
      .catch(() => {
        setMediaItems([]);
      })
      .finally(() => setLoadingMedia(false));
  }, [visible, propertyId, property, role, initialMode]);

  const setMediaDecision = (
    mediaId: string,
    action: MediaReviewAction,
  ) => {
    setDecisions(prev => ({
      ...prev,
      [mediaId]: { action, note: prev[mediaId]?.note ?? '' },
    }));
  };

  const setMediaNote = (mediaId: string, note: string) => {
    setDecisions(prev => ({
      ...prev,
      [mediaId]: { action: prev[mediaId]?.action ?? 'APPROVED', note },
    }));
  };

  const buildMediaReviewInputs = (): PropertyMediaReviewInput[] => {
    const out: PropertyMediaReviewInput[] = [];
    for (const m of mediaItems) {
      const rawId = m.id ?? m.mediaId;
      if (rawId === undefined || rawId === null) continue;
      const d = decisions[String(rawId)];
      out.push({
        mediaId: rawId as Id,
        action: d?.action ?? 'APPROVED',
        note: d?.note?.trim() || undefined,
      });
    }
    return out;
  };

  const handleAction = async (
    target: 'JUST_VERIFY' | 'VERIFY_AND_PUBLISH' | 'REQUEST_CHANGES' | 'REJECT',
  ) => {
    if (!property || propertyId === undefined) return;
    setError(null);
    const listingType = resolveUnifiedListingType(property);
    const mediaReviews = buildMediaReviewInputs();
    const hasReplaceRequest = mediaReviews.some(r => r.action === 'REPLACE_REQUESTED');

    if (target === 'JUST_VERIFY' || target === 'VERIFY_AND_PUBLISH') {
      if (
        !overallChecklist.detailsAccurate ||
        !overallChecklist.pricingClear ||
        !overallChecklist.mediaVerified
      ) {
        setError('Confirm all overall verification checklist items before verifying.');
        return;
      }
      if (hasReplaceRequest) {
        setError('Cannot verify when one or more media items are marked Replace Requested. Use Request Changes instead.');
        return;
      }
    }

    if (target === 'REQUEST_CHANGES' && !overallNote.trim() && !hasReplaceRequest) {
      setError('Enter an overall change note or mark at least one media item for replacement.');
      return;
    }

    if (target === 'REJECT' && !overallNote.trim()) {
      setError('Enter a rejection reason.');
      return;
    }

    const execute = async () => {
      setSubmitting(true);
      try {
        if (target === 'JUST_VERIFY') {
          await submitUnifiedBatchReview(listingType, propertyId, {
            action: 'VERIFIED',
            note: overallNote.trim() || undefined,
            mediaReviews,
          });
          await verifyUnifiedProperty(propertyId, listingType, true);
        } else if (target === 'VERIFY_AND_PUBLISH') {
          await submitUnifiedBatchReview(listingType, propertyId, {
            action: 'VERIFIED',
            note: overallNote.trim() || undefined,
            mediaReviews,
          });
          await approveAndPublishUnifiedProperty(propertyId);
        } else if (target === 'REQUEST_CHANGES') {
          await submitUnifiedBatchReview(listingType, propertyId, {
            action: 'CHANGE_REQUESTED',
            note: overallNote.trim() || undefined,
            mediaReviews,
          });
        } else {
          await rejectUnifiedProperty(propertyId, listingType, overallNote.trim());
        }
        onCompleted();
      } catch (e) {
        setError(toApiError(e).message);
      } finally {
        setSubmitting(false);
      }
    };

    if (target === 'REJECT') {
      Alert.alert(
        'Confirm Rejection',
        `Reject property #${String(propertyId)}? It will be unpublished.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Reject',
            style: 'destructive',
            onPress: () => void execute(),
          },
        ],
      );
      return;
    }

    await execute();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent={false}
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.root, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <AppText variant="h2" color={colors.ink}>
              Property Verification & Review
            </AppText>
            <AppText variant="caption" color={colors.muted}>
              Property #{String(propertyId ?? '—')} · {resolveUnifiedListingType(property ?? {})}
            </AppText>
          </View>
          <Pressable onPress={onClose} style={styles.closeBtn}>
            <Icon name="x" size={20} color={colors.ink} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom + 24, 32) },
          ]}>
          {error ? (
            <View style={styles.errorBanner}>
              <Icon name="alert" size={16} color={colors.error} />
              <AppText variant="caption" color={colors.error} style={{ flex: 1 }}>
                {error}
              </AppText>
            </View>
          ) : null}

          <View style={styles.card}>
            <AppText variant="h3" color={colors.ink}>
              Review Action Mode
            </AppText>
            <View style={styles.rowGap}>
              {(
                [
                  ['VERIFY_AND_PUBLISH', 'Verify & Publish'],
                  ['JUST_VERIFY', 'Just Verify'],
                  ['REQUEST_CHANGES', 'Request Changes'],
                  ['REJECT', 'Reject'],
                ] as const
              ).map(([modeKey, label]) => {
                const active = reviewMode === modeKey;
                return (
                  <Pressable
                    key={modeKey}
                    onPress={() => setReviewMode(modeKey)}
                    style={[
                      styles.modePill,
                      active && styles.modePillActive,
                    ]}>
                    <AppText
                      variant="caption"
                      color={active ? colors.white : colors.ink}
                      style={{ fontWeight: '700' }}>
                      {label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.card}>
            <AppText variant="h3" color={colors.ink}>
              1. Per-Media Review
            </AppText>
            {loadingMedia ? (
              <AppText variant="caption" color={colors.muted}>
                Loading media…
              </AppText>
            ) : mediaItems.length === 0 ? (
              <AppText variant="caption" color={colors.muted}>
                No media attached to this property.
              </AppText>
            ) : (
              mediaItems.map((m, index) => {
                const mid = String(m.id ?? m.mediaId ?? index);
                const decision = decisions[mid]?.action ?? 'APPROVED';
                const mediaUrl = resolveMediaUrl(
                  m.fileUrl ?? m.mediaUrl ?? m.url ?? m.path,
                );
                return (
                  <View key={mid} style={styles.mediaItemBox}>
                    {mediaUrl ? (
                      <PropertyMediaSlide
                        uri={mediaUrl}
                        isVideo={isVideoMedia(m)}
                        aspectRatio={16 / 9}
                      />
                    ) : null}
                    <AppText variant="caption" color={colors.muted}>
                      {m.fileName || `Media #${mid}`} ({String(m.mediaType ?? 'IMAGE')})
                    </AppText>
                    <View style={styles.rowGap}>
                      <Pressable
                        onPress={() => setMediaDecision(mid, 'APPROVED')}
                        style={[
                          styles.decisionBtn,
                          decision === 'APPROVED' && styles.approveActive,
                        ]}>
                        <AppText
                          variant="caption"
                          color={decision === 'APPROVED' ? colors.white : '#940106'}
                          style={{ fontWeight: '700' }}>
                          Approve
                        </AppText>
                      </Pressable>
                      <Pressable
                        onPress={() => setMediaDecision(mid, 'REPLACE_REQUESTED')}
                        style={[
                          styles.decisionBtn,
                          decision === 'REPLACE_REQUESTED' && styles.replaceActive,
                        ]}>
                        <AppText
                          variant="caption"
                          color={
                            decision === 'REPLACE_REQUESTED' ? colors.white : '#B45309'
                          }
                          style={{ fontWeight: '700' }}>
                          Request Replace
                        </AppText>
                      </Pressable>
                    </View>
                    {decision === 'REPLACE_REQUESTED' ? (
                      <TextField
                        label="Replacement Note"
                        value={decisions[mid]?.note ?? ''}
                        onChangeText={t => setMediaNote(mid, t)}
                        placeholder="Why this photo/video needs replacement"
                      />
                    ) : null}
                  </View>
                );
              })
            )}
          </View>

          <View style={styles.card}>
            <AppText variant="h3" color={colors.ink}>
              2. Overall Verification Checklist
            </AppText>
            {(
              [
                ['detailsAccurate', 'Property & address details verified'],
                ['pricingClear', 'Rent / deposit & occupancy terms confirmed'],
                ['mediaVerified', 'All approved media meets quality standard'],
              ] as const
            ).map(([key, label]) => {
              const checked = overallChecklist[key];
              return (
                <Pressable
                  key={key}
                  onPress={() =>
                    setOverallChecklist(prev => ({ ...prev, [key]: !prev[key] }))
                  }
                  style={styles.checkRow}>
                  <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                    {checked ? <Icon name="check" size={14} color={colors.white} /> : null}
                  </View>
                  <AppText variant="body" color={colors.ink} style={{ flex: 1 }}>
                    {label}
                  </AppText>
                </Pressable>
              );
            })}

            <TextField
              label="Overall Review / Change / Rejection Note"
              multiline
              value={overallNote}
              onChangeText={setOverallNote}
              placeholder="Add verification notes, required changes, or rejection reason"
            />
          </View>

          <View style={styles.actionsCol}>
            <Button
              label={
                submitting
                  ? 'Submitting…'
                  : reviewMode === 'VERIFY_AND_PUBLISH'
                  ? 'Confirm Verify & Publish'
                  : reviewMode === 'JUST_VERIFY'
                  ? 'Confirm Just Verify'
                  : reviewMode === 'REQUEST_CHANGES'
                  ? 'Send Change Request'
                  : 'Confirm Reject Property'
              }
              disabled={submitting}
              loading={submitting}
              onPress={() => void handleAction(reviewMode)}
              style={{
                backgroundColor:
                  reviewMode === 'REJECT'
                    ? '#DC2626'
                    : reviewMode === 'REQUEST_CHANGES'
                    ? '#D97706'
                    : '#940106',
              }}
            />
          </View>
        </ScrollView>
      </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.pageBg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  closeBtn: { padding: 8 },
  content: { padding: spacing.lg, gap: spacing.md },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  mediaItemBox: {
    padding: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.pageBg,
    gap: 8,
  },
  rowGap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  decisionBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    backgroundColor: colors.white,
  },
  approveActive: { backgroundColor: '#940106', borderColor: '#940106' },
  replaceActive: { backgroundColor: '#D97706', borderColor: '#D97706' },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  checkboxChecked: {
    backgroundColor: pmsAdminColors.primary,
    borderColor: pmsAdminColors.primary,
  },
  actionsCol: { gap: 10 },
  modePill: {
    flexGrow: 1,
    minWidth: '46%',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.pageBg,
    alignItems: 'center',
  },
  modePillActive: {
    backgroundColor: pmsAdminColors.primary,
    borderColor: pmsAdminColors.primary,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: radius.sm,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
});
