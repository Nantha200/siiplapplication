jest.mock('./client', () => ({
  apiGet: jest.fn(),
  extractList: jest.fn((v: unknown) => (Array.isArray(v) ? v : [])),
  http: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
  },
}));

jest.mock('./auth', () => ({
  sessionStore: {
    getUser: jest.fn(),
  },
}));

import { apiGet, http } from './client';
import { sessionStore } from './auth';
import {
  approveAndPublishUnifiedProperty,
  createUnifiedProperty,
  getGlobalComplianceReviewHistory,
  getUnifiedPropertyReviewHistory,
  initializePropertyLegalVerification,
  listUnifiedProperties,
  moveUnifiedPropertyToPending,
  rejectUnifiedProperty,
  resubmitPropertyAfterChanges,
  submitPropertyForVerification,
  submitPropertyLegalFoDecision,
  submitUnifiedBatchReview,
  unpublishUnifiedProperty,
  uploadUnifiedPropertyAgreement,
  uploadUnifiedPropertyMedia,
  verifyUnifiedProperty,
} from './unifiedProperties';
import { cleanRole, getPropertyCapabilities } from '../utils/pmsAccess';
import {
  buildUnifiedPropertyCreatePayload,
  createInitialUnifiedFormState,
  validateAgreementUploadCandidate,
  validateMediaUploadCandidate,
  validateUnifiedPropertyForm,
} from '../utils/unifiedPropertyOptions';

const mockedApiGet = apiGet as jest.MockedFunction<typeof apiGet>;
const mockedHttp = http as jest.Mocked<typeof http>;
const mockedSessionStore = sessionStore as jest.Mocked<typeof sessionStore>;

describe('unifiedProperties API and validations', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedSessionStore.getUser.mockReturnValue({
      id: 1,
      email: 'admin@example.com',
      role: 'ADMIN',
    });
  });

  it('validates unified property form rules strictly', () => {
    const form = createInitialUnifiedFormState();
    form.providerName = 'Owner One';
    form.providerPhone = '5123456789'; // invalid start digit
    form.providerEmail = 'owner@example.com';
    form.providerLocation = 'Bengaluru';
    form.propertyType = 'Independent House';
    form.fullAddress = '12 MG Road';
    form.area = 'Indiranagar';
    form.state = 'Karnataka';
    form.city = 'Bengaluru';
    form.pincode = '560038';
    form.monthlyRent = '25000';
    form.amenities = 'Parking';

    expect(validateUnifiedPropertyForm(form, 'create')).toContain('6-9');

    form.providerPhone = '9876543210';
    form.pincode = '5600';
    expect(validateUnifiedPropertyForm(form, 'create')).toContain('6 digits');

    form.pincode = '560038';
    form.lookingFor = 'RENT';
    form.monthlyRent = '0';
    expect(validateUnifiedPropertyForm(form, 'create')).toContain('Monthly rent');

    form.lookingFor = 'LEASE';
    expect(validateUnifiedPropertyForm(form, 'create')).toBeNull();
    const payload = buildUnifiedPropertyCreatePayload(form);
    expect(payload.property.monthlyRent).toBeUndefined();
    expect(payload.property.listingType).toBe('LEASE');
  });

  it('validates media and agreement upload rules', () => {
    expect(
      validateMediaUploadCandidate(
        { name: 'big.jpg', size: 11 * 1024 * 1024, type: 'image/jpeg' },
        'IMAGE',
        0,
        0,
      ),
    ).toContain('10 MB');

    expect(
      validateMediaUploadCandidate(
        { name: 'clip.avi', size: 1024, type: 'video/x-msvideo' },
        'VIDEO',
        0,
        0,
      ),
    ).toContain('MP4 or MOV');

    expect(
      validateAgreementUploadCandidate('', {
        name: 'agr.pdf',
        size: 1000,
        type: 'application/pdf',
      }),
    ).toContain('title');

    expect(
      validateAgreementUploadCandidate('Owner NOC', {
        name: 'agr.txt',
        size: 1000,
        type: 'text/plain',
      }),
    ).toContain('PDF, DOC, or DOCX');
  });

  it('routes agent vs admin endpoints properly', async () => {
    mockedApiGet.mockResolvedValueOnce([] as never);
    await listUnifiedProperties('COMPANY_REAL_ESTATE_AGENT');
    expect(mockedApiGet).toHaveBeenCalledWith('/agent/properties');

    mockedApiGet.mockResolvedValueOnce([] as never);
    await listUnifiedProperties('ADMIN');
    expect(mockedApiGet).toHaveBeenCalledWith('/admin/properties');

    mockedHttp.post.mockResolvedValueOnce({
      data: { success: true, propertyId: 901 },
    } as never);
    const created = await createUnifiedProperty(
      { provider: { name: 'A' }, property: { propertyType: 'Villa' } },
      'COMPANY_REAL_ESTATE_AGENT',
    );
    expect(created.propertyId).toBe(901);
    expect(mockedHttp.post).toHaveBeenCalledWith('/agent/properties', {
      provider: { name: 'A' },
      property: { propertyType: 'Villa' },
    });
  });

  it('uploads media & agreements and calls verification/review/legal endpoints', async () => {
    mockedHttp.post.mockResolvedValue({ data: { success: true } } as never);
    mockedHttp.put.mockResolvedValue({ data: { success: true } } as never);

    await uploadUnifiedPropertyMedia(
      901,
      {
        file: { uri: 'file:///a.jpg', name: 'a.jpg', type: 'image/jpeg' },
        mediaType: 'IMAGE',
        displayOrder: 1,
        isPrimary: true,
      },
      'ADMIN',
    );
    expect(mockedHttp.post).toHaveBeenCalledWith(
      '/admin/properties/901/upload-media',
      expect.any(FormData),
      expect.objectContaining({ headers: { 'Content-Type': 'multipart/form-data' } }),
    );

    await uploadUnifiedPropertyAgreement(
      901,
      {
        title: 'Owner Agreement',
        file: { uri: 'file:///a.pdf', name: 'a.pdf', type: 'application/pdf' },
      },
      'COMPANY_REAL_ESTATE_AGENT',
    );
    expect(mockedHttp.post).toHaveBeenCalledWith(
      '/agent/properties/901/agreements',
      expect.any(FormData),
      expect.objectContaining({ headers: { 'Content-Type': 'multipart/form-data' } }),
    );

    await submitPropertyForVerification(901, 'RENT', 'Ready', 'COMPANY_REAL_ESTATE_AGENT');
    expect(mockedHttp.put).toHaveBeenCalledWith(
      '/agent/rent/901/submit-for-verification',
      { note: 'Ready' },
    );

    await resubmitPropertyAfterChanges(901, 'LEASE', 'Fixed photo');
    expect(mockedHttp.put).toHaveBeenCalledWith('/agent/lease/901/resubmit', {
      note: 'Fixed photo',
    });

    await submitUnifiedBatchReview('RENT', 901, {
      action: 'VERIFIED',
      mediaReviews: [{ mediaId: 10, action: 'APPROVED' }],
    });
    expect(mockedHttp.post).toHaveBeenCalledWith('/admin/rent/901/review', {
      action: 'VERIFIED',
      note: undefined,
      mediaReviews: [{ mediaId: 10, action: 'APPROVED' }],
    });

    await verifyUnifiedProperty(901, 'RENT', true);
    expect(mockedHttp.put).toHaveBeenCalledWith('/admin/rent/901/verify', {
      verified: true,
    });

    await approveAndPublishUnifiedProperty(901);
    expect(mockedHttp.put).toHaveBeenCalledWith(
      '/admin/properties/901/approve-and-publish',
      undefined,
    );

    await unpublishUnifiedProperty(901, 'LEASE');
    expect(mockedHttp.put).toHaveBeenCalledWith('/admin/lease/901/unpublish', {
      publish: false,
    });

    await rejectUnifiedProperty(901, 'RENT', 'Incomplete docs');
    expect(mockedHttp.put).toHaveBeenCalledWith('/admin/rent/901/reject', {
      reason: 'Incomplete docs',
      note: 'Incomplete docs',
    });

    await moveUnifiedPropertyToPending(901, 'RENT');
    expect(mockedHttp.put).toHaveBeenCalledWith(
      '/admin/rent/901/pending',
      undefined,
    );

    mockedApiGet.mockResolvedValueOnce([] as never);
    await getGlobalComplianceReviewHistory('LEASE');
    expect(mockedApiGet).toHaveBeenCalledWith('/admin/property-review-history', {
      params: { propertyType: 'LEASE' },
    });

    await initializePropertyLegalVerification(901);
    expect(mockedHttp.post).toHaveBeenCalledWith(
      '/admin/legal-verifications/901/initialize',
    );

    await submitPropertyLegalFoDecision(901, {
      decision: 'APPROVED',
      note: 'All docs clear',
    });
    expect(mockedHttp.post).toHaveBeenCalledWith(
      '/admin/legal-verifications/901/fo-decision',
      { decision: 'APPROVED', note: 'All docs clear' },
    );

    mockedApiGet.mockResolvedValueOnce([] as never);
    await getUnifiedPropertyReviewHistory('RENT', 901, 'COMPANY_REAL_ESTATE_AGENT', 55);
    expect(mockedApiGet).toHaveBeenCalledWith(
      '/agent/rent/901/media/55/review-history',
    );
  });

  it('normalizes ROLE_ prefixes and computes centralized role capabilities', () => {
    expect(cleanRole('ROLE_ADMIN')).toBe('ADMIN');
    expect(cleanRole(' role_company_field_officer ')).toBe('COMPANY_FIELD_OFFICER');

    const adminCaps = getPropertyCapabilities('ADMIN');
    expect(adminCaps.canCreate).toBe(true);
    expect(adminCaps.canVerify).toBe(true);
    expect(adminCaps.canMoveToPending).toBe(true);
    expect(adminCaps.canResubmit).toBe(false);

    const agentCaps = getPropertyCapabilities('COMPANY_REAL_ESTATE_AGENT');
    expect(agentCaps.canCreate).toBe(true);
    expect(agentCaps.canSubmitForVerification).toBe(true);
    expect(agentCaps.canResubmit).toBe(true);
    expect(agentCaps.canPublish).toBe(false);
    expect(agentCaps.canMoveToPending).toBe(false);

    const foCaps = getPropertyCapabilities('COMPANY_FIELD_OFFICER');
    expect(foCaps.canVerify).toBe(true);
    expect(foCaps.canPublish).toBe(true);
    expect(foCaps.canDelete).toBe(false);
    expect(foCaps.canMoveToPending).toBe(false);

    const complianceCaps = getPropertyCapabilities('COMPANY_COMPLIANCE_OFFICER');
    expect(complianceCaps.canView).toBe(true);
    expect(complianceCaps.canCreate).toBe(false);
    expect(complianceCaps.canViewGlobalReviewTracker).toBe(true);
  });
});
