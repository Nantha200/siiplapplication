import { apiGet, http } from './client';
import { ApiError } from './errors';
import { getPmsAdminRecords, runPmsAdminAction, type PmsAdminAction } from './pmsAdmin';
import { sessionStore } from './auth';
import type { Id } from '../types/api';

export type PropertyVisitRecord = Record<string, unknown>;
export type VisitAction = 'confirm' | 'reschedule' | 'complete' | 'cancel';

export interface PropertyVisitPage {
  items: PropertyVisitRecord[];
  page: number;
  size: number;
  totalElements: number | null;
  totalPages: number | null;
  isPaged: boolean;
}

export interface PropertyVisitCounts {
  total: number | null;
  requested: number | null;
  confirmed: number | null;
  rescheduled: number | null;
  completed: number | null;
  cancelled: number | null;
  errors: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function unwrap(value: unknown): unknown {
  let result = value;
  for (let depth = 0; depth < 4; depth += 1) {
    if (!isRecord(result) || !('data' in result)) break;
    result = result.data;
  }
  return result;
}

function finiteCount(value: unknown): number | null {
  const count = typeof value === 'number' ? value : Number(value);
  return Number.isSafeInteger(count) && count >= 0 ? count : null;
}

function getPageItems(value: unknown): {
  items: PropertyVisitRecord[];
  envelope?: Record<string, unknown>;
} {
  const result = unwrap(value);
  if (Array.isArray(result)) {
    return {
      items: result.filter(isRecord),
    };
  }
  if (!isRecord(result)) {
    throw new ApiError('parse', 'The property visits response did not contain a valid list.');
  }

  const list = result.content ?? result.items ?? result.records ?? result.visits ?? result.bookings;
  if (!Array.isArray(list)) {
    throw new ApiError('parse', 'The property visits response did not contain a valid list.');
  }
  return { items: list.filter(isRecord), envelope: result };
}

export async function getPropertyVisitPage(
  page = 0,
  size = 20,
  status?: string,
): Promise<PropertyVisitPage> {
  if (!Number.isSafeInteger(page) || page < 0 || !Number.isSafeInteger(size) || size < 1) {
    throw new ApiError('client', 'The visit page and page size must be valid positive numbers.');
  }
  const normalizedStatus = status?.trim().toUpperCase();
  if (normalizedStatus && !['REQUESTED', 'PENDING', 'CONFIRMED', 'RESCHEDULED', 'COMPLETED', 'CANCELLED'].includes(normalizedStatus)) {
    throw new ApiError('client', 'Choose a valid property visit status.');
  }
  const initialResponse = await apiGet<unknown>('/property-visits');
  let { items, envelope } = getPageItems(initialResponse);
  const hasServerPagination = Boolean(
    envelope && (
      envelope.totalElements !== undefined ||
      envelope.totalPages !== undefined ||
      envelope.number !== undefined ||
      envelope.size !== undefined
    ),
  );

  if (hasServerPagination && page > 0) {
    const pageResponse = await apiGet<unknown>('/property-visits', {
      params: {
        page,
        size,
        ...(normalizedStatus ? { status: normalizedStatus } : {}),
      },
    });
    ({ items, envelope } = getPageItems(pageResponse));
  } else if (!hasServerPagination) {
    const totalElements = items.length;
    return {
      items: items.slice(page * size, (page + 1) * size),
      page,
      size,
      totalElements,
      totalPages: Math.ceil(totalElements / size),
      isPaged: true,
    };
  }

  const responsePage = finiteCount(envelope?.number) ?? page;
  const responseSize = finiteCount(envelope?.size) ?? size;
  const totalElements = finiteCount(envelope?.totalElements);
  const totalPages = finiteCount(envelope?.totalPages);
  return {
    items,
    page: responsePage,
    size: responseSize,
    totalElements,
    totalPages,
    isPaged: Boolean(envelope && (
      envelope.totalElements !== undefined || envelope.totalPages !== undefined ||
      envelope.number !== undefined || envelope.size !== undefined
    )),
  };
}

export async function getPropertyVisitCounts(): Promise<PropertyVisitCounts> {
  const norm = (r: PropertyVisitRecord) =>
    String(r.status ?? r.visitStatus ?? '').toUpperCase().replace(/[\s-]+/g, '_');

  try {
    const visits = await getPmsAdminRecords<PropertyVisitRecord>('visits');
    const records = Array.isArray(visits) ? visits : [];

    return {
      total: records.length,
      requested: records.filter(r => ['PENDING', 'REQUESTED'].includes(norm(r))).length,
      confirmed: records.filter(r => norm(r) === 'CONFIRMED').length,
      rescheduled: records.filter(r => norm(r) === 'RESCHEDULED').length,
      completed: records.filter(r => norm(r) === 'COMPLETED').length,
      cancelled: records.filter(r => ['CANCELLED', 'REJECTED'].includes(norm(r))).length,
      errors: [],
    };
  } catch (error) {
    try {
      const page = await getPropertyVisitPage(0, 200);
      const records = page.items;
      return {
        total: page.totalElements ?? records.length,
        requested: records.filter(r => ['PENDING', 'REQUESTED'].includes(norm(r))).length,
        confirmed: records.filter(r => norm(r) === 'CONFIRMED').length,
        rescheduled: records.filter(r => norm(r) === 'RESCHEDULED').length,
        completed: records.filter(r => norm(r) === 'COMPLETED').length,
        cancelled: records.filter(r => ['CANCELLED', 'REJECTED'].includes(norm(r))).length,
        errors: [],
      };
    } catch {
      return {
        total: null,
        requested: null,
        confirmed: null,
        rescheduled: null,
        completed: null,
        cancelled: null,
        errors: [error instanceof Error ? error.message : 'Unable to load visit counts.'],
      };
    }
  }
}

export async function getPropertyVisitDetail(bookingId: Id): Promise<PropertyVisitRecord> {
  const id = String(bookingId).trim();
  if (!id) throw new ApiError('client', 'A visit booking ID is required.');
  const result = unwrap(await apiGet<unknown>(`/property-visits/${encodeURIComponent(id)}`));
  if (isRecord(result) && isRecord(result.visit)) return result.visit;
  if (!isRecord(result)) {
    throw new ApiError('parse', 'The property visit detail response did not contain a valid visit.');
  }
  return result;
}

export async function runPropertyVisitAction(
  bookingId: Id,
  action: Extract<PmsAdminAction, 'confirm' | 'reschedule' | 'complete' | 'cancel'>,
  payload?: Record<string, unknown>,
): Promise<unknown> {
  return runPmsAdminAction('visits', bookingId, action, payload);
}

export async function generatePropertyVisitFeedbackToken(bookingId: Id): Promise<unknown> {
  const id = String(bookingId).trim();
  if (!id) throw new ApiError('client', 'A visit booking ID is required.');
  const response = await http.post<unknown>(
    `/property-visits/${encodeURIComponent(id)}/feedback-link/rotate`,
  );
  return unwrap(response.data);
}

export function buildPropertyVisitFeedbackLink(
  response: unknown,
  publicAppOrigin: string | null = null,
): string | null {
  let value = response;
  for (let depth = 0; depth < 4; depth += 1) {
    if (!isRecord(value) || !('data' in value)) break;
    value = value.data;
  }

  const relativeCandidate = isRecord(value) && typeof value.relativeUrl === 'string'
    ? value.relativeUrl.trim()
    : '';
  const candidate = typeof value === 'string'
    ? value.trim()
    : isRecord(value)
      ? String(value.feedbackLink ?? value.feedbackUrl ?? value.url ?? value.link ?? relativeCandidate).trim()
      : '';
  if (/^https?:\/\/[^\s]+$/i.test(candidate)) return candidate;

  const origin = publicAppOrigin?.trim().replace(/\/+$/, '');
  if (!origin || !/^https?:\/\/[^/\s?#]+$/i.test(origin)) return null;

  if (candidate && !/^[a-z][a-z\d+.-]*:/i.test(candidate) &&
    !candidate.startsWith('//') &&
    (candidate.startsWith('/') || relativeCandidate === candidate ||
      /^visit-feedback(?:\/|[?#]|$)/i.test(candidate))) {
    return `${origin}/${candidate.replace(/^\/+/, '')}`;
  }

  const token = isRecord(value)
    ? value.token ?? value.feedbackToken
    : candidate && /^[A-Za-z0-9._~-]+$/.test(candidate) ? candidate : undefined;
  if (typeof token === 'string' && token.trim()) {
    return `${origin}/visit-feedback/${encodeURIComponent(token.trim())}`;
  }
  return null;
}

export async function getPmsAdminPropertyVisitFeedback(token: string): Promise<PropertyVisitRecord> {
  const cleanToken = token.trim();
  if (!cleanToken) throw new ApiError('client', 'A feedback token is required.');
  const role = sessionStore.getUser()?.role;
  if (role !== 'ADMIN' && role !== 'STAFF') {
    throw new ApiError('client', 'An administrator or staff account is required to view visit feedback.', 403);
  }
  const result = unwrap(await apiGet<unknown>(
    `/property-visit-feedback/${encodeURIComponent(cleanToken)}`,
  ));
  if (!isRecord(result)) {
    throw new ApiError('parse', 'The property visit feedback response did not contain valid feedback.');
  }
  return result;
}

export function isValidVisitDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function isValidVisitTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function isValidVisitTimeRange(value: string): boolean {
  const match = /^((?:[01]\d|2[0-3]):[0-5]\d)-((?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
  if (!match) return false;
  return match[1] < match[2];
}

export function canTransitionVisit(status: string, action: VisitAction): boolean {
  const normalized = status.toUpperCase().replace(/[\s-]+/g, '_');
  if (['COMPLETED', 'CANCELLED', 'REJECTED'].includes(normalized)) {
    return false;
  }
  if (action === 'confirm') {
    return [
      'PENDING',
      'REQUESTED',
      'RESCHEDULED',
      'RESCHEDULE_REQUESTED',
      'BOOKED',
      'SCHEDULED',
      'OPEN',
    ].includes(normalized);
  }
  if (action === 'reschedule') {
    return true;
  }
  if (action === 'complete') {
    return true;
  }
  if (action === 'cancel') {
    return true;
  }
  return true;
}

export function isVisitAssignedToStaff(
  visit: PropertyVisitRecord,
  staffId: number | string | undefined,
): boolean {
  const assignedStaff = isRecord(visit.assignedStaff)
    ? visit.assignedStaff
    : isRecord(visit.staff) ? visit.staff : undefined;
  const assignedId = visit.assignedStaffId ?? visit.staffId ?? assignedStaff?.id;
  if (assignedId === undefined || staffId === undefined) return true;
  return String(assignedId) === String(staffId);
}
