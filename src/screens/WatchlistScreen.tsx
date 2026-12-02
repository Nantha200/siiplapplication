import React, { useCallback, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useWatchlist, watchlistStore, type WatchlistItem } from '../api/watchlist';
import {
  AppText,
  Button,
  ErrorView,
  Icon,
  LoadingView,
  RemoteImage,
  Screen,
} from '../components';
import { colors, radius, spacing } from '../theme';
import type { RentListingType } from '../types/api';
import type { RootStackParamList } from '../types/navigation';
import { formatCurrency } from '../utils/format';
import { resolveMediaUrl } from '../utils/media';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export function WatchlistScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const { items, ready, error, reload, removeFromWatchlist } = useWatchlist();

  useFocusEffect(
    useCallback(() => {
      reload().catch(() => undefined);
    }, [reload])
  );

  const handleRemove = async (id: number | string, listingType?: RentListingType) => {
    try {
      await removeFromWatchlist(id, listingType);
    } catch {
      // Ignored
    }
  };

  // Filter state
  const [filterType, setFilterType] = useState<'ALL' | 'RENT' | 'LEASE'>('ALL');
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [confirmRemoveItem, setConfirmRemoveItem] = useState<WatchlistItem | null>(null);

  const displayedItems = items.filter(item => {
    if (filterType === 'ALL') return true;
    return item.listingType === filterType;
  });

  return (
    <Screen scroll={false} padded={false}>
      {/* Header matching Lease & Rent pages */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + spacing.xs, spacing.md) }]}>
        <View style={styles.topRow}>
          <View style={styles.headerTitles}>
            <View style={styles.brandRow}>
              <View style={styles.brandDot} />
              <AppText variant="caption" color={colors.primary} style={styles.brandSubtitle}>
                SAVED PROPERTIES
              </AppText>
            </View>
            <AppText variant="h2" color={colors.ink}>
              My Watchlist
            </AppText>
            <AppText variant="caption" color={colors.muted} style={styles.headerSubtitleText}>
              {displayedItems.length === 0
                ? 'No saved properties'
                : `${displayedItems.length} saved ${displayedItems.length === 1 ? 'property' : 'properties'}`}
            </AppText>
          </View>

          <Pressable
            style={styles.filterButton}
            onPress={() => setFilterModalVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Filter watchlist">
            <Icon name="sliders" size={13} color={colors.primary} strokeWidth={2.2} />
            <AppText variant="label" color={colors.ink} style={styles.filterButtonText}>
              {filterType === 'ALL' ? 'Filter' : filterType}
            </AppText>
          </Pressable>
        </View>
      </View>

      {/* Watchlist Items or Empty State */}
      {!ready && items.length === 0 ? (
        <LoadingView label="Loading your interested properties..." />
      ) : error && items.length === 0 ? (
        <ErrorView error={error} onRetry={() => reload().catch(() => undefined)} />
      ) : displayedItems.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconCircle}>
            <Icon name="heart" size={38} color="#D4AF37" strokeWidth={1.5} />
          </View>
          <AppText variant="h3" style={styles.emptyTitle}>
            No Saved Properties
          </AppText>
          <AppText variant="body" color={colors.muted} style={styles.emptyMessage}>
            {filterType !== 'ALL'
              ? `No ${filterType.toLowerCase()} properties found in your watchlist.`
              : 'Tap the heart icon on any rental, lease, or residential property to save it to your personal watchlist.'}
          </AppText>

          {filterType !== 'ALL' ? (
            <Button
              label="Reset Filter"
              variant="primary"
              onPress={() => setFilterType('ALL')}
              style={styles.emptyBtn}
            />
          ) : (
            <View style={styles.exploreActionsRow}>
              <Button
                label="Explore Rentals"
                variant="primary"
                onPress={() => nav.navigate('Tabs', { screen: 'RentTab' })}
                style={styles.exploreBtn}
              />
              <Button
                label="Explore Leases"
                variant="outline"
                onPress={() => nav.navigate('Tabs', { screen: 'LeaseTab' })}
                style={styles.exploreBtn}
              />
            </View>
          )}
        </View>
      ) : (
        <FlatList
          data={displayedItems}
          keyExtractor={item => `watchlist-${item.id}-${item.listingType}`}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom, 16) + 85 },
          ]}
          showsVerticalScrollIndicator={false}
          renderItem={({ item, index }) => {
            const isLease = item.listingType === 'LEASE';
            const priceStr = item.price ? formatCurrency(item.price) : 'On request';
            const priceTerm = isLease ? '/lease' : '/month';

            const rawImg = typeof item.imageUrl === 'string' ? item.imageUrl.trim() : '';
            const photoUri = rawImg ? resolveMediaUrl(rawImg) : '';

            // Clean dynamic amenities array (NO hardcoded fake tags)
            // Dynamic specs
            const hasBedrooms = Boolean(item.noOfBedrooms || item.bedroomType);
            const bedroomsLabel = item.bedroomType || (item.noOfBedrooms ? `${item.noOfBedrooms} BHK` : null);
            const hasArea = Boolean(item.areaSqft && item.areaSqft > 0);
            const areaLabel = hasArea ? `${item.areaSqft?.toLocaleString()} sq ft` : null;
            const hasBaths = Boolean(item.noOfBathrooms && item.noOfBathrooms > 0);
            const bathsLabel = hasBaths ? `${item.noOfBathrooms} ${item.noOfBathrooms === 1 ? 'Bath' : 'Baths'}` : null;
            const hasAnySpecs = hasBedrooms || hasArea || hasBaths;

            return (
              <View style={styles.cardContainer}>
                {/* Compact, Cleanly Aligned Card */}
                <View style={styles.card}>
                  {/* Hero Image Section - overflow hidden so image fills exactly */}
                  <View style={styles.imageSection}>
                    <RemoteImage
                      uri={photoUri}
                      fallbackText="No photo uploaded"
                      showLoadingText={false}
                      style={styles.heroImage}
                      aspectRatio={16 / 9}
                      rounded={false}
                    />

                    {/* Badge: Shows RENT / LEASE or propertyType dynamically */}
                    <View style={styles.typeBadge}>
                      {item.isPremium && (
                        <Icon name="crown" size={11} color="#D4AF37" fill="#D4AF37" strokeWidth={1} />
                      )}
                      <AppText style={styles.typeBadgeText}>
                        {isLease ? 'LEASE' : item.propertyType ? item.propertyType.toUpperCase() : 'RENT'}
                      </AppText>
                    </View>

                    <Pressable
                      style={styles.heartButtonCircle}
                      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                      onPress={() => setConfirmRemoveItem(item)}
                      accessibilityRole="button"
                      accessibilityLabel="Remove from watchlist">
                      <Icon name="heart" size={15} color="#EF4444" fill="#EF4444" strokeWidth={0} />
                    </Pressable>
                  </View>

                  {/* Property Info Content */}
                  <View style={styles.cardContent}>
                    {/* Location Pin & Name */}
                    {item.location ? (
                      <View style={styles.locationRow}>
                        <Icon name="mapPin" size={13} color="#94A3B8" strokeWidth={2} />
                        <AppText style={styles.locationText} numberOfLines={1}>
                          {item.location}
                        </AppText>
                      </View>
                    ) : null}

                    {/* Title */}
                    <AppText style={styles.propertyTitle} numberOfLines={1}>
                      {item.title}
                    </AppText>

                    {/* Price & Term: Correct /month for rent, /lease for lease */}
                    <View style={styles.priceRow}>
                      <AppText style={styles.priceAmount}>{priceStr}</AppText>
                      <AppText style={styles.priceTerm}>{priceTerm}</AppText>
                    </View>

                    {/* Dynamic Specs Row (Only shown if data exists) */}
                    {hasAnySpecs && (
                      <View style={styles.specsRow}>
                        {bedroomsLabel && (
                          <View style={styles.specItem}>
                            <Icon name="home" size={13} color="#0F172A" strokeWidth={2} />
                            <AppText style={styles.specText}>{bedroomsLabel}</AppText>
                          </View>
                        )}

                        {bedroomsLabel && (areaLabel || bathsLabel) && <View style={styles.specDivider} />}

                        {areaLabel && (
                          <View style={styles.specItem}>
                            <Icon name="maximize" size={12} color="#0F172A" strokeWidth={2} />
                            <AppText style={styles.specText}>{areaLabel}</AppText>
                          </View>
                        )}

                        {areaLabel && bathsLabel && <View style={styles.specDivider} />}

                        {bathsLabel && (
                          <View style={styles.specItem}>
                            <Icon name="bath" size={13} color="#0F172A" strokeWidth={2} />
                            <AppText style={styles.specText}>{bathsLabel}</AppText>
                          </View>
                        )}
                      </View>
                    )}

                    {/* Bottom Action Row: [View Details →] | [X] */}
                    <View style={styles.actionsRow}>
                      <Pressable
                        style={({ pressed }) => [
                          styles.viewDetailsBtn,
                          pressed && { opacity: 0.9 },
                        ]}
                        onPress={() =>
                          nav.navigate('RentDetail', {
                            id: item.id,
                            listingType: (item.listingType as RentListingType) || 'RENT',
                            initialImageUrl: photoUri || undefined,
                          })
                        }
                        accessibilityRole="button">
                        <AppText style={styles.viewDetailsBtnText}>View Details</AppText>
                        <Icon name="arrowRight" size={14} color="#FFFFFF" strokeWidth={2.2} />
                      </Pressable>

                      {/* Remove from Watchlist Button */}
                      <Pressable
                        style={styles.iconCircleBtn}
                        onPress={() => setConfirmRemoveItem(item)}
                        accessibilityRole="button"
                        accessibilityLabel="Remove from Watchlist">
                        <Icon name="x" size={16} color="#DC2626" strokeWidth={2.4} />
                      </Pressable>
                    </View>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Filter Modal */}
      <Modal
        visible={filterModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterModalVisible(false)}>
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setFilterModalVisible(false)}>
          <View style={styles.modalCard}>
            <AppText variant="h3" style={styles.modalTitle}>
              Filter Watchlist
            </AppText>
            <View style={styles.filterOptions}>
              {(['ALL', 'RENT', 'LEASE'] as const).map(fType => (
                <Pressable
                  key={fType}
                  style={[
                    styles.filterOptionItem,
                    filterType === fType && styles.filterOptionItemActive,
                  ]}
                  onPress={() => {
                    setFilterType(fType);
                    setFilterModalVisible(false);
                  }}>
                  <AppText
                    style={[
                      styles.filterOptionText,
                      filterType === fType && styles.filterOptionTextActive,
                    ]}>
                    {fType === 'ALL' ? 'All Properties' : fType === 'RENT' ? 'Rentals Only' : 'Leases Only'}
                  </AppText>
                  {filterType === fType && (
                    <Icon name="check" size={16} color="#FFFFFF" strokeWidth={2.5} />
                  )}
                </Pressable>
              ))}
            </View>
          </View>
        </Pressable>
      </Modal>

      {/* Remove from Watchlist Confirmation Modal */}
      <Modal
        visible={!!confirmRemoveItem}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmRemoveItem(null)}>
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setConfirmRemoveItem(null)}>
          <Pressable style={styles.modalCard} onPress={() => undefined}>
            <View style={styles.confirmIconCircle}>
              <Icon name="heart" size={22} color={colors.primary} strokeWidth={2} />
            </View>
            <AppText variant="h3" align="center" style={[styles.modalTitle, styles.confirmTitle]}>
              Remove from Watchlist?
            </AppText>
            <AppText variant="body" align="center" color={colors.muted} style={styles.confirmMessage}>
              {`Are you sure you want to remove ${confirmRemoveItem?.title || 'this property'} from your watchlist?`}
            </AppText>
            <View style={styles.confirmBtnRow}>
              <Pressable
                style={styles.confirmCancelBtn}
                onPress={() => setConfirmRemoveItem(null)}
                accessibilityRole="button">
                <AppText style={styles.confirmCancelText}>Cancel</AppText>
              </Pressable>
              <Pressable
                style={styles.confirmRemoveBtn}
                onPress={async () => {
                  const target = confirmRemoveItem;
                  setConfirmRemoveItem(null);
                  if (target) {
                    await handleRemove(target.id, target.listingType);
                  }
                }}
                accessibilityRole="button">
                <AppText style={styles.confirmRemoveText}>Remove</AppText>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  /* Header matching Lease & Rent pages */
  header: {
    backgroundColor: colors.white,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  brandSubtitle: {
    fontWeight: '800',
    letterSpacing: 0.8,
    fontSize: 10,
  },
  headerTitles: {
    flex: 1,
  },
  headerSubtitleText: {
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 2,
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.softBg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterButtonText: {
    fontWeight: '700',
    fontSize: 12,
  },

  /* Empty state */
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
  },
  emptyMessage: {
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
    fontSize: 13,
    marginBottom: 16,
  },
  emptyBtn: {
    minWidth: 150,
  },
  exploreActionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
    width: '100%',
  },
  exploreBtn: {
    flex: 1,
  },

  /* List & Clean Luxury Card */
  listContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    gap: 12,
  },
  cardContainer: {
    borderRadius: 18,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  imageSection: {
    width: '100%',
    aspectRatio: 16 / 9,
    position: 'relative',
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  heroImage: {
    width: '100%',
    height: '100%',
    borderRadius: 0,
  },
  typeBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  typeBadgeText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 10,
    letterSpacing: 0.6,
  },
  heartButtonCircle: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 3,
  },
  cardContent: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 3,
  },
  locationText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  propertyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 3,
    letterSpacing: -0.2,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    marginBottom: 8,
  },
  priceAmount: {
    fontSize: 18,
    fontWeight: '900',
    color: '#730000',
  },
  priceTerm: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  specsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingVertical: 4,
    marginBottom: 8,
  },
  specItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  specText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
  },
  specDivider: {
    width: 1,
    height: 12,
    backgroundColor: '#CBD5E1',
    marginHorizontal: 8,
  },
  amenitiesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  amenityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  amenityText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  interestStatusContainer: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  interestStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusOpen: {
    backgroundColor: '#EFF6FF',
  },
  statusFollowup: {
    backgroundColor: '#FEF9C3',
  },
  statusConverted: {
    backgroundColor: '#DCFCE7',
  },
  statusClosed: {
    backgroundColor: '#FEE2E2',
  },
  interestStatusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  followupNoteText: {
    fontSize: 11,
    color: '#64748B',
    fontStyle: 'italic',
    marginTop: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  viewDetailsBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#111827',
    paddingVertical: 9,
    borderRadius: 18,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  viewDetailsBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  iconCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },

  /* Modals */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 12,
  },
  filterOptions: {
    gap: 8,
  },
  filterOptionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterOptionItemActive: {
    backgroundColor: '#730000',
    borderColor: '#730000',
  },
  filterOptionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  filterOptionTextActive: {
    color: '#FFFFFF',
  },
  optionsList: {
    gap: 8,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  optionRowDanger: {
    borderBottomWidth: 0,
  },
  optionRowText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  confirmIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: '#F5D0D0',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
  },
  confirmTitle: {
    textAlign: 'center',
    marginBottom: 6,
  },
  confirmMessage: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 16,
  },
  confirmBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  confirmCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.ink,
  },
  confirmRemoveBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmRemoveText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
