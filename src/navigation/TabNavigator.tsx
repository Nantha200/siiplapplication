import React from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, CustomTabBar, Icon, IconName } from '../components';
import { LeaseListingsScreen } from '../screens/LeaseListingsScreen';
import { MyTenancyScreen } from '../screens/MyTenancyScreen';
import { PropertyDashboardScreen } from '../screens/PropertyDashboardScreen';
import { PropertyPostHubScreen } from '../screens/PropertyPostHubScreen';
import { PropertySupportScreen } from '../screens/PropertySupportScreen';
import { RentListingsScreen } from '../screens/RentListingsScreen';
import { WatchlistScreen } from '../screens/WatchlistScreen';
import { colors } from '../theme';
import type { TabParamList } from '../types/navigation';
import { headerOptions } from './options';

const Tab = createBottomTabNavigator<TabParamList>();

/** Module-level header title component with modern SIIPL branding. */
function HomeHeaderTitle() {
  return (
    <View style={styles.headerTitleRow}>
      <Image
        source={require('../assets/logo.png')}
        style={styles.logo}
        resizeMode="contain"
      />
      <View style={styles.brandCol}>
        <AppText variant="label" color={colors.ink} style={styles.brandTitle}>
          Santhosh Infinity Infra
        </AppText>
      </View>
    </View>
  );
}

/** Module-level icon factory so tab icons are not re-created on every render. */
const tabIcon =
  (name: IconName) =>
  ({ color, focused }: { color: string; focused: boolean }) => (
    <View style={[styles.iconContainer, focused && styles.iconContainerActive]}>
      <Icon name={name} color={color} size={20} strokeWidth={focused ? 2.4 : 1.9} />
    </View>
  );

const renderCustomTabBar = (props: any) => <CustomTabBar {...props} />;

export function TabNavigator() {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.select({ ios: 4, default: 8 }));

  return (
    <Tab.Navigator
      tabBar={renderCustomTabBar}
      detachInactiveScreens={false}
      screenOptions={{
        ...headerOptions,
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.white,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: Platform.select({
            ios: 58 + bottomInset,
            default: 62 + bottomInset,
          }),
          paddingBottom: bottomInset,
          paddingTop: 6,
          elevation: 8,
          shadowColor: '#000000',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.05,
          shadowRadius: 8,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '700',
          marginTop: 2,
          paddingBottom: 2,
        },
        tabBarItemStyle: {
          paddingVertical: 2,
          paddingHorizontal: 0,
        },
      }}>
      {/* 1. Dashboard */}
      <Tab.Screen
        name="DashboardTab"
        component={PropertyDashboardScreen}
        options={{
          headerShown: false,
          title: 'Dashboard',
          headerTitle: HomeHeaderTitle,
          tabBarAccessibilityLabel: 'Dashboard',
          tabBarIcon: tabIcon('home'),
        }}
      />

      {/* 2. Rent */}
      <Tab.Screen
        name="RentTab"
        component={RentListingsScreen}
        options={{
          title: 'Rent',
          tabBarAccessibilityLabel: 'Rent',
          tabBarIcon: tabIcon('propertyRent'),
        }}
      />

      {/* 3. Lease */}
      <Tab.Screen
        name="LeaseTab"
        component={LeaseListingsScreen}
        options={{
          title: 'Lease',
          tabBarAccessibilityLabel: 'Lease',
          tabBarIcon: tabIcon('fileText'),
        }}
      />

      {/* 4. Watchlist */}
      <Tab.Screen
        name="WatchlistTab"
        component={WatchlistScreen}
        options={{
          title: 'Watchlist',
          tabBarAccessibilityLabel: 'Watchlist',
          tabBarIcon: tabIcon('heart'),
        }}
      />

      {/* 5. Property List - Available for Customers & Owners */}
      <Tab.Screen
        name="PostTab"
        component={PropertyPostHubScreen}
        options={{
          title: 'Property List',
          tabBarAccessibilityLabel: 'Property List',
          tabBarIcon: tabIcon('plusCircle'),
        }}
      />

      {/* 6. Onboarding Process */}
      <Tab.Screen
        name="OnboardingTab"
        component={MyTenancyScreen}
        options={{
          title: 'Onboarding',
          tabBarAccessibilityLabel: 'Onboarding',
          tabBarIcon: tabIcon('layers'),
        }}
      />

      {/* 7. Support */}
      <Tab.Screen
        name="SupportTab"
        component={PropertySupportScreen}
        options={{
          title: 'Support',
          tabBarAccessibilityLabel: 'Support',
          tabBarIcon: tabIcon('headphones'),
        }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logo: {
    width: 30,
    height: 30,
    marginRight: 10,
    borderRadius: 6,
  },
  brandCol: {
    justifyContent: 'center',
  },
  brandTitle: {
    fontWeight: '800',
    fontSize: 14,
    lineHeight: 18,
  },
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainerActive: {
    transform: [{ scale: 1.05 }],
  },
});
