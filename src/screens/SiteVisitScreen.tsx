import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { buildSiteVisitEnquiry, createEnquiry } from '../api/enquiries';
import { AppText, Button, Card, Icon, Screen, TextField } from '../components';
import { useSubmit } from '../hooks/useSubmit';
import { colors, radius, shadow, spacing } from '../theme';
import type { RootStackParamList } from '../types/navigation';
import { telUrl } from '../utils/links';
import { FieldErrors, validateSiteVisit } from '../utils/validation';

import { sessionStore } from '../api/auth';
import { createPropertyVisit } from '../api/propertyVisits';
import { pmsVisitNotificationBus } from '../utils/pmsVisitNotificationBus';
import { propertyOccupancyStore } from '../utils/propertyOccupancyStore';

type Route = RouteProp<RootStackParamList, 'SiteVisit'>;

const SIIPL_COORDINATOR_PHONE = '+918660743112';
const TIME_SLOTS = [
  { label: 'Morning (10:00-11:00)', value: '10:00-11:00' },
  { label: 'Noon (11:00-12:00)', value: '11:00-12:00' },
  { label: 'Afternoon (14:00-15:00)', value: '14:00-15:00' },
  { label: 'Evening (16:00-17:00)', value: '16:00-17:00' },
];

export function SiteVisitScreen() {
  const route = useRoute<Route>();
  const initialParams = route.params;

  const todayStr = new Date().toISOString().split('T')[0];
  const currentUser = sessionStore.getUser();

  const [form, setForm] = useState({
    name: currentUser?.name || '',
    phone: currentUser?.phone ? currentUser.phone.replace(/\D/g, '').slice(-10) : '',
    location: initialParams?.location || initialParams?.propertyTitle || '',
    visitDate: todayStr,
    preferredTime: TIME_SLOTS[0].value,
    notes: '',
  });

  React.useEffect(() => {
    if (route.params) {
      setForm(prev => ({
        ...prev,
        location: route.params?.location || route.params?.propertyTitle || prev.location,
      }));
    }
  }, [route.params]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [createdPropertyBooking, setCreatedPropertyBooking] = useState(false);
  const isOccupied = initialParams?.propertyId ? propertyOccupancyStore.isPropertyOccupied(initialParams.propertyId) : false;

  const { status, errorMessage, submit, reset, submitting } = useSubmit(async (payload: any) => {
    if (initialParams?.propertyId && propertyOccupancyStore.isPropertyOccupied(initialParams.propertyId)) {
      throw new Error('This property currently has an active tenancy and cannot be scheduled for visits.');
    }
    // If user is authenticated and viewing a specific property, submit to dedicated Property Visit API
    if (sessionStore.isAuthenticated() && initialParams?.propertyId) {
      const numericPropertyId = typeof initialParams.propertyId === 'number'
        ? initialParams.propertyId
        : parseInt(String(initialParams.propertyId), 10);

      const propType = (initialParams.listingType || 'RENT').toUpperCase() === 'LEASE' ? 'LEASE' : 'RENT';

      if (!isNaN(numericPropertyId)) {
        try {
          const booking = await createPropertyVisit({
            propertyId: numericPropertyId,
            propertyType: propType,
            preferredVisitDate: form.visitDate,
            preferredTime: form.preferredTime,
            visitNotes: form.notes ? form.notes.trim() : `Visit requested by ${form.name || 'Customer'} (${form.phone || 'N/A'})`,
          });
          setCreatedPropertyBooking(true);
          pmsVisitNotificationBus.notifyVisitBookingCreated(booking);
          return booking;
        } catch {
          // Gracefully fall back to enquiry if dedicated endpoint fails
          setCreatedPropertyBooking(false);
          return await createEnquiry(payload);
        }
      }
    }

    // Default / public enquiry fallback
    setCreatedPropertyBooking(false);
    return await createEnquiry(payload);
  });

  const validate = () => {
    const errs = validateSiteVisit({
      name: form.name,
      phone: form.phone,
      location: form.location,
      visitDate: form.visitDate,
    });
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    const payload = buildSiteVisitEnquiry({
      name: form.name,
      phone: form.phone,
      location: form.location,
      visitDate: `${form.visitDate} [Slot: ${form.preferredTime}]${form.notes ? ` Notes: ${form.notes.trim()}` : ''}`,
      propertyType: (initialParams as any)?.propertyType || ((initialParams?.listingType || '').toUpperCase() === 'LEASE' ? 'Residential Lease' : 'Apartment'),
    });

    // If property context is present, tag it
    if (initialParams?.propertyId) {
      payload.propertyId = initialParams.propertyId;
      if (initialParams.listingType) {
        payload.enquiryType = initialParams.listingType;
      }
    }

    await submit(payload);
  };

  const handleCallCoordinator = () => {
    Linking.openURL(telUrl(SIIPL_COORDINATOR_PHONE)).catch(() => {});
  };

  if (status === 'success') {
    return (
      <Screen>
        <Card style={styles.successCard}>
          <View style={styles.iconCircleSuccess}>
            <Icon name="check" size={32} color={colors.success} />
          </View>
          <AppText variant="h2" color={colors.primary} align="center">
            Submitted Successfully!
          </AppText>
          <AppText variant="label" color="#166534" align="center" style={{ marginTop: 4, fontWeight: '700' }}>
            Site Visit Request Submitted Successfully!
          </AppText>
          <AppText color={colors.body} align="center" style={styles.successSub}>
            {createdPropertyBooking
              ? <>Your visit booking request for <AppText variant="label" color={colors.ink}>{form.location || 'the property'}</AppText> has been submitted. The coordinator will confirm the final appointment timing.</>
              : <>Your site visit enquiry for <AppText variant="label" color={colors.ink}>{form.location || 'the project'}</AppText> has been sent to our team. This is an enquiry only, not a tracked property booking. To track a rental or lease visit, sign in and request it from that property&apos;s page.</>}
          </AppText>

          {createdPropertyBooking ? (
            <View style={styles.summaryPill}>
              <AppText variant="caption" color={colors.muted}>
                Preferred Date: {form.visitDate} • {form.preferredTime}
              </AppText>
            </View>
          ) : null}

          <Button
            label="Schedule Another Visit"
            variant="secondary"
            onPress={() => {
              reset();
              setCreatedPropertyBooking(false);
              setForm({
                name: currentUser?.name || '',
                phone: currentUser?.phone || '',
                location: initialParams?.location || initialParams?.propertyTitle || '',
                visitDate: todayStr,
                preferredTime: TIME_SLOTS[0].value,
                notes: '',
              });
            }}
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen keyboardAware>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandDot} />
          <AppText variant="caption" color={colors.primary} style={styles.brandSubtitle}>
            WALKTHROUGH & INSPECTION
          </AppText>
        </View>
        <AppText variant="h1" color={colors.ink} style={styles.headerTitle}>
          Book a Free Site Visit
        </AppText>
        <AppText variant="body" color={colors.muted} style={styles.headerSubtitle}>
          Experience build quality in person and inspect properties accompanied by a certified SIIPL field engineer.
        </AppText>
      </View>

      {/* Property Context Banner (if navigated from property) */}
      {initialParams?.propertyTitle || initialParams?.propertyId ? (
        <View style={styles.contextCard}>
          <View style={styles.contextIconCircle}>
            <Icon name="building" size={18} color={colors.primary} />
          </View>
          <View style={styles.contextTextWrap}>
            <AppText variant="caption" color={colors.primary} style={styles.contextTag}>
              SELECTED PROPERTY
            </AppText>
            <AppText variant="label" color={colors.ink} numberOfLines={1}>
              {initialParams.propertyTitle || `Property ID: ${initialParams.propertyId}`}
            </AppText>
            {initialParams.location ? (
              <AppText variant="caption" color={colors.muted} numberOfLines={1}>
                {initialParams.location}
              </AppText>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* Main Form */}
      <Card style={styles.formCard}>
        {isOccupied ? (
          <View style={[styles.errorBox, { backgroundColor: '#FEE2E2', borderColor: '#F87171' }]}>
            <Icon name="alert" size={18} color="#991B1B" />
            <AppText variant="caption" color="#991B1B" style={styles.errorText}>
              This property is currently occupied / leased. Site visits cannot be scheduled until the current tenancy completes.
            </AppText>
          </View>
        ) : null}
        {errorMessage ? (
          <View style={styles.errorBox}>
            <Icon name="alert" size={18} color={colors.error} />
            <AppText variant="caption" color={colors.error} style={styles.errorText}>
              {errorMessage}
            </AppText>
          </View>
        ) : null}

        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionIconWrap}>
            <Icon name="calendar" size={16} color={colors.primary} />
          </View>
          <AppText variant="h3" color={colors.ink} style={styles.sectionTitle}>
            Visitor & Timing Details
          </AppText>
        </View>

        <TextField
          label="Your Full Name"
          required
          placeholder="e.g. Santhosh Kumar"
          value={form.name}
          onChangeText={t => {
            setForm(f => ({ ...f, name: t }));
            if (errors.name) setErrors(e => ({ ...e, name: undefined }));
          }}
          error={errors.name}
        />

        <TextField
          label="Mobile Phone Number"
          required
          placeholder="10-digit mobile number"
          keyboardType="phone-pad"
          maxLength={10}
          value={form.phone}
          onChangeText={t => {
            setForm(f => ({ ...f, phone: t.replace(/\D/g, '').slice(0, 10) }));
            if (errors.phone) setErrors(e => ({ ...e, phone: undefined }));
          }}
          error={errors.phone}
        />

        <TextField
          label="Project or Location"
          required
          placeholder="e.g. Nilaya Villa, Whitefield, Bengaluru"
          value={form.location}
          onChangeText={t => {
            setForm(f => ({ ...f, location: t }));
            if (errors.location) setErrors(e => ({ ...e, location: undefined }));
          }}
          error={errors.location}
        />

        <TextField
          label="Preferred Visit Date (YYYY-MM-DD)"
          required
          pickerMode="date"
          placeholder="YYYY-MM-DD"
          value={form.visitDate}
          onChangeText={t => {
            setForm(f => ({ ...f, visitDate: t }));
            if (errors.visitDate) setErrors(e => ({ ...e, visitDate: undefined }));
          }}
          error={errors.visitDate}
        />

        <TextField
          label="Preferred Time Slot"
          required
          pickerMode="time"
          placeholder="10:00-11:00"
          value={form.preferredTime}
          onChangeText={t => {
            setForm(f => ({ ...f, preferredTime: t }));
            if (errors.preferredTime) setErrors(e => ({ ...e, preferredTime: undefined }));
          }}
          error={errors.preferredTime}
        />

        {/* Quick Time Slot Chips */}
        <AppText variant="caption" color={colors.muted} style={{ marginBottom: 6, marginTop: -8 }}>
          Or select a quick time slot:
        </AppText>
        <View style={styles.timeSlotRow}>
          {TIME_SLOTS.map(slot => {
            const active = form.preferredTime === slot.value;
            return (
              <Pressable
                key={slot.value}
                style={[styles.slotChip, active && styles.slotChipActive]}
                onPress={() => setForm(f => ({ ...f, preferredTime: slot.value }))}>
                <AppText variant="caption" color={active ? colors.white : colors.body} style={styles.slotChipText}>
                  {slot.value}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <TextField
          label="Notes / Questions (Optional)"
          placeholder="Mention if you require transportation assistance, engineer walk-through, or floor plan drawings..."
          multiline
          numberOfLines={3}
          value={form.notes}
          onChangeText={t => setForm(f => ({ ...f, notes: t }))}
        />

        <View style={styles.honestNotice}>
          <Icon name="shield" size={16} color={colors.primary} />
          <AppText variant="caption" color={colors.body} style={styles.honestNoticeText}>
            Site visits are free of cost. Our coordinator will contact you 2 hours prior to the requested slot to verify arrival.
          </AppText>
        </View>

        <Button
          label={isOccupied ? 'Property Currently Occupied' : submitting ? 'Submitting Request...' : 'Confirm Visit Request'}
          loading={submitting}
          disabled={submitting || isOccupied}
          style={styles.submitBtn}
          onPress={handleSubmit}
        />
      </Card>

      {/* Direct Call Coordinator Card */}
      <Card style={styles.callCard}>
        <View style={styles.callRow}>
          <View style={styles.callIconWrap}>
            <Icon name="phone" size={18} color={colors.primary} />
          </View>
          <View style={styles.callTextCol}>
            <AppText variant="label" color={colors.ink}>
              Prefer speaking with a coordinator?
            </AppText>
            <AppText variant="caption" color={colors.muted}>
              Dial our field desk directly for instant scheduling.
            </AppText>
          </View>
          <Pressable
            style={styles.callNowBtn}
            onPress={handleCallCoordinator}
            accessibilityRole="button"
            accessibilityLabel="Call field coordinator">
            <AppText variant="caption" color={colors.white} style={styles.callNowText}>
              Call Desk
            </AppText>
          </Pressable>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginBottom: spacing.lg,
    paddingTop: spacing.xs,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  brandDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  brandSubtitle: {
    fontWeight: '800',
    letterSpacing: 0.8,
    fontSize: 10,
  },
  headerTitle: {
    fontWeight: '800',
    marginBottom: 4,
  },
  headerSubtitle: {
    lineHeight: 20,
    fontSize: 13,
  },
  contextCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.xl,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  contextIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.white,
    justifyContent: 'center',
    alignItems: 'center',
  },
  contextTextWrap: {
    flex: 1,
  },
  contextTag: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  formCard: {
    marginBottom: spacing.lg,
    padding: spacing.lg,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  sectionIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sectionTitle: {
    fontWeight: '700',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: spacing.xs,
    marginTop: spacing.xs,
  },
  timeSlotRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  slotChip: {
    width: '48.5%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.softBg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  slotChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  slotChipText: {
    fontWeight: '700',
    fontSize: 12,
  },
  honestNotice: {
    flexDirection: 'row',
    gap: spacing.xs,
    padding: spacing.sm,
    backgroundColor: colors.softBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    marginBottom: spacing.lg,
  },
  honestNoticeText: {
    flex: 1,
    lineHeight: 16,
    fontSize: 11,
  },
  submitBtn: {
    marginTop: spacing.xs,
  },
  callCard: {
    marginBottom: spacing.xxl,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xl,
    padding: spacing.md,
    ...shadow.card,
  },
  callRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  callIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  callTextCol: {
    flex: 1,
  },
  callNowBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.pill,
  },
  callNowText: {
    fontWeight: '700',
    fontSize: 12,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
    backgroundColor: colors.errorBg,
    borderRadius: radius.md,
    marginBottom: spacing.md,
  },
  errorText: {
    flex: 1,
  },
  successCard: {
    padding: spacing.xl,
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  iconCircleSuccess: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.successBg,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  successSub: {
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
    lineHeight: 22,
  },
  summaryPill: {
    backgroundColor: colors.softBg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    marginBottom: spacing.xl,
  },
});
