import { apiGet, http } from './client';
import { ApiError } from './errors';
import type { Id } from '../types/api';

export type CustomerActivityTab = 'PROPERTY_VIEWING' | 'SEARCH' | 'VISIT_MODAL';

export interface CustomerActivity {
  id: Id;
  customerId?: Id;
  customerName?: string;
  customerEmail?: string;
  customerMobile?: string;
  accountStatus?: string;
  live?: boolean | string;
  acknowledged?: boolean | string;
  acknowledgedAt?: string | null;
  startedAt?: string;
  firstViewedAt?: string;
  lastActivityAt?: string;
  lastViewedAt?: string;
  lastHeartbeatAt?: string;
  propertyId?: Id;
  propertyTitle?: string;
  propertyType?: string;
  city?: string;
  area?: string;
  location?: string;
  searchLocation?: string;
  filtersJson?: string;
  bookingId?: Id;
  selectedVisitDate?: string;
  selectedTimeSlot?: string;
  durationSeconds?: number;
  viewDurationSeconds?: number;
  searchType?: string;
  listingType?: string;
  criteria?: Record<string, unknown>;
  modalType?: string;
  eventType?: string;
  eventDetails?: Record<string, unknown>;
  endedAt?: string;
  [key: string]: unknown;
}

export interface CustomerActivityEvent {
  id?: Id;
  eventType?: string;
  createdAt?: string;
  fieldName?: string;
  oldValue?: unknown;
  newValue?: unknown;
  eventDetails?: string;
}

export interface CustomerActivityPage {
  records: CustomerActivity[];
  totalElements: number;
}

function unwrapData(value: unknown): unknown {
  let result = value;
  for (let depth = 0; depth < 3; depth += 1) {
    if (!result || typeof result !== 'object' || Array.isArray(result)) break;
    const record = result as Record<string, unknown>;
    if (!('data' in record)) break;
    result = record.data;
  }
  return result;
}

function parseRecords<T>(value: unknown, label: string): T[] {
  const result = unwrapData(value);
  if (Array.isArray(result)) return result as T[];
  if (result && typeof result === 'object') {
    const record = result as Record<string, unknown>;
    const rows =
      record.content ?? record.records ?? record.items ?? record.events;
    if (Array.isArray(rows)) return rows as T[];
  }
  throw new ApiError(
    'parse',
    `The ${label} response did not contain a valid list.`,
  );
}

function parseCount(value: unknown): number {
  const result = unwrapData(value);
  const rawCount =
    typeof result === 'number'
      ? result
      : result && typeof result === 'object'
      ? (result as Record<string, unknown>).count ??
        (result as Record<string, unknown>).total
      : undefined;
  const count = typeof rawCount === 'number' ? rawCount : Number(rawCount);
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new ApiError(
      'parse',
      'The unacknowledged activity count was invalid.',
    );
  }
  return count;
}

function requiredId(id: Id): string {
  const value = String(id).trim();
  if (!value) throw new ApiError('client', 'An activity ID is required.');
  return encodeURIComponent(value);
}

export interface StartSessionResponse {
  id: Id;
  [key: string]: unknown;
}

function unwrapSessionId(value: unknown): Id {
  let result = value;
  for (let depth = 0; depth < 4; depth += 1) {
    if (!result || typeof result !== 'object' || Array.isArray(result)) break;
    const record = result as Record<string, unknown>;
    if ('id' in record && record.id != null) return record.id as Id;
    if ('data' in record) {
      result = record.data;
      continue;
    }
    break;
  }
  throw new ApiError('parse', 'The activity session response did not contain an ID.');
}

async function postActivity<T = unknown>(
  endpoint: string,
  body?: T,
): Promise<unknown> {
  return (await http.post<unknown>(endpoint, body)).data;
}

export async function startCustomerSearch(payload: Record<string, unknown> = {}): Promise<Id> {
  const response = await postActivity('/customer-activities/search/start', payload);
  return unwrapSessionId(response);
}

export async function updateCustomerSearch(
  id: Id,
  payload: Record<string, unknown>,
): Promise<unknown> {
  return (await http.patch<unknown>(
    `/customer-activities/search/${requiredId(id)}`,
    payload,
  )).data;
}

export async function submitCustomerSearch(
  id: Id,
  payload: Record<string, unknown> = {},
): Promise<unknown> {
  return postActivity(
    `/customer-activities/search/${requiredId(id)}/submit`,
    payload,
  );
}

export async function heartbeatCustomerSearch(
  id: Id,
  payload: Record<string, unknown> = {},
): Promise<unknown> {
  return postActivity(
    `/customer-activities/search/${requiredId(id)}/heartbeat`,
    payload,
  );
}

export async function endCustomerSearch(
  id: Id,
  payload: Record<string, unknown> = {},
): Promise<unknown> {
  return postActivity(
    `/customer-activities/search/${requiredId(id)}/end`,
    payload,
  );
}

export async function startVisitModal(payload: Record<string, unknown> = {}): Promise<Id> {
  const response = await postActivity('/customer-activities/visit-modal/start', payload);
  return unwrapSessionId(response);
}

export async function recordVisitModalEvent(
  id: Id,
  payload: Record<string, unknown>,
): Promise<unknown> {
  return postActivity(
    `/customer-activities/visit-modal/${requiredId(id)}/events`,
    payload,
  );
}

export async function heartbeatVisitModal(
  id: Id,
  payload: Record<string, unknown> = {},
): Promise<unknown> {
  return postActivity(
    `/customer-activities/visit-modal/${requiredId(id)}/heartbeat`,
    payload,
  );
}

export async function startPropertyViewActivity(
  payload: Record<string, unknown>,
): Promise<Id> {
  const response = await postActivity('/property-view-activities/start', payload);
  return unwrapSessionId(response);
}

export async function heartbeatPropertyViewActivity(
  sessionId: Id,
  payload: Record<string, unknown> = {},
): Promise<unknown> {
  return postActivity(
    `/property-view-activities/${requiredId(sessionId)}/heartbeat`,
    payload,
  );
}

export async function endPropertyViewActivity(
  sessionId: Id,
  payload: Record<string, unknown> = {},
): Promise<unknown> {
  return postActivity(
    `/property-view-activities/${requiredId(sessionId)}/end`,
    payload,
  );
}

export async function getCustomerActivityPage(
  tab: CustomerActivityTab,
  page = 0,
  size = 20,
): Promise<CustomerActivityPage> {
  if (
    !Number.isSafeInteger(page) ||
    page < 0 ||
    !Number.isSafeInteger(size) ||
    size < 1
  ) {
    throw new ApiError(
      'client',
      'Activity page and page size must be valid positive numbers.',
    );
  }
  const response =
    tab === 'PROPERTY_VIEWING'
      ? await apiGet<unknown>('/property-view-activities/admin', {
          params: { page, size },
        })
      : await apiGet<unknown>('/customer-activities/admin', {
          params: { activityType: tab, page, size },
        });
  const result = unwrapData(response);
  const records = parseRecords<CustomerActivity>(result, 'customer activities');
  const pageData =
    result && typeof result === 'object' && !Array.isArray(result)
      ? (result as Record<string, unknown>)
      : undefined;
  return {
    records,
    totalElements:
      typeof pageData?.totalElements === 'number'
        ? pageData.totalElements
        : records.length,
  };
}

export async function getCustomerActivityUnacknowledgedCount(
  tab: CustomerActivityTab,
): Promise<number> {
  const path =
    tab === 'PROPERTY_VIEWING'
      ? '/property-view-activities/admin/unacknowledged-count'
      : '/customer-activities/admin/unacknowledged-count';
  return parseCount(await apiGet<unknown>(path));
}

export async function getCustomerActivityEvents(
  id: Id,
): Promise<CustomerActivityEvent[]> {
  const events = await apiGet<unknown>(
    `/customer-activities/admin/${requiredId(id)}/events`,
  );
  return parseRecords<CustomerActivityEvent>(events, 'activity events');
}

export async function acknowledgeCustomerActivity(
  tab: CustomerActivityTab,
  id: Id,
): Promise<void> {
  const endpoint =
    tab === 'PROPERTY_VIEWING'
      ? `/property-view-activities/admin/${requiredId(id)}/acknowledge`
      : `/customer-activities/admin/${requiredId(id)}/acknowledge`;
  await http.patch(endpoint);
}
