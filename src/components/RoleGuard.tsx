import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { sessionStore } from '../api/auth';
import { colors } from '../theme';
import type { RootStackParamList } from '../types/navigation';
import {
  canAccessAdminScreen,
  getRoleLandingRoute,
  isScreenReadOnly,
  normalizeUserRole,
} from '../utils/pmsAccess';
import { AppText } from './AppText';
import { Screen } from './Screen';
import { SectionHeader } from './SectionHeader';

type RootNav = NativeStackNavigationProp<RootStackParamList>;

export function useRoleGuard(screenName: keyof RootStackParamList | string) {
  const navigation = useNavigation<RootNav>();
  const user = sessionStore.getUser();
  const role = normalizeUserRole(user);
  const allowed = canAccessAdminScreen(role, screenName);
  const readOnly = isScreenReadOnly(role, screenName);

  useEffect(() => {
    if (!allowed) {
      const landing = getRoleLandingRoute(role);
      navigation.reset({
        index: 0,
        routes: [{ name: landing.name }],
      });
    }
  }, [allowed, navigation, role]);

  return { role, allowed, readOnly };
}

export function RoleGuard({
  screenName,
  children,
}: {
  screenName: keyof RootStackParamList | string;
  children: React.ReactNode;
}) {
  const { allowed } = useRoleGuard(screenName);

  if (!allowed) {
    return (
      <Screen>
        <SectionHeader
          title="Access restricted"
          subtitle="You do not have permission to open this screen. Redirecting…"
        />
        <View style={{ paddingVertical: 24, alignItems: 'center', gap: 12 }}>
          <ActivityIndicator size="small" color={colors.primary} />
          <AppText variant="caption" color={colors.muted}>
            Returning to your workspace…
          </AppText>
        </View>
      </Screen>
    );
  }

  return <>{children}</>;
}
