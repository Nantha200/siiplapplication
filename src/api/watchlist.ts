import { useEffect, useState } from 'react';
import ReactNativeBlobUtil from 'react-native-blob-util';
import type { Id, RentListingType, RentProperty } from '../types/api';
import { getCoverImageMedia, getDeterministicPropertyPhoto, resolveMediaUrl } from '../utils/media';
import { createPropertyInterest, getMyPropertyInterests, removePropertyInterest } from './propertyInterests';
import { getAllRentalListings, getRentalDetails } from './rent';
import { sessionStore } from './auth';

export interface WatchlistItem {
  id: Id;
  listingType: RentListingType;
  title: string;
  price: number;
  location: string;
  propertyType?: string;
  bedroomType?: string;
  areaSqft?: number | null;
  noOfBedrooms?: number | null;
  noOfBathrooms?: number | null;
  amenities?: unknown;
  isPremium?: boolean;
  imageUrl?: string;
  addedAt: string;
  status?: string;
  followupNote?: string;
  nextFollowupAt?: string;
}

type StoreListener = (items: WatchlistItem[], ready: boolean, error: string | null) => void;
type ToastListener = (data: { item: WatchlistItem; action: 'added' }) => void;
type DataRecord = Record<string, unknown>;

let watchlistItems: WatchlistItem[] = [];
let currentUserKey: string | null = null;
let ready = false;
let watchlistError: string | null = null;
let loadGeneration = 0;
const itemMetadata = new Map<string, WatchlistItem>();
const removedPropertyIds = new Set<string>();
const listeners: Set<StoreListener> = new Set();
const toastListeners: Set<ToastListener> = new Set();

let _blobFs: any = null;
let _watchlistFilePath: string | null = null;
let _legacyMetadataPath: string | null = null;

function getWatchlistFs(): { fs: any; path: string; legacyPath: string } | null {
  try {
    if (!_blobFs) {
       
      const rn = require('react-native-blob-util');
      _blobFs = (rn.default ?? rn)?.fs ?? null;
    }
    if (!_blobFs || typeof _blobFs.dirs?.DocumentDir !== 'string') return null;
    if (!_watchlistFilePath) {
      _watchlistFilePath = `${_blobFs.dirs.DocumentDir}/watchlist_items_v3.json`;
      _legacyMetadataPath = `${_blobFs.dirs.DocumentDir}/watchlist_metadata_v2.json`;
    }
    return { fs: _blobFs, path: _watchlistFilePath, legacyPath: _legacyMetadataPath! };
  } catch {
    return null;
  }
}

async function loadPersistedData(): Promise<boolean> {
  const ctx = getWatchlistFs();
  if (!ctx || !ctx.fs || typeof ctx.fs.exists !== 'function') return false;

  try {
    // 1. Try modern v3 format first
    const existsV3 = await ctx.fs.exists(ctx.path);
    if (existsV3) {
      const content = await ctx.fs.readFile(ctx.path, 'utf8');
      const parsed = JSON.parse(content);
      if (parsed && typeof parsed === 'object') {
        const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
        const rawMeta = parsed.metadata && typeof parsed.metadata === 'object' ? parsed.metadata : {};
        const rawRemoved = Array.isArray(parsed.removedIds) ? parsed.removedIds : [];

        rawRemoved.forEach((id: any) => {
          if (id !== undefined && id !== null) {
            removedPropertyIds.add(String(id));
          }
        });

        Object.entries(rawMeta).forEach(([k, v]) => {
          if (v && typeof v === 'object' && !removedPropertyIds.has(String(k))) {
            const rawV = v as WatchlistItem;
            const normMeta = {
              ...rawV,
              imageUrl: (typeof rawV.imageUrl === 'string' && rawV.imageUrl.trim())
                ? resolveMediaUrl(rawV.imageUrl)
                : getDeterministicPropertyPhoto(rawV.id || k),
            };
            itemMetadata.set(String(k), normMeta as WatchlistItem);
          }
        });

        if (rawItems.length > 0) {
          const map = new Map<string, WatchlistItem>();
          rawItems.forEach((it: any) => {
            if (it && it.id !== undefined && it.id !== null) {
              const idStr = String(it.id);
              if (!removedPropertyIds.has(idStr)) {
                const normItem = {
                  ...it,
                  imageUrl: (typeof it.imageUrl === 'string' && it.imageUrl.trim())
                    ? resolveMediaUrl(it.imageUrl)
                    : getDeterministicPropertyPhoto(it.id),
                };
                map.set(idStr, normItem as WatchlistItem);
                itemMetadata.set(idStr, normItem as WatchlistItem);
              }
            }
          });
          watchlistItems = [...map.values()];
          return true;
        }
      }
    }

    // 2. Fallback to legacy v2 metadata file if v3 doesn't exist yet
    const existsV2 = await ctx.fs.exists(ctx.legacyPath);
    if (existsV2) {
      const content = await ctx.fs.readFile(ctx.legacyPath, 'utf8');
      const parsed = JSON.parse(content);
      if (parsed && typeof parsed === 'object') {
        const legacyItems: WatchlistItem[] = [];
        Object.entries(parsed).forEach(([k, v]) => {
          if (v && typeof v === 'object') {
            const idStr = String(k);
            if (!removedPropertyIds.has(idStr)) {
              const rawItem = v as WatchlistItem;
              const normItem = {
                ...rawItem,
                imageUrl: (typeof rawItem.imageUrl === 'string' && rawItem.imageUrl.trim())
                  ? resolveMediaUrl(rawItem.imageUrl)
                  : getDeterministicPropertyPhoto(rawItem.id || k),
              };
              itemMetadata.set(idStr, normItem as WatchlistItem);
              legacyItems.push(normItem as WatchlistItem);
            }
          }
        });
        if (legacyItems.length > 0) {
          watchlistItems = legacyItems;
          return true;
        }
      }
    }
  } catch {
    // Disk read fallback
  }
  return false;
}

async function savePersistedData(): Promise<void> {
  const ctx = getWatchlistFs();
  if (!ctx || !ctx.fs || typeof ctx.fs.writeFile !== 'function') return;

  try {
    const metaObj: Record<string, WatchlistItem> = {};
    itemMetadata.forEach((v, k) => {
      if (!removedPropertyIds.has(k)) {
        metaObj[k] = v;
      }
    });

    const payload = {
      version: 3,
      updatedAt: new Date().toISOString(),
      items: watchlistItems.filter(it => !removedPropertyIds.has(String(it.id))),
      metadata: metaObj,
      removedIds: Array.from(removedPropertyIds),
    };

    await ctx.fs.writeFile(ctx.path, JSON.stringify(payload), 'utf8');
    // Also save legacy map for backward compatibility
    await ctx.fs.writeFile(ctx.legacyPath, JSON.stringify(metaObj), 'utf8');
  } catch {
    // Disk write fallback
  }
}

function getUserKey(): string | null {
  const session = sessionStore.getSession();
  if (!session || !session.user) return null;
  const identity = session.user.email?.trim().toLowerCase()
    || String(session.user.phone || '').trim()
    || String(session.user.id ?? '').trim();
  return identity ? `${session.user.role || 'USER'}:${identity}` : 'authenticated_user';
}

function isRecord(value: unknown): value is DataRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function getFirst(record: DataRecord, keys: string[]): unknown {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) return record[key];
  }
  return undefined;
}

function getString(record: DataRecord, keys: string[], fallback: string): string {
  const value = getFirst(record, keys);
  return typeof value === 'string' || typeof value === 'number' ? String(value) : fallback;
}

function getNumber(record: DataRecord, keys: string[]): number {
  const value = getFirst(record, keys);
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseLocation(val: unknown): string {
  if (typeof val === 'string') return val;
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    const parts = [obj.area, obj.city, obj.state].filter(p => typeof p === 'string' && (p as string).trim());
    if (parts.length > 0) return parts.join(', ');
  }
  return '';
}

function resolveItemImage(property: DataRecord, matchedListing?: RentProperty, metadata?: WatchlistItem): string {
  // 1. Direct explicit image fields on property
  const directPropertyImage = getFirst(property, [
    'imageUrl',
    'primaryImageUrl',
    'coverImageUrl',
    'thumbnailUrl',
    'mediaUrl',
    'url',
  ]);
  if (
    typeof directPropertyImage === 'string' &&
    directPropertyImage.trim() &&
    directPropertyImage !== 'null' &&
    directPropertyImage !== 'undefined'
  ) {
    return resolveMediaUrl(directPropertyImage);
  }

  // 2. Media arrays on property
  const rawPropertyMedia = Array.isArray(property.media) && property.media.length > 0
    ? property.media
    : Array.isArray(property.mediaFiles) && property.mediaFiles.length > 0
      ? property.mediaFiles
      : [];
  if (rawPropertyMedia.length > 0) {
    const cover = getCoverImageMedia(rawPropertyMedia as any);
    const mediaVal = cover?.fileUrl || cover?.mediaUrl || cover?.url || cover?.path || cover?.filePath;
    if (typeof mediaVal === 'string' && mediaVal.trim()) {
      return resolveMediaUrl(mediaVal);
    }
  }

  // 3. Matched listing from rental/lease catalog
  if (matchedListing) {
    const listingDirect =
      (typeof matchedListing.primaryImageUrl === 'string' && matchedListing.primaryImageUrl) ||
      (typeof matchedListing.imageUrl === 'string' && matchedListing.imageUrl) ||
      (typeof (matchedListing as any).coverImageUrl === 'string' && (matchedListing as any).coverImageUrl);
    if (listingDirect && listingDirect.trim() && listingDirect !== 'null' && listingDirect !== 'undefined') {
      return resolveMediaUrl(listingDirect);
    }

    const rawListingMedia = Array.isArray(matchedListing.media) && matchedListing.media.length > 0
      ? matchedListing.media
      : Array.isArray((matchedListing as any).mediaFiles) && (matchedListing as any).mediaFiles.length > 0
        ? (matchedListing as any).mediaFiles
        : [];
    if (rawListingMedia.length > 0) {
      const cover = getCoverImageMedia(rawListingMedia as any);
      const mediaVal = cover?.fileUrl || cover?.mediaUrl || cover?.url || cover?.path || cover?.filePath;
      if (typeof mediaVal === 'string' && mediaVal.trim()) {
        return resolveMediaUrl(mediaVal);
      }
    }
  }

  // 4. Previously saved metadata image
  if (metadata?.imageUrl && typeof metadata.imageUrl === 'string' && metadata.imageUrl.trim()) {
    return resolveMediaUrl(metadata.imageUrl);
  }

  // 5. Deterministic curated photo fallback based on property ID
  const propId = getFirst(property, ['propertyId', 'id']) ?? matchedListing?.id ?? metadata?.id;
  return getDeterministicPropertyPhoto(propId);
}

function parseListingType(val: unknown): RentListingType {
  const str = String(val ?? '').toUpperCase();
  return str === 'LEASE' ? 'LEASE' : 'RENT';
}

function extractInterestRecords(response: unknown): DataRecord[] {
  let value = response;
  for (let depth = 0; depth < 4; depth += 1) {
    if (Array.isArray(value)) return value.filter(isRecord);
    if (!isRecord(value)) break;
    const records = getFirst(value, ['interests', 'propertyInterests', 'items', 'content', 'properties', 'data']);
    if (Array.isArray(records)) return records.filter(isRecord);
    if ('data' in value && value.data !== value) {
      value = value.data;
      continue;
    }
    break;
  }
  if (value === null || value === undefined) {
    return [];
  }
  if (Array.isArray(value)) return value.filter(isRecord);
  return [];
}

function toWatchlistItem(record: DataRecord, listingMap?: Map<string, RentProperty>): WatchlistItem {
  const property = isRecord(record.property)
    ? record.property
    : isRecord(record.propertyDetails)
      ? record.propertyDetails
      : record;
  const propertyId = getFirst(record, ['propertyId', 'property_id'])
    ?? getFirst(property, ['propertyId', 'id']);
  if ((typeof propertyId !== 'number' && typeof propertyId !== 'string') || !String(propertyId).trim()) {
    throw new Error('A property-interest record is missing its property ID.');
  }

  const idStr = String(propertyId);
  const metadata = itemMetadata.get(idStr);
  const matchedListing = listingMap?.get(idStr);

  const typeValue = getString(record, ['listingType', 'rentLeaseType', 'propertyType'], '')
    .toUpperCase();
  const propertyTypeValue = getString(property, ['listingType', 'rentLeaseType', 'propertyType'], '')
    .toUpperCase();
  const listingType: RentListingType = typeValue === 'LEASE' || propertyTypeValue === 'LEASE'
    ? 'LEASE'
    : typeValue === 'RENT' || propertyTypeValue === 'RENT'
      ? 'RENT'
      : (matchedListing?.listingType ? parseListingType(matchedListing.listingType) : (metadata?.listingType ?? 'RENT'));

  const resolvedImage = resolveItemImage(property, matchedListing, metadata);

  const title = getString(property, ['aboutProperty', 'propertyTitle', 'title', 'name', 'bedroomType'], '')
    || (typeof matchedListing?.aboutProperty === 'string' ? matchedListing.aboutProperty : '')
    || (typeof (matchedListing as unknown as Record<string, unknown>)?.propertyTitle === 'string' ? (matchedListing as unknown as Record<string, unknown>).propertyTitle as string : '')
    || (typeof matchedListing?.bedroomType === 'string' ? matchedListing.bedroomType : '')
    || (metadata?.title && metadata.title !== 'Property' ? metadata.title : '')
    || 'Residential Property';

  const price = getNumber(property, ['monthlyRent', 'leaseAmount', 'rentAmount', 'price'])
    || (typeof matchedListing?.monthlyRent === 'number' ? matchedListing.monthlyRent : 0)
    || (typeof (matchedListing as unknown as Record<string, unknown>)?.leaseAmount === 'number' ? (matchedListing as unknown as Record<string, unknown>).leaseAmount as number : 0)
    || metadata?.price
    || 0;

  const location = getString(property, ['location', 'address', 'area', 'city'], '')
    || parseLocation(matchedListing?.location)
    || (typeof matchedListing?.city === 'string' ? matchedListing.city : '')
    || metadata?.location
    || '';

  const propertyType = getString(property, ['propertyCategory', 'category'], '')
    || (typeof matchedListing?.propertyType === 'string' ? matchedListing.propertyType : '')
    || metadata?.propertyType
    || '';

  const bedroomType = getString(property, ['bedroomType'], '')
    || (typeof matchedListing?.bedroomType === 'string' ? matchedListing.bedroomType : '')
    || metadata?.bedroomType
    || '';

  const areaSqft = getNumber(property, ['areaSqft', 'carpetAreaSqft'])
    || (typeof matchedListing?.areaSqft === 'number' ? matchedListing.areaSqft : null)
    || metadata?.areaSqft
    || null;

  const noOfBedrooms = getNumber(property, ['noOfBedrooms', 'bedrooms'])
    || (typeof matchedListing?.noOfBedrooms === 'number' ? matchedListing.noOfBedrooms : null)
    || metadata?.noOfBedrooms
    || null;

  const noOfBathrooms = getNumber(property, ['noOfBathrooms', 'bathrooms'])
    || (typeof matchedListing?.noOfBathrooms === 'number' ? matchedListing.noOfBathrooms : null)
    || metadata?.noOfBathrooms
    || null;

  const amenities = getFirst(property, ['amenities'])
    ?? matchedListing?.amenities
    ?? metadata?.amenities;

  const isPremium = typeof property.isPremium === 'boolean'
    ? property.isPremium
    : typeof matchedListing?.isPremium === 'boolean'
      ? matchedListing.isPremium
      : metadata?.isPremium;

  return {
    ...metadata,
    id: propertyId,
    listingType,
    title,
    price,
    location,
    propertyType,
    bedroomType,
    areaSqft,
    noOfBedrooms,
    noOfBathrooms,
    amenities,
    isPremium,
    imageUrl: resolvedImage || getDeterministicPropertyPhoto(propertyId),
    addedAt: getString(record, ['createdAt', 'addedAt'], metadata?.addedAt ?? new Date().toISOString()),
    status: getString(record, ['status', 'interestStatus'], metadata?.status ?? ''),
    followupNote: getString(record, ['note', 'followupNote', 'lastNote'], metadata?.followupNote ?? ''),
    nextFollowupAt: getString(record, ['nextFollowupAt', 'followupAt'], metadata?.nextFollowupAt ?? ''),
  };
}

function notify(): void {
  const items = [...watchlistItems];
  listeners.forEach(listener => listener(items, ready, watchlistError));
}

async function loadCurrentUser(force = false): Promise<void> {
  const userKey = getUserKey();
  if (!force && currentUserKey === userKey && ready && watchlistItems.length > 0) return;

  currentUserKey = userKey;
  const generation = ++loadGeneration;

  // 1. Immediately restore persisted data from disk if memory is empty
  if (watchlistItems.length === 0) {
    await loadPersistedData();
    if (generation !== loadGeneration) return;
    if (watchlistItems.length > 0) {
      ready = true;
      watchlistError = null;
      notify();
    }
  }

  // If user is guest/unauthenticated, we are ready with the locally saved items!
  if (!userKey) {
    ready = true;
    watchlistError = null;
    notify();
    return;
  }

  // 2. Fetch interest records and listings to sync with server in background
  try {
    const [listingsResult, interestResult] = await Promise.allSettled([
      getAllRentalListings(),
      getMyPropertyInterests(),
    ]);

    if (generation !== loadGeneration) return;

    const listings = listingsResult.status === 'fulfilled' ? listingsResult.value : [];
    const listingMap = new Map<string, RentProperty>();
    listings.forEach(l => {
      listingMap.set(String(l.id), l);
    });

    // Start with all existing locally saved items that have not been removed
    const unique = new Map<string, WatchlistItem>();
    watchlistItems.forEach(item => {
      const key = String(item.id);
      if (!removedPropertyIds.has(key)) {
        unique.set(key, item);
      }
    });
    itemMetadata.forEach((metaItem, key) => {
      if (!removedPropertyIds.has(key) && !unique.has(key)) {
        unique.set(key, metaItem);
      }
    });

    // Merge server records if available
    if (interestResult.status === 'fulfilled') {
      try {
        const records = extractInterestRecords(interestResult.value);
        records.forEach(record => {
          const item = toWatchlistItem(record, listingMap);
          const key = String(item.id);
          // CRITICAL: If the user explicitly removed this property, never re-add it from server records!
          if (removedPropertyIds.has(key)) {
            return;
          }
          const existing = unique.get(key) || itemMetadata.get(key);
          const finalImage = (existing?.imageUrl && existing.imageUrl.trim() && !existing.imageUrl.includes('undefined'))
            ? existing.imageUrl
            : (item.imageUrl && item.imageUrl.trim() && !item.imageUrl.includes('undefined'))
              ? item.imageUrl
              : getDeterministicPropertyPhoto(item.id);
          const merged: WatchlistItem = {
            ...existing,
            ...item,
            imageUrl: finalImage,
            title: item.title && item.title !== 'Residential Property' ? item.title : (existing?.title || item.title),
            price: item.price || existing?.price || 0,
            location: item.location || existing?.location || '',
          };
          unique.set(key, merged);
          itemMetadata.set(key, merged);
        });
      } catch {
        // Server parse error; local items remain safe
      }
    }

    // Hydrate any items still missing image or title using listings
    unique.forEach((item, key) => {
      const match = listingMap.get(key);
      if (match) {
        if (!item.imageUrl || item.imageUrl.startsWith('/') || item.imageUrl.startsWith('uploads/')) {
          item.imageUrl = resolveItemImage({}, match, item);
        }
        if (!item.title || item.title === 'Residential Property') {
          item.title = (typeof match.aboutProperty === 'string' ? match.aboutProperty : '')
            || (typeof (match as any).propertyTitle === 'string' ? (match as any).propertyTitle : '')
            || (typeof match.bedroomType === 'string' ? match.bedroomType : '')
            || item.title;
        }
        if (!item.price) {
          item.price = (match.listingType === 'LEASE' ? match.leaseAmount : match.monthlyRent) || 0;
        }
        if (!item.location) {
          item.location = parseLocation(match.location) || match.city || '';
        }
      } else if (!item.imageUrl || (!item.imageUrl.startsWith('http') && !item.imageUrl.startsWith('https'))) {
        item.imageUrl = resolveMediaUrl(item.imageUrl) || getDeterministicPropertyPhoto(item.id);
      }
    });

    watchlistItems = [...unique.values()].filter(it => !removedPropertyIds.has(String(it.id)));
    watchlistError = null;
    await savePersistedData();
  } catch (error) {
    if (generation !== loadGeneration) return;
    // Log error, but NEVER clear watchlistItems!
    if (watchlistItems.length === 0) {
      watchlistError = error instanceof Error ? error.message : 'Could not load interested properties.';
    }
  } finally {
    if (generation === loadGeneration) {
      ready = true;
      notify();
    }
  }
}

function loadUser(): void {
  loadCurrentUser().catch(error => {
    if (watchlistItems.length === 0) {
      watchlistError = error instanceof Error ? error.message : 'Could not load interested properties.';
    }
    ready = true;
    notify();
  });
}

// Eagerly restore previously saved properties from disk on module evaluation
loadPersistedData().then(hasData => {
  if (hasData && watchlistItems.length > 0) {
    ready = true;
    notify();
  }
}).catch(() => {});

loadUser();
sessionStore.subscribe(loadUser);

async function addInterest(item: WatchlistItem): Promise<boolean> {
  const idStr = String(item.id);
  // Un-tombstone so property can be re-saved if user explicitly chooses to
  removedPropertyIds.delete(idStr);

  const alreadySaved = watchlistItems.some(existing => String(existing.id) === idStr);
  if (alreadySaved) return false;

  const resolvedImg = (item.imageUrl && typeof item.imageUrl === 'string' && item.imageUrl.trim())
    ? resolveMediaUrl(item.imageUrl)
    : getDeterministicPropertyPhoto(item.id);

  const addedItem: WatchlistItem = {
    ...item,
    imageUrl: resolvedImg,
    addedAt: item.addedAt || new Date().toISOString(),
  };

  // 1. Immediately save locally so property is NEVER lost
  itemMetadata.set(idStr, addedItem);
  watchlistItems = [addedItem, ...watchlistItems.filter(existing => String(existing.id) !== idStr)];
  watchlistError = null;
  ready = true;
  notify();
  savePersistedData().catch(() => {});
  toastListeners.forEach(listener => listener({ item: addedItem, action: 'added' }));

  // 2. Best-effort server sync if user is logged in
  const session = sessionStore.getSession();
  if (session && session.user) {
    try {
      await createPropertyInterest(item.id);
    } catch {
      // Local interest is preserved even if server request fails
    }
  }

  return true;
}

async function removeInterest(propertyId: Id): Promise<boolean> {
  const idStr = String(propertyId);
  // Mark tombstone so server sync never resurrects this removed property
  removedPropertyIds.add(idStr);
  itemMetadata.delete(idStr);
  watchlistItems = watchlistItems.filter(existing => String(existing.id) !== idStr);
  watchlistError = null;
  notify();
  savePersistedData().catch(() => {});

  // Best-effort server removal if logged in
  const session = sessionStore.getSession();
  if (session && session.user) {
    try {
      await removePropertyInterest(propertyId);
    } catch {
      // Local removal is preserved
    }
  }
  return true;
}

export const watchlistStore = {
  getItems(): WatchlistItem[] {
    return watchlistItems.filter(item => !removedPropertyIds.has(String(item.id)));
  },

  getState(): { ready: boolean; error: string | null } {
    return { ready, error: watchlistError };
  },

  isWatchlisted(id: Id, _listingType?: RentListingType): boolean {
    const idStr = String(id);
    if (removedPropertyIds.has(idStr)) return false;
    return watchlistItems.some(item => String(item.id) === idStr);
  },

  addItem(item: WatchlistItem): Promise<boolean> {
    return addInterest(item);
  },

  removeItem(id: Id, _listingType?: RentListingType): Promise<boolean> {
    return removeInterest(id);
  },

  toggle(item: WatchlistItem): Promise<boolean> {
    if (this.isWatchlisted(item.id)) {
      return removeInterest(item.id);
    }
    return addInterest(item);
  },

  clear(): Promise<boolean> {
    watchlistItems.forEach(it => removedPropertyIds.add(String(it.id)));
    watchlistItems = [];
    itemMetadata.clear();
    watchlistError = null;
    notify();
    savePersistedData().catch(() => {});
    return Promise.resolve(true);
  },

  reload(): Promise<void> {
    return loadCurrentUser(true);
  },

  subscribe(fn: StoreListener): () => void {
    listeners.add(fn);
    fn([...watchlistItems], ready, watchlistError);
    return () => listeners.delete(fn);
  },

  subscribeToast(fn: ToastListener): () => void {
    toastListeners.add(fn);
    return () => toastListeners.delete(fn);
  },
};

export function useWatchlist() {
  const [items, setItems] = useState<WatchlistItem[]>(watchlistStore.getItems());
  const [state, setState] = useState(watchlistStore.getState());

  useEffect(() => {
    return watchlistStore.subscribe((nextItems, isReady, error) => {
      setItems(nextItems);
      setState({ ready: isReady, error });
    });
  }, []);

  const isWatchlisted = (id: Id, listingType?: RentListingType) =>
    watchlistStore.isWatchlisted(id, listingType);
  const toggleWatchlist = (item: WatchlistItem) => watchlistStore.toggle(item);
  const removeFromWatchlist = (id: Id, listingType?: RentListingType) =>
    watchlistStore.removeItem(id, listingType);

  return {
    items,
    count: items.length,
    ready: state.ready,
    error: state.error,
    reload: watchlistStore.reload,
    isWatchlisted,
    toggleWatchlist,
    removeFromWatchlist,
  };
}
