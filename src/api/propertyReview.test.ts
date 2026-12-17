jest.mock('./client', () => ({
  http: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
  },
}));

jest.mock('./auth', () => ({
  sessionStore: {
    getUser: jest.fn(),
  },
}));

import { http } from './client';
import { sessionStore } from './auth';
import {
  approveAndPublishProperty,
  getAwaitingPropertyVerification,
  getPropertyReviewHistory,
  reviewPropertyMedia,
  submitPropertyReview,
} from './propertyReview';

const mockedHttp = http as jest.Mocked<typeof http>;
const mockedSessionStore = sessionStore as jest.Mocked<typeof sessionStore>;

describe('property review API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedSessionStore.getUser.mockReturnValue({
      id: 7,
      email: 'reviewer@example.com',
      role: 'ADMIN',
    });
  });

  it('loads the supported awaiting-verification queue', async () => {
    mockedHttp.get.mockResolvedValue({ data: { properties: [{ id: 12 }] } } as never);

    await expect(getAwaitingPropertyVerification()).resolves.toEqual([{ id: 12 }]);
    expect(mockedHttp.get).toHaveBeenCalledWith(
      '/admin/properties/awaiting-verification',
    );
  });

  it.each(['RENT', 'LEASE'] as const)(
    'submits %s reviews to its type-specific route with selected media decisions',
    async type => {
      mockedHttp.post.mockResolvedValue({
        data: { success: true, message: 'Review saved' },
      } as never);

      await submitPropertyReview(type, 12, {
        action: 'CHANGE_REQUESTED',
        note: 'Please update the listing details.',
        mediaReviews: [{ mediaId: 31, action: 'REPLACE_REQUESTED' }],
      });

      expect(mockedHttp.post).toHaveBeenCalledWith(
        `/admin/${type.toLowerCase()}/12/review`,
        {
          action: 'CHANGE_REQUESTED',
          note: 'Please update the listing details.',
          mediaReviews: [{ mediaId: 31, action: 'REPLACE_REQUESTED' }],
        },
      );
    },
  );

  it('keeps publication admin-only and uses the unified approve-and-publish route', async () => {
    mockedHttp.put.mockResolvedValue({ data: { success: true } } as never);

    await approveAndPublishProperty(12);
    expect(mockedHttp.put).toHaveBeenCalledWith(
      '/admin/properties/12/approve-and-publish',
    );

    mockedSessionStore.getUser.mockReturnValue({
      id: 8,
      email: 'field@example.com',
      role: 'STAFF',
    });
    await expect(approveAndPublishProperty(12)).rejects.toMatchObject({ status: 403 });
  });

  it('uses the specific media-review and media-history endpoints', async () => {
    mockedHttp.put.mockResolvedValue({ data: { success: true } } as never);
    mockedHttp.get.mockResolvedValue({ data: [] } as never);

    await reviewPropertyMedia('LEASE', 12, 31, {
      action: 'REPLACE_REQUESTED',
      note: 'The image is blurry.',
    });
    await getPropertyReviewHistory('LEASE', 12, 31);

    expect(mockedHttp.put).toHaveBeenCalledWith(
      '/admin/lease/12/media/31/review',
      { action: 'REPLACE_REQUESTED', note: 'The image is blurry.' },
    );
    expect(mockedHttp.get).toHaveBeenCalledWith(
      '/admin/lease/12/media/31/review-history',
    );
  });
});
