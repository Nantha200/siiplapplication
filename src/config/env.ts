/**
 * Environment configuration.
 *
 * Both environments currently point at the production API because that is the
 * only backend URL we have been given. To test against a staging or local
 * backend, change ONLY the `development` entry below (never commit secrets).
 * Android emulator -> host machine is http://10.0.2.2:<port>; iOS simulator is
 * http://localhost:<port>. Cleartext HTTP is allowed in debug builds only.
 */
export type AppEnvName = 'development' | 'staging' | 'production';

/**
 * Staging API Base URL slot.
 * Must be officially confirmed by backend team before pointing development/staging at it.
 * While null, development safely falls back to verified endpoints without mutations.
 */
export const STAGING_API_ORIGIN: string | null = null;

const ENV_NAME: AppEnvName = __DEV__ ? 'development' : 'production';

const API_ORIGINS: Record<AppEnvName, string> = {
  development: 'https://pmsapi.santhoshinfinityinfra.com',
  staging: 'https://pmsapi.santhoshinfinityinfra.com',
  production: 'https://pmsapi.santhoshinfinityinfra.com',
};

/**
 * Multipart field names used by the property media and rental / lease upload APIs.
 * POST /api/properties/{propertyId}/media expects 'media'; rental and lease
 * submission uploads expect 'file'.
 */
export type MediaUploadField = 'media' | 'file' | null;
const PROPERTY_MEDIA_UPLOAD_FIELD = 'media' as MediaUploadField;

export const ENV = {
  name: ENV_NAME,
  isDev: __DEV__,
  API_ORIGIN: API_ORIGINS[ENV_NAME],
  API_BASE_URL: `${API_ORIGINS[ENV_NAME]}/api`,
  /** Set to the deployed public website origin before constructing links from token-only responses. */
  PUBLIC_APP_ORIGIN: 'https://pms.santhoshinfinityinfra.com' as string | null,
  REQUEST_TIMEOUT_MS: 20000,
  UPLOAD_TIMEOUT_MS: 120000,
  GET_RETRIES: 2,
  PROPERTY_MEDIA_UPLOAD_FIELD,
  FEATURES: {
    /** Image/video upload on the Sell/Rent/Lease Property form. */
    PROPERTY_MEDIA_UPLOAD: true,
    /**
     * Rental and lease submission endpoints:
     * POST /api/rent/submit and POST /api/lease/submit
     */
    RENTAL_SUBMISSION: true,
  },
} as const;
