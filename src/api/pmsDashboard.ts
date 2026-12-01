import { apiGet } from './client';
import { ApiError } from './errors';
import { getPmsAdminRecords } from './pmsAdmin';
import { publicCache } from '../utils/cache';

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
  const cacheKey = 'staff_dashboard_data';
  if (!force) {
    const cached = publicCache.get<DashboardData>(cacheKey);
    if (cached?.data) {
      onProgress?.(cached.data);
      return cached.data;
    }
  }

  const data = createEmptyDashboardData();
  await Promise.all([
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
    capture(
      'Property visits',
      getStaffVisits,
      value => { data.visits = value; },
      data,
      onProgress,
    ),
  ]);
  publicCache.set(cacheKey, data, 60 * 1000);
  return data;
}

export async function getStaffFollowups(): Promise<DashboardRecords> {
  return readList(await apiGet<unknown>('/property-interests/my-followups'), 'assigned follow-ups');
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
