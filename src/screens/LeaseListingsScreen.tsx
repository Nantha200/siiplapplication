import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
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
import { getLeaseProperties, rentMediaUrl } from '../api/rent';
import { isPropertyAvailableForCustomer } from '../utils/propertyOccupancyStore';
import { sessionStore } from '../api/auth';
import { AppText, Card, EmptyView, ErrorView, Icon, LoadingView, NetworkBanner, OwnerContactCard, RemoteImage, Screen, WatchlistHeartButton } from '../components';
import { useAsync } from '../hooks/useAsync';

import { colors, radius, shadow, spacing } from '../theme';
import type { RentProperty } from '../types/api';
import type { RootStackParamList } from '../types/navigation';
import { formatCurrency, formatSqft } from '../utils/format';
import { getCoverImageMedia } from '../utils/media';

type Nav = NativeStackNavigationProp<RootStackParamList>;


export function LeaseListingsScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const route = useRoute();
  const hasStackHeader = route.name === 'LeaseListings';
  const [session, setSession] = useState(sessionStore.getSession());
  useEffect(() => sessionStore.subscribe(setSession), []);
  const isOwner = session?.user?.role === 'OWNER' || session?.user?.role === 'ADMIN';
  const [selectedType, setSelectedType] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const { data: properties, loading, error, reload } = useAsync<RentProperty[]>(
    () => getLeaseProperties(),
    [],
    { cacheKey: 'lease_properties_0_100' },
  );

  const propertyTypes = useMemo(() => {
    const uniqueTypes = new Map<string, string>();
    properties?.forEach(property => {
      const propertyType = property.propertyType?.trim();
      if (propertyType) uniqueTypes.set(propertyType.toLowerCase(), propertyType);
    });
    return ['ALL', ...uniqueTypes.values()];
  }, [properties]);

  const filtered = useMemo(() => {
    if (!properties) return [];
    let list = properties.filter(isPropertyAvailableForCustomer);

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

    return list;
  }, [properties, selectedType, searchQuery]);

  return (
    <Screen scroll={false} padded={false}>
      {/* Header & Search Section */}
      <View
        style={[
          styles.header,
          { paddingTop: hasStackHeader ? spacing.sm : Math.max(insets.top + spacing.xs, spacing.md) },
        ]}>
        <View style={styles.topRow}>
          <View style={styles.flex}>
            <View style={styles.brandRow}>
              <View style={styles.brandDot} />
              <AppText variant="caption" color={colors.primary} style={styles.brandSubtitle}>
                RESIDENTIAL LEASE
              </AppText>
            </View>
            <AppText variant="h2" color={colors.ink}>
              Lease Properties
            </AppText>
          </View>
          {isOwner ? (
            <Pressable
              style={styles.postBtn}
              onPress={() => nav.navigate('RentalSubmit', { initialLookingFor: 'LEASE' })}
              accessibilityRole="button"
              accessibilityLabel="List Your Property for Lease">
              <Icon name="plusCircle" size={14} color={colors.white} />
              <AppText variant="caption" color={colors.white} style={styles.postBtnText}>
                List Lease
              </AppText>
            </Pressable>
          ) : null}
        </View>

        {/* Search Input Bar */}
        <View style={styles.searchBar}>
          <Icon name="search" size={18} color={colors.muted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search apartment, villa, or area..."
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
            clearButtonMode="while-editing"
          />
          {searchQuery.length > 0 ? (
            <Pressable
              onPress={() => setSearchQuery('')}
              accessibilityRole="button"
              accessibilityLabel="Clear search text">
              <AppText variant="caption" color={colors.muted} style={styles.clearBtn}>
                Clear
              </AppText>
            </Pressable>
          ) : null}
        </View>

        {/* Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabScrollContent}>
          {propertyTypes.map(type => {
            const active = selectedType === type;
            const count = properties
              ? type === 'ALL'
                ? properties.length
                : properties.filter(
                    p => p.propertyType?.trim().toLowerCase() === type.toLowerCase(),
                  ).length
              : 0;

            return (
              <Pressable
                key={type}
                onPress={() => setSelectedType(type)}
                style={[styles.tab, active && styles.tabActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}>
                <AppText
                  variant="caption"
                  color={active ? colors.white : colors.body}
                  style={styles.tabText}>
                  {type}
                </AppText>
                {properties && count > 0 ? (
                  <View style={[styles.badgeCount, active && styles.badgeCountActive]}>
                    <AppText
                      variant="caption"
                      color={active ? colors.primary : colors.muted}
                      style={styles.badgeCountText}>
                      {count}
                    </AppText>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Network / Offline / Stale Status Banner */}
      <NetworkBanner />

      {/* Main Content States */}
      {loading && !properties ? (
        <LoadingView label="Loading verified lease listings..." />
      ) : error && (!properties || properties.length === 0) ? (
        <ErrorView error={error} onRetry={reload} />
      ) : filtered.length === 0 ? (
        <EmptyView
          icon="inbox"
          title="No Lease Properties Found"
          message={
            searchQuery
              ? `No lease properties match "${searchQuery}". Try a different keyword or filter.`
              : `We couldn't find any lease listings matching ${selectedType}.`
          }
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => String(item.id)}
          numColumns={2}
          columnWrapperStyle={styles.columnWrapper}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom, 12) + 90 },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={reload}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          renderItem={({ item, index }) => {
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
            const primaryPrice = item.leaseAmount || item.monthlyRent;
            const priceStr = primaryPrice ? formatCurrency(primaryPrice) : 'Contact for pricing';
            const locationStr = [item.area, item.city].filter(Boolean).join(', ') || 'Bengaluru';
            const titleStr =
              item.aboutProperty ||
              `${item.bedroomType || ''} ${item.propertyType || 'Property'}`.trim() ||
              'Residential Lease Unit';

            return (
              <Card
                style={styles.card}
                onPress={() =>
                  nav.navigate('RentDetail', { id: item.id, listingType: 'LEASE', initialImageUrl: imgUrl || undefined })
                }
                accessibilityRole="button"
                accessibilityLabel={`${titleStr}, ${priceStr} in ${locationStr}`}>
                {/* Media Container */}
                <View style={styles.imageContainer}>
                  <RemoteImage
                    uri={imgUrl}
                    fallbackText="No photo uploaded"
                    showLoadingText={false}
                    style={styles.image}
                    aspectRatio={4 / 3}
                  />
                  <View style={styles.badgeRow}>
                    <View style={styles.leaseTag}>
                      <AppText variant="caption" color={colors.white} style={styles.badgeText}>
                        LEASE
                      </AppText>
                    </View>
                    <WatchlistHeartButton
                      item={{
                        id: item.id,
                        listingType: 'LEASE',
                        title: titleStr,
                        price: primaryPrice || 0,
                        location: locationStr,
                        propertyType: item.propertyType,
                        bedroomType: item.bedroomType,
                        areaSqft: item.areaSqft,
                        noOfBedrooms: item.noOfBedrooms,
                        noOfBathrooms: item.noOfBathrooms,
                        amenities: item.amenities,
                        isPremium: true,
                        imageUrl: imgUrl,
                        addedAt: new Date().toISOString(),
                      }}
                      size={28}
                      iconSize={14}
                    />
                  </View>
                </View>

                {/* Content Body */}
                <View style={styles.cardBody}>
                  {/* Price */}
                  <AppText variant="h3" color={colors.primary} style={styles.priceText} numberOfLines={1}>
                    {priceStr}
                  </AppText>

                  {/* Property Title & Location */}
                  <AppText variant="label" color={colors.ink} numberOfLines={1} style={styles.title}>
                    {titleStr}
                  </AppText>

                  <View style={styles.locationRow}>
                    <Icon name="mapPin" size={12} color={colors.primary} />
                    <AppText variant="caption" color={colors.body} numberOfLines={1} style={styles.locationText}>
                      {locationStr}
                    </AppText>
                  </View>

                  {/* Feature & Specification Chips */}
                  <View style={styles.specRow}>
                    {item.propertyType ? (
                      <View style={styles.specChip}>
                        <AppText variant="caption" color={colors.body} style={styles.specChipText} numberOfLines={1}>
                          {item.propertyType}
                        </AppText>
                      </View>
                    ) : null}
                    {item.areaSqft ? (
                      <View style={styles.specChip}>
                        <AppText variant="caption" color={colors.body} style={styles.specChipText} numberOfLines={1}>
                          {formatSqft(item.areaSqft)}
                        </AppText>
                      </View>
                    ) : null}
                  </View>

                  {/* Owner Contact (Free unlocks for first 5) */}
                  <OwnerContactCard
                    propertyId={item.id}
                    propertyType="LEASE"
                    propertyTitle={titleStr}
                    propertyLocation={locationStr}
                    propertyPrice={primaryPrice ?? undefined}
                    propertyCategory={item.propertyType}
                    compact
                  />
                </View>
              </Card>
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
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
    marginBottom: spacing.sm,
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
  postBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 3,
    borderRadius: radius.pill,
    gap: 5,
    ...shadow.card,
  },
  postBtnText: {
    fontWeight: '700',
    fontSize: 12,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    marginBottom: spacing.sm,
    gap: spacing.xs,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: colors.ink,
    padding: 0,
  },
  clearBtn: {
    fontWeight: '600',
    fontSize: 11,
    paddingHorizontal: 4,
  },
  tabScrollContent: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
    paddingVertical: spacing.xs,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 1,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: colors.white,
    gap: 6,
  },
  tabActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabText: {
    fontWeight: '700',
    fontSize: 12,
  },
  badgeCount: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.pill,
  },
  badgeCountActive: {
    backgroundColor: colors.white,
  },
  badgeCountText: {
    fontSize: 10,
    fontWeight: '800',
  },
  listContent: {
    padding: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  columnWrapper: {
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  card: {
    flex: 1,
    maxWidth: '48.5%',
    marginBottom: spacing.sm,
    padding: 0,
    overflow: 'hidden',
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  imageContainer: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    position: 'relative',
  },
  image: {
    width: '100%',
  },
  badgeRow: {
    position: 'absolute',
    top: spacing.xs,
    left: spacing.xs,
    right: spacing.xs,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badgeLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  leaseTag: {
    backgroundColor: colors.primaryDark,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 2,
    borderRadius: radius.xs,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  typeBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  typeBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  cardBody: {
    padding: spacing.sm,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  priceWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  priceText: {
    fontWeight: '800',
    fontSize: 14,
    marginBottom: 2,
  },
  priceDurationText: {
    fontWeight: '600',
    marginLeft: 2,
  },
  durationPill: {
    backgroundColor: colors.white,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  durationLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  title: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 2,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
    marginBottom: 4,
  },
  locationText: {
    flex: 1,
    fontSize: 11,
  },
  specRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 4,
  },
  specChip: {
    backgroundColor: colors.white,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.xs,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  specChipText: {
    fontSize: 10,
  },
  spec: {
    alignItems: 'flex-start',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.pill,
    gap: 4,
  },
  callBtnText: {
    fontWeight: '700',
    fontSize: 12,
  },
  visitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.softBg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  visitBtnText: {
    fontWeight: '600',
    fontSize: 12,
  },
  detailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginLeft: 'auto',
  },
  detailsBtnText: {
    fontWeight: '700',
    fontSize: 13,
  },
});
