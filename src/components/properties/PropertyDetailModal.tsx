import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { errorCodes, isErrorWithCode, pick, types } from '@react-native-documents/picker';
import { launchImageLibrary } from 'react-native-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AppText,
  Button,
  CalendarDatePickerModal,
  Icon,
  TextField,
} from '../index';
import { PropertyMediaSlide } from '../PropertyMediaSlide';
import {
  deleteUnifiedPropertyAgreement,
  deleteUnifiedPropertyMedia,
  getPropertyLegalVerification,
  getUnifiedPropertyCustomerHistory,
  getUnifiedPropertyDetail,
  getUnifiedPropertyReviewHistory,
  initializePropertyLegalVerification,
  listUnifiedPropertyAgreements,
  listUnifiedPropertyMedia,
  resolveUnifiedListingType,
  submitPropertyLegalFoDecision,
  submitPropertyLegalVerification,
  updatePropertyLegalChecklist,
  updateUnifiedPropertyMedia,
  uploadUnifiedPropertyAgreement,
  uploadUnifiedPropertyMedia,
  type LegalVerificationRecord,
  type UnifiedAgreementItem,
  type UnifiedMediaItem,
  type UnifiedPropertyRecord,
} from '../../api/unifiedProperties';
import { getPmsInterestedCustomers } from '../../api/pmsAdmin';
import { toApiError } from '../../api/errors';
import { downloadAuthenticatedFile } from '../../api/fileDownload';
import type { PropertyReviewHistoryEntry } from '../../api/propertyReview';
import { colors, radius, spacing } from '../../theme';
import { pmsAdminColors } from '../../theme/pmsAdminColors';
import type { Id } from '../../types/api';
import type { UserRole } from '../../types/auth';
import { formatCurrency } from '../../utils/format';
import { mapsUrl, telUrl } from '../../utils/links';
import { isVideoMedia, resolveMediaUrl } from '../../utils/media';
import {
  MEDIA_RULES,
  validateAgreementUploadCandidate,
  validateMediaUploadCandidate,
} from '../../utils/unifiedPropertyOptions';

type DetailTab = 'OVERVIEW' | 'MEDIA' | 'AGREEMENTS' | 'LEGAL';
type CustomerHistorySubTab = 'TIMELINE' | 'INTERESTED';

const DEFAULT_LEGAL_CHECKLIST_LABELS: Record<string, string> = {
  ownershipTitleVerified: 'Ownership / Title Deed Verified',
  encumbranceChecked: 'Encumbrance & Property Tax Checked',
  ownerKycMatched: 'Owner Identity / KYC Matched',
  agreementNocVerified: 'Owner Agreement & NOC Validated',
  boundaryAccessClear: 'Property Access & Boundaries Clear',
};

const ACTIVITY_TYPES = ['ALL', 'VIEW', 'VISIT', 'ENQUIRY', 'SEARCH'] as const;

interface Props {
  visible: boolean;
  property: UnifiedPropertyRecord | null;
  role?: UserRole | null;
  initialTab?: 'OVERVIEW' | 'MEDIA' | 'AGREEMENTS' | 'HISTORY' | 'LEGAL';
  onClose: () => void;
  onEdit?: (record: UnifiedPropertyRecord) => void;
  onOpenReview?: (
    record: UnifiedPropertyRecord,
    mode: 'VERIFY' | 'REQUEST_CHANGES' | 'REJECT',
  ) => void;
  onRefreshList: () => void;
}

function formatDateTime(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatDateOnly(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value.slice(0, 10);
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function PropertyDetailModal({
  visible,
  property,
  role,
  initialTab = 'OVERVIEW',
  onClose,
  onRefreshList,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const isCompact = screenWidth < 380;
  const specCellWidth =
    screenWidth < 380 ? '100%' : screenWidth >= 700 ? '31.5%' : '48%';
  const mediaSlideWidth = Math.min(Math.max(screenWidth - 72, 220), 380);
  const resolvedInitialTab: DetailTab =
    initialTab === 'HISTORY' ? 'OVERVIEW' : initialTab;
  const [tab, setTab] = useState<DetailTab>(resolvedInitialTab);
  const [detail, setDetail] = useState<UnifiedPropertyRecord | null>(property);
  const [media, setMedia] = useState<UnifiedMediaItem[]>([]);
  const [agreements, setAgreements] = useState<UnifiedAgreementItem[]>([]);
  const [reviewHistory, setReviewHistory] = useState<PropertyReviewHistoryEntry[]>([]);
  const [customerTimeline, setCustomerTimeline] = useState<Record<string, unknown>[]>([]);
  const [interestedCustomers, setInterestedCustomers] = useState<Record<string, unknown>[]>([]);
  const [customerSubTab, setCustomerSubTab] =
    useState<CustomerHistorySubTab>('TIMELINE');

  // Customer history filters matching screenshot
  const [activityFilter, setActivityFilter] = useState<string>('ALL');
  const [customerIdFilter, setCustomerIdFilter] = useState('');
  const [fromDateFilter, setFromDateFilter] = useState('');
  const [toDateFilter, setToDateFilter] = useState('');
  const [datePickerTarget, setDatePickerTarget] = useState<'from' | 'to' | null>(null);

  const [legalRecord, setLegalRecord] = useState<LegalVerificationRecord | null>(null);
  const [legalChecklist, setLegalChecklist] = useState<Record<string, boolean>>({});
  const [legalNotes, setLegalNotes] = useState('');
  const [foDecisionNote, setFoDecisionNote] = useState('');
  const [agreementTitle, setAgreementTitle] = useState('');
  const [lightboxItem, setLightboxItem] = useState<UnifiedMediaItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingTab, setLoadingTab] = useState(false);

  const propertyId = (detail?.id ?? detail?.propertyId ?? property?.id ?? property?.propertyId) as
    | Id
    | undefined;

  const isAdmin = role === 'ADMIN';
  const isFo = role === 'COMPANY_FIELD_OFFICER';
  const isAgent = role === 'COMPANY_REAL_ESTATE_AGENT';
  const isCompliance = role === 'COMPANY_COMPLIANCE_OFFICER';
  const canWriteProperty = isAdmin || isFo || isAgent;

  const listingType = resolveUnifiedListingType(detail ?? property ?? {});
  const approvalStatus = String(
    detail?.approvalStatus ?? detail?.status ?? 'PENDING',
  ).toUpperCase();
  const isVerified = detail?.verified === true;
  const occupancyStatus = String(detail?.occupancyStatus ?? 'AVAILABLE').toUpperCase();
  const isSubmittedForVerification =
    approvalStatus === 'SUBMITTED_FOR_VERIFICATION' ||
    detail?.submittedForVerification === true;
  const isAgentLocked =
    isAgent &&
    approvalStatus !== 'DRAFT' &&
    approvalStatus !== 'CHANGES_REQUESTED' &&
    (isSubmittedForVerification || approvalStatus === 'APPROVED');
  const canModifyRecord =
    canWriteProperty && !isAgentLocked;

  const loadCustomerHistory = useCallback(async () => {
    if (propertyId === undefined) return;
    try {
      const [timeline, interested] = await Promise.all([
        getUnifiedPropertyCustomerHistory(propertyId, {
          activityType: activityFilter,
          customerId: customerIdFilter,
          fromDate: fromDateFilter,
          toDate: toDateFilter,
        }).catch(() => []),
        getPmsInterestedCustomers(propertyId)
          .then(res => res.records)
          .catch(() => []),
      ]);
      setCustomerTimeline(timeline);
      setInterestedCustomers(interested);
    } catch {
      // ignore non-fatal
    }
  }, [propertyId, activityFilter, customerIdFilter, fromDateFilter, toDateFilter]);

  const loadAllForProperty = useCallback(async () => {
    if (propertyId === undefined) return;
    setLoadingTab(true);
    try {
      const [fullDetail, mediaList, agreementList] = await Promise.all([
        getUnifiedPropertyDetail(propertyId, role).catch(() => property ?? {}),
        listUnifiedPropertyMedia(propertyId, role).catch(() => []),
        listUnifiedPropertyAgreements(propertyId).catch(() => []),
      ]);
      setDetail(fullDetail);
      setMedia(mediaList);
      setAgreements(agreementList);
      const lType = resolveUnifiedListingType(fullDetail);
      const [rev] = await Promise.all([
        getUnifiedPropertyReviewHistory(lType, propertyId, role).catch(() => []),
      ]);
      setReviewHistory(rev);
    } finally {
      setLoadingTab(false);
    }
  }, [propertyId, role, property]);

  const loadLegal = useCallback(async () => {
    if (propertyId === undefined) return;
    setLoadingTab(true);
    try {
      const rec = await getPropertyLegalVerification(propertyId);
      setLegalRecord(rec);
      const baseChecklist: Record<string, boolean> = {};
      for (const k of Object.keys(DEFAULT_LEGAL_CHECKLIST_LABELS)) {
        baseChecklist[k] = false;
      }
      if (rec?.checklist && typeof rec.checklist === 'object') {
        for (const [k, v] of Object.entries(rec.checklist)) {
          baseChecklist[k] = Boolean(v);
        }
      }
      setLegalChecklist(baseChecklist);
      setLegalNotes(String(rec?.notes ?? rec?.remarks ?? ''));
      setFoDecisionNote(String(rec?.foNotes ?? ''));
    } catch (e) {
      Alert.alert('Legal verification', toApiError(e).message);
    } finally {
      setLoadingTab(false);
    }
  }, [propertyId]);

  useEffect(() => {
    if (!visible) return;
    setTab(initialTab === 'HISTORY' ? 'OVERVIEW' : initialTab);
    setDetail(property);
    void loadAllForProperty();
    void loadCustomerHistory();
  }, [visible, initialTab, property, loadAllForProperty, loadCustomerHistory]);

  useEffect(() => {
    if (!visible) return;
    if (tab === 'LEGAL') void loadLegal();
  }, [visible, tab, loadLegal]);

  const parsedAmenities = useMemo(() => {
    const raw = detail?.amenities;
    if (!raw) return [] as string[];
    if (Array.isArray(raw)) return raw.map(String).map(s => s.trim()).filter(Boolean);
    return String(raw)
      .split(/[,;\n]+/)
      .map(s => s.trim())
      .filter(Boolean);
  }, [detail?.amenities]);

  const filteredTimeline = useMemo(() => {
    return customerTimeline.filter(row => {
      if (activityFilter !== 'ALL') {
        const typeVal = String(
          row.activityType ?? row.eventType ?? row.type ?? '',
        ).toUpperCase();
        if (typeVal && !typeVal.includes(activityFilter)) return false;
      }
      if (customerIdFilter.trim()) {
        const cid = String(row.customerId ?? row.userId ?? row.id ?? '');
        if (!cid.includes(customerIdFilter.trim())) return false;
      }
      return true;
    });
  }, [customerTimeline, activityFilter, customerIdFilter]);

  const runAction = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await loadAllForProperty();
      onRefreshList();
      Alert.alert('Success', `${label} completed.`);
    } catch (e) {
      Alert.alert(`${label} failed`, toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddMedia = async (
    mediaType: 'IMAGE' | 'VIDEO',
    replaceMediaId?: Id,
  ) => {
    if (propertyId === undefined) return;
    const imgCount = media.filter(
      m => String(m.mediaType ?? 'IMAGE').toUpperCase() === 'IMAGE',
    ).length;
    const vidCount = media.filter(
      m => String(m.mediaType ?? '').toUpperCase() === 'VIDEO',
    ).length;

    try {
      const res = await launchImageLibrary({
        mediaType: mediaType === 'IMAGE' ? 'photo' : 'video',
        selectionLimit: 1,
      });
      if (res.didCancel || !res.assets?.[0]?.uri) return;
      const asset = res.assets[0];
      if (
        mediaType === 'VIDEO' &&
        asset.duration &&
        asset.duration > MEDIA_RULES.MAX_VIDEO_DURATION_SEC
      ) {
        Alert.alert('Video too long', 'Videos must be 10 minutes or shorter.');
        return;
      }
      const candidate = {
        uri: asset.uri!,
        name:
          asset.fileName ??
          `${mediaType.toLowerCase()}_${Date.now()}.${mediaType === 'IMAGE' ? 'jpg' : 'mp4'}`,
        type: asset.type ?? (mediaType === 'IMAGE' ? 'image/jpeg' : 'video/mp4'),
        size: asset.fileSize,
      };
      const err = validateMediaUploadCandidate(
        candidate,
        mediaType,
        replaceMediaId ? Math.max(0, imgCount - 1) : imgCount,
        replaceMediaId ? Math.max(0, vidCount - 1) : vidCount,
      );
      if (err) {
        Alert.alert('Validation error', err);
        return;
      }

      setBusy(true);
      await uploadUnifiedPropertyMedia(
        propertyId,
        {
          file: candidate,
          mediaType,
          displayOrder: media.length + 1,
          isPrimary: media.length === 0 && mediaType === 'IMAGE',
        },
        role,
      );
      if (replaceMediaId !== undefined) {
        await deleteUnifiedPropertyMedia(propertyId, replaceMediaId, role).catch(
          () => {},
        );
      }
      await loadAllForProperty();
      onRefreshList();
    } catch (e) {
      Alert.alert('Media upload failed', toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const handleUploadAgreement = async () => {
    if (propertyId === undefined) return;
    if (!agreementTitle.trim()) {
      Alert.alert('Agreement title required', 'Enter a title before selecting the file.');
      return;
    }
    try {
      const picked = await pick({
        type: [types.pdf, types.doc, types.docx],
        allowMultiSelection: false,
      });
      const file = picked[0];
      if (!file) return;
      const candidate = {
        uri: file.uri,
        name: file.name ?? 'agreement.pdf',
        type: file.type ?? 'application/pdf',
        size: file.size ?? undefined,
      };
      const err = validateAgreementUploadCandidate(agreementTitle, candidate);
      if (err) {
        Alert.alert('Agreement validation', err);
        return;
      }
      setBusy(true);
      await uploadUnifiedPropertyAgreement(
        propertyId,
        { title: agreementTitle.trim(), file: candidate },
        role,
      );
      setAgreementTitle('');
      await loadAllForProperty();
    } catch (e) {
      if (isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED) return;
      Alert.alert('Upload failed', toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const copyText = (label: string, val: string) => {
    if (!val || val === '—') return;
    Clipboard.setString(val);
    Alert.alert('Copied', `${label} copied to clipboard.`);
  };

  const openAgreementDocument = async (agr: UnifiedAgreementItem, idx: number) => {
    const rawUrl = String(agr.fileUrl ?? agr.url ?? '').trim();
    const resolved = resolveMediaUrl(rawUrl);
    if (!resolved) {
      Alert.alert('Unavailable', 'No file URL is attached to this agreement.');
      return;
    }
    try {
      if (rawUrl.startsWith('/api/')) {
        const apiPath = rawUrl.replace(/^\/api/, '');
        const fileName = String(agr.fileName ?? agr.title ?? `agreement-${idx + 1}.pdf`);
        const saved = await downloadAuthenticatedFile(apiPath, fileName);
        Alert.alert('Saved', `Agreement saved as ${saved}.`);
        return;
      }
      await Linking.openURL(resolved);
    } catch (e) {
      try {
        await Linking.openURL(resolved);
      } catch {
        Alert.alert('Unable to open agreement', toApiError(e).message);
      }
    }
  };

  const openMap = () => {
    const rawMapUrl = typeof detail?.mapUrl === 'string' ? detail.mapUrl.trim() : '';
    if (rawMapUrl) {
      void Linking.openURL(rawMapUrl);
      return;
    }
    if (detail?.latitude !== undefined && detail?.longitude !== undefined) {
      void Linking.openURL(
        `https://maps.google.com/?q=${detail.latitude},${detail.longitude}`,
      );
      return;
    }
    const addr = [detail?.fullAddress, detail?.area, detail?.city, detail?.state, detail?.pincode]
      .filter(Boolean)
      .join(', ');
    if (addr) void Linking.openURL(mapsUrl(addr));
  };

  const provider =
    detail?.provider && typeof detail.provider === 'object'
      ? (detail.provider as Record<string, unknown>)
      : {};
  const providerName = String(provider.name ?? detail?.providerName ?? '—');
  const providerPhone = String(provider.phone ?? detail?.providerPhone ?? '');
  const providerAltPhone = String(
    provider.alternateMobile ?? detail?.alternateMobile ?? '',
  );
  const providerEmail = String(provider.email ?? detail?.providerEmail ?? '—');
  const providerAddress = String(
    provider.location ?? detail?.providerLocation ?? '—',
  );
  const assignedAgent = String(
    detail?.assignedAgentEmail ??
      detail?.createdByEmail ??
      detail?.agentEmail ??
      '',
  );

  // Build audit timeline steps (including Created fallback if reviewHistory is empty)
  const auditSteps = useMemo(() => {
    if (reviewHistory.length > 0) return reviewHistory;
    const fallback: PropertyReviewHistoryEntry[] = [];
    if (detail?.createdAt) {
      fallback.push({
        id: 'created',
        actionType: 'Created',
        note: 'Property listing created.',
        actionBy: assignedAgent || providerEmail,
        actionByRole: isAgent ? 'Agent' : 'Admin',
        createdAt: String(detail.createdAt),
      });
    }
    if (isSubmittedForVerification) {
      fallback.push({
        id: 'submitted',
        actionType: 'Submitted for Verification',
        note: 'Submitted for Field Officer verification.',
        actionBy: assignedAgent || providerEmail,
        actionByRole: isAgent ? 'Agent' : 'Admin',
        createdAt: String(detail?.submittedAt ?? detail?.updatedAt ?? detail?.createdAt ?? ''),
      });
    }
    return fallback;
  }, [
    reviewHistory,
    detail?.createdAt,
    detail?.submittedAt,
    detail?.updatedAt,
    assignedAgent,
    providerEmail,
    isAgent,
    isSubmittedForVerification,
  ]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent={false}
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.root, { paddingTop: Math.max(insets.top, 10) }]}>
        {/* Top Breadcrumb & Action Bar matching screenshot */}
        <View style={styles.topBar}>
          <Pressable
            onPress={() => {
              if (tab !== 'OVERVIEW' && resolvedInitialTab === 'OVERVIEW') {
                setTab('OVERVIEW');
              } else {
                onClose();
              }
            }}
            style={styles.backBtn}>
            <Icon name="arrowLeft" size={16} color={colors.ink} />
            <AppText variant="caption" color={colors.ink} style={{ fontWeight: '700' }}>
              {tab !== 'OVERVIEW' && resolvedInitialTab === 'OVERVIEW'
                ? 'Back to Details'
                : isCompact
                ? 'Back'
                : 'Back to Listings'}
            </AppText>
          </Pressable>
          <View style={styles.topRightActions}>
            <Pressable
              onPress={() => {
                void loadAllForProperty();
                void loadCustomerHistory();
              }}
              style={styles.topActionOutline}>
              <Icon name="refresh" size={13} color={colors.ink} />
              <AppText variant="caption" color={colors.ink} style={{ fontWeight: '700' }}>
                Refresh
              </AppText>
            </Pressable>
            {tab !== 'MEDIA' ? (
              <Pressable
                onPress={() => setTab('MEDIA')}
                style={styles.topActionPrimary}>
                <Icon name="image" size={13} color={colors.white} />
                <AppText variant="caption" color={colors.white} style={{ fontWeight: '700' }}>
                  {isCompact ? `Media (${media.length})` : `Manage Media (${media.length})`}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom + 24, 36) },
          ]}>
          {tab === 'OVERVIEW' && (
            <>
              {/* 1. Hero Header Card matching screenshot */}
              <View style={styles.card}>
                <View style={styles.rowWrap}>
                  <View style={styles.listingKindPill}>
                    <AppText variant="caption" color={pmsAdminColors.primary} style={styles.pillBoldText}>
                      {listingType} PROPERTY
                    </AppText>
                  </View>
                  <View style={styles.idPill}>
                    <AppText variant="caption" color={colors.muted} style={styles.pillBoldText}>
                      ID #{String(propertyId ?? '—')}
                    </AppText>
                  </View>
                </View>

                <AppText variant="h1" color={colors.ink} style={styles.heroTitle}>
                  {String(detail?.propertyType ?? detail?.title ?? 'Property Listing')}
                </AppText>
                <View style={styles.locationSubtitleRow}>
                  <Icon name="mapPin" size={14} color={colors.muted} />
                  <AppText variant="caption" color={colors.muted} style={{ flex: 1 }}>
                    {[detail?.area, detail?.city, detail?.state, detail?.pincode]
                      .filter(Boolean)
                      .join(', ') || 'Location unavailable'}
                  </AppText>
                </View>

                {/* Status Badges */}
                <View style={styles.statusGrid}>
                  <View
                    style={
                      approvalStatus === 'REJECTED'
                        ? styles.statusChipRed
                        : approvalStatus === 'APPROVED'
                        ? styles.statusChipGreen
                        : styles.statusChipAmber
                    }>
                    <AppText
                      variant="caption"
                      color={
                        approvalStatus === 'REJECTED'
                          ? '#991B1B'
                          : approvalStatus === 'APPROVED'
                          ? '#940106'
                          : '#B45309'
                      }
                      style={styles.statusChipText}>
                      APPROVAL: {approvalStatus}
                    </AppText>
                  </View>
                  <View style={isVerified ? styles.statusChipGreen : styles.statusChipGray}>
                    <AppText
                      variant="caption"
                      color={isVerified ? '#940106' : colors.body}
                      style={styles.statusChipText}>
                      AUDIT: {isVerified ? 'Verified' : 'Unverified'}
                    </AppText>
                  </View>
                  <View
                    style={
                      occupancyStatus === 'OCCUPIED'
                        ? styles.statusChipAmber
                        : styles.statusChipGreen
                    }>
                    <AppText
                      variant="caption"
                      color={occupancyStatus === 'OCCUPIED' ? '#B45309' : '#940106'}
                      style={styles.statusChipText}>
                      STATUS: {occupancyStatus}
                    </AppText>
                  </View>
                </View>

                {/* Listing Purpose / Rent highlight box */}
                <View style={styles.purposeHighlightBox}>
                  <View style={{ minWidth: 110, flexShrink: 1 }}>
                    <AppText variant="caption" color={colors.muted} style={styles.upperLabel}>
                      LISTING PURPOSE
                    </AppText>
                    <AppText variant="h3" color={pmsAdminColors.primary}>
                      {listingType === 'LEASE' ? 'Lease' : 'Rent'}
                    </AppText>
                  </View>
                  {listingType === 'RENT' && detail?.monthlyRent ? (
                    <View
                      style={{
                        minWidth: 120,
                        flexShrink: 1,
                        alignItems: isCompact ? 'flex-start' : 'flex-end',
                      }}>
                      <AppText variant="caption" color={colors.muted} style={styles.upperLabel}>
                        MONTHLY RENT
                      </AppText>
                      <AppText variant="h3" color={colors.ink}>
                        {formatCurrency(Number(detail.monthlyRent))}/mo
                      </AppText>
                    </View>
                  ) : detail?.depositAmount !== undefined && detail?.depositAmount !== null ? (
                    <View
                      style={{
                        minWidth: 120,
                        flexShrink: 1,
                        alignItems: isCompact ? 'flex-start' : 'flex-end',
                      }}>
                      <AppText variant="caption" color={colors.muted} style={styles.upperLabel}>
                        DEPOSIT
                      </AppText>
                      <AppText variant="h3" color={colors.ink}>
                        {formatCurrency(Number(detail.depositAmount))}
                      </AppText>
                    </View>
                  ) : null}
                </View>
              </View>

              {/* 2. PROPERTY PHOTOS & MEDIA Card */}
              <View style={styles.card}>
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.sectionHeaderLeft}>
                    <Icon name="image" size={16} color={pmsAdminColors.primary} />
                    <AppText variant="label" color={colors.ink} style={styles.sectionHeading}>
                      PROPERTY PHOTOS & MEDIA
                    </AppText>
                  </View>
                  <Pressable onPress={() => setTab('MEDIA')}>
                    <AppText variant="caption" color={pmsAdminColors.primary} style={{ fontWeight: '700' }}>
                      Manage ({media.length})
                    </AppText>
                  </Pressable>
                </View>

                {media.length === 0 ? (
                  <View style={styles.emptyMediaBox}>
                    <View style={styles.emptyMediaIcon}>
                      <Icon name="image" size={24} color={colors.muted} />
                    </View>
                    <AppText variant="label" color={colors.ink}>
                      No photos uploaded yet
                    </AppText>
                    <AppText variant="caption" color={colors.muted} align="center">
                      Upload high quality interior and exterior photos to enhance listing visibility.
                    </AppText>
                    {canModifyRecord ? (
                      <Button
                        label="Upload Photos"
                        fullWidth={false}
                        disabled={busy}
                        onPress={() => void handleAddMedia('IMAGE')}
                        style={{ backgroundColor: pmsAdminColors.primary, marginTop: 6 }}
                      />
                    ) : null}
                  </View>
                ) : (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 10 }}>
                    {media.map((m, idx) => {
                      const uri = resolveMediaUrl(
                        m.fileUrl ?? m.mediaUrl ?? m.url ?? m.path,
                      );
                      if (!uri) return null;
                      return (
                        <Pressable
                          key={String(m.id ?? m.mediaId ?? idx)}
                          onPress={() => setLightboxItem(m)}
                          style={{ width: mediaSlideWidth }}>
                          <PropertyMediaSlide
                            uri={uri}
                            isVideo={isVideoMedia(m)}
                            aspectRatio={16 / 9}
                          />
                          <AppText variant="caption" color={colors.muted} style={{ marginTop: 4 }}>
                            #{idx + 1} · {String(m.mediaType ?? 'IMAGE')}
                            {m.isPrimary ? ' · Cover' : ''} (Tap to expand)
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                )}
              </View>

              {/* 3. LEASE & FINANCIAL TERMS Card */}
              <View style={styles.card}>
                <View style={styles.sectionHeaderLeft}>
                  <AppText variant="label" color={pmsAdminColors.primary} style={{ fontWeight: '800' }}>
                    ₹
                  </AppText>
                  <AppText variant="label" color={colors.ink} style={styles.sectionHeading}>
                    {listingType === 'LEASE' ? 'LEASE & FINANCIAL TERMS' : 'RENT & FINANCIAL TERMS'}
                  </AppText>
                </View>
                <View style={styles.kvRow}>
                  <AppText variant="caption" color={colors.muted}>
                    Listed For
                  </AppText>
                  <AppText variant="label" color={pmsAdminColors.primary}>
                    {listingType === 'LEASE' ? 'Lease' : 'Rent'}
                  </AppText>
                </View>
                {listingType === 'RENT' && detail?.monthlyRent ? (
                  <View style={styles.kvRow}>
                    <AppText variant="caption" color={colors.muted}>
                      Monthly Rent
                    </AppText>
                    <AppText variant="label" color={colors.ink}>
                      {formatCurrency(Number(detail.monthlyRent))}
                    </AppText>
                  </View>
                ) : null}
                {detail?.depositAmount !== undefined && detail?.depositAmount !== null ? (
                  <View style={styles.kvRow}>
                    <AppText variant="caption" color={colors.muted}>
                      {listingType === 'LEASE' ? 'Lease / Deposit Amount' : 'Deposit Amount'}
                    </AppText>
                    <AppText variant="label" color={colors.ink}>
                      {formatCurrency(Number(detail.depositAmount))}
                    </AppText>
                  </View>
                ) : null}
                {detail?.depositDuration ? (
                  <View style={styles.kvRow}>
                    <AppText variant="caption" color={colors.muted}>
                      Deposit Duration
                    </AppText>
                    <AppText variant="label" color={colors.ink}>
                      {String(detail.depositDuration)}
                    </AppText>
                  </View>
                ) : null}
                {detail?.expectedOwnerDurationYears ? (
                  <View style={styles.kvRow}>
                    <AppText variant="caption" color={colors.muted}>
                      Owner Preferred Duration
                    </AppText>
                    <AppText variant="label" color={colors.ink}>
                      {String(detail.expectedOwnerDurationYears)} year(s)
                    </AppText>
                  </View>
                ) : null}
                {detail?.availableFrom || detail?.availableUntil ? (
                  <View style={styles.kvRow}>
                    <AppText variant="caption" color={colors.muted}>
                      Availability Window
                    </AppText>
                    <AppText variant="label" color={colors.ink}>
                      {String(detail?.availableFrom ?? '—')} to{' '}
                      {String(detail?.availableUntil ?? '—')}
                    </AppText>
                  </View>
                ) : null}
              </View>

              {/* 4. LOCATION DETAILS Card */}
              <View style={styles.card}>
                <View style={styles.sectionHeaderLeft}>
                  <Icon name="mapPin" size={16} color={pmsAdminColors.primary} />
                  <AppText variant="label" color={colors.ink} style={styles.sectionHeading}>
                    LOCATION DETAILS
                  </AppText>
                </View>

                <View style={styles.locBlock}>
                  <AppText variant="caption" color={colors.muted}>
                    Full Address
                  </AppText>
                  <AppText variant="body" color={colors.ink} style={{ fontWeight: '600' }}>
                    {String(detail?.fullAddress ?? '—')}
                  </AppText>
                </View>
                <View style={styles.locBlock}>
                  <AppText variant="caption" color={colors.muted}>
                    Area / Locality
                  </AppText>
                  <AppText variant="body" color={colors.ink} style={{ fontWeight: '600' }}>
                    {String(detail?.area ?? '—')}
                  </AppText>
                </View>
                <View style={styles.locBlock}>
                  <AppText variant="caption" color={colors.muted}>
                    City & State
                  </AppText>
                  <AppText variant="body" color={colors.ink} style={{ fontWeight: '600' }}>
                    {[detail?.city, detail?.state].filter(Boolean).join(', ') || '—'}
                  </AppText>
                </View>
                <View style={styles.locBlock}>
                  <AppText variant="caption" color={colors.muted}>
                    PIN Code
                  </AppText>
                  <AppText variant="body" color={colors.ink} style={{ fontWeight: '600' }}>
                    {String(detail?.pincode ?? '—')}
                  </AppText>
                </View>
                {detail?.landmarks ? (
                  <View style={styles.locBlock}>
                    <AppText variant="caption" color={colors.muted}>
                      Landmarks
                    </AppText>
                    <AppText variant="body" color={colors.ink}>
                      {String(detail.landmarks)}
                    </AppText>
                  </View>
                ) : null}
                {(detail?.latitude !== undefined && detail?.longitude !== undefined) ||
                detail?.mapUrl ? (
                  <View style={styles.kvRow}>
                    <View style={{ flex: 1 }}>
                      <AppText variant="caption" color={colors.muted}>
                        Coordinates
                      </AppText>
                      <AppText variant="caption" color={colors.ink} style={{ fontWeight: '600' }}>
                        {detail?.latitude !== undefined && detail?.longitude !== undefined
                          ? `${detail.latitude}, ${detail.longitude}`
                          : 'Google Maps link'}
                      </AppText>
                    </View>
                    <Pressable onPress={openMap} style={styles.mapLinkBtn}>
                      <Icon name="externalLink" size={13} color={pmsAdminColors.primary} />
                      <AppText variant="caption" color={pmsAdminColors.primary} style={{ fontWeight: '700' }}>
                        Map
                      </AppText>
                    </Pressable>
                  </View>
                ) : null}
              </View>

              {/* 5. PROPERTY SPECIFICATIONS Card */}
              <View style={styles.card}>
                <View style={styles.sectionHeaderLeft}>
                  <Icon name="building" size={16} color={pmsAdminColors.primary} />
                  <AppText variant="label" color={colors.ink} style={styles.sectionHeading}>
                    PROPERTY SPECIFICATIONS
                  </AppText>
                </View>

                <View style={styles.specsGrid}>
                  {[
                    ['Property Type', detail?.propertyType],
                    ['Bedroom Type', detail?.bedroomType],
                    ['Bedrooms', detail?.noOfBedrooms],
                    ['Bathrooms', detail?.noOfBathrooms],
                    ['Furnishing', detail?.furnishingType],
                    ['Facing', detail?.facingDirection],
                    ['Floor Number', detail?.floorNumber],
                    ['Carpet Area', detail?.areaSqft ? `${detail.areaSqft} sq.ft.` : undefined],
                    ['Built-up Area', detail?.builtUpAreaSqft ? `${detail.builtUpAreaSqft} sq.ft.` : undefined],
                    ['Super Built-up', detail?.superBuiltUpAreaSqft ? `${detail.superBuiltUpAreaSqft} sq.ft.` : undefined],
                    ['Preferred For', detail?.preferredFor],
                    ['Pet Friendly', detail?.petFriendly],
                    ['Non-Veg Allowed', detail?.nonVegAllowed],
                    [
                      'Water Supply',
                      detail?.waterSupplyAvailable
                        ? `${detail.waterSupplyAvailable}${detail?.waterSupplyType ? ` (${detail.waterSupplyType})` : ''}`
                        : undefined,
                    ],
                    ['Visit Status', detail?.visitStatus],
                  ]
                    .filter(([, val]) => val !== undefined && val !== null && String(val).trim() !== '')
                    .map(([k, v]) => (
                      <View key={String(k)} style={[styles.specCell, { width: specCellWidth }]}>
                        <AppText variant="caption" color={colors.muted}>
                          {String(k)}
                        </AppText>
                        <AppText variant="label" color={colors.ink}>
                          {String(v)}
                        </AppText>
                      </View>
                    ))}
                </View>

                {detail?.aboutProperty ? (
                  <View style={styles.textNoteBox}>
                    <AppText variant="caption" color={colors.muted}>
                      About Property
                    </AppText>
                    <AppText variant="body" color={colors.ink}>
                      {String(detail.aboutProperty)}
                    </AppText>
                  </View>
                ) : null}
                {detail?.description ? (
                  <View style={styles.textNoteBox}>
                    <AppText variant="caption" color={colors.muted}>
                      Description
                    </AppText>
                    <AppText variant="body" color={colors.ink}>
                      {String(detail.description)}
                    </AppText>
                  </View>
                ) : null}
                {detail?.neighbouringReview ? (
                  <View style={styles.textNoteBox}>
                    <AppText variant="caption" color={colors.muted}>
                      Neighbouring Review (Internal)
                    </AppText>
                    <AppText variant="body" color={colors.ink}>
                      {String(detail.neighbouringReview)}
                    </AppText>
                  </View>
                ) : null}
              </View>

              {/* 6. AMENITIES & FACILITIES Card */}
              <View style={styles.card}>
                <View style={styles.sectionHeaderLeft}>
                  <Icon name="star" size={16} color={pmsAdminColors.primary} />
                  <AppText variant="label" color={colors.ink} style={styles.sectionHeading}>
                    AMENITIES & FACILITIES
                  </AppText>
                </View>
                {parsedAmenities.length === 0 ? (
                  <AppText variant="caption" color={colors.muted}>
                    No amenities specified.
                  </AppText>
                ) : (
                  <View style={styles.rowWrap}>
                    {parsedAmenities.map(am => (
                      <View key={am} style={styles.amenityPill}>
                        <Icon name="check" size={12} color={pmsAdminColors.primary} />
                        <AppText variant="caption" color={colors.ink} style={{ fontWeight: '600' }}>
                          {am}
                        </AppText>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              {/* 7. DARK PROVIDER DETAILS Card matching screenshot */}
              <View style={styles.darkProviderCard}>
                <View style={styles.sectionHeaderLeft}>
                  <Icon name="shield" size={16} color="#F5C2C4" />
                  <AppText variant="label" color="#94A3B8" style={styles.sectionHeading}>
                    PROVIDER DETAILS
                  </AppText>
                </View>

                <View style={styles.darkField}>
                  <AppText variant="caption" color="#94A3B8">
                    Provider Name
                  </AppText>
                  <AppText variant="h3" color="#FFFFFF">
                    {providerName}
                  </AppText>
                </View>

                <View style={styles.darkField}>
                  <AppText variant="caption" color="#94A3B8">
                    Listing Purpose
                  </AppText>
                  <AppText variant="label" color="#FACC15">
                    {listingType === 'LEASE' ? 'Lease' : 'Rent'}
                  </AppText>
                </View>

                {providerPhone ? (
                  <View style={styles.darkRowBetween}>
                    <Pressable
                      onPress={() => void Linking.openURL(telUrl(providerPhone))}
                      style={{ flex: 1, minWidth: 0 }}>
                      <AppText variant="caption" color="#94A3B8">
                        Contact Phone
                      </AppText>
                      <AppText variant="label" color="#F5C2C4">
                        {providerPhone}
                      </AppText>
                    </Pressable>
                    <Pressable
                      onPress={() => copyText('Contact phone', providerPhone)}
                      style={styles.copyIconBtn}>
                      <Icon name="fileText" size={14} color="#94A3B8" />
                    </Pressable>
                  </View>
                ) : null}

                {providerAltPhone ? (
                  <View style={styles.darkRowBetween}>
                    <Pressable
                      onPress={() => void Linking.openURL(telUrl(providerAltPhone))}
                      style={{ flex: 1, minWidth: 0 }}>
                      <AppText variant="caption" color="#94A3B8">
                        Alternate Mobile
                      </AppText>
                      <AppText variant="label" color="#F5C2C4">
                        {providerAltPhone}
                      </AppText>
                    </Pressable>
                    <Pressable
                      onPress={() => copyText('Alternate mobile', providerAltPhone)}
                      style={styles.copyIconBtn}>
                      <Icon name="fileText" size={14} color="#94A3B8" />
                    </Pressable>
                  </View>
                ) : null}

                <View style={styles.darkRowBetween}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText variant="caption" color="#94A3B8">
                      Email Address
                    </AppText>
                    <AppText variant="label" color="#FFFFFF">
                      {providerEmail}
                    </AppText>
                  </View>
                  {providerEmail !== '—' ? (
                    <Pressable
                      onPress={() => copyText('Email address', providerEmail)}
                      style={styles.copyIconBtn}>
                      <Icon name="fileText" size={14} color="#94A3B8" />
                    </Pressable>
                  ) : null}
                </View>

                <View style={styles.darkField}>
                  <AppText variant="caption" color="#94A3B8">
                    Provider Address
                  </AppText>
                  <AppText variant="body" color="#E2E8F0">
                    {providerAddress}
                  </AppText>
                </View>

                {assignedAgent ? (
                  <View style={styles.darkField}>
                    <AppText variant="caption" color="#94A3B8">
                      Assigned Agent
                    </AppText>
                    <AppText variant="label" color="#FFFFFF">
                      {assignedAgent}
                    </AppText>
                  </View>
                ) : null}
              </View>

              {/* 8. Timestamps Card matching screenshot */}
              <View style={styles.card}>
                <View style={styles.kvRow}>
                  <AppText variant="caption" color={colors.muted}>
                    Posted Date
                  </AppText>
                  <AppText variant="caption" color={colors.ink} style={{ fontWeight: '700' }}>
                    {formatDateOnly(detail?.createdAt)}
                  </AppText>
                </View>
                <View style={styles.kvRow}>
                  <AppText variant="caption" color={colors.muted}>
                    Created At
                  </AppText>
                  <AppText variant="caption" color={colors.ink} style={{ fontWeight: '600' }}>
                    {formatDateTime(detail?.createdAt)}
                  </AppText>
                </View>
                {detail?.submittedAt ? (
                  <View style={styles.kvRow}>
                    <AppText variant="caption" color={colors.muted}>
                      Submitted At
                    </AppText>
                    <AppText variant="caption" color={colors.ink} style={{ fontWeight: '600' }}>
                      {formatDateTime(detail.submittedAt)}
                    </AppText>
                  </View>
                ) : null}
                <View style={styles.kvRow}>
                  <AppText variant="caption" color={colors.muted}>
                    Last Updated
                  </AppText>
                  <AppText variant="caption" color={colors.ink} style={{ fontWeight: '600' }}>
                    {formatDateTime(detail?.updatedAt ?? detail?.lastModifiedAt)}
                  </AppText>
                </View>
              </View>

              {/* 9. AUDIT & REVIEW HISTORY Card matching screenshot */}
              <View style={styles.card}>
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.sectionHeaderLeft}>
                    <Icon name="clock" size={16} color={pmsAdminColors.primary} />
                    <AppText variant="label" color={colors.ink} style={styles.sectionHeading}>
                      AUDIT & REVIEW HISTORY
                    </AppText>
                    <View style={styles.stepCountPill}>
                      <AppText variant="caption" color={colors.muted} style={{ fontWeight: '700' }}>
                        {auditSteps.length} steps
                      </AppText>
                    </View>
                  </View>
                  <Pressable onPress={() => void loadAllForProperty()}>
                    <AppText variant="caption" color={pmsAdminColors.primary} style={{ fontWeight: '700' }}>
                      Refresh
                    </AppText>
                  </Pressable>
                </View>

                {loadingTab && auditSteps.length === 0 ? (
                  <AppText variant="caption" color={colors.muted}>
                    Loading history…
                  </AppText>
                ) : auditSteps.length === 0 ? (
                  <AppText variant="caption" color={colors.muted}>
                    No audit steps recorded yet.
                  </AppText>
                ) : (
                  auditSteps.map((step, idx) => {
                    const actionLabel = String(step.actionType ?? 'REVIEW');
                    const isBlue = actionLabel.toLowerCase().includes('submit');
                    return (
                      <View key={String(step.id ?? idx)} style={styles.auditStepCard}>
                        <View style={styles.rowBetween}>
                          <View
                            style={[
                              styles.auditBadge,
                              isBlue ? styles.auditBadgeBlue : styles.auditBadgeGray,
                            ]}>
                            <AppText
                              variant="caption"
                              color={isBlue ? '#1D4ED8' : colors.ink}
                              style={{ fontWeight: '700' }}>
                              {actionLabel}
                            </AppText>
                          </View>
                          <AppText variant="caption" color={colors.muted}>
                            {formatDateTime(step.createdAt)}
                          </AppText>
                        </View>
                        {step.note ? (
                          <AppText variant="body" color={colors.body}>
                            {String(step.note)}
                          </AppText>
                        ) : null}
                        <AppText variant="caption" color={colors.muted}>
                          {String(step.actionBy ?? 'System')}
                          {step.actionByRole ? ` (${String(step.actionByRole)})` : ''}
                        </AppText>
                      </View>
                    );
                  })
                )}
              </View>

              {/* 10. CUSTOMER HISTORY Card matching screenshot */}
              <View style={styles.card}>
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.sectionHeaderLeft}>
                    <Icon name="users" size={16} color={pmsAdminColors.primary} />
                    <AppText variant="label" color={colors.ink} style={styles.sectionHeading}>
                      CUSTOMER HISTORY
                    </AppText>
                  </View>
                </View>

                <View style={[styles.subTabSwitch, isCompact && { flexDirection: 'column' }]}>
                  <Pressable
                    onPress={() => setCustomerSubTab('TIMELINE')}
                    style={[
                      styles.subTabBtn,
                      customerSubTab === 'TIMELINE' && styles.subTabBtnActive,
                    ]}>
                    <AppText
                      variant="caption"
                      numberOfLines={1}
                      color={customerSubTab === 'TIMELINE' ? colors.white : colors.ink}
                      style={{ fontWeight: '700' }}>
                      Activity Timeline
                    </AppText>
                  </Pressable>
                  <Pressable
                    onPress={() => setCustomerSubTab('INTERESTED')}
                    style={[
                      styles.subTabBtn,
                      customerSubTab === 'INTERESTED' && styles.subTabBtnActive,
                    ]}>
                    <AppText
                      variant="caption"
                      numberOfLines={1}
                      color={customerSubTab === 'INTERESTED' ? colors.white : colors.ink}
                      style={{ fontWeight: '700' }}>
                      Interested Customers ({interestedCustomers.length})
                    </AppText>
                  </Pressable>
                </View>

                {customerSubTab === 'TIMELINE' ? (
                  <>
                    <View style={styles.wrapChips}>
                      {ACTIVITY_TYPES.map(act => {
                        const active = activityFilter === act;
                        return (
                          <Pressable
                            key={act}
                            onPress={() => setActivityFilter(act)}
                            style={[styles.filterChip, active && styles.filterChipActive]}>
                            <AppText
                              variant="caption"
                              color={active ? colors.white : colors.body}>
                              {act === 'ALL' ? 'All activities' : act}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </View>

                    <TextField
                      label="Customer ID"
                      value={customerIdFilter}
                      onChangeText={setCustomerIdFilter}
                      placeholder="e.g. 20080"
                    />
                    <View style={styles.filterDateRow}>
                      <Pressable
                        onPress={() => setDatePickerTarget('from')}
                        style={[
                          styles.dateBox,
                          { width: isCompact ? '100%' : '48%' },
                        ]}>
                        <AppText variant="caption" color={colors.muted}>
                          From
                        </AppText>
                        <AppText variant="caption" color={colors.ink}>
                          {fromDateFilter || 'YYYY-MM-DD'}
                        </AppText>
                      </Pressable>
                      <Pressable
                        onPress={() => setDatePickerTarget('to')}
                        style={[
                          styles.dateBox,
                          { width: isCompact ? '100%' : '48%' },
                        ]}>
                        <AppText variant="caption" color={colors.muted}>
                          To
                        </AppText>
                        <AppText variant="caption" color={colors.ink}>
                          {toDateFilter || 'YYYY-MM-DD'}
                        </AppText>
                      </Pressable>
                      <View style={styles.filterBtnRow}>
                        <Pressable
                          onPress={() => void loadCustomerHistory()}
                          style={styles.applyFilterBtn}>
                          <AppText variant="caption" color={colors.white} style={{ fontWeight: '700' }}>
                            Apply
                          </AppText>
                        </Pressable>
                        {(activityFilter !== 'ALL' ||
                          customerIdFilter.trim() !== '' ||
                          fromDateFilter !== '' ||
                          toDateFilter !== '') ? (
                          <Pressable
                            onPress={() => {
                              setActivityFilter('ALL');
                              setCustomerIdFilter('');
                              setFromDateFilter('');
                              setToDateFilter('');
                            }}
                            style={styles.clearFilterBtn}>
                            <AppText variant="caption" color={colors.ink} style={{ fontWeight: '700' }}>
                              Clear
                            </AppText>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>

                    {filteredTimeline.length === 0 ? (
                      <View style={styles.emptyCustomerBox}>
                        <Icon name="user" size={24} color={colors.muted} />
                        <AppText variant="label" color={colors.ink}>
                          No Customer Activity Yet
                        </AppText>
                        <AppText variant="caption" color={colors.muted} align="center">
                          Property views, Visit Free interactions, enquiries and visit activity will appear here.
                        </AppText>
                      </View>
                    ) : (
                      filteredTimeline.map((row, idx) => (
                        <View key={String(row.id ?? idx)} style={styles.historyRow}>
                          <AppText variant="label" color={colors.ink}>
                            {String(row.customerName ?? row.name ?? `Customer #${row.customerId ?? idx + 1}`)}
                          </AppText>
                          <AppText variant="caption" color={colors.body}>
                            {String(row.activityType ?? row.eventType ?? 'ACTIVITY')}
                            {row.notes ? ` · ${String(row.notes)}` : ''}
                          </AppText>
                          <AppText variant="caption" color={colors.muted}>
                            {formatDateTime(row.createdAt ?? row.activityAt)}
                          </AppText>
                        </View>
                      ))
                    )}
                  </>
                ) : interestedCustomers.length === 0 ? (
                  <View style={styles.emptyCustomerBox}>
                    <Icon name="users" size={24} color={colors.muted} />
                    <AppText variant="label" color={colors.ink}>
                      No Interested Customers Yet
                    </AppText>
                  </View>
                ) : (
                  interestedCustomers.map((c, idx) => (
                    <View key={String(c.customerId ?? c.id ?? idx)} style={styles.historyRow}>
                      <AppText variant="label" color={colors.ink}>
                        {String(c.customerName ?? c.name ?? `Customer #${idx + 1}`)}
                      </AppText>
                      <AppText variant="caption" color={colors.muted}>
                        {String(c.phone ?? c.mobileNumber ?? c.email ?? '')} · Activities:{' '}
                        {String(c.totalActivities ?? c.viewCount ?? 1)}
                      </AppText>
                    </View>
                  ))
                )}
              </View>

              {/* Owner Agreements Summary Card inside Details */}
              <View style={styles.card}>
                <View style={styles.sectionHeaderLeft}>
                  <Icon name="fileText" size={16} color={pmsAdminColors.primary} />
                  <AppText variant="label" color={colors.ink} style={styles.sectionHeading}>
                    OWNER AGREEMENTS ({agreements.length})
                  </AppText>
                </View>
                {agreements.length === 0 ? (
                  <AppText variant="caption" color={colors.muted}>
                    No owner agreements uploaded yet.
                  </AppText>
                ) : (
                  agreements.map((agr, idx) => {
                    const aid = agr.id ?? agr.agreementId;
                    return (
                      <View key={String(aid ?? idx)} style={styles.agreementRow}>
                        <View style={{ flex: 1, minWidth: 160 }}>
                          <AppText variant="label" color={colors.ink}>
                            {String(agr.title ?? agr.fileName ?? `Agreement #${idx + 1}`)}
                          </AppText>
                          <AppText variant="caption" color={colors.muted}>
                            {String(agr.fileName ?? formatDateOnly(agr.createdAt))}
                          </AppText>
                        </View>
                        <Button
                          label="Open / Save"
                          variant="outline"
                          fullWidth={false}
                          onPress={() => void openAgreementDocument(agr, idx)}
                        />
                      </View>
                    );
                  })
                )}
              </View>
            </>
          )}

          {tab === 'MEDIA' && (
            <View style={styles.card}>
              <AppText variant="h3" color={colors.ink}>
                Media Gallery ({media.length})
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                Max 10 images (10 MB) · Max 2 videos (20 MB, MP4/MOV)
              </AppText>

              {canModifyRecord ? (
                <View style={styles.rowGap}>
                  <Button
                    label="+ Add Image"
                    variant="outline"
                    disabled={busy}
                    onPress={() => void handleAddMedia('IMAGE')}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="+ Add Video"
                    variant="outline"
                    disabled={busy}
                    onPress={() => void handleAddMedia('VIDEO')}
                    style={{ flex: 1 }}
                  />
                </View>
              ) : null}

              {media.length === 0 ? (
                <AppText variant="caption" color={colors.muted}>
                  No media uploaded yet.
                </AppText>
              ) : (
                media.map((m, idx) => {
                  const mid = m.id ?? m.mediaId;
                  const uri = resolveMediaUrl(
                    m.fileUrl ?? m.mediaUrl ?? m.url ?? m.path,
                  );
                  const flagged =
                    String(m.reviewStatus ?? '').toUpperCase() === 'REPLACE_REQUESTED';
                  return (
                    <View
                      key={String(mid ?? idx)}
                      style={[
                        styles.mediaCard,
                        flagged && { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
                      ]}>
                      {uri ? (
                        <PropertyMediaSlide
                          uri={uri}
                          isVideo={isVideoMedia(m)}
                          aspectRatio={16 / 9}
                        />
                      ) : null}
                      <View style={styles.rowBetween}>
                        <AppText variant="caption" color={colors.ink} style={{ fontWeight: '700' }}>
                          #{idx + 1} · {String(m.mediaType ?? 'IMAGE')}
                          {m.isPrimary ? ' · PRIMARY COVER' : ''}
                        </AppText>
                        <AppText
                          variant="caption"
                          color={flagged ? '#B45309' : colors.muted}>
                          {String(m.reviewStatus ?? 'PENDING')}
                        </AppText>
                      </View>
                      {m.reviewNote ? (
                        <AppText variant="caption" color="#B45309">
                          Review note: {String(m.reviewNote)}
                        </AppText>
                      ) : null}
                      {canModifyRecord && mid !== undefined ? (
                        <View style={styles.rowWrap}>
                          {!m.isPrimary ? (
                            <Button
                              label="Set Primary"
                              variant="outline"
                              fullWidth={false}
                              disabled={busy}
                              onPress={() =>
                                propertyId !== undefined &&
                                void runAction('Set primary media', () =>
                                  updateUnifiedPropertyMedia(
                                    propertyId,
                                    mid,
                                    {
                                      mediaType: m.mediaType ?? 'IMAGE',
                                      displayOrder: m.displayOrder ?? idx + 1,
                                      isPrimary: true,
                                    },
                                    role,
                                  ),
                                )
                              }
                            />
                          ) : null}
                          {idx > 0 ? (
                            <Button
                              label="Move Up"
                              variant="outline"
                              fullWidth={false}
                              disabled={busy}
                              onPress={() =>
                                propertyId !== undefined &&
                                void runAction('Reorder media', () =>
                                  updateUnifiedPropertyMedia(
                                    propertyId,
                                    mid,
                                    {
                                      mediaType: m.mediaType ?? 'IMAGE',
                                      displayOrder: Math.max(1, (m.displayOrder ?? idx + 1) - 1),
                                      isPrimary: Boolean(m.isPrimary),
                                    },
                                    role,
                                  ),
                                )
                              }
                            />
                          ) : null}
                          <Button
                            label={flagged ? 'Replace Flagged' : 'Replace'}
                            variant="outline"
                            fullWidth={false}
                            disabled={busy}
                            onPress={() =>
                              void handleAddMedia(
                                isVideoMedia(m) ? 'VIDEO' : 'IMAGE',
                                mid,
                              )
                            }
                          />
                          <Button
                            label="Delete"
                            variant="outline"
                            fullWidth={false}
                            disabled={busy}
                            onPress={() => {
                              if (propertyId === undefined) return;
                              Alert.alert(
                                'Delete Media',
                                'Remove this photo/video from the property?',
                                [
                                  { text: 'Cancel', style: 'cancel' },
                                  {
                                    text: 'Delete',
                                    style: 'destructive',
                                    onPress: () =>
                                      void runAction('Delete media', () =>
                                        deleteUnifiedPropertyMedia(propertyId, mid, role),
                                      ),
                                  },
                                ],
                              );
                            }}
                          />
                        </View>
                      ) : null}
                    </View>
                  );
                })
              )}
            </View>
          )}

          {tab === 'AGREEMENTS' && (
            <View style={styles.card}>
              <AppText variant="h3" color={colors.ink}>
                Owner Agreements
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                Supported formats: PDF, DOC, DOCX (max 50 MB)
              </AppText>
              {canModifyRecord ? (
                <>
                  <TextField
                    label="Agreement Title"
                    required
                    value={agreementTitle}
                    onChangeText={setAgreementTitle}
                    placeholder="e.g. Owner Property Authorization"
                  />
                  <Button
                    label="+ Upload Agreement File"
                    variant="outline"
                    disabled={busy}
                    onPress={() => void handleUploadAgreement()}
                  />
                </>
              ) : null}

              {agreements.length === 0 ? (
                <AppText variant="caption" color={colors.muted}>
                  No owner agreements uploaded yet.
                </AppText>
              ) : (
                agreements.map((agr, idx) => {
                  const aid = agr.id ?? agr.agreementId;
                  const fileUrl = resolveMediaUrl(agr.fileUrl ?? agr.url);
                  return (
                    <View key={String(aid ?? idx)} style={styles.agreementRow}>
                      <View style={{ flex: 1, minWidth: 160 }}>
                        <AppText variant="label" color={colors.ink}>
                          {String(agr.title ?? agr.fileName ?? `Agreement #${idx + 1}`)}
                        </AppText>
                        <AppText variant="caption" color={colors.muted}>
                          {String(agr.fileName ?? agr.createdAt ?? '')}
                        </AppText>
                      </View>
                      <View style={styles.rowWrap}>
                        {fileUrl ? (
                          <Button
                            label="Open"
                            variant="outline"
                            fullWidth={false}
                            onPress={() => void openAgreementDocument(agr, idx)}
                          />
                        ) : null}
                        {canModifyRecord && aid !== undefined ? (
                          <Button
                            label="Delete"
                            variant="outline"
                            fullWidth={false}
                            disabled={busy}
                            onPress={() =>
                              propertyId !== undefined &&
                              void runAction('Delete agreement', () =>
                                deleteUnifiedPropertyAgreement(propertyId, aid),
                              )
                            }
                          />
                        ) : null}
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          )}

          {tab === 'LEGAL' && (
            <View style={styles.card}>
              <AppText variant="h3" color={pmsAdminColors.primary}>
                Legal Verification (Part II)
              </AppText>
              {loadingTab ? (
                <AppText variant="caption" color={colors.muted}>
                  Loading legal verification…
                </AppText>
              ) : !legalRecord ? (
                <View style={{ gap: 10 }}>
                  <AppText variant="body" color={colors.muted}>
                    Legal verification has not been initialized for this property yet.
                  </AppText>
                  <Button
                    label="Initialize Legal Verification"
                    disabled={busy}
                    onPress={() =>
                      propertyId !== undefined &&
                      void initializePropertyLegalVerification(propertyId)
                        .then(() => loadLegal())
                        .catch(e => Alert.alert('Failed', toApiError(e).message))
                    }
                  />
                </View>
              ) : (
                <>
                  <AppText variant="label" color={colors.ink}>
                    Status: {String(legalRecord.status ?? legalRecord.overallStatus ?? 'INITIALIZED')}
                  </AppText>
                  {legalRecord.foDecision ? (
                    <AppText variant="caption" color={pmsAdminColors.primary}>
                      FO Decision: {String(legalRecord.foDecision)}
                    </AppText>
                  ) : null}

                  {Object.keys(legalChecklist).map(key => {
                    const checked = legalChecklist[key];
                    const label = DEFAULT_LEGAL_CHECKLIST_LABELS[key] ?? key;
                    return (
                      <Pressable
                        key={key}
                        onPress={() =>
                          setLegalChecklist(prev => ({ ...prev, [key]: !prev[key] }))
                        }
                        style={styles.checkRow}>
                        <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                          {checked ? (
                            <Icon name="check" size={14} color={colors.white} />
                          ) : null}
                        </View>
                        <AppText variant="body" color={colors.ink} style={{ flex: 1 }}>
                          {label}
                        </AppText>
                      </Pressable>
                    );
                  })}

                  <TextField
                    label="Legal Verification Notes"
                    multiline
                    value={legalNotes}
                    onChangeText={setLegalNotes}
                    placeholder="Document verification notes and observations"
                  />

                  <View style={styles.rowGap}>
                    <Button
                      label="Save Checklist"
                      variant="outline"
                      disabled={busy}
                      onPress={() =>
                        propertyId !== undefined &&
                        void updatePropertyLegalChecklist(propertyId, {
                          checklist: legalChecklist,
                          notes: legalNotes.trim(),
                        })
                          .then(() => loadLegal())
                          .then(() => Alert.alert('Saved', 'Legal checklist updated.'))
                          .catch(e => Alert.alert('Save failed', toApiError(e).message))
                      }
                      style={{ flex: 1, minWidth: isCompact ? '100%' : 130 }}
                    />
                    <Button
                      label="Submit Legal Review"
                      disabled={busy}
                      onPress={() =>
                        propertyId !== undefined &&
                        void submitPropertyLegalVerification(propertyId, {
                          checklist: legalChecklist,
                          notes: legalNotes.trim(),
                        })
                          .then(() => loadLegal())
                          .then(() => Alert.alert('Submitted', 'Submitted for Field Officer decision.'))
                          .catch(e => Alert.alert('Submit failed', toApiError(e).message))
                      }
                      style={{ flex: 1, minWidth: isCompact ? '100%' : 130 }}
                    />
                  </View>

                  {isFo || isAdmin ? (
                    <View style={styles.foDecisionBox}>
                      <AppText variant="label" color={colors.ink}>
                        Field Officer Decision
                      </AppText>
                      <TextField
                        label="FO Remarks"
                        value={foDecisionNote}
                        onChangeText={setFoDecisionNote}
                        placeholder="Decision remarks"
                      />
                      <View style={styles.rowGap}>
                        <Button
                          label="Approve"
                          disabled={busy}
                          onPress={() =>
                            propertyId !== undefined &&
                            void submitPropertyLegalFoDecision(propertyId, {
                              decision: 'APPROVED',
                              note: foDecisionNote.trim() || undefined,
                              remarks: foDecisionNote.trim() || undefined,
                            })
                              .then(() => loadLegal())
                              .then(() => Alert.alert('Approved', 'Legal verification approved.'))
                              .catch(e => Alert.alert('Failed', toApiError(e).message))
                          }
                          style={{
                            flex: 1,
                            minWidth: isCompact ? '100%' : 96,
                            backgroundColor: '#940106',
                          }}
                        />
                        <Button
                          label="Changes"
                          variant="outline"
                          disabled={busy}
                          onPress={() =>
                            propertyId !== undefined &&
                            void submitPropertyLegalFoDecision(propertyId, {
                              decision: 'CHANGES_REQUESTED',
                              note: foDecisionNote.trim() || undefined,
                              remarks: foDecisionNote.trim() || undefined,
                            })
                              .then(() => loadLegal())
                              .catch(e => Alert.alert('Failed', toApiError(e).message))
                          }
                          style={{ flex: 1, minWidth: isCompact ? '100%' : 96 }}
                        />
                        <Button
                          label="Reject"
                          variant="outline"
                          disabled={busy}
                          onPress={() =>
                            propertyId !== undefined &&
                            void submitPropertyLegalFoDecision(propertyId, {
                              decision: 'REJECTED',
                              note: foDecisionNote.trim() || undefined,
                              remarks: foDecisionNote.trim() || undefined,
                            })
                              .then(() => loadLegal())
                              .catch(e => Alert.alert('Failed', toApiError(e).message))
                          }
                          style={{
                            flex: 1,
                            minWidth: isCompact ? '100%' : 96,
                            borderColor: '#DC2626',
                          }}
                        />
                      </View>
                    </View>
                  ) : null}
                </>
              )}
            </View>
          )}
        </ScrollView>

        <CalendarDatePickerModal
          visible={datePickerTarget !== null}
          initialDate={datePickerTarget === 'from' ? fromDateFilter : toDateFilter}
          title={datePickerTarget === 'from' ? 'From Date' : 'To Date'}
          onClose={() => setDatePickerTarget(null)}
          onSelectDate={(d: string) => {
            if (datePickerTarget === 'from') setFromDateFilter(d);
            else if (datePickerTarget === 'to') setToDateFilter(d);
            setDatePickerTarget(null);
          }}
        />

        {/* Media Lightbox Modal */}
        <Modal
          visible={lightboxItem !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setLightboxItem(null)}>
          <View style={styles.lightboxBackdrop}>
            <View style={styles.lightboxHeader}>
              <AppText variant="label" color={colors.white} style={{ flex: 1 }}>
                {String(lightboxItem?.fileName ?? lightboxItem?.mediaType ?? 'Property Media')}
              </AppText>
              <Pressable onPress={() => setLightboxItem(null)} style={{ padding: 8 }}>
                <Icon name="x" size={22} color={colors.white} />
              </Pressable>
            </View>
            {lightboxItem ? (
              <View style={{ width: '100%', paddingHorizontal: spacing.md }}>
                <PropertyMediaSlide
                  uri={resolveMediaUrl(
                    lightboxItem.fileUrl ??
                      lightboxItem.mediaUrl ??
                      lightboxItem.url ??
                      lightboxItem.path,
                  )}
                  isVideo={isVideoMedia(lightboxItem)}
                  aspectRatio={4 / 3}
                />
              </View>
            ) : null}
          </View>
        </Modal>
      </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F6F7FB' },
  topBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 8,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    minHeight: 34,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  topRightActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  topActionOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  topActionPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.sm,
    backgroundColor: pmsAdminColors.primary,
  },
  tabBar: {
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexGrow: 0,
    flexShrink: 0,
  },
  tabBarContent: {
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    gap: 8,
    alignItems: 'center',
  },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#F8FAFC',
  },
  tabPillActive: {
    backgroundColor: pmsAdminColors.primary,
    borderColor: pmsAdminColors.primary,
  },
  content: { padding: spacing.md, gap: spacing.md },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  listingKindPill: {
    backgroundColor: '#FDF2F2',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  idPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  pillBoldText: { fontSize: 11, fontWeight: '700' },
  heroTitle: { fontSize: 22, fontWeight: '800', marginTop: 2 },
  locationSubtitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  statusChipAmber: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    maxWidth: '100%',
    flexShrink: 1,
  },
  statusChipGreen: {
    backgroundColor: '#FDF2F2',
    borderWidth: 1,
    borderColor: '#F5C2C4',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    maxWidth: '100%',
    flexShrink: 1,
  },
  statusChipRed: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    maxWidth: '100%',
    flexShrink: 1,
  },
  statusChipGray: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    maxWidth: '100%',
    flexShrink: 1,
  },
  statusChipText: { fontSize: 11, fontWeight: '700' },
  purposeHighlightBox: {
    marginTop: 6,
    padding: 12,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  upperLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionHeading: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  emptyMediaBox: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: radius.sm,
    backgroundColor: '#F8FAFC',
    padding: spacing.lg,
    alignItems: 'center',
    gap: 6,
  },
  emptyMediaIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  kvRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 8,
  },
  locBlock: {
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 2,
  },
  mapLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  specsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  specCell: {
    width: '48%',
    padding: 10,
    borderRadius: radius.sm,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 2,
  },
  textNoteBox: {
    padding: 10,
    borderRadius: radius.sm,
    backgroundColor: '#F8FAFC',
    gap: 2,
  },
  amenityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  darkProviderCard: {
    backgroundColor: '#0F172A',
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 12,
  },
  darkField: { gap: 2 },
  darkRowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  copyIconBtn: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#1E293B',
  },
  stepCountPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  auditStepCard: {
    padding: 12,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    gap: 6,
  },
  auditBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    maxWidth: '100%',
    flexShrink: 1,
  },
  auditBadgeBlue: { backgroundColor: '#DBEAFE' },
  auditBadgeGray: { backgroundColor: '#E2E8F0' },
  subTabSwitch: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: radius.sm,
    padding: 3,
    gap: 4,
  },
  subTabBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: radius.sm - 2,
    alignItems: 'center',
  },
  subTabBtnActive: { backgroundColor: pmsAdminColors.primary },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingVertical: 2,
  },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    minHeight: 32,
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#F8FAFC',
  },
  filterChipActive: {
    backgroundColor: pmsAdminColors.primary,
    borderColor: pmsAdminColors.primary,
  },
  filterDateRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  dateBox: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#F8FAFC',
  },
  filterBtnRow: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
  },
  applyFilterBtn: {
    flex: 1,
    backgroundColor: pmsAdminColors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
    paddingVertical: 9,
    minHeight: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearFilterBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
    paddingVertical: 9,
    minHeight: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyCustomerBox: {
    padding: spacing.lg,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    borderRadius: radius.sm,
    backgroundColor: '#F8FAFC',
  },
  actionGrid: { gap: 10 },
  rowGap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rowBetween: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  mediaCard: {
    padding: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 8,
  },
  agreementRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  historyRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 2,
  },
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
  foDecisionBox: {
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 8,
  },
  lightboxBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  lightboxHeader: {
    position: 'absolute',
    top: 36,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
});
