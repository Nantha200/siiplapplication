import {
  canAccessAdminScreen,
  canPerformAdminAction,
  getRoleLandingRoute,
  isScreenReadOnly,
  normalizeUserRole,
} from './pmsAccess';

describe('pmsAccess RBAC', () => {
  test('normalizeUserRole strips ROLE_ prefix and reads role/userRole/roles[0]', () => {
    expect(normalizeUserRole({ role: 'ROLE_ADMIN' })).toBe('ADMIN');
    expect(normalizeUserRole({ userRole: 'role_company_compliance_officer' })).toBe(
      'COMPANY_COMPLIANCE_OFFICER',
    );
    expect(normalizeUserRole({ roles: ['ROLE_COMPANY_FIELD_OFFICER'] })).toBe(
      'COMPANY_FIELD_OFFICER',
    );
    expect(normalizeUserRole('ROLE_COMPANY_REAL_ESTATE_AGENT')).toBe(
      'COMPANY_REAL_ESTATE_AGENT',
    );
    expect(normalizeUserRole(null)).toBe('');
  });

  test('getRoleLandingRoute routes each role to its workspace', () => {
    expect(getRoleLandingRoute('ADMIN').name).toBe('PmsAdminTabs');
    expect(getRoleLandingRoute('PMS_ADMIN').name).toBe('PmsAdminTabs');
    expect(getRoleLandingRoute('STAFF').name).toBe('PmsStaffTabs');
    expect(getRoleLandingRoute('COMPANY_REAL_ESTATE_AGENT').name).toBe('PmsStaffTabs');
    expect(getRoleLandingRoute('COMPANY_FIELD_OFFICER').name).toBe('PmsStaffTabs');
    expect(getRoleLandingRoute('COMPANY_COMPLIANCE_OFFICER').name).toBe('PmsStaffTabs');
    expect(getRoleLandingRoute('USER').name).toBe('Tabs');
    expect(getRoleLandingRoute('').name).toBe('Onboarding');
  });

  test('ADMIN vs PMS_ADMIN screen access', () => {
    expect(canAccessAdminScreen('ADMIN', 'AdminProjects')).toBe(true);
    expect(canAccessAdminScreen('PMS_ADMIN', 'AdminProjects')).toBe(false);
    expect(canAccessAdminScreen('PMS_ADMIN', 'AdminStaff')).toBe(true);
    expect(canAccessAdminScreen('PMS_ADMIN', 'AdminApplications')).toBe(true);
  });

  test('COMPANY_REAL_ESTATE_AGENT hides Buy/Sell, Interested, and Tenant Onboarding', () => {
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminProperties')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminRent')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminLease')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminEnquiries')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminVisits')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminStaff')).toBe(true);

    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminProjects')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminInterests')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminApplications')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminKyc')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminAgreements')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminPayments')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminMoveIn')).toBe(false);
  });

  test('COMPANY_FIELD_OFFICER hides Buy/Sell and Staff Management', () => {
    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminApplications')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminTenants')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminKyc')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminAgreements')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminPayments')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminMoveIn')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminVisits')).toBe(true);

    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminProjects')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminStaff')).toBe(false);
  });

  test('COMPANY_COMPLIANCE_OFFICER only accesses Property Review Tracker & Read-Only Agreements', () => {
    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminPropertyReviewTracker')).toBe(true);
    expect(isScreenReadOnly('COMPANY_COMPLIANCE_OFFICER', 'AdminPropertyReviewTracker')).toBe(false);

    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminAgreements')).toBe(true);
    expect(isScreenReadOnly('COMPANY_COMPLIANCE_OFFICER', 'AdminAgreements')).toBe(true);
    expect(canPerformAdminAction('COMPANY_COMPLIANCE_OFFICER', 'AdminAgreements', 'create')).toBe(false);

    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminApplications')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminKyc')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminPayments')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminMoveIn')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminStaff')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminProjects')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminProperties')).toBe(false);
  });
});
