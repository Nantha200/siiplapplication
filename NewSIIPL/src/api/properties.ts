import { ENV } from '../config/env';
import {
  CreatePropertyPayload,
  Id,
  Property,
  PropertyMediaItem,
  PropertyMediaSection,
  UploadFile,
} from '../types/api';
import { ApiError } from './errors';
import { apiGet, apiPost, extractList, http } from './client';
import { publicCache, CACHE_TTL } from '../utils/cache';

/**
 * Buy / Sell property API (public operations only).
 * The Admin API supports property CRUD, listing filters, and media management.
 *
 * NOTE: the website's propertyService.js pointed these at http://localhost:8080
 * by default, so it is unconfirmed that /api/properties is live on production.
 */

/** GET /api/properties (website sends no paging params; handles array or {content}). */
export async function getProperties(): Promise<Property[]> {
  const cacheKey = 'buy_properties';
  try {
    const list = extractList<Property>(await apiGet<unknown>('/properties'));
    if (list.length > 0) {
      publicCache.set(cacheKey, list, CACHE_TTL.LISTINGS);
    }
    return list;
  } catch (err) {
    const cached = publicCache.get<Property[]>(cacheKey, { allowStale: true });
    if (cached?.data && cached.data.length > 0) {
      return cached.data;
    }
    throw err;
  }
}

function requirePropertyPathValue(value: Id | string, label: string): string {
  const clean = String(value).trim();
  if (!clean) throw new ApiError('client', `${label} is required.`);
  return encodeURIComponent(clean);
}

/** GET /api/properties/featured */
export async function getFeaturedProperties(): Promise<Property[]> {
  return extractList<Property>(await apiGet<unknown>('/properties/featured'));
}

/** GET /api/properties/listing-type/{type} */
export async function getPropertiesByListingType(type: string): Promise<Property[]> {
  const value = requirePropertyPathValue(type, 'Listing type');
  return extractList<Property>(await apiGet<unknown>(`/properties/listing-type/${value}`));
}

/** GET /api/properties/property-type/{type} */
export async function getPropertiesByType(type: string): Promise<Property[]> {
  const value = requirePropertyPathValue(type, 'Property type');
  return extractList<Property>(await apiGet<unknown>(`/properties/property-type/${value}`));
}

/** GET /api/properties/status/{status} */
export async function getPropertiesByStatus(status: string): Promise<Property[]> {
  const value = requirePropertyPathValue(status, 'Property status');
  return extractList<Property>(await apiGet<unknown>(`/properties/status/${value}`));
}

/** GET /api/properties/listing-type/{type}/status/{status} */
export async function getPropertiesByListingTypeAndStatus(
  type: string,
  status: string,
): Promise<Property[]> {
  const listingType = requirePropertyPathValue(type, 'Listing type');
  const propertyStatus = requirePropertyPathValue(status, 'Property status');
  return extractList<Property>(
    await apiGet<unknown>(`/properties/listing-type/${listingType}/status/${propertyStatus}`),
  );
}

/** GET /api/properties/city/{city} */
export async function getPropertiesByCity(city: string): Promise<Property[]> {
  const value = requirePropertyPathValue(city, 'City');
  return extractList<Property>(await apiGet<unknown>(`/properties/city/${value}`));
}

/** GET /api/properties/{id}. PropertyEnquiry accepts the object or {data}. */
export async function getProperty(id: Id): Promise<Property> {
  const data = await apiGet<unknown>(`/properties/${id}`);
  if (data && typeof data === 'object' && 'data' in data && (data as { data?: unknown }).data) {
    return (data as { data: Property }).data;
  }
  return data as Property;
}

/** GET /api/properties/{id}/media[?section=]. Accepts array, {media}, {propertyMedia}, {data}, {content}. */
export async function getPropertyMedia(id: Id, section?: string): Promise<PropertyMediaItem[]> {
  try {
    const data = await apiGet<unknown>(`/properties/${id}/media`, {
      params: section ? { section } : undefined,
    });
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const d = data as { media?: unknown; propertyMedia?: unknown };
      if (Array.isArray(d.media)) return d.media as PropertyMediaItem[];
      if (Array.isArray(d.propertyMedia)) return d.propertyMedia as PropertyMediaItem[];
    }
    return extractList<PropertyMediaItem>(data);
  } catch (error) {
    const apiError = error instanceof ApiError ? error : new ApiError('server', 'Property media is currently unavailable.');
    if (apiError.status === 404 || apiError.status === 500) {
      return [];
    }
    throw apiError;
  }
}

/** POST /api/properties (JSON). The created property may come back as {data}. */
export async function createProperty(payload: CreatePropertyPayload): Promise<Property> {
  const data = await apiPost<unknown>('/properties', payload);
  const property =
    data && typeof data === 'object' && 'data' in data && (data as { data?: unknown }).data
      ? (data as { data: Property }).data
      : (data as Property);
  if (!property || property.id === undefined || property.id === null) {
    throw new ApiError('parse', 'Property was created but its ID was not returned.');
  }
  return property;
}

/** PUT /api/properties/{id}/media/{mediaId} */
export async function updatePropertyMedia(
  propertyId: Id,
  mediaId: Id,
  payload: Partial<PropertyMediaItem>,
): Promise<unknown> {
  const property = requirePropertyPathValue(propertyId, 'Property ID');
  const media = requirePropertyPathValue(mediaId, 'Media ID');
  const response = await http.put<unknown>(`/properties/${property}/media/${media}`, payload);
  return response.data;
}

/** DELETE /api/properties/{id}/media/{mediaId} */
export async function deletePropertyMedia(propertyId: Id, mediaId: Id): Promise<void> {
  const property = requirePropertyPathValue(propertyId, 'Property ID');
  const media = requirePropertyPathValue(mediaId, 'Media ID');
  await http.delete(`/properties/${property}/media/${media}`);
}

/** Website rule: video -> VIDEO, first image -> HERO, remaining images -> GALLERY. */
export function sectionForUpload(file: UploadFile, index: number): PropertyMediaSection {
  if (file.type.startsWith('video/')) return 'VIDEO';
  return index === 0 ? 'HERO' : 'GALLERY';
}

/**
 * POST /api/properties/{id}/media (multipart: <field>, section).
 * Refuses to send until ENV.PROPERTY_MEDIA_UPLOAD_FIELD is verified.
 */
export async function uploadPropertyMedia(
  propertyId: Id,
  file: UploadFile,
  section: PropertyMediaSection,
): Promise<unknown> {
  const field = ENV.PROPERTY_MEDIA_UPLOAD_FIELD;
  if (field === null) {
    throw new ApiError(
      'config',
      'Photo upload is not enabled yet: the backend upload field name has not been confirmed.',
    );
  }
  const form = new FormData();
  form.append(field, file as unknown as Blob);
  form.append('section', section);
  const res = await http.post(`/properties/${propertyId}/media`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: ENV.UPLOAD_TIMEOUT_MS,
  });
  return res.data;
}
