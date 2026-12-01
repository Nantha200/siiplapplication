import type { Id } from '../types/api';

type VisitRecord = Record<string, unknown>;

export interface VisitInvitationPrefill {
  recipientName?: string;
  recipientEmail?: string;
  recipientMobile?: string;
  propertyId?: Id;
  propertyType?: 'RENT' | 'LEASE';
  propertyVisitBookingId?: Id;
  tenantApplicationId?: Id;
}

function record(value: unknown): VisitRecord | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as VisitRecord
    : undefined;
}

function firstValue(source: VisitRecord | undefined, ...keys: string[]): unknown {
  for (const key of keys) {
    const value = source?.[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

function valueAsText(value: unknown): string | undefined {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value).trim() || undefined
    : undefined;
}

function valueAsId(value: unknown): Id | undefined {
  return typeof value === 'string' || typeof value === 'number' ? value : undefined;
}

export function getVisitInvitationPrefill(visit: VisitRecord): VisitInvitationPrefill {
  const customer = record(visit.customer);
  const property = record(visit.property);
  const application = record(visit.tenantApplication) ?? record(visit.application);
  const typeValue = valueAsText(firstValue(visit, 'propertyType', 'listingType', 'type', 'visitType') ??
    firstValue(property, 'propertyType', 'listingType', 'type'))?.toUpperCase();
  const propertyType = typeValue === 'RENT' || typeValue === 'RENTAL' || (typeValue !== undefined && typeValue.includes('RENT'))
    ? 'RENT'
    : typeValue === 'LEASE' || (typeValue !== undefined && typeValue.includes('LEASE')) ? 'LEASE' : undefined;

  return {
    recipientName: valueAsText(firstValue(visit, 'customerName', 'fullName', 'name') ??
      firstValue(customer, 'name', 'fullName')),
    recipientEmail: valueAsText(firstValue(visit, 'customerEmail', 'email') ??
      firstValue(customer, 'email')),
    recipientMobile: valueAsText(firstValue(visit, 'customerPhone', 'mobileNumber', 'phone') ??
      firstValue(customer, 'mobileNumber', 'phone', 'mobile')),
    propertyId: valueAsId(firstValue(visit, 'propertyId') ?? firstValue(property, 'id')),
    propertyType,
    propertyVisitBookingId: valueAsId(firstValue(visit, 'bookingId', 'visitBookingId', 'id')),
    tenantApplicationId: valueAsId(firstValue(visit, 'tenantApplicationId', 'applicationId') ??
      firstValue(application, 'applicationId', 'id')),
  };
}

function scalarValues(source: VisitRecord | undefined, keys: string[]): string[] {
  return keys.flatMap(key => {
    const value = source?.[key];
    return typeof value === 'string' || typeof value === 'number' ? [String(value)] : [];
  });
}

export function visitMatchesSearch(visit: VisitRecord, query: string): boolean {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return true;
  const customer = record(visit.customer);
  const property = record(visit.property);
  const values = [
    ...scalarValues(visit, [
      'id', 'bookingId', 'visitBookingId', 'bookingReference', 'referenceCode', 'referenceId',
      'customerName', 'fullName', 'name', 'customerPhone', 'customerMobile', 'mobileNumber',
      'contactNumber', 'phone', 'phoneNumber', 'mobile', 'customerEmail', 'email',
      'propertyId', 'propertyTitle', 'title', 'propertyLocation',
      'location', 'city', 'visitNotes', 'notes', 'assignedStaffName',
    ]),
    ...scalarValues(customer, ['name', 'fullName', 'mobileNumber', 'phone', 'mobile', 'email']),
    ...scalarValues(property, ['id', 'title', 'propertyTitle', 'name', 'location', 'city', 'address']),
  ];
  return values.some(value => value.toLowerCase().includes(normalizedQuery));
}

export function visitMatchesStatusFilter(status: string, filter: string): boolean {
  const normalizedStatus = status.toUpperCase().replace(/[\s-]+/g, '_');
  if (filter === 'ALL') return true;
  if (filter === 'REQUESTED') return ['REQUESTED', 'PENDING'].includes(normalizedStatus);
  return normalizedStatus === filter;
}

export function visitMatchesPropertyType(propertyType: string, filter: string): boolean {
  if (filter === 'ALL') return true;
  const normalizedType = propertyType.toUpperCase() === 'RENTAL' ? 'RENT' : propertyType.toUpperCase();
  return normalizedType === filter;
}
