export interface SubmittedVisitFeedback {
  bookingId?: number | string;
  token?: string;
  rating?: number;
  comments?: string;
  wantsToProceed?: boolean;
  submittedAt?: string;
}

class PropertyVisitFeedbackStore {
  private feedbackByBookingId = new Map<string, SubmittedVisitFeedback>();
  private feedbackByToken = new Map<string, SubmittedVisitFeedback>();

  public saveFeedback(feedback: SubmittedVisitFeedback): void {
    if (feedback.bookingId != null) {
      this.feedbackByBookingId.set(String(feedback.bookingId), feedback);
    }
    if (feedback.token?.trim()) {
      this.feedbackByToken.set(feedback.token.trim(), feedback);
    }
  }

  public getFeedback(
    bookingId?: number | string | null,
    token?: string | null,
  ): SubmittedVisitFeedback | null {
    if (bookingId != null && this.feedbackByBookingId.has(String(bookingId))) {
      return this.feedbackByBookingId.get(String(bookingId))!;
    }
    if (token?.trim() && this.feedbackByToken.has(token.trim())) {
      return this.feedbackByToken.get(token.trim())!;
    }
    return null;
  }

  public clearForTests(): void {
    this.feedbackByBookingId.clear();
    this.feedbackByToken.clear();
  }
}

export const propertyVisitFeedbackStore = new PropertyVisitFeedbackStore();

export function extractFeedbackFromRecord(record: unknown): SubmittedVisitFeedback | null {
  if (!record || typeof record !== 'object') return null;
  const rec = record as Record<string, unknown>;

  const nested = (rec.feedback ??
    rec.feedbackDetails ??
    rec.feedbackSubmission ??
    rec.visitFeedback ??
    rec.customerFeedback ??
    rec.feedbackResponse ??
    rec.review ??
    rec.ratingDetails) as Record<string, unknown> | undefined;

  const target = (nested && typeof nested === 'object' && !Array.isArray(nested)) ? nested : rec;

  const rawRating = target.rating ?? target.feedbackRating ?? target.customerRating ?? target.score ?? target.stars ?? rec.rating ?? rec.feedbackRating;
  const rating = typeof rawRating === 'number'
    ? rawRating
    : typeof rawRating === 'string' && !Number.isNaN(Number(rawRating))
      ? Number(rawRating)
      : undefined;

  const rawComments = target.comments ?? target.feedbackComments ?? target.feedbackNotes ?? target.review ?? target.reviewComments ?? target.customerComments ?? target.notes ?? rec.comments ?? rec.feedbackComments;
  const comments = typeof rawComments === 'string' ? rawComments.trim() : undefined;

  const rawProceed = target.wantsToProceed ?? target.proceedWithTenancy ?? target.interested ?? target.interestedInTenancy ?? rec.wantsToProceed ?? rec.proceedWithTenancy;
  const wantsToProceed = typeof rawProceed === 'boolean'
    ? rawProceed
    : typeof rawProceed === 'string'
      ? rawProceed.toLowerCase() === 'true' || rawProceed.toLowerCase() === 'yes'
      : undefined;

  const rawDate = target.submittedAt ?? target.feedbackSubmittedAt ?? target.feedbackDate ?? target.reviewedAt ?? target.createdAt ?? rec.feedbackSubmittedAt ?? rec.feedbackDate;
  const submittedAt = typeof rawDate === 'string' ? rawDate : undefined;

  const token = typeof (target.token ?? target.feedbackToken ?? rec.feedbackToken ?? rec.token) === 'string'
    ? String(target.token ?? target.feedbackToken ?? rec.feedbackToken ?? rec.token)
    : undefined;

  const bookingId = (target.bookingId ?? target.visitBookingId ?? target.id ?? rec.bookingId ?? rec.visitBookingId ?? rec.id) as number | string | undefined;

  if (rating !== undefined || comments !== undefined || wantsToProceed !== undefined) {
    return {
      bookingId,
      token,
      rating,
      comments,
      wantsToProceed,
      submittedAt,
    };
  }

  return null;
}
