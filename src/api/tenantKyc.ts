import { apiGet, apiPost, http } from './client';
import { downloadAuthenticatedFile } from './fileDownload';

export type TenantKycDocumentType = string;

export interface TenantApplicationPayload {
  propertyType: 'RENT' | 'LEASE';
  propertyId?: number;
  invitationId?: number;
  feedbackToken?: string;
  intendedMoveInDate: string;
  expectedDuration: string;
  customerMessage?: string;
  numberOfOccupants: number;
  numberOfAdults: number;
  numberOfChildren: number;
  preferredFor?: 'FAMILY' | 'BOYS' | 'GIRLS' | string;
  requiredAmenities?: string;
  currentAddress?: string;
  currentLocality?: string;
  currentCity?: string;
  currentState?: string;
  currentPincode?: string;
  preferredContactMethod?: 'EMAIL' | 'PHONE' | 'SMS' | 'WHATSAPP' | string;
  alternateContactNumber?: string;
  employmentStatus?: string;
  companyOrBusinessName?: string;
  occupationOrDesignation?: string;
  monthlyIncomeRange?: string;
  incomeContributors?: number;
  hasCoApplicant?: boolean;
  coApplicantName?: string;
  coApplicantEmail?: string;
  coApplicantMobile?: string;
  previousLandlordName?: string;
  previousLandlordContact?: string;
  additionalNotes?: string;
  privacyConsentAccepted: true;
  accuracyDeclarationAccepted: true;
  privacyConsentVersion: string;
}

export interface TenantKycFile {
  uri: string;
  name: string;
  type: string;
  size?: number | null;
}

const MAX_KYC_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_KYC_MIME_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png']);

function requireId(id: number | string, label: string): string {
  const value = String(id).trim();
  if (!/^\d+$/.test(value)) throw new Error(`${label} must be a numeric ID.`);
  return encodeURIComponent(value);
}

function unwrapResponse<T>(response: T): T {
  if (response && typeof response === 'object' && !Array.isArray(response) && 'data' in response) {
    return (response as { data: T }).data;
  }
  return response;
}

export function normalizeKycDocumentType(type: string): string {
  const upper = String(type ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (upper === 'ADDRESS' || upper === 'ADDRESSPROOF') return 'ADDRESS_PROOF';
  if (upper === 'INCOME' || upper === 'INCOMEPROOF') return 'INCOME_PROOF';
  if (upper === 'EMPLOYMENT' || upper === 'EMPLOYMENTPROOF') return 'EMPLOYMENT_PROOF';
  if (upper === 'ID' || upper === 'IDENTITYPROOF' || upper === 'IDENTITY_PROOF') return 'IDENTITY';
  return upper;
}

function createKycForm(file: TenantKycFile, includeDocType?: string): FormData {
  if (!file.uri) throw new Error('Choose a KYC document before uploading.');

  const mimeType = (file.type || '').toLowerCase();
  const extension = (file.name || '').split('.').pop()?.toLowerCase() || '';
  let normalizedType = mimeType;
  if (!normalizedType || normalizedType === 'application/octet-stream' || normalizedType === 'image/jpg') {
    if (extension === 'pdf') normalizedType = 'application/pdf';
    else if (extension === 'png') normalizedType = 'image/png';
    else if (extension === 'jpg' || extension === 'jpeg') normalizedType = 'image/jpeg';
    else normalizedType = 'image/jpeg';
  }
  if (normalizedType === 'image/jpg') normalizedType = 'image/jpeg';

  if (!ALLOWED_KYC_MIME_TYPES.has(normalizedType)) {
    throw new Error('KYC documents must be PDF, JPEG, or PNG files.');
  }
  if (file.size != null && file.size > MAX_KYC_FILE_SIZE) {
    throw new Error('KYC documents must be 5 MB or smaller.');
  }

  const cleanExt = normalizedType === 'application/pdf' ? 'pdf' : normalizedType === 'image/png' ? 'png' : 'jpg';
  const cleanName = file.name || `kyc-document.${cleanExt}`;

  const form = new FormData();
  if (includeDocType) {
    form.append('documentType', includeDocType);
  }
  form.append('file', {
    uri: file.uri,
    name: cleanName,
    type: normalizedType,
  } as any);
  return form;
}

export async function submitTenantApplication(payload: TenantApplicationPayload): Promise<unknown> {
  return unwrapResponse(await apiPost<unknown>('/tenant-applications', payload));
}

export async function getMyTenantApplications(page = 0, size = 20): Promise<unknown> {
  return unwrapResponse(await apiGet<unknown>(
    `/tenant-applications/my-applications?page=${encodeURIComponent(String(page))}&size=${encodeURIComponent(String(size))}`,
  ));
}

export async function getTenantApplication(applicationId: number | string): Promise<unknown> {
  const id = requireId(applicationId, 'Application ID');
  return unwrapResponse(await apiGet<unknown>(`/tenant-applications/${id}`));
}

export async function withdrawTenantApplication(applicationId: number | string): Promise<unknown> {
  const id = requireId(applicationId, 'Application ID');
  return unwrapResponse(await apiPost<unknown>(`/tenant-applications/${id}/withdraw`));
}

export async function getTenantOnboarding(onboardingId: number | string): Promise<unknown> {
  const id = requireId(onboardingId, 'Onboarding ID');
  return unwrapResponse(await apiGet<unknown>(`/tenant/onboarding/${id}`));
}

export async function getTenantKycRequests(applicationId: number | string): Promise<unknown> {
  const id = requireId(applicationId, 'Application ID');
  return unwrapResponse(await apiGet<unknown>(`/tenant/onboarding/${id}/kyc/requests`));
}

export async function uploadTenantKycDocument(
  applicationId: number | string,
  documentType: TenantKycDocumentType,
  file: TenantKycFile,
): Promise<unknown> {
  const id = requireId(applicationId, 'Application ID');
  const normalizedType = normalizeKycDocumentType(documentType);

  const rawType = String(documentType ?? '').trim();
  const upperRawType = rawType.toUpperCase();
  const candidateTypes: string[] = [normalizedType];
  if (upperRawType && !candidateTypes.includes(upperRawType)) candidateTypes.push(upperRawType);
  if (rawType && !candidateTypes.includes(rawType)) candidateTypes.push(rawType);

  if (normalizedType === 'ADDRESS_PROOF') {
    for (const alt of ['ADDRESS', 'RENTAL_AGREEMENT', 'UTILITY_BILL', 'ELECTRICITY_BILL']) {
      if (!candidateTypes.includes(alt)) candidateTypes.push(alt);
    }
  } else if (normalizedType === 'IDENTITY') {
    for (const alt of ['IDENTITY_PROOF', 'AADHAAR', 'PAN', 'PASSPORT', 'VOTER_ID']) {
      if (!candidateTypes.includes(alt)) candidateTypes.push(alt);
    }
  } else if (normalizedType === 'INCOME_PROOF') {
    for (const alt of ['INCOME', 'PAYSLIP', 'SALARY_SLIP', 'BANK_STATEMENT']) {
      if (!candidateTypes.includes(alt)) candidateTypes.push(alt);
    }
  } else if (normalizedType === 'EMPLOYMENT_PROOF') {
    for (const alt of ['EMPLOYMENT', 'OFFER_LETTER', 'EMPLOYMENT_ID']) {
      if (!candidateTypes.includes(alt)) candidateTypes.push(alt);
    }
  }

  // Strategy 1: OpenAPI specification compliant (query param documentType, FormData contains ONLY 'file')
  const queryEndpoints = [
    (type: string) => `/tenant/onboarding/${id}/kyc/documents?documentType=${encodeURIComponent(type)}`,
    (type: string) => `/tenant-applications/${id}/kyc?documentType=${encodeURIComponent(type)}`,
  ];

  let lastError: unknown;
  for (const docType of candidateTypes) {
    for (const buildUrl of queryEndpoints) {
      try {
        const form = createKycForm(file);
        const response = await http.post<unknown>(
          buildUrl(docType),
          form,
          {
            headers: { 'Content-Type': 'multipart/form-data' },
          },
        );
        return unwrapResponse(response.data);
      } catch (err: any) {
        lastError = err;
        const msg = String(err?.message || err?.response?.data?.message || '').toLowerCase();
        if (msg.includes('unsupported document type') || err?.status === 404 || err?.response?.status === 404) {
          continue;
        }
      }
    }
  }

  // Strategy 2: FormData containing 'documentType' without query parameter
  const formEndpoints = [
    `/tenant/onboarding/${id}/kyc/documents`,
    `/tenant-applications/${id}/kyc`,
  ];
  for (const docType of candidateTypes) {
    for (const endpoint of formEndpoints) {
      try {
        const form = createKycForm(file, docType);
        const response = await http.post<unknown>(
          endpoint,
          form,
          {
            headers: { 'Content-Type': 'multipart/form-data' },
          },
        );
        return unwrapResponse(response.data);
      } catch (err: any) {
        lastError = err;
        const msg = String(err?.message || err?.response?.data?.message || '').toLowerCase();
        if (msg.includes('unsupported document type') || err?.status === 404 || err?.response?.status === 404) {
          continue;
        }
      }
    }
  }

  // Strategy 3: Both query param AND FormData (for legacy servers expecting both)
  for (const docType of candidateTypes) {
    for (const buildUrl of queryEndpoints) {
      try {
        const form = createKycForm(file, docType);
        const response = await http.post<unknown>(
          buildUrl(docType),
          form,
          {
            headers: { 'Content-Type': 'multipart/form-data' },
          },
        );
        return unwrapResponse(response.data);
      } catch (err: any) {
        lastError = err;
        const msg = String(err?.message || err?.response?.data?.message || '').toLowerCase();
        if (msg.includes('unsupported document type') || err?.status === 404 || err?.response?.status === 404) {
          continue;
        }
      }
    }
  }

  throw lastError;
}

export async function resubmitTenantKycDocument(
  applicationId: number | string,
  documentId: number | string,
  documentType: TenantKycDocumentType,
  file: TenantKycFile,
): Promise<unknown> {
  const appId = requireId(applicationId, 'Application ID');
  const docId = requireId(documentId, 'Document ID');
  const form = createKycForm(file);
  const response = await http.put<unknown>(`/tenant/onboarding/${appId}/kyc/documents/${docId}`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return unwrapResponse(response.data);
}

export async function getTenantKycDocuments(applicationId: number | string): Promise<unknown> {
  const id = requireId(applicationId, 'Application ID');
  try {
    return unwrapResponse(await apiGet<unknown>(`/tenant/onboarding/${id}/kyc/documents`));
  } catch (err: any) {
    if (err?.response?.status === 404 || err?.status === 404) {
      return unwrapResponse(await apiGet<unknown>(`/tenant-applications/${id}/kyc`));
    }
    throw err;
  }
}

export async function downloadTenantKycDocument(
  documentId: number | string,
  fileName?: string,
  mimeType?: string,
): Promise<string> {
  const id = requireId(documentId, 'Document ID');
  return downloadAuthenticatedFile(
    `/tenant-applications/kyc/${id}/download`,
    fileName || `kyc-document-${id}`,
    mimeType || 'application/octet-stream',
  );
}
