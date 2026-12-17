import React, { useEffect, useMemo, useRef, useState } from 'react';
import Clipboard from '@react-native-clipboard/clipboard';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  Share,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { saveDocuments } from '@react-native-documents/picker';
import { AppText, Button, Card, EmptyView, ErrorView, GlobalAlertModal, Icon, LoadingView, NetworkBanner, RemoteImage, Screen, SectionHeader, TextField } from '../components';
import { sessionStore } from '../api/auth';
import {
  canTransitionVisit,
  getPmsAdminPropertyVisitFeedback,
  getPropertyVisitCounts,
  getPropertyVisitDetail,
  getPropertyVisitPage,
  isValidVisitDate,
  isValidVisitTimeRange,
  isVisitAssignedToStaff,
  runPropertyVisitAction,
  type PropertyVisitRecord,
  type PropertyVisitCounts,
  type VisitAction,
} from '../api/pmsVisits';
import {
  propertyVisitFeedbackStore,
  extractFeedbackFromRecord,
} from '../utils/propertyVisitFeedbackStore';
import { createPropertyVisit, type PropertyVisitType } from '../api/propertyVisits';
import { runPmsAdminAction } from '../api/pmsAdmin';
import { useAsync } from '../hooks/useAsync';
import { colors, spacing } from '../theme';
import { getCoverImageMedia, resolveMediaUrl } from '../utils/media';
import { hasPmsRole } from '../utils/pmsAccess';
import { pmsAdminColors } from '../theme/pmsAdminColors';
import type { Id } from '../types/api';
import { createPropertyVisitsPdf } from '../utils/propertyVisitPdf';
import {
  getVisitInvitationPrefill,
  visitMatchesPropertyType,
  visitMatchesSearch,
  visitMatchesStatusFilter,
  type VisitInvitationPrefill,
} from '../utils/propertyVisitWorkflow';
import { pmsVisitNotificationBus } from '../utils/pmsVisitNotificationBus';

type VisitRole = 'ADMIN' | 'STAFF';
type ViewMode = 'LIST' | 'SCHEDULE';
type FilterMenu = 'property' | 'date' | null;

const PAGE_SIZE = 20;
const STATUS_FILTERS = ['ALL', 'REQUESTED', 'CONFIRMED', 'RESCHEDULED', 'COMPLETED', 'CANCELLED'];
const PROPERTY_TYPE_FILTERS = ['ALL', 'RENT', 'LEASE'] as const;
const VISIT_TIMES = ['09:00-10:00', '10:00-11:00', '11:00-12:00', '14:00-15:00', '15:00-16:00', '16:00-17:00'];
const visitPalette = {
  navy: pmsAdminColors.primary,
  blue: pmsAdminColors.primary,
  text: '#172B4D',
};

function recordValue(record: PropertyVisitRecord | null | undefined, ...keys: string[]): unknown {
  if (!record) return undefined;
  for (const key of keys) {
    const value = record[key];
    if (value !== null && value !== undefined && value !== '') return value;
  }
  return undefined;
}

function visitPropertyType(record: PropertyVisitRecord): string {
  const value = stringValue(recordValue(record, 'propertyType', 'listingType') ??
    nestedValue(record, 'property', 'propertyType', 'listingType'))
    .trim().toUpperCase();
  if (value === 'RENTAL') return 'RENT';
  return value;
}

function visitReference(record: PropertyVisitRecord): string {
  return stringValue(recordValue(record, 'bookingReference', 'referenceCode', 'referenceId'), String(visitId(record) ?? '—'));
}

function nestedRecord(value: unknown): PropertyVisitRecord | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as PropertyVisitRecord
    : undefined;
}

function nestedValue(record: PropertyVisitRecord, objectKey: string, ...keys: string[]): unknown {
  return recordValue(nestedRecord(record[objectKey]), ...keys);
}

function stringValue(value: unknown, fallback = ''): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return fallback;
}

function visitId(record: PropertyVisitRecord): Id | undefined {
  const id = recordValue(record, 'bookingId', 'visitBookingId', 'propertyVisitBookingId', 'id');
  if (typeof id === 'string' || typeof id === 'number') {
    const trimmed = String(id).trim();
    if (trimmed) return trimmed;
  }
  return undefined;
}

function visitStatus(record: PropertyVisitRecord): string {
  if ((record as any)?.completed === true || (record as any)?.isCompleted === true) {
    return 'COMPLETED';
  }
  return stringValue(recordValue(record, 'status', 'visitStatus'), 'UNKNOWN')
    .toUpperCase().replace(/[\s-]+/g, '_');
}

function requestedDate(record: PropertyVisitRecord): string {
  return stringValue(recordValue(record, 'preferredVisitDate', 'requestedVisitDate', 'visitDate'));
}

function requestedTime(record: PropertyVisitRecord): string {
  return stringValue(recordValue(record, 'preferredTime', 'requestedTime', 'visitTime'));
}

function confirmedDate(record: PropertyVisitRecord): string {
  return stringValue(recordValue(record, 'confirmedVisitDate', 'confirmedDate'));
}

function confirmedTime(record: PropertyVisitRecord): string {
  return stringValue(recordValue(record, 'confirmedTime', 'confirmedVisitTime'));
}

function scheduledDate(record: PropertyVisitRecord): string {
  return confirmedDate(record) || requestedDate(record);
}

function statusColor(status: string): string {
  if (status === 'CONFIRMED') return '#1769E0';
  if (status === 'COMPLETED') return '#119652';
  if (status === 'CANCELLED' || status === 'REJECTED') return colors.error;
  if (status === 'RESCHEDULED') return '#8B45CC';
  if (status === 'PENDING' || status === 'REQUESTED') return '#E87500';
  return colors.muted;
}

function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function upcoming(record: PropertyVisitRecord): boolean {
  const date = scheduledDate(record);
  const status = visitStatus(record);
  return date.slice(0, 10) >= todayKey() && !['COMPLETED', 'CANCELLED'].includes(status);
}

function mediaItems(record: PropertyVisitRecord): PropertyVisitRecord[] {
  const property = nestedRecord(record.property);
  const raw = recordValue(record, 'propertyMedia', 'media', 'images') ??
    (property ? recordValue(property, 'propertyMedia', 'media', 'images') : undefined);
  return Array.isArray(raw)
    ? raw.flatMap(item => {
      if (typeof item === 'string') return [{ url: item }];
      return item && typeof item === 'object' && !Array.isArray(item)
        ? [item as PropertyVisitRecord]
        : [];
    })
    : [];
}

function mediaUrl(item: PropertyVisitRecord): string {
  return resolveMediaUrl(recordValue(item, 'mediaUrl', 'fileUrl', 'imageUrl', 'url', 'path', 'filePath'), {
    stripApiFromUploads: true,
  });
}

function getImage(record: PropertyVisitRecord): string {
  const property = nestedRecord(record.property);
  const explicit = recordValue(record, 'propertyImageUrl', 'propertyImage', 'imageUrl') ??
    (property ? recordValue(property, 'imageUrl', 'image', 'coverImage') : undefined);
  if (typeof explicit === 'string' && explicit) return resolveMediaUrl(explicit, { stripApiFromUploads: true });
  const cover = getCoverImageMedia(mediaItems(record));
  return cover ? mediaUrl(cover) : '';
}

function getCustomerName(record: PropertyVisitRecord): string {
  return stringValue(recordValue(record, 'customerName', 'fullName', 'name') ??
    nestedValue(record, 'customer', 'name', 'fullName'), 'Customer name unavailable');
}

function getPropertyTitle(record: PropertyVisitRecord): string {
  return stringValue(recordValue(record, 'propertyTitle', 'title') ??
    nestedValue(record, 'property', 'title', 'propertyTitle', 'name'), 'Property details unavailable');
}

function getLocation(record: PropertyVisitRecord): string {
  return stringValue(recordValue(record, 'propertyLocation', 'location', 'city') ??
    nestedValue(record, 'property', 'location', 'city', 'address'), 'Location unavailable');
}

function getPropertyId(record: PropertyVisitRecord): string {
  return stringValue(recordValue(record, 'propertyId') ?? nestedValue(record, 'property', 'id'));
}

function visitPropertyKey(record: PropertyVisitRecord): string {
  return getPropertyId(record) || getPropertyTitle(record);
}

function formatValue(value: string): string {
  return value || 'Not provided';
}

function displayVisitDate(value: string): string {
  if (!value) return 'Date unavailable';
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function feedbackValue(record: PropertyVisitRecord): PropertyVisitRecord | undefined {
  return nestedRecord(record.feedback ?? record.feedbackDetails ?? record.feedbackSubmission);
}

function timeline(record: PropertyVisitRecord): { label: string; date: string; active: boolean }[] {
  const status = visitStatus(record);
  const items = [
    { key: 'createdAt', label: 'Visit requested', active: true },
    { key: 'confirmedAt', label: 'Visit confirmed', active: ['CONFIRMED', 'RESCHEDULED', 'COMPLETED'].includes(status) },
    { key: 'rescheduledAt', label: 'Visit rescheduled', active: status === 'RESCHEDULED' },
    { key: 'completedAt', label: 'Visit completed', active: status === 'COMPLETED' },
    { key: 'cancelledAt', label: 'Visit cancelled', active: status === 'CANCELLED' },
  ];
  return items
    .filter(item => item.active)
    .map(item => ({ label: item.label, date: stringValue(record[item.key]), active: true }));
}

function VisitStatus({ status }: { status: string }) {
  const label = status === 'REQUESTED' ? 'PENDING' : status.replace(/_/g, ' ');
  return (
    <View style={[styles.statusChip, { backgroundColor: `${statusColor(status)}18` }]}>
      <View style={[styles.statusDot, { backgroundColor: statusColor(status) }]} />
      <AppText variant="caption" color={statusColor(status)}>{label}</AppText>
    </View>
  );
}

function VisitCard({
  record,
  onPress,
}: {
  record: PropertyVisitRecord;
  onPress: () => void;
}) {
  const hasConfirmedSchedule = Boolean(confirmedDate(record) || confirmedTime(record));
  const phone = stringValue(recordValue(record, 'mobileNumber', 'customerPhone', 'phone') ??
    nestedValue(record, 'customer', 'mobileNumber', 'phone', 'mobile'));
  const email = stringValue(recordValue(record, 'email', 'customerEmail') ??
    nestedValue(record, 'customer', 'email'));
  const notes = stringValue(recordValue(record, 'visitNotes', 'notes'));
  const propType = visitPropertyType(record) || 'VISIT';

  return (
    <Card style={styles.visitCard}>
      {/* Top Booking Header */}
      <View style={styles.visitCardHeading}>
        <View style={styles.bookingReference}>
          <AppText variant="label" color={visitPalette.text} style={{ fontWeight: '700' }}>
            #{visitReference(record)}
          </AppText>
          <AppText variant="caption" color={colors.muted}>
            {displayVisitDate(stringValue(recordValue(record, 'createdAt')))}
          </AppText>
        </View>
        <View style={styles.visitCardBadges}>
          <View style={styles.propertyTypeBadge}>
            <AppText variant="caption" color="#13855B" style={{ fontWeight: '700', fontSize: 11 }}>
              {propType}
            </AppText>
          </View>
          <VisitStatus status={visitStatus(record)} />
        </View>
      </View>

      {/* Property & Customer Details */}
      <View style={styles.visitMainInfo}>
        <AppText variant="h3" color={colors.ink} numberOfLines={2} style={{ fontSize: 16 }}>
          {getPropertyTitle(record)}
        </AppText>
        <View style={styles.visitInfoLine}>
          <Icon name="mapPin" size={13} color={colors.muted} />
          <AppText variant="caption" color={colors.muted} numberOfLines={1} style={{ flex: 1 }}>
            ID {getPropertyId(record)}
            {getLocation(record) !== 'Location unavailable' ? ` · ${getLocation(record)}` : ''}
          </AppText>
        </View>

        <View style={styles.visitCustomerChip}>
          <Icon name="user" size={14} color={visitPalette.navy} />
          <AppText variant="label" color={colors.ink} numberOfLines={1} style={{ flexShrink: 1 }}>
            {getCustomerName(record)}
          </AppText>
          {phone ? (
            <AppText variant="caption" color={colors.muted} numberOfLines={1}>
              · {phone}
            </AppText>
          ) : null}
        </View>
        {email ? (
          <AppText variant="caption" color={colors.muted} numberOfLines={1} ellipsizeMode="middle">
            {email}
          </AppText>
        ) : null}
      </View>

      {/* Schedule Box */}
      <View style={styles.visitScheduleBox}>
        <View style={styles.scheduleSlotRow}>
          <View style={[styles.scheduleAccentBar, { backgroundColor: '#E87500' }]} />
          <View style={{ flex: 1 }}>
            <AppText variant="caption" color="#B45309" style={styles.scheduleBadgeText}>
              REQUESTED SLOT
            </AppText>
            <AppText variant="label" color={visitPalette.text}>
              {displayVisitDate(requestedDate(record))} · {requestedTime(record) || 'Time unavailable'}
            </AppText>
          </View>
        </View>

        {hasConfirmedSchedule ? (
          <View style={[styles.scheduleSlotRow, { marginTop: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E2E8F0' }]}>
            <View style={[styles.scheduleAccentBar, { backgroundColor: '#1769E0' }]} />
            <View style={{ flex: 1 }}>
              <AppText variant="caption" color="#1769E0" style={styles.scheduleBadgeText}>
                CONFIRMED SLOT
              </AppText>
              <AppText variant="label" color={visitPalette.text}>
                {displayVisitDate(confirmedDate(record))} · {confirmedTime(record) || 'Time unavailable'}
              </AppText>
            </View>
          </View>
        ) : null}

        {notes ? (
          <View style={styles.notesRow}>
            <Icon name="fileText" size={13} color={colors.muted} />
            <AppText variant="caption" color={colors.body} numberOfLines={2} style={styles.notesText}>
              {notes}
            </AppText>
          </View>
        ) : null}
      </View>

      {/* Action Footer */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View visit ${String(visitId(record) ?? '')}`}
        onPress={onPress}
        style={styles.viewButton}>
        <Icon name="eye" size={15} color="#FFFFFF" />
        <AppText variant="caption" color="#FFFFFF" style={styles.viewButtonText}>
          View Details &amp; Actions
        </AppText>
        <Icon name="chevronRight" size={15} color="#FFFFFF" />
      </Pressable>
    </Card>
  );
}

export function VisitManagementScreen({
  role: requestedRole,
  onInviteTenant,
  initialSearch: propInitialSearch,
  initialVisitId: propInitialVisitId,
}: {
  role?: VisitRole;
  onInviteTenant?: (prefill?: VisitInvitationPrefill) => void;
  initialSearch?: string;
  initialVisitId?: string | number;
}) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<any>();
  const routeParams = route?.params;

  const effectiveInitialSearch =
    propInitialSearch ??
    routeParams?.search ??
    routeParams?.customerName ??
    routeParams?.customerPhone ??
    routeParams?.customerEmail ??
    (routeParams?.propertyId !== undefined ? String(routeParams.propertyId) : undefined) ??
    (routeParams?.bookingId ? String(routeParams?.bookingId) : '');
  const effectiveInitialVisitId = propInitialVisitId ?? routeParams?.visitId ?? routeParams?.bookingId;

  const insets = useSafeAreaInsets();
  const sessionRole = sessionStore.getUser()?.role;
  const isAdminOrPmsAdmin = sessionRole === 'ADMIN' || sessionRole === 'PMS_ADMIN';
  const role = requestedRole ?? (isAdminOrPmsAdmin ? 'ADMIN' : 'STAFF');
  const allowed = hasPmsRole(sessionRole, role);
  const staffId = sessionStore.getUser()?.id;
  const [page, setPage] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>('LIST');
  const [search, setSearch] = useState(effectiveInitialSearch || '');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [propertyTypeFilter, setPropertyTypeFilter] = useState<'ALL' | PropertyVisitType>('ALL');
  const [propertyFilter, setPropertyFilter] = useState('ALL');
  const [filterMenu, setFilterMenu] = useState<FilterMenu>(null);
  const [dateRange, setDateRange] = useState<'ALL' | 'TODAY' | 'WEEK' | 'CUSTOM'>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selected, setSelected] = useState<PropertyVisitRecord | null>(null);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const dismissedInitialVisitIdRef = useRef<string | null>(null);
  const refreshSelectedRef = useRef<((record: PropertyVisitRecord) => Promise<void>) | null>(null);
  const [action, setAction] = useState<VisitAction | null>(null);
  const [actionDate, setActionDate] = useState('');
  const [actionTime, setActionTime] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [schedulePropertyId, setSchedulePropertyId] = useState(
    routeParams?.propertyId !== undefined && routeParams?.propertyId !== null
      ? String(routeParams.propertyId)
      : '',
  );
  const [schedulePropertyType, setSchedulePropertyType] = useState<PropertyVisitType>(
    String(routeParams?.propertyType ?? '').trim().toUpperCase() === 'LEASE' ? 'LEASE' : 'RENT',
  );
  const [scheduleDate, setScheduleDate] = useState(todayKey());
  const [scheduleTime, setScheduleTime] = useState(VISIT_TIMES[1]);
  const [scheduleNotes, setScheduleNotes] = useState(
    [routeParams?.customerName, routeParams?.customerPhone, routeParams?.customerEmail]
      .filter(Boolean)
      .join(' · '),
  );
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [approvalBusy, setApprovalBusy] = useState(false);
  const actionInFlight = useRef(false);
  const loader = () => allowed
    ? statusFilter === 'ALL'
      ? getPropertyVisitPage(page, PAGE_SIZE)
      : getPropertyVisitPage(page, PAGE_SIZE, statusFilter)
    : Promise.resolve(null);
  const { data, error, loading, reload } = useAsync(loader, [page, allowed, statusFilter]);
  const countsLoader = () => allowed && role === 'ADMIN'
    ? getPropertyVisitCounts()
    : Promise.resolve(null);
  const {
    data: visitCounts,
    reload: reloadVisitCounts,
  } = useAsync<PropertyVisitCounts | null>(countsLoader, [allowed, role]);
  const reloadAll = () => {
    reload();
    reloadVisitCounts();
  };
  const dismissVisitDetails = () => {
    if (effectiveInitialVisitId !== undefined && effectiveInitialVisitId !== null) {
      dismissedInitialVisitIdRef.current = String(effectiveInitialVisitId);
    }
    setSelected(null);
    setDetailError(null);
  };
  const clearFilters = () => {
    setSearch('');
    setStatusFilter('ALL');
    setPropertyTypeFilter('ALL');
    setPropertyFilter('ALL');
    setDateRange('ALL');
    setDateFrom('');
    setDateTo('');
    setPage(0);
  };

  useEffect(() => {
    if (effectiveInitialSearch) {
      setSearch(effectiveInitialSearch);
      setPage(0);
    }
  }, [effectiveInitialSearch]);

  useEffect(() => {
    if (routeParams?.propertyId !== undefined && routeParams?.propertyId !== null) {
      setSchedulePropertyId(String(routeParams.propertyId));
    }
    const incomingType = String(routeParams?.propertyType ?? '').trim().toUpperCase();
    if (incomingType === 'RENT' || incomingType === 'LEASE') {
      setSchedulePropertyType(incomingType);
    }
    const customerSummary = [
      routeParams?.customerName,
      routeParams?.customerPhone,
      routeParams?.customerEmail,
    ]
      .filter(Boolean)
      .join(' · ');
    if (customerSummary) {
      setScheduleNotes(customerSummary);
    }
  }, [
    routeParams?.propertyId,
    routeParams?.propertyType,
    routeParams?.customerName,
    routeParams?.customerPhone,
    routeParams?.customerEmail,
  ]);

  useEffect(() => {
    const initialVisitId = String(effectiveInitialVisitId ?? '');
    if (
      effectiveInitialVisitId &&
      !selected &&
      dismissedInitialVisitIdRef.current !== initialVisitId
    ) {
      getPropertyVisitDetail(effectiveInitialVisitId)
        .then(detail => {
          if (detail && dismissedInitialVisitIdRef.current !== initialVisitId) {
            setSelected(detail);
          }
        })
        .catch(() => {
          // Fall back to matching loaded records
        });
    }
  }, [effectiveInitialVisitId, selected]);

  useEffect(() => {
    const unsubscribe = pmsVisitNotificationBus.subscribe(() => {
      reload();
      if (selectedRef.current && refreshSelectedRef.current) {
        refreshSelectedRef.current(selectedRef.current);
      }
    });
    return () => {
      unsubscribe();
    };
  }, [reload]);

  const hasActiveFilters = Boolean(search.trim() || statusFilter !== 'ALL' ||
    propertyTypeFilter !== 'ALL' || propertyFilter !== 'ALL' ||
    dateRange !== 'ALL' || dateFrom || dateTo);

  const authorizedRecords = useMemo(() => {
    const records = data?.items ?? [];
    return role === 'STAFF' ? records.filter(record => isVisitAssignedToStaff(record, staffId)) : records;
  }, [data, role, staffId]);

  useEffect(() => {
    const initialVisitId = String(effectiveInitialVisitId ?? '');
    if (
      effectiveInitialVisitId &&
      authorizedRecords.length > 0 &&
      !selected &&
      dismissedInitialVisitIdRef.current !== initialVisitId
    ) {
      const match = authorizedRecords.find(
        record => String(visitId(record) ?? '') === String(effectiveInitialVisitId) ||
          String(record.id ?? '') === String(effectiveInitialVisitId) ||
          String(record.bookingId ?? '') === String(effectiveInitialVisitId),
      );
      if (match) {
        setSelected(match);
      }
    }
  }, [effectiveInitialVisitId, authorizedRecords, selected]);

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();
    const today = todayKey();
    const weekEnd = new Date();
    weekEnd.setDate(weekEnd.getDate() + 7);
    const weekEndKey = `${weekEnd.getFullYear()}-${String(weekEnd.getMonth() + 1).padStart(2, '0')}-${String(weekEnd.getDate()).padStart(2, '0')}`;
    return authorizedRecords.filter(record => {
      const date = scheduledDate(record).slice(0, 10);
      if (!visitMatchesStatusFilter(visitStatus(record), statusFilter)) return false;
      if (!visitMatchesPropertyType(visitPropertyType(record), propertyTypeFilter)) return false;
      if (propertyFilter !== 'ALL' && visitPropertyKey(record) !== propertyFilter) return false;
      if (dateRange === 'TODAY' && date !== today) return false;
      if (dateRange === 'WEEK' && (date < today || date > weekEndKey)) return false;
      if (dateFrom && isValidVisitDate(dateFrom) && date < dateFrom) return false;
      if (dateTo && isValidVisitDate(dateTo) && date > dateTo) return false;
      return visitMatchesSearch(record, query);
    });
  }, [authorizedRecords, dateFrom, dateRange, dateTo, propertyFilter, propertyTypeFilter, search, statusFilter]);

  const properties = useMemo(() => {
    const unique = new Map<string, string>();
    authorizedRecords.forEach(record => {
      const key = visitPropertyKey(record);
      if (key && key !== 'Property details unavailable') unique.set(key, getPropertyTitle(record));
    });
    return Array.from(unique.entries());
  }, [authorizedRecords]);

  const todayVisits = authorizedRecords.filter(record => scheduledDate(record).slice(0, 10) === todayKey());
  const pendingCount = visitCounts?.requested ?? authorizedRecords.filter(record => ['PENDING', 'REQUESTED'].includes(visitStatus(record))).length;
  const confirmedCount = visitCounts?.confirmed ?? authorizedRecords.filter(record => visitStatus(record) === 'CONFIRMED').length;
  const rescheduledCount = visitCounts?.rescheduled ?? authorizedRecords.filter(record => visitStatus(record) === 'RESCHEDULED').length;
  const completedCount = visitCounts?.completed ?? authorizedRecords.filter(record => visitStatus(record) === 'COMPLETED').length;
  const cancelledCount = visitCounts?.cancelled ?? authorizedRecords.filter(record => ['CANCELLED', 'REJECTED'].includes(visitStatus(record))).length;
  const pageCount = data?.totalPages ?? null;
  const hasCompleteList = !data?.isPaged || data.totalElements === authorizedRecords.length;
  const totalCount = visitCounts?.total ?? (data?.totalElements ?? authorizedRecords.length);

  const refreshSelected = async (record: PropertyVisitRecord) => {
    const id = visitId(record);
    if (id === undefined) return;
    setDetailLoading(true);
    setDetailError(null);
    try {
      const detail = await getPropertyVisitDetail(id);
      if (role === 'STAFF' && !isVisitAssignedToStaff(detail, staffId)) {
        setSelected(null);
        Alert.alert('Access denied', 'This visit is not assigned to your staff account.');
        return;
      }
      let enrichedDetail: PropertyVisitRecord = { ...record, ...detail };
      if (visitStatus(record) === 'COMPLETED' && visitStatus(detail) !== 'COMPLETED') {
        enrichedDetail = {
          ...enrichedDetail,
          status: 'COMPLETED',
          visitStatus: 'COMPLETED',
          completedAt: record.completedAt ?? new Date().toISOString(),
        };
      }
      let fb = extractFeedbackFromRecord(detail) ??
        extractFeedbackFromRecord(record) ??
        propertyVisitFeedbackStore.getFeedback(id, (detail.feedbackToken ?? record.feedbackToken) as string);

      if (!fb) {
        const token = (detail.feedbackToken ?? record.feedbackToken) as string | undefined;
        if (token) {
          try {
            const fetched = await getPmsAdminPropertyVisitFeedback(token);
            fb = extractFeedbackFromRecord(fetched);
            if (fb) {
              propertyVisitFeedbackStore.saveFeedback({ ...fb, bookingId: id, token });
            }
          } catch {
            // Ignore feedback fetch errors gracefully
          }
        }
      }

      if (fb) {
        enrichedDetail = {
          ...enrichedDetail,
          feedback: fb,
          hasFeedback: true,
          feedbackSubmitted: true,
        };
      }
      setSelected(enrichedDetail);
    } catch (requestError) {
      setDetailError(requestError instanceof Error ? requestError.message : 'Unable to load visit details.');
    } finally {
      setDetailLoading(false);
    }
  };
  refreshSelectedRef.current = refreshSelected;

  const openVisit = async (record: PropertyVisitRecord) => {
    const cachedFb = extractFeedbackFromRecord(record) ??
      propertyVisitFeedbackStore.getFeedback(visitId(record), record.feedbackToken as string);
    const initialRecord = cachedFb
      ? { ...record, feedback: cachedFb, hasFeedback: true, feedbackSubmitted: true }
      : record;
    setSelected(initialRecord);
    await refreshSelected(record);
  };

  const confirmAction = async (actionOverride?: VisitAction) => {
    const requestedAction = actionOverride ?? action;
    if (!selected || !requestedAction || actionInFlight.current) return;
    const id = visitId(selected);
    if (id === undefined) {
      setActionError('This visit does not include a booking ID.');
      return;
    }
    const currentUserRole = sessionStore.getUser()?.role;
    const isAuthorized = currentUserRole === 'ADMIN' || currentUserRole === 'STAFF' || hasPmsRole(currentUserRole, role);
    if (!isAuthorized) {
      setActionError('Your account is not authorized to update visits.');
      return;
    }
    const payload: Record<string, unknown> = {};
    const trimmedDate = actionDate.trim();
    const normalizedTime = actionTime.replace(/\s+/g, '');
    if (requestedAction === 'confirm') {
      if (!isValidVisitDate(trimmedDate) || trimmedDate < todayKey()) {
        setActionError('Enter a valid confirmed date today or later (YYYY-MM-DD).');
        return;
      }
      if (!isValidVisitTimeRange(normalizedTime)) {
        setActionError('Enter a valid 24-hour time range, for example 10:00-11:00.');
        return;
      }
      payload.confirmedVisitDate = trimmedDate;
      payload.confirmedTime = normalizedTime;
    } else if (requestedAction === 'reschedule') {
      if (!isValidVisitDate(trimmedDate) || trimmedDate < todayKey()) {
        setActionError('Enter a valid proposed date today or later (YYYY-MM-DD).');
        return;
      }
      if (!isValidVisitTimeRange(normalizedTime)) {
        setActionError('Enter a valid 24-hour time range, for example 10:00-11:00.');
        return;
      }
      if (!actionReason.trim()) {
        setActionError('A reason is required to reschedule this visit.');
        return;
      }
      payload.proposedVisitDate = trimmedDate;
      payload.proposedTime = normalizedTime;
      payload.reason = actionReason.trim();
    } else if (requestedAction === 'complete') {
      payload.status = 'COMPLETED';
      payload.visitStatus = 'COMPLETED';
      payload.completedAt = new Date().toISOString();
      const date = confirmedDate(selected) || requestedDate(selected);
      const time = confirmedTime(selected) || requestedTime(selected);
      if (date) payload.visitDate = date;
      if (time) payload.visitTime = time;
    } else if (requestedAction === 'cancel') {
      payload.status = 'CANCELLED';
      payload.visitStatus = 'CANCELLED';
      if (actionReason.trim()) payload.reason = actionReason.trim();
    }
    actionInFlight.current = true;
    setActionBusy(true);
    setActionError(null);
    try {
      await runPropertyVisitAction(id, requestedAction, payload);
      if (requestedAction === 'confirm') {
        pmsVisitNotificationBus.notifyVisitConfirmed({
          bookingId: id,
          propertyTitle: stringValue(
            selected.propertyTitle ?? (selected.property as any)?.title,
            'Property',
          ),
          customerName: stringValue(
            selected.customerName ?? (selected.customer as any)?.name,
            'Customer',
          ),
          customerId: (selected.customerId ?? (selected.customer as any)?.id) as number | string | undefined,
          confirmedDate: (payload?.confirmedVisitDate as string) ?? actionDate,
          confirmedTime: (payload?.confirmedTime as string) ?? actionTime,
        });
      } else if (requestedAction === 'complete') {
        pmsVisitNotificationBus.notifyVisitCompleted({
          bookingId: id,
          propertyTitle: stringValue(
            selected.propertyTitle ?? (selected.property as any)?.title,
            'Property',
          ),
          customerName: stringValue(
            selected.customerName ?? (selected.customer as any)?.name,
            'Customer',
          ),
          customerId: (selected.customerId ?? (selected.customer as any)?.id) as number | string | undefined,
        });
      }

      if (requestedAction === 'complete') {
        const completedRecord: PropertyVisitRecord = {
          ...selected,
          status: 'COMPLETED',
          visitStatus: 'COMPLETED',
          completedAt: new Date().toISOString(),
        };
        setSelected(completedRecord);
        selectedRef.current = completedRecord;
      } else if (requestedAction === 'confirm') {
        const confirmedRecord: PropertyVisitRecord = {
          ...selected,
          status: 'CONFIRMED',
          visitStatus: 'CONFIRMED',
          confirmedVisitDate: (payload?.confirmedVisitDate as string) ?? actionDate,
          confirmedTime: (payload?.confirmedTime as string) ?? actionTime,
        };
        setSelected(confirmedRecord);
        selectedRef.current = confirmedRecord;
      } else if (requestedAction === 'cancel') {
        const cancelledRecord: PropertyVisitRecord = {
          ...selected,
          status: 'CANCELLED',
          visitStatus: 'CANCELLED',
          cancelReason: actionReason || undefined,
        };
        setSelected(cancelledRecord);
        selectedRef.current = cancelledRecord;
      }

      setAction(null);
      setActionReason('');
      Alert.alert('Visit updated', 'The visit was updated successfully.');
      reloadAll();
      try {
        await refreshSelected(selected);
      } catch {
        // Optimistic state remains safely preserved
      }
    } catch (requestError) {
      const msg = requestError instanceof Error ? requestError.message : 'The visit could not be updated.';
      setActionError(msg);
      Alert.alert('Visit update failed', msg);
    } finally {
      actionInFlight.current = false;
      setActionBusy(false);
    }
  };

  const requestAction = (nextAction: VisitAction) => {
    if (!selected) return;
    if (!canTransitionVisit(visitStatus(selected), nextAction)) {
      setActionError('This visit status cannot be transitioned.');
      Alert.alert('Status cannot be transitioned', `This visit status cannot be transitioned to ${nextAction}.`);
      return;
    }
    if (nextAction === 'complete') {
      Alert.alert(
        'Complete this visit?',
        'Confirm that this property walkthrough has taken place. This will mark the visit as completed.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Complete visit',
            onPress: () => {
              void confirmAction('complete');
            },
          },
        ],
      );
      return;
    }
    setAction(nextAction);
    setActionError(null);
    setActionReason('');
    if (nextAction === 'confirm' || nextAction === 'reschedule') {
      const date = confirmedDate(selected) || requestedDate(selected);
      const time = confirmedTime(selected) || requestedTime(selected);
      const rawDate = date ? date.slice(0, 10) : '';
      const initialDate = rawDate && rawDate >= todayKey() ? rawDate : todayKey();
      const cleanTime = (time || '').replace(/\s+/g, '');
      setActionDate(initialDate);
      setActionTime(isValidVisitTimeRange(cleanTime) ? cleanTime : '10:00-11:00');
    }
  };



  const inviteTenantFromVisit = () => {
    if (!selected) return;
    const prefill = getVisitInvitationPrefill(selected);
    const bookingId = prefill.propertyVisitBookingId ?? visitId(selected) ?? (selected as any).bookingId ?? (selected as any).id;
    const customer = typeof selected.customer === 'object' && selected.customer ? selected.customer as any : undefined;
    const property = typeof selected.property === 'object' && selected.property ? selected.property as any : undefined;
    const fullPrefill: VisitInvitationPrefill = {
      ...prefill,
      recipientName: prefill.recipientName || getCustomerName(selected) || customer?.name,
      recipientEmail: prefill.recipientEmail || (selected as any).customerEmail || customer?.email,
      recipientMobile: prefill.recipientMobile || (selected as any).customerPhone || (selected as any).customerMobile || customer?.phone || customer?.mobileNumber,
      propertyId: prefill.propertyId ?? (selected as any).propertyId ?? property?.id,
      propertyType: prefill.propertyType ?? (String((selected as any).propertyType ?? '').toUpperCase().includes('LEASE') ? 'LEASE' : 'RENT'),
      propertyVisitBookingId: bookingId,
    };

    // Dismiss the visit details modal first so the screen transitions cleanly
    dismissVisitDetails();
    setAction(null);

    if (onInviteTenant) {
      onInviteTenant(fullPrefill);
    } else if (navigation?.navigate) {
      navigation.navigate('AdminInvitations', fullPrefill);
    }
  };

  const approveTenancyApplication = async () => {
    if (!selected || role !== 'ADMIN') return;
    const applicationId = getVisitInvitationPrefill(selected).tenantApplicationId;
    if (typeof applicationId !== 'string' && typeof applicationId !== 'number') {
      Alert.alert('Application unavailable', 'This completed visit is not linked to a tenant application.');
      return;
    }
    Alert.alert(
      'Approve tenant application?',
      'Approval starts the tenant onboarding and KYC process.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Approve application',
          onPress: async () => {
            setApprovalBusy(true);
            setDetailError(null);
            try {
              await runPmsAdminAction('applications', applicationId, 'approve', {
                internalNotes: 'Property visit completed and application approved.',
                reason: 'Property visit approved, eligible for tenancy.',
              });
              Alert.alert('Application approved', 'Tenant onboarding has been initiated.');
              await refreshSelected(selected);
              reloadAll();
            } catch (requestError) {
              setDetailError(requestError instanceof Error
                ? requestError.message
                : 'The tenant application could not be approved.');
            } finally {
              setApprovalBusy(false);
            }
          },
        },
      ],
    );
  };

  const scheduleVisit = async () => {
    const propertyId = Number(schedulePropertyId.trim());
    if (!Number.isSafeInteger(propertyId) || propertyId <= 0) {
      Alert.alert('Property ID required', 'Enter a valid positive property ID.');
      return;
    }
    if (!isValidVisitDate(scheduleDate) || scheduleDate < todayKey()) {
      Alert.alert('Visit date required', 'Choose a valid date today or later (YYYY-MM-DD).');
      return;
    }
    if (!isValidVisitTimeRange(scheduleTime)) {
      Alert.alert('Visit time required', 'Choose a valid 24-hour time range.');
      return;
    }
    setScheduleBusy(true);
    try {
      await createPropertyVisit({
        propertyId,
        propertyType: schedulePropertyType,
        preferredVisitDate: scheduleDate,
        preferredTime: scheduleTime,
        visitNotes: scheduleNotes.trim() || undefined,
      });
      setScheduleOpen(false);
      setSchedulePropertyId('');
      setScheduleNotes('');
      Alert.alert('Visit scheduled', 'The property visit booking was created successfully.');
      if (page !== 0) setPage(0);
      reloadAll();
    } catch (requestError: any) {
      const msg = requestError instanceof Error ? requestError.message : String(requestError ?? 'The API request failed.');
      const isForbidden = msg.toLowerCase().includes('forbidden') || requestError?.status === 403;
      Alert.alert(
        'Visit could not be scheduled',
        isForbidden
          ? 'Property visits must be booked by the customer using their customer account. To invite this customer to apply for this property, use "Invite Tenant" under Tenant Invitations or Enquiries.'
          : msg,
      );
    } finally {
      setScheduleBusy(false);
    }
  };

  const exportVisitsPdf = async () => {
    const pdfPath = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/property-visits-${Date.now()}.pdf`;
    const rows = filteredRecords.map(record => ({
      id: String(visitId(record) ?? '—'),
      status: visitStatus(record).replace(/_/g, ' '),
      property: getPropertyTitle(record),
      customer: getCustomerName(record),
      location: getLocation(record),
      date: `${displayVisitDate(confirmedDate(record) || requestedDate(record))} · ${confirmedTime(record) || requestedTime(record) || 'Time unavailable'
        }`,
    }));
    setExportBusy(true);
    try {
      await ReactNativeBlobUtil.fs.writeFile(pdfPath, createPropertyVisitsPdf(rows), 'utf8');
      const [savedFile] = await saveDocuments({
        sourceUris: [encodeURI(`file://${pdfPath}`)],
        fileName: 'property-visits.pdf',
        mimeType: 'application/pdf',
        copy: true,
      });
      if (savedFile.error) throw new Error(savedFile.error);
      Alert.alert('PDF exported', `${savedFile.name || 'property-visits.pdf'} was saved.`);
    } catch (exportError) {
      Alert.alert(
        'PDF export failed',
        exportError instanceof Error ? exportError.message : 'Unable to save the property visits PDF.',
      );
    } finally {
      setExportBusy(false);
      try {
        if (await ReactNativeBlobUtil.fs.exists(pdfPath)) {
          await ReactNativeBlobUtil.fs.unlink(pdfPath);
        }
      } catch (cleanupError) {
        Alert.alert(
          'Temporary file cleanup failed',
          cleanupError instanceof Error ? cleanupError.message : 'Unable to remove the temporary PDF.',
        );
      }
    }
  };

  const selectDateRange = (range: 'ALL' | 'TODAY' | 'WEEK' | 'CUSTOM') => {
    setDateRange(range);
    if (range !== 'CUSTOM') {
      setDateFrom('');
      setDateTo('');
    }
    setFilterMenu(null);
  };

  const renderActions = () => {
    if (!selected) return null;
    const actions: { key: VisitAction; label: string; variant: 'primary' | 'outline' }[] = [
      { key: 'confirm', label: 'Confirm visit', variant: 'primary' },
      { key: 'reschedule', label: 'Reschedule', variant: 'outline' },
      { key: 'complete', label: 'Complete visit', variant: 'outline' },
      { key: 'cancel', label: 'Cancel visit', variant: 'outline' },
    ];
    return (
      <View style={styles.detailActions}>
        {actions.filter(item => canTransitionVisit(visitStatus(selected), item.key)).map(item => (
          <Button
            key={item.key}
            label={actionBusy ? `${item.label}…` : item.label}
            variant={item.variant}
            fullWidth={false}
            loading={actionBusy}
            disabled={actionBusy || approvalBusy}
            style={styles.actionButton}
            onPress={() => requestAction(item.key)}
          />
        ))}
        {role === 'ADMIN' && visitStatus(selected) === 'COMPLETED' &&
          getVisitInvitationPrefill(selected).tenantApplicationId !== undefined ? (
          <Button
            label={approvalBusy ? 'Approving…' : 'Approve Application'}
            variant="primary"
            fullWidth={false}
            loading={approvalBusy}
            disabled={approvalBusy || actionBusy}
            style={styles.actionButton}
            onPress={approveTenancyApplication}
          />
        ) : null}
        {role === 'ADMIN' && isAdminOrPmsAdmin && visitStatus(selected) !== 'CANCELLED' && (onInviteTenant || navigation) ? (
          <Button
            label="Invite Tenant"
            variant="outline"
            fullWidth={false}
            disabled={actionBusy || approvalBusy}
            style={styles.actionButton}
            onPress={inviteTenantFromVisit}
          />
        ) : null}
      </View>
    );
  };

  if (!allowed) {
    return (
      <Screen>
        <SectionHeader title="Access restricted" subtitle={`Sign in with an authorized ${role.toLowerCase()} account to view property visits.`} />
      </Screen>
    );
  }
  if (loading && !data) return <Screen><LoadingView label={`Loading ${role.toLowerCase()} visits…`} /></Screen>;
  if (error && !data) return <Screen><ErrorView error={error} onRetry={reload} /></Screen>;

  return (
    <View style={{ flex: 1, backgroundColor: '#F5F7FB' }}>
      {/* Modern iOS/Android Hero Header */}
      <View style={[styles.heroHeader, { paddingTop: Math.max(insets.top + 8, 20) }]}>
        <View style={styles.heroTopRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="caption" color={colors.muted} style={styles.heroEyebrow}>
              VISITS &amp; SCHEDULE
            </AppText>
            <View style={styles.titleTextRow}>
              <AppText variant="h2" color={colors.ink} style={styles.titleText}>
                {role === 'ADMIN' ? 'Property Visits' : 'My Visit Schedule'}
              </AppText>
              {totalCount !== null ? (
                <View style={styles.totalBadge}>
                  <AppText variant="caption" color={visitPalette.navy} style={styles.totalBadgeText}>
                    {totalCount}
                  </AppText>
                </View>
              ) : null}
            </View>
          </View>
          <View style={styles.heroIconActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh property visits"
              onPress={reloadAll}
              disabled={loading}
              style={[styles.heroIconBtn, loading && styles.refreshButtonDisabled]}>
              <Icon name="refresh" size={16} color={colors.ink} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Export visits PDF"
              onPress={exportVisitsPdf}
              disabled={exportBusy}
              style={[styles.heroIconBtn, exportBusy && styles.refreshButtonDisabled]}>
              <Icon name="fileText" size={16} color={colors.ink} />
            </Pressable>
          </View>
        </View>

        {role === 'ADMIN' ? (
          <View style={styles.heroQuickActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setScheduleOpen(true)}
              style={styles.heroPrimaryBtn}>
              <Icon name="plus" size={15} color="#FFFFFF" />
              <AppText variant="caption" color="#FFFFFF" style={{ fontWeight: '800' }}>
                Schedule Visit
              </AppText>
            </Pressable>
            {isAdminOrPmsAdmin && (onInviteTenant || navigation) ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (onInviteTenant) {
                    onInviteTenant();
                  } else if (navigation?.navigate) {
                    navigation.navigate('AdminInvitations', { openCreate: true });
                  }
                }}
                style={styles.heroGhostBtn}>
                <Icon name="user" size={14} color={colors.ink} />
                <AppText variant="caption" color={colors.ink} style={{ fontWeight: '700' }}>
                  Invite Tenant
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      <Screen
        padded={false}
        contentContainerStyle={[
          styles.screenContent,
          { paddingHorizontal: spacing.md, paddingTop: spacing.md },
        ]}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reloadAll} tintColor={visitPalette.blue} />}>
        <NetworkBanner />
        {error ? <ErrorView error={error} onRetry={reload} /> : null}

        {/* Clean Search Bar */}
        <View style={styles.searchBox}>
          <Icon name="search" size={18} color={colors.muted} />
          <TextInput
            value={search}
            onChangeText={value => { setSearch(value); setPage(0); }}
            placeholder="Search booking ID, customer, property, phone…"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Search visits by booking ID, customer, phone, property, or visit notes"
            style={styles.searchInput}
          />
          {search ? (
            <Pressable onPress={() => { setSearch(''); setPage(0); }} hitSlop={8}>
              <Icon name="x" size={16} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>

        {/* Sleek Horizontal Status Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.statusTabsScroll}>
          {role === 'ADMIN' ? (
            <>
              <Pressable
                onPress={() => { setStatusFilter('ALL'); setPage(0); }}
                style={[styles.statusTabPill, statusFilter === 'ALL' && styles.statusTabPillActive]}>
                <AppText variant="caption" color={statusFilter === 'ALL' ? '#FFFFFF' : colors.ink} style={{ fontWeight: '700' }}>
                  All ({totalCount ?? 0})
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => { setStatusFilter(statusFilter === 'REQUESTED' ? 'ALL' : 'REQUESTED'); setPage(0); }}
                style={[styles.statusTabPill, statusFilter === 'REQUESTED' && styles.statusTabPillActive]}>
                <AppText variant="caption" color={statusFilter === 'REQUESTED' ? '#FFFFFF' : '#E87500'} style={{ fontWeight: '700' }}>
                  Pending ({pendingCount ?? 0})
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => { setStatusFilter(statusFilter === 'CONFIRMED' ? 'ALL' : 'CONFIRMED'); setPage(0); }}
                style={[styles.statusTabPill, statusFilter === 'CONFIRMED' && styles.statusTabPillActive]}>
                <AppText variant="caption" color={statusFilter === 'CONFIRMED' ? '#FFFFFF' : '#1769E0'} style={{ fontWeight: '700' }}>
                  Confirmed ({confirmedCount ?? 0})
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => { setStatusFilter(statusFilter === 'RESCHEDULED' ? 'ALL' : 'RESCHEDULED'); setPage(0); }}
                style={[styles.statusTabPill, statusFilter === 'RESCHEDULED' && styles.statusTabPillActive]}>
                <AppText variant="caption" color={statusFilter === 'RESCHEDULED' ? '#FFFFFF' : '#8B45CC'} style={{ fontWeight: '700' }}>
                  Rescheduled ({rescheduledCount ?? 0})
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => { setStatusFilter(statusFilter === 'COMPLETED' ? 'ALL' : 'COMPLETED'); setPage(0); }}
                style={[styles.statusTabPill, statusFilter === 'COMPLETED' && styles.statusTabPillActive]}>
                <AppText variant="caption" color={statusFilter === 'COMPLETED' ? '#FFFFFF' : '#119652'} style={{ fontWeight: '700' }}>
                  Completed ({completedCount ?? 0})
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => { setStatusFilter(statusFilter === 'CANCELLED' ? 'ALL' : 'CANCELLED'); setPage(0); }}
                style={[styles.statusTabPill, statusFilter === 'CANCELLED' && styles.statusTabPillActive]}>
                <AppText variant="caption" color={statusFilter === 'CANCELLED' ? '#FFFFFF' : '#DC263B'} style={{ fontWeight: '700' }}>
                  Cancelled ({cancelledCount ?? 0})
                </AppText>
              </Pressable>
            </>
          ) : (
            <>
              <Pressable
                onPress={() => { setStatusFilter('ALL'); setPage(0); }}
                style={[styles.statusTabPill, statusFilter === 'ALL' && styles.statusTabPillActive]}>
                <AppText variant="caption" color={statusFilter === 'ALL' ? '#FFFFFF' : colors.ink} style={{ fontWeight: '700' }}>
                  All ({authorizedRecords.length})
                </AppText>
              </Pressable>
              <View style={styles.statusTabPill}>
                <AppText variant="caption" color={colors.ink} style={{ fontWeight: '700' }}>
                  Today ({todayVisits.length})
                </AppText>
              </View>
              <View style={styles.statusTabPill}>
                <AppText variant="caption" color="#1769E0" style={{ fontWeight: '700' }}>
                  Upcoming ({authorizedRecords.filter(upcoming).length})
                </AppText>
              </View>
              <Pressable
                onPress={() => { setStatusFilter(statusFilter === 'REQUESTED' ? 'ALL' : 'REQUESTED'); setPage(0); }}
                style={[styles.statusTabPill, statusFilter === 'REQUESTED' && styles.statusTabPillActive]}>
                <AppText variant="caption" color={statusFilter === 'REQUESTED' ? '#FFFFFF' : '#E87500'} style={{ fontWeight: '700' }}>
                  Pending ({pendingCount ?? 0})
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => { setStatusFilter(statusFilter === 'COMPLETED' ? 'ALL' : 'COMPLETED'); setPage(0); }}
                style={[styles.statusTabPill, statusFilter === 'COMPLETED' && styles.statusTabPillActive]}>
                <AppText variant="caption" color={statusFilter === 'COMPLETED' ? '#FFFFFF' : '#119652'} style={{ fontWeight: '700' }}>
                  Completed ({completedCount ?? 0})
                </AppText>
              </Pressable>
            </>
          )}
        </ScrollView>

        {visitCounts?.errors.length ? (
          <AppText variant="caption" color={colors.error} style={styles.countErrors}>
            Some visit counts could not be loaded: {visitCounts.errors.join(' · ')}
          </AppText>
        ) : null}

        {/* Compact 1-Row View & Filter Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.compactFilterStrip}>
          <View style={styles.toolbar}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: viewMode === 'LIST' }}
              onPress={() => setViewMode('LIST')}
              style={[styles.toggle, viewMode === 'LIST' && styles.toggleActive]}>
              <AppText variant="caption" color={visitPalette.text} style={{ fontWeight: viewMode === 'LIST' ? '700' : '500' }}>List</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: viewMode === 'SCHEDULE' }}
              onPress={() => setViewMode('SCHEDULE')}
              style={[styles.toggle, viewMode === 'SCHEDULE' && styles.toggleActive]}>
              <AppText variant="caption" color={visitPalette.text} style={{ fontWeight: viewMode === 'SCHEDULE' ? '700' : '500' }}>Schedule</AppText>
            </Pressable>
          </View>

          {PROPERTY_TYPE_FILTERS.map(type => (
            <Pressable
              key={type}
              accessibilityRole="button"
              accessibilityLabel={`Filter visits by property type ${type === 'ALL' ? 'all' : type}`}
              accessibilityState={{ selected: propertyTypeFilter === type }}
              onPress={() => {
                setPropertyTypeFilter(type);
                setPage(0);
              }}
              style={[styles.compactPill, propertyTypeFilter === type && styles.compactPillActive]}>
              <AppText
                variant="caption"
                color={propertyTypeFilter === type ? visitPalette.navy : visitPalette.text}
                style={{ fontWeight: propertyTypeFilter === type ? '700' : '600' }}>
                {type === 'ALL' ? 'All Types' : type}
              </AppText>
            </Pressable>
          ))}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Filter by property"
            onPress={() => setFilterMenu('property')}
            style={[styles.compactPill, propertyFilter !== 'ALL' && styles.compactPillActive]}>
            <Icon name="building" size={13} color={propertyFilter !== 'ALL' ? visitPalette.navy : colors.muted} />
            <AppText variant="caption" color={propertyFilter !== 'ALL' ? visitPalette.navy : visitPalette.text} numberOfLines={1} style={{ fontWeight: '600', maxWidth: 120 }}>
              {propertyFilter === 'ALL'
                ? 'Property'
                : properties.find(([key]) => key === propertyFilter)?.[1] ?? propertyFilter}
            </AppText>
            <Icon name="chevronDown" size={12} color={colors.muted} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Filter by date range"
            onPress={() => setFilterMenu('date')}
            style={[styles.compactPill, dateRange !== 'ALL' && styles.compactPillActive]}>
            <Icon name="calendar" size={13} color={dateRange !== 'ALL' ? visitPalette.navy : colors.muted} />
            <AppText variant="caption" color={dateRange !== 'ALL' ? visitPalette.navy : visitPalette.text} numberOfLines={1} style={{ fontWeight: '600' }}>
              {dateRange === 'ALL' ? 'Date' : dateRange === 'TODAY' ? 'Today' : dateRange === 'WEEK' ? '7 Days' : 'Custom'}
            </AppText>
            <Icon name="chevronDown" size={12} color={colors.muted} />
          </Pressable>

          {hasActiveFilters ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear all active filters"
              onPress={clearFilters}
              style={styles.clearFiltersBtn}>
              <Icon name="x" size={13} color="#C92A36" />
              <AppText variant="caption" color="#C92A36" style={styles.clearFiltersText}>Reset</AppText>
            </Pressable>
          ) : null}
        </ScrollView>

        {dateRange === 'CUSTOM' ? (
          <Card style={{ marginBottom: spacing.sm, padding: spacing.sm }}>
            <View style={styles.dateFilters}>
              <View style={styles.dateField}>
                <TextField label="From date" value={dateFrom} onChangeText={setDateFrom} placeholder="YYYY-MM-DD" />
              </View>
              <View style={styles.dateField}>
                <TextField label="To date" value={dateTo} onChangeText={setDateTo} placeholder="YYYY-MM-DD" />
              </View>
            </View>
            {(dateFrom && !isValidVisitDate(dateFrom)) || (dateTo && !isValidVisitDate(dateTo)) ? (
              <AppText variant="caption" color={colors.error} style={styles.dateError}>
                Enter date filters using YYYY-MM-DD.
              </AppText>
            ) : dateFrom && dateTo && dateFrom > dateTo ? (
              <AppText variant="caption" color={colors.error} style={styles.dateError}>
                The start date must be on or before the end date.
              </AppText>
            ) : null}
          </Card>
        ) : null}
      {filteredRecords.length === 0 ? (
        <EmptyView
          title={authorizedRecords.length ? 'No matching visits' : 'No visits found'}
          message={authorizedRecords.length ? 'Adjust the search or filters to see other visits.' : 'Visits authorized for this account will appear here.'}
          icon="calendar"
        />
      ) : (
        viewMode === 'LIST'
          ? filteredRecords.map((record, index) => (
            <VisitCard key={String(visitId(record) ?? index)} record={record} onPress={() => { openVisit(record); }} />
          ))
          : Object.entries(filteredRecords.reduce<Record<string, PropertyVisitRecord[]>>((groups, record) => {
            const date = scheduledDate(record).slice(0, 10) || 'Date unavailable';
            groups[date] = [...(groups[date] ?? []), record];
            return groups;
          }, {})).sort(([first], [second]) => first.localeCompare(second)).map(([date, records]) => (
            <View key={date} style={styles.scheduleGroup}>
              <AppText variant="h3" style={styles.scheduleDate}>{date}</AppText>
              {records.map((record, index) => (
                <VisitCard key={String(visitId(record) ?? `${date}-${index}`)} record={record} onPress={() => { openVisit(record); }} />
              ))}
            </View>
          ))
      )}

      <View style={styles.pagination}>
        <Button
          label="Previous"
          variant="outline"
          fullWidth={false}
          disabled={loading || page <= 0}
          onPress={() => setPage(current => Math.max(0, current - 1))}
        />
        <AppText variant="caption" color={colors.muted}>
          Page {page + 1}{pageCount ? ` of ${pageCount}` : ''}
        </AppText>
        <Button
          label="Next"
          variant="outline"
          fullWidth={false}
          disabled={loading || (pageCount !== null && page + 1 >= pageCount) ||
            (pageCount === null && (data?.items.length ?? 0) < PAGE_SIZE)}
          onPress={() => setPage(current => current + 1)}
        />
      </View>
      </Screen>

      <Modal
        visible={filterMenu !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterMenu(null)}>
        <View style={styles.actionOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setFilterMenu(null)} />
          <View style={styles.actionSheet}>
            <View style={styles.detailHeader}>
              <AppText variant="h2">
                {filterMenu === 'property' ? 'Filter by property' : 'Filter by date'}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close filters"
                onPress={() => setFilterMenu(null)}
                style={styles.closeButton}>
                <Icon name="x" size={20} color={visitPalette.text} />
              </Pressable>
            </View>
            <ScrollView style={styles.filterOptions}>
              {filterMenu === 'property' ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: propertyFilter === 'ALL' }}
                    onPress={() => {
                      setPropertyFilter('ALL');
                      setFilterMenu(null);
                    }}
                    style={styles.filterOption}>
                    <AppText variant="label" color={visitPalette.text}>All Properties</AppText>
                    {propertyFilter === 'ALL' ? <Icon name="check" size={18} color={visitPalette.navy} /> : null}
                  </Pressable>
                  {properties.map(([key, title]) => (
                    <Pressable
                      key={key}
                      accessibilityRole="button"
                      accessibilityState={{ selected: propertyFilter === key }}
                      onPress={() => {
                        setPropertyFilter(key);
                        setFilterMenu(null);
                      }}
                      style={styles.filterOption}>
                      <AppText variant="label" color={visitPalette.text}>{title}</AppText>
                      {propertyFilter === key ? <Icon name="check" size={18} color={visitPalette.navy} /> : null}
                    </Pressable>
                  ))}
                </>
              ) : null}
              {filterMenu === 'date' ? (
                [
                  { value: 'ALL' as const, label: 'All dates' },
                  { value: 'TODAY' as const, label: 'Today' },
                  { value: 'WEEK' as const, label: 'Next 7 days' },
                  { value: 'CUSTOM' as const, label: 'Custom date range' },
                ].map(item => (
                  <Pressable
                    key={item.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: dateRange === item.value }}
                    onPress={() => selectDateRange(item.value)}
                    style={styles.filterOption}>
                    <AppText variant="label" color={visitPalette.text}>{item.label}</AppText>
                    {dateRange === item.value ? <Icon name="check" size={18} color={visitPalette.navy} /> : null}
                  </Pressable>
                ))
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={scheduleOpen}
        transparent
        animationType="slide"
        onRequestClose={() => { if (!scheduleBusy) setScheduleOpen(false); }}>
        <View style={styles.actionOverlay}>
          <View style={[styles.actionSheet, { paddingBottom: Math.max(insets.bottom + 12, spacing.lg) }]}>
            <ScrollView style={styles.scheduleScroll} keyboardShouldPersistTaps="handled">
              <View style={styles.detailHeader}>
                <AppText variant="h2">Schedule property visit</AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close schedule visit"
                  disabled={scheduleBusy}
                  onPress={() => setScheduleOpen(false)}
                  style={styles.closeButton}>
                  <Icon name="x" size={20} color={visitPalette.text} />
                </Pressable>
              </View>
              <AppText variant="caption" color={colors.muted} style={styles.actionHint}>
                Create a visit booking for a RENT or LEASE property.
              </AppText>
              <TextField
                label="Property ID"
                value={schedulePropertyId}
                onChangeText={setSchedulePropertyId}
                placeholder="e.g. 10053"
                keyboardType="number-pad"
                required
              />
              <View style={styles.typeChoices}>
                {(['RENT', 'LEASE'] as const).map(type => (
                  <Pressable
                    key={type}
                    accessibilityRole="button"
                    accessibilityState={{ selected: schedulePropertyType === type }}
                    onPress={() => setSchedulePropertyType(type)}
                    style={[styles.typeChoice, schedulePropertyType === type && styles.typeChoiceActive]}>
                    <AppText variant="label" color={schedulePropertyType === type ? colors.white : visitPalette.text}>
                      {type === 'RENT' ? 'Rental' : 'Lease'}
                    </AppText>
                  </Pressable>
                ))}
              </View>
              <TextField
                label="Preferred visit date"
                value={scheduleDate}
                onChangeText={setScheduleDate}
                placeholder="YYYY-MM-DD"
                keyboardType="numbers-and-punctuation"
                required
              />
              <TextField
                label="Preferred time range"
                value={scheduleTime}
                onChangeText={setScheduleTime}
                placeholder="10:00-11:00"
                keyboardType="numbers-and-punctuation"
                required
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.timeOptions}>
                {VISIT_TIMES.map(time => (
                  <Pressable
                    key={time}
                    accessibilityRole="button"
                    accessibilityState={{ selected: scheduleTime === time }}
                    onPress={() => setScheduleTime(time)}
                    style={[styles.timeOption, scheduleTime === time && styles.timeOptionActive]}>
                    <AppText variant="caption" color={scheduleTime === time ? colors.white : visitPalette.text}>
                      {time}
                    </AppText>
                  </Pressable>
                ))}
              </ScrollView>
              <TextField
                label="Visit notes (optional)"
                value={scheduleNotes}
                onChangeText={setScheduleNotes}
                placeholder="Add any details for the visit"
                multiline
              />
              <View style={styles.actionSheetButtons}>
                <Button
                  label="Cancel"
                  variant="outline"
                  fullWidth={false}
                  disabled={scheduleBusy}
                  onPress={() => setScheduleOpen(false)}
                />
                <Button
                  label={scheduleBusy ? 'Scheduling…' : 'Schedule Visit'}
                  fullWidth={false}
                  loading={scheduleBusy}
                  disabled={scheduleBusy}
                  onPress={scheduleVisit}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={selected !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => {
          if (action !== null) {
            if (!actionBusy) setAction(null);
            return;
          }
          if (!actionBusy) {
            dismissVisitDetails();
          }
        }}>
        <View style={{ flex: 1 }}>
        <Screen refreshControl={
          <RefreshControl
            refreshing={detailLoading}
            onRefresh={() => { if (selected) refreshSelected(selected); }}
            tintColor={visitPalette.blue}
          />
        }>
          <View style={styles.detailHeader}>
            <AppText variant="h2">Visit details</AppText>
            <Pressable
              onPress={() => {
                if (!actionBusy) dismissVisitDetails();
              }}
              disabled={actionBusy}
              accessibilityRole="button"
              accessibilityLabel="Close visit details"
              style={styles.closeButton}>
              <Icon name="x" size={20} color={visitPalette.text} />
            </Pressable>
          </View>
          {detailError ? <ErrorView error={detailError} onRetry={() => selected && refreshSelected(selected)} /> : null}
          {detailLoading && !selected ? <LoadingView label="Loading visit details…" /> : null}
          {selected ? (
            <>
              <VisitStatus status={visitStatus(selected)} />
              {getImage(selected) ? (
                <RemoteImage uri={getImage(selected)} alt={getPropertyTitle(selected)} aspectRatio={1.7} style={styles.detailImage} />
              ) : null}
              {mediaItems(selected).length > 1 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.gallery}>
                  {mediaItems(selected).map((media, index) => {
                    const uri = mediaUrl(media);
                    return uri ? (
                      <RemoteImage key={String(media.id ?? index)} uri={uri} alt={`Property image ${index + 1}`} aspectRatio={1} style={styles.galleryImage} />
                    ) : null;
                  })}
                </ScrollView>
              ) : null}
              <DetailSection title="Customer information">
                <DetailRow label="Name" value={getCustomerName(selected)} />
                <DetailRow label="Phone" value={stringValue(recordValue(selected, 'mobileNumber', 'customerPhone', 'phone') ?? nestedValue(selected, 'customer', 'mobileNumber', 'phone', 'mobile'))} />
                <DetailRow label="Email" value={stringValue(recordValue(selected, 'email', 'customerEmail') ?? nestedValue(selected, 'customer', 'email'))} />
                <DetailRow label="Booking reference" value={visitReference(selected)} />
              </DetailSection>
              <DetailSection title="Property details">
                <DetailRow label="Property" value={getPropertyTitle(selected)} />
                <DetailRow label="Address" value={stringValue(recordValue(selected, 'propertyAddress', 'address') ?? nestedValue(selected, 'property', 'propertyAddress', 'address', 'location') ?? getLocation(selected))} />
                <DetailRow label="Property ID" value={stringValue(recordValue(selected, 'propertyId') ?? nestedValue(selected, 'property', 'id'))} />
                <DetailRow label="Type" value={stringValue(recordValue(selected, 'propertyType') ?? nestedValue(selected, 'property', 'propertyType'))} />
              </DetailSection>
              <DetailSection title="Requested visit">
                <DetailRow label="Date" value={requestedDate(selected)} />
                <DetailRow label="Time" value={requestedTime(selected)} />
                <DetailRow label="Notes" value={stringValue(recordValue(selected, 'visitNotes', 'notes'))} />
              </DetailSection>
              <DetailSection title="Confirmed visit">
                <DetailRow label="Date" value={confirmedDate(selected)} />
                <DetailRow label="Time" value={confirmedTime(selected)} />
                <DetailRow label="Reschedule reason" value={stringValue(recordValue(selected, 'rescheduleReason'))} />
              </DetailSection>
              <DetailSection title="Assigned staff">
                <DetailRow label="Name" value={stringValue(recordValue(selected, 'assignedStaffName') ?? nestedValue(selected, 'assignedStaff', 'name', 'fullName') ?? nestedValue(selected, 'staff', 'name', 'fullName'))} />
                <DetailRow label="Email" value={stringValue(recordValue(selected, 'assignedStaffEmail') ?? nestedValue(selected, 'assignedStaff', 'email') ?? nestedValue(selected, 'staff', 'email'))} />
              </DetailSection>
              <DetailSection title="Visit timeline">
                {timeline(selected).length ? timeline(selected).map((item, index) => (
                  <View key={`${item.label}-${index}`} style={styles.timelineItem}>
                    <View style={styles.timelineMarker}>
                      <View style={styles.timelineDot} />
                      {index < timeline(selected).length - 1 ? <View style={styles.timelineLine} /> : null}
                    </View>
                    <View style={styles.timelineCopy}>
                      <AppText variant="label">{item.label}</AppText>
                      {item.date ? <AppText variant="caption" color={colors.muted}>{item.date}</AppText> : null}
                    </View>
                  </View>
                )) : <AppText variant="caption" color={colors.muted}>No status history was provided.</AppText>}
              </DetailSection>
              <DetailSection title="Feedback">
                {(() => {
                  const fb = extractFeedbackFromRecord(selected) ??
                    propertyVisitFeedbackStore.getFeedback(visitId(selected), selected.feedbackToken as string);

                  if (fb && (fb.rating !== undefined || fb.comments !== undefined || fb.wantsToProceed !== undefined)) {
                    return (
                      <View style={styles.feedbackCard}>
                        {/* Rating row */}
                        <View style={styles.feedbackRatingRow}>
                          <View style={styles.ratingStarsWrap}>
                            {[1, 2, 3, 4, 5].map(star => {
                              const filled = star <= (fb.rating ?? 0);
                              return (
                                <Icon
                                  key={star}
                                  name="star"
                                  size={18}
                                  color={filled ? '#D97706' : '#CBD5E1'}
                                  fill={filled ? '#F59E0B' : 'none'}
                                  strokeWidth={1.5}
                                />
                              );
                            })}
                            <AppText variant="label" style={styles.ratingScoreText}>
                              {fb.rating ? `${fb.rating} / 5` : 'Not rated'}
                            </AppText>
                          </View>
                          {fb.wantsToProceed !== undefined ? (
                            <View style={[
                              styles.proceedBadge,
                              { backgroundColor: fb.wantsToProceed ? '#FDF2F2' : '#FEE2E2' },
                            ]}>
                              <AppText
                                variant="caption"
                                color={fb.wantsToProceed ? '#940106' : '#991B1B'}
                                style={styles.proceedBadgeText}
                              >
                                {fb.wantsToProceed ? 'Interested in property' : 'Not proceeding'}
                              </AppText>
                            </View>
                          ) : null}
                        </View>

                        {/* Customer Comments */}
                        <View style={styles.feedbackCommentsWrap}>
                          <AppText variant="caption" color={colors.muted} style={styles.feedbackCommentsLabel}>
                            Customer Comments
                          </AppText>
                          <AppText variant="body" style={styles.feedbackCommentsBody}>
                            {fb.comments && fb.comments.trim()
                              ? fb.comments.trim()
                              : 'No written comments provided.'}
                          </AppText>
                        </View>

                        {/* Submission Date */}
                        {fb.submittedAt ? (
                          <AppText variant="caption" color={colors.muted} style={styles.feedbackDateText}>
                            Submitted on {displayVisitDate(fb.submittedAt)}
                          </AppText>
                        ) : null}
                      </View>
                    );
                  }

                  const hasSubmitted = selected.hasFeedback === true ||
                    (selected as any).feedbackSubmitted === true ||
                    (typeof (selected as any).feedbackStatus === 'string' &&
                      (selected as any).feedbackStatus.toUpperCase() === 'SUBMITTED');

                  return (
                    <AppText variant="caption" color={colors.muted}>
                      {hasSubmitted
                        ? 'Feedback has been submitted by customer.'
                        : 'No feedback has been submitted for this visit yet.'}
                    </AppText>
                  );
                })()}
              </DetailSection>
              {actionError ? (
                <AppText color={colors.error} style={styles.actionError}>{actionError}</AppText>
              ) : null}
              {renderActions()}
            </>
          ) : null}
        </Screen>

        {action !== null && (action === 'confirm' || action === 'reschedule') ? (
          <View style={[StyleSheet.absoluteFill, styles.actionOverlay, { zIndex: 999 }]}>
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={{ width: '100%', maxHeight: '90%' }}>
              <View style={[styles.actionSheet, { maxHeight: '100%', paddingBottom: Math.max(insets.bottom + 8, spacing.md) }]}>
                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                  bounces={false}>
                  <AppText variant="h2">{action === 'confirm' ? 'Confirm visit' : 'Reschedule visit'}</AppText>
                  <AppText variant="caption" color={colors.muted} style={styles.actionHint}>
                    Use YYYY-MM-DD for the date and a 24-hour time range, such as 10:00-11:00.
                  </AppText>
                  <TextField
                    label={action === 'confirm' ? 'Confirmed visit date' : 'Proposed visit date'}
                    value={actionDate}
                    onChangeText={setActionDate}
                    placeholder="YYYY-MM-DD"
                    keyboardType="numbers-and-punctuation"
                    editable={!actionBusy}
                    required
                  />
                  <TextField
                    label={action === 'confirm' ? 'Confirmed visit time' : 'Proposed time'}
                    value={actionTime}
                    onChangeText={setActionTime}
                    placeholder="10:00-11:00"
                    keyboardType="numbers-and-punctuation"
                    editable={!actionBusy}
                    required
                  />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.timeOptions}>
                    {VISIT_TIMES.map(time => (
                      <Pressable
                        key={time}
                        accessibilityRole="button"
                        accessibilityState={{ selected: actionTime === time }}
                        disabled={actionBusy}
                        onPress={() => setActionTime(time)}
                        style={[styles.timeOption, actionTime === time && styles.timeOptionActive]}>
                        <AppText variant="caption" color={actionTime === time ? colors.white : visitPalette.text}>
                          {time}
                        </AppText>
                      </Pressable>
                    ))}
                  </ScrollView>
                  {action === 'reschedule' ? (
                    <TextField
                      label="Reason"
                      value={actionReason}
                      onChangeText={setActionReason}
                      placeholder="Reason for rescheduling"
                      multiline
                      editable={!actionBusy}
                      required
                    />
                  ) : null}
                  {actionError ? <AppText color={colors.error} style={{ marginTop: 8 }}>{actionError}</AppText> : null}
                  <View style={styles.actionSheetButtons}>
                    <Button label="Cancel" variant="outline" fullWidth={false} disabled={actionBusy}
                      onPress={() => setAction(null)} />
                    <Button label={actionBusy ? 'Saving…' : action === 'confirm' ? 'Confirm visit' : 'Reschedule'}
                      fullWidth={false} loading={actionBusy} disabled={actionBusy} onPress={() => confirmAction()} />
                  </View>
                </ScrollView>
              </View>
            </KeyboardAvoidingView>
          </View>
        ) : null}

        {action === 'complete' ? (
          <View style={[StyleSheet.absoluteFill, styles.actionOverlay, { zIndex: 999 }]}>
            <View style={[styles.actionSheet, { paddingBottom: Math.max(insets.bottom + 12, spacing.lg) }]}>
              <View style={{ alignItems: 'center', marginBottom: 20 }}>
                <View style={{
                  width: 58,
                  height: 58,
                  borderRadius: 29,
                  backgroundColor: '#FDF2F2',
                  borderWidth: 1,
                  borderColor: '#F5C2C4',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 14,
                }}>
                  <Icon name="checkCircle" size={32} color="#940106" strokeWidth={2.2} />
                </View>
                <AppText variant="h2" style={{ textAlign: 'center', marginBottom: 6 }}>
                  Complete this visit?
                </AppText>
                <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center', lineHeight: 20, paddingHorizontal: 16 }}>
                  Confirm that this property walkthrough has taken place. This will mark the visit as completed.
                </AppText>
              </View>
              {actionError ? (
                <AppText color={colors.error} style={{ marginBottom: 14, textAlign: 'center' }}>
                  {actionError}
                </AppText>
              ) : null}
              <View style={styles.actionSheetButtons}>
                <Button
                  label="Keep visit"
                  variant="outline"
                  fullWidth={false}
                  disabled={actionBusy}
                  onPress={() => {
                    setAction(null);
                    setActionError(null);
                  }}
                />
                <Button
                  label={actionBusy ? 'Completing…' : 'Complete visit'}
                  variant="primary"
                  fullWidth={false}
                  loading={actionBusy}
                  disabled={actionBusy}
                  onPress={() => confirmAction('complete')}
                />
              </View>
            </View>
          </View>
        ) : null}

        {action === 'cancel' ? (
          <View style={[StyleSheet.absoluteFill, styles.actionOverlay, { zIndex: 999 }]}>
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={{ width: '100%', maxHeight: '90%' }}>
              <View style={[styles.actionSheet, { paddingBottom: Math.max(insets.bottom + 12, spacing.lg) }]}>
                <View style={{ alignItems: 'center', marginBottom: 16 }}>
                  <View style={{
                    width: 58,
                    height: 58,
                    borderRadius: 29,
                    backgroundColor: '#FEE2E2',
                    borderWidth: 1,
                    borderColor: '#FCA5A5',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 12,
                  }}>
                    <Icon name="alert" size={30} color="#DC2626" strokeWidth={2.2} />
                  </View>
                  <AppText variant="h2" style={{ textAlign: 'center', marginBottom: 6 }}>
                    Cancel this visit?
                  </AppText>
                  <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center', lineHeight: 18 }}>
                    This will cancel the property visit booking.
                  </AppText>
                </View>
                <TextField
                  label="Cancellation reason (optional)"
                  value={actionReason}
                  onChangeText={setActionReason}
                  placeholder="e.g. Customer cancelled or could not attend"
                  multiline
                  editable={!actionBusy}
                />
                {actionError ? (
                  <AppText color={colors.error} style={{ marginTop: 8, marginBottom: 8, textAlign: 'center' }}>
                    {actionError}
                  </AppText>
                ) : null}
                <View style={styles.actionSheetButtons}>
                  <Button
                    label="Keep visit"
                    variant="outline"
                    fullWidth={false}
                    disabled={actionBusy}
                    onPress={() => {
                      setAction(null);
                      setActionError(null);
                    }}
                  />
                  <Button
                    label={actionBusy ? 'Cancelling…' : 'Cancel visit'}
                    variant="primary"
                    style={{ backgroundColor: colors.error }}
                    fullWidth={false}
                    loading={actionBusy}
                    disabled={actionBusy}
                    onPress={() => confirmAction('cancel')}
                  />
                </View>
              </View>
            </KeyboardAvoidingView>
          </View>
        ) : null}
        <GlobalAlertModal useOverlay />
        </View>
      </Modal>
    </View>
  );
}

function DetailSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card style={styles.detailSection}>
      <AppText variant="h3" style={styles.detailSectionTitle}>{title}</AppText>
      {children}
    </Card>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <AppText variant="caption" color={colors.muted} style={styles.detailLabel}>{label}</AppText>
      <AppText variant="label" style={styles.detailValue}>{formatValue(value)}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  screenContent: {
    paddingBottom: 150,
  },
  pageHeading: {
    marginBottom: spacing.sm,
    gap: spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  titleIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: visitPalette.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleCopy: {
    flex: 1,
    gap: 1,
  },
  titleTextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  titleText: {
    fontSize: 20,
    fontWeight: '700',
  },
  totalBadge: {
    backgroundColor: '#F3E8EC',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  totalBadgeText: {
    fontWeight: '700',
    fontSize: 12,
  },
  refreshIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E9DCE2',
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshButtonDisabled: {
    opacity: 0.5,
  },
  actionToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  toolbarBtnPrimary: {
    flex: 1.15,
    minHeight: 36,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: visitPalette.navy,
  },
  toolbarBtnSecondary: {
    flex: 1.05,
    minHeight: 36,
    paddingVertical: 6,
    borderRadius: 10,
  },
  toolbarBtnOutline: {
    flex: 0.9,
    minHeight: 36,
    paddingVertical: 6,
    borderRadius: 10,
    borderColor: visitPalette.navy,
  },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: spacing.sm,
    paddingVertical: 2,
    paddingHorizontal: 1,
  },
  metricCard: {
    minHeight: 56,
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderTopWidth: 3,
    borderRadius: 10,
  },
  metricCardSelected: {
    backgroundColor: '#FFF0F5',
    borderWidth: 1.5,
    borderColor: visitPalette.navy,
  },
  metricLabel: {
    fontWeight: '600',
    fontSize: 11,
    marginBottom: 2,
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 22,
  },
  countErrors: {
    marginBottom: spacing.xs,
  },
  filterPanel: {
    padding: spacing.sm,
    marginBottom: spacing.md,
    borderColor: '#E9DCE2',
    borderRadius: 14,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  toolbar: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    padding: 2,
    borderRadius: 9,
    backgroundColor: '#F2F3F5',
  },
  clearFiltersBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#FFF0F0',
  },
  clearFiltersText: {
    fontWeight: '700',
    fontSize: 11,
  },
  toggle: {
    minWidth: 64,
    minHeight: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 7,
    paddingHorizontal: spacing.xs,
  },
  toggleActive: {
    backgroundColor: colors.white,
    elevation: 1,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    marginBottom: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    height: 42,
    marginLeft: spacing.xs,
    color: colors.ink,
    fontSize: 14,
    paddingVertical: 0,
  },
  filterChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: spacing.xs,
  },
  filterChip: {
    flex: 1,
    minHeight: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  filterChipActive: {
    borderColor: visitPalette.navy,
    backgroundColor: '#FFF0F5',
  },
  filterChipTextActive: {
    fontWeight: '700',
  },
  filtersRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 0,
  },
  dropdownFilter: {
    flex: 1,
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: '#E9DCE2',
    borderRadius: 10,
    backgroundColor: colors.white,
  },
  dropdownFilterText: {
    flex: 1,
    marginHorizontal: 4,
    fontSize: 12,
  },
  dateFilters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  dateField: {
    flex: 1,
    minWidth: 140,
  },
  dateError: {
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  visitCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
    borderColor: '#E9DCE2',
    borderRadius: 16,
    backgroundColor: colors.white,
    shadowColor: '#1D2D55',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  visitCardHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.xs,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  bookingReference: {
    flex: 1,
    minWidth: 120,
    gap: 2,
  },
  visitCardBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  propertyTypeBadge: {
    backgroundColor: '#D7F7E8',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  visitCardContent: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  visitCardColumn: {
    flex: 1,
    flexBasis: '47%',
    minWidth: 130,
    gap: 3,
  },
  columnHeader: {
    fontWeight: '700',
    fontSize: 11,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    borderRadius: 20,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  visitSchedule: {
    gap: 3,
    paddingVertical: spacing.sm,
  },
  scheduleLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scheduleBadgeText: {
    fontWeight: '700',
    fontSize: 11,
  },
  notesRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 6,
    padding: spacing.xs,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
  },
  notesText: {
    flex: 1,
    lineHeight: 16,
  },
  viewButton: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: visitPalette.navy,
  },
  viewButtonText: {
    fontWeight: '700',
  },
  confirmedText: {
    marginTop: spacing.sm,
  },
  assignedText: {
    marginTop: spacing.xs,
  },
  scheduleGroup: {
    marginBottom: spacing.md,
  },
  scheduleDate: {
    marginBottom: spacing.sm,
  },
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  closeButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: '#EAF2FC',
  },
  detailImage: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  gallery: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  galleryImage: {
    width: 120,
  },
  detailSection: {
    marginBottom: spacing.md,
  },
  detailSectionTitle: {
    marginBottom: spacing.sm,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  detailLabel: {
    flex: 0.8,
  },
  detailValue: {
    flex: 1.2,
    textAlign: 'right',
  },
  timelineItem: {
    flexDirection: 'row',
    minHeight: 48,
  },
  timelineMarker: {
    width: 24,
    alignItems: 'center',
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: visitPalette.blue,
    marginTop: 4,
  },
  timelineLine: {
    flex: 1,
    width: 2,
    backgroundColor: colors.border,
  },
  timelineCopy: {
    flex: 1,
    paddingBottom: spacing.sm,
  },
  feedbackCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: spacing.md,
    marginTop: spacing.xs,
    gap: spacing.sm,
  },
  feedbackRatingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  ratingStarsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  ratingScoreText: {
    marginLeft: spacing.xs,
    fontWeight: '700',
    color: '#1E293B',
  },
  proceedBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: 12,
  },
  proceedBadgeText: {
    fontWeight: '700',
  },
  feedbackCommentsWrap: {
    backgroundColor: colors.white,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: spacing.sm,
    gap: 4,
  },
  feedbackCommentsLabel: {
    fontWeight: '600',
    textTransform: 'uppercase',
    fontSize: 10,
    letterSpacing: 0.5,
  },
  feedbackCommentsBody: {
    color: '#334155',
    lineHeight: 20,
  },
  feedbackDateText: {
    marginTop: 2,
    fontSize: 11,
  },
  detailActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.xl,
  },
  actionButton: {
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 130,
    marginBottom: spacing.xs,
  },
  actionOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(23,43,77,0.42)',
    padding: spacing.md,
  },
  actionSheet: {
    borderRadius: 20,
    backgroundColor: colors.white,
    padding: spacing.lg,
  },
  scheduleScroll: {
    maxHeight: '90%',
  },
  filterOptions: {
    maxHeight: 420,
  },
  filterOption: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  typeChoices: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  typeChoice: {
    flex: 1,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  typeChoiceActive: {
    borderColor: visitPalette.navy,
    backgroundColor: visitPalette.navy,
  },
  timeOptions: {
    gap: spacing.xs,
    paddingBottom: spacing.sm,
  },
  timeOption: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  timeOptionActive: {
    borderColor: visitPalette.navy,
    backgroundColor: visitPalette.navy,
  },
  actionHint: {
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  actionError: {
    marginBottom: spacing.md,
  },
  actionSheetButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  heroHeader: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 10,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  heroEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  heroIconActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  heroQuickActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 38,
    borderRadius: 10,
    backgroundColor: visitPalette.navy,
    paddingHorizontal: 12,
  },
  heroGhostBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
  },
  statusTabsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 8,
  },
  statusTabPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statusTabPillActive: {
    backgroundColor: visitPalette.navy,
    borderColor: visitPalette.navy,
  },
  compactFilterStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 12,
  },
  compactPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  compactPillActive: {
    borderColor: visitPalette.navy,
    backgroundColor: '#FDF2F2',
  },
  visitMainInfo: {
    paddingVertical: 10,
    gap: 6,
  },
  visitInfoLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  visitCustomerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  visitScheduleBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    marginBottom: 10,
  },
  scheduleSlotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  scheduleAccentBar: {
    width: 3,
    height: 30,
    borderRadius: 2,
  },
});
