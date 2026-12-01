import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewInstance,
} from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from './Icon';
import { colors } from '../theme';
import { watchlistStore } from '../api/watchlist';
import { watchlistFly, type Point } from '../utils/watchlistFly';

// ---- Icons mapping for each tab route ----
const ROUTE_ICONS: Record<string, IconName> = {
  // Customer tabs
  DashboardTab: 'pentagonHome',
  RentTab: 'propertyRent',
  WatchlistTab: 'heart',
  PostTab: 'plusCircle',
  OnboardingTab: 'layers',
  LeaseTab: 'fileText',
  SupportTab: 'headphones',

  // PMS Admin tabs
  AdminHomeTab: 'pentagonHome',
  AdminRentTab: 'propertyRent',
  AdminLeaseTab: 'fileText',
  AdminTenantsTab: 'layers',
  AdminVisitsTab: 'calendar',
  AdminMoreTab: 'menu',

  // PMS Staff tabs
  StaffHomeTab: 'pentagonHome',
  StaffFollowupsTab: 'clock',
  StaffVisitsTab: 'calendar',
  StaffPropertiesTab: 'building',
  StaffProfileTab: 'user',
};

// ---- Tab labels underneath the icons ----
const ROUTE_LABELS: Record<string, string> = {
  // Customer tabs
  DashboardTab: 'Dashboard',
  RentTab: 'Rent',
  WatchlistTab: 'Watchlist',
  PostTab: 'Property List',
  OnboardingTab: 'Onboarding',
  LeaseTab: 'Lease',
  SupportTab: 'Support',

  // PMS Admin tabs
  AdminHomeTab: 'Dashboard',
  AdminRentTab: 'Rent',
  AdminLeaseTab: 'Lease',
  AdminTenantsTab: 'Tenants',
  AdminVisitsTab: 'Pro Visit',
  AdminMoreTab: 'More',

  // PMS Staff tabs
  StaffHomeTab: 'Dashboard',
  StaffFollowupsTab: 'Follow-ups',
  StaffVisitsTab: 'Visits',
  StaffPropertiesTab: 'Properties',
  StaffProfileTab: 'Profile',
};

// ---- Curved bump geometry ----
const BAR_COLOR = '#FFFFFF';
const BAR_BORDER = '#E2E8F0';
const BORDER_W = 1;
const BUMP_W = 68;
const BUMP_RISE = 22;
const BUMP_OVERLAP = 4;
const BUMP_H = BUMP_RISE + BUMP_OVERLAP;

const BUMP_FILL_PATH = `M0 ${BUMP_RISE} C 12 ${BUMP_RISE}, 14 0, ${BUMP_W / 2} 0 C ${BUMP_W - 14} 0, ${BUMP_W - 12} ${BUMP_RISE}, ${BUMP_W} ${BUMP_RISE} L ${BUMP_W} ${BUMP_H} L 0 ${BUMP_H} Z`;
const BUMP_EDGE_PATH = `M0 ${BUMP_RISE} C 12 ${BUMP_RISE}, 14 0, ${BUMP_W / 2} 0 C ${BUMP_W - 14} 0, ${BUMP_W - 12} ${BUMP_RISE}, ${BUMP_W} ${BUMP_RISE}`;

interface TabItemProps {
  isFocused: boolean;
  iconName: IconName;
  isWatchlist: boolean;
  badge?: string | number;
  popAnim: Animated.Value;
  badgeAnim: Animated.Value;
  landRing?: Animated.Value;
  onMeasure?: (p: Point) => void;
  onCenter: (centerX: number) => void;
  label: string;
  testID?: string;
  onPress: () => void;
  onLongPress: () => void;
}

function TabItem({
  isFocused,
  iconName,
  isWatchlist,
  badge,
  popAnim,
  badgeAnim,
  landRing,
  onMeasure,
  onCenter,
  label,
  testID,
  onPress,
  onLongPress,
}: TabItemProps) {
  const progress = useRef(new Animated.Value(isFocused ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(progress, {
      toValue: isFocused ? 1 : 0,
      friction: 6,
      tension: 110,
      useNativeDriver: true,
    }).start();
  }, [isFocused, progress]);

  const circleStyle = {
    transform: [
      { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) },
      { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] }) },
    ],
  };

  const wrapRef = useRef<ViewInstance>(null);
  const reportPos = () => {
    if (!onMeasure) return;
    wrapRef.current?.measureInWindow((x: number, y: number, w: number, h: number) => {
      if (w > 0) onMeasure({ x: x + w / 2, y: y + h / 2 });
    });
  };

  return (
    <View
      ref={wrapRef}
      onLayout={e => {
        const { x, width } = e.nativeEvent.layout;
        onCenter(x + width / 2);
        reportPos();
      }}
      style={styles.itemWrap}>
      {landRing ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.landRing,
            {
              opacity: landRing.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.7, 0] }),
              transform: [
                { scale: landRing.interpolate({ inputRange: [0, 1], outputRange: [0.8, 2.3] }) },
              ],
            },
          ]}
        />
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={isFocused ? { selected: true } : {}}
        accessibilityLabel={label}
        testID={testID}
        onPress={onPress}
        onLongPress={onLongPress}
        hitSlop={{ top: 14, bottom: 12, left: 6, right: 6 }}
        style={styles.pressable}>
        <Animated.View
          style={[
            styles.circle,
            circleStyle,
            isFocused && styles.circleFocused,
            isWatchlist && { transform: [...circleStyle.transform, { scale: popAnim }] },
          ]}>
          <Icon
            name={iconName}
            size={19}
            color={isFocused ? '#FFFFFF' : '#64748B'}
            fill={isWatchlist && isFocused ? '#FFFFFF' : 'none'}
            strokeWidth={isFocused ? 2.4 : 1.9}
          />
          {isWatchlist ? (
            <Animated.View
              style={[
                styles.watchlistRedDot,
                { transform: [{ scale: badgeAnim }], opacity: badgeAnim },
              ]}
            />
          ) : null}
          {badge !== undefined && badge !== null && badge !== '' && badge !== 0 ? (
            <View style={styles.tabBadge}>
              <Text style={styles.tabBadgeText}>
                {typeof badge === 'number' && badge > 99 ? '99+' : String(badge)}
              </Text>
            </View>
          ) : null}
        </Animated.View>

        {/* Clean, professional label underneath */}
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.72}
          maxFontSizeMultiplier={1.1}
          style={[
            styles.labelText,
            isFocused ? styles.labelFocused : styles.labelInactive,
          ]}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

export function CustomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const bottomMargin = Math.max(insets.bottom, Platform.select({ ios: 10, default: 8 }) as number);

  const watchlistPopAnim = useRef(new Animated.Value(1)).current;
  const watchlistBadgeScale = useRef(new Animated.Value(0)).current;
  const landRing = useRef(new Animated.Value(0)).current;

  // Curved bump animation
  const centersRef = useRef<number[]>([]);
  const bumpX = useRef(new Animated.Value(0)).current;
  const [bumpReady, setBumpReady] = useState(false);
  const firstPlaced = useRef(false);

  const dockWidth = Math.min(windowWidth - 10, 460);

  const moveBump = (index: number, animate: boolean) => {
    const cx = centersRef.current[index];
    if (cx === undefined) return;
    const maxBumpX = Math.max(0, dockWidth - BUMP_W - 2 * BORDER_W);
    const rawToValue = cx - BUMP_W / 2 - BORDER_W;
    const toValue = Math.max(0, Math.min(maxBumpX, rawToValue));

    if (!animate || !firstPlaced.current) {
      bumpX.setValue(toValue);
      firstPlaced.current = true;
      setBumpReady(true);
    } else {
      Animated.spring(bumpX, {
        toValue,
        friction: 8,
        tension: 90,
        useNativeDriver: true,
      }).start();
    }
  };

  useEffect(() => {
    moveBump(state.index, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.index]);

  useEffect(() => {
    let animComposite: Animated.CompositeAnimation | null = null;

    const play = () => {
      if (animComposite) {
        animComposite.stop();
        animComposite = null;
      }
      landRing.stopAnimation();
      watchlistBadgeScale.stopAnimation();
      watchlistPopAnim.stopAnimation();

      landRing.setValue(0);
      watchlistPopAnim.setValue(1);

      Animated.timing(landRing, { toValue: 1, duration: 500, useNativeDriver: true }).start();

      animComposite = Animated.sequence([
        Animated.parallel([
          Animated.spring(watchlistBadgeScale, { toValue: 1, friction: 5, tension: 160, useNativeDriver: true }),
          Animated.sequence([
            Animated.timing(watchlistPopAnim, { toValue: 1.15, duration: 110, useNativeDriver: true }),
            Animated.spring(watchlistPopAnim, { toValue: 1, friction: 4, tension: 140, useNativeDriver: true }),
          ]),
        ]),
        Animated.delay(1200),
        Animated.timing(watchlistBadgeScale, { toValue: 0, duration: 200, useNativeDriver: true }),
      ]);
      animComposite.start(({ finished }) => {
        if (finished) {
          watchlistPopAnim.setValue(1);
        }
      });
    };

    const offToast = watchlistStore.subscribeToast(data => {
      if (data.action === 'added' && !watchlistFly.isLayerMounted()) play();
    });
    const offLand = watchlistFly.onLand(play);
    return () => {
      if (animComposite) animComposite.stop();
      watchlistPopAnim.setValue(1);
      offToast();
      offLand();
    };
  }, [landRing, watchlistBadgeScale, watchlistPopAnim]);

  const fadeHeight = 28;
  const backdropHeight = bottomMargin + fadeHeight;
  const solidStartOffset = `${Math.round((fadeHeight / backdropHeight) * 100)}%`;

  return (
    <View pointerEvents="box-none" style={styles.dockOuterContainer}>
      <View pointerEvents="none" style={[styles.bottomBackdrop, { height: backdropHeight }]}>
        <Svg width="100%" height={backdropHeight} pointerEvents="none">
          <Defs>
            <LinearGradient id="tabBarBottomFade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={colors.pageBg} stopOpacity="0" />
              <Stop offset={solidStartOffset} stopColor={colors.pageBg} stopOpacity="1" />
              <Stop offset="100%" stopColor={colors.pageBg} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height={backdropHeight} fill="url(#tabBarBottomFade)" />
        </Svg>
      </View>

      <View pointerEvents="box-none" style={[styles.dockWrapper, { width: dockWidth, marginBottom: bottomMargin }]}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.bump,
            { opacity: bumpReady ? 1 : 0, transform: [{ translateX: bumpX }] },
          ]}>
          <Svg pointerEvents="none" width={BUMP_W} height={BUMP_H} viewBox={`0 0 ${BUMP_W} ${BUMP_H}`}>
            <Path d={BUMP_FILL_PATH} fill={BAR_COLOR} />
            <Path d={BUMP_EDGE_PATH} fill="none" stroke={BAR_BORDER} strokeWidth={BORDER_W} />
          </Svg>
        </Animated.View>

        <View style={styles.dockBar}>
          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const isFocused = state.index === index;

            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!isFocused && !event.defaultPrevented) {
                navigation.navigate(route.name);
              }
            };

            const onLongPress = () => {
              navigation.emit({ type: 'tabLongPress', target: route.key });
            };

            const labelText = options.title || ROUTE_LABELS[route.name] || route.name;
            const iconName = ROUTE_ICONS[route.name] ?? 'home';

            return (
              <TabItem
                key={route.key}
                isFocused={isFocused}
                iconName={iconName}
                isWatchlist={route.name === 'WatchlistTab'}
                badge={options.tabBarBadge}
                popAnim={watchlistPopAnim}
                badgeAnim={watchlistBadgeScale}
                landRing={route.name === 'WatchlistTab' ? landRing : undefined}
                onMeasure={route.name === 'WatchlistTab' ? watchlistFly.setTarget : undefined}
                onCenter={cx => {
                  centersRef.current[index] = cx;
                  if (index === state.index) moveBump(index, false);
                }}
                label={labelText}
                testID={options.tabBarAccessibilityLabel}
                onPress={onPress}
                onLongPress={onLongPress}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dockOuterContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    backgroundColor: 'transparent',
    zIndex: 99,
  },
  bottomBackdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  dockBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: BAR_COLOR,
    borderRadius: 30,
    paddingTop: 8,
    paddingBottom: 7,
    paddingHorizontal: 2,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 8,
    borderWidth: BORDER_W,
    borderColor: BAR_BORDER,
  },
  dockWrapper: {
    position: 'relative',
    paddingTop: BUMP_RISE + BORDER_W,
  },
  bump: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: BUMP_W,
    height: BUMP_H,
  },
  itemWrap: {
    flex: 1,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  landRing: {
    position: 'absolute',
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: '#EF4444',
  },
  pressable: {
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  circle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  circleFocused: {
    backgroundColor: '#730000',
    shadowColor: '#730000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  watchlistRedDot: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#EF4444',
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  labelText: {
    fontSize: 9,
    marginTop: 2,
    paddingHorizontal: 1,
    textAlign: 'center',
    letterSpacing: -0.4,
  },
  labelFocused: {
    color: '#730000',
    fontWeight: '800',
  },
  labelInactive: {
    color: '#64748B',
    fontWeight: '600',
  },
  tabBadge: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#DC2626',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    zIndex: 10,
  },
  tabBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    lineHeight: 11,
    textAlign: 'center',
  },
});