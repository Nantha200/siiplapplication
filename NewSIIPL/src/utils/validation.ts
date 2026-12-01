/**
 * Validation rules ported verbatim from the website source
 * (CustomerEnquiryForm, Sitevisitform, SellProperty, Nest).
 */
export type FieldErrors<K extends string = string> = Partial<Record<K, string>>;

export const PHONE_RE = /^[0-9]{10}$/;

/**
 * Website enquiry/site-visit email rule: must end in ".com" (so valid .in /
 * .co.in addresses are rejected). Kept as-is for parity; flip
 * STRICT_COM_EMAIL to false to accept any well-formed address.
 */
export const STRICT_COM_EMAIL = true;
const EMAIL_COM_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.com$/i;
export const EMAIL_GENERIC_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isValidEnquiryEmail = (v: string): boolean =>
  (STRICT_COM_EMAIL ? EMAIL_COM_RE : EMAIL_GENERIC_RE).test(v);

export type EnquiryFields = {
  name: string;
  phone: string;
  email: string;
  message: string;
  city?: string;
  propertyType?: string;
  monthlyBudget?: string | number;
  moveInDate?: string;
};

export function validateEnquiry(f: EnquiryFields): FieldErrors<keyof EnquiryFields> {
  const e: FieldErrors<keyof EnquiryFields> = {};
  const name = f.name.trim();
  const phone = f.phone.trim();
  const email = f.email.trim();
  const message = f.message.trim();

  if (!name) e.name = 'Name is required';
  else if (name.length < 2) e.name = 'Please enter your full name';

  if (!phone) e.phone = 'Phone number is required';
  else if (!PHONE_RE.test(phone)) e.phone = 'Enter a valid 10-digit phone number';

  if (!email) e.email = 'Email address is required';
  else if (!isValidEnquiryEmail(email))
    e.email = STRICT_COM_EMAIL ? 'Enter a valid email address ending with .com' : 'Enter a valid email address';

  if (f.city !== undefined) {
    const city = String(f.city || '').trim();
    if (!city) e.city = 'City / preferred location is required';
  }

  if (f.propertyType !== undefined) {
    const propType = String(f.propertyType || '').trim();
    if (!propType) e.propertyType = 'Property type is required';
  }

  if (f.monthlyBudget !== undefined) {
    const budgetStr = String(f.monthlyBudget || '').trim().replace(/,/g, '');
    const budgetNum = Number(budgetStr);
    if (!budgetStr) e.monthlyBudget = 'Monthly budget is required';
    else if (isNaN(budgetNum) || budgetNum <= 0) e.monthlyBudget = 'Enter a valid monthly budget amount';
  }

  if (f.moveInDate !== undefined) {
    const moveDate = String(f.moveInDate || '').trim();
    if (!moveDate) e.moveInDate = 'Preferred move-in date is required';
  }

  if (!message) e.message = 'Please enter your message';
  else if (message.length < 5) e.message = 'Please enter a little more detail';
  return e;
}

export type SiteVisitFields = { name: string; phone: string; location: string; visitDate: string };

export function validateSiteVisit(f: SiteVisitFields): FieldErrors<keyof SiteVisitFields> {
  const e: FieldErrors<keyof SiteVisitFields> = {};
  if (!f.name.trim()) e.name = 'Name is required';
  else if (f.name.trim().length < 2) e.name = 'Please enter your full name';
  const cleanPhone = f.phone.trim().replace(/\D/g, '').slice(-10);
  if (!cleanPhone) e.phone = 'Phone number is required';
  else if (!PHONE_RE.test(cleanPhone)) e.phone = 'Enter a valid 10-digit phone number';
  if (!f.location.trim()) e.location = 'Please select a project or location';
  if (!f.visitDate) e.visitDate = 'Please select a preferred visit date';
  return e;
}

export type BookingRequestFields = {
  name: string;
  phone: string;
  email: string;
  moveInDate?: string;
};

export function validateBookingRequest(f: BookingRequestFields): FieldErrors<keyof BookingRequestFields> {
  const e: FieldErrors<keyof BookingRequestFields> = {};
  const name = f.name.trim();
  const phone = f.phone.trim();
  const email = f.email.trim();

  if (!name) e.name = 'Name is required';
  else if (name.length < 2) e.name = 'Please enter your full name';

  const cleanPhone = phone.replace(/\D/g, '').slice(-10);
  if (!cleanPhone) e.phone = 'Phone number is required';
  else if (!PHONE_RE.test(cleanPhone)) e.phone = 'Enter a valid 10-digit phone number';

  if (!email) e.email = 'Email address is required';
  else if (!isValidEnquiryEmail(email))
    e.email = STRICT_COM_EMAIL ? 'Enter a valid email address ending with .com' : 'Enter a valid email address';

  const moveInDate = (f.moveInDate || '').trim();
  if (!moveInDate) {
    e.moveInDate = 'Preferred move-in date is required';
  }

  return e;
}

/** Nest.jsx cost-estimator validation, same order and messages. Returns '' when valid. */
export function validateEstimateInput(i: {
  plotSize: number;
  bedrooms: number;
  bathrooms: number;
  kitchens: number;
}): string {
  const { plotSize, bedrooms, bathrooms, kitchens } = i;
  if (plotSize <= 0) return 'Plot size must be greater than 0';
  if (plotSize < 600) return 'Minimum plot size is 600 sqft';
  if (bedrooms < 0 || bathrooms < 0 || kitchens < 0) return 'Values cannot be negative';
  if (bedrooms > 6) return 'Maximum 6 bedrooms allowed';
  if (kitchens > 2) return 'Maximum 2 kitchens allowed';
  if (bathrooms > bedrooms + 1) return 'Bathrooms should not exceed bedrooms + 1';
  if (bedrooms > 0 && bathrooms === 0) return 'At least 1 bathroom required';
  return '';
}

/**
 * Home.jsx quick-enquiry rules (different from the other forms): name >= 3,
 * Indian mobile starting 6-9, generic email, location >= 3. The website shows
 * only the FIRST failing message, so this returns a single string ('' = valid).
 */
export function validateHomeEnquiry(f: { name: string; phone: string; email: string; location: string }): string {
  const name = f.name.trim();
  const phone = f.phone.trim();
  const email = f.email.trim();
  const location = f.location.trim();
  if (!name || name.length < 3) return 'Please enter a valid name.';
  if (!phone || !/^[6-9][0-9]{9}$/.test(phone)) return 'Please enter a valid 10-digit mobile number.';
  if (!email || !EMAIL_GENERIC_RE.test(email)) return 'Please enter a valid email address.';
  if (!location || location.length < 3) return 'Please enter your location.';
  return '';
}
