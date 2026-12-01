import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { createProperty } from '../api/properties';
import { AppText, Button, Card, Icon, Screen, TextField } from '../components';
import { ENV } from '../config/env';
import { useSubmit } from '../hooks/useSubmit';
import { colors, radius, spacing } from '../theme';
import type { CreatePropertyPayload } from '../types/api';
import { FieldErrors } from '../utils/validation';

export function SellPropertyScreen() {
  const [form, setForm] = useState({
    title: '',
    propertyType: 'HOUSE',
    location: '',
    city: '',
    price: '',
    areaSqft: '',
    bedrooms: '',
    bathrooms: '',
    description: '',
    amenities: '',
    sellerName: '',
    sellerPhone: '',
    sellerEmail: '',
  });

  const [errors, setErrors] = useState<FieldErrors>({});

  const { status, errorMessage, submit, reset, submitting } = useSubmit(
    async (payload: CreatePropertyPayload) => {
      return createProperty(payload);
    },
  );

  const validate = () => {
    const e: FieldErrors = {};
    if (!form.title.trim()) e.title = 'Property title is required';
    if (!form.location.trim()) e.location = 'Location / area is required';
    if (!form.city.trim()) e.city = 'City is required';
    if (!form.price || isNaN(Number(form.price)) || Number(form.price) <= 0) {
      e.price = 'Enter a valid expected price';
    }
    if (!form.areaSqft || isNaN(Number(form.areaSqft)) || Number(form.areaSqft) <= 0) {
      e.areaSqft = 'Enter a valid area in sq.ft';
    }
    if (!form.sellerName.trim()) e.sellerName = 'Your name is required';
    if (!form.sellerPhone.trim() || !/^[0-9]{10}$/.test(form.sellerPhone.trim())) {
      e.sellerPhone = 'Enter a valid 10-digit phone number';
    }
    if (form.sellerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.sellerEmail.trim())) {
      e.sellerEmail = 'Enter a valid email address';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    const payload: CreatePropertyPayload = {
      listingType: 'SELL',
      propertyType: form.propertyType,
      title: form.title.trim(),
      location: form.location.trim(),
      city: form.city.trim(),
      price: Number(form.price),
      areaSqft: Number(form.areaSqft),
      bedrooms: form.bedrooms ? Number(form.bedrooms) : null,
      bathrooms: form.bathrooms ? Number(form.bathrooms) : null,
      description: form.description.trim(),
      amenities: form.amenities.trim(),
      sellerName: form.sellerName.trim(),
      sellerPhone: form.sellerPhone.trim(),
      sellerEmail: form.sellerEmail.trim(),
      status: 'PENDING',
      featured: false,
    };

    await submit(payload);
  };

  if (status === 'success') {
    return (
      <Screen>
        <Card style={styles.successCard}>
          <View style={styles.iconCircle}>
            <Icon name="check" size={32} color={colors.success} />
          </View>
          <AppText variant="h2" color={colors.primary} align="center">
            Listing Submitted for Review!
          </AppText>
          <AppText color={colors.body} align="center" style={styles.successSub}>
            Your property details have been recorded. To protect buyers, our team verifies ownership and documents before publishing your listing live on the marketplace.
          </AppText>
          <Button
            label="Post Another Property"
            variant="secondary"
            onPress={() => {
              reset();
              setForm({
                title: '',
                propertyType: 'HOUSE',
                location: '',
                city: '',
                price: '',
                areaSqft: '',
                bedrooms: '',
                bathrooms: '',
                description: '',
                amenities: '',
                sellerName: '',
                sellerPhone: '',
                sellerEmail: '',
              });
            }}
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen keyboardAware>
      <View style={styles.header}>
        <AppText variant="h1" color={colors.primary}>
          List Your Property
        </AppText>
        <AppText variant="body" color={colors.muted} style={styles.subTitle}>
          Reach thousands of genuine buyers across South India. Verified listings sell faster with zero middleman commissions.
        </AppText>
      </View>

      <Card style={styles.formCard}>
        {errorMessage ? (
          <View style={styles.errorBox}>
            <Icon name="alert" size={18} color={colors.error} />
            <AppText variant="caption" color={colors.error} style={styles.errorText}>
              {errorMessage}
            </AppText>
          </View>
        ) : null}

        {/* Missing backend media field note */}
        {!ENV.FEATURES.PROPERTY_MEDIA_UPLOAD ? (
          <View style={styles.noticeBox}>
            <Icon name="shield" size={16} color={colors.gold} />
            <AppText variant="caption" color={colors.body} style={styles.noticeText}>
              Basic details will be submitted for verification. Document and photo uploads will be handled directly by our property manager.
            </AppText>
          </View>
        ) : null}

        <AppText variant="h3" color={colors.primary} style={styles.sectionTitle}>
          1. Property Information
        </AppText>

        <TextField
          label="Property Title"
          required
          placeholder="e.g. 3 BHK Luxury Duplex Villa with Garden"
          value={form.title}
          onChangeText={t => {
            setForm(f => ({ ...f, title: t }));
            if (errors.title) setErrors(e => ({ ...e, title: undefined }));
          }}
          error={errors.title}
        />

        <TextField
          label="Property Type"
          required
          placeholder="PLOT, HOUSE, or APARTMENT"
          value={form.propertyType}
          onChangeText={t => setForm(f => ({ ...f, propertyType: t.toUpperCase() }))}
        />

        <TextField
          label="Location / Neighborhood"
          required
          placeholder="e.g. Sarjapur Road"
          value={form.location}
          onChangeText={t => {
            setForm(f => ({ ...f, location: t }));
            if (errors.location) setErrors(e => ({ ...e, location: undefined }));
          }}
          error={errors.location}
        />

        <TextField
          label="City"
          required
          placeholder="e.g. Bengaluru"
          value={form.city}
          onChangeText={t => {
            setForm(f => ({ ...f, city: t }));
            if (errors.city) setErrors(e => ({ ...e, city: undefined }));
          }}
          error={errors.city}
        />

        <TextField
          label="Expected Price (in ₹)"
          required
          placeholder="e.g. 8500000"
          keyboardType="numeric"
          value={form.price}
          onChangeText={t => {
            setForm(f => ({ ...f, price: t.replace(/\D/g, '') }));
            if (errors.price) setErrors(e => ({ ...e, price: undefined }));
          }}
          error={errors.price}
        />

        <TextField
          label="Built-up Area (Sq.Ft)"
          required
          placeholder="e.g. 2400"
          keyboardType="numeric"
          value={form.areaSqft}
          onChangeText={t => {
            setForm(f => ({ ...f, areaSqft: t.replace(/\D/g, '') }));
            if (errors.areaSqft) setErrors(e => ({ ...e, areaSqft: undefined }));
          }}
          error={errors.areaSqft}
        />

        <View style={styles.row}>
          <View style={styles.flex}>
            <TextField
              label="Bedrooms (BHK)"
              placeholder="e.g. 3"
              keyboardType="numeric"
              value={form.bedrooms}
              onChangeText={t => setForm(f => ({ ...f, bedrooms: t.replace(/\D/g, '') }))}
            />
          </View>
          <View style={styles.hGap} />
          <View style={styles.flex}>
            <TextField
              label="Bathrooms"
              placeholder="e.g. 3"
              keyboardType="numeric"
              value={form.bathrooms}
              onChangeText={t => setForm(f => ({ ...f, bathrooms: t.replace(/\D/g, '') }))}
            />
          </View>
        </View>

        <TextField
          label="Key Amenities"
          placeholder="e.g. Solar Power, Gated Security, Rainwater Harvesting"
          value={form.amenities}
          onChangeText={t => setForm(f => ({ ...f, amenities: t }))}
        />

        <TextField
          label="Description"
          placeholder="Highlight positive aspects, road access, and clear paperwork..."
          multiline
          numberOfLines={3}
          value={form.description}
          onChangeText={t => setForm(f => ({ ...f, description: t }))}
        />

        <AppText variant="h3" color={colors.primary} style={styles.sectionTitle}>
          2. Seller Contact Details
        </AppText>

        <TextField
          label="Seller Full Name"
          required
          placeholder="e.g. Priya Sharma"
          value={form.sellerName}
          onChangeText={t => {
            setForm(f => ({ ...f, sellerName: t }));
            if (errors.sellerName) setErrors(e => ({ ...e, sellerName: undefined }));
          }}
          error={errors.sellerName}
        />

        <TextField
          label="Mobile Phone Number"
          required
          placeholder="10-digit mobile number"
          keyboardType="phone-pad"
          maxLength={10}
          value={form.sellerPhone}
          onChangeText={t => {
            setForm(f => ({ ...f, sellerPhone: t.replace(/\D/g, '') }));
            if (errors.sellerPhone) setErrors(e => ({ ...e, sellerPhone: undefined }));
          }}
          error={errors.sellerPhone}
        />

        <TextField
          label="Email Address"
          placeholder="Optional for buyer updates"
          keyboardType="email-address"
          autoCapitalize="none"
          value={form.sellerEmail}
          onChangeText={t => {
            setForm(f => ({ ...f, sellerEmail: t }));
            if (errors.sellerEmail) setErrors(e => ({ ...e, sellerEmail: undefined }));
          }}
          error={errors.sellerEmail}
        />

        <Button
          label={submitting ? 'Submitting Property...' : 'Submit Property for Review'}
          disabled={submitting}
          onPress={handleSubmit}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hGap: { width: spacing.md },
  row: { flexDirection: 'row' },
  header: { marginBottom: spacing.lg },
  subTitle: { marginTop: spacing.xs },
  formCard: { marginBottom: spacing.xxl },
  sectionTitle: { marginTop: spacing.md, marginBottom: spacing.md },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
    backgroundColor: colors.errorBg,
    borderRadius: radius.md,
    marginBottom: spacing.md,
  },
  errorText: { flex: 1 },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
    backgroundColor: colors.softBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    marginBottom: spacing.md,
  },
  noticeText: { flex: 1 },
  successCard: {
    padding: spacing.xl,
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  iconCircle: {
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
    marginBottom: spacing.xl,
    lineHeight: 22,
  },
});
