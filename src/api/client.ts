import axios, { AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios';
import { ENV } from '../config/env';
import { logger } from '../utils/logger';
import { ApiError, toApiError } from './errors';
import { sessionStore } from './auth';
import { networkManager } from '../utils/network';

/**
 * Central Axios client.
 *  - Automatically attaches Authorization: Bearer <customerToken> when user is authenticated.
 *  - Logs method + path + status only (never bodies / personal data).
 *  - Automatically keeps networkManager state synchronized on responses and network failures.
 */
export const http = axios.create({
  baseURL: ENV.API_BASE_URL,
  timeout: ENV.REQUEST_TIMEOUT_MS,
  headers: { Accept: 'application/json' },
});

http.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const session = sessionStore.getSession();
  if (session?.token && !config.headers?.Authorization) {
    config.headers.set('Authorization', `Bearer ${session.token}`);
  }
  return config;
});

http.interceptors.response.use(
  response => {
    logger.debug(`${response.config.method?.toUpperCase()} ${response.config.url} -> ${response.status}`);
    networkManager.setOnline();
    return response;
  },
  error => {
    const apiError = toApiError(error);
    if (apiError.kind === 'network' || apiError.kind === 'timeout') {
      networkManager.setOffline();
    }
    const reqUrl = String(error?.config?.url ?? '');
    const isAuthRequest =
      reqUrl.includes('/auth/') ||
      reqUrl.includes('/login') ||
      reqUrl.includes('/register');
    if (apiError.status === 401 && !isAuthRequest && sessionStore.isAuthenticated()) {
      sessionStore.clearSession();
    }
    logger.debug(
      `${error?.config?.method?.toUpperCase?.() ?? 'REQ'} ${reqUrl} failed: ${apiError.kind}${
        apiError.status ? ` ${apiError.status}` : ''
      }`,
    );
    return Promise.reject(apiError);
  },
);

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

/**
 * Retry helper. Only used for idempotent GET requests: POSTs (enquiries,
 * property creation) are never retried automatically to avoid duplicates.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  retries: number = ENV.GET_RETRIES,
  baseDelayMs = 600,
): Promise<T> {
  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      const apiError = err instanceof ApiError ? err : toApiError(err);
      if (attempt >= retries || !apiError.retryable) throw apiError;
      attempt += 1;
      await sleep(baseDelayMs * 2 ** (attempt - 1));
    }
  }
}

export async function apiGet<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  return withRetry(async () => (await http.get<T>(url, config)).data);
}

export async function apiPost<T>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T> {
  return (await http.post<T>(url, body, config)).data;
}

export async function apiDelete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  return (await http.delete<T>(url, config)).data;
}

/**
 * The website accepts several list envelopes: a bare array, `{data: []}` or
 * `{content: []}` (Spring Page). Nested wrappers and common paging keys are
 * also normalized to avoid rejecting valid backend responses.
 */
export function extractList<T>(data: unknown): T[] {
  const seen = new Set<unknown>();

  function visit(node: unknown): T[] | undefined {
    if (node === null || typeof node !== 'object') return undefined;
    if (seen.has(node)) return undefined;
    seen.add(node);

    if (Array.isArray(node)) return node as T[];

    const record = node as Record<string, unknown>;
    const keys = [
      'data',
      'content',
      'items',
      'records',
      'results',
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
      'properties',
      'applications',
      'invitations',
      'users',
      'pmsUsers',
      'onboardingRecords',
    ];
    for (const key of keys) {
      const candidate = record[key];
      if (Array.isArray(candidate)) return candidate as T[];
      const nested = visit(candidate);
      if (nested) return nested;
    }

    for (const value of Object.values(record)) {
      const nested = visit(value);
      if (nested) return nested;
    }

    return undefined;
  }

  return visit(data) ?? [];
}
