import { EnquiryPayload } from '../types/api';
import { ApiError } from './errors';
import { apiPost } from './client';

/**
 * Normalizes property category to a valid architectural propertyType recognized by the backend:
 * 'Apartment', 'Independent House', 'Villa', 'Commercial', 'Plot'.
 * Never returns 'RENT' or 'LEASE' as propertyType (which causes "Please select a valid property type.").
 */
export function resolveValidPropertyType(propertyType?: string, textContext?: string): string {
  const norm = (propertyType || '').trim();
  const upper = norm.toUpperCase();
  if (upper === 'VILLA') return 'Villa';
  if (upper === 'INDEPENDENT HOUSE' || upper === 'HOUSE' || upper === 'INDIVIDUAL HOUSE') return 'Independent House';
  if (upper === 'APARTMENT' || upper === 'FLAT') return 'Apartment';
  if (upper === 'COMMERCIAL' || upper === 'OFFICE' || upper === 'SHOP') return 'Commercial';
  if (upper === 'PLOT' || upper === 'LAND') return 'Plot';

  const text = `${textContext || ''} ${norm}`.toLowerCase();
  if (text.includes('villa')) return 'Villa';
  if (text.includes('house') || text.includes('independent')) return 'Independent House';
  if (text.includes('commercial') || text.includes('office') || text.includes('shop')) return 'Commercial';
  if (text.includes('plot') || text.includes('land')) return 'Plot';
  if (text.includes('apartment') || text.includes('flat')) return 'Apartment';

  return 'Apartment';
}

/**
 * POST /api/user-enquiries (PMS API specification).
 * Automatically formats phone number and maps payload fields according to backend OpenAPI schema.
 */
export async function createEnquiry(
  payload: EnquiryPayload,
  options: { requireSuccessFlag?: boolean } = {},
): Promise<unknown> {
  if (!payload.name.trim() || !payload.phone.trim() || !payload.email.trim() || !payload.message.trim()) {
    throw new ApiError('client', 'Name, phone number, email, and message are required for an enquiry.');
  }

  let cleanMobile = payload.phone.trim().replace(/\s+/g, '');
  if (!cleanMobile.startsWith('+')) {
    if (cleanMobile.length === 10) cleanMobile = '+91' + cleanMobile;
    else if (cleanMobile.startsWith('91')) cleanMobile = '+' + cleanMobile;
  }

  const resolvedListingType: 'RENT' | 'LEASE' =
    String(payload.lookingFor || payload.enquiryType || '').toUpperCase().includes('LEASE') ||
    String(payload.propertyType || '').toUpperCase() === 'LEASE'
      ? 'LEASE'
      : 'RENT';

  const validPropType = resolveValidPropertyType(
    payload.propertyType && payload.propertyType !== 'RENT' && payload.propertyType !== 'LEASE'
      ? payload.propertyType
      : undefined,
    `${payload.message} ${payload.preferredCity || ''} ${payload.location || ''}`
  );

  // PMS schema strictly requires propertyType to be an architectural type ('Apartment', 'Villa', etc.),
  // while lookingFor/listingType/purpose holds 'RENT' | 'LEASE'.
  const pmsPayload = {
    customerName: payload.name.trim(),
    email: payload.email.trim(),
    mobileNumber: cleanMobile,
    lookingFor: resolvedListingType,
    preferredCity: payload.preferredCity || payload.location || 'Coimbatore',
    propertyType: validPropType,
    propertyCategory: validPropType,
    listingType: resolvedListingType,
    purpose: resolvedListingType,
    bedroomPreference: payload.bedroomPreference,
    monthlyBudget: payload.monthlyBudget,
    numberOfOccupants: payload.numberOfOccupants,
    preferredMoveInDate: payload.preferredMoveInDate,
    enquiryMessage: payload.message.trim(),
    ...(payload.propertyId != null ? { propertyId: Number(payload.propertyId) } : {}),
  };

  let data: any;
  try {
    data = await apiPost<unknown>('/user-enquiries', pmsPayload);
  } catch (error) {
    try {
      data = await apiPost<unknown>('/enquiries', {
        ...payload,
        propertyType: validPropType,
        propertyCategory: validPropType,
        listingType: resolvedListingType,
        purpose: resolvedListingType,
      });
    } catch {
      throw error;
    }
  }

  if (options.requireSuccessFlag) {
    const body = (data && typeof data === 'object' ? data : {}) as { success?: unknown; message?: unknown };
    if (!body.success) {
      throw new ApiError(
        'client',
        typeof body.message === 'string' && body.message ? body.message : 'Failed to submit enquiry.',
      );
    }
  }
  return data;
}

export interface ProjectEnquiryPayload {
  projectId: number | string;
  customerName: string;
  email: string;
  mobileNumber: string;
  message: string;
  location?: string;
}

export async function createProjectEnquiry(payload: ProjectEnquiryPayload): Promise<unknown> {
  if (!String(payload.projectId).trim()) throw new ApiError('client', 'A project ID is required.');
  if (!payload.customerName.trim() || !payload.email.trim() || !payload.mobileNumber.trim() || !payload.message.trim()) {
    throw new ApiError('client', 'Name, email, phone number, and message are required for a project enquiry.');
  }
  let mobileNumber = payload.mobileNumber.trim().replace(/\s+/g, '');
  if (!mobileNumber.startsWith('+')) {
    if (mobileNumber.length === 10) mobileNumber = `+91${mobileNumber}`;
    else if (mobileNumber.startsWith('91')) mobileNumber = `+${mobileNumber}`;
  }
  return apiPost<unknown>('/project-enquiries', {
    projectId: payload.projectId,
    customerName: payload.customerName.trim(),
    email: payload.email.trim(),
    mobileNumber,
    message: payload.message.trim(),
    location: payload.location?.trim() || undefined,
  });
}

/**
 * Site-visit requests reuse /api/enquiries exactly like Sitevisitform.jsx:
 * fixed placeholder email + details packed into the message.
 */
export function buildSiteVisitEnquiry(i: {
  name: string;
  phone: string;
  location: string;
  visitDate: string;
  propertyType?: string;
}): EnquiryPayload {
  const message = [
    'SITE VISIT REQUEST',
    '',
    `Project / Location: ${i.location.trim()}`,
    `Preferred Visit Date: ${i.visitDate}`,
  ].join('\n');
  return {
    name: i.name.trim(),
    phone: i.phone.trim(),
    email: 'sitevisit@santhoshinfinityinfra.com',
    message,
    propertyType: i.propertyType || 'Apartment',
  };
}

/** Home-page quick enquiry payload (Home.jsx): adds `location`, fixed message. */
export function buildHomeEnquiry(i: {
  name: string;
  phone: string;
  email: string;
  location: string;
}): EnquiryPayload {
  return {
    name: i.name.trim(),
    phone: i.phone.trim(),
    email: i.email.trim(),
    location: i.location.trim(),
    message: 'Home page enquiry',
  };
}

/**
 * Rent & Lease booking enquiry builder.
 * Packs booking details (property ID, move-in date, tenant count, notes)
 * into the standard verified EnquiryPayload fields:
 * - name, phone, email, message, propertyId, enquiryType, location
 * Strictly preserves backend schema compatibility without sending unsupported fields.
 */
export function buildBookingRequestEnquiry(i: {
  name: string;
  phone: string;
  email: string;
  propertyId: string | number;
  propertyTitle: string;
  propertyType?: string;
  listingType: 'RENT' | 'LEASE';
  location?: string;
  preferredCity?: string;
  monthlyBudget?: number;
  moveInDate?: string;
  tenantCount?: string;
  notes?: string;
}): EnquiryPayload {
  const lines = [
    `PROPERTY BOOKING REQUEST (${i.listingType})`,
    `Property: ${i.propertyTitle.trim()} (ID: ${i.propertyId})`,
  ];
  if (i.location) lines.push(`Location: ${i.location.trim()}`);
  if (i.moveInDate) lines.push(`Preferred Move-in Date: ${i.moveInDate.trim()}`);
  if (i.monthlyBudget) lines.push(`Budget: ₹${i.monthlyBudget.toLocaleString('en-IN')}`);
  if (i.tenantCount) lines.push(`Occupants / Tenants: ${i.tenantCount.trim()}`);
  if (i.notes && i.notes.trim()) lines.push(`Notes: ${i.notes.trim()}`);

  const resolvedPropertyType = resolveValidPropertyType(
    i.propertyType && i.propertyType !== 'RENT' && i.propertyType !== 'LEASE' ? i.propertyType : undefined,
    i.propertyTitle
  );

  return {
    name: i.name.trim(),
    phone: i.phone.trim(),
    email: i.email.trim(),
    propertyId: i.propertyId,
    enquiryType: i.listingType,
    propertyType: resolvedPropertyType,
    lookingFor: i.listingType,
    location: i.location ? i.location.trim() : undefined,
    preferredCity: i.preferredCity || i.location || undefined,
    monthlyBudget: i.monthlyBudget,
    preferredMoveInDate: i.moveInDate ? i.moveInDate.trim() : undefined,
    message: lines.join('\n'),
  };
}
