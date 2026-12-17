import { apiGet, apiPost } from './client';

export interface TenantApplicationInvitation {
  invitationId: number;
  invitationReference: string;
  propertyId: number;
  feedbackToken?: string;
  propertyType?: 'RENT' | 'LEASE';
  propertyTitle?: string;
  propertyLocation?: string;
  monthlyRent?: number;
  leaseAmount?: number;
  status: 'SENT' | 'ACCEPTED' | 'EXPIRED' | 'CANCELLED' | string;
  recipientName?: string;
  recipientEmail?: string;
  recipientMobile?: string;
  createdAt?: string;
  expiresAt?: string;
  message?: string;
}

function unwrapResponse<T>(response: T): T {
  if (response && typeof response === 'object' && !Array.isArray(response) && 'data' in response) {
    return (response as { data: T }).data;
  }
  return response;
}

function findNestedArray(value: unknown): unknown[] | undefined {
  const seen = new Set<unknown>();

  function visit(node: unknown): unknown[] | undefined {
    if (node === null || typeof node !== 'object') return undefined;
    if (seen.has(node)) return undefined;
    seen.add(node);

    if (Array.isArray(node)) return node;

    const record = node as Record<string, unknown>;
    const candidateKeys = ['content', 'items', 'invitations', 'data', 'results'];
    for (const key of candidateKeys) {
      const candidate = record[key];
      if (Array.isArray(candidate)) return candidate;
      const nested = visit(candidate);
      if (nested) return nested;
    }

    for (const val of Object.values(record)) {
      const nested = visit(val);
      if (nested) return nested;
    }

    return undefined;
  }

  return visit(value);
}

function optionalText(...values: unknown[]): string | undefined {
  const value = values.find(candidate => typeof candidate === 'string' || typeof candidate === 'number');
  return value === undefined ? undefined : String(value);
}

function normalizeInvitation(
  value: unknown,
  fallback?: Partial<TenantApplicationInvitation>,
): TenantApplicationInvitation | null {
  const originalRecord = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;

  let result = value;
  for (let depth = 0; depth < 3; depth += 1) {
    if (!result || typeof result !== 'object' || Array.isArray(result)) break;
    const record = result as Record<string, unknown>;
    const nested = record.data ?? record.invitation ?? record.invitationDetails ?? record.result;
    if (!nested || typeof nested !== 'object' || Array.isArray(nested)) break;
    result = nested;
  }
  if (!result || typeof result !== 'object' || Array.isArray(result)) return null;

  const record = result as Record<string, unknown>;
  const mergedRecord = originalRecord && originalRecord !== record
    ? { ...originalRecord, ...record }
    : record;
  const property = mergedRecord.property && typeof mergedRecord.property === 'object' && !Array.isArray(mergedRecord.property)
    ? mergedRecord.property as Record<string, unknown>
    : undefined;
  const nestedInvitation = mergedRecord.invitation && typeof mergedRecord.invitation === 'object' && !Array.isArray(mergedRecord.invitation)
    ? mergedRecord.invitation as Record<string, unknown>
    : undefined;
  const invitationId = mergedRecord.invitationId ?? mergedRecord.id ?? nestedInvitation?.id ?? fallback?.invitationId;
  const propertyId = mergedRecord.propertyId ?? property?.propertyId ?? property?.id ?? fallback?.propertyId;
  const numericInvitationId = Number(invitationId);
  const numericPropertyId = Number(propertyId);
  if (
    !Number.isSafeInteger(numericInvitationId) || numericInvitationId <= 0 ||
    !Number.isSafeInteger(numericPropertyId) || numericPropertyId <= 0
  ) {
    return null;
  }

  const propertyType = mergedRecord.propertyType ?? property?.propertyType ?? fallback?.propertyType;
  const status = mergedRecord.status ?? mergedRecord.invitationStatus ?? fallback?.status;
  const recipient = mergedRecord.recipient && typeof mergedRecord.recipient === 'object' && !Array.isArray(mergedRecord.recipient)
    ? mergedRecord.recipient as Record<string, unknown>
    : undefined;
  const propertyTitle = optionalText(
    mergedRecord.propertyTitle,
    mergedRecord.propertyName,
    property?.title,
    property?.propertyName,
    property?.propertyType,
    fallback?.propertyTitle,
  );
  const propertyLocation = [
    optionalText(mergedRecord.propertyArea, property?.area, property?.locality),
    optionalText(mergedRecord.propertyCity, property?.city),
    optionalText(mergedRecord.propertyState, property?.state),
  ]
    .filter(Boolean)
    .join(', ') || optionalText(mergedRecord.propertyLocation, property?.address, fallback?.propertyLocation);
  const rawRent = Number(mergedRecord.monthlyRent ?? property?.monthlyRent ?? property?.rent);
  const rawLease = Number(mergedRecord.leaseAmount ?? property?.leaseAmount);
  const expiresAt = optionalText(
    mergedRecord.expiresAt,
    mergedRecord.expiryDate,
    mergedRecord.validUntil,
    nestedInvitation?.expiresAt,
    fallback?.expiresAt,
  );
  return {
    ...fallback,
    invitationId: numericInvitationId,
    invitationReference: String(
      mergedRecord.invitationReference ?? mergedRecord.reference ?? nestedInvitation?.invitationReference ?? fallback?.invitationReference ?? numericInvitationId,
    ),
    propertyId: numericPropertyId,
    feedbackToken: mergedRecord.feedbackToken == null
      ? fallback?.feedbackToken
      : String(mergedRecord.feedbackToken),
    propertyType: propertyType === 'LEASE' ? 'LEASE' : propertyType === 'RENT' ? 'RENT' : undefined,
    propertyTitle,
    propertyLocation,
    monthlyRent: Number.isFinite(rawRent) && rawRent > 0 ? rawRent : fallback?.monthlyRent,
    leaseAmount: Number.isFinite(rawLease) && rawLease > 0 ? rawLease : fallback?.leaseAmount,
    status: status == null ? fallback?.status ?? 'SENT' : String(status),
    recipientName: optionalText(mergedRecord.recipientName, recipient?.name, recipient?.fullName, fallback?.recipientName),
    recipientEmail: optionalText(mergedRecord.recipientEmail, recipient?.email, fallback?.recipientEmail),
    recipientMobile: optionalText(mergedRecord.recipientMobile, recipient?.mobile, recipient?.phone, fallback?.recipientMobile),
    createdAt: mergedRecord.createdAt == null ? fallback?.createdAt : String(mergedRecord.createdAt),
    expiresAt,
    message: mergedRecord.message == null ? fallback?.message : String(mergedRecord.message),
  };
}

export async function getMyTenantInvitations(): Promise<TenantApplicationInvitation[]> {
  const response = unwrapResponse(await apiGet<unknown>('/tenant-application-invitations/my-invitations'));
  const record = response && typeof response === 'object' && !Array.isArray(response)
    ? response as Record<string, unknown>
    : undefined;
  const list = Array.isArray(response)
    ? response
    : findNestedArray(response) ?? record?.invitations ?? record?.items ?? record?.content;
  return Array.isArray(list)
    ? list
      .map(item => normalizeInvitation(item))
      .filter((item): item is TenantApplicationInvitation => item !== null)
    : [];
}

export async function acceptTenantInvitation(
  id: number | string,
  fallback?: Partial<TenantApplicationInvitation>,
): Promise<TenantApplicationInvitation> {
  const value = String(id).trim();
  if (!/^\d+$/.test(value)) throw new Error('Invitation ID must be numeric.');
  const response = await apiPost<unknown>(`/tenant-application-invitations/${encodeURIComponent(value)}/accept`);
  const invitation = normalizeInvitation(unwrapResponse(response), {
    ...fallback,
    invitationId: Number(value),
    status: 'ACCEPTED',
  });
  if (!invitation) throw new Error('The server accepted the invitation but did not return its property details.');
  return { ...invitation, status: 'ACCEPTED' };
}

export async function acceptTenantInvitationByToken(token: string): Promise<TenantApplicationInvitation> {
  const trimmed = token.trim();
  if (!trimmed) throw new Error('Invitation token is required.');
  const response = await apiPost<unknown>(
    `/tenant-application-invitations/accept?token=${encodeURIComponent(trimmed)}`,
  );
  const invitation = normalizeInvitation(unwrapResponse(response), { status: 'ACCEPTED' });
  if (!invitation) throw new Error('The server accepted the invitation but did not return its property details.');
  return { ...invitation, status: 'ACCEPTED' };
}

export async function validateTenantInvitationToken(token: string): Promise<unknown> {
  const trimmed = token.trim();
  if (!trimmed) throw new Error('Invitation token is required.');
  const response = await apiGet<unknown>(
    `/tenant-application-invitations/validate?token=${encodeURIComponent(trimmed)}`,
  );
  return unwrapResponse(response);
}
