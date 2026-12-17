import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewInstance,
} from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from './Icon';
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
  AdminPropertiesTab: 'building',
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

// ---- Clean, concise mobile labels that fit cleanly on 360dp+ screens ----
const ROUTE_LABELS: Record<string, string> = {
  // Customer tabs
  DashboardTab: 'Home',
  RentTab: 'Rent',
  WatchlistTab: 'Saved',
  PostTab: 'Post',
  OnboardingTab: 'Tenancy',
  LeaseTab: 'Explore',
  SupportTab: 'Support',

  // PMS Admin tabs
  AdminHomeTab: 'Home',
  AdminRentTab: 'Rent',
  AdminPropertiesTab: 'Props',
  AdminTenantsTab: 'Tenants',
  AdminVisitsTab: 'Visits',
  AdminMoreTab: 'More',

  // PMS Staff tabs
  StaffHomeTab: 'Home',
  StaffFollowupsTab: 'Follow',
  StaffVisitsTab: 'Visits',
  StaffPropertiesTab: 'Props',
  StaffProfileTab: 'Profile',
};

const BRAND_NAVY = '#17365D';
const BRAND_TEAL = '#940106';
const BRAND_SOFT = '#EEF4FA';
const INACTIVE_SLATE = '#64748B';

interface TabItemProps {
  isFocused: boolean;
  iconName: IconName;
  isWatchlist: boolean;
  badge?: string | number;
  popAnim: Animated.Value;
  badgeAnim: Animated.Value;
  landRing?: Animated.Value;
  onMeasure?: (p: Point) => void;
  label: string;
  accessibilityLabel?: string;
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
  label,
  accessibilityLabel,
  onPress,
  onLongPress,
}: TabItemProps) {
  const focusAnim = useRef(new Animated.Value(isFocused ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(focusAnim, {
      toValue: isFocused ? 1 : 0,
      friction: 7,
      tension: 120,
      useNativeDriver: true,
    }).start();
  }, [isFocused, focusAnim]);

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
      onLayout={reportPos}
      style={styles.itemWrap}>
      {landRing ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.landRing,
            {
              opacity: landRing.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.7, 0] }),
              transform: [
                { scale: landRing.interpolate({ inputRange: [0, 1], outputRange: [0.8, 2.2] }) },
              ],
            },
          ]}
        />
      ) : null}

      <Pressable
        accessibilityRole="tab"
        accessibilityState={isFocused ? { selected: true } : {}}
        accessibilityLabel={accessibilityLabel || label}
        testID={accessibilityLabel}
        onPress={onPress}
        onLongPress={onLongPress}
        hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
        style={({ pressed }) => [styles.pressable, pressed && styles.pressablePressed]}>
        {/* Top Active Indicator Pill (Teal + Navy) */}
        <Animated.View
          style={[
            styles.activeTopIndicator,
            {
              opacity: focusAnim,
              transform: [
                { scaleX: focusAnim.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) },
              ],
            },
          ]}
        />

        {/* Icon Pill */}
        <Animated.View
          style={[
            styles.iconPill,
            isFocused && styles.iconPillFocused,
            isWatchlist && { transform: [{ scale: popAnim }] },
          ]}>
          <Icon
            name={iconName}
            size={20}
            color={isFocused ? '#FFFFFF' : INACTIVE_SLATE}
            fill={isWatchlist && isFocused ? '#FFFFFF' : 'none'}
            strokeWidth={isFocused ? 2.3 : 1.8}
          />
          {isWatchlist ? (
            <Animated.View
              style={[
                styles.watchlistDot,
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

        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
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
  const bottomPad = Math.max(insets.bottom, Platform.select({ ios: 12, default: 8 }) as number);

  const watchlistPopAnim = useRef(new Animated.Value(1)).current;
  const watchlistBadgeScale = useRef(new Animated.Value(0)).current;
  const landRing = useRef(new Animated.Value(0)).current;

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

  return (
    <View style={[styles.barContainer, { paddingBottom: bottomPad }]}>
      <View style={styles.barInner}>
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

          const labelText = ROUTE_LABELS[route.name] || options.title || route.name;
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
              label={labelText}
              accessibilityLabel={options.tabBarAccessibilityLabel}
              onPress={onPress}
              onLongPress={onLongPress}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  barContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderTopColor: '#DCE5F0',
    paddingTop: 6,
    paddingHorizontal: 8,
    shadowColor: BRAND_NAVY,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 12,
  },
  barInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  itemWrap: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  landRing: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: BRAND_TEAL,
  },
  pressable: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    paddingVertical: 2,
  },
  pressablePressed: {
    opacity: 0.78,
  },
  activeTopIndicator: {
    width: 24,
    height: 3,
    borderRadius: 2,
    backgroundColor: BRAND_TEAL,
    marginBottom: 4,
  },
  iconPill: {
    width: 48,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  iconPillFocused: {
    backgroundColor: BRAND_NAVY,
    shadowColor: BRAND_NAVY,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 4,
    elevation: 3,
  },
  watchlistDot: {
    position: 'absolute',
    top: 3,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: BRAND_TEAL,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  labelText: {
    fontSize: 10.5,
    marginTop: 2,
    textAlign: 'center',
  },
  labelFocused: {
    color: BRAND_NAVY,
    fontWeight: '800',
  },
  labelInactive: {
    color: INACTIVE_SLATE,
    fontWeight: '600',
  },
  tabBadge: {
    position: 'absolute',
    top: -2,
    right: 2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: BRAND_TEAL,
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