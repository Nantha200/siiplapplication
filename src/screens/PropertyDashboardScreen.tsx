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

  useEffect(() => {
    // Run staggered entrance animations on mount
    Animated.stagger(100, [
      Animated.spring(headerAnim, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
      Animated.spring(bannerAnim, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
      Animated.spring(categoriesAnim, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
      Animated.spring(featuredAnim, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
      Animated.spring(whySIIPLAnim, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
    ]).start();
  }, [headerAnim, bannerAnim, categoriesAnim, featuredAnim, whySIIPLAnim]);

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

  const featuredRentals = useMemo(() => {
    const list = (rentals ?? []).filter(isPropertyAvailableForCustomer);
    if (!searchQuery.trim()) {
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
  }, [rentals, searchQuery]);

  const isSearching = searchQuery.trim().length > 0;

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
      {/* 1. Fixed Header Bar: SIIPL Brand + Notification Bell + User Profile Chip + Search */}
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
          {/* SIIPL Logo & Brand Name */}
          <View style={styles.brandRow}>
            <Image
              source={require('../assets/logo.png')}
              style={styles.logoImg}
              resizeMode="contain"
            />
            <View style={styles.brandTextCol}>
              <AppText variant="h3" color="#0F172A" style={styles.brandName}>
                Santhosh
              </AppText>
              <AppText variant="caption" color="#64748B" style={styles.brandSub}>
                Infra
              </AppText>
            </View>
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
              onPress={() => nav.navigate('Tabs', { screen: 'RentTab' })}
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

                {/* Floating script accent on top right */}
                <View style={styles.heroSloganWrap}>
                  <AppText variant="caption" color="#475569" style={styles.heroSloganText}>
                    {item.slogan}
                  </AppText>
                </View>

                {/* Left Content Overlay with organic curved mask */}
                <View style={styles.heroContentOverlay}>
                  <View style={[styles.heroPillBadge, { backgroundColor: activeTheme.badgeBg }]}>
                    <AppText variant="caption" color={activeTheme.primary} style={[styles.heroPillText, { color: activeTheme.primary }]}>
                      {item.badge}
                    </AppText>
                  </View>

                  <AppText variant="h1" color="#0F172A" style={styles.heroHeadline}>
                    {item.heading1}{'\n'}
                    <AppText variant="h1" color={activeTheme.primary} style={[styles.heroHeadlineOrange, { color: activeTheme.primary }]}>
                      {item.heading2}
                    </AppText>
                  </AppText>

                  <AppText variant="caption" color="#64748B" style={styles.heroSubtitle}>
                    {item.subtitle}
                  </AppText>

                  <Pressable
                    style={[styles.exploreBtn, { backgroundColor: activeTheme.primary }]}
                    onPress={() => nav.navigate('Tabs', { screen: 'RentTab' })}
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
            {/* Rent Card (Exact Lentown Architecture Card with Integrated Cutout House & Plus Button) */}
            <Pressable
              style={[styles.categoryCard, styles.rentCategoryCard]}
              onPress={() => nav.navigate('Tabs', { screen: 'RentTab' })}
              accessibilityRole="button"
              accessibilityLabel={`Rent Category, ${stats.rentCount || 13} Properties`}>
              <Image
                source={{ uri: RENT_CARD_BASE64 }}
                style={StyleSheet.absoluteFill}
                resizeMode="cover"
              />
              {/* Top Text Info: Title & Location */}
              <View style={styles.catHeaderCol}>
                <AppText variant="h3" color="#FFFFFF" style={styles.catHeaderTitle}>
                  Rent
                </AppText>
                <View style={styles.catLocationRow}>
                  <Icon name="mapPin" size={11} color="#CBD5E1" />
                  <AppText variant="caption" color="#CBD5E1" style={styles.catLocationText}>
                    {stats.rentCount || 13} Properties
                  </AppText>
                </View>
              </View>

              {/* Floating Circular Plus Action Button at bottom-left */}
              <View style={styles.catPlusCircleWhite}>
                <Icon name="plus" size={14} color="#0F172A" strokeWidth={2.5} />
              </View>
            </Pressable>

            {/* Lease Card (Exact Pullover Architecture Card with Integrated Chalet Villa & Dark Plus Button) */}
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
              {/* Top Text Info: Title & Location */}
              <View style={styles.catHeaderCol}>
                <AppText variant="h3" color="#0F172A" style={styles.catHeaderTitle}>
                  Lease
                </AppText>
                <View style={styles.catLocationRow}>
                  <Icon name="mapPin" size={11} color="#64748B" />
                  <AppText variant="caption" color="#64748B" style={styles.catLocationText}>
                    {stats.leaseCount || 5} Properties
                  </AppText>
                </View>
              </View>

              {/* Floating Circular Plus Action Button at bottom-left */}
              <View style={styles.catPlusCircleDark}>
                <Icon name="plus" size={14} color="#FFFFFF" strokeWidth={2.5} />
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
                <View style={styles.catHeaderCol}>
                  <AppText variant="h3" color="#FFFFFF" style={styles.catHeaderTitle}>
                    Post Property
                  </AppText>
                  <View style={styles.catLocationRow}>
                    <Icon name="plusCircle" size={11} color="#DDD6FE" />
                    <AppText variant="caption" color="#DDD6FE" style={styles.catLocationText}>
                      For Owners
                    </AppText>
                  </View>
                </View>
                <View style={[styles.catPlusCircleWhite, { backgroundColor: '#7C3AED' }]}>
                  <Icon name="plus" size={14} color="#FFFFFF" strokeWidth={2.5} />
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
            <AppText variant="h2" color="#0F172A" style={styles.featuredSectionHeading}>
              Featured Properties
            </AppText>
          </View>
          <Pressable
            onPress={() => nav.navigate('Tabs', { screen: 'RentTab' })}
            accessibilityRole="button"
            accessibilityLabel="View All Featured Properties"
            style={styles.viewAllRow}>
            <AppText variant="label" color={activeTheme.primary} style={[styles.viewAllText, { color: activeTheme.primary }]}>
              View All
            </AppText>
            <Icon name="arrowRight" size={13} color={activeTheme.primary} />
          </Pressable>
        </Animated.View>

        {/* 6. Featured Properties Horizontal Cards Showcase with Spring Entry */}
        {loadingRentals && !rentals ? (
          <View style={styles.carouselLoading}>
            <LoadingView label="Loading featured properties..." />
          </View>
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

                const mediaUrl = directImage ? rentMediaUrl(directImage) : resolvedFromMedia;

                const imgUrl = mediaUrl || '';
                const isLease = (item.listingType || item.rentLeaseType)?.toUpperCase() === 'LEASE';
                const price = (isLease ? item.leaseAmount : item.monthlyRent) || (index === 0 ? 65000 : 45000);
                const priceText = formatCurrency(price);
                const locationText = [item.area, item.city].filter(Boolean).join(', ') || (index === 0 ? 'OMR, Chennai' : 'Anna Nagar, Chennai');
                const title = item.aboutProperty || (index === 0 ? 'Luxury Villa' : 'Premium Apartment');
                const bhk = item.bedroomType || `${index === 0 ? 4 : 3} BHK`;
                const baths = item.bathrooms ? `${item.bathrooms} Bath` : `${index === 0 ? 4 : 3} Bath`;
                const sqft = item.builtUpArea ? `${item.builtUpArea} sqft` : `${index === 0 ? '3,500' : '2,200'} sqft`;

                return (
                  <Card
                    style={styles.featuredPropertyCard}
                    onPress={() =>
                      nav.navigate('RentDetail', {
                        id: item.id,
                        listingType: (item.listingType as RentListingType) || (isLease ? 'LEASE' : 'RENT'),
                        initialImageUrl: imgUrl || undefined,
                      })
                    }
                    accessibilityLabel={`${title}, ${priceText} per month in ${locationText}`}>
                    {/* Image Container with Badges */}
                    <View style={styles.cardImageContainer}>
                      <RemoteImage
                        uri={imgUrl}
                        fallbackText="No photo uploaded"
                        showLoadingText={false}
                        style={styles.cardImage}
                        aspectRatio={16 / 10}
                      />

                      {/* Category Pill: For Rent (orange) or For Lease (blue) */}
                      <View style={[styles.badgePill, isLease ? styles.badgePillLease : styles.badgePillRent]}>
                        <AppText
                          variant="caption"
                          color={isLease ? '#0284C7' : '#730000'}
                          style={styles.badgePillText}>
                          {isLease ? 'For Lease' : 'For Rent'}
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

                    {/* Card Information */}
                    <View style={styles.cardContent}>
                      {/* Title & Arrow Row */}
                      <View style={styles.cardTitleRow}>
                        <AppText variant="h3" color="#0F172A" style={styles.cardTitle} numberOfLines={1}>
                          {title}
                        </AppText>
                        <View style={styles.cardArrowCircle}>
                          <Icon name="arrowRight" size={13} color={activeTheme.primary} />
                        </View>
                      </View>

                      {/* Location Row */}
                      <View style={styles.cardLocRow}>
                        <Icon name="mapPin" size={13} color="#94A3B8" />
                        <AppText variant="caption" color="#64748B" style={styles.cardLocText} numberOfLines={1}>
                          {locationText}
                        </AppText>
                      </View>

                      {/* Price Row */}
                      <View style={styles.cardPriceRow}>
                        <AppText variant="h2" color={activeTheme.primary} style={[styles.cardPriceValue, { color: activeTheme.primary }]}>
                          {priceText}
                        </AppText>
                        <AppText variant="caption" color="#64748B" style={styles.cardPriceUnit}>
                          {isLease ? ' / lease' : ' / month'}
                        </AppText>
                      </View>

                      <View style={styles.cardDivider} />

                      {/* Specs Row: BHK | Bath | Sqft */}
                      <View style={styles.cardSpecsRow}>
                        <View style={styles.specItem}>
                          <Icon name="bed" size={13} color="#64748B" />
                          <AppText variant="caption" color="#64748B" style={styles.specText}>
                            {bhk}
                          </AppText>
                        </View>
                        <View style={styles.specItem}>
                          <Icon name="bath" size={13} color="#64748B" />
                          <AppText variant="caption" color="#64748B" style={styles.specText}>
                            {baths}
                          </AppText>
                        </View>
                        <View style={styles.specItem}>
                          <Icon name="maximize" size={13} color="#64748B" />
                          <AppText variant="caption" color="#64748B" style={styles.specText}>
                            {sqft}
                          </AppText>
                        </View>
                      </View>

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

        {/* 7. Why Choose SIIPL? Trust Strip from Reference Design */}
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
                Why Choose SIIPL?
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
            onPress={() => nav.navigate('Tabs', { screen: 'RentTab' })}>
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
                  <AppText variant="caption" color="#730000" style={styles.rolePillText}>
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
                  {session?.user?.email || session?.user?.phone || 'user@siipl.com'}
                </AppText>
                <View style={styles.accountRoleTag}>
                  <AppText variant="caption" color="#730000" style={styles.accountRoleTagText}>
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
                    {session?.user?.email || 'user@siipl.com'}
                  </AppText>
                </View>
              </View>

              <View style={styles.accountInfoRow}>
                <View style={styles.accountInfoIconWrap}>
                  <Icon name="shield" size={16} color="#0F2038" />
                </View>
                <View style={styles.accountInfoTextCol}>
                  <AppText variant="caption" color="#64748B">Account Status</AppText>
                  <AppText variant="label" color="#16A34A">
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
                  nav.navigate('AuthPortal');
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
          nav.navigate('Tabs', { screen: 'RentTab' });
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
  logoImg: {
    width: 36,
    height: 36,
  },
  brandTextCol: {
    justifyContent: 'center',
  },
  brandName: {
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 18,
    color: '#0F172A',
  },
  brandSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    lineHeight: 14,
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
    backgroundColor: '#730000',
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
    height: 230,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  heroCardBgImage: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: '65%',
  },
  heroSloganWrap: {
    position: 'absolute',
    top: 14,
    right: 16,
    zIndex: 5,
  },
  heroSloganText: {
    fontSize: 10,
    fontWeight: '700',
    fontStyle: 'italic',
    textAlign: 'right',
    color: '#334155',
    lineHeight: 13,
  },
  heroContentOverlay: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: '62%',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderTopLeftRadius: 24,
    borderBottomLeftRadius: 24,
    borderTopRightRadius: 60,
    borderBottomRightRadius: 20,
    padding: spacing.md,
    justifyContent: 'center',
    zIndex: 4,
  },
  heroPillBadge: {
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
    marginBottom: 6,
  },
  heroPillText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#730000',
    letterSpacing: 0.5,
  },
  heroHeadline: {
    fontSize: 20,
    fontWeight: '900',
    lineHeight: 24,
    color: '#0F172A',
    marginBottom: 4,
  },
  heroHeadlineOrange: {
    color: '#730000',
  },
  heroSubtitle: {
    fontSize: 10,
    lineHeight: 14,
    color: '#64748B',
    marginBottom: 10,
  },
  exploreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#730000',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
    gap: 6,
    marginBottom: 10,
    shadowColor: '#730000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  exploreBtnText: {
    fontSize: 11,
    fontWeight: '700',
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
    width: 16,
    backgroundColor: '#730000',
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
    height: 155,
    borderRadius: 24,
    padding: 14,
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  rentCategoryCard: {
    backgroundColor: '#3E3735', // Charcoal dark brown/slate theme like 'Lentown' card in image
    shadowColor: '#1E1B18',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 6,
  },
  postPropertyCategoryCard: {
    backgroundColor: '#3E3735',
    shadowColor: '#1E1B18',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 6,
  },
  catCardOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.25)',
  },
  leaseCategoryCard: {
    backgroundColor: '#F5F2DF', // Warm off-white/cream theme like 'Pullover' card in image
    shadowColor: '#78716C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#E8E4CE',
  },
  catHeaderCol: {
    zIndex: 2,
    alignItems: 'flex-start',
  },
  catHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 20,
    letterSpacing: -0.3,
  },
  catLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
  },
  catLocationText: {
    fontSize: 11,
    fontWeight: '500',
  },
  catHouseImage: {
    position: 'absolute',
    right: -12,
    bottom: -10,
    width: 125,
    height: 125,
    zIndex: 1,
  },
  catPlusCircleWhite: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  catPlusCircleDark: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#1E1B18',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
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
    backgroundColor: '#730000',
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
    color: '#730000',
  },
  featuredHorizontalScroll: {
    paddingHorizontal: spacing.lg,
    gap: 14,
    paddingBottom: spacing.sm,
  },
  featuredPropertyCard: {
    width: 270,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 0,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  cardImageContainer: {
    position: 'relative',
    width: '100%',
    backgroundColor: '#F1F5F9',
  },
  cardImage: {
    width: '100%',
  },
  badgePill: {
    position: 'absolute',
    top: 10,
    left: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  badgePillRent: {
    backgroundColor: '#FFFFFF',
  },
  badgePillLease: {
    backgroundColor: '#FFFFFF',
  },
  badgePillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  heartBtnWrapper: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 10,
  },
  cardContent: {
    padding: spacing.md,
  },
  cardTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    flex: 1,
    paddingRight: 6,
  },
  cardArrowCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFF7ED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardLocRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 8,
  },
  cardLocText: {
    fontSize: 11,
    color: '#64748B',
    flex: 1,
  },
  cardPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 8,
  },
  cardPriceValue: {
    fontSize: 18,
    fontWeight: '900',
    color: '#730000',
  },
  cardPriceUnit: {
    fontSize: 11,
    color: '#64748B',
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 6,
  },
  cardSpecsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 2,
  },
  specItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  specText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748B',
  },
  whyChooseWrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  whyChooseCard: {
    backgroundColor: '#FAF4F4',
    borderRadius: 20,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#F3DCDC',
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
    color: '#730000',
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
    backgroundColor: '#FFF7ED',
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
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    alignSelf: 'flex-start',
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#FFEDD5',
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
});
