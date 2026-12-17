import { apiGet } from './client';
import { sessionStore } from './auth';
import { ApiError } from './errors';
import { getPmsAdminRecords } from './pmsAdmin';
import { publicCache } from '../utils/cache';
import { normalizeUserRole } from '../utils/pmsAccess';

export type DashboardRecords = Record<string, unknown>[];

export interface DashboardData {
  projects: DashboardRecords | null;
  properties: DashboardRecords | null;
  rentalProperties: DashboardRecords | null;
  leaseProperties: DashboardRecords | null;
  materials: DashboardRecords | null;
  leads: DashboardRecords | null;
  enquiries: DashboardRecords | null;
  followups: DashboardRecords | null;
  visits: DashboardRecords | null;
  invitations: DashboardRecords | null;
  applications: DashboardRecords | null;
  onboardingRecords: DashboardRecords | null;
  tenants: unknown | null;
  errors: string[];
}

function readList(value: unknown, label: string): DashboardRecords {
  let result = value;
  for (let depth = 0; depth < 3; depth += 1) {
    if (!result || typeof result !== 'object' || Array.isArray(result) || !('data' in result)) break;
    result = (result as Record<string, unknown>).data;
  }
  if (Array.isArray(result)) return result.filter(
    (item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item),
  );
  if (result && typeof result === 'object') {
    const record = result as Record<string, unknown>;
    const list = record.content ?? record.items ?? record.records ?? record.properties ??
      record.interests ?? record.followups ?? record.visits ?? record.bookings ??
      record.materials ?? record.invitations ?? record.applications ?? record.onboardingRecords;
    if (Array.isArray(list)) return readList(list, label);
  }
  throw new ApiError('parse', `The ${label} response did not contain a valid list.`);
}

async function getTenantOnboardingSummary(): Promise<unknown> {
  try {
    return await apiGet<unknown>('/admin/tenant-onboarding/summary');
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return apiGet<unknown>('/tenant-onboarding/admin/summary');
    }
    throw error;
  }
}

async function capture<T>(
  label: string,
  request: () => Promise<T>,
  assign: (value: T) => void,
  data: DashboardData,
  onProgress?: (data: DashboardData) => void,
): Promise<void> {
  try {
    assign(await request());
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      onProgress?.({ ...data, errors: [...data.errors] });
      return;
    }
    data.errors.push(`${label}: ${error instanceof Error ? error.message : 'Unable to load this section.'}`);
  }
  onProgress?.({ ...data, errors: [...data.errors] });
}

export function createEmptyDashboardData(): DashboardData {
  return {
    projects: null,
    properties: null,
    rentalProperties: null,
    leaseProperties: null,
    materials: null,
    leads: null,
    enquiries: null,
    followups: null,
    visits: null,
    invitations: null,
    applications: null,
    onboardingRecords: null,
    tenants: null,
    errors: [],
  };
}

export async function getAdminDashboardData(
  onProgress?: (data: DashboardData) => void,
  force = false,
): Promise<DashboardData> {
  const cacheKey = 'admin_dashboard_data';
  if (!force) {
    const cached = publicCache.get<DashboardData>(cacheKey);
    if (cached?.data) {
      onProgress?.(cached.data);
      return cached.data;
    }
  }

  const data = createEmptyDashboardData();
  await Promise.all([
    capture('Properties', () => getPmsAdminRecords('properties'), value => { data.properties = value; }, data, onProgress),
    capture('Rental properties', () => getPmsAdminRecords('rent'), value => { data.rentalProperties = value; }, data, onProgress),
    capture('Lease properties', () => getPmsAdminRecords('lease'), value => { data.leaseProperties = value; }, data, onProgress),
    capture('Leads', () => getPmsAdminRecords('interests'), value => { data.leads = value; }, data, onProgress),
    capture('Enquiries', () => getPmsAdminRecords('enquiries'), value => { data.enquiries = value; }, data, onProgress),
    capture('Visits', () => getPmsAdminRecords('visits'), value => { data.visits = value; }, data, onProgress),
    capture('Invitations', () => getPmsAdminRecords('invitations'), value => { data.invitations = value; }, data, onProgress),
    capture('Applications', () => getPmsAdminRecords('applications'), value => { data.applications = value; }, data, onProgress),
    capture('Onboarding records', () => getPmsAdminRecords('onboarding'), value => { data.onboardingRecords = value; }, data, onProgress),
    capture(
      'Tenant onboarding',
      () => getTenantOnboardingSummary(),
      value => { data.tenants = value; },
      data,
      onProgress,
    ),
  ]);
  publicCache.set(cacheKey, data, 60 * 1000);
  return data;
}

export async function getStaffDashboardData(
  onProgress?: (data: DashboardData) => void,
  force = false,
): Promise<DashboardData> {
  const user = sessionStore.getUser();
  const role = normalizeUserRole(user);
  const cacheKey = `staff_dashboard_data_${role || 'STAFF'}`;
  if (!force) {
    const cached = publicCache.get<DashboardData>(cacheKey);
    if (cached?.data) {
      onProgress?.(cached.data);
      return cached.data;
    }
  }

  const data = createEmptyDashboardData();
  const isAgent = role === 'COMPANY_REAL_ESTATE_AGENT';
  const isCompliance = role === 'COMPANY_COMPLIANCE_OFFICER';
  const canLoadFollowups = !isAgent && !isCompliance;
  const canLoadVisits =
    role === 'ADMIN' ||
    role === 'PMS_ADMIN' ||
    role === 'STAFF' ||
    isCompliance;

  const tasks: Promise<void>[] = [];

  if (canLoadFollowups) {
    tasks.push(
      capture(
        'Assigned follow-ups',
        getStaffFollowups,
        value => {
          data.followups = value;
          data.leads = value;
        },
        data,
        onProgress,
      ),
    );
  }

  if (canLoadVisits) {
    tasks.push(
      capture(
        'Property visits',
        getStaffVisits,
        value => { data.visits = value; },
        data,
        onProgress,
      ),
    );
  }

  if (isAgent) {
    tasks.push(
      capture(
        'Rental properties',
        () => getPmsAdminRecords('rent', { role }),
        value => { data.rentalProperties = value; },
        data,
        onProgress,
      ),
      capture(
        'Lease properties',
        () => getPmsAdminRecords('lease', { role }),
        value => { data.leaseProperties = value; },
        data,
        onProgress,
      ),
      capture(
        'Enquiries',
        () => getPmsAdminRecords('enquiries', { role }),
        value => { data.enquiries = value; },
        data,
        onProgress,
      ),
    );
  }

  await Promise.all(tasks);
  publicCache.set(cacheKey, data, 60 * 1000);
  return data;
}

async function fetchAdminAllFollowups(currentUserId?: string | number): Promise<DashboardRecords> {
  const all = readList(
    await apiGet<unknown>('/property-interests/admin/all'),
    'assigned follow-ups',
  );
  if (currentUserId !== undefined && currentUserId !== null && currentUserId !== '') {
    const mine = all.filter(
      item =>
        item.assignedStaffId !== undefined &&
        item.assignedStaffId !== null &&
        String(item.assignedStaffId) === String(currentUserId),
    );
    if (mine.length > 0) return mine;
  }
  return all;
}

export async function getStaffFollowups(): Promise<DashboardRecords> {
  const user = sessionStore.getUser();
  const role = normalizeUserRole(user);
  const canUseMyFollowups = role === 'STAFF' || role === 'PMS_ADMIN';

  if (!canUseMyFollowups) {
    return fetchAdminAllFollowups(user?.id);
  }

  try {
    return readList(
      await apiGet<unknown>('/property-interests/my-followups'),
      'assigned follow-ups',
    );
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      return fetchAdminAllFollowups(user?.id);
    }
    throw error;
  }
}

export async function getStaffVisits(): Promise<DashboardRecords> {
  return readList(await apiGet<unknown>('/property-visits'), 'property visits');
}

export function getStatus(record: Record<string, unknown>): string {
  return String(
    record.status ?? record.projectStatus ?? record.propertyStatus ?? record.visitStatus ??
    record.leadStatus ?? record.invitationStatus ?? record.applicationStatus ?? '',
  ).toUpperCase();
}

export function countByStatus(records: DashboardRecords | null, statuses: string[]): number | null {
  if (!records) return null;
  if (records.length && !records.some(record => getStatus(record))) return null;
  const keys = new Set(statuses.map(status => status.toUpperCase()));
  return records.filter(record => keys.has(getStatus(record))).length;
}

export function readSummaryCount(value: unknown, keys: string[]): number | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  let record = value as Record<string, unknown>;
  for (let depth = 0; depth < 2; depth += 1) {
    const nested = record.data ?? record.summary;
    if (!nested || typeof nested !== 'object' || Array.isArray(nested)) break;
    record = nested as Record<string, unknown>;
  }
  for (const key of keys) {
    const candidate = record[key];
    const count = typeof candidate === 'number' ? candidate : Number(candidate);
    if (candidate !== undefined && candidate !== null && Number.isFinite(count) && count >= 0) {
      return Math.floor(count);
    }
  }
  return null;
}
