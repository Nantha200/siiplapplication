import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, DocumentView, Screen } from '../components';
import { WORKFLOW } from '../content/workflow';
import { spacing } from '../theme';
import type { RootScreenProps, RootStackParamList } from '../types/navigation';

export function WorkflowScreen({ route }: RootScreenProps<'Workflow'>) {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const step = route.params.step;
  return (
    <Screen keyboardAware>
      <DocumentView doc={WORKFLOW[step]} />
      {step === 'consultation' ? (
        <View style={styles.cta}>
          <Button label="Book Consultation" onPress={() => nav.navigate('Contact')} />
        </View>
      ) : null}
      {step === 'delivery' ? (
        <View style={styles.cta}>
          <Button label="Contact Us" onPress={() => nav.navigate('Contact')} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ cta: { marginTop: spacing.xl } });
