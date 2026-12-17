jest.mock('./client', () => ({
  apiGet: jest.fn(),
  extractList: jest.fn(),
  http: { request: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));

import { apiGet, extractList, http } from './client';
import {
  createPmsAdminRecord,
  deletePmsAdminPropertyMedia,
  getPmsAdminRecordDetail,
  getPmsAdminPropertyMedia,
  getPmsInterestedCustomers,
  updatePmsAdminPropertyMedia,
  updatePmsAdminRecord,
} from './pmsAdmin';

const mockedApiGet = apiGet as jest.MockedFunction<typeof apiGet>;
const mockedHttpRequest = http.request as jest.Mock;
const mockedHttpPut = http.put as jest.Mock;
const mockedHttpDelete = http.delete as jest.Mock;
const mockedExtractList = extractList as jest.Mock;

describe('property interested-customer API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('loads the documented customer activity page for a property', async () => {
    const response = {
      success: true,
      propertyId: 205,
      listingType: 'RENT',
      data: [{ customerId: 12, customerName: 'Example Customer', totalActivities: 5 }],
      pagination: { page: 0, size: 20, totalElements: 1, totalPages: 1 },
    };
    mockedApiGet.mockResolvedValueOnce(response as never);

    await expect(getPmsInterestedCustomers(205)).resolves.toEqual({
      records: response.data,
      pagination: response.pagination,
      listingType: 'RENT',
    });
    expect(mockedApiGet).toHaveBeenCalledWith(
      '/property/properties/205/interested-customers',
      { params: { page: 0, size: 20, sort: 'lastActivity,desc' } },
    );
  });

  it('rejects invalid property IDs and malformed pagination', async () => {
    await expect(getPmsInterestedCustomers(0)).rejects.toThrow(
      'Property ID must be a positive numeric ID.',
    );
    mockedApiGet.mockResolvedValueOnce({
      data: [],
      pagination: { page: 0, size: 20 },
    } as never);
    await expect(getPmsInterestedCustomers(205)).rejects.toThrow(
      'The interested customers response did not contain valid pagination details.',
    );
    expect(mockedApiGet).toHaveBeenCalledTimes(1);
  });

  it('uses the unified admin portfolio detail, create, and update routes', async () => {
    const property = {
      listingType: 'RENT',
      propertyType: 'Apartment',
      fullAddress: 'Example Street',
      monthlyRent: 25000,
      amenities: 'Lift, parking',
    };
    const provider = {
      name: 'Example Owner',
      location: 'Anna Nagar',
      phone: '+91 9876543210',
      email: 'owner@example.com',
      lookingFor: 'RENT',
    };

    mockedApiGet.mockResolvedValueOnce({
      id: 205,
      ...property,
      provider,
    } as never);
    await expect(getPmsAdminRecordDetail('properties', 205)).resolves.toMatchObject({
      id: 205,
      provider,
    });
    expect(mockedApiGet).toHaveBeenCalledWith('/admin/properties/205');

    mockedHttpRequest.mockResolvedValueOnce({
      data: { success: true, propertyId: 205 },
    } as never);
    await createPmsAdminRecord('properties', { provider, property });
    expect(mockedHttpRequest).toHaveBeenLastCalledWith({
      method: 'post',
      url: '/admin/properties',
      data: { provider, property },
    });

    mockedHttpRequest.mockResolvedValueOnce({
      data: { success: true, propertyId: 205 },
    } as never);
    await updatePmsAdminRecord('properties', 205, { ...property, provider });
    expect(mockedHttpRequest).toHaveBeenLastCalledWith({
      method: 'put',
      url: '/admin/properties/205',
      data: { ...property, provider },
    });
  });

  it('uses the admin property media routes for list, primary update, and deletion', async () => {
    mockedExtractList.mockImplementation(value => value);
    mockedApiGet.mockResolvedValueOnce([{ id: 501, mediaUrl: '/uploads/front.jpg' }] as never);
    await expect(getPmsAdminPropertyMedia(205)).resolves.toEqual([
      { id: 501, mediaUrl: '/uploads/front.jpg' },
    ]);
    expect(mockedApiGet).toHaveBeenCalledWith('/admin/properties/205/media', {
      params: undefined,
    });

    mockedHttpPut.mockResolvedValueOnce({ data: { success: true } });
    await updatePmsAdminPropertyMedia(205, 501, { isPrimary: true });
    expect(mockedHttpPut).toHaveBeenCalledWith(
      '/admin/properties/205/media/501',
      undefined,
      { params: { isPrimary: true } },
    );

    mockedHttpDelete.mockResolvedValueOnce({ data: undefined });
    await deletePmsAdminPropertyMedia(205, 501);
    expect(mockedHttpDelete).toHaveBeenCalledWith('/admin/properties/205/media/501');
  });
});
