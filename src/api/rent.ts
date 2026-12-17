import { ApiError } from './errors';
import { Id, RentListingType, RentalSubmissionPayload, RentProperty } from '../types/api';
import { resolveMediaUrl } from '../utils/media';
import { apiGet, apiPost, extractList } from './client';

import { publicCache, CACHE_TTL } from '../utils/cache';
import { networkManager } from '../utils/network';
import { isPropertyAvailableForCustomer } from '../utils/propertyOccupancyStore';

/** Website default: page 0, size 100, then page client-side (8 per page). */
export const RENT_PAGE_SIZE = 100;

const tag = (list: RentProperty[], listingType: RentListingType): RentProperty[] =>
  list.map(p => ({ ...p, listingType: p.listingType || listingType }));

/** GET /api/rent/properties?page&size with offline cache fallback */
export async function getRentProperties(page = 0, size = RENT_PAGE_SIZE): Promise<RentProperty[]> {
  const cacheKey = `rent_properties_${page}_${size}`;
  try {
    const data = await apiGet<unknown>('/rent/properties', { params: { page, size } });
    const rawList = extractList<RentProperty>(data);
    const available = rawList.filter(isPropertyAvailableForCustomer);
    const tagged = tag(available, 'RENT');
    if (tagged.length > 0) {
      publicCache.set(cacheKey, tagged, CACHE_TTL.LISTINGS);
      networkManager.setStatus('ONLINE');
    }
    return tagged;
  } catch (err) {
    const cached = publicCache.get<RentProperty[]>(cacheKey, { allowStale: true });
    if (cached && cached.data.length > 0) {
      networkManager.setStatus('OFFLINE');
      return cached.data.filter(isPropertyAvailableForCustomer);
    }
    throw err;
  }
}

/** GET /api/lease/properties?page&size with offline cache fallback */
export async function getLeaseProperties(page = 0, size = RENT_PAGE_SIZE): Promise<RentProperty[]> {
  const cacheKey = `lease_properties_${page}_${size}`;
  try {
    const data = await apiGet<unknown>('/properties/lease', { params: { page, size } });
    const rawList = extractList<Record<string, unknown>>(data);
    const available = rawList.filter(isPropertyAvailableForCustomer);
    const tagged = available.map(normalizeLeaseProperty);
    if (tagged.length > 0) {
      publicCache.set(cacheKey, tagged, CACHE_TTL.LISTINGS);
      networkManager.setStatus('ONLINE');
    }
    return tagged;
  } catch (err) {
    const cached = publicCache.get<RentProperty[]>(cacheKey, { allowStale: true });
    if (cached && cached.data.length > 0) {
      networkManager.setStatus('OFFLINE');
      return cached.data.filter(isPropertyAvailableForCustomer);
    }
    throw err;
  }
}

/**
 * Normalise a raw lease property from the API.
 * The lease endpoints use different field names than the rent endpoints and
 * the app's RentProperty type. Map them here so the rest of the app doesn't
 * need to know about the backend's naming inconsistency.
 *
 * Actual API fields observed (lease):
 *   propertyTitle   → aboutProperty
 *   securityDeposit → depositAmount
 *   leaseDuration   → depositDuration
 *   lockInPeriod    → new field (pass through)
 */
function normalizeLeaseProperty(raw: Record<string, unknown>): RentProperty {
  return {
    ...raw,
    // Map propertyTitle → aboutProperty (lease list + detail both use propertyTitle)
    aboutProperty: (raw.propertyTitle as string | undefined) || (raw.aboutProperty as string | undefined),
    // Map securityDeposit → depositAmount
    depositAmount: (raw.securityDeposit as number | null | undefined) ?? (raw.depositAmount as number | null | undefined),
    // Map leaseDuration → depositDuration
    depositDuration: (raw.leaseDuration as string | undefined) || (raw.depositDuration as string | undefined),
    // Ensure listingType is always set for lease properties
    listingType: 'LEASE',
  } as RentProperty;
}

/** GET /api/rent/properties/{id} or /api/lease/properties/{id} with offline cache fallback */
export async function getRentalDetails(id: Id, listingType: RentListingType): Promise<RentProperty> {
  const cacheKey = `rental_detail_${listingType}_${id}`;
  try {
    const raw = await apiGet<unknown>(
      listingType === 'LEASE'
        ? `/properties/details/${id}`
        : `/rent/properties/${id}`,
    );

    // Lease detail endpoint returns { content: {...}, success: true }
    // Rent detail endpoint returns the object directly
    let propertyRaw: Record<string, unknown>;
    if (raw && typeof raw === 'object' && 'content' in (raw as object) && typeof (raw as Record<string, unknown>).content === 'object') {
      propertyRaw = (raw as { content: Record<string, unknown> }).content;
    } else {
      propertyRaw = raw as Record<string, unknown>;
    }

    const res: RentProperty = listingType === 'LEASE'
      ? normalizeLeaseProperty(propertyRaw)
      : { ...(propertyRaw as RentProperty), listingType: (propertyRaw.listingType as string | undefined) || 'RENT' };

    publicCache.set(cacheKey, res, CACHE_TTL.PROPERTY_DETAILS);
    networkManager.setStatus('ONLINE');
    return res;
  } catch (err) {
    const cached = publicCache.get<RentProperty>(cacheKey, { allowStale: true });
    if (cached && cached.data) {
      networkManager.setStatus('OFFLINE');
      return cached.data;
    }
    throw err;
  }
}


/**
 * Website behaviour: fetch rent and lease in parallel; if one fails the other
 * still renders. Throws only when BOTH fail.
 */
export async function getAllRentalListings(): Promise<RentProperty[]> {
  const cacheKey = 'all_rental_listings';
  const [rent, lease] = await Promise.allSettled([getRentProperties(), getLeaseProperties()]);
  if (rent.status === 'rejected' && lease.status === 'rejected') {
    const cached = publicCache.get<RentProperty[]>(cacheKey, { allowStale: true });
    if (cached?.data && cached.data.length > 0) {
      return cached.data.filter(isPropertyAvailableForCustomer);
    }
    throw rent.reason;
  }
  const combined = [
    ...(rent.status === 'fulfilled' ? rent.value : []),
    ...(lease.status === 'fulfilled' ? lease.value : []),
  ].filter(isPropertyAvailableForCustomer);
  if (combined.length > 0) {
    publicCache.set(cacheKey, combined, CACHE_TTL.LISTINGS);
  }
  return combined;
}

export const rentMediaUrl = (fileUrl: unknown): string => resolveMediaUrl(fileUrl);

export interface PropertySubmissionResponse {
  success?: boolean;
  message?: string;
  propertyId?: number;
  id?: number;
  ownerUploadToken?: string;
  approvalStatus?: string;
}

async function postPropertySubmission(
  path: string,
  payload: unknown,
): Promise<PropertySubmissionResponse> {
  const response = await apiPost<PropertySubmissionResponse>(path, payload);
  if (response?.success === false) {
    throw new ApiError('client', response.message || 'The property submission was not accepted.');
  }
  return response;
}

/**
 * Submits property to POST /api/rent/submit or POST /api/lease/submit per PMS API doc.
 */
export async function submitRentalProperty(payload: RentalSubmissionPayload): Promise<PropertySubmissionResponse> {
  if (!payload?.provider || !payload?.property) {
    throw new ApiError('client', 'Provider and property details are required to submit a listing.');
  }
  if (/commercial|office|shop|retail|warehouse|industrial/i.test(payload.property.propertyType)) {
    throw new ApiError('client', 'Only residential properties can be submitted for rent or lease.');
  }
  const isLease = payload.provider.lookingFor === 'LEASE';

  let cleanPhone = payload.provider.phone.trim().replace(/\s+/g, '');
  if (!cleanPhone.startsWith('+')) {
    if (cleanPhone.length === 10) cleanPhone = '+91' + cleanPhone;
    else if (cleanPhone.startsWith('91')) cleanPhone = '+' + cleanPhone;
  }

  if (isLease) {
    // Schema matches POST /api/lease/submit
    const leaseAmt = Number(payload.property.depositAmount) || 0;
    const finalArea = (payload.property.area && payload.property.area.trim()) || payload.provider.location || 'Local Area';
    const finalCity = (payload.property.city && payload.property.city.trim()) || 'Coimbatore';
    const finalState = (payload.property.state && payload.property.state.trim()) || 'Tamil Nadu';

    const leasePayload = {
      propertyCategory: 'Residential',
      propertyType: payload.property.propertyType,
      propertyTitle: payload.property.aboutProperty || `${payload.property.bedroomType} ${payload.property.propertyType} in ${finalArea}`,
      description: payload.property.description || payload.property.aboutProperty || 'Residential lease listing',
      area: finalArea,
      city: finalCity,
      state: finalState,
      pincode: payload.property.pincode ? payload.property.pincode.trim() : '',
      landmark: '',
      areaSqft: payload.property.areaSqft ? Number(payload.property.areaSqft) : null,
      carpetAreaSqft: payload.property.carpetAreaSqft ? Number(payload.property.carpetAreaSqft) : null,
      bedroomType: payload.property.bedroomType,
      furnishingType: payload.property.furnishingType,
      preferredFor: payload.property.preferredFor,
      amenities: payload.property.amenities,
      facingDirection: payload.property.facingDirection,
      leaseAmount: leaseAmt,
      securityDeposit: payload.property.securityDeposit ? Number(payload.property.securityDeposit) : null,
      leaseDuration: payload.property.depositDuration || '',
      availableFrom: payload.property.availableFrom || '',
      providerName: payload.provider.name,
      providerPhone: cleanPhone,
      providerEmail: payload.provider.email,
      providerLocation: payload.provider.location,
      providerType: 'OWNER',
      ownerAuthorityConfirmed: true,
      property: {
        ...payload.property,
        area: finalArea,
        city: finalCity,
        state: finalState,
      },
    };

    const res = await postPropertySubmission('/lease/submit', leasePayload);
    return res;
  } else {
    // Schema matches POST /api/rent/submit with nested provider
    const rentPayload = {
      provider: {
        name: payload.provider.name,
        phone: cleanPhone,
        email: payload.provider.email,
        location: payload.provider.location,
        lookingFor: 'RENT',
      },
      property: {
        propertyType: payload.property.propertyType,
        bedroomType: payload.property.bedroomType,
        noOfBedrooms: payload.property.noOfBedrooms ? Number(payload.property.noOfBedrooms) : null,
        noOfBathrooms: payload.property.noOfBathrooms ? Number(payload.property.noOfBathrooms) : null,
        furnishingType: payload.property.furnishingType,
        aboutProperty: payload.property.aboutProperty,
        description: payload.property.description,
        area: (payload.property.area && payload.property.area.trim()) || payload.provider.location || 'Local Area',
        city: (payload.property.city && payload.property.city.trim()) || 'Coimbatore',
        state: (payload.property.state && payload.property.state.trim()) || 'Tamil Nadu',
        pincode: payload.property.pincode ? payload.property.pincode.trim() : '',
        preferredFor: payload.property.preferredFor,
        amenities: payload.property.amenities,
        areaSqft: payload.property.areaSqft ? Number(payload.property.areaSqft) : null,
        depositAmount: payload.property.depositAmount ? Number(payload.property.depositAmount) : null,
        monthlyRent: payload.property.monthlyRent ? Number(payload.property.monthlyRent) : null,
        depositDuration: payload.property.depositDuration,
        availableFrom: payload.property.availableFrom || '',
        facingDirection: payload.property.facingDirection,
        ownerAuthorityConfirmed: true,
      },
    };

    const res = await postPropertySubmission('/rent/submit', rentPayload);
    return res;
  }
}

/**
 * Uploads media for a submitted property:
 * POST /api/rent/submissions/{propertyId}/upload-media
 * or POST /api/lease/submissions/{propertyId}/upload-media
 */
export async function uploadSubmissionMedia(params: {
  propertyId: number | string;
  isLease: boolean;
  file: { uri: string; name: string; type: string };
  uploadToken?: string;
  mediaType?: 'IMAGE' | 'VIDEO';
  isPrimary?: boolean;
}): Promise<unknown> {
  const base = params.isLease ? '/lease' : '/rent';
  const url = `${base}/submissions/${params.propertyId}/upload-media?mediaType=${params.mediaType ?? 'IMAGE'}&isPrimary=${params.isPrimary ? 'true' : 'false'}`;

  const formData = new FormData();
  formData.append('file', {
    uri: params.file.uri,
    name: params.file.name,
    type: params.file.type || 'image/jpeg',
  } as any);

  const headers: Record<string, string> = {
    'Content-Type': 'multipart/form-data',
  };
  if (params.uploadToken) {
    headers['X-Owner-Upload-Token'] = params.uploadToken;
  }

  const response = await apiPost<unknown>(url, formData, { headers });
  if (
    response &&
    typeof response === 'object' &&
    'success' in response &&
    (response as { success?: unknown }).success === false
  ) {
    const message = 'message' in response && typeof (response as { message?: unknown }).message === 'string'
      ? (response as { message: string }).message
      : 'Property photos could not be uploaded.';
    throw new ApiError('client', message);
  }
  return response;
}
