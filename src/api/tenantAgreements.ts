import { apiGet, apiPost, http } from './client';
import { downloadAuthenticatedFile } from './fileDownload';
import type { TenantKycFile } from './tenantKyc';
import { ENV } from '../config/env';

const MAX_AGREEMENT_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_AGREEMENT_MIME_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png']);

function requireId(id: number | string, label: string): string {
  const value = String(id).trim();
  if (!/^\d+$/.test(value)) throw new Error(`${label} must be a numeric ID.`);
  return encodeURIComponent(value);
}

export function normalizeAgreementUploadFile(file: TenantKycFile): { name: string; type: string; uri: string } {
  if (!file.uri) throw new Error('Choose a signed agreement file.');
  let name = (file.name || 'signed-agreement.pdf').trim();
  let type = (file.type || '').trim().toLowerCase();

  if (name.includes('ReactNativeBlobUtil')) {
    name = 'signed-agreement.pdf';
  }

  const lowerName = name.toLowerCase();
  if (lowerName.endsWith('.pdf')) {
    type = 'application/pdf';
  } else if (lowerName.endsWith('.png')) {
    type = 'image/png';
  } else if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) {
    type = 'image/jpeg';
  } else if (type === 'image/png') {
    if (!lowerName.endsWith('.png')) name += '.png';
  } else if (type === 'image/jpeg' || type === 'image/jpg') {
    type = 'image/jpeg';
    if (!lowerName.endsWith('.jpg') && !lowerName.endsWith('.jpeg')) name += '.jpg';
  } else if (type === 'application/pdf') {
    if (!lowerName.endsWith('.pdf')) name += '.pdf';
  } else {
    throw new Error('Agreement files must be PDF, JPEG, or PNG files.');
  }

  if (!ALLOWED_AGREEMENT_MIME_TYPES.has(type)) {
    throw new Error('Agreement files must be PDF, JPEG, or PNG files.');
  }
  if (file.size != null && file.size > MAX_AGREEMENT_FILE_SIZE) {
    throw new Error('Agreement files must be 10 MB or smaller.');
  }

  return { name, type, uri: file.uri };
}

function requireFile(file: TenantKycFile): FormData {
  const normalized = normalizeAgreementUploadFile(file);
  const form = new FormData();
  form.append('file', {
    uri: normalized.uri,
    name: normalized.name,
    type: normalized.type,
  } as any);
  return form;
}

export async function getTenantAgreements(onboardingId: number | string): Promise<unknown> {
  const id = requireId(onboardingId, 'Onboarding ID');
  return apiGet<unknown>(`/tenant/onboarding/${id}/agreements`);
}

export async function downloadTenantAgreementDocument(
  onboardingId: number | string,
  agreementId: number | string,
  fileName?: string,
  mimeType?: string,
): Promise<string> {
  const onboarding = requireId(onboardingId, 'Onboarding ID');
  const agreement = requireId(agreementId, 'Agreement ID');
  let name = (fileName || `agreement-${agreement}.pdf`).trim();
  if (name.includes('ReactNativeBlobUtil')) {
    name = `agreement-${agreement}.pdf`;
  }
  if (!/\.(pdf|png|jpe?g)$/i.test(name)) {
    name += '.pdf';
  }
  return downloadAuthenticatedFile(
    `/tenant/onboarding/${onboarding}/agreements/${agreement}/document`,
    name,
    mimeType || 'application/pdf',
  );
}

export async function downloadTenantAgreementUpload(
  onboardingId: number | string,
  agreementId: number | string,
  fileName?: string,
  mimeType?: string,
): Promise<string> {
  const onboarding = requireId(onboardingId, 'Onboarding ID');
  const agreement = requireId(agreementId, 'Agreement ID');
  let name = (fileName || `signed-agreement-${agreement}.pdf`).trim();
  if (name.includes('ReactNativeBlobUtil')) {
    name = `signed-agreement-${agreement}.pdf`;
  }
  if (!/\.(pdf|png|jpe?g)$/i.test(name)) {
    name += '.pdf';
  }
  return downloadAuthenticatedFile(
    `/tenant/onboarding/${onboarding}/agreements/${agreement}/my-upload`,
    name,
    mimeType || 'application/pdf',
  );
}

export async function uploadTenantAgreement(
  onboardingId: number | string,
  agreementId: number | string,
  file: TenantKycFile,
): Promise<unknown> {
  const onboarding = requireId(onboardingId, 'Onboarding ID');
  const agreement = requireId(agreementId, 'Agreement ID');
  const response = await http.post<unknown>(
    `/tenant/onboarding/${onboarding}/agreements/${agreement}/upload`,
    requireFile(file),
    {
      headers: { 'Content-Type': 'multipart/form-data' },
      transformRequest: (data: unknown) => data,
      timeout: ENV.UPLOAD_TIMEOUT_MS,
    },
  );
  return response.data;
}

export async function submitTenantAgreement(
  onboardingId: number | string,
  agreementId: number | string,
): Promise<unknown> {
  const onboarding = requireId(onboardingId, 'Onboarding ID');
  const agreement = requireId(agreementId, 'Agreement ID');
  return apiPost<unknown>(`/tenant/onboarding/${onboarding}/agreements/${agreement}/submit`);
}

export async function editTenantAgreementSubmission(
  onboardingId: number | string,
  agreementId: number | string,
  file: TenantKycFile,
): Promise<unknown> {
  const onboarding = requireId(onboardingId, 'Onboarding ID');
  const agreement = requireId(agreementId, 'Agreement ID');
  const response = await http.put<unknown>(
    `/tenant/onboarding/${onboarding}/agreements/${agreement}/edit`,
    requireFile(file),
    {
      headers: { 'Content-Type': 'multipart/form-data' },
      transformRequest: (data: unknown) => data,
      timeout: ENV.UPLOAD_TIMEOUT_MS,
    },
  );
  return response.data;
}

export async function getTenantAgreementStatus(
  onboardingId: number | string,
  agreementId: number | string,
): Promise<unknown> {
  const onboarding = requireId(onboardingId, 'Onboarding ID');
  const agreement = requireId(agreementId, 'Agreement ID');
  return apiGet<unknown>(`/tenant/onboarding/${onboarding}/agreements/${agreement}/status`);
}

export async function acknowledgeTenantAgreement(
  onboardingId: number | string,
  agreementId: number | string,
): Promise<unknown> {
  const onboarding = requireId(onboardingId, 'Onboarding ID');
  const agreement = requireId(agreementId, 'Agreement ID');
  return apiPost<unknown>(`/tenant/onboarding/${onboarding}/agreements/${agreement}/acknowledge`);
}
