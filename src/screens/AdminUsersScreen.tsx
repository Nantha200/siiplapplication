import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../components/AppText';
import { Icon } from '../components/Icon';
import { RoleGuard } from '../components/RoleGuard';
import { pmsAdminColors } from '../theme/pmsAdminColors';
import { getAdminUsers, type AdminRegisteredUser } from '../api/pmsAdmin';
import { toApiError } from '../api/errors';

const CUSTOMER_PAGE_SIZE = 10;

/**
 * Checks whether an account is awaiting verification.
 */
export function isAccountPendingVerification(
  user: AdminRegisteredUser,
): boolean {
  const status = String(user.accountStatus ?? '')
    .trim()
    .toUpperCase();
  return status === 'PENDING_VERIFICATION';
}

export function AdminUsersScreen() {
  return (
    <RoleGuard screenName="AdminUsers">
      <AdminUsersContent />
    </RoleGuard>
  );
}

function AdminUsersContent() {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();

  const isTablet = screenWidth >= 768;
  const isSmallPhone = screenWidth < 380;

  const [users, setUsers] = useState<AdminRegisteredUser[]>([]);
  const [totalRecords, setTotalRecords] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [page, setPage] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING'>('ALL');
  const [loadError, setLoadError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const fetchUsers = useCallback(
    async (isRefresh = false, requestedPage = 0) => {
      const requestId = ++requestIdRef.current;
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        let response = await getAdminUsers({
          page: requestedPage,
          size: CUSTOMER_PAGE_SIZE,
        });
        const validPage =
          response.totalPages > 0
            ? Math.min(requestedPage, response.totalPages - 1)
            : 0;
        if (validPage !== requestedPage) {
          response = await getAdminUsers({
            page: validPage,
            size: CUSTOMER_PAGE_SIZE,
          });
        }
        if (requestId !== requestIdRef.current) return;
        setPage(validPage);
        setUsers(response.records);
        setTotalRecords(response.totalElements);
        setTotalPages(response.totalPages);
        setLoadError(null);
      } catch (error) {
        if (requestId !== requestIdRef.current) return;
        const apiError = toApiError(error);
        setLoadError(
          apiError.status === 403
            ? 'Access denied. You do not have permission to view customers.'
            : apiError.status === 401
            ? 'Your session has expired. Please sign in again.'
            : apiError.message,
        );
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    fetchUsers(false, 0);
  }, [fetchUsers]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter(user => {
      if (statusFilter === 'PENDING' && !isAccountPendingVerification(user)) {
        return false;
      }
      if (!q) return true;
      const name = String(user.fullName ?? user.name ?? '').toLowerCase();
      const email = String(user.email ?? '').toLowerCase();
      const phone = String(user.mobileNumber ?? user.phone ?? '').toLowerCase();
      const id = String(user.id ?? '').toLowerCase();
      return (
        name.includes(q) ||
        email.includes(q) ||
        phone.includes(q) ||
        id.includes(q)
      );
    });
  }, [users, searchQuery, statusFilter]);

  const selectStatusFilter = (filter: 'ALL' | 'PENDING') => {
    setStatusFilter(filter);
    setPage(0);
    void fetchUsers(false, 0);
  };

  const changePage = (nextPage: number) => {
    const targetPage = Math.max(0, Math.min(totalPages - 1, nextPage));
    if (targetPage === page || loading || refreshing) return;
    void fetchUsers(false, targetPage);
  };

  const pageWindowSize = screenWidth < 430 ? 3 : 5;
  const pageWindowStart = Math.max(
    0,
    Math.min(
      page - Math.floor(pageWindowSize / 2),
      totalPages - pageWindowSize,
    ),
  );
  const visiblePages = Array.from(
    { length: Math.min(totalPages, pageWindowSize) },
    (_, index) => pageWindowStart + index,
  );

  // Accurate calculation of accounts awaiting verification on the current page
  const pendingCount = useMemo(() => {
    return users.filter(isAccountPendingVerification).length;
  }, [users]);

  return (
    <>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.contentContainer,
          { paddingBottom: insets.bottom + 28 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchUsers(true, page)}
            colors={[pmsAdminColors.primary]}
            tintColor={pmsAdminColors.primary}
          />
        }
        keyboardShouldPersistTaps="handled"
      >
        {/* Customers Header Card */}
        <View style={styles.headerCard}>
          <View style={styles.headerTopRow}>
            <View style={styles.headerTitleGroup}>
              <View style={styles.headerIconWrapper}>
                <Icon
                  name="users"
                  size={isSmallPhone ? 20 : 22}
                  color="#BE185D"
                />
              </View>
              <View style={styles.headerTitles}>
                <View style={styles.titleBadgeRow}>
                  <AppText
                    variant="h2"
                    color="#0F172A"
                    style={styles.screenTitle}
                  >
                    Customers
                  </AppText>
                  <View style={styles.managementBadge}>
                    <AppText style={styles.managementBadgeText}>
                      MANAGEMENT
                    </AppText>
                  </View>
                </View>
              </View>
            </View>

            <View style={styles.headerActions}>
              <Pressable
                style={({ pressed }) => [
                  styles.refreshButton,
                  pressed && styles.refreshButtonPressed,
                ]}
                onPress={() => fetchUsers(true, page)}
                accessibilityRole="button"
                accessibilityLabel="Refresh customers"
              >
                <Icon name="refresh" size={13} color="#475569" />
                {!isSmallPhone ? (
                  <AppText style={styles.refreshButtonText}>Refresh</AppText>
                ) : null}
              </Pressable>
            </View>
          </View>

          <AppText
            variant="caption"
            color="#64748B"
            style={styles.screenSubtitle}
          >
            View and monitor registered customer accounts.
          </AppText>
        </View>

        {/* Metric Tiles - Fully Responsive Grid */}
        <View
          style={[
            styles.metricRow,
            screenWidth < 360 && styles.metricRowStacked,
          ]}
        >
          {/* TOTAL CUSTOMERS */}
          <Pressable
            style={({ pressed }) => [
              styles.metricCard,
              isSmallPhone && styles.metricCardSmall,
              screenWidth < 360 && styles.metricCardStacked,
              statusFilter === 'ALL' && styles.metricCardSelected,
              pressed && styles.metricCardPressed,
            ]}
            onPress={() => selectStatusFilter('ALL')}
            accessibilityRole="button"
            accessibilityLabel="Show all customers"
            accessibilityState={{ selected: statusFilter === 'ALL' }}
          >
            <View style={styles.metricCardHeader}>
              <AppText style={styles.metricLabel} numberOfLines={1}>
                {isSmallPhone ? 'TOTAL' : 'TOTAL CUSTOMERS'}
              </AppText>
              <View style={styles.metricIconBoxPink}>
                <Icon
                  name="users"
                  size={isSmallPhone ? 15 : 18}
                  color="#BE185D"
                />
              </View>
            </View>
            <AppText style={styles.metricValue}>{totalRecords}</AppText>
            <AppText style={styles.metricSubtext} numberOfLines={1}>
              All customer accounts
            </AppText>
          </Pressable>

          {/* PENDING ON THIS PAGE */}
          <Pressable
            style={({ pressed }) => [
              styles.metricCard,
              styles.metricCardPending,
              isSmallPhone && styles.metricCardSmall,
              screenWidth < 360 && styles.metricCardStacked,
              statusFilter === 'PENDING' && styles.metricCardSelected,
              pressed && styles.metricCardPressed,
            ]}
            onPress={() => selectStatusFilter('PENDING')}
            accessibilityRole="button"
            accessibilityLabel="Show customers awaiting verification"
            accessibilityState={{ selected: statusFilter === 'PENDING' }}
          >
            <View style={styles.metricCardHeader}>
              <AppText style={styles.metricLabel} numberOfLines={1}>
                {isSmallPhone ? 'PENDING' : 'PENDING ON THIS PAGE'}
              </AppText>
              <View style={styles.metricIconBoxAmber}>
                <Icon
                  name="clock"
                  size={isSmallPhone ? 15 : 18}
                  color="#D97706"
                />
              </View>
            </View>
            <AppText style={styles.metricValue}>{pendingCount}</AppText>
            <AppText style={styles.metricSubtext} numberOfLines={1}>
              Awaiting account verification
            </AppText>
          </Pressable>
        </View>

        {/* Customer Directory Section */}
        <View style={styles.directoryCard}>
          <View style={styles.directoryHeader}>
            <AppText variant="h3" color="#0F172A" style={styles.directoryTitle}>
              Customer Directory
            </AppText>
            <AppText
              variant="caption"
              color="#64748B"
              style={styles.directorySubtitle}
            >
              Customer names, contact details and account type.
            </AppText>

            {/* Search Bar */}
            <View style={styles.searchBar}>
              <Icon name="search" size={16} color="#94A3B8" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search customers..."
                placeholderTextColor="#94A3B8"
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoCapitalize="none"
                autoCorrect={false}
                clearButtonMode="while-editing"
              />
              {searchQuery.length > 0 ? (
                <Pressable
                  onPress={() => setSearchQuery('')}
                  hitSlop={8}
                  accessibilityLabel="Clear search"
                >
                  <Icon name="x" size={16} color="#94A3B8" />
                </Pressable>
              ) : null}
            </View>

            {/* Subheader Counts Bar */}
            <View style={styles.countBar}>
              <AppText style={styles.countBarLeft} numberOfLines={1}>
                Showing{' '}
                <AppText style={styles.countBarBold}>
                  {filteredUsers.length}
                </AppText>{' '}
                of <AppText style={styles.countBarBold}>{users.length}</AppText>{' '}
                customers on this page
              </AppText>
              <AppText style={styles.countBarRight} numberOfLines={1}>
                {totalRecords === 0 ? 0 : page * CUSTOMER_PAGE_SIZE + 1}-
                {Math.min((page + 1) * CUSTOMER_PAGE_SIZE, totalRecords)} of{' '}
                {totalRecords} customers
              </AppText>
            </View>
          </View>

          {loadError ? (
            <AppText style={styles.errorMessage} accessibilityRole="alert">
              {loadError}
            </AppText>
          ) : null}

          {/* Directory Content / List */}
          {loading && !refreshing && users.length === 0 ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="small" color={pmsAdminColors.primary} />
              <AppText
                variant="caption"
                color="#64748B"
                style={styles.loadingText}
              >
                Loading customer directory…
              </AppText>
            </View>
          ) : loadError && users.length === 0 ? (
            <View style={styles.emptyContainer}>
              <AppText
                variant="label"
                color="#64748B"
                style={styles.emptyTitle}
              >
                Could not load customers
              </AppText>
              <Pressable
                style={styles.clearSearchButton}
                onPress={() => fetchUsers(true, page)}
                accessibilityRole="button"
              >
                <AppText style={styles.clearSearchButtonText}>
                  Try Again
                </AppText>
              </Pressable>
            </View>
          ) : filteredUsers.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Icon name="users" size={36} color="#CBD5E1" />
              <AppText
                variant="label"
                color="#64748B"
                style={styles.emptyTitle}
              >
                {searchQuery
                  ? 'No customers match your search'
                  : 'No registered customers found'}
              </AppText>
              {searchQuery ? (
                <Pressable
                  style={styles.clearSearchButton}
                  onPress={() => setSearchQuery('')}
                >
                  <AppText style={styles.clearSearchButtonText}>
                    Clear Search
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          ) : isTablet ? (
            /* Tablet/Wide Screen 4-Column Table View */
            <View style={styles.tableContainer}>
              <View style={styles.tableHeaderRow}>
                <AppText style={[styles.tableHeaderCell, { width: 50 }]}>
                  S.NO
                </AppText>
                <AppText style={[styles.tableHeaderCell, { flex: 1.5 }]}>
                  CUSTOMER
                </AppText>
                <AppText style={[styles.tableHeaderCell, { flex: 2 }]}>
                  CONTACT DETAILS
                </AppText>
                <AppText
                  style={[
                    styles.tableHeaderCell,
                    { width: 130, textAlign: 'center' },
                  ]}
                >
                  ACCOUNT TYPE
                </AppText>
              </View>
              {filteredUsers.map((user, index) => {
                const name = user.fullName || user.name || 'Unnamed Customer';
                const initial = name.trim().charAt(0).toUpperCase() || 'U';
                const email = user.email || '—';
                const phone = user.mobileNumber || user.phone || '—';
                const userId = user.id ? `#${user.id}` : '—';
                const isLast = index === filteredUsers.length - 1;

                return (
                  <View
                    key={String(user.id ?? index)}
                    style={[styles.tableRow, isLast && styles.customerRowLast]}
                  >
                    <View style={{ width: 50, alignItems: 'center' }}>
                      <AppText style={styles.sNoText}>{index + 1}</AppText>
                    </View>
                    <View
                      style={{
                        flex: 1.5,
                        flexDirection: 'row',
                        alignItems: 'center',
                      }}
                    >
                      <View style={styles.avatarCircle}>
                        <AppText style={styles.avatarText}>{initial}</AppText>
                      </View>
                      <View style={{ flex: 1 }}>
                        <AppText
                          variant="label"
                          color="#0F172A"
                          numberOfLines={1}
                        >
                          {name}
                        </AppText>
                        <AppText variant="caption" color="#64748B">
                          ID: {userId}
                        </AppText>
                      </View>
                    </View>
                    <View style={{ flex: 2, gap: 2 }}>
                      <View style={styles.contactItem}>
                        <Icon name="mail" size={13} color="#64748B" />
                        <AppText
                          variant="caption"
                          color="#475569"
                          numberOfLines={1}
                        >
                          {email}
                        </AppText>
                      </View>
                      <View style={styles.contactItem}>
                        <Icon name="phone" size={13} color="#64748B" />
                        <AppText
                          variant="caption"
                          color="#475569"
                          numberOfLines={1}
                        >
                          {phone}
                        </AppText>
                      </View>
                    </View>
                    <View style={{ width: 130, alignItems: 'center' }}>
                      <View style={styles.accountBadge}>
                        <Icon name="shield" size={12} color="#7C3AED" />
                        <AppText style={styles.accountBadgeText}>
                          {user.guestAccount ? 'Guest' : 'Registered'}
                        </AppText>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            /* Mobile Adaptive List View */
            <View style={styles.customerList}>
              {filteredUsers.map((user, index) => {
                const name = user.fullName || user.name || 'Unnamed Customer';
                const initial = name.trim().charAt(0).toUpperCase() || 'U';
                const email = user.email || '—';
                const phone = user.mobileNumber || user.phone || '—';
                const userId = user.id ? `#${user.id}` : '—';
                const isLast = index === filteredUsers.length - 1;

                return (
                  <View
                    key={String(user.id ?? index)}
                    style={[
                      styles.customerRow,
                      isLast && styles.customerRowLast,
                    ]}
                  >
                    {/* Top line: S.NO + Avatar + Customer Name & ID + Account Type Badge */}
                    <View style={styles.customerRowTop}>
                      <View style={styles.sNoCol}>
                        <AppText style={styles.sNoText}>{index + 1}</AppText>
                      </View>

                      <View style={styles.avatarCircle}>
                        <AppText style={styles.avatarText}>{initial}</AppText>
                      </View>

                      <View style={styles.customerInfoCol}>
                        <AppText
                          variant="label"
                          color="#0F172A"
                          style={styles.customerName}
                          numberOfLines={1}
                        >
                          {name}
                        </AppText>
                        <AppText
                          variant="caption"
                          color="#64748B"
                          style={styles.customerId}
                        >
                          ID: {userId}
                        </AppText>
                      </View>

                      <View style={styles.accountBadge}>
                        <Icon name="shield" size={11} color="#7C3AED" />
                        <AppText style={styles.accountBadgeText}>
                          {user.guestAccount ? 'Guest' : 'Registered'}
                        </AppText>
                      </View>
                    </View>

                    {/* Contact details: aligned cleanly under the customer info */}
                    <View style={styles.customerContactRow}>
                      <View style={styles.contactItem}>
                        <Icon name="mail" size={12} color="#64748B" />
                        <AppText
                          variant="caption"
                          color="#475569"
                          style={styles.contactText}
                          numberOfLines={1}
                        >
                          {email}
                        </AppText>
                      </View>

                      <View style={styles.contactItem}>
                        <Icon name="phone" size={12} color="#64748B" />
                        <AppText
                          variant="caption"
                          color="#475569"
                          style={styles.contactText}
                          numberOfLines={1}
                        >
                          {phone}
                        </AppText>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
          {totalPages > 1 ? (
            <View style={styles.pagination}>
              <Pressable
                style={({ pressed }) => [
                  styles.paginationButton,
                  isSmallPhone && styles.paginationButtonCompact,
                  (page === 0 || loading || refreshing) &&
                    styles.paginationButtonDisabled,
                  pressed &&
                    page > 0 &&
                    !loading &&
                    !refreshing &&
                    styles.paginationButtonPressed,
                ]}
                onPress={() => changePage(page - 1)}
                disabled={page === 0 || loading || refreshing}
                accessibilityRole="button"
                accessibilityLabel="Previous customer page"
              >
                <AppText style={styles.paginationButtonText}>
                  {isSmallPhone ? 'Prev' : 'Previous'}
                </AppText>
              </Pressable>
              <View style={styles.pageNumberGroup}>
                {visiblePages.map(pageNumber => (
                  <Pressable
                    key={pageNumber}
                    style={({ pressed }) => [
                      styles.pageNumberButton,
                      isSmallPhone && styles.pageNumberButtonCompact,
                      pageNumber === page && styles.pageNumberButtonActive,
                      pressed &&
                        !loading &&
                        !refreshing &&
                        styles.paginationButtonPressed,
                    ]}
                    onPress={() => changePage(pageNumber)}
                    disabled={loading || refreshing || pageNumber === page}
                    accessibilityRole="button"
                    accessibilityLabel={`Go to customer page ${pageNumber + 1}`}
                    accessibilityState={{
                      selected: pageNumber === page,
                      disabled: loading || refreshing || pageNumber === page,
                    }}
                  >
                    <AppText
                      style={[
                        styles.pageNumberText,
                        pageNumber === page && styles.pageNumberTextActive,
                      ]}
                    >
                      {pageNumber + 1}
                    </AppText>
                  </Pressable>
                ))}
              </View>
              <Pressable
                style={({ pressed }) => [
                  styles.paginationButton,
                  isSmallPhone && styles.paginationButtonCompact,
                  (page + 1 >= totalPages || loading || refreshing) &&
                    styles.paginationButtonDisabled,
                  pressed &&
                    page + 1 < totalPages &&
                    !loading &&
                    !refreshing &&
                    styles.paginationButtonPressed,
                ]}
                onPress={() => changePage(page + 1)}
                disabled={page + 1 >= totalPages || loading || refreshing}
                accessibilityRole="button"
                accessibilityLabel="Next customer page"
              >
                <AppText style={styles.paginationButtonText}>Next</AppText>
              </Pressable>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  contentContainer: {
    padding: 14,
  },

  /* Header Card */
  headerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    marginBottom: 14,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
  },
  headerIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FCE7F3',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitles: {
    flex: 1,
  },
  titleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  screenTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
  },
  managementBadge: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FBCFE8',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  managementBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#E11D48',
    letterSpacing: 0.5,
  },
  screenSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 8,
    lineHeight: 16,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  refreshButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 99,
    paddingHorizontal: 11,
    paddingVertical: 7,
    backgroundColor: '#F8FAFC',
  },
  refreshButtonPressed: {
    backgroundColor: '#F1F5F9',
  },
  refreshButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },

  /* Metric Summary Tiles */
  metricRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  metricRowStacked: {
    flexDirection: 'column',
  },
  metricCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  metricCardSelected: {
    borderColor: '#BE185D',
  },
  metricCardPressed: {
    opacity: 0.85,
  },
  metricCardSmall: {
    padding: 10,
  },
  metricCardStacked: {
    flex: 0,
  },
  metricCardPending: {
    borderBottomColor: '#F59E0B',
    borderBottomWidth: 3,
  },
  metricCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  metricLabel: {
    flex: 1,
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
    marginRight: 4,
  },
  metricValue: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
    marginVertical: 2,
  },
  metricSubtext: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  metricIconBoxPink: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#FDF2F8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  metricIconBoxAmber: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
  },

  /* Customer Directory Card */
  directoryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  directoryHeader: {
    marginBottom: 6,
  },
  directoryTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  directorySubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 40,
    marginTop: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    marginLeft: 8,
    paddingVertical: 0,
  },
  countBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    paddingTop: 10,
    paddingBottom: 6,
    marginTop: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  countBarLeft: {
    fontSize: 11,
    color: '#64748B',
  },
  countBarBold: {
    fontWeight: '700',
    color: '#0F172A',
  },
  countBarRight: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0F172A',
  },
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  paginationButton: {
    minWidth: 82,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  paginationButtonCompact: {
    minWidth: 52,
    paddingHorizontal: 6,
  },
  paginationButtonDisabled: {
    opacity: 0.45,
  },
  paginationButtonPressed: {
    backgroundColor: '#F1F5F9',
  },
  paginationButtonText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '600',
  },
  pageNumberGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pageNumberButton: {
    minWidth: 30,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    borderRadius: 7,
  },
  pageNumberButtonCompact: {
    minWidth: 24,
    paddingHorizontal: 3,
  },
  pageNumberButtonActive: {
    backgroundColor: '#BE185D',
  },
  pageNumberText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '600',
  },
  pageNumberTextActive: {
    color: '#FFFFFF',
  },

  /* Mobile Customer Rows */
  customerList: {
    marginTop: 2,
  },
  customerRow: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  customerRowLast: {
    borderBottomWidth: 0,
  },
  customerRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sNoCol: {
    width: 20,
    alignItems: 'center',
  },
  sNoText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
  },
  avatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#17365D',
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 8,
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  customerInfoCol: {
    flex: 1,
    marginRight: 6,
  },
  customerName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  customerId: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  accountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F5F3FF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  accountBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#7C3AED',
  },
  customerContactRow: {
    marginTop: 6,
    paddingLeft: 72,
    gap: 3,
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  contactText: {
    flex: 1,
    fontSize: 11,
    color: '#475569',
  },

  /* Tablet Table Styles */
  tableContainer: {
    marginTop: 6,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  tableHeaderCell: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },

  /* Loading & Empty States */
  loadingContainer: {
    paddingVertical: 28,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 12,
    color: '#64748B',
  },
  emptyContainer: {
    paddingVertical: 32,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
  },
  clearSearchButton: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
  },
  clearSearchButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: pmsAdminColors.primary,
  },
  errorMessage: {
    color: '#B91C1C',
    fontSize: 12,
    marginTop: 8,
  },
});
