import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControlProps,
  ScrollView,
  ScrollViewInstance,
  StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, responsivePadding, spacing } from '../theme';

interface Props {
  children: React.ReactNode;
  /** Set false for screens that render their own list (FlatList). */
  scroll?: boolean;
  /** Wrap in KeyboardAvoidingView (forms). */
  keyboardAware?: boolean;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  padded?: boolean;
  /** Lets a screen scroll programmatically (e.g. jump to a form). */
  scrollRef?: React.Ref<ScrollViewInstance>;
  contentContainerStyle?: StyleProp<ViewStyle>;
}

/**
 * Standard screen body. The navigator draws the header (and handles the top
 * safe area); this adds scrolling, keyboard handling and the bottom inset.
 */
export function Screen({
  children,
  scroll = true,
  keyboardAware = false,
  refreshControl,
  padded = true,
  scrollRef,
  contentContainerStyle,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const horizontalPad = responsivePadding(width);
  const bottom = insets.bottom + spacing.xl;

  const body = scroll ? (
    <ScrollView
      ref={scrollRef}
      style={styles.flex}
      contentContainerStyle={[
        padded && { padding: horizontalPad },
        { paddingBottom: bottom },
        contentContainerStyle,
      ]}
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled={true}
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      refreshControl={refreshControl}>
      {children}
    </ScrollView>
  ) : (
    <View
      style={[
        styles.flex,
        padded && { padding: horizontalPad },
        { paddingBottom: insets.bottom },
        contentContainerStyle,
      ]}>
      {children}
    </View>
  );

  if (!keyboardAware) return <View style={styles.root}>{body}</View>;
  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}>
      {body}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.pageBg },
  flex: { flex: 1 },
});
