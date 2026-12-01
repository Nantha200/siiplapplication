import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AppText, Button, Screen } from '../components';
import { COMING_SOON_TEXT, COMING_SOON_TITLES } from '../content/comingSoon';
import { colors, spacing } from '../theme';
import type { RootScreenProps, RootStackParamList } from '../types/navigation';

export function ComingSoonScreen({ route }: RootScreenProps<'ServiceComingSoon'>) {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const slug = route.params?.slug ?? 'interiors-and-flippings';
  const title = COMING_SOON_TITLES[`/services/${slug}`] ?? '';
  return (
    <Screen>
      <View style={styles.center}>
        <AppText variant="h1" color={colors.primary} align="center">
          {title}
        </AppText>
        <AppText color={colors.body} align="center" style={styles.text}>
          {COMING_SOON_TEXT}
        </AppText>
        <Button label="Back to Home" onPress={() => nav.navigate('Tabs')} fullWidth={false} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', paddingVertical: spacing.xxxl },
  text: { marginVertical: spacing.lg },
});
