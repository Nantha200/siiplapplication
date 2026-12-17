import axios, { AxiosError } from 'axios';

export type ApiErrorKind =
  | 'network' // no connectivity / DNS / TLS
  | 'timeout'
  | 'cancelled'
  | 'client' // 4xx
  | 'server' // 5xx
  | 'parse'
  | 'config'; // feature disabled / not configured

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly retryable: boolean;
  readonly response?: any;

  constructor(kind: ApiErrorKind, message: string, status?: number, response?: any) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.response = response;
    this.retryable = kind === 'network' || kind === 'timeout' || kind === 'server';
  }
}

const FRIENDLY: Record<ApiErrorKind, string> = {
  network: 'No internet connection. Please check your network and try again.',
  timeout: 'The server took too long to respond. Please try again.',
  cancelled: 'Request cancelled.',
  client: 'We could not complete that request. Please check your details and try again.',
  server: 'Our server is having trouble right now. Please try again shortly.',
  parse: 'We received an unexpected response from the server.',
  config: 'This feature is not available yet.',
};

/** Mirrors the website's `err.response?.data?.message` convention and extracts validation constraints. */
function serverMessage(data: unknown): string | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const record = data as Record<string, unknown>;

  let validationDetails: string | undefined;
  if (Array.isArray(record.errors) && record.errors.length > 0) {
    const errorItems = record.errors
      .map((item: unknown) => {
        if (typeof item === 'string') return item.trim();
        if (item && typeof item === 'object') {
          const err = item as Record<string, unknown>;
          const field = typeof err.field === 'string' ? err.field : typeof err.property === 'string' ? err.property : '';
          const msg = typeof err.defaultMessage === 'string' ? err.defaultMessage : typeof err.message === 'string' ? err.message : '';
          if (field && msg) return `${field}: ${msg}`;
          if (msg) return msg;
        }
        return '';
      })
      .filter(Boolean);
    if (errorItems.length > 0) {
      validationDetails = errorItems.join(', ');
    }
  } else if (record.errors && typeof record.errors === 'object') {
    const errorMap = record.errors as Record<string, unknown>;
    const errorItems = Object.entries(errorMap)
      .map(([field, msg]) => (msg ? `${field}: ${String(msg)}` : ''))
      .filter(Boolean);
    if (errorItems.length > 0) {
      validationDetails = errorItems.join(', ');
    }
  } else if (typeof record.details === 'string' && record.details.trim()) {
    validationDetails = record.details.trim();
  }

  const baseMessage = typeof record.message === 'string' && record.message.trim() ? record.message.trim() : undefined;

  if (baseMessage && validationDetails) {
    return `${baseMessage} (${validationDetails})`;
  }
  if (validationDetails) return validationDetails;
  if (baseMessage) return baseMessage;
  if (typeof record.error === 'string' && record.error.trim()) return record.error.trim();

  return undefined;
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (axios.isCancel(error)) return new ApiError('cancelled', FRIENDLY.cancelled);

  if (axios.isAxiosError(error)) {
    const e = error as AxiosError;
    if (e.code === 'ECONNABORTED' || e.code === 'ETIMEDOUT') {
      return new ApiError('timeout', FRIENDLY.timeout);
    }
    if (e.response) {
      const status = e.response.status;
      const msg = serverMessage(e.response.data);
      if (status === 403) {
        const isGenericForbidden =
          !msg ||
          /^(forbidden|access\s+is\s+denied|access\s+denied|insufficient\s+permissions?)$/i.test(msg.trim());
        return new ApiError(
          'client',
          isGenericForbidden ? 'You do not have permission for this action.' : msg,
          status,
          e.response,
        );
      }
      if (status >= 500) return new ApiError('server', msg ?? FRIENDLY.server, status, e.response);
      return new ApiError('client', msg ?? FRIENDLY.client, status, e.response);
    }
    return new ApiError('network', FRIENDLY.network);
  }

  if (error instanceof SyntaxError) return new ApiError('parse', FRIENDLY.parse);
  return new ApiError('network', error instanceof Error ? error.message : FRIENDLY.network);
}
