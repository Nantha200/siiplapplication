import type { Id, RentProperty } from '../types/api';
import { publicCache } from './cache';

type OccupancyListener = () => void;

class PropertyOccupancyStore {
  private occupiedPropertyIds = new Set<string>();
  private completedOnboardingIds = new Set<string>();
  private listeners = new Set<OccupancyListener>();

  constructor() {
    this.loadOccupiedState();
  }

  private loadOccupiedState(): void {
    try {
      const cached = publicCache.get<string[]>('pms_occupied_properties_v1', { allowStale: true });
      if (cached?.data && Array.isArray(cached.data)) {
        this.occupiedPropertyIds = new Set(cached.data.map(id => String(id).trim()));
      }
      const cachedCases = publicCache.get<string[]>('pms_completed_movein_cases_v1', { allowStale: true });
      if (cachedCases?.data && Array.isArray(cachedCases.data)) {
        this.completedOnboardingIds = new Set(cachedCases.data.map(id => String(id).trim()));
      }
    } catch {
      // Cache not ready yet
    }
  }

  private persistOccupiedState(): void {
    try {
      const ids = Array.from(this.occupiedPropertyIds);
      publicCache.set('pms_occupied_properties_v1', ids, 365 * 24 * 60 * 60 * 1000);
      const caseIds = Array.from(this.completedOnboardingIds);
      publicCache.set('pms_completed_movein_cases_v1', caseIds, 365 * 24 * 60 * 60 * 1000);
    } catch {
      // Ignored
    }
    this.notify();
  }

  isPropertyOccupied(propertyId: Id | undefined | null): boolean {
    if (propertyId === undefined || propertyId === null) return false;
    const key = String(propertyId).trim();
    if (!key) return false;
    return this.occupiedPropertyIds.has(key);
  }

  markPropertyMoveInCompleted(propertyId: Id | undefined | null, listingType?: string): void {
    if (propertyId === undefined || propertyId === null) return;
    const key = String(propertyId).trim();
    if (!key) return;

    this.occupiedPropertyIds.add(key);
    this.clearCustomerListingsCache(key, listingType);
    this.persistOccupiedState();
  }

  markOnboardingMoveInCompleted(onboardingId: Id | undefined | null): void {
    if (onboardingId === undefined || onboardingId === null) return;
    const key = String(onboardingId).trim();
    if (!key) return;

    this.completedOnboardingIds.add(key);
    this.persistOccupiedState();
  }

  isOnboardingMoveInCompleted(onboardingId: Id | undefined | null): boolean {
    if (onboardingId === undefined || onboardingId === null) return false;
    const key = String(onboardingId).trim();
    if (!key) return false;
    return this.completedOnboardingIds.has(key);
  }

  markPropertyTenancyCompleted(propertyId: Id | undefined | null, listingType?: string): void {
    if (propertyId === undefined || propertyId === null) return;
    const key = String(propertyId).trim();
    if (!key) return;

    this.occupiedPropertyIds.delete(key);
    this.clearCustomerListingsCache(key, listingType);
    this.persistOccupiedState();
  }

  getOccupiedPropertyIds(): string[] {
    return Array.from(this.occupiedPropertyIds);
  }

  subscribe(listener: OccupancyListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    this.listeners.forEach(fn => {
      try {
        fn();
      } catch {
        // Ignored
      }
    });
  }

  private clearCustomerListingsCache(propertyId?: string, listingType?: string): void {
    try {
      publicCache.delete('all_rental_listings');
      publicCache.delete('rent_properties_0_100');
      publicCache.delete('lease_properties_0_100');
      publicCache.delete('buy_properties');
      if (propertyId) {
        publicCache.delete(`rental_detail_RENT_${propertyId}`);
        publicCache.delete(`rental_detail_LEASE_${propertyId}`);
      }
      publicCache.keys().forEach(k => {
        if (
          k.startsWith('rent_properties_') ||
          k.startsWith('lease_properties_') ||
          k.startsWith('rental_detail_')
        ) {
          publicCache.delete(k);
        }
      });
    } catch {
      // Ignored
    }
  }

  clearForTests(): void {
    this.occupiedPropertyIds.clear();
    this.completedOnboardingIds.clear();
    this.listeners.clear();
  }
}

export const propertyOccupancyStore = new PropertyOccupancyStore();

/**
 * Checks whether a property is eligible to be viewed and booked by customers.
 * Properties with completed move-in, OCCUPIED occupancy status, or unpublished state
 * are hidden from customer view until the tenancy completes.
 */
export function isPropertyAvailableForCustomer(property: unknown): boolean {
  if (!property || typeof property !== 'object') return false;
  const p = property as Record<string, unknown> | RentProperty;

  const id = p.id ?? (p as any).propertyId ?? (p as any).property_id;
  if (id !== undefined && id !== null && propertyOccupancyStore.isPropertyOccupied(id as Id)) {
    return false;
  }

  const occupancy = String(
    (p as any).occupancyStatus ?? (p as any).occupancy ?? '',
  ).trim().toUpperCase();
  if (occupancy === 'OCCUPIED' || occupancy === 'RENTED' || occupancy === 'LEASED') {
    return false;
  }

  const status = String(
    (p as any).status ?? (p as any).propertyStatus ?? '',
  ).trim().toUpperCase();
  if (status === 'OCCUPIED' || status === 'RENTED' || status === 'LEASED') {
    return false;
  }

  if (
    (p as any).isOccupied === true ||
    String((p as any).isOccupied ?? '').trim().toLowerCase() === 'true'
  ) {
    return false;
  }

  if (
    p.published === false ||
    String(p.published ?? '').trim().toLowerCase() === 'false'
  ) {
    return false;
  }

  const pubStatus = String((p as any).publicationStatus ?? '').trim().toUpperCase();
  if (pubStatus === 'UNPUBLISHED' || pubStatus === 'DRAFT') {
    return false;
  }

  const approval = String((p as any).approvalStatus ?? '').trim().toUpperCase();
  if (approval === 'REJECTED') {
    return false;
  }

  return true;
}
