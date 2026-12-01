import React, { useCallback, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { colors, radius, spacing } from '../theme';
import { AppText } from './AppText';
import { Icon } from './Icon';

interface CalendarDatePickerModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectDate: (dateString: string) => void;
  initialDate?: string;
  minDate?: string | Date;
  maxDate?: string | Date;
  title?: string;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseYyyyMmDd(str?: string): { year: number; month: number; day: number } | null {
  if (!str) return null;
  const match = str.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return null;
  return { year, month, day };
}

function formatYyyyMmDd(year: number, month: number, day: number): string {
  const m = String(month + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function CalendarDatePickerModal({
  visible,
  onClose,
  onSelectDate,
  initialDate,
  minDate,
  maxDate,
  title = 'Select Date',
}: CalendarDatePickerModalProps) {
  const today = useMemo(() => new Date(), []);
  const parsedInitial = useMemo(() => parseYyyyMmDd(initialDate), [initialDate]);

  const [viewYear, setViewYear] = useState<number>(() => parsedInitial?.year ?? today.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => parsedInitial?.month ?? today.getMonth());
  const [selectedDate, setSelectedDate] = useState<{ year: number; month: number; day: number } | null>(
    () => parsedInitial ?? { year: today.getFullYear(), month: today.getMonth(), day: today.getDate() },
  );
  const [yearPickerOpen, setYearPickerOpen] = useState(false);

  // Sync state when initialDate changes or modal opens
  React.useEffect(() => {
    if (visible) {
      const parsed = parseYyyyMmDd(initialDate);
      if (parsed) {
        setViewYear(parsed.year);
        setViewMonth(parsed.month);
        setSelectedDate(parsed);
      } else {
        setViewYear(today.getFullYear());
        setViewMonth(today.getMonth());
        setSelectedDate({ year: today.getFullYear(), month: today.getMonth(), day: today.getDate() });
      }
      setYearPickerOpen(false);
    }
  }, [visible, initialDate, today]);

  const minParsed = useMemo(() => {
    if (!minDate) return null;
    if (minDate instanceof Date) {
      return { year: minDate.getFullYear(), month: minDate.getMonth(), day: minDate.getDate() };
    }
    return parseYyyyMmDd(minDate);
  }, [minDate]);

  const maxParsed = useMemo(() => {
    if (!maxDate) return null;
    if (maxDate instanceof Date) {
      return { year: maxDate.getFullYear(), month: maxDate.getMonth(), day: maxDate.getDate() };
    }
    return parseYyyyMmDd(maxDate);
  }, [maxDate]);

  const isDayDisabled = useCallback((y: number, m: number, d: number): boolean => {
    const cur = new Date(y, m, d).getTime();
    if (minParsed) {
      const minMs = new Date(minParsed.year, minParsed.month, minParsed.day).getTime();
      if (cur < minMs) return true;
    }
    if (maxParsed) {
      const maxMs = new Date(maxParsed.year, maxParsed.month, maxParsed.day).getTime();
      if (cur > maxMs) return true;
    }
    return false;
  }, [minParsed, maxParsed]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(y => y - 1);
    } else {
      setViewMonth(m => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(y => y + 1);
    } else {
      setViewMonth(m => m + 1);
    }
  };

  // Build grid of days
  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay(); // 0 = Sun
    const totalDaysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{
      day: number;
      month: number;
      year: number;
      isCurrentMonth: boolean;
      isDisabled: boolean;
      isSelected: boolean;
      isToday: boolean;
    }> = [];

    // Prev month trailing days
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      const m = viewMonth === 0 ? 11 : viewMonth - 1;
      const y = viewMonth === 0 ? viewYear - 1 : viewYear;
      cells.push({
        day: d,
        month: m,
        year: y,
        isCurrentMonth: false,
        isDisabled: true,
        isSelected: false,
        isToday: false,
      });
    }

    // Current month days
    for (let d = 1; d <= totalDaysInMonth; d++) {
      const isSelected = Boolean(
        selectedDate &&
        selectedDate.year === viewYear &&
        selectedDate.month === viewMonth &&
        selectedDate.day === d,
      );
      const isToday =
        today.getFullYear() === viewYear &&
        today.getMonth() === viewMonth &&
        today.getDate() === d;
      const disabled = isDayDisabled(viewYear, viewMonth, d);

      cells.push({
        day: d,
        month: viewMonth,
        year: viewYear,
        isCurrentMonth: true,
        isDisabled: disabled,
        isSelected,
        isToday,
      });
    }

    // Next month leading days to complete grid (multiples of 7)
    const remaining = (7 - (cells.length % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
      const m = viewMonth === 11 ? 0 : viewMonth + 1;
      const y = viewMonth === 11 ? viewYear + 1 : viewYear;
      cells.push({
        day: d,
        month: m,
        year: y,
        isCurrentMonth: false,
        isDisabled: true,
        isSelected: false,
        isToday: false,
      });
    }

    return cells;
  }, [viewYear, viewMonth, selectedDate, today, isDayDisabled]);

  const yearRange = useMemo(() => {
    const start = today.getFullYear() - 10;
    const end = today.getFullYear() + 10;
    const years: number[] = [];
    for (let y = start; y <= end; y++) years.push(y);
    return years;
  }, [today]);

  const handleSelectDay = (cell: typeof calendarCells[0]) => {
    if (cell.isDisabled || !cell.isCurrentMonth) return;
    setSelectedDate({ year: cell.year, month: cell.month, day: cell.day });
  };

  const handleConfirm = () => {
    if (!selectedDate) return;
    const str = formatYyyyMmDd(selectedDate.year, selectedDate.month, selectedDate.day);
    onSelectDate(str);
    onClose();
  };

  const handleSelectToday = () => {
    const nowY = today.getFullYear();
    const nowM = today.getMonth();
    const nowD = today.getDate();
    if (isDayDisabled(nowY, nowM, nowD)) return;
    setViewYear(nowY);
    setViewMonth(nowM);
    setSelectedDate({ year: nowY, month: nowM, day: nowD });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Dismiss calendar"
        />

        <View style={styles.card}>
          {/* Header Bar */}
          <View style={styles.headerBar}>
            <View style={styles.headerTitleRow}>
              <Icon name="calendar" size={18} color="#730000" />
              <AppText variant="label" style={styles.headerTitle}>
                {title}
              </AppText>
            </View>
            <Pressable
              style={styles.closeBtn}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close calendar">
              <Icon name="x" size={16} color="#64748B" />
            </Pressable>
          </View>

          {/* Month / Year Navigator */}
          <View style={styles.navigatorRow}>
            <Pressable
              style={styles.navArrowBtn}
              onPress={handlePrevMonth}
              accessibilityRole="button"
              accessibilityLabel="Previous month">
              <Icon name="chevronLeft" size={18} color="#0F172A" />
            </Pressable>

            <Pressable
              style={styles.monthYearSelector}
              onPress={() => setYearPickerOpen(v => !v)}
              accessibilityRole="button"
              accessibilityLabel="Toggle year picker">
              <AppText variant="label" style={styles.monthYearText}>
                {MONTH_NAMES[viewMonth]} {viewYear}
              </AppText>
              <Icon name={yearPickerOpen ? 'chevronRight' : 'chevronDown'} size={14} color="#730000" />
            </Pressable>

            <Pressable
              style={styles.navArrowBtn}
              onPress={handleNextMonth}
              accessibilityRole="button"
              accessibilityLabel="Next month">
              <Icon name="chevronRight" size={18} color="#0F172A" />
            </Pressable>
          </View>

          {/* Year Picker Overlay (If toggled) */}
          {yearPickerOpen ? (
            <View style={styles.yearPickerBox}>
              <AppText variant="caption" color="#64748B" style={styles.yearPickerHint}>
                Select Year:
              </AppText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.yearList}>
                {yearRange.map(y => {
                  const active = y === viewYear;
                  return (
                    <Pressable
                      key={y}
                      style={[styles.yearChip, active && styles.yearChipActive]}
                      onPress={() => {
                        setViewYear(y);
                        setYearPickerOpen(false);
                      }}>
                      <AppText variant="caption" style={[styles.yearChipText, active && styles.yearChipTextActive]}>
                        {y}
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {/* Weekday Labels Header */}
          <View style={styles.weekdayRow}>
            {WEEKDAY_NAMES.map((w, idx) => (
              <View key={w} style={styles.weekdayCell}>
                <AppText
                  variant="caption"
                  style={[styles.weekdayText, (idx === 0 || idx === 6) && styles.weekendText]}>
                  {w}
                </AppText>
              </View>
            ))}
          </View>

          {/* Calendar Grid */}
          <View style={styles.grid}>
            {calendarCells.map((cell, idx) => {
              return (
                <Pressable
                  key={idx}
                  disabled={cell.isDisabled || !cell.isCurrentMonth}
                  onPress={() => handleSelectDay(cell)}
                  style={[
                    styles.dayCell,
                    cell.isSelected && styles.dayCellSelected,
                    cell.isToday && !cell.isSelected && styles.dayCellToday,
                  ]}>
                  <AppText
                    variant="caption"
                    style={[
                      styles.dayText,
                      !cell.isCurrentMonth && styles.dayTextMuted,
                      cell.isDisabled && styles.dayTextDisabled,
                      cell.isToday && !cell.isSelected && styles.dayTextToday,
                      cell.isSelected && styles.dayTextSelected,
                    ]}>
                    {cell.day}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          {/* Selected Date Summary Badge */}
          {selectedDate ? (
            <View style={styles.selectionPreview}>
              <Icon name="check" size={13} color="#166534" />
              <AppText variant="caption" style={styles.selectionPreviewText}>
                Selected: {formatYyyyMmDd(selectedDate.year, selectedDate.month, selectedDate.day)}
              </AppText>
            </View>
          ) : null}

          {/* Bottom Action Buttons */}
          <View style={styles.footerRow}>
            <Pressable
              style={styles.todayBtn}
              onPress={handleSelectToday}
              accessibilityRole="button"
              accessibilityLabel="Select today">
              <AppText variant="caption" style={styles.todayBtnText}>
                Today
              </AppText>
            </Pressable>

            <View style={styles.footerRightActions}>
              <Pressable
                style={styles.cancelBtn}
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Cancel">
                <AppText variant="caption" style={styles.cancelBtnText}>
                  Cancel
                </AppText>
              </Pressable>

              <Pressable
                style={styles.confirmBtn}
                onPress={handleConfirm}
                accessibilityRole="button"
                accessibilityLabel="Confirm date">
                <AppText variant="label" style={styles.confirmBtnText}>
                  Set Date
                </AppText>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: radius.lg,
    padding: spacing.md,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navigatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  navArrowBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  monthYearSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: '#FFF5F5',
  },
  monthYearText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#730000',
  },
  yearPickerBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 8,
    marginBottom: spacing.xs,
  },
  yearPickerHint: {
    fontSize: 11,
    marginBottom: 4,
  },
  yearList: {
    flexDirection: 'row',
    gap: 6,
  },
  yearChip: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  yearChipActive: {
    backgroundColor: '#730000',
    borderColor: '#730000',
  },
  yearChipText: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '600',
  },
  yearChipTextActive: {
    color: '#FFFFFF',
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: spacing.xs,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  weekdayCell: {
    width: 40,
    alignItems: 'center',
  },
  weekdayText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  weekendText: {
    color: '#DC2626',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    marginTop: spacing.xs,
  },
  dayCell: {
    width: 40,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19,
    marginVertical: 2,
  },
  dayCellSelected: {
    backgroundColor: '#730000',
  },
  dayCellToday: {
    borderWidth: 1.5,
    borderColor: '#730000',
    backgroundColor: '#FFF5F5',
  },
  dayText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  dayTextMuted: {
    color: '#CBD5E1',
  },
  dayTextDisabled: {
    color: '#E2E8F0',
  },
  dayTextToday: {
    color: '#730000',
    fontWeight: '700',
  },
  dayTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  selectionPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0FDF4',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginTop: spacing.xs,
    alignSelf: 'center',
  },
  selectionPreviewText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#166534',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  todayBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.sm,
    backgroundColor: '#F1F5F9',
  },
  todayBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  footerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cancelBtn: {
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  cancelBtnText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  confirmBtn: {
    backgroundColor: '#730000',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: radius.md,
  },
  confirmBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
