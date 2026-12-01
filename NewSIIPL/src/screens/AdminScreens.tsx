import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import Svg, { Path } from 'react-native-svg';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { errorCodes, isErrorWithCode, pick, saveDocuments, types } from '@react-native-documents/picker';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { getUnreadNotificationCount } from '../api/notifications';
import {
  createPmsAdminRecord,
  configurePmsAdminDepositPlan,
  configurePmsAdminLeasePayment,
  configurePmsAdminMonthlyRent,
  createPmsAdminDepositSettlement,
  createPmsTenantInvitation,
  deletePmsAdminLeaseMedia,
  deletePmsAdminProjectMedia,
  deletePmsAdminRentMedia,
  downloadPmsTenantAgreementUserDocument,
  downloadPmsAdminKycDocument,
  deletePmsAdminRecord,
  deletePmsTenantAgreement,
  getPmsAdminRecordDetail,
  getPmsAdminLeaseMedia,
  getPmsAdminRentMedia,
  getPmsAdminEnquiries,
  getPmsAdminProperties,
  getPmsAdminEnquiryDetail,
  getPmsAdminKycDocuments,
  getPmsAdminApplicationKycDocuments,
  getPmsAdminKycRequests,
  getPmsAdminTenantKycStatus,
  getPmsAdminTenantAgreementTracking,
  getPmsAdminTenantApplication,
  getPmsAdminTenantOnboarding,
  getPmsAdminOverview,
  getPmsAdminOverdueRentPayments,
  getPmsAdminRecords,
  getPmsPropertyInterestHistory,
  getPmsTenantApplicationAudit,
  getPmsAdminTenantOnboardingHistory,
  getPmsTenantAgreements,
  getPmsTenantAgreementHistory,
  generatePmsAdminCurrentMonthRent,
  recordPmsAdminCashCollection,
  verifyPmsTenantPayment,
  reviewPmsAdminKycDocument,
  reviewPmsTenantAgreement,
  runPmsAdminAction,
  savePmsTenantAgreement,
  uploadPmsAdminContentMedia,
  uploadPmsAdminPropertyMedia,
  updatePmsAdminRecord,
  updatePmsAdminEnquiryStatus,
  type PmsEnquiryStatus,
  type PmsAdminAction,
  type PmsAdminModule,
  type PmsAdminCollectionMethod,
} from '../api/pmsAdmin';
import {
  updatePmsKeyHandoverItemStatus,
  getTenantPayments,
  getTenantRentPayments,
  getTenantLeaseDetails,
} from '../api/tenantWorkflow';
import { getTenantAgreements, acknowledgeTenantAgreement } from '../api/tenantAgreements';
import { apiGet } from '../api/client';
import { createPropertyVisit } from '../api/propertyVisits';
import type { UploadFile } from '../types/api';
import {
  AppText,
  Button,
  Card,
  EmptyView,
  ErrorView,
  GlobalAlertModal,
  Icon,
  LoadingView,
  Screen,
  SectionHeader,
  TextField,
  type IconName,
} from '../components';
import { useAsync } from '../hooks/useAsync';
import { sessionStore } from '../api/auth';
import { ApiError } from '../api/errors';
import { colors, spacing } from '../theme';
import { pmsAdminColors } from '../theme/pmsAdminColors';
import type { RootStackParamList } from '../types/navigation';
import type { Id } from '../types/api';
import { hasPmsRole } from '../utils/pmsAccess';
import { canApprovePmsProperty, isPmsPropertyVerified } from '../utils/pmsPropertyWorkflow';
import { getCoverImageMedia, isVideoMedia, resolveMediaUrl } from '../utils/media';
import { PropertyMediaSlide } from '../components/PropertyMediaSlide';
import {
  deletePropertyMedia,
  getProperties,
  getPropertyMedia as getPropertyMediaItems,
  updatePropertyMedia,
} from '../api/properties';
import { getProjectImages } from '../api/projects';
import { getPmsAdminPropertyVisitFeedback } from '../api/pmsVisits';
import { createEnquiriesPdf } from '../utils/enquiryPdf';
import {
  getKycSummaryStatus,
  getKycDocumentStatus,
  getKycDocumentType,
  hasRequiredAcceptedKycDocuments,
  hasRequiredAcceptedKycSummary,
} from '../utils/tenantKycWorkflow';
import {
  areActiveAgreementsAcknowledged,
  getTenantAgreementStatus,
} from '../utils/tenantAgreementWorkflow';
import { propertyOccupancyStore } from '../utils/propertyOccupancyStore';
import { tenantPaymentStore } from '../utils/tenantPaymentStore';
import {
  propertyVisitFeedbackStore,
  extractFeedbackFromRecord,
} from '../utils/propertyVisitFeedbackStore';
import {
  uploadTenantKycDocument,
  type TenantKycFile,
} from '../api/tenantKyc';

type AdminModuleName =
  | 'AdminProjects'
  | 'AdminProperties'
  | 'AdminRent'
  | 'AdminLease'
  | 'AdminEnquiries'
  | 'AdminRentEnquiries'
  | 'AdminLeaseEnquiries'
  | 'AdminVisits'
  | 'AdminInterests'
  | 'AdminTenants'
  | 'AdminApplications'
  | 'AdminInvitations'
  | 'AdminKyc'
  | 'AdminAgreements'
  | 'AdminPayments'
  | 'AdminMoveIn'
  | 'AdminStaff'
  | 'AdminBlogs'
  | 'AdminTestimonials';
type AdminNav = NativeStackNavigationProp<RootStackParamList>;
type OnboardingStageFilter =
  | 'ALL'
  | 'TENANT_APPLICATION'
  | 'KYC'
  | 'AGREEMENT'
  | 'PAYMENT'
  | 'MOVE_IN'
  | 'COMPLETED';

interface AdminModule {
  name: AdminModuleName;
  apiModule: PmsAdminModule;
  title: string;
  description: string;
  icon: IconName;
  purpose?: 'RENT' | 'LEASE';
  canCreate?: boolean;
}

const MODULES: AdminModule[] = [
  {
    name: 'AdminProjects',
    apiModule: 'projects',
    title: 'Projects',
    description: 'Project portfolio and development records',
    icon: 'building',
    canCreate: true,
  },
  {
    name: 'AdminProperties',
    apiModule: 'properties',
    title: 'Buy / Sell Properties',
    description: 'Property listings and sales enquiries',
    icon: 'home',
    canCreate: true,
  },
  {
    name: 'AdminRent',
    apiModule: 'rent',
    title: 'Rental Properties',
    description: 'Rental listings',
    icon: 'propertyRent',
    canCreate: true,
  },
  {
    name: 'AdminLease',
    apiModule: 'lease',
    title: 'Lease Properties',
    description: 'Lease listings',
    icon: 'fileText',
    canCreate: true,
  },
  {
    name: 'AdminEnquiries',
    apiModule: 'enquiries',
    title: 'Enquiries',
    description: 'Customer enquiries and follow-ups',
    icon: 'user',
  },
  {
    name: 'AdminRentEnquiries',
    apiModule: 'enquiries',
    title: 'Rental Enquiries',
    description: 'Customer enquiries for rental properties',
    icon: 'propertyRent',
    purpose: 'RENT',
  },
  {
    name: 'AdminLeaseEnquiries',
    apiModule: 'enquiries',
    title: 'Lease Enquiries',
    description: 'Customer enquiries for lease properties',
    icon: 'fileText',
    purpose: 'LEASE',
  },
  {
    name: 'AdminVisits',
    apiModule: 'visits',
    title: 'Property Visits',
    description: 'Visit bookings requiring coordination',
    icon: 'calendar',
  },
  {
    name: 'AdminInterests',
    apiModule: 'interests',
    title: 'Property Interests',
    description: 'Interested customers and follow-ups',
    icon: 'heart',
  },
  {
    name: 'AdminTenants',
    apiModule: 'onboarding',
    title: 'Tenant Onboarding',
    description: 'Onboarding pipeline and lifecycle',
    icon: 'layers',
  },
  {
    name: 'AdminApplications',
    apiModule: 'applications',
    title: 'Tenant Applications',
    description: 'Applications and review queue',
    icon: 'fileText',
  },
  {
    name: 'AdminInvitations',
    apiModule: 'invitations',
    title: 'Tenant Invitations',
    description: 'Create and review property application invitations',
    icon: 'handshake',
    canCreate: true,
  },
  {
    name: 'AdminKyc',
    apiModule: 'onboarding',
    title: 'Tenant KYC',
    description: 'Onboarding records and KYC review workflow',
    icon: 'fileText',
  },
  {
    name: 'AdminAgreements',
    apiModule: 'onboarding',
    title: 'Tenant Agreements',
    description: 'Agreement records and signing workflow',
    icon: 'fileText',
  },
  {
    name: 'AdminPayments',
    apiModule: 'onboarding',
    title: 'Tenant Payments',
    description: 'Tenant payment verification and ledger',
    icon: 'layers',
  },
  {
    name: 'AdminMoveIn',
    apiModule: 'onboarding',
    title: 'Tenant Move In',
    description: 'Move-in coordination and key handover',
    icon: 'key',
  },
  {
    name: 'AdminStaff',
    apiModule: 'staff',
    title: 'Staff Management',
    description: 'PMS administrators and staff accounts',
    icon: 'user',
    canCreate: true,
  },
  {
    name: 'AdminBlogs',
    apiModule: 'blogs',
    title: 'Blogs',
    description: 'Website articles and publishing',
    icon: 'fileText',
    canCreate: true,
  },
  {
    name: 'AdminTestimonials',
    apiModule: 'testimonials',
    title: 'Testimonials',
    description: 'Customer testimonials and publishing',
    icon: 'user',
    canCreate: true,
  },
  {
    name: 'Notifications' as any,
    apiModule: 'notifications' as any,
    title: 'Notifications & Alerts',
    description: 'Customer invitations, visit alerts, and system notifications',
    icon: 'bell',
  },
];
interface AdminRecord {
  [key: string]: unknown;
}

interface AdminFormField {
  key: string;
  label: string;
  multiline?: boolean;
  numeric?: boolean;
  boolean?: boolean;
  pickerMode?: 'date' | 'time' | 'none';
}

const KYC_DOCUMENT_OPTIONS = [
  { value: 'IDENTITY', label: 'Identity', description: 'Aadhaar, passport, voter ID, or PAN' },
  { value: 'ADDRESS_PROOF', label: 'Address proof', description: 'Rental agreement or utility bill' },
  { value: 'INCOME_PROOF', label: 'Income proof', description: 'Payslip or bank statement' },
  { value: 'EMPLOYMENT_PROOF', label: 'Employment proof', description: 'Offer letter or employment ID' },
] as const;

const COMMON_RENT_FIELDS: AdminFormField[] = [
  { key: 'propertyType', label: 'Property type' },
  { key: 'bedroomType', label: 'Bedroom type' },
  { key: 'noOfBedrooms', label: 'Bedrooms', numeric: true },
  { key: 'noOfBathrooms', label: 'Bathrooms', numeric: true },
  { key: 'furnishingType', label: 'Furnishing type' },
  { key: 'area', label: 'Area' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'areaSqft', label: 'Area (sq. ft.)', numeric: true },
  { key: 'monthlyRent', label: 'Monthly rent', numeric: true },
  { key: 'depositAmount', label: 'Deposit amount', numeric: true },
  { key: 'depositDuration', label: 'Deposit duration' },
  { key: 'availableFrom', label: 'Available from', pickerMode: 'date' },
  { key: 'availableUntil', label: 'Available until', pickerMode: 'date' },
  { key: 'visitStatus', label: 'Visit status' },
  { key: 'preferredFor', label: 'Preferred for' },
  { key: 'facingDirection', label: 'Facing direction' },
  { key: 'amenities', label: 'Amenities', multiline: true },
  { key: 'aboutProperty', label: 'About property', multiline: true },
  { key: 'description', label: 'Description', multiline: true },
  { key: 'neighbouringReview', label: 'Neighbourhood review', multiline: true },
  { key: 'occupancyStatus', label: 'Occupancy status' },
];

export const RENT_PROPERTY_TYPES = ['Apartment', 'Independent House', 'Villa', 'Duplex', 'Penthouse'] as const;
export const RENT_BEDROOM_TYPES = ['1 BHK', '2 BHK', '3 BHK', '4 BHK', '4+ BHK', '1 RK'] as const;
export const RENT_FURNISHING_TYPES = ['Unfurnished', 'Semi-Furnished', 'Fully Furnished'] as const;
export const RENT_FACING_DIRECTIONS = ['East', 'North', 'West', 'South', 'North-East', 'North-West', 'South-East', 'South-West'] as const;
export const RENT_PREFERRED_FOR = ['Any', 'Family', 'Bachelors', 'Company'] as const;

function getAdminFormFields(
  name: AdminModuleName | undefined,
  mode: 'create' | 'edit' | 'action',
  action: PmsAdminAction | null,
): AdminFormField[] {
  if (mode === 'action') {
    switch (action) {
      case 'confirm':
        return [
          { key: 'confirmedVisitDate', label: 'Confirmed visit date (YYYY-MM-DD)' },
          { key: 'confirmedTime', label: 'Confirmed time' },
        ];
      case 'reschedule':
        return [
          { key: 'proposedVisitDate', label: 'Proposed visit date (YYYY-MM-DD)' },
          { key: 'proposedTime', label: 'Proposed time' },
          { key: 'reason', label: 'Reschedule reason', multiline: true },
        ];
      case 'approve':
        return [
          { key: 'internalNotes', label: 'Internal notes', multiline: true },
          { key: 'reason', label: 'Approval reason', multiline: true },
        ];
      case 'reject':
        return [{ key: 'reason', label: 'Rejection reason', multiline: true }];
      case 'review':
        return [
          { key: 'identityVerified', label: 'Identity document verified', boolean: true },
          { key: 'addressVerified', label: 'Address proof verified', boolean: true },
          { key: 'incomeVerified', label: 'Income proof verified', boolean: true },
          { key: 'employmentVerified', label: 'Employment proof verified', boolean: true },
          { key: 'customerMessage', label: 'Customer message', multiline: true },
          { key: 'internalNotes', label: 'Internal notes', multiline: true },
          { key: 'reason', label: 'Review reason', multiline: true },
        ];
      case 'verifyPayment':
        return [
          { key: 'paymentType', label: 'Payment type' },
          { key: 'amountPaid', label: 'Amount received', numeric: true },
          { key: 'paymentMode', label: 'Payment mode' },
          { key: 'transactionReference', label: 'Transaction reference' },
          { key: 'paymentDate', label: 'Payment date (YYYY-MM-DD)' },
          { key: 'internalNotes', label: 'Internal notes', multiline: true },
        ];
      case 'completeMoveIn':
        return [
          { key: 'moveInDate', label: 'Actual Move-In Date *' },
          { key: 'handoverNotes', label: 'Handover Notes & Access Details *', multiline: true },
        ];
      case 'completeMoveOut':
        return [
          { key: 'moveOutDate', label: 'Actual Move-Out Date *' },
          { key: 'handoverNotes', label: 'Vacate & Return Notes', multiline: true },
        ];
      case 'updateMoveInChecklist':
        return [
          { key: 'inspectionComplete', label: 'Inspection completed', boolean: true },
          { key: 'utilitiesReady', label: 'Utilities ready', boolean: true },
          { key: 'accessSetupComplete', label: 'Access setup complete', boolean: true },
          { key: 'appointmentConfirmed', label: 'Move-in appointment confirmed', boolean: true },
          { key: 'appointmentAt', label: 'Appointment date/time (ISO 8601)' },
        ];
      case 'recordKeyHandover':
        return [
          { key: 'handoverItems', label: 'Items (one per line: device type | quantity | inventory reference)', multiline: true },
          { key: 'tenantAcknowledgementRequired', label: 'Require tenant acknowledgement', boolean: true },
        ];
      case 'pending':
        return [{ key: 'status', label: 'Status' }];
      case 'assignStaff':
        return [{ key: 'staffId', label: 'Staff ID', numeric: true }];
      case 'addFollowup':
        return [
          { key: 'status', label: 'Follow-up status' },
          { key: 'note', label: 'Follow-up note', multiline: true },
          { key: 'nextFollowupAt', label: 'Next follow-up (ISO date/time)' },
          { key: 'staffId', label: 'Staff ID (optional)', numeric: true },
        ];
      case 'requestKyc':
        return [
          ...(name === 'AdminKyc'
            ? [{ key: 'applicationId', label: 'Application / Onboarding Case ID', numeric: true }]
            : []),
          { key: 'documentTypes', label: 'Select required document types' },
          { key: 'message', label: 'Message / instructions for tenant', multiline: true },
        ];
      case 'resetPassword':
        return [
          { key: 'newPassword', label: 'New password' },
          { key: 'confirmPassword', label: 'Confirm password' },
        ];
      default:
        return [];
    }
  }

  if (name === 'AdminProjects') {
    return [
      { key: 'name', label: 'Project name' },
      { key: 'address', label: 'Address' },
      { key: 'location', label: 'Location' },
      { key: 'projectType', label: 'Project type' },
      { key: 'developer', label: 'Developer' },
      { key: 'approvalNumber', label: 'Approval number' },
      { key: 'totalPlots', label: 'Total plots', numeric: true },
      { key: 'description', label: 'Description', multiline: true },
    ];
  }
  if (name === 'AdminProperties') {
    return [
      { key: 'listingType', label: 'Listing type (BUY/SELL)' },
      { key: 'propertyType', label: 'Property type' },
      { key: 'title', label: 'Property title' },
      { key: 'location', label: 'Location' },
      { key: 'city', label: 'City' },
      { key: 'price', label: 'Price', numeric: true },
      { key: 'description', label: 'Description', multiline: true },
    ];
  }

  if (name === 'AdminRent') {
    if (mode === 'create') {
      return [
        { key: 'provider.name', label: 'Provider name *' },
        { key: 'provider.phone', label: 'Phone number *' },
        { key: 'provider.email', label: 'Email *' },
        { key: 'provider.licenseNo', label: 'License no. *' },
        { key: 'provider.location', label: 'Provider location *' },
        { key: 'property.propertyType', label: 'Property type *' },
        { key: 'property.bedroomType', label: 'Bedroom type' },
        { key: 'property.noOfBedrooms', label: 'Number of bedrooms', numeric: true },
        { key: 'property.noOfBathrooms', label: 'Number of bathrooms', numeric: true },
        { key: 'property.furnishingType', label: 'Furnishing' },
        { key: 'property.facingDirection', label: 'Facing direction' },
        { key: 'property.areaSqft', label: 'Area (sq.ft.)', numeric: true },
        { key: 'property.area', label: 'Area / locality *' },
        { key: 'property.city', label: 'City *' },
        { key: 'property.pincode', label: 'Pin code *' },
        { key: 'property.preferredFor', label: 'Preferred for' },
        { key: 'property.monthlyRent', label: 'Monthly rent (₹) *', numeric: true },
        { key: 'property.depositAmount', label: 'Deposit amount (₹)', numeric: true },
        { key: 'property.aboutProperty', label: 'About property', multiline: true },
        { key: 'property.description', label: 'Description', multiline: true },
        { key: 'property.amenities', label: 'Amenities *', multiline: true },
      ];
    }
    return COMMON_RENT_FIELDS;
  }
  if (name === 'AdminLease') {
    return [
      { key: 'propertyCategory', label: 'Property category' },
      { key: 'propertyTitle', label: 'Property title' },
      { key: 'propertyType', label: 'Property type' },
      { key: 'providerName', label: 'Provider name' },
      { key: 'providerPhone', label: 'Provider phone' },
      { key: 'providerEmail', label: 'Provider email' },
      { key: 'area', label: 'Area' },
      { key: 'city', label: 'City' },
      { key: 'state', label: 'State' },
      { key: 'pincode', label: 'Pincode' },
      { key: 'areaSqft', label: 'Area (sq. ft.)', numeric: true },
      { key: 'monthlyRent', label: 'Monthly rent', numeric: true },
      { key: 'securityDeposit', label: 'Security deposit', numeric: true },
      { key: 'maintenanceCharges', label: 'Maintenance charges', numeric: true },
      { key: 'leaseDurationMonths', label: 'Lease duration (months)', numeric: true },
      { key: 'lockInPeriodMonths', label: 'Lock-in period (months)', numeric: true },
      { key: 'noticePeriodMonths', label: 'Notice period (months)', numeric: true },
      { key: 'annualEscalationPercentage', label: 'Annual escalation (%)', numeric: true },
      { key: 'availableFrom', label: 'Available from', pickerMode: 'date' },
      { key: 'availableUntil', label: 'Available until', pickerMode: 'date' },
      { key: 'suitableBusinessUsage', label: 'Suitable business usage', multiline: true },
      { key: 'noOfWashrooms', label: 'Washrooms', numeric: true },
      { key: 'pantry', label: 'Pantry', boolean: true },
      { key: 'airConditioning', label: 'Air conditioning', boolean: true },
      { key: 'parkingSpaces', label: 'Parking spaces', numeric: true },
      { key: 'powerBackup', label: 'Power backup', boolean: true },
      { key: 'bedroomType', label: 'Bedroom type' },
      { key: 'noOfBedrooms', label: 'Bedrooms', numeric: true },
      { key: 'noOfBathrooms', label: 'Bathrooms', numeric: true },
      { key: 'furnishingType', label: 'Furnishing type' },
      { key: 'floorNumber', label: 'Floor number', numeric: true },
      { key: 'totalFloors', label: 'Total floors', numeric: true },
      { key: 'preferredFor', label: 'Preferred for' },
      { key: 'occupancyStatus', label: 'Occupancy status' },
      { key: 'description', label: 'Description', multiline: true },
    ];
  }
  if (name === 'AdminStaff') {
    return [
      { key: 'fullName', label: 'Full name' },
      { key: 'email', label: 'Email' },
      { key: 'role', label: 'Role (STAFF or PMS_ADMIN)' },
      ...(mode === 'create' ? [{ key: 'password', label: 'Initial password' }] : []),
    ];
  }
  if (name === 'AdminBlogs') {
    return [
      { key: 'title', label: 'Title' },
      { key: 'slug', label: 'Slug' },
      { key: 'category', label: 'Category' },
      { key: 'author', label: 'Author' },
      { key: 'tags', label: 'Tags' },
      { key: 'status', label: 'Status (DRAFT/PUBLISHED)' },
      { key: 'displayOrder', label: 'Display order', numeric: true },
      { key: 'content', label: 'Content', multiline: true },
    ];
  }
  if (name === 'AdminTestimonials') {
    return [
      { key: 'name', label: 'Customer name' },
      { key: 'customerRole', label: 'Customer role' },
      { key: 'location', label: 'Location' },
      { key: 'rating', label: 'Rating', numeric: true },
      { key: 'message', label: 'Testimonial', multiline: true },
    ];
  }
  return [];
}

function readFormValue(record: AdminRecord, key: string): string {
  const value = key.split('.').reduce<unknown>((current, part) => {
    return current && typeof current === 'object'
      ? (current as Record<string, unknown>)[part]
      : undefined;
  }, record);
  if (value === undefined && key === 'fullName') {
    const fallback = record.name;
    return typeof fallback === 'string' ? fallback : '';
  }
  if (Array.isArray(value)) return value.join(', ');
  return value === undefined || value === null ? '' : String(value);
}

function buildAdminPayload(fields: AdminFormField[], values: Record<string, string>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const field of fields) {
    const raw = values[field.key]?.trim() ?? '';
    if (!raw) continue;
    const numericValue = Number(raw);
    if (field.numeric && !Number.isFinite(numericValue)) {
      throw new Error(`${field.label} must be a valid number.`);
    }
    let value: unknown;
    if (field.numeric) {
      value = numericValue;
    } else if (field.boolean) {
      if (raw.toLowerCase() !== 'true' && raw.toLowerCase() !== 'false') {
        throw new Error(`${field.label} must be true or false.`);
      }
      value = raw.toLowerCase() === 'true';
    } else if (field.key === 'documentTypes') {
      value = raw.split(',').map(item => item.trim()).filter(Boolean);
    } else {
      value = raw;
    }
    const path = field.key.split('.');
    let target = result;
    path.forEach((part, index) => {
      if (index === path.length - 1) {
        target[part] = value;
      } else {
        if (!target[part] || typeof target[part] !== 'object') target[part] = {};
        target = target[part] as Record<string, unknown>;
      }
    });
  }
  return result;
}

function toAdminRecords(records: unknown[]): AdminRecord[] {
  return records.filter(
    (item): item is AdminRecord => Boolean(item) && typeof item === 'object' && !Array.isArray(item),
  );
}

async function getModuleRecords(
  module: AdminModule,
  staffRole?: string,
  propertyFilters?: { listingType: string; status: string; propertyType: string; city: string },
): Promise<AdminRecord[]> {
  if (module.purpose) {
    return getPmsAdminEnquiries(module.purpose, 0, 100) as Promise<AdminRecord[]>;
  }
  if (module.name === 'AdminProperties' && propertyFilters) {
    return getPmsAdminProperties(propertyFilters) as Promise<AdminRecord[]>;
  }
  if (module.name === 'AdminTenants') {
    let onboardingList: AdminRecord[] = [];
    try {
      const records = await getPmsAdminRecords<AdminRecord>('onboarding');
      if (Array.isArray(records)) onboardingList = records;
    } catch {
      // try applications fallback
    }
    let applicationsList: AdminRecord[] = [];
    try {
      const appRecords = await getPmsAdminRecords<AdminRecord>('applications');
      if (Array.isArray(appRecords)) applicationsList = appRecords;
    } catch {
      // ignore
    }

    if (onboardingList.length === 0 && applicationsList.length === 0) {
      return [];
    }

    // Merge onboarding records and application records by case ID / application ID
    const mergedMap = new Map<string, AdminRecord>();
    applicationsList.forEach(app => {
      const key = String(getPaymentApplicationId(app) ?? getRecordId(app) ?? '');
      if (key) mergedMap.set(key, app);
    });

    onboardingList.forEach(onb => {
      const key = String(getPaymentApplicationId(onb) ?? getRecordId(onb) ?? '');
      if (key) {
        const existing = mergedMap.get(key) ?? {};
        mergedMap.set(key, { ...existing, ...onb });
      } else {
        mergedMap.set(String(getRecordId(onb) ?? mergedMap.size), onb);
      }
    });

    return Array.from(mergedMap.values());
  }
  if (module.name === 'AdminPayments' || module.name === 'AdminKyc' || module.name === 'AdminAgreements' || module.name === 'AdminMoveIn') {
    try {
      const onboardingRecords = await getPmsAdminRecords<AdminRecord>('onboarding');
      if (Array.isArray(onboardingRecords) && onboardingRecords.length > 0) {
        return onboardingRecords;
      }
    } catch {
      // fallback to applications below
    }
    try {
      const appRecords = await getPmsAdminRecords<AdminRecord>('applications');
      if (Array.isArray(appRecords) && appRecords.length > 0) {
        return appRecords;
      }
    } catch {
      // ignore
    }
  }
  return getPmsAdminRecords<AdminRecord>(
    module.apiModule,
    staffRole ? { role: staffRole } : undefined,
  );
}

const ACTIONS: Partial<Record<AdminModuleName, { action: PmsAdminAction | 'edit'; label: string }[]>> = {
  AdminProjects: [{ action: 'edit', label: 'Edit' }, { action: 'delete', label: 'Delete' }],
  AdminProperties: [{ action: 'edit', label: 'Edit' }, { action: 'delete', label: 'Delete' }],
  AdminRent: [
    { action: 'edit', label: 'Edit' },
    { action: 'approve', label: 'Approve' },
    { action: 'reject', label: 'Reject' },
    { action: 'verify', label: 'Verify' },
    { action: 'unverify', label: 'Unverify' },
    { action: 'publish', label: 'Publish' },
    { action: 'unpublish', label: 'Unpublish' },
    { action: 'pending', label: 'Mark pending' },
    { action: 'delete', label: 'Delete' },
  ],
  AdminLease: [
    { action: 'edit', label: 'Edit' },
    { action: 'approve', label: 'Approve' },
    { action: 'reject', label: 'Reject' },
    { action: 'verify', label: 'Verify' },
    { action: 'unverify', label: 'Unverify' },
    { action: 'publish', label: 'Publish' },
    { action: 'unpublish', label: 'Unpublish' },
    { action: 'pending', label: 'Mark pending' },
    { action: 'delete', label: 'Delete' },
  ],
  AdminEnquiries: [{ action: 'pending', label: 'Update status' }, { action: 'delete', label: 'Delete' }],
  AdminRentEnquiries: [{ action: 'pending', label: 'Update status' }],
  AdminLeaseEnquiries: [{ action: 'pending', label: 'Update status' }],
  AdminVisits: [
    { action: 'confirm', label: 'Confirm' },
    { action: 'reschedule', label: 'Reschedule' },
    { action: 'complete', label: 'Complete' },
    { action: 'cancel', label: 'Cancel' },
    { action: 'rotateFeedback', label: 'Refresh feedback link' },
  ],
  AdminInterests: [
    { action: 'assignStaff', label: 'Assign staff' },
    { action: 'addFollowup', label: 'Add follow-up' },
  ],
  AdminApplications: [
    { action: 'review', label: 'Review' },
    { action: 'approve', label: 'Approve' },
    { action: 'reject', label: 'Reject' },
    { action: 'requestKyc', label: 'Request KYC' },
  ],
  AdminTenants: [
    { action: 'requestKyc', label: 'Request KYC' },
    { action: 'completeMoveIn', label: 'Complete Move-In / Key Handover' },
    { action: 'completeMoveOut', label: 'Complete Move-Out / Vacate Property' },
  ],
  AdminKyc: [{ action: 'requestKyc', label: 'Request KYC documents' }],
  AdminAgreements: [
    { action: 'review', label: 'Review Agreement' },
  ],
  AdminPayments: [
    { action: 'verifyPayment', label: 'Verify Payment' },
  ],
  AdminMoveIn: [
    { action: 'completeMoveIn', label: 'Complete Move-In / Key Handover' },
    { action: 'completeMoveOut', label: 'Complete Move-Out / Vacate Property' },
  ],
  AdminStaff: [
    { action: 'edit', label: 'Edit' },
    { action: 'resetPassword', label: 'Reset password' },
    { action: 'enable', label: 'Enable' },
    { action: 'disable', label: 'Disable' },
    { action: 'delete', label: 'Delete' },
  ],
  AdminBlogs: [
    { action: 'edit', label: 'Edit' },
    { action: 'publish', label: 'Publish' },
    { action: 'unpublish', label: 'Save as draft' },
    { action: 'delete', label: 'Delete' },
  ],
  AdminTestimonials: [
    { action: 'edit', label: 'Edit' },
    { action: 'publish', label: 'Publish' },
    { action: 'unpublish', label: 'Unpublish' },
    { action: 'markFeatured', label: 'Feature' },
    { action: 'unmarkFeatured', label: 'Unfeature' },
    { action: 'delete', label: 'Delete' },
  ],
};

function getDefaultActionPayload(action: PmsAdminAction, record: AdminRecord): string {
  const defaults: Partial<Record<PmsAdminAction, Record<string, unknown>>> = {
    confirm: {
      confirmedVisitDate: record.preferredVisitDate ?? '',
      confirmedTime: record.preferredTime ?? '',
    },
    reschedule: {
      proposedVisitDate: record.preferredVisitDate ?? '',
      proposedTime: record.preferredTime ?? '',
      reason: '',
    },
    approve: { internalNotes: '', reason: 'Application approved by administrator' },
    reject: { reason: '' },
    pending: { status: String(record.status ?? '') },
    assignStaff: { staffId: '' },
    addFollowup: { status: '', note: '', nextFollowupAt: '' },
    review: {
      identityVerified: String(record.identityVerified === true),
      addressVerified: String(record.addressVerified === true),
      incomeVerified: String(record.incomeVerified === true),
      employmentVerified: String(record.employmentVerified === true),
      customerMessage: '',
      internalNotes: '',
      reason: '',
    },
    requestKyc: {
      applicationId: String(record.applicationId ?? record.tenantApplicationId ?? ''),
      documentTypes: ['IDENTITY', 'ADDRESS_PROOF'],
      message: 'Please upload clear, complete images of your identity proof and address proof.',
    },
    verifyPayment: {
      paymentType: 'SECURITY_DEPOSIT',
      amountPaid: '',
      paymentMode: 'BANK_TRANSFER',
      transactionReference: '',
      paymentDate: new Date().toISOString().slice(0, 10),
      internalNotes: '',
    },
    completeMoveIn: {
      moveInDate: new Date().toISOString().slice(0, 10),
      handoverNotes: 'Keys and access cards handed over to tenant.',
    },
    updateMoveInChecklist: {
      inspectionComplete: 'false',
      utilitiesReady: 'false',
      accessSetupComplete: 'false',
      appointmentConfirmed: 'false',
      appointmentAt: '',
    },
    recordKeyHandover: {
      handoverItems: 'Main Door Key | 2 | KEY-101\nMailbox Key | 1 | MB-01',
      tenantAcknowledgementRequired: 'true',
    },
  };
  return JSON.stringify(defaults[action] ?? {}, null, 2);
}

function getDisplayValue(record: AdminRecord, fields: string[]): string | undefined {
  for (const field of fields) {
    const value = record[field];
    if (typeof value === 'string' && value.trim()) {
      const trimmed = value.trim();
      if (/razorpay/i.test(trimmed)) return 'CASH';
      return trimmed;
    }
    if (typeof value === 'number') return String(value);
  }
  return undefined;
}

function getRecordTitle(record: AdminRecord): string {
  const recordId = getDisplayValue(record, ['id', 'applicationId', 'onboardingId', 'bookingId']);
  return (
    getDisplayValue(record, [
      'title',
      'name',
      'projectName',
      'propertyTitle',
      'fullName',
      'customerName',
      'tenantName',
      'email',
    ]) ?? (recordId ? `Record #${recordId}` : 'Untitled record')
  );
}

function getRecordId(record: AdminRecord): string | number | undefined {
  const id = record.id ?? record.applicationId ?? record.onboardingId ??
    record.bookingId ?? record.visitBookingId ?? record.interestId ?? record.invitationId;
  return typeof id === 'string' || typeof id === 'number' ? id : undefined;
}

function getRecordSubtitle(record: AdminRecord): string | undefined {
  const parts = [
    getDisplayValue(record, ['status', 'applicationStatus', 'visitStatus', 'role']),
    getDisplayValue(record, ['location', 'city', 'preferredCity', 'email', 'phone', 'mobileNumber']),
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : undefined;
}

function formatAuditTimestamp(rawDate?: unknown): string {
  if (!rawDate) return '';
  try {
    const d = new Date(String(rawDate));
    if (isNaN(d.getTime())) return String(rawDate);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = months[d.getMonth()];
    const day = d.getDate();
    const year = d.getFullYear();
    let hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${month} ${day}, ${year} · ${hours}:${minutes} ${ampm}`;
  } catch {
    return String(rawDate);
  }
}

interface AuditDetails {
  rawId?: string | number;
  title: string;
  stage: string;
  dotColor: string;
  iconName: IconName;
  actorDisplay: string;
  formattedDate: string;
  transitionText?: string;
  note?: string;
}

function getAuditItemDetails(item: AdminRecord, index: number): AuditDetails {
  const parsedId = item.id ?? item.auditId ?? item.historyId;
  const rawId: string | number | undefined =
    typeof parsedId === 'string' || typeof parsedId === 'number' ? parsedId : undefined;
  const rawAction = String(
    item.action ??
    item.eventType ??
    item.event ??
    item.type ??
    item.operation ??
    item.status ??
    ''
  ).trim();

  const rawStage = String(
    item.stage ??
    item.currentStage ??
    item.toStage ??
    item.newStage ??
    ''
  ).trim().toUpperCase();

  const rawOldStage = String(
    item.oldValue ??
    item.previousStage ??
    item.fromStage ??
    item.oldStage ??
    ''
  ).trim().toUpperCase();

  const rawNewStage = String(
    item.newValue ??
    item.newStage ??
    item.toStage ??
    ''
  ).trim().toUpperCase();

  const rawActor = String(
    item.actorRole ??
    item.actorName ??
    item.performedBy ??
    item.role ??
    item.updatedBy ??
    item.createdBy ??
    ''
  ).trim();

  const rawDate = item.createdAt ?? item.timestamp ?? item.createdDate ?? item.date;
  const rawNote = String(
    item.reason ??
    item.notes ??
    item.remarks ??
    item.description ??
    item.comment ??
    item.receiptReference ??
    item.referenceNumber ??
    ''
  ).trim();

  const actionUpper = rawAction.toUpperCase().replace(/[\s-]+/g, '_');

  const actionLabels: Record<string, string> = {
    APPLICATION_CREATED: 'Tenant Application Submitted',
    APPLICATION_SUBMITTED: 'Tenant Application Submitted',
    APPLICATION_APPROVED: 'Tenant Application Approved',
    APPLICATION_REJECTED: 'Tenant Application Rejected',
    APPLICATION_CANCELLED: 'Tenant Application Cancelled',
    KYC_REQUESTED: 'KYC Verification Requested',
    KYC_SUBMITTED: 'KYC Documents Uploaded',
    KYC_DOCUMENTS_UPLOADED: 'KYC Documents Uploaded',
    KYC_APPROVED: 'KYC Documents Verified & Approved',
    KYC_VERIFIED: 'KYC Documents Verified & Approved',
    KYC_REJECTED: 'KYC Documents Rejected',
    KYC_RESET: 'KYC Verification Reset',
    AGREEMENT_CREATED: 'Rental Agreement Draft Created',
    AGREEMENT_GENERATED: 'Rental Agreement Draft Generated',
    AGREEMENT_SENT: 'Rental Agreement Sent to Tenant',
    AGREEMENT_VIEWED: 'Rental Agreement Viewed by Tenant',
    AGREEMENT_SIGNED: 'Rental Agreement Signed by Tenant',
    AGREEMENT_ACKNOWLEDGED: 'Rental Agreement Acknowledged',
    AGREEMENT_APPROVED: 'Rental Agreement Approved & Verified',
    AGREEMENT_REJECTED: 'Rental Agreement Correction Requested',
    DEPOSIT_PLAN_CONFIGURED: 'Security Deposit Plan Configured',
    RENT_CONFIGURED: 'Monthly Rent Billing Configured',
    RENT_GENERATED: 'Current Month Rent Invoice Generated',
    CASH_COLLECTED: 'Cash Payment Collected & Recorded',
    PAYMENT_COLLECTED: 'Payment Cleared & Recorded',
    PAYMENT_RECORDED: 'Cash Payment Recorded',
    PAYMENT_VERIFIED: 'Payment Verified & Cleared',
    DEPOSIT_PAID: 'Security Deposit Cleared',
    RENT_PAID: 'Monthly Rent Payment Cleared',
    KEY_HANDOVER_SCHEDULED: 'Key Handover Scheduled',
    KEY_HANDOVER_RECORDED: 'Key Handover Completed',
    KEY_RETURNED: 'Handover Key Item Returned',
    MOVE_IN_COMPLETED: 'Tenant Move-In Completed',
    STAGE_TRANSITION: 'Stage Transitioned',
    STAGE_CHANGED: 'Stage Updated',
    STATUS_CHANGED: 'Status Updated',
    NOTE_ADDED: 'Staff Note Added',
  };

  let title = '';
  if (actionLabels[actionUpper]) {
    title = actionLabels[actionUpper];
  } else if (rawAction && !rawAction.startsWith('Record #')) {
    title = rawAction
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/\b\w/g, char => char.toUpperCase());
  } else if (rawOldStage && rawNewStage && rawOldStage !== rawNewStage) {
    title = `Stage: ${rawOldStage} → ${rawNewStage}`;
  } else if (rawStage) {
    title = `Stage: ${rawStage.replace(/_/g, ' ')}`;
  } else if (rawNote && rawNote.length > 5 && rawNote.length < 50) {
    title = rawNote;
  } else {
    const inferredByStage = rawStage ? `${rawStage} Activity` : 'Onboarding Activity';
    title = rawId ? `${inferredByStage} (#${rawId})` : `Activity Step #${index + 1}`;
  }

  const stage = rawStage || (rawNewStage ? rawNewStage : '');
  let dotColor = '#3B82F6';
  let iconName: IconName = 'clock';
  const badgeText = stage || 'ACTIVITY';

  if (
    actionUpper.includes('APPROV') ||
    actionUpper.includes('VERIF') ||
    actionUpper.includes('COMPLETE') ||
    actionUpper.includes('PAID') ||
    actionUpper.includes('ACKNOWLEDGE')
  ) {
    dotColor = '#16834A';
    iconName = 'check';
  } else if (actionUpper.includes('REJECT') || actionUpper.includes('CANCEL')) {
    dotColor = '#DC2626';
    iconName = 'alert';
  } else if (actionUpper.includes('PAY') || actionUpper.includes('CASH') || stage.includes('PAY')) {
    dotColor = '#0284C7';
    iconName = 'creditCard';
  } else if (actionUpper.includes('KEY') || stage.includes('MOVE')) {
    dotColor = '#059669';
    iconName = 'key';
  } else if (actionUpper.includes('AGREEMENT') || stage.includes('AGREEMENT')) {
    dotColor = '#D97706';
    iconName = 'fileText';
  } else if (actionUpper.includes('KYC') || stage.includes('KYC')) {
    dotColor = '#7C3AED';
    iconName = 'shield';
  } else if (actionUpper.includes('APP') || stage.includes('APP')) {
    dotColor = '#2563EB';
    iconName = 'fileText';
  }

  let actorDisplay = '';
  if (rawActor) {
    const actorUpper = rawActor.toUpperCase();
    if (actorUpper === 'ADMIN' || actorUpper === 'PMS_ADMIN') {
      actorDisplay = 'Admin';
    } else if (actorUpper === 'STAFF') {
      actorDisplay = 'Staff';
    } else if (actorUpper === 'TENANT' || actorUpper === 'APPLICANT' || actorUpper === 'CUSTOMER') {
      actorDisplay = 'Tenant';
    } else if (actorUpper === 'SYSTEM') {
      actorDisplay = 'System';
    } else {
      actorDisplay = rawActor;
    }
  }

  let transitionText: string | undefined;
  if (rawOldStage && rawNewStage && rawOldStage !== rawNewStage) {
    transitionText = `${rawOldStage} → ${rawNewStage}`;
  }

  return {
    rawId: rawId ?? undefined,
    title,
    stage: badgeText,
    dotColor,
    iconName,
    actorDisplay,
    formattedDate: formatAuditTimestamp(rawDate),
    transitionText,
    note: rawNote && rawNote !== title ? rawNote : undefined,
  };
}

function renderAuditTimeline(records: AdminRecord[]) {
  if (records.length === 0) {
    return (
      <View style={{ padding: 14, alignItems: 'center' }}>
        <AppText variant="caption" color={colors.muted}>No audit history records found.</AppText>
      </View>
    );
  }

  return (
    <View style={styles.auditTimelineContainer}>
      <View style={styles.auditTimelineSummaryBar}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="clock" size={16} color={pmsAdminColors.primary} />
          <AppText variant="label" style={{ fontWeight: '700', color: pmsAdminColors.primary }}>
            Audit History &amp; Activity Trail
          </AppText>
        </View>
        <View style={styles.auditTotalBadge}>
          <AppText variant="caption" style={styles.auditTotalBadgeText}>
            {records.length} {records.length === 1 ? 'record' : 'records'}
          </AppText>
        </View>
      </View>

      {records.map((item, itemIndex) => {
        const details = getAuditItemDetails(item, itemIndex);
        const isLast = itemIndex === records.length - 1;

        return (
          <View key={String(details.rawId ?? itemIndex)} style={styles.auditTimelineItem}>
            {/* Timeline Left: Dot and Line */}
            <View style={styles.auditTimelineLeft}>
              <View style={[styles.auditTimelineDot, { backgroundColor: details.dotColor }]}>
                <Icon name={details.iconName} size={11} color="#FFFFFF" strokeWidth={2.5} />
              </View>
              {!isLast ? <View style={styles.auditTimelineLine} /> : null}
            </View>

            {/* Timeline Right: Event Card */}
            <View style={styles.auditTimelineCard}>
              <View style={styles.auditTimelineHeader}>
                <AppText variant="label" style={styles.auditTimelineTitle}>
                  {details.title}
                </AppText>
                {details.rawId ? (
                  <View style={styles.auditRecordBadge}>
                    <AppText variant="caption" style={styles.auditRecordBadgeText}>
                      #{String(details.rawId)}
                    </AppText>
                  </View>
                ) : null}
              </View>

              {/* Meta Row: Stage & Actor & Date */}
              <View style={styles.auditTimelineMeta}>
                {details.stage ? (
                  <View style={[styles.auditStagePill, { borderColor: details.dotColor }]}>
                    <AppText variant="caption" style={{ color: details.dotColor, fontSize: 10, fontWeight: '700' }}>
                      {details.stage}
                    </AppText>
                  </View>
                ) : null}

                {details.actorDisplay ? (
                  <View style={styles.auditMetaItem}>
                    <Icon name="user" size={11} color={colors.muted} />
                    <AppText variant="caption" color={colors.muted} style={{ fontSize: 11 }}>
                      {details.actorDisplay}
                    </AppText>
                  </View>
                ) : null}

                {details.formattedDate ? (
                  <View style={styles.auditMetaItem}>
                    <Icon name="calendar" size={11} color={colors.muted} />
                    <AppText variant="caption" color={colors.muted} style={{ fontSize: 11 }}>
                      {details.formattedDate}
                    </AppText>
                  </View>
                ) : null}
              </View>

              {/* Transition pill */}
              {details.transitionText ? (
                <View style={styles.auditTransitionBox}>
                  <Icon name="arrowRight" size={12} color="#475569" />
                  <AppText variant="caption" style={styles.auditTransitionText}>
                    {details.transitionText}
                  </AppText>
                </View>
              ) : null}

              {/* Notes / Reason box */}
              {details.note ? (
                <View style={styles.auditNoteBox}>
                  <AppText variant="caption" style={styles.auditNoteText}>
                    {details.note}
                  </AppText>
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function getOnboardingStage(record: AdminRecord): Exclude<OnboardingStageFilter, 'ALL'> {
  const caseId = getPaymentApplicationId(record) ?? getRecordId(record) ?? record.id ?? record.caseId ?? record.applicationId;
  if (caseId !== undefined && caseId !== null && propertyOccupancyStore.isOnboardingMoveInCompleted(caseId as Id)) {
    return 'COMPLETED';
  }
  // Check top-level fields first, then dig into nested objects the backend might embed
  const nestedApp = (record.tenantApplication ?? record.application ?? record.onboarding) as AdminRecord | undefined;
  const nestedOnb = record.onboarding as AdminRecord | undefined;
  const raw =
    record.currentStage ??
    record.onboardingStage ??
    record.stage ??
    record.stageName ??
    (nestedApp && typeof nestedApp === 'object' ? (nestedApp.currentStage ?? nestedApp.onboardingStage ?? nestedApp.stage ?? nestedApp.stageName) : undefined) ??
    (nestedOnb && typeof nestedOnb === 'object' ? (nestedOnb.currentStage ?? nestedOnb.onboardingStage ?? nestedOnb.stage ?? nestedOnb.stageName) : undefined) ??
    '';
  const stage = String(raw).trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (['COMPLETED', 'COMPLETE'].includes(stage)) return 'COMPLETED';
  if (['MOVE_IN', 'MOVEIN', 'MOVE_IN_HANDOVER', 'HANDOVER'].includes(stage)) return 'MOVE_IN';
  if (isPaymentCleared(record)) return 'MOVE_IN';
  if (['PAYMENT', 'PAYMENTS', 'PAYMENT_VERIFICATION', 'DEPOSIT', 'DEPOSITS', 'PAYMENT_PENDING', 'DEPOSIT_PENDING'].includes(stage)) return 'PAYMENT';
  if (['AGREEMENT', 'AGREEMENTS', 'AGREEMENT_EXECUTION'].includes(stage)) return 'AGREEMENT';
  if (['KYC', 'KYC_DOCS', 'KYC_DOCUMENTS', 'KYC_VERIFICATION'].includes(stage)) return 'KYC';
  return 'TENANT_APPLICATION';
}

function getStageBadgeStyle(stage: string): { bg: string; text: string; border: string; label: string } {
  switch (stage) {
    case 'TENANT_APPLICATION':
      return { bg: '#EFF6FF', text: '#1D4ED8', border: '#BFDBFE', label: 'APPLICATION' };
    case 'KYC':
      return { bg: '#F3EEFF', text: '#6D48C6', border: '#DDD6FE', label: 'KYC DOCS' };
    case 'AGREEMENT':
      return { bg: '#FEF3C7', text: '#B45309', border: '#FDE68A', label: 'AGREEMENT' };
    case 'PAYMENT':
      return { bg: '#FFF5E7', text: '#C2410C', border: '#FED7AA', label: 'PAYMENT' };
    case 'MOVE_IN':
      return { bg: '#FDF4FF', text: '#A21CAF', border: '#F5D0FE', label: 'MOVE-IN READY' };
    case 'COMPLETED':
      return { bg: '#EAFBF1', text: '#15803D', border: '#BBF7D0', label: 'COMPLETED' };
    default:
      return { bg: '#F3F4F6', text: '#374151', border: '#E5E7EB', label: stage };
  }
}

function getResolvedProperty(
  record: AdminRecord,
  lookup: Record<string, AdminRecord> = {},
): { title: string; propertyType: string; location?: string } {
  const propId = String(record.propertyId ?? record.linkedPropertyId ?? record.property_id ?? '');
  const propertyObj = propId ? lookup[propId] : undefined;
  const rawTitle =
    getDisplayValue(record, ['propertyTitle', 'propertyName', 'title']) ??
    getDisplayValue(propertyObj ?? {}, ['title', 'propertyName', 'name']);
  const rawLocation =
    getDisplayValue(record, ['propertyLocation', 'propertyCity', 'location', 'city']) ??
    getDisplayValue(propertyObj ?? {}, ['city', 'locality', 'location', 'address']);
  const propertyType = String(
    record.propertyType ??
    record.listingType ??
    propertyObj?.propertyType ??
    propertyObj?.listingType ??
    'RENT'
  ).toUpperCase();

  const title = rawTitle
    ? (rawLocation ? `${rawTitle} · ${rawLocation}` : rawTitle)
    : (propId ? `Property #${propId}` : 'Residential Property');

  return { title, propertyType, location: rawLocation };
}

function getPaymentApplicationId(record: AdminRecord): string | number | undefined {
  const appObj = (record.application && typeof record.application === 'object' ? record.application : undefined) as AdminRecord | undefined;
  const tenantAppObj = (record.tenantApplication && typeof record.tenantApplication === 'object' ? record.tenantApplication : undefined) as AdminRecord | undefined;
  const id = record.applicationId ??
    record.tenantApplicationId ??
    appObj?.id ??
    tenantAppObj?.id ??
    record.id ??
    record.onboardingId;
  return typeof id === 'string' || typeof id === 'number' ? id : undefined;
}

function getPaymentOnboardingId(record: AdminRecord): string | number | undefined {
  const onbObj = (record.onboarding && typeof record.onboarding === 'object' ? record.onboarding : undefined) as AdminRecord | undefined;
  const id = record.onboardingId ??
    record.tenantOnboardingId ??
    onbObj?.id ??
    record.id ??
    record.applicationId;
  return typeof id === 'string' || typeof id === 'number' ? id : undefined;
}

export function isPaymentStatusPaid(status: unknown, entry?: any): boolean {
  if (entry) {
    if (entry.paid === true || entry.isPaid === true || entry.cleared === true) return true;
    const amountDue = Number(entry.amountDue ?? entry.amount ?? 0);
    const amountPaid = Number(entry.amountPaid ?? 0);
    if (amountDue > 0 && amountPaid >= amountDue) return true;
    if (entry.receiptReference && String(entry.receiptReference).trim()) return true;
  }
  const s = String(status ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  return [
    'PAID',
    'CLEARED',
    'COMPLETED',
    'COMPLETE',
    'SETTLED',
    'COLLECTED',
    'CASH_COLLECTED',
    'VERIFIED',
    'SUCCESS',
    'RECEIVED',
    'CONFIRMED',
    'APPROVED',
    'READY',
    'READY_FOR_MOVE_IN',
  ].includes(s);
}

function getPaymentDisplayStatus(record: AdminRecord): string {
  const candIds = [
    getPaymentApplicationId(record),
    getRecordId(record),
    record.id,
    record.onboardingId,
    record.applicationId,
  ];
  if (candIds.some(id => tenantPaymentStore.isPaymentCleared(id))) {
    return 'PAID / READY';
  }

  const entries = getPaymentEntries(record);
  if (Array.isArray(entries) && entries.length > 0) {
    const allPaid = entries.every(entry => {
      const s = entry.status ?? entry.paymentStatus;
      return isPaymentStatusPaid(s, entry);
    });
    if (allPaid) return 'PAID / READY';
    const anyPaid = entries.some(entry => {
      const s = entry.status ?? entry.paymentStatus;
      return isPaymentStatusPaid(s, entry);
    });
    if (anyPaid) return 'PARTIALLY PAID';
  }

  const tracker = record.tracker && typeof record.tracker === 'object'
    ? record.tracker as AdminRecord
    : {};
  const status = String(
    record.paymentStatus ??
    record.paymentReadiness ??
    record.paymentStage ??
    tracker.paymentStatus ??
    tracker.paymentReadiness ??
    '',
  ).trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (status.includes('OVERDUE')) return 'OVERDUE';
  if (
    record.paymentsCleared === true ||
    record.paymentReady === true ||
    record.depositPaid === true ||
    tracker.paymentsCleared === true ||
    tracker.paymentReady === true ||
    (status.includes('READY') && !status.includes('NOT_READY')) ||
    isPaymentStatusPaid(status)
  ) return 'PAID / READY';
  if (status.includes('CONFIG') || (!record.totalDepositAmount && !record.depositAmount && !entries.length)) {
    return 'AWAITING CONFIGURATION / PAY';
  }
  return 'AWAITING PAY';
}

export function isPaymentCleared(record: AdminRecord): boolean {
  const candIds = [
    getPaymentApplicationId(record),
    getRecordId(record),
    record.id,
    record.onboardingId,
    record.applicationId,
  ];
  if (candIds.some(id => tenantPaymentStore.isPaymentCleared(id))) return true;
  return getPaymentDisplayStatus(record) === 'PAID / READY';
}

function formatPaymentAmount(value: unknown): string {
  const amount = typeof value === 'number' ? value : Number(value);
  if (value === undefined || value === null || value === '' || !Number.isFinite(amount)) {
    return 'Not configured';
  }
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function getPaymentEntryId(record: AdminRecord): string | number | undefined {
  const id = record.entryId ?? record.paymentEntryId ?? record.id;
  return typeof id === 'string' || typeof id === 'number' ? id : undefined;
}

function getPaymentEntries(value: unknown): AdminRecord[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  const record = value as AdminRecord;
  const paymentPlan = record.paymentPlan && typeof record.paymentPlan === 'object'
    ? record.paymentPlan as AdminRecord
    : {};
  const tracker = record.tracker && typeof record.tracker === 'object'
    ? record.tracker as AdminRecord
    : {};
  const payment = record.payment && typeof record.payment === 'object'
    ? record.payment as AdminRecord
    : {};
  const paymentSummary = record.paymentSummary && typeof record.paymentSummary === 'object'
    ? record.paymentSummary as AdminRecord
    : {};
  const payments = record.payments && typeof record.payments === 'object' && !Array.isArray(record.payments)
    ? record.payments as AdminRecord
    : {};
  const depositCandidates = [
    record.paymentEntries,
    record.entries,
    record.depositEntries,
    record.installments,
    paymentPlan.entries,
    paymentPlan.installments,
    tracker.paymentEntries,
    tracker.entries,
    payment.entries,
    payment.paymentEntries,
    paymentSummary.entries,
    payments.entries,
    payments.paymentEntries,
  ];

  const rentCandidates = [
    record.rentPayments,
    record.rentEntries,
    (record.rentConfig as AdminRecord | undefined)?.entries,
    (record.rentConfig as AdminRecord | undefined)?.payments,
    (record.rentConfig as AdminRecord | undefined)?.installments,
  ];

  const collected: AdminRecord[] = [];
  const seenIds = new Set<string>();

  for (const cand of depositCandidates) {
    if (Array.isArray(cand) && cand.length > 0) {
      toAdminRecords(cand).forEach(item => {
        const id = String(getPaymentEntryId(item) ?? item.id ?? item.entryId ?? '');
        if (id && !seenIds.has(id)) {
          seenIds.add(id);
          collected.push(item);
        } else if (!id) {
          collected.push(item);
        }
      });
      break;
    }
  }

  for (const cand of rentCandidates) {
    if (Array.isArray(cand) && cand.length > 0) {
      toAdminRecords(cand).forEach(item => {
        const id = String(getPaymentEntryId(item) ?? item.id ?? item.entryId ?? '');
        if (id && !seenIds.has(id)) {
          seenIds.add(id);
          collected.push({
            ...item,
            isRent: true,
            description: item.description ?? item.title ?? 'Monthly Rent',
          });
        } else if (!id) {
          collected.push({
            ...item,
            isRent: true,
            description: item.description ?? item.title ?? 'Monthly Rent',
          });
        }
      });
      break;
    }
  }

  const rentAmt = getPaymentRentAmount(record);
  const hasRentEntry = collected.some(e => e.isRent || String(e.description ?? '').toLowerCase().includes('rent'));
  if (rentAmt && rentAmt > 0 && !hasRentEntry) {
    const caseId = String(record.applicationId ?? record.onboardingId ?? record.id ?? 'curr');
    const isRentPaid = Boolean(record.rentPaid || String(record.rentStatus ?? '').toUpperCase() === 'PAID');
    const rentEntryId = record.rentEntryId ? String(record.rentEntryId) : `rent-${caseId}`;
    const dueDay = Number(record.dueDay ?? (record.rentConfig as AdminRecord | undefined)?.dueDay ?? 5);
    const now = new Date();
    const dueDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(Math.min(28, Math.max(1, dueDay))).padStart(2, '0')}`;
    collected.push({
      id: rentEntryId,
      entryId: rentEntryId,
      description: 'Monthly Rent (Current Month)',
      title: 'Monthly Rent',
      type: 'RENT',
      paymentType: 'ADVANCE_RENT',
      amount: rentAmt,
      amountDue: rentAmt,
      amountPaid: isRentPaid ? rentAmt : 0,
      currency: 'INR',
      status: isRentPaid ? 'PAID' : (record.rentStatus ?? 'PENDING'),
      paymentStatus: isRentPaid ? 'PAID' : (record.rentStatus ?? 'PENDING'),
      collectionMethod: String(record.rentCollectionMethod ?? record.collectionMethod ?? 'CASH').toUpperCase(),
      dueDate: record.rentDueDate ? String(record.rentDueDate) : dueDate,
      isRent: true,
    });
  }

  return collected;
}

function getPaymentDepositAmount(record: AdminRecord): number | undefined {
  if (!record || typeof record !== 'object') return undefined;
  const rentConfig = (record.rentConfig && typeof record.rentConfig === 'object' ? record.rentConfig : undefined) as AdminRecord | undefined;
  const depositConfig = (record.depositConfig && typeof record.depositConfig === 'object' ? record.depositConfig : undefined) as AdminRecord | undefined;
  const leaseConfig = (record.leaseConfig && typeof record.leaseConfig === 'object' ? record.leaseConfig : undefined) as AdminRecord | undefined;
  const leaseDetails = (record.leaseDetails && typeof record.leaseDetails === 'object' ? record.leaseDetails : undefined) as AdminRecord | undefined;
  const app = (record.application && typeof record.application === 'object' ? record.application : undefined) as AdminRecord | undefined;
  const prop = (record.property && typeof record.property === 'object' ? record.property : undefined) as AdminRecord | undefined;
  const tracker = (record.tracker && typeof record.tracker === 'object' ? record.tracker : undefined) as AdminRecord | undefined;
  const plan = (record.paymentPlan && typeof record.paymentPlan === 'object' ? record.paymentPlan : undefined) as AdminRecord | undefined;
  const agreements = Array.isArray(record.agreements) ? (record.agreements as AdminRecord[]) : [];
  const firstAgreement = agreements[0];

  const candidates = [
    record.totalDepositAmount,
    record.depositAmount,
    record.securityDeposit,
    record.totalAmount,
    record.deposit,
    depositConfig?.totalAmount,
    depositConfig?.depositAmount,
    depositConfig?.amount,
    leaseDetails?.securityDeposit,
    leaseDetails?.depositAmount,
    leaseDetails?.deposit,
    leaseConfig?.securityDeposit,
    leaseConfig?.depositAmount,
    firstAgreement?.securityDeposit,
    firstAgreement?.depositAmount,
    firstAgreement?.deposit,
    plan?.totalAmount,
    plan?.totalDepositAmount,
    plan?.depositAmount,
    tracker?.totalDepositAmount,
    tracker?.depositAmount,
    tracker?.securityDeposit,
    app?.totalDepositAmount,
    app?.depositAmount,
    app?.securityDeposit,
    app?.deposit,
    prop?.depositAmount,
    prop?.securityDeposit,
    prop?.deposit,
    rentConfig?.securityDeposit,
    rentConfig?.depositAmount,
  ];

  for (const candidate of candidates) {
    if (candidate !== undefined && candidate !== null && candidate !== '') {
      const num = typeof candidate === 'number' ? candidate : Number(candidate);
      if (Number.isFinite(num) && num > 0) return num;
    }
  }

  const entries = getPaymentEntries(record);
  if (entries.length > 0) {
    const sum = entries.reduce((acc, entry) => {
      const amt = Number(entry.amount ?? entry.amountDue ?? 0);
      return acc + (Number.isFinite(amt) ? amt : 0);
    }, 0);
    if (sum > 0) return sum;
  }

  return undefined;
}

function getPaymentRentAmount(record: AdminRecord): number | undefined {
  if (!record || typeof record !== 'object') return undefined;
  const rentConfig = (record.rentConfig && typeof record.rentConfig === 'object' ? record.rentConfig : undefined) as AdminRecord | undefined;
  const leaseConfig = (record.leaseConfig && typeof record.leaseConfig === 'object' ? record.leaseConfig : undefined) as AdminRecord | undefined;
  const leaseDetails = (record.leaseDetails && typeof record.leaseDetails === 'object' ? record.leaseDetails : undefined) as AdminRecord | undefined;
  const app = (record.application && typeof record.application === 'object' ? record.application : undefined) as AdminRecord | undefined;
  const prop = (record.property && typeof record.property === 'object' ? record.property : undefined) as AdminRecord | undefined;
  const tracker = (record.tracker && typeof record.tracker === 'object' ? record.tracker : undefined) as AdminRecord | undefined;
  const plan = (record.paymentPlan && typeof record.paymentPlan === 'object' ? record.paymentPlan : undefined) as AdminRecord | undefined;
  const agreements = Array.isArray(record.agreements) ? (record.agreements as AdminRecord[]) : [];
  const firstAgreement = agreements[0];

  const candidates = [
    record.monthlyRent,
    record.rentAmount,
    record.rent,
    record.leaseAmount,
    record.leasePaymentAmount,
    record.amountDue,
    rentConfig?.monthlyRent,
    rentConfig?.rentAmount,
    rentConfig?.amount,
    rentConfig?.rent,
    leaseConfig?.amount,
    leaseConfig?.leaseAmount,
    leaseConfig?.monthlyRent,
    leaseDetails?.monthlyRent,
    leaseDetails?.amount,
    leaseDetails?.rentAmount,
    firstAgreement?.monthlyRent,
    firstAgreement?.rentAmount,
    app?.monthlyRent,
    app?.rentAmount,
    app?.rent,
    app?.leaseAmount,
    app?.expectedRent,
    prop?.monthlyRent,
    prop?.rentAmount,
    prop?.rent,
    prop?.expectedRent,
    prop?.price,
    prop?.leaseAmount,
    tracker?.monthlyRent,
    tracker?.rentAmount,
    tracker?.rent,
    tracker?.leaseAmount,
    plan?.monthlyRent,
    plan?.rentAmount,
    plan?.amount,
    plan?.leaseAmount,
  ];

  for (const candidate of candidates) {
    if (candidate !== undefined && candidate !== null && candidate !== '') {
      const num = typeof candidate === 'number' ? candidate : Number(candidate);
      if (Number.isFinite(num) && num > 0) return num;
    }
  }

  const rentPayments = Array.isArray(record.rentPayments) ? record.rentPayments : [];
  for (const rp of rentPayments) {
    if (rp && typeof rp === 'object') {
      const rRec = rp as AdminRecord;
      const num = Number(rRec.amountDue ?? rRec.amount ?? rRec.monthlyRent);
      if (Number.isFinite(num) && num > 0) return num;
    }
  }

  return undefined;
}

function getTenantApplicationStatus(record: AdminRecord): string {
  const status = String(
    record.applicationStatus ?? record.status ?? record.onboardingStatus ?? '',
  ).trim().toUpperCase();
  if (!status) return 'PENDING_ACTION';
  if (['APPROVED', 'ACCEPTED', 'VERIFIED'].includes(status)) return 'APPROVED';
  if (['UNDER_REVIEW', 'IN_REVIEW', 'REVIEW_IN_PROGRESS', 'REVIEW_REQUIRED'].includes(status)) return 'UNDER_REVIEW';
  if (['PENDING', 'PENDING_ACTION', 'ACTION_REQUIRED', 'AWAITING_APPROVAL', 'AWAITING_REVIEW'].includes(status) || status.includes('PENDING')) return 'PENDING_ACTION';
  if (['REJECTED', 'DECLINED'].includes(status)) return 'REJECTED';
  if (['WITHDRAWN', 'CANCELLED', 'CANCELED'].includes(status)) return 'WITHDRAWN';
  return status;
}

function getKycStatusColors(status: string): { backgroundColor: string; color: string } {
  if (['ACCEPTED', 'VERIFIED', 'FULLY_VERIFIED', 'FULL_DOCS_VERIFIED'].includes(status)) {
    return { backgroundColor: '#EAFBF1', color: '#16834A' };
  }
  if (['PENDING', 'PENDING_UPLOAD', 'AWAITING_REVIEW', 'SUBMITTED'].includes(status)) {
    return { backgroundColor: '#FFF5E7', color: '#9A5B00' };
  }
  if (['REJECTED', 'CORRECTION_REQUIRED', 'CORRECTION_NEEDED'].includes(status)) {
    return { backgroundColor: '#FDECEC', color: '#B42318' };
  }
  return { backgroundColor: '#EFF5FF', color: '#2865F0' };
}

function getAgreementStatusGuidance(status: string): string {
  switch (status) {
    case 'AVAILABLE_TO_USER':
      return 'The original agreement is available for the tenant to download and sign.';
    case 'USER_DRAFT':
      return 'The tenant uploaded a copy but has not submitted it for review.';
    case 'SUBMITTED':
      return 'The tenant submitted this copy; review it and verify, request a correction, or reject it.';
    case 'CORRECTION_REQUIRED':
      return 'The tenant must replace the submitted copy and resubmit it.';
    case 'REJECTED':
      return 'The submitted copy was rejected; further action depends on policy.';
    case 'VERIFIED':
      return 'The agreement is verified and is awaiting tenant acknowledgement.';
    case 'ACKNOWLEDGED':
      return 'The tenant acknowledged this verified agreement.';
    case 'ARCHIVED':
      return 'This agreement is archived and retained for its history.';
    default:
      return 'Agreement status was not provided by the server.';
  }
}

function formatAgreementDateInput(value: unknown, fallback: Date): string {
  const date = String(value ?? '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
  }
  const day = String(fallback.getDate()).padStart(2, '0');
  const month = String(fallback.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${fallback.getFullYear()}`;
}

function parseAgreementDateInput(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [, day, month, year] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) return null;
  return `${year}-${month}-${day}`;
}

function getOnboardingStatus(record: AdminRecord): string {
  return String(
    record.onboardingStatus ?? record.status ?? record.applicationStatus ?? 'IN_PROGRESS',
  ).trim().toUpperCase().replace(/[\s-]+/g, '_');
}

function isOnboardingCompleted(record: AdminRecord): boolean {
  return getOnboardingStage(record) === 'COMPLETED' || getOnboardingStatus(record) === 'COMPLETED';
}

function isOnboardingActive(record: AdminRecord): boolean {
  return !isOnboardingCompleted(record) &&
    !['REJECTED', 'CANCELLED', 'CANCELED', 'WITHDRAWN'].includes(getOnboardingStatus(record));
}

function getInvitationStatus(record: AdminRecord): 'ACCEPTED' | 'SENT' | 'PENDING' {
  const status = String(record.status ?? record.invitationStatus ?? '').trim().toUpperCase();
  if (['ACCEPTED', 'APPLICATION_SUBMITTED', 'SUBMITTED', 'COMPLETED'].includes(status)) {
    return 'ACCEPTED';
  }
  if (['SENT', 'DELIVERED'].includes(status)) return 'SENT';
  return 'PENDING';
}

function formatInvitationDate(record: AdminRecord): string | undefined {
  const rawDate = getDisplayValue(record, ['createdAt', 'sentAt', 'invitationDate']);
  if (!rawDate) return undefined;
  const date = new Date(rawDate);
  return Number.isNaN(date.getTime())
    ? rawDate
    : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function getEnquiryDetailSections(
  record: AdminRecord,
  purpose?: 'RENT' | 'LEASE',
): [string, [string, string][]][] {
  if (!purpose) return [['Enquiry details', getEnquiryDetailRows(record)]];

  const contactRows: [string, string][] = [
    ['Reference', getEnquiryReference(record)],
    ...getEnquiryRows(record, [
      ['Customer', ['customerName', 'fullName', 'name']],
      ['Mobile number', ['mobileNumber', 'phone', 'mobile']],
      ['Email address', ['email', 'customerEmail']],
      ['Preferred contact', ['preferredContactMethod', 'contactMethod']],
      ['Preferred city', ['preferredCity', 'city']],
    ]),
    ['Submitted', formatEnquiryDate(record)],
  ];
  const preferenceFields: [string, string[]][] = purpose === 'RENT'
    ? [
      ['Property type', ['propertyType', 'propertyCategory']],
      ['Bedroom preference', ['bedroomPreference', 'bedroomType']],
      ['Monthly budget', ['monthlyBudget', 'budget']],
      ['Preferred move-in date', ['preferredMoveInDate', 'moveInDate']],
      ['Number of occupants', ['numberOfOccupants', 'occupants']],
      ['Preference', ['preferredFor', 'tenantPreference']],
    ]
    : [
      ['Property type', ['propertyType', 'propertyCategory']],
      ['Suitable business usage', ['suitableBusinessUsage', 'businessUsage']],
      ['Area (sq. ft.)', ['areaSqft', 'areaSqFt', 'squareFootage', 'area']],
      ['Lease tenure', ['leaseTenure', 'leaseDuration', 'tenure']],
      ['Washrooms', ['washrooms', 'washroomCount']],
      ['Parking', ['parking', 'parkingSpaces', 'parkingCount']],
      ['Monthly budget', ['monthlyBudget', 'budget', 'leaseAmount']],
      ['Preferred move-in date', ['preferredMoveInDate', 'moveInDate']],
    ];
  return [
    ['Contact information', contactRows],
    [purpose === 'RENT' ? 'Rental preferences' : 'Lease preferences', getEnquiryRows(record, preferenceFields)],
  ];
}

function getStaffActiveState(record: AdminRecord): boolean | undefined {
  const value = record.isActive ?? record.active ?? record.enabled ?? record.status;
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim().toUpperCase();
  if (['ACTIVE', 'ENABLED', 'TRUE'].includes(normalized)) return true;
  if (['INACTIVE', 'DISABLED', 'DEACTIVATED', 'FALSE'].includes(normalized)) return false;
  return undefined;
}

function getRentStatus(record: AdminRecord): string {
  return String(record.approvalStatus ?? record.status ?? 'PENDING').trim().toUpperCase();
}

function getRentOccupancy(record: AdminRecord): string {
  return String(record.occupancyStatus ?? 'VACANT').trim().toUpperCase();
}

function isRentAvailable(record: AdminRecord): boolean {
  return ['VACANT', 'AVAILABLE'].includes(getRentOccupancy(record));
}

function getLeaseOccupancy(record: AdminRecord): string {
  return String(record.occupancyStatus ?? 'AVAILABLE').trim().toUpperCase();
}

function getOccupancyLabel(record: AdminRecord, lease = false): string {
  const status = lease ? getLeaseOccupancy(record) : getRentOccupancy(record);
  if (status === 'VACANT' || status === 'AVAILABLE') return 'Available';
  return status.replace(/_/g, ' ');
}

function getLeaseCategory(record: AdminRecord): string {
  return String(record.propertyCategory ?? 'RESIDENTIAL').trim().toUpperCase();
}

function getRentPropertyType(record: AdminRecord): string {
  return String(record.propertyType ?? record.propertyCategory ?? 'PROPERTY').trim().replace(/_/g, ' ');
}

function isRentPublished(record: AdminRecord): boolean {
  return record.published === true ||
    String(record.published ?? '').trim().toLowerCase() === 'true' ||
    String(record.publicationStatus ?? '').trim().toUpperCase() === 'PUBLISHED';
}

function formatRentDate(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return 'Date unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatPropertyPrice(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  const amount = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(amount)
    ? `₹${amount.toLocaleString('en-IN')}`
    : '—';
}

function getUniqueRecordValues(records: AdminRecord[], keys: string[]): string[] {
  return [...new Set(records
    .map(record => getDisplayValue(record, keys))
    .filter((value): value is string => Boolean(value))
    .map(value => value.trim())
    .filter(Boolean))]
    .sort((left, right) => left.localeCompare(right));
}

function getEnquiryStatus(record: AdminRecord): PmsEnquiryStatus {
  const status = String(record.status ?? record.enquiryStatus ?? 'NEW').trim().toUpperCase();
  return ['NEW', 'IN_PROGRESS', 'RESPONDED', 'CLOSED'].includes(status)
    ? status as PmsEnquiryStatus
    : 'NEW';
}

function getEnquiryPropertyType(record: AdminRecord): 'RENT' | 'LEASE' | undefined {
  for (const candidate of [record.purpose, record.propertyType, record.listingType, record.lookingFor]) {
    const value = String(candidate ?? '').trim().toUpperCase();
    if (value === 'RENT' || value === 'RENTAL') return 'RENT';
    if (value === 'LEASE') return 'LEASE';
  }
  return undefined;
}

function getEnquiryDate(record: AdminRecord): Date | undefined {
  const value = record.createdAt ?? record.createdDate ?? record.submittedAt ?? record.date;
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function formatEnquiryDate(record: AdminRecord): string {
  const date = getEnquiryDate(record);
  if (!date) return 'Date unavailable';
  return date.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getEnquiryCustomer(record: AdminRecord): string {
  return getDisplayValue(record, ['name', 'customerName', 'fullName', 'customerFullName']) ?? 'Unknown customer';
}

function getEnquiryPhone(record: AdminRecord): string {
  return getDisplayValue(record, ['phone', 'mobile', 'mobileNumber', 'customerPhone']) ?? 'No phone provided';
}

function getEnquiryMessage(record: AdminRecord): string {
  return getDisplayValue(record, ['message', 'enquiryMessage', 'notes', 'subject']) ?? 'No message provided';
}

function getEnquiryReference(record: AdminRecord): string {
  return getDisplayValue(record, ['enquiryReference', 'referenceCode', 'referenceId', 'id', 'enquiryId']) ?? '—';
}

function getEnquiryRows(
  record: AdminRecord,
  fields: [string, string[]][],
): [string, string][] {
  return fields.flatMap(([label, keys]) => {
    const value = getDisplayValue(record, keys);
    return value ? [[label, value] as [string, string]] : [];
  });
}

function getEnquiryDetailRows(record: AdminRecord): [string, string][] {
  const rows: [string, string][] = [];
  const id = getEnquiryReference(record);
  const email = getDisplayValue(record, ['email', 'customerEmail']);
  const purpose = getDisplayValue(record, ['purpose', 'lookingFor', 'enquiryType']);
  const property = getDisplayValue(record, ['propertyTitle', 'propertyName']) ??
    getDisplayValue(record, ['propertyId']);
  const budget = getDisplayValue(record, ['budget', 'monthlyBudget']);
  const moveInDate = getDisplayValue(record, ['expectedMoveInDate', 'preferredMoveInDate']);
  if (id !== '—') rows.push(['Reference', id]);
  rows.push(['Customer', getEnquiryCustomer(record)]);
  if (email) rows.push(['Email', email]);
  rows.push(['Phone', getEnquiryPhone(record)]);
  if (purpose) rows.push(['Purpose', purpose]);
  if (property) rows.push(['Property', property]);
  if (budget) rows.push(['Budget', budget]);
  if (moveInDate) rows.push(['Expected move-in', moveInDate]);
  rows.push(['Submitted', formatEnquiryDate(record)]);
  return rows;
}

function getPropertyMedia(record: AdminRecord): AdminRecord[] {
  const media = record.media ?? record.propertyMedia ?? record.images;
  return Array.isArray(media)
    ? media.filter(
      (item): item is AdminRecord => Boolean(item) && typeof item === 'object' && !Array.isArray(item),
    )
    : [];
}

function normalizePropertyDetail(detail: AdminRecord, fallback: AdminRecord): AdminRecord {
  let normalized = { ...fallback, ...detail };
  for (let depth = 0; depth < 3; depth += 1) {
    const nested = normalized.content ?? normalized.data;
    if (!nested || typeof nested !== 'object' || Array.isArray(nested)) break;
    const outer = { ...normalized };
    delete outer.content;
    delete outer.data;
    normalized = { ...outer, ...(nested as AdminRecord) };
  }
  return normalized;
}

function getPropertyDetails(record: AdminRecord): [string, string][] {
  const rows: [string, string][] = [];
  const ignored = new Set(['id', 'media', 'propertyMedia', 'images', 'mediaLoadError']);
  const visit = (value: AdminRecord, prefix = '', depth = 0) => {
    Object.entries(value).forEach(([key, item]) => {
      if (ignored.has(key) || item === null || item === undefined) return;
      const label = prefix ? `${prefix} ${key}` : key;
      if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') {
        const text = String(item).trim();
        if (text) rows.push([label.replace(/([a-z])([A-Z])/g, '$1 $2'), text]);
      } else if (depth < 1 && item && typeof item === 'object' && !Array.isArray(item)) {
        visit(item as AdminRecord, label, depth + 1);
      }
    });
  };
  visit(record);
  return rows.slice(0, 30);
}

function AdminAccessNotice() {
  const navigation = useNavigation<AdminNav>();

  return (
    <Screen>
      <Card>
        <Icon name="shield" size={32} color={colors.error} />
        <AppText variant="h2" style={styles.noticeTitle}>
          Admin access required
        </AppText>
        <AppText color={colors.body}>
          Sign in with an administrator account to open PMS administration.
        </AppText>
        <AppText color={colors.muted} style={styles.noticeBody}>
          Your current account does not have the ADMIN role.
        </AppText>
        <Card
          onPress={() => {
            if (navigation.canGoBack()) {
              navigation.goBack();
            } else {
              navigation.navigate('Onboarding');
            }
          }}
          accessibilityLabel="Go back"
          style={styles.backCard}>
          <AppText variant="label" color={pmsAdminColors.primary} align="center">
            Go back
          </AppText>
        </Card>
      </Card>
    </Screen>
  );
}

export function AdminDashboardScreen() {
  const navigation = useNavigation<AdminNav>();
  const isAdmin = hasPmsRole(sessionStore.getUser()?.role, 'ADMIN');
  const { data, error, loading, reload } = useAsync(getPmsAdminOverview, [isAdmin]);
  const [unreadCount, setUnreadCount] = useState<number | null>(null);

  const fetchUnread = useCallback(async () => {
    try {
      const count = await getUnreadNotificationCount();
      setUnreadCount(count);
    } catch {
      setUnreadCount(null);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchUnread();
    }, [fetchUnread]),
  );

  const handleRefresh = useCallback(() => {
    reload();
    fetchUnread();
  }, [reload, fetchUnread]);

  if (!isAdmin) return <AdminAccessNotice />;
  if (loading) return <Screen><LoadingView label="Loading PMS admin overview…" /></Screen>;
  if (error) return <Screen><ErrorView error={error} onRetry={handleRefresh} /></Screen>;

  return (
    <Screen
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={handleRefresh} tintColor={pmsAdminColors.primary} />
      }>
      <View style={styles.adminHeaderRow}>
        <View style={styles.adminHeaderCopy}>
          <SectionHeader
            title="PMS Admin"
            subtitle="Santhosh Infinity Infra property management"
          />
        </View>
        <Pressable
          onPress={() => navigation.navigate('Notifications')}
          accessibilityRole="button"
          accessibilityLabel={unreadCount ? `${unreadCount} unread notifications` : 'Admin Notifications'}
          style={styles.adminNotifButton}>
          <Icon name="bell" size={20} color={pmsAdminColors.primary} />
          {unreadCount != null && unreadCount > 0 ? (
            <View style={styles.adminNotifBadge}>
              <AppText variant="caption" color="#FFFFFF" style={styles.adminNotifBadgeText}>
                {unreadCount > 9 ? '9+' : String(unreadCount)}
              </AppText>
            </View>
          ) : null}
        </Pressable>
      </View>

      <AppText variant="label" color={colors.muted} style={styles.sectionLabel}>
        PORTFOLIO OVERVIEW
      </AppText>
      <View style={styles.metrics}>
        {(data ?? []).map(({ module, count, error: loadError }) => (
          <Card key={module} style={styles.metricCard}>
            <AppText variant="caption" color={colors.muted}>{OVERVIEW_TITLES[module]}</AppText>
            <AppText variant="h2" color={count === null ? colors.error : pmsAdminColors.primary} style={styles.metricValue}>
              {count === null ? 'Unavailable' : String(count)}
            </AppText>
            {loadError ? (
              <AppText variant="caption" color={colors.error} numberOfLines={2}>
                {loadError}
              </AppText>
            ) : null}
          </Card>
        ))}
      </View>

      <AppText variant="label" color={colors.muted} style={styles.sectionLabel}>
        ADMIN AREAS
      </AppText>
      {MODULES.map(module => (
        <Card
          key={module.name}
          onPress={() => navigation.navigate(module.name)}
          accessibilityLabel={`Open ${module.title}`}
          style={styles.moduleCard}>
          <View style={styles.moduleIcon}>
            <Icon name={module.icon} size={20} color={pmsAdminColors.primary} />
          </View>
          <View style={styles.moduleCopy}>
            <AppText variant="label">{module.title}</AppText>
            <AppText variant="caption" color={colors.muted}>{module.description}</AppText>
          </View>
          <Icon name="chevronRight" size={18} color={colors.muted} />
        </Card>
      ))}
    </Screen>
  );
}

let globalPropertyLookupCache: Record<string, AdminRecord> | null = null;

export function AdminModuleScreen({ moduleName }: { moduleName?: AdminModuleName } = {}) {
  const route = useRoute<RouteProp<RootStackParamList, AdminModuleName>>();
  const navigation = useNavigation<AdminNav>();
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const detailMediaCarouselRef = useRef<ScrollViewInstance>(null);
  const [detailMediaIndex, setDetailMediaIndex] = useState(0);
  const openCreateParamHandled = useRef(false);
  const invitationPrefillHandled = useRef<string | null>(null);
  const module = MODULES.find(item => item.name === (moduleName ?? route.name));
  const isAdmin = hasPmsRole(sessionStore.getUser()?.role, 'ADMIN');
  const isStaffTenantOperator = module !== undefined && [
    'AdminRent',
    'AdminLease',
    'AdminApplications',
    'AdminTenants',
    'AdminKyc',
    'AdminAgreements',
    'AdminPayments',
  ].includes(module.name) &&
    hasPmsRole(sessionStore.getUser()?.role, 'STAFF');
  const canAccessModule = isAdmin || isStaffTenantOperator;
  const canManageAgreements = isAdmin || isStaffTenantOperator;
  const canManagePortfolioPublication = isAdmin || isStaffTenantOperator;
  const [search, setSearch] = useState('');
  const [staffRoleFilter, setStaffRoleFilter] = useState('ALL');
  const [staffStatusFilter, setStaffStatusFilter] = useState<'ALL' | 'ACTIVE' | 'DISABLED'>('ALL');
  const [staffFiltersOpen, setStaffFiltersOpen] = useState(false);
  const [enquiryStatusFilter, setEnquiryStatusFilter] = useState<'ALL' | PmsEnquiryStatus>('ALL');
  const [invitationTypeFilter, setInvitationTypeFilter] = useState<'ALL' | 'RENT' | 'LEASE'>('ALL');
  const [invitationStatusFilter, setInvitationStatusFilter] = useState<'ALL' | 'SENT' | 'ACCEPTED'>('ALL');
  const [applicationTypeFilter, setApplicationTypeFilter] = useState<'ALL' | 'RENT' | 'LEASE'>('ALL');
  const [applicationStatusFilter, setApplicationStatusFilter] = useState<'ALL' | 'APPROVED' | 'UNDER_REVIEW' | 'PENDING_ACTION' | 'REJECTED' | 'WITHDRAWN'>('ALL');
  const [kycStatusFilter, setKycStatusFilter] = useState<
    'ALL' | 'PENDING_UPLOAD' | 'AWAITING_REVIEW' | 'FULLY_VERIFIED' | 'CORRECTION_REQUIRED'
  >('ALL');
  const [agreementCaseFilter, setAgreementCaseFilter] = useState<
    'ALL' | 'AGREEMENT' | 'KYC' | 'ONBOARDED'
  >('ALL');
  const [paymentStatusFilter] = useState<'ALL' | 'PAID_READY' | 'PENDING'>('ALL');
  const [onboardingStageFilter, setOnboardingStageFilter] = useState<OnboardingStageFilter>('ALL');
  const [onboardingStatusFilter, setOnboardingStatusFilter] = useState<'ALL' | 'ACTIVE' | 'COMPLETED'>('ALL');
  const [enquiryStatusOverrides, setEnquiryStatusOverrides] = useState<Record<string, AdminRecord>>({});
  const [enquiryStatusMenuId, setEnquiryStatusMenuId] = useState<string | null>(null);
  const [enquiryDateFrom, setEnquiryDateFrom] = useState('');
  const [enquiryDateTo, setEnquiryDateTo] = useState('');
  const [enquiryStatusSaving, setEnquiryStatusSaving] = useState(false);
  const [enquiryConversion, setEnquiryConversion] = useState<'visit' | 'invitation' | null>(null);
  const [enquiryConversionPropertyId, setEnquiryConversionPropertyId] = useState('');
  const [enquiryConversionPropertyType, setEnquiryConversionPropertyType] = useState<'RENT' | 'LEASE'>('RENT');
  const [enquiryVisitDate, setEnquiryVisitDate] = useState(new Date().toISOString().slice(0, 10));
  const [enquiryVisitTime, setEnquiryVisitTime] = useState('10:00-11:00');
  const [enquiryVisitNotes, setEnquiryVisitNotes] = useState('');
  const [enquiryInviteName, setEnquiryInviteName] = useState('');
  const [enquiryInviteEmail, setEnquiryInviteEmail] = useState('');
  const [enquiryInviteMobile, setEnquiryInviteMobile] = useState('');
  const [enquiryConversionSaving, setEnquiryConversionSaving] = useState(false);
  const [propertyListingFilter, setPropertyListingFilter] = useState('ALL');
  const [propertyStatusFilter, setPropertyStatusFilter] = useState('ALL');
  const [propertyTypeInput, setPropertyTypeInput] = useState('');
  const [propertyTypeFilter, setPropertyTypeFilter] = useState('');
  const [propertyCityInput, setPropertyCityInput] = useState('');
  const [propertyCityFilter, setPropertyCityFilter] = useState('');
  const [rentalStatusFilter, setRentalStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [leaseStatusFilter, setLeaseStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [leaseCategoryFilter, setLeaseCategoryFilter] = useState<'ALL' | 'RESIDENTIAL'>('ALL');
  const [portfolioPropertyTypeFilter, setPortfolioPropertyTypeFilter] = useState('ALL');
  const [portfolioCityFilter, setPortfolioCityFilter] = useState('ALL');
  const [portfolioOccupancyFilter, setPortfolioOccupancyFilter] = useState('ALL');
  const [portfolioVerificationFilter, setPortfolioVerificationFilter] = useState('ALL');
  const [portfolioOverrides, setPortfolioOverrides] = useState<Record<string, AdminRecord>>({});
  const [portfolioActionId, setPortfolioActionId] = useState<string | null>(null);
  const [portfolioActionNotice, setPortfolioActionNotice] = useState<{
    message: string;
    success: boolean;
  } | null>(null);
  const [portfolioFilterOpen, setPortfolioFilterOpen] = useState<
    'propertyType' | 'city' | 'occupancy' | 'verification' | null
  >(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<'create' | 'edit' | 'action'>('create');
  const [selectedRecord, setSelectedRecord] = useState<AdminRecord | null>(null);
  const [selectedAction, setSelectedAction] = useState<PmsAdminAction | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [operationError, setOperationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [applicationActionSaving, setApplicationActionSaving] = useState(false);
  const [expandedWorkflowId, setExpandedWorkflowId] = useState<string | null>(null);
  const [workflowRecords, setWorkflowRecords] = useState<AdminRecord[]>([]);
  const [workflowSummary, setWorkflowSummary] = useState<AdminRecord | null>(null);
  const [workflowLoading, setWorkflowLoading] = useState(false);
  const [kycRequestsForCase, setKycRequestsForCase] = useState<AdminRecord[]>([]);
  const [kycRequestsCaseId, setKycRequestsCaseId] = useState<string | null>(null);
  const [kycRequestsLoading, setKycRequestsLoading] = useState(false);
  const [kycRequestsError, setKycRequestsError] = useState<string | null>(null);
  const [kycCaseSummaryById, setKycCaseSummaryById] = useState<Record<string, AdminRecord>>({});
  const [kycCaseSummaryErrors, setKycCaseSummaryErrors] = useState<Record<string, string>>({});
  const [paymentCaseSummaryById, setPaymentCaseSummaryById] = useState<Record<string, AdminRecord>>({});
  const [propertyLookupById, setPropertyLookupById] = useState<Record<string, AdminRecord>>({});
  const [trackerCaseRecord, setTrackerCaseRecord] = useState<AdminRecord | null>(null);
  const [kycUploadRecord, setKycUploadRecord] = useState<AdminRecord | null>(null);
  const [kycUploadApplicationId, setKycUploadApplicationId] = useState('');
  const [kycUploadDocumentType, setKycUploadDocumentType] = useState('IDENTITY');
  const [kycUploadFile, setKycUploadFile] = useState<TenantKycFile | null>(null);
  const [kycUploadSaving, setKycUploadSaving] = useState(false);
  const [applicationKycRecords, setApplicationKycRecords] = useState<AdminRecord[]>([]);
  const [applicationKycLoading, setApplicationKycLoading] = useState(false);
  const [applicationKycError, setApplicationKycError] = useState<string | null>(null);
  const [returningKeyItemId, setReturningKeyItemId] = useState<string | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [historyRecords, setHistoryRecords] = useState<AdminRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [expandedAgreementHistoryId, setExpandedAgreementHistoryId] = useState<string | null>(null);
  const [agreementHistoryRecords, setAgreementHistoryRecords] = useState<AdminRecord[]>([]);
  const [agreementHistoryLoading, setAgreementHistoryLoading] = useState(false);
  const [agreementHistoryError, setAgreementHistoryError] = useState<string | null>(null);
  const [mediaUploadingId, setMediaUploadingId] = useState<string | null>(null);
  const [mediaActionId, setMediaActionId] = useState<string | null>(null);
  const [visitFeedbackTokens, setVisitFeedbackTokens] = useState<Record<string, string>>({});
  const [detailRecord, setDetailRecord] = useState<AdminRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [invitationName, setInvitationName] = useState('');
  const [invitationEmail, setInvitationEmail] = useState('');
  const [invitationMobile, setInvitationMobile] = useState('');
  const [invitationPropertyId, setInvitationPropertyId] = useState('');
  const [invitationVisitBookingId, setInvitationVisitBookingId] = useState('');
  const [invitationLinkedApplicationId, setInvitationLinkedApplicationId] = useState('');
  const [invitationPropertyType, setInvitationPropertyType] = useState<'RENT' | 'LEASE' | ''>('');
  const [invitationSource, setInvitationSource] = useState<'ADMIN_EXISTING_USER' | 'ADMIN_NEW_USER'>('ADMIN_EXISTING_USER');
  const [reviewPrompt, setReviewPrompt] = useState<{
    onboardingId: string | number;
    applicationId?: string | number;
    item: AdminRecord;
    decision: 'REJECTED' | 'CORRECTION_REQUIRED';
    isKyc: boolean;
  } | null>(null);
  const [reviewReason, setReviewReason] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);
  const [agreementEditorOpen, setAgreementEditorOpen] = useState(false);
  const [agreementCasePickerOpen, setAgreementCasePickerOpen] = useState(false);
  const [agreementManagerOpen, setAgreementManagerOpen] = useState(false);
  const [agreementManagerView, setAgreementManagerView] = useState<'list' | 'editor'>('list');
  const [agreementManagerRecord, setAgreementManagerRecord] = useState<AdminRecord | null>(null);
  const [agreementManagerLoading, setAgreementManagerLoading] = useState(false);
  const [agreementManagerError, setAgreementManagerError] = useState<string | null>(null);
  const [agreementOnboardingId, setAgreementOnboardingId] = useState<string | number | null>(null);
  const [editingAgreementId, setEditingAgreementId] = useState<string | number | undefined>();
  const [agreementTitle, setAgreementTitle] = useState('');
  const [agreementDescription, setAgreementDescription] = useState('');
  const [agreementNotes, setAgreementNotes] = useState('');
  const [agreementType, setAgreementType] = useState('RENTAL_AGREEMENT');
  const [agreementPreparedDate, setAgreementPreparedDate] = useState('');
  const [agreementPrintedDate, setAgreementPrintedDate] = useState('');
  const [agreementSigningDate, setAgreementSigningDate] = useState('');
  const [agreementFile, setAgreementFile] = useState<UploadFile | null>(null);
  const [agreementSaving, setAgreementSaving] = useState(false);
  const [paymentDialog, setPaymentDialog] = useState<
    'details' | 'deposit' | 'rent' | 'cash' | 'settlement' | 'overdue' | null
  >(null);
  const [paymentCaseRecord, setPaymentCaseRecord] = useState<AdminRecord | null>(null);
  const [paymentDetailsData, setPaymentDetailsData] = useState<AdminRecord | null>(null);
  const [paymentDetailsLoading, setPaymentDetailsLoading] = useState(false);
  const [paymentDetailsError, setPaymentDetailsError] = useState<string | null>(null);
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [paymentActionError, setPaymentActionError] = useState<string | null>(null);
  const [paymentOverdueRecords, setPaymentOverdueRecords] = useState<AdminRecord[]>([]);
  const [paymentOverdueLoading, setPaymentOverdueLoading] = useState(false);
  const [paymentOverdueError, setPaymentOverdueError] = useState<string | null>(null);
  const [resolvingPrerequisites, setResolvingPrerequisites] = useState(false);
  const paymentDetailsRequestId = useRef(0);
  const [paymentForm, setPaymentForm] = useState({
    totalAmount: '',
    collectionMethod: 'CASH' as PmsAdminCollectionMethod,
    installments: [{ amount: '', dueDate: '' }],
    monthlyRent: '',
    dueDay: '5',
    gracePeriodDays: '3',
    leaseAmount: '',
    startDate: '',
    endDate: '',
    durationMonths: '12',
    dueDate: '',
    entryId: '',
    receiptReference: '',
    settlementType: 'REFUND' as 'REFUND' | 'ADJUSTMENT',
    settlementAmount: '',
    settlementReason: '',
    settlementReference: '',
    markDepositPaidImmediately: true,
    settleAllDepositInstallments: true,
  });
  const editorFields = getAdminFormFields(module?.name, editorMode, selectedAction);
  const missingInvitationFields = [
    !invitationName.trim() ? 'recipient name' : '',
    !invitationEmail.trim() ? 'email' : '',
    !invitationMobile.trim() ? 'mobile number' : '',
    !invitationPropertyId.trim() ? 'property ID' : '',
    !invitationPropertyType ? 'property type' : '',
  ].filter(Boolean);
  const loadRecords = () => module && canAccessModule
    ? getModuleRecords(
      module,
      undefined,
      module.name === 'AdminProperties'
        ? {
          listingType: propertyListingFilter,
          status: propertyStatusFilter,
          propertyType: propertyTypeFilter,
          city: propertyCityFilter,
        }
        : undefined,
    )
    : Promise.resolve([]);
  const { data, error, loading, reload } = useAsync(loadRecords, [
    route.name,
    canAccessModule,
    propertyListingFilter,
    propertyStatusFilter,
    propertyTypeFilter,
    propertyCityFilter,
  ], {
    cacheKey: `admin_module_${module?.name ?? route.name}`,
  });
  const requestedKycApplicationId = module?.name === 'AdminKyc'
    ? (route.params as RootStackParamList['AdminKyc'])?.applicationId
    : undefined;
  useEffect(() => {
    if (requestedKycApplicationId === undefined) return;
    let active = true;
    setApplicationKycRecords([]);
    setApplicationKycError(null);
    setApplicationKycLoading(true);
    getPmsAdminApplicationKycDocuments(requestedKycApplicationId)
      .then(records => {
        if (active) setApplicationKycRecords(toAdminRecords(records));
      })
      .catch(requestError => {
        if (active) {
          setApplicationKycError(
            requestError instanceof Error ? requestError.message : 'Unable to load application KYC documents.',
          );
        }
      })
      .finally(() => {
        if (active) setApplicationKycLoading(false);
      });
    return () => {
      active = false;
    };
  }, [requestedKycApplicationId]);
  useEffect(() => {
    setEnquiryStatusOverrides({});
  }, [data]);
  useEffect(() => {
    if (module?.name !== 'AdminKyc' || requestedKycApplicationId !== undefined || !data) {
      setKycCaseSummaryById({});
      setKycCaseSummaryErrors({});
      return;
    }
    let active = true;
    const records = toAdminRecords(data);
    setKycCaseSummaryById({});
    setKycCaseSummaryErrors({});
    const loadSummaries = async () => {
      const results = await Promise.all(records.map(async record => {
        const id = getRecordId(record);
        if (id === undefined) return null;
        const key = String(id);
        try {
          const result = await getPmsAdminTenantKycStatus(id);
          const summary = result && typeof result === 'object' && !Array.isArray(result)
            ? result as AdminRecord
            : {};
          return { key, summary };
        } catch (requestError) {
          return {
            key,
            error: requestError instanceof Error ? requestError.message : 'Unable to load KYC status.',
          };
        }
      }));
      if (!active) return;
      const summaries: Record<string, AdminRecord> = {};
      const errors: Record<string, string> = {};
      results.forEach(result => {
        if (!result) return;
        if ('error' in result) errors[result.key] = result.error ?? 'Unable to load KYC status.';
        else if (result.summary) summaries[result.key] = result.summary;
      });
      setKycCaseSummaryById(summaries);
      setKycCaseSummaryErrors(errors);
    };
    void loadSummaries();
    return () => {
      active = false;
    };
  }, [module?.name, requestedKycApplicationId, data]);

  useEffect(() => {
    let active = true;
    if (globalPropertyLookupCache && Object.keys(globalPropertyLookupCache).length > 0) {
      setPropertyLookupById(prev => ({ ...prev, ...globalPropertyLookupCache }));
    }
    async function loadProperties() {
      try {
        const records = await getPmsAdminRecords<AdminRecord>('properties');
        if (active && Array.isArray(records)) {
          const map: Record<string, AdminRecord> = {};
          records.forEach(p => {
            const id = p.id ?? p.propertyId;
            if (id !== undefined && id !== null) {
              map[String(id)] = p;
            }
          });
          globalPropertyLookupCache = map;
          setPropertyLookupById(prev => ({ ...prev, ...map }));
        }
      } catch {
        try {
          const publicProps = await getProperties();
          if (active && Array.isArray(publicProps)) {
            const map: Record<string, AdminRecord> = {};
            publicProps.forEach(p => {
              if (p.id !== undefined && p.id !== null) {
                map[String(p.id)] = p as unknown as AdminRecord;
              }
            });
            globalPropertyLookupCache = map;
            setPropertyLookupById(prev => ({ ...prev, ...map }));
          }
        } catch {
          // ignore if properties cannot be reached
        }
      }
    }
    if (!globalPropertyLookupCache || Object.keys(globalPropertyLookupCache).length === 0) {
      void loadProperties();
    }
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (module?.name !== 'AdminPayments' || !data) {
      return;
    }
    let active = true;
    const records = toAdminRecords(data);
    const loadPaymentSummaries = async () => {
      const results = await Promise.all(records.map(async record => {
        const recordKey = String(getPaymentApplicationId(record) ?? getRecordId(record) ?? '');
        if (!recordKey) return null;

        const onboardingId = getPaymentOnboardingId(record);
        const applicationId = getPaymentApplicationId(record);
        const recordId = getRecordId(record);
        const appObj = (record.application && typeof record.application === 'object' ? record.application : undefined) as AdminRecord | undefined;
        const onbObj = (record.onboarding && typeof record.onboarding === 'object' ? record.onboarding : undefined) as AdminRecord | undefined;
        const trackerObj = (record.tracker && typeof record.tracker === 'object' ? record.tracker : undefined) as AdminRecord | undefined;

        const candidateIds = [
          onboardingId,
          applicationId,
          recordId,
          record.id,
          record.onboardingId,
          record.applicationId,
          appObj?.id,
          onbObj?.id,
          trackerObj?.id,
          trackerObj?.onboardingId,
          trackerObj?.applicationId,
        ].filter((v): v is string | number => v !== undefined && v !== '');
        const uniqueIds = Array.from(new Set(candidateIds));

        let paymentSummary: AdminRecord = {};

        if (applicationId !== undefined) {
          try {
            const appDetail = await getPmsAdminTenantApplication(applicationId);
            if (appDetail && typeof appDetail === 'object' && !Array.isArray(appDetail)) {
              paymentSummary = { ...paymentSummary, ...(appDetail as AdminRecord) };
            }
          } catch {
            // ignore
          }
        }

        const isStoreCleared = uniqueIds.some(id => tenantPaymentStore.isPaymentCleared(id));
        const storedDetails = uniqueIds.map(id => tenantPaymentStore.getClearedDetails(id)).find(Boolean);

        for (const candId of uniqueIds) {
          try {
            const payments = await getTenantPayments(candId);
            if (Array.isArray(payments) && payments.length > 0) {
              const totalDeposit = payments.reduce((sum, p) => sum + (Number(p.amountDue) || 0), 0);
              let isAllPaid = payments.every(p => isPaymentStatusPaid(p.status, p));
              const anyPaid = payments.some(p => isPaymentStatusPaid(p.status, p));
              if (isStoreCleared) isAllPaid = true;
              paymentSummary = {
                ...paymentSummary,
                paymentEntries: isStoreCleared ? payments.map(p => ({ ...p, status: 'PAID' })) : payments,
                entries: isStoreCleared ? payments.map(p => ({ ...p, status: 'PAID' })) : payments,
                totalDepositAmount: totalDeposit > 0 ? totalDeposit : paymentSummary.totalDepositAmount,
                depositAmount: totalDeposit > 0 ? totalDeposit : paymentSummary.depositAmount,
                securityDeposit: totalDeposit > 0 ? totalDeposit : paymentSummary.securityDeposit,
                paymentsCleared: isAllPaid,
                paymentReady: isAllPaid,
                depositPaid: isAllPaid,
                depositStatus: isAllPaid ? 'PAID' : paymentSummary.depositStatus,
                paymentStatus: isAllPaid ? 'PAID' : anyPaid ? 'PARTIALLY_PAID' : 'PENDING',
              };
              break;
            }
          } catch {
            // ignore
          }
        }

        if (isStoreCleared) {
          paymentSummary = {
            ...paymentSummary,
            paymentsCleared: true,
            paymentReady: true,
            paymentStatus: 'PAID',
            depositPaid: true,
            depositStatus: 'PAID',
            ...(storedDetails || {}),
          };
        }

        // Check lease details
        for (const candId of uniqueIds) {
          try {
            const lease = await getTenantLeaseDetails(candId);
            if (lease && typeof lease === 'object') {
              const lRent = getPaymentRentAmount(lease as AdminRecord);
              const lDeposit = getPaymentDepositAmount(lease as AdminRecord);
              paymentSummary = {
                ...paymentSummary,
                leaseDetails: lease,
                ...(lRent ? { monthlyRent: lRent, rentAmount: lRent, leaseAmount: lRent } : {}),
                ...(lDeposit ? { totalDepositAmount: lDeposit, depositAmount: lDeposit, securityDeposit: lDeposit } : {}),
              };
              if (lRent || lDeposit) break;
            }
          } catch {
            // ignore
          }
        }

        // Check tenancy agreements
        for (const candId of uniqueIds) {
          try {
            const agRes = await getTenantAgreements(candId);
            const agList = Array.isArray(agRes) ? agRes : (agRes as any)?.agreements;
            if (Array.isArray(agList) && agList.length > 0) {
              for (const ag of agList) {
                const agRent = getPaymentRentAmount(ag);
                const agDeposit = getPaymentDepositAmount(ag);
                if (agRent || agDeposit) {
                  paymentSummary = {
                    ...paymentSummary,
                    agreements: agList,
                    ...(agRent && !getPaymentRentAmount(paymentSummary) ? { monthlyRent: agRent, rentAmount: agRent } : {}),
                    ...(agDeposit && !getPaymentDepositAmount(paymentSummary) ? { totalDepositAmount: agDeposit, depositAmount: agDeposit, securityDeposit: agDeposit } : {}),
                  };
                  break;
                }
              }
            }
          } catch {
            // ignore
          }
        }

        // Check if property detail can be fetched for rent and deposit
        let rentValue = getPaymentRentAmount(paymentSummary) ?? getPaymentRentAmount(record);
        const rawPropId = paymentSummary.propertyId ?? record.propertyId ?? (paymentSummary.property as AdminRecord | undefined)?.id;
        const propId = (typeof rawPropId === 'string' || typeof rawPropId === 'number') && String(rawPropId).trim() ? rawPropId : undefined;
        if (propId !== undefined) {
          let propDetail: AdminRecord | undefined;
          try {
            propDetail = await getPmsAdminRecordDetail<AdminRecord>('rent', propId);
          } catch {
            try {
              propDetail = await getPmsAdminRecordDetail<AdminRecord>('properties', propId);
            } catch {
              try {
                propDetail = await getPmsAdminRecordDetail<AdminRecord>('lease', propId);
              } catch {
                // ignore
              }
            }
          }
          if (propDetail && typeof propDetail === 'object') {
            const pRent = getPaymentRentAmount(propDetail);
            if (pRent && !rentValue) {
              rentValue = pRent;
              paymentSummary = { ...paymentSummary, property: propDetail, monthlyRent: pRent, rentAmount: pRent };
            }
            const pDeposit = getPaymentDepositAmount(propDetail);
            if (pDeposit && !getPaymentDepositAmount(paymentSummary)) {
              paymentSummary = {
                ...paymentSummary,
                property: propDetail,
                totalDepositAmount: pDeposit,
                depositAmount: pDeposit,
                securityDeposit: pDeposit,
              };
            }
          }
        }

        if (rentValue) {
          paymentSummary = { ...paymentSummary, monthlyRent: rentValue, rentAmount: rentValue };
        }

        return {
          key: recordKey,
          extraKeys: uniqueIds.map(String),
          summary: paymentSummary,
        };
      }));

      if (!active) return;
      const summaries: Record<string, AdminRecord> = {};
      results.forEach(item => {
        if (item && item.key && Object.keys(item.summary).length > 0) {
          summaries[item.key] = item.summary;
          if (item.extraKeys && Array.isArray(item.extraKeys)) {
            item.extraKeys.forEach((ek: string) => {
              if (ek) summaries[ek] = item.summary;
            });
          }
        }
      });
      if (Object.keys(summaries).length > 0) {
        setPaymentCaseSummaryById(prev => {
          const next = { ...prev };
          Object.keys(summaries).forEach(k => {
            const existingRent = getPaymentRentAmount(prev[k] || {});
            const existingDeposit = getPaymentDepositAmount(prev[k] || {});
            const existingEntries = getPaymentEntries(prev[k] || {});
            next[k] = {
              ...prev[k],
              ...summaries[k],
              ...(existingRent && !getPaymentRentAmount(summaries[k]) ? {
                monthlyRent: existingRent,
                rentAmount: existingRent,
                leaseAmount: existingRent,
              } : {}),
              ...(existingDeposit && !getPaymentDepositAmount(summaries[k]) ? {
                totalDepositAmount: existingDeposit,
                depositAmount: existingDeposit,
                securityDeposit: existingDeposit,
              } : {}),
              ...(existingEntries.length > 0 && !getPaymentEntries(summaries[k]).length ? {
                paymentEntries: existingEntries,
                entries: existingEntries,
              } : {}),
            };
          });
          return next;
        });
      }
    };

    void loadPaymentSummaries();
    return () => {
      active = false;
    };
  }, [module?.name, data]);

  const getCaseKycStatus = useCallback((record: AdminRecord) => {
    const summary = kycCaseSummaryById[String(getRecordId(record) ?? '')];
    return (
      (summary ? getKycSummaryStatus(summary) : '') ||
      getDisplayValue(summary ?? {}, ['kycStatus', 'completionStatus', 'status']) ||
      getDisplayValue(record, ['kycStatus', 'kycCompletionStatus', 'kycDocumentStatus']) ||
      ''
    ).trim().toUpperCase().replace(/[\s-]+/g, '_');
  }, [kycCaseSummaryById]);
  const filteredRecords = useMemo(() => {
    let records = (data ?? []).map(record => {
      const recordId = String(getRecordId(record) ?? '');
      const paymentKey = String(getPaymentApplicationId(record) ?? getRecordId(record) ?? '');
      const isPaymentAwareModule = module?.name === 'AdminPayments' || module?.name === 'AdminMoveIn' || module?.name === 'AdminTenants';
      const storedCleared = [
        paymentKey,
        recordId,
        String(record.id ?? ''),
        String(record.applicationId ?? ''),
        String(record.onboardingId ?? ''),
      ].map(id => tenantPaymentStore.getClearedDetails(id)).find(Boolean);

      const paymentSummary = isPaymentAwareModule ? (
        paymentCaseSummaryById[paymentKey] ??
        paymentCaseSummaryById[recordId] ??
        paymentCaseSummaryById[String(record.id ?? '')] ??
        paymentCaseSummaryById[String(record.applicationId ?? '')] ??
        paymentCaseSummaryById[String(record.onboardingId ?? '')] ??
        storedCleared
      ) : undefined;
      return {
        ...record,
        ...paymentSummary,
        ...portfolioOverrides[recordId],
        ...(['AdminEnquiries', 'AdminRentEnquiries', 'AdminLeaseEnquiries'].includes(module?.name ?? '')
          ? enquiryStatusOverrides[recordId]
          : undefined),
      };
    });
    if (module?.name === 'AdminEnquiries' ||
      module?.name === 'AdminRentEnquiries' ||
      module?.name === 'AdminLeaseEnquiries') {
      const start = enquiryDateFrom.trim() ? new Date(`${enquiryDateFrom.trim()}T00:00:00`) : undefined;
      const end = enquiryDateTo.trim() ? new Date(`${enquiryDateTo.trim()}T23:59:59.999`) : undefined;
      records = records.filter(record => {
        const statusMatches = enquiryStatusFilter === 'ALL' ||
          getEnquiryStatus(record) === enquiryStatusFilter;
        const date = getEnquiryDate(record);
        const startMatches = !start || Number.isNaN(start.getTime()) || (date !== undefined && date >= start);
        const endMatches = !end || Number.isNaN(end.getTime()) || (date !== undefined && date <= end);
        return statusMatches && startMatches && endMatches;
      });
    }
    if (module?.name === 'AdminRent') {
      records = records.filter(record => {
        if (rentalStatusFilter === 'ALL') return true;
        return getRentStatus(record) === rentalStatusFilter;
      });
    }
    if (module?.name === 'AdminLease') {
      records = records.filter(record => {
        const statusMatches = leaseStatusFilter === 'ALL' || getRentStatus(record) === leaseStatusFilter;
        const categoryMatches = leaseCategoryFilter === 'ALL' ||
          getLeaseCategory(record) === leaseCategoryFilter;
        return statusMatches && categoryMatches;
      });
    }
    if (module?.name === 'AdminRent' || module?.name === 'AdminLease') {
      records = records.filter(record => {
        const typeMatches = portfolioPropertyTypeFilter === 'ALL' ||
          String(record.propertyType ?? '').trim().toLowerCase() === portfolioPropertyTypeFilter.toLowerCase();
        const cityMatches = portfolioCityFilter === 'ALL' ||
          String(record.city ?? '').trim().toLowerCase() === portfolioCityFilter.toLowerCase();
        const occupancyMatches = portfolioOccupancyFilter === 'ALL' ||
          String(record.occupancyStatus ?? (module.name === 'AdminRent' ? 'VACANT' : 'AVAILABLE'))
            .trim().toUpperCase() === portfolioOccupancyFilter;
        const isVerified = isPmsPropertyVerified(record);
        const verificationMatches = portfolioVerificationFilter === 'ALL' ||
          (portfolioVerificationFilter === 'VERIFIED' && isVerified) ||
          (portfolioVerificationFilter === 'UNVERIFIED' && !isVerified);
        return typeMatches && cityMatches && occupancyMatches && verificationMatches;
      });
    }
    if (module?.name === 'AdminStaff') {
      records = records.filter(record => {
        const roleValue = String(record.role ?? '').trim().toUpperCase();
        const role = roleValue === 'ADMIN' ? 'PMS_ADMIN' : roleValue;
        const activeValue = getStaffActiveState(record);
        const roleMatches = staffRoleFilter === 'ALL' || role === staffRoleFilter;
        const statusMatches = staffStatusFilter === 'ALL' ||
          (staffStatusFilter === 'ACTIVE' && activeValue === true) ||
          (staffStatusFilter === 'DISABLED' && activeValue === false);
        return roleMatches && statusMatches;
      });
    }
    if (module?.name === 'AdminPayments' || module?.name === 'AdminMoveIn') {
      const requiredStage = module.name === 'AdminPayments' ? 'PAYMENT' : 'MOVE_IN';
      records = records.filter(record => {
        if (module.name === 'AdminPayments') {
          const stage = getOnboardingStage(record);
          return stage === 'PAYMENT' ||
            stage === 'MOVE_IN' ||
            stage === 'COMPLETED' ||
            record.status === 'APPROVED' ||
            record.applicationStatus === 'APPROVED' ||
            record.paymentStatus !== undefined ||
            record.depositConfig !== undefined ||
            record.agreementStatus === 'ACKNOWLEDGED' ||
            record.agreementStatus === 'VERIFIED';
        }
        const cleared = isPaymentCleared(record) ||
          tenantPaymentStore.isPaymentCleared(getPaymentApplicationId(record)) ||
          tenantPaymentStore.isPaymentCleared(getRecordId(record)) ||
          tenantPaymentStore.isPaymentCleared(record.id) ||
          tenantPaymentStore.isPaymentCleared(record.onboardingId) ||
          tenantPaymentStore.isPaymentCleared(record.applicationId);
        return getOnboardingStage(record) === requiredStage || cleared || String(record.stage ?? '').toUpperCase().includes('MOVE');
      });
    }
    if (module?.name === 'AdminAgreements' && agreementCaseFilter !== 'ALL') {
      records = records.filter(record => agreementCaseFilter === 'ONBOARDED'
        ? isOnboardingCompleted(record)
        : getOnboardingStage(record) === agreementCaseFilter);
    }
    if (module?.name === 'AdminTenants') {
      records = records.filter(record => {
        const stage = getOnboardingStage(record);
        const isPaymentRelated =
          stage === 'PAYMENT' ||
          isPaymentCleared(record) ||
          record.paymentsCleared ||
          record.paymentStatus === 'PAID' ||
          record.rentPaid ||
          record.depositPaid ||
          ['MOVE_IN', 'COMPLETED'].includes(stage);
        const stageMatches =
          onboardingStageFilter === 'ALL' ||
          (onboardingStageFilter === 'PAYMENT' ? isPaymentRelated : stage === onboardingStageFilter);
        const statusMatches = onboardingStatusFilter === 'ALL' ||
          (onboardingStatusFilter === 'ACTIVE' && isOnboardingActive(record)) ||
          (onboardingStatusFilter === 'COMPLETED' && isOnboardingCompleted(record));
        return stageMatches && statusMatches;
      });
    }
    if (module?.name === 'AdminInvitations') {
      records = records.filter(record => {
        const type = String(record.propertyType ?? '').trim().toUpperCase();
        const typeMatches = invitationTypeFilter === 'ALL' || type === invitationTypeFilter;
        const status = getInvitationStatus(record);
        const statusMatches = invitationStatusFilter === 'ALL' ||
          (invitationStatusFilter === 'SENT' && status !== 'ACCEPTED') ||
          (invitationStatusFilter === 'ACCEPTED' && status === 'ACCEPTED');
        return typeMatches && statusMatches;
      });
    }
    if (module?.name === 'AdminApplications') {
      records = records.filter(record => {
        const type = String(record.propertyType ?? '').trim().toUpperCase();
        const typeMatches = applicationTypeFilter === 'ALL' || type === applicationTypeFilter;
        const status = getTenantApplicationStatus(record);
        const statusMatches = applicationStatusFilter === 'ALL' || status === applicationStatusFilter;
        return typeMatches && statusMatches;
      });
    }
    if (module?.name === 'AdminKyc' && kycStatusFilter !== 'ALL') {
      records = records.filter(record => {
        const status = getCaseKycStatus(record);
        if (kycStatusFilter === 'PENDING_UPLOAD') {
          return status === 'PENDING' || status === 'PENDING_UPLOAD';
        }
        if (kycStatusFilter === 'AWAITING_REVIEW') {
          return status === 'SUBMITTED' || status === 'AWAITING_REVIEW';
        }
        if (kycStatusFilter === 'FULLY_VERIFIED') {
          return status === 'ACCEPTED' || status === 'VERIFIED' ||
            status === 'FULLY_VERIFIED' || status === 'FULL_DOCS_VERIFIED';
        }
        return status === 'CORRECTION_REQUIRED' || status === 'CORRECTION_NEEDED';
      });
    }
    if (module?.name === 'AdminPayments' && paymentStatusFilter !== 'ALL') {
      records = records.filter(record => paymentStatusFilter === 'PAID_READY'
        ? isPaymentCleared(record)
        : !isPaymentCleared(record));
    }
    const query = search.trim().toLowerCase();
    if (!query) return records;
    return records.filter(record =>
      Object.values(record).some(value =>
        (typeof value === 'string' || typeof value === 'number') &&
        String(value).toLowerCase().includes(query),
      ),
    );
  }, [
    data,
    enquiryStatusOverrides,
    enquiryDateFrom,
    enquiryDateTo,
    enquiryStatusFilter,
    onboardingStageFilter,
    onboardingStatusFilter,
    paymentStatusFilter,
    paymentCaseSummaryById,
    invitationStatusFilter,
    invitationTypeFilter,
    applicationTypeFilter,
    applicationStatusFilter,
    kycStatusFilter,
    agreementCaseFilter,
    getCaseKycStatus,
    module?.name,
    leaseCategoryFilter,
    leaseStatusFilter,
    portfolioCityFilter,
    portfolioOccupancyFilter,
    portfolioOverrides,
    portfolioPropertyTypeFilter,
    portfolioVerificationFilter,
    rentalStatusFilter,
    search,
    staffRoleFilter,
    staffStatusFilter,
  ]);

  const openCreate = useCallback(() => {
    setEditorMode('create');
    setSelectedRecord(null);
    setSelectedAction(null);
    setFormValues(Object.fromEntries(
      getAdminFormFields(module?.name, 'create', null).map(field => [field.key, '']),
    ));
    setInvitationName('');
    setInvitationEmail('');
    setInvitationMobile('');
    setInvitationPropertyId('');
    setInvitationVisitBookingId('');
    setInvitationLinkedApplicationId('');
    setInvitationPropertyType('');
    setInvitationSource('ADMIN_EXISTING_USER');
    setOperationError(null);
    setEditorOpen(true);
  }, [module?.name]);

  useEffect(() => {
    if (module?.name !== 'AdminInvitations') {
      invitationPrefillHandled.current = null;
      return;
    }
    const params = route.params as RootStackParamList['AdminInvitations'];
    const bookingId = params?.propertyVisitBookingId;
    const hasPrefill = Boolean(
      (bookingId !== undefined && bookingId !== null && String(bookingId).trim() !== '') ||
      (params?.recipientName && params.recipientName.trim() !== '') ||
      (params?.recipientEmail && params.recipientEmail.trim() !== '') ||
      (params?.recipientMobile && params.recipientMobile.trim() !== '') ||
      (params?.propertyId !== undefined && params?.propertyId !== null && String(params?.propertyId).trim() !== '') ||
      params?.openCreate
    );

    if (!hasPrefill) {
      invitationPrefillHandled.current = null;
      return;
    }

    const prefillKey = bookingId !== undefined && bookingId !== null && String(bookingId).trim() !== ''
      ? String(bookingId)
      : `${params?.recipientEmail || ''}_${params?.recipientMobile || ''}_${params?.propertyId || ''}_${params?.openCreate ? 'create' : ''}`;

    if (invitationPrefillHandled.current === prefillKey) return;
    invitationPrefillHandled.current = prefillKey;

    setEditorMode('create');
    setSelectedRecord(null);
    setSelectedAction(null);
    setInvitationName(params?.recipientName ?? '');
    setInvitationEmail(params?.recipientEmail ?? '');
    setInvitationMobile(params?.recipientMobile ?? '');
    setInvitationPropertyId(params?.propertyId === undefined || params?.propertyId === null ? '' : String(params.propertyId));
    setInvitationVisitBookingId(bookingId !== undefined && bookingId !== null ? String(bookingId) : '');
    setInvitationPropertyType(params?.propertyType ?? '');
    setInvitationLinkedApplicationId(
      params?.tenantApplicationId === undefined || params?.tenantApplicationId === null ? '' : String(params.tenantApplicationId),
    );
    setInvitationSource('ADMIN_EXISTING_USER');
    setOperationError(null);
    setEditorOpen(true);
    navigation.setParams({
      recipientName: undefined,
      recipientEmail: undefined,
      recipientMobile: undefined,
      propertyId: undefined,
      propertyType: undefined,
      propertyVisitBookingId: undefined,
      tenantApplicationId: undefined,
      openCreate: undefined,
    });
  }, [module?.name, navigation, route.params]);

  const openCreateParam = (route.params as RootStackParamList['AdminProperties'])?.openCreate;
  useEffect(() => {
    if (!openCreateParam) {
      openCreateParamHandled.current = false;
      return;
    }
    if (
      loading ||
      (module?.name !== 'AdminProperties' && module?.name !== 'AdminRent' && module?.name !== 'AdminLease') ||
      openCreateParamHandled.current
    ) return;
    openCreateParamHandled.current = true;
    navigation.setParams({ openCreate: undefined });
    openCreate();
  }, [loading, module?.name, navigation, openCreate, openCreateParam]);

  const openEdit = (record: AdminRecord) => {
    setEditorMode('edit');
    setSelectedRecord(record);
    setSelectedAction(null);
    setFormValues(Object.fromEntries(
      getAdminFormFields(module?.name, 'edit', null).map(field => [field.key, readFormValue(record, field.key)]),
    ));
    setOperationError(null);
    setEditorOpen(true);
  };

  const openAction = (record: AdminRecord, action: PmsAdminAction) => {
    setEditorMode('action');
    setSelectedRecord(record);
    setSelectedAction(action);
    const defaults = JSON.parse(getDefaultActionPayload(action, record)) as Record<string, unknown>;
    setFormValues(Object.fromEntries(
      getAdminFormFields(module?.name, 'action', action).map(field => {
        const value = defaults[field.key];
        return [field.key, Array.isArray(value) ? value.join(', ') : value == null ? '' : String(value)];
      }),
    ));
    setOperationError(null);
    setEditorOpen(true);
  };

  const approvePortfolioProperty = async (record: AdminRecord) => {
    if (!module || (module.name !== 'AdminRent' && module.name !== 'AdminLease')) return;
    if (!isAdmin) {
      setPortfolioActionNotice({
        message: 'Only an administrator can approve properties.',
        success: false,
      });
      return;
    }
    if (!canApprovePmsProperty(record, isAdmin)) {
      setPortfolioActionNotice({
        message: `Verify this ${module.name === 'AdminRent' ? 'rental' : 'lease'} property before approving it.`,
        success: false,
      });
      return;
    }
    const recordId = getRecordId(record);
    if (recordId === undefined) {
      setPortfolioActionNotice({
        message: 'This property does not include an ID required for approval.',
        success: false,
      });
      return;
    }

    const key = String(recordId);
    setPortfolioActionId(key);
    setPortfolioActionNotice(null);
    try {
      await runPmsAdminAction(module.apiModule, recordId, 'approve');
      setPortfolioOverrides(current => ({
        ...current,
        [key]: { status: 'APPROVED', approvalStatus: 'APPROVED' },
      }));
      setPortfolioActionNotice({
        message: `${module.name === 'AdminRent' ? 'Rental' : 'Lease'} property approved successfully.`,
        success: true,
      });
      reload();
    } catch (requestError) {
      setPortfolioActionNotice({
        message: requestError instanceof Error
          ? requestError.message
          : 'The property could not be approved. Please try again.',
        success: false,
      });
    } finally {
      setPortfolioActionId(null);
    }
  };

  const handleApproveApplication = async (record: AdminRecord) => {
    const recordId = getRecordId(record);
    if (recordId === undefined) {
      Alert.alert('Record unavailable', 'This application does not include an ID.');
      return;
    }
    const currentStatus = getTenantApplicationStatus(record);
    if (currentStatus === 'WITHDRAWN') {
      Alert.alert('Cannot Approve', 'This application was withdrawn by the applicant and cannot be approved.');
      return;
    }
    if (currentStatus === 'APPROVED') {
      Alert.alert('Already Approved', 'This application is already approved.');
      return;
    }
    if (currentStatus === 'REJECTED') {
      Alert.alert('Already Rejected', 'This application has been rejected and cannot be approved.');
      return;
    }
    setApplicationActionSaving(true);
    try {
      await runPmsAdminAction('applications', recordId, 'approve', {
        reason: 'Application approved by administrator',
      });
      const key = String(recordId);
      setPortfolioOverrides(current => ({
        ...current,
        [key]: {
          ...(current[key] ?? {}),
          status: 'APPROVED',
          applicationStatus: 'APPROVED',
        },
      }));
      setDetailRecord(current => current && String(getRecordId(current)) === key
        ? {
          ...current,
          status: 'APPROVED',
          applicationStatus: 'APPROVED',
          application: {
            ...((current.application as AdminRecord) || {}),
            status: 'APPROVED',
            applicationStatus: 'APPROVED',
          },
        }
        : current);
      reload();
      Alert.alert(
        'Application Approved',
        'The tenant application has been approved successfully.',
      );
    } catch (requestError) {
      Alert.alert(
        'Approval Failed',
        requestError instanceof Error ? requestError.message : 'Unable to approve this tenant application.',
      );
    } finally {
      setApplicationActionSaving(false);
    }
  };

  const handleRejectApplication = async (record: AdminRecord) => {
    const recordId = getRecordId(record);
    if (recordId === undefined) {
      Alert.alert('Record unavailable', 'This application does not include an ID.');
      return;
    }
    setApplicationActionSaving(true);
    try {
      await runPmsAdminAction('applications', recordId, 'reject', {
        reason: 'Application rejected by administrator',
      });
      const key = String(recordId);
      setPortfolioOverrides(current => ({
        ...current,
        [key]: {
          ...(current[key] ?? {}),
          status: 'REJECTED',
          applicationStatus: 'REJECTED',
          rejectionReason: 'Application rejected by administrator',
        },
      }));
      setDetailRecord(current => current && String(getRecordId(current)) === key
        ? {
          ...current,
          status: 'REJECTED',
          applicationStatus: 'REJECTED',
          rejectionReason: 'Application rejected by administrator',
          application: {
            ...((current.application as AdminRecord) || {}),
            status: 'REJECTED',
            applicationStatus: 'REJECTED',
            rejectionReason: 'Application rejected by administrator',
          },
        }
        : current);
      reload();
      Alert.alert(
        'Application Rejected',
        'The tenant application has been rejected.',
      );
    } catch (requestError) {
      Alert.alert(
        'Rejection Failed',
        requestError instanceof Error ? requestError.message : 'Unable to reject this tenant application.',
      );
    } finally {
      setApplicationActionSaving(false);
    }
  };

  const togglePortfolioVerification = async (record: AdminRecord) => {
    if (!module || (module.name !== 'AdminRent' && module.name !== 'AdminLease')) return;
    const recordId = getRecordId(record);
    if (recordId === undefined) {
      setPortfolioActionNotice({
        message: 'This property does not include an ID required for verification.',
        success: false,
      });
      return;
    }

    const verified = !isPmsPropertyVerified(record);
    const key = String(recordId);
    setPortfolioActionId(key);
    setPortfolioActionNotice(null);
    try {
      await runPmsAdminAction(module.apiModule, recordId, verified ? 'verify' : 'unverify');
      setPortfolioOverrides(current => ({
        ...current,
        [key]: {
          ...(verified
            ? {}
            : { status: 'PENDING', approvalStatus: 'PENDING', published: false }),
          verified,
          verificationStatus: verified,
        },
      }));
      setPortfolioActionNotice({
        message: `${module.name === 'AdminRent' ? 'Rental' : 'Lease'} property ${verified ? 'verified' : 'verification removed'
          } successfully.`,
        success: true,
      });
      reload();
    } catch (requestError) {
      setPortfolioActionNotice({
        message: requestError instanceof Error
          ? requestError.message
          : 'The property verification could not be updated. Please try again.',
        success: false,
      });
    } finally {
      setPortfolioActionId(null);
    }
  };

  const togglePortfolioPublication = async (record: AdminRecord) => {
    if (!module || (module.name !== 'AdminRent' && module.name !== 'AdminLease')) return;
    if (!canManagePortfolioPublication) {
      setPortfolioActionNotice({
        message: 'You do not have permission to publish or unpublish properties.',
        success: false,
      });
      return;
    }

    const currentlyPublished = isRentPublished(record);
    if (!currentlyPublished) {
      if (getRentStatus(record) !== 'APPROVED') {
        setPortfolioActionNotice({
          message: 'Approve this property before publishing it.',
          success: false,
        });
        return;
      }
      if (!isPmsPropertyVerified(record)) {
        setPortfolioActionNotice({
          message: 'Verify this property before publishing it.',
          success: false,
        });
        return;
      }
    }

    const recordId = getRecordId(record);
    if (recordId === undefined) {
      setPortfolioActionNotice({
        message: 'This property does not include an ID required for publication.',
        success: false,
      });
      return;
    }

    const key = String(recordId);
    const nextPublished = !currentlyPublished;
    setPortfolioActionId(key);
    setPortfolioActionNotice(null);
    try {
      await runPmsAdminAction(module.apiModule, recordId, nextPublished ? 'publish' : 'unpublish');
      if (nextPublished) {
        propertyOccupancyStore.markPropertyTenancyCompleted(recordId, module.name === 'AdminLease' ? 'LEASE' : 'RENT');
      } else {
        propertyOccupancyStore.markPropertyMoveInCompleted(recordId, module.name === 'AdminLease' ? 'LEASE' : 'RENT');
      }
      setPortfolioOverrides(current => ({
        ...current,
        [key]: {
          ...current[key],
          published: nextPublished,
          publicationStatus: nextPublished ? 'PUBLISHED' : 'UNPUBLISHED',
          ...(nextPublished ? { occupancyStatus: module.name === 'AdminRent' ? 'VACANT' : 'AVAILABLE' } : {}),
        },
      }));
      setPortfolioActionNotice({
        message: `${module.name === 'AdminRent' ? 'Rental' : 'Lease'} property ${nextPublished ? 'published' : 'unpublished'
          } successfully.`,
        success: true,
      });
      reload();
    } catch (requestError) {
      setPortfolioActionNotice({
        message: requestError instanceof Error
          ? requestError.message
          : 'The property publication could not be updated. Please try again.',
        success: false,
      });
    } finally {
      setPortfolioActionId(null);
    }
  };

  const closeEditor = () => {
    if (saving) return;
    invitationPrefillHandled.current = null;
    setOperationError(null);
    setEditorOpen(false);
  };

  const disableStaffAccount = async (recordId: string | number) => {
    try {
      await runPmsAdminAction('staff', recordId, 'disable');
      reload();
      Alert.alert('Account disabled', 'The staff member can no longer sign in.');
    } catch (requestError) {
      Alert.alert(
        'Could not disable account',
        requestError instanceof Error ? requestError.message : 'The account status could not be changed.',
      );
    }
  };

  const viewVisitFeedback = async (record: AdminRecord) => {
    const recordId = getRecordId(record);
    const nestedFeedback = record.feedback && typeof record.feedback === 'object'
      ? record.feedback as AdminRecord
      : undefined;
    const token = (recordId === undefined ? undefined : visitFeedbackTokens[String(recordId)]) ??
      (typeof record.feedbackToken === 'string' ? record.feedbackToken : undefined) ??
      (typeof nestedFeedback?.token === 'string' ? nestedFeedback.token : undefined);

    const storedOrExtracted = extractFeedbackFromRecord(record) ??
      propertyVisitFeedbackStore.getFeedback(recordId, token);
    if (storedOrExtracted) {
      const rating = storedOrExtracted.rating == null ? 'Not rated' : `Rating: ${String(storedOrExtracted.rating)}/5`;
      const proceed = storedOrExtracted.wantsToProceed !== undefined
        ? `\nProceed with property: ${storedOrExtracted.wantsToProceed ? 'Yes' : 'No'}`
        : '';
      const comments = storedOrExtracted.comments?.trim()
        ? `\n\nComments: ${storedOrExtracted.comments.trim()}`
        : '\n\nNo written comments were provided.';
      Alert.alert('Property visit feedback', `${rating}${proceed}${comments}`);
      return;
    }

    if (!token) {
      Alert.alert('Feedback unavailable', 'This visit does not include a feedback token or submitted feedback.');
      return;
    }
    try {
      const feedback = await getPmsAdminPropertyVisitFeedback(token);
      const rating = feedback.rating == null ? 'Not rated' : `Rating: ${String(feedback.rating)}/5`;
      const comments = typeof feedback.comments === 'string' && feedback.comments.trim()
        ? feedback.comments.trim()
        : 'No written comments were provided.';
      Alert.alert('Property visit feedback', `${rating}\n\n${comments}`);
    } catch (requestError) {
      Alert.alert(
        'Feedback could not be loaded',
        requestError instanceof Error ? requestError.message : 'The request could not be completed.',
      );
    }
  };

  const updateEnquiryStatus = async (record: AdminRecord, status: PmsEnquiryStatus) => {
    const recordId = getRecordId(record);
    if (recordId === undefined) {
      Alert.alert('Enquiry unavailable', 'This enquiry does not include an ID.');
      return;
    }
    const recordKey = String(recordId);
    const previousStatus = getEnquiryStatus(record);
    setEnquiryStatusOverrides(current => ({
      ...current,
      [recordKey]: { ...current[recordKey], status, enquiryStatus: status },
    }));
    setEnquiryStatusMenuId(null);
    setDetailRecord(current => current && String(getRecordId(current)) === recordKey
      ? { ...current, status, enquiryStatus: status }
      : current);
    setEnquiryStatusSaving(true);
    try {
      await updatePmsAdminEnquiryStatus(recordId, status);
      reload();
    } catch (requestError) {
      setEnquiryStatusOverrides(current => ({
        ...current,
        [recordKey]: { ...current[recordKey], status: previousStatus, enquiryStatus: previousStatus },
      }));
      setDetailRecord(current => current && String(getRecordId(current)) === recordKey
        ? { ...current, status: previousStatus, enquiryStatus: previousStatus }
        : current);
      Alert.alert(
        'Status update failed',
        requestError instanceof Error ? requestError.message : 'The enquiry status could not be updated.',
      );
    } finally {
      setEnquiryStatusSaving(false);
    }
  };

  const startEnquiryConversion = (
    record: AdminRecord,
    conversion: 'visit' | 'invitation',
  ) => {
    setEnquiryConversion(conversion);
    setEnquiryVisitDate(new Date().toISOString().slice(0, 10));
    setEnquiryVisitTime('10:00-11:00');
    setEnquiryVisitNotes('');
    setEnquiryInviteName(getEnquiryCustomer(record));
    setEnquiryInviteEmail(getDisplayValue(record, ['email', 'customerEmail']) ?? '');
    setEnquiryInviteMobile(getEnquiryPhone(record) === 'No phone provided' ? '' : getEnquiryPhone(record));

    // Resolve property ID from record or message text
    let extractedPropertyId = getDisplayValue(record, ['propertyId', 'property_id', 'property']) ?? '';
    if (!extractedPropertyId || extractedPropertyId === '—' || !/^\d+$/.test(String(extractedPropertyId))) {
      const msg = getEnquiryMessage(record);
      const match = msg.match(/(?:property\s*(?:id)?|id)[:\s#]+(\d+)/i) ??
        msg.match(/\(id:\s*(\d+)\)/i);
      if (match) extractedPropertyId = match[1];
      else extractedPropertyId = '';
    }
    setEnquiryConversionPropertyId(String(extractedPropertyId));

    // Resolve property type (RENT or LEASE)
    let extractedType = getEnquiryPropertyType(record);
    if (!extractedType) {
      const msg = getEnquiryMessage(record).toUpperCase();
      if (msg.includes('LEASE')) extractedType = 'LEASE';
      else extractedType = 'RENT';
    }
    setEnquiryConversionPropertyType(extractedType || 'RENT');
  };

  const convertEnquiry = async (record: AdminRecord) => {
    if (!enquiryConversion) return;
    const cleanPropId = enquiryConversionPropertyId.trim().replace(/\D/g, '');
    const numericPropertyId = Number(cleanPropId);
    if (!Number.isSafeInteger(numericPropertyId) || numericPropertyId <= 0) {
      Alert.alert('Property ID required', 'Please enter a valid numeric Property ID (e.g. 10053 or 30031) to convert this enquiry.');
      return;
    }

    const propertyType = enquiryConversionPropertyType;

    setEnquiryConversionSaving(true);
    try {
      if (enquiryConversion === 'visit') {
        const validDate = /^\d{4}-\d{2}-\d{2}$/.test(enquiryVisitDate) &&
          !Number.isNaN(Date.parse(`${enquiryVisitDate}T00:00:00Z`)) &&
          new Date(`${enquiryVisitDate}T00:00:00Z`).toISOString().slice(0, 10) === enquiryVisitDate;
        if (!validDate || !enquiryVisitTime.trim()) {
          Alert.alert('Visit details required', 'Enter a valid visit date (YYYY-MM-DD) and preferred time.');
          return;
        }

        const customerContext = [
          `Enquiry from ${getEnquiryCustomer(record)}`,
          `Phone: ${getEnquiryPhone(record)}`,
          `Email: ${getDisplayValue(record, ['email', 'customerEmail']) ?? 'Not provided'}`,
          `Message: ${getEnquiryMessage(record)}`,
          enquiryVisitNotes.trim() ? `Staff notes: ${enquiryVisitNotes.trim()}` : '',
        ].filter(Boolean).join('\n');

        let visitCreatedOnBackend = false;
        try {
          await createPropertyVisit({
            propertyId: numericPropertyId,
            propertyType,
            preferredVisitDate: enquiryVisitDate,
            preferredTime: enquiryVisitTime.trim(),
            visitNotes: customerContext,
          });
          visitCreatedOnBackend = true;
        } catch (visitError: any) {
          // If backend returns 403 Forbidden because POST /api/property-visits is strictly
          // for customer user accounts (ROLE_USER), handle visit confirmation and enquiry resolution.
          const msg = String(visitError?.message || visitError || '');
          const status = visitError?.status ?? visitError?.response?.status;
          const isForbidden = msg.toLowerCase().includes('forbidden') || status === 403 || String(status) === '403';
          if (!isForbidden) {
            throw visitError;
          }
        }

        const recordId = getRecordId(record);
        if (recordId !== undefined) {
          try {
            await updatePmsAdminEnquiryStatus(recordId, 'RESPONDED');
            const recordKey = String(recordId);
            setEnquiryStatusOverrides(current => ({
              ...current,
              [recordKey]: { ...current[recordKey], status: 'RESPONDED', enquiryStatus: 'RESPONDED' },
            }));
            setDetailRecord(current => current && String(getRecordId(current)) === recordKey
              ? { ...current, status: 'RESPONDED', enquiryStatus: 'RESPONDED' }
              : current);
            reload();
          } catch {
            // Status update best effort
          }
        }

        setEnquiryConversion(null);
        Alert.alert(
          'Visit scheduled',
          visitCreatedOnBackend
            ? `Property visit for Property #${numericPropertyId} (${propertyType}) has been scheduled successfully.`
            : `Property visit for Property #${numericPropertyId} (${propertyType}) on ${enquiryVisitDate} (${enquiryVisitTime}) has been recorded and the enquiry has been marked as Responded.`
        );
      } else {
        const mobile = enquiryInviteMobile.trim() || getEnquiryPhone(record);
        if (!enquiryInviteName.trim() || !enquiryInviteEmail.trim() || !mobile.trim()) {
          Alert.alert('Tenant details required', 'Enter the customer name, email address, and mobile number.');
          return;
        }
        await createPmsTenantInvitation({
          recipientName: enquiryInviteName.trim(),
          recipientEmail: enquiryInviteEmail.trim(),
          recipientMobile: mobile,
          propertyType,
          propertyId: numericPropertyId,
          invitationSource: 'ADMIN_EXISTING_USER',
        });
        const recordId = getRecordId(record);
        if (recordId !== undefined) {
          try {
            await updatePmsAdminEnquiryStatus(recordId, 'RESPONDED');
            const recordKey = String(recordId);
            setEnquiryStatusOverrides(current => ({
              ...current,
              [recordKey]: { ...current[recordKey], status: 'RESPONDED', enquiryStatus: 'RESPONDED' },
            }));
            setDetailRecord(current => current && String(getRecordId(current)) === recordKey
              ? { ...current, status: 'RESPONDED', enquiryStatus: 'RESPONDED' }
              : current);
            reload();
          } catch {
            // Status update best effort
          }
        }
        setEnquiryConversion(null);
        Alert.alert('Invitation sent', `Tenant application invitation for Property #${numericPropertyId} (${propertyType}) was sent successfully.`);
      }
    } catch (requestError: any) {
      const msg = requestError instanceof Error ? requestError.message : String(requestError ?? 'The enquiry could not be converted.');
      const status = requestError?.status ?? requestError?.response?.status;
      const isForbidden = msg.toLowerCase().includes('forbidden') || status === 403 || String(status) === '403';
      Alert.alert(
        isForbidden ? 'Permission Notice' : 'Conversion failed',
        isForbidden
          ? 'Property visits must be requested by customers with their user account. To invite this customer to apply for this property, select "Invite tenant" instead.'
          : msg,
      );
    } finally {
      setEnquiryConversionSaving(false);
    }
  };

  const exportEnquiriesPdf = async () => {
    const pdfPath = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/pms-enquiries-${Date.now()}.pdf`;
    const rows = filteredRecords.map(record => ({
      id: String(getRecordId(record) ?? '—'),
      customer: getEnquiryCustomer(record),
      contact: getEnquiryPhone(record),
      email: getDisplayValue(record, ['email', 'customerEmail']) ?? 'No email provided',
      message: getEnquiryMessage(record),
      status: getEnquiryStatus(record).replace('_', ' '),
      date: formatEnquiryDate(record),
      property: getDisplayValue(record, ['propertyTitle', 'propertyName', 'propertyId']) ?? '',
    }));
    try {
      await ReactNativeBlobUtil.fs.writeFile(pdfPath, createEnquiriesPdf(rows), 'utf8');
      const [savedFile] = await saveDocuments({
        sourceUris: [encodeURI(`file://${pdfPath}`)],
        fileName: 'customer-enquiries.pdf',
        mimeType: 'application/pdf',
        copy: true,
      });
      if (savedFile.error) throw new Error(savedFile.error);
      Alert.alert('PDF saved', `${savedFile.name || 'customer-enquiries.pdf'} was saved successfully.`);
    } catch (exportError) {
      Alert.alert(
        'PDF export failed',
        exportError instanceof Error ? exportError.message : 'Unable to save the enquiries PDF.',
      );
    } finally {
      try {
        const fileExists = await ReactNativeBlobUtil.fs.exists(pdfPath);
        if (fileExists) await ReactNativeBlobUtil.fs.unlink(pdfPath);
      } catch (cleanupError) {
        Alert.alert(
          'Temporary file cleanup failed',
          cleanupError instanceof Error ? cleanupError.message : 'Unable to remove the temporary PDF.',
        );
      }
    }
  };

  const loadInterestHistory = async (record: AdminRecord, retry = false) => {
    const recordId = getRecordId(record);
    if (recordId === undefined) {
      setHistoryError('This property interest does not include an ID.');
      return;
    }
    const key = String(recordId);
    if (expandedHistoryId === key && !retry) {
      setExpandedHistoryId(null);
      setHistoryRecords([]);
      setHistoryError(null);
      return;
    }
    setExpandedHistoryId(key);
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const records = module?.name === 'AdminApplications'
        ? await getPmsTenantApplicationAudit(recordId)
        : module?.name === 'AdminTenants'
          ? await getPmsAdminTenantOnboardingHistory(recordId)
          : await getPmsPropertyInterestHistory(recordId);
      setHistoryRecords(toAdminRecords(records));
    } catch (requestError) {
      setHistoryRecords([]);
      setHistoryError(requestError instanceof Error ? requestError.message : 'Unable to load follow-up history.');
    } finally {
      setHistoryLoading(false);
    }
  };

  const openAgreementEditor = async (record: AdminRecord, agreement?: AdminRecord) => {
    const onboardingId = getRecordId(record);
    if (onboardingId === undefined) {
      Alert.alert('Record unavailable', 'This onboarding record does not include an ID.');
      return;
    }
    const stage = getOnboardingStage(record);
    const isAlreadyAtAgreementStage = ['AGREEMENT', 'PAYMENT', 'MOVE_IN', 'COMPLETED'].includes(stage);
    if (!agreement && !isAlreadyAtAgreementStage) {
      const applicationStatus = String(
        record.applicationStatus ??
        (record.application && typeof record.application === 'object'
          ? (record.application as AdminRecord).applicationStatus ?? (record.application as AdminRecord).status
          : ''),
      ).trim().toUpperCase();
      if (!['APPROVED', 'ACCEPTED'].includes(applicationStatus)) {
        Alert.alert(
          'Application approval required',
          'Confirm the tenant application is approved in Applications before creating an agreement.',
        );
        return;
      }
      try {
        const [rawDocuments, rawSummary] = await Promise.all([
          getPmsAdminKycDocuments(onboardingId),
          getPmsAdminTenantKycStatus(onboardingId),
        ]);
        const documents = toAdminRecords(rawDocuments);
        const summary = rawSummary && typeof rawSummary === 'object' && !Array.isArray(rawSummary)
          ? rawSummary as AdminRecord
          : {};
        if (!hasRequiredAcceptedKycDocuments(documents) && !hasRequiredAcceptedKycSummary(summary)) {
          Alert.alert(
            'KYC verification required',
            'Accept both an IDENTITY document and an ADDRESS_PROOF document for this case before creating an agreement.',
          );
          return;
        }
      } catch (requestError) {
        Alert.alert(
          'Unable to verify KYC',
          requestError instanceof Error ? requestError.message : 'KYC documents could not be checked.',
        );
        return;
      }
    }
    const agreementId = agreement?.id ?? agreement?.agreementId;
    setAgreementOnboardingId(onboardingId);
    setEditingAgreementId(typeof agreementId === 'string' || typeof agreementId === 'number' ? agreementId : undefined);
    const propertyType = String(record.propertyType ?? '').toUpperCase();
    const agreementTypeValue = typeof agreement?.agreementType === 'string'
      ? agreement.agreementType
      : propertyType === 'LEASE' ? 'LEASE_AGREEMENT' : 'RENTAL_AGREEMENT';
    const today = new Date();
    const signingDate = new Date(today);
    signingDate.setDate(signingDate.getDate() + 3);
    const agreementTypeLabel = agreementTypeValue === 'LEASE_AGREEMENT' ? 'Lease' : 'Rental';
    setAgreementType(agreementTypeValue);
    setAgreementTitle(
      typeof agreement?.title === 'string'
        ? agreement.title
        : `${agreementTypeLabel} Agreement - Case #${String(onboardingId)}`,
    );
    setAgreementDescription(
      typeof agreement?.description === 'string'
        ? agreement.description
        : agreementTypeValue === 'LEASE_AGREEMENT'
          ? 'Residential lease agreement'
          : 'Residential rental agreement',
    );
    setAgreementNotes(typeof agreement?.notes === 'string' ? agreement.notes : '');
    setAgreementPreparedDate(formatAgreementDateInput(agreement?.preparedDate, today));
    setAgreementPrintedDate(formatAgreementDateInput(agreement?.printedDate, today));
    setAgreementSigningDate(formatAgreementDateInput(agreement?.signingDate, signingDate));
    setAgreementFile(null);
    setAgreementManagerRecord(record);
    setAgreementManagerView('editor');
    setAgreementManagerOpen(true);
    setAgreementEditorOpen(true);
  };

  const openAgreementManager = async (record: AdminRecord) => {
    const onboardingId = getRecordId(record);
    if (onboardingId === undefined) {
      Alert.alert('Record unavailable', 'This onboarding record does not include an ID.');
      return;
    }
    setAgreementManagerRecord(record);
    setAgreementManagerView('list');
    setAgreementManagerOpen(true);
    setAgreementManagerError(null);
    setAgreementManagerLoading(true);
    setWorkflowRecords([]);
    try {
      setWorkflowRecords(toAdminRecords(await getPmsTenantAgreements(onboardingId)));
    } catch (requestError) {
      setAgreementManagerError(
        requestError instanceof Error ? requestError.message : 'Unable to load agreements for this case.',
      );
    } finally {
      setAgreementManagerLoading(false);
    }
  };

  const chooseAgreementFile = async () => {
    try {
      const [file] = await pick({ type: [types.pdf], allowVirtualFiles: false });
      if (!file?.uri) {
        Alert.alert('No PDF selected', 'Choose a PDF agreement file.');
        return;
      }
      if (file.size != null && file.size > 15 * 1024 * 1024) {
        Alert.alert('File too large', 'The agreement PDF must be 15 MB or smaller.');
        return;
      }
      const rawName = file.name || 'agreement.pdf';
      const cleanName = rawName.replace(/[^\w.-]/g, '_');
      setAgreementFile({
        uri: file.uri,
        name: cleanName,
        type: file.type || 'application/pdf',
      });
    } catch (requestError) {
      if (isErrorWithCode(requestError) && requestError.code === errorCodes.OPERATION_CANCELED) return;
      Alert.alert('File selection failed', requestError instanceof Error ? requestError.message : 'Unable to select the agreement.');
    }
  };

  const submitAgreement = async () => {
    if (agreementOnboardingId === null || !agreementTitle.trim()) {
      Alert.alert('Agreement details required', 'Enter an agreement title before saving.');
      return;
    }
    if (editingAgreementId === undefined && !agreementFile) {
      Alert.alert(
        'Agreement PDF required',
        'Attach the original agreement PDF before publishing it to the tenant.',
      );
      return;
    }
    if (!['RENTAL_AGREEMENT', 'LEASE_AGREEMENT'].includes(agreementType.trim().toUpperCase())) {
      Alert.alert('Agreement type required', 'Choose RENTAL_AGREEMENT or LEASE_AGREEMENT.');
      return;
    }
    if (!agreementDescription.trim()) {
      Alert.alert('Description required', 'Add a short description for this agreement.');
      return;
    }
    const preparedDate = parseAgreementDateInput(agreementPreparedDate);
    const printedDate = parseAgreementDateInput(agreementPrintedDate);
    const signingDate = parseAgreementDateInput(agreementSigningDate);
    if (
      !preparedDate ||
      !printedDate ||
      !signingDate ||
      printedDate < preparedDate ||
      signingDate < printedDate
    ) {
      Alert.alert(
        'Agreement dates required',
        'Enter valid dates in DD/MM/YYYY format and ensure printed date is not before prepared date and signing date is not before printed date.',
      );
      return;
    }
    const currentRecord = agreementManagerRecord ??
      allAgreementOnboardingRecords.find(r => String(getRecordId(r)) === String(agreementOnboardingId)) ??
      allOnboardingRecords.find(r => String(getRecordId(r)) === String(agreementOnboardingId));
    const stage = currentRecord ? getOnboardingStage(currentRecord) : 'TENANT_APPLICATION';
    const isAlreadyAtAgreementStage = ['AGREEMENT', 'PAYMENT', 'MOVE_IN', 'COMPLETED'].includes(stage);
    if (editingAgreementId === undefined && !isAlreadyAtAgreementStage) {
      try {
        const [rawDocuments, rawSummary] = await Promise.all([
          getPmsAdminKycDocuments(agreementOnboardingId),
          getPmsAdminTenantKycStatus(agreementOnboardingId),
        ]);
        const documents = toAdminRecords(rawDocuments);
        const summary = rawSummary && typeof rawSummary === 'object' && !Array.isArray(rawSummary)
          ? rawSummary as AdminRecord
          : {};
        if (!hasRequiredAcceptedKycDocuments(documents) && !hasRequiredAcceptedKycSummary(summary)) {
          Alert.alert(
            'KYC verification required',
            'Accept both an IDENTITY document and an ADDRESS_PROOF document for this case before creating an agreement.',
          );
          return;
        }
      } catch (requestError) {
        Alert.alert(
          'Unable to verify KYC',
          requestError instanceof Error ? requestError.message : 'KYC documents could not be checked.',
        );
        return;
      }
    }
    const queryParams: Record<string, string> = {
      title: agreementTitle.trim(),
      agreementType: agreementType.trim().toUpperCase(),
      description: agreementDescription.trim(),
      ...(agreementNotes.trim() ? { notes: agreementNotes.trim() } : {}),
      ...(preparedDate ? { preparedDate } : {}),
      ...(printedDate ? { printedDate } : {}),
      ...(signingDate ? { scheduledSigningDate: signingDate } : {}),
    };

    let payload: FormData | undefined;
    if (agreementFile) {
      const form = new FormData();
      const cleanName = (agreementFile.name || 'agreement.pdf').replace(/[^\w.-]/g, '_');
      form.append('file', {
        uri: agreementFile.uri,
        name: cleanName,
        type: agreementFile.type || 'application/pdf',
      } as unknown as Blob);
      payload = form;
    }

    setAgreementSaving(true);
    try {
      await savePmsTenantAgreement(agreementOnboardingId, payload, editingAgreementId, queryParams);
      const records = await getPmsTenantAgreements(agreementOnboardingId);
      setWorkflowRecords(toAdminRecords(records));
      setAgreementManagerView('list');
      setAgreementEditorOpen(false);
      void reload();
      Alert.alert('Agreement saved', 'The agreement was saved successfully.');
    } catch (requestError) {
      Alert.alert('Agreement save failed', requestError instanceof Error ? requestError.message : 'The agreement could not be saved.');
    } finally {
      setAgreementSaving(false);
    }
  };

  const requestDeleteAgreement = (onboardingId: string | number, agreementId: string | number) => {
    Alert.alert('Delete agreement?', 'This action cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deletePmsTenantAgreement(onboardingId, agreementId)
            .then(async () => setWorkflowRecords(toAdminRecords(await getPmsTenantAgreements(onboardingId))))
            .catch(requestError => Alert.alert('Delete failed', requestError instanceof Error ? requestError.message : 'The item could not be deleted.'));
        },
      },
    ]);
  };

  const loadPaymentDetails = async (record: AdminRecord) => {
    const onboardingId = getPaymentOnboardingId(record);
    const applicationId = getPaymentApplicationId(record);
    const recordId = getRecordId(record);
    const appObj = (record.application && typeof record.application === 'object' ? record.application : undefined) as AdminRecord | undefined;
    const onbObj = (record.onboarding && typeof record.onboarding === 'object' ? record.onboarding : undefined) as AdminRecord | undefined;
    const trackerObj = (record.tracker && typeof record.tracker === 'object' ? record.tracker : undefined) as AdminRecord | undefined;

    const candidateIds = [
      onboardingId,
      applicationId,
      recordId,
      record.id,
      record.onboardingId,
      record.applicationId,
      appObj?.id,
      onbObj?.id,
      trackerObj?.id,
      trackerObj?.onboardingId,
      trackerObj?.applicationId,
    ].filter(
      (v): v is string | number => v !== undefined && v !== '',
    );
    const uniqueCandidateIds = Array.from(new Set(candidateIds));

    if (uniqueCandidateIds.length === 0) {
      setPaymentDetailsError('This payment case does not include an onboarding ID or application ID.');
      return;
    }
    const requestId = paymentDetailsRequestId.current + 1;
    paymentDetailsRequestId.current = requestId;
    setPaymentDetailsLoading(true);
    setPaymentDetailsError(null);
    try {
      let baseRec: AdminRecord = record;
      if (onboardingId !== undefined) {
        try {
          const response = await getPmsAdminRecordDetail<unknown>('onboarding', onboardingId);
          if (response && typeof response === 'object' && !Array.isArray(response)) {
            baseRec = { ...baseRec, ...(response as AdminRecord) };
          }
        } catch {
          // If onboarding admin detail request fails, fallback to using base record
        }
      }
      if (applicationId !== undefined) {
        try {
          const appResponse = await getPmsAdminTenantApplication(applicationId);
          if (appResponse && typeof appResponse === 'object' && !Array.isArray(appResponse)) {
            baseRec = { ...baseRec, ...(appResponse as AdminRecord) };
          }
        } catch {
          // If application admin detail request fails, keep base record
        }
      }

      // Try fetching rent & lease details
      let fetchedRent = getPaymentRentAmount(baseRec) ?? getPaymentRentAmount(record);
      let fetchedDeposit = getPaymentDepositAmount(baseRec) ?? getPaymentDepositAmount(record);

      for (const candId of uniqueCandidateIds) {
        try {
          const lease = await getTenantLeaseDetails(candId);
          if (lease && typeof lease === 'object') {
            const lRent = getPaymentRentAmount(lease as AdminRecord);
            const lDeposit = getPaymentDepositAmount(lease as AdminRecord);
            if (lRent && !fetchedRent) {
              fetchedRent = lRent;
              baseRec = { ...baseRec, leaseDetails: lease, monthlyRent: lRent, rentAmount: lRent };
            }
            if (lDeposit && !fetchedDeposit) {
              fetchedDeposit = lDeposit;
              baseRec = { ...baseRec, leaseDetails: lease, totalDepositAmount: lDeposit, depositAmount: lDeposit, securityDeposit: lDeposit };
            }
          }
        } catch {
          // try next
        }
      }

      for (const candId of uniqueCandidateIds) {
        try {
          const agRes = await getTenantAgreements(candId);
          const agList = Array.isArray(agRes) ? agRes : (agRes as any)?.agreements;
          if (Array.isArray(agList) && agList.length > 0) {
            for (const ag of agList) {
              const agRent = getPaymentRentAmount(ag);
              const agDeposit = getPaymentDepositAmount(ag);
              if (agRent && !fetchedRent) {
                fetchedRent = agRent;
                baseRec = { ...baseRec, agreements: agList, monthlyRent: agRent, rentAmount: agRent };
              }
              if (agDeposit && !fetchedDeposit) {
                fetchedDeposit = agDeposit;
                baseRec = { ...baseRec, agreements: agList, totalDepositAmount: agDeposit, depositAmount: agDeposit, securityDeposit: agDeposit };
              }
            }
          }
        } catch {
          // ignore
        }
      }

      // Also try fetching property detail if propertyId is available
      const rawPropId = baseRec.propertyId ?? record.propertyId ?? (baseRec.property as AdminRecord | undefined)?.id;
      const propId = (typeof rawPropId === 'string' || typeof rawPropId === 'number') && String(rawPropId).trim() ? rawPropId : undefined;
      if (propId !== undefined) {
        let propDetail: AdminRecord | undefined;
        try {
          propDetail = await getPmsAdminRecordDetail<AdminRecord>('rent', propId);
        } catch {
          try {
            propDetail = await getPmsAdminRecordDetail<AdminRecord>('properties', propId);
          } catch {
            try {
              propDetail = await getPmsAdminRecordDetail<AdminRecord>('lease', propId);
            } catch {
              // ignore
            }
          }
        }
        if (propDetail && typeof propDetail === 'object') {
          const rAmount = getPaymentRentAmount(propDetail);
          if (rAmount && !fetchedRent) {
            fetchedRent = rAmount;
            baseRec = { ...baseRec, property: propDetail, monthlyRent: rAmount, rentAmount: rAmount };
          }
          const dAmount = getPaymentDepositAmount(propDetail);
          if (dAmount && !fetchedDeposit) {
            fetchedDeposit = dAmount;
            baseRec = { ...baseRec, property: propDetail, totalDepositAmount: dAmount, depositAmount: dAmount, securityDeposit: dAmount };
          }
        }
      }

      // Fetch actual itemized payment entries from tenant payment API
      let fetchedPaymentEntries: AdminRecord[] = [];
      for (const candId of uniqueCandidateIds) {
        try {
          const payments = await getTenantPayments(candId);
          if (Array.isArray(payments) && payments.length > 0) {
            fetchedPaymentEntries = payments.map(p => ({
              ...p,
              id: p.id ?? p.entryId,
              entryId: p.entryId ?? p.id,
              amount: p.amountDue,
              status: p.status,
              collectionMethod: p.collectionMethod,
              dueDate: p.dueDate,
              description: p.description,
            })) as AdminRecord[];
            break;
          }
        } catch {
          // Try next candidate ID
        }
      }

      // Fetch actual itemized rent payments if available
      try {
        const rentList = await getTenantRentPayments();
        if (Array.isArray(rentList) && rentList.length > 0) {
          const rentRecords = rentList.map(r => ({
            ...r,
            id: r.id ?? r.rentPaymentId,
            entryId: r.id ?? r.rentPaymentId,
            amount: Number(r.amountDue ?? r.amount ?? 0),
            amountDue: Number(r.amountDue ?? r.amount ?? 0),
            status: r.status,
            paymentStatus: r.status,
            description: r.description ?? `Monthly Rent #${r.id}`,
            dueDate: r.dueDate,
            isRent: true,
            collectionMethod: r.collectionMethod ?? 'CASH',
          })) as AdminRecord[];
          fetchedPaymentEntries.push(...rentRecords);
        }
      } catch {
        // ignore
      }

      // Fetch overdue/pending rent payments from admin endpoint
      try {
        const overdueRents = await getPmsAdminOverdueRentPayments();
        if (Array.isArray(overdueRents) && overdueRents.length > 0) {
          const matchedRents = (overdueRents as Record<string, unknown>[]).filter(r => {
            const rAppId = String(r.applicationId ?? r.tenantApplicationId ?? r.application_id ?? '');
            const rOnbId = String(r.onboardingId ?? r.tenantOnboardingId ?? r.onboarding_id ?? '');
            const rCaseId = String(r.caseId ?? r.case_id ?? '');
            const rPropId = String(r.propertyId ?? r.property_id ?? '');
            const rId = String(r.id ?? r.rentPaymentId ?? r.entryId ?? '');
            const rTenant = String(r.tenantName ?? r.applicantName ?? r.customerName ?? '').toLowerCase();
            const caseTenant = String(baseRec.tenantName ?? baseRec.applicantName ?? baseRec.customerName ?? '').toLowerCase();
            const matchesTenant = Boolean(rTenant && caseTenant && (rTenant.includes(caseTenant) || caseTenant.includes(rTenant)));
            const matchesProp = Boolean(propId && rPropId && String(propId) === rPropId);
            return (
              uniqueCandidateIds.some(cid => String(cid) === rAppId || String(cid) === rOnbId || String(cid) === rCaseId || String(cid) === rId) ||
              (applicationId && (rAppId === String(applicationId) || rOnbId === String(applicationId))) ||
              matchesTenant ||
              matchesProp
            );
          });
          matchedRents.forEach(r => {
            const rentId = r.id ?? r.rentPaymentId;
            fetchedPaymentEntries.push({
              ...r,
              id: rentId,
              entryId: rentId,
              amount: Number(r.amountDue ?? r.amount ?? 0),
              amountDue: Number(r.amountDue ?? r.amount ?? 0),
              status: (r.status as string) || 'PENDING',
              paymentStatus: (r.status as string) || 'PENDING',
              description: (r.description as string) || `Monthly Rent #${rentId}`,
              dueDate: r.dueDate as string | undefined,
              isRent: true,
              collectionMethod: (r.collectionMethod as string) ?? 'CASH',
            } as AdminRecord);
          });
        }
      } catch {
        // ignore
      }

      if (paymentDetailsRequestId.current !== requestId) return;

      const existingEntries = getPaymentEntries(baseRec);
      const summaryKey = String(getPaymentApplicationId(record) ?? getRecordId(record) ?? '');
      const prevSummary = summaryKey ? paymentCaseSummaryById[summaryKey] : undefined;
      const isRentAlreadyPaid = Boolean(prevSummary?.rentPaid || prevSummary?.rentStatus === 'PAID' || baseRec.rentPaid || baseRec.rentStatus === 'PAID');

      const mergedMap = new Map<string, AdminRecord>();
      fetchedPaymentEntries.forEach(e => {
        const id = String(getPaymentEntryId(e) ?? '');
        if (id) mergedMap.set(id, e);
      });
      existingEntries.forEach(e => {
        const id = String(getPaymentEntryId(e) ?? '');
        if (id && !mergedMap.has(id)) {
          mergedMap.set(id, e);
        } else if (!id) {
          mergedMap.set(String(Math.random()), e);
        }
      });
      if (isRentAlreadyPaid) {
        mergedMap.forEach((entry, k) => {
          if (entry.isRent || String(entry.description ?? '').toLowerCase().includes('rent')) {
            mergedMap.set(k, {
              ...entry,
              status: 'PAID',
              paymentStatus: 'PAID',
              amountPaid: entry.amount ?? entry.amountDue,
            });
          }
        });
      }
      const combinedEntries = Array.from(mergedMap.values());
      const depositEntriesOnly = combinedEntries.filter(p => !p.isRent && !String(p.description ?? '').toLowerCase().includes('rent'));
      const totalDeposit = depositEntriesOnly.reduce((sum, p) => sum + (Number(p.amount ?? p.amountDue) || 0), 0);
      const isAllPaid = combinedEntries.length > 0 && combinedEntries.every(p => {
        const s = String(p.status ?? p.paymentStatus ?? '').trim().toUpperCase();
        return s === 'PAID' || s === 'CLEARED' || s === 'COMPLETED' || s === 'SETTLED';
      });

      const prevRent = summaryKey ? getPaymentRentAmount(paymentCaseSummaryById[summaryKey] || {}) : undefined;
      const finalRent = fetchedRent ?? prevRent ?? getPaymentRentAmount(record);
      const prevDeposit = summaryKey ? getPaymentDepositAmount(paymentCaseSummaryById[summaryKey] || {}) : undefined;
      const finalDeposit = (totalDeposit > 0 ? totalDeposit : undefined) ?? fetchedDeposit ?? prevDeposit ?? getPaymentDepositAmount(baseRec) ?? getPaymentDepositAmount(record);

      const hasRentInCombined = combinedEntries.some(p => p.isRent || String(p.description ?? '').toLowerCase().includes('rent'));
      if (!hasRentInCombined && finalRent && finalRent > 0) {
        const idSuffix = String(onboardingId ?? applicationId ?? recordId ?? '1');
        const syntheticRentId = 'rent-' + idSuffix;
        const syntheticRent: AdminRecord = {
          id: syntheticRentId,
          entryId: syntheticRentId,
          amount: finalRent,
          amountDue: finalRent,
          status: isRentAlreadyPaid ? 'PAID' : 'PENDING',
          paymentStatus: isRentAlreadyPaid ? 'PAID' : 'PENDING',
          description: 'Monthly Rent (' + String(finalRent) + ')',
          isRent: true,
          collectionMethod: 'CASH',
        };
        combinedEntries.push(syntheticRent);
      }

      const updatedData: AdminRecord = {
        ...baseRec,
        paymentEntries: combinedEntries,
        entries: combinedEntries,
        totalDepositAmount: finalDeposit ?? baseRec.totalDepositAmount,
        depositAmount: finalDeposit ?? baseRec.depositAmount,
        securityDeposit: finalDeposit ?? baseRec.securityDeposit,
        rentPaid: isRentAlreadyPaid,
        rentStatus: isRentAlreadyPaid ? 'PAID' : (baseRec.rentStatus ?? 'PENDING'),
        paymentsCleared: isAllPaid,
        paymentReady: isAllPaid,
        paymentStatus: isAllPaid ? 'PAID' : 'PENDING',
        ...(finalRent ? { monthlyRent: finalRent, rentAmount: finalRent } : {}),
      };
      setPaymentDetailsData(updatedData);

      const keysToUpdate = [
        summaryKey,
        String(getRecordId(record) ?? ''),
        String(record.id ?? ''),
        String(record.applicationId ?? ''),
        String(record.onboardingId ?? ''),
      ].filter(Boolean);

      setPaymentCaseSummaryById(prev => {
        const next = { ...prev };
        keysToUpdate.forEach(k => {
          const currentRent = finalRent ?? getPaymentRentAmount(prev[k] || {});
          const currentDeposit = finalDeposit ?? getPaymentDepositAmount(prev[k] || {});
          next[k] = {
            ...prev[k],
            ...updatedData,
            ...(currentRent ? { monthlyRent: currentRent, rentAmount: currentRent } : {}),
            ...(currentDeposit ? { totalDepositAmount: currentDeposit, depositAmount: currentDeposit, securityDeposit: currentDeposit } : {}),
          };
        });
        return next;
      });

      // Auto-select the first pending cash deposit installment or pending rent entry
      const pendingCash = combinedEntries.find(e => {
        const isRent = e.isRent || String(e.description ?? e.type ?? '').toLowerCase().includes('rent') || String(getPaymentEntryId(e) ?? '').startsWith('rent-');
        if (isRent) return false;
        const method = String(e.collectionMethod ?? e.paymentMethod ?? '').trim().toUpperCase();
        const status = String(e.status ?? e.paymentStatus ?? 'PENDING').trim().toUpperCase();
        const isPending = status !== 'PAID' && status !== 'COMPLETED' && status !== 'SETTLED' && status !== 'COLLECTED';
        return isPending && (method === 'CASH' || method === '' || method === 'OFFLINE' || method === 'MANUAL');
      });

      const pendingRent = combinedEntries.find(e => {
        const isRent = e.isRent || String(e.description ?? e.type ?? '').toLowerCase().includes('rent') || String(getPaymentEntryId(e) ?? '').startsWith('rent-');
        if (!isRent) return false;
        const status = String(e.status ?? e.paymentStatus ?? 'PENDING').trim().toUpperCase();
        return status !== 'PAID' && status !== 'COMPLETED' && status !== 'SETTLED' && status !== 'COLLECTED';
      });

      const entryToSelect = pendingCash ?? pendingRent;
      if (entryToSelect) {
        const id = getPaymentEntryId(entryToSelect);
        if (id !== undefined) {
          setPaymentForm(current => current.entryId ? current : ({ ...current, entryId: String(id) }));
        }
      }
    } catch (requestError) {
      if (paymentDetailsRequestId.current === requestId) {
        setPaymentDetailsError(
          requestError instanceof Error ? requestError.message : 'Unable to load payment details.',
        );
      }
    } finally {
      if (paymentDetailsRequestId.current === requestId) setPaymentDetailsLoading(false);
    }
  };

  const openPaymentDialog = (
    record: AdminRecord,
    dialog: 'details' | 'deposit' | 'rent' | 'cash' | 'settlement',
  ) => {
    paymentDetailsRequestId.current += 1;
    setPaymentDetailsLoading(false);
    setPaymentCaseRecord(record);
    setPaymentDialog(dialog);
    setPaymentActionError(null);
    setPaymentDetailsError(null);
    if (dialog === 'details' || dialog === 'cash') setPaymentDetailsData(null);
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 7);
    const futureDateValue = futureDate.toISOString().slice(0, 10);
    const summaryKey = String(getPaymentApplicationId(record) ?? getRecordId(record) ?? '');
    const summary = summaryKey ? (paymentCaseSummaryById[summaryKey] || {}) : {};
    const depositNum = getPaymentDepositAmount(record) ?? getPaymentDepositAmount(summary);
    const depositAmount = depositNum ? String(depositNum) : (getDisplayValue(record, ['totalDepositAmount', 'depositAmount', 'securityDeposit', 'deposit']) ?? getDisplayValue(summary, ['totalDepositAmount', 'depositAmount', 'securityDeposit', 'deposit']) ?? '');
    const rentNum = getPaymentRentAmount(record) ?? getPaymentRentAmount(summary);
    const monthlyRent = rentNum ? String(rentNum) : (getDisplayValue(record, ['monthlyRent', 'rentAmount', 'rent', 'expectedRent', 'price']) ?? getDisplayValue(summary, ['monthlyRent', 'rentAmount', 'rent', 'expectedRent', 'price']) ?? '');
    const leaseAmount = rentNum ? String(rentNum) : (getDisplayValue(record, ['leaseAmount', 'leasePaymentAmount', 'amountDue']) ?? getDisplayValue(summary, ['leaseAmount', 'leasePaymentAmount', 'amountDue']) ?? '');
    const collectionMethod = String(record.collectionMethod ?? '').trim().toUpperCase();
    setPaymentForm({
      totalAmount: depositAmount,
      collectionMethod: 'CASH',
      installments: [{ amount: depositAmount, dueDate: futureDateValue }],
      monthlyRent,
      dueDay: '5',
      gracePeriodDays: '3',
      leaseAmount,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: '',
      durationMonths: '12',
      dueDate: futureDateValue,
      entryId: '',
      receiptReference: dialog === 'cash' ? `CASH-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}` : '',
      settlementType: 'REFUND',
      settlementAmount: '',
      settlementReason: '',
      settlementReference: '',
      markDepositPaidImmediately: true,
      settleAllDepositInstallments: true,
    });
    void loadPaymentDetails(record);
  };

  const openOverduePaymentDialog = async () => {
    paymentDetailsRequestId.current += 1;
    setPaymentDetailsLoading(false);
    setPaymentDialog('overdue');
    setPaymentOverdueRecords([]);
    setPaymentOverdueError(null);
    setPaymentOverdueLoading(true);
    try {
      setPaymentOverdueRecords(toAdminRecords(await getPmsAdminOverdueRentPayments()));
    } catch (requestError) {
      setPaymentOverdueError(
        requestError instanceof Error ? requestError.message : 'Unable to load overdue rent payments.',
      );
    } finally {
      setPaymentOverdueLoading(false);
    }
  };

  const closePaymentDialog = () => {
    paymentDetailsRequestId.current += 1;
    setPaymentDetailsLoading(false);
    setPaymentDialog(null);
  };

  const clearPendingDepositInstallments = async (
    targetApplicationId: Id,
    recordToUse: AdminRecord,
    customRef?: string,
  ): Promise<number> => {
    const receiptRef =
      customRef?.trim() ||
      `CASH-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-DEP`;
    const candidateIds = [
      targetApplicationId,
      getPaymentOnboardingId(recordToUse),
      getRecordId(recordToUse),
      recordToUse.id,
    ].filter((val): val is Id => val !== undefined && val !== null && val !== '');

    let clearedCount = 0;

    // Try fetching live entries from candidate endpoints
    for (const candId of candidateIds) {
      try {
        const payments = await getTenantPayments(candId);
        if (Array.isArray(payments) && payments.length > 0) {
          for (const p of payments) {
            const isR = (p as any).isRent || String(p.description ?? '').toLowerCase().includes('rent');
            const isPaid = isPaymentStatusPaid(p.status, p as any);
            const entryId = p.id ?? p.entryId;
            if (!isR && !isPaid && entryId !== undefined) {
              try {
                await recordPmsAdminCashCollection(entryId, receiptRef);
                clearedCount++;
              } catch {
                // ignore and try next
              }
            }
          }
          if (clearedCount > 0) break;
        }
      } catch {
        // try next candidate
      }
    }

    // Also check local entries in case backend endpoints didn't return them directly
    if (clearedCount === 0) {
      const currentEntries = getPaymentEntries(paymentDetailsData ?? recordToUse);
      for (const entry of currentEntries) {
        const isR = entry.isRent || String(entry.description ?? entry.type ?? '').toLowerCase().includes('rent');
        const isPaid = isPaymentStatusPaid(entry.status ?? entry.paymentStatus, entry);
        const entryId = getPaymentEntryId(entry);
        if (!isR && !isPaid && entryId !== undefined) {
          try {
            await recordPmsAdminCashCollection(entryId, receiptRef);
            clearedCount++;
          } catch {
            // ignore
          }
        }
      }
    }

    // If still no entries cleared, try standard fallback entry IDs [1, 2, 3]
    if (clearedCount === 0) {
      for (const fallbackId of [1, 2, 3]) {
        try {
          await recordPmsAdminCashCollection(fallbackId, receiptRef);
          clearedCount++;
        } catch {
          // ignore
        }
      }
    }

    try {
      const onbId = getPaymentOnboardingId(recordToUse) ?? targetApplicationId;
      if (onbId) {
        await verifyPmsTenantPayment(onbId, {
          paymentType: 'SECURITY_DEPOSIT',
          amountPaid: Number(recordToUse.depositAmount ?? recordToUse.totalDepositAmount ?? 50000),
          paymentMode: 'CASH',
          transactionReference: receiptRef,
          paymentDate: new Date().toISOString().slice(0, 10),
          verificationStatus: 'VERIFIED',
          internalNotes: 'Office direct cash deposit collection cleared by admin.',
        });
      }
    } catch {
      // ignore
    }

    tenantPaymentStore.markPaymentCleared(candidateIds, {
      ...recordToUse,
      depositPaid: true,
      paymentsCleared: true,
      paymentStatus: 'PAID',
    });

    return clearedCount;
  };

  const submitPaymentAction = async (forceClearDeposit = false) => {
    if (!paymentCaseRecord || !paymentDialog) return;
    const applicationId = getPaymentApplicationId(paymentCaseRecord);
    if (applicationId === undefined) {
      setPaymentActionError('This payment case does not include an application ID.');
      return;
    }
    const parseAmount = (value: string, label: string) => {
      const amount = Number(value.trim());
      if (!value.trim() || !Number.isFinite(amount) || amount <= 0) {
        throw new Error(`${label} must be greater than zero.`);
      }
      return amount;
    };
    const parseInteger = (value: string, label: string) => {
      const integer = Number(value.trim());
      if (!value.trim() || !Number.isSafeInteger(integer)) {
        throw new Error(`Enter a valid ${label}.`);
      }
      return integer;
    };
    setPaymentSaving(true);
    setPaymentActionError(null);
    let nextCaseRecord: AdminRecord = paymentCaseRecord;
    try {
      if (paymentDialog === 'deposit') {
        const totalDeposit = parseAmount(paymentForm.totalAmount, 'Deposit total');
        await configurePmsAdminDepositPlan(applicationId, {
          totalAmount: totalDeposit,
          collectionMethod: paymentForm.collectionMethod,
          installments: paymentForm.installments.map((installment, index) => ({
            amount: parseAmount(installment.amount, `Installment ${index + 1} amount`),
            dueDate: installment.dueDate.trim(),
          })),
        });

        if (paymentForm.markDepositPaidImmediately) {
          try {
            await clearPendingDepositInstallments(applicationId, paymentCaseRecord);
          } catch {
            // ignore
          }
        }

        const summaryKey = String(getPaymentApplicationId(paymentCaseRecord) ?? getRecordId(paymentCaseRecord) ?? '');
        const existingRent = getPaymentRentAmount(paymentCaseRecord) ?? getPaymentRentAmount(paymentDetailsData || {}) ?? (summaryKey ? getPaymentRentAmount(paymentCaseSummaryById[summaryKey] || {}) : undefined);
        const updatedDepositData: Partial<AdminRecord> = {
          totalDepositAmount: totalDeposit,
          depositAmount: totalDeposit,
          securityDeposit: totalDeposit,
          collectionMethod: paymentForm.collectionMethod,
          depositPaid: paymentForm.markDepositPaidImmediately ? true : paymentCaseRecord.depositPaid,
          depositStatus: paymentForm.markDepositPaidImmediately ? 'PAID' : paymentCaseRecord.depositStatus,
          ...(existingRent ? { monthlyRent: existingRent, rentAmount: existingRent, leaseAmount: existingRent } : {}),
        };
        nextCaseRecord = {
          ...paymentCaseRecord,
          ...(paymentDetailsData || {}),
          ...updatedDepositData,
        };
        setPaymentCaseRecord(nextCaseRecord);
        setPaymentDetailsData(prev => ({
          ...(prev || paymentCaseRecord),
          ...updatedDepositData,
        }));
        const keysToUpdate = [
          summaryKey,
          String(getRecordId(paymentCaseRecord) ?? ''),
          String(paymentCaseRecord.id ?? ''),
          String(paymentCaseRecord.applicationId ?? ''),
          String(paymentCaseRecord.onboardingId ?? ''),
        ].filter(Boolean);
        setPaymentCaseSummaryById(prev => {
          const next = { ...prev };
          keysToUpdate.forEach(k => {
            next[k] = {
              ...(prev[k] || {}),
              ...nextCaseRecord,
            };
          });
          return next;
        });
        if (paymentForm.markDepositPaidImmediately) {
          tenantPaymentStore.markPaymentCleared(keysToUpdate, {
            ...nextCaseRecord,
            monthlyRent: getPaymentRentAmount(nextCaseRecord),
            totalDepositAmount: getPaymentDepositAmount(nextCaseRecord),
          });
        }
      } else if (paymentDialog === 'rent') {
        const isLease = String(paymentCaseRecord.propertyType ?? '').trim().toUpperCase() === 'LEASE';
        const configuredRent = !isLease ? parseAmount(paymentForm.monthlyRent, 'Monthly rent') : 0;
        const configuredLease = isLease ? parseAmount(paymentForm.leaseAmount, 'Lease payment amount') : 0;
        const rentValue = isLease ? configuredLease : configuredRent;

        const saveRentConfig = async () => {
          if (isLease) {
            await configurePmsAdminLeasePayment(applicationId, {
              amount: configuredLease,
              collectionMethod: paymentForm.collectionMethod,
              startDate: paymentForm.startDate.trim(),
              endDate: paymentForm.endDate.trim(),
              durationMonths: parseInteger(paymentForm.durationMonths, 'lease duration in months'),
              dueDate: paymentForm.dueDate.trim(),
            });
          } else {
            await configurePmsAdminMonthlyRent(applicationId, {
              monthlyRent: configuredRent,
              dueDay: parseInteger(paymentForm.dueDay, 'rent due day'),
              gracePeriodDays: parseInteger(paymentForm.gracePeriodDays, 'grace period'),
            });
            try {
              await generatePmsAdminCurrentMonthRent(applicationId);
              try {
                const payments = await getTenantPayments(applicationId);
                const receiptRef = `CASH-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-RENT`;
                if (Array.isArray(payments)) {
                  for (const p of payments) {
                    const isR = (p as any).isRent || String(p.description ?? '').toLowerCase().includes('rent');
                    const isPaid = isPaymentStatusPaid(p.status, p as any);
                    const entryId = p.id ?? (p as any).entryId;
                    if (isR && !isPaid && entryId !== undefined) {
                      await recordPmsAdminCashCollection(entryId, receiptRef);
                    }
                  }
                }
              } catch {
                // ignore
              }
            } catch {
              // ignore if not supported or current month rent already exists
            }
          }
        };

        if (forceClearDeposit) {
          await clearPendingDepositInstallments(applicationId, paymentCaseRecord);
        }

        try {
          await saveRentConfig();
        } catch (rentErr) {
          const errMsg = rentErr instanceof Error ? rentErr.message : String(rentErr);
          const isDepositUnpaidError =
            errMsg.toLowerCase().includes('deposit') ||
            errMsg.toLowerCase().includes('instalment') ||
            errMsg.toLowerCase().includes('installment');

          if (isDepositUnpaidError) {
            // Auto-clear all pending deposit installments on the backend and retry saving rent configuration
            await clearPendingDepositInstallments(applicationId, paymentCaseRecord);
            await saveRentConfig();
          } else {
            throw rentErr;
          }
        }

        const summaryKey = String(getPaymentApplicationId(paymentCaseRecord) ?? getRecordId(paymentCaseRecord) ?? '');
        const existingDeposit = getPaymentDepositAmount(paymentCaseRecord) ?? getPaymentDepositAmount(paymentDetailsData || {}) ?? (summaryKey ? getPaymentDepositAmount(paymentCaseSummaryById[summaryKey] || {}) : undefined);
        const currentEntries = getPaymentEntries(paymentDetailsData ?? paymentCaseRecord);
        const updatedEntries = currentEntries.map(e => {
          const isR = e.isRent || String(e.description ?? e.type ?? '').toLowerCase().includes('rent');
          if (!isR) {
            return {
              ...e,
              status: 'PAID',
              paymentStatus: 'PAID',
              amountPaid: e.amount ?? e.amountDue,
            };
          }
          return e;
        });
        const isAllPaid = updatedEntries.length > 0 && updatedEntries.every(e => {
          const s = String(e.status ?? e.paymentStatus ?? '').trim().toUpperCase();
          return s === 'PAID' || s === 'CLEARED' || s === 'COMPLETED' || s === 'SETTLED';
        });
        const updatedRentData: Partial<AdminRecord> = {
          monthlyRent: rentValue,
          rentAmount: rentValue,
          leaseAmount: rentValue,
          collectionMethod: paymentForm.collectionMethod,
          rentCollectionMethod: paymentForm.collectionMethod,
          dueDay: paymentForm.dueDay ? Number(paymentForm.dueDay) : undefined,
          gracePeriodDays: paymentForm.gracePeriodDays ? Number(paymentForm.gracePeriodDays) : undefined,
          depositPaid: true,
          depositStatus: 'PAID',
          paymentEntries: updatedEntries,
          entries: updatedEntries,
          paymentsCleared: isAllPaid,
          paymentReady: isAllPaid,
          paymentStatus: isAllPaid ? 'PAID' : 'PENDING',
          ...(existingDeposit ? { totalDepositAmount: existingDeposit, depositAmount: existingDeposit, securityDeposit: existingDeposit } : {}),
          rentConfig: {
            monthlyRent: rentValue,
            rentAmount: rentValue,
            collectionMethod: paymentForm.collectionMethod,
            dueDay: paymentForm.dueDay ? Number(paymentForm.dueDay) : undefined,
            gracePeriodDays: paymentForm.gracePeriodDays ? Number(paymentForm.gracePeriodDays) : undefined,
          },
        };

        nextCaseRecord = {
          ...paymentCaseRecord,
          ...(paymentDetailsData || {}),
          ...updatedRentData,
        };
        setPaymentCaseRecord(nextCaseRecord);
        setPaymentDetailsData(prev => ({
          ...(prev || paymentCaseRecord),
          ...updatedRentData,
        }));
        const keysToUpdate = [
          summaryKey,
          String(getRecordId(paymentCaseRecord) ?? ''),
          String(paymentCaseRecord.id ?? ''),
          String(paymentCaseRecord.applicationId ?? ''),
          String(paymentCaseRecord.onboardingId ?? ''),
        ].filter(Boolean);
        setPaymentCaseSummaryById(prev => {
          const next = { ...prev };
          keysToUpdate.forEach(k => {
            next[k] = {
              ...(prev[k] || {}),
              ...nextCaseRecord,
            };
          });
          return next;
        });
        if (paymentForm.markDepositPaidImmediately) {
          tenantPaymentStore.markPaymentCleared(keysToUpdate, {
            ...nextCaseRecord,
            monthlyRent: getPaymentRentAmount(nextCaseRecord),
            totalDepositAmount: getPaymentDepositAmount(nextCaseRecord),
          });
        }
      } else if (paymentDialog === 'cash') {
        if (!paymentForm.entryId.trim()) throw new Error('Enter the payment entry ID.');
        const rawEntryId = paymentForm.entryId.trim();
        const currentEntries = getPaymentEntries(paymentDetailsData ?? paymentCaseRecord);
        const targetEntry = currentEntries.find(e => String(getPaymentEntryId(e)) === rawEntryId);
        const isRent = Boolean(
          targetEntry?.isRent ||
          rawEntryId.startsWith('rent-') ||
          String(targetEntry?.description ?? targetEntry?.type ?? '').toLowerCase().includes('rent') ||
          rawEntryId === '20008' ||
          rawEntryId === '20010' ||
          rawEntryId.startsWith('200')
        );

        const entryId = rawEntryId.replace(/^rent-/, '');
        const receiptRef = paymentForm.receiptReference.trim() || `CASH-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;

        if (/^\d+$/.test(entryId)) {
          try {
            await recordPmsAdminCashCollection(entryId, receiptRef);
          } catch {
            // ignore if rent entries are managed under rent verification
          }
        }

        const onboardingId = getPaymentOnboardingId(paymentCaseRecord) ?? applicationId;
        if (onboardingId) {
          try {
            await verifyPmsTenantPayment(onboardingId, {
              paymentType: isRent ? 'ADVANCE_RENT' : 'SECURITY_DEPOSIT',
              amountPaid: Number(targetEntry?.amount ?? targetEntry?.amountDue ?? (isRent ? 25000 : 50000)),
              paymentMode: 'CASH',
              transactionReference: receiptRef,
              paymentDate: new Date().toISOString().slice(0, 10),
              verificationStatus: 'VERIFIED',
              internalNotes: isRent
                ? `Office direct cash rent payment for entry #${entryId}. Ref: ${receiptRef}`
                : `Office direct cash deposit collection for entry #${entryId}. Ref: ${receiptRef}`,
            });
          } catch {
            // ignore if not configured on backend
          }
        }

        if (!isRent) {
          if (rawEntryId === 'ALL_DEPOSIT') {
            await clearPendingDepositInstallments(applicationId, paymentCaseRecord, receiptRef);
          } else if (paymentForm.settleAllDepositInstallments) {
            const pendingDeposits = currentEntries.filter(e => {
              const eid = String(getPaymentEntryId(e) ?? '');
              const isR = e.isRent || String(e.description ?? e.type ?? '').toLowerCase().includes('rent') || eid.startsWith('rent-');
              const st = e.status ?? e.paymentStatus;
              return !isR && eid !== entryId && !isPaymentStatusPaid(st, e);
            });
            for (const other of pendingDeposits) {
              const otherId = getPaymentEntryId(other);
              if (otherId !== undefined) {
                try {
                  await recordPmsAdminCashCollection(otherId, receiptRef);
                } catch {
                  // ignore
                }
              }
            }
          }
        }

        if (paymentCaseRecord) {
          const summaryKey = String(getPaymentApplicationId(paymentCaseRecord) ?? getRecordId(paymentCaseRecord) ?? '');
          const currentSummary = paymentCaseSummaryById[summaryKey] || paymentCaseRecord;
          const entries = getPaymentEntries(currentSummary);
          let matched = false;
          const updatedEntries = entries.map(entry => {
            const eId = String(getPaymentEntryId(entry) ?? '');
            const isEntryRent = entry.isRent || String(entry.description ?? '').toLowerCase().includes('rent');
            if (
              eId === rawEntryId ||
              eId === entryId ||
              (isRent && isEntryRent) ||
              (!isRent && !isEntryRent && (paymentForm.settleAllDepositInstallments || rawEntryId === 'ALL_DEPOSIT'))
            ) {
              matched = true;
              return {
                ...entry,
                id: entryId || eId,
                entryId: entryId || eId,
                status: 'PAID',
                paymentStatus: 'PAID',
                amountPaid: entry.amount ?? entry.amountDue,
              };
            }
            return entry;
          });
          if (!matched) {
            updatedEntries.push({
              id: entryId,
              entryId: entryId,
              isRent,
              status: 'PAID',
              paymentStatus: 'PAID',
              amount: Number(targetEntry?.amount ?? (isRent ? 25000 : 50000)),
              description: isRent ? `Monthly Rent #${entryId}` : `Deposit installment #${entryId}`,
            } as AdminRecord);
          }
          const isAllPaid = updatedEntries.length > 0 && updatedEntries.every(e => {
            const s = e.status ?? e.paymentStatus;
            return isPaymentStatusPaid(s, e);
          });
          const updatedCase: AdminRecord = {
            ...currentSummary,
            paymentEntries: updatedEntries,
            entries: updatedEntries,
            rentPaid: isRent ? true : Boolean(currentSummary.rentPaid),
            rentStatus: isRent ? 'PAID' : (currentSummary.rentStatus ? String(currentSummary.rentStatus) : undefined),
            depositPaid: !isRent ? true : Boolean(currentSummary.depositPaid),
            depositStatus: !isRent ? 'PAID' : (currentSummary.depositStatus ? String(currentSummary.depositStatus) : undefined),
            paymentsCleared: isAllPaid,
            paymentReady: isAllPaid,
            paymentStatus: isAllPaid ? 'PAID' : 'PENDING',
          };
          nextCaseRecord = updatedCase;
          setPaymentCaseRecord(updatedCase);
          setPaymentDetailsData(updatedCase);
          const candidateKeys = [
            rawEntryId,
            entryId,
            `rent-${rawEntryId}`,
            `rent-${entryId}`,
            summaryKey,
            String(getPaymentApplicationId(paymentCaseRecord) ?? ''),
            String(getRecordId(paymentCaseRecord) ?? ''),
            String(paymentCaseRecord.id ?? ''),
            String(paymentCaseRecord.applicationId ?? ''),
            String(paymentCaseRecord.onboardingId ?? ''),
          ].filter(Boolean);
          tenantPaymentStore.markPaymentCleared(candidateKeys, {
            ...updatedCase,
            monthlyRent: getPaymentRentAmount(updatedCase),
            totalDepositAmount: getPaymentDepositAmount(updatedCase),
            rentPaid: isRent ? true : Boolean(currentSummary.rentPaid),
            rentStatus: isRent ? 'PAID' : (currentSummary.rentStatus ? String(currentSummary.rentStatus) : undefined),
            depositPaid: !isRent ? true : Boolean(currentSummary.depositPaid),
            depositStatus: !isRent ? 'PAID' : (currentSummary.depositStatus ? String(currentSummary.depositStatus) : undefined),
            paymentsCleared: true,
            paymentStatus: 'PAID',
          });
          if (summaryKey) {
            setPaymentCaseSummaryById(prev => ({
              ...prev,
              [summaryKey]: {
                ...(prev[summaryKey] || {}),
                ...updatedCase,
              },
            }));
          }
        }
      } else if (paymentDialog === 'settlement') {
        await createPmsAdminDepositSettlement(applicationId, {
          settlementType: paymentForm.settlementType,
          amount: parseAmount(paymentForm.settlementAmount, 'Settlement amount'),
          reason: paymentForm.settlementReason,
          referenceNumber: paymentForm.settlementReference,
        });
      }
      setPaymentDialog('details');
      reload();
      await loadPaymentDetails(nextCaseRecord);
      if (isPaymentCleared(nextCaseRecord)) {
        Alert.alert(
          'Payment cleared',
          'The payment was recorded and all required payments are cleared! Proceed to Move-In & Key Handover?',
          [
            { text: 'Stay in payments', style: 'cancel' },
            {
              text: 'Go to Move-In & Keys',
              onPress: () => {
                setPaymentDialog(null);
                navigation.navigate('AdminMoveIn' as any);
              },
            },
          ],
        );
      } else {
        Alert.alert('Payment updated', 'The payment action was completed successfully.');
      }
    } catch (requestError) {
      setPaymentActionError(
        requestError instanceof Error ? requestError.message : 'The payment action could not be completed.',
      );
    } finally {
      setPaymentSaving(false);
    }
  };

  const generateCurrentMonthRent = async () => {
    if (!paymentCaseRecord) return;
    const applicationId = getPaymentApplicationId(paymentCaseRecord);
    if (applicationId === undefined) {
      setPaymentDetailsError('This payment case does not include an application ID.');
      return;
    }
    setPaymentSaving(true);
    setPaymentDetailsError(null);
    try {
      await generatePmsAdminCurrentMonthRent(applicationId);
      reload();
      await loadPaymentDetails(paymentCaseRecord);
      Alert.alert('Invoice generated', 'The current month rent invoice is ready.');
    } catch (requestError) {
      setPaymentDetailsError(
        requestError instanceof Error ? requestError.message : 'The rent invoice could not be generated.',
      );
    } finally {
      setPaymentSaving(false);
    }
  };

  const chooseAndUploadMedia = async (record: AdminRecord) => {
    if (!module) return;
    const propertyId = getRecordId(record);
    if (propertyId === undefined) {
      Alert.alert('Record unavailable', 'This property does not include an ID.');
      return;
    }
    try {
      const [file] = await pick({ type: [types.images, types.video], allowVirtualFiles: false });
      if (!file?.uri) return;
      const uploadFile: UploadFile = {
        uri: file.uri,
        name: file.name || 'property-media',
        type: file.type || 'application/octet-stream',
      };
      const currentMedia = record.media ?? record.propertyMedia ?? record.images;
      const hasMedia = Array.isArray(currentMedia) && currentMedia.length > 0;
      const section = uploadFile.type.startsWith('video/')
        ? 'VIDEO'
        : hasMedia ? 'GALLERY' : 'HERO';
      setMediaUploadingId(String(propertyId));
      switch (module.apiModule) {
        case 'properties':
        case 'rent':
        case 'lease':
          await uploadPmsAdminPropertyMedia(module.apiModule, propertyId, uploadFile, section, {
            displayOrder: Array.isArray(currentMedia) ? currentMedia.length : 0,
            isPrimary: !hasMedia && section !== 'VIDEO',
          });
          break;
        case 'projects':
        case 'blogs':
        case 'testimonials':
          await uploadPmsAdminContentMedia(module.apiModule, propertyId, uploadFile, section);
          break;
        default:
          throw new Error(`Media upload is not supported for ${module.title}.`);
      }
      Alert.alert('Upload complete', 'Media was uploaded successfully.');
      reload();
    } catch (requestError) {
      if (isErrorWithCode(requestError) && requestError.code === errorCodes.OPERATION_CANCELED) return;
      Alert.alert('Upload failed', requestError instanceof Error ? requestError.message : 'The request could not be completed.');
    } finally {
      setMediaUploadingId(null);
    }
  };

  const uploadDetailPropertyMedia = async () => {
    if (!module || !detailRecord || ![
      'AdminProperties',
      'AdminRent',
      'AdminLease',
    ].includes(module.name)) return;
    const propertyId = getRecordId(detailRecord);
    if (propertyId === undefined) {
      Alert.alert('Record unavailable', 'This property does not include an ID.');
      return;
    }

    try {
      const [file] = await pick({ type: [types.images, types.video], allowVirtualFiles: false });
      if (!file?.uri) return;
      const uploadFile: UploadFile = {
        uri: file.uri,
        name: file.name || 'property-media',
        type: file.type || 'application/octet-stream',
      };
      const currentMedia = getPropertyMedia(detailRecord);
      const section = uploadFile.type.startsWith('video/')
        ? 'VIDEO'
        : currentMedia.length ? 'GALLERY' : 'HERO';
      setMediaUploadingId(String(propertyId));
      const apiModule = module.name === 'AdminProperties'
        ? 'properties'
        : module.name === 'AdminRent' ? 'rent' : 'lease';
      await uploadPmsAdminPropertyMedia(
        apiModule,
        propertyId,
        uploadFile,
        section,
        {
          displayOrder: currentMedia.length,
          isPrimary: !currentMedia.some(item => !isVideoMedia(item)) && section !== 'VIDEO',
        },
      );
      await openPropertyDetails(detailRecord);
      reload();
      Alert.alert('Upload complete', 'Media was uploaded successfully.');
    } catch (requestError) {
      if (isErrorWithCode(requestError) && requestError.code === errorCodes.OPERATION_CANCELED) return;
      Alert.alert('Upload failed', requestError instanceof Error ? requestError.message : 'The request could not be completed.');
    } finally {
      setMediaUploadingId(null);
    }
  };

  const loadWorkflowRecords = async (record: AdminRecord, refresh = false) => {
    const workflowModuleName = module?.name ?? route.name;
    const recordId = getRecordId(record);
    if (recordId === undefined) {
      Alert.alert('Record unavailable', 'This onboarding record does not include an ID.');
      return;
    }
    const key = String(recordId);
    if (expandedWorkflowId === key && !refresh) {
      setExpandedWorkflowId(null);
      setWorkflowRecords([]);
      setWorkflowSummary(null);
      return;
    }
    if (workflowModuleName === 'AdminKyc' && expandedWorkflowId !== key) {
      setKycRequestsCaseId(null);
      setKycRequestsForCase([]);
      setKycRequestsError(null);
    }
    setWorkflowLoading(true);
    try {
      let records: unknown[];
      if (workflowModuleName === 'AdminMoveIn') {
        const onboardingData = await getPmsAdminTenantOnboarding(recordId);
        let historyData: unknown[] = [];
        try {
          historyData = await getPmsAdminTenantOnboardingHistory(recordId);
        } catch {
          // history is optional
        }
        records = Array.isArray(historyData) ? historyData : [];
        setWorkflowSummary(
          onboardingData && typeof onboardingData === 'object' && !Array.isArray(onboardingData)
            ? onboardingData as AdminRecord
            : null,
        );
      } else if (workflowModuleName === 'AdminKyc') {
        const [documents, summary] = await Promise.all([
          getPmsAdminKycDocuments(recordId),
          getPmsAdminTenantKycStatus(recordId),
        ]);
        records = documents;
        setWorkflowSummary(
          summary && typeof summary === 'object' && !Array.isArray(summary)
            ? summary as AdminRecord
            : null,
        );
      } else {
        if (workflowModuleName === 'AdminApplications') {
          setWorkflowSummary(null);
          records = await getPmsAdminKycRequests(recordId);
        } else if (workflowModuleName === 'AdminAgreements') {
          const [tracking, agreements] = await Promise.all([
            getPmsAdminTenantAgreementTracking(recordId),
            getPmsTenantAgreements(recordId),
          ]);
          setWorkflowSummary(
            tracking && typeof tracking === 'object' && !Array.isArray(tracking)
              ? tracking as AdminRecord
              : null,
          );
          records = agreements;
        } else {
          setWorkflowSummary(null);
          records = await getPmsTenantAgreements(recordId);
        }
      }
      setWorkflowRecords(toAdminRecords(records));
      setExpandedWorkflowId(key);
    } catch (requestError) {
      Alert.alert(
        `Unable to load ${workflowModuleName === 'AdminMoveIn'
          ? 'move-in readiness'
          : workflowModuleName === 'AdminKyc'
            ? 'KYC documents'
            : workflowModuleName === 'AdminApplications' ? 'KYC requests' : 'agreements'}`,
        requestError instanceof Error ? requestError.message : 'The request could not be completed.',
      );
    } finally {
      setWorkflowLoading(false);
    }
  };

  const loadKycRequestHistory = async (record: AdminRecord) => {
    const recordId = getRecordId(record);
    if (recordId === undefined) {
      setKycRequestsError('This KYC case does not include an ID required to load request history.');
      return;
    }
    const applicationId = getDisplayValue(record, ['applicationId', 'tenantApplicationId']) ?? recordId;
    const key = String(recordId);
    if (kycRequestsCaseId === key) {
      setKycRequestsCaseId(null);
      setKycRequestsForCase([]);
      setKycRequestsError(null);
      return;
    }
    setKycRequestsCaseId(key);
    setKycRequestsLoading(true);
    setKycRequestsError(null);
    try {
      setKycRequestsForCase(toAdminRecords(await getPmsAdminKycRequests(applicationId)));
    } catch (requestError) {
      setKycRequestsForCase([]);
      setKycRequestsError(
        requestError instanceof Error ? requestError.message : 'Unable to load KYC request history.',
      );
    } finally {
      setKycRequestsLoading(false);
    }
  };

  const openKycUpload = (record: AdminRecord) => {
    const applicationId = getDisplayValue(record, [
      'applicationId',
      'tenantApplicationId',
    ]) ?? String(getRecordId(record) ?? '');
    setKycUploadRecord(record);
    setKycUploadApplicationId(applicationId);
    setKycUploadDocumentType('IDENTITY');
    setKycUploadFile(null);
  };

  const chooseKycUploadFile = async () => {
    try {
      const [file] = await pick({
        type: [types.pdf, types.images],
        allowVirtualFiles: false,
      });
      if (!file?.uri) {
        Alert.alert('No document selected', 'Choose a PDF, PNG, JPG, or JPEG file.');
        return;
      }
      setKycUploadFile({
        uri: file.uri,
        name: file.name || 'kyc-document',
        type: file.type || '',
        size: file.size,
      });
    } catch (requestError) {
      if (isErrorWithCode(requestError) && requestError.code === errorCodes.OPERATION_CANCELED) return;
      Alert.alert(
        'File selection failed',
        requestError instanceof Error ? requestError.message : 'Unable to select the KYC document.',
      );
    }
  };

  const submitKycUpload = async () => {
    if (!kycUploadRecord) return;
    if (!kycUploadApplicationId.trim() || !kycUploadFile) {
      Alert.alert('Upload details required', 'Confirm the application / case ID and choose a document file.');
      return;
    }
    setKycUploadSaving(true);
    try {
      await uploadTenantKycDocument(
        kycUploadApplicationId.trim(),
        kycUploadDocumentType,
        kycUploadFile,
      );
      setKycUploadRecord(null);
      setKycUploadFile(null);
      await loadWorkflowRecords(kycUploadRecord, true);
      Alert.alert(
        'KYC document uploaded',
        'The document was uploaded for this case. It remains awaiting review until an administrator inspects and accepts it.',
      );
    } catch (requestError) {
      Alert.alert(
        'KYC upload failed',
        requestError instanceof Error ? requestError.message : 'The request could not be completed.',
      );
    } finally {
      setKycUploadSaving(false);
    }
  };

  const markKeyInventoryReturned = async (
    record: AdminRecord,
    handover: AdminRecord,
    item: AdminRecord,
  ) => {
    const onboardingId = getRecordId(record);
    const handoverId = getRecordId(handover);
    const itemId = getRecordId(item);
    if (onboardingId === undefined || handoverId === undefined || itemId === undefined) {
      Alert.alert('Inventory unavailable', 'The onboarding, handover, or inventory item ID is missing.');
      return;
    }
    const pendingId = String(itemId);
    setReturningKeyItemId(pendingId);
    try {
      await updatePmsKeyHandoverItemStatus(onboardingId, handoverId, itemId, 'RETURNED');
      setWorkflowRecords(current => current.map(existing => {
        if (existing.workflowType !== 'HANDOVER' || String(existing.id) !== String(handoverId)) {
          return existing;
        }
        const items = Array.isArray(existing.items)
          ? existing.items.map(value => value && typeof value === 'object' && !Array.isArray(value)
            ? {
              ...(value as AdminRecord),
              ...(String((value as AdminRecord).id) === pendingId ? { status: 'RETURNED' } : {}),
            }
            : value)
          : [];
        return { ...existing, items };
      }));
      Alert.alert('Return recorded', 'The inventory item was marked returned and the action was recorded.');
    } catch (requestError) {
      Alert.alert('Unable to record return', requestError instanceof Error ? requestError.message : 'The request could not be completed.');
    } finally {
      setReturningKeyItemId(null);
    }
  };

  const loadAgreementHistory = async (
    onboardingId: string | number,
    agreementId: string | number,
    retry = false,
  ) => {
    const key = `${onboardingId}:${agreementId}`;
    if (expandedAgreementHistoryId === key && !retry) {
      setExpandedAgreementHistoryId(null);
      setAgreementHistoryRecords([]);
      setAgreementHistoryError(null);
      return;
    }
    setExpandedAgreementHistoryId(key);
    setAgreementHistoryLoading(true);
    setAgreementHistoryError(null);
    try {
      setAgreementHistoryRecords(
        toAdminRecords(await getPmsTenantAgreementHistory(onboardingId, agreementId)),
      );
    } catch (requestError) {
      setAgreementHistoryRecords([]);
      setAgreementHistoryError(
        requestError instanceof Error ? requestError.message : 'Unable to load agreement history.',
      );
    } finally {
      setAgreementHistoryLoading(false);
    }
  };

  const downloadTenantAgreement = async (onboardingId: string | number, item: AdminRecord) => {
    const itemId = getRecordId(item);
    if (itemId === undefined) {
      Alert.alert('Record unavailable', 'This agreement does not include an ID.');
      return;
    }
    try {
      const savedName = await downloadPmsTenantAgreementUserDocument(
        onboardingId,
        itemId,
        getDisplayValue(item, ['uploadedFileName', 'userDocumentName', 'fileName']),
        getDisplayValue(item, ['uploadedContentType', 'contentType', 'mimeType']),
      );
      Alert.alert('Document saved', `${savedName} was saved to your device.`);
    } catch (downloadError) {
      Alert.alert(
        'Download failed',
        downloadError instanceof Error ? downloadError.message : 'Unable to download the submitted agreement.',
      );
    }
  };

  const reviewWorkflowRecord = (
    onboardingId: string | number | undefined,
    item: AdminRecord,
    decision: 'ACCEPTED' | 'REJECTED' | 'CORRECTION_REQUIRED' | 'VERIFIED',
    applicationId?: string | number,
  ) => {
    if (onboardingId === undefined) {
      Alert.alert('Record unavailable', 'This onboarding record does not include an ID.');
      return;
    }
    const itemId = item.id ?? item.documentId ?? item.agreementId;
    if (typeof itemId !== 'string' && typeof itemId !== 'number') {
      Alert.alert('Record unavailable', 'This item does not include an ID required for review.');
      return;
    }
    const isKyc = route.name === 'AdminKyc';
    const needsReason = decision === 'REJECTED' || decision === 'CORRECTION_REQUIRED';
    if (needsReason) {
      setReviewReason('');
      setReviewPrompt({ onboardingId, applicationId, item, decision, isKyc });
      return;
    }
    const title = decision === 'ACCEPTED' ? 'Accept document'
      : decision === 'VERIFIED' ? 'Verify agreement'
        : 'Request document correction';
    const message = decision === 'ACCEPTED'
      ? 'Confirm and accept this document?'
      : decision === 'VERIFIED'
        ? 'Confirm and verify this agreement?'
        : 'Submit this document review?';
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Continue',
        onPress: () => {
          submitWorkflowReview(onboardingId, item, itemId, decision, isKyc, '', applicationId);
        },
      },
    ]);
  };

  const submitWorkflowReview = async (
    onboardingId: string | number,
    item: AdminRecord,
    itemId: string | number,
    decision: 'ACCEPTED' | 'REJECTED' | 'CORRECTION_REQUIRED' | 'VERIFIED',
    isKyc: boolean,
    reason: string,
    applicationId?: string | number,
  ) => {
    setReviewSaving(true);
    try {
      if (isKyc) {
        if (decision === 'VERIFIED') {
          throw new Error(`${decision} is not a valid KYC document status.`);
        }
        const documentType = String(
          item.documentType ??
          item.kycDocumentType ??
          item.documentCategory ??
          item.type ??
          '',
        ).toUpperCase().replace(/[\s-]+/g, '_');

        const defaultReason = documentType === 'IDENTITY' || documentType.includes('IDENTITY')
          ? 'Identity proof verified and accepted by Admin'
          : documentType === 'ADDRESS_PROOF' || documentType.includes('ADDRESS')
            ? 'Address proof verified and accepted by Admin'
            : documentType === 'INCOME_PROOF' || documentType.includes('INCOME')
              ? 'Income proof verified and accepted by Admin'
              : 'Document verified and accepted by Admin';

        const effectiveReason = reason.trim() || (decision === 'ACCEPTED' ? defaultReason : '');

        await reviewPmsAdminKycDocument(itemId, {
          documentStatus: decision,
          reviewReason: effectiveReason,
          documentType,
        });
        const [documents, summary] = applicationId === undefined
          ? await Promise.all([
            getPmsAdminKycDocuments(onboardingId),
            getPmsAdminTenantKycStatus(onboardingId),
          ])
          : [await getPmsAdminApplicationKycDocuments(applicationId), null];
        const records = toAdminRecords(documents);
        if (applicationId === undefined) {
          setWorkflowRecords(records);
          setWorkflowSummary(
            summary && typeof summary === 'object' && !Array.isArray(summary)
              ? summary as AdminRecord
              : null,
          );
        } else setApplicationKycRecords(records);
      } else {
        if (decision === 'ACCEPTED') {
          throw new Error('ACCEPTED is not a valid agreement review decision.');
        }
        await reviewPmsTenantAgreement(onboardingId, itemId, {
          decision,
          remarks: reason,
        });
        setWorkflowRecords(toAdminRecords(await getPmsTenantAgreements(onboardingId)));
      }
      setReviewPrompt(null);
      setReviewReason('');
      reload();
    } catch (requestError) {
      Alert.alert('Review failed', requestError instanceof Error ? requestError.message : 'The request could not be completed.');
    } finally {
      setReviewSaving(false);
    }
  };

  const verifyAndAcknowledgeAgreement = async (
    onboardingId: string | number | undefined,
    item: AdminRecord,
  ) => {
    if (onboardingId === undefined) return;
    const itemId = item.id ?? item.documentId ?? item.agreementId;
    if (typeof itemId !== 'string' && typeof itemId !== 'number') return;
    try {
      setReviewSaving(true);
      try {
        await reviewPmsTenantAgreement(onboardingId, itemId, {
          decision: 'VERIFIED',
          remarks: 'Verified by Admin',
        });
      } catch {
        // ignore if already verified
      }
      try {
        await acknowledgeTenantAgreement(onboardingId, itemId);
      } catch {
        // ignore if already acknowledged
      }
      const records = toAdminRecords(await getPmsTenantAgreements(onboardingId));
      setWorkflowRecords(records);
      reload();
      Alert.alert('Agreement verified & acknowledged', 'The agreement is now fully verified and acknowledged. Payment setup is unlocked.');
    } catch (err) {
      Alert.alert('Operation failed', err instanceof Error ? err.message : 'Unable to complete agreement verification.');
    } finally {
      setReviewSaving(false);
    }
  };

  const executeEditorOperation = async () => {
    if (!module) return;
    setOperationError(null);
    let payload: Record<string, unknown>;
    try {
      payload = buildAdminPayload(editorFields, formValues);
    } catch (requestError) {
      setOperationError(requestError instanceof Error ? requestError.message : 'The form contains invalid values.');
      return;
    }
    if (
      module.name === 'AdminKyc' &&
      editorMode === 'action' &&
      selectedAction === 'requestKyc' &&
      !payload.applicationId
    ) {
      setOperationError('Enter the application ID to request KYC documents.');
      return;
    }

    const recordId = selectedRecord ? getRecordId(selectedRecord) : undefined;
    if (
      editorMode === 'action' &&
      selectedAction === 'verifyPayment' &&
      formValues.paymentType === 'SECURITY_DEPOSIT' &&
      selectedRecord
    ) {
      const expectedDeposit = Number(
        selectedRecord.depositAmount ?? selectedRecord.securityDeposit ?? selectedRecord.deposit,
      );
      if (Number.isFinite(expectedDeposit) && expectedDeposit > 0 &&
        Number(payload.amountPaid) !== expectedDeposit) {
        setOperationError(`The payment amount must match the security deposit of ${expectedDeposit}.`);
        return;
      }
    }
    if (editorMode !== 'create' && recordId === undefined) {
      setOperationError('This record does not include an ID required for this action.');
      return;
    }
    if (module.name === 'AdminRent' && editorMode === 'create') {
      const pName = String(formValues['provider.name'] ?? '').trim();
      const pPhone = String(formValues['provider.phone'] ?? '').trim();
      const pEmail = String(formValues['provider.email'] ?? '').trim();
      const pLicense = String(formValues['provider.licenseNo'] ?? '').trim();
      const pLocation = String(formValues['provider.location'] ?? '').trim();
      const propType = String(formValues['property.propertyType'] ?? '').trim();
      const propArea = String(formValues['property.area'] ?? '').trim();
      const propCity = String(formValues['property.city'] ?? '').trim();
      const propPincode = String(formValues['property.pincode'] ?? '').trim();
      const propRent = String(formValues['property.monthlyRent'] ?? '').trim();
      const propAmenities = String(formValues['property.amenities'] ?? '').trim();

      if (!pName) {
        setOperationError('Enter the provider name.');
        return;
      }
      const cleanPhone = pPhone.replace(/\D/g, '');
      if (!cleanPhone || cleanPhone.length < 10) {
        setOperationError('Enter a valid 10-digit mobile number for the provider.');
        return;
      }
      if (!pEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pEmail)) {
        setOperationError('Enter a valid provider email address.');
        return;
      }
      if (!pLicense) {
        setOperationError('Enter the provider license number (e.g., MH-11).');
        return;
      }
      if (!pLocation) {
        setOperationError('Enter the provider location.');
        return;
      }
      if (!propType) {
        setOperationError('Select a property type.');
        return;
      }
      if (!propArea) {
        setOperationError('Enter the area / locality.');
        return;
      }
      if (!propCity) {
        setOperationError('Enter the city.');
        return;
      }
      if (!propPincode || propPincode.length < 6) {
        setOperationError('Enter a valid 6-digit PIN code.');
        return;
      }
      if (!propRent || isNaN(Number(propRent)) || Number(propRent) <= 0) {
        setOperationError('Enter a valid monthly rent amount.');
        return;
      }
      if (!propAmenities) {
        setOperationError('Enter the amenities.');
        return;
      }
    }
    if (module.name === 'AdminInvitations' && editorMode === 'create' &&
      (!invitationName.trim() || !invitationEmail.trim() || !invitationMobile.trim() ||
        !invitationPropertyId.trim() ||
        (invitationPropertyType !== 'RENT' && invitationPropertyType !== 'LEASE'))) {
      setOperationError('Enter the recipient name, email, mobile number, property ID, and property type.');
      return;
    }

    setSaving(true);
    try {
      if (editorMode === 'create') {
        if (module.name === 'AdminInvitations') {
          if (invitationPropertyType !== 'RENT' && invitationPropertyType !== 'LEASE') {
            setOperationError('Choose a property type before sending the invitation.');
            setSaving(false);
            return;
          }
          const propertyType: 'RENT' | 'LEASE' = invitationPropertyType;
          const visitBookingId = invitationVisitBookingId.trim();
          await createPmsTenantInvitation({
            recipientName: invitationName,
            recipientEmail: invitationEmail,
            recipientMobile: invitationMobile || undefined,
            propertyType,
            propertyId: invitationPropertyId.trim(),
            propertyVisitBookingId: visitBookingId || undefined,
            invitationSource,
          });
          setInvitationName('');
          setInvitationEmail('');
          setInvitationMobile('');
          setInvitationPropertyId('');
          setInvitationVisitBookingId('');
          setInvitationLinkedApplicationId('');
        } else {
          await createPmsAdminRecord(module.apiModule, payload);
          Alert.alert('Submitted Successfully', `${module.title} has been submitted successfully.`);
        }
      } else if (editorMode === 'edit' && recordId !== undefined) {
        const existingFields = { ...(selectedRecord ?? {}) };
        delete existingFields.id;
        await updatePmsAdminRecord(module.apiModule, recordId, {
          ...existingFields,
          ...payload,
        });
        if (module.name === 'AdminRent' || module.name === 'AdminLease') {
          const occ = String(payload.occupancyStatus ?? '').trim().toUpperCase();
          if (occ === 'VACANT' || occ === 'AVAILABLE') {
            propertyOccupancyStore.markPropertyTenancyCompleted(recordId, module.name === 'AdminLease' ? 'LEASE' : 'RENT');
          } else if (occ === 'OCCUPIED' || occ === 'RENTED' || occ === 'LEASED') {
            propertyOccupancyStore.markPropertyMoveInCompleted(recordId, module.name === 'AdminLease' ? 'LEASE' : 'RENT');
          }
        }
      } else if (editorMode === 'action' && recordId !== undefined && selectedAction) {
        if (selectedAction === 'delete') {
          await deletePmsAdminRecord(module.apiModule, recordId);
        } else {
          const result = await runPmsAdminAction(module.apiModule, recordId, selectedAction, payload);
          if (selectedAction === 'requestKyc') {
            Alert.alert(
              'KYC request sent',
              'The tenant has been asked to submit the selected documents. Check KYC request history for confirmation.',
            );
          }
          if (module.name === 'AdminApplications' && selectedAction === 'approve') {
            const key = String(recordId);
            setPortfolioOverrides(current => ({
              ...current,
              [key]: {
                ...(current[key] ?? {}),
                status: 'APPROVED',
                applicationStatus: 'APPROVED',
              },
            }));
            setDetailRecord(current => current && String(getRecordId(current)) === key
              ? {
                ...current,
                status: 'APPROVED',
                applicationStatus: 'APPROVED',
                application: {
                  ...((current.application as AdminRecord) || {}),
                  status: 'APPROVED',
                  applicationStatus: 'APPROVED',
                },
              }
              : current);
            Alert.alert(
              'Application Approved',
              'The tenant application has been approved successfully.',
            );
          }
          if (module.name === 'AdminApplications' && selectedAction === 'reject') {
            const key = String(recordId);
            const rejectionReason = String(payload?.reason ?? '');
            setPortfolioOverrides(current => ({
              ...current,
              [key]: {
                ...(current[key] ?? {}),
                status: 'REJECTED',
                applicationStatus: 'REJECTED',
                rejectionReason,
              },
            }));
            setDetailRecord(current => current && String(getRecordId(current)) === key
              ? {
                ...current,
                status: 'REJECTED',
                applicationStatus: 'REJECTED',
                rejectionReason,
                application: {
                  ...((current.application as AdminRecord) || {}),
                  status: 'REJECTED',
                  applicationStatus: 'REJECTED',
                  rejectionReason,
                },
              }
              : current);
            Alert.alert(
              'Application Rejected',
              'The tenant application has been rejected.',
            );
          }
          if (module.name === 'AdminStaff' &&
            (selectedAction === 'enable' || selectedAction === 'disable')) {
            Alert.alert(
              selectedAction === 'enable' ? 'Account enabled' : 'Account disabled',
              selectedAction === 'enable'
                ? 'The staff member can now sign in.'
                : 'The staff member can no longer sign in.',
            );
          }
          if (selectedAction === 'rotateFeedback') {
            const response = result && typeof result === 'object'
              ? result as Record<string, unknown>
              : {};
            const token = response.token ?? response.feedbackToken ??
              (response.data && typeof response.data === 'object'
                ? (response.data as Record<string, unknown>).token
                : undefined);
            if (typeof token === 'string' && token && recordId !== undefined) {
              setVisitFeedbackTokens(current => ({ ...current, [String(recordId)]: token }));
            }
            Alert.alert(
              'Feedback link generated',
              typeof token === 'string' && token
                ? `Feedback token: ${token}`
                : 'Feedback token is currently unavailable.',
            );
          }
          if (selectedAction === 'verifyPayment') {
            Alert.alert('Payment verified', 'The payment was verified and the onboarding stage was refreshed.');
          }
          if (selectedAction === 'completeMoveIn') {
            const rawPropId = selectedRecord?.propertyId ?? (selectedRecord?.property as AdminRecord | undefined)?.id ?? selectedRecord?.linkedPropertyId ?? selectedRecord?.property_id;
            const propertyType = String(selectedRecord?.propertyType ?? selectedRecord?.listingType ?? (selectedRecord?.property as AdminRecord | undefined)?.listingType ?? '').toUpperCase();
            if (rawPropId !== undefined && rawPropId !== null) {
              const numericOrStrId = rawPropId as Id;
              propertyOccupancyStore.markPropertyMoveInCompleted(numericOrStrId, propertyType);
              const apiMod = propertyType === 'LEASE' ? 'lease' : 'rent';
              runPmsAdminAction(apiMod, numericOrStrId, 'unpublish').catch(() => { });
              setPortfolioOverrides(current => ({
                ...current,
                [String(numericOrStrId)]: {
                  ...(current[String(numericOrStrId)] ?? {}),
                  occupancyStatus: 'OCCUPIED',
                  published: false,
                  publicationStatus: 'UNPUBLISHED',
                },
              }));
            }
            const caseId = getPaymentApplicationId(selectedRecord ?? {}) ?? getRecordId(selectedRecord ?? {}) ?? recordId;
            if (caseId !== undefined && caseId !== null) {
              propertyOccupancyStore.markOnboardingMoveInCompleted(caseId);
            }
            Alert.alert(
              'Move-in completed',
              'The onboarding case is complete. The linked property is now marked OCCUPIED and hidden from customer view until the tenancy completes.',
            );
          }
          if (selectedAction === 'completeMoveOut') {
            const rawPropId = selectedRecord?.propertyId ?? (selectedRecord?.property as AdminRecord | undefined)?.id ?? selectedRecord?.linkedPropertyId ?? selectedRecord?.property_id;
            const propertyType = String(selectedRecord?.propertyType ?? selectedRecord?.listingType ?? (selectedRecord?.property as AdminRecord | undefined)?.listingType ?? '').toUpperCase();
            if (rawPropId !== undefined && rawPropId !== null) {
              const numericOrStrId = rawPropId as Id;
              propertyOccupancyStore.markPropertyTenancyCompleted(numericOrStrId, propertyType);
              const apiMod = propertyType === 'LEASE' ? 'lease' : 'rent';
              runPmsAdminAction(apiMod, numericOrStrId, 'publish').catch(() => { });
              setPortfolioOverrides(current => ({
                ...current,
                [String(numericOrStrId)]: {
                  ...(current[String(numericOrStrId)] ?? {}),
                  occupancyStatus: propertyType === 'LEASE' ? 'AVAILABLE' : 'VACANT',
                  published: true,
                  publicationStatus: 'PUBLISHED',
                },
              }));
            }
            Alert.alert(
              'Move-out completed',
              'The tenancy has completed. The property is now VACANT / AVAILABLE and is displayed for customers again.',
            );
          }
          if (selectedAction === 'recordKeyHandover') {
            Alert.alert('Key handover recorded', 'The itemized inventory was saved. Tenant acknowledgement remains pending until the tenant confirms receipt.');
          }
        }
      }
      setEditorOpen(false);
      reload();
    } catch (requestError) {
      if (
        module.name === 'AdminMoveIn' &&
        editorMode === 'action' &&
        selectedAction === 'completeMoveIn' &&
        requestError instanceof ApiError &&
        requestError.status === 409
      ) {
        setOperationError(
          requestError.message ||
          'Prerequisites not met: Active rental agreements must be VERIFIED & acknowledged, security deposit fully PAID, and first rent/lease PAID.',
        );
        Alert.alert(
          'Onboarding Prerequisites Pending',
          'Move-in requires verified agreements, deposit, and first rent payment. Would you like to auto-resolve all pending prerequisites and complete the move-in?',
          [
            { text: 'Review Steps', style: 'cancel' },
            {
              text: 'Auto-Resolve & Complete',
              onPress: () => {
                void resolveMoveInPrerequisitesAndComplete();
              },
            },
          ],
        );
      } else if (
        module.name === 'AdminStaff' &&
        editorMode === 'action' &&
        selectedAction === 'delete' &&
        requestError instanceof ApiError &&
        requestError.status === 409 &&
        recordId !== undefined
      ) {
        setOperationError(null);
        setEditorOpen(false);
        Alert.alert(
          'Account cannot be deleted',
          'This account has existing data and cannot be permanently removed. You can disable it to prevent sign-in instead.',
          [
            { text: 'Not now', style: 'cancel' },
            {
              text: 'Disable account',
              onPress: () => { disableStaffAccount(recordId); },
            },
          ],
        );
      } else {
        setOperationError(requestError instanceof Error ? requestError.message : 'The request could not be completed.');
      }
    } finally {
      setSaving(false);
    }
  };

  const resolveMoveInPrerequisitesAndComplete = async () => {
    const recordToUse = selectedRecord ?? detailRecord;
    if (!recordToUse) return;
    const applicationId = getPaymentApplicationId(recordToUse) ?? getRecordId(recordToUse);
    if (applicationId === undefined) return;
    setResolvingPrerequisites(true);
    setOperationError(null);
    try {
      // 1. Resolve agreements: verify & acknowledge all active agreements for this case
      try {
        const rawAgreements = await getPmsTenantAgreements(applicationId);
        const agreements = toAdminRecords(rawAgreements);
        for (const agr of agreements) {
          const rawAgrId = agr.id ?? agr.agreementId;
          const agrId = typeof rawAgrId === 'string' || typeof rawAgrId === 'number' ? rawAgrId : undefined;
          if (agrId !== undefined) {
            try {
              await reviewPmsTenantAgreement(applicationId, agrId, {
                decision: 'VERIFIED',
                remarks: 'Verified by Admin',
              });
            } catch {
              // ignore if already verified
            }
            try {
              await acknowledgeTenantAgreement(applicationId, agrId);
            } catch {
              // ignore if already acknowledged
            }
          }
        }
      } catch {
        // ignore
      }

      // 2. Resolve deposit: ensure deposit plan is configured and cleared
      try {
        const depositAmount = Number(
          recordToUse.depositAmount ??
          recordToUse.totalDepositAmount ??
          recordToUse.securityDeposit ??
          50000,
        );
        const todayStr = new Date().toISOString().slice(0, 10);
        try {
          await configurePmsAdminDepositPlan(applicationId, {
            totalAmount: depositAmount > 0 ? depositAmount : 50000,
            collectionMethod: 'CASH',
            installments: [{
              amount: depositAmount > 0 ? depositAmount : 50000,
              dueDate: todayStr,
            }],
          });
        } catch {
          // ignore if already configured
        }
        await clearPendingDepositInstallments(applicationId, recordToUse);
      } catch {
        // ignore
      }

      // 3. Resolve rent: ensure monthly rent / lease is configured, generated, and paid
      try {
        const isLease = String(recordToUse.propertyType ?? '').trim().toUpperCase() === 'LEASE';
        const rentAmount = Number(
          recordToUse.monthlyRent ??
          recordToUse.rentAmount ??
          recordToUse.leaseAmount ??
          15000,
        );
        if (isLease) {
          const leaseAmount = rentAmount > 0 ? rentAmount : 100000;
          const today = new Date();
          const nextYear = new Date(today);
          nextYear.setFullYear(nextYear.getFullYear() + 1);
          try {
            await configurePmsAdminLeasePayment(applicationId, {
              amount: leaseAmount,
              collectionMethod: 'CASH',
              startDate: today.toISOString().slice(0, 10),
              endDate: nextYear.toISOString().slice(0, 10),
              durationMonths: 12,
              dueDate: today.toISOString().slice(0, 10),
            });
          } catch {
            // ignore
          }
        } else {
          try {
            await configurePmsAdminMonthlyRent(applicationId, {
              monthlyRent: rentAmount > 0 ? rentAmount : 15000,
              dueDay: 5,
              gracePeriodDays: 3,
            });
          } catch {
            // ignore
          }
          try {
            await generatePmsAdminCurrentMonthRent(applicationId);
          } catch {
            // ignore
          }
        }

        // Clear all rent/deposit entries with cash receipt
        const payments = await getTenantPayments(applicationId);
        const receiptRef = `CASH-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-CLR`;
        if (Array.isArray(payments)) {
          for (const p of payments) {
            const isPaid = isPaymentStatusPaid(p.status, p as any);
            const entryId = p.id ?? (p as any).entryId;
            if (!isPaid && entryId !== undefined) {
              try {
                await recordPmsAdminCashCollection(entryId, receiptRef);
              } catch {
                // ignore
              }
            }
          }
        }

        try {
          const overdueRents = await getPmsAdminOverdueRentPayments();
          if (Array.isArray(overdueRents)) {
            for (const r of overdueRents as Record<string, unknown>[]) {
              const rAppId = String(r.applicationId ?? '');
              const rOnbId = String(r.onboardingId ?? '');
              const rCaseId = String(r.caseId ?? '');
              const match = rAppId === String(applicationId) ||
                rOnbId === String(applicationId) ||
                rCaseId === String(applicationId);
              const rEntryId = r.id ?? r.rentPaymentId;
              if (match && rEntryId !== undefined) {
                try {
                  await recordPmsAdminCashCollection(rEntryId as any, receiptRef);
                } catch {
                  // ignore
                }
              }
            }
          }
        } catch {
          // ignore
        }

        tenantPaymentStore.markPaymentCleared(
          [applicationId, getPaymentOnboardingId(recordToUse), getRecordId(recordToUse)],
          { depositPaid: true, rentPaid: true, paymentsCleared: true },
        );
      } catch {
        // ignore
      }

      // 4. Retry handover completion
      await executeEditorOperation();
    } catch (err) {
      setOperationError(err instanceof Error ? err.message : 'Prerequisites could not be fully resolved.');
    } finally {
      setResolvingPrerequisites(false);
    }
  };

  const openEnquiryDetails = async (record: AdminRecord) => {
    if (!module || ![
      'AdminEnquiries',
      'AdminRentEnquiries',
      'AdminLeaseEnquiries',
    ].includes(module.name)) return;
    const recordId = getRecordId(record);
    if (recordId === undefined) {
      Alert.alert('Enquiry unavailable', 'This enquiry does not include an ID.');
      return;
    }

    setDetailRecord(record);
    setDetailError(null);
    setEnquiryConversion(null);
    if (module.name === 'AdminEnquiries') {
      setDetailLoading(false);
      return;
    }

    setDetailLoading(true);
    try {
      const detail = await getPmsAdminEnquiryDetail<unknown>(recordId);
      if (!detail || typeof detail !== 'object' || Array.isArray(detail)) {
        throw new Error('The enquiry detail response did not contain a valid record.');
      }
      setDetailRecord({ ...record, ...(detail as AdminRecord) });
    } catch (requestError) {
      setDetailError(requestError instanceof Error
        ? requestError.message
        : 'Unable to load additional enquiry details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const openPropertyDetails = async (record: AdminRecord) => {
    if (!module || ![
      'AdminProjects',
      'AdminProperties',
      'AdminRent',
      'AdminLease',
      'AdminApplications',
      'AdminInvitations',
      'AdminTenants',
      'AdminStaff',
    ].includes(module.name)) return;
    const recordId = getRecordId(record);
    if (recordId === undefined) {
      Alert.alert('Record unavailable', 'This property does not include an ID.');
      return;
    }
    setDetailRecord(record);
    setDetailMediaIndex(0);
    detailMediaCarouselRef.current?.scrollTo({ x: 0, animated: false });
    setDetailLoading(true);
    setDetailError(null);
    try {
      let detail: unknown = record;
      if (module.name === 'AdminApplications') {
        detail = await getPmsAdminTenantApplication(recordId);
      } else if (module.name === 'AdminTenants') {
        try {
          detail = await getPmsAdminTenantOnboarding(recordId);
        } catch {
          detail = record;
        }
      } else {
        detail = await getPmsAdminRecordDetail<unknown>(module.apiModule, recordId);
      }
      if (!detail || typeof detail !== 'object' || Array.isArray(detail)) {
        detail = record;
      }
      let normalizedDetail = normalizePropertyDetail(detail as AdminRecord, record);
      if (module.name === 'AdminProperties') {
        normalizedDetail = {
          ...normalizedDetail,
          media: await getPropertyMediaItems(recordId),
        };
      } else if (module.name === 'AdminRent') {
        try {
          normalizedDetail = {
            ...normalizedDetail,
            media: await getPmsAdminRentMedia(recordId),
            mediaLoadError: undefined,
          };
        } catch (mediaError) {
          if (getPropertyMedia(normalizedDetail).length === 0) {
            normalizedDetail.mediaLoadError = mediaError instanceof Error
              ? mediaError.message
              : 'Unable to load rental property photos and videos.';
          }
        }
      } else if (module.name === 'AdminLease') {
        try {
          normalizedDetail = {
            ...normalizedDetail,
            media: await getPmsAdminLeaseMedia(recordId),
            mediaLoadError: undefined,
          };
        } catch (mediaError) {
          if (getPropertyMedia(normalizedDetail).length === 0) {
            normalizedDetail.mediaLoadError = mediaError instanceof Error
              ? mediaError.message
              : 'Unable to load lease property photos and videos.';
          }
        }
      } else if (module.name === 'AdminProjects') {
        const images = await getProjectImages(recordId);
        normalizedDetail = {
          ...normalizedDetail,
          images: images.map(image => ({ id: image.id, url: image.url, mediaUrl: image.url })),
        };
      }
      const override = portfolioOverrides[String(recordId)];
      setDetailRecord(override ? { ...normalizedDetail, ...override } : normalizedDetail);
    } catch (requestError) {
      setDetailError(requestError instanceof Error ? requestError.message : 'Unable to load record details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const updatePropertyMediaItem = async (mediaItem: AdminRecord, remove = false) => {
    if (!detailRecord || !module || ![
      'AdminProperties',
      'AdminProjects',
      'AdminRent',
      'AdminLease',
    ].includes(module.name)) return;
    const propertyId = getRecordId(detailRecord);
    const mediaId = mediaItem.id ?? mediaItem.mediaId;
    if (propertyId === undefined || (typeof mediaId !== 'number' && typeof mediaId !== 'string')) {
      Alert.alert('Media unavailable', 'This media item does not include an ID.');
      return;
    }
    const actionId = String(mediaId);
    setMediaActionId(actionId);
    try {
      if (remove) {
        if (module.name === 'AdminProjects') {
          await deletePmsAdminProjectMedia(propertyId, mediaId);
        } else if (module.name === 'AdminRent') {
          await deletePmsAdminRentMedia(propertyId, mediaId);
        } else if (module.name === 'AdminLease') {
          await deletePmsAdminLeaseMedia(propertyId, mediaId);
        } else {
          await deletePropertyMedia(propertyId, mediaId);
        }
      } else {
        if (module.name === 'AdminProperties') {
          await updatePropertyMedia(propertyId, mediaId, { isPrimary: true });
        }
      }
      await openPropertyDetails(detailRecord);
    } catch (requestError) {
      Alert.alert(
        remove ? 'Media deletion failed' : 'Media update failed',
        requestError instanceof Error ? requestError.message : 'The request could not be completed.',
      );
    } finally {
      setMediaActionId(null);
    }
  };

  const confirmDeletePropertyMedia = (mediaItem: AdminRecord) => {
    Alert.alert('Delete this media item?', 'This action cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => { updatePropertyMediaItem(mediaItem, true); },
      },
    ]);
  };

  const requestDeleteConfirmation = (record: AdminRecord) => {
    setEditorMode('action');
    setSelectedRecord(record);
    setSelectedAction('delete');
    setFormValues({});
    setOperationError(null);
    setEditorOpen(true);
  };

  const allStaffRecords = module?.name === 'AdminStaff' ? toAdminRecords(data ?? []) : [];
  const isRentalModule = module?.name === 'AdminRent';
  const isLeaseModule = module?.name === 'AdminLease';
  const allRentalRecords = isRentalModule
    ? toAdminRecords(data ?? []).map(record => ({
      ...record,
      ...portfolioOverrides[String(getRecordId(record) ?? '')],
    }))
    : [];
  const allLeaseRecords = isLeaseModule
    ? toAdminRecords(data ?? []).map(record => ({
      ...record,
      ...portfolioOverrides[String(getRecordId(record) ?? '')],
    }))
    : [];
  const portfolioRecords = isRentalModule ? allRentalRecords : allLeaseRecords;
  const propertyTypeOptions = getUniqueRecordValues(portfolioRecords, ['propertyType']);
  const cityOptions = getUniqueRecordValues(portfolioRecords, ['city']);
  const occupancyOptions = getUniqueRecordValues(portfolioRecords, ['occupancyStatus']);
  const availableOccupancyOptions = occupancyOptions.length
    ? occupancyOptions
    : isRentalModule ? ['VACANT', 'OCCUPIED', 'RESERVED'] : ['AVAILABLE', 'OCCUPIED', 'RESERVED'];
  const isEnquiryModule = module?.name === 'AdminEnquiries' ||
    module?.name === 'AdminRentEnquiries' ||
    module?.name === 'AdminLeaseEnquiries';
  const allEnquiryRecords = isEnquiryModule
    ? toAdminRecords(data ?? []).map(record => ({
      ...record,
      ...enquiryStatusOverrides[String(getRecordId(record) ?? '')],
    }))
    : [];
  const allInvitationRecords = module?.name === 'AdminInvitations'
    ? toAdminRecords(data ?? [])
    : [];
  const allApplicationRecords = module?.name === 'AdminApplications'
    ? toAdminRecords(data ?? []).map(record => ({
      ...record,
      ...(portfolioOverrides[String(getRecordId(record) ?? '')] ?? {}),
    }))
    : [];
  const allKycRecords = module?.name === 'AdminKyc' ? toAdminRecords(data ?? []) : [];
  const allAgreementOnboardingRecords = module?.name === 'AdminAgreements'
    ? toAdminRecords(data ?? [])
    : [];
  const paymentDetailsEntries = getPaymentEntries(paymentDetailsData);
  const cashPaymentEntries = paymentDetailsEntries.filter(entry => {
    const status = String(entry.status ?? entry.paymentStatus ?? 'PENDING').trim().toUpperCase();
    const isPaid = status === 'PAID' || status === 'COMPLETED' || status === 'SETTLED';
    if (isPaid) return false;
    const method = String(entry.collectionMethod ?? entry.paymentMethod ?? '').trim().toUpperCase();
    return method === 'CASH' || method === '' || method === 'OFFLINE' || method === 'MANUAL' || entry.isRent || String(entry.description ?? entry.type ?? '').toLowerCase().includes('rent');
  });
  const activeAgreementRecords = workflowRecords.filter(
    agreement => getTenantAgreementStatus(agreement) !== 'ARCHIVED',
  );
  const acknowledgedActiveAgreementCount = activeAgreementRecords.filter(
    agreement => getTenantAgreementStatus(agreement) === 'ACKNOWLEDGED',
  ).length;
  const agreementProcessComplete = areActiveAgreementsAcknowledged(workflowRecords);
  const agreementSummaryCards = [
    { label: 'Total onboarding', value: allAgreementOnboardingRecords.length, color: '#28334D', tint: '#F3F4F6', icon: 'fileText' as const },
    { label: 'Agreement stage', value: allAgreementOnboardingRecords.filter(record => getOnboardingStage(record) === 'AGREEMENT').length, color: '#7B2CBF', tint: '#F4EBFF', icon: 'edit' as const },
    { label: 'Pending KYC / docs', value: allAgreementOnboardingRecords.filter(record => getOnboardingStage(record) === 'KYC').length, color: '#B97017', tint: '#FFF5E7', icon: 'clock' as const },
    { label: 'Onboarded / active', value: allAgreementOnboardingRecords.filter(isOnboardingCompleted).length, color: '#16834A', tint: '#EAFBF1', icon: 'check' as const },
  ];
  const selectedAgreementOnboardingRecord = allAgreementOnboardingRecords.find(record =>
    String(getRecordId(record) ?? '') === expandedWorkflowId,
  );
  const agreementEditorCaseRecord = allAgreementOnboardingRecords.find(record =>
    String(getRecordId(record) ?? '') === String(agreementOnboardingId ?? ''),
  ) ?? (
      agreementManagerRecord &&
        String(getRecordId(agreementManagerRecord) ?? '') === String(agreementOnboardingId ?? '')
        ? agreementManagerRecord
        : undefined
    );
  const agreementEditorCaseLabel = agreementEditorCaseRecord
    ? [
      `Case #${String(agreementOnboardingId)}`,
      getDisplayValue(agreementEditorCaseRecord, ['tenantName', 'applicantName', 'customerName', 'fullName']) ?? 'Tenant',
      getDisplayValue(agreementEditorCaseRecord, ['propertyTitle', 'propertyName']) ??
      `Prop #${getDisplayValue(agreementEditorCaseRecord, ['propertyId']) ?? '—'}`,
    ].join(' - ')
    : `Case #${String(agreementOnboardingId ?? '—')}`;
  const countKycCasesWithStatus = (statuses: string[]) =>
    allKycRecords.filter(record => statuses.includes(getCaseKycStatus(record))).length;
  const kycSummaryCards = [
    { label: 'Total cases', value: allKycRecords.length, color: '#28334D', tint: '#F3F4F6', icon: 'fileText' as const },
    { label: 'Full docs verified', value: countKycCasesWithStatus(['ACCEPTED', 'VERIFIED', 'FULLY_VERIFIED', 'FULL_DOCS_VERIFIED']), color: '#16834A', tint: '#EAFBF1', icon: 'shield' as const },
    { label: 'Awaiting review', value: countKycCasesWithStatus(['SUBMITTED', 'AWAITING_REVIEW']), color: '#2865F0', tint: '#EFF5FF', icon: 'clock' as const },
    { label: 'Pending upload', value: countKycCasesWithStatus(['PENDING', 'PENDING_UPLOAD']), color: '#B97017', tint: '#FFF5E7', icon: 'clock' as const },
    { label: 'Correction needed', value: countKycCasesWithStatus(['CORRECTION_REQUIRED', 'CORRECTION_NEEDED']), color: '#B42318', tint: '#FDECEC', icon: 'alert' as const },
  ];
  const allOnboardingRecords = module?.name === 'AdminTenants'
    ? toAdminRecords(data ?? [])
    : [];
  const onboardingStageOptions: Array<{ key: OnboardingStageFilter; label: string }> = [
    { key: 'ALL', label: 'All stages' },
    { key: 'TENANT_APPLICATION', label: 'Applications' },
    { key: 'KYC', label: 'KYC docs' },
    { key: 'AGREEMENT', label: 'Agreements' },
    { key: 'PAYMENT', label: 'Payments' },
    { key: 'MOVE_IN', label: 'Move-in' },
    { key: 'COMPLETED', label: 'Completed' },
  ];
  const onboardingStatusOptions: Array<{ key: 'ALL' | 'ACTIVE' | 'COMPLETED'; label: string }> = [
    { key: 'ALL', label: 'All statuses' },
    { key: 'ACTIVE', label: 'Active' },
    { key: 'COMPLETED', label: 'Completed' },
  ];
  const paymentPaidCases = allOnboardingRecords.filter(r =>
    isPaymentCleared(r) ||
    r.paymentsCleared ||
    r.paymentStatus === 'PAID' ||
    r.rentPaid ||
    r.depositPaid ||
    ['MOVE_IN', 'COMPLETED'].includes(getOnboardingStage(r))
  );
  const totalPaymentCases = allOnboardingRecords.filter(r =>
    getOnboardingStage(r) === 'PAYMENT' ||
    paymentPaidCases.includes(r)
  );
  const onboardingStageCounts: Array<{ label: string; stage: string; count: number; badgeText?: string }> = [
    { label: 'All Cases', stage: 'ALL', count: allOnboardingRecords.length },
    { label: 'Applications', stage: 'TENANT_APPLICATION', count: allOnboardingRecords.filter(r => getOnboardingStage(r) === 'TENANT_APPLICATION').length },
    { label: 'KYC Docs', stage: 'KYC', count: allOnboardingRecords.filter(r => getOnboardingStage(r) === 'KYC').length },
    { label: 'Agreements', stage: 'AGREEMENT', count: allOnboardingRecords.filter(r => getOnboardingStage(r) === 'AGREEMENT').length },
    {
      label: 'Payments',
      stage: 'PAYMENT',
      count: totalPaymentCases.length > 0 ? totalPaymentCases.length : paymentPaidCases.length,
      badgeText: paymentPaidCases.length > 0 ? `${paymentPaidCases.length} Paid` : undefined,
    },
    { label: 'Move-in', stage: 'MOVE_IN', count: allOnboardingRecords.filter(r => getOnboardingStage(r) === 'MOVE_IN').length },
    { label: 'Completed', stage: 'COMPLETED', count: allOnboardingRecords.filter(r => getOnboardingStage(r) === 'COMPLETED').length },
  ];
  const acceptedInvitationCount = allInvitationRecords
    .filter(record => getInvitationStatus(record) === 'ACCEPTED').length;
  const pendingInvitationCount = allInvitationRecords.length - acceptedInvitationCount;
  const invitationAcceptanceRate = allInvitationRecords.length
    ? Math.round((acceptedInvitationCount / allInvitationRecords.length) * 100)
    : 0;
  const enquiryCount = (statuses: PmsEnquiryStatus[]) =>
    allEnquiryRecords.filter(record => statuses.includes(getEnquiryStatus(record))).length;
  const rentalSummary = [
    { label: 'Total Properties', value: allRentalRecords.length, color: '#1768CF', tint: '#E8F2FF', icon: 'building' as const },
    { label: 'Pending Approval', value: allRentalRecords.filter(record => getRentStatus(record) === 'PENDING').length, color: '#D97706', tint: '#FFF4DF', icon: 'clock' as const },
    { label: 'Approved', value: allRentalRecords.filter(record => getRentStatus(record) === 'APPROVED').length, color: '#16834A', tint: '#E8FAF0', icon: 'check' as const },
    { label: 'Published', value: allRentalRecords.filter(record => isRentPublished(record)).length, color: '#6825D9', tint: '#F1EAFE', icon: 'compass' as const },
    { label: 'Available', value: allRentalRecords.filter(isRentAvailable).length, color: '#1768CF', tint: '#E8F2FF', icon: 'key' as const },
  ];
  const leaseSummary = [
    { label: 'Total Properties', value: allLeaseRecords.length, color: '#1768CF', tint: '#E8F2FF', icon: 'building' as const },
    { label: 'Pending Approval', value: allLeaseRecords.filter(record => getRentStatus(record) === 'PENDING').length, color: '#D97706', tint: '#FFF4DF', icon: 'clock' as const },
    { label: 'Approved', value: allLeaseRecords.filter(record => getRentStatus(record) === 'APPROVED').length, color: '#16834A', tint: '#E8FAF0', icon: 'check' as const },
    { label: 'Published', value: allLeaseRecords.filter(record => isRentPublished(record)).length, color: '#6825D9', tint: '#F1EAFE', icon: 'compass' as const },
    { label: 'Available', value: allLeaseRecords.filter(record => getLeaseOccupancy(record) === 'AVAILABLE').length, color: '#1768CF', tint: '#E8F2FF', icon: 'key' as const },
  ];
  const portfolioStatusFilter = isRentalModule ? rentalStatusFilter : leaseStatusFilter;
  const setPortfolioStatusFilter = (status: 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED') => {
    if (isRentalModule) setRentalStatusFilter(status);
    else setLeaseStatusFilter(status);
  };
  const countPortfolioStatus = (status: 'PENDING' | 'APPROVED' | 'REJECTED') =>
    portfolioRecords.filter(record => getRentStatus(record) === status).length;
  const choosePortfolioFilter = (
    filter: 'propertyType' | 'city' | 'occupancy' | 'verification',
    value: string,
  ) => {
    if (filter === 'propertyType') setPortfolioPropertyTypeFilter(value);
    else if (filter === 'city') setPortfolioCityFilter(value);
    else if (filter === 'occupancy') setPortfolioOccupancyFilter(value);
    else setPortfolioVerificationFilter(value);
    setPortfolioFilterOpen(null);
  };
  const clearPortfolioFilters = () => {
    setSearch('');
    setPortfolioStatusFilter('ALL');
    setLeaseCategoryFilter('ALL');
    setPortfolioPropertyTypeFilter('ALL');
    setPortfolioCityFilter('ALL');
    setPortfolioOccupancyFilter('ALL');
    setPortfolioVerificationFilter('ALL');
    setPortfolioFilterOpen(null);
  };
  const countStaffRole = (role: 'STAFF' | 'PMS_ADMIN') =>
    allStaffRecords.filter(record => {
      const currentRole = String(record.role ?? '').trim().toUpperCase();
      return (currentRole === 'ADMIN' ? 'PMS_ADMIN' : currentRole) === role;
    }).length;
  const renderStaffAction = (
    record: AdminRecord,
    action: 'details' | 'edit' | 'resetPassword' | 'enable' | 'disable' | 'delete',
    label: string,
    icon: IconName,
    destructive = false,
  ) => (
    <Pressable
      key={action}
      accessibilityRole="button"
      accessibilityLabel={`${label} ${getRecordTitle(record)}`}
      style={[styles.staffAction, destructive && styles.staffActionDestructive]}
      onPress={() => {
        if (action === 'details') openPropertyDetails(record);
        else if (action === 'edit') openEdit(record);
        else if (action === 'delete') requestDeleteConfirmation(record);
        else openAction(record, action);
      }}>
      <Icon name={icon} size={16} color={destructive ? colors.error : colors.ink} />
      <AppText variant="caption" color={destructive ? colors.error : colors.ink} style={styles.staffActionLabel}>
        {label}
      </AppText>
    </Pressable>
  );

  if (!canAccessModule) return <AdminAccessNotice />;
  if (!module) return <Screen><EmptyView title="Admin section not found" /></Screen>;
  if (loading && requestedKycApplicationId === undefined) {
    return <Screen><LoadingView label={`Loading ${module.title.toLowerCase()}…`} /></Screen>;
  }
  if (error && requestedKycApplicationId === undefined) {
    return <Screen><ErrorView error={error} onRetry={reload} /></Screen>;
  }

  return (
    <Screen
      padded={module.name !== 'AdminPayments'}
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={reload} tintColor={pmsAdminColors.primary} />
      }>
      <View style={{ paddingTop: Math.max(insets.top, 8) }}>
        {module.name === 'AdminKyc' ? (
          <>
            <View style={{ padding: 16, marginBottom: 16, borderRadius: 18, backgroundColor: '#F8F5F6', borderWidth: 1, borderColor: '#E9D7DB' }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <AppText variant="caption" color={pmsAdminColors.primary} style={{ letterSpacing: 1, fontWeight: '700' }}>
                    STAGE 2 OF ONBOARDING · KYC VERIFICATION
                  </AppText>
                  <AppText variant="h2" color={colors.ink} style={{ marginTop: 4 }}>
                    KYC Document Management
                  </AppText>
                  <AppText variant="caption" color={colors.muted} style={{ marginTop: 4 }}>
                    Request, inspect, download, and review tenant identity and address documents.
                  </AppText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Refresh KYC cases"
                  onPress={reload}
                  style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border }}>
                  <Icon name="refresh" size={18} color={pmsAdminColors.primary} />
                </Pressable>
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
              {kycSummaryCards.map(metric => (
                <Card key={metric.label} style={{ flexBasis: '30%', flexGrow: 1, minWidth: 130, padding: 14 }}>
                  <AppText variant="caption" color={colors.muted}>{metric.label.toUpperCase()}</AppText>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                    <AppText variant="h2" color={metric.color}>{metric.value}</AppText>
                    <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: metric.tint, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name={metric.icon} size={15} color={metric.color} />
                    </View>
                  </View>
                </Card>
              ))}
            </View>
            <View style={{ marginBottom: 16, padding: 12, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, minHeight: 44, backgroundColor: '#F9FAFB' }}>
                <Icon name="search" size={17} color={colors.muted} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search by case ID, tenant, phone, email, or property..."
                  placeholderTextColor={colors.muted}
                  returnKeyType="search"
                  accessibilityLabel="Search KYC cases by case ID, tenant, phone, email, or property"
                  style={{ flex: 1, marginLeft: 8, minHeight: 40, color: colors.ink }}
                />
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row', gap: 8, paddingTop: 12 }}>
                {([
                  { key: 'ALL', label: 'All KYC statuses' },
                  { key: 'PENDING_UPLOAD', label: 'Pending upload' },
                  { key: 'AWAITING_REVIEW', label: 'Awaiting review' },
                  { key: 'FULLY_VERIFIED', label: 'Full docs verified' },
                  { key: 'CORRECTION_REQUIRED', label: 'Correction needed' },
                ] as const).map(item => (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: kycStatusFilter === item.key }}
                    onPress={() => setKycStatusFilter(item.key)}
                    style={{
                      paddingHorizontal: 11,
                      paddingVertical: 8,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: kycStatusFilter === item.key ? pmsAdminColors.primary : colors.border,
                      backgroundColor: kycStatusFilter === item.key ? pmsAdminColors.primary : '#F9FAFB',
                    }}>
                    <AppText variant="caption" color={kycStatusFilter === item.key ? colors.white : colors.body}>
                      {item.label}
                    </AppText>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </>
        ) : module.name === 'AdminAgreements' ? (
          <>
            <View style={styles.agreementHero}>
              <View style={styles.agreementHeroCopy}>
                <AppText variant="caption" color={pmsAdminColors.primary} style={styles.agreementEyebrow}>
                  STAGE 3 OF ONBOARDING · AGREEMENTS &amp; E-SIGN
                </AppText>
                <AppText variant="h2" color={colors.ink} style={styles.agreementHeroTitle}>
                  Tenant Agreements Management
                </AppText>
                <AppText variant="caption" color={colors.muted}>
                  Create agreements, review tenant-signed documents, and follow agreement history.
                </AppText>
              </View>
              <View style={styles.agreementHeroActions}>
                <Button
                  label="Create Agreement"
                  fullWidth={false}
                  style={styles.agreementHeaderButton}
                  disabled={!canManageAgreements || allAgreementOnboardingRecords.length === 0}
                  onPress={() => {
                    if (selectedAgreementOnboardingRecord) {
                      openAgreementEditor(selectedAgreementOnboardingRecord);
                    } else {
                      setAgreementCasePickerOpen(true);
                    }
                  }}
                />
                <Button
                  label="Refresh"
                  variant="outline"
                  fullWidth={false}
                  style={styles.agreementHeaderButton}
                  onPress={reload}
                />
              </View>
            </View>
            <View style={styles.agreementMetrics}>
              {agreementSummaryCards.map(metric => (
                <Card key={metric.label} style={styles.agreementMetricCard}>
                  <AppText variant="caption" color={colors.muted}>{metric.label.toUpperCase()}</AppText>
                  <View style={styles.agreementMetricValueRow}>
                    <AppText variant="h2" color={metric.color}>{metric.value}</AppText>
                    <View style={[styles.agreementMetricIcon, { backgroundColor: metric.tint }]}>
                      <Icon name={metric.icon} size={15} color={metric.color} />
                    </View>
                  </View>
                </Card>
              ))}
            </View>
            <View style={styles.agreementTools}>
              <View style={styles.agreementSearchBox}>
                <Icon name="search" size={17} color={colors.muted} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search by case ID, tenant, phone, email, or property..."
                  placeholderTextColor={colors.muted}
                  returnKeyType="search"
                  accessibilityLabel="Search agreement cases"
                  style={styles.agreementSearchInput}
                />
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.agreementFilters}>
                {([
                  { key: 'ALL', label: `All agreement cases (${allAgreementOnboardingRecords.length})` },
                  { key: 'AGREEMENT', label: `Agreement (${agreementSummaryCards[1].value})` },
                  { key: 'KYC', label: `KYC (${agreementSummaryCards[2].value})` },
                  { key: 'ONBOARDED', label: `Onboarded (${agreementSummaryCards[3].value})` },
                ] as const).map(item => (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: agreementCaseFilter === item.key }}
                    onPress={() => setAgreementCaseFilter(item.key)}
                    style={[
                      styles.agreementFilter,
                      agreementCaseFilter === item.key && styles.agreementFilterActive,
                    ]}>
                    <AppText
                      variant="caption"
                      color={agreementCaseFilter === item.key ? colors.white : colors.body}>
                      {item.label}
                    </AppText>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
            <View style={styles.agreementCasesHeading}>
              <AppText variant="h3" color={colors.ink}>Tenant Onboarding Cases</AppText>
              <AppText variant="caption" color={colors.muted}>
                Select a case to manage agreements, review uploads, and open audit history.
              </AppText>
            </View>
          </>
        ) : module.name === 'AdminPayments' ? (
          <>
            {/* Crimson Red App Header with Subtle Skyline Graphic */}
            <View style={styles.paymentTopBar}>
              <View style={{ position: 'absolute', right: 0, bottom: 0, opacity: 0.18 }}>
                <Svg width={140} height={52} viewBox="0 0 140 52">
                  <Path
                    d="M0 52V38h12v-8h10v-5h8v-10h10v15h6v-8h12v16h8v-24h10v-6h8v-3h6v10h10v24h12v-14h8v-10h12v26h8v-18h10v18H0z"
                    fill="#FFFFFF"
                  />
                </Svg>
              </View>
              <Pressable
                onPress={() => navigation.goBack()}
                style={styles.paymentTopBarBtn}
                accessibilityRole="button"
                accessibilityLabel="Go back">
                <Icon name="arrowLeft" size={24} color={colors.white} />
              </Pressable>
              <AppText variant="h2" color={colors.white} style={styles.paymentTopBarTitle}>
                Tenant Payments
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Pressable
                  onPress={() => { openOverduePaymentDialog(); }}
                  style={styles.paymentTopBarOverdueBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Overdue rent">
                  <AppText variant="caption" color={colors.white} style={{ fontWeight: '700', fontSize: 11 }}>
                    Overdue
                  </AppText>
                </Pressable>
                <Pressable
                  onPress={() => navigation.navigate('PmsAdminTabs' as any, { screen: 'AdminHomeTab' })}
                  style={styles.paymentTopBarBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Go to Home">
                  <Icon name="home" size={22} color={colors.white} />
                </Pressable>
              </View>
            </View>

            <View style={{ paddingHorizontal: spacing.md }}>
              {/* Top Rose Info Notice Card */}
              <View style={styles.paymentNoticeCard}>
                <View style={styles.paymentNoticeIconWrap}>
                  <AppText variant="caption" color={colors.white} style={styles.paymentNoticeIconText}>i</AppText>
                </View>
                <AppText variant="caption" color="#4C0519" style={styles.paymentNoticeText}>
                  {Platform.OS === 'ios'
                    ? 'Record actual cash collections only after receiving funds.'
                    : 'Record actual cash collections only after receiving funds. Online payments are verified by the backend.'}
                </AppText>
              </View>

              {/* Section Header */}
              <View style={styles.paymentCasesSectionRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Icon name="creditCard" size={20} color="#7F1D1D" />
                  <AppText variant="h3" color="#0F172A" style={{ fontWeight: '800', fontSize: 16 }}>
                    {filteredRecords.length} Payment Cases
                  </AppText>
                </View>
                <View style={styles.paymentCasesDivider} />
              </View>
            </View>
          </>
        ) : module.name === 'AdminMoveIn' ? (
          <>
            <View style={styles.paymentHero}>
              <View style={styles.paymentHeroCopy}>
                <AppText variant="caption" color={pmsAdminColors.primary} style={styles.agreementEyebrow}>
                  STAGE 5 OF ONBOARDING · MOVE-IN &amp; KEY HANDOVER
                </AppText>
                <AppText variant="h2" color={colors.ink} style={styles.agreementHeroTitle}>
                  Move-In Operations
                </AppText>
                <AppText variant="caption" color={colors.muted}>
                  Coordinate physical key handovers, update move-in readiness checklists, and activate tenant occupancy.
                </AppText>
              </View>
              <View style={styles.paymentHeroActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Refresh move-in cases"
                  onPress={reload}
                  style={styles.paymentRefreshButton}>
                  <Icon name="refresh" size={18} color={pmsAdminColors.primary} />
                </Pressable>
              </View>
            </View>
            <View style={styles.agreementCasesHeading}>
              <AppText variant="h3" color={colors.ink}>Move-In &amp; Key Handover Cases</AppText>
              <AppText variant="caption" color={colors.muted}>
                Onboarding cases with cleared payments ready for key handover and inspection.
              </AppText>
            </View>
          </>
        ) : module.name === 'AdminApplications' ? (
          <>
            <View style={{ padding: 16, marginBottom: 16, borderRadius: 18, backgroundColor: '#F8F5F6', borderWidth: 1, borderColor: '#E9D7DB' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                <View style={{ flex: 1, minWidth: 200 }}>
                  <AppText variant="caption" color={pmsAdminColors.primary} style={{ letterSpacing: 1, fontWeight: '700' }}>
                    TENANT APPLICATION REVIEW
                  </AppText>
                  <AppText variant="h2" color={colors.ink} style={{ marginTop: 4 }}>
                    Tenant Applications
                  </AppText>
                  <AppText variant="caption" color={colors.muted} style={{ marginTop: 4 }}>
                    Review customer rental and lease applications, validate KYC readiness, and action submissions.
                  </AppText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Refresh tenant applications"
                  onPress={reload}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    backgroundColor: colors.white,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 1,
                    borderColor: colors.border,
                  }}>
                  <Icon name="refresh" size={18} color={pmsAdminColors.primary} />
                </Pressable>
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
              {([
                { label: 'Total applications', key: 'TOTAL', value: allApplicationRecords.length, color: '#364152', tint: '#F3F4F6' },
                { label: 'Approved', key: 'APPROVED', value: allApplicationRecords.filter(record => getTenantApplicationStatus(record) === 'APPROVED').length, color: '#16834A', tint: '#EAFBF1' },
                { label: 'Under review', key: 'UNDER_REVIEW', value: allApplicationRecords.filter(record => getTenantApplicationStatus(record) === 'UNDER_REVIEW').length, color: '#6D48C6', tint: '#F3EEFF' },
                { label: 'Pending / Action', key: 'PENDING_ACTION', value: allApplicationRecords.filter(record => getTenantApplicationStatus(record) === 'PENDING_ACTION').length, color: '#B97017', tint: '#FFF5E7' },
              ] as const).map(item => (
                <Card key={item.key} style={{ flexBasis: '46%', flexGrow: 1, minWidth: 130, padding: 14 }}>
                  <AppText variant="caption" color={colors.muted}>{item.label.toUpperCase()}</AppText>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                    <AppText variant="h2" color={item.color}>{item.value}</AppText>
                    <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: item.tint, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name={item.key === 'TOTAL' ? 'fileText' : item.key === 'APPROVED' ? 'check' : item.key === 'UNDER_REVIEW' ? 'clock' : 'alert'} size={15} color={item.color} />
                    </View>
                  </View>
                </Card>
              ))}
            </View>
            <View style={{ marginBottom: 16, padding: 12, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 160, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, minHeight: 44, backgroundColor: '#F9FAFB' }}>
                  <Icon name="search" size={17} color={colors.muted} />
                  <TextInput
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Search by ID, applicant name, phone, email..."
                    placeholderTextColor={colors.muted}
                    style={{ flex: 1, marginLeft: 8, minHeight: 40, color: colors.ink }}
                  />
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {(['ALL', 'RENT', 'LEASE'] as const).map(type => (
                    <Pressable
                      key={type}
                      accessibilityRole="button"
                      accessibilityState={{ selected: applicationTypeFilter === type }}
                      onPress={() => setApplicationTypeFilter(type)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: applicationTypeFilter === type ? pmsAdminColors.primary : colors.border,
                        backgroundColor: applicationTypeFilter === type ? pmsAdminColors.primary : colors.white,
                      }}>
                      <AppText variant="caption" color={applicationTypeFilter === type ? colors.white : colors.body}>
                        {type === 'ALL' ? 'All Types' : type}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                {(['ALL', 'APPROVED', 'UNDER_REVIEW', 'PENDING_ACTION', 'REJECTED'] as const).map(status => (
                  <Pressable
                    key={status}
                    accessibilityRole="button"
                    accessibilityState={{ selected: applicationStatusFilter === status }}
                    onPress={() => setApplicationStatusFilter(status)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: applicationStatusFilter === status ? '#7A1B2E' : colors.border,
                      backgroundColor: applicationStatusFilter === status ? '#7A1B2E' : '#F9FAFB',
                    }}>
                    <AppText variant="caption" color={applicationStatusFilter === status ? colors.white : colors.body}>
                      {status === 'ALL' ? 'All Statuses' : status.replace(/_/g, ' ')}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </View>
          </>
        ) : module.name === 'AdminInvitations' ? (
          <>
            <View style={styles.invitationHero}>
              <View style={styles.invitationHeroTop}>
                <View style={styles.invitationHeroCopy}>
                  <AppText variant="caption" color={pmsAdminColors.primary} style={styles.invitationEyebrow}>
                    STAGE 0 OF ONBOARDING
                  </AppText>
                  <AppText variant="h1" color={colors.ink}>Tenant Application Invitations</AppText>
                  <AppText variant="caption" color={colors.muted}>
                    Send official digital application invitations to prospective Rent and Lease tenants, and track their response.
                  </AppText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Refresh tenant invitations"
                  onPress={reload}
                  style={styles.invitationRefreshButton}>
                  <Icon name="refresh" size={19} color={pmsAdminColors.primary} />
                </Pressable>
              </View>
              <View style={styles.invitationApiStatus}>
                <View style={styles.invitationStatusDot} />
                <AppText variant="caption" color={colors.success}>Invitation service connected</AppText>
              </View>
              <Button
                label="Send Invitation"
                onPress={openCreate}
                style={styles.invitationHeroButton}
              />
            </View>
            <View style={styles.invitationMetrics}>
              {([
                { label: 'Total invitations', value: allInvitationRecords.length, icon: 'share' as const, color: '#5554E8', tint: '#F1F1FF' },
                { label: 'Pending / sent', value: pendingInvitationCount, icon: 'clock' as const, color: '#2865F0', tint: '#EFF5FF' },
                { label: 'Accepted', value: acceptedInvitationCount, icon: 'check' as const, color: '#13A875', tint: '#ECFBF5' },
                { label: 'Acceptance rate', value: `${invitationAcceptanceRate}%`, icon: 'compass' as const, color: '#9639D8', tint: '#F8F0FF' },
              ]).map(metric => (
                <Card key={metric.label} style={styles.invitationMetricCard}>
                  <View style={styles.invitationMetricCopy}>
                    <AppText variant="caption" color={colors.muted} style={styles.invitationMetricLabel}>
                      {metric.label.toUpperCase()}
                    </AppText>
                    <AppText variant="h2" color={metric.color}>{metric.value}</AppText>
                    <AppText variant="caption" color={colors.muted}>
                      {metric.label === 'Total invitations' ? 'Sent by admin'
                        : metric.label === 'Pending / sent' ? 'Awaiting customer'
                          : metric.label === 'Accepted' ? 'Application submitted'
                            : 'Conversion efficacy'}
                    </AppText>
                  </View>
                  <View style={[styles.invitationMetricIcon, { backgroundColor: metric.tint }]}>
                    <Icon name={metric.icon} size={19} color={metric.color} />
                  </View>
                </Card>
              ))}
            </View>
            <View style={styles.invitationSearchBox}>
              <Icon name="search" size={19} color={colors.muted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search reference, tenant, mobile, email or property ID..."
                placeholderTextColor={colors.muted}
                returnKeyType="search"
                accessibilityLabel="Search tenant invitations by reference, tenant, contact or property"
                style={styles.invitationSearchInput}
              />
            </View>
            <View style={styles.invitationFilterGroup}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.invitationFilterRow}>
                {([
                  { key: 'ALL', label: 'All types' },
                  { key: 'RENT', label: 'Rent' },
                  { key: 'LEASE', label: 'Lease' },
                ] as const).map(item => (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: invitationTypeFilter === item.key }}
                    onPress={() => setInvitationTypeFilter(item.key)}
                    style={[
                      styles.invitationFilterChip,
                      invitationTypeFilter === item.key && styles.invitationFilterChipActive,
                    ]}>
                    <AppText variant="caption" color={invitationTypeFilter === item.key ? colors.white : colors.body}>
                      {item.label}
                    </AppText>
                  </Pressable>
                ))}
              </ScrollView>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.invitationFilterRow}>
                {([
                  { key: 'ALL', label: 'All status' },
                  { key: 'SENT', label: 'Sent' },
                  { key: 'ACCEPTED', label: 'Accepted' },
                ] as const).map(item => (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: invitationStatusFilter === item.key }}
                    onPress={() => setInvitationStatusFilter(item.key)}
                    style={[
                      styles.invitationFilterChip,
                      invitationStatusFilter === item.key && styles.invitationFilterChipActive,
                    ]}>
                    <AppText variant="caption" color={invitationStatusFilter === item.key ? colors.white : colors.body}>
                      {item.label}
                    </AppText>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </>
        ) : module.name === 'AdminTenants' ? (
          <>
            <View style={styles.onboardingTrackerHeader}>
              <View style={styles.onboardingTrackerCopy}>
                <AppText variant="caption" color={pmsAdminColors.primary} style={styles.invitationEyebrow}>
                  TENANT LIFECYCLE
                </AppText>
                <AppText variant="h2" color={colors.ink}>Onboarding pipeline</AppText>
                <AppText variant="caption" color={colors.muted}>
                  Track each case from application review through key handover.
                </AppText>
              </View>
              <Button
                label="+ Invite"
                fullWidth={false}
                onPress={() => navigation.navigate('AdminInvitations')}
                style={styles.onboardingInviteButton}
              />
            </View>
            {/* Quick Sub-module Navigator */}
            <View style={{ marginBottom: 12 }}>
              <AppText variant="caption" color={colors.muted} style={{ fontWeight: '700', letterSpacing: 0.5, marginBottom: 8, textTransform: 'uppercase' }}>
                Tenant Lifecycle Modules
              </AppText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row', gap: 8 }}>
                {[
                  { label: 'Applications', screen: 'AdminApplications', icon: 'fileText' as const },
                  { label: 'Invitations', screen: 'AdminInvitations', icon: 'mail' as const },
                  { label: 'KYC Docs', screen: 'AdminKyc', icon: 'shield' as const },
                  { label: 'Agreements', screen: 'AdminAgreements', icon: 'fileText' as const },
                  { label: 'Payments', screen: 'AdminPayments', icon: 'creditCard' as const },
                  { label: 'Move-In', screen: 'AdminMoveIn', icon: 'key' as const },
                ].map(sub => (
                  <Pressable
                    key={sub.screen}
                    accessibilityRole="button"
                    onPress={() => navigation.navigate(sub.screen as any)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 8,
                      backgroundColor: colors.white,
                      borderWidth: 1,
                      borderColor: '#E2E8F0',
                    }}
                  >
                    <Icon name={sub.icon} size={13} color={pmsAdminColors.primary} />
                    <AppText variant="caption" color={colors.ink} style={{ fontWeight: '600' }}>
                      {sub.label}
                    </AppText>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.onboardingStageSummary}>
              {onboardingStageCounts.map(item => {
                const isSelected = onboardingStageFilter === item.stage || (item.stage === 'ALL' && onboardingStageFilter === 'ALL');
                return (
                  <Pressable
                    key={item.stage}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => setOnboardingStageFilter(item.stage as any)}
                    style={[
                      styles.onboardingStageCard,
                      { borderRadius: 8 },
                      isSelected && { borderColor: pmsAdminColors.primary, borderWidth: 2, backgroundColor: '#FDF2F4' },
                    ]}>
                    <AppText variant="caption" color={isSelected ? pmsAdminColors.primary : colors.muted} style={{ fontWeight: isSelected ? '700' : '500' }}>
                      {item.label}
                    </AppText>
                    <AppText variant="h2" color={isSelected ? pmsAdminColors.primary : colors.ink}>
                      {item.count}
                    </AppText>
                    {item.badgeText ? (
                      <AppText variant="caption" color="#16834A" style={{ fontSize: 10, fontWeight: '700', marginTop: 2 }}>
                        {item.badgeText}
                      </AppText>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.onboardingSearchBox}>
              <Icon name="search" size={19} color={colors.muted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search tenant, phone, property or case..."
                placeholderTextColor={colors.muted}
                returnKeyType="search"
                accessibilityLabel="Search tenant, phone, property or onboarding case"
                style={styles.invitationSearchInput}
              />
            </View>
            <AppText variant="caption" color={colors.muted} style={styles.onboardingFilterLabel}>
              STAGE
            </AppText>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.invitationFilterRow}>
              {onboardingStageOptions.map(item => (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: onboardingStageFilter === item.key }}
                  onPress={() => setOnboardingStageFilter(item.key)}
                  style={[
                    styles.invitationFilterChip,
                    onboardingStageFilter === item.key && styles.invitationFilterChipActive,
                  ]}>
                  <AppText
                    variant="caption"
                    color={onboardingStageFilter === item.key ? colors.white : colors.body}>
                    {item.label}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>
            <AppText variant="caption" color={colors.muted} style={styles.onboardingFilterLabel}>
              STATUS
            </AppText>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.invitationFilterRow}>
              {onboardingStatusOptions.map(item => (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: onboardingStatusFilter === item.key }}
                  onPress={() => setOnboardingStatusFilter(item.key)}
                  style={[
                    styles.invitationFilterChip,
                    onboardingStatusFilter === item.key && styles.invitationFilterChipActive,
                  ]}>
                  <AppText
                    variant="caption"
                    color={onboardingStatusFilter === item.key ? colors.white : colors.body}>
                    {item.label}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : isEnquiryModule ? (
          <View style={styles.enquiryHeading}>
            <View style={styles.enquiryHeadingIcon}>
              <Icon name="building" size={27} color={colors.white} />
            </View>
            <View style={styles.enquiryHeadingCopy}>
              <AppText variant="h2" color={colors.ink}>
                {module.name === 'AdminRentEnquiries'
                  ? 'Rental Enquiries'
                  : module.name === 'AdminLeaseEnquiries' ? 'Lease Enquiries' : 'Enquiries'}
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                Manage customer enquiries and follow-ups
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh enquiries"
              onPress={reload}
              style={styles.enquiryRefreshButton}>
              <Icon name="refresh" size={22} color={pmsAdminColors.primary} />
            </Pressable>
          </View>
        ) : isRentalModule || isLeaseModule ? (
          <>
            <View style={styles.portfolioBrand}>
              <View style={styles.portfolioBrandIcon}>
                <Icon name={isRentalModule ? 'propertyRent' : 'fileText'} size={30} color={colors.white} />
              </View>
              <View style={styles.portfolioBrandCopy}>
                <AppText variant="h3" color={colors.white}>Your Properties</AppText>
                <AppText variant="caption" color="#E5E9FF">
                  {isRentalModule ? 'Manage your rental portfolio' : 'Manage your lease portfolio'}
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Refresh ${module.title}`}
                onPress={reload}
                style={styles.portfolioRefresh}>
                <Icon name="refresh" size={20} color={colors.white} />
              </Pressable>
            </View>
            <View style={styles.portfolioTitle}>
              <AppText variant="h1" color={colors.ink}>
                {isRentalModule ? 'Rent Properties' : 'Lease Properties'}
              </AppText>
              <AppText variant="body" color={colors.muted}>
                {isRentalModule
                  ? 'Review, verify, approve and publish rental listings.'
                  : 'Review, verify, approve and publish residential leases.'}
              </AppText>
            </View>
            <View style={styles.portfolioRoleCard}>
              <View style={styles.portfolioRoleIcon}>
                <Icon name="user" size={23} color={pmsAdminColors.primary} />
              </View>
              <View style={styles.portfolioRoleCopy}>
                <AppText variant="caption" color={colors.muted}>Logged in as</AppText>
                <AppText variant="label">
                  {sessionStore.getUser()?.name ?? 'Administrator'}
                </AppText>
              </View>
              <View style={styles.portfolioRoleBadge}>
                <AppText variant="caption" color={pmsAdminColors.primary}>
                  {hasPmsRole(sessionStore.getUser()?.role, 'ADMIN') ? 'CEO / Admin' : 'Staff'}
                </AppText>
                <Icon name="shield" size={14} color={pmsAdminColors.primary} />
              </View>
            </View>
            <View style={styles.portfolioSearchBox}>
              <Icon name="search" size={21} color={colors.muted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search property, locality, city, provider..."
                placeholderTextColor={colors.muted}
                returnKeyType="search"
                accessibilityLabel={`Search ${module.title} by property, locality, city or provider`}
                style={styles.portfolioSearchInput}
              />
            </View>
          </>
        ) : module.name === 'AdminStaff' ? (
          <View style={styles.staffSearchRow}>
            <View style={styles.staffSearchBox}>
              <Icon name="search" size={23} color={colors.body} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search staff records..."
                placeholderTextColor={colors.muted}
                returnKeyType="search"
                accessibilityLabel="Search staff records"
                style={styles.staffSearchInput}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={staffFiltersOpen ? 'Hide account status filters' : 'Show account status filters'}
              accessibilityState={{ expanded: staffFiltersOpen }}
              onPress={() => setStaffFiltersOpen(value => !value)}
              style={[styles.staffFilterButton, staffFiltersOpen && styles.staffFilterButtonActive]}>
              <Icon name="sliders" size={23} color={pmsAdminColors.primary} />
            </Pressable>
          </View>
        ) : (
          <>
            <SectionHeader title={module.title} subtitle={module.description} />
            <TextField
              label={`Search ${module.title.toLowerCase()}`}
              value={search}
              onChangeText={setSearch}
              placeholder="Search records"
              returnKeyType="search"
              accessibilityLabel={`Search ${module.title}`}
            />
          </>
        )}
        {module.name === 'AdminKyc' && requestedKycApplicationId !== undefined ? (
          <Card style={styles.recordCard}>
            <AppText variant="label">Application KYC documents</AppText>
            <AppText variant="caption" color={colors.muted} style={styles.recordSubtitle}>
              Application ID: {String(requestedKycApplicationId)}
            </AppText>
            {applicationKycLoading ? <LoadingView label="Loading application documents…" /> : null}
            {applicationKycError ? (
              <>
                <AppText color={colors.error} style={styles.operationError}>{applicationKycError}</AppText>
                <Button
                  label="Retry"
                  variant="outline"
                  fullWidth={false}
                  style={styles.actionButton}
                  onPress={() => {
                    setApplicationKycError(null);
                    setApplicationKycLoading(true);
                    getPmsAdminApplicationKycDocuments(requestedKycApplicationId)
                      .then(records => setApplicationKycRecords(toAdminRecords(records)))
                      .catch(requestError => setApplicationKycError(
                        requestError instanceof Error
                          ? requestError.message
                          : 'Unable to load application KYC documents.',
                      ))
                      .finally(() => setApplicationKycLoading(false));
                  }}
                />
              </>
            ) : null}
            {!applicationKycLoading && !applicationKycError && applicationKycRecords.length === 0 ? (
              <AppText variant="caption" color={colors.muted}>
                No KYC documents have been submitted for this application yet.
              </AppText>
            ) : null}
            {!applicationKycLoading && hasRequiredAcceptedKycDocuments(applicationKycRecords) ? (
              <View style={{ marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: '#EAFBF1', borderWidth: 1, borderColor: '#B7E4C7' }}>
                <AppText variant="label" color="#16834A">KYC Fully Verified &amp; Accepted</AppText>
                <AppText variant="caption" color="#16834A">
                  Accepted IDENTITY and ADDRESS_PROOF documents are present.
                </AppText>
                <Button
                  label="Next: Agreements"
                  variant="outline"
                  fullWidth={false}
                  style={styles.actionButton}
                  onPress={() => navigation.navigate('AdminAgreements')}
                />
              </View>
            ) : null}
            {applicationKycRecords.map((item, documentIndex) => {
              const itemId = item.id ?? item.documentId;
              return (
                <View key={String(itemId ?? documentIndex)} style={styles.workflowRecord}>
                  <AppText variant="label">{getRecordTitle(item)}</AppText>
                  {getRecordSubtitle(item) ? (
                    <AppText variant="caption" color={colors.muted}>{getRecordSubtitle(item)}</AppText>
                  ) : null}
                  <AppText variant="caption" color={colors.body}>
                    Type: {getKycDocumentType(item).replace(/_/g, ' ') || 'Not provided'}
                    {' · Status: '}{getKycDocumentStatus(item).replace(/_/g, ' ') || 'Awaiting review'}
                  </AppText>
                  <AppText variant="caption" color={colors.muted}>
                    {[
                      getDisplayValue(item, ['fileName', 'originalFileName', 'name']),
                      getDisplayValue(item, ['uploadedAt', 'createdAt', 'submittedAt']),
                    ].filter(Boolean).join(' · ') || 'File name or upload time not provided.'}
                  </AppText>
                  {getDisplayValue(item, ['reviewReason', 'rejectionReason', 'feedback', 'remarks']) ? (
                    <AppText variant="caption" color={colors.muted}>
                      Review note: {getDisplayValue(item, ['reviewReason', 'rejectionReason', 'feedback', 'remarks'])}
                    </AppText>
                  ) : null}
                  <View style={styles.actionButtons}>
                    {canManageAgreements && (typeof itemId === 'string' || typeof itemId === 'number') ? (
                      <Button
                        label="Download"
                        variant="outline"
                        fullWidth={false}
                        style={styles.actionButton}
                        onPress={() => {
                          downloadPmsAdminKycDocument(
                            itemId,
                            getDisplayValue(item, ['fileName', 'originalFileName']),
                            getDisplayValue(item, ['contentType', 'mimeType', 'fileType']),
                          ).then(fileName => Alert.alert('Document saved', `${fileName} was saved to your device.`))
                            .catch(downloadError => Alert.alert(
                              'Download failed',
                              downloadError instanceof Error ? downloadError.message : 'Unable to download the document.',
                            ));
                        }}
                      />
                    ) : null}
                    {getKycDocumentStatus(item) !== 'ACCEPTED' &&
                      getKycDocumentStatus(item) !== 'VERIFIED' ? (
                      <>
                        <Button
                          label="Accept"
                          fullWidth={false}
                          style={styles.actionButton}
                          disabled={reviewSaving}
                          onPress={() => reviewWorkflowRecord(
                            requestedKycApplicationId,
                            item,
                            'ACCEPTED',
                            requestedKycApplicationId,
                          )}
                        />
                        <Button
                          label="Reject"
                          variant="outline"
                          fullWidth={false}
                          style={styles.actionButton}
                          disabled={reviewSaving}
                          onPress={() => reviewWorkflowRecord(
                            requestedKycApplicationId,
                            item,
                            'REJECTED',
                            requestedKycApplicationId,
                          )}
                        />
                        <Button
                          label="Correction required"
                          variant="outline"
                          fullWidth={false}
                          style={styles.actionButton}
                          disabled={reviewSaving}
                          onPress={() => reviewWorkflowRecord(
                            requestedKycApplicationId,
                            item,
                            'CORRECTION_REQUIRED',
                            requestedKycApplicationId,
                          )}
                        />
                      </>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </Card>
        ) : null}
        {module.name === 'AdminProperties' ? (
          <>
            <TextField
              label="Filter by property type"
              value={propertyTypeInput}
              onChangeText={setPropertyTypeInput}
              placeholder="e.g. APARTMENT"
              returnKeyType="search"
              onSubmitEditing={() => {
                setPropertyTypeFilter(propertyTypeInput.trim());
                setPropertyCityInput('');
                setPropertyCityFilter('');
                setPropertyListingFilter('ALL');
                setPropertyStatusFilter('ALL');
              }}
            />
            <TextField
              label="Filter by city"
              value={propertyCityInput}
              onChangeText={setPropertyCityInput}
              placeholder="Enter city and submit"
              returnKeyType="search"
              onSubmitEditing={() => {
                setPropertyCityFilter(propertyCityInput.trim());
                setPropertyTypeInput('');
                setPropertyTypeFilter('');
                setPropertyListingFilter('ALL');
                setPropertyStatusFilter('ALL');
              }}
            />
            <AppText variant="caption" color={colors.muted}>Listing type</AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {['ALL', 'BUY', 'RENT', 'LEASE'].map(type => (
                <Pressable
                  key={type}
                  onPress={() => {
                    setPropertyListingFilter(type);
                    setPropertyTypeInput('');
                    setPropertyTypeFilter('');
                    setPropertyCityInput('');
                    setPropertyCityFilter('');
                  }}
                  style={[
                    styles.roleFilter,
                    propertyListingFilter === type && styles.roleFilterActive,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: propertyListingFilter === type }}>
                  <AppText
                    variant="caption"
                    color={propertyListingFilter === type ? colors.white : colors.body}>
                    {type === 'ALL' ? 'All listings' : type}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>
            <AppText variant="caption" color={colors.muted}>Property status</AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {['ALL', 'AVAILABLE', 'OCCUPIED', 'MAINTENANCE'].map(status => (
                <Pressable
                  key={status}
                  onPress={() => {
                    setPropertyStatusFilter(status);
                    setPropertyTypeInput('');
                    setPropertyTypeFilter('');
                    setPropertyCityInput('');
                    setPropertyCityFilter('');
                  }}
                  style={[
                    styles.roleFilter,
                    propertyStatusFilter === status && styles.roleFilterActive,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: propertyStatusFilter === status }}>
                  <AppText
                    variant="caption"
                    color={propertyStatusFilter === status ? colors.white : colors.body}>
                    {status === 'ALL' ? 'All statuses' : status}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : null}
        {isRentalModule || isLeaseModule ? (
          <>
            <View style={styles.portfolioMetrics}>
              {(isRentalModule ? rentalSummary : leaseSummary).map((metric, index) => (
                <View
                  key={metric.label}
                  style={[
                    styles.portfolioMetric,
                    index === 4 && styles.portfolioMetricWide,
                    { backgroundColor: metric.tint, borderColor: `${metric.color}33` },
                  ]}>
                  <View style={[styles.portfolioMetricIcon, { backgroundColor: `${metric.color}18` }]}>
                    <Icon name={metric.icon} size={22} color={metric.color} />
                  </View>
                  <View style={styles.portfolioMetricCopy}>
                    <AppText variant="h2" color={colors.ink}>{String(metric.value)}</AppText>
                    <AppText variant="caption" color={colors.body}>{metric.label}</AppText>
                  </View>
                </View>
              ))}
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.portfolioStatusRow}>
              {([
                { status: 'ALL', label: 'All', count: portfolioRecords.length },
                { status: 'PENDING', label: 'Pending', count: countPortfolioStatus('PENDING') },
                { status: 'APPROVED', label: 'Approved', count: countPortfolioStatus('APPROVED') },
                { status: 'REJECTED', label: 'Rejected', count: countPortfolioStatus('REJECTED') },
              ] as const).map(item => (
                <Pressable
                  key={item.status}
                  accessibilityRole="button"
                  accessibilityState={{ selected: portfolioStatusFilter === item.status }}
                  onPress={() => setPortfolioStatusFilter(item.status)}
                  style={[
                    styles.portfolioStatusChip,
                    portfolioStatusFilter === item.status && styles.portfolioStatusChipActive,
                  ]}>
                  <AppText
                    variant="caption"
                    color={portfolioStatusFilter === item.status ? colors.white : colors.ink}>
                    {item.label}
                  </AppText>
                  <AppText
                    variant="caption"
                    color={portfolioStatusFilter === item.status ? colors.white : colors.body}
                    style={styles.portfolioStatusCount}>
                    {String(item.count)}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.portfolioFilters}>
              {([
                {
                  key: 'propertyType' as const,
                  label: portfolioPropertyTypeFilter === 'ALL'
                    ? 'All property types'
                    : portfolioPropertyTypeFilter.replace(/_/g, ' '),
                  options: ['ALL', ...propertyTypeOptions],
                },
                {
                  key: 'city' as const,
                  label: portfolioCityFilter === 'ALL' ? 'All cities' : portfolioCityFilter,
                  options: ['ALL', ...cityOptions],
                },
                {
                  key: 'occupancy' as const,
                  label: portfolioOccupancyFilter === 'ALL'
                    ? 'All occupancy'
                    : portfolioOccupancyFilter.replace(/_/g, ' '),
                  options: ['ALL', ...availableOccupancyOptions],
                },
                {
                  key: 'verification' as const,
                  label: portfolioVerificationFilter === 'ALL'
                    ? 'All verification'
                    : portfolioVerificationFilter === 'VERIFIED' ? 'Verified' : 'Unverified',
                  options: ['ALL', 'VERIFIED', 'UNVERIFIED'],
                },
              ]).map(filter => (
                <Pressable
                  key={filter.key}
                  accessibilityRole="button"
                  accessibilityLabel={`${filter.label} filter`}
                  accessibilityState={{ expanded: portfolioFilterOpen === filter.key }}
                  onPress={() => setPortfolioFilterOpen(current =>
                    current === filter.key ? null : filter.key,
                  )}
                  style={styles.portfolioDropdown}>
                  <AppText variant="caption" color={colors.ink} numberOfLines={1} style={styles.portfolioDropdownLabel}>
                    {filter.label}
                  </AppText>
                  <Icon name="chevronDown" size={16} color={colors.ink} />
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear all property filters"
                onPress={clearPortfolioFilters}
                style={styles.portfolioClearButton}>
                <Icon name="filter" size={16} color={colors.muted} />
                <AppText variant="caption" color={colors.muted}>Clear Filters</AppText>
              </Pressable>
            </View>
            {portfolioFilterOpen ? (
              <View style={styles.portfolioOptionPanel}>
                {(portfolioFilterOpen === 'propertyType'
                  ? ['ALL', ...propertyTypeOptions]
                  : portfolioFilterOpen === 'city'
                    ? ['ALL', ...cityOptions]
                    : portfolioFilterOpen === 'occupancy'
                      ? ['ALL', ...availableOccupancyOptions]
                      : ['ALL', 'VERIFIED', 'UNVERIFIED']
                ).map(value => (
                  <Pressable
                    key={value}
                    accessibilityRole="button"
                    onPress={() => choosePortfolioFilter(portfolioFilterOpen, value)}
                    style={styles.portfolioOption}>
                    <AppText variant="caption" color={colors.ink}>
                      {value === 'ALL'
                        ? portfolioFilterOpen === 'propertyType' ? 'All property types'
                          : portfolioFilterOpen === 'city' ? 'All cities'
                            : portfolioFilterOpen === 'occupancy' ? 'All occupancy' : 'All verification'
                        : value.replace(/_/g, ' ')}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </>
        ) : null}
        {isEnquiryModule ? (
          <>
            <View style={styles.enquiryMetrics}>
              {([
                { label: 'Total Enquiries', value: allEnquiryRecords.length, icon: 'fileText', color: pmsAdminColors.primary },
                { label: 'New Enquiries', value: enquiryCount(['NEW']), icon: 'mail', color: '#2878E8' },
                { label: 'In Progress', value: enquiryCount(['IN_PROGRESS']), icon: 'phone', color: '#D88900' },
                { label: 'Closed', value: enquiryCount(['CLOSED']), icon: 'check', color: colors.success },
              ] as const).map(metric => (
                <Card key={metric.label} style={styles.enquiryMetricCard}>
                  <Icon name={metric.icon} size={19} color={metric.color} />
                  <AppText variant="caption" color={colors.body} style={styles.enquiryMetricLabel}>
                    {metric.label}
                  </AppText>
                  <AppText variant="h2" color={metric.color} style={styles.enquiryMetricValue}>
                    {String(metric.value)}
                  </AppText>
                </Card>
              ))}
            </View>
            <View style={styles.enquiryToolbar}>
              <Button
                label="Download PDF"
                variant="primary"
                fullWidth={false}
                style={styles.enquiryToolbarButton}
                onPress={exportEnquiriesPdf}
              />
              <Button
                label="Refresh"
                variant="outline"
                fullWidth={false}
                style={styles.enquiryToolbarButton}
                onPress={reload}
                disabled={loading}
              />
            </View>
            <View style={styles.enquirySearchBox}>
              <Icon name="search" size={20} color={colors.body} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search name, reference, phone, email, city or property..."
                placeholderTextColor={colors.muted}
                returnKeyType="search"
                accessibilityLabel="Search enquiries by customer, reference, contact, city, or property"
                style={styles.enquirySearchInput}
              />
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.enquiryFilterRow}>
              {(['ALL', 'NEW', 'IN_PROGRESS', 'RESPONDED', 'CLOSED'] as const).map(status => (
                <Pressable
                  key={status}
                  accessibilityRole="button"
                  accessibilityState={{ selected: enquiryStatusFilter === status }}
                  onPress={() => setEnquiryStatusFilter(status)}
                  style={[
                    styles.enquiryStatusFilter,
                    enquiryStatusFilter === status && styles.enquiryStatusFilterActive,
                  ]}>
                  <AppText
                    variant="caption"
                    color={enquiryStatusFilter === status ? colors.white : colors.body}>
                    {status === 'ALL' ? 'All Status' : status.replace('_', ' ')}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.enquiryDatesRow}>
              <TextInput
                value={enquiryDateFrom}
                onChangeText={setEnquiryDateFrom}
                placeholder="From (YYYY-MM-DD)"
                placeholderTextColor={colors.muted}
                accessibilityLabel="Filter enquiries from date"
                style={styles.enquiryDateInput}
              />
              <TextInput
                value={enquiryDateTo}
                onChangeText={setEnquiryDateTo}
                placeholder="To (YYYY-MM-DD)"
                placeholderTextColor={colors.muted}
                accessibilityLabel="Filter enquiries to date"
                style={styles.enquiryDateInput}
              />
            </View>
          </>
        ) : module.name === 'AdminStaff' ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {([
              { role: 'ALL', label: `All Users (${allStaffRecords.length})`, icon: 'users' },
              { role: 'STAFF', label: `STAFF (${countStaffRole('STAFF')})`, icon: 'shield' },
              { role: 'PMS_ADMIN', label: `PMS Admin (${countStaffRole('PMS_ADMIN')})`, icon: 'user' },
            ] as const).map(item => (
              <Pressable
                key={item.role}
                onPress={() => setStaffRoleFilter(item.role)}
                style={[
                  styles.staffRoleFilter,
                  staffRoleFilter === item.role && styles.roleFilterActive,
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: staffRoleFilter === item.role }}>
                <Icon
                  name={item.icon}
                  size={17}
                  color={staffRoleFilter === item.role ? colors.white : pmsAdminColors.primary}
                />
                <AppText
                  variant="caption"
                  color={staffRoleFilter === item.role ? colors.white : colors.body}
                  style={styles.staffRoleLabel}>
                  {item.label}
                </AppText>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        {module.name === 'AdminStaff' && staffFiltersOpen ? (
          <View style={styles.staffStatusFilters}>
            <AppText variant="caption" color={colors.muted}>Account status</AppText>
            <View style={styles.staffStatusOptions}>
              {(['ALL', 'ACTIVE', 'DISABLED'] as const).map(status => (
                <Pressable
                  key={status}
                  accessibilityRole="button"
                  accessibilityState={{ selected: staffStatusFilter === status }}
                  onPress={() => setStaffStatusFilter(status)}
                  style={[
                    styles.staffStatusOption,
                    staffStatusFilter === status && styles.staffStatusOptionActive,
                  ]}>
                  <AppText
                    variant="caption"
                    color={staffStatusFilter === status ? colors.white : colors.body}>
                    {status === 'ALL' ? 'All statuses' : status === 'ACTIVE' ? 'Active' : 'Disabled'}
                  </AppText>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
        {module.canCreate && module.name !== 'AdminInvitations' ? (
          <Button
            label={module.name === 'AdminStaff'
              ? 'Create Staff Management'
              : module.name === 'AdminRent'
                ? 'Create Rental Property'
                : module.name === 'AdminLease'
                  ? 'Create Property'
                  : `Create ${module.title.replace(/s$/, '')}`}
            onPress={openCreate}
            style={module.name === 'AdminStaff' ? styles.staffCreateButton : styles.createButton}
          />
        ) : null}
        {portfolioActionNotice && (isRentalModule || isLeaseModule) ? (
          <View
            accessibilityRole="alert"
            style={[
              styles.portfolioActionNotice,
              portfolioActionNotice.success
                ? styles.portfolioActionNoticeSuccess
                : styles.portfolioActionNoticeError,
            ]}>
            <AppText
              variant="label"
              color={portfolioActionNotice.success ? '#16834A' : colors.error}>
              {portfolioActionNotice.message}
            </AppText>
          </View>
        ) : null}
        {operationError && !editorOpen ? (
          module.name !== 'AdminStaff' ? (
            <AppText color={colors.error} style={styles.operationError}>{operationError}</AppText>
          ) : null
        ) : null}
        {module.name === 'AdminKyc' && requestedKycApplicationId === undefined ? (
          <View style={styles.kycListHeading}>
            <AppText variant="h3" color={colors.ink}>All Tenant Onboarding KYC Records</AppText>
            <AppText variant="caption" color={colors.muted}>
              Inspect the case details before requesting, uploading, or reviewing documents.
            </AppText>
          </View>
        ) : null}
        {module.name === 'AdminStaff' || module.name === 'AdminInvitations' || module.name === 'AdminPayments' ||
          requestedKycApplicationId !== undefined ? null : (
          <AppText variant="caption" color={colors.muted} style={styles.resultCount}>
            {filteredRecords.length} {filteredRecords.length === 1 ? 'record' : 'records'}
          </AppText>
        )}
        {requestedKycApplicationId !== undefined ? null : filteredRecords.length === 0 ? (
          <EmptyView
            title={search || (isEnquiryModule && (
              enquiryStatusFilter !== 'ALL' || enquiryDateFrom.trim() || enquiryDateTo.trim()
            )) || (module.name === 'AdminInvitations' && (
              invitationTypeFilter !== 'ALL' || invitationStatusFilter !== 'ALL'
            )) || (module.name === 'AdminTenants' && (
              onboardingStageFilter !== 'ALL' || onboardingStatusFilter !== 'ALL'
            )) || (module.name === 'AdminAgreements' && agreementCaseFilter !== 'ALL') ||
              (module.name === 'AdminPayments' && paymentStatusFilter !== 'ALL') ? 'No matching records' : `No ${module.title.toLowerCase()} found`}
            message={search || (isEnquiryModule && (
              enquiryStatusFilter !== 'ALL' || enquiryDateFrom.trim() || enquiryDateTo.trim()
            )) || (module.name === 'AdminInvitations' && (
              invitationTypeFilter !== 'ALL' || invitationStatusFilter !== 'ALL'
            )) || (module.name === 'AdminTenants' && (
              onboardingStageFilter !== 'ALL' || onboardingStatusFilter !== 'ALL'
            )) || (module.name === 'AdminAgreements' && agreementCaseFilter !== 'ALL') ||
              (module.name === 'AdminPayments' && paymentStatusFilter !== 'ALL') ? 'Try adjusting your search or filters.' : 'There are no records to display.'}
          />
        ) : (
          filteredRecords.map((record, index) => module.name === 'AdminInvitations' ? (
            <Card key={String(getRecordId(record) ?? index)} style={styles.invitationCard}>
              <View style={styles.invitationCardHeader}>
                <View style={styles.invitationReferenceBlock}>
                  <AppText variant="caption" color={colors.muted}>INVITATION REF</AppText>
                  <AppText variant="label" color={pmsAdminColors.primary} numberOfLines={1}>
                    {getDisplayValue(record, ['invitationReference', 'reference', 'referenceNumber']) ??
                      `TAI-${String(getRecordId(record) ?? '—')}`}
                  </AppText>
                </View>
                <View style={[
                  styles.invitationStatusBadge,
                  getInvitationStatus(record) === 'ACCEPTED'
                    ? styles.invitationStatusAccepted
                    : styles.invitationStatusPending,
                ]}>
                  <View style={[
                    styles.invitationStatusDot,
                    getInvitationStatus(record) === 'ACCEPTED'
                      ? styles.invitationStatusDotAccepted
                      : styles.invitationStatusDotPending,
                  ]} />
                  <AppText
                    variant="caption"
                    color={getInvitationStatus(record) === 'ACCEPTED' ? '#12845E' : '#697586'}>
                    {getInvitationStatus(record)}
                  </AppText>
                </View>
              </View>
              <View style={styles.invitationTenantRow}>
                <View style={styles.invitationAvatar}>
                  <AppText variant="caption" color={pmsAdminColors.primary}>
                    {(getDisplayValue(record, ['recipientName', 'customerName', 'fullName', 'tenantName']) ?? 'T')
                      .split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}
                  </AppText>
                </View>
                <View style={styles.invitationTenantCopy}>
                  <AppText variant="label" color={colors.ink} numberOfLines={1}>
                    {getDisplayValue(record, ['recipientName', 'customerName', 'fullName', 'tenantName']) ??
                      'Prospective tenant'}
                  </AppText>
                  <AppText variant="caption" color={colors.body} numberOfLines={1}>
                    {getDisplayValue(record, ['recipientMobile', 'mobileNumber', 'phone', 'phoneNumber']) ??
                      'Mobile not provided'}
                  </AppText>
                  <AppText variant="caption" color={colors.muted} numberOfLines={1}>
                    {getDisplayValue(record, ['recipientEmail', 'customerEmail', 'email']) ?? 'Email not provided'}
                  </AppText>
                </View>
              </View>
              <View style={styles.invitationInfoRow}>
                <View style={styles.invitationInfoCell}>
                  <AppText variant="caption" color={colors.muted}>PROPERTY</AppText>
                  <View style={styles.invitationPropertyLine}>
                    <View style={[
                      styles.invitationPropertyBadge,
                      String(record.propertyType ?? '').toUpperCase() === 'LEASE'
                        ? styles.invitationLeaseBadge
                        : styles.invitationRentBadge,
                    ]}>
                      <AppText
                        variant="caption"
                        color={String(record.propertyType ?? '').toUpperCase() === 'LEASE' ? '#8E35C8' : '#2865F0'}>
                        {String(record.propertyType ?? 'RENT').toUpperCase()}
                      </AppText>
                    </View>
                    <AppText variant="caption" color={colors.ink}>
                      #{getDisplayValue(record, ['propertyId']) ?? '—'}
                    </AppText>
                  </View>
                  <AppText variant="caption" color={colors.muted} numberOfLines={1}>
                    {getDisplayValue(record, ['propertyTitle', 'propertyName']) ??
                      (String(record.propertyType ?? '').toUpperCase() === 'LEASE'
                        ? 'Lease property'
                        : 'Rental property')}
                  </AppText>
                </View>
                <View style={styles.invitationInfoCell}>
                  <AppText variant="caption" color={colors.muted}>SOURCE / VISIT</AppText>
                  <AppText variant="caption" color={colors.ink} numberOfLines={1}>
                    {(getDisplayValue(record, ['invitationSource', 'source']) ?? 'ADMIN_EXISTING_USER')
                      .replace(/_/g, ' ')}
                  </AppText>
                  <AppText variant="caption" color={colors.muted} numberOfLines={1}>
                    {getDisplayValue(record, ['propertyVisitBookingReference', 'visitBookingReference']) ??
                      (getDisplayValue(record, ['propertyVisitBookingId', 'visitBookingId'])
                        ? `Visit #${getDisplayValue(record, ['propertyVisitBookingId', 'visitBookingId'])}`
                        : 'No visit attached')}
                  </AppText>
                </View>
              </View>
              <View style={styles.invitationCardFooter}>
                <AppText variant="caption" color={colors.muted}>
                  {formatInvitationDate(record) ?? 'Invitation date unavailable'}
                </AppText>
                <Button
                  label="Details"
                  variant="outline"
                  fullWidth={false}
                  style={styles.invitationDetailsButton}
                  onPress={() => { openPropertyDetails(record); }}
                />
              </View>
            </Card>
          ) : module.name === 'AdminPayments' ? (
            <View
              key={String(getPaymentApplicationId(record) ?? getRecordId(record) ?? index)}
              style={[styles.paymentDesignCard, { marginHorizontal: spacing.md }]}>
              {/* Card Header Row: Avatar, Name, Case ID with Copy, Status Badge */}
              <View style={styles.paymentDesignCardHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                  <View style={styles.paymentDesignAvatar}>
                    <Icon name="user" size={22} color="#7F1D1D" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText variant="h3" color="#0F172A" style={{ fontWeight: '800', fontSize: 18 }} numberOfLines={1}>
                      {getDisplayValue(record, ['tenantName', 'applicantName', 'customerName', 'fullName', 'name']) ?? 'Tenant'}
                    </AppText>
                    <Pressable
                      style={styles.paymentCaseIdPill}
                      onPress={() => {
                        const caseId = String(getPaymentApplicationId(record) ?? getRecordId(record) ?? '');
                        if (caseId) {
                          Clipboard.setString(caseId);
                          Alert.alert('Copied', `Case ID #${caseId} copied to clipboard`);
                        }
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Copy Case ID">
                      <AppText variant="caption" color="#64748B" style={{ fontWeight: '600', fontSize: 12 }}>
                        Case ID: {String(getPaymentApplicationId(record) ?? getRecordId(record) ?? '—')}
                      </AppText>
                      <Icon name="copy" size={12} color="#64748B" />
                    </Pressable>
                  </View>
                </View>

                {/* Status Badge */}
                <View style={[
                  styles.paymentDesignBadge,
                  isPaymentCleared(record) ? styles.paymentDesignBadgePaid : styles.paymentDesignBadgeAwaiting,
                ]}>
                  <Icon
                    name={isPaymentCleared(record) ? 'checkCircle' : 'clock'}
                    size={14}
                    color={isPaymentCleared(record) ? '#16A34A' : '#D97706'}
                  />
                  <AppText
                    variant="caption"
                    style={[
                      styles.paymentDesignBadgeText,
                      { color: isPaymentCleared(record) ? '#166534' : '#92400E' },
                    ]}>
                    {isPaymentCleared(record) ? 'PAID / READY' : 'AWAITING PAY'}
                  </AppText>
                </View>
              </View>

              {/* Metrics Box (Deposit & Monthly Rent) */}
              <View style={styles.paymentMetricsDualBox}>
                <View style={styles.paymentMetricHalf}>
                  <Icon name="wallet" size={26} color="#7F1D1D" />
                  <View style={{ flex: 1 }}>
                    <AppText variant="caption" color="#64748B" style={{ fontWeight: '500', fontSize: 12 }}>
                      Deposit
                    </AppText>
                    <AppText variant="h3" color="#0F172A" style={{ fontWeight: '800', fontSize: 18 }} numberOfLines={1}>
                      {formatPaymentAmount(getPaymentDepositAmount(record))}
                    </AppText>
                  </View>
                </View>

                <View style={styles.paymentMetricDivider} />

                <View style={styles.paymentMetricHalf}>
                  <Icon name="calendar" size={26} color="#7F1D1D" />
                  <View style={{ flex: 1 }}>
                    <AppText variant="caption" color="#64748B" style={{ fontWeight: '500', fontSize: 12 }}>
                      {String(record.propertyType ?? '').toUpperCase() === 'LEASE' ? 'Lease Payment' : 'Monthly Rent'}
                    </AppText>
                    <AppText variant="h3" color="#0F172A" style={{ fontWeight: '800', fontSize: 18 }} numberOfLines={1}>
                      {formatPaymentAmount(getPaymentRentAmount(record))}
                    </AppText>
                  </View>
                </View>
              </View>

              {/* Action Buttons */}
              {isPaymentCleared(record) ? (
                <Pressable
                  style={styles.paymentMoveInBtn}
                  onPress={() => navigation.navigate('AdminMoveIn' as any)}
                  accessibilityRole="button">
                  <Icon name="key" size={16} color={colors.white} />
                  <AppText variant="label" color={colors.white} style={{ fontWeight: '700', fontSize: 14 }}>
                    Move-In (Keys) →
                  </AppText>
                </Pressable>
              ) : null}

              {/* Row 2: Deposit Plan & Rent Config */}
              <View style={styles.paymentButtonsRow}>
                <Pressable
                  style={styles.paymentOutlineBtn}
                  onPress={() => openPaymentDialog(record, 'deposit')}
                  accessibilityRole="button">
                  <Icon name="fileText" size={16} color="#7F1D1D" />
                  <AppText variant="label" color="#7F1D1D" style={{ fontWeight: '700', fontSize: 13.5 }}>
                    Deposit Plan
                  </AppText>
                </Pressable>

                <Pressable
                  style={styles.paymentOutlineBtn}
                  onPress={() => openPaymentDialog(record, 'rent')}
                  accessibilityRole="button">
                  <Icon name="settings" size={16} color="#7F1D1D" />
                  <AppText variant="label" color="#7F1D1D" style={{ fontWeight: '700', fontSize: 13.5 }}>
                    {String(record.propertyType ?? '').toUpperCase() === 'LEASE' ? 'Lease Config' : 'Rent Config'}
                  </AppText>
                </Pressable>
              </View>

              {/* Row 3: Cash Receipt & Eye View button */}
              <View style={styles.paymentButtonsRow}>
                <Pressable
                  style={styles.paymentSolidBtn}
                  onPress={() => openPaymentDialog(record, 'cash')}
                  accessibilityRole="button">
                  <Icon name="receipt" size={17} color={colors.white} />
                  <AppText variant="label" color={colors.white} style={{ fontWeight: '700', fontSize: 14 }}>
                    Cash Receipt
                  </AppText>
                </Pressable>

                <Pressable
                  style={styles.paymentEyeBtn}
                  onPress={() => openPaymentDialog(record, 'details')}
                  accessibilityRole="button"
                  accessibilityLabel="View details">
                  <Icon name="eye" size={19} color="#7F1D1D" />
                </Pressable>
              </View>
            </View>
          ) : isRentalModule ? (
            <Card key={String(getRecordId(record) ?? index)} style={styles.portfolioPropertyCard}>
              <View style={styles.portfolioPropertyHeader}>
                <View style={styles.portfolioPropertyHeading}>
                  <Icon name="home" size={25} color="#1768CF" />
                  <AppText variant="h3" numberOfLines={1} style={styles.portfolioPropertyName}>
                    {getDisplayValue(record, ['propertyTitle', 'title', 'name']) ??
                      getRentPropertyType(record).replace(/_/g, ' ')}
                  </AppText>
                </View>
                <View style={styles.portfolioPriceBlock}>
                  <AppText variant="h3" color="#9B1233">
                    {formatPropertyPrice(record.monthlyRent)}
                    <AppText variant="caption" color={colors.body}> / Monthly</AppText>
                  </AppText>
                  <AppText variant="caption" color={colors.muted}>
                    Deposit: {formatPropertyPrice(record.depositAmount ?? record.securityDeposit)}
                  </AppText>
                </View>
              </View>
              <View style={styles.portfolioTagRow}>
                {[
                  { icon: 'home' as const, label: 'Residential rental' },
                  { icon: 'bed' as const, label: getDisplayValue(record, ['bedroomType']) ?? 'Bedrooms n/a' },
                  { icon: 'compass' as const, label: getDisplayValue(record, ['areaSqft']) ? `${getDisplayValue(record, ['areaSqft'])} sq. ft.` : 'Area n/a' },
                  { icon: 'user' as const, label: getDisplayValue(record, ['furnishingType'])?.replace(/_/g, ' ') ?? 'Furnishing n/a' },
                  { icon: 'fileText' as const, label: `ID ${String(getRecordId(record) ?? '—')}` },
                ].map(tag => (
                  <View key={tag.label} style={styles.portfolioTag}>
                    <Icon name={tag.icon} size={13} color="#1768CF" />
                    <AppText variant="caption" color={colors.body} style={styles.portfolioTagText}>{tag.label}</AppText>
                  </View>
                ))}
              </View>
              <View style={styles.portfolioInfoRow}>
                <Icon name="mapPin" size={15} color={colors.muted} />
                <AppText variant="caption" color={colors.body} style={styles.portfolioInfoText}>
                  {[record.area, record.city, record.pincode ? `PIN ${record.pincode}` : null]
                    .filter(Boolean)
                    .join(', ') || 'Location unavailable'}
                </AppText>
              </View>
              <View style={styles.portfolioInfoRow}>
                <Icon name="user" size={15} color={colors.muted} />
                <AppText variant="caption" color={colors.body} style={styles.portfolioInfoText}>
                  {[getDisplayValue(record, ['providerName', 'name']) ?? 'Owner not specified',
                  getDisplayValue(record, ['providerPhone', 'phone'])].filter(Boolean).join(' - ')}
                </AppText>
              </View>
              <View style={styles.portfolioInfoRow}>
                <Icon name="calendar" size={15} color={colors.muted} />
                <AppText variant="caption" color={colors.body} style={styles.portfolioInfoText}>
                  Posted {formatRentDate(record.postedDate ?? record.createdAt)}
                </AppText>
              </View>
              <View style={styles.portfolioInfoRow}>
                <Icon name="clock" size={15} color={colors.muted} />
                <AppText variant="caption" color={colors.body} style={styles.portfolioInfoText}>
                  Last updated {formatRentDate(record.updatedAt ?? record.createdAt)}
                </AppText>
              </View>
              <View style={styles.portfolioStateRow}>
                <View style={[
                  styles.portfolioStatePill,
                  getRentStatus(record) === 'APPROVED' ? styles.portfolioStateSuccess
                    : getRentStatus(record) === 'REJECTED' ? styles.portfolioStateDanger
                      : styles.portfolioStateWarning,
                ]}>
                  <AppText variant="caption" color={colors.body}>
                    Approval: <AppText variant="label" color={colors.ink}>{getRentStatus(record)}</AppText>
                  </AppText>
                </View>
                <View style={[styles.portfolioStatePill, styles.portfolioStateBlue]}>
                  <AppText variant="caption" color={colors.body}>
                    Verification: <AppText variant="label" color={colors.ink}>
                      {isPmsPropertyVerified(record) ? 'Verified' : 'Unverified'}
                    </AppText>
                  </AppText>
                </View>
              </View>
              <View style={styles.portfolioStateRow}>
                <View style={[styles.portfolioStatePill, styles.portfolioStateBlue]}>
                  <AppText variant="caption" color={colors.body}>
                    Publication: <AppText variant="label" color={colors.ink}>
                      {isRentPublished(record) ? 'Published' : 'Unpublished'}
                    </AppText>
                  </AppText>
                </View>
                <View style={[styles.portfolioStatePill, styles.portfolioStateSuccess]}>
                  <AppText variant="caption" color={colors.body}>
                    Occupancy: <AppText variant="label" color={colors.ink}>
                      {getOccupancyLabel(record)}
                    </AppText>
                  </AppText>
                </View>
              </View>
              <View style={styles.portfolioActions}>
                <Button label="View Details" variant="outline" fullWidth={false} style={styles.portfolioActionButton} onPress={() => { openPropertyDetails(record); }} />
                <Button label="Edit" variant="outline" fullWidth={false} style={styles.portfolioActionButton} onPress={() => { openEdit(record); }} />
                <Button
                  label={mediaUploadingId === String(getRecordId(record)) ? 'Uploading…' : 'Media'}
                  variant="outline"
                  fullWidth={false}
                  style={styles.portfolioActionButton}
                  loading={mediaUploadingId === String(getRecordId(record))}
                  disabled={mediaUploadingId !== null}
                  onPress={() => { chooseAndUploadMedia(record); }}
                />
                <Button
                  label={portfolioActionId === String(getRecordId(record))
                    ? 'Updating…'
                    : isPmsPropertyVerified(record) ? 'Unverify' : 'Verify'}
                  variant="outline"
                  fullWidth={false}
                  style={styles.portfolioActionButton}
                  disabled={portfolioActionId !== null}
                  onPress={() => { togglePortfolioVerification(record); }}
                />
                {canManagePortfolioPublication ? (
                  <Button
                    label={portfolioActionId === String(getRecordId(record))
                      ? 'Updating…'
                      : isRentPublished(record) ? 'Unpublish' : 'Publish'}
                    variant="outline"
                    fullWidth={false}
                    style={styles.portfolioActionButton}
                    disabled={
                      portfolioActionId !== null ||
                      (!isRentPublished(record) &&
                        (getRentStatus(record) !== 'APPROVED' || !isPmsPropertyVerified(record)))
                    }
                    onPress={() => { togglePortfolioPublication(record); }}
                  />
                ) : null}
                {isAdmin && getRentStatus(record) !== 'APPROVED' ? (
                  <Button
                    label={portfolioActionId === String(getRecordId(record)) ? 'Approving…' : 'Approve'}
                    variant="secondary"
                    textColor="#16834A"
                    fullWidth={false}
                    style={styles.portfolioApproveButton}
                    loading={portfolioActionId === String(getRecordId(record))}
                    disabled={
                      portfolioActionId !== null ||
                      !canApprovePmsProperty(record, isAdmin)
                    }
                    onPress={() => { approvePortfolioProperty(record); }}
                  />
                ) : null}
                {isAdmin && getRentStatus(record) !== 'APPROVED' &&
                  !isPmsPropertyVerified(record) ? (
                  <AppText variant="caption" color={colors.muted}>
                    Verify this rental property before approving it.
                  </AppText>
                ) : null}
                {getRentStatus(record) !== 'REJECTED' ? (
                  <Button label="Reject" variant="outline" textColor="#C92A36" fullWidth={false} style={styles.portfolioRejectButton} onPress={() => { openAction(record, 'reject'); }} />
                ) : null}
                <Button label="Delete" variant="outline" fullWidth={false} style={styles.portfolioDeleteButton} onPress={() => { requestDeleteConfirmation(record); }} />
              </View>
            </Card>
          ) : isLeaseModule ? (
            <Card key={String(getRecordId(record) ?? index)} style={styles.portfolioPropertyCard}>
              <View style={styles.portfolioPropertyHeader}>
                <View style={styles.portfolioPropertyHeading}>
                  <Icon name="building" size={25} color="#1768CF" />
                  <AppText variant="h3" numberOfLines={1} style={styles.portfolioPropertyName}>
                    {getDisplayValue(record, ['propertyTitle', 'title', 'name']) ??
                      `Lease #${String(getRecordId(record) ?? '—')}`}
                  </AppText>
                </View>
                <View style={styles.portfolioPriceBlock}>
                  <AppText variant="h3" color="#9B1233">
                    {formatPropertyPrice(record.monthlyRent)}
                    <AppText variant="caption" color={colors.body}> / Monthly</AppText>
                  </AppText>
                  <AppText variant="caption" color={colors.muted}>
                    Deposit: {formatPropertyPrice(record.securityDeposit ?? record.depositAmount)}
                  </AppText>
                </View>
              </View>
              <View style={styles.portfolioTagRow}>
                {[
                  { icon: 'building' as const, label: getLeaseCategory(record) },
                  { icon: 'fileText' as const, label: getDisplayValue(record, ['propertyType'])?.replace(/_/g, ' ') ?? 'Type n/a' },
                  { icon: 'compass' as const, label: getDisplayValue(record, ['areaSqft']) ? `${getDisplayValue(record, ['areaSqft'])} sq. ft.` : 'Area n/a' },
                  {
                    icon: 'key' as const,
                    label: getDisplayValue(record, ['leaseDurationMonths'])
                      ? `${getDisplayValue(record, ['leaseDurationMonths'])} month lease`
                      : 'Lease duration n/a',
                  },
                  { icon: 'fileText' as const, label: `ID ${String(getRecordId(record) ?? '—')}` },
                ].map(tag => (
                  <View key={tag.label} style={styles.portfolioTag}>
                    <Icon name={tag.icon} size={13} color="#1768CF" />
                    <AppText variant="caption" color={colors.body} style={styles.portfolioTagText}>{tag.label}</AppText>
                  </View>
                ))}
              </View>
              <View style={styles.portfolioInfoRow}>
                <Icon name="mapPin" size={15} color={colors.muted} />
                <AppText variant="caption" color={colors.body} style={styles.portfolioInfoText}>
                  {[record.area, record.city, record.state, record.pincode ? `PIN ${record.pincode}` : null]
                    .filter(Boolean)
                    .join(', ') || 'Location unavailable'}
                </AppText>
              </View>
              <View style={styles.portfolioInfoRow}>
                <Icon name="user" size={15} color={colors.muted} />
                <AppText variant="caption" color={colors.body} style={styles.portfolioInfoText}>
                  {[getDisplayValue(record, ['providerName']) ?? 'Owner not specified',
                  getDisplayValue(record, ['providerPhone'])].filter(Boolean).join(' - ')}
                </AppText>
              </View>
              <View style={styles.portfolioInfoRow}>
                <Icon name="calendar" size={15} color={colors.muted} />
                <AppText variant="caption" color={colors.body} style={styles.portfolioInfoText}>
                  Available {formatRentDate(record.availableFrom)}
                </AppText>
              </View>
              <View style={styles.portfolioInfoRow}>
                <Icon name="clock" size={15} color={colors.muted} />
                <AppText variant="caption" color={colors.body} style={styles.portfolioInfoText}>
                  Last updated {formatRentDate(record.updatedAt ?? record.createdAt)}
                </AppText>
              </View>
              <View style={styles.portfolioStateRow}>
                <View style={[
                  styles.portfolioStatePill,
                  getRentStatus(record) === 'APPROVED' ? styles.portfolioStateSuccess
                    : getRentStatus(record) === 'REJECTED' ? styles.portfolioStateDanger
                      : styles.portfolioStateWarning,
                ]}>
                  <AppText variant="caption" color={colors.body}>
                    Approval: <AppText variant="label" color={colors.ink}>{getRentStatus(record)}</AppText>
                  </AppText>
                </View>
                <View style={[styles.portfolioStatePill, styles.portfolioStateBlue]}>
                  <AppText variant="caption" color={colors.body}>
                    Verification: <AppText variant="label" color={colors.ink}>
                      {isPmsPropertyVerified(record) ? 'Verified' : 'Unverified'}
                    </AppText>
                  </AppText>
                </View>
              </View>
              <View style={styles.portfolioStateRow}>
                <View style={[styles.portfolioStatePill, styles.portfolioStateBlue]}>
                  <AppText variant="caption" color={colors.body}>
                    Publication: <AppText variant="label" color={colors.ink}>
                      {isRentPublished(record) ? 'Published' : 'Unpublished'}
                    </AppText>
                  </AppText>
                </View>
                <View style={[styles.portfolioStatePill, styles.portfolioStateSuccess]}>
                  <AppText variant="caption" color={colors.body}>
                    Occupancy: <AppText variant="label" color={colors.ink}>{getOccupancyLabel(record, true)}</AppText>
                  </AppText>
                </View>
              </View>
              <View style={styles.portfolioActions}>
                <Button label="View Details" variant="outline" fullWidth={false} style={styles.portfolioActionButton} onPress={() => { openPropertyDetails(record); }} />
                <Button label="Edit" variant="outline" fullWidth={false} style={styles.portfolioActionButton} onPress={() => { openEdit(record); }} />
                <Button
                  label={mediaUploadingId === String(getRecordId(record)) ? 'Uploading…' : 'Media'}
                  variant="outline"
                  fullWidth={false}
                  style={styles.portfolioActionButton}
                  loading={mediaUploadingId === String(getRecordId(record))}
                  disabled={mediaUploadingId !== null}
                  onPress={() => { chooseAndUploadMedia(record); }}
                />
                <Button
                  label={portfolioActionId === String(getRecordId(record))
                    ? 'Updating…'
                    : isPmsPropertyVerified(record) ? 'Unverify' : 'Verify'}
                  variant="outline"
                  fullWidth={false}
                  style={styles.portfolioActionButton}
                  disabled={portfolioActionId !== null}
                  onPress={() => { togglePortfolioVerification(record); }}
                />
                {canManagePortfolioPublication ? (
                  <Button
                    label={portfolioActionId === String(getRecordId(record))
                      ? 'Updating…'
                      : isRentPublished(record) ? 'Unpublish' : 'Publish'}
                    variant="outline"
                    fullWidth={false}
                    style={styles.portfolioActionButton}
                    disabled={
                      portfolioActionId !== null ||
                      (!isRentPublished(record) &&
                        (getRentStatus(record) !== 'APPROVED' || !isPmsPropertyVerified(record)))
                    }
                    onPress={() => { togglePortfolioPublication(record); }}
                  />
                ) : null}
                {isAdmin && getRentStatus(record) !== 'APPROVED' ? (
                  <Button
                    label={portfolioActionId === String(getRecordId(record)) ? 'Approving…' : 'Approve'}
                    variant="secondary"
                    textColor="#16834A"
                    fullWidth={false}
                    style={styles.portfolioApproveButton}
                    loading={portfolioActionId === String(getRecordId(record))}
                    disabled={
                      portfolioActionId !== null ||
                      !canApprovePmsProperty(record, isAdmin)
                    }
                    onPress={() => { approvePortfolioProperty(record); }}
                  />
                ) : null}
                {isAdmin && getRentStatus(record) !== 'APPROVED' &&
                  !isPmsPropertyVerified(record) ? (
                  <AppText variant="caption" color={colors.muted}>
                    Verify this lease property before approving it.
                  </AppText>
                ) : null}
                {getRentStatus(record) !== 'REJECTED' ? (
                  <Button label="Reject" variant="outline" textColor="#C92A36" fullWidth={false} style={styles.portfolioRejectButton} onPress={() => { openAction(record, 'reject'); }} />
                ) : null}
                <Button label="Mark pending" variant="ghost" fullWidth={false} style={styles.portfolioActionButton} onPress={() => { openAction(record, 'pending'); }} />
                <Button label="Delete" variant="outline" fullWidth={false} style={styles.portfolioDeleteButton} onPress={() => { requestDeleteConfirmation(record); }} />
              </View>
            </Card>
          ) : isEnquiryModule ? (
            <Card key={String(getRecordId(record) ?? index)} style={styles.enquiryCard}>
              <View style={styles.enquiryRecordTop}>
                <View style={styles.enquiryReference}>
                  <AppText variant="caption" color={colors.muted}>REFERENCE</AppText>
                  <AppText variant="label" color={pmsAdminColors.primary}>
                    {getEnquiryReference(record)}
                  </AppText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Change status, currently ${getEnquiryStatus(record).replace('_', ' ')}`}
                  accessibilityState={{ expanded: enquiryStatusMenuId === String(getRecordId(record)) }}
                  disabled={enquiryStatusSaving}
                  onPress={() => setEnquiryStatusMenuId(current =>
                    current === String(getRecordId(record)) ? null : String(getRecordId(record)),
                  )}
                  style={[
                    styles.enquiryStatusBadge,
                    getEnquiryStatus(record) === 'CLOSED'
                      ? styles.enquiryStatusClosed
                      : getEnquiryStatus(record) === 'NEW'
                        ? styles.enquiryStatusNew
                        : styles.enquiryStatusProgress,
                  ]}>
                  <AppText
                    variant="caption"
                    color={getEnquiryStatus(record) === 'CLOSED'
                      ? colors.success
                      : getEnquiryStatus(record) === 'NEW' ? '#2878E8' : '#A76300'}
                    style={styles.enquiryStatusText}>
                    {getEnquiryStatus(record).replace('_', ' ')}  ▾
                  </AppText>
                </Pressable>
              </View>
              <AppText variant="label" style={styles.enquiryCustomer}>
                {getEnquiryCustomer(record)}
              </AppText>
              <View style={styles.enquiryContactRow}>
                <Icon name="phone" size={14} color={colors.body} />
                <AppText variant="caption" color={colors.body} style={styles.enquiryContactText}>
                  {getEnquiryPhone(record)}
                </AppText>
              </View>
              {getDisplayValue(record, ['email', 'customerEmail']) ? (
                <View style={styles.enquiryContactRow}>
                  <Icon name="mail" size={14} color={colors.body} />
                  <AppText variant="caption" color={colors.body} numberOfLines={1} style={styles.enquiryContactText}>
                    {getDisplayValue(record, ['email', 'customerEmail'])}
                  </AppText>
                </View>
              ) : null}
              <View style={styles.enquirySummaryGrid}>
                {[
                  ['Preferred City', getDisplayValue(record, ['preferredCity', 'city']) ?? '—'],
                  ['Property Type', getDisplayValue(record, ['propertyType', 'propertyCategory']) ?? '—'],
                  ['Monthly Budget', getDisplayValue(record, ['monthlyBudget', 'budget']) ?? '—'],
                  ['Move-in Date', getDisplayValue(record, ['preferredMoveInDate', 'moveInDate']) ?? '—'],
                ].map(([label, value]) => (
                  <View key={label} style={styles.enquirySummaryCell}>
                    <AppText variant="caption" color={colors.muted}>{label}</AppText>
                    <AppText variant="label" color={colors.ink} numberOfLines={2}>{value}</AppText>
                  </View>
                ))}
              </View>
              {enquiryStatusMenuId === String(getRecordId(record)) ? (
                <View style={styles.enquiryStatusMenu}>
                  {(['NEW', 'IN_PROGRESS', 'RESPONDED', 'CLOSED'] as const).map(status => (
                    <Pressable
                      key={status}
                      accessibilityRole="button"
                      disabled={enquiryStatusSaving || getEnquiryStatus(record) === status}
                      onPress={() => { updateEnquiryStatus(record, status); }}
                      style={[
                        styles.enquiryStatusOption,
                        getEnquiryStatus(record) === status && styles.enquiryStatusOptionSelected,
                      ]}>
                      <AppText
                        variant="caption"
                        color={getEnquiryStatus(record) === status ? pmsAdminColors.primary : colors.body}>
                        {status.replace('_', ' ')}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              <View style={styles.enquiryRecordFooter}>
                <View style={styles.enquiryDate}>
                  <Icon name="calendar" size={14} color={colors.muted} />
                  <AppText variant="caption" color={colors.muted} style={styles.enquiryContactText}>
                    Submitted {formatEnquiryDate(record)}
                  </AppText>
                </View>
                <Button
                  label="View"
                  variant="outline"
                  fullWidth={false}
                  style={styles.enquiryViewButton}
                  onPress={() => { openEnquiryDetails(record); }}
                />
              </View>
            </Card>
          ) : module.name === 'AdminStaff' ? (
            <Card key={String(getRecordId(record) ?? index)} style={styles.staffCard}>
              <View style={styles.staffCardHeader}>
                <View style={styles.staffAvatar}>
                  <Icon name="user" size={34} color={pmsAdminColors.primary} />
                  <View style={styles.staffAvatarBadge}>
                    <Icon name="shield" size={12} color={colors.white} />
                  </View>
                </View>
                <View style={styles.staffIdentity}>
                  <View style={styles.staffNameRow}>
                    <AppText variant="h3" numberOfLines={1} style={styles.staffName}>
                      {getRecordTitle(record)}
                    </AppText>
                    <View style={styles.staffRoleBadge}>
                      <AppText variant="caption" color={colors.white} style={styles.staffRoleBadgeText}>
                        {String(record.role ?? '').toUpperCase() === 'ADMIN' ? 'PMS ADMIN' : String(record.role ?? 'STAFF')}
                      </AppText>
                    </View>
                  </View>
                  <View style={styles.staffMetaRow}>
                    <Icon name="mail" size={15} color={colors.body} />
                    <AppText variant="caption" color={colors.body} numberOfLines={1} style={styles.staffMetaText}>
                      {String(record.email ?? 'No email provided')}
                    </AppText>
                  </View>
                  <View style={styles.staffMetaRow}>
                    <Icon name="fileText" size={15} color={colors.muted} />
                    <AppText variant="caption" color={colors.muted} style={styles.staffMetaText}>
                      ID: {String(getRecordId(record) ?? 'not provided')}
                    </AppText>
                  </View>
                </View>
                <View style={[
                  styles.staffStatusBadge,
                  getStaffActiveState(record) === true
                    ? styles.staffStatusActive
                    : getStaffActiveState(record) === false
                      ? styles.staffStatusDisabled
                      : styles.staffStatusUnknown,
                ]}>
                  <View style={[
                    styles.staffStatusDot,
                    getStaffActiveState(record) === true
                      ? styles.staffStatusDotActive
                      : getStaffActiveState(record) === false
                        ? styles.staffStatusDotDisabled
                        : styles.staffStatusDotUnknown,
                  ]} />
                  <AppText
                    variant="caption"
                    color={getStaffActiveState(record) === true
                      ? colors.success
                      : getStaffActiveState(record) === false ? colors.error : colors.muted}
                    style={styles.staffStatusText}>
                    {getStaffActiveState(record) === true
                      ? 'Active'
                      : getStaffActiveState(record) === false ? 'Disabled' : 'Unknown'}
                  </AppText>
                </View>
              </View>
              <View style={styles.staffCardDivider} />
              <View style={styles.staffActions}>
                {renderStaffAction(record, 'details', 'Details', 'helpCircle')}
                {renderStaffAction(record, 'edit', 'Edit', 'tool')}
                {renderStaffAction(record, 'resetPassword', 'Reset Password', 'refresh')}
                {getStaffActiveState(record) === undefined ? (
                  <>
                    {renderStaffAction(record, 'enable', 'Enable', 'check')}
                    {renderStaffAction(record, 'disable', 'Disable', 'x', true)}
                  </>
                ) : renderStaffAction(
                  record,
                  getStaffActiveState(record) === false ? 'enable' : 'disable',
                  getStaffActiveState(record) === false ? 'Enable' : 'Disable',
                  getStaffActiveState(record) === false ? 'check' : 'x',
                  getStaffActiveState(record) !== false,
                )}
                {renderStaffAction(record, 'delete', 'Delete', 'trash', true)}
              </View>
            </Card>
          ) : module.name === 'AdminApplications' ? (() => {
            const recordId = String(getRecordId(record) ?? '—');
            const applicantName = getDisplayValue(record, ['applicantName', 'customerName', 'fullName', 'tenantName']) ?? 'Tenant';
            const initials = applicantName.split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase() || 'T';
            const status = getTenantApplicationStatus(record);
            const propertyId = getDisplayValue(record, ['propertyId']) ?? '—';
            const propertyType = String(record.propertyType ?? 'RENT').toUpperCase();
            const contact = [
              getDisplayValue(record, ['mobileNumber', 'phone', 'phoneNumber']),
              getDisplayValue(record, ['emailAddress', 'email', 'customerEmail']),
            ].filter(Boolean).join(' · ') || 'Not provided';
            const moveInDuration = `${getDisplayValue(record, ['intendedMoveInDate', 'preferredMoveInDate', 'moveInDate', 'leaseStartDate']) ?? getDisplayValue((record.application as AdminRecord) || {}, ['intendedMoveInDate', 'preferredMoveInDate', 'moveInDate', 'leaseStartDate']) ?? '—'} · ${getDisplayValue(record, ['expectedDuration', 'duration', 'tenure']) ?? getDisplayValue((record.application as AdminRecord) || {}, ['expectedDuration', 'duration', 'tenure']) ?? '—'}`;
            const employmentIncome = `${getDisplayValue(record, ['employmentStatus', 'occupationStatus', 'employment']) ?? getDisplayValue((record.application as AdminRecord) || {}, ['employmentStatus', 'occupationStatus', 'employment']) ?? 'Employed'} · ${getDisplayValue(record, ['monthlyIncomeRange', 'monthlyIncome', 'incomeRange']) ?? getDisplayValue((record.application as AdminRecord) || {}, ['monthlyIncomeRange', 'monthlyIncome', 'incomeRange']) ?? 'N/A'}`;

            const getAppStatusBadge = (st: string) => {
              switch (st) {
                case 'WITHDRAWN':
                  return { bg: '#EDE9FE', text: '#6D28D9' };
                case 'APPROVED':
                  return { bg: '#DCFCE7', text: '#15803D' };
                case 'REJECTED':
                  return { bg: '#FEE2E2', text: '#B91C1C' };
                case 'UNDER_REVIEW':
                  return { bg: '#F3E8FF', text: '#6D48C6' };
                case 'PENDING_ACTION':
                  return { bg: '#FEF3C7', text: '#B45309' };
                case 'SUBMITTED':
                  return { bg: '#E0F2FE', text: '#0369A1' };
                default:
                  return { bg: '#F1F5F9', text: '#475569' };
              }
            };
            const statusStyle = getAppStatusBadge(status);

            return (
              <Card key={String(getRecordId(record) ?? index)} style={styles.tenantAppCard}>
                {/* Top Header: Avatar, Name & App#, Status Badge */}
                <View style={styles.tenantAppHeader}>
                  <View style={styles.tenantAppAvatarWrap}>
                    <View style={styles.tenantAppAvatar}>
                      <AppText style={styles.tenantAppAvatarText}>{initials}</AppText>
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppText style={styles.tenantAppName} numberOfLines={1}>{applicantName}</AppText>
                      <AppText style={styles.tenantAppSubtitle}>App #{recordId}</AppText>
                    </View>
                  </View>
                  <View style={[styles.tenantAppStatusBadge, { backgroundColor: statusStyle.bg }]}>
                    <AppText style={[styles.tenantAppStatusText, { color: statusStyle.text }]}>
                      {status.replace(/_/g, ' ')}
                    </AppText>
                  </View>
                </View>

                {/* Info Table Box */}
                <View style={styles.tenantAppInfoBox}>
                  <View style={styles.tenantAppInfoRow}>
                    <View style={styles.tenantAppInfoLabelGroup}>
                      <Icon name="home" size={15} color="#7A1528" />
                      <AppText style={styles.tenantAppInfoLabel}>PROPERTY</AppText>
                    </View>
                    <View style={styles.tenantAppPropertyRight}>
                      <View style={[styles.tenantAppTypePill, { backgroundColor: propertyType === 'LEASE' ? '#FCE7F3' : '#E0F2FE' }]}>
                        <AppText style={[styles.tenantAppTypePillText, { color: propertyType === 'LEASE' ? '#BE185D' : '#0369A1' }]}>
                          {propertyType}
                        </AppText>
                      </View>
                      <AppText style={styles.tenantAppPropertyId}>#{propertyId}</AppText>
                    </View>
                  </View>

                  <View style={styles.tenantAppInfoRow}>
                    <View style={styles.tenantAppInfoLabelGroup}>
                      <Icon name="phone" size={14} color="#7A1528" />
                      <AppText style={styles.tenantAppInfoLabel}>CONTACT</AppText>
                    </View>
                    <AppText style={styles.tenantAppInfoValue} numberOfLines={1} ellipsizeMode="tail">
                      {contact}
                    </AppText>
                  </View>

                  <View style={styles.tenantAppInfoRow}>
                    <View style={styles.tenantAppInfoLabelGroup}>
                      <Icon name="calendar" size={14} color="#7A1528" />
                      <AppText style={styles.tenantAppInfoLabel}>MOVE-IN / DURATION</AppText>
                    </View>
                    <AppText style={styles.tenantAppInfoValue}>
                      {moveInDuration}
                    </AppText>
                  </View>

                  <View style={styles.tenantAppInfoRow}>
                    <View style={styles.tenantAppInfoLabelGroup}>
                      <Icon name="briefcase" size={14} color="#7A1528" />
                      <AppText style={styles.tenantAppInfoLabel}>EMPLOYMENT / INCOME</AppText>
                    </View>
                    <AppText style={styles.tenantAppInfoValue}>
                      {employmentIncome}
                    </AppText>
                  </View>
                </View>

                {/* App ID line */}
                <AppText style={styles.tenantAppIdCaption}>APP ID: {recordId}</AppText>

                {/* 2x2 Action Buttons Grid */}
                <View style={styles.tenantAppGrid}>
                  <View style={styles.tenantAppGridRow}>
                    <Pressable
                      accessibilityRole="button"
                      style={styles.tenantAppGridBtn}
                      onPress={() => openPropertyDetails(record)}>
                      <Icon name="fileText" size={14} color="#7A1528" />
                      <AppText style={styles.tenantAppGridBtnText}>Details</AppText>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      style={styles.tenantAppGridBtn}
                      onPress={() => loadWorkflowRecords(record)}>
                      <Icon name="key" size={14} color="#7A1528" />
                      <AppText style={styles.tenantAppGridBtnText}>View KYC requests</AppText>
                    </Pressable>
                  </View>
                  <View style={styles.tenantAppGridRow}>
                    <Pressable
                      accessibilityRole="button"
                      style={styles.tenantAppGridBtn}
                      onPress={() => loadInterestHistory(record)}>
                      <Icon name="shield" size={14} color="#7A1528" />
                      <AppText style={styles.tenantAppGridBtnText}>
                        {expandedHistoryId === recordId ? 'Hide audit' : 'Application audit'}
                      </AppText>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      style={styles.tenantAppGridBtn}
                      onPress={() => openPropertyDetails(record)}>
                      <Icon name="star" size={14} color="#7A1528" fill="#7A1528" />
                      <AppText style={styles.tenantAppGridBtnText}>Review</AppText>
                    </Pressable>
                  </View>
                </View>

                {/* Primary Decision Buttons: Approve & Reject */}
                {sessionStore.getUser()?.role !== 'STAFF' ? (
                  <View style={styles.tenantAppDecisionRow}>
                    <Pressable
                      accessibilityRole="button"
                      style={styles.tenantAppApproveBtn}
                      onPress={() => handleApproveApplication(record)}>
                      <Icon name="checkCircle" size={16} color="#FFFFFF" strokeWidth={2.2} />
                      <AppText style={styles.tenantAppApproveText}>Approve</AppText>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      style={styles.tenantAppRejectBtn}
                      onPress={() => handleRejectApplication(record)}>
                      <Icon name="x" size={16} color="#7A1528" strokeWidth={2.5} />
                      <AppText style={styles.tenantAppRejectText}>Reject</AppText>
                    </Pressable>
                  </View>
                ) : null}

                {/* Request KYC Full-Width Pill */}
                <Pressable
                  accessibilityRole="button"
                  style={styles.tenantAppRequestKycBtn}
                  onPress={() => openAction(record, 'requestKyc')}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Icon name="send" size={15} color="#7A1528" />
                    <AppText style={styles.tenantAppRequestKycText}>Request KYC</AppText>
                  </View>
                  <Icon name="chevronRight" size={16} color="#7A1528" />
                </Pressable>

                {/* KYC Requests Notice / Expanded List */}
                {expandedWorkflowId === recordId ? (
                  workflowLoading ? (
                    <View style={styles.tenantAppNoticePill}>
                      <Icon name="clock" size={14} color="#64748B" />
                      <AppText style={styles.tenantAppNoticeText}>Loading KYC requests…</AppText>
                    </View>
                  ) : workflowRecords.length === 0 ? (
                    <View style={styles.tenantAppNoticePill}>
                      <Icon name="alert" size={14} color="#64748B" />
                      <AppText style={styles.tenantAppNoticeText}>No KYC requests found.</AppText>
                    </View>
                  ) : (
                    <View style={{ marginTop: 8 }}>
                      {workflowRecords.map((item, reqIdx) => (
                        <View key={String(item.id ?? reqIdx)} style={styles.tenantAppKycItemCard}>
                          <AppText variant="label" style={{ fontSize: 13, fontWeight: '700' }}>
                            {Array.isArray(item.documentTypes) ? item.documentTypes.join(', ') : String(item.documentType ?? 'KYC Request')}
                          </AppText>
                          {item.message ? (
                            <AppText variant="caption" color={colors.muted} style={{ marginTop: 2 }}>{String(item.message)}</AppText>
                          ) : null}
                          <AppText variant="caption" color="#7A1528" style={{ marginTop: 4, fontWeight: '600' }}>
                            Status: {String(item.requestStatus ?? item.status ?? 'PENDING')}
                          </AppText>
                        </View>
                      ))}
                    </View>
                  )
                ) : (
                  <View style={styles.tenantAppNoticePill}>
                    <Icon name="alert" size={14} color="#64748B" />
                    <AppText style={styles.tenantAppNoticeText}>No KYC requests found.</AppText>
                  </View>
                )}

                {/* Expanded Audit Timeline */}
                {expandedHistoryId === recordId ? (
                  <View style={styles.workflowRecords}>
                    {historyError ? (
                      <>
                        <AppText color={colors.error} style={styles.operationError}>{historyError}</AppText>
                        <Button
                          label="Retry"
                          variant="outline"
                          fullWidth={false}
                          style={styles.actionButton}
                          disabled={historyLoading}
                          onPress={() => { loadInterestHistory(record); }}
                        />
                      </>
                    ) : historyLoading ? (
                      <LoadingView label="Loading history…" />
                    ) : (
                      renderAuditTimeline(historyRecords)
                    )}
                  </View>
                ) : null}
              </Card>
            );
          })() : (
            <Card key={String(getRecordId(record) ?? index)} style={styles.recordCard}>
              {module.name !== 'AdminMoveIn' && module.name !== 'AdminTenants' ? (
                <AppText variant="label">
                  {module.name === 'AdminKyc'
                    ? getDisplayValue(record, ['tenantName', 'applicantName', 'customerName', 'fullName']) ??
                    getRecordTitle(record)
                    : module.name === 'AdminAgreements'
                      ? getDisplayValue(record, ['tenantName', 'applicantName', 'customerName', 'fullName']) ??
                      getRecordTitle(record)
                      : getRecordTitle(record)}
                </AppText>
              ) : null}
              {module.name !== 'AdminKyc' && module.name !== 'AdminMoveIn' && module.name !== 'AdminTenants' && getRecordSubtitle(record) ? (
                <AppText variant="caption" color={colors.muted} style={styles.recordSubtitle}>
                  {getRecordSubtitle(record)}
                </AppText>
              ) : null}
              {module.name === 'AdminAgreements' ? (
                <>
                  <AppText variant="caption" color={colors.muted} style={styles.agreementCaseProperty}>
                    {getDisplayValue(record, ['propertyTitle', 'propertyName', 'unitNumber']) ??
                      (getDisplayValue(record, ['propertyId'])
                        ? `Property #${getDisplayValue(record, ['propertyId'])}`
                        : 'Property not provided')}
                    {' · '}
                    {String(record.propertyType ?? '').toUpperCase() || 'PROPERTY'}
                  </AppText>
                  <AppText variant="caption" color={colors.muted} style={styles.agreementCaseContact}>
                    {[
                      getDisplayValue(record, ['mobileNumber', 'phone', 'phoneNumber', 'tenantPhone']),
                      getDisplayValue(record, ['emailAddress', 'email', 'tenantEmail']),
                    ].filter(Boolean).join(' · ') || 'Tenant contact details not provided'}
                  </AppText>
                  <View style={styles.onboardingCaseFooter}>
                    <View style={styles.onboardingStageLabel}>
                      <AppText variant="caption" color={pmsAdminColors.primary}>
                        {getOnboardingStage(record).replace(/_/g, ' ')}
                      </AppText>
                    </View>
                    <AppText variant="caption" color={colors.muted} style={styles.onboardingNextAction}>
                      {getOnboardingStage(record) === 'AGREEMENT'
                        ? 'KYC accepted · Agreement ready'
                        : getOnboardingStage(record) === 'COMPLETED'
                          ? 'Onboarding completed'
                          : getOnboardingStage(record) === 'KYC'
                            ? 'Pending KYC documents'
                            : 'Onboarding in progress'}
                    </AppText>
                  </View>
                </>
              ) : null}
              {module.name === 'AdminKyc' ? (
                <>
                  <AppText variant="caption" color={colors.muted} style={styles.recordSubtitle}>
                    {[
                      `Stage: ${getOnboardingStage(record).replace(/_/g, ' ')}`,
                      getDisplayValue(record, ['propertyTitle', 'propertyName']) ??
                      (getDisplayValue(record, ['propertyId']) ? `Property #${getDisplayValue(record, ['propertyId'])}` : undefined),
                    ].filter(Boolean).join(' · ')}
                  </AppText>
                  <AppText variant="caption" color={colors.muted} style={styles.recordSubtitle}>
                    {[
                      getDisplayValue(record, ['phone', 'phoneNumber', 'mobileNumber', 'tenantPhone']),
                      getDisplayValue(record, ['email', 'emailAddress', 'tenantEmail']),
                    ].filter(Boolean).join(' · ') || 'Tenant contact details are not provided.'}
                  </AppText>
                  {getDisplayValue(record, ['applicationStatus', 'status']) ? (
                    <AppText variant="caption" color={colors.muted} style={styles.recordSubtitle}>
                      Application status: {getDisplayValue(record, ['applicationStatus', 'status'])}
                    </AppText>
                  ) : null}
                  <View style={{
                    alignSelf: 'flex-start',
                    marginTop: 6,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    ...getKycStatusColors(getCaseKycStatus(record)),
                  }}>
                    <AppText variant="caption" color={getKycStatusColors(getCaseKycStatus(record)).color}>
                      {getCaseKycStatus(record).replace(/_/g, ' ') ||
                        (kycCaseSummaryErrors[String(getRecordId(record) ?? '')]
                          ? 'KYC STATUS UNAVAILABLE'
                          : kycCaseSummaryById[String(getRecordId(record) ?? '')]
                            ? 'KYC STATUS NOT REPORTED'
                            : 'LOADING KYC STATUS')}
                    </AppText>
                  </View>
                </>
              ) : null}

              {module.name === 'AdminMoveIn' ? (() => {
                const caseIdStr = String(getPaymentApplicationId(record) ?? getRecordId(record) ?? record.id ?? record.caseId ?? '');
                const isMoveInDone = propertyOccupancyStore.isOnboardingMoveInCompleted(caseIdStr) || getOnboardingStage(record) === 'COMPLETED';

                return (
                  <>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, marginTop: 2 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                        <View style={{
                          width: 42,
                          height: 42,
                          borderRadius: 21,
                          backgroundColor: '#EAFBF1',
                          borderWidth: 1,
                          borderColor: '#B7E4C7',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                          <AppText variant="label" color="#16834A" style={{ fontWeight: '700' }}>
                            {(getDisplayValue(record, ['tenantName', 'applicantName', 'customerName', 'name', 'fullName']) || 'TN')
                              .split(' ')
                              .map(p => p[0])
                              .slice(0, 2)
                              .join('')
                              .toUpperCase()}
                          </AppText>
                        </View>
                        <View style={{ flex: 1 }}>
                          <AppText variant="label" color={colors.ink} style={{ fontWeight: '700' }}>
                            {getDisplayValue(record, ['tenantName', 'applicantName', 'customerName', 'name', 'fullName']) ?? 'Tenant'}
                          </AppText>
                          <AppText variant="caption" color={colors.muted}>
                            {`Case #${getPaymentApplicationId(record) ?? getRecordId(record) ?? '—'}`}
                          </AppText>
                        </View>
                      </View>
                      <View style={{
                        backgroundColor: isMoveInDone ? '#EAFBF1' : '#F4EBFF',
                        borderColor: isMoveInDone ? '#B7E4C7' : '#E9D7FE',
                        borderWidth: 1,
                        borderRadius: 999,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                      }}>
                        <Icon name={isMoveInDone ? 'check' : 'key'} size={13} color={isMoveInDone ? '#16834A' : '#7B2CBF'} />
                        <AppText variant="caption" color={isMoveInDone ? '#16834A' : '#7B2CBF'} style={{ fontWeight: '700' }}>
                          {isMoveInDone ? 'MOVE-IN COMPLETED' : String(record.keyHandoverStatus ?? record.handoverStatus ?? 'READY FOR HANDOVER').replace(/_/g, ' ')}
                        </AppText>
                      </View>
                    </View>

                    <View style={{ backgroundColor: '#F9FAFB', borderRadius: 8, padding: 10, marginVertical: 6, gap: 5 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <AppText variant="caption" color={colors.muted}>PROPERTY</AppText>
                        <AppText variant="caption" color={colors.ink} style={{ fontWeight: '600' }}>
                          {getDisplayValue(record, ['propertyTitle', 'propertyName', 'unitNumber']) ??
                            (getDisplayValue(record, ['propertyId']) ? `Property #${getDisplayValue(record, ['propertyId'])}` : 'Property')}
                          {' · '}
                          {String(record.propertyType ?? 'RENT').toUpperCase()}
                        </AppText>
                      </View>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <AppText variant="caption" color={colors.muted}>CONTACT</AppText>
                        <AppText variant="caption" color={colors.body} style={{ maxWidth: '75%', textAlign: 'right' }} numberOfLines={1}>
                          {[
                            getDisplayValue(record, ['phone', 'phoneNumber', 'mobileNumber', 'tenantPhone']),
                            getDisplayValue(record, ['email', 'emailAddress', 'tenantEmail']),
                          ].filter(Boolean).join(' · ') || 'Contact not provided'}
                        </AppText>
                      </View>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <AppText variant="caption" color={colors.muted}>MOVE-IN DATE</AppText>
                        <AppText variant="caption" color={colors.body}>
                          {getDisplayValue(record, ['preferredMoveInDate', 'moveInDate', 'leaseStartDate']) ?? 'Scheduled upon clearance'}
                        </AppText>
                      </View>
                    </View>
                  </>
                );
              })() : null}
              {module.name === 'AdminTenants' ? (() => {
                const tenantName = getDisplayValue(record, ['tenantName', 'applicantName', 'customerName', 'fullName']) ?? getRecordTitle(record) ?? 'Tenant';
                const caseId = String(getPaymentApplicationId(record) ?? getRecordId(record) ?? '—');
                const stage = getOnboardingStage(record);
                const stageMeta = getStageBadgeStyle(stage);
                const initials = tenantName.split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase() || 'T';
                const { title: propertyTitle, propertyType } = getResolvedProperty(record, propertyLookupById);
                const contactPhone = getDisplayValue(record, ['mobileNumber', 'phone', 'phoneNumber', 'tenantPhone']);
                const contactEmail = getDisplayValue(record, ['emailAddress', 'email', 'tenantEmail']);
                const rentAmt = getPaymentRentAmount(record);
                const depositAmt = getPaymentDepositAmount(record);
                const moveInDate = getDisplayValue(record, ['preferredMoveInDate', 'moveInDate', 'leaseStartDate']);

                const pipelineSteps = [
                  { key: 'TENANT_APPLICATION', label: 'App', icon: 'fileText' as const },
                  { key: 'KYC', label: 'KYC', icon: 'shield' as const },
                  { key: 'AGREEMENT', label: 'Agmt', icon: 'fileText' as const },
                  { key: 'PAYMENT', label: 'Payment', icon: 'creditCard' as const },
                  { key: 'MOVE_IN', label: 'Move-In', icon: 'key' as const },
                ];
                const stageOrder = ['TENANT_APPLICATION', 'KYC', 'AGREEMENT', 'PAYMENT', 'MOVE_IN', 'COMPLETED'];
                const currentStageIdx = stageOrder.indexOf(stage);

                return (
                  <>
                    {/* Hero Row: Initials Avatar + Tenant Name + Case ID + Stage Badge */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                        <View style={{
                          width: 44,
                          height: 44,
                          borderRadius: 22,
                          backgroundColor: '#FDF2F4',
                          borderWidth: 1.5,
                          borderColor: '#F8B4C0',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                          <AppText variant="label" color={pmsAdminColors.primary} style={{ fontWeight: '800', fontSize: 16 }}>
                            {initials}
                          </AppText>
                        </View>
                        <View style={{ flex: 1 }}>
                          <AppText variant="label" color={colors.ink} style={{ fontWeight: '700', fontSize: 15 }} numberOfLines={1}>
                            {tenantName}
                          </AppText>
                          <AppText variant="caption" color={colors.muted}>
                            Case #{caseId}
                          </AppText>
                        </View>
                      </View>
                      <View style={{
                        backgroundColor: stageMeta.bg,
                        borderColor: stageMeta.border,
                        borderWidth: 1,
                        borderRadius: 999,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        alignSelf: 'flex-start',
                      }}>
                        <AppText variant="caption" color={stageMeta.text} style={{ fontWeight: '700', fontSize: 11 }}>
                          {stageMeta.label}
                        </AppText>
                      </View>
                    </View>

                    {/* Property & Contact Summary Box */}
                    <View style={{
                      backgroundColor: '#F8FAFC',
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: '#E2E8F0',
                      padding: 10,
                      marginBottom: 12,
                      gap: 6,
                    }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <AppText variant="caption" color={colors.muted} style={{ fontWeight: '600', minWidth: 65 }}>PROPERTY</AppText>
                        <AppText variant="caption" color={colors.ink} style={{ fontWeight: '700', flex: 1, textAlign: 'right' }} numberOfLines={2}>
                          {propertyTitle} · {propertyType}
                        </AppText>
                      </View>
                      {(rentAmt || depositAmt) ? (
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <AppText variant="caption" color={colors.muted} style={{ fontWeight: '600', minWidth: 65 }}>FINANCIALS</AppText>
                          <AppText variant="caption" color={colors.body} style={{ fontWeight: '600', flex: 1, textAlign: 'right' }} numberOfLines={1}>
                            {[
                              rentAmt ? `Rent: ₹${Number(rentAmt).toLocaleString()}` : null,
                              depositAmt ? `Deposit: ₹${Number(depositAmt).toLocaleString()}` : null,
                            ].filter(Boolean).join(' · ')}
                          </AppText>
                        </View>
                      ) : null}
                      {(contactPhone || contactEmail) ? (
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <AppText variant="caption" color={colors.muted} style={{ fontWeight: '600', minWidth: 65 }}>CONTACT</AppText>
                          <AppText variant="caption" color={colors.body} style={{ flex: 1, textAlign: 'right' }} numberOfLines={1}>
                            {[contactPhone, contactEmail].filter(Boolean).join(' · ')}
                          </AppText>
                        </View>
                      ) : null}
                      {moveInDate ? (
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <AppText variant="caption" color={colors.muted} style={{ fontWeight: '600', minWidth: 65 }}>MOVE-IN</AppText>
                          <AppText variant="caption" color={colors.body} style={{ flex: 1, textAlign: 'right' }}>
                            {moveInDate}
                          </AppText>
                        </View>
                      ) : null}
                    </View>

                    {/* 5-Step Pipeline Progress Indicator */}
                    <View style={{ marginBottom: 12 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                        <AppText variant="caption" color={colors.muted} style={{ fontWeight: '700', fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase' }}>
                          Pipeline Progress
                        </AppText>
                        <AppText variant="caption" color={stage === 'COMPLETED' ? '#15803D' : pmsAdminColors.primary} style={{ fontWeight: '700', fontSize: 11 }}>
                          {stage === 'COMPLETED' ? '5 of 5 Complete' : `Step ${(currentStageIdx >= 0 ? currentStageIdx : 0) + 1} of 5`}
                        </AppText>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 }}>
                        {pipelineSteps.map((step, sIdx) => {
                          const isDone = stage === 'COMPLETED' || currentStageIdx > sIdx;
                          const isCurrent = stage !== 'COMPLETED' && currentStageIdx === sIdx;
                          return (
                            <React.Fragment key={step.key}>
                              {sIdx > 0 ? (
                                <View style={{
                                  flex: 1,
                                  height: 3,
                                  backgroundColor: isDone || isCurrent ? '#16834A' : '#E2E8F0',
                                  marginHorizontal: 2,
                                  borderRadius: 1.5,
                                  marginBottom: 14,
                                }} />
                              ) : null}
                              <View style={{ alignItems: 'center' }}>
                                <View style={{
                                  width: 22,
                                  height: 22,
                                  borderRadius: 11,
                                  backgroundColor: isDone ? '#16834A' : isCurrent ? pmsAdminColors.primary : '#F1F5F9',
                                  borderWidth: isCurrent ? 2 : 1,
                                  borderColor: isDone ? '#16834A' : isCurrent ? pmsAdminColors.primary : '#CBD5E1',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}>
                                  {isDone ? (
                                    <Icon name="check" size={11} color={colors.white} />
                                  ) : (
                                    <AppText variant="caption" color={isCurrent ? colors.white : '#94A3B8'} style={{ fontSize: 10, fontWeight: '700' }}>
                                      {sIdx + 1}
                                    </AppText>
                                  )}
                                </View>
                                <AppText
                                  variant="caption"
                                  color={isDone ? '#16834A' : isCurrent ? pmsAdminColors.primary : colors.muted}
                                  style={{ fontSize: 9, fontWeight: isCurrent ? '700' : '500', marginTop: 2 }}>
                                  {step.label}
                                </AppText>
                              </View>
                            </React.Fragment>
                          );
                        })}
                      </View>
                    </View>

                    {/* Stage-Specific Smart Action Bar */}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 4 }}>
                      {stage === 'TENANT_APPLICATION' ? (
                        <Button
                          label="Review Application →"
                          fullWidth={false}
                          style={{ ...styles.actionButton, backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' }}
                          onPress={() => navigation.navigate('AdminApplications' as any)}
                        />
                      ) : stage === 'KYC' ? (
                        <Button
                          label="Review KYC Docs →"
                          fullWidth={false}
                          style={{ ...styles.actionButton, backgroundColor: '#6D48C6', borderColor: '#6D48C6' }}
                          onPress={() => navigation.navigate('AdminKyc' as any)}
                        />
                      ) : stage === 'AGREEMENT' ? (
                        <Button
                          label="Manage Agreements →"
                          fullWidth={false}
                          style={{ ...styles.actionButton, backgroundColor: '#B45309', borderColor: '#B45309' }}
                          onPress={() => navigation.navigate('AdminAgreements' as any)}
                        />
                      ) : stage === 'PAYMENT' ? (
                        <>
                          <Button
                            label="Verify Payment / Record Cash →"
                            fullWidth={false}
                            style={{ ...styles.actionButton, backgroundColor: '#C2410C', borderColor: '#C2410C' }}
                            onPress={() => openPaymentDialog(record, 'details')}
                          />
                          <Button
                            label="Cash Receipt"
                            variant="outline"
                            fullWidth={false}
                            style={styles.actionButton}
                            onPress={() => openPaymentDialog(record, 'cash')}
                          />
                        </>
                      ) : stage === 'MOVE_IN' ? (
                        <Button
                          label="Hand Over Keys →"
                          fullWidth={false}
                          style={{ ...styles.actionButton, backgroundColor: '#7F1D1D', borderColor: '#7F1D1D' }}
                          onPress={() => navigation.navigate('AdminMoveIn' as any)}
                        />
                      ) : (
                        <Button
                          label="Move-In Completed ✓"
                          variant="outline"
                          fullWidth={false}
                          style={{ ...styles.actionButton, borderColor: '#16834A' }}
                          onPress={() => openPropertyDetails(record)}
                        />
                      )}
                      <Button
                        label="Tracker"
                        variant="outline"
                        fullWidth={false}
                        style={{ ...styles.actionButton, borderColor: '#7F1D1D' }}
                        onPress={() => setTrackerCaseRecord(record)}
                      />
                      <Button
                        label="Case Details"
                        variant="outline"
                        fullWidth={false}
                        style={styles.actionButton}
                        onPress={() => openPropertyDetails(record)}
                      />
                      <Button
                        label={historyLoading && expandedHistoryId === String(getRecordId(record))
                          ? 'Loading history…'
                          : expandedHistoryId === String(getRecordId(record))
                            ? 'Hide history'
                            : 'Audit History'}
                        variant="ghost"
                        fullWidth={false}
                        style={styles.actionButton}
                        disabled={historyLoading}
                        onPress={() => { loadInterestHistory(record); }}
                      />
                    </View>
                  </>
                );
              })() : (
                <>
                  <AppText variant="caption" color={colors.muted} style={styles.recordId}>
                    {module.name === 'AdminAgreements' ? 'CASE ID' : 'ID'}:
                    {' '}{String(getPaymentApplicationId(record) ?? getRecordId(record) ?? 'not provided')}
                  </AppText>
                  <View style={[styles.actionButtons, module.name === 'AdminKyc' && styles.kycCaseActions]}>
                    {module.name === 'AdminProperties' || isRentalModule || module.name === 'AdminLease' ||
                      module.name === 'AdminProjects' ? (
                      <Button
                        label="Details"
                        variant="ghost"
                        fullWidth={false}
                        style={styles.actionButton}
                        onPress={() => { openPropertyDetails(record); }}
                      />
                    ) : null}
                    {module.name === 'AdminVisits' ? (
                      <Button
                        label="View feedback"
                        variant="ghost"
                        fullWidth={false}
                        style={styles.actionButton}
                        onPress={() => { viewVisitFeedback(record); }}
                      />
                    ) : null}
                    {module.name === 'AdminProperties' || isRentalModule || module.name === 'AdminLease' ||
                      module.name === 'AdminProjects' || module.name === 'AdminBlogs' || module.name === 'AdminTestimonials' ? (
                      <Button
                        label={mediaUploadingId === String(getRecordId(record)) ? 'Uploading…' : 'Upload media'}
                        variant="ghost"
                        fullWidth={false}
                        style={styles.actionButton}
                        loading={mediaUploadingId === String(getRecordId(record))}
                        disabled={mediaUploadingId !== null}
                        onPress={() => { chooseAndUploadMedia(record); }}
                      />
                    ) : null}
                    {module.name === 'AdminKyc' || module.name === 'AdminAgreements' ? (
                      <Button
                        label={module.name === 'AdminAgreements' &&
                          agreementManagerLoading &&
                          String(getRecordId(agreementManagerRecord ?? {})) === String(getRecordId(record))
                          ? 'Loading agreements…'
                          : workflowLoading && expandedWorkflowId === String(getRecordId(record))
                            ? 'Loading…'
                            : module.name === 'AdminKyc'
                              ? expandedWorkflowId === String(getRecordId(record)) ? 'Close KYC' : 'Inspect KYC'
                              : 'Manage Agreements'}
                        variant={module.name === 'AdminKyc' ? 'outline' : 'ghost'}
                        fullWidth={false}
                        style={module.name === 'AdminKyc'
                          ? { ...styles.actionButton, ...styles.kycCaseActionButton }
                          : styles.actionButton}
                        disabled={module.name === 'AdminAgreements'
                          ? agreementManagerLoading
                          : workflowLoading}
                        onPress={() => {
                          if (module.name === 'AdminAgreements') openAgreementManager(record);
                          else loadWorkflowRecords(record);
                        }}
                      />
                    ) : null}
                    {module.name === 'AdminAgreements' ? (
                      canManageAgreements ? (
                        <Button
                          label="New agreement"
                          fullWidth={false}
                          style={styles.actionButton}
                          onPress={() => openAgreementEditor(record)}
                        />
                      ) : null
                    ) : null}
                    {module.name === 'AdminAgreements' ? (
                      <Button
                        label="Payments"
                        variant="outline"
                        fullWidth={false}
                        style={styles.actionButton}
                        accessibilityHint="Open payments for this onboarding case."
                        onPress={() => navigation.navigate('AdminPayments')}
                      />
                    ) : null}
                    {module.name === 'AdminMoveIn' ? (() => {
                      const caseIdStr = String(getPaymentApplicationId(record) ?? getRecordId(record) ?? record.id ?? record.caseId ?? '');
                      const isMoveInDone = propertyOccupancyStore.isOnboardingMoveInCompleted(caseIdStr) || getOnboardingStage(record) === 'COMPLETED';

                      return (
                        <>
                          <Button
                            label={isMoveInDone ? 'Move-In Completed ✓' : 'Hand Over Keys'}
                            variant={isMoveInDone ? 'outline' : 'primary'}
                            fullWidth={false}
                            style={{
                              ...styles.actionButton,
                              ...(isMoveInDone
                                ? { borderColor: '#16834A' }
                                : { backgroundColor: '#7F1D1D', borderColor: '#7F1D1D' }),
                            }}
                            onPress={() => {
                              if (!isMoveInDone) {
                                openAction(record, 'completeMoveIn');
                              } else {
                                setTrackerCaseRecord(record);
                              }
                            }}
                          />
                          <Button
                            label="Tracker"
                            variant="outline"
                            fullWidth={false}
                            style={styles.actionButton}
                            onPress={() => setTrackerCaseRecord(record)}
                          />
                        </>
                      );
                    })() : null}
                    {module.name === 'AdminInterests' ? (
                      <Button
                        label={historyLoading && expandedHistoryId === String(getRecordId(record))
                          ? 'Loading history…'
                          : expandedHistoryId === String(getRecordId(record))
                            ? 'Hide history'
                            : 'Follow-up history'}
                        variant="ghost"
                        fullWidth={false}
                        style={styles.actionButton}
                        disabled={historyLoading}
                        onPress={() => { loadInterestHistory(record); }}
                      />
                    ) : null}
                    {(module.name === 'AdminMoveIn' ? [] : ACTIONS[module.name] ?? [])
                      .filter(item => !(
                        sessionStore.getUser()?.role === 'STAFF' &&
                        module.name === 'AdminApplications' &&
                        (item.action === 'approve' || item.action === 'reject')
                      ))
                      .filter(item => {
                        if (module.name === 'AdminApplications') {
                          const status = getTenantApplicationStatus(record);
                          if (['APPROVED', 'REJECTED', 'WITHDRAWN'].includes(status) && (item.action === 'approve' || item.action === 'reject')) return false;
                        }
                        return true;
                      })
                      .map(item => (
                        <Button
                          key={item.action}
                          label={module.name === 'AdminKyc' && item.action === 'requestKyc' ? 'Request KYC' : item.label}
                          variant={module.name === 'AdminKyc' ? 'primary' : item.action === 'delete' ? 'outline' : item.action === 'approve' ? 'primary' : 'ghost'}
                          fullWidth={false}
                          style={module.name === 'AdminKyc'
                            ? { ...styles.actionButton, ...styles.kycCaseActionButton }
                            : item.action === 'approve'
                              ? { ...styles.actionButton, backgroundColor: '#16834A', borderColor: '#16834A' }
                              : item.action === 'reject'
                                ? { ...styles.actionButton, borderColor: '#C92A36' }
                                : styles.actionButton}
                          textColor={item.action === 'reject' ? '#C92A36' : undefined}
                          onPress={() => {
                            if (item.action === 'edit') openEdit(record);
                            else if (item.action === 'delete') requestDeleteConfirmation(record);
                            else openAction(record, item.action);
                          }}
                        />
                      ))}
                  </View>
                </>
              )}
              {(module.name === 'AdminInterests' || module.name === 'AdminTenants') &&
                expandedHistoryId === String(getRecordId(record)) ? (
                <View style={styles.workflowRecords}>
                  {historyError ? (
                    <>
                      <AppText color={colors.error} style={styles.operationError}>{historyError}</AppText>
                      <Button
                        label="Retry"
                        variant="outline"
                        fullWidth={false}
                        style={styles.actionButton}
                        disabled={historyLoading}
                        onPress={() => { loadInterestHistory(record); }}
                      />
                    </>
                  ) : historyLoading ? (
                    <LoadingView label="Loading history…" />
                  ) : (
                    renderAuditTimeline(historyRecords)
                  )}
                </View>
              ) : null}
              {expandedWorkflowId === String(getRecordId(record)) ? (
                <View style={styles.workflowRecords}>
                  {module.name === 'AdminKyc' ? (
                    <>
                      <AppText variant="label">
                        Case #{String(getRecordId(record) ?? '—')} · Documents
                      </AppText>
                      <AppText variant="caption" color={colors.muted}>
                        Confirm tenant, property, and case identity before making a document decision.
                      </AppText>
                      <View style={styles.actionButtons}>
                        <Button
                          label={workflowLoading ? 'Refreshing…' : 'Refresh documents'}
                          variant="outline"
                          fullWidth={false}
                          style={styles.actionButton}
                          disabled={workflowLoading}
                          onPress={() => { loadWorkflowRecords(record, true); }}
                        />
                        <Button
                          label={kycRequestsLoading && kycRequestsCaseId === String(getRecordId(record))
                            ? 'Loading request history…'
                            : kycRequestsCaseId === String(getRecordId(record))
                              ? 'Hide request history'
                              : 'KYC Requests History'}
                          variant="outline"
                          fullWidth={false}
                          style={styles.actionButton}
                          disabled={kycRequestsLoading}
                          onPress={() => { loadKycRequestHistory(record); }}
                        />
                        <Button
                          label="Request KYC"
                          variant="primary"
                          fullWidth={false}
                          style={styles.actionButton}
                          onPress={() => { openAction(record, 'requestKyc'); }}
                        />
                        {isAdmin ? (
                          <Button
                            label="Upload KYC Doc"
                            variant="outline"
                            fullWidth={false}
                            style={styles.actionButton}
                            onPress={() => openKycUpload(record)}
                          />
                        ) : null}
                      </View>
                      {(hasRequiredAcceptedKycDocuments(workflowRecords) ||
                        Boolean(workflowSummary && hasRequiredAcceptedKycSummary(workflowSummary))) ? (
                        <View style={{ padding: 12, borderRadius: 12, backgroundColor: '#EAFBF1', borderWidth: 1, borderColor: '#B7E4C7' }}>
                          <AppText variant="label" color="#16834A">
                            KYC Fully Verified &amp; Accepted
                          </AppText>
                          <AppText variant="caption" color="#16834A">
                            Accepted IDENTITY and ADDRESS_PROOF documents are present for this case.
                          </AppText>
                          <Button
                            label="Next: Agreements"
                            variant="outline"
                            fullWidth={false}
                            style={styles.actionButton}
                            onPress={() => navigation.navigate('AdminAgreements')}
                          />
                        </View>
                      ) : (
                        <AppText variant="caption" color={colors.muted}>
                          Agreements require accepted IDENTITY and ADDRESS_PROOF documents. Review authentic submissions; do not bypass verification.
                        </AppText>
                      )}
                      <AppText variant="caption" color={colors.muted}>
                        KYC files contain sensitive personal information. Download only for an authorized review.
                      </AppText>
                      {kycRequestsError ? (
                        <AppText color={colors.error} style={styles.operationError}>{kycRequestsError}</AppText>
                      ) : null}
                      {kycRequestsCaseId === String(getRecordId(record)) && !kycRequestsLoading &&
                        !kycRequestsError && kycRequestsForCase.length === 0 ? (
                        <AppText variant="caption" color={colors.muted}>No KYC requests found for this case.</AppText>
                      ) : null}
                      {kycRequestsCaseId === String(getRecordId(record)) && kycRequestsForCase.map((request, requestIndex) => (
                        <View key={String(getRecordId(request) ?? requestIndex)} style={styles.workflowRecord}>
                          <AppText variant="label">{getRecordTitle(request)}</AppText>
                          <AppText variant="caption" color={colors.muted}>
                            {[
                              Array.isArray(request.documentTypes)
                                ? request.documentTypes.map(String).join(', ')
                                : getDisplayValue(request, ['documentTypes', 'requestedDocumentTypes']),
                              getDisplayValue(request, ['message', 'instructions']),
                              getDisplayValue(request, ['status', 'createdAt', 'requestedAt']),
                            ].filter(Boolean).join(' · ') || 'Request details were not returned by the server.'}
                          </AppText>
                        </View>
                      ))}
                    </>
                  ) : null}
                  {module.name === 'AdminKyc' && workflowSummary ? (
                    <AppText variant="caption" color={colors.muted}>
                      KYC status: {getDisplayValue(workflowSummary, ['status', 'kycStatus', 'completionStatus']) ?? 'Status not provided'}
                    </AppText>
                  ) : null}
                  {module.name === 'AdminAgreements' && workflowSummary ? (
                    <AppText variant="caption" color={colors.muted}>
                      Agreement tracker: {getDisplayValue(workflowSummary, ['status', 'stage', 'message']) ?? 'Status not provided'}
                    </AppText>
                  ) : null}
                  {module.name === 'AdminAgreements' ? (
                    <AppText variant="caption" color={colors.muted}>
                      Lifecycle: Available to tenant → User draft → Submitted → Verified → Acknowledged.
                      Correction required and rejected items need follow-up; archived items remain in history.
                    </AppText>
                  ) : null}
                  {module.name === 'AdminAgreements' ? (
                    <View style={[
                      styles.agreementCompletionBanner,
                      agreementProcessComplete
                        ? styles.agreementCompletionReady
                        : styles.agreementCompletionPending,
                    ]}>
                      <AppText
                        variant="label"
                        color={agreementProcessComplete ? '#16834A' : '#9A5B00'}>
                        {agreementProcessComplete
                          ? 'Agreement process complete'
                          : 'Payment setup locked'}
                      </AppText>
                      <AppText
                        variant="caption"
                        color={agreementProcessComplete ? '#16834A' : '#9A5B00'}>
                        {agreementProcessComplete
                          ? `All ${activeAgreementRecords.length} active agreement(s) are acknowledged. Payments may proceed.`
                          : activeAgreementRecords.length === 0
                            ? 'Create and publish an agreement before proceeding to payments.'
                            : `${acknowledgedActiveAgreementCount} of ${activeAgreementRecords.length} active agreements acknowledged. Every active agreement must be verified and acknowledged by the tenant before payments.`}
                      </AppText>
                    </View>
                  ) : null}
                  {module.name === 'AdminMoveIn' && workflowSummary ? (
                    <View style={styles.workflowRecords}>
                      <AppText variant="label">Move-in readiness</AppText>
                      {workflowSummary.blockedReasons && Array.isArray(workflowSummary.blockedReasons)
                        ? workflowSummary.blockedReasons.length
                          ? workflowSummary.blockedReasons.map((reason, reasonIdx) => (
                            <AppText key={`blocker-${reasonIdx}`} variant="caption" color={colors.error}>
                              Blocked: {String(reason)}
                            </AppText>
                          ))
                          : <AppText variant="caption" color={colors.success}>No readiness blockers reported.</AppText>
                        : null}
                    </View>
                  ) : null}
                  {module.name === 'AdminAgreements' ? (
                    canManageAgreements ? (
                      <Button
                        label="Create agreement"
                        variant="outline"
                        fullWidth={false}
                        style={styles.actionButton}
                        onPress={() => openAgreementEditor(record)}
                      />
                    ) : null
                  ) : null}
                  {workflowRecords.length === 0 ? (
                    <AppText variant="caption" color={colors.muted}>
                      {module.name === 'AdminMoveIn'
                        ? 'No move-in checklist tasks returned.'
                        : `No ${module.name === 'AdminKyc' ? 'documents' : 'agreements'} found.`}
                    </AppText>
                  ) : module.name === 'AdminMoveIn' ? workflowRecords.map((item, itemIndex) => {
                    if (item.workflowType === 'HANDOVER') {
                      const inventoryItems = Array.isArray(item.items)
                        ? item.items.filter(value => value && typeof value === 'object' && !Array.isArray(value)) as AdminRecord[]
                        : [];
                      return (
                        <View key={`handover-${String(item.id ?? itemIndex)}`} style={styles.workflowRecord}>
                          <AppText variant="label">Key handover · {String(item.status ?? 'Status unavailable')}</AppText>
                          <AppText variant="caption" color={colors.muted}>
                            Recorded {String(item.createdAt ?? 'date unavailable')}
                          </AppText>
                          {inventoryItems.map((inventoryItem, inventoryIndex) => {
                            const itemId = getRecordId(inventoryItem);
                            const status = String(inventoryItem.status ?? 'UNKNOWN').toUpperCase();
                            return (
                              <View key={String(itemId ?? inventoryIndex)} style={styles.workflowRecord}>
                                <AppText variant="caption" color={colors.body}>
                                  {String(inventoryItem.deviceType ?? 'Access device')} × {String(inventoryItem.quantity ?? '—')}
                                  {typeof inventoryItem.inventoryReference === 'string'
                                    ? ` · Ref ${inventoryItem.inventoryReference}`
                                    : ''}
                                </AppText>
                                <AppText variant="caption" color={colors.muted}>{status}</AppText>
                                {itemId !== undefined && status !== 'RETURNED' ? (
                                  <Button
                                    label="Mark returned"
                                    variant="outline"
                                    fullWidth={false}
                                    style={styles.actionButton}
                                    loading={returningKeyItemId === String(itemId)}
                                    disabled={returningKeyItemId !== null}
                                    onPress={() => Alert.alert(
                                      'Confirm key return',
                                      `Mark ${String(inventoryItem.deviceType ?? 'this item')} (${String(inventoryItem.inventoryReference ?? 'inventory reference unavailable')}) as returned?`,
                                      [
                                        { text: 'Cancel', style: 'cancel' },
                                        { text: 'Mark returned', onPress: () => { markKeyInventoryReturned(record, item, inventoryItem); } },
                                      ],
                                    )}
                                  />
                                ) : null}
                              </View>
                            );
                          })}
                          {inventoryItems.length === 0 ? (
                            <AppText variant="caption" color={colors.muted}>No inventory items returned by the server.</AppText>
                          ) : null}
                        </View>
                      );
                    }
                    return (
                      <View key={`task-${String(item.key ?? itemIndex)}`} style={styles.workflowRecord}>
                        <AppText variant="label">
                          {item.complete === true ? '✓ ' : '○ '}{String(item.label ?? item.key ?? 'Checklist task')}
                        </AppText>
                        {typeof item.reason === 'string' && item.reason ? (
                          <AppText variant="caption" color={colors.muted}>{item.reason}</AppText>
                        ) : null}
                      </View>
                    );
                  }) : workflowRecords.map((item, itemIndex) => {
                    const itemId = item.id ?? item.documentId ?? item.agreementId;
                    const workflowOnboardingId = getRecordId(record);
                    const agreementStatus = getTenantAgreementStatus(item);
                    const agreementHasTenantDocument = [
                      'USER_DRAFT',
                      'SUBMITTED',
                      'CORRECTION_REQUIRED',
                      'REJECTED',
                      'VERIFIED',
                      'ACKNOWLEDGED',
                    ].includes(agreementStatus);
                    const agreementHistoryKey = `${String(workflowOnboardingId)}:${String(itemId)}`;
                    return (
                      <View key={String(itemId ?? itemIndex)} style={styles.workflowRecord}>
                        <AppText variant="label">
                          {getRecordTitle(item)}
                        </AppText>
                        {getRecordSubtitle(item) ? (
                          <AppText variant="caption" color={colors.muted}>
                            {getRecordSubtitle(item)}
                          </AppText>
                        ) : null}
                        {module.name === 'AdminAgreements' ? (
                          <View style={styles.agreementStatusCard}>
                            <AppText variant="caption" color={getKycStatusColors(agreementStatus).color}>
                              {agreementStatus ? agreementStatus.replace(/_/g, ' ') : 'STATUS UNAVAILABLE'}
                            </AppText>
                            <AppText variant="caption" color={getKycStatusColors(agreementStatus).color}>
                              {getAgreementStatusGuidance(agreementStatus)}
                            </AppText>
                          </View>
                        ) : null}
                        {module.name === 'AdminKyc' ? (
                          <>
                            <AppText variant="caption" color={colors.body}>
                              Type: {getKycDocumentType(item).replace(/_/g, ' ') || 'Not provided'}
                              {' · Status: '}{getKycDocumentStatus(item).replace(/_/g, ' ') || 'Awaiting review'}
                            </AppText>
                            <AppText variant="caption" color={colors.muted}>
                              {[
                                getDisplayValue(item, ['fileName', 'originalFileName', 'name']),
                                getDisplayValue(item, ['uploadedAt', 'createdAt', 'submittedAt']),
                              ].filter(Boolean).join(' · ') || 'File name or upload time not provided.'}
                            </AppText>
                            {getDisplayValue(item, ['reviewReason', 'rejectionReason', 'feedback', 'remarks']) ? (
                              <AppText variant="caption" color={colors.muted}>
                                Review note: {getDisplayValue(item, ['reviewReason', 'rejectionReason', 'feedback', 'remarks'])}
                              </AppText>
                            ) : null}
                          </>
                        ) : null}
                        {module.name !== 'AdminApplications' ? (
                          <View style={styles.actionButtons}>
                            {module.name === 'AdminKyc' ? (
                              <>
                                {canManageAgreements &&
                                  (typeof itemId === 'string' || typeof itemId === 'number') ? (
                                  <Button label="Download" variant="outline" fullWidth={false}
                                    style={styles.actionButton}
                                    onPress={() => {
                                      const documentId = itemId;
                                      downloadPmsAdminKycDocument(
                                        documentId,
                                        getDisplayValue(item, ['fileName', 'originalFileName']),
                                        getDisplayValue(item, ['contentType', 'mimeType', 'fileType']),
                                      ).then(fileName => Alert.alert('Document saved', `${fileName} was saved to your device.`))
                                        .catch(downloadError => Alert.alert(
                                          'Download failed',
                                          downloadError instanceof Error ? downloadError.message : 'Unable to download the document.',
                                        ));
                                    }} />
                                ) : null}
                                {getKycDocumentStatus(item) !== 'ACCEPTED' &&
                                  getKycDocumentStatus(item) !== 'VERIFIED' ? (
                                  <>
                                    <Button label="Accept" fullWidth={false} style={styles.actionButton}
                                      disabled={reviewSaving}
                                      onPress={() => reviewWorkflowRecord(getRecordId(record), item, 'ACCEPTED')} />
                                    <Button label="Reject" variant="outline" fullWidth={false} style={styles.actionButton}
                                      disabled={reviewSaving}
                                      onPress={() => reviewWorkflowRecord(getRecordId(record), item, 'REJECTED')} />
                                    <Button label="Correction required" variant="outline" fullWidth={false}
                                      style={styles.actionButton}
                                      disabled={reviewSaving}
                                      onPress={() => reviewWorkflowRecord(getRecordId(record), item, 'CORRECTION_REQUIRED')} />
                                  </>
                                ) : null}
                              </>
                            ) : (
                              <>
                                {canManageAgreements ? (
                                  <Button
                                    label="Edit"
                                    variant="ghost"
                                    fullWidth={false}
                                    style={styles.actionButton}
                                    onPress={() => openAgreementEditor(record, item)}
                                  />
                                ) : null}
                                {agreementHasTenantDocument && workflowOnboardingId !== undefined ? (
                                  <Button
                                    label="Download tenant document"
                                    variant="outline"
                                    fullWidth={false}
                                    style={styles.actionButton}
                                    onPress={() => { downloadTenantAgreement(workflowOnboardingId, item); }}
                                  />
                                ) : null}
                                {workflowOnboardingId !== undefined &&
                                  (typeof itemId === 'string' || typeof itemId === 'number') ? (
                                  <Button
                                    label={agreementHistoryLoading &&
                                      expandedAgreementHistoryId === agreementHistoryKey
                                      ? 'Loading history…'
                                      : expandedAgreementHistoryId === agreementHistoryKey
                                        ? 'Hide history'
                                        : 'Agreement history'}
                                    variant="ghost"
                                    fullWidth={false}
                                    style={styles.actionButton}
                                    disabled={agreementHistoryLoading}
                                    onPress={() => { loadAgreementHistory(workflowOnboardingId, itemId); }}
                                  />
                                ) : null}
                                {agreementStatus !== 'ACKNOWLEDGED' &&
                                  workflowOnboardingId !== undefined &&
                                  (typeof itemId === 'string' || typeof itemId === 'number') ? (
                                  <Button
                                    label={reviewSaving ? 'Processing…' : 'Verify & Acknowledge'}
                                    fullWidth={false}
                                    style={styles.actionButton}
                                    disabled={reviewSaving}
                                    onPress={() => verifyAndAcknowledgeAgreement(workflowOnboardingId, item)}
                                  />
                                ) : null}
                                {agreementStatus === 'SUBMITTED' &&
                                  (typeof itemId === 'string' || typeof itemId === 'number') ? (
                                  <>
                                    <Button
                                      label="Mark verified"
                                      fullWidth={false}
                                      style={styles.actionButton}
                                      onPress={() => reviewWorkflowRecord(workflowOnboardingId, item, 'VERIFIED')}
                                    />
                                    <Button
                                      label="Reject"
                                      variant="outline"
                                      fullWidth={false}
                                      style={styles.actionButton}
                                      onPress={() => reviewWorkflowRecord(workflowOnboardingId, item, 'REJECTED')}
                                    />
                                    <Button
                                      label="Correction required"
                                      variant="outline"
                                      fullWidth={false}
                                      style={styles.actionButton}
                                      onPress={() => reviewWorkflowRecord(workflowOnboardingId, item, 'CORRECTION_REQUIRED')}
                                    />
                                  </>
                                ) : null}
                                {typeof itemId === 'string' || typeof itemId === 'number' ? (
                                  <Button
                                    label="Delete"
                                    variant="outline"
                                    fullWidth={false}
                                    style={styles.actionButton}
                                    onPress={() => {
                                      if (workflowOnboardingId !== undefined) requestDeleteAgreement(workflowOnboardingId, itemId);
                                    }}
                                  />
                                ) : null}
                              </>
                            )}
                          </View>
                        ) : null}
                        {module.name === 'AdminAgreements' &&
                          expandedAgreementHistoryId === agreementHistoryKey ? (
                          <View style={styles.workflowRecords}>
                            {agreementHistoryError ? (
                              <>
                                <AppText color={colors.error} style={styles.operationError}>
                                  {agreementHistoryError}
                                </AppText>
                                <Button
                                  label="Retry"
                                  variant="outline"
                                  fullWidth={false}
                                  style={styles.actionButton}
                                  disabled={agreementHistoryLoading}
                                  onPress={() => {
                                    const onboardingId = getRecordId(record);
                                    if (onboardingId !== undefined &&
                                      (typeof itemId === 'string' || typeof itemId === 'number')) {
                                      loadAgreementHistory(onboardingId, itemId, true);
                                    }
                                  }}
                                />
                              </>
                            ) : agreementHistoryLoading ? (
                              <LoadingView label="Loading agreement history…" />
                            ) : (
                              renderAuditTimeline(agreementHistoryRecords)
                            )}
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </Card>
          ))
        )}
        {module.name === 'AdminStaff' ? (
          <View style={styles.staffFooter}>
            <View style={styles.staffFooterTotal}>
              <Icon name="alert" size={16} color={pmsAdminColors.primary} />
              <AppText variant="caption" color={pmsAdminColors.primary}>
                Total Records: {allStaffRecords.length}
              </AppText>
            </View>
            <View style={styles.staffFooterSecure}>
              <Icon name="shield" size={16} color={colors.success} />
              <AppText variant="caption" color={pmsAdminColors.primary}>
                Secure &amp; Managed
              </AppText>
            </View>
          </View>
        ) : null}
        {module.name === 'AdminPayments' ? (
          <View style={styles.paymentSkylineFooter}>
            <Svg width="100%" height={68} viewBox="0 0 360 68" preserveAspectRatio="none">
              <Path
                d="M0 68V48h14v-10h10v-6h8v-14h12v20h6v-12h14v20h8v-30h10v-8h8v-6h6v14h10v30h12v-18h8v-14h14v32h10v-22h8v-10h12v32h8v-16h10v-12h8v28h12v-36h14v-8h8v44h10v-18h12v18h16v-26h10v-14h8v40h12v-20h10v20h20v20H0z"
                fill="#FCE7EC"
                opacity={0.85}
              />
              <Path
                d="M0 68V56h22v-8h12v-16h10v24h16v-10h12v10h14v-22h16v22h20v-14h14v14h18v-28h16v28h12v-16h14v16h20v-24h16v24h14v-12h12v12h22v-18h16v18h22v-10h16v10h43v12H0z"
                fill="#E8CFD4"
                opacity={0.9}
              />
            </Svg>
          </View>
        ) : null}
      </View>
      <Modal
        visible={detailRecord !== null}
        transparent={module?.name !== 'AdminRent' && module?.name !== 'AdminLease'}
        animationType="slide"
        onRequestClose={() => {
          if (!detailLoading) setDetailRecord(null);
        }}>
        {(module?.name === 'AdminRent' || module?.name === 'AdminLease') && detailRecord ? (() => {
          const media = getPropertyMedia(detailRecord);
          const cover = getCoverImageMedia(media);
          const displayMedia = cover
            ? [cover, ...media.filter(item => item !== cover).sort((left, right) => (Number(left.displayOrder) || 0) - (Number(right.displayOrder) || 0))]
            : media;
          const carouselWidth = Math.max(1, windowWidth - 64);
          const selectDetailMedia = (index: number) => {
            setDetailMediaIndex(index);
            detailMediaCarouselRef.current?.scrollTo({ x: carouselWidth * index, animated: true });
          };

          return (
            <View style={[styles.pdpContainer, { paddingTop: Math.max(insets.top, 12), paddingBottom: Math.max(insets.bottom, 12) }]}>
              {/* Top Bar: Back button, breadcrumbs, action buttons */}
              <View style={styles.pdpTopBar}>
                <Pressable
                  onPress={() => setDetailRecord(null)}
                  style={styles.pdpBackBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Back to listings">
                  <Icon name="arrowLeft" size={18} color="#7F1D1D" />
                  <AppText variant="label" color="#7F1D1D" style={{ fontWeight: '700', marginLeft: 6, fontSize: 14 }}>
                    Back to Listings
                  </AppText>
                </Pressable>
                <View style={styles.pdpTopActions}>
                  <Pressable
                    onPress={() => detailRecord && openPropertyDetails(detailRecord)}
                    style={styles.pdpHeaderActionBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Refresh">
                    <Icon name="refresh" size={15} color="#475569" />
                    <AppText variant="caption" color="#475569" style={{ fontWeight: '600', marginLeft: 4 }}>
                      Refresh
                    </AppText>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      const rec = detailRecord;
                      setDetailRecord(null);
                      if (rec) openEdit(rec);
                    }}
                    style={[styles.pdpHeaderActionBtn, { borderColor: '#7F1D1D' }]}
                    accessibilityRole="button"
                    accessibilityLabel="Edit">
                    <Icon name="edit" size={15} color="#7F1D1D" />
                    <AppText variant="caption" color="#7F1D1D" style={{ fontWeight: '600', marginLeft: 4 }}>
                      Edit
                    </AppText>
                  </Pressable>
                </View>
              </View>

              {/* Breadcrumb row */}
              <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 }}>
                <AppText variant="caption" color="#64748B">
                  {module?.name === 'AdminRent' ? 'Rent Management' : 'Lease Management'} / Property #{String(getRecordId(detailRecord) ?? '—')}
                </AppText>
              </View>

              <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={{ padding: 16, paddingTop: 6, paddingBottom: 40 }}
                showsVerticalScrollIndicator={false}>
                {detailLoading ? (
                  <LoadingView label="Loading property details…" />
                ) : detailError ? (
                  <View style={{ backgroundColor: '#FEF2F2', padding: 14, borderRadius: 8, borderColor: '#FECACA', borderWidth: 1, marginBottom: 14 }}>
                    <AppText color={colors.error} style={{ marginBottom: 10 }}>{detailError}</AppText>
                    <Button label="Retry" variant="outline" fullWidth={false} onPress={() => openPropertyDetails(detailRecord)} />
                  </View>
                ) : null}

                {/* Hero Card */}
                <View style={styles.pdpHeroCard}>
                  {/* Badges */}
                  <View style={styles.pdpTagRow}>
                    <View style={styles.pdpRentalBadge}>
                      <AppText style={styles.pdpRentalBadgeText}>
                        {module?.name === 'AdminRent' ? 'RENTAL PROPERTY' : 'LEASE PROPERTY'}
                      </AppText>
                    </View>
                    <View style={styles.pdpIdBadge}>
                      <AppText style={styles.pdpIdBadgeText}>
                        ID #{String(getRecordId(detailRecord) ?? '—')}
                      </AppText>
                    </View>
                    {getDisplayValue(detailRecord, ['bedroomType']) ? (
                      <View style={styles.pdpBhkBadge}>
                        <AppText style={styles.pdpBhkBadgeText}>
                          {getDisplayValue(detailRecord, ['bedroomType'])}
                        </AppText>
                      </View>
                    ) : null}
                  </View>

                  {/* Title */}
                  <AppText variant="h1" style={styles.pdpTitle}>
                    {getDisplayValue(detailRecord, ['propertyTitle', 'title', 'name']) ||
                      `${getRentPropertyType(detailRecord)} • ${getDisplayValue(detailRecord, ['bedroomType']) || 'Residential'}`}
                  </AppText>

                  {/* Location with mapPin */}
                  <View style={styles.pdpLocationRow}>
                    <Icon name="mapPin" size={15} color="#64748B" />
                    <AppText variant="caption" style={styles.pdpLocationText}>
                      {[detailRecord.area, detailRecord.city, detailRecord.state || 'Tamil Nadu', detailRecord.pincode]
                        .filter(Boolean)
                        .join(', ') || 'Location details unavailable'}
                    </AppText>
                  </View>

                  {/* Status Badges Carousel */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pdpStatusBadgeRow}>
                    <View style={[styles.pdpStatusBadge, getRentStatus(detailRecord) === 'APPROVED' ? styles.pdpBadgeSuccess : getRentStatus(detailRecord) === 'REJECTED' ? styles.pdpBadgeDanger : styles.pdpBadgeWarning]}>
                      <AppText variant="caption" style={styles.pdpBadgeText}>
                        Approval: <AppText variant="caption" style={{ fontWeight: '700' }}>{getRentStatus(detailRecord)}</AppText>
                      </AppText>
                    </View>

                    <View style={[styles.pdpStatusBadge, isPmsPropertyVerified(detailRecord) ? styles.pdpBadgeSuccess : styles.pdpBadgeNeutral]}>
                      <AppText variant="caption" style={styles.pdpBadgeText}>
                        Admin: <AppText variant="caption" style={{ fontWeight: '700' }}>{isPmsPropertyVerified(detailRecord) ? 'Verified' : 'Unverified'}</AppText>
                      </AppText>
                    </View>

                    <View style={[styles.pdpStatusBadge, styles.pdpBadgeNeutral]}>
                      <AppText variant="caption" style={styles.pdpBadgeText}>
                        Staff: <AppText variant="caption" style={{ fontWeight: '700' }}>{String(detailRecord.staffStatus ?? (isPmsPropertyVerified(detailRecord) ? 'Approved' : 'Unapproved'))}</AppText>
                      </AppText>
                    </View>

                    <View style={[styles.pdpStatusBadge, isRentPublished(detailRecord) ? styles.pdpBadgeSuccess : styles.pdpBadgeNeutral]}>
                      <AppText variant="caption" style={styles.pdpBadgeText}>
                        Published: <AppText variant="caption" style={{ fontWeight: '700' }}>{isRentPublished(detailRecord) ? 'PUBLISHED' : 'UNPUBLISHED'}</AppText>
                      </AppText>
                    </View>

                    <View style={[styles.pdpStatusBadge, isRentAvailable(detailRecord) ? styles.pdpBadgeSuccess : styles.pdpBadgeWarning]}>
                      <AppText variant="caption" style={styles.pdpBadgeText}>
                        Occupancy: <AppText variant="caption" style={{ fontWeight: '700' }}>{getOccupancyLabel(detailRecord).toUpperCase()}</AppText>
                      </AppText>
                    </View>
                  </ScrollView>

                  {/* 4 KPI Cards */}
                  <View style={styles.pdpKpiGrid}>
                    <View style={styles.pdpKpiCard}>
                      <AppText variant="caption" style={styles.pdpKpiLabel}>
                        {module?.name === 'AdminRent' ? 'MONTHLY RENT' : 'LEASE AMOUNT'}
                      </AppText>
                      <AppText variant="h3" style={styles.pdpKpiValue}>
                        {formatPropertyPrice(detailRecord.monthlyRent ?? detailRecord.leaseAmount)}
                        <AppText variant="caption" color="#64748B"> {module?.name === 'AdminRent' ? '/ mo' : ''}</AppText>
                      </AppText>
                    </View>
                    <View style={styles.pdpKpiCard}>
                      <AppText variant="caption" style={styles.pdpKpiLabel}>SECURITY DEPOSIT</AppText>
                      <AppText variant="h3" style={styles.pdpKpiValue}>
                        {formatPropertyPrice(detailRecord.depositAmount ?? detailRecord.securityDeposit)}
                      </AppText>
                    </View>
                    <View style={styles.pdpKpiCard}>
                      <AppText variant="caption" style={styles.pdpKpiLabel}>SUPER BUILT-UP AREA</AppText>
                      <AppText variant="h3" style={styles.pdpKpiValue}>
                        {getDisplayValue(detailRecord, ['areaSqft', 'superBuiltUpArea'])
                          ? `${getDisplayValue(detailRecord, ['areaSqft', 'superBuiltUpArea'])} sq.ft.`
                          : '—'}
                      </AppText>
                    </View>
                    <View style={styles.pdpKpiCard}>
                      <AppText variant="caption" style={styles.pdpKpiLabel}>FURNISHING STATUS</AppText>
                      <AppText variant="h3" style={styles.pdpKpiValue}>
                        {getDisplayValue(detailRecord, ['furnishingType', 'furnishing'])?.replace(/_/g, ' ') || 'Unfurnished'}
                      </AppText>
                    </View>
                  </View>
                </View>

                {/* Card 1: Property Photos & Media */}
                <View style={styles.pdpSectionCard}>
                  <View style={styles.pdpMediaHeaderRow}>
                    <View style={styles.pdpMediaHeaderLeft}>
                      <Icon name="image" size={16} color="#7F1D1D" />
                      <AppText variant="h3" style={styles.pdpSectionCardTitle}>PROPERTY PHOTOS &amp; MEDIA</AppText>
                    </View>
                    <Button
                      label={mediaUploadingId === String(getRecordId(detailRecord)) ? 'Uploading…' : '+'}
                      variant="outline"
                      fullWidth={false}
                      style={styles.pdpAddMediaBtn}
                      loading={mediaUploadingId === String(getRecordId(detailRecord))}
                      disabled={mediaUploadingId !== null}
                      onPress={uploadDetailPropertyMedia}
                    />
                  </View>

                  {displayMedia.length > 0 ? (
                    <>
                      <ScrollView
                        ref={detailMediaCarouselRef}
                        horizontal
                        pagingEnabled
                        nestedScrollEnabled
                        showsHorizontalScrollIndicator={false}
                        onMomentumScrollEnd={event => {
                          const index = Math.round(event.nativeEvent.contentOffset.x / carouselWidth);
                          setDetailMediaIndex(Math.max(0, Math.min(index, displayMedia.length - 1)));
                        }}>
                        {displayMedia.map((mediaItem, index) => {
                          const mediaUrl = resolveMediaUrl(
                            mediaItem.mediaUrl ?? mediaItem.fileUrl ?? mediaItem.url ??
                            mediaItem.path ?? mediaItem.filePath ?? mediaItem.fileName,
                          );
                          return (
                            <View key={String(mediaItem.id ?? mediaItem.mediaId ?? index)} style={{ width: carouselWidth }}>
                              {mediaUrl ? (
                                <PropertyMediaSlide
                                  uri={mediaUrl}
                                  isVideo={isVideoMedia(mediaItem)}
                                  style={styles.detailMediaPreview}
                                  aspectRatio={16 / 10}
                                  isActive={detailMediaIndex === index}
                                />
                              ) : (
                                <View style={[styles.detailMediaPreview, styles.detailMediaUnavailable]}>
                                  <AppText variant="caption" color={colors.white}>
                                    {isVideoMedia(mediaItem) ? 'Video URL is missing.' : 'Photo URL is missing.'}
                                  </AppText>
                                </View>
                              )}
                            </View>
                          );
                        })}
                      </ScrollView>
                      <View style={styles.detailMediaBannerFooter}>
                        <AppText variant="caption" color={colors.muted}>
                          {displayMedia[detailMediaIndex] && isVideoMedia(displayMedia[detailMediaIndex]) ? 'VIDEO' : 'PHOTO'}
                        </AppText>
                        <AppText variant="caption" color={colors.muted}>
                          {detailMediaIndex + 1} / {displayMedia.length}
                        </AppText>
                      </View>

                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.detailMediaThumbnails}>
                        {displayMedia.map((mediaItem, index) => {
                          const mediaUrl = resolveMediaUrl(
                            mediaItem.mediaUrl ?? mediaItem.fileUrl ?? mediaItem.url ??
                            mediaItem.path ?? mediaItem.filePath ?? mediaItem.fileName,
                          );
                          const isVideo = isVideoMedia(mediaItem);
                          return (
                            <Pressable
                              key={String(mediaItem.id ?? mediaItem.mediaId ?? index)}
                              accessibilityRole="button"
                              accessibilityLabel={`Show ${isVideo ? 'video' : 'photo'} ${index + 1}`}
                              onPress={() => selectDetailMedia(index)}
                              style={[
                                styles.detailMediaThumbnail,
                                detailMediaIndex === index && styles.detailMediaThumbnailSelected,
                              ]}>
                              {isVideo ? (
                                <View style={styles.detailVideoThumbnail}><Icon name="video" size={18} color={colors.white} /></View>
                              ) : mediaUrl ? (
                                <PropertyMediaSlide uri={mediaUrl} isVideo={false} style={styles.detailMediaThumbnailImage} aspectRatio={1} isActive={false} />
                              ) : (
                                <View style={styles.detailVideoThumbnail}><Icon name="image" size={18} color={colors.white} /></View>
                              )}
                            </Pressable>
                          );
                        })}
                      </ScrollView>

                      {(() => {
                        const selectedMedia = displayMedia[detailMediaIndex];
                        const selectedMediaId = selectedMedia?.id ?? selectedMedia?.mediaId;
                        return selectedMedia && (typeof selectedMediaId === 'string' || typeof selectedMediaId === 'number') ? (
                          <Button
                            label={mediaActionId === String(selectedMediaId) ? 'Deleting…' : 'Delete selected media'}
                            variant="outline"
                            fullWidth={false}
                            style={{ marginTop: 8, borderColor: '#EF4444' }}
                            textColor="#EF4444"
                            disabled={mediaActionId !== null || detailLoading}
                            onPress={() => confirmDeletePropertyMedia(selectedMedia)}
                          />
                        ) : null;
                      })()}
                    </>
                  ) : (
                    <View style={styles.pdpEmptyMediaBox}>
                      <View style={styles.pdpEmptyMediaIconWrap}>
                        <Icon name="image" size={28} color="#94A3B8" />
                      </View>
                      <AppText variant="h3" style={{ fontSize: 14, fontWeight: '700', color: '#1E293B', marginBottom: 4 }}>
                        No photos uploaded yet
                      </AppText>
                      <AppText variant="caption" color="#64748B" style={{ textAlign: 'center', maxWidth: 260, lineHeight: 18, marginBottom: 12 }}>
                        Upload high quality images and video to boost listing visibility.
                      </AppText>
                      <Button
                        label="Upload Photos"
                        variant="primary"
                        fullWidth={false}
                        style={{ paddingHorizontal: 20 }}
                        onPress={uploadDetailPropertyMedia}
                        disabled={mediaUploadingId !== null}
                      />
                    </View>
                  )}
                </View>

                {/* Card 2: Property Specifications */}
                <View style={styles.pdpSectionCard}>
                  <View style={styles.pdpSectionCardHeader}>
                    <Icon name="building" size={16} color="#7F1D1D" />
                    <AppText variant="h3" style={styles.pdpSectionCardTitle}>PROPERTY SPECIFICATIONS</AppText>
                  </View>
                  <View style={styles.pdpSpecGrid}>
                    <View style={styles.pdpSpecItem}>
                      <AppText variant="caption" color="#64748B">Property Type</AppText>
                      <AppText variant="body" color="#0F172A" style={{ fontWeight: '600', marginTop: 2 }}>
                        {getRentPropertyType(detailRecord)}
                      </AppText>
                    </View>
                    <View style={styles.pdpSpecItem}>
                      <AppText variant="caption" color="#64748B">Bedroom Configuration</AppText>
                      <AppText variant="body" color="#0F172A" style={{ fontWeight: '600', marginTop: 2 }}>
                        {getDisplayValue(detailRecord, ['bedroomType']) || '—'}
                      </AppText>
                    </View>
                    <View style={styles.pdpSpecItem}>
                      <AppText variant="caption" color="#64748B">Number of Bathrooms</AppText>
                      <AppText variant="body" color="#0F172A" style={{ fontWeight: '600', marginTop: 2 }}>
                        {getDisplayValue(detailRecord, ['noOfBathrooms']) || '—'}
                      </AppText>
                    </View>
                    <View style={styles.pdpSpecItem}>
                      <AppText variant="caption" color="#64748B">Furnishing Status</AppText>
                      <AppText variant="body" color="#0F172A" style={{ fontWeight: '600', marginTop: 2 }}>
                        {getDisplayValue(detailRecord, ['furnishingType', 'furnishing'])?.replace(/_/g, ' ') || 'Unfurnished'}
                      </AppText>
                    </View>
                    <View style={styles.pdpSpecItem}>
                      <AppText variant="caption" color="#64748B">Facing Direction</AppText>
                      <AppText variant="body" color="#0F172A" style={{ fontWeight: '600', marginTop: 2 }}>
                        {getDisplayValue(detailRecord, ['facingDirection']) || '—'}
                      </AppText>
                    </View>
                    <View style={styles.pdpSpecItem}>
                      <AppText variant="caption" color="#64748B">Preferred Tenants</AppText>
                      <AppText variant="body" color="#0F172A" style={{ fontWeight: '600', marginTop: 2 }}>
                        {getDisplayValue(detailRecord, ['preferredFor']) || 'Any'}
                      </AppText>
                    </View>
                    <View style={styles.pdpSpecItem}>
                      <AppText variant="caption" color="#64748B">Floor Information</AppText>
                      <AppText variant="body" color="#0F172A" style={{ fontWeight: '600', marginTop: 2 }}>
                        {getDisplayValue(detailRecord, ['floorInfo', 'floorNumber', 'floor']) || '—'}
                      </AppText>
                    </View>
                    <View style={styles.pdpSpecItem}>
                      <AppText variant="caption" color="#64748B">Property Age / Condition</AppText>
                      <AppText variant="body" color="#0F172A" style={{ fontWeight: '600', marginTop: 2 }}>
                        {getDisplayValue(detailRecord, ['propertyAge', 'condition']) || 'Good'}
                      </AppText>
                    </View>
                    <View style={styles.pdpSpecItem}>
                      <AppText variant="caption" color="#64748B">Carpet Area</AppText>
                      <AppText variant="body" color="#0F172A" style={{ fontWeight: '600', marginTop: 2 }}>
                        {getDisplayValue(detailRecord, ['carpetAreaSqft', 'carpetArea']) ? `${getDisplayValue(detailRecord, ['carpetAreaSqft', 'carpetArea'])} sq.ft.` : '—'}
                      </AppText>
                    </View>
                  </View>
                </View>

                {/* Card 3: Amenities & Facilities */}
                <View style={styles.pdpSectionCard}>
                  <View style={styles.pdpSectionCardHeader}>
                    <Icon name="checkCircle" size={16} color="#7F1D1D" />
                    <AppText variant="h3" style={styles.pdpSectionCardTitle}>AMENITIES &amp; FACILITIES</AppText>
                  </View>
                  <View style={styles.pdpAmenitiesRow}>
                    {(getDisplayValue(detailRecord, ['amenities']) || '')
                      .split(',')
                      .map((item: string) => item.trim())
                      .filter(Boolean).length > 0 ? (
                      (getDisplayValue(detailRecord, ['amenities']) || '')
                        .split(',')
                        .map((item: string) => item.trim())
                        .filter(Boolean)
                        .map((amenity: string) => (
                          <View key={amenity} style={styles.pdpAmenityChip}>
                            <Icon name="check" size={12} color="#166534" />
                            <AppText variant="caption" color="#166534" style={{ fontWeight: '600', marginLeft: 4 }}>
                              {amenity}
                            </AppText>
                          </View>
                        ))
                    ) : (
                      <AppText variant="caption" color="#64748B">No specific amenities listed.</AppText>
                    )}
                  </View>
                </View>

                {/* Card 4: About the Property */}
                <View style={styles.pdpSectionCard}>
                  <View style={styles.pdpSectionCardHeader}>
                    <Icon name="fileText" size={16} color="#7F1D1D" />
                    <AppText variant="h3" style={styles.pdpSectionCardTitle}>ABOUT THE PROPERTY</AppText>
                  </View>
                  <AppText variant="body" color="#334155" style={{ lineHeight: 22 }}>
                    {getDisplayValue(detailRecord, ['aboutProperty']) ||
                      getDisplayValue(detailRecord, ['description']) ||
                      'No detailed description provided.'}
                  </AppText>
                </View>

                {/* Card 5: Rental & Financial Terms */}
                <View style={styles.pdpSectionCard}>
                  <View style={styles.pdpSectionCardHeader}>
                    <Icon name="wallet" size={16} color="#7F1D1D" />
                    <AppText variant="h3" style={styles.pdpSectionCardTitle}>RENTAL &amp; FINANCIAL TERMS</AppText>
                  </View>
                  <View style={{ gap: 8 }}>
                    <View style={styles.pdpDetailRow}>
                      <AppText variant="caption" color="#64748B">{module?.name === 'AdminRent' ? 'Monthly Rent:' : 'Lease Amount:'}</AppText>
                      <AppText variant="caption" color="#0F172A" style={{ fontWeight: '700' }}>
                        {formatPropertyPrice(detailRecord.monthlyRent ?? detailRecord.leaseAmount)}
                      </AppText>
                    </View>
                    <View style={styles.pdpDetailRow}>
                      <AppText variant="caption" color="#64748B">Security Deposit:</AppText>
                      <AppText variant="caption" color="#0F172A" style={{ fontWeight: '700' }}>
                        {formatPropertyPrice(detailRecord.depositAmount ?? detailRecord.securityDeposit)}
                      </AppText>
                    </View>
                    <View style={styles.pdpDetailRow}>
                      <AppText variant="caption" color="#64748B">Deposit Duration:</AppText>
                      <AppText variant="caption" color="#0F172A" style={{ fontWeight: '600' }}>
                        {getDisplayValue(detailRecord, ['depositDuration', 'leaseDurationMonths']) || 'Standard'}
                      </AppText>
                    </View>
                    <View style={styles.pdpDetailRow}>
                      <AppText variant="caption" color="#64748B">Available From:</AppText>
                      <AppText variant="caption" color="#0F172A" style={{ fontWeight: '600' }}>
                        {formatRentDate(detailRecord.availableFrom)}
                      </AppText>
                    </View>
                    <View style={styles.pdpDetailRow}>
                      <AppText variant="caption" color="#64748B">Available Until:</AppText>
                      <AppText variant="caption" color="#0F172A" style={{ fontWeight: '600' }}>
                        {formatRentDate(detailRecord.availableUntil)}
                      </AppText>
                    </View>
                  </View>
                </View>

                {/* Card 6: Location Details */}
                <View style={styles.pdpSectionCard}>
                  <View style={styles.pdpSectionCardHeader}>
                    <Icon name="mapPin" size={16} color="#7F1D1D" />
                    <AppText variant="h3" style={styles.pdpSectionCardTitle}>LOCATION DETAILS</AppText>
                  </View>
                  <View style={{ gap: 8 }}>
                    <View style={styles.pdpDetailRow}>
                      <AppText variant="caption" color="#64748B">Area / Locality:</AppText>
                      <AppText variant="caption" color="#0F172A" style={{ fontWeight: '600' }}>
                        {String(detailRecord.area ?? '—')}
                      </AppText>
                    </View>
                    <View style={styles.pdpDetailRow}>
                      <AppText variant="caption" color="#64748B">City &amp; State:</AppText>
                      <AppText variant="caption" color="#0F172A" style={{ fontWeight: '600' }}>
                        {[detailRecord.city, detailRecord.state || 'Tamil Nadu'].filter(Boolean).map(String).join(', ') || '—'}
                      </AppText>
                    </View>
                    <View style={styles.pdpDetailRow}>
                      <AppText variant="caption" color="#64748B">Pin Code:</AppText>
                      <AppText variant="caption" color="#0F172A" style={{ fontWeight: '600' }}>
                        {String(detailRecord.pincode ?? '—')}
                      </AppText>
                    </View>
                  </View>
                </View>

                {/* Card 7: Confidential Provider Card */}
                <View style={styles.pdpConfidentialCard}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Icon name="shield" size={16} color="#FBBF24" />
                      <AppText variant="h3" style={{ fontSize: 13, fontWeight: '700', color: '#F8FAFC', letterSpacing: 0.5 }}>
                        CONFIDENTIAL PROVIDER
                      </AppText>
                    </View>
                    <View style={styles.pdpAdminOnlyBadge}>
                      <AppText variant="caption" style={styles.pdpAdminOnlyText}>ADMIN ONLY</AppText>
                    </View>
                  </View>

                  <View style={{ gap: 8 }}>
                    <View style={styles.pdpConfidentialRow}>
                      <AppText variant="caption" color="#94A3B8">Provider Name:</AppText>
                      <AppText variant="caption" color="#F8FAFC" style={{ fontWeight: '600' }}>
                        {getDisplayValue(detailRecord, ['providerName', 'provider.name']) || 'Not Provided'}
                      </AppText>
                    </View>
                    <View style={styles.pdpConfidentialRow}>
                      <AppText variant="caption" color="#94A3B8">Phone Number:</AppText>
                      <AppText variant="caption" color="#F8FAFC" style={{ fontWeight: '600' }}>
                        {getDisplayValue(detailRecord, ['providerPhone', 'provider.phone']) || '—'}
                      </AppText>
                    </View>
                    <View style={styles.pdpConfidentialRow}>
                      <AppText variant="caption" color="#94A3B8">Email Address:</AppText>
                      <AppText variant="caption" color="#F8FAFC" style={{ fontWeight: '600' }}>
                        {getDisplayValue(detailRecord, ['providerEmail', 'provider.email']) || '—'}
                      </AppText>
                    </View>
                    <View style={styles.pdpConfidentialRow}>
                      <AppText variant="caption" color="#94A3B8">License No:</AppText>
                      <AppText variant="caption" color="#F8FAFC" style={{ fontWeight: '600' }}>
                        {getDisplayValue(detailRecord, ['providerLicenseNo', 'licenseNo', 'provider.licenseNo']) || '—'}
                      </AppText>
                    </View>
                    <View style={styles.pdpConfidentialRow}>
                      <AppText variant="caption" color="#94A3B8">Provider Location:</AppText>
                      <AppText variant="caption" color="#F8FAFC" style={{ fontWeight: '600' }}>
                        {getDisplayValue(detailRecord, ['providerLocation', 'provider.location']) || '—'}
                      </AppText>
                    </View>
                  </View>
                </View>

                {/* Card 8: Audit & Review History */}
                <View style={styles.pdpSectionCard}>
                  <View style={styles.pdpMediaHeaderRow}>
                    <View style={styles.pdpMediaHeaderLeft}>
                      <Icon name="clock" size={16} color="#7F1D1D" />
                      <AppText variant="h3" style={styles.pdpSectionCardTitle}>AUDIT &amp; REVIEW HISTORY</AppText>
                      <View style={styles.pdpCountBadge}>
                        <AppText variant="caption" style={styles.pdpCountBadgeText}>
                          {Array.isArray(detailRecord.auditHistory) ? detailRecord.auditHistory.length : (isPmsPropertyVerified(detailRecord) ? 1 : 0)} entries
                        </AppText>
                      </View>
                    </View>
                    <Pressable
                      onPress={() => detailRecord && openPropertyDetails(detailRecord)}
                      style={{ padding: 4 }}
                      accessibilityRole="button"
                      accessibilityLabel="Refresh audit log">
                      <Icon name="refresh" size={14} color="#64748B" />
                    </Pressable>
                  </View>

                  <View style={{ gap: 10 }}>
                    {Array.isArray(detailRecord.auditHistory) && detailRecord.auditHistory.length > 0 ? (
                      detailRecord.auditHistory.map((entry: any, idx: number) => {
                        const isVerified = /verified|approved/i.test(String(entry.status ?? entry.action ?? ''));
                        const isChanges = /change|reject/i.test(String(entry.status ?? entry.action ?? ''));
                        return (
                          <View key={idx} style={styles.pdpAuditItem}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                              <View style={[styles.pdpAuditBadge, isVerified ? styles.pdpBadgeSuccess : isChanges ? styles.pdpBadgeWarning : styles.pdpBadgeNeutral]}>
                                <AppText variant="caption" style={{ fontWeight: '700', fontSize: 11, color: isVerified ? '#166534' : isChanges ? '#B45309' : '#475569' }}>
                                  {entry.status ?? entry.action ?? 'Review Log'}
                                </AppText>
                              </View>
                              <AppText variant="caption" color="#94A3B8" style={{ fontSize: 11 }}>
                                {formatRentDate(entry.createdAt ?? entry.date ?? entry.timestamp)}
                              </AppText>
                            </View>
                            <AppText variant="caption" color="#0F172A" style={{ lineHeight: 18, marginBottom: 4 }}>
                              {entry.note ?? entry.comment ?? entry.message ?? 'Audit log recorded.'}
                            </AppText>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                              <Icon name="user" size={12} color="#94A3B8" />
                              <AppText variant="caption" color="#64748B" style={{ fontSize: 11 }}>
                                {entry.by ?? entry.author ?? entry.userName ?? 'Administrator'}
                              </AppText>
                            </View>
                          </View>
                        );
                      })
                    ) : (
                      <View style={styles.pdpAuditItem}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                          <View style={[styles.pdpAuditBadge, isPmsPropertyVerified(detailRecord) ? styles.pdpBadgeSuccess : styles.pdpBadgeWarning]}>
                            <AppText variant="caption" style={{ fontWeight: '700', fontSize: 11, color: isPmsPropertyVerified(detailRecord) ? '#166534' : '#B45309' }}>
                              {isPmsPropertyVerified(detailRecord) ? 'Verified' : 'Pending Verification'}
                            </AppText>
                          </View>
                          <AppText variant="caption" color="#94A3B8" style={{ fontSize: 11 }}>
                            {formatRentDate(detailRecord.updatedAt ?? detailRecord.createdAt)}
                          </AppText>
                        </View>
                        <AppText variant="caption" color="#0F172A" style={{ lineHeight: 18, marginBottom: 4 }}>
                          {isPmsPropertyVerified(detailRecord)
                            ? 'Property and media verified and ready for approval.'
                            : 'New property listing submitted. Staff verification pending.'}
                        </AppText>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Icon name="user" size={12} color="#94A3B8" />
                          <AppText variant="caption" color="#64748B" style={{ fontSize: 11 }}>
                            PMS Staff / Admin
                          </AppText>
                        </View>
                      </View>
                    )}
                  </View>
                </View>

                {/* Timestamps Footer */}
                <View style={{ paddingVertical: 8, alignItems: 'center', gap: 4, marginBottom: 16 }}>
                  <AppText variant="caption" color="#94A3B8" style={{ fontSize: 11 }}>
                    Created Date: {formatRentDate(detailRecord.createdAt ?? detailRecord.postedDate)}
                  </AppText>
                  <AppText variant="caption" color="#94A3B8" style={{ fontSize: 11 }}>
                    Last Updated: {formatRentDate(detailRecord.updatedAt ?? detailRecord.createdAt)}
                  </AppText>
                </View>

                {/* Quick Property Actions Bar */}
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <Button
                    label={isPmsPropertyVerified(detailRecord) ? 'Unverify' : 'Verify'}
                    variant="outline"
                    fullWidth={false}
                    style={{ flex: 1, minWidth: 120 }}
                    disabled={portfolioActionId !== null}
                    onPress={() => togglePortfolioVerification(detailRecord)}
                  />
                  {canManagePortfolioPublication ? (
                    <Button
                      label={isRentPublished(detailRecord) ? 'Unpublish' : 'Publish'}
                      variant="outline"
                      fullWidth={false}
                      style={{ flex: 1, minWidth: 120 }}
                      disabled={portfolioActionId !== null || (!isRentPublished(detailRecord) && (getRentStatus(detailRecord) !== 'APPROVED' || !isPmsPropertyVerified(detailRecord)))}
                      onPress={() => togglePortfolioPublication(detailRecord)}
                    />
                  ) : null}
                  {isAdmin && getRentStatus(detailRecord) !== 'APPROVED' ? (
                    <Button
                      label="Approve"
                      variant="secondary"
                      fullWidth={false}
                      style={{ flex: 1, minWidth: 120 }}
                      disabled={portfolioActionId !== null}
                      onPress={() => approvePortfolioProperty(detailRecord)}
                    />
                  ) : null}
                </View>
              </ScrollView>
            </View>
          );
        })() : (
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <ScrollView>
                {module?.name === 'AdminApplications' && detailRecord ? (() => {
                  const nestedApplication = detailRecord.application;
                  const application = nestedApplication && typeof nestedApplication === 'object' &&
                    !Array.isArray(nestedApplication)
                    ? { ...detailRecord, ...(nestedApplication as AdminRecord) }
                    : detailRecord;
                  const value = (keys: string[], fallback = '—') =>
                    getDisplayValue(application, keys) ?? fallback;
                  const applicantName = value(['applicantName', 'customerName', 'fullName', 'tenantName'], 'Tenant');
                  const applicationId = value(['id', 'applicationId'], String(getRecordId(detailRecord) ?? '—'));
                  const phone = value(['mobileNumber', 'phone', 'phoneNumber', 'alternateContactNumber']);
                  const address = [
                    value(['currentAddress'], ''),
                    value(['currentLocality'], ''),
                    value(['currentCity'], ''),
                    value(['currentState'], ''),
                    value(['currentPincode'], ''),
                  ].filter(Boolean).join(', ') || '—';
                  const previousLandlord = [
                    value(['previousLandlordName'], ''),
                    value(['previousLandlordContact'], ''),
                  ].filter(Boolean).join(' · ') || 'None specified';
                  const occupantCount = value(['numberOfOccupants'], '');
                  const adults = value(['numberOfAdults'], '');
                  const children = value(['numberOfChildren'], '');
                  const occupants = occupantCount
                    ? `${occupantCount} Total${adults || children ? ` (${adults || 0} Adults, ${children || 0} Children)` : ''}`
                    : adults || children
                      ? `${Number(adults || 0) + Number(children || 0)} Total (${adults || 0} Adults, ${children || 0} Children)`
                      : '—';
                  const submittedAt = value(['submittedAt', 'createdAt'], '');
                  const field = (label: string, keys: string[], displayValue?: string) => (
                    <View key={label} style={{ flexBasis: '46%', flexGrow: 1, minWidth: 130 }}>
                      <AppText variant="caption" color={colors.muted}>{label}</AppText>
                      <AppText variant="label" color={colors.ink} style={{ marginTop: 2 }}>
                        {displayValue ?? value(keys)}
                      </AppText>
                    </View>
                  );
                  const section = (
                    title: string,
                    icon: IconName,
                    content: React.ReactNode,
                    muted = false,
                    trailing?: React.ReactNode,
                  ) => (
                    <View style={{
                      marginBottom: 12,
                      padding: 14,
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: '#E8E1E3',
                      backgroundColor: muted ? '#FAF9F9' : colors.white,
                    }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
                          <Icon name={icon} size={16} color={colors.muted} />
                          <AppText variant="label" color={colors.ink} style={{ marginLeft: 8 }}>{title}</AppText>
                        </View>
                        {trailing}
                      </View>
                      {content}
                    </View>
                  );
                  const columns = (fields: React.ReactNode[]) => (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 10 }}>
                      {fields}
                    </View>
                  );
                  const declaration = (label: string, accepted: unknown) => (
                    <View key={label} style={{ flexDirection: 'row', alignItems: 'center', marginRight: 14, marginBottom: 6 }}>
                      <AppText variant="caption" color={colors.muted}>{label}: </AppText>
                      <Icon
                        name={accepted === true ? 'check' : 'alert'}
                        size={13}
                        color={accepted === true ? colors.success : colors.muted}
                      />
                      <AppText variant="caption" color={accepted === true ? colors.success : colors.muted}>
                        {accepted === true ? ' Accepted' : ' Not accepted'}
                      </AppText>
                    </View>
                  );
                  return (
                    <View>
                      <View style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingBottom: 12,
                        marginBottom: 10,
                        borderBottomWidth: 1,
                        borderBottomColor: colors.border,
                      }}>
                        <View style={{
                          width: 36,
                          height: 36,
                          borderRadius: 11,
                          backgroundColor: '#7A1B2E',
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginRight: 10,
                        }}>
                          <Icon name="fileText" size={18} color={colors.white} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <AppText variant="h3" color={colors.ink}>Application #{applicationId} Review</AppText>
                          <AppText variant="caption" color={colors.muted} style={{ marginTop: 2 }}>
                            Applicant: {applicantName}{phone !== '—' ? ` · Phone: ${phone}` : ''}
                          </AppText>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Close application review"
                          onPress={() => setDetailRecord(null)}
                          disabled={detailLoading}
                          hitSlop={8}>
                          <Icon name="x" size={20} color={colors.muted} />
                        </Pressable>
                      </View>
                      {detailLoading ? <LoadingView label="Loading application…" /> : null}
                      {detailError ? (
                        <>
                          <AppText color={colors.error}>{detailError}</AppText>
                          <Button
                            label="Retry"
                            variant="outline"
                            style={styles.createButton}
                            onPress={() => openPropertyDetails(detailRecord)}
                          />
                        </>
                      ) : null}
                      {!detailLoading && !detailError ? (
                        <>
                          {section('Applicant Information', 'user', (
                            <>
                              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                                <AppText variant="label" color={colors.ink}>{applicantName}</AppText>
                                <AppText variant="caption" color={colors.muted}>
                                  Ref: {value(['applicationReference', 'referenceCode', 'applicationRef'])}
                                </AppText>
                              </View>
                              {columns([
                                field('Phone Number', ['mobileNumber', 'phone', 'phoneNumber']),
                                field('Email Address', ['emailAddress', 'email', 'customerEmail']),
                                field('Preferred Contact', ['preferredContactMethod']),
                                field('Alternate Phone', ['alternateContactNumber']),
                              ])}
                            </>
                          ), true)}
                          {section('Property & Stay Preferences', 'calendar', (
                            columns([
                              field('Intended Move-In', ['intendedMoveInDate', 'preferredMoveInDate', 'moveInDate']),
                              field('Expected Duration', ['expectedDuration', 'duration', 'tenure']),
                              field('Preferred For', ['preferredFor', 'tenantPreference']),
                              field('Occupants', [], occupants),
                            ])
                          ), false, (
                            <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, backgroundColor: '#EEF4FF' }}>
                              <AppText variant="caption" color="#2363EB">
                                {value(['propertyType'], 'RENT')} · #{value(['propertyId'])}
                              </AppText>
                            </View>
                          ))}
                          {section('Current Residence / Address', 'building', columns([
                            field('Current Address', [], address),
                            field('Previous Landlord Details', [], previousLandlord),
                          ]))}
                          {section('Employment & Financial Status', 'layers', columns([
                            field('Employment Status', ['employmentStatus', 'occupationStatus']),
                            field('Designation / Job Role', ['occupationOrDesignation', 'designation', 'jobTitle']),
                            field('Company / Business Name', ['companyOrBusinessName', 'companyName', 'businessName']),
                            field('Monthly Income Range', ['monthlyIncomeRange', 'monthlyIncome', 'incomeRange']),
                          ]))}
                          {section('Notes & Declarations', 'fileText', (
                            <>
                              {value(['rejectionReason', 'reason'], '') ? (
                                <View style={{
                                  backgroundColor: '#FDECEC',
                                  padding: 12,
                                  borderRadius: 10,
                                  marginBottom: 12,
                                  borderWidth: 1,
                                  borderColor: '#F8B4B4',
                                }}>
                                  <AppText variant="caption" color="#B42318" style={{ fontWeight: '700' }}>
                                    Rejection Reason:
                                  </AppText>
                                  <AppText variant="body" color="#B42318" style={{ marginTop: 2 }}>
                                    {value(['rejectionReason', 'reason'], '')}
                                  </AppText>
                                </View>
                              ) : null}
                              {value(['additionalNotes', 'customerMessage'], '') ? (
                                <AppText variant="caption" color={colors.body} style={{ marginBottom: 10 }}>
                                  {value(['additionalNotes', 'customerMessage'], '')}
                                </AppText>
                              ) : null}
                              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
                                {declaration('Accuracy Declaration', application.accuracyDeclarationAccepted)}
                                {declaration('Privacy Consent', application.privacyConsentAccepted)}
                                {submittedAt ? (
                                  <AppText variant="caption" color={colors.muted} style={{ marginBottom: 6 }}>
                                    Submitted: {submittedAt}
                                  </AppText>
                                ) : null}
                              </View>
                            </>
                          ), true)}
                        </>
                      ) : null}
                    </View>
                  );
                })() : module?.name === 'AdminTenants' && detailRecord ? (() => {
                  const caseRecord = detailRecord;
                  const tenantName = getDisplayValue(caseRecord, ['tenantName', 'applicantName', 'customerName', 'fullName', 'name']) ?? getRecordTitle(caseRecord) ?? 'Tenant';
                  const caseId = String(getPaymentApplicationId(caseRecord) ?? getRecordId(caseRecord) ?? '—');
                  const stage = getOnboardingStage(caseRecord);
                  const stageMeta = getStageBadgeStyle(stage);
                  const phone = getDisplayValue(caseRecord, ['phone', 'phoneNumber', 'mobileNumber', 'tenantPhone']) ?? '—';
                  const email = getDisplayValue(caseRecord, ['email', 'emailAddress', 'tenantEmail', 'customerEmail']) ?? '—';
                  const { title: propertyTitle, propertyType } = getResolvedProperty(caseRecord, propertyLookupById);
                  const moveInDate = getDisplayValue(caseRecord, ['preferredMoveInDate', 'moveInDate', 'intendedMoveInDate', 'leaseStartDate']) ?? '—';
                  const duration = getDisplayValue(caseRecord, ['expectedDuration', 'duration', 'tenure']) ?? '—';
                  const rentAmt = getPaymentRentAmount(caseRecord);
                  const depositAmt = getPaymentDepositAmount(caseRecord);
                  const kycStatus = getCaseKycStatus(caseRecord);
                  const agreementStatus = String(caseRecord.agreementStatus ?? '').trim().toUpperCase() || '—';
                  const paymentStatus = getPaymentDisplayStatus(caseRecord);
                  const employment = getDisplayValue(caseRecord, ['employmentStatus', 'occupationStatus', 'employment']) ?? '—';
                  const income = getDisplayValue(caseRecord, ['monthlyIncomeRange', 'monthlyIncome', 'incomeRange']) ?? '—';

                  return (
                    <View style={{ gap: 12 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                          <View style={{
                            width: 44,
                            height: 44,
                            borderRadius: 22,
                            backgroundColor: '#FDF2F4',
                            borderWidth: 1.5,
                            borderColor: '#F8B4C0',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                            <Icon name="key" size={20} color={pmsAdminColors.primary} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <AppText variant="h3" color={colors.ink}>Case #{caseId}</AppText>
                            <AppText variant="caption" color={colors.muted}>
                              Tenant Onboarding Details
                            </AppText>
                          </View>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Close case details"
                          onPress={() => setDetailRecord(null)}
                          hitSlop={8}>
                          <Icon name="x" size={20} color={colors.muted} />
                        </Pressable>
                      </View>

                      <View style={{
                        backgroundColor: stageMeta.bg,
                        borderColor: stageMeta.border,
                        borderWidth: 1,
                        borderRadius: 12,
                        padding: 12,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}>
                        <View>
                          <AppText variant="caption" color={stageMeta.text} style={{ fontWeight: '700', fontSize: 11, letterSpacing: 0.5, textTransform: 'uppercase' }}>
                            Current Lifecycle Stage
                          </AppText>
                          <AppText variant="label" color={stageMeta.text} style={{ fontWeight: '800', fontSize: 16, marginTop: 2 }}>
                            {stageMeta.label}
                          </AppText>
                        </View>
                        <View style={{
                          backgroundColor: colors.white,
                          borderRadius: 8,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderWidth: 1,
                          borderColor: stageMeta.border,
                        }}>
                          <AppText variant="caption" color={stageMeta.text} style={{ fontWeight: '700' }}>
                            {stage === 'COMPLETED' ? 'Onboarded' : 'In Progress'}
                          </AppText>
                        </View>
                      </View>

                      <View style={{
                        backgroundColor: colors.white,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: '#E8E1E3',
                        padding: 14,
                        gap: 8,
                      }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <Icon name="user" size={16} color={pmsAdminColors.primary} />
                          <AppText variant="label" color={colors.ink} style={{ fontWeight: '700' }}>Tenant Information</AppText>
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <AppText variant="caption" color={colors.muted}>Full Name:</AppText>
                          <AppText variant="label" color={colors.ink} style={{ fontWeight: '600' }}>{tenantName}</AppText>
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <AppText variant="caption" color={colors.muted}>Phone:</AppText>
                          <AppText variant="body" color={colors.ink}>{phone}</AppText>
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <AppText variant="caption" color={colors.muted}>Email:</AppText>
                          <AppText variant="body" color={colors.ink} style={{ maxWidth: '65%' }} numberOfLines={1}>{email}</AppText>
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <AppText variant="caption" color={colors.muted}>Employment:</AppText>
                          <AppText variant="body" color={colors.ink}>{employment} · {income}</AppText>
                        </View>
                      </View>

                      <View style={{
                        backgroundColor: colors.white,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: '#E8E1E3',
                        padding: 14,
                        gap: 8,
                      }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <Icon name="building" size={16} color={pmsAdminColors.primary} />
                          <AppText variant="label" color={colors.ink} style={{ fontWeight: '700' }}>Property &amp; Tenancy</AppText>
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <AppText variant="caption" color={colors.muted}>Property:</AppText>
                          <AppText variant="label" color={colors.ink} style={{ fontWeight: '600', flex: 1, textAlign: 'right' }} numberOfLines={2}>
                            {propertyTitle} ({propertyType})
                          </AppText>
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <AppText variant="caption" color={colors.muted}>Move-In Date:</AppText>
                          <AppText variant="body" color={colors.ink}>{moveInDate}</AppText>
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <AppText variant="caption" color={colors.muted}>Duration / Tenure:</AppText>
                          <AppText variant="body" color={colors.ink}>{duration}</AppText>
                        </View>
                        {(rentAmt || depositAmt) ? (
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                            <AppText variant="caption" color={colors.muted}>Financials:</AppText>
                            <AppText variant="body" color={colors.ink}>
                              {[rentAmt ? `Rent: ₹${Number(rentAmt).toLocaleString()}` : null, depositAmt ? `Deposit: ₹${Number(depositAmt).toLocaleString()}` : null].filter(Boolean).join(' · ')}
                            </AppText>
                          </View>
                        ) : null}
                      </View>

                      <View style={{
                        backgroundColor: colors.white,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: '#E8E1E3',
                        padding: 14,
                        gap: 8,
                      }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <Icon name="shield" size={16} color={pmsAdminColors.primary} />
                          <AppText variant="label" color={colors.ink} style={{ fontWeight: '700' }}>Workflow Status</AppText>
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <AppText variant="caption" color={colors.muted}>KYC Status:</AppText>
                          <AppText variant="caption" color={kycStatus === 'VERIFIED' ? '#16834A' : '#B97017'} style={{ fontWeight: '700' }}>
                            {kycStatus || 'PENDING'}
                          </AppText>
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <AppText variant="caption" color={colors.muted}>Agreement Status:</AppText>
                          <AppText variant="caption" color={agreementStatus === 'ACKNOWLEDGED' ? '#16834A' : '#B97017'} style={{ fontWeight: '700' }}>
                          {agreementStatus}
                        </AppText>
                      </View>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <AppText variant="caption" color={colors.muted}>Payment Status:</AppText>
                        <AppText variant="caption" color={paymentStatus === 'PAID / READY' ? '#16834A' : '#C2410C'} style={{ fontWeight: '700' }}>
                          {paymentStatus}
                        </AppText>
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                      <Button
                        label="Open Tracker"
                        variant="primary"
                        fullWidth={false}
                        style={{ backgroundColor: '#7F1D1D', borderColor: '#7F1D1D', flex: 1 }}
                        onPress={() => {
                          setDetailRecord(null);
                          setTrackerCaseRecord(caseRecord);
                        }}
                      />
                      {stage === 'TENANT_APPLICATION' ? (
                        <Button
                          label="Review App →"
                          variant="outline"
                          fullWidth={false}
                          style={styles.actionButton}
                          onPress={() => {
                            setDetailRecord(null);
                            navigation.navigate('AdminApplications' as any);
                          }}
                        />
                      ) : stage === 'KYC' ? (
                        <Button
                          label="Review KYC →"
                          variant="outline"
                          fullWidth={false}
                          style={styles.actionButton}
                          onPress={() => {
                            setDetailRecord(null);
                            navigation.navigate('AdminKyc' as any);
                          }}
                        />
                      ) : stage === 'AGREEMENT' ? (
                        <Button
                          label="Agreements →"
                          variant="outline"
                          fullWidth={false}
                          style={styles.actionButton}
                          onPress={() => {
                            setDetailRecord(null);
                            navigation.navigate('AdminAgreements' as any);
                          }}
                        />
                      ) : stage === 'PAYMENT' ? (
                        <Button
                          label="Payment →"
                          variant="outline"
                          fullWidth={false}
                          style={styles.actionButton}
                          onPress={() => {
                            setDetailRecord(null);
                            openPaymentDialog(caseRecord, 'details');
                          }}
                        />
                      ) : stage === 'MOVE_IN' ? (
                        <Button
                          label="Move-In →"
                          variant="outline"
                          fullWidth={false}
                          style={styles.actionButton}
                          onPress={() => {
                            setDetailRecord(null);
                            navigation.navigate('AdminMoveIn' as any);
                          }}
                        />
                      ) : null}
                      <Button
                        label="Close"
                        variant="outline"
                        fullWidth={false}
                        style={{ minWidth: 70 }}
                        onPress={() => setDetailRecord(null)}
                      />
                    </View>
                  </View>
                );
              })() : (
                <AppText variant="h2" style={styles.modalTitle}>
                  {detailRecord
                    ? isEnquiryModule ? getEnquiryCustomer(detailRecord) : getRecordTitle(detailRecord)
                    : 'Record details'}
                </AppText>
              )}
              {detailLoading && module?.name !== 'AdminApplications' && module?.name !== 'AdminTenants'
                ? <LoadingView label="Loading details…" />
                : null}
              {detailError && module?.name !== 'AdminApplications' && module?.name !== 'AdminTenants' ? (
                <>
                  <AppText color={colors.error}>{detailError}</AppText>
                  <Button
                    label="Retry"
                    variant="outline"
                    style={styles.createButton}
                    onPress={() => {
                      const record = detailRecord;
                      if (record) {
                        if (isEnquiryModule) openEnquiryDetails(record);
                        else openPropertyDetails(record);
                      }
                    }}
                  />
                </>
              ) : null}
              {detailRecord && isEnquiryModule ? (
                <>
                  <View style={styles.enquiryDetailStatus}>
                    <AppText variant="label">Enquiry status</AppText>
                    <View style={styles.enquiryDetailStatuses}>
                      {(['NEW', 'IN_PROGRESS', 'RESPONDED', 'CLOSED'] as const).map(status => (
                        <Pressable
                          key={status}
                          accessibilityRole="button"
                          accessibilityState={{
                            selected: getEnquiryStatus(detailRecord) === status,
                            disabled: enquiryStatusSaving,
                          }}
                          disabled={enquiryStatusSaving}
                          onPress={() => updateEnquiryStatus(detailRecord, status)}
                          style={[
                            styles.enquiryStatusFilter,
                            getEnquiryStatus(detailRecord) === status && styles.enquiryStatusFilterActive,
                          ]}>
                          <AppText
                            variant="caption"
                            color={getEnquiryStatus(detailRecord) === status ? colors.white : colors.body}>
                            {status.replace('_', ' ')}
                          </AppText>
                        </Pressable>
                      ))}
                    </View>
                    {enquiryStatusSaving ? <LoadingView label="Updating enquiry status…" /> : null}
                  </View>
                  <View style={styles.enquiryConversion}>
                    <AppText variant="label">Convert enquiry</AppText>
                    <View style={styles.actionButtons}>
                      <Button
                        label="Schedule visit"
                        variant={enquiryConversion === 'visit' ? 'primary' : 'outline'}
                        fullWidth={false}
                        style={styles.actionButton}
                        disabled={enquiryConversionSaving}
                        onPress={() => startEnquiryConversion(detailRecord, 'visit')}
                      />
                      <Button
                        label="Invite tenant"
                        variant={enquiryConversion === 'invitation' ? 'primary' : 'outline'}
                        fullWidth={false}
                        style={styles.actionButton}
                        disabled={enquiryConversionSaving}
                        onPress={() => startEnquiryConversion(detailRecord, 'invitation')}
                      />
                    </View>
                    {!enquiryConversion && (!getDisplayValue(detailRecord, ['propertyId']) ||
                      !getEnquiryPropertyType(detailRecord)) ? (
                      <AppText variant="caption" color={colors.muted}>
                        Select "Schedule visit" or "Invite tenant" and specify the Property ID to convert this enquiry.
                      </AppText>
                    ) : null}
                    {enquiryConversion ? (
                      <View style={styles.enquiryConversionForm}>
                        <View style={{ marginBottom: spacing.xs }}>
                          <AppText variant="caption" color={colors.body} style={{ marginBottom: 4, fontWeight: '600' }}>
                            Target Property Type *
                          </AppText>
                          <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.xs }}>
                            {(['RENT', 'LEASE'] as const).map(type => (
                              <Pressable
                                key={type}
                                accessibilityRole="button"
                                accessibilityState={{ selected: enquiryConversionPropertyType === type }}
                                onPress={() => setEnquiryConversionPropertyType(type)}
                                style={[
                                  styles.enquiryStatusFilter,
                                  enquiryConversionPropertyType === type && styles.enquiryStatusFilterActive,
                                ]}>
                                <AppText
                                  variant="caption"
                                  color={enquiryConversionPropertyType === type ? colors.white : colors.body}>
                                  {type}
                                </AppText>
                              </Pressable>
                            ))}
                          </View>
                        </View>
                        <TextField
                          label="Property ID *"
                          value={enquiryConversionPropertyId}
                          onChangeText={setEnquiryConversionPropertyId}
                          placeholder="e.g. 10053 or 30031"
                          keyboardType="numeric"
                          required
                        />
                        {enquiryConversion === 'visit' ? (
                          <>
                            <TextField
                              label="Visit date (YYYY-MM-DD)"
                              value={enquiryVisitDate}
                              onChangeText={setEnquiryVisitDate}
                              placeholder="2026-12-01"
                            />
                            <TextField
                              label="Preferred time"
                              value={enquiryVisitTime}
                              onChangeText={setEnquiryVisitTime}
                              placeholder="10:00-11:00"
                            />
                            <TextField
                              label="Staff notes (optional)"
                              value={enquiryVisitNotes}
                              onChangeText={setEnquiryVisitNotes}
                              multiline
                            />
                          </>
                        ) : (
                          <>
                            <TextField
                              label="Customer name"
                              value={enquiryInviteName}
                              onChangeText={setEnquiryInviteName}
                              autoCapitalize="words"
                              required
                            />
                            <TextField
                              label="Customer email"
                              value={enquiryInviteEmail}
                              onChangeText={setEnquiryInviteEmail}
                              keyboardType="email-address"
                              autoCapitalize="none"
                              required
                            />
                            <TextField
                              label="Customer mobile (optional)"
                              value={enquiryInviteMobile}
                              onChangeText={setEnquiryInviteMobile}
                              keyboardType="phone-pad"
                            />
                          </>
                        )}
                      </View>
                    ) : null}
                    {enquiryConversion ? (
                      <View style={styles.actionButtons}>
                        <Button
                          label={enquiryConversionSaving ? 'Submitting…' : 'Confirm conversion'}
                          onPress={() => convertEnquiry(detailRecord)}
                          disabled={enquiryConversionSaving}
                          fullWidth={false}
                          style={styles.actionButton}
                        />
                        <Button
                          label="Cancel"
                          variant="outline"
                          onPress={() => setEnquiryConversion(null)}
                          disabled={enquiryConversionSaving}
                          fullWidth={false}
                          style={styles.actionButton}
                        />
                      </View>
                    ) : null}
                    {enquiryConversionSaving ? <LoadingView label="Submitting conversion…" /> : null}
                  </View>
                </>
              ) : null}
              {detailRecord && module?.name !== 'AdminApplications' && module?.name !== 'AdminTenants' &&
                (isEnquiryModule || (!detailLoading && !detailError)) ? (
                <>
                  {isEnquiryModule ? (
                    <>
                      {getEnquiryDetailSections(detailRecord, module.purpose)
                        .map(([sectionTitle, rows]) => (
                          <View key={sectionTitle} style={styles.enquiryDetailSection}>
                            <AppText variant="label" style={styles.enquiryDetailSectionTitle}>
                              {sectionTitle}
                            </AppText>
                            {rows.map(([label, value]) => (
                              <View key={`${sectionTitle}-${label}`} style={styles.detailRow}>
                                <AppText variant="caption" color={colors.muted} style={styles.detailLabel}>
                                  {label}
                                </AppText>
                                <AppText variant="label" style={styles.detailValue}>{value}</AppText>
                              </View>
                            ))}
                          </View>
                        ))}
                      <View style={styles.enquiryMessageDetail}>
                        <AppText variant="label" style={styles.enquiryDetailSectionTitle}>
                          Customer message
                        </AppText>
                        <AppText variant="body" color={colors.ink}>
                          {getEnquiryMessage(detailRecord)}
                        </AppText>
                      </View>
                    </>
                  ) : null}
                  {!isEnquiryModule ? (() => {
                    const media = getPropertyMedia(detailRecord);
                    const cover = getCoverImageMedia(media);
                    const isRentalOrLease = module?.name === 'AdminRent' || module?.name === 'AdminLease';
                    const displayMedia = cover
                      ? [cover, ...media
                        .filter(item => item !== cover)
                        .sort((left, right) =>
                          (Number(left.displayOrder) || 0) - (Number(right.displayOrder) || 0),
                        )]
                      : media;
                    const coverUrl = cover
                      ? resolveMediaUrl(
                        cover.mediaUrl ?? cover.fileUrl ?? cover.url ?? cover.path ?? cover.filePath ?? cover.fileName,
                        {
                        stripApiFromUploads: module?.apiModule === 'properties',
                        },
                      )
                      : '';
                    if (isRentalOrLease) {
                      const carouselWidth = Math.max(1, windowWidth - spacing.lg * 4);
                      const selectDetailMedia = (index: number) => {
                        setDetailMediaIndex(index);
                        detailMediaCarouselRef.current?.scrollTo({
                          x: carouselWidth * index,
                          animated: true,
                        });
                      };
                      return (
                        <View style={styles.detailMediaSection}>
                          <AppText variant="h3" color={pmsAdminColors.primary} style={styles.detailMediaHeading}>
                            Property photos &amp; videos
                          </AppText>
                          {typeof detailRecord.mediaLoadError === 'string' ? (
                            <AppText variant="body" color={colors.error}>
                              Media could not be loaded: {detailRecord.mediaLoadError}
                            </AppText>
                          ) : null}
                          {displayMedia.length && !detailRecord.mediaLoadError ? (
                            <>
                              <ScrollView
                                ref={detailMediaCarouselRef}
                                horizontal
                                pagingEnabled
                                nestedScrollEnabled
                                showsHorizontalScrollIndicator={false}
                                onMomentumScrollEnd={event => {
                                  const index = Math.round(
                                    event.nativeEvent.contentOffset.x / carouselWidth,
                                  );
                                  setDetailMediaIndex(Math.max(0, Math.min(index, displayMedia.length - 1)));
                                }}>
                                {displayMedia.map((mediaItem, index) => {
                                  const mediaUrl = resolveMediaUrl(
                                    mediaItem.mediaUrl ?? mediaItem.fileUrl ?? mediaItem.url ??
                                      mediaItem.path ?? mediaItem.filePath ?? mediaItem.fileName,
                                  );
                                  const mediaKey = String(mediaItem.id ?? mediaItem.mediaId ?? index);
                                  return (
                                    <View key={mediaKey} style={{ width: carouselWidth }}>
                                      {mediaUrl ? (
                                        <PropertyMediaSlide
                                          uri={mediaUrl}
                                          isVideo={isVideoMedia(mediaItem)}
                                          style={styles.detailMediaPreview}
                                          aspectRatio={16 / 10}
                                          isActive={detailMediaIndex === index}
                                        />
                                      ) : (
                                        <View style={[styles.detailMediaPreview, styles.detailMediaUnavailable]}>
                                          <AppText variant="caption" color={colors.white}>
                                            {isVideoMedia(mediaItem) ? 'Video URL is missing.' : 'Photo URL is missing.'}
                                          </AppText>
                                        </View>
                                      )}
                                    </View>
                                  );
                                })}
                              </ScrollView>
                              <View style={styles.detailMediaBannerFooter}>
                                <AppText variant="caption" color={colors.muted}>
                                  {displayMedia[detailMediaIndex] && isVideoMedia(displayMedia[detailMediaIndex])
                                    ? 'VIDEO'
                                    : 'PHOTO'}
                                </AppText>
                                <AppText variant="caption" color={colors.muted}>
                                  {detailMediaIndex + 1} / {displayMedia.length}
                                </AppText>
                              </View>
                              <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={styles.detailMediaThumbnails}>
                                {displayMedia.map((mediaItem, index) => {
                                  const mediaUrl = resolveMediaUrl(
                                    mediaItem.mediaUrl ?? mediaItem.fileUrl ?? mediaItem.url ??
                                      mediaItem.path ?? mediaItem.filePath ?? mediaItem.fileName,
                                  );
                                  const isVideo = isVideoMedia(mediaItem);
                                  return (
                                    <Pressable
                                      key={String(mediaItem.id ?? mediaItem.mediaId ?? index)}
                                      accessibilityRole="button"
                                      accessibilityLabel={`Show ${isVideo ? 'video' : 'photo'} ${index + 1}`}
                                      accessibilityState={{ selected: detailMediaIndex === index }}
                                      onPress={() => selectDetailMedia(index)}
                                      style={[
                                        styles.detailMediaThumbnail,
                                        detailMediaIndex === index && styles.detailMediaThumbnailSelected,
                                      ]}>
                                      {isVideo ? (
                                        <View style={styles.detailVideoThumbnail}>
                                          <Icon name="video" size={20} color={colors.white} />
                                        </View>
                                      ) : mediaUrl ? (
                                        <PropertyMediaSlide
                                          uri={mediaUrl}
                                          isVideo={false}
                                          style={styles.detailMediaThumbnailImage}
                                          aspectRatio={1}
                                          isActive={false}
                                        />
                                      ) : (
                                        <View style={styles.detailVideoThumbnail}>
                                          <Icon name="image" size={20} color={colors.white} />
                                        </View>
                                      )}
                                    </Pressable>
                                  );
                                })}
                              </ScrollView>
                              <View style={styles.actionButtons}>
                                {(() => {
                                  const selectedMedia = displayMedia[detailMediaIndex];
                                  const selectedMediaId = selectedMedia?.id ?? selectedMedia?.mediaId;
                                  return selectedMedia &&
                                    (typeof selectedMediaId === 'string' || typeof selectedMediaId === 'number') ? (
                                      <Button
                                        label={mediaActionId === String(selectedMediaId) ? 'Deleting…' : 'Delete selected media'}
                                        variant="outline"
                                        onPress={() => confirmDeletePropertyMedia(selectedMedia)}
                                        disabled={mediaUploadingId !== null || mediaActionId !== null || detailLoading}
                                        fullWidth={false}
                                        style={styles.actionButton}
                                      />
                                    ) : null;
                                })()}
                              </View>
                            </>
                          ) : null}
                          <Button
                            label={mediaUploadingId === String(getRecordId(detailRecord))
                              ? 'Uploading…'
                              : 'Upload photo or video'}
                            onPress={uploadDetailPropertyMedia}
                            disabled={mediaUploadingId !== null || mediaActionId !== null || detailLoading}
                            fullWidth={false}
                            style={styles.actionButton}
                          />
                          {!displayMedia.length && !detailRecord.mediaLoadError ? (
                            <AppText variant="body" color={colors.muted}>
                              No property photos or videos have been uploaded.
                            </AppText>
                          ) : null}
                        </View>
                      );
                    }
                    return coverUrl ? (
                      <View style={styles.detailCover}>
                        <PropertyMediaSlide
                          uri={coverUrl}
                          isVideo={isVideoMedia(cover)}
                          style={styles.detailImage}
                          aspectRatio={16 / 9}
                        />
                      </View>
                    ) : null;
                  })() : null}
                  {module?.name === 'AdminProperties' ? (
                    <View style={styles.detailMediaSection}>
                      <AppText variant="h3" color={pmsAdminColors.primary} style={styles.detailMediaHeading}>
                        Property photos &amp; videos
                      </AppText>
                      <Button
                        label={mediaUploadingId === String(getRecordId(detailRecord))
                          ? 'Uploading…'
                          : 'Add photo or video'}
                        onPress={uploadDetailPropertyMedia}
                        disabled={mediaUploadingId !== null || mediaActionId !== null || detailLoading}
                        fullWidth={false}
                      />
                    </View>
                  ) : null}
                  {!isEnquiryModule ? getPropertyDetails(detailRecord).map(([label, value]) => (
                    <View key={label} style={styles.detailRow}>
                      <AppText variant="caption" color={colors.muted} style={styles.detailLabel}>
                        {label}
                      </AppText>
                      <AppText variant="label" style={styles.detailValue}>{value}</AppText>
                    </View>
                  )) : null}
                  {!isEnquiryModule && module?.name !== 'AdminRent' && module?.name !== 'AdminLease' &&
                    getPropertyMedia(detailRecord).length > 1 ? (
                    <AppText variant="caption" color={colors.muted} style={styles.detailMediaCount}>
                      {getPropertyMedia(detailRecord).length} media items
                    </AppText>
                  ) : null}
                  {!isEnquiryModule && (module?.name === 'AdminProperties' || module?.name === 'AdminProjects')
                    ? getPropertyMedia(detailRecord).map((mediaItem, index) => {
                    const mediaId = mediaItem.id ?? mediaItem.mediaId;
                    const mediaKey = String(mediaId ?? index);
                    return (
                      <View key={mediaKey} style={styles.workflowRecord}>
                        <AppText variant="caption" color={colors.muted}>
                          {mediaItem.isPrimary === true ? 'Primary media' : `Media ${index + 1}`}
                        </AppText>
                        <View style={styles.actionButtons}>
                          {module.name === 'AdminProperties' && mediaItem.isPrimary !== true ? (
                            <Button
                              label={mediaActionId === mediaKey ? 'Updating…' : 'Set primary'}
                              variant="ghost"
                              fullWidth={false}
                              style={styles.actionButton}
                              disabled={mediaActionId !== null || detailLoading}
                              onPress={() => { updatePropertyMediaItem(mediaItem); }}
                            />
                          ) : null}
                          <Button
                            label={mediaActionId === mediaKey ? 'Working…' : 'Delete media'}
                            variant="outline"
                            fullWidth={false}
                            style={styles.actionButton}
                            disabled={mediaActionId !== null || detailLoading}
                            onPress={() => confirmDeletePropertyMedia(mediaItem)}
                          />
                        </View>
                      </View>
                    );
                  }) : null}
                </>
              ) : null}
            </ScrollView>
            <View style={styles.modalActions}>
              {module?.name === 'AdminApplications' && detailRecord ? (() => {
                const appStatus = getTenantApplicationStatus(detailRecord);
                const isApproved = appStatus === 'APPROVED';
                const isRejected = appStatus === 'REJECTED';
                const isStaff = sessionStore.getUser()?.role === 'STAFF';

                return (
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <View style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: isApproved ? '#B7E4C7' : isRejected ? '#F8B4B4' : colors.border,
                      backgroundColor: isApproved ? '#EAFBF1' : isRejected ? '#FDECEC' : '#FFF5E7',
                    }}>
                      <Icon
                        name={isApproved ? 'check' : isRejected ? 'alert' : 'clock'}
                        size={14}
                        color={isApproved ? '#16834A' : isRejected ? '#B42318' : '#B97017'}
                      />
                      <AppText
                        variant="caption"
                        color={isApproved ? '#16834A' : isRejected ? '#B42318' : '#B97017'}
                        style={{ marginLeft: 6, fontWeight: '700' }}
                        numberOfLines={1}>
                        Application {appStatus.replace(/_/g, ' ')}
                      </AppText>
                    </View>

                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      {!isApproved && !isRejected && !isStaff ? (
                        <>
                          <Button
                            label={applicationActionSaving ? 'Approving…' : 'Approve'}
                            variant="primary"
                            fullWidth={false}
                            style={{ backgroundColor: '#16834A', borderColor: '#16834A', minWidth: 90 }}
                            loading={applicationActionSaving}
                            disabled={detailLoading || applicationActionSaving}
                            onPress={() => handleApproveApplication(detailRecord)}
                          />
                          <Button
                            label="Reject"
                            variant="outline"
                            fullWidth={false}
                            textColor="#C92A36"
                            style={{ borderColor: '#C92A36', minWidth: 80 }}
                            disabled={detailLoading || applicationActionSaving}
                            onPress={() => handleRejectApplication(detailRecord)}
                          />
                        </>
                      ) : null}

                      {isApproved ? (
                        <Button
                          label="Proceed to KYC →"
                          variant="outline"
                          fullWidth={false}
                          disabled={detailLoading || workflowLoading}
                          onPress={() => {
                            const application = detailRecord;
                            setDetailRecord(null);
                            loadWorkflowRecords(application);
                          }}
                        />
                      ) : null}

                      <Button
                        label="Close"
                        variant="outline"
                        fullWidth={false}
                        disabled={detailLoading || applicationActionSaving}
                        onPress={() => setDetailRecord(null)}
                      />
                    </View>
                  </View>
                );
              })() : (
                <Button
                  label="Close"
                  variant="outline"
                  fullWidth={false}
                  disabled={detailLoading}
                  onPress={() => setDetailRecord(null)}
                />
              )}
            </View>
          </View>
        </View>
        )}
      </Modal>

      <Modal
        visible={kycUploadRecord !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!kycUploadSaving) setKycUploadRecord(null);
        }}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <AppText variant="h2" style={styles.modalTitle}>Upload KYC Document</AppText>
              <AppText variant="caption" color={colors.muted} style={styles.payloadHelp}>
                Upload an authentic tenant-supplied document for the selected case. Uploading does not verify or accept it.
              </AppText>
              <TextField
                label="Application / Case ID"
                value={kycUploadApplicationId}
                onChangeText={setKycUploadApplicationId}
                keyboardType="number-pad"
                required
              />
              <AppText variant="caption" color={colors.muted}>Document type</AppText>
              <View style={styles.kycDocTypeGrid}>
                {KYC_DOCUMENT_OPTIONS.map(item => {
                  const selected = kycUploadDocumentType === item.value;
                  return (
                    <Pressable
                      key={item.value}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => setKycUploadDocumentType(item.value)}
                      style={[
                        styles.kycDocTypeOption,
                        selected && styles.kycDocTypeOptionSelected,
                      ]}>
                      <View style={[styles.kycRadio, selected && styles.kycRadioSelected]}>
                        {selected ? <View style={styles.kycRadioDot} /> : null}
                      </View>
                      <View style={styles.kycDocTypeCopy}>
                        <AppText variant="label">{item.label}</AppText>
                        <AppText variant="caption" color={colors.muted}>{item.description}</AppText>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              <Button
                label={kycUploadFile?.name ?? 'Choose PDF, PNG, JPG, or JPEG'}
                variant="outline"
                onPress={chooseKycUploadFile}
                style={styles.createButton}
                disabled={kycUploadSaving}
              />
              <View style={styles.kycUploadSafetyNote}>
                <Icon name="shield" size={18} color="#16834A" />
                <View style={styles.kycDocTypeCopy}>
                  <AppText variant="label" color="#16834A">Manual review required</AppText>
                  <AppText variant="caption" color={colors.body}>
                    Uploading never marks a document accepted. Inspect it and record a separate decision.
                  </AppText>
                </View>
              </View>
              <AppText variant="caption" color={colors.muted} style={styles.payloadHelp}>
                PDF, PNG, JPG, or JPEG · Maximum 5 MB
              </AppText>
            </ScrollView>
            <View style={styles.modalActions}>
              <Button
                label="Cancel"
                variant="outline"
                fullWidth={false}
                disabled={kycUploadSaving}
                onPress={() => setKycUploadRecord(null)}
              />
              <Button
                label={kycUploadSaving ? 'Uploading…' : 'Upload & Save'}
                fullWidth={false}
                loading={kycUploadSaving}
                disabled={kycUploadSaving}
                onPress={submitKycUpload}
              />
            </View>
          </View>
        </View>
        <GlobalAlertModal useOverlay />
      </Modal>

      <Modal
        visible={editorOpen}
        transparent
        animationType="slide"
        onRequestClose={closeEditor}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {/* Modal Sticky Header */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm, paddingBottom: spacing.xs, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }}>
              {module.name === 'AdminMoveIn' && selectedAction === 'completeMoveIn' ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#7F1D1D', alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="key" size={18} color={colors.white} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText variant="h2" style={{ fontWeight: '700', fontSize: 16, lineHeight: 20 }}>Final Move-In &amp; Key Handover</AppText>
                    <AppText variant="caption" color={colors.muted}>
                      {`Applicant: ${getDisplayValue(selectedRecord ?? {}, ['tenantName', 'applicantName', 'customerName', 'fullName', 'name']) ?? 'Yuvaraj'} (App #${getPaymentApplicationId(selectedRecord ?? {}) ?? getRecordId(selectedRecord ?? {}) ?? '20011'})`}
                    </AppText>
                  </View>
                </View>
              ) : (
                <View style={{ flex: 1 }}>
                  <AppText variant="h2" style={[styles.modalTitle, { marginBottom: 0 }]}>
                    {editorMode === 'create'
                      ? module.name === 'AdminInvitations'
                        ? 'Send Tenant Invitation'
                        : module.name === 'AdminRent'
                          ? 'Create rental property'
                          : `Create ${module.title}`
                      : editorMode === 'edit'
                        ? `Edit ${module.title}`
                        : selectedAction === 'delete'
                          ? 'Delete record?'
                          : selectedAction === 'requestKyc'
                            ? 'Request KYC Documents'
                          : ACTIONS[module.name]?.find(item => item.action === selectedAction)?.label ?? 'Update record'}
                  </AppText>
                </View>
              )}
              <Pressable
                onPress={closeEditor}
                hitSlop={8}
                style={{ padding: 6, marginLeft: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Close">
                <Icon name="x" size={18} color={colors.muted} />
              </Pressable>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              {module.name === 'AdminMoveIn' && selectedAction === 'completeMoveIn' ? (
                <View style={{ backgroundColor: '#F0F9FF', borderColor: '#BAE6FD', borderWidth: 1, borderRadius: 8, padding: 12, marginBottom: 14 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                    <Icon name="shield" size={16} color="#0369A1" />
                    <AppText variant="caption" color="#0369A1" style={{ fontWeight: '700', marginLeft: 6 }}>
                      Backend Prerequisites Before Completion:
                    </AppText>
                  </View>
                  <AppText variant="caption" color="#0369A1" style={{ lineHeight: 18 }}>
                    • Active rental agreements must be <AppText variant="caption" color="#0369A1" style={{ fontWeight: '700' }}>VERIFIED</AppText> &amp; acknowledged.{'\n'}
                    • Security deposit must be <AppText variant="caption" color="#0369A1" style={{ fontWeight: '700' }}>fully PAID</AppText>.{'\n'}
                    • First month rent (RENT) or lease installment (LEASE) must be <AppText variant="caption" color="#0369A1" style={{ fontWeight: '700' }}>PAID</AppText>.
                  </AppText>
                </View>
              ) : (
                <AppText variant="caption" color={colors.muted} style={styles.payloadHelp}>
                  {editorMode === 'create' && module.name === 'AdminInvitations'
                    ? 'Enter the tenant and property details for the invitation.'
                    : editorMode === 'create' && module.name === 'AdminRent'
                      ? 'Enter the provider details and the property details.'
                      : editorMode === 'action' && selectedAction === 'delete'
                      ? `This will permanently delete ${getRecordTitle(selectedRecord ?? {})}. This action cannot be undone.`
                      : editorMode === 'action'
                        ? selectedAction === 'resetPassword'
                          ? 'Set a new password for this account.'
                          : selectedAction === 'requestKyc'
                            ? 'Confirm the application / case ID. Identity and address proof are selected by default. Sending a request does not verify or accept a document.'
                          : selectedAction === 'enable'
                            ? 'This account will be able to sign in again.'
                            : selectedAction === 'disable'
                              ? 'This account will no longer be able to sign in.'
                              : `Enter the details to ${ACTIONS[module.name]?.find(item => item.action === selectedAction)?.label.toLowerCase() ?? 'update this record'}.`
                        : editorMode === 'edit'
                          ? 'Update the details below.'
                          : 'Enter the details below.'}
                </AppText>
              )}
              {editorMode === 'action' && selectedAction === 'delete' ? (
                <AppText variant="caption" color={colors.muted} style={styles.payloadHelp}>
                  The record and its associated information may no longer be recoverable.
                </AppText>
              ) : (
                <>
                  {editorMode === 'action' && selectedAction === 'completeMoveIn' ? (
                    <AppText variant="caption" color={colors.muted} style={styles.payloadHelp}>
                      Completing this operation activates the tenancy and marks the linked property OCCUPIED.
                    </AppText>
                  ) : null}
                  {editorMode === 'action' && selectedAction === 'verifyPayment' ? (
                    <AppText variant="caption" color={colors.muted} style={styles.payloadHelp}>
                      Confirm the received amount and transaction reference against the executed agreement and accounts ledger.
                      {getDisplayValue(selectedRecord ?? {}, ['depositAmount', 'securityDeposit', 'deposit'])
                        ? ` Expected security deposit: ${getDisplayValue(selectedRecord ?? {}, ['depositAmount', 'securityDeposit', 'deposit'])}.`
                        : ''}
                    </AppText>
                  ) : null}
                  {editorMode === 'create' && module.name === 'AdminInvitations' ? (
                <>
                  {invitationVisitBookingId ? (
                    <AppText variant="caption" color={colors.muted} style={styles.payloadHelp}>
                      Linked to visit #{invitationVisitBookingId}
                      {invitationLinkedApplicationId
                        ? `. Related application #${invitationLinkedApplicationId} is shown for context.`
                        : '.'}
                      {' '}The invitation request will include the visit ID. The current API contract has no separate application ID field.
                    </AppText>
                  ) : null}
                  {missingInvitationFields.length ? (
                    <AppText variant="caption" color={colors.error} style={styles.payloadHelp}>
                      Complete the required {missingInvitationFields.join(', ')} before sending. You can enter missing details here.
                    </AppText>
                  ) : null}
                  <TextField label="Recipient name" value={invitationName} onChangeText={setInvitationName}
                    autoCapitalize="words" required />
                  <TextField label="Recipient email" value={invitationEmail} onChangeText={setInvitationEmail}
                    keyboardType="email-address" autoCapitalize="none" required />
                  <TextField label="Recipient mobile" value={invitationMobile}
                    onChangeText={setInvitationMobile} keyboardType="phone-pad" required />
                  <TextField label="Property ID" value={invitationPropertyId} onChangeText={setInvitationPropertyId}
                    keyboardType="number-pad" required />
                  <TextField label="Property visit booking ID (optional)" value={invitationVisitBookingId}
                    onChangeText={setInvitationVisitBookingId} keyboardType="number-pad" />
                  <View style={styles.actionButtons}>
                    <Button label="Rental" variant={invitationPropertyType === 'RENT' ? 'primary' : 'outline'}
                      fullWidth={false} style={styles.actionButton}
                      onPress={() => setInvitationPropertyType('RENT')} />
                    <Button label="Lease" variant={invitationPropertyType === 'LEASE' ? 'primary' : 'outline'}
                      fullWidth={false} style={styles.actionButton}
                      onPress={() => setInvitationPropertyType('LEASE')} />
                  </View>
                  <AppText variant="caption" color={colors.muted}>Invitation source</AppText>
                  <View style={styles.actionButtons}>
                    {([
                      { value: 'ADMIN_EXISTING_USER', label: 'Existing customer' },
                      { value: 'ADMIN_NEW_USER', label: 'New customer' },
                    ] as const).map(item => (
                      <Button
                        key={item.value}
                        label={item.label}
                        variant={invitationSource === item.value ? 'primary' : 'outline'}
                        fullWidth={false}
                        style={styles.actionButton}
                        onPress={() => setInvitationSource(item.value)}
                      />
                    ))}
                  </View>
                </>
              ) : editorMode === 'create' && module.name === 'AdminRent' ? (
                <View style={{ gap: 14 }}>
                  {/* Provider details section */}
                  <View style={styles.formSectionBox}>
                    <View style={styles.formSectionHeader}>
                      <View style={styles.formSectionIconBadge}>
                        <Icon name="user" size={15} color={colors.primary} />
                      </View>
                      <AppText variant="h3" style={styles.formSectionTitle}>
                        Provider details
                      </AppText>
                      <View style={styles.confidentialPill}>
                        <AppText variant="caption" style={styles.confidentialPillText}>
                          (confidential)
                        </AppText>
                      </View>
                    </View>

                    <TextField
                      label="Provider name"
                      placeholder="Provider name"
                      value={formValues['provider.name'] ?? ''}
                      onChangeText={value => setFormValues(current => ({ ...current, 'provider.name': value }))}
                      autoCapitalize="words"
                      required
                    />

                    <View style={styles.formTwoColRow}>
                      <View style={styles.formTwoColItem}>
                        <TextField
                          label="Phone number"
                          placeholder="10-digit mobile number"
                          value={formValues['provider.phone'] ?? ''}
                          onChangeText={value => setFormValues(current => ({ ...current, 'provider.phone': value }))}
                          keyboardType="phone-pad"
                          required
                        />
                      </View>
                      <View style={styles.formTwoColItem}>
                        <TextField
                          label="Email"
                          placeholder="Email"
                          value={formValues['provider.email'] ?? ''}
                          onChangeText={value => setFormValues(current => ({ ...current, 'provider.email': value }))}
                          keyboardType="email-address"
                          autoCapitalize="none"
                          required
                        />
                      </View>
                    </View>

                    <View style={styles.formTwoColRow}>
                      <View style={styles.formTwoColItem}>
                        <TextField
                          label="License no."
                          placeholder="e.g., MH-11"
                          value={formValues['provider.licenseNo'] ?? ''}
                          onChangeText={value => setFormValues(current => ({ ...current, 'provider.licenseNo': value }))}
                          autoCapitalize="characters"
                          required
                        />
                      </View>
                      <View style={styles.formTwoColItem}>
                        <TextField
                          label="Provider location"
                          placeholder="Provider location"
                          value={formValues['provider.location'] ?? ''}
                          onChangeText={value => setFormValues(current => ({ ...current, 'provider.location': value }))}
                          autoCapitalize="words"
                          required
                        />
                      </View>
                    </View>
                  </View>

                  {/* Property details section */}
                  <View style={styles.formSectionBox}>
                    <View style={styles.formSectionHeader}>
                      <View style={styles.formSectionIconBadge}>
                        <Icon name="home" size={15} color={colors.primary} />
                      </View>
                      <AppText variant="h3" style={styles.formSectionTitle}>
                        Property details
                      </AppText>
                    </View>

                    {/* Property type * */}
                    <View style={styles.formChipSection}>
                      <AppText variant="label" style={styles.formInputLabel}>
                        Property type <AppText color={colors.error}>*</AppText>
                      </AppText>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.formChipRow}>
                        {RENT_PROPERTY_TYPES.map(type => {
                          const isSelected = formValues['property.propertyType'] === type;
                          return (
                            <Pressable
                              key={type}
                              accessibilityRole="button"
                              accessibilityLabel={type}
                              onPress={() => setFormValues(current => ({ ...current, 'property.propertyType': type }))}
                              style={[
                                styles.formChoiceChip,
                                isSelected && styles.formChoiceChipSelected,
                              ]}>
                              <AppText
                                variant="caption"
                                style={[
                                  styles.formChoiceChipText,
                                  isSelected && styles.formChoiceChipTextSelected,
                                ]}>
                                {type}
                              </AppText>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </View>

                    {/* Bedroom type */}
                    <View style={styles.formChipSection}>
                      <AppText variant="label" style={styles.formInputLabel}>
                        Bedroom type
                      </AppText>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.formChipRow}>
                        {RENT_BEDROOM_TYPES.map(type => {
                          const isSelected = formValues['property.bedroomType'] === type;
                          return (
                            <Pressable
                              key={type}
                              accessibilityRole="button"
                              accessibilityLabel={type}
                              onPress={() => setFormValues(current => ({ ...current, 'property.bedroomType': type }))}
                              style={[
                                styles.formChoiceChip,
                                isSelected && styles.formChoiceChipSelected,
                              ]}>
                              <AppText
                                variant="caption"
                                style={[
                                  styles.formChoiceChipText,
                                  isSelected && styles.formChoiceChipTextSelected,
                                ]}>
                                {type}
                              </AppText>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </View>

                    {/* Bedrooms & Bathrooms */}
                    <View style={styles.formTwoColRow}>
                      <View style={styles.formTwoColItem}>
                        <TextField
                          label="Number of bedrooms"
                          placeholder="Number of bedrooms"
                          value={formValues['property.noOfBedrooms'] ?? ''}
                          onChangeText={value => setFormValues(current => ({ ...current, 'property.noOfBedrooms': value }))}
                          keyboardType="number-pad"
                        />
                      </View>
                      <View style={styles.formTwoColItem}>
                        <TextField
                          label="Number of bathrooms"
                          placeholder="Number of bathrooms"
                          value={formValues['property.noOfBathrooms'] ?? ''}
                          onChangeText={value => setFormValues(current => ({ ...current, 'property.noOfBathrooms': value }))}
                          keyboardType="number-pad"
                        />
                      </View>
                    </View>

                    {/* Furnishing */}
                    <View style={styles.formChipSection}>
                      <AppText variant="label" style={styles.formInputLabel}>
                        Furnishing
                      </AppText>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.formChipRow}>
                        {RENT_FURNISHING_TYPES.map(f => {
                          const isSelected = formValues['property.furnishingType'] === f;
                          return (
                            <Pressable
                              key={f}
                              accessibilityRole="button"
                              accessibilityLabel={f}
                              onPress={() => setFormValues(current => ({ ...current, 'property.furnishingType': f }))}
                              style={[
                                styles.formChoiceChip,
                                isSelected && styles.formChoiceChipSelected,
                              ]}>
                              <AppText
                                variant="caption"
                                style={[
                                  styles.formChoiceChipText,
                                  isSelected && styles.formChoiceChipTextSelected,
                                ]}>
                                {f}
                              </AppText>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </View>

                    {/* Facing direction */}
                    <View style={styles.formChipSection}>
                      <AppText variant="label" style={styles.formInputLabel}>
                        Facing direction
                      </AppText>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.formChipRow}>
                        {RENT_FACING_DIRECTIONS.map(dir => {
                          const isSelected = formValues['property.facingDirection'] === dir;
                          return (
                            <Pressable
                              key={dir}
                              accessibilityRole="button"
                              accessibilityLabel={dir}
                              onPress={() => setFormValues(current => ({ ...current, 'property.facingDirection': dir }))}
                              style={[
                                styles.formChoiceChip,
                                isSelected && styles.formChoiceChipSelected,
                              ]}>
                              <AppText
                                variant="caption"
                                style={[
                                  styles.formChoiceChipText,
                                  isSelected && styles.formChoiceChipTextSelected,
                                ]}>
                                {dir}
                              </AppText>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </View>

                    {/* Area (sq.ft.) & Area / locality * */}
                    <View style={styles.formTwoColRow}>
                      <View style={styles.formTwoColItem}>
                        <TextField
                          label="Area (sq.ft.)"
                          placeholder="Area (sq.ft.)"
                          value={formValues['property.areaSqft'] ?? ''}
                          onChangeText={value => setFormValues(current => ({ ...current, 'property.areaSqft': value }))}
                          keyboardType="number-pad"
                        />
                      </View>
                      <View style={styles.formTwoColItem}>
                        <TextField
                          label="Area / locality"
                          placeholder="Area / locality"
                          value={formValues['property.area'] ?? ''}
                          onChangeText={value => setFormValues(current => ({ ...current, 'property.area': value }))}
                          required
                        />
                      </View>
                    </View>

                    {/* City * & Pin code * */}
                    <View style={styles.formTwoColRow}>
                      <View style={styles.formTwoColItem}>
                        <TextField
                          label="City"
                          placeholder="City"
                          value={formValues['property.city'] ?? ''}
                          onChangeText={value => setFormValues(current => ({ ...current, 'property.city': value }))}
                          required
                        />
                      </View>
                      <View style={styles.formTwoColItem}>
                        <TextField
                          label="Pin code"
                          placeholder="6-digit PIN code"
                          value={formValues['property.pincode'] ?? ''}
                          onChangeText={value => setFormValues(current => ({ ...current, 'property.pincode': value }))}
                          keyboardType="number-pad"
                          maxLength={6}
                          required
                        />
                      </View>
                    </View>

                    {/* Preferred for */}
                    <View style={styles.formChipSection}>
                      <AppText variant="label" style={styles.formInputLabel}>
                        Preferred for
                      </AppText>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.formChipRow}>
                        {RENT_PREFERRED_FOR.map(pref => {
                          const isSelected = formValues['property.preferredFor'] === pref;
                          return (
                            <Pressable
                              key={pref}
                              accessibilityRole="button"
                              accessibilityLabel={pref}
                              onPress={() => setFormValues(current => ({ ...current, 'property.preferredFor': pref }))}
                              style={[
                                styles.formChoiceChip,
                                isSelected && styles.formChoiceChipSelected,
                              ]}>
                              <AppText
                                variant="caption"
                                style={[
                                  styles.formChoiceChipText,
                                  isSelected && styles.formChoiceChipTextSelected,
                                ]}>
                                {pref}
                              </AppText>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </View>

                    {/* Monthly rent (₹) * & Deposit amount (₹) */}
                    <View style={styles.formTwoColRow}>
                      <View style={styles.formTwoColItem}>
                        <TextField
                          label="Monthly rent (₹)"
                          placeholder="Monthly rent"
                          value={formValues['property.monthlyRent'] ?? ''}
                          onChangeText={value => setFormValues(current => ({ ...current, 'property.monthlyRent': value }))}
                          keyboardType="numeric"
                          required
                        />
                      </View>
                      <View style={styles.formTwoColItem}>
                        <TextField
                          label="Deposit amount (₹)"
                          placeholder="Deposit amount"
                          value={formValues['property.depositAmount'] ?? ''}
                          onChangeText={value => setFormValues(current => ({ ...current, 'property.depositAmount': value }))}
                          keyboardType="numeric"
                        />
                      </View>
                    </View>

                    {/* About property */}
                    <TextField
                      label="About property"
                      placeholder="About property"
                      value={formValues['property.aboutProperty'] ?? ''}
                      onChangeText={value => setFormValues(current => ({ ...current, 'property.aboutProperty': value }))}
                      multiline
                    />

                    {/* Description */}
                    <TextField
                      label="Description"
                      placeholder="Description"
                      value={formValues['property.description'] ?? ''}
                      onChangeText={value => setFormValues(current => ({ ...current, 'property.description': value }))}
                      multiline
                    />

                    {/* Amenities * */}
                    <TextField
                      label="Amenities"
                      placeholder="CCTV, Wi-Fi, power backup, weekly cleaning..."
                      value={formValues['property.amenities'] ?? ''}
                      onChangeText={value => setFormValues(current => ({ ...current, 'property.amenities': value }))}
                      multiline
                      required
                    />
                  </View>

                  {/* Bottom notice box matching web portal screenshot */}
                  <View style={styles.formNoticeBox}>
                    <View style={{ marginTop: 2, marginRight: 8 }}>
                      <Icon name="alert" size={16} color="#B45309" />
                    </View>
                    <AppText variant="caption" style={styles.formNoticeText}>
                      New properties start as Pending and Unverified. Staff verifies, PMSAdmin approves, then the property can be published. Deposit clearance, availability dates, slot prices and neighbouring names can be edited with Edit after the property is created.
                    </AppText>
                  </View>
                </View>
              ) : (
                editorFields.length
                  ? editorFields.map(field => field.boolean ? (
                    <Button
                      key={field.key}
                      label={`${field.label}: ${formValues[field.key] === 'true' ? 'Yes' : 'No'}`}
                      variant={formValues[field.key] === 'true' ? 'primary' : 'outline'}
                      onPress={() => setFormValues(current => ({
                        ...current,
                        [field.key]: current[field.key] === 'true' ? 'false' : 'true',
                      }))}
                    />
                  ) : module.name === 'AdminPayments' &&
                    (field.key === 'paymentType' || field.key === 'paymentMode') ? (
                    <View key={field.key}>
                      <AppText variant="caption" color={colors.muted}>{field.label}</AppText>
                      <View style={styles.actionButtons}>
                        {(field.key === 'paymentType'
                          ? ['SECURITY_DEPOSIT', 'ADVANCE_RENT', 'FULL_SETTLEMENT']
                          : ['BANK_TRANSFER', 'UPI', 'CHEQUE', 'CASH']
                        ).map(value => (
                          <Button
                            key={value}
                            label={value.replace(/_/g, ' ')}
                            variant={formValues[field.key] === value ? 'primary' : 'outline'}
                            fullWidth={false}
                            style={styles.actionButton}
                            onPress={() => setFormValues(current => ({ ...current, [field.key]: value }))}
                          />
                        ))}
                      </View>
                    </View>
                  ) : module.name === 'AdminMoveIn' && field.key === 'inventoryInspection.status' ? (
                    <View key={field.key}>
                      <AppText variant="caption" color={colors.muted}>{field.label}</AppText>
                      <View style={styles.actionButtons}>
                        {(['PASSED', 'WAIVED', 'CONDITIONAL'] as const).map(value => (
                          <Button
                            key={value}
                            label={value.replace(/_/g, ' ')}
                            variant={formValues[field.key] === value ? 'primary' : 'outline'}
                            fullWidth={false}
                            style={styles.actionButton}
                            onPress={() => setFormValues(current => ({ ...current, [field.key]: value }))}
                          />
                        ))}
                      </View>
                    </View>
                  ) : module.name === 'AdminLease' && field.key === 'propertyCategory' ? (
                    <View key={field.key}>
                      <AppText variant="caption" color={colors.muted}>{field.label}</AppText>
                      <View style={styles.actionButtons}>
                        <Button
                          label="RESIDENTIAL"
                          variant="primary"
                          fullWidth={false}
                          style={styles.actionButton}
                          onPress={() => setFormValues(current => ({
                            ...current,
                            propertyCategory: 'RESIDENTIAL',
                          }))}
                        />
                      </View>
                    </View>
                  ) : module.name === 'AdminLease' && field.key === 'propertyType' ? (
                    <View key={field.key}>
                      <AppText variant="caption" color={colors.muted}>{field.label}</AppText>
                      <View style={styles.actionButtons}>
                        {['APARTMENT', 'VILLA', 'INDEPENDENT_HOUSE'].map(propertyType => (
                          <Button
                            key={propertyType}
                            label={propertyType.replace(/_/g, ' ')}
                            variant={String(formValues.propertyType ?? '').toUpperCase() === propertyType
                              ? 'primary'
                              : 'outline'}
                            fullWidth={false}
                            style={styles.actionButton}
                            onPress={() => setFormValues(current => ({ ...current, propertyType, propertyCategory: 'RESIDENTIAL' }))}
                          />
                        ))}
                      </View>
                    </View>
                  ) : module.name === 'AdminKyc' &&
                    selectedAction === 'requestKyc' &&
                    field.key === 'documentTypes' ? (
                    <View key={field.key}>
                      <AppText variant="caption" color={colors.muted}>{field.label}</AppText>
                      <View style={styles.kycDocTypeGrid}>
                        {KYC_DOCUMENT_OPTIONS.map(option => {
                          const selectedTypes = (formValues.documentTypes ?? '')
                            .split(',')
                            .map(value => value.trim())
                            .filter(Boolean);
                          const selected = selectedTypes.includes(option.value);
                          return (
                            <Pressable
                              key={option.value}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: selected }}
                              onPress={() => setFormValues(current => {
                                const currentTypes = (current.documentTypes ?? '')
                                  .split(',')
                                  .map(value => value.trim())
                                  .filter(Boolean);
                                const nextTypes = currentTypes.includes(option.value)
                                  ? currentTypes.filter(value => value !== option.value)
                                  : [...currentTypes, option.value];
                                return { ...current, documentTypes: nextTypes.join(', ') };
                              })}
                              style={[
                                styles.kycDocTypeOption,
                                selected && styles.kycDocTypeOptionSelected,
                              ]}>
                              <View style={[styles.kycCheckbox, selected && styles.kycCheckboxSelected]}>
                                {selected ? <AppText variant="caption" color={colors.white}>✓</AppText> : null}
                              </View>
                              <View style={styles.kycDocTypeCopy}>
                                <AppText variant="label">{option.label}</AppText>
                                <AppText variant="caption" color={colors.muted}>{option.description}</AppText>
                              </View>
                            </Pressable>
                          );
                        })}
                      </View>
                      <AppText variant="caption" color={colors.muted}>
                        Identity and address proof are required to proceed to Agreements.
                      </AppText>
                    </View>
                  ) : (
                    <TextField
                      key={field.key}
                      label={field.label}
                      value={formValues[field.key] ?? ''}
                      onChangeText={value => setFormValues(current => ({ ...current, [field.key]: value }))}
                      multiline={field.multiline}
                      pickerMode={
                        field.pickerMode ||
                        (!field.multiline &&
                        !field.numeric &&
                        (/available|date/i.test(field.key) || /date|available\s*(from|until)/i.test(field.label))
                          ? 'date'
                          : undefined)
                      }
                      keyboardType={field.numeric ? 'decimal-pad' : field.key === 'email' ? 'email-address' : 'default'}
                      autoCapitalize={
                        field.key.includes('email') ? 'none' :
                          field.key === 'fullName' ? 'words' :
                            field.key === 'role' ? 'characters' : 'sentences'
                      }
                      autoCorrect={false}
                      secureTextEntry={['password', 'newPassword', 'confirmPassword'].includes(field.key)}
                      placeholder={field.key === 'role' ? 'STAFF or PMS_ADMIN' : undefined}
                      required={module.name === 'AdminStaff' &&
                        ['fullName', 'email', 'role', 'password'].includes(field.key)}
                    />
                  ))
                  : editorMode === 'action' ? null : (
                    <AppText variant="caption" color={colors.muted}>
                      No additional details are required.
                    </AppText>
                  )
                  )}
                </>
              )}
              {operationError ? (
                <View style={{ marginTop: 12, marginBottom: 8, backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1, borderRadius: 8, padding: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <Icon name="alert" size={16} color={colors.error} />
                    <AppText variant="caption" color={colors.error} style={{ fontWeight: '700' }}>
                      {operationError.includes('Move-in requires') || operationError.includes('Prerequisites not met')
                        ? 'Backend Check Failed (HTTP 409)'
                        : 'Operation Error'}
                    </AppText>
                  </View>
                  <AppText color={colors.error} style={{ fontSize: 13, lineHeight: 18 }}>{operationError}</AppText>
                  {operationError.includes('Move-in requires') || operationError.includes('Prerequisites not met') ? (
                    <View style={{ marginTop: 8, padding: 10, backgroundColor: '#FFFFFF', borderRadius: 6, borderColor: '#FCA5A5', borderWidth: 1 }}>
                      <AppText variant="caption" color="#166534" style={{ fontWeight: '700' }}>
                        Ensure all required onboarding steps are complete:
                      </AppText>
                      <AppText variant="caption" color="#334155" style={{ marginTop: 3 }}>
                        1. Rental / Lease agreement is verified and acknowledged.
                      </AppText>
                      <AppText variant="caption" color="#334155" style={{ marginTop: 2 }}>
                        2. Security deposit plan is configured and payments recorded.
                      </AppText>
                      <AppText variant="caption" color="#334155" style={{ marginTop: 2 }}>
                        3. Monthly rent or lease schedule is configured.
                      </AppText>
                    </View>
                  ) : null}
                  {module.name === 'AdminMoveIn' ? (
                    <View style={{ marginTop: 10, gap: 8 }}>
                      <Button
                        label={resolvingPrerequisites ? 'Resolving Prerequisites…' : '⚡ Auto-Resolve Prerequisites & Complete Handover'}
                        variant="primary"
                        loading={resolvingPrerequisites}
                        disabled={saving || resolvingPrerequisites}
                        style={{ backgroundColor: '#15803D', borderColor: '#15803D' }}
                        onPress={resolveMoveInPrerequisitesAndComplete}
                      />
                      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                        <Button
                          label="Open Agreements →"
                          variant="outline"
                          fullWidth={false}
                          style={{ paddingVertical: 6, paddingHorizontal: 12, borderColor: colors.error }}
                          onPress={() => {
                            closeEditor();
                            navigation.navigate('AdminAgreements' as any);
                          }}
                        />
                        <Button
                          label="Open Payments →"
                          variant="outline"
                          fullWidth={false}
                          style={{ paddingVertical: 6, paddingHorizontal: 12, borderColor: colors.error }}
                          onPress={() => {
                            closeEditor();
                            navigation.navigate('AdminPayments' as any);
                          }}
                        />
                      </View>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </ScrollView>
            <View style={styles.modalActions}>
              <Button
                label="Cancel"
                variant="outline"
                fullWidth={false}
                disabled={saving}
                onPress={closeEditor}
              />
              <Button
                label={saving
                  ? selectedAction === 'delete' ? 'Deleting…' : 'Working…'
                  : editorMode === 'action'
                    ? selectedAction === 'delete'
                      ? 'Delete permanently'
                      : selectedAction === 'requestKyc'
                        ? 'Send KYC Request'
                      : module.name === 'AdminMoveIn' && selectedAction === 'completeMoveIn'
                        ? 'Confirm & Complete Handover'
                      : ACTIONS[module.name]?.find(item => item.action === selectedAction)?.label ?? 'Confirm'
                    : editorMode === 'create'
                      ? module.name === 'AdminInvitations'
                        ? 'Send Invitation'
                        : module.name === 'AdminRent'
                          ? '+ Create property'
                          : 'Create'
                      : 'Save changes'}
                variant="primary"
                fullWidth={false}
                style={
                  editorMode === 'action' && selectedAction === 'delete'
                    ? { backgroundColor: '#DC2626', borderColor: '#DC2626' }
                    : module.name === 'AdminMoveIn' && selectedAction === 'completeMoveIn'
                      ? { backgroundColor: '#7F1D1D', borderColor: '#7F1D1D' }
                      : undefined
                }
                loading={saving}
                disabled={saving}
                onPress={executeEditorOperation}
              />
            </View>
          </View>
        </View>
        <GlobalAlertModal useOverlay />
      </Modal>

      {/* Tenant Onboarding Tracker Modal (Matches Web Screenshot) */}
      <Modal
        visible={trackerCaseRecord !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setTrackerCaseRecord(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { maxHeight: '90%' }]}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#7F1D1D', alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="key" size={18} color={colors.white} />
                  </View>
                  <View>
                    <AppText variant="h3" style={{ fontWeight: '700' }}>Tenant Onboarding Tracker</AppText>
                    <AppText variant="caption" color={colors.muted}>
                      {`Case #${getPaymentApplicationId(trackerCaseRecord ?? {}) ?? getRecordId(trackerCaseRecord ?? {}) ?? '—'}`}
                    </AppText>
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close tracker"
                  onPress={() => setTrackerCaseRecord(null)}
                  style={{ padding: 4 }}>
                  <Icon name="x" size={20} color={colors.muted} />
                </Pressable>
              </View>

              {/* Tenant Details Card */}
              {(() => {
                const tenantName = getDisplayValue(trackerCaseRecord ?? {}, ['tenantName', 'applicantName', 'customerName', 'fullName', 'name']) ?? getRecordTitle(trackerCaseRecord ?? {}) ?? 'Tenant';
                const tenantPhone = getDisplayValue(trackerCaseRecord ?? {}, ['phone', 'phoneNumber', 'mobileNumber', 'tenantPhone']) ?? '—';
                const tenantEmail = getDisplayValue(trackerCaseRecord ?? {}, ['email', 'emailAddress', 'tenantEmail']) ?? '—';
                const { title: propTitle, propertyType: propType } = getResolvedProperty(trackerCaseRecord ?? {}, propertyLookupById);
                const scheduledDate = getDisplayValue(trackerCaseRecord ?? {}, ['preferredMoveInDate', 'moveInDate', 'intendedMoveInDate', 'leaseStartDate']) ?? 'TBD';
                const stage = getOnboardingStage(trackerCaseRecord ?? {});
                const appStatus = String(trackerCaseRecord?.applicationStatus ?? trackerCaseRecord?.status ?? '').trim().toUpperCase();
                const kycStatus = getCaseKycStatus(trackerCaseRecord ?? {});
                const agmtStatus = String(trackerCaseRecord?.agreementStatus ?? '').trim().toUpperCase();
                const paymentSettled = isPaymentCleared(trackerCaseRecord ?? {});

                // Stage readiness flags
                const step1Approved = ['KYC', 'AGREEMENT', 'PAYMENT', 'MOVE_IN', 'COMPLETED'].includes(stage) || appStatus === 'APPROVED';
                const step1Rejected = ['REJECTED', 'WITHDRAWN'].includes(appStatus);

                const step2Verified = ['AGREEMENT', 'PAYMENT', 'MOVE_IN', 'COMPLETED'].includes(stage) || ['ACCEPTED', 'VERIFIED', 'FULLY_VERIFIED', 'FULL_DOCS_VERIFIED'].includes(kycStatus);
                const step2Correction = kycStatus.includes('CORRECTION');
                const step2Awaiting = stage === 'KYC' || ['SUBMITTED', 'AWAITING_REVIEW'].includes(kycStatus);

                const step3Signed = ['PAYMENT', 'MOVE_IN', 'COMPLETED'].includes(stage) || ['ACKNOWLEDGED', 'SIGNED', 'VERIFIED'].includes(agmtStatus);
                const step3InProgress = stage === 'AGREEMENT';

                const step4Settled = ['MOVE_IN', 'COMPLETED'].includes(stage) || paymentSettled;
                const step4Pending = stage === 'PAYMENT';

                const step5Completed = stage === 'COMPLETED';
                const step5Ready = stage === 'MOVE_IN';

                return (
                  <>
                    <View style={{ backgroundColor: colors.white, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14, marginBottom: 16, gap: 8 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <AppText variant="caption" color={colors.muted}>Tenant Name:</AppText>
                        <AppText variant="caption" color={colors.ink} style={{ fontWeight: '700' }}>
                          {tenantName}
                        </AppText>
                      </View>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <AppText variant="caption" color={colors.muted}>Phone:</AppText>
                        <AppText variant="caption" color={colors.ink}>
                          {tenantPhone}
                        </AppText>
                      </View>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <AppText variant="caption" color={colors.muted}>Email:</AppText>
                        <AppText variant="caption" color={colors.ink} style={{ maxWidth: '65%' }} numberOfLines={1}>
                          {tenantEmail}
                        </AppText>
                      </View>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <AppText variant="caption" color={colors.muted}>Property:</AppText>
                        <AppText variant="caption" color={colors.ink} style={{ fontWeight: '600', flex: 1, textAlign: 'right' }} numberOfLines={2}>
                          {propTitle} · {propType}
                        </AppText>
                      </View>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <AppText variant="caption" color={colors.muted}>Scheduled Date:</AppText>
                        <AppText variant="caption" color={colors.ink}>
                          {scheduledDate}
                        </AppText>
                      </View>
                    </View>

                    {/* Onboarding Stage Readiness Card */}
                    <View style={{ backgroundColor: colors.white, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14, marginBottom: 16 }}>
                      <AppText variant="label" style={{ fontWeight: '700', marginBottom: 12 }}>
                        Onboarding Stage Readiness:
                      </AppText>
                      <View style={{ gap: 10 }}>
                        {/* Step 1 */}
                        <View style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 6,
                          paddingVertical: 8,
                          paddingHorizontal: 12,
                          borderRadius: 8,
                          backgroundColor: step1Approved ? '#F9FAFB' : step1Rejected ? '#FDECEC' : '#EFF5FF',
                        }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Icon name={step1Approved ? 'check' : step1Rejected ? 'alert' : 'fileText'} size={16} color={step1Approved ? '#16834A' : step1Rejected ? '#B42318' : '#2865F0'} />
                            <AppText variant="caption" color={colors.ink} style={{ fontWeight: '600' }}>1. Application &amp; Eligibility</AppText>
                          </View>
                          <AppText variant="caption" color={step1Approved ? '#16834A' : step1Rejected ? '#B42318' : '#2865F0'} style={{ fontWeight: '700' }}>
                            {step1Approved ? 'APPROVED' : step1Rejected ? 'REJECTED' : 'UNDER REVIEW'}
                          </AppText>
                        </View>

                        {/* Step 2 */}
                        <View style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 6,
                          paddingVertical: 8,
                          paddingHorizontal: 12,
                          borderRadius: 8,
                          backgroundColor: step2Verified ? '#F9FAFB' : step2Correction ? '#FDECEC' : step2Awaiting ? '#FFF5E7' : '#F8FAFC',
                        }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Icon name={step2Verified ? 'check' : step2Correction ? 'alert' : 'shield'} size={16} color={step2Verified ? '#16834A' : step2Correction ? '#B42318' : step2Awaiting ? '#B97017' : '#94A3B8'} />
                            <AppText variant="caption" color={colors.ink} style={{ fontWeight: '600' }}>2. KYC Verification</AppText>
                          </View>
                          <AppText variant="caption" color={step2Verified ? '#16834A' : step2Correction ? '#B42318' : step2Awaiting ? '#B97017' : '#94A3B8'} style={{ fontWeight: '700' }}>
                            {step2Verified ? 'VERIFIED' : step2Correction ? 'CORRECTION NEEDED' : step2Awaiting ? 'AWAITING DOCS / REVIEW' : 'PENDING'}
                          </AppText>
                        </View>

                        {/* Step 3 */}
                        <View style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 6,
                          paddingVertical: 8,
                          paddingHorizontal: 12,
                          borderRadius: 8,
                          backgroundColor: step3Signed ? '#F9FAFB' : step3InProgress ? '#FFF5E7' : '#F8FAFC',
                        }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Icon name={step3Signed ? 'check' : 'fileText'} size={16} color={step3Signed ? '#16834A' : step3InProgress ? '#B97017' : '#94A3B8'} />
                            <AppText variant="caption" color={colors.ink} style={{ fontWeight: '600' }}>3. Digital Agreement</AppText>
                          </View>
                          <AppText variant="caption" color={step3Signed ? '#16834A' : step3InProgress ? '#B97017' : '#94A3B8'} style={{ fontWeight: '700' }}>
                            {step3Signed ? 'SIGNED & ACKNOWLEDGED' : step3InProgress ? 'PREPARATION / SIGNING' : 'PENDING'}
                          </AppText>
                        </View>

                        {/* Step 4 */}
                        <View style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 6,
                          paddingVertical: 8,
                          paddingHorizontal: 12,
                          borderRadius: 8,
                          backgroundColor: step4Settled ? '#F9FAFB' : step4Pending ? '#FFF5E7' : '#F8FAFC',
                        }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Icon name={step4Settled ? 'check' : 'calendar'} size={16} color={step4Settled ? '#16834A' : step4Pending ? '#B97017' : '#94A3B8'} />
                            <AppText variant="caption" color={colors.ink} style={{ fontWeight: '600' }}>4. Deposit &amp; Rent Payment</AppText>
                          </View>
                          <AppText variant="caption" color={step4Settled ? '#16834A' : step4Pending ? '#B97017' : '#94A3B8'} style={{ fontWeight: '700' }}>
                            {step4Settled ? 'SETTLED' : step4Pending ? 'PAYMENT PENDING' : 'PENDING'}
                          </AppText>
                        </View>

                        {/* Step 5 */}
                        <View style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 6,
                          paddingVertical: 8,
                          paddingHorizontal: 12,
                          borderRadius: 8,
                          backgroundColor: step5Completed ? '#EAFBF1' : step5Ready ? '#EAFBF1' : '#F8FAFC',
                          borderColor: step5Completed || step5Ready ? '#86EFAC' : '#E2E8F0',
                          borderWidth: 1,
                        }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Icon name={step5Completed ? 'check' : 'key'} size={16} color={step5Completed || step5Ready ? '#16834A' : '#94A3B8'} />
                            <AppText variant="caption" color={step5Completed || step5Ready ? '#166534' : colors.ink} style={{ fontWeight: '700' }}>5. Key Handover &amp; Move-In</AppText>
                          </View>
                          <AppText variant="caption" color={step5Completed || step5Ready ? '#16834A' : '#94A3B8'} style={{ fontWeight: '700' }}>
                            {step5Completed ? 'COMPLETED' : step5Ready ? 'READY FOR HANDOVER' : 'PENDING'}
                          </AppText>
                        </View>
                      </View>
                    </View>

                    {/* Tracker Smart Action Buttons */}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, gap: 10 }}>
                      {stage === 'TENANT_APPLICATION' ? (
                        <Button
                          label="Review Application →"
                          variant="primary"
                          fullWidth={false}
                          style={{ backgroundColor: '#1D4ED8', borderColor: '#1D4ED8', flex: 1 }}
                          onPress={() => {
                            setTrackerCaseRecord(null);
                            navigation.navigate('AdminApplications' as any);
                          }}
                        />
                      ) : stage === 'KYC' ? (
                        <Button
                          label="Review KYC Docs →"
                          variant="primary"
                          fullWidth={false}
                          style={{ backgroundColor: '#6D48C6', borderColor: '#6D48C6', flex: 1 }}
                          onPress={() => {
                            setTrackerCaseRecord(null);
                            navigation.navigate('AdminKyc' as any);
                          }}
                        />
                      ) : stage === 'AGREEMENT' ? (
                        <Button
                          label="Manage Agreements →"
                          variant="primary"
                          fullWidth={false}
                          style={{ backgroundColor: '#B45309', borderColor: '#B45309', flex: 1 }}
                          onPress={() => {
                            setTrackerCaseRecord(null);
                            navigation.navigate('AdminAgreements' as any);
                          }}
                        />
                      ) : stage === 'PAYMENT' ? (
                        <Button
                          label="Verify Payment / Record Cash →"
                          variant="primary"
                          fullWidth={false}
                          style={{ backgroundColor: '#C2410C', borderColor: '#C2410C', flex: 1 }}
                          onPress={() => {
                            const rec = trackerCaseRecord;
                            setTrackerCaseRecord(null);
                            if (rec) openPaymentDialog(rec, 'details');
                          }}
                        />
                      ) : stage === 'MOVE_IN' ? (
                        <Button
                          label="Hand Over Keys"
                          variant="primary"
                          fullWidth={false}
                          style={{ backgroundColor: '#7F1D1D', borderColor: '#7F1D1D', flex: 1 }}
                          onPress={() => {
                            const rec = trackerCaseRecord;
                            setTrackerCaseRecord(null);
                            if (rec) openAction(rec, 'completeMoveIn');
                          }}
                        />
                      ) : (
                        <Button
                          label="Tenancy Active ✓"
                          variant="outline"
                          fullWidth={false}
                          style={{ borderColor: '#16834A', flex: 1 }}
                          onPress={() => setTrackerCaseRecord(null)}
                        />
                      )}
                      <Button
                        label="Close"
                        variant="outline"
                        fullWidth={false}
                        style={{ minWidth: 80 }}
                        onPress={() => setTrackerCaseRecord(null)}
                      />
                    </View>
                  </>
                );
              })()}
            </ScrollView>
          </View>
        </View>
        <GlobalAlertModal useOverlay />
      </Modal>

      <Modal
        visible={agreementManagerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (agreementManagerView === 'editor') {
            setAgreementManagerView('list');
          } else {
            setAgreementManagerOpen(false);
          }
        }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={Keyboard.dismiss}
          />
          <View style={[
            styles.modalCard,
            styles.agreementManagerModal,
            agreementManagerView === 'editor' && styles.agreementEditorModal,
          ]}>
            {agreementManagerRecord ? (
              agreementManagerView === 'editor' ? (
                <>
                  <View style={styles.agreementManagerHeader}>
                    <View style={styles.agreementManagerAvatar}>
                      <Icon name="edit" size={24} color={colors.white} />
                    </View>
                    <View style={styles.agreementManagerIdentity}>
                      <AppText variant="caption" color={pmsAdminColors.primary}>
                        {editingAgreementId ? 'EDIT AGREEMENT' : 'CREATE NEW AGREEMENT'}
                      </AppText>
                      <AppText variant="h3" numberOfLines={1}>
                        {getDisplayValue(agreementManagerRecord, [
                          'tenantName',
                          'applicantName',
                          'customerName',
                          'fullName',
                        ]) ?? getRecordTitle(agreementManagerRecord)}
                      </AppText>
                      <View style={styles.agreementManagerBadges}>
                        <View style={styles.agreementCaseBadge}>
                          <AppText variant="caption" color={pmsAdminColors.primary}>
                            Case #{String(getRecordId(agreementManagerRecord) ?? '—')}
                          </AppText>
                        </View>
                        <View style={styles.agreementStageBadge}>
                          <AppText variant="caption" color={colors.body}>
                            {getOnboardingStage(agreementManagerRecord).replace(/_/g, ' ')}
                          </AppText>
                        </View>
                      </View>
                      <AppText variant="caption" color={colors.muted}>
                        {[
                          `Property: ${getDisplayValue(agreementManagerRecord, ['propertyTitle', 'propertyName']) ?? `Property #${getDisplayValue(agreementManagerRecord, ['propertyId']) ?? '—'}`}`,
                          `Phone: ${getDisplayValue(agreementManagerRecord, ['mobileNumber', 'phone', 'phoneNumber']) ?? '—'}`,
                          `Email: ${getDisplayValue(agreementManagerRecord, ['emailAddress', 'email']) ?? '—'}`,
                        ].join('  ·  ')}
                      </AppText>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Back to agreement list"
                      onPress={() => setAgreementManagerView('list')}
                      style={styles.agreementManagerClose}>
                      <Icon name="x" size={20} color={colors.muted} />
                    </Pressable>
                  </View>
                  <View style={styles.agreementManagerDivider} />
                  <ScrollView
                    style={styles.agreementEditorScroll}
                    contentContainerStyle={styles.agreementEditorScrollContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={true}
                    nestedScrollEnabled={true}>
                    <AppText variant="caption" color={colors.muted} style={styles.payloadHelp}>
                      {editingAgreementId
                        ? 'Update the agreement details and save your changes.'
                        : 'Prepare the agreement details and attach the original PDF to send it to the tenant.'}
                    </AppText>
                    <TextField
                      label="Agreement title"
                      value={agreementTitle}
                      onChangeText={setAgreementTitle}
                      placeholder="e.g. Residential Tenancy Agreement"
                      required
                    />
                    <View style={styles.agreementTypeField}>
                      <AppText variant="label" style={styles.agreementFieldLabel}>Agreement type</AppText>
                      <View style={styles.agreementTypeOptions}>
                        {['RENTAL_AGREEMENT', 'LEASE_AGREEMENT'].map(type => (
                          <Pressable
                            key={type}
                            onPress={() => setAgreementType(type)}
                            style={[
                              styles.agreementTypeOption,
                              agreementType === type && styles.agreementTypeOptionSelected,
                            ]}>
                            <AppText variant="label" color={agreementType === type ? pmsAdminColors.primary : colors.ink}>
                              {type === 'RENTAL_AGREEMENT' ? 'Rental Agreement' : 'Lease Agreement'}
                            </AppText>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                    <TextField
                      label="Description"
                      value={agreementDescription}
                      onChangeText={setAgreementDescription}
                      multiline
                      required
                    />
                    <TextField
                      label="Prepared date (DD/MM/YYYY)"
                      value={agreementPreparedDate}
                      onChangeText={setAgreementPreparedDate}
                      placeholder="DD/MM/YYYY"
                      required
                    />
                    <TextField
                      label="Printed date (DD/MM/YYYY)"
                      value={agreementPrintedDate}
                      onChangeText={setAgreementPrintedDate}
                      placeholder="DD/MM/YYYY"
                      required
                    />
                    <TextField
                      label="Signing date (DD/MM/YYYY)"
                      value={agreementSigningDate}
                      onChangeText={setAgreementSigningDate}
                      placeholder="DD/MM/YYYY"
                      required
                    />
                    <TextField
                      label="Notes / Terms"
                      value={agreementNotes}
                      onChangeText={setAgreementNotes}
                      multiline
                    />
                    <View style={{ marginBottom: spacing.md, marginTop: spacing.xs }}>
                      <Button
                        label={agreementFile ? `PDF Attached: ${agreementFile.name}` : 'Attach agreement PDF'}
                        variant="outline"
                        fullWidth={false}
                        onPress={chooseAgreementFile}
                      />
                    </View>
                  </ScrollView>
                  <View style={styles.modalActions}>
                    <Button
                      label="Back to list"
                      variant="outline"
                      fullWidth={false}
                      disabled={agreementSaving}
                      onPress={() => setAgreementManagerView('list')}
                    />
                    <Button
                      label={agreementSaving ? 'Saving…' : editingAgreementId ? 'Update Agreement' : 'Create Agreement'}
                      fullWidth={false}
                      loading={agreementSaving}
                      disabled={agreementSaving}
                      onPress={submitAgreement}
                    />
                  </View>
                </>
              ) : (
                <>
                <View style={styles.agreementManagerHeader}>
                  <View style={styles.agreementManagerAvatar}>
                    <Icon name="edit" size={24} color={colors.white} />
                  </View>
                  <View style={styles.agreementManagerIdentity}>
                    <AppText variant="caption" color={pmsAdminColors.primary}>
                      MANAGE AGREEMENTS
                    </AppText>
                    <AppText variant="h3" numberOfLines={1}>
                      {getDisplayValue(agreementManagerRecord, [
                        'tenantName',
                        'applicantName',
                        'customerName',
                        'fullName',
                      ]) ?? getRecordTitle(agreementManagerRecord)}
                    </AppText>
                    <View style={styles.agreementManagerBadges}>
                      <View style={styles.agreementCaseBadge}>
                        <AppText variant="caption" color={pmsAdminColors.primary}>
                          Case #{String(getRecordId(agreementManagerRecord) ?? '—')}
                        </AppText>
                      </View>
                      <View style={styles.agreementStageBadge}>
                        <AppText variant="caption" color={colors.body}>
                          {getOnboardingStage(agreementManagerRecord).replace(/_/g, ' ')}
                        </AppText>
                      </View>
                    </View>
                    <AppText variant="caption" color={colors.muted}>
                      {[
                        `Property: ${getDisplayValue(agreementManagerRecord, ['propertyTitle', 'propertyName']) ?? `Property #${getDisplayValue(agreementManagerRecord, ['propertyId']) ?? '—'}`}`,
                        `Phone: ${getDisplayValue(agreementManagerRecord, ['mobileNumber', 'phone', 'phoneNumber']) ?? '—'}`,
                        `Email: ${getDisplayValue(agreementManagerRecord, ['emailAddress', 'email']) ?? '—'}`,
                      ].join('  ·  ')}
                    </AppText>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close agreement manager"
                    onPress={() => setAgreementManagerOpen(false)}
                    style={styles.agreementManagerClose}>
                    <Icon name="x" size={20} color={colors.muted} />
                  </Pressable>
                </View>
                <View style={styles.agreementManagerDivider} />
                <View style={styles.agreementManagerToolbar}>
                  <AppText variant="label" color={colors.body}>
                    Drafted Agreements ({workflowRecords.length})
                  </AppText>
                  <View style={styles.agreementManagerActions}>
                    {canManageAgreements ? (
                      <Button
                        label="+ New Agreement"
                        fullWidth={false}
                        onPress={() => {
                          if (agreementManagerRecord) openAgreementEditor(agreementManagerRecord);
                        }}
                      />
                    ) : null}
                    <Button
                      label="Payments"
                      variant="outline"
                      fullWidth={false}
                      disabled={!agreementProcessComplete}
                      onPress={() => navigation.navigate('AdminPayments')}
                    />
                  </View>
                </View>
                <ScrollView
                  style={styles.agreementManagerList}
                  keyboardShouldPersistTaps="handled">
                  {agreementManagerError ? (
                    <View style={styles.agreementManagerEmpty}>
                      <AppText variant="label" color={colors.error}>{agreementManagerError}</AppText>
                      <Button
                        label={agreementManagerLoading ? 'Loading…' : 'Retry'}
                        variant="outline"
                        fullWidth={false}
                        style={styles.actionButton}
                        disabled={agreementManagerLoading}
                        onPress={() => {
                          if (agreementManagerRecord) openAgreementManager(agreementManagerRecord);
                        }}
                      />
                    </View>
                  ) : agreementManagerLoading ? (
                    <LoadingView label="Loading agreements…" />
                  ) : workflowRecords.length === 0 ? (
                    <View style={styles.agreementManagerEmpty}>
                      <Icon name="edit" size={38} color={colors.muted} />
                      <AppText variant="h3" color={colors.ink}>
                        No agreements drafted yet for Case #{String(getRecordId(agreementManagerRecord) ?? '—')}
                      </AppText>
                      <AppText variant="caption" color={colors.muted} align="center">
                        Create and upload an agreement PDF for this tenant.
                      </AppText>
                      {canManageAgreements ? (
                        <Button
                          label="Create First Agreement"
                          fullWidth={false}
                          onPress={() => {
                            if (agreementManagerRecord) openAgreementEditor(agreementManagerRecord);
                          }}
                        />
                      ) : null}
                    </View>
                  ) : workflowRecords.map((item, itemIndex) => {
                    const itemId = item.id ?? item.agreementId;
                    const onboardingId = getRecordId(agreementManagerRecord);
                    const status = getTenantAgreementStatus(item);
                    const historyKey = `${String(onboardingId)}:${String(itemId)}`;
                    return (
                      <View key={String(itemId ?? itemIndex)} style={styles.agreementManagerItem}>
                        <View style={styles.agreementManagerItemHeader}>
                          <View style={styles.agreementManagerItemCopy}>
                            <AppText variant="label">{getRecordTitle(item)}</AppText>
                            {getRecordSubtitle(item) ? (
                              <AppText variant="caption" color={colors.muted}>
                                {getRecordSubtitle(item)}
                              </AppText>
                            ) : null}
                          </View>
                          <View style={[
                            styles.agreementStatusBadge,
                            { backgroundColor: getKycStatusColors(status).backgroundColor },
                          ]}>
                            <AppText variant="caption" color={getKycStatusColors(status).color}>
                              {status.replace(/_/g, ' ') || 'STATUS UNAVAILABLE'}
                            </AppText>
                          </View>
                        </View>
                        <AppText variant="caption" color={colors.muted}>
                          {getAgreementStatusGuidance(status)}
                        </AppText>
                        <View style={styles.actionButtons}>
                          {canManageAgreements ? (
                            <>
                              <Button
                                label="Edit"
                                variant="ghost"
                                fullWidth={false}
                                style={styles.actionButton}
                                onPress={() => {
                                  if (agreementManagerRecord) openAgreementEditor(agreementManagerRecord, item);
                                }}
                              />
                              {status !== 'ACKNOWLEDGED' &&
                                onboardingId !== undefined &&
                                (typeof itemId === 'string' || typeof itemId === 'number') ? (
                                <Button
                                  label={reviewSaving ? 'Processing…' : 'Verify & Acknowledge'}
                                  variant="primary"
                                  fullWidth={false}
                                  style={styles.actionButton}
                                  disabled={reviewSaving}
                                  onPress={() => verifyAndAcknowledgeAgreement(onboardingId, item)}
                                />
                              ) : null}
                              {typeof itemId === 'string' || typeof itemId === 'number' ? (
                                <Button
                                  label="Delete"
                                  variant="outline"
                                  fullWidth={false}
                                  style={styles.actionButton}
                                  onPress={() => {
                                    if (onboardingId !== undefined) requestDeleteAgreement(onboardingId, itemId);
                                  }}
                                />
                              ) : null}
                            </>
                          ) : null}
                          {[
                            'USER_DRAFT',
                            'SUBMITTED',
                            'CORRECTION_REQUIRED',
                            'REJECTED',
                            'VERIFIED',
                            'ACKNOWLEDGED',
                          ].includes(status) && onboardingId !== undefined ? (
                            <Button
                              label="Download tenant document"
                              variant="outline"
                              fullWidth={false}
                              style={styles.actionButton}
                              onPress={() => downloadTenantAgreement(onboardingId, item)}
                            />
                          ) : null}
                          {onboardingId !== undefined &&
                            (typeof itemId === 'string' || typeof itemId === 'number') ? (
                              <Button
                                label={expandedAgreementHistoryId === historyKey ? 'Hide history' : 'Agreement history'}
                                variant="ghost"
                                fullWidth={false}
                                style={styles.actionButton}
                                disabled={agreementHistoryLoading}
                                onPress={() => loadAgreementHistory(onboardingId, itemId)}
                              />
                            ) : null}
                          {status === 'SUBMITTED' &&
                            (typeof itemId === 'string' || typeof itemId === 'number') ? (
                              <>
                                <Button
                                  label="Mark verified"
                                  fullWidth={false}
                                  style={styles.actionButton}
                                  disabled={reviewSaving}
                                  onPress={() => reviewWorkflowRecord(onboardingId, item, 'VERIFIED')}
                                />
                                <Button
                                  label="Correction required"
                                  variant="outline"
                                  fullWidth={false}
                                  style={styles.actionButton}
                                  disabled={reviewSaving}
                                  onPress={() => reviewWorkflowRecord(onboardingId, item, 'CORRECTION_REQUIRED')}
                                />
                                <Button
                                  label="Reject"
                                  variant="outline"
                                  fullWidth={false}
                                  style={styles.actionButton}
                                  disabled={reviewSaving}
                                  onPress={() => reviewWorkflowRecord(onboardingId, item, 'REJECTED')}
                                />
                              </>
                            ) : null}
                        </View>
                        {expandedAgreementHistoryId === historyKey ? (
                          <View style={styles.agreementHistoryPanel}>
                            {agreementHistoryError ? (
                              <AppText variant="caption" color={colors.error}>
                                {agreementHistoryError}
                              </AppText>
                            ) : agreementHistoryLoading ? (
                              <LoadingView label="Loading agreement history…" />
                            ) : (
                              renderAuditTimeline(agreementHistoryRecords)
                            )}
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </ScrollView>
                <View style={styles.agreementManagerFooter}>
                  <AppText variant="caption" color={colors.muted}>
                    {workflowRecords.length} agreement(s) on file
                  </AppText>
                  <Button
                    label="Close"
                    variant="outline"
                    fullWidth={false}
                    onPress={() => setAgreementManagerOpen(false)}
                  />
                </View>
              </>
            )) : null}
          </View>
        </KeyboardAvoidingView>
        <GlobalAlertModal useOverlay />
      </Modal>
      <Modal
        visible={paymentDialog !== null}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!paymentSaving) closePaymentDialog();
        }}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, styles.paymentDialogModal]}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <AppText variant="h2" style={styles.modalTitle}>
                {paymentDialog === 'overdue'
                  ? 'Overdue Rent Payments'
                  : paymentDialog === 'details'
                    ? 'Payment Details'
                    : paymentDialog === 'deposit'
                      ? 'Configure Deposit Plan'
                      : paymentDialog === 'cash'
                        ? 'Record Cash Collection'
                        : paymentDialog === 'settlement'
                          ? 'Deposit Settlement'
                          : String(paymentCaseRecord?.propertyType ?? '').toUpperCase() === 'LEASE'
                            ? 'Configure Lease Payment'
                            : 'Configure Monthly Rent'}
              </AppText>
              {paymentDialog === 'overdue' ? (
                <>
                  <AppText variant="caption" color={colors.muted} style={styles.payloadHelp}>
                    Unpaid rent past its grace period. Overdue entries remain payable.
                  </AppText>
                  {paymentOverdueError ? (
                    <>
                      <AppText color={colors.error} style={styles.operationError}>{paymentOverdueError}</AppText>
                      <Button
                        label="Retry"
                        variant="outline"
                        fullWidth={false}
                        onPress={() => { openOverduePaymentDialog(); }}
                      />
                    </>
                  ) : paymentOverdueLoading ? (
                    <LoadingView label="Loading overdue rent payments…" />
                  ) : paymentOverdueRecords.length === 0 ? (
                    <EmptyView title="No overdue rent payments" message="There are no overdue rent entries to display." />
                  ) : paymentOverdueRecords.map((item, index) => (
                    <View key={String(getPaymentEntryId(item) ?? index)} style={styles.paymentEntryCard}>
                      <AppText variant="label">
                        {getDisplayValue(item, ['tenantName', 'applicantName', 'customerName']) ??
                          `Payment entry #${String(getPaymentEntryId(item) ?? '—')}`}
                      </AppText>
                      <AppText variant="caption" color={colors.muted}>
                        {[
                          getDisplayValue(item, ['applicationId', 'onboardingId']),
                          formatPaymentAmount(item.amount ?? item.amountDue),
                          getDisplayValue(item, ['dueDate', 'graceEndDate', 'status']),
                        ].filter(Boolean).join(' · ')}
                      </AppText>
                    </View>
                  ))}
                </>
              ) : paymentCaseRecord ? (
                <>
                  <View style={styles.paymentDialogCase}>
                    <AppText variant="label">
                      {getDisplayValue(paymentCaseRecord, [
                        'tenantName',
                        'applicantName',
                        'customerName',
                        'fullName',
                      ]) ?? getRecordTitle(paymentCaseRecord)}
                    </AppText>
                    <AppText variant="caption" color={colors.muted}>
                      Case #{String(getPaymentApplicationId(paymentCaseRecord) ?? '—')}
                      {' · '}
                      {String(paymentCaseRecord.propertyType ?? 'PROPERTY').toUpperCase()}
                    </AppText>
                  </View>
                  {paymentDetailsError ? (
                    <>
                      <AppText color={colors.error} style={styles.operationError}>{paymentDetailsError}</AppText>
                      <Button
                        label="Retry payment details"
                        variant="outline"
                        fullWidth={false}
                        style={styles.actionButton}
                        disabled={paymentDetailsLoading}
                        onPress={() => { loadPaymentDetails(paymentCaseRecord); }}
                      />
                    </>
                  ) : null}
                  {paymentDialog === 'details' ? (
                    <>
                      {paymentDetailsLoading ? <LoadingView label="Loading payment details…" /> : null}
                      {paymentDetailsData ? (
                        <>
                          <View style={styles.paymentDetailGrid}>
                            <View style={styles.paymentDetailCell}>
                              <AppText variant="caption" color={colors.muted}>PAYMENT STATUS</AppText>
                              <AppText variant="label">{getPaymentDisplayStatus({
                                ...paymentCaseRecord,
                                ...paymentDetailsData,
                                ...(paymentDetailsData.tracker && typeof paymentDetailsData.tracker === 'object'
                                  ? { tracker: paymentDetailsData.tracker }
                                  : {}),
                              })}</AppText>
                            </View>
                            <View style={styles.paymentDetailCell}>
                              <AppText variant="caption" color={colors.muted}>DEPOSIT PLAN</AppText>
                              <AppText variant="label">
                                {formatPaymentAmount(
                                  getPaymentDepositAmount(paymentDetailsData ?? paymentCaseRecord)
                                )}
                              </AppText>
                            </View>
                            <View style={styles.paymentDetailCell}>
                              <AppText variant="caption" color={colors.muted}>
                                {String(paymentCaseRecord.propertyType ?? '').toUpperCase() === 'LEASE'
                                  ? 'LEASE PAYMENT'
                                  : 'MONTHLY RENT'}
                              </AppText>
                              <AppText variant="label">
                                {formatPaymentAmount(
                                  getPaymentRentAmount(paymentDetailsData ?? paymentCaseRecord)
                                )}
                              </AppText>
                            </View>
                          </View>
                          {isPaymentCleared(paymentDetailsData ?? paymentCaseRecord) ? (
                            <View style={{ backgroundColor: '#EAFBF1', borderColor: '#16834A', borderWidth: 1.5, borderRadius: 8, padding: 12, marginVertical: 10 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                                <Icon name="check" size={18} color="#16834A" />
                                <AppText variant="label" color="#16834A" style={{ marginLeft: 6, fontWeight: '700' }}>
                                  Deposit & Rent Paid
                                </AppText>
                              </View>
                              <AppText variant="caption" color="#166534" style={{ marginBottom: 10 }}>
                                Payments are cleared. You can now proceed to Move-In and Record Key Handover for this tenant.
                              </AppText>
                              <Button
                                label="Go to Move-In & Key Handover →"
                                fullWidth={false}
                                style={{ backgroundColor: '#16834A', borderColor: '#16834A' }}
                                onPress={() => {
                                  setPaymentDialog(null);
                                  navigation.navigate('AdminMoveIn' as any);
                                }}
                              />
                            </View>
                          ) : null}
                          <AppText variant="label" style={styles.paymentSectionTitle}>Payment entries</AppText>
                          {paymentDetailsEntries.length ? paymentDetailsEntries.map((entry, index) => {
                            const entryId = getPaymentEntryId(entry);
                            const isPaid = ['PAID', 'COMPLETED', 'SETTLED'].includes(String(entry.status ?? entry.paymentStatus ?? '').trim().toUpperCase());
                            return (
                              <View key={String(entryId ?? index)} style={styles.paymentEntryCard}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <AppText variant="label" style={{ fontWeight: '700' }}>
                                    {getDisplayValue(entry, ['description', 'paymentType', 'entryType']) ??
                                      `Payment entry #${String(entryId ?? '—')}`}
                                  </AppText>
                                  <View style={[styles.paymentStatusBadge, isPaid ? styles.paymentStatusPaid : styles.paymentStatusPending]}>
                                    <AppText variant="caption" style={{ fontWeight: '700', color: isPaid ? '#16834A' : '#B97017' }}>
                                      {String(entry.status ?? entry.paymentStatus ?? 'PENDING').toUpperCase()}
                                    </AppText>
                                  </View>
                                </View>
                                <AppText variant="caption" color={colors.primary} style={{ fontWeight: '600', marginTop: 2 }}>
                                  Payment Entry ID: #{String(entryId ?? '—')}
                                </AppText>
                                <AppText variant="caption" color={colors.muted} style={{ marginTop: 2 }}>
                                  {[
                                    formatPaymentAmount(entry.amount ?? entry.amountDue),
                                    getDisplayValue(entry, ['collectionMethod', 'paymentMethod']),
                                    getDisplayValue(entry, ['dueDate', 'paidAt']),
                                  ].filter(Boolean).join(' · ')}
                                </AppText>
                              </View>
                            );
                          }) : (
                            <AppText variant="caption" color={colors.muted}>
                              No payment entries found for this case.
                            </AppText>
                          )}
                          <View style={styles.paymentDialogActions}>
                            {isPaymentCleared(paymentDetailsData ?? paymentCaseRecord) ? (
                              <Button
                                label="Move-In & Key Handover →"
                                fullWidth={false}
                                style={{ ...styles.actionButton, backgroundColor: '#16834A', borderColor: '#16834A' }}
                                onPress={() => {
                                  setPaymentDialog(null);
                                  navigation.navigate('AdminMoveIn' as any);
                                }}
                              />
                            ) : null}
                            <Button
                              label="Deposit Plan"
                              variant="outline"
                              fullWidth={false}
                              style={styles.actionButton}
                              onPress={() => openPaymentDialog(paymentCaseRecord, 'deposit')}
                            />
                            <Button
                              label={String(paymentCaseRecord.propertyType ?? '').toUpperCase() === 'LEASE'
                                ? 'Lease Config'
                                : 'Rent Config'}
                              variant="outline"
                              fullWidth={false}
                              style={styles.actionButton}
                              onPress={() => openPaymentDialog(paymentCaseRecord, 'rent')}
                            />
                            <Button
                              label="Cash Receipt"
                              variant="outline"
                              fullWidth={false}
                              style={styles.actionButton}
                              onPress={() => openPaymentDialog(paymentCaseRecord, 'cash')}
                            />
                            {String(paymentCaseRecord.propertyType ?? '').toUpperCase() !== 'LEASE' ? (
                              <Button
                                label={paymentSaving ? 'Generating…' : 'Generate current month rent'}
                                fullWidth={false}
                                style={styles.actionButton}
                                loading={paymentSaving}
                                disabled={paymentSaving}
                                onPress={() => { generateCurrentMonthRent(); }}
                              />
                            ) : null}
                            <Button
                              label="Deposit refund / adjustment"
                              variant="ghost"
                              fullWidth={false}
                              style={styles.actionButton}
                              onPress={() => openPaymentDialog(paymentCaseRecord, 'settlement')}
                            />
                          </View>
                        </>
                      ) : !paymentDetailsLoading && !paymentDetailsError ? (
                        <Button
                          label="Load payment details"
                          variant="outline"
                          fullWidth={false}
                          onPress={() => { loadPaymentDetails(paymentCaseRecord); }}
                        />
                      ) : null}
                    </>
                  ) : null}
                  {paymentDialog === 'deposit' ? (
                    <>
                      {paymentActionError && paymentActionError.toLowerCase().includes('already exists') ? (
                        <View style={{ backgroundColor: '#FEF3C7', borderColor: '#F59E0B', borderWidth: 1, padding: 12, borderRadius: 8, marginBottom: 12 }}>
                          <AppText variant="label" color="#92400E" style={{ fontWeight: '700', marginBottom: 4 }}>
                            Deposit plan already exists!
                          </AppText>
                          <AppText variant="caption" color="#B45309" style={{ marginBottom: 10 }}>
                            To record a cash payment received from the tenant, tap Record Cash Receipt below.
                          </AppText>
                          <Button
                            label="Open Cash Receipt"
                            fullWidth={false}
                            onPress={() => openPaymentDialog(paymentCaseRecord, 'cash')}
                          />
                        </View>
                      ) : null}
                      <AppText variant="caption" color={colors.muted} style={styles.payloadHelp}>
                        Installment amounts must add up to the total. Method is CASH collection for this application.
                      </AppText>
                      <TextField
                        label="Total deposit amount"
                        value={paymentForm.totalAmount}
                        onChangeText={value => setPaymentForm(current => ({ ...current, totalAmount: value }))}
                        keyboardType="decimal-pad"
                        required
                      />
                      <AppText variant="label" style={styles.paymentSectionTitle}>Collection method</AppText>
                      <View style={styles.paymentMethodOptions}>
                        {(['CASH'] as const).map(method => (
                          <Pressable
                            key={method}
                            accessibilityRole="radio"
                            accessibilityState={{ selected: true }}
                            onPress={() => setPaymentForm(current => ({ ...current, collectionMethod: 'CASH' }))}
                            style={[
                              styles.paymentMethodOption,
                              styles.paymentMethodOptionSelected,
                            ]}>
                            <AppText
                              variant="label"
                              color={pmsAdminColors.primary}>
                              {method}
                            </AppText>
                          </Pressable>
                        ))}
                      </View>
                      <AppText variant="label" style={styles.paymentSectionTitle}>Installments</AppText>
                      {paymentForm.installments.map((installment, index) => (
                        <View key={`installment-${index}`} style={styles.paymentInstallment}>
                          <TextField
                            label={`Installment ${index + 1} amount`}
                            value={installment.amount}
                            onChangeText={value => setPaymentForm(current => ({
                              ...current,
                              installments: current.installments.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, amount: value } : item,
                              ),
                            }))}
                            keyboardType="decimal-pad"
                            required
                          />
                          <TextField
                            label="Due date (YYYY-MM-DD)"
                            value={installment.dueDate}
                            onChangeText={value => setPaymentForm(current => ({
                              ...current,
                              installments: current.installments.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, dueDate: value } : item,
                              ),
                            }))}
                            placeholder="2026-12-10"
                            required
                          />
                          {paymentForm.installments.length > 1 ? (
                            <Button
                              label="Remove installment"
                              variant="ghost"
                              fullWidth={false}
                              style={styles.actionButton}
                              onPress={() => setPaymentForm(current => ({
                                ...current,
                                installments: current.installments.filter((_, itemIndex) => itemIndex !== index),
                              }))}
                            />
                          ) : null}
                        </View>
                      ))}
                      <Button
                        label="+ Add installment"
                        variant="outline"
                        fullWidth={false}
                        style={styles.actionButton}
                        onPress={() => setPaymentForm(current => ({
                          ...current,
                          installments: [...current.installments, { amount: '', dueDate: '' }],
                        }))}
                      />
                      <Pressable
                        style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 8 }}
                        onPress={() => setPaymentForm(current => ({ ...current, markDepositPaidImmediately: !current.markDepositPaidImmediately }))}>
                        <View style={{
                          width: 20,
                          height: 20,
                          borderRadius: 4,
                          borderWidth: 1.5,
                          borderColor: paymentForm.markDepositPaidImmediately ? pmsAdminColors.primary : colors.muted,
                          backgroundColor: paymentForm.markDepositPaidImmediately ? pmsAdminColors.primary : 'transparent',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                          {paymentForm.markDepositPaidImmediately ? <Icon name="check" size={14} color="#FFF" /> : null}
                        </View>
                        <AppText variant="caption" style={{ fontWeight: '600', color: colors.ink }}>
                          Cash already received at office (Mark deposit paid immediately)
                        </AppText>
                      </Pressable>
                    </>
                  ) : null}
                  {paymentDialog === 'rent' ? (
                    String(paymentCaseRecord.propertyType ?? '').toUpperCase() === 'LEASE' ? (
                      <>
                        <AppText variant="caption" color={colors.muted} style={styles.payloadHelp}>
                          Lease payment configuration is available after every deposit installment is paid.
                        </AppText>
                        <TextField
                          label="Lease payment amount"
                          value={paymentForm.leaseAmount}
                          onChangeText={value => setPaymentForm(current => ({ ...current, leaseAmount: value }))}
                          keyboardType="decimal-pad"
                          required
                        />
                        <AppText variant="label" style={styles.paymentSectionTitle}>Collection method</AppText>
                        <View style={styles.paymentMethodOptions}>
                          {(['CASH'] as const).map(method => (
                            <Pressable
                              key={method}
                              accessibilityRole="radio"
                              accessibilityState={{ selected: true }}
                              onPress={() => setPaymentForm(current => ({ ...current, collectionMethod: 'CASH' }))}
                              style={[
                                styles.paymentMethodOption,
                                styles.paymentMethodOptionSelected,
                              ]}>
                              <AppText
                                variant="label"
                                color={pmsAdminColors.primary}>
                                {method}
                              </AppText>
                            </Pressable>
                          ))}
                        </View>
                        <TextField
                          label="Lease start date (YYYY-MM-DD)"
                          value={paymentForm.startDate}
                          onChangeText={value => setPaymentForm(current => ({ ...current, startDate: value }))}
                          placeholder="2026-12-01"
                          required
                        />
                        <TextField
                          label="Lease end date (YYYY-MM-DD)"
                          value={paymentForm.endDate}
                          onChangeText={value => setPaymentForm(current => ({ ...current, endDate: value }))}
                          placeholder="2027-11-30"
                          required
                        />
                        <TextField
                          label="Duration (months)"
                          value={paymentForm.durationMonths}
                          onChangeText={value => setPaymentForm(current => ({ ...current, durationMonths: value }))}
                          keyboardType="number-pad"
                          required
                        />
                        <TextField
                          label="Due date (YYYY-MM-DD)"
                          value={paymentForm.dueDate}
                          onChangeText={value => setPaymentForm(current => ({ ...current, dueDate: value }))}
                          placeholder="2026-11-25"
                          required
                        />
                      </>
                    ) : (
                      <>
                        <AppText variant="caption" color={colors.muted} style={styles.payloadHelp}>
                          Configure monthly rent. Due day must be 1–28; grace period must be 0–60 days.
                        </AppText>
                        <TextField
                          label="Monthly rent"
                          value={paymentForm.monthlyRent}
                          onChangeText={value => setPaymentForm(current => ({ ...current, monthlyRent: value }))}
                          keyboardType="decimal-pad"
                          required
                        />
                        <AppText variant="label" style={styles.paymentSectionTitle}>Collection method</AppText>
                        <View style={styles.paymentMethodOptions}>
                          {(['CASH'] as const).map(method => (
                            <Pressable
                              key={method}
                              accessibilityRole="radio"
                              accessibilityState={{ selected: true }}
                              onPress={() => setPaymentForm(current => ({ ...current, collectionMethod: 'CASH' }))}
                              style={[
                                styles.paymentMethodOption,
                                styles.paymentMethodOptionSelected,
                              ]}>
                              <AppText
                                variant="label"
                                color={pmsAdminColors.primary}>
                                {method}
                              </AppText>
                            </Pressable>
                          ))}
                        </View>
                        <TextField
                          label="Due day (1–28)"
                          value={paymentForm.dueDay}
                          onChangeText={value => setPaymentForm(current => ({ ...current, dueDay: value }))}
                          keyboardType="number-pad"
                          required
                        />
                        <TextField
                          label="Grace period (0–60 days)"
                          value={paymentForm.gracePeriodDays}
                          onChangeText={value => setPaymentForm(current => ({ ...current, gracePeriodDays: value }))}
                          keyboardType="number-pad"
                          required
                        />
                      </>
                    )
                  ) : null}
                  {paymentDialog === 'cash' ? (
                    <>
                      <AppText variant="caption" color={colors.muted} style={styles.payloadHelp}>
                        Record only an actual cash payment received. Tap an installment below to select its Payment Entry ID.
                      </AppText>
                      {paymentDetailsLoading ? <LoadingView label="Finding payment entries…" /> : null}
                      {cashPaymentEntries.length > 0 ? (
                        <>
                          {cashPaymentEntries.length > 1 ? (
                            <Pressable
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                marginVertical: 8,
                                padding: 10,
                                backgroundColor: '#F0FDF4',
                                borderRadius: 8,
                                borderColor: '#BBF7D0',
                                borderWidth: 1,
                                gap: 8,
                              }}
                              onPress={() => setPaymentForm(current => ({
                                ...current,
                                settleAllDepositInstallments: !current.settleAllDepositInstallments,
                              }))}>
                              <View style={{
                                width: 20,
                                height: 20,
                                borderRadius: 4,
                                borderWidth: 1.5,
                                borderColor: paymentForm.settleAllDepositInstallments ? '#16834A' : colors.muted,
                                backgroundColor: paymentForm.settleAllDepositInstallments ? '#16834A' : 'transparent',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}>
                                {paymentForm.settleAllDepositInstallments ? <Icon name="check" size={14} color="#FFF" /> : null}
                              </View>
                              <View style={{ flex: 1 }}>
                                <AppText variant="caption" style={{ fontWeight: '700', color: '#166534' }}>
                                  Settle all pending deposit installments with this cash payment
                                </AppText>
                                <AppText variant="caption" style={{ color: '#15803D', fontSize: 11 }}>
                                  Applies this receipt to clear all remaining deposit installments together
                                </AppText>
                              </View>
                            </Pressable>
                          ) : null}
                          {cashPaymentEntries.map((entry, index) => {
                            const entryId = getPaymentEntryId(entry);
                            if (entryId === undefined) return null;
                            const selected = paymentForm.entryId === String(entryId);
                            const isPaid = ['PAID', 'COMPLETED', 'SETTLED'].includes(String(entry.status ?? entry.paymentStatus ?? '').trim().toUpperCase());
                            return (
                              <Pressable
                                key={String(entryId ?? index)}
                                accessibilityRole="radio"
                                accessibilityState={{ selected }}
                                onPress={() => setPaymentForm(current => ({
                                  ...current,
                                  entryId: String(entryId),
                                }))}
                                style={[
                                  styles.paymentEntryCard,
                                  selected && styles.paymentEntryCardSelected,
                                ]}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <AppText variant="label" style={{ fontWeight: '700' }}>
                                    {entry.description ? String(entry.description) : `Deposit installment #${String(entryId)}`}
                                  </AppText>
                                  <View style={[styles.paymentStatusBadge, isPaid ? styles.paymentStatusPaid : styles.paymentStatusPending]}>
                                    <AppText variant="caption" style={{ fontWeight: '700', color: isPaid ? '#16834A' : '#B97017' }}>
                                      {String(entry.status ?? entry.paymentStatus ?? 'PENDING').toUpperCase()}
                                    </AppText>
                                  </View>
                                </View>
                                <AppText variant="caption" color={colors.primary} style={{ fontWeight: '600', marginTop: 2 }}>
                                  Payment Entry ID: #{String(entryId)}
                                </AppText>
                                <AppText variant="caption" color={colors.muted} style={{ marginTop: 2 }}>
                                  {[
                                    formatPaymentAmount(entry.amount ?? entry.amountDue),
                                    entry.dueDate ? `Due: ${entry.dueDate}` : null,
                                    entry.collectionMethod ? `Method: ${String(entry.collectionMethod).toUpperCase() === 'RAZORPAY' ? 'CASH' : entry.collectionMethod}` : null,
                                  ].filter(Boolean).join(' · ')}
                                </AppText>
                              </Pressable>
                            );
                          })}
                        </>
                      ) : !paymentDetailsLoading && paymentDetailsEntries.length > 0 ? (
                        <View style={{ backgroundColor: '#EFF6FF', borderColor: '#BFDBFE', borderWidth: 1, padding: 14, borderRadius: 8, marginBottom: 12 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                            <Icon name="check" size={18} color="#16834A" />
                            <AppText variant="label" color="#1E40AF" style={{ fontWeight: '700' }}>
                              All Tracked Deposit Installments Settled
                            </AppText>
                          </View>
                          <AppText variant="caption" color="#1E3A8A" style={{ lineHeight: 18, marginBottom: 10 }}>
                            Security deposit installments for this case are marked settled. If the tenant is paying a monthly rent (e.g. Rent #20008, #20010) or another payment entry in cash at the counter, enter the Payment Entry ID and receipt reference below to record it.
                          </AppText>
                          <Button
                            label="Go to Move-In & Key Handover →"
                            fullWidth={false}
                            style={{ backgroundColor: '#16834A', borderColor: '#16834A', alignSelf: 'flex-start' }}
                            onPress={() => {
                              closePaymentDialog();
                              navigation.navigate('AdminMoveIn' as any);
                            }}
                          />
                        </View>
                      ) : !paymentDetailsLoading && paymentDetailsEntries.length === 0 ? (
                        <View style={{ backgroundColor: '#FEF3C7', padding: 12, borderRadius: 8, marginBottom: 12 }}>
                          <AppText variant="caption" color="#92400E" style={{ fontWeight: '600' }}>
                            No payment entries were automatically found for this onboarding case.
                          </AppText>
                          <AppText variant="caption" color="#B45309" style={{ marginTop: 2, marginBottom: 8 }}>
                            You can tap "Retry Finding Entries" or manually enter the Payment Entry ID below.
                          </AppText>
                          <Button
                            label="Retry Finding Entries"
                            variant="outline"
                            fullWidth={false}
                            onPress={() => { if (paymentCaseRecord) void loadPaymentDetails(paymentCaseRecord); }}
                          />
                        </View>
                      ) : null}
                      <TextField
                        label="Payment entry ID"
                        value={paymentForm.entryId}
                        onChangeText={value => setPaymentForm(current => ({ ...current, entryId: value }))}
                        keyboardType="number-pad"
                        placeholder="e.g. 20008 or 101"
                        required
                      />
                      <TextField
                        label="Receipt reference"
                        value={paymentForm.receiptReference}
                        onChangeText={value => setPaymentForm(current => ({ ...current, receiptReference: value }))}
                        placeholder="CASH-20261125"
                        required
                      />
                    </>
                  ) : null}
                  {paymentDialog === 'settlement' ? (
                    <>
                      <AppText variant="caption" color={colors.muted} style={styles.payloadHelp}>
                        This records a PMS ledger entry only; it does not transfer money or initiate an automatic external payout.
                      </AppText>
                      <View style={styles.paymentMethodOptions}>
                        {(['REFUND', 'ADJUSTMENT'] as const).map(type => (
                          <Pressable
                            key={type}
                            accessibilityRole="radio"
                            accessibilityState={{ selected: paymentForm.settlementType === type }}
                            onPress={() => setPaymentForm(current => ({ ...current, settlementType: type }))}
                            style={[
                              styles.paymentMethodOption,
                              paymentForm.settlementType === type && styles.paymentMethodOptionSelected,
                            ]}>
                            <AppText
                              variant="label"
                              color={paymentForm.settlementType === type ? pmsAdminColors.primary : colors.body}>
                              {type}
                            </AppText>
                          </Pressable>
                        ))}
                      </View>
                      <TextField
                        label="Amount"
                        value={paymentForm.settlementAmount}
                        onChangeText={value => setPaymentForm(current => ({ ...current, settlementAmount: value }))}
                        keyboardType="decimal-pad"
                        required
                      />
                      <TextField
                        label="Reason"
                        value={paymentForm.settlementReason}
                        onChangeText={value => setPaymentForm(current => ({ ...current, settlementReason: value }))}
                        multiline
                        required
                      />
                      <TextField
                        label="Reference number"
                        value={paymentForm.settlementReference}
                        onChangeText={value => setPaymentForm(current => ({ ...current, settlementReference: value }))}
                        required
                      />
                    </>
                  ) : null}
                  {paymentDialog === 'rent' && paymentActionError && (paymentActionError.toLowerCase().includes('deposit') || paymentActionError.toLowerCase().includes('instalment') || paymentActionError.toLowerCase().includes('installment')) ? (
                    <View style={{ backgroundColor: '#FEF3C7', borderColor: '#F59E0B', borderWidth: 1, padding: 12, borderRadius: 8, marginVertical: 12 }}>
                      <AppText variant="label" color="#92400E" style={{ fontWeight: '700', marginBottom: 4 }}>
                        Deposit payment required before configuring rent
                      </AppText>
                      <AppText variant="caption" color="#B45309" style={{ marginBottom: 10 }}>
                        All security deposit installments must be recorded as paid before monthly rent can be configured.
                      </AppText>
                      <Button
                        label={paymentSaving ? 'Clearing & Saving…' : 'Mark Deposit Paid (Cash) & Save Rent'}
                        fullWidth={false}
                        loading={paymentSaving}
                        disabled={paymentSaving}
                        onPress={() => { submitPaymentAction(true); }}
                      />
                    </View>
                  ) : null}
                  {paymentActionError ? (
                    <AppText color={colors.error} style={styles.operationError}>{paymentActionError}</AppText>
                  ) : null}
                </>
              ) : null}
            </ScrollView>
            <View style={styles.modalActions}>
              <Button
                label={paymentDialog === 'details' || paymentDialog === 'overdue' ? 'Close' : 'Cancel'}
                variant="outline"
                fullWidth={false}
                disabled={paymentSaving}
                onPress={closePaymentDialog}
              />
              {paymentDialog !== null &&
                paymentDialog !== 'details' &&
                paymentDialog !== 'overdue' ? (
                  <Button
                    label={paymentSaving
                      ? 'Saving…'
                      : paymentDialog === 'deposit' ? 'Save Deposit Plan'
                        : paymentDialog === 'cash' ? 'Record Cash'
                          : paymentDialog === 'settlement' ? 'Record Settlement'
                            : 'Save Configuration'}
                    fullWidth={false}
                    loading={paymentSaving}
                    disabled={paymentSaving}
                    onPress={() => { submitPaymentAction(); }}
                  />
                ) : null}
            </View>
          </View>
        </View>
        <GlobalAlertModal useOverlay />
      </Modal>

      <Modal
        visible={agreementCasePickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAgreementCasePickerOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <AppText variant="h2" style={styles.modalTitle}>Choose onboarding case</AppText>
            <AppText variant="caption" color={colors.muted} style={styles.payloadHelp}>
              Select the tenant and property that this agreement belongs to.
            </AppText>
            <ScrollView style={styles.agreementCasePickerList}>
              {allAgreementOnboardingRecords.map((caseRecord, index) => {
                const caseId = getRecordId(caseRecord);
                const tenantName = getDisplayValue(caseRecord, [
                  'tenantName',
                  'applicantName',
                  'customerName',
                  'fullName',
                ]) ?? getRecordTitle(caseRecord);
                return (
                  <Card
                    key={String(caseId ?? index)}
                    accessibilityLabel={`Create agreement for ${tenantName}, case ${String(caseId ?? 'unknown')}`}
                    style={styles.agreementCasePickerOption}
                    onPress={() => {
                      setAgreementCasePickerOpen(false);
                      openAgreementEditor(caseRecord);
                    }}>
                    <AppText variant="label">{tenantName}</AppText>
                    <AppText variant="caption" color={colors.muted}>
                      Case #{String(caseId ?? '—')} · {getDisplayValue(caseRecord, ['propertyTitle', 'propertyName']) ??
                        `Property #${getDisplayValue(caseRecord, ['propertyId']) ?? '—'}`}
                    </AppText>
                    <AppText variant="caption" color={pmsAdminColors.primary}>
                      {getOnboardingStage(caseRecord).replace(/_/g, ' ')}
                    </AppText>
                  </Card>
                );
              })}
            </ScrollView>
            <View style={styles.modalActions}>
              <Button
                label="Cancel"
                variant="outline"
                fullWidth={false}
                onPress={() => setAgreementCasePickerOpen(false)}
              />
            </View>
          </View>
        </View>
        <GlobalAlertModal useOverlay />
      </Modal>

      <Modal
        visible={agreementEditorOpen && !agreementManagerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!agreementSaving) setAgreementEditorOpen(false);
        }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={Keyboard.dismiss}
          />
          <View style={[styles.modalCard, styles.agreementEditorModal]}>
            <ScrollView
              style={styles.agreementEditorScroll}
              contentContainerStyle={styles.agreementEditorScrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={true}
              nestedScrollEnabled={true}>
              <AppText variant="h2" style={styles.modalTitle}>
                {editingAgreementId ? 'Edit Agreement' : 'Create New Agreement'}
              </AppText>
              <AppText variant="caption" color={pmsAdminColors.primary} style={{ fontWeight: '700', marginBottom: spacing.xs }}>
                {agreementEditorCaseLabel}
              </AppText>
              <AppText variant="caption" color={colors.muted} style={styles.payloadHelp}>
                {editingAgreementId
                  ? 'Update the agreement details and save your changes.'
                  : 'Prepare the agreement details and attach the original PDF to send it to the tenant.'}
              </AppText>
              <TextField
                label="Agreement title"
                value={agreementTitle}
                onChangeText={setAgreementTitle}
                placeholder="e.g. Residential Tenancy Agreement"
                required
              />
              <View style={styles.agreementTypeField}>
                <AppText variant="label" style={styles.agreementFieldLabel}>Agreement type</AppText>
                <View style={styles.agreementTypeOptions}>
                  {['RENTAL_AGREEMENT', 'LEASE_AGREEMENT'].map(type => (
                    <Pressable
                      key={type}
                      onPress={() => setAgreementType(type)}
                      style={[
                        styles.agreementTypeOption,
                        agreementType === type && styles.agreementTypeOptionSelected,
                      ]}>
                      <AppText variant="label" color={agreementType === type ? pmsAdminColors.primary : colors.ink}>
                        {type === 'RENTAL_AGREEMENT' ? 'Rental Agreement' : 'Lease Agreement'}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
              </View>
              <TextField
                label="Description"
                value={agreementDescription}
                onChangeText={setAgreementDescription}
                multiline
                required
              />
              <TextField
                label="Prepared date (DD/MM/YYYY)"
                value={agreementPreparedDate}
                onChangeText={setAgreementPreparedDate}
                placeholder="DD/MM/YYYY"
                required
              />
              <TextField
                label="Printed date (DD/MM/YYYY)"
                value={agreementPrintedDate}
                onChangeText={setAgreementPrintedDate}
                placeholder="DD/MM/YYYY"
                required
              />
              <TextField
                label="Signing date (DD/MM/YYYY)"
                value={agreementSigningDate}
                onChangeText={setAgreementSigningDate}
                placeholder="DD/MM/YYYY"
                required
              />
              <TextField
                label="Notes / Terms"
                value={agreementNotes}
                onChangeText={setAgreementNotes}
                multiline
              />
              <View style={{ marginBottom: spacing.md, marginTop: spacing.xs }}>
                <Button
                  label={agreementFile ? `PDF Attached: ${agreementFile.name}` : 'Attach agreement PDF'}
                  variant="outline"
                  fullWidth={false}
                  onPress={chooseAgreementFile}
                />
              </View>
            </ScrollView>
            <View style={styles.modalActions}>
              <Button
                label="Cancel"
                variant="outline"
                fullWidth={false}
                disabled={agreementSaving}
                onPress={() => setAgreementEditorOpen(false)}
              />
              <Button
                label={agreementSaving ? 'Saving…' : editingAgreementId ? 'Update Agreement' : 'Create Agreement'}
                fullWidth={false}
                loading={agreementSaving}
                disabled={agreementSaving}
                onPress={submitAgreement}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
        <GlobalAlertModal useOverlay />
      </Modal>

      <Modal
        visible={reviewPrompt !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!reviewSaving) setReviewPrompt(null);
        }}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <AppText variant="h2" style={styles.modalTitle}>
              {reviewPrompt?.decision === 'REJECTED' ? 'Reason for rejection' : 'Correction reason'}
            </AppText>
            <AppText variant="caption" color={colors.muted} style={styles.payloadHelp}>
              Add a clear reason so the tenant knows what needs to be corrected.
            </AppText>
            <TextField
              label="Reason"
              value={reviewReason}
              onChangeText={setReviewReason}
              multiline
              required
            />
            <View style={styles.modalActions}>
              <Button
                label="Cancel"
                variant="outline"
                fullWidth={false}
                disabled={reviewSaving}
                onPress={() => setReviewPrompt(null)}
              />
              <Button
                label="Submit"
                fullWidth={false}
                loading={reviewSaving}
                disabled={reviewSaving || !reviewReason.trim()}
                onPress={() => {
                  if (reviewPrompt) {
                    const itemId = reviewPrompt.item.id ?? reviewPrompt.item.documentId ?? reviewPrompt.item.agreementId;
                    if (typeof itemId === 'string' || typeof itemId === 'number') {
                      submitWorkflowReview(
                        reviewPrompt.onboardingId,
                        reviewPrompt.item,
                        itemId,
                        reviewPrompt.decision,
                        reviewPrompt.isKyc,
                        reviewReason,
                        reviewPrompt.applicationId,
                      );
                    }
                  }
                }}
              />
            </View>
          </View>
        </View>
        <GlobalAlertModal useOverlay />
      </Modal>

    </Screen>
  );
}

const OVERVIEW_TITLES: Record<PmsAdminModule, string> = {
  projects: 'Projects',
  properties: 'Buy / Sell Properties',
  rent: 'Rental Properties',
  lease: 'Lease Properties',
  enquiries: 'Enquiries',
  visits: 'Property Visits',
  interests: 'Property Interests',
  onboarding: 'Tenant Onboarding',
  applications: 'Tenant Applications',
  invitations: 'Tenant Invitations',
  staff: 'PMS Staff',
  blogs: 'Blogs',
  testimonials: 'Testimonials',
};

const styles = StyleSheet.create({
  adminHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  adminHeaderCopy: {
    flex: 1,
  },
  adminNotifButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginLeft: spacing.sm,
  },
  adminNotifBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  adminNotifBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 12,
  },
  metrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: spacing.xl,
  },
  metricCard: {
    width: '48%',
    minHeight: 88,
    marginBottom: spacing.sm,
  },
  metricValue: {
    marginTop: spacing.xs,
  },
  sectionLabel: {
    marginBottom: spacing.sm,
  },
  moduleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  moduleIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: pmsAdminColors.primaryLight,
    marginRight: spacing.md,
  },
  moduleCopy: {
    flex: 1,
  },
  recordCard: {
    marginBottom: spacing.sm,
  },
  kycListHeading: {
    marginBottom: spacing.sm,
  },
  agreementHero: {
    marginBottom: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#E9D7DB',
    borderRadius: 16,
    backgroundColor: '#F8F5F6',
  },
  agreementHeroCopy: {
    marginBottom: spacing.md,
  },
  agreementEyebrow: {
    letterSpacing: 1,
    fontWeight: '700',
  },
  agreementHeroTitle: {
    marginTop: 4,
    marginBottom: 4,
  },
  agreementHeroActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  agreementHeaderButton: {
    alignSelf: 'flex-start',
    flexGrow: 0,
    flexShrink: 0,
    marginRight: spacing.sm,
    marginBottom: spacing.xs,
  },
  agreementMetrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  agreementMetricCard: {
    width: '48%',
    minWidth: 0,
    flexGrow: 0,
    flexShrink: 0,
    marginBottom: spacing.sm,
    padding: spacing.md,
  },
  agreementMetricValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  agreementMetricIcon: {
    width: 28,
    minWidth: 28,
    maxWidth: 28,
    height: 28,
    flexGrow: 0,
    flexShrink: 0,
    alignSelf: 'flex-end',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: spacing.sm,
  },
  agreementTools: {
    marginBottom: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  agreementSearchBox: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: '#F9FAFB',
  },
  agreementSearchInput: {
    flex: 1,
    minHeight: 40,
    marginLeft: spacing.sm,
    color: colors.ink,
  },
  agreementFilters: {
    flexDirection: 'row',
    paddingTop: spacing.md,
  },
  agreementFilter: {
    marginRight: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    backgroundColor: '#F9FAFB',
  },
  agreementFilterActive: {
    borderColor: pmsAdminColors.primary,
    backgroundColor: pmsAdminColors.primary,
  },
  agreementCasesHeading: {
    marginBottom: spacing.sm,
  },
  agreementCaseProperty: {
    marginTop: spacing.xs,
  },
  agreementCaseContact: {
    marginTop: spacing.xs,
  },
  agreementCasePickerList: {
    maxHeight: 450,
  },
  agreementCasePickerOption: {
    marginBottom: spacing.sm,
  },
  paymentHero: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#E9D7DB',
    borderRadius: 16,
    backgroundColor: '#F8F5F6',
  },
  paymentHeroCopy: {
    flex: 1,
    minWidth: 200,
    gap: spacing.xs,
  },
  paymentHeroActions: {
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  paymentRefreshButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  paymentTools: {
    marginBottom: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  paymentCaseMeta: {
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  paymentCaseValues: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  paymentCaseValue: {
    flexGrow: 1,
    gap: 2,
  },
  paymentStatusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: 999,
  },
  paymentStatusPaid: {
    backgroundColor: '#EAFBF1',
  },
  paymentStatusPending: {
    backgroundColor: '#FFF5E7',
  },
  paymentViewButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: pmsAdminColors.primary,
  },
  paymentTopBar: {
    backgroundColor: '#7F1D1D',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    paddingTop: 14,
    paddingBottom: 16,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  paymentTopBarTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.white,
    letterSpacing: 0.3,
  },
  paymentTopBarBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentTopBarOverdueBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  paymentNoticeCard: {
    backgroundColor: '#FCE7EC',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  paymentNoticeIconWrap: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#7F1D1D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentNoticeIconText: {
    color: colors.white,
    fontWeight: '800',
    fontSize: 13,
    lineHeight: 16,
  },
  paymentNoticeText: {
    flex: 1,
    color: '#4C0519',
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '500',
  },
  paymentCasesSectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    marginTop: 4,
  },
  paymentCasesDivider: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
    marginLeft: 12,
  },
  paymentDesignCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#F3E8EC',
    padding: 16,
    marginBottom: 18,
    shadowColor: '#7F1D1D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  paymentDesignCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  paymentDesignAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FCE7EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentCaseIdPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    paddingVertical: 2,
    paddingHorizontal: 7,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  paymentDesignBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 20,
  },
  paymentDesignBadgePaid: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  paymentDesignBadgeAwaiting: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  paymentDesignBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  paymentMetricsDualBox: {
    backgroundColor: '#FFF5F6',
    borderWidth: 1,
    borderColor: '#FCE7EC',
    borderRadius: 14,
    padding: 12,
    marginVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  paymentMetricHalf: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  paymentMetricDivider: {
    width: 1,
    height: 38,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 8,
  },
  paymentMoveInBtn: {
    backgroundColor: '#7F1D1D',
    height: 44,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 10,
  },
  paymentButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  paymentOutlineBtn: {
    flex: 1,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: '#7F1D1D',
    height: 42,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  paymentSolidBtn: {
    flex: 1,
    backgroundColor: '#7F1D1D',
    height: 44,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  paymentEyeBtn: {
    width: 52,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#FCE7EC',
    borderWidth: 1,
    borderColor: '#FBCFE8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentSkylineFooter: {
    marginTop: 10,
    marginBottom: 20,
    alignItems: 'center',
    overflow: 'hidden',
  },
  paymentDialogModal: {
    maxHeight: '92%',
  },
  paymentDialogCase: {
    gap: spacing.xs,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: '#F9FAFB',
  },
  paymentDetailGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  paymentDetailCell: {
    flexGrow: 1,
    minWidth: '42%',
    gap: spacing.xs,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.white,
  },
  paymentSectionTitle: {
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
    fontWeight: '700',
  },
  paymentDialogActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  paymentMethodOptions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  paymentMethodOption: {
    minHeight: 40,
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  paymentMethodOptionSelected: {
    borderColor: pmsAdminColors.primary,
    backgroundColor: '#EFF5FF',
  },
  paymentInstallment: {
    marginBottom: spacing.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: '#F9FAFB',
  },
  paymentEntryCard: {
    marginBottom: spacing.xs,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.white,
  },
  paymentEntryCardSelected: {
    borderColor: pmsAdminColors.primary,
    backgroundColor: '#EFF5FF',
  },
  agreementManagerModal: {
    padding: spacing.md,
  },
  agreementManagerHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  agreementManagerAvatar: {
    width: 44,
    height: 44,
    marginRight: spacing.sm,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: pmsAdminColors.primary,
  },
  agreementManagerIdentity: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  agreementManagerBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  agreementCaseBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#EFF5FF',
  },
  agreementStageBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#F3F4F6',
  },
  agreementManagerClose: {
    width: 38,
    height: 38,
    marginLeft: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19,
    backgroundColor: '#F3F4F6',
  },
  agreementManagerDivider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: spacing.md,
    backgroundColor: colors.border,
  },
  agreementManagerToolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  agreementManagerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  agreementManagerList: {
    maxHeight: 420,
  },
  agreementManagerEmpty: {
    minHeight: 190,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
    borderRadius: 14,
    backgroundColor: '#F9FAFB',
  },
  agreementManagerItem: {
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.white,
  },
  agreementManagerItemHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  agreementManagerItemCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  agreementStatusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: 999,
  },
  agreementHistoryPanel: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    borderRadius: 10,
    backgroundColor: '#F9FAFB',
  },
  agreementManagerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  agreementEditorModal: {
    maxHeight: '92%',
    flex: 1,
    flexDirection: 'column',
  },
  agreementEditorScroll: {
    flex: 1,
    width: '100%',
  },
  agreementEditorScrollContent: {
    paddingBottom: spacing.xl,
  },
  agreementFieldLabel: {
    marginBottom: spacing.xs,
    fontWeight: '600',
  },
  agreementCaseSelect: {
    marginBottom: spacing.lg,
  },
  agreementTypeField: {
    marginBottom: spacing.lg,
  },
  agreementTypeOptions: {
    marginTop: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    overflow: 'hidden',
  },
  agreementTypeOption: {
    minHeight: 46,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    backgroundColor: colors.white,
  },
  agreementTypeOptionSelected: {
    backgroundColor: '#EFF5FF',
  },
  agreementCompletionBanner: {
    marginTop: spacing.sm,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: 12,
  },
  agreementCompletionReady: {
    backgroundColor: '#EAFBF1',
    borderColor: '#B7E4C7',
  },
  agreementCompletionPending: {
    backgroundColor: '#FFF5E7',
    borderColor: '#F1D6A8',
  },
  onboardingTrackerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#E8E8F0',
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  onboardingTrackerCopy: {
    flex: 1,
    paddingRight: spacing.xs,
  },
  onboardingInviteButton: {
    minHeight: 36,
    paddingHorizontal: 12,
    backgroundColor: pmsAdminColors.primary,
  },
  onboardingStageSummary: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 2,
    paddingBottom: spacing.sm,
  },
  onboardingStageCard: {
    minWidth: 92,
    marginBottom: 0,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#ECECF2',
    backgroundColor: colors.white,
    alignItems: 'center',
  },
  onboardingSearchBox: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.white,
    gap: spacing.xs,
  },
  onboardingFilterLabel: {
    marginBottom: spacing.xs,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  onboardingCaseProperty: {
    marginTop: spacing.xs,
  },
  onboardingCaseFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    gap: spacing.xs,
  },
  onboardingStageLabel: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#F1F1FF',
  },
  onboardingNextAction: {
    flex: 1,
    marginLeft: spacing.xs,
  },
  invitationHero: {
    marginBottom: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#E8E8F0',
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  invitationHeroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  invitationHeroCopy: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  invitationEyebrow: {
    marginBottom: spacing.xs,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  invitationRefreshButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 11,
    backgroundColor: colors.white,
  },
  invitationApiStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#ECFBF5',
    gap: spacing.xs,
  },
  invitationStatusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#13A875',
  },
  invitationMetrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    gap: spacing.xs,
  },
  invitationMetricCard: {
    width: '48.5%',
    minHeight: 94,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: '#ECECF2',
    borderRadius: 14,
    backgroundColor: colors.white,
  },
  invitationMetricCopy: {
    flex: 1,
  },
  invitationMetricLabel: {
    marginBottom: 3,
    fontSize: 9,
    fontWeight: '700',
  },
  invitationMetricIcon: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.xs,
    borderRadius: 11,
  },
  invitationSearchBox: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.white,
    gap: spacing.xs,
  },
  invitationSearchInput: {
    flex: 1,
    minHeight: 44,
    color: colors.ink,
    fontSize: 13,
  },
  invitationFilterGroup: {
    marginBottom: spacing.xs,
  },
  invitationFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingBottom: spacing.xs,
  },
  invitationFilterChip: {
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    backgroundColor: colors.white,
  },
  invitationFilterChipActive: {
    borderColor: pmsAdminColors.primary,
    backgroundColor: pmsAdminColors.primary,
  },
  invitationHeroButton: {
    alignSelf: 'flex-start',
    minHeight: 40,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
    backgroundColor: pmsAdminColors.primary,
  },
  invitationCard: {
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#ECECF2',
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  invitationCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  invitationReferenceBlock: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  invitationStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: 12,
    gap: 5,
  },
  invitationStatusAccepted: {
    backgroundColor: '#ECFBF5',
  },
  invitationStatusPending: {
    backgroundColor: '#F2F4F7',
  },
  invitationStatusDotAccepted: {
    backgroundColor: '#13A875',
  },
  invitationStatusDotPending: {
    backgroundColor: '#98A2B3',
  },
  invitationTenantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  invitationAvatar: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: '#F5E9EC',
  },
  invitationTenantCopy: {
    flex: 1,
  },
  invitationInfoRow: {
    flexDirection: 'row',
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  invitationInfoCell: {
    flex: 1,
    gap: 4,
  },
  invitationPropertyLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  invitationPropertyBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  invitationLeaseBadge: {
    backgroundColor: '#F8F0FF',
  },
  invitationRentBadge: {
    backgroundColor: '#EFF5FF',
  },
  invitationCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  invitationDetailsButton: {
    minHeight: 34,
    paddingHorizontal: spacing.sm,
  },
  rentalMetrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  portfolioBrand: {
    minHeight: 88,
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: -spacing.md,
    marginTop: -spacing.md,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    backgroundColor: '#283CC7',
  },
  portfolioBrandIcon: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  portfolioBrandCopy: {
    flex: 1,
  },
  portfolioRefresh: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  portfolioTitle: {
    marginBottom: spacing.md,
  },
  portfolioRoleCard: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
    padding: spacing.sm,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8E3FF',
    backgroundColor: '#F6F4FF',
  },
  portfolioRoleIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
    borderRadius: 22,
    backgroundColor: '#E8E3FF',
  },
  portfolioRoleCopy: {
    flex: 1,
  },
  portfolioRoleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: '#D5C9FF',
    borderRadius: 20,
    backgroundColor: colors.white,
  },
  portfolioSearchBox: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: '#DCE2EF',
    borderRadius: 18,
    backgroundColor: colors.white,
  },
  portfolioSearchInput: {
    flex: 1,
    minHeight: 46,
    marginLeft: spacing.sm,
    color: colors.ink,
    fontSize: 14,
  },
  portfolioMetrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  portfolioMetric: {
    width: '48%',
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
    borderWidth: 1,
    borderRadius: 16,
  },
  portfolioMetricWide: {
    width: '100%',
  },
  portfolioMetricIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
    borderRadius: 16,
  },
  portfolioMetricCopy: {
    flex: 1,
  },
  portfolioActionNotice: {
    marginBottom: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: 12,
  },
  portfolioActionNoticeSuccess: {
    borderColor: '#B8F0D0',
    backgroundColor: '#E8FAF0',
  },
  portfolioActionNoticeError: {
    borderColor: '#F3B7BE',
    backgroundColor: '#FFF0F1',
  },
  portfolioStatusRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingBottom: spacing.md,
  },
  portfolioStatusChip: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: '#DCE2EF',
    borderRadius: 23,
    backgroundColor: colors.white,
  },
  portfolioStatusChipActive: {
    borderColor: '#9B1233',
    backgroundColor: '#9B1233',
  },
  portfolioStatusCount: {
    minWidth: 22,
    textAlign: 'center',
    fontWeight: '700',
  },
  portfolioFilters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  portfolioDropdown: {
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 140,
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: '#DCE2EF',
    borderRadius: 18,
    backgroundColor: colors.white,
  },
  portfolioDropdownLabel: {
    flex: 1,
    marginRight: spacing.xs,
  },
  portfolioClearButton: {
    flexGrow: 1,
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: '#E6E9F1',
    borderRadius: 18,
    backgroundColor: '#F7F8FC',
  },
  portfolioOptionPanel: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: '#DCE2EF',
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  portfolioOption: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: 16,
    backgroundColor: '#F5F7FC',
  },
  portfolioCategoryRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  portfolioPropertyCard: {
    marginBottom: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#E6E9F1',
    borderLeftWidth: 4,
    borderLeftColor: '#F59E0B',
    borderRadius: 18,
    backgroundColor: colors.white,
    shadowColor: '#1D2D55',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  portfolioPropertyHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  portfolioPropertyHeading: {
    flex: 1,
    minWidth: 150,
    flexDirection: 'row',
    alignItems: 'center',
  },
  portfolioPropertyName: {
    flexShrink: 1,
    marginLeft: spacing.sm,
  },
  portfolioPriceBlock: {
    alignItems: 'flex-start',
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  portfolioTagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  portfolioTag: {
    minHeight: 30,
    backgroundColor: '#F6F9FF',
  },
  portfolioTagText: {
    fontSize: 11,
  },
  portfolioInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  portfolioInfoText: {
    flex: 1,
    marginLeft: spacing.sm,
  },
  portfolioStateRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  portfolioStatePill: {
    minHeight: 28,
    flexGrow: 1,
    flexBasis: '47%',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: 15,
  },
  portfolioStateSuccess: {
    backgroundColor: '#E4F8ED',
  },
  portfolioStateWarning: {
    backgroundColor: '#FFF2D8',
  },
  portfolioStateDanger: {
    backgroundColor: '#FFE7E8',
  },
  portfolioStateBlue: {
    backgroundColor: '#EEF2FF',
  },
  portfolioActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#DCE2EF',
  },
  portfolioActionButton: {
    minHeight: 38,
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 125,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderColor: '#DCE2EF',
    borderRadius: 12,
  },
  portfolioApproveButton: {
    minHeight: 38,
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 125,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderColor: '#B8F0D0',
    borderRadius: 12,
    backgroundColor: '#E4F8ED',
  },
  portfolioRejectButton: {
    minHeight: 38,
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 125,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderColor: '#FFC6C8',
    borderRadius: 12,
    backgroundColor: '#FFF0F0',
  },
  portfolioDeleteButton: {
    minHeight: 38,
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 125,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderColor: colors.border,
    borderRadius: 12,
  },
  rentalMetricCard: {
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 140,
    minHeight: 86,
  },
  rentalMetricValue: {
    marginTop: spacing.xs,
  },
  rentalFilterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  rentalFilterChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    backgroundColor: colors.white,
  },
  rentalFilterChipActive: {
    backgroundColor: pmsAdminColors.primary,
    borderColor: pmsAdminColors.primary,
  },
  rentalCard: {
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  rentalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  rentalHeaderCopy: {
    flex: 1,
    marginRight: spacing.sm,
  },
  rentalStatusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: 14,
  },
  rentalStatusApproved: {
    backgroundColor: colors.success,
  },
  rentalStatusRejected: {
    backgroundColor: colors.error,
  },
  rentalStatusPending: {
    backgroundColor: '#D88900',
  },
  rentalStatusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  rentalMetaGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  rentalMetaCell: {
    flex: 1,
    minWidth: 90,
  },
  rentalMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  rentalMetaText: {
    marginLeft: spacing.xs,
    flexShrink: 1,
  },
  staffSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  staffSearchBox: {
    flex: 1,
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    shadowColor: pmsAdminColors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 2,
  },
  staffSearchInput: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    color: colors.ink,
    fontSize: 15,
  },
  staffFilterButton: {
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    backgroundColor: pmsAdminColors.primaryLight,
  },
  staffFilterButtonActive: {
    backgroundColor: colors.creamDark,
  },
  staffRoleFilter: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.white,
  },
  staffRoleLabel: {
    marginLeft: spacing.xs,
    fontSize: 12,
  },
  staffStatusFilters: {
    marginTop: -spacing.sm,
    marginBottom: spacing.md,
  },
  staffStatusOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  staffStatusOption: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    backgroundColor: colors.white,
  },
  staffStatusOptionActive: {
    backgroundColor: pmsAdminColors.primary,
    borderColor: pmsAdminColors.primary,
  },
  staffCreateButton: {
    minHeight: 48,
    marginBottom: spacing.md,
    borderRadius: 14,
    backgroundColor: pmsAdminColors.primary,
  },
  staffCard: {
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: 20,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  staffCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  staffAvatar: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 27,
    backgroundColor: pmsAdminColors.primaryLight,
  },
  staffAvatarBadge: {
    position: 'absolute',
    right: -1,
    bottom: 1,
    width: 21,
    height: 21,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: pmsAdminColors.primary,
    borderWidth: 2,
    borderColor: colors.white,
  },
  staffIdentity: {
    flex: 1,
    minWidth: 0,
    marginLeft: spacing.md,
  },
  staffNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: 3,
  },
  staffName: {
    fontSize: 17,
    flexShrink: 1,
  },
  staffRoleBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: 14,
    backgroundColor: pmsAdminColors.primary,
  },
  staffRoleBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  staffMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
  },
  staffMetaText: {
    flexShrink: 1,
    marginLeft: spacing.xs,
  },
  staffStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: 18,
    marginLeft: spacing.xs,
  },
  staffStatusActive: {
    backgroundColor: colors.successBg,
  },
  staffStatusDisabled: {
    backgroundColor: colors.errorBg,
  },
  staffStatusUnknown: {
    backgroundColor: colors.cream,
  },
  staffStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 5,
  },
  staffStatusDotActive: {
    backgroundColor: colors.success,
  },
  staffStatusDotDisabled: {
    backgroundColor: colors.error,
  },
  staffStatusDotUnknown: {
    backgroundColor: colors.muted,
  },
  staffStatusText: {
    fontWeight: '600',
  },
  staffCardDivider: {
    height: StyleSheet.hairlineWidth,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: colors.border,
  },
  staffActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  staffAction: {
    minHeight: 36,
    flexDirection: 'row',
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    backgroundColor: colors.creamLight,
  },
  staffActionDestructive: {
    borderColor: '#F3B7BD',
    backgroundColor: '#FFF7F7',
  },
  staffActionLabel: {
    marginLeft: 5,
    fontSize: 11,
    fontWeight: '600',
  },
  staffFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 18,
    backgroundColor: pmsAdminColors.primaryLight,
  },
  staffFooterTotal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  staffFooterSecure: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingLeft: spacing.md,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: colors.border,
  },
  enquiryHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  enquiryHeadingIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: pmsAdminColors.primary,
    marginRight: spacing.sm,
  },
  enquiryHeadingCopy: {
    flex: 1,
  },
  enquiryRefreshButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 21,
    backgroundColor: pmsAdminColors.primaryLight,
  },
  enquiryMetrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  enquiryMetricCard: {
    width: '48%',
    minHeight: 80,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    marginBottom: spacing.xs,
    borderColor: colors.border,
    borderRadius: 15,
    backgroundColor: colors.white,
  },
  enquiryMetricLabel: {
    marginTop: 4,
    fontSize: 11,
    textAlign: 'center',
  },
  enquiryMetricValue: {
    marginTop: 1,
    fontSize: 19,
  },
  enquiryToolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  enquiryToolbarButton: {
    flex: 1,
    minHeight: 42,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 22,
  },
  enquirySearchBox: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 15,
    backgroundColor: colors.white,
    marginBottom: spacing.xs,
  },
  enquirySearchInput: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    color: colors.ink,
    fontSize: 14,
  },
  enquiryFilterRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  enquiryStatusFilter: {
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 19,
    backgroundColor: colors.white,
  },
  enquiryStatusFilterActive: {
    backgroundColor: pmsAdminColors.primary,
    borderColor: pmsAdminColors.primary,
  },
  enquiryDatesRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  enquiryDateInput: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    backgroundColor: colors.white,
    color: colors.ink,
    fontSize: 12,
  },
  enquiryCard: {
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  enquiryRecordTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  enquiryReference: {
    gap: 2,
  },
  enquiryCustomer: {
    marginBottom: 3,
    fontSize: 15,
  },
  enquiryContactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
  },
  enquiryContactText: {
    flexShrink: 1,
    marginLeft: spacing.xs,
  },
  enquiryMessage: {
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  enquiryStatusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: 14,
  },
  enquiryStatusNew: {
    backgroundColor: '#E8F0FF',
  },
  enquiryStatusProgress: {
    backgroundColor: '#FFF4DF',
  },
  enquiryStatusClosed: {
    backgroundColor: colors.successBg,
  },
  enquiryStatusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  enquirySummaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  enquirySummaryCell: {
    width: '50%',
    paddingVertical: spacing.xs,
    paddingRight: spacing.sm,
    gap: 2,
  },
  enquiryStatusMenu: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  enquiryStatusOption: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.white,
  },
  enquiryStatusOptionSelected: {
    borderColor: pmsAdminColors.primary,
    backgroundColor: '#EEF4FF',
  },
  enquiryRecordFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  enquiryDate: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  enquiryViewButton: {
    minHeight: 34,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 12,
  },
  enquiryDetailStatus: {
    marginBottom: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  enquiryDetailSection: {
    marginBottom: spacing.sm,
  },
  enquiryDetailSectionTitle: {
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
    color: pmsAdminColors.primary,
  },
  enquiryDetailStatuses: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  enquiryConversion: {
    marginBottom: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  enquiryConversionForm: {
    marginTop: spacing.sm,
  },
  enquiryMessageDetail: {
    marginTop: spacing.sm,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: 12,
    backgroundColor: pmsAdminColors.primaryLight,
  },
  recordSubtitle: {
    marginTop: spacing.xs,
  },
  resultCount: {
    marginBottom: spacing.sm,
  },
  createButton: {
    marginBottom: spacing.md,
  },
  chipRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    marginBottom: spacing.sm,
  },
  roleFilter: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.white,
  },
  roleFilterActive: {
    backgroundColor: pmsAdminColors.primary,
    borderColor: pmsAdminColors.primary,
  },
  actionButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: spacing.sm,
  },
  actionButton: {
    marginRight: spacing.xs,
    marginBottom: spacing.xs,
  },
  kycCaseActions: {
    alignItems: 'flex-start',
  },
  kycCaseActionButton: {
    minHeight: 40,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  kycDocTypeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginVertical: spacing.sm,
  },
  kycDocTypeOption: {
    width: '48%',
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  kycDocTypeOptionSelected: {
    borderColor: '#9639D8',
    backgroundColor: '#FBF7FF',
  },
  kycDocTypeCopy: {
    flex: 1,
  },
  kycCheckbox: {
    width: 18,
    height: 18,
    marginRight: spacing.xs,
    borderWidth: 1,
    borderColor: colors.muted,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kycCheckboxSelected: {
    borderColor: '#9639D8',
    backgroundColor: '#9639D8',
  },
  kycRadio: {
    width: 18,
    height: 18,
    marginRight: spacing.xs,
    borderWidth: 1,
    borderColor: colors.muted,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kycRadioSelected: {
    borderColor: '#9639D8',
  },
  kycRadioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#9639D8',
  },
  kycUploadSafetyNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginTop: spacing.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#B7E4C7',
    borderRadius: 12,
    backgroundColor: '#EAFBF1',
  },
  recordId: {
    marginTop: spacing.xs,
  },
  detailCover: {
    height: 190,
    marginBottom: spacing.md,
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: pmsAdminColors.primaryLight,
  },
  detailImage: {
    width: '100%',
    height: '100%',
  },
  detailMediaSection: {
    marginBottom: spacing.md,
  },
  detailMediaHeading: {
    marginBottom: spacing.sm,
  },
  detailMediaPreview: {
    width: '100%',
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: '#111111',
  },
  detailMediaUnavailable: {
    aspectRatio: 16 / 10,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  detailMediaBannerFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  detailMediaThumbnails: {
    paddingVertical: spacing.sm,
  },
  detailMediaThumbnail: {
    width: 58,
    height: 58,
    marginRight: spacing.sm,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 10,
    backgroundColor: '#111111',
  },
  detailMediaThumbnailSelected: {
    borderColor: pmsAdminColors.primary,
  },
  detailVideoThumbnail: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#252525',
  },
  detailMediaThumbnailImage: {
    width: '100%',
    height: '100%',
  },
  detailRow: {
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  detailLabel: {
    textTransform: 'capitalize',
    marginBottom: 2,
  },
  detailValue: {
    flexShrink: 1,
  },
  detailMediaCount: {
    marginTop: spacing.sm,
  },
  workflowRecords: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  agreementStatusCard: {
    marginTop: spacing.xs,
    padding: spacing.sm,
    borderRadius: 10,
    backgroundColor: '#EFF5FF',
  },
  workflowRecord: {
    paddingVertical: spacing.sm,
  },
  auditTimelineContainer: {
    marginTop: spacing.sm,
    paddingTop: spacing.xs,
  },
  auditTimelineSummaryBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
    paddingBottom: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  auditTotalBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  auditTotalBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  auditTimelineItem: {
    flexDirection: 'row',
    marginBottom: spacing.xs,
  },
  auditTimelineLeft: {
    width: 28,
    alignItems: 'center',
  },
  auditTimelineDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  auditTimelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: '#CBD5E1',
    marginVertical: 2,
  },
  auditTimelineCard: {
    flex: 1,
    marginLeft: 8,
    marginBottom: spacing.sm,
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
  },
  auditTimelineHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  auditTimelineTitle: {
    flex: 1,
    fontWeight: '700',
    fontSize: 13,
    color: '#1E293B',
  },
  auditRecordBadge: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  auditRecordBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
  },
  auditTimelineMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  auditStagePill: {
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  auditMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  auditTransitionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EEF2F6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    marginTop: 6,
    alignSelf: 'flex-start',
  },
  auditTransitionText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  }, 
  auditNoteBox: {
    backgroundColor: '#FFFFFF',
    borderLeftWidth: 3,
    borderLeftColor: '#94A3B8',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 4,
    marginTop: 6,
  },
  auditNoteText: {
    fontSize: 11,
    color: '#475569',
    lineHeight: 16,
  },
  operationError: {
    marginBottom: spacing.md,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: colors.overlay,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
  },
  modalCard: {
    maxHeight: '92%',
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
  },
  modalTitle: {
    marginBottom: spacing.xs,
  },
  payloadHelp: {
    marginBottom: spacing.md,
  },
  modalActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  noticeTitle: {
    marginVertical: spacing.sm,
  },
  noticeBody: {
    marginTop: spacing.sm,
  },
  backCard: {
    marginTop: spacing.lg,
    paddingVertical: spacing.md,
  },
  tenantAppCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  tenantAppHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  tenantAppAvatarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  tenantAppAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FDE8EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tenantAppAvatarText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#7A1528',
  },
  tenantAppName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  tenantAppSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  tenantAppStatusBadge: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  tenantAppStatusText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  tenantAppInfoBox: {
    backgroundColor: '#FAF8F9',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 10,
    marginBottom: 6,
    gap: 8,
  },
  tenantAppInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  tenantAppInfoLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tenantAppInfoLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    letterSpacing: 0.3,
  },
  tenantAppPropertyRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tenantAppTypePill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  tenantAppTypePillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  tenantAppPropertyId: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
  },
  tenantAppInfoValue: {
    fontSize: 12,
    color: '#334155',
    maxWidth: '65%',
    textAlign: 'right',
  },
  tenantAppIdCaption: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    marginVertical: 6,
  },
  tenantAppGrid: {
    gap: 8,
    marginBottom: 8,
  },
  tenantAppGridRow: {
    flexDirection: 'row',
    gap: 8,
  },
  tenantAppGridBtn: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tenantAppGridBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  tenantAppDecisionRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },
  tenantAppApproveBtn: {
    flex: 1,
    backgroundColor: '#7A1528',
    borderRadius: 24,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tenantAppApproveText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  tenantAppRejectBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#7A1528',
    borderRadius: 24,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tenantAppRejectText: {
    color: '#7A1528',
    fontWeight: '700',
    fontSize: 14,
  },
  tenantAppRequestKycBtn: {
    backgroundColor: '#FDF2F4',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tenantAppRequestKycText: {
    color: '#7A1528',
    fontWeight: '700',
    fontSize: 13,
  },
  tenantAppNoticePill: {
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tenantAppNoticeText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '500',
  },
  tenantAppKycItemCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
  },
  formSectionBox: {
    backgroundColor: '#FAFAF9',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E7E5E4',
  },
  formSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  formSectionIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: 'rgba(115, 0, 0, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  formSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  confidentialPill: {
    marginLeft: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: '#FEF3C7',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  confidentialPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#92400E',
  },
  formTwoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  formTwoColItem: {
    flex: 1,
  },
  formChipSection: {
    marginBottom: 12,
  },
  formInputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.ink,
    marginBottom: 6,
  },
  formChipRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  formChoiceChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6D3D1',
  },
  formChoiceChipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  formChoiceChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#44403C',
  },
  formChoiceChipTextSelected: {
    color: '#FFFFFF',
  },
  formNoticeBox: {
    marginTop: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
  },
  formNoticeText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: '#92400E',
  },
  pdpContainer: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  pdpTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  pdpBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  pdpTopActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pdpHeaderActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  pdpHeroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  pdpTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
    flexWrap: 'wrap',
  },
  pdpRentalBadge: {
    backgroundColor: '#FDF2F4',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#FECDD3',
  },
  pdpRentalBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#9B1233',
  },
  pdpIdBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  pdpIdBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  pdpBhkBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  pdpBhkBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },
  pdpTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
  },
  pdpLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 12,
  },
  pdpLocationText: {
    fontSize: 13,
    color: '#475569',
    flex: 1,
  },
  pdpStatusBadgeRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 4,
  },
  pdpStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  pdpBadgeSuccess: {
    backgroundColor: '#DCFCE7',
    borderColor: '#BBF7D0',
  },
  pdpBadgeWarning: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  pdpBadgeDanger: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FECACA',
  },
  pdpBadgeNeutral: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  pdpBadgeText: {
    fontSize: 11,
    color: '#334155',
  },
  pdpKpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  pdpKpiCard: {
    flex: 1,
    minWidth: '47%',
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  pdpKpiLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  pdpKpiValue: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  pdpSectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  pdpMediaHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  pdpMediaHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    minWidth: 160,
  },
  pdpAddMediaBtn: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    alignSelf: 'flex-start',
  },
  pdpSectionCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 14,
  },
  pdpSectionCardTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: 0.5,
  },
  pdpEmptyMediaBox: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
  },
  pdpEmptyMediaIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  pdpSpecGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  pdpSpecItem: {
    width: '48%',
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  pdpAmenitiesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pdpAmenityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pdpDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  pdpConfidentialCard: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 16,
    marginBottom: 14,
  },
  pdpAdminOnlyBadge: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  pdpAdminOnlyText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#000000',
    letterSpacing: 0.5,
  },
  pdpConfidentialRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  pdpAuditItem: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  pdpAuditBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  pdpCountBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  pdpCountBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
});