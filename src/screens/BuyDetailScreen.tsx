import React, { useEffect, useRef, useState } from 'react';
import {
  AppState,
  Modal,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  endPropertyViewActivity,
  heartbeatPropertyViewActivity,
  startPropertyViewActivity,
} from '../api/customerActivity';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { getProperty, getPropertyMedia } from '../api/properties';
import { AppText, Button, Card, ErrorView, Icon, LoadingView, OwnerContactCard, RemoteImage, Screen } from '../components';
import { PropertyMediaSlide } from '../components/PropertyMediaSlide';
import { colors, radius, spacing } from '../theme';
import { isVideoMedia, resolveMediaUrl } from '../utils/media';
import type { Property, PropertyMediaItem } from '../types/api';
import type { RootStackParamList } from '../types/navigation';
import { formatCurrency, formatSqft } from '../utils/format';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Route = RouteProp<RootStackParamList, 'BuyDetail'>;

export function BuyDetailScreen() {
  const nav = useNavigation<Nav>();
  const route = useRoute<Route>();
  const id = route.params?.id;
  const { width: screenWidth } = useWindowDimensions();

  const scrollRef = useRef<ScrollViewInstance>(null);
  const heroCarouselRef = useRef<ScrollViewInstance>(null);
  const [property, setProperty] = useState<Property | null>(null);
  const [media, setMedia] = useState<PropertyMediaItem[]>([]);
  const [activeHeroIndex, setActiveHeroIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [activeMedia, setActiveMedia] = useState<PropertyMediaItem | null>(null);
  const propertyViewSessionRef = useRef<number | string | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [prop, med] = await Promise.all([
        getProperty(id),
        getPropertyMedia(id).catch(() => []),
      ]);
      setProperty(prop ?? null);
      setMedia(med);
    } catch (e: any) {
      setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (id == null) return;

    let active = true;
    let heartbeat: ReturnType<typeof setInterval> | null = null;

    const startTracking = async () => {
      try {
        const sessionId = await startPropertyViewActivity({
          propertyId: id,
          propertyType: 'BUY',
          source: 'PROPERTY_DETAILS',
        });
        if (!active) {
          await endPropertyViewActivity(sessionId);
          return;
        }
        propertyViewSessionRef.current = sessionId;
      } catch {
        // Activity tracking must not block property details.
      }
    };

    void startTracking();
    heartbeat = setInterval(() => {
      const sessionId = propertyViewSessionRef.current;
      if (AppState.currentState === 'active' && sessionId != null) {
        void heartbeatPropertyViewActivity(sessionId).catch(() => {});
      }
    }, 30000);

    const subscription = AppState.addEventListener('change', state => {
      const sessionId = propertyViewSessionRef.current;
      if (state !== 'active' && sessionId != null) {
        void endPropertyViewActivity(sessionId).catch(() => {});
        propertyViewSessionRef.current = null;
      } else if (state === 'active' && propertyViewSessionRef.current == null) {
        void startTracking();
      }
    });

    return () => {
      active = false;
      subscription.remove();
      if (heartbeat) clearInterval(heartbeat);
      const sessionId = propertyViewSessionRef.current;
      if (sessionId != null) {
        void endPropertyViewActivity(sessionId).catch(() => {});
        propertyViewSessionRef.current = null;
      }
    };
  }, [id]);

  useEffect(() => {
    if (media.length === 0) return;
    const primaryIndex = media.findIndex(item => item.isPrimary);
    const index = primaryIndex >= 0 ? primaryIndex : 0;
    setActiveHeroIndex(index);
    requestAnimationFrame(() => {
      heroCarouselRef.current?.scrollTo({ x: screenWidth * index, animated: false });
    });
  }, [media, screenWidth]);

  if (loading) {
    return (
      <Screen>
        <LoadingView label="Loading property details..." />
      </Screen>
    );
  }

  if (error || !property) {
    return (
      <Screen>
        <ErrorView
          error={error ?? new Error('Property not found')}
          onRetry={loadData}
        />
      </Screen>
    );
  }

  const selectHeroMedia = (index: number) => {
    setActiveHeroIndex(index);
    heroCarouselRef.current?.scrollTo({ x: screenWidth * index, animated: true });
  };
  const priceStr = property.price ? formatCurrency(property.price) : 'Price on request';

  return (
    <Screen padded={false}>
      <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false}>
        {/* Swipeable property photos and videos */}
        <View style={styles.heroWrap}>
          {media.length > 0 ? (
            <ScrollView
              ref={heroCarouselRef}
              horizontal
              pagingEnabled
              nestedScrollEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={event => {
                const index = Math.round(event.nativeEvent.contentOffset.x / screenWidth);
                setActiveHeroIndex(Math.max(0, Math.min(index, media.length - 1)));
              }}>
              {media.map((item, index) => {
                const uri = resolveMediaUrl(item.mediaUrl || item.url || item.fileUrl || item.path || item.filePath, {
                  stripApiFromUploads: true,
                });
                return (
                  <View key={`hero-media-${item.id ?? index}`} style={{ width: screenWidth }}>
                    <PropertyMediaSlide
                      uri={uri}
                      isVideo={isVideoMedia(item)}
                      style={styles.heroImg}
                      aspectRatio={16 / 9}
                      isActive={activeHeroIndex === index}
                    />
                  </View>
                );
              })}
            </ScrollView>
          ) : (
            <View style={styles.heroPlaceholder} />
          )}
          <View style={styles.heroBadge}>
            <AppText variant="caption" color={colors.white} style={styles.badgeText}>
              {(property.propertyType || 'VERIFIED').toUpperCase()}
            </AppText>
          </View>
          {media.length > 0 ? (
            <View style={styles.heroMediaCounter}>
              <AppText variant="caption" color={colors.white} style={styles.badgeText}>
                {activeHeroIndex + 1}/{media.length}
              </AppText>
            </View>
          ) : null}
        </View>

        <View style={styles.body}>
          {/* Price and Title */}
          <AppText variant="h1" color={colors.primary}>
            {priceStr}
          </AppText>
          <AppText variant="h2" color={colors.ink} style={styles.title}>
            {property.title || 'Property Details'}
          </AppText>

          <View style={styles.locRow}>
            <Icon name="mapPin" size={16} color={colors.muted} />
            <AppText variant="body" color={colors.body}>
              {[property.location, property.city].filter(Boolean).join(', ')}
            </AppText>
          </View>

          {/* Quick specs */}
          <Card style={styles.specsCard}>
            <View style={styles.specsGrid}>
              {property.areaSqft ? (
                <View style={styles.specBox}>
                  <AppText variant="caption" color={colors.muted}>
                    Super Built-up Area
                  </AppText>
                  <AppText variant="label" color={colors.ink}>
                    {formatSqft(property.areaSqft)}
                  </AppText>
                </View>
              ) : null}

              {property.bedrooms ? (
                <View style={styles.specBox}>
                  <AppText variant="caption" color={colors.muted}>
                    Configuration
                  </AppText>
                  <AppText variant="label" color={colors.ink}>
                    {property.bedrooms} BHK
                  </AppText>
                </View>
              ) : null}

              {property.bathrooms ? (
                <View style={styles.specBox}>
                  <AppText variant="caption" color={colors.muted}>
                    Bathrooms
                  </AppText>
                  <AppText variant="label" color={colors.ink}>
                    {property.bathrooms} Baths
                  </AppText>
                </View>
              ) : null}
            </View>
          </Card>

          {/* CTAs */}
          <View style={styles.ctaRow}>
            <Button
              label="Schedule Site Visit"
              style={styles.flexBtn}
              onPress={() => nav.navigate('SiteVisit')}
            />
            <Button
              label="Contact Seller"
              variant="outline"
              style={styles.flexBtn}
              onPress={() => nav.navigate('PropertyEnquiry', { id: property.id })}
            />
          </View>

          {/* Description */}
          {property.description ? (
            <Card style={styles.card}>
              <AppText variant="h3" color={colors.primary}>
                About this Property
              </AppText>
              <AppText variant="body" color={colors.body} style={styles.desc}>
                {property.description}
              </AppText>
            </Card>
          ) : null}

          {/* Amenities */}
          {property.amenities ? (
            <Card style={styles.card}>
              <AppText variant="h3" color={colors.primary}>
                Amenities & Features
              </AppText>
              <AppText variant="body" color={colors.body} style={styles.desc}>
                {property.amenities}
              </AppText>
            </Card>
          ) : null}

          {/* Verified Owner / Seller Contact Card (With Free Contact Unlocks) */}
          <Card style={styles.card}>
            <AppText variant="h3" color={colors.primary}>
              Verified Owner Contact
            </AppText>
            <OwnerContactCard
              propertyId={property.id}
              propertyType="SALE"
              propertyTitle={property.title}
              propertyLocation={property.location || property.city}
              propertyPrice={property.price}
              propertyCategory={property.propertyType}
              initialOwnerName={property.sellerName}
              initialOwnerPhone={property.sellerPhone}
              initialOwnerEmail={property.sellerEmail}
            />
          </Card>

          {/* Media gallery */}
          {media.length > 0 ? (
            <View style={styles.galleryWrap}>
              <View style={styles.galleryHeader}>
                <Icon name="image" size={20} color={colors.primary} />
                <AppText variant="h3" color={colors.primary}>
                  Photos & Videos
                </AppText>
              </View>
              <View style={styles.galleryGrid}>
                {media.map((item, idx) => {
                  const url = resolveMediaUrl(item.mediaUrl || item.url || item.fileUrl || item.path || item.filePath, {
                    stripApiFromUploads: true,
                  });
                  const video = isVideoMedia(item);
                  return (
                    <Pressable
                      key={`buy-media-${item.id ?? 'idx'}-${idx}`}
                      style={styles.galleryItem}
                      onPress={() => {
                        if (video) {
                          selectHeroMedia(idx);
                          scrollRef.current?.scrollTo({ y: 0, animated: true });
                        } else {
                          setActiveMedia(item);
                        }
                      }}>
                      {video ? (
                        <View style={[styles.galleryThumb, styles.videoThumb]}>
                          <Icon name="video" size={24} color={colors.white} />
                          <AppText variant="caption" color={colors.white} style={styles.videoThumbText}>VIDEO</AppText>
                        </View>
                      ) : (
                        <RemoteImage uri={url} style={styles.galleryThumb} rounded={false} resizeMode="cover" />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {/* Lightbox Modal */}
          {activeMedia ? (
            <Modal
              visible={true}
              transparent={true}
              animationType="fade"
              onRequestClose={() => setActiveMedia(null)}>
              <Pressable style={styles.modalBg} onPress={() => setActiveMedia(null)}>
                <View style={styles.modalContent}>
                  <RemoteImage
                    uri={resolveMediaUrl(
                      activeMedia.mediaUrl || activeMedia.url || activeMedia.fileUrl || activeMedia.path || activeMedia.filePath,
                      { stripApiFromUploads: true },
                    )}
                    style={styles.modalImg}
                    aspectRatio={4 / 3}
                  />
                </View>
              </Pressable>
            </Modal>
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroWrap: { width: '100%', backgroundColor: colors.primaryDark, position: 'relative' },
  heroImg: { width: '100%' },
  heroPlaceholder: { height: 220, backgroundColor: colors.primaryDark },
  heroMediaCounter: {
    position: 'absolute',
    right: spacing.md,
    bottom: spacing.md,
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  heroBadge: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  badgeText: { fontSize: 10, fontWeight: '700' },
  body: { padding: spacing.lg },
  title: { marginTop: spacing.xs, marginBottom: spacing.sm },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing.lg },
  specsCard: { marginBottom: spacing.lg },
  specsGrid: { flexDirection: 'row', justifyContent: 'space-around' },
  specBox: { alignItems: 'center' },
  ctaRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.lg },
  flexBtn: { flex: 1 },
  card: { marginBottom: spacing.lg },
  desc: { marginTop: spacing.xs, lineHeight: 22 },
  sellerName: { marginTop: spacing.xs, fontWeight: '600' },
  sellerActionRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  galleryWrap: { marginBottom: spacing.xxl },
  galleryHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.md },
  galleryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  galleryItem: {
    width: '31.3%',
    aspectRatio: 1,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.softBg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  galleryThumb: { width: '100%', height: '100%' },
  videoThumb: { alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: colors.primaryDark },
  videoThumbText: { fontSize: 9, fontWeight: '800' },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  modalContent: { width: '100%', justifyContent: 'center' },
  modalImg: { width: '100%' },
});
