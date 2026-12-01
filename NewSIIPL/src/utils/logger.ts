import { ENV } from '../config/env';

/**
 * Minimal logger. Debug/info output only exists in development builds. In
 * production only warnings/errors are emitted, and callers must never pass
 * request bodies, phone numbers, emails or names (the website logged those;
 * the app must not).
 */
const noop = (): void => undefined;

export const logger = {
  debug: ENV.isDev ? (...a: unknown[]) => console.log('[debug]', ...a) : noop,
  info: ENV.isDev ? (...a: unknown[]) => console.log('[info]', ...a) : noop,
  warn: (...a: unknown[]) => console.warn('[warn]', ...a),
  error: (...a: unknown[]) => console.error('[error]', ...a),
};
