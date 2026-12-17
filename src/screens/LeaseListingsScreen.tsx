import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getAllRentalListings, getLeaseProperties, rentMediaUrl } from '../api/rent';
import { isPropertyAvailableForCustomer } from '../utils/propertyOccupancyStore';
import { sessionStore } from '../api/auth';
import {
  AppText,
  EmptyView,
  ErrorView,
  Icon,
  NetworkBanner,
  OwnerContactCard,
  RemoteImage,
  Screen,
  WatchlistHeartButton,
} from '../components';
import { useAsync } from '../hooks/useAsync';

import { colors, radius, spacing } from '../theme';
import type { RentProperty } from '../types/api';
import type { RootStackParamList } from '../types/navigation';
import { formatCurrency, formatSqft } from '../utils/format';
import { getCoverImageMedia } from '../utils/media';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type ListingMode = 'ALL' | 'RENT' | 'LEASE';
type SortMode = 'FEATURED' | 'LOW_TO_HIGH' | 'HIGH_TO_LOW';

export function LeaseListingsScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const route = useRoute();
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
  const hasStackHeader = route.name === 'LeaseListings';
  const [session, setSession] = useState(sessionStore.getSession());
  useEffect(() => sessionStore.subscribe(setSession), []);
  const isOwner = session?.user?.role === 'OWNER' || session?.user?.role === 'ADMIN';

  const [listingMode, setListingMode] = useState<ListingMode>(hasStackHeader ? 'LEASE' : 'ALL');
  const [selectedType, setSelectedType] = useState('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('FEATURED');
  const [searchQuery, setSearchQuery] = useState('');

  const { data: properties, loading, error, reload } = useAsync<RentProperty[]>(
    () => (hasStackHeader ? getLeaseProperties() : getAllRentalListings()),
    [hasStackHeader],
    { cacheKey: hasStackHeader ? 'lease_properties_0_100' : 'explore_all_properties_0_100' },
  );

  const availableProperties = useMemo(
    () => (properties ?? []).filter(isPropertyAvailableForCustomer),
    [properties],
  );

  const modeScopedProperties = useMemo(() => {
    if (listingMode === 'ALL') return availableProperties;
    return availableProperties.filter(p => {
      const lt = String(p.listingType || '').toUpperCase();
      return listingMode === 'LEASE' ? lt === 'LEASE' : lt !== 'LEASE';
    });
  }, [availableProperties, listingMode]);

  const rentCount = useMemo(
    () => availableProperties.filter(p => String(p.listingType || '').toUpperCase() !== 'LEASE').length,
    [availableProperties],
  );
  const leaseCount = useMemo(
    () => availableProperties.filter(p => String(p.listingType || '').toUpperCase() === 'LEASE').length,
    [availableProperties],
  );

  const propertyTypes = useMemo(() => {
    const uniqueTypes = new Map<string, string>();
    modeScopedProperties.forEach(property => {
      const propertyType = property.propertyType?.trim();
      if (propertyType) uniqueTypes.set(propertyType.toLowerCase(), propertyType);
    });
    return ['ALL', ...uniqueTypes.values()];
  }, [modeScopedProperties]);

  const filtered = useMemo(() => {
    let list = modeScopedProperties;

    if (selectedType !== 'ALL') {
      list = list.filter(
        p => p.propertyType?.trim().toLowerCase() === selectedType.toLowerCase(),
      );
    }

    if (searchQuery.trim().length > 0) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(p => {
        const title = (p.aboutProperty || p.propertyTitle || p.bedroomType || p.propertyType || '').toLowerCase();
        const area = (p.area || '').toLowerCase();
        const city = (p.city || '').toLowerCase();
        const desc = (p.description || '').toLowerCase();
        return title.includes(q) || area.includes(q) || city.includes(q) || desc.includes(q);
      });
    }

    if (sortMode !== 'FEATURED') {
      list = [...list].sort((a, b) => {
        const isLeaseA = String(a.listingType || '').toUpperCase() === 'LEASE';
        const isLeaseB = String(b.listingType || '').toUpperCase() === 'LEASE';
        const priceA = (isLeaseA ? a.leaseAmount || a.monthlyRent : a.monthlyRent || a.leaseAmount) || 0;
        const priceB = (isLeaseB ? b.leaseAmount || b.monthlyRent : b.monthlyRent || b.leaseAmount) || 0;
        return sortMode === 'LOW_TO_HIGH' ? priceA - priceB : priceB - priceA;
      });
    }

    return list;
  }, [modeScopedProperties, selectedType, searchQuery, sortMode]);

  const cycleSortMode = () => {
    setSortMode(prev =>
      prev === 'FEATURED' ? 'LOW_TO_HIGH' : prev === 'LOW_TO_HIGH' ? 'HIGH_TO_LOW' : 'FEATURED',
    );
  };

  return (
    <View style={styles.screenBg}>
      <Screen scroll={false} padded={false}>
      {/* InfoNest Navy App Header */}
      <View
        style={[
          styles.header,
          { paddingTop: hasStackHeader ? spacing.sm : Math.max(insets.top + spacing.xs, 20) },
        ]}>
        <Image
          source={require('../assets/onboard_villa.jpg')}
          style={styles.headerBgImage}
          resizeMode="cover"
        />
        <View style={styles.topRow}>
          <View style={styles.flex}>
            <View style={styles.brandRow}>
              <View style={styles.brandDot} />
              <AppText variant="caption" color="#F5C2C4" style={styles.brandSubtitle}>
                {hasStackHeader ? 'RESIDENTIAL LEASE' : 'DISCOVER PROPERTIES'}
              </AppText>
            </View>
            <AppText variant="h2" color="#FFFFFF" style={styles.headerTitle}>
              {hasStackHeader ? 'Lease Properties' : 'Explore Homes'}
            </AppText>
          </View>
          {isOwner ? (
            <Pressable
              style={styles.postBtn}
              onPress={() => nav.navigate('RentalSubmit', { initialLookingFor: listingMode === 'RENT' ? 'RENT' : 'LEASE' })}
              accessibilityRole="button"
              accessibilityLabel="List Your Property">
              <Icon name="plusCircle" size={14} color="#17365D" />
              <AppText variant="caption" color="#17365D" style={styles.postBtnText}>
                List Home
              </AppText>
            </Pressable>
          ) : (
            <Pressable
              style={styles.sortPill}
              onPress={cycleSortMode}
              accessibilityRole="button"
              accessibilityLabel="Change sort order">
              <Icon name="sliders" size={13} color="#FFFFFF" />
              <AppText variant="caption" color="#FFFFFF" style={styles.sortPillText}>
                {sortMode === 'FEATURED' ? 'Sort' : sortMode === 'LOW_TO_HIGH' ? 'Price ↑' : 'Price ↓'}
              </AppText>
            </Pressable>
          )}
        </View>

        {/* Search Input Bar */}
        <View style={styles.searchBar}>
          <Icon name="search" size={17} color="#64748B" />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search area, city, BHK, or villa..."
            placeholderTextColor="#94A3B8"
            style={styles.searchInput}
            clearButtonMode="while-editing"
          />
          {searchQuery.length > 0 ? (
            <Pressable
              onPress={() => setSearchQuery('')}
              accessibilityRole="button"
              accessibilityLabel="Clear search text">
              <Icon name="x" size={16} color="#64748B" />
            </Pressable>
          ) : null}
        </View>

        {/* Rent / Lease / All Mode Segmented Bar when in Explore Tab */}
        {!hasStackHeader ? (
          <View style={styles.modeSegmentRow}>
            {([
              { id: 'ALL' as const, label: `All (${availableProperties.length})` },
              { id: 'RENT' as const, label: `Rent (${rentCount})` },
              { id: 'LEASE' as const, label: `Lease (${leaseCount})` },
            ]).map(seg => {
              const active = listingMode === seg.id;
              return (
                <Pressable
                  key={seg.id}
                  onPress={() => {
                    setListingMode(seg.id);
                    setSelectedType('ALL');
                  }}
                  style={[styles.modeSegmentPill, active && styles.modeSegmentPillActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}>
                  <AppText
                    variant="caption"
                    color={active ? '#17365D' : '#CBD5E1'}
                    style={[styles.modeSegmentText, active && styles.modeSegmentTextActive]}>
                    {seg.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>

      {/* Filter Chips Strip + Results Bar */}
      <View style={styles.filterBarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabScrollContent}>
          {propertyTypes.map(type => {
            const active = selectedType === type;
            const count =
              type === 'ALL'
                ? modeScopedProperties.length
                : modeScopedProperties.filter(
                    p => p.propertyType?.trim().toLowerCase() === type.toLowerCase(),
                  ).length;

            return (
              <Pressable
                key={type}
                onPress={() => setSelectedType(type)}
                style={[styles.tab, active && styles.tabActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}>
                <AppText
                  variant="caption"
                  color={active ? '#FFFFFF' : '#17365D'}
                  style={styles.tabText}>
                  {type === 'ALL' ? 'All Types' : type}
                </AppText>
                <View style={[styles.badgeCount, active && styles.badgeCountActive]}>
                  <AppText
                    variant="caption"
                    color={active ? '#17365D' : '#64748B'}
                    style={styles.badgeCountText}>
                    {count}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Network / Offline / Stale Status Banner */}
      <NetworkBanner />

      {/* Main Content States */}
      {loading && !properties ? (
        <ScrollView
          contentContainerStyle={[styles.listContent, { paddingBottom: Math.max(insets.bottom, 12) + 92 }]}
          showsVerticalScrollIndicator={false}>
          {[0, 1, 2].map(idx => (
            <Animated.View key={`explore-skel-${idx}`} style={[styles.skeletonCard, { opacity: shimmerAnim }]}>
              <View style={styles.skeletonMedia} />
              <View style={styles.skeletonBody}>
                <View style={[styles.skeletonLine, { width: '48%', height: 20 }]} />
                <View style={[styles.skeletonLine, { width: '78%', height: 15 }]} />
                <View style={[styles.skeletonLine, { width: '58%', height: 12 }]} />
                <View style={styles.skeletonGrid} />
              </View>
            </Animated.View>
          ))}
        </ScrollView>
      ) : error && (!properties || properties.length === 0) ? (
        <ErrorView error={error} onRetry={reload} />
      ) : filtered.length === 0 ? (
        <EmptyView
          icon="inbox"
          title="No Matching Properties"
          message={
            searchQuery
              ? `No properties match "${searchQuery}". Try clearing filters or searching another locality.`
              : `No properties found under ${selectedType === 'ALL' ? listingMode : selectedType}.`
          }
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => `${item.listingType || 'PROP'}-${item.id}`}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom, 12) + 92 },
          ]}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View style={styles.resultsBar}>
              <View style={styles.resultsCountRow}>
                <View style={styles.resultsGreenDot} />
                <AppText variant="caption" color="#334155" style={styles.resultsCountText}>
                  {filtered.length} Verified {filtered.length === 1 ? 'Property' : 'Properties'}
                </AppText>
              </View>
              <Pressable
                onPress={cycleSortMode}
                style={styles.resultsSortChip}
                accessibilityRole="button">
                <Icon name="sliders" size={12} color="#17365D" />
                <AppText variant="caption" color="#17365D" style={styles.resultsSortText}>
                  {sortMode === 'FEATURED' ? 'Featured' : sortMode === 'LOW_TO_HIGH' ? 'Price: Low → High' : 'Price: High → Low'}
                </AppText>
              </Pressable>
            </View>
          }
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={reload}
              colors={['#17365D']}
              tintColor="#17365D"
            />
          }
          renderItem={({ item }) => {
            const isLease = String(item.listingType || '').toUpperCase() === 'LEASE';
            const listingType = isLease ? 'LEASE' : 'RENT';
            const directImage =
              (typeof item.primaryImageUrl === 'string' && item.primaryImageUrl) ||
              (typeof item.imageUrl === 'string' && item.imageUrl) ||
              (typeof (item as any).coverImageUrl === 'string' && (item as any).coverImageUrl);

            const rawMedia = Array.isArray(item.media) && item.media.length > 0
              ? item.media
              : Array.isArray((item as any).mediaFiles) && (item as any).mediaFiles.length > 0
                ? (item as any).mediaFiles
                : [];

            const coverMedia = getCoverImageMedia(rawMedia);
            const resolvedFromMedia = rentMediaUrl(
              coverMedia?.fileUrl ||
                coverMedia?.mediaUrl ||
                coverMedia?.url ||
                coverMedia?.path ||
                coverMedia?.filePath,
            );

            const imgUrl = (directImage ? rentMediaUrl(directImage) : resolvedFromMedia) || '';
            const primaryPrice = isLease
              ? item.leaseAmount || item.monthlyRent
              : item.monthlyRent || item.leaseAmount;
            const priceStr = primaryPrice ? formatCurrency(primaryPrice) : 'On request';
            const locationStr = [item.area, item.city].filter(Boolean).join(', ') || 'Bengaluru';
            const titleStr =
              item.aboutProperty ||
              item.propertyTitle ||
              `${item.bedroomType || ''} ${item.propertyType || 'Property'}`.trim() ||
              'Verified Residence';
            const bhkLabel = item.bedroomType || (item.noOfBedrooms ? `${item.noOfBedrooms} BHK` : null);
            const durationStr = isLease ? (item.leaseDuration || item.depositDuration || 'Fixed Lease') : 'Monthly Rent';

            return (
              <Pressable
                style={({ pressed }) => [styles.card, pressed && { opacity: 0.96 }]}
                onPress={() =>
                  nav.navigate('RentDetail', { id: item.id, listingType, initialImageUrl: imgUrl || undefined })
                }
                accessibilityRole="button"
                accessibilityLabel={`${titleStr}, ${priceStr} in ${locationStr}`}>
                {/* Spacious 16:9 Media Cover */}
                <View style={styles.imageContainer}>
                  <RemoteImage
                    uri={imgUrl}
                    fallbackText="No photo uploaded"
                    showLoadingText={false}
                    style={styles.image}
                    aspectRatio={16 / 9}
                    rounded={false}
                  />
                  <View style={styles.badgeRow}>
                    <View style={styles.leftImageBadges}>
                      <View style={[styles.leaseTag, isLease ? styles.tagTeal : styles.tagNavy]}>
                        <AppText variant="caption" color="#FFFFFF" style={styles.badgeText}>
                          {isLease ? 'FOR LEASE' : 'FOR RENT'}
                        </AppText>
                      </View>
                      <View style={styles.verifiedGlassTag}>
                        <Icon name="shield" size={10} color="#FFFFFF" />
                        <AppText variant="caption" color="#FFFFFF" style={styles.verifiedGlassText}>
                          Verified
                        </AppText>
                      </View>
                    </View>
                    <WatchlistHeartButton
                      item={{
                        id: item.id,
                        listingType,
                        title: titleStr,
                        price: primaryPrice || 0,
                        location: locationStr,
                        propertyType: item.propertyType,
                        bedroomType: item.bedroomType,
                        areaSqft: item.areaSqft,
                        noOfBedrooms: item.noOfBedrooms,
                        noOfBathrooms: item.noOfBathrooms,
                        amenities: item.amenities,
                        isPremium: isLease,
                        imageUrl: imgUrl,
                        addedAt: new Date().toISOString(),
                      }}
                      size={34}
                      iconSize={16}
                    />
                  </View>
                  <View style={styles.bottomImageBadges}>
                    <View style={styles.imageDarkPill}>
                      <Icon name="mapPin" size={11} color="#FFFFFF" />
                      <AppText variant="caption" color="#FFFFFF" style={styles.imageDarkPillText} numberOfLines={1}>
                        {item.city || locationStr}
                      </AppText>
                    </View>
                    {rawMedia.length > 0 ? (
                      <View style={styles.imageDarkPill}>
                        <Icon name="image" size={11} color="#FFFFFF" />
                        <AppText variant="caption" color="#FFFFFF" style={styles.imageDarkPillText}>
                          {rawMedia.length}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                </View>

                {/* Content Body */}
                <View style={styles.cardBody}>
                  <View style={styles.priceRow}>
                    <View style={styles.priceWrap}>
                      <AppText variant="h3" color="#17365D" style={styles.priceText} numberOfLines={1}>
                        {priceStr}
                      </AppText>
                      <AppText variant="caption" color="#64748B" style={styles.priceDurationText}>
                        {isLease ? ' /lease' : ' /month'}
                      </AppText>
                    </View>
                    <View style={styles.durationPill}>
                      <AppText variant="caption" color="#17365D" style={styles.durationLabel} numberOfLines={1}>
                        {durationStr}
                      </AppText>
                    </View>
                  </View>

                  <AppText variant="label" color="#0F172A" numberOfLines={1} style={styles.title}>
                    {titleStr}
                  </AppText>

                  <View style={styles.locationRow}>
                    <Icon name="mapPin" size={13} color="#940106" />
                    <AppText variant="caption" color="#64748B" numberOfLines={1} style={styles.locationText}>
                      {locationStr}
                    </AppText>
                  </View>

                  {/* Feature & Specification Strip (NoBroker-style 3-Col) */}
                  <View style={styles.nbSpecStrip}>
                    <View style={styles.nbSpecCol}>
                      <View style={styles.nbSpecIconRow}>
                        <Icon name="bed" size={12} color="#17365D" />
                        <AppText variant="label" color="#17365D" numberOfLines={1}>
                          {bhkLabel || item.propertyType || 'Home'}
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
                          {item.areaSqft ? formatSqft(item.areaSqft) : 'Standard'}
                        </AppText>
                      </View>
                      <AppText variant="caption" color="#64748B" numberOfLines={1}>
                        Built-up Area
                      </AppText>
                    </View>
                    <View style={styles.nbSpecDivider} />
                    <View style={styles.nbSpecCol}>
                      <View style={styles.nbSpecIconRow}>
                        <Icon name="home" size={11} color="#0F172A" />
                        <AppText variant="label" color="#0F172A" numberOfLines={1}>
                          {item.furnishingType || durationStr}
                        </AppText>
                      </View>
                      <AppText variant="caption" color="#64748B" numberOfLines={1}>
                        {item.furnishingType ? 'Furnishing' : 'Term'}
                      </AppText>
                    </View>
                  </View>

                  {Array.isArray(item.amenities) && item.amenities.length > 0 ? (
                    <View style={styles.amenityPreviewRow}>
                      {item.amenities.slice(0, 3).map((amenity, aIdx) => (
                        <View key={`am-${aIdx}`} style={styles.amenityMiniChip}>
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

                  {/* Footer CTA + Owner Contact */}
                  <View style={styles.cardFooterRow}>
                    <View style={{ flex: 1 }}>
                      <OwnerContactCard
                        propertyId={item.id}
                        propertyType={listingType}
                        propertyTitle={titleStr}
                        propertyLocation={locationStr}
                        propertyPrice={primaryPrice ?? undefined}
                        propertyCategory={item.propertyType}
                        compact
                      />
                    </View>
                    <Pressable
                      onPress={() =>
                        nav.navigate('RentDetail', { id: item.id, listingType, initialImageUrl: imgUrl || undefined })
                      }
                      style={styles.detailsPillBtn}
                      accessibilityRole="button">
                      <AppText variant="caption" color="#FFFFFF" style={styles.detailsPillText}>
                        Details
                      </AppText>
                      <Icon name="arrowRight" size={12} color="#FFFFFF" />
                    </Pressable>
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  screenBg: { flex: 1, backgroundColor: '#F4F7FB' },
  flex: { flex: 1 },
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
    marginBottom: spacing.sm,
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
  headerTitle: {
    fontWeight: '900',
  },
  postBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    gap: 5,
  },
  postBtnText: {
    fontWeight: '800',
    fontSize: 12,
  },
  sortPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.pill,
    gap: 5,
  },
  sortPillText: {
    fontWeight: '700',
    fontSize: 11.5,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: colors.ink,
    padding: 0,
  },
  modeSegmentRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    padding: 4,
    borderRadius: radius.pill,
  },
  modeSegmentPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeSegmentPillActive: {
    backgroundColor: '#FFFFFF',
  },
  modeSegmentText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  modeSegmentTextActive: {
    fontWeight: '800',
  },
  filterBarWrap: {
    paddingTop: 10,
    paddingBottom: 4,
  },
  tabScrollContent: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: 2,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: '#DCE5F0',
    backgroundColor: colors.white,
    gap: 6,
  },
  tabActive: {
    backgroundColor: '#17365D',
    borderColor: '#17365D',
  },
  tabText: {
    fontWeight: '700',
    fontSize: 12,
  },
  badgeCount: {
    backgroundColor: '#EEF4FA',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.pill,
  },
  badgeCountActive: {
    backgroundColor: '#FFFFFF',
  },
  badgeCountText: {
    fontSize: 10,
    fontWeight: '800',
  },
  listContent: {
    padding: spacing.md,
    gap: 14,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#DCE5F0',
    shadowColor: '#17365D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  imageContainer: {
    width: '100%',
    backgroundColor: '#E2E8F0',
    position: 'relative',
  },
  image: {
    width: '100%',
  },
  badgeRow: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  leaseTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  tagNavy: {
    backgroundColor: 'rgba(23, 54, 93, 0.92)',
  },
  tagTeal: {
    backgroundColor: 'rgba(148, 1, 6, 0.94)',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  cardBody: {
    padding: 14,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  priceWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  priceText: {
    fontWeight: '900',
    fontSize: 19,
  },
  priceDurationText: {
    fontWeight: '600',
    fontSize: 12,
    marginLeft: 2,
  },
  durationPill: {
    backgroundColor: '#FDF2F2',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBEAE3',
  },
  durationLabel: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 3,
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
  },
  specRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  specChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F4F7FB',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  specChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#EDF2F7',
  },
  detailsPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#17365D',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  detailsPillText: {
    fontSize: 12,
    fontWeight: '800',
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
  resultsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  resultsCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  resultsGreenDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#940106',
  },
  resultsCountText: {
    fontWeight: '700',
    fontSize: 12.5,
  },
  resultsSortChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  resultsSortText: {
    fontWeight: '700',
    fontSize: 11,
  },
  leftImageBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  verifiedGlassTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  verifiedGlassText: {
    fontSize: 10,
    fontWeight: '700',
  },
  bottomImageBadges: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  imageDarkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    maxWidth: '72%',
  },
  imageDarkPillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  amenityPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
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
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    marginBottom: 14,
  },
  skeletonMedia: {
    width: '100%',
    height: 190,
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
