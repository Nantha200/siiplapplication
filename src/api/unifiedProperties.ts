import { apiGet, extractList, http } from './client';
import { ApiError } from './errors';
import { ENV } from '../config/env';
import type { Id } from '../types/api';
import type { UserRole } from '../types/auth';
import {
  submitPropertyReview,
  reviewPropertyMedia,
  getPropertyReviewHistory,
  type MediaReviewAction,
  type PropertyMediaReviewInput,
  type PropertyReviewAction,
  type PropertyReviewHistoryEntry,
  type ReviewPropertyType,
} from './propertyReview';

export type UnifiedPropertyRecord = Record<string, unknown>;

export interface UnifiedMediaItem extends Record<string, unknown> {
  id?: Id;
  mediaId?: Id;
  mediaType?: 'IMAGE' | 'VIDEO' | string;
  fileUrl?: string;
  mediaUrl?: string;
  url?: string;
  path?: string;
  fileName?: string;
  displayOrder?: number;
  isPrimary?: boolean;
  reviewStatus?: string;
  reviewNote?: string;
}

export interface UnifiedAgreementItem extends Record<string, unknown> {
  id?: Id;
  agreementId?: Id;
  title?: string;
  fileName?: string;
  fileUrl?: string;
  url?: string;
  createdAt?: string;
  uploadedAt?: string;
}

export interface LegalVerificationRecord extends Record<string, unknown> {
  id?: Id;
  propertyId?: Id;
  status?: string;
  overallStatus?: string;
  checklist?: Record<string, unknown>;
  notes?: string;
  remarks?: string;
  foDecision?: string;
  foNotes?: string;
  submittedAt?: string;
  decidedAt?: string;
}

function requireId(id: Id, label = 'property'): string {
  const str = String(id ?? '').trim();
  if (!str || str === '0' || str === 'null' || str === 'undefined') {
    throw new ApiError('client', `A valid ${label} ID is required.`);
  }
  return encodeURIComponent(str);
}

function isAgentRole(role?: UserRole | string | null): boolean {
  return role === 'COMPANY_REAL_ESTATE_AGENT';
}

function prefixForRole(role?: UserRole | string | null): '/agent/properties' | '/admin/properties' {
  return isAgentRole(role) ? '/agent/properties' : '/admin/properties';
}

function unwrapPayload<T = unknown>(data: unknown): T {
  let curr = data;
  for (let i = 0; i < 4; i += 1) {
    if (!curr || typeof curr !== 'object' || Array.isArray(curr)) return curr as T;
    const rec = curr as Record<string, unknown>;
    if (!('data' in rec) || rec.data === undefined) return curr as T;
    curr = rec.data;
  }
  return curr as T;
}

function assertOk(data: unknown, fallback: string): void {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return;
  const rec = data as Record<string, unknown>;
  if (rec.success === false) {
    throw new ApiError('client', String(rec.message ?? rec.error ?? fallback));
  }
}

export function resolveUnifiedListingType(record: UnifiedPropertyRecord): ReviewPropertyType {
  const provider =
    record.provider && typeof record.provider === 'object'
      ? (record.provider as Record<string, unknown>)
      : undefined;
  const candidates = [
    record.listingType,
    provider?.lookingFor,
    record.lookingFor,
    record.propertyCategory,
  ];
  for (const c of candidates) {
    const up = String(c ?? '').trim().toUpperCase();
    if (up === 'LEASE') return 'LEASE';
    if (up === 'RENT') return 'RENT';
  }
  return 'RENT';
}

export function extractCreatedPropertyId(response: unknown): Id | undefined {
  const candidates: unknown[] = [response, unwrapPayload(response)];
  for (const c of candidates) {
    if (!c || typeof c !== 'object') continue;
    const rec = c as Record<string, unknown>;
    const prop =
      rec.property && typeof rec.property === 'object'
        ? (rec.property as Record<string, unknown>)
        : undefined;
    const id = rec.propertyId ?? rec.id ?? prop?.id ?? prop?.propertyId;
    if (typeof id === 'number' || (typeof id === 'string' && id.trim())) {
      return id;
    }
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// A. CRUD & Listing APIs
// ---------------------------------------------------------------------------

export async function listUnifiedProperties(
  role?: UserRole | null,
): Promise<UnifiedPropertyRecord[]> {
  const url = prefixForRole(role);
  const data = await apiGet<unknown>(url);
  return extractList<UnifiedPropertyRecord>(data);
}

export async function listAwaitingVerificationProperties(): Promise<UnifiedPropertyRecord[]> {
  const data = await apiGet<unknown>('/admin/properties/awaiting-verification');
  return extractList<UnifiedPropertyRecord>(data);
}

export async function listPendingUnifiedProperties(): Promise<UnifiedPropertyRecord[]> {
  const data = await apiGet<unknown>('/admin/properties/pending');
  return extractList<UnifiedPropertyRecord>(data);
}

export async function getUnifiedPropertyDetail(
  propertyId: Id,
  role?: UserRole | null,
): Promise<UnifiedPropertyRecord> {
  const id = requireId(propertyId);
  const url = `${prefixForRole(role)}/${id}`;
  const data = await apiGet<unknown>(url);
  const unwrapped = unwrapPayload<UnifiedPropertyRecord>(data);
  if (unwrapped && typeof unwrapped === 'object' && !Array.isArray(unwrapped)) {
    return unwrapped;
  }
  return {};
}

export async function createUnifiedProperty(
  payload: { provider: Record<string, unknown>; property: Record<string, unknown> },
  role?: UserRole | null,
): Promise<{ raw: unknown; propertyId?: Id }> {
  const url = prefixForRole(role);
  const res = await http.post<unknown>(url, payload);
  assertOk(res.data, 'Unable to create property.');
  return {
    raw: res.data,
    propertyId: extractCreatedPropertyId(res.data),
  };
}

export async function updateUnifiedProperty(
  propertyId: Id,
  payload: Record<string, unknown>,
  role?: UserRole | null,
): Promise<unknown> {
  const id = requireId(propertyId);
  const url = `${prefixForRole(role)}/${id}`;
  const res = await http.put<unknown>(url, payload);
  assertOk(res.data, 'Unable to update property.');
  return res.data;
}

export async function deleteUnifiedProperty(
  propertyId: Id,
  role?: UserRole | null,
): Promise<void> {
  const id = requireId(propertyId);
  const url = `${prefixForRole(role)}/${id}`;
  const res = await http.delete<unknown>(url);
  assertOk(res.data, 'Unable to delete property.');
}

// ---------------------------------------------------------------------------
// B. Media & Agreements APIs
// ---------------------------------------------------------------------------

export async function listUnifiedPropertyMedia(
  propertyId: Id,
  role?: UserRole | null,
): Promise<UnifiedMediaItem[]> {
  const id = requireId(propertyId);
  const url = `${prefixForRole(role)}/${id}/media`;
  const data = await apiGet<unknown>(url);
  return extractList<UnifiedMediaItem>(data);
}

export async function uploadUnifiedPropertyMedia(
  propertyId: Id,
  input: {
    file: { uri: string; name: string; type: string };
    mediaType: 'IMAGE' | 'VIDEO';
    displayOrder?: number;
    isPrimary?: boolean;
  },
  role?: UserRole | null,
): Promise<unknown> {
  const id = requireId(propertyId);
  const url = `${prefixForRole(role)}/${id}/upload-media`;
  const formData = new FormData();
  formData.append('file', {
    uri: input.file.uri.trim(),
    name: input.file.name,
    type: input.file.type || (input.mediaType === 'VIDEO' ? 'video/mp4' : 'image/jpeg'),
  } as unknown as Blob);
  formData.append('mediaType', input.mediaType);
  if (typeof input.displayOrder === 'number') {
    formData.append('displayOrder', String(input.displayOrder));
  }
  if (typeof input.isPrimary === 'boolean') {
    formData.append('isPrimary', String(input.isPrimary));
  }
  const res = await http.post<unknown>(url, formData, {
    timeout: ENV.UPLOAD_TIMEOUT_MS,
    headers: { 'Content-Type': 'multipart/form-data' },
    transformRequest: (data: unknown) => data,
  });
  assertOk(res.data, 'Unable to upload media.');
  return res.data;
}

export async function updateUnifiedPropertyMedia(
  propertyId: Id,
  mediaId: Id,
  params: {
    mediaType?: 'IMAGE' | 'VIDEO' | string;
    displayOrder?: number;
    isPrimary?: boolean;
  },
  role?: UserRole | null,
): Promise<unknown> {
  const pid = requireId(propertyId);
  const mid = requireId(mediaId, 'media');
  const url = `${prefixForRole(role)}/${pid}/media/${mid}`;
  const res = await http.put<unknown>(url, undefined, { params });
  assertOk(res.data, 'Unable to update media metadata.');
  return res.data;
}

export async function deleteUnifiedPropertyMedia(
  propertyId: Id,
  mediaId: Id,
  role?: UserRole | null,
): Promise<void> {
  const pid = requireId(propertyId);
  const mid = requireId(mediaId, 'media');
  const url = `${prefixForRole(role)}/${pid}/media/${mid}`;
  const res = await http.delete<unknown>(url);
  assertOk(res.data, 'Unable to delete media.');
}

export async function listUnifiedPropertyAgreements(
  propertyId: Id,
): Promise<UnifiedAgreementItem[]> {
  const id = requireId(propertyId);
  const data = await apiGet<unknown>(`/admin/properties/${id}/agreements`);
  return extractList<UnifiedAgreementItem>(data);
}

export async function uploadUnifiedPropertyAgreement(
  propertyId: Id,
  input: {
    title: string;
    file: { uri: string; name: string; type: string };
  },
  role?: UserRole | null,
): Promise<unknown> {
  const id = requireId(propertyId);
  const url = `${prefixForRole(role)}/${id}/agreements`;
  const formData = new FormData();
  formData.append('title', input.title.trim());
  formData.append('file', {
    uri: input.file.uri.trim(),
    name: input.file.name,
    type: input.file.type || 'application/pdf',
  } as unknown as Blob);
  const res = await http.post<unknown>(url, formData, {
    timeout: ENV.UPLOAD_TIMEOUT_MS,
    headers: { 'Content-Type': 'multipart/form-data' },
    transformRequest: (data: unknown) => data,
  });
  assertOk(res.data, 'Unable to upload agreement.');
  return res.data;
}

export async function deleteUnifiedPropertyAgreement(
  propertyId: Id,
  agreementId: Id,
): Promise<void> {
  const pid = requireId(propertyId);
  const aid = requireId(agreementId, 'agreement');
  const res = await http.delete<unknown>(
    `/admin/properties/${pid}/agreements/${aid}`,
  );
  assertOk(res.data, 'Unable to delete agreement.');
}

// ---------------------------------------------------------------------------
// C. Verification, Review, Publish & Customer History APIs
// ---------------------------------------------------------------------------

async function putWithPostFallback(
  url: string,
  body?: Record<string, unknown>,
  fallbackMessage = 'Request failed.',
): Promise<unknown> {
  try {
    const res = await http.put<unknown>(url, body);
    assertOk(res.data, fallbackMessage);
    return res.data;
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
      const res = await http.post<unknown>(url, body);
      assertOk(res.data, fallbackMessage);
      return res.data;
    }
    throw err;
  }
}

export async function submitPropertyForVerification(
  propertyId: Id,
  listingType: ReviewPropertyType,
  note?: string,
  role?: UserRole | null,
): Promise<unknown> {
  const id = requireId(propertyId);
  const scope = listingType === 'LEASE' ? 'lease' : 'rent';
  const base = isAgentRole(role) ? `/agent/${scope}` : `/admin/${scope}`;
  return putWithPostFallback(
    `${base}/${id}/submit-for-verification`,
    note?.trim() ? { note: note.trim() } : undefined,
    'Unable to submit property for verification.',
  );
}

export async function resubmitPropertyAfterChanges(
  propertyId: Id,
  listingType: ReviewPropertyType,
  note?: string,
): Promise<unknown> {
  const id = requireId(propertyId);
  const scope = listingType === 'LEASE' ? 'lease' : 'rent';
  return putWithPostFallback(
    `/agent/${scope}/${id}/resubmit`,
    note?.trim() ? { note: note.trim() } : undefined,
    'Unable to resubmit property.',
  );
}

export async function verifyUnifiedProperty(
  propertyId: Id,
  listingType: ReviewPropertyType,
  verified = true,
): Promise<unknown> {
  const id = requireId(propertyId);
  const scope = listingType === 'LEASE' ? 'lease' : 'rent';
  const res = await http.put<unknown>(`/admin/${scope}/${id}/verify`, {
    verified,
  });
  assertOk(res.data, 'Unable to update verification status.');
  return res.data;
}

export async function approveUnifiedProperty(
  propertyId: Id,
  listingType: ReviewPropertyType,
): Promise<unknown> {
  const id = requireId(propertyId);
  const scope = listingType === 'LEASE' ? 'lease' : 'rent';
  return putWithPostFallback(
    `/admin/${scope}/${id}/approve`,
    undefined,
    'Unable to approve property.',
  );
}

export async function approveAndPublishUnifiedProperty(
  propertyId: Id,
): Promise<unknown> {
  const id = requireId(propertyId);
  return putWithPostFallback(
    `/admin/properties/${id}/approve-and-publish`,
    undefined,
    'Unable to approve and publish property.',
  );
}

export async function publishUnifiedProperty(
  propertyId: Id,
  listingType: ReviewPropertyType,
): Promise<unknown> {
  const id = requireId(propertyId);
  const scope = listingType === 'LEASE' ? 'lease' : 'rent';
  return putWithPostFallback(
    `/admin/${scope}/${id}/publish`,
    undefined,
    'Unable to publish property.',
  );
}

export async function unpublishUnifiedProperty(
  propertyId: Id,
  listingType: ReviewPropertyType,
): Promise<unknown> {
  const id = requireId(propertyId);
  const scope = listingType === 'LEASE' ? 'lease' : 'rent';
  return putWithPostFallback(
    `/admin/${scope}/${id}/unpublish`,
    { publish: false },
    'Unable to unpublish property.',
  );
}

export async function togglePublishUnifiedProperty(
  propertyId: Id,
  listingType: ReviewPropertyType,
): Promise<unknown> {
  const id = requireId(propertyId);
  const scope = listingType === 'LEASE' ? 'lease' : 'rent';
  return putWithPostFallback(
    `/admin/${scope}/${id}/toggle-publish`,
    undefined,
    'Unable to toggle property publication.',
  );
}

export async function rejectUnifiedProperty(
  propertyId: Id,
  listingType: ReviewPropertyType,
  reason?: string,
): Promise<unknown> {
  const id = requireId(propertyId);
  const scope = listingType === 'LEASE' ? 'lease' : 'rent';
  return putWithPostFallback(
    `/admin/${scope}/${id}/reject`,
    reason?.trim() ? { reason: reason.trim(), note: reason.trim() } : undefined,
    'Unable to reject property.',
  );
}

export async function moveUnifiedPropertyToPending(
  propertyId: Id,
  listingType: ReviewPropertyType,
): Promise<unknown> {
  const id = requireId(propertyId);
  const scope = listingType === 'LEASE' ? 'lease' : 'rent';
  return putWithPostFallback(
    `/admin/${scope}/${id}/pending`,
    undefined,
    'Unable to move property to pending.',
  );
}

export async function submitUnifiedBatchReview(
  listingType: ReviewPropertyType,
  propertyId: Id,
  input: {
    action: PropertyReviewAction;
    note?: string;
    mediaReviews?: PropertyMediaReviewInput[];
  },
): Promise<Record<string, unknown>> {
  return submitPropertyReview(listingType, propertyId, input);
}

export async function reviewUnifiedSingleMedia(
  listingType: ReviewPropertyType,
  propertyId: Id,
  mediaId: Id,
  input: { action: MediaReviewAction; note?: string },
): Promise<void> {
  return reviewPropertyMedia(listingType, propertyId, mediaId, input);
}

export async function getUnifiedPropertyReviewHistory(
  listingType: ReviewPropertyType,
  propertyId: Id,
  role?: UserRole | null,
  mediaId?: Id,
): Promise<PropertyReviewHistoryEntry[]> {
  if (isAgentRole(role)) {
    const id = requireId(propertyId);
    const scope = listingType === 'LEASE' ? 'lease' : 'rent';
    const mediaPath = mediaId === undefined ? '' : `/media/${requireId(mediaId, 'media')}`;
    const data = await apiGet<unknown>(
      `/agent/${scope}/${id}${mediaPath}/review-history`,
    );
    return extractList<PropertyReviewHistoryEntry>(data);
  }
  return getPropertyReviewHistory(listingType, propertyId, mediaId);
}

export async function getGlobalComplianceReviewHistory(
  propertyType: ReviewPropertyType,
): Promise<PropertyReviewHistoryEntry[]> {
  const data = await apiGet<unknown>('/admin/property-review-history', {
    params: { propertyType },
  });
  return extractList<PropertyReviewHistoryEntry>(data);
}

export interface CustomerHistoryFilters {
  activityType?: string;
  customerId?: string;
  fromDate?: string;
  toDate?: string;
}

export async function getUnifiedPropertyCustomerHistory(
  propertyId: Id,
  filters?: CustomerHistoryFilters,
): Promise<Record<string, unknown>[]> {
  const id = requireId(propertyId);
  const params: Record<string, string> = {};
  if (filters?.activityType && filters.activityType !== 'ALL') {
    params.activityType = filters.activityType;
  }
  if (filters?.customerId?.trim()) {
    params.customerId = filters.customerId.trim();
  }
  if (filters?.fromDate?.trim()) {
    params.from = filters.fromDate.trim();
    params.fromDate = filters.fromDate.trim();
  }
  if (filters?.toDate?.trim()) {
    params.to = filters.toDate.trim();
    params.toDate = filters.toDate.trim();
  }
  try {
    const data = await apiGet<unknown>(
      `/property/properties/${id}/customer-history`,
      Object.keys(params).length ? { params } : undefined,
    );
    return extractList<Record<string, unknown>>(data);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      const fallback = await apiGet<unknown>(
        `/property/properties/${id}/interested-customers`,
      );
      return extractList<Record<string, unknown>>(fallback);
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// D. Legal Verification Part II APIs
// ---------------------------------------------------------------------------

export async function getPropertyLegalVerification(
  propertyId: Id,
): Promise<LegalVerificationRecord | null> {
  const id = requireId(propertyId);
  try {
    const data = await apiGet<unknown>(`/admin/legal-verifications/${id}`);
    const unwrapped = unwrapPayload<LegalVerificationRecord>(data);
    return unwrapped && typeof unwrapped === 'object' ? unwrapped : null;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function initializePropertyLegalVerification(
  propertyId: Id,
): Promise<LegalVerificationRecord> {
  const id = requireId(propertyId);
  const res = await http.post<unknown>(
    `/admin/legal-verifications/${id}/initialize`,
  );
  assertOk(res.data, 'Unable to initialize legal verification.');
  return unwrapPayload<LegalVerificationRecord>(res.data) ?? {};
}

export async function updatePropertyLegalChecklist(
  propertyId: Id,
  payload: Record<string, unknown>,
): Promise<LegalVerificationRecord> {
  const id = requireId(propertyId);
  const data = await putWithPostFallback(
    `/admin/legal-verifications/${id}/checklist`,
    payload,
    'Unable to update legal checklist.',
  );
  return unwrapPayload<LegalVerificationRecord>(data) ?? {};
}

export async function submitPropertyLegalVerification(
  propertyId: Id,
  payload?: Record<string, unknown>,
): Promise<LegalVerificationRecord> {
  const id = requireId(propertyId);
  const res = await http.post<unknown>(
    `/admin/legal-verifications/${id}/submit`,
    payload,
  );
  assertOk(res.data, 'Unable to submit legal verification.');
  return unwrapPayload<LegalVerificationRecord>(res.data) ?? {};
}

export async function submitPropertyLegalFoDecision(
  propertyId: Id,
  payload: {
    decision: 'APPROVED' | 'REJECTED' | 'CHANGES_REQUESTED' | string;
    note?: string;
    remarks?: string;
  },
): Promise<LegalVerificationRecord> {
  const id = requireId(propertyId);
  const res = await http.post<unknown>(
    `/admin/legal-verifications/${id}/fo-decision`,
    payload,
  );
  assertOk(res.data, 'Unable to record Field Officer legal decision.');
  return unwrapPayload<LegalVerificationRecord>(res.data) ?? {};
}
