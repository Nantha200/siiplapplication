import React, { useEffect, useRef, useState } from 'react';
import {
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  Share,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sessionStore } from '../api/auth';
import {
  endPropertyViewActivity,
  heartbeatPropertyViewActivity,
  heartbeatVisitModal,
  recordVisitModalEvent,
  startPropertyViewActivity,
  startVisitModal,
} from '../api/customerActivity';
import { buildBookingRequestEnquiry, createEnquiry } from '../api/enquiries';
import { getRentalDetails, rentMediaUrl } from '../api/rent';
import { AppText, Button, Card, ErrorView, Icon, type IconName, LoadingView, NetworkBanner, OwnerContactCard, RemoteImage, Screen, TextField, WatchlistHeartButton } from '../components';
import { PropertyMediaSlide } from '../components/PropertyMediaSlide';
import { colors, radius, shadow, spacing, useThemeContext } from '../theme';
import type { RentMediaItem, RentProperty } from '../types/api';
import type { RootStackParamList } from '../types/navigation';
import { formatCurrency, formatSqft } from '../utils/format';
import { mapsUrl, telUrl } from '../utils/links';
import { isVideoMedia } from '../utils/media';
import { FieldErrors, validateBookingRequest } from '../utils/validation';
import { networkManager } from '../utils/network';
import { isPropertyAvailableForCustomer } from '../utils/propertyOccupancyStore';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Route = RouteProp<RootStackParamList, 'RentDetail'>;

const SIIPL_PHONE = '+918660743112';

function getAmenityIcon(name: string): IconName {
  const lower = name.toLowerCase();
  if (lower.includes('cctv') || lower.includes('camera') || lower.includes('surveillance')) {
    return 'camera';
  }
  if (lower.includes('wifi') || lower.includes('internet') || lower.includes('broadband')) {
    return 'wifi';
  }
  if (lower.includes('park') || lower.includes('car') || lower.includes('garage')) {
    return 'car';
  }
  if (lower.includes('ac') || lower.includes('air') || lower.includes('ventilation')) {
    return 'wind';
  }
  if (lower.includes('power') || lower.includes('generator') || lower.includes('backup') || lower.includes('electr')) {
    return 'zap';
  }
  if (lower.includes('water') || lower.includes('supply') || lower.includes('drinking')) {
    return 'droplet';
  }
  if (lower.includes('security') || lower.includes('guard') || lower.includes('gated')) {
    return 'shield';
  }
  if (lower.includes('bath') || lower.includes('washroom') || lower.includes('toilet')) {
    return 'bath';
  }
  if (lower.includes('lift') || lower.includes('elevator')) {
    return 'layers';
  }
  if (lower.includes('gym') || lower.includes('fitness') || lower.includes('sports')) {
    return 'star';
  }
  if (lower.includes('garden') || lower.includes('lawn') || lower.includes('terrace')) {
    return 'leaf';
  }
  if (lower.includes('cafe') || lower.includes('kitchen') || lower.includes('canteen') || lower.includes('food')) {
    return 'coffee';
  }
  return 'check';
}

function parseAmenitiesList(raw: any): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
  if (typeof raw === 'string') {
    // Check if it's a JSON array string
    const trimmed = raw.trim();
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
      } catch {
        // Fall back to split
      }
    }
    // Comma-separated, semicolon-separated, or newline-separated
    return trimmed
      .split(/[,;\n]+/)
      .map(s => s.trim().replace(/^[-•*]\s*/, ''))
      .filter(Boolean);
  }
  return [];
}

function getRentMediaUri(media?: RentMediaItem | string): string {
  if (!media) return '';
  if (typeof media === 'string') return rentMediaUrl(media);
  const record = media as Record<string, unknown>;
  return rentMediaUrl(
    media.fileUrl ||
    media.mediaUrl ||
    media.url ||
    media.path ||
    media.filePath ||
    record.imageUrl ||
    record.src,
  );
}

export function RentDetailScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const route = useRoute<Route>();
  const { id, listingType, initialImageUrl } = route.params || { id: '', listingType: 'RENT' };
  const { activeTheme } = useThemeContext();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, e => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const heroCarouselRef = useRef<ScrollViewInstance>(null);
  const [property, setProperty] = useState<RentProperty | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [activeMedia, setActiveMedia] = useState<RentMediaItem | null>(null);
  const [selectedGalleryIdx, setSelectedGalleryIdx] = useState(0);
  const [detailTab, setDetailTab] = useState<'Property' | 'About' | 'Gallery'>('Property');

  // Automatic banner auto-scroll carousel
  useEffect(() => {
    const list = property?.media || [];
    if (list.length <= 1 || list.some(isVideoMedia)) return;

    const timer = setInterval(() => {
      const nextIndex = (selectedGalleryIdx + 1) % list.length;
      setSelectedGalleryIdx(nextIndex);
      heroCarouselRef.current?.scrollTo({ x: screenWidth * nextIndex, animated: true });
    }, 3500);

    return () => clearInterval(timer);
  }, [property?.media, screenWidth, selectedGalleryIdx]);

  // Booking Intake State
  const bookingScrollRef = useRef<ScrollViewInstance>(null);
  const currentUser = sessionStore.getUser();
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [bookingForm, setBookingForm] = useState({
    name: currentUser?.name || '',
    phone: currentUser?.phone ? currentUser.phone.replace(/\D/g, '').slice(-10) : '',
    email: currentUser?.email || '',
    moveInDate: '',
    tenantCount: '1-2 persons',
    notes: '',
  });
  const [bookingErrors, setBookingErrors] = useState<FieldErrors>({});
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const propertyViewSessionRef = useRef<number | string | null>(null);
  const visitModalSessionRef = useRef<number | string | null>(null);

  useEffect(() => {
    if (!showBookingModal || id == null) return;

    let active = true;
    let heartbeat: ReturnType<typeof setInterval> | null = null;

    const startModalTracking = async () => {
      try {
        const sessionId = await startVisitModal({
          propertyId: id,
          propertyType: listingType,
          modalType: 'RESERVE_PROPERTY',
          source: 'PROPERTY_DETAILS',
        });
        if (!active) return;
        visitModalSessionRef.current = sessionId;
        await recordVisitModalEvent(sessionId, {
          eventType: 'MODAL_OPENED',
          eventDetails: { propertyId: id, modalType: 'RESERVE_PROPERTY' },
        });
      } catch {
        // Activity tracking must not block the reservation modal.
      }
    };

    void startModalTracking();
    heartbeat = setInterval(() => {
      const sessionId = visitModalSessionRef.current;
      if (AppState.currentState === 'active' && sessionId != null) {
        void heartbeatVisitModal(sessionId).catch(() => {});
      }
    }, 30000);

    return () => {
      active = false;
      if (heartbeat) clearInterval(heartbeat);
      visitModalSessionRef.current = null;
    };
  }, [showBookingModal, id, listingType]);

  useEffect(() => {
    if (id == null) return;

    let active = true;
    let heartbeat: ReturnType<typeof setInterval> | null = null;

    const startTracking = async () => {
      try {
        const sessionId = await startPropertyViewActivity({
          propertyId: id,
          propertyType: listingType,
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
  }, [id, listingType]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getRentalDetails(id, listingType);
      setProperty(res ?? null);
    } catch (e: any) {
      setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      setLoading(false);
    }
  };

  const handleCall = () => {
    Linking.openURL(telUrl(SIIPL_PHONE)).catch(() => { });
  };

  const handleShare = async () => {
    if (!property) return;
    const isLeaseProp = (property.listingType || property.rentLeaseType || listingType) === 'LEASE';
    const priceVal = isLeaseProp ? property.leaseAmount : property.monthlyRent;
    const priceLabel = priceVal ? formatCurrency(priceVal) : 'Contact for Price';
    const loc = [property.area, property.city].filter(Boolean).join(', ') || 'Bengaluru';
    const propTitle =
      property.aboutProperty ||
      property.bedroomType ||
      property.propertyType ||
      (isLeaseProp ? 'Residential Lease' : 'Residential Property');
    const shareUrl = `https://santhoshinfinityinfra.com/${isLeaseProp ? 'lease' : 'rent'}/${property.id}`;
    try {
      await Share.share({
        title: propTitle,
        message: `${propTitle} (${isLeaseProp ? 'For Lease' : 'For Rent'})\nLocation: ${loc}\nPrice: ${priceLabel}\n\nView property: ${shareUrl}`,
        url: shareUrl,
      });
    } catch {
      // User cancelled or share sheet unavailable
    }
  };

  const handleBookingSubmit = async () => {
    if (bookingSubmitting) return;

    const errs = validateBookingRequest({
      name: bookingForm.name,
      phone: bookingForm.phone,
      email: bookingForm.email,
      moveInDate: bookingForm.moveInDate,
    });
    setBookingErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      setBookingSubmitting(true);
      setBookingError(null);

      const title =
        property?.bedroomType ||
        property?.propertyType ||
        (isLease ? 'Residential Lease' : 'Rental Property');

      const architecturalType =
        property?.propertyType && property.propertyType !== 'RENT' && property.propertyType !== 'LEASE'
          ? property.propertyType
          : (title.toLowerCase().includes('villa') ? 'Villa' :
            title.toLowerCase().includes('house') ? 'Independent House' : 'Apartment');

      const cleanPhone = bookingForm.phone.trim().replace(/\D/g, '').slice(-10);
      const targetPhone = cleanPhone.length === 10 ? `+91${cleanPhone}` : cleanPhone;
      const price = isLease ? property?.leaseAmount : property?.monthlyRent;
      const numericBudget = price != null && Number(price) > 0 ? Number(price) : undefined;
      const city = property?.city || property?.area || 'Bengaluru';

      const payload = buildBookingRequestEnquiry({
        name: bookingForm.name.trim(),
        phone: targetPhone,
        email: bookingForm.email.trim(),
        propertyId: id,
        propertyTitle: title,
        propertyType: architecturalType,
        listingType: isLease ? 'LEASE' : 'RENT',
        location: [property?.area, property?.city].filter(Boolean).join(', '),
        preferredCity: city,
        monthlyBudget: numericBudget,
        moveInDate: bookingForm.moveInDate || undefined,
        tenantCount: bookingForm.tenantCount || undefined,
        notes: bookingForm.notes || undefined,
      });

      await createEnquiry(payload);
      const visitModalSessionId = visitModalSessionRef.current;
      if (visitModalSessionId != null) {
        void recordVisitModalEvent(visitModalSessionId, {
          eventType: 'RESERVATION_SUBMITTED',
          eventDetails: {
            propertyId: id,
            listingType,
            moveInDate: bookingForm.moveInDate,
            tenantCount: bookingForm.tenantCount,
          },
        }).catch(() => {});
      }
      setBookingSuccess(true);
    } catch (e: any) {
      setBookingError(
        e?.message || 'Failed to submit booking request. Please check your connection and try again.',
      );
    } finally {
      setBookingSubmitting(false);
    }
  };

  useEffect(() => {
    loadData();
    const unsubscribe = networkManager.onReconnect(() => {
      loadData();
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, listingType]);

  if (loading) {
    return (
      <Screen>
        <LoadingView label="Loading property specifications..." />
      </Screen>
    );
  }

  if (error || !property) {
    return (
      <Screen>
        <ErrorView
          error={error ?? new Error('Property details could not be found.')}
          onRetry={loadData}
        />
      </Screen>
    );
  }

  const isLease = (property.listingType || property.rentLeaseType || listingType) === 'LEASE';
  const isOccupied = !isPropertyAvailableForCustomer(property);
  const primaryPrice = isLease ? property.leaseAmount : property.monthlyRent;
  const priceStr = primaryPrice ? formatCurrency(primaryPrice) : 'Contact for Price';
  const depositStr = property.depositAmount ? formatCurrency(property.depositAmount) : null;
  const rawRecord = property as Record<string, unknown>;
  const candidateMediaArrays = [
    property.media,
    rawRecord.mediaFiles,
    rawRecord.images,
    rawRecord.photos,
    rawRecord.gallery,
  ];
  const firstArrayMedia = candidateMediaArrays.find(arr => Array.isArray(arr) && arr.length > 0) as
    | Array<RentMediaItem | string>
    | undefined;
  const directCoverImage =
    (typeof rawRecord.primaryImageUrl === 'string' && rawRecord.primaryImageUrl.trim()) ||
    (typeof rawRecord.imageUrl === 'string' && rawRecord.imageUrl.trim()) ||
    (typeof rawRecord.coverImageUrl === 'string' && rawRecord.coverImageUrl.trim()) ||
    (typeof rawRecord.thumbnailUrl === 'string' && rawRecord.thumbnailUrl.trim()) ||
    (typeof initialImageUrl === 'string' && initialImageUrl.trim()) ||
    '';

  const mediaList: any[] = firstArrayMedia
    ? firstArrayMedia.map((item, i) =>
      typeof item === 'string' ? { id: `img-${i}`, fileUrl: item } : item,
    )
    : directCoverImage
      ? [{ id: 'cover-img', fileUrl: directCoverImage }]
      : [];
  const activeHeroMedia = mediaList[selectedGalleryIdx] || mediaList[0];
  const heroImage = getRentMediaUri(activeHeroMedia);
  const locationStr = [property.area, property.city].filter(Boolean).join(', ') || 'Bengaluru';
  const titleStr =
    property.aboutProperty ||
    property.bedroomType ||
    property.propertyType ||
    (isLease ? 'Residential Lease' : 'Residential Property');
  const selectMedia = (index: number) => {
    setSelectedGalleryIdx(index);
    heroCarouselRef.current?.scrollTo({ x: screenWidth * index, animated: true });
  };

  return (
    <Screen padded={false} scroll={false}>
      <View style={styles.container}>
        <NetworkBanner />
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 100 }]}>
          {/* 1. Large Hero Cover with 3D Architectural View Accent */}
          <View style={styles.heroWrap}>
            {mediaList.length > 0 ? (
              <ScrollView
                ref={heroCarouselRef}
                horizontal
                pagingEnabled
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={event => {
                  const index = Math.round(event.nativeEvent.contentOffset.x / screenWidth);
                  setSelectedGalleryIdx(Math.max(0, Math.min(index, mediaList.length - 1)));
                }}>
                {mediaList.map((item, index) => {
                  const uri = getRentMediaUri(item);
                  return (
                    <View key={`hero-media-${item.id ?? index}`} style={{ width: screenWidth }}>
                      <PropertyMediaSlide
                        uri={uri}
                        isVideo={isVideoMedia(item)}
                        style={styles.heroImg}
                        aspectRatio={16 / 11}
                        isActive={selectedGalleryIdx === index}
                      />
                    </View>
                  );
                })}
              </ScrollView>
            ) : (
              <View style={styles.heroPlaceholder}>
                <Icon name="image" size={48} color={colors.muted} />
                <AppText variant="caption" color={colors.muted} style={styles.noImgText}>
                  No photo uploaded
                </AppText>
              </View>
            )}

            {/* Top Floating Badges */}
            <View style={styles.floatingTopBar}>
              <View style={styles.badgeRow}>
                <View style={[styles.typeBadge, isLease ? styles.badgeLease : styles.badgeRent]}>
                  <AppText variant="caption" color={colors.white} style={styles.badgeText}>
                    {isLease ? 'FOR LEASE' : 'FOR RENT'}
                  </AppText>
                </View>
                {property.propertyType ? (
                  <View style={styles.subTypeBadge}>
                    <AppText variant="caption" color={colors.ink} style={styles.subTypeBadgeText}>
                      {property.propertyType}
                    </AppText>
                  </View>
                ) : null}
              </View>

              <View style={styles.topRightActionsRow}>
                <Pressable
                  onPress={handleShare}
                  style={styles.shareCircleBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Share property">
                  <Icon name="share2" size={17} color={colors.ink} />
                </Pressable>
                <WatchlistHeartButton
                  item={{
                    id: property.id,
                    listingType: isLease ? 'LEASE' : 'RENT',
                    title: titleStr,
                    price: primaryPrice || 0,
                    location: locationStr,
                    propertyType: property.propertyType,
                    bedroomType: property.bedroomType,
                    areaSqft: property.areaSqft,
                    noOfBedrooms: property.noOfBedrooms,
                    noOfBathrooms: property.noOfBathrooms,
                    amenities: property.amenities as any,
                    isPremium: true,
                    imageUrl: heroImage,
                    addedAt: new Date().toISOString(),
                  }}
                  size={36}
                  iconSize={18}
                />
              </View>
            </View>
          </View>

          {/* Gallery Thumbnails Row + Media Counter Below Hero */}
          {mediaList.length > 0 ? (
            <View style={styles.thumbRowWrap}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.thumbScroll}
                contentContainerStyle={styles.thumbStrip}>
                {mediaList.map((item, idx) => {
                  const url = getRentMediaUri(item);
                  const isSelected = idx === selectedGalleryIdx;
                  return (
                    <Pressable
                      key={`thumb-${item.id ?? idx}`}
                      onPress={() => selectMedia(idx)}
                      style={[styles.thumbBox, isSelected && styles.thumbBoxSelected]}>
                      {isVideoMedia(item) ? (
                        <View style={[styles.thumbImage, styles.videoThumb]}>
                          <Icon name="video" size={22} color={colors.white} />
                          <AppText variant="caption" color={colors.white} style={styles.videoThumbText}>
                            VIDEO
                          </AppText>
                        </View>
                      ) : (
                        <RemoteImage
                          uri={url}
                          fallbackText="No photo uploaded"
                          showLoadingText={false}
                          showRetry={false}
                          style={styles.thumbImage}
                          aspectRatio={1}
                        />
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>
              <View style={styles.mediaCountPill}>
                <Icon name={isVideoMedia(activeHeroMedia) ? 'video' : 'image'} size={12} color={colors.white} />
                <AppText variant="caption" color={colors.white} style={styles.mediaCountText}>
                  {selectedGalleryIdx + 1}/{mediaList.length} Media
                </AppText>
              </View>
            </View>
          ) : null}

          {isOccupied ? (
            <View style={styles.occupiedAlertBanner}>
              <Icon name="alert" size={18} color="#991B1B" />
              <View style={{ flex: 1 }}>
                <AppText variant="label" color="#991B1B" style={{ fontWeight: '700' }}>
                  Property Currently Occupied / Leased
                </AppText>
                <AppText variant="caption" color="#7F1D1D" style={{ marginTop: 2, lineHeight: 16 }}>
                  Move-in has been completed for this property. It is currently occupied and will be displayed for customer booking once the lease or rent tenancy completes.
                </AppText>
              </View>
            </View>
          ) : null}

          {/* Dedicated Owner / Seller Contact Card (With Free Contact Unlocks) */}
          <View style={styles.agentCardWrap}>
            <OwnerContactCard
              propertyId={property.id}
              propertyType={isLease ? 'LEASE' : 'RENT'}
              propertyTitle={titleStr}
              propertyLocation={locationStr}
              propertyPrice={(property.monthlyRent ?? property.leaseAmount) ?? undefined}
              propertyCategory={property.propertyType}
            />
          </View>

          {/* Navigation Tabs: "Property", "About", "Gallery" */}
          <View style={styles.detailTabsWrap}>
            {(['Property', 'About', 'Gallery'] as const).map(tab => {
              const isActive = detailTab === tab;
              return (
                <Pressable
                  key={tab}
                  style={styles.detailTabItem}
                  onPress={() => setDetailTab(tab)}>
                  <AppText
                    variant="label"
                    color={isActive ? colors.ink : colors.muted}
                    style={[styles.detailTabText, isActive && [styles.detailTabTextActive, { color: activeTheme.primary }]]}>
                    {tab}
                  </AppText>
                  {isActive ? <View style={[styles.detailActiveTabDot, { backgroundColor: activeTheme.primary }]} /> : null}
                </Pressable>
              );
            })}
          </View>

          {/* 2. Main Details Content — Render based on active detailTab */}
          <View style={styles.body}>
            {/* TAB: Gallery — photos and video previews */}
            {detailTab === 'Gallery' ? (
              <View style={styles.galleryWrap}>
                <View style={styles.galleryHeader}>
                  <Icon name="image" size={18} color={colors.primary} />
                  <AppText variant="h3" color={colors.ink}>
                    Media Gallery ({mediaList.length})
                  </AppText>
                </View>

                {mediaList.length > 0 ? (
                  <View style={styles.galleryGrid}>
                    {mediaList.map((item, idx) => {
                      const url = getRentMediaUri(item);
                      const video = isVideoMedia(item);
                      const galleryItemSize = Math.floor((screenWidth - spacing.lg * 2 - spacing.sm * 2) / 3);
                      return (
                        <Pressable
                          key={`media-grid-${item.id ?? idx}`}
                          style={[
                            styles.galleryGridItem,
                            { width: galleryItemSize, height: galleryItemSize },
                          ]}
                          onPress={() => {
                            if (video) {
                              selectMedia(idx);
                              scrollRef.current?.scrollTo({ y: 0, animated: true });
                            } else {
                              setActiveMedia(item);
                            }
                          }}>
                          {video ? (
                            <View style={[styles.galleryThumb, styles.videoThumb]}>
                              <Icon name="video" size={22} color={colors.white} />
                              <AppText variant="caption" color={colors.white} style={styles.videoThumbText}>VIDEO</AppText>
                            </View>
                          ) : (
                            <RemoteImage
                              uri={url}
                              fallbackText="No photo uploaded"
                              showLoadingText={false}
                              style={styles.galleryThumb}
                              rounded={false}
                              resizeMode="cover"
                            />
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <Card style={styles.sectionCard}>
                    <AppText variant="body" color={colors.muted} style={{ textAlign: 'center', paddingVertical: spacing.md }}>
                      No photos uploaded for this property yet.
                    </AppText>
                  </Card>
                )}
              </View>
            ) : null}

            {/* TAB: Property — Complete Property Specifications & Amenities */}
            {detailTab === 'Property' ? (
              <View>
                {/* Full Property Specifications Overview Card */}
                <Card style={styles.specsCard}>
                  <View style={styles.cardHeaderRow}>
                    <Icon name="building" size={18} color={colors.primary} />
                    <AppText variant="h3" color={colors.ink} style={styles.cardHeaderTitle}>
                      Property Specifications
                    </AppText>
                  </View>
                  <View style={styles.specsGrid}>
                    {property.propertyType ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          Property Type
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal} numberOfLines={1}>
                          {property.propertyType}
                        </AppText>
                      </View>
                    ) : null}

                    {property.areaSqft ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          {isLease ? 'Leasable Area' : 'Built-up Area'}
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal}>
                          {formatSqft(property.areaSqft)}
                        </AppText>
                      </View>
                    ) : null}

                    {(property.noOfBedrooms != null && Number(property.noOfBedrooms) > 0) ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          Bedrooms
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal}>
                          {property.noOfBedrooms} BHK
                        </AppText>
                      </View>
                    ) : property.bedroomType ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          BHK Type
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal} numberOfLines={1}>
                          {property.bedroomType}
                        </AppText>
                      </View>
                    ) : null}

                    {(property.noOfBathrooms != null && Number(property.noOfBathrooms) > 0) ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          Bathrooms
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal}>
                          {property.noOfBathrooms}
                        </AppText>
                      </View>
                    ) : null}

                    {property.furnishingType ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          Furnishing
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal} numberOfLines={1}>
                          {property.furnishingType}
                        </AppText>
                      </View>
                    ) : null}

                    {property.facingDirection ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          Facing
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal}>
                          {property.facingDirection}
                        </AppText>
                      </View>
                    ) : null}

                    {property.preferredFor ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          Preferred For
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal} numberOfLines={1}>
                          {property.preferredFor}
                        </AppText>
                      </View>
                    ) : null}

                    {property.availableFrom ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          Available From
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal} numberOfLines={1}>
                          {property.availableFrom}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                </Card>

                {/* Amenities Section with Custom Icons (e.g. CCTV -> camera) */}
                {(() => {
                  const items = parseAmenitiesList(property.amenities);
                  return items.length > 0 ? (
                    <Card style={styles.sectionCard}>
                      <View style={styles.cardHeaderRow}>
                        <Icon name="check" size={18} color={colors.primary} />
                        <AppText variant="h3" color={colors.ink} style={styles.cardHeaderTitle}>
                          Amenities & Features
                        </AppText>
                      </View>
                      <View style={styles.amenitiesGrid}>
                        {items.map((amenity, idx) => {
                          const iconName = getAmenityIcon(amenity);
                          return (
                            <View key={`amenity-${idx}`} style={styles.amenityCard}>
                              <View style={styles.amenityIconCircle}>
                                <Icon name={iconName} size={18} color={colors.primary} />
                              </View>
                              <AppText
                                variant="caption"
                                color={colors.ink}
                                style={styles.amenityNameText}
                                numberOfLines={2}>
                                {amenity}
                              </AppText>
                            </View>
                          );
                        })}
                      </View>
                    </Card>
                  ) : (
                    <Card style={styles.sectionCard}>
                      <View style={styles.cardHeaderRow}>
                        <Icon name="check" size={18} color={colors.primary} />
                        <AppText variant="h3" color={colors.ink} style={styles.cardHeaderTitle}>
                          Amenities & Features
                        </AppText>
                      </View>
                      <AppText variant="body" color={colors.muted}>
                        Standard property amenities available. Contact desk for complete checklist.
                      </AppText>
                    </Card>
                  );
                })()}
              </View>
            ) : null}

            {/* TAB: About — Everything else EXCEPT gallery */}
            {detailTab === 'About' ? (
              <View>
                {/* Price Headline & Deposit Pill */}
                <View style={styles.headlineRow}>
                  <View style={styles.priceContainer}>
                    <AppText variant="h1" color={colors.primary} style={styles.mainPrice}>
                      {priceStr}
                    </AppText>
                    <AppText variant="body" color={colors.muted} style={styles.pricePerText}>
                      {isLease ? ' (Long-term Deposit)' : ' / month'}
                    </AppText>
                  </View>

                  {depositStr ? (
                    <View style={styles.depositBadge}>
                      <AppText variant="caption" color={colors.body} style={styles.depositLabel}>
                        Security Deposit
                      </AppText>
                      <AppText variant="label" color={colors.ink} style={styles.depositValue}>
                        {depositStr}
                      </AppText>
                    </View>
                  ) : null}
                </View>

                {/* Title & Verified Location */}
                <AppText variant="h2" color={colors.ink} style={styles.propertyTitle}>
                  {titleStr}
                </AppText>

                <Pressable
                  style={styles.locRow}
                  onPress={() => {
                    const directMapUrl =
                      typeof property.mapUrl === 'string'
                        ? property.mapUrl
                        : typeof property.locationUrl === 'string'
                        ? property.locationUrl
                        : undefined;
                    const latitude = property.latitude;
                    const longitude = property.longitude;
                    const coordinateUrl =
                      latitude != null && longitude != null
                        ? mapsUrl(`${latitude},${longitude}`)
                        : mapsUrl(locationStr);
                    void Linking.openURL(directMapUrl || coordinateUrl).catch(() => {});
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${locationStr} on map`}
                >
                  <Icon name="mapPin" size={16} color={colors.primary} />
                  <AppText variant="body" color={colors.body} style={styles.locationText}>
                    {locationStr}
                  </AppText>
                  <AppText variant="caption" color={colors.primary} style={{ marginLeft: 6, fontWeight: '700' }}>
                    Map
                  </AppText>
                </Pressable>

                {/* Quick Specs Overview Card */}
                <Card style={styles.specsCard}>
                  <View style={styles.specsGrid}>
                    {property.propertyType ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          Property Type
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal} numberOfLines={1}>
                          {property.propertyType}
                        </AppText>
                      </View>
                    ) : null}

                    {property.areaSqft ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          {isLease ? 'Leasable Area' : 'Built-up Area'}
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal}>
                          {formatSqft(property.areaSqft)}
                        </AppText>
                      </View>
                    ) : null}

                    {(property.noOfBedrooms != null && Number(property.noOfBedrooms) > 0) ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          Bedrooms
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal}>
                          {property.noOfBedrooms} BHK
                        </AppText>
                      </View>
                    ) : property.bedroomType ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          BHK Type
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal} numberOfLines={1}>
                          {property.bedroomType}
                        </AppText>
                      </View>
                    ) : null}

                    {(property.noOfBathrooms != null && Number(property.noOfBathrooms) > 0) ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          Bathrooms
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal}>
                          {property.noOfBathrooms}
                        </AppText>
                      </View>
                    ) : null}

                    {property.furnishingType ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          Furnishing
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal} numberOfLines={1}>
                          {property.furnishingType}
                        </AppText>
                      </View>
                    ) : null}

                    {property.facingDirection ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          Facing
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal}>
                          {property.facingDirection}
                        </AppText>
                      </View>
                    ) : null}

                    {property.preferredFor ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          Preferred For
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal} numberOfLines={1}>
                          {property.preferredFor}
                        </AppText>
                      </View>
                    ) : null}

                    {property.availableFrom ? (
                      <View style={styles.specBox}>
                        <AppText variant="caption" color={colors.muted}>
                          Available From
                        </AppText>
                        <AppText variant="label" color={colors.ink} style={styles.specVal} numberOfLines={1}>
                          {property.availableFrom}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                </Card>

                {/* Deposit & Lease Terms Card */}
                {(isLease || property.depositAmount || property.depositDuration || property.monthlyRent) ? (
                  <Card style={styles.sectionCard}>
                    <View style={styles.cardHeaderRow}>
                      <Icon name="fileText" size={18} color={colors.primary} />
                      <AppText variant="h3" color={colors.ink} style={styles.cardHeaderTitle}>
                        {isLease ? 'Lease Terms & Security' : 'Deposit & Rental Terms'}
                      </AppText>
                    </View>
                    <View style={styles.termsGrid}>
                      {isLease && property.leaseAmount ? (
                        <View style={styles.termItem}>
                          <AppText variant="caption" color={colors.muted}>Lease Amount</AppText>
                          <AppText variant="label" color={colors.ink} style={styles.termItemVal}>
                            {formatCurrency(property.leaseAmount)}
                            {property.leasePricingType ? ` / ${property.leasePricingType}` : ''}
                          </AppText>
                        </View>
                      ) : null}
                      {!isLease && property.monthlyRent ? (
                        <View style={styles.termItem}>
                          <AppText variant="caption" color={colors.muted}>Monthly Rent</AppText>
                          <AppText variant="label" color={colors.ink} style={styles.termItemVal}>
                            {formatCurrency(property.monthlyRent)}
                          </AppText>
                        </View>
                      ) : null}
                      {property.depositAmount ? (
                        <View style={styles.termItem}>
                          <AppText variant="caption" color={colors.muted}>Security Deposit</AppText>
                          <AppText variant="label" color={colors.ink} style={styles.termItemVal}>
                            {formatCurrency(property.depositAmount)}
                          </AppText>
                        </View>
                      ) : null}
                      {property.depositDuration ? (
                        <View style={styles.termItem}>
                          <AppText variant="caption" color={colors.muted}>{isLease ? 'Lease Duration' : 'Agreement Tenure'}</AppText>
                          <AppText variant="label" color={colors.ink} style={styles.termItemVal}>
                            {property.depositDuration}
                          </AppText>
                        </View>
                      ) : null}
                      {property.lockInPeriod ? (
                        <View style={styles.termItem}>
                          <AppText variant="caption" color={colors.muted}>Lock-in Period</AppText>
                          <AppText variant="label" color={colors.ink} style={styles.termItemVal}>
                            {property.lockInPeriod}
                          </AppText>
                        </View>
                      ) : null}
                      {property.facingDirection ? (
                        <View style={styles.termItem}>
                          <AppText variant="caption" color={colors.muted}>Facing Direction</AppText>
                          <AppText variant="label" color={colors.ink} style={styles.termItemVal}>
                            {property.facingDirection}
                          </AppText>
                        </View>
                      ) : null}
                      {property.availableFrom ? (
                        <View style={styles.termItem}>
                          <AppText variant="caption" color={colors.muted}>Available From</AppText>
                          <AppText variant="label" color={colors.ink} style={styles.termItemVal}>
                            {property.availableFrom}
                          </AppText>
                        </View>
                      ) : null}
                      {property.occupancyStatus ? (
                        <View style={styles.termItem}>
                          <AppText variant="caption" color={colors.muted}>Occupancy</AppText>
                          <AppText variant="label" color={colors.ink} style={styles.termItemVal}>
                            {property.occupancyStatus}
                          </AppText>
                        </View>
                      ) : null}
                    </View>
                  </Card>
                ) : null}

                {/* About Property Description / Overview */}
                {property.description || property.aboutProperty ? (
                  <Card style={styles.sectionCard}>
                    <View style={styles.cardHeaderRow}>
                      <Icon name="building" size={18} color={colors.primary} />
                      <AppText variant="h3" color={colors.ink} style={styles.cardHeaderTitle}>
                        Property Overview
                      </AppText>
                    </View>
                    <AppText variant="body" color={colors.body} style={styles.descText}>
                      {property.description || property.aboutProperty}
                    </AppText>
                  </Card>
                ) : null}

                {/* Amenities & Features in About Section */}
                {(() => {
                  const items = parseAmenitiesList(property.amenities);
                  return items.length > 0 ? (
                    <Card style={styles.sectionCard}>
                      <View style={styles.cardHeaderRow}>
                        <Icon name="check" size={18} color={colors.primary} />
                        <AppText variant="h3" color={colors.ink} style={styles.cardHeaderTitle}>
                          Amenities & Features
                        </AppText>
                      </View>
                      <View style={styles.amenitiesGrid}>
                        {items.map((amenity, idx) => {
                          const iconName = getAmenityIcon(amenity);
                          return (
                            <View key={`about-amenity-${idx}`} style={styles.amenityCard}>
                              <View style={styles.amenityIconCircle}>
                                <Icon name={iconName} size={18} color={colors.primary} />
                              </View>
                              <AppText
                                variant="caption"
                                color={colors.ink}
                                style={styles.amenityNameText}
                                numberOfLines={2}>
                                {amenity}
                              </AppText>
                            </View>
                          );
                        })}
                      </View>
                    </Card>
                  ) : null;
                })()}

                {/* Direct Enquiry & Schedule Visit Buttons */}
                <View style={styles.enquiryActionRow}>
                  <Button
                    label={isOccupied ? 'Currently Occupied' : isLease ? 'Enquire for Lease' : 'Enquire for Rent'}
                    variant="outline"
                    disabled={isOccupied}
                    style={styles.flexBtn}
                    onPress={() =>
                      nav.navigate('Enquiry', {
                        propertyId: property.id,
                        propertyTitle: titleStr,
                        listingType: isLease ? 'LEASE' : 'RENT',
                        location: locationStr,
                        price: (property.monthlyRent ?? property.leaseAmount) ?? undefined,
                        propertyType: property.propertyType,
                      })
                    }
                  />
                  <Button
                    label={isOccupied ? 'Not Available' : 'Schedule Visit'}
                    variant="secondary"
                    disabled={isOccupied}
                    style={styles.flexBtn}
                    onPress={() =>
                      nav.navigate('SiteVisit', {
                        propertyId: property.id,
                        propertyTitle: titleStr,
                        listingType: isLease ? 'LEASE' : 'RENT',
                        location: locationStr,
                      })
                    }
                  />
                </View>

                {/* Direct InfoNest assistance */}
                <Card style={styles.assistanceCard}>
                  <View style={styles.assistRow}>
                    <View style={styles.assistIconCircle}>
                      <Icon name="phone" size={20} color={colors.primary} />
                    </View>
                    <View style={styles.assistTextWrap}>
                      <AppText variant="label" color={colors.ink}>
                        Need immediate assistance?
                      </AppText>
                      <AppText variant="caption" color={colors.muted}>
                        Speak directly with an InfoNest leasing advisor.
                      </AppText>
                    </View>
                    <Pressable
                      style={styles.assistCallBtn}
                      onPress={handleCall}
                      accessibilityRole="button"
                      accessibilityLabel="Call InfoNest directly">
                      <AppText variant="caption" color={colors.white} style={styles.assistCallText}>
                        Call Now
                      </AppText>
                    </Pressable>
                  </View>
                </Card>
              </View>
            ) : null}
          </View>
        </ScrollView>

        {/* 3. Sticky Bottom Action Dock */}
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Pressable
            style={styles.bottomCallBtn}
            onPress={handleCall}
            accessibilityRole="button"
            accessibilityLabel="Call Desk">
            <Icon name="phone" size={18} color={colors.primary} />
            <AppText variant="caption" color={colors.primary} style={styles.bottomCallText}>
              Call
            </AppText>
          </Pressable>

          <Pressable
            style={[styles.bottomVisitBtn, isOccupied && { opacity: 0.4 }]}
            disabled={isOccupied}
            onPress={() =>
              nav.navigate('SiteVisit', {
                propertyId: property.id,
                propertyTitle: titleStr,
                listingType: isLease ? 'LEASE' : 'RENT',
                location: locationStr,
              })
            }
            accessibilityRole="button"
            accessibilityLabel="Book Site Visit">
            <Icon name="calendar" size={18} color={isOccupied ? colors.muted : colors.body} />
            <AppText variant="caption" color={isOccupied ? colors.muted : colors.body} style={styles.bottomVisitText}>
              {isOccupied ? 'Occupied' : 'Visit'}
            </AppText>
          </Pressable>

          <Pressable
            style={[
              styles.bottomReserveBtn,
              { backgroundColor: isOccupied ? colors.muted : activeTheme.primary },
            ]}
            disabled={isOccupied}
            onPress={() => {
              if (isOccupied) return;
              setBookingError(null);
              setBookingSuccess(false);
              const u = sessionStore.getUser();
              if (u) {
                setBookingForm(prev => ({
                  ...prev,
                  name: prev.name || u.name || '',
                  phone: prev.phone || (u.phone ? u.phone.replace(/\D/g, '').slice(-10) : ''),
                  email: prev.email || u.email || '',
                }));
              }
              setShowBookingModal(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Reserve Property">
            <AppText variant="label" color={colors.white} style={styles.bottomReserveText}>
              {isOccupied ? 'Currently Occupied' : isLease ? 'Reserve Lease' : 'Reserve Rental'}
            </AppText>
            <Icon name="chevronRight" size={16} color={colors.white} />
          </Pressable>
        </View>

        {/* 4. Fullscreen Lightbox Modal */}
        {activeMedia ? (
          <Modal
            visible={true}
            transparent={true}
            animationType="fade"
            onRequestClose={() => setActiveMedia(null)}>
            <Pressable style={styles.modalBg} onPress={() => setActiveMedia(null)}>
              <View style={styles.modalContent}>
                <PropertyMediaSlide
                  uri={getRentMediaUri(activeMedia)}
                  isVideo={isVideoMedia(activeMedia)}
                  style={styles.modalImg}
                  aspectRatio={4 / 3}
                />
              </View>
            </Pressable>
          </Modal>
        ) : null}

        {/* 5. Booking / Enquiry Intake Modal */}
        <Modal
          visible={showBookingModal}
          transparent={true}
          animationType="slide"
          onRequestClose={() => {
            if (!bookingSubmitting) setShowBookingModal(false);
          }}>
          <KeyboardAvoidingView
            style={styles.bookingModalBg}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View
              style={[
                styles.bookingModalCard,
                {
                  maxHeight:
                    keyboardHeight > 0
                      ? Math.max(260, screenHeight - keyboardHeight - Math.max(insets.top, 24) - 12)
                      : Math.round(screenHeight * 0.88),
                  paddingBottom:
                    keyboardHeight > 0
                      ? 10
                      : Math.max(insets.bottom + 20, Platform.OS === 'ios' ? 32 : 24),
                },
              ]}>
              <View style={styles.bookingModalHeader}>
                <View style={styles.bookingTitleRow}>
                  <Icon name="key" size={20} color={colors.primary} />
                  <AppText variant="h3" color={colors.primary}>
                    {isLease ? 'Reserve Lease Property' : 'Reserve Rental Property'}
                  </AppText>
                </View>
                <Pressable
                  disabled={bookingSubmitting}
                  onPress={() => setShowBookingModal(false)}
                  hitSlop={8}>
                  <AppText variant="h3" color={colors.muted}>✕</AppText>
                </Pressable>
              </View>

              {bookingSuccess ? (
                <View style={styles.bookingSuccessBox}>
                  <View style={styles.iconCircleSuccess}>
                    <Icon name="check" size={32} color={colors.success} />
                  </View>
                  <AppText variant="h2" color={colors.primary} align="center">
                    Submitted Successfully!
                  </AppText>
                  <AppText variant="label" color="#940106" align="center" style={{ marginTop: 4, fontWeight: '700' }}>
                    {isLease ? 'Lease Reservation Submitted Successfully!' : 'Rental Reservation Submitted Successfully!'}
                  </AppText>
                  <AppText variant="body" color={colors.body} align="center" style={styles.honestNoteText}>
                    Your property reservation request has been submitted to the InfoNest leasing desk. Our local advisor will contact you to verify unit availability, lease terms, and arrange an in-person viewing.
                  </AppText>
                  <View style={styles.propertySummaryPill}>
                    <AppText variant="caption" color={colors.muted}>
                      {titleStr} (ID: {property.id})
                    </AppText>
                  </View>
                  <Button
                    label="Done"
                    style={styles.bookingDoneBtn}
                    onPress={() => {
                      setShowBookingModal(false);
                      setBookingSuccess(false);
                    }}
                  />
                </View>
              ) : (
                <>
                  <ScrollView
                    ref={bookingScrollRef}
                    showsVerticalScrollIndicator={false}
                    style={styles.bookingFormScroll}
                    contentContainerStyle={styles.bookingFormContent}
                    keyboardShouldPersistTaps="handled"
                    keyboardDismissMode="on-drag">
                    {/* Property Info Header */}
                    <View style={styles.bookingPropSummary}>
                      <AppText variant="label" color={colors.ink}>
                        {titleStr}
                      </AppText>
                      <AppText variant="caption" color={colors.muted}>
                        ID: {property.id} • {isLease ? 'Residential Lease' : 'Rental Unit'} • {priceStr}
                      </AppText>
                    </View>

                    {bookingError ? (
                      <View style={styles.bookingErrorBox}>
                        <Icon name="alert" size={18} color={colors.error} />
                        <AppText variant="caption" color={colors.error} style={styles.bookingErrorText}>
                          {bookingError}
                        </AppText>
                      </View>
                    ) : null}

                    <TextField
                      label="Your Full Name"
                      required
                      placeholder="e.g. Anand Sharma"
                      value={bookingForm.name}
                      onChangeText={t => {
                        setBookingForm(f => ({ ...f, name: t }));
                        if (bookingErrors.name) setBookingErrors(e => ({ ...e, name: undefined }));
                      }}
                      error={bookingErrors.name}
                    />

                    <TextField
                      label="Phone Number"
                      required
                      keyboardType="phone-pad"
                      maxLength={10}
                      placeholder="10-digit mobile number"
                      value={bookingForm.phone}
                      onChangeText={t => {
                        const cleanDigits = t.replace(/\D/g, '').slice(0, 10);
                        setBookingForm(f => ({ ...f, phone: cleanDigits }));
                        if (bookingErrors.phone) setBookingErrors(e => ({ ...e, phone: undefined }));
                      }}
                      error={bookingErrors.phone}
                    />

                    <TextField
                      label="Email Address"
                      required
                      keyboardType="email-address"
                      autoCapitalize="none"
                      placeholder="e.g. anand@gmail.com"
                      value={bookingForm.email}
                      onChangeText={t => {
                        setBookingForm(f => ({ ...f, email: t }));
                        if (bookingErrors.email) setBookingErrors(e => ({ ...e, email: undefined }));
                      }}
                      error={bookingErrors.email}
                    />

                    <TextField
                      label="Preferred Move-in Date"
                      required
                      placeholder="YYYY-MM-DD"
                      pickerMode="date"
                      value={bookingForm.moveInDate}
                      onChangeText={t => {
                        setBookingForm(f => ({ ...f, moveInDate: t }));
                        if (bookingErrors.moveInDate) setBookingErrors(e => ({ ...e, moveInDate: undefined }));
                      }}
                      error={bookingErrors.moveInDate}
                    />

                    <TextField
                      label="Tenant Count / Occupancy"
                      placeholder="e.g. Family of 3 or 2 Working Professionals"
                      value={bookingForm.tenantCount}
                      onFocus={() => {
                        setTimeout(() => bookingScrollRef.current?.scrollToEnd({ animated: true }), 150);
                      }}
                      onChangeText={t => setBookingForm(f => ({ ...f, tenantCount: t }))}
                    />

                    <TextField
                      label="Specific Requirements / Notes"
                      multiline
                      placeholder="Any specific questions about lease tenure, parking, or furnishings..."
                      value={bookingForm.notes}
                      onFocus={() => {
                        setTimeout(() => bookingScrollRef.current?.scrollToEnd({ animated: true }), 150);
                      }}
                      onChangeText={t => setBookingForm(f => ({ ...f, notes: t }))}
                    />

                    <View style={styles.disclaimerBox}>
                      <Icon name="alert" size={16} color={colors.primary} />
                      <AppText variant="caption" color={colors.body} style={styles.disclaimerText}>
                        Submission notifies our leasing desk to verify unit availability and schedule verification. No advance payment is charged at this step.
                      </AppText>
                    </View>
                  </ScrollView>
                  <View style={styles.bookingModalFooter}>
                    <Button
                      label={bookingSubmitting ? 'Submitting Request...' : 'Submit Reservation Request'}
                      loading={bookingSubmitting}
                      disabled={bookingSubmitting}
                      style={styles.submitBookingBtn}
                      onPress={handleBookingSubmit}
                    />
                  </View>
                </>
              )}
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.pageBg,
  },
  scrollContent: {
    flexGrow: 1,
  },
  heroWrap: {
    width: '100%',
    backgroundColor: colors.cream,
    position: 'relative',
    alignItems: 'center',
  },
  heroImg: {
    width: '100%',
  },
  heroPlaceholder: {
    height: 240,
    backgroundColor: colors.softBg,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs,
  },
  noImgText: {
    fontWeight: '600',
  },
  floatingTopBar: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badgeRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  topRightActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  shareCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  typeBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.sm,
  },
  badgeRent: {
    backgroundColor: colors.primary,
  },
  badgeLease: {
    backgroundColor: colors.primaryDark,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  subTypeBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.sm,
  },
  subTypeBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  mediaCountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(26, 29, 32, 0.75)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.pill,
    gap: 4,
  },
  mediaCountText: {
    fontSize: 11,
    fontWeight: '700',
  },
  view3DHeader: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    alignItems: 'center',
  },
  view3DPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radius.pill,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  view3DText: {
    fontSize: 13,
    fontWeight: '800',
  },
  rotationArcContainer: {
    width: '80%',
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -10,
    marginBottom: spacing.xs,
  },
  rotationArcLine: {
    width: '100%',
    height: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.15)',
    borderRadius: 1,
  },
  rotationHandle: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 3,
  },
  agentCardWrap: {
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
  },
  agentCard: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  agentInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  agentAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  agentTextCol: {
    flex: 1,
  },
  agentName: {
    fontSize: 14,
    fontWeight: '800',
  },
  agentRole: {
    fontSize: 11,
    color: colors.muted,
  },
  agentActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  agentCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.pageBg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  detailTabsWrap: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  detailTabItem: {
    paddingVertical: spacing.xs,
    position: 'relative',
    alignItems: 'center',
  },
  detailTabText: {
    fontSize: 14,
    fontWeight: '600',
  },
  detailTabTextActive: {
    fontWeight: '800',
    color: colors.ink,
  },
  detailActiveTabDot: {
    position: 'absolute',
    bottom: -2,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.primary,
  },
  thumbRowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingRight: spacing.lg,
  },
  thumbScroll: {
    flex: 1,
  },
  thumbStrip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.xs + 2,
    backgroundColor: colors.white,
  },
  thumbBox: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.softBg,
  },
  thumbBoxSelected: {
    borderColor: colors.primary,
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  videoThumb: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    backgroundColor: colors.primaryDark,
  },
  videoThumbText: {
    fontSize: 9,
    fontWeight: '800',
  },
  body: {
    padding: spacing.lg,
  },
  headlineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  priceContainer: {
    flex: 1,
  },
  mainPrice: {
    fontWeight: '800',
  },
  pricePerText: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  depositBadge: {
    backgroundColor: colors.softBg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'flex-end',
  },
  depositLabel: {
    fontSize: 10,
  },
  depositValue: {
    fontSize: 13,
    fontWeight: '800',
  },
  propertyTitle: {
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  locRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: spacing.lg,
  },
  locationText: {
    flex: 1,
    fontSize: 14,
  },
  specsCard: {
    marginBottom: spacing.lg,
    padding: spacing.md,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  specsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.md,
  },
  specBox: {
    alignItems: 'flex-start',
    width: '31%',
    maxWidth: '31%',
  },
  specVal: {
    marginTop: 4,
    fontWeight: '700',
    fontSize: 13,
  },
  sectionCard: {
    marginBottom: spacing.lg,
    padding: spacing.lg,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  cardHeaderTitle: {
    fontWeight: '700',
  },
  termsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.md,
  },
  termItem: {
    width: '48%',
    maxWidth: '48%',
  },
  termItemVal: {
    marginTop: 4,
    fontWeight: '700',
    fontSize: 13,
  },
  descText: {
    lineHeight: 22,
    color: colors.body,
  },
  amenitiesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.sm,
    marginTop: spacing.xs,
  },
  amenityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    backgroundColor: colors.softBg,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    width: '48.5%',
    maxWidth: '48.5%',
  },
  amenityIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.white,
    justifyContent: 'center',
    alignItems: 'center',
  },
  amenityNameText: {
    flex: 1,
    fontWeight: '600',
    fontSize: 12,
  },
  galleryWrap: {
    marginBottom: spacing.lg,
  },
  galleryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  galleryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  galleryGridItem: {
    width: '31.3%',
    aspectRatio: 1,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.softBg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  galleryThumb: {
    width: '100%',
    height: '100%',
  },
  enquiryActionRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  flexBtn: {
    flex: 1,
  },
  assistanceCard: {
    marginBottom: spacing.xl,
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: spacing.md,
  },
  assistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  assistIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.white,
    justifyContent: 'center',
    alignItems: 'center',
  },
  assistTextWrap: {
    flex: 1,
  },
  assistCallBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 3,
    borderRadius: radius.pill,
  },
  assistCallText: {
    fontWeight: '700',
    fontSize: 12,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  bottomCallBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.primaryLight,
    borderRadius: radius.lg,
    minWidth: 54,
  },
  bottomCallText: {
    fontWeight: '700',
    fontSize: 11,
    marginTop: 2,
  },
  bottomVisitBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.softBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    minWidth: 54,
  },
  bottomVisitText: {
    fontWeight: '700',
    fontSize: 11,
    marginTop: 2,
  },
  bottomReserveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    paddingVertical: Platform.select({ ios: spacing.sm + 4, default: spacing.sm + 2 }),
    borderRadius: radius.lg,
    gap: 6,
  },
  bottomReserveText: {
    fontWeight: '700',
    fontSize: 14,
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  modalContent: {
    width: '100%',
    justifyContent: 'center',
  },
  modalImg: {
    width: '100%',
  },
  bookingModalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  bookingModalCard: {
    backgroundColor: colors.white,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
    overflow: 'hidden',
  },
  bookingModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  bookingTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  bookingFormScroll: {
    marginTop: spacing.md,
    flexGrow: 0,
    flexShrink: 1,
  },
  bookingFormContent: {
    paddingBottom: spacing.md,
  },
  bookingModalFooter: {
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.white,
  },
  bookingPropSummary: {
    backgroundColor: colors.softBg,
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bookingErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: '#FEE2E2',
    padding: spacing.sm,
    borderRadius: radius.sm,
    marginBottom: spacing.md,
  },
  bookingErrorText: {
    flex: 1,
  },
  disclaimerBox: {
    flexDirection: 'row',
    gap: spacing.xs,
    backgroundColor: colors.softBg,
    padding: spacing.sm,
    borderRadius: radius.sm,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  disclaimerText: {
    flex: 1,
    lineHeight: 16,
  },
  submitBookingBtn: {
    marginBottom: 0,
  },
  bookingSuccessBox: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.sm,
  },
  iconCircleSuccess: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FDF2F2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  honestNoteText: {
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
    lineHeight: 22,
  },
  propertySummaryPill: {
    backgroundColor: colors.softBg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    marginBottom: spacing.xl,
  },
  bookingDoneBtn: {
    width: '100%',
  },
  occupiedAlertBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#F87171',
    borderRadius: radius.md,
    padding: spacing.md,
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
});
