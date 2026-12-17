import {
  canAccessAdminScreen,
  canPerformAdminAction,
  canSee,
  getRoleLandingRoute,
  getVisibleNavGroups,
  isItemVisible,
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

  test('canSee and isItemVisible follow sidebar visibility rules', () => {
    expect(canSee(undefined, 'COMPANY_COMPLIANCE_OFFICER')).toBe(true);
    expect(canSee(['ADMIN', 'COMPANY_FIELD_OFFICER'], 'COMPANY_FIELD_OFFICER')).toBe(true);
    expect(canSee(['ADMIN', 'COMPANY_FIELD_OFFICER'], 'COMPANY_REAL_ESTATE_AGENT')).toBe(false);
    expect(isItemVisible({ hidden: true }, 'ADMIN')).toBe(false);
    expect(isItemVisible({ hidden: false, roles: ['ADMIN'] }, 'ADMIN')).toBe(true);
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

  test('COMPANY_REAL_ESTATE_AGENT sees Property Portfolio (all items) and Agreements/Forms only', () => {
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminProperties')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminInterests')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminEnquiries')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminVisits')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminAgreements')).toBe(true);

    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminApplications')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminKyc')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminPayments')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminMoveIn')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminUsers')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminStaff')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_REAL_ESTATE_AGENT', 'AdminTestimonials')).toBe(false);
  });

  test('COMPANY_FIELD_OFFICER sees Property Listings, Staff Management, and Agreements/Forms', () => {
    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminProperties')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminStaff')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminAgreements')).toBe(true);

    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminInterests')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminEnquiries')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminVisits')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminApplications')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminUsers')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_FIELD_OFFICER', 'AdminTestimonials')).toBe(false);

    const groups = getVisibleNavGroups('COMPANY_FIELD_OFFICER');
    const itemIds = groups.flatMap(g => g.items.map(i => i.id));
    expect(itemIds).toContain('property-listings');
    expect(itemIds).toContain('staff-management');
    expect(itemIds).toContain('agreements-forms-entry');
    expect(itemIds).not.toContain('interested');
    expect(itemIds).not.toContain('applications');
  });

  test('COMPANY_COMPLIANCE_OFFICER sees Property Listings and Agreements/Forms (read-only)', () => {
    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminProperties')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminPropertyReviewTracker')).toBe(true);
    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminAgreements')).toBe(true);
    expect(isScreenReadOnly('COMPANY_COMPLIANCE_OFFICER', 'AdminAgreements')).toBe(true);
    expect(canPerformAdminAction('COMPANY_COMPLIANCE_OFFICER', 'AdminAgreements', 'create')).toBe(false);

    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminInterests')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminEnquiries')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminVisits')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminApplications')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminStaff')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminUsers')).toBe(false);
    expect(canAccessAdminScreen('COMPANY_COMPLIANCE_OFFICER', 'AdminTestimonials')).toBe(false);

    const groups = getVisibleNavGroups('COMPANY_COMPLIANCE_OFFICER');
    const itemIds = groups.flatMap(g => g.items.map(i => i.id));
    expect(itemIds).toEqual([
      'property-listings',
      'property-review-tracker',
      'agreements-forms-entry',
    ]);
  });
});
