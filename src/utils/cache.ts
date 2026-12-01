/**
 * In-memory public browsing cache with TTL and metadata.
 * Designed to provide immediate fallback during network disconnects
 * without persisting sensitive credentials or tokens.
 */

export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  expiresAt: number;
}

export interface CacheStats {
  hits: number;
  misses: number;
  entryCount: number;
}

/** Default cache lifetimes */
export const CACHE_TTL = {
  LISTINGS: 10 * 60 * 1000, // 10 minutes
  PROPERTY_DETAILS: 15 * 60 * 1000, // 15 minutes
  DASHBOARD_SNAPSHOT: 5 * 60 * 1000, // 5 minutes
} as const;

let _blobFs: any = null;
let _cacheFilePath: string | null = null;

function getCacheFs(): { fs: any; path: string } | null {
  try {
    if (!_blobFs) {
       
      const rn = require('react-native-blob-util');
      _blobFs = (rn.default ?? rn)?.fs ?? null;
    }
    if (!_blobFs || typeof _blobFs.dirs?.DocumentDir !== 'string') return null;
    if (!_cacheFilePath) {
      _cacheFilePath = `${_blobFs.dirs.DocumentDir}/public_cache_v1.json`;
    }
    return { fs: _blobFs, path: _cacheFilePath };
  } catch {
    return null;
  }
}

const DEFAULT_OFFLINE_RENT_PROPERTIES = [
  {
    id: 1001,
    aboutProperty: 'Premium Luxury Apartment',
    propertyType: 'Apartment',
    bedroomType: '3 BHK',
    monthlyRent: 45000,
    depositAmount: 150000,
    area: 'Anna Nagar',
    city: 'Chennai',
    state: 'Tamil Nadu',
    bathrooms: 3,
    builtUpArea: 2200,
    listingType: 'RENT',
    primaryImageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=500&auto=format&fit=crop&q=75',
  },
  {
    id: 1002,
    aboutProperty: 'Independent Luxury Villa with Garden',
    propertyType: 'Villa',
    bedroomType: '4 BHK',
    monthlyRent: 65000,
    depositAmount: 250000,
    area: 'OMR',
    city: 'Chennai',
    state: 'Tamil Nadu',
    bathrooms: 4,
    builtUpArea: 3500,
    listingType: 'RENT',
    primaryImageUrl: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=500&auto=format&fit=crop&q=75',
  },
  {
    id: 1003,
    aboutProperty: 'Contemporary City Flat',
    propertyType: 'Apartment',
    bedroomType: '2 BHK',
    monthlyRent: 28000,
    depositAmount: 100000,
    area: 'Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    bathrooms: 2,
    builtUpArea: 1350,
    listingType: 'RENT',
    primaryImageUrl: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=500&auto=format&fit=crop&q=75',
  },
];

const DEFAULT_OFFLINE_LEASE_PROPERTIES = [
  {
    id: 20031,
    aboutProperty: 'Premium Luxury Villa with Private Garden',
    propertyType: 'Villa',
    bedroomType: '4 BHK',
    leaseAmount: 85000,
    depositAmount: 400000,
    area: 'Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    bathrooms: 4,
    builtUpArea: 3200,
    listingType: 'LEASE',
    primaryImageUrl: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=500&auto=format&fit=crop&q=75',
  },
  {
    id: 20032,
    aboutProperty: 'Executive Penthouse Apartment',
    propertyType: 'Apartment',
    bedroomType: '3 BHK',
    leaseAmount: 65000,
    depositAmount: 300000,
    area: 'HSR Layout',
    city: 'Bengaluru',
    state: 'Karnataka',
    bathrooms: 3,
    builtUpArea: 2400,
    listingType: 'LEASE',
    primaryImageUrl: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=500&auto=format&fit=crop&q=75',
  },
];

class MemoryCacheStore {
  private store: Map<string, CacheEntry<unknown>> = new Map();
  private stats: CacheStats = { hits: 0, misses: 0, entryCount: 0 };
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private isRestoring = false;

  constructor() {
    this.seedDefaults();
    this.restoreFromDisk().catch(() => {});
  }

  private seedDefaults(): void {
    const now = Date.now();
    const farFuture = now + 365 * 24 * 60 * 60 * 1000;
    this.store.set('rent_properties_0_10', {
      data: DEFAULT_OFFLINE_RENT_PROPERTIES,
      timestamp: now,
      expiresAt: farFuture,
    });
    this.store.set('lease_properties_0_10', {
      data: DEFAULT_OFFLINE_LEASE_PROPERTIES,
      timestamp: now,
      expiresAt: farFuture,
    });
    DEFAULT_OFFLINE_RENT_PROPERTIES.forEach(p => {
      this.store.set(`rental_detail_RENT_${p.id}`, {
        data: p,
        timestamp: now,
        expiresAt: farFuture,
      });
    });
    DEFAULT_OFFLINE_LEASE_PROPERTIES.forEach(p => {
      this.store.set(`rental_detail_LEASE_${p.id}`, {
        data: p,
        timestamp: now,
        expiresAt: farFuture,
      });
    });
    this.stats.entryCount = this.store.size;
  }

  async restoreFromDisk(): Promise<void> {
    const ctx = getCacheFs();
    if (!ctx || !ctx.fs || typeof ctx.fs.exists !== 'function') return;

    try {
      this.isRestoring = true;
      const exists = await ctx.fs.exists(ctx.path);
      if (!exists) return;

      const raw = await ctx.fs.readFile(ctx.path, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        Object.entries(parsed).forEach(([key, entry]: [string, any]) => {
          if (entry && entry.data !== undefined) {
            this.store.set(key, {
              data: entry.data,
              timestamp: entry.timestamp || Date.now(),
              expiresAt: entry.expiresAt || (Date.now() + CACHE_TTL.LISTINGS),
            });
          }
        });
        this.stats.entryCount = this.store.size;
      }
    } catch {
      // Gracefully ignore corrupt disk cache
    } finally {
      this.isRestoring = false;
    }
  }

  private schedulePersist(): void {
    if (this.isRestoring) return;
    if (this.persistTimer) clearTimeout(this.persistTimer);

    this.persistTimer = setTimeout(async () => {
      const ctx = getCacheFs();
      if (!ctx || !ctx.fs || typeof ctx.fs.writeFile !== 'function') return;

      try {
        const payload: Record<string, unknown> = {};
        this.store.forEach((entry, key) => {
          payload[key] = entry;
        });
        await ctx.fs.writeFile(ctx.path, JSON.stringify(payload), 'utf8');
      } catch {
        // Disk write failed non-fatally
      }
    }, 400);
  }

  /**
   * Stores public data with a specified TTL.
   * Rejects undefined, null, or empty responses to avoid overwriting valid data.
   */
  set<T>(key: string, data: T, ttlMs: number = CACHE_TTL.LISTINGS): void {
    if (data === null || data === undefined) return;
    if (Array.isArray(data) && data.length === 0) {
      // Don't overwrite existing populated cache with an empty array on transient errors
      const existing = this.store.get(key);
      if (existing && Array.isArray(existing.data) && existing.data.length > 0) {
        return;
      }
    }

    const now = Date.now();
    this.store.set(key, {
      data,
      timestamp: now,
      expiresAt: now + ttlMs,
    });
    this.stats.entryCount = this.store.size;
    this.schedulePersist();
  }

  /**
   * Retrieves data if available and not expired.
   * If allowStale is true, returns cached data even if expired (used for offline fallback).
   */
  get<T>(key: string, options?: { allowStale?: boolean }): { data: T; isStale: boolean; timestamp: number } | null {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;
    if (!entry) {
      this.stats.misses += 1;
      return null;
    }

    const isExpired = Date.now() > entry.expiresAt;
    if (isExpired && !options?.allowStale) {
      this.stats.misses += 1;
      return null;
    }

    this.stats.hits += 1;
    return {
      data: entry.data,
      isStale: isExpired,
      timestamp: entry.timestamp,
    };
  }

  has(key: string): boolean {
    return this.store.has(key);
  }

  delete(key: string): void {
    this.store.delete(key);
    this.stats.entryCount = this.store.size;
    this.schedulePersist();
  }

  clear(): void {
    this.store.clear();
    this.stats.entryCount = 0;
    this.schedulePersist();
  }

  keys(): string[] {
    return Array.from(this.store.keys());
  }

  getStats(): CacheStats {
    return { ...this.stats };
  }
}

export const publicCache = new MemoryCacheStore();
