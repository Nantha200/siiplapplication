type AgreementRecord = Record<string, unknown>;

export function getTenantAgreementStatus(agreement: AgreementRecord): string {
  const raw = String(
    agreement.status ??
      agreement.agreementStatus ??
      agreement.submissionStatus ??
      agreement.decision ??
      '',
  ).trim().toUpperCase().replace(/[\s-]+/g, '_');

  const acknowledged =
    Boolean(agreement.userAcknowledged ?? agreement.acknowledged) ||
    String(agreement.userAcknowledged ?? '').toLowerCase() === 'true';

  if ((raw === 'VERIFIED' || raw === 'ACKNOWLEDGED') && (acknowledged || raw === 'ACKNOWLEDGED')) {
    return 'ACKNOWLEDGED';
  }

  return raw;
}

export function areActiveAgreementsAcknowledged(agreements: AgreementRecord[]): boolean {
  const activeAgreements = agreements.filter(
    agreement => getTenantAgreementStatus(agreement) !== 'ARCHIVED',
  );
  return activeAgreements.length > 0 &&
    activeAgreements.every(agreement => getTenantAgreementStatus(agreement) === 'ACKNOWLEDGED');
}
