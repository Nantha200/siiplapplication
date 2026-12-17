import { apiGet, http } from './client';
import { sessionStore } from './auth';
import { ApiError } from './errors';
import { ENV } from '../config/env';

export type MaintenanceCategory =
  | 'Plumbing'
  | 'Electrical'
  | 'Cleaning'
  | 'Structural issue'
  | 'Appliance'
  | 'Other';

export interface MaintenanceRequestPayload {
  tenancyId?: number | string;
  onboardingId?: number | string;
  category: MaintenanceCategory;
  description: string;
  preferredVisitDate?: string;
  photos?: Array<{ uri: string; name: string; type: string }>;
}

export interface MaintenanceRequestRecord {
  id: string | number;
  reference: string;
  category: MaintenanceCategory;
  description: string;
  status: 'SUBMITTED' | 'UNDER_REVIEW' | 'SCHEDULED' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED';
  preferredVisitDate?: string;
  dateSubmitted: string;
  photosCount?: number;
}

export interface RenewalRequestPayload {
  tenancyId?: number | string;
  onboardingId?: number | string;
  currentEndDate?: string;
  requestedExtensionDate: string;
  reason?: string;
}

export interface RenewalRequestRecord {
  id: string | number;
  reference: string;
  currentEndDate: string;
  requestedExtensionDate: string;
  reason?: string;
  status: 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';
  dateSubmitted: string;
}

export type VacateReason =
  | 'Tenancy ending'
  | 'Relocation'
  | 'Personal reasons'
  | 'Other';

export interface VacateNoticePayload {
  tenancyId?: number | string;
  onboardingId?: number | string;
  intendedVacatingDate: string;
  reason: VacateReason;
  comments?: string;
}

export interface VacateNoticeRecord {
  id: string | number;
  reference: string;
  intendedVacatingDate: string;
  reason: VacateReason;
  comments?: string;
  status: 'SUBMITTED' | 'UNDER_REVIEW' | 'ACCEPTED' | 'CHANGES_REQUESTED' | 'COMPLETED';
  dateSubmitted: string;
}

type OperationRecord = Record<string, unknown>;

function requireOnboardingId(id?: number | string): string {
  const value = id ?? sessionStore.getUser()?.onboardingId;
  const normalized = value == null ? '' : String(value).trim();
  if (!normalized) {
    throw new ApiError('client', 'An active tenant onboarding ID is required for this request.');
  }
  return encodeURIComponent(normalized);
}

function unwrapResponse(value: unknown): unknown {
  let result = value;
  for (let depth = 0; depth < 2; depth += 1) {
    if (!result || typeof result !== 'object' || Array.isArray(result) || !('data' in result)) break;
    result = (result as { data: unknown }).data;
  }
  return result;
}

function requireRecord(value: unknown, operation: string): OperationRecord {
  const result = unwrapResponse(value);
  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new ApiError('parse', `The server returned an invalid ${operation} response.`);
  }
  return result as OperationRecord;
}

function parseRecords<T>(value: unknown, operation: string): T[] {
  const result = unwrapResponse(value);
  if (Array.isArray(result)) return result as T[];
  if (result && typeof result === 'object') {
    const record = result as Record<string, unknown>;
    for (const key of ['items', 'content', 'requests', 'maintenanceRequests', 'renewalRequests', 'vacateNotices']) {
      if (Array.isArray(record[key])) return record[key] as T[];
    }
  }
  throw new ApiError('parse', `The server returned an invalid ${operation} list.`);
}

function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

async function postOperation<T extends object>(
  path: string,
  fallbackPath: string,
  payload: unknown,
  operation: string,
  config?: { headers?: Record<string, string>; transformRequest?: (data: unknown) => unknown; timeout?: number },
): Promise<T> {
  let response;
  try {
    response = await http.post<unknown>(path, payload, config);
  } catch (error) {
    if (!isNotFound(error)) throw error;
    response = await http.post<unknown>(fallbackPath, payload, config);
  }
  return requireRecord(response.data, operation) as T;
}

async function getOperationList<T>(
  path: string,
  operation: string,
): Promise<T[]> {
  return parseRecords<T>(await apiGet<unknown>(path), operation);
}

export async function submitMaintenanceRequest(
  payload: MaintenanceRequestPayload,
): Promise<MaintenanceRequestRecord> {
  const id = requireOnboardingId(payload.tenancyId || payload.onboardingId);
  if (payload.photos && payload.photos.length > 0) {
    const form = new FormData();
    form.append('category', payload.category);
    form.append('description', payload.description);
    if (payload.preferredVisitDate) {
      form.append('preferredVisitDate', payload.preferredVisitDate);
    }
    payload.photos.forEach((photo, idx) => {
      if (photo.uri) {
        form.append('photos', {
          uri: photo.uri,
          name: photo.name || `maintenance-photo-${idx + 1}.jpg`,
          type: photo.type || 'image/jpeg',
        } as any);
      }
    });
    return postOperation<MaintenanceRequestRecord>(
      `/tenant/onboarding/${id}/maintenance`,
      '/tenant-maintenance',
      form,
      'maintenance request',
      {
        headers: { 'Content-Type': 'multipart/form-data' },
        transformRequest: (data: unknown) => data,
        timeout: ENV.UPLOAD_TIMEOUT_MS,
      },
    );
  }
  return postOperation<MaintenanceRequestRecord>(
    `/tenant/onboarding/${id}/maintenance`,
    '/tenant-maintenance',
    payload,
    'maintenance request',
  );
}

export async function getMaintenanceRequests(
  tenancyId?: number | string,
): Promise<MaintenanceRequestRecord[]> {
  const id = requireOnboardingId(tenancyId);
  return getOperationList<MaintenanceRequestRecord>(
    `/tenant/onboarding/${id}/maintenance`,
    'maintenance request',
  );
}

export async function submitRenewalRequest(
  payload: RenewalRequestPayload,
): Promise<RenewalRequestRecord> {
  const id = requireOnboardingId(payload.tenancyId || payload.onboardingId);
  return postOperation<RenewalRequestRecord>(
    `/tenant/onboarding/${id}/renewal`,
    '/tenant-renewals',
    payload,
    'renewal request',
  );
}

export async function getRenewalRequests(
  tenancyId?: number | string,
): Promise<RenewalRequestRecord[]> {
  const id = requireOnboardingId(tenancyId);
  return getOperationList<RenewalRequestRecord>(
    `/tenant/onboarding/${id}/renewal`,
    'renewal request',
  );
}

export async function submitVacateNotice(
  payload: VacateNoticePayload,
): Promise<VacateNoticeRecord> {
  const id = requireOnboardingId(payload.tenancyId || payload.onboardingId);
  return postOperation<VacateNoticeRecord>(
    `/tenant/onboarding/${id}/vacate`,
    '/tenant-vacate-notices',
    payload,
    'vacate notice',
  );
}

export async function getVacateNotices(
  tenancyId?: number | string,
): Promise<VacateNoticeRecord[]> {
  const id = requireOnboardingId(tenancyId);
  return getOperationList<VacateNoticeRecord>(
    `/tenant/onboarding/${id}/vacate`,
    'vacate notice',
  );
}
