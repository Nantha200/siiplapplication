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

export interface NavMenuItem {
  id: string;
  title: string;
  subtitle: string;
  screen: keyof RootStackParamList;
  icon: string;
  roles?: readonly string[];
  hidden?: boolean;
  children?: readonly NavMenuItem[];
}

export interface NavMenuGroup {
  id: string;
  title: string;
  roles?: readonly string[];
  items: readonly NavMenuItem[];
}

export const canSee = (
  roles: readonly string[] | undefined,
  currentRole: string,
): boolean => !roles || roles.includes(currentRole);

export const isItemVisible = (
  item: { hidden?: boolean; roles?: readonly string[] },
  currentRole: string,
): boolean => !item.hidden && canSee(item.roles, currentRole);

export const ADMIN_NAV_GROUPS: readonly NavMenuGroup[] = [
  {
    id: 'property-portfolio',
    title: 'PROPERTY PORTFOLIO',
    items: [
      {
        id: 'property-listings',
        title: 'Property Listings',
        subtitle: 'Rent & Lease listings portfolio',
        screen: 'AdminProperties',
        icon: 'building',
      },
      {
        id: 'property-review-tracker',
        title: 'Property Review Tracker',
        subtitle: 'Verify RENT/LEASE details, media, and publication',
        screen: 'AdminPropertyReviewTracker',
        icon: 'shield',
      },
      {
        id: 'interested',
        title: 'Interested',
        subtitle: 'Customer property interests & follow-ups',
        screen: 'AdminInterests',
        icon: 'heart',
        roles: ['ADMIN', 'PMS_ADMIN', 'STAFF', 'COMPANY_REAL_ESTATE_AGENT'],
      },
      {
        id: 'enquiries',
        title: 'Enquiries',
        subtitle: 'Rent, lease & customer enquiries',
        screen: 'AdminEnquiries',
        icon: 'mail',
        roles: ['ADMIN', 'PMS_ADMIN', 'STAFF', 'COMPANY_REAL_ESTATE_AGENT'],
      },
      {
        id: 'property-visits',
        title: 'Property Visits',
        subtitle: 'Upcoming and recent property visits',
        screen: 'AdminVisits',
        icon: 'calendar',
        roles: ['ADMIN', 'PMS_ADMIN', 'STAFF', 'COMPANY_REAL_ESTATE_AGENT'],
      },
    ],
  },
  {
    id: 'tenant-onboarding',
    title: 'TENANT ONBOARDING',
    roles: ['ADMIN', 'PMS_ADMIN', 'STAFF'],
    items: [
      {
        id: 'invitations',
        title: 'Invitations',
        subtitle: 'Send & track tenant invitations',
        screen: 'AdminInvitations',
        icon: 'handshake',
      },
      {
        id: 'applications',
        title: 'Applications',
        subtitle: 'Review, approve, or reject applications',
        screen: 'AdminApplications',
        icon: 'fileText',
      },
      {
        id: 'kyc-documents',
        title: 'KYC Documents',
        subtitle: 'Document & identity checks',
        screen: 'AdminKyc',
        icon: 'shield',
      },
      {
        id: 'agreements',
        title: 'Agreements',
        subtitle: 'Digital rental & lease contracts',
        screen: 'AdminAgreements',
        icon: 'fileText',
      },
      {
        id: 'payments',
        title: 'Payments',
        subtitle: 'Invoices, dues & collections',
        screen: 'AdminPayments',
        icon: 'creditCard',
      },
      {
        id: 'move-in',
        title: 'Move In',
        subtitle: 'Handover & move-in checklists',
        screen: 'AdminMoveIn',
        icon: 'key',
      },
      {
        id: 'lifecycle-tracker',
        title: 'Lifecycle Tracker',
        subtitle: 'Active tenant lifecycle & moves',
        screen: 'AdminTenants',
        icon: 'layers',
      },
    ],
  },
  {
    id: 'operations-content',
    title: 'OPERATIONS & CONTENT',
    items: [
      {
        id: 'users',
        title: 'Users',
        subtitle: 'Registered user accounts',
        screen: 'AdminUsers',
        icon: 'user',
        roles: ['ADMIN', 'PMS_ADMIN'],
      },
      {
        id: 'staff-management',
        title: 'Staff Management',
        subtitle: 'Staff accounts and access permissions',
        screen: 'AdminStaff',
        icon: 'users',
        roles: ['ADMIN', 'PMS_ADMIN', 'COMPANY_FIELD_OFFICER'],
      },
      {
        id: 'testimonials-reviews',
        title: 'Testimonials & Reviews',
        subtitle: 'Customer testimonials & viewing tracker',
        screen: 'AdminTestimonials',
        icon: 'star',
        roles: ['ADMIN', 'PMS_ADMIN'],
      },
      {
        id: 'viewing-tracker',
        title: 'Customer Viewing Tracker',
        subtitle: 'Review customer viewing, search, and visit activity',
        screen: 'AdminCustomerViewingTracker',
        icon: 'eye',
        roles: ['ADMIN', 'PMS_ADMIN'],
      },
    ],
  },
  {
    id: 'agreements-forms',
    title: 'AGREEMENTS / FORMS',
    items: [
      {
        id: 'agreements-forms-entry',
        title: 'Agreements / Forms',
        subtitle: 'Compliance agreements & property forms',
        screen: 'AdminAgreements',
        icon: 'fileText',
      },
    ],
  },
] as const;

export function getVisibleNavGroups(role: UserRole | string | null | undefined): {
  id: string;
  title: string;
  items: NavMenuItem[];
}[] {
  const currentRole = cleanRole(role);
  return ADMIN_NAV_GROUPS
    .filter(group => canSee(group.roles, currentRole))
    .map(group => ({
      id: group.id,
      title: group.title,
      items: group.items
        .filter(item => isItemVisible(item, currentRole))
        .map(item => ({
          ...item,
          children: item.children
            ? item.children.filter(child => canSee(child.roles, currentRole))
            : undefined,
        })),
    }))
    .filter(group => group.items.length > 0);
}

const AGENT_ALLOWED_SCREENS = new Set<string>([
  'AdminDashboard',
  'StaffDashboard',
  'AdminProperties',
  'AdminRent',
  'AdminLease',
  'AdminPropertyReviewTracker',
  'AdminInterests',
  'AdminEnquiries',
  'AdminRentEnquiries',
  'AdminLeaseEnquiries',
  'AdminVisits',
  'AdminAgreements',
]);

const FIELD_OFFICER_ALLOWED_SCREENS = new Set<string>([
  'AdminDashboard',
  'StaffDashboard',
  'AdminProperties',
  'AdminRent',
  'AdminLease',
  'AdminPropertyReviewTracker',
  'AdminStaff',
  'AdminAgreements',
]);

const COMPLIANCE_ALLOWED_SCREENS = new Set<string>([
  'AdminProperties',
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
