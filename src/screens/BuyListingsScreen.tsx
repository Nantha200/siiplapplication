import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import {
  endCustomerSearch,
  heartbeatCustomerSearch,
  startCustomerSearch,
  submitCustomerSearch,
  updateCustomerSearch,
} from '../api/customerActivity';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { getProperties } from '../api/properties';
import { AppText, Card, EmptyView, ErrorView, Icon, LoadingView, OwnerContactCard, RemoteImage, Screen } from '../components';
import { useAsync } from '../hooks/useAsync';
import { colors, radius, spacing } from '../theme';
import type { Property } from '../types/api';
import type { RootStackParamList } from '../types/navigation';
import { formatCurrency, formatSqft } from '../utils/format';
import { getCoverImageMedia, resolveMediaUrl } from '../utils/media';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const TYPES = ['All', 'PLOT', 'HOUSE', 'APARTMENT'];

export function BuyListingsScreen() {
  const nav = useNavigation<Nav>();
  const [selectedType, setSelectedType] = useState('All');
  const searchSessionRef = useRef<number | string | null>(null);
  const { data: properties, loading, error, reload } = useAsync<Property[]>(getProperties, []);

  useEffect(() => {
    let active = true;
    let heartbeat: ReturnType<typeof setInterval> | null = null;

    const startSearch = async () => {
      try {
        const sessionId = await startCustomerSearch({
          searchType: 'PROPERTY_LISTINGS',
          listingType: 'BUY',
          criteria: { propertyType: 'All' },
        });
        if (!active) {
          await endCustomerSearch(sessionId);
          return;
        }
        searchSessionRef.current = sessionId;
      } catch {
        // Search tracking must not block browsing.
      }
    };

    void startSearch();
    heartbeat = setInterval(() => {
      const sessionId = searchSessionRef.current;
      if (AppState.currentState === 'active' && sessionId != null) {
        void heartbeatCustomerSearch(sessionId).catch(() => {});
      }
    }, 30000);

    return () => {
      active = false;
      if (heartbeat) clearInterval(heartbeat);
      const sessionId = searchSessionRef.current;
      if (sessionId != null) {
        void endCustomerSearch(sessionId).catch(() => {});
        searchSessionRef.current = null;
      }
    };
  }, []);

  const filtered = useMemo(() => {
    if (!properties) return [];
    if (selectedType === 'All') return properties;
    return properties.filter(
      p => (p.propertyType || '').toUpperCase() === selectedType.toUpperCase(),
    );
  }, [properties, selectedType]);

  return (
    <Screen scroll={false} padded={false}>
      {/* Header filter chips */}
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View style={styles.flex}>
            <AppText variant="h2" color={colors.primary}>
              Properties for Sale
            </AppText>
            <AppText variant="body" color={colors.muted} style={styles.subTitle}>
              Verified residential plots, independent homes and luxury apartments.
            </AppText>
          </View>
          <Pressable
            style={styles.sellBtn}
            onPress={() => nav.navigate('SellProperty')}
            accessibilityRole="button"
            accessibilityLabel="Sell Your Property">
            <AppText variant="caption" color={colors.white} style={styles.sellBtnText}>
              + Post Property
            </AppText>
          </Pressable>
        </View>

        <View style={styles.chipRow}>
          {TYPES.map(type => {
            const active = selectedType === type;
            return (
              <Pressable
                key={type}
                onPress={() => {
                  setSelectedType(type);
                  const sessionId = searchSessionRef.current;
                  if (sessionId == null) return;
                  const criteria = { propertyType: type };
                  void updateCustomerSearch(sessionId, criteria)
                    .then(() => submitCustomerSearch(sessionId, { criteria }))
                    .catch(() => {});
                }}
                style={[styles.chip, active && styles.chipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}>
                <AppText
                  variant="caption"
                  color={active ? colors.white : colors.body}
                  style={styles.chipText}>
                  {type === 'ALL' ? 'All Types' : type}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* States */}
      {loading && !properties ? (
        <LoadingView label="Loading properties for sale..." />
      ) : error ? (
        <ErrorView error={error} onRetry={reload} />
      ) : filtered.length === 0 ? (
        <EmptyView
          title="No Properties Available"
          message={`No properties matching ${selectedType} were found at this time.`}
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => String(item.id)}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.primary} />}
          renderItem={({ item }) => {
            const coverMedia = getCoverImageMedia(item.media);
            const imgUrl = resolveMediaUrl(
              coverMedia?.mediaUrl ||
                coverMedia?.url ||
                coverMedia?.fileUrl ||
                coverMedia?.path ||
                coverMedia?.filePath,
              { stripApiFromUploads: true },
            );
            const priceStr = item.price ? formatCurrency(item.price) : 'Price on request';

            return (
              <Card
                style={styles.card}
                onPress={() => nav.navigate('BuyDetail', { id: item.id })}
                accessibilityLabel={`${item.title || 'Property'}, ${priceStr}`}>
                <View style={styles.imageWrap}>
                  <RemoteImage uri={imgUrl} style={styles.coverImage} aspectRatio={16 / 9} />
                  <View style={styles.typeBadge}>
                    <AppText variant="caption" color={colors.white} style={styles.typeText}>
                      {(item.propertyType || 'PROPERTY').toUpperCase()}
                    </AppText>
                  </View>
                </View>

                <View style={styles.content}>
                  <AppText variant="h2" color={colors.primary} style={styles.price}>
                    {priceStr}
                  </AppText>

                  <AppText variant="h3" color={colors.ink} numberOfLines={1}>
                    {item.title || 'Untitled Property'}
                  </AppText>

                  <View style={styles.locRow}>
                    <Icon name="mapPin" size={14} color={colors.muted} />
                    <AppText variant="caption" color={colors.body} style={styles.infoText} numberOfLines={1}>
                      {[item.location, item.city].filter(Boolean).join(', ') || 'Prime Location'}
                    </AppText>
                  </View>

                  <View style={styles.specsRow}>
                    {item.areaSqft ? (
                      <View style={styles.spec}>
                        <AppText variant="caption" color={colors.muted}>
                          Area
                        </AppText>
                        <AppText variant="label" color={colors.ink}>
                          {formatSqft(item.areaSqft)}
                        </AppText>
                      </View>
                    ) : null}

                    {item.bedrooms ? (
                      <View style={styles.spec}>
                        <AppText variant="caption" color={colors.muted}>
                          Bedrooms
                        </AppText>
                        <AppText variant="label" color={colors.ink}>
                          {item.bedrooms} BHK
                        </AppText>
                      </View>
                    ) : null}

                    {item.bathrooms ? (
                      <View style={styles.spec}>
                        <AppText variant="caption" color={colors.muted}>
                          Baths
                        </AppText>
                        <AppText variant="label" color={colors.ink}>
                          {item.bathrooms}
                        </AppText>
                      </View>
                    ) : null}
                  </View>

                  {/* Owner Contact (Free unlocks for first 5) */}
                  <OwnerContactCard
                    propertyId={item.id}
                    propertyType="SALE"
                    propertyTitle={item.title}
                    propertyLocation={item.location || item.city}
                    propertyPrice={item.price}
                    propertyCategory={item.propertyType}
                  />

                  <View style={styles.actionRow}>
                    <AppText variant="label" color={colors.primary}>
                      View Property Details
                    </AppText>
                    <Icon name="chevronRight" size={18} color={colors.primary} />
                  </View>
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
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  subTitle: { marginTop: spacing.xs, marginBottom: spacing.md },
  sellBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.pill,
  },
  sellBtnText: { fontWeight: '700' },
  chipRow: { flexDirection: 'row', gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: { fontWeight: '600' },
  list: { padding: spacing.lg, paddingBottom: spacing.xxl },
  card: {
    padding: 0,
    marginBottom: spacing.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
  },
  imageWrap: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    position: 'relative',
  },
  coverImage: { width: '100%' },
  typeBadge: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  typeText: { fontSize: 9, fontWeight: '700', letterSpacing: 0.5 },
  content: { padding: spacing.md },
  price: { marginBottom: spacing.xs },
  locRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 6 },
  infoText: { flex: 1 },
  specsRow: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  spec: { alignItems: 'flex-start' },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
});
