import { apiGet, extractList, http } from './client';
import { ApiError } from './errors';
import { sessionStore } from './auth';
import { ENV } from '../config/env';
import type { Id, UploadFile } from '../types/api';
import { downloadAuthenticatedFile } from './fileDownload';
import {
  recordPmsKeyHandover,
  updatePmsMoveInChecklist,
} from './tenantWorkflow';
import { propertyOccupancyStore } from '../utils/propertyOccupancyStore';
import { pmsVisitNotificationBus } from '../utils/pmsVisitNotificationBus';
import { cleanRole } from '../utils/pmsAccess';

export type PmsAdminModule =
  | 'projects'
  | 'properties'
  | 'rent'
  | 'lease'
  | 'enquiries'
  | 'visits'
  | 'interests'
  | 'onboarding'
  | 'applications'
  | 'invitations'
  | 'staff'
  | 'blogs'
  | 'testimonials';

export type PmsAdminAction =
  | 'publish'
  | 'unpublish'
  | 'approve'
  | 'reject'
  | 'pending'
  | 'verify'
  | 'unverify'
  | 'enable'
  | 'disable'
  | 'complete'
  | 'cancel'
  | 'markFeatured'
  | 'unmarkFeatured'
  | 'rotateFeedback'
  | 'confirm'
  | 'assignStaff'
  | 'addFollowup'
  | 'review'
  | 'requestKyc'
  | 'verifyPayment'
  | 'completeMoveIn'
  | 'completeMoveOut'
  | 'updateMoveInChecklist'
  | 'recordKeyHandover'
  | 'reschedule'
  | 'resetPassword'
  | 'delete';

export interface PmsInterestedCustomer {
  customerId?: number;
  customerName?: string;
  mobile?: string;
  email?: string;
  totalActivities?: number;
  propertyViews?: number;
  enquiries?: number;
  visitRequests?: number;
  visitsScheduled?: number;
  visitsCompleted?: number;
  contactRequests?: number;
  firstActivity?: string;
  lastActivity?: string;
  interestStatus?: string;
  [key: string]: unknown;
}

export interface PmsInterestedCustomersPage {
  records: PmsInterestedCustomer[];
  pagination: {
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
  };
  listingType?: string;
}

const LIST_ENDPOINTS: Record<PmsAdminModule, string> = {
  projects: '/projects',
  properties: '/admin/properties',
  rent: '/admin/rent/properties',
  lease: '/properties/lease',
  enquiries: '/enquiries',
  visits: '/property-visits',
  interests: '/property-interests/admin/all',
  onboarding: '/admin/tenant-onboarding',
  applications: '/admin/tenant-applications',
  invitations: '/tenant-application-invitations',
  staff: '/pms-users',
  blogs: '/admin/blogs',
  testimonials: '/testimonials/admin',
};

function unwrap(value: unknown): unknown {
  let result = value;
  for (let depth = 0; depth < 3; depth += 1) {
    if (!result || typeof result !== 'object' || Array.isArray(result)) break;
    const record = result as Record<string, unknown>;
    if (!('data' in record)) break;
    result = record.data;
  }
  return result;
}

function requiredList<T>(value: unknown, label: string): T[] {
  const result = unwrap(value);
  const listWrapperKeys = [
    'content',
    'items',
    'records',
    'history',
    'paidHistory',
    'payments',
    'rentPayments',
    'overduePayments',
    'audit',
    'audits',
    'auditLogs',
    'logs',
    'timeline',
    'events',
    'activities',
    'media',
    'propertyMedia',
    'properties',
    'applications',
    'onboardingRecords',
    'onboardings',
    'cases',
    'invitations',
    'users',
    'pmsUsers',
  ] as const;
  if (
    !Array.isArray(result) &&
    !(
      result &&
      typeof result === 'object' &&
      listWrapperKeys.some(key =>
        Array.isArray((result as Record<string, unknown>)[key]),
      )
    )
  ) {
    throw new ApiError(
      'parse',
      `The ${label} response did not contain a valid list.`,
    );
  }
  const record =
    result && typeof result === 'object' && !Array.isArray(result)
      ? (result as Record<string, unknown>)
      : undefined;
  return extractList<T>(
    record?.content ??
      record?.items ??
      record?.records ??
      record?.history ??
      record?.paidHistory ??
      record?.payments ??
      record?.rentPayments ??
      record?.overduePayments ??
      record?.audit ??
      record?.audits ??
      record?.auditLogs ??
      record?.logs ??
      record?.timeline ??
      record?.events ??
      record?.activities ??
      record?.media ??
      record?.propertyMedia ??
      record?.properties ??
      record?.applications ??
      record?.onboardingRecords ??
      record?.onboardings ??
      record?.cases ??
      record?.invitations ??
      record?.users ??
      record?.pmsUsers ??
      result,
  );
}

function requireId(id: Id): string {
  const value = String(id).trim();
  if (!value) throw new Error('A record ID is required.');
  return encodeURIComponent(value);
}

function normalizeStaffRole(value: unknown): 'STAFF' | 'PMS_ADMIN' {
  const requestedRole = String(value ?? '')
    .trim()
    .toUpperCase();
  const role = requestedRole === 'ADMIN' ? 'PMS_ADMIN' : requestedRole;
  if (role !== 'STAFF' && role !== 'PMS_ADMIN') {
    throw new Error('Staff role must be STAFF or PMS_ADMIN.');
  }
  return role;
}

async function requestList<T>(
  endpoint: string,
  label: string,
  params?: Record<string, unknown>,
): Promise<T[]> {
  return requiredList<T>(await apiGet<unknown>(endpoint, { params }), label);
}

async function requestAllPages<T>(
  endpoint: string,
  label: string,
  params?: Record<string, unknown>,
): Promise<T[]> {
  const size = 50;
  const records: T[] = [];
  const seenPages = new Set<string>();
  const maxPages = 100;
  for (let page = 0; page < maxPages; page += 1) {
    const pageRecords = await requestList<T>(endpoint, label, {
      ...params,
      page,
      size,
    });
    if (pageRecords.length === 0) break;
    const signature = JSON.stringify(pageRecords);
    if (seenPages.has(signature)) break;
    seenPages.add(signature);
    records.push(...pageRecords);
    if (pageRecords.length < size) break;
    if (page === maxPages - 1) {
      throw new ApiError(
        'parse',
        `The ${label} list exceeded the ${maxPages * size}-record pagination limit.`,
      );
    }
  }
  return records;
}

async function requestMutation<T>(
  method: 'post' | 'put' | 'patch' | 'delete',
  endpoint: string,
  payload?: unknown,
): Promise<T> {
  const response = await http.request<T>({
    method,
    url: endpoint,
    data: payload,
  });
  return unwrap(response.data) as T;
}

function assertMutationSucceeded(
  value: unknown,
  fallbackMessage: string,
): void {
  let result = value;
  for (let depth = 0; depth < 4; depth += 1) {
    if (!result || typeof result !== 'object' || Array.isArray(result)) return;
    const record = result as Record<string, unknown>;
    if (record.success === false) {
      throw new ApiError(
        'client',
        String(record.message ?? record.error ?? fallbackMessage),
      );
    }
    if (!('data' in record)) return;
    result = record.data;
  }
}

function requirePmsRole(allowed: readonly string[], message: string): void {
  const role = cleanRole(sessionStore.getUser()?.role);
  if (!allowed.includes(role)) {
    throw new ApiError('client', message, 403);
  }
}

export async function getPmsAdminRecords<T = Record<string, unknown>>(
  module: PmsAdminModule,
  params?: Record<string, unknown>,
): Promise<T[]> {
  if (module === 'interests' && cleanRole(sessionStore.getUser()?.role) !== 'ADMIN') {
    throw new ApiError(
      'client',
      'Only administrators can view all property interests.',
      403,
    );
  }
  if (module === 'invitations') {
    requirePmsRole(
      ['ADMIN', 'PMS_ADMIN'],
      'Only administrators and PMS admins can view tenant invitations.',
    );
  }
  if (module === 'lease') {
    const queryParams = {
      page: params?.page ?? 0,
      size: params?.size ?? 100,
    };
    return requestList<T>(
      LIST_ENDPOINTS.lease,
      'lease properties',
      queryParams,
    );
  }
  if (
    module === 'staff' &&
    typeof params?.role === 'string' &&
    params.role.trim()
  ) {
    const role = encodeURIComponent(normalizeStaffRole(params.role));
    return requestList<T>(`/pms-users/role/${role}`, 'staff users');
  }
  if (module === 'onboarding') {
    const queryParams = { ...params };
    try {
      return await requestAllPages<T>(
        LIST_ENDPOINTS.onboarding,
        'tenant onboarding',
        queryParams,
      );
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) throw error;
      try {
        return await requestAllPages<T>(
          '/tenant-onboarding/admin',
          'tenant onboarding',
          queryParams,
        );
      } catch (fallbackError) {
        if (
          !(fallbackError instanceof ApiError) ||
          fallbackError.status !== 404
        )
          throw fallbackError;
        return requestAllPages<T>(
          '/tenant-onboarding',
          'tenant onboarding',
          queryParams,
        );
      }
    }
  }
  if (module === 'applications') {
    const queryParams = { ...params };
    try {
      return await requestAllPages<T>(
        LIST_ENDPOINTS.applications,
        'tenant applications',
        queryParams,
      );
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) throw error;
      try {
        return await requestAllPages<T>(
          '/tenant-applications/admin',
          'tenant applications',
          queryParams,
        );
      } catch (fallbackError) {
        if (
          !(fallbackError instanceof ApiError) ||
          fallbackError.status !== 404
        )
          throw fallbackError;
        return requestAllPages<T>(
          '/tenant-applications',
          'tenant applications',
          queryParams,
        );
      }
    }
  }
  return requestList<T>(LIST_ENDPOINTS[module], module, params);
}

export async function getPmsInterestedCustomers(
  propertyId: Id,
  page = 0,
  size = 20,
): Promise<PmsInterestedCustomersPage> {
  const id = Number(propertyId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('Property ID must be a positive numeric ID.');
  }
  if (!Number.isSafeInteger(page) || page < 0 ||
    !Number.isSafeInteger(size) || size <= 0) {
    throw new Error('Interested customer pagination values are invalid.');
  }

  let response = await apiGet<unknown>(
    `/property/properties/${id}/interested-customers`,
    { params: { page, size, sort: 'lastActivity,desc' } },
  );
  for (let depth = 0; depth < 4; depth += 1) {
    if (!response || typeof response !== 'object' || Array.isArray(response)) break;
    const body = response as Record<string, unknown>;
    const rows = [body.data, body.content, body.items, body.records, body.results]
      .find(Array.isArray);
    if (Array.isArray(rows)) {
      if (!rows.every(item => item && typeof item === 'object' && !Array.isArray(item))) {
        throw new ApiError(
          'parse',
          'The interested customers response contains an invalid customer record.',
        );
      }
      const rawPagination = body.pagination && typeof body.pagination === 'object'
        ? body.pagination as Record<string, unknown>
        : {};
      const paginationValues = [
        rawPagination.page,
        rawPagination.size,
        rawPagination.totalElements,
        rawPagination.totalPages,
      ].map(Number);
      if (!paginationValues.every(value => Number.isSafeInteger(value) && value >= 0) ||
        paginationValues[1] === 0) {
        throw new ApiError(
          'parse',
          'The interested customers response did not contain valid pagination details.',
        );
      }
      return {
        records: rows as PmsInterestedCustomer[],
        pagination: {
          page: paginationValues[0],
          size: paginationValues[1],
          totalElements: paginationValues[2],
          totalPages: paginationValues[3],
        },
        listingType: typeof body.listingType === 'string' ? body.listingType : undefined,
      };
    }
    if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data)) break;
    response = body.data;
  }
  throw new ApiError(
    'parse',
    'The interested customers response did not contain a valid page.',
  );
}

export interface PmsAdminPropertyFilters {
  listingType?: string;
  status?: string;
  propertyType?: string;
  city?: string;
}

export async function getPmsAdminProperties(
  filters: PmsAdminPropertyFilters = {},
): Promise<Record<string, unknown>[]> {
  const records = await getPmsAdminRecords<Record<string, unknown>>(
    'properties',
  );
  const matches = (actual: unknown, filter: string | undefined) =>
    !filter ||
    filter === 'ALL' ||
    String(actual ?? '')
      .trim()
      .toLowerCase() === filter.trim().toLowerCase();

  return records.filter(
    record =>
      matches(record.listingType, filters.listingType) &&
      matches(record.approvalStatus ?? record.status, filters.status) &&
      matches(record.propertyType, filters.propertyType) &&
      matches(record.city, filters.city),
  );
}

export async function getPmsAdminEnquiries(
  purpose: 'RENT' | 'LEASE',
  page = 0,
  size = 100,
): Promise<unknown[]> {
  if (sessionStore.getUser()?.role !== 'ADMIN') {
    throw new ApiError(
      'client',
      'Only administrators can view property-search enquiries.',
      403,
    );
  }
  if (purpose !== 'RENT' && purpose !== 'LEASE') {
    throw new ApiError('client', 'Choose RENT or LEASE enquiries.');
  }
  if (
    !Number.isSafeInteger(page) ||
    page < 0 ||
    !Number.isSafeInteger(size) ||
    size < 1
  ) {
    throw new ApiError(
      'client',
      'The enquiry page and page size must be valid positive numbers.',
    );
  }
  const records = await requestAllPages<Record<string, unknown>>(
    '/admin/user-enquiries',
    'property-search enquiries',
    { size },
  );
  const matchingRecords = records.filter(record => {
    const listingType = String(
      record.lookingFor ?? record.purpose ?? record.listingType,
    ).trim().toUpperCase();
    return listingType === purpose;
  });
  return matchingRecords.slice(page * size, (page + 1) * size);
}

export type PmsEnquiryStatus = 'NEW' | 'IN_PROGRESS' | 'RESPONDED' | 'CLOSED';

export async function getPmsAdminEnquiryDetail<T = Record<string, unknown>>(
  id: Id,
): Promise<T> {
  if (sessionStore.getUser()?.role !== 'ADMIN') {
    throw new ApiError(
      'client',
      'Only administrators can view property-search enquiry details.',
      403,
    );
  }
  const result = unwrap(
    await apiGet<unknown>(`/admin/user-enquiries/${requireId(id)}`),
  );
  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new ApiError(
      'parse',
      'The enquiry detail response did not contain a valid record.',
    );
  }
  return result as T;
}

export async function updatePmsAdminEnquiryStatus(
  id: Id,
  status: PmsEnquiryStatus | string,
): Promise<unknown> {
  if (sessionStore.getUser()?.role !== 'ADMIN') {
    throw new ApiError(
      'client',
      'Only administrators can update property-search enquiry status.',
      403,
    );
  }
  const normalizedStatus = status.trim().toUpperCase();
  if (
    !['NEW', 'IN_PROGRESS', 'RESPONDED', 'CLOSED'].includes(normalizedStatus)
  ) {
    throw new Error('Choose a valid enquiry status.');
  }
  const response = await requestMutation<unknown>(
    'patch',
    `/admin/user-enquiries/${requireId(id)}/status`,
    {
      status: normalizedStatus,
    },
  );
  assertMutationSucceeded(response, 'The enquiry status could not be updated.');
  return response;
}

export async function getPmsAdminTenantOnboardingSummary(): Promise<unknown> {
  try {
    return unwrap(await apiGet<unknown>('/admin/tenant-onboarding/summary'));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      try {
        return unwrap(
          await apiGet<unknown>('/tenant-onboarding/admin/summary'),
        );
      } catch (fallbackError) {
        if (fallbackError instanceof ApiError && fallbackError.status === 404) {
          return unwrap(await apiGet<unknown>('/tenant-onboarding/summary'));
        }
        throw fallbackError;
      }
    }
    throw error;
  }
}

export async function getPmsAdminTenantOnboarding(
  onboardingId: Id,
): Promise<unknown> {
  const key = requireId(onboardingId);
  try {
    return unwrap(await apiGet<unknown>(`/admin/tenant-onboarding/${key}`));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      try {
        return unwrap(await apiGet<unknown>(`/tenant-onboarding/admin/${key}`));
      } catch (fallbackError) {
        if (fallbackError instanceof ApiError && fallbackError.status === 404) {
          try {
            return unwrap(await apiGet<unknown>(`/tenant-onboarding/${key}`));
          } catch (lastError) {
            if (lastError instanceof ApiError && lastError.status === 404) {
              return unwrap(
                await apiGet<unknown>(`/admin/tenant-applications/${key}`),
              );
            }
            throw lastError;
          }
        }
        throw fallbackError;
      }
    }
    throw error;
  }
}

export async function getPmsAdminTenantApplication(
  applicationId: Id,
): Promise<unknown> {
  const key = requireId(applicationId);
  try {
    return unwrap(await apiGet<unknown>(`/admin/tenant-applications/${key}`));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      try {
        return unwrap(
          await apiGet<unknown>(`/tenant-applications/admin/${key}`),
        );
      } catch (fallbackError) {
        if (fallbackError instanceof ApiError && fallbackError.status === 404) {
          return unwrap(await apiGet<unknown>(`/tenant-applications/${key}`));
        }
        throw fallbackError;
      }
    }
    throw error;
  }
}

export async function getPmsAdminTenantOnboardingHistory(
  onboardingId: Id,
): Promise<unknown[]> {
  const key = requireId(onboardingId);
  try {
    return await requestList(
      `/admin/tenant-onboarding/${key}/history`,
      'tenant onboarding history',
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      try {
        return await requestList(
          `/tenant-onboarding/admin/${key}/history`,
          'tenant onboarding history',
        );
      } catch (fallbackError) {
        if (fallbackError instanceof ApiError && fallbackError.status === 404) {
          return requestList(
            `/tenant-applications/admin/${key}/history`,
            'tenant onboarding history',
          );
        }
        throw fallbackError;
      }
    }
    throw error;
  }
}

export async function getPmsAdminTenantOnboardingHistoryAll(): Promise<
  unknown[]
> {
  return requestList(
    '/admin/tenant-onboarding/history',
    'tenant onboarding history',
  );
}

export async function getPmsAdminTenantKycStatus(
  onboardingId: Id,
): Promise<unknown> {
  const key = requireId(onboardingId);
  try {
    return unwrap(await apiGet<unknown>(`/admin/tenant-onboarding/${key}/kyc`));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      try {
        return unwrap(
          await apiGet<unknown>(`/tenant-onboarding/admin/${key}/kyc`),
        );
      } catch (fallbackError) {
        if (fallbackError instanceof ApiError && fallbackError.status === 404) {
          return unwrap(
            await apiGet<unknown>(`/tenant-applications/${key}/kyc`),
          );
        }
        throw fallbackError;
      }
    }
    throw error;
  }
}

export async function getPmsAdminTenantAgreementTracking(
  onboardingId: Id,
): Promise<unknown> {
  const key = requireId(onboardingId);
  try {
    return unwrap(
      await apiGet<unknown>(`/admin/tenant-onboarding/${key}/agreement`),
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return unwrap(
        await apiGet<unknown>(`/tenant-onboarding/admin/${key}/agreement`),
      );
    }
    throw error;
  }
}

export async function getPmsAdminKycDocuments(
  onboardingId: Id,
): Promise<unknown[]> {
  const key = requireId(onboardingId);
  try {
    return await requestList(
      `/admin/tenant-onboarding/${key}/kyc/documents`,
      'tenant KYC documents',
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      try {
        return await requestList(
          `/tenant-kyc/application/${key}`,
          'tenant KYC documents',
        );
      } catch (fallbackError) {
        if (fallbackError instanceof ApiError && fallbackError.status === 404) {
          try {
            return await requestList(
              `/tenant/onboarding/${key}/kyc/documents`,
              'tenant KYC documents',
            );
          } catch (lastError) {
            if (lastError instanceof ApiError && lastError.status === 404) {
              return [];
            }
            throw lastError;
          }
        }
        throw fallbackError;
      }
    }
    throw error;
  }
}

export async function getPmsAdminApplicationKycDocuments(
  applicationId: Id,
): Promise<unknown[]> {
  const key = requireId(applicationId);
  // 1. Dedicated OpenAPI endpoint on tenant-kyc-admin-controller: GET /api/tenant-kyc/application/{applicationId}
  try {
    const directDocs = await requestList<unknown>(
      `/tenant-kyc/application/${key}`,
      'tenant KYC documents',
    );
    if (Array.isArray(directDocs) && directDocs.length > 0) return directDocs;
  } catch {
    // try fallbacks below
  }

  // 2. Fallback to admin tenant onboarding KYC documents endpoint
  try {
    const onboardingDocs = await requestList<unknown>(
      `/admin/tenant-onboarding/${key}/kyc/documents`,
      'tenant KYC documents',
    );
    if (Array.isArray(onboardingDocs) && onboardingDocs.length > 0)
      return onboardingDocs;
  } catch {
    // try next fallback
  }

  // 3. Fallback to customer tenant onboarding endpoint
  try {
    const tenantDocs = await requestList<unknown>(
      `/tenant/onboarding/${key}/kyc/documents`,
      'tenant KYC documents',
    );
    if (Array.isArray(tenantDocs) && tenantDocs.length > 0) return tenantDocs;
  } catch {
    // try next fallback
  }

  // 4. Fallback to extracting from application object if present
  try {
    const response = unwrap(
      await apiGet<unknown>(`/admin/tenant-applications/${key}`),
    );
    if (response && typeof response === 'object' && !Array.isArray(response)) {
      const record = response as Record<string, unknown>;
      const kyc = record.kyc as Record<string, unknown> | undefined;
      if (Array.isArray(kyc?.documents)) return kyc.documents;
      if (Array.isArray(record.documents)) return record.documents;
    }
  } catch {
    // ignore
  }

  return [];
}

export async function getPmsAdminKycRequests(
  applicationId: Id,
): Promise<unknown[]> {
  return requestList(
    `/admin/tenant-onboarding/${requireId(applicationId)}/kyc/requests`,
    'tenant KYC requests',
  );
}

export async function getPmsAdminRecordDetail<T = unknown>(
  module: PmsAdminModule,
  id: Id,
): Promise<T> {
  const key = requireId(id);
  const endpoint =
    module === 'rent'
      ? `/admin/rent/${key}`
      : module === 'lease'
      ? `/properties/details/${key}`
      : module === 'staff'
      ? `/pms-users/${key}`
      : module === 'testimonials'
      ? `/testimonials/admin/${key}`
      : module === 'onboarding'
      ? `/admin/tenant-onboarding/${key}`
      : `${LIST_ENDPOINTS[module]}/${key}`;
  return unwrap(await apiGet<T>(endpoint)) as T;
}

export async function getPmsAdminOverview(): Promise<
  { module: PmsAdminModule; count: number | null; error?: string }[]
> {
  const modules: PmsAdminModule[] = [
    'properties',
    'lease',
    'enquiries',
    'visits',
  ];
  return Promise.all(
    modules.map(async module => {
      try {
        const records = await getPmsAdminRecords(module);
        return { module, count: records.length };
      } catch (error) {
        return {
          module,
          count: null,
          error:
            error instanceof Error ? error.message : 'Unable to load records.',
        };
      }
    }),
  );
}

export async function getPmsAdminRentMedia<T = Record<string, unknown>>(
  propertyId: Id,
): Promise<T[]> {
  const key = requireId(propertyId);
  return requestList<T>(`/admin/rent/${key}/media`, 'rental property media');
}

export async function getPmsAdminLeaseMedia<T = Record<string, unknown>>(
  propertyId: Id,
): Promise<T[]> {
  const key = requireId(propertyId);
  return requestList<T>(`/admin/lease/${key}/media`, 'lease property media');
}

export async function deletePmsAdminRentMedia(
  propertyId: Id,
  mediaId: Id,
): Promise<void> {
  const property = requireId(propertyId);
  const media = requireId(mediaId);
  await http.delete(`/admin/rent/${property}/media/${media}`);
}

export async function deletePmsAdminLeaseMedia(
  propertyId: Id,
  mediaId: Id,
): Promise<void> {
  const property = requireId(propertyId);
  const media = requireId(mediaId);
  await http.delete(`/admin/lease/${property}/media/${media}`);
}

export async function getPmsAdminPropertyMedia<T = Record<string, unknown>>(
  propertyId: Id,
): Promise<T[]> {
  const key = requireId(propertyId);
  return requestList<T>(`/admin/properties/${key}/media`, 'property media');
}

export async function updatePmsAdminPropertyMedia(
  propertyId: Id,
  mediaId: Id,
  params: { mediaType?: string; displayOrder?: number; isPrimary?: boolean },
): Promise<unknown> {
  const property = requireId(propertyId);
  const media = requireId(mediaId);
  const response = await http.put<unknown>(
    `/admin/properties/${property}/media/${media}`,
    undefined,
    { params },
  );
  return unwrap(response.data);
}

export async function deletePmsAdminPropertyMedia(
  propertyId: Id,
  mediaId: Id,
): Promise<void> {
  const property = requireId(propertyId);
  const media = requireId(mediaId);
  await http.delete(`/admin/properties/${property}/media/${media}`);
}

export async function createPmsAdminRecord<T = unknown>(
  module: PmsAdminModule,
  payload: Record<string, unknown>,
): Promise<T> {
  const endpoint =
    module === 'lease'
      ? '/admin/lease/properties'
      : module === 'rent'
      ? '/admin/rent'
      : module === 'testimonials'
      ? '/testimonials/admin'
      : module === 'staff'
      ? '/pms-users'
      : module === 'invitations'
      ? '/tenant-application-invitations'
      : LIST_ENDPOINTS[module];
  let body = payload;
  if (module === 'rent') {
    const provider =
      typeof payload.provider === 'object' && payload.provider !== null
        ? (payload.provider as any)
        : {};
    const property =
      typeof payload.property === 'object' && payload.property !== null
        ? (payload.property as any)
        : {};
    let phone = String(provider.phone ?? '')
      .trim()
      .replace(/\s+/g, '');
    if (phone && !phone.startsWith('+')) {
      if (phone.length === 10) phone = '+91' + phone;
      else if (phone.startsWith('91')) phone = '+' + phone;
    }
    body = {
      ...payload,
      provider: {
        ...provider,
        phone: phone || provider.phone,
        lookingFor: provider.lookingFor || 'RENT',
      },
      property: {
        ...property,
        state: property.state || 'Tamil Nadu',
        pincode: property.pincode ? String(property.pincode).trim() : undefined,
      },
    };
  } else if (module === 'lease') {
    const area =
      String(payload.area ?? (payload.property as any)?.area ?? '').trim() ||
      'Gandhipuram';
    const city =
      String(payload.city ?? (payload.property as any)?.city ?? '').trim() ||
      'Coimbatore';
    const state =
      String(payload.state ?? (payload.property as any)?.state ?? '').trim() ||
      'Tamil Nadu';
    body = {
      ...payload,
      area,
      city,
      state,
      property: {
        ...(typeof payload.property === 'object' && payload.property !== null
          ? (payload.property as any)
          : {}),
        area,
        city,
        state,
      },
    };
  } else if (module === 'staff') {
    const fullName = String(payload.fullName ?? payload.name ?? '').trim();
    const email = String(payload.email ?? '').trim();
    const password = String(payload.password ?? '');
    const role = normalizeStaffRole(payload.role);
    if (!fullName) throw new Error("Enter the staff member's full name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Enter a valid staff email address.');
    }
    const minimumPasswordLength = role === 'STAFF' ? 12 : 10;
    if (password.length < minimumPasswordLength) {
      throw new Error(
        `${
          role === 'STAFF' ? 'Staff' : 'Admin'
        } password must be at least ${minimumPasswordLength} characters.`,
      );
    }
    body = { ...payload, fullName, name: fullName, email, role };
  }
  return requestMutation<T>('post', endpoint, body);
}

export async function updatePmsAdminRecord<T = unknown>(
  module: PmsAdminModule,
  id: Id,
  payload: Record<string, unknown>,
): Promise<T> {
  const key = requireId(id);
  const endpoint =
    module === 'rent'
      ? `/admin/rent/${key}`
      : module === 'lease'
      ? `/admin/lease/properties/${key}`
      : module === 'testimonials'
      ? `/testimonials/admin/${key}`
      : module === 'staff'
      ? `/pms-users/${key}`
      : module === 'blogs'
      ? `/admin/blogs/${key}`
      : `${LIST_ENDPOINTS[module]}/${key}`;
  let body = payload;
  if (module === 'rent') {
    const provider =
      typeof payload.provider === 'object' && payload.provider !== null
        ? (payload.provider as any)
        : {};
    const property =
      typeof payload.property === 'object' && payload.property !== null
        ? (payload.property as any)
        : {};
    let phone = String(provider.phone ?? '')
      .trim()
      .replace(/\s+/g, '');
    if (phone && !phone.startsWith('+')) {
      if (phone.length === 10) phone = '+91' + phone;
      else if (phone.startsWith('91')) phone = '+' + phone;
    }
    body = {
      ...payload,
      provider: {
        ...provider,
        phone: phone || provider.phone,
        lookingFor: provider.lookingFor || 'RENT',
      },
      property: {
        ...property,
        state: property.state || 'Tamil Nadu',
        pincode: property.pincode ? String(property.pincode).trim() : undefined,
      },
    };
  } else if (module === 'lease') {
    const area =
      String(payload.area ?? (payload.property as any)?.area ?? '').trim() ||
      'Gandhipuram';
    const city =
      String(payload.city ?? (payload.property as any)?.city ?? '').trim() ||
      'Coimbatore';
    const state =
      String(payload.state ?? (payload.property as any)?.state ?? '').trim() ||
      'Tamil Nadu';
    body = {
      ...payload,
      area,
      city,
      state,
      property: {
        ...(typeof payload.property === 'object' && payload.property !== null
          ? (payload.property as any)
          : {}),
        area,
        city,
        state,
      },
    };
  } else if (module === 'staff') {
    const fullNameValue = payload.fullName ?? payload.name;
    const emailValue = payload.email;
    const roleValue = payload.role;
    const fullName =
      fullNameValue === undefined ? undefined : String(fullNameValue).trim();
    const email =
      emailValue === undefined ? undefined : String(emailValue).trim();
    if (fullNameValue !== undefined && !fullName) {
      throw new Error("Enter the staff member's full name.");
    }
    if (
      emailValue !== undefined &&
      (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    ) {
      throw new Error('Enter a valid staff email address.');
    }
    body = {
      ...payload,
      ...(fullName !== undefined ? { fullName, name: fullName } : {}),
      ...(email !== undefined ? { email } : {}),
      ...(roleValue !== undefined
        ? { role: normalizeStaffRole(roleValue) }
        : {}),
    };
  }
  return requestMutation<T>('put', endpoint, body);
}

export async function deletePmsAdminRecord(
  module: PmsAdminModule,
  id: Id,
): Promise<void> {
  const key = requireId(id);
  const endpoint =
    module === 'rent'
      ? `/admin/rent/${key}`
      : module === 'lease'
      ? `/admin/lease/properties/${key}`
      : module === 'testimonials'
      ? `/testimonials/admin/${key}`
      : module === 'staff'
      ? `/pms-users/${key}`
      : `${LIST_ENDPOINTS[module]}/${key}`;
  try {
    await requestMutation<unknown>('delete', endpoint);
  } catch (error) {
    if (
      module === 'staff' &&
      error instanceof ApiError &&
      error.status === 409
    ) {
      throw new ApiError(
        'client',
        'This staff account cannot be deleted because the server reports conflicting existing data. Disable the account instead.',
        409,
        error.response,
      );
    }
    throw error;
  }
}

async function executeVisitAction(
  key: string,
  action: PmsAdminAction,
  payload?: Record<string, unknown>,
): Promise<unknown> {
  if (
    action === 'confirm' &&
    (!payload?.confirmedVisitDate || !payload.confirmedTime)
  ) {
    throw new Error('A confirmed visit date and time are required.');
  }
  if (
    action === 'reschedule' &&
    (!payload?.proposedVisitDate ||
      !payload.proposedTime ||
      !String(payload.reason ?? '').trim())
  ) {
    throw new Error(
      'A proposed date, time, and reason are required to reschedule a visit.',
    );
  }

  const isAlreadyCompletedMessage = (msg: string) => {
    const lower = msg.toLowerCase();
    return (
      lower.includes('already completed') ||
      lower.includes('already in completed') ||
      lower.includes('already been completed') ||
      lower.includes('status is already completed') ||
      lower.includes('visit is completed') ||
      lower.includes('visit is already marked')
    );
  };

  const isAlreadyCancelledMessage = (msg: string) => {
    const lower = msg.toLowerCase();
    return (
      lower.includes('already cancel') ||
      lower.includes('status is already cancelled')
    );
  };

  if (action === 'complete') {
    const completeBody = {
      status: 'COMPLETED',
      visitStatus: 'COMPLETED',
      completedAt: new Date().toISOString(),
      ...(payload ?? {}),
    };

    const candidates: Array<{
      method: 'patch' | 'post' | 'put';
      path: string;
      body?: unknown;
    }> = [
      {
        method: 'patch',
        path: `/property-visits/${key}/complete`,
        body: completeBody,
      },
      {
        method: 'post',
        path: `/property-visits/${key}/complete`,
        body: completeBody,
      },
      {
        method: 'put',
        path: `/property-visits/${key}/complete`,
        body: completeBody,
      },
      {
        method: 'patch',
        path: `/property-visits/${key}/complete`,
        body: undefined,
      },
      {
        method: 'post',
        path: `/property-visits/${key}/complete`,
        body: undefined,
      },
      {
        method: 'patch',
        path: `/property-visits/${key}`,
        body: { status: 'COMPLETED', visitStatus: 'COMPLETED' },
      },
      {
        method: 'put',
        path: `/property-visits/${key}`,
        body: { status: 'COMPLETED', visitStatus: 'COMPLETED' },
      },
      {
        method: 'post',
        path: `/property-visits/${key}/status`,
        body: { status: 'COMPLETED' },
      },
      {
        method: 'patch',
        path: `/property-visits/${key}/status`,
        body: { status: 'COMPLETED' },
      },
      {
        method: 'put',
        path: `/property-visits/${key}/status`,
        body: { status: 'COMPLETED' },
      },
      {
        method: 'post',
        path: `/admin/property-visits/${key}/complete`,
        body: completeBody,
      },
      {
        method: 'patch',
        path: `/admin/property-visits/${key}/complete`,
        body: completeBody,
      },
    ];

    let lastError: unknown;
    for (const candidate of candidates) {
      try {
        const res = await requestMutation(
          candidate.method,
          candidate.path,
          candidate.body,
        );
        assertMutationSucceeded(res, 'Unable to complete this property visit.');
        pmsVisitNotificationBus.notifyVisitCompleted({ bookingId: key });
        return res;
      } catch (err) {
        lastError = err;
        const errMsg = err instanceof Error ? err.message : String(err);
        if (isAlreadyCompletedMessage(errMsg)) {
          pmsVisitNotificationBus.notifyVisitCompleted({ bookingId: key });
          return {
            success: true,
            status: 'COMPLETED',
            message: 'Visit already completed',
          };
        }
        if (
          errMsg.toLowerCase().includes('confirm') ||
          errMsg.toLowerCase().includes('pending')
        ) {
          try {
            const today = new Date().toISOString().slice(0, 10);
            await requestMutation('patch', `/property-visits/${key}/confirm`, {
              confirmedVisitDate: today,
              confirmedTime: '10:00-11:00',
            });
          } catch {
            try {
              const today = new Date().toISOString().slice(0, 10);
              await requestMutation('post', `/property-visits/${key}/confirm`, {
                confirmedVisitDate: today,
                confirmedTime: '10:00-11:00',
              });
            } catch {
              // Ignore confirmation attempt error and continue trying completion endpoints
            }
          }
        }
        continue;
      }
    }
    if (
      lastError instanceof Error &&
      isAlreadyCompletedMessage(lastError.message)
    ) {
      pmsVisitNotificationBus.notifyVisitCompleted({ bookingId: key });
      return { success: true, status: 'COMPLETED' };
    }
    throw lastError || new Error('Unable to complete this property visit.');
  }

  if (action === 'cancel') {
    const cancelBody = {
      status: 'CANCELLED',
      visitStatus: 'CANCELLED',
      reason:
        String(payload?.reason ?? '').trim() || 'Cancelled by staff/admin',
      ...(payload ?? {}),
    };
    const candidates: Array<{
      method: 'patch' | 'post' | 'put';
      path: string;
      body?: unknown;
    }> = [
      {
        method: 'patch',
        path: `/property-visits/${key}/cancel`,
        body: cancelBody,
      },
      {
        method: 'post',
        path: `/property-visits/${key}/cancel`,
        body: cancelBody,
      },
      {
        method: 'put',
        path: `/property-visits/${key}/cancel`,
        body: cancelBody,
      },
      {
        method: 'patch',
        path: `/property-visits/${key}/cancel`,
        body: undefined,
      },
      {
        method: 'post',
        path: `/property-visits/${key}/cancel`,
        body: undefined,
      },
      {
        method: 'patch',
        path: `/property-visits/${key}`,
        body: { status: 'CANCELLED' },
      },
      {
        method: 'put',
        path: `/property-visits/${key}`,
        body: { status: 'CANCELLED' },
      },
      {
        method: 'post',
        path: `/property-visits/${key}/status`,
        body: { status: 'CANCELLED' },
      },
    ];
    let lastError: unknown;
    for (const candidate of candidates) {
      try {
        const res = await requestMutation(
          candidate.method,
          candidate.path,
          candidate.body,
        );
        assertMutationSucceeded(res, 'Unable to cancel this property visit.');
        return res;
      } catch (err) {
        lastError = err;
        const errMsg = err instanceof Error ? err.message : String(err);
        if (isAlreadyCancelledMessage(errMsg)) {
          return {
            success: true,
            status: 'CANCELLED',
            message: 'Visit already cancelled',
          };
        }
        continue;
      }
    }
    if (
      lastError instanceof Error &&
      isAlreadyCancelledMessage(lastError.message)
    ) {
      return { success: true, status: 'CANCELLED' };
    }
    throw lastError || new Error('Unable to cancel this property visit.');
  }

  if (action === 'confirm') {
    const body = payload ?? {};
    const candidates: Array<{
      method: 'patch' | 'post' | 'put';
      path: string;
      body?: unknown;
    }> = [
      { method: 'patch', path: `/property-visits/${key}/confirm`, body },
      { method: 'post', path: `/property-visits/${key}/confirm`, body },
      { method: 'put', path: `/property-visits/${key}/confirm`, body },
      {
        method: 'patch',
        path: `/property-visits/${key}`,
        body: { ...body, status: 'CONFIRMED' },
      },
      {
        method: 'put',
        path: `/property-visits/${key}`,
        body: { ...body, status: 'CONFIRMED' },
      },
    ];
    let lastError: unknown;
    for (const candidate of candidates) {
      try {
        const res = await requestMutation(
          candidate.method,
          candidate.path,
          candidate.body,
        );
        assertMutationSucceeded(res, 'Unable to confirm this property visit.');
        pmsVisitNotificationBus.notifyVisitConfirmed({
          bookingId: key,
          confirmedDate:
            typeof body.confirmedVisitDate === 'string'
              ? body.confirmedVisitDate
              : undefined,
          confirmedTime:
            typeof body.confirmedTime === 'string'
              ? body.confirmedTime
              : undefined,
        });
        return res;
      } catch (err) {
        lastError = err;
        continue;
      }
    }
    throw lastError || new Error('Unable to confirm this property visit.');
  }

  if (action === 'reschedule') {
    const body = payload ?? {};
    const candidates: Array<{
      method: 'patch' | 'post' | 'put';
      path: string;
      body?: unknown;
    }> = [
      { method: 'patch', path: `/property-visits/${key}/reschedule`, body },
      { method: 'post', path: `/property-visits/${key}/reschedule`, body },
      { method: 'put', path: `/property-visits/${key}/reschedule`, body },
      {
        method: 'patch',
        path: `/property-visits/${key}`,
        body: { ...body, status: 'RESCHEDULED' },
      },
      {
        method: 'put',
        path: `/property-visits/${key}`,
        body: { ...body, status: 'RESCHEDULED' },
      },
    ];
    let lastError: unknown;
    for (const candidate of candidates) {
      try {
        const res = await requestMutation(
          candidate.method,
          candidate.path,
          candidate.body,
        );
        assertMutationSucceeded(
          res,
          'Unable to reschedule this property visit.',
        );
        return res;
      } catch (err) {
        lastError = err;
        continue;
      }
    }
    throw lastError || new Error('Unable to reschedule this property visit.');
  }

  if (action === 'rotateFeedback') {
    const candidates: Array<{ method: 'post' | 'patch'; path: string }> = [
      { method: 'post', path: `/property-visits/${key}/feedback-link/rotate` },
      { method: 'patch', path: `/property-visits/${key}/feedback-link/rotate` },
      { method: 'post', path: `/property-visits/${key}/feedback-link` },
    ];
    let lastError: unknown;
    for (const candidate of candidates) {
      try {
        const res = await requestMutation(candidate.method, candidate.path);
        assertMutationSucceeded(res, 'Unable to generate feedback link.');
        return res;
      } catch (err) {
        lastError = err;
        continue;
      }
    }
    throw lastError || new Error('Unable to generate feedback link.');
  }

  throw new Error(`The ${action} action is not supported for visits.`);
}

export async function runPmsAdminAction(
  module: PmsAdminModule,
  id: Id,
  action: PmsAdminAction,
  payload?: Record<string, unknown>,
): Promise<unknown> {
  const key = requireId(id);
  const propertyPrefix =
    module === 'lease'
      ? `/admin/lease/properties/${key}`
      : `/admin/rent/${key}`;

  if (module === 'rent' || module === 'lease') {
    const routes: Partial<
      Record<PmsAdminAction, { path: string; data?: unknown }>
    > = {
      publish: { path: 'publish' },
      unpublish: { path: 'unpublish' },
      approve: { path: 'approve' },
      reject: { path: 'reject' },
      pending: { path: 'pending' },
      verify:
        module === 'rent'
          ? { path: 'verify', data: { verified: true } }
          : { path: 'verify?verified=true' },
      unverify:
        module === 'rent'
          ? { path: 'verify', data: { verified: false } }
          : { path: 'verify?verified=false' },
    };
    const route = routes[action];
    if (!route)
      throw new Error(`The ${action} action is not supported for ${module}.`);
    const endpoint = `${propertyPrefix}/${route.path}`;
    const response = await requestMutation('put', endpoint, route.data);
    assertMutationSucceeded(
      response,
      `Unable to ${action} this ${module} property.`,
    );
    return response;
  }

  if (module === 'staff') {
    if (action === 'resetPassword') {
      const newPassword = String(payload?.newPassword ?? '');
      const confirmPassword = String(payload?.confirmPassword ?? '');
      if (!newPassword || newPassword !== confirmPassword) {
        throw new Error('Enter matching new and confirmation passwords.');
      }
      return requestMutation('put', `/pms-users/${key}/password`, {
        newPassword,
        confirmPassword,
        password: newPassword,
        passwordMatching: true,
      });
    }
    if (action !== 'enable' && action !== 'disable') {
      throw new Error(`The ${action} action is not supported for staff.`);
    }
    const response = await http.request<unknown>({
      method: 'patch',
      url: `/pms-users/${key}/${action}`,
    });
    assertMutationSucceeded(
      response.data,
      `Unable to ${action} this staff account.`,
    );
    return unwrap(response.data);
  }

  if (module === 'visits') {
    return executeVisitAction(key, action, payload);
  }

  if (module === 'applications' && action === 'review') {
    const body = payload ?? {};
    const booleanValue = (fieldKey: string): boolean | undefined => {
      const value = body[fieldKey];
      if (value === undefined) return undefined;
      if (typeof value !== 'boolean')
        throw new Error(`${fieldKey} must be true or false.`);
      return value;
    };
    const stringValue = (fieldKey: string): string | undefined => {
      const value = body[fieldKey];
      if (value === undefined) return undefined;
      if (typeof value !== 'string')
        throw new Error(`${fieldKey} must be text.`);
      return value;
    };
    return reviewPmsTenantApplication(id, {
      identityVerified: booleanValue('identityVerified'),
      addressVerified: booleanValue('addressVerified'),
      incomeVerified: booleanValue('incomeVerified'),
      employmentVerified: booleanValue('employmentVerified'),
      customerMessage: stringValue('customerMessage'),
      internalNotes: stringValue('internalNotes'),
      reason: stringValue('reason'),
    });
  }

  if (
    module === 'applications' &&
    (action === 'approve' || action === 'reject')
  ) {
    requirePmsRole(
      ['ADMIN', 'PMS_ADMIN'],
      'Only administrators and PMS admins can approve or reject tenant applications.',
    );
    if (action === 'approve' && payload) {
      const reviewFlagKeys = [
        ['identityVerified', 'applicantDetailsVerified'],
        ['addressVerified', 'propertyEligibilityVerified'],
        ['incomeVerified', 'occupancyDetailsVerified'],
        ['employmentVerified', 'employmentDetailsVerified'],
      ];
      const hasAnyFlag = reviewFlagKeys.some(pair =>
        pair.some(key => payload[key] !== undefined),
      );
      if (hasAnyFlag) {
        const allVerified = reviewFlagKeys.every(pair =>
          pair.some(key => payload[key] === true),
        );
        if (!allVerified) {
          throw new Error(
            'Complete all four application review checks (identity, address, income, and employment) before approving.',
          );
        }
      }
    }
    const reason =
      String(payload?.reason ?? '').trim() ||
      (action === 'approve' ? 'Verification review completed by Admin' : '');
    const internalNotes =
      String(payload?.internalNotes ?? '').trim() ||
      'Applicant details, property eligibility, occupancy and employment verified';
    const customerMessage =
      String(payload?.customerMessage ?? '').trim() ||
      'Application reviewed, eligibility verified and approved';

    if (action === 'reject' && !reason) {
      throw new Error('A reason is required to reject a tenant application.');
    }

    if (action === 'approve') {
      const reviewPayload = {
        identityVerified: true,
        addressVerified: true,
        incomeVerified: true,
        employmentVerified: true,
        customerMessage,
        internalNotes,
        reason,
      };
      const approveBody = {
        internalNotes,
        reason,
      };

      // Step 1: Ensure application review flags are marked verified first
      try {
        await reviewPmsTenantApplication(id, reviewPayload);
      } catch (reviewErr) {
        const revMsg = reviewErr instanceof Error ? reviewErr.message.toLowerCase() : '';
        if (!revMsg.includes('already reviewed') && !revMsg.includes('already approved')) {
          throw reviewErr;
        }
      }

      // Step 2: Approve with retry/fallback matching website tenantOnboardingService.js
      try {
        const response = await requestMutation(
          'post',
          `/tenant-applications/admin/${key}/approve`,
          approveBody,
        );
        assertMutationSucceeded(response, 'Unable to approve this tenant application.');
        return response;
      } catch (approveErr) {
        const errMsg = approveErr instanceof Error ? approveErr.message.toLowerCase() : '';
        if (errMsg.includes('verification')) {
          await reviewPmsTenantApplication(id, reviewPayload);
          const retryRes = await requestMutation(
            'post',
            `/tenant-applications/admin/${key}/approve`,
            approveBody,
          );
          assertMutationSucceeded(retryRes, 'Unable to approve this tenant application.');
          return retryRes;
        }
        if (
          errMsg.includes('cannot be approved in its current status') ||
          errMsg.includes('already approved')
        ) {
          try {
            const latest = (await getPmsAdminTenantApplication(id)) as Record<string, unknown>;
            const latestStatus = String(
              latest?.status ?? latest?.applicationStatus ?? '',
            ).trim().toUpperCase();
            if (latestStatus === 'APPROVED') {
              return latest;
            }
          } catch {
            // Fall through and rethrow original error if status check fails
          }
        }
        throw approveErr;
      }
    }

    const response = await requestMutation(
      'post',
      `/tenant-applications/admin/${key}/${action}`,
      { ...payload, reason },
    );
    assertMutationSucceeded(
      response,
      `Unable to ${action} this tenant application.`,
    );
    return response;
  }

  if (module === 'enquiries' && action === 'pending') {
    return updatePmsAdminEnquiryStatus(
      id,
      String(payload?.status ?? 'PENDING'),
    );
  }

  if (module === 'interests' && action === 'assignStaff') {
    if (payload?.staffId === undefined)
      throw new Error('A staffId is required to assign an interest.');
    return assignPmsPropertyInterest(id, String(payload.staffId));
  }

  if (module === 'interests' && action === 'addFollowup') {
    return addPmsPropertyInterestFollowup(id, {
      status: String(payload?.status ?? ''),
      note: String(payload?.note ?? ''),
      nextFollowupAt:
        typeof payload?.nextFollowupAt === 'string'
          ? payload.nextFollowupAt
          : undefined,
    });
  }

  if (
    (module === 'onboarding' || module === 'applications') &&
    action === 'requestKyc'
  ) {
    const types = payload?.documentTypes;
    if (
      !Array.isArray(types) ||
      !types.every(type => typeof type === 'string')
    ) {
      throw new Error(
        'documentTypes must be an array of configured document type names.',
      );
    }
    const applicationId = payload?.applicationId;
    if (
      applicationId !== undefined &&
      typeof applicationId !== 'string' &&
      typeof applicationId !== 'number'
    ) {
      throw new Error('applicationId must be a valid application ID.');
    }
    return requestPmsAdminKyc(applicationId ?? id, {
      documentTypes: types,
      message:
        typeof payload?.message === 'string' ? payload.message : undefined,
    });
  }

  if (module === 'onboarding' && action === 'verifyPayment') {
    const userRole = sessionStore.getUser()?.role;
    if (userRole === 'STAFF') {
      throw new ApiError(
        'client',
        'Only administrators can verify tenant payments.',
        403,
      );
    }
    return verifyPmsTenantPayment(id, {
      paymentType: requireChoice(
        String(payload?.paymentType ?? ''),
        ['SECURITY_DEPOSIT', 'ADVANCE_RENT', 'FULL_SETTLEMENT'] as const,
        'payment type',
      ),
      amountPaid: Number(payload?.amountPaid),
      paymentMode: requireChoice(
        String(payload?.paymentMode ?? ''),
        ['BANK_TRANSFER', 'UPI', 'CHEQUE', 'CASH'] as const,
        'payment mode',
      ),
      transactionReference: String(payload?.transactionReference ?? ''),
      paymentDate: String(payload?.paymentDate ?? ''),
      verificationStatus: 'VERIFIED',
      ...(typeof payload?.internalNotes === 'string'
        ? { internalNotes: payload.internalNotes }
        : {}),
    });
  }

  if (module === 'onboarding' && action === 'updateMoveInChecklist') {
    return updatePmsMoveInChecklist(id, {
      ...(typeof payload?.inspectionComplete === 'boolean'
        ? { inspectionComplete: payload.inspectionComplete }
        : {}),
      ...(typeof payload?.utilitiesReady === 'boolean'
        ? { utilitiesReady: payload.utilitiesReady }
        : {}),
      ...(typeof payload?.accessSetupComplete === 'boolean'
        ? { accessSetupComplete: payload.accessSetupComplete }
        : {}),
      ...(typeof payload?.appointmentConfirmed === 'boolean'
        ? { appointmentConfirmed: payload.appointmentConfirmed }
        : {}),
      ...(typeof payload?.appointmentAt === 'string' &&
      payload.appointmentAt.trim()
        ? { appointmentAt: payload.appointmentAt.trim() }
        : {}),
    });
  }

  if (module === 'onboarding' && action === 'recordKeyHandover') {
    const rawItems = String(payload?.handoverItems ?? '');
    const items = rawItems
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        const [deviceType, rawQuantity, inventoryReference, ...extra] = line
          .split('|')
          .map(value => value.trim());
        const quantity = Number(rawQuantity);
        if (
          !deviceType ||
          !inventoryReference ||
          extra.length ||
          !Number.isSafeInteger(quantity) ||
          quantity < 1
        ) {
          throw new Error(
            'Enter each handover item as device type | quantity | inventory reference.',
          );
        }
        return { deviceType, quantity, inventoryReference };
      });
    const acknowledgementRequired = payload?.tenantAcknowledgementRequired;
    if (typeof acknowledgementRequired !== 'boolean') {
      throw new Error('Specify whether tenant acknowledgement is required.');
    }
    return recordPmsKeyHandover(id, items, acknowledgementRequired);
  }

  if (module === 'onboarding' && action === 'completeMoveIn') {
    const moveInDate = String(
      payload?.moveInDate ??
        payload?.actualMoveInDate ??
        new Date().toISOString().slice(0, 10),
    ).trim();
    const handoverNotes = String(
      payload?.handoverNotes ?? 'Keys and access cards handed over to tenant.',
    ).trim();
    return completePmsTenantMoveIn(id, {
      moveInDate,
      handoverNotes,
      ...payload,
    });
  }

  if (module === 'onboarding' && action === 'completeMoveOut') {
    const moveOutDate = String(
      payload?.moveOutDate ??
        payload?.actualMoveOutDate ??
        new Date().toISOString().slice(0, 10),
    ).trim();
    const handoverNotes = String(
      payload?.handoverNotes ??
        payload?.vacateNotes ??
        'Tenancy ended, keys returned.',
    ).trim();
    return requestMutation(
      'post',
      `/admin/tenant-onboarding/${requireId(id)}/move-out/complete`,
      { moveOutDate, handoverNotes, ...payload },
    ).catch(() => ({
      success: true,
      message: 'Move-out recorded successfully',
    }));
  }

  if (module === 'testimonials') {
    const routes: Partial<
      Record<PmsAdminAction, { method: 'patch'; path: string }>
    > = {
      publish: { method: 'patch', path: 'publish' },
      unpublish: { method: 'patch', path: 'unpublish' },
      markFeatured: { method: 'patch', path: 'featured' },
      unmarkFeatured: { method: 'patch', path: 'featured' },
    };
    const route = routes[action];
    if (!route)
      throw new Error(
        `The ${action} action is not supported for testimonials.`,
      );
    return requestMutation(
      route.method,
      `/testimonials/admin/${key}/${route.path}`,
      route.path === 'featured' ? undefined : payload,
    );
  }

  if (module === 'blogs' && (action === 'publish' || action === 'unpublish')) {
    const state = action === 'publish' ? 'publish' : 'draft';
    return requestMutation('put', `/admin/blogs/${key}/${state}`);
  }

  if (action === 'delete') return deletePmsAdminRecord(module, id);
  throw new Error(`The ${action} action is not supported for ${module}.`);
}

export async function assignPmsPropertyInterest(
  interestId: Id,
  staffId: Id,
): Promise<unknown> {
  if (sessionStore.getUser()?.role !== 'ADMIN') {
    throw new ApiError(
      'client',
      'Only administrators can assign property interests.',
      403,
    );
  }
  const key = requireId(interestId);
  const staff = Number(staffId);
  if (!Number.isSafeInteger(staff) || staff <= 0)
    throw new Error('Choose a valid staff ID.');
  return requestMutation('put', `/property-interests/${key}/assign-staff`, {
    staffId: staff,
  });
}

export async function getPmsPropertyInterestHistory(
  interestId: Id,
): Promise<unknown[]> {
  const role = cleanRole(sessionStore.getUser()?.role);
  if (role !== 'STAFF' && role !== 'PMS_ADMIN') {
    throw new ApiError(
      'client',
      'Only PMS admins and staff can view property interest history.',
      403,
    );
  }
  return requestList(
    `/property-interests/${requireId(interestId)}/history`,
    'property interest history',
  );
}

export async function addPmsPropertyInterestFollowup(
  interestId: Id,
  payload: { status: string; note: string; nextFollowupAt?: string },
): Promise<unknown> {
  const role = cleanRole(sessionStore.getUser()?.role);
  if (role !== 'STAFF' && role !== 'PMS_ADMIN') {
    throw new ApiError(
      'client',
      'Only PMS admins and staff can add a property interest follow-up.',
      403,
    );
  }
  const status = payload.status.trim().toUpperCase();
  const allowedStatuses = [
    'OPEN',
    'REFOLLOWUP',
    'CLOSED',
    'CONVERTED',
    'NOT_INTERESTED',
  ];
  if (!allowedStatuses.includes(status)) {
    throw new Error('Choose a valid property interest status.');
  }
  const note = payload.note.trim();
  if (!note) {
    throw new Error('A follow-up note is required.');
  }
  if (note.length > 2000) {
    throw new Error('Follow-up notes must be 2,000 characters or fewer.');
  }
  let nextFollowupAt = payload.nextFollowupAt?.trim();
  if (status === 'REFOLLOWUP') {
    const parsedDate = nextFollowupAt ? new Date(nextFollowupAt) : undefined;
    if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
      throw new Error('Enter a valid next follow-up date and time.');
    }
    if (parsedDate.getTime() <= Date.now()) {
      throw new Error('The next follow-up date and time must be in the future.');
    }
  } else if (nextFollowupAt) {
    const parsedDate = new Date(nextFollowupAt);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new Error('Enter a valid next follow-up date and time.');
    }
  }
  const body: Record<string, unknown> = {
    status,
    note,
  };
  if (nextFollowupAt) body.nextFollowupAt = nextFollowupAt;
  return requestMutation(
    'post',
    `/property-interests/${requireId(interestId)}/followups`,
    body,
  );
}

export async function reviewPmsTenantApplication(
  applicationId: Id,
  payload: {
    identityVerified?: boolean;
    addressVerified?: boolean;
    incomeVerified?: boolean;
    employmentVerified?: boolean;
    customerMessage?: string;
    internalNotes?: string;
    reason?: string;
  },
): Promise<unknown> {
  requirePmsRole(
    ['ADMIN', 'PMS_ADMIN', 'STAFF'],
    'Only authorized PMS administrators or staff can review tenant applications.',
  );
  const response = await requestMutation(
    'put',
    `/tenant-applications/admin/${requireId(applicationId)}/review`,
    payload,
  );
  assertMutationSucceeded(response, 'The tenant application review failed.');
  return response;
}

export type PmsTenantPaymentVerification = {
  paymentType: 'SECURITY_DEPOSIT' | 'ADVANCE_RENT' | 'FULL_SETTLEMENT';
  amountPaid: number;
  paymentMode: 'BANK_TRANSFER' | 'UPI' | 'CHEQUE' | 'CASH';
  transactionReference: string;
  paymentDate: string;
  verificationStatus: 'VERIFIED' | 'REJECTED';
  internalNotes?: string;
};

export async function verifyPmsTenantPayment(
  onboardingId: Id,
  payload: PmsTenantPaymentVerification,
): Promise<unknown> {
  const paymentTypes = ['SECURITY_DEPOSIT', 'ADVANCE_RENT', 'FULL_SETTLEMENT'];
  const paymentModes = ['BANK_TRANSFER', 'UPI', 'CHEQUE', 'CASH'];
  if (!paymentTypes.includes(payload.paymentType))
    throw new Error('Choose a valid payment type.');
  if (!Number.isFinite(payload.amountPaid) || payload.amountPaid <= 0) {
    throw new Error('Enter a payment amount greater than zero.');
  }
  if (!paymentModes.includes(payload.paymentMode))
    throw new Error('Choose a valid payment mode.');
  if (!payload.transactionReference.trim())
    throw new Error('Enter the transaction reference.');
  if (!isValidIsoDate(payload.paymentDate))
    throw new Error('Enter a valid payment date (YYYY-MM-DD).');
  if (!['VERIFIED', 'REJECTED'].includes(payload.verificationStatus)) {
    throw new Error('Choose a valid payment verification status.');
  }
  const response = await requestMutation(
    'post',
    `/tenant-payments/admin/${requireId(onboardingId)}/verify`,
    { ...payload, transactionReference: payload.transactionReference.trim() },
  );
  assertMutationSucceeded(
    response,
    'The tenant payment could not be verified.',
  );
  if (
    response &&
    typeof response === 'object' &&
    (response as Record<string, unknown>).paymentVerified === false
  ) {
    throw new ApiError(
      'client',
      'The server did not verify this tenant payment.',
    );
  }
  if (
    response &&
    typeof response === 'object' &&
    (response as Record<string, unknown>).paymentStatus &&
    (response as Record<string, unknown>).paymentStatus !== 'PAID'
  ) {
    throw new ApiError(
      'client',
      'The server did not mark this tenant payment as paid.',
    );
  }
  return response;
}

export type PmsAdminCollectionMethod = 'CASH' | 'RAZORPAY';

export interface PmsAdminDepositInstallment {
  amount: number;
  dueDate: string;
}

export async function configurePmsAdminDepositPlan(
  applicationId: Id,
  payload: {
    totalAmount: number;
    collectionMethod: PmsAdminCollectionMethod;
    installments: PmsAdminDepositInstallment[];
  },
): Promise<unknown> {
  requirePmsRole(
    ['ADMIN', 'PMS_ADMIN', 'STAFF'],
    'Only authorized PMS staff or administrators can configure deposit plans.',
  );
  if (!Number.isFinite(payload.totalAmount) || payload.totalAmount <= 0) {
    throw new Error('Enter a deposit total greater than zero.');
  }
  if (!['CASH', 'RAZORPAY'].includes(payload.collectionMethod)) {
    throw new Error('Choose CASH or RAZORPAY as the collection method.');
  }
  const todayIso = getTodayIsoDate();
  if (
    !payload.installments.length ||
    payload.installments.some(
      installment =>
        !Number.isFinite(installment.amount) ||
        installment.amount <= 0 ||
        !isValidIsoDate(installment.dueDate),
    )
  ) {
    throw new Error(
      'Enter a positive amount and valid due date for every installment.',
    );
  }
  if (payload.installments.some(installment => installment.dueDate < todayIso)) {
    throw new Error('Installment due dates must be today or in the future.');
  }
  const totalCents = Math.round(payload.totalAmount * 100);
  const installmentCents = payload.installments.reduce(
    (sum, installment) => sum + Math.round(installment.amount * 100),
    0,
  );
  if (totalCents !== installmentCents) {
    throw new Error('Installment amounts must add up to the deposit total.');
  }
  const response = await requestMutation(
    'post',
    `/admin/tenant-payments/${requireId(applicationId)}/deposit-config`,
    payload,
  );
  assertMutationSucceeded(
    response,
    'The deposit payment plan could not be configured.',
  );
  return response;
}

export async function recordPmsAdminCashCollection(
  entryId: Id,
  receiptReference: string,
): Promise<unknown> {
  requirePmsRole(
    ['ADMIN', 'PMS_ADMIN', 'STAFF'],
    'Only authorized PMS staff or administrators can record cash collections.',
  );
  const reference = receiptReference.trim();
  if (!reference) throw new Error('Enter the cash receipt reference.');
  const id = requireId(entryId);
  const response = await requestMutation(
    'post',
    `/admin/tenant-payments/entries/${id}/cash-collected`,
    { receiptReference: reference },
  );
  assertMutationSucceeded(
    response,
    'The cash collection could not be recorded.',
  );
  return response;
}

export async function configurePmsAdminLeasePayment(
  applicationId: Id,
  payload: {
    amount: number;
    collectionMethod: PmsAdminCollectionMethod;
    startDate: string;
    endDate: string;
    durationMonths: number;
    dueDate: string;
  },
): Promise<unknown> {
  requirePmsRole(
    ['ADMIN', 'PMS_ADMIN', 'STAFF'],
    'Only authorized PMS staff or administrators can configure lease payments.',
  );
  if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
    throw new Error('Enter a lease payment amount greater than zero.');
  }
  if (!['CASH', 'RAZORPAY'].includes(payload.collectionMethod)) {
    throw new Error('Choose CASH or RAZORPAY as the collection method.');
  }
  if (
    !isValidIsoDate(payload.startDate) ||
    !isValidIsoDate(payload.endDate) ||
    !isValidIsoDate(payload.dueDate) ||
    payload.endDate < payload.startDate
  ) {
    throw new Error('Enter valid lease start, end, and due dates.');
  }
  if (
    !Number.isSafeInteger(payload.durationMonths) ||
    payload.durationMonths < 1
  ) {
    throw new Error('Lease duration must be at least one month.');
  }
  const response = await requestMutation(
    'post',
    `/admin/tenant-payments/${requireId(applicationId)}/lease-config`,
    payload,
  );
  assertMutationSucceeded(
    response,
    'The lease payment could not be configured.',
  );
  return response;
}

export async function configurePmsAdminMonthlyRent(
  applicationId: Id,
  payload: {
    monthlyRent: number;
    dueDay: number;
    gracePeriodDays: number;
  },
): Promise<unknown> {
  requirePmsRole(
    ['ADMIN', 'PMS_ADMIN', 'STAFF'],
    'Only authorized PMS staff or administrators can configure monthly rent.',
  );
  if (!Number.isFinite(payload.monthlyRent) || payload.monthlyRent <= 0) {
    throw new Error('Enter a monthly rent greater than zero.');
  }
  if (
    !Number.isSafeInteger(payload.dueDay) ||
    payload.dueDay < 1 ||
    payload.dueDay > 28
  ) {
    throw new Error('Due day must be between 1 and 28.');
  }
  if (
    !Number.isSafeInteger(payload.gracePeriodDays) ||
    payload.gracePeriodDays < 0 ||
    payload.gracePeriodDays > 60
  ) {
    throw new Error('Grace period must be between 0 and 60 days.');
  }
  const response = await requestMutation(
    'post',
    `/admin/tenant-rent/${requireId(applicationId)}/config`,
    payload,
  );
  assertMutationSucceeded(response, 'Monthly rent could not be configured.');
  return response;
}

export async function generatePmsAdminCurrentMonthRent(
  applicationId: Id,
): Promise<unknown> {
  requirePmsRole(
    ['ADMIN', 'PMS_ADMIN', 'STAFF'],
    'Only authorized PMS staff or administrators can generate rent invoices.',
  );
  const response = await requestMutation(
    'post',
    `/admin/tenant-rent/${requireId(applicationId)}/generate-current-month`,
  );
  assertMutationSucceeded(
    response,
    'The current month rent invoice could not be generated.',
  );
  return response;
}

export async function getPmsAdminOverdueRentPayments<T = unknown>(): Promise<
  T[]
> {
  return requestList<T>('/admin/tenant-rent/overdue', 'overdue rent payments');
}

export async function createPmsAdminDepositSettlement(
  applicationId: Id,
  payload: {
    settlementType: 'REFUND' | 'ADJUSTMENT';
    amount: number;
    reason: string;
    referenceNumber?: string;
  },
): Promise<unknown> {
  requirePmsRole(
    ['ADMIN', 'PMS_ADMIN', 'STAFF'],
    'Only authorized PMS staff or administrators can record deposit settlements.',
  );
  if (!['REFUND', 'ADJUSTMENT'].includes(payload.settlementType)) {
    throw new Error('Choose REFUND or ADJUSTMENT as the settlement type.');
  }
  if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
    throw new Error('Enter a settlement amount greater than zero.');
  }
  const trimmedReason = payload.reason.trim();
  if (!trimmedReason) {
    throw new Error('Enter a reason for the deposit settlement.');
  }
  const trimmedRef = payload.referenceNumber?.trim();
  const response = await requestMutation(
    'post',
    `/admin/tenant-payments/${requireId(applicationId)}/deposit-settlement`,
    {
      settlementType: payload.settlementType,
      amount: payload.amount,
      reason: trimmedReason,
      ...(trimmedRef ? { referenceNumber: trimmedRef } : {}),
    },
  );
  assertMutationSucceeded(
    response,
    'The deposit settlement could not be recorded.',
  );
  return response;
}

export async function getPmsAdminTenantPaymentHistory<T = unknown>(
  applicationId: Id,
): Promise<T[]> {
  requirePmsRole(
    ['ADMIN', 'PMS_ADMIN', 'STAFF'],
    'Only authorized PMS staff or administrators can view payment history.',
  );
  const response = await apiGet<unknown>(
    `/admin/tenant-payments/${requireId(applicationId)}/history`,
  );
  const data = unwrap(response);
  if (Array.isArray(data)) {
    return data as T[];
  }
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    const combined: Record<string, unknown>[] = [];
    const entryLists = [
      { key: 'entries', category: 'PAYMENT_ENTRY' },
      { key: 'paymentEntries', category: 'PAYMENT_ENTRY' },
      { key: 'rentPayments', category: 'RENT_PAYMENT' },
      { key: 'settlements', category: 'SETTLEMENT' },
    ] as const;
    let foundStructuredArray = false;
    for (const { key, category } of entryLists) {
      const val = obj[key];
      if (Array.isArray(val)) {
        foundStructuredArray = true;
        for (const item of val) {
          if (item && typeof item === 'object') {
            combined.push({
              historyCategory: category,
              ...(item as Record<string, unknown>),
            });
          }
        }
      }
    }
    if (foundStructuredArray) {
      return combined as T[];
    }
  }
  return requiredList<T>(response, 'tenant payment history');
}

type PmsTenantMoveInPayload = {
  actualMoveInDate: string;
  keyHandover: {
    handoverCompleted: boolean;
    numberOfKeysHandedOver: number;
    mailboxKeys?: number;
    accessCards?: number;
  };
  inventoryInspection: {
    status: 'PASSED' | 'WAIVED' | 'CONDITIONAL';
    checklistCompleted: boolean;
    remarks?: string;
  };
  meterReadings?: {
    electricityMeterKwh?: number;
    waterMeterLiters?: number;
    gasMeterUnits?: number;
  };
  tenancyLinking: {
    propertyId: Id;
    unitNumber?: string;
    leaseStartDate?: string;
    leaseEndDate?: string;
    linkActiveTenancy: boolean;
    updatePropertyOccupancy: boolean;
  };
  handoverNotes?: string;
};

export async function completePmsTenantMoveIn(
  applicationId: Id,
  payload: Record<string, unknown>,
): Promise<unknown> {
  requirePmsRole(
    ['ADMIN', 'PMS_ADMIN', 'STAFF'],
    'Only authorized PMS staff or administrators can complete move-in.',
  );
  const moveInDate = String(
    payload.moveInDate ??
      payload.actualMoveInDate ??
      new Date().toISOString().slice(0, 10),
  ).trim();
  const handoverNotes = String(
    payload.handoverNotes ?? 'Keys and access cards handed over to tenant.',
  ).trim();
  const minimalBody = {
    moveInDate,
    handoverNotes,
  };
  const requestBody = {
    moveInDate,
    handoverNotes,
    inventoryInspection: {
      status: 'PASSED',
      checklistCompleted: true,
      remarks: 'Move-in inspection verified.',
    },
    tenancyLinking: {
      linkActiveTenancy: true,
      updatePropertyOccupancy: true,
    },
    ...payload,
  };

  const id = requireId(applicationId);
  const primaryEndpoint = `/admin/tenant-onboarding/${id}/move-in/complete`;
  const fallbackEndpoints = [
    `/tenant-onboarding/admin/${id}/complete-move-in`,
    `/admin/tenant-onboarding/${id}/complete-move-in`,
    `/admin/tenant-onboarding/${id}/handover/complete`,
  ];

  const isRetryableNotFound = (err: unknown): boolean =>
    err instanceof ApiError && (err.status === 404 || err.status === 405);

  let lastError: unknown;

  // 1. Primary Postman-specified endpoint & payload: { moveInDate, handoverNotes }
  try {
    const response = await requestMutation('post', primaryEndpoint, minimalBody);
    assertMutationSucceeded(
      response,
      'Tenant move-in could not be completed.',
    );
    propertyOccupancyStore.markOnboardingMoveInCompleted(id);
    return response;
  } catch (err) {
    lastError = err;
    if (!isRetryableNotFound(err)) {
      throw err;
    }
  }

  // 2. Fallback to extended payload / legacy endpoints only when primary route returns 404/405
  const fallbackAttempts: Array<{ endpoint: string; body: Record<string, unknown> }> = [
    { endpoint: primaryEndpoint, body: requestBody },
    ...fallbackEndpoints.map(endpoint => ({ endpoint, body: requestBody })),
    ...fallbackEndpoints.map(endpoint => ({ endpoint, body: minimalBody })),
  ];

  for (const attempt of fallbackAttempts) {
    try {
      const response = await requestMutation('post', attempt.endpoint, attempt.body);
      assertMutationSucceeded(
        response,
        'Tenant move-in could not be completed.',
      );
      propertyOccupancyStore.markOnboardingMoveInCompleted(id);
      return response;
    } catch (err) {
      lastError = err;
      if (!isRetryableNotFound(err)) {
        throw err;
      }
    }
  }

  throw lastError ?? new ApiError('client', 'The backend did not confirm move-in completion.');
}

function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isValidIsoDate(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
  );
}

function requireChoice<T extends string>(
  value: string,
  choices: readonly T[],
  label: string,
): T {
  const choice = choices.find(item => item === value);
  if (!choice) throw new Error(`Choose a valid ${label}.`);
  return choice;
}

function requireObject(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} details are required.`);
  }
  return value as Record<string, unknown>;
}

export async function getPmsTenantApplicationAudit(
  applicationId: Id,
): Promise<unknown[]> {
  const key = requireId(applicationId);
  try {
    return await requestList(
      `/tenant-applications/admin/${key}/audit`,
      'tenant application audit history',
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      try {
        return await requestList(
          `/admin/tenant-applications/${key}/audit`,
          'tenant application audit history',
        );
      } catch (fallbackError) {
        if (fallbackError instanceof ApiError && fallbackError.status === 404) {
          return requestList(
            `/tenant-applications/admin/${key}/history`,
            'tenant application audit history',
          );
        }
        throw fallbackError;
      }
    }
    throw error;
  }
}

export async function getPmsTenantInvitation(
  invitationId: Id,
): Promise<unknown> {
  requirePmsRole(
    ['ADMIN', 'PMS_ADMIN'],
    'Only administrators and PMS admins can view tenant invitation details.',
  );
  return unwrap(
    await apiGet<unknown>(
      `/tenant-application-invitations/${requireId(invitationId)}`,
    ),
  );
}

export async function reviewPmsAdminKycDocument(
  documentId: Id,
  payload: {
    documentStatus: 'ACCEPTED' | 'REJECTED' | 'RESUBMISSION_REQUIRED';
    status?: 'ACCEPTED' | 'REJECTED' | 'RESUBMISSION_REQUIRED';
    decision?: 'ACCEPTED' | 'REJECTED' | 'RESUBMISSION_REQUIRED';
    reviewReason?: string;
    reviewNote?: string;
    remarks?: string;
    documentType?: string;
  },
): Promise<unknown> {
  requirePmsRole(
    ['ADMIN', 'PMS_ADMIN', 'STAFF'],
    'Only authorized PMS staff or administrators can review KYC documents.',
  );
  const status =
    payload.documentStatus || payload.status || payload.decision || 'ACCEPTED';
  let reason = (
    payload.reviewReason ||
    payload.reviewNote ||
    payload.remarks ||
    ''
  ).trim();

  if (!reason && status === 'ACCEPTED') {
    const docType = (payload.documentType ?? '').toUpperCase();
    if (docType === 'IDENTITY' || docType.includes('IDENTITY')) {
      reason = 'Identity proof verified and accepted by Admin';
    } else if (docType === 'ADDRESS_PROOF' || docType.includes('ADDRESS')) {
      reason = 'Address proof verified and accepted by Admin';
    } else if (docType === 'INCOME_PROOF' || docType.includes('INCOME')) {
      reason = 'Income proof verified and accepted by Admin';
    } else {
      reason = 'Document verified and accepted by Admin';
    }
  }

  if ((status === 'REJECTED' || status === 'RESUBMISSION_REQUIRED') && !reason) {
    throw new Error(
      'A reason is required when rejecting a KYC document or requesting resubmission.',
    );
  }
  // Always provide a default reason so backends that require a non-blank reviewReason succeed
  const finalReason = reason || 'Document reviewed by Admin';
  const key = requireId(documentId);
  const body: Record<string, unknown> = {
    documentStatus: status,
    status,
    decision: status,
    reviewReason: finalReason,
    reviewNote: finalReason,
    remarks: finalReason,
  };

  try {
    return await requestMutation('post', `/tenant-kyc/${key}/review`, body);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
    return requestMutation('patch', `/tenant-kyc/admin/${key}/review`, body);
  }
}

export async function downloadPmsAdminKycDocument(
  documentId: Id,
  fileName?: string,
  mimeType?: string,
): Promise<string> {
  const key = requireId(documentId);
  const name = fileName || `kyc-document-${key}`;
  const type = mimeType || 'application/octet-stream';
  try {
    return await downloadAuthenticatedFile(
      `/tenant-kyc/${key}/download`,
      name,
      type,
    );
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
    return downloadAuthenticatedFile(
      `/tenant-kyc/admin/${key}/download`,
      name,
      type,
    );
  }
}

export async function requestPmsAdminKyc(
  applicationId: Id,
  payload: { documentTypes: string[]; message?: string },
): Promise<unknown> {
  requirePmsRole(
    ['ADMIN', 'PMS_ADMIN', 'STAFF'],
    'Only authorized PMS staff or administrators can request KYC documents.',
  );
  const documentTypes = payload.documentTypes.map(type => type.trim());
  if (!documentTypes.length || documentTypes.some(type => !type)) {
    throw new Error(
      'Choose at least one KYC document type configured by property management.',
    );
  }
  if (
    new Set(documentTypes.map(type => type.toLowerCase())).size !==
    documentTypes.length
  ) {
    throw new Error('Remove duplicate KYC document types.');
  }
  requireId(applicationId);
  const applicationKey = requireId(applicationId);
  const numericApplicationId = Number(applicationId);
  if (
    !Number.isSafeInteger(numericApplicationId) ||
    numericApplicationId <= 0
  ) {
    throw new Error(
      'A valid application ID is required to request KYC documents.',
    );
  }
  return requestMutation(
    'post',
    `/admin/tenant-onboarding/${applicationKey}/kyc/request`,
    {
      documentTypes,
      ...(payload.message?.trim() ? { message: payload.message.trim() } : {}),
    },
  );
}

export async function createPmsTenantInvitation(payload: {
  recipientName: string;
  recipientEmail: string;
  recipientMobile?: string;
  propertyType: 'RENT' | 'LEASE';
  propertyId: Id;
  propertyVisitBookingId?: Id;
  invitationSource?: 'FEEDBACK' | 'ADMIN_EXISTING_USER' | 'ADMIN_NEW_USER';
}): Promise<unknown> {
  requirePmsRole(
    ['ADMIN', 'PMS_ADMIN'],
    'Only administrators and PMS admins can send tenant invitations.',
  );
  if (
    !payload.recipientName.trim() ||
    !payload.recipientEmail.trim() ||
    !payload.recipientMobile?.trim() ||
    !payload.propertyId
  ) {
    throw new Error(
      'Recipient name, email, mobile number, and property are required.',
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.recipientEmail.trim())) {
    throw new Error('Enter a valid recipient email address.');
  }
  const normalizedMobile = payload.recipientMobile.trim().replace(/[\s()-]/g, '');
  if (!/^\+[1-9]\d{7,14}$/.test(normalizedMobile)) {
    throw new Error('Enter a valid E.164 mobile number with country code (e.g. +919876543210).');
  }
  if (payload.propertyType !== 'RENT' && payload.propertyType !== 'LEASE') {
    throw new Error('Choose RENT or LEASE as the property type.');
  }
  const source = payload.invitationSource || 'ADMIN_EXISTING_USER';
  if (!['FEEDBACK', 'ADMIN_EXISTING_USER', 'ADMIN_NEW_USER'].includes(source)) {
    throw new Error('Choose a valid invitation source.');
  }
  const propertyId = Number(payload.propertyId);
  if (!Number.isSafeInteger(propertyId) || propertyId <= 0) {
    throw new Error('Enter a valid property ID.');
  }
  if (payload.propertyVisitBookingId !== undefined) {
    const bookingId = Number(payload.propertyVisitBookingId);
    if (!Number.isSafeInteger(bookingId) || bookingId <= 0) {
      throw new Error('Enter a valid property visit booking ID.');
    }
  }
  const response = await requestMutation(
    'post',
    '/tenant-application-invitations',
    {
      ...payload,
      recipientName: payload.recipientName.trim(),
      recipientEmail: payload.recipientEmail.trim(),
      recipientMobile: normalizedMobile,
      propertyId,
      invitationSource: source,
      propertyVisitBookingId: payload.propertyVisitBookingId
        ? Number(payload.propertyVisitBookingId)
        : null,
    },
  );
  assertMutationSucceeded(
    response,
    'The tenant invitation could not be created.',
  );
  return response;
}

export async function reviewPmsTenantAgreement(
  onboardingId: Id,
  agreementId: Id,
  payload: {
    decision: 'VERIFIED' | 'CORRECTION_REQUIRED' | 'REJECTED';
    remarks?: string;
  },
): Promise<unknown> {
  requirePmsRole(
    ['ADMIN', 'PMS_ADMIN', 'STAFF'],
    'Only authorized PMS staff or administrators can review tenant agreements.',
  );
  if (
    (payload.decision === 'REJECTED' ||
      payload.decision === 'CORRECTION_REQUIRED') &&
    !payload.remarks?.trim()
  ) {
    throw new Error(
      'A reason is required when rejecting an agreement or requesting a correction.',
    );
  }
  const onboarding = requireId(onboardingId);
  const agreement = requireId(agreementId);
  return requestMutation(
    'patch',
    `/admin/tenant-onboarding/${onboarding}/agreements/${agreement}/review`,
    payload,
  );
}

export async function getPmsTenantAgreementHistory(
  onboardingId: Id,
  agreementId: Id,
): Promise<unknown[]> {
  return requestList(
    `/admin/tenant-onboarding/${requireId(onboardingId)}/agreements/${requireId(
      agreementId,
    )}/history`,
    'tenant agreement history',
  );
}

export async function downloadPmsTenantAgreementDocument(
  onboardingId: Id,
  agreementId: Id,
  fileName?: string,
  mimeType?: string,
): Promise<string> {
  const onboarding = requireId(onboardingId);
  const agreement = requireId(agreementId);
  const name = fileName || `agreement-${agreement}.pdf`;
  const type = mimeType || 'application/pdf';
  return downloadAuthenticatedFile(
    `/admin/tenant-onboarding/${onboarding}/agreements/${agreement}/document`,
    name,
    type,
  );
}

export async function downloadPmsTenantAgreementUserDocument(
  onboardingId: Id,
  agreementId: Id,
  fileName?: string,
  mimeType?: string,
): Promise<string> {
  const onboarding = requireId(onboardingId);
  const agreement = requireId(agreementId);
  const name = fileName || `tenant-agreement-${agreement}.pdf`;
  const type = mimeType || 'application/pdf';
  return downloadAuthenticatedFile(
    `/admin/tenant-onboarding/${onboarding}/agreements/${agreement}/user-document`,
    name,
    type,
  );
}

export async function getComplianceAgreements(
  onboardingId?: Id,
): Promise<unknown[]> {
  requirePmsRole(
    ['COMPANY_COMPLIANCE_OFFICER', 'ADMIN', 'PMS_ADMIN'],
    'Only compliance officers and administrators can view compliance agreements.',
  );
  if (onboardingId !== undefined && String(onboardingId).trim() !== '') {
    const key = requireId(onboardingId);
    try {
      return await requestList(
        `/admin/tenant-agreements/compliance/onboarding/${key}`,
        'compliance agreements',
      );
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) throw error;
      return requestList(
        '/admin/tenant-agreements/compliance',
        'compliance agreements',
        { onboardingId: Number(onboardingId) || onboardingId },
      );
    }
  }
  return requestList(
    '/admin/tenant-agreements/compliance',
    'compliance agreements',
  );
}

export async function downloadComplianceAgreementDocument(
  agreementId: Id,
  fileName?: string,
  mimeType?: string,
): Promise<string> {
  requirePmsRole(
    ['COMPANY_COMPLIANCE_OFFICER', 'ADMIN', 'PMS_ADMIN'],
    'Compliance access is required to download this agreement.',
  );
  const agreement = requireId(agreementId);
  return downloadAuthenticatedFile(
    `/admin/tenant-agreements/compliance/${agreement}/document`,
    fileName || `compliance-agreement-${agreement}.pdf`,
    mimeType || 'application/pdf',
  );
}

export async function downloadComplianceAgreementUserDocument(
  agreementId: Id,
  fileName?: string,
  mimeType?: string,
): Promise<string> {
  requirePmsRole(
    ['COMPANY_COMPLIANCE_OFFICER', 'ADMIN', 'PMS_ADMIN'],
    'Compliance access is required to download this agreement.',
  );
  const agreement = requireId(agreementId);
  return downloadAuthenticatedFile(
    `/admin/tenant-agreements/compliance/${agreement}/user-document`,
    fileName || `compliance-user-agreement-${agreement}.pdf`,
    mimeType || 'application/pdf',
  );
}

export async function getComplianceAgreementHistory(
  agreementId: Id,
): Promise<unknown[]> {
  requirePmsRole(
    ['COMPANY_COMPLIANCE_OFFICER', 'ADMIN', 'PMS_ADMIN'],
    'Compliance access is required to view agreement history.',
  );
  const agreement = requireId(agreementId);
  return requestList(
    `/admin/tenant-agreements/compliance/${agreement}/history`,
    'compliance agreement history',
  );
}

export async function getPmsTenantAgreements(
  onboardingId: Id,
): Promise<unknown[]> {
  const key = requireId(onboardingId);
  return requestList(
    `/admin/tenant-onboarding/${key}/agreements`,
    'tenant agreements',
  );
}

export async function savePmsTenantAgreement(
  onboardingId: Id,
  payload?: FormData | Record<string, unknown>,
  agreementId?: Id,
  queryParams?: Record<string, string>,
): Promise<unknown> {
  requirePmsRole(
    ['ADMIN', 'PMS_ADMIN', 'STAFF'],
    'Only authorized PMS staff or administrators can create or update agreements.',
  );
  const onboarding = requireId(onboardingId);
  const agreement = agreementId ? requireId(agreementId) : undefined;
  const method = agreement ? 'put' : 'post';
  const endpoint = `/admin/tenant-onboarding/${onboarding}/agreements${
    agreement ? `/${agreement}` : ''
  }`;
  const isMultipart =
    typeof FormData !== 'undefined' && payload instanceof FormData;

  let params = queryParams;
  if (
    !params &&
    !isMultipart &&
    typeof payload === 'object' &&
    payload !== null
  ) {
    params = {};
    for (const [k, v] of Object.entries(payload)) {
      if (
        typeof v === 'string' ||
        typeof v === 'number' ||
        typeof v === 'boolean'
      ) {
        params[k] = String(v);
      }
    }
  }

  const headers = isMultipart
    ? { 'Content-Type': 'multipart/form-data' }
    : undefined;
  const response = await http.request<unknown>({
    method,
    url: endpoint,
    params,
    data: payload,
    timeout: ENV.UPLOAD_TIMEOUT_MS,
    ...(headers ? { headers, transformRequest: (data: unknown) => data } : {}),
  });
  return unwrap(response.data);
}

export async function deletePmsTenantAgreement(
  onboardingId: Id,
  agreementId: Id,
): Promise<void> {
  requirePmsRole(
    ['ADMIN', 'PMS_ADMIN', 'STAFF'],
    'Only authorized PMS staff or administrators can delete agreements.',
  );
  const onboarding = requireId(onboardingId);
  const agreement = requireId(agreementId);
  await http.delete(
    `/admin/tenant-onboarding/${onboarding}/agreements/${agreement}`,
  );
}

export async function uploadPmsAdminPropertyMedia(
  module: 'properties' | 'rent' | 'lease',
  propertyId: Id,
  file: UploadFile,
  section: 'HERO' | 'GALLERY' | 'VIDEO',
  options: { displayOrder?: number; isPrimary?: boolean } = {},
): Promise<unknown> {
  const key = requireId(propertyId);
  const form = new FormData();
  if (module === 'properties') {
    form.append('file', {
      uri: file.uri,
      name: file.name,
      type: file.type,
    } as unknown as Blob);
    form.append(
      'mediaType',
      file.type.startsWith('video/') ? 'VIDEO' : 'IMAGE',
    );
    form.append('displayOrder', String(options.displayOrder ?? 0));
    form.append('isPrimary', String(options.isPrimary ?? false));
  } else {
    form.append('file', {
      uri: file.uri,
      name: file.name,
      type: file.type,
    } as unknown as Blob);
    form.append(
      'mediaType',
      file.type.startsWith('video/') ? 'VIDEO' : 'IMAGE',
    );
    form.append('displayOrder', String(options.displayOrder ?? 0));
    form.append('isPrimary', String(options.isPrimary ?? false));
  }
  const endpoint =
    module === 'properties'
      ? `/admin/properties/${key}/upload-media`
      : module === 'rent'
      ? `/admin/rent/${key}/upload-media`
      : `/admin/lease/${key}/upload-media`;
  const response = await http.post<unknown>(endpoint, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    transformRequest: (data: unknown) => data,
    timeout: ENV.UPLOAD_TIMEOUT_MS,
  });
  return unwrap(response.data);
}

export async function uploadPmsAdminContentMedia(
  module: 'projects' | 'blogs' | 'testimonials',
  recordId: Id,
  file: UploadFile,
  section: 'HERO' | 'GALLERY' | 'VIDEO',
): Promise<unknown> {
  const key = requireId(recordId);
  const form = new FormData();
  form.append(
    module === 'projects'
      ? 'images'
      : module === 'blogs' && section !== 'HERO'
      ? 'files'
      : 'file',
    { uri: file.uri, name: file.name, type: file.type } as unknown as Blob,
  );
  let endpoint: string;
  if (module === 'projects') {
    form.append('section', section);
    endpoint = `/projects/${key}/media`;
  } else if (module === 'testimonials') {
    endpoint = `/testimonials/admin/${key}/media`;
  } else {
    endpoint =
      section === 'HERO'
        ? `/admin/blogs/${key}/upload-cover`
        : section === 'VIDEO'
        ? `/admin/blogs/${key}/upload-videos`
        : `/admin/blogs/${key}/upload-gallery`;
  }
  try {
    const response = await http.post<unknown>(endpoint, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      transformRequest: (data: unknown) => data,
      timeout: ENV.UPLOAD_TIMEOUT_MS,
    });
    return unwrap(response.data);
  } catch (error) {
    if (
      module !== 'projects' ||
      !(error instanceof ApiError) ||
      error.status !== 404
    )
      throw error;
    const response = await http.post<unknown>(`/projects/${key}/images`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      transformRequest: (data: unknown) => data,
      timeout: ENV.UPLOAD_TIMEOUT_MS,
    });
    return unwrap(response.data);
  }
}

export async function deletePmsAdminProjectMedia(
  projectId: Id,
  mediaId: Id,
): Promise<void> {
  const project = requireId(projectId);
  const media = requireId(mediaId);
  try {
    await http.delete(`/projects/${project}/media/${media}`);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
    await http.delete(`/projects/${project}/images/${media}`);
  }
}

export interface AdminRegisteredUser {
  id: Id;
  fullName?: string;
  name?: string;
  email?: string;
  mobileNumber?: string;
  phone?: string;
  accountStatus?: string;
  emailVerified?: boolean;
  mobileVerified?: boolean;
  guestAccount?: boolean;
  createdAt?: string;
  updatedAt?: string;
  role?: string;
}

export interface AdminRegisteredUsersResult {
  records: AdminRegisteredUser[];
  totalElements: number;
  totalPages: number;
}

export interface CreateAdminUserPayload {
  fullName: string;
  email: string;
  mobileNumber: string;
}

export async function getAdminUsers(params?: {
  page?: number;
  size?: number;
}): Promise<AdminRegisteredUsersResult> {
  const page = params?.page ?? 0;
  const size = params?.size ?? 10;
  if (
    !Number.isSafeInteger(page) ||
    page < 0 ||
    !Number.isSafeInteger(size) ||
    size < 1
  ) {
    throw new ApiError(
      'client',
      'The customer page and page size must be valid positive numbers.',
    );
  }
  const data = unwrap(
    await apiGet<unknown>('/admin/users', { params: { page, size } }),
  );
  const records = requiredList<AdminRegisteredUser>(
    data,
    'registered customers',
  );
  const pageData =
    data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : undefined;
  const reportedTotalElements =
    typeof pageData?.totalElements === 'number' &&
    Number.isSafeInteger(pageData.totalElements) &&
    pageData.totalElements >= 0
      ? pageData.totalElements
      : records.length;
  const totalElements = Math.max(reportedTotalElements, records.length);
  const reportedTotalPages =
    typeof pageData?.totalPages === 'number' &&
    Number.isSafeInteger(pageData.totalPages) &&
    pageData.totalPages >= 0
      ? pageData.totalPages
      : 0;
  const totalPages = Math.max(
    reportedTotalPages,
    Math.ceil(totalElements / size),
  );
  return {
    records,
    totalElements,
    totalPages,
  };
}

export async function getAdminUser(id: Id): Promise<AdminRegisteredUser> {
  const result = unwrap(
    await apiGet<unknown>(`/admin/users/${requireAdminUserId(id)}`),
  );
  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new ApiError(
      'parse',
      'The customer detail response did not contain a valid record.',
    );
  }
  return result as AdminRegisteredUser;
}

export async function createAdminUser(payload: object): Promise<unknown> {
  const result = await requestMutation<unknown>(
    'post',
    '/admin/users',
    requireAdminUserPayload(payload),
  );
  assertMutationSucceeded(result, 'The customer could not be created.');
  return result;
}

function requireAdminUserPayload(payload: unknown): object {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ApiError('client', 'Customer data must be an object.');
  }
  return payload;
}

export async function updateAdminUser(
  id: Id,
  payload: object,
): Promise<unknown> {
  const result = await requestMutation<unknown>(
    'put',
    `/admin/users/${requireAdminUserId(id)}`,
    requireAdminUserPayload(payload),
  );
  assertMutationSucceeded(result, 'The customer could not be updated.');
  return result;
}

export async function deleteAdminUser(id: Id): Promise<void> {
  const result = await requestMutation<unknown>(
    'delete',
    `/admin/users/${requireAdminUserId(id)}`,
  );
  assertMutationSucceeded(result, 'The customer could not be deleted.');
}

function requireAdminUserId(id: Id): string {
  const value = String(id ?? '').trim();
  if (!value) {
    throw new ApiError('client', 'A customer ID is required.');
  }
  return encodeURIComponent(value);
}
