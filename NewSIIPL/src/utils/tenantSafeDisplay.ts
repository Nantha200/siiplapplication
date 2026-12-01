import { Platform } from 'react-native';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function humanizeKey(key: string): string {
  if (/^createdat$/i.test(key)) return 'Uploaded On';
  if (/^updatedat$/i.test(key)) return 'Updated On';
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, char => char.toUpperCase());
}

function formatDisplayValue(key: string, value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value).trim();
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }
  // Completely replace any Razorpay mention with cash / counter on all devices
  if (/razorpay/i.test(str)) {
    return 'Cash / Counter';
  }
  // Mime types
  if (/contenttype|mimetype/i.test(key)) {
    if (/pdf/i.test(str)) return 'PDF Document';
    if (/jpe?g/i.test(str)) return 'JPEG Image';
    if (/png/i.test(str)) return 'PNG Image';
    return str;
  }
  // Date formatting
  if (/(date|at|time|timestamp)$/i.test(key) && /^\d{4}-\d{2}-\d{2}/.test(str)) {
    try {
      const parsed = new Date(str);
      if (!Number.isNaN(parsed.getTime())) {
        const day = parsed.getDate();
        const month = MONTH_NAMES[parsed.getMonth()];
        const year = parsed.getFullYear();
        return `${day} ${month} ${year}`;
      }
    } catch {
      // fallback
    }
  }
  // Amount / Currency formatting
  if (/(amount|rent|deposit|fee|charge)/i.test(key) && typeof value === 'number') {
    return `₹${value.toLocaleString('en-IN')}`;
  }
  return humanizeKey(str);
}

export function getTenantSafeDisplayFields(
  record: Record<string, unknown>,
): Array<[string, string, string]> {
  const hiddenKey = /(file|base64|binary|documenturl|imageurl|downloadurl|filepath|token|password|secret|razorpay)/i;
  const privateKey = /^(internal|reviewer|reviewedBy|actor|risk|audit|history)/i;
  const technicalKey = /^(id|documentid|applicationid|tenantid|userid|bookingid|onboardingid|versionnumber|version|status|verificationstatus|documentstatus|documenttype|documentname|type|reviewreason|reviewremarks|remarks|reason|razorpayorderid|razorpaypaymentid|razorpaysignature)$/i;

  return Object.entries(record)
    .filter(([key, value]) =>
      !hiddenKey.test(key) &&
      !privateKey.test(key) &&
      !technicalKey.test(key) &&
      (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') &&
      String(value).trim().length > 0,
    )
    .map(([key, value]) => [key, humanizeKey(key), formatDisplayValue(key, value)]);
}
