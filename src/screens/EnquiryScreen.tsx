import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { sessionStore } from '../api/auth';
import { createEnquiry, createProjectEnquiry } from '../api/enquiries';
import { AppText, Button, Card, Icon, Screen, TextField } from '../components';
import { useSubmit } from '../hooks/useSubmit';
import { colors, radius, shadow, spacing } from '../theme';
import type { EnquiryPayload } from '../types/api';
import type { RootStackParamList } from '../types/navigation';
import { telUrl } from '../utils/links';
import { FieldErrors, validateEnquiry } from '../utils/validation';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Route = RouteProp<RootStackParamList, 'Enquiry'>;

const SIIPL_SUPPORT_PHONE = '+918660743112';
const TOPIC_PRESETS = [
  'Rental & Leasing Questions',
  'Construction & Architecture',
  'Plot / Land Purchase',
  'Interior & Renovation',
  'General Enquiry',
];

const PROPERTY_TYPE_OPTIONS = [
  'Apartment',
  'Independent House',
  'Villa',
  'Commercial',
  'Plot',
];

export function EnquiryScreen() {
  const nav = useNavigation<Nav>();
  const route = useRoute<Route>();
  const hasSubmittedRef = useRef(false);

  const getInitialForm = useCallback(
    (params?: RootStackParamList['Enquiry']) => {
      let matchedPropType = 'Apartment';
      const rawCategory = params?.propertyType || params?.propertyTitle || '';
      if (rawCategory) {
        const lower = rawCategory.toLowerCase();
        if (lower.includes('villa')) matchedPropType = 'Villa';
        else if (lower.includes('house') || lower.includes('independent')) matchedPropType = 'Independent House';
        else if (lower.includes('commercial')) matchedPropType = 'Commercial';
        else if (lower.includes('plot') || lower.includes('land')) matchedPropType = 'Plot';
        else matchedPropType = 'Apartment';
      }

      const user = sessionStore.getUser();
      const budgetStr = params?.price ? String(params.price) : '';
      const termStr = (params?.listingType || '').toUpperCase() === 'LEASE' ? 'lease' : 'rental';

      const defaultMessage = params?.propertyTitle
        ? `Hi, I am interested in ${params.propertyTitle}${params.propertyId ? ` (ID: ${params.propertyId})` : ''}${params.location ? ` in ${params.location}` : ''}${params.price ? ` for ₹${params.price.toLocaleString('en-IN')}` : ''}. Please share availability and ${termStr} details.`
        : '';

      return {
        name: user?.name && !user.name.startsWith('+') && !/^\d+$/.test(user.name) ? user.name : '',
        phone: user?.phone ? user.phone.replace(/\D/g, '').slice(-10) : '',
        email: user?.email || '',
        city: params?.location || '',
        propertyType: matchedPropType,
        monthlyBudget: budgetStr,
        moveInDate: '',
        topic: params?.propertyTitle ? 'Rental & Leasing Questions' : TOPIC_PRESETS[0],
        message: defaultMessage,
      };
    },
    [],
  );

  const [form, setForm] = useState(() => getInitialForm(route.params));
  const [errors, setErrors] = useState<FieldErrors>({});

  // Sync form when navigated to with new property route params
  useEffect(() => {
    if (route.params) {
      setForm(getInitialForm(route.params));
      setErrors({});
    }
  }, [route.params, getInitialForm]);

  const { status, errorMessage, submit, reset, submitting } = useSubmit(
    async (payload: EnquiryPayload) => {
      const currentParams = route.params;
      if (currentParams?.projectId !== undefined) {
        return createProjectEnquiry({
          projectId: currentParams.projectId,
          customerName: payload.name,
          email: payload.email,
          mobileNumber: payload.phone,
          message: payload.message,
          location: payload.location,
        });
      }
      return createEnquiry(payload);
    },
  );

  // Clear form and reset submission state when screen gains focus or is reopened
  useFocusEffect(
    useCallback(() => {
      if (hasSubmittedRef.current || status === 'success') {
        hasSubmittedRef.current = false;
        reset();
        setForm(getInitialForm(route.params));
        setErrors({});
      }
    }, [getInitialForm, reset, route.params, status]),
  );

  // Clear form immediately when navigating away after submission
  useEffect(() => {
    const unsubscribe = nav.addListener('blur', () => {
      if (hasSubmittedRef.current || status === 'success') {
        hasSubmittedRef.current = false;
        reset();
        setForm(getInitialForm());
        setErrors({});
      }
    });
    return unsubscribe;
  }, [getInitialForm, nav, reset, status]);

  const handleSubmit = async () => {
    const errs = validateEnquiry({
      name: form.name,
      phone: form.phone,
      email: form.email,
      city: form.city,
      propertyType: form.propertyType,
      monthlyBudget: form.monthlyBudget,
      moveInDate: form.moveInDate,
      message: form.message,
    });
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const budgetDigits = form.monthlyBudget.replace(/\D/g, '');
    const budgetNum = budgetDigits ? Number(budgetDigits) : undefined;

    const payload: EnquiryPayload = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      location: form.city.trim(),
      preferredCity: form.city.trim(),
      propertyType: form.propertyType.trim() || 'Apartment',
      monthlyBudget: budgetNum,
      preferredMoveInDate: form.moveInDate.trim(),
      propertyId: route.params?.propertyId,
      enquiryType: route.params?.listingType || 'GENERAL',
      lookingFor: route.params?.listingType || 'RENT',
      message: [
        `[Topic: ${form.topic}]`,
        `City / Location: ${form.city.trim()}`,
        `Property Type: ${form.propertyType.trim()}`,
        budgetNum ? `Monthly Budget: ₹${budgetNum.toLocaleString('en-IN')}` : '',
        `Preferred Move-in Date: ${form.moveInDate.trim()}`,
        '',
        form.message.trim(),
      ].filter(Boolean).join('\n'),
    };

    await submit(payload);
    hasSubmittedRef.current = true;
  };

  const handleCallSupport = () => {
    Linking.openURL(telUrl(SIIPL_SUPPORT_PHONE)).catch(() => {});
  };

  if (status === 'success') {
    return (
      <Screen>
        <Card style={styles.successCard}>
          <View style={styles.iconCircleSuccess}>
            <Icon name="check" size={32} color={colors.success} />
          </View>
          <AppText variant="h2" color={colors.primary} align="center">
            Enquiry Received!
          </AppText>
          <AppText color={colors.body} align="center" style={styles.successSub}>
            Thank you for reaching out to Santhosh Infinity Infra. Our real estate and engineering team has received your inquiry and will contact you within 24 business hours.
          </AppText>
          <View style={styles.summaryPill}>
            <AppText variant="caption" color={colors.muted}>
              Contact: {form.phone} • {form.email}
            </AppText>
            {form.city ? (
              <AppText variant="caption" color={colors.primary} style={{ marginTop: 2, fontWeight: '600' }}>
                {form.propertyType} in {form.city} • Move-in: {form.moveInDate}
              </AppText>
            ) : null}
          </View>
          <Button
            label="Send Another Message"
            variant="secondary"
            onPress={() => {
              hasSubmittedRef.current = false;
              reset();
              setForm(getInitialForm());
              setErrors({});
            }}
          />
          <Button
            label="Back to Home"
            variant="ghost"
            style={{ marginTop: spacing.sm }}
            onPress={() => {
              hasSubmittedRef.current = false;
              reset();
              setForm(getInitialForm());
              setErrors({});
              nav.navigate('Tabs', { screen: 'DashboardTab' });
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
            CUSTOMER CONCIERGE DESK
          </AppText>
        </View>
        <AppText variant="h1" color={colors.ink} style={styles.headerTitle}>
          Get in Touch
        </AppText>
        <AppText variant="body" color={colors.muted} style={styles.headerSubtitle}>
          Need property guidance, architectural advisory, or contract details? Submit your enquiry below.
        </AppText>
      </View>

      {/* Property Context Banner (if navigated from details) */}
      {route.params?.propertyTitle || route.params?.propertyId ? (
        <View style={styles.contextCard}>
          <View style={styles.contextIconCircle}>
            <Icon name="building" size={18} color={colors.primary} />
          </View>
          <View style={styles.contextTextWrap}>
            <AppText variant="caption" color={colors.primary} style={styles.contextTag}>
              INQUIRING ABOUT
            </AppText>
            <AppText variant="label" color={colors.ink} numberOfLines={1}>
              {route.params.propertyTitle || `Property ID: ${route.params.propertyId}`}
            </AppText>
            {route.params.location ? (
              <AppText variant="caption" color={colors.muted} numberOfLines={1}>
                {route.params.location}
              </AppText>
            ) : null}
            {route.params.price ? (
              <AppText variant="caption" color={colors.primary} style={{ fontWeight: '700', marginTop: 2 }}>
                ₹{route.params.price.toLocaleString('en-IN')}{route.params.listingType === 'LEASE' ? ' (Lease)' : ' / month'}
              </AppText>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* Main Enquiry Form */}
      <Card style={styles.formCard}>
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
            <Icon name="mail" size={16} color={colors.primary} />
          </View>
          <AppText variant="h3" color={colors.ink} style={styles.sectionTitle}>
            Your Contact Information
          </AppText>
        </View>

        <TextField
          label="Your Full Name"
          required
          placeholder="e.g. Arun Kumar"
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
          label="Email Address"
          required
          placeholder="e.g. arun@gmail.com"
          keyboardType="email-address"
          autoCapitalize="none"
          value={form.email}
          onChangeText={t => {
            setForm(f => ({ ...f, email: t }));
            if (errors.email) setErrors(e => ({ ...e, email: undefined }));
          }}
          error={errors.email}
        />

        <TextField
          label="City / Preferred Location"
          required
          placeholder="e.g. Bengaluru, Coimbatore, Chennai"
          value={form.city}
          onChangeText={t => {
            setForm(f => ({ ...f, city: t }));
            if (errors.city) setErrors(e => ({ ...e, city: undefined }));
          }}
          error={errors.city}
        />

        {/* Property Type Selection Chips */}
        <AppText variant="label" color={colors.body} style={styles.fieldLabel}>
          Property Type <AppText color={colors.error}>*</AppText>
        </AppText>
        <View style={styles.topicRow}>
          {PROPERTY_TYPE_OPTIONS.map(pt => {
            const active = form.propertyType === pt;
            return (
              <Pressable
                key={pt}
                style={[styles.topicChip, active && styles.topicChipActive]}
                onPress={() => {
                  setForm(f => ({ ...f, propertyType: pt }));
                  if (errors.propertyType) setErrors(e => ({ ...e, propertyType: undefined }));
                }}>
                <AppText variant="caption" color={active ? colors.white : colors.body} style={styles.topicChipText}>
                  {pt}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        {errors.propertyType ? (
          <AppText variant="caption" color={colors.error} style={{ marginTop: -8, marginBottom: spacing.sm }}>
            {errors.propertyType}
          </AppText>
        ) : null}

        <TextField
          label="Monthly Budget (₹)"
          required
          placeholder="e.g. 25000"
          keyboardType="numeric"
          value={form.monthlyBudget}
          onChangeText={t => {
            const clean = t.replace(/\D/g, '');
            setForm(f => ({ ...f, monthlyBudget: clean }));
            if (errors.monthlyBudget) setErrors(e => ({ ...e, monthlyBudget: undefined }));
          }}
          error={errors.monthlyBudget}
        />

        <TextField
          label="Preferred Move-in Date"
          required
          placeholder="YYYY-MM-DD"
          pickerMode="date"
          value={form.moveInDate}
          onChangeText={t => {
            setForm(f => ({ ...f, moveInDate: t }));
            if (errors.moveInDate) setErrors(e => ({ ...e, moveInDate: undefined }));
          }}
          error={errors.moveInDate}
        />

        {/* Topic Selector Chips */}
        <AppText variant="label" color={colors.body} style={styles.fieldLabel}>
          Enquiry Purpose
        </AppText>
        <View style={styles.topicRow}>
          {TOPIC_PRESETS.map(top => {
            const active = form.topic === top;
            return (
              <Pressable
                key={top}
                style={[styles.topicChip, active && styles.topicChipActive]}
                onPress={() => setForm(f => ({ ...f, topic: top }))}>
                <AppText variant="caption" color={active ? colors.white : colors.body} style={styles.topicChipText}>
                  {top}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <TextField
          label="Detailed Message or Questions"
          required
          placeholder="Describe your requirements, preferred plot dimensions, or question..."
          multiline
          numberOfLines={4}
          value={form.message}
          onChangeText={t => {
            setForm(f => ({ ...f, message: t }));
            if (errors.message) setErrors(e => ({ ...e, message: undefined }));
          }}
          error={errors.message}
        />

        <Button
          label={submitting ? 'Submitting Message...' : 'Submit Enquiry'}
          loading={submitting}
          disabled={submitting}
          style={styles.submitBtn}
          onPress={handleSubmit}
        />
      </Card>

      {/* Immediate Phone Help Card */}
      <Card style={styles.callCard}>
        <View style={styles.callRow}>
          <View style={styles.callIconWrap}>
            <Icon name="phone" size={18} color={colors.primary} />
          </View>
          <View style={styles.callTextCol}>
            <AppText variant="label" color={colors.ink}>
              Need instant answers?
            </AppText>
            <AppText variant="caption" color={colors.muted}>
              Reach our customer desk directly during business hours.
            </AppText>
          </View>
          <Pressable
            style={styles.callNowBtn}
            onPress={handleCallSupport}
            accessibilityRole="button"
            accessibilityLabel="Call support phone directly">
            <AppText variant="caption" color={colors.white} style={styles.callNowText}>
              Call Us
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
  topicRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
    marginBottom: spacing.md,
  },
  topicChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.softBg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  topicChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  topicChipText: {
    fontWeight: '600',
    fontSize: 11,
  },
  submitBtn: {
    marginTop: spacing.md,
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
