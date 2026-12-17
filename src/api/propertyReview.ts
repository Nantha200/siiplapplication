import { http } from './client';
import { ApiError } from './errors';
import { sessionStore } from './auth';
import type { Id } from '../types/api';

export type ReviewPropertyType = 'RENT' | 'LEASE';
export type PropertyReviewAction = 'VERIFIED' | 'CHANGE_REQUESTED';
export type MediaReviewAction = 'APPROVED' | 'REPLACE_REQUESTED';

export interface PropertyReviewMedia extends Record<string, unknown> {
  id?: Id;
  mediaId?: Id;
  fileName?: string;
  fileUrl?: string;
  mediaUrl?: string;
  url?: string;
  path?: string;
  mediaType?: string;
  reviewStatus?: string;
  reviewNote?: string;
}

export interface PropertyReviewRecord extends Record<string, unknown> {
  id?: Id;
  propertyId?: Id;
  propertyType?: string;
  listingType?: string;
  title?: string;
  propertyTitle?: string;
  media?: PropertyReviewMedia[];
  propertyMedia?: PropertyReviewMedia[];
}

export interface PropertyReviewHistoryEntry extends Record<string, unknown> {
  id?: Id;
  actionType?: string;
  note?: string;
  mediaId?: Id | null;
  actionBy?: string;
  actionByRole?: string;
  createdAt?: string;
}

export interface PropertyMediaReviewInput {
  mediaId: Id;
  action: MediaReviewAction;
  note?: string;
}

function requireId(id: Id): string {
  const key = String(id).trim();
  if (!key || key === '0' || key === 'null' || key === 'undefined') {
    throw new ApiError('client', 'A valid property and media ID is required.');
  }
  return encodeURIComponent(key);
}

function listFromResponse<T>(value: unknown, label: string): T[] {
  const visited = new Set<object>();
  const listKeys = ['data', 'content', 'items', 'records', 'results', 'properties', 'media', 'history'];

  const findList = (node: unknown): T[] | undefined => {
    if (Array.isArray(node)) return node as T[];
    if (!node || typeof node !== 'object' || visited.has(node)) return undefined;
    visited.add(node);
    const record = node as Record<string, unknown>;
    for (const key of listKeys) {
      const nested = findList(record[key]);
      if (nested) return nested;
    }
    return undefined;
  };

  const list = findList(value);
  if (!list) {
    throw new ApiError('parse', `The ${label} response did not contain a valid list.`);
  }
  return list;
}

function requireSuccessfulResponse(value: unknown, fallback: string): void {
  let current = value;
  for (let depth = 0; depth < 4; depth += 1) {
    if (!current || typeof current !== 'object' || Array.isArray(current)) return;
    const record = current as Record<string, unknown>;
    if (record.success === false) {
      throw new ApiError(
        'client',
        String(record.message ?? record.error ?? fallback),
      );
    }
    if (!('data' in record)) return;
    current = record.data;
  }
}

function unwrapData(value: unknown): unknown {
  let current = value;
  for (let depth = 0; depth < 4; depth += 1) {
    if (!current || typeof current !== 'object' || Array.isArray(current)) return current;
    const record = current as Record<string, unknown>;
    if (!('data' in record)) return current;
    current = record.data;
  }
  return current;
}

function propertyPath(type: ReviewPropertyType, propertyId: Id): string {
  return `/admin/${type.toLowerCase()}/${requireId(propertyId)}`;
}

function requireReviewer(allowAllCompanyRoles = false): void {
  const role = sessionStore.getUser()?.role;
  const isAllowed =
    role === 'ADMIN' ||
    role === 'STAFF' ||
    role === 'COMPANY_FIELD_OFFICER' ||
    (allowAllCompanyRoles &&
      (role === 'COMPANY_REAL_ESTATE_AGENT' ||
        role === 'COMPANY_COMPLIANCE_OFFICER'));
  if (!isAllowed) {
    throw new ApiError(
      'client',
      'Administrator or field-officer access is required for property reviews.',
      403,
    );
  }
}

export async function getAwaitingPropertyVerification(): Promise<PropertyReviewRecord[]> {
  requireReviewer(true);
  const response = await http.get<unknown>('/admin/properties/awaiting-verification');
  return listFromResponse<PropertyReviewRecord>(
    response.data,
    'awaiting verification queue',
  );
}

export async function submitPropertyReview(
  type: ReviewPropertyType,
  propertyId: Id,
  input: {
    action: PropertyReviewAction;
    note?: string;
    mediaReviews?: PropertyMediaReviewInput[];
  },
): Promise<Record<string, unknown>> {
  requireReviewer();
  const response = await http.post<unknown>(
    `${propertyPath(type, propertyId)}/review`,
    {
      action: input.action,
      note: input.note?.trim() || undefined,
      mediaReviews: input.mediaReviews?.length ? input.mediaReviews : undefined,
    },
  );
  requireSuccessfulResponse(response.data, 'The property review could not be submitted.');
  const result = unwrapData(response.data);
  return result && typeof result === 'object' && !Array.isArray(result)
    ? result as Record<string, unknown>
    : {};
}

export async function reviewPropertyMedia(
  type: ReviewPropertyType,
  propertyId: Id,
  mediaId: Id,
  input: { action: MediaReviewAction; note?: string },
): Promise<void> {
  requireReviewer();
  const response = await http.put<unknown>(
    `${propertyPath(type, propertyId)}/media/${requireId(mediaId)}/review`,
    { action: input.action, note: input.note?.trim() || undefined },
  );
  requireSuccessfulResponse(response.data, 'The media review could not be saved.');
}

export async function getPropertyReviewHistory(
  type: ReviewPropertyType,
  propertyId: Id,
  mediaId?: Id,
): Promise<PropertyReviewHistoryEntry[]> {
  requireReviewer(true);
  const mediaPath = mediaId === undefined ? '' : `/media/${requireId(mediaId)}`;
  const response = await http.get<unknown>(
    `${propertyPath(type, propertyId)}${mediaPath}/review-history`,
  );
  return listFromResponse<PropertyReviewHistoryEntry>(
    response.data,
    'property review history',
  );
}

export async function approveAndPublishProperty(
  propertyId: Id,
): Promise<Record<string, unknown>> {
  const role = sessionStore.getUser()?.role;
  if (role !== 'ADMIN' && role !== 'COMPANY_FIELD_OFFICER') {
    throw new ApiError(
      'client',
      'Only administrators or field officers can approve and publish properties.',
      403,
    );
  }
  const response = await http.put<unknown>(
    `/admin/properties/${requireId(propertyId)}/approve-and-publish`,
  );
  requireSuccessfulResponse(response.data, 'The property could not be approved and published.');
  const result = unwrapData(response.data);
  return result && typeof result === 'object' && !Array.isArray(result)
    ? result as Record<string, unknown>
    : {};
}
