/**
 * Frontend dropdown options, Indian states/cities catalog, and strict
 * field + file validations for the Unified Properties workflow.
 */

export const UNIFIED_LOOKING_FOR_OPTIONS = [
  { label: 'Rent', value: 'RENT' },
  { label: 'Lease', value: 'LEASE' },
] as const;

export const UNIFIED_PROPERTY_TYPES = [
  'House',
  'Apartment',
  'Independent House',
  'Villa',
  'Flat',
  'Studio',
  'Other',
] as const;

export const UNIFIED_BEDROOM_TYPES = [
  '1RK',
  '1BHK',
  '2BHK',
  '3BHK',
  '4BHK',
  '5BHK',
  '5BHK+',
  'Studio',
  'Other',
] as const;

export const UNIFIED_FURNISHING_TYPES = [
  'Unfurnished',
  'Semi Furnished',
  'Fully Furnished',
] as const;

export const UNIFIED_FACING_DIRECTIONS = [
  'North',
  'South',
  'East',
  'West',
  'North-East',
  'North-West',
  'South-East',
  'South-West',
] as const;

export const UNIFIED_PREFERRED_FOR = [
  'Family',
  'Girls',
  'Boys',
  'Working Professionals',
  'Students',
  'Anyone',
] as const;

export const UNIFIED_YES_NO = ['Yes', 'No'] as const;

export const UNIFIED_WATER_SUPPLY_TYPES = [
  'Corporation',
  'Borewell',
  'Both',
] as const;

export const UNIFIED_FLOOR_NUMBERS = [
  'Ground Floor',
  '1st Floor',
  '2nd Floor',
  '3rd Floor',
  '4th Floor',
  '5th Floor',
  '6th Floor',
] as const;

export const UNIFIED_OCCUPANCY_STATUSES = ['AVAILABLE', 'OCCUPIED'] as const;

export const UNIFIED_VISIT_STATUSES = ['YET_TO_VISIT', 'VISITED'] as const;

export const UNIFIED_AMENITY_PRESETS = [
  'Lift / Elevator',
  'Car Parking',
  'Bike Parking',
  '24x7 Water Supply',
  'Power Backup',
  'Security',
  'CCTV',
  'Gated Community',
  'Gym',
  'Swimming Pool',
  "Children's Play Area",
  'Garden',
  'Clubhouse',
  'Wi-Fi',
  'Air Conditioning',
  'Modular Kitchen',
  'Wardrobe',
  'Balcony',
  'Attached Bathroom',
  'Washing Machine',
  'Refrigerator',
  'Water Heater',
  'RO Water Purifier',
  'Intercom',
  'Fire Safety',
  'Visitor Parking',
  'Housekeeping',
  'Rainwater Harvesting',
  'Solar Water Heater',
  'Pet Friendly',
] as const;

export const INDIAN_STATES_AND_CITIES: Record<string, string[]> = {
  'Andhra Pradesh': ['Visakhapatnam', 'Vijayawada', 'Guntur', 'Nellore', 'Kurnool', 'Tirupati', 'Rajahmundry', 'Kakinada'],
  'Arunachal Pradesh': ['Itanagar', 'Naharlagun', 'Pasighat', 'Tawang'],
  'Assam': ['Guwahati', 'Silchar', 'Dibrugarh', 'Jorhat', 'Nagaon', 'Tinsukia'],
  'Bihar': ['Patna', 'Gaya', 'Bhagalpur', 'Muzaffarpur', 'Purnia', 'Darbhanga'],
  'Chandigarh': ['Chandigarh'],
  'Chhattisgarh': ['Raipur', 'Bhilai', 'Bilaspur', 'Korba', 'Durg'],
  'Delhi': ['New Delhi', 'North Delhi', 'South Delhi', 'East Delhi', 'West Delhi', 'Dwarka', 'Rohini'],
  'Goa': ['Panaji', 'Margao', 'Vasco da Gama', 'Mapusa', 'Ponda'],
  'Gujarat': ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot', 'Bhavnagar', 'Jamnagar', 'Gandhinagar'],
  'Haryana': ['Gurugram', 'Faridabad', 'Panipat', 'Ambala', 'Karnal', 'Hisar', 'Rohtak', 'Panchkula'],
  'Himachal Pradesh': ['Shimla', 'Dharamshala', 'Solan', 'Mandi', 'Kullu', 'Manali'],
  'Jammu and Kashmir': ['Srinagar', 'Jammu', 'Anantnag', 'Udhampur'],
  'Jharkhand': ['Ranchi', 'Jamshedpur', 'Dhanbad', 'Bokaro', 'Hazaribagh'],
  'Karnataka': ['Bengaluru', 'Mysuru', 'Mangaluru', 'Hubballi', 'Dharwad', 'Belagavi', 'Kalaburagi', 'Shivamogga', 'Tumakuru', 'Udupi'],
  'Kerala': ['Kochi', 'Thiruvananthapuram', 'Kozhikode', 'Thrissur', 'Kollam', 'Kannur', 'Palakkad', 'Kottayam'],
  'Madhya Pradesh': ['Indore', 'Bhopal', 'Jabalpur', 'Gwalior', 'Ujjain', 'Sagar'],
  'Maharashtra': ['Mumbai', 'Pune', 'Nagpur', 'Thane', 'Nashik', 'Aurangabad', 'Navi Mumbai', 'Solapur', 'Kolhapur'],
  'Manipur': ['Imphal', 'Thoubal'],
  'Meghalaya': ['Shillong', 'Tura'],
  'Mizoram': ['Aizawl', 'Lunglei'],
  'Nagaland': ['Kohima', 'Dimapur'],
  'Odisha': ['Bhubaneswar', 'Cuttack', 'Rourkela', 'Puri', 'Sambalpur'],
  'Puducherry': ['Puducherry', 'Karaikal'],
  'Punjab': ['Ludhiana', 'Amritsar', 'Jalandhar', 'Patiala', 'Bathinda', 'Mohali'],
  'Rajasthan': ['Jaipur', 'Jodhpur', 'Udaipur', 'Kota', 'Ajmer', 'Bikaner'],
  'Sikkim': ['Gangtok', 'Namchi'],
  'Tamil Nadu': ['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem', 'Tirunelveli', 'Erode', 'Tiruppur', 'Vellore', 'Thoothukudi', 'Thanjavur', 'Hosur'],
  'Telangana': ['Hyderabad', 'Warangal', 'Nizamabad', 'Karimnagar', 'Khammam', 'Secunderabad'],
  'Tripura': ['Agartala'],
  'Uttar Pradesh': ['Lucknow', 'Noida', 'Greater Noida', 'Ghaziabad', 'Kanpur', 'Varanasi', 'Agra', 'Prayagraj', 'Meerut'],
  'Uttarakhand': ['Dehradun', 'Haridwar', 'Roorkee', 'Haldwani', 'Nainital'],
  'West Bengal': ['Kolkata', 'Howrah', 'Siliguri', 'Durgapur', 'Asansol'],
};

export const INDIAN_STATES = Object.keys(INDIAN_STATES_AND_CITIES);

export const MEDIA_RULES = {
  MAX_IMAGES: 10,
  MAX_IMAGE_BYTES: 10 * 1024 * 1024, // 10 MB
  MAX_VIDEOS: 2,
  MAX_VIDEO_BYTES: 20 * 1024 * 1024, // 20 MB
  MAX_VIDEO_DURATION_SEC: 600, // 10 minutes
  ALLOWED_VIDEO_EXTENSIONS: ['mp4', 'mov'],
  MAX_AGREEMENT_BYTES: 50 * 1024 * 1024, // 50 MB
  ALLOWED_AGREEMENT_EXTENSIONS: ['pdf', 'doc', 'docx'],
} as const;

export interface RoomAreaEntry {
  roomName: string;
  areaSqft: string;
}

export interface UnifiedPropertyFormState {
  // Provider (Confidential)
  providerName: string;
  providerPhone: string;
  providerAlternateMobile: string;
  providerEmail: string;
  lookingFor: 'RENT' | 'LEASE';
  providerLocation: string;

  // Property Details
  propertyType: string;
  bedroomType: string;
  noOfBedrooms: string;
  noOfBathrooms: string;
  furnishingType: string;
  facingDirection: string;
  areaSqft: string;
  builtUpAreaSqft: string;
  superBuiltUpAreaSqft: string;
  roomAreas: RoomAreaEntry[];
  fullAddress: string;
  area: string;
  state: string;
  city: string;
  landmarks: string;
  pincode: string;
  latitude: string;
  longitude: string;
  mapUrl: string;
  expectedOwnerDurationYears: string;
  preferredFor: string;
  petFriendly: string;
  waterSupplyAvailable: string;
  waterSupplyType: string;
  floorNumber: string;
  nonVegAllowed: string;
  monthlyRent: string;
  depositAmount: string;
  aboutProperty: string;
  description: string;
  amenities: string;

  // Edit-only / Additional fields
  depositDuration: string;
  availableFrom: string;
  availableUntil: string;
  visitStatus: string;
  neighbouringReview: string;
  occupancyStatus: 'AVAILABLE' | 'OCCUPIED' | '';
}

export function createInitialUnifiedFormState(): UnifiedPropertyFormState {
  return {
    providerName: '',
    providerPhone: '',
    providerAlternateMobile: '',
    providerEmail: '',
    lookingFor: 'RENT',
    providerLocation: '',
    propertyType: '',
    bedroomType: '',
    noOfBedrooms: '',
    noOfBathrooms: '',
    furnishingType: '',
    facingDirection: '',
    areaSqft: '',
    builtUpAreaSqft: '',
    superBuiltUpAreaSqft: '',
    roomAreas: [],
    fullAddress: '',
    area: '',
    state: 'Tamil Nadu',
    city: '',
    landmarks: '',
    pincode: '',
    latitude: '',
    longitude: '',
    mapUrl: '',
    expectedOwnerDurationYears: '',
    preferredFor: '',
    petFriendly: '',
    waterSupplyAvailable: '',
    waterSupplyType: '',
    floorNumber: '',
    nonVegAllowed: '',
    monthlyRent: '',
    depositAmount: '',
    aboutProperty: '',
    description: '',
    amenities: '',
    depositDuration: '',
    availableFrom: '',
    availableUntil: '',
    visitStatus: '',
    neighbouringReview: '',
    occupancyStatus: 'AVAILABLE',
  };
}

export function normalizeIndianPhone10(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length > 10) return digits.slice(-10);
  return digits;
}

export function extractCoordsFromGoogleMapsUrl(
  rawUrl: string,
): { latitude: string; longitude: string } | null {
  const text = rawUrl.trim();
  if (!text) return null;
  const atMatch = text.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    return { latitude: atMatch[1], longitude: atMatch[2] };
  }
  const qMatch = text.match(/[?&](?:q|ll|query)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (qMatch) {
    return { latitude: qMatch[1], longitude: qMatch[2] };
  }
  return null;
}

function isNonNegativeWholeNumber(value: string): boolean {
  if (!value.trim()) return true;
  if (!/^\d+$/.test(value.trim())) return false;
  return Number(value.trim()) >= 0;
}

function isNonNegativeNumber(value: string): boolean {
  if (!value.trim()) return true;
  const num = Number(value.trim());
  return Number.isFinite(num) && num >= 0;
}

export function validateUnifiedPropertyForm(
  form: UnifiedPropertyFormState,
  mode: 'create' | 'edit',
): string | null {
  const name = form.providerName.trim();
  if (!name) return 'Provider / owner name is required.';
  if (name.length > 150) return 'Provider name must be 150 characters or fewer.';

  const phone = normalizeIndianPhone10(form.providerPhone);
  if (!/^[6-9]\d{9}$/.test(phone) || form.providerPhone.trim().length > 20) {
    return 'Enter a valid 10-digit Indian mobile number starting with 6-9.';
  }

  if (form.providerAlternateMobile.trim()) {
    const alt = normalizeIndianPhone10(form.providerAlternateMobile);
    if (!/^[6-9]\d{9}$/.test(alt) || form.providerAlternateMobile.trim().length > 20) {
      return 'Alternate mobile must be a valid 10-digit Indian number starting with 6-9.';
    }
  }

  const email = form.providerEmail.trim();
  if (!email || email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Enter a valid provider email address (max 150 chars).';
  }

  if (form.lookingFor !== 'RENT' && form.lookingFor !== 'LEASE') {
    return 'Select Looking For (Rent or Lease).';
  }

  const providerLocation = form.providerLocation.trim();
  if (!providerLocation) return 'Provider address is required.';
  if (providerLocation.length > 250) return 'Provider address must be 250 characters or fewer.';

  if (!form.propertyType.trim()) return 'Property type is required.';

  if (!isNonNegativeWholeNumber(form.noOfBedrooms)) {
    return 'Number of bedrooms must be a whole number >= 0.';
  }
  if (!isNonNegativeWholeNumber(form.noOfBathrooms)) {
    return 'Number of bathrooms must be a whole number >= 0.';
  }
  if (!isNonNegativeWholeNumber(form.expectedOwnerDurationYears)) {
    return 'Expected owner duration (years) must be a whole number >= 0.';
  }
  if (!isNonNegativeNumber(form.areaSqft)) {
    return 'Carpet area (sq.ft.) must be a non-negative number.';
  }
  if (!isNonNegativeNumber(form.builtUpAreaSqft)) {
    return 'Built-up area (sq.ft.) must be a non-negative number.';
  }
  if (!isNonNegativeNumber(form.superBuiltUpAreaSqft)) {
    return 'Super built-up area (sq.ft.) must be a non-negative number.';
  }
  if (!isNonNegativeNumber(form.depositAmount)) {
    return 'Deposit amount must be a non-negative number.';
  }

  for (const room of form.roomAreas) {
    if (room.roomName.trim() || room.areaSqft.trim()) {
      if (!room.roomName.trim()) return 'Each room area entry must include a room name.';
      const val = Number(room.areaSqft.trim());
      if (!Number.isFinite(val) || val < 0) {
        return `Room "${room.roomName.trim()}" must have a valid non-negative sq.ft. value.`;
      }
    }
  }

  if (!form.fullAddress.trim()) return 'Full property address is required.';
  if (!form.area.trim()) return 'Locality / area is required.';
  if (form.area.trim().length > 150) return 'Locality / area must be 150 characters or fewer.';
  if (!form.state.trim()) return 'State is required.';
  if (!form.city.trim()) return 'City is required.';
  if (form.landmarks.trim().length > 250) return 'Landmarks must be 250 characters or fewer.';
  if (!/^\d{6}$/.test(form.pincode.trim())) {
    return 'PIN code must be exactly 6 digits.';
  }

  if (form.latitude.trim()) {
    const lat = Number(form.latitude.trim());
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      return 'Latitude must be a number between -90 and 90.';
    }
  }
  if (form.longitude.trim()) {
    const lng = Number(form.longitude.trim());
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      return 'Longitude must be a number between -180 and 180.';
    }
  }

  if (form.lookingFor === 'RENT') {
    const rent = Number(form.monthlyRent.trim());
    if (!form.monthlyRent.trim() || !Number.isFinite(rent) || rent <= 0) {
      return 'Monthly rent must be greater than 0 for RENT properties.';
    }
  }

  if (!form.amenities.trim()) {
    return 'Amenities cannot be blank.';
  }

  if (mode === 'edit') {
    const from = form.availableFrom.trim();
    const until = form.availableUntil.trim();
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (from && !dateRegex.test(from)) {
      return 'Available from date must use YYYY-MM-DD format.';
    }
    if (until && !dateRegex.test(until)) {
      return 'Available until date must use YYYY-MM-DD format.';
    }
    if (from && until && until < from) {
      return 'Available until date must be on or after Available from date.';
    }
  }

  return null;
}

export function buildUnifiedPropertyCreatePayload(form: UnifiedPropertyFormState): {
  provider: Record<string, unknown>;
  property: Record<string, unknown>;
} {
  const provider: Record<string, unknown> = {
    name: form.providerName.trim(),
    phone: normalizeIndianPhone10(form.providerPhone),
    email: form.providerEmail.trim(),
    lookingFor: form.lookingFor,
    location: form.providerLocation.trim(),
  };
  if (form.providerAlternateMobile.trim()) {
    provider.alternateMobile = normalizeIndianPhone10(form.providerAlternateMobile);
  }

  const property: Record<string, unknown> = {
    listingType: form.lookingFor,
    propertyType: form.propertyType.trim(),
    fullAddress: form.fullAddress.trim(),
    area: form.area.trim(),
    state: form.state.trim(),
    city: form.city.trim(),
    pincode: form.pincode.trim(),
    amenities: form.amenities.trim(),
  };

  const optStr = (key: string, val: string) => {
    if (val.trim()) property[key] = val.trim();
  };
  const optInt = (key: string, val: string) => {
    if (val.trim()) property[key] = parseInt(val.trim(), 10);
  };
  const optNum = (key: string, val: string) => {
    if (val.trim()) property[key] = Number(val.trim());
  };

  optStr('bedroomType', form.bedroomType);
  optInt('noOfBedrooms', form.noOfBedrooms);
  optInt('noOfBathrooms', form.noOfBathrooms);
  optStr('furnishingType', form.furnishingType);
  optStr('facingDirection', form.facingDirection);
  optNum('areaSqft', form.areaSqft);
  optNum('builtUpAreaSqft', form.builtUpAreaSqft);
  optNum('superBuiltUpAreaSqft', form.superBuiltUpAreaSqft);

  const cleanRooms = form.roomAreas
    .filter(r => r.roomName.trim() && r.areaSqft.trim())
    .map(r => ({ roomName: r.roomName.trim(), areaSqft: Number(r.areaSqft.trim()) }));
  if (cleanRooms.length > 0) {
    property.roomAreas = JSON.stringify(cleanRooms);
  }

  optStr('landmarks', form.landmarks);
  optNum('latitude', form.latitude);
  optNum('longitude', form.longitude);
  optStr('mapUrl', form.mapUrl);
  optInt('expectedOwnerDurationYears', form.expectedOwnerDurationYears);
  optStr('preferredFor', form.preferredFor);
  optStr('petFriendly', form.petFriendly);
  optStr('waterSupplyAvailable', form.waterSupplyAvailable);
  if (form.waterSupplyAvailable === 'Yes') {
    optStr('waterSupplyType', form.waterSupplyType);
  }
  optStr('floorNumber', form.floorNumber);
  optStr('nonVegAllowed', form.nonVegAllowed);
  if (form.lookingFor === 'RENT') {
    optNum('monthlyRent', form.monthlyRent);
  }
  optNum('depositAmount', form.depositAmount);
  optStr('aboutProperty', form.aboutProperty);
  optStr('description', form.description);

  return { provider, property };
}

export function buildUnifiedPropertyUpdatePayload(
  form: UnifiedPropertyFormState,
  existingRecord?: Record<string, unknown> | null,
): Record<string, unknown> {
  const { provider, property } = buildUnifiedPropertyCreatePayload(form);
  const optStr = (key: string, val: string) => {
    if (val.trim()) property[key] = val.trim();
  };
  optStr('depositDuration', form.depositDuration);
  optStr('availableFrom', form.availableFrom);
  optStr('availableUntil', form.availableUntil);
  optStr('visitStatus', form.visitStatus);
  optStr('neighbouringReview', form.neighbouringReview);
  if (form.occupancyStatus) {
    property.occupancyStatus = form.occupancyStatus;
  }

  const existingProvider =
    existingRecord?.provider && typeof existingRecord.provider === 'object'
      ? (existingRecord.provider as Record<string, unknown>)
      : {};

  return {
    ...(existingRecord ?? {}),
    ...property,
    provider: {
      ...existingProvider,
      ...provider,
    },
  };
}

export function validateMediaUploadCandidate(
  file: { name?: string | null; size?: number | null; type?: string | null },
  mediaType: 'IMAGE' | 'VIDEO',
  existingImageCount: number,
  existingVideoCount: number,
): string | null {
  const name = String(file.name ?? '').toLowerCase();
  const ext = name.includes('.') ? name.split('.').pop() ?? '' : '';
  const size = typeof file.size === 'number' ? file.size : 0;

  if (mediaType === 'IMAGE') {
    if (existingImageCount >= MEDIA_RULES.MAX_IMAGES) {
      return `Maximum ${MEDIA_RULES.MAX_IMAGES} images allowed per property.`;
    }
    if (size > MEDIA_RULES.MAX_IMAGE_BYTES) {
      return `${file.name ?? 'Image'} exceeds the 10 MB image limit.`;
    }
    return null;
  }

  if (existingVideoCount >= MEDIA_RULES.MAX_VIDEOS) {
    return `Maximum ${MEDIA_RULES.MAX_VIDEOS} videos allowed per property.`;
  }
  const mime = String(file.type ?? '').toLowerCase();
  const validExt = MEDIA_RULES.ALLOWED_VIDEO_EXTENSIONS.includes(ext as 'mp4' | 'mov');
  const validMime = mime === 'video/mp4' || mime === 'video/quicktime';
  if (!validExt && !validMime) {
    return `${file.name ?? 'Video'} must be an MP4 or MOV file.`;
  }
  if (size > MEDIA_RULES.MAX_VIDEO_BYTES) {
    return `${file.name ?? 'Video'} exceeds the 20 MB video limit.`;
  }
  return null;
}

export function validateAgreementUploadCandidate(
  title: string,
  file: { name?: string | null; size?: number | null; type?: string | null } | null,
): string | null {
  if (!title.trim()) {
    return 'Agreement title is required.';
  }
  if (!file) {
    return 'Select a PDF, DOC, or DOCX agreement file.';
  }
  const name = String(file.name ?? '').toLowerCase();
  const ext = name.includes('.') ? name.split('.').pop() ?? '' : '';
  const mime = String(file.type ?? '').toLowerCase();
  const validExt = MEDIA_RULES.ALLOWED_AGREEMENT_EXTENSIONS.includes(
    ext as 'pdf' | 'doc' | 'docx',
  );
  const validMime =
    mime === 'application/pdf' ||
    mime === 'application/msword' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (!validExt && !validMime) {
    return 'Agreement file must be PDF, DOC, or DOCX.';
  }
  const size = typeof file.size === 'number' ? file.size : 0;
  if (size > MEDIA_RULES.MAX_AGREEMENT_BYTES) {
    return 'Agreement file exceeds the 50 MB limit.';
  }
  return null;
}
