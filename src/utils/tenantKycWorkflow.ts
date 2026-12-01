type KycDocument = Record<string, unknown>;

function normalizedValue(value: unknown): string {
  return String(value ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
}

export function getKycDocumentType(document: KycDocument): string {
  return normalizedValue(
    document.documentType ??
    document.kycDocumentType ??
    document.documentCategory ??
    document.type,
  );
}

export function getKycDocumentStatus(document: KycDocument): string {
  return normalizedValue(
    document.documentStatus ??
    document.verificationStatus ??
    document.status ??
    document.decision,
  );
}

export function hasRequiredAcceptedKycDocuments(documents: KycDocument[]): boolean {
  const acceptedTypes = new Set(
    documents
      .filter(document => ['ACCEPTED', 'VERIFIED'].includes(getKycDocumentStatus(document)))
      .map(getKycDocumentType),
  );
  return acceptedTypes.has('IDENTITY') && acceptedTypes.has('ADDRESS_PROOF');
}

export function hasRequiredAcceptedKycSummary(summary: KycDocument): boolean {
  if (summary.complete === true ||
    (summary.identityAccepted === true && summary.addressProofAccepted === true)) {
    return true;
  }
  const documents = Array.isArray(summary.documents)
    ? summary.documents.filter(
      (document): document is KycDocument =>
        Boolean(document) && typeof document === 'object' && !Array.isArray(document),
    )
    : [];
  return hasRequiredAcceptedKycDocuments(documents);
}

export function getKycSummaryStatus(summary: KycDocument): string {
  if (hasRequiredAcceptedKycSummary(summary)) return 'FULLY_VERIFIED';

  const documents = Array.isArray(summary.documents)
    ? summary.documents.filter(
      (document): document is KycDocument =>
        Boolean(document) && typeof document === 'object' && !Array.isArray(document),
    )
    : [];
  const counts = summary.byStatus && typeof summary.byStatus === 'object' &&
    !Array.isArray(summary.byStatus)
    ? summary.byStatus as Record<string, unknown>
    : {};
  const hasStatus = (statuses: string[]) => Object.entries(counts).some(([status, count]) =>
    statuses.includes(normalizedValue(status)) && Number(count) > 0,
  );
  if (hasStatus(['CORRECTION_REQUIRED', 'CORRECTION_NEEDED'])) return 'CORRECTION_REQUIRED';
  if (hasStatus(['SUBMITTED', 'AWAITING_REVIEW'])) return 'AWAITING_REVIEW';
  if (hasStatus(['REJECTED'])) return 'REJECTED';
  if (hasStatus(['PENDING_UPLOAD', 'PENDING'])) return 'PENDING_UPLOAD';
  if (hasStatus(['ACCEPTED', 'VERIFIED'])) return 'PARTIAL';

  if (Number(summary.totalDocuments) === 0) return 'PENDING_UPLOAD';
  if (summary.identityAccepted === true || summary.addressProofAccepted === true) return 'PARTIAL';
  if (documents.some(document => ['SUBMITTED', 'AWAITING_REVIEW'].includes(getKycDocumentStatus(document)))) {
    return 'AWAITING_REVIEW';
  }
  if (documents.some(document => getKycDocumentStatus(document) === 'CORRECTION_REQUIRED')) {
    return 'CORRECTION_REQUIRED';
  }
  if (documents.some(document => getKycDocumentStatus(document) === 'REJECTED')) return 'REJECTED';
  return '';
}
