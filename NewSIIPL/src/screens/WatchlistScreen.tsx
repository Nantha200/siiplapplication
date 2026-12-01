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
import { colors, spacing } from '../theme';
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
  const [moreOptionsItem, setMoreOptionsItem] = useState<WatchlistItem | null>(null);

  const displayedItems = items.filter(item => {
    if (filterType === 'ALL') return true;
    return item.listingType === filterType;
  });

  return (
    <Screen scroll={false} padded={false}>
      {/* Luxury Dark Header matching screenshot - compact and elegant */}
      <View style={[styles.darkHeader, { paddingTop: Math.max(insets.top + 8, 28) }]}>
        <View style={styles.headerGlowTopRight} pointerEvents="none" />
        <View style={styles.headerGlowBottomLeft} pointerEvents="none" />

        <View style={styles.headerTopRow}>
          {/* Glowing Golden Heart Icon */}
          <View style={styles.goldHeartBadgeOuter}>
            <View style={styles.goldHeartBadgeInner}>
              <Icon name="heart" size={18} color="#F3E5AB" fill="#F3E5AB" strokeWidth={0} />
            </View>
          </View>

          {/* Title & dynamic count */}
          <View style={styles.headerTitles}>
            <AppText variant="h2" style={styles.headerTitleText}>
              My <AppText variant="h2" style={styles.headerTitleGold}>Watchlist</AppText>
            </AppText>
            <AppText variant="caption" style={styles.headerSubtitleText}>
              {displayedItems.length === 0
                ? 'No saved properties'
                : `${displayedItems.length} saved ${displayedItems.length === 1 ? 'property' : 'properties'}`}
            </AppText>
          </View>

          {/* Glassmorphic Pill Filter Button */}
          <Pressable
            style={styles.filterButton}
            onPress={() => setFilterModalVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Filter watchlist">
            <Icon name="sliders" size={13} color="#E2E8F0" strokeWidth={2.2} />
            <AppText variant="label" style={styles.filterButtonText}>
              {filterType === 'ALL' ? 'Filter' : filterType}
            </AppText>
          </Pressable>
        </View>

        {/* Cursive Tagline with Heart */}
        <View style={styles.taglineRow}>
          <AppText style={styles.taglineText}>
            Your dream properties, saved for later
          </AppText>
          <View style={styles.taglineHeart}>
            <Icon name="heart" size={11} color="#C5A880" strokeWidth={1.5} />
          </View>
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
            const rawAmenities = Array.isArray(item.amenities)
              ? item.amenities
              : typeof item.amenities === 'string'
              ? item.amenities
                  .split(',')
                  .map((s: string) => s.trim())
                  .filter((s: string) => Boolean(s) && !s.startsWith('['))
              : [];
            const amenitiesList: string[] = rawAmenities.slice(0, 3);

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
                      onPress={() => handleRemove(item.id, item.listingType)}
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

                    {/* Amenities Pill Row (Only displayed if property actually has amenities) */}
                    {amenitiesList.length > 0 && (
                      <View style={styles.amenitiesContainer}>
                        {amenitiesList.map((amenity, idx) => {
                          const lower = amenity.toLowerCase();
                          let iconName: 'shield' | 'car' | 'waves' | 'check' = 'check';
                          if (lower.includes('gate') || lower.includes('security') || lower.includes('community')) {
                            iconName = 'shield';
                          } else if (lower.includes('car') || lower.includes('park')) {
                            iconName = 'car';
                          } else if (lower.includes('pool') || lower.includes('swim') || lower.includes('water')) {
                            iconName = 'waves';
                          }

                          return (
                            <View key={`amenity-${idx}`} style={styles.amenityPill}>
                              <Icon name={iconName} size={11} color="#475569" strokeWidth={2} />
                              <AppText style={styles.amenityText} numberOfLines={1}>
                                {amenity}
                              </AppText>
                            </View>
                          );
                        })}
                      </View>
                    )}

                    {Boolean(item.status) && (
                      <View style={styles.interestStatusContainer}>
                        <View style={[
                          styles.interestStatusBadge,
                          item.status?.toUpperCase() === 'CONVERTED' ? styles.statusConverted :
                          item.status?.toUpperCase() === 'REFOLLOWUP' ? styles.statusFollowup :
                          item.status?.toUpperCase() === 'CLOSED' || item.status?.toUpperCase() === 'NOT_INTERESTED' ? styles.statusClosed :
                          styles.statusOpen,
                        ]}>
                          <Icon
                            name={
                              item.status?.toUpperCase() === 'CONVERTED' ? 'check' :
                              item.status?.toUpperCase() === 'REFOLLOWUP' ? 'clock' :
                              item.status?.toUpperCase() === 'CLOSED' || item.status?.toUpperCase() === 'NOT_INTERESTED' ? 'alert' :
                              'inbox'
                            }
                            size={11}
                            color={
                              item.status?.toUpperCase() === 'CONVERTED' ? '#166534' :
                              item.status?.toUpperCase() === 'REFOLLOWUP' ? '#854D0E' :
                              item.status?.toUpperCase() === 'CLOSED' || item.status?.toUpperCase() === 'NOT_INTERESTED' ? '#991B1B' :
                              '#1E40AF'
                            }
                          />
                          <AppText style={[
                            styles.interestStatusText,
                            item.status?.toUpperCase() === 'CONVERTED' ? { color: '#166534' } :
                            item.status?.toUpperCase() === 'REFOLLOWUP' ? { color: '#854D0E' } :
                            item.status?.toUpperCase() === 'CLOSED' || item.status?.toUpperCase() === 'NOT_INTERESTED' ? { color: '#991B1B' } :
                            { color: '#1E40AF' },
                          ]}>
                            {item.status?.toUpperCase() === 'CONVERTED' ? 'Application In Progress' :
                             item.status?.toUpperCase() === 'REFOLLOWUP' ? 'Follow-up Scheduled' :
                             item.status?.toUpperCase() === 'CLOSED' ? 'Closed' :
                             item.status?.toUpperCase() === 'NOT_INTERESTED' ? 'Archived' :
                             'Interest Logged'}
                          </AppText>
                        </View>
                        {Boolean(item.followupNote) && (
                          <AppText style={styles.followupNoteText} numberOfLines={2}>
                            "{item.followupNote}"
                          </AppText>
                        )}
                      </View>
                    )}

                    {/* Bottom Action Row: [View Details →] | [...] */}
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

                      {/* More Options Button */}
                      <Pressable
                        style={styles.iconCircleBtn}
                        onPress={() => setMoreOptionsItem(item)}
                        accessibilityRole="button"
                        accessibilityLabel="More options">
                        <Icon name="moreHorizontal" size={16} color="#1E293B" strokeWidth={2.5} />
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

      {/* More Options Modal */}
      <Modal
        visible={!!moreOptionsItem}
        transparent
        animationType="fade"
        onRequestClose={() => setMoreOptionsItem(null)}>
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setMoreOptionsItem(null)}>
          <View style={styles.modalCard}>
            <AppText variant="h3" style={styles.modalTitle}>
              Property Options
            </AppText>
            {moreOptionsItem && (
              <View style={styles.optionsList}>
                <Pressable
                  style={styles.optionRow}
                  onPress={() => {
                    const it = moreOptionsItem;
                    setMoreOptionsItem(null);
                    nav.navigate('RentDetail', {
                      id: it.id,
                      listingType: (it.listingType as RentListingType) || 'RENT',
                    });
                  }}>
                  <Icon name="externalLink" size={17} color="#1E293B" />
                  <AppText style={styles.optionRowText}>View Full Details</AppText>
                </Pressable>

                <Pressable
                  style={[styles.optionRow, { borderTopWidth: 1, borderTopColor: '#F1F5F9', marginTop: 4 }]}
                  onPress={async () => {
                    const it = moreOptionsItem;
                    setMoreOptionsItem(null);
                    if (it) {
                      await handleRemove(it.id, it.listingType);
                    }
                  }}>
                  <Icon name="x" size={17} color="#DC2626" />
                  <AppText style={[styles.optionRowText, { color: '#DC2626' }]}>
                    Remove from Watchlist
                  </AppText>
                </Pressable>
              </View>
            )}
          </View>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  /* Compact Header */
  darkHeader: {
    backgroundColor: '#0F1720',
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    position: 'relative',
    overflow: 'hidden',
  },
  headerGlowTopRight: {
    position: 'absolute',
    top: -40,
    right: -40,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(212, 175, 55, 0.08)',
  },
  headerGlowBottomLeft: {
    position: 'absolute',
    bottom: -60,
    left: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(212, 175, 55, 0.05)',
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  goldHeartBadgeOuter: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(212, 175, 55, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  goldHeartBadgeInner: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#231B15',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitles: {
    flex: 1,
    marginLeft: 12,
  },
  headerTitleText: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  headerTitleGold: {
    color: '#D4AF37',
    fontWeight: '800',
  },
  headerSubtitleText: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 1,
    fontWeight: '500',
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  filterButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
  taglineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 12,
    paddingLeft: 2,
  },
  taglineText: {
    fontStyle: 'italic',
    color: '#CBD5E1',
    fontSize: 13,
    letterSpacing: 0.2,
  },
  taglineHeart: {
    transform: [{ translateY: 1 }],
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
});
