import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useWatchlist, type WatchlistItem } from '../api/watchlist';
import {
  AppText,
  Button,
  ErrorView,
  Icon,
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
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      reload().catch(() => undefined);
    }, [reload])
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await reload();
    } catch {
      // handled by hook
    } finally {
      setRefreshing(false);
    }
  };

  const handleRemove = async (id: number | string, listingType?: RentListingType) => {
    try {
      await removeFromWatchlist(id, listingType);
    } catch {
      // Ignored
    }
  };

  // Inline segmented filter state
  const [filterType, setFilterType] = useState<'ALL' | 'RENT' | 'LEASE'>('ALL');
  const [confirmRemoveItem, setConfirmRemoveItem] = useState<WatchlistItem | null>(null);
  const shimmerAnim = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, { toValue: 0.9, duration: 850, useNativeDriver: true }),
        Animated.timing(shimmerAnim, { toValue: 0.45, duration: 850, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [shimmerAnim]);

  const rentCount = items.filter(item => item.listingType !== 'LEASE').length;
  const leaseCount = items.filter(item => item.listingType === 'LEASE').length;

  const displayedItems = items.filter(item => {
    if (filterType === 'ALL') return true;
    return filterType === 'LEASE' ? item.listingType === 'LEASE' : item.listingType !== 'LEASE';
  });

  return (
    <View style={styles.screenBg}>
      <Screen scroll={false} padded={false}>
      {/* InfoNest Navy App Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + spacing.xs, 20) }]}>
        <Image
          source={require('../assets/onboard_villa.jpg')}
          style={styles.headerBgImage}
          resizeMode="cover"
        />
        <View style={styles.topRow}>
          <View style={styles.headerTitles}>
            <View style={styles.brandRow}>
              <View style={styles.brandDot} />
              <AppText variant="caption" color="#F5C2C4" style={styles.brandSubtitle}>
                SAVED COLLECTION
              </AppText>
            </View>
            <AppText variant="h2" color="#FFFFFF" style={styles.headerTitle}>
              My Watchlist
            </AppText>
          </View>

          <View style={styles.savedCountBadge}>
            <Icon name="heart" size={13} color="#FFFFFF" fill="#FFFFFF" />
            <AppText variant="caption" color="#FFFFFF" style={styles.savedCountText}>
              {items.length} Saved
            </AppText>
          </View>
        </View>

        {/* Inline Segmented Tabs (All | Rent | Lease) */}
        <View style={styles.segmentRow}>
          {([
            { id: 'ALL' as const, label: `All (${items.length})` },
            { id: 'RENT' as const, label: `Rent (${rentCount})` },
            { id: 'LEASE' as const, label: `Lease (${leaseCount})` },
          ]).map(seg => {
            const active = filterType === seg.id;
            return (
              <Pressable
                key={seg.id}
                onPress={() => setFilterType(seg.id)}
                style={[styles.segmentPill, active && styles.segmentPillActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}>
                <AppText
                  variant="caption"
                  color={active ? '#17365D' : '#CBD5E1'}
                  style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {seg.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Watchlist Items or Empty State */}
      {!ready && items.length === 0 ? (
        <ScrollView
          contentContainerStyle={[styles.listContent, { paddingBottom: Math.max(insets.bottom, 16) + 92 }]}
          showsVerticalScrollIndicator={false}>
          {[0, 1].map(idx => (
            <Animated.View key={`wl-skel-${idx}`} style={[styles.skeletonCard, { opacity: shimmerAnim }]}>
              <View style={styles.skeletonMedia} />
              <View style={styles.skeletonBody}>
                <View style={[styles.skeletonLine, { width: '48%', height: 20 }]} />
                <View style={[styles.skeletonLine, { width: '76%', height: 15 }]} />
                <View style={styles.skeletonGrid} />
              </View>
            </Animated.View>
          ))}
        </ScrollView>
      ) : error && items.length === 0 ? (
        <ErrorView error={error} onRetry={handleRefresh} />
      ) : displayedItems.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyCard}>
            <Animated.View
              style={[
                styles.emptyIconCircle,
                {
                  transform: [
                    {
                      scale: shimmerAnim.interpolate({
                        inputRange: [0.45, 0.9],
                        outputRange: [0.96, 1.06],
                      }),
                    },
                  ],
                },
              ]}>
              <Icon name="heart" size={32} color="#17365D" fill="#E0E7FF" strokeWidth={1.8} />
            </Animated.View>
            <AppText variant="h3" style={styles.emptyTitle}>
              {filterType !== 'ALL' ? `No ${filterType.toLowerCase()} properties saved` : 'Your Watchlist Is Empty'}
            </AppText>
            <AppText variant="body" color={colors.muted} style={styles.emptyMessage}>
              {filterType !== 'ALL'
                ? `Switch to All or explore verified ${filterType.toLowerCase()} homes to shortlist favourites.`
                : 'Tap the heart icon on any verified rental or lease home to shortlist and compare it here.'}
            </AppText>

            {filterType !== 'ALL' ? (
              <Button
                label="Show All Saved"
                variant="primary"
                onPress={() => setFilterType('ALL')}
                style={styles.emptyBtn}
              />
            ) : (
              <View style={styles.exploreActionsRow}>
                <Button
                  label="Explore Homes"
                  variant="primary"
                  onPress={() => nav.navigate('Tabs', { screen: 'LeaseTab' })}
                  style={styles.exploreBtn}
                />
                <Button
                  label="Browse Rent"
                  variant="outline"
                  onPress={() => nav.navigate('RentListings')}
                  style={styles.exploreBtn}
                />
              </View>
            )}
          </View>
        </View>
      ) : (
        <FlatList
          data={displayedItems}
          keyExtractor={item => `watchlist-${item.id}-${item.listingType}`}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom, 16) + 92 },
          ]}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View style={styles.resultsBar}>
              <View style={styles.resultsCountRow}>
                <Icon name="heart" size={13} color="#EF4444" fill="#EF4444" />
                <AppText variant="caption" color="#334155" style={styles.resultsCountText}>
                  {displayedItems.length} Shortlisted {displayedItems.length === 1 ? 'Home' : 'Homes'}
                </AppText>
              </View>
              <Pressable
                onPress={() => nav.navigate('Tabs', { screen: 'LeaseTab' })}
                style={styles.exploreMoreChip}
                accessibilityRole="button">
                <AppText variant="caption" color="#17365D" style={styles.exploreMoreChipText}>
                  Explore More
                </AppText>
                <Icon name="arrowRight" size={12} color="#17365D" />
              </Pressable>
            </View>
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={['#17365D']}
              tintColor="#17365D"
            />
          }
          renderItem={({ item }) => {
            const isLease = item.listingType === 'LEASE';
            const priceStr = item.price ? formatCurrency(item.price) : 'On request';
            const priceTerm = isLease ? '/lease' : '/month';

            const rawImg = typeof item.imageUrl === 'string' ? item.imageUrl.trim() : '';
            const photoUri = rawImg ? resolveMediaUrl(rawImg) : '';

            const bedroomsLabel = item.bedroomType || (item.noOfBedrooms ? `${item.noOfBedrooms} BHK` : null);
            const areaLabel = item.areaSqft && item.areaSqft > 0 ? `${item.areaSqft.toLocaleString()} sq ft` : null;
            const bathsLabel =
              item.noOfBathrooms && item.noOfBathrooms > 0
                ? `${item.noOfBathrooms} ${item.noOfBathrooms === 1 ? 'Bath' : 'Baths'}`
                : null;
            const hasAnySpecs = Boolean(bedroomsLabel || areaLabel || bathsLabel);

            return (
              <Pressable
                style={({ pressed }) => [styles.card, pressed && { opacity: 0.96 }]}
                onPress={() =>
                  nav.navigate('RentDetail', {
                    id: item.id,
                    listingType: (item.listingType as RentListingType) || 'RENT',
                    initialImageUrl: photoUri || undefined,
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={`${item.title}, ${priceStr}`}>
                <View style={styles.imageSection}>
                  <RemoteImage
                    uri={photoUri}
                    fallbackText="No photo uploaded"
                    showLoadingText={false}
                    style={styles.heroImage}
                    aspectRatio={16 / 9}
                    rounded={false}
                  />

                  <View style={[styles.typeBadge, isLease ? styles.typeBadgeTeal : styles.typeBadgeNavy]}>
                    {item.isPremium ? (
                      <Icon name="crown" size={11} color="#FFFFFF" strokeWidth={1.8} />
                    ) : null}
                    <AppText style={styles.typeBadgeText}>
                      {isLease ? 'FOR LEASE' : item.propertyType ? item.propertyType.toUpperCase() : 'FOR RENT'}
                    </AppText>
                  </View>

                  <Pressable
                    style={styles.heartButtonCircle}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    onPress={() => setConfirmRemoveItem(item)}
                    accessibilityRole="button"
                    accessibilityLabel="Remove from watchlist">
                    <Icon name="heart" size={16} color="#EF4444" fill="#EF4444" strokeWidth={0} />
                  </Pressable>

                  {item.location ? (
                    <View style={styles.imageBottomPill}>
                      <Icon name="mapPin" size={11} color="#FFFFFF" />
                      <AppText variant="caption" color="#FFFFFF" style={styles.imageBottomPillText} numberOfLines={1}>
                        {item.location}
                      </AppText>
                    </View>
                  ) : null}
                </View>

                <View style={styles.cardContent}>
                  <View style={styles.priceTopRow}>
                    <View style={styles.priceRow}>
                      <AppText style={styles.priceAmount}>{priceStr}</AppText>
                      <AppText style={styles.priceTerm}>{priceTerm}</AppText>
                    </View>
                    {item.propertyType ? (
                      <View style={styles.categoryChip}>
                        <AppText style={styles.categoryChipText}>{item.propertyType}</AppText>
                      </View>
                    ) : null}
                  </View>

                  <AppText style={styles.propertyTitle} numberOfLines={1}>
                    {item.title}
                  </AppText>

                  {item.location ? (
                    <View style={styles.locationRow}>
                      <Icon name="mapPin" size={13} color="#940106" strokeWidth={2.2} />
                      <AppText style={styles.locationText} numberOfLines={1}>
                        {item.location}
                      </AppText>
                    </View>
                  ) : null}

                  {hasAnySpecs ? (
                    <View style={styles.nbSpecStrip}>
                      <View style={styles.nbSpecCol}>
                        <View style={styles.nbSpecIconRow}>
                          <Icon name="bed" size={12} color="#17365D" />
                          <AppText variant="label" color="#17365D" numberOfLines={1}>
                            {bedroomsLabel || item.propertyType || 'Home'}
                          </AppText>
                        </View>
                        <AppText variant="caption" color="#64748B" numberOfLines={1}>
                          Config
                        </AppText>
                      </View>
                      <View style={styles.nbSpecDivider} />
                      <View style={styles.nbSpecCol}>
                        <View style={styles.nbSpecIconRow}>
                          <Icon name="maximize" size={11} color="#0F172A" />
                          <AppText variant="label" color="#0F172A" numberOfLines={1}>
                            {areaLabel || 'Standard'}
                          </AppText>
                        </View>
                        <AppText variant="caption" color="#64748B" numberOfLines={1}>
                          Area
                        </AppText>
                      </View>
                      <View style={styles.nbSpecDivider} />
                      <View style={styles.nbSpecCol}>
                        <View style={styles.nbSpecIconRow}>
                          <Icon name={bathsLabel ? 'bath' : 'home'} size={11} color="#0F172A" />
                          <AppText variant="label" color="#0F172A" numberOfLines={1}>
                            {bathsLabel || (isLease ? 'Lease' : 'Rent')}
                          </AppText>
                        </View>
                        <AppText variant="caption" color="#64748B" numberOfLines={1}>
                          {bathsLabel ? 'Baths' : 'Listing'}
                        </AppText>
                      </View>
                    </View>
                  ) : null}

                  {Array.isArray(item.amenities) && item.amenities.length > 0 ? (
                    <View style={styles.amenityPreviewRow}>
                      {item.amenities.slice(0, 3).map((amenity, aIdx) => (
                        <View key={`wl-am-${aIdx}`} style={styles.amenityMiniChip}>
                          <AppText variant="caption" color="#475569" style={styles.amenityMiniText} numberOfLines={1}>
                            {String(amenity)}
                          </AppText>
                        </View>
                      ))}
                      {item.amenities.length > 3 ? (
                        <AppText variant="caption" color="#17365D" style={styles.amenityMoreText}>
                          +{item.amenities.length - 3} more
                        </AppText>
                      ) : null}
                    </View>
                  ) : null}

                  <View style={styles.actionsRow}>
                    <Pressable
                      style={({ pressed }) => [styles.viewDetailsBtn, pressed && { opacity: 0.9 }]}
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

                    <Pressable
                      style={styles.iconCircleBtn}
                      onPress={() => setConfirmRemoveItem(item)}
                      accessibilityRole="button"
                      accessibilityLabel="Remove from Watchlist">
                      <Icon name="trash" size={15} color="#DC2626" strokeWidth={2} />
                    </Pressable>
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}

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
              <Icon name="heart" size={22} color="#17365D" strokeWidth={2} />
            </View>
            <AppText variant="h3" align="center" style={[styles.modalTitle, styles.confirmTitle]}>
              Remove from Watchlist?
            </AppText>
            <AppText variant="body" align="center" color={colors.muted} style={styles.confirmMessage}>
              {`Are you sure you want to remove "${confirmRemoveItem?.title || 'this property'}" from your saved list?`}
            </AppText>
            <View style={styles.confirmBtnRow}>
              <Pressable
                style={styles.confirmCancelBtn}
                onPress={() => setConfirmRemoveItem(null)}
                accessibilityRole="button">
                <AppText style={styles.confirmCancelText}>Keep Saved</AppText>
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
    </View>
  );
}

const styles = StyleSheet.create({
  screenBg: {
    flex: 1,
    backgroundColor: '#F4F7FB',
  },
  header: {
    backgroundColor: '#17365D',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#0F2440',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 6,
  },
  headerBgImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0.22,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  brandDot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
    backgroundColor: '#940106',
  },
  brandSubtitle: {
    fontWeight: '800',
    letterSpacing: 0.9,
    fontSize: 10,
  },
  headerTitles: {
    flex: 1,
  },
  headerTitle: {
    fontWeight: '900',
  },
  savedCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  savedCountText: {
    fontWeight: '800',
    fontSize: 11.5,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    padding: 4,
    borderRadius: radius.pill,
  },
  segmentPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentPillActive: {
    backgroundColor: '#FFFFFF',
  },
  segmentText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  segmentTextActive: {
    fontWeight: '800',
  },

  /* Empty state */
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  emptyCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DCE5F0',
    shadowColor: '#17365D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  emptyFeatureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 18,
  },
  emptyFeaturePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  emptyFeatureText: {
    fontSize: 11,
    fontWeight: '700',
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#EEF4FA',
    borderWidth: 1,
    borderColor: '#DCE5F0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
  },
  emptyMessage: {
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 290,
    fontSize: 13,
    marginBottom: 18,
  },
  emptyBtn: {
    minWidth: 140,
    minHeight: 40,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  exploreActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: spacing.xs,
    width: '100%',
  },
  exploreBtn: {
    flex: 1,
    minHeight: 40,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
  },

  /* List & InfoNest Cards */
  listContent: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    gap: 14,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#17365D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#DCE5F0',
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
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  typeBadgeNavy: {
    backgroundColor: 'rgba(23, 54, 93, 0.92)',
  },
  typeBadgeTeal: {
    backgroundColor: 'rgba(148, 1, 6, 0.94)',
  },
  typeBadgeText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 10,
    letterSpacing: 0.6,
  },
  heartButtonCircle: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 3,
  },
  cardContent: {
    padding: 14,
  },
  priceTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  priceAmount: {
    fontSize: 19,
    fontWeight: '900',
    color: '#17365D',
  },
  priceTerm: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  categoryChip: {
    backgroundColor: '#EEF4FA',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  categoryChipText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#17365D',
  },
  propertyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
    letterSpacing: -0.2,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 10,
  },
  locationText: {
    flex: 1,
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '500',
  },
  specsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  specPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F4F7FB',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  specText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#EDF2F7',
  },
  viewDetailsBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#17365D',
    paddingVertical: 10,
    borderRadius: 14,
  },
  viewDetailsBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  iconCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    justifyContent: 'center',
    alignItems: 'center',
  },

  /* Modals */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
    shadowColor: '#0F2440',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 8,
  },
  confirmIconCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#EEF4FA',
    borderWidth: 1,
    borderColor: '#DCE5F0',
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
    marginBottom: 18,
  },
  confirmBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  confirmCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#F4F7FB',
    borderWidth: 1,
    borderColor: '#DCE5F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#17365D',
  },
  confirmRemoveBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmRemoveText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  resultsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  resultsCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  resultsCountText: {
    fontWeight: '700',
    fontSize: 12.5,
  },
  exploreMoreChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  exploreMoreChipText: {
    fontWeight: '700',
    fontSize: 11,
  },
  imageBottomPill: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    maxWidth: '75%',
  },
  imageBottomPillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  nbSpecStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 9,
    paddingHorizontal: 6,
    marginBottom: 10,
  },
  nbSpecCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 4,
  },
  nbSpecDivider: {
    width: 1,
    height: 26,
    backgroundColor: '#E2E8F0',
  },
  nbSpecIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  amenityPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  amenityMiniChip: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  amenityMiniText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  amenityMoreText: {
    fontSize: 11,
    fontWeight: '700',
  },
  skeletonCard: {
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE5F0',
    overflow: 'hidden',
  },
  skeletonMedia: {
    width: '100%',
    height: 185,
    backgroundColor: '#E2E8F0',
  },
  skeletonBody: {
    padding: 14,
    gap: 10,
  },
  skeletonLine: {
    borderRadius: 6,
    backgroundColor: '#E2E8F0',
  },
  skeletonGrid: {
    height: 48,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    marginTop: 4,
  },
});
