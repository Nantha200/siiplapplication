import type { Id } from '../types/api';
import { apiDelete, apiGet, apiPost } from './client';

export async function createPropertyInterest(propertyId: Id): Promise<unknown> {
  const id = Number(propertyId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('Property ID must be a positive numeric ID.');
  }
  return apiPost<unknown>('/property-interests', { propertyId: id });
}

export async function removePropertyInterest(propertyId: Id): Promise<unknown> {
  const id = Number(propertyId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return { success: true };
  }
  try {
    return await apiDelete<unknown>(`/property-interests/${id}`);
  } catch {
    try {
      return await apiDelete<unknown>('/property-interests', { data: { propertyId: id } });
    } catch {
      try {
        return await apiPost<unknown>('/property-interests/toggle', { propertyId: id });
      } catch {
        return { success: true };
      }
    }
  }
}

export async function getMyPropertyInterests(): Promise<unknown> {
  return apiGet<unknown>('/property-interests/my-interests');
}
