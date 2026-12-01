import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { launchCamera, launchImageLibrary, type Asset } from 'react-native-image-picker';
import { sessionStore } from '../api/auth';
import { submitRentalProperty, uploadSubmissionMedia } from '../api/rent';
import { AppText, Button, Card, Icon, Screen, TextField } from '../components';
import { ENV } from '../config/env';
import { useSubmit } from '../hooks/useSubmit';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';
import { colors, radius, spacing } from '../theme';
import type { RentalSubmissionPayload, RentListingType } from '../types/api';
import { telUrl } from '../utils/links';
import { FieldErrors } from '../utils/validation';

const SIIPL_SUPPORT_PHONE = '+918660743112';

const RESIDENTIAL_TYPES = ['Apartment', 'Independent House', 'Villa'];
const BEDROOM_OPTIONS = ['1 BHK', '2 BHK', '3 BHK', '4+ BHK'];
const FURNISHING_OPTIONS = ['Unfurnished', 'Semi-Furnished', 'Fully Furnished'];
const TENANT_OPTIONS = ['Family', 'Bachelors', 'Company Lease', 'Any'];
const FACING_OPTIONS = ['East', 'North', 'West', 'South'];

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Route = RouteProp<RootStackParamList, 'RentalSubmit'>;

export function RentalSubmitScreen() {
  const nav = useNavigation<Nav>();
  const route = useRoute<Route>();
  const initialLookingFor = route.params?.initialLookingFor || route.params?.lookingFor || 'RENT';
  const [currentSession, setCurrentSession] = useState(sessionStore.getSession());
  useEffect(() => sessionStore.subscribe(setCurrentSession), []);
  const isOwner = currentSession?.user?.role === 'OWNER' || currentSession?.user?.role === 'ADMIN';

  const { width } = useWindowDimensions();
  // Calculate thumbnail size dynamically so exactly 3 columns fit on any screen without overflowing
  const thumbSize = Math.floor((width - spacing.lg * 2 - 32 - 16) / 3);

  // Pre-fill owner details from active session if logged in
  const [provider, setProvider] = useState({
    name: currentSession?.user?.name || '',
    phone: currentSession?.user?.phone ? currentSession.user.phone.replace(/\D/g, '').slice(-10) : '',
    email: currentSession?.user?.email || '',
    location: '',
    lookingFor: initialLookingFor as RentListingType,
  });

  const [prop, setProp] = useState({
    propertyType: 'Apartment',
    bedroomType: '2 BHK',
    noOfBedrooms: '2',
    noOfBathrooms: '2',
    furnishingType: 'Semi-Furnished',
    aboutProperty: '',
    description: '',
    area: '',
    city: 'Coimbatore',
    state: 'Tamil Nadu',
    pincode: '',
    preferredFor: 'Family',
    amenities: '',
    areaSqft: '',
    depositAmount: '',
    monthlyRent: '',
    depositDuration: '11 Months',
    availableFrom: '',
    availableUntil: '',
    facingDirection: 'East',
  });

  // Property photo URIs selected by owner
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [mediaUploadFailureCount, setMediaUploadFailureCount] = useState(0);

  const [errors, setErrors] = useState<FieldErrors>({});

  // Synchronize owner info if session changes
  useEffect(() => {
    return sessionStore.subscribe(session => {
      if (session?.user) {
        setProvider(p => ({
          ...p,
          name: p.name || session.user.name || '',
          phone: p.phone || session.user.phone || '',
          email: p.email || session.user.email || '',
        }));
      }
    });
  }, []);

  // Pick from Device Gallery / Photos
  const handlePickFromGallery = async () => {
    try {
      const result = await launchImageLibrary({
        mediaType: 'photo',
        selectionLimit: 5,
        quality: 0.8,
      });

      if (result.didCancel) return;
      if (result.errorCode) {
        Alert.alert('Gallery Error', `[${result.errorCode}] ${result.errorMessage || 'Failed to select image from gallery.'}`);
        return;
      }

      if (result.assets && result.assets.length > 0) {
        const newUris = (result.assets || [])
          .map((a: Asset) => a.uri)
          .filter((uri): uri is string => typeof uri === 'string' && uri.length > 0 && !imageUrls.includes(uri));

        if (newUris.length > 0) {
          setImageUrls(prev => [...prev, ...newUris]);
          if (errors.images) setErrors(e => ({ ...e, images: undefined }));
        }
      }
    } catch (err: any) {
      console.warn('Gallery picker error:', err);
      Alert.alert(
        'Unable to open photo library',
        (err && err.message) || 'Native module not initialized. Please rebuild the app (npm run android).'
      );
    }
  };

  // Take photo directly using device Camera
  const handleTakePhoto = async () => {
    try {
      if (Platform.OS === 'android') {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.CAMERA,
          {
            title: 'Camera Permission',
            message: 'Santhosh Infinity Infra needs access to your camera to take property photos.',
            buttonNeutral: 'Ask Me Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          }
        );
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert('Permission Denied', 'Camera permission is required to capture property photos.');
          return;
        }
      }

      const result = await launchCamera({
        mediaType: 'photo',
        quality: 0.8,
        saveToPhotos: true,
      });

      if (result.didCancel) return;
      if (result.errorCode) {
        Alert.alert('Camera Error', `[${result.errorCode}] ${result.errorMessage || 'Camera could not be opened.'}`);
        return;
      }

      if (result.assets && result.assets.length > 0 && result.assets[0].uri) {
        const capturedUri = result.assets[0].uri;
        setImageUrls(prev => [...prev, capturedUri]);
        if (errors.images) setErrors(e => ({ ...e, images: undefined }));
      }
    } catch (err: any) {
      console.warn('Camera error:', err);
      Alert.alert(
        'Camera operation could not be completed',
        (err && err.message) || 'Camera could not be launched.'
      );
    }
  };

  const handleRemoveImage = (indexToRemove: number) => {
    setImageUrls(prev => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const { status, errorMessage, submit, reset, submitting } = useSubmit(
    async (payload: RentalSubmissionPayload) => {
      const res = await submitRentalProperty(payload);

      // If owner provided photos and API returned propertyId & uploadToken, upload each media
      if (res && res.propertyId && imageUrls.length > 0) {
        let failures = 0;
        for (let i = 0; i < imageUrls.length; i++) {
          try {
            const uri = imageUrls[i];
            await uploadSubmissionMedia({
              propertyId: res.propertyId,
              isLease: payload.provider.lookingFor === 'LEASE',
              file: {
                uri,
                name: `property-photo-${i + 1}.jpg`,
                type: 'image/jpeg',
              },
              uploadToken: res.ownerUploadToken,
              mediaType: 'IMAGE',
              isPrimary: i === 0,
            });
          } catch {
            failures += 1;
          }
        }
        setMediaUploadFailureCount(failures);
      } else {
        setMediaUploadFailureCount(imageUrls.length);
      }

      return res;
    },
  );

  const validate = () => {
    const e: FieldErrors = {};
    if (!provider.name.trim()) e.providerName = 'Owner / Contact name is required';
    const cleanPhone = provider.phone.trim().replace(/\D/g, '').slice(-10);
    if (!cleanPhone || cleanPhone.length !== 10) {
      e.providerPhone = 'Enter a valid 10-digit mobile number';
    }
    if (provider.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(provider.email.trim())) {
      e.providerEmail = 'Enter a valid email address';
    }
    if (!prop.area.trim()) e.area = 'Area / Locality is required';
    if (!prop.city.trim()) e.city = 'City is required';
    if (!prop.state.trim()) e.state = 'State is required';

    if (provider.lookingFor === 'RENT') {
      if (!prop.monthlyRent.trim() || isNaN(Number(prop.monthlyRent)) || Number(prop.monthlyRent) <= 0) {
        e.monthlyRent = 'Enter valid expected monthly rent';
      }
    } else {
      if (!prop.depositAmount.trim() || isNaN(Number(prop.depositAmount)) || Number(prop.depositAmount) <= 0) {
        e.depositAmount = 'Enter valid lease deposit amount';
      }
    }

    if (imageUrls.length === 0) {
      e.images = 'Please attach at least one property photo';
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    const payload: RentalSubmissionPayload = {
      provider: {
        name: provider.name.trim(),
        phone: provider.phone.trim(),
        email: provider.email.trim(),
        location: provider.location.trim() || prop.city.trim(),
        lookingFor: provider.lookingFor,
      },
      property: {
        propertyType: prop.propertyType,
        bedroomType: prop.bedroomType,
        noOfBedrooms: prop.noOfBedrooms ? Number(prop.noOfBedrooms) : null,
        noOfBathrooms: prop.noOfBathrooms ? Number(prop.noOfBathrooms) : null,
        furnishingType: prop.furnishingType,
        aboutProperty: prop.aboutProperty.trim() || `${prop.bedroomType} ${prop.propertyType} in ${prop.area}`,
        description: prop.description.trim(),
        area: prop.area.trim(),
        city: prop.city.trim(),
        state: prop.state.trim() || 'Tamil Nadu',
        pincode: prop.pincode.trim() || undefined,
        preferredFor: prop.preferredFor,
        amenities: prop.amenities.trim(),
        areaSqft: prop.areaSqft ? Number(prop.areaSqft) : null,
        depositAmount: prop.depositAmount ? Number(prop.depositAmount) : null,
        monthlyRent: prop.monthlyRent ? Number(prop.monthlyRent) : null,
        depositDuration: prop.depositDuration.trim(),
        availableFrom: prop.availableFrom,
        availableUntil: prop.availableUntil,
        facingDirection: prop.facingDirection,
      },
    };

    await submit(payload);
  };

  const handleCallSupport = () => {
    Linking.openURL(telUrl(SIIPL_SUPPORT_PHONE)).catch(() => {});
  };

  if (!isOwner) {
    return (
      <Screen>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl }}>
          <View style={{
            width: 70,
            height: 70,
            borderRadius: 35,
            backgroundColor: '#FEE2E2',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: spacing.md,
          }}>
            <Icon name="shield" size={36} color={colors.primary} />
          </View>
          <AppText variant="h2" color={colors.ink} align="center" style={{ marginBottom: spacing.xs, fontWeight: '800' }}>
            Property Owner Access Only
          </AppText>
          <AppText variant="body" color={colors.muted} align="center" style={{ lineHeight: 20, marginBottom: spacing.lg }}>
            Only verified Property Owners can list properties for Rent or Lease. Regular customer accounts cannot list properties.
          </AppText>
          <Button
            label="Log In as Property Owner"
            variant="primary"
            onPress={() => nav.navigate('OwnerLogin', { returnScreen: 'RentalSubmit' })}
            style={{ width: '100%', maxWidth: 280 }}
          />
          <Button
            label="Back to Dashboard"
            variant="ghost"
            onPress={() => nav.navigate('Tabs', { screen: 'DashboardTab' })}
            style={{ marginTop: spacing.sm }}
          />
        </View>
      </Screen>
    );
  }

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
            Property Submitted Successfully!
          </AppText>
          <AppText color={colors.body} align="center" style={styles.successSub}>
            {mediaUploadFailureCount > 0
              ? `Your ${provider.lookingFor === 'RENT' ? 'rental' : 'lease'} property details were submitted successfully, but ${mediaUploadFailureCount} photo${mediaUploadFailureCount === 1 ? '' : 's'} could not be uploaded. Contact property support to attach them.`
              : imageUrls.length > 0
                ? `Your ${provider.lookingFor === 'RENT' ? 'rental' : 'lease'} property details and photos have been received. Our property verification desk will inspect your submission before publishing it live.`
                : `Your ${provider.lookingFor === 'RENT' ? 'rental' : 'lease'} property details have been submitted successfully. Our property verification desk will inspect your submission before publishing it live.`}
          </AppText>
          <View style={styles.summaryPill}>
            <AppText variant="caption" color={colors.muted}>
              Property: {prop.bedroomType} {prop.propertyType} in {prop.area}, {prop.city}{prop.state ? `, ${prop.state}` : ''}
            </AppText>
          </View>
          <Button
            label="Post Another Property"
            variant="secondary"
            onPress={() => {
              reset();
              setImageUrls([]);
              setMediaUploadFailureCount(0);
            }}
          />
        </Card>
      </Screen>
    );
  }

  const isRent = provider.lookingFor === 'RENT';

  return (
    <Screen keyboardAware>
      {/* Screen Header */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandDot} />
          <AppText variant="caption" color={colors.primary} style={styles.brandSubtitle}>
            OWNER INTAKE DESK
          </AppText>
        </View>
        <AppText variant="h1" color={colors.ink} style={styles.headerTitle}>
          List Rental or Lease
        </AppText>
        <AppText variant="body" color={colors.muted} style={styles.headerSubtitle}>
          Connect with vetted tenants and corporate leases with zero commission.
        </AppText>
      </View>

      {/* Listing Type Switcher (RENT vs LEASE) */}
      <View style={styles.typeSelectorRow}>
        <Pressable
          style={[styles.typeOption, isRent && styles.typeOptionActive]}
          onPress={() => setProvider(p => ({ ...p, lookingFor: 'RENT' }))}
          accessibilityRole="button"
          accessibilityLabel="Post for Monthly Rent">
          <Icon name="key" size={18} color={isRent ? colors.white : colors.body} />
          <AppText variant="label" color={isRent ? colors.white : colors.ink} style={styles.typeOptionText}>
            Monthly Rent
          </AppText>
        </Pressable>

        <Pressable
          style={[styles.typeOption, !isRent && styles.typeOptionActive]}
          onPress={() => setProvider(p => ({ ...p, lookingFor: 'LEASE' }))}
          accessibilityRole="button"
          accessibilityLabel="Post for Long-term Lease">
          <Icon name="fileText" size={18} color={!isRent ? colors.white : colors.body} />
          <AppText variant="label" color={!isRent ? colors.white : colors.ink} style={styles.typeOptionText}>
            Long-term Lease
          </AppText>
        </Pressable>
      </View>

      {/* Backend Status / Notice */}
      {!ENV.FEATURES.RENTAL_SUBMISSION ? (
        <View style={styles.noticeBox}>
          <Icon name="shield" size={18} color={colors.primary} />
          <View style={styles.noticeTextCol}>
            <AppText variant="label" color={colors.ink} style={styles.noticeHeading}>
              Direct Submission Under Verification
            </AppText>
            <AppText variant="caption" color={colors.body} style={styles.noticeDesc}>
              Direct database insertions are currently review-gated. You can complete this intake form or call our property management desk directly for instant assistance.
            </AppText>
            <Pressable
              style={styles.deskCallLink}
              onPress={handleCallSupport}
              accessibilityRole="button">
              <Icon name="phone" size={13} color={colors.primary} />
              <AppText variant="caption" color={colors.primary} style={styles.deskCallText}>
                Call Desk: +91 86607 43112
              </AppText>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Error Banner */}
      {errorMessage ? (
        <View style={styles.errorBox}>
          <Icon name="alert" size={18} color={colors.error} />
          <AppText variant="caption" color={colors.error} style={styles.errorText}>
            {errorMessage}
          </AppText>
        </View>
      ) : null}

      {/* Form Section 1: Owner Information */}
      <Card style={styles.formCard}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionIconWrap}>
            <Icon name="phone" size={16} color={colors.primary} />
          </View>
          <AppText variant="h3" color={colors.ink} style={styles.sectionTitle}>
            1. Owner & Contact Information
          </AppText>
        </View>

        <TextField
          label="Owner Full Name"
          required
          placeholder="e.g. Ramesh Kumar"
          value={provider.name}
          onChangeText={t => {
            setProvider(p => ({ ...p, name: t }));
            if (errors.providerName) setErrors(e => ({ ...e, providerName: undefined }));
          }}
          error={errors.providerName}
        />

        <TextField
          label="Mobile Phone Number"
          required
          placeholder="10-digit number"
          keyboardType="phone-pad"
          maxLength={10}
          value={provider.phone}
          onChangeText={t => {
            setProvider(p => ({ ...p, phone: t.replace(/\D/g, '').slice(0, 10) }));
            if (errors.providerPhone) setErrors(e => ({ ...e, providerPhone: undefined }));
          }}
          error={errors.providerPhone}
        />

        <TextField
          label="Email Address"
          placeholder="owner@example.com"
          keyboardType="email-address"
          value={provider.email}
          onChangeText={t => {
            setProvider(p => ({ ...p, email: t }));
            if (errors.providerEmail) setErrors(e => ({ ...e, providerEmail: undefined }));
          }}
          error={errors.providerEmail}
        />
      </Card>

      {/* Form Section 2: Property Specifications */}
      <Card style={styles.formCard}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionIconWrap}>
            <Icon name="building" size={16} color={colors.primary} />
          </View>
          <AppText variant="h3" color={colors.ink} style={styles.sectionTitle}>
            2. Property Specifications
          </AppText>
        </View>

        <AppText variant="label" color={colors.body} style={styles.fieldLabel}>
          Property Category
        </AppText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
          {RESIDENTIAL_TYPES.map(type => {
            const active = prop.propertyType === type;
            return (
              <Pressable
                key={type}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setProp(p => ({ ...p, propertyType: type }))}>
                <AppText variant="caption" color={active ? colors.white : colors.body} style={styles.chipText}>
                  {type}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        <AppText variant="label" color={colors.body} style={styles.fieldLabel}>
          Configuration / Bedrooms
        </AppText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
          {BEDROOM_OPTIONS.map(bhk => {
            const active = prop.bedroomType === bhk;
            return (
              <Pressable
                key={bhk}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => {
                  const num = bhk.charAt(0);
                  setProp(p => ({ ...p, bedroomType: bhk, noOfBedrooms: num }));
                }}>
                <AppText variant="caption" color={active ? colors.white : colors.body} style={styles.chipText}>
                  {bhk}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        <AppText variant="label" color={colors.body} style={styles.fieldLabel}>
          Furnishing Status
        </AppText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
          {FURNISHING_OPTIONS.map(furn => {
            const active = prop.furnishingType === furn;
            return (
              <Pressable
                key={furn}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setProp(p => ({ ...p, furnishingType: furn }))}>
                <AppText variant="caption" color={active ? colors.white : colors.body} style={styles.chipText}>
                  {furn}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Area, City, State & Location */}
        <TextField
          label="Area / Locality"
          required
          placeholder="e.g. Gandhipuram, HSR Layout, Indiranagar"
          value={prop.area}
          onChangeText={t => {
            setProp(p => ({ ...p, area: t }));
            if (errors.area) setErrors(e => ({ ...e, area: undefined }));
          }}
          error={errors.area}
        />

        <TextField
          label="City"
          required
          placeholder="e.g. Coimbatore, Bengaluru, Chennai"
          value={prop.city}
          onChangeText={t => {
            setProp(p => ({ ...p, city: t }));
            if (errors.city) setErrors(e => ({ ...e, city: undefined }));
          }}
          error={errors.city}
        />

        <TextField
          label="State"
          required
          placeholder="e.g. Tamil Nadu, Karnataka, Kerala"
          value={prop.state}
          onChangeText={t => {
            setProp(p => ({ ...p, state: t }));
            if (errors.state) setErrors(e => ({ ...e, state: undefined }));
          }}
          error={errors.state}
        />

        <TextField
          label="Pincode"
          placeholder="e.g. 641012"
          keyboardType="numeric"
          maxLength={6}
          value={prop.pincode}
          onChangeText={t => setProp(p => ({ ...p, pincode: t.replace(/\D/g, '').slice(0, 6) }))}
        />

        <TextField
          label="Built-up / Carpet Area (Sq.Ft)"
          placeholder="e.g. 1200"
          keyboardType="numeric"
          value={prop.areaSqft}
          onChangeText={t => setProp(p => ({ ...p, areaSqft: t.replace(/\D/g, '') }))}
        />

        {/* Tenant Preference */}
        <AppText variant="label" color={colors.body} style={styles.fieldLabel}>
          Preferred Tenant
        </AppText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
          {TENANT_OPTIONS.map(opt => {
            const active = prop.preferredFor === opt;
            return (
              <Pressable
                key={opt}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setProp(p => ({ ...p, preferredFor: opt }))}>
                <AppText variant="caption" color={active ? colors.white : colors.body} style={styles.chipText}>
                  {opt}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        <AppText variant="label" color={colors.body} style={styles.fieldLabel}>
          Facing Direction
        </AppText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
          {FACING_OPTIONS.map(face => {
            const active = prop.facingDirection === face;
            return (
              <Pressable
                key={face}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setProp(p => ({ ...p, facingDirection: face }))}>
                <AppText variant="caption" color={active ? colors.white : colors.body} style={styles.chipText}>
                  {face}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      </Card>

      {/* Form Section 3: Pricing & Terms */}
      <Card style={styles.formCard}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionIconWrap}>
            <Icon name="calculator" size={16} color={colors.primary} />
          </View>
          <AppText variant="h3" color={colors.ink} style={styles.sectionTitle}>
            3. Pricing & Terms ({isRent ? 'Rent' : 'Lease'})
          </AppText>
        </View>

        {isRent ? (
          <>
            <TextField
              label="Expected Monthly Rent (₹)"
              required
              placeholder="e.g. 25000"
              keyboardType="numeric"
              value={prop.monthlyRent}
              onChangeText={t => {
                setProp(p => ({ ...p, monthlyRent: t.replace(/\D/g, '') }));
                if (errors.monthlyRent) setErrors(e => ({ ...e, monthlyRent: undefined }));
              }}
              error={errors.monthlyRent}
            />

            <TextField
              label="Security Deposit (₹)"
              placeholder="e.g. 100000"
              keyboardType="numeric"
              value={prop.depositAmount}
              onChangeText={t => setProp(p => ({ ...p, depositAmount: t.replace(/\D/g, '') }))}
            />

            <TextField
              label="Deposit Duration"
              placeholder="e.g. 3 months, 6 months"
              value={prop.depositDuration}
              onChangeText={t => setProp(p => ({ ...p, depositDuration: t }))}
            />
          </>
        ) : (
          <>
            <TextField
              label="Total Long-term Lease Deposit (₹)"
              required
              placeholder="e.g. 900000"
              keyboardType="numeric"
              value={prop.depositAmount}
              onChangeText={t => {
                setProp(p => ({ ...p, depositAmount: t.replace(/\D/g, '') }));
                if (errors.depositAmount) setErrors(e => ({ ...e, depositAmount: undefined }));
              }}
              error={errors.depositAmount}
            />

            <TextField
              label="Lease Agreement Duration"
              placeholder="e.g. 3 Years or 5 Years"
              value={prop.depositDuration}
              onChangeText={t => setProp(p => ({ ...p, depositDuration: t }))}
            />
          </>
        )}

        <TextField
          label="Amenities (comma separated)"
          placeholder="e.g. Lift, Covered Car Parking, 24/7 Security, Power Backup"
          value={prop.amenities}
          onChangeText={t => setProp(p => ({ ...p, amenities: t }))}
        />

        <TextField
          label="Description / Special Highlights"
          placeholder="Mention floor number, nearby landmarks, metro access..."
          multiline
          numberOfLines={3}
          value={prop.description}
          onChangeText={t => setProp(p => ({ ...p, description: t }))}
        />
      </Card>

      {/* Form Section 4: Property Photos & Media (Important Owner Image Upload) */}
      <Card style={styles.formCard}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionIconWrap}>
            <Icon name="camera" size={16} color={colors.primary} />
          </View>
          <AppText variant="h3" color={colors.ink} style={styles.sectionTitle}>
            4. Property Photos & Images (Required)
          </AppText>
        </View>

        <AppText variant="caption" color={colors.muted} style={styles.mediaHelpText}>
          Upload high quality property images from your phone gallery or take new photos with camera. The first image will be set as the Primary Hero Photo.
        </AppText>

        {/* Direct Upload Options: Gallery & Camera Buttons */}
        <View style={styles.uploadActionsRow}>
          <Pressable
            style={styles.uploadActionBtn}
            onPress={handlePickFromGallery}
            accessibilityRole="button"
            accessibilityLabel="Choose photos from gallery">
            <View style={styles.uploadIconCircle}>
              <Icon name="image" size={20} color={colors.primary} />
            </View>
            <View style={styles.uploadActionTextWrap}>
              <AppText variant="label" color={colors.ink} style={styles.uploadActionTitle}>
                Upload from Gallery
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                Select multiple photos
              </AppText>
            </View>
          </Pressable>

          <Pressable
            style={styles.uploadActionBtn}
            onPress={handleTakePhoto}
            accessibilityRole="button"
            accessibilityLabel="Take a photo with camera">
            <View style={styles.uploadIconCircle}>
              <Icon name="camera" size={20} color={colors.primary} />
            </View>
            <View style={styles.uploadActionTextWrap}>
              <AppText variant="label" color={colors.ink} style={styles.uploadActionTitle}>
                Take Photo
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                Open device camera
              </AppText>
            </View>
          </Pressable>
        </View>

        {errors.images && (
          <AppText variant="caption" color={colors.error} style={styles.uploadErrorText}>
            {errors.images}
          </AppText>
        )}

        {/* Selected Photos Thumbnails List */}
        {imageUrls.length > 0 ? (
          <View>
            <View style={styles.photosCountRow}>
              <AppText variant="caption" color={colors.body} style={{ fontWeight: '700' }}>
                Attached Photos ({imageUrls.length})
              </AppText>
              <Pressable onPress={handlePickFromGallery}>
                <AppText variant="caption" color={colors.primary} style={{ fontWeight: '700' }}>
                  + Add More
                </AppText>
              </Pressable>
            </View>
            <View style={styles.photoThumbGrid}>
              {imageUrls.map((uri, idx) => (
                <View
                  key={`img-${idx}`}
                  style={[
                    styles.photoThumbCard,
                    thumbSize > 0 ? { width: thumbSize, height: thumbSize } : null,
                  ]}>
                  <Image source={{ uri }} style={styles.photoThumbImg} resizeMode="cover" />
                  {idx === 0 && (
                    <View style={styles.primaryBadge}>
                      <AppText style={styles.primaryBadgeText}>PRIMARY</AppText>
                    </View>
                  )}
                  <Pressable
                    style={styles.removePhotoBtn}
                    onPress={() => handleRemoveImage(idx)}
                    accessibilityRole="button"
                    accessibilityLabel="Remove photo">
                    <Icon name="x" size={14} color="#FFFFFF" strokeWidth={2.5} />
                  </Pressable>
                </View>
              ))}
            </View>
          </View>
        ) : (
          <Pressable style={styles.noPhotosBox} onPress={handlePickFromGallery}>
            <View style={styles.noPhotosIconCircle}>
              <Icon name="camera" size={28} color={colors.primary} />
            </View>
            <AppText variant="body" color={colors.ink} style={{ fontWeight: '700', marginTop: 8 }}>
              No photos attached yet
            </AppText>
            <AppText variant="caption" color={colors.muted} style={{ marginTop: 4, textAlign: 'center' }}>
              Tap here or use the buttons above to upload photos from your phone gallery or camera.
            </AppText>
          </Pressable>
        )}
      </Card>

      {/* Final Submit Action */}
      <Button
        label={submitting ? 'Submitting Property & Photos...' : `Submit ${isRent ? 'Rental' : 'Lease'} Property`}
        loading={submitting}
        disabled={submitting}
        style={styles.submitBtn}
        onPress={handleSubmit}
      />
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
  typeSelectorRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  typeOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.softBg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    gap: 8,
  },
  typeOptionActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  typeOptionText: {
    fontWeight: '700',
    fontSize: 13,
  },
  noticeBox: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.lg,
    marginBottom: spacing.lg,
  },
  noticeTextCol: {
    flex: 1,
  },
  noticeHeading: {
    fontWeight: '800',
    fontSize: 13,
    marginBottom: 2,
  },
  noticeDesc: {
    lineHeight: 18,
    fontSize: 12,
  },
  deskCallLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  deskCallText: {
    fontWeight: '700',
    fontSize: 12,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: colors.error,
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.md,
  },
  errorText: {
    flex: 1,
    fontWeight: '600',
    fontSize: 12,
  },
  formCard: {
    padding: spacing.lg,
    borderRadius: radius.lg,
    marginBottom: spacing.lg,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: spacing.md,
  },
  sectionIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  chipsScroll: {
    gap: spacing.sm,
    paddingVertical: 2,
    marginBottom: spacing.sm,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.softBg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  flexChip: {
    flexGrow: 1,
    minWidth: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontWeight: '600',
    fontSize: 12,
  },
  dualFieldRow: {
    marginBottom: spacing.xs,
  },
  dualCol: {
    flex: 1,
  },
  mediaHelpText: {
    lineHeight: 18,
    marginBottom: spacing.md,
  },
  uploadActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  uploadActionBtn: {
    flex: 1,
    minWidth: 140,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.cardBg,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: radius.md,
    padding: spacing.sm,
    elevation: 1,
  },
  uploadIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FDF2F2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  uploadActionTextWrap: {
    flex: 1,
  },
  uploadActionTitle: {
    fontWeight: '700',
    fontSize: 12,
  },
  uploadErrorText: {
    marginBottom: spacing.sm,
    fontWeight: '600',
  },
  photoThumbGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: spacing.xs,
  },
  photoThumbCard: {
    minWidth: 80,
    borderRadius: radius.md,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: colors.softBg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  photoThumbImg: {
    width: '100%',
    height: '100%',
  },
  primaryBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    backgroundColor: '#D97706',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  primaryBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  removePhotoBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photosCountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  noPhotosBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: radius.md,
    padding: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  noPhotosIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#FDF2F2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  submitBtn: {
    marginBottom: spacing.xxxl,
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
