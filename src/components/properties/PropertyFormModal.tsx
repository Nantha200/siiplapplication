import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { errorCodes, isErrorWithCode, pick, types } from '@react-native-documents/picker';
import { launchImageLibrary } from 'react-native-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AppText,
  Button,
  CalendarDatePickerModal,
  Icon,
  TextField,
} from '../index';
import {
  createUnifiedProperty,
  updateUnifiedProperty,
  uploadUnifiedPropertyAgreement,
  uploadUnifiedPropertyMedia,
  type UnifiedPropertyRecord,
} from '../../api/unifiedProperties';
import { toApiError } from '../../api/errors';
import { colors, radius, spacing } from '../../theme';
import { pmsAdminColors } from '../../theme/pmsAdminColors';
import type { Id } from '../../types/api';
import type { UserRole } from '../../types/auth';
import {
  buildUnifiedPropertyCreatePayload,
  buildUnifiedPropertyUpdatePayload,
  createInitialUnifiedFormState,
  extractCoordsFromGoogleMapsUrl,
  INDIAN_STATES,
  INDIAN_STATES_AND_CITIES,
  MEDIA_RULES,
  UNIFIED_AMENITY_PRESETS,
  UNIFIED_BEDROOM_TYPES,
  UNIFIED_FACING_DIRECTIONS,
  UNIFIED_FLOOR_NUMBERS,
  UNIFIED_FURNISHING_TYPES,
  UNIFIED_LOOKING_FOR_OPTIONS,
  UNIFIED_OCCUPANCY_STATUSES,
  UNIFIED_PREFERRED_FOR,
  UNIFIED_PROPERTY_TYPES,
  UNIFIED_VISIT_STATUSES,
  UNIFIED_WATER_SUPPLY_TYPES,
  UNIFIED_YES_NO,
  validateAgreementUploadCandidate,
  validateMediaUploadCandidate,
  validateUnifiedPropertyForm,
  type UnifiedPropertyFormState,
} from '../../utils/unifiedPropertyOptions';

interface QueuedMediaFile {
  uri: string;
  name: string;
  type: string;
  size?: number;
  mediaType: 'IMAGE' | 'VIDEO';
}

interface QueuedAgreementFile {
  title: string;
  file: { uri: string; name: string; type: string; size?: number };
}

interface Props {
  visible: boolean;
  mode: 'create' | 'edit';
  initialRecord?: UnifiedPropertyRecord | null;
  role?: UserRole | null;
  onClose: () => void;
  onSaved: (propertyId?: Id) => void;
}

function toStr(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

function toYesNo(value: unknown): string {
  if (value === true || String(value).toUpperCase() === 'YES' || String(value).toLowerCase() === 'true') {
    return 'Yes';
  }
  if (value === false || String(value).toUpperCase() === 'NO' || String(value).toLowerCase() === 'false') {
    return 'No';
  }
  return '';
}

function recordToFormState(record?: UnifiedPropertyRecord | null): UnifiedPropertyFormState {
  const base = createInitialUnifiedFormState();
  if (!record) return base;
  const provider =
    record.provider && typeof record.provider === 'object'
      ? (record.provider as Record<string, unknown>)
      : {};

  let parsedRooms: { roomName: string; areaSqft: string }[] = [];
  const rawRooms = record.roomAreas;
  if (Array.isArray(rawRooms)) {
    parsedRooms = rawRooms.map((r: any) => ({
      roomName: toStr(r?.roomName),
      areaSqft: toStr(r?.areaSqft),
    }));
  } else if (typeof rawRooms === 'string' && rawRooms.trim().startsWith('[')) {
    try {
      const arr = JSON.parse(rawRooms);
      if (Array.isArray(arr)) {
        parsedRooms = arr.map((r: any) => ({
          roomName: toStr(r?.roomName),
          areaSqft: toStr(r?.areaSqft),
        }));
      }
    } catch {
      // ignore invalid JSON
    }
  }

  const rawLooking = String(
    record.listingType ?? provider.lookingFor ?? record.lookingFor ?? 'RENT',
  ).toUpperCase();

  return {
    ...base,
    providerName: toStr(provider.name ?? record.providerName),
    providerPhone: toStr(provider.phone ?? record.providerPhone),
    providerAlternateMobile: toStr(provider.alternateMobile ?? record.alternateMobile),
    providerEmail: toStr(provider.email ?? record.providerEmail),
    lookingFor: rawLooking === 'LEASE' ? 'LEASE' : 'RENT',
    providerLocation: toStr(provider.location ?? record.providerLocation),
    propertyType: toStr(record.propertyType),
    bedroomType: toStr(record.bedroomType),
    noOfBedrooms: toStr(record.noOfBedrooms),
    noOfBathrooms: toStr(record.noOfBathrooms),
    furnishingType: toStr(record.furnishingType),
    facingDirection: toStr(record.facingDirection),
    areaSqft: toStr(record.areaSqft),
    builtUpAreaSqft: toStr(record.builtUpAreaSqft),
    superBuiltUpAreaSqft: toStr(record.superBuiltUpAreaSqft),
    roomAreas: parsedRooms,
    fullAddress: toStr(record.fullAddress),
    area: toStr(record.area),
    state: toStr(record.state) || 'Tamil Nadu',
    city: toStr(record.city),
    landmarks: toStr(record.landmarks),
    pincode: toStr(record.pincode),
    latitude: toStr(record.latitude),
    longitude: toStr(record.longitude),
    mapUrl: toStr(record.mapUrl),
    expectedOwnerDurationYears: toStr(record.expectedOwnerDurationYears),
    preferredFor: toStr(record.preferredFor),
    petFriendly: toYesNo(record.petFriendly),
    waterSupplyAvailable: toYesNo(record.waterSupplyAvailable),
    waterSupplyType: toStr(record.waterSupplyType),
    floorNumber: toStr(record.floorNumber),
    nonVegAllowed: toYesNo(record.nonVegAllowed),
    monthlyRent: toStr(record.monthlyRent),
    depositAmount: toStr(record.depositAmount),
    aboutProperty: toStr(record.aboutProperty),
    description: toStr(record.description),
    amenities: toStr(record.amenities),
    depositDuration: toStr(record.depositDuration),
    availableFrom: toStr(record.availableFrom).slice(0, 10),
    availableUntil: toStr(record.availableUntil).slice(0, 10),
    visitStatus: toStr(record.visitStatus),
    neighbouringReview: toStr(record.neighbouringReview),
    occupancyStatus:
      String(record.occupancyStatus ?? '').toUpperCase() === 'OCCUPIED'
        ? 'OCCUPIED'
        : 'AVAILABLE',
  };
}

function SelectChips({
  label,
  required,
  value,
  options,
  onSelect,
}: {
  label: string;
  required?: boolean;
  value: string;
  options: readonly string[];
  onSelect: (v: string) => void;
}) {
  return (
    <View style={styles.fieldBlock}>
      <AppText variant="label" color={colors.ink} style={styles.fieldLabel}>
        {label}
        {required ? <AppText color={colors.error}> *</AppText> : null}
      </AppText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}>
        {options.map(opt => {
          const active = value.toLowerCase() === opt.toLowerCase();
          return (
            <Pressable
              key={opt}
              onPress={() => onSelect(active ? '' : opt)}
              style={[styles.chip, active && styles.chipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}>
              <AppText
                variant="caption"
                color={active ? colors.white : colors.body}
                style={active ? styles.chipTextActive : undefined}>
                {opt}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export function PropertyFormModal({
  visible,
  mode,
  initialRecord,
  role,
  onClose,
  onSaved,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const isNarrow = screenWidth < 360;
  const colStyle = isNarrow ? styles.stackCol : styles.twoCol;
  const [form, setForm] = useState<UnifiedPropertyFormState>(() =>
    createInitialUnifiedFormState(),
  );
  const [queuedMedia, setQueuedMedia] = useState<QueuedMediaFile[]>([]);
  const [queuedAgreements, setQueuedAgreements] = useState<QueuedAgreementFile[]>([]);
  const [agreementTitleInput, setAgreementTitleInput] = useState('');
  const [customAmenityInput, setCustomAmenityInput] = useState('');
  const [createdDraftId, setCreatedDraftId] = useState<Id | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingProgress, setSavingProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pickerModal, setPickerModal] = useState<'state' | 'city' | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [datePickerTarget, setDatePickerTarget] = useState<
    'availableFrom' | 'availableUntil' | null
  >(null);

  useEffect(() => {
    if (visible) {
      setForm(mode === 'edit' ? recordToFormState(initialRecord) : createInitialUnifiedFormState());
      setQueuedMedia([]);
      setQueuedAgreements([]);
      setAgreementTitleInput('');
      setCustomAmenityInput('');
      setCreatedDraftId(null);
      setError(null);
      setSavingProgress(null);
    }
  }, [visible, mode, initialRecord]);

  const setField = <K extends keyof UnifiedPropertyFormState>(
    key: K,
    val: UnifiedPropertyFormState[K],
  ) => {
    setForm(prev => ({ ...prev, [key]: val }));
  };

  const citiesForState = useMemo(() => {
    return INDIAN_STATES_AND_CITIES[form.state] ?? [];
  }, [form.state]);

  const filteredPickerItems = useMemo(() => {
    const list = pickerModal === 'state' ? INDIAN_STATES : citiesForState;
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(item => item.toLowerCase().includes(q));
  }, [pickerModal, citiesForState, pickerSearch]);

  const selectedAmenities = useMemo(
    () =>
      form.amenities
        .split(',')
        .map(s => s.trim())
        .filter(Boolean),
    [form.amenities],
  );

  const toggleAmenity = (amenity: string) => {
    const exists = selectedAmenities.some(
      item => item.toLowerCase() === amenity.toLowerCase(),
    );
    const next = exists
      ? selectedAmenities.filter(item => item.toLowerCase() !== amenity.toLowerCase())
      : [...selectedAmenities, amenity];
    setField('amenities', next.join(', '));
  };

  const handlePickMedia = async (mediaType: 'IMAGE' | 'VIDEO') => {
    const existingImages = queuedMedia.filter(m => m.mediaType === 'IMAGE').length;
    const existingVideos = queuedMedia.filter(m => m.mediaType === 'VIDEO').length;

    try {
      const res = await launchImageLibrary({
        mediaType: mediaType === 'IMAGE' ? 'photo' : 'video',
        selectionLimit:
          mediaType === 'IMAGE'
            ? Math.max(1, MEDIA_RULES.MAX_IMAGES - existingImages)
            : Math.max(1, MEDIA_RULES.MAX_VIDEOS - existingVideos),
      });
      if (res.didCancel || !res.assets?.length) return;

      let imgCount = existingImages;
      let vidCount = existingVideos;
      const accepted: QueuedMediaFile[] = [];

      for (const asset of res.assets) {
        if (!asset.uri) continue;
        if (mediaType === 'VIDEO' && asset.duration && asset.duration > MEDIA_RULES.MAX_VIDEO_DURATION_SEC) {
          Alert.alert('Video too long', 'Videos must be 10 minutes or shorter.');
          continue;
        }
        const candidate = {
          uri: asset.uri,
          name: asset.fileName ?? `${mediaType.toLowerCase()}_${Date.now()}.${mediaType === 'IMAGE' ? 'jpg' : 'mp4'}`,
          type: asset.type ?? (mediaType === 'IMAGE' ? 'image/jpeg' : 'video/mp4'),
          size: asset.fileSize,
          mediaType,
        };
        const err = validateMediaUploadCandidate(candidate, mediaType, imgCount, vidCount);
        if (err) {
          Alert.alert('Media validation', err);
          continue;
        }
        if (mediaType === 'IMAGE') imgCount += 1;
        else vidCount += 1;
        accepted.push(candidate);
      }

      if (accepted.length) {
        setQueuedMedia(prev => [...prev, ...accepted]);
      }
    } catch (e) {
      Alert.alert('Unable to pick media', toApiError(e).message);
    }
  };

  const handlePickAgreement = async () => {
    if (!agreementTitleInput.trim()) {
      Alert.alert('Agreement title required', 'Enter a title for the owner agreement first.');
      return;
    }
    try {
      const picked = await pick({
        type: [types.pdf, types.doc, types.docx],
        allowMultiSelection: false,
      });
      const file = picked[0];
      if (!file) return;
      const candidate = {
        uri: file.uri,
        name: file.name ?? 'agreement.pdf',
        type: file.type ?? 'application/pdf',
        size: file.size ?? undefined,
      };
      const err = validateAgreementUploadCandidate(agreementTitleInput, candidate);
      if (err) {
        Alert.alert('Agreement validation', err);
        return;
      }
      setQueuedAgreements(prev => [
        ...prev,
        { title: agreementTitleInput.trim(), file: candidate },
      ]);
      setAgreementTitleInput('');
    } catch (e) {
      if (isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED) return;
      Alert.alert('Unable to pick agreement', toApiError(e).message);
    }
  };

  const handleSave = async () => {
    const validationError = validateUnifiedPropertyForm(form, mode);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      if (mode === 'create') {
        let propertyId: Id | undefined = createdDraftId ?? undefined;
        if (propertyId !== undefined) {
          setSavingProgress(`Updating draft property #${String(propertyId)}…`);
          const updatePayload = buildUnifiedPropertyUpdatePayload(form);
          await updateUnifiedProperty(propertyId, updatePayload, role);
        } else {
          setSavingProgress('Creating property record…');
          const payload = buildUnifiedPropertyCreatePayload(form);
          const created = await createUnifiedProperty(payload, role);
          propertyId = created.propertyId;
          if (!propertyId) {
            throw new Error('Property created, but server did not return a propertyId.');
          }
          setCreatedDraftId(propertyId);
        }

        const warnings: string[] = [];
        const failedMedia: QueuedMediaFile[] = [];
        for (let i = 0; i < queuedMedia.length; i += 1) {
          const item = queuedMedia[i];
          setSavingProgress(`Uploading media ${i + 1}/${queuedMedia.length}…`);
          try {
            await uploadUnifiedPropertyMedia(
              propertyId,
              {
                file: { uri: item.uri, name: item.name, type: item.type },
                mediaType: item.mediaType,
                displayOrder: i,
                isPrimary: item.mediaType === 'IMAGE' && i === 0,
              },
              role,
            );
          } catch (uploadErr) {
            failedMedia.push(item);
            warnings.push(`${item.name}: ${toApiError(uploadErr).message}`);
          }
        }
        setQueuedMedia(failedMedia);

        const failedAgreements: QueuedAgreementFile[] = [];
        for (let i = 0; i < queuedAgreements.length; i += 1) {
          const agr = queuedAgreements[i];
          setSavingProgress(`Uploading agreement ${i + 1}/${queuedAgreements.length}…`);
          try {
            await uploadUnifiedPropertyAgreement(
              propertyId,
              { title: agr.title, file: agr.file },
              role,
            );
          } catch (agrErr) {
            failedAgreements.push(agr);
            warnings.push(`${agr.title}: ${toApiError(agrErr).message}`);
          }
        }
        setQueuedAgreements(failedAgreements);

        if (warnings.length) {
          setError(
            `Property #${propertyId} saved as draft, but ${warnings.length} file upload(s) failed. Retry below without creating a duplicate:\n${warnings.join('\n')}`,
          );
          Alert.alert(
            'Upload incomplete (Draft saved)',
            `Property #${propertyId} was saved. Fix or retry the failed uploads below — retrying will update draft #${propertyId} instead of creating a duplicate.`,
          );
          return;
        }
        onSaved(propertyId);
      } else {
        const propertyId = initialRecord?.id ?? initialRecord?.propertyId;
        if (propertyId === undefined || propertyId === null) {
          throw new Error('Missing property ID for update.');
        }
        setSavingProgress('Updating property…');
        const payload = buildUnifiedPropertyUpdatePayload(form, initialRecord);
        await updateUnifiedProperty(propertyId as Id, payload, role);
        onSaved(propertyId as Id);
      }
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setSaving(false);
      setSavingProgress(null);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent={false}
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.modalRoot, { paddingTop: Math.max(insets.top, 12) }]}>
        <View style={styles.modalHeader}>
          <View style={{ flex: 1 }}>
            <AppText variant="h2" color={colors.ink}>
              {mode === 'create' ? 'Create Property' : 'Edit Property'}
            </AppText>
            <AppText variant="caption" color={colors.muted}>
              {role === 'COMPANY_REAL_ESTATE_AGENT'
                ? 'Saved as DRAFT until submitted for verification'
                : 'Saved as PENDING & unpublished until verified'}
            </AppText>
          </View>
          <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close form">
            <Icon name="x" size={20} color={colors.ink} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + 24, 32) },
          ]}
          keyboardShouldPersistTaps="handled">
          {error ? (
            <View style={styles.errorBanner}>
              <Icon name="alert" size={16} color={colors.error} />
              <AppText variant="caption" color={colors.error} style={{ flex: 1 }}>
                {error}
              </AppText>
            </View>
          ) : null}

          {/* Section A: Provider / Owner Details */}
          <View style={styles.sectionCard}>
            <AppText variant="h3" color={pmsAdminColors.primary} style={styles.sectionTitle}>
              A. Provider / Owner Details (Confidential)
            </AppText>
            <TextField
              label="Owner / Provider Name"
              required
              maxLength={150}
              value={form.providerName}
              onChangeText={v => setField('providerName', v)}
              placeholder="Full name"
            />
            <TextField
              label="Phone Number"
              required
              maxLength={20}
              keyboardType="phone-pad"
              value={form.providerPhone}
              onChangeText={v => setField('providerPhone', v)}
              placeholder="10-digit mobile (6-9xxxxxxxxx)"
            />
            <TextField
              label="Alternate Mobile (optional)"
              maxLength={20}
              keyboardType="phone-pad"
              value={form.providerAlternateMobile}
              onChangeText={v => setField('providerAlternateMobile', v)}
              placeholder="10-digit mobile"
            />
            <TextField
              label="Email"
              required
              maxLength={150}
              keyboardType="email-address"
              autoCapitalize="none"
              value={form.providerEmail}
              onChangeText={v => setField('providerEmail', v)}
              placeholder="owner@example.com"
            />
            <View style={styles.fieldBlock}>
              <AppText variant="label" color={colors.ink} style={styles.fieldLabel}>
                Looking For <AppText color={colors.error}>*</AppText>
              </AppText>
              <View style={styles.rowGap}>
                {UNIFIED_LOOKING_FOR_OPTIONS.map(opt => {
                  const active = form.lookingFor === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => setField('lookingFor', opt.value)}
                      style={[styles.pillToggle, active && styles.pillToggleActive]}>
                      <AppText
                        variant="label"
                        color={active ? colors.white : colors.ink}>
                        {opt.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <TextField
              label="Provider Address"
              required
              maxLength={250}
              multiline
              value={form.providerLocation}
              onChangeText={v => setField('providerLocation', v)}
              placeholder="Owner residential or office address"
            />
          </View>

          {/* Section B: Property Details */}
          <View style={styles.sectionCard}>
            <AppText variant="h3" color={pmsAdminColors.primary} style={styles.sectionTitle}>
              B. Property Details
            </AppText>

            <SelectChips
              label="Property Type"
              required
              value={form.propertyType}
              options={UNIFIED_PROPERTY_TYPES}
              onSelect={v => setField('propertyType', v)}
            />
            <SelectChips
              label="Bedroom Type"
              value={form.bedroomType}
              options={UNIFIED_BEDROOM_TYPES}
              onSelect={v => setField('bedroomType', v)}
            />
            <View style={colStyle}>
              <View style={{ flex: 1 }}>
                <TextField
                  label="No. of Bedrooms"
                  keyboardType="number-pad"
                  value={form.noOfBedrooms}
                  onChangeText={v => setField('noOfBedrooms', v.replace(/\D/g, ''))}
                  placeholder="0"
                />
              </View>
              <View style={{ flex: 1 }}>
                <TextField
                  label="No. of Bathrooms"
                  keyboardType="number-pad"
                  value={form.noOfBathrooms}
                  onChangeText={v => setField('noOfBathrooms', v.replace(/\D/g, ''))}
                  placeholder="0"
                />
              </View>
            </View>

            <SelectChips
              label="Furnishing"
              value={form.furnishingType}
              options={UNIFIED_FURNISHING_TYPES}
              onSelect={v => setField('furnishingType', v)}
            />
            <SelectChips
              label="Facing Direction"
              value={form.facingDirection}
              options={UNIFIED_FACING_DIRECTIONS}
              onSelect={v => setField('facingDirection', v)}
            />
            <SelectChips
              label="Floor Number"
              value={form.floorNumber}
              options={UNIFIED_FLOOR_NUMBERS}
              onSelect={v => setField('floorNumber', v)}
            />

            <View style={colStyle}>
              <View style={{ flex: 1 }}>
                <TextField
                  label="Carpet Area (sq.ft.)"
                  keyboardType="decimal-pad"
                  value={form.areaSqft}
                  onChangeText={v => setField('areaSqft', v)}
                  placeholder="e.g. 1200"
                />
              </View>
              <View style={{ flex: 1 }}>
                <TextField
                  label="Built-up (sq.ft.)"
                  keyboardType="decimal-pad"
                  value={form.builtUpAreaSqft}
                  onChangeText={v => setField('builtUpAreaSqft', v)}
                  placeholder="e.g. 1400"
                />
              </View>
            </View>
            <TextField
              label="Super Built-up Area (sq.ft.)"
              keyboardType="decimal-pad"
              value={form.superBuiltUpAreaSqft}
              onChangeText={v => setField('superBuiltUpAreaSqft', v)}
              placeholder="e.g. 1650"
            />

            {/* Room Areas Repeater */}
            <View style={styles.fieldBlock}>
              <View style={styles.rowBetween}>
                <AppText variant="label" color={colors.ink}>
                  Room-wise Areas (Optional)
                </AppText>
                <Pressable
                  onPress={() =>
                    setField('roomAreas', [
                      ...form.roomAreas,
                      { roomName: '', areaSqft: '' },
                    ])
                  }
                  style={styles.inlineAddBtn}>
                  <AppText variant="caption" color={pmsAdminColors.primary} style={{ fontWeight: '700' }}>
                    + Add room
                  </AppText>
                </Pressable>
              </View>
              {form.roomAreas.map((room, idx) => (
                <View key={idx} style={styles.roomRow}>
                  <View style={{ flex: 1.4 }}>
                    <TextField
                      label={`Room ${idx + 1}`}
                      value={room.roomName}
                      onChangeText={v => {
                        const next = [...form.roomAreas];
                        next[idx] = { ...next[idx], roomName: v };
                        setField('roomAreas', next);
                      }}
                      placeholder="Bedroom 1"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <TextField
                      label="Sq.ft."
                      keyboardType="decimal-pad"
                      value={room.areaSqft}
                      onChangeText={v => {
                        const next = [...form.roomAreas];
                        next[idx] = { ...next[idx], areaSqft: v };
                        setField('roomAreas', next);
                      }}
                      placeholder="150"
                    />
                  </View>
                  <Pressable
                    onPress={() =>
                      setField(
                        'roomAreas',
                        form.roomAreas.filter((_, rIdx) => rIdx !== idx),
                      )
                    }
                    style={styles.removeRoomBtn}>
                    <Icon name="trash" size={16} color={colors.error} />
                  </Pressable>
                </View>
              ))}
            </View>

            {/* Address & State/City */}
            <TextField
              label="Full Property Address"
              required
              multiline
              value={form.fullAddress}
              onChangeText={v => setField('fullAddress', v)}
              placeholder="Door no, street, building name"
            />
            <TextField
              label="Locality / Area"
              required
              maxLength={150}
              value={form.area}
              onChangeText={v => setField('area', v)}
              placeholder="e.g. Indiranagar"
            />
            <View style={colStyle}>
              <Pressable
                style={styles.selectBox}
                onPress={() => {
                  setPickerSearch('');
                  setPickerModal('state');
                }}>
                <AppText variant="caption" color={colors.muted}>
                  State *
                </AppText>
                <AppText variant="body" color={colors.ink} numberOfLines={1}>
                  {form.state || 'Select state'}
                </AppText>
              </Pressable>
              <Pressable
                style={styles.selectBox}
                onPress={() => {
                  setPickerSearch('');
                  setPickerModal('city');
                }}>
                <AppText variant="caption" color={colors.muted}>
                  City *
                </AppText>
                <AppText variant="body" color={colors.ink} numberOfLines={1}>
                  {form.city || 'Select city'}
                </AppText>
              </Pressable>
            </View>
            <TextField
              label="Or enter custom city (if not listed)"
              value={form.city}
              onChangeText={v => setField('city', v)}
              placeholder="City name"
            />
            <View style={colStyle}>
              <View style={{ flex: 1 }}>
                <TextField
                  label="PIN Code"
                  required
                  maxLength={6}
                  keyboardType="number-pad"
                  value={form.pincode}
                  onChangeText={v => setField('pincode', v.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6 digits"
                />
              </View>
              <View style={{ flex: 1 }}>
                <TextField
                  label="Owner Duration (yrs)"
                  keyboardType="number-pad"
                  value={form.expectedOwnerDurationYears}
                  onChangeText={v =>
                    setField('expectedOwnerDurationYears', v.replace(/\D/g, ''))
                  }
                  placeholder="e.g. 2"
                />
              </View>
            </View>
            <TextField
              label="Landmarks (optional)"
              maxLength={250}
              value={form.landmarks}
              onChangeText={v => setField('landmarks', v)}
              placeholder="Nearby metro, school, or landmark"
            />
            <TextField
              label="Google Maps URL (auto-fills Lat/Lng)"
              autoCapitalize="none"
              value={form.mapUrl}
              onChangeText={v => {
                setField('mapUrl', v);
                const coords = extractCoordsFromGoogleMapsUrl(v);
                if (coords) {
                  setForm(prev => ({
                    ...prev,
                    mapUrl: v,
                    latitude: coords.latitude,
                    longitude: coords.longitude,
                  }));
                }
              }}
              placeholder="https://maps.google.com/..."
            />
            <View style={colStyle}>
              <View style={{ flex: 1 }}>
                <TextField
                  label="Latitude (-90 to 90)"
                  keyboardType="numbers-and-punctuation"
                  value={form.latitude}
                  onChangeText={v => setField('latitude', v)}
                  placeholder="12.9716"
                />
              </View>
              <View style={{ flex: 1 }}>
                <TextField
                  label="Longitude (-180 to 180)"
                  keyboardType="numbers-and-punctuation"
                  value={form.longitude}
                  onChangeText={v => setField('longitude', v)}
                  placeholder="77.5946"
                />
              </View>
            </View>

            {/* Preferences & Financials */}
            <SelectChips
              label="Preferred For"
              value={form.preferredFor}
              options={UNIFIED_PREFERRED_FOR}
              onSelect={v => setField('preferredFor', v)}
            />
            <SelectChips
              label="Pet Friendly"
              value={form.petFriendly}
              options={UNIFIED_YES_NO}
              onSelect={v => setField('petFriendly', v)}
            />
            <SelectChips
              label="Non-Veg Allowed"
              value={form.nonVegAllowed}
              options={UNIFIED_YES_NO}
              onSelect={v => setField('nonVegAllowed', v)}
            />
            <SelectChips
              label="Water Supply Available"
              value={form.waterSupplyAvailable}
              options={UNIFIED_YES_NO}
              onSelect={v => {
                setField('waterSupplyAvailable', v);
                if (v !== 'Yes') setField('waterSupplyType', '');
              }}
            />
            {form.waterSupplyAvailable === 'Yes' ? (
              <SelectChips
                label="Water Supply Type"
                value={form.waterSupplyType}
                options={UNIFIED_WATER_SUPPLY_TYPES}
                onSelect={v => setField('waterSupplyType', v)}
              />
            ) : null}

            <View style={colStyle}>
              {form.lookingFor === 'RENT' ? (
                <View style={{ flex: 1 }}>
                  <TextField
                    label="Monthly Rent (₹)"
                    required
                    keyboardType="decimal-pad"
                    value={form.monthlyRent}
                    onChangeText={v => setField('monthlyRent', v)}
                    placeholder="e.g. 25000"
                  />
                </View>
              ) : null}
              <View style={{ flex: 1 }}>
                <TextField
                  label={form.lookingFor === 'LEASE' ? 'Lease / Deposit Amount (₹)' : 'Deposit Amount (₹)'}
                  keyboardType="decimal-pad"
                  value={form.depositAmount}
                  onChangeText={v => setField('depositAmount', v)}
                  placeholder="e.g. 100000"
                />
              </View>
            </View>

            <TextField
              label="About Property"
              multiline
              value={form.aboutProperty}
              onChangeText={v => setField('aboutProperty', v)}
              placeholder="Summary of highlights"
            />
            <TextField
              label="Description"
              multiline
              value={form.description}
              onChangeText={v => setField('description', v)}
              placeholder="Detailed property description"
            />

            {/* Amenities */}
            <View style={styles.fieldBlock}>
              <AppText variant="label" color={colors.ink} style={styles.fieldLabel}>
                Amenities <AppText color={colors.error}>*</AppText>
              </AppText>
              <View style={styles.wrapChips}>
                {UNIFIED_AMENITY_PRESETS.map(item => {
                  const active = selectedAmenities.some(
                    a => a.toLowerCase() === item.toLowerCase(),
                  );
                  return (
                    <Pressable
                      key={item}
                      onPress={() => toggleAmenity(item)}
                      style={[styles.chip, active && styles.chipActive]}>
                      <AppText
                        variant="caption"
                        color={active ? colors.white : colors.body}>
                        {item}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
              <View style={colStyle}>
                <View style={{ flex: 1 }}>
                  <TextField
                    label="Add Custom Amenity"
                    value={customAmenityInput}
                    onChangeText={setCustomAmenityInput}
                    placeholder="e.g. EV Charging"
                  />
                </View>
                <Button
                  label="+ Add"
                  variant="outline"
                  fullWidth={false}
                  onPress={() => {
                    const trimmed = customAmenityInput.trim();
                    if (!trimmed) return;
                    if (!selectedAmenities.some(a => a.toLowerCase() === trimmed.toLowerCase())) {
                      setField('amenities', [...selectedAmenities, trimmed].join(', '));
                    }
                    setCustomAmenityInput('');
                  }}
                  style={{ alignSelf: 'flex-end', marginBottom: 4 }}
                />
              </View>
              <TextField
                label="Amenities Text (comma-separated)"
                required
                multiline
                value={form.amenities}
                onChangeText={v => setField('amenities', v)}
                placeholder="Lift / Elevator, Car Parking, 24x7 Water Supply"
              />
            </View>
          </View>

          {/* Section C: Edit-Only Fields */}
          {mode === 'edit' ? (
            <View style={styles.sectionCard}>
              <AppText variant="h3" color={pmsAdminColors.primary} style={styles.sectionTitle}>
                C. Additional / Edit-Only Settings
              </AppText>
              <TextField
                label="Deposit Duration"
                value={form.depositDuration}
                onChangeText={v => setField('depositDuration', v)}
                placeholder="e.g. 10 months"
              />
              <View style={colStyle}>
                <Pressable
                  style={styles.selectBox}
                  onPress={() => setDatePickerTarget('availableFrom')}>
                  <AppText variant="caption" color={colors.muted}>
                    Available From
                  </AppText>
                  <AppText variant="body" color={colors.ink}>
                    {form.availableFrom || 'YYYY-MM-DD'}
                  </AppText>
                </Pressable>
                <Pressable
                  style={styles.selectBox}
                  onPress={() => setDatePickerTarget('availableUntil')}>
                  <AppText variant="caption" color={colors.muted}>
                    Available Until
                  </AppText>
                  <AppText variant="body" color={colors.ink}>
                    {form.availableUntil || 'YYYY-MM-DD'}
                  </AppText>
                </Pressable>
              </View>
              <SelectChips
                label="Visit Status"
                value={form.visitStatus}
                options={UNIFIED_VISIT_STATUSES}
                onSelect={v => setField('visitStatus', v)}
              />
              <SelectChips
                label="Occupancy Status"
                value={form.occupancyStatus}
                options={UNIFIED_OCCUPANCY_STATUSES}
                onSelect={v =>
                  setField(
                    'occupancyStatus',
                    (v as 'AVAILABLE' | 'OCCUPIED') || 'AVAILABLE',
                  )
                }
              />
              <TextField
                label="Neighbouring Review (Internal Note)"
                multiline
                value={form.neighbouringReview}
                onChangeText={v => setField('neighbouringReview', v)}
                placeholder="Internal field/neighbourhood note"
              />
            </View>
          ) : (
            /* Section D: Step 2 Uploads queued on Create */
            <View style={styles.sectionCard}>
              <AppText variant="h3" color={pmsAdminColors.primary} style={styles.sectionTitle}>
                D. Media & Owner Agreements (Step 2 Upload)
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                Images: max 10 (10 MB each) · Videos: max 2 (20 MB, MP4/MOV, 10 min)
              </AppText>
              <View style={colStyle}>
                <Button
                  label="+ Add Images"
                  variant="outline"
                  onPress={() => void handlePickMedia('IMAGE')}
                  style={{ flex: 1 }}
                />
                <Button
                  label="+ Add Videos"
                  variant="outline"
                  onPress={() => void handlePickMedia('VIDEO')}
                  style={{ flex: 1 }}
                />
              </View>
              {queuedMedia.map((m, i) => (
                <View key={`${m.name}-${i}`} style={styles.fileRow}>
                  <AppText variant="caption" numberOfLines={1} style={{ flex: 1 }}>
                    [{m.mediaType}] {m.name} {i === 0 && m.mediaType === 'IMAGE' ? '(Primary)' : ''}
                  </AppText>
                  <Pressable
                    onPress={() =>
                      setQueuedMedia(prev => prev.filter((_, idx) => idx !== i))
                    }>
                    <AppText variant="caption" color={colors.error}>
                      Remove
                    </AppText>
                  </Pressable>
                </View>
              ))}

              <View style={styles.divider} />
              <AppText variant="caption" color={colors.muted}>
                Agreements: PDF, DOC, DOCX (max 50 MB)
              </AppText>
              <TextField
                label="Agreement Title"
                value={agreementTitleInput}
                onChangeText={setAgreementTitleInput}
                placeholder="e.g. Owner Authorization Agreement"
              />
              <Button
                label="+ Attach Owner Agreement"
                variant="outline"
                onPress={() => void handlePickAgreement()}
              />
              {queuedAgreements.map((a, i) => (
                <View key={`${a.title}-${i}`} style={styles.fileRow}>
                  <AppText variant="caption" numberOfLines={1} style={{ flex: 1 }}>
                    {a.title} ({a.file.name})
                  </AppText>
                  <Pressable
                    onPress={() =>
                      setQueuedAgreements(prev => prev.filter((_, idx) => idx !== i))
                    }>
                    <AppText variant="caption" color={colors.error}>
                      Remove
                    </AppText>
                  </Pressable>
                </View>
              ))}
            </View>
          )}

          {savingProgress ? (
            <AppText variant="caption" color={pmsAdminColors.primary} align="center">
              {savingProgress}
            </AppText>
          ) : null}

          <View style={styles.footerBtns}>
            <Button
              label="Cancel"
              variant="outline"
              onPress={onClose}
              disabled={saving}
              style={{ flex: 1 }}
            />
            <Button
              label={
                saving
                  ? 'Saving…'
                  : createdDraftId !== null
                  ? `Retry Uploads (Draft #${String(createdDraftId)})`
                  : mode === 'create'
                  ? 'Create Property'
                  : 'Save Changes'
              }
              onPress={() => void handleSave()}
              loading={saving}
              disabled={saving}
              style={{ flex: 1.4, backgroundColor: pmsAdminColors.primary }}
            />
          </View>
        </ScrollView>

        {/* State / City Picker Modal */}
        <Modal
          visible={pickerModal !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setPickerModal(null)}>
          <View style={styles.pickerOverlay}>
            <View style={styles.pickerSheet}>
              <View style={styles.rowBetween}>
                <AppText variant="h3">
                  {pickerModal === 'state' ? 'Select State' : `Select City (${form.state})`}
                </AppText>
                <Pressable onPress={() => setPickerModal(null)}>
                  <Icon name="x" size={20} color={colors.ink} />
                </Pressable>
              </View>
              <TextField
                label="Search"
                value={pickerSearch}
                onChangeText={setPickerSearch}
                placeholder="Type to filter…"
              />
              <ScrollView style={{ maxHeight: Math.min(360, Math.floor(screenHeight * 0.55)) }}>
                {filteredPickerItems.map(item => (
                  <Pressable
                    key={item}
                    style={styles.pickerRow}
                    onPress={() => {
                      if (pickerModal === 'state') {
                        setForm(prev => ({
                          ...prev,
                          state: item,
                          city: INDIAN_STATES_AND_CITIES[item]?.[0] ?? '',
                        }));
                      } else {
                        setField('city', item);
                      }
                      setPickerModal(null);
                    }}>
                    <AppText variant="body" color={colors.ink}>
                      {item}
                    </AppText>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </View>
        </Modal>

        <CalendarDatePickerModal
          visible={datePickerTarget !== null}
          initialDate={
            datePickerTarget === 'availableUntil'
              ? form.availableUntil
              : form.availableFrom
          }
          minDate={
            datePickerTarget === 'availableUntil' && form.availableFrom
              ? form.availableFrom
              : undefined
          }
          title={
            datePickerTarget === 'availableUntil'
              ? 'Select Available Until Date'
              : 'Select Available From Date'
          }
          onClose={() => setDatePickerTarget(null)}
          onSelectDate={(dateStr: string) => {
            if (datePickerTarget) setField(datePickerTarget, dateStr);
            setDatePickerTarget(null);
          }}
        />
      </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    backgroundColor: colors.pageBg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.white,
  },
  closeBtn: {
    padding: 8,
  },
  scrollContent: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  sectionCard: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  sectionTitle: {
    marginBottom: 4,
  },
  fieldBlock: {
    gap: 6,
    marginBottom: 6,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.pageBg,
  },
  chipActive: {
    backgroundColor: pmsAdminColors.primary,
    borderColor: pmsAdminColors.primary,
  },
  chipTextActive: {
    fontWeight: '700',
  },
  rowGap: {
    flexDirection: 'row',
    gap: 10,
  },
  pillToggle: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    backgroundColor: colors.pageBg,
  },
  pillToggleActive: {
    backgroundColor: pmsAdminColors.primary,
    borderColor: pmsAdminColors.primary,
  },
  twoCol: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  stackCol: {
    flexDirection: 'column',
    gap: 10,
  },
  selectBox: {
    flex: 1,
    minWidth: 130,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.pageBg,
    gap: 2,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inlineAddBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  roomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  removeRoomBtn: {
    padding: 8,
    marginTop: 14,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 8,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: radius.sm,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  footerBtns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 8,
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  pickerSheet: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  pickerRow: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
});
