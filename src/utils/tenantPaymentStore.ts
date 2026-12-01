import type { Id } from '../types/api';
import { publicCache } from './cache';

export interface ClearedPaymentRecord {
  applicationId?: Id;
  onboardingId?: Id;
  recordId?: Id;
  monthlyRent?: number;
  totalDepositAmount?: number;
  depositPaid?: boolean;
  rentPaid?: boolean;
  paymentsCleared?: boolean;
  paymentStatus?: string;
  depositStatus?: string;
  rentStatus?: string;
  clearedAt?: string;
  [key: string]: unknown;
}

type PaymentListener = () => void;

class TenantPaymentStore {
  private clearedKeys = new Set<string>();
  private clearedRecords: Record<string, ClearedPaymentRecord> = {};
  private listeners = new Set<PaymentListener>();

  constructor() {
    this.loadState();
  }

  private loadState(): void {
    try {
      const cached = publicCache.get<{
        keys: string[];
        records: Record<string, ClearedPaymentRecord>;
      }>('pms_cleared_tenant_payments_v2', { allowStale: true });

      if (cached?.data?.keys && Array.isArray(cached.data.keys)) {
        this.clearedKeys = new Set(cached.data.keys.map(k => String(k).trim()));
        this.clearedRecords = cached.data.records || {};
      }
    } catch {
      // Cache not ready yet
    }
  }

  private persistState(): void {
    try {
      publicCache.set(
        'pms_cleared_tenant_payments_v2',
        {
          keys: Array.from(this.clearedKeys),
          records: this.clearedRecords,
        },
        365 * 24 * 60 * 60 * 1000,
      );
    } catch {
      // Ignored
    }
    this.notify();
  }

  isPaymentCleared(id: unknown): boolean {
    if (id === undefined || id === null) return false;
    const key = String(id).trim();
    if (!key) return false;
    return this.clearedKeys.has(key);
  }

  getClearedDetails(id: unknown): ClearedPaymentRecord | undefined {
    if (id === undefined || id === null) return undefined;
    const key = String(id).trim();
    if (!key) return undefined;
    return this.clearedRecords[key];
  }

  markPaymentCleared(
    candidateIds: unknown[],
    details?: Partial<ClearedPaymentRecord>,
  ): void {
    const validKeys = candidateIds
      .filter((id): id is string | number => id !== undefined && id !== null && String(id).trim() !== '')
      .map(id => String(id).trim());

    if (validKeys.length === 0) return;

    const baseRecord: ClearedPaymentRecord = {
      ...details,
      depositPaid: true,
      paymentsCleared: true,
      paymentStatus: 'PAID',
      depositStatus: 'PAID',
      clearedAt: new Date().toISOString(),
    };

    validKeys.forEach(key => {
      this.clearedKeys.add(key);
      this.clearedRecords[key] = {
        ...(this.clearedRecords[key] || {}),
        ...baseRecord,
      };
    });

    this.persistState();
  }

  subscribe(listener: PaymentListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    this.listeners.forEach(listener => {
      try {
        listener();
      } catch {
        // Ignored
      }
    });
  }
}

export const tenantPaymentStore = new TenantPaymentStore();
