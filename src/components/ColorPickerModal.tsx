import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useThemeContext } from '../theme/ThemeContext';
import { Icon } from './Icon';

/**
 * Temporary floating Color Picker Widget.
 * Lets the user test themes dynamically in the app before deciding.
 * Easily removable once a theme is finalized.
 */
export function ColorPickerModal() {
  const [visible, setVisible] = useState(false);
  const { activeTheme, setTheme, themes } = useThemeContext();

  return (
    <>
      {/* Floating Theme Button at Bottom Right (above the floating dock) */}
      <Pressable
        onPress={() => setVisible(true)}
        style={[styles.floatingTrigger, { backgroundColor: activeTheme.primary }]}
        accessibilityRole="button"
        accessibilityLabel="Theme Color Picker">
        <Icon name="sliders" size={20} color="#FFFFFF" />
      </Pressable>

      {/* Color Selection Modal */}
      <Modal
        visible={visible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setVisible(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setVisible(false)}>
          <Pressable style={styles.modalSheet} onPress={e => e.stopPropagation()}>
            {/* Header */}
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>Choose App Color Theme</Text>
                <Text style={styles.sheetSubtitle}>
                  Select any color to preview live across the app. We will lock your choice and remove this picker.
                </Text>
              </View>
              <Pressable
                onPress={() => setVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={styles.closeBtn}>
                <Icon name="x" size={18} color="#64748B" />
              </Pressable>
            </View>

            {/* Presets List */}
            <ScrollView contentContainerStyle={styles.presetsList}>
              {themes.map(t => {
                const isSelected = t.id === activeTheme.id;
                return (
                  <Pressable
                    key={t.id}
                    onPress={() => setTheme(t.id)}
                    style={[
                      styles.presetCard,
                      isSelected && { borderColor: t.primary, backgroundColor: t.primaryLight },
                    ]}>
                    {/* Color Swatch Circle */}
                    <View style={[styles.swatchWrap, { backgroundColor: t.primary }]}>
                      {isSelected ? <Icon name="check" size={16} color="#FFFFFF" /> : null}
                    </View>

                    {/* Theme Info */}
                    <View style={styles.themeInfo}>
                      <Text style={[styles.themeName, isSelected && { color: t.primary, fontWeight: '800' }]}>
                        {t.name}
                      </Text>
                      <View style={styles.colorPaletteRow}>
                        <View style={[styles.miniDot, { backgroundColor: t.primary }]} />
                        <View style={[styles.miniDot, { backgroundColor: t.primaryDark }]} />
                        <View style={[styles.miniDot, { backgroundColor: t.cream }]} />
                        <View style={[styles.miniDot, { backgroundColor: t.pageBg, borderColor: '#CBD5E1', borderWidth: 1 }]} />
                        <Text style={styles.hexCode}>{t.primary}</Text>
                      </View>
                    </View>

                    {/* Radio Button */}
                    <View
                      style={[
                        styles.radioOuter,
                        isSelected && { borderColor: t.primary },
                      ]}>
                      {isSelected ? (
                        <View style={[styles.radioInner, { backgroundColor: t.primary }]} />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Done Button */}
            <Pressable
              onPress={() => setVisible(false)}
              style={[styles.applyBtn, { backgroundColor: activeTheme.primary }]}>
              <Text style={styles.applyBtnText}>Done / Test Theme</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  floatingTrigger: {
    position: 'absolute',
    right: 18,
    bottom: 95,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 999,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: 34,
    maxHeight: '80%',
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  sheetSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
    maxWidth: 270,
    lineHeight: 16,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetsList: {
    gap: 12,
    paddingVertical: 4,
  },
  presetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    gap: 14,
  },
  swatchWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeInfo: {
    flex: 1,
  },
  themeName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  colorPaletteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  miniDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  hexCode: {
    fontSize: 11,
    color: '#64748B',
    marginLeft: 6,
    fontWeight: '600',
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  applyBtn: {
    marginTop: 16,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
