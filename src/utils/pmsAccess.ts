import type { CompanyPropertyRole, UserRole } from '../types/auth';
import type { RootStackParamList } from '../types/navigation';

export type PmsRole =
  | 'ADMIN'
  | 'PMS_ADMIN'
  | 'STAFF'
  | 'COMPANY_REAL_ESTATE_AGENT'
  | 'COMPANY_FIELD_OFFICER'
  | 'COMPANY_COMPLIANCE_OFFICER';

export const COMPANY_PROPERTY_ROLES: readonly CompanyPropertyRole[] = [
  'COMPANY_FIELD_OFFICER',
  'COMPANY_REAL_ESTATE_AGENT',
  'COMPANY_COMPLIANCE_OFFICER',
] as const;

export function cleanRole(raw: string | null | undefined): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/^ROLE_/, '');
}

export function normalizeUserRole(
  input:
    | { role?: unknown; userRole?: unknown; roles?: unknown[] }
    | Record<string, unknown>
    | string
    | null
    | undefined,
): string {
  if (typeof input === 'string' || input === null || input === undefined) {
    return cleanRole(input);
  }
  const rec = input as Record<string, unknown>;
  const rolesArr = Array.isArray(rec.roles) ? rec.roles : undefined;
  const rawRole = rec.role ?? rec.userRole ?? rolesArr?.[0];
  return cleanRole(typeof rawRole === 'string' ? rawRole : String(rawRole ?? ''));
}

export function isCompanyPropertyRole(
  role: UserRole | string | null | undefined,
): role is CompanyPropertyRole {
  const r = cleanRole(role);
  return (
    r === 'COMPANY_FIELD_OFFICER' ||
    r === 'COMPANY_REAL_ESTATE_AGENT' ||
    r === 'COMPANY_COMPLIANCE_OFFICER'
  );
}

export function isPmsPortalRole(role: UserRole | string | null | undefined): boolean {
  const r = cleanRole(role);
  return r === 'ADMIN' || r === 'PMS_ADMIN' || r === 'STAFF' || isCompanyPropertyRole(r);
}

export function hasPmsRole(
  actual: UserRole | string | null | undefined,
  expected: 'ADMIN' | 'STAFF',
): boolean {
  const r = cleanRole(actual);
  if (r === 'ADMIN') return true;
  if (expected === 'STAFF' && (r === 'PMS_ADMIN' || isCompanyPropertyRole(r))) return true;
  return r === expected;
}

export interface PropertyCapabilities {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canSubmitForVerification: boolean;
  canVerify: boolean;
  canRequestChanges: boolean;
  canApprove: boolean;
  canPublish: boolean;
  canReject: boolean;
  canMoveToPending: boolean;
  canResubmit: boolean;
  canToggleOccupancy: boolean;
  canViewReviewHistory: boolean;
  canViewGlobalReviewTracker: boolean;
}

export function getPropertyCapabilities(
  role: UserRole | string | null | undefined,
): PropertyCapabilities {
  const r = cleanRole(role);
  const isAdmin = r === 'ADMIN';
  const isAgent = r === 'COMPANY_REAL_ESTATE_AGENT';
  const isFo = r === 'COMPANY_FIELD_OFFICER';
  const isCompliance = r === 'COMPANY_COMPLIANCE_OFFICER';
  const isStaff = r === 'STAFF';

  return {
    canView: isAdmin || isAgent || isFo || isCompliance || isStaff,
    canCreate: isAdmin || isAgent || isFo,
    canEdit: isAdmin || isAgent || isFo,
    canDelete: isAdmin || isAgent,
    canSubmitForVerification: isAdmin || isAgent,
    canVerify: isAdmin || isFo,
    canRequestChanges: isAdmin || isFo,
    canApprove: isAdmin || isFo,
    canPublish: isAdmin || isFo,
    canReject: isAdmin || isFo,
    canMoveToPending: isAdmin,
    canResubmit: isAgent,
    canToggleOccupancy: isAdmin || isAgent || isFo,
    canViewReviewHistory: isAdmin || isAgent || isFo || isCompliance,
    canViewGlobalReviewTracker: isCompliance,
  };
}

export function isStrictAdminRole(role: UserRole | string | null | undefined): boolean {
  return cleanRole(role) === 'ADMIN';
}

export function isAdminOrPmsAdminRole(role: UserRole | string | null | undefined): boolean {
  const r = cleanRole(role);
  return r === 'ADMIN' || r === 'PMS_ADMIN';
}

export function isStaffRole(role: UserRole | string | null | undefined): boolean {
  return cleanRole(role) === 'STAFF';
}

export function isTenantOnboardingOperatorRole(role: UserRole | string | null | undefined): boolean {
  const r = cleanRole(role);
  return r === 'ADMIN' || r === 'PMS_ADMIN' || r === 'STAFF';
}

export function isComplianceOfficerRole(role: UserRole | string | null | undefined): boolean {
  return cleanRole(role) === 'COMPANY_COMPLIANCE_OFFICER';
}

export interface PropertyInterestCapabilities {
  canViewAllInterests: boolean;
  canViewMyFollowups: boolean;
  canAssignStaff: boolean;
  canAddFollowup: boolean;
  canViewHistory: boolean;
  canInvite: boolean;
  canVisit: boolean;
}

export function getPropertyInterestCapabilities(
  role: UserRole | string | null | undefined,
): PropertyInterestCapabilities {
  const r = cleanRole(role);
  const isStrictAdmin = r === 'ADMIN';
  const isStaffOperator = r === 'STAFF' || r === 'PMS_ADMIN';

  return {
    canViewAllInterests: isStrictAdmin,
    canViewMyFollowups: isStaffOperator,
    canAssignStaff: isStrictAdmin,
    canAddFollowup: isStaffOperator,
    canViewHistory: isStaffOperator,
    canInvite: isStrictAdmin || r === 'PMS_ADMIN',
    canVisit: isStrictAdmin || isStaffOperator,
  };
}

export function formatPmsRoleLabel(role: UserRole | string | null | undefined): string {
  switch (cleanRole(role)) {
    case 'ADMIN':
      return 'CEO / Admin';
    case 'PMS_ADMIN':
      return 'PMS Admin';
    case 'COMPANY_FIELD_OFFICER':
      return 'Field Officer';
    case 'COMPANY_REAL_ESTATE_AGENT':
      return 'Real Estate Agent';
    case 'COMPANY_COMPLIANCE_OFFICER':
      return 'Compliance Officer';
    case 'STAFF':
      return 'Staff';
    default:
      return String(role ?? 'User');
  }
}

export function getRoleLandingRoute(
  role: UserRole | string | null | undefined,
): { name: 'PmsAdminTabs' | 'PmsStaffTabs' | 'Tabs' | 'Onboarding' } {
  const r = cleanRole(role);
  if (r === 'ADMIN' || r === 'PMS_ADMIN') {
    return { name: 'PmsAdminTabs' };
  }
  if (
    r === 'STAFF' ||
    r === 'COMPANY_REAL_ESTATE_AGENT' ||
    r === 'COMPANY_FIELD_OFFICER' ||
    r === 'COMPANY_COMPLIANCE_OFFICER'
  ) {
    return { name: 'PmsStaffTabs' };
  }
  return r ? { name: 'Tabs' } : { name: 'Onboarding' };
}

const AGENT_ALLOWED_SCREENS = new Set<string>([
  'AdminDashboard',
  'StaffDashboard',
  'AdminProperties',
  'AdminRent',
  'AdminLease',
  'AdminEnquiries',
  'AdminRentEnquiries',
  'AdminLeaseEnquiries',
  'AdminVisits',
  'AdminStaff',
  'AdminPropertyReviewTracker',
]);

const FIELD_OFFICER_ALLOWED_SCREENS = new Set<string>([
  'AdminDashboard',
  'StaffDashboard',
  'AdminProperties',
  'AdminRent',
  'AdminLease',
  'AdminInterests',
  'AdminEnquiries',
  'AdminRentEnquiries',
  'AdminLeaseEnquiries',
  'AdminVisits',
  'AdminTenants',
  'AdminApplications',
  'AdminInvitations',
  'AdminKyc',
  'AdminAgreements',
  'AdminPayments',
  'AdminMoveIn',
  'AdminPropertyReviewTracker',
]);

const COMPLIANCE_ALLOWED_SCREENS = new Set<string>([
  'AdminPropertyReviewTracker',
  'AdminAgreements',
]);

const STAFF_ALLOWED_SCREENS = new Set<string>([
  'StaffDashboard',
  'AdminProperties',
  'AdminRent',
  'AdminLease',
  'AdminInterests',
  'AdminEnquiries',
  'AdminRentEnquiries',
  'AdminLeaseEnquiries',
  'AdminVisits',
  'AdminTenants',
  'AdminApplications',
  'AdminKyc',
  'AdminAgreements',
  'AdminPayments',
  'AdminMoveIn',
]);

export function canAccessAdminScreen(
  role: UserRole | string | null | undefined,
  screenName: keyof RootStackParamList | string,
): boolean {
  const r = cleanRole(role);
  const name = String(screenName);

  if (r === 'ADMIN') return true;

  if (r === 'PMS_ADMIN') {
    return name !== 'AdminProjects';
  }

  if (r === 'COMPANY_REAL_ESTATE_AGENT') {
    return AGENT_ALLOWED_SCREENS.has(name);
  }

  if (r === 'COMPANY_FIELD_OFFICER') {
    return FIELD_OFFICER_ALLOWED_SCREENS.has(name);
  }

  if (r === 'COMPANY_COMPLIANCE_OFFICER') {
    return COMPLIANCE_ALLOWED_SCREENS.has(name);
  }

  if (r === 'STAFF') {
    return STAFF_ALLOWED_SCREENS.has(name);
  }

  return false;
}

export function isScreenReadOnly(
  role: UserRole | string | null | undefined,
  screenName: keyof RootStackParamList | string,
): boolean {
  const r = cleanRole(role);
  const name = String(screenName);

  if (r === 'COMPANY_COMPLIANCE_OFFICER' && name === 'AdminAgreements') {
    return true;
  }

  return false;
}

export function canPerformAdminAction(
  role: UserRole | string | null | undefined,
  screenName: keyof RootStackParamList | string,
  _action?: string,
): boolean {
  if (!canAccessAdminScreen(role, screenName)) return false;
  if (isScreenReadOnly(role, screenName)) return false;
  return true;
}
