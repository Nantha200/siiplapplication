import React from 'react';
import { StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { CustomTabBar, Icon, IconName, InfoNestBrand } from '../components';
import { LeaseListingsScreen } from '../screens/LeaseListingsScreen';
import { MyTenancyScreen } from '../screens/MyTenancyScreen';
import { PropertyDashboardScreen } from '../screens/PropertyDashboardScreen';
import { PropertyPostHubScreen } from '../screens/PropertyPostHubScreen';
import { PropertySupportScreen } from '../screens/PropertySupportScreen';
import { WatchlistScreen } from '../screens/WatchlistScreen';
import type { TabParamList } from '../types/navigation';
import { headerOptions } from './options';

const Tab = createBottomTabNavigator<TabParamList>();

/** Module-level header title component with InfoNest branding. */
function HomeHeaderTitle() {
  return (
    <View style={styles.headerTitleRow}>
      <InfoNestBrand size={30} />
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
  return (
    <Tab.Navigator
      tabBar={renderCustomTabBar}
      detachInactiveScreens={false}
      screenOptions={{
        ...headerOptions,
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: '#17365D',
        tabBarInactiveTintColor: '#64748B',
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
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainerActive: {
    transform: [{ scale: 1.05 }],
  },
});
