import { http } from './client';
import { sessionStore } from './auth';
import { toApiError } from './errors';
import type { Id, OwnerContactResponse } from '../types/api';

/** Default free unlocks given to every customer upon initial login. */
export const DEFAULT_FREE_UNLOCKS = 5;

type StoreListener = () => void;

interface PersistedOwnerContactData {
  userId?: string | number | null;
  unlockedContacts: Record<string, OwnerContactResponse>;
  unlockedCount: number;
  remainingCount: number;
  updatedAt: string;
}

let _blobFs: any = null;
let _storageFilePath: string | null = null;

function getBlobFs(): { fs: any; path: string } | null {
  try {
    if (!_blobFs) {
       
      const rn = require('react-native-blob-util');
      _blobFs = (rn.default ?? rn)?.fs ?? null;
    }
    if (!_blobFs || typeof _blobFs.dirs?.DocumentDir !== 'string') return null;
    if (!_storageFilePath) {
      _storageFilePath = `${_blobFs.dirs.DocumentDir}/owner_contacts_v1.json`;
    }
    return { fs: _blobFs, path: _storageFilePath };
  } catch {
    return null;
  }
}

class OwnerContactStore {
  private unlockedMap = new Map<string, OwnerContactResponse>();
  private unlockedCount = 0;
  private remainingCount = DEFAULT_FREE_UNLOCKS;
  private listeners = new Set<StoreListener>();
  private isLoaded = false;
  private currentUserId: string | number | null = null;

  constructor() {
    this.init();
  }

  private getKey(propertyType: string, propertyId: Id): string {
    const normType = String(propertyType || 'RENT').trim().toUpperCase();
    return `${normType}_${String(propertyId)}`;
  }

  private async init() {
    await this.loadFromDisk();
    sessionStore.subscribe(session => {
      const newUserId = session?.user?.id ?? null;
      if (newUserId !== this.currentUserId) {
        this.currentUserId = newUserId;
        void this.loadFromDisk();
      }
    });
  }

  private async loadFromDisk() {
    const ctx = getBlobFs();
    if (!ctx) {
      this.isLoaded = true;
      return;
    }

    try {
      const exists = await ctx.fs.exists(ctx.path);
      if (exists) {
        const raw = await ctx.fs.readFile(ctx.path, 'utf8');
        const data: PersistedOwnerContactData = JSON.parse(raw);
        const currentUser = sessionStore.getUser();
        const currentUserId = currentUser?.id ?? null;

        // If saved data belongs to the currently logged in user (or guest)
        if (!data.userId || data.userId === currentUserId) {
          this.unlockedMap.clear();
          Object.entries(data.unlockedContacts || {}).forEach(([key, value]) => {
            this.unlockedMap.set(key, value);
          });
          this.unlockedCount = typeof data.unlockedCount === 'number' ? data.unlockedCount : this.unlockedMap.size;
          this.remainingCount = Math.max(0, DEFAULT_FREE_UNLOCKS - this.unlockedCount);
        }
      }
    } catch {
      // Ignore disk errors; memory state is kept
    } finally {
      this.isLoaded = true;
      this.notify();
    }
  }

  private saveToDisk() {
    Promise.resolve().then(async () => {
      const ctx = getBlobFs();
      if (!ctx) return;
      try {
        const currentUser = sessionStore.getUser();
        const payload: PersistedOwnerContactData = {
          userId: currentUser?.id ?? null,
          unlockedContacts: Object.fromEntries(this.unlockedMap.entries()),
          unlockedCount: this.unlockedCount,
          remainingCount: this.remainingCount,
          updatedAt: new Date().toISOString(),
        };
        await ctx.fs.writeFile(ctx.path, JSON.stringify(payload), 'utf8');
      } catch {
        // Silently ignore disk write errors
      }
    });
  }

  public subscribe(listener: StoreListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach(l => {
      try {
        l();
      } catch {
        // Ignore listener error
      }
    });
  }

  public isUnlocked(propertyType: string, propertyId: Id): boolean {
    const key = this.getKey(propertyType, propertyId);
    return this.unlockedMap.has(key);
  }

  public getUnlockedContact(propertyType: string, propertyId: Id): OwnerContactResponse | null {
    const key = this.getKey(propertyType, propertyId);
    return this.unlockedMap.get(key) ?? null;
  }

  public getQuota(): { unlockedCount: number; remainingCount: number } {
    const unlockedCount = this.unlockedCount > 0 ? this.unlockedCount : this.unlockedMap.size;
    const remainingCount = Math.max(0, DEFAULT_FREE_UNLOCKS - unlockedCount);
    return {
      unlockedCount,
      remainingCount,
    };
  }

  public canUnlock(propertyType: string, propertyId: Id): boolean {
    if (this.isUnlocked(propertyType, propertyId)) return true;
    return this.getQuota().remainingCount > 0;
  }

  public registerUnlockedContact(response: OwnerContactResponse) {
    const key = this.getKey(response.propertyType, response.propertyId);
    this.unlockedMap.set(key, response);

    if (typeof response.unlockedCount === 'number') {
      this.unlockedCount = response.unlockedCount;
    } else {
      this.unlockedCount = this.unlockedMap.size;
    }

    if (typeof response.remainingCount === 'number') {
      this.remainingCount = response.remainingCount;
    } else {
      this.remainingCount = Math.max(0, DEFAULT_FREE_UNLOCKS - this.unlockedCount);
    }

    this.saveToDisk();
    this.notify();
  }

  public clear() {
    this.unlockedMap.clear();
    this.unlockedCount = 0;
    this.remainingCount = DEFAULT_FREE_UNLOCKS;
    this.saveToDisk();
    this.notify();
  }
}

export const ownerContactStore = new OwnerContactStore();

/**
 * Normalizes propertyType to the backend expected enum:
 * 'RENT', 'LEASE', or 'SALE'
 */
export function normalizePropertyType(rawType?: string | null): string {
  const upper = String(rawType || 'RENT').trim().toUpperCase();
  if (upper.includes('LEASE')) return 'LEASE';
  if (upper.includes('SALE') || upper.includes('BUY')) return 'SALE';
  return 'RENT';
}

/**
 * Unlocks the property owner contact by calling:
 * POST https://pmsapi.santhoshinfinityinfra.com/api/owner-contact/unlock/{propertyType}/{propertyId}
 */
export async function unlockPropertyOwnerContact(
  rawPropertyType: string,
  propertyId: Id,
): Promise<OwnerContactResponse> {
  const propertyType = normalizePropertyType(rawPropertyType);
  const cleanId = typeof propertyId === 'number' ? propertyId : parseInt(String(propertyId), 10);

  if (isNaN(cleanId) || cleanId <= 0) {
    throw new Error(`Invalid property ID: ${propertyId}`);
  }

  try {
    const response = await http.post<OwnerContactResponse>(
      `/owner-contact/unlock/${encodeURIComponent(propertyType)}/${encodeURIComponent(cleanId)}`,
    );

    const data = response.data;
    ownerContactStore.registerUnlockedContact(data);
    return data;
  } catch (error) {
    const apiErr = toApiError(error);
    throw apiErr;
  }
}
