import { http, extractList } from './client';
import { sessionStore } from './auth';
import { isValidVisitDate, isValidVisitTimeRange } from './pmsVisits';
import { propertyVisitFeedbackStore } from '../utils/propertyVisitFeedbackStore';
import { pmsVisitNotificationBus } from '../utils/pmsVisitNotificationBus';

/**
 * Property Visit Module Types
 */
export type PropertyVisitType = 'RENT' | 'LEASE';

export interface CreatePropertyVisitPayload {
  propertyType: PropertyVisitType | string;
  propertyId: number;
  preferredVisitDate: string; // "YYYY-MM-DD"
  preferredTime: string;      // e.g. "10:00-11:00"
  visitNotes?: string;
}

export interface ReschedulePropertyVisitPayload {
  proposedVisitDate: string; // "YYYY-MM-DD"
  proposedTime: string;      // e.g. "10:00-11:00"
  reason: string;
}

export interface SubmitFeedbackPayload {
  token?: string;
  bookingId?: number;
  rating: number; // 1 to 5
  comments?: string;
  wantsToProceed?: boolean;
}

export interface PropertyVisitBooking {
  id: number;
  propertyId: number;
  propertyType: PropertyVisitType | string;
  preferredVisitDate: string;
  preferredTime: string;
  confirmedVisitDate?: string;
  confirmedTime?: string;
  visitNotes?: string;
  status?: 'PENDING' | 'CONFIRMED' | 'RESCHEDULED' | 'CANCELLED' | 'COMPLETED' | string;
  customerName?: string;
  customerPhone?: string;
  propertyTitle?: string;
  propertyLocation?: string;
  createdAt?: string;
  updatedAt?: string;
  proposedVisitDate?: string;
  proposedTime?: string;
  rescheduledAt?: string;
  rescheduleReason?: string;
  cancelReason?: string;
  feedbackToken?: string;
  hasFeedback?: boolean;
}

export interface FeedbackRequestItem {
  id: number | string;
  bookingReference?: string;
  visitBookingId?: number;
  propertyId?: number;
  propertyTitle?: string;
  feedbackToken?: string;
  requestedAt?: string;
  expiresAt?: string;
  isSubmitted?: boolean;
  status?: string;
}

export interface PropertyVisitFeedbackDetail {
  token: string;
  propertyId?: number;
  propertyTitle?: string;
  visitDate?: string;
  customerName?: string;
  alreadySubmitted?: boolean;
  isSubmitted?: boolean;
}

/**
 * Helper to build Bearer token config if explicit override is needed,
 * though http interceptor handles it automatically when logged in.
 */
function getAuthHeader(tokenOverride?: string) {
  const token = tokenOverride || sessionStore.getSession()?.token;
  return token ? { headers: { Authorization: `Bearer ${token}` } } : undefined;
}

function unwrapSuccessfulResponse(value: unknown, fallbackMessage: string): unknown {
  let result = value;
  for (let depth = 0; depth < 4; depth += 1) {
    if (!result || typeof result !== 'object' || Array.isArray(result)) break;
    const record = result as Record<string, unknown>;
    if (record.success === false) {
      throw new Error(String(record.message ?? record.error ?? fallbackMessage));
    }
    if (!('data' in record)) break;
    result = record.data;
  }
  return result;
}

/**
 * 1. Create booking
 * POST /api/property-visits
 * Authorization: Bearer {{customerToken}}
 */
export async function createPropertyVisit(
  payload: CreatePropertyVisitPayload,
  customerToken?: string,
): Promise<PropertyVisitBooking> {
  const config = getAuthHeader(customerToken);
  const response = await http.post<any>('/property-visits', payload, config);
  return unwrapSuccessfulResponse(response.data, 'The visit booking could not be created.') as PropertyVisitBooking;
}

/**
 * 2. List my bookings
 * GET /api/property-visits/my-bookings
 * Authorization: Bearer {{customerToken}}
 */
export async function getMyPropertyVisits(customerToken?: string): Promise<PropertyVisitBooking[]> {
  const config = getAuthHeader(customerToken);
  const response = await http.get<any>('/property-visits/my-bookings', config);
  return extractList<PropertyVisitBooking>(response.data);
}

/**
 * 3. My booking details
 * GET /api/property-visits/my-bookings/{{id}}
 * Authorization: Bearer {{customerToken}}
 */
export async function getPropertyVisitDetails(
  id: number | string,
  customerToken?: string,
): Promise<PropertyVisitBooking> {
  const config = getAuthHeader(customerToken);
  const response = await http.get<any>(`/property-visits/my-bookings/${encodeURIComponent(String(id))}`, config);
  return (response.data?.data || response.data) as PropertyVisitBooking;
}

/**
 * 4. Reschedule Visit
 * PATCH /api/property-visits/my-bookings/{id}/reschedule
 * Authorization: Bearer {{customerToken}}
 */
export async function reschedulePropertyVisit(
  id: number | string,
  payload: ReschedulePropertyVisitPayload,
  customerToken?: string,
): Promise<any> {
  const bookingId = String(id).trim();
  if (!bookingId) throw new Error('A visit booking ID is required.');
  if (!isValidVisitDate(payload.proposedVisitDate)) {
    throw new Error('Enter a valid proposed visit date using YYYY-MM-DD.');
  }
  if (!isValidVisitTimeRange(payload.proposedTime)) {
    throw new Error('Enter a valid 24-hour proposed time range.');
  }
  if (!payload.reason.trim()) {
    throw new Error('A reason is required to reschedule this visit.');
  }
  const config = getAuthHeader(customerToken);
  const response = await http.patch<any>(
    `/property-visits/my-bookings/${encodeURIComponent(bookingId)}/reschedule`,
    { ...payload, reason: payload.reason.trim() },
    config,
  );
  return unwrapSuccessfulResponse(response.data, 'The visit could not be rescheduled.');
}

/**
 * 5. Cancel Visit
 * PATCH /api/property-visits/my-bookings/{id}/cancel
 * Authorization: Bearer {{customerToken}}
 */
export async function cancelPropertyVisit(
  id: number | string,
  customerToken?: string,
): Promise<any> {
  const config = getAuthHeader(customerToken);
  const response = await http.patch<any>(
    `/property-visits/my-bookings/${encodeURIComponent(String(id).trim())}/cancel`,
    undefined,
    config,
  );
  return unwrapSuccessfulResponse(response.data, 'The visit could not be cancelled.');
}

/**
 * 6. List my feedback requests
 * GET /api/property-visits/my-feedback-requests
 * Authorization: Bearer {{customerToken}}
 */
export async function getMyFeedbackRequests(customerToken?: string): Promise<FeedbackRequestItem[]> {
  const config = getAuthHeader(customerToken);
  const response = await http.get<any>('/property-visits/my-feedback-requests', config);
  return extractList<Record<string, unknown>>(response.data)
    .map((item, index) => {
      const bookingId = item.bookingId ?? item.visitBookingId;
      const bookingReference = item.bookingReference == null
        ? undefined
        : String(item.bookingReference);
      const token = item.token ?? item.feedbackToken;
      const status = item.feedbackStatus ?? item.status;
      const normalizedStatus = status == null ? undefined : String(status);
      const normalizedStatusKey = normalizedStatus?.toUpperCase().replace(/[\s-]+/g, '_');
      const submitted = item.isSubmitted === true
        || normalizedStatusKey === 'SUBMITTED'
        || normalizedStatusKey === 'COMPLETED'
        || normalizedStatusKey === 'ALREADY_SUBMITTED';

      return {
        id: (item.id ?? bookingId ?? bookingReference ?? `feedback-${index}`) as number | string,
        bookingReference,
        visitBookingId: bookingId == null ? undefined : Number(bookingId),
        propertyId: item.propertyId == null ? undefined : Number(item.propertyId),
        propertyTitle: item.propertyTitle == null ? undefined : String(item.propertyTitle),
        feedbackToken: token == null ? undefined : String(token),
        requestedAt: item.requestedAt == null ? undefined : String(item.requestedAt),
        expiresAt: item.expiresAt == null ? undefined : String(item.expiresAt),
        isSubmitted: submitted,
        status: normalizedStatus,
      };
    });
}

/**
 * 7. Open feedback form
 * GET /api/property-visit-feedback/{{feedbackToken}}
 * Authorization: Bearer {{customerToken}} (Optional / Supported)
 */
export async function getPropertyVisitFeedback(
  feedbackToken: string,
  customerToken?: string,
): Promise<PropertyVisitFeedbackDetail> {
  const config = getAuthHeader(customerToken);
  const response = await http.get<any>(`/property-visit-feedback/${encodeURIComponent(feedbackToken)}`, config);
  return (response.data?.data || response.data) as PropertyVisitFeedbackDetail;
}

/**
 * 8. Submit feedback (Using Token or Booking ID)
 * POST /api/property-visit-feedback
 * Authorization: Bearer {{customerToken}}
 * Content-Type: application/json
 */
export async function submitPropertyVisitFeedback(
  payload: SubmitFeedbackPayload,
  customerToken?: string,
): Promise<any> {
  const token = payload.token?.trim();
  const bookingId = payload.bookingId;
  if (!token && (!Number.isSafeInteger(bookingId) || (bookingId ?? 0) <= 0)) {
    throw new Error('A feedback token or valid visit booking ID is required.');
  }
  if (!Number.isInteger(payload.rating) || payload.rating < 1 || payload.rating > 5) {
    throw new Error('Feedback rating must be an integer between 1 and 5.');
  }
  const config = getAuthHeader(customerToken);
  const body: Record<string, any> = {
    rating: payload.rating,
  };
  if (payload.wantsToProceed !== undefined) body.wantsToProceed = payload.wantsToProceed;
  if (payload.comments && payload.comments.trim()) {
    body.comments = payload.comments.trim();
  }
  if (token) {
    body.token = token;
  } else if (bookingId != null) {
    body.bookingId = bookingId;
  }
  const response = await http.post<any>('/property-visit-feedback', body, config);
  const result = unwrapSuccessfulResponse(response.data, 'Feedback could not be submitted.');
  propertyVisitFeedbackStore.saveFeedback({
    bookingId,
    token,
    rating: payload.rating,
    comments: payload.comments?.trim() || undefined,
    wantsToProceed: payload.wantsToProceed,
    submittedAt: new Date().toISOString(),
  });
  pmsVisitNotificationBus.notifyVisitFeedbackSubmitted(bookingId, result);
  return result;
}
