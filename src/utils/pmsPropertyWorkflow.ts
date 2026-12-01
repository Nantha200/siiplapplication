export interface PmsPropertyVerification {
  verified?: unknown;
  verificationStatus?: unknown;
}

export function isPmsPropertyVerified(property: PmsPropertyVerification): boolean {
  return [property.verificationStatus, property.verified].some(value =>
    value === true || String(value ?? '').trim().toLowerCase() === 'true',
  );
}

export function canApprovePmsProperty(
  property: PmsPropertyVerification,
  isAdministrator: boolean,
): boolean {
  return isAdministrator && isPmsPropertyVerified(property);
}
