import React, { useMemo, useState } from 'react';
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

interface TimeClockPickerModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectTime: (timeString: string) => void;
  initialTime?: string;
  title?: string;
  isRange?: boolean;
}

const VISIT_SLOT_PRESETS = [
  { label: '09:00 - 10:00 AM', range24: '09:00-10:00', value12: '09:00 AM' },
  { label: '10:00 - 11:00 AM', range24: '10:00-11:00', value12: '10:00 AM' },
  { label: '11:00 - 12:00 PM', range24: '11:00-12:00', value12: '11:00 AM' },
  { label: '12:00 - 01:00 PM', range24: '12:00-13:00', value12: '12:00 PM' },
  { label: '02:00 - 03:00 PM', range24: '14:00-15:00', value12: '02:00 PM' },
  { label: '03:00 - 04:00 PM', range24: '15:00-16:00', value12: '03:00 PM' },
  { label: '04:00 - 05:00 PM', range24: '16:00-17:00', value12: '04:00 PM' },
  { label: '05:00 - 06:00 PM', range24: '17:00-18:00', value12: '05:00 PM' },
  { label: '06:00 - 07:00 PM', range24: '18:00-19:00', value12: '06:00 PM' },
];

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = ['00', '15', '30', '45'];

function parseInitialTime(str?: string): { hour: number; minute: number; ampm: 'AM' | 'PM'; rawRange?: string } {
  if (!str) return { hour: 10, minute: 0, ampm: 'AM' };
  const trimmed = str.trim();

  // Range pattern like 10:00-11:00
  const rangeMatch = trimmed.match(/^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/);
  if (rangeMatch) {
    let h = parseInt(rangeMatch[1], 10);
    const m = parseInt(rangeMatch[2], 10);
    const ampm: 'AM' | 'PM' = h >= 12 ? 'PM' : 'AM';
    if (h > 12) h -= 12;
    if (h === 0) h = 12;
    return { hour: h, minute: m, ampm, rawRange: trimmed };
  }

  // 12h format like 10:30 AM
  const match12 = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (match12) {
    let h = parseInt(match12[1], 10);
    const m = parseInt(match12[2], 10);
    const ampm: 'AM' | 'PM' = (match12[3] || '').toUpperCase() === 'PM' || (h >= 12 && !match12[3]) ? 'PM' : 'AM';
    if (h > 12) h -= 12;
    if (h === 0) h = 12;
    return { hour: h, minute: m, ampm };
  }

  return { hour: 10, minute: 0, ampm: 'AM' };
}

export function TimeClockPickerModal({
  visible,
  onClose,
  onSelectTime,
  initialTime,
  title = 'Select Time',
  isRange = false,
}: TimeClockPickerModalProps) {
  const parsed = useMemo(() => parseInitialTime(initialTime), [initialTime]);
  const [selectedHour, setSelectedHour] = useState<number>(parsed.hour);
  const [selectedMinute, setSelectedMinute] = useState<number>(parsed.minute);
  const [selectedAmpm, setSelectedAmpm] = useState<'AM' | 'PM'>(parsed.ampm);
  const [activeTab, setActiveTab] = useState<'CLOCK' | 'PRESETS'>(isRange ? 'PRESETS' : 'CLOCK');
  const [clockMode, setClockMode] = useState<'HOURS' | 'MINUTES'>('HOURS');

  React.useEffect(() => {
    if (visible) {
      const p = parseInitialTime(initialTime);
      setSelectedHour(p.hour);
      setSelectedMinute(p.minute);
      setSelectedAmpm(p.ampm);
      setActiveTab(isRange || (initialTime && initialTime.includes('-')) ? 'PRESETS' : 'CLOCK');
      setClockMode('HOURS');
    }
  }, [visible, initialTime, isRange]);

  const formattedTime12 = useMemo(() => {
    const h = String(selectedHour).padStart(2, '0');
    const m = String(selectedMinute).padStart(2, '0');
    return `${h}:${m} ${selectedAmpm}`;
  }, [selectedHour, selectedMinute, selectedAmpm]);

  const formattedTimeRange24 = useMemo(() => {
    let start24 = selectedHour;
    if (selectedAmpm === 'PM' && start24 < 12) start24 += 12;
    if (selectedAmpm === 'AM' && start24 === 12) start24 = 0;
    const end24 = (start24 + 1) % 24;

    const sH = String(start24).padStart(2, '0');
    const sM = String(selectedMinute).padStart(2, '0');
    const eH = String(end24).padStart(2, '0');
    const eM = String(selectedMinute).padStart(2, '0');
    return `${sH}:${sM}-${eH}:${eM}`;
  }, [selectedHour, selectedMinute, selectedAmpm]);

  const handleConfirm = () => {
    if (isRange) {
      onSelectTime(formattedTimeRange24);
    } else {
      onSelectTime(formattedTime12);
    }
    onClose();
  };

  const handleSelectPreset = (preset: typeof VISIT_SLOT_PRESETS[0]) => {
    if (isRange) {
      onSelectTime(preset.range24);
    } else {
      onSelectTime(preset.label);
    }
    onClose();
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
          accessibilityLabel="Dismiss time picker"
        />

        <View style={styles.card}>
          {/* Header */}
          <View style={styles.headerBar}>
            <View style={styles.headerTitleRow}>
              <Icon name="clock" size={18} color="#730000" />
              <AppText variant="label" style={styles.headerTitle}>
                {title}
              </AppText>
            </View>
            <Pressable
              style={styles.closeBtn}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close time picker">
              <Icon name="x" size={16} color="#64748B" />
            </Pressable>
          </View>

          {/* Mode Switcher Tabs */}
          <View style={styles.tabRow}>
            <Pressable
              style={[styles.tabBtn, activeTab === 'CLOCK' && styles.tabBtnActive]}
              onPress={() => setActiveTab('CLOCK')}>
              <AppText
                variant="caption"
                style={[styles.tabBtnText, activeTab === 'CLOCK' && styles.tabBtnTextActive]}>
                Clock View
              </AppText>
            </Pressable>
            <Pressable
              style={[styles.tabBtn, activeTab === 'PRESETS' && styles.tabBtnActive]}
              onPress={() => setActiveTab('PRESETS')}>
              <AppText
                variant="caption"
                style={[styles.tabBtnText, activeTab === 'PRESETS' && styles.tabBtnTextActive]}>
                Popular Time Slots
              </AppText>
            </Pressable>
          </View>

          {activeTab === 'CLOCK' ? (
            <View style={styles.clockSection}>
              {/* Digital Time Display Banner */}
              <View style={styles.digitalClockWrap}>
                <View style={styles.digitsRow}>
                  <Pressable
                    style={[styles.digitBox, clockMode === 'HOURS' && styles.digitBoxActive]}
                    onPress={() => setClockMode('HOURS')}>
                    <AppText variant="display" style={styles.digitText}>
                      {String(selectedHour).padStart(2, '0')}
                    </AppText>
                    <AppText variant="caption" style={styles.digitSub}>
                      HOUR
                    </AppText>
                  </Pressable>

                  <AppText variant="display" style={styles.colonText}>
                    :
                  </AppText>

                  <Pressable
                    style={[styles.digitBox, clockMode === 'MINUTES' && styles.digitBoxActive]}
                    onPress={() => setClockMode('MINUTES')}>
                    <AppText variant="display" style={styles.digitText}>
                      {String(selectedMinute).padStart(2, '0')}
                    </AppText>
                    <AppText variant="caption" style={styles.digitSub}>
                      MIN
                    </AppText>
                  </Pressable>
                </View>

                {/* AM/PM Toggle */}
                <View style={styles.ampmWrap}>
                  <Pressable
                    style={[styles.ampmBtn, selectedAmpm === 'AM' && styles.ampmBtnActive]}
                    onPress={() => setSelectedAmpm('AM')}>
                    <AppText
                      variant="caption"
                      style={[styles.ampmText, selectedAmpm === 'AM' && styles.ampmTextActive]}>
                      AM
                    </AppText>
                  </Pressable>
                  <Pressable
                    style={[styles.ampmBtn, selectedAmpm === 'PM' && styles.ampmBtnActive]}
                    onPress={() => setSelectedAmpm('PM')}>
                    <AppText
                      variant="caption"
                      style={[styles.ampmText, selectedAmpm === 'PM' && styles.ampmTextActive]}>
                      PM
                    </AppText>
                  </Pressable>
                </View>
              </View>

              {/* Clock Selector Grid */}
              <View style={styles.selectorContainer}>
                <AppText variant="caption" color="#64748B" style={styles.selectorLabel}>
                  {clockMode === 'HOURS' ? 'Select Hour (1 - 12):' : 'Select Minutes:'}
                </AppText>

                {clockMode === 'HOURS' ? (
                  <View style={styles.hoursGrid}>
                    {HOURS.map(h => {
                      const isSelected = selectedHour === h;
                      return (
                        <Pressable
                          key={h}
                          style={[styles.hourCell, isSelected && styles.hourCellSelected]}
                          onPress={() => {
                            setSelectedHour(h);
                            setClockMode('MINUTES');
                          }}>
                          <AppText
                            variant="label"
                            style={[styles.hourCellText, isSelected && styles.hourCellTextSelected]}>
                            {h}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <View style={styles.minutesGrid}>
                    {MINUTES.map(mStr => {
                      const m = parseInt(mStr, 10);
                      const isSelected = selectedMinute === m;
                      return (
                        <Pressable
                          key={mStr}
                          style={[styles.minuteCell, isSelected && styles.minuteCellSelected]}
                          onPress={() => setSelectedMinute(m)}>
                          <AppText
                            variant="label"
                            style={[styles.minuteCellText, isSelected && styles.minuteCellTextSelected]}>
                            :{mStr}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* Range Preview Notice */}
              {isRange ? (
                <View style={styles.rangePreviewBox}>
                  <Icon name="check" size={13} color="#166534" />
                  <AppText variant="caption" color="#166534" style={styles.rangePreviewText}>
                    1-Hour Slot: {formattedTimeRange24}
                  </AppText>
                </View>
              ) : null}
            </View>
          ) : (
            /* Presets Slot View */
            <ScrollView style={styles.presetsList} showsVerticalScrollIndicator={false}>
              <AppText variant="caption" color="#64748B" style={styles.presetsHint}>
                Touch a time slot to select:
              </AppText>
              {VISIT_SLOT_PRESETS.map((slot, index) => (
                <Pressable
                  key={index}
                  style={styles.presetItem}
                  onPress={() => handleSelectPreset(slot)}>
                  <View style={styles.presetItemLeft}>
                    <Icon name="clock" size={15} color="#730000" />
                    <AppText variant="label" style={styles.presetLabel}>
                      {slot.label}
                    </AppText>
                  </View>
                  <Icon name="chevronRight" size={15} color="#94A3B8" />
                </Pressable>
              ))}
            </ScrollView>
          )}

          {/* Footer Buttons */}
          <View style={styles.footerRow}>
            <Pressable
              style={styles.cancelBtn}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Cancel">
              <AppText variant="caption" style={styles.cancelBtnText}>
                Cancel
              </AppText>
            </Pressable>

            {activeTab === 'CLOCK' ? (
              <Pressable
                style={styles.confirmBtn}
                onPress={handleConfirm}
                accessibilityRole="button"
                accessibilityLabel="Set Time">
                <AppText variant="label" style={styles.confirmBtnText}>
                  Set Time
                </AppText>
              </Pressable>
            ) : null}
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
    maxHeight: 520,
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
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 3,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 6,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabBtnActive: {
    backgroundColor: '#FFFFFF',
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  tabBtnTextActive: {
    color: '#730000',
    fontWeight: '700',
  },
  clockSection: {
    alignItems: 'center',
  },
  digitalClockWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginVertical: spacing.xs,
  },
  digitsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  digitBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    paddingVertical: 6,
    paddingHorizontal: 12,
    alignItems: 'center',
    minWidth: 64,
  },
  digitBoxActive: {
    borderColor: '#730000',
    backgroundColor: '#FFF5F5',
  },
  digitText: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 32,
  },
  digitSub: {
    fontSize: 9,
    fontWeight: '700',
    color: '#64748B',
    marginTop: 1,
  },
  colonText: {
    fontSize: 26,
    fontWeight: '800',
    color: '#64748B',
  },
  ampmWrap: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 2,
    gap: 2,
  },
  ampmBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  ampmBtnActive: {
    backgroundColor: '#730000',
  },
  ampmText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  ampmTextActive: {
    color: '#FFFFFF',
  },
  selectorContainer: {
    width: '100%',
    marginTop: spacing.xs,
  },
  selectorLabel: {
    fontSize: 11,
    marginBottom: 6,
    textAlign: 'center',
  },
  hoursGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  hourCell: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hourCellSelected: {
    backgroundColor: '#730000',
    borderColor: '#730000',
  },
  hourCellText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  hourCellTextSelected: {
    color: '#FFFFFF',
  },
  minutesGrid: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
  },
  minuteCell: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  minuteCellSelected: {
    backgroundColor: '#730000',
    borderColor: '#730000',
  },
  minuteCellText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  minuteCellTextSelected: {
    color: '#FFFFFF',
  },
  rangePreviewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0FDF4',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginTop: spacing.sm,
  },
  rangePreviewText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#166534',
  },
  presetsList: {
    maxHeight: 280,
    marginVertical: spacing.xs,
  },
  presetsHint: {
    fontSize: 11,
    marginBottom: 6,
  },
  presetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 6,
  },
  presetItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  presetLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  cancelBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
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
