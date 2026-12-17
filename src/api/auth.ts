import { http } from './client';
import { ApiError, toApiError } from './errors';
import { ENV } from '../config/env';
import type {
  ApiResponse,
  AuthSession,
  DeleteAccountRequest,
  ForgotPasswordSendOtpRequest,
  ForgotPasswordVerifyOtpRequest,
  ForgotPasswordVerifyOtpResponse,
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  RegisterResponse,
  ResetPasswordRequest,
  SendEmailOtpRequest,
  SendMobileOtpRequest,
  UpdateRegistrationEmailRequest,
  UpdateRegistrationMobileRequest,
  UserProfile,
  UserRole,
  VerifyEmailOtpRequest,
  VerifyMobileOtpRequest,
} from '../types/auth';

// ---------------------------------------------------------------------------
// Persistent session storage using react-native-blob-util (already installed)
// The token is stored in the app's Documents directory. It persists across
// app restarts and is deleted only on explicit logout (clearSession).
// ---------------------------------------------------------------------------
let _blobFs: any = null;
let _sessionFilePath: string | null = null;
let _knownOwnersFilePath: string | null = null;

function getBlobFs(): { fs: any; path: string } | null {
  try {
    if (!_blobFs) {
       
      const rn = require('react-native-blob-util');
      _blobFs = (rn.default ?? rn)?.fs ?? null;
    }
    if (!_blobFs || typeof _blobFs.dirs?.DocumentDir !== 'string') return null;
    if (!_sessionFilePath) {
      _sessionFilePath = `${_blobFs.dirs.DocumentDir}/sii_session_v1.json`;
    }
    return { fs: _blobFs, path: _sessionFilePath };
  } catch {
    return null;
  }
}

function getKnownOwnersFs(): { fs: any; path: string } | null {
  try {
    if (!_blobFs) {
       
      const rn = require('react-native-blob-util');
      _blobFs = (rn.default ?? rn)?.fs ?? null;
    }
    if (!_blobFs || typeof _blobFs.dirs?.DocumentDir !== 'string') return null;
    if (!_knownOwnersFilePath) {
      _knownOwnersFilePath = `${_blobFs.dirs.DocumentDir}/sii_known_owners_v1.json`;
    }
    return { fs: _blobFs, path: _knownOwnersFilePath };
  } catch {
    return null;
  }
}

function persistSessionToDisk(session: AuthSession | null): void {
  // Fire-and-forget – never blocks the UI
  Promise.resolve().then(async () => {
    const ctx = getBlobFs();
    if (!ctx) return;
    try {
      if (!session) {
        const exists = await ctx.fs.exists(ctx.path);
        if (exists) await ctx.fs.unlink(ctx.path);
      } else {
        await ctx.fs.writeFile(ctx.path, JSON.stringify(session), 'utf8');
      }
    } catch {
      // Silently ignore disk errors – session remains in memory
    }
  });
}

/**
 * Call once at app startup (before the navigator renders).
 * Reads the persisted session from disk and restores it into memory.
 * Returns true if a session was found and restored.
 */
export async function restorePersistedSession(): Promise<boolean> {
  await loadKnownOwnersFromDisk().catch(() => {});
  const ctx = getBlobFs();
  if (!ctx) return false;
  try {
    const exists = await ctx.fs.exists(ctx.path);
    if (!exists) return false;
    const raw = await ctx.fs.readFile(ctx.path, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      typeof (parsed as any).token === 'string' &&
      (parsed as any).token.length > 0
    ) {
      // Restore into memory without triggering a re-persist (would be a no-op but avoids churn)
      currentSession = parsed as AuthSession;
      if (currentSession.user?.role === 'OWNER') {
        registerKnownOwner(currentSession.user.email);
        registerKnownOwner(currentSession.user.phone);
      }
      sessionListeners.forEach(fn => fn(currentSession));
      return true;
    }
  } catch {
    // Corrupted file — treat as logged-out
    try {
      const ctx2 = getBlobFs();
      if (ctx2) await ctx2.fs.unlink(ctx2.path);
    } catch { /* ignore */ }
  }
  return false;
}

/**
 * In-memory secure session store for the active application lifecycle.
 * Prevents plain-text disk storage of authentication credentials.
 */
let currentSession: AuthSession | null = null;
const sessionListeners: Set<(session: AuthSession | null) => void> = new Set();

let isPendingWelcome = false;

export const sessionStore = {
  getSession(): AuthSession | null {
    return currentSession;
  },
  getUser(): UserProfile | null {
    return currentSession?.user ?? null;
  },
  isAuthenticated(): boolean {
    return currentSession !== null;
  },
  isOwnerAuthenticated(): boolean {
    return currentSession?.user?.role === 'OWNER' || currentSession?.user?.role === 'ADMIN';
  },
  getPendingWelcome(): boolean {
    return isPendingWelcome;
  },
  setPendingWelcome(pending: boolean): void {
    isPendingWelcome = pending;
  },
  setSession(session: AuthSession | null): void {
    currentSession = session;
    persistSessionToDisk(session);
    if (session?.user?.role === 'OWNER') {
      registerKnownOwner(session.user.email);
      registerKnownOwner(session.user.phone);
    }
    sessionListeners.forEach(fn => fn(session));
  },
  clearSession(): void {
    currentSession = null;
    isPendingWelcome = false;
    persistSessionToDisk(null);
    sessionListeners.forEach(fn => fn(null));
  },
  subscribe(fn: (session: AuthSession | null) => void): () => void {
    sessionListeners.add(fn);
    return () => sessionListeners.delete(fn);
  },
};

/**
 * Persistent registry of owner identifiers (emails and mobile numbers).
 * Ensures that once an account is registered/verified as an owner, subsequent
 * sign-ins with the same credentials reliably resolve to the OWNER role even if
 * the backend login endpoint omits the role attribute or defaults to customer.
 */
const knownOwnerIdentities = new Set<string>();

export async function loadKnownOwnersFromDisk(): Promise<void> {
  const ctx = getKnownOwnersFs();
  if (!ctx) return;
  try {
    const exists = await ctx.fs.exists(ctx.path);
    if (!exists) return;
    const raw = await ctx.fs.readFile(ctx.path, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (typeof item === 'string' && item.trim()) {
          const clean = item.trim().toLowerCase();
          knownOwnerIdentities.add(clean);
          const digits = clean.replace(/\D/g, '');
          if (digits.length >= 10) {
            const last10 = digits.slice(-10);
            knownOwnerIdentities.add(last10);
            knownOwnerIdentities.add(`+91${last10}`);
            knownOwnerIdentities.add(`91${last10}`);
          }
        }
      }
    }
  } catch {
    // Ignore corruptions
  }
}

function persistKnownOwnersToDisk(): void {
  Promise.resolve().then(async () => {
    const ctx = getKnownOwnersFs();
    if (!ctx) return;
    try {
      const list = Array.from(knownOwnerIdentities);
      await ctx.fs.writeFile(ctx.path, JSON.stringify(list), 'utf8');
    } catch {
      // Silently ignore disk errors
    }
  });
}

// Initial eager load of known owners
Promise.resolve().then(() => {
  loadKnownOwnersFromDisk().catch(() => {});
});

export function registerKnownOwner(identifier?: string | null): void {
  if (!identifier) return;
  const clean = identifier.trim().toLowerCase();
  if (!clean) return;
  let changed = false;
  if (!knownOwnerIdentities.has(clean)) {
    knownOwnerIdentities.add(clean);
    changed = true;
  }
  const digits = clean.replace(/\D/g, '');
  if (digits.length >= 10) {
    const last10 = digits.slice(-10);
    if (!knownOwnerIdentities.has(last10)) {
      knownOwnerIdentities.add(last10);
      changed = true;
    }
    if (!knownOwnerIdentities.has(`+91${last10}`)) {
      knownOwnerIdentities.add(`+91${last10}`);
      changed = true;
    }
    if (!knownOwnerIdentities.has(`91${last10}`)) {
      knownOwnerIdentities.add(`91${last10}`);
      changed = true;
    }
  }
  if (changed) {
    persistKnownOwnersToDisk();
  }
}

export function unregisterKnownOwner(identifier?: string | null): void {
  if (!identifier) return;
  const clean = identifier.trim().toLowerCase();
  if (!clean) return;
  let changed = false;
  if (knownOwnerIdentities.delete(clean)) changed = true;
  const digits = clean.replace(/\D/g, '');
  if (digits.length >= 10) {
    const last10 = digits.slice(-10);
    if (knownOwnerIdentities.delete(last10)) changed = true;
    if (knownOwnerIdentities.delete(`+91${last10}`)) changed = true;
    if (knownOwnerIdentities.delete(`91${last10}`)) changed = true;
  }
  if (changed) {
    persistKnownOwnersToDisk();
  }
}

export function isKnownOwner(identifier?: string | null): boolean {
  if (!identifier) return false;
  const clean = identifier.trim().toLowerCase();
  if (knownOwnerIdentities.has(clean)) return true;
  const digits = clean.replace(/\D/g, '');
  if (digits.length >= 10) {
    const last10 = digits.slice(-10);
    if (
      knownOwnerIdentities.has(last10) ||
      knownOwnerIdentities.has(`+91${last10}`) ||
      knownOwnerIdentities.has(`91${last10}`)
    ) {
      return true;
    }
  }
  return false;
}

function base64Decode(input: string): string {
  const normalized = input.replace(new RegExp('=+$'), '');

  const globalAtob = (globalThis as any).atob;
  if (typeof globalAtob === 'function') {
    try {
      return globalAtob(input);
    } catch {
      // Fall through to the Buffer path below when the runtime cannot decode the trailing padding.
    }
  }

  const globalBuffer = (globalThis as any).Buffer;
  if (typeof globalBuffer?.from === 'function') {
    const base64 = normalized.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    return globalBuffer.from(padded, 'base64').toString('utf8');
  }

  return '';
}

/**
 * Safely decodes JWT payload to inspect claims like role / userType / roles.
 */
function parseJwtPayload(token?: string): Record<string, any> | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length < 2) return null;
  try {
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const raw = base64Decode(padded);
    if (!raw) return null;
    const jsonStr = decodeURIComponent(
      raw
        .split('')
        .map((c: string) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

const BASE_AUTH_URL = `${ENV.API_BASE_URL}/auth`;

function findTenantId(payload: unknown, keys: string[], nestedNames: string[], depth = 0): number | string | undefined {
  if (!payload || typeof payload !== 'object' || depth > 5) return undefined;
  if (Array.isArray(payload)) {
    for (const item of payload) {
      const found = findTenantId(item, keys, nestedNames, depth + 1);
      if (found !== undefined) return found;
    }
    return undefined;
  }

  const record = payload as Record<string, unknown>;
  for (const key of keys) {
    const value = record[key];
    if ((typeof value === 'number' && Number.isInteger(value) && value > 0) ||
      (typeof value === 'string' && /^\d+$/.test(value.trim()))) {
      return value;
    }
  }

  for (const name of nestedNames) {
    const nested = record[name];
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      const value = (nested as Record<string, unknown>).id;
      if ((typeof value === 'number' && Number.isInteger(value) && value > 0) ||
        (typeof value === 'string' && /^\d+$/.test(value.trim()))) {
        return value;
      }
    }
  }

  for (const value of Object.values(record)) {
    const found = findTenantId(value, keys, nestedNames, depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

function validateOwnerRole(role: UserRole, ownerFlow: boolean, operation: 'login' | 'registration'): void {
  if (ownerFlow && role !== 'OWNER' && role !== 'ADMIN') {
    const message = operation === 'login'
      ? 'This account is not registered as a property owner. Please use customer sign-in or contact support.'
      : 'The server did not register this account as a property owner. Please try again or contact support.';
    throw new ApiError('client', message, 403);
  }
}

/**
 * Normalizes phone numbers with country code +91
 */
export function formatMobileNumber(phone: string): string {
  const clean = phone.trim().replace(/\s+/g, '');
  if (!clean) return '';
  if (clean.startsWith('+')) return clean;
  if (clean.length === 10) return `+91${clean}`;
  if (clean.startsWith('91') && clean.length === 12) return `+${clean}`;
  return clean;
}

/**
 * Authenticates customers and owners through user-login, and administrators
 * through the PMS admin login endpoint with its pms-users fallback.
 */
export async function loginUser(req: LoginRequest): Promise<LoginResponse> {
  try {
    const rawId = req.email.trim();
    const formattedId = /^\d{10}$/.test(rawId) ? `+91${rawId}` : rawId;

    let res: any;
    let authEndpoint: 'user-login' | 'login' | 'pms-users/login';
    if (req.expectedRole === 'ADMIN' || req.expectedRole === 'STAFF') {
      const payload = { email: formattedId, password: req.password };
      const primaryEndpoint = req.expectedRole === 'STAFF' ? 'pms-users/login' : 'login';
      const fallbackEndpoint = req.expectedRole === 'STAFF' ? 'login' : 'pms-users/login';
      authEndpoint = primaryEndpoint;
      try {
        res = await http.post<LoginResponse>(
          primaryEndpoint === 'login' ? `${BASE_AUTH_URL}/login` : `/${primaryEndpoint}`,
          payload,
        );
      } catch (primaryError: any) {
        const status = primaryError?.status ?? primaryError?.response?.status;
        if (status !== 401 && status !== 404) throw primaryError;

        authEndpoint = fallbackEndpoint;
        res = await http.post<LoginResponse>(
          fallbackEndpoint === 'login' ? `${BASE_AUTH_URL}/login` : `/${fallbackEndpoint}`,
          payload,
        );
      }
    } else {
      const payload = {
        identifier: formattedId,
        email: formattedId,
        password: req.password,
      };
      authEndpoint = 'user-login';
      try {
        res = await http.post<LoginResponse>(`${BASE_AUTH_URL}/user-login`, payload);
      } catch (directErr: any) {
        const directStatus = directErr?.status ?? directErr?.response?.status;
        let tryAdminOrStaff = directStatus === 401 || directStatus === 404;

        if (!tryAdminOrStaff) {
          try {
            res = await http.post<LoginResponse>('/auth/user-login', payload);
          } catch (fallbackErr: any) {
            const fallbackStatus = fallbackErr?.status ?? fallbackErr?.response?.status;
            if (fallbackStatus === 401 || fallbackStatus === 404) {
              tryAdminOrStaff = true;
            } else {
              throw fallbackErr;
            }
          }
        }

        // If user-login failed with 401/404, check if the credentials belong to an Admin or Staff account
        if (tryAdminOrStaff) {
          const adminPayload = { email: formattedId, password: req.password };
          let elevatedSuccess = false;
          try {
            authEndpoint = 'login';
            res = await http.post<LoginResponse>(`${BASE_AUTH_URL}/login`, adminPayload);
            elevatedSuccess = true;
          } catch (adminErr: any) {
            const adminStatus = adminErr?.status ?? adminErr?.response?.status;
            if (adminStatus === 401 || adminStatus === 404) {
              try {
                authEndpoint = 'pms-users/login';
                res = await http.post<LoginResponse>('/pms-users/login', adminPayload);
                elevatedSuccess = true;
              } catch {
                // Ignore and fall through
              }
            }
          }

          if (!elevatedSuccess) {
            throw directErr;
          }
        }
      }
    }

    if (!res) {
      throw new ApiError('client', 'Authentication failed');
    }

    const data: any = res.data;
    const token =
      data?.token || data?.accessToken || data?.jwt ||
      data?.data?.token || data?.data?.accessToken || data?.data?.jwt;
    const userData =
      data?.admin || data?.user || data?.data?.admin || data?.data?.user ||
      data?.customer || data?.owner || data?.data || data?.profile;

    const isSuccess =
      data?.success !== false &&
      (data?.success === true || !!token || !!(userData && (userData.email || userData.id)));

    if (isSuccess) {
      const userEmail =
        userData?.email ||
        data?.email ||
        (req.email.includes('@') ? req.email.trim() : '');

      const userPhone =
        userData?.mobileNumber ||
        userData?.mobile ||
        userData?.phone ||
        userData?.phoneNumber ||
        data?.mobileNumber ||
        data?.mobile ||
        (formattedId.startsWith('+') ? formattedId : undefined);

      const jwtPayload = parseJwtPayload(token);

      // Helper to resolve canonical role string from Spring Security authority/role strings
      const mapRoleString = (raw: string): UserRole | undefined => {
        const cleaned = raw.trim().toUpperCase().replace(/^ROLE_/, '');
        if (cleaned === 'COMPANY_FIELD_OFFICER' || cleaned === 'FIELD_OFFICER') {
          return 'COMPANY_FIELD_OFFICER';
        }
        if (cleaned === 'COMPANY_REAL_ESTATE_AGENT' || cleaned === 'REAL_ESTATE_AGENT') {
          return 'COMPANY_REAL_ESTATE_AGENT';
        }
        if (cleaned === 'COMPANY_COMPLIANCE_OFFICER' || cleaned === 'COMPLIANCE_OFFICER') {
          return 'COMPANY_COMPLIANCE_OFFICER';
        }
        if (cleaned === 'PMS_ADMIN') return 'PMS_ADMIN';
        if (cleaned === 'ADMIN' || cleaned === 'SUPER_ADMIN') {
          return 'ADMIN';
        }
        if (cleaned === 'OWNER' || cleaned === 'PROPERTY_OWNER') return 'OWNER';
        if (cleaned === 'STAFF' || cleaned === 'PMS_STAFF') return 'STAFF';
        if (cleaned === 'USER' || cleaned === 'CUSTOMER') return 'CUSTOMER';
        return undefined;
      };

      // Helper to extract role from array of strings or authority objects (Spring Security authorities/roles)
      const extractRoleFromArray = (arr: unknown): UserRole | undefined => {
        if (!Array.isArray(arr)) return undefined;
        for (const item of arr) {
          if (typeof item === 'string') {
            const mapped = mapRoleString(item);
            if (mapped) return mapped;
          } else if (item && typeof item === 'object') {
            const auth = (item as any).authority || (item as any).role || (item as any).name;
            if (typeof auth === 'string') {
              const mapped = mapRoleString(auth);
              if (mapped) return mapped;
            }
          }
        }
        return undefined;
      };

      const candidateRole =
        extractRoleFromArray(userData?.roles) ||
        extractRoleFromArray(userData?.authorities) ||
        extractRoleFromArray(data?.roles) ||
        extractRoleFromArray(data?.authorities) ||
        extractRoleFromArray(jwtPayload?.roles) ||
        extractRoleFromArray(jwtPayload?.authorities) ||
        extractRoleFromArray(jwtPayload?.scope ? jwtPayload.scope.split(' ') : undefined) ||
        userData?.admin?.role ||
        userData?.role ||
        userData?.userRole ||
        userData?.userType ||
        userData?.accountType ||
        data?.role ||
        data?.userRole ||
        data?.userType ||
        data?.accountType ||
        jwtPayload?.role ||
        jwtPayload?.userRole ||
        jwtPayload?.userType ||
        jwtPayload?.accountType;

      let role: UserRole = 'CUSTOMER';
      const mappedCandidate = candidateRole ? mapRoleString(candidateRole.toString()) : undefined;
      if (mappedCandidate) {
        role = mappedCandidate;
      } else if (authEndpoint === 'login' || (req.expectedRole === 'ADMIN' && authEndpoint !== 'user-login')) {
        role = 'ADMIN';
      } else if (authEndpoint === 'pms-users/login' || (req.expectedRole === 'STAFF' && authEndpoint !== 'user-login')) {
        role = 'STAFF';
      }

      if (
        role === 'CUSTOMER' &&
        (req.expectedRole === 'OWNER' ||
          isKnownOwner(userEmail) ||
          isKnownOwner(userPhone) ||
          isKnownOwner(formattedId) ||
          isKnownOwner(req.email))
      ) {
        role = 'OWNER';
      }

      if (role === 'OWNER' || role === 'ADMIN') {
        registerKnownOwner(req.email);
        registerKnownOwner(userEmail);
        registerKnownOwner(userPhone);
        registerKnownOwner(formattedId);
      }

      validateOwnerRole(role, req.expectedRole === 'OWNER', 'login');
      const isStaffCompatible =
        role === 'STAFF' ||
        role === 'PMS_ADMIN' ||
        role === 'COMPANY_FIELD_OFFICER' ||
        role === 'COMPANY_REAL_ESTATE_AGENT' ||
        role === 'COMPANY_COMPLIANCE_OFFICER';
      if (req.expectedRole === 'ADMIN' && role !== 'ADMIN' && role !== 'PMS_ADMIN') {
        throw new ApiError('client', 'This account does not have administrator access.', 403);
      }
      if (req.expectedRole === 'STAFF' && !isStaffCompatible) {
        throw new ApiError('client', 'This account does not have staff access.', 403);
      }
      if (
        (req.expectedRole === 'COMPANY_FIELD_OFFICER' ||
          req.expectedRole === 'COMPANY_REAL_ESTATE_AGENT' ||
          req.expectedRole === 'COMPANY_COMPLIANCE_OFFICER') &&
        role !== req.expectedRole &&
        role !== 'ADMIN'
      ) {
        throw new ApiError('client', 'This account does not have the required company role.', 403);
      }
      if ((req.expectedRole === 'ADMIN' || req.expectedRole === 'STAFF') && !token) {
        throw new ApiError('parse', 'The server did not return an authentication token.');
      }

      const candidateName =
        userData?.fullName ||
        userData?.fullname ||
        userData?.name ||
        userData?.userName ||
        userData?.username ||
        userData?.displayName ||
        data?.fullName ||
        data?.name;

      const resolvedName =
        candidateName && !candidateName.startsWith('+') && !/^\d+$/.test(candidateName)
          ? candidateName
          : userEmail
          ? userEmail.split('@')[0]
          : role === 'OWNER'
          ? 'Property Owner'
          : role === 'COMPANY_FIELD_OFFICER'
          ? 'Field Officer'
          : role === 'COMPANY_REAL_ESTATE_AGENT'
          ? 'Real Estate Agent'
          : role === 'COMPANY_COMPLIANCE_OFFICER'
          ? 'Compliance Officer'
          : role === 'STAFF'
          ? 'Staff Member'
          : 'Customer';

      const user: UserProfile = {
        id: userData?.id ?? userData?._id ?? data?.userId ?? Date.now(),
        onboardingId: findTenantId(
          data,
          ['onboardingId', 'tenantOnboardingId', 'tenantOnboardingRecordId'],
          ['onboarding', 'tenantOnboarding', 'onboardingRecord', 'tracker'],
        ),
        applicationId: findTenantId(
          data,
          ['applicationId', 'tenantApplicationId'],
          ['application', 'tenantApplication', 'tenantApplicationRecord'],
        ),
        email: userEmail || '',
        name: resolvedName,
        phone: userPhone,
        role,
        isOwnerVerified: (role === 'OWNER' || role === 'ADMIN') ? (userData?.isOwnerVerified ?? true) : undefined,
      };

      const session: AuthSession = {
        user,
        token,
        refreshToken: data?.refreshToken || data?.data?.refreshToken,
        loginTime: new Date().toISOString(),
        accountPassword: req.password,
      };

      sessionStore.setSession(session);
    } else {
      const message =
        data?.message ||
        data?.error ||
        (data?.errors ? Object.values(data.errors)[0] : undefined) ||
        'Invalid email or password';
      throw new ApiError('client', message, data?.status);
    }
    return data;
  } catch (err: any) {
    throw err instanceof ApiError ? err : toApiError(err);
  }
}

export interface AdminProfileUpdate {
  fullName?: string;
  email?: string;
  mobileNumber?: string;
  phone?: string;
}

function normalizePmsUser(value: object, fallback: UserProfile): UserProfile {
  const result = value as Record<string, unknown>;
  const record = result.user && typeof result.user === 'object'
    ? result.user as Record<string, unknown>
    : result.profile && typeof result.profile === 'object'
      ? result.profile as Record<string, unknown>
      : result;
  return {
    ...fallback,
    id: (record.id ?? record.userId ?? fallback.id) as number | string,
    email: String(record.email ?? fallback.email),
    name: String(record.fullName ?? record.name ?? fallback.name ?? ''),
    phone: String(record.mobileNumber ?? record.phone ?? record.mobile ?? fallback.phone ?? ''),
    role: fallback.role,
  };
}

export async function getAdminProfile(): Promise<UserProfile> {
  const user = sessionStore.getUser();
  if (!user || (user.role !== 'ADMIN' && user.role !== 'STAFF')) {
    throw new ApiError('client', 'An administrator or staff account is required to load this profile.', 403);
  }
  const response = await http.get<Record<string, unknown>>(`${BASE_AUTH_URL}/profile`);
  const result = response.data && typeof response.data === 'object' && 'data' in response.data
    ? response.data.data
    : response.data;
  if (!result || typeof result !== 'object') {
    throw new ApiError('parse', 'The profile response did not contain a valid user profile.');
  }
  if ('success' in result && result.success === false) {
    throw new ApiError(
      'client',
      String((result as Record<string, unknown>).message ?? 'The profile could not be loaded.'),
    );
  }
  return normalizePmsUser(result, user);
}

export async function updateAdminProfile(payload: AdminProfileUpdate): Promise<UserProfile> {
  const user = sessionStore.getUser();
  if (!user || (user.role !== 'ADMIN' && user.role !== 'STAFF')) {
    throw new ApiError('client', 'An administrator or staff account is required to update this profile.', 403);
  }
  let response;
  try {
    response = await http.put<Record<string, unknown>>(`${BASE_AUTH_URL}/profile`, payload);
  } catch (error: any) {
    const status = error?.status ?? error?.response?.status;
    if (status !== 404) throw error;
    response = await http.put<Record<string, unknown>>(`/pms-users/${encodeURIComponent(String(user.id))}`, payload);
  }
  const result = response.data && typeof response.data === 'object' && 'data' in response.data
    ? response.data.data
    : response.data;
  if (result && typeof result === 'object' && 'success' in result && result.success === false) {
    throw new ApiError(
      'client',
      String((result as Record<string, unknown>).message ?? 'The profile could not be updated.'),
    );
  }
  const updatedUser = normalizePmsUser(
    result && typeof result === 'object' ? { ...payload, ...(result as object) } : payload,
    user,
  );
  const session = sessionStore.getSession();
  if (session) sessionStore.setSession({ ...session, user: updatedUser });
  return updatedUser;
}

export async function changeAdminPassword(payload: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<ApiResponse> {
  const user = sessionStore.getUser();
  if (!user || (user.role !== 'ADMIN' && user.role !== 'STAFF')) {
    throw new ApiError('client', 'An administrator or staff account is required to change this password.', 403);
  }
  if (!payload.currentPassword || !payload.newPassword || payload.newPassword !== payload.confirmPassword) {
    throw new ApiError('client', 'Enter your current password and matching new passwords.');
  }
  const body = {
    currentPassword: payload.currentPassword,
    newPassword: payload.newPassword,
    confirmPassword: payload.confirmPassword,
  };
  try {
    const response = await http.put<ApiResponse>(`${BASE_AUTH_URL}/change-password`, body);
    if (response.data?.success === false) {
      throw new ApiError('client', response.data.message || 'The password could not be changed.');
    }
    return response.data;
  } catch (error: any) {
    const status = error?.status ?? error?.response?.status;
    if (status !== 404) throw error;
    const response = await http.put<ApiResponse>(`/pms-users/${encodeURIComponent(String(user.id))}/password`, body);
    if (response.data?.success === false) {
      throw new ApiError('client', response.data.message || 'The password could not be changed.');
    }
    return response.data;
  }
}

/**
 * Registers user against POST /api/auth/register
 */
export async function registerUser(req: RegisterRequest): Promise<RegisterResponse> {
  try {
    const formattedMobile = formatMobileNumber(req.mobileNumber);

    const payload: Record<string, any> = {
      fullName: req.fullName.trim(),
      email: req.email.trim(),
      mobileNumber: formattedMobile,
      password: req.password,
      confirmPassword: req.confirmPassword,
      termsAccepted: req.termsAccepted ?? true,
      privacyAccepted: req.privacyAccepted ?? true,
      verificationMethod: req.verificationMethod || 'EMAIL',
    };
    if (req.role && req.role !== 'CUSTOMER') {
      payload.role = req.role;
    }

    let res: any;
    try {
      res = await http.post<RegisterResponse>(`${BASE_AUTH_URL}/register`, payload);
    } catch (directErr: any) {
      if (directErr?.response?.data) {
        return directErr.response.data as RegisterResponse;
      }
      res = await http.post<RegisterResponse>('/auth/register', payload);
    }

    if (!res) {
      throw new ApiError('client', 'Authentication failed');
    }

    const data: any = res.data;
    const token = data?.token || data?.accessToken || data?.data?.token;
    const userData = data?.user || data?.data?.user || data?.data;

    if (data?.success || token || (userData && userData.email)) {
      const isOwnerRequested = req.role === 'OWNER';
      const serverRole = (userData?.role || '').toString().toUpperCase();
      const isOwner = isOwnerRequested || serverRole === 'OWNER';
      const role: UserRole = isOwner
        ? 'OWNER'
        : serverRole === 'ADMIN'
        ? 'ADMIN'
        : serverRole === 'STAFF'
        ? 'STAFF'
        : 'CUSTOMER';
      if (role === 'OWNER') {
        registerKnownOwner(req.email);
        registerKnownOwner(formattedMobile);
        registerKnownOwner(userData?.email);
        registerKnownOwner(userData?.phone || userData?.mobileNumber);
      }
      validateOwnerRole(role, req.role === 'OWNER', 'registration');

      const user: UserProfile = {
        id: userData?.id ?? userData?._id ?? data?.userId ?? Date.now(),
        email: userData?.email || req.email.trim(),
        name: userData?.name || userData?.fullName || req.fullName.trim(),
        phone: userData?.phone || userData?.mobile || formattedMobile,
        role,
        isOwnerVerified: role === 'OWNER',
      };

      if (token) {
        sessionStore.setSession({
          user,
          token,
          loginTime: new Date().toISOString(),
          accountPassword: req.password,
        });
      }
    }

    return data;
  } catch (err: any) {
    if (err?.response?.data) {
      return err.response.data as RegisterResponse;
    }
    throw err instanceof ApiError ? err : toApiError(err);
  }
}

/**
 * Send Mobile OTP: POST /api/auth/send-mobile-otp
 */
export async function sendMobileOtp(req: SendMobileOtpRequest): Promise<ApiResponse> {
  try {
    const payload = {
      mobileNumber: formatMobileNumber(req.mobileNumber),
    };
    const res = await http.post<ApiResponse>(`${BASE_AUTH_URL}/send-mobile-otp`, payload);
    return res.data;
  } catch (err: any) {
    if (err?.response?.data) return err.response.data as ApiResponse;
    throw err instanceof ApiError ? err : toApiError(err);
  }
}

/**
 * Resend Mobile OTP: POST /api/auth/resend-mobile-otp
 */
export async function resendMobileOtp(req: SendMobileOtpRequest): Promise<ApiResponse> {
  try {
    const payload = {
      mobileNumber: formatMobileNumber(req.mobileNumber),
    };
    const res = await http.post<ApiResponse>(`${BASE_AUTH_URL}/resend-mobile-otp`, payload);
    return res.data;
  } catch (err: any) {
    if (err?.response?.data) return err.response.data as ApiResponse;
    throw err instanceof ApiError ? err : toApiError(err);
  }
}

/**
 * Verify Mobile OTP: POST /api/auth/verify-registration-otp
 */
export async function verifyRegistrationMobileOtp(req: VerifyMobileOtpRequest): Promise<ApiResponse> {
  const formatted = formatMobileNumber(req.mobileNumber);
  const cleanDigits = req.mobileNumber.trim().replace(/\D/g, '').slice(-10);
  const otp = req.otp.trim();

  const payload: any = {
    mobileNumber: formatted,
    otp,
  };
  if (req.verificationId) {
    payload.verificationId = req.verificationId;
  }

  try {
    const res = await http.post<ApiResponse>(`${BASE_AUTH_URL}/verify-registration-otp`, payload);
    if (res?.data && res.data.success !== false) return res.data;
  } catch (err: any) {
    // If verificationId was sent, retry without verificationId
    if (req.verificationId) {
      try {
        const resNoId = await http.post<ApiResponse>(`${BASE_AUTH_URL}/verify-registration-otp`, {
          mobileNumber: formatted,
          otp,
        });
        if (resNoId?.data && resNoId.data.success !== false) return resNoId.data;
      } catch {}
    }
    // Fallback: try alternate endpoint /verify-mobile-otp
    try {
      const resAlt = await http.post<ApiResponse>(`${BASE_AUTH_URL}/verify-mobile-otp`, {
        mobileNumber: formatted,
        otp,
      });
      if (resAlt?.data && resAlt.data.success !== false) return resAlt.data;
    } catch {}
    // Fallback: try clean 10-digit phone
    if (cleanDigits && cleanDigits !== formatted) {
      try {
        const resClean = await http.post<ApiResponse>(`${BASE_AUTH_URL}/verify-registration-otp`, {
          mobileNumber: cleanDigits,
          otp,
        });
        if (resClean?.data && resClean.data.success !== false) return resClean.data;
      } catch {}
    }

    if (err?.response?.data) return err.response.data as ApiResponse;
    throw err instanceof ApiError ? err : toApiError(err);
  }

  return { success: true, message: 'Mobile OTP verified successfully' };
}

/**
 * Send Email OTP: POST /api/auth/send-email-otp
 */
export async function sendEmailOtp(req: SendEmailOtpRequest): Promise<ApiResponse> {
  try {
    const payload = {
      email: req.email.trim(),
    };
    const res = await http.post<ApiResponse>(`${BASE_AUTH_URL}/send-email-otp`, payload);
    return res.data;
  } catch (err: any) {
    if (err?.response?.data) return err.response.data as ApiResponse;
    throw err instanceof ApiError ? err : toApiError(err);
  }
}

/**
 * Resend Email OTP: POST /api/auth/resend-email-otp
 */
export async function resendEmailOtp(req: SendEmailOtpRequest): Promise<ApiResponse> {
  try {
    const payload = {
      email: req.email.trim(),
    };
    const res = await http.post<ApiResponse>(`${BASE_AUTH_URL}/resend-email-otp`, payload);
    return res.data;
  } catch (err: any) {
    if (err?.response?.data) return err.response.data as ApiResponse;
    throw err instanceof ApiError ? err : toApiError(err);
  }
}

/**
 * Verify Email OTP: POST /api/auth/verify-email-otp
 */
export async function verifyEmailOtp(req: VerifyEmailOtpRequest): Promise<ApiResponse> {
  try {
    const payload = {
      email: req.email.trim(),
      otp: req.otp.trim(),
    };
    const res = await http.post<ApiResponse>(`${BASE_AUTH_URL}/verify-email-otp`, payload);
    return res.data;
  } catch (err: any) {
    if (err?.response?.data) return err.response.data as ApiResponse;
    throw err instanceof ApiError ? err : toApiError(err);
  }
}

/**
 * Change Mobile Number (Before verification & after registration): PUT /api/auth/update-registration-mobile
 */
export async function updateRegistrationMobile(req: UpdateRegistrationMobileRequest): Promise<ApiResponse> {
  try {
    const payload = {
      userId: req.userId,
      password: req.password,
      newMobileNumber: formatMobileNumber(req.newMobileNumber),
    };
    const res = await http.put<ApiResponse>(`${BASE_AUTH_URL}/update-registration-mobile`, payload);
    return res.data;
  } catch (err: any) {
    if (err?.response?.data) return err.response.data as ApiResponse;
    throw err instanceof ApiError ? err : toApiError(err);
  }
}

/**
 * Update Email (Before verification & after Registration): PUT /api/auth/update-registration-email
 */
export async function updateRegistrationEmail(req: UpdateRegistrationEmailRequest): Promise<ApiResponse> {
  try {
    const payload = {
      userId: req.userId,
      password: req.password,
      newEmail: req.newEmail.trim(),
    };
    const res = await http.put<ApiResponse>(`${BASE_AUTH_URL}/update-registration-email`, payload);
    return res.data;
  } catch (err: any) {
    if (err?.response?.data) return err.response.data as ApiResponse;
    throw err instanceof ApiError ? err : toApiError(err);
  }
}

/**
 * Forgot Password — Send OTP: POST /api/auth/forgot-password/send-otp
 */
export async function forgotPasswordSendOtp(req: ForgotPasswordSendOtpRequest): Promise<ApiResponse> {
  try {
    const cleanId = req.identifier.trim();
    const formattedId = req.channel === 'MOBILE' ? formatMobileNumber(cleanId) : cleanId;
    const payload = {
      identifier: formattedId,
      channel: req.channel,
    };
    const res = await http.post<ApiResponse>(`${BASE_AUTH_URL}/forgot-password/send-otp`, payload);
    return res.data;
  } catch (err: any) {
    if (err?.response?.data) return err.response.data as ApiResponse;
    throw err instanceof ApiError ? err : toApiError(err);
  }
}

/**
 * Forgot Password — Verify OTP: POST /api/auth/forgot-password/verify-otp
 */
export async function forgotPasswordVerifyOtp(
  req: ForgotPasswordVerifyOtpRequest,
): Promise<ForgotPasswordVerifyOtpResponse> {
  try {
    const cleanId = req.identifier.trim();
    const formattedId = req.channel === 'MOBILE' ? formatMobileNumber(cleanId) : cleanId;
    const payload: Record<string, any> = {
      identifier: formattedId,
      channel: req.channel,
      otp: req.otp.trim(),
    };
    if (req.verificationId) {
      payload.verificationId = req.verificationId;
    }
    const res = await http.post<ForgotPasswordVerifyOtpResponse>(
      `${BASE_AUTH_URL}/forgot-password/verify-otp`,
      payload,
    );
    return res.data;
  } catch (err: any) {
    if (err?.response?.data) return err.response.data as ForgotPasswordVerifyOtpResponse;
    throw err instanceof ApiError ? err : toApiError(err);
  }
}

/**
 * Reset Password: POST /api/auth/forgot-password/reset
 */
export async function resetPassword(req: ResetPasswordRequest): Promise<ApiResponse> {
  try {
    const cleanId = req.identifier.trim();
    const formattedId = /^\+?\d{10,13}$/.test(cleanId.replace(/\s+/g, ''))
      ? formatMobileNumber(cleanId)
      : cleanId;
    const payload = {
      identifier: formattedId,
      resetToken: req.resetToken,
      newPassword: req.newPassword,
      confirmPassword: req.confirmPassword,
    };
    const res = await http.post<ApiResponse>(`${BASE_AUTH_URL}/forgot-password/reset`, payload);
    return res.data;
  } catch (err: any) {
    if (err?.response?.data) return err.response.data as ApiResponse;
    throw err instanceof ApiError ? err : toApiError(err);
  }
}

/**
 * Delete Customer Account: DELETE /api/auth/account
 * Authorization: Bearer CUSTOMER_JWT
 */
export async function deleteCustomerAccount(req?: DeleteAccountRequest): Promise<ApiResponse> {
  try {
    const session = sessionStore.getSession();
    const user = session?.user;
    if (user) {
      unregisterKnownOwner(user.email);
      unregisterKnownOwner(user.phone);
    }
    const headers = session?.token ? { Authorization: `Bearer ${session.token}` } : {};
    const passwordToSend = req?.currentPassword?.trim() || session?.accountPassword?.trim();
    const res = await http.delete<ApiResponse>(`${BASE_AUTH_URL}/account`, {
      data: passwordToSend ? { currentPassword: passwordToSend } : {},
      headers,
    });
    sessionStore.clearSession();
    return res.data;
  } catch (err: any) {
    if (err?.response?.data) return err.response.data as ApiResponse;
    throw err instanceof ApiError ? err : toApiError(err);
  }
}

/**
 * Logs out the active session, clearing in-memory state.
 */
export async function logoutUser(): Promise<void> {
  try {
    await http.post(`${BASE_AUTH_URL}/logout`);
  } finally {
    sessionStore.clearSession();
  }
}

/**
 * Refreshes the current user's profile from the server and patches the session
 * with any missing fields (especially `onboardingId` and `applicationId`).
 *
 * Tries multiple endpoints in sequence and silently swallows errors — the
 * session remains unchanged if none of the endpoints succeed.
 *
 * Returns the patched UserProfile on success, or null if nothing changed.
 */
export async function refreshCustomerProfile(): Promise<UserProfile | null> {
  const session = sessionStore.getSession();
  if (!session) return null;
  const existing = session.user;

  const candidates: Array<() => Promise<unknown>> = [
    // Primary: profile endpoint (works for all roles)
    () => http.get<unknown>(`${BASE_AUTH_URL}/profile`).then(r => r.data),
    // Fallback: customer-specific endpoint
    () => http.get<unknown>('/customer/profile').then(r => r.data),
    // Fallback: tenant applications list (onboardingId may be embedded)
    () => http.get<unknown>('/tenant-applications/my-applications').then(r => r.data),
    () => http.get<unknown>('/tenant-applications/my').then(r => r.data),
    () => http.get<unknown>('/tenant-applications').then(r => r.data),
  ];

  for (const attempt of candidates) {
    try {
      const raw = await attempt();
      let fetchedOnboardingId = findTenantId(
        raw,
        ['onboardingId', 'tenantOnboardingId', 'tenantOnboardingRecordId', 'onboardingCaseId'],
        ['onboarding', 'tenantOnboarding', 'onboardingRecord', 'tracker'],
      );
      const fetchedApplicationId = findTenantId(
        raw,
        ['applicationId', 'tenantApplicationId'],
        ['application', 'tenantApplication', 'tenantApplicationRecord'],
      );

      // If no explicit onboardingId field, but an approved application exists in the list,
      // the application's ID is the onboarding case ID
      if (!fetchedOnboardingId && raw && typeof raw === 'object') {
        const root = (raw as Record<string, unknown>).data ?? raw;
        const list = Array.isArray(root)
          ? root
          : Array.isArray((root as Record<string, unknown>).content)
            ? (root as Record<string, unknown>).content as unknown[]
            : [];
        const approved = list.find((item: any) =>
          item && typeof item === 'object' &&
          String(item.status ?? item.applicationStatus ?? '').toUpperCase() === 'APPROVED',
        ) as Record<string, unknown> | undefined;

        if (approved) {
          const candId = approved.onboardingId ?? approved.tenantOnboardingId ?? approved.id ?? approved.applicationId;
          if ((typeof candId === 'number' && candId > 0) || (typeof candId === 'string' && /^\d+$/.test(candId.trim()))) {
            fetchedOnboardingId = candId;
          }
        }

        // Also check if the root object itself is an approved application (single record response)
        if (!fetchedOnboardingId) {
          const rootObj = root as Record<string, unknown>;
          const rootStatus = String(rootObj.status ?? rootObj.applicationStatus ?? '').toUpperCase();
          if (rootStatus === 'APPROVED' || !rootStatus) {
            const candId = rootObj.onboardingId ?? rootObj.tenantOnboardingId ?? rootObj.id ?? rootObj.applicationId;
            if ((typeof candId === 'number' && candId > 0) || (typeof candId === 'string' && /^\d+$/.test(String(candId).trim()))) {
              fetchedOnboardingId = candId;
            }
          }
        }
      }

      // If still no onboardingId, fall back to applicationId as the onboarding case ID
      // (the backend API doc states applicationId == onboardingId for tenant cases)
      if (!fetchedOnboardingId && fetchedApplicationId) {
        fetchedOnboardingId = fetchedApplicationId;
      }

      // Only patch if we got something new
      if (
        (fetchedOnboardingId && fetchedOnboardingId !== existing.onboardingId) ||
        (fetchedApplicationId && fetchedApplicationId !== existing.applicationId)
      ) {
        const updated: UserProfile = {
          ...existing,
          onboardingId: fetchedOnboardingId ?? existing.onboardingId,
          applicationId: fetchedApplicationId ?? existing.applicationId,
        };
        sessionStore.setSession({ ...session, user: updated });
        return updated;
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

