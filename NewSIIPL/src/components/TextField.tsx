import React, { forwardRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { colors, MIN_TOUCH, radius, spacing, typography } from '../theme';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { CalendarDatePickerModal } from './CalendarDatePickerModal';
import { TimeClockPickerModal } from './TimeClockPickerModal';

export interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string;
  required?: boolean;
  pickerMode?: 'date' | 'time' | 'none';
  minDate?: string | Date;
  maxDate?: string | Date;
  pickerTitle?: string;
}

export const TextField = forwardRef<React.ComponentRef<typeof TextInput>, TextFieldProps>(function TextFieldBase(
  {
    label,
    error,
    required,
    style,
    multiline,
    onFocus,
    onBlur,
    pickerMode,
    minDate,
    maxDate,
    pickerTitle,
    value,
    onChangeText,
    placeholder,
    ...rest
  },
  ref,
) {
  const [isFocused, setIsFocused] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [clockOpen, setClockOpen] = useState(false);

  const isDateField =
    pickerMode === 'date' ||
    (pickerMode === undefined &&
      !multiline &&
      (/date|yyyy-mm-dd|available\s*(from|until)|posted\s*(date|from|at)|due\s*date/i.test(
        `${label} ${placeholder || ''}`,
      )));

  const isTimeField =
    pickerMode === 'time' ||
    (pickerMode === undefined &&
      !multiline &&
      !isDateField &&
      (/\btime\b/i.test(label) ||
        /10:00-11:00/i.test(placeholder || '') ||
        /\bhh:mm\b/i.test(placeholder || '')));

  const isRangeTime = Boolean(
    isTimeField &&
      (/range|slot|10:00-11:00/i.test(`${label} ${placeholder || ''}`)),
  );

  return (
    <View style={styles.wrap}>
      <AppText variant="label" color={colors.ink} style={styles.label}>
        {label}
        {required ? <AppText variant="label" color={colors.error}>{' *'}</AppText> : null}
      </AppText>

      {isDateField || isTimeField ? (
        <Pressable
          onPress={() => {
            if (isDateField) setCalendarOpen(true);
            else if (isTimeField) setClockOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Select ${label}`}
          style={styles.pickerPressable}>
          <View
            style={[
              styles.input,
              styles.inputWithIcon,
              error ? styles.inputError : null,
              style,
            ]}>
            <AppText
              variant="body"
              color={value ? colors.ink : colors.muted}
              numberOfLines={1}
              style={styles.pickerText}>
              {value ? String(value) : (placeholder || (isDateField ? 'YYYY-MM-DD' : 'Select Time'))}
            </AppText>
            <View style={styles.iconRight} pointerEvents="none">
              <Icon name={isDateField ? 'calendar' : 'clock'} size={18} color="#730000" />
            </View>
          </View>
        </Pressable>
      ) : (
        <TextInput
          ref={ref}
          {...rest}
          value={value}
          placeholder={placeholder}
          multiline={multiline}
          onFocus={e => {
            setIsFocused(true);
            onFocus?.(e);
          }}
          onBlur={e => {
            setIsFocused(false);
            onBlur?.(e);
          }}
          onChangeText={onChangeText}
          accessibilityLabel={required ? `${label}, required` : label}
          placeholderTextColor={colors.muted}
          style={[
            styles.input,
            multiline && styles.multiline,
            isFocused ? styles.inputFocused : null,
            error ? styles.inputError : null,
            style,
          ]}
        />
      )}

      {error ? (
        <AppText variant="caption" color={colors.error} style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}

      {/* Calendar Picker Modal */}
      {isDateField ? (
        <CalendarDatePickerModal
          visible={calendarOpen}
          onClose={() => setCalendarOpen(false)}
          onSelectDate={dateStr => {
            onChangeText?.(dateStr);
          }}
          initialDate={typeof value === 'string' ? value : undefined}
          minDate={minDate}
          maxDate={maxDate}
          title={pickerTitle || label}
        />
      ) : null}

      {/* Time Clock Picker Modal */}
      {isTimeField ? (
        <TimeClockPickerModal
          visible={clockOpen}
          onClose={() => setClockOpen(false)}
          onSelectTime={timeStr => {
            onChangeText?.(timeStr);
          }}
          initialTime={typeof value === 'string' ? value : undefined}
          title={pickerTitle || label}
          isRange={isRangeTime}
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { marginBottom: spacing.lg },
  label: { marginBottom: spacing.xs, fontWeight: '600' },
  pickerPressable: {
    width: '100%',
  },
  pickerText: {
    fontSize: 14,
    lineHeight: 20,
  },
  input: {
    ...typography.body,
    minHeight: MIN_TOUCH,
    color: colors.ink,
    backgroundColor: colors.white,
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  inputWithIcon: {
    paddingRight: 44,
    justifyContent: 'center',
  },
  iconRight: {
    position: 'absolute',
    right: 14,
    top: '50%',
    transform: [{ translateY: -9 }],
  },
  inputFocused: {
    borderColor: colors.primary,
    backgroundColor: '#FFFFFF',
  },
  multiline: { minHeight: 110, textAlignVertical: 'top' },
  inputError: { borderColor: colors.error },
  error: { marginTop: spacing.xs },
});
