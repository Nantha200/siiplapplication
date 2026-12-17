import { apiGet, apiPost, http } from './client';
import { ApiError } from './errors';
import type { Id } from '../types/api';

export interface TenantOnboardingEvent {
  id: Id;
  stage: string;
  action: string;
  createdAt: string;
  message?: string;
  status?: string;
}

export interface TenantOnboardingTimeline {
  currentStage: string;
  outstandingTasks: string[];
  events: TenantOnboardingEvent[];
}

export interface TenantPayment {
  id: Id;
  entryId?: string;
  entryType?: string;
  installmentNumber?: number;
  description: string;
  amountDue: number;
  amountPaid: number;
  currency: string;
  dueDate?: string;
  status: 'DUE' | 'PENDING' | 'PROCESSING' | 'PAID' | 'FAILED' | 'REFUNDED' | string;
  collectionMethod?: 'CASH' | 'RAZORPAY' | string;
  receiptReference?: string;
  paidAt?: string;
  updatedAt?: string;
  rentPaymentId?: string;
  isRentPayment?: boolean;
}

export interface TenantPaymentsSummary {
  propertyType?: string;
  depositPlan: Record<string, unknown> | null;
  leasePlan: Record<string, unknown> | null;
  entries: TenantPayment[];
  rentPayments: Record<string, unknown>[];
  depositPaid: boolean;
  leasePaid: boolean;
  paymentComplete: boolean;
  raw: Record<string, unknown>;
}

export interface RazorpayOrderDetails {
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
  entryId?: string;
  rentPaymentId?: string;
}

export interface TenantPaymentIntent {
  intentId: string;
  checkoutUrl: string;
}

function requireId(id: Id, label: string): string {
  const value = String(id).trim();
  if (!/^\d+$/.test(value) || Number(value) <= 0) {
    throw new ApiError('client', `${label} must be a positive numeric ID.`);
  }
  return encodeURIComponent(value);
}

function unwrap(value: unknown): unknown {
  let result = value;
  for (let depth = 0; depth < 3; depth += 1) {
    if (!result || typeof result !== 'object' || Array.isArray(result) || !('data' in result)) break;
    result = (result as { data: unknown }).data;
  }
  return result;
}

function record(value: unknown, label: string): Record<string, unknown> {
  const result = unwrap(value);
  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new ApiError('parse', `The server returned an invalid ${label} response.`);
  }
  return result as Record<string, unknown>;
}

function records(value: unknown, keys: string[], label: string): Record<string, unknown>[] {
  const result = unwrap(value);
  const list = Array.isArray(result)
    ? result
    : result && typeof result === 'object'
      ? keys.map(key => (result as Record<string, unknown>)[key]).find(Array.isArray)
      : undefined;
  if (!Array.isArray(list)) {
    throw new ApiError('parse', `The server returned an invalid ${label} list.`);
  }
  return list.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new ApiError('parse', `The server returned an invalid ${label} record.`);
    }
    return item as Record<string, unknown>;
  });
}

export async function getTenantOnboardingTimeline(
  onboardingId: Id,
): Promise<TenantOnboardingTimeline> {
  const id = requireId(onboardingId, 'Onboarding ID');
  const [historyResult, trackerResult] = await Promise.allSettled([
    apiGet<unknown>(`/tenant/onboarding/${id}/history`),
    apiGet<unknown>(`/tenant/onboarding/${id}`),
  ]);
  if (historyResult.status === 'rejected' && trackerResult.status === 'rejected') {
    throw trackerResult.reason ?? historyResult.reason;
  }

  const historyList =
    historyResult.status === 'fulfilled' ? unwrap(historyResult.value) : undefined;
  const rawEvents = Array.isArray(historyList)
    ? historyList
    : historyList && typeof historyList === 'object'
      ? ((
          (historyList as any).events ??
          (historyList as any).history ??
          (historyList as any).items ??
          (historyList as any).records ??
          []
        ) as any[])
      : [];
  const trackerObj = (
    trackerResult.status === 'fulfilled' ? unwrap(trackerResult.value) ?? {} : {}
  ) as Record<string, unknown>;
  const lastEvent = rawEvents.length > 0 ? rawEvents[rawEvents.length - 1] : undefined;
  const currentStage = String(
    trackerObj.currentStage ??
      trackerObj.stage ??
      lastEvent?.stage ??
      lastEvent?.category ??
      'APPLICATION',
  );
  const outstandingTasks: string[] = [];
  if (Array.isArray(trackerObj.outstandingTasks)) {
    trackerObj.outstandingTasks.forEach(item => {
      if (typeof item === 'string' && item.trim()) outstandingTasks.push(item.trim());
    });
  }
  if (!outstandingTasks.length && trackerObj.nextAction) {
    outstandingTasks.push(String(trackerObj.nextAction));
  }
  return {
    currentStage,
    outstandingTasks,
    events: rawEvents.map((evt: any, idx: number) => ({
      id: evt.id ?? idx + 1,
      stage: String(evt.stage ?? evt.category ?? 'ONBOARDING'),
      action: String(evt.action ?? evt.type ?? evt.eventType ?? 'UPDATED'),
      createdAt: String(evt.createdAt ?? evt.timestamp ?? ''),
      ...(typeof (evt.message ?? evt.description ?? evt.notes) === 'string'
        ? { message: evt.message ?? evt.description ?? evt.notes }
        : {}),
      ...(typeof evt.status === 'string' ? { status: evt.status } : {}),
    })),
  };
}

function extractPaymentRecords(response: unknown): Record<string, unknown>[] {
  const unwrapped = unwrap(response);
  if (Array.isArray(unwrapped)) return unwrapped as Record<string, unknown>[];
  if (unwrapped && typeof unwrapped === 'object') {
    const rec = unwrapped as Record<string, unknown>;
    const recordsFrom = (source: Record<string, unknown>) => {
      const depositCandidates = [
        source.entries,
        source.paymentEntries,
        source.depositEntries,
        source.installments,
        Array.isArray(source.payments) ? source.payments : undefined,
        source.items,
        source.content,
        source.records,
        source.paymentSchedule,
        source.depositInstallments,
      ];
      const deposits =
        depositCandidates.find(
          (candidate): candidate is Record<string, unknown>[] =>
            Array.isArray(candidate) && candidate.length > 0,
        ) ?? [];
      const rentPayments = Array.isArray(source.rentPayments)
        ? source.rentPayments.map(item => {
            const rent = item as Record<string, unknown>;
            const rentId = rent.rentPaymentId ?? rent.id ?? rent.entryId;
            return {
              ...rent,
              id: rent.id ?? rentId,
              entryId: rent.entryId ?? rentId,
              rentPaymentId: rentId,
              isRentPayment: true,
            };
          })
        : [];
      return [...deposits, ...rentPayments];
    };
    const directRecords = recordsFrom(rec);
    if (directRecords.length > 0) return directRecords;
    const candidates = [
      rec.entries,
      rec.paymentEntries,
      rec.depositEntries,
      rec.installments,
      rec.payments,
      rec.items,
      rec.content,
      rec.records,
      rec.paymentSchedule,
      rec.depositInstallments,
    ];
    for (const cand of candidates) {
      if (Array.isArray(cand) && cand.length > 0) return cand as Record<string, unknown>[];
    }
    if (rec.paymentPlan && typeof rec.paymentPlan === 'object') {
      const plan = rec.paymentPlan as Record<string, unknown>;
      if (Array.isArray(plan.entries) && plan.entries.length > 0) return plan.entries as Record<string, unknown>[];
      if (Array.isArray(plan.installments) && plan.installments.length > 0) return plan.installments as Record<string, unknown>[];
    }
    if (rec.tracker && typeof rec.tracker === 'object') {
      const trk = rec.tracker as Record<string, unknown>;
      const trackerRecords = recordsFrom(trk);
      if (trackerRecords.length > 0) return trackerRecords;
      if (trk.paymentPlan && typeof trk.paymentPlan === 'object') {
        const plan = trk.paymentPlan as Record<string, unknown>;
        if (Array.isArray(plan.entries) && plan.entries.length > 0) return plan.entries as Record<string, unknown>[];
        if (Array.isArray(plan.installments) && plan.installments.length > 0) return plan.installments as Record<string, unknown>[];
      }
      if (trk.payments && typeof trk.payments === 'object') {
        const trackerPaymentRecords = recordsFrom(
          trk.payments as Record<string, unknown>,
        );
        if (trackerPaymentRecords.length > 0) return trackerPaymentRecords;
      }
    }
    if (rec.application && typeof rec.application === 'object') {
      const app = rec.application as Record<string, unknown>;
      const applicationRecords = recordsFrom(app);
      if (applicationRecords.length > 0) return applicationRecords;
      if (app.paymentPlan && typeof app.paymentPlan === 'object') {
        const plan = app.paymentPlan as Record<string, unknown>;
        if (Array.isArray(plan.entries) && plan.entries.length > 0) return plan.entries as Record<string, unknown>[];
        if (Array.isArray(plan.installments) && plan.installments.length > 0) return plan.installments as Record<string, unknown>[];
      }
    }
  }
  return [];
}

function normalizeTenantPaymentEntry(
  payment: Record<string, unknown>,
  index: number,
): TenantPayment {
  const rawId =
    payment.entryId ??
    payment.id ??
    payment.paymentEntryId ??
    payment.rentPaymentId ??
    index + 1;
  const amountDue = Number(payment.amountDue ?? payment.amount ?? payment.totalAmount ?? 0);
  const isRentPayment = payment.isRentPayment === true || payment.rentPaymentId !== undefined;
  const rawStatus = String(payment.status ?? payment.paymentStatus ?? '').trim().toUpperCase();
  const isPaidStatus =
    [
      'PAID',
      'CLEARED',
      'COMPLETED',
      'SETTLED',
      'COLLECTED',
      'CASH_COLLECTED',
      'VERIFIED',
      'SUCCESS',
      'RECEIVED',
      'CONFIRMED',
      'APPROVED',
    ].includes(rawStatus) ||
    payment.paid === true ||
    payment.isPaid === true ||
    (amountDue > 0 && Number(payment.amountPaid ?? 0) >= amountDue) ||
    Boolean(payment.receiptReference);

  const status = isPaidStatus ? 'PAID' : rawStatus || 'DUE';
  const amountPaid = Number(payment.amountPaid ?? (isPaidStatus ? amountDue : 0));
  const description = String(
    payment.description ??
      payment.title ??
      payment.type ??
      (isRentPayment && payment.billingMonth ? `Rent ${payment.billingMonth}` : undefined) ??
      (payment.installmentNumber
        ? `Deposit Installment #${payment.installmentNumber}`
        : `Payment Entry #${rawId}`),
  );
  const currency = String(payment.currency ?? 'INR');
  const collectionMethod = String(payment.collectionMethod ?? '').toUpperCase();
  const entryType = typeof payment.entryType === 'string' ? payment.entryType.trim().toUpperCase() : undefined;
  const installmentNum = typeof payment.installmentNumber === 'number'
    ? payment.installmentNumber
    : Number.isFinite(Number(payment.installmentNumber)) && Number(payment.installmentNumber) > 0
      ? Number(payment.installmentNumber)
      : undefined;
  const receiptReference = typeof payment.receiptReference === 'string' && payment.receiptReference.trim()
    ? payment.receiptReference.trim()
    : undefined;
  const paidAt = typeof payment.paidAt === 'string' && payment.paidAt.trim()
    ? payment.paidAt.trim()
    : undefined;
  return {
    id: rawId as Id,
    entryId: String(rawId),
    ...(entryType ? { entryType } : {}),
    ...(installmentNum !== undefined ? { installmentNumber: installmentNum } : {}),
    description,
    amountDue: Number.isFinite(amountDue) ? amountDue : 0,
    amountPaid: Number.isFinite(amountPaid) ? amountPaid : 0,
    currency,
    status,
    collectionMethod: collectionMethod || undefined,
    ...(receiptReference ? { receiptReference } : {}),
    ...(paidAt ? { paidAt } : {}),
    ...(isRentPayment ? { isRentPayment: true, rentPaymentId: String(rawId) } : {}),
    ...(typeof payment.dueDate === 'string' ? { dueDate: payment.dueDate } : {}),
    ...(typeof payment.updatedAt === 'string' ? { updatedAt: payment.updatedAt } : {}),
  };
}

export async function getTenantPaymentsSummary(
  onboardingId: Id,
): Promise<TenantPaymentsSummary> {
  const id = requireId(onboardingId, 'Onboarding ID');
  const response = await apiGet<unknown>(`/tenant/onboarding/${id}/payments`);
  const unwrapped = unwrap(response);
  const rec =
    unwrapped && typeof unwrapped === 'object' && !Array.isArray(unwrapped)
      ? (unwrapped as Record<string, unknown>)
      : {};

  const entryList = Array.isArray(unwrapped)
    ? (unwrapped as Record<string, unknown>[])
    : ([
        rec.entries,
        rec.paymentEntries,
        rec.depositEntries,
        rec.installments,
        Array.isArray(rec.payments) ? rec.payments : undefined,
        rec.items,
        rec.content,
        rec.records,
        rec.paymentSchedule,
        rec.depositInstallments,
      ].find((c): c is Record<string, unknown>[] => Array.isArray(c)) ?? []);

  const rentList = Array.isArray(rec.rentPayments)
    ? (rec.rentPayments as Record<string, unknown>[])
    : [];

  const entries = entryList.map(normalizeTenantPaymentEntry);
  const depositPlan =
    rec.depositPlan && typeof rec.depositPlan === 'object' && !Array.isArray(rec.depositPlan)
      ? (rec.depositPlan as Record<string, unknown>)
      : null;
  const leasePlan =
    rec.leasePlan && typeof rec.leasePlan === 'object' && !Array.isArray(rec.leasePlan)
      ? (rec.leasePlan as Record<string, unknown>)
      : null;

  const entriesAllPaid = entries.length > 0 && entries.every(e => e.status === 'PAID');
  const depositPaid = Boolean(
    rec.depositPaid === true ||
      rec.depositComplete === true ||
      (depositPlan && (depositPlan.paid === true || String(depositPlan.status ?? '').toUpperCase() === 'PAID')) ||
      entriesAllPaid,
  );
  const leasePaid = Boolean(
    rec.leasePaid === true ||
      rec.leaseComplete === true ||
      (leasePlan && (leasePlan.paid === true || String(leasePlan.status ?? '').toUpperCase() === 'PAID')) ||
      entriesAllPaid,
  );
  const paymentComplete = Boolean(
    rec.paymentComplete === true ||
      rec.completed === true ||
      entriesAllPaid ||
      depositPaid ||
      leasePaid,
  );

  return {
    propertyType: String(rec.propertyType ?? '').trim().toUpperCase() || undefined,
    depositPlan,
    leasePlan,
    entries,
    rentPayments: rentList,
    depositPaid,
    leasePaid,
    paymentComplete,
    raw: rec,
  };
}

export async function getTenantPayments(onboardingId: Id): Promise<TenantPayment[]> {
  const id = requireId(onboardingId, 'Onboarding ID');
  const candidateEndpoints = [
    `/tenant/onboarding/${id}/payments`,
    `/tenant/onboarding/${id}`,
    `/tenant/onboarding/${id}/payments/history`,
  ];

  let paymentRecords: Record<string, unknown>[] = [];
  for (const endpoint of candidateEndpoints) {
    try {
      const response = await apiGet<unknown>(endpoint);
      const extracted = extractPaymentRecords(response);
      if (extracted.length > 0) {
        paymentRecords = extracted;
        break;
      }
    } catch {
      // Try next customer-safe endpoint fallback
    }
  }

  return paymentRecords.map(normalizeTenantPaymentEntry);
}

export async function createTenantRazorpayOrder(
  applicationId: Id,
  entryId: Id,
): Promise<RazorpayOrderDetails> {
  const app = requireId(applicationId, 'Application ID');
  const entry = requireId(entryId, 'Payment Entry ID');
  const response = record(
    await apiPost<unknown>(`/tenant/onboarding/${app}/payments/${entry}/razorpay-order`),
    'Razorpay order',
  );
  return {
    keyId: String(response.keyId ?? ''),
    orderId: String(response.orderId ?? response.id ?? ''),
    amount: Number(response.amount ?? 0),
    currency: String(response.currency ?? 'INR'),
    entryId: String(response.entryId ?? entry),
  };
}

export async function verifyTenantPayment(
  applicationId: Id,
  entryId: Id,
  payload: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  },
): Promise<unknown> {
  const app = requireId(applicationId, 'Application ID');
  const entry = requireId(entryId, 'Payment Entry ID');
  return apiPost<unknown>(
    `/tenant/onboarding/${app}/payments/${entry}/verify`,
    payload,
  );
}

export async function getTenantRentPayments(): Promise<Record<string, unknown>[]> {
  const response = await apiGet<unknown>('/tenant/rent-payments');
  const unwrapped = unwrap(response);
  if (Array.isArray(unwrapped)) return unwrapped as Record<string, unknown>[];
  if (unwrapped && typeof unwrapped === 'object') {
    const rec = unwrapped as Record<string, unknown>;
    const list = rec.rentPayments ?? rec.items ?? rec.content ?? rec.records;
    if (Array.isArray(list)) return list as Record<string, unknown>[];
  }
  return [];
}

export async function getTenantOnboardingRentPayments(
  applicationId: Id,
): Promise<Record<string, unknown>[]> {
  const id = requireId(applicationId, 'Application ID');
  const response = await apiGet<unknown>(`/tenant/onboarding/${id}/rent-payments`);
  const unwrapped = unwrap(response);
  if (Array.isArray(unwrapped)) return unwrapped as Record<string, unknown>[];
  if (unwrapped && typeof unwrapped === 'object') {
    const rec = unwrapped as Record<string, unknown>;
    const list = rec.rentPayments ?? rec.items ?? rec.content ?? rec.records;
    if (Array.isArray(list)) return list as Record<string, unknown>[];
  }
  return [];
}

export async function createTenantRentRazorpayOrder(
  rentPaymentId: Id,
): Promise<RazorpayOrderDetails> {
  const id = requireId(rentPaymentId, 'Rent Payment ID');
  const response = record(
    await apiPost<unknown>(`/tenant/rent-payments/${id}/razorpay-order`),
    'Rent Razorpay order',
  );
  return {
    keyId: String(response.keyId ?? ''),
    orderId: String(response.orderId ?? response.id ?? ''),
    amount: Number(response.amount ?? 0),
    currency: String(response.currency ?? 'INR'),
    rentPaymentId: String(response.rentPaymentId ?? id),
  };
}

export async function verifyTenantRentPayment(
  rentPaymentId: Id,
  payload: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  },
): Promise<unknown> {
  const id = requireId(rentPaymentId, 'Rent Payment ID');
  return apiPost<unknown>(
    `/tenant/rent-payments/${id}/verify`,
    payload,
  );
}

export async function getTenantLeaseDetails(applicationId: Id): Promise<Record<string, unknown>> {
  const id = requireId(applicationId, 'Application ID');
  const response = await apiGet<unknown>(`/tenant/onboarding/${id}/lease-details`);
  return (unwrap(response) ?? {}) as Record<string, unknown>;
}

export async function getTenantPaymentHistory(applicationId: Id): Promise<Record<string, unknown>[]> {
  const id = requireId(applicationId, 'Application ID');
  const response = await apiGet<unknown>(`/tenant/onboarding/${id}/payments/history`);
  const unwrapped = unwrap(response);
  if (Array.isArray(unwrapped)) {
    return unwrapped as Record<string, unknown>[];
  }
  if (unwrapped && typeof unwrapped === 'object') {
    const obj = unwrapped as Record<string, unknown>;
    const combined: Record<string, unknown>[] = [];
    const groups = [
      { key: 'entries', category: 'PAYMENT_ENTRY' },
      { key: 'paymentEntries', category: 'PAYMENT_ENTRY' },
      { key: 'rentPayments', category: 'RENT_PAYMENT' },
      { key: 'settlements', category: 'SETTLEMENT' },
    ] as const;
    let foundStructured = false;
    for (const { key, category } of groups) {
      const list = obj[key];
      if (Array.isArray(list)) {
        foundStructured = true;
        for (const item of list) {
          if (item && typeof item === 'object') {
            combined.push({
              historyCategory: category,
              ...(item as Record<string, unknown>),
            });
          }
        }
      }
    }
    if (foundStructured) {
      return combined;
    }
  }
  return records(
    response,
    ['history', 'payments', 'items', 'content', 'records'],
    'tenant payment history',
  );
}

export async function getTenantOnboardingTracker(onboardingId: Id): Promise<Record<string, unknown>> {
  const id = requireId(onboardingId, 'Onboarding ID');
  const response = await apiGet<unknown>(`/tenant/onboarding/${id}`);
  return (unwrap(response) ?? {}) as Record<string, unknown>;
}

export async function getTenantMoveInStage(onboardingId: Id): Promise<Record<string, unknown>> {
  const id = requireId(onboardingId, 'Onboarding ID');
  const response = await apiGet<unknown>(`/tenant/onboarding/${id}/move-in`);
  return (unwrap(response) ?? {}) as Record<string, unknown>;
}

export async function getTenantOnboardingHistory(onboardingId: Id): Promise<Record<string, unknown>> {
  const id = requireId(onboardingId, 'Onboarding ID');
  const response = await apiGet<unknown>(`/tenant/onboarding/${id}/history`);
  return (unwrap(response) ?? {}) as Record<string, unknown>;
}

export async function createTenantPaymentIntent(
  onboardingId: Id,
  paymentId: Id,
  idempotencyKey: string,
): Promise<TenantPaymentIntent> {
  const onboarding = requireId(onboardingId, 'Onboarding ID');
  const payment = requireId(paymentId, 'Payment ID');
  const key = idempotencyKey.trim();
  if (!key || key.length > 200) {
    throw new ApiError('client', 'A valid payment idempotency key is required.');
  }
  try {
    const order = await createTenantRazorpayOrder(onboarding, payment);
    return {
      intentId: order.orderId,
      checkoutUrl: `https://checkout.razorpay.com/v1/checkout.html?order_id=${encodeURIComponent(order.orderId)}&key_id=${encodeURIComponent(order.keyId)}`,
    };
  } catch {
    const response = record(await apiPost<unknown>(
      `/tenant/onboarding/${onboarding}/payments/${payment}/intents`,
      {},
      { headers: { 'Idempotency-Key': key } },
    ), 'payment intent');
    return {
      intentId: String(response.intentId ?? paymentId),
      checkoutUrl: String(response.checkoutUrl ?? ''),
    };
  }
}

export interface MoveInChecklist {
  inspectionComplete: boolean;
  utilitiesReady: boolean;
  accessSetupComplete: boolean;
  appointmentConfirmed: boolean;
  appointmentAt?: string;
  tasks: Array<{ key: string; label: string; complete: boolean; reason?: string }>;
  blockedReasons: string[];
}

export interface TenantKeyHandover {
  id: Id;
  status: string;
  createdAt: string;
  items: Array<Pick<KeyHandoverItem, 'deviceType' | 'quantity'> & { status: string }>;
}

export interface AdminKeyHandoverItem extends KeyHandoverItem {
  id: Id;
  status: string;
}

export interface AdminKeyHandover {
  id: Id;
  status: string;
  createdAt: string;
  items: AdminKeyHandoverItem[];
}

export async function getPmsMoveInChecklist(onboardingId: Id): Promise<MoveInChecklist> {
  const id = requireId(onboardingId, 'Onboarding ID');
  const response = record(await apiGet<unknown>(
    `/admin/tenant-onboarding/${id}/move-in-checklist`,
  ), 'move-in checklist');
  if (
    typeof response.inspectionComplete !== 'boolean' ||
    typeof response.utilitiesReady !== 'boolean' ||
    typeof response.accessSetupComplete !== 'boolean' ||
    typeof response.appointmentConfirmed !== 'boolean'
  ) {
    throw new ApiError('parse', 'The server returned an incomplete move-in checklist.');
  }
  const tasks = records(response.tasks, [], 'move-in checklist task').map(task => {
    if (
      typeof task.key !== 'string' ||
      typeof task.label !== 'string' ||
      typeof task.complete !== 'boolean'
    ) {
      throw new ApiError('parse', 'The move-in checklist contains an invalid task.');
    }
    return {
      key: task.key,
      label: task.label,
      complete: task.complete,
      ...(typeof task.reason === 'string' ? { reason: task.reason } : {}),
    };
  });
  if (!Array.isArray(response.blockedReasons) ||
      response.blockedReasons.some(reason => typeof reason !== 'string')) {
    throw new ApiError('parse', 'The server returned invalid move-in readiness blockers.');
  }
  const blockedReasons = response.blockedReasons as string[];
  return {
    inspectionComplete: response.inspectionComplete,
    utilitiesReady: response.utilitiesReady,
    accessSetupComplete: response.accessSetupComplete,
    appointmentConfirmed: response.appointmentConfirmed,
    ...(typeof response.appointmentAt === 'string' ? { appointmentAt: response.appointmentAt } : {}),
    tasks,
    blockedReasons,
  };
}

export async function updatePmsMoveInChecklist(
  onboardingId: Id,
  payload: Partial<Pick<
    MoveInChecklist,
    'inspectionComplete' | 'utilitiesReady' | 'accessSetupComplete' | 'appointmentConfirmed' | 'appointmentAt'
  >> & { taskUpdates?: Array<{ key: string; complete: boolean; reason?: string }> },
): Promise<MoveInChecklist> {
  const id = requireId(onboardingId, 'Onboarding ID');
  if (payload.taskUpdates?.some(task => !task.key.trim())) {
    throw new ApiError('client', 'Each move-in checklist update must identify a task.');
  }
  await http.patch(`/admin/tenant-onboarding/${id}/move-in-checklist`, payload);
  return getPmsMoveInChecklist(onboardingId);
}

export interface KeyHandoverItem {
  deviceType: string;
  quantity: number;
  inventoryReference: string;
}

export async function recordPmsKeyHandover(
  onboardingId: Id,
  items: KeyHandoverItem[],
  tenantAcknowledgementRequired = true,
): Promise<Record<string, unknown>> {
  const id = requireId(onboardingId, 'Onboarding ID');
  if (!items.length) throw new ApiError('client', 'Record at least one key or access device.');
  const references = new Set<string>();
  const normalizedItems = items.map(item => {
    const deviceType = item.deviceType.trim();
    const inventoryReference = item.inventoryReference.trim();
    const referenceKey = inventoryReference.toLowerCase();
    if (!deviceType || !inventoryReference || references.has(referenceKey)) {
      throw new ApiError('client', 'Each handover item needs a device type and a unique inventory reference.');
    }
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1) {
      throw new ApiError('client', 'Each key or access device quantity must be a positive whole number.');
    }
    references.add(referenceKey);
    return { deviceType, quantity: item.quantity, inventoryReference };
  });
  return record(await apiPost<unknown>(
    `/admin/tenant-onboarding/${id}/key-handovers`,
    { items: normalizedItems, tenantAcknowledgementRequired },
  ), 'key handover');
}

export async function getPmsAdminKeyHandovers(onboardingId: Id): Promise<AdminKeyHandover[]> {
  const id = requireId(onboardingId, 'Onboarding ID');
  const handovers = records(
    await apiGet<unknown>(`/admin/tenant-onboarding/${id}/key-handovers`),
    ['items', 'handovers', 'content'],
    'key handover',
  );
  return handovers.map(handover => {
    if (
      (typeof handover.id !== 'string' && typeof handover.id !== 'number') ||
      typeof handover.status !== 'string' ||
      typeof handover.createdAt !== 'string'
    ) {
      throw new ApiError('parse', 'The server returned an incomplete key handover.');
    }
    const items = records(handover.items, [], 'key handover item').map(item => {
      if (
        (typeof item.id !== 'string' && typeof item.id !== 'number') ||
        typeof item.deviceType !== 'string' ||
        typeof item.quantity !== 'number' ||
        !Number.isSafeInteger(item.quantity) || item.quantity < 1 ||
        typeof item.inventoryReference !== 'string' ||
        typeof item.status !== 'string'
      ) {
        throw new ApiError('parse', 'The server returned an invalid admin key handover item.');
      }
      return {
        id: item.id,
        deviceType: item.deviceType,
        quantity: item.quantity,
        inventoryReference: item.inventoryReference,
        status: item.status,
      };
    });
    return { id: handover.id, status: handover.status, createdAt: handover.createdAt, items };
  });
}

export async function updatePmsKeyHandoverItemStatus(
  onboardingId: Id,
  handoverId: Id,
  itemId: Id,
  status: 'RETURNED' | 'LOST' | 'DAMAGED',
  reason?: string,
): Promise<unknown> {
  const onboarding = requireId(onboardingId, 'Onboarding ID');
  const handover = requireId(handoverId, 'Key handover ID');
  const item = requireId(itemId, 'Key inventory item ID');
  if (!['RETURNED', 'LOST', 'DAMAGED'].includes(status)) {
    throw new ApiError('client', 'Choose a valid key inventory status.');
  }
  if (status !== 'RETURNED' && !reason?.trim()) {
    throw new ApiError('client', 'A reason is required when marking an item lost or damaged.');
  }
  const response = await http.patch<unknown>(
    `/admin/tenant-onboarding/${onboarding}/key-handovers/${handover}/items/${item}`,
    { status, ...(reason?.trim() ? { reason: reason.trim() } : {}) },
  );
  return response.data;
}

export async function getTenantKeyHandovers(
  onboardingId: Id,
): Promise<TenantKeyHandover[]> {
  const id = requireId(onboardingId, 'Onboarding ID');
  try {
    const handovers = records(
      await apiGet<unknown>(`/tenant/onboarding/${id}/key-handovers`),
      ['items', 'handovers', 'content'],
      'key handover',
    );
    return handovers.map(handover => {
      if (
        (typeof handover.id !== 'string' && typeof handover.id !== 'number') ||
        typeof handover.status !== 'string' ||
        typeof handover.createdAt !== 'string'
      ) {
        throw new ApiError('parse', 'The server returned an incomplete key handover.');
      }
      const items = records(handover.items, [], 'key handover item').map(item => {
        if (
          typeof item.deviceType !== 'string' ||
          typeof item.quantity !== 'number' ||
          !Number.isSafeInteger(item.quantity) || item.quantity < 1 ||
          typeof item.status !== 'string'
        ) {
          throw new ApiError('parse', 'The server returned an invalid key handover item.');
        }
        return {
          deviceType: item.deviceType,
          quantity: item.quantity,
          status: item.status,
        };
      });
      return {
        id: handover.id,
        status: handover.status,
        createdAt: handover.createdAt,
        items,
      };
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      // Backend handles move-in via /move-in stage, itemized key-handovers endpoint not present
      return [];
    }
    return [];
  }
}

export async function acknowledgeTenantKeyHandover(
  onboardingId: Id,
  handoverId: Id,
  accepted: boolean,
  remarks?: string,
): Promise<unknown> {
  const onboarding = requireId(onboardingId, 'Onboarding ID');
  const handover = requireId(handoverId, 'Key handover ID');
  if (typeof accepted !== 'boolean') {
    throw new ApiError('client', 'Confirm whether you acknowledge the key handover.');
  }
  return apiPost<unknown>(
    `/tenant/onboarding/${onboarding}/key-handovers/${handover}/acknowledge`,
    { accepted, ...(remarks?.trim() ? { remarks: remarks.trim() } : {}) },
  );
}

