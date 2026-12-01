/** Indian-grouped rupee formatting, matches the website's `inr` helper. */
export const inr = (n: number): string =>
  `\u20B9${Math.round(Number.isFinite(n) ? n : 0).toLocaleString('en-IN')}`;

/** Matches RentPropertyListing.formatMoney. */
export const formatMoney = (a: number | string | null | undefined): string =>
  a === null || a === undefined || a === '' ? 'Price on request' : `\u20B9${Number(a).toLocaleString('en-IN')}`;

export const digitsOnly = (v: string, max?: number): string => {
  const d = v.replace(/\D/g, '');
  return typeof max === 'number' ? d.slice(0, max) : d;
};

export const toNumberOrNull = (v: string | number | null | undefined): number | null =>
  v === '' || v === null || v === undefined ? null : Number(v);

export const formatCurrency = (n: number | string | null | undefined): string => formatMoney(n);

export const formatSqft = (sqft: number | string | null | undefined): string => {
  if (sqft === null || sqft === undefined || sqft === '') return '';
  return `${Number(sqft).toLocaleString('en-IN')} sq.ft`;
};
