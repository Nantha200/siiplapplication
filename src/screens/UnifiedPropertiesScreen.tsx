import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sessionStore } from '../api/auth';
import { toApiError } from '../api/errors';
import {
  deleteUnifiedProperty,
  getGlobalComplianceReviewHistory,
  getUnifiedPropertyDetail,
  listAwaitingVerificationProperties,
  listUnifiedProperties,
  moveUnifiedPropertyToPending,
  publishUnifiedProperty,
  resubmitPropertyAfterChanges,
  resolveUnifiedListingType,
  submitPropertyForVerification,
  unpublishUnifiedProperty,
  updateUnifiedProperty,
  type UnifiedMediaItem,
  type UnifiedPropertyRecord,
} from '../api/unifiedProperties';
import type { PropertyReviewHistoryEntry, ReviewPropertyType } from '../api/propertyReview';
import {
  AppText,
  Button,
  Card,
  EmptyView,
  ErrorView,
  Icon,
  LoadingView,
  NetworkBanner,
  RemoteImage,
  Screen,
  TextField,
} from '../components';
import { PropertyBatchReviewModal } from '../components/properties/PropertyBatchReviewModal';
import { PropertyDetailModal } from '../components/properties/PropertyDetailModal';
import { PropertyFormModal } from '../components/properties/PropertyFormModal';
import { colors, radius, spacing } from '../theme';
import { pmsAdminColors } from '../theme/pmsAdminColors';
import type { Id } from '../types/api';
import { formatCurrency } from '../utils/format';
import { isVideoMedia, resolveMediaUrl } from '../utils/media';
import {
  formatPmsRoleLabel,
  getPropertyCapabilities,
  isPmsPortalRole,
} from '../utils/pmsAccess';

const PAGE_SIZE = 20;

function normalizeTextKey(val: unknown): string {
  return String(val ?? '')
    .trim()
    .replace(/\s+/g, ' ');
}

type VerificationFilter = 'ALL' | 'VERIFIED' | 'PENDING' | 'REJECTED';
type StatFilter =
  | 'ALL'
  | 'AWAITING'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'REJECTED'
  | 'OCCUPIED';

function approvalOf(record: UnifiedPropertyRecord): string {
  return String(record.approvalStatus ?? record.status ?? 'PENDING').toUpperCase();
}

function isVerifiedRecord(record: UnifiedPropertyRecord): boolean {
  return record.verified === true || approvalOf(record) === 'APPROVED';
}

function isPublishedRecord(record: UnifiedPropertyRecord): boolean {
  return record.published === true;
}

function isAwaitingRecord(record: UnifiedPropertyRecord): boolean {
  return (
    approvalOf(record) === 'SUBMITTED_FOR_VERIFICATION' ||
    record.submittedForVerification === true
  );
}

function formatDateShort(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value.slice(0, 10);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function UnifiedPropertiesRouteScreen({
  route,
}: {
  route?: { params?: { openCreate?: boolean } };
}) {
  return (
    <UnifiedPropertiesScreen
      initialOpenCreate={Boolean(route?.params?.openCreate)}
    />
  );
}

export function UnifiedPropertiesScreen({
  initialOpenCreate = false,
}: {
  initialOpenCreate?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const isCompact = screenWidth < 380;
  const isTablet = screenWidth >= 700;
  const statColumns = isTablet ? 4 : 2;
  const statCardBasis = isTablet ? '23.5%' : '48%';
  const user = sessionStore.getUser();
  const role = user?.role;
  const allowed = isPmsPortalRole(role);
  const caps = useMemo(() => getPropertyCapabilities(role), [role]);

  const isAdmin = role === 'ADMIN';
  const isFo = role === 'COMPANY_FIELD_OFFICER';
  const isAgent = role === 'COMPANY_REAL_ESTATE_AGENT';
  const isCompliance = role === 'COMPANY_COMPLIANCE_OFFICER';
  const isLegacyStaff = role === 'STAFF';
  const canCreate = caps.canCreate;
  const canVerifyOrReject = caps.canVerify || caps.canReject || caps.canRequestChanges;
  const [page, setPage] = useState(1);

  const [records, setRecords] = useState<UnifiedPropertyRecord[]>([]);
  const [awaitingCountFromApi, setAwaitingCountFromApi] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [propertyTypeFilter, setPropertyTypeFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [verificationFilter, setVerificationFilter] =
    useState<VerificationFilter>('ALL');
  const [statFilter, setStatFilter] = useState<StatFilter>('ALL');

  // Modals
  const [formVisible, setFormVisible] = useState(initialOpenCreate && canCreate);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingRecord, setEditingRecord] = useState<UnifiedPropertyRecord | null>(
    null,
  );
  const [detailRecord, setDetailRecord] = useState<UnifiedPropertyRecord | null>(
    null,
  );
  const [detailInitialTab, setDetailInitialTab] = useState<
    'OVERVIEW' | 'MEDIA' | 'AGREEMENTS' | 'HISTORY' | 'LEGAL'
  >('OVERVIEW');
  const [reviewTarget, setReviewTarget] = useState<{
    record: UnifiedPropertyRecord;
    mode: 'VERIFY' | 'REQUEST_CHANGES' | 'REJECT';
  } | null>(null);
  const [complianceLogVisible, setComplianceLogVisible] = useState(false);
  const [complianceLogType, setComplianceLogType] = useState<ReviewPropertyType>('RENT');
  const [complianceLogs, setComplianceLogs] = useState<PropertyReviewHistoryEntry[]>([]);
  const [loadingComplianceLogs, setLoadingComplianceLogs] = useState(false);
  const [activeFilterPicker, setActiveFilterPicker] = useState<
    'type' | 'city' | 'verification' | null
  >(null);
  const [filterPickerSearch, setFilterPickerSearch] = useState('');

  const loadComplianceLogs = useCallback(async (propType: ReviewPropertyType) => {
    setLoadingComplianceLogs(true);
    try {
      const items = await getGlobalComplianceReviewHistory(propType);
      setComplianceLogs(items);
    } catch (e) {
      Alert.alert('Review tracker', toApiError(e).message);
      setComplianceLogs([]);
    } finally {
      setLoadingComplianceLogs(false);
    }
  }, []);

  const loadProperties = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    setError(null);
    try {
      const [list, awaiting] = await Promise.all([
        listUnifiedProperties(role),
        isAdmin || isFo || isAgent
          ? listAwaitingVerificationProperties().catch(() => null)
          : Promise.resolve(null),
      ]);
      // Merge awaiting-verification records into list by ID so no submitted item is missed
      const byId = new Map<string, UnifiedPropertyRecord>();
      const unkeyed: UnifiedPropertyRecord[] = [];
      for (const rec of list) {
        const key = rec.id ?? rec.propertyId;
        if (key !== undefined && key !== null && String(key).trim() !== '') {
          byId.set(String(key), rec);
        } else {
          unkeyed.push(rec);
        }
      }
      if (awaiting) {
        for (const aw of awaiting) {
          const key = aw.id ?? aw.propertyId;
          if (key !== undefined && key !== null && String(key).trim() !== '') {
            const k = String(key);
            const existing = byId.get(k);
            byId.set(k, {
              ...(existing ?? {}),
              ...aw,
              submittedForVerification: true,
            });
          }
        }
      }
      setRecords([...byId.values(), ...unkeyed]);
      setAwaitingCountFromApi(awaiting ? awaiting.length : null);
    } catch (e) {
      setError(e instanceof Error ? e : new Error(toApiError(e).message));
    } finally {
      setLoading(false);
    }
  }, [allowed, role, isAdmin, isFo, isAgent]);

  useEffect(() => {
    void loadProperties();
  }, [loadProperties]);

  const stats = useMemo(() => {
    const awaiting =
      awaitingCountFromApi ?? records.filter(isAwaitingRecord).length;
    const approved = records.filter(
      r => approvalOf(r) === 'APPROVED' || r.verified === true,
    ).length;
    const published = records.filter(isPublishedRecord).length;
    const rejected = records.filter(r => approvalOf(r) === 'REJECTED').length;
    const occupied = records.filter(
      r => String(r.occupancyStatus ?? '').toUpperCase() === 'OCCUPIED',
    ).length;
    return { awaiting, approved, published, rejected, occupied };
  }, [records, awaitingCountFromApi]);

  const uniquePropertyTypes = useMemo(() => {
    const set = new Set<string>();
    for (const r of records) {
      const t = String(r.propertyType ?? '').trim();
      if (t) set.add(t);
    }
    return ['ALL', ...Array.from(set).sort()];
  }, [records]);

  const uniqueCities = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of records) {
      const cleaned = normalizeTextKey(r.city);
      if (cleaned && !map.has(cleaned.toLowerCase())) {
        map.set(cleaned.toLowerCase(), cleaned);
      }
    }
    return ['ALL', ...Array.from(map.values()).sort((a, b) => a.localeCompare(b))];
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter(r => {
      if (statFilter === 'AWAITING' && !isAwaitingRecord(r)) return false;
      if (
        statFilter === 'APPROVED' &&
        approvalOf(r) !== 'APPROVED' &&
        r.verified !== true
      ) {
        return false;
      }
      if (statFilter === 'PUBLISHED' && !isPublishedRecord(r)) return false;
      if (statFilter === 'REJECTED' && approvalOf(r) !== 'REJECTED') return false;
      if (
        statFilter === 'OCCUPIED' &&
        String(r.occupancyStatus ?? '').toUpperCase() !== 'OCCUPIED'
      ) {
        return false;
      }

      if (
        propertyTypeFilter !== 'ALL' &&
        normalizeTextKey(r.propertyType).toLowerCase() !==
          normalizeTextKey(propertyTypeFilter).toLowerCase()
      ) {
        return false;
      }
      if (
        cityFilter !== 'ALL' &&
        normalizeTextKey(r.city).toLowerCase() !==
          normalizeTextKey(cityFilter).toLowerCase()
      ) {
        return false;
      }
      if (verificationFilter === 'VERIFIED' && !isVerifiedRecord(r)) return false;
      if (
        verificationFilter === 'PENDING' &&
        (isVerifiedRecord(r) || approvalOf(r) === 'REJECTED')
      ) {
        return false;
      }
      if (verificationFilter === 'REJECTED' && approvalOf(r) !== 'REJECTED') {
        return false;
      }

      if (q) {
        const provider =
          r.provider && typeof r.provider === 'object'
            ? (r.provider as Record<string, unknown>)
            : {};
        const haystack = [
          r.id,
          r.propertyId,
          r.title,
          r.propertyTitle,
          r.propertyType,
          r.bedroomType,
          r.area,
          r.city,
          r.pincode,
          provider.name,
          provider.phone,
          r.providerName,
          r.providerPhone,
        ]
          .filter(Boolean)
          .map(v => String(v).toLowerCase())
          .join(' ');
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    records,
    search,
    propertyTypeFilter,
    cityFilter,
    verificationFilter,
    statFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));

  useEffect(() => {
    setPage(1);
  }, [search, propertyTypeFilter, cityFilter, verificationFilter, statFilter]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const paginatedRecords = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredRecords.slice(start, start + PAGE_SIZE);
  }, [filteredRecords, page]);

  const clearFilters = () => {
    setSearch('');
    setPropertyTypeFilter('ALL');
    setCityFilter('ALL');
    setVerificationFilter('ALL');
    setStatFilter('ALL');
    setPage(1);
  };

  if (!allowed) {
    return (
      <Screen>
        <ErrorView
          error={new Error('PMS Admin or Company role access is required.')}
          onRetry={() => {}}
        />
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#F5F7FB' }}>
      <View style={[styles.appHeaderBanner, { paddingTop: Math.max(insets.top + 8, 22) }]}>
        <View style={styles.topHeader}>
          <View style={styles.titleRow}>
            <View>
              <AppText variant="caption" color={colors.muted} style={styles.headerEyebrow}>
                PORTFOLIO
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <AppText
                  variant="h2"
                  color={colors.ink}
                  style={[styles.pageTitle, isCompact && { fontSize: 19 }]}>
                  Properties
                </AppText>
                <View style={styles.pageCountPill}>
                  <AppText variant="caption" color={pmsAdminColors.primary} style={styles.pageCount}>
                    {records.length}
                  </AppText>
                </View>
              </View>
            </View>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => void loadProperties()}
              style={styles.refreshBtn}
              accessibilityLabel="Refresh properties">
              <Icon name="refresh" size={15} color={colors.ink} />
            </Pressable>
            {isCompliance ? (
              <Pressable
                onPress={() => {
                  setComplianceLogVisible(true);
                  void loadComplianceLogs(complianceLogType);
                }}
                style={styles.refreshBtn}
                accessibilityLabel="Global review tracker">
                <Icon name="clock" size={15} color={colors.ink} />
              </Pressable>
            ) : null}
            {canCreate ? (
              <Pressable
                onPress={() => {
                  setEditingRecord(null);
                  setFormMode('create');
                  setFormVisible(true);
                }}
                style={styles.createBtn}
                accessibilityLabel="Create property">
                <Icon name="plus" size={14} color="#FFFFFF" />
                <AppText variant="caption" color="#FFFFFF" style={{ fontWeight: '800' }}>
                  {isCompact ? 'Add' : 'Create'}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>

      <Screen
        padded={false}
        contentContainerStyle={{
          paddingHorizontal: spacing.md,
          paddingTop: spacing.md,
          paddingBottom: Math.max(insets.bottom + 96, 140),
          backgroundColor: '#F5F7FB',
        }}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void loadProperties()}
            tintColor={pmsAdminColors.primary}
          />
        }>
        <NetworkBanner />

      {isLegacyStaff ? (
        <Card style={{ marginBottom: spacing.sm, backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }}>
          <AppText variant="caption" color="#92400E">
            STAFF accounts have read-only access here. Use ADMIN, COMPANY_REAL_ESTATE_AGENT, or COMPANY_FIELD_OFFICER for property edits or lifecycle actions.
          </AppText>
        </Card>
      ) : null}

      {/* NoBroker-Style Search Bar */}
      <View style={styles.nbSearchBar}>
        <Icon name="search" size={18} color={colors.muted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search locality, city, ID, title, owner…"
          placeholderTextColor={colors.muted}
          returnKeyType="search"
          style={styles.nbSearchInput}
        />
        {search ? (
          <Pressable onPress={() => setSearch('')} hitSlop={8}>
            <Icon name="x" size={16} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      {/* Sleek Horizontal Status Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.nbChipsScroll}>
        <Pressable
          onPress={() => setStatFilter('ALL')}
          style={[styles.nbStatChip, statFilter === 'ALL' && styles.nbStatChipActive]}>
          <AppText
            variant="caption"
            color={statFilter === 'ALL' ? '#FFFFFF' : colors.ink}
            style={{ fontWeight: '700' }}>
            All ({records.length})
          </AppText>
        </Pressable>

        {(isFo || isAgent || isAdmin) ? (
          <Pressable
            onPress={() => setStatFilter(prev => (prev === 'AWAITING' ? 'ALL' : 'AWAITING'))}
            style={[styles.nbStatChip, statFilter === 'AWAITING' && styles.nbStatChipActive]}>
            <AppText
              variant="caption"
              color={statFilter === 'AWAITING' ? '#FFFFFF' : '#B45309'}
              style={{ fontWeight: '700' }}>
              Awaiting ({stats.awaiting})
            </AppText>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => setStatFilter(prev => (prev === 'APPROVED' ? 'ALL' : 'APPROVED'))}
          style={[styles.nbStatChip, statFilter === 'APPROVED' && styles.nbStatChipActive]}>
          <AppText
            variant="caption"
            color={statFilter === 'APPROVED' ? '#FFFFFF' : '#1D4ED8'}
            style={{ fontWeight: '700' }}>
            Approved ({stats.approved})
          </AppText>
        </Pressable>

        <Pressable
          onPress={() => setStatFilter(prev => (prev === 'PUBLISHED' ? 'ALL' : 'PUBLISHED'))}
          style={[styles.nbStatChip, statFilter === 'PUBLISHED' && styles.nbStatChipActive]}>
          <AppText
            variant="caption"
            color={statFilter === 'PUBLISHED' ? '#FFFFFF' : '#6D28D9'}
            style={{ fontWeight: '700' }}>
            Published ({stats.published})
          </AppText>
        </Pressable>

        {(isAgent || isAdmin) ? (
          <Pressable
            onPress={() => setStatFilter(prev => (prev === 'REJECTED' ? 'ALL' : 'REJECTED'))}
            style={[styles.nbStatChip, statFilter === 'REJECTED' && styles.nbStatChipActive]}>
            <AppText
              variant="caption"
              color={statFilter === 'REJECTED' ? '#FFFFFF' : '#DC2626'}
              style={{ fontWeight: '700' }}>
              Rejected ({stats.rejected})
            </AppText>
          </Pressable>
        ) : null}

        {(isCompliance || isAdmin) ? (
          <Pressable
            onPress={() => setStatFilter(prev => (prev === 'OCCUPIED' ? 'ALL' : 'OCCUPIED'))}
            style={[styles.nbStatChip, statFilter === 'OCCUPIED' && styles.nbStatChipActive]}>
            <AppText
              variant="caption"
              color={statFilter === 'OCCUPIED' ? '#FFFFFF' : '#940106'}
              style={{ fontWeight: '700' }}>
              Occupied ({stats.occupied})
            </AppText>
          </Pressable>
        ) : null}
      </ScrollView>

      {/* Compact 1-Row Filter Pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.nbFilterRow}>
        <Pressable
          onPress={() => {
            setFilterPickerSearch('');
            setActiveFilterPicker('type');
          }}
          style={[
            styles.nbFilterPill,
            propertyTypeFilter !== 'ALL' && styles.nbFilterPillActive,
          ]}>
          <AppText
            variant="caption"
            color={propertyTypeFilter !== 'ALL' ? pmsAdminColors.primary : colors.body}
            style={{ fontWeight: '600' }}>
            {propertyTypeFilter === 'ALL' ? 'Type: All' : `Type: ${propertyTypeFilter}`}
          </AppText>
          <Icon name="chevronDown" size={13} color={propertyTypeFilter !== 'ALL' ? pmsAdminColors.primary : colors.muted} />
        </Pressable>

        <Pressable
          onPress={() => {
            setFilterPickerSearch('');
            setActiveFilterPicker('city');
          }}
          style={[
            styles.nbFilterPill,
            cityFilter !== 'ALL' && styles.nbFilterPillActive,
          ]}>
          <AppText
            variant="caption"
            color={cityFilter !== 'ALL' ? pmsAdminColors.primary : colors.body}
            style={{ fontWeight: '600' }}>
            {cityFilter === 'ALL' ? 'City: All' : `City: ${cityFilter}`}
          </AppText>
          <Icon name="chevronDown" size={13} color={cityFilter !== 'ALL' ? pmsAdminColors.primary : colors.muted} />
        </Pressable>

        <Pressable
          onPress={() => {
            setFilterPickerSearch('');
            setActiveFilterPicker('verification');
          }}
          style={[
            styles.nbFilterPill,
            verificationFilter !== 'ALL' && styles.nbFilterPillActive,
          ]}>
          <AppText
            variant="caption"
            color={verificationFilter !== 'ALL' ? pmsAdminColors.primary : colors.body}
            style={{ fontWeight: '600' }}>
            {verificationFilter === 'ALL' ? 'Status: All' : `Status: ${verificationFilter}`}
          </AppText>
          <Icon name="chevronDown" size={13} color={verificationFilter !== 'ALL' ? pmsAdminColors.primary : colors.muted} />
        </Pressable>

        {(propertyTypeFilter !== 'ALL' || cityFilter !== 'ALL' || verificationFilter !== 'ALL' || statFilter !== 'ALL' || search.trim() !== '') ? (
          <Pressable onPress={clearFilters} style={styles.nbClearPill}>
            <Icon name="x" size={13} color={pmsAdminColors.primary} />
            <AppText variant="caption" color={pmsAdminColors.primary} style={{ fontWeight: '700' }}>
              Reset
            </AppText>
          </Pressable>
        ) : null}
      </ScrollView>

      {/* Listings */}
      {loading && records.length === 0 ? (
        <LoadingView label="Loading properties…" />
      ) : error && records.length === 0 ? (
        <ErrorView error={error} onRetry={() => void loadProperties()} />
      ) : filteredRecords.length === 0 ? (
        <EmptyView
          title="No properties match"
          message="Try clearing filters or create a new property listing."
        />
      ) : (
        <>
        {paginatedRecords.map((item, idx) => {
          const rawId = item.id ?? item.propertyId;
          const id: Id | undefined =
            typeof rawId === 'number' || (typeof rawId === 'string' && rawId.trim() !== '')
              ? rawId
              : undefined;
          const listingType = resolveUnifiedListingType(item);
          const status = approvalOf(item);
          const verified = isVerifiedRecord(item);
          const published = isPublishedRecord(item);
          const occupancy = String(item.occupancyStatus ?? 'AVAILABLE').toUpperCase();
          const provider =
            item.provider && typeof item.provider === 'object'
              ? (item.provider as Record<string, unknown>)
              : {};
          const providerName = provider.name ?? item.providerName ?? 'Provider';
          const providerPhone = provider.phone ?? item.providerPhone ?? '';
          const agentLocked =
            isAgent &&
            status !== 'DRAFT' &&
            status !== 'CHANGES_REQUESTED' &&
            (isAwaitingRecord(item) || status === 'APPROVED');
          const canEditCard = caps.canEdit && !agentLocked;
          const canDeleteCard =
            isAdmin ||
            (caps.canDelete &&
              status === 'DRAFT' &&
              item.submittedForVerification !== true);
          const cardMedia = Array.isArray(item.media)
            ? (item.media as UnifiedMediaItem[])
            : Array.isArray(item.propertyMedia)
            ? (item.propertyMedia as UnifiedMediaItem[])
            : [];
          const changeNote = item.reviewNote ?? item.changeRequestNote ?? item.note;

          const imageMedia = cardMedia.filter(m => !isVideoMedia(m));
          const primaryMedia = imageMedia.find(m => m.isPrimary) ?? imageMedia[0];
          const rawCover =
            primaryMedia?.fileUrl ??
            primaryMedia?.mediaUrl ??
            primaryMedia?.url ??
            primaryMedia?.path ??
            item.coverImageUrl ??
            item.primaryImageUrl ??
            item.imageUrl ??
            item.thumbnailUrl;
          const coverUrl = resolveMediaUrl(typeof rawCover === 'string' ? rawCover : undefined);
          const displayTitle = String(item.title ?? item.propertyType ?? 'Property Listing');
          const locationLine = [
            item.area,
            item.city,
            item.pincode ? `PIN ${String(item.pincode)}` : null,
          ].filter(Boolean).join(', ');
          const rentVal = Number(item.monthlyRent ?? 0);
          const depositVal = Number(item.depositAmount ?? 0);
          const leaseVal = Number(item.leaseAmount ?? 0);
          const primaryPriceText =
            listingType === 'RENT' && rentVal > 0
              ? `${formatCurrency(rentVal)}/mo`
              : leaseVal > 0
                ? formatCurrency(leaseVal)
                : depositVal > 0
                  ? formatCurrency(depositVal)
                  : 'On Request';
          const primaryPriceLabel =
            listingType === 'RENT' && rentVal > 0
              ? 'Monthly Rent'
              : leaseVal > 0
                ? 'Lease Amount'
                : 'Security Deposit';
          const configAreaText = [
            item.bedroomType ? String(item.bedroomType) : null,
            item.areaSqft ? `${String(item.areaSqft)} sq.ft` : null,
          ].filter(Boolean).join(' · ') || String(item.propertyType ?? 'Property');
          const thirdSpecText =
            listingType === 'RENT' && depositVal > 0
              ? formatCurrency(depositVal)
              : item.furnishingType
                ? String(item.furnishingType).replace(/_/g, ' ')
                : occupancy;
          const thirdSpecLabel =
            listingType === 'RENT' && depositVal > 0
              ? 'Deposit'
              : item.furnishingType
                ? 'Furnishing'
                : 'Occupancy';
          const badgeStatusText = verified
            ? published
              ? '✓ Verified · Live'
              : '✓ Verified'
            : status === 'REJECTED'
              ? 'Rejected'
              : status === 'CHANGES_REQUESTED'
                ? 'Changes Needed'
                : 'Pending Review';
          const badgeStatusStyle = verified
            ? { bg: '#FDF2F2', text: '#940106' }
            : status === 'REJECTED'
              ? { bg: '#FEE2E2', text: '#991B1B' }
              : { bg: '#FEF3C7', text: '#92400E' };

          return (
            <Card key={String(id ?? idx)} style={styles.nbCard}>
              {/* Hero Cover Banner */}
              <Pressable
                onPress={() => {
                  setDetailInitialTab('OVERVIEW');
                  setDetailRecord(item);
                }}
                style={styles.nbMediaBanner}>
                {coverUrl ? (
                  <RemoteImage uri={coverUrl} style={styles.nbHeroImage} />
                ) : (
                  <View style={styles.nbHeroPlaceholder}>
                    <Icon name="building" size={30} color="#94A3B8" />
                    <AppText variant="caption" color={colors.muted}>No property photos</AppText>
                  </View>
                )}
                <View style={styles.nbTopBadges}>
                  <View style={styles.nbListingPill}>
                    <AppText variant="caption" color="#FFFFFF" style={styles.nbBadgeText}>
                      {listingType === 'LEASE' ? 'LEASE' : 'RENT'}
                    </AppText>
                  </View>
                  <View style={[styles.nbStatusPill, { backgroundColor: badgeStatusStyle.bg }]}>
                    <AppText variant="caption" color={badgeStatusStyle.text} style={styles.nbBadgeText}>
                      {badgeStatusText}
                    </AppText>
                  </View>
                </View>
                <View style={styles.nbBottomBadges}>
                  <View style={styles.nbDarkPill}>
                    <AppText variant="caption" color="#FFFFFF" style={styles.nbDarkPillText}>
                      #{String(id ?? '—')} · {occupancy}
                    </AppText>
                  </View>
                  {cardMedia.length > 0 ? (
                    <Pressable
                      onPress={() => {
                        setDetailInitialTab('MEDIA');
                        setDetailRecord(item);
                      }}
                      style={styles.nbDarkPill}>
                      <Icon name="image" size={12} color="#FFFFFF" />
                      <AppText variant="caption" color="#FFFFFF" style={styles.nbDarkPillText}>
                        {cardMedia.length}
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>
              </Pressable>

              {/* Card Body */}
              <View style={styles.nbCardBody}>
                <Pressable
                  onPress={() => {
                    setDetailInitialTab('OVERVIEW');
                    setDetailRecord(item);
                  }}>
                  <AppText variant="h3" color={colors.ink} numberOfLines={2}>
                    {displayTitle}
                  </AppText>
                  <View style={styles.nbLocationRow}>
                    <Icon name="mapPin" size={14} color={colors.muted} />
                    <AppText variant="caption" color={colors.muted} numberOfLines={1} style={{ flex: 1 }}>
                      {locationLine || 'Location not provided'}
                    </AppText>
                  </View>
                </Pressable>

                {/* NoBroker 3-Column Spec Strip */}
                <View style={styles.nbSpecStrip}>
                  <View style={styles.nbSpecCol}>
                    <AppText variant="label" color={pmsAdminColors.primary} numberOfLines={1}>
                      {primaryPriceText}
                    </AppText>
                    <AppText variant="caption" color={colors.muted} numberOfLines={1}>
                      {primaryPriceLabel}
                    </AppText>
                  </View>
                  <View style={styles.nbSpecDivider} />
                  <View style={styles.nbSpecCol}>
                    <AppText variant="label" color={colors.ink} numberOfLines={1}>
                      {configAreaText}
                    </AppText>
                    <AppText variant="caption" color={colors.muted} numberOfLines={1}>
                      Config &amp; Area
                    </AppText>
                  </View>
                  <View style={styles.nbSpecDivider} />
                  <View style={styles.nbSpecCol}>
                    <AppText variant="label" color={colors.ink} numberOfLines={1}>
                      {thirdSpecText}
                    </AppText>
                    <AppText variant="caption" color={colors.muted} numberOfLines={1}>
                      {thirdSpecLabel}
                    </AppText>
                  </View>
                </View>

                <View style={styles.nbMetaRow}>
                  <Icon name="user" size={13} color={colors.muted} />
                  <AppText variant="caption" color={colors.muted} numberOfLines={1} style={{ flex: 1 }}>
                    {String(providerName)}
                    {providerPhone ? ` · ${String(providerPhone)}` : ''}
                    {` · Posted ${formatDateShort(item.createdAt)}`}
                  </AppText>
                </View>

                {status === 'CHANGES_REQUESTED' ? (
                  <View style={styles.changesBanner}>
                    <Icon name="alert" size={14} color="#B45309" />
                    <AppText variant="caption" color="#92400E" style={{ flex: 1 }}>
                      Changes requested
                      {changeNote ? `: ${String(changeNote)}` : ' — update details or flagged media.'}
                    </AppText>
                  </View>
                ) : null}

                {/* Primary CTA Row */}
                <View style={styles.nbPrimaryRow}>
                  <Pressable
                    style={styles.nbPrimaryBtn}
                    onPress={() => {
                      setDetailInitialTab('OVERVIEW');
                      setDetailRecord(item);
                    }}>
                    <AppText variant="caption" color="#FFFFFF" style={{ fontWeight: '700' }}>
                      View Details
                    </AppText>
                  </Pressable>
                  <Pressable
                    style={styles.nbSecondaryBtn}
                    onPress={() => {
                      setDetailInitialTab('MEDIA');
                      setDetailRecord(item);
                    }}>
                    <Icon name="image" size={14} color={colors.ink} />
                    <AppText variant="caption" color={colors.ink} style={{ fontWeight: '700' }}>
                      Media ({cardMedia.length})
                    </AppText>
                  </Pressable>
                  {canEditCard ? (
                    <Pressable
                      style={styles.nbSecondaryBtn}
                      onPress={() => {
                        setEditingRecord(item);
                        setFormMode('edit');
                        setFormVisible(true);
                      }}>
                      <AppText variant="caption" color={colors.ink} style={{ fontWeight: '700' }}>
                        Edit
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>

                {/* Admin / Compliance Action Strip */}
                {(canVerifyOrReject ||
                  canDeleteCard ||
                  isCompliance ||
                  (caps.canToggleOccupancy && !agentLocked) ||
                  (caps.canSubmitForVerification && (status === 'DRAFT' || status === 'PENDING') && !isAwaitingRecord(item)) ||
                  (caps.canResubmit && status === 'CHANGES_REQUESTED')) ? (
                  <View style={styles.cardActions}>
                    {canVerifyOrReject ? (
                      <>
                        <Pressable
                          style={[styles.cardBtn, styles.cardBtnGreen]}
                          onPress={() => setReviewTarget({ record: item, mode: 'VERIFY' })}>
                          <AppText variant="caption" color="#940106" style={{ fontWeight: '700' }}>
                            Verify
                          </AppText>
                        </Pressable>
                        <Pressable
                          style={[styles.cardBtn, styles.cardBtnAmber]}
                          onPress={() =>
                            setReviewTarget({ record: item, mode: 'REQUEST_CHANGES' })
                          }>
                          <AppText variant="caption" color="#B45309" style={{ fontWeight: '700' }}>
                            Changes
                          </AppText>
                        </Pressable>
                        <Pressable
                          style={[styles.cardBtn, styles.cardBtnRed]}
                          onPress={() => setReviewTarget({ record: item, mode: 'REJECT' })}>
                          <AppText variant="caption" color="#DC2626" style={{ fontWeight: '700' }}>
                            Reject
                          </AppText>
                        </Pressable>
                        {verified && status !== 'REJECTED' ? (
                          <Pressable
                            style={styles.cardBtn}
                            onPress={() => {
                              if (id === undefined) return;
                              const label = published ? 'Unpublish' : 'Publish';
                              Alert.alert(
                                `${label} property`,
                                `Are you sure you want to ${label.toLowerCase()} property #${String(id)}?`,
                                [
                                  { text: 'Cancel', style: 'cancel' },
                                  {
                                    text: label,
                                    onPress: () => {
                                      const fn = published
                                        ? unpublishUnifiedProperty(id, listingType)
                                        : publishUnifiedProperty(id, listingType);
                                      void fn
                                        .then(() => loadProperties())
                                        .catch(e => Alert.alert(`${label} failed`, toApiError(e).message));
                                    },
                                  },
                                ],
                              );
                            }}>
                            <AppText variant="caption" color={colors.ink} style={{ fontWeight: '700' }}>
                              {published ? 'Unpublish' : 'Publish'}
                            </AppText>
                          </Pressable>
                        ) : null}
                        {caps.canMoveToPending && (status === 'APPROVED' || status === 'REJECTED') ? (
                          <Pressable
                            style={styles.cardBtn}
                            onPress={() => {
                              if (id === undefined) return;
                              Alert.alert(
                                'Move to Pending',
                                `Move property #${String(id)} back to PENDING status?`,
                                [
                                  { text: 'Cancel', style: 'cancel' },
                                  {
                                    text: 'Move to Pending',
                                    onPress: () =>
                                      void moveUnifiedPropertyToPending(id, listingType)
                                        .then(() => loadProperties())
                                        .catch(e => Alert.alert('Failed', toApiError(e).message)),
                                  },
                                ],
                              );
                            }}>
                            <AppText variant="caption" color={colors.ink} style={{ fontWeight: '700' }}>
                              To Pending
                            </AppText>
                          </Pressable>
                        ) : null}
                      </>
                    ) : null}

                    {caps.canToggleOccupancy && !agentLocked ? (
                      <Pressable
                        style={styles.cardBtn}
                        onPress={() => {
                          if (id === undefined) return;
                          const next = occupancy === 'OCCUPIED' ? 'AVAILABLE' : 'OCCUPIED';
                          Alert.alert(
                            'Change Occupancy',
                            `Mark property #${String(id)} as ${next}?`,
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: next,
                                onPress: () =>
                                  void getUnifiedPropertyDetail(id, role)
                                    .then(fresh =>
                                      updateUnifiedProperty(
                                        id,
                                        { ...fresh, occupancyStatus: next },
                                        role,
                                      ),
                                    )
                                    .then(() => loadProperties())
                                    .catch(e => Alert.alert('Update failed', toApiError(e).message)),
                              },
                            ],
                          );
                        }}>
                        <AppText variant="caption" color={colors.ink} style={{ fontWeight: '700' }}>
                          {occupancy === 'OCCUPIED' ? 'Mark Available' : 'Mark Occupied'}
                        </AppText>
                      </Pressable>
                    ) : null}

                    {caps.canSubmitForVerification &&
                    (status === 'DRAFT' || status === 'PENDING') &&
                    !isAwaitingRecord(item) ? (
                      <Pressable
                        style={[styles.cardBtn, styles.cardBtnGreen]}
                        onPress={() => {
                          if (id === undefined) return;
                          Alert.alert(
                            'Submit for Verification',
                            `Submit property #${String(id)} for Field Officer verification?`,
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Submit',
                                onPress: () =>
                                  void submitPropertyForVerification(id, listingType, undefined, role)
                                    .then(() => loadProperties())
                                    .catch(e => Alert.alert('Submit failed', toApiError(e).message)),
                              },
                            ],
                          );
                        }}>
                        <AppText variant="caption" color="#940106" style={{ fontWeight: '700' }}>
                          Submit
                        </AppText>
                      </Pressable>
                    ) : null}

                    {caps.canResubmit && status === 'CHANGES_REQUESTED' ? (
                      <Pressable
                        style={[styles.cardBtn, styles.cardBtnAmber]}
                        onPress={() => {
                          if (id === undefined) return;
                          Alert.alert(
                            'Resubmit Property',
                            `Resubmit property #${String(id)} for verification?`,
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Resubmit',
                                onPress: () =>
                                  void resubmitPropertyAfterChanges(id, listingType)
                                    .then(() => loadProperties())
                                    .catch(e => Alert.alert('Resubmit failed', toApiError(e).message)),
                              },
                            ],
                          );
                        }}>
                        <AppText variant="caption" color="#B45309" style={{ fontWeight: '700' }}>
                          Resubmit
                        </AppText>
                      </Pressable>
                    ) : null}

                    {canDeleteCard ? (
                      <Pressable
                        style={[styles.cardBtn, styles.cardBtnRed]}
                        onPress={() => {
                          if (id === undefined) return;
                          Alert.alert(
                            'Delete property',
                            `Permanently delete property #${String(id)} and all attached media/agreements?`,
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Delete',
                                style: 'destructive',
                                onPress: () =>
                                  void deleteUnifiedProperty(id, role)
                                    .then(() => loadProperties())
                                    .catch(e => Alert.alert('Delete failed', toApiError(e).message)),
                              },
                            ],
                          );
                        }}>
                        <AppText variant="caption" color="#DC2626" style={{ fontWeight: '700' }}>
                          Delete
                        </AppText>
                      </Pressable>
                    ) : null}

                    {isCompliance ? (
                      <Pressable
                        style={[styles.cardBtn, styles.cardBtnGreen]}
                        onPress={() => {
                          setDetailInitialTab('LEGAL');
                          setDetailRecord(item);
                        }}>
                        <AppText variant="caption" color="#940106" style={{ fontWeight: '700' }}>
                          Legal Verification
                        </AppText>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </Card>
          );
        })}

        {filteredRecords.length > PAGE_SIZE ? (
          <View style={styles.paginationBar}>
            <Pressable
              disabled={page <= 1}
              onPress={() => setPage(p => Math.max(1, p - 1))}
              style={[styles.pageBtn, page <= 1 && styles.pageBtnDisabled]}>
              <AppText variant="caption" color={page <= 1 ? colors.muted : colors.ink} style={{ fontWeight: '700' }}>
                Previous
              </AppText>
            </Pressable>
            <AppText variant="caption" color={colors.muted} style={{ fontWeight: '600' }}>
              Page {page} of {totalPages} ({filteredRecords.length} total)
            </AppText>
            <Pressable
              disabled={page >= totalPages}
              onPress={() => setPage(p => Math.min(totalPages, p + 1))}
              style={[styles.pageBtn, page >= totalPages && styles.pageBtnDisabled]}>
              <AppText
                variant="caption"
                color={page >= totalPages ? colors.muted : colors.ink}
                style={{ fontWeight: '700' }}>
                Next
              </AppText>
            </Pressable>
          </View>
        ) : null}
        </>
      )}

      {/* Create / Edit Modal */}
      <PropertyFormModal
        visible={formVisible}
        mode={formMode}
        initialRecord={editingRecord}
        role={role}
        onClose={() => setFormVisible(false)}
        onSaved={() => {
          setFormVisible(false);
          void loadProperties();
        }}
      />

      {/* Detail / Media / Agreements / History / Legal Modal */}
      <PropertyDetailModal
        visible={detailRecord !== null}
        property={detailRecord}
        role={role}
        initialTab={detailInitialTab}
        onClose={() => setDetailRecord(null)}
        onEdit={rec => {
          setDetailRecord(null);
          setEditingRecord(rec);
          setFormMode('edit');
          setFormVisible(true);
        }}
        onOpenReview={(rec, mode) => {
          setDetailRecord(null);
          setReviewTarget({ record: rec, mode });
        }}
        onRefreshList={() => void loadProperties()}
      />

      {/* Batch Review Modal */}
      <PropertyBatchReviewModal
        visible={reviewTarget !== null}
        property={reviewTarget?.record ?? null}
        role={role}
        initialMode={reviewTarget?.mode ?? 'VERIFY'}
        onClose={() => setReviewTarget(null)}
        onCompleted={() => {
          setReviewTarget(null);
          void loadProperties();
        }}
      />

      {/* Global Compliance Review History Modal */}
      <Modal
        visible={complianceLogVisible}
        animationType="slide"
        onRequestClose={() => setComplianceLogVisible(false)}>
        <View style={{ flex: 1, backgroundColor: colors.pageBg, paddingTop: Math.max(insets.top, 12) }}>
          <View style={[styles.topHeader, { paddingHorizontal: spacing.md, paddingBottom: spacing.sm }]}>
            <AppText variant="h2" color={colors.ink}>
              Global Review Tracker
            </AppText>
            <Pressable
              onPress={() => setComplianceLogVisible(false)}
              style={styles.refreshBtn}>
              <Icon name="x" size={16} color={colors.ink} />
              <AppText variant="caption" color={colors.ink} style={{ fontWeight: '700' }}>
                Close
              </AppText>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: spacing.md, marginBottom: spacing.sm }}>
            {(['RENT', 'LEASE'] as const).map(pt => {
              const active = complianceLogType === pt;
              return (
                <Pressable
                  key={pt}
                  onPress={() => {
                    setComplianceLogType(pt);
                    void loadComplianceLogs(pt);
                  }}
                  style={[styles.filterChip, active && styles.filterChipActive]}>
                  <AppText variant="caption" color={active ? colors.white : colors.ink}>
                    {pt}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <ScrollView contentContainerStyle={{ padding: spacing.md, gap: 10 }}>
            {loadingComplianceLogs ? (
              <LoadingView label="Loading review history…" />
            ) : complianceLogs.length === 0 ? (
              <EmptyView
                title="No review history found"
                message="Global compliance review actions will appear here."
              />
            ) : (
              complianceLogs.map((entry, idx) => (
                <Card key={String(entry.id ?? idx)} style={{ gap: 4 }}>
                  <AppText variant="label" color={colors.ink}>
                    {String(entry.actionType ?? 'REVIEW')} · {String(entry.actionByRole ?? '')}
                  </AppText>
                  {entry.note ? (
                    <AppText variant="body" color={colors.body}>
                      {String(entry.note)}
                    </AppText>
                  ) : null}
                  <AppText variant="caption" color={colors.muted}>
                    {String(entry.actionBy ?? '')} {entry.createdAt ? `· ${entry.createdAt}` : ''}
                  </AppText>
                </Card>
              ))
            )}
          </ScrollView>
        </View>
      </Modal>
      {/* Responsive Filter Picker Modal */}
      <Modal
        visible={activeFilterPicker !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveFilterPicker(null)}>
        <View style={styles.filterPickerOverlay}>
          <View style={styles.filterPickerSheet}>
            <View style={styles.rowBetween}>
              <AppText variant="h3" color={colors.ink}>
                {activeFilterPicker === 'type'
                  ? 'Select Property Type'
                  : activeFilterPicker === 'city'
                  ? 'Select City'
                  : 'Select Verification'}
              </AppText>
              <Pressable onPress={() => setActiveFilterPicker(null)} style={{ padding: 4 }}>
                <Icon name="x" size={20} color={colors.ink} />
              </Pressable>
            </View>
            {activeFilterPicker !== 'verification' ? (
              <TextField
                label="Search"
                value={filterPickerSearch}
                onChangeText={setFilterPickerSearch}
                placeholder="Type to filter options…"
              />
            ) : null}
            <ScrollView style={{ maxHeight: 320 }}>
              {(activeFilterPicker === 'type'
                ? uniquePropertyTypes
                : activeFilterPicker === 'city'
                ? uniqueCities
                : (['ALL', 'VERIFIED', 'PENDING', 'REJECTED'] as const)
              )
                .filter(opt =>
                  !filterPickerSearch.trim() ||
                  opt.toLowerCase().includes(filterPickerSearch.trim().toLowerCase()),
                )
                .map(opt => {
                  const selected =
                    activeFilterPicker === 'type'
                      ? propertyTypeFilter === opt
                      : activeFilterPicker === 'city'
                      ? cityFilter === opt
                      : verificationFilter === opt;
                  const label =
                    opt === 'ALL'
                      ? activeFilterPicker === 'type'
                        ? 'All property types'
                        : activeFilterPicker === 'city'
                        ? 'All cities'
                        : 'All verification'
                      : opt;
                  return (
                    <Pressable
                      key={opt}
                      onPress={() => {
                        if (activeFilterPicker === 'type') setPropertyTypeFilter(opt);
                        else if (activeFilterPicker === 'city') setCityFilter(opt);
                        else setVerificationFilter(opt as VerificationFilter);
                        setActiveFilterPicker(null);
                      }}
                      style={[
                        styles.filterPickerRow,
                        selected && { backgroundColor: '#FDF2F2' },
                      ]}>
                      <AppText
                        variant="body"
                        color={selected ? pmsAdminColors.primary : colors.ink}
                        style={selected ? { fontWeight: '700' } : undefined}>
                        {label}
                      </AppText>
                      {selected ? (
                        <Icon name="check" size={16} color={pmsAdminColors.primary} />
                      ) : null}
                    </Pressable>
                  );
                })}
            </ScrollView>
          </View>
        </View>
      </Modal>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  appHeaderBanner: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  pageTitle: { fontSize: 21, fontWeight: '900' },
  pageCountPill: {
    backgroundColor: '#FDF2F2',
    borderWidth: 1,
    borderColor: '#F3DCDC',
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: 99,
  },
  pageCount: { fontSize: 12, fontWeight: '800' },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: 99,
    backgroundColor: pmsAdminColors.primary,
  },
  roleBanner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: spacing.sm,
    gap: 8,
  },
  rolePill: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: spacing.sm,
  },
  statCard: {
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 2,
  },
  statCardAmber: { borderColor: '#FDE68A', backgroundColor: '#FFFBEB' },
  statCardBlue: { borderColor: '#BFDBFE', backgroundColor: '#EFF6FF' },
  statCardPurple: { borderColor: '#DDD6FE', backgroundColor: '#F5F3FF' },
  statCardRed: { borderColor: '#FECACA', backgroundColor: '#FEF2F2' },
  statCardTeal: { borderColor: '#F5C2C4', backgroundColor: '#F0FDFA' },
  statCardActive: { borderWidth: 2, borderColor: pmsAdminColors.primary },
  filterCard: {
    gap: 10,
    marginBottom: spacing.md,
  },
  filterControlsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  filterSelectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    minHeight: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#F8FAFC',
  },
  filterSelectBtnActive: {
    borderColor: pmsAdminColors.primary,
    backgroundColor: '#FDF2F2',
  },
  filterSelectLabel: {
    fontSize: 10,
    fontWeight: '600',
  },
  filterClearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    minHeight: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  filterPickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  filterPickerSheet: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  filterPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    borderRadius: radius.sm,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.pageBg,
  },
  filterChipActive: {
    backgroundColor: pmsAdminColors.primary,
    borderColor: pmsAdminColors.primary,
  },
  listingCard: {
    marginBottom: spacing.md,
    gap: 10,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  priceColumn: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  metaPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  typePill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  idPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  infoLines: { gap: 2 },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    maxWidth: '100%',
    flexShrink: 1,
  },
  pillAmber: { backgroundColor: '#FEF3C7' },
  pillGreen: { backgroundColor: '#FDF2F2' },
  pillRed: { backgroundColor: '#FEE2E2' },
  pillGray: { backgroundColor: '#F1F5F9' },
  cardActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cardBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    minHeight: 34,
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  cardBtnGreen: { borderColor: '#F5C2C4', backgroundColor: '#FDF2F2' },
  cardBtnAmber: { borderColor: '#FCD34D', backgroundColor: '#FFFBEB' },
  cardBtnRed: { borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' },
  changesBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: radius.sm,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  thumbStrip: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  thumbTile: {
    width: 76,
    height: 58,
    borderRadius: radius.sm,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#0F172A',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  thumbVideoFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1E293B',
  },
  coverBadge: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    backgroundColor: 'rgba(122, 46, 46, 0.9)',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
  },
  coverBadgeText: { fontSize: 9, fontWeight: '700' },
  paginationBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 12,
  },
  pageBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  pageBtnDisabled: {
    opacity: 0.45,
  },
  nbSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 10,
  },
  nbSearchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 0,
  },
  nbChipsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 8,
  },
  nbStatChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  nbStatChipActive: {
    backgroundColor: pmsAdminColors.primary,
    borderColor: pmsAdminColors.primary,
  },
  nbFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 12,
  },
  nbFilterPill: {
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
  nbFilterPillActive: {
    borderColor: pmsAdminColors.primary,
    backgroundColor: '#FDF2F2',
  },
  nbClearPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  nbCard: {
    padding: 0,
    overflow: 'hidden',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    marginBottom: spacing.md,
  },
  nbMediaBanner: {
    width: '100%',
    height: 176,
    backgroundColor: '#F1F5F9',
    position: 'relative',
  },
  nbHeroImage: {
    width: '100%',
    height: '100%',
  },
  nbHeroPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F1F5F9',
  },
  nbTopBadges: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  nbListingPill: {
    backgroundColor: pmsAdminColors.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  nbStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  nbBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  nbBottomBadges: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  nbDarkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  nbDarkPillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  nbCardBody: {
    padding: 14,
    gap: 11,
  },
  nbLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  nbSpecStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  nbSpecCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 4,
  },
  nbSpecDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#E2E8F0',
  },
  nbMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  nbPrimaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  nbPrimaryBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    backgroundColor: pmsAdminColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  nbSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
  },
});
