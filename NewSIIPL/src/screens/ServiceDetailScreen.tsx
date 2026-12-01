import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, DocumentView, Screen } from '../components';
import { SERVICES } from '../content/services';
import { spacing } from '../theme';
import type { RootScreenProps, RootStackParamList } from '../types/navigation';

export function ServiceDetailScreen({ route }: RootScreenProps<'ServiceDetail'>) {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const doc = SERVICES[route.params.slug];
  return (
    <Screen>
      <DocumentView doc={doc} />
      <View style={styles.cta}>
        <Button label="Get a Quote" onPress={() => nav.navigate('Contact')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ cta: { marginTop: spacing.xl } });
