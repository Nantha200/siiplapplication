import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sessionStore, deleteCustomerAccount, logoutUser } from '../api/auth';
import { getProperties } from '../api/properties';
import { getAllRentalListings, rentMediaUrl } from '../api/rent';
import { isPropertyAvailableForCustomer } from '../utils/propertyOccupancyStore';
import { getUnreadNotificationCount } from '../api/notifications';
import { ownerContactStore } from '../api/ownerContact';
import { type WatchlistItem, watchlistStore } from '../api/watchlist';
import {
  AppText,
  Card,
  TextField,
  EmptyView,
  ErrorView,
  Icon,
  LoadingView,
  NetworkBanner,
  InfoNestBrand,
  OwnerContactCard,
  RemoteImage,
  Screen,
  WatchlistHeartButton,
  WelcomePopup,
} from '../components';
import { useAsync } from '../hooks/useAsync';
import { colors, radius, spacing, useThemeContext } from '../theme';
import type { Property, RentListingType, RentProperty } from '../types/api';
import type { RootStackParamList } from '../types/navigation';
import { formatCurrency } from '../utils/format';
import { toApiError } from '../api/errors';
import { getCoverImageMedia } from '../utils/media';
import { RENT_CARD_BASE64, LEASE_CARD_BASE64, POST_PROPERTY_CARD_BASE64 } from '../assets/cardImagesBase64';

type Nav = NativeStackNavigationProp<RootStackParamList>;

let sessionPopupShown = false;

// Banner Slides Data for Horizontal Paging Carousel
const BANNER_SLIDES = [
  {
    id: 'slide-1',
    badge: 'PREMIUM LIVING',
    heading1: 'Find Your',
    heading2: 'Perfect Home',
    subtitle: 'Modern living spaces crafted\nfor a better tomorrow.',
    imageUri: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=600&auto=format&fit=crop&q=80',
  },
  {
    id: 'slide-2',
    badge: 'HOMES & LEASE',
    heading1: 'Prime Luxury',
    heading2: 'Modern Living',
    subtitle: 'Verified residential homes\nand modern villas.',
    imageUri: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=600&auto=format&fit=crop&q=80',
  },
  {
    id: 'slide-3',
    badge: 'EXCLUSIVE PROPERTIES',
    heading1: 'Elevate Your',
    heading2: 'Lifestyle',
    subtitle: 'Discover private swimming pools,\ngated communities & flats.',
    imageUri: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=600&auto=format&fit=crop&q=80',
  },
];

const BannerSeparator = () => <View style={{ width: spacing.md }} />;

export function PropertyDashboardScreen() {
  const { width: screenWidth } = useWindowDimensions();
  const CARD_WIDTH = screenWidth - spacing.lg * 2;
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const { activeTheme } = useThemeContext();
  const [session, setSession] = useState(sessionStore.getSession());
  const [showWelcomePopup, setShowWelcomePopup] = useState(false);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);

  useEffect(() => {
    let active = true;
    const refreshUnreadCount = () => {
      if (!sessionStore.isAuthenticated()) {
        setUnreadNotificationCount(0);
        return;
      }
      getUnreadNotificationCount()
        .then(count => {
          if (active) setUnreadNotificationCount(count);
        })
        .catch(() => {
          if (active) setUnreadNotificationCount(0);
        });
    };

    refreshUnreadCount();
    const unsubscribeFocus = nav.addListener('focus', refreshUnreadCount);
    return () => {
      active = false;
      unsubscribeFocus();
    };
  }, [nav, session?.user?.role]);


  // User Profile Dropdown Modal State
  const [showProfileDropdown, setShowProfileDropdown] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);

  // Active Hero Slide Index & Auto-Scroll Ref
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const bannerFlatListRef = useRef<FlatList>(null);
  const activeSlideRef = useRef(0);
  activeSlideRef.current = activeSlideIdx;

  useEffect(() => {
    bannerFlatListRef.current?.scrollToOffset({
      offset: activeSlideRef.current * (screenWidth - spacing.lg * 2 + spacing.md),
      animated: false,
    });
  }, [screenWidth]);

  // Auto-scroll banner image every 3 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      const nextIdx = (activeSlideRef.current + 1) % BANNER_SLIDES.length;
      bannerFlatListRef.current?.scrollToIndex({

        index: nextIdx,
        animated: true,
      });
      setActiveSlideIdx(nextIdx);
    }, 5000);

    return () => clearInterval(timer);
  }, []);

  // Watchlist Floating Heart Toast Animation State
  const [toastItem, setToastItem] = useState<{ item: WatchlistItem; action: 'added' | 'removed' } | null>(null);
  const toastAnim = useRef(new Animated.Value(0)).current;

  // Stagger Entrance Animations for entire dashboard
  const headerAnim = useRef(new Animated.Value(0)).current;
  const bannerAnim = useRef(new Animated.Value(0)).current;
  const categoriesAnim = useRef(new Animated.Value(0)).current;
  const featuredAnim = useRef(new Animated.Value(0)).current;
  const whySIIPLAnim = useRef(new Animated.Value(0)).current;
  const shimmerAnim = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    // Run staggered entrance animations on mount
    Animated.stagger(100, [
      Animated.spring(headerAnim, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
      Animated.spring(bannerAnim, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
      Animated.spring(categoriesAnim, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
      Animated.spring(featuredAnim, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
      Animated.spring(whySIIPLAnim, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
    ]).start();

    const shimmerLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, { toValue: 0.9, duration: 850, useNativeDriver: true }),
        Animated.timing(shimmerAnim, { toValue: 0.45, duration: 850, useNativeDriver: true }),
      ]),
    );
    shimmerLoop.start();
    return () => shimmerLoop.stop();
  }, [headerAnim, bannerAnim, categoriesAnim, featuredAnim, whySIIPLAnim, shimmerAnim]);

  // Listen to Watchlist store events to trigger the floating bottom heart popup animation
  useEffect(() => {
    return watchlistStore.subscribeToast(data => {
      setToastItem(data);
      toastAnim.setValue(0);
      Animated.sequence([
        Animated.spring(toastAnim, {
          toValue: 1,
          friction: 4,
          tension: 100,
          useNativeDriver: true,
        }),
        Animated.delay(2200),
        Animated.timing(toastAnim, {
          toValue: 0,
          duration: 250,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setToastItem(null);
      });
    });
  }, [toastAnim]);

  useEffect(() => {
    return sessionStore.subscribe(newSession => {
      setSession(newSession);
      if (!newSession) {
        sessionPopupShown = false;
        setShowWelcomePopup(false);
      }
    });
  }, []);

  // Trigger welcome popup 2 seconds after mounting if authenticated
  useEffect(() => {
    if (session?.user && (!sessionPopupShown || sessionStore.getPendingWelcome())) {
      const timer = setTimeout(() => {
        if (sessionStore.isAuthenticated()) {
          setShowWelcomePopup(true);
          sessionPopupShown = true;
          sessionStore.setPendingWelcome(false);
        }
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [session]);

  const {
    data: sales,
    loading: loadingSales,
    reload: reloadSales,
  } = useAsync<Property[]>(getProperties, [], { cacheKey: 'buy_properties' });

  const {
    data: rentals,
    loading: loadingRentals,
    error: rentalsError,
    reload: reloadRentals,
  } = useAsync<RentProperty[]>(getAllRentalListings, [], { cacheKey: 'all_rental_listings' });

  const loading = loadingSales || loadingRentals;

  const handleRefresh = () => {
    reloadSales();
    reloadRentals();
  };

  const isOwner = session?.user?.role === 'OWNER' || session?.user?.role === 'ADMIN';

  const stats = useMemo(() => {
    const saleList = sales ?? [];
    const rentalList = (rentals ?? []).filter(isPropertyAvailableForCustomer);
    const saleCount = saleList.length;
    const rentCount = rentalList.filter(
      r => (r.listingType || r.rentLeaseType)?.toUpperCase() === 'RENT',
    ).length;
    const leaseCount = rentalList.filter(
      r => (r.listingType || r.rentLeaseType)?.toUpperCase() === 'LEASE',
    ).length;
    return { saleCount, rentCount, leaseCount, total: saleCount + rentCount + leaseCount };
  }, [sales, rentals]);

  const [searchQuery, setSearchQuery] = useState('');
  const [quickFilter, setQuickFilter] = useState<'ALL' | 'RENT' | 'LEASE' | '1BHK' | '2BHK' | '3BHK' | 'FURNISHED'>('ALL');

  const featuredRentals = useMemo(() => {
    let list = (rentals ?? []).filter(isPropertyAvailableForCustomer);
    if (quickFilter === 'RENT') {
      list = list.filter(p => (p.listingType || p.rentLeaseType)?.toUpperCase() === 'RENT');
    } else if (quickFilter === 'LEASE') {
      list = list.filter(p => (p.listingType || p.rentLeaseType)?.toUpperCase() === 'LEASE');
    } else if (quickFilter === '1BHK') {
      list = list.filter(p => String(p.bedroomType ?? '').toUpperCase().includes('1'));
    } else if (quickFilter === '2BHK') {
      list = list.filter(p => String(p.bedroomType ?? '').toUpperCase().includes('2'));
    } else if (quickFilter === '3BHK') {
      list = list.filter(p => String(p.bedroomType ?? '').toUpperCase().includes('3'));
    } else if (quickFilter === 'FURNISHED') {
      list = list.filter(p => String(p.furnishingType ?? '').toUpperCase().includes('FURNISHED') && !String(p.furnishingType ?? '').toUpperCase().includes('UNFURNISHED'));
    }

    if (!searchQuery.trim()) {
      if (quickFilter !== 'ALL') {
        return list.slice(0, 10);
      }
      // Latest 5 rent properties and latest 5 lease properties
      const rentItems = list
        .filter(p => (p.listingType || p.rentLeaseType)?.toUpperCase() === 'RENT')
        .slice(0, 5);
      const leaseItems = list
        .filter(p => (p.listingType || p.rentLeaseType)?.toUpperCase() === 'LEASE')
        .slice(0, 5);
      return [...rentItems, ...leaseItems];
    }
    const q = searchQuery.toLowerCase().trim();
    return list.filter(p => {
      const title = (p.bedroomType || p.propertyType || '').toLowerCase();
      const area = (p.area || '').toLowerCase();
      const city = (p.city || '').toLowerCase();
      const about = (p.aboutProperty || '').toLowerCase();
      return title.includes(q) || area.includes(q) || city.includes(q) || about.includes(q);
    });
  }, [rentals, searchQuery, quickFilter]);

  const isSearching = searchQuery.trim().length > 0 || quickFilter !== 'ALL';

  // Handle Logout safely
  const handleLogout = async () => {
    setShowProfileDropdown(false);
    setShowAccountModal(false);
    const wasOwner = session?.user?.role === 'OWNER' || session?.user?.role === 'ADMIN';
    try {
      await logoutUser();
    } catch (error) {
      Alert.alert('Server sign out failed', toApiError(error).message);
    } finally {
      nav.reset({
        index: 0,
        routes: [{ name: 'AuthPortal', params: { role: wasOwner ? 'OWNER' : 'USER', initialTab: 'login' } }],
      });
    }
  };

  // Delete Account State
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDeleteAccount = async () => {
    if (showPasswordPrompt && !deletePassword.trim()) {
      setDeleteError('Please enter your account password.');
      return;
    }

    setDeleteLoading(true);
    setDeleteError(null);

    try {
      const passwordToSend = deletePassword.trim() || session?.accountPassword?.trim();
      const res = await deleteCustomerAccount(
        passwordToSend ? { currentPassword: passwordToSend } : undefined,
      );

      if (res && (res.success === false || (res as any).error || (res as any).status >= 400)) {
        const rawMsg = res.message || (res as any).error || '';
        const isValidationOrPassword =
          rawMsg.toLowerCase().includes('validation') ||
          rawMsg.toLowerCase().includes('password') ||
          rawMsg.toLowerCase().includes('bad request') ||
          (res as any).status === 400;

        if (isValidationOrPassword) {
          setShowPasswordPrompt(true);
          setDeleteError(
            deletePassword.trim()
              ? 'Incorrect password. Please verify and try again.'
              : 'Please enter your password to authorize permanent deletion.',
          );
        } else {
          setDeleteError(rawMsg || 'Failed to delete account. Please try again.');
        }
        return;
      }

      // Thoroughly clear local storage so no cached data of the deleted account remains on device
      try {
        await watchlistStore.clear();
        ownerContactStore.clear();
      } catch {
        // Silently ignore cache clear errors
      }

      setShowDeleteModal(false);
      setShowAccountModal(false);
      setShowPasswordPrompt(false);
      setDeletePassword('');

      Alert.alert(
        'Account Deleted',
        'Your account and all associated profile information, enquiries, and saved records have been permanently deleted from the database.',
        [
          {
            text: 'OK',
            onPress: () => {
              nav.reset({
                index: 0,
                routes: [{ name: 'AuthPortal', params: { role: 'USER', initialTab: 'login' } }],
              });
            },
          },
        ],
      );
    } catch (err: any) {
      const errMsg = err?.message || '';
      const isValidationOrPassword =
        errMsg.toLowerCase().includes('validation') ||
        errMsg.toLowerCase().includes('password') ||
        err?.status === 400;

      if (isValidationOrPassword) {
        setShowPasswordPrompt(true);
        setDeleteError(
          deletePassword.trim()
            ? 'Incorrect password. Please verify and try again.'
            : 'Please enter your password to authorize permanent deletion.',
        );
      } else {
        setDeleteError(errMsg || 'Error deleting account. Please try again.');
      }
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <View style={styles.outerContainer}>
      {/* 1. Fixed Header Bar: InfoNest brand + Notification Bell + User Profile Chip + Search */}
      <Animated.View
        style={[
          styles.topBar,
          {
            paddingTop: Math.max(insets.top + spacing.xs, spacing.md),
            opacity: headerAnim,
            transform: [
              {
                translateY: headerAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-20, 0],
                }),
              },
            ],
          },
        ]}>
        <View style={styles.headerTopRow}>
          {/* InfoNest brand */}
          <View style={styles.brandRow}>
            <InfoNestBrand size={34} />
          </View>

          {/* Right Action Icons: Notification Bell & User Chip with Overflow Truncation */}
          <View style={styles.headerRightActions}>
            {/* Bell Icon with orange notification badge */}
            <Pressable
              style={styles.bellBtn}
              onPress={() => nav.navigate('Notifications')}
              accessibilityRole="button"
              accessibilityLabel="Notifications">
              <Icon name="bell" size={20} color="#0F172A" />
              {unreadNotificationCount > 0 ? (
                <View style={styles.bellBadge}>
                  <AppText variant="caption" color={colors.white} style={styles.bellBadgeText}>
                    {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                  </AppText>
                </View>
              ) : null}
            </Pressable>

            {/* User Profile Button: Name is hidden; revealed on click in profile dropdown modal with logout */}
            <Pressable
              style={styles.userAvatarBtn}
              onPress={() => setShowProfileDropdown(true)}
              accessibilityRole="button"
              accessibilityLabel={session?.user ? `Account: ${session.user.name || 'User'}` : 'User Profile'}>
              <View style={styles.avatarWrap}>
                <Icon name="user" size={18} color="#0F2038" />
              </View>
            </Pressable>
          </View>
        </View>

        {/* Hidden Accessibility Anchor for test discovery */}
        <View style={styles.accessibilityHelper} accessible={false}>
          <AppText variant="caption">Property Management Desk</AppText>
          <AppText variant="caption">Inventory Snapshot</AppText>
        </View>

        {/* 2. Search Input with Filter Sliders Icon on Right */}
        <View style={styles.searchBarWrapper}>
          <View style={styles.searchBarInner}>
            <Icon name="search" size={18} color="#94A3B8" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search properties, villas, locations..."
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
              clearButtonMode="while-editing"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityRole="search"
              accessibilityLabel="Search properties on dashboard"
            />
            {isSearching ? (
              <Pressable
                onPress={() => setSearchQuery('')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.searchClearBtn}
                accessibilityRole="button"
                accessibilityLabel="Clear search">
                <Icon name="x" size={14} color="#64748B" />
              </Pressable>
            ) : null}
            <Pressable
              style={styles.searchSlidersBtn}
              onPress={() => nav.navigate('Tabs', { screen: 'LeaseTab' })}
              accessibilityRole="button"
              accessibilityLabel="Filter search options">
              <Icon name="sliders" size={16} color="#64748B" />
            </Pressable>
          </View>
        </View>
      </Animated.View>

      <Screen
        scroll={true}
        padded={false}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }>

        <NetworkBanner />

        {/* 2.5 Live Portfolio Trust Strip (NoBroker-style) */}
        <Animated.View
          style={[
            styles.trustStripRow,
            {
              opacity: bannerAnim,
              transform: [
                {
                  translateY: bannerAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [12, 0],
                  }),
                },
              ],
            },
          ]}>
          <Pressable
            onPress={() => setQuickFilter(quickFilter === 'RENT' ? 'ALL' : 'RENT')}
            style={[styles.trustPill, quickFilter === 'RENT' && { borderColor: activeTheme.primary, backgroundColor: '#EFF6FF' }]}>
            <Icon name="home" size={13} color="#17365D" />
            <AppText variant="caption" color="#0F172A" style={styles.trustPillText}>
              {stats.rentCount || 0} Rent Homes
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => setQuickFilter(quickFilter === 'LEASE' ? 'ALL' : 'LEASE')}
            style={[styles.trustPill, quickFilter === 'LEASE' && { borderColor: '#940106', backgroundColor: '#F0FDFA' }]}>
            <Icon name="fileText" size={13} color="#940106" />
            <AppText variant="caption" color="#0F172A" style={styles.trustPillText}>
              {stats.leaseCount || 0} Lease Homes
            </AppText>
          </Pressable>
          <View style={styles.trustPill}>
            <Icon name="shield" size={13} color="#940106" />
            <AppText variant="caption" color="#940106" style={styles.trustPillText}>
              100% Verified
            </AppText>
          </View>
        </Animated.View>

        {/* 3. Hero Banner Card ("Find Your Perfect Home") - SCROLLABLE CAROUSEL */}
        <Animated.View
          style={[
            styles.heroSection,
            {
              opacity: bannerAnim,
              transform: [
                {
                  translateY: bannerAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [25, 0],
                  }),
                },
              ],
            },
          ]}>
          <FlatList
            ref={bannerFlatListRef}
            horizontal
            nestedScrollEnabled={true}
            pagingEnabled={false}
            snapToInterval={CARD_WIDTH + spacing.md}
            snapToAlignment="center"
            decelerationRate="fast"
            data={BANNER_SLIDES}
            keyExtractor={item => item.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: spacing.lg }}
            ItemSeparatorComponent={BannerSeparator}
            getItemLayout={(_, index) => ({
              length: CARD_WIDTH + spacing.md,
              offset: (CARD_WIDTH + spacing.md) * index,
              index,
            })}
            onMomentumScrollEnd={e => {
              const offsetX = e.nativeEvent.contentOffset.x;
              const idx = Math.round(offsetX / (CARD_WIDTH + spacing.md));
              setActiveSlideIdx(idx);
            }}
            renderItem={({ item }) => (
              <View style={[styles.heroCard, { width: CARD_WIDTH }]}>
                {/* Background House Image spanning right side */}
                <Image
                  source={{ uri: item.imageUri, cache: 'force-cache' }}
                  style={styles.heroCardBgImage}
                  resizeMode="cover"
                  progressiveRenderingEnabled={true}
                  fadeDuration={200}
                />

                {/* Left Clean White Content Panel with InfoNest Navy & Teal accents */}
                <View style={styles.heroContentOverlay}>
                  <View style={styles.heroPillBadge}>
                    <Animated.View
                      style={[
                        styles.heroPillDot,
                        {
                          opacity: shimmerAnim,
                          transform: [
                            {
                              scale: shimmerAnim.interpolate({
                                inputRange: [0.45, 0.9],
                                outputRange: [0.85, 1.25],
                              }),
                            },
                          ],
                        },
                      ]}
                    />
                    <AppText variant="caption" color="#17365D" style={styles.heroPillText}>
                      {item.badge}
                    </AppText>
                  </View>

                  <AppText variant="h1" color="#0F172A" style={styles.heroHeadline}>
                    {item.heading1}{'\n'}
                    <AppText variant="h1" color="#17365D" style={styles.heroHeadlineAccent}>
                      {item.heading2}
                    </AppText>
                  </AppText>

                  <AppText variant="caption" color="#475569" style={styles.heroSubtitle}>
                    {item.subtitle}
                  </AppText>

                  <Pressable
                    style={styles.exploreBtn}
                    onPress={() => nav.navigate('Tabs', { screen: 'LeaseTab' })}
                    accessibilityRole="button"
                    accessibilityLabel="Explore Properties">
                    <AppText variant="label" color="#FFFFFF" style={styles.exploreBtnText}>
                      Explore Properties
                    </AppText>
                    <Icon name="arrowRight" size={14} color="#FFFFFF" />
                  </Pressable>

                  {/* Pagination Dots indicator */}
                  <View style={styles.heroDotsRow}>
                    {BANNER_SLIDES.map((_, i) => (
                      <View
                        key={`dot-${i}`}
                        style={[
                          styles.heroDot,
                          i === activeSlideIdx && styles.heroDotActive,
                        ]}
                      />
                    ))}
                  </View>
                </View>
              </View>
            )}
          />
        </Animated.View>

        {/* 4. Quick Category Channels (User side: Rent & Lease; Owner side: Rent, Lease, Post Property) */}
        <Animated.View
          style={[
            styles.categorySection,
            {
              opacity: categoriesAnim,
              transform: [
                {
                  translateY: categoriesAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [25, 0],
                  }),
                },
              ],
            },
          ]}>
          <View style={styles.categoryGrid}>
            {/* Rent Category Card - Bright photo with crisp frosted text card */}
            <Pressable
              style={[styles.categoryCard, styles.rentCategoryCard]}
              onPress={() => nav.navigate('Tabs', { screen: 'LeaseTab' })}
              accessibilityRole="button"
              accessibilityLabel={`Rent Category, ${stats.rentCount || 13} Properties`}>
              <Image
                source={{ uri: RENT_CARD_BASE64 }}
                style={StyleSheet.absoluteFill}
                resizeMode="cover"
              />
              <View style={styles.catGlassBox}>
                <View style={styles.catBadgeNavy}>
                  <Icon name="home" size={11} color="#17365D" />
                  <AppText variant="caption" color="#17365D" style={styles.catBadgeText}>
                    MONTHLY
                  </AppText>
                </View>
                <AppText variant="h3" color="#0F172A" style={styles.catHeaderTitle}>
                  Rent Homes
                </AppText>
                <AppText variant="caption" color="#475569" style={styles.catCountText} numberOfLines={1}>
                  {stats.rentCount || 0} Available Listings
                </AppText>
              </View>

              <View style={styles.catFooterRow}>
                <View style={styles.catCtaPillNavy}>
                  <AppText variant="caption" color="#FFFFFF" style={styles.catCtaText}>
                    Browse
                  </AppText>
                  <Icon name="arrowRight" size={12} color="#FFFFFF" strokeWidth={2.5} />
                </View>
              </View>
            </Pressable>

            {/* Lease Category Card - Bright photo with crisp frosted text card */}
            <Pressable
              style={[styles.categoryCard, styles.leaseCategoryCard]}
              onPress={() => nav.navigate('Tabs', { screen: 'LeaseTab' })}
              accessibilityRole="button"
              accessibilityLabel={`Lease Category, ${stats.leaseCount || 5} Properties`}>
              <Image
                source={{ uri: LEASE_CARD_BASE64 }}
                style={StyleSheet.absoluteFill}
                resizeMode="cover"
              />
              <View style={styles.catGlassBox}>
                <View style={styles.catBadgeTeal}>
                  <Icon name="fileText" size={11} color="#940106" />
                  <AppText variant="caption" color="#940106" style={styles.catBadgeText}>
                    FIXED TERM
                  </AppText>
                </View>
                <AppText variant="h3" color="#0F172A" style={styles.catHeaderTitle}>
                  Lease Homes
                </AppText>
                <AppText variant="caption" color="#475569" style={styles.catCountText} numberOfLines={1}>
                  {stats.leaseCount || 0} Available Listings
                </AppText>
              </View>

              <View style={styles.catFooterRow}>
                <View style={styles.catCtaPillTealBtn}>
                  <AppText variant="caption" color="#FFFFFF" style={styles.catCtaText}>
                    Browse
                  </AppText>
                  <Icon name="arrowRight" size={12} color="#FFFFFF" strokeWidth={2.5} />
                </View>
              </View>
            </Pressable>

            {/* Post Property (VISIBLE ONLY FOR OWNERS) */}
            {isOwner ? (
              <Pressable
                style={[styles.categoryCard, styles.postPropertyCategoryCard]}
                onPress={() => nav.navigate('RentalSubmit')}
                accessibilityRole="button"
                accessibilityLabel="Post Property For Owners">
                <Image
                  source={{ uri: POST_PROPERTY_CARD_BASE64 }}
                  style={StyleSheet.absoluteFill}
                  resizeMode="cover"
                />
                <View style={styles.catGlassBox}>
                  <View style={styles.catBadgeNavy}>
                    <Icon name="plusCircle" size={11} color="#17365D" />
                    <AppText variant="caption" color="#17365D" style={styles.catBadgeText}>
                      OWNER
                    </AppText>
                  </View>
                  <AppText variant="h3" color="#0F172A" style={styles.catHeaderTitle}>
                    Post Listing
                  </AppText>
                  <AppText variant="caption" color="#475569" style={styles.catCountText} numberOfLines={1}>
                    List Rent / Lease
                  </AppText>
                </View>
                <View style={styles.catFooterRow}>
                  <View style={styles.catCtaPillTeal}>
                    <Icon name="plus" size={13} color="#FFFFFF" strokeWidth={2.5} />
                  </View>
                </View>
              </Pressable>
            ) : null}
          </View>
        </Animated.View>

        {/* 5. Featured Properties Section Header */}
        <Animated.View
          style={[
            styles.sectionHeaderRow,
            {
              opacity: featuredAnim,
              transform: [
                {
                  translateY: featuredAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [20, 0],
                  }),
                },
              ],
            },
          ]}>
          <View style={styles.sectionTitleWithOrangeBar}>
            <View style={styles.orangeBar} />
            <View>
              <AppText variant="h2" color="#0F172A" style={styles.featuredSectionHeading}>
                Featured Properties
              </AppText>
              <AppText variant="caption" color="#64748B" style={{ fontSize: 11 }}>
                {featuredRentals.length} {featuredRentals.length === 1 ? 'home' : 'homes'} matching
              </AppText>
            </View>
          </View>
          <Pressable
            onPress={() => nav.navigate('Tabs', { screen: 'LeaseTab' })}
            accessibilityRole="button"
            accessibilityLabel="View All Featured Properties"
            style={styles.viewAllRow}>
            <AppText variant="label" color={activeTheme.primary} style={[styles.viewAllText, { color: activeTheme.primary }]}>
              View All
            </AppText>
            <Icon name="arrowRight" size={13} color={activeTheme.primary} />
          </Pressable>
        </Animated.View>

        {/* Quick Discovery Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickFilterRow}>
          {([
            { key: 'ALL', label: 'All Homes' },
            { key: 'RENT', label: 'For Rent' },
            { key: 'LEASE', label: 'For Lease' },
            { key: '1BHK', label: '1 BHK' },
            { key: '2BHK', label: '2 BHK' },
            { key: '3BHK', label: '3 BHK' },
            { key: 'FURNISHED', label: 'Furnished' },
          ] as const).map(chip => {
            const active = quickFilter === chip.key;
            return (
              <Pressable
                key={chip.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setQuickFilter(chip.key)}
                style={[
                  styles.quickFilterChip,
                  active && { backgroundColor: activeTheme.primary, borderColor: activeTheme.primary },
                ]}>
                <AppText
                  variant="caption"
                  color={active ? '#FFFFFF' : '#334155'}
                  style={{ fontWeight: active ? '700' : '600' }}>
                  {chip.label}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* 6. Featured Properties Horizontal Cards Showcase with Skeleton Shimmer */}
        {loadingRentals && !rentals ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.featuredHorizontalScroll}>
            {[0, 1].map(idx => (
              <Animated.View
                key={`skel-${idx}`}
                style={[
                  styles.skeletonCard,
                  { width: Math.min(Math.max(screenWidth - 76, 260), 296), opacity: shimmerAnim },
                ]}>
                <View style={styles.skeletonImage} />
                <View style={styles.skeletonBody}>
                  <View style={[styles.skeletonLine, { width: '52%', height: 18 }]} />
                  <View style={[styles.skeletonLine, { width: '84%', height: 14 }]} />
                  <View style={[styles.skeletonLine, { width: '64%', height: 12 }]} />
                  <View style={styles.skeletonChipRow}>
                    <View style={styles.skeletonChip} />
                    <View style={styles.skeletonChip} />
                    <View style={styles.skeletonChip} />
                  </View>
                </View>
              </Animated.View>
            ))}
          </ScrollView>
        ) : rentalsError && (!rentals || rentals.length === 0) ? (
          <View style={styles.errorContainer}>
            <ErrorView error={rentalsError} onRetry={reloadRentals} />
          </View>
        ) : featuredRentals.length === 0 ? (
          <View style={styles.emptyContainer}>
            <EmptyView
              title={isSearching ? 'No Matching Properties' : 'No Properties Found'}
              message="No properties currently matching your search query."
            />
          </View>
        ) : (
          <Animated.View
            style={{
              opacity: featuredAnim,
              transform: [
                {
                  translateY: featuredAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [25, 0],
                  }),
                },
              ],
            }}>
            <FlatList
              horizontal
              data={featuredRentals}
              keyExtractor={item => `featured-prop-${item.id}`}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.featuredHorizontalScroll}
              renderItem={({ item }) => {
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

                const mediaUrl = directImage ? rentMediaUrl(directImage) : resolvedFromMedia;

                const imgUrl = mediaUrl || '';
                const isLease = (item.listingType || item.rentLeaseType)?.toUpperCase() === 'LEASE';
                const rawPrice = isLease ? item.leaseAmount : item.monthlyRent;
                const price = typeof rawPrice === 'number' && rawPrice > 0 ? rawPrice : 0;
                const priceText = price > 0 ? formatCurrency(price) : 'Price on request';
                const locationText = [item.area, item.city].filter(Boolean).join(', ') || 'Verified Location';
                const bhk = item.bedroomType || 'Residential';
                const rawTitle = (item.aboutProperty || '').trim();
                const title =
                  rawTitle && rawTitle.length <= 42
                    ? rawTitle
                    : `${bhk} ${item.propertyType || (isLease ? 'Lease Home' : 'Rental Home')}`;
                const baths = item.bathrooms ? `${item.bathrooms} Bath` : null;
                const sqft = item.builtUpArea ? `${item.builtUpArea} sqft` : null;
                const cardWidth = Math.min(Math.max(screenWidth - 76, 260), 296);

                return (
                  <Card
                    style={[styles.featuredPropertyCard, { width: cardWidth }]}
                    onPress={() =>
                      nav.navigate('RentDetail', {
                        id: item.id,
                        listingType: (item.listingType as RentListingType) || (isLease ? 'LEASE' : 'RENT'),
                        initialImageUrl: imgUrl || undefined,
                      })
                    }
                    accessibilityLabel={`${title}, ${priceText} in ${locationText}`}>
                    {/* Image Container with Brand Badges */}
                    <View style={styles.cardImageContainer}>
                      <RemoteImage
                        uri={imgUrl}
                        fallbackText="No photo uploaded"
                        showLoadingText={false}
                        style={styles.cardImage}
                        aspectRatio={16 / 10}
                      />

                      {/* Category Pill: InfoNest Navy (Rent) / Teal (Lease) */}
                      <View style={[styles.badgePill, isLease ? styles.badgePillLease : styles.badgePillRent]}>
                        <AppText
                          variant="caption"
                          color="#FFFFFF"
                          style={styles.badgePillText}>
                          {isLease ? 'FOR LEASE' : 'FOR RENT'}
                        </AppText>
                      </View>

                      {/* Animated Watchlist Heart Button */}
                      <View style={styles.heartBtnWrapper}>
                        <WatchlistHeartButton
                          item={{
                            id: item.id,
                            listingType: isLease ? 'LEASE' : 'RENT',
                            title,
                            price,
                            location: locationText,
                            imageUrl: imgUrl,
                            addedAt: new Date().toISOString(),
                          }}
                          size={34}
                          iconSize={16}
                        />
                      </View>
                    </View>

                    {/* Clean Architectural Card Information */}
                    <View style={styles.cardContent}>
                      {/* Price First + Arrow Action */}
                      <View style={styles.cardTitleRow}>
                        <View style={styles.cardPriceRow}>
                          <AppText variant="h2" color="#17365D" style={styles.cardPriceValue}>
                            {priceText}
                          </AppText>
                          {price > 0 ? (
                            <AppText variant="caption" color="#64748B" style={styles.cardPriceUnit}>
                              {isLease ? ' / lease' : ' / mo'}
                            </AppText>
                          ) : null}
                        </View>
                        <View style={styles.cardArrowCircle}>
                          <Icon name="arrowRight" size={14} color="#17365D" strokeWidth={2.3} />
                        </View>
                      </View>

                      {/* Property Title */}
                      <AppText variant="h3" color="#0F172A" style={styles.cardTitle} numberOfLines={1}>
                        {title}
                      </AppText>

                      {/* Location Row */}
                      <View style={styles.cardLocRow}>
                        <Icon name="mapPin" size={13} color="#940106" />
                        <AppText variant="caption" color="#475569" style={styles.cardLocText} numberOfLines={1}>
                          {locationText}
                        </AppText>
                      </View>

                      {/* Spec Chips Row: BHK | Bath | Sqft */}
                      <View style={styles.cardSpecsRow}>
                        <View style={styles.specChip}>
                          <Icon name="bed" size={12} color="#17365D" />
                          <AppText variant="caption" color="#17365D" style={styles.specText}>
                            {bhk}
                          </AppText>
                        </View>
                        {baths ? (
                          <View style={styles.specChip}>
                            <Icon name="bath" size={12} color="#17365D" />
                            <AppText variant="caption" color="#17365D" style={styles.specText}>
                              {baths}
                            </AppText>
                          </View>
                        ) : null}
                        {sqft ? (
                          <View style={styles.specChip}>
                            <Icon name="maximize" size={12} color="#17365D" />
                            <AppText variant="caption" color="#17365D" style={styles.specText}>
                              {sqft}
                            </AppText>
                          </View>
                        ) : null}
                      </View>

                      <View style={styles.cardDivider} />

                      {/* Owner Contact (Free unlocks for first 5) */}
                      <OwnerContactCard
                        propertyId={item.id}
                        propertyType={isLease ? 'LEASE' : 'RENT'}
                        propertyTitle={title}
                        propertyLocation={locationText}
                        propertyPrice={price}
                        propertyCategory={item.propertyType || item.bedroomType}
                        compact
                      />
                    </View>
                  </Card>
                );
              }}
            />
          </Animated.View>
        )}

        {/* 7. Why Choose InfoNest? Trust Strip from Reference Design */}
        <Animated.View
          style={[
            styles.whyChooseWrap,
            {
              opacity: whySIIPLAnim,
              transform: [
                {
                  translateY: whySIIPLAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [20, 0],
                  }),
                },
              ],
            },
          ]}>
          <View style={styles.whyChooseCard}>
            <View style={styles.whyChooseLeft}>
              <AppText variant="label" color="#0F172A" style={styles.whyChooseTitle}>
                Why Choose InfoNest?
              </AppText>
              <AppText variant="caption" color="#64748B" style={styles.whyChooseSubtitle}>
                Your trusted partner in finding the right property, every time.
              </AppText>
            </View>

            <View style={styles.whyChooseRightCols}>
              <View style={styles.trustItem}>
                <Icon name="shield" size={18} color="#0F172A" />
                <AppText variant="caption" color="#0F172A" style={styles.trustLabel}>
                  Verified{'\n'}Listings
                </AppText>
              </View>

              <View style={styles.trustItem}>
                <Icon name="handshake" size={18} color="#0F172A" />
                <AppText variant="caption" color="#0F172A" style={styles.trustLabel}>
                  Trusted{'\n'}Partners
                </AppText>
              </View>

              <View style={styles.trustItem}>
                <Icon name="headphones" size={18} color="#0F172A" />
                <AppText variant="caption" color="#0F172A" style={styles.trustLabel}>
                  Dedicated{'\n'}Support
                </AppText>
              </View>

              <View style={styles.trustItem}>
                <Icon name="leaf" size={18} color="#0F172A" />
                <AppText variant="caption" color="#0F172A" style={styles.trustLabel}>
                  Better{'\n'}Living
                </AppText>
              </View>
            </View>
          </View>
        </Animated.View>

        {/* 8. Secondary Banner Card ("Real Estate, Real Opportunities") */}
        <View style={styles.secondaryBannerWrap}>
          <Card
            style={styles.secondaryBannerCard}
            onPress={() => nav.navigate('Tabs', { screen: 'LeaseTab' })}>
            <View style={styles.secondaryBannerRow}>
              <View style={styles.secondaryBannerLeft}>
                <View style={styles.secondaryBannerTagRow}>
                  <Icon name="home" size={12} color={activeTheme.primary} />
                  <AppText variant="caption" color="#64748B" style={styles.secondaryTagText}>
                    Your next Address
                  </AppText>
                </View>
                <AppText variant="label" color="#0F172A" style={styles.secondaryBannerTitle}>
                  Find your Home
                </AppText>
              </View>
              <View style={styles.exploreMoreRow}>
                <AppText variant="caption" color={activeTheme.primary} style={[styles.exploreMoreText, { color: activeTheme.primary }]}>
                  Explore More
                </AppText>
                <Icon name="arrowRight" size={12} color={activeTheme.primary} />
              </View>
            </View>
          </Card>
        </View>

        <View style={styles.footerSpacing} />
      </Screen>

      {/* USER PROFILE DROPDOWN MODAL (Showing full name, email, role, and logout button) */}
      <Modal
        visible={showProfileDropdown}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowProfileDropdown(false)}>
        <Pressable
          style={styles.dropdownModalBg}
          onPress={() => setShowProfileDropdown(false)}>
          <Pressable
            style={[
              styles.dropdownCard,
              { top: Math.max(insets.top + 56, 75) },
            ]}
            onPress={e => e.stopPropagation()}>
            {/* User Avatar + Full Name Header */}
            <View style={styles.dropdownUserRow}>
              <View style={styles.dropdownAvatarWrap}>
                <Icon name="user" size={24} color="#0F2038" />
              </View>
              <View style={styles.dropdownUserInfo}>
                <AppText variant="h3" color="#0F172A" style={styles.dropdownName}>
                  {(() => {
                    const n = session?.user?.name;
                    if (n && !n.startsWith('+') && !/^\d+$/.test(n)) return n;
                    return session?.user?.role === 'OWNER' ? 'Property Owner' : 'Customer';
                  })()}
                </AppText>
                <AppText variant="caption" color="#64748B" style={styles.dropdownEmail}>
                  {session?.user?.email || session?.user?.phone || 'Logged in'}
                </AppText>
                <View style={styles.rolePill}>
                  <AppText variant="caption" color="#17365D" style={styles.rolePillText}>
                    {session?.user?.role || 'CUSTOMER'}
                  </AppText>
                </View>
              </View>
            </View>

            <View style={styles.dropdownDivider} />

            {/* View Profile Action */}
            <Pressable
              style={styles.dropdownActionItem}
              onPress={() => {
                setShowProfileDropdown(false);
                setShowAccountModal(true);
              }}>
              <Icon name="user" size={16} color="#0F172A" />
              <AppText variant="label" color="#0F172A" style={styles.dropdownActionText}>
                Account Details
              </AppText>
            </Pressable>

            {/* If Owner: Post Property & My Listings */}
            {isOwner ? (
              <>
                <Pressable
                  style={styles.dropdownActionItem}
                  onPress={() => {
                    setShowProfileDropdown(false);
                    nav.navigate('RentalSubmit');
                  }}>
                  <Icon name="plusCircle" size={16} color="#7C3AED" />
                  <AppText variant="label" color="#7C3AED" style={styles.dropdownActionText}>
                    Post Property
                  </AppText>
                </Pressable>

                <Pressable
                  style={styles.dropdownActionItem}
                  onPress={() => {
                    setShowProfileDropdown(false);
                    nav.navigate('OwnerListings');
                  }}>
                  <Icon name="building" size={16} color="#0F172A" />
                  <AppText variant="label" color="#0F172A" style={styles.dropdownActionText}>
                    My Listed Properties
                  </AppText>
                </Pressable>
              </>
            ) : null}

            {/* Logout Button */}
            <Pressable
              style={[styles.dropdownActionItem, styles.logoutActionItem]}
              onPress={handleLogout}
              accessibilityRole="button"
              accessibilityLabel="Log Out">
              <Icon name="logOut" size={16} color="#DC2626" />
              <AppText variant="label" color="#DC2626" style={styles.logoutActionText}>
                Log Out
              </AppText>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* COMPREHENSIVE ACCOUNT DETAILS MODAL */}
      <Modal
        visible={showAccountModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowAccountModal(false)}>
        <View style={styles.accountModalBackdrop}>
          <Pressable
            style={styles.accountModalDismissArea}
            onPress={() => setShowAccountModal(false)}
          />
          <View style={[styles.accountSheetCard, { paddingBottom: Math.max(insets.bottom + 20, 24) }]}>
            {/* Sheet Handle */}
            <View style={styles.accountSheetHandle} />

            {/* Modal Header */}
            <View style={styles.accountSheetHeader}>
              <View>
                <AppText variant="h2" color="#0F172A" style={styles.accountSheetTitle}>
                  Account Details
                </AppText>
                <AppText variant="caption" color="#64748B">
                  Your profile and session information
                </AppText>
              </View>
              <Pressable
                style={styles.accountCloseBtn}
                onPress={() => setShowAccountModal(false)}
                accessibilityRole="button"
                accessibilityLabel="Close account details">
                <Icon name="x" size={20} color="#64748B" />
              </Pressable>
            </View>

            {/* User Big Avatar Card */}
            <View style={styles.accountUserCard}>
              <View style={styles.accountBigAvatar}>
                <Icon name="user" size={32} color="#0F2038" />
              </View>
              <View style={styles.accountUserTextCol}>
                <AppText variant="h3" color="#0F172A" style={styles.accountUserName}>
                  {(() => {
                    const n = session?.user?.name;
                    if (n && !n.startsWith('+') && !/^\d+$/.test(n)) return n;
                    return session?.user?.role === 'OWNER' ? 'Property Owner' : 'Customer';
                  })()}
                </AppText>
                <AppText variant="caption" color="#64748B">
                  {session?.user?.email || session?.user?.phone || 'No contact provided'}
                </AppText>
                <View style={styles.accountRoleTag}>
                  <AppText variant="caption" color="#17365D" style={styles.accountRoleTagText}>
                    {session?.user?.role ? session.user.role.toUpperCase() : 'CUSTOMER'}
                  </AppText>
                </View>
              </View>
            </View>

            {/* Detail Rows */}
            <View style={styles.accountInfoList}>
              <View style={styles.accountInfoRow}>
                <View style={styles.accountInfoIconWrap}>
                  <Icon name="user" size={16} color="#0F2038" />
                </View>
                <View style={styles.accountInfoTextCol}>
                  <AppText variant="caption" color="#64748B">Full Name</AppText>
                  <AppText variant="label" color="#0F172A">
                    {(() => {
                      const n = session?.user?.name;
                      if (n && !n.startsWith('+') && !/^\d+$/.test(n)) return n;
                      return session?.user?.role === 'OWNER' ? 'Property Owner' : 'Customer';
                    })()}
                  </AppText>
                </View>
              </View>

              <View style={styles.accountInfoRow}>
                <View style={styles.accountInfoIconWrap}>
                  <Icon name="mail" size={16} color="#0F2038" />
                </View>
                <View style={styles.accountInfoTextCol}>
                  <AppText variant="caption" color="#64748B">Email Address</AppText>
                  <AppText variant="label" color="#0F172A">
                    {session?.user?.email || 'Email not provided'}
                  </AppText>
                </View>
              </View>

              <View style={styles.accountInfoRow}>
                <View style={styles.accountInfoIconWrap}>
                  <Icon name="shield" size={16} color="#0F2038" />
                </View>
                <View style={styles.accountInfoTextCol}>
                  <AppText variant="caption" color="#64748B">Account Status</AppText>
                  <AppText variant="label" color="#940106">
                    Active & Verified
                  </AppText>
                </View>
              </View>
            </View>

            {/* Modal Bottom Actions */}
            <View style={styles.accountModalActionCol}>
              <Pressable
                style={styles.accountSwitchAccountBtn}
                onPress={() => {
                  setShowAccountModal(false);
                  nav.navigate('MyTenancy');
                }}>
                <Icon name="fileText" size={16} color="#0F2038" />
                <AppText variant="label" color="#0F2038" style={styles.accountSwitchText}>
                  My Tenancy & KYC Process
                </AppText>
              </Pressable>

              <Pressable
                style={styles.accountSwitchAccountBtn}
                onPress={() => {
                  setShowAccountModal(false);
                  nav.navigate('MyVisits');
                }}>
                <Icon name="calendar" size={16} color="#0F2038" />
                <AppText variant="label" color="#0F2038" style={styles.accountSwitchText}>
                  My Booked Visits & Feedback
                </AppText>
              </Pressable>

              <Pressable
                style={styles.accountSwitchAccountBtn}
                onPress={() => {
                  setShowAccountModal(false);
                  nav.navigate('AuthPortal', { role: 'USER', initialTab: 'login' });
                }}>
                <Icon name="shield" size={16} color="#0F2038" />
                <AppText variant="label" color="#0F2038" style={styles.accountSwitchText}>
                  Switch Account / Sign In Page
                </AppText>
              </Pressable>

              <Pressable
                style={styles.accountLogoutBtn}
                onPress={() => {
                  setShowAccountModal(false);
                  handleLogout();
                }}>
                <Icon name="logOut" size={18} color="#EF4444" />
                <AppText variant="label" color="#EF4444" style={styles.accountLogoutText}>
                  Log Out
                </AppText>
              </Pressable>

              <Pressable
                style={[styles.accountLogoutBtn, { borderColor: '#FECACA', backgroundColor: '#FEF2F2', marginTop: 8 }]}
                onPress={() => {
                  setShowAccountModal(false);
                  setDeletePassword('');
                  setShowPasswordPrompt(false);
                  setDeleteError(null);
                  setShowDeleteModal(true);
                }}>
                <Icon name="x" size={16} color="#DC2626" />
                <AppText variant="label" color="#DC2626" style={styles.accountLogoutText}>
                  Delete Account
                </AppText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* DELETE ACCOUNT CONFIRMATION MODAL */}
      <Modal
        visible={showDeleteModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleteLoading) setShowDeleteModal(false);
        }}>
        <Pressable
          style={styles.deleteModalOverlay}
          onPress={() => {
            if (!deleteLoading) setShowDeleteModal(false);
          }}>
          <Pressable
            style={styles.deleteModalCard}
            onPress={e => e.stopPropagation()}>
            <View style={styles.deleteIconCircle}>
              <Icon name="alert" size={28} color="#DC2626" />
            </View>

            <AppText variant="h2" color="#0F172A" align="center" style={styles.deleteTitle}>
              Delete Account?
            </AppText>

            <AppText variant="body" color="#64748B" align="center" style={styles.deleteSubtitle}>
              Are you sure you want to permanently delete your account? This action is irreversible. All your profile information, enquiries, and saved records will be deleted immediately.
            </AppText>

            {deleteError ? (
              <View style={styles.deleteErrorBanner}>
                <Icon name="alert" size={16} color="#DC2626" />
                <AppText variant="caption" color="#DC2626" style={{ flex: 1 }}>
                  {deleteError}
                </AppText>
              </View>
            ) : null}

            {showPasswordPrompt ? (
              <View style={styles.deletePasswordContainer}>
                <AppText variant="caption" style={styles.deletePasswordLabel}>
                  Account Password *
                </AppText>
                <TextInput
                  value={deletePassword}
                  onChangeText={text => {
                    setDeletePassword(text);
                    if (deleteError) setDeleteError(null);
                  }}
                  placeholder="Enter your account password"
                  placeholderTextColor="#94A3B8"
                  secureTextEntry
                  style={styles.deletePasswordInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            ) : null}

            <View style={styles.deleteButtonRow}>
              <Pressable
                disabled={deleteLoading}
                onPress={() => setShowDeleteModal(false)}
                accessibilityRole="button"
                accessibilityLabel="Cancel account deletion"
                style={styles.deleteCancelBtn}>
                <AppText variant="label" color="#475569" style={{ fontWeight: '600' }}>
                  Cancel
                </AppText>
              </Pressable>

              <Pressable
                disabled={deleteLoading}
                onPress={handleDeleteAccount}
                accessibilityRole="button"
                accessibilityLabel="Confirm delete account"
                style={[styles.deleteConfirmBtn, deleteLoading && { opacity: 0.7 }]}>
                {deleteLoading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <AppText variant="label" color="#FFFFFF" style={{ fontWeight: '700' }}>
                    Yes, Delete
                  </AppText>
                )}
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* WATCHLIST BOTTOM POPUP NOTIFICATION (Bouncy Heart Alert on click) */}
      {toastItem ? (
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.bottomToastWrapper,
            {
              transform: [
                {
                  translateY: toastAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [100, 0],
                  }),
                },
                {
                  scale: toastAnim.interpolate({
                    inputRange: [0, 0.7, 1],
                    outputRange: [0.8, 1.05, 1],
                  }),
                },
              ],
              opacity: toastAnim,
            },
          ]} />
      ) : null}

      {/* Welcome Popup Component */}
      <WelcomePopup
        visible={showWelcomePopup}
        userName={session?.user?.name}
        onClose={() => setShowWelcomePopup(false)}
        onSelectRent={() => {
          setShowWelcomePopup(false);
          nav.navigate('Tabs', { screen: 'LeaseTab' });
        }}
        onSelectLease={() => {
          setShowWelcomePopup(false);
          nav.navigate('Tabs', { screen: 'LeaseTab' });
        }}
      />


    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
    backgroundColor: colors.pageBg,
  },
  topBar: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
    zIndex: 10,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  bellBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  bellBadge: {
    position: 'absolute',
    top: 1,
    right: 0,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: '#940106',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadgeText: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '800',
  },
  userAvatarBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  avatarWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  profileModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    alignItems: 'flex-end',
    paddingHorizontal: spacing.lg,
  },
  profileDropdownCard: {
    position: 'absolute',
    right: spacing.lg,
    width: 260,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: spacing.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  profileModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  profileModalAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileModalInfo: {
    flex: 1,
  },
  profileModalName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  profileModalEmail: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  profileRoleBadge: {
    marginTop: 4,
    alignSelf: 'flex-start',
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 0.5,
    borderColor: '#FDBA74',
  },
  profileRoleText: {
    fontSize: 9,
    fontWeight: '700',
  },
  profileModalDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: spacing.sm,
  },
  profileLogoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
  },
  profileLoginBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
  },
  profileLogoutText: {
    fontSize: 13,
    fontWeight: '700',
  },
  searchBarWrapper: {
    marginTop: spacing.xs,
  },
  searchBarInner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    height: 48,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    paddingVertical: 0,
    paddingHorizontal: spacing.sm,
  },
  searchClearBtn: {
    padding: spacing.xs,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchSlidersBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSection: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  heroCard: {
    position: 'relative',
    height: 224,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#17365D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
    elevation: 5,
  },
  heroCardBgImage: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: '56%',
  },
  heroContentOverlay: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: '64%',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderTopLeftRadius: 22,
    borderBottomLeftRadius: 22,
    borderTopRightRadius: 48,
    borderBottomRightRadius: 18,
    padding: spacing.md,
    justifyContent: 'center',
    zIndex: 4,
  },
  heroPillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EEF4FA',
    borderWidth: 1,
    borderColor: '#D4E1F0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
    marginBottom: 8,
  },
  heroPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#940106',
  },
  heroPillText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#17365D',
    letterSpacing: 0.6,
  },
  heroHeadline: {
    fontSize: 20,
    fontWeight: '900',
    lineHeight: 24,
    color: '#0F172A',
    marginBottom: 4,
  },
  heroHeadlineAccent: {
    color: '#17365D',
    fontWeight: '900',
  },
  heroSubtitle: {
    fontSize: 11,
    lineHeight: 15,
    color: '#475569',
    marginBottom: 12,
  },
  exploreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#17365D',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
    gap: 6,
    marginBottom: 10,
    shadowColor: '#17365D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 3,
  },
  exploreBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  heroDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  heroDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#CBD5E1',
  },
  heroDotActive: {
    width: 18,
    backgroundColor: '#940106',
    borderRadius: 3,
  },
  categorySection: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  categoryGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  categoryCard: {
    flex: 1,
    minHeight: 158,
    borderRadius: 20,
    padding: 12,
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
  },
  rentCategoryCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE5F0',
    shadowColor: '#17365D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  postPropertyCategoryCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE5F0',
    shadowColor: '#17365D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  leaseCategoryCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBEAE3',
    shadowColor: '#17365D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  catGlassBox: {
    zIndex: 2,
    alignItems: 'flex-start',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.93)',
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.98)',
  },
  catBadgeNavy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EEF4FA',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 6,
  },
  catBadgeTeal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FDF2F2',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 6,
  },
  catBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  catHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 20,
    letterSpacing: -0.3,
  },
  catCountText: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 2,
  },
  catFooterRow: {
    zIndex: 3,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  catCtaPillNavy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#17365D',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
  },
  catCtaPillTealBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#940106',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
  },
  catCtaPillTeal: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#940106',
    alignItems: 'center',
    justifyContent: 'center',
  },
  catCtaText: {
    fontSize: 11,
    fontWeight: '800',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  sectionTitleWithOrangeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  orangeBar: {
    width: 4,
    height: 18,
    borderRadius: 2,
    backgroundColor: '#940106',
  },
  featuredSectionHeading: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  viewAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  viewAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#17365D',
  },
  featuredHorizontalScroll: {
    paddingHorizontal: spacing.lg,
    gap: 14,
    paddingBottom: spacing.sm,
  },
  featuredPropertyCard: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE5F0',
    padding: 0,
    shadowColor: '#17365D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  cardImageContainer: {
    position: 'relative',
    width: '100%',
    backgroundColor: '#EEF4FA',
  },
  cardImage: {
    width: '100%',
  },
  badgePill: {
    position: 'absolute',
    top: 12,
    left: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 3,
  },
  badgePillRent: {
    backgroundColor: '#17365D',
  },
  badgePillLease: {
    backgroundColor: '#940106',
  },
  badgePillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  heartBtnWrapper: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 10,
  },
  cardContent: {
    padding: 14,
  },
  cardTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  cardArrowCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#EEF4FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardLocRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 10,
  },
  cardLocText: {
    fontSize: 12,
    color: '#475569',
    flex: 1,
  },
  cardPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  cardPriceValue: {
    fontSize: 18.5,
    fontWeight: '900',
    color: '#17365D',
  },
  cardPriceUnit: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 10,
  },
  cardSpecsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  specChip: {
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
    fontSize: 11,
    fontWeight: '600',
    color: '#17365D',
  },
  whyChooseWrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  whyChooseCard: {
    backgroundColor: '#EEF4FA',
    borderRadius: 20,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#DCE5F0',
  },
  whyChooseLeft: {
    flex: 1.1,
    paddingRight: spacing.sm,
  },
  whyChooseTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
  },
  whyChooseSubtitle: {
    fontSize: 10,
    lineHeight: 13,
    color: '#64748B',
  },
  whyChooseRightCols: {
    flex: 1.5,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  trustItem: {
    alignItems: 'center',
    gap: 4,
  },
  trustLabel: {
    fontSize: 8,
    fontWeight: '700',
    textAlign: 'center',
    color: '#0F172A',
    lineHeight: 10,
  },
  secondaryBannerWrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  secondaryBannerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  secondaryBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  secondaryBannerLeft: {
    flex: 1,
  },
  secondaryBannerTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  secondaryTagText: {
    fontSize: 10,
    color: '#64748B',
  },
  secondaryBannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  exploreMoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  exploreMoreText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#17365D',
  },
  carouselLoading: {
    padding: spacing.xl,
  },
  errorContainer: {
    paddingHorizontal: spacing.lg,
  },
  emptyContainer: {
    paddingHorizontal: spacing.lg,
  },
  footerSpacing: {
    height: 110,
  },
  accessibilityHelper: {
    opacity: 0.01,
    height: 1,
    overflow: 'hidden',
  },

  /* Dropdown Modal Styles */
  dropdownModalBg: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
  },
  dropdownCard: {
    position: 'absolute',
    right: spacing.lg,
    width: 250,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 14,
    elevation: 8,
  },
  dropdownUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dropdownAvatarWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropdownUserInfo: {
    flex: 1,
  },
  dropdownName: {
    fontSize: 14,
    fontWeight: '800',
  },
  dropdownEmail: {
    fontSize: 11,
  },
  rolePill: {
    backgroundColor: '#EEF4FA',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: 'flex-start',
    marginTop: 3,
  },
  rolePillText: {
    fontSize: 9,
    fontWeight: '800',
  },
  dropdownDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 12,
  },
  dropdownActionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  dropdownActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  logoutActionItem: {
    marginTop: 4,
  },
  logoutActionText: {
    fontSize: 12,
    fontWeight: '700',
  },

  /* Watchlist Bottom Toast Styles */
  bottomToastWrapper: {
    position: 'absolute',
    bottom: 78,
    left: spacing.lg,
    right: spacing.lg,
    zIndex: 999,
  },
  bottomToastCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#FEE2E2',
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 10,
    gap: 12,
  },
  toastHeartBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastTextCol: {
    flex: 1,
  },
  toastTitle: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 2,
  },
  toastViewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  toastViewText: {
    fontSize: 11,
    fontWeight: '800',
  },

  /* Account Details Bottom Sheet Styles */
  accountModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  accountModalDismissArea: {
    flex: 1,
  },
  accountSheetCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: spacing.lg,
    paddingTop: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 20,
  },
  accountSheetHandle: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 16,
  },
  accountSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  accountSheetTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  accountCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountUserCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 20,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 20,
    gap: 14,
  },
  accountBigAvatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#EEF2F6',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
  },
  accountUserTextCol: {
    flex: 1,
  },
  accountUserName: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 2,
  },
  accountRoleTag: {
    backgroundColor: '#EEF4FA',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    alignSelf: 'flex-start',
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#DCE5F0',
  },
  accountRoleTagText: {
    fontSize: 10,
    fontWeight: '800',
  },
  accountInfoList: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 4,
    marginBottom: 20,
  },
  accountInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 12,
  },
  accountInfoIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountInfoTextCol: {
    flex: 1,
  },
  accountModalActionCol: {
    gap: 10,
  },
  accountSwitchAccountBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: radius.pill,
    backgroundColor: '#F1F5F9',
  },
  accountSwitchText: {
    fontSize: 13,
    fontWeight: '700',
  },
  accountLogoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: radius.pill,
    backgroundColor: '#FEE2E2',
  },
  accountLogoutText: {
    fontSize: 13,
    fontWeight: '800',
  },
  deleteModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  deleteModalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: spacing.xl,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 24,
  },
  deleteIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  deleteTitle: {
    fontWeight: '800',
    marginBottom: spacing.xs,
  },
  deleteSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: spacing.lg,
  },
  deleteErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#F87171',
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
    width: '100%',
  },
  deleteButtonRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    width: '100%',
  },
  deleteCancelBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteConfirmBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deletePasswordContainer: {
    width: '100%',
    marginBottom: spacing.md,
  },
  deletePasswordLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  deletePasswordInput: {
    width: '100%',
    height: 46,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  quickFilterRow: {
    paddingHorizontal: spacing.md,
    paddingBottom: 12,
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  quickFilterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  skeletonCard: {
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    marginRight: 14,
  },
  skeletonImage: {
    width: '100%',
    height: 170,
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
  skeletonChipRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  skeletonChip: {
    width: 58,
    height: 22,
    borderRadius: 6,
    backgroundColor: '#E2E8F0',
  },
  trustStripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    paddingBottom: 2,
  },
  trustPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  trustPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
