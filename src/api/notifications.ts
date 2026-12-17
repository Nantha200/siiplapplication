import { apiGet, apiPost, http } from './client';
import { ApiError } from './errors';
import { sessionStore } from './auth';

export interface CustomerNotification {
  id: number | string;
  title: string;
  message: string;
  notificationType: string;
  referenceType?: string;
  referenceId?: number | string;
  actionUrl?: string;
  read: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface NotificationPage {
  items: CustomerNotification[];
  hasNext: boolean;
}

export type NotificationDevicePlatform = 'ANDROID' | 'IOS';

export interface RegisterNotificationDeviceTokenRequest {
  deviceToken: string;
  platform: NotificationDevicePlatform;
  deviceModel?: string;
}

export const NOTIFICATION_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

function normalizeNotification(value: unknown, index: number): CustomerNotification | null {
  if (!value || typeof value !== 'object') return null;
  const rec = value as Record<string, unknown>;
  const id = rec.id ?? rec.notificationId ?? `notif-${index}`;
  const title = String(rec.title ?? rec.subject ?? rec.heading ?? 'Notification');
  const message = String(rec.message ?? rec.body ?? rec.content ?? rec.description ?? '');
  const notificationType = String(rec.notificationType ?? rec.type ?? rec.category ?? 'GENERAL');
  const isRead = typeof rec.read === 'boolean'
    ? rec.read
    : typeof rec.isRead === 'boolean'
      ? rec.isRead
      : rec.read === 1 || rec.isRead === 1 || rec.status === 'READ';
  const createdAt = String(rec.createdAt ?? rec.createdDate ?? rec.timestamp ?? new Date().toISOString());

  return {
    id: id as number | string,
    title,
    message,
    notificationType,
    referenceType: rec.referenceType ? String(rec.referenceType) : undefined,
    referenceId: (rec.referenceId ?? rec.refId) as number | string | undefined,
    actionUrl: rec.actionUrl ? String(rec.actionUrl) : undefined,
    read: Boolean(isRead),
    readAt: rec.readAt ? String(rec.readAt) : null,
    createdAt,
  };
}

function unwrapResponse(value: unknown): unknown {
  let result = value;
  for (let depth = 0; depth < 2; depth += 1) {
    if (!result || typeof result !== 'object' || Array.isArray(result)) break;
    const record = result as Record<string, unknown>;
    if ('data' in record) {
      result = record.data;
      continue;
    }
    break;
  }
  return result;
}

function findNestedArray(value: unknown): unknown[] | undefined {
  const seen = new Set<unknown>();

  function visit(node: unknown): unknown[] | undefined {
    if (node === null || typeof node !== 'object') return undefined;
    if (seen.has(node)) return undefined;
    seen.add(node);

    if (Array.isArray(node)) return node;

    const record = node as Record<string, unknown>;
    const candidateKeys = ['content', 'notifications', 'items', 'data', 'results', 'invitations'];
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

function readPage(value: unknown, page: number, size: number): NotificationPage {
  const result = unwrapResponse(value);
  let rawList: unknown[] = [];
  let foundList = false;
  let totalPages: number | undefined;
  let isLastPage: boolean | undefined;

  if (Array.isArray(result)) {
    rawList = result;
    foundList = true;
  } else if (result && typeof result === 'object') {
    const record = result as Record<string, unknown>;
    const list = findNestedArray(result);
    if (list) {
      rawList = list;
      foundList = true;
    }
    if (typeof record.totalPages === 'number') totalPages = record.totalPages;
    if (typeof record.last === 'boolean') isLastPage = record.last;
  }

  if (!foundList) {
    throw new Error('The notifications response did not contain a valid notification list.');
  }

  const items = rawList
    .map((item, idx) => normalizeNotification(item, idx))
    .filter((item): item is CustomerNotification => item !== null);

  const hasNext = isLastPage !== undefined
    ? !isLastPage
    : totalPages !== undefined
      ? page + 1 < totalPages
      : items.length >= size;

  return { items, hasNext };
}

export async function getMyNotifications(
  page = 0,
  size = NOTIFICATION_PAGE_SIZE,
): Promise<NotificationPage> {
  const safePage = Math.max(0, Math.floor(page));
  const safeSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(size)));
  const config = { params: { page: safePage, size: safeSize } };
  let basePage: NotificationPage;
  try {
    const response = await apiGet<unknown>('/notifications', config);
    basePage = readPage(response, safePage, safeSize);
  } catch (error) {
    if (!isPmsNotificationRole() || !(error instanceof ApiError) || error.status !== 403) {
      throw error;
    }
    basePage = { items: [], hasNext: false };
  }

  return basePage;
}

function isPmsNotificationRole(): boolean {
  const role = sessionStore.getUser()?.role?.toUpperCase();
  return (
    role === 'ADMIN' ||
    role === 'PMS_ADMIN' ||
    role === 'STAFF' ||
    role === 'COMPANY_FIELD_OFFICER' ||
    role === 'COMPANY_REAL_ESTATE_AGENT' ||
    role === 'COMPANY_COMPLIANCE_OFFICER'
  );
}

export async function getUnreadNotificationCount(): Promise<number> {
  let count = 0;
  let backendResolved = false;
  try {
    const response = unwrapResponse(await apiGet<unknown>('/notifications/unread-count'));
    if (typeof response === 'number' && Number.isFinite(response) && response >= 0) {
      count = Math.floor(response);
      backendResolved = true;
    } else if (response && typeof response === 'object') {
      const rec = response as Record<string, unknown>;
      const rawCount = rec.unreadCount ?? rec.count ?? rec.unread ?? rec.data;
      const parsed = typeof rawCount === 'number' ? rawCount : Number(rawCount);
      if (Number.isFinite(parsed) && parsed >= 0) {
        count = Math.floor(parsed);
        backendResolved = true;
      }
    }
    if (!backendResolved) {
      throw new ApiError('parse', 'The unread notification response did not contain a valid count.');
    }
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) {
      count = await countUnreadNotificationsFromList();
    } else if (!isPmsNotificationRole()) {
      throw error;
    }
  }

  return count;
}

async function countUnreadNotificationsFromList(): Promise<number> {
  let page = 0;
  let unreadCount = 0;
  const seenPages = new Set<string>();

  for (;;) {
    const result = await getMyNotifications(page, MAX_PAGE_SIZE);
    const pageFingerprint = result.items
      .map(item => `${item.id}:${item.createdAt}:${item.title}`)
      .sort()
      .join('|');

    if ((result.hasNext && result.items.length === 0) || seenPages.has(pageFingerprint)) {
      throw new ApiError('parse', 'The notifications list pagination did not advance while refreshing the badge.');
    }

    seenPages.add(pageFingerprint);
    unreadCount += result.items.filter(item => !item.read).length;
    if (!result.hasNext) return unreadCount;
    page += 1;
  }
}

export async function markNotificationAsRead(id: number | string): Promise<void> {
  const strId = String(id);
  const response = await http.patch<unknown>(`/notifications/${encodeURIComponent(strId)}/read`);
  assertNotificationMutationSucceeded(response.data, 'The notification could not be marked as read.');
}

export async function markAllNotificationsAsRead(): Promise<void> {
  try {
    const response = await http.patch<unknown>('/notifications/read-all');
    assertNotificationMutationSucceeded(response.data, 'Notifications could not be marked as read.');
  } catch (error) {
    if (!isPmsNotificationRole()) {
      throw error;
    }
  }
}

export async function registerNotificationDeviceToken(
  request: RegisterNotificationDeviceTokenRequest,
): Promise<void> {
  if (!request.deviceToken.trim()) {
    throw new ApiError('client', 'A device push token is required.');
  }
  if (request.platform !== 'ANDROID' && request.platform !== 'IOS') {
    throw new ApiError('client', 'The device platform must be ANDROID or IOS.');
  }

  const response = await apiPost<unknown>('/notifications/device-token', {
    deviceToken: request.deviceToken,
    platform: request.platform,
    ...(request.deviceModel?.trim() ? { deviceModel: request.deviceModel.trim() } : {}),
  });
  assertNotificationMutationSucceeded(response, 'The notification device token could not be registered.');
}

function assertNotificationMutationSucceeded(value: unknown, fallback: string): void {
  const result = unwrapResponse(value);
  if (!result || typeof result !== 'object' || Array.isArray(result)) return;
  const record = result as Record<string, unknown>;
  if (record.success === false || record.status === false) {
    const message = typeof record.message === 'string' && record.message.trim()
      ? record.message.trim()
      : fallback;
    throw new ApiError('client', message);
  }
}
