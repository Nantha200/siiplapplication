/**
 * API models. These are derived ONLY from fields the website source reads or
 * sends. No backend DTOs were provided, so every response field is optional
 * and an index signature keeps unknown fields. Tighten when the backend
 * contract is confirmed.
 */

export type Id = number | string;

/** Spring-style page. Only `content` is observed in the website source. */
export interface Paged<T> {
  content: T[];
  totalPages?: number;
  totalElements?: number;
  number?: number;
  last?: boolean;
}

// ---------------------------------------------------------------- Projects
export interface ProjectImage {
  id?: Id;
  name?: string;
  fileName?: string;
  originalName?: string;
  imageUrl?: string;
  url?: string;
  filePath?: string;
  path?: string;
  section?: string;
  focalPoint?: string;
  objectPosition?: string;
  [key: string]: unknown;
}

export interface Project {
  id: Id;
  name?: string;
  projectName?: string;
  developer?: string;
  developerName?: string;
  location?: string;
  locationName?: string;
  address?: string;
  city?: string;
  area?: string;
  place?: string;
  survey?: string;
  surveyNumber?: string;
  phone?: string;
  contactPhone?: string;
  mobile?: string;
  email?: string;
  contactEmail?: string;
  /** Location1.jsx reads a layout hint to choose the prop1 / prop2 detail page. */
  layout?: string;
  images?: ProjectImage[];
  [key: string]: unknown;
}

/** Normalised project image used by UI components. */
export interface ProjectMedia {
  id?: Id;
  name: string;
  url: string;
  focalPoint?: string;
}

// ------------------------------------------------------------ Testimonials
export interface Testimonial {
  id?: Id;
  name?: string;
  customerName?: string;
  customerRole?: string;
  location?: string;
  message?: string;
  content?: string;
  rating?: number;
  imageUrl?: string;
  videoUrl?: string;
  [key: string]: unknown;
}

// --------------------------------------------------------------- Enquiries
/** POST /api/user-enquiries per PMS API documentation */
export interface UserEnquiryPayload {
  customerName: string;
  email: string;
  mobileNumber: string;
  lookingFor?: 'RENT' | 'LEASE' | 'BUY' | string;
  preferredCity?: string;
  propertyType?: string;
  bedroomPreference?: string;
  monthlyBudget?: number;
  preferredMoveInDate?: string;
  numberOfOccupants?: number;
  preferredFor?: string;
  preferredContactMethod?: string;
  enquiryMessage: string;
}

/** Legacy & Flexible Enquiry Payload that normalizes to UserEnquiryPayload */
export interface EnquiryPayload {
  name: string;
  phone: string;
  email: string;
  message: string;
  location?: string;
  propertyId?: Id;
  enquiryType?: 'RENT' | 'LEASE' | string;
  lookingFor?: string;
  propertyType?: string;
  bedroomPreference?: string;
  monthlyBudget?: number;
  preferredMoveInDate?: string;
  numberOfOccupants?: number;
  preferredCity?: string;
}

// ---------------------------------------------------------------- Estimate
export interface EstimateRequest {
  plotSize: number;
  bedrooms: number;
  bathrooms: number;
  kitchens: number;
}

export interface EstimateMaterial {
  name?: string;
  total?: number;
  [key: string]: unknown;
}

export interface EstimateResponse {
  builtUpArea?: number;
  totalCost?: number;
  ratePerSqft?: number;
  materials?: EstimateMaterial[];
  [key: string]: unknown;
}

// -------------------------------------------------------- Buy / Sell props
export type MediaType = 'IMAGE' | 'VIDEO' | string;

export interface PropertyMediaItem {
  id?: Id;
  mediaType?: MediaType;
  type?: string;
  fileType?: string;
  contentType?: string;
  mediaUrl?: string;
  url?: string;
  path?: string;
  fileUrl?: string;
  filePath?: string;
  section?: string;
  isPrimary?: boolean;
  [key: string]: unknown;
}

export interface Property {
  id: Id;
  listingType?: string;
  propertyType?: string;
  title?: string;
  location?: string;
  city?: string;
  price?: number;
  areaSqft?: number;
  bedrooms?: number | null;
  bathrooms?: number | null;
  description?: string;
  amenities?: string;
  status?: string;
  featured?: boolean;
  sellerName?: string;
  sellerPhone?: string;
  sellerEmail?: string;
  media?: PropertyMediaItem[];
  propertyMedia?: PropertyMediaItem[];
  [key: string]: unknown;
}

/** POST /api/properties body, exactly as SellProperty.jsx builds it. */
export interface CreatePropertyPayload {
  listingType: 'SELL';
  propertyType: string;
  title: string;
  location: string;
  city: string;
  price: number;
  areaSqft: number;
  bedrooms: number | null;
  bathrooms: number | null;
  description: string;
  amenities: string;
  sellerName: string;
  sellerPhone: string;
  sellerEmail: string;
  status: 'PENDING';
  featured: false;
}

export type PropertyMediaSection = 'HERO' | 'GALLERY' | 'VIDEO';

/** A file picked on device (react-native FormData file part). */
export interface UploadFile {
  uri: string;
  name: string;
  type: string;
}

// ------------------------------------------------------------ Rent / Lease
export type RentListingType = 'RENT' | 'LEASE';

export interface RentMediaItem {
  id?: Id;
  fileUrl?: string;
  mediaType?: MediaType;
  isPrimary?: boolean;
  [key: string]: unknown;
}

export interface RentProperty {
  id: Id;
  listingType?: string;
  rentLeaseType?: string;
  propertyCategory?: string;
  propertyType?: string;
  /** Lease API: propertyTitle. Normalizer maps this → aboutProperty */
  propertyTitle?: string;
  bedroomType?: string;
  noOfBedrooms?: number | null;
  noOfBathrooms?: number | null;
  furnishingType?: string;
  aboutProperty?: string;
  description?: string;
  area?: string;
  city?: string;
  state?: string;
  pincode?: string;
  latitude?: number | string;
  longitude?: number | string;
  mapUrl?: string;
  locationUrl?: string;
  preferredFor?: string;
  amenities?: unknown;
  areaSqft?: number | null;
  carpetAreaSqft?: number | null;
  depositAmount?: number | null;
  /** Lease API: securityDeposit. Normalizer maps this → depositAmount */
  securityDeposit?: number | null;
  monthlyRent?: number | null;
  leaseAmount?: number | null;
  leasePricingType?: string;
  depositDuration?: string;
  /** Lease API: leaseDuration. Normalizer maps this → depositDuration */
  leaseDuration?: string;
  lockInPeriod?: string;
  escalationTerms?: string;
  maintenanceCharges?: number | null;
  availableFrom?: string;
  availableUntil?: string;
  facingDirection?: string;
  propertyCondition?: string;
  floorNumber?: number | null;
  totalFloors?: number | null;
  approvalStatus?: string;
  published?: boolean;
  occupancyStatus?: string;
  media?: RentMediaItem[];
  [key: string]: unknown;
}

/** POST /api/admin/rent body (RentalSellProperty.jsx). Flag-gated, see ENV.FEATURES. */
export interface RentalSubmissionPayload {
  provider: {
    name: string;
    phone: string;
    email: string;
    location: string;
    lookingFor: RentListingType;
    licenseNo?: string;
  };
  property: {
    propertyType: string;
    bedroomType: string;
    noOfBedrooms: number | null;
    noOfBathrooms: number | null;
    furnishingType: string;
    aboutProperty: string;
    description: string;
    area: string;
    city: string;
    state?: string;
    pincode?: string;
    preferredFor: string;
    amenities: string;
    areaSqft: number | null;
    carpetAreaSqft?: number | null;
    depositAmount: number | null;
    securityDeposit?: number | null;
    monthlyRent: number | null;
    depositDuration: string;
    availableFrom: string;
    availableUntil: string;
    facingDirection: string;
  };
}

// --------------------------------------------------- Future Booking Contracts
/**
 * Frontend-only contracts for future backend integration.
 * NOTE: These are NOT persisted or supported by the current public API.
 * Documented in PROPERTY_BOOKING_BACKEND_GAP_ANALYSIS.md.
 */
export type BookingStatus =
  | 'REQUEST_SUBMITTED'
  | 'INITIAL_APPROVED'
  | 'REJECTED'
  | 'DOCS_PENDING'
  | 'DOCS_VERIFIED'
  | 'PAYMENT_PENDING'
  | 'CONFIRMED'
  | 'CANCELLED';

export type BookingDocumentStatus = 'PENDING' | 'SUBMITTED' | 'CORRECTION_REQUIRED' | 'VERIFIED' | 'REJECTED';
export type BookingPaymentStatus = 'PENDING' | 'PARTIAL' | 'VERIFIED' | 'REFUNDED' | 'FAILED';

export interface BookingDocument {
  id: Id;
  bookingId: Id;
  documentType: 'AADHAAR' | 'PAN' | 'INCOME_PROOF' | 'RENTAL_AGREEMENT' | string;
  fileName: string;
  fileUrl: string;
  status: BookingDocumentStatus;
  rejectionReason?: string;
  uploadedAt: string;
}

export interface BookingPayment {
  id: Id;
  bookingId: Id;
  gateway: 'RAZORPAY' | 'CASHFREE' | 'BANK_TRANSFER' | string;
  transactionReference?: string;
  amount: number;
  status: BookingPaymentStatus;
  verifiedAt?: string;
  createdAt: string;
}

export interface PropertyBooking {
  id: Id;
  bookingReference: string;
  propertyId: Id;
  propertyType: 'RENT' | 'LEASE';
  customerId: Id;
  status: BookingStatus;
  documentStatus: BookingDocumentStatus;
  paymentStatus: BookingPaymentStatus;
  moveInDate: string;
  monthlyRent?: number | null;
  depositAmount: number;
  advancePayable: number;
  adminNotes?: string;
  documents?: BookingDocument[];
  payments?: BookingPayment[];
  createdAt: string;
  updatedAt: string;
}

/** Response from POST /api/owner-contact/unlock/{propertyType}/{propertyId} */
export interface OwnerContactResponse {
  propertyId: number;
  propertyType: string;
  sellerName?: string;
  sellerPhone?: string;
  sellerEmail?: string;
  unlockedCount?: number;
  remainingCount?: number;
  expiresAt?: string;
  accessActive?: boolean;
}
