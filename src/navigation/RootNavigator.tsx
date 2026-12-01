import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { DefaultTheme, NavigationContainer, Theme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { colors } from '../theme';
import type { RootScreenName, RootStackParamList } from '../types/navigation';
import { restorePersistedSession, sessionStore } from '../api/auth';
import { headerOptions } from './options';
import { SCREENS } from './routes';
import { TabNavigator } from './TabNavigator';
import { PmsTabNavigator } from './PmsTabNavigator';

const Stack = createNativeStackNavigator<RootStackParamList>();

const theme: Theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.pageBg,
    card: colors.white,
    text: colors.ink,
    border: colors.border,
    notification: colors.primary,
  },
};

export function RootNavigator() {
  const [session, setSession] = React.useState(sessionStore.getSession());
  const [isRestored, setIsRestored] = React.useState(false);

  React.useEffect(() => {
    let mounted = true;
    restorePersistedSession().finally(() => {
      if (mounted) {
        setSession(sessionStore.getSession());
        setIsRestored(true);
      }
    });
    const unsubscribe = sessionStore.subscribe(nextSession => {
      if (mounted) setSession(nextSession);
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  if (!isRestored) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.pageBg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const names = Object.keys(SCREENS) as RootScreenName[];
  const initialRoute = session?.user.role === 'ADMIN'
    ? 'PmsAdminTabs'
    : session?.user.role === 'STAFF'
      ? 'PmsStaffTabs'
      : session
        ? 'Tabs'
        : 'Onboarding';

  return (
    <NavigationContainer theme={theme}>
      <Stack.Navigator
        initialRouteName={initialRoute}
        screenOptions={{ ...headerOptions, headerBackTitle: 'Back' }}>
        <Stack.Screen name="Tabs" component={TabNavigator} options={{ headerShown: false }} />
        <Stack.Screen name="PmsAdminTabs" component={PmsTabNavigator} options={{ headerShown: false }} />
        <Stack.Screen name="PmsStaffTabs" component={PmsTabNavigator} options={{ headerShown: false }} />
        {names.map(name => (
          <Stack.Screen
            key={name}
            name={name}
            component={SCREENS[name].component}
            options={({ route }) => ({
              headerShown: name !== 'Onboarding',
              title: SCREENS[name].headerTitle?.(route.params) ?? SCREENS[name].title,
            })}
          />
        ))}
      </Stack.Navigator>
    </NavigationContainer>
  );
}